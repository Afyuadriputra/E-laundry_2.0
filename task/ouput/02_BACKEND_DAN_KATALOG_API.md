# Backend dan katalog API

Sumber utama: `backend/app/main.py`, `backend/app/api/v1/router.py`, router tiap modul dan OpenAPI yang dibangkitkan oleh `app.openapi()`. Katalog mencakup semua operasi yang terdaftar, termasuk root; path berawalan `/api/v1` kecuali root. Nama schema menunjuk komponen Pydantic/OpenAPI; kode sumber schemas adalah acuan validator dan nilai default. Penelusuran statis call chain menunjukkan panggilan langsung dan satu tingkat service/repository, bukan klaim seluruh call graph dinamis.

## Arsitektur

`main.py` mendaftarkan CORS, request ID, security headers, exception handlers dan `api_v1_router`. Router menangani HTTP, Pydantic, dependency session dan peran; service menangani aturan domain; beberapa service memakai repository, sementara lainnya menggunakan SQLAlchemy Session langsung. `app/db/session.py:get_db` menyediakan session. Error `AppException`, validasi request, SQLAlchemy dan exception umum dipetakan oleh `core/exception_handlers.py` ke objek `error` dan `request_id`; sukses umumnya `StandardResponse`. `dashboard/router.py` dan router alternatif pickup/tracking tidak terdaftar oleh router utama, sehingga tidak dihitung sebagai API aktif.

## Autentikasi dan akses

`auth/router.py:login` memanggil `AuthService.authenticate_user` dan `create_session`. Password memakai Argon2id (`core/security.py`); token acak disimpan sebagai hash SHA-256 pada sesi, dikirim sebagai cookie HttpOnly `session_id`, dengan CSRF cookie terpisah. `auth/dependencies.py:get_current_user_and_session` memakai cookie dahulu lalu Bearer, mencari sesi aktif dan user; masa tidak aktif 12 jam diperbarui hingga batas absolut tujuh hari. Login gagal dibatasi lima per lima menit per kombinasi IP dan username di memori proses. Logout mencabut sesi; perubahan password mencabut seluruh sesi. Ini adalah sesi server-side, bukan JWT atau refresh-token flow. `verify_csrf` memeriksa header `X-CSRF-Token` pada operasi mutasi yang memasang dependency itu; lihat setiap operasi, jangan menganggap semua POST dilindungi. `core/permissions.py` mendefinisikan OWNER, CASHIER, STAFF, COURIER serta kombinasi dependency; beberapa router menggunakan `require_roles` langsung.

## Aturan bisnis inti

- `orders/domain/pricing.py:PricingEngine`: berat PER_KG dibulatkan ke 0,1 kg HALF_UP dengan minimum tagihan 3 kg per baris, PER_ITEM wajib bilangan bulat positif. Total = subtotal + biaya tambahan + ongkir; tidak ada pengurangan diskon dalam rumus ini. `OrderService.create_order` memeriksa pelanggan dan layanan dalam bisnis, layanan aktif, lalu menyimpan harga dan atribut layanan sebagai snapshot.
- `orders/domain/state_machine.py:OrderStateMachine`: RECEIVED -> QUEUED -> WASHING -> DRYING -> IRONING atau QC_PACKING -> READY -> COMPLETED. DRYING -> IRONING membutuhkan item yang memerlukan setrika; transisi ke CANCELLED dari status nonterminal membutuhkan alasan. COMPLETED mensyaratkan bukti handoff dan pelunasan. Service juga memakai expected version; lihat `orders/service.py:transition_status` untuk semua pemeriksaan.
- `payments/service.py:PaymentService.record_payment` mengunci order, menolak order batal, nominal nonpositif dan overpayment; idempotency key opsional; pembayaran dicatat VERIFIED. `calculate_payment_balance` menghitung jumlah VERIFIED yang tidak di-void, menghasilkan UNPAID/PARTIALLY_PAID/PAID; total nol dianggap PAID. Void mempertahankan riwayat dan merekam audit.
- Pickup, delivery, tracking, invoice, expense dan laporan masing-masing ditangani service dengan nama modul terkait. `reports/service.py` dan `reports/repository.py` adalah sumber agregasi; export CSV oleh `reports/csv_export.py`. Role laporan berbeda menurut route.

`require_owner` = OWNER; `require_owner_or_cashier` = OWNER/CASHIER; `require_staff_or_above` = OWNER/CASHIER/STAFF; `require_any_authenticated` = OWNER/CASHIER/STAFF/COURIER. `get_current_user` mensyaratkan sesi aktif tanpa membatasi role; `require_roles(...)` menyebut role secara eksplisit. `get_db` sendiri bukan guard. Handler tanpa dependency autentikasi dan tanpa pemeriksaan manual pada source adalah publik. Dependency `verify_csrf` juga memerlukan sesi aktif.

`OrderService.transition_status` membandingkan `expected_version`, mencatat riwayat dan audit untuk pembatalan/penyelesaian. Pada transisi COMPLETED dan tagihan lunas, bila handoff belum ada service membuat handoff `CUSTOMER_PICKUP` sebelum validasi state. Periksa `return_method` dan workflow delivery sebelum mengandalkan ini sebagai bukti pengantaran.

`ReportsService.get_dashboard_summary` menghitung metrik operasional dan menyediakan nilai finansial hanya bagi OWNER; tanggal default hari ini. Pengeluaran dan pembayaran diolah terpisah, `simple_cash_difference` merupakan penerimaan dikurangi pengeluaran, bukan laba akuntansi.

## Katalog endpoint

Pada setiap item, parameter dan response berasal dari OpenAPI runtime; `Depends(...)` menunjukkan dependency dalam signature/decorator. Ketika tidak ada dependency role, ini tidak otomatis berarti role tertentu: baca fungsi bila terdapat pemeriksaan tambahan. `422` validasi standar tidak diulang.

### 1. GET `/api/v1/health/live`

- Ringkasan: Liveness Probe
- Input: tidak ada
- Response: 200: `object` (application/json)
- Handler: `backend/app/api/v1/health.py:22` `liveness`. Dependency: tidak dideklarasikan pada handler.
- Panggilan langsung: tidak ada service/repository/db langsung dalam handler.

### 2. GET `/api/v1/health/ready`

- Ringkasan: Readiness Probe
- Input: tidak ada
- Response: 200: `Response Readiness Api V1 Health Ready Get` (application/json)
- Handler: `backend/app/api/v1/health.py:31` `readiness`. Dependency: `get_db`.
- Panggilan langsung: `db.execute`.

### 3. GET `/api/v1/auth/csrf`

- Ringkasan: Get Csrf
- Input: tidak ada
- Response: 200: `StandardResponse_CsrfResponse_` (application/json)
- Handler: `backend/app/modules/auth/router.py:29` `get_csrf`. Dependency: `get_db`.
- Panggilan langsung: `AuthService.get_active_session`.
  - `AuthService.get_active_session` (backend/app/modules/auth/service.py:117) -> `db.execute(stmt).first`, `db.commit`, `db.execute`

### 4. POST `/api/v1/auth/login`

- Ringkasan: Login
- Input: body application/json: `LoginRequest` wajib
- Response: 200: `StandardResponse_LoginResponse_` (application/json)
- Handler: `backend/app/modules/auth/router.py:60` `login`. Dependency: `get_db`.
- Panggilan langsung: `AuthService.authenticate_user`, `AuthService.create_session`.
  - `AuthService.authenticate_user` (backend/app/modules/auth/service.py:59) -> `AuthService.check_login_throttle`, `db.scalar`, `AuthService.reset_login_failures`, `db.commit`, `db.refresh`, `AuthService.record_login_failure`
  - `AuthService.create_session` (backend/app/modules/auth/service.py:87) -> `db.add`, `db.commit`, `db.refresh`

### 5. POST `/api/v1/auth/logout`

- Ringkasan: Logout
- Input: tidak ada
- Response: 200: `StandardResponse_MessageResponse_` (application/json)
- Handler: `backend/app/modules/auth/router.py:125` `logout`. Dependency: `get_db`.
- Panggilan langsung: `AuthService.revoke_session`.
  - `AuthService.revoke_session` (backend/app/modules/auth/service.py:161) -> `db.scalar`, `db.commit`

### 6. GET `/api/v1/auth/me`

- Ringkasan: Get Me
- Input: tidak ada
- Response: 200: `StandardResponse_UserSummary_` (application/json)
- Handler: `backend/app/modules/auth/router.py:147` `get_me`. Dependency: `get_current_user`.
- Panggilan langsung: tidak ada service/repository/db langsung dalam handler.

### 7. POST `/api/v1/auth/change-password`

- Ringkasan: Change Password
- Input: body application/json: `ChangePasswordRequest` wajib
- Response: 200: `StandardResponse_MessageResponse_` (application/json)
- Handler: `backend/app/modules/auth/router.py:169` `change_password`. Dependency: `verify_csrf`, `get_current_user`, `get_db`.
- Panggilan langsung: `AuthService.change_password`.
  - `AuthService.change_password` (backend/app/modules/auth/service.py:189) -> `db.commit`, `AuthService.revoke_all_user_sessions`

### 8. GET `/api/v1/users`

- Ringkasan: List Users
- Input: tidak ada
- Response: 200: `StandardResponse_list_UserRead__` (application/json)
- Handler: `backend/app/modules/users/router.py:19` `list_users`. Dependency: `require_owner`, `get_db`.
- Panggilan langsung: `UserService.list_users`.
  - `UserService.list_users` (backend/app/modules/users/service.py:16) -> `db.scalars(stmt).all`, `db.scalars`

