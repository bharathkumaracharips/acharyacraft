use redis::aio::ConnectionManager;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{Row, SqlitePool};
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsentFlags {
    #[serde(rename = "actorId")]
    pub actor_id: String,
    #[serde(rename = "consentVersion")]
    pub consent_version: String,
    #[serde(rename = "behavioralProfiling")]
    pub behavioral_profiling: bool,
    #[serde(rename = "personalizedFeeds")]
    pub personalized_feeds: bool,
    pub marketing: bool,
    #[serde(rename = "isMinor")]
    pub is_minor: bool,
    #[serde(rename = "parentalConsentVerified")]
    pub parental_consent_verified: bool,
}

#[derive(Debug, Deserialize)]
pub struct UpdateConsentInput {
    #[serde(rename = "actorId")]
    pub actor_id: String,
    #[serde(rename = "behavioralProfiling")]
    pub behavioral_profiling: bool,
    #[serde(rename = "personalizedFeeds")]
    pub personalized_feeds: bool,
    pub marketing: bool,
    #[serde(rename = "isMinor")]
    pub is_minor: bool,
    #[serde(rename = "parentalConsentVerified", default)]
    pub parental_consent_verified: bool,
}

#[derive(Debug, Serialize)]
pub struct EventIngestResponse {
    pub status: &'static str,
    pub reason: Option<&'static str>,
}

#[derive(Debug, Deserialize)]
pub struct CreateGrievanceInput {
    pub email: String,
    pub subject: String,
    pub description: String,
}

#[derive(Debug, Serialize)]
pub struct GrievanceTicketResponse {
    #[serde(rename = "ticketNumber")]
    pub ticket_number: String,
    pub status: String,
    #[serde(rename = "ackDueAt")]
    pub ack_due_at: String,
    #[serde(rename = "redressalDueAt")]
    pub redressal_due_at: String,
}

pub struct TelemetryService {
    db: SqlitePool,
    redis: ConnectionManager,
}

impl TelemetryService {
    pub fn new(db: SqlitePool, redis: ConnectionManager) -> Self {
        Self { db, redis }
    }

    pub async fn get_consent(&self, actor_id: &str) -> AppResult<ConsentFlags> {
        let row = sqlx::query(
            "SELECT actor_id, consent_version, behavioral_profiling, personalized_feeds,
                    marketing, is_minor, parental_consent_verified
             FROM user_consents
             WHERE actor_id = ?",
        )
        .bind(actor_id)
        .fetch_optional(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("consent query error: {e}")))?;

