# M11 — E-LAUNDRY 2.0 LIVE TRACKING EXPERIENCE
## Public Tracking UI/UX Redesign, Interactive Experience & Real-Time Status Synchronization

**Status:** `M11_COMPLETE_VERIFIED`  
**Tanggal Verifikasi:** 2026-12-08 (WIB)  
**Scope:** Public Tracking Page (`frontend/src/pages/tracking/*`, `frontend/src/services/tracking.ts`), Unit/Component/Integration Tests (Vitest), dan Real Full-Stack Playwright E2E (`laundry_test`).  
**Database Development (`laundry_dev`):** Tidak tersentuh / tetap aman berisi dataset Pekanbaru (M10).

---

## 1. Ringkasan Eksekutif & Perbaikan Defect Kritis

1. **Perbaikan Bug Status `COMPLETED`:**
   - **Root Cause Sebelumnya:** `PublicTrackingPage` menandai tahap indeks `7` (`COMPLETED`) sebagai `isCurrent` sehingga menampilkan lingkaran magenta dan lencana `"Sedang Berjalan"` meskipun pesanan sudah selesai.
   - **Perbaikan:** Dibangun state machine eksplisit (`completed | active | pending | skipped | cancelled | unknown`) pada `buildTrackingSteps()` di `frontend/src/pages/tracking/tracking-helpers.ts`. Saat `current_status === 'COMPLETED'`, seluruh tahap tercapai berstatus `completed` (centang hijau `#008B60`), jumlah tahap `active` = **0**, tidak ada lencana `"Sedang Berjalan"`, progres mencapai **100%**, dan hero menampilkan status final `Pesanan Selesai`.
2. **Manual Refresh (`Segarkan`) Tanpa Reload Halaman:**
   - Tombol `Segarkan` (`aria-label="Segarkan status pesanan"`, target sentuh `min-h-[44px]`) memanggil `trackingApi.getTrackingData(token, signal)` tanpa `window.location.reload()`, menjaga posisi scroll, tahap timeline yang sedang dibuka, serta status buka/tutup akordeon `Rincian Cucian`.
3. **Real-Time Polling, Visibility Pause, & Proteksi Konkurensi:**
   - Polling otomatis setiap `30.000 ms` dengan `AbortController` dan penghitung urutan request (`requestSeqRef`) untuk mencegah respons usang (*stale out-of-order response*) menimpa data terbaru.
   - Otomatis berhenti saat status terminal (`COMPLETED`, `CANCELLED`, `CONVERTED`, `FAILED`) atau token fatal (`404`/`410`).
   - Berhenti sementara ketika tab browser tidak aktif (`document.visibilityState === 'hidden'`) dan langsung menyegarkan saat tab kembali aktif.
   - Menerapkan *exponential backoff* terbatas (`60s`–`120s`) pada `429 RATE_LIMITED` atau gangguan jaringan sambil mempertahankan data valid yang sudah tampil melalui banner non-blokir.

---

## 2. Arsitektur File & Perubahan Kode

| File | Peran |
| :--- | :--- |
| `frontend/src/services/tracking.ts` | Menambahkan parameter opsional `signal?: AbortSignal` pada `trackingApi.getTrackingData(token, signal)` dan meneruskannya ke `apiClient`. |
| `frontend/src/pages/tracking/tracking-helpers.ts` | Helper murni untuk konfigurasi Status Hero, state machine timeline (`ORDER` & `PICKUP_REQUEST`), deteksi `IRONING` yang dilewati (`Tidak diperlukan`), kalkulasi progres `0–100%`, format kuantitas (`3,25 kg`, `2 pcs`), format waktu `Asia/Jakarta` (`WIB`), waktu relatif (`Baru saja`, `X detik/menit lalu`), estimasi selesai, klasifikasi error (`404/410` vs `429` vs `NETWORK`), dan backoff polling. |
| `frontend/src/pages/tracking/tracking-illustrations.tsx` | Ilustrasi SVG ringan untuk setiap status laundry dan penjemputan, dengan dukungan `motion-reduce:animate-none`. |
| `frontend/src/pages/tracking/public-tracking-page.tsx` | Redesign menyeluruh menggunakan token E-Laundry Vibrant (`#880078`, `#FE01D5`, `#080808`, `#176BFF`, `#008B60`, `#C00020`, `#F4F5F7`, `#FFFFFF`), grid Golden Ratio desktop (`lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)]`), skeleton loading, salin nomor pesanan, bagikan tautan (Web Share API + fallback clipboard), timeline interaktif dapat diperluas, akordeon `Rincian Cucian`, dan kartu kontak WhatsApp outlet. |
| `frontend/playwright.fullstack.config.ts` & `backend/tests/e2e/run_fullstack_e2e.py` | Menyertakan `e2e/m11-tracking-e2e.spec.ts` setelah `e2e/m8-fullstack-e2e.spec.ts` pada runner terisolasi `laundry_test`. |

