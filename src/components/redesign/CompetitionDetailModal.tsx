import { ArrowRight, Download, FileText, X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';
import { downloadStoredPdf } from '../../lib/pdfStorage';

interface CompetitionDetailModalProps {
  competition: BrandedCompetitionRecord | null;
  onClose: () => void;
}

export function CompetitionDetailModal({
  competition,
  onClose,
}: CompetitionDetailModalProps) {
  useEffect(() => {
    if (!competition) return;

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
  }, [competition, onClose]);

  if (!competition || typeof document === 'undefined') return null;

  const registerUrl = `/register?competition=${encodeURIComponent(
    competition.linkedCompetitionId
  )}&category=${encodeURIComponent(competition.scope)}`;

  const hasDownloadableDoc = Boolean(competition.guidelinesDocId || competition.guidelinesPdfUrl);

  const handleDownload = async () => {
    if (competition.guidelinesDocId) {
      await downloadStoredPdf(
        competition.guidelinesDocId,
        `${competition.brandName}_${competition.officialTitle}_guidelines`
      );
      return;
    }
    if (competition.guidelinesPdfUrl) {
      const a = document.createElement('a');
      a.href = competition.guidelinesPdfUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.download = `${competition.officialTitle.toLowerCase().replace(/\s+/g, '_')}_guidelines.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="comp-modal-title"
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="absolute inset-0 bg-[#040505]/86 backdrop-blur-md transition-opacity duration-200"
      />

      <div className="relative z-10 flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0D100F] text-white shadow-[0_32px_90px_rgba(0,0,0,0.9)]">
        {/* Top Accent Line */}
        <div
          aria-hidden="true"
          className="h-px w-full"
          style={{
            background: `linear-gradient(90deg, transparent 0%, ${competition.accentHex} 50%, transparent 100%)`,
          }}
        />

        {/* Header */}
        <div className="relative flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] bg-[#101412]/80 px-5 py-5 sm:px-8 sm:py-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
              <span>{competition.scope}</span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="text-[#939A91]">{competition.officialTitle}</span>
            </div>

            <div className="mt-2.5 flex items-center gap-3.5">
              {competition.logoUrl ? (
                <img
                  src={competition.logoUrl}
                  alt={competition.brandName}
                  className="h-11 w-11 rounded-xl object-contain"
                />
              ) : (
                <div
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] font-display text-sm font-bold tracking-wider"
                  style={{ color: competition.accentHex }}
                >
                  {competition.monogram}
                </div>
              )}

              <div>
                <h2
                  id="comp-modal-title"
                  className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl"
                >
                  {competition.brandName}
                </h2>
                <p className="text-xs text-[#939A91] sm:text-sm">
                  {competition.officialTitle} · {competition.participationFormat}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close competition details"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.03] text-white transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-7 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#939A91] uppercase">
              Overview
            </h3>
            <p className="mt-2.5 font-sans text-sm leading-relaxed text-[#D6DAD2] sm:text-[15px]">
              {competition.fullDescription}
            </p>
          </div>

          {/* Key Specs */}
          <dl className="grid grid-cols-1 gap-4 rounded-xl border border-white/[0.08] bg-[#121614] p-4 sm:grid-cols-2 sm:p-5">
            <div>
              <dt className="text-[11px] font-medium text-[#939A91] uppercase">Eligibility</dt>
              <dd className="mt-1 text-sm font-medium text-white">{competition.eligibility}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#939A91] uppercase">Format</dt>
              <dd className="mt-1 text-sm font-medium text-white">
                {competition.participationFormat}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#939A91] uppercase">Deadline</dt>
              <dd className="mt-1 text-sm font-medium text-white">{competition.deadline}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium text-[#939A91] uppercase">Status</dt>
              <dd
                className={`mt-1 text-sm font-semibold ${
                  competition.registrationAvailable ? 'text-[#AEDD00]' : 'text-[#939A91]'
                }`}
              >
                {competition.registrationAvailable ? 'Registration Open' : 'Currently Closed'}
              </dd>
            </div>
          </dl>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#939A91] uppercase">
              Categories
            </h3>
            <div className="mt-3 divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-[#111513]">
              {competition.categories.map((cat) => (
                <div key={cat.id} className="px-4 py-3.5 sm:px-5">
                  <p className="font-display text-sm font-semibold text-white">{cat.name}</p>
                  {cat.description && (
                    <p className="mt-0.5 text-xs text-[#939A91]">{cat.description}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Rules */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#939A91] uppercase">
              Rules &amp; Requirements
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#D6DAD2]">
              {competition.rules.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-3">
                  <span className="mt-0.5 font-display text-xs font-bold text-[#AEDD00] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Submission Instructions */}
          <div>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-[#939A91] uppercase">
              Submission Instructions
            </h3>
            <p className="mt-2.5 font-sans text-sm leading-relaxed text-[#D6DAD2]">
              {competition.submissionInstructions}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex shrink-0 flex-col gap-3 border-t border-white/[0.08] bg-[#101412]/90 px-5 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-8">
          <div>
            {hasDownloadableDoc ? (
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#AEDD00]/60 hover:text-[#AEDD00] sm:w-auto"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Download Guidelines PDF</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 text-xs text-[#939A91]">
                <FileText className="h-3.5 w-3.5 shrink-0" />
                <span>Guidelines PDF coming soon</span>
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="ix-btn-ghost min-h-[44px] rounded-full px-4 text-xs"
            >
              Close
            </button>
            {competition.registrationAvailable ? (
              <Link
                to={registerUrl}
                onClick={onClose}
                className="ix-btn-primary min-h-[44px] flex-1 rounded-full px-5 py-2 text-xs sm:flex-initial"
              >
                <span>Register</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            ) : (
              <span className="inline-flex min-h-[44px] items-center rounded-full border border-white/10 bg-white/[0.03] px-5 text-xs font-semibold text-[#939A91]">
                Closed
              </span>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
