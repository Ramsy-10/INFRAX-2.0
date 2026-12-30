import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';

interface CompetitionCarousel3DProps {
  id: string;
  kicker: string;
  title: string;
  description: string;
  items: BrandedCompetitionRecord[];
  onLearnMore: (item: BrandedCompetitionRecord) => void;
}

const TONE_GRADIENTS: Record<BrandedCompetitionRecord['accentTone'], string> = {
  navy: 'linear-gradient(165deg, rgba(16, 30, 52, 0.92) 0%, rgba(10, 14, 20, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  olive:
    'linear-gradient(165deg, rgba(28, 42, 16, 0.92) 0%, rgba(12, 16, 12, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  plum: 'linear-gradient(165deg, rgba(40, 20, 52, 0.92) 0%, rgba(13, 12, 18, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  teal: 'linear-gradient(165deg, rgba(12, 42, 44, 0.92) 0%, rgba(10, 15, 16, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  amber:
    'linear-gradient(165deg, rgba(46, 34, 14, 0.92) 0%, rgba(15, 14, 12, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  forest:
    'linear-gradient(165deg, rgba(14, 42, 28, 0.92) 0%, rgba(10, 15, 13, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  slate:
    'linear-gradient(165deg, rgba(24, 30, 36, 0.92) 0%, rgba(11, 13, 14, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
  charcoal:
    'linear-gradient(165deg, rgba(26, 28, 27, 0.92) 0%, rgba(11, 13, 12, 0.94) 68%, rgba(8, 10, 9, 0.98) 100%)',
};

function getWrappedOffset(index: number, activeIndex: number, length: number): number {
  let diff = index - activeIndex;
  const half = length / 2;
  if (diff > half) diff -= length;
  if (diff < -half) diff += length;
  return diff;
}

export function CompetitionCarousel3D({
  id,
  kicker,
  title,
  description,
  items,
  onLearnMore,
}: CompetitionCarousel3DProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setPrefersReducedMotion(mq.matches);
    updateMotion();
    mq.addEventListener('change', updateMotion);

    const updateSize = () => setIsMobile(window.innerWidth < 768);
    updateSize();
    window.addEventListener('resize', updateSize);

    return () => {
      mq.removeEventListener('change', updateMotion);
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  const count = items.length;

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
    setTilt({ rx: 0, ry: 0 });
  }, [count]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % count);
    setTilt({ rx: 0, ry: 0 });
  }, [count]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (event: React.TouchEvent) => {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) > 42) {
      if (delta > 0) goPrev();
      else goNext();
    }
  };

  const handleActiveMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || isMobile) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 8).toFixed(2)),
      ry: Number((px * 9).toFixed(2)),
    });
  };

  const handleActiveMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  if (count === 0) return null;

  return (
    <section
      id={id}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-labelledby={`${id}-heading`}
      className="relative scroll-mt-24 py-16 outline-none sm:py-22"
    >
      {/* Centered Header (Reference 01 structure) */}
      <div className="ix-container relative z-10 text-center">
        <p className="inline-block text-[11px] font-semibold tracking-[0.16em] text-[#AEDD00] uppercase">
          {kicker}
        </p>
        <h2
          id={`${id}-heading`}
          className="mt-3 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[46px] lg:leading-[1.08]"
        >
          {title}
        </h2>
        <p className="mx-auto mt-3.5 max-w-2xl font-sans text-sm leading-relaxed text-[#939A91] sm:text-base">
          {description}
        </p>
      </div>

      {/* 3D Overlapping Stage */}
      <div
        className="ix-carousel-stage relative mx-auto mt-12 h-[440px] w-full max-w-[1160px] overflow-hidden px-4 select-none sm:mt-14 sm:h-[470px]"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="ix-carousel-track relative flex h-full w-full items-center justify-center">
          {items.map((item, idx) => {
            const offset = getWrappedOffset(idx, activeIndex, count);
            const absOffset = Math.abs(offset);
            const isActive = offset === 0;

            // Layout geometry inspired by Reference Image 01
            const translateXPercent = isActive
              ? 0
              : offset < 0
                ? absOffset === 1
                  ? isMobile
                    ? -56
                    : -68
                  : isMobile
                    ? -92
                    : -120
                : absOffset === 1
                  ? isMobile
                    ? 56
                    : 68
                  : isMobile
                    ? 92
                    : 120;

            const translateZ = isActive ? 40 : absOffset === 1 ? -90 : -190;
            const rotateY = isActive
              ? prefersReducedMotion
                ? 0
                : tilt.ry
              : offset < 0
                ? absOffset === 1
                  ? 18
                  : 26
                : absOffset === 1
                  ? -18
                  : -26;
            const rotateX = isActive && !prefersReducedMotion ? tilt.rx : 0;
            const scale = isActive ? 1 : absOffset === 1 ? 0.85 : 0.72;
            const opacity = isActive ? 1 : absOffset === 1 ? (isMobile ? 0.35 : 0.56) : isMobile ? 0 : 0.22;
            const blurPx = isActive ? 0 : absOffset === 1 ? 0.7 : 2;
            const zIndex = isActive ? 30 : absOffset === 1 ? 20 : 10;

            const registerUrl = `/register?competition=${encodeURIComponent(
              item.linkedCompetitionId
            )}&category=${encodeURIComponent(item.scope)}`;

            return (
              <div
                key={item.id}
                role={isActive ? undefined : 'button'}
                tabIndex={isActive ? undefined : -1}
                aria-hidden={absOffset > 1 && isMobile}
                onClick={isActive ? undefined : () => setActiveIndex(idx)}
                onMouseMove={isActive ? handleActiveMouseMove : undefined}
                onMouseLeave={isActive ? handleActiveMouseLeave : undefined}
                style={{
                  transform: `translate3d(${translateXPercent}%, 0, ${translateZ}px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`,
                  opacity,
                  filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
                  zIndex,
                  transition: prefersReducedMotion
                    ? 'opacity 200ms ease'
                    : isActive && (tilt.rx !== 0 || tilt.ry !== 0)
                      ? 'transform 120ms ease-out, opacity 350ms ease, border-color 250ms ease'
                      : 'transform 560ms cubic-bezier(0.16, 1, 0.3, 1), opacity 420ms ease, filter 420ms ease, border-color 250ms ease',
                  backgroundImage: TONE_GRADIENTS[item.accentTone],
                  borderColor: isActive ? `${item.accentHex}55` : 'rgba(255, 255, 255, 0.1)',
                }}
                className={`absolute flex h-[400px] w-[290px] flex-col justify-between overflow-hidden rounded-[22px] border p-7 text-center backdrop-blur-xl sm:h-[420px] sm:w-[325px] sm:p-8 ${
                  isActive
                    ? 'shadow-[0_32px_90px_rgba(0,0,0,0.78)]'
                    : 'cursor-pointer shadow-[0_20px_50px_rgba(0,0,0,0.65)] hover:border-white/25'
                }`}
              >
                {/* Architectural Hairline Grid Overlay (Reference Image 01 signature detail) */}
                <div
                  aria-hidden="true"
                  className="ix-card-grid-overlay pointer-events-none absolute inset-0 opacity-75"
                />

                {/* Top ambient edge glint */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px opacity-80"
                  style={{
                    background: `linear-gradient(90deg, transparent 10%, ${item.accentHex} 50%, transparent 90%)`,
                  }}
                />

                {/* Top Brand Logo / Typographic Placeholder */}
                <div className="relative z-10 flex flex-col items-center pt-3">
                  {item.logoUrl ? (
                    <img
                      src={item.logoUrl}
                      alt={item.brandName}
                      className="h-14 w-auto max-w-[190px] object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <span
                        className="font-display text-2xl font-bold tracking-[0.14em] uppercase"
                        style={{ color: '#FFFFFF' }}
                      >
                        {item.brandName}
                      </span>
                      <span
                        className="h-[2px] w-10 rounded-full opacity-80"
                        style={{ backgroundColor: item.accentHex }}
                      />
                    </div>
                  )}
                </div>

                {/* Middle Title & Concise Copy */}
                <div className="relative z-10 my-auto py-4">
                  <p
                    className="text-[11px] font-semibold tracking-[0.14em] uppercase"
                    style={{ color: item.accentHex }}
                  >
                    {item.officialTitle}
                  </p>
                  <p className="mt-3 font-sans text-[13.5px] leading-relaxed text-[#D6DAD2] sm:text-sm">
                    {item.shortDescription}
                  </p>
                </div>

                {/* Bottom Action Area */}
                <div className="relative z-10 space-y-2.5">
                  {item.registrationAvailable ? (
                    <Link
                      to={registerUrl}
                      tabIndex={isActive ? 0 : -1}
                      onClick={(e) => {
                        if (!isActive) e.preventDefault();
                      }}
                      className="inline-flex h-11 w-full items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-[#080A09] transition-all duration-200 hover:bg-[#AEDD00] hover:text-[#080A09]"
                    >
                      Register
                    </Link>
                  ) : (
                    <span className="inline-flex h-11 w-full items-center justify-center rounded-full border border-white/12 bg-white/[0.04] px-5 text-sm font-semibold text-[#939A91]">
                      Closed
                    </span>
                  )}

                  <button
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isActive) onLearnMore(item);
                      else setActiveIndex(idx);
                    }}
                    className="inline-flex h-9 w-full items-center justify-center rounded-full text-xs font-semibold text-[#D6DAD2] transition-colors hover:text-white"
                  >
                    Learn More
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Controls: < — — — — > (Reference Image 01 signature bar) */}
      <div className="ix-container relative z-20 mt-6 flex items-center justify-center gap-5">
        <button
          type="button"
          onClick={goPrev}
          aria-label={`Previous ${title} card`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#939A91] transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2.5" role="tablist" aria-label={`${title} slides`}>
          {items.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`View ${item.brandName} (${item.officialTitle})`}
                onClick={() => {
                  setActiveIndex(idx);
                  setTilt({ rx: 0, ry: 0 });
                }}
                className={`h-[3px] rounded-full transition-all duration-300 ${
                  active
                    ? 'w-8 bg-white'
                    : 'w-4 bg-white/25 hover:bg-white/50'
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={goNext}
          aria-label={`Next ${title} card`}
          className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#939A91] transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
