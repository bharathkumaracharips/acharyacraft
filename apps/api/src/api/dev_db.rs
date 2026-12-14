use axum::Json;
use axum::extract::{Path, State};
use serde::Serialize;
use serde_json::{Map, Value};
use sqlx::{Column, Row, TypeInfo, ValueRef};

use crate::application::AppState;
use crate::error::{AppError, AppResult};

#[derive(Serialize)]
pub struct TableSummary {
    pub name: String,
    #[serde(rename = "rowCount")]
    pub row_count: i64,
}

#[derive(Serialize)]
pub struct TablesListResponse {
    pub tables: Vec<TableSummary>,
}

#[derive(Serialize)]
pub struct TableDataResponse {
    pub table: String,
    pub columns: Vec<String>,
    pub rows: Vec<Map<String, Value>>,
    #[serde(rename = "totalRows")]
    pub total_rows: i64,
}

fn ensure_enabled(state: &AppState) -> AppResult<()> {
    if !state.config.enable_dev_db_inspector {
        return Err(AppError::NotFound(
            "dev DB inspector is disabled".to_string(),
        ));
    }
    Ok(())
}

pub async fn list_tables_handler(
    State(state): State<AppState>,
) -> AppResult<Json<TablesListResponse>> {
    ensure_enabled(&state)?;

    let table_names: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
         ORDER BY name ASC",
    )
    .fetch_all(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("failed to list tables: {e}")))?;

    let mut tables = Vec::with_capacity(table_names.len());
    for name in table_names {
        let count_sql = format!("SELECT COUNT(*) FROM \"{name}\"");
        let row_count: i64 = sqlx::query_scalar(&count_sql)
            .fetch_one(&state.db)
            .await
            .map_err(|e| AppError::Internal(format!("failed to count {name}: {e}")))?;
        tables.push(TableSummary { name, row_count });
    }

    Ok(Json(TablesListResponse { tables }))
}

pub async fn get_table_rows_handler(
    State(state): State<AppState>,
    Path(table_name): Path<String>,
) -> AppResult<Json<TableDataResponse>> {
    ensure_enabled(&state)?;

    // Strictly validate table name against sqlite_master to prevent SQL injection
    let exists: Option<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master
         WHERE type = 'table' AND name = ? AND name NOT LIKE 'sqlite_%'",
    )
    .bind(&table_name)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("failed to verify table: {e}")))?;

    let Some(safe_name) = exists else {
        return Err(AppError::NotFound(format!(
            "table '{table_name}' not found"
        )));
    };

    let count_sql = format!("SELECT COUNT(*) FROM \"{safe_name}\"");
    let total_rows: i64 = sqlx::query_scalar(&count_sql)
        .fetch_one(&state.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to count rows: {e}")))?;

    let pragma_sql = format!("PRAGMA table_info(\"{safe_name}\")");
    let pragma_rows = sqlx::query(&pragma_sql)
        .fetch_all(&state.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to inspect columns: {e}")))?;
    let columns: Vec<String> = pragma_rows
        .into_iter()
        .map(|r| r.get::<String, _>("name"))
        .collect();

    let select_sql = format!("SELECT * FROM \"{safe_name}\" LIMIT 200");
    let db_rows = sqlx::query(&select_sql)
        .fetch_all(&state.db)
        .await
        .map_err(|e| AppError::Internal(format!("failed to query rows: {e}")))?;

    let mut rows = Vec::with_capacity(db_rows.len());
    for row in db_rows {
        let mut map = Map::new();
        for (idx, col) in row.columns().iter().enumerate() {
            let col_name = col.name().to_string();
            let raw = row
                .try_get_raw(idx)
                .map_err(|e| AppError::Internal(format!("row read error: {e}")))?;

            let json_val = if raw.is_null() {
                Value::Null
            } else {
                match raw.type_info().name() {
                    "INTEGER" => row
                        .try_get::<i64, _>(idx)
                        .map(Value::from)
                        .unwrap_or(Value::Null),
                    "REAL" => row
                        .try_get::<f64, _>(idx)
                        .ok()
                        .and_then(serde_json::Number::from_f64)
                        .map(Value::Number)
                        .unwrap_or(Value::Null),
                    "BLOB" => row
                        .try_get::<Vec<u8>, _>(idx)
                        .map(|b| Value::String(format!("<{} bytes>", b.len())))
                        .unwrap_or(Value::Null),
                    _ => row
                        .try_get::<String, _>(idx)
                        .map(Value::String)
                        .unwrap_or(Value::Null),
                }
            };
            map.insert(col_name, json_val);
        }
        rows.push(map);
    }

    Ok(Json(TableDataResponse {
        table: safe_name,
        columns,
        rows,
        total_rows,
    }))
}