### 9. POST `/api/v1/users`

- Ringkasan: Create User
- Input: body application/json: `UserCreate` wajib
- Response: 200: `StandardResponse_UserRead_` (application/json)
- Handler: `backend/app/modules/users/router.py:48` `create_user`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `UserService.create_user`.
  - `UserService.create_user` (backend/app/modules/users/service.py:29) -> `db.scalar`, `db.add`, `AuditService.record`, `db.commit`, `db.refresh`

### 10. PATCH `/api/v1/users/{user_id}`

- Ringkasan: Update User
- Input: path `user_id`: string wajib; body application/json: `UserUpdate` wajib
- Response: 200: `StandardResponse_UserRead_` (application/json)
- Handler: `backend/app/modules/users/router.py:75` `update_user`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `UserService.update_user`.
  - `UserService.update_user` (backend/app/modules/users/service.py:63) -> `UserService.get_user_by_id`, `db.commit`, `db.refresh`, `db.scalar`, `AuthService.revoke_all_user_sessions`

### 11. POST `/api/v1/users/{user_id}/deactivate`

- Ringkasan: Deactivate User
- Input: path `user_id`: string wajib
- Response: 200: `StandardResponse_UserRead_` (application/json)
- Handler: `backend/app/modules/users/router.py:103` `deactivate_user`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `UserService.deactivate_user`.
  - `UserService.deactivate_user` (backend/app/modules/users/service.py:108) -> `UserService.get_user_by_id`, `AuditService.record`, `db.commit`, `AuthService.revoke_all_user_sessions`, `db.refresh`, `db.scalar`

### 12. GET `/api/v1/business`

- Ringkasan: Get Business
- Input: tidak ada
- Response: 200: `StandardResponse_BusinessRead_` (application/json)
- Handler: `backend/app/modules/businesses/router.py:24` `get_business`. Dependency: `require_any_authenticated`, `get_db`.
- Panggilan langsung: `BusinessService.get_business`.
  - `BusinessService.get_business` (backend/app/modules/businesses/service.py:14) -> `db.scalar`

### 13. PATCH `/api/v1/business`

- Ringkasan: Update Business
- Input: body application/json: `BusinessUpdate` wajib
- Response: 200: `StandardResponse_BusinessRead_` (application/json)
- Handler: `backend/app/modules/businesses/router.py:50` `update_business`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `BusinessService.update_business`.
  - `BusinessService.update_business` (backend/app/modules/businesses/service.py:22) -> `BusinessService.get_business`, `db.commit`, `db.refresh`

### 14. GET `/api/v1/settings`

- Ringkasan: Get Settings
- Input: tidak ada
- Response: 200: `StandardResponse_BusinessSettingsRead_` (application/json)
- Handler: `backend/app/modules/businesses/router.py:73` `get_settings`. Dependency: `require_any_authenticated`, `get_db`.
- Panggilan langsung: `BusinessService.get_settings`.
  - `BusinessService.get_settings` (backend/app/modules/businesses/service.py:45) -> `db.scalar`, `db.add`, `db.commit`, `db.refresh`

### 15. PATCH `/api/v1/settings`

- Ringkasan: Update Settings
- Input: body application/json: `BusinessSettingsUpdate` wajib
- Response: 200: `StandardResponse_BusinessSettingsRead_` (application/json)
- Handler: `backend/app/modules/businesses/router.py:101` `update_settings`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `BusinessService.update_settings`.
  - `BusinessService.update_settings` (backend/app/modules/businesses/service.py:65) -> `BusinessService.get_settings`, `db.commit`, `db.refresh`

### 16. GET `/api/v1/customers`

- Ringkasan: List Customers
- Input: query `search`: string | null opsional; query `is_active`: boolean | null opsional; query `limit`: integer opsional; query `offset`: integer opsional
- Response: 200: `StandardResponse_list_CustomerResponse__` (application/json)
- Handler: `backend/app/modules/customers/router.py:23` `list_customers`. Dependency: `require_staff_or_above`, `get_db`.
- Panggilan langsung: `CustomerService.list_customers`, `CustomerService.get_order_count`.
  - `CustomerService.list_customers` (backend/app/modules/customers/service.py:15) -> `db.scalars(query.order_by(Customer.full_name.asc()).offset(offset).limit(limit)).all`, `db.scalar`, `db.scalars`
  - `CustomerService.get_order_count` (backend/app/modules/customers/service.py:119) -> `db.scalar`

### 17. POST `/api/v1/customers`

- Ringkasan: Create Customer
- Input: body application/json: `CustomerCreate` wajib
- Response: 200: `StandardResponse_CustomerResponse_` (application/json)
- Handler: `backend/app/modules/customers/router.py:76` `create_customer`. Dependency: `verify_csrf`, `require_owner_or_cashier`, `get_db`.
- Panggilan langsung: `CustomerService.create_customer`.
  - `CustomerService.create_customer` (backend/app/modules/customers/service.py:80) -> `db.add`, `db.commit`, `db.refresh`

### 18. GET `/api/v1/customers/{customer_id}`

- Ringkasan: Get Customer
- Input: path `customer_id`: string wajib
- Response: 200: `StandardResponse_CustomerResponse_` (application/json)
- Handler: `backend/app/modules/customers/router.py:55` `get_customer`. Dependency: `require_staff_or_above`, `get_db`.
- Panggilan langsung: `CustomerService.get_by_id`, `CustomerService.get_order_count`.
  - `CustomerService.get_by_id` (backend/app/modules/customers/service.py:59) -> `db.scalar`
  - `CustomerService.get_order_count` (backend/app/modules/customers/service.py:119) -> `db.scalar`

### 19. PUT `/api/v1/customers/{customer_id}`

- Ringkasan: Update Customer
- Input: path `customer_id`: string wajib; body application/json: `CustomerUpdate` wajib
- Response: 200: `StandardResponse_CustomerResponse_` (application/json)
- Handler: `backend/app/modules/customers/router.py:94` `update_customer`. Dependency: `verify_csrf`, `require_owner_or_cashier`, `get_db`.
- Panggilan langsung: `CustomerService.update_customer`, `CustomerService.get_order_count`.
  - `CustomerService.update_customer` (backend/app/modules/customers/service.py:95) -> `CustomerService.get_by_id`, `db.commit`, `db.refresh`
  - `CustomerService.get_order_count` (backend/app/modules/customers/service.py:119) -> `db.scalar`

### 20. GET `/api/v1/services`

- Ringkasan: List Services
- Input: query `is_active`: boolean | null opsional
- Response: 200: `StandardResponse_list_ServiceResponse__` (application/json)
- Handler: `backend/app/modules/services/router.py:19` `list_services`. Dependency: `require_staff_or_above`, `get_db`.
- Panggilan langsung: `ServiceCatalogService.list_services`.
  - `ServiceCatalogService.list_services` (backend/app/modules/services/service.py:14) -> `db.scalars(query.order_by(Service.name.asc())).all`, `db.scalars`, `Service.name.asc`

### 21. POST `/api/v1/services`

- Ringkasan: Create Service
- Input: body application/json: `ServiceCreate` wajib
- Response: 200: `StandardResponse_ServiceResponse_` (application/json)
- Handler: `backend/app/modules/services/router.py:56` `create_service`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `ServiceCatalogService.create_service`.
  - `ServiceCatalogService.create_service` (backend/app/modules/services/service.py:37) -> `db.add`, `AuditService.record`, `db.commit`, `db.refresh`

### 22. GET `/api/v1/services/{service_id}`

- Ringkasan: Get Service
- Input: path `service_id`: string wajib
- Response: 200: `StandardResponse_ServiceResponse_` (application/json)
- Handler: `backend/app/modules/services/router.py:38` `get_service`. Dependency: `require_staff_or_above`, `get_db`.
- Panggilan langsung: `ServiceCatalogService.get_by_id`.
  - `ServiceCatalogService.get_by_id` (backend/app/modules/services/service.py:25) -> `db.scalar`

### 23. PUT `/api/v1/services/{service_id}`

- Ringkasan: Update Service
- Input: path `service_id`: string wajib; body application/json: `ServiceUpdate` wajib
- Response: 200: `StandardResponse_ServiceResponse_` (application/json)
- Handler: `backend/app/modules/services/router.py:74` `update_service`. Dependency: `verify_csrf`, `require_owner`, `get_db`.
- Panggilan langsung: `ServiceCatalogService.update_service`.
  - `ServiceCatalogService.update_service` (backend/app/modules/services/service.py:62) -> `ServiceCatalogService.get_by_id`, `AuditService.record`, `db.commit`, `db.refresh`

### 24. POST `/api/v1/orders`

- Ringkasan: Create Order
- Input: body application/json: `OrderCreate` wajib
- Response: 200: `StandardResponse_OrderDetailResponse_` (application/json)
- Handler: `backend/app/modules/orders/router.py:91` `create_order`. Dependency: `verify_csrf`, `require_owner_or_cashier`, `get_db`.
- Panggilan langsung: `OrderService.create_order`, `OrderService.get_by_id`.
  - `OrderService.create_order` (backend/app/modules/orders/service.py:50) -> `PricingEngine.calculate_order`, `db.add`, `db.flush`, `TrackingService.generate_token_pair`, `db.commit`, `db.refresh`, `CustomerService.get_by_id`, `CustomerService.find_by_phone`, `db.scalars(select(Service).where(Service.id.in_(service_ids), Service.business_id == business_id)).all`, `CustomerService.create_customer`, `db.scalars`, `Service.id.in_`
  - `OrderService.get_by_id` (backend/app/modules/orders/service.py:191) -> `db.scalar`

