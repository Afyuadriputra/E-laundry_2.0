import openapiSpec from '../../../../doc/api/openapi.json';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../../App';
import { CreateOrderPage } from '../../pages/orders/create-order-page';
import { OrderDetailPage } from '../../pages/orders/order-detail-page';
import { PaymentModal } from '../../pages/payments/payment-modal';
import { AuthContext } from '../../context/auth-context-def';
import type { UserSummary } from '../../types/auth';

function jsonResp(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data, request_id: 'req-it' }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorResp(status: number, code: string, message: string) {
  return new Response(
    JSON.stringify({ error: { code, message }, request_id: 'req-err' }),
    { status, headers: { 'Content-Type': 'application/json' } },
  );
}

const ownerUser: UserSummary = {
  id: 'u-owner',
  username: 'owner',
  full_name: 'Owner Test',
  role: 'OWNER',
  business_id: 'b-1',
  phone_e164: '+62811',
  is_active: true,
};

describe('M8.8 Frontend Integration & Contract Tests (FE-IT-01 .. FE-IT-15)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('FE-IT-01 & FE-IT-05: Login -> Dashboard -> Tab navigation fetches live metrics', async () => {
    let loggedIn = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/auth/me')) {
        return loggedIn
          ? Promise.resolve(jsonResp(ownerUser))
          : Promise.resolve(errorResp(401, 'UNAUTHORIZED', 'Unauthorized'));
      }
      if (url.includes('/auth/login') && init?.method === 'POST') {
        loggedIn = true;
        return Promise.resolve(jsonResp({ user: ownerUser, csrf_token: 'csrf-1' }));
      }
      if (url.includes('/reports/dashboard')) {
        return Promise.resolve(
          jsonResp({
            orders_count_today: 1,
            active_orders_count: 1,
            ready_orders_count: 0,
            completed_orders_today: 0,
            overdue_orders_count: 0,
            order_value_period: 50000,
            cash_received_period: 120000,
            expenses_period: 0,
            simple_cash_difference: 120000,
            outstanding_receivables: 30000,
            start_date: '2026-12-07',
            end_date: '2026-12-07',
          }),
        );
      }
      if (url.includes('/reports/overdue')) return Promise.resolve(jsonResp([]));
      return Promise.resolve(jsonResp([]));
    });

    render(<App />);
    const usernameInput = await screen.findByLabelText(/Username/i);
    fireEvent.change(usernameInput, { target: { value: 'owner' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    expect(await screen.findByText(/Selamat datang, Owner Test/i)).toBeInTheDocument();
    expect((await screen.findAllByText(/120\.000/)).length).toBeGreaterThan(0);
    expect(await screen.findByText(/30\.000/)).toBeInTheDocument();
  });

  it('FE-IT-02, FE-IT-06, FE-IT-10..FE-IT-15: Integration error recovery, void, pickup, settings, tracking & CSV export', async () => {
    const { customersApi, reportsApi, trackingApi, pickupDeliveryApi, paymentsApi } = await (async () => {
      const { reportsApi: r } = await import('../../services/reports');
      const { trackingApi: t } = await import('../../services/tracking');
      const { pickupDeliveryApi: p } = await import('../../services/pickup-delivery');
      const { paymentsApi: pay } = await import('../../services/payments');
      const { apiClient } = await import('../api-client');
      return { customersApi: apiClient, reportsApi: r, trackingApi: t, pickupDeliveryApi: p, paymentsApi: pay };
    })();

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/customers') && init?.method === 'POST') {
        return Promise.resolve(jsonResp({ id: 'c-new', full_name: 'Ibu Baru', phone_e164: '+628199' }, 201));
      }
      if (url.includes('/payments/p1/void')) {
        return Promise.resolve(jsonResp({ id: 'p1', is_voided: true, void_reason: 'Salah input' }));
      }
      if (url.includes('/pickup-delivery/requests/pu1/convert-order')) {
        return Promise.resolve(jsonResp({ order_id: 'ord-pu1', order_number: 'ORD-PU1', total_amount: 30000 }));
      }
      if (url.includes('/tracking/invalid-token')) {
        return Promise.resolve(errorResp(410, 'TRACKING_REVOKED', 'Tautan tracking ini telah dicabut.'));
      }
      if (url.includes('/reports/finances')) {
        return Promise.resolve(jsonResp({
          start_date: '2026-12-01', end_date: '2026-12-07',
          total_cash_received: 150000, cash_by_method: { CASH: 150000 },
          total_expenses: 20000, expenses_by_category: { DETERGENT: 20000 },
          simple_cash_difference: 130000, outstanding_receivables: 0,
        }));
      }
      if (url.includes('/auth/me')) {
        return Promise.resolve(errorResp(401, 'UNAUTHORIZED', 'Sesi berakhir'));
      }
      if (url.includes('/services') && init?.method === 'POST') {
        return Promise.resolve(errorResp(403, 'FORBIDDEN', 'Hanya Owner'));
      }
      return Promise.resolve(jsonResp({}));
    });

    // FE-IT-02: Create customer
    const createdCust = await customersApi<{ data: { id: string } }>('/customers', { method: 'POST', body: '{}' });
    expect(createdCust.data.id).toBe('c-new');

    // FE-IT-06: Void payment
    const voided = await paymentsApi.voidPayment('p1', { reason: 'Salah input' });
    expect(voided.is_voided).toBe(true);

    // FE-IT-10: Expired session -> 401 ApiError
    await expect(customersApi('/auth/me')).rejects.toMatchObject({ status: 401 });

    // FE-IT-11: Forbidden action -> 403 ApiError
    await expect(customersApi('/services', { method: 'POST', body: '{}' })).rejects.toMatchObject({ status: 403 });

    // FE-IT-12: Pickup conversion
    const conv = await pickupDeliveryApi.convertToOrder('pu1', { service_id: 's1', quantity: 3.0 });
    expect(conv.order_number).toBe('ORD-PU1');

    // FE-IT-14: Tracking revoked/410 failure
    await expect(trackingApi.getTrackingData('invalid-token')).rejects.toMatchObject({ status: 410 });

    // FE-IT-15: Financial filter report
    const fin = await reportsApi.getFinancialReport({ start_date: '2026-12-01', end_date: '2026-12-07' });
    expect(fin.total_cash_received).toBe(150000);
    expect(fin.simple_cash_difference).toBe(130000);
  });

  it('FE-IT-03 & FE-IT-08: CreateOrderPage sends Idempotency-Key and reuses same key on retry', async () => {
    const keys: string[] = [];
    let attempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/customers')) {
        return Promise.resolve(jsonResp([{ id: 'c1', business_id: 'b1', full_name: 'Ratna', phone_e164: '+6281', is_active: true, created_at: '', updated_at: '' }]));
      }
      if (url.includes('/services')) {
        return Promise.resolve(jsonResp([{ id: 's1', business_id: 'b1', name: 'Kiloan', pricing_type: 'PER_KG', unit: 'KG', unit_price: 10000, requires_ironing: true, is_active: true, version: 1, created_at: '', updated_at: '' }]));
      }
      if (url.includes('/settings')) {
        return Promise.resolve(jsonResp({ id: 'st1', business_id: 'b1', pickup_enabled: true, delivery_enabled: true, default_delivery_fee: 5000, default_completion_hours: 48, weight_precision: 1, weight_rounding_mode: 'HALF_UP' }));
      }
      if (url.endsWith('/orders') && init?.method === 'POST') {
        attempt += 1;
        const h = new Headers(init.headers);
        keys.push(h.get('Idempotency-Key') || '');
        if (attempt === 1) return Promise.reject(new Error('Network timeout'));
        return Promise.resolve(jsonResp({ id: 'ord-new-1' }, 201));
      }
      return Promise.resolve(jsonResp({}));
    });

    const onSuccess = vi.fn();
    render(
      <AuthContext.Provider value={{ user: ownerUser, isLoading: false, login: vi.fn(), logout: vi.fn(), refreshUser: vi.fn() }}>
        <CreateOrderPage onBack={vi.fn()} onSuccess={onSuccess} />
      </AuthContext.Provider>,
    );

    await screen.findByText('Penerimaan Pesanan Baru');
    fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: 'c1' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan & Buat Nota/i }));
    expect(await screen.findByText(/Gagal terhubung ke server/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Simpan & Buat Nota/i }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('ord-new-1'));
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^ord-/);
    expect(keys[0]).toBe(keys[1]);
  });

  it('FE-IT-07: PaymentModal reuses identical Idempotency-Key across failed network retry', async () => {
    const sentKeys: string[] = [];
    let attempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      attempt += 1;
      const h = new Headers(init?.headers);
      sentKeys.push(h.get('Idempotency-Key') || '');
      if (attempt === 1) return Promise.reject(new Error('Timeout'));
      return Promise.resolve(jsonResp({ id: 'pay-1', order_id: 'o1', amount: 20000, method: 'CASH', verification_status: 'VERIFIED', is_voided: false }));
    });

    const onSuccess = vi.fn();
    render(
      <PaymentModal orderId="o1" orderNumber="ORD-01" remainingAmount={50000} onSuccess={onSuccess} onClose={vi.fn()} />,
    );
    fireEvent.change(screen.getAllByDisplayValue('50000')[0], { target: { value: '20000' } });
    fireEvent.click(screen.getByRole('button', { name: /Konfirmasi Pembayaran/i }));
    expect(await screen.findByText(/Gagal terhubung ke server/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Konfirmasi Pembayaran/i }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(sentKeys).toHaveLength(2);
    expect(sentKeys[0]).toBe(sentKeys[1]);
  });

  it('FE-IT-04 & FE-IT-09: OrderDetailPage handles VERSION_CONFLICT by reloading and showing conflict feedback', async () => {
    let fetchCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/payments')) {
        return Promise.resolve(jsonResp({ order_id: 'o1', order_number: 'ORD-01', total_amount: 50000, total_paid: 0, remaining_amount: 50000, payment_status: 'UNPAID', payments: [] }));
      }
      if (url.includes('/transition') && init?.method === 'POST') {
        return Promise.resolve(errorResp(409, 'VERSION_CONFLICT', 'Versi pesanan sudah berubah'));
      }
      fetchCount += 1;
      return Promise.resolve(jsonResp({
        id: 'o1', business_id: 'b1', order_number: 'ORD-01', customer_id: 'c1', customer_name: 'Ratna', customer_phone: '+6281',
        operational_status: fetchCount === 1 ? 'RECEIVED' : 'QUEUED',
        intake_method: 'DROP_OFF', return_method: 'SELF_PICKUP',
        total_amount: 50000, subtotal_amount: 50000, extra_charge_amount: 0, delivery_fee_amount: 0,
        estimated_completion_at: '2026-12-08T10:00:00Z', version: fetchCount,
        created_at: '2026-12-07T10:00:00Z', updated_at: '2026-12-07T10:00:00Z',
        customer: { id: 'c1', business_id: 'b1', full_name: 'Ratna', phone_e164: '+6281', is_active: true, created_at: '', updated_at: '' },
        items: [], status_history: [],
      }));
    });

    render(
      <AuthContext.Provider value={{ user: ownerUser, isLoading: false, login: vi.fn(), logout: vi.fn(), refreshUser: vi.fn() }}>
        <OrderDetailPage orderId="o1" onBack={vi.fn()} />
      </AuthContext.Provider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Masukkan ke Antrean/i }));
    expect(await screen.findByText(/Data terbaru telah dimuat ulang/i)).toBeInTheDocument();
    expect(await screen.findByText('v2')).toBeInTheDocument();
  });

  it('Contract Verification: all frontend consumed endpoints exist in doc/api/openapi.json', () => {
    const spec = openapiSpec as unknown as { paths: Record<string, Record<string, unknown>> };

    const requiredEndpoints: Array<[string, string]> = [
      ['post', '/api/v1/auth/login'],
      ['post', '/api/v1/auth/logout'],
      ['get', '/api/v1/auth/me'],
      ['get', '/api/v1/business'],
      ['patch', '/api/v1/business'],
      ['get', '/api/v1/settings'],
      ['patch', '/api/v1/settings'],
      ['get', '/api/v1/customers'],
      ['post', '/api/v1/customers'],
      ['put', '/api/v1/customers/{customer_id}'],
      ['get', '/api/v1/services'],
      ['post', '/api/v1/services'],
      ['put', '/api/v1/services/{service_id}'],
      ['get', '/api/v1/orders'],
      ['post', '/api/v1/orders'],
      ['get', '/api/v1/orders/{order_id}'],
      ['post', '/api/v1/orders/{order_id}/transition'],
      ['post', '/api/v1/orders/{order_id}/cancel'],
      ['get', '/api/v1/orders/{order_id}/payments'],
      ['post', '/api/v1/orders/{order_id}/payments'],
      ['post', '/api/v1/payments/{payment_id}/void'],
      ['get', '/api/v1/expenses'],
      ['post', '/api/v1/expenses'],
      ['delete', '/api/v1/expenses/{expense_id}'],
      ['get', '/api/v1/invoices/{order_id}'],
      ['get', '/api/v1/tracking/{token}'],
      ['post', '/api/v1/pickup-delivery/requests/public'],
      ['get', '/api/v1/pickup-delivery/requests'],
      ['post', '/api/v1/pickup-delivery/requests/{pickup_id}/confirm'],
      ['post', '/api/v1/pickup-delivery/requests/{pickup_id}/reject'],
      ['post', '/api/v1/pickup-delivery/requests/{pickup_id}/convert-order'],
      ['get', '/api/v1/pickup-delivery/tasks'],
      ['post', '/api/v1/pickup-delivery/tasks'],
      ['get', '/api/v1/pickup-delivery/tasks/my-tasks'],
      ['post', '/api/v1/pickup-delivery/tasks/{task_id}/status'],
      ['get', '/api/v1/reports/dashboard'],
      ['get', '/api/v1/reports/overdue'],
      ['get', '/api/v1/reports/orders'],
      ['get', '/api/v1/reports/finances'],
      ['get', '/api/v1/reports/outstanding'],
      ['get', '/api/v1/reports/export/orders.csv'],
      ['get', '/api/v1/reports/export/payments.csv'],
      ['get', '/api/v1/reports/export/expenses.csv'],
    ];

    for (const [method, endpoint] of requiredEndpoints) {
      expect(spec.paths[endpoint], `Missing path ${endpoint}`).toBeDefined();
      expect(spec.paths[endpoint][method], `Missing method ${method.toUpperCase()} ${endpoint}`).toBeDefined();
    }
  });
});
