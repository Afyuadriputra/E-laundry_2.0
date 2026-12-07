# Database dan model domain

## Cakupan dan cara baca

Inventaris berikut berasal dari metadata SQLAlchemy `backend/app/db/models_registry.py` dan model yang diimpornya. Tipe adalah tipe deklarasi ORM, bukan jaminan tipe fisik identik pada setiap dialect. Default Python diterapkan oleh ORM; server default diterapkan oleh database. `nullable` menjelaskan deklarasi, bukan validasi API. Sumber migrasi: `backend/alembic/versions/`; `backend/alembic/env.py` menggunakan `Base.metadata`.

## ERD berdasarkan foreign key

Kardinalitas berikut dihitung dari nullable dan unique pada kolom FK tunggal. Relasi merujuk ke constraint, bukan bukti bahwa kedua baris memiliki business_id yang sama. Nama label adalah kolom FK di tabel anak.

```mermaid
erDiagram
    users o|--o{ audit_logs : "actor_user_id"
    businesses ||--o| business_settings : "business_id"
    users o|--o{ business_settings : "updated_by"
    businesses ||--o{ customers : "business_id"
    users ||--o{ delivery_status_history : "changed_by"
    delivery_tasks ||--o{ delivery_status_history : "delivery_task_id"
    businesses ||--o{ delivery_tasks : "business_id"
    users o|--o{ delivery_tasks : "courier_user_id"
    users ||--o{ delivery_tasks : "created_by"
    orders o|--o{ delivery_tasks : "order_id"
    pickup_requests o|--o{ delivery_tasks : "pickup_request_id"
    businesses ||--o{ expenses : "business_id"
    users ||--o{ expenses : "created_by"
    users ||--o{ order_handoffs : "confirmed_by_user_id"
    delivery_tasks o|--o{ order_handoffs : "delivery_task_id"
    orders ||--o| order_handoffs : "order_id"
    orders ||--o{ order_items : "order_id"
    services ||--o{ order_items : "service_id"
    users o|--o{ order_status_history : "changed_by"
    orders ||--o{ order_status_history : "order_id"
    businesses ||--o{ orders : "business_id"
    users ||--o{ orders : "created_by"
    customers ||--o{ orders : "customer_id"
    pickup_requests o|--o| orders : "pickup_request_id"
    payments ||--o| payment_voids : "payment_id"
    users ||--o{ payment_voids : "voided_by"
    orders ||--o{ payments : "order_id"
    users ||--o{ payments : "verified_by"
    businesses ||--o{ pickup_requests : "business_id"
    customers o|--o{ pickup_requests : "customer_id"
    businesses ||--o{ services : "business_id"
    users o|--o{ tracking_tokens : "created_by"
    orders o|--o{ tracking_tokens : "order_id"
    pickup_requests o|--o{ tracking_tokens : "pickup_request_id"
    users ||--o{ user_sessions : "user_id"
    businesses ||--o{ users : "business_id"
```

## Definisi tabel ORM

Kolom kunci, nilai default, constraint, dan index di bawah diambil dari metadata ORM. `-` berarti tidak dideklarasikan; `Python callable` adalah fungsi generator ORM. Index unik dicatat terpisah.

### `audit_logs` -> `AuditLog`

Sumber: `backend/app/modules/audit/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `actor_user_id` | `CHAR(32)` | ya | FK users.id (ON DELETE SET NULL) | `-` | `-` |
| `action` | `VARCHAR(100)` | tidak | - | `-` | `-` |
| `resource_type` | `VARCHAR(100)` | tidak | - | `-` | `-` |
| `resource_id` | `CHAR(32)` | ya | - | `-` | `-` |
| `request_id` | `VARCHAR(100)` | ya | - | `-` | `-` |
| `before_data` | `JSON` | ya | - | `-` | `-` |
| `after_data` | `JSON` | ya | - | `-` | `-` |
| `reason` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `<lambda>()` | `now()` |

Index: `ix_audit_logs_resource_created` (audit_logs.resource_type, audit_logs.resource_id, audit_logs.created_at).

### `business_settings` -> `BusinessSettings`

Sumber: `backend/app/modules/businesses/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | UNIQUE; FK businesses.id (ON DELETE CASCADE) | `-` | `-` |
| `pickup_enabled` | `BOOLEAN` | tidak | - | `True` | `-` |
| `delivery_enabled` | `BOOLEAN` | tidak | - | `True` | `-` |
| `default_delivery_fee` | `BIGINT` | tidak | - | `5000` | `-` |
| `default_completion_hours` | `INTEGER` | tidak | - | `48` | `-` |
| `weight_precision` | `SMALLINT` | tidak | - | `1` | `-` |
| `weight_rounding_mode` | `VARCHAR(32)` | tidak | - | `HALF_UP` | `-` |
| `operating_hours` | `JSON` | ya | - | `-` | `-` |
| `updated_by` | `CHAR(32)` | ya | FK users.id (ON DELETE SET NULL) | `-` | `-` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: UNIQUE `tanpa nama`: `business_id`.