### 25. GET `/api/v1/orders`

- Ringkasan: List Orders
- Input: query `operational_status`: string | null opsional; query `customer_id`: string | null opsional; query `search`: string | null opsional; query `limit`: integer opsional; query `offset`: integer opsional
- Response: 200: `StandardResponse_list_OrderListItemResponse__` (application/json)
- Handler: `backend/app/modules/orders/router.py:112` `list_orders`. Dependency: `require_staff_or_above`, `get_db`.
- Panggilan langsung: `OrderService.list_orders`.
  - `OrderService.list_orders` (backend/app/modules/orders/service.py:211) -> `db.scalar`, `db.scalars(query.options(joinedload(Order.customer)).order_by(Order.created_at.desc()).offset(offset).limit(limit)).unique().all`, `db.scalars(query.options(joinedload(Order.customer)).order_by(Order.created_at.desc()).offset(offset).limit(limit)).unique`, `db.scalars`

### 26. GET `/api/v1/orders/{order_id}`

- Ringkasan: Get Order
- Input: path `order_id`: string wajib
- Response: 200: `StandardResponse_OrderDetailResponse_` (application/json)
- Handler: `backend/app/modules/orders/router.py:139` `get_order`. Dependency: `require_staff_or_above`, `get_db`.
- Panggilan langsung: `OrderService.get_by_id`.
  - `OrderService.get_by_id` (backend/app/modules/orders/service.py:191) -> `db.scalar`

### 27. POST `/api/v1/orders/{order_id}/transition`

- Ringkasan: Transition Order Status
- Input: path `order_id`: string wajib; body application/json: `OrderStatusTransitionRequest` wajib
- Response: 200: `StandardResponse_OrderDetailResponse_` (application/json)
- Handler: `backend/app/modules/orders/router.py:157` `transition_order_status`. Dependency: `verify_csrf`, `require_staff_or_above`, `get_db`.
- Panggilan langsung: `OrderService.transition_status`.
  - `OrderService.transition_status` (backend/app/modules/orders/service.py:254) -> `OrderStateMachine.validate_transition`, `db.add`, `db.commit`, `db.refresh`, `AuditService.record`, `db.flush`

### 28. POST `/api/v1/orders/{order_id}/cancel`

- Ringkasan: Cancel Order
- Input: path `order_id`: string wajib; body application/json: `Body_cancel_order_api_v1_orders__order_id__cancel_post` wajib
- Response: 200: `StandardResponse_OrderDetailResponse_` (application/json)
- Handler: `backend/app/modules/orders/router.py:182` `cancel_order`. Dependency: `verify_csrf`, `require_owner_or_cashier`, `get_db`.
- Panggilan langsung: `OrderService.transition_status`.
  - `OrderService.transition_status` (backend/app/modules/orders/service.py:254) -> `OrderStateMachine.validate_transition`, `db.add`, `db.commit`, `db.refresh`, `AuditService.record`, `db.flush`

### 29. GET `/api/v1/orders/{order_id}/payments`

- Ringkasan: Get Order Payments
- Input: path `order_id`: string wajib
- Response: 200: `StandardResponse_OrderPaymentSummary_` (application/json)
- Handler: `backend/app/modules/payments/router.py:38` `get_order_payments`. Dependency: `get_db`, `require_owner_or_cashier`.
- Panggilan langsung: `PaymentService.get_order_payment_summary`.
  - `PaymentService.get_order_payment_summary` (backend/app/modules/payments/service.py:214) -> `db.query(Order).filter(Order.id == order_id, Order.business_id == business_id).first`, `db.query(Payment).options(joinedload(Payment.void_record).joinedload(PaymentVoid.voider), joinedload(Payment.verifier)).filter(Payment.order_id == order_id).order_by(Payment.payment_time.asc()).all`, `db.query(Order).filter`, `db.query(Payment).options(joinedload(Payment.void_record).joinedload(PaymentVoid.voider), joinedload(Payment.verifier)).filter(Payment.order_id == order_id).order_by`, `db.query`, `db.query(Payment).options(joinedload(Payment.void_record).joinedload(PaymentVoid.voider), joinedload(Payment.verifier)).filter`, `db.query(Payment).options`

### 30. POST `/api/v1/orders/{order_id}/payments`

- Ringkasan: Record Order Payment
- Input: path `order_id`: string wajib; header `Idempotency-Key`: string | null opsional; body application/json: `PaymentCreate` wajib
- Response: 200: `StandardResponse_PaymentRead_` (application/json)
- Handler: `backend/app/modules/payments/router.py:57` `record_order_payment`. Dependency: `verify_csrf`, `get_db`, `require_owner_or_cashier`.
- Panggilan langsung: `PaymentService.record_payment`.
  - `PaymentService.record_payment` (backend/app/modules/payments/service.py:57) -> `db.scalar`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).all`, `db.add`, `db.commit`, `db.refresh`, `IdempotencyService.acquire`, `IdempotencyService.complete`, `IdempotencyService.fail`, `db.query(Payment).options(joinedload(Payment.void_record)).filter`, `db.query(Payment).options`, `db.query`

### 31. GET `/api/v1/payments/{payment_id}`

- Ringkasan: Get Payment Detail
- Input: path `payment_id`: string wajib
- Response: 200: `StandardResponse_PaymentRead_` (application/json)
- Handler: `backend/app/modules/payments/router.py:77` `get_payment_detail`. Dependency: `get_db`, `require_owner_or_cashier`.
- Panggilan langsung: `PaymentService.get_payment_detail`.
  - `PaymentService.get_payment_detail` (backend/app/modules/payments/service.py:253) -> `db.query(Payment).join(Order, Payment.order_id == Order.id).filter(Payment.id == payment_id, Order.business_id == business_id).options(joinedload(Payment.void_record).joinedload(PaymentVoid.voider), joinedload(Payment.verifier)).first`, `db.query(Payment).join(Order, Payment.order_id == Order.id).filter(Payment.id == payment_id, Order.business_id == business_id).options`, `db.query(Payment).join(Order, Payment.order_id == Order.id).filter`, `db.query(Payment).join`, `db.query`

### 32. POST `/api/v1/payments/{payment_id}/void`

- Ringkasan: Void Payment
- Input: path `payment_id`: string wajib; body application/json: `PaymentVoidCreate` wajib
- Response: 200: `StandardResponse_PaymentRead_` (application/json)
- Handler: `backend/app/modules/payments/router.py:96` `void_payment`. Dependency: `verify_csrf`, `get_db`, `require_owner`.
- Panggilan langsung: `PaymentService.void_payment`.
  - `PaymentService.void_payment` (backend/app/modules/payments/service.py:152) -> `db.query(Payment).join(Order, Payment.order_id == Order.id).filter(Payment.id == payment_id, Order.business_id == business_id).options(joinedload(Payment.void_record), joinedload(Payment.order), joinedload(Payment.verifier)).first`, `db.query(Order).filter(Order.id == payment.order_id).with_for_update().first`, `db.add`, `AuditService.record`, `db.commit`, `db.refresh`, `db.query(Payment).join(Order, Payment.order_id == Order.id).filter(Payment.id == payment_id, Order.business_id == business_id).options`, `db.query(Order).filter(Order.id == payment.order_id).with_for_update`, `db.query(Payment).join(Order, Payment.order_id == Order.id).filter`, `db.query(Order).filter`, `db.query(Payment).join`, `db.query`

### 33. GET `/api/v1/expenses`

- Ringkasan: List Expenses
- Input: query `category`: string | null opsional; query `start_date`: string | null opsional; query `end_date`: string | null opsional; query `limit`: integer opsional; query `offset`: integer opsional
- Response: 200: `StandardResponse_list_ExpenseRead__` (application/json)
- Handler: `backend/app/modules/expenses/router.py:32` `list_expenses`. Dependency: `get_db`, `require_owner_or_cashier`.
- Panggilan langsung: `ExpenseService.list_expenses`.
  - `ExpenseService.list_expenses` (backend/app/modules/expenses/service.py:29) -> `db.query(Expense).options(joinedload(Expense.creator)).filter`, `db.query(Expense).options`, `db.query`

### 34. POST `/api/v1/expenses`

- Ringkasan: Create Expense
- Input: body application/json: `ExpenseCreate` wajib
- Response: 200: `StandardResponse_ExpenseRead_` (application/json)
- Handler: `backend/app/modules/expenses/router.py:59` `create_expense`. Dependency: `verify_csrf`, `get_db`, `require_owner_or_cashier`.
- Panggilan langsung: `ExpenseService.create_expense`.
  - `ExpenseService.create_expense` (backend/app/modules/expenses/service.py:60) -> `db.add`, `db.commit`, `db.refresh`

### 35. GET `/api/v1/expenses/{expense_id}`

- Ringkasan: Get Expense
- Input: path `expense_id`: string wajib
- Response: 200: `StandardResponse_ExpenseRead_` (application/json)
- Handler: `backend/app/modules/expenses/router.py:75` `get_expense`. Dependency: `get_db`, `require_owner_or_cashier`.
- Panggilan langsung: `ExpenseService.get_expense`.
  - `ExpenseService.get_expense` (backend/app/modules/expenses/service.py:82) -> `db.query(Expense).options(joinedload(Expense.creator)).filter(Expense.id == expense_id, Expense.business_id == business_id).first`, `db.query(Expense).options(joinedload(Expense.creator)).filter`, `db.query(Expense).options`, `db.query`

### 36. PUT `/api/v1/expenses/{expense_id}`

- Ringkasan: Update Expense
- Input: path `expense_id`: string wajib; body application/json: `ExpenseUpdate` wajib
- Response: 200: `StandardResponse_ExpenseRead_` (application/json)
- Handler: `backend/app/modules/expenses/router.py:94` `update_expense`. Dependency: `verify_csrf`, `get_db`, `require_owner`.
- Panggilan langsung: `ExpenseService.update_expense`.
  - `ExpenseService.update_expense` (backend/app/modules/expenses/service.py:99) -> `db.query(Expense).filter(Expense.id == expense_id, Expense.business_id == business_id).first`, `db.commit`, `db.refresh`, `db.query(Expense).filter`, `db.query`

### 37. DELETE `/api/v1/expenses/{expense_id}`

- Ringkasan: Delete Expense
- Input: path `expense_id`: string wajib
- Response: 200: `StandardResponse_dict_str__str__` (application/json)
- Handler: `backend/app/modules/expenses/router.py:115` `delete_expense`. Dependency: `verify_csrf`, `get_db`, `require_owner`.
- Panggilan langsung: `ExpenseService.delete_expense`.
  - `ExpenseService.delete_expense` (backend/app/modules/expenses/service.py:128) -> `db.query(Expense).filter(Expense.id == expense_id, Expense.business_id == business_id).first`, `db.delete`, `db.commit`, `db.query(Expense).filter`, `db.query`

### 38. GET `/api/v1/invoices/{order_id}`

- Ringkasan: Get Invoice
- Input: path `order_id`: string wajib
- Response: 200: `StandardResponse_InvoiceRead_` (application/json)
- Handler: `backend/app/modules/invoices/router.py:29` `get_invoice`. Dependency: `get_db`, `require_order_access`.
- Panggilan langsung: `InvoiceService.get_invoice_for_order`.
  - `InvoiceService.get_invoice_for_order` (backend/app/modules/invoices/service.py:23) -> `db.query(Order).options(joinedload(Order.business), joinedload(Order.customer), joinedload(Order.items)).filter(Order.id == order_id, Order.business_id == business_id).first`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).order_by(Payment.payment_time.asc()).all`, `TrackingService.get_or_create_order_token`, `db.query(Order).options(joinedload(Order.business), joinedload(Order.customer), joinedload(Order.items)).filter`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).order_by`, `db.query(Order).options`, `db.query(Payment).options(joinedload(Payment.void_record)).filter`, `db.query`, `db.query(Payment).options`

### 39. GET `/api/v1/invoices/{order_id}/thermal`

- Ringkasan: Get Thermal Invoice
- Input: path `order_id`: string wajib
- Response: 200: `-` (application/json)
- Handler: `backend/app/modules/invoices/router.py:44` `get_thermal_invoice`. Dependency: `get_db`, `require_order_access`.
- Panggilan langsung: `InvoiceService.get_invoice_for_order`.
  - `InvoiceService.get_invoice_for_order` (backend/app/modules/invoices/service.py:23) -> `db.query(Order).options(joinedload(Order.business), joinedload(Order.customer), joinedload(Order.items)).filter(Order.id == order_id, Order.business_id == business_id).first`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).order_by(Payment.payment_time.asc()).all`, `TrackingService.get_or_create_order_token`, `db.query(Order).options(joinedload(Order.business), joinedload(Order.customer), joinedload(Order.items)).filter`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).order_by`, `db.query(Order).options`, `db.query(Payment).options(joinedload(Payment.void_record)).filter`, `db.query`, `db.query(Payment).options`

### 40. GET `/api/v1/invoices/{order_id}/html`

- Ringkasan: Get Html Invoice
- Input: path `order_id`: string wajib
- Response: 200: `-` (application/json)
- Handler: `backend/app/modules/invoices/router.py:60` `get_html_invoice`. Dependency: `get_db`, `require_order_access`.
- Panggilan langsung: `InvoiceService.get_invoice_for_order`.
  - `InvoiceService.get_invoice_for_order` (backend/app/modules/invoices/service.py:23) -> `db.query(Order).options(joinedload(Order.business), joinedload(Order.customer), joinedload(Order.items)).filter(Order.id == order_id, Order.business_id == business_id).first`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).order_by(Payment.payment_time.asc()).all`, `TrackingService.get_or_create_order_token`, `db.query(Order).options(joinedload(Order.business), joinedload(Order.customer), joinedload(Order.items)).filter`, `db.query(Payment).options(joinedload(Payment.void_record)).filter(Payment.order_id == order_id).order_by`, `db.query(Order).options`, `db.query(Payment).options(joinedload(Payment.void_record)).filter`, `db.query`, `db.query(Payment).options`

