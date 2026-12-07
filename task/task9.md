
# TASK 9 — E-LAUNDRY 2.0

# PROFESSIONAL FRONTEND UI/UX REDESIGN & EXPERIENCE IMPROVEMENT

## EXECUTION MODE — IMPLEMENT THE DESIGN DIRECTLY IN THE EXISTING FRONTEND

### Principal UI/UX Designer × Senior React Engineer × Design System Architect

### Scope: FRONTEND ONLY — DO NOT MODIFY BACKEND

---

# 1. PRIMARY MISSION

Berperan sebagai:

- Principal Product Designer
- Senior UI/UX Engineer
- Senior Frontend Engineer (React + TypeScript)
- Design System Architect
- Accessibility Specialist
- Interaction & Motion Designer
- Mobile-First Product Designer
- Frontend QA Engineer

Lakukan **redesign dan peningkatan menyeluruh UI/UX E-Laundry 2.0**, terutama dashboard internal untuk Owner/Admin/Kasir, menggunakan referensi gambar desain yang diberikan.

Goal utama:

**MENCIPTAKAN FRONTEND E-LAUNDRY 2.0 YANG PROFESIONAL, MODERN, MUDAH DIGUNAKAN, KONSISTEN, RESPONSIF, CEPAT, DAN SIAP DIGUNAKAN DALAM OPERASIONAL LAUNDRY SEHARI-HARI.**

Jangan berhenti pada audit atau memberikan rekomendasi.

Lakukan perubahan frontend secara nyata, kemudian jalankan build, tests, responsive validation, dan visual inspection.

Jangan membuat ulang proyek dari nol.

Jangan membuat aplikasi demo baru.

Jangan mengganti alur bisnis, kontrak API, atau sistem autentikasi existing.

**REDESIGN THE EXISTING PRODUCT, NOT A SEPARATE MOCKUP.**

---

# 2. PROJECT WORKSPACE

Project root:

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek`

Frontend:

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\frontend`

Seluruh pekerjaan implementasi difokuskan pada direktori frontend.

## Source of Truth

Baca dokumen berikut secara READ-ONLY:

- `doc/PRD.md`
- `doc/TRD.md`
- `doc/AFD.md`
- `doc/DBD.md`
- `doc/BSD.md`
- `doc/IPD.md`
- `doc/SKILLS-CATALOG.md`
- `AGENTS.md`
- `doc/CODEGRAPH-GUIDE.md`

Khusus UI/UX, **DBD.md merupakan sumber utama persyaratan desain**, sedangkan PRD dan AFD menentukan fitur, role, workflow, dan perilaku operasional.

Gunakan desain referensi E-Laundry 2.0 yang disertakan oleh pengguna sebagai arahan visual.

Jika gambar referensi belum tersedia di workspace Codex, jangan mengarang path file. Gunakan deskripsi visual dan palette pada task ini sebagai referensi sementara.

## Strict Scope

ALLOWED:

- Frontend source code.
- Frontend components.
- Frontend pages.
- Frontend layouts.
- Frontend CSS.
- Frontend assets.
- Frontend routing presentation.
- Frontend test files.
- Frontend UI testing configurations.
- Frontend dependencies jika benar-benar diperlukan.
- Frontend-specific documentation/report.

PROHIBITED:

- Mengubah backend source code.
- Mengubah FastAPI routers.
- Mengubah SQLAlchemy models.
- Mengubah database.
- Mengubah Alembic migrations.
- Mengubah auth/session implementation pada backend.
- Mengubah API contract.
- Mengubah PRD/TRD/AFD/DBD/BSD/IPD.
- Menghapus fitur existing.
- Mengubah aturan bisnis.
- Mengubah status enum.
- Menonaktifkan authorization atau CSRF.

**BACKEND MUST REMAIN UNTOUCHED.**

---

# 3. MANDATORY PROJECT SKILLS

Gunakan project skills yang sudah disediakan.

## Skill 1 — antislop-ui

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\.agents\skills\antislop-ui`

Gunakan untuk menghindari tampilan AI-generated generic, layout monoton, visual yang tidak matang, dekorasi berlebihan, dan komponen tanpa karakter desain.

## Skill 2 — antislop-layoutmobile

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\.agents\skills\antislop-layoutmobile`

Gunakan untuk membangun responsive mobile layout yang benar-benar usable, bukan hanya mengecilkan tampilan desktop.

## Skill 3 — antislop-copywriting

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\.agents\skills\antislop-copywriting`

Gunakan untuk memperbaiki:

- Bahasa antarmuka.
- Label tombol.
- Deskripsi.
- Empty states.
- Error messages.
- Confirmation dialogs.
- Toast feedback.
- Form helper text.
- Bahasa operasional laundry.

Semua microcopy harus natural, jelas, singkat, dan berbahasa Indonesia.

## Skill 4 — ios-design

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\.agents\skills\ios-design`

Gunakan prinsip:

- Kejelasan hierarki.
- Kualitas touch interaction.
- Navigation clarity.
- Responsiveness.
- Predictable interaction.
- Motion yang natural.
- Readable typography.
- Accessible interactive controls.

