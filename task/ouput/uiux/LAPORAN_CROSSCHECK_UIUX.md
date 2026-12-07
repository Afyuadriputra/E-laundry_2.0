# Laporan cross-check UI/UX

## Lingkungan dan cakupan

Chromium headless, desktop 1440×900 dan mobile 390×844. Vite pada 127.0.0.1:15173 meneruskan API ke FastAPI 127.0.0.1:18080; identitas API diverifikasi melalui health check. Data menggunakan SQLite sementara yang di-seed secara sintetis, bukan database pengguna. Proses navigasi merekam console.error, pageerror dan respons HTTP >=400; log mentah disertakan di bawah. Foto adalah bukti tampilan dan bukan bukti semua interaksi atau aksesibilitas telah lulus.

SQLite memunculkan 500 pada laporan overdue karena tanggal naive dibandingkan dengan tanggal UTC aware. Hasil ini tidak membuktikan perilaku identik pada PostgreSQL. Pengambilan tracking diulang dengan token valid setelah upaya awal memakai token terlalu pendek; log 404 awal tetap disimpan.

## Inventaris screenshot

Status OK berarti file dibuat dan langkah navigasi selesai; ia tidak menjamin seluruh data atau request di layar sukses. Semua screenshot full-page. Layar invoice HTML dicatat terpisah dari modal.

