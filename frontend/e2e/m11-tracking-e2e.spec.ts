import { expect, test, type APIRequestContext } from '@playwright/test';

const API_BASE = 'http://127.0.0.1:8009/api/v1';

async function loginAsOwner(request: APIRequestContext): Promise<string> {
  const res = await request.post(`${API_BASE}/auth/login`, {
    headers: { Origin: 'http://127.0.0.1:5174' },
    data: { username: 'owner_m8', password: 'Owner123!' },
  });
  expect(res.ok()).toBeTruthy();
  const state = await request.storageState();
  const csrf = state.cookies.find((c) => c.name === 'csrf_token')?.value || '';
  expect(csrf).toBeTruthy();
  return csrf;
}

async function getFirstServiceId(request: APIRequestContext, nameMatch: string): Promise<string> {
  const res = await request.get(`${API_BASE}/services`);
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const items = (Array.isArray(body.data) ? body.data : body.data.items) as Array<{
    id: string;
    name: string;
  }>;
  const found = items.find((s) => s.name.includes(nameMatch));
  expect(found).toBeTruthy();
  return found!.id;
}

async function getFirstCustomerId(request: APIRequestContext): Promise<string> {
  const res = await request.get(`${API_BASE}/customers?limit=20`);
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  const items = (Array.isArray(body.data) ? body.data : body.data.items) as Array<{ id: string }>;
  return items[0].id;
}

async function createOrderAndGetToken(
  request: APIRequestContext,
  csrfToken: string,
  serviceId: string,
  customerId: string,
  quantity: number,
  idemKey: string,
) {
  const createRes = await request.post(`${API_BASE}/orders`, {
    headers: { 'Idempotency-Key': idemKey, 'X-CSRF-Token': csrfToken, Origin: 'http://127.0.0.1:5174' },
    data: {
      customer_id: customerId,
      intake_method: 'DROP_OFF',
      return_method: 'SELF_PICKUP',
      items: [{ service_id: serviceId, quantity }],
    },
  });
  expect(createRes.ok()).toBeTruthy();
  const created = await createRes.json();
  const orderId = created.data.id as string;

  const invRes = await request.get(`${API_BASE}/invoices/${orderId}`);
  expect(invRes.ok()).toBeTruthy();
  const invBody = await invRes.json();
  const trackingUrl = invBody.data.tracking_url as string;
  const token = trackingUrl.split('/track/')[1];
  expect(token).toBeTruthy();

  return {
    orderId,
    orderNumber: created.data.order_number as string,
    version: created.data.version as number,
    totalAmount: Number(created.data.total_amount),
    token,
  };
}

async function transitionOrder(
  request: APIRequestContext,
  csrfToken: string,
  orderId: string,
  toStatus: string,
  expectedVersion: number,
): Promise<number> {
  const payload: Record<string, unknown> = {
    to_status: toStatus,
    reason: `M11 E2E -> ${toStatus}`,
    expected_version: expectedVersion,
  };
  if (toStatus === 'COMPLETED') {
    payload.received_by_name = 'Pelanggan E2E';
  }
  if (toStatus === 'CANCELLED') {
    payload.cancellation_reason = 'Dibatalkan uji E2E M11';
  }
  const res = await request.post(`${API_BASE}/orders/${orderId}/transition`, {
    headers: { 'X-CSRF-Token': csrfToken, Origin: 'http://127.0.0.1:5174' },
    data: payload,
  });
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.data.version as number;
}

