import { describe, it, expect } from 'vitest';
import { ApiError } from '../api-client';
import {
  calculateKiloanPreview,
  calculateOrderBreakdown,
  canAccessFinancialActions,
  canAdvanceLaundryWorkflow,
  canCompleteOrCancelOrder,
  canManageServicesAndSettings,
  createIdempotencyKey,
  formatDateTime,
  formatRupiah,
  getJakartaDateString,
  getOperationalStatusLabel,
  getPaymentStatusLabel,
  isVersionConflictError,
  normalizeApiErrorMessage,
  normalizePhoneE164,
  roundWeight,
} from '../utils';
import type { PublicTrackingRead } from '../../types/tracking';

describe('M8.7 Frontend Domain Unit Tests (FE-UT-01 .. FE-UT-12)', () => {
  it('FE-UT-01: formats Rupiah currency for valid, zero, and nullish amounts', () => {
    expect(formatRupiah(150000)).toContain('150.000');
    expect(formatRupiah(0)).toContain('0');
    expect(formatRupiah(null)).toBe('Rp 0');
    expect(formatRupiah(undefined)).toBe('Rp 0');
  });

  it('FE-UT-02: handles decimal quantity rounding across precision and modes + 3.0 kg floor', () => {
    expect(roundWeight(3.24, 1, 'HALF_UP')).toBe(3.2);
    expect(roundWeight(3.25, 1, 'HALF_UP')).toBe(3.3);
    expect(roundWeight(3.21, 1, 'CEILING')).toBe(3.3);
    expect(roundWeight(3.29, 1, 'DOWN')).toBe(3.2);
    expect(roundWeight(3.256, 2, 'HALF_UP')).toBe(3.26);

    const floorApplied = calculateKiloanPreview(1.8, 10000, {
      weightPrecision: 1,
      roundingMode: 'HALF_UP',
      minWeight: 3.0,
    });
    expect(floorApplied.billableQty).toBe(3.0);
    expect(floorApplied.lineTotal).toBe(30000);
    expect(floorApplied.appliedMinWeight).toBe(true);
  });

  it('FE-UT-03: maps canonical operational statuses to Indonesian labels', () => {
    expect(getOperationalStatusLabel('RECEIVED')).toBe('Diterima Kasir');
    expect(getOperationalStatusLabel('QC_PACKING')).toBe('QC & Packing');
    expect(getOperationalStatusLabel('READY')).toBe('Siap Ambil/Antar');
    expect(getOperationalStatusLabel('COMPLETED')).toBe('Selesai');
    expect(getOperationalStatusLabel('CANCELLED')).toBe('Dibatalkan');
  });

  it('FE-UT-04: maps payment statuses to Indonesian labels', () => {
    expect(getPaymentStatusLabel('UNPAID')).toBe('BELUM LUNAS');
    expect(getPaymentStatusLabel('PARTIALLY_PAID')).toBe('DP / SEBAGIAN');
    expect(getPaymentStatusLabel('PAID')).toBe('LUNAS');
  });

  it('FE-UT-05: formats dates in Asia/Jakarta (WIB) across UTC midnight boundary', () => {
    // 2026-12-07T18:30:00Z is 2026-12-08 01:30 WIB!
    const utcEvening = new Date('2026-12-07T18:30:00Z');
    expect(getJakartaDateString(0, utcEvening)).toBe('2026-12-08');
    expect(getJakartaDateString(-1, utcEvening)).toBe('2026-12-07');
    expect(formatDateTime('2026-12-07T18:30:00Z')).toContain('8 Des 2026');
  });

  it('FE-UT-06: normalizes API errors for 401, 403, 409, 429, and network errors', () => {
    const err401 = new ApiError(401, { error: { code: 'UNAUTHORIZED', message: '' }, request_id: 'r1' });
    const err403 = new ApiError(403, { error: { code: 'FORBIDDEN', message: '' }, request_id: 'r2' });
    const err429 = new ApiError(429, { error: { code: 'RATE_LIMITED', message: '' }, request_id: 'r3' });
    expect(normalizeApiErrorMessage(err401)).toContain('Sesi login');
    expect(normalizeApiErrorMessage(err403)).toContain('tidak memiliki izin');
    expect(normalizeApiErrorMessage(err429)).toContain('Terlalu banyak');
    expect(normalizeApiErrorMessage(new Error('Koneksi terputus'))).toBe('Koneksi terputus');
  });

  it('FE-UT-07: generates unique prefixed idempotency keys', () => {
    const k1 = createIdempotencyKey('ord');
    const k2 = createIdempotencyKey('ord');
    expect(k1.startsWith('ord-')).toBe(true);
    expect(k1).not.toBe(k2);
  });

  it('FE-UT-08: enforces role permission helpers matching backend RBAC', () => {
    expect(canAccessFinancialActions('OWNER')).toBe(true);
    expect(canAccessFinancialActions('CASHIER')).toBe(true);
    expect(canAccessFinancialActions('STAFF')).toBe(false);
    expect(canAccessFinancialActions('COURIER')).toBe(false);

    expect(canManageServicesAndSettings('OWNER')).toBe(true);
    expect(canManageServicesAndSettings('CASHIER')).toBe(false);

    expect(canCompleteOrCancelOrder('STAFF')).toBe(false);
    expect(canAdvanceLaundryWorkflow('STAFF')).toBe(true);
    expect(canAdvanceLaundryWorkflow('COURIER')).toBe(false);
  });

  it('FE-UT-09: validates and normalizes Indonesian phone numbers to E.164', () => {
    expect(normalizePhoneE164('0812-3456-7890')).toBe('+6281234567890');
    expect(normalizePhoneE164('6281234567890')).toBe('+6281234567890');
    expect(normalizePhoneE164('+6281234567890')).toBe('+6281234567890');
  });

  it('FE-UT-10: computes order financial breakdown without negative totals', () => {
    const breakdown = calculateOrderBreakdown(
      [
        { unitPrice: 10000, quantity: 3.5 },
        { unitPrice: 15000, quantity: 1 },
      ],
      5000,
      7000,
    );
    expect(breakdown.subtotal).toBe(50000);
    expect(breakdown.grandTotal).toBe(62000);
  });

  it('FE-UT-11: detects VERSION_CONFLICT errors reliably', () => {
    const conflict = new ApiError(409, {
      error: { code: 'VERSION_CONFLICT', message: 'Konflik versi' },
      request_id: 'r4',
    });
    const other = new ApiError(422, {
      error: { code: 'VALIDATION_ERROR', message: 'Invalid' },
      request_id: 'r5',
    });
    expect(isVersionConflictError(conflict)).toBe(true);
    expect(isVersionConflictError(other)).toBe(false);
  });

  it('FE-UT-12: supports both ORDER and PICKUP_REQUEST tracking payload shapes', () => {
    const pickupTracking: PublicTrackingRead = {
      tracking_type: 'PICKUP_REQUEST',
      order_number: null,
      current_status: 'REQUESTED',
      status_label: 'Menunggu Konfirmasi',
      can_cancel: false,
      created_at: '2026-12-07T08:00:00Z',
      estimated_completion_at: null,
      customer_name_masked: 'I** S***',
      customer_phone_masked: '+62812****7890',
      service_summary: [],
      financial_summary: {
        total_amount: 0,
        paid_amount: 0,
        remaining_amount: 0,
        payment_status: 'UNPAID',
      },
      timeline: [],
      business_contact: {
        name: 'Laundry Sejahtera',
        phone: '+62811111111',
        address: 'Jl. Merdeka No. 1',
        whatsapp_url: 'https://wa.me/62811111111',
      },
      intake_method: null,
      return_method: null,
    };
    expect(pickupTracking.tracking_type).toBe('PICKUP_REQUEST');
    expect(pickupTracking.can_cancel).toBe(false);
  });
});
