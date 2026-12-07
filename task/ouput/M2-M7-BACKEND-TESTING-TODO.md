# M1–M7 BACKEND TESTING MASTER CHECKLIST & VERIFICATION TRACKER
**Proyek:** E-Laundry 2.0 (Backend Only)  
**Basis Revisi:** `ff639da` + perbaikan M3–M7 terverifikasi lokal  
**Status Akhir:** `M1_M7_BACKEND_LOCAL_VERIFIED_WITH_PENDING_DECISIONS`

---

## 1. Executive Summary
Seluruh tahapan pengujian dan remediasi backend **M1–M7** telah dijalankan secara berurutan menggunakan metodologi **TDD (Red → Green → Refactor → Regression)** di atas **PostgreSQL 17 (`laundry_test`)** dan real HTTP server **Uvicorn + FastAPI**:
- **187 / 187 backend tests PASS** (0 failed, 0 skipped, 1 Starlette `httpx` deprecation warning).
- **13 defect terkonfirmasi** (`BUG-M1-01` s/d `BUG-M1-12` yang relevan + temuan baru `BUG-M4-01`) serta **`BUG-USER-01`** telah direproduksi, diperbaiki pada source code backend, dan diverifikasi dengan regression test pada PostgreSQL 17 nyata.
- **Ruff (`ruff check app tests`):** 0 error. **Mypy (`mypy app`):** 0 error pada 139 file sumber.
- **Line & Branch Coverage (`pytest --cov=app --cov-branch`):** **88%** total (`3418` statements, `285` missed; `578` branches, `118` missed).
- **Status Pending Decisions:** Kebijakan serah terima cucian belum lunas (`PRD DEC-04` piutang vs `BSD §33.3` wajib lunas sebelum `COMPLETED`) dan default minimum berat kiloan (`3.0 kg` vs contoh `2 kg` / konfigurasi) berstatus **`DECISION_REQUIRED`** untuk pengesahan Owner, sehingga status akhir ditetapkan sebagai **`M1_M7_BACKEND_LOCAL_VERIFIED_WITH_PENDING_DECISIONS`**.

---

## 2. Current Project Baseline
- **Modul Backend:** 16 kelompok modul (14 modul aktif + Health + 1 direktori kosong `dashboard/`).
- **API Endpoints:** 61 endpoint aktif (sinkron 100% dengan `doc/api/openapi.json`).
- **Database Entities:** 20 tabel PostgreSQL 17 (`19` entitas kanonikal BSD + `alembic_version`), head `a619c28e401b`.
- **Pertumbuhan Test Suite:** Dari 124 baseline → **187 executable tests** (25 M2 infra self-tests + 18 M3 unit tests + 9 M4 PG integration tests + 6 M5 PG feature tests + 5 M6 live HTTP+PG E2E suites).

---

## 3. Skills Used
- **`tdd`** (`.agents/skills/tdd/SKILL.md`): Memandu siklus Red → Green → Regression dan assertion di public seams.
- **`fastapi`** (`.agents/skills/fastapi/SKILL.md`): Memandu dependency injection (`Header(alias="Idempotency-Key")`), RBAC dependencies, dan lifespan.
- **`security-audit`** (`.agents/skills/security-audit/SKILL.md`): Memandu penutupan bypass `STAFF` di `/transition` (`BUG-M1-02`), IDOR antar-kurir (`BUG-M1-06`), dan CSRF/session cookies nyata.
- **`ponytail-audit` & `ponytail-review`** (`.agents/skills/ponytail-audit/SKILL.md`, `ponytail-review/SKILL.md`): Mengidentifikasi `BUG-M4-01` (`populate_existing=True` pada `ReportsService`), split-commit idempotency, dan locking transaksi.
- **`antislop-code`** (`.agents/skills/antislop-code/SKILL.md`): Menjaga perbaikan tetap minimal, bersih, dan tanpa abstraksi berlebihan.

---

## 4. CodeGraph Usage
- `codegraph_explore` digunakan pada M1–M2 untuk memetakan router, dependencies, blast radius, serta fixture `conftest.py` dan `test_postgres_real.py`.
- Introspeksi terarah (`Select-String`, `app.openapi()`, dan `inspect(engine)`) digunakan untuk memverifikasi caller/callee setiap bug sebelum penulisan regression test.