Jangan membuat aplikasi menyerupai iOS secara berlebihan; aplikasinya tetap web lintas perangkat.

## Skill 5 — ui-taste

`D:\Kuliah\joki\Kerja Praktek Aqil\kawan aqil\projek\.agents\skills\ui-taste`

Gunakan untuk meningkatkan:

- Design taste.
- Visual composition.
- Layout rhythm.
- Color hierarchy.
- Typography.
- Component consistency.
- Polish.
- Professional finish.

## Other Relevant Skills

1. Baca `AGENTS.md`.
2. Baca `doc/SKILLS-CATALOG.md`.
3. Inspeksi `.agents/skills/`.
4. Pilih skills tambahan yang relevan untuk React, TypeScript, frontend testing, accessibility, animation, dan performance.
5. Baca file `SKILL.md` dari skill sebelum digunakan.
6. Terapkan workflow skill sesuai instruksinya.

Jangan hanya menyebutkan nama skill pada laporan.

**ACTUALLY APPLY THE SKILL RULES TO THE IMPLEMENTATION.**

---

# 4. CODEGRAPH-FIRST FRONTEND AUDIT

Sebelum memodifikasi file:

1. Periksa Git status.
2. Catat perubahan pengguna yang sudah ada.
3. Periksa struktur frontend aktual.
4. Identifikasi entry point React.
5. Identifikasi routing.
6. Identifikasi layout components.
7. Identifikasi existing sidebar.
8. Identifikasi header/topbar.
9. Identifikasi seluruh halaman internal.
10. Identifikasi public pages.
11. Identifikasi design tokens.
12. Identifikasi UI component library existing.
13. Identifikasi animation libraries.
14. Identifikasi icon system.
15. Identifikasi frontend test suites.

Gunakan CodeGraph untuk:

- Component dependencies.
- Router-to-page mapping.
- Shared UI components.
- API consumers.
- Blast radius analysis.
- Affected tests.
- Dead/duplicated UI components.

Jangan melakukan rewrite sebelum memahami struktur yang sudah ada.

Jangan menambahkan komponen duplikat jika komponen existing dapat ditingkatkan.

---

# 5. FINAL VISUAL IDENTITY

## E-Laundry Vibrant Identity

Gunakan palette berikut sebagai fondasi design system.

| Token            | Color       | Hex         | Function                    |
| ---------------- | ----------- | ----------- | --------------------------- |
| Brand Primary    | Hot Magenta | `#FE01D5` | Brand, focus, key accents   |
| Navigation       | Deep Black  | `#080808` | Sidebar, dark surfaces      |
| Secondary Action | Ignite Blue | `#176BFF` | Secondary CTA, progress     |
| Danger           | Alert Red   | `#C00020` | Errors, destructive actions |
| Surface          | Pure White  | `#FFFFFF` | Cards, forms, tables        |
| Workspace        | Soft Gray   | `#F4F5F7` | Application background      |

Supporting colors boleh ditambahkan secara terbatas untuk semantic states:

- Success.
- Warning.
- Information.
- Neutral text.
- Muted borders.
- Disabled controls.

Supporting colors harus mempunyai fungsi yang jelas.

## Color Rules

- Sidebar: Deep Black.
- Active navigation: Hot Magenta.
- Primary brand accent: Hot Magenta.
- Secondary action: Ignite Blue.
- Danger: Alert Red.
- Main background: Soft Gray.
- Surface/card: Pure White.
- Body text: Dark neutral/near-black.
- Border: Neutral cool gray.

**IMPORTANT ACCESSIBILITY RULE**

Hot Magenta `#FE01D5` tidak otomatis memiliki kontras cukup untuk semua kombinasi warna teks.

Jangan memaksakan teks putih kecil pada magenta terang jika gagal WCAG AA.

Gunakan dark text pada magenta bila kontras memadai, atau buat accessible darker interaction variant yang masih konsisten dengan identitas magenta.

Verifikasi warna menggunakan contrast calculation, bukan asumsi visual.

Jangan menggunakan magenta untuk seluruh komponen.

Gunakan magenta secara strategis agar hierarki visual tetap jelas.

---

# 6. THE 25 PROFESSIONAL UI/UX PRINCIPLES

Terapkan 25 prinsip berikut secara sadar pada desain, bukan sekadar menuliskannya dalam laporan.

## 01 — Jakob's Law

Gunakan pola dashboard, navigasi, formulir, tabel, dan pencarian yang familiar bagi pengguna aplikasi bisnis.

## 02 — Hick's Law

Kurangi pilihan yang membingungkan.

Kelompokkan menu secara logis dan gunakan progressive disclosure.

## 03 — Fitts's Law

Tombol utama dan target interaksi harus mudah dijangkau serta cukup besar untuk sentuhan.

## 04 — Miller's Law

Hindari menyajikan terlalu banyak informasi sekaligus.

Gunakan grouping, tab, dan ringkasan.

## 05 — Aesthetic-Usability Effect

