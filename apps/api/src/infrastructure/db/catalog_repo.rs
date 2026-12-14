use async_trait::async_trait;
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;

use crate::domain::models::{
    CatalogSnapshot, Category, Collection, DimensionsMm, Material, MaterialPbr, Product,
    ScaleOption,
};
use crate::domain::repositories::CatalogRepository;
use crate::error::{AppError, AppResult};

pub struct SqliteCatalogRepository {
    pool: SqlitePool,
}

impl SqliteCatalogRepository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl CatalogRepository for SqliteCatalogRepository {
    async fn load_catalog(&self) -> AppResult<CatalogSnapshot> {
        let material_rows = sqlx::query(
            "SELECT id, name, short_name, badge, is_default, tagline, description, process,
                    price_multiplier, weight_multiplier, lead_time_label,
                    swatch_hex, swatch_accent_hex,
                    pbr_color, pbr_metalness, pbr_roughness, pbr_clearcoat,
                    pbr_clearcoat_roughness, pbr_env_map_intensity
             FROM materials
             WHERE is_active = 1
             ORDER BY sort_order ASC",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to load materials: {e}")))?;

        let materials = material_rows
            .into_iter()
            .map(|r| Material {
                id: r.get("id"),
                name: r.get("name"),
                short_name: r.get("short_name"),
                badge: r.get("badge"),
                is_default: r.get::<i64, _>("is_default") == 1,
                tagline: r.get("tagline"),
                description: r.get("description"),
                process: r.get("process"),
                price_multiplier: r.get("price_multiplier"),
                weight_multiplier: r.get("weight_multiplier"),
                lead_time: r.get("lead_time_label"),
                swatch_hex: r.get("swatch_hex"),
                swatch_accent_hex: r.get("swatch_accent_hex"),
                pbr: MaterialPbr {
                    color: r.get("pbr_color"),
                    metalness: r.get("pbr_metalness"),
                    roughness: r.get("pbr_roughness"),
                    clearcoat: r.get("pbr_clearcoat"),
                    clearcoat_roughness: r.get("pbr_clearcoat_roughness"),
                    env_map_intensity: r.get("pbr_env_map_intensity"),
                },
            })
            .collect();

        let scale_rows = sqlx::query(
            "SELECT id, label, ratio_label, price_multiplier, dimension_multiplier, weight_multiplier
             FROM scale_options
             ORDER BY sort_order ASC",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to load scale options: {e}")))?;

        let scales = scale_rows
            .into_iter()
            .map(|r| ScaleOption {
                id: r.get("id"),
                label: r.get("label"),
                ratio: r.get("ratio_label"),
                price_multiplier: r.get("price_multiplier"),
                dimension_multiplier: r.get("dimension_multiplier"),
                weight_multiplier: r.get("weight_multiplier"),
            })
            .collect();

        let category_rows = sqlx::query("SELECT id, name FROM categories ORDER BY sort_order ASC")
            .fetch_all(&self.pool)
            .await
            .map_err(|e| AppError::Internal(format!("failed to load categories: {e}")))?;

        let categories = category_rows
            .into_iter()
            .map(|r| Category {
                id: r.get("id"),
                name: r.get("name"),
            })
            .collect();

        let collection_rows =
            sqlx::query("SELECT id, name FROM collections ORDER BY sort_order ASC")
                .fetch_all(&self.pool)
                .await
                .map_err(|e| AppError::Internal(format!("failed to load collections: {e}")))?;

        let collections = collection_rows
            .into_iter()
            .map(|r| Collection {
                id: r.get("id"),
                name: r.get("name"),
            })
            .collect();

        let tag_rows = sqlx::query("SELECT product_id, tag FROM product_tags")
            .fetch_all(&self.pool)
            .await
            .map_err(|e| AppError::Internal(format!("failed to load tags: {e}")))?;

        let mut tags_map: HashMap<String, Vec<String>> = HashMap::new();
        for row in tag_rows {
            let pid: String = row.get("product_id");
            let tag: String = row.get("tag");
            tags_map.entry(pid).or_default().push(tag);
        }

        let product_rows = sqlx::query(
            "SELECT p.id, p.slug, p.sku, p.name, p.subtitle, p.description,
                    c.name AS category_name, col.name AS collection_name,
                    p.edition_label, p.is_popular, p.is_trending, p.popularity_rank,
                    p.rating, p.review_count, p.base_price_inr, p.base_weight_grams,
                    p.width_mm, p.depth_mm, p.height_mm, p.model_type, p.model_asset_url, p.image_url
             FROM products p
             JOIN categories c ON c.id = p.category_id
             JOIN collections col ON col.id = p.collection_id
             WHERE p.is_active = 1
             ORDER BY p.popularity_rank ASC",
        )
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to load products: {e}")))?;

        let products = product_rows
            .into_iter()
            .map(|r| {
                let id: String = r.get("id");
                let tags = tags_map.remove(&id).unwrap_or_default();
                Product {
                    id,
                    slug: r.get("slug"),
                    sku: r.get("sku"),
                    name: r.get("name"),
                    subtitle: r.get("subtitle"),
                    description: r.get("description"),
                    category: r.get("category_name"),
                    collection: r.get("collection_name"),
                    edition: r.get("edition_label"),
                    is_popular: r.get::<i64, _>("is_popular") == 1,
                    is_trending: r.get::<i64, _>("is_trending") == 1,
                    popularity_rank: r.get("popularity_rank"),
                    rating: r.get("rating"),
                    review_count: r.get("review_count"),
                    base_price_inr: r.get("base_price_inr"),
                    base_weight_grams: r.get("base_weight_grams"),
                    dimensions_mm: DimensionsMm {
                        width: r.get("width_mm"),
                        depth: r.get("depth_mm"),
                        height: r.get("height_mm"),
                    },
                    model_type: r.get("model_type"),
                    model_asset_url: r.get("model_asset_url"),
                    image_url: r.get("image_url"),
                    tags,
                }
            })
            .collect();

        Ok(CatalogSnapshot {
            materials,
            scales,
            categories,
            collections,
            products,
        })
    }
}