---

## 5. M1 Revalidation
- [x] Laporan M1 (`task/ouput/M1-BACKEND-DEEP-ANALYSIS.md`) tersedia dan direvalidasi — `PASS`.
- [x] 16 kelompok modul, 61 endpoint, 20 tabel PostgreSQL, 16 workflow, dan 12 defect M1 terkonfirmasi terhadap kode aktual — `PASS`.
- [x] 3 baseline failures (`test_at_13`, `test_at_25`, `test_at_28` di `tests/api/test_prd_acceptance.py`) direproduksi dan diperbaiki sebagai CASE B (kesalahan setup/assertion test) — `PASS`.

---

## 6. M2 Infrastructure
- [x] `M2-01` Baseline & requirement reconciliation — `PASS`.
- [x] `M2-02` Fail-closed PostgreSQL Safety Guard (`backend/tests/fixtures/db_guard.py`) — `PASS` (`18/18` self-tests PASS).
- [x] `M2-03` Alembic empty-to-head migration pada DB disposable `laundry_m2_migration_verify` — `PASS` (20 tabel, head `a619c28e401b`).
- [x] `M2-04` PostgreSQL Fixtures (`backend/tests/fixtures/postgres.py`: `pg_test_engine`, `pg_seq_session`, `pg_concurrent_session_factory`, `pg_app_client`) — `PASS` (`4/4` self-tests PASS).
- [x] `M2-05` Reusable Domain Factories 16 entitas (`backend/tests/factories/domain_factories.py`) — `PASS` (`1/1` self-test PASS).
- [x] `M2-06` Role Authentication Clients & Live Uvicorn HTTP E2E Fixture (`backend/tests/fixtures/auth_clients.py`) — `PASS` (`2/2` self-tests PASS).
- [x] `M2-07` Pytest markers (`pytest.ini` & `backend/pyproject.toml`) — `PASS` (`-m smoke`: 25 PASS; `-m postgres`: 7 PASS).
- [x] `M2-08` & `M2-09` Baseline test audit & bug-to-test mapping — `PASS`.

---

## 7. M3 Unit Testing (`tests/unit/test_m3_domain_unit.py` + existing `tests/unit/`)
- [x] `UT-ORD-01` Weight precision & rounding (`HALF_UP`, `CEILING`, `DOWN`, `0.1`/`0.01`, min weight) — `PASS` (7 parametrized cases).
- [x] `UT-ORD-02` Per-item quantity validation (`0`, `-1`, `1.5` rejected) — `PASS` (3 parametrized cases).
- [x] `UT-ORD-03` Multi-item order calculation & negative fees rejected — `PASS`.
- [x] `UT-ORD-04` OrderStateMachine canonical 9 states (`QC_PACKING`, `READY`), ironing skip, handoff & payment invariants — `PASS`.
- [x] `UT-PAY-01` Payment balance derivation (`UNPAID`, `PARTIALLY_PAID`, `PAID`, voided & unverified excluded) — `PASS`.
- [x] `UT-FIN-01` Pure financial snapshot (`compute_financial_snapshot` untuk `BUG-USER-01`) — `PASS`.
- [x] `UT-DEL-01` `DeliveryTaskStateMachine` (`backend/app/modules/pickup_delivery/state_machine.py`) — `PASS`.
- [x] `UT-TRK-01` Customer PII masking & E.164 phone normalization — `PASS`.
- [x] `UT-CSV-01` CSV injection sanitization (`CWE-1236`), `Asia/Jakarta` date boundaries, `QC_PACKING` active status — `PASS`.
- [x] `UT-AUTH-01` Argon2id, SHA-256 session hash, CSRF compare, `_ensure_utc`, audit redaction — `PASS`.
- **Total M3 Unit Tests:** `44/44 PASS` (`pytest tests/unit/ -v`).

---