### 41. GET `/api/v1/tracking/{token}`

- Ringkasan: Get public order tracking data (no login required)
- Input: path `token`: string wajib
- Response: 200: `StandardResponse_PublicTrackingRead_` (application/json)
- Handler: `backend/app/modules/tracking/router.py:28` `get_public_tracking`. Dependency: `get_db`.
- Panggilan langsung: `TrackingService.get_public_tracking_data`.
  - `TrackingService.get_public_tracking_data` (backend/app/modules/tracking/service.py:160) -> `TrackingService.resolve_tracking_token`, `db.query(Order).filter(Order.id == token_record.order_id).first`, `db.query(Payment).filter(Payment.order_id == order.id).all`, `db.query(Order).filter`, `db.query(Payment).filter`, `db.query`

### 42. POST `/api/v1/tracking/{token}/cancel`

- Ringkasan: Cancel order via tracking token (if eligible)
- Input: path `token`: string wajib; body application/json: `CancelTrackingOrderRequest` wajib
- Response: 200: `StandardResponse_PublicCancellationResponse_` (application/json)
- Handler: `backend/app/modules/tracking/router.py:52` `cancel_public_order`. Dependency: `get_db`.
- Panggilan langsung: `TrackingService.cancel_order_by_customer`.
  - `TrackingService.cancel_order_by_customer` (backend/app/modules/tracking/service.py:256) -> `TrackingService.resolve_tracking_token`

### 43. POST `/api/v1/pickup-delivery/requests/public`

- Ringkasan: Public pickup intake request (no login required)
- Input: query `business_id`: string | null opsional; body application/json: `PublicPickupRequestCreate` wajib
- Response: 201: `StandardResponse_PickupRequestRead_` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:105` `create_public_pickup_request`. Dependency: `get_db`.
- Panggilan langsung: `PickupDeliveryService.create_public_pickup_request`, `db.query(Business).filter(Business.is_active.is_(True)).first`, `db.query(Business).first`, `db.query(Business).filter`, `db.query`.
  - `PickupDeliveryService.create_public_pickup_request` (backend/app/modules/pickup_delivery/service.py:60) -> `db.query(Customer).filter(Customer.business_id == business_id, Customer.phone_e164 == phone_e164).first`, `db.add`, `db.flush`, `TrackingService.generate_token_pair`, `db.commit`, `db.refresh`, `db.query(Customer).filter`, `db.query`

### 44. GET `/api/v1/pickup-delivery/requests`

- Ringkasan: List pickup requests for outlet
- Input: query `status`: string | null opsional; query `date`: string | null opsional
- Response: 200: `StandardResponse_list_PickupRequestRead__` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:132` `list_pickup_requests`. Dependency: `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`.
- Panggilan langsung: `PickupDeliveryService.list_pickup_requests`.
  - `PickupDeliveryService.list_pickup_requests` (backend/app/modules/pickup_delivery/service.py:127) -> `db.query(PickupRequest).filter(PickupRequest.business_id == business_id).order_by`, `db.query(PickupRequest).filter`, `db.query`

### 45. GET `/api/v1/pickup-delivery/requests/{pickup_id}`

- Ringkasan: Get single pickup request details
- Input: path `pickup_id`: string wajib
- Response: 200: `StandardResponse_PickupRequestRead_` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:149` `get_pickup_request`. Dependency: `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`.
- Panggilan langsung: `PickupDeliveryService.get_pickup_request`.
  - `PickupDeliveryService.get_pickup_request` (backend/app/modules/pickup_delivery/service.py:146) -> `db.query(PickupRequest).filter(PickupRequest.id == pickup_id, PickupRequest.business_id == business_id).first`, `db.query(PickupRequest).filter`, `db.query`

### 46. POST `/api/v1/pickup-delivery/requests/{pickup_id}/confirm`

- Ringkasan: Confirm pickup request schedule & dispatch courier
- Input: path `pickup_id`: string wajib; body application/json: `PickupConfirmPayload` wajib
- Response: 200: `StandardResponse_PickupRequestRead_` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:166` `confirm_pickup_request`. Dependency: `verify_csrf`, `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`.
- Panggilan langsung: `PickupDeliveryService.confirm_pickup_request`.
  - `PickupDeliveryService.confirm_pickup_request` (backend/app/modules/pickup_delivery/service.py:165) -> `db.commit`, `db.refresh`, `db.query(User).filter(User.id == payload.courier_user_id, User.business_id == business_id, User.is_active.is_(True)).first`, `db.query(DeliveryTask).filter(DeliveryTask.pickup_request_id == pickup.id).first`, `db.add`, `db.flush`, `db.query(User).filter`, `db.query(DeliveryTask).filter`, `db.query`

