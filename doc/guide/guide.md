
Analyzed package.json:L1-57
Analyzed pyproject.toml:L1-18
Ran list root directory files
Ran list scripts directory
Analyzed README.md:L1-3
Ran list backend directory
Analyzed vite.config.ts:L1-17
Ran list backend/scripts
Analyzed README.md:L1-42
Ran check if backend server is running
Ran check if frontend server is running
Analyzed seed_demo.py
Analyzed docker-compose.yml:L1-40
Analyzed seed_dummy_data.py:L1-90
Ran find seeded usernames and passwords
Analyzed seed_dummy_data.py:L145-166

Saat ini server backend dan frontend belum dalam kondisi menyala. Berikut langkah-langkah menjalankan **E-Laundry 2.0** di komputer lokal (Windows):

---

### 1. Pastikan Database PostgreSQL Berjalan

Pastikan service PostgreSQL 17 aktif di `localhost:5432` dengan konfigurasi sesuai [`backend/.env`](<file:///d:/Kuliah/joki/Kerja%20Praktek%20Aqil/kawan%20aqil/projek/backend/.env>) (`laundry_dev`).

Jika belum pernah migrasi atau ingin mengisi ulang data contoh, jalankan dari folder `backend`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe scripts/seed_dummy_data.py
```

---

### 2. Jalankan Backend (Terminal 1)

Buka terminal pertama di folder root proyek, lalu jalankan FastAPI/Uvicorn di port `8000`:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- API & Healthcheck: `http://127.0.0.1:8000/api/v1/health/live`
- Dokumentasi API (Swagger): `http://127.0.0.1:8000/docs`

---

### 3. Jalankan Frontend (Terminal 2)

Buka terminal kedua di folder root proyek, lalu jalankan Vite dev server di port `5173` (otomatis mem-proxy `/api` ke port `8000` sesuai [`frontend/vite.config.ts`](<file:///d:/Kuliah/joki/Kerja%20Praktek%20Aqil/kawan%20aqil/projek/frontend/vite.config.ts>)):

```powershell
cd frontend
npm run dev
```

- Buka aplikasi di browser: **`http://localhost:5173`**

---

### 4. Akun Demo untuk Login

Jika menggunakan data dari [`seed_dummy_data.py`](<file:///d:/Kuliah/joki/Kerja%20Praktek%20Aqil/kawan%20aqil/projek/backend/scripts/seed_dummy_data.py#L155-L161>), Anda bisa login dengan akun berikut:

| Role            | Username                        | Password      |
| :-------------- | :------------------------------ | :------------ |
| **Owner** | `owner`                       | `Owner123!` |
| **Kasir** | `kasir_budi` / `kasir_ani`  | `Kasir123!` |
| **Kurir** | `kurir_agus` / `kurir_doni` | `Kurir123!` |

> **Catatan:** Untuk halaman pelanggan publik (tanpa login), buka URL tracking dari nota pesanan dengan format `http://localhost:5173/track/<token>`.

---

### 5. Alternatif dengan Docker (Jika Docker Terpasang)

Jika Anda menjalankan di environment yang sudah memiliki Docker CLI & Docker Compose, cukup jalankan dari root proyek:

```powershell
docker compose up --build
```

*(Konfigurasi ada di [`docker-compose.yml`](<file:///d:/Kuliah/joki/Kerja%20Praktek%20Aqil/kawan%20aqil/projek/docker-compose.yml>)).*

Kalau mau, saya juga bisa langsung menyalakan kedua server (backend & frontend) sekarang agar Anda tinggal buka browser.
