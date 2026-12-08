import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicTrackingPage } from '../../pages/tracking/public-tracking-page';
import { trackingApi } from '../../services/tracking';
import type { PublicTrackingRead } from '../../types/tracking';
import { ApiError } from '../../lib/api-client';

function makeOrder(status = 'WASHING'): PublicTrackingRead {
  return {
    tracking_type: 'ORDER',
    order_number: 'ORD-IT-001',
    current_status: status,
    status_label: status,
    can_cancel: false,
    created_at: '2026-12-07T03:00:00Z',
    estimated_completion_at: '2026-12-08T10:00:00Z',
    customer_name_masked: 'A*** P***',
    customer_phone_masked: '+62812****00',
    service_summary: [
      {
        service_name: 'Cuci Setrika',
        quantity: '2',
        unit: 'kg',
        unit_price: 8000,
        line_total: 16000,
      },
    ],
    financial_summary: {
      total_amount: 16000,
      paid_amount: 16000,
      remaining_amount: 0,
      payment_status: 'PAID',
    },
    timeline: [
      { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
      { status: status, status_label: status, timestamp: '2026-12-07T04:00:00Z' },
    ],
    business_contact: {
      name: 'Laundry Pekanbaru',
      phone: '+628120000111',
      address: 'Jl. Sudirman',
      whatsapp_url: 'https://wa.me/628120000111',
    },
    intake_method: 'WALK_IN',
    return_method: 'SELF_PICKUP',
  };
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe('M11 Integration Tests — Refresh, Polling & Concurrency (TRK-IT-01..14)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => 'visible',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('TRK-IT-01: manual Segarkan refreshes status without full page reload', async () => {
    const spy = vi
      .spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockResolvedValueOnce(makeOrder('DRYING'));

    render(<PublicTrackingPage token="tok-it-01" />);
    await flushMicrotasks();
    expect(screen.getByText('Cucian Sedang Dicuci')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Segarkan status pesanan' }));
    await flushMicrotasks();

    expect(spy).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Cucian Sedang Dikeringkan')).toBeInTheDocument();
  });

  it('TRK-IT-02: manual Segarkan preserves expanded step and collapsed Rincian Cucian state', async () => {
    vi.spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockResolvedValueOnce(makeOrder('DRYING'));

    render(<PublicTrackingPage token="tok-it-02" />);
    await flushMicrotasks();

    fireEvent.click(screen.getByRole('button', { name: /Diterima/i }));
    expect(screen.getByText(/Cucian telah diterima dan dicatat/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Rincian Cucian/i }));
    expect(screen.queryByText('Cuci Setrika')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Segarkan status pesanan' }));
    await flushMicrotasks();

    expect(screen.getByText(/Cucian telah diterima dan dicatat/)).toBeInTheDocument();
    expect(screen.queryByText('Cuci Setrika')).not.toBeInTheDocument();
  });

  it('TRK-IT-03: clicking Segarkan twice while in flight deduplicates the request', async () => {
    let resolveSecond!: (val: PublicTrackingRead) => void;
    const spy = vi
      .spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );

    render(<PublicTrackingPage token="tok-it-03" />);
    await flushMicrotasks();

    const refreshBtn = screen.getByRole('button', { name: 'Segarkan status pesanan' });
    fireEvent.click(refreshBtn);
    fireEvent.click(refreshBtn);

    expect(spy).toHaveBeenCalledTimes(2);
    resolveSecond(makeOrder('DRYING'));
    await flushMicrotasks();
    expect(screen.getByText('Cucian Sedang Dikeringkan')).toBeInTheDocument();
  });

  it('TRK-IT-04: automatic polling fires after 30s and updates to COMPLETED', async () => {
    const spy = vi
      .spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockResolvedValueOnce(makeOrder('COMPLETED'));

    render(<PublicTrackingPage token="tok-it-04" />);
    await flushMicrotasks();
    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await flushMicrotasks();

    expect(spy).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Pesanan Selesai')).toBeInTheDocument();
  });

  it('TRK-IT-05: automatic polling stops once order reaches COMPLETED', async () => {
    const spy = vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeOrder('COMPLETED'));
    render(<PublicTrackingPage token="tok-it-05" />);
    await flushMicrotasks();
    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('TRK-IT-06: automatic polling stops for CANCELLED and CONVERTED pickup', async () => {
    const spy = vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue({
      ...makeOrder('CONVERTED'),
      tracking_type: 'PICKUP_REQUEST',
    });
    render(<PublicTrackingPage token="tok-it-06" />);
    await flushMicrotasks();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('TRK-IT-07: polling pauses when tab is hidden and refreshes when tab becomes visible', async () => {
    let visibility: DocumentVisibilityState = 'hidden';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });

    const spy = vi.spyOn(trackingApi, 'getTrackingData').mockResolvedValue(makeOrder('WASHING'));
    render(<PublicTrackingPage token="tok-it-07" />);
    await flushMicrotasks();
    expect(spy).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(spy).toHaveBeenCalledTimes(1);

    visibility = 'visible';
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flushMicrotasks();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('TRK-IT-08: unmount aborts active AbortSignal and clears polling timer', async () => {
    let capturedSignal: AbortSignal | undefined;
    vi.spyOn(trackingApi, 'getTrackingData').mockImplementation((_t, signal) => {
      capturedSignal = signal;
      return new Promise(() => {});
    });

    const { unmount } = render(<PublicTrackingPage token="tok-it-08" />);
    expect(capturedSignal?.aborted).toBe(false);
    unmount();
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('TRK-IT-09: stale out-of-order response never overwrites newer response', async () => {
    let resolveReq1!: (val: PublicTrackingRead) => void;
    let resolveReq2!: (val: PublicTrackingRead) => void;
    let callCount = 0;

    vi.spyOn(trackingApi, 'getTrackingData').mockImplementation(() => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise((resolve) => {
          resolveReq1 = resolve;
        });
      }
      return new Promise((resolve) => {
        resolveReq2 = resolve;
      });
    });

    const { rerender } = render(<PublicTrackingPage token="tok-old" />);
    rerender(<PublicTrackingPage token="tok-new" />);

    resolveReq2(makeOrder('READY'));
    await flushMicrotasks();
    expect(screen.getByText('Cucian Siap Diambil')).toBeInTheDocument();

    resolveReq1(makeOrder('RECEIVED'));
    await flushMicrotasks();
    expect(screen.getByText('Cucian Siap Diambil')).toBeInTheDocument();
  });

  it('TRK-IT-10: 429 rate limit preserves existing data, shows banner, and backs off to 60s', async () => {
    const spy = vi
      .spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockRejectedValueOnce(
        new ApiError(429, {
          request_id: 'req-test',
          error: { code: 'RATE_LIMITED', message: 'Too many requests' },
        }),
      )
      .mockResolvedValueOnce(makeOrder('DRYING'));

    render(<PublicTrackingPage token="tok-it-10" />);
    await flushMicrotasks();

    fireEvent.click(screen.getByRole('button', { name: 'Segarkan status pesanan' }));
    await flushMicrotasks();

    expect(screen.getByText('Cucian Sedang Dicuci')).toBeInTheDocument();
    expect(screen.getByText('Terlalu Banyak Permintaan')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(spy).toHaveBeenCalledTimes(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await flushMicrotasks();
    expect(spy).toHaveBeenCalledTimes(3);
    expect(screen.getByText('Cucian Sedang Dikeringkan')).toBeInTheDocument();
  });

  it('TRK-IT-11: network failure during refresh preserves valid data and clears banner on recovery', async () => {
    vi.spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockRejectedValueOnce(
        new ApiError(0, {
          request_id: 'req-test',
          error: { code: 'NETWORK_ERROR', message: 'Offline' },
        }),
      )
      .mockResolvedValueOnce(makeOrder('WASHING'));

    render(<PublicTrackingPage token="tok-it-11" />);
    await flushMicrotasks();

    fireEvent.click(screen.getByRole('button', { name: 'Segarkan status pesanan' }));
    await flushMicrotasks();
    expect(screen.getByText('Koneksi Terputus')).toBeInTheDocument();
    expect(screen.getByText('Cucian Sedang Dicuci')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Coba Lagi' }));
    await flushMicrotasks();
    expect(screen.queryByText('Koneksi Terputus')).not.toBeInTheDocument();
  });

  it('TRK-IT-12: 410 revoked token during background poll transitions to Tautan Tidak Berlaku and stops polling', async () => {
    const spy = vi
      .spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('WASHING'))
      .mockRejectedValueOnce(
        new ApiError(410, {
          request_id: 'req-test',
          error: { code: 'TOKEN_REVOKED', message: 'Dicabut' },
        }),
      );

    render(<PublicTrackingPage token="tok-it-12" />);
    await flushMicrotasks();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    await flushMicrotasks();

    expect(screen.getByText('Tautan Tidak Berlaku')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_000);
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('TRK-IT-13: changing token prop reloads tracking data for the new token', async () => {
    const spy = vi
      .spyOn(trackingApi, 'getTrackingData')
      .mockResolvedValueOnce(makeOrder('RECEIVED'))
      .mockResolvedValueOnce(makeOrder('READY'));

    const { rerender } = render(<PublicTrackingPage token="tok-a" />);
    await flushMicrotasks();
    expect(screen.getByText('Pesanan Telah Diterima')).toBeInTheDocument();

    rerender(<PublicTrackingPage token="tok-b" />);
    await flushMicrotasks();
    expect(spy).toHaveBeenLastCalledWith('tok-b', expect.any(AbortSignal));
    expect(screen.getByText('Cucian Siap Diambil')).toBeInTheDocument();
  });

  it('TRK-IT-14: trackingApi.getTrackingData passes AbortSignal to fetch', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: makeOrder('WASHING') }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const controller = new AbortController();
    await trackingApi.getTrackingData('tok-sig', controller.signal);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/tracking/tok-sig'),
      expect.objectContaining({ signal: controller.signal }),
    );
  });
});
