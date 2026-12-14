use redis::AsyncCommands;
use redis::aio::ConnectionManager;
use serde::Serialize;
use serde_json::Value;
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use uuid::Uuid;

use crate::application::telemetry_service::TelemetryService;
use crate::domain::models::{DimensionsMm, Product};
use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize)]
pub struct RankedProduct {
    pub product: Product,
    pub score: f64,
    #[serde(rename = "sourceChannel")]
    pub source_channel: String,
    #[serde(rename = "stockCount")]
    pub stock_count: i64,
    #[serde(rename = "prior30DayLowestInr")]
    pub prior_30_day_lowest_inr: i64,
}

#[derive(Debug, Serialize)]
pub struct SearchResponse {
    #[serde(rename = "requestId")]
    pub request_id: String,
    #[serde(rename = "normalizedQuery")]
    pub normalized_query: String,
    pub results: Vec<RankedProduct>,
}

#[derive(Debug, Serialize)]
pub struct AutocompleteSuggestion {
    pub text: String,
    pub kind: &'static str,
    pub slug: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct HomeDiscoveryResponse {
    #[serde(rename = "requestId")]
    pub request_id: String,
    pub personalized: bool,
    #[serde(rename = "circuitBreakerFallback")]
    pub circuit_breaker_fallback: bool,
    pub recommended: Vec<RankedProduct>,
    pub trending: Vec<RankedProduct>,
    #[serde(rename = "recentlyViewed")]
    pub recently_viewed: Vec<RankedProduct>,
}

#[derive(Debug, Serialize)]
pub struct PdpDisclosures {
    #[serde(rename = "hsnCode")]
    pub hsn_code: String,
    #[serde(rename = "countryOfOrigin")]
    pub country_of_origin: String,
    #[serde(rename = "warrantyTerms")]
    pub warranty_terms: String,
    #[serde(rename = "returnPolicyTerms")]
    pub return_policy_terms: String,
    #[serde(rename = "prior30DayLowestInr")]
    pub prior_30_day_lowest_inr: i64,
    #[serde(rename = "stockCount")]
    pub stock_count: i64,
}

#[derive(Debug, Serialize)]
pub struct ProductDetailResponse {
    #[serde(rename = "requestId")]
    pub request_id: String,
    pub product: Product,
    pub disclosures: PdpDisclosures,
    #[serde(rename = "similarProducts")]
    pub similar_products: Vec<RankedProduct>,
}

/// Curated Hinglish, phonetic & synonym expansion for Indian collectible queries.
fn expand_hinglish_query(raw: &str) -> (String, bool) {
    let mut sort_budget = false;
    let mut expanded_tokens = Vec::new();

    for token in raw.to_lowercase().split_whitespace() {
        let mapped = match token {
            "ganpati" | "bappa" | "vinayaka" => "ganesha",
            "mahadev" | "bholenath" | "shankara" => "shiva",
            "murti" | "moorti" | "bhagwan" | "mandir" => "idol",
            "sasta" | "budget" | "kam" => {
                sort_budget = true;
                "idol"
            }
            "sajawat" | "ghar" | "kamra" => "decor",
            "chandi" => "silver",
            "loha" => "iron",
            "samurai" | "ninja" | "otaku" => "anime",
            "hero" | "batman" | "film" => "movie",
            other => other,
        };
        expanded_tokens.push(mapped.to_string());
    }

    (expanded_tokens.join(" "), sort_budget)
}

#[derive(Clone)]
struct EnrichedRow {
    product: Product,
    stock_count: i64,
    unit_margin_inr: i64,
    prior_30_day_lowest_inr: i64,
}

pub struct DiscoveryService {
    db: SqlitePool,
    redis: ConnectionManager,
    telemetry: TelemetryService,
}

impl DiscoveryService {
    pub fn new(db: SqlitePool, redis: ConnectionManager) -> Self {
        let telemetry = TelemetryService::new(db.clone(), redis.clone());
        Self {
            db,
            redis,
            telemetry,
        }
    }

