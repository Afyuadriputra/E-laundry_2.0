# M9 — E-LAUNDRY 2.0 FINAL BUG REMEDIATION & LOCAL FULL-STACK ACCEPTANCE

**Final Status:** **`M9_FULLSTACK_LOCAL_VERIFIED_WITH_PENDING_DECISIONS`**  
**Methodology:** CodeGraph-First, Skill-Driven, TDD (RED → GREEN → REFACTOR)  
**Environment:** Windows Local Dev, PostgreSQL 17 (`laundry_test` isolated), FastAPI/Uvicorn, React 19 + Vite Production Build (`vite preview`)  

---

## 1. Baseline
- **M8 Handoff:** `M8_FRONTEND_INTEGRATION_PARTIAL_BACKEND_FIX_REQUIRED` (`187` backend pytest, `53` Vitest, `17` mocked Playwright, `7` full-stack Playwright, `BUG-BE-01` terbuka).
- **M9 Revalidation:** `BUG-BE-01` direproduksi pada `backend/app/modules/tracking/service.py`; ditemukan pula 2 bug nyata full-stack di frontend (`AT_LAUNDRY` pickup conversion di `DeliveryPage` & missing `order_id` di modal buat tugas antar) serta celah pickup-to-order tracking continuity, shared phone customer resolution, `USER_UPDATED`/`EXPENSE_UPDATED`/`EXPENSE_DELETED` audit logs, dan `delivery_enabled` check.

---

## 2. Skills & CodeGraph Usage
- **Skills:** `.agents/skills/tdd/SKILL.md`, `fastapi/SKILL.md`, `security-audit/SKILL.md`, `antislop-code/SKILL.md`, `ponytail-audit/SKILL.md`, `ponytail-review/SKILL.md`.
- **CodeGraph:** `codegraph_explore` digunakan untuk memetakan `TrackingToken`, `get_or_create_order_token`, `resolve_tracking_token`, `get_invoice_for_order`, serta caller/callee pada `PickupDeliveryService` dan `OrdersService`.

---

## 3. M9.1–M9.7 Master Checklist
- [x] `M9.1` — Baseline Revalidation & Isolation Check (`laundry_test` guard, M8 handoff, CodeGraph) — `PASS`
- [x] `M9.2` — Fix `BUG-BE-01` Tracking Token Lifecycle & `M9-TRK-01..13` — `PASS`
- [x] `M9.3` — Close Full-Stack E2E Gaps (`FS-E2E-06/08/09/10/14`) & M1 Gaps (shared phone, audit logs, `delivery_enabled`, `AT_LAUNDRY`, `order_id` task modal) — `PASS`
- [x] `M9.4` — Financial Dashboard Final Verification (`BUG-USER-01` tanpa manual `page.reload()` + `page.reload()` persistence) — `PASS`
- [x] `M9.5` — Browser Matrix (Chromium `PASS`, Firefox/WebKit `NOT_VERIFIED`), 8 Responsive Viewports (`320..1440px`), & Accessibility Checks — `PASS` *(dengan keterbatasan Firefox/WebKit)*
- [x] `M9.6` — Requirement Traceability & `AT-01..AT-30` Reconciliation — `PASS`
- [x] `M9.7` — Final Full-Stack Regression on Production Build (`vite preview`), Ruff, Mypy, ESLint, TypeScript, Vitest, Playwright, & Pytest — `PASS`

---

