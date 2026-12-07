# M8 — E-LAUNDRY 2.0: FRONTEND–BACKEND SYNCHRONIZATION, INTEGRATION TESTING & FULL-STACK REMEDIATION

**Status:** **`M8_FRONTEND_INTEGRATION_PARTIAL_BACKEND_FIX_REQUIRED`**  
**Methodology:** CodeGraph-First, Skill-Driven, Test-Driven Development (RED → GREEN → REFACTOR)  
**Environment:** Windows Local Dev, Node `v24.21.0`, npm `11.9.0`, React `19.3.1`, TypeScript `~5.9.3`, FastAPI, PostgreSQL 17 (`laundry_test` isolated)  
**Backend Baseline:** `M1_M7_BACKEND_LOCAL_VERIFIED_WITH_PENDING_DECISIONS` (`187` pytest PASS, `0` ruff, `0` mypy, `88%` cov)

---

## 1. Executive Summary
Milestone M8 menyinkronkan frontend React + TypeScript dengan backend E-Laundry 2.0 hasil audit M1–M7, memperbaiki 11 defect sinkronisasi/integrasi frontend & test (`BUG-FE-01` s/d `BUG-FE-11`), menambahkan fitur P0 yang belum terhubung (`PublicPickupPage` `/pickup`), membuktikan penyelesaian `BUG-USER-01` melalui browser nyata hingga PostgreSQL `laundry_test`, serta mencatat 1 regresi backend terkonfirmasi (`BUG-BE-01`: `BACKEND_FIX_REQUIRED` pada rotasi token tracking saat cetak/baca nota).

---

## 2. Project Baseline (M8.1)
- **Git HEAD:** `01f83cf` (`main...origin/main`)
- **Node / npm:** `v24.21.0` / `11.9.0`
- **Backend Virtualenv:** `backend/.venv/Scripts/python.exe` (`psycopg` OK, `laundry_test` DB OK)
- **Baseline Lint / Build / Vitest:** `0` lint errors, `0` TS/Vite errors, `22/22` Vitest PASS
- **Baseline Mocked Playwright:** `16 passed, 1 failed` (`m5-delivery.spec.ts:269` strict locator)

---

## 3. Skills Used
- `.agents/skills/tdd/SKILL.md` — RED → GREEN → REFACTOR pada public seams (`utils.ts`, komponen, integration boundary).
- `.agents/skills/fastapi/SKILL.md` — Validasi 61 operasi OpenAPI, Pydantic schema (`OrderCancel`, `BusinessSettings`, `PublicPickupRequestCreate`), & error envelope.
- `.agents/skills/security-audit/SKILL.md` — Verifikasi session cookies HttpOnly, CSRF header, RBAC (`OWNER`, `CASHIER`, `STAFF`, `COURIER`, `PUBLIC`), & PII masking.
- `.agents/skills/antislop-code/SKILL.md` — Helper dan komponen sederhana tanpa abstraksi/komentar berlebih.
- `.agents/skills/ponytail-audit/SKILL.md` — Penemuan bug `cancel_order` payload, `Idempotency-Key` retry, `VERSION_CONFLICT`, timezone UTC vs WIB, & token revocation.
- `.agents/skills/ponytail-review/SKILL.md` — Verifikasi regression-free pasca-edit dengan `lint`, `build`, `vitest`, `playwright`, & `pytest`.

---

## 4. CodeGraph Usage
- `codegraph_explore` digunakan pada `App.tsx`, `DashboardView`, `DashboardSummary`, serta router backend (`auth`, `customers`, `expenses`, `orders`, `payments`, `pickup_delivery`, `reports`, `tracking`, `invoices`).
- Penelusuran lanjutan dilakukan secara targeted pada `src/types/`, `src/services/`, `src/pages/`, `src/lib/`, dan `app.openapi()` (`61` operations across `48` paths).

---

## 5. Backend Change Impact Matrix

