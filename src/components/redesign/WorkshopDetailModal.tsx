import { ArrowRight, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { WorkshopRecord } from '../../config/competitionBrands';

interface WorkshopDetailModalProps {
  workshop: WorkshopRecord | null;
  onClose: () => void;
}

export function WorkshopDetailModal({ workshop, onClose }: WorkshopDetailModalProps) {
  useEffect(() => {
    if (!workshop) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [workshop, onClose]);

  if (!workshop || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="workshop-modal-title"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-[#040505]/86 backdrop-blur-md"
      />

      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0D100F] text-white shadow-[0_32px_90px_rgba(0,0,0,0.9)]">
        <div
          aria-hidden="true"
          className="h-px w-full shrink-0"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(174, 221, 0, 0.85) 50%, transparent 100%)',
          }}
        />

        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] px-5 py-4 sm:px-7 sm:py-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
              {workshop.subtitle}
            </p>
            <h2
              id="workshop-modal-title"
              className="mt-1.5 font-display text-xl font-bold text-white uppercase sm:text-2xl"
            >
              {workshop.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workshop details"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.03] text-white transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <p className="font-sans text-sm leading-relaxed text-[#D6DAD2]">
            {workshop.fullDescription}
          </p>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-white/[0.08] bg-[#121614] p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-[#939A91] uppercase">Schedule</dt>
              <dd className="mt-1 font-medium text-white">{workshop.scheduleNotice}</dd>
            </div>
            <div>
              <dt className="text-[#939A91] uppercase">Registration / Fee</dt>
              <dd className="mt-1 font-medium text-white">{workshop.feeNotice}</dd>
            </div>
            <div>
              <dt className="text-[#939A91] uppercase">Format</dt>
              <dd className="mt-1 font-medium text-white">{workshop.format}</dd>
            </div>
            <div>
              <dt className="text-[#939A91] uppercase">Eligibility</dt>
              <dd className="mt-1 font-medium text-white">{workshop.eligibility}</dd>
            </div>
          </dl>

          <div>
            <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#939A91] uppercase">
              Key Focus Areas
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#D6DAD2]">
              {workshop.topics.map((topic, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-display text-xs font-bold text-[#AEDD00] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{topic}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="flex shrink-0 flex-col-reverse gap-2.5 border-t border-white/[0.08] px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-7">
          <button
            type="button"
            onClick={onClose}
            className="ix-btn-ghost min-h-[44px] w-full rounded-full px-4 text-xs sm:w-auto"
          >
            Close
          </button>

          {workshop.actionTo && (
            <Link
              to={workshop.actionTo}
              onClick={onClose}
              className="ix-btn-primary min-h-[44px] w-full rounded-full px-5 text-xs sm:w-auto"
            >
              <span>{workshop.actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
