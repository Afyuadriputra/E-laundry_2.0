# Alur end-to-end dan temuan teknis

Diagram menunjukkan jalur yang dapat ditelusuri pada kode. Arah panah database menyederhanakan beberapa query; detail request dan akses ada pada katalog 02.

## Login dan sesi

```mermaid
sequenceDiagram
 actor U as Pengguna
 participant UI as Login UI
 participant API as auth.router.login
 participant S as AuthService
 participant DB as Database
 U->>UI: Isi username dan password
 UI->>API: POST /api/v1/auth/login
 API->>S: authenticate_user(username, password, client_ip)
 S->>DB: Cari user dan validasi hash
 DB-->>S: User
 S->>DB: Simpan last_login_at dan sesi hash
 S-->>API: token sesi, CSRF, user
 API-->>UI: Set-Cookie session_id dan csrf_token; user
 UI-->>U: Status login
```

`backend/app/modules/auth/router.py:login`, `AuthService.authenticate_user` dan `create_session` membuktikan rantai ini. Token sesi dikirim sebagai cookie HttpOnly, sementara CSRF dapat dibaca JavaScript. `frontend/src/lib/api-client.ts:apiClient` menggunakan `credentials: include` dan memasang header CSRF pada metode mutasi jika cookie tersedia. Sesi berlaku 12 jam sliding dengan batas absolut tujuh hari (`auth/service.py:get_active_session`).

## Membuat pesanan

```mermaid
sequenceDiagram
 actor U as Kasir/Owner
 participant UI as CreateOrderPage
 participant API as orders.router
 participant S as OrderService
 participant P as PricingEngine
 participant DB as Database
 U->>UI: Pilih pelanggan dan layanan, masukkan kuantitas
 UI->>API: GET /customers dan /services
 API-->>UI: Data pilihan
 U->>UI: Simpan
 UI->>API: POST /api/v1/orders + cookie dan CSRF
 API->>S: create_order(business_id, user_id, OrderCreate)
 S->>DB: Cari pelanggan dan layanan bisnis
 S->>P: calculate_order(items, biaya tambahan, ongkir)
 S->>DB: Simpan order, snapshot item, riwayat dan token tracking
 API->>S: get_by_id untuk detail
 S-->>API: Order dengan relasi
 API-->>UI: StandardResponse detail
 UI-->>U: Tampilkan detail pesanan
```

Bukti: `frontend/src/pages/orders/create-order-page.tsx:loadInitialData,handleSubmit`, `backend/app/modules/orders/router.py:create_order`, `backend/app/modules/orders/service.py:OrderService.create_order`. Layanan diperiksa aktif dan dibatasi `business_id`; kuantitas memakai Decimal. Harga disimpan sebagai snapshot pada item, sehingga perubahan layanan tidak menulis ulang snapshot lama.

## Transisi dan pembayaran

```mermaid
sequenceDiagram
 actor U as Pengguna
 participant UI as OrderDetail / PaymentModal
 participant API as Router orders / payments
 participant S as OrderService / PaymentService
 participant DB as Database
 U->>UI: Catat pembayaran
 UI->>API: POST /orders/{id}/payments + Idempotency-Key
 API->>S: record_payment dengan business_id
 S->>DB: Lock order, baca pembayaran, cek sisa
 S->>DB: Simpan payment terverifikasi
 API-->>UI: PaymentRead
 UI->>API: Ambil ulang ringkasan dan detail
 U->>UI: Ubah status
 UI->>API: POST /orders/{id}/transition + expected_version
 API->>S: transition_status
 S->>DB: Validasi versi, status dan kondisi penyelesaian
 S->>DB: Simpan status dan riwayat
 API-->>UI: OrderDetail
 UI-->>U: Render status baru
```

`payments/service.py:record_payment` menolak pembayaran pada order batal, nilai tidak positif, dan jumlah melampaui sisa; query order menggunakan `with_for_update`. Efek penguncian ini bergantung pada database yang mendukungnya. `orders/domain/state_machine.py:validate_transition` mensyaratkan handoff dan lunas sebelum `COMPLETED`. UI mengirim versi yang dibaca untuk transisi biasa (`order-detail-page.tsx:handleTransition`).

## Dashboard dan laporan

```mermaid
sequenceDiagram
 actor U as Owner/Kasir
 participant UI as Dashboard / Reports UI
 participant C as reportsApi
 participant R as reports.router
 participant S as ReportsService
 participant DB as Database
 U->>UI: Buka dashboard atau pilih rentang tanggal
 UI->>C: getDashboardSummary / getOrdersReport
 C->>R: GET /api/v1/reports/dashboard atau /orders
 R->>R: Validasi sesi dan role
 R->>S: business_id, role dan filter
 S->>DB: Baca dan agregasi data bisnis
 DB-->>S: Data hasil query
 S-->>R: Summary schema
 R-->>C: StandardResponse
 C-->>UI: data
 UI-->>U: Tampilkan metrik
```

`frontend/src/services/reports.ts` membangun query dan membuka CSV melalui fetch terpisah. `backend/app/modules/reports/router.py` membatasi dashboard dan laporan order ke owner/kasir, laporan finansial ke owner; service menerima `business_id` dari sesi. Detail formula ada di `backend/app/modules/reports/service.py`.

## Temuan dan rekomendasi

