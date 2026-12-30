import { ArrowRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { TimelineSection } from '../components/TimelineSection';
import { useSiteData } from '../context/SiteDataContext';
import { formatMilestoneDateDisplay } from '../lib/roadmapApi';

export function TimelinePage() {
  const { siteContent, roadmapMilestones } = useSiteData();

  useEffect(() => {
    document.title = 'The Road to InfraX | Event Roadmap — Bandaranayaka Maha Vidyalaya ICT Day';
    window.scrollTo(0, 0);
  }, []);

  const mainEventMilestone = roadmapMilestones.find(
    (m) => m.isMainEvent || m.category === 'Main Event'
  );

  const mainEventScheduleLabel = mainEventMilestone
    ? mainEventMilestone.isTba || !mainEventMilestone.date
      ? 'DATE TO BE ANNOUNCED'
      : formatMilestoneDateDisplay(mainEventMilestone.date, false)
    : siteContent.eventDate
      ? siteContent.eventDateDisplay
      : 'DATE TO BE ANNOUNCED';

  return (
    <main className="min-h-screen bg-[#080A08] bg-infra-atmosphere pt-24 pb-16 sm:pt-28">
      <section className="ix-container">
        <div className="flex flex-col gap-6 border-b ix-divider pb-8 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="ix-kicker">
              Schedule &amp; Milestones
            </p>
            <h1 className="ix-page-title mt-3">
              The Road to InfraX
            </h1>
            <p className="ix-body mt-3 max-w-xl text-[#D1D4CC]">
              Registrations, submissions, voting, and ICT Day at {siteContent.venue}.
            </p>
          </div>

          <div className="shrink-0 rounded-xl border border-[#F4F5F0]/[0.10] bg-[#151715] px-5 py-4">
            <span className="block font-sans text-xs font-medium text-[#92978F]">
              Final Event Date
            </span>
            <span className="mt-1 block font-sans text-sm font-semibold text-[#AEDD00] tabular-nums">
              {mainEventScheduleLabel}
            </span>
          </div>
        </div>
      </section>

      <TimelineSection hideHeader />

      <section className="ix-container pt-4">
        <div className="ix-card flex flex-col items-start justify-between gap-6 p-7 transition-colors hover:border-[#F4F5F0]/15 sm:flex-row sm:items-center sm:p-9">
          <div>
            <h2 className="ix-card-title">
              Prepare Your Submission Early
            </h2>
            <p className="ix-description mt-1.5">
              Review eligibility and guidelines ahead of registration.
            </p>
          </div>
          <Link
            to="/competitions"
            className="ix-btn-primary px-6 py-3"
          >
            <span>Explore Competitions</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
