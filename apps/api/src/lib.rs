pub mod api;
pub mod application;
pub mod config;
pub mod domain;
pub mod error;
pub mod infrastructure;

use std::sync::Arc;

use redis::aio::ConnectionManager;

use crate::application::AppState;
use crate::application::auth_service::AuthService;
use crate::application::discovery_service::DiscoveryService;
use crate::application::telemetry_service::TelemetryService;
use crate::config::AppConfig;
use crate::infrastructure::db::catalog_repo::SqliteCatalogRepository;
use crate::infrastructure::db::customer_repo::SqliteCustomerRepository;
use crate::infrastructure::db::order_repo::SqliteOrderRepository;
use crate::infrastructure::db::sqlite_pool::init_sqlite_pool;
use crate::infrastructure::sms::build_sms_provider;

/// Connects to SQLite (WAL + migrations), Redis, and builds AppState.
pub async fn build_app_state(config: AppConfig) -> Result<AppState, String> {
    let db = init_sqlite_pool(&config.database_url).await?;

    let redis_client = redis::Client::open(config.redis_url.as_str())
        .map_err(|e| format!("invalid REDIS_URL: {e}"))?;
    let redis_conn = ConnectionManager::new(redis_client)
        .await
        .map_err(|e| format!("failed to connect to Redis: {e}"))?;

    let sms_provider = build_sms_provider(&config)?;
    let auth = Arc::new(AuthService::new(
        config.clone(),
        redis_conn.clone(),
        db.clone(),
        sms_provider,
    ));
    let telemetry = Arc::new(TelemetryService::new(db.clone(), redis_conn.clone()));
    let discovery = Arc::new(DiscoveryService::new(db.clone(), redis_conn));

    let catalog_repo = Arc::new(SqliteCatalogRepository::new(db.clone()));
    let customer_repo = Arc::new(SqliteCustomerRepository::new(db.clone()));
    let order_repo = Arc::new(SqliteOrderRepository::new(db.clone()));

    Ok(AppState::new(
        config,
        db,
        auth,
        telemetry,
        discovery,
        catalog_repo,
        customer_repo,
        order_repo,
    ))
}