| File | Halaman / tab | Role | Viewport | Status |
|---|---|---|---|---|
| [ 01_public_login_desktop.png ](screenshots/01_public_login_desktop.png) | 01_public_login | Publik | 1440×900 | OK |
| [ 01_public_login_error_desktop.png ](screenshots/01_public_login_error_desktop.png) | 01_public_login_error | Publik | 1440×900 | OK |
| [ 02_public_tracking_desktop.png ](screenshots/02_public_tracking_desktop.png) | 02_public_tracking | Publik | 1440×900 | OK (diulang dengan token valid) |
| [ 03_owner_dashboard_desktop.png ](screenshots/03_owner_dashboard_desktop.png) | 03_owner_dashboard | OWNER | 1440×900 | OK; overdue API 500 |
| [ 04_orders_list_desktop.png ](screenshots/04_orders_list_desktop.png) | 04_orders_list | OWNER | 1440×900 | OK |
| [ 05_orders_create_desktop.png ](screenshots/05_orders_create_desktop.png) | 05_orders_create | OWNER | 1440×900 | OK |
| [ 06_orders_detail_desktop.png ](screenshots/06_orders_detail_desktop.png) | 06_orders_detail | OWNER | 1440×900 | OK |
| [ 07_modal_payment_desktop.png ](screenshots/07_modal_payment_desktop.png) | 07_modal_payment | OWNER | 1440×900 | OK |
| [ 08_modal_payment_void_desktop.png ](screenshots/08_modal_payment_void_desktop.png) | 08_modal_payment_void | OWNER | 1440×900 | OK |
| [ 09_modal_invoice_desktop.png ](screenshots/09_modal_invoice_desktop.png) | 09_modal_invoice | OWNER | 1440×900 | OK |
| [ 09_invoice_html_desktop.png ](screenshots/09_invoice_html_desktop.png) | 09_invoice_html | OWNER | 1440×900 | OK |
| [ 10_services_list_desktop.png ](screenshots/10_services_list_desktop.png) | 10_services_list | OWNER | 1440×900 | OK |
| [ 11_services_form_desktop.png ](screenshots/11_services_form_desktop.png) | 11_services_form | OWNER | 1440×900 | OK |
| [ 12_customers_list_desktop.png ](screenshots/12_customers_list_desktop.png) | 12_customers_list | OWNER | 1440×900 | OK |
| [ 13_customers_form_desktop.png ](screenshots/13_customers_form_desktop.png) | 13_customers_form | OWNER | 1440×900 | OK |
| [ 14_delivery_management_desktop.png ](screenshots/14_delivery_management_desktop.png) | 14_delivery_management | OWNER | 1440×900 | OK |
| [ 15_finance_expenses_desktop.png ](screenshots/15_finance_expenses_desktop.png) | 15_finance_expenses | OWNER | 1440×900 | OK |
| [ 16_reports_orders_desktop.png ](screenshots/16_reports_orders_desktop.png) | 16_reports_orders | OWNER | 1440×900 | OK |
| [ 17_reports_finances_desktop.png ](screenshots/17_reports_finances_desktop.png) | 17_reports_finances | OWNER | 1440×900 | OK |
| [ 18_reports_outstanding_desktop.png ](screenshots/18_reports_outstanding_desktop.png) | 18_reports_outstanding | OWNER | 1440×900 | OK |
| [ 19_users_management_desktop.png ](screenshots/19_users_management_desktop.png) | 19_users_management | OWNER | 1440×900 | OK |
| [ 20_settings_business_desktop.png ](screenshots/20_settings_business_desktop.png) | 20_settings_business | OWNER | 1440×900 | OK |
| [ 21_role_cashier_dashboard_orders_desktop.png ](screenshots/21_role_cashier_dashboard_orders_desktop.png) | 21_role_cashier_dashboard_orders | kasir_ani | 1440×900 | OK |
| [ 22_role_staff_orders_desktop.png ](screenshots/22_role_staff_orders_desktop.png) | 22_role_staff_orders | staff_uiux | 1440×900 | OK |
| [ 23_role_courier_tasks_desktop.png ](screenshots/23_role_courier_tasks_desktop.png) | 23_role_courier_tasks | kurir_doni | 1440×900 | OK |
| [ 01_public_login_mobile.png ](screenshots/01_public_login_mobile.png) | 01_public_login | Publik | 390×844 | OK |
| [ 01_public_login_error_mobile.png ](screenshots/01_public_login_error_mobile.png) | 01_public_login_error | Publik | 390×844 | OK |
| [ 02_public_tracking_mobile.png ](screenshots/02_public_tracking_mobile.png) | 02_public_tracking | Publik | 390×844 | OK (diulang dengan token valid) |
| [ 03_owner_dashboard_mobile.png ](screenshots/03_owner_dashboard_mobile.png) | 03_owner_dashboard | OWNER | 390×844 | OK; overdue API 500 |
| [ 04_orders_list_mobile.png ](screenshots/04_orders_list_mobile.png) | 04_orders_list | OWNER | 390×844 | OK |
| [ 05_orders_create_mobile.png ](screenshots/05_orders_create_mobile.png) | 05_orders_create | OWNER | 390×844 | OK |
| [ 06_orders_detail_mobile.png ](screenshots/06_orders_detail_mobile.png) | 06_orders_detail | OWNER | 390×844 | OK |
| [ 07_modal_payment_mobile.png ](screenshots/07_modal_payment_mobile.png) | 07_modal_payment | OWNER | 390×844 | OK |
| [ 08_modal_payment_void_mobile.png ](screenshots/08_modal_payment_void_mobile.png) | 08_modal_payment_void | OWNER | 390×844 | OK |
| [ 09_modal_invoice_mobile.png ](screenshots/09_modal_invoice_mobile.png) | 09_modal_invoice | OWNER | 390×844 | OK |
| [ 09_invoice_html_mobile.png ](screenshots/09_invoice_html_mobile.png) | 09_invoice_html | OWNER | 390×844 | OK |
| [ 10_services_list_mobile.png ](screenshots/10_services_list_mobile.png) | 10_services_list | OWNER | 390×844 | OK |
| [ 11_services_form_mobile.png ](screenshots/11_services_form_mobile.png) | 11_services_form | OWNER | 390×844 | OK |
| [ 12_customers_list_mobile.png ](screenshots/12_customers_list_mobile.png) | 12_customers_list | OWNER | 390×844 | OK |
| [ 13_customers_form_mobile.png ](screenshots/13_customers_form_mobile.png) | 13_customers_form | OWNER | 390×844 | OK |
| [ 14_delivery_management_mobile.png ](screenshots/14_delivery_management_mobile.png) | 14_delivery_management | OWNER | 390×844 | OK |
| [ 15_finance_expenses_mobile.png ](screenshots/15_finance_expenses_mobile.png) | 15_finance_expenses | OWNER | 390×844 | OK |
| [ 16_reports_orders_mobile.png ](screenshots/16_reports_orders_mobile.png) | 16_reports_orders | OWNER | 390×844 | OK |
| [ 17_reports_finances_mobile.png ](screenshots/17_reports_finances_mobile.png) | 17_reports_finances | OWNER | 390×844 | OK |
| [ 18_reports_outstanding_mobile.png ](screenshots/18_reports_outstanding_mobile.png) | 18_reports_outstanding | OWNER | 390×844 | OK |
| [ 19_users_management_mobile.png ](screenshots/19_users_management_mobile.png) | 19_users_management | OWNER | 390×844 | OK |
| [ 20_settings_business_mobile.png ](screenshots/20_settings_business_mobile.png) | 20_settings_business | OWNER | 390×844 | OK |
| [15_expenses_form_desktop.png](screenshots/15_expenses_form_desktop.png) | 15_expenses_form | OWNER | 1440×900 | OK |
| [15_expenses_form_mobile.png](screenshots/15_expenses_form_mobile.png) | 15_expenses_form | OWNER | 390×844 | OK |
| [19_users_list_desktop.png](screenshots/19_users_list_desktop.png) | 19_users_list | OWNER | 1440×900 | OK |
| [19_users_list_mobile.png](screenshots/19_users_list_mobile.png) | 19_users_list | OWNER | 390×844 | OK |
| [21_role_cashier_dashboard_desktop.png](screenshots/21_role_cashier_dashboard_desktop.png) | 21_role_cashier_dashboard | CASHIER | 1440×900 | OK |

