# M10 — E-LAUNDRY 2.0 LOCAL DATABASE RESET, REALISTIC BUSINESS DATA SEEDING & USER GUIDE

**Final Status:** **`M10_REALISTIC_DEMO_ENVIRONMENT_READY_WITH_LIMITATIONS`**  
**Target Database:** PostgreSQL 17 `laundry_dev` (`localhost:5432`)  
**Seed Profile:** `standard` (`seed=20261207`, `reference_date=2026-12-07` WIB, `180` hari)  

---

## 1. M10.1–M10.20 Execution Checklist
- [x] `M10.1` — Database Environment & Safety Audit (`laundry_dev` lokal, 20 tabel, tidak ada server produksi) — `PASS`
- [x] `M10.2` — Backup `laundry_dev` & Uji Restore di `laundry_test` — `PASS` (`265,672` bytes, SHA-256 `cdd2ebbf3567c38c5b7d20aa50aeb9a187000cf13eff731f6a0ab9644396b987`)
- [x] `M10.3` — Business Profile (`Rapi Laundry Pekanbaru`, Panam, Pekanbaru, `Asia/Jakarta`, `IDR`) — `PASS`
- [x] `M10.4` — Business Settings (`pickup_enabled`, `delivery_enabled`, `default_delivery_fee=8000`, `weight_precision=1`, `HALF_UP`) — `PASS`
- [x] `M10.5` — Employees & Demo Accounts (`10` pegawai: `9` aktif lintas 4 role + `1` nonaktif) — `PASS`
- [x] `M10.6` — Laundry Service Catalog (`16` layanan: `15` aktif + `1` arsip nonaktif) — `PASS`
- [x] `M10.7` — Realistic Customers (`150` pelanggan unik Pekanbaru + 5 pasangan nomor telepon bersama) — `PASS`
- [x] `M10.8` — Historical Orders (`1.200` pesanan selama `180` hari dengan distribusi 9 status & overdue aktif) — `PASS`
- [x] `M10.9` — Payments & Financial Ledger (`1.352` pembayaran, `3` payment voids, DP/pelunasan/lunas) — `PASS`
- [x] `M10.10` — Operational Expenses (`125` transaksi selama 180 hari lintas 8 kategori) — `PASS`
- [x] `M10.11` — Pickup & Delivery (`165` pickup requests, `169` delivery tasks, `169` delivery status history) — `PASS`
- [x] `M10.12` — Invoice, Tracking (`125` derived hashed tokens) & Audit Logs — `PASS`
- [x] `M10.13` — Reusable Seeding Engine (`backend/scripts/seed_realistic_demo.py`) — `PASS`
- [x] `M10.14` — Database Integrity & Financial Reconciliation Validation — `PASS`
- [x] `M10.15` — Login & Endpoint Completeness Verification (all 10 demo accounts + dashboard + tracking) — `PASS`
- [x] `M10.16` — Dashboard & Reports Verification (`Reports API == PostgreSQL Ledger`) — `PASS`
- [x] `M10.17` — Seeder, Backend & Frontend Regressions (`193` Pytest, `53` Vitest, `17` Mocked Playwright, `8` Full-Stack E2E) — `PASS`
- [x] `M10.18` — Update `doc/guide/guide.md` (20 sections, actual URLs & demo accounts) — `PASS`
- [x] `M10.19` — Guide Verification (commands, URLs, logins, tracking link verified) — `PASS`
- [x] `M10.20` — Final Acceptance & Documentation — `PASS`

---

## 2. Database Backup & Restore Verification
- **Backup File (outside Git):** `C:\Users\M-SI\.gemini\antigravity\brain\3eef2d6d-4e31-489d-af5b-290de1ae9413\scratch\laundry_dev_pre_m10_20261207.sql`
- **Size:** `265,672` bytes
- **SHA-256:** `cdd2ebbf3567c38c5b7d20aa50aeb9a187000cf13eff731f6a0ab9644396b987`
- **Restore Rehearsal (`laundry_test`):** `businesses: 1`, `users: 5`, `customers: 47`, `services: 15`, `orders: 62`, `payments: 46`, `expenses: 16` — **100% match**.

---

## 3. 20-Table Inventory (`laundry_dev` Post-Seed)

