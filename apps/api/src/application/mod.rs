pub mod auth_service;
pub mod discovery_service;
pub mod telemetry_service;

use std::sync::Arc;

use sqlx::SqlitePool;

use crate::application::auth_service::AuthService;
use crate::application::discovery_service::DiscoveryService;
use crate::application::telemetry_service::TelemetryService;
use crate::config::AppConfig;
use crate::domain::repositories::{CatalogRepository, CustomerRepository, OrderRepository};

/// Shared application state injected into Axum handlers.
#[derive(Clone)]
pub struct AppState {
    pub config: AppConfig,
    pub db: SqlitePool,
    pub auth: Arc<AuthService>,
    pub telemetry: Arc<TelemetryService>,
    pub discovery: Arc<DiscoveryService>,
    pub catalog_repo: Arc<dyn CatalogRepository>,
    pub customer_repo: Arc<dyn CustomerRepository>,
    pub order_repo: Arc<dyn OrderRepository>,
}

impl AppState {
    #[allow(clippy::too_many_arguments)]
    pub fn new(
        config: AppConfig,
        db: SqlitePool,
        auth: Arc<AuthService>,
        telemetry: Arc<TelemetryService>,
        discovery: Arc<DiscoveryService>,
        catalog_repo: Arc<dyn CatalogRepository>,
        customer_repo: Arc<dyn CustomerRepository>,
        order_repo: Arc<dyn OrderRepository>,
    ) -> Self {
        Self {
            config,
            db,
            auth,
            telemetry,
            discovery,
            catalog_repo,
            customer_repo,
            order_repo,
        }
    }
}
