use axum::Json;
use axum::extract::State;

use crate::api::middleware::AuthenticatedUser;
use crate::application::AppState;
use crate::domain::models::{CreateOrderInput, OrderRecord};
use crate::error::AppResult;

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
