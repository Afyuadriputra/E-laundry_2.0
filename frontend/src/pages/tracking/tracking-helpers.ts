import { ApiError } from '../../lib/api-client';
import type { PublicTrackingRead, TimelineEvent } from '../../types/tracking';

export type StepState = 'completed' | 'active' | 'pending' | 'skipped' | 'cancelled' | 'unknown';

export type HeroTone = 'brand' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export type HeroIllustrationKey =
  | 'received'
  | 'queued'
  | 'washing'
  | 'drying'
  | 'ironing'
  | 'qc'
  | 'ready'
  | 'completed'
  | 'cancelled'
  | 'pickup_requested'
  | 'pickup_confirmed'
  | 'pickup_assigned'
  | 'pickup_picked_up'
  | 'pickup_converted'
  | 'unknown';

export interface StatusHeroConfig {
  title: string;
  subtitle: string;
  guidance: string;
  badgeText: string;
  tone: HeroTone;
  illustration: HeroIllustrationKey;
  isTerminal: boolean;
}

export interface TrackingStepItem {
  key: string;
  label: string;
  description: string;
  state: StepState;
  timestamp: string | null;
  note: string | null;
}

export interface TrackingErrorClassification {
  kind: 'INVALID_TOKEN' | 'RATE_LIMITED' | 'NETWORK' | 'SERVER';
  title: string;
  message: string;
  isFatalTokenError: boolean;
}

export const DEFAULT_POLL_INTERVAL_MS = 30_000;
export const MAX_BACKOFF_INTERVAL_MS = 120_000;

export const ORDER_STAGE_DEFINITIONS = [
  {
    key: 'RECEIVED',
    label: 'Diterima',
    description: 'Cucian telah diterima dan dicatat oleh petugas outlet.',
  },
  {
    key: 'QUEUED',
    label: 'Antrean',
    description: 'Cucian sedang menunggu giliran untuk masuk proses pencucian.',
  },
  {
    key: 'WASHING',
    label: 'Cuci',
    description: 'Cucian sedang dicuci bersih sesuai jenis bahan dan layanan.',
  },
  {
    key: 'DRYING',
    label: 'Kering',
    description: 'Cucian sedang dikeringkan secara higienis dan merata.',
  },
  {
    key: 'IRONING',
    label: 'Setrika',
    description: 'Cucian disetrika rapi agar siap dikemas.',
  },
  {
    key: 'QC_PACKING',
    label: 'QC & Packing',
    description: 'Pemeriksaan kualitas akhir, pewangi, dan pengemasan rapi.',
  },
  {
    key: 'READY',
    label: 'Siap Ambil',
    description: 'Cucian sudah rapi dan siap diambil atau diantar ke alamat Anda.',
  },
  {
    key: 'COMPLETED',
    label: 'Selesai',
    description: 'Pesanan telah diterima pelanggan dan transaksi selesai.',
  },
] as const;

export const ORDER_STAGE_INDEX: Record<string, number> = {
  RECEIVED: 0,
  QUEUED: 1,
  WASHING: 2,
  DRYING: 3,
  IRONING: 4,
  QC_PACKING: 5,
  READY: 6,
  COMPLETED: 7,
};

export const PICKUP_STAGE_DEFINITIONS = [
  {
    key: 'REQUESTED',
    label: 'Menunggu Konfirmasi',
    description: 'Permintaan penjemputan telah masuk dan menunggu konfirmasi admin.',
  },
  {
    key: 'CONFIRMED',
    label: 'Terkonfirmasi',
    description: 'Permintaan penjemputan disetujui dan dijadwalkan.',
  },
  {
    key: 'ASSIGNED',
    label: 'Kurir Ditugaskan',
    description: 'Kurir kami sedang bersiap menuju lokasi penjemputan Anda.',
  },
  {
    key: 'PICKED_UP',
    label: 'Sudah Dijemput',
    description: 'Cucian sudah dibawa kurir menuju outlet laundry.',
  },
  {
    key: 'CONVERTED',
    label: 'Pesanan Dibuat',
    description: 'Cucian telah masuk outlet dan diproses sebagai pesanan aktif.',
  },
] as const;

export const PICKUP_STAGE_INDEX: Record<string, number> = {
  REQUESTED: 0,
  CONFIRMED: 1,
  ASSIGNED: 2,
  PICKED_UP: 3,
  CONVERTED: 4,
};

export function isTerminalTrackingStatus(
  trackingType: PublicTrackingRead['tracking_type'],
  status: string,
): boolean {
  if (status === 'CANCELLED') return true;
  if (trackingType === 'ORDER') {
    return status === 'COMPLETED';
  }
  return status === 'CONVERTED' || status === 'CANCELLED' || status === 'FAILED';
}