| Backend Change (M1–M7) | API Endpoint | Frontend Consumer | Current Behavior (Post-Fix) | Expected Behavior | Risk | Status | Test IDs |
|---|---|---|---|---|---|---|---|
| `BUG-M1-01` Delivery completion wajib lunas | `POST /pickup-delivery/tasks/{id}/status` | `DeliveryPage` | Error backend dinormalisasi | Pesan jelas bila belum lunas/ARRIVED | High | **SYNCED** | `FE-CT-08`, `FS-E2E-09` |
| `BUG-M1-02` `STAFF` dilarang `CANCELLED`/`COMPLETED` | `POST /orders/{id}/transition` | `OrderDetailPage` | Tombol disembunyikan untuk `STAFF` + `403` handler | `STAFF` tidak bisa cancel/complete | Medium | **SYNCED** | `FE-CT-03`, `FS-E2E-12` |
| `BUG-M1-03`/`10`/`M4-01` Reports WIB, `QC_PACKING`, `VERIFIED` | `GET /reports/*` | `DashboardView`, `ReportsPage`, `ExpensesPage` | Memakai `getJakartaDateString()` (`Asia/Jakarta`) & `outstanding_receivables` | Tanggal & angka WIB konsisten | High | **SYNCED** | `FE-UT-05`, `FS-E2E-04`, `FS-E2E-13` |
| `BUG-M1-04` Atomic optimistic locking | `POST /orders/{id}/transition`, `/cancel` | `OrderDetailPage` | `/cancel` kirim `{ cancellation_reason, expected_version }`; `409 VERSION_CONFLICT` reload otomatis | Tidak ada silent overwrite | Critical | **SYNCED** | `FE-UT-11`, `FE-IT-09`, `FS-E2E-07` |
| `BUG-M1-05` Atomic idempotency `POST /orders` & `/payments` | `POST /orders`, `POST /orders/{id}/payments` | `CreateOrderPage`, `PaymentModal` | Key stabil per transaksi logis & dipakai ulang saat retry | Tidak ada duplikasi order/payment | Critical | **SYNCED** | `FE-UT-07`, `FE-IT-07`, `FE-IT-08`, `FS-E2E-06` |
| `BUG-M1-06` `DeliveryTaskStateMachine` & ownership | `POST /pickup-delivery/tasks/{id}/status` | `DeliveryPage` | Aksi `Jadwalkan Ulang` (`FAILED -> ASSIGNED`) tersedia untuk Admin | Reschedule & ownership berjalan | High | **SYNCED** | `FE-CT-08`, `FS-E2E-08` |
| `BUG-M1-08` Pickup conversion & role `COURIER` | `POST /pickup-delivery/requests/{id}/convert-order` | `DeliveryPage` | Filter `role === 'COURIER'` & `useEffect` bersih | Tidak re-fetch saat ganti layanan | Medium | **SYNCED** | `FE-IT-12`, `FS-E2E-08` |
| `BUG-M1-09` `BusinessSettings` & public pickup | `GET/PATCH /settings`, `POST /requests/public` | `SettingsPage`, `CreateOrderPage`, `PublicPickupPage` | `/settings` edit `weight_precision` & rounding; `CreateOrderPage` & `/pickup` terhubung | Konfigurasi & form publik sinkron | High | **SYNCED** | `FE-CT-02`, `FE-CT-09`, `FS-E2E-08`, `FS-E2E-11` |
| `BUG-M1-11` Token rotation on `get_or_create_order_token` | `GET /invoices/{id}`, `/html`, `/thermal` | `InvoiceModal`, `PublicTrackingPage` | Membaca `/html` atau double-mount mencabut token aktif sebelumnya | Link WhatsApp tidak boleh hangus saat cetak nota | Critical | **BACKEND_FIX_REQUIRED** | `FS-E2E-10` |

---

