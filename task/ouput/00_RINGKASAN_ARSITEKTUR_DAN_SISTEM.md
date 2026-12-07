# Ringkasan arsitektur dan sistem

## Cakupan dan cara membaca

Dokumen ini menggambarkan kode dan konfigurasi pada workspace. Katalog API, model, frontend, dan alur lintas lapisan ada pada dokumen 01 sampai 04. Klaim dokumen historis di `doc/implementation/` adalah bukti status yang dilaporkan pada saat dibuat, bukan bukti pengujian ulang saat analisis ini.

## Gambaran domain

E-Laundry 2.0 mendukung operasional laundry UMKM: pengguna dan bisnis, pelanggan, layanan, pesanan dan riwayat status, pembayaran dan pengeluaran, invoice, pelacakan publik, penjemputan/pengantaran, serta laporan. Modul-modul tersebut terdaftar pada `backend/app/api/v1/router.py`. Dokumen produk, alur, bisnis, UI, teknis, dan rencana masing-masing berada di `doc/PRD.md`, `doc/AFD.md`, `doc/BSD.md`, `doc/DBD.md`, `doc/TRD.md`, dan `doc/IPD.md`.

## Teknologi

Versi berikut merupakan rentang yang dideklarasikan, bukan versi runtime yang telah diverifikasi. Backend `backend/requirements.txt`: Python 3.12, FastAPI >=0.115 <1, Uvicorn >=0.30 <1, Pydantic >=2.9 <3, pydantic-settings >=2.4 <3, SQLAlchemy >=2 <3, Alembic >=1.14 <2, psycopg >=3.2 <4, argon2-cffi >=23.1 <26, phonenumbers >=8.13 <10 dan ReportLab >=4.2 <5. `backend/pyproject.toml` mengonfigurasi Ruff, pytest, dan mypy untuk Python 3.12.

Frontend `frontend/package.json`: React dan React DOM ^19.3.1, TypeScript ~5.9.3, Vite ^8.3.5, React Router ^8.5.1, TanStack Query ^5.105.3 dan Table ^9.3.1, React Hook Form ^7.91.0, Zod ^4.6.7, Radix Slot, Tailwind CSS ^4.3.4, Recharts, Lucide, Motion, Sonner, date-fns, clsx dan class-variance-authority. Vitest, Testing Library, Playwright, ESLint dan TypeScript tersedia untuk verifikasi.

Compose menggunakan PostgreSQL 17 Alpine. Dockerfile frontend membangun dengan Node 22 Alpine dan melayani hasil Vite menggunakan Nginx 1.27 Alpine. Compose produksi menambahkan gateway Nginx 1.27 Alpine. Konfigurasi: `docker-compose.yml`, `docker-compose.prod.yml`, `frontend/Dockerfile`, `nginx/nginx.conf`.

## Struktur

```text
backend/     app/api, core, db, middleware, modules, shared, workflows; alembic; tests; scripts
frontend/    src halaman, komponen dan integrasi; konfigurasi Vite dan Nginx
 doc/        PRD, AFD, BSD, DBD, TRD, IPD, kontrak OpenAPI dan laporan implementasi/pengujian
nginx/       konfigurasi gateway produksi
scripts/     backup dan restore PostgreSQL untuk shell dan PowerShell
task/ouput/  dokumen hasil reverse engineering
```

## Arsitektur dan jaringan

```mermaid
flowchart LR
 U[Browser] -->|HTTP 80| G[Nginx gateway produksi]
 G -->|/api/| B[FastAPI :8000]
 G -->|/| F[Nginx frontend SPA :80]
 B -->|SQLAlchemy / psycopg| D[(PostgreSQL 17)]
 B --> M[Alembic upgrade head saat startup]
```

`nginx/nginx.conf` meneruskan `/api/` ke `backend:8000` tanpa menghapus prefix, dan `/` ke `frontend:80`. Backend Compose produksi menjalankan empat worker dan migrasi sebelum server; database berada pada jaringan internal dan tidak mempublikasikan port. Compose pengembangan mempublikasikan database, backend 8000, dan frontend 80. Frontend memiliki Nginx sendiri (`frontend/nginx.conf`), terpisah dari gateway produksi.

Konfigurasi gateway yang diperiksa hanya memiliki `listen 80`; walaupun Compose memetakan `443:443` dan memasang volume sertifikat, konfigurasi tersebut tidak menetapkan listener TLS. HTTPS harus disediakan oleh konfigurasi lain atau ditambahkan sebelum menganggap port 443 berfungsi. Compose pengembangan menyediakan nilai default password dan secret, sehingga tidak layak dipakai sebagai konfigurasi produksi tanpa penggantian.

## Perbandingan spesifikasi dan bukti implementasi

Status di bawah menandakan keberadaan bagian implementasi, bukan sertifikasi seluruh acceptance criterion. Detail kontrak dan batasan terdapat di dokumen 01 sampai 04.

| Spesifikasi | Bukti implementasi | Penilaian |
|---|---|---|
| TRD §2 modular monolith dan API | `backend/app/api/v1/router.py`, `backend/app/modules/` | Struktur modul ada |
| TRD §3 stack React, FastAPI dan PostgreSQL | `frontend/package.json`, `backend/requirements.txt`, Compose | Stack utama ada; versi runtime tidak diperiksa |
| TRD §5 session dan CSRF | `backend/app/modules/auth/dependencies.py`, `backend/app/core/security.py` | Dependency sesi dan CSRF ada; cakupan tiap route lihat katalog |
| PRD/BSD operasi pelanggan, layanan, pesanan | router dan service modul customers, services, orders | Modul ada; tiap aturan perlu dibaca pada dokumen backend |
| BSD keuangan dan invoice | `backend/app/modules/payments`, `expenses`, `invoices` | Modul ada; tidak menyiratkan semua acceptance test lulus |
| AFD pelacakan dan logistik | modul `tracking`, `pickup_delivery`, `workflows/pickup_to_order.py` | Modul dan workflow ada |
| IPD M6 laporan/dashboard | `backend/app/modules/reports/`, halaman frontend | Modul ada; validasi hasil agregasi perlu pengujian data nyata |
| IPD M8 deployment HTTPS | `docker-compose.prod.yml`, `nginx/nginx.conf` | Berbeda pada konfigurasi yang tersedia: 443 dipetakan tanpa listener TLS |
| TRD §18 backup/restore | `scripts/backup_postgres.*`, `scripts/restore_postgres.*` | Skrip tersedia; keberhasilan jadwal dan pemulihan produksi belum dibuktikan oleh inspeksi kode |
| IPD §17 go-live | `doc/implementation/M8-REPORT.md`, Compose produksi | Dokumen IPD mencatat 8 PASS dan 4 BLOCKED; ini bukan verifikasi deployment saat ini |

`doc/api/openapi.json` adalah snapshot kontrak; bandingkan dengan OpenAPI yang dihasilkan aplikasi sebelum menganggapnya identik. Laporan dalam `doc/testing/` dan `doc/implementation/` mencatat verifikasi historis, bukan hasil tes sesi ini.