Desain harus rapi dan menarik, tetapi tidak boleh mengorbankan fungsi.

## 06 — Doherty Threshold

Berikan respons cepat atas tindakan pengguna.

Tampilkan feedback segera, loading states, dan optimistic UI hanya jika aman.

## 07 — Tesler's Law

Jangan memindahkan kompleksitas operasional sistem ke pengguna.

Sederhanakan pengisian formulir dan langkah transaksi.

## 08 — Von Restorff Effect

Aksi utama harus mudah dikenali melalui kontras, posisi, dan hierarchy.

## 09 — Zeigarnik Effect

Tunjukkan progres untuk pekerjaan atau formulir yang belum selesai.

## 10 — Goal Gradient Effect

Buat progres penyelesaian tugas terlihat jelas.

## 11 — Peak-End Rule

Buat completion, confirmation, dan error recovery menjadi pengalaman yang baik.

## 12 — Serial Position Effect

Tempatkan navigasi dan tindakan penting di posisi mudah ditemukan.

## 13 — Law of Proximity

Kelompokkan informasi berdasarkan hubungan fungsi.

## 14 — Law of Similarity

Gunakan komponen, warna, dan ukuran konsisten untuk fungsi yang serupa.

## 15 — Law of Common Region

Gunakan card, border, dan section untuk mengelompokkan informasi relevan.

## 16 — Law of Uniform Connectedness

Hubungkan status dan tahapan proses dengan timeline/stepper yang jelas.

## 17 — Law of Prägnanz

Utamakan bentuk dan organisasi visual yang sederhana.

## 18 — Figure-Ground Principle

Gunakan kontras surface dan background agar konten mudah dipisahkan.

## 19 — Occam's Razor

Hindari dekorasi, elemen, atau dependensi yang tidak diperlukan.

## 20 — Pareto Principle

Prioritaskan peningkatan pada aktivitas yang paling sering digunakan:

- Membuat pesanan.
- Mencari pelanggan.
- Memperbarui status.
- Menerima pembayaran.
- Melihat antrean.

## 21 — Postel's Law

Terima input pengguna yang wajar secara fleksibel, tetapi tampilkan output secara konsisten. Jangan melemahkan backend validation.

## 22 — Parkinson's Law

Buat workflow pendek dan efisien agar pekerjaan tidak memakan waktu berlebihan.

## 23 — Cognitive Load Reduction

Kurangi jumlah keputusan dan informasi yang perlu diingat pengguna.

## 24 — Error Prevention & Recovery

Gunakan validasi inline, confirmation dialog, undo bila aman, serta pesan error yang membantu.

## 25 — Visibility of System Status

Selalu informasikan status proses, pembayaran, transaksi, loading, error, dan keberhasilan.

## Acceptance

Setiap prinsip harus tercermin pada perubahan nyata yang relevan.

Tidak perlu memaksakan semua prinsip pada setiap komponen.

Catat contoh penerapan masing-masing dalam laporan akhir.

---

# 7. GOLDEN RATIO DESIGN SYSTEM

Gunakan Golden Ratio:

`φ ≈ 1.618`

Sebagai panduan proporsi visual, bukan aturan matematis kaku.

Contoh penerapan:

- Proporsi area utama terhadap area pendukung.
- Balance dashboard analytics dan status summary.
- Typography hierarchy.
- Card compositions.
- Illustration-to-text proportions.
- Whitespace distribution.

Untuk dashboard analytics, gunakan rasio komposisi mendekati:

`Primary content : Supporting content = 1.618 : 1`

Bila ruang dan konten memungkinkan.

## Spacing System

Gunakan spacing scale yang konsisten:

`4 / 8 / 12 / 16 / 24 / 32 / 40 / 48 px`

## Border Radius

Gunakan ukuran konsisten berdasarkan component hierarchy:

- Small controls: 8–10px.
- Buttons and inputs: 10–12px.
- Standard cards: 14–16px.
- Large panels: 18–20px.
- Dialogs: 18–24px.

Jangan menerapkan radius besar pada semua elemen tanpa alasan.

## Typography

Gunakan font sans-serif profesional yang sudah tersedia di proyek atau yang sesuai dengan stack.

Rekomendasi:

- Inter.
- Plus Jakarta Sans.
- Geist.

Pilih satu keluarga utama yang konsisten.

Utamakan font lokal/self-hosted jika sudah tersedia.

Pastikan:

- Heading hierarchy jelas.
- Label mudah dibaca.
- Angka KPI menonjol.
- Tabel nyaman dipindai.
- Form tidak terlalu kecil.
- Rupiah mudah dibedakan.
- Status tidak bergantung pada warna saja.

---

# 8. TOP PRIORITY — FIXED SIDEBAR & INDEPENDENT CONTENT SCROLL

## CRITICAL LAYOUT REQUIREMENT

Pada desktop, sidebar harus:

1. Memiliki ukuran lebar tetap.
2. Menempati tinggi viewport penuh.
3. Tetap pada posisi meskipun konten kanan panjang.
4. Tidak ikut bergerak ketika main content di-scroll.
5. Tidak berubah lebar ketika berpindah halaman.
6. Tidak bergeser ketika membuka dialog.
7. Tidak menyebabkan layout shift.
8. Memiliki navigasi yang konsisten pada seluruh internal routes.

