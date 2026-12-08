# Panduan Menjalankan dan Menggunakan Aplikasi E-Laundry 2.0

## 1. Tentang Aplikasi
**E-Laundry 2.0** adalah aplikasi manajemen operasional laundry UMKM berbasis web (mobile-first) untuk mengelola penerimaan pesanan kiloan maupun satuan, data pelanggan, proses produksi cucian, pembayaran, pengeluaran, nota digital, layanan antar-jemput, laporan keuangan, serta pelacakan status pesanan publik tanpa login.

- **Teknologi:** FastAPI + SQLAlchemy + PostgreSQL 17 (Backend) dan React 19 + TypeScript + Vite + Tailwind CSS (Frontend).
- **Identitas Usaha Demo:** **Rapi Laundry Pekanbaru** (`Jl. HR. Soebrantas No. 88, Simpang Baru, Panam, Kota Pekanbaru, Riau`, timezone `Asia/Jakarta`, mata uang `IDR`, jam operasional `08.00–21.00 WIB`).
- **Catatan Data:** Seluruh data pelanggan, pegawai, alamat, nomor telepon, dan transaksi pada lingkungan demo bersifat **sintetis/fiktif** untuk keperluan simulasi dan pengujian lokal.

---

## 2. Persyaratan Sistem
Terverifikasi pada lingkungan lokal Windows:
- **Python:** 3.12+ beserta virtual environment di `backend/.venv`
- **Node.js:** `v24.21.0`
- **npm:** `11.9.0`
- **PostgreSQL:** PostgreSQL 17 (`localhost:5432`)
- **Playwright (opsional untuk E2E):** `1.64.1` (Chromium)

---

## 3. Struktur Proyek
- `backend/` — API FastAPI, domain logic, migrasi Alembic, skrip seeder, dan pengujian Pytest.
- `frontend/` — Antarmuka React + TypeScript + Vite, unit/component tests Vitest, dan E2E Playwright.
- `scripts/` — Skrip backup dan restore PostgreSQL (`backup_postgres.ps1`, `restore_postgres.ps1`).
- `doc/` — Dokumentasi spesifikasi (`PRD.md`, `TRD.md`, `AFD.md`, `BSD.md`, `DBD.md`, `IPD.md`), kontrak OpenAPI (`doc/api/openapi.json`), dan panduan pengguna (`doc/guide/guide.md`).
- `task/ouput/` — Laporan audit, checklist pengujian, dan catatan penerimaan milestone (`M1`–`M10`).

---

## 4. Konfigurasi Database
Aplikasi menggunakan dua database PostgreSQL lokal yang terpisah:
- **`laundry_dev`**: Database development/demo utama (dikonfigurasi pada `backend/.env`).
- **`laundry_test`**: Database terisolasi khusus untuk eksekusi pengujian otomatis (`pytest` dan E2E full-stack).

**Menyiapkan / Memigrasikan Database Development:**
Pastikan service PostgreSQL 17 aktif pada port `5432` dan file `backend/.env` sudah terkonfigurasi (`DATABASE_URL` mengarah ke `laundry_dev`). Jika baru pertama kali menjalankan atau ada pembaruan skema:
```powershell
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
.\.venv\Scripts\python.exe -m alembic upgrade head
```
> **Penting:** Jangan melakukan reset database setiap kali menyalakan aplikasi. Gunakan langkah reset hanya jika memang ingin mengembalikan data demo ke kondisi awal.

---

## 5. Cara Menjalankan Backend
Buka terminal PowerShell pertama:
```powershell
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
Verifikasi backend berjalan:
- **Backend Base URL:** `http://127.0.0.1:8000`
- **Health Check:** `http://127.0.0.1:8000/api/v1/health/live` (mengembalikan status `200 OK`)
- **Swagger / OpenAPI Docs:** `http://127.0.0.1:8000/docs`

---

## 6. Cara Menjalankan Frontend
Buka terminal PowerShell kedua (biarkan terminal backend tetap menyala):
```powershell
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\frontend"
npm run dev
```
- **Frontend URL:** `http://localhost:5173`
- Vite dev server otomatis meneruskan seluruh permintaan `/api/*` ke backend `http://localhost:8000` sesuai `frontend/vite.config.ts`.

---

