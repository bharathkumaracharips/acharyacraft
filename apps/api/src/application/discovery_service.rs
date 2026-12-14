use redis::AsyncCommands;
use redis::aio::ConnectionManager;
use serde::{Deserialize, Serialize};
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

#[derive(Debug, Serialize)]
pub struct ServiceabilityResponse {
    pub pincode: String,
    pub serviceable: bool,
    pub city: Option<String>,
    pub state: Option<String>,
    #[serde(rename = "codEligible")]
    pub cod_eligible: bool,
    #[serde(rename = "estimatedDays")]
    pub estimated_days: Option<i64>,
    #[serde(rename = "leadTimeLabel")]
    pub lead_time_label: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ProductReview {
    pub id: String,
    #[serde(rename = "authorName")]
    pub author_name: String,
    pub rating: i64,
    #[serde(rename = "materialId")]
    pub material_id: String,
    pub title: String,
    pub comment: String,
    #[serde(rename = "isVerifiedBuyer")]
    pub is_verified_buyer: bool,
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

#[derive(Debug, Serialize)]
pub struct ProductReviewsResponse {
    #[serde(rename = "averageRating")]
    pub average_rating: f64,
    #[serde(rename = "totalReviews")]
    pub total_reviews: i64,
    pub reviews: Vec<ProductReview>,
}

#[derive(Debug, Deserialize)]
pub struct CreateReviewInput {
    pub rating: i64,
    #[serde(rename = "materialId")]
    pub material_id: String,
    pub title: String,
    pub comment: String,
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

    pub async fn check_serviceability(
        &self,
        pincode: &str,
        material_id: Option<&str>,
    ) -> AppResult<ServiceabilityResponse> {
        let cleaned: String = pincode.chars().filter(|c| c.is_ascii_digit()).collect();
        if cleaned.len() != 6 {
            return Err(AppError::BadRequest(
                "Enter a valid 6-digit Indian pincode".to_string(),
            ));
        }

        let row = sqlx::query(
            "SELECT city, state, cod_eligible, estimated_days
             FROM serviceable_pincodes
             WHERE pincode = ?",
        )
        .bind(&cleaned)
        .fetch_optional(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("pincode lookup error: {e}")))?;

        let mat_id = material_id.unwrap_or("resin-cast");
        let lead_time_label: Option<String> =
            sqlx::query_scalar("SELECT lead_time_label FROM materials WHERE id = ?")
                .bind(mat_id)
                .fetch_optional(&self.db)
                .await
                .map_err(|e| AppError::Internal(format!("material lookup error: {e}")))?;

        let cod_allowed_for_material = mat_id != "sterling-silver";

        match row {
            Some(r) => Ok(ServiceabilityResponse {
                pincode: cleaned,
                serviceable: true,
                city: Some(r.get("city")),
                state: Some(r.get("state")),
                cod_eligible: r.get::<i64, _>("cod_eligible") == 1 && cod_allowed_for_material,
                estimated_days: Some(r.get("estimated_days")),
                lead_time_label,
            }),
            None => Ok(ServiceabilityResponse {
                pincode: cleaned,
                serviceable: true,
                city: Some("Pan-India Standard Zone".to_string()),
                state: None,
                cod_eligible: cod_allowed_for_material,
                estimated_days: Some(6),
                lead_time_label,
            }),
        }
    }

    pub async fn list_reviews(&self, slug: &str) -> AppResult<ProductReviewsResponse> {
        let prod =
            sqlx::query("SELECT id, rating, review_count FROM products WHERE slug = ? OR id = ?")
                .bind(slug)
                .bind(slug)
                .fetch_optional(&self.db)
                .await
                .map_err(|e| AppError::Internal(format!("product lookup error: {e}")))?
                .ok_or_else(|| AppError::NotFound(format!("product '{slug}' not found")))?;

        let product_id: String = prod.get("id");
        let rows = sqlx::query(
            "SELECT id, author_name, rating, material_id, title, comment, is_verified_buyer, created_at
             FROM product_reviews
             WHERE product_id = ?
             ORDER BY created_at DESC",
        )
        .bind(&product_id)
        .fetch_all(&self.db)
        .await
        .map_err(|e| AppError::Internal(format!("reviews query error: {e}")))?;

        let reviews: Vec<ProductReview> = rows
            .into_iter()
            .map(|r| ProductReview {
                id: r.get("id"),
                author_name: r.get("author_name"),
                rating: r.get("rating"),
                material_id: r.get("material_id"),
                title: r.get("title"),
                comment: r.get("comment"),
                is_verified_buyer: r.get::<i64, _>("is_verified_buyer") == 1,
                created_at: r.get("created_at"),
            })
            .collect();

        Ok(ProductReviewsResponse {
            average_rating: prod.get("rating"),
            total_reviews: prod.get("review_count"),
            reviews,
        })
    }

    pub async fn create_review(
        &self,
        slug: &str,
        customer_id: &str,
        input: &CreateReviewInput,
    ) -> AppResult<ProductReview> {
        if !(1..=5).contains(&input.rating) {
            return Err(AppError::BadRequest(
                "rating must be between 1 and 5".to_string(),
            ));
        }
        if input.title.trim().is_empty() || input.comment.trim().is_empty() {
            return Err(AppError::BadRequest(
                "review title and comment are required".to_string(),
            ));
        }

        let product_id: String =
            sqlx::query_scalar("SELECT id FROM products WHERE slug = ? OR id = ?")
                .bind(slug)
                .bind(slug)
                .fetch_optional(&self.db)
                .await
                .map_err(|e| AppError::Internal(format!("product lookup error: {e}")))?
                .ok_or_else(|| AppError::NotFound(format!("product '{slug}' not found")))?;

        let author_name: String =
            sqlx::query_scalar("SELECT full_name FROM customers WHERE id = ?")
                .bind(customer_id)
                .fetch_optional(&self.db)
                .await
                .map_err(|e| AppError::Internal(format!("customer lookup error: {e}")))?
                .unwrap_or_else(|| "Verified Collector".to_string());

        let has_purchased: i64 = sqlx::query_scalar(
            "SELECT COUNT(*)
             FROM order_items oi
             JOIN orders o ON o.id = oi.order_id
             WHERE o.customer_id = ? AND oi.product_id = ?",
        )
        .bind(customer_id)
        .bind(&product_id)
        .fetch_one(&self.db)
        .await
        .unwrap_or(0);

        let review_id = Uuid::new_v4().to_string();
        let is_verified = if has_purchased > 0 { 1_i64 } else { 0_i64 };

        sqlx::query(
            "INSERT INTO product_reviews (id, product_id, customer_id, author_name, rating, material_id, title, comment, is_verified_buyer)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&review_id)
        .bind(&product_id)
        .bind(customer_id)
        .bind(&author_name)
        .bind(input.rating)
        .bind(&input.material_id)
        .bind(input.title.trim())
        .bind(input.comment.trim())
        .bind(is_verified)
        .execute(&self.db)
        .await
        .map_err(|e| AppError::BadRequest(format!("failed to save review: {e}")))?;

        let created_at: String =
            sqlx::query_scalar("SELECT created_at FROM product_reviews WHERE id = ?")
                .bind(&review_id)
                .fetch_one(&self.db)
                .await
                .map_err(|e| AppError::Internal(format!("review fetch error: {e}")))?;

        Ok(ProductReview {
            id: review_id,
            author_name,
            rating: input.rating,
            material_id: input.material_id.clone(),
            title: input.title.trim().to_string(),
            comment: input.comment.trim().to_string(),
            is_verified_buyer: is_verified == 1,
            created_at,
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