## 8. M4 PostgreSQL Integration (`tests/integration/test_m4_postgres_integration.py`)
Semua test dijalankan di atas **PostgreSQL 17 (`laundry_test`)** dengan koneksi independen untuk konkurensi:
- [x] `IT-ORD-01` Concurrent optimistic locking dengan `with_for_update()` (`BUG-M1-04`) — `PASS` (`SUCCESS` + `VERSION_CONFLICT 409`).
- [x] `IT-ORD-02` 5-thread concurrent `create_order` tanpa tabrakan nomor nota via `pg_advisory_xact_lock` (`BUG-M1-07`) — `PASS`.
- [x] `IT-PAY-01` Concurrent payments dengan row lock mencegah overpayment — `PASS` (`PAID` + `REJECTED`).
- [x] `IT-PAY-02` Single-commit idempotency + pemulihan record `FAILED` + payload mismatch `409` (`BUG-M1-05`) — `PASS`.
- [x] `IT-PUD-01` Concurrent pickup conversion 1-order invariant (`BUG-M1-08`) — `PASS`.
- [x] `IT-PUD-02` Delivery completion menolak order belum lunas (`BUG-M1-01`), validasi role `COURIER` (`BUG-M1-08`), isi `completed_at`, `order_handoffs`, & `AuditLog` — `PASS`.
- [x] `IT-REP-01` & `IT-FIN-01` Dashboard hitung `QC_PACKING` (`BUG-M1-03`), WIB timezone, void/unverified exclusion, `populate_existing=True` (`BUG-M4-01`), & `BUG-USER-01` — `PASS`.
- [x] `IT-TRK-01` Rotasi token tracking mencabut token aktif sebelumnya (`BUG-M1-11`) — `PASS` (hanya 1 token aktif).
- [x] `IT-SET-01` `BusinessSettings` (`precision=2`, `CEILING`, `72h`) diterapkan pada `OrderService.create_order` (`BUG-M1-09`) — `PASS`.

---

## 9. M5 Feature Testing (`tests/api/test_m5_feature_api.py` + `tests/api/`)
- [x] `FT-ORD-01` Idempotent `POST /api/v1/orders` via `Idempotency-Key` (`BUG-M1-05`) — `PASS`.
- [x] `FT-ORD-02` `STAFF` dilarang `CANCELLED`/`COMPLETED` via `POST /orders/{id}/transition` (`BUG-M1-02`) — `PASS`.
- [x] `FT-PUD-01` Courier IDOR (`403`) & illegal task jump (`422`) (`BUG-M1-06`) — `PASS`.
- [x] `FT-PUD-02` & `FT-SET-01` `pickup_enabled=False` menolak public pickup (`403`) (`BUG-M1-09`) — `PASS`.
- [x] `FT-FIN-01` Dashboard financial KPIs via API (`BUG-USER-01`) — `PASS`.
- [x] RBAC & Cross-Tenant Sweep (`OWNER`, `CASHIER`, `STAFF`, `COURIER`, `PUBLIC`, `unauthorized`, `cross_tenant_owner`) — `PASS`.

---

## 10. M6 Backend E2E (`tests/e2e/test_m6_backend_e2e.py`)
Seluruh journey dijalankan melalui real `httpx.Client` → live `uvicorn` → FastAPI → PostgreSQL 17 (`laundry_test`):
- [x] `E2E-01` Complete Walk-in Order Lifecycle & Dashboard — `PASS`.
- [x] `E2E-02` Partial Payment & Settlement — `PASS`.
- [x] `E2E-03` Payment Void & Financial Reconciliation — `PASS`.
- [x] `E2E-04` Pickup-to-Order Lifecycle — `PASS`.
- [x] `E2E-05` Delivery Failed, Reschedule & Paid Completion — `PASS`.
- [x] `E2E-06` Public Tracking, PII Masking & Self-Cancel Restriction — `PASS`.
- [x] `E2E-07` Unauthorized, Role Restriction & Cross-Tenant Isolation — `PASS`.
- [x] `E2E-08` Transaction Rollback on Invalid Item & Safe Retry — `PASS`.
- [x] `E2E-09` Concurrent Payments Over Real HTTP — `PASS`.
- [x] `E2E-10` Financial Reconciliation (Ledger vs Dashboard vs Finances vs Outstanding vs CSV) — `PASS`.

---

## 11. M7 Final Regression
- [x] Full Pytest Suite (`pytest tests/ -q`): **187 passed, 0 failed, 0 skipped** (`97.22s`).
- [x] `ruff check app tests`: **0 errors** (All checks passed).
- [x] `mypy app`: **0 errors** across 139 source files.
- [x] `laundry_dev` & `frontend/`: **0 modifications**.

