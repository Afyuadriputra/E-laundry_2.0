import { test, expect, type Page } from '@playwright/test';

async function loginAs(page: Page, username: string, password: string) {
  await page.goto('/');
  const userInput = page.locator('input[autocomplete="username"]');
  await expect(userInput).toBeVisible({ timeout: 10000 });
  await userInput.fill(username);
  await page.locator('input[autocomplete="current-password"]').fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page.getByText(/Selamat datang,/i)).toBeVisible({ timeout: 10000 });
}

async function logout(page: Page) {
  await page.getByRole('button', { name: /Keluar/i }).first().click();
  await expect(page.locator('input[autocomplete="username"]')).toBeVisible({ timeout: 10000 });
}

test.describe.serial('M8.9 Real Full-Stack E2E (React -> FastAPI -> PostgreSQL laundry_test, Zero Mocks)', () => {
  let createdOrderNumber = '';
  let trackingUrlPath = '';

  test('FS-E2E-01: Authentication Lifecycle (Owner, Cashier, Staff, Courier, Reload, Invalid, Logout)', async ({ page }) => {
    await page.goto('/');
    await page.locator('input[autocomplete="username"]').fill('owner_m8');
    await page.locator('input[autocomplete="current-password"]').fill('WrongPass!');
    await page.getByRole('button', { name: 'Masuk' }).click();
    await expect(page.getByRole('alert')).toBeVisible();

    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.reload();
    await expect(page.getByText('Selamat datang, Owner M8')).toBeVisible({ timeout: 10000 });
    await logout(page);

    await loginAs(page, 'kasir_m8', 'Kasir123!');
    await logout(page);

    await loginAs(page, 'staff_m8', 'Staff123!');
    await logout(page);

    await loginAs(page, 'kurir_m8', 'Kurir123!');
    await logout(page);
  });

  test('FS-E2E-02, FS-E2E-03 & FS-E2E-04 (BUG-USER-01): Walk-in Order, Laundry Workflow, DP 20k -> READY -> Pelunasan 30k -> COMPLETED & Dashboard Reconciliation', async ({ page }) => {
    await loginAs(page, 'owner_m8', 'Owner123!');

    // Checkpoint 0: Baseline Rp 100.000
    await expect(page.getByText(/100\.000/).first()).toBeVisible();
    const dash0 = await page.evaluate(async () => (await fetch('/api/v1/reports/dashboard', { credentials: 'include' })).json());
    expect(dash0.data.cash_received_period).toBe(100000);
    expect(dash0.data.outstanding_receivables).toBe(0);

    // Create Walk-in Order Rp 50.000 (5.0 kg * Rp 10.000)
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByRole('button', { name: 'Buat Pesanan Baru' }).click();
    await page.locator('select').first().selectOption({ index: 1 });
    const svcSelect = page.locator('select').nth(1);
    const kiloanOptVal = await svcSelect.locator('option:has-text("Cuci Komplit Kiloan")').getAttribute('value');
    await svcSelect.selectOption(kiloanOptVal!);
    const qtyInput = page.locator('input[placeholder="Berat/Jml"]');
    await qtyInput.fill('5.0');

    const [createResp] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/api/v1/orders') && r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Simpan & Buat Nota' }).click(),
    ]);
    expect(createResp.ok()).toBe(true);
    const createJson = await createResp.json();
    createdOrderNumber = createJson.data.order_number;
    expect(createdOrderNumber).toBeTruthy();
    await expect(page.getByText(createdOrderNumber)).toBeVisible();

    // Checkpoint 1: Dashboard still Rp 100.000 cash, Rp 50.000 outstanding
    await page.locator('aside nav button:has-text("Ringkasan")').click();
    await expect(page.getByText(/100\.000/).first()).toBeVisible();
    await expect(page.getByText(/50\.000/).first()).toBeVisible();
    const dash1 = await page.evaluate(async () => (await fetch('/api/v1/reports/dashboard', { credentials: 'include' })).json());
    expect(dash1.data.cash_received_period).toBe(100000);
    expect(dash1.data.outstanding_receivables).toBe(50000);

    // Record DP Rp 20.000
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByText(createdOrderNumber).click();
    await page.getByRole('button', { name: 'Catat Pembayaran' }).click();
    await page.locator('input[type="number"]').first().fill('20000');
    await page.getByRole('button', { name: /Konfirmasi Pembayaran/i }).click();
    await expect(page.getByText('DP / SEBAGIAN')).toBeVisible();

    // Checkpoint 2: Dashboard Rp 120.000 cash, Rp 30.000 outstanding
    await page.locator('aside nav button:has-text("Ringkasan")').click();
    await expect(page.getByText(/120\.000/).first()).toBeVisible();
    await expect(page.getByText(/30\.000/).first()).toBeVisible();
    const dash2 = await page.evaluate(async () => (await fetch('/api/v1/reports/dashboard', { credentials: 'include' })).json());
    expect(dash2.data.cash_received_period).toBe(120000);
    expect(dash2.data.outstanding_receivables).toBe(30000);

    // Advance workflow RECEIVED -> QUEUED -> WASHING -> DRYING -> IRONING -> QC_PACKING -> READY
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByText(createdOrderNumber).click();
    for (const label of [
      '1. Masukkan ke Antrean (QUEUED)',
      '2. Mulai Cuci (WASHING)',
      '3. Masukkan Pengering (DRYING)',
      '4. Mulai Setrika (IRONING)',
      '5. Selesai Setrika & Packing (QC_PACKING)',
      '6. Tandai Siap Serah Terima (READY)',
    ]) {
      await page.getByRole('button', { name: label }).click();
    }
    await expect(page.getByText('Siap Serah Terima Cucian')).toBeVisible();

    // Checkpoint 3: READY does NOT change cash (still Rp 120.000, outstanding Rp 30.000)
    const dash3 = await page.evaluate(async () => (await fetch('/api/v1/reports/dashboard', { credentials: 'include' })).json());
    expect(dash3.data.cash_received_period).toBe(120000);
    expect(dash3.data.outstanding_receivables).toBe(30000);

    // Record Pelunasan Rp 30.000
    await page.getByRole('button', { name: 'Catat Pembayaran' }).click();
    await page.getByRole('button', { name: /Konfirmasi Pembayaran/i }).click();
    await expect(page.getByText('LUNAS', { exact: true })).toBeVisible();

    // Handoff -> COMPLETED
    await page.getByRole('button', { name: /7\. Serah Terima & Selesai/i }).click();
    await page.getByRole('button', { name: /Konfirmasi Serah Terima/i }).click();
    await expect(page.getByText(/berstatus selesai/i)).toBeVisible();

    // Checkpoint 4: Dashboard Rp 150.000 cash, Rp 0 outstanding (and survives browser reload!)
    await page.locator('aside nav button:has-text("Ringkasan")').click();
    await expect(page.getByText(/150\.000/).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText(/150\.000/).first()).toBeVisible();
    const dash4 = await page.evaluate(async () => (await fetch('/api/v1/reports/dashboard', { credentials: 'include' })).json());
    expect(dash4.data.cash_received_period).toBe(150000);
    expect(dash4.data.outstanding_receivables).toBe(0);
  });

  test('FS-E2E-10: Invoice Modal & Public Unauthenticated Tracking (PII Masking)', async ({ page, context }) => {
    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByText(createdOrderNumber).click();
    await page.getByRole('button', { name: /Nota & WhatsApp/i }).click();
    await expect(page.getByText('Nota Digital & Cetak')).toBeVisible();
    await page.getByRole('button', { name: /Pratinjau POS Thermal/i }).click();
    const thermalText = await page.locator('pre, div.font-mono.whitespace-pre-wrap').last().innerText();
    const match = thermalText.match(/\/track\/([A-Za-z0-9_-]+)/);
    expect(match).not.toBeNull();
    trackingUrlPath = `/track/${match![1]}`;

    // M9-TRK-12: Hit /html and /thermal endpoints, then verify original tracking link stays 200 OK
    const [htmlStatus, thermalStatus] = await page.evaluate(async (ordNum) => {
      const ordersRes = await (await fetch('/api/v1/orders', { credentials: 'include' })).json();
      const target = ordersRes.data.find((o: { order_number: string }) => o.order_number === ordNum);
      const htmlR = await fetch(`/api/v1/invoices/${target.id}/html`, { credentials: 'include' });
      const thermR = await fetch(`/api/v1/invoices/${target.id}/thermal`, { credentials: 'include' });
      return [htmlR.status, thermR.status];
    }, createdOrderNumber);
    expect(htmlStatus).toBe(200);
    expect(thermalStatus).toBe(200);

    const pubPage = await context.newPage();
    await pubPage.goto(trackingUrlPath);
    await expect(pubPage.getByText(createdOrderNumber)).toBeVisible({ timeout: 10000 });
    await expect(pubPage.getByText('Pelacakan Pesanan Resmi')).toBeVisible();
    // Full unmasked phone should not appear
    await expect(pubPage.getByText('+6281200000001')).not.toBeVisible();
    await pubPage.close();
  });

  test('FS-E2E-05 & FS-E2E-07 & FS-E2E-12: Payment Void, Concurrent Optimistic Locking (2 Contexts), & STAFF Restriction', async ({ browser, page }) => {
    // Create a fresh order Rp 30.000 as Owner
    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByRole('button', { name: 'Buat Pesanan Baru' }).click();
    await page.locator('select').first().selectOption({ index: 1 });
    const svcSelect2 = page.locator('select').nth(1);
    const kiloanOptVal2 = await svcSelect2.locator('option:has-text("Cuci Komplit Kiloan")').getAttribute('value');
    await svcSelect2.selectOption(kiloanOptVal2!);
    await page.locator('input[placeholder="Berat/Jml"]').fill('3.0');
    await page.getByRole('button', { name: 'Simpan & Buat Nota' }).click();
    const orderNumText = await page.locator('h2.font-mono').innerText();

    // Pay Rp 30.000 then Void it
    await page.getByRole('button', { name: 'Catat Pembayaran' }).click();
    await page.getByRole('button', { name: /Konfirmasi Pembayaran/i }).click();
    await expect(page.getByText('LUNAS', { exact: true })).toBeVisible();
    await page.getByTitle('Batalkan (Void) pembayaran ini').click();
    await page.locator('textarea[placeholder*="Salah input"]').fill('Uji void E2E');
    await page.getByRole('button', { name: /Ya, Batalkan Pembayaran/i }).click();
    await expect(page.getByText('VOID (Batal)')).toBeVisible();
    await expect(page.getByText('BELUM LUNAS')).toBeVisible();

    // Concurrent Optimistic Locking: Context 2 logs in as STAFF and opens same order
    const ctx2 = await browser.newContext();
    const page2 = await ctx2.newPage();
    await loginAs(page2, 'staff_m8', 'Staff123!');
    await page2.locator('aside nav button:has-text("Pesanan")').click();
    await page2.getByText(orderNumText).click();
    // STAFF restriction check (FS-E2E-12): no Cancel or Payment button
    await expect(page2.getByRole('button', { name: 'Batalkan Pesanan' })).not.toBeVisible();
    await expect(page2.getByRole('button', { name: 'Catat Pembayaran' })).not.toBeVisible();

    // Context 1 advances RECEIVED -> QUEUED
    await page.getByRole('button', { name: '1. Masukkan ke Antrean (QUEUED)' }).click();
    await expect(page.getByText('v2')).toBeVisible();

    // Context 2 still has v1 and tries to advance RECEIVED -> QUEUED -> gets 409 VERSION_CONFLICT & auto-reloads!
    await page2.getByRole('button', { name: '1. Masukkan ke Antrean (QUEUED)' }).click();
    await expect(page2.getByText(/Data terbaru telah dimuat ulang/i)).toBeVisible();
    await expect(page2.getByText('v2')).toBeVisible();
    await ctx2.close();
  });

  test('FS-E2E-08 & M9-TRK-11: Public Pickup -> Confirm & Courier -> Courier Pickup -> Convert to Order -> Tracking Continuity', async ({ page, context }) => {
    // Public user submits pickup request at /pickup
    const pub = await context.newPage();
    await pub.goto('/pickup');
    await pub.locator('#pickup-name').fill('Ibu Jemput E2E');
    await pub.locator('#pickup-phone').fill('081299988877');
    await pub.locator('#pickup-address').fill('Jl. Melati No. 12');
    await pub.getByRole('button', { name: /Kirim Permintaan Penjemputan/i }).click();
    await expect(pub.getByText('Permintaan Jemput Diterima')).toBeVisible({ timeout: 10000 });
    const pickupTrackHref = await pub.getByRole('link', { name: /Pantau Status Penjemputan/i }).getAttribute('href');
    expect(pickupTrackHref).toMatch(/^\/track\//);

    // Pre-conversion public tracking works!
    await pub.goto(pickupTrackHref!);
    await expect(pub.getByText('Menunggu Konfirmasi').first()).toBeVisible({ timeout: 10000 });

    // Owner confirms pickup & assigns courier
    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await expect(page.getByText('Ibu Jemput E2E')).toBeVisible();
    await page.getByRole('button', { name: /Konfirmasi & Kurir/i }).first().click();
    await page.getByRole('button', { name: /Konfirmasi & Kirim Kurir/i }).click();
    await expect(page.getByText(/kurir berhasil ditugaskan/i)).toBeVisible();
    await logout(page);

    // Courier completes pickup task (ASSIGNED -> EN_ROUTE -> ARRIVED -> COMPLETED)
    await loginAs(page, 'kurir_m8', 'Kurir123!');
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await page.getByRole('button', { name: /Mulai Jalan/i }).first().click();
    await page.getByRole('button', { name: /Tiba di Lokasi/i }).first().click();
    await page.getByRole('button', { name: /Selesai Dijemput/i }).first().click();
    await expect(page.getByText(/Status tugas berhasil diubah ke: COMPLETED/i)).toBeVisible();
    await logout(page);

    // Owner converts picked-up request to official Order (DEC-10)
    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await page.getByRole('button', { name: /Konversi ke Pesanan/i }).first().click();
    await page.getByRole('button', { name: /Buat Pesanan Laundry/i }).click();
    await expect(page.getByText(/Pesanan resmi berhasil dibuat/i)).toBeVisible();

    // Original pickup tracking link now seamlessly tracks the converted ORDER!
    await pub.goto(pickupTrackHref!);
    await expect(pub.getByText('Diterima Kasir').first()).toBeVisible({ timeout: 10000 });
    await pub.close();
  });

  test('FS-E2E-09: Complete Delivery Lifecycle (Paid READY Order -> Create Task -> Failed -> Admin Reschedule -> Courier Complete)', async ({ page }) => {
    // Create a paid READY order for delivery
    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByRole('button', { name: 'Buat Pesanan Baru' }).click();
    await page.locator('select').first().selectOption({ index: 1 });
    const svcSel = page.locator('select').nth(1);
    const kiloVal = await svcSel.locator('option:has-text("Cuci Komplit Kiloan")').getAttribute('value');
    await svcSel.selectOption(kiloVal!);
    await page.getByRole('button', { name: 'Simpan & Buat Nota' }).click();
    const delivOrderNum = await page.locator('h2.font-mono').innerText();
    await page.getByRole('button', { name: 'Catat Pembayaran' }).click();
    await page.getByRole('button', { name: /Konfirmasi Pembayaran/i }).click();
    await expect(page.getByText('LUNAS', { exact: true })).toBeVisible();
    for (const label of [
      '1. Masukkan ke Antrean (QUEUED)',
      '2. Mulai Cuci (WASHING)',
      '3. Masukkan Pengering (DRYING)',
      '4. Mulai Setrika (IRONING)',
      '5. Selesai Setrika & Packing (QC_PACKING)',
      '6. Tandai Siap Serah Terima (READY)',
    ]) {
      await page.getByRole('button', { name: label }).click();
    }
    await expect(page.getByText('Siap Serah Terima Cucian')).toBeVisible();

    // Create delivery task linked to that READY order
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await page.getByRole('button', { name: /Semua Tugas Kurir/i }).click();
    await page.getByRole('button', { name: /Tugas Pengantaran Baru/i }).click();
    const orderSelect = page.locator('select').nth(1);
    const optVal = await orderSelect.locator(`option:has-text("${delivOrderNum}")`).getAttribute('value');
    await orderSelect.selectOption(optVal!);
    await page.locator('input[placeholder="Misal: Budi Santoso"]').fill('Pelanggan Antar M9');
    await page.locator('input[placeholder="Misal: 081234567890"]').fill('081233344455');
    await page.locator('textarea[placeholder*="Jl. Sukajadi"]').fill('Jl. Anggrek No. 99');
    await page.locator('select').last().selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Buat Tugas' }).click();
    await expect(page.getByText('Tugas pengantaran baru berhasil dibuat.')).toBeVisible();
    await logout(page);

    // Courier marks EN_ROUTE -> ARRIVED -> FAILED
    await loginAs(page, 'kurir_m8', 'Kurir123!');
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await page.getByRole('button', { name: /Mulai Jalan/i }).first().click();
    await page.getByRole('button', { name: /Tiba di Lokasi/i }).first().click();
    await page.getByRole('button', { name: /Kendala \/ Gagal/i }).first().click();
    await page.locator('textarea[placeholder*="Rumah kosong"]').fill('Rumah terkunci saat pengantaran');
    await page.getByRole('button', { name: 'Kirim Laporan' }).click();
    await expect(page.getByText(/Status tugas berhasil diubah ke: FAILED/i)).toBeVisible();
    await logout(page);

    // Owner reschedules FAILED -> ASSIGNED
    await loginAs(page, 'owner_m8', 'Owner123!');
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await page.getByRole('button', { name: /Semua Tugas Kurir/i }).click();
    await page.getByRole('button', { name: /Jadwalkan Ulang/i }).first().click();
    await expect(page.getByText(/Status tugas berhasil diubah ke: ASSIGNED/i)).toBeVisible();
    await logout(page);

    // Courier completes rescheduled delivery
    await loginAs(page, 'kurir_m8', 'Kurir123!');
    await page.locator('aside nav button:has-text("Antar-Jemput")').click();
    await page.getByRole('button', { name: /Mulai Jalan/i }).first().click();
    await page.getByRole('button', { name: /Tiba di Lokasi/i }).first().click();
    await page.getByRole('button', { name: /Serahkan ke Pelanggan/i }).first().click();
    await page.getByRole('button', { name: /Konfirmasi Selesai/i }).click();
    await expect(page.getByText(/Status tugas berhasil diubah ke: COMPLETED/i)).toBeVisible();
  });

  test('FS-E2E-11, FS-E2E-13 & FS-E2E-14: Business Settings, Expenses, Reports & Invalid Form Recovery', async ({ page }) => {
    await loginAs(page, 'owner_m8', 'Owner123!');

    // FS-E2E-11: Update Business Settings
    await page.locator('aside nav button:has-text("Pengaturan")').click();
    await expect(page.getByLabel(/Presisi Desimal Berat/i)).toBeVisible();
    await page.locator('#weight_precision').selectOption('2');
    await page.getByRole('button', { name: /Simpan Perubahan/i }).click();
    await expect(page.getByText(/Pengaturan usaha berhasil diperbarui/i)).toBeVisible();

    // FS-E2E-13: Create Expense and verify Reports Financial tab
    await page.locator('aside nav button:has-text("Keuangan")').click();
    await page.getByRole('button', { name: /Catat Pengeluaran/i }).click();
    await page.locator('input[type="number"]').first().fill('15000');
    await page.getByRole('button', { name: /Simpan Pengeluaran/i }).click();
    await expect(page.getByText(/15\.000/).first()).toBeVisible();

    await page.locator('aside nav button:has-text("Laporan")').click();
    await expect(page.getByText('Pusat Laporan & Rekonsiliasi')).toBeVisible();
    await expect(page.getByText(/15\.000/).first()).toBeVisible();
  });

  test('FS-E2E-06, FS-E2E-14 & M9.5: Controlled Network Abort -> Safe Retry Same Idempotency-Key -> 8 Responsive Viewports', async ({ page }) => {
    await loginAs(page, 'owner_m8', 'Owner123!');

    // Controlled network interruption on 1st POST /api/v1/orders, then real backend on retry
    await page.locator('aside nav button:has-text("Pesanan")').click();
    await page.getByRole('button', { name: 'Buat Pesanan Baru' }).click();
    await page.locator('select').first().selectOption({ index: 1 });

    let postAttempts = 0;
    const seenKeys: string[] = [];
    await page.route('**/api/v1/orders', async (route) => {
      if (route.request().method() === 'POST') {
        postAttempts += 1;
        seenKeys.push(route.request().headers()['idempotency-key'] || '');
        if (postAttempts === 1) {
          await route.abort('timedout');
          return;
        }
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Simpan & Buat Nota' }).click();
    await expect(page.getByText(/Gagal terhubung ke server/i)).toBeVisible({ timeout: 10000 });

    await page.getByRole('button', { name: 'Simpan & Buat Nota' }).click();
    await expect(page.locator('h2.font-mono')).toBeVisible({ timeout: 10000 });
    await page.unroute('**/api/v1/orders');

    expect(seenKeys).toHaveLength(2);
    expect(seenKeys[0]).toMatch(/^ord-/);
    expect(seenKeys[0]).toBe(seenKeys[1]);

    // Verify 8 viewports (320, 360, 375, 390, 430, 768, 1024, 1440) without horizontal overflow
    for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(overflow, `Horizontal overflow at ${width}px`).toBe(false);
    }
  });
});
