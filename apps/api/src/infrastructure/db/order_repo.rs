use async_trait::async_trait;
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::domain::models::{CreateOrderInput, OrderLineSummary, OrderRecord, OrderStatusEvent};
use crate::domain::repositories::OrderRepository;
use crate::error::{AppError, AppResult};

pub struct SqliteOrderRepository {
    pool: SqlitePool,
}

impl SqliteOrderRepository {
    pub fn new(pool: SqlitePool) -> Self {
        Self { pool }
    }
}

#[async_trait]
impl OrderRepository for SqliteOrderRepository {
    async fn create_order(
        &self,
        customer_id: &str,
        input: &CreateOrderInput,
    ) -> AppResult<OrderRecord> {
        if input.items.is_empty() {
            return Err(AppError::BadRequest(
                "order must contain at least one item".to_string(),
            ));
        }

        let mut tx = self
            .pool
            .begin()
            .await
            .map_err(|e| AppError::Internal(format!("transaction error: {e}")))?;

        let customer = sqlx::query("SELECT email FROM customers WHERE id = ?")
            .bind(customer_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("customer lookup error: {e}")))?
            .ok_or_else(|| AppError::NotFound("customer not found".to_string()))?;
        let customer_email: String = customer.get("email");

        let addr = sqlx::query(
            "SELECT full_name, mobile_number, address_line1, city, state, pincode
             FROM customer_addresses
             WHERE id = ? AND customer_id = ?",
        )
        .bind(&input.address_id)
        .bind(customer_id)
        .fetch_optional(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(format!("address lookup error: {e}")))?
        .ok_or_else(|| AppError::BadRequest("delivery address not found".to_string()))?;

        let customer_name: String = addr.get("full_name");
        let customer_phone: String = addr.get("mobile_number");
        let shipping_line1: String = addr.get("address_line1");
        let shipping_city: String = addr.get("city");
        let shipping_state: String = addr.get("state");
        let shipping_pincode: String = addr.get("pincode");

        let mut subtotal_inr: i64 = 0;
        let mut resolved_items: Vec<(
            String,
            String,
            String,
            String,
            String,
            String,
            i64,
            i64,
            i64,
        )> = Vec::with_capacity(input.items.len());

        for item in &input.items {
            if item.quantity <= 0 {
                return Err(AppError::BadRequest(
                    "quantity must be positive".to_string(),
                ));
            }

            let prod = sqlx::query(
                "SELECT name, base_price_inr FROM products WHERE id = ? AND is_active = 1",
            )
            .bind(&item.product_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("product lookup error: {e}")))?
            .ok_or_else(|| AppError::BadRequest(format!("unknown product: {}", item.product_id)))?;

