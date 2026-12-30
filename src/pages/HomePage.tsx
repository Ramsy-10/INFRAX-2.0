import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CompetitionDetailModal } from '../components/redesign/CompetitionDetailModal';
import { ContactSection } from '../components/redesign/ContactSection';
import { HomeShowcaseCarousel } from '../components/redesign/HomeShowcaseCarousel';
import { HomeWorkshopCarousel } from '../components/redesign/HomeWorkshopCarousel';
import { WorkshopDetailModal } from '../components/redesign/WorkshopDetailModal';
import { HeroVideoBackground } from '../components/hero/HeroVideoBackground';
import type {
  BrandedCompetitionRecord,
  WorkshopRecord,
} from '../config/competitionBrands';
import { useSiteData } from '../context/SiteDataContext';

export function HomePage() {
  const { showcaseCompetitions, showcaseWorkshops } = useSiteData();
  const [selectedCompetition, setSelectedCompetition] =
    useState<BrandedCompetitionRecord | null>(null);
  const [selectedWorkshop, setSelectedWorkshop] = useState<WorkshopRecord | null>(null);
  const [heroPointer, setHeroPointer] = useState({ x: 50, y: 45, active: false });
  const heroRafRef = useRef<number | null>(null);
  const location = useLocation();

  useEffect(() => {
    document.title = "INFRAX'27 — Rethinking What's Possible. | Bandaranayaka Maha Vidyalaya";
    if (location.hash === '#contact') {
      window.setTimeout(() => {
        document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } else {
      window.scrollTo(0, 0);
    }
  }, [location.hash]);

  useEffect(() => {
    return () => {
      if (heroRafRef.current !== null) {
        window.cancelAnimationFrame(heroRafRef.current);
      }
    };
  }, []);

  const interSchoolCount = useMemo(
    () => showcaseCompetitions.filter((c) => c.scope === 'Inter-School').length,
    [showcaseCompetitions]
  );

  const intraSchoolCount = useMemo(
    () => showcaseCompetitions.filter((c) => c.scope === 'Intra-School').length,
    [showcaseCompetitions]
  );

  const handleHeroPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = Number((((event.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const y = Number((((event.clientY - rect.top) / rect.height) * 100).toFixed(1));
    if (heroRafRef.current !== null) {
      window.cancelAnimationFrame(heroRafRef.current);
    }
    heroRafRef.current = window.requestAnimationFrame(() => {
      setHeroPointer({ x, y, active: true });
    });
  };

  const handleHeroPointerLeave = () => {
    if (heroRafRef.current !== null) {
      window.cancelAnimationFrame(heroRafRef.current);
      heroRafRef.current = null;
    }
    setHeroPointer((prev) => ({ ...prev, active: false }));
  };

  return (
    <main className="relative bg-[#080A09] text-white">
      {/* =================================================================
          1. HERO — Cinematic Hero Video Background + Localized Text Contrast
         ================================================================= */}
      <section
        onPointerMove={handleHeroPointerMove}
        onPointerLeave={handleHeroPointerLeave}
        className="relative flex min-h-[100dvh] items-center overflow-hidden pt-24 pb-20 sm:pt-28"
      >
        <HeroVideoBackground pointer={heroPointer} />

        <div className="ix-container relative z-10">
          <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
            {/* Localized soft radial blur strictly behind the central text — keeps outer video crisp */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-8 -inset-y-8 -z-10 rounded-[56px] bg-[#080A09]/28 backdrop-blur-[6px] [mask-image:radial-gradient(ellipse_at_center,black_38%,transparent_76%)] sm:-inset-x-14 sm:-inset-y-10"
            />

            <h1 className="font-display text-[clamp(2.4rem,8.4vw,6rem)] font-extrabold leading-[0.98] tracking-[-0.03em] text-white uppercase text-balance [text-shadow:0_8px_32px_rgba(0,0,0,0.68),0_2px_10px_rgba(0,0,0,0.55)]">
              INFRAX&apos;27
            </h1>

            <span
              aria-hidden="true"
              className="mt-4 h-[2px] w-14 rounded-full bg-[#AEDD00] shadow-[0_0_16px_rgba(174,221,0,0.55)] sm:mt-5 sm:w-16"
            />

            <p className="mt-4 font-display text-sm font-bold tracking-[0.22em] text-[#AEDD00] uppercase [text-shadow:0_2px_14px_rgba(0,0,0,0.75)] sm:text-base sm:tracking-[0.26em]">
              Rethinking What&apos;s Possible.
            </p>

            <p className="mt-5 max-w-2xl font-sans text-xs font-medium tracking-[0.12em] text-[#F1F4EE] uppercase [text-shadow:0_2px_12px_rgba(0,0,0,0.72)] sm:mt-6 sm:text-sm sm:leading-relaxed sm:tracking-[0.14em]">
              A school-led celebration of technology, creativity and innovation.
            </p>

            <p className="mt-3 font-sans text-[11px] font-medium tracking-[0.14em] text-[#BAC2B6] uppercase [text-shadow:0_2px_10px_rgba(0,0,0,0.75)] sm:text-xs sm:tracking-[0.16em]">
              By the ICT Club of Bandaranayaka Maha Vidyalaya.
            </p>

            <div className="mt-9 flex w-full flex-col items-stretch justify-center gap-3 sm:mt-10 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
              <Link
                to="/register"
                className="ix-btn-primary min-h-[48px] rounded-full px-7 py-3 text-xs tracking-[0.12em] uppercase sm:min-h-[50px] sm:px-8"
              >
                <span>Register Now</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/competitions"
                className="ix-btn-secondary min-h-[48px] rounded-full border-white/30 bg-[#080A09]/55 px-7 py-3 text-xs tracking-[0.12em] uppercase backdrop-blur-[2px] sm:min-h-[50px] sm:px-8"
              >
                <span>Explore Competitions</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          2. EVENT INTRO & HIGHLIGHTS (Unboxed Hairline Grid)
         ================================================================= */}
      <section className="relative border-t border-white/[0.08] py-16 sm:py-22">
        <div className="ix-container">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-end lg:gap-12">
            <div className="lg:col-span-6">
              <p className="ix-kicker">Event Overview</p>
              <h2 className="ix-section-title mt-3 text-white">
                Built for young creators, builders, and thinkers.
              </h2>
            </div>
            <div className="lg:col-span-6">
              <p className="font-sans text-sm leading-relaxed text-[#939A91] sm:text-base">
                INFRAX&apos;27 brings together students from Bandaranayaka Maha Vidyalaya and invited
                schools across independent creative, technical, filmmaking, and analytical
                competitions—complemented by focused learning workshops.
              </p>
            </div>
          </div>

          <dl className="mt-12 grid grid-cols-2 border-y border-white/[0.08] sm:mt-14 sm:grid-cols-4 sm:divide-x sm:divide-white/[0.08]">
            <div className="border-r border-b border-white/[0.08] py-5 pr-4 sm:border-r-0 sm:border-b-0 sm:px-6 sm:py-6 sm:first:pl-0">
              <dt className="text-[11px] font-semibold tracking-[0.12em] text-[#939A91] uppercase">
                Inter-School
              </dt>
              <dd className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                {String(interSchoolCount).padStart(2, '0')}
              </dd>
              <p className="mt-1 text-xs text-[#939A91]">Branded tracks</p>
            </div>
            <div className="border-b border-white/[0.08] py-5 pl-4 sm:border-b-0 sm:px-6 sm:py-6">
              <dt className="text-[11px] font-semibold tracking-[0.12em] text-[#939A91] uppercase">
                Intra-School
              </dt>
              <dd className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                {String(intraSchoolCount).padStart(2, '0')}
              </dd>
              <p className="mt-1 text-xs text-[#939A91]">Host school tracks</p>
            </div>
            <div className="border-r border-white/[0.08] py-5 pr-4 sm:border-r-0 sm:px-6 sm:py-6">
              <dt className="text-[11px] font-semibold tracking-[0.12em] text-[#939A91] uppercase">
                Workshops
              </dt>
              <dd className="mt-2 font-display text-3xl font-bold text-white tabular-nums">
                {String(showcaseWorkshops.length).padStart(2, '0')}
              </dd>
              <p className="mt-1 text-xs text-[#939A91]">Skill sessions</p>
            </div>
            <div className="py-5 pl-4 sm:px-6 sm:py-6 sm:last:pr-0">
              <dt className="text-[11px] font-semibold tracking-[0.12em] text-[#939A91] uppercase">
                Eligibility
              </dt>
              <dd className="mt-2 font-display text-3xl font-bold text-[#AEDD00] tabular-nums">
                8–13
              </dd>
              <p className="mt-1 text-xs text-[#939A91]">School grades</p>
            </div>
          </dl>
        </div>
      </section>

      {/* =================================================================
          3. COMPETITIONS — 3D Interactive Perspective Carousel
         ================================================================= */}
      <HomeShowcaseCarousel
        items={showcaseCompetitions}
        onLearnMore={setSelectedCompetition}
      />

      {/* =================================================================
          4. WORKSHOPS — Dedicated Interactive 3D Showcase Carousel
         ================================================================= */}
      <HomeWorkshopCarousel
        workshops={showcaseWorkshops}
        onLearnMore={setSelectedWorkshop}
      />

      {/* =================================================================
          5. REGISTRATION CTA
         ================================================================= */}
      <section className="relative border-t border-white/[0.08] py-16 sm:py-22">
        <div className="ix-container">
          <div className="ix-register-visual-gradient relative overflow-hidden rounded-3xl border border-white/[0.12] px-5 py-10 sm:px-12 sm:py-16 lg:flex lg:items-center lg:justify-between lg:gap-10">
            <div
              aria-hidden="true"
              className="ix-card-grid-overlay pointer-events-none absolute inset-0 opacity-35"
            />
            <div className="relative z-10 max-w-2xl">
              <p className="text-[11px] font-semibold tracking-[0.16em] text-[#E6FF80] uppercase">
                Unified Registration Portal
              </p>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white uppercase sm:text-4xl lg:text-5xl">
                Ready to compete at INFRAX&apos;27?
              </h2>
              <p className="mt-3.5 max-w-xl font-sans text-sm leading-relaxed text-white/85 sm:text-base">
                Submit your individual or team entry through the official portal and receive your
                verified InfraX Registration ID.
              </p>
            </div>
            <div className="relative z-10 mt-7 shrink-0 lg:mt-0">
              <Link
                to="/register"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#080A09] px-7 py-3 font-sans text-xs font-semibold tracking-[0.12em] text-white uppercase transition-colors hover:bg-white hover:text-[#080A09] sm:min-h-[50px] sm:w-auto"
              >
                <span>Register Now</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          6. CONTACT SECTION (#contact) — 4 Compact Cards
         ================================================================= */}
      <ContactSection />

      {/* Competition & Workshop Details Modals */}
      <CompetitionDetailModal
        competition={selectedCompetition}
        onClose={() => setSelectedCompetition(null)}
      />
      <WorkshopDetailModal
        workshop={selectedWorkshop}
        onClose={() => setSelectedWorkshop(null)}
      />
    </main>
  );
}
