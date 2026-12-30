import {
  ArrowUpRight,
  BrainCircuit,
  Code2,
  Film,
  MessageSquareQuote,
  Palette,
  Presentation,
  Scissors,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Competition } from '../types/infrax';

interface CompetitionCardProps {
  competition: Competition;
}

const COMPETITION_ICONS: Record<string, typeof Film> = {
  'graphic-design': Palette,
  'short-film': Film,
  'presentation-design': Presentation,
  'web-design': Code2,
  'ict-quiz': BrainCircuit,
  debate: MessageSquareQuote,
  'video-editing': Scissors,
};

export function CompetitionCard({ competition }: CompetitionCardProps) {
  const scopeDetail = competition.eligibleGrades
    ? competition.eligibleGrades
    : competition.teamSize
      ? competition.teamSize
      : null;

  const Icon = COMPETITION_ICONS[competition.slug] ?? Film;

  return (
    <Link
      to={`/competitions/${competition.slug}`}
      className="ix-card-interactive group flex h-full flex-col justify-between"
    >
      <div className="min-w-0">
        {/* Top Row: Competition Number + Icon + Category Label */}
        <div className="flex items-center justify-between gap-3 border-b ix-divider pb-4">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-xs font-semibold text-[#AEDD00] tabular-nums">
              {competition.index}
            </span>
            <Icon
              aria-hidden="true"
              className="h-4 w-4 shrink-0 text-[#85898C] transition-colors duration-150 group-hover:text-[#AEDD00]"
            />
          </div>
          <span className="font-sans text-xs font-medium text-white/75 whitespace-nowrap shrink-0">
            {competition.category}
          </span>
        </div>

        {/* Competition Name */}
        <h3 className="ix-card-title mt-5 text-balance transition-colors duration-150 group-hover:text-[#AEDD00]">
          {competition.title}
        </h3>

        {/* Participation Type & Eligibility */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-[#85898C]">
          <span className="text-white/85">{competition.participationType}</span>
          {scopeDetail && (
            <>
              <span aria-hidden="true" className="text-white/25">
                ·
              </span>
              <span>{scopeDetail}</span>
            </>
          )}
        </div>

        {/* Short Description */}
        <p className="ix-description mt-4 text-sm">
          {competition.shortDescription}
        </p>
      </div>

      {/* View Competition Action */}
      <div className="mt-7 flex items-center justify-between border-t ix-divider pt-4">
        <span className="text-xs font-semibold tracking-wide text-white/90 transition-colors duration-150 group-hover:text-[#AEDD00]">
          Explore Competition
        </span>
        <ArrowUpRight className="h-4 w-4 text-[#85898C] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#AEDD00]" />
      </div>
    </Link>
  );
}
