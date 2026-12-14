use axum::Json;
use axum::extract::{Path, Query, State};
use serde::Deserialize;

use crate::api::middleware::AuthenticatedUser;
use crate::application::AppState;
use crate::application::discovery_service::{
    AutocompleteSuggestion, CreateReviewInput, HomeDiscoveryResponse, ProductDetailResponse,
    ProductReview, ProductReviewsResponse, SearchResponse, ServiceabilityResponse,
};
use crate::error::AppResult;

#[derive(Debug, Deserialize)]
pub struct SuggestQuery {
    pub q: String,
}

#[derive(Debug, Deserialize)]
pub struct SearchQuery {
    pub q: Option<String>,
    pub category: Option<String>,
    pub collection: Option<String>,
    pub pincode: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct HomeQuery {
    #[serde(rename = "actorId")]
    pub actor_id: Option<String>,
    pub pincode: Option<String>,
}

pub async fn suggest_handler(
    State(state): State<AppState>,
    Query(query): Query<SuggestQuery>,
) -> AppResult<Json<Vec<AutocompleteSuggestion>>> {
    let suggestions = state.discovery.autocomplete(&query.q).await?;
    Ok(Json(suggestions))
}

pub async fn search_handler(
    State(state): State<AppState>,
    Query(query): Query<SearchQuery>,
) -> AppResult<Json<SearchResponse>> {
    let res = state
        .discovery
        .hybrid_search(
            query.q.as_deref().unwrap_or(""),
            query.category.as_deref(),
            query.collection.as_deref(),
            query.pincode.as_deref(),
        )
        .await?;
    Ok(Json(res))
}

pub async fn home_discovery_handler(
    State(state): State<AppState>,
    Query(query): Query<HomeQuery>,
) -> AppResult<Json<HomeDiscoveryResponse>> {
    let res = state
        .discovery
        .home_discovery(query.actor_id.as_deref(), query.pincode.as_deref())
        .await?;
    Ok(Json(res))
}

pub async fn product_detail_handler(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> AppResult<Json<ProductDetailResponse>> {
    let res = state.discovery.get_product_detail(&slug).await?;
    Ok(Json(res))
}

#[derive(Debug, Deserialize)]
pub struct ServiceabilityQuery {
    pub pincode: String,
    #[serde(rename = "materialId")]
    pub material_id: Option<String>,
}

pub async fn serviceability_handler(
    State(state): State<AppState>,
    Query(query): Query<ServiceabilityQuery>,
) -> AppResult<Json<ServiceabilityResponse>> {
    let res = state
        .discovery
        .check_serviceability(&query.pincode, query.material_id.as_deref())
        .await?;
    Ok(Json(res))
}

pub async fn list_reviews_handler(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> AppResult<Json<ProductReviewsResponse>> {
    let res = state.discovery.list_reviews(&slug).await?;
    Ok(Json(res))
}

pub async fn create_review_handler(
    State(state): State<AppState>,
    user: AuthenticatedUser,
    Path(slug): Path<String>,
    Json(payload): Json<CreateReviewInput>,
) -> AppResult<Json<ProductReview>> {
    let review = state
        .discovery
        .create_review(&slug, &user.customer_id, &payload)
        .await?;
    Ok(Json(review))
}