ORM on-update: `updated_at`.

### `businesses` -> `Business`

Sumber: `backend/app/modules/businesses/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `name` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `phone_e164` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `address` | `TEXT` | tidak | - | `-` | `-` |
| `logo_path` | `TEXT` | ya | - | `-` | `-` |
| `timezone` | `VARCHAR(64)` | tidak | - | `Asia/Jakarta` | `-` |
| `is_active` | `BOOLEAN` | tidak | - | `True` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

ORM on-update: `updated_at`.

### `customers` -> `Customer`

Sumber: `backend/app/modules/customers/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `full_name` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `phone_e164` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `address` | `TEXT` | ya | - | `-` | `-` |
| `notes` | `TEXT` | ya | - | `-` | `-` |
| `is_active` | `BOOLEAN` | tidak | - | `True` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Index: `ix_customers_business_id` (customers.business_id); `ix_customers_business_name` (customers.business_id, customers.full_name); `ix_customers_business_phone` (customers.business_id, customers.phone_e164); `ix_customers_full_name` (customers.full_name); `ix_customers_phone_e164` (customers.phone_e164).

ORM on-update: `updated_at`.

### `delivery_status_history` -> `DeliveryStatusHistory`

Sumber: `backend/app/modules/pickup_delivery/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `delivery_task_id` | `CHAR(32)` | tidak | FK delivery_tasks.id (ON DELETE CASCADE) | `-` | `-` |
| `from_status` | `VARCHAR(30)` | ya | - | `-` | `-` |
| `to_status` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `changed_by` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `reason` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |

Index: `ix_delivery_status_history_delivery_task_id` (delivery_status_history.delivery_task_id).

### `delivery_tasks` -> `DeliveryTask`

Sumber: `backend/app/modules/pickup_delivery/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `task_type` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `pickup_request_id` | `CHAR(32)` | ya | FK pickup_requests.id (ON DELETE CASCADE) | `-` | `-` |
| `order_id` | `CHAR(32)` | ya | FK orders.id (ON DELETE RESTRICT) | `-` | `-` |
| `courier_user_id` | `CHAR(32)` | ya | FK users.id (ON DELETE SET NULL) | `-` | `-` |
| `scheduled_start_at` | `DATETIME` | ya | - | `-` | `-` |
| `scheduled_end_at` | `DATETIME` | ya | - | `-` | `-` |
| `status` | `VARCHAR(30)` | tidak | - | `PENDING` | `-` |
| `recipient_name` | `VARCHAR(150)` | ya | - | `-` | `-` |
| `destination_address` | `TEXT` | tidak | - | `-` | `-` |
| `destination_phone` | `VARCHAR(20)` | ya | - | `-` | `-` |
| `proof_photo_path` | `TEXT` | ya | - | `-` | `-` |
| `completed_at` | `DATETIME` | ya | - | `-` | `-` |
| `failure_reason` | `TEXT` | ya | - | `-` | `-` |
| `created_by` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: CHECK `chk_delivery_tasks_type_target`: `(task_type = 'PICKUP' AND pickup_request_id IS NOT NULL AND order_id IS NULL) OR (task_type = 'DELIVERY' AND order_id IS NOT NULL AND pickup_request_id IS NULL)`.

Index: `ix_delivery_tasks_business_id` (delivery_tasks.business_id); `ix_delivery_tasks_courier_status` (delivery_tasks.courier_user_id, delivery_tasks.status); `ix_delivery_tasks_courier_user_id` (delivery_tasks.courier_user_id); `ix_delivery_tasks_order_id` (delivery_tasks.order_id); `ix_delivery_tasks_pickup_request_id` (delivery_tasks.pickup_request_id); `ix_delivery_tasks_status` (delivery_tasks.status).