## Pemeriksaan role

| Role | Pegawai | Pengaturan | Pesanan | Antar-Jemput | Metrik finansial | Buat order |
|---|---:|---:|---:|---:|---:|---:|
| CASHIER | 0 | 0 | 1 | 1 | 0 | tidak diuji |
| STAFF | 0 | 0 | 1 | 0 | 0 | 0 |
| COURIER | 0 | 0 | 0 | 1 | 0 | tidak diuji |

Angka menunjukkan jumlah tombol atau teks yang terlihat pada pemeriksaan desktop. Ini menguji visibilitas UI, bukan otorisasi API. STAFF dan COURIER tetap diarahkan ke dashboard default yang meminta endpoint terbatas sehingga menerima 403. Kasir tidak menampilkan metrik finansial.

## Audit dan rekomendasi

1. **Prioritas tinggi: dashboard role STAFF dan COURIER.** `frontend/src/App.tsx:AppContent` membuka dashboard untuk semua role, sedangkan `/reports/dashboard` hanya untuk OWNER/CASHIER. Browser menangkap 403 untuk role tersebut. Pilih halaman awal sesuai role atau sediakan dashboard yang cocok. Bandingkan DBD §3 dan §14.3.
2. **Prioritas tinggi: error overdue tersembunyi.** `/reports/overdue` menghasilkan 500 pada SQLite seed: `ReportsService.get_overdue_orders` mengurangi datetime UTC aware dengan nilai naive dari SQLite. `frontend/src/App.tsx:DashboardView` mengubah kegagalan overdue menjadi array kosong, sehingga kehilangan informasi tidak terlihat. Normalisasi waktu di backend dan tampilkan peringatan parsial di frontend.
3. **Prioritas sedang: invoice HTML mobile meluber.** Pada 390 px `documentElement.scrollWidth` terukur 480 px; tautan tracking panjang melampaui kartu pada `09_invoice_html_mobile.png`. Tambahkan pembungkusan kata pada renderer `backend/app/modules/invoices/pdf_renderer.py`, lalu uji ulang tampilan dan cetak. DBD §8 dan §16 mengharapkan nota terbaca.
4. **Prioritas sedang: navigasi mobile berbeda dari rekomendasi DBD §8.2.** `frontend/src/components/layout/app-shell.tsx` menggunakan drawer dari header, bukan bottom navigation dengan tindakan tambah pesanan yang direkomendasikan. Drawer tetap menampilkan label dan status aktif; evaluasi jumlah langkah untuk tugas kasir sebelum mengubah desain.
5. **Prioritas sedang: ukuran area sentuh.** DBD §7.4 merekomendasikan 44×44 px. Filter status di `frontend/src/pages/orders/orders-page.tsx` memakai `min-h-[36px]`; perbesar area sentuh tanpa harus memperbesar visual badge. Ini temuan kode, bukan pengukuran seluruh elemen pada semua layar.
6. **Prioritas sedang: kontrol alur pembatalan.** `frontend/src/pages/orders/order-detail-page.tsx:handleCancelOrder` mengirim `reason`, sedangkan backend meminta `cancellation_reason` dan `expected_version`. Skenario submit tidak dijalankan dalam screenshot ini; cocokkan kontrak dan uji error serta keberhasilan dari UI.
7. **Prioritas rendah: data dan state.** Daftar order menggunakan card pada mobile dan sidebar desktop sesuai arah responsif DBD §8.4. Layar login memperlihatkan label, state error dan tombol; tracking menyamarkan nama/telepon. Format rupiah terlihat di dashboard dan nota. Empty/loading state serta keyboard, kontras WCAG, pembesaran teks dan semua breakpoint belum diaudit secara menyeluruh.