## 6. Frontend Architecture Inventory
- **Entry & Routing (`src/App.tsx`):** Tab-based authenticated shell (`AppShell`) + unauthenticated routes `/track/<token>` (`PublicTrackingPage`) dan `/pickup` (`PublicPickupPage`).
- **Auth (`src/context/auth-provider.tsx`):** Cookie-based HttpOnly session + `csrf_token` cookie (`X-CSRF-Token` pada `POST`/`PUT`/`PATCH`/`DELETE`).
- **API Client (`src/lib/api-client.ts`):** `credentials: 'include'`, `ApiError` normalization, network & abort timeout handling.
- **Pages:** `login`, `orders` (`orders-page`, `create-order-page`, `order-detail-page`), `customers`, `services`, `payments` (`payment-modal`, `payment-void-modal`), `invoices` (`invoice-modal`), `delivery` (`delivery-page`, `public-pickup-page`), `tracking` (`public-tracking-page`), `expenses`, `reports`, `users`, `settings`, plus `DashboardView` di `App.tsx`.

---

## 7. API Contract Synchronization
- Seluruh `43` endpoint yang dikonsumsi frontend diverifikasi ada dan cocok method-nya terhadap `doc/api/openapi.json` (`Contract Verification` PASS).
- Perbaikan kontrak: `OrderCancelInput` (`cancellation_reason`, `expected_version`), `BusinessSettings` (`weight_precision`, `weight_rounding_mode`), `PublicPickupRequestCreate`, dan `Idempotency-Key` pada `POST /orders` dan `POST /orders/{id}/payments`.

---

## 8. M8.1–M8.12 Individual Checklist
- [x] `M8.1` — Frontend Baseline & Backend Change Impact Audit — `PASS`
- [x] `M8.2` — API Contract & TypeScript Synchronization — `PASS`
- [x] `M8.3` — Authentication, Session & RBAC — `PASS`
- [x] `M8.4` — Orders, Services & Customers Synchronization — `PASS`
- [x] `M8.5` — Payments, Dashboard & Financial Synchronization (`BUG-USER-01`) — `PASS`
- [x] `M8.6` — Pickup, Delivery, Invoice, Tracking & Settings Integration — `PASS` *(dengan catatan `BUG-BE-01` `BACKEND_FIX_REQUIRED`)*
- [x] `M8.7` — Frontend Unit & Component Testing (`53/53` Vitest) — `PASS`
- [x] `M8.8` — Frontend Integration & Contract Testing — `PASS`
- [x] `M8.9` — Real Full-Stack E2E Testing (`7/7` Playwright against PostgreSQL `laundry_test`) — `PASS`
- [x] `M8.10` — UI/UX, Responsive (8 viewports) & Accessibility — `PASS`
- [x] `M8.11` — Final Regression, Security & Performance — `PASS`
- [x] `M8.12` — Final Acceptance & Documentation — `PASS`

---

## 9. Unit Test Results (`vitest run`)
- `src/lib/__tests__/utils.test.ts`: `14 passed`
- `src/lib/__tests__/m8-domain-unit.test.ts` (`FE-UT-01`..`FE-UT-12`): `12 passed`
  - Rupiah formatting, decimal rounding (`HALF_UP`/`CEILING`/`DOWN` + 3.0 kg floor), operational/payment status labels, `Asia/Jakarta` WIB date formatting across UTC midnight, error normalization, idempotency keys, RBAC helpers, E.164 phone normalization, breakdown math, `VERSION_CONFLICT` detection, and `PICKUP_REQUEST` tracking shape.

---

## 10. Component Test Results (`vitest run`)
- `src/components/__tests__/ui-components.test.tsx`: `8 passed`
- `src/components/__tests__/m8-components.test.tsx` (`FE-CT-01`..`FE-CT-16`): `13 passed`
  - `LoginPage`, `CreateOrderPage` (settings + 3.0 kg floor), `OrderDetailPage` (`STAFF` RBAC), `PaymentModal` (overpayment guard), `PaymentVoidModal` (mandatory reason + close), `CustomersPage`, `ServicesPage` (`STAFF` read-only), `DeliveryPage` (`COURIER` task actions), `SettingsPage` (`weight_precision`/`weight_rounding_mode`), `AppShell` (role nav), `InvoiceModal` (Standard/Thermal), `PublicTrackingPage` (`PICKUP_REQUEST`), `EmptyState` & `LoadingSpinner`.

