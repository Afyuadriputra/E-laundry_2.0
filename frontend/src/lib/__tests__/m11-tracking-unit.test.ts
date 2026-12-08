import { describe, expect, it } from 'vitest';
import { ApiError } from '../api-client';
import type { PublicTrackingRead } from '../../types/tracking';
import {
  buildTrackingSteps,
  classifyTrackingError,
  computePollDelayMs,
  formatQuantityWithUnit,
  formatRelativeUpdatedTime,
  formatWibDateTime,
  getEstimatedCompletionSummary,
  getStatusHeroConfig,
  getTrackingProgressPercent,
  isTerminalTrackingStatus,
  shouldPollTracking,
} from '../../pages/tracking/tracking-helpers';

function makeOrder(overrides: Partial<PublicTrackingRead> = {}): PublicTrackingRead {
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
        service_name: 'Cuci Setrika Kiloan',
        quantity: '3.25',
        unit: 'kg',
        unit_price: 8000,
        line_total: 26000,
      },
    ],
    financial_summary: {
      total_amount: 26000,
      paid_amount: 26000,
      remaining_amount: 0,
      payment_status: 'PAID',
    },
    timeline: [
      { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
      { status: 'QUEUED', status_label: 'Antrean', timestamp: '2026-12-07T03:15:00Z' },
      { status: 'WASHING', status_label: 'Cuci', timestamp: '2026-12-07T04:00:00Z' },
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

describe('M11 Unit Tests — Tracking Helpers (TRK-UT-01..14)', () => {
  it('TRK-UT-01: COMPLETED order marks all reached steps completed with 0 active steps', () => {
    const order = makeOrder({
      current_status: 'COMPLETED',
      timeline: [
        { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
        { status: 'QUEUED', status_label: 'Antrean', timestamp: '2026-12-07T03:15:00Z' },
        { status: 'WASHING', status_label: 'Cuci', timestamp: '2026-12-07T04:00:00Z' },
        { status: 'DRYING', status_label: 'Kering', timestamp: '2026-12-07T05:00:00Z' },
        { status: 'IRONING', status_label: 'Setrika', timestamp: '2026-12-07T06:00:00Z' },
        { status: 'QC_PACKING', status_label: 'QC & Packing', timestamp: '2026-12-07T07:00:00Z' },
        { status: 'READY', status_label: 'Siap Ambil', timestamp: '2026-12-07T08:00:00Z' },
        { status: 'COMPLETED', status_label: 'Selesai', timestamp: '2026-12-07T09:00:00Z' },
      ],
    });
    const steps = buildTrackingSteps(order);
    expect(steps).toHaveLength(8);
    expect(steps.filter((s) => s.state === 'active')).toHaveLength(0);
    expect(steps[7].key).toBe('COMPLETED');
    expect(steps[7].state).toBe('completed');
    expect(getTrackingProgressPercent(order, steps)).toBe(100);
  });

  it('TRK-UT-02: Active ORDER status highlights exactly 1 active step and earlier steps completed', () => {
    const order = makeOrder({ current_status: 'WASHING' });
    const steps = buildTrackingSteps(order);
    const active = steps.filter((s) => s.state === 'active');
    expect(active).toHaveLength(1);
    expect(active[0].key).toBe('WASHING');
    expect(steps[0].state).toBe('completed');
    expect(steps[1].state).toBe('completed');
    expect(steps[3].state).toBe('pending');
  });

  it('TRK-UT-03: Skipped IRONING stage is marked skipped when order reaches QC_PACKING without IRONING event', () => {
    const order = makeOrder({
      current_status: 'READY',
      timeline: [
        { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
        { status: 'WASHING', status_label: 'Cuci', timestamp: '2026-12-07T04:00:00Z' },
        { status: 'DRYING', status_label: 'Kering', timestamp: '2026-12-07T05:00:00Z' },
        { status: 'QC_PACKING', status_label: 'QC & Packing', timestamp: '2026-12-07T06:00:00Z' },
        { status: 'READY', status_label: 'Siap Ambil', timestamp: '2026-12-07T07:00:00Z' },
      ],
    });
    const steps = buildTrackingSteps(order);
    const ironing = steps.find((s) => s.key === 'IRONING');
    expect(ironing?.state).toBe('skipped');
    expect(steps.find((s) => s.key === 'READY')?.state).toBe('active');
  });

  it('TRK-UT-04: CANCELLED order marks reached history completed, stop point cancelled, and 0% progress', () => {
    const order = makeOrder({
      current_status: 'CANCELLED',
      timeline: [
        { status: 'RECEIVED', status_label: 'Diterima', timestamp: '2026-12-07T03:00:00Z' },
        { status: 'CANCELLED', status_label: 'Dibatalkan', timestamp: '2026-12-07T03:30:00Z' },
      ],
    });
    const steps = buildTrackingSteps(order);
    expect(steps[0].state).toBe('completed');
    expect(steps[1].state).toBe('cancelled');
    expect(getTrackingProgressPercent(order, steps)).toBe(0);
  });

  it('TRK-UT-05: PICKUP_REQUEST maps 5 stages and treats CONVERTED as terminal completed', () => {
    const pickup = makeOrder({
      tracking_type: 'PICKUP_REQUEST',
      order_number: 'PU-001',
      current_status: 'CONVERTED',
      timeline: [
        { status: 'REQUESTED', status_label: 'Menunggu Konfirmasi', timestamp: '2026-12-07T01:00:00Z' },
        { status: 'CONVERTED', status_label: 'Pesanan Dibuat', timestamp: '2026-12-07T02:00:00Z' },
      ],
    });
    const steps = buildTrackingSteps(pickup);
    expect(steps).toHaveLength(5);
    expect(steps.every((s) => s.state === 'completed')).toBe(true);
    expect(isTerminalTrackingStatus('PICKUP_REQUEST', 'CONVERTED')).toBe(true);
  });

  it('TRK-UT-06: Unknown status degrades gracefully without throwing or highlighting fake active steps', () => {
    const order = makeOrder({ current_status: 'MYSTERY_STAGE', timeline: [] });
    const steps = buildTrackingSteps(order);
    expect(steps.every((s) => s.state === 'unknown')).toBe(true);
    const hero = getStatusHeroConfig('ORDER', 'MYSTERY_STAGE');
    expect(hero.illustration).toBe('unknown');
    expect(hero.isTerminal).toBe(false);
  });

  it('TRK-UT-07: formatQuantityWithUnit formats integer pcs and decimal kg cleanly', () => {
    expect(formatQuantityWithUnit(3, 'pcs')).toBe('3 pcs');
    expect(formatQuantityWithUnit(3.0, 'kg')).toBe('3 kg');
    expect(formatQuantityWithUnit(3.25, 'kg')).toBe('3,25 kg');
  });

  it('TRK-UT-08: formatWibDateTime renders Asia/Jakarta timezone with WIB suffix', () => {
    const formatted = formatWibDateTime('2026-12-07T10:00:00Z');
    expect(formatted).toContain('17.00');
    expect(formatted).toContain('WIB');
  });

  it('TRK-UT-09: READY status hero adapts to SELF_PICKUP vs DELIVERY return_method', () => {
    const selfPickup = getStatusHeroConfig('ORDER', 'READY', 'SELF_PICKUP');
    const delivery = getStatusHeroConfig('ORDER', 'READY', 'DELIVERY');
    expect(selfPickup.title).toContain('Siap Diambil');
    expect(delivery.title).toContain('Siap Diantar');
    expect(selfPickup.isTerminal).toBe(false);
  });

  it('TRK-UT-10: shouldPollTracking stops when tab is hidden, token is fatal, or status is terminal', () => {
    expect(
      shouldPollTracking({
        trackingType: 'ORDER',
        status: 'WASHING',
        isVisible: true,
        hasFatalTokenError: false,
      }),
    ).toBe(true);
    expect(
      shouldPollTracking({
        trackingType: 'ORDER',
        status: 'COMPLETED',
        isVisible: true,
        hasFatalTokenError: false,
      }),
    ).toBe(false);
    expect(
      shouldPollTracking({
        trackingType: 'ORDER',
        status: 'WASHING',
        isVisible: false,
        hasFatalTokenError: false,
      }),
    ).toBe(false);
    expect(
      shouldPollTracking({
        trackingType: 'ORDER',
        status: 'WASHING',
        isVisible: true,
        hasFatalTokenError: true,
      }),
    ).toBe(false);
  });

  it('TRK-UT-11: computePollDelayMs applies bounded backoff on consecutive errors and 429', () => {
    expect(computePollDelayMs(0)).toBe(30_000);
    expect(computePollDelayMs(1)).toBe(30_000);
    expect(computePollDelayMs(2)).toBe(60_000);
    expect(computePollDelayMs(3)).toBe(120_000);
    expect(computePollDelayMs(1, true)).toBe(60_000);
    expect(computePollDelayMs(4, true)).toBe(120_000);
  });

  it('TRK-UT-12: classifyTrackingError separates 404/410 fatal token errors from 429 and network errors', () => {
    const err410 = new ApiError(410, {
      request_id: 'req-test',
      error: { code: 'TOKEN_REVOKED', message: 'Token dicabut' },
    });
    const err429 = new ApiError(429, {
      request_id: 'req-test',
      error: { code: 'RATE_LIMITED', message: 'Too many requests' },
    });
    const errNet = new ApiError(0, {
      request_id: 'req-test',
      error: { code: 'NETWORK_ERROR', message: 'Offline' },
    });

    expect(classifyTrackingError(err410).isFatalTokenError).toBe(true);
    expect(classifyTrackingError(err429).isFatalTokenError).toBe(false);
    expect(classifyTrackingError(err429).kind).toBe('RATE_LIMITED');
    expect(classifyTrackingError(errNet).kind).toBe('NETWORK');
  });

  it('TRK-UT-13: getEstimatedCompletionSummary distinguishes future, overdue, ready, and completed', () => {
    const now = new Date('2026-12-08T08:00:00Z');
    const future = getEstimatedCompletionSummary(
      makeOrder({ current_status: 'WASHING', estimated_completion_at: '2026-12-08T10:00:00Z' }),
      now,
    );
    expect(future.tone).toBe('info');
    expect(future.helper).toContain('2 jam');

    const overdue = getEstimatedCompletionSummary(
      makeOrder({ current_status: 'WASHING', estimated_completion_at: '2026-12-08T06:00:00Z' }),
      now,
    );
    expect(overdue.tone).toBe('warning');

    const completed = getEstimatedCompletionSummary(makeOrder({ current_status: 'COMPLETED' }), now);
    expect(completed.value).toBe('Selesai');
    expect(completed.tone).toBe('success');
  });

  it('TRK-UT-14: formatRelativeUpdatedTime produces human-readable Indonesian relative timestamps', () => {
    const base = new Date('2026-12-08T08:00:00Z');
    expect(formatRelativeUpdatedTime(null, base)).toBe('Belum diperbarui');
    expect(formatRelativeUpdatedTime(new Date('2026-12-08T07:59:58Z'), base)).toBe('Baru saja');
    expect(formatRelativeUpdatedTime(new Date('2026-12-08T07:59:40Z'), base)).toBe('20 detik lalu');
    expect(formatRelativeUpdatedTime(new Date('2026-12-08T07:57:00Z'), base)).toBe('3 menit lalu');
  });
});
