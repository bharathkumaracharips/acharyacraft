use axum::Json;
use axum::extract::{Path, State};
use serde::Deserialize;

use crate::api::middleware::AuthenticatedUser;
use crate::application::AppState;
use crate::domain::models::{
    CustomerAddress, CustomerProfile, CustomerSettings, NewAddressInput, WatchlistItem,
};
use crate::error::AppResult;

#[derive(Debug, Deserialize)]
pub struct UpdateSettingsPayload {
    pub name: Option<String>,
    #[serde(rename = "preferredMaterialId")]
    pub preferred_material_id: String,
    #[serde(rename = "smsUpdates")]
    pub sms_updates: bool,
    #[serde(rename = "emailUpdates")]
    pub email_updates: bool,
}

#[derive(Debug, Deserialize)]
pub struct ToggleWatchlistPayload {
    #[serde(rename = "productId")]
    pub product_id: String,
    #[serde(rename = "preferredMaterialId")]
    pub preferred_material_id: String,
}

pub async fn get_me_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
) -> AppResult<Json<CustomerProfile>> {
    let profile = state.customer_repo.get_profile(&user.customer_id).await?;
    Ok(Json(profile))
}

pub async fn update_settings_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Json(payload): Json<UpdateSettingsPayload>,
) -> AppResult<Json<CustomerSettings>> {
    let settings = CustomerSettings {
        preferred_material_id: payload.preferred_material_id,
        sms_updates: payload.sms_updates,
        email_updates: payload.email_updates,
    };
    let updated = state
        .customer_repo
        .update_settings(&user.customer_id, payload.name.as_deref(), &settings)
        .await?;
    Ok(Json(updated))
}

pub async fn add_address_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Json(payload): Json<NewAddressInput>,
) -> AppResult<Json<CustomerAddress>> {
    let address = state
        .customer_repo
        .add_address(&user.customer_id, &payload)
        .await?;
    Ok(Json(address))
}

pub async fn delete_address_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Path(address_id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    state
        .customer_repo
        .delete_address(&user.customer_id, &address_id)
        .await?;
    Ok(Json(serde_json::json!({ "status": "deleted" })))
}

pub async fn toggle_watchlist_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Json(payload): Json<ToggleWatchlistPayload>,
) -> AppResult<Json<Vec<WatchlistItem>>> {
    let list = state
        .customer_repo
        .toggle_watchlist(
            &user.customer_id,
            &payload.product_id,
            &payload.preferred_material_id,
        )
        .await?;
    Ok(Json(list))
}