ORM on-update: `updated_at`.

### `expenses` -> `Expense`

Sumber: `backend/app/modules/expenses/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `category` | `VARCHAR(60)` | tidak | - | `-` | `-` |
| `amount` | `BIGINT` | tidak | - | `-` | `-` |
| `expense_date` | `DATE` | tidak | - | `-` | `-` |
| `description` | `TEXT` | ya | - | `-` | `-` |
| `created_by` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: CHECK `chk_expenses_amount_positive`: `amount > 0`.

Index: `idx_expenses_business_date` (expenses.business_id, expenses.expense_date); `ix_expenses_business_id` (expenses.business_id).

ORM on-update: `updated_at`.

### `idempotency_records` -> `IdempotencyRecord`

Sumber: `backend/app/modules/idempotency/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `scope_key` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `operation` | `VARCHAR(100)` | tidak | - | `-` | `-` |
| `idempotency_key_hash` | `VARCHAR(128)` | tidak | - | `-` | `-` |
| `request_hash` | `VARCHAR(128)` | tidak | - | `-` | `-` |
| `status` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `response_status_code` | `INTEGER` | ya | - | `-` | `-` |
| `response_reference` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `_FunctionGenerator()` | `-` |
| `expires_at` | `DATETIME` | tidak | - | `-` | `-` |

Constraint: UNIQUE `uq_idempotency_scope_op_key`: `scope_key`, `operation`, `idempotency_key_hash`.

### `order_handoffs` -> `OrderHandoff`

Sumber: `backend/app/modules/orders/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `order_id` | `CHAR(32)` | tidak | UNIQUE; FK orders.id (ON DELETE CASCADE) | `-` | `-` |
| `delivery_task_id` | `CHAR(32)` | ya | FK delivery_tasks.id (ON DELETE SET NULL) | `-` | `-` |
| `handoff_method` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `received_by_name` | `VARCHAR(150)` | ya | - | `-` | `-` |
| `confirmed_by_user_id` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `confirmed_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `notes` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: UNIQUE `tanpa nama`: `order_id`.

### `order_items` -> `OrderItem`

Sumber: `backend/app/modules/orders/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `order_id` | `CHAR(32)` | tidak | FK orders.id (ON DELETE CASCADE) | `-` | `-` |
| `service_id` | `CHAR(32)` | tidak | FK services.id (ON DELETE RESTRICT) | `-` | `-` |
| `service_name_snapshot` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `pricing_type_snapshot` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `unit_snapshot` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `quantity` | `NUMERIC(10, 3)` | tidak | - | `-` | `-` |
| `unit_price_snapshot` | `BIGINT` | tidak | - | `-` | `-` |
| `line_total_amount` | `BIGINT` | tidak | - | `-` | `-` |
| `requires_ironing_snapshot` | `BOOLEAN` | tidak | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: CHECK `ck_order_items_line_total`: `line_total_amount >= 0`; CHECK `ck_order_items_quantity`: `quantity > 0`; CHECK `ck_order_items_unit_price`: `unit_price_snapshot >= 0`.

Index: `ix_order_items_order_id` (order_items.order_id).

### `order_status_history` -> `OrderStatusHistory`

Sumber: `backend/app/modules/orders/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `order_id` | `CHAR(32)` | tidak | FK orders.id (ON DELETE CASCADE) | `-` | `-` |
| `from_status` | `VARCHAR(30)` | ya | - | `-` | `-` |
| `to_status` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `changed_by` | `CHAR(32)` | ya | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `reason` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |

Index: `ix_order_status_history_order_id` (order_status_history.order_id).

### `orders` -> `Order`

