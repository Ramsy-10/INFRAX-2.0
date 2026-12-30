import { ArrowRight, Calendar, Clock, MapPin, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';
import { formatMilestoneDateDisplay } from '../lib/roadmapApi';
import type { RoadmapCategory, RoadmapMilestone, RoadmapStatus } from '../types/infrax';

interface TimelineSectionProps {
  isHomePreview?: boolean;
  hideHeader?: boolean;
}

const CATEGORY_ACCENT: Record<RoadmapCategory, string> = {
  Announcement: 'text-[#F4F5F0]',
  Registration: 'text-[#AEDD00]',
  'Competition Preparation': 'text-[#F4F5F0]',
  Submissions: 'text-[#F4F5F0]',
  'Public Voting': 'text-[#AEDD00]',
  'Main Event': 'text-[#AEDD00]',
};

const STATUS_STYLE: Record<RoadmapStatus, { text: string; label: string }> = {
  Upcoming: { text: 'text-[#92978F]', label: 'Upcoming' },
  Active: { text: 'text-[#AEDD00]', label: 'Active Now' },
  Completed: { text: 'text-emerald-400', label: 'Completed' },
  Postponed: { text: 'text-amber-400', label: 'Postponed' },
};

function renderMilestoneAction(milestone: RoadmapMilestone) {
  if (!milestone.actionLabel || !milestone.actionPath) return null;
  const isExternal = /^https?:\/\//i.test(milestone.actionPath);
  const className =
    'mt-3 inline-flex min-h-[44px] items-center gap-1.5 font-sans text-xs font-semibold text-[#AEDD00] transition-colors hover:text-[#F4F5F0] whitespace-nowrap shrink-0';

  if (isExternal) {
    return (
      <a
        href={milestone.actionPath}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        <span>{milestone.actionLabel}</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </a>
    );
  }

  return (
    <Link to={milestone.actionPath} className={className}>
      <span>{milestone.actionLabel}</span>
      <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export function TimelineSection({
  isHomePreview = false,
  hideHeader = false,
}: TimelineSectionProps) {
  const { siteContent, roadmapMilestones, roadmapLoading, roadmapError, refreshRoadmap } =
    useSiteData();

  const [selectedCategory, setSelectedCategory] = useState<'All' | RoadmapCategory>('All');

  const availableCategories = useMemo(() => {
    const seen = new Set<RoadmapCategory>();
    roadmapMilestones.forEach((m) => seen.add(m.category));
    return Array.from(seen);
  }, [roadmapMilestones]);

  const confirmedMilestones = useMemo(
    () => roadmapMilestones.filter((m) => !m.isTba && Boolean(m.date)),
    [roadmapMilestones]
  );

  const visibleMilestones = useMemo(() => {
    if (isHomePreview) {
      return confirmedMilestones.length > 0 ? confirmedMilestones : roadmapMilestones;
    }
    if (selectedCategory === 'All') {
      return roadmapMilestones;
    }
    return roadmapMilestones.filter((m) => m.category === selectedCategory);
  }, [isHomePreview, confirmedMilestones, roadmapMilestones, selectedCategory]);

  // Minimal Homepage Timeline View: confirmed activity names and dates/times only
  if (isHomePreview) {
    return (
      <section
        id="event-roadmap"
        className="ix-section relative z-10 border-t ix-divider bg-[#0F110F]"
      >
        <div className="ix-container">
          <div className="mb-10 flex flex-col gap-5 border-b ix-divider pb-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="ix-kicker">07 · Event Roadmap</span>
              <h2 className="ix-section-title mt-2">
                Event Timeline
              </h2>
            </div>

            <Link
              to="/timeline"
              className="ix-btn-secondary bg-[#151715] px-4 py-2 text-xs"
            >
              <span>Full Timeline</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#AEDD00]" />
            </Link>
          </div>

          {roadmapLoading && (
            <div className="space-y-3" aria-busy="true" aria-label="Loading timeline">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-16 rounded-xl border ix-divider bg-[#151715]" />
              ))}
            </div>
          )}

          {!roadmapLoading && visibleMilestones.length > 0 && (
            <ol className="divide-y ix-divider border-t border-b ix-divider">
              {visibleMilestones.map((milestone) => {
                const hasDate = !milestone.isTba && Boolean(milestone.date);
                const dateLabel = hasDate
                  ? formatMilestoneDateDisplay(milestone.date, false)
                  : 'TBA';
                const timeLabel = hasDate && milestone.time ? milestone.time : null;

                return (
                  <li
                    key={milestone.id}
                    className="flex flex-col justify-between gap-2 rounded-lg py-5 transition-colors hover:bg-[#151715]/85 sm:-mx-2 sm:flex-row sm:items-center sm:gap-6 sm:px-2"
                  >
                    <div className="flex min-w-0 items-baseline gap-4">
                      <span className="shrink-0 font-sans text-xs font-semibold text-[#AEDD00] tabular-nums">
                        {milestone.step}
                      </span>
                      <h3 className="font-display text-lg font-semibold tracking-tight text-[#F4F5F0] sm:text-xl">
                        {milestone.title}
                      </h3>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 pl-8 font-sans text-xs font-medium tabular-nums sm:pl-0">
                      <span className={hasDate ? 'font-semibold text-[#AEDD00]' : 'text-[#92978F]'}>
                        {dateLabel}
                      </span>
                      {timeLabel && (
                        <>
                          <span aria-hidden="true" className="text-[#F4F5F0]/25">
                            ·
                          </span>
                          <span className="text-[#F4F5F0]/80">{timeLabel}</span>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>
    );
  }

  const scheduledCount = confirmedMilestones.length;

  return (
    <section
      id="event-roadmap"
      className={`relative z-10 bg-[#080A08] ${
        hideHeader ? 'py-10 sm:py-14' : 'ix-section border-t ix-divider'
      }`}
    >
      <div className="ix-container">
        {/* Section Header */}
        {!hideHeader && (
          <div className="mb-12 flex flex-col gap-6 border-b ix-divider pb-8 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="ix-kicker">
                Event Schedule
              </p>
              <h2 className="ix-section-title mt-3">
                The Road to InfraX
              </h2>
              <p className="ix-body mt-3 max-w-2xl text-[#D1D4CC]">
                Key stages and confirmed dates.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 shrink-0">
              {!roadmapLoading && roadmapMilestones.length > 0 && (
                <div className="hidden rounded-xl border border-[#F4F5F0]/[0.08] bg-[#151715] px-4 py-2.5 sm:block">
                  <span className="block font-sans text-[11px] font-medium uppercase tracking-[0.08em] text-[#92978F]">
                    Roadmap Progress
                  </span>
                  <span className="mt-0.5 block font-sans text-xs font-semibold text-[#F4F5F0] tabular-nums">
                    {String(roadmapMilestones.length).padStart(2, '0')} Stages ·{' '}
                    {scheduledCount > 0 ? `${scheduledCount} Scheduled` : 'Dates Upcoming'}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Category Filter Tabs on Dedicated Timeline Page */}
        {!roadmapLoading && availableCategories.length > 1 && (
          <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div
              className="flex flex-wrap gap-2"
              role="tablist"
              aria-label="Filter roadmap by category"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'All'}
                onClick={() => setSelectedCategory('All')}
                className={`min-h-[42px] rounded-lg border px-4 py-2 font-sans text-xs font-semibold whitespace-nowrap transition-colors ${
                  selectedCategory === 'All'
                    ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                    : 'border-[#F4F5F0]/[0.13] bg-[#151715] text-[#92978F] hover:border-[#F4F5F0]/25 hover:bg-[#1B1E1B] hover:text-[#F4F5F0]'
                }`}
              >
                All Stages ({roadmapMilestones.length})
              </button>
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[42px] rounded-lg border px-4 py-2 font-sans text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                      : 'border-[#F4F5F0]/[0.13] bg-[#151715] text-[#92978F] hover:border-[#F4F5F0]/25 hover:bg-[#1B1E1B] hover:text-[#F4F5F0]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {hideHeader && roadmapMilestones.length > 0 && (
              <span className="shrink-0 font-sans text-xs font-medium text-[#92978F] tabular-nums">
                {String(roadmapMilestones.length).padStart(2, '0')} Stages ·{' '}
                {scheduledCount > 0 ? `${scheduledCount} Scheduled` : 'Dates Upcoming'}
              </span>
            )}
          </div>
        )}

        {/* Loading Skeleton */}
        {roadmapLoading && (
          <div className="space-y-5" aria-busy="true" aria-label="Loading roadmap milestones">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-stretch gap-4 sm:gap-6">
                <div className="h-10 w-10 shrink-0 rounded-lg border border-[#F4F5F0]/[0.08] bg-[#151715]" />
                <div className="h-28 flex-1 rounded-xl border border-[#F4F5F0]/[0.08] bg-[#151715]" />
              </div>
            ))}
          </div>
        )}

        {/* Error State */}
        {!roadmapLoading && roadmapError && visibleMilestones.length === 0 && (
          <div className="ix-card flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div>
              <p className="font-display text-lg font-bold text-[#F4F5F0]">
                Unable to load the Event Roadmap
              </p>
              <p className="ix-description mt-1">{roadmapError}</p>
            </div>
            <button
              type="button"
              onClick={() => void refreshRoadmap()}
              className="ix-btn-secondary border-[#AEDD00]/45 text-[#AEDD00] hover:bg-[#AEDD00] hover:text-[#080A08]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Empty State */}
        {!roadmapLoading && !roadmapError && visibleMilestones.length === 0 && (
          <div className="ix-card p-8 text-center">
            <p className="font-display text-lg font-bold text-[#F4F5F0]">
              Schedule Milestones Coming Soon
            </p>
            <p className="ix-description mt-1.5">
              Official event milestones are being finalized by the InfraX organizing committee.
            </p>
          </div>
        )}

        {/* Architectural Connected Vertical Roadmap */}
        {!roadmapLoading && visibleMilestones.length > 0 && (
          <div className="relative">
            {/* Continuous Vertical Structural Spine */}
            <div
              aria-hidden="true"
              className="absolute top-5 bottom-5 left-[18px] w-px bg-gradient-to-b from-[#AEDD00]/70 via-[#F4F5F0]/15 to-[#AEDD00]/70 sm:left-[22px]"
            />

            <ol className="space-y-5 sm:space-y-6">
              {visibleMilestones.map((milestone) => {
                const statusInfo = STATUS_STYLE[milestone.status] ?? STATUS_STYLE.Upcoming;
                const categoryColor = CATEGORY_ACCENT[milestone.category] ?? 'text-[#F4F5F0]';
                const formattedDate = formatMilestoneDateDisplay(
                  milestone.date,
                  milestone.isTba
                );
                const hasConfirmedDate = !milestone.isTba && Boolean(milestone.date);
                const isMainEvent = milestone.isMainEvent;
                const isActive = milestone.status === 'Active';
                const isCompleted = milestone.status === 'Completed';

                const nodeStyle = isMainEvent
                  ? 'border-[#AEDD00] bg-[#AEDD00] text-[#080A08]'
                  : isActive
                    ? 'border-[#AEDD00] bg-[#182008] text-[#AEDD00]'
                    : isCompleted
                      ? 'border-[#AEDD00]/60 bg-[#151715] text-[#AEDD00]'
                      : milestone.status === 'Postponed'
                        ? 'border-amber-400/60 bg-[#151715] text-amber-300'
                        : 'border-[#F4F5F0]/20 bg-[#080A08] text-[#F4F5F0] group-hover:border-[#AEDD00]/70';

                return (
                  <li
                    key={milestone.id}
                    className="group relative flex items-stretch gap-4 sm:gap-6"
                  >
                    {/* Left Spine Step Node */}
                    <div className="relative z-10 flex shrink-0 flex-col items-center pt-5 sm:pt-6">
                      <div
                        className={`flex h-9 w-9 items-center justify-center rounded-lg border font-sans text-xs font-semibold transition-colors duration-150 tabular-nums sm:h-11 sm:w-11 sm:text-sm ${nodeStyle}`}
                      >
                        {milestone.step}
                      </div>
                    </div>

                    {/* Horizontal Connector Tick (Desktop / Tablet) */}
                    <div
                      aria-hidden="true"
                      className={`mt-10 hidden h-px w-4 shrink-0 transition-colors duration-150 md:block ${
                        isMainEvent || isActive
                          ? 'bg-[#AEDD00]/60'
                          : 'bg-[#F4F5F0]/12 group-hover:bg-[#F4F5F0]/30'
                      }`}
                    />

                    {/* Milestone Architectural Card */}
                    <div
                      className={`relative flex-1 overflow-hidden rounded-xl border transition-colors duration-200 ${
                        isMainEvent
                          ? 'border-[#AEDD00]/40 bg-[#151715] bg-[radial-gradient(ellipse_at_top_left,rgba(174,221,0,0.08),transparent_65%)] hover:border-[#AEDD00]/75 hover:bg-[#1B1E1B]'
                          : isActive
                            ? 'border-[#AEDD00]/30 bg-[#151715] hover:border-[#AEDD00]/65 hover:bg-[#1B1E1B]'
                            : 'border-[#F4F5F0]/[0.08] bg-[#151715] hover:border-[#F4F5F0]/20 hover:bg-[#1B1E1B]'
                      }`}
                    >
                      {isMainEvent && (
                        <div
                          aria-hidden="true"
                          className="h-[2px] w-full bg-gradient-to-r from-[#AEDD00] via-[#AEDD00]/60 to-transparent"
                        />
                      )}

                      <div className="grid grid-cols-1 gap-5 p-5 sm:p-7 lg:grid-cols-12 lg:items-center lg:gap-8">
                        {/* Left/Center Content Column */}
                        <div className="min-w-0 lg:col-span-8">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-xs font-semibold uppercase tracking-[0.08em]">
                            <span className={categoryColor}>
                              {milestone.category}
                            </span>
                            <span aria-hidden="true" className="text-[#F4F5F0]/25">
                              ·
                            </span>
                            <span className={`font-medium ${statusInfo.text}`}>
                              {statusInfo.label}
                            </span>
                          </div>

                          <h3
                            className={`mt-2.5 font-display font-semibold tracking-tight text-[#F4F5F0] ${
                              isMainEvent
                                ? 'text-xl sm:text-2xl'
                                : 'text-lg sm:text-xl'
                            }`}
                          >
                            {milestone.title}
                          </h3>

                          <p className="ix-description mt-2 max-w-2xl text-[#D1D4CC]">
                            {milestone.description}
                          </p>

                          {isMainEvent && (
                            <div className="mt-4 flex items-center gap-2 font-sans text-xs font-medium text-[#AEDD00]">
                              <MapPin className="h-3.5 w-3.5 shrink-0" />
                              <span>{siteContent.venue}</span>
                            </div>
                          )}
                        </div>

                        {/* Right Schedule & Action Column */}
                        <div className="flex flex-col justify-center border-t ix-divider pt-4 lg:col-span-4 lg:items-end lg:border-t-0 lg:border-l lg:border-[#F4F5F0]/[0.08] lg:pl-6 lg:pt-0 lg:text-right">
                          <span className="inline-flex items-center gap-1.5 font-sans text-xs font-medium text-[#92978F]">
                            <Calendar className="h-3 w-3 text-[#AEDD00]" />
                            <span>Scheduled Date</span>
                          </span>

                          <p
                            className={`mt-1.5 font-sans text-sm font-semibold tabular-nums ${
                              hasConfirmedDate
                                ? 'text-[#AEDD00]'
                                : isMainEvent
                                  ? 'text-[#F4F5F0]'
                                  : 'text-[#D1D4CC]'
                            }`}
                          >
                            {formattedDate}
                          </p>

                          {hasConfirmedDate && milestone.time && (
                            <p className="mt-1.5 inline-flex items-center gap-1.5 font-sans text-xs text-[#F4F5F0]/80 tabular-nums lg:justify-end">
                              <Clock className="h-3 w-3 text-[#92978F]" />
                              <span>{milestone.time}</span>
                            </p>
                          )}

                          {renderMilestoneAction(milestone)}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
