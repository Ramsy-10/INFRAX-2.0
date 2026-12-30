import { ArrowUpRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';
import {
  CompetitionCardVisual,
  getCompetitionTrackIcon,
} from './CompetitionCardVisual';

interface CompetitionInteractiveCardProps {
  competition: BrandedCompetitionRecord;
  onLearnMore: (competition: BrandedCompetitionRecord) => void;
}

/**
 * Interactive dark metallic card faithfully reproducing the proportions, surface sheen,
 * internal spotlight, 3D cursor tilt, and refined glow of the supplied Competitions reference.
 */
export function CompetitionInteractiveCard({
  competition,
  onLearnMore,
}: CompetitionInteractiveCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const [transformStyle, setTransformStyle] = useState(
    'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)'
  );
  const [glowPos, setGlowPos] = useState({ x: 50, y: 35, active: false });

  const Icon = getCompetitionTrackIcon(competition.linkedCompetitionId);

  const registerUrl = `/register?competition=${encodeURIComponent(
    competition.linkedCompetitionId
  )}&category=${encodeURIComponent(competition.scope)}`;

  const handleMouseMove = (event: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;

    const rotateY = (px - 0.5) * 9;
    const rotateX = (0.5 - py) * 8;

    setTransformStyle(
      `perspective(950px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translate3d(0, -4px, 0)`
    );
    setGlowPos({
      x: Number((px * 100).toFixed(1)),
      y: Number((py * 100).toFixed(1)),
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTransformStyle(
      'perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0, 0)'
    );
    setGlowPos((prev) => ({ ...prev, active: false }));
  };

  return (
    <article
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: transformStyle,
        transformStyle: 'preserve-3d',
        transition: glowPos.active
          ? 'transform 130ms ease-out, border-color 220ms ease, box-shadow 260ms ease'
          : 'transform 460ms cubic-bezier(0.16, 1, 0.3, 1), border-color 260ms ease, box-shadow 300ms ease',
      }}
      className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-white/[0.09] bg-[#0D100F] shadow-[0_18px_48px_rgba(0,0,0,0.55)] will-change-transform hover:border-[#AEDD00]/42 hover:shadow-[0_26px_64px_rgba(0,0,0,0.78),0_0_28px_rgba(174,221,0,0.09)]"
    >
      {/* Dynamic cursor-tracking specular reflection sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-300"
        style={{
          opacity: glowPos.active ? 1 : 0,
          background: `radial-gradient(320px circle at ${glowPos.x}% ${glowPos.y}%, rgba(174, 221, 0, 0.11) 0%, rgba(255, 255, 255, 0.03) 34%, transparent 68%)`,
        }}
      />

      {/* Dedicated Illuminated Visual / Graphic Area */}
      <CompetitionCardVisual competition={competition} />

      {/* Content Area matching reference proportions */}
      <div className="relative z-10 flex flex-1 flex-col justify-between px-5 pt-4 pb-5">
        <div>
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-[#AEDD00]">
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold leading-snug tracking-tight text-white">
                {competition.officialTitle}
              </h3>
              <p className="mt-0.5 font-sans text-[11px] font-medium tracking-[0.08em] text-[#9BA398] uppercase">
                {competition.brandName} · {competition.scope}
              </p>
            </div>
          </div>

          <p className="mt-3 line-clamp-2 font-sans text-[13px] leading-relaxed text-[#939A91]">
            {competition.shortDescription}
          </p>
        </div>

        {/* Action Row: Learn More & Register */}
        <div className="mt-5 flex items-center gap-2 border-t border-white/[0.07] pt-4">
          <button
            type="button"
            onClick={() => onLearnMore(competition)}
            className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-white/14 bg-white/[0.03] px-3 font-sans text-[11px] font-semibold tracking-[0.08em] text-white uppercase transition-colors hover:border-white/30 hover:bg-white/[0.07]"
          >
            Learn More
          </button>

          {competition.registrationAvailable ? (
            <Link
              to={registerUrl}
              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-[#AEDD00] px-3 font-sans text-[11px] font-semibold tracking-[0.08em] text-[#080A09] uppercase transition-colors hover:bg-[#BEEB1A]"
            >
              <span>Register</span>
              <ArrowUpRight className="h-3 w-3 shrink-0" />
            </Link>
          ) : (
            <span className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.02] px-3 font-sans text-[11px] font-semibold tracking-[0.08em] text-[#939A91] uppercase">
              Closed
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
