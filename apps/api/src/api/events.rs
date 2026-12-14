use axum::Json;
use axum::extract::{Query, State};
use serde::Deserialize;
use serde_json::Value;

use crate::application::AppState;
use crate::application::telemetry_service::{
    ConsentFlags, CreateGrievanceInput, EventIngestResponse, GrievanceTicketResponse,
    UpdateConsentInput,
};
use crate::error::AppResult;

#[derive(Debug, Deserialize)]
pub struct ConsentQuery {
    #[serde(rename = "actorId")]
    pub actor_id: String,
}

pub async fn get_consent_handler(
    State(state): State<AppState>,
    Query(query): Query<ConsentQuery>,
) -> AppResult<Json<ConsentFlags>> {
    let flags = state.telemetry.get_consent(&query.actor_id).await?;
    Ok(Json(flags))
}

pub async fn put_consent_handler(
    State(state): State<AppState>,
    Json(payload): Json<UpdateConsentInput>,
) -> AppResult<Json<ConsentFlags>> {
    let flags = state.telemetry.upsert_consent(None, &payload).await?;
    Ok(Json(flags))
}

pub async fn ingest_event_handler(
    State(state): State<AppState>,
    Json(payload): Json<Value>,
) -> AppResult<Json<EventIngestResponse>> {
    let res = state.telemetry.ingest_event(payload).await?;
    Ok(Json(res))
}

pub async fn create_grievance_handler(
    State(state): State<AppState>,
    Json(payload): Json<CreateGrievanceInput>,
) -> AppResult<Json<GrievanceTicketResponse>> {
    let ticket = state.telemetry.create_grievance(None, &payload).await?;
    Ok(Json(ticket))
}
