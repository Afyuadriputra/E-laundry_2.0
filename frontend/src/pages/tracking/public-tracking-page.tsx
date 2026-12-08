import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  HelpCircle,
  Loader2,
  MapPin,
  MessageCircle,
  PackageCheck,
  Phone,
  RefreshCw,
  Share2,
  ShieldCheck,
  Shirt,
  Sparkles,
  UserCheck,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  formatRupiah,
  getPaymentStatusLabel,
} from '../../lib/utils';
import { trackingApi } from '../../services/tracking';
import type { PublicTrackingRead } from '../../types/tracking';
import { TrackingIllustration } from './tracking-illustrations';
import {
  buildTrackingSteps,
  classifyTrackingError,
  computePollDelayMs,
  formatQuantityWithUnit,
  formatRelativeUpdatedTime,
  formatWibDateTime,
  formatWibTimeOnly,
  getEstimatedCompletionSummary,
  getStatusHeroConfig,
  getTrackingProgressPercent,
  isTerminalTrackingStatus,
  shouldPollTracking,
  type TrackingErrorClassification,
  type TrackingStepItem,
} from './tracking-helpers';

interface PublicTrackingPageProps {
  token: string;
}

const INTAKE_LABELS: Record<string, string> = {
  WALK_IN: 'Antar ke Outlet',
  PICKUP: 'Dijemput Kurir',
};

const RETURN_LABELS: Record<string, string> = {
  SELF_PICKUP: 'Ambil Sendiri di Outlet',
  DELIVERY: 'Diantar Kurir',
};

const HERO_ACCENT_BORDER: Record<string, string> = {
  brand: 'border-[#FE01D5]/30 bg-white',
  info: 'border-[#176BFF]/25 bg-white',
  success: 'border-[#008B60]/30 bg-white',
  warning: 'border-amber-300 bg-white',
  danger: 'border-[#C00020]/30 bg-white',
  neutral: 'border-slate-200 bg-white',
};

const HERO_BADGE_CLASS: Record<string, string> = {
  brand: 'bg-[#FE01D5]/12 text-[#880078] border-[#FE01D5]/30',
  info: 'bg-[#176BFF]/10 text-[#176BFF] border-[#176BFF]/25',
  success: 'bg-[#008B60]/12 text-[#008B60] border-[#008B60]/30',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-[#C00020]/10 text-[#C00020] border-[#C00020]/25',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

const PROGRESS_BAR_FILL: Record<string, string> = {
  brand: 'bg-[#880078]',
  info: 'bg-[#176BFF]',
  success: 'bg-[#008B60]',
  warning: 'bg-amber-500',
  danger: 'bg-[#C00020]',
  neutral: 'bg-slate-600',
};

function TrackingSkeleton() {
  return (
    <div
      className="min-h-screen bg-[#F4F5F7] text-[#080808] overflow-x-hidden"
      aria-busy="true"
      aria-label="Memuat status pesanan"
    >
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-4 w-40 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
            <div className="h-3 w-28 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="h-11 w-28 rounded-xl bg-slate-200 animate-pulse motion-reduce:animate-none" />
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-200 animate-pulse motion-reduce:animate-none shrink-0" />
            <div className="flex-1 space-y-2.5">
              <div className="h-5 w-28 rounded-full bg-slate-200 animate-pulse motion-reduce:animate-none" />
              <div className="h-7 w-60 max-w-full rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
              <div className="h-4 w-full max-w-md rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="h-5 w-44 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-200 animate-pulse motion-reduce:animate-none shrink-0" />
                <div className="flex-1 h-4 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
              </div>
            ))}
          </div>
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 h-36 animate-pulse motion-reduce:animate-none" />
            <div className="bg-white rounded-2xl border border-slate-200 p-5 h-32 animate-pulse motion-reduce:animate-none" />
          </div>
        </div>
      </main>
    </div>
  );
}

export const PublicTrackingPage: React.FC<PublicTrackingPageProps> = ({ token }) => {
  return <PublicTrackingView key={token} token={token} />;
};