### 47. POST `/api/v1/pickup-delivery/requests/{pickup_id}/reject`

- Ringkasan: Reject pickup request with mandatory reason
- Input: path `pickup_id`: string wajib; body application/json: `PickupRejectPayload` wajib
- Response: 200: `StandardResponse_PickupRequestRead_` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:184` `reject_pickup_request`. Dependency: `verify_csrf`, `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`.
- Panggilan langsung: `PickupDeliveryService.reject_pickup_request`.
  - `PickupDeliveryService.reject_pickup_request` (backend/app/modules/pickup_delivery/service.py:244) -> `db.query(DeliveryTask).filter(DeliveryTask.pickup_request_id == pickup.id).all`, `db.commit`, `db.refresh`, `db.query(DeliveryTask).filter`, `db.query`

### 48. POST `/api/v1/pickup-delivery/requests/{pickup_id}/convert-order`

- Ringkasan: Atomic conversion from pickup to laundry order (DEC-10)
- Input: path `pickup_id`: string wajib; body application/json: `PickupConvertToOrderPayload` wajib
- Response: 201: `StandardResponse_dict_str__Any__` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:203` `convert_pickup_to_order`. Dependency: `verify_csrf`, `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`.
- Panggilan langsung: `PickupDeliveryService.convert_pickup_to_order`.
  - `PickupDeliveryService.convert_pickup_to_order` (backend/app/modules/pickup_delivery/service.py:271) -> `db.query(Service).filter(Service.id == payload.service_id, Service.business_id == business_id).first`, `PricingEngine.calculate_order`, `OrderService.generate_order_number`, `db.add`, `db.flush`, `TrackingService.generate_token_pair`, `db.commit`, `db.refresh`, `db.query(Customer).filter(Customer.business_id == business_id, Customer.phone_e164 == pickup.phone_e164).first`, `db.query(Service).filter`, `db.query(Customer).filter`, `db.query`

### 49. GET `/api/v1/pickup-delivery/tasks`

- Ringkasan: List all delivery tasks for outlet
- Input: query `courier_id`: string | null opsional; query `status`: string | null opsional
- Response: 200: `StandardResponse_list_DeliveryTaskRead__` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:231` `list_delivery_tasks`. Dependency: `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF, UserRole.COURIER)`.
- Panggilan langsung: `PickupDeliveryService.list_delivery_tasks`.
  - `PickupDeliveryService.list_delivery_tasks` (backend/app/modules/pickup_delivery/service.py:460) -> `db.query(DeliveryTask).options(joinedload(DeliveryTask.courier), joinedload(DeliveryTask.order), joinedload(DeliveryTask.status_history)).filter(DeliveryTask.business_id == business_id).order_by`, `db.query(DeliveryTask).options(joinedload(DeliveryTask.courier), joinedload(DeliveryTask.order), joinedload(DeliveryTask.status_history)).filter`, `db.query(DeliveryTask).options`, `db.query`

### 50. POST `/api/v1/pickup-delivery/tasks`

- Ringkasan: Create and dispatch a delivery task
- Input: body application/json: `DeliveryTaskCreate` wajib
- Response: 201: `StandardResponse_DeliveryTaskRead_` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:252` `create_delivery_task`. Dependency: `verify_csrf`, `get_db`, `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`.
- Panggilan langsung: `PickupDeliveryService.create_delivery_task`.
  - `PickupDeliveryService.create_delivery_task` (backend/app/modules/pickup_delivery/service.py:403) -> `db.add`, `db.flush`, `db.commit`, `db.refresh`

### 51. GET `/api/v1/pickup-delivery/tasks/my-tasks`

