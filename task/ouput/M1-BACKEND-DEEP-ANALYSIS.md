# M1 — E-LAUNDRY 2.0 BACKEND DEEP ANALYSIS
## Reverse Engineering Backend, Audit Logika Bisnis & Fondasi Rekayasa Pengujian

**Mode Eksekusi:** Analysis Only / Read-Only Codebase Audit  
**Ruang Lingkup Utama:** Backend (`backend/`)  
**Basis Revisi Git:** `ff639da`  
**Tanggal Analisis:** 2026-12-07  
**Status Akhir:** `M1_BACKEND_ANALYSIS_COMPLETE_READY_FOR_TEST_PLANNING`

---

## Daftar Isi

- [01. Executive Summary](#01-executive-summary)
- [02. Analysis Scope & Methodology](#02-analysis-scope--methodology)
- [03. Project Environment & Technology Stack](#03-project-environment--technology-stack)
- [04. Skills & CodeGraph Usage](#04-skills--codegraph-usage)
- [05. Backend Architecture Overview](#05-backend-architecture-overview)
- [06. Backend Module Inventory](#06-backend-module-inventory)
- [07. Detailed Module Analysis](#07-detailed-module-analysis)
- [08. API Endpoint Inventory](#08-api-endpoint-inventory)
- [09. Request-to-Response Lifecycle](#09-request-to-response-lifecycle)
- [10. Database Schema & Entity Relationships](#10-database-schema--entity-relationships)
- [11. Business Process Analysis](#11-business-process-analysis)
- [12. State Machine Analysis](#12-state-machine-analysis)
- [13. Business Rules & Domain Invariants](#13-business-rules--domain-invariants)
- [14. Error Handling & Failure Paths](#14-error-handling--failure-paths)
- [15. Authentication, RBAC & Security](#15-authentication-rbac--security)
- [16. Transaction, Concurrency & Idempotency](#16-transaction-concurrency--idempotency)
- [17. Bug & Logic Defect Register](#17-bug--logic-defect-register)
- [18. Existing Backend Test Audit](#18-existing-backend-test-audit)
- [19. Unit Test Blueprint](#19-unit-test-blueprint)
- [20. Integration Test Blueprint](#20-integration-test-blueprint)
- [21. Feature Test Blueprint](#21-feature-test-blueprint)
- [22. Backend End-to-End Test Blueprint](#22-backend-end-to-end-test-blueprint)
- [23. PRD & Documentation Traceability Matrix](#23-prd--documentation-traceability-matrix)
- [24. Test Infrastructure Requirements](#24-test-infrastructure-requirements)
- [25. Prioritized Remediation Backlog](#25-prioritized-remediation-backlog)
- [26. M2–M7 Implementation Roadmap](#26-m2m7-implementation-roadmap)
- [27. Context Handoff for Next AI Agent](#27-context-handoff-for-next-ai-agent)
- [28. Analysis Limitations](#28-analysis-limitations)
- [29. Git & Change Integrity](#29-git--change-integrity)
- [30. Final Verdict](#30-final-verdict)

---

## 01. Executive Summary

Backend **E-Laundry 2.0** dibangun sebagai **Modular Monolith** berbasis **FastAPI 0.162.0**, **SQLAlchemy 2.1.6**, **Pydantic 2.14.2**, dan **PostgreSQL 17.0** (dengan Python 3.12.0). Berdasarkan inspeksi langsung terhadap source code, skema OpenAPI live (`app.openapi()`), katalog PostgreSQL 17, dan riwayat migrasi Alembic, sistem saat ini memiliki:

- **15 direktori modul** di `backend/app/modules/` (14 modul aktif + 1 direktori scaffold kosong `dashboard/`) serta modul health check di `backend/app/api/v1/health.py`.
- **61 API endpoint aktif** yang seluruhnya sinkron dengan `doc/api/openapi.json`.
- **20 tabel PostgreSQL 17** (`19` entitas bisnis kanonikal BSD + `alembic_version`), dikelola oleh **6 revisi Alembic linear** hingga head `a619c28e401b`.
- **124 test case existing** yang terkoleksi pada `backend/tests/`, namun **116 dari 124 test** berjalan di atas **SQLite in-memory (`StaticPool`)** yang mengabaikan `SELECT ... FOR UPDATE`, semantik `NUMERIC(10, 3)`, dan timezone PostgreSQL.

### Temuan Utama Audit
Meskipun jalur utama (happy path) operasional sudah berjalan, inspeksi statis membuktikan adanya **12 defect terkonfirmasi (`CONFIRMED_STATIC`)** dan **1 konflik spesifikasi (`DECISION_REQUIRED`)** yang sebelumnya tertutup oleh test berbasis SQLite atau asertif yang lemah:

1. **Bypass Pembayaran Lunas via Kurir (`BUG-M1-01`, P1):** `PickupDeliveryService.update_delivery_task_status` langsung mengubah `order.operational_status` dari `READY` menjadi `COMPLETED` tanpa memanggil `OrderStateMachine.validate_transition()`, sehingga pesanan **belum lunas** bisa selesai jika diselesaikan oleh kurir, tanpa `completed_at` dan tanpa `AuditLog`.
2. **Bypass Otorisasi Pembatalan & Penyelesaian Order (`BUG-M1-02`, P1):** `POST /api/v1/orders/{order_id}/transition` mengizinkan role `STAFF` (`require_staff_or_above`), sehingga `STAFF` dapat membatalkan (`CANCELLED`) atau menyelesaikan (`COMPLETED`) pesanan meski endpoint `/cancel` membatasi hanya `OWNER`/`CASHIER`.
3. **Salah Nama Status pada Dashboard (`BUG-M1-03`, P1):** `ReportsService.get_dashboard_summary` menghitung `active_orders_count` dengan nilai `"PACKING"`, sedangkan `OrderStateMachine` menggunakan `"QC_PACKING"`. Seluruh pesanan berstatus `QC_PACKING` hilang dari metrik pesanan aktif dashboard.
4. **Optimistic Locking Tidak Atomik (`BUG-M1-04`, P1):** `OrderService.transition_status` memeriksa `order.version != request.expected_version` di memori Python tanpa `with_for_update()` maupun klausa SQL `WHERE version = :expected_version`, sehingga dua transaksi paralel dapat menyebabkan *silent lost update*.
5. **Split-Commit & Collision pada Idempotency (`BUG-M1-05`, P1):** `PaymentService.record_payment` melakukan `db.commit()` sebelum menandai `IdempotencyRecord` sebagai `COMPLETED`; selain itu `IdempotencyService.acquire` tidak menangani status `FAILED` dan tidak memakai row lock. Di sisi lain, `POST /api/v1/orders` belum mendukung `Idempotency-Key` sama sekali.
6. **IDOR & Ketiadaan State Machine Kurir (`BUG-M1-06`, P1):** Endpoint `POST /api/v1/pickup-delivery/tasks/{task_id}/status` memakai `get_current_user` tanpa verifikasi kepemilikan kurir (`courier_user_id == current_user.id`), dan `pickup_delivery/state_machine.py` masih kosong (`0 byte`).
7. **Konflik Kebijakan Serah Terima Piutang (`DEC-04` vs `BSD §33.3`, `DECISION_REQUIRED`):** PRD mengizinkan serah terima cucian belum lunas dengan pencatatan piutang, sementara BSD §33.3 dan kode saat ini memblokir `COMPLETED` jika belum `PAID`.

Sistem dinyatakan **siap secara struktural untuk masuk ke M2 (Backend Test Planning & Test Infrastructure)**, namun belum dapat dinyatakan bebas bug sebelum seluruh temuan P1–P2 direproduksi melalui failing test pada PostgreSQL nyata dan diperbaiki secara bertahap pada M3–M6.

---

## 02. Analysis Scope & Methodology

### 2.1 Ruang Lingkup
- **In-Scope:** Seluruh kode Python di `backend/app/`, skrip migrasi di `backend/alembic/versions/`, skrip utilitas di `backend/scripts/`, konfigurasi runtime (`backend/pyproject.toml`, `backend/requirements*.txt`, `docker-compose*.yml`), dokumen spesifikasi (`doc/*.md`, `doc/api/openapi.json`), katalog PostgreSQL 17 (`laundry_dev`) secara **read-only**, dan audit struktur seluruh `backend/tests/`.
- **Out-of-Scope (Kebijakan Read-Only M1):** Tidak ada modifikasi kode sumber, tidak ada pembuatan/eksekusi test baru, tidak ada penulisan migrasi atau seeder, serta tidak ada mutasi database maupun Git commit.

### 2.2 Metodologi & Klasifikasi Bukti
Setiap alur ditelusuri secara vertikal:
`HTTP Request → Middleware → Router → Dependencies (Auth/CSRF/RBAC) → Service → Domain Logic → SQLAlchemy ORM → PostgreSQL 17 → Response`.

Klasifikasi bukti yang digunakan secara konsisten pada seluruh laporan:
- `CONFIRMED_STATIC`: Dapat dibuktikan langsung dari source code, schema, atau konfigurasi aktual.
- `CONFIRMED_RUNTIME`: Terbukti dari output runtime / introspeksi katalog PostgreSQL 17 / `app.openapi()`.
- `SUSPECTED`: Indikasi kuat dari pola kode, membutuhkan verifikasi runtime/konkurensi PostgreSQL pada M3–M4.
- `DOCUMENT_MISMATCH`: Implementasi berbeda dari dokumen spesifikasi resmi (`PRD`/`TRD`/`AFD`/`BSD`).
- `DECISION_REQUIRED`: Terdapat pertentangan antar-dokumen resmi yang memerlukan keputusan Owner.
- `NOT_VERIFIED`: Belum diuji secara langsung pada M1 (karena kebijakan read-only tanpa menjalankan test suite).

---

## 03. Project Environment & Technology Stack

Versi berikut diverifikasi langsung dari `backend/.venv/Scripts/python.exe`, `pip list`, `backend/requirements*.txt`, dan query `SELECT version()` pada PostgreSQL 17.

| Komponen | Versi Aktual Terpasang | Manifest (`requirements*.txt`) | Keterangan |
| :--- | :--- | :--- | :--- |
| **Runtime Python** | `3.12.0` | Python 3.12 | Virtualenv di `backend/.venv` |
| **Web Framework** | `fastapi 0.162.0` | `>=0.115,<1.0` | Menggunakan `_IncludedRouter` internal |
| **ASGI / HTTP Core** | `starlette 1.10.0`, `uvicorn 0.54.0` | `uvicorn[standard]>=0.30,<1.0` | Entrypoint `app.main:app` |
| **Validasi & Config** | `pydantic 2.14.2`, `pydantic-settings 2.16.2` | `pydantic>=2.9`, `pydantic-settings>=2.4` | BaseSettings membaca `backend/.env` |
| **ORM & Migrasi** | `SQLAlchemy 2.1.6`, `alembic 1.20.1` | `sqlalchemy>=2.0`, `alembic>=1.14` | Engine sinkron (`Session`), `pool_size=10`, `max_overflow=20` |
| **Database & Driver** | `PostgreSQL 17.0` (Windows x64), `psycopg 3.3.7` | `psycopg[binary]>=3.2,<4.0` | Driver PostgreSQL v3 (`postgresql+psycopg://`) |
| **Password Hashing** | `argon2-cffi 25.1.0` | `argon2-cffi>=23.1,<26.0` | Argon2id (`time=3`, `mem=64MB`, `parallelism=2`) |
| **Phone & PDF** | `phonenumbers` (via `requirements.txt`), `reportlab 4.5.1` | `phonenumbers>=8.13`, `reportlab>=4.2` | `pdf_renderer.py` aktif memakai HTML & thermal text |
| **Testing & QA** | `pytest 9.2.0`, `pytest-cov 7.1.0`, `httpx 0.28.1`, `Faker 40.44.0` | `requirements-dev.txt` | TestClient via `httpx` |
| **Linter & Typecheck** | `ruff 0.17.3`, `mypy 1.20.2` | `requirements-dev.txt` | Konfigurasi di `backend/pyproject.toml` |

---

## 04. Skills & CodeGraph Usage

### 4.1 Project Skills yang Digunakan
1. **`fastapi`** (`.agents/skills/fastapi/SKILL.md`): Memandu audit pola `Annotated[..., Depends(...)]`, deklarasi `response_model`, router prefix, serta lifespan FastAPI.
2. **`security-audit`** (`.agents/skills/security-audit/SKILL.md`): Memandu pemeriksaan trust boundary, otorisasi per-role di backend (bukan UI), IDOR/cross-tenant isolation, CSRF double-submit, dan perlindungan data sensitif.
3. **`tdd`** (`.agents/skills/tdd/SKILL.md`): Menetapkan definisi *public seams*, anti-pattern test (tautological / implementation-coupled), dan pola alur perbaikan bug `Red → Green → Refactor` untuk blueprint M2–M7.
4. **`ponytail-audit`** (`.agents/skills/ponytail-audit/SKILL.md`): Memandu audit berbasis risiko (bug logika uang, auth, race condition, N+1 query, dan dead code/scaffold).

### 4.2 Strategi CodeGraph & Efisiensi Token
- Indeks CodeGraph tersedia di `.codegraph/codegraph.db` (aktif dan terbaca melalui MCP tool `codegraph_explore`).
- `codegraph_explore` digunakan pada fase awal untuk memetakan entry point router (`backend/app/api/v1/router.py`), blast radius, dan dependensi test.
- Untuk inventaris lengkap 61 endpoint dan 20 tabel PostgreSQL, digunakan introspeksi programatik satu-panggilan (`app.openapi()` dan SQLAlchemy `inspect(engine)`) alih-alih membaca seluruh file secara membabi buta, lalu dilakukan `read_file` terarah pada fungsi domain dan service kritis.

---

## 05. Backend Architecture Overview

### 5.1 Klasifikasi Arsitektur Aktual
Berdasarkan `backend/README.md`, backend dirancang sebagai **Modular Monolith** dengan pola `Router / Service / Domain / Repository`. Namun hasil inspeksi aktual membuktikan implementasinya adalah **Hybrid Modular Monolith (Router → Dependencies → Service → [Domain] → SQLAlchemy ORM)**:
- **Tidak ada Repository Layer aktual:** Seluruh file `repository.py` di setiap modul berukuran **0 byte**. Layer `Service` memanggil `db.query(...)` / `db.scalar(select(...))` secara langsung.
- **Domain Layer parsial:** Hanya modul `orders` (`pricing.py`, `state_machine.py`, `invariants.py`) dan `payments` (`balance.py`, `invariants.py`) yang memisahkan domain logic murni. Modul lain menaruh logika validasi dan state transition langsung di dalam `service.py`.
- **24 File Scaffold Kosong (0 byte):** Sisa kerangka M0 seperti `modules/dashboard/*`, `middleware/rate_limit.py`, `workflows/*`, `shared/utils/*`, `modules/pickup_delivery/state_machine.py`, serta sub-router/repository yang tidak terpakai masih tertinggal di disk.

### 5.2 Diagram Arsitektur & Struktur Direktori

```mermaid
flowchart LR
    Client["HTTP Client / Frontend"] --> MW1["CORSMiddleware"]
    MW1 --> MW2["RequestIdMiddleware"]
    MW2 --> MW3["SecurityHeadersMiddleware"]
    MW3 --> Router["api_v1_router (/api/v1)"]
    Router --> Deps["Auth & RBAC Dependencies (get_current_user, verify_csrf, require_roles)"]
    Deps --> Service["Module Service Layer"]
    Service --> Domain["Domain Logic (orders/domain, payments/domain)"]
    Service --> ORM["SQLAlchemy 2.1 Session (get_db)"]
    ORM --> PG[("PostgreSQL 17 (laundry_dev)")]
    Service -.-> Exc["AppException / Exception Handlers"]
```

Struktur direktori inti `backend/`:
- `app/main.py`: Entry point FastAPI, registrasi lifespan, middleware, exception handlers, dan `/api/v1`.
- `app/core/`: Konfigurasi (`config.py`), keamanan Argon2id/HMAC/token (`security.py`), RBAC helper (`permissions.py`), custom exceptions (`exceptions.py`, `exception_handlers.py`), dan logging (`logging.py`).
- `app/db/`: `base.py` (`TimestampMixin`), `session.py` (`engine`, `SessionLocal`, `get_db`), `models_registry.py` (registrasi 19 model untuk Alembic).
- `app/middleware/`: `request_id.py`, `security_headers.py` (+ stub 0-byte `rate_limit.py`).
- `app/modules/`: 14 modul aktif + 1 direktori kosong (`dashboard`).
- `app/shared/schemas/`: `StandardResponse`, `ErrorResponse`.
- `alembic/versions/`: 6 file migrasi berurutan.
- `scripts/`: `bootstrap_owner.py`, `export_openapi.py`, `seed_dummy_data.py`, `setup_postgres.sql`, `seed_demo.py` (0 byte).

---

## 06. Backend Module Inventory

| No | Modul | Direktori | Status | File Aktif Utama | Dependensi Keluar | Dipakai Oleh |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Health** | `api/v1/health.py` | Aktif | `health.py` | `db.session` | `api_v1_router` |
| 2 | **Auth** | `modules/auth/` | Aktif | `router.py`, `service.py`, `dependencies.py`, `models.py`, `schemas.py` | `core.security`, `users.models` | Seluruh endpoint terproteksi, `users.service` |
| 3 | **Users** | `modules/users/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `auth.service`, `audit.service`, `core.security` | `auth`, `orders`, `pickup_delivery`, `expenses`, `payments` |
| 4 | **Businesses & Settings** | `modules/businesses/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `core.permissions` | `orders`, `invoices`, `tracking`, `pickup_delivery` |
| 5 | **Customers** | `modules/customers/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `orders.models` | `orders.service`, `pickup_delivery.service` |
| 6 | **Services** | `modules/services/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `audit.service` | `orders.service`, `pickup_delivery.service` |
| 7 | **Orders** | `modules/orders/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py`, `domain/*` | `customers`, `services`, `payments.domain`, `tracking`, `audit` | `payments`, `invoices`, `tracking`, `pickup_delivery`, `reports` |
| 8 | **Payments & Voids** | `modules/payments/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py`, `domain/*` | `orders.models`, `idempotency`, `audit` | `orders.service`, `invoices`, `tracking`, `reports` |
| 9 | **Expenses** | `modules/expenses/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `users.models` | `reports.service` |
| 10 | **Invoices** | `modules/invoices/` | Aktif | `router.py`, `service.py`, `pdf_renderer.py`, `whatsapp_message.py`, `schemas.py` | `orders`, `payments`, `tracking`, `businesses` | `api_v1_router` |
| 11 | **Public Tracking** | `modules/tracking/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `orders`, `payments.domain` | `orders.service`, `invoices.service`, `pickup_delivery.service` |
| 12 | **Pickup & Delivery** | `modules/pickup_delivery/` | Aktif | `router.py`, `service.py`, `models.py`, `schemas.py` | `customers`, `orders`, `services`, `tracking`, `users`, `businesses` | `api_v1_router` |
| 13 | **Reports** | `modules/reports/` | Aktif | `router.py`, `service.py`, `csv_export.py`, `schemas.py` | `orders`, `payments`, `expenses` | `api_v1_router` |
| 14 | **Audit Logs** | `modules/audit/` | Internal | `models.py`, `service.py` | `users.models` | `orders`, `payments`, `services`, `users` |
| 15 | **Idempotency** | `modules/idempotency/` | Internal | `models.py`, `service.py` | `core.exceptions` | `payments.service` |
| 16 | **Dashboard** | `modules/dashboard/` | **Kosong (0B)** | — (semua endpoint dashboard ada di `reports/`) | — | — |

---

## 07. Detailed Module Analysis

### 7.1 Auth (`modules/auth/`)
- **Tanggung Jawab:** Manajemen CSRF token (`/csrf`), autentikasi username/password (`/login`), manajemen sesi berbasis token SHA-256 (`user_sessions`), `/me`, `/logout`, dan `/change-password`.
- **Alur Eksekusi:** `login` memanggil `AuthService.authenticate_user()` (throttling per `client_ip:username`, verifikasi Argon2id, update `last_login_at`, commit) lalu `AuthService.create_session()` (membuat raw token 256-bit, menyimpan SHA-256 hash ke `user_sessions`, set cookie `session_id` `HttpOnly` + `csrf_token` non-HttpOnly).
- **Failure & Issues:**
  - `_login_failures` (`auth/service.py:21`) disimpan di memori proses Python (`defaultdict(list)`), sehingga tidak dibagikan antar-worker Uvicorn dan hilang saat restart (`BUG-M1-12`).
  - `get_active_session` (`auth/service.py:153-156`) melakukan `db.commit()` pada setiap request terotentikasi (termasuk `GET`) untuk memperbarui `last_activity_at` dan `expires_at` (sliding window 12 jam). Jika endpoint berikutnya gagal sebelum commit, update `last_activity_at` sudah terlanjur ter-commit.

### 7.2 Users (`modules/users/`)
- **Tanggung Jawab:** CRUD staf outlet oleh `OWNER` (`OWNER`, `CASHIER`, `STAFF`, `COURIER`).
- **Invarian Terpenuhi:** Mencegah duplikasi username (case-insensitive per bisnis) dan melarang penurunan role atau penonaktifan `OWNER` aktif terakhir (`users/service.py:72-90, 111-125`). Penonaktifan otomatis mencabut seluruh sesi aktif (`revoke_all_user_sessions`).
- **Issue:** `update_user` (`users/service.py:63-105`) tidak mencatat `AuditService.record(...)`, berbeda dengan `create_user` dan `deactivate_user` yang mencatat audit log.

### 7.3 Businesses & Business Settings (`modules/businesses/`)
- **Tanggung Jawab:** Profil outlet (`GET/PATCH /business`) dan pengaturan operasional (`GET/PATCH /settings`).
- **Temuan Kritis (`BUG-M1-09`):** `BusinessSettings` menyimpan `pickup_enabled`, `delivery_enabled`, `default_delivery_fee`, `default_completion_hours` (default 48), `weight_precision` (default 1), dan `weight_rounding_mode` (default `HALF_UP`), tetapi **tidak satupun** nilai tersebut dibaca oleh `OrderService`, `PricingEngine`, maupun `PickupDeliveryService`!

### 7.4 Customers (`modules/customers/`)
- **Tanggung Jawab:** Direktori pelanggan dengan normalisasi E.164 (`normalize_phone_e164`), pencarian nama/telepon (mendukung format `08xx` maupun `+628xx`), serta mendukung nomor telepon keluarga yang sama (indeks non-unik `ix_customers_business_phone`).
- **Potensi Issue:** `CustomerService.find_by_phone` (`customers/service.py:71-77`) menggunakan `.scalar()` — jika terdapat >1 anggota keluarga berbagi nomor telepon saat pembuatan order inline (`OrderService.create_order:67`), SQLAlchemy akan mengembalikan baris pertama secara non-deterministik tanpa error, atau mengaitkan order ke anggota keluarga yang salah.

### 7.5 Services (`modules/services/`)
- **Tanggung Jawab:** Katalog layanan (`PER_KG` / `PER_ITEM`), harga satuan (`BIGINT`), estimasi jam selesai, dan flag `requires_ironing`.
- **Invarian Terpenuhi:** Perubahan harga/nama/flag menaikkan `service.version` dan dicatat di `AuditLog`, sementara pesanan lama terlindungi karena `order_items` menyimpan kolom `*_snapshot`.

### 7.6 Orders (`modules/orders/`)
- **Tanggung Jawab:** Pembuatan pesanan, kalkulasi harga `Decimal` via `PricingEngine`, pembuatan nomor nota harian `ORD-YYYYMMDD-XXXX`, manajemen 9 status operasional melalui `OrderStateMachine`, serah terima langsung (`CUSTOMER_PICKUP`), dan pembatalan.
- **Temuan Kritis:**
  - `BUG-M1-02`: `POST /orders/{id}/transition` terbuka untuk `STAFF`, memungkinkan `STAFF` melakukan `CANCELLED` atau `COMPLETED`.
  - `BUG-M1-04`: `OrderService.transition_status` tidak memakai `with_for_update()` dan tidak mengikutsertakan `WHERE version = expected_version` saat `UPDATE`.
  - `BUG-M1-07`: `generate_order_number` rentan tabrakan unik (`UniqueViolation`) pada pembuatan pesanan paralel di hari yang sama.
  - `BUG-M1-05`: `POST /api/v1/orders` tidak mendukung header `Idempotency-Key`.

### 7.7 Payments & Payment Voids (`modules/payments/`)
- **Tanggung Jawab:** Pencatatan pembayaran manual (`CASH`, `BANK_TRANSFER`, `QRIS_MANUAL`), penghitungan saldo real-time (`calculate_payment_balance`), pencegahan overpayment, serta pembatalan pembayaran non-destruktif (`payment_voids`) khusus `OWNER`.
- **Invarian Kuat:** `record_payment` mengunci baris `Order` dengan `.with_for_update()` (`payments/service.py:85`) sebelum menghitung saldo dan menyimpan pembayaran.
- **Temuan Kritis (`BUG-M1-05`):** Idempotency commit terpecah menjadi dua `db.commit()` (baris 134 dan 147), dan `IdempotencyService.acquire` tidak menangani record `FAILED` atau race awal saat insert key baru.

### 7.8 Expenses (`modules/expenses/`)
- **Tanggung Jawab:** Pencatatan pengeluaran operasional (`CATEGORY` + `amount > 0` + `expense_date`). `OWNER` dan `CASHIER` dapat membuat/melihat, namun hanya `OWNER` yang dapat mengubah/menghapus.
- **Issue:** `delete_expense` melakukan **hard delete** tanpa mencatat `AuditLog` (`expenses/service.py:128-142`), padahal mutasi keuangan sensitif idealnya meninggalkan jejak audit.

### 7.9 Invoices (`modules/invoices/`)
- **Tanggung Jawab:** Menyusun data nota digital (`InvoiceRead`), merender format HTML cetak (`render_html_invoice`), format thermal POS 58mm (`render_thermal_receipt`), dan teks/link deep-link WhatsApp (`wa.me`).
- **Catatan:** `reportlab` terpasang di `requirements.txt`, namun modul `invoices` merender HTML siap-cetak (bukan binary PDF).

### 7.10 Public Tracking (`modules/tracking/`)
- **Tanggung Jawab:** Resolusi token acak 256-bit via SHA-256 (`tracking_tokens`), masking PII (`mask_customer_name`, `mask_phone_number`), header `Cache-Control: no-store` & `Referrer-Policy: no-referrer`, serta penolakan pembatalan mandiri oleh pelanggan (`403 Forbidden`).
- **Temuan (`BUG-M1-11`):** `TrackingService.get_or_create_order_token` (`tracking/service.py:102-125`) tetap memanggil `create_order_tracking_token` meskipun `existing` token aktif ditemukan — menimbulkan penumpukan baris token aktif di database setiap kali nota dibuka.

### 7.11 Pickup & Delivery (`modules/pickup_delivery/`)
- **Tanggung Jawab:** Intake jemputan publik (`POST /requests/public`), konfirmasi & penugasan kurir, penolakan, konversi atomik jemputan ke order (`DEC-10`), pembuatan tugas pengantaran (`DELIVERY`), serta pembaruan status tugas kurir.
- **Temuan Kritis:**
  - `BUG-M1-01`: Penyelesaian tugas `DELIVERY` (`service.py:572-583`) memindahkan order dari `READY` ke `COMPLETED` **tanpa validasi lunas (`is_fully_paid`)**, tanpa `completed_at`, dan tanpa `AuditLog`.
  - `BUG-M1-06`: `POST /tasks/{task_id}/status` tidak memeriksa apakah user kurir yang login adalah `task.courier_user_id`, dan tidak memvalidasi transisi status tugas (`state_machine.py` kosong).
  - `BUG-M1-08`: `convert_pickup_to_order` tidak mengunci baris `PickupRequest` dengan `with_for_update()`.

### 7.12 Reports (`modules/reports/`)
- **Tanggung Jawab:** Ringkasan KPI dashboard (operasional untuk kasir, operasional + finansial untuk owner), daftar pesanan terlambat (`/overdue`), laporan pesanan (`/orders`), laporan keuangan (`/finances`), piutang (`/outstanding`), dan ekspor CSV dengan sanitasi formula injection (`CWE-1236`).
- **Temuan Kritis:** `BUG-M1-03` (filter `"PACKING"` alih-alih `"QC_PACKING"`), `BUG-M1-10` (`date.today()` + `UTC` menggeser batas hari 7 jam di WIB, `completed_today` memakai `updated_at`, N+1 query pada `all_active_orders.payments`, dan penjumlahan payment tanpa filter `verification_status == "VERIFIED"`).

---

## 08. API Endpoint Inventory

Total **61 endpoint** terverifikasi langsung dari `app.openapi()` dan cocok 100% dengan `doc/api/openapi.json`.

| ID | Method | Path | Handler | Role Diizinkan | CSRF | Service / Tabel Utama |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| EP-01 | `GET` | `/` | `main.root_info` | Public | Tidak | — |
| EP-02 | `GET` | `/api/v1/health/live` | `health.liveness` | Public | Tidak | — |
| EP-03 | `GET` | `/api/v1/health/ready` | `health.readiness` | Public | Tidak | `SELECT 1` |
| EP-04 | `GET` | `/api/v1/auth/csrf` | `auth.router.get_csrf` | Public / Auth | Tidak | `AuthService` / `user_sessions` |
| EP-05 | `POST` | `/api/v1/auth/login` | `auth.router.login` | Public | Tidak | `AuthService` / `users`, `user_sessions` |
| EP-06 | `POST` | `/api/v1/auth/logout` | `auth.router.logout` | Authenticated | Ya | `AuthService` / `user_sessions` |
| EP-07 | `GET` | `/api/v1/auth/me` | `auth.router.get_me` | Authenticated | Tidak | `AuthService` / `users` |
| EP-08 | `POST` | `/api/v1/auth/change-password` | `auth.router.change_password` | Authenticated | Ya | `AuthService` / `users`, `user_sessions` |
| EP-09 | `GET` | `/api/v1/users` | `users.router.list_users` | `OWNER` | Tidak | `UserService` / `users` |
| EP-10 | `POST` | `/api/v1/users` | `users.router.create_user` | `OWNER` | Ya | `UserService` / `users`, `audit_logs` |
| EP-11 | `PATCH` | `/api/v1/users/{user_id}` | `users.router.update_user` | `OWNER` | Ya | `UserService` / `users`, `user_sessions` |
| EP-12 | `POST` | `/api/v1/users/{user_id}/deactivate` | `users.router.deactivate_user` | `OWNER` | Ya | `UserService` / `users`, `user_sessions`, `audit_logs` |
| EP-13 | `GET` | `/api/v1/business` | `businesses.router.get_business` | Any Auth | Tidak | `BusinessService` / `businesses` |
| EP-14 | `PATCH` | `/api/v1/business` | `businesses.router.update_business` | `OWNER` | Ya | `BusinessService` / `businesses` |
| EP-15 | `GET` | `/api/v1/settings` | `businesses.router.get_settings` | Any Auth | Tidak | `BusinessService` / `business_settings` |
| EP-16 | `PATCH` | `/api/v1/settings` | `businesses.router.update_settings` | `OWNER` | Ya | `BusinessService` / `business_settings` |
| EP-17 | `GET` | `/api/v1/customers` | `customers.router.list_customers` | `OWNER, CASHIER, STAFF` | Tidak | `CustomerService` / `customers` |
| EP-18 | `POST` | `/api/v1/customers` | `customers.router.create_customer` | `OWNER, CASHIER` | Ya | `CustomerService` / `customers` |
| EP-19 | `GET` | `/api/v1/customers/{customer_id}` | `customers.router.get_customer` | `OWNER, CASHIER, STAFF` | Tidak | `CustomerService` / `customers` |
| EP-20 | `PUT` | `/api/v1/customers/{customer_id}` | `customers.router.update_customer` | `OWNER, CASHIER` | Ya | `CustomerService` / `customers` |
| EP-21 | `GET` | `/api/v1/services` | `services.router.list_services` | `OWNER, CASHIER, STAFF` | Tidak | `ServiceCatalogService` / `services` |
| EP-22 | `POST` | `/api/v1/services` | `services.router.create_service` | `OWNER` | Ya | `ServiceCatalogService` / `services`, `audit_logs` |
| EP-23 | `GET` | `/api/v1/services/{service_id}` | `services.router.get_service` | `OWNER, CASHIER, STAFF` | Tidak | `ServiceCatalogService` / `services` |
| EP-24 | `PUT` | `/api/v1/services/{service_id}` | `services.router.update_service` | `OWNER` | Ya | `ServiceCatalogService` / `services`, `audit_logs` |
| EP-25 | `GET` | `/api/v1/orders` | `orders.router.list_orders` | `OWNER, CASHIER, STAFF` | Tidak | `OrderService` / `orders`, `customers` |
| EP-26 | `POST` | `/api/v1/orders` | `orders.router.create_order` | `OWNER, CASHIER` | Ya | `OrderService` / `orders`, `order_items`, `order_status_history`, `tracking_tokens` |
| EP-27 | `GET` | `/api/v1/orders/{order_id}` | `orders.router.get_order` | `OWNER, CASHIER, STAFF` | Tidak | `OrderService` / `orders` + relasi |
| EP-28 | `POST` | `/api/v1/orders/{order_id}/transition` | `orders.router.transition_order_status` | `OWNER, CASHIER, STAFF` *(Bug M1-02)* | Ya | `OrderService` / `orders`, `order_handoffs`, `order_status_history`, `audit_logs` |
| EP-29 | `POST` | `/api/v1/orders/{order_id}/cancel` | `orders.router.cancel_order` | `OWNER, CASHIER` | Ya | `OrderService` / `orders`, `order_status_history`, `audit_logs` |
| EP-30 | `GET` | `/api/v1/orders/{order_id}/payments` | `payments.router.get_order_payments` | `OWNER, CASHIER` | Tidak | `PaymentService` / `orders`, `payments`, `payment_voids` |
| EP-31 | `POST` | `/api/v1/orders/{order_id}/payments` | `payments.router.record_order_payment` | `OWNER, CASHIER` | Ya | `PaymentService` / `payments`, `idempotency_records` |
| EP-32 | `GET` | `/api/v1/payments/{payment_id}` | `payments.router.get_payment_detail` | `OWNER, CASHIER` | Tidak | `PaymentService` / `payments`, `payment_voids` |
| EP-33 | `POST` | `/api/v1/payments/{payment_id}/void` | `payments.router.void_payment` | `OWNER` | Ya | `PaymentService` / `payment_voids`, `audit_logs` |
| EP-34 | `GET` | `/api/v1/expenses` | `expenses.router.list_expenses` | `OWNER, CASHIER` | Tidak | `ExpenseService` / `expenses` |
| EP-35 | `POST` | `/api/v1/expenses` | `expenses.router.create_expense` | `OWNER, CASHIER` | Ya | `ExpenseService` / `expenses` |
| EP-36 | `GET` | `/api/v1/expenses/{expense_id}` | `expenses.router.get_expense` | `OWNER, CASHIER` | Tidak | `ExpenseService` / `expenses` |
| EP-37 | `PUT` | `/api/v1/expenses/{expense_id}` | `expenses.router.update_expense` | `OWNER` | Ya | `ExpenseService` / `expenses` |
| EP-38 | `DELETE` | `/api/v1/expenses/{expense_id}` | `expenses.router.delete_expense` | `OWNER` | Ya | `ExpenseService` / `expenses` |
| EP-39 | `GET` | `/api/v1/invoices/{order_id}` | `invoices.router.get_invoice` | `OWNER, CASHIER, STAFF` | Tidak | `InvoiceService` / `orders`, `payments`, `tracking_tokens` |
| EP-40 | `GET` | `/api/v1/invoices/{order_id}/thermal` | `invoices.router.get_thermal_invoice` | `OWNER, CASHIER, STAFF` | Tidak | `InvoiceService` + `render_thermal_receipt` |
| EP-41 | `GET` | `/api/v1/invoices/{order_id}/html` | `invoices.router.get_html_invoice` | `OWNER, CASHIER, STAFF` | Tidak | `InvoiceService` + `render_html_invoice` |
| EP-42 | `GET` | `/api/v1/tracking/{token}` | `tracking.router.get_public_tracking` | Public | Tidak | `TrackingService` / `tracking_tokens`, `orders`, `payments` |
| EP-43 | `POST` | `/api/v1/tracking/{token}/cancel` | `tracking.router.cancel_public_order` | Public (selalu `403`) | Tidak | `TrackingService` / `tracking_tokens` |
| EP-44 | `POST` | `/api/v1/pickup-delivery/requests/public` | `pickup_delivery.router.create_public_pickup_request` | Public | Tidak | `PickupDeliveryService` / `customers`, `pickup_requests`, `tracking_tokens` |
| EP-45 | `GET` | `/api/v1/pickup-delivery/requests` | `pickup_delivery.router.list_pickup_requests` | `OWNER, CASHIER, STAFF` | Tidak | `PickupDeliveryService` / `pickup_requests` |
| EP-46 | `GET` | `/api/v1/pickup-delivery/requests/{pickup_id}` | `pickup_delivery.router.get_pickup_request` | `OWNER, CASHIER, STAFF` | Tidak | `PickupDeliveryService` / `pickup_requests` |
| EP-47 | `POST` | `/api/v1/pickup-delivery/requests/{pickup_id}/confirm` | `pickup_delivery.router.confirm_pickup_request` | `OWNER, CASHIER, STAFF` | Ya | `PickupDeliveryService` / `pickup_requests`, `delivery_tasks`, `delivery_status_history` |
| EP-48 | `POST` | `/api/v1/pickup-delivery/requests/{pickup_id}/reject` | `pickup_delivery.router.reject_pickup_request` | `OWNER, CASHIER, STAFF` | Ya | `PickupDeliveryService` / `pickup_requests`, `delivery_tasks` |
| EP-49 | `POST` | `/api/v1/pickup-delivery/requests/{pickup_id}/convert-order` | `pickup_delivery.router.convert_pickup_to_order` | `OWNER, CASHIER, STAFF` | Ya | `PickupDeliveryService` / `pickup_requests`, `orders`, `order_items`, `tracking_tokens` |
| EP-50 | `GET` | `/api/v1/pickup-delivery/tasks` | `pickup_delivery.router.list_delivery_tasks` | `OWNER, CASHIER, STAFF, COURIER` | Tidak | `PickupDeliveryService` / `delivery_tasks` |
| EP-51 | `POST` | `/api/v1/pickup-delivery/tasks` | `pickup_delivery.router.create_delivery_task` | `OWNER, CASHIER, STAFF` | Ya | `PickupDeliveryService` / `delivery_tasks`, `delivery_status_history` |
| EP-52 | `GET` | `/api/v1/pickup-delivery/tasks/my-tasks` | `pickup_delivery.router.get_courier_my_tasks` | Any Auth | Tidak | `PickupDeliveryService` / `delivery_tasks` |
| EP-53 | `POST` | `/api/v1/pickup-delivery/tasks/{task_id}/status` | `pickup_delivery.router.update_task_status` | Any Auth *(Bug M1-06)* | Ya | `PickupDeliveryService` / `delivery_tasks`, `pickup_requests`, `orders`, `order_handoffs` |
| EP-54 | `GET` | `/api/v1/reports/dashboard` | `reports.router.get_dashboard_summary` | `OWNER, CASHIER` | Tidak | `ReportsService` / `orders`, `payments`, `expenses` |
| EP-55 | `GET` | `/api/v1/reports/overdue` | `reports.router.get_overdue_orders` | `OWNER, CASHIER, STAFF` | Tidak | `ReportsService` / `orders`, `payments` |
| EP-56 | `GET` | `/api/v1/reports/orders` | `reports.router.get_orders_report` | `OWNER, CASHIER` | Tidak | `ReportsService` / `orders`, `payments`, `order_items` |
| EP-57 | `GET` | `/api/v1/reports/finances` | `reports.router.get_financial_report` | `OWNER` | Tidak | `ReportsService` / `orders`, `payments`, `expenses` |
| EP-58 | `GET` | `/api/v1/reports/outstanding` | `reports.router.get_outstanding_report` | `OWNER, CASHIER` | Tidak | `ReportsService` / `orders`, `payments` |
| EP-59 | `GET` | `/api/v1/reports/export/orders.csv` | `reports.router.export_orders_csv` | `OWNER, CASHIER` | Tidak | `ReportsService` + `csv_export` |
| EP-60 | `GET` | `/api/v1/reports/export/payments.csv` | `reports.router.export_payments_csv` | `OWNER` | Tidak | `ReportsService` + `csv_export` |
| EP-61 | `GET` | `/api/v1/reports/export/expenses.csv` | `reports.router.export_expenses_csv` | `OWNER` | Tidak | `ReportsService` + `csv_export` |

---

## 09. Request-to-Response Lifecycle

```mermaid
sequenceDiagram
    participant C as Client
    participant MW as Middleware (CORS/RequestId/Security)
    participant Auth as Auth Dependencies (Session + CSRF + Role)
    participant R as FastAPI Router
    participant S as Service + Domain
    participant DB as PostgreSQL 17

    C->>MW: HTTP Request + Cookie(session_id) + X-CSRF-Token
    MW->>Auth: Attach X-Request-ID
    Auth->>DB: SELECT user_sessions JOIN users (hash lookup)
    Auth->>DB: UPDATE last_activity_at + COMMIT
    Auth->>Auth: Verify X-CSRF-Token & User.role
    Auth->>R: Validated User + Session
    R->>S: Call Service Method
    S->>DB: Query / Row Lock / Insert / Update
    S->>DB: db.commit()
    S-->>R: Domain / ORM Result
    R-->>MW: StandardResponse(data, meta, request_id)
    MW-->>C: HTTP 200/201 + Security Headers
```

---

## 10. Database Schema & Entity Relationships

### 10.1 Inventaris 20 Tabel PostgreSQL 17 (`laundry_dev`)
Seluruh 19 entitas kanonikal BSD + `alembic_version` terpasang di PostgreSQL 17:

| Tabel | PK | FK Utama | Constraints / Indexes Penting | Dipakai Oleh |
| :--- | :--- | :--- | :--- | :--- |
| `businesses` | `id (UUID)` | — | — | Semua modul (tenant root) |
| `business_settings` | `id (UUID)` | `business_id` (`CASCADE`), `updated_by` | `UQ(business_id)` | `businesses` |
| `users` | `id (UUID)` | `business_id` (`RESTRICT`) | `UQ(business_id, username)` | `auth`, `users`, `audit` |
| `user_sessions` | `id (UUID)` | `user_id` (`CASCADE`) | `UQ ix_user_sessions_session_token_hash` | `auth` |
| `customers` | `id (UUID)` | `business_id` (`RESTRICT`) | Non-unique `ix_customers_business_phone` (D2) | `customers`, `orders`, `pickup_delivery` |
| `services` | `id (UUID)` | `business_id` (`RESTRICT`) | `CK(unit_price >= 0)` | `services`, `orders` |
| `orders` | `id (UUID)` | `business_id`, `customer_id`, `created_by`, `pickup_request_id` | `UQ(order_number)`, `UQ(pickup_request_id)`, 4 CK `>= 0` | `orders`, `payments`, `reports` |
| `order_items` | `id (UUID)` | `order_id` (`CASCADE`), `service_id` (`RESTRICT`) | `quantity NUMERIC(10,3)`, `CK(quantity > 0)` | `orders`, `invoices`, `reports` |
| `order_status_history` | `id (UUID)` | `order_id` (`CASCADE`), `changed_by` | `ix_order_status_history_order_id` | `orders`, `tracking` |
| `order_handoffs` | `id (UUID)` | `order_id` (`CASCADE`), `delivery_task_id`, `confirmed_by_user_id` | `UQ(order_id)` | `orders`, `pickup_delivery` |
| `payments` | `id (UUID)` | `order_id` (`RESTRICT`), `verified_by` | `CK(amount > 0)` | `payments`, `reports`, `tracking` |
| `payment_voids` | `id (UUID)` | `payment_id` (`RESTRICT`), `voided_by` | `UQ(payment_id)` | `payments`, `reports` |
| `expenses` | `id (UUID)` | `business_id` (`RESTRICT`), `created_by` | `CK(amount > 0)`, `idx_expenses_business_date` | `expenses`, `reports` |
| `pickup_requests` | `id (UUID)` | `business_id` (`RESTRICT`), `customer_id` (`SET NULL`) | `UQ(request_number)` | `pickup_delivery` |
| `delivery_tasks` | `id (UUID)` | `business_id`, `pickup_request_id`, `order_id`, `courier_user_id`, `created_by` | `CK chk_delivery_tasks_type_target` | `pickup_delivery` |
| `delivery_status_history` | `id (UUID)` | `delivery_task_id` (`CASCADE`), `changed_by` | `ix_delivery_status_history_task_id` | `pickup_delivery` |
| `tracking_tokens` | `id (UUID)` | `order_id` (`CASCADE`), `pickup_request_id` (`CASCADE`), `created_by` | `CK num_nonnulls(order_id, pickup_request_id) = 1`, `UQ(token_hash)` | `tracking`, `orders`, `invoices`, `pickup_delivery` |
| `audit_logs` | `id (UUID)` | `actor_user_id` (`SET NULL`) | `ix_audit_logs_resource_created` | `audit` |
| `idempotency_records` | `id (UUID)` | — | `UQ(scope_key, operation, idempotency_key_hash)` | `idempotency`, `payments` |
| `alembic_version` | `version_num` | — | Revisi aktif: `a619c28e401b` (single head) | Alembic |

### 10.2 Rekonsiliasi Penamaan Tabel Historis
- `user_sessions` (bukan `sessions`) -> Terkonfirmasi sesuai BSD.
- `idempotency_records` (bukan `idempotency_keys`) -> Terkonfirmasi sesuai BSD.
- `delivery_status_history` -> Terpasang dan aktif digunakan.
- `invoices` -> **Tidak ada tabel `invoices`**; nota bersifat read-model dinamis dari `orders`, `order_items`, `payments`, dan `businesses`.
- `audit_logs` dan `order_handoffs` -> Terpasang dan aktif digunakan.

### 10.3 Diagram ER Ringkas

```mermaid
erDiagram
    businesses ||--o{ users : employs
    businesses ||--|| business_settings : configures
    businesses ||--o{ customers : owns
    businesses ||--o{ services : offers
    businesses ||--o{ orders : receives
    businesses ||--o{ expenses : records
    businesses ||--o{ pickup_requests : receives
    customers ||--o{ orders : places
    customers ||--o{ pickup_requests : requests
    pickup_requests ||--o| orders : converts_to
    pickup_requests ||--o{ delivery_tasks : spawns
    orders ||--|{ order_items : contains
    orders ||--|{ order_status_history : logs
    orders ||--o| order_handoffs : completes_via
    orders ||--o{ payments : collects
    orders ||--o{ tracking_tokens : exposes
    orders ||--o{ delivery_tasks : delivers_via
    payments ||--o| payment_voids : voided_by
    delivery_tasks ||--|{ delivery_status_history : logs
```

---

## 11. Business Process Analysis

Ringkasan 16 workflow inti backend berdasarkan eksekusi kode aktual:

| ID | Workflow | Endpoint Utama | Aktor | Titik Kritis / Temuan |
| :--- | :--- | :--- | :--- | :--- |
| **WF-01** | Auth & Session | `GET /auth/csrf`, `POST /auth/login`, `POST /auth/logout` | Semua User | Throttling in-memory (`BUG-M1-12`); `GET /auth/me` melakukan `db.commit()` sliding window. |
| **WF-02** | Customer Mgmt | `GET/POST /customers`, `PUT /customers/{id}` | Owner, Cashier | Mendukung shared family phone; `find_by_phone` ambil baris pertama jika duplikat. |
| **WF-03** | Service Mgmt | `GET/POST /services`, `PUT /services/{id}` | Owner (C/U), Staff (R) | Update menaikkan `version` + catat `AuditLog`; order lama aman via snapshot. |
| **WF-04** | Order Creation | `POST /orders` | Owner, Cashier | Tanpa `Idempotency-Key` (`BUG-M1-05`), `generate_order_number` rawan collision (`BUG-M1-07`). |
| **WF-05** | Operational State | `POST /orders/{id}/transition`, `POST /orders/{id}/cancel` | Staff+ (`BUG-M1-02`) | `STAFF` bisa bypass `/cancel`; lock versi non-atomik (`BUG-M1-04`). |
| **WF-06** | Payments | `POST /orders/{id}/payments` | Owner, Cashier | Row lock `with_for_update()` ada, tapi split-commit idempotency (`BUG-M1-05`). |
| **WF-07** | Payment Void | `POST /payments/{id}/void` | Owner | Non-destruktif (`payment_voids`), alasan wajib, `409` jika double void, catat `AuditLog`. |
| **WF-08** | Invoice Gen | `GET /invoices/{id}`, `/html`, `/thermal` | Owner, Cashier, Staff | Memicu pembuatan token baru setiap dibuka (`BUG-M1-11`). |
| **WF-09** | Public Tracking | `GET /tracking/{token}`, `POST /tracking/{token}/cancel` | Public | PII masking aktif, header `no-store`/`no-referrer` aktif, `/cancel` selalu `403`. |
| **WF-10** | Public Pickup | `POST /pickup-delivery/requests/public` | Public | Tidak cek `BusinessSettings.pickup_enabled` (`BUG-M1-09`), nomor `PCK` rawan race (`BUG-M1-12`). |
| **WF-11** | Pickup Confirm | `POST /pickup-delivery/requests/{id}/confirm` | Owner, Cashier, Staff | Tidak validasi `courier.role == COURIER` (`BUG-M1-08`). |
| **WF-12** | Pickup Convert | `POST /pickup-delivery/requests/{id}/convert-order` | Owner, Cashier, Staff | Tidak pakai `with_for_update()` pada `PickupRequest` (`BUG-M1-08`). |
| **WF-13** | Delivery & Handoff | `POST /pickup-delivery/tasks/{id}/status` | Any Auth (`BUG-M1-06`) | Kurir bisa menuntaskan order **belum lunas** ke `COMPLETED` (`BUG-M1-01`). |
| **WF-14** | Expenses | `GET/POST /expenses`, `PUT/DELETE /expenses/{id}` | Cashier (C/R), Owner (Full) | `DELETE` hard-delete tanpa `AuditLog`. |
| **WF-15** | Reports & CSV | `GET /reports/*`, `GET /reports/export/*.csv` | Owner, Cashier | `PACKING` vs `QC_PACKING` (`BUG-M1-03`), bug timezone WIB/UTC & N+1 (`BUG-M1-10`). |
| **WF-16** | Settings & Users | `PATCH /business`, `PATCH /settings`, `/users/*` | Owner | Pengaturan di `business_settings` belum dipakai `PricingEngine`/`OrderService`. |

---

## 12. State Machine Analysis

### 12.1 Order Operational State Machine (`orders/domain/state_machine.py`)
Status kanonikal di kode: `RECEIVED`, `QUEUED`, `WASHING`, `DRYING`, `IRONING`, `QC_PACKING`, `READY`, `COMPLETED`, `CANCELLED`.
- **Rekonsiliasi Historis:** Kode menggunakan `QC_PACKING` dan `READY` secara konsisten di `state_machine.py` dan `tracking/service.py`. Namun `reports/service.py:63` masih salah menuliskan `"PACKING"`.

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> QUEUED
    QUEUED --> WASHING
    WASHING --> DRYING
    DRYING --> IRONING : requires_ironing=True
    DRYING --> QC_PACKING
    IRONING --> QC_PACKING
    QC_PACKING --> READY
    READY --> COMPLETED : has_handoff AND is_fully_paid
    RECEIVED --> CANCELLED : reason required
    QUEUED --> CANCELLED : reason required
    WASHING --> CANCELLED : reason required
    DRYING --> CANCELLED : reason required
    IRONING --> CANCELLED : reason required
    QC_PACKING --> CANCELLED : reason required
    READY --> CANCELLED : reason required
```

### 12.2 Pickup, Delivery, dan Payment States
- **PickupRequest (`PickupStatus`):** `REQUESTED`, `CONFIRMED`, `ASSIGNED`, `PICKED_UP`, `AT_LAUNDRY`, `CONVERTED`, `REJECTED`.
- **DeliveryTask (`DeliveryTaskStatus`):** `PENDING`, `ASSIGNED`, `EN_ROUTE`, `ARRIVED`, `COMPLETED`, `FAILED`, `CANCELLED` — **belum memiliki state machine** (`pickup_delivery/state_machine.py` berukuran 0 byte).
- **PaymentStatus (Derived):** `UNPAID` (`paid == 0`), `PARTIALLY_PAID` (`0 < paid < total`), `PAID` (`paid >= total` atau `total == 0`).

---

## 13. Business Rules & Domain Invariants

### 13.1 Formula Harga (`orders/domain/pricing.py`)
- `PER_KG`: $\text{rounded} = \text{round\_half\_up}(q, 0.1)$, $\text{billable} = \max(\text{rounded}, 3.0)$, $\text{line\_total} = \text{round\_half\_up}(\text{billable} \times \text{unit\_price}, 1)$.
  - Contoh statis: $q = 1.8\text{ kg}$, harga Rp 8.000/kg $\rightarrow$ $\text{billable} = 3.0\text{ kg} \rightarrow \text{Rp } 24.000$. *(Catatan: PRD AT-04 menyebut contoh min 2 kg = Rp 16.000, sedangkan kode mengunci floor `MINIMUM_KILOAN_WEIGHT = Decimal("3.0")`)*
- `PER_ITEM`: $q$ harus bilangan bulat positif, $\text{line\_total} = q \times \text{unit\_price}$.
- $\text{total\_amount} = \sum \text{line\_total} + \text{extra\_charge\_amount} + \text{delivery\_fee\_amount}$.

### 13.2 Katalog Invarian Bisnis

| Rule ID | Modul | Aturan Bisnis | Sumber | Implementasi Kode | Kondisi Gagal | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `BR-ORD-001` | Orders | Pembulatan kiloan 0.1 kg `ROUND_HALF_UP` & floor min berat | DEC-01, DEC-02 | `pricing.py:26-56` | `MINIMUM_KILOAN_WEIGHT` hardcoded `3.0` | `DOCUMENT_MISMATCH` |
| `BR-ORD-002` | Orders | Transisi ke `COMPLETED` wajib `has_handoff` & `is_fully_paid` | BSD §33.3, DEC-12 vs PRD DEC-04 | `state_machine.py:96-106`, tapi dilewati kurir (`pickup_delivery/service.py:573`) | Kurir bypass `COMPLETED`; konflik piutang | `DECISION_REQUIRED` / `CONFIRMED_STATIC` |
| `BR-PAY-001` | Payments | Saldo = `total - SUM(verified & non-voided)`; overpayment ditolak | BSD §18.4 | `balance.py:24-55`, `payments/service.py:114` | `OverpaymentNotAllowedError` (422) | `CONFIRMED_STATIC` |
| `BR-PAY-002` | Payments | Void hanya `OWNER`, non-destruktif, alasan wajib | BSD §18.5 | `payments/router.py:100`, `service.py:152-211` | `403` / `409` jika sudah void | `CONFIRMED_STATIC` |
| `BR-TRK-001` | Tracking | Token acak 256-bit disimpan sebagai SHA-256 hash; PII di-mask | PRD §5.7, BSD §34 | `tracking/service.py:41-76` | Token salah `404`, expired/revoked `410` | `CONFIRMED_STATIC` |
| `BR-PUD-001` | Pickup | 1 `PickupRequest` maksimal dikonversi menjadi 1 `Order` | DEC-10 | `orders_pickup_request_id_key` (`UQ`) | `ValidationException` / `UniqueViolation` | `CONFIRMED_STATIC` |
| `BR-AUTH-001` | Auth | Argon2id + HttpOnly session + Double-submit CSRF + Throttle 5x | TRD, BSD | `core/security.py`, `auth/service.py` | `401` / `403` / `429` | `CONFIRMED_STATIC` |

---

## 14. Error Handling & Failure Paths

- `AppException` (`core/exceptions.py`) dipetakan seragam oleh `app_exception_handler` (`core/exception_handlers.py:22-35`) ke JSON `{"error": {"code", "message", "details"}, "request_id"}`.
- `RequestValidationError` dipetakan ke HTTP `422` (`VALIDATION_ERROR`).
- `SQLAlchemyError` dan `Exception` dipetakan ke HTTP `500` tanpa membocorkan stack trace ke klien.
- **Pola Risiko:** Setiap `UniqueViolation` atau `IntegrityError` akibat race condition (`generate_order_number`, `generate_pickup_number`, `acquire` idempotency tanpa lock, atau `convert_pickup_to_order` paralel) akan tertangkap oleh `sqlalchemy_exception_handler` dan mengembalikan **HTTP 500 `INTERNAL_ERROR`** alih-alih `409 Conflict`.

---

## 15. Authentication, RBAC & Security

### 15.1 Matriks Otorisasi Aktual Backend

| Fitur / Endpoint | `OWNER` | `CASHIER` | `STAFF` | `COURIER` | `PUBLIC` | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| Auth (`/login`, `/csrf`) | Ya | Ya | Ya | Ya | Ya | Sesuai |
| Manajemen User (`/users/*`) | Ya | Tidak | Tidak | Tidak | Tidak | Sesuai |
| Profil & Settings Bisnis (`PATCH`) | Ya | Tidak | Tidak | Tidak | Tidak | Sesuai |
| Pelanggan (`POST`, `PUT`) | Ya | Ya | Tidak | Tidak | Tidak | Sesuai |
| Katalog Layanan (`POST`, `PUT`) | Ya | Tidak | Tidak | Tidak | Tidak | Sesuai |
| Buat Pesanan (`POST /orders`) | Ya | Ya | Tidak | Tidak | Tidak | Sesuai |
| Ubah Status Order (`/transition`) | Ya | Ya | **Ya** | Tidak | Tidak | **BUG-M1-02 (`STAFF` bisa cancel/complete)** |
| Batalkan Order (`/cancel`) | Ya | Ya | Tidak | Tidak | Tidak | Sesuai |
| Catat Pembayaran (`/payments`) | Ya | Ya | Tidak | Tidak | Tidak | Sesuai |
| Void Pembayaran (`/void`) | Ya | Tidak | Tidak | Tidak | Tidak | Sesuai |
| Update Tugas Kurir (`/tasks/{id}/status`) | **Ya** | **Ya** | **Ya** | **Semua Kurir** | Tidak | **BUG-M1-06 (Tanpa cek ownership/role)** |
| Laporan Keuangan & Export CSV Keuangan | Ya | Tidak | Tidak | Tidak | Tidak | Sesuai |
| Public Tracking (`GET /tracking/{token}`) | Ya | Ya | Ya | Ya | Ya | Sesuai (PII masked) |

### 15.2 Temuan Keamanan
- **Terpenuhi Baik:** Argon2id 64MB, SHA-256 hash untuk session & tracking token, `hmac.compare_digest` untuk CSRF, redaksi `SENSITIVE_KEYS` pada `AuditService`, isolasi multi-tenant (`business_id == current_user.business_id`) pada query utama, dan sanitasi CSV injection (`CWE-1236`).
- **Risiko / Defect Terkonfirmasi:** `BUG-M1-02` (Broken Access Control pada `transition_order_status`), `BUG-M1-06` (IDOR antar-kurir pada `update_task_status`), dan `BUG-M1-12` (in-memory rate limit mudah dilewati di multi-worker).

---

## 16. Transaction, Concurrency & Idempotency

| Skenario Konkurensi | Mekanisme Saat Ini | Celah yang Ditemukan |
| :--- | :--- | :--- |
| 1. Dua kasir ubah status order bersamaan | Cek `order.version != expected_version` di Python | **Tidak aman (`BUG-M1-04`):** Tanpa `with_for_update()` dan tanpa `WHERE version = expected_version` di SQL. |
| 2. Dua kasir catat pembayaran bersamaan | `select(Order)...with_for_update()` | **Aman di PostgreSQL**, namun **tidak teruji nyata** karena test konkurensi berjalan di SQLite (`StaticPool`). |
| 3. Klik simpan order 2x (`POST /orders`) | Tidak ada `Idempotency-Key` | **Tidak aman (`BUG-M1-05`):** Menghasilkan 2 order duplikat. |
| 4. Crash setelah commit payment sebelum complete idempotency | 2 kali `db.commit()` (`payments/service.py:134, 147`) | **Tidak aman (`BUG-M1-05`):** Retry akan mendapat `409 CONCURRENT_REQUEST_IN_FLIGHT`. |
| 5. Konversi pickup jadi order 2x paralel | Cek status di Python + `UQ(pickup_request_id)` | **Parsial (`BUG-M1-08`):** Tanpa `with_for_update()`, request kedua error HTTP 500 `IntegrityError`. |
| 6. Pembuatan nomor order/pickup paralel | `SELECT MAX(...)` tanpa lock | **Tidak aman (`BUG-M1-07`):** Berpotensi HTTP 500 `UniqueViolation`. |

---

## 17. Bug & Logic Defect Register

| Bug ID | Severity | Klasifikasi | Modul & Lokasi | Ringkasan Defect & Root Cause | Dampak Bisnis |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **BUG-M1-01** | **P1** | `CONFIRMED_STATIC` | `pickup_delivery/service.py:572-583` | Kurir menyelesaikan tugas `DELIVERY` memaksa `order.operational_status = "COMPLETED"` tanpa `OrderStateMachine`, tanpa cek `is_fully_paid`, tanpa `completed_at`, dan tanpa `AuditLog`. | Pesanan belum lunas bisa selesai; laporan & audit log korup. |
| **BUG-M1-02** | **P1** | `CONFIRMED_STATIC` | `orders/router.py:152-174` | `POST /orders/{id}/transition` mengizinkan `STAFF` (`require_staff_or_above`) untuk `CANCELLED` & `COMPLETED`, mem-bypass pembatasan `/cancel`. | Staf produksi bisa membatalkan/menyelesaikan order tanpa hak kasir/owner. |
| **BUG-M1-03** | **P1** | `CONFIRMED_STATIC` | `reports/service.py:57-64` | `active_orders_count` memfilter `"PACKING"`, bukan `"QC_PACKING"`. | Angka pesanan aktif di dashboard tidak akurat. |
| **BUG-M1-04** | **P1** | `CONFIRMED_STATIC` | `orders/service.py:262-320` | Optimistic locking dicek di memori tanpa `with_for_update()` atau `WHERE version = expected_version`. | *Lost update* pada transisi status paralel di PostgreSQL. |
| **BUG-M1-05** | **P1** | `CONFIRMED_STATIC` | `payments/service.py:134-147`, `idempotency/service.py:61-94`, `orders/router.py:86` | Split-commit idempotency di payment; `acquire()` gagal jika ada record `FAILED` atau race; `POST /orders` tanpa `Idempotency-Key`. | Retry pembayaran terjebak `409`; double submit order membuat transaksi ganda. |
| **BUG-M1-06** | **P1** | `CONFIRMED_STATIC` | `pickup_delivery/router.py:284`, `state_machine.py` (0B) | `update_task_status` memakai `get_current_user` tanpa cek kepemilikan kurir; state machine tugas kosong. | IDOR antar-kurir & transisi status tugas ilegal (`FAILED` → `COMPLETED`). |
| **BUG-M1-07** | **P2** | `CONFIRMED_STATIC` | `orders/service.py:27-47`, `pickup_delivery/service.py:35-57` | `generate_order_number` & `generate_pickup_number` memakai `MAX()` tanpa lock/sequence. | Error HTTP 500 `UniqueViolation` saat trafik kasir/publik bersamaan. |
| **BUG-M1-08** | **P2** | `CONFIRMED_STATIC` | `pickup_delivery/service.py:187, 283, 429` | `convert_pickup_to_order` tanpa `with_for_update()`; penugasan kurir tidak cek `role == COURIER` atau eksistensi user. | HTTP 500 pada konversi ganda atau FK violation saat input kurir salah. |
| **BUG-M1-09** | **P2** | `CONFIRMED_STATIC` / `DOCUMENT_MISMATCH` | `orders/domain/pricing.py:6`, `orders/service.py:119`, `pickup_delivery/router.py:105` | `MINIMUM_KILOAN_WEIGHT = 3.0` dan estimasi `24h` di-hardcode; `BusinessSettings` (`weight_precision`, `default_completion_hours`, `pickup_enabled`) diabaikan. | Pengaturan owner di UI tidak berdampak pada kalkulasi & pickup publik. |
| **BUG-M1-10** | **P2** | `CONFIRMED_STATIC` | `reports/service.py:30-38, 85, 166, 201` | `date.today()` + `UTC` menggeser hari WIB 7 jam; `completed_today` pakai `updated_at`; N+1 query `ord.payments`; tidak filter `verification_status == VERIFIED`; `now - estimated_completion_at` rawan crash naive datetime. | Laporan harian meleset di pagi hari WIB (00:00–07:00) dan lambat saat data besar. |
| **BUG-M1-11** | **P2** | `CONFIRMED_STATIC` | `tracking/service.py:102-125` | `get_or_create_order_token` selalu menyisipkan token baru meski token aktif sudah ada tanpa mencabut yang lama. | Pertumbuhan baris `tracking_tokens` berlebih setiap nota dibuka. |
| **BUG-M1-12** | **P3** | `CONFIRMED_STATIC` | `auth/service.py:21`, 24 file 0-byte | Login throttle in-memory; 24 file kosong (`dashboard/`, `repository.py`, `workflows/`) tersisa di codebase. | Throttle tidak konsisten di multi-worker; membingungkan developer baru. |

---

## 18. Existing Backend Test Audit

Total test terkoleksi (`pytest --collect-only -q tests/`): **124 tests** di 36 file.

| Kategori | File | Jumlah Test | Database Target | Temuan Kualitas & Kelemahan |
| :--- | :--- | :---: | :--- | :--- |
| **Unit** | `tests/unit/*.py` (6 file) | 26 | None / SQLite (`seed`) | `test_order_state_machine.py` & `test_state_machine.py` tumpang tindih; `test_pricing.py` hanya menguji floor `3.0 kg` mengikuti hardcoded bug. |
| **Security** | `tests/security/*.py` (7 file) | 22 | SQLite in-memory | Tidak menguji IDOR antar-kurir (`BUG-M1-06`) maupun bypass `STAFF` pada `/transition` (`BUG-M1-02`). |
| **API / Feature** | `tests/api/*.py` (13 file, incl. `test_prd_acceptance.py`) | 51 | SQLite in-memory | `test_prd_acceptance.py` (30 test): `test_at_26` menguji idempotency pada **payment**, bukan **order creation**; banyak test hanya mengecek happy path. |
| **Integration** | `tests/integration/*.py` (5 file) | 12 | 4 file SQLite, 1 file PG (`7` test) + 1 file PG dump (`1` test) | `test_orders.py`, `test_payments.py`, `test_pickup_conversion.py` berjalan di SQLite, bukan PostgreSQL nyata. |
| **Concurrency** | `tests/concurrency/*.py` (2 file) | 3 | SQLite in-memory (`StaticPool`) | **Kelemahan kritis:** Row lock (`with_for_update`) adalah no-op di SQLite sehingga konkurensi nyata di PostgreSQL belum teruji. |
| **Resilience** | `tests/resilience/test_resilience.py` | 3 | SQLite + `patch` | Memakai `unittest.mock.patch` pada `AuthService.authenticate_user`. |
| **Contract** | `tests/contract/test_openapi_contract.py` | 2 | In-memory | Memeriksa kesesuaian rute OpenAPI. |
| **Performance** | `tests/performance/test_load_and_stress.py` | 5 | SQLite in-memory | Mengukur latency `TestClient` in-process, bukan throughput PostgreSQL + Uvicorn nyata. |

---

## 19. Unit Test Blueprint

| Proposed ID | Modul | Target Symbol | Skenario | Input | Expected Result | Mock | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `UT-ORD-01` | Orders | `PricingEngine.calculate_line_item` | Batas pembulatan 0.1 kg (`HALF_UP`) | `1.04`, `1.05`, `3.24`, `3.25` | `3.0` (floor), `3.0`, `3.2`, `3.3` | None | P0 |
| `UT-ORD-02` | Orders | `PricingEngine.calculate_line_item` | Kuantitas `PER_ITEM` pecahan / nol / negatif | `1.5`, `0`, `-2` | `ValueError` | None | P0 |
| `UT-ORD-03` | Orders | `PricingEngine.calculate_order` | Kombinasi kiloan + satuan + extra/delivery negatif | Items valid + `extra=-1` | `ValueError` pada biaya negatif | None | P0 |
| `UT-ORD-04` | Orders | `OrderStateMachine.validate_transition` | `COMPLETED` tanpa handoff / belum lunas | `has_handoff=False` / `is_fully_paid=False` | `BusinessInvariantException` | None | P0 |
| `UT-PAY-01` | Payments | `calculate_payment_balance` | Gabungan payment `VERIFIED`, `PENDING`, dan `is_voided` | 2 verified + 1 voided | Hanya `VERIFIED` non-void yang dihitung | None | P0 |
| `UT-TRK-01` | Tracking | `mask_customer_name`, `mask_phone_number` | Nama 1 kata, 2 huruf, multi-kata, telepon pendek | `"A"`, `"Ab"`, `"+6281234567890"` | Masking konsisten tanpa error index | None | P1 |
| `UT-DEL-01` | PickupDelivery | `DeliveryTaskStateMachine` *(usulan)* | Transisi tugas `PENDING → ASSIGNED → EN_ROUTE → ARRIVED → COMPLETED`, `FAILED → ASSIGNED` | Matriks transisi valid & ilegal | Tolak lompatan `FAILED → COMPLETED` | None | P1 |
| `UT-CSV-01` | Reports | `sanitize_csv_cell` | Payload formula injection (`=`, `+`, `-`, `@`, `\t`) | `"=CMD(...)"`, `"+6281"` | Diawali apostrof `'` (`'=CMD(...)`) | None | P1 |
| `UT-AUTH-01` | Auth | `AuthService._ensure_utc` & expiry | Naive datetime vs aware UTC | Naive & aware datetime | Perbandingan aman tanpa `TypeError` | None | P1 |

---

## 20. Integration Test Blueprint

Semua integration test pada M4 **wajib** menargetkan **PostgreSQL test database terisolasi** (`laundry_test`), bukan SQLite.

| Proposed ID | Modul | Tabel Database | Setup | Aksi | Expected DB State | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `IT-ORD-01` | Orders | `orders`, `order_items` | Seed bisnis, user, customer, service | 2 koneksi paralel panggil `transition_status` dgn `expected_version=1` | 1 sukses (`version=2`), 1 ditolak `409 VERSION_CONFLICT` (**Uji `BUG-M1-04`**) | P0 |
| `IT-ORD-02` | Orders | `orders` | Seed bisnis | 5 thread paralel panggil `create_order` pada tanggal sama | 5 order unik `ORD-YYYYMMDD-0001..0005` tanpa `UniqueViolation` (**Uji `BUG-M1-07`**) | P0 |
| `IT-PAY-01` | Payments | `orders`, `payments`, `idempotency_records` | Order Rp 50.000 | 2 koneksi paralel bayar Rp 30.000 dengan row lock | Total bayar `<= 50.000`, kedua tidak tembus overpayment | P0 |
| `IT-PAY-02` | Payments | `payments`, `idempotency_records` | Record idempotency `FAILED` / `PROCESSING` | Retry request dengan `Idempotency-Key` sama | Penanganan deterministik tanpa `500 IntegrityError` (**Uji `BUG-M1-05`**) | P0 |
| `IT-PUD-01` | PickupDelivery | `pickup_requests`, `orders`, `tracking_tokens` | Pickup status `AT_LAUNDRY` | 2 request paralel panggil `convert_pickup_to_order` | Tepat 1 `Order` tercipta, request ke-2 dapat `409/422` (**Uji `BUG-M1-08`**) | P0 |
| `IT-PUD-02` | PickupDelivery, Orders | `delivery_tasks`, `orders`, `order_handoffs` | Order `READY` saldo belum lunas (`remaining > 0`) | Kurir tandai tugas `DELIVERY` menjadi `COMPLETED` | Ditolak sebelum lunas / konsisten dengan keputusan D1 (**Uji `BUG-M1-01`**) | P0 |
| `IT-REP-01` | Reports | `orders`, `payments`, `payment_voids`, `expenses` | Order `QC_PACKING`, order jam `01:00 WIB`, payment void | Panggil `get_dashboard_summary` & `get_financial_report` | `QC_PACKING` terhitung aktif (**Uji `BUG-M1-03`**); WIB boundary akurat (**Uji `BUG-M1-10`**) | P1 |

---

## 21. Feature Test Blueprint

| Proposed ID | PRD Ref | Endpoint | Aktor | Request & Precondition | Expected Response & Side Effects | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| `FT-ORD-01` | PRD §5.2 | `POST /orders` | `CASHIER` | Header `Idempotency-Key` dikirim 2x dengan payload sama | Hanya 1 order tercipta (**Uji `BUG-M1-05`**) | P0 |
| `FT-ORD-02` | PRD §4.2, §5.2 | `POST /orders/{id}/transition` | `STAFF` | `STAFF` kirim `to_status: "CANCELLED"` atau `"COMPLETED"` | `403 Forbidden` (**Uji `BUG-M1-02`**) | P0 |
| `FT-PUD-01` | PRD §5.4 | `POST /pickup-delivery/tasks/{id}/status` | `COURIER` B | Tugas dimiliki `COURIER` A, `COURIER` B mencoba ubah status | `403 Forbidden` (**Uji `BUG-M1-06`**) | P0 |
| `FT-PUD-02` | PRD §5.8, §5.4 | `POST /pickup-delivery/requests/public` | `PUBLIC` | `BusinessSettings.pickup_enabled = False` | `403/422` penolakan pickup nonaktif (**Uji `BUG-M1-09`**) | P1 |
| `FT-SET-01` | PRD §5.8 | `PATCH /settings` → `POST /orders` | `OWNER`, `CASHIER` | Owner ubah `default_completion_hours = 72`, kasir buat order tanpa `estimated_completion_at` | Estimasi order mengikuti `72` jam (**Uji `BUG-M1-09`**) | P1 |
| `FT-UI-NA` | PRD §3.1 | Frontend-only | — | Responsive layout, bottom nav, print CSS | `NOT_APPLICABLE_TO_BACKEND` | — |

---

## 22. Backend End-to-End Test Blueprint

Target arsitektur M6: `HTTP Test Client → FastAPI App → Auth/CSRF/RBAC → Services → PostgreSQL Test DB` (tanpa mock pada service/DB).

| Journey ID | Skenario Bisnis | Aktor | Sequence Endpoint | Tabel Terlibat & Checkpoint DB | Priority |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **E2E-01** | Complete Walk-in Order | `CASHIER`, `STAFF`, `OWNER` | `login` → `POST /customers` → `POST /orders` → `transition` (9 tahap) → `POST /payments` → `GET /invoices/{id}` → `COMPLETED` → `GET /reports/dashboard` | `orders.version` naik, `order_handoffs` tercipta, `audit_logs` berisi `ORDER_COMPLETED` | P0 |
| **E2E-02** | Partial Payment & Settlement | `CASHIER`, `OWNER` | `POST /orders` → `POST /payments` (DP 50%) → `GET /payments` (`PARTIALLY_PAID`) → `POST /payments` (50%) → `GET /reports/finances` | `remaining_amount == 0`, `outstanding_receivables` berkurang | P0 |
| **E2E-03** | Payment Void & Reconciliation | `CASHIER`, `OWNER` | `POST /orders` → `POST /payments` → `POST /payments/{id}/void` → `GET /reports/finances` | Baris `payment_voids` tercipta, payment tetap ada, `total_cash_received` tidak menghitung nominal void | P0 |
| **E2E-04** | Pickup-to-Order Lifecycle | `PUBLIC`, `CASHIER`, `COURIER` | `POST /requests/public` → `POST /confirm` → `POST /tasks/{id}/status` (`AT_LAUNDRY`) → `POST /convert-order` | `pickup_requests.status == CONVERTED`, `orders.pickup_request_id` terisi | P0 |
| **E2E-05** | Delivery & Failed Reschedule | `CASHIER`, `COURIER` | Order `READY` → `POST /tasks` (`DELIVERY`) → `FAILED` → reschedule `ASSIGNED` → `COMPLETED` | `delivery_status_history` lengkap, `order_handoffs` tercipta, konsisten dgn pelunasan | P0 |
| **E2E-06** | Public Tracking Lifecycle | `CASHIER`, `PUBLIC` | `POST /orders` → `GET /invoices/{id}` (ambil URL) → `GET /tracking/{token}` → `transition` → `GET /tracking/{token}` → `POST /tracking/{token}/cancel` | PII ter-mask, timeline sinkron, `/cancel` selalu `403` | P0 |
| **E2E-07** | Unauthorized & Cross-Tenant | `STAFF`, `COURIER`, `CASHIER` Biz B | Akses `/reports/finances`, `/services` (PUT), `/users`, order Biz A | Semua `403`/`404`, 0 mutasi DB | P0 |
| **E2E-08** | Transaction Rollback & Recovery | `CASHIER` | `POST /orders` dengan 1 item valid + 1 item invalid → lalu retry valid | Tidak ada orphan `orders` / `order_items` di DB | P1 |
| **E2E-09** | Concurrent Payment & Order | `CASHIER` x2 | Paralel `POST /payments` & paralel `POST /transition` | Saldo akurat, `VERSION_CONFLICT` `409` pada update basi | P0 |
| **E2E-10** | Financial Reconciliation | `OWNER`, `CASHIER` | Multi-order (lunas, DP, cancelled) + void + expenses → `GET /reports/*` & `*.csv` | Angka dashboard == laporan keuangan == penjumlahan ledger DB | P0 |

---

## 23. PRD & Documentation Traceability Matrix

| Req / AT ID | Prioritas | Modul | Lokasi Kode | Workflow | Existing Test | Proposed Test | Bug Terkait | Status |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PRD §5.1` (Dashboard) | P0 | Reports | `reports/service.py:23-178` | WF-15 | `test_reports_api.py` | `IT-REP-01`, `E2E-10` | `BUG-M1-03`, `BUG-M1-10` | `CONFIRMED_DEFECT` |
| `PRD §5.2` (Order & Pricing) | P0 | Orders | `orders/service.py`, `pricing.py` | WF-04, WF-05 | `test_orders_api.py`, `test_pricing.py` | `UT-ORD-01..04`, `IT-ORD-01..02`, `FT-ORD-01..02` | `BUG-M1-02`, `04`, `05`, `07`, `09` | `CONFIRMED_DEFECT` |
| `PRD §5.3` (Customers) | P0 | Customers | `customers/service.py` | WF-02 | `test_customers_api.py` | `E2E-01` | — | `EXISTING_TEST_AVAILABLE` |
| `PRD §5.4` (Antar-Jemput) | P0 | PickupDelivery | `pickup_delivery/service.py` | WF-10..13 | `test_pickup_delivery_api.py`, `test_pickup_conversion.py` | `IT-PUD-01..02`, `FT-PUD-01..02`, `E2E-04..05` | `BUG-M1-01`, `06`, `08` | `CONFIRMED_DEFECT` |
| `PRD §5.5` (Keuangan & Void) | P0 | Payments, Expenses | `payments/service.py`, `expenses/service.py` | WF-06, WF-07, WF-14 | `test_payments_api.py`, `test_expenses_api.py` | `UT-PAY-01`, `IT-PAY-01..02`, `E2E-02..03` | `BUG-M1-05` | `PARTIAL` |
| `PRD §5.6` (Nota Digital) | P0 | Invoices | `invoices/service.py`, `pdf_renderer.py` | WF-08 | `test_invoices_api.py` | `E2E-01` | `BUG-M1-11` | `EXISTING_TEST_AVAILABLE` |
| `PRD §5.7` (Public Tracking) | P0 | Tracking | `tracking/service.py` | WF-09 | `test_tracking_api.py`, `test_tracking_access.py` | `UT-TRK-01`, `E2E-06` | `BUG-M1-11` | `EXISTING_TEST_AVAILABLE` |
| `PRD §5.8` (Pengaturan & User) | P1 | Businesses, Users | `businesses/service.py`, `users/service.py` | WF-16 | `test_rbac_and_users.py` | `FT-SET-01` | `BUG-M1-09` | `CONFIRMED_DEFECT` |
| `AT-01` s/d `AT-30` (`PRD §15.2`) | P0 | Lintas Modul | `tests/api/test_prd_acceptance.py`, `test_backup_restore.py` | WF-01..16 | `test_prd_acceptance.py` (30 test) | Direkonsiliasi ke PG nyata di M4–M6 | `AT-26` (order idempotency) | `PARTIAL` (mayoritas masih SQLite) |

---

## 24. Test Infrastructure Requirements

Untuk keluar dari ketergantungan semu terhadap SQLite in-memory pada M2–M6, infrastruktur pengujian membutuhkan:
1. **Dedicated PostgreSQL Test DB (`laundry_test`):** Terpisah total dari `laundry_dev`, skema dibangun via `alembic upgrade head`.
2. **Engine & Fixture Isolation:** Fixture `pg_session` dengan rollback transaksi per-test untuk test sekuensial, serta **commit + truncation/cleanup terisolasi** untuk test konkurensi multi-koneksi (`ThreadPoolExecutor` dengan `SessionLocal` independen).
3. **Environment Guard:** Tolak eksekusi test destruktif jika `DATABASE_URL` mengarah ke `laundry_dev` atau non-test database.
4. **Factories:** Factory berbasis domain (Business, User per role, Customer, Service, Order, Payment, PickupRequest) agar setup test bersih tanpa duplikasi boilerplate.
5. **Pytest Markers:** `@pytest.mark.unit`, `@pytest.mark.integration`, `@pytest.mark.feature`, `@pytest.mark.e2e`, `@pytest.mark.concurrency`, `@pytest.mark.postgres`.

---

## 25. Prioritized Remediation Backlog

Urutan perbaikan wajib mengikuti siklus TDD (`Reproduce → Write Failing Test → Identify Root Cause → Fix Source Code → Retest → Regression`):

1. **Gelombang 1 — Keamanan & Integritas Keuangan (P1):**
   - `BUG-M1-01` (Kurir bypass `is_fully_paid` & `OrderStateMachine` saat `DELIVERY` selesai).
   - `BUG-M1-02` (Batasi `POST /orders/{id}/transition` agar `STAFF` tidak bisa `CANCELLED`/`COMPLETED`).
   - `BUG-M1-06` (Cek kepemilikan `courier_user_id` + implementasi `DeliveryTaskStateMachine`).
   - `BUG-M1-04` (Optimistic locking atomik `UPDATE ... WHERE version = expected_version` / `with_for_update()`).
   - `BUG-M1-05` (Satukan commit idempotency payment + tangani `FAILED` + tambah `Idempotency-Key` pada `POST /orders`).
2. **Gelombang 2 — Akurasi Laporan & Konkurensi Operasional (P1–P2):**
   - `BUG-M1-03` (Ubah `"PACKING"` menjadi `"QC_PACKING"` di `ReportsService`).
   - `BUG-M1-10` (Gunakan `ZoneInfo("Asia/Jakarta")` untuk batas tanggal laporan, `Order.completed_at`, `joinedload`, & filter `VERIFIED`).
   - `BUG-M1-07` & `BUG-M1-08` (Sequence / advisory lock untuk nomor nota & pickup, serta `with_for_update()` pada konversi pickup).
   - `BUG-M1-11` (Revoke token lama atau simpan/kelola rotasi token yang bersih saat `get_or_create_order_token`).
3. **Gelombang 3 — Konfigurasi Bisnis & Kebersihan Kode (P2–P3):**
   - `BUG-M1-09` (Hubungkan `BusinessSettings` ke `PricingEngine`, `OrderService`, dan `PickupDeliveryRouter`, serta konfirmasi `DEC-04` vs `BSD §33.3` dengan Owner).
   - `BUG-M1-12` (Bersihkan 24 file scaffold 0-byte atau perjelas dokumentasi arsitektur).

---

## 26. M2–M7 Implementation Roadmap

| Milestone | Tujuan Utama | Lingkup & Target Modul | Exit Gate |
| :--- | :--- | :--- | :--- |
| **M2 — Test Planning & Infrastructure** | Menyiapkan fondasi PostgreSQL test DB (`laundry_test`), fixture multi-koneksi, guard DB, factory, dan marker pytest. | `tests/conftest.py`, factory fixtures, `pyproject.toml` markers | Fixture PG terisolasi berjalan aman tanpa menyentuh `laundry_dev`. |
| **M3 — Unit Testing** | Implementasi `UT-*`, uji batas numerik/state/masking/CSV, serta perbaikan bug domain murni. | `orders/domain`, `payments/domain`, `tracking`, `reports/csv_export`, `pickup_delivery` | Seluruh unit test hijau dan bug logika murni (`BUG-M1-03`, `09` domain) tertutup. |
| **M4 — Integration Testing** | Implementasi `IT-*` di **PostgreSQL 17 nyata**, membuktikan dan memperbaiki bug konkurensi, locking, idempotency, dan query laporan. | `orders`, `payments`, `idempotency`, `pickup_delivery`, `reports` | `BUG-M1-01`, `04`, `05`, `07`, `08`, `10`, `11` lulus regression test pada PostgreSQL nyata. |
| **M5 — Feature Testing** | Implementasi `FT-*` black-box per endpoint API, verifikasi seluruh RBAC matrix (`OWNER`/`CASHIER`/`STAFF`/`COURIER`/`PUBLIC`), skenario negatif, dan kontrak OpenAPI. | Seluruh 14 modul router aktif | `BUG-M1-02`, `06` tertutup; seluruh endpoint P0 teruji positif & negatif. |
| **M6 — Backend End-to-End Testing** | Implementasi `E2E-01` s/d `E2E-10` lintas-modul pada FastAPI + PostgreSQL nyata + rekonsiliasi saldo kas. | Lintas seluruh modul (Walk-in, DP, Void, Pickup, Delivery, Tracking, Reports) | 10/10 journey E2E backend lulus dengan verifikasi state DB di setiap checkpoint. |
| **M7 — Final Regression & Acceptance** | Penutupan sisa defect P3, full regression suite, audit keamanan ulang, dan verifikasi AT-01 s/d AT-30 pada PostgreSQL. | Seluruh `backend/tests/` | 0 defect P0/P1 terbuka, 100% test suite lulus di PostgreSQL. |

---

## 27. Context Handoff for Next AI Agent

- **Arsitektur Aktual:** Modular Monolith di `backend/app/modules/` tanpa repository layer (Service memanggil SQLAlchemy `Session` langsung). 24 file 0-byte ada di codebase (termasuk `modules/dashboard/*` dan `workflows/*`).
- **File Sumber Kritis:** `app/main.py`, `app/core/config.py`, `app/core/security.py`, `app/core/permissions.py`, `app/modules/orders/{router,service}.py`, `app/modules/orders/domain/{pricing,state_machine}.py`, `app/modules/payments/{router,service}.py`, `app/modules/pickup_delivery/{router,service}.py`, `app/modules/reports/{router,service}.py`, `app/modules/tracking/{router,service}.py`, `app/modules/idempotency/service.py`.
- **Database Aktual:** PostgreSQL 17 (`laundry_dev`), Alembic head `a619c28e401b`, 20 tabel (`19` BSD + `alembic_version`).
- **Bug Terkonfirmasi Wajib Ditangani:** `BUG-M1-01` s/d `BUG-M1-12` (lihat Bagian 17). Prioritas tertinggi pada M3–M4: `BUG-M1-01`, `BUG-M1-02`, `BUG-M1-03`, `BUG-M1-04`, `BUG-M1-05`, `BUG-M1-06`.
- **Keputusan Tertunda (`DECISION_REQUIRED`):** Konflik `PRD DEC-04` (handoff boleh piutang) vs `BSD §33.3` (handoff/COMPLETED wajib lunas), serta minimum kiloan `3.0 kg` (kode) vs `2 kg` (contoh PRD AT-04) / konfigurasi `BusinessSettings`.
- **Milestone Berikutnya yang Direkomendasikan:** **M2 — Backend Test Planning & Test Infrastructure**.

---

## 28. Analysis Limitations

1. Sesuai kebijakan **Absolute Analysis-Only Policy** pada M1, existing test suite (`pytest`) **tidak dieksekusi ulang** pada fase ini (hanya dikoleksi dengan `--collect-only` untuk inventaris 124 test dan diaudit kodenya secara statis).
2. Bukti perilaku konkurensi (`BUG-M1-04`, `BUG-M1-05`, `BUG-M1-07`, `BUG-M1-08`) berstatus `CONFIRMED_STATIC` dari pembacaan transaksi/query SQLAlchemy dan akan dibuktikan secara runtime pada M4 di atas PostgreSQL 17.
3. Penilaian performa query N+1 (`BUG-M1-10`) didasarkan pada inspeksi ORM (`all_active_orders` tanpa `joinedload`), bukan profiling beban produksi skala besar.

---

## 29. Git & Change Integrity

- **Backend source files modified:** `0`
- **Frontend source files modified:** `0`
- **Existing test files modified:** `0`
- **Migration files modified:** `0`
- **Database mutations:** `0` (hanya read-only introspection `inspect(engine)` & `SELECT version()` / `alembic_version`)
- **Laporan yang dibuat:** `1` (`task/ouput/M1-BACKEND-DEEP-ANALYSIS.md`)
- *(Catatan: Modifikasi pra-eksisting pada `task/ouput/04_ALUR_END_TO_END_DAN_TEMUAN_TEKNIS.md` sudah ada pada working tree sebelum M1 dimulai dan tidak disentuh.)*

---

## 30. Final Verdict

Seluruh 16 kelompok modul, 61 endpoint API, 20 tabel PostgreSQL 17, 16 workflow bisnis, arsitektur otorisasi & konkurensi, audit 124 test existing, serta blueprint pengujian M2–M7 telah selesai dianalisis berdasarkan source code aktual dan diverifikasi tanpa mengubah satu baris pun kode aplikasi maupun data.

**FINAL STATUS:** **`M1_BACKEND_ANALYSIS_COMPLETE_READY_FOR_TEST_PLANNING`**