        match row {
            Some(r) => Ok(ConsentFlags {
                actor_id: r.get("actor_id"),
                consent_version: r.get("consent_version"),
                behavioral_profiling: r.get::<i64, _>("behavioral_profiling") == 1,
                personalized_feeds: r.get::<i64, _>("personalized_feeds") == 1,
                marketing: r.get::<i64, _>("marketing") == 1,
                is_minor: r.get::<i64, _>("is_minor") == 1,
                parental_consent_verified: r.get::<i64, _>("parental_consent_verified") == 1,
            }),
            None => Ok(ConsentFlags {
                actor_id: actor_id.to_string(),
                consent_version: "v1.0".to_string(),
                behavioral_profiling: false,
                personalized_feeds: false,
                marketing: false,
                is_minor: false,
                parental_consent_verified: false,
            }),
        }
    }

    pub async fn upsert_consent(
        &self,
        customer_id: Option<&str>,
        input: &UpdateConsentInput,
    ) -> AppResult<ConsentFlags> {
        if input.actor_id.trim().is_empty() {
            return Err(AppError::BadRequest("actorId is required".to_string()));
        }
        // DPDP Section 9 & Rule 10: Under-18 behavioral profiling/personalized ads strictly disabled
        let effective_profiling = if input.is_minor {
            false
        } else {
            input.behavioral_profiling
        };
        let effective_feeds = if input.is_minor {
            false
        } else {
            input.personalized_feeds
        };

        sqlx::query(
            "INSERT INTO user_consents (
                actor_id, customer_id, consent_version, behavioral_profiling,
                personalized_feeds, marketing, is_minor, parental_consent_verified
            ) VALUES (?, ?, 'v1.0', ?, ?, ?, ?, ?)
            ON CONFLICT(actor_id) DO UPDATE SET
                customer_id = COALESCE(excluded.customer_id, user_consents.customer_id),
                behavioral_profiling = excluded.behavioral_profiling,
                personalized_feeds = excluded.personalized_feeds,
                marketing = excluded.marketing,
                is_minor = excluded.is_minor,
                parental_consent_verified = excluded.parental_consent_verified,
                updated_at = datetime('now')",
        )
        .bind(input.actor_id.trim())
        .bind(customer_id)
        .bind(i64::from(effective_profiling))
        .bind(i64::from(effective_feeds))
        .bind(i64::from(input.marketing))
        .bind(i64::from(input.is_minor))
        .bind(i64::from(input.parental_consent_verified))
        .execute(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to save consent: {e}")))?;

        Ok(ConsentFlags {
            actor_id: input.actor_id.trim().to_string(),
            consent_version: "v1.0".to_string(),
            behavioral_profiling: effective_profiling,
            personalized_feeds: effective_feeds,
            marketing: input.marketing,
            is_minor: input.is_minor,
            parental_consent_verified: input.parental_consent_verified,
        })
    }

    pub async fn ingest_event(&self, payload: Value) -> AppResult<EventIngestResponse> {
        if let Err(reason) = validate_event_schema(&payload) {
            let dlq_id = Uuid::new_v4().to_string();
            let raw_str = payload.to_string();
            let _ = sqlx::query(
                "INSERT INTO dead_letter_events (id, raw_payload, validation_error) VALUES (?, ?, ?)",
            )
            .bind(&dlq_id)
            .bind(&raw_str)
            .bind(&reason)
            .execute(&self.db)
            .await;
            return Err(AppError::BadRequest(reason));
        }

        let event_name = payload["event_name"].as_str().unwrap_or_default();
        let actor_id = payload["actor_id"].as_str().unwrap_or_default();
        let session_id = payload["session_id"].as_str().unwrap_or_default();
        let request_id = payload.get("request_id").and_then(|v| v.as_str());
        let sku = payload.get("sku").and_then(|v| v.as_str());
        let rank_pos = payload.get("rank_pos").and_then(|v| v.as_i64());
        let surface = payload.get("surface").and_then(|v| v.as_str());

        let payload_is_minor = payload
            .get("is_minor")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let consent = self.get_consent(actor_id).await?;

        // DPDP Section 6 & 9 Kill-Switch: skip behavioral logging when minor or unconsented
        if payload_is_minor || consent.is_minor || !consent.behavioral_profiling {
            return Ok(EventIngestResponse {
                status: "bypassed",
                reason: Some("dpdp_consent_or_minor_gate"),
            });
        }

        let event_id = Uuid::new_v4().to_string();
        let payload_json = payload.to_string();

        sqlx::query(
            "INSERT INTO behavioral_events (
                id, event_name, actor_id, session_id, request_id, sku, rank_pos, surface, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&event_id)
        .bind(event_name)
        .bind(actor_id)
        .bind(session_id)
        .bind(request_id)
        .bind(sku)
        .bind(rank_pos)
        .bind(surface)
        .bind(&payload_json)
        .execute(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to persist event: {e}")))?;

        // Push to Redis rolling 30-action session sorted set (30-min TTL)
        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0);
        let redis_key = format!("sess:events:{actor_id}");
        let mut conn = self.redis.clone();

        let mut pipe = redis::pipe();
        pipe.cmd("ZADD")
            .arg(&redis_key)
            .arg(now_ms)
            .arg(&payload_json)
            .cmd("ZREMRANGEBYRANK")
            .arg(&redis_key)
            .arg(0)
            .arg(-31)
            .cmd("EXPIRE")
            .arg(&redis_key)
            .arg(1800);

        let _: () = pipe
            .query_async(&mut conn)
            .await
            .map_err(|e| AppError::Internal(format!("Redis session update error: {e}")))?;

        Ok(EventIngestResponse {
            status: "accepted",
            reason: None,
        })
    }

    pub async fn create_grievance(
        &self,
        customer_id: Option<&str>,
        input: &CreateGrievanceInput,
    ) -> AppResult<GrievanceTicketResponse> {
        if input.email.trim().is_empty()
            || input.subject.trim().is_empty()
            || input.description.trim().is_empty()
        {
            return Err(AppError::BadRequest(
                "email, subject, and description are required".to_string(),
            ));
        }

        let id = Uuid::new_v4().to_string();
        let ticket_number = format!("AC-GRV-{}", &id[..6].to_uppercase());

        sqlx::query(
            "INSERT INTO grievance_tickets (id, ticket_number, customer_id, email, subject, description)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&id)
        .bind(&ticket_number)
        .bind(customer_id)
        .bind(input.email.trim())
        .bind(input.subject.trim())
        .bind(input.description.trim())
        .execute(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to create grievance ticket: {e}")))?;

        let row = sqlx::query(
            "SELECT status, ack_due_at, redressal_due_at FROM grievance_tickets WHERE id = ?",
        )
        .bind(&id)
        .fetch_one(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to fetch ticket: {e}")))?;

        Ok(GrievanceTicketResponse {
            ticket_number,
            status: row.get("status"),
            ack_due_at: row.get("ack_due_at"),
            redressal_due_at: row.get("redressal_due_at"),
        })
    }
}

fn require_str(payload: &Value, field: &str) -> Result<(), String> {
    match payload.get(field).and_then(|v| v.as_str()) {
        Some(s) if !s.trim().is_empty() => Ok(()),
        _ => Err(format!("missing or empty required string field: {field}")),
    }
}

fn validate_event_schema(payload: &Value) -> Result<(), String> {
    require_str(payload, "event_name")?;
    require_str(payload, "actor_id")?;
    require_str(payload, "session_id")?;

    let event_name = payload["event_name"].as_str().unwrap_or_default();
    match event_name {
        "product_list_view" => {
            require_str(payload, "request_id")?;
            require_str(payload, "list_id")?;
            require_str(payload, "surface")?;
            if !payload.get("items").is_some_and(|v| v.is_array()) {
                return Err("product_list_view requires items array".to_string());
            }
        }
        "product_list_click" => {
            require_str(payload, "request_id")?;
            require_str(payload, "sku")?;
            require_str(payload, "list_id")?;
            if payload.get("rank_pos").and_then(|v| v.as_i64()).is_none() {
                return Err("product_list_click requires integer rank_pos".to_string());
            }
        }
        "site_search" => {
            require_str(payload, "raw_query")?;
            if payload
                .get("result_count")
                .and_then(|v| v.as_i64())
                .is_none()
            {
                return Err("site_search requires integer result_count".to_string());
            }
        }
        "product_view" => {
            require_str(payload, "sku")?;
            require_str(payload, "category_path")?;
        }
        "page_ping" => {
            require_str(payload, "page_url")?;
            if payload
                .get("active_dwell_ms")
                .and_then(|v| v.as_i64())
                .is_none()
            {
                return Err("page_ping requires integer active_dwell_ms".to_string());
            }
        }
        "cart_action" => {
            require_str(payload, "action_type")?;
            require_str(payload, "sku")?;
        }
        "transaction" => {
            require_str(payload, "order_id")?;
            if !payload.get("items").is_some_and(|v| v.is_array()) {
                return Err("transaction requires items array".to_string());
            }
        }
        other => return Err(format!("unknown event_name: {other}")),
    }

    Ok(())
}
