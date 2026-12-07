# Frontend dan alur UI

Dokumen ini menggambarkan kode `frontend/src` pada saat pemeriksaan. Path API dalam tabel relatif terhadap `/api/v1`; parameter `{id}` merupakan placeholder. Peran dalam tabel adalah visibilitas navigasi UI, bukan jaminan otorisasi server. Kode server harus tetap menjadi sumber keputusan akses.

## Struktur dan teknologi

`frontend/src/main.tsx` memasang `App` di React StrictMode. `App.tsx` memuat provider sesi, memilih tracking publik atau layar login/aplikasi, dan memelihara tab aktif. `components/layout/app-shell.tsx` menyediakan sidebar desktop, menu mobile, identitas akun dan logout. `pages/` berisi layar domain dan modal pembayaran/nota, `services/` berisi pembungkus API beberapa domain, `types/` mendefinisikan bentuk data TypeScript, `context/` menyimpan sesi dan `lib/api-client.ts` adalah transport bersama. Komponen kecil `components/ui/` mencakup button, badge, empty state dan spinner; banyak markup UI ditulis langsung di halaman.

`frontend/package.json` mendeklarasikan React/React DOM 19, TypeScript 5.9, Vite 8, Tailwind 4, lucide-react, Radix Slot, class-variance-authority dan utilitas CSS. Ia juga mendeklarasikan React Router, TanStack Query/Table, React Hook Form, Zod, Recharts, Motion dan Sonner; deklarasi tidak membuktikan pemakaian aktif. Pencarian `frontend/src` tidak menemukan impor React Router, TanStack Query, React Hook Form atau Zod: navigasi dan state saat ini dikelola dengan React, sementara validasi formulir banyak berupa kondisi dan atribut HTML setempat. Skrip yang tersedia mencakup `build` (TypeScript lalu Vite), `lint`, Vitest dan Playwright. Versi di package.json merupakan rentang, bukan hasil pemeriksaan lockfile/runtime.

```mermaid
flowchart TD
  Main[main.tsx / StrictMode] --> App[App / AuthProvider]
  App --> C[AppContent]
  C -->|path /track/token| T[PublicTrackingPage]
  C -->|sesi belum diketahui| L[Indikator sesi]
  C -->|tanpa user| Login[LoginPage]
  C -->|user tersedia| Shell[AppShell]
  Shell --> Tabs[Dashboard, pesanan, layanan, pelanggan, logistik, keuangan, laporan, pegawai, pengaturan]
  Tabs --> Pages[Halaman dan modal domain]
  Pages --> Client[apiClient atau services]
  Login --> Client
  T --> Client
  Client --> API[/api/v1]
```

## Navigasi dan kontrol akses

Implementasi bukan peta React Router berbasis URL. `AppContent` memeriksa `window.location.pathname.startsWith('/track/')`, mengambil segmen pertama setelah `/track/`, kemudian menampilkan tracking publik sebelum pemeriksaan status login. Untuk path lain ia menampilkan loading, login, atau shell berdasarkan `user`. `activeTab` dimulai `dashboard` dan berganti melalui callback `onTabChange`; tidak diserialisasi ke URL. Refresh mengembalikan tab ke dashboard, dan browser back/deep link untuk tab atau detail order tidak dikelola sebagai route. `AuthProvider` tetap dipasang pada tracking, sehingga inisialisasi `/auth/me` juga dijalankan pada halaman publik.

| Path/keadaan | Komponen dan fungsi | Visibilitas UI |
|---|---|---|
| `/track/{token}` | `pages/tracking/public-tracking-page.tsx`, membaca data tracking | Publik; token dari path |
| Path selain `/track/`, tanpa sesi | `pages/login/login-page.tsx` | Publik |
| Path lain, tab `dashboard` | `App.tsx:DashboardView`, ringkasan dan pesanan terlambat | Semua role login; metrik finansial ditampilkan untuk OWNER |
| Tab `orders` | `pages/orders/orders-page.tsx`; daftar, cari/filter, tampilan buat dan detail | OWNER, CASHIER, STAFF |
| Tab `services` | `pages/services/services-page.tsx`, daftar dan formulir layanan | OWNER, CASHIER, STAFF; aksi pengelolaan dibatasi UI ke OWNER |
| Tab `customers` | `pages/customers/customers-page.tsx`, cari, tambah dan ubah | OWNER, CASHIER |
| Tab `delivery` | `pages/delivery/delivery-page.tsx`, permintaan dan tugas antar-jemput | OWNER, CASHIER, COURIER; kurir melihat tugas sendiri |
| Tab `finance` | `pages/expenses/expenses-page.tsx`, daftar dan pencatatan pengeluaran | OWNER, CASHIER; kontrol penghapusan OWNER |
| Tab `reports` | `pages/reports/reports-page.tsx`, laporan order, piutang, dan finansial | OWNER, CASHIER; tab finansial OWNER |
| Tab `users` | `pages/users/users-page.tsx`, daftar, tambah dan nonaktifkan pegawai | OWNER |
| Tab `settings` | `pages/settings/settings-page.tsx`, profil dan pengaturan usaha | OWNER |