## 4. BUG-BE-01 Root Cause & Fix
- **Root Cause:** `TrackingService.get_or_create_order_token` di `backend/app/modules/tracking/service.py` sebelumnya mencabut `TrackingToken` aktif (`existing.revoked_at = now`) dan membuat token baru setiap kali `InvoiceService.get_invoice_for_order` dipanggil (`GET /invoices/{id}`, `/html`, `/thermal`), sehingga mencetak/membuka ulang nota menghanguskan link WhatsApp yang sudah dikirim ke pelanggan.
- **Fix:**
  1. Menambahkan derivasi token kriptografis deterministik per-record `_derive_token_for_id(token_id)` berbasis `HMAC-SHA256(settings.SESSION_SECRET, f"elaundry:tracking:{token_id}")` (256-bit, URL-safe, tanpa menyimpan raw token plaintext di DB).
  2. `get_or_create_order_token` mengembalikan token aktif yang masih berlaku tanpa mencabut atau membuat baris baru di DB (0 token proliferation).
  3. Memisahkan `rotate_order_token` untuk rotasi eksplisit yang mencabut token lama.
  4. Melengkapi `get_public_tracking_data` untuk `PICKUP_REQUEST` dan transisi mulus ke `ORDER` setelah pickup dikonversi (`Order.pickup_request_id == pickup.id`).
- **Rekonsiliasi `IT-TRK-01`:** `test_it_trk_01_token_rotation_revokes_previous_active_token` di `backend/tests/integration/test_m4_postgres_integration.py` diperbarui untuk memverifikasi idempotensi `get_or_create_order_token` sekaligus pencabutan eksplisit via `rotate_order_token`.

---

## 5. Tracking Security Design
- **Penyimpanan:** Hanya `token_hash` (SHA-256 hex) yang disimpan pada `tracking_tokens.token_hash`; raw token **tidak pernah** disimpan plaintext di database.
- **Entropi & Keterkaitan Secret:** Raw token diturunkan dengan `HMAC-SHA256` menggunakan `settings.SESSION_SECRET` dan `token_record.id` (`uuid4`), diverifikasi dengan `hmac.compare_digest`.
- **Expiration & Revocation:** `expires_at` (90 hari) dan `revoked_at` tetap ditegakkan di `resolve_tracking_token` (`GoneException` -> `410`).
- **Read-Only & Privacy:** Public tracking tetap read-only (`POST /tracking/{token}/cancel` -> `403`), PII disamarkan (`mask_customer_name`, `mask_phone_number`), dan tidak ada token sensitif yang dicatat di log.

---

## 6. Individual Missing E2E & M9 Gap Scenarios
- `M9-TRK-01..10`: `test_m9_trk_01_to_06_invoice_reads_and_prints_preserve_active_token` & `test_m9_trk_07_to_10_revoked_expired_invalid_and_isolation` (`backend/tests/integration/test_m9_tracking_and_gaps.py`) — **PASS** (`laundry_test`).
- `M9-TRK-11`: `test_m9_trk_11_pickup_to_order_tracking_continuity` (backend) + `FS-E2E-08 & M9-TRK-11` (`m8-fullstack-e2e.spec.ts`) — **PASS**.
- `M9-TRK-12`: `FS-E2E-10` membuka `InvoiceModal`, mengakses `/api/v1/invoices/{id}/html` dan `/thermal`, lalu membuka link tracking lama di tab publik — **PASS**.
- `M9-GAP-01..03`: `test_m9_gaps_shared_phone_audit_logs_and_delivery_enabled` (shared phone identity isolation, `USER_UPDATED`, `EXPENSE_UPDATED`, `EXPENSE_DELETED`, `delivery_enabled=False`) — **PASS**.
- `FS-E2E-06 & FS-E2E-14`: Controlled `route.abort('timedout')` pada request pertama + retry aman dengan `Idempotency-Key` identik -> tepat 1 order tersimpan — **PASS**.
- `FS-E2E-09`: Paid `READY` order -> buat `DELIVERY` task -> Kurir `FAILED` -> Admin `Jadwalkan Ulang` -> Kurir `COMPLETED` — **PASS**.

---