## 7. Cara Menjalankan Production Build Secara Lokal
Untuk menguji hasil build statis frontend secara lokal (bukan deployment publik):
```powershell
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\frontend"
npm run build
npx vite preview --host 127.0.0.1 --port 5174 --strictPort
```
Pastikan backend Uvicorn tetap aktif di `http://127.0.0.1:8000`. Mode `vite preview` menjalankan bundle produksi teroptimasi (`dist/`) sekaligus mem-proxy `/api` ke backend lokal.

---

## 8. Daftar URL dan Halaman
Antarmuka terautentikasi menggunakan **tab-based shell** (`AppShell`), bukan direct URL per menu.

| Halaman | URL atau Navigasi Aktual | Login Required | Role |
|---|---|---|---|
| **Login** | `http://localhost:5173/` | Tidak | Semua pegawai |
| **Dashboard (Ringkasan)** | Buka `http://localhost:5173/` → Login → Menu **Ringkasan** | Ya | `OWNER`, `CASHIER`, `STAFF`, `COURIER` |
| **Pesanan** | Buka URL utama → Login → Menu **Pesanan** | Ya | `OWNER`, `CASHIER`, `STAFF` |
| **Layanan** | Buka URL utama → Login → Menu **Layanan** | Ya | `OWNER` (kelola), `CASHIER`/`STAFF` (lihat) |
| **Pelanggan** | Buka URL utama → Login → Menu **Pelanggan** | Ya | `OWNER`, `CASHIER` |
| **Antar-Jemput** | Buka URL utama → Login → Menu **Antar-Jemput** | Ya | `OWNER`, `CASHIER`, `COURIER` |
| **Keuangan (Pengeluaran)** | Buka URL utama → Login → Menu **Keuangan** | Ya | `OWNER`, `CASHIER` |
| **Laporan** | Buka URL utama → Login → Menu **Laporan** | Ya | `OWNER`, `CASHIER` |
| **Pegawai** | Buka URL utama → Login → Menu **Pegawai** | Ya | `OWNER` |
| **Pengaturan** | Buka URL utama → Login → Menu **Pengaturan** | Ya | `OWNER` |
| **Permintaan Jemput Publik** | `http://localhost:5173/pickup` | **Tidak** | `PUBLIC` |
| **Tracking Pelanggan Publik** | `http://localhost:5173/track/{token}` | **Tidak** | `PUBLIC` |
| **Dokumentasi API (Swagger)** | `http://127.0.0.1:8000/docs` | Tidak | Developer/Lokal |

---

## 9. Daftar Akun Demo
Seluruh akun di bawah ini merupakan **akun sintetis khusus demo lokal** dan **wajib dihapus atau diganti sebelum deployment publik**. Pelanggan tidak memerlukan username/password karena akses pickup dan tracking menggunakan halaman publik dan token.

| Nama | Role | Username | Password Demo | Hak Akses Utama |
|---|---|---|---|---|
| **Budi Setiawan** | `OWNER` | `owner` | `Owner123!` | Akses penuh: dashboard finansial, layanan, pegawai, pengaturan, void pembayaran, laporan, operasional |
| **Rina Marlina** | `CASHIER` | `kasir.rina` | `Kasir123!` | Buat pesanan, kelola pelanggan, catat pembayaran, cetak/bagikan nota, kelola antar-jemput, laporan dasar |
| **Dimas Pratama** | `CASHIER` | `kasir.dimas` | `Kasir123!` | Sama seperti kasir |
| **Siti Rahmawati** | `STAFF` | `staf.siti` | `Staff123!` | Memproses cucian (`RECEIVED` → `QUEUED` → `WASHING` → `DRYING` → `IRONING` → `QC_PACKING` → `READY`) |
| **Andi Saputra** | `STAFF` | `staf.andi` | `Staff123!` | Sama seperti staf produksi |
| **Dewi Lestari** | `STAFF` | `staf.dewi` | `Staff123!` | Sama seperti staf produksi |
| **Fajar Ramadhan** | `STAFF` | `staf.fajar` | `Staff123!` | Sama seperti staf produksi |
| **Rizky Maulana** | `COURIER` | `kurir.rizky` | `Kurir123!` | Melihat dan memperbarui status tugas jemput/antar yang ditugaskan kepadanya |
| **Arif Hidayat** | `COURIER` | `kurir.arif` | `Kurir123!` | Sama seperti kurir |
| *Hendra Wijaya (Nonaktif)* | `STAFF` | `staf.hendra` | `Staff123!` | Contoh akun nonaktif (login ditolak `403 FORBIDDEN`) |