Daftar peran ini berasal dari `AppShell:navItems`. `AppContent` sendiri merender berdasarkan string tab tanpa guard role tersendiri; menyembunyikan tombol bukan pengganti RBAC backend. Order list memakai state `view = list/create/detail` dan `selectedOrderId`; create/detail bukan URL tersendiri. Tombol buat order hanya tampil OWNER/CASHIER (`OrdersPage`). Detail mengelola transisi, pembatalan, modal pembayaran, void dan invoice; kontrol pembayaran/pembatalan diperlihatkan berdasarkan role dan status (`order-detail-page.tsx`).

## Sesi, transport dan sinkronisasi

`context/auth-provider.tsx` memanggil GET `/auth/me` saat mount, menyimpan `user` dan `isLoading` di Context; login POST `/auth/login` mengisi user dari response, logout POST `/auth/logout` menghapus user dalam `finally`, dan `refreshUser` memuat ulang. `AppContent` menggunakan context sebagai guard sesi. Tidak ada token Bearer yang dikelola UI dalam `api-client.ts`: `fetch` memakai `credentials: 'include'` untuk cookie. Untuk POST/PUT/PATCH/DELETE client membaca cookie `csrf_token` dan, bila ada, memasang `X-CSRF-Token`. Ia menambahkan prefix `/api/v1` ke path relatif, Content-Type JSON kecuali FormData, melempar `ApiError` berisi status, code, message, details dan request ID pada respons gagal, dan mengembalikan object kosong untuk 204. Tidak ada interceptor global yang otomatis logout atau refresh sesi saat 401; halaman menangani exception sendiri. Sumber: `lib/api-client.ts`, `context/auth-provider.tsx`.

Kebanyakan layar menyimpan data, loading, error dan filter pada `useState`, memuat lewat `useEffect` atau fungsi eksplisit, lalu memanggil ulang fungsi load setelah mutasi. Ini bukan cache terpusat atau invalidasi TanStack Query. Contoh `OrdersPage` menunda pencarian 300 ms; `OrderDetailPage` memuat ulang detail dan ringkasan pembayaran setelah transisi/pembayaran; `DeliveryPage` memanggil `loadData` setelah aksi. Dashboard mengabaikan kegagalan `/reports/overdue` sebagai array kosong sementara kegagalan summary menghasilkan error. Laporan CSV menggunakan `fetch` langsung dengan credentials, blob dan object URL, bukan `apiClient` (`services/reports.ts`).

## Peta konsumsi API per fitur

Metode GET ditulis eksplisit; daftar ini mengikuti pemanggilan yang terhubung ke UI, bukan semua wrapper yang tersedia. Semua nama file relatif terhadap `frontend/src`.