---

## 12. Individual Endpoint Checklist (61 Endpoints)
Seluruh 61 endpoint terverifikasi aktif di `app.openapi()`, cocok 100% dengan `doc/api/openapi.json`, dan terlindungi sesuai RBAC/CSRF:
- **Root & Health (3):** `GET /`, `GET /api/v1/health/live`, `GET /api/v1/health/ready` — `PASS` (`test_health.py`, `test_auth_clients.py`).
- **Auth (5):** `GET /auth/csrf`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `POST /auth/change-password` — `PASS` (`test_auth_api.py`, `test_csrf.py`, `test_session_and_csrf.py`).
- **Users (4):** `GET /users`, `POST /users`, `PATCH /users/{user_id}`, `POST /users/{user_id}/deactivate` — `PASS` (`test_rbac_and_users.py`).
- **Business & Settings (4):** `GET/PATCH /business`, `GET/PATCH /settings` — `PASS` (`test_rbac_and_users.py`, `test_m5_feature_api.py`).
- **Customers (4):** `GET/POST /customers`, `GET/PUT /customers/{customer_id}` — `PASS` (`test_customers_api.py`, `test_m6_backend_e2e.py`).
- **Services (4):** `GET/POST /services`, `GET/PUT /services/{service_id}` — `PASS` (`test_services_api.py`).
- **Orders (5):** `GET/POST /orders`, `GET /orders/{order_id}`, `POST /orders/{order_id}/transition`, `POST /orders/{order_id}/cancel` — `PASS` (`test_orders_api.py`, `test_m5_feature_api.py`, `test_m6_backend_e2e.py`).
- **Payments (4):** `GET/POST /orders/{order_id}/payments`, `GET /payments/{payment_id}`, `POST /payments/{payment_id}/void` — `PASS` (`test_payments_api.py`, `test_m6_backend_e2e.py`).
- **Expenses (5):** `GET/POST /expenses`, `GET/PUT/DELETE /expenses/{expense_id}` — `PASS` (`test_expenses_api.py`, `test_m6_backend_e2e.py`).
- **Invoices (3):** `GET /invoices/{order_id}`, `/thermal`, `/html` — `PASS` (`test_invoices_api.py`).
- **Public Tracking (2):** `GET /tracking/{token}`, `POST /tracking/{token}/cancel` (`403`) — `PASS` (`test_tracking_api.py`, `test_m6_backend_e2e.py`).
- **Pickup & Delivery (10):** `POST /requests/public`, `GET /requests`, `GET /requests/{id}`, `POST /requests/{id}/confirm`, `POST /requests/{id}/reject`, `POST /requests/{id}/convert-order`, `GET/POST /tasks`, `GET /tasks/my-tasks`, `POST /tasks/{id}/status` — `PASS` (`test_pickup_delivery_api.py`, `test_m5_feature_api.py`, `test_m6_backend_e2e.py`).
- **Reports & Exports (8):** `GET /reports/dashboard`, `/overdue`, `/orders`, `/finances`, `/outstanding`, `/export/orders.csv`, `/export/payments.csv`, `/export/expenses.csv` — `PASS` (`test_reports_api.py`, `test_m5_feature_api.py`, `test_m6_backend_e2e.py`).

---

## 13. Individual Requirement Checklist
- [x] `PRD §5.1` Dashboard & Overdue — `PASS` (`IT-REP-01`, `FT-FIN-01`, `E2E-10`).
- [x] `PRD §5.2` Manajemen Pesanan & Pricing — `PASS` (`UT-ORD-01..04`, `IT-ORD-01..02`, `FT-ORD-01..02`, `E2E-01`). *(Catatan konfigurasi default min weight lihat Bagian 20)*.
- [x] `PRD §5.3` Manajemen Pelanggan — `PASS` (`test_customers_api.py`, `E2E-01`).
- [x] `PRD §5.4` Antar-Jemput — `PASS` (`UT-DEL-01`, `IT-PUD-01..02`, `FT-PUD-01..02`, `E2E-04..05`).
- [x] `PRD §5.5` Keuangan, Pembayaran & Void — `PASS` (`UT-PAY-01`, `IT-PAY-01..02`, `E2E-02..03`).
- [x] `PRD §5.6` Nota Digital & WhatsApp — `PASS` (`test_invoices_api.py`, `E2E-01`).
- [x] `PRD §5.7` Tracking Pelanggan Tanpa Login — `PASS` (`UT-TRK-01`, `IT-TRK-01`, `E2E-06`).
- [x] `PRD §5.8` Pengaturan & Manajemen User — `PASS` (`IT-SET-01`, `FT-SET-01`, `test_rbac_and_users.py`).
- [ ] `PRD DEC-04 vs BSD §33.3` Serah Terima Piutang — `DECISION_REQUIRED`.

