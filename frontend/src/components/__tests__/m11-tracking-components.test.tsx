import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicTrackingPage } from '../../pages/tracking/public-tracking-page';
import { trackingApi } from '../../services/tracking';
import type { PublicTrackingRead } from '../../types/tracking';
import { ApiError } from '../../lib/api-client';

function makeTrackingPayload(overrides: Partial<PublicTrackingRead> = {}): PublicTrackingRead {
  return {
    tracking_type: 'ORDER',
    order_number: 'ORD-20261207-001',
    current_status: 'WASHING',
    status_label: 'Sedang Dicuci',
    can_cancel: false,
    created_at: '2026-12-07T03:00:00Z',
    estimated_completion_at: '2026-12-08T10:00:00Z',
    customer_name_masked: 'B*** S***',
    customer_phone_masked: '+62812****89',
    service_summary: [
      {
        service_name: 'Cuci Kering Lipat',
        quantity: '3.25',
        unit: 'kg',
        unit_price: 7000,
        line_total: 22750,
      },
      {
        service_name: 'Bed Cover Besar',
        quantity: '2',
        unit: 'pcs',
        unit_price: 25000,
        line_total: 50000,
      },
    ],
    financial_summary: {
      total_amount: 72750,
      paid_amount: 72750,
      remaining_amount: 0,
      payment_status: 'PAID',
    },
    timeline: [
      { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
      { status: 'QUEUED', status_label: 'Antrean', timestamp: '2026-12-07T03:15:00Z' },
      {
        status: 'WASHING',
        status_label: 'Cuci',
        timestamp: '2026-12-07T04:00:00Z',
        note: 'Dipisah warna putih',
      },
    ],
    business_contact: {
      name: 'Laundry Berkah Pekanbaru',
      phone: '+628123456789',
      address: 'Jl. HR Soebrantas No. 12',
      whatsapp_url: 'https://wa.me/628123456789',
    },
    intake_method: 'WALK_IN',
    return_method: 'SELF_PICKUP',
    ...overrides,
  };
}

describe('M11 Component Tests — PublicTrackingPage (TRK-CT-01..20)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('TRK-CT-01: renders skeleton loading state while initial request is pending', () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockImplementation(() => new Promise(() => {}));
    render(<PublicTrackingPage token="tok-pending-001" />);
    expect(screen.getByLabelText('Memuat status pesanan')).toHaveAttribute('aria-busy', 'true');
  });

  it('TRK-CT-02: COMPLETED order renders 100% progress, success hero, and zero Sedang Berjalan badges', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({
        current_status: 'COMPLETED',
        status_label: 'Selesai',
        timeline: [
          { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
          { status: 'IRONING', status_label: 'Setrika', timestamp: '2026-12-07T06:00:00Z' },
          { status: 'COMPLETED', status_label: 'Selesai', timestamp: '2026-12-07T09:00:00Z' },
        ],
      }),
    );

    render(<PublicTrackingPage token="tok-completed-01" />);
    expect(await screen.findByText('Pesanan Selesai')).toBeInTheDocument();
    expect(screen.getByTestId('progress-percent')).toHaveTextContent('100%');
    expect(screen.queryByText('Sedang Berjalan')).not.toBeInTheDocument();
    expect(screen.getByText('Status final')).toBeInTheDocument();
  });

  it('TRK-CT-03: WASHING active order shows exactly one Sedang Berjalan badge', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());
    render(<PublicTrackingPage token="tok-washing-01" />);
    expect(await screen.findByText('Cucian Sedang Dicuci')).toBeInTheDocument();
    expect(screen.getAllByText('Sedang Berjalan')).toHaveLength(1);
    expect(screen.getByText('Live update')).toBeInTheDocument();
  });

  it('TRK-CT-04: skipped IRONING stage renders Tidak diperlukan badge when READY has no IRONING event', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({
        current_status: 'READY',
        timeline: [
          { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
          { status: 'WASHING', status_label: 'Cuci', timestamp: '2026-12-07T04:00:00Z' },
          { status: 'DRYING', status_label: 'Kering', timestamp: '2026-12-07T05:00:00Z' },
          { status: 'QC_PACKING', status_label: 'QC & Packing', timestamp: '2026-12-07T06:00:00Z' },
          { status: 'READY', status_label: 'Siap Ambil', timestamp: '2026-12-07T07:00:00Z' },
        ],
      }),
    );

    render(<PublicTrackingPage token="tok-skip-iron" />);
    expect(await screen.findByText('Tidak diperlukan')).toBeInTheDocument();
  });

  it('TRK-CT-05: READY hero adapts to DELIVERY return_method', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({ current_status: 'READY', return_method: 'DELIVERY' }),
    );
    render(<PublicTrackingPage token="tok-ready-del" />);
    expect(await screen.findByText('Siap Diantar ke Alamat Anda')).toBeInTheDocument();
  });

  it('TRK-CT-06: CANCELLED order renders Pesanan Dibatalkan hero, 0% progress, and Dihentikan marker', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({
        current_status: 'CANCELLED',
        timeline: [{ status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' }],
      }),
    );
    render(<PublicTrackingPage token="tok-cancel" />);
    expect(await screen.findByText('Pesanan Dibatalkan')).toBeInTheDocument();
    expect(screen.getByTestId('progress-percent')).toHaveTextContent('0%');
    expect(screen.getByText('Dihentikan')).toBeInTheDocument();
  });

  it('TRK-CT-07: PICKUP_REQUEST renders Progres Penjemputan and hides Status Pembayaran', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({
        tracking_type: 'PICKUP_REQUEST',
        order_number: 'PU-2026-01',
        current_status: 'ASSIGNED',
        service_summary: [],
        financial_summary: {
          total_amount: 0,
          paid_amount: 0,
          remaining_amount: 0,
          payment_status: 'UNPAID',
        },
        timeline: [],
      }),
    );
    render(<PublicTrackingPage token="tok-pickup" />);
    expect(await screen.findByText('Progres Penjemputan')).toBeInTheDocument();
    expect(screen.getByText('Kurir Menuju Lokasi Anda')).toBeInTheDocument();
    expect(screen.queryByText('Status Pembayaran')).not.toBeInTheDocument();
  });

  it('TRK-CT-08: clicking a timeline step expands description and note, and clicking again collapses it', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());
    render(<PublicTrackingPage token="tok-step-expand" />);

    const washingBtn = await screen.findByRole('button', { name: /Sedang Berjalan/i });
    expect(washingBtn).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(washingBtn);
    expect(washingBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Dipisah warna putih/)).toBeInTheDocument();

    fireEvent.click(washingBtn);
    expect(washingBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/Dipisah warna putih/)).not.toBeInTheDocument();
  });

  it('TRK-CT-09: Rincian Cucian accordion toggles visibility and formats 3,25 kg and 2 pcs', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());
    render(<PublicTrackingPage token="tok-details" />);

    expect(await screen.findByText('Cuci Kering Lipat')).toBeInTheDocument();
    expect(screen.getByText(/3,25 kg/)).toBeInTheDocument();
    expect(screen.getByText(/2 pcs/)).toBeInTheDocument();

    const toggleBtn = screen.getByRole('button', { name: /Rincian Cucian/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Cuci Kering Lipat')).not.toBeInTheDocument();
  });

  it('TRK-CT-10: empty service_summary renders helpful empty message inside Rincian Cucian', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({ service_summary: [] }),
    );
    render(<PublicTrackingPage token="tok-empty-items" />);
    expect(
      await screen.findByText(/Rincian layanan akan tampil setelah petugas outlet menimbang/),
    ).toBeInTheDocument();
  });

  it('TRK-CT-11: Informasi Pembayaran renders Sisa Tagihan when partially paid', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({
        financial_summary: {
          total_amount: 72750,
          paid_amount: 30000,
          remaining_amount: 42750,
          payment_status: 'PARTIALLY_PAID',
        },
      }),
    );
    render(<PublicTrackingPage token="tok-partial-pay" />);
    expect(await screen.findByText('Sisa Tagihan')).toBeInTheDocument();
    expect(screen.getByText(/42\.750/)).toBeInTheDocument();
  });

  it('TRK-CT-12: displays masked customer info and privacy notice', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());
    render(<PublicTrackingPage token="tok-privacy" />);
    expect(await screen.findByText('B*** S***')).toBeInTheDocument();
    expect(screen.getByText('+62812****89')).toBeInTheDocument();
    expect(
      screen.getByText(/Data pribadi disamarkan untuk melindungi privasi Anda/),
    ).toBeInTheDocument();
  });

  it('TRK-CT-13: Copy Order Number button writes order_number to clipboard and shows Tersalin', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());

    render(<PublicTrackingPage token="tok-copy" />);
    const copyBtn = await screen.findByRole('button', { name: 'Salin nomor pesanan' });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('ORD-20261207-001');
      expect(screen.getByText('Tersalin')).toBeInTheDocument();
    });
  });

  it('TRK-CT-14: Share Tracking Link falls back to clipboard when navigator.share is unavailable', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { share: undefined, clipboard: { writeText } });
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());

    render(<PublicTrackingPage token="tok-share" />);
    const shareBtn = await screen.findByRole('button', { name: 'Bagikan tautan pelacakan' });
    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(writeText).toHaveBeenCalled();
      expect(screen.getByText('Tautan disalin')).toBeInTheDocument();
    });
  });

  it('TRK-CT-15: fatal 410 revoked token shows Tautan Tidak Berlaku without Coba Lagi button', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockRejectedValue(
      new ApiError(410, {
        request_id: 'req-test',
        error: { code: 'TOKEN_REVOKED', message: 'Tautan sudah dicabut oleh outlet.' },
      }),
    );

    render(<PublicTrackingPage token="tok-revoked" />);
    expect(await screen.findByText('Tautan Tidak Berlaku')).toBeInTheDocument();
    expect(screen.getByText('Tautan sudah dicabut oleh outlet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Coba Lagi' })).not.toBeInTheDocument();
  });

  it('TRK-CT-16: initial network failure renders Koneksi Terputus with Coba Lagi button', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockRejectedValue(
      new ApiError(0, {
        request_id: 'req-test',
        error: { code: 'NETWORK_ERROR', message: 'Offline' },
      }),
    );

    render(<PublicTrackingPage token="tok-offline" />);
    expect(await screen.findByText('Koneksi Terputus')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Coba Lagi' })).toBeInTheDocument();
  });

  it('TRK-CT-17: overdue estimated_completion_at shows warning helper text', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({ estimated_completion_at: '2020-01-01T10:00:00Z' }),
    );
    render(<PublicTrackingPage token="tok-overdue" />);
    expect(await screen.findByText(/Melewati perkiraan awal/)).toBeInTheDocument();
  });

  it('TRK-CT-18: null estimated_completion_at shows Menunggu pembaruan', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(
      makeTrackingPayload({ estimated_completion_at: null }),
    );
    render(<PublicTrackingPage token="tok-no-eta" />);
    expect(await screen.findByText('Menunggu pembaruan')).toBeInTheDocument();
  });

  it('TRK-CT-19: Hubungi Outlet via WhatsApp link has safe external attributes', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());
    render(<PublicTrackingPage token="tok-wa" />);
    const waLink = await screen.findByRole('link', { name: /Hubungi Outlet via WhatsApp/i });
    expect(waLink).toHaveAttribute('href', 'https://wa.me/628123456789');
    expect(waLink).toHaveAttribute('target', '_blank');
    expect(waLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('TRK-CT-20: last-updated-text displays Baru saja and WIB time after load', async () => {
    vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeTrackingPayload());
    render(<PublicTrackingPage token="tok-updated" />);
    const updated = await screen.findByTestId('last-updated-text');
    expect(updated).toHaveTextContent(/Terakhir diperbarui:.*Baru saja.*WIB/);
  });
});