## Desktop Sidebar Width

Gunakan design token:

`--sidebar-width: 272px`

Nilai tersebut adalah baseline desktop yang dapat disesuaikan sedikit setelah review visual.

**Jangan membuat sidebar melebar atau menyempit secara otomatis akibat isi halaman.**

## Desktop Layout Architecture

Implementasikan konsep:

```text
┌──────────────────────────────────────────────────────┐
│                     APP SHELL                        │
├────────────────┬─────────────────────────────────────┤
│                │ TOP BAR / SEARCH / PROFILE          │
│ FIXED SIDEBAR  ├─────────────────────────────────────┤
│                │                                     │
│ Width: 272px   │      SCROLLABLE MAIN CONTENT        │
│ Height: 100dvh │                                     │
│                │ KPI CARDS                           │
│ Navigation     │ CHARTS                              │
│                │ TABLES                              │
│                │ FORMS                               │
│                │                                     │
│                │                  ↕ Independent      │
│                │                    Vertical Scroll  │
└────────────────┴─────────────────────────────────────┘
```

## Required Behavior

Gunakan satu scroll container utama pada area kanan.

Contoh prinsip CSS:

```css
.app-shell {
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  width: 100%;
  height: 100dvh;
  overflow: hidden;
}

.app-sidebar {
  height: 100dvh;
  min-height: 0;
  overflow: hidden;
}

.app-main {
  min-width: 0;
  min-height: 0;
  height: 100dvh;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
}
```

Ini hanya pola konseptual. Sesuaikan dengan arsitektur layout aktual.

Jika sidebar berisi banyak item pada layar dengan tinggi kecil, navigasi sidebar boleh memiliki internal scroll sendiri tanpa menggeser seluruh sidebar.

Top bar dapat memakai sticky positioning di dalam main scroll area.

Pastikan:

- Tidak ada double vertical scrollbar yang membingungkan.
- Tidak ada horizontal page overflow.
- Sidebar selalu terlihat pada desktop.
- Fokus keyboard tetap bekerja.
- Scroll restoration bekerja ketika berpindah route.
- Dialog/overlay tidak merusak scroll container.
- Sticky header tidak menutupi judul/anchor.
- Chart dan tabel berukuran besar tidak memperlebar viewport.

## TABLE SCROLL POLICY

Jika sebuah tabel terlalu lebar:

- Gunakan horizontal scroll hanya pada area tabel.
- Atau ubah menjadi card/list layout pada mobile.
- Jangan menyebabkan seluruh halaman memiliki horizontal scrolling.

## Desktop Navigation

Sidebar harus menggunakan:

- Deep Black `#080808`.
- Logo E-Laundry 2.0.
- Lucide icons yang sesuai.
- White/muted labels.
- Magenta active state.
- Clear hover/focus states.
- Consistent item heights.
- Logical grouping.
- Collapsible groups jika benar-benar diperlukan.
- Role-aware navigation.
- Logout/settings pada lokasi yang mudah ditemukan.

Jangan menambahkan menu yang tidak memiliki route/fungsi aktual.

---

# 9. DASHBOARD ADMIN REDESIGN

Dashboard harus menjadi pusat kontrol yang mudah dipahami dalam beberapa detik.

Pengguna seharusnya langsung tahu:

1. Berapa pesanan hari ini?
2. Berapa pembayaran yang diterima?
3. Berapa cucian sedang diproses?
4. Berapa yang terlambat?
5. Apa pekerjaan yang perlu ditindaklanjuti?
6. Bagaimana membuat pesanan baru?

## A. Top Bar

Implementasikan:

- Global search jika API dan fitur existing mendukung.
- Search icon.
- Keyboard shortcut hanya jika benar-benar bekerja.
- Notification indicator jika fitur tersedia.
- Role/user profile.
- Active business/outlet information jika memang tersedia.
- Date filter jika didukung.
- Accessible dropdown interactions.

Jangan membuat search bar yang terlihat aktif tetapi tidak bekerja.

Jangan membuat notifikasi palsu.

Jika suatu fungsi belum tersedia, gunakan tindakan existing yang benar-benar bisa dilakukan atau hilangkan.

## B. KPI Cards

Gunakan card untuk:

- Total pesanan.
- Pembayaran diterima.
- Pesanan diproses / pelanggan aktif sesuai data yang tersedia.
- Pesanan terlambat.
- Sisa tagihan/piutang jika relevan.

Gunakan:

- Semantic icon.
- Clear label.
- Large value.
- Supporting description.
- Comparison/trend hanya jika datanya memang tersedia.
- Appropriate semantic colors.

Jangan hardcode angka contoh seperti 128 pesanan atau Rp2.480.000.

Seluruh nilai harus menggunakan existing application API/data layer.

## C. Analytics

Gunakan visualisasi yang sesuai data:

- Revenue/payment trend.
- Order status distribution.
- Overdue order count.
- Recent orders.

Gunakan chart library existing bila tersedia.

Jika belum tersedia dan chart benar-benar dibutuhkan, evaluasi Recharts atau library ringan yang cocok dengan React.

Hindari memasukkan library grafik besar hanya untuk dekorasi.

## D. Quick Actions

Prioritaskan:

- Tambah Pesanan.
- Cari Pesanan.
- Tambah Pelanggan.
- Lihat Tagihan Belum Lunas.
- Lihat Penjemputan.

Hanya tampilkan actions yang sesuai role dan tersedia di aplikasi.

**Jangan menambahkan Scan Barcode sebagai fitur baru jika belum ada dalam PRD dan implementasi.**

Jangan menampilkan tombol yang tidak berfungsi.

## E. Recent Orders

Buat tabel yang mudah dibaca.

Gunakan:

- Order number.
- Customer.
- Service summary.
- Total.
- Payment status.
- Operational status.
- Date/time.
- Relevant action.

Tambahkan:

- Appropriate status badges.
- Clear row hover.
- Accessible action menu.
- Loading skeleton.
- Empty state.
- Error state.

Gunakan pagination jika memang tersedia.

---

# 10. REDESIGN ALL EXISTING FRONTEND PAGES

Lakukan redesign secara konsisten pada seluruh halaman aktual.

## 10.1 Login

- Deep Black + Hot Magenta.
- Clean centered layout.
- Strong logo/brand identity.
- Clear labels.
- Password visibility toggle.
- Helpful error messages.
- Keyboard accessible.
- Mobile responsive.

## 10.2 Dashboard

- Soft Gray workspace.
- White cards.
- Magenta primary highlights.
- Blue secondary data visualization.
- Clear KPI hierarchy.

## 10.3 Orders List

- Professional searchable table.
- Status filters.
- Date filters.
- Readable payment/status badges.
- Easy add-order CTA.
- Responsive mobile cards.
- Clear row actions.

## 10.4 Order Creation

Utamakan efisiensi kasir:

- Pilih atau tambah pelanggan.
- Pilih layanan.
- Berat atau jumlah.
- Pricing preview.
- Notes.
- Estimasi selesai.
- Order summary.
- Submit confirmation.

Jangan membuat form terlalu panjang.

Gunakan pengelompokan dan progressive disclosure.

Harga final tetap berasal dari backend.

## 10.5 Order Detail

- Clear order identity.
- Payment information.
- Timeline status.
- Service details.
- Handoff information.
- Invoice access.
- Role-appropriate actions.

Gunakan canonical backend status values.

Jangan mengubah enum.

## 10.6 Customers

- Easy customer search.
- Clear contact information.
- Transaction history.
- Quick create/edit flows.
- Duplicate-phone warning jika sudah didukung.
- Privacy-aware presentation.

## 10.7 Services

- Service cards/table.
- Price editing UI for authorized roles.
- Service type and unit.
- Active/inactive status.
- Clear save confirmation.

## 10.8 Payments

- Clear total bill.
- Amount already paid.
- Remaining balance.
- Payment method.
- Payment entry form.
- Overpayment prevention feedback.
- Void UI only for authorized role.

Jangan menghitung ulang uang dengan floating-point yang tidak presisi.

## 10.9 Expenses

- Clean expense form.
- Date/category/amount.
- Filters and totals.
- Destructive action confirmation.
- Alert Red digunakan hanya untuk error atau tindakan berisiko, bukan untuk seluruh pengeluaran secara dekoratif.

## 10.10 Pickup & Delivery

- Pickup request list.
- Assignment controls.
- Courier status.
- Clear pickup/delivery timeline.
- Relevant delivery actions.
- Mobile-first courier view.

## 10.11 Reports

- Financial summary.
- Clear period filters.
- Charts where appropriate.
- CSV export.
- Loading and empty states.
- Correct financial labels.

## 10.12 Settings

- Group settings by purpose.
- Service pricing.
- Business profile.
- Staff accounts.
- Operational configuration.
- Clear save feedback.

## 10.13 Public Tracking

- Clean white surface.
- Magenta/Blue progress indicator.
- Easy-to-read status.
- No login.
- Privacy-conscious information.
- Clear support actions.

## 10.14 Public Pickup

- Mobile-friendly short form.
- Clear step-by-step fields.
- Validation feedback.
- Confirmation state.
- No unnecessary account creation.

Only redesign pages and workflows actually supported by the existing project.

---

# 11. MOBILE-FIRST EXPERIENCE

Jangan memaksakan fixed desktop sidebar pada smartphone.

## Desktop

Width >= 1024px:

- Fixed-width sidebar.
- Independent main content scrolling.
- Multi-column dashboard.
- Full table layouts.

## Tablet

Approx. 768px to 1023px:

- Compact navigation rail atau accessible drawer sesuai UX terbaik.
- Flexible content grid.
- No overflow.
- Touch-friendly controls.

## Mobile

Below 768px:

- Compact app header.
- Accessible hamburger drawer atau bottom navigation untuk aksi utama, mengikuti architecture existing.
- Single-column KPI layout.
- Readable charts.
- Responsive order cards.
- Large buttons.
- Comfortable form spacing.
- No horizontal overflow.

Jika bottom navigation digunakan:

- Maksimum sekitar 4–5 primary destinations.
- Role-aware.
- Clearly labeled.
- Active state obvious.
- Does not cover content.

## Responsive Validation

Wajib uji:

- 320px.
- 360px.
- 375px.
- 390px.
- 430px.
- 768px.
- 1024px.
- 1440px.

Gunakan viewport tersebut sesuai DBD.

Jangan hanya menguji responsive lewat CSS inspection.

Verifikasi pada browser aktual menggunakan Playwright.

---

# 12. ICON SYSTEM

Gunakan **Lucide React** sebagai icon system utama jika sudah tersedia.

Gunakan icon yang relevan dengan domain laundry dan fungsi.

Rekomendasi:

| Function          | Icon                           |
| ----------------- | ------------------------------ |
| Dashboard         | LayoutDashboard                |
| Orders            | ShoppingBasket / ClipboardList |
| Customers         | UsersRound                     |
| Services          | Layers3 / Shirt                |
| Payments          | WalletCards                    |
| Expenses          | Receipt                        |
| Pickup & Delivery | Truck                          |
| Reports           | ChartColumnIncreasing          |
| Settings          | Settings2                      |
| Search            | Search                         |
| Notifications     | Bell                           |
| Add               | Plus                           |
| Calendar          | CalendarDays                   |
| Edit              | Pencil                         |
| Delete            | Trash2                         |
| View              | Eye                            |
| Invoice           | FileText                       |
| Print             | Printer                        |
| Status            | CircleCheck                    |
| Warning           | TriangleAlert                  |
| Loading           | LoaderCircle                   |

Verifikasi nama icon terhadap versi Lucide yang terpasang.

Icon rules:

- Consistent stroke weight.
- Consistent size.
- Consistent visual alignment.
- No excessive icon usage.
- Do not use icons without accessible labels when necessary.
- No random emoji replacing UI icons.
- No multiple conflicting icon libraries.

---

# 13. ANIMATION & MICROINTERACTION SYSTEM

Gunakan motion yang meningkatkan pemahaman interaksi.

Bukan dekorasi semata.

## Animation Library

Pertimbangkan Motion for React jika sudah tersedia atau memang diperlukan.

Gunakan CSS transitions untuk animasi sederhana.

Jangan memasang library tambahan jika CSS cukup.

## Motion Durations

- Hover/focus: 100–160ms.
- Button press: 80–140ms.
- Card/section transitions: 160–240ms.
- Dialog/drawer: 180–280ms.
- Page transition: 180–300ms jika sesuai.

Gunakan easing yang natural.

## Required Microinteractions

1. Sidebar hover state.
2. Active navigation transition.
3. Button hover/press.
4. Input focus ring.
5. Dialog open/close.
6. Dropdown interaction.
7. Loading spinner/skeleton.
8. Toast feedback.
9. Form validation feedback.
10. Tabs and filter transitions.
11. Pagination feedback.
12. Status badges.
13. Payment success state.
14. Order progression feedback.
15. Mobile drawer.
16. Expand/collapse panels.
17. Table row hover.
18. Date picker interactions.

Hindari:

- Endless bouncing.
- Excessive parallax.
- Large motion on every page.
- Over-animated charts.
- Heavy blur effects.
- Constantly moving backgrounds.

Respect:

`prefers-reduced-motion: reduce`

Semua animasi harus tidak memblokir interaksi.

---

# 14. DESIGN SYSTEM & COMPONENT REUSE

Bangun atau perbaiki komponen shared:

- AppShell
- Sidebar
- Topbar
- PageHeader
- StatCard
- StatusBadge
- DataTable
- EmptyState
- ErrorState
- LoadingSkeleton
- SearchInput
- FilterBar
- PrimaryButton
- SecondaryButton
- ConfirmDialog
- PageContainer
- FormField
- SectionCard
- Timeline/Stepper

Gunakan existing shadcn/ui atau Radix primitives jika sudah ada.

Jangan menduplikasi komponen.

Terapkan centralized design tokens.

Usahakan warna, spacing, radius, shadow, dan typography tidak tersebar sebagai hardcoded style pada setiap halaman.

Implementasikan pendekatan scalable design system, tetapi hindari overengineering.

---

# 15. MICROCOPY IMPROVEMENTS

Gunakan bahasa Indonesia yang mudah dipahami pemilik laundry, kasir, staf, dan kurir.

Contoh:

Buruk:
"Submit Transaction"

Lebih baik:
"Simpan Pesanan"

Buruk:
"Invalid Request"

Lebih baik:
"Data belum lengkap. Periksa kembali kolom yang ditandai."

Buruk:
"No Data Available"

Lebih baik:
"Belum ada pesanan hari ini."

Buruk:
"Action Failed"

Lebih baik:
"Pembayaran belum berhasil dicatat. Silakan coba lagi."

