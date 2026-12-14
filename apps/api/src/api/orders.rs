use axum::Json;
use axum::extract::{Path, Query, State};
use serde::Deserialize;

use crate::api::middleware::AuthenticatedUser;
use crate::application::AppState;
use crate::domain::models::{CreateOrderInput, OrderRecord, UpdateOrderStatusInput};
use crate::error::{AppError, AppResult};

#[derive(Debug, Deserialize)]
pub struct TrackOrderQuery {
    #[serde(rename = "orderNumber")]
    pub order_number: String,
    pub phone: String,
}

pub async fn create_order_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Json(payload): Json<CreateOrderInput>,
) -> AppResult<Json<OrderRecord>> {
    let order = state
        .order_repo
        .create_order(&user.customer_id, &payload)
        .await?;
    Ok(Json(order))
}

pub async fn list_orders_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
) -> AppResult<Json<Vec<OrderRecord>>> {
    let orders = state.order_repo.list_orders(&user.customer_id).await?;
    Ok(Json(orders))
}

pub async fn get_order_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Path(order_number): Path<String>,
) -> AppResult<Json<OrderRecord>> {
    let order = state
        .order_repo
        .get_order_by_number(&user.customer_id, &order_number)
        .await?;
    Ok(Json(order))
}

pub async fn track_order_public_handler(
    State(state): State<AppState>,
    Query(query): Query<TrackOrderQuery>,
) -> AppResult<Json<OrderRecord>> {
    let order = state
        .order_repo
        .track_order_public(&query.order_number, &query.phone)
        .await?;
    Ok(Json(order))
}

pub async fn dev_update_order_status_handler(
    State(state): State<AppState>,
    Path(order_number): Path<String>,
    Json(payload): Json<UpdateOrderStatusInput>,
) -> AppResult<Json<OrderRecord>> {
    if !state.config.enable_dev_db_inspector {
        return Err(AppError::NotFound(
            "dev order status updater is disabled".to_string(),
        ));
    }
    let updated = state
        .order_repo
        .update_order_status(&order_number, &payload)
        .await?;
    Ok(Json(updated))
}