    async fn load_in_stock_products(&self) -> AppResult<Vec<EnrichedRow>> {
        let tag_rows = sqlx::query("SELECT product_id, tag FROM product_tags")
            .fetch_all(&self.db)
            .await
            .map_err(|e| AppError::Internal(format!("tags query error: {e}")))?;
        let mut tags_map: HashMap<String, Vec<String>> = HashMap::new();
        for row in tag_rows {
            tags_map
                .entry(row.get("product_id"))
                .or_default()
                .push(row.get("tag"));
        }

        let price_rows = sqlx::query(
            "SELECT product_id, MIN(price_inr) AS min_price
             FROM sku_price_history
             WHERE material_id = 'resin-cast'
               AND scale_id = 'standard'
               AND recorded_at >= datetime('now', '-30 days')
             GROUP BY product_id",
        )
        .fetch_all(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("price ledger error: {e}")))?;
        let mut min_price_map: HashMap<String, i64> = HashMap::new();
        for row in price_rows {
            min_price_map.insert(row.get("product_id"), row.get("min_price"));
        }

        let rows = sqlx::query(
            "SELECT p.id, p.slug, p.sku, p.name, p.subtitle, p.description,
                    c.name AS category_name, col.name AS collection_name,
                    p.edition_label, p.is_popular, p.is_trending, p.popularity_rank,
                    p.rating, p.review_count, p.base_price_inr, p.base_weight_grams,
                    p.width_mm, p.depth_mm, p.height_mm, p.model_type, p.model_asset_url, p.image_url,
                    p.stock_count, p.unit_margin_inr
             FROM products p
             JOIN categories c ON c.id = p.category_id
             JOIN collections col ON col.id = p.collection_id
             WHERE p.is_active = 1 AND p.stock_count > 0
             ORDER BY p.popularity_rank ASC",
        )
        .fetch_all(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("products query error: {e}")))?;

