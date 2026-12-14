use async_trait::async_trait;
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::domain::models::{
    CustomerAddress, CustomerProfile, CustomerSettings, NewAddressInput, WatchlistItem,
};
use crate::domain::repositories::CustomerRepository;
use crate::error::{AppError, AppResult};

pub struct SqliteCustomerRepository {
    pool: SqlitePool,
}

impl SqliteCustomerRepository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl CustomerRepository for SqliteCustomerRepository {
    async fn get_profile(&self, customer_id: &str) -> AppResult<CustomerProfile> {
        let customer =
            sqlx::query("SELECT id, full_name, email, phone FROM customers WHERE id = ?")
                .bind(customer_id)
                .fetch_optional(&self.pool)
                .await
                .map_err(|e| AppError::Internal(format!("failed to load customer: {e}")))?
                .ok_or_else(|| AppError::NotFound("customer not found".to_string()))?;

        let settings_row = sqlx::query(
            "SELECT preferred_material_id, sms_updates, email_updates
             FROM customer_settings WHERE customer_id = ?",
        )
        .bind(customer_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to load settings: {e}")))?;

        let settings = match settings_row {
            Some(r) => CustomerSettings {
                preferred_material_id: r.get("preferred_material_id"),
                sms_updates: r.get::<i64, _>("sms_updates") == 1,
                email_updates: r.get::<i64, _>("email_updates") == 1,
            },
            None => CustomerSettings {
                preferred_material_id: "resin-cast".to_string(),
                sms_updates: true,
                email_updates: true,
            },
        };

        let addr_rows = sqlx::query(
            "SELECT id, label, full_name, mobile_number, pincode, address_line1, city, state
             FROM customer_addresses
             WHERE customer_id = ?
             ORDER BY is_default DESC, created_at DESC",
        )
        .bind(customer_id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to load addresses: {e}")))?;

        let addresses = addr_rows
            .into_iter()
            .map(|r| CustomerAddress {
                id: r.get("id"),
                label: r.get("label"),
                full_name: r.get("full_name"),
                mobile: r.get("mobile_number"),
                pincode: r.get("pincode"),
                address_line1: r.get("address_line1"),
                city: r.get("city"),
                state: r.get("state"),
            })
            .collect();

        let watch_rows = sqlx::query(
            "SELECT product_id, preferred_material_id, created_at
             FROM watchlist_items
             WHERE customer_id = ?
             ORDER BY created_at DESC",
        )
        .bind(customer_id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to load watchlist: {e}")))?;

        let watchlist = watch_rows
            .into_iter()
            .map(|r| WatchlistItem {
                product_id: r.get("product_id"),
                preferred_material_id: r.get("preferred_material_id"),
                added_at: r.get("created_at"),
            })
            .collect();

        Ok(CustomerProfile {
            id: customer.get("id"),
            name: customer.get("full_name"),
            mobile: customer.get("phone"),
            email: customer.get("email"),
            settings,
            addresses,
            watchlist,
        })
    }

    async fn update_settings(
        &self,
        customer_id: &str,
        name: Option<&str>,
        settings: &CustomerSettings,
    ) -> AppResult<CustomerSettings> {
        let mut tx = self
            .pool
            .begin()
            .await
            .map_err(|e| AppError::Internal(format!("transaction error: {e}")))?;

        if let Some(new_name) = name.map(str::trim).filter(|n| !n.is_empty()) {
            sqlx::query("UPDATE customers SET full_name = ? WHERE id = ?")
                .bind(new_name)
                .bind(customer_id)
                .execute(&mut *tx)
                .await
                .map_err(|e| AppError::Internal(format!("failed to update name: {e}")))?;
        }

        sqlx::query(
            "INSERT INTO customer_settings (customer_id, preferred_material_id, sms_updates, email_updates)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(customer_id) DO UPDATE SET
                preferred_material_id = excluded.preferred_material_id,
                sms_updates = excluded.sms_updates,
                email_updates = excluded.email_updates",
        )
        .bind(customer_id)
        .bind(&settings.preferred_material_id)
        .bind(if settings.sms_updates { 1_i64 } else { 0_i64 })
        .bind(if settings.email_updates { 1_i64 } else { 0_i64 })
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::BadRequest(format!("failed to save settings: {e}")))?;

        tx.commit()
            .await
            .map_err(|e| AppError::Internal(format!("commit error: {e}")))?;

        Ok(settings.clone())
    }

    async fn add_address(
        &self,
        customer_id: &str,
        input: &NewAddressInput,
    ) -> AppResult<CustomerAddress> {
        let id = Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO customer_addresses
             (id, customer_id, label, full_name, mobile_number, pincode, address_line1, city, state)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&id)
        .bind(customer_id)
        .bind(&input.label)
        .bind(&input.full_name)
        .bind(&input.mobile)
        .bind(&input.pincode)
        .bind(&input.address_line1)
        .bind(&input.city)
        .bind(&input.state)
        .execute(&self.pool)
        .await
        .map_err(|e| AppError::BadRequest(format!("invalid address: {e}")))?;

        Ok(CustomerAddress {
            id,
            label: input.label.clone(),
            full_name: input.full_name.clone(),
            mobile: input.mobile.clone(),
            pincode: input.pincode.clone(),
            address_line1: input.address_line1.clone(),
            city: input.city.clone(),
            state: input.state.clone(),
        })
    }

    async fn delete_address(&self, customer_id: &str, address_id: &str) -> AppResult<()> {
        let res = sqlx::query("DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?")
            .bind(address_id)
            .bind(customer_id)
            .execute(&self.pool)
            .await
            .map_err(|e| AppError::Internal(format!("failed to delete address: {e}")))?;

        if res.rows_affected() == 0 {
            return Err(AppError::NotFound("address not found".to_string()));
        }
        Ok(())
    }

    async fn toggle_watchlist(
        &self,
        customer_id: &str,
        product_id: &str,
        preferred_material_id: &str,
    ) -> AppResult<Vec<WatchlistItem>> {
        let deleted =
            sqlx::query("DELETE FROM watchlist_items WHERE customer_id = ? AND product_id = ?")
                .bind(customer_id)
                .bind(product_id)
                .execute(&self.pool)
                .await
                .map_err(|e| AppError::Internal(format!("watchlist error: {e}")))?;

        if deleted.rows_affected() == 0 {
            sqlx::query(
                "INSERT INTO watchlist_items (customer_id, product_id, preferred_material_id)
                 VALUES (?, ?, ?)",
            )
            .bind(customer_id)
            .bind(product_id)
            .bind(preferred_material_id)
            .execute(&self.pool)
            .await
            .map_err(|e| AppError::BadRequest(format!("invalid watchlist item: {e}")))?;
        }

        let rows = sqlx::query(
            "SELECT product_id, preferred_material_id, created_at
             FROM watchlist_items
             WHERE customer_id = ?
             ORDER BY created_at DESC",
        )
        .bind(customer_id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to reload watchlist: {e}")))?;

        Ok(rows
            .into_iter()
            .map(|r| WatchlistItem {
                product_id: r.get("product_id"),
                preferred_material_id: r.get("preferred_material_id"),
                added_at: r.get("created_at"),
            })
            .collect())
    }
}