---

## 10. Panduan Owner
1. Login sebagai `owner` (`Owner123!`).
2. **Ringkasan:** Pantau *Uang Masuk Diterima*, *Nilai Pesanan Baru*, *Pengeluaran*, *Selisih Kas Bersih*, *Piutang Belum Lunas (Aktif)*, dan peringatan pesanan terlambat.
3. **Layanan & Pengaturan:** Buka **Layanan** untuk menambah/mengubah tarif layanan, atau **Pengaturan** untuk mengubah profil usaha, ongkir default, estimasi jam selesai, toggle pickup/delivery, serta presisi & pembulatan berat.
4. **Pegawai:** Tambah akun baru atau nonaktifkan akun mantan pegawai di menu **Pegawai**.
5. **Keuangan & Void:** Catat pengeluaran operasional di menu **Keuangan**, atau lakukan *Void* pembayaran bermasalah (wajib alasan) pada halaman detail pesanan.
6. **Laporan & Ekspor CSV:** Buka menu **Laporan**, pilih periode (*Hari Ini*, *7 Hari*, *30 Hari*), dan unduh CSV pesanan/pembayaran/pengeluaran.

---

## 11. Panduan Kasir
1. Login sebagai `kasir.rina` atau `kasir.dimas` (`Kasir123!`).
2. **Pelanggan:** Cari pelanggan berdasarkan nama/nomor HP atau tambahkan pelanggan baru di menu **Pelanggan**.
3. **Buat Pesanan:** Buka menu **Pesanan** → **Buat Pesanan Baru** → pilih pelanggan, pilih layanan kiloan/satuan, masukkan berat/jumlah, periksa kalkulasi harga (pembulatan `0.1 kg` `HALF_UP`, minimal kiloan `3.0 kg`), lalu klik **Simpan & Buat Nota**.
4. **Pembayaran & Nota:** Pada detail pesanan, klik **Catat Pembayaran** untuk menerima DP atau pelunasan (Tunai, Transfer, QRIS Manual). Klik **Nota & WhatsApp** untuk melihat nota standar/thermal 58mm, mencetak, atau menyalin tautan tracking.
5. **Serah Terima:** Saat status pesanan `READY` dan pembayaran sudah `LUNAS`, klik **Serah Terima & Selesai (COMPLETED)**.
6. **Antar-Jemput:** Konfirmasi permintaan jemput masuk, tugaskan kurir, konversi cucian berstatus `AT_LAUNDRY`/`PICKED_UP` menjadi pesanan resmi, atau jadwalkan ulang tugas pengantaran yang berstatus `FAILED`.

---

## 12. Panduan Staf Laundry
1. Login sebagai `staf.siti` (`Staff123!`).
2. Buka menu **Pesanan** dan pilih pesanan aktif.
3. Jalankan progres operasional secara berurutan: `Antrean (QUEUED)` → `Cuci (WASHING)` → `Kering (DRYING)` → `Setrika (IRONING)` *(otomatis dilewati bila layanan tanpa setrika)* → `QC & Packing (QC_PACKING)` → `Siap Ambil/Antar (READY)`.
4. **Batasan Role `STAFF`:** Staf tidak dapat mengakses menu keuangan/laporan, tidak dapat mencatat pembayaran, tidak dapat membatalkan pesanan, dan tidak dapat menandai pesanan `COMPLETED`.

---

## 13. Panduan Kurir
1. Login sebagai `kurir.rizky` atau `kurir.arif` (`Kurir123!`).
2. Buka menu **Antar-Jemput** untuk melihat daftar tugas jemput/antar yang ditugaskan ke akun kurir tersebut (terisolasi dari tugas kurir lain).
3. Perbarui progres di lapangan: **Mulai Jalan (`EN_ROUTE`)** → **Tiba di Lokasi (`ARRIVED`)** → **Selesai Dijemput** / **Serahkan ke Pelanggan (`COMPLETED`)** atau laporkan **Kendala / Gagal (`FAILED`)** dengan alasan wajib.
4. Untuk tugas `DELIVERY` yang gagal, tunggu admin/kasir melakukan **Jadwalkan Ulang** (`ASSIGNED`) sebelum melanjutkan pengantaran ulang.

