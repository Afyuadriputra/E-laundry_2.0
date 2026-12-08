# Daftar Kebutuhan & Instalasi Sistem (Requirements) — E-Laundry 2.0

Dokumen ini merangkum seluruh komponen yang perlu diinstal agar aplikasi **E-Laundry 2.0** dapat berjalan di lingkungan lokal (Database, Backend, dan Frontend), berdasarkan konfigurasi dan versi aktual yang terpasang pada proyek ini.

---

## 1. Kebutuhan Sistem & Database (Prasyarat Utama)

| Komponen | Versi Terverifikasi | Keterangan |
|---|---|---|
| **PostgreSQL** | **PostgreSQL 17** (`localhost:5432`) | Database utama (`laundry_dev`) dan database pengujian terisolasi (`laundry_test`). Menyediakan tool CLI `pg_dump` dan `psql`. |
| **Python** | **Python 3.12.0** (minimal 3.12) | Runtime backend FastAPI beserta virtual environment (`backend/.venv`). |
| **Node.js** | **v24.21.0** | Runtime JavaScript untuk build dan dev server frontend. |
| **npm** | **11.9.0** | Package manager frontend (`frontend/package-lock.json`). |
| **Browser E2E (Opsional)** | **Chromium** (via Playwright `1.64.1`) | Diperlukan jika menjalankan pengujian browser otomatis (`npx playwright install chromium`). |

### Persiapan Database PostgreSQL 17
1. Pastikan service PostgreSQL 17 berjalan di port `5432`.
2. Buat dua database terpisah:
   - `laundry_dev` (untuk operasional/demo lokal)
   - `laundry_test` (untuk pengujian otomatis `pytest` dan full-stack E2E)
3. Siapkan `backend/.env` dengan `DATABASE_URL` yang mengarah ke `laundry_dev`.

---

## 2. Backend Requirements (`backend/requirements.txt`)

### A. Runtime Dependencies (Wajib untuk Menjalankan Aplikasi)
Sesuai `backend/requirements.txt`:

```txt
# API Framework
fastapi>=0.115,<1.0        # terpasang: 0.162.0
uvicorn[standard]>=0.30,<1.0 # terpasang: 0.54.0

# Validation and Configuration
pydantic>=2.9,<3.0          # terpasang: 2.14.2
pydantic-settings>=2.4,<3.0 # terpasang: 2.16.2

# Database ORM and Migration
sqlalchemy>=2.0,<3.0        # terpasang: 2.1.6
alembic>=1.14,<2.0          # terpasang: 1.20.1
psycopg[binary]>=3.2,<4.0   # terpasang: 3.3.7

# Authentication and Security
argon2-cffi>=23.1,<26.0     # terpasang: 25.1.0

# Phone Number Validation
phonenumbers>=8.13,<10.0    # terpasang: 9.0.42

# PDF Invoice Generation
reportlab>=4.2,<5.0         # terpasang: 4.5.1
```

### B. Dev & Testing Dependencies (Untuk Pengujian, Linting & Type Check)
Paket tambahan yang digunakan pada `backend/.venv`:

```txt
pytest==9.2.0
pytest-cov==7.1.0
httpx==0.28.1
ruff==0.17.3
mypy==1.20.2
```

### Perintah Instalasi Backend (PowerShell)
```powershell
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
# Opsional untuk development & testing:
.\.venv\Scripts\python.exe -m pip install pytest pytest-cov httpx ruff mypy

# Jalankan migrasi database & isi data demo (opsional):
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe scripts\seed_realistic_demo.py --profile standard --seed-only
```

---

## 3. Frontend Requirements (`frontend/package.json`)

### A. Runtime Dependencies (`dependencies`)
- `react`: `^19.3.1`
- `react-dom`: `^19.3.1`
- `react-router`: `^8.5.1`
- `@tanstack/react-query`: `^5.105.3`
- `@tanstack/react-table`: `^9.3.1`
- `react-hook-form`: `^7.91.0`
- `@hookform/resolvers`: `^7.0.1`
- `zod`: `^4.6.7`
- `@radix-ui/react-slot`: `^1.5.0`
- `lucide-react`: `^1.66.0`
- `recharts`: `^3.10.1`
- `date-fns`: `^4.4.0`
- `sonner`: `^2.0.8`
- `motion`: `^14.9.0`
- `class-variance-authority`: `^0.7.1`
- `clsx`: `^2.1.1`
- `tailwind-merge`: `^3.7.0`

### B. Dev & Testing Dependencies (`devDependencies`)
- **Build & Tooling:** `vite` (`^8.3.5`), `@vitejs/plugin-react` (`^6.1.2`), `typescript` (`~5.9.3`), `tailwindcss` (`^4.3.4`), `@tailwindcss/vite` (`^4.3.4`), `@types/node` (`^24.19.2`), `@types/react` (`^19.3.0`), `@types/react-dom` (`^19.3.0`)
- **Linting:** `eslint` (`^10.13.0`), `@eslint/js` (`^10.0.1`), `typescript-eslint` (`^8.72.0`), `eslint-plugin-react-hooks` (`^7.1.1`), `eslint-plugin-react-refresh` (`^0.5.7`), `@tanstack/eslint-plugin-query` (`^5.105.3`), `globals` (`^17.13.0`)
- **Unit & Component Testing:** `vitest` (`^5.1.0`), `@vitest/coverage-v8` (`^5.1.0`), `@testing-library/react` (`^16.3.3`), `@testing-library/jest-dom` (`^7.0.1`), `@testing-library/user-event` (`^14.6.8`), `jsdom` (`^30.1.3`)
- **End-to-End Browser Testing:** `@playwright/test` (`^1.64.1`)

### Perintah Instalasi Frontend (PowerShell)
```powershell
cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\frontend"
npm install
# Opsional untuk pengujian E2E browser:
npx playwright install chromium
```

---

## 4. Ringkasan Menjalankan Aplikasi Setelah Instalasi
1. **Terminal 1 (Backend):**
   ```powershell
   cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\backend"
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
2. **Terminal 2 (Frontend):**
   ```powershell
   cd "D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\frontend"
   npm run dev
   ```
3. Buka **`http://localhost:5173`** di browser. Panduan penggunaan lengkap tersedia pada [guide.md](guide/guide.md).