test.describe('M11 Full-Stack Public Tracking E2E (TRK-E2E-01..08)', () => {
  test('TRK-E2E-01 & TRK-E2E-02: Live tracking creation, manual Segarkan transition, and COMPLETED terminal state without Sedang Berjalan', async ({
    page,
    request,
  }) => {
    const csrf = await loginAsOwner(request);
    const serviceId = await getFirstServiceId(request, 'Cuci Komplit Kiloan');
    const customerId = await getFirstCustomerId(request);
    const created = await createOrderAndGetToken(
      request,
      csrf,
      serviceId,
      customerId,
      3.5,
      `m11-e2e-01-${Date.now()}`,
    );

    await page.goto(`/track/${created.token}`);
    await expect(page.getByText('Pesanan Telah Diterima')).toBeVisible();
    await expect(page.getByText(created.orderNumber)).toBeVisible();
    await expect(page.getByText('Live update')).toBeVisible();
    await expect(page.getByTestId('last-updated-text')).toContainText('WIB');
    await expect(page.getByText('3,5 KG')).toBeVisible();

    // Advance order through operational lifecycle in real backend
    let ver = await transitionOrder(request, csrf, created.orderId, 'QUEUED', created.version);
    ver = await transitionOrder(request, csrf, created.orderId, 'WASHING', ver);

    // Manual refresh without page reload
    await page.getByRole('button', { name: 'Segarkan status pesanan' }).click();
    await expect(page.getByText('Cucian Sedang Dicuci')).toBeVisible();
    await expect(page.getByText('Sedang Berjalan')).toHaveCount(1);

    // Complete full lifecycle to COMPLETED (pay full amount first per business rules)
    ver = await transitionOrder(request, csrf, created.orderId, 'DRYING', ver);
    ver = await transitionOrder(request, csrf, created.orderId, 'IRONING', ver);
    ver = await transitionOrder(request, csrf, created.orderId, 'QC_PACKING', ver);
    ver = await transitionOrder(request, csrf, created.orderId, 'READY', ver);

    const payRes = await request.post(`${API_BASE}/orders/${created.orderId}/payments`, {
      headers: {
        'X-CSRF-Token': csrf,
        Origin: 'http://127.0.0.1:5174',
        'Idempotency-Key': `m11-pay-${Date.now()}`,
      },
      data: {
        amount: created.totalAmount,
        method: 'CASH',
        reference_note: 'Pelunasan E2E M11',
      },
    });
    expect(payRes.ok()).toBeTruthy();

    await transitionOrder(request, csrf, created.orderId, 'COMPLETED', ver);

    await page.getByRole('button', { name: 'Segarkan status pesanan' }).click();
    await expect(page.getByRole('heading', { name: 'Pesanan Selesai' })).toBeVisible();
    await expect(page.getByTestId('progress-percent')).toHaveText('100%');
    await expect(page.getByText('Sedang Berjalan')).toHaveCount(0);
    await expect(page.getByText('Status final')).toBeVisible();
  });

  test('TRK-E2E-03: Skipped IRONING stage renders Tidak diperlukan on non-ironing service', async ({
    page,
    request,
  }) => {
    const csrf = await loginAsOwner(request);
    const serviceId = await getFirstServiceId(request, 'Bedcover Satuan');
    const customerId = await getFirstCustomerId(request);
    const created = await createOrderAndGetToken(
      request,
      csrf,
      serviceId,
      customerId,
      1,
      `m11-e2e-03-${Date.now()}`,
    );

    let ver = await transitionOrder(request, csrf, created.orderId, 'QUEUED', created.version);
    ver = await transitionOrder(request, csrf, created.orderId, 'WASHING', ver);
    ver = await transitionOrder(request, csrf, created.orderId, 'DRYING', ver);
    ver = await transitionOrder(request, csrf, created.orderId, 'QC_PACKING', ver);
    await transitionOrder(request, csrf, created.orderId, 'READY', ver);

    await page.goto(`/track/${created.token}`);
    await expect(page.getByText('Cucian Siap Diambil')).toBeVisible();
    await expect(page.getByText('Tidak diperlukan')).toBeVisible();
  });

  test('TRK-E2E-04: Interactive step expansion and Rincian Cucian accordion work smoothly', async ({
    page,
    request,
  }) => {
    const csrf = await loginAsOwner(request);
    const serviceId = await getFirstServiceId(request, 'Cuci Komplit Kiloan');
    const customerId = await getFirstCustomerId(request);
    const created = await createOrderAndGetToken(
      request,
      csrf,
      serviceId,
      customerId,
      2,
      `m11-e2e-04-${Date.now()}`,
    );

    await page.goto(`/track/${created.token}`);
    const firstStep = page.getByRole('button', { name: /Diterima/i }).first();
    await firstStep.click();
    await expect(firstStep).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText(/Waktu tercatat:/)).toBeVisible();

    const detailsToggle = page.getByRole('button', { name: /Rincian Cucian/i });
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
  });

  test('TRK-E2E-05: Public PICKUP_REQUEST tracking renders Progres Penjemputan without Status Pembayaran', async ({
    page,
  }) => {
    await page.goto('/pickup');
    await page.locator('#pickup-name').fill('Rina Pekanbaru');
    await page.locator('#pickup-phone').fill('081277889900');
    await page.locator('#pickup-address').fill('Jl. Riau No. 45, Pekanbaru');
    await page.getByRole('button', { name: /Kirim Permintaan Penjemputan/i }).click();
    await expect(page.getByText('Permintaan Jemput Diterima')).toBeVisible({ timeout: 10000 });
    await page.getByRole('link', { name: /Pantau Status Penjemputan/i }).click();

    await expect(page.getByText('Progres Penjemputan')).toBeVisible();
    await expect(page.getByText('Permintaan Jemput Diterima')).toBeVisible();
    await expect(page.getByText('Status Pembayaran')).toHaveCount(0);
  });

  test('TRK-E2E-06: Invalid tracking token renders Tautan Tidak Berlaku', async ({ page }) => {
    await page.goto('/track/invalid-token-m11-404');
    await expect(page.getByText('Tautan Tidak Berlaku')).toBeVisible();
  });

  test('TRK-E2E-07: Cancelling order updates tracking via Segarkan to Pesanan Dibatalkan and Status final', async ({
    page,
    request,
  }) => {
    const csrf = await loginAsOwner(request);
    const serviceId = await getFirstServiceId(request, 'Cuci Komplit Kiloan');
    const customerId = await getFirstCustomerId(request);
    const created = await createOrderAndGetToken(
      request,
      csrf,
      serviceId,
      customerId,
      1,
      `m11-e2e-07-${Date.now()}`,
    );

    await page.goto(`/track/${created.token}`);
    await expect(page.getByText('Pesanan Telah Diterima')).toBeVisible();

    await transitionOrder(request, csrf, created.orderId, 'CANCELLED', created.version);

    await page.getByRole('button', { name: 'Segarkan status pesanan' }).click();
    await expect(page.getByRole('heading', { name: 'Pesanan Dibatalkan' })).toBeVisible();
    await expect(page.getByTestId('progress-percent')).toHaveText('0%');
    await expect(page.getByText('Status final')).toBeVisible();
  });

  test('TRK-E2E-08: Zero horizontal overflow across 8 viewports (320px..1440px)', async ({
    page,
    request,
  }) => {
    const csrf = await loginAsOwner(request);
    const serviceId = await getFirstServiceId(request, 'Cuci Komplit Kiloan');
    const customerId = await getFirstCustomerId(request);
    const created = await createOrderAndGetToken(
      request,
      csrf,
      serviceId,
      customerId,
      4.2,
      `m11-e2e-08-${Date.now()}`,
    );

    const viewports = [
      { width: 320, height: 568 },
      { width: 360, height: 800 },
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.goto(`/track/${created.token}`);
      await expect(page.getByText('Pesanan Telah Diterima')).toBeVisible();

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth;
      });
      expect(overflow, `Horizontal overflow at ${vp.width}x${vp.height}`).toBe(false);
    }
  });
});