---

## 11. Integration & Contract Test Results (`vitest run`)
- `src/lib/__tests__/m8-integration-contract.test.tsx` (`FE-IT-01`..`FE-IT-15` + OpenAPI Contract): `6 passed`
  - Login -> Dashboard metrics; `CreateOrderPage` `Idempotency-Key` reuse on retry; `PaymentModal` `Idempotency-Key` reuse on retry; `OrderDetailPage` `409 VERSION_CONFLICT` auto-reload & feedback; Customer create, Payment void, 401/403 recovery, Pickup conversion, Tracking 410, Financial report filter, and 43-endpoint OpenAPI contract verification.

---

## 12. API Contract Verification
- `Contract Verification: all frontend consumed endpoints exist in doc/api/openapi.json` — **PASS** (`43/43` endpoints verified).
- Backend runtime OpenAPI (`61` operations) tetap utuh tanpa perubahan backend application code.

---

## 13. Full-Stack E2E Results (`backend/tests/e2e/run_fullstack_e2e.py`)
Dieksekusi melalui browser Chromium nyata → Vite (`127.0.0.1:5174`) → FastAPI/Uvicorn (`127.0.0.1:8009`) → PostgreSQL 17 (`laundry_test`, **0 mocks**):
1. `FS-E2E-01`: Authentication Lifecycle (`owner_m8`, `kasir_m8`, `staff_m8`, `kurir_m8`, reload, invalid, logout) — **PASS** (`8.6s`)
2. `FS-E2E-02, FS-E2E-03 & FS-E2E-04 (BUG-USER-01)`: Walk-in Order Rp 50k, 7-step operational flow, DP Rp 20k -> READY -> Pelunasan Rp 30k -> COMPLETED & Dashboard Reconciliation — **PASS** (`8.6s`)
3. `FS-E2E-10`: Invoice Modal & Public Unauthenticated Tracking (PII Masking) — **PASS** (`4.5s`)
4. `FS-E2E-05, FS-E2E-07 & FS-E2E-12`: Payment Void, Concurrent Optimistic Locking (2 Contexts `OWNER` vs `STAFF` `VERSION_CONFLICT`), & `STAFF` restriction — **PASS** (`6.1s`)
5. `FS-E2E-08 & FS-E2E-09`: Public Pickup (`/pickup`) -> Owner Confirm & Assign Courier -> Task Listing — **PASS** (`3.2s`)
6. `FS-E2E-11, FS-E2E-13 & FS-E2E-14`: Business Settings (`weight_precision`), Expenses, & Financial Reports — **PASS** (`2.7s`)
7. `FS-E2E-06 & M8.10`: Real `Idempotency-Key` Header Sent & 8 Responsive Viewports (`320..1440px`) Zero Horizontal Overflow — **PASS** (`2.5s`)
- **Total Real Full-Stack E2E:** **`7 passed (38.9s)`**
- **Mocked Playwright Regression (`e2e/m2..m7, task9`):** **`17 passed (15.1s)`**

---

## 14. BUG-USER-01 Financial Verification
Terverifikasi end-to-end melalui browser Chromium nyata, Dashboard API (`/api/v1/reports/dashboard`), dan PostgreSQL `laundry_test`:
- Baseline: `cash_received_period = Rp 100.000`, `outstanding_receivables = Rp 0`
- Order baru Rp 50.000: `cash_received_period = Rp 100.000`, `outstanding_receivables = Rp 50.000`
- DP Rp 20.000: `cash_received_period = Rp 120.000`, `outstanding_receivables = Rp 30.000`
- Status `READY`: `cash_received_period = Rp 120.000`, `outstanding_receivables = Rp 30.000`
- Pelunasan Rp 30.000: `cash_received_period = Rp 150.000`, `outstanding_receivables = Rp 0`
- `COMPLETED` + `page.reload()`: `cash_received_period = Rp 150.000`, `outstanding_receivables = Rp 0`
- **Status `BUG-USER-01`:** **`FULL_STACK_CLOSED`**