- Ringkasan: Courier self-service task list
- Input: tidak ada
- Response: 200: `StandardResponse_list_DeliveryTaskRead__` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:268` `get_courier_my_tasks`. Dependency: `get_db`, `get_current_user`.
- Panggilan langsung: `PickupDeliveryService.list_delivery_tasks`.
  - `PickupDeliveryService.list_delivery_tasks` (backend/app/modules/pickup_delivery/service.py:460) -> `db.query(DeliveryTask).options(joinedload(DeliveryTask.courier), joinedload(DeliveryTask.order), joinedload(DeliveryTask.status_history)).filter(DeliveryTask.business_id == business_id).order_by`, `db.query(DeliveryTask).options(joinedload(DeliveryTask.courier), joinedload(DeliveryTask.order), joinedload(DeliveryTask.status_history)).filter`, `db.query(DeliveryTask).options`, `db.query`

### 52. POST `/api/v1/pickup-delivery/tasks/{task_id}/status`

- Ringkasan: Update courier task status (EN_ROUTE, ARRIVED, COMPLETED, FAILED)
- Input: path `task_id`: string wajib; body application/json: `DeliveryTaskStatusUpdate` wajib
- Response: 200: `StandardResponse_DeliveryTaskRead_` (application/json)
- Handler: `backend/app/modules/pickup_delivery/router.py:284` `update_task_status`. Dependency: `verify_csrf`, `get_db`, `get_current_user`.
- Panggilan langsung: `PickupDeliveryService.update_delivery_task_status`.
  - `PickupDeliveryService.update_delivery_task_status` (backend/app/modules/pickup_delivery/service.py:508) -> `db.add`, `db.commit`, `db.refresh`, `db.query(PickupRequest).filter(PickupRequest.id == task.pickup_request_id).first`, `db.query(Order).filter(Order.id == task.order_id).first`, `db.query(OrderHandoff).filter(OrderHandoff.order_id == order.id).first`, `db.query(PickupRequest).filter`, `db.query(Order).filter`, `db.query(OrderHandoff).filter`, `db.query`

### 53. GET `/api/v1/reports/dashboard`

- Ringkasan: Get Dashboard Summary
- Input: query `start_date`: string | null opsional; query `end_date`: string | null opsional
- Response: 200: `StandardResponse_DashboardSummaryRead_` (application/json)
- Handler: `backend/app/modules/reports/router.py:29` `get_dashboard_summary`. Dependency: `require_roles(UserRole.OWNER, UserRole.CASHIER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_dashboard_summary`.
  - `ReportsService.get_dashboard_summary` (backend/app/modules/reports/service.py:23) -> `db.query(func.count(Order.id)).filter(Order.business_id == business_id, Order.created_at >= today_start_dt, Order.created_at <= today_end_dt, Order.operational_status != 'CANCELLED').scalar`, `db.query(func.count(Order.id)).filter(Order.business_id == business_id, Order.operational_status.in_(['RECEIVED', 'QUEUED', 'WASHING', 'DRYING', 'IRONING', 'PACKING'])).scalar`, `db.query(func.count(Order.id)).filter(Order.business_id == business_id, Order.operational_status == 'READY').scalar`, `db.query(func.count(Order.id)).filter(Order.business_id == business_id, Order.operational_status == 'COMPLETED', Order.updated_at >= today_start_dt, Order.updated_at <= today_end_dt).scalar`, `db.query(func.count(Order.id)).filter(Order.business_id == business_id, Order.operational_status.notin_(['COMPLETED', 'CANCELLED']), Order.estimated_completion_at < now).scalar`, `db.query(Order).filter(Order.business_id == business_id, Order.operational_status != 'CANCELLED').all`, `db.query(func.coalesce(func.sum(Order.total_amount), 0)).filter(Order.business_id == business_id, Order.created_at >= start_dt, Order.created_at <= end_dt, Order.operational_status != 'CANCELLED').scalar`, `db.query(func.coalesce(func.sum(Payment.amount), 0)).join(Order, Payment.order_id == Order.id).outerjoin(PaymentVoid, Payment.id == PaymentVoid.payment_id).filter(Order.business_id == business_id, Payment.created_at >= start_dt, Payment.created_at <= end_dt, PaymentVoid.id.is_(None)).scalar`, `db.query(func.coalesce(func.sum(Expense.amount), 0)).filter(Expense.business_id == business_id, Expense.expense_date >= start, Expense.expense_date <= end).scalar`, `db.query(func.count(Order.id)).filter`, `db.query(Order).filter`, `db.query(func.coalesce(func.sum(Order.total_amount), 0)).filter`, `db.query(func.coalesce(func.sum(Payment.amount), 0)).join(Order, Payment.order_id == Order.id).outerjoin(PaymentVoid, Payment.id == PaymentVoid.payment_id).filter`, `db.query(func.coalesce(func.sum(Expense.amount), 0)).filter`, `db.query`, `db.query(func.coalesce(func.sum(Payment.amount), 0)).join(Order, Payment.order_id == Order.id).outerjoin`, `db.query(func.coalesce(func.sum(Payment.amount), 0)).join`

### 54. GET `/api/v1/reports/overdue`

- Ringkasan: Get Overdue Orders
- Input: tidak ada
- Response: 200: `StandardResponse_list_OverdueOrderRead__` (application/json)
- Handler: `backend/app/modules/reports/router.py:48` `get_overdue_orders`. Dependency: `require_roles(UserRole.OWNER, UserRole.CASHIER, UserRole.STAFF)`, `get_db`.
- Panggilan langsung: `ReportsService.get_overdue_orders`.
  - `ReportsService.get_overdue_orders` (backend/app/modules/reports/service.py:181) -> `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments)).filter(Order.business_id == business_id, Order.operational_status.notin_(['COMPLETED', 'CANCELLED']), Order.estimated_completion_at < now).order_by(Order.estimated_completion_at.asc()).all`, `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments)).filter(Order.business_id == business_id, Order.operational_status.notin_(['COMPLETED', 'CANCELLED']), Order.estimated_completion_at < now).order_by`, `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments)).filter`, `db.query(Order).options`, `db.query`

### 55. GET `/api/v1/reports/orders`

- Ringkasan: Get Orders Report
- Input: query `start_date`: string | null opsional; query `end_date`: string | null opsional; query `operational_status`: string | null opsional; query `payment_status`: string | null opsional
- Response: 200: `StandardResponse_OrdersReportSummaryRead_` (application/json)
- Handler: `backend/app/modules/reports/router.py:62` `get_orders_report`. Dependency: `require_roles(UserRole.OWNER, UserRole.CASHIER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_orders_report`.
  - `ReportsService.get_orders_report` (backend/app/modules/reports/service.py:219) -> `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments), joinedload(Order.items)).filter`, `db.query(Order).options`, `db.query`

### 56. GET `/api/v1/reports/finances`

- Ringkasan: Get Financial Report
- Input: query `start_date`: string | null opsional; query `end_date`: string | null opsional
- Response: 200: `StandardResponse_FinancialReportSummaryRead_` (application/json)
- Handler: `backend/app/modules/reports/router.py:84` `get_financial_report`. Dependency: `require_roles(UserRole.OWNER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_financial_report`.
  - `ReportsService.get_financial_report` (backend/app/modules/reports/service.py:303) -> `db.query(Payment).join(Order, Payment.order_id == Order.id).outerjoin(PaymentVoid, Payment.id == PaymentVoid.payment_id).filter(Order.business_id == business_id, Payment.created_at >= start_dt, Payment.created_at <= end_dt, PaymentVoid.id.is_(None)).all`, `db.query(Expense).filter(Expense.business_id == business_id, Expense.expense_date >= start, Expense.expense_date <= end).all`, `db.query(Order).filter(Order.business_id == business_id, Order.operational_status != 'CANCELLED').all`, `db.query(Payment).join(Order, Payment.order_id == Order.id).outerjoin(PaymentVoid, Payment.id == PaymentVoid.payment_id).filter`, `db.query(Expense).filter`, `db.query(Order).filter`, `db.query(Payment).join(Order, Payment.order_id == Order.id).outerjoin`, `db.query`, `db.query(Payment).join`

### 57. GET `/api/v1/reports/outstanding`

- Ringkasan: Get Outstanding Report
- Input: tidak ada
- Response: 200: `StandardResponse_list_OutstandingBalanceItemRead__` (application/json)
- Handler: `backend/app/modules/reports/router.py:103` `get_outstanding_report`. Dependency: `require_roles(UserRole.OWNER, UserRole.CASHIER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_outstanding_report`.
  - `ReportsService.get_outstanding_report` (backend/app/modules/reports/service.py:382) -> `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments)).filter(Order.business_id == business_id, Order.operational_status != 'CANCELLED').order_by(Order.created_at.desc()).all`, `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments)).filter(Order.business_id == business_id, Order.operational_status != 'CANCELLED').order_by`, `db.query(Order).options(joinedload(Order.customer), joinedload(Order.payments)).filter`, `db.query(Order).options`, `db.query`

### 58. GET `/api/v1/reports/export/orders.csv`

- Ringkasan: Export Orders Csv
- Input: query `start_date`: string | null opsional; query `end_date`: string | null opsional
- Response: 200: `-` (application/json)
- Handler: `backend/app/modules/reports/router.py:116` `export_orders_csv`. Dependency: `require_roles(UserRole.OWNER, UserRole.CASHIER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_orders_export_data`.
  - `ReportsService.get_orders_export_data` (backend/app/modules/reports/service.py:420) -> `ReportsService.get_orders_report`

### 59. GET `/api/v1/reports/export/payments.csv`

- Ringkasan: Export Payments Csv
- Input: query `start_date`: string | null opsional; query `end_date`: string | null opsional
- Response: 200: `-` (application/json)
- Handler: `backend/app/modules/reports/router.py:143` `export_payments_csv`. Dependency: `require_roles(UserRole.OWNER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_payments_export_data`.
  - `ReportsService.get_payments_export_data` (backend/app/modules/reports/service.py:446) -> `db.query(Payment).join(Order, Payment.order_id == Order.id).options(joinedload(Payment.order), joinedload(Payment.void_record)).filter`, `db.query(Payment).join(Order, Payment.order_id == Order.id).options`, `db.query(Payment).join`, `db.query`

### 60. GET `/api/v1/reports/export/expenses.csv`

- Ringkasan: Export Expenses Csv
- Input: query `start_date`: string | null opsional; query `end_date`: string | null opsional
- Response: 200: `-` (application/json)
- Handler: `backend/app/modules/reports/router.py:168` `export_expenses_csv`. Dependency: `require_roles(UserRole.OWNER)`, `get_db`.
- Panggilan langsung: `ReportsService.get_expenses_export_data`.
  - `ReportsService.get_expenses_export_data` (backend/app/modules/reports/service.py:480) -> `db.query(Expense).options(joinedload(Expense.creator)).filter`, `db.query(Expense).options`, `db.query`

### 61. GET `/`

- Ringkasan: Root API Info
- Input: tidak ada
- Response: 200: `object` (application/json)
- Handler: `backend/app/main.py:49` `root_info`. Dependency: tidak dideklarasikan pada handler.
- Panggilan langsung: tidak ada service/repository/db langsung dalam handler.

Jumlah operasi OpenAPI: **61**.

## Indeks schema OpenAPI

Nama, properti, nilai wajib dan enum berikut dibangkitkan dari `app.openapi()`; validasi lanjutan dan relasi schema tetap harus dibaca pada file `schemas.py` masing-masing.

### `Body_cancel_order_api_v1_orders__order_id__cancel_post`

- `cancellation_reason`: string; wajib
- `expected_version`: integer; wajib

### `BusinessContact`

- `name`: string; wajib
- `phone`: string; wajib
- `address`: string; wajib
- `whatsapp_url`: string; wajib

### `BusinessRead`

- `id`: string; wajib
- `name`: string; wajib
- `phone_e164`: string; wajib
- `address`: string; wajib
- `logo_path`: string | null; opsional
- `timezone`: string; wajib
- `is_active`: boolean; wajib
- `created_at`: string; wajib
- `updated_at`: string; wajib

### `BusinessSettingsRead`

- `id`: string; wajib
- `business_id`: string; wajib
- `pickup_enabled`: boolean; wajib
- `delivery_enabled`: boolean; wajib
- `default_delivery_fee`: integer; wajib
- `default_completion_hours`: integer; wajib
- `weight_precision`: integer; wajib
- `weight_rounding_mode`: string; wajib
- `operating_hours`: object | null; opsional
- `updated_by`: string | null; opsional
- `updated_at`: string; wajib

### `BusinessSettingsUpdate`

- `pickup_enabled`: boolean | null; opsional
- `delivery_enabled`: boolean | null; opsional
- `default_delivery_fee`: integer | null; opsional
- `default_completion_hours`: integer | null; opsional
- `weight_precision`: integer | null; opsional
- `weight_rounding_mode`: string | null; opsional
- `operating_hours`: object | null; opsional

### `BusinessUpdate`

- `name`: string | null; opsional
- `phone_e164`: string | null; opsional
- `address`: string | null; opsional
- `logo_path`: string | null; opsional
- `timezone`: string | null; opsional

### `CancelTrackingOrderRequest`

- `reason`: string | null; opsional

### `ChangePasswordRequest`

- `old_password`: string; wajib
- `new_password`: string; wajib

### `CsrfResponse`

- `csrf_token`: string; wajib

### `CustomerCreate`

- `full_name`: string; wajib
- `phone_e164`: string; wajib
- `address`: string | null; opsional
- `notes`: string | null; opsional

### `CustomerResponse`

- `full_name`: string; wajib
- `phone_e164`: string; wajib
- `address`: string | null; opsional
- `notes`: string | null; opsional
- `id`: string; wajib
- `business_id`: string; wajib
- `is_active`: boolean; wajib
- `created_at`: string; wajib
- `updated_at`: string; wajib
- `total_orders`: integer; opsional; default `0`

### `CustomerUpdate`

- `full_name`: string | null; opsional
- `phone_e164`: string | null; opsional
- `address`: string | null; opsional
- `notes`: string | null; opsional
- `is_active`: boolean | null; opsional

### `DashboardSummaryRead`

- `orders_count_today`: integer; opsional; default `0`
- `active_orders_count`: integer; opsional; default `0`
- `ready_orders_count`: integer; opsional; default `0`
- `completed_orders_today`: integer; opsional; default `0`
- `overdue_orders_count`: integer; opsional; default `0`
- `order_value_period`: integer | null; opsional
- `cash_received_period`: integer | null; opsional
- `expenses_period`: integer | null; opsional
- `simple_cash_difference`: integer | null; opsional
- `outstanding_receivables`: integer | null; opsional
- `start_date`: string; wajib
- `end_date`: string; wajib

### `DeliveryStatusHistoryRead`

- `id`: string; wajib
- `from_status`: string | null; wajib
- `to_status`: string; wajib
- `changed_by_name`: string | null; opsional
- `reason`: string | null; opsional
- `created_at`: string; wajib

### `DeliveryTaskCreate`

- `task_type`: string; wajib
- `pickup_request_id`: string | null; opsional
- `order_id`: string | null; opsional
- `courier_user_id`: string | null; opsional
- `scheduled_start_at`: string | null; opsional
- `scheduled_end_at`: string | null; opsional
- `recipient_name`: string | null; opsional
- `destination_address`: string; wajib
- `destination_phone`: string | null; opsional

### `DeliveryTaskRead`

- `id`: string; wajib
- `business_id`: string; wajib
- `task_type`: string; wajib
- `pickup_request_id`: string | null; opsional
- `order_id`: string | null; opsional
- `order_number`: string | null; opsional
- `courier_user_id`: string | null; opsional
- `courier_name`: string | null; opsional
- `scheduled_start_at`: string | null; opsional
- `scheduled_end_at`: string | null; opsional
- `status`: string; wajib
- `recipient_name`: string | null; opsional
- `destination_address`: string; wajib
- `destination_phone`: string | null; opsional
- `proof_photo_path`: string | null; opsional
- `completed_at`: string | null; opsional
- `failure_reason`: string | null; opsional
- `created_at`: string; wajib
- `updated_at`: string; wajib
- `history`: list[DeliveryStatusHistoryRead]; opsional

### `DeliveryTaskStatusUpdate`

- `to_status`: string; wajib
- `failure_reason`: string | null; opsional
- `proof_photo_path`: string | null; opsional
- `received_by_name`: string | null; opsional
- `notes`: string | null; opsional

### `ExpenseCategory`

Nilai: `DETERGENT`, `FRAGRANCE`, `PACKAGING`, `ELECTRICITY`, `WATER`, `TRANSPORT`, `EQUIPMENT_MAINTENANCE`, `OTHER`


### `ExpenseCreate`

- `category`: ExpenseCategory; wajib
- `amount`: integer; wajib
- `expense_date`: string; wajib
- `description`: string | null; opsional

### `ExpenseRead`

- `id`: string; wajib
- `business_id`: string; wajib
- `category`: string; wajib
- `amount`: integer; wajib
- `expense_date`: string; wajib
- `description`: string | null; opsional
- `created_by`: string; wajib
- `created_by_name`: string | null; opsional
- `created_at`: string; wajib
- `updated_at`: string; wajib

### `ExpenseUpdate`

- `category`: ExpenseCategory | null; opsional
- `amount`: integer | null; opsional
- `expense_date`: string | null; opsional
- `description`: string | null; opsional

### `FinancialReportSummaryRead`

- `start_date`: string; wajib
- `end_date`: string; wajib
- `total_cash_received`: integer; wajib
- `cash_by_method`: object; opsional
- `total_expenses`: integer; wajib
- `expenses_by_category`: object; opsional
- `simple_cash_difference`: integer; wajib
- `outstanding_receivables`: integer; wajib

### `FinancialSummary`

- `total_amount`: integer; wajib
- `paid_amount`: integer; wajib
- `remaining_amount`: integer; wajib
- `payment_status`: string; wajib

### `HTTPValidationError`

- `detail`: list[ValidationError]; opsional

### `IntakeMethod`

Nilai: `DROP_OFF`, `COURIER_PICKUP`


### `InvoiceItemRead`

- `service_name`: string; wajib
- `quantity`: string; wajib
- `unit`: string; wajib
- `unit_price`: integer; wajib
- `line_total`: integer; wajib

### `InvoicePaymentItem`

- `payment_time`: string; wajib
- `method`: string; wajib
- `amount`: integer; wajib

### `InvoiceRead`

- `order_id`: string; wajib
- `order_number`: string; wajib
- `created_at`: string; wajib
- `estimated_completion_at`: string; wajib
- `operational_status`: string; wajib
- `business_name`: string; wajib
- `business_phone`: string; wajib
- `business_address`: string; wajib
- `customer_name`: string; wajib
- `customer_phone`: string; wajib
- `intake_method`: string; wajib
- `return_method`: string; wajib
- `items`: list[InvoiceItemRead]; wajib
- `subtotal_amount`: integer; wajib
- `extra_charge_amount`: integer; wajib
- `delivery_fee_amount`: integer; wajib
- `total_amount`: integer; wajib
- `total_paid`: integer; wajib
- `remaining_amount`: integer; wajib
- `payment_status`: string; wajib
- `payments`: list[InvoicePaymentItem]; wajib
- `customer_notes`: string | null; opsional
- `tracking_url`: string; wajib
- `whatsapp_share_url`: string; wajib
- `whatsapp_share_text`: string; wajib

### `LoginRequest`

- `username`: string; wajib
- `password`: string; wajib

### `LoginResponse`

- `user`: UserSummary; wajib
- `csrf_token`: string; wajib

### `MessageResponse`

- `message`: string; wajib

### `OperationalStatus`

Nilai: `RECEIVED`, `QUEUED`, `WASHING`, `DRYING`, `IRONING`, `QC_PACKING`, `READY`, `COMPLETED`, `CANCELLED`


### `OrderCreate`

- `customer_id`: string | null; opsional
- `new_customer_name`: string | null; opsional
- `new_customer_phone`: string | null; opsional
- `new_customer_address`: string | null; opsional
- `items`: list[OrderItemCreate]; wajib
- `intake_method`: IntakeMethod; opsional; default `DROP_OFF`
- `return_method`: ReturnMethod; opsional; default `SELF_PICKUP`
- `extra_charge_amount`: integer; opsional; default `0`
- `delivery_fee_amount`: integer; opsional; default `0`
- `estimated_completion_at`: string | null; opsional
- `customer_notes`: string | null; opsional
- `internal_notes`: string | null; opsional

### `OrderDetailResponse`

- `id`: string; wajib
- `business_id`: string; wajib
- `order_number`: string; wajib
- `customer_id`: string; wajib
- `customer_name`: string; wajib
- `customer_phone`: string; wajib
- `operational_status`: string; wajib
- `intake_method`: string; wajib
- `return_method`: string; wajib
- `total_amount`: integer; wajib
- `subtotal_amount`: integer; wajib
- `extra_charge_amount`: integer; wajib
- `delivery_fee_amount`: integer; wajib
- `estimated_completion_at`: string; wajib
- `version`: integer; wajib
- `created_at`: string; wajib
- `updated_at`: string; wajib
- `completed_at`: string | null; wajib
- `cancelled_at`: string | null; wajib
- `customer`: CustomerResponse; wajib
- `items`: list[OrderItemResponse]; wajib
- `status_history`: list[OrderStatusHistoryResponse]; wajib
- `handoff`: OrderHandoffResponse | null; wajib
- `customer_notes`: string | null; wajib
- `internal_notes`: string | null; wajib
- `cancellation_reason`: string | null; wajib

### `OrderHandoffResponse`

- `id`: string; wajib
- `handoff_method`: string; wajib
- `received_by_name`: string | null; wajib
- `confirmed_by_user_id`: string; wajib
- `confirmed_at`: string; wajib
- `notes`: string | null; wajib

### `OrderItemCreate`

- `service_id`: string; wajib
- `quantity`: number | string; wajib

### `OrderItemResponse`

- `id`: string; wajib
- `service_id`: string; wajib
- `service_name_snapshot`: string; wajib
- `pricing_type_snapshot`: string; wajib
- `unit_snapshot`: string; wajib
- `quantity`: string; wajib
- `unit_price_snapshot`: integer; wajib
- `line_total_amount`: integer; wajib
- `requires_ironing_snapshot`: boolean; wajib
- `created_at`: string; wajib

### `OrderListItemResponse`

- `id`: string; wajib
- `business_id`: string; wajib
- `order_number`: string; wajib
- `customer_id`: string; wajib
- `customer_name`: string; wajib
- `customer_phone`: string; wajib
- `operational_status`: string; wajib
- `intake_method`: string; wajib
- `return_method`: string; wajib
- `total_amount`: integer; wajib
- `subtotal_amount`: integer; wajib
- `extra_charge_amount`: integer; wajib
- `delivery_fee_amount`: integer; wajib
- `estimated_completion_at`: string; wajib
- `version`: integer; wajib
- `created_at`: string; wajib
- `updated_at`: string; wajib
- `completed_at`: string | null; wajib
- `cancelled_at`: string | null; wajib

### `OrderPaymentSummary`

- `order_id`: string; wajib
- `order_number`: string; wajib
- `total_amount`: integer; wajib
- `total_paid`: integer; wajib
- `remaining_amount`: integer; wajib
- `payment_status`: PaymentStatus; wajib
- `payments`: list[PaymentRead]; wajib

### `OrderStatusHistoryResponse`

- `id`: string; wajib
- `from_status`: string | null; wajib
- `to_status`: string; wajib
- `changed_by`: string; wajib
- `reason`: string | null; wajib
- `created_at`: string; wajib

### `OrderStatusTransitionRequest`

- `to_status`: OperationalStatus; wajib
- `reason`: string | null; opsional
- `cancellation_reason`: string | null; opsional
- `expected_version`: integer; wajib
- `received_by_name`: string | null; opsional

### `OrdersReportItemRead`

- `order_id`: string; wajib
- `order_number`: string; wajib
- `created_at`: string; wajib
- `customer_name`: string; wajib
- `customer_phone`: string; wajib
- `operational_status`: string; wajib
- `payment_status`: string; wajib
- `total_amount`: integer; wajib
- `paid_amount`: integer; wajib
- `remaining_amount`: integer; wajib
- `items_summary`: string; wajib

### `OrdersReportSummaryRead`

- `total_orders`: integer; wajib
- `total_amount`: integer; wajib
- `total_paid`: integer; wajib
- `total_outstanding`: integer; wajib
- `items`: list[OrdersReportItemRead]; opsional

### `OutstandingBalanceItemRead`

- `order_id`: string; wajib
- `order_number`: string; wajib
- `created_at`: string; wajib
- `customer_name`: string; wajib
- `customer_phone`: string; wajib
- `total_amount`: integer; wajib
- `paid_amount`: integer; wajib
- `remaining_amount`: integer; wajib
- `payment_status`: string; wajib
- `operational_status`: string; wajib

### `OverdueOrderRead`

- `order_id`: string; wajib
- `order_number`: string; wajib
- `customer_name`: string; wajib
- `customer_phone`: string; wajib
- `operational_status`: string; wajib
- `estimated_completion_at`: string; wajib
- `hours_overdue`: number; wajib
- `total_amount`: integer; wajib
- `remaining_amount`: integer; wajib

### `PaymentCreate`

- `amount`: integer; wajib
- `method`: PaymentMethod; wajib
- `reference_note`: string | null; opsional

### `PaymentMethod`

Nilai: `CASH`, `BANK_TRANSFER`, `QRIS_MANUAL`


### `PaymentRead`

- `id`: string; wajib
- `order_id`: string; wajib
- `amount`: integer; wajib
- `method`: string; wajib
- `verification_status`: string; wajib
- `payment_time`: string; wajib
- `verified_by`: string; wajib
- `verified_by_name`: string | null; opsional
- `verified_at`: string; wajib
- `reference_note`: string | null; opsional
- `created_at`: string; wajib
- `is_voided`: boolean; opsional; default `False`
- `void_reason`: string | null; opsional
- `voided_at`: string | null; opsional
- `voided_by_name`: string | null; opsional

### `PaymentStatus`

Nilai: `UNPAID`, `PARTIALLY_PAID`, `PAID`


### `PaymentVoidCreate`

- `reason`: string; wajib

### `PickupConfirmPayload`

- `confirmed_start_at`: string; wajib
- `confirmed_end_at`: string; wajib
- `courier_user_id`: string | null; opsional
- `notes`: string | null; opsional

### `PickupConvertToOrderPayload`

- `service_id`: string; wajib
- `quantity`: number | string; wajib
- `extra_charge_amount`: integer; opsional; default `0`
- `delivery_fee_amount`: integer; opsional; default `0`
- `return_method`: string; opsional; default `SELF_PICKUP`
- `customer_notes`: string | null; opsional
- `internal_notes`: string | null; opsional

### `PickupRejectPayload`

- `rejection_reason`: string; wajib

### `PickupRequestRead`

- `id`: string; wajib
- `business_id`: string; wajib
- `customer_id`: string | null; opsional
- `request_number`: string; wajib
- `requester_name`: string; wajib
- `phone_e164`: string; wajib
- `pickup_address`: string; wajib
- `requested_date`: string; wajib
- `requested_time_start`: string; wajib
- `requested_time_end`: string; wajib
- `confirmed_start_at`: string | null; opsional
- `confirmed_end_at`: string | null; opsional
- `status`: string; wajib
- `notes`: string | null; opsional
- `rejection_reason`: string | null; opsional
- `created_at`: string; wajib
- `updated_at`: string; wajib
- `tracking_token`: string | null; opsional
- `tracking_url`: string | null; opsional

### `PricingType`

Nilai: `PER_KG`, `PER_ITEM`


### `PublicCancellationResponse`

- `success`: boolean; opsional; default `True`
- `order_number`: string; wajib
- `new_status`: string; opsional; default `CANCELLED`
- `message`: string; wajib
- `cancelled_at`: string; wajib

### `PublicPickupRequestCreate`

- `requester_name`: string; wajib
- `phone_e164`: string; wajib
- `pickup_address`: string; wajib
- `requested_date`: string; wajib
- `requested_time_start`: string; wajib
- `requested_time_end`: string; wajib
- `notes`: string | null; opsional

### `PublicTrackingRead`

- `tracking_type`: string; wajib
- `order_number`: string | null; opsional
- `current_status`: string; wajib
- `status_label`: string; wajib
- `can_cancel`: boolean; wajib
- `created_at`: string; wajib
- `estimated_completion_at`: string | null; opsional
- `customer_name_masked`: string; wajib
- `customer_phone_masked`: string; wajib
- `service_summary`: list[ServiceItemSummary]; opsional
- `financial_summary`: FinancialSummary; wajib
- `timeline`: list[TimelineEvent]; opsional
- `business_contact`: BusinessContact; wajib
- `intake_method`: string | null; opsional
- `return_method`: string | null; opsional

### `ReturnMethod`

Nilai: `SELF_PICKUP`, `HOME_DELIVERY`


### `ServiceCreate`

- `name`: string; wajib
- `pricing_type`: PricingType; wajib
- `unit`: ServiceUnit; wajib
- `unit_price`: integer; wajib
- `estimated_hours`: integer | null; opsional
- `requires_ironing`: boolean; opsional; default `False`

### `ServiceItemSummary`

- `service_name`: string; wajib
- `quantity`: string; wajib
- `unit`: string; wajib
- `unit_price`: integer; wajib
- `line_total`: integer; wajib

### `ServiceResponse`

- `name`: string; wajib
- `pricing_type`: PricingType; wajib
- `unit`: ServiceUnit; wajib
- `unit_price`: integer; wajib
- `estimated_hours`: integer | null; opsional
- `requires_ironing`: boolean; opsional; default `False`
- `id`: string; wajib
- `business_id`: string; wajib
- `is_active`: boolean; wajib
- `version`: integer; wajib
- `created_at`: string; wajib
- `updated_at`: string; wajib

### `ServiceUnit`

Nilai: `KG`, `PCS`


### `ServiceUpdate`

- `name`: string | null; opsional
- `pricing_type`: PricingType | null; opsional
- `unit`: ServiceUnit | null; opsional
- `unit_price`: integer | null; opsional
- `estimated_hours`: integer | null; opsional
- `requires_ironing`: boolean | null; opsional
- `is_active`: boolean | null; opsional

### `StandardResponse_BusinessRead_`

- `data`: BusinessRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_BusinessSettingsRead_`

- `data`: BusinessSettingsRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_CsrfResponse_`

- `data`: CsrfResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_CustomerResponse_`

- `data`: CustomerResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_DashboardSummaryRead_`

- `data`: DashboardSummaryRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_DeliveryTaskRead_`

- `data`: DeliveryTaskRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_ExpenseRead_`

- `data`: ExpenseRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_FinancialReportSummaryRead_`

- `data`: FinancialReportSummaryRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_InvoiceRead_`

- `data`: InvoiceRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_LoginResponse_`

- `data`: LoginResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_MessageResponse_`

- `data`: MessageResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_OrderDetailResponse_`

- `data`: OrderDetailResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_OrderPaymentSummary_`

- `data`: OrderPaymentSummary; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_OrdersReportSummaryRead_`

- `data`: OrdersReportSummaryRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_PaymentRead_`

- `data`: PaymentRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_PickupRequestRead_`

- `data`: PickupRequestRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_PublicCancellationResponse_`

- `data`: PublicCancellationResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_PublicTrackingRead_`

- `data`: PublicTrackingRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_ServiceResponse_`

- `data`: ServiceResponse; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_UserRead_`

- `data`: UserRead; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_UserSummary_`

- `data`: UserSummary; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_dict_str__Any__`

- `data`: object; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_dict_str__str__`

- `data`: object; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_CustomerResponse__`

- `data`: list[CustomerResponse]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_DeliveryTaskRead__`

- `data`: list[DeliveryTaskRead]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_ExpenseRead__`

- `data`: list[ExpenseRead]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_OrderListItemResponse__`

- `data`: list[OrderListItemResponse]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_OutstandingBalanceItemRead__`

- `data`: list[OutstandingBalanceItemRead]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_OverdueOrderRead__`

- `data`: list[OverdueOrderRead]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_PickupRequestRead__`

- `data`: list[PickupRequestRead]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_ServiceResponse__`

- `data`: list[ServiceResponse]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `StandardResponse_list_UserRead__`

- `data`: list[UserRead]; wajib
- `meta`: object | null; opsional
- `request_id`: string; opsional; default ``

### `TimelineEvent`

- `status`: string; wajib
- `status_label`: string; wajib
- `timestamp`: string; wajib
- `note`: string | null; opsional

### `UserCreate`

- `username`: string; wajib
- `full_name`: string; wajib
- `password`: string; wajib
- `role`: UserRole; wajib
- `phone_e164`: string | null; opsional

### `UserRead`

- `id`: string; wajib
- `business_id`: string; wajib
- `username`: string; wajib
- `full_name`: string; wajib
- `role`: string; wajib
- `phone_e164`: string | null; opsional
- `is_active`: boolean; wajib
- `created_at`: string; wajib
- `last_login_at`: string | null; opsional

### `UserRole`

Nilai: `OWNER`, `CASHIER`, `STAFF`, `COURIER`


### `UserSummary`

- `id`: string; wajib
- `username`: string; wajib
- `full_name`: string; wajib
- `role`: string; wajib
- `business_id`: string; wajib
- `phone_e164`: string | null; opsional
- `is_active`: boolean; opsional; default `True`

### `UserUpdate`

- `full_name`: string | null; opsional
- `role`: UserRole | null; opsional
- `phone_e164`: string | null; opsional
- `is_active`: boolean | null; opsional

### `ValidationError`

- `loc`: list[string | integer]; wajib
- `msg`: string; wajib
- `type`: string; wajib
- `input`: Input; opsional
- `ctx`: object; opsional