Sumber: `backend/app/modules/orders/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `order_number` | `VARCHAR(40)` | tidak | UNIQUE | `-` | `-` |
| `customer_id` | `CHAR(32)` | tidak | FK customers.id (ON DELETE RESTRICT) | `-` | `-` |
| `pickup_request_id` | `CHAR(32)` | ya | UNIQUE; FK pickup_requests.id (ON DELETE SET NULL) | `-` | `-` |
| `created_by` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `operational_status` | `VARCHAR(30)` | tidak | - | `RECEIVED` | `-` |
| `intake_method` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `return_method` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `subtotal_amount` | `BIGINT` | tidak | - | `0` | `-` |
| `extra_charge_amount` | `BIGINT` | tidak | - | `0` | `-` |
| `delivery_fee_amount` | `BIGINT` | tidak | - | `0` | `-` |
| `total_amount` | `BIGINT` | tidak | - | `0` | `-` |
| `estimated_completion_at` | `DATETIME` | tidak | - | `-` | `-` |
| `customer_notes` | `TEXT` | ya | - | `-` | `-` |
| `internal_notes` | `TEXT` | ya | - | `-` | `-` |
| `version` | `INTEGER` | tidak | - | `1` | `-` |
| `completed_at` | `DATETIME` | ya | - | `-` | `-` |
| `cancelled_at` | `DATETIME` | ya | - | `-` | `-` |
| `cancellation_reason` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: CHECK `ck_orders_delivery_fee_amount`: `delivery_fee_amount >= 0`; CHECK `ck_orders_extra_charge_amount`: `extra_charge_amount >= 0`; CHECK `ck_orders_subtotal_amount`: `subtotal_amount >= 0`; CHECK `ck_orders_total_amount`: `total_amount >= 0`; UNIQUE `tanpa nama`: `pickup_request_id`.

Index: `ix_orders_business_created` (orders.business_id, orders.created_at); `ix_orders_business_id` (orders.business_id); `ix_orders_business_status` (orders.business_id, orders.operational_status); `ix_orders_customer_id` (orders.customer_id); `ix_orders_operational_status` (orders.operational_status); `ix_orders_order_number` (orders.order_number) UNIQUE.

ORM on-update: `updated_at`.

### `payment_voids` -> `PaymentVoid`

Sumber: `backend/app/modules/payments/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `payment_id` | `CHAR(32)` | tidak | UNIQUE; FK payments.id (ON DELETE RESTRICT) | `-` | `-` |
| `reason` | `TEXT` | tidak | - | `-` | `-` |
| `voided_by` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `voided_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |

Index: `ix_payment_voids_payment_id` (payment_voids.payment_id) UNIQUE.

### `payments` -> `Payment`

Sumber: `backend/app/modules/payments/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `order_id` | `CHAR(32)` | tidak | FK orders.id (ON DELETE RESTRICT) | `-` | `-` |
| `amount` | `BIGINT` | tidak | - | `-` | `-` |
| `method` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `verification_status` | `VARCHAR(20)` | tidak | - | `-` | `VERIFIED` |
| `payment_time` | `DATETIME` | tidak | - | `-` | `now()` |
| `verified_by` | `CHAR(32)` | tidak | FK users.id (ON DELETE RESTRICT) | `-` | `-` |
| `verified_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `reference_note` | `VARCHAR(255)` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: CHECK `chk_payments_amount_positive`: `amount > 0`.

Index: `idx_payments_order_time` (payments.order_id, payments.payment_time); `ix_payments_order_id` (payments.order_id).

### `pickup_requests` -> `PickupRequest`

Sumber: `backend/app/modules/pickup_delivery/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `customer_id` | `CHAR(32)` | ya | FK customers.id (ON DELETE SET NULL) | `-` | `-` |
| `request_number` | `VARCHAR(40)` | tidak | UNIQUE | `-` | `-` |
| `requester_name` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `phone_e164` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `pickup_address` | `TEXT` | tidak | - | `-` | `-` |
| `requested_date` | `DATE` | tidak | - | `-` | `-` |
| `requested_time_start` | `TIME` | tidak | - | `-` | `-` |
| `requested_time_end` | `TIME` | tidak | - | `-` | `-` |
| `confirmed_start_at` | `DATETIME` | ya | - | `-` | `-` |
| `confirmed_end_at` | `DATETIME` | ya | - | `-` | `-` |
| `status` | `VARCHAR(30)` | tidak | - | `REQUESTED` | `-` |
| `notes` | `TEXT` | ya | - | `-` | `-` |
| `rejection_reason` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Index: `ix_pickup_requests_business_id` (pickup_requests.business_id); `ix_pickup_requests_business_status` (pickup_requests.business_id, pickup_requests.status); `ix_pickup_requests_customer_id` (pickup_requests.customer_id); `ix_pickup_requests_request_number` (pickup_requests.request_number) UNIQUE; `ix_pickup_requests_requested_date` (pickup_requests.requested_date); `ix_pickup_requests_status` (pickup_requests.status).

ORM on-update: `updated_at`.

### `services` -> `Service`

