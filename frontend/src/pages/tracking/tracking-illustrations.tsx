import React from 'react';
import type { HeroIllustrationKey, HeroTone } from './tracking-helpers';

interface TrackingIllustrationProps {
  kind: HeroIllustrationKey;
  tone: HeroTone;
}

const TONE_SURFACE: Record<HeroTone, string> = {
  brand: 'bg-[#FE01D5]/10 text-[#880078] border-[#FE01D5]/30',
  info: 'bg-[#176BFF]/10 text-[#176BFF] border-[#176BFF]/25',
  success: 'bg-[#008B60]/10 text-[#008B60] border-[#008B60]/25',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-[#C00020]/10 text-[#C00020] border-[#C00020]/25',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const TrackingIllustration: React.FC<TrackingIllustrationProps> = ({ kind, tone }) => {
  const surfaceClass = TONE_SURFACE[tone];

  return (
    <div
      className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border flex items-center justify-center shrink-0 overflow-hidden ${surfaceClass}`}
      aria-hidden="true"
    >
      {kind === 'washing' && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <rect x="12" y="8" width="40" height="48" rx="8" stroke="currentColor" strokeWidth="3" fill="white" fillOpacity="0.65" />
          <line x1="12" y1="20" x2="52" y2="20" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="20" cy="14" r="2" fill="currentColor" />
          <circle cx="27" cy="14" r="2" fill="currentColor" />
          <circle cx="32" cy="37" r="12" stroke="currentColor" strokeWidth="3" />
          <path
            d="M23 38c2.5-3 6-3 9 0s6.5 3 9 0"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="origin-center animate-pulse motion-reduce:animate-none"
          />
          <circle
            cx="28"
            cy="33"
            r="2"
            fill="currentColor"
            className="animate-bounce motion-reduce:animate-none"
          />
          <circle cx="36" cy="41" r="1.75" fill="currentColor" />
        </svg>
      )}

      {kind === 'drying' && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <circle cx="32" cy="32" r="14" stroke="currentColor" strokeWidth="3" fill="white" fillOpacity="0.65" />
          <path
            d="M25 26c3-3 3-7 0-10M32 24c3-3 3-7 0-10M39 26c3-3 3-7 0-10"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="animate-pulse motion-reduce:animate-none"
          />
          <path d="M24 34c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )}

      {kind === 'ironing' && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <path
            d="M16 42h34c0-9-7-15-18-15H20l-4 15z"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
            fill="white"
            fillOpacity="0.7"
          />
          <path d="M24 27v-5c0-2.5 2-4 4.5-4H40" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <line x1="14" y1="48" x2="50" y2="48" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="24" cy="52" r="1.5" fill="currentColor" className="animate-pulse motion-reduce:animate-none" />
          <circle cx="32" cy="53" r="1.5" fill="currentColor" className="animate-pulse motion-reduce:animate-none" />
          <circle cx="40" cy="52" r="1.5" fill="currentColor" className="animate-pulse motion-reduce:animate-none" />
        </svg>
      )}

      {(kind === 'received' || kind === 'queued') && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <rect x="14" y="14" width="36" height="38" rx="6" stroke="currentColor" strokeWidth="3" fill="white" fillOpacity="0.7" />
          <path d="M24 14v-3a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v3" stroke="currentColor" strokeWidth="2.5" />
          <line x1="22" y1="27" x2="42" y2="27" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="22" y1="35" x2="38" y2="35" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="22" y1="43" x2="34" y2="43" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )}

      {(kind === 'qc' || kind === 'ready') && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <path
            d="M14 24l18-10 18 10v20l-18 10-18-10V24z"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinejoin="round"
            fill="white"
            fillOpacity="0.7"
          />
          <path d="M14 24l18 10 18-10" stroke="currentColor" strokeWidth="2.5" />
          <line x1="32" y1="34" x2="32" y2="54" stroke="currentColor" strokeWidth="2.5" />
          <path
            d="M46 14l1.5 3.5L51 19l-3.5 1.5L46 24l-1.5-3.5L41 19l3.5-1.5L46 14z"
            fill="currentColor"
            className="animate-pulse motion-reduce:animate-none"
          />
        </svg>
      )}

      {(kind === 'completed' || kind === 'pickup_converted') && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="3" fill="white" fillOpacity="0.75" />
          <path
            d="M22 33l7 7 14-15"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {kind === 'cancelled' && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <circle cx="32" cy="32" r="20" stroke="currentColor" strokeWidth="3" fill="white" fillOpacity="0.75" />
          <path d="M24 24l16 16M40 24L24 40" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      )}

      {(kind === 'pickup_requested' ||
        kind === 'pickup_confirmed' ||
        kind === 'pickup_assigned' ||
        kind === 'pickup_picked_up' ||
        kind === 'unknown') && (
        <svg viewBox="0 0 64 64" className="w-11 h-11 sm:w-12 sm:h-12" fill="none">
          <rect x="10" y="22" width="28" height="20" rx="4" stroke="currentColor" strokeWidth="3" fill="white" fillOpacity="0.7" />
          <path d="M38 28h10l6 7v7H38V28z" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" fill="white" fillOpacity="0.7" />
          <circle cx="21" cy="45" r="4.5" stroke="currentColor" strokeWidth="3" fill="white" />
          <circle cx="46" cy="45" r="4.5" stroke="currentColor" strokeWidth="3" fill="white" />
        </svg>
      )}
    </div>
  );
};
