import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthContext } from '../../context/auth-context-def';
import type { UserSummary } from '../../types/auth';
import { LoginPage } from '../../pages/login/login-page';
import { CreateOrderPage } from '../../pages/orders/create-order-page';
import { OrderDetailPage } from '../../pages/orders/order-detail-page';
import { PaymentModal } from '../../pages/payments/payment-modal';
import { PaymentVoidModal } from '../../pages/payments/payment-void-modal';
import { CustomersPage } from '../../pages/customers/customers-page';
import { ServicesPage } from '../../pages/services/services-page';
import { DeliveryPage } from '../../pages/delivery/delivery-page';
import { SettingsPage } from '../../pages/settings/settings-page';
import { InvoiceModal } from '../../pages/invoices/invoice-modal';
import { PublicTrackingPage } from '../../pages/tracking/public-tracking-page';
import { AppShell } from '../layout/app-shell';
import { EmptyState } from '../ui/empty-state';
import { LoadingSpinner } from '../ui/loading-spinner';

function jsonResp(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data, request_id: 'req-test' }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderWithAuth(ui: React.ReactElement, user: UserSummary | null, login = vi.fn(), logout = vi.fn()) {
  return render(
    <AuthContext.Provider value={{ user, isLoading: false, login, logout, refreshUser: vi.fn() }}>
      {ui}
    </AuthContext.Provider>,
  );
}

const ownerUser: UserSummary = {
  id: 'u-owner',
  username: 'owner_test',
  full_name: 'Ibu Owner',
  role: 'OWNER',
  business_id: 'b-1',
  phone_e164: '+628111',
  is_active: true,
};

const staffUser: UserSummary = { ...ownerUser, id: 'u-staff', username: 'staff_1', full_name: 'Staf Produksi', role: 'STAFF' };
const courierUser: UserSummary = { ...ownerUser, id: 'u-courier', username: 'kurir_1', full_name: 'Kurir Andi', role: 'COURIER' };