export function shouldPollTracking(params: {
  trackingType: PublicTrackingRead['tracking_type'] | null;
  status: string | null;
  isVisible: boolean;
  hasFatalTokenError: boolean;
}): boolean {
  if (!params.isVisible || params.hasFatalTokenError) return false;
  if (!params.trackingType || !params.status) return false;
  return !isTerminalTrackingStatus(params.trackingType, params.status);
}

export function computePollDelayMs(consecutiveErrors: number, isRateLimited = false): number {
  if (consecutiveErrors <= 0) return DEFAULT_POLL_INTERVAL_MS;
  const base = isRateLimited ? 60_000 : DEFAULT_POLL_INTERVAL_MS;
  const multiplier = Math.min(4, 2 ** Math.max(0, consecutiveErrors - 1));
  return Math.min(MAX_BACKOFF_INTERVAL_MS, base * multiplier);
}

export function getStatusHeroConfig(
  trackingType: PublicTrackingRead['tracking_type'],
  status: string,
  returnMethod?: string | null,
): StatusHeroConfig {
  if (trackingType === 'PICKUP_REQUEST') {
    switch (status) {
      case 'REQUESTED':
        return {
          title: 'Permintaan Jemput Diterima',
          subtitle: 'Tim kami sedang meninjau jadwal penjemputan Anda.',
          guidance: 'Anda tidak perlu melakukan apa-apa. Kami akan segera mengonfirmasi kurir.',
          badgeText: 'Menunggu Konfirmasi',
          tone: 'info',
          illustration: 'pickup_requested',
          isTerminal: false,
        };
      case 'CONFIRMED':
        return {
          title: 'Penjemputan Terkonfirmasi',
          subtitle: 'Jadwal jemput cucian Anda sudah disetujui outlet.',
          guidance: 'Siapkan tas cucian Anda agar mudah diserahkan saat kurir tiba.',
          badgeText: 'Terkonfirmasi',
          tone: 'info',
          illustration: 'pickup_confirmed',
          isTerminal: false,
        };
      case 'ASSIGNED':
        return {
          title: 'Kurir Menuju Lokasi Anda',
          subtitle: 'Kurir penjemputan telah ditugaskan untuk pesanan ini.',
          guidance: 'Pastikan nomor ponsel Anda aktif agar kurir dapat menghubungi saat tiba.',
          badgeText: 'Kurir Ditugaskan',
          tone: 'brand',
          illustration: 'pickup_assigned',
          isTerminal: false,
        };
      case 'PICKED_UP':
        return {
          title: 'Cucian Sudah Dijemput',
          subtitle: 'Cucian sedang dalam perjalanan menuju outlet laundry.',
          guidance: 'Sesampainya di outlet, petugas akan menimbang dan mencatat rincian pesanan.',
          badgeText: 'Sudah Dijemput',
          tone: 'info',
          illustration: 'pickup_picked_up',
          isTerminal: false,
        };
      case 'CONVERTED':
        return {
          title: 'Pesanan Resmi Dibuat',
          subtitle: 'Cucian sudah masuk outlet dan mulai diproses.',
          guidance: 'Tautan ini tetap menampilkan status terbaru pesanan Anda secara otomatis.',
          badgeText: 'Pesanan Dibuat',
          tone: 'success',
          illustration: 'pickup_converted',
          isTerminal: true,
        };
      case 'CANCELLED':
        return {
          title: 'Penjemputan Dibatalkan',
          subtitle: 'Permintaan penjemputan ini telah dibatalkan.',
          guidance: 'Hubungi outlet melalui WhatsApp jika Anda ingin menjadwalkan ulang.',
          badgeText: 'Dibatalkan',
          tone: 'danger',
          illustration: 'cancelled',
          isTerminal: true,
        };
      default:
        return {
          title: 'Memantau Penjemputan',
          subtitle: `Status saat ini: ${status}`,
          guidance: 'Hubungi outlet bila Anda memerlukan informasi tambahan.',
          badgeText: status,
          tone: 'neutral',
          illustration: 'unknown',
          isTerminal: false,
        };
    }
  }

  switch (status) {
    case 'RECEIVED':
      return {
        title: 'Pesanan Telah Diterima',
        subtitle: 'Cucian Anda sudah tercatat rapi di sistem outlet.',
        guidance: 'Pesanan akan segera masuk ke antrean proses pencucian.',
        badgeText: 'Diterima',
        tone: 'info',
        illustration: 'received',
        isTerminal: false,
      };
    case 'QUEUED':
      return {
        title: 'Dalam Antrean Cuci',
        subtitle: 'Cucian Anda siap giliran masuk mesin cuci.',
        guidance: 'Kami menjaga pemisahan cucian tiap pelanggan agar tetap higienis.',
        badgeText: 'Antrean',
        tone: 'info',
        illustration: 'queued',
        isTerminal: false,
      };
    case 'WASHING':
      return {
        title: 'Cucian Sedang Dicuci',
        subtitle: 'Proses pencucian berlangsung dengan deterjen ramah serat.',
        guidance: 'Setelah selesai dicuci, cucian akan langsung masuk tahap pengeringan.',
        badgeText: 'Sedang Dicuci',
        tone: 'brand',
        illustration: 'washing',
        isTerminal: false,
      };
    case 'DRYING':
      return {
        title: 'Cucian Sedang Dikeringkan',
        subtitle: 'Tahap pengeringan menjaga pakaian tetap segar dan tidak lembap.',
        guidance: 'Berikutnya cucian akan disetrika atau langsung diperiksa kualitasnya.',
        badgeText: 'Sedang Dikeringkan',
        tone: 'brand',
        illustration: 'drying',
        isTerminal: false,
      };
    case 'IRONING':
      return {
        title: 'Cucian Sedang Disetrika',
        subtitle: 'Setiap pakaian dirapikan dengan suhu yang sesuai bahan.',
        guidance: 'Sebentar lagi masuk pemeriksaan kualitas akhir dan pengemasan.',
        badgeText: 'Sedang Disetrika',
        tone: 'brand',
        illustration: 'ironing',
        isTerminal: false,
      };
    case 'QC_PACKING':
      return {
        title: 'Pemeriksaan Kualitas & Pengemasan',
        subtitle: 'Tim kami memastikan cucian bersih, wangi, dan lengkap sebelum dikemas.',
        guidance: 'Pesanan Anda hampir siap untuk diambil atau diantar.',
        badgeText: 'QC & Packing',
        tone: 'info',
        illustration: 'qc',
        isTerminal: false,
      };
    case 'READY':
      return {
        title:
          returnMethod === 'DELIVERY'
            ? 'Siap Diantar ke Alamat Anda'
            : 'Cucian Siap Diambil',
        subtitle:
          returnMethod === 'DELIVERY'
            ? 'Cucian sudah selesai dikemas dan menunggu pengantaran kurir.'
            : 'Cucian sudah bersih, rapi, dan siap diambil di outlet.',
        guidance:
          returnMethod === 'DELIVERY'
            ? 'Pastikan nomor ponsel aktif agar kurir mudah berkoordinasi.'
            : 'Tunjukkan nomor pesanan atau tautan ini saat mengambil di kasir.',
        badgeText: 'Siap Ambil',
        tone: 'success',
        illustration: 'ready',
        isTerminal: false,
      };
    case 'COMPLETED':
      return {
        title: 'Pesanan Selesai',
        subtitle: 'Seluruh proses laundry telah rampung dan pesanan sudah diterima.',
        guidance: 'Terima kasih telah mempercayakan cucian Anda kepada kami.',
        badgeText: 'Selesai',
        tone: 'success',
        illustration: 'completed',
        isTerminal: true,
      };
    case 'CANCELLED':
      return {
        title: 'Pesanan Dibatalkan',
        subtitle: 'Pesanan laundry ini telah dibatalkan dan tidak diproses lebih lanjut.',
        guidance: 'Jika ada pertanyaan mengenai transaksi, silakan hubungi outlet.',
        badgeText: 'Dibatalkan',
        tone: 'danger',
        illustration: 'cancelled',
        isTerminal: true,
      };
    default:
      return {
        title: 'Status Pesanan Terbaru',
        subtitle: `Pesanan berada pada status ${status}.`,
        guidance: 'Tekan Segarkan atau hubungi outlet untuk info lebih lanjut.',
        badgeText: status,
        tone: 'neutral',
        illustration: 'unknown',
        isTerminal: false,
      };
  }
}