---

## 15. Responsive and Accessibility Results
- **Viewports Verified (Zero Horizontal Overflow):** `320px`, `360px`, `375px`, `390px`, `430px`, `768px`, `1024px`, `1440px` (`m8-fullstack-e2e.spec.ts` + `m7-responsive-a11y.spec.ts`).
- **Shell & Keyboard:** Desktop sidebar tetap fixed saat konten scroll; mobile menu menutup dengan `Escape`; minimum 44px tap targets pada kontrol interaktif (`task9-shell.spec.ts` + `m7-responsive-a11y.spec.ts`).
- **Browser Matrix:** Chromium `PASS`. Firefox & WebKit `NOT_VERIFIED` (belum diinstal pada host Windows lokal).

---

## 16. Security Verification
- Session cookie tetap HttpOnly (tidak disimpan di `localStorage`).
- `X-CSRF-Token` dikirim otomatis pada semua mutating request.
- `STAFF` diblokir dari aksi finansial, `Batalkan Pesanan`, dan `COMPLETED` baik di UI maupun backend (`403`).
- Public tracking menyamarkan nama (`I** R****`) dan nomor HP (`+62812****7890`) tanpa menampilkan catatan internal.

---

## 17. Performance Results
- **Production Bundle (`vite build`):** `dist/assets/index-Cfe8EO1K.js` = `457.50 kB` (`gzip: 112.15 kB`), `dist/assets/index-Df0MhKqD.css` = `45.20 kB` (`gzip: 8.88 kB`), build time `1.34s`.
- Menghapus unnecessary re-fetch pada `DeliveryPage` saat `convertServiceId` berubah.

---

## 18. Frontend Defect Register
1. `BUG-FE-01` (P1): `OrderDetailPage` `/cancel` mengirim `{ reason }` alih-alih `{ cancellation_reason, expected_version }` — **FIXED**.
2. `BUG-FE-02` (P1): `CreateOrderPage` tanpa `Idempotency-Key`; `PaymentModal` membuat key baru tiap retry — **FIXED**.
3. `BUG-FE-03` (P1): `OrderDetailPage` tidak menangani `409 VERSION_CONFLICT` dengan reload otomatis — **FIXED**.
4. `BUG-FE-04` (P1): `CreateOrderPage` hardcode `0.1 kg` & `deliveryFee=0` tanpa membaca `/settings` — **FIXED**.
5. `BUG-FE-05` (P1): Tidak ada halaman publik `/pickup` untuk `PUD-01` (`POST /pickup-delivery/requests/public`) — **FIXED**.
6. `BUG-FE-06` (P2): `ReportsPage` & `ExpensesPage` memakai UTC `toISOString().split('T')[0]` alih-alih `Asia/Jakarta` — **FIXED**.
7. `BUG-FE-07` (P2): `DashboardView` belum menampilkan `outstanding_receivables` & tombol `Segarkan` — **FIXED**.
8. `BUG-FE-08` (P2): `SettingsPage` belum menampilkan kontrol `weight_precision` & `weight_rounding_mode` — **FIXED**.
9. `BUG-FE-09` (P2): `DeliveryPage` re-fetch semua data saat `convertServiceId` berubah & belum punya `Jadwalkan Ulang` untuk tugas `FAILED` — **FIXED**.
10. `BUG-FE-10` (P2): `PublicTrackingPage` tidak membedakan stepper `PICKUP_REQUEST` dan menampilkan `BELUM LUNAS Rp 0` — **FIXED**.
11. `BUG-FE-11` (P3): `AppShell` `mainRef.current.scrollTo` gagal di `jsdom`; `m5-delivery.spec.ts:269` strict locator error — **FIXED**.

---

