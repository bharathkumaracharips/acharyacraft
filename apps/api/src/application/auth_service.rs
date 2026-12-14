use hmac::{Hmac, Mac};
use jsonwebtoken::{EncodingKey, Header, encode};
use phonenumber::{Mode, Type, country::Id as CountryId};
use rand::Rng;
use rand::rngs::OsRng;
use redis::AsyncCommands;
use redis::aio::ConnectionManager;
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use sqlx::SqlitePool;
use std::time::{SystemTime, UNIX_EPOCH};
use subtle::ConstantTimeEq;
use uuid::Uuid;

use crate::config::AppConfig;
use crate::error::{AppError, AppResult};
use crate::infrastructure::sms::SmsProvider;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Serialize, Deserialize)]
pub struct JwtClaims {
    pub sub: String,
    pub phone: String,
    pub exp: usize,
    pub iat: usize,
}

#[derive(Debug, Serialize)]
pub struct VerifiedUser {
    pub id: String,
    pub name: String,
    pub mobile: String,
    pub provider: String,
}

#[derive(Debug, Serialize)]
pub struct VerifyOtpResponse {
    pub access_token: String,
    pub token_type: &'static str,
    pub expires_in: u64,
    pub user: VerifiedUser,
}

/// Parses and strictly enforces Indian (+91) mobile numbers in E.164 format.
pub fn normalize_indian_mobile(raw_phone: &str) -> AppResult<String> {
    let trimmed = raw_phone.trim();
    let parsed = phonenumber::parse(Some(CountryId::IN), trimmed)
        .map_err(|_| AppError::BadRequest("Invalid phone number format".to_string()))?;

    if parsed.country().id() != Some(CountryId::IN) || !phonenumber::is_valid(&parsed) {
        return Err(AppError::BadRequest(
            "Only valid Indian (+91) mobile numbers are supported".to_string(),
        ));
    }

    let number_type = parsed.number_type(&phonenumber::metadata::DATABASE);
    if number_type != Type::Mobile && number_type != Type::FixedLineOrMobile {
        return Err(AppError::BadRequest(
            "Phone number must be a valid mobile number".to_string(),
        ));
    }

    Ok(parsed.format().mode(Mode::E164).to_string())
}

fn generate_uniform_otp() -> String {
    let code: u32 = OsRng.gen_range(0..1_000_000);
    format!("{code:06}")
}

fn compute_otp_hmac(pepper: &str, e164_phone: &str, otp: &str) -> AppResult<Vec<u8>> {
    let mut mac = HmacSha256::new_from_slice(pepper.as_bytes())
        .map_err(|e| AppError::Internal(format!("HMAC initialization error: {e}")))?;
    mac.update(format!("{e164_phone}:{otp}").as_bytes());
    Ok(mac.finalize().into_bytes().to_vec())
}

pub struct AuthService {
    config: AppConfig,
    redis: ConnectionManager,
    db: SqlitePool,
    sms_provider: Box<dyn SmsProvider>,
}

impl AuthService {
    pub fn new(
        config: AppConfig,
        redis: ConnectionManager,
        db: SqlitePool,
        sms_provider: Box<dyn SmsProvider>,
    ) -> Self {
        Self {
            config,
            redis,
            db,
            sms_provider,
        }
    }

    /// Phase 3: POST /auth/otp/request
    pub async fn request_otp(&self, raw_phone: &str, client_ip: &str) -> AppResult<()> {
        let e164_phone = normalize_indian_mobile(raw_phone)?;
        let mut conn = self.redis.clone();

        // 1. IP Rate Limit (10/hr default)
        let ip_key = format!("rl:ip:{client_ip}");
        let ip_count: u64 = conn
            .incr(&ip_key, 1)
            .await
            .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        if ip_count == 1 {
            let _: () = conn
                .expire(&ip_key, 3600)
                .await
                .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        }
        if ip_count > self.config.otp_ip_max_per_hour {
            return Err(AppError::TooManyRequests(
                "Too many OTP requests from this IP. Please try again later.".to_string(),
            ));
        }

        // 2. Cooldown Check (60s default)
        let cooldown_key = format!("otp:cooldown:{e164_phone}");
        let in_cooldown: bool = conn
            .exists(&cooldown_key)
            .await
            .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        if in_cooldown {
            return Err(AppError::TooManyRequests(
                "Please wait 60 seconds before requesting another OTP.".to_string(),
            ));
        }

        // 3. Daily Per-Phone Cap (5/day default)
        let daily_key = format!("rl:daily:{e164_phone}");
        let daily_count: u64 = conn
            .incr(&daily_key, 1)
            .await
            .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        if daily_count == 1 {
            let _: () = conn
                .expire(&daily_key, 86400)
                .await
                .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        }
        if daily_count > self.config.otp_daily_max_per_phone {
            return Err(AppError::TooManyRequests(
                "Daily OTP limit reached for this number. Try again tomorrow.".to_string(),
            ));
        }

        // 4. Cryptographic Generation & HMAC-SHA256 Hashing
        let otp = generate_uniform_otp();
        let hmac_bytes = compute_otp_hmac(&self.config.otp_pepper_secret, &e164_phone, &otp)?;
        let hmac_hex = hex::encode(hmac_bytes);

        // 5. Atomic Redis Pipeline
        let data_key = format!("otp:data:{e164_phone}");
        let attempts_key = format!("otp:attempts:{e164_phone}");

        let mut pipe = redis::pipe();
        pipe.atomic()
            .cmd("SETEX")
            .arg(&data_key)
            .arg(self.config.otp_ttl_seconds)
            .arg(&hmac_hex)
            .cmd("SETEX")
            .arg(&cooldown_key)
            .arg(self.config.otp_cooldown_seconds)
            .arg("1")
            .cmd("DEL")
            .arg(&attempts_key);

        let _: () = pipe
            .query_async(&mut conn)
            .await
            .map_err(|e| AppError::Internal(format!("Redis pipeline error: {e}")))?;

        // 6. Swappable SMS Dispatch
        self.sms_provider.send_otp(&e164_phone, &otp).await
    }