## 7. Financial Dashboard Evidence (`BUG-USER-01`)
Dieksekusi tanpa `page.reload()` di antara checkpoint, lalu `page.reload()` di akhir (`FS-E2E-02, FS-E2E-03 & FS-E2E-04`):
- Kas awal: `Rp 100.000`, Piutang: `Rp 0`
- Order baru `Rp 50.000`: `cash_received_period = 100.000`, `outstanding_receivables = 50.000`
- DP `Rp 20.000`: `cash_received_period = 120.000`, `outstanding_receivables = 30.000`
- Status `READY`: `cash_received_period = 120.000`, `outstanding_receivables = 30.000`
- Pelunasan `Rp 30.000`: `cash_received_period = 150.000`, `outstanding_receivables = 0`
- `COMPLETED` + `page.reload()`: `cash_received_period = 150.000`, `outstanding_receivables = 0`
- **Status `BUG-USER-01`:** **`FULL_STACK_CLOSED`**.

---

## 8. Requirement Traceability
Seluruh modul PRD (`PRD §5.1` Dashboard, `§5.2` Orders/Pricing, `§5.3` Customers, `§5.4` Pickup/Delivery `PUD-01..10`, `§5.5` Payments/Void/Expenses, `§5.6` Invoices, `§5.7` Public Tracking, `§5.8` Settings/Users) terpetakan ke endpoint OpenAPI aktual dan lulus pada suite unit, integration, contract, dan real browser E2E.

---

## 9. AT-01–AT-30 Reconciliation
- **Backend Automated (`AT-01..AT-30`):** `tests/api/test_prd_acceptance.py` & `tests/integration/test_backup_restore.py` (`AT-30` `pg_dump` + restore) — **PASS** dalam `191/191` Pytest.
- **Full-Stack Browser Verified:** `AT-01..AT-10`, `AT-13..AT-15`, `AT-25` (`VERSION_CONFLICT`), `AT-26` (`Idempotency-Key`), `AT-27` (controlled network abort + recovery), `AT-28` (`FAILED` delivery reschedule) — **PASS** di `m8-fullstack-e2e.spec.ts` atas production build `vite preview`.

---

## 10. Browser Matrix
- **Chromium (`Desktop Chrome`):** **PASS** (`8/8` production-build full-stack E2E + `17/17` mocked Playwright E2E + `8` viewports `320, 360, 375, 390, 430, 768, 1024, 1440 px`).
- **Firefox:** **`NOT_VERIFIED`** (`firefox-15xx` binary untuk Playwright `1.64.1` tidak terpasang).
- **WebKit:** **`NOT_VERIFIED`** (`webkit-2370` binary untuk Playwright `1.64.1` tidak terpasang).

---

## 11. Backend & Frontend Test Results (Post-Final-Edit)
- **Backend Pytest (`.\.venv\Scripts\python.exe -m pytest tests/ -q`):** **`191 passed, 0 failed, 0 skipped, 1 warning in 139.10s`** (`laundry_test`)
- **Backend Ruff (`.\.venv\Scripts\python.exe -m ruff check app tests`):** **`All checks passed!`**
- **Backend Mypy (`.\.venv\Scripts\python.exe -m mypy app`):** **`Success: no issues found in 139 source files`**
- **Frontend ESLint (`npm run lint`):** **`PASS` (`0` errors, `0` warnings)**
- **Frontend Build (`npm run build`):** **`PASS` (`dist/assets/index-Cr83mT0f.js 458.92 kB`, `gzip: 112.41 kB`)**
- **Frontend Vitest (`npm test`):** **`5 files, 53 passed, 0 failed, 0 skipped`**
- **Frontend Mocked Playwright (`e2e/m2..m7, task9`):** **`17 passed, 0 failed (12.8s)`**
- **Real Full-Stack Production-Build Playwright (`backend/tests/e2e/run_fullstack_e2e.py`):** **`8 passed, 0 failed (32.1s)`**

---

