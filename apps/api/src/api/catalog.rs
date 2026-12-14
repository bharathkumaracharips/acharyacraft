use axum::Json;
use axum::extract::State;

use crate::application::AppState;
use crate::domain::models::CatalogSnapshot;
use crate::error::AppResult;

pub async fn get_catalog_handler(
    State(state): State<AppState>,
) -> AppResult<Json<CatalogSnapshot>> {
    let snapshot = state.catalog_repo.load_catalog().await?;
    Ok(Json(snapshot))
}