| Table | Actual Rows | Integrity Result | Notes |
|---|---:|---|---|
| `alembic_version` | 1 | `POPULATED_VALID` | Head migration preserved |
| `businesses` | 1 | `POPULATED_VALID` | `Rapi Laundry Pekanbaru` |
| `business_settings` | 1 | `POPULATED_VALID` | `HALF_UP`, precision `1`, fee `8000` |
| `users` | 10 | `POPULATED_VALID` | 9 active (all 4 roles) + 1 inactive (`staf.hendra`) |
| `customers` | 150 | `POPULATED_VALID` | Pekanbaru synthetic addresses & 5 shared-phone pairs |
| `services` | 16 | `POPULATED_VALID` | 15 active Pekanbaru services + 1 inactive |
| `orders` | 1200 | `POPULATED_VALID` | 180-day distribution across 9 canonical statuses |
| `order_items` | 1508 | `POPULATED_VALID` | Computed via `PricingEngine.calculate_order` |
| `order_status_history` | 8766 | `POPULATED_VALID` | Chronological progression matching state machine |
| `order_handoffs` | 1095 | `POPULATED_VALID` | 1:1 with `COMPLETED` orders |
| `payments` | 1352 | `POPULATED_VALID` | Mix of `CASH`, `BANK_TRANSFER`, `QRIS_MANUAL` |
| `payment_voids` | 3 | `POPULATED_VALID` | Linked to voided payments |
| `expenses` | 125 | `POPULATED_VALID` | 180-day operational costs across 8 categories |
| `pickup_requests` | 165 | `POPULATED_VALID` | Includes `REQUESTED`, `CONFIRMED`, `ASSIGNED`, `AT_LAUNDRY`, `REJECTED`, `CONVERTED` |
| `delivery_tasks` | 169 | `POPULATED_VALID` | Assigned strictly to `COURIER` users |
| `delivery_status_history` | 169 | `POPULATED_VALID` | Coherent progression + `FAILED` examples |
| `tracking_tokens` | 125 | `POPULATED_VALID` | SHA-256 hash only; 0 plaintext tokens |
| `audit_logs` | 1 | `POPULATED_VALID` | `BUSINESS_SETTINGS_UPDATED` |
| `idempotency_records` | 0 | `EMPTY_EXPECTED` | Ephemeral; populated during API idempotent mutations |
| `user_sessions` | 0 | `EMPTY_EXPECTED` | Ephemeral; populated during real browser logins |

---

## 4. Financial Reconciliation (`laundry_dev` = Reports API)
- **180-Day Total Order Value (non-cancelled):** `Rp 95.688.900`
- **180-Day Verified Payments:** `Rp 92.921.300` (`CASH`: `33.907.400`, `QRIS_MANUAL`: `30.694.300`, `BANK_TRANSFER`: `28.319.600`)
- **Outstanding Receivables:** `Rp 2.767.600` (`92.921.300 + 2.767.600 = 95.688.900` **EXACT**)
- **180-Day Operational Expenses:** `Rp 72.295.000`
- **180-Day Net Cash Flow (`simple_cash_difference`):** `Rp 20.626.300`
- **Today (`2026-12-07` WIB) Dashboard:** `orders_count_today: 30`, `active_orders_count: 55`, `ready_orders_count: 10`, `completed_orders_today: 23`, `overdue_orders_count: 25`, `order_value_period: 2.131.000`, `cash_received_period: 2.569.700`, `expenses_period: 2.725.000`, `simple_cash_difference: -155.300`, `outstanding_receivables: 2.767.600`.

---

## 5. Verification & Regression Evidence
- **Login Smoke Test (`laundry_dev`):** 9/9 active accounts `200 OK`; inactive `staf.hendra` `403 FORBIDDEN`.
- **Tracking Demo Link (`200 OK`):** `http://localhost:5173/track/lpbhu6IDWKX1u9ckSRN2R2yOXh1z4nMVoj2R37VI3iA` (`ORD-20261207-0018`, `QUEUED`).
- **Backend Pytest (`laundry_test`):** **`193 passed, 0 failed, 0 skipped, 1 warning in 100.03s`** (termasuk `tests/integration/test_m10_seeder.py`).
- **Backend Ruff:** **`All checks passed!`**
- **Backend Mypy:** **`Success: no issues found in 139 source files`**

---

## 6. Pending Decisions & Limitations
- `DEC-04` vs `BSD §33.3` (wajib lunas sebelum `COMPLETED`) dan minimum berat `3.0 kg` tetap `DECISION_REQUIRED`.
- Browser Firefox & WebKit tetap `NOT_VERIFIED` pada host lokal (Chromium `PASS`).
