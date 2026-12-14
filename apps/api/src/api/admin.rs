use axum::Json;
use axum::extract::State;
use serde::{Deserialize, Serialize};
use sqlx::Row;
use uuid::Uuid;

use crate::application::AppState;
use crate::error::{AppError, AppResult};

#[derive(Debug, Deserialize)]
pub struct ValidatePromoPayload {
    pub code: String,
    #[serde(rename = "subtotalInr")]
    pub subtotal_inr: i64,
}

#[derive(Debug, Serialize)]
pub struct ValidatePromoResponse {
    pub valid: bool,
    pub kind: &'static str,
    pub code: String,
    pub title: String,
    #[serde(rename = "discountInr")]
    pub discount_inr: i64,
}

#[derive(Debug, Serialize)]
pub struct AdminPromotion {
    pub id: String,
    pub code: String,
    pub title: String,
    #[serde(rename = "discountType")]
    pub discount_type: String,
    #[serde(rename = "discountValue")]
    pub discount_value: i64,
    #[serde(rename = "minOrderInr")]
    pub min_order_inr: i64,
    #[serde(rename = "usedCount")]
    pub used_count: i64,
    #[serde(rename = "isActive")]
    pub is_active: bool,
}

#[derive(Debug, Serialize)]
pub struct AdminGiftCard {
    pub id: String,
    pub code: String,
    #[serde(rename = "initialBalanceInr")]
    pub initial_balance_inr: i64,
    #[serde(rename = "remainingBalanceInr")]
    pub remaining_balance_inr: i64,
    #[serde(rename = "isActive")]
    pub is_active: bool,
}

#[derive(Debug, Serialize)]
pub struct AdminOrderSummary {
    #[serde(rename = "orderNumber")]
    pub order_number: String,
    #[serde(rename = "customerName")]
    pub customer_name: String,
    #[serde(rename = "shippingCity")]
    pub shipping_city: String,
    pub status: String,
    #[serde(rename = "totalInr")]
    pub total_inr: i64,
    #[serde(rename = "courierName")]
    pub courier_name: Option<String>,
    #[serde(rename = "trackingAwb")]
    pub tracking_awb: Option<String>,
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct AdminOverviewResponse {
    #[serde(rename = "totalRevenueInr")]
    pub total_revenue_inr: i64,
    #[serde(rename = "totalOrders")]
    pub total_orders: i64,
    #[serde(rename = "activeProducts")]
    pub active_products: i64,
    #[serde(rename = "totalCustomers")]
    pub total_customers: i64,
    pub orders: Vec<AdminOrderSummary>,
    pub promotions: Vec<AdminPromotion>,
    #[serde(rename = "giftCards")]
    pub gift_cards: Vec<AdminGiftCard>,
}

#[derive(Debug, Deserialize)]
pub struct CreatePromotionPayload {
    pub code: String,
    pub title: String,
    #[serde(rename = "discountType")]
    pub discount_type: String,
    #[serde(rename = "discountValue")]
    pub discount_value: i64,
    #[serde(rename = "minOrderInr")]
    pub min_order_inr: i64,
}

#[derive(Debug, Deserialize)]
pub struct CreateGiftCardPayload {
    pub code: String,
    #[serde(rename = "balanceInr")]
    pub balance_inr: i64,
}

fn ensure_dev_admin(state: &AppState) -> AppResult<()> {
    if !state.config.enable_dev_db_inspector {
        return Err(AppError::NotFound("admin console is disabled".to_string()));
    }
    Ok(())
}

pub async fn validate_promo_handler(
    State(state): State<AppState>,
    Json(payload): Json<ValidatePromoPayload>,
) -> AppResult<Json<ValidatePromoResponse>> {
    let code = payload.code.trim().to_uppercase();
    if code.is_empty() {
        return Err(AppError::BadRequest(
            "Enter a promo or gift card code".to_string(),
        ));
    }

    let promo = sqlx::query(
        "SELECT title, discount_type, discount_value, min_order_inr, max_discount_inr, usage_limit, used_count
         FROM promotions
         WHERE UPPER(code) = ? AND is_active = 1
           AND (expires_at IS NULL OR expires_at > datetime('now'))",
    )
    .bind(&code)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("promo lookup error: {e}")))?;

    if let Some(p) = promo {
        let min_order: i64 = p.get("min_order_inr");
        let usage_limit: Option<i64> = p.get("usage_limit");
        let used_count: i64 = p.get("used_count");
        if payload.subtotal_inr < min_order {
            return Err(AppError::BadRequest(format!(
                "Code {code} requires minimum order of ₹{min_order}"
            )));
        }
        if let Some(limit) = usage_limit
            && used_count >= limit
        {
            return Err(AppError::BadRequest(format!(
                "Code {code} usage limit reached"
            )));
        }
        let dtype: String = p.get("discount_type");
        let dval: i64 = p.get("discount_value");
        let max_disc: Option<i64> = p.get("max_discount_inr");
        let raw = if dtype == "percent" {
            ((payload.subtotal_inr as f64) * (dval as f64) / 100.0).round() as i64
        } else {
            dval
        };
        let discount_inr = max_disc
            .map_or(raw, |m| raw.min(m))
            .min(payload.subtotal_inr);
        return Ok(Json(ValidatePromoResponse {
            valid: true,
            kind: "promotion",
            code,
            title: p.get("title"),
            discount_inr,
        }));
    }

    let gc = sqlx::query(
        "SELECT remaining_balance_inr FROM gift_cards
         WHERE UPPER(code) = ? AND is_active = 1 AND remaining_balance_inr > 0
           AND (expires_at IS NULL OR expires_at > datetime('now'))",
    )
    .bind(&code)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("gift card lookup error: {e}")))?
    .ok_or_else(|| AppError::BadRequest(format!("Invalid or expired code: {code}")))?;

    let rem: i64 = gc.get("remaining_balance_inr");
    let discount_inr = rem.min(payload.subtotal_inr);
    Ok(Json(ValidatePromoResponse {
        valid: true,
        kind: "gift_card",
        code,
        title: format!("Gift Card Balance Applied (₹{rem} available)"),
        discount_inr,
    }))
}

