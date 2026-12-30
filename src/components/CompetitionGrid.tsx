import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSiteData } from '../context/SiteDataContext';
import type { Competition } from '../types/infrax';
import { CompetitionCard } from './CompetitionCard';

interface CompetitionGridProps {
  competitions?: Competition[];
  isHomePreview?: boolean;
}

export function CompetitionGrid({
  competitions,
  isHomePreview = false,
}: CompetitionGridProps) {
  const { competitions: liveCompetitions } = useSiteData();
  const list = competitions ?? liveCompetitions;

  return (
    <section className="border-t border-white/10 bg-[#050505] py-20 sm:py-28">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        {isHomePreview && (
          <div className="mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="ix-kicker">
                Competitions
              </p>
              <h2 className="ix-section-title mt-3">
                Seven Disciplines. One Arena.
              </h2>
              <p className="ix-description mt-3 max-w-2xl">
                Explore Intra-School and Inter-School competitions crafted for students across
                Grades 8–13. Select any track to view eligibility, guidelines, and registration.
              </p>
            </div>

            <Link
              to="/competitions"
              className="ix-btn-secondary min-h-[44px] rounded-none bg-[#111111] px-6 py-3 self-start md:self-auto"
            >
              <span>View All Competitions</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {list.map((competition) => (
            <CompetitionCard key={competition.id} competition={competition} />
          ))}
        </div>
      </div>
    </section>
  );
}