function findTimelineByStatus(timeline: TimelineEvent[]): Map<string, TimelineEvent> {
  const map = new Map<string, TimelineEvent>();
  for (const event of timeline) {
    // Keep the latest recorded timestamp if a status appears more than once
    map.set(event.status, event);
  }
  return map;
}

export function buildTrackingSteps(data: PublicTrackingRead): TrackingStepItem[] {
  const timelineMap = findTimelineByStatus(data.timeline || []);

  if (data.tracking_type === 'PICKUP_REQUEST') {
    const currentIdx = PICKUP_STAGE_INDEX[data.current_status] ?? -1;
    const isCancelled = data.current_status === 'CANCELLED';

    return PICKUP_STAGE_DEFINITIONS.map((stage, idx) => {
      const event = timelineMap.get(stage.key);
      let state: StepState;

      if (isCancelled) {
        if (event) {
          state = 'completed';
        } else if (idx === 0) {
          state = 'cancelled';
        } else {
          state = 'pending';
        }
      } else if (data.current_status === 'CONVERTED') {
        state = 'completed';
      } else if (currentIdx >= 0) {
        if (idx < currentIdx) state = 'completed';
        else if (idx === currentIdx) state = 'active';
        else state = 'pending';
      } else if (event) {
        state = 'completed';
      } else {
        state = 'unknown';
      }

      return {
        key: stage.key,
        label: stage.label,
        description: stage.description,
        state,
        timestamp: event?.timestamp ?? null,
        note: event?.note ?? null,
      };
    });
  }

  const currentIdx = ORDER_STAGE_INDEX[data.current_status] ?? -1;
  const isCompleted = data.current_status === 'COMPLETED';
  const isCancelled = data.current_status === 'CANCELLED';
  const hasIroningEvent = timelineMap.has('IRONING');
  const ironingIndex = ORDER_STAGE_INDEX.IRONING;

  // Determine highest reached stage for cancelled orders from timeline
  let highestReachedIdx = -1;
  if (isCancelled) {
    for (const [status] of timelineMap) {
      const idx = ORDER_STAGE_INDEX[status];
      if (typeof idx === 'number' && idx > highestReachedIdx) {
        highestReachedIdx = idx;
      }
    }
  }

  return ORDER_STAGE_DEFINITIONS.map((stage, idx) => {
    const event = timelineMap.get(stage.key);
    let state: StepState;

    if (isCompleted) {
      if (stage.key === 'IRONING' && !hasIroningEvent) {
        state = 'skipped';
      } else {
        state = 'completed';
      }
    } else if (isCancelled) {
      if (event) {
        state = 'completed';
      } else if (idx === highestReachedIdx + 1 || (highestReachedIdx === -1 && idx === 0)) {
        state = 'cancelled';
      } else {
        state = 'pending';
      }
    } else if (currentIdx >= 0) {
      if (stage.key === 'IRONING' && currentIdx > ironingIndex && !hasIroningEvent) {
        state = 'skipped';
      } else if (idx < currentIdx) {
        state = 'completed';
      } else if (idx === currentIdx) {
        state = 'active';
      } else {
        state = 'pending';
      }
    } else {
      state = event ? 'completed' : 'unknown';
    }

    return {
      key: stage.key,
      label: stage.label,
      description: stage.description,
      state,
      timestamp: event?.timestamp ?? null,
      note: event?.note ?? null,
    };
  });
}

