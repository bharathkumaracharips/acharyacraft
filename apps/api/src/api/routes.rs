use axum::Router;
use axum::http::{HeaderValue, Method};
use axum::routing::{delete, get, patch, post};
use tower_http::compression::CompressionLayer;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

use crate::api::{admin, auth, catalog, dev_db, discovery, events, health, me, orders};
use crate::application::AppState;

/// Builds the Axum router with CORS and tracing middleware.
pub fn build_router(state: AppState) -> Router {
    let cors = if state.config.cors_origin == "*" {
        CorsLayer::new()
            .allow_origin(Any)
            .allow_methods([
                Method::GET,
                Method::POST,
                Method::PATCH,
                Method::DELETE,
                Method::OPTIONS,
            ])
            .allow_headers(Any)
    } else {
        let origins: Vec<HeaderValue> = state
            .config
            .cors_origin
            .split(',')
            .filter_map(|s| s.trim().parse::<HeaderValue>().ok())
            .collect();
        if origins.is_empty() {
            CorsLayer::permissive()
        } else {
            CorsLayer::new()
                .allow_origin(origins)
                .allow_methods([
                    Method::GET,
                    Method::POST,
                    Method::PATCH,
                    Method::DELETE,
                    Method::OPTIONS,
                ])
                .allow_headers(Any)
        }
    };

    Router::new()
        .route("/api/health", get(health::health_handler))
        .route("/api/catalog", get(catalog::get_catalog_handler))
        .route("/api/search/suggest", get(discovery::suggest_handler))
        .route("/api/search", get(discovery::search_handler))
        .route(
            "/api/discovery/home",
            get(discovery::home_discovery_handler),
        )
        .route(
            "/api/products/{slug}",
            get(discovery::product_detail_handler),
        )
        .route(
            "/api/products/{slug}/cad",
            get(catalog::get_product_cad_handler),
        )
        .route(
            "/api/products/{slug}/configure",
            get(catalog::configure_product_handler),
        )
        .route(
            "/api/products/{slug}/reviews",
            get(discovery::list_reviews_handler).post(discovery::create_review_handler),
        )
        .route(
            "/api/shipping/serviceability",
            get(discovery::serviceability_handler),
        )
        .route(
            "/api/consent",
            get(events::get_consent_handler).put(events::put_consent_handler),
        )
        .route("/api/events", post(events::ingest_event_handler))
        .route("/api/grievances", post(events::create_grievance_handler))
        .route("/auth/otp/request", post(auth::request_otp_handler))
        .route("/auth/otp/verify", post(auth::verify_otp_handler))
        .route("/api/me", get(me::get_me_handler))
        .route("/api/me/settings", patch(me::update_settings_handler))
        .route("/api/me/addresses", post(me::add_address_handler))
        .route("/api/me/addresses/{id}", delete(me::delete_address_handler))
        .route(
            "/api/me/watchlist/toggle",
            post(me::toggle_watchlist_handler),
        )
        .route(
            "/api/orders",
            get(orders::list_orders_handler).post(orders::create_order_handler),
        )
        .route("/api/orders/track", get(orders::track_order_public_handler))
        .route("/api/orders/{order_number}", get(orders::get_order_handler))
        .route(
            "/api/dev/orders/{order_number}/status",
            patch(orders::dev_update_order_status_handler),
        )
        .route(
            "/api/promotions/validate",
            post(admin::validate_promo_handler),
        )
        .route(
            "/api/dev/admin/overview",
            get(admin::admin_overview_handler),
        )
        .route(
            "/api/dev/promotions",
            post(admin::admin_create_promotion_handler),
        )
        .route(
            "/api/dev/gift-cards",
            post(admin::admin_create_gift_card_handler),
        )
        .route("/api/dev/db/tables", get(dev_db::list_tables_handler))
        .route(
            "/api/dev/db/tables/{name}",
            get(dev_db::get_table_rows_handler),
        )
        .layer(CompressionLayer::new())
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