| Layar/komponen | Request dan tindakan | Sumber |
|---|---|---|
| Provider dan login | GET `/auth/me`, POST `/auth/login`, POST `/auth/logout` | `context/auth-provider.tsx`, `pages/login/login-page.tsx` |
| Dashboard | GET `/reports/dashboard`, GET `/reports/overdue` | `App.tsx:DashboardView`, `services/reports.ts` |
| Daftar order | GET `/orders`, opsional `search` dan `operational_status` | `pages/orders/orders-page.tsx:fetchOrders` |
| Buat order | GET `/customers?limit=100`, GET `/services?is_active=true`, POST `/orders`; sukses membuka detail dengan ID | `pages/orders/create-order-page.tsx` |
| Detail order | GET `/orders/{id}`, GET `/orders/{id}/payments`, POST `/orders/{id}/transition`, POST `/orders/{id}/cancel` | `pages/orders/order-detail-page.tsx`, `services/payments.ts` |
| Modal pembayaran/void | POST `/orders/{id}/payments` dengan `Idempotency-Key`, POST `/payments/{paymentId}/void` | `pages/payments/payment-modal.tsx`, `payment-void-modal.tsx`, `services/payments.ts` |
| Nota | GET `/invoices/{orderId}`, membuka `/api/v1/invoices/{orderId}/html`; dapat menyalin teks atau membuka tautan WhatsApp dari data invoice | `pages/invoices/invoice-modal.tsx`, `services/invoices.ts` |
| Pelanggan | GET `/customers` dengan opsional `search`, POST `/customers`, PUT `/customers/{id}` | `pages/customers/customers-page.tsx` |
| Layanan | GET `/services`, POST `/services`, PUT `/services/{id}` | `pages/services/services-page.tsx` |
| Pegawai | GET `/users`, POST `/users`, POST `/users/{id}/deactivate` | `pages/users/users-page.tsx` |
| Pengaturan | GET dan PATCH `/business`; GET dan PATCH `/settings` | `pages/settings/settings-page.tsx` |
| Pengeluaran | GET `/expenses` dengan filter kategori/tanggal, POST `/expenses`, DELETE `/expenses/{id}` | `pages/expenses/expenses-page.tsx`, `services/expenses.ts` |
| Logistik nonkurir | GET `/pickup-delivery/requests`, GET `/pickup-delivery/tasks`, GET `/users`, GET `/services`; POST `/pickup-delivery/requests/{id}/confirm`, `/reject`, `/convert-order`; POST `/pickup-delivery/tasks` | `pages/delivery/delivery-page.tsx`, `services/pickup-delivery.ts` |
| Logistik kurir | GET `/pickup-delivery/tasks/my-tasks`, POST `/pickup-delivery/tasks/{id}/status` | `pages/delivery/delivery-page.tsx`, `services/pickup-delivery.ts` |
| Laporan | GET `/reports/orders`, `/reports/finances`, `/reports/outstanding`; GET `/reports/export/orders.csv`, `/reports/export/payments.csv`, `/reports/export/expenses.csv` dengan rentang tanggal | `pages/reports/reports-page.tsx`, `services/reports.ts` |
| Tracking publik | GET `/tracking/{token}` | `pages/tracking/public-tracking-page.tsx`, `services/tracking.ts` |

`services/tracking.ts` juga mendefinisikan POST `/tracking/{token}/cancel`, tetapi halaman tracking yang diperiksa hanya memanggil `getTrackingData`. Demikian pula wrapper detail pickup/task dan URL thermal invoice tersedia dalam services, tetapi bukan bukti ada aksi UI yang memakainya.

## Perilaku penting dan risiko integrasi

1. `OrderDetailPage:handleCancelOrder` mengirim `{reason: cancelReason}`. Kontrak `backend/app/modules/orders/router.py:cancel_order` meminta body `cancellation_reason` dan `expected_version`; request yang dibuat layar tersebut tidak sesuai dan berpotensi mendapat 422 sebelum logika pembatalan dijalankan.
2. `PaymentModal:handleSubmit` membuat idempotency key baru setiap kali submit. Setelah respons tidak diterima, submit ulang menghasilkan key berbeda, sehingga perlindungan retry dengan key yang sama tidak otomatis terjadi. Keputusan akhir tetap bergantung pada validasi pembayaran backend.
3. `SettingsPage:handleSave` mengirim PATCH profil dan pengaturan secara paralel dengan `Promise.all`. Salah satu request dapat sukses ketika yang lain gagal; UI menampilkan error tanpa rollback atas request yang sukses.
4. `DeliveryPage` mengubah kegagalan GET users/services menjadi array kosong; layar bisa tetap tampil tetapi pilihan kurir atau layanan tidak tersedia tanpa menunjukkan penyebab spesifik. Dashboard memperlakukan overdue gagal sebagai kosong dengan cara serupa.
5. `apiClient` tidak melakukan sinkronisasi auth context untuk semua 401. Sesi yang berakhir saat layar terbuka bisa menghasilkan error lokal hingga sesi diperiksa ulang atau aplikasi dimuat ulang.