Sumber: `backend/app/modules/services/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `name` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `pricing_type` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `unit` | `VARCHAR(20)` | tidak | - | `-` | `-` |
| `unit_price` | `BIGINT` | tidak | - | `-` | `-` |
| `estimated_hours` | `INTEGER` | ya | - | `-` | `-` |
| `requires_ironing` | `BOOLEAN` | tidak | - | `False` | `-` |
| `is_active` | `BOOLEAN` | tidak | - | `True` | `-` |
| `version` | `INTEGER` | tidak | - | `1` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: CHECK `ck_services_unit_price`: `unit_price >= 0`.

Index: `ix_services_business_active` (services.business_id, services.is_active); `ix_services_business_id` (services.business_id); `ix_services_business_name` (services.business_id, services.name).

ORM on-update: `updated_at`.

### `tracking_tokens` -> `TrackingToken`

Sumber: `backend/app/modules/tracking/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `order_id` | `CHAR(32)` | ya | FK orders.id (ON DELETE CASCADE) | `-` | `-` |
| `pickup_request_id` | `CHAR(32)` | ya | FK pickup_requests.id (ON DELETE CASCADE) | `-` | `-` |
| `token_hash` | `VARCHAR(128)` | tidak | UNIQUE | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `expires_at` | `DATETIME` | tidak | - | `-` | `-` |
| `revoked_at` | `DATETIME` | ya | - | `-` | `-` |
| `created_by` | `CHAR(32)` | ya | FK users.id (ON DELETE SET NULL) | `-` | `-` |

Constraint: CHECK `chk_tracking_tokens_single_target`: `num_nonnulls(order_id, pickup_request_id) = 1`.

Index: `ix_tracking_tokens_order_id` (tracking_tokens.order_id); `ix_tracking_tokens_pickup_request_id` (tracking_tokens.pickup_request_id); `ix_tracking_tokens_token_hash` (tracking_tokens.token_hash) UNIQUE.

### `user_sessions` -> `UserSession`

Sumber: `backend/app/modules/auth/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `user_id` | `CHAR(32)` | tidak | FK users.id (ON DELETE CASCADE) | `-` | `-` |
| `session_token_hash` | `VARCHAR(128)` | tidak | UNIQUE | `-` | `-` |
| `csrf_secret_hash_or_reference` | `TEXT` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `last_activity_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `expires_at` | `DATETIME` | tidak | - | `-` | `-` |
| `absolute_expires_at` | `DATETIME` | tidak | - | `-` | `-` |
| `revoked_at` | `DATETIME` | ya | - | `-` | `-` |
| `user_agent_summary` | `TEXT` | ya | - | `-` | `-` |

Index: `ix_user_sessions_session_token_hash` (user_sessions.session_token_hash) UNIQUE.

### `users` -> `User`

Sumber: `backend/app/modules/users/models.py`.

| Kolom | Tipe ORM | NULL | PK / FK | Default Python | Default server |
|---|---|---|---|---|---|
| `id` | `CHAR(32)` | tidak | PK | `uuid4()` | `-` |
| `business_id` | `CHAR(32)` | tidak | FK businesses.id (ON DELETE RESTRICT) | `-` | `-` |
| `username` | `VARCHAR(80)` | tidak | - | `-` | `-` |
| `full_name` | `VARCHAR(150)` | tidak | - | `-` | `-` |
| `password_hash` | `TEXT` | tidak | - | `-` | `-` |
| `role` | `VARCHAR(30)` | tidak | - | `-` | `-` |
| `phone_e164` | `VARCHAR(20)` | ya | - | `-` | `-` |
| `is_active` | `BOOLEAN` | tidak | - | `True` | `-` |
| `password_changed_at` | `DATETIME` | ya | - | `-` | `-` |
| `last_login_at` | `DATETIME` | ya | - | `-` | `-` |
| `created_at` | `DATETIME` | tidak | - | `-` | `now()` |
| `updated_at` | `DATETIME` | tidak | - | `-` | `now()` |

Constraint: UNIQUE `uq_users_business_username`: `business_id`, `username`.

ORM on-update: `updated_at`.

## Perbandingan SQLite lokal

Pemeriksaan dilakukan read-only terhadap `dev_laundry.db` di root proyek; isi baris data tidak diperiksa. Ini adalah snapshot lokal, bukan bukti schema database deployment.