---

## 3. Matriks UI/UX & Aksesibilitas yang Diterapkan

- **Tata Letak Responsif & Tanpa Overflow:** Teruji penuh pada 8 viewport (`320x568`, `360x800`, `375x812`, `390x844`, `430x932`, `768x1024`, `1024x768`, `1440x900`) dengan `overflow-x-hidden` dan `scrollWidth <= clientWidth`.
- **Target Sentuh & WCAG 2.2 AA:** Semua tombol aksi (`Segarkan`, `Salin`, `Bagikan`, item timeline, akordeon `Rincian Cucian`, CTA WhatsApp) memakai `min-h-[44px]` / `min-h-[52px]`, `aria-expanded`, `role="progressbar"`, `role="status"`, dan kontras teks `#080808` / `#880078` di atas permukaan terang.
- **Privasi & Keamanan:** Data pelanggan tetap disamarkan (`customer_name_masked`, `customer_phone_masked`) disertai catatan privasi; tidak ada regenerasi atau mutasi token dari halaman publik; kartu `Status Pembayaran` disembunyikan otomatis untuk `PICKUP_REQUEST`.

---

## 4. Cakupan Pengujian & Hasil Verifikasi Aktual

### A. Vitest (Unit, Komponen, Integrasi & Regresi M8/M9)
- `frontend/src/lib/__tests__/m11-tracking-unit.test.ts` (**TRK-UT-01..14**): **14/14 PASS**
- `frontend/src/components/__tests__/m11-tracking-components.test.tsx` (**TRK-CT-01..20**): **20/20 PASS**
- `frontend/src/lib/__tests__/m11-tracking-integration.test.tsx` (**TRK-IT-01..14**): **14/14 PASS**
- Regresi seluruh suite Vitest (`npm test`, 8 file test): **101/101 PASS**

### B. ESLint & Production TypeScript/Vite Build
- `npm run lint` (`eslint .`): **0 errors, 0 warnings**
- `npm run build` (`tsc -b && vite build`): **PASS** (`dist/assets/index-*.js` built cleanly)

### C. Real Full-Stack Playwright E2E (`laundry_test` + Uvicorn + Vite Preview)
Dijalankan melalui `backend/tests/e2e/run_fullstack_e2e.py` (PostgreSQL `laundry_test` terisolasi):
- `e2e/m8-fullstack-e2e.spec.ts` (**FS-E2E-01..14, M9-TRK-11, M9.5**): **8/8 PASS** (33.6s)
- `e2e/m11-tracking-e2e.spec.ts` (**TRK-E2E-01..08**): **7/7 PASS** (10.6s)
  - `TRK-E2E-01 & TRK-E2E-02`: Tracking order aktif, transisi via `Segarkan` tanpa reload, hingga `COMPLETED` (`100%`, `0` `"Sedang Berjalan"`, `"Status final"`).
  - `TRK-E2E-03`: Layanan tanpa setrika (`Bedcover Satuan`) menandai `IRONING` sebagai `"Tidak diperlukan"`.
  - `TRK-E2E-04`: Ekspansi detail timestamp tahap timeline dan akordeon `Rincian Cucian`.
  - `TRK-E2E-05`: Tracking `PICKUP_REQUEST` dari `/pickup` menampilkan `Progres Penjemputan` tanpa `Status Pembayaran`.
  - `TRK-E2E-06`: Token tidak valid menampilkan `"Tautan Tidak Berlaku"`.
  - `TRK-E2E-07`: Pembatalan order memperbarui tracking via `Segarkan` menjadi `Pesanan Dibatalkan` (`0%`, `"Status final"`).
  - `TRK-E2E-08`: Zero horizontal overflow di seluruh 8 viewport (`320px..1440px`).

---

## 5. Final Verdict

**`M11_PUBLIC_TRACKING_UIUX_VERIFIED_AND_ACCEPTED`** — Seluruh kebutuhan redesign UI/UX, perbaikan bug status `COMPLETED`, sinkronisasi real-time dengan `AbortController` + visibility pause + backoff, aksesibilitas mobile-first, dan regresi full-stack terverifikasi lulus tanpa merusak `laundry_dev`.