            let mat = sqlx::query(
                "SELECT name, price_multiplier FROM materials WHERE id = ? AND is_active = 1",
            )
            .bind(&item.material_id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("material lookup error: {e}")))?
            .ok_or_else(|| {
                AppError::BadRequest(format!("unknown material: {}", item.material_id))
            })?;

            let scale =
                sqlx::query("SELECT ratio_label, price_multiplier FROM scale_options WHERE id = ?")
                    .bind(&item.scale_id)
                    .fetch_optional(&mut *tx)
                    .await
                    .map_err(|e| AppError::Internal(format!("scale lookup error: {e}")))?
                    .ok_or_else(|| {
                        AppError::BadRequest(format!("unknown scale: {}", item.scale_id))
                    })?;

            let base_price: i64 = prod.get("base_price_inr");
            let mat_mult: f64 = mat.get("price_multiplier");
            let scale_mult: f64 = scale.get("price_multiplier");
            let unit_price = ((base_price as f64) * mat_mult * scale_mult).round() as i64;
            let line_total = unit_price * item.quantity;
            subtotal_inr += line_total;

            resolved_items.push((
                item.product_id.clone(),
                item.material_id.clone(),
                item.scale_id.clone(),
                prod.get("name"),
                mat.get("name"),
                scale.get("ratio_label"),
                unit_price,
                item.quantity,
                line_total,
            ));
        }

        let shipping_inr = if subtotal_inr >= 1999 { 0 } else { 99 };
        let total_inr = subtotal_inr + shipping_inr;

        let order_id = Uuid::new_v4().to_string();
        let order_number = format!("AC-2026-{}", &order_id[..6].to_uppercase());

        sqlx::query(
            "INSERT INTO orders (
                id, order_number, customer_id, customer_name, customer_email, customer_phone,
                shipping_address_line1, shipping_city, shipping_state, shipping_pincode,
                status, subtotal_inr, shipping_inr, total_inr
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)",
        )
        .bind(&order_id)
        .bind(&order_number)
        .bind(customer_id)
        .bind(&customer_name)
        .bind(&customer_email)
        .bind(&customer_phone)
        .bind(&shipping_line1)
        .bind(&shipping_city)
        .bind(&shipping_state)
        .bind(&shipping_pincode)
        .bind(subtotal_inr)
        .bind(shipping_inr)
        .bind(total_inr)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(format!("failed to create order: {e}")))?;

        let mut summary_items = Vec::with_capacity(resolved_items.len());
        for (pid, mid, sid, pname, mname, slabel, unit_price, qty, line_total) in resolved_items {
            let item_id = Uuid::new_v4().to_string();
            sqlx::query(
                "INSERT INTO order_items (
                    id, order_id, product_id, material_id, scale_id,
                    product_name_snapshot, material_name_snapshot, scale_label_snapshot,
                    unit_price_inr, quantity, line_total_inr
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&item_id)
            .bind(&order_id)
            .bind(&pid)
            .bind(&mid)
            .bind(&sid)
            .bind(&pname)
            .bind(&mname)
            .bind(&slabel)
            .bind(unit_price)
            .bind(qty)
            .bind(line_total)
            .execute(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("failed to insert order item: {e}")))?;

            summary_items.push(OrderLineSummary {
                product_id: pid,
                product_name: pname,
                material_name: mname,
                scale_label: slabel,
                unit_price_inr: unit_price,
                quantity: qty,
                line_total_inr: line_total,
            });
        }

        let payment_id = Uuid::new_v4().to_string();
        let payment_status = if input.payment_method == "cod" {
            "pending"
        } else {
            "authorized"
        };
        sqlx::query(
            "INSERT INTO payments (id, order_id, method, upi_id, amount_inr, status)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&payment_id)
        .bind(&order_id)
        .bind(&input.payment_method)
        .bind(&input.upi_id)
        .bind(total_inr)
        .bind(payment_status)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::BadRequest(format!("invalid payment method: {e}")))?;

        let hist_id = Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO order_status_history (id, order_id, status, note)
             VALUES (?, ?, 'confirmed', 'Order confirmed and queued for foundry')",
        )
        .bind(&hist_id)
        .bind(&order_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(format!("failed to log order history: {e}")))?;

        let created_row = sqlx::query("SELECT created_at FROM orders WHERE id = ?")
            .bind(&order_id)
            .fetch_one(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("failed to fetch created_at: {e}")))?;
        let created_at: String = created_row.get("created_at");

        tx.commit()
            .await
            .map_err(|e| AppError::Internal(format!("commit error: {e}")))?;

        Ok(OrderRecord {
            id: order_id,
            order_number,
            status: "confirmed".to_string(),
            subtotal_inr,
            shipping_inr,
            total_inr,
            shipping_city,
            created_at: created_at.clone(),
            items: summary_items,
            history: vec![OrderStatusEvent {
                status: "confirmed".to_string(),
                note: Some("Order confirmed and queued for foundry".to_string()),
                created_at,
            }],
        })
    }

    async fn list_orders(&self, customer_id: &str) -> AppResult<Vec<OrderRecord>> {
        let order_rows = sqlx::query(
            "SELECT id, order_number, status, subtotal_inr, shipping_inr, total_inr, shipping_city, created_at
             FROM orders
             WHERE customer_id = ?
             ORDER BY created_at DESC",
        )
        .bind(customer_id)
        .fetch_all(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to list orders: {e}")))?;

        let mut results = Vec::with_capacity(order_rows.len());
        for row in order_rows {
            let order_id: String = row.get("id");

            let item_rows = sqlx::query(
                "SELECT product_id, product_name_snapshot, material_name_snapshot, scale_label_snapshot,
                        unit_price_inr, quantity, line_total_inr
                 FROM order_items
                 WHERE order_id = ?",
            )
            .bind(&order_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| AppError::Internal(format!("failed to load order items: {e}")))?;

            let items = item_rows
                .into_iter()
                .map(|r| OrderLineSummary {
                    product_id: r.get("product_id"),
                    product_name: r.get("product_name_snapshot"),
                    material_name: r.get("material_name_snapshot"),
                    scale_label: r.get("scale_label_snapshot"),
                    unit_price_inr: r.get("unit_price_inr"),
                    quantity: r.get("quantity"),
                    line_total_inr: r.get("line_total_inr"),
                })
                .collect();

            let hist_rows = sqlx::query(
                "SELECT status, note, created_at
                 FROM order_status_history
                 WHERE order_id = ?
                 ORDER BY created_at ASC",
            )
            .bind(&order_id)
            .fetch_all(&self.pool)
            .await
            .map_err(|e| AppError::Internal(format!("failed to load order history: {e}")))?;

            let history = hist_rows
                .into_iter()
                .map(|r| OrderStatusEvent {
                    status: r.get("status"),
                    note: r.get("note"),
                    created_at: r.get("created_at"),
                })
                .collect();

            results.push(OrderRecord {
                id: order_id,
                order_number: row.get("order_number"),
                status: row.get("status"),
                subtotal_inr: row.get("subtotal_inr"),
                shipping_inr: row.get("shipping_inr"),
                total_inr: row.get("total_inr"),
                shipping_city: row.get("shipping_city"),
                created_at: row.get("created_at"),
                items,
                history,
            });
        }

        Ok(results)
    }
}
