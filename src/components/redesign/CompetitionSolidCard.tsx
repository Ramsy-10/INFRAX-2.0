import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';
import { useCardTilt } from '../../hooks/useCardTilt';
import {
  ArchitecturalCardShell,
  type CardAccentColor,
  getCardAccentById,
} from '../common/ArchitecturalCardShell';

interface CompetitionSolidCardProps {
  competition: BrandedCompetitionRecord;
  accent?: CardAccentColor;
  onLearnMore: (competition: BrandedCompetitionRecord) => void;
}

/**
 * Solid dark competition card powered by the shared InfraX architectural surface system.
 * Renders Competition Name, concise description, Learn More, and Register actions.
 */
export function CompetitionSolidCard({
  competition,
  accent,
  onLearnMore,
}: CompetitionSolidCardProps) {
  const cardAccent = accent ?? getCardAccentById(competition.id);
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
    maxRotateX: 7.5,
    maxRotateY: 8.5,
    restRotateX: 2.6,
    restRotateY: -3.4,
    hoverLiftPx: 10,
    perspectivePx: 1150,
  });

  const registerUrl = `/register?competition=${encodeURIComponent(
    competition.linkedCompetitionId
  )}&category=${encodeURIComponent(competition.scope)}`;

  const contentParallaxX = Number((tilt.ry * 0.52).toFixed(2));
  const contentParallaxY = Number((-tilt.rx * 0.44).toFixed(2));
  const footerParallaxX = Number((tilt.ry * 0.32).toFixed(2));
  const footerParallaxY = Number((-tilt.rx * 0.28).toFixed(2));
  const layerTransition = isTilting
    ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)'
    : 'transform 660ms cubic-bezier(0.16, 1, 0.3, 1)';

  return (
    <article
      ref={cardRef}
      {...handlers}
      style={{
        transform: cardTransform,
        transformStyle: 'preserve-3d',
        transition: cardTransition,
      }}
      className="group relative flex h-full min-h-[290px] flex-col justify-between rounded-[20px] p-6 will-change-transform sm:min-h-[320px] sm:p-8 md:min-h-[440px] lg:min-h-[460px]"
    >
      <ArchitecturalCardShell
        highlighted={isHovered}
        moving={isMovingGlow}
        tilting={isTilting}
        accent={cardAccent}
        pointer={pointer}
        tilt={tilt}
      />

      {/* Matte Editorial Title & Concise Summary */}
      <div
        style={{
          transform: `translate3d(${contentParallaxX}px, ${contentParallaxY}px, 28px)`,
          transition: layerTransition,
        }}
        className="relative z-10 flex flex-1 flex-col justify-between py-2"
      >
        <h2
          className="font-display text-[28px] font-extrabold leading-[1.03] tracking-[-0.03em] text-[#F4F5F2] uppercase sm:text-[32px] md:text-[34px]"
          style={{ textShadow: '0 10px 26px rgba(0, 0, 0, 0.65)' }}
        >
          {competition.officialTitle}
        </h2>

        <p className="mt-8 max-w-[30ch] font-sans text-sm leading-[1.6] text-[#A9AEA9] transition-colors duration-300 group-hover:text-[#D5DAD4]">
          {competition.shortDescription}
        </p>
      </div>

      {/* Action Controls */}
      <div
        style={{
          transform: `translate3d(${footerParallaxX}px, ${footerParallaxY}px, 36px)`,
          transition: layerTransition,
        }}
        className="relative z-10 mt-7 flex flex-col gap-2.5 border-t border-white/[0.08] pt-5 transition-colors duration-300 group-hover:border-white/[0.15] sm:flex-row sm:items-center sm:gap-3"
      >
        <button
          type="button"
          onClick={() => onLearnMore(competition)}
          style={
            isHovered
              ? { borderColor: `rgba(${cardAccent.rgb}, 0.42)` }
              : undefined
          }
          className="inline-flex min-h-[44px] w-full flex-1 items-center justify-center rounded-xl border border-white/[0.14] bg-[#141816] px-4 font-sans text-xs font-semibold tracking-[0.08em] text-white uppercase transition-all duration-200 hover:bg-[#1A1F1C] hover:text-[#F4F5F0] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AEDD00] sm:w-auto"
        >
          Learn More
        </button>

        {competition.registrationAvailable ? (
          <Link
            to={registerUrl}
            className="inline-flex min-h-[44px] w-full flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#AEDD00] px-4 font-sans text-xs font-semibold tracking-[0.08em] text-[#080A09] uppercase transition-all duration-200 hover:bg-[#BEEB1A] hover:shadow-[0_0_20px_rgba(174,221,0,0.28)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#AEDD00] sm:w-auto"
          >
            <span>Register</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        ) : (
          <span className="inline-flex min-h-[44px] w-full flex-1 items-center justify-center rounded-xl border border-white/[0.08] bg-[#141715] px-4 font-sans text-xs font-semibold tracking-[0.08em] text-[#8E958C] uppercase sm:w-auto">
            Closed
          </span>
        )}
      </div>
    </article>
  );
}
