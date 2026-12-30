import { useEffect, useState } from 'react';
import { getCardAccentById } from '../components/common/ArchitecturalCardShell';
import { WorkshopDetailModal } from '../components/redesign/WorkshopDetailModal';
import { WorkshopSolidCard } from '../components/redesign/WorkshopSolidCard';
import type { WorkshopRecord } from '../config/competitionBrands';
import { useSiteData } from '../context/SiteDataContext';

export function WorkshopsPage() {
  const { showcaseWorkshops } = useSiteData();
  const [selectedWorkshop, setSelectedWorkshop] = useState<WorkshopRecord | null>(null);

  useEffect(() => {
    document.title = 'Workshops | InfraX 2027';
    window.scrollTo(0, 0);
  }, []);

  const workshops = showcaseWorkshops;

  return (
    <main className="relative min-h-[100dvh] overflow-x-clip bg-[#080A09] pt-24 pb-20 text-white sm:pt-28 sm:pb-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_65%_55%_at_50%_0%,rgba(174,221,0,0.065),transparent_72%)]"
      />

      <div className="ix-container relative z-10">
        <header className="mx-auto max-w-2xl border-b border-white/[0.08] pb-10 text-center sm:pb-12">
          <h1 className="ix-page-title text-white uppercase">Workshops</h1>
          <p className="mx-auto mt-3.5 max-w-xl font-sans text-sm leading-relaxed text-[#9DA59B] sm:text-base">
            Two practical sessions designed to sharpen visual storytelling and modern web craft.
          </p>
        </header>

        {/* Balanced 2-Column x 1-Row Grid matching Competition Page Card Proportions */}
        <section
          aria-label="InfraX 2027 Workshops"
          className="ix-glass-perspective mx-auto mt-10 grid w-full max-w-[780px] grid-cols-1 gap-6 md:grid-cols-2 lg:mt-12 lg:gap-8"
        >
          {workshops.map((workshop, idx) => (
            <WorkshopSolidCard
              key={workshop.id}
              workshop={workshop}
              accent={getCardAccentById(workshop.id, idx + 8)}
              onLearnMore={setSelectedWorkshop}
            />
          ))}
        </section>
      </div>

      <WorkshopDetailModal
        workshop={selectedWorkshop}
        onClose={() => setSelectedWorkshop(null)}
      />
    </main>
  );
}