- Tabel ORM: 19; tabel SQLite: 19.
- Hanya ORM: tidak ada.
- Hanya SQLite: tidak ada.
- Revision Alembic SQLite tidak tersedia.

Perbandingan ini hanya membandingkan nama tabel dan kolom; tipe, default, indeks dan constraint aktual perlu diperiksa per dialect dan revisi migrasi sebelum perubahan schema.

## Enum dan nilai domain

| Domain | Nilai | Sumber |
|---|---|---|
| Role pengguna | `OWNER`, `CASHIER`, `STAFF`, `COURIER` | `backend/app/modules/users/models.py:UserRole` |
| Layanan: tarif dan satuan | `PER_KG`, `PER_ITEM`; `KG`, `PCS` | `backend/app/modules/services/schemas.py:PricingType`, `ServiceUnit` |
| Metode intake | `DROP_OFF`, `COURIER_PICKUP` | `backend/app/modules/orders/schemas.py:IntakeMethod` |
| Metode pengembalian | `SELF_PICKUP`, `HOME_DELIVERY` | `backend/app/modules/orders/schemas.py:ReturnMethod` |
| Status operasional | `RECEIVED`, `QUEUED`, `WASHING`, `DRYING`, `IRONING`, `QC_PACKING`, `READY`, `COMPLETED`, `CANCELLED` | `backend/app/modules/orders/domain/state_machine.py:OperationalStatus` |
| Status pembayaran turunan | `UNPAID`, `PARTIALLY_PAID`, `PAID` | `backend/app/modules/payments/domain/balance.py:PaymentStatus` |
| Metode pembayaran | `CASH`, `BANK_TRANSFER`, `QRIS_MANUAL` | `backend/app/modules/payments/schemas.py:PaymentMethod` |
| Kategori pengeluaran | `DETERGENT`, `FRAGRANCE`, `PACKAGING`, `ELECTRICITY`, `WATER`, `TRANSPORT`, `EQUIPMENT_MAINTENANCE`, `OTHER` | `backend/app/modules/expenses/schemas.py:ExpenseCategory` |
| Status penjemputan | `REQUESTED`, `CONFIRMED`, `ASSIGNED`, `EN_ROUTE`, `PICKED_UP`, `AT_LAUNDRY`, `CONVERTED`, `REJECTED`, `FAILED`, `CANCELLED` | `backend/app/modules/pickup_delivery/models.py:PickupStatus` |
| Jenis tugas | `PICKUP`, `DELIVERY` | `backend/app/modules/pickup_delivery/models.py:DeliveryTaskType` |
| Status tugas | `PENDING`, `ASSIGNED`, `EN_ROUTE`, `ARRIVED`, `COMPLETED`, `FAILED`, `CANCELLED` | `backend/app/modules/pickup_delivery/models.py:DeliveryTaskStatus` |

Enum aplikasi di atas tidak otomatis berarti ada SQL ENUM atau CHECK di database; rujuk constraint masing-masing tabel.

## Siklus order

Sumber: `backend/app/modules/orders/domain/state_machine.py:STANDARD_TRANSITIONS`, `OrderStateMachine.validate_transition`; pemanggil `backend/app/modules/orders/service.py:OrderService.transition_status`. Dari status nonterminal pembatalan diperbolehkan dengan alasan; status terminal tidak dapat diubah melalui state machine. `DRYING -> IRONING` memerlukan item yang membutuhkan setrika, sedangkan `DRYING -> QC_PACKING` juga ada pada tabel transisi. `READY -> COMPLETED` memerlukan handoff dan lunas.

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> QUEUED
    QUEUED --> WASHING
    WASHING --> DRYING
    DRYING --> IRONING: requires_ironing
    DRYING --> QC_PACKING
    IRONING --> QC_PACKING
    QC_PACKING --> READY
    READY --> COMPLETED: handoff dan lunas
    RECEIVED --> CANCELLED: alasan
    QUEUED --> CANCELLED: alasan
    WASHING --> CANCELLED: alasan
    DRYING --> CANCELLED: alasan
    IRONING --> CANCELLED: alasan
    QC_PACKING --> CANCELLED: alasan
    READY --> CANCELLED: alasan
    COMPLETED --> [*]
    CANCELLED --> [*]