---

## 14. AT-01–AT-30 Checklist (`tests/api/test_prd_acceptance.py` & `tests/integration/test_backup_restore.py`)
Seluruh 30 acceptance tests (`AT-01` s/d `AT-30`) berstatus **`PASS`** pada eksekusi akhir (`pytest tests/ -q` = 187/187 PASS), termasuk:
- [x] `AT-01` s/d `AT-12` — `PASS`.
- [x] `AT-13` (Anti-IDOR / Cross-Tenant Isolation) — `PASS` *(diperbaiki dari baseline failure)*.
- [x] `AT-14` s/d `AT-24` — `PASS`.
- [x] `AT-25` (Optimistic Locking `VERSION_CONFLICT`) — `PASS` *(diperbaiki dari baseline failure + diverifikasi di PostgreSQL pada `IT-ORD-01`)*.
- [x] `AT-26` (Idempotency-Key payment & kini juga `POST /orders` di `FT-ORD-01`) — `PASS`.
- [x] `AT-27` (Transaction Rollback) — `PASS` *(juga diverifikasi di live HTTP+PG pada `E2E-08`)*.
- [x] `AT-28` (Reschedule Failed Delivery Task) — `PASS` *(diperbaiki dari baseline failure + diverifikasi di `E2E-05`)*.
- [x] `AT-29` (Overdue Flagging) — `PASS`.
- [x] `AT-30` (PostgreSQL `pg_dump` + Isolated Restore) — `PASS`.

---

## 15. Bug and Logic Defect Register