pub async fn admin_overview_handler(
    State(state): State<AppState>,
) -> AppResult<Json<AdminOverviewResponse>> {
    ensure_dev_admin(&state)?;

    let total_revenue_inr: i64 = sqlx::query_scalar(
        "SELECT COALESCE(SUM(total_inr), 0) FROM orders WHERE status != 'cancelled'",
    )
    .fetch_one(&state.db)
    .await
    .unwrap_or(0);
    let total_orders: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM orders")
        .fetch_one(&state.db)
        .await
        .unwrap_or(0);
    let active_products: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM products WHERE is_active = 1")
            .fetch_one(&state.db)
            .await
            .unwrap_or(0);
    let total_customers: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM customers")
        .fetch_one(&state.db)
        .await
        .unwrap_or(0);

    let order_rows = sqlx::query(
        "SELECT order_number, customer_name, shipping_city, status, total_inr,
                courier_name, tracking_awb, created_at
         FROM orders ORDER BY created_at DESC LIMIT 30",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("admin orders error: {e}")))?;

    let orders = order_rows
        .into_iter()
        .map(|r| AdminOrderSummary {
            order_number: r.get("order_number"),
            customer_name: r.get("customer_name"),
            shipping_city: r.get("shipping_city"),
            status: r.get("status"),
            total_inr: r.get("total_inr"),
            courier_name: r.get("courier_name"),
            tracking_awb: r.get("tracking_awb"),
            created_at: r.get("created_at"),
        })
        .collect();

    let promo_rows = sqlx::query(
        "SELECT id, code, title, discount_type, discount_value, min_order_inr, used_count, is_active
         FROM promotions ORDER BY created_at DESC",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("admin promos error: {e}")))?;

    let promotions = promo_rows
        .into_iter()
        .map(|r| AdminPromotion {
            id: r.get("id"),
            code: r.get("code"),
            title: r.get("title"),
            discount_type: r.get("discount_type"),
            discount_value: r.get("discount_value"),
            min_order_inr: r.get("min_order_inr"),
            used_count: r.get("used_count"),
            is_active: r.get::<i64, _>("is_active") == 1,
        })
        .collect();

    let gc_rows = sqlx::query(
        "SELECT id, code, initial_balance_inr, remaining_balance_inr, is_active
         FROM gift_cards ORDER BY created_at DESC",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("admin gift cards error: {e}")))?;

    let gift_cards = gc_rows
        .into_iter()
        .map(|r| AdminGiftCard {
            id: r.get("id"),
            code: r.get("code"),
            initial_balance_inr: r.get("initial_balance_inr"),
            remaining_balance_inr: r.get("remaining_balance_inr"),
            is_active: r.get::<i64, _>("is_active") == 1,
        })
        .collect();

    Ok(Json(AdminOverviewResponse {
        total_revenue_inr,
        total_orders,
        active_products,
        total_customers,
        orders,
        promotions,
        gift_cards,
    }))
}

pub async fn admin_create_promotion_handler(
    State(state): State<AppState>,
    Json(payload): Json<CreatePromotionPayload>,
) -> AppResult<Json<AdminPromotion>> {
    ensure_dev_admin(&state)?;
    let code = payload.code.trim().to_uppercase();
    if code.is_empty() || payload.title.trim().is_empty() || payload.discount_value <= 0 {
        return Err(AppError::BadRequest("invalid promotion fields".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO promotions (id, code, title, discount_type, discount_value, min_order_inr)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&code)
    .bind(payload.title.trim())
    .bind(&payload.discount_type)
    .bind(payload.discount_value)
    .bind(payload.min_order_inr)
    .execute(&state.db)
    .await
    .map_err(|e| AppError::BadRequest(format!("failed to create promotion: {e}")))?;

    Ok(Json(AdminPromotion {
        id,
        code,
        title: payload.title.trim().to_string(),
        discount_type: payload.discount_type,
        discount_value: payload.discount_value,
        min_order_inr: payload.min_order_inr,
        used_count: 0,
        is_active: true,
    }))
}

pub async fn admin_create_gift_card_handler(
    State(state): State<AppState>,
    Json(payload): Json<CreateGiftCardPayload>,
) -> AppResult<Json<AdminGiftCard>> {
    ensure_dev_admin(&state)?;
    let code = payload.code.trim().to_uppercase();
    if code.is_empty() || payload.balance_inr <= 0 {
        return Err(AppError::BadRequest("invalid gift card fields".to_string()));
    }
    let id = Uuid::new_v4().to_string();
    sqlx::query(
        "INSERT INTO gift_cards (id, code, initial_balance_inr, remaining_balance_inr)
         VALUES (?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&code)
    .bind(payload.balance_inr)
    .bind(payload.balance_inr)
    .execute(&state.db)
    .await
    .map_err(|e| AppError::BadRequest(format!("failed to create gift card: {e}")))?;

    Ok(Json(AdminGiftCard {
        id,
        code,
        initial_balance_inr: payload.balance_inr,
        remaining_balance_inr: payload.balance_inr,
        is_active: true,
    }))
}