---

## 14. Panduan Pelanggan
1. **Mengajukan Penjemputan Tanpa Login:** Buka `http://localhost:5173/pickup` (atau klik tautan pada halaman login), isi nama, nomor WhatsApp, alamat penjemputan, dan jadwal, lalu kirim. Sistem akan menampilkan nomor permintaan dan tombol **Pantau Status Penjemputan** (`/track/{token}`).
2. **Melacak Status Cucian:** Buka tautan tracking dari kasir/nota (`http://localhost:5173/track/{token}`).
   - Contoh tautan tracking demo lokal (valid 90 hari sejak seeding `2026-12-07`):
     `http://localhost:5173/track/lpbhu6IDWKX1u9ckSRN2R2yOXh1z4nMVoj2R37VI3iA`
   - Untuk memperoleh tautan tracking dari pesanan mana pun: login sebagai `owner`/`kasir.rina` → buka detail pesanan → klik **Nota & WhatsApp** → salin URL `/track/...` pada pratinjau thermal atau teks WhatsApp.
3. **Privasi & Read-Only:** Nama dan nomor telepon disamarkan secara otomatis; pembatalan mandiri via tautan publik dinonaktifkan (hubungi kasir melalui tombol WhatsApp yang tersedia).

---

## 15. Contoh Simulasi Transaksi Lengkap
1. Pelanggan membawa cucian **5,0 kg** dengan layanan **Cuci Setrika Reguler** (`Rp8.000/kg`).
2. Total tagihan dihitung backend: `5,0 × Rp8.000 = Rp40.000`. Status awal: `RECEIVED`, pembayaran `UNPAID`, piutang `Rp40.000`, uang masuk hari ini bertambah `Rp0`.
3. Pelanggan membayar **DP `Rp20.000`** (Tunai): uang masuk hari ini bertambah **`+Rp20.000`**, status pembayaran menjadi `DP / SEBAGIAN`, sisa piutang **`Rp20.000`**.
4. Staf memproses cucian hingga **`READY`**: uang masuk **tetap** (status operasional tidak menambah kas).
5. Pelanggan datang mengambil cucian dan melunasi **`Rp20.000`**: uang masuk bertambah **`+Rp20.000`** (total `Rp40.000`), status pembayaran menjadi **`LUNAS`**, piutang **`Rp0`**.
6. Kasir melakukan serah terima: status pesanan menjadi **`COMPLETED`** tanpa menggandakan nominal kas.

---

## 16. Cara Reset dan Mengisi Data Demo
> **Peringatan:** Opsi `--reset-and-seed --confirm-reset` akan mengosongkan seluruh tabel bisnis pada database target!

1. **Simulasi tanpa menulis ke database (`--dry-run`):**
   ```powershell
   cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
   .\.venv\Scripts\python.exe scripts\seed_realistic_demo.py --dry-run
   ```
2. **Backup database development terlebih dahulu:**
   Gunakan `pg_dump` (lihat `scripts/backup_postgres.ps1`) sebelum melakukan reset.
3. **Reset dan isi ulang dengan profile `standard` (150 pelanggan, 1.200 pesanan, 180 hari):**
   ```powershell
   .\.venv\Scripts\python.exe scripts\seed_realistic_demo.py --profile standard --reset-and-seed --confirm-reset
   ```
4. **Menggunakan profile `small` (30 pelanggan, 100 pesanan, 30 hari):**
   ```powershell
   .\.venv\Scripts\python.exe scripts\seed_realistic_demo.py --profile small --reset-and-seed --confirm-reset
   ```
5. **Restore dari file backup SQL (jika diperlukan):**
   Gunakan `psql -h localhost -p 5432 -U postgres -d laundry_dev -f <path_backup.sql>`.

---

## 17. Cara Menjalankan Pengujian
Seluruh suite pengujian otomatis berjalan terhadap database terisolasi **`laundry_test`**, bukan `laundry_dev`:

```powershell
# Backend (Pytest, Ruff, Mypy)
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
.\.venv\Scripts\python.exe -m pytest tests/ -q
.\.venv\Scripts\python.exe -m ruff check app tests scripts\seed_realistic_demo.py
.\.venv\Scripts\python.exe -m mypy app

# Frontend (ESLint, Build, Vitest, Mocked Playwright)
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\frontend"
npm run lint
npm run build
npm test
npx playwright test e2e/m2-core-laundry.spec.ts e2e/m3-finance.spec.ts e2e/m4-tracking.spec.ts e2e/m5-delivery.spec.ts e2e/m6-reports.spec.ts e2e/m7-responsive-a11y.spec.ts e2e/task9-shell.spec.ts --reporter=list

# Full-Stack Real Browser E2E (Production Build + Uvicorn + PostgreSQL laundry_test)
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
.\.venv\Scripts\python.exe tests\e2e\run_fullstack_e2e.py
```

---

## 18. Troubleshooting
- **PostgreSQL belum berjalan / gagal koneksi:** Pastikan service `postgresql-x64-17` aktif di Windows Services pada port `5432`.
- **Port `8000` atau `5173` sudah digunakan:** Hentikan proses lama (`Get-Process -Name uvicorn,node`) atau gunakan port alternatif.
- **Frontend gagal memanggil API / `NETWORK_ERROR`:** Pastikan backend Uvicorn menyala di `http://127.0.0.1:8000` sebelum membuka `http://localhost:5173`.
- **Login gagal / `403` / CSRF error:** Gunakan username & password dari Bagian 9, pastikan cookie diaktifkan di browser, dan muat ulang halaman jika sesi kedaluwarsa (`401`).
- **Dashboard menampilkan `Rp0`:** Periksa apakah database target (`backend/.env`) benar-benar mengarah ke `laundry_dev` yang sudah di-seed dan tanggal sistem berada pada zona `Asia/Jakarta`.
- **Tracking link `410 Gone`:** Token sudah kedaluwarsa (>90 hari) atau dicabut secara eksplisit melalui rotasi token; buka ulang nota pesanan untuk mendapatkan link aktif.
- **Migration belum sesuai:** Jalankan `.\.venv\Scripts\python.exe -m alembic upgrade head` di `backend/`.

---

## 19. Ringkasan Data Demo (`laundry_dev`, Reference Date `2026-12-07`, Rentang 180 Hari)
- **Usaha & Pengaturan:** `1` profil (`Rapi Laundry Pekanbaru`), `1` `business_settings`
- **Pegawai:** `10` akun (`9` aktif lintas 4 role + `1` nonaktif)
- **Layanan:** `16` layanan (`15` aktif + `1` arsip nonaktif)
- **Pelanggan:** `150` pelanggan sintetis di Pekanbaru (termasuk 5 pasangan nomor telepon bersama)
- **Pesanan:** `1.200` pesanan (`1.508` item pesanan, `8.766` riwayat status, `1.095` catatan handoff)
- **Pembayaran:** `1.352` transaksi (`3` voided pembayaran), total nilai pesanan aktif/selesai `Rp95.688.900`, pembayaran sah `Rp92.921.300`, piutang `Rp2.767.600`
- **Pengeluaran:** `125` transaksi (`Rp72.295.000`), selisih kas bersih `Rp20.626.300`
- **Antar-Jemput & Tracking:** `165` pickup requests, `169` delivery tasks, `169` delivery status history, `125` tracking tokens

---

## 20. Batasan dan Keamanan
- Seluruh nama, alamat, dan nomor telepon adalah **fiktif/sintetis**; dilarang menghubungi nomor tersebut atau mengirim pesan WhatsApp/OTP nyata.
- Akun demo pada panduan ini hanya untuk pengujian lokal dan **tidak boleh dipakai pada lingkungan publik/produksi**.
- Kebijakan `DEC-04` vs `BSD §33.3` (serah terima wajib lunas sebelum `COMPLETED`) serta minimum berat default `3.0 kg` masih berstatus `DECISION_REQUIRED`.
- Verifikasi browser penuh telah dijalankan pada **Chromium**; engine **Firefox** dan **WebKit** belum terverifikasi di host lokal karena binary Playwright `1.64.1` belum tersedia.