Pastikan teks tidak terlalu panjang.

Jangan membuat copywriting marketing pada setiap komponen operasional.

Prioritaskan clarity over personality.

Jangan menampilkan klaim sistem berhasil jika API belum mengonfirmasi keberhasilan.

---

# 16. FRONTEND PERFORMANCE REQUIREMENTS

Audit dan optimalkan:

- Bundle size.
- Route-based lazy loading.
- Component rendering.
- Query caching.
- Unnecessary rerenders.
- Chart rendering.
- Image usage.
- Fonts.
- Animation performance.
- Layout shift.
- Loading state behavior.

Jangan memperkenalkan expensive animation atau large dependencies tanpa alasan.

Pastikan aplikasi tetap terasa ringan pada laptop kasir atau smartphone kelas menengah.

---

# 17. ACCESSIBILITY REQUIREMENTS

Targetkan WCAG 2.2 AA sesuai DBD.

Wajib:

- Semantic HTML.
- Accessible labels.
- Keyboard navigation.
- Focus indicators.
- Focus management.
- Contrast compliance.
- Touch targets sesuai DBD.
- Screen reader support.
- Proper error association.
- Disabled states.
- Logical tab order.
- Accessible dialog.
- Accessible dropdown.
- Reduced motion.

Warna status harus disertai teks.

Jangan menggunakan warna saja untuk menunjukkan lunas, belum lunas, selesai, atau gagal.

Validasi dengan automated tools dan manual keyboard checks.

Jangan mengklaim seluruh WCAG AA sudah terpenuhi hanya karena automated scan lulus.

---

# 18. PRESERVE FRONTEND–BACKEND INTEGRATION

## CRITICAL NON-REGRESSION REQUIREMENTS

Pastikan redesign tidak mengubah:

- API paths.
- HTTP methods.
- Request schemas.
- Response mappings.
- Session cookies.
- CSRF headers.
- RBAC rules.
- Public tracking tokens.
- Order status enums.
- Payment calculations.
- Financial invariants.
- Existing business workflows.

Jangan mengganti actual API calls dengan mock data.

Jangan menghardcode dashboard numbers.

Jangan mengubah role permissions secara visual sehingga fitur terlarang bisa diakses dari UI.

Frontend role awareness tetap harus mengikuti backend authorization.

Jika menemukan backend bug selama redesign:

1. Jangan langsung mengubah backend.
2. Dokumentasikan bug dan langkah reproduksinya.
3. Lanjutkan redesign pada area frontend yang tidak terblokir.
4. Laporkan pada akhir task.

---

# 19. REQUIRED IMPLEMENTATION PHASES

## PHASE 1 — UI/UX Audit

- Read documentation.
- Read skills.
- Inspect CodeGraph.
- Inventory routes.
- Inventory components.
- Audit visual inconsistencies.
- Audit navigation behavior.
- Audit layout structure.
- Audit current frontend tests.

## PHASE 2 — Design Foundation

- Define tokens.
- Typography.
- Spacing.
- Radius.
- Shadows.
- Colors.
- Accessible states.
- Icons.
- Motion patterns.

## PHASE 3 — Desktop App Shell

Implement:

- Fixed desktop sidebar.
- Consistent sidebar width.
- Independent main scroll.
- Professional topbar.
- Active nav.
- Responsive layout transitions.

Prioritize this phase.

## PHASE 4 — Admin Dashboard

Implement:

- KPI cards.
- Analytics sections.
- Order status visualization.
- Recent orders.
- Quick actions.
- Empty/loading/error states.

Use real backend data.

## PHASE 5 — Internal Pages

Redesign:

- Orders.
- Customers.
- Services.
- Payments.
- Expenses.
- Pickup/delivery.
- Reports.
- Settings.

Preserve functional behavior.

## PHASE 6 — Public Pages

Redesign:

- Login.
- Public tracking.
- Public pickup.

## PHASE 7 — Motion & Polish

Add:

- Microinteractions.
- Loading transitions.
- Feedback.
- Consistent iconography.
- Focus states.
- Responsive fine-tuning.

## PHASE 8 — Testing & Visual QA

Run existing:

- TypeScript checks.
- ESLint.
- Frontend build.
- Vitest.
- Playwright.

Run new/updated tests for:

- Sidebar fixed behavior.
- Main scroll independence.
- Desktop navigation.
- Mobile navigation.
- Role-specific menus.
- Responsive layouts.
- Dialog behavior.
- Accessibility.
- Main business journeys.

Use browser screenshot inspection to validate actual layout.

Do not blindly accept visual regression snapshots.

Fix frontend defects and rerun tests.

---

# 20. MANDATORY SIDEBAR ACCEPTANCE TESTS

Write or update automated tests to validate:

1. Desktop sidebar width remains constant at configured width.
2. Sidebar height equals viewport height.
3. Main content is the vertical scrolling region.
4. Body does not create unintended double scrollbars.
5. Scrolling main content does not move desktop sidebar.
6. Navigating between internal routes does not change sidebar dimensions.
7. Long tables do not expand shell width.
8. Sidebar navigation works for each authorized role.
9. Sidebar active state follows the current route.
10. Sidebar navigation remains usable at reduced viewport height.
11. Mobile drawer opens and closes correctly.
12. No horizontal overflow at required viewports.
13. Keyboard navigation and focus behavior remain accessible.