const PublicTrackingView: React.FC<PublicTrackingPageProps> = ({ token }) => {
  const [data, setData] = useState<PublicTrackingRead | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorInfo, setErrorInfo] = useState<TrackingErrorClassification | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [consecutiveErrors, setConsecutiveErrors] = useState(0);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [isVisible, setIsVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
  );

  // Interactive UI states preserved across manual/background refreshes
  const [expandedStepKey, setExpandedStepKey] = useState<string | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(true);
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const requestSeqRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);
  const dataRef = useRef<PublicTrackingRead | null>(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const fetchTracking = useCallback(
    async (mode: 'initial' | 'manual' | 'poll') => {
      const seq = ++requestSeqRef.current;
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      if (mode !== 'initial') {
        setIsRefreshing(true);
      }

      try {
        const res = await trackingApi.getTrackingData(token, controller.signal);
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        const now = new Date();
        setData(res);
        setErrorInfo(null);
        setConsecutiveErrors(0);
        setIsRateLimited(false);
        setLastUpdatedAt(now);
        setNowTick(now);
        setIsInitialLoading(false);
        setIsRefreshing(false);
      } catch (err: unknown) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) {
          return;
        }
        const classified = classifyTrackingError(err);
        if (classified.isFatalTokenError) {
          setData(null);
        }
        setErrorInfo(classified);
        setConsecutiveErrors((prev) => prev + 1);
        setIsRateLimited(classified.kind === 'RATE_LIMITED');
        setIsInitialLoading(false);
        setIsRefreshing(false);
      }
    },
    [token],
  );

  // Initial load on mount
  useEffect(() => {
    const seq = ++requestSeqRef.current;
    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    async function loadInitial() {
      try {
        const res = await trackingApi.getTrackingData(token, controller.signal);
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        const now = new Date();
        setData(res);
        setErrorInfo(null);
        setConsecutiveErrors(0);
        setIsRateLimited(false);
        setLastUpdatedAt(now);
        setNowTick(now);
        setIsInitialLoading(false);
      } catch (err: unknown) {
        if (controller.signal.aborted || seq !== requestSeqRef.current) return;
        const classified = classifyTrackingError(err);
        if (classified.isFatalTokenError) {
          setData(null);
        }
        setErrorInfo(classified);
        setConsecutiveErrors((prev) => prev + 1);
        setIsRateLimited(classified.kind === 'RATE_LIMITED');
        setIsInitialLoading(false);
      }
    }

    void loadInitial();

    return () => {
      controller.abort();
    };
  }, [token]);

  // Track tab visibility and refresh immediately on return if active
  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = document.visibilityState !== 'hidden';
      setIsVisible(visible);
      if (
        visible &&
        dataRef.current &&
        !isTerminalTrackingStatus(dataRef.current.tracking_type, dataRef.current.current_status)
      ) {
        void fetchTracking('poll');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchTracking]);

  // Adaptive polling timer (30s normal, exponential backoff on error/429, stops on terminal/fatal)
  const canPoll = shouldPollTracking({
    trackingType: data?.tracking_type ?? null,
    status: data?.current_status ?? null,
    isVisible,
    hasFatalTokenError: errorInfo?.isFatalTokenError ?? false,
  });

  useEffect(() => {
    if (!canPoll) return;
    const delayMs = computePollDelayMs(consecutiveErrors, isRateLimited);
    const timerId = window.setTimeout(() => {
      void fetchTracking('poll');
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [canPoll, consecutiveErrors, isRateLimited, lastUpdatedAt, fetchTracking]);

  // Keep relative "Terakhir diperbarui" fresh without excessive renders
  useEffect(() => {
    if (!lastUpdatedAt) return;
    const ticker = window.setInterval(() => {
      setNowTick(new Date());
    }, 10_000);
    return () => window.clearInterval(ticker);
  }, [lastUpdatedAt]);

  const handleManualRefresh = () => {
    if (isRefreshing) return;
    void fetchTracking('manual');
  };

  const handleCopyOrderNumber = async () => {
    if (!data?.order_number) return;
    try {
      await navigator.clipboard?.writeText(data.order_number);
      setCopiedOrder(true);
      window.setTimeout(() => setCopiedOrder(false), 2000);
    } catch {
      setCopiedOrder(false);
    }
  };

  const handleShareLink = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const title = data?.order_number
      ? `Status Pesanan ${data.order_number}`
      : 'Lacak Status Laundry';

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({ title, url });
        setShareFeedback('Tautan dibagikan');
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setShareFeedback('Tautan disalin');
      }
    } catch {
      // User dismissed share sheet or clipboard denied; fail silently
    } finally {
      window.setTimeout(() => setShareFeedback(null), 2200);
    }
  };

  const steps = useMemo(() => (data ? buildTrackingSteps(data) : []), [data]);
  const hero = useMemo(
    () =>
      data ? getStatusHeroConfig(data.tracking_type, data.current_status, data.return_method) : null,
    [data],
  );
  const progressPercent = useMemo(
    () => (data ? getTrackingProgressPercent(data, steps) : 0),
    [data, steps],
  );
  const etaSummary = useMemo(
    () => (data ? getEstimatedCompletionSummary(data, nowTick) : null),
    [data, nowTick],
  );

  if (isInitialLoading && !data) {
    return <TrackingSkeleton />;
  }

  // Fatal or initial-load error screen (no cached data to preserve)
  if (!data && errorInfo) {
    const isTokenInvalid = errorInfo.isFatalTokenError;
    return (
      <div className="min-h-screen bg-[#F4F5F7] text-[#080808] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm text-center">
          <div
            className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 ${
              isTokenInvalid
                ? 'bg-[#C00020]/10 text-[#C00020]'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {isTokenInvalid ? <XCircle className="w-8 h-8" /> : <WifiOff className="w-8 h-8" />}
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-[#080808] mb-2">{errorInfo.title}</h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">{errorInfo.message}</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            {!isTokenInvalid && (
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#880078] text-white text-sm font-semibold hover:bg-[#700062] transition disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                Coba Lagi
              </button>
            )}
            <a
              href="/"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-slate-100 text-[#080808] text-sm font-semibold hover:bg-slate-200 transition"
            >
              Kembali ke Beranda
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!data || !hero || !etaSummary) {
    return <TrackingSkeleton />;
  }

  const isTerminal = isTerminalTrackingStatus(data.tracking_type, data.current_status);
  const relativeUpdated = formatRelativeUpdatedTime(lastUpdatedAt, nowTick);
  const exactUpdatedWib = formatWibTimeOnly(lastUpdatedAt);
  const isPickup = data.tracking_type === 'PICKUP_REQUEST';

  return (
    <div className="min-h-screen bg-[#F4F5F7] text-[#080808] pb-12 overflow-x-hidden">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-bold text-[#080808] truncate">
                {data.business_contact.name}
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Pelacakan Pesanan Resmi
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                  errorInfo
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : isTerminal
                      ? 'bg-[#008B60]/10 text-[#008B60] border-[#008B60]/25'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {errorInfo ? (
                  <>
                    <WifiOff className="w-3 h-3" aria-hidden="true" />
                    Gangguan koneksi
                  </>
                ) : isTerminal ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Status final
                  </>
                ) : (
                  <>
                    <Wifi className="w-3 h-3" aria-hidden="true" />
                    Live update
                  </>
                )}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5" data-testid="last-updated-text">
              Terakhir diperbarui: <span className="font-semibold text-[#080808]">{relativeUpdated}</span>
              {lastUpdatedAt ? <span className="text-slate-500"> ({exactUpdatedWib})</span> : null}
            </p>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            aria-label="Segarkan status pesanan"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-[#080808] text-xs sm:text-sm font-semibold hover:border-[#880078] hover:text-[#880078] transition disabled:opacity-60 shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 ${isRefreshing ? 'animate-spin motion-reduce:animate-none' : ''}`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? 'Menyegarkan...' : 'Segarkan'}</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 sm:pt-6 space-y-5">
        {/* Non-blocking recovery banner when background/manual refresh fails but valid data exists */}
        {errorInfo && !errorInfo.isFatalTokenError && (
          <div
            role="status"
            className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="text-xs sm:text-sm text-amber-900">
                <p className="font-semibold">{errorInfo.title}</p>
                <p className="text-amber-800">{errorInfo.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isRefreshing}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-900 text-white text-xs font-semibold hover:bg-amber-950 transition shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {/* Dynamic Status Hero */}
        <section
          aria-labelledby="tracking-hero-title"
          className={`rounded-2xl border p-5 sm:p-6 shadow-sm ${HERO_ACCENT_BORDER[hero.tone]}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
            <TrackingIllustration kind={hero.illustration} tone={hero.tone} />

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${HERO_BADGE_CLASS[hero.tone]}`}
                >
                  {data.status_label || hero.badgeText}
                </span>

                {data.order_number && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-xs sm:text-sm font-bold text-[#080808] bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                      {data.order_number}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyOrderNumber}
                      aria-label="Salin nomor pesanan"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-[#880078] hover:text-[#880078] transition"
                    >
                      {copiedOrder ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#008B60]" aria-hidden="true" />
                          <span className="text-[#008B60]">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleShareLink}
                      aria-label="Bagikan tautan pelacakan"
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-[#880078] hover:text-[#880078] transition"
                    >
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{shareFeedback || 'Bagikan'}</span>
                    </button>
                  </div>
                )}
              </div>

              <h1
                id="tracking-hero-title"
                className="text-xl sm:text-2xl font-bold text-[#080808] tracking-tight"
              >
                {hero.title}
              </h1>
              <p className="text-sm text-slate-700 mt-1 leading-relaxed">{hero.subtitle}</p>
              <p className="text-xs sm:text-sm text-slate-600 mt-2 bg-[#F4F5F7] rounded-xl px-3.5 py-2.5 border border-slate-200/80">
                {hero.guidance}
              </p>
            </div>
          </div>

          {/* Progress Bar + Estimated Completion */}
          <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1.5">
                <span>Progres Pesanan</span>
                <span data-testid="progress-percent">{progressPercent}%</span>
              </div>
              <div
                className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden"
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Persentase progres pesanan"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${PROGRESS_BAR_FILL[hero.tone]}`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="flex items-start gap-2.5 sm:justify-end">
              <Clock className="w-4 h-4 text-[#880078] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {etaSummary.label}
                </p>
                <p className="text-sm font-bold text-[#080808]">{etaSummary.value}</p>
                <p className="text-xs text-slate-600">{etaSummary.helper}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Golden Ratio 2-Column Desktop / Single-Column Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.618fr)_minmax(0,1fr)] gap-5 items-start">
          {/* Primary Column: Interactive Timeline Stepper */}
          <section
            aria-labelledby="timeline-heading"
            className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2
                id="timeline-heading"
                className="text-sm sm:text-base font-bold text-[#080808] flex items-center gap-2"
              >
                <PackageCheck className="w-5 h-5 text-[#880078]" aria-hidden="true" />
                <span>{isPickup ? 'Progres Penjemputan' : 'Tahapan Proses Laundry'}</span>
              </h2>
              <span className="text-xs text-slate-500">Ketuk tahap untuk detail</span>
            </div>

            <ol className="space-y-2.5" aria-label="Daftar tahapan pesanan">
              {steps.map((step: TrackingStepItem, idx: number) => {
                const isExpanded = expandedStepKey === step.key;
                const isCompleted = step.state === 'completed';
                const isActive = step.state === 'active';
                const isSkipped = step.state === 'skipped';
                const isCancelled = step.state === 'cancelled';

                return (
                  <li key={step.key} className="rounded-xl border border-slate-200/80 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setExpandedStepKey(isExpanded ? null : step.key)}
                      aria-expanded={isExpanded}
                      className={`w-full min-h-[52px] px-3.5 py-3 flex items-center gap-3 text-left transition ${
                        isActive
                          ? 'bg-[#FE01D5]/6 hover:bg-[#FE01D5]/10'
                          : isCompleted
                            ? 'bg-white hover:bg-slate-50'
                            : 'bg-slate-50/60 hover:bg-slate-100/70'
                      }`}
                    >
                      {/* Step Marker */}
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                          isCompleted
                            ? 'bg-[#008B60] text-white'
                            : isActive
                              ? 'bg-[#880078] text-white ring-4 ring-[#FE01D5]/25'
                              : isCancelled
                                ? 'bg-[#C00020] text-white'
                                : isSkipped
                                  ? 'bg-slate-200 text-slate-600 border border-dashed border-slate-400'
                                  : 'bg-slate-200 text-slate-600'
                        }`}
                        aria-hidden="true"
                      >
                        {isCompleted ? (
                          <Check className="w-4 h-4" />
                        ) : isCancelled ? (
                          <XCircle className="w-4 h-4" />
                        ) : isActive ? (
                          <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none" />
                        ) : isSkipped ? (
                          '–'
                        ) : (
                          idx + 1
                        )}
                      </span>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-semibold ${
                              isCompleted || isActive
                                ? 'text-[#080808]'
                                : isCancelled
                                  ? 'text-[#C00020]'
                                  : 'text-slate-600'
                            }`}
                          >
                            {step.label}
                          </span>

                          {isActive && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#880078] text-white">
                              Sedang Berjalan
                            </span>
                          )}
                          {isSkipped && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-700">
                              Tidak diperlukan
                            </span>
                          )}
                          {isCancelled && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#C00020]/10 text-[#C00020]">
                              Dihentikan
                            </span>
                          )}
                        </div>
                        {step.timestamp && (
                          <p className="text-xs text-slate-500 mt-0.5">
                            {formatWibDateTime(step.timestamp)}
                          </p>
                        )}
                      </div>

                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-3.5 pt-2 bg-slate-50 border-t border-slate-200/80 text-xs sm:text-sm text-slate-700 space-y-1.5">
                        <p>{step.description}</p>
                        {step.timestamp && (
                          <p className="text-xs text-slate-600">
                            Waktu tercatat:{' '}
                            <span className="font-semibold">{formatWibDateTime(step.timestamp)}</span>
                          </p>
                        )}
                        {step.note && (
                          <p className="text-xs text-slate-700 bg-white rounded-lg px-3 py-2 border border-slate-200">
                            Catatan: {step.note}
                          </p>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Secondary Column: Progressive Disclosure & Context Cards */}
          <div className="space-y-4">
            {/* Collapsible Laundry Details */}
            <section
              aria-labelledby="laundry-details-heading"
              className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setIsDetailsOpen((prev) => !prev)}
                aria-expanded={isDetailsOpen}
                className="w-full min-h-[52px] px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Shirt className="w-5 h-5 text-[#880078] shrink-0" aria-hidden="true" />
                  <div>
                    <h2
                      id="laundry-details-heading"
                      className="text-sm font-bold text-[#080808]"
                    >
                      Rincian Cucian
                    </h2>
                    <p className="text-xs text-slate-500">
                      {data.service_summary.length > 0
                        ? `${data.service_summary.length} layanan terdaftar`
                        : 'Menunggu pencatatan item'}
                    </p>
                  </div>
                </div>
                {isDetailsOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                )}
              </button>

              {isDetailsOpen && (
                <div className="px-5 pb-5 pt-1 border-t border-slate-100">
                  {data.service_summary.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-600 bg-slate-50 rounded-xl border border-slate-200/70">
                      Rincian layanan akan tampil setelah petugas outlet menimbang dan mencatat cucian.
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {data.service_summary.map((item, idx) => (
                        <li
                          key={`${item.service_name}-${idx}`}
                          className="py-3 flex items-start justify-between gap-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#080808] break-words">
                              {item.service_name}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {formatQuantityWithUnit(item.quantity, item.unit)} ×{' '}
                              {formatRupiah(item.unit_price)}
                            </p>
                          </div>
                          <span className="font-bold text-[#080808] tabular-nums shrink-0">
                            {formatRupiah(item.line_total)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            {/* Payment Summary (Explicitly hidden for PICKUP_REQUEST) */}
            {!isPickup && (
              <section
                aria-labelledby="payment-heading"
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h2
                    id="payment-heading"
                    className="text-sm font-bold text-[#080808] flex items-center gap-2"
                  >
                    <CreditCard className="w-4 h-4 text-[#880078]" aria-hidden="true" />
                    <span>Status Pembayaran</span>
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                      data.financial_summary.payment_status === 'PAID'
                        ? 'bg-[#008B60]/12 text-[#008B60]'
                        : data.financial_summary.payment_status === 'PARTIALLY_PAID'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-[#C00020]/10 text-[#C00020]'
                    }`}
                  >
                    {getPaymentStatusLabel(data.financial_summary.payment_status)}
                  </span>
                </div>

                <dl className="space-y-2 text-xs sm:text-sm">
                  <div className="flex items-center justify-between text-slate-700">
                    <dt>Total Tagihan</dt>
                    <dd className="font-semibold text-[#080808] tabular-nums">
                      {formatRupiah(data.financial_summary.total_amount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between text-slate-700">
                    <dt>Sudah Dibayar</dt>
                    <dd className="font-semibold text-[#008B60] tabular-nums">
                      {formatRupiah(data.financial_summary.paid_amount)}
                    </dd>
                  </div>
                  {data.financial_summary.remaining_amount > 0 && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <dt className="font-semibold text-[#C00020]">Sisa Tagihan</dt>
                      <dd className="font-bold text-[#C00020] tabular-nums">
                        {formatRupiah(data.financial_summary.remaining_amount)}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {/* Masked Customer Info & Order Metadata */}
            <section
              aria-labelledby="customer-info-heading"
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2
                id="customer-info-heading"
                className="text-sm font-bold text-[#080808] flex items-center gap-2"
              >
                <UserCheck className="w-4 h-4 text-[#880078]" aria-hidden="true" />
                <span>Informasi Pelanggan</span>
              </h2>
              <dl className="space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-600">Nama</dt>
                  <dd className="font-semibold text-[#080808]">{data.customer_name_masked}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-600">Nomor HP</dt>
                  <dd className="font-mono font-semibold text-[#080808]">
                    {data.customer_phone_masked}
                  </dd>
                </div>
                {data.intake_method && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-600">Penerimaan</dt>
                    <dd className="font-medium text-[#080808]">
                      {INTAKE_LABELS[data.intake_method] || data.intake_method}
                    </dd>
                  </div>
                )}
                {data.return_method && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-600">Pengambilan</dt>
                    <dd className="font-medium text-[#080808]">
                      {RETURN_LABELS[data.return_method] || data.return_method}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-600">Dibuat pada</dt>
                  <dd className="font-medium text-[#080808]">
                    {formatWibDateTime(data.created_at)}
                  </dd>
                </div>
              </dl>
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1 border-t border-slate-100">
                <ShieldCheck className="w-3.5 h-3.5 text-[#008B60] shrink-0" aria-hidden="true" />
                <span>Data pribadi disamarkan untuk melindungi privasi Anda.</span>
              </p>
            </section>

            {/* Outlet Contact Card */}
            <section
              aria-labelledby="outlet-contact-heading"
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3"
            >
              <h2
                id="outlet-contact-heading"
                className="text-sm font-bold text-[#080808] flex items-center gap-2"
              >
                <HelpCircle className="w-4 h-4 text-[#880078]" aria-hidden="true" />
                <span>Butuh Bantuan?</span>
              </h2>
              <div className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                <p className="font-semibold text-[#080808] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#880078] shrink-0" aria-hidden="true" />
                  <span>{data.business_contact.name}</span>
                </p>
                {data.business_contact.address && (
                  <p className="text-xs text-slate-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{data.business_contact.address}</span>
                  </p>
                )}
                {data.business_contact.phone && (
                  <p className="text-xs text-slate-600 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                    <span>{data.business_contact.phone}</span>
                  </p>
                )}
              </div>

              {data.business_contact.whatsapp_url && (
                <a
                  href={data.business_contact.whatsapp_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#008B60] text-white text-sm font-semibold hover:bg-[#00704D] transition"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Hubungi Outlet via WhatsApp</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
};
