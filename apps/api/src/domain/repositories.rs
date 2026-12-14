use async_trait::async_trait;

use crate::domain::models::{
    CatalogSnapshot, CreateOrderInput, CustomerAddress, CustomerProfile, CustomerSettings,
    NewAddressInput, OrderRecord, UpdateOrderStatusInput, WatchlistItem,
};
use crate::error::AppResult;

#[async_trait]
pub trait CatalogRepository: Send + Sync {
    async fn load_catalog(&self) -> AppResult<CatalogSnapshot>;
}

#[async_trait]
pub trait CustomerRepository: Send + Sync {
    async fn get_profile(&self, customer_id: &str) -> AppResult<CustomerProfile>;
    async fn update_settings(
        &self,
        customer_id: &str,
        name: Option<&str>,
        settings: &CustomerSettings,
    ) -> AppResult<CustomerSettings>;
    async fn add_address(
        &self,
        customer_id: &str,
        input: &NewAddressInput,
    ) -> AppResult<CustomerAddress>;
    async fn delete_address(&self, customer_id: &str, address_id: &str) -> AppResult<()>;
    async fn toggle_watchlist(
        &self,
        customer_id: &str,
        product_id: &str,
        preferred_material_id: &str,
    ) -> AppResult<Vec<WatchlistItem>>;
}

#[async_trait]
pub trait OrderRepository: Send + Sync {
    async fn create_order(
        &self,
        customer_id: &str,
        input: &CreateOrderInput,
    ) -> AppResult<OrderRecord>;
    async fn list_orders(&self, customer_id: &str) -> AppResult<Vec<OrderRecord>>;
    async fn get_order_by_number(
        &self,
        customer_id: &str,
        order_number: &str,
    ) -> AppResult<OrderRecord>;
    async fn track_order_public(
        &self,
        order_number: &str,
        phone_last4_or_full: &str,
    ) -> AppResult<OrderRecord>;
    async fn update_order_status(
        &self,
        order_number: &str,
        input: &UpdateOrderStatusInput,
    ) -> AppResult<OrderRecord>;
}
