use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, header};
use sqlx::Row;

use crate::application::AppState;
use crate::domain::models::{
    CatalogSnapshot, ConfigureProductQuery, ConfiguredProductResponse, DimensionsMm,
    StudioTransform,
};
use crate::error::{AppError, AppResult};

pub async fn get_catalog_handler(
    State(state): State<AppState>,
) -> AppResult<(HeaderMap, Json<CatalogSnapshot>)> {
    let snapshot = state.catalog_repo.load_catalog().await?;
    let mut headers = HeaderMap::new();
    headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=60, stale-while-revalidate=300"),
    );
    Ok((headers, Json(snapshot)))
}

pub async fn get_product_cad_handler(
    Path(slug): Path<String>,
    State(state): State<AppState>,
) -> AppResult<(HeaderMap, Vec<u8>)> {
    let row = sqlx::query(
        "SELECT ca.stl_blob, ca.mime_type, ca.file_name
         FROM cad_assets ca
         JOIN products p ON p.id = ca.product_id
         WHERE p.slug = ?1 AND p.is_active = 1",
    )
    .bind(&slug)
    .fetch_optional(&state.db)
    .await
    .map_err(|e| AppError::Internal(format!("failed to load CAD asset: {e}")))?;

    let Some(row) = row else {
        return Err(AppError::NotFound(format!(
            "No CAD asset stored for product '{slug}'"
        )));
    };

    let bytes: Vec<u8> = row.get("stl_blob");
    let mime_type: String = row.get("mime_type");
    let file_name: String = row.get("file_name");

    let mut headers = HeaderMap::new();
    if let Ok(ct) = HeaderValue::from_str(&mime_type) {
        headers.insert(header::CONTENT_TYPE, ct);
    }
    if let Ok(cd) = HeaderValue::from_str(&format!("inline; filename=\"{file_name}\"")) {
        headers.insert(header::CONTENT_DISPOSITION, cd);
    }
    headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=3600"),
    );

    Ok((headers, bytes))
}

/// Computes the 3D viewport scale and plinth floor anchor in Rust so the frontend stays pure UI/UX.
pub fn compute_studio_transform(dimension_multiplier: f64) -> StudioTransform {
    let visual_scale = if dimension_multiplier <= 1.0 {
        dimension_multiplier.max(0.62)
    } else {
        (1.0 + (dimension_multiplier - 1.0) * 0.4).min(1.5)
    };
    let plinth_anchor_y = -1.2 * (1.0 - visual_scale);
    let photo_scale_multiplier = if dimension_multiplier <= 1.0 {
        dimension_multiplier.max(0.7)
    } else {
        (1.0 + (dimension_multiplier - 1.0) * 0.35).min(1.42)
    };

    StudioTransform {
        visual_scale,
        plinth_anchor_y,
        photo_scale_multiplier,
        camera_position: [2.8, 1.7, 3.4],
    }
}

pub async fn configure_product_handler(
    Path(slug): Path<String>,
    Query(query): Query<ConfigureProductQuery>,
    State(state): State<AppState>,
) -> AppResult<Json<ConfiguredProductResponse>> {
    let snapshot = state.catalog_repo.load_catalog().await?;

    let product = snapshot
        .products
        .iter()
        .find(|p| p.slug == slug)
        .ok_or_else(|| AppError::NotFound(format!("Product '{slug}' not found")))?;

    let material = query
        .material
        .as_deref()
        .and_then(|id| snapshot.materials.iter().find(|m| m.id == id))
        .or_else(|| snapshot.materials.iter().find(|m| m.is_default))
        .or_else(|| snapshot.materials.first())
        .cloned()
        .ok_or_else(|| AppError::Internal("No materials configured in catalog".to_string()))?;

    let scale = query
        .scale
        .as_deref()
        .and_then(|id| snapshot.scales.iter().find(|s| s.id == id))
        .or_else(|| snapshot.scales.iter().find(|s| s.id == "standard"))
        .or_else(|| snapshot.scales.first())
        .cloned()
        .ok_or_else(|| AppError::Internal("No scales configured in catalog".to_string()))?;

    let unit_price_inr = (product.base_price_inr as f64
        * material.price_multiplier
        * scale.price_multiplier)
        .round() as i64;
    let estimated_weight_grams =
        (product.base_weight_grams as f64 * material.weight_multiplier * scale.weight_multiplier)
            .round() as i64;

    let scaled_dimensions_mm = DimensionsMm {
        width: (product.dimensions_mm.width as f64 * scale.dimension_multiplier).round() as i64,
        depth: (product.dimensions_mm.depth as f64 * scale.dimension_multiplier).round() as i64,
        height: (product.dimensions_mm.height as f64 * scale.dimension_multiplier).round() as i64,
    };

    let studio_transform = compute_studio_transform(scale.dimension_multiplier);

    Ok(Json(ConfiguredProductResponse {
        product_slug: product.slug.clone(),
        material,
        scale,
        unit_price_inr,
        estimated_weight_grams,
        scaled_dimensions_mm,
        studio_transform,
    }))
}

#[cfg(test)]
mod tests {
    use super::compute_studio_transform;

    #[test]
    fn studio_transform_keeps_plinth_on_floor_plane() {
        for mult in [0.68_f64, 1.0, 1.6, 2.2] {
            let t = compute_studio_transform(mult);
            let floor_y = t.plinth_anchor_y + (-1.2 * t.visual_scale);
            assert!(
                (floor_y - (-1.2)).abs() < 1e-9,
                "floor_y drifted for mult={mult}: {floor_y}"
            );
        }
    }
}
