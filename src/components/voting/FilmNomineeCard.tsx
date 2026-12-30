import { Check, Film, Play, Vote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useCardTilt } from '../../hooks/useCardTilt';
import type { PublicFilmSubmission } from '../../lib/votingApi';
import { isSafeHttpUrl, isSafeImageUrl } from '../../lib/videoUtils';
import {
  ArchitecturalCardShell,
  type CardAccentColor,
  getCardAccentByKey,
} from '../common/ArchitecturalCardShell';
import { SchoolLogo } from '../common/SchoolLogo';

interface FilmNomineeCardProps {
  film: PublicFilmSubmission;
  accent?: CardAccentColor;
  votingOpen: boolean;
  isUpcoming: boolean;
  isClosed: boolean;
  isSelected: boolean;
  hasVoted: boolean;
  isVotingBusy?: boolean;
  onWatchFilm: (film: PublicFilmSubmission) => void;
  onVote: (film: PublicFilmSubmission) => void;
}

/**
 * Minimal school nominee voting card powered by the shared InfraX architectural surface system.
 * Displays: school logo, full school name, film poster, film title, Watch Film, and Vote.
 */
export function FilmNomineeCard({
  film,
  accent,
  votingOpen,
  isUpcoming,
  isClosed,
  isSelected,
  hasVoted,
  isVotingBusy = false,
  onWatchFilm,
  onVote,
}: FilmNomineeCardProps) {
  const cardAccent = accent ?? getCardAccentByKey(film.id);
  const {
    cardRef,
    isHovered,
    isTilting,
    isMovingGlow,
    tilt,
    pointer,
    cardTransform,
    cardTransition,
    handlers,
  } = useCardTilt({
    maxRotateX: 6.5,
    maxRotateY: 7.5,
    restRotateX: 2.1,
    restRotateY: -2.6,
    hoverLiftPx: 9,
    perspectivePx: 1200,
  });
  const [thumbFailed, setThumbFailed] = useState(false);

  const contentParallaxX = Number((tilt.ry * 0.45).toFixed(2));
  const contentParallaxY = Number((-tilt.rx * 0.40).toFixed(2));
  const layerTransition = isTilting
    ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)'
    : 'transform 660ms cubic-bezier(0.16, 1, 0.3, 1)';

  useEffect(() => {
    setThumbFailed(false);
  }, [film.thumbnailUrl]);

  const isHighlighted = isHovered || isSelected;
  const safeThumb =
    film.thumbnailUrl && isSafeImageUrl(film.thumbnailUrl) && !thumbFailed
      ? film.thumbnailUrl
      : null;
  const hasWatchableVideo = Boolean(film.videoUrl && isSafeHttpUrl(film.videoUrl));

  const voteDisabled = !votingOpen || hasVoted || isVotingBusy;
  const voteLabel = hasVoted
    ? 'Vote Recorded'
    : isUpcoming
      ? 'Opens Soon'
      : isClosed
        ? 'Voting Closed'
        : !votingOpen
          ? 'Voting Paused'
          : isSelected
            ? 'Selected to Vote'
            : 'Vote';

  return (
    <article
      ref={cardRef}
      {...handlers}
      style={{
        transform: cardTransform,
        transformStyle: 'preserve-3d',
        transition: cardTransition,
      }}
      className="group relative flex h-full flex-col rounded-[20px] p-5 will-change-transform sm:p-6"
    >
      <ArchitecturalCardShell
        highlighted={isHighlighted}
        moving={isMovingGlow}
        tilting={isTilting}
        accent={cardAccent}
        pointer={pointer}
        tilt={tilt}
      />

      {/* Foreground floating content */}
      <div
        className="relative z-10 flex h-full flex-col"
        style={{
          transform: `translate3d(${contentParallaxX}px, ${contentParallaxY}px, 24px)`,
          transition: layerTransition,
        }}
      >
        {/* Participating School Identity (Logo + Full School Name) */}
        <div className="mb-4 flex items-center gap-3.5">
          <SchoolLogo
            logoUrl={film.schoolLogoUrl}
            schoolName={film.schoolName}
            size="lg"
            surface="clean"
            className="ring-1 ring-white/15 shadow-[0_8px_20px_rgba(0,0,0,0.5)]"
          />
          <p className="min-w-0 flex-1 font-display text-sm font-semibold leading-snug text-[#F4F5F0] sm:text-[15px]">
            {film.schoolName}
          </p>
        </div>

        {/* Film Poster / Thumbnail (floating recessed frame) */}
        <div
          className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/[0.14] bg-[#080A09]"
          style={{
            boxShadow: isHighlighted
              ? `0 18px 34px -8px rgba(0,0,0,0.88), 0 0 0 1px rgba(${cardAccent.rgb}, 0.22)`
              : '0 14px 28px -8px rgba(0,0,0,0.82)',
            transition: 'box-shadow 300ms ease',
          }}
        >
          {safeThumb ? (
            <img
              src={safeThumb}
              alt={`${film.title} poster by ${film.schoolName}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setThumbFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#0B0E0C]">
              <Film className="h-7 w-7 text-[#AEDD00]/70" />
            </div>
          )}

          {/* Subtle bottom scrim for depth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#090B0A]/75 via-transparent to-transparent"
          />

          {/* Interactive play button overlay when watchable video exists */}
          {hasWatchableVideo && (
            <button
              type="button"
              onClick={() => onWatchFilm(film)}
              aria-label={`Watch ${film.title} by ${film.schoolName}`}
              className="absolute inset-0 flex items-center justify-center bg-black/15 transition-colors duration-200 hover:bg-black/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AEDD00]"
            >
              <span
                style={
                  isHighlighted
                    ? {
                        borderColor: `rgba(${cardAccent.rgb}, 0.8)`,
                        color: cardAccent.hex,
                        boxShadow: `0 8px 24px rgba(0,0,0,0.65), 0 0 18px rgba(${cardAccent.rgb}, 0.28)`,
                      }
                    : undefined
                }
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-[#080A09]/85 text-white shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-all duration-200 group-hover:scale-105"
              >
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              </span>
            </button>
          )}
        </div>

        {/* Film Title */}
        <h3 className="mt-5 flex-1 font-display text-xl font-bold leading-tight tracking-[-0.02em] text-white sm:text-2xl">
          {film.title}
        </h3>

        {/* Action Controls: Watch Film & Vote */}
        <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-white/[0.08] pt-5 transition-colors duration-300 group-hover:border-white/[0.14]">
          <button
            type="button"
            disabled={!hasWatchableVideo}
            onClick={() => onWatchFilm(film)}
            style={
              isHighlighted && hasWatchableVideo
                ? { borderColor: `rgba(${cardAccent.rgb}, 0.45)` }
                : undefined
            }
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-[#141816] px-4 py-2.5 font-sans text-xs font-semibold text-[#F4F5F0] transition-all duration-200 hover:bg-[#1A1F1C] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AEDD00] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            <span>{hasWatchableVideo ? 'Watch Film' : 'Video Soon'}</span>
          </button>

          <button
            type="button"
            disabled={voteDisabled}
            onClick={() => onVote(film)}
            style={
              !voteDisabled
                ? {
                    backgroundColor: 'var(--voting-accent, #AEDD00)',
                    color: 'var(--voting-accent-fg, #080A09)',
                  }
                : undefined
            }
            className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-sans text-xs font-bold tracking-[0.01em] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AEDD00] ${
              voteDisabled
                ? 'cursor-not-allowed border border-white/[0.08] bg-[#141715] text-[#8E958C]'
                : 'hover:brightness-110 hover:shadow-[0_0_20px_rgba(174,221,0,0.28)]'
            }`}
          >
            {hasVoted || isSelected ? (
              <Check className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Vote className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{voteLabel}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
