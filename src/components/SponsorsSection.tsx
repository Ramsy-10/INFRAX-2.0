import { ArrowUpRight } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchPublicSponsors, SPONSORS_UPDATED_EVENT } from '../lib/sponsorApi';
import type { PublicSponsorsPayload, SponsorRecord } from '../types/infrax';
import { SponsorLogo } from './SponsorLogo';

const CATEGORY_ORDER: string[] = [
  'Education Partner',
  'Digital Partner',
  'Technology Partner',
  'Printing Partner',
  'Prize Partner',
  'Other Partners',
];

function getCategoryRank(category: string): number {
  const idx = CATEGORY_ORDER.findIndex(
    (item) => item.toLowerCase() === category.trim().toLowerCase()
  );
  return idx === -1 ? CATEGORY_ORDER.length : idx;
}

function formatHostname(url: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  }
}

export function SponsorsSection() {
  const [loaded, setLoaded] = useState(false);
  const [data, setData] = useState<PublicSponsorsPayload>({
    enabled: true,
    kicker: 'OUR PARTNERS',
    title: 'Powered by Partnership.',
    subtitle: 'Together, building the future of technology and innovation.',
    mainSponsor: null,
    partners: [],
  });

  const loadSponsors = useCallback(async () => {
    try {
      const res = await fetchPublicSponsors();
      setData({
        enabled: res.enabled !== false,
        kicker: res.kicker || 'OUR PARTNERS',
        title: res.title || 'Powered by Partnership.',
        subtitle: res.subtitle || 'Together, building the future of technology and innovation.',
        mainSponsor: res.mainSponsor ?? null,
        partners: Array.isArray(res.partners) ? res.partners : [],
      });
    } catch {
      // Retain current state on transient network errors
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadSponsors();
    window.addEventListener(SPONSORS_UPDATED_EVENT, loadSponsors);
    return () => window.removeEventListener(SPONSORS_UPDATED_EVENT, loadSponsors);
  }, [loadSponsors]);

  // Sort non-main published & active partners by canonical category order, then displayOrder
  const orderedPartners = useMemo(() => {
    return [...data.partners].sort((a, b) => {
      const rankDiff = getCategoryRank(a.category) - getCategoryRank(b.category);
      if (rankDiff !== 0) return rankDiff;
      return (a.displayOrder ?? 99) - (b.displayOrder ?? 99);
    });
  }, [data.partners]);

  if (!loaded) {
    return null;
  }

  if (!data.enabled) {
    return null;
  }

  const mainSponsor = data.mainSponsor;
  const hasPartners = orderedPartners.length > 0;

  if (!mainSponsor && !hasPartners) {
    return null;
  }

  // Compute balanced multi-column grid geometry for the thin lime-green divider grid
  const partnerCount = orderedPartners.length;
  const desktopCols = partnerCount === 1 ? 1 : partnerCount === 2 || partnerCount === 4 ? 2 : 3;
  const gridColsClass =
    desktopCols === 1
      ? 'grid-cols-1'
      : desktopCols === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const fillerCellsCount =
    desktopCols === 3 && partnerCount % 3 !== 0 ? 3 - (partnerCount % 3) : 0;

  return (
    <section
      id="sponsors"
      aria-label="Our Partners"
      className="ix-section relative border-t ix-divider bg-[#08090A]"
    >
      <div className="ix-container">
        {/* Section Editorial Header */}
        <div className="border-b ix-divider pb-8 sm:pb-10">
          <p className="ix-kicker">
            {data.kicker || 'OUR PARTNERS'}
          </p>
          <h2 className="ix-section-title mt-3">
            {data.title || 'Powered by Partnership.'}
          </h2>
          {data.subtitle && (
            <p className="ix-body mt-3 max-w-2xl text-[#85898C]">
              {data.subtitle}
            </p>
          )}
        </div>

        {/* 1. Prominent Main Sponsor Feature Showcase */}
        {mainSponsor && (
          <div className="mt-10 sm:mt-12 overflow-hidden rounded-2xl border border-[#AEDD00]/30 bg-[#151719] transition-colors duration-200 hover:border-[#AEDD00]/60">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#AEDD00]/15 px-6 py-4 sm:px-9">
              <span className="ix-kicker">
                Main Sponsor
              </span>
              <span className="ix-label">
                {mainSponsor.websiteUrl ? formatHostname(mainSponsor.websiteUrl) : mainSponsor.name}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="group relative flex min-h-[200px] sm:min-h-[240px] items-center justify-center bg-[radial-gradient(ellipse_65%_65%_at_50%_50%,rgba(174,221,0,0.06)_0%,transparent_72%)] px-8 py-12 sm:px-12 sm:py-16 lg:col-span-7">
                <SponsorLogo
                  sponsor={mainSponsor}
                  isMain
                  className="group-hover:scale-[1.02]"
                />
              </div>

              <div className="flex flex-col justify-between gap-6 border-t border-[#AEDD00]/15 px-6 py-8 sm:px-9 sm:py-10 lg:col-span-5 lg:border-t-0 lg:border-l">
                <div>
                  <h3 className="ix-subsection-title">
                    {mainSponsor.name}
                  </h3>
                  {mainSponsor.description ? (
                    <p className="ix-description mt-3">
                      {mainSponsor.description}
                    </p>
                  ) : (
                    <p className="ix-description mt-3">
                      Official Main Sponsor · InfraX 2027.
                    </p>
                  )}
                </div>

                {mainSponsor.websiteUrl && (
                  <div>
                    <a
                      href={mainSponsor.websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ix-btn-secondary bg-[#0E1012] border-[#AEDD00]/40"
                    >
                      <span>Visit Website</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#AEDD00]" />
                    </a>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 2. Other Partners — Subtle Lime-Green Divider-Line Logo Grid */}
        {hasPartners && (
          <div className={mainSponsor ? 'mt-14 sm:mt-16' : 'mt-12'}>
            <div className="mb-5 flex items-center justify-between">
              <span className="ix-label font-semibold uppercase tracking-[0.08em]">
                Event Partners
              </span>
              <span className="ix-label tabular-nums">
                {String(orderedPartners.length).padStart(2, '0')} Confirmed
              </span>
            </div>

            {partnerCount === 1 ? (
              <PartnerSingleShowcase sponsor={orderedPartners[0]} />
            ) : (
              <div className={`grid gap-px overflow-hidden rounded-2xl border border-[#AEDD00]/20 bg-[#AEDD00]/20 ${gridColsClass}`}>
                {orderedPartners.map((sponsor) => (
                  <PartnerGridCell key={sponsor.id} sponsor={sponsor} />
                ))}
                {Array.from({ length: fillerCellsCount }).map((_, idx) => (
                  <div
                    key={`filler-${idx}`}
                    aria-hidden="true"
                    className="hidden lg:block bg-[#0E1012]"
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function PartnerSingleShowcase({ sponsor }: { sponsor: SponsorRecord }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#AEDD00]/22 bg-[#151719] transition-colors duration-200 hover:border-[#AEDD00]/55">
      <div className="grid grid-cols-1 md:grid-cols-12">
        <div className="group flex min-h-[168px] items-center justify-center px-8 py-10 md:col-span-6">
          <SponsorLogo sponsor={sponsor} className="group-hover:scale-[1.03]" />
        </div>
        <div className="flex flex-col justify-between gap-5 border-t border-[#AEDD00]/15 px-6 py-8 sm:px-9 md:col-span-6 md:border-t-0 md:border-l">
          <div>
            <span className="ix-kicker">
              {sponsor.category}
            </span>
            <h3 className="ix-card-title mt-2">
              {sponsor.name}
            </h3>
            {sponsor.description && (
              <p className="ix-description mt-2">{sponsor.description}</p>
            )}
          </div>

          {sponsor.websiteUrl && (
            <div>
              <a
                href={sponsor.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[40px] items-center gap-2 font-sans text-xs font-semibold text-white/85 transition-colors hover:text-[#AEDD00]"
              >
                <span>{formatHostname(sponsor.websiteUrl)}</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-[#AEDD00]" />
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PartnerGridCell({ sponsor }: { sponsor: SponsorRecord }) {
  return (
    <div className="group flex flex-col justify-between bg-[#0E1012] p-6 sm:p-8 transition-colors duration-200 hover:bg-[#151719]">
      {/* Category Header */}
      <div className="flex items-center justify-between gap-3">
        <span className="ix-kicker">
          {sponsor.category}
        </span>
        {sponsor.websiteUrl && (
          <a
            href={sponsor.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Visit ${sponsor.name} website`}
            className="text-[#85898C] transition-colors hover:text-[#AEDD00]"
          >
            <ArrowUpRight className="h-4 w-4" />
          </a>
        )}
      </div>

      {/* Centered Logo in Original Colours */}
      <div className="flex min-h-[136px] items-center justify-center py-6">
        <SponsorLogo sponsor={sponsor} className="group-hover:scale-[1.03]" />
      </div>

      {/* Subtle Bottom Hairline & Name */}
      <div className="flex items-center justify-between gap-3 border-t ix-divider pt-4">
        <span className="font-display text-base font-semibold tracking-tight text-white">
          {sponsor.name}
        </span>
        {sponsor.websiteUrl ? (
          <a
            href={sponsor.websiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-sans text-xs text-[#85898C] transition-colors hover:text-[#AEDD00]"
          >
            {formatHostname(sponsor.websiteUrl)}
          </a>
        ) : (
          <span className="ix-label text-xs">
            Partner
          </span>
        )}
      </div>
    </div>
  );
}