```

## Pembayaran dan pembatalan

`calculate_payment_balance` menjumlahkan pembayaran `VERIFIED` tanpa `PaymentVoid`; sisa = max(0, total - jumlah terverifikasi). Total nol atau jumlah pembayaran >= total menghasilkan `PAID`, jumlah > 0 menghasilkan `PARTIALLY_PAID`, selebihnya `UNPAID`. Status ini dihitung saat dibutuhkan, bukan state tersimpan yang memiliki tabel transisi. Void dapat mengurangi jumlah dan mengubah status ke belakang. Sumber: `backend/app/modules/payments/domain/balance.py:calculate_payment_balance`, `backend/app/modules/payments/models.py:PaymentVoid`.

```mermaid
stateDiagram-v2
    [*] --> UNPAID: total positif dan belum bayar
    [*] --> PAID: total nol
    UNPAID --> PARTIALLY_PAID: pembayaran sebagian
    UNPAID --> PAID: pembayaran penuh
    PARTIALLY_PAID --> PAID: pembayaran melunasi
    PAID --> PARTIALLY_PAID: void sebagian
    PAID --> UNPAID: void seluruh pembayaran
    PARTIALLY_PAID --> UNPAID: void seluruh pembayaran
```

## Penjemputan dan tugas kurir

`PickupDeliveryService.confirm_pickup_request` menerima REQUESTED atau CONFIRMED dan menetapkan CONFIRMED atau ASSIGNED; `reject_pickup_request` menolak kecuali CONVERTED, AT_LAUNDRY atau REJECTED; konversi menerima PICKED_UP, AT_LAUNDRY, ASSIGNED atau CONFIRMED dan menetapkan CONVERTED. Penyelesaian tugas PICKUP menetapkan pickup AT_LAUNDRY. Nilai enum lain tidak membuktikan adanya jalur transisi untuk masing-masing nilai. Sumber: `backend/app/modules/pickup_delivery/service.py`.

`update_delivery_task_status` hanya melarang perubahan dari COMPLETED atau CANCELLED dan mewajibkan alasan pada target FAILED; fungsi tersebut tidak menerapkan tabel urutan transisi. Pada tugas DELIVERY yang diselesaikan, ia dapat membuat handoff dan langsung mengubah order READY menjadi COMPLETED; jalur ini tidak memanggil `OrderStateMachine.validate_transition`.

## Migrasi dan aturan data lintas tabel

Rantai revisi Alembic yang dideklarasikan berurutan: `ec501d8d2522` (M1 auth/business) → `7a89e41b2c10` (M2 operasi laundry) → `d912a784c4e1` (M3 keuangan/invoice) → `c018a74e512b` (M4 tracking) → `e528b96f140a` (M5 logistik) → `a619c28e401b` (M7 audit). Nama berkas berada di `backend/alembic/versions/`; urutan diambil dari `revision` dan `down_revision`, bukan nama berkas. Snapshot SQLite tidak memiliki tabel `alembic_version`, sehingga revisi yang diterapkan tidak dapat ditentukan dari snapshot itu.

- `orders` menyimpan jumlah subtotal, biaya ekstra, biaya antar, dan total dalam integer; `order_items` menyimpan snapshot nama, harga, unit, tipe tarif, dan kebutuhan setrika agar perhitungan historis tidak bergantung pada perubahan layanan. Sumber: `backend/app/modules/orders/models.py`, `OrderService.create_order`.
- `PricingEngine.calculate_line_item` membulatkan berat per kg ke 0,1 menggunakan ROUND_HALF_UP lalu menerapkan minimum tagihan 3,0 kg per baris; quantity satuan harus bilangan bulat positif. `calculate_order` menjumlahkan baris dan biaya ekstra serta antar nonnegatif. Quantity yang disimpan dalam snapshot adalah measured quantity, bukan billable quantity. Sumber: `backend/app/modules/orders/domain/pricing.py` dan `backend/app/modules/orders/service.py`.
- `TrackingToken` menyimpan hash token, masa berlaku dan pencabutan; CHECK `num_nonnulls(order_id, pickup_request_id) = 1` mensyaratkan tepat satu target. SQLite memerlukan fungsi yang didaftarkan `backend/app/db/session.py`; jangan berasumsi koneksi SQLite eksternal telah mendaftarkannya.
- `PaymentVoid.payment_id` unik sehingga paling banyak satu catatan void untuk sebuah payment; `Payment.is_voided` diturunkan dari keberadaan relasi tersebut. Lihat `backend/app/modules/payments/models.py`.
