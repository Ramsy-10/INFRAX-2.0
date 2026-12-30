import { ExternalLink, Play } from 'lucide-react';
import { useState } from 'react';
import type { FilmSubmission } from '../types/infrax';

interface FilmCardProps {
  film: FilmSubmission;
  votingOpen: boolean;
  isSelected?: boolean;
  onVoteClick: (film: FilmSubmission) => void;
}

export function FilmCard({
  film,
  votingOpen,
  isSelected = false,
  onVoteClick,
}: FilmCardProps) {
  const [imageError, setImageError] = useState(false);

  return (
    <article
      className={`group flex flex-col justify-between overflow-hidden rounded-xl border bg-[#151719] transition-colors duration-200 ${
        isSelected
          ? 'border-[#AEDD00]'
          : 'border-white/[0.08] hover:border-white/20'
      }`}
    >
      <div>
        {/* Minimal 16:9 Cinema Preview */}
        <div className="relative aspect-video w-full overflow-hidden border-b ix-divider bg-[#0E1012]">
          {film.thumbnailUrl && !imageError ? (
            <img
              src={film.thumbnailUrl}
              alt={`${film.title} — ${film.schoolName}`}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImageError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <span className="font-display text-sm font-semibold tracking-[0.06em] text-[#85898C]/60 tabular-nums">
                {film.slotNumber}
              </span>
            </div>
          )}
        </div>

        <div className="p-6 pb-5">
          <h2 className="ix-card-title text-lg">
            {film.title}
          </h2>
          <p className="ix-label mt-1.5 text-xs">
            {film.schoolName}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 px-6 pb-6">
        {film.videoUrl ? (
          <a
            href={film.videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ix-btn-secondary min-h-[42px] flex-1 bg-[#08090A] px-4 py-2 text-xs"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Watch Film</span>
            <ExternalLink className="h-3 w-3 opacity-60" />
          </a>
        ) : (
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="ix-btn-secondary min-h-[42px] flex-1 bg-[#08090A] px-4 py-2 text-xs"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Watch Film</span>
          </button>
        )}

        <button
          type="button"
          disabled={!votingOpen}
          onClick={() => onVoteClick(film)}
          className="ix-btn-primary min-h-[42px] flex-1 px-4 py-2 text-xs"
        >
          <span>Vote</span>
        </button>
      </div>
    </article>
  );
}
