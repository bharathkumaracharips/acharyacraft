use async_trait::async_trait;
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::domain::models::{
    CreateOrderInput, OrderLineSummary, OrderRecord, OrderStatusEvent, UpdateOrderStatusInput,
};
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

        // Server-side Promo / Gift Card discount calculation
        let mut discount_inr: i64 = 0;
        let mut applied_code: Option<String> = None;

        if let Some(raw_code) = input
            .promo_code
            .as_deref()
            .map(str::trim)
            .filter(|c| !c.is_empty())
        {
            let upper_code = raw_code.to_uppercase();
            let promo = sqlx::query(
                "SELECT id, discount_type, discount_value, min_order_inr, max_discount_inr, usage_limit, used_count
                 FROM promotions
                 WHERE UPPER(code) = ? AND is_active = 1
                   AND (expires_at IS NULL OR expires_at > datetime('now'))",
            )
            .bind(&upper_code)
            .fetch_optional(&mut *tx)
            .await
            .map_err(|e| AppError::Internal(format!("promo lookup error: {e}")))?;

            if let Some(p) = promo {
                let min_order: i64 = p.get("min_order_inr");
                let usage_limit: Option<i64> = p.get("usage_limit");
                let used_count: i64 = p.get("used_count");
                if subtotal_inr < min_order {
                    return Err(AppError::BadRequest(format!(
                        "Promo {upper_code} requires minimum order of ₹{min_order}"
                    )));
                }
                if let Some(limit) = usage_limit
                    && used_count >= limit
                {
                    return Err(AppError::BadRequest(format!(
                        "Promo {upper_code} usage limit reached"
                    )));
                }
                let dtype: String = p.get("discount_type");
                let dval: i64 = p.get("discount_value");
                let max_disc: Option<i64> = p.get("max_discount_inr");
                let raw_disc = if dtype == "percent" {
                    ((subtotal_inr as f64) * (dval as f64) / 100.0).round() as i64
                } else {
                    dval
                };
                discount_inr = max_disc
                    .map_or(raw_disc, |m| raw_disc.min(m))
                    .min(subtotal_inr);
                let promo_id: String = p.get("id");
                sqlx::query("UPDATE promotions SET used_count = used_count + 1 WHERE id = ?")
                    .bind(&promo_id)
                    .execute(&mut *tx)
                    .await
                    .map_err(|e| AppError::Internal(format!("promo update error: {e}")))?;
                applied_code = Some(upper_code);
            } else {
                let gc = sqlx::query(
                    "SELECT id, remaining_balance_inr FROM gift_cards
                     WHERE UPPER(code) = ? AND is_active = 1 AND remaining_balance_inr > 0
                       AND (expires_at IS NULL OR expires_at > datetime('now'))",
                )
                .bind(&upper_code)
                .fetch_optional(&mut *tx)
                .await
                .map_err(|e| AppError::Internal(format!("gift card lookup error: {e}")))?
                .ok_or_else(|| {
                    AppError::BadRequest(format!("Invalid or expired code: {upper_code}"))
                })?;

                let rem: i64 = gc.get("remaining_balance_inr");
                discount_inr = rem.min(subtotal_inr);
                let gc_id: String = gc.get("id");
                sqlx::query(
                    "UPDATE gift_cards SET remaining_balance_inr = remaining_balance_inr - ? WHERE id = ?",
                )
                .bind(discount_inr)
                .bind(&gc_id)
                .execute(&mut *tx)
                .await
                .map_err(|e| AppError::Internal(format!("gift card deduct error: {e}")))?;
                applied_code = Some(upper_code);
            }
        }

        let net_subtotal = (subtotal_inr - discount_inr).max(0);
        let shipping_inr = if net_subtotal >= 1999 { 0 } else { 99 };
        let total_inr = net_subtotal + shipping_inr;

        let order_id = Uuid::new_v4().to_string();
        let order_number = format!("AC-2026-{}", &order_id[..6].to_uppercase());

        sqlx::query(
            "INSERT INTO orders (
                id, order_number, customer_id, customer_name, customer_email, customer_phone,
                shipping_address_line1, shipping_city, shipping_state, shipping_pincode,
                status, subtotal_inr, discount_inr, promo_code, shipping_inr, total_inr,
                b2b_gstin, b2b_company_name
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?)",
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
        .bind(discount_inr)
        .bind(&applied_code)
        .bind(shipping_inr)
        .bind(total_inr)
        .bind(&input.b2b_gstin)
        .bind(&input.b2b_company_name)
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
            discount_inr,
            promo_code: applied_code,
            shipping_inr,
            total_inr,
            shipping_city,
            b2b_gstin: input.b2b_gstin.clone(),
            courier_name: None,
            tracking_awb: None,
            estimated_delivery_date: None,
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
            "SELECT id, order_number, status, subtotal_inr, discount_inr, promo_code, shipping_inr, total_inr,
                    shipping_city, b2b_gstin, courier_name, tracking_awb, estimated_delivery_date, created_at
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
            results.push(self.hydrate_order_row(row).await?);
        }

        Ok(results)
    }

    async fn get_order_by_number(
        &self,
        customer_id: &str,
        order_number: &str,
    ) -> AppResult<OrderRecord> {
        let row = sqlx::query(
            "SELECT id, order_number, status, subtotal_inr, discount_inr, promo_code, shipping_inr, total_inr,
                    shipping_city, b2b_gstin, courier_name, tracking_awb, estimated_delivery_date, created_at
             FROM orders
             WHERE order_number = ? AND customer_id = ?",
        )
        .bind(order_number.trim())
        .bind(customer_id)
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to fetch order: {e}")))?
        .ok_or_else(|| AppError::NotFound(format!("order '{order_number}' not found")))?;

        self.hydrate_order_row(row).await
    }

    async fn track_order_public(
        &self,
        order_number: &str,
        phone_last4_or_full: &str,
    ) -> AppResult<OrderRecord> {
        let digits: String = phone_last4_or_full
            .chars()
            .filter(|c| c.is_ascii_digit())
            .collect();
        if digits.len() < 4 {
            return Err(AppError::BadRequest(
                "Enter at least the last 4 digits of your mobile number".to_string(),
            ));
        }

        let row = sqlx::query(
            "SELECT id, order_number, status, subtotal_inr, discount_inr, promo_code, shipping_inr, total_inr,
                    shipping_city, b2b_gstin, courier_name, tracking_awb, estimated_delivery_date,
                    customer_phone, created_at
             FROM orders
             WHERE UPPER(order_number) = UPPER(?)",
        )
        .bind(order_number.trim())
        .fetch_optional(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to look up order: {e}")))?
        .ok_or_else(|| AppError::NotFound("Order not found or mobile mismatch".to_string()))?;

        let stored_digits: String = row
            .get::<String, _>("customer_phone")
            .chars()
            .filter(|c| c.is_ascii_digit())
            .collect();

        let matches = stored_digits.ends_with(&digits) || stored_digits == digits;
        if !matches {
            return Err(AppError::NotFound(
                "Order not found or mobile mismatch".to_string(),
            ));
        }

        self.hydrate_order_row(row).await
    }

    async fn update_order_status(
        &self,
        order_number: &str,
        input: &UpdateOrderStatusInput,
    ) -> AppResult<OrderRecord> {
        let valid_statuses = [
            "pending",
            "confirmed",
            "casting",
            "finishing",
            "shipped",
            "delivered",
            "cancelled",
        ];
        if !valid_statuses.contains(&input.status.as_str()) {
            return Err(AppError::BadRequest(format!(
                "invalid order status: {}",
                input.status
            )));
        }

        let mut tx = self
            .pool
            .begin()
            .await
            .map_err(|e| AppError::Internal(format!("transaction error: {e}")))?;

        let order_id: Option<String> =
            sqlx::query_scalar("SELECT id FROM orders WHERE UPPER(order_number) = UPPER(?)")
                .bind(order_number.trim())
                .fetch_optional(&mut *tx)
                .await
                .map_err(|e| AppError::Internal(format!("order lookup error: {e}")))?;

        let Some(order_id) = order_id else {
            return Err(AppError::NotFound(format!(
                "order '{order_number}' not found"
            )));
        };

        sqlx::query(
            "UPDATE orders
             SET status = ?,
                 courier_name = COALESCE(?, courier_name),
                 tracking_awb = COALESCE(?, tracking_awb),
                 estimated_delivery_date = COALESCE(?, estimated_delivery_date)
             WHERE id = ?",
        )
        .bind(&input.status)
        .bind(&input.courier_name)
        .bind(&input.tracking_awb)
        .bind(&input.estimated_delivery_date)
        .bind(&order_id)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(format!("failed to update order status: {e}")))?;

        let hist_id = Uuid::new_v4().to_string();
        sqlx::query(
            "INSERT INTO order_status_history (id, order_id, status, note) VALUES (?, ?, ?, ?)",
        )
        .bind(&hist_id)
        .bind(&order_id)
        .bind(&input.status)
        .bind(&input.note)
        .execute(&mut *tx)
        .await
        .map_err(|e| AppError::Internal(format!("failed to insert status history: {e}")))?;

        tx.commit()
            .await
            .map_err(|e| AppError::Internal(format!("commit error: {e}")))?;

        let row = sqlx::query(
            "SELECT id, order_number, status, subtotal_inr, discount_inr, promo_code, shipping_inr, total_inr,
                    shipping_city, b2b_gstin, courier_name, tracking_awb, estimated_delivery_date, created_at
             FROM orders WHERE id = ?",
        )
        .bind(&order_id)
        .fetch_one(&self.pool)
        .await
        .map_err(|e| AppError::Internal(format!("failed to reload order: {e}")))?;

        self.hydrate_order_row(row).await
    }
}

impl SqliteOrderRepository {
    async fn hydrate_order_row(&self, row: sqlx::sqlite::SqliteRow) -> AppResult<OrderRecord> {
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

        Ok(OrderRecord {
            id: order_id,
            order_number: row.get("order_number"),
            status: row.get("status"),
            subtotal_inr: row.get("subtotal_inr"),
            discount_inr: row.get("discount_inr"),
            promo_code: row.get("promo_code"),
            shipping_inr: row.get("shipping_inr"),
            total_inr: row.get("total_inr"),
            shipping_city: row.get("shipping_city"),
            b2b_gstin: row.get("b2b_gstin"),
            courier_name: row.get("courier_name"),
            tracking_awb: row.get("tracking_awb"),
            estimated_delivery_date: row.get("estimated_delivery_date"),
            created_at: row.get("created_at"),
            items,
            history,
        })
    }
}