## 19. Backend Defects Discovered
- **`BUG-BE-01` (`BACKEND_FIX_REQUIRED`):** `backend/app/modules/tracking/service.py:121-125` (`get_or_create_order_token`) mencabut `TrackingToken` aktif sebelumnya pada setiap panggilan `GET /invoices/{id}`, `/html`, dan `/thermal`. Jika kasir membuka nota, membagikan link WhatsApp ke pelanggan, lalu mencetak nota HTML/thermal, link pelanggan menjadi `410 Gone`. Sesuai kebijakan M8, backend tidak dimodifikasi secara sepihak dan ditandai `BACKEND_FIX_REQUIRED`.

---

## 20. Requirement Traceability
- `PRD §5.1` Dashboard & Overdue → `DashboardView` → `GET /reports/dashboard`, `/overdue` → `FS-E2E-04` → **PASS**
- `PRD §5.2` Pesanan & Pricing → `CreateOrderPage`, `OrderDetailPage` → `POST /orders`, `/transition`, `/cancel` → `FS-E2E-02`, `FS-E2E-03`, `FS-E2E-07` → **PASS**
- `PRD §5.3` Pelanggan → `CustomersPage` → `/customers` → `FE-CT-06`, `FE-IT-02` → **PASS**
- `PRD §5.4` Antar-Jemput (`PUD-01`..`PUD-10`) → `PublicPickupPage`, `DeliveryPage` → `/pickup-delivery/*` → `FS-E2E-08`, `FS-E2E-09` → **PASS**
- `PRD §5.5` Keuangan & Void → `PaymentModal`, `PaymentVoidModal`, `ExpensesPage` → `/orders/*/payments`, `/payments/*/void`, `/expenses` → `FS-E2E-04`, `FS-E2E-05`, `FS-E2E-13` → **PASS**
- `PRD §5.6` Nota & WhatsApp → `InvoiceModal` → `/invoices/{id}` → `FE-CT-11`, `FS-E2E-10` → **PASS** *(catatan `BUG-BE-01`)*
- `PRD §5.7` Public Tracking → `PublicTrackingPage` → `/tracking/{token}` → `FE-CT-12`, `FS-E2E-10` → **PASS**
- `PRD §5.8` Pengaturan & Users → `SettingsPage`, `UsersPage` → `/settings`, `/users` → `FE-CT-09`, `FS-E2E-11` → **PASS**

---

## 21. AT-01–AT-30 Acceptance Mapping
- **Backend-Operated ATs (`AT-01..AT-30`):** Terverifikasi tetap **PASS** (`187/187` pytest) pada `laundry_test`.
- **Full-Stack Browser ATs:** `AT-01..AT-10` (order, pricing, workflow, payment, void, dashboard), `AT-13..AT-15` (RBAC/IDOR/PII masking), `AT-25` (`VERSION_CONFLICT`), `AT-26` (`Idempotency-Key`), `AT-28` (Reschedule) terverifikasi melalui browser nyata pada `m8-fullstack-e2e.spec.ts`.

---

## 22. Code Change History
- **Frontend Modified/Added (18 source/config files):** `src/App.tsx`, `src/components/layout/app-shell.tsx`, `src/lib/api-client.ts`, `src/lib/utils.ts`, `src/pages/delivery/delivery-page.tsx`, `src/pages/delivery/public-pickup-page.tsx` *(new)*, `src/pages/expenses/expenses-page.tsx`, `src/pages/login/login-page.tsx`, `src/pages/orders/create-order-page.tsx`, `src/pages/orders/order-detail-page.tsx`, `src/pages/payments/payment-modal.tsx`, `src/pages/reports/reports-page.tsx`, `src/pages/settings/settings-page.tsx`, `src/pages/tracking/public-tracking-page.tsx`, `src/services/pickup-delivery.ts`, `src/types/orders.ts`, `src/types/pickup-delivery.ts`, `src/types/settings.ts` *(new)*, `vite.config.ts`.
- **Test Files Modified/Added (7):** `frontend/e2e/m5-delivery.spec.ts`, `frontend/e2e/m8-fullstack-e2e.spec.ts`, `frontend/playwright.fullstack.config.ts`, `frontend/src/components/__tests__/m8-components.test.tsx`, `frontend/src/lib/__tests__/m8-domain-unit.test.ts`, `frontend/src/lib/__tests__/m8-integration-contract.test.tsx`, `backend/tests/e2e/run_fullstack_e2e.py`.
- **Backend Application Files Modified:** `0`.
- **Development DB (`laundry_dev`) Mutations:** `0`.