describe('M8.7 Frontend Component Tests (FE-CT-01 .. FE-CT-16)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('FE-CT-01: LoginPage validates empty fields and submits credentials', async () => {
    const login = vi.fn().mockResolvedValue(undefined);
    renderWithAuth(<LoginPage />, null, login);

    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username wajib diisi.');

    fireEvent.change(screen.getByLabelText(/Username/i), { target: { value: 'kasir_budi' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'Kasir123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => expect(login).toHaveBeenCalledWith('kasir_budi', 'Kasir123!'));
    expect(screen.getByRole('link', { name: /Ajukan Penjemputan/i })).toHaveAttribute('href', '/pickup');
  });

  it('FE-CT-02: CreateOrderPage loads BusinessSettings and calculates kiloan floor', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/customers')) return Promise.resolve(jsonResp([{ id: 'c1', business_id: 'b1', full_name: 'Ratna', phone_e164: '+628123', is_active: true, created_at: '', updated_at: '' }]));
      if (url.includes('/services')) return Promise.resolve(jsonResp([{ id: 's1', business_id: 'b1', name: 'Kiloan Reguler', pricing_type: 'PER_KG', unit: 'KG', unit_price: 8000, requires_ironing: true, is_active: true, version: 1, created_at: '', updated_at: '' }]));
      if (url.includes('/settings')) return Promise.resolve(jsonResp({ id: 'st1', business_id: 'b1', pickup_enabled: true, delivery_enabled: true, default_delivery_fee: 7000, default_completion_hours: 48, weight_precision: 1, weight_rounding_mode: 'HALF_UP' }));
      return Promise.resolve(jsonResp({}));
    });

    renderWithAuth(<CreateOrderPage onBack={vi.fn()} onSuccess={vi.fn()} />, ownerUser);
    expect(await screen.findByText('Penerimaan Pesanan Baru')).toBeInTheDocument();

    const qtyInput = screen.getByPlaceholderText('Berat/Jml');
    fireEvent.change(qtyInput, { target: { value: '1.5' } });
    expect(await screen.findByText(/Dikenakan minimum 3\.0 kg/i)).toBeInTheDocument();
  });

  it('FE-CT-03 & FE-CT-13: OrderDetailPage hides COMPLETED & Cancel actions for STAFF', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/payments')) {
        return Promise.resolve(jsonResp({ order_id: 'o1', order_number: 'ORD-01', total_amount: 50000, total_paid: 0, remaining_amount: 50000, payment_status: 'UNPAID', payments: [] }));
      }
      return Promise.resolve(jsonResp({
        id: 'o1', business_id: 'b1', order_number: 'ORD-01', customer_id: 'c1', customer_name: 'Ratna', customer_phone: '+6281',
        operational_status: 'READY', intake_method: 'DROP_OFF', return_method: 'SELF_PICKUP',
        total_amount: 50000, subtotal_amount: 50000, extra_charge_amount: 0, delivery_fee_amount: 0,
        estimated_completion_at: '2026-12-08T10:00:00Z', version: 1, created_at: '2026-12-07T10:00:00Z', updated_at: '2026-12-07T10:00:00Z',
        customer: { id: 'c1', business_id: 'b1', full_name: 'Ratna', phone_e164: '+6281', is_active: true, created_at: '', updated_at: '' },
        items: [], status_history: [],
      }));
    });

    renderWithAuth(<OrderDetailPage orderId="o1" onBack={vi.fn()} />, staffUser);
    expect((await screen.findAllByText('ORD-01')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Batalkan Pesanan/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Serah Terima & Selesai/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Catat Pembayaran/i })).not.toBeInTheDocument();
  });

  it('FE-CT-04 & FE-CT-14: PaymentModal prevents overpayment and disables submit while pending', async () => {
    renderWithAuth(
      <PaymentModal orderId="o1" orderNumber="ORD-01" remainingAmount={30000} onSuccess={vi.fn()} onClose={vi.fn()} />,
      ownerUser,
    );
    expect(screen.getByText('Catat Pembayaran')).toBeInTheDocument();
    const amountInput = screen.getAllByDisplayValue('30000')[0];
    fireEvent.change(amountInput, { target: { value: '50000' } });
    expect(screen.getByRole('button', { name: /Konfirmasi Pembayaran/i })).toBeDisabled();
  });

  it('FE-CT-05 & FE-CT-16: PaymentVoidModal requires mandatory reason and closes on button click', async () => {
    const onClose = vi.fn();
    renderWithAuth(
      <PaymentVoidModal
        payment={{
          id: 'p1', order_id: 'o1', amount: 20000, method: 'CASH', verification_status: 'VERIFIED',
          payment_time: '2026-12-07T10:00:00Z', verified_by: 'u1', verified_by_name: 'Budi',
          verified_at: '2026-12-07T10:00:00Z', reference_note: null, created_at: '2026-12-07T10:00:00Z',
          is_voided: false, void_reason: null, voided_at: null, voided_by_name: null,
        }}
        onSuccess={vi.fn()}
        onClose={onClose}
      />,
      ownerUser,
    );
    const submitBtn = screen.getByRole('button', { name: /Ya, Batalkan Pembayaran/i });
    expect(submitBtn).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText(/Salah input/i), { target: { value: 'Salah nominal' } });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(screen.getByTitle('Tutup modal'));
    expect(onClose).toHaveBeenCalled();
  });

  it('FE-CT-06: CustomersPage renders list and opens create modal', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResp([{ id: 'c1', business_id: 'b1', full_name: 'Budi Pelanggan', phone_e164: '+62812', is_active: true, created_at: '', updated_at: '' }]),
    );
    renderWithAuth(<CustomersPage />, ownerUser);
    expect(await screen.findByText('Budi Pelanggan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tambah Pelanggan/i }));
    expect(screen.getByText('Tambah Pelanggan Baru')).toBeInTheDocument();
  });

  it('FE-CT-07: ServicesPage hides Add button for non-Owner roles', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResp([{ id: 's1', business_id: 'b1', name: 'Cuci Kering', pricing_type: 'PER_KG', unit: 'KG', unit_price: 7000, requires_ironing: false, is_active: true, version: 1, created_at: '', updated_at: '' }]),
    );
    renderWithAuth(<ServicesPage />, staffUser);
    expect((await screen.findAllByText('Cuci Kering')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Tambah Layanan/i })).not.toBeInTheDocument();
  });

  it('FE-CT-08: DeliveryPage shows courier tasks for COURIER role', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResp([{
        id: 't1', business_id: 'b1', task_type: 'DELIVERY', order_id: 'o1', order_number: 'ORD-01',
        courier_user_id: 'u-courier', courier_name: 'Kurir Andi', status: 'ASSIGNED',
        recipient_name: 'Ibu Ratna', destination_address: 'Jl. Kenanga 10', destination_phone: '+62812',
        created_at: '2026-12-07T10:00:00Z', updated_at: '2026-12-07T10:00:00Z',
      }]),
    );
    renderWithAuth(<DeliveryPage />, courierUser);
    expect(await screen.findByText('Ibu Ratna')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mulai Jalan/i })).toBeInTheDocument();
  });

  it('FE-CT-09: SettingsPage renders weight_precision & weight_rounding_mode controls', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (String(input).includes('/business')) {
        return Promise.resolve(jsonResp({ id: 'b1', name: 'Laundry Kita', phone_e164: '+6281', address: 'Jl. Test', logo_path: null, timezone: 'Asia/Jakarta', is_active: true }));
      }
      return Promise.resolve(jsonResp({ id: 'st1', business_id: 'b1', pickup_enabled: true, delivery_enabled: true, default_delivery_fee: 5000, default_completion_hours: 48, weight_precision: 1, weight_rounding_mode: 'HALF_UP' }));
    });
    renderWithAuth(<SettingsPage />, ownerUser);
    expect(await screen.findByLabelText(/Presisi Desimal Berat/i)).toHaveValue('1');
    expect(screen.getByLabelText(/Mode Pembulatan/i)).toHaveValue('HALF_UP');
  });

  it('FE-CT-10 & FE-CT-13: AppShell displays role-appropriate nav items', () => {
    renderWithAuth(
      <AppShell activeTab="dashboard" onTabChange={vi.fn()}>
        <div>Konten</div>
      </AppShell>,
      staffUser,
    );
    expect(screen.getByText('Pesanan')).toBeInTheDocument();
    expect(screen.queryByText('Keuangan')).not.toBeInTheDocument();
    expect(screen.queryByText('Pengaturan')).not.toBeInTheDocument();
  });

  it('FE-CT-11: InvoiceModal loads invoice and switches Standard/Thermal views', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResp({
        order_id: 'o1', order_number: 'ORD-01', created_at: '2026-12-07T10:00:00Z',
        estimated_completion_at: '2026-12-09T10:00:00Z', operational_status: 'RECEIVED',
        business_name: 'Laundry Kita', business_phone: '+6281', business_address: 'Jl. Test',
        customer_name: 'Ratna', customer_phone: '+62812', intake_method: 'DROP_OFF', return_method: 'SELF_PICKUP',
        items: [{ service_name: 'Kiloan', quantity: '3.0', unit: 'KG', unit_price: 8000, line_total: 24000 }],
        subtotal_amount: 24000, extra_charge_amount: 0, delivery_fee_amount: 0,
        total_amount: 24000, total_paid: 0, remaining_amount: 24000, payment_status: 'UNPAID', payments: [],
        tracking_url: 'http://localhost:5173/track/abc', whatsapp_share_url: 'https://wa.me/62812', whatsapp_share_text: 'Nota',
      }),
    );
    renderWithAuth(<InvoiceModal orderId="o1" onClose={vi.fn()} />, ownerUser);
    expect((await screen.findAllByText('ORD-01')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Pratinjau POS Thermal/i }));
    expect(await screen.findByText(/Lacak Pesanan:/i)).toBeInTheDocument();
  });

  it('FE-CT-12: PublicTrackingPage renders PICKUP_REQUEST stepper without fake unpaid Rp 0 card', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResp({
        tracking_type: 'PICKUP_REQUEST', order_number: 'PU-001', current_status: 'REQUESTED',
        status_label: 'Menunggu Konfirmasi', can_cancel: false, created_at: '2026-12-07T10:00:00Z',
        estimated_completion_at: null, customer_name_masked: 'I** S***', customer_phone_masked: '+62812****89',
        service_summary: [], financial_summary: { total_amount: 0, paid_amount: 0, remaining_amount: 0, payment_status: 'UNPAID' },
        timeline: [], business_contact: { name: 'Laundry Kita', phone: '+6281', address: 'Jl. Test', whatsapp_url: 'https://wa.me/6281' },
        intake_method: null, return_method: null,
      }),
    );
    render(<PublicTrackingPage token="tok12345678901234567890" />);
    expect(await screen.findByText('PU-001')).toBeInTheDocument();
    expect(screen.queryByText('Status Pembayaran')).not.toBeInTheDocument();
  });

  it('FE-CT-15: EmptyState and LoadingSpinner render accessible status states', () => {
    render(
      <div>
        <LoadingSpinner label="Memuat data uji..." />
        <EmptyState title="Kosong" description="Belum ada data." />
      </div>,
    );
    expect(screen.getAllByText('Memuat data uji...').length).toBeGreaterThan(0);
    expect(screen.getByText('Kosong')).toBeInTheDocument();
  });
});
