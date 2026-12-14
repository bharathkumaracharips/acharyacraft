use sqlx::SqlitePool;
use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePoolOptions, SqliteSynchronous};
use std::str::FromStr;
use std::time::Duration;

/// Builds an industrial-grade SQLite connection pool with WAL mode, foreign keys, and migrations.
pub async fn init_sqlite_pool(database_url: &str) -> Result<SqlitePool, String> {
    if let Some(db_path) = database_url.strip_prefix("sqlite://")
        && !db_path.starts_with(':')
        && let Some(parent) = std::path::Path::new(db_path).parent()
        && !parent.as_os_str().is_empty()
    {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("failed to create sqlite directory: {e}"))?;
    }

    let connect_opts = SqliteConnectOptions::from_str(database_url)
        .map_err(|e| format!("invalid DATABASE_URL: {e}"))?
        .create_if_missing(true)
        .journal_mode(SqliteJournalMode::Wal)
        .synchronous(SqliteSynchronous::Normal)
        .foreign_keys(true)
        .busy_timeout(Duration::from_secs(5));

    let pool = SqlitePoolOptions::new()
        .max_connections(8)
        .connect_with(connect_opts)
        .await
        .map_err(|e| format!("failed to connect to SQLite: {e}"))?;

    let migrations_dir = std::path::Path::new(concat!(env!("CARGO_MANIFEST_DIR"), "/migrations"));
    let migrator = sqlx::migrate::Migrator::new(migrations_dir)
        .await
        .map_err(|e| format!("failed to load SQLite migrations: {e}"))?;
    migrator
        .run(&pool)
        .await
        .map_err(|e| format!("failed to run SQLite migrations: {e}"))?;

    Ok(pool)
}
