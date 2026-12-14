use std::net::SocketAddr;

use api::api::routes::build_router;
use api::build_app_state;
use api::config::AppConfig;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();

    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info,api=debug")),
        )
        .init();

    let config = AppConfig::from_env().expect("invalid configuration");
    let addr = config.socket_addr();

    let state = build_app_state(config)
        .await
        .expect("failed to initialize application state");
    let router = build_router(state);

    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("failed to bind TCP listener");

    tracing::info!("Acharya Craft API listening on http://{addr}");
    axum::serve(
        listener,
        router.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    .expect("server error");
}