    /// Phase 4: POST /auth/otp/verify
    pub async fn verify_otp(&self, raw_phone: &str, raw_otp: &str) -> AppResult<VerifyOtpResponse> {
        let e164_phone = normalize_indian_mobile(raw_phone)?;
        let submitted_otp = raw_otp.trim();
        let mut conn = self.redis.clone();

        let data_key = format!("otp:data:{e164_phone}");
        let attempts_key = format!("otp:attempts:{e164_phone}");

        // 1. Brute-Force Gate BEFORE reading hash
        let attempts: u64 = conn
            .incr(&attempts_key, 1)
            .await
            .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        if attempts == 1 {
            let _: () = conn
                .expire(&attempts_key, self.config.otp_ttl_seconds as i64)
                .await
                .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        }
        if attempts > self.config.otp_max_attempts {
            let _: () = conn
                .del(&data_key)
                .await
                .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
            return Err(AppError::Forbidden(
                "Too many failed attempts. Please request a new OTP.".to_string(),
            ));
        }

        // 2. Fetch Stored HMAC Hex
        let stored_hex: Option<String> = conn
            .get(&data_key)
            .await
            .map_err(|e| AppError::Internal(format!("Redis error: {e}")))?;
        let Some(stored_hex) = stored_hex else {
            return Err(AppError::Unauthorized("Invalid or expired OTP".to_string()));
        };

        let stored_bytes = hex::decode(&stored_hex)
            .map_err(|e| AppError::Internal(format!("Corrupt OTP hash in Redis: {e}")))?;
        let candidate_bytes =
            compute_otp_hmac(&self.config.otp_pepper_secret, &e164_phone, submitted_otp)?;

        // 3. Constant-Time Comparison
        let is_valid = stored_bytes.len() == candidate_bytes.len()
            && bool::from(stored_bytes.ct_eq(&candidate_bytes));
        if !is_valid {
            return Err(AppError::Unauthorized("Invalid or expired OTP".to_string()));
        }

        // 4. Burn-on-Use Atomic Pipeline
        let mut pipe = redis::pipe();
        pipe.atomic()
            .cmd("DEL")
            .arg(&data_key)
            .cmd("DEL")
            .arg(&attempts_key);
        let _: () = pipe
            .query_async(&mut conn)
            .await
            .map_err(|e| AppError::Internal(format!("Redis pipeline error: {e}")))?;

        // 5. User Upsert in SQLite
        let user = self.upsert_mobile_customer(&e164_phone).await?;

        // 6. Mint Signed JWT
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_err(|e| AppError::Internal(format!("Clock error: {e}")))?
            .as_secs() as usize;
        let exp = now + self.config.jwt_expiry_seconds as usize;

        let claims = JwtClaims {
            sub: user.id.clone(),
            phone: user.mobile.clone(),
            exp,
            iat: now,
        };

        let access_token = encode(
            &Header::default(),
            &claims,
            &EncodingKey::from_secret(self.config.jwt_secret.as_bytes()),
        )
        .map_err(|e| AppError::Internal(format!("JWT signing error: {e}")))?;

        Ok(VerifyOtpResponse {
            access_token,
            token_type: "Bearer",
            expires_in: self.config.jwt_expiry_seconds,
            user,
        })
    }

    async fn upsert_mobile_customer(&self, e164_phone: &str) -> AppResult<VerifiedUser> {
        let existing: Option<(String, String)> = sqlx::query_as(
            "SELECT c.id, c.full_name
             FROM customers c
             JOIN auth_identities ai ON ai.customer_id = c.id
             WHERE ai.provider = 'mobile_otp' AND ai.provider_subject = ?",
        )
        .bind(e164_phone)
        .fetch_optional(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("Database query error: {e}")))?;

        if let Some((id, full_name)) = existing {
            return Ok(VerifiedUser {
                id,
                name: full_name,
                mobile: e164_phone.to_string(),
                provider: "mobile_otp".to_string(),
            });
        }

        let customer_id = Uuid::new_v4().to_string();
        let identity_id = Uuid::new_v4().to_string();
        let last4 = &e164_phone[e164_phone.len().saturating_sub(4)..];
        let full_name = format!("Collector {last4}");
        let placeholder_email = format!("{customer_id}@mobile.acharyacraft.local");

        let mut tx = self
            .db
            .begin()
            .await
            .map_err(|e| AppError::Internal(format!("Database transaction error: {e}")))?;

        sqlx::query("INSERT INTO customers (id, full_name, email, phone) VALUES (?, ?, ?, ?)")
            .bind(&customer_id)
            .bind(&full_name)
            .bind(&placeholder_email)
            .bind(e164_phone)
            .execute(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("Failed to create customer: {e}")))?;

        sqlx::query(
            "INSERT INTO auth_identities (id, customer_id, provider, provider_subject, verified_at)
             VALUES (?, ?, 'mobile_otp', ?, datetime('now'))",
        )
        .bind(&identity_id)
        .bind(&customer_id)
        .bind(e164_phone)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(format!("Failed to create auth identity: {e}")))?;

        tx.commit()
            .await
            .map_err(|e| AppError::Internal(format!("Database commit error: {e}")))?;

        Ok(VerifiedUser {
            id: customer_id,
            name: full_name,
            mobile: e164_phone.to_string(),
            provider: "mobile_otp".to_string(),
        })
    }
}
