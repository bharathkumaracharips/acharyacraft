use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
pub struct MaterialPbr {
    pub color: String,
    pub metalness: f64,
    pub roughness: f64,
    pub clearcoat: f64,
    #[serde(rename = "clearcoatRoughness")]
    pub clearcoat_roughness: f64,
    #[serde(rename = "envMapIntensity")]
    pub env_map_intensity: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Material {
    pub id: String,
    pub name: String,
    #[serde(rename = "shortName")]
    pub short_name: String,
    pub badge: Option<String>,
    #[serde(rename = "isDefault")]
    pub is_default: bool,
    pub tagline: String,
    pub description: String,
    pub process: String,
    #[serde(rename = "priceMultiplier")]
    pub price_multiplier: f64,
    #[serde(rename = "weightMultiplier")]
    pub weight_multiplier: f64,
    #[serde(rename = "leadTime")]
    pub lead_time: String,
    #[serde(rename = "swatchHex")]
    pub swatch_hex: String,
    #[serde(rename = "swatchAccentHex")]
    pub swatch_accent_hex: String,
    pub pbr: MaterialPbr,
}

#[derive(Debug, Clone, Serialize)]
pub struct ScaleOption {
    pub id: String,
    pub label: String,
    pub ratio: String,
    #[serde(rename = "priceMultiplier")]
    pub price_multiplier: f64,
    #[serde(rename = "dimensionMultiplier")]
    pub dimension_multiplier: f64,
    #[serde(rename = "weightMultiplier")]
    pub weight_multiplier: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Category {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Collection {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DimensionsMm {
    pub width: i64,
    pub depth: i64,
    pub height: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Product {
    pub id: String,
    pub slug: String,
    pub sku: String,
    pub name: String,
    pub subtitle: String,
    pub description: String,
    pub category: String,
    pub collection: String,
    pub edition: String,
    #[serde(rename = "isPopular")]
    pub is_popular: bool,
    #[serde(rename = "isTrending")]
    pub is_trending: bool,
    #[serde(rename = "popularityRank")]
    pub popularity_rank: i64,
    pub rating: f64,
    #[serde(rename = "reviewCount")]
    pub review_count: i64,
    #[serde(rename = "basePriceInr")]
    pub base_price_inr: i64,
    #[serde(rename = "baseWeightGrams")]
    pub base_weight_grams: i64,
    #[serde(rename = "dimensionsMm")]
    pub dimensions_mm: DimensionsMm,
    #[serde(rename = "modelType")]
    pub model_type: String,
    #[serde(rename = "modelAssetUrl")]
    pub model_asset_url: Option<String>,
    #[serde(rename = "imageUrl")]
    pub image_url: Option<String>,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CatalogSnapshot {
    pub materials: Vec<Material>,
    pub scales: Vec<ScaleOption>,
    pub categories: Vec<Category>,
    pub collections: Vec<Collection>,
    pub products: Vec<Product>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct ConfigureProductQuery {
    pub material: Option<String>,
    pub scale: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct StudioTransform {
    #[serde(rename = "visualScale")]
    pub visual_scale: f64,
    #[serde(rename = "plinthAnchorY")]
    pub plinth_anchor_y: f64,
    #[serde(rename = "photoScaleMultiplier")]
    pub photo_scale_multiplier: f64,
    #[serde(rename = "cameraPosition")]
    pub camera_position: [f64; 3],
}

#[derive(Debug, Clone, Serialize)]
pub struct ConfiguredProductResponse {
    #[serde(rename = "productSlug")]
    pub product_slug: String,
    pub material: Material,
    pub scale: ScaleOption,
    #[serde(rename = "unitPriceInr")]
    pub unit_price_inr: i64,
    #[serde(rename = "estimatedWeightGrams")]
    pub estimated_weight_grams: i64,
    #[serde(rename = "scaledDimensionsMm")]
    pub scaled_dimensions_mm: DimensionsMm,
    #[serde(rename = "studioTransform")]
    pub studio_transform: StudioTransform,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomerSettings {
    #[serde(rename = "preferredMaterialId")]
    pub preferred_material_id: String,
    #[serde(rename = "smsUpdates")]
    pub sms_updates: bool,
    #[serde(rename = "emailUpdates")]
    pub email_updates: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomerAddress {
    pub id: String,
    pub label: String,
    #[serde(rename = "fullName")]
    pub full_name: String,
    pub mobile: String,
    pub pincode: String,
    #[serde(rename = "addressLine1")]
    pub address_line1: String,
    pub city: String,
    pub state: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct NewAddressInput {
    pub label: String,
    #[serde(rename = "fullName")]
    pub full_name: String,
    pub mobile: String,
    pub pincode: String,
    #[serde(rename = "addressLine1")]
    pub address_line1: String,
    pub city: String,
    pub state: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct WatchlistItem {
    #[serde(rename = "productId")]
    pub product_id: String,
    #[serde(rename = "preferredMaterialId")]
    pub preferred_material_id: String,
    #[serde(rename = "addedAt")]
    pub added_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CustomerProfile {
    pub id: String,
    pub name: String,
    pub mobile: Option<String>,
    pub email: String,
    pub settings: CustomerSettings,
    pub addresses: Vec<CustomerAddress>,
    pub watchlist: Vec<WatchlistItem>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OrderItemInput {
    #[serde(rename = "productId")]
    pub product_id: String,
    #[serde(rename = "materialId")]
    pub material_id: String,
    #[serde(rename = "scaleId")]
    pub scale_id: String,
    pub quantity: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateOrderInput {
    #[serde(rename = "addressId")]
    pub address_id: String,
    #[serde(rename = "paymentMethod")]
    pub payment_method: String,
    #[serde(rename = "upiId")]
    pub upi_id: Option<String>,
    #[serde(rename = "promoCode")]
    pub promo_code: Option<String>,
    #[serde(rename = "b2bGstin")]
    pub b2b_gstin: Option<String>,
    #[serde(rename = "b2bCompanyName")]
    pub b2b_company_name: Option<String>,
    pub items: Vec<OrderItemInput>,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderLineSummary {
    #[serde(rename = "productId")]
    pub product_id: String,
    #[serde(rename = "productName")]
    pub product_name: String,
    #[serde(rename = "materialName")]
    pub material_name: String,
    #[serde(rename = "scaleLabel")]
    pub scale_label: String,
    #[serde(rename = "unitPriceInr")]
    pub unit_price_inr: i64,
    pub quantity: i64,
    #[serde(rename = "lineTotalInr")]
    pub line_total_inr: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderStatusEvent {
    pub status: String,
    pub note: Option<String>,
    #[serde(rename = "createdAt")]
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct OrderRecord {
    pub id: String,
    #[serde(rename = "orderNumber")]
    pub order_number: String,
    pub status: String,
    #[serde(rename = "subtotalInr")]
    pub subtotal_inr: i64,
    #[serde(rename = "discountInr")]
    pub discount_inr: i64,
    #[serde(rename = "promoCode")]
    pub promo_code: Option<String>,
    #[serde(rename = "shippingInr")]
    pub shipping_inr: i64,
    #[serde(rename = "totalInr")]
    pub total_inr: i64,
    #[serde(rename = "shippingCity")]
    pub shipping_city: String,
    #[serde(rename = "b2bGstin")]
    pub b2b_gstin: Option<String>,
    #[serde(rename = "courierName")]
    pub courier_name: Option<String>,
    #[serde(rename = "trackingAwb")]
    pub tracking_awb: Option<String>,
    #[serde(rename = "estimatedDeliveryDate")]
    pub estimated_delivery_date: Option<String>,
    #[serde(rename = "createdAt")]
    pub created_at: String,
    pub items: Vec<OrderLineSummary>,
    pub history: Vec<OrderStatusEvent>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct UpdateOrderStatusInput {
    pub status: String,
    pub note: Option<String>,
    #[serde(rename = "courierName")]
    pub courier_name: Option<String>,
    #[serde(rename = "trackingAwb")]
    pub tracking_awb: Option<String>,
    #[serde(rename = "estimatedDeliveryDate")]
    pub estimated_delivery_date: Option<String>,
}