1. **Pembatalan order tidak cocok dengan kontrak backend.** `frontend/src/pages/orders/order-detail-page.tsx:handleCancelOrder` mengirim `{reason}`. `backend/app/modules/orders/router.py:cancel_order` mewajibkan `cancellation_reason` dan `expected_version` dalam body. Request UI ini akan gagal validasi FastAPI untuk field wajib yang hilang. Kirim kedua field yang benar dan uji pembatalan dari UI sampai database.
2. **Retry pembayaran tidak memakai kunci yang sama.** `frontend/src/pages/payments/payment-modal.tsx` membuat kunci baru pada setiap submit; `payments/service.py:record_payment` hanya mengembalikan hasil terdahulu jika kunci yang sama dipakai. Bila server menyimpan pembayaran tetapi respons hilang, submit ulang dapat menjadi operasi baru, sepanjang sisa mencukupi. Pertahankan kunci untuk satu aksi hingga hasil definitif, lalu uji timeout setelah commit.
3. **Penyelesaian catatan idempotensi terpisah dari commit pembayaran.** `PaymentService.record_payment` melakukan `db.commit()` untuk payment sebelum memanggil `IdempotencyService.complete`. Kegagalan di antara keduanya berpotensi meninggalkan pembayaran tersimpan tanpa hasil replay lengkap. Verifikasi recovery dan jadikan penyimpanan hasil idempotensi atomik bersama transaksi pembayaran bila memungkinkan.
4. **Throttle login per proses.** `backend/app/modules/auth/service.py` menyimpan `_login_failures` dalam dictionary memori, sedangkan `docker-compose.prod.yml` menjalankan empat worker. Limit lima kegagalan per lima menit berlaku per proses dan hilang saat restart. Gunakan penyimpanan bersama atau kontrol di gateway untuk limit lintas worker; uji deployment multiworker.
5. **HTTPS belum dikonfigurasi pada gateway yang disediakan.** Compose produksi memetakan 443 dan volume sertifikat, tetapi `nginx/nginx.conf` hanya memiliki `listen 80` tanpa konfigurasi TLS. Pastikan terminasi TLS eksplisit dan uji akses HTTPS dan header setelah deployment.
6. **Perbedaan lingkungan database penting.** `with_for_update` dipakai pada pembayaran (`payments/service.py`); perilaku SQLite lokal tidak membuktikan penguncian baris PostgreSQL. Jalankan uji konkurensi pada PostgreSQL sebelum menyimpulkan invariannya aman di produksi.
7. **Potensi masalah harga dan transisi memerlukan uji batas.** `OrderStateMachine.can_transition` mengizinkan `DRYING -> QC_PACKING` terlepas dari `requires_ironing`; hanya jalur menuju `IRONING` ditolak jika tidak diperlukan. Bandingkan keputusan ini dengan aturan produk sebelum menganggap penyetrikaan wajib. Uji kuantitas pecahan, pembulatan, overpayment, void dan dua perubahan versi bersamaan pada public API.
8. **Port, proxy dan secret.** Compose pengembangan menyediakan default secret dan mempublikasikan database/backend; gunakan nilai unik dan konfigurasi produksi. Compose produksi memakai `--forwarded-allow-ips '*'`, sehingga kepercayaan terhadap forwarded headers perlu dibatasi sesuai jaringan proxy yang benar-benar digunakan.

## Batas verifikasi

Temuan di atas berdasarkan inspeksi statis; tidak ada klaim bahwa semua edge case telah direproduksi atau seluruh ketidaksesuaian spesifikasi telah ditemukan. `doc/implementation/` dan `doc/testing/` berisi laporan terdahulu; hasilnya bukan pengujian ulang sesi ini. Untuk perubahan selanjutnya jalankan tes API, kontrak, keamanan, konkurensi PostgreSQL dan E2E yang relevan.

## Temuan tambahan pada logistik dan dashboard

9. **Delivery dapat melewati syarat lunas.** `backend/app/modules/pickup_delivery/service.py:update_delivery_task_status` membuat atau memperbarui handoff ketika task delivery diselesaikan, lalu langsung mengubah order `READY` menjadi `COMPLETED` tanpa memanggil `OrderStateMachine.validate_transition` atau memeriksa saldo pada cabang tersebut. Ini berbeda dari aturan `COMPLETED` dalam `orders/domain/state_machine.py` dan `doc/BSD.md` §33. Uji delivery dengan order belum lunas dan pusatkan invariant penyelesaian pada satu workflow.
10. **Konversi pickup lebih longgar daripada docstring.** `PickupDeliveryService.convert_pickup_to_order` menyatakan bahwa pickup harus `PICKED_UP` atau `AT_LAUNDRY`, tetapi kondisi kode juga menerima `ASSIGNED` dan `CONFIRMED`. Sepakati kapan barang secara fisik diterima dan tambahkan uji public API untuk setiap status.
11. **Dashboard melewatkan status QC.** `ReportsService.get_dashboard_summary` memasukkan literal `PACKING` pada status aktif, sedangkan `OperationalStatus` mendefinisikan `QC_PACKING`. Order pada tahap ini tidak masuk hitungan aktif tersebut. Gunakan konstanta domain bersama dan uji agregasi setiap status.
12. **Handoff pickup otomatis untuk order yang lunas.** `OrderService.transition_status` membuat handoff `CUSTOMER_PICKUP` saat diminta `COMPLETED` tanpa handoff dan pembayaran lunas; pada cabang tersebut tidak terlihat pemeriksaan `return_method`. Periksa apakah order HOME_DELIVERY boleh diselesaikan lewat jalur ini dan uji bukti serah terima.