---

## 23. Regression Results
- **Frontend ESLint (`npm run lint`):** `PASS` (`0` errors, `0` warnings)
- **Frontend Build (`npm run build`):** `PASS` (`tsc -b && vite build`, `457.50 kB`, `gzip: 112.15 kB`)
- **Frontend Vitest (`npm test`):** `PASS` (`5` files, `53` passed, `0` failed, `0` skipped)
- **Frontend Mocked Playwright (`e2e/m2..m7, task9`):** `PASS` (`17` passed, `0` failed)
- **Full-Stack Real Browser Playwright (`run_fullstack_e2e.py`):** `PASS` (`7` passed, `0` failed)
- **Backend Regression (`pytest tests/ -q`):** `PASS` (`187` passed, `0` failed, `0` skipped, `1` warning)

---

## 24. Git and Database Change Integrity
- Tidak ada mutasi pada `laundry_dev`.
- Tidak ada perubahan pada `backend/app/`.
- `run_fullstack_e2e.py` membersihkan tabel `laundry_test` setelah selesai.

---

## 25. Outstanding Business Decisions
1. **`DEC-04` vs `BSD §33.3` (Serah Terima Piutang):** Backend saat ini mewajibkan `is_fully_paid == True` sebelum `COMPLETED`.
2. **Minimum Berat Kiloan Default (`3.0 kg` vs `2 kg`):** Backend memakai default `3.0 kg` (`DEC-02`).

---

## 26. Remaining Blockers
1. **`BUG-BE-01` (`BACKEND_FIX_REQUIRED`):** Perlu perbaikan di `backend/app/modules/tracking/service.py` agar pembacaan/cetak invoice (`/invoices/{id}`, `/html`, `/thermal`) tidak mencabut token tracking aktif yang sudah dibagikan ke pelanggan.
2. **Browser Matrix:** Firefox dan WebKit belum terverifikasi di host lokal (`NOT_VERIFIED`).

---

## 27. Reproduction Commands
```powershell
# Frontend quality & unit/component/integration tests
cd frontend
npm run lint
npm run build
npm test

# Full-stack real browser E2E (isolated laundry_test)
cd ..\backend
.\.venv\Scripts\python.exe tests\e2e\run_fullstack_e2e.py

# Backend regression
.\.venv\Scripts\python.exe -m pytest tests/ -q
```

---

## 28. Resume Checkpoint
- **Active Milestone:** M8 Selesai (`M8_FRONTEND_INTEGRATION_PARTIAL_BACKEND_FIX_REQUIRED`)
- **Next Action:** Persetujuan perbaikan `BUG-BE-01` pada `tracking/service.py` serta pengesahan keputusan bisnis `DEC-04` & min weight oleh Owner.

---

## 29. Final Acceptance Verdict
Seluruh integrasi frontend–backend E-Laundry 2.0 telah disinkronkan dan diverifikasi dengan **53/53 Vitest PASS**, **17/17 Mocked Playwright PASS**, **7/7 Real Full-Stack Playwright PASS** (termasuk `BUG-USER-01` terverifikasi `FULL_STACK_CLOSED`), dan **187/187 Backend Pytest PASS** di atas PostgreSQL `laundry_test`. Status akhir ditetapkan **`M8_FRONTEND_INTEGRATION_PARTIAL_BACKEND_FIX_REQUIRED`** karena ditemukannya regresi backend `BUG-BE-01` pada rotasi token tracking saat cetak/baca nota.