## 12. Source Code Change History (M9 Delta)
- **Backend App Modified (4):** `backend/app/modules/tracking/service.py`, `backend/app/modules/orders/service.py`, `backend/app/modules/users/service.py`, `backend/app/modules/expenses/service.py`.
- **Frontend App Modified (3):** `frontend/src/types/pickup-delivery.ts`, `frontend/src/pages/delivery/delivery-page.tsx`, `frontend/vite.config.ts`.
- **Tests Modified/Added (4):** `backend/tests/integration/test_m4_postgres_integration.py`, `backend/tests/integration/test_m9_tracking_and_gaps.py` *(new)*, `backend/tests/e2e/run_fullstack_e2e.py`, `frontend/e2e/m8-fullstack-e2e.spec.ts`.

---

## 13. Defect Register (M9)
- `BUG-BE-01` (P1): Token tracking dicabut saat baca/cetak nota (`tracking/service.py`) — **CLOSED**.
- `BUG-BE-02` (P2): Shared phone number pada inline customer creation dapat menyalahkaitkan pelanggan (`orders/service.py`) — **CLOSED**.
- `BUG-BE-03` (P2): `USER_UPDATED`, `EXPENSE_UPDATED`, `EXPENSE_DELETED` tanpa `AuditLog` (`users/service.py`, `expenses/service.py`) — **CLOSED**.
- `BUG-BE-04` (P2): `HOME_DELIVERY` tidak memeriksa `BusinessSettings.delivery_enabled` (`orders/service.py`) — **CLOSED**.
- `BUG-FE-12` (P1): `DeliveryPage` tidak menampilkan tombol `Konversi ke Pesanan` saat `pickup.status === 'AT_LAUNDRY'` (`delivery-page.tsx`) — **CLOSED**.
- `BUG-FE-13` (P1): Modal `Buat Tugas Pengantaran Baru` di `DeliveryPage` tidak memiliki pilihan `order_id` (`delivery-page.tsx`) — **CLOSED**.

---

## 14. Outstanding Business Decisions
1. **`DEC-04` vs `BSD §33.3`:** Pelunasan wajib sebelum `COMPLETED` tetap dipertahankan (`DECISION_REQUIRED`).
2. **Minimum Weight:** Default `3.0 kg` dipertahankan (`DECISION_REQUIRED`).

---

## 15. Remaining Limitations
- Cross-browser engine **Firefox** dan **WebKit** berstatus `NOT_VERIFIED` karena binary Playwright `1.64.1` tidak tersedia di host lokal.
- Pengukuran skalabilitas produksi dan audit WCAG 2.2 AA penuh dengan screen reader fisik berada di luar cakupan verifikasi lokal.

---

## 16. Reproduction Commands
```powershell
cd frontend
npm run lint
npm run build
npm test
npx playwright test e2e/m2-core-laundry.spec.ts e2e/m3-finance.spec.ts e2e/m4-tracking.spec.ts e2e/m5-delivery.spec.ts e2e/m6-reports.spec.ts e2e/m7-responsive-a11y.spec.ts e2e/task9-shell.spec.ts --reporter=list

cd ..\backend
.\.venv\Scripts\python.exe -m ruff check app tests
.\.venv\Scripts\python.exe -m mypy app
.\.venv\Scripts\python.exe -m pytest tests/ -q
.\.venv\Scripts\python.exe tests\e2e\run_fullstack_e2e.py
```

---

## 17. Git & Database Integrity
- `laundry_dev`: **0 mutasi**.
- `laundry_test`: seluruh data uji diisolasi melalui `assert_safe_test_database` dan dibersihkan setelah selesai.
- Tidak ada `git push` atau reset destruktif dilakukan.

---

## 18. Final Verdict
Seluruh defect M8 (`BUG-BE-01` + 5 defect tambahan yang ditemukan saat pengujian real full-stack M9) telah diperbaiki dan diverifikasi lulus penuh di lingkungan lokal (**191/191 Pytest**, **53/53 Vitest**, **17/17 Mocked Playwright**, **8/8 Production-Build Real Full-Stack Playwright**, **0 Ruff/Mypy/ESLint/TS errors**). Status akhir: **`M9_FULLSTACK_LOCAL_VERIFIED_WITH_PENDING_DECISIONS`**.
