use axum::extract::FromRequestParts;
use axum::http::header::AUTHORIZATION;
use axum::http::request::Parts;
use jsonwebtoken::{DecodingKey, Validation, decode};

use crate::application::AppState;
use crate::application::auth_service::JwtClaims;
use crate::error::AppError;

/// Extracts and validates the `Authorization: Bearer <jwt>` token from incoming requests.
#[derive(Debug, Clone)]
pub struct AuthenticatedUser {
    pub customer_id: String,
    pub phone: String,
}

impl FromRequestParts<AppState> for AuthenticatedUser {
    type Rejection = AppError;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &AppState,
    ) -> Result<Self, Self::Rejection> {
        let auth_header = parts
            .headers
            .get(AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .ok_or_else(|| AppError::Unauthorized("missing Authorization header".to_string()))?;

        let token = auth_header
            .strip_prefix("Bearer ")
            .map(str::trim)
            .filter(|t| !t.is_empty())
            .ok_or_else(|| AppError::Unauthorized("invalid Bearer token".to_string()))?;

        let token_data = decode::<JwtClaims>(
            token,
            &DecodingKey::from_secret(state.config.jwt_secret.as_bytes()),
            &Validation::default(),
        )
        .map_err(|_| AppError::Unauthorized("invalid or expired session token".to_string()))?;

        Ok(Self {
            customer_id: token_data.claims.sub,
            phone: token_data.claims.phone,
        })
    }
}