Pada tangkapan 390 px, pengukuran scroll lebar dokumen untuk layar SPA yang dicatat sama dengan viewport; ini tidak membuktikan tidak ada tabel yang perlu scroll horizontal dalam kontainer. Invoice HTML adalah pengecualian terukur. Screenshot tertentu memiliki data berbeda karena tiap langkah membuka ulang halaman.

## Log runtime dan jaringan

401 `/auth/me` sebelum login dan 401 login salah merupakan respons yang diharapkan; 404 tracking awal berasal dari token uji terlalu pendek dan screenshot tracking diganti setelah token diperbaiki. 403 dashboard kurir/staf dan 500 overdue perlu ditindaklanjuti. Beberapa request berulang karena React StrictMode dan reload untuk navigasi. Log berikut direkam selama putaran utama; pengambilan tambahan tracking dan role tidak menambahkan log otomatis ke daftar ini.

```text
desktop 01_public_login HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 01_public_login console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 01_public_login HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 01_public_login console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 01_public_login_error HTTP 401 http://127.0.0.1:15173/api/v1/auth/login
desktop 01_public_login_error console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 02_public_tracking HTTP 404 http://127.0.0.1:15173/api/v1/tracking/[redacted]
desktop 02_public_tracking console: Failed to load resource: the server responded with a status of 404 (Not Found)
desktop 02_public_tracking HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 02_public_tracking console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 02_public_tracking HTTP 404 http://127.0.0.1:15173/api/v1/tracking/[redacted]
desktop 02_public_tracking console: Failed to load resource: the server responded with a status of 404 (Not Found)
desktop 02_public_tracking HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 02_public_tracking console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 03_owner_dashboard HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 03_owner_dashboard console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 03_owner_dashboard HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 03_owner_dashboard console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 03_owner_dashboard HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 03_owner_dashboard console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 03_owner_dashboard HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 03_owner_dashboard console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 04_orders_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 04_orders_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 04_orders_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 04_orders_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 06_orders_detail HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 06_orders_detail console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 06_orders_detail HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 06_orders_detail console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 09_modal_invoice HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 09_modal_invoice console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 09_modal_invoice HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 09_modal_invoice console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 09_invoice_html HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 09_invoice_html console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 09_invoice_html HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 09_invoice_html console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 10_services_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 10_services_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 10_services_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 10_services_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 11_services_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 11_services_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 11_services_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 11_services_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 12_customers_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 12_customers_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 12_customers_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 12_customers_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 13_customers_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 13_customers_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 13_customers_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 13_customers_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 14_delivery_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 14_delivery_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 14_delivery_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 14_delivery_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 15_finance_expenses HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 15_finance_expenses console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 15_finance_expenses HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 15_finance_expenses console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 16_reports_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 16_reports_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 16_reports_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 16_reports_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 17_reports_finances HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 17_reports_finances console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 17_reports_finances HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 17_reports_finances console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 18_reports_outstanding HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 18_reports_outstanding console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 18_reports_outstanding HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 18_reports_outstanding console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 19_users_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 19_users_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 19_users_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 19_users_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 20_settings_business HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 20_settings_business console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 20_settings_business HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 20_settings_business console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 21_role_cashier_dashboard_orders HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 21_role_cashier_dashboard_orders console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 21_role_cashier_dashboard_orders HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 21_role_cashier_dashboard_orders console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 21_role_cashier_dashboard_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 21_role_cashier_dashboard_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 21_role_cashier_dashboard_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 21_role_cashier_dashboard_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 21_role_cashier_dashboard_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 21_role_cashier_dashboard_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 21_role_cashier_dashboard_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 21_role_cashier_dashboard_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 22_role_staff_orders HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 22_role_staff_orders HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 22_role_staff_orders HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 22_role_staff_orders console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'STAFF' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 22_role_staff_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 22_role_staff_orders HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 22_role_staff_orders console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'STAFF' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 22_role_staff_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 22_role_staff_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 22_role_staff_orders HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 22_role_staff_orders console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'STAFF' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 22_role_staff_orders HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 22_role_staff_orders console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'STAFF' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 22_role_staff_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 22_role_staff_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
desktop 23_role_courier_tasks HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 23_role_courier_tasks HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'COURIER' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'COURIER' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'COURIER' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/dashboard
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
desktop 23_role_courier_tasks console: Failed to load dashboard metrics ApiError: Akses ditolak: role 'COURIER' tidak memiliki izin untuk aksi ini.
    at apiClient (http://127.0.0.1:15173/src/lib/api-client.ts:57:9)
    at async Object.getDashboardSummary (http://127.0.0.1:15173/src/services/reports.ts:8:15)
    at async Promise.all (index 0)
    at async loadMetrics (http://127.0.0.1:15173/src/App.tsx:32:31)
desktop 23_role_courier_tasks HTTP 403 http://127.0.0.1:15173/api/v1/reports/overdue
desktop 23_role_courier_tasks console: Failed to load resource: the server responded with a status of 403 (Forbidden)
mobile 01_public_login HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
mobile 01_public_login console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 01_public_login HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
mobile 01_public_login console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 01_public_login_error HTTP 401 http://127.0.0.1:15173/api/v1/auth/login
mobile 01_public_login_error console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 02_public_tracking HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
mobile 02_public_tracking console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 02_public_tracking HTTP 404 http://127.0.0.1:15173/api/v1/tracking/[redacted]
mobile 02_public_tracking console: Failed to load resource: the server responded with a status of 404 (Not Found)
mobile 02_public_tracking HTTP 404 http://127.0.0.1:15173/api/v1/tracking/[redacted]
mobile 02_public_tracking console: Failed to load resource: the server responded with a status of 404 (Not Found)
mobile 02_public_tracking HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
mobile 02_public_tracking console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 03_owner_dashboard HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
mobile 03_owner_dashboard console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 03_owner_dashboard HTTP 401 http://127.0.0.1:15173/api/v1/auth/me
mobile 03_owner_dashboard console: Failed to load resource: the server responded with a status of 401 (Unauthorized)
mobile 03_owner_dashboard HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 03_owner_dashboard console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 03_owner_dashboard HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 03_owner_dashboard console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 04_orders_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 04_orders_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 04_orders_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 04_orders_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 06_orders_detail HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 06_orders_detail console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 06_orders_detail HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 06_orders_detail console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 08_modal_payment_void HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 08_modal_payment_void console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 09_modal_invoice HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 09_modal_invoice console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 09_modal_invoice HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 09_modal_invoice console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 09_invoice_html HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 09_invoice_html console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 09_invoice_html HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 09_invoice_html console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 10_services_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 10_services_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 10_services_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 10_services_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 11_services_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 11_services_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 11_services_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 11_services_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 12_customers_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 12_customers_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 12_customers_list HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 12_customers_list console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 13_customers_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 13_customers_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 13_customers_form HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 13_customers_form console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 14_delivery_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 14_delivery_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 14_delivery_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 14_delivery_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 15_finance_expenses HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 15_finance_expenses console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 15_finance_expenses HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 15_finance_expenses console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 16_reports_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 16_reports_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 16_reports_orders HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 16_reports_orders console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 17_reports_finances HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 17_reports_finances console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 17_reports_finances HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 17_reports_finances console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 18_reports_outstanding HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 18_reports_outstanding console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 18_reports_outstanding HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 18_reports_outstanding console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 19_users_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 19_users_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 19_users_management HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 19_users_management console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 20_settings_business HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 20_settings_business console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
mobile 20_settings_business HTTP 500 http://127.0.0.1:15173/api/v1/reports/overdue
mobile 20_settings_business console: Failed to load resource: the server responded with a status of 500 (Internal Server Error)
```

## Batas pengujian

Tidak melakukan mutasi pembayaran atau void, audit kontras otomatis, pengujian keyboard menyeluruh, atau uji PostgreSQL. Screenshot 19 utama menunjukkan form pegawai dan screenshot tambahan menunjukkan daftar. Laporan ini tidak membuktikan seluruh komponen, seluruh breakpoint, atau seluruh state aplikasi telah diuji.