| Bug ID | Severity | Lokasi & Simbol | Root Cause | Perbaikan yang Diterapkan | Bukti Regresi | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- |
| `BUG-M1-01` | P1 | `pickup_delivery/service.py:update_delivery_task_status` | Memaksa `order.operational_status="COMPLETED"` tanpa `OrderStateMachine`, tanpa cek lunas, tanpa `completed_at`, tanpa `AuditLog`. | Lock order, cek `calculate_payment_balance`, validasi `OrderStateMachine`, isi `completed_at`, `handoff.confirmed_at`, & `AuditService`. | `IT-PUD-02`, `E2E-05` | **CLOSED** |
| `BUG-M1-02` | P1 | `orders/router.py:transition_order_status` | `STAFF` diizinkan memanggil `/transition` ke `CANCELLED`/`COMPLETED`. | Tolak `STAFF` (`403 Forbidden`) jika `to_status` adalah `CANCELLED` atau `COMPLETED`. | `FT-ORD-02`, `E2E-07` | **CLOSED** |
| `BUG-M1-03` | P1 | `reports/service.py:get_dashboard_summary` | Filter `"PACKING"` alih-alih `"QC_PACKING"`. | Gunakan `ACTIVE_OPERATIONAL_STATUSES` dengan `"QC_PACKING"`. | `UT-CSV-01`, `IT-REP-01` | **CLOSED** |
| `BUG-M1-04` | P1 | `orders/service.py:transition_status` | Cek `version` tanpa row lock (`with_for_update()`). | Tambah `select(Order)...with_for_update()` sebelum validasi versi. | `IT-ORD-01` | **CLOSED** |
| `BUG-M1-05` | P1 | `payments/service.py`, `idempotency/service.py`, `orders/router.py` | Split-commit di payment; `acquire()` gagal pada `FAILED`/race; `/orders` tanpa `Idempotency-Key`. | Single-commit atomic di payment & order; `acquire()` pakai `with_for_update()` + hapus `FAILED` + savepoint `IntegrityError`. | `IT-PAY-02`, `FT-ORD-01` | **CLOSED** |
| `BUG-M1-06` | P1 | `pickup_delivery/router.py:update_task_status`, `state_machine.py` | Tanpa cek kepemilikan kurir & `state_machine.py` 0B. | Implementasi `DeliveryTaskStateMachine` + cek `courier_user_id == current_user.id`. | `UT-DEL-01`, `FT-PUD-01` | **CLOSED** |
| `BUG-M1-07` | P2 | `orders/service.py:generate_order_number`, `pickup_delivery/service.py:generate_pickup_number` | `MAX()` tanpa lock rentan `UniqueViolation` paralel. | Tambah `pg_advisory_xact_lock(hashtext(...))` pada PostgreSQL. | `IT-ORD-02` | **CLOSED** |
| `BUG-M1-08` | P2 | `pickup_delivery/service.py` | `convert_pickup_to_order` tanpa `with_for_update()`; kurir tidak dicek role `COURIER`. | Tambah `.with_for_update()` pada `PickupRequest` & validasi `User.role == COURIER`. | `IT-PUD-01`, `IT-PUD-02` | **CLOSED** |
| `BUG-M1-09` | P2 | `pricing.py`, `orders/service.py`, `pickup_delivery/router.py` | `BusinessSettings` diabaikan oleh pricing, estimasi waktu, & public pickup. | Hubungkan `weight_precision`, `weight_rounding_mode`, `default_completion_hours`, & `pickup_enabled`. | `UT-ORD-01`, `IT-SET-01`, `FT-PUD-02` | **CLOSED** |
| `BUG-M1-10` | P2 | `reports/service.py` | `date.today()`+UTC salah di WIB; `completed_at`; N+1 query; tanpa filter `VERIFIED`. | `ZoneInfo` bisnis, `coalesce(completed_at, updated_at)`, `joinedload`, & filter `VERIFIED`. | `UT-CSV-01`, `IT-REP-01` | **CLOSED** |
| `BUG-M1-11` | P2 | `tracking/service.py:get_or_create_order_token` | Menyisipkan token baru tanpa mencabut token aktif lama. | Set `existing.revoked_at = now` saat rotasi token. | `IT-TRK-01` | **CLOSED** |
| `BUG-M1-12` | P3 | `auth/service.py:21`, 24 file 0-byte | In-memory throttle (single-worker only); scaffold 0-byte. | Didokumentasikan sebagai batasan arsitektur single-worker lokal (tanpa penghapusan paksa). | `UT-AUTH-01` | **DOCUMENTED_LIMITATION** |
| `BUG-M4-01` | P1 | `reports/service.py` (`get_dashboard_summary`, `get_financial_report`) | **Ditemukan saat M4:** `all_active_orders` tanpa `populate_existing=True` mengembalikan relasi `payments` basi dari identity map setelah void/payment baru. | Tambahkan `.execution_options(populate_existing=True)` pada query `all_active_orders`. | `IT-REP-01`, `E2E-10` | **CLOSED** |

---

## 16. BUG-USER-01 Financial Verification
- **Penelusuran:** `Order → Payment → Database Ledger → ReportsService → Dashboard API`.
- **Temuan Root Cause di Backend:**
  1. `ReportsService.get_dashboard_summary` sebelumnya memfilter `"PACKING"` alih-alih `"QC_PACKING"`, memakai `Payment.created_at` dalam UTC (`date.today()`), tidak memfilter `Payment.verification_status == "VERIFIED"`, serta mengalami **stale identity-map cache (`BUG-M4-01`)** pada perhitungan piutang setelah void/payment dalam satu sesi.
  2. Selain itu, status cucian selesai (`COMPLETED` / `READY`) secara desain **terpisah** dari uang kas masuk (`cash_received_period`), yang hanya bertambah saat `Payment` `VERIFIED` non-voided dicatat.
- **Verifikasi Skenario 100k → +20k DP → +30k Pelunasan:** Terbukti lulus end-to-end di `UT-FIN-01`, `IT-REP-01`, `FT-FIN-01`, `E2E-01`, dan `E2E-10` (`cash_received_period`: `0 → 20.000 → 50.000`, `outstanding_receivables`: `50.000 → 30.000 → 0`).

---

