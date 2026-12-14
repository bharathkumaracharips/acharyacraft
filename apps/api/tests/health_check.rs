use api::application::auth_service::normalize_indian_mobile;
use api::domain::models::{
    CreateOrderInput, NewAddressInput, OrderItemInput, UpdateOrderStatusInput,
};
use api::domain::repositories::{CatalogRepository, CustomerRepository, OrderRepository};
use api::infrastructure::db::catalog_repo::SqliteCatalogRepository;
use api::infrastructure::db::customer_repo::SqliteCustomerRepository;
use api::infrastructure::db::order_repo::SqliteOrderRepository;
use api::infrastructure::db::sqlite_pool::init_sqlite_pool;

#[test]
fn accepts_and_normalizes_valid_indian_mobile_formats() {
    assert_eq!(
        normalize_indian_mobile("9876543210").unwrap(),
        "+919876543210"
    );
    assert_eq!(
        normalize_indian_mobile("+91 98765 43210").unwrap(),
        "+919876543210"
    );
    assert_eq!(
        normalize_indian_mobile("09876543210").unwrap(),
        "+919876543210"
    );
}

#[test]
fn rejects_non_indian_and_invalid_numbers() {
    assert!(normalize_indian_mobile("+14155552671").is_err());
    assert!(normalize_indian_mobile("12345").is_err());
    assert!(normalize_indian_mobile("not-a-number").is_err());
}

#[tokio::test]
async fn sqlite_repositories_load_catalog_and_create_order_transactional() {
    let pool = init_sqlite_pool("sqlite::memory:")
        .await
        .expect("in-memory sqlite pool");

    let catalog_repo = SqliteCatalogRepository::new(pool.clone());
    let catalog = catalog_repo.load_catalog().await.expect("load catalog");
    assert_eq!(catalog.materials.len(), 7);
    assert_eq!(catalog.products.len(), 9);

    // Seed a test customer
    sqlx::query(
        "INSERT INTO customers (id, full_name, email, phone) VALUES ('cust-1', 'Test Collector', 'test@example.com', '+919876543210')",
    )
    .execute(&pool)
    .await
    .unwrap();

    let customer_repo = SqliteCustomerRepository::new(pool.clone());
    let addr = customer_repo
        .add_address(
            "cust-1",
            &NewAddressInput {
                label: "Home".to_string(),
                full_name: "Test Collector".to_string(),
                mobile: "+91 9876543210".to_string(),
                pincode: "560001".to_string(),
                address_line1: "12 MG Road".to_string(),
                city: "Bengaluru".to_string(),
                state: "Karnataka".to_string(),
            },
        )
        .await
        .expect("add address");

    let order_repo = SqliteOrderRepository::new(pool);
    let order = order_repo
        .create_order(
            "cust-1",
            &CreateOrderInput {
                address_id: addr.id,
                payment_method: "upi".to_string(),
                upi_id: Some("collector@okicici".to_string()),
                promo_code: Some("WELCOME10".to_string()),
                b2b_gstin: None,
                b2b_company_name: None,
                items: vec![OrderItemInput {
                    product_id: "vighnaharta-ganesha".to_string(),
                    material_id: "resin-cast".to_string(),
                    scale_id: "standard".to_string(),
                    quantity: 1,
                }],
            },
        )
        .await
        .expect("create order");

    // 1699 - 10% (170) = 1529 + 99 shipping = 1628
    assert_eq!(order.subtotal_inr, 1699);
    assert_eq!(order.discount_inr, 170);
    assert_eq!(order.shipping_inr, 99);
    assert_eq!(order.total_inr, 1628);
    assert_eq!(order.history.len(), 1);
    assert_eq!(order.history[0].status, "confirmed");

    // Advance order status to shipped with courier & AWB and verify public tracking
    let shipped = order_repo
        .update_order_status(
            &order.order_number,
            &UpdateOrderStatusInput {
                status: "shipped".to_string(),
                note: Some("Dispatched via BlueDart Express".to_string()),
                courier_name: Some("BlueDart".to_string()),
                tracking_awb: Some("BD987654321".to_string()),
                estimated_delivery_date: Some("2026-12-18".to_string()),
            },
        )
        .await
        .expect("update order status");

    assert_eq!(shipped.status, "shipped");
    assert_eq!(shipped.courier_name.as_deref(), Some("BlueDart"));
    assert_eq!(shipped.tracking_awb.as_deref(), Some("BD987654321"));
    assert_eq!(shipped.history.len(), 2);

    let tracked = order_repo
        .track_order_public(&order.order_number, "3210")
        .await
        .expect("public track order");
    assert_eq!(tracked.order_number, order.order_number);
    assert_eq!(tracked.history.len(), 2);
}

#[tokio::test]
async fn fts5_and_compliance_tables_are_seeded_and_queryable() {
    let pool = init_sqlite_pool("sqlite::memory:")
        .await
        .expect("in-memory sqlite pool");

    let fts_hits: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM products_fts WHERE products_fts MATCH 'ganesha'")
            .fetch_one(&pool)
            .await
            .expect("fts5 query");
    assert!(fts_hits >= 1);

    let price_history_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM sku_price_history")
        .fetch_one(&pool)
        .await
        .expect("sku_price_history query");
    assert_eq!(price_history_count, 9);
}
