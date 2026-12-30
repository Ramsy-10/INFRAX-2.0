import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Lock,
  Vote,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { GuidelinesButton } from '../components/GuidelinesButton';
import { getCompetitionVisual } from '../config/competitionVisuals';
import { useSiteData } from '../context/SiteDataContext';
import {
  computeLiveVotingStatus,
  fetchPublicVotingState,
  type PublicVotingState,
} from '../lib/votingApi';
import type { CompetitionStatus, RegistrationProvider } from '../types/infrax';

function getEffectiveRegistrationStatus(
  status: CompetitionStatus | undefined,
  registrationProvider: RegistrationProvider | undefined,
  registrationFormUrl: string | null
): CompetitionStatus {
  if (status === 'Closed') return 'Closed';
  if (
    status === 'Open' &&
    (registrationProvider === 'InfraX Portal' || Boolean(registrationFormUrl?.trim()))
  ) {
    return 'Open';
  }
  return 'Coming Soon';
}

export function CompetitionDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { competitions } = useSiteData();

  const currentIndex = competitions.findIndex((c) => c.slug === slug);
  const competition = currentIndex >= 0 ? competitions[currentIndex] : null;

  const [votingState, setVotingState] = useState<PublicVotingState | null>(null);
  const [votingLoaded, setVotingLoaded] = useState(false);
  const [votingClockMs, setVotingClockMs] = useState(() => Date.now());
  const [imgFailed, setImgFailed] = useState(false);

  const isShortFilm = competition?.slug === 'short-film';

  useEffect(() => {
    window.scrollTo(0, 0);
    setImgFailed(false);
    if (competition) {
      document.title = `${competition.title} | InfraX Competitions`;
    } else {
      document.title = 'Competition Not Found | InfraX';
    }
  }, [competition]);

  useEffect(() => {
    if (!isShortFilm) return;
    let cancelled = false;
    fetchPublicVotingState()
      .then((data) => {
        if (!cancelled) {
          setVotingState(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVotingState(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setVotingLoaded(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isShortFilm]);

  useEffect(() => {
    if (!votingState?.opensAt && !votingState?.closesAt) return;
    const timer = window.setInterval(() => {
      setVotingClockMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [votingState?.opensAt, votingState?.closesAt]);

  if (!competition) {
    return (
      <main className="flex min-h-[75vh] items-center justify-center bg-[#080A08] bg-infra-atmosphere px-4 pt-24">
        <div className="ix-panel max-w-md bg-[#151715] p-8 text-center">
          <p className="ix-kicker">
            Not Found
          </p>
          <h1 className="ix-card-title mt-3 text-2xl">
            Competition Not Found
          </h1>
          <p className="ix-description mt-3 text-sm">
            This competition could not be found. Return to the directory to browse all tracks.
          </p>
          <Link
            to="/competitions"
            className="ix-btn-primary mt-6 px-6 py-3"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Competitions</span>
          </Link>
        </div>
      </main>
    );
  }

  const prevComp = currentIndex > 0 ? competitions[currentIndex - 1] : null;
  const nextComp =
    currentIndex < competitions.length - 1 ? competitions[currentIndex + 1] : null;

  const effectiveStatus = getEffectiveRegistrationStatus(
    competition.status,
    competition.registrationProvider,
    competition.registrationFormUrl
  );
  const visualSrc = getCompetitionVisual(competition.slug);

  const infoItems: { label: string; value: string }[] = [
    ...(competition.eligibilityNote
      ? [{ label: 'Eligible Participants', value: competition.eligibilityNote }]
      : []),
    ...(competition.eligibleGrades
      ? [{ label: 'Eligible Grades', value: competition.eligibleGrades }]
      : []),
    {
      label: 'Participation Format',
      value:
        competition.participationType === 'Team' ? 'Team Competition' : 'Individual Entry',
    },
    ...(competition.teamSize ? [{ label: 'Team Size', value: competition.teamSize }] : []),
    ...(competition.schoolLimit
      ? [{ label: 'Maximum Teams Per School', value: competition.schoolLimit }]
      : []),
    ...(competition.theme ? [{ label: 'Competition Theme', value: competition.theme }] : []),
    ...(competition.maxDuration
      ? [
          {
            label: competition.slug === 'short-film' ? 'Maximum Video Duration' : 'Duration',
            value: competition.maxDuration,
          },
        ]
      : []),
    ...(competition.competitionDates
      ? [{ label: 'Competition Dates', value: competition.competitionDates }]
      : []),
    ...(competition.submissionDeadline
      ? [{ label: 'Submission Deadline', value: competition.submissionDeadline }]
      : []),
    ...(competition.submissionMethod
      ? [{ label: 'Submission Method', value: competition.submissionMethod }]
      : []),
    {
      label: 'Registration Status',
      value:
        effectiveStatus === 'Closed'
          ? 'Closed'
          : effectiveStatus === 'Open'
            ? 'Open'
            : 'Coming Soon',
    },
  ];

  const statusText =
    effectiveStatus === 'Open'
      ? 'Registration Open'
      : effectiveStatus === 'Closed'
        ? 'Registration Closed'
        : 'Coming Soon';

  const statusColorClass =
    effectiveStatus === 'Open'
      ? 'text-[#AEDD00]'
      : effectiveStatus === 'Closed'
        ? 'text-red-400'
        : 'text-amber-300';

  const eligibilityQuickSummary =
    competition.eligibilityNote ??
    (competition.category === 'Intra-School'
      ? `Bandaranayaka Maha Vidyalaya · ${competition.eligibleGrades || 'Grades 8–13'}`
      : competition.eligibleGrades
        ? `Invited Schools · ${competition.eligibleGrades}`
        : 'Invited Schools');

  return (
    <main className="min-h-screen bg-[#080A08] bg-infra-atmosphere pt-24 pb-20 text-[#F4F5F0] sm:pt-28 sm:pb-24">
      <div className="ix-container">
        {/* Back Navigation */}
        <Link
          to="/competitions"
          className="inline-flex min-h-[40px] items-center gap-2 font-sans text-[13px] font-medium text-[#92978F] transition-colors hover:text-[#AEDD00]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>All Competitions</span>
        </Link>

        {/* HERO SECTION — IDENTITY, VISUAL & PRIMARY ACTIONS */}
        <header className="mt-6 border-b ix-divider pb-12">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch lg:gap-12">
            {/* Left Column: Title, Participation Summary & Priority CTAs */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-sans text-xs font-semibold uppercase tracking-[0.06em]">
                  <span className="font-display font-semibold text-[#AEDD00] tabular-nums">
                    {competition.index}
                  </span>
                  <span aria-hidden="true" className="text-[#F4F5F0]/25">
                    /
                  </span>
                  <span className="text-[#F4F5F0]/90">{competition.category}</span>
                  <span aria-hidden="true" className="text-[#F4F5F0]/25">
                    ·
                  </span>
                  <span className="text-[#92978F]">{competition.participationType}</span>
                  <span aria-hidden="true" className="text-[#F4F5F0]/25">
                    ·
                  </span>
                  <span className={statusColorClass}>{statusText}</span>
                </div>

                <h1 className="ix-page-title mt-4">
                  {competition.title}
                </h1>

                <p className="ix-body mt-4 max-w-xl">
                  {competition.shortDescription}
                </p>

                {/* Scannable Participation Summary */}
                <dl className="mt-7 grid grid-cols-1 gap-4 border-y ix-divider py-4 sm:grid-cols-3 sm:gap-6">
                  <div>
                    <dt className="ix-kicker text-[#92978F]">
                      Eligibility
                    </dt>
                    <dd className="mt-1 font-sans text-sm font-medium text-[#F4F5F0]">
                      {eligibilityQuickSummary}
                    </dd>
                  </div>
                  <div>
                    <dt className="ix-kicker text-[#92978F]">
                      Format
                    </dt>
                    <dd className="mt-1 font-sans text-sm font-medium text-[#F4F5F0]">
                      {competition.participationType}
                      {competition.teamSize ? ` (${competition.teamSize})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="ix-kicker text-[#92978F]">
                      Status
                    </dt>
                    <dd className={`mt-1 font-sans text-sm font-semibold ${statusColorClass}`}>
                      {statusText}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Highest Priority Actions: Register Now + Download Guidelines */}
              <div className="mt-8">
                <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:gap-4">
                  {effectiveStatus === 'Open' ? (
                    competition.registrationProvider !== 'InfraX Portal' &&
                    competition.registrationFormUrl ? (
                      <a
                        href={competition.registrationFormUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ix-btn-primary group min-h-[50px] w-full px-7 py-3 text-sm sm:w-auto"
                      >
                        <span>Register Now</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                      </a>
                    ) : (
                      <Link
                        to={`/register?competition=${encodeURIComponent(competition.id)}`}
                        className="ix-btn-primary group min-h-[50px] w-full px-7 py-3 text-sm sm:w-auto"
                      >
                        <span>Register Now</span>
                        <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                      </Link>
                    )
                  ) : effectiveStatus === 'Closed' ? (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="ix-btn-secondary min-h-[50px] w-full px-6 py-3 text-xs text-[#F4F5F0]/40 sm:w-auto"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span>Registration Closed</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="ix-btn-secondary min-h-[50px] w-full px-6 py-3 text-xs text-[#D1D4CC] sm:w-auto"
                    >
                      <Clock className="h-3.5 w-3.5 text-amber-300/80" />
                      <span>Registration Coming Soon</span>
                    </button>
                  )}

                  <GuidelinesButton
                    competitionTitle={competition.title}
                    pdfUrl={competition.guidelinesPdfUrl}
                    docId={competition.guidelinesDocId}
                  />
                </div>

                {effectiveStatus === 'Coming Soon' && (
                  <p className="mt-3 text-xs text-[#92978F]">
                    Registration will open once the official entry form is published.
                  </p>
                )}
              </div>
            </div>

            {/* Right Column: Cinematic Competition Visual */}
            <div className="lg:col-span-5">
              <div className="relative h-full min-h-[250px] overflow-hidden rounded-2xl border border-[#F4F5F0]/[0.1] bg-[#0F110F] sm:min-h-[320px]">
                {visualSrc && !imgFailed ? (
                  <img
                    src={visualSrc}
                    alt={`${competition.title} competition visual`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-[#0F110F]">
                    <span className="font-sans text-xs font-medium uppercase tracking-[0.06em] text-[#F4F5F0]/35">
                      {competition.index} · {competition.title}
                    </span>
                  </div>
                )}

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080A08]/85 via-transparent to-black/25"
                />

                <div className="absolute inset-x-4 bottom-3.5 flex items-center justify-between font-sans text-[11px] font-semibold uppercase tracking-[0.08em]">
                  <span className="text-[#AEDD00] tabular-nums">
                    Track {competition.index}
                  </span>
                  <span className="text-[#F4F5F0]/75">{competition.category}</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Short Film Public Voting Callout (preserved for Short Film track) */}
        {isShortFilm && (() => {
          const liveStatus = votingState
            ? computeLiveVotingStatus(
                {
                  votingStatus: votingState.votingStatus,
                  opensAt: votingState.opensAt,
                  closesAt: votingState.closesAt,
                },
                votingClockMs
              )
            : 'disabled';
          return (
            <section
              aria-label="Short Film Public Voting"
              className="ix-card mt-8 flex flex-col gap-5 border-[#AEDD00]/40 p-6 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="ix-kicker">
                  Short Film Public Voting · People&apos;s Choice
                </p>
                {!votingLoaded ? (
                  <p className="ix-description mt-1.5 text-sm">
                    Checking public voting status...
                  </p>
                ) : liveStatus === 'open' ? (
                  <p className="ix-description mt-1.5 text-sm">
                    Open to invited schools for the standalone People&apos;s Choice Award
                    {votingState?.closesAt
                      ? ` · Closes ${new Intl.DateTimeFormat('en-US', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'Asia/Colombo',
                        }).format(new Date(votingState.closesAt))} (SLST)`
                      : ''}
                    .
                  </p>
                ) : liveStatus === 'upcoming' ? (
                  <p className="ix-description mt-1.5 text-sm">
                    Voting Opens Soon
                    {votingState?.opensAt
                      ? ` · ${new Intl.DateTimeFormat('en-US', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'Asia/Colombo',
                        }).format(new Date(votingState.opensAt))} (SLST)`
                      : ''}
                    .
                  </p>
                ) : liveStatus === 'closed' ? (
                  <p className="ix-description mt-1.5 text-sm">
                    Public voting for the Short Film competition has ended.
                  </p>
                ) : (
                  <p className="ix-description mt-1.5 text-sm">
                    Public voting is not open yet. Submissions will appear here once active.
                  </p>
                )}
              </div>

              {votingLoaded && liveStatus === 'open' ? (
                <Link
                  to="/vote"
                  className="ix-btn-primary min-h-[46px] w-full px-6 py-3 sm:w-auto"
                >
                  <Vote className="h-4 w-4 shrink-0" />
                  <span>Cast Your Vote</span>
                </Link>
              ) : (
                <Link
                  to="/vote"
                  className="ix-btn-secondary min-h-[44px] w-full bg-[#080A08] px-5 py-2.5 sm:w-auto"
                >
                  <Vote className="h-4 w-4 shrink-0 text-[#AEDD00]" />
                  <span>
                    {liveStatus === 'closed'
                      ? 'Voting Closed'
                      : 'Voting Opens Soon'}
                  </span>
                </Link>
              )}
            </section>
          );
        })()}

        {/* SECTION 1 — SCANNABLE SPECIFICATIONS */}
        <section aria-labelledby="section-info-heading" className="mt-12">
          <h2 id="section-info-heading" className="ix-kicker mb-4">
            01 · Competition Details
          </h2>

          <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[#F4F5F0]/[0.08] bg-[#F4F5F0]/[0.08] sm:grid-cols-2 lg:grid-cols-3">
            {infoItems.map((item) => (
              <div key={item.label} className="bg-[#151715] p-6 transition-colors duration-150 hover:bg-[#1B1E1B]">
                <dt className="ix-kicker text-[#92978F]">
                  {item.label}
                </dt>
                <dd
                  className={`mt-2 font-display text-lg font-semibold ${
                    item.label === 'Registration Status'
                      ? statusColorClass
                      : 'text-[#F4F5F0]'
                  }`}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* SECTION 2 — OVERVIEW */}
        <section
          aria-labelledby="section-about-heading"
          className="mt-12 border-t ix-divider pt-10"
        >
          <h2 id="section-about-heading" className="ix-kicker">
            02 · Overview
          </h2>
          <p className="ix-body mt-4 max-w-3xl text-[#F4F5F0]/90">
            {competition.fullDescription}
          </p>
        </section>

        {/* SECTION 3 — RULES & REQUIREMENTS */}
        <section
          aria-labelledby="section-rules-heading"
          className="mt-12 border-t ix-divider pt-10"
        >
          <h2 id="section-rules-heading" className="ix-kicker">
            03 · Rules &amp; Requirements
          </h2>
          <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {competition.rules.map((rule) => (
              <li
                key={rule}
                className="ix-card flex items-start gap-3 p-5 text-sm leading-relaxed text-[#D1D4CC]"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* SECTION 4 — EVALUATION & SUBMISSIONS */}
        <section
          aria-labelledby="section-important-heading"
          className="mt-12 border-t ix-divider pt-10"
        >
          <h2 id="section-important-heading" className="ix-kicker">
            04 · Evaluation &amp; Submissions
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="ix-card p-6">
              <h3 className="ix-card-title">
                Evaluation, Software &amp; Awards
              </h3>
              <ul className="mt-3 space-y-2.5">
                {competition.evaluationNotes.map((note) => (
                  <li key={note} className="ix-description text-sm">
                    {note}
                  </li>
                ))}
              </ul>
              {competition.softwareRequirements && (
                <div className="mt-4 border-t ix-divider pt-3 text-sm text-[#F4F5F0]/90">
                  <span className="ix-kicker block">
                    Software Requirements
                  </span>
                  <p className="ix-description mt-1 text-sm">{competition.softwareRequirements}</p>
                </div>
              )}
              {competition.awards && (
                <div className="mt-4 border-t ix-divider pt-3 text-sm text-[#F4F5F0]/90">
                  <span className="ix-kicker block">
                    Awards &amp; Certificates
                  </span>
                  <p className="ix-description mt-1 text-sm">{competition.awards}</p>
                </div>
              )}
            </div>

            <div className="ix-card p-6">
              <h3 className="ix-card-title">
                Submissions &amp; Important Dates
              </h3>
              <p className="ix-description mt-3 text-sm">
                {competition.submissionNotice}
              </p>
              <div className="mt-4 flex items-start gap-2.5 border-t ix-divider pt-3 font-sans text-sm text-[#F4F5F0]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#AEDD00]" />
                <span>{competition.deadlineNotice}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Previous / Next Competition Navigation */}
        <nav
          aria-label="Browse other competitions"
          className="mt-14 flex flex-col justify-between gap-4 border-t ix-divider pt-8 sm:flex-row"
        >
          {prevComp ? (
            <Link
              to={`/competitions/${prevComp.slug}`}
              className="ix-card-interactive group flex items-center gap-3 px-5 py-4"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 text-[#92978F] transition-transform duration-150 group-hover:-translate-x-0.5 group-hover:text-[#AEDD00]" />
              <div>
                <span className="block font-sans text-xs font-medium text-[#92978F]">
                  Previous · {prevComp.index}
                </span>
                <span className="font-display text-lg font-semibold text-[#F4F5F0] group-hover:text-[#AEDD00]">
                  {prevComp.title}
                </span>
              </div>
            </Link>
          ) : (
            <div />
          )}

          {nextComp && (
            <Link
              to={`/competitions/${nextComp.slug}`}
              className="ix-card-interactive group flex items-center justify-between gap-3 px-5 py-4 text-right sm:justify-end"
            >
              <div>
                <span className="block font-sans text-xs font-medium text-[#92978F]">
                  Next · {nextComp.index}
                </span>
                <span className="font-display text-lg font-semibold text-[#F4F5F0] group-hover:text-[#AEDD00]">
                  {nextComp.title}
                </span>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#92978F] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#AEDD00]" />
            </Link>
          )}
        </nav>
      </div>
    </main>
  );
}
