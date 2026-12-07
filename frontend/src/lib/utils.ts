import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { ApiError } from './api-client';
import type { UserRole } from '../types/auth';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Format a numeric amount to Indonesian Rupiah representation (e.g. Rp 10.000).
 */
export function formatRupiah(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return 'Rp 0';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount).replace(/\s/g, ' ');
}

/**
 * Normalizes an Indonesian phone number string into E.164 format (+62...).
 * Example: '08123456789' -> '+628123456789'
 */
export function normalizePhoneE164(phone: string): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('62')) {
    return `+${digits}`;
  }
  if (digits.startsWith('0')) {
    return `+62${digits.slice(1)}`;
  }
  if (digits.length >= 8) {
    return `+62${digits}`;
  }
  return phone;
}

/**
 * Format ISO datetime string into human readable Indonesian date/time in Asia/Jakarta (WIB).
 */
export function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '-';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '-';
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return '-';
  }
}

/**
 * Return YYYY-MM-DD in Asia/Jakarta timezone (WIB) with optional day offset.
 */
export function getJakartaDateString(offsetDays = 0, referenceDate = new Date()): string {
  const shifted = new Date(referenceDate.getTime() + offsetDays * 86_400_000);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(shifted);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

export function roundWeight(
  weight: number,
  weightPrecision = 1,
  roundingMode = 'HALF_UP',
): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  const clampedPrecision = Math.min(3, Math.max(0, Math.trunc(weightPrecision)));
  const factor = 10 ** clampedPrecision;
  const scaled = Number((weight * factor).toPrecision(12));
  const mode = roundingMode.toUpperCase();

  let roundedScaled: number;
  if (mode === 'CEILING' || mode === 'UP') {
    roundedScaled = Math.ceil(scaled);
  } else if (mode === 'DOWN' || mode === 'FLOOR') {
    roundedScaled = Math.floor(scaled);
  } else {
    roundedScaled = Math.floor(scaled + 0.5);
  }
  return roundedScaled / factor;
}

export function calculateKiloanPreview(
  rawWeight: number,
  unitPrice: number,
  options?: { weightPrecision?: number; roundingMode?: string; minWeight?: number },
): { roundedWeight: number; billableQty: number; lineTotal: number; appliedMinWeight: boolean } {
  const precision = options?.weightPrecision ?? 1;
  const mode = options?.roundingMode ?? 'HALF_UP';
  const minWeight = options?.minWeight ?? 3.0;
  if (!Number.isFinite(rawWeight) || rawWeight <= 0) {
    return { roundedWeight: 0, billableQty: 0, lineTotal: 0, appliedMinWeight: false };
  }
  const roundedWeight = roundWeight(rawWeight, precision, mode);
  const appliedMinWeight = roundedWeight < minWeight;
  const billableQty = appliedMinWeight ? minWeight : roundedWeight;
  const lineTotal = Math.round(billableQty * unitPrice);
  return { roundedWeight, billableQty, lineTotal, appliedMinWeight };
}

export function getOperationalStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    RECEIVED: 'Diterima Kasir',
    QUEUED: 'Dalam Antrean',
    WASHING: 'Sedang Dicuci',
    DRYING: 'Pengeringan',
    IRONING: 'Penyetrikaan',
    QC_PACKING: 'QC & Packing',
    READY: 'Siap Ambil/Antar',
    COMPLETED: 'Selesai',
    CANCELLED: 'Dibatalkan',
  };
  return labels[status] ?? status;
}

export function getPaymentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    UNPAID: 'BELUM LUNAS',
    PARTIALLY_PAID: 'DP / SEBAGIAN',
    PAID: 'LUNAS',
  };
  return labels[status] ?? 'BELUM LUNAS';
}

export function createIdempotencyKey(prefix = 'req'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isVersionConflictError(err: unknown): boolean {
  return err instanceof ApiError && (err.code === 'VERSION_CONFLICT' || err.status === 409);
}

export function normalizeApiErrorMessage(
  err: unknown,
  fallback = 'Terjadi kesalahan pada sistem. Silakan coba lagi.',
): string {
  if (err instanceof ApiError) {
    const hasCustomMessage = Boolean(err.message && err.message !== 'Terjadi kesalahan pada sistem');
    if (err.code === 'VERSION_CONFLICT' || err.status === 409) {
      return hasCustomMessage
        ? err.message
        : 'Data telah diubah oleh petugas lain. Halaman dimuat ulang, silakan tinjau dan ulangi aksi.';
    }
    if (err.status === 429) {
      return hasCustomMessage ? err.message : 'Terlalu banyak percobaan. Silakan tunggu beberapa saat.';
    }
    if (err.status === 401) {
      return hasCustomMessage ? err.message : 'Sesi login Anda telah berakhir. Silakan masuk kembali.';
    }
    if (err.status === 403) {
      return hasCustomMessage ? err.message : 'Anda tidak memiliki izin untuk melakukan tindakan ini.';
    }
    return hasCustomMessage ? err.message : fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function canAccessFinancialActions(role?: UserRole | string | null): boolean {
  return role === 'OWNER' || role === 'CASHIER';
}

export function canManageServicesAndSettings(role?: UserRole | string | null): boolean {
  return role === 'OWNER';
}

export function canCompleteOrCancelOrder(role?: UserRole | string | null): boolean {
  return role === 'OWNER' || role === 'CASHIER';
}

export function canAdvanceLaundryWorkflow(role?: UserRole | string | null): boolean {
  return role === 'OWNER' || role === 'CASHIER' || role === 'STAFF';
}

/**
 * Calculate total price breakdown for order intake items.
 */
export function calculateOrderBreakdown(
  items: Array<{ unitPrice: number; quantity: number }>,
  extraCharge = 0,
  deliveryFee = 0,
): { subtotal: number; grandTotal: number } {
  const subtotal = items.reduce((acc, it) => acc + Math.round(it.unitPrice * it.quantity), 0);
  const grandTotal = Math.max(0, subtotal + Math.max(0, extraCharge) + Math.max(0, deliveryFee));
  return { subtotal, grandTotal };
}

