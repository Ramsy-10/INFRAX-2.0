import { Download, FileText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';
import { useSiteData } from '../../context/SiteDataContext';
import { downloadStoredPdf } from '../../lib/pdfStorage';
import { getCardAccentById } from '../common/ArchitecturalCardShell';
import { CompetitionDetailModal } from './CompetitionDetailModal';
import { CompetitionSolidCard } from './CompetitionSolidCard';

interface CompetitionCategoryViewProps {
  activeCategory: 'inter-school' | 'intra-school';
  showGeneralDocuments?: boolean;
}

export function CompetitionCategoryView({
  activeCategory,
  showGeneralDocuments = false,
}: CompetitionCategoryViewProps) {
  const { showcaseCompetitions, generalDocuments } = useSiteData();
  const [selectedModal, setSelectedModal] = useState<BrandedCompetitionRecord | null>(null);

  const isInter = activeCategory === 'inter-school';
  const scope = isInter ? 'Inter-School' : 'Intra-School';
  const heading = isInter ? 'Inter-School Competitions' : 'Intra-School Competitions';

  useEffect(() => {
    document.title = `${heading} | INFRAX'27`;
    window.scrollTo(0, 0);
  }, [heading]);

  const items = useMemo(
    () => showcaseCompetitions.filter((item) => item.scope === scope),
    [scope, showcaseCompetitions]
  );

  return (
    <main className="relative min-h-[100dvh] overflow-x-clip bg-[#080A09] pt-24 pb-20 text-white sm:pt-28 sm:pb-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_65%_55%_at_50%_0%,rgba(174,221,0,0.065),transparent_72%)]"
      />

      <div className="ix-container relative z-10">
        {/* Clean Category Switcher: INTER-SCHOOL | INTRA-SCHOOL */}
        <nav
          aria-label="Competition categories"
          className="flex flex-wrap items-center justify-center gap-x-4 border-b border-white/[0.08] sm:gap-x-6"
        >
          <Link
            to="/competitions/inter-school"
            aria-current={isInter ? 'page' : undefined}
            className={`relative inline-flex min-h-[48px] items-center px-1.5 font-display text-xs font-bold tracking-[0.14em] uppercase transition-colors sm:text-sm ${
              isInter ? 'text-[#AEDD00]' : 'text-[#8C948A] hover:text-white'
            }`}
          >
            <span>Inter-School</span>
            {isInter && (
              <span
                aria-hidden="true"
                className="absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-[#AEDD00] shadow-[0_0_12px_rgba(174,221,0,0.65)]"
              />
            )}
          </Link>

          <span aria-hidden="true" className="select-none text-sm font-light text-white/20">
            |
          </span>

          <Link
            to="/competitions/intra-school"
            aria-current={!isInter ? 'page' : undefined}
            className={`relative inline-flex min-h-[48px] items-center px-1.5 font-display text-xs font-bold tracking-[0.14em] uppercase transition-colors sm:text-sm ${
              !isInter ? 'text-[#AEDD00]' : 'text-[#8C948A] hover:text-white'
            }`}
          >
            <span>Intra-School</span>
            {!isInter && (
              <span
                aria-hidden="true"
                className="absolute right-0 -bottom-px left-0 h-[2px] rounded-full bg-[#AEDD00] shadow-[0_0_12px_rgba(174,221,0,0.65)]"
              />
            )}
          </Link>
        </nav>

        {/* Minimal Section Heading */}
        <header className="pt-10 pb-8 text-center sm:pt-12 sm:pb-10">
          <h1 className="ix-page-title text-white uppercase">{heading}</h1>
        </header>

        {/* Balanced 2x2 Portrait Grid on Desktop, 1 Column on Mobile */}
        <section
          aria-label={`${heading} list`}
          className="ix-glass-perspective mx-auto grid w-full max-w-[780px] grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8"
        >
          {items.map((item, idx) => (
            <CompetitionSolidCard
              key={item.id}
              competition={item}
              accent={getCardAccentById(item.id, isInter ? idx : idx + 4)}
              onLearnMore={setSelectedModal}
            />
          ))}
        </section>

        {/* General Event Documents (shown on /competitions only when uploaded) */}
        {showGeneralDocuments && generalDocuments.length > 0 && (
          <section className="mx-auto mt-16 w-full max-w-[780px] border-t border-white/[0.08] pt-10">
            <h2 className="font-display text-lg font-bold tracking-tight text-white uppercase sm:text-xl">
              General Event Documents
            </h2>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {generalDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-white/[0.1] bg-[#101312] p-4 sm:p-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[#AEDD00]">
                      <FileText className="h-4 w-4 shrink-0" />
                      <span className="text-[11px] font-semibold tracking-[0.08em] uppercase">
                        PDF Document
                      </span>
                    </div>
                    <h3 className="mt-2 font-display text-base font-semibold text-white">
                      {doc.title}
                    </h3>
                    {doc.description && (
                      <p className="mt-1 text-xs text-[#939A91]">{doc.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void downloadStoredPdf(doc.id, doc.title)}
                    aria-label={`Download ${doc.title}`}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#161A18] text-white transition-colors hover:border-[#AEDD00] hover:bg-[#AEDD00] hover:text-[#080A09]"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <CompetitionDetailModal
        competition={selectedModal}
        onClose={() => setSelectedModal(null)}
      />
    </main>
  );
}