export function getTrackingProgressPercent(
  data: PublicTrackingRead,
  steps: TrackingStepItem[],
): number {
  if (data.current_status === 'CANCELLED') return 0;
  if (
    (data.tracking_type === 'ORDER' && data.current_status === 'COMPLETED') ||
    (data.tracking_type === 'PICKUP_REQUEST' && data.current_status === 'CONVERTED')
  ) {
    return 100;
  }

  const relevantSteps = steps.filter((step) => step.state !== 'skipped');
  if (relevantSteps.length === 0) return 0;

  const activeIdx = relevantSteps.findIndex((step) => step.state === 'active');
  if (activeIdx >= 0) {
    return Math.round(((activeIdx + 0.5) / relevantSteps.length) * 100);
  }

  const completedCount = relevantSteps.filter((step) => step.state === 'completed').length;
  return Math.round((completedCount / relevantSteps.length) * 100);
}

export function formatQuantityWithUnit(quantity: number | string, unit: string): string {
  const numericQty = typeof quantity === 'string' ? Number(quantity) : quantity;
  const normalizedQty = Number.isFinite(numericQty)
    ? new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }).format(numericQty)
    : '0';
  const cleanUnit = (unit || '').trim();
  return cleanUnit ? `${normalizedQty} ${cleanUnit}` : normalizedQty;
}

export function formatWibDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '-';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date) + ' WIB'
  );
}

export function formatWibTimeOnly(date: Date | string | null | undefined): string {
  if (!date) return '-';
  const parsed = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(parsed.getTime())) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(parsed) + ' WIB'
  );
}