        Ok(rows
            .into_iter()
            .map(|r| {
                let id: String = r.get("id");
                let base_price: i64 = r.get("base_price_inr");
                let prior_min = min_price_map.get(&id).copied().unwrap_or(base_price);
                let tags = tags_map.remove(&id).unwrap_or_default();
                EnrichedRow {
                    product: Product {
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
                        base_price_inr: base_price,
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
                    },
                    stock_count: r.get("stock_count"),
                    unit_margin_inr: r.get("unit_margin_inr"),
                    prior_30_day_lowest_inr: prior_min,
                }
            })
            .collect())
    }

    async fn is_pincode_serviceable(&self, pincode: Option<&str>) -> AppResult<bool> {
        let Some(pin) = pincode.map(str::trim).filter(|p| !p.is_empty()) else {
            return Ok(true);
        };
        let count: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM serviceable_pincodes WHERE pincode = ?")
                .bind(pin)
                .fetch_one(&self.db)
                .await
                .map_err(|e| AppError::Internal(format!("pincode lookup error: {e}")))?;
        Ok(count > 0)
    }

    /// Prefix + Hinglish autocomplete suggestions.
    pub async fn autocomplete(&self, raw_q: &str) -> AppResult<Vec<AutocompleteSuggestion>> {
        let trimmed = raw_q.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }
        let (normalized, _) = expand_hinglish_query(trimmed);
        let pattern = format!("%{normalized}%");
        let raw_pattern = format!("%{}%", trimmed.to_lowercase());

        let rows = sqlx::query(
            "SELECT DISTINCT p.name, p.slug, c.name AS category_name
             FROM products p
             JOIN categories c ON c.id = p.category_id
             LEFT JOIN product_tags pt ON pt.product_id = p.id
             WHERE p.is_active = 1 AND p.stock_count > 0
               AND (
                    LOWER(p.name) LIKE ? OR LOWER(p.name) LIKE ?
                    OR LOWER(c.name) LIKE ? OR LOWER(pt.tag) LIKE ?
               )
             ORDER BY p.popularity_rank ASC
             LIMIT 6",
        )
        .bind(&pattern)
        .bind(&raw_pattern)
        .bind(&pattern)
        .bind(&pattern)
        .fetch_all(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("autocomplete query error: {e}")))?;

        Ok(rows
            .into_iter()
            .map(|r| AutocompleteSuggestion {
                text: r.get("name"),
                kind: "product",
                slug: Some(r.get("slug")),
            })
            .collect())
    }

    /// Parallel BM25 (FTS5) + Token/Attribute Similarity merged via RRF (k = 60).
    pub async fn hybrid_search(
        &self,
        raw_q: &str,
        category: Option<&str>,
        collection: Option<&str>,
        pincode: Option<&str>,
    ) -> AppResult<SearchResponse> {
        let request_id = Uuid::new_v4().to_string();
        let (normalized_query, sort_budget) = expand_hinglish_query(raw_q);

        if !self.is_pincode_serviceable(pincode).await? {
            return Ok(SearchResponse {
                request_id,
                normalized_query,
                results: Vec::new(),
            });
        }

        let all_rows = self.load_in_stock_products().await?;
        let filtered: Vec<EnrichedRow> = all_rows
            .into_iter()
            .filter(|r| {
                if let Some(cat) = category.filter(|c| !c.is_empty() && *c != "All")
                    && r.product.category != cat
                {
                    return false;
                }
                if let Some(col) = collection.filter(|c| !c.is_empty() && *c != "All")
                    && r.product.collection != col
                {
                    return false;
                }
                true
            })
            .collect();

        if normalized_query.trim().is_empty() {
            let results = filtered
                .into_iter()
                .map(|r| RankedProduct {
                    score: 1.0 / (r.product.popularity_rank as f64),
                    product: r.product,
                    source_channel: "catalog_popular".to_string(),
                    stock_count: r.stock_count,
                    prior_30_day_lowest_inr: r.prior_30_day_lowest_inr,
                })
                .collect();
            return Ok(SearchResponse {
                request_id,
                normalized_query,
                results,
            });
        }

        // 1. BM25 retrieval via SQLite FTS5
        let fts_query = normalized_query
            .split_whitespace()
            .map(|t| format!("\"{}\"*", t.replace('"', "")))
            .collect::<Vec<_>>()
            .join(" OR ");

        let bm25_rows = if !fts_query.is_empty() {
            sqlx::query(
                "SELECT product_id, bm25(products_fts) AS rank_score
                 FROM products_fts
                 WHERE products_fts MATCH ?
                 ORDER BY rank_score ASC
                 LIMIT 50",
            )
            .bind(&fts_query)
            .fetch_all(&self.db)
            .await
            .unwrap_or_default()
        } else {
            Vec::new()
        };

        let mut bm25_rank: HashMap<String, usize> = HashMap::new();
        for (idx, row) in bm25_rows.into_iter().enumerate() {
            bm25_rank.insert(row.get("product_id"), idx + 1);
        }

        // 2. Dense-style token & fuzzy attribute similarity ranking
        let query_tokens: Vec<&str> = normalized_query.split_whitespace().collect();
        let mut sim_scored: Vec<(String, f64)> = filtered
            .iter()
            .map(|r| {
                let doc = format!(
                    "{} {} {} {} {} {}",
                    r.product.name,
                    r.product.subtitle,
                    r.product.category,
                    r.product.collection,
                    r.product.sku,
                    r.product.tags.join(" ")
                )
                .to_lowercase();
                let mut hits = 0.0;
                for qt in &query_tokens {
                    if doc.contains(qt) {
                        hits += 1.0;
                    }
                }
                let sim = if query_tokens.is_empty() {
                    0.0
                } else {
                    hits / (query_tokens.len() as f64)
                };
                (r.product.id.clone(), sim)
            })
            .filter(|(_, sim)| *sim > 0.0)
            .collect();

        sim_scored.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));
        let mut vec_rank: HashMap<String, usize> = HashMap::new();
        for (idx, (pid, _)) in sim_scored.into_iter().enumerate() {
            vec_rank.insert(pid, idx + 1);
        }

        // 3. Reciprocal Rank Fusion (RRF, k = 60)
        const RRF_K: f64 = 60.0;
        let mut merged: Vec<RankedProduct> = filtered
            .into_iter()
            .filter_map(|r| {
                let r_bm25 = bm25_rank.get(&r.product.id).copied();
                let r_vec = vec_rank.get(&r.product.id).copied();
                if r_bm25.is_none() && r_vec.is_none() {
                    return None;
                }
                let mut rrf_score = 0.0;
                if let Some(rank) = r_bm25 {
                    rrf_score += 1.0 / (RRF_K + rank as f64);
                }
                if let Some(rank) = r_vec {
                    rrf_score += 1.0 / (RRF_K + rank as f64);
                }
                // Mild margin/popularity tie-breaker
                let tie_break = (r.unit_margin_inr as f64) * 0.00001;
                Some(RankedProduct {
                    score: rrf_score + tie_break,
                    product: r.product,
                    source_channel: "hybrid_rrf".to_string(),
                    stock_count: r.stock_count,
                    prior_30_day_lowest_inr: r.prior_30_day_lowest_inr,
                })
            })
            .collect();

        if sort_budget {
            merged.sort_by_key(|item| item.product.base_price_inr);
        } else {
            merged.sort_by(|a, b| {
                b.score
                    .partial_cmp(&a.score)
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
        }

        Ok(SearchResponse {
            request_id,
            normalized_query,
            results: merged,
        })
    }

    /// Personalized Homepage Discovery with 120 ms Circuit Breaker & DPDP Consent Gate.
    pub async fn home_discovery(
        &self,
        actor_id: Option<&str>,
        pincode: Option<&str>,
    ) -> AppResult<HomeDiscoveryResponse> {
        let request_id = Uuid::new_v4().to_string();
        if !self.is_pincode_serviceable(pincode).await? {
            return Ok(HomeDiscoveryResponse {
                request_id,
                personalized: false,
                circuit_breaker_fallback: false,
                recommended: Vec::new(),
                trending: Vec::new(),
                recently_viewed: Vec::new(),
            });
        }

        let all_rows = self.load_in_stock_products().await?;
        let trending: Vec<RankedProduct> = all_rows
            .iter()
            .filter(|r| r.product.is_popular || r.product.is_trending)
            .map(|r| RankedProduct {
                product: r.product.clone(),
                score: 1.0 / (r.product.popularity_rank as f64),
                source_channel: "trending_bestseller".to_string(),
                stock_count: r.stock_count,
                prior_30_day_lowest_inr: r.prior_30_day_lowest_inr,
            })
            .collect();

        let Some(actor) = actor_id.map(str::trim).filter(|a| !a.is_empty()) else {
            return Ok(HomeDiscoveryResponse {
                request_id,
                personalized: false,
                circuit_breaker_fallback: false,
                recommended: apply_diversity_cap(trending.clone(), 3, 8),
                trending,
                recently_viewed: Vec::new(),
            });
        };

        let consent = self.telemetry.get_consent(actor).await?;
        if consent.is_minor || !consent.personalized_feeds {
            return Ok(HomeDiscoveryResponse {
                request_id,
                personalized: false,
                circuit_breaker_fallback: false,
                recommended: apply_diversity_cap(trending.clone(), 3, 8),
                trending,
                recently_viewed: Vec::new(),
            });
        }

        // 120 ms Circuit Breaker around Redis session scoring
        let scoring_future = self.score_with_redis_session(actor, &all_rows);
        match tokio::time::timeout(Duration::from_millis(120), scoring_future).await {
            Ok(Ok((recommended, recently_viewed))) => Ok(HomeDiscoveryResponse {
                request_id,
                personalized: true,
                circuit_breaker_fallback: false,
                recommended: apply_diversity_cap(recommended, 3, 8),
                trending,
                recently_viewed,
            }),
            _ => Ok(HomeDiscoveryResponse {
                request_id,
                personalized: false,
                circuit_breaker_fallback: true,
                recommended: apply_diversity_cap(trending.clone(), 3, 8),
                trending,
                recently_viewed: Vec::new(),
            }),
        }
    }

    async fn score_with_redis_session(
        &self,
        actor_id: &str,
        all_rows: &[EnrichedRow],
    ) -> AppResult<(Vec<RankedProduct>, Vec<RankedProduct>)> {
        let mut conn = self.redis.clone();
        let redis_key = format!("sess:events:{actor_id}");
        let raw_events: Vec<(String, f64)> = conn
            .zrevrange_withscores(&redis_key, 0, 29)
            .await
            .map_err(|e| AppError::Internal(format!("Redis session read error: {e}")))?;

        let now_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0);

        // Fast lambda: 45-minute half-life
        let half_life_ms = 45.0 * 60.0 * 1000.0;
        let lambda = std::f64::consts::LN_2 / half_life_ms;

        let mut category_affinity: HashMap<String, f64> = HashMap::new();
        let mut viewed_skus: Vec<String> = Vec::new();

        for (json_str, ts_ms) in raw_events {
            let Ok(val) = serde_json::from_str::<Value>(&json_str) else {
                continue;
            };
            let event_name = val["event_name"].as_str().unwrap_or_default();
            let weight = match event_name {
                "product_list_click" => 1.0,
                "product_view" => 2.0,
                "cart_action" => 5.0,
                "transaction" => 10.0,
                _ => 0.0,
            };
            let age_ms = (now_ms - ts_ms).max(0.0);
            let decayed = weight * (-lambda * age_ms).exp();

            if let Some(cat) = val.get("category_path").and_then(|v| v.as_str()) {
                *category_affinity.entry(cat.to_string()).or_insert(0.0) += decayed;
            }
            if let Some(sku) = val.get("sku").and_then(|v| v.as_str()) {
                if event_name == "product_view" && !viewed_skus.contains(&sku.to_string()) {
                    viewed_skus.push(sku.to_string());
                }
                if let Some(found) = all_rows
                    .iter()
                    .find(|r| r.product.sku == sku || r.product.id == sku)
                {
                    *category_affinity
                        .entry(found.product.category.clone())
                        .or_insert(0.0) += decayed;
                }
            }
        }

        let mut recommended: Vec<RankedProduct> = all_rows
            .iter()
            .map(|r| {
                let aff = category_affinity
                    .get(&r.product.category)
                    .copied()
                    .unwrap_or(0.0);
                let pop = 1.0 / (r.product.popularity_rank as f64);
                RankedProduct {
                    product: r.product.clone(),
                    score: aff * 2.0 + pop,
                    source_channel: if aff > 0.0 {
                        "session_affinity".to_string()
                    } else {
                        "catalog_popular".to_string()
                    },
                    stock_count: r.stock_count,
                    prior_30_day_lowest_inr: r.prior_30_day_lowest_inr,
                }
            })
            .collect();

        recommended.sort_by(|a, b| {
            b.score
                .partial_cmp(&a.score)
                .unwrap_or(std::cmp::Ordering::Equal)
        });

        let recently_viewed: Vec<RankedProduct> = viewed_skus
            .into_iter()
            .filter_map(|sku| {
                all_rows
                    .iter()
                    .find(|r| r.product.sku == sku || r.product.id == sku)
                    .map(|r| RankedProduct {
                        product: r.product.clone(),
                        score: 1.0,
                        source_channel: "recently_viewed".to_string(),
                        stock_count: r.stock_count,
                        prior_30_day_lowest_inr: r.prior_30_day_lowest_inr,
                    })
            })
            .take(4)
            .collect();

        Ok((recommended, recently_viewed))
    }

    pub async fn get_product_detail(&self, slug: &str) -> AppResult<ProductDetailResponse> {
        let request_id = Uuid::new_v4().to_string();
        let all_rows = self.load_in_stock_products().await?;
        let target = all_rows
            .iter()
            .find(|r| r.product.slug == slug || r.product.id == slug)
            .ok_or_else(|| AppError::NotFound(format!("product '{slug}' not found")))?;

        let disc_row = sqlx::query(
            "SELECT hsn_code, country_of_origin, warranty_terms, return_policy_terms
             FROM products WHERE id = ?",
        )
        .bind(&target.product.id)
        .fetch_one(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("disclosure query error: {e}")))?;

        let similar_products: Vec<RankedProduct> = all_rows
            .iter()
            .filter(|r| {
                r.product.id != target.product.id
                    && (r.product.category == target.product.category
                        || r.product.collection == target.product.collection)
            })
            .take(4)
            .map(|r| RankedProduct {
                product: r.product.clone(),
                score: 1.0 / (r.product.popularity_rank as f64),
                source_channel: "content_similarity".to_string(),
                stock_count: r.stock_count,
                prior_30_day_lowest_inr: r.prior_30_day_lowest_inr,
            })
            .collect();

        Ok(ProductDetailResponse {
            request_id,
            product: target.product.clone(),
            disclosures: PdpDisclosures {
                hsn_code: disc_row.get("hsn_code"),
                country_of_origin: disc_row.get("country_of_origin"),
                warranty_terms: disc_row.get("warranty_terms"),
                return_policy_terms: disc_row.get("return_policy_terms"),
                prior_30_day_lowest_inr: target.prior_30_day_lowest_inr,
                stock_count: target.stock_count,
            },
            similar_products,
        })
    }
}

/// Subcategory diversity cap: max `max_per_category` items per `limit`-slot viewport.
fn apply_diversity_cap(
    items: Vec<RankedProduct>,
    max_per_category: usize,
    limit: usize,
) -> Vec<RankedProduct> {
    let mut counts: HashMap<String, usize> = HashMap::new();
    let mut result = Vec::with_capacity(limit);

    for item in items {
        let count = counts.entry(item.product.category.clone()).or_insert(0);
        if *count < max_per_category {
            *count += 1;
            result.push(item);
            if result.len() >= limit {
                break;
            }
        }
    }
    result
}
