use axum::Json;
use axum::extract::{ConnectInfo, Extension, State};
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;

use crate::application::AppState;
use crate::application::auth_service::VerifyOtpResponse;
use crate::error::AppResult;

#[derive(Debug, Deserialize)]
pub struct RequestOtpPayload {
    pub phone: String,
}

#[derive(Debug, Serialize)]
pub struct RequestOtpResponse {
    pub status: &'static str,
    pub message: &'static str,
}

#[derive(Debug, Deserialize)]
pub struct VerifyOtpPayload {
    pub phone: String,
    pub otp: String,
}

fn extract_client_ip(
    headers: &HeaderMap,
    addr: Option<Extension<ConnectInfo<SocketAddr>>>,
) -> String {
    if let Some(forwarded) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok())
        && let Some(first_ip) = forwarded.split(',').next()
    {
        let trimmed = first_ip.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    addr.map(|Extension(ConnectInfo(sa))| sa.ip().to_string())
        .unwrap_or_else(|| "unknown".to_string())
}

pub async fn request_otp_handler(
    State(state): State<AppState>,
    headers: HeaderMap,
    addr: Option<Extension<ConnectInfo<SocketAddr>>>,
    Json(payload): Json<RequestOtpPayload>,
) -> AppResult<Json<RequestOtpResponse>> {
    let client_ip = extract_client_ip(&headers, addr);
    state.auth.request_otp(&payload.phone, &client_ip).await?;
    Ok(Json(RequestOtpResponse {
        status: "ok",
        message: "OTP dispatched",
    }))
}

pub async fn verify_otp_handler(
    State(state): State<AppState>,
    Json(payload): Json<VerifyOtpPayload>,
) -> AppResult<Json<VerifyOtpResponse>> {
    let res = state.auth.verify_otp(&payload.phone, &payload.otp).await?;
    Ok(Json(res))
}
