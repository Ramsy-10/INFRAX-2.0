import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Layers,
  MapPin,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_CONFIG } from '../../config/infraxConfig';
import { useSiteData } from '../../context/SiteDataContext';
import { downloadStoredPdf } from '../../lib/pdfStorage';
import {
  computeLiveVotingStatus,
  fetchPublicVotingState,
  type PublicVotingState,
} from '../../lib/votingApi';
import type { Competition } from '../../types/infrax';
import { HeroRobotCanvas } from '../hero/HeroRobotCanvas';
import { Trophy3DCanvas } from '../voting/Trophy3DCanvas';

interface TimeRemaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function parseTargetTimestamp(dateString: string | null): number | null {
  if (!dateString) return null;
  const parsed = Date.parse(dateString);
  return Number.isNaN(parsed) ? null : parsed;
}

function calculateRemaining(targetMs: number): TimeRemaining | null {
  const diff = targetMs - Date.now();
  if (diff <= 0) return null;
  return {
    days: Math.floor(diff / (1000 * 60 * 60 * 24)),
    hours: Math.floor((diff / (1000 * 60 * 60)) % 24),
    minutes: Math.floor((diff / (1000 * 60)) % 60),
    seconds: Math.floor((diff / 1000) % 60),
  };
}

export function CinematicScrollExperience() {
  const { siteContent, competitions, documents } = useSiteData();

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const [competitionFilter, setCompetitionFilter] = useState<'all' | 'inter' | 'intra'>('all');
  const [activeCompIndex, setActiveCompIndex] = useState(0);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [votingState, setVotingState] = useState<PublicVotingState | null>(null);
  const [votingClockMs, setVotingClockMs] = useState(() => Date.now());

  const targetMs = parseTargetTimestamp(siteContent.eventDate);
  const [remaining, setRemaining] = useState<TimeRemaining | null>(() =>
    targetMs ? calculateRemaining(targetMs) : null
  );

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(media.matches);
    const listener = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  useEffect(() => {
    if (!targetMs) {
      setRemaining(null);
      return;
    }
    const update = () => {
      setRemaining(calculateRemaining(targetMs));
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [targetMs]);

  useEffect(() => {
    let cancelled = false;
    fetchPublicVotingState()
      .then((data) => {
        if (!cancelled) {
          setVotingState(data);
        }
      })
      .catch(() => {
        // Keep graceful default badge if voting service is unreachable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!votingState?.opensAt && !votingState?.closesAt) return;
    const timer = window.setInterval(() => {
      setVotingClockMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [votingState?.opensAt, votingState?.closesAt]);

  const filteredCompetitions = competitions.filter((comp) => {
    if (competitionFilter === 'inter') {
      return comp.category.toLowerCase().includes('inter');
    }
    if (competitionFilter === 'intra') {
      return comp.category.toLowerCase().includes('intra');
    }
    return true;
  });

  const currentComp: Competition | undefined =
    filteredCompetitions[activeCompIndex % filteredCompetitions.length] || competitions[0];

  const handleDownloadGuidelines = async (comp: Competition) => {
    const docRec = documents.find(
      (d) => d.competitionId === comp.id || d.competitionId === comp.slug
    );
    if (docRec) {
      setDownloadingDocId(docRec.id);
      try {
        await downloadStoredPdf(docRec.id, docRec.fileName);
      } catch {
        if (comp.guidelinesPdfUrl) {
          window.open(comp.guidelinesPdfUrl, '_blank', 'noopener,noreferrer');
        }
      } finally {
        setDownloadingDocId(null);
      }
    } else if (comp.guidelinesPdfUrl) {
      window.open(comp.guidelinesPdfUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const isEventLive = Boolean(targetMs) && !remaining;

  const countdownUnits = remaining
    ? [
        { label: 'Days', value: String(remaining.days).padStart(2, '0') },
        { label: 'Hours', value: String(remaining.hours).padStart(2, '0') },
        { label: 'Minutes', value: String(remaining.minutes).padStart(2, '0') },
        { label: 'Seconds', value: String(remaining.seconds).padStart(2, '0'), isAccent: true },
      ]
    : [
        { label: 'Days', value: '00' },
        { label: 'Hours', value: '00' },
        { label: 'Minutes', value: '00' },
        { label: 'Seconds', value: '00', isAccent: true },
      ];

  const rawDateDisplay = (siteContent.eventDateDisplay || EVENT_CONFIG.eventDateDisplay || '').trim();
  const formattedEventDate =
    !rawDateDisplay || /^date to be announced$/i.test(rawDateDisplay)
      ? 'To Be Announced'
      : rawDateDisplay;

  const liveVotingStatus = votingState
    ? computeLiveVotingStatus(
        {
          votingStatus: votingState.votingStatus,
          opensAt: votingState.opensAt,
          closesAt: votingState.closesAt,
        },
        votingClockMs
      )
    : 'disabled';

  const formatVotingBadgeDate = (iso: string | null | undefined) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Colombo',
      }).format(d);
    } catch {
      return null;
    }
  };

  const votingStatusLabel =
    liveVotingStatus === 'open'
      ? votingState?.closesAt
        ? `VOTING LIVE · CLOSES ${formatVotingBadgeDate(votingState.closesAt) ?? ''}`
        : 'VOTING IS LIVE'
      : liveVotingStatus === 'upcoming'
        ? votingState?.opensAt
          ? `OPENS ${formatVotingBadgeDate(votingState.opensAt) ?? 'SOON'} SLST`
          : 'VOTING OPENS SOON'
        : liveVotingStatus === 'closed'
          ? 'VOTING CLOSED'
          : 'VOTING OPENS SOON';

  return (
    <div className="relative z-0 w-full bg-[#080A08] text-[#F4F5F0] selection:bg-[#AEDD00] selection:text-[#080A08]">
      {/* Section 01: HERO */}
      <section
        id="cinematic-s1"
        className="relative flex min-h-[calc(100vh-4rem)] flex-col justify-between overflow-x-clip bg-[#080A08] pt-24 pb-8 sm:pt-28 sm:pb-10 lg:pt-32 lg:pb-12"
      >
        {/* Subtle Architectural Grid with Smooth Radial Fade */}
        <div
          aria-hidden="true"
          className="bg-infra-grid pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_75%_65%_at_65%_45%,#000_25%,transparent_80%)]"
        />

        {/* Balanced Studio Key Illumination Behind the 3D Metallic Monolith */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_62%_44%_at_50%_68%,rgba(244,245,240,0.04)_0%,rgba(174,221,0,0.055)_38%,transparent_72%)] lg:bg-[radial-gradient(ellipse_48%_56%_at_74%_48%,rgba(244,245,240,0.045)_0%,rgba(174,221,0,0.075)_38%,transparent_74%)]"
        />

        <div className="ix-container relative z-10 my-auto">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Column: Refined Typographic Hierarchy & CTAs */}
            <div className="lg:col-span-6">
              {siteContent.announcement?.trim() && (
                <p className="mb-5 inline-flex items-center gap-2.5 rounded-lg border border-[#AEDD00]/28 bg-[#151715]/95 px-3.5 py-2 text-xs font-medium text-[#D1D4CC]">
                  <span aria-hidden="true" className="h-3 w-[2px] shrink-0 bg-[#AEDD00]" />
                  <span>{siteContent.announcement}</span>
                </p>
              )}

              <p className="flex items-center gap-3 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-[#D1D4CC]">
                <span aria-hidden="true" className="inline-block h-[1.5px] w-5 shrink-0 bg-[#AEDD00]" />
                <span>A School-Led Technology Initiative</span>
              </p>

              <h1 className="ix-hero-title mt-4 sm:mt-5 text-[#F4F5F0]">
                Infra<span className="text-[#AEDD00]">X</span> 2027
              </h1>

              <p className="mt-4 sm:mt-5 font-sans text-xl font-medium leading-snug tracking-[-0.01em] text-[#F4F5F0] sm:text-2xl text-balance">
                {EVENT_CONFIG.theme}.
              </p>

              <p className="ix-body mt-2.5 max-w-md text-[#92978F]">
                {EVENT_CONFIG.brandPhrase}.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3.5 border-t border-[#F4F5F0]/[0.08] pt-5 font-sans">
                <span className="text-sm font-semibold tracking-wide text-[#F4F5F0]">
                  {EVENT_CONFIG.targetGrades}
                </span>
                <span aria-hidden="true" className="text-[#F4F5F0]/20">
                  /
                </span>
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#AEDD00]/30 bg-[#AEDD00]/[0.08] px-3.5 py-1.5 text-sm font-bold tracking-wide text-[#AEDD00] shadow-[0_0_16px_rgba(174,221,0,0.1)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#AEDD00] shadow-[0_0_6px_#AEDD00]" />
                  <span>Event Date: {formattedEventDate}</span>
                </div>
              </div>

              <div className="relative z-20 mt-7 flex flex-col items-stretch gap-3 sm:mt-8 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
                <Link
                  to="/register"
                  className="ix-btn-primary min-h-[48px] justify-center px-7 py-3 text-[15px]"
                >
                  <span>Register Now</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/competitions"
                  className="ix-btn-secondary group min-h-[48px] justify-center bg-[#151715]/95 px-6 py-3 text-[15px]"
                >
                  <span>Explore Competitions</span>
                  <ArrowRight className="h-4 w-4 text-[#92978F] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#AEDD00]" />
                </Link>
              </div>
            </div>

            {/* Right Column: Interactive 3D Architectural Metallic Sculpture */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto h-[280px] w-full max-w-[460px] sm:h-[360px] lg:h-[520px] lg:max-w-none">
                {/* Subtle Architectural Corner Calibration Ticks (No Heavy Card Box) */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3 left-3 z-10 h-3 w-3 border-t border-l border-[#AEDD00]/45"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-3 right-3 z-10 h-3 w-3 border-t border-r border-[#F4F5F0]/15"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-3 left-3 z-10 h-3 w-3 border-b border-l border-[#F4F5F0]/15"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 bottom-3 z-10 h-3 w-3 border-r border-b border-[#F4F5F0]/15"
                />
                <HeroRobotCanvas prefersReducedMotion={prefersReducedMotion} />
              </div>
            </div>
          </div>
        </div>

        {/* Balanced Architectural Baseline (Bottom-Left Host Anchor & Track Count) */}
        <div className="ix-container relative z-10 mt-8 sm:mt-10">
          <div className="flex flex-col justify-between gap-3 border-t ix-divider pt-4 font-sans text-xs sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#D1D4CC]">
              <span aria-hidden="true" className="h-3 w-[2px] shrink-0 bg-[#AEDD00]" />
              <span className="text-[#92978F]">{EVENT_CONFIG.organizerShort}</span>
            </div>
            <div className="flex items-center gap-3 text-[#92978F]">
              <span>{EVENT_CONFIG.location}</span>
              <span aria-hidden="true" className="text-[#F4F5F0]/25">
                ·
              </span>
              <span className="font-medium text-[#AEDD00] tabular-nums">
                {competitions.length} Tracks
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 02: PEOPLES CHOICE VOTING PREVIEW */}
      <section
        id="cinematic-s2-voting"
        className="ix-section relative border-t ix-divider bg-[#0F110F]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(174,221,0,0.06),transparent_75%)]"
        />
        <div className="ix-container relative z-10">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <span className="ix-kicker text-[#AEDD00]">INFRAX 2027 PRESENTS</span>
              <h2 className="ix-section-title mt-3 text-[#F4F5F0]">
                THE PEOPLE&apos;S CHOICE AWARD
              </h2>
              <p className="mt-3 font-sans text-lg font-semibold text-[#AEDD00]">
                Your voice. Your favourite film. Your choice.
              </p>
              <p className="ix-body mt-4 text-[#92978F]">
                Discover the short films created by talented students from participating schools and support your favourite entry in the InfraX 2027 People&apos;s Choice Award.
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-2 rounded-lg border border-[#AEDD00]/40 bg-[#151715] px-4 py-2 font-sans text-xs font-bold uppercase tracking-[0.08em] text-[#AEDD00]">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      liveVotingStatus === 'closed'
                        ? 'bg-[#92978F]'
                        : 'bg-[#AEDD00] shadow-[0_0_8px_#AEDD00]'
                    }`}
                  />
                  <span>{votingStatusLabel}</span>
                </span>
                <Link
                  to="/vote"
                  className={
                    liveVotingStatus === 'open'
                      ? 'ix-btn-primary'
                      : 'ix-btn-secondary bg-[#151715]'
                  }
                >
                  <Film
                    className={`h-4 w-4 ${
                      liveVotingStatus === 'open' ? 'text-[#080A08]' : 'text-[#AEDD00]'
                    }`}
                  />
                  <span>{liveVotingStatus === 'open' ? 'Vote Now' : 'Browse Film Entries'}</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center">
              <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#F4F5F0]/12 bg-[#151715] p-2.5 shadow-[0_16px_40px_rgba(0,0,0,0.6)]">
                <div className="absolute top-4 left-4 z-10 flex items-center gap-1.5 rounded-md bg-[#080A08]/85 px-2.5 py-1 backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#AEDD00]" />
                  <span className="font-sans text-[10px] font-medium tracking-wide text-[#F4F5F0]">
                    Award Collection
                  </span>
                </div>
                <div className="aspect-[16/10] w-full overflow-hidden rounded-xl bg-[#080A08]">
                  <img
                    src="/src/assets/images/peoples_choice_multiple_trophies_1796997728635.jpg"
                    alt="Competition Awards Collection"
                    className="h-full w-full object-cover opacity-95 transition-transform duration-500 hover:scale-105"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 03: ABOUT INFRAX */}
      <section
        id="cinematic-s3-about"
        className="ix-section relative border-t ix-divider bg-[#080A08]"
      >
        <div className="ix-container relative z-10">
          <div className="max-w-2xl">
            <span className="ix-kicker">03 · About InfraX</span>
            <h2 className="ix-section-title mt-3">
              Deconstructing Computational Frontiers.
            </h2>
            <p className="ix-body mt-4">
              InfraX brings together creativity, critical thinking, design, and engineering in one
              unified showcase hosted by Bandaranayaka Maha Vidyalaya, Kegalle.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-3 lg:gap-6">
            <div className="ix-card-interactive">
              <span className="font-sans text-xs font-semibold text-[#AEDD00] tabular-nums">
                01
              </span>
              <h3 className="ix-card-title mt-3">Creative Craft</h3>
              <p className="ix-description mt-2">
                Graphic design, filmmaking, video editing, and visual presentation.
              </p>
            </div>

            <div className="ix-card-interactive">
              <span className="font-sans text-xs font-semibold text-[#AEDD00] tabular-nums">
                02
              </span>
              <h3 className="ix-card-title mt-3">Technical Systems</h3>
              <p className="ix-description mt-2">
                Responsive web design, logical problem solving, and computing fundamentals.
              </p>
            </div>

            <div className="ix-card-interactive">
              <span className="font-sans text-xs font-semibold text-[#AEDD00] tabular-nums">
                03
              </span>
              <h3 className="ix-card-title mt-3">Critical Discourse</h3>
              <p className="ix-description mt-2">
                Inter-school debate and ICT quiz rounds built on reasoning and clarity.
              </p>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t ix-divider pt-5 text-xs">
            <div className="flex items-center gap-2.5 text-[#F4F5F0]/90">
              <Award className="h-3.5 w-3.5 shrink-0 text-[#AEDD00]" />
              <span className="font-medium">{EVENT_CONFIG.targetGrades}</span>
            </div>
            <div className="ix-label flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{EVENT_CONFIG.venue}</span>
              <span aria-hidden="true" className="text-[#F4F5F0]/20">
                ·
              </span>
              <span>{EVENT_CONFIG.location}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 03: EVENT COUNTDOWN */}
      <section
        id="cinematic-s3"
        className="ix-section relative border-t ix-divider bg-[#0F110F]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(174,221,0,0.045),transparent_72%)]"
        />
        <div className="ix-container relative z-10">
          <div className="ix-panel mx-auto max-w-5xl bg-[#151715] p-6 sm:p-11 lg:p-14 shadow-[0_28px_80px_rgba(0,0,0,0.55)]">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b ix-divider pb-6">
              <div>
                <span className="ix-kicker">03 · Countdown</span>
                <h2 className="ix-section-title mt-2">
                  The Clock Is Running.
                </h2>
              </div>
              <span className="ix-kicker">
                {isEventLive
                  ? 'Event Is Live'
                  : targetMs
                    ? 'Countdown Active'
                    : 'To Be Announced'}
              </span>
            </div>

            {isEventLive ? (
              <div className="my-10 rounded-xl border border-[#AEDD00]/40 bg-[#080A08] p-8 text-center">
                <p className="font-display text-4xl font-bold tracking-tight text-[#AEDD00] sm:text-5xl">
                  InfraX Is Live.
                </p>
                <p className="ix-description mt-3">
                  Welcome to Bandaranayaka Maha Vidyalaya Main Hall, Kegalle.
                </p>
              </div>
            ) : (
              <div className="my-10 grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
                {countdownUnits.map((u) => (
                  <div
                    key={u.label}
                    className="flex flex-col justify-between rounded-xl border border-[#F4F5F0]/[0.08] bg-[#080A08] p-5 sm:p-6 shadow-[inset_0_1px_0_rgba(244,245,240,0.04)] transition-colors duration-200 hover:border-[#AEDD00]/45 hover:bg-[#1B1E1B]"
                  >
                    <span
                      className={`font-display text-4xl font-bold tracking-[-0.03em] tabular-nums sm:text-5xl lg:text-6xl ${
                        u.isAccent ? 'text-[#AEDD00]' : 'text-[#F4F5F0]'
                      }`}
                    >
                      {u.value}
                    </span>
                    <span className="ix-label mt-4 block border-t ix-divider pt-3">
                      {u.label}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3 border-t ix-divider pt-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 text-[#AEDD00]" />
                <span className="font-sans text-sm font-semibold text-[#F4F5F0] sm:text-base">
                  {formattedEventDate}
                </span>
                <span className="font-sans text-xs text-[#92978F]">
                  (UTC+05:30)
                </span>
              </div>
              <div className="flex items-center gap-2 font-sans text-xs text-[#92978F]">
                <MapPin className="h-3.5 w-3.5 text-[#AEDD00]" />
                <span>{EVENT_CONFIG.venue}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 04: COMPETITION OVERVIEW */}
      <section
        id="cinematic-s4"
        className="ix-section relative border-t ix-divider bg-[#080A08]"
      >
        <div className="ix-container relative z-10">
          <div className="flex flex-col justify-between gap-6 border-b ix-divider pb-6 md:flex-row md:items-end">
            <div>
              <span className="ix-kicker">04 · Competitions</span>
              <h2 className="ix-section-title mt-2">
                Seven Tracks. One Summit.
              </h2>
              <p className="ix-body mt-2 max-w-xl text-[#92978F]">
                Select a track to view eligibility, guidelines, and registration.
              </p>
            </div>

            <div className="ix-segmented relative z-20 flex-wrap self-start md:self-auto">
              <button
                type="button"
                data-active={competitionFilter === 'all'}
                onClick={() => {
                  setCompetitionFilter('all');
                  setActiveCompIndex(0);
                }}
                className={`ix-segmented-item cursor-pointer whitespace-nowrap ${
                  competitionFilter === 'all'
                    ? 'bg-[#AEDD00] !text-[#080A08] font-semibold'
                    : 'hover:text-[#F4F5F0]'
                }`}
              >
                All ({competitions.length})
              </button>
              <button
                type="button"
                data-active={competitionFilter === 'inter'}
                onClick={() => {
                  setCompetitionFilter('inter');
                  setActiveCompIndex(0);
                }}
                className={`ix-segmented-item cursor-pointer whitespace-nowrap ${
                  competitionFilter === 'inter'
                    ? 'bg-[#AEDD00] !text-[#080A08] font-semibold'
                    : 'hover:text-[#F4F5F0]'
                }`}
              >
                Inter-School
              </button>
              <button
                type="button"
                data-active={competitionFilter === 'intra'}
                onClick={() => {
                  setCompetitionFilter('intra');
                  setActiveCompIndex(0);
                }}
                className={`ix-segmented-item cursor-pointer whitespace-nowrap ${
                  competitionFilter === 'intra'
                    ? 'bg-[#AEDD00] !text-[#080A08] font-semibold'
                    : 'hover:text-[#F4F5F0]'
                }`}
              >
                Intra-School
              </button>
            </div>
          </div>

          {currentComp && (
            <div className="ix-panel relative z-10 mt-7 bg-[#151715] p-6 transition-colors duration-200 hover:border-[#F4F5F0]/20 sm:p-10">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
                <div className="lg:col-span-7">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-xs font-semibold uppercase tracking-[0.08em]">
                    <span className="text-[#AEDD00] tabular-nums">
                      {currentComp.index}
                    </span>
                    <span aria-hidden="true" className="text-[#F4F5F0]/25">
                      ·
                    </span>
                    <span className="text-[#F4F5F0]/85">{currentComp.category}</span>
                    <span aria-hidden="true" className="text-[#F4F5F0]/25">
                      ·
                    </span>
                    <span className="text-[#AEDD00]">{currentComp.participationType}</span>
                  </div>

                  <h3 className="ix-subsection-title mt-3.5">
                    {currentComp.title}
                  </h3>

                  <p className="ix-body mt-3.5">{currentComp.shortDescription}</p>

                  <div className="mt-7 flex flex-wrap gap-3 pt-2">
                    <Link
                      to={`/competitions/${currentComp.slug}`}
                      className="ix-btn-primary"
                    >
                      <span>View Details &amp; Register</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>

                    <button
                      type="button"
                      disabled={Boolean(downloadingDocId)}
                      onClick={() => void handleDownloadGuidelines(currentComp)}
                      className="ix-btn-secondary cursor-pointer bg-[#080A08]"
                    >
                      <Download className="h-4 w-4 text-[#AEDD00]" />
                      <span>{downloadingDocId ? 'Downloading...' : 'Download Guidelines'}</span>
                    </button>
                  </div>
                </div>

                <div className="border-t ix-divider pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
                  <h4 className="ix-kicker">Specifications</h4>
                  <dl className="mt-4 space-y-3 text-xs">
                    <div className="flex justify-between border-b ix-divider pb-2.5">
                      <dt className="text-[#92978F]">Participation</dt>
                      <dd className="font-semibold text-[#F4F5F0]">{currentComp.participationType}</dd>
                    </div>
                    {currentComp.teamSize && (
                      <div className="flex justify-between border-b ix-divider pb-2.5">
                        <dt className="text-[#92978F]">Team Size</dt>
                        <dd className="font-semibold text-[#F4F5F0]">{currentComp.teamSize}</dd>
                      </div>
                    )}
                    {currentComp.eligibleGrades && (
                      <div className="flex justify-between border-b ix-divider pb-2.5">
                        <dt className="text-[#92978F]">Eligible Grades</dt>
                        <dd className="font-semibold text-[#F4F5F0]">{currentComp.eligibleGrades}</dd>
                      </div>
                    )}
                    <div className="flex justify-between border-b ix-divider pb-2.5">
                      <dt className="text-[#92978F]">Status</dt>
                      <dd className="font-semibold text-[#AEDD00]">
                        {currentComp.registrationOpen ? 'Registration Open' : 'Coming Soon'}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-7 flex items-center justify-between">
                    <span className="font-sans text-xs font-medium text-[#92978F] tabular-nums">
                      {activeCompIndex + 1} / {filteredCompetitions.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveCompIndex((prev) =>
                            prev === 0 ? filteredCompetitions.length - 1 : prev - 1
                          )
                        }
                        aria-label="Previous track"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#F4F5F0]/14 bg-[#080A08] text-[#F4F5F0] transition-colors hover:border-[#AEDD00]/70 hover:bg-[#1B1E1B] hover:text-[#AEDD00] cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveCompIndex((prev) =>
                            prev === filteredCompetitions.length - 1 ? 0 : prev + 1
                          )
                        }
                        aria-label="Next track"
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#F4F5F0]/14 bg-[#080A08] text-[#F4F5F0] transition-colors hover:border-[#AEDD00]/70 hover:bg-[#1B1E1B] hover:text-[#AEDD00] cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Quick Track Strip */}
          <div className="mt-5 flex flex-wrap gap-2">
            {filteredCompetitions.map((comp, idx) => (
              <button
                key={comp.id}
                type="button"
                onClick={() => setActiveCompIndex(idx)}
                className={`min-h-[38px] rounded-lg px-3.5 py-2 font-sans text-xs whitespace-nowrap transition-colors cursor-pointer ${
                  activeCompIndex === idx
                    ? 'border border-[#AEDD00]/70 bg-[#1B1E1B] text-[#AEDD00] font-semibold'
                    : 'border border-[#F4F5F0]/[0.08] bg-[#151715] text-[#92978F] font-medium hover:border-[#F4F5F0]/25 hover:bg-[#1B1E1B] hover:text-[#F4F5F0]'
                }`}
              >
                <span className="tabular-nums">{comp.index}</span> · {comp.title}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Section 05: PARTICIPATION */}
      <section
        id="cinematic-s5"
        className="ix-section relative border-t ix-divider bg-[#0F110F]"
      >
        <div className="ix-container relative z-10">
          <div className="mx-auto max-w-3xl text-center">
            <span className="ix-kicker">05 · Participation</span>
            <h2 className="ix-section-title mt-3">
              One Event. Countless Possibilities.
            </h2>
            <p className="ix-body mt-4">
              Connecting invited schools, students, teachers, and judges across Sri Lanka.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="ix-card-interactive p-8 sm:p-10">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-[#AEDD00]" />
                <span className="ix-kicker">National League</span>
              </div>
              <h3 className="ix-subsection-title mt-4">
                Inter-School Competitions
              </h3>
              <p className="ix-description mt-2.5">
                Invited schools compete in Short Film, ICT Quiz, Debate, and Graphic Design.
              </p>
              <ul className="mt-6 divide-y ix-divider border-t ix-divider font-sans text-sm text-[#D1D4CC]">
                <li className="py-3">One team per school for Quiz &amp; Debate</li>
                <li className="py-3">Independent People&apos;s Choice Award on Short Film</li>
                <li className="pt-3">Official certificates for all participants</li>
              </ul>
            </div>

            <div className="ix-card-interactive p-8 sm:p-10">
              <div className="flex items-center gap-2.5">
                <Layers className="h-5 w-5 text-[#AEDD00]" />
                <span className="ix-kicker">Collegiate Division</span>
              </div>
              <h3 className="ix-subsection-title mt-4">
                Intra-School Competitions
              </h3>
              <p className="ix-description mt-2.5">
                Open exclusively to Bandaranayaka Maha Vidyalaya students in Grades 8–13.
              </p>
              <ul className="mt-6 divide-y ix-divider border-t ix-divider font-sans text-sm text-[#D1D4CC]">
                <li className="py-3">
                  Dedicated tracks: Presentation Design, Web Design, Video Editing
                </li>
                <li className="py-3">Individual participation for Grades 8–13</li>
                <li className="pt-3">1st, 2nd, and 3rd place honors + certificates</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-6 border-t ix-divider pt-8 text-center sm:grid-cols-4">
            <div>
              <span className="block font-display text-3xl font-semibold tracking-tight text-[#AEDD00] tabular-nums sm:text-4xl">
                07
              </span>
              <span className="ix-label mt-1.5 block">
                Competition Tracks
              </span>
            </div>
            <div>
              <span className="block font-display text-3xl font-semibold tracking-tight text-[#F4F5F0] sm:text-4xl">
                Invited
              </span>
              <span className="ix-label mt-1.5 block">
                Participating Schools
              </span>
            </div>
            <div>
              <span className="block font-display text-3xl font-semibold tracking-tight text-[#AEDD00] tabular-nums sm:text-4xl">
                100%
              </span>
              <span className="ix-label mt-1.5 block">
                Student Organized
              </span>
            </div>
            <div>
              <span className="block font-display text-3xl font-semibold tracking-tight text-[#F4F5F0] tabular-nums sm:text-4xl">
                2027
              </span>
              <span className="ix-label mt-1.5 block">
                Official Edition
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 06: REGISTRATION CTA */}
      <section
        id="cinematic-s6"
        className="ix-section relative border-t ix-divider bg-[#080A08] bg-infra-atmosphere"
      >
        <div className="ix-container relative z-10">
          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-2xl">
              <p className="ix-kicker">06 · Registration</p>
              <h2 className="ix-page-title mt-4">
                Your Future Starts Here.
              </h2>
              <p className="ix-body mt-4 max-w-xl">
                Choose a competition, review the official guidelines, and submit your school or
                individual registration.
              </p>
            </div>

            <div className="relative z-20 flex flex-wrap items-center gap-3.5">
              <Link
                to="/competitions"
                className="ix-btn-primary min-h-[48px] px-7 py-3.5"
              >
                <span>Select Competition &amp; Register</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/timeline"
                className="ix-btn-ghost min-h-[48px] px-4 text-[#F4F5F0]/80 hover:text-[#AEDD00]"
              >
                <span>View Event Guide</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