Test using Playwright geometry, scrolling, route transitions, and interaction assertions.

Do not rely solely on class-name assertions.

---

# 21. DESIGN QUALITY GATES

The final UI must satisfy:

## Visual Quality

- Premium, polished appearance.
- Clear information hierarchy.
- Consistent spacing.
- Consistent radius.
- Professional typography.
- Controlled color accents.
- Appropriate icons.
- No random decoration.

## Usability

- Minimal effort for common tasks.
- Easy navigation.
- Easy order creation.
- Clear payment status.
- Visible operational priorities.
- Helpful forms.
- Actionable error messages.

## Responsiveness

- Desktop fixed sidebar.
- Mobile-friendly navigation.
- No horizontal page overflow.
- No clipped buttons.
- No inaccessible dialog controls.
- No overlapping header/content.

## Functional Integrity

- Existing workflows still work.
- No backend changes.
- No API contract changes.
- No auth regressions.
- No hardcoded fake data.

## Technical Quality

- TypeScript passes.
- ESLint passes.
- Build passes.
- Frontend tests pass.
- Critical E2E flows pass.
- Accessibility issues remediated where possible.

Do not claim a gate PASS unless the relevant test has actually been executed.

---

# 22. FINAL REPORT

Create one concise frontend redesign report:

`frontend/UIUX-REDESIGN-REPORT.md`

Include:

## A. Executive Summary

What was redesigned and why.

## B. Skills Applied

List installed skills actually read and used.

## C. Design System

Palette, typography, spacing, radius, icon and motion system.

## D. Sidebar & Scroll Architecture

Describe the final desktop/mobile behavior.

## E. Pages Redesigned

List each page and its improvements.

## F. UI/UX Principles

List all 25 principles with concrete implementation examples.

## G. Golden Ratio Application

Explain meaningful uses of proportional layout.

## H. Source Code Changes

List changed frontend files.

## I. Testing Results

- Build.
- Lint.
- Typecheck.
- Vitest.
- Playwright.
- Responsive matrix.
- Sidebar scroll tests.
- Accessibility checks.

## J. Remaining Issues

List unfinished or blocked work honestly.

## K. Git Change Integrity

Show:

- Baseline git status.
- Final git status.
- Frontend files modified.
- Confirmation backend source files unchanged.
- Confirmation migrations and database unchanged.

Do not create multiple lengthy status reports.

---

# 23. EXECUTION RULES

Do not stop at planning.

Do not produce only a design recommendation.

Do not create a separate static HTML mockup while leaving the React application unchanged.

Do not replace existing pages with placeholder content.

Do not remove existing features.

Do not change backend.

Do not add dead buttons.

Do not use fake dashboards.

Do not introduce unnecessary dependencies.

Do not rewrite the entire application architecture without a compelling reason.

Implement changes incrementally and verify existing behavior.

Preserve uncommitted work.

Do not perform deployment or force push.

If any test fails due to frontend code changes, repair the frontend and rerun the tests.

If external services or backend issues block some tests, mark them as blocked and continue safe frontend work.

---

# 24. FINAL DIRECTIVE

**REDESIGN THE EXISTING E-LAUNDRY FRONTEND.**

**USE THE ATTACHED UI DESIGN REFERENCE.**

**APPLY THE FINAL VIBRANT COLOR PALETTE.**

**APPLY THE 25 PROFESSIONAL UI/UX PRINCIPLES.**

**USE GOLDEN-RATIO-INSPIRED COMPOSITION.**

**MAKE THE ADMIN DASHBOARD EXTREMELY EASY TO USE.**

**IMPLEMENT A FIXED-WIDTH DESKTOP SIDEBAR.**

**MAKE THE RIGHT CONTENT AREA SCROLL INDEPENDENTLY.**

**PRESERVE ALL BACKEND API INTEGRATIONS.**

**IMPROVE MOBILE UX WITHOUT SHRINKING DESKTOP UI.**

**USE THE SPECIFIED PROJECT SKILLS.**

**USE LUCIDE ICONS AND MEANINGFUL MICROINTERACTIONS.**

**TEST THE ACTUAL APPLICATION.**

**FIX ALL FRONTEND REGRESSIONS INTRODUCED BY THIS REDESIGN.**

**DO NOT MODIFY BACKEND CODE OR DATABASE.**

## START IMPLEMENTATION NOW

Mulai dengan membaca instruksi project skills dan melakukan frontend inventory. Setelah itu langsung implementasikan design tokens, fixed sidebar shell, independent content scrolling, dashboard redesign, dan peningkatan halaman lainnya.

Selesaikan pekerjaan dengan frontend yang berjalan, terintegrasi dengan backend existing, responsif, aksesibel, dan memiliki laporan pengujian yang dapat direproduksi.