## 17. Code Change History
- **Backend App Files Modified (11):** `app/main.py`, `app/modules/idempotency/service.py`, `app/modules/orders/domain/pricing.py`, `app/modules/orders/router.py`, `app/modules/orders/service.py`, `app/modules/payments/service.py`, `app/modules/pickup_delivery/router.py`, `app/modules/pickup_delivery/service.py`, `app/modules/pickup_delivery/state_machine.py`, `app/modules/reports/service.py`, `app/modules/tracking/service.py`.
- **Test & Config Files Modified/Added:** `pytest.ini`, `backend/pyproject.toml`, `backend/tests/conftest.py`, `backend/tests/api/test_prd_acceptance.py`, `backend/tests/api/test_pickup_delivery_api.py`, `backend/tests/fixtures/*`, `backend/tests/factories/*`, `backend/tests/unit/test_m3_domain_unit.py`, `backend/tests/integration/test_m4_postgres_integration.py`, `backend/tests/api/test_m5_feature_api.py`, `backend/tests/e2e/test_m6_backend_e2e.py` (+ cleanup lint di beberapa test lama oleh `ruff --fix`).
- **Frontend Files Modified:** `0`.
- **Development DB (`laundry_dev`) Mutations:** `0`.

---

## 18. Test Execution Evidence
- `cd backend; .\.venv\Scripts\python.exe -m pytest tests/ -q` → **`187 passed, 0 failed, 0 skipped, 1 warning in 97.22s`**
- `cd backend; .\.venv\Scripts\python.exe -m ruff check app tests` → **`All checks passed!`**
- `cd backend; .\.venv\Scripts\python.exe -m mypy app` → **`Success: no issues found in 139 source files`**

---

## 19. Coverage Summary
Diukur melalui `pytest tests/ --cov=app --cov-branch --cov-report=term-missing -q`:
- **Total Statements:** `3418` (`285` missed)
- **Total Branches:** `578` (`118` missed)
- **Combined Line & Branch Coverage:** **`88%`**
  - `orders/domain/pricing.py` & `state_machine.py`: >95%
  - `payments/domain/balance.py` & `service.py`: >90%
  - `reports/service.py`: **90%**
  - `tracking/service.py`: **97%**
  - `pickup_delivery/state_machine.py`: **93%**

---

## 20. Outstanding Decisions
1. **`DEC-04` vs `BSD §33.3` (Serah Terima Piutang):** Sistem mempertahankan proteksi kas (`COMPLETED` wajib `is_fully_paid == True`). Menunggu pengesahan Owner jika ingin mengizinkan serah terima berstatus piutang.
2. **Minimum Berat Kiloan Default (`3.0 kg` vs `2 kg`):** `PricingEngine` mendukung parameter `min_weight`, dengan default `3.0 kg` (`DEC-02`). Menunggu konfirmasi Owner bila ingin menjadikannya field dinamis di `business_settings`.

---

## 21. Remaining Blockers
- Tidak ada blocker teknis pada scope backend lokal (`laundry_test`).
- Pengujian multi-worker distributed rate-limiting (`BUG-M1-12`) tidak termasuk scope single-worker lokal saat ini.

---

## 22. Reproduction Commands
```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests/ -q
.\.venv\Scripts\python.exe -m pytest tests/ -m unit -q
.\.venv\Scripts\python.exe -m pytest tests/ -m postgres -q
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m mypy app
```

---

## 23. Git Change Integrity
- `frontend/`: 0 perubahan.
- `laundry_dev`: 0 mutasi.
- Hanya file backend app, test infrastructure/suites, konfigurasi pytest, dan `task/ouput/M2-M7-BACKEND-TESTING-TODO.md` yang dimodifikasi.

---

## 24. Resume Checkpoint
- **Active Milestone:** M1–M7 Selesai
- **Next Action:** Review keputusan bisnis (`DEC-04` vs `BSD §33.3` & min weight) bersama Owner.

---

## 25. Final Acceptance Verdict
Seluruh backend E-Laundry 2.0 telah diaudit, diperbaiki secara TDD untuk 13 defect terkonfirmasi (termasuk `BUG-USER-01` dan `BUG-M4-01`), serta lolos **187/187 automated tests**, **0 Ruff errors**, dan **0 Mypy errors** di atas **PostgreSQL 17 (`laundry_test`)** dan real HTTP **Uvicorn**.

**FINAL STATUS:** **`M1_M7_BACKEND_LOCAL_VERIFIED_WITH_PENDING_DECISIONS`**