export function formatRelativeUpdatedTime(
  updatedAt: Date | null,
  now: Date = new Date(),
): string {
  if (!updatedAt) return 'Belum diperbarui';
  const diffSeconds = Math.max(0, Math.floor((now.getTime() - updatedAt.getTime()) / 1000));
  if (diffSeconds < 5) return 'Baru saja';
  if (diffSeconds < 60) return `${diffSeconds} detik lalu`;
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} menit lalu`;
  const diffHours = Math.floor(diffMinutes / 60);
  return `${diffHours} jam lalu`;
}

export function getEstimatedCompletionSummary(
  data: PublicTrackingRead,
  now: Date = new Date(),
): {
  label: string;
  value: string;
  helper: string;
  tone: 'success' | 'warning' | 'info' | 'neutral';
} {
  if (data.current_status === 'COMPLETED' || data.current_status === 'CONVERTED') {
    return {
      label: 'Status Penyelesaian',
      value: 'Selesai',
      helper: 'Seluruh tahap telah selesai.',
      tone: 'success',
    };
  }
  if (data.current_status === 'CANCELLED') {
    return {
      label: 'Status Penyelesaian',
      value: 'Dibatalkan',
      helper: 'Pesanan tidak lagi diproses.',
      tone: 'neutral',
    };
  }
  if (data.current_status === 'READY') {
    return {
      label: 'Status Penyelesaian',
      value: data.return_method === 'DELIVERY' ? 'Siap Diantar' : 'Siap Diambil',
      helper: 'Cucian sudah selesai dikemas.',
      tone: 'success',
    };
  }

  if (!data.estimated_completion_at) {
    return {
      label: 'Estimasi Selesai',
      value: 'Menunggu pembaruan',
      helper: 'Estimasi waktu akan tampil setelah dijadwalkan outlet.',
      tone: 'neutral',
    };
  }

  const eta = new Date(data.estimated_completion_at);
  if (Number.isNaN(eta.getTime())) {
    return {
      label: 'Estimasi Selesai',
      value: 'Menunggu pembaruan',
      helper: 'Format waktu estimasi belum tersedia.',
      tone: 'neutral',
    };
  }

  const diffMs = eta.getTime() - now.getTime();
  const formattedEta = formatWibDateTime(data.estimated_completion_at);

  if (diffMs < 0) {
    return {
      label: 'Estimasi Selesai',
      value: formattedEta,
      helper: 'Melewati perkiraan awal. Outlet sedang menyelesaikan pesanan Anda.',
      tone: 'warning',
    };
  }

  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMins = Math.max(1, Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60)));

  const countdown =
    diffHours >= 24
      ? `Sekitar ${Math.ceil(diffHours / 24)} hari lagi`
      : diffHours >= 1
        ? `Sekitar ${diffHours} jam ${diffMins} menit lagi`
        : `Sekitar ${diffMins} menit lagi`;

  return {
    label: 'Estimasi Selesai',
    value: formattedEta,
    helper: countdown,
    tone: 'info',
  };
}

export function classifyTrackingError(err: unknown): TrackingErrorClassification {
  if (err instanceof ApiError) {
    if (err.status === 404 || err.status === 410) {
      return {
        kind: 'INVALID_TOKEN',
        title: 'Tautan Tidak Berlaku',
        message:
          err.message ||
          'Tautan tracking tidak ditemukan, telah kedaluwarsa, atau sudah dicabut oleh outlet.',
        isFatalTokenError: true,
      };
    }
    if (err.status === 429) {
      return {
        kind: 'RATE_LIMITED',
        title: 'Terlalu Banyak Permintaan',
        message: 'Permintaan pembaruan terlalu cepat. Sistem akan mencoba lagi sebentar lagi.',
        isFatalTokenError: false,
      };
    }
    if (err.status === 0 || err.status === 408 || err.code === 'NETWORK_ERROR') {
      return {
        kind: 'NETWORK',
        title: 'Koneksi Terputus',
        message: 'Gagal terhubung ke server. Periksa internet Anda lalu tekan Segarkan.',
        isFatalTokenError: false,
      };
    }
    return {
      kind: 'SERVER',
      title: 'Gangguan Sementara',
      message: err.message || 'Server sedang sibuk. Silakan coba beberapa saat lagi.',
      isFatalTokenError: false,
    };
  }

  return {
    kind: 'NETWORK',
    title: 'Gagal Memuat Data',
    message:
      err instanceof Error
        ? err.message
        : 'Terjadi gangguan jaringan saat mengambil status pesanan.',
    isFatalTokenError: false,
  };
}
