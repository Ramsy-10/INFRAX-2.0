import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';
import { ArchitecturalCardShell, getCardAccentById } from '../common/ArchitecturalCardShell';

interface HomeShowcaseCarouselProps {
  items: BrandedCompetitionRecord[];
  onLearnMore: (item: BrandedCompetitionRecord) => void;
}

function getWrappedOffset(index: number, activeIndex: number, length: number): number {
  let diff = index - activeIndex;
  const half = length / 2;
  if (diff > half) diff -= length;
  if (diff < -half) diff += length;
  return diff;
}

export function HomeShowcaseCarousel({ items, onLearnMore }: HomeShowcaseCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [isPointerMoving, setIsPointerMoving] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [pointer, setPointer] = useState({ x: 50, y: 35 });
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isCoarsePointer, setIsCoarsePointer] = useState(false);
  const [viewportMode, setViewportMode] = useState<'mobile' | 'tablet' | 'desktop'>('desktop');

  const pointerStartXRef = useRef<number | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const draggedDistanceRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const moveDecayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pq = window.matchMedia('(hover: none), (pointer: coarse)');
    const syncMotion = () => setPrefersReducedMotion(mq.matches);
    const syncPointer = () => setIsCoarsePointer(pq.matches);
    syncMotion();
    syncPointer();
    mq.addEventListener('change', syncMotion);
    pq.addEventListener('change', syncPointer);

    const syncViewport = () => {
      if (window.innerWidth < 640) setViewportMode('mobile');
      else if (window.innerWidth < 1024) setViewportMode('tablet');
      else setViewportMode('desktop');
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);

    return () => {
      mq.removeEventListener('change', syncMotion);
      pq.removeEventListener('change', syncPointer);
      window.removeEventListener('resize', syncViewport);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (moveDecayTimerRef.current !== null) {
        window.clearTimeout(moveDecayTimerRef.current);
      }
    };
  }, []);

  const count = items.length;

  useEffect(() => {
    if (count > 0 && activeIndex >= count) {
      setActiveIndex(0);
    }
  }, [count, activeIndex]);

  const resetHoverAndTilt = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (moveDecayTimerRef.current !== null) {
      window.clearTimeout(moveDecayTimerRef.current);
      moveDecayTimerRef.current = null;
    }
    setHoveredIndex(null);
    setIsPointerMoving(false);
    setTilt({ rx: 0, ry: 0 });
  }, []);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
    resetHoverAndTilt();
  }, [count, resetHoverAndTilt]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
    resetHoverAndTilt();
  }, [count, resetHoverAndTilt]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      goPrev();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      goNext();
    }
  };

  // Unified pointer dragging (works for mouse drag & touch swipe)
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1 || (event.target as HTMLElement).closest('a, button')) return;
    pointerStartXRef.current = event.clientX;
    pointerIdRef.current = event.pointerId;
    draggedDistanceRef.current = 0;
    setIsDragging(true);
    setIsPointerMoving(false);
    setTilt({ rx: 0, ry: 0 });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || pointerStartXRef.current === null) return;
    const dx = event.clientX - pointerStartXRef.current;
    draggedDistanceRef.current = dx;
    const clamped = Math.max(-180, Math.min(180, dx * 0.65));
    setDragOffsetPx(clamped);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    if (pointerIdRef.current !== null) {
      try {
        event.currentTarget.releasePointerCapture(pointerIdRef.current);
      } catch {
        // Ignore release errors when pointer capture already ended
      }
    }
    const delta = draggedDistanceRef.current;
    setIsDragging(false);
    setDragOffsetPx(0);
    pointerStartXRef.current = null;
    pointerIdRef.current = null;

    if (delta > 52) goPrev();
    else if (delta < -52) goNext();
  };

  const handleCardPointerEnter = (event: React.PointerEvent<HTMLDivElement>, idx: number) => {
    if (event.pointerType === 'touch') return;
    setHoveredIndex(idx);
  };

  const handleCardPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
    idx: number,
    isActiveCard: boolean
  ) => {
    if (event.pointerType === 'touch' || isDragging) return;
    setHoveredIndex(idx);

    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));

    const nextRx =
      isActiveCard && !prefersReducedMotion && viewportMode !== 'mobile'
        ? Number(((0.5 - py) * 11).toFixed(2))
        : 0;
    const nextRy =
      isActiveCard && !prefersReducedMotion && viewportMode !== 'mobile'
        ? Number(((px - 0.5) * 13).toFixed(2))
        : 0;
    const nextX = Number((px * 100).toFixed(1));
    const nextY = Number((py * 100).toFixed(1));

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = window.requestAnimationFrame(() => {
      setPointer({ x: nextX, y: nextY });
      setTilt({ rx: nextRx, ry: nextRy });
      setIsPointerMoving(true);
    });

    if (moveDecayTimerRef.current !== null) {
      window.clearTimeout(moveDecayTimerRef.current);
    }
    moveDecayTimerRef.current = window.setTimeout(() => {
      setIsPointerMoving(false);
    }, 340);
  };

  const handleCardPointerLeave = () => {
    resetHoverAndTilt();
  };

  if (count === 0) return null;

  const isMobile = viewportMode === 'mobile';
  const isTablet = viewportMode === 'tablet';

  return (
    <section
      id="featured-tracks"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-labelledby="featured-tracks-heading"
      className="relative overflow-hidden border-t border-white/[0.08] bg-[#080A09] py-20 outline-none sm:py-24"
    >
      {/* Subtle overhead ambient glow (cool steel-blue & warm titanium mist) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[380px] bg-[radial-gradient(ellipse_62%_58%_at_50%_0%,rgba(126,166,224,0.095),rgba(226,204,152,0.035)_46%,transparent_76%)]"
      />

      {/* Centered Editorial Heading */}
      <div className="ix-container relative z-10 text-center">
        <p className="inline-block font-sans text-[11px] font-semibold tracking-[0.18em] text-[#AEDD00] uppercase">
          Main Competitions
        </p>
        <h2
          id="featured-tracks-heading"
          className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F6F8FB] uppercase sm:text-4xl lg:text-[46px] lg:leading-[1.06]"
        >
          Signature Arenas
        </h2>
        <p className="mx-auto mt-3.5 max-w-2xl font-sans text-sm leading-relaxed text-[#A3AEBC] sm:text-base">
          Drag, swipe, or step through our Inter-School and Intra-School tracks—each crafted with
          independent briefs, eligibility criteria, and official registration portals.
        </p>
      </div>

      {/* 3D Overlapping Perspective Stage */}
      <div
        className={`ix-carousel-stage relative mx-auto mt-12 h-[440px] w-full max-w-[1260px] touch-pan-y select-none sm:mt-14 sm:h-[470px] ${
          count <= 1 ? '' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        <div className="ix-carousel-track relative flex h-full w-full items-center justify-center">
          {items.map((item, idx) => {
            const offset = getWrappedOffset(idx, activeIndex, count);
            const absOffset = Math.abs(offset);
            const isActive = offset === 0;
            const isHovered = hoveredIndex === idx;
            const isHoverActive = isHovered && !isDragging;
            const isMovingGlow = isHoverActive && isPointerMoving;

            // Hide distant cards beyond 2 positions from center for clean 5-card depth stack
            if (absOffset > 2) return null;

            const stepX = isMobile ? 54 : isTablet ? 64 : 74;
            const farStepX = isMobile ? 88 : isTablet ? 114 : 136;
            const baseTranslateXPercent = isActive
              ? 0
              : offset < 0
                ? absOffset === 1
                  ? -stepX
                  : -farStepX
                : absOffset === 1
                  ? stepX
                  : farStepX;

            const translateZ = isActive
              ? isHoverActive
                ? 68
                : 54
              : absOffset === 1
                ? isHoverActive
                  ? -76
                  : -96
                : isHoverActive
                  ? -190
                  : -210;
            const translateY = isHoverActive && !prefersReducedMotion ? (isActive ? -6 : -4) : 0;

            const static3DPoise = !prefersReducedMotion && !isCoarsePointer && !isMobile;
            const activeTiltActive = isHoverActive && (tilt.rx !== 0 || tilt.ry !== 0);
            const activeTiltX = static3DPoise
              ? activeTiltActive
                ? tilt.rx
                : 2.5
              : 0;
            const activeTiltY = static3DPoise
              ? activeTiltActive
                ? tilt.ry + dragOffsetPx * 0.04
                : -3.2 + dragOffsetPx * 0.04
              : 0;

            const rotateY = isActive
              ? activeTiltY
              : offset < 0
                ? absOffset === 1
                  ? 20
                  : 30
                : absOffset === 1
                  ? -20
                  : -30;
            const rotateX = isActive ? activeTiltX : static3DPoise ? 2.2 : 0;
            const scale = isActive ? 1 : absOffset === 1 ? 0.84 : 0.69;
            const opacity = isActive
              ? 1
              : absOffset === 1
                ? isMobile
                  ? 0.32
                  : isHoverActive
                    ? 0.90
                    : 0.66
                : isMobile
                  ? 0
                  : isHoverActive
                    ? 0.64
                    : 0.32;
            const blurPx = isActive ? 0 : isHoverActive ? 0 : absOffset === 1 ? 0.7 : 2;
            const zIndex = isActive ? 30 : isHoverActive ? 25 : absOffset === 1 ? 20 : 10;

            const dragFactor = isActive ? 1 : absOffset === 1 ? 0.55 : 0.3;
            const txCalc = `calc(${baseTranslateXPercent}% + ${dragOffsetPx * dragFactor}px)`;

            const cardAccent = getCardAccentById(item.id, idx);
            const registerUrl = `/register?competition=${encodeURIComponent(
              item.linkedCompetitionId
            )}&category=${encodeURIComponent(item.scope)}`;

            const effectiveCardTilt = isActive
              ? { rx: activeTiltX, ry: activeTiltY }
              : { rx: rotateX, ry: Number((rotateY * -0.18).toFixed(2)) };

            return (
              <div
                key={item.id}
                role={isActive ? undefined : 'button'}
                tabIndex={isActive ? undefined : -1}
                aria-hidden={isMobile && absOffset > 1}
                onClick={() => {
                  if (!isActive && Math.abs(draggedDistanceRef.current) < 8) {
                    setActiveIndex(idx);
                    resetHoverAndTilt();
                  }
                }}
                onPointerEnter={(e) => handleCardPointerEnter(e, idx)}
                onPointerMove={(e) => handleCardPointerMove(e, idx, isActive)}
                onPointerLeave={handleCardPointerLeave}
                style={{
                  transform: `translate3d(${txCalc}, ${translateY}px, ${translateZ}px) rotateY(${rotateY}deg) rotateX(${rotateX}deg) scale(${scale})`,
                  transformStyle: 'preserve-3d',
                  opacity,
                  filter: blurPx > 0 ? `blur(${blurPx}px)` : 'none',
                  zIndex,
                  transition: prefersReducedMotion
                    ? 'opacity 200ms ease'
                    : isDragging
                      ? 'none'
                      : isActive && (tilt.rx !== 0 || tilt.ry !== 0)
                        ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease, filter 300ms ease'
                        : 'transform 620ms cubic-bezier(0.16, 1, 0.3, 1), opacity 360ms ease, filter 360ms ease',
                }}
                className={`group absolute flex h-[405px] w-[min(288px,calc(100vw-2.5rem))] flex-col justify-between rounded-[20px] p-6 text-left sm:h-[425px] sm:w-[330px] sm:p-8 ${
                  isActive ? '' : 'cursor-pointer'
                }`}
              >
                <ArchitecturalCardShell
                  highlighted={isHoverActive}
                  moving={isMovingGlow}
                  tilting={isActive && (tilt.rx !== 0 || tilt.ry !== 0)}
                  active={isActive}
                  accent={cardAccent}
                  pointer={pointer}
                  tilt={effectiveCardTilt}
                />

                {/* Matte Editorial Title & Concise Summary */}
                <div
                  style={{
                    transform: static3DPoise
                      ? `translate3d(${Number((effectiveCardTilt.ry * 0.5).toFixed(2))}px, ${Number(
                          (-effectiveCardTilt.rx * 0.42).toFixed(2)
                        )}px, 28px)`
                      : 'translateZ(26px)',
                    transition:
                      isActive && (tilt.rx !== 0 || tilt.ry !== 0)
                        ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)'
                        : 'transform 660ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  className="relative z-10 flex flex-1 flex-col justify-between py-2"
                >
                  <h3
                    className="font-display text-[28px] font-extrabold leading-[1.03] tracking-[-0.03em] text-[#F4F5F2] uppercase sm:text-[32px]"
                    style={{ textShadow: '0 10px 26px rgba(0, 0, 0, 0.65)' }}
                  >
                    {item.officialTitle}
                  </h3>
                  <p className="mt-6 font-sans text-[13.5px] leading-[1.6] text-[#A9AEA9] transition-colors duration-300 group-hover:text-[#D5DAD4] sm:text-sm">
                    {item.shortDescription}
                  </p>
                </div>

                {/* Bottom Action Buttons (highest floating layer) */}
                <div
                  style={{
                    transform: static3DPoise
                      ? `translate3d(${Number((effectiveCardTilt.ry * 0.30).toFixed(2))}px, ${Number(
                          (-effectiveCardTilt.rx * 0.25).toFixed(2)
                        )}px, 36px)`
                      : 'translateZ(30px)',
                    transition:
                      isActive && (tilt.rx !== 0 || tilt.ry !== 0)
                        ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)'
                        : 'transform 660ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                  className="relative z-10 mt-6 space-y-2.5 border-t border-white/[0.08] pt-5"
                >
                  {item.registrationAvailable ? (
                    <Link
                      to={registerUrl}
                      tabIndex={isActive ? 0 : -1}
                      onClick={(e) => {
                        if (!isActive || Math.abs(draggedDistanceRef.current) > 8) {
                          e.preventDefault();
                        }
                      }}
                      className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#F4F5F2] px-5 font-sans text-xs font-semibold tracking-[0.1em] text-[#080A09] uppercase transition-all duration-200 hover:bg-[#AEDD00]"
                    >
                      Register
                    </Link>
                  ) : (
                    <span className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.04] px-5 font-sans text-xs font-semibold tracking-[0.1em] text-[#9BA6B4] uppercase">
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
                    className="inline-flex h-9 w-full items-center justify-center rounded-xl font-sans text-[11px] font-semibold tracking-[0.1em] text-[#A9AEA9] uppercase transition-colors hover:text-white"
                  >
                    Learn More
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Controls: < — — — — — > */}
      <div className="ix-container relative z-20 mt-7 flex flex-col items-center gap-5">
        {count > 1 && (
          <div className="flex items-center justify-center gap-3 sm:gap-5">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous featured competition"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#B8C7D9]/18 bg-[#B8C7D9]/[0.04] text-[#AEB7C2] transition-colors hover:border-[#AEDD00]/75 hover:text-[#AEDD00]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div
              className="flex items-center gap-1"
              role="tablist"
              aria-label="Featured competitions carousel"
            >
              {items.map((item, idx) => {
                const active = idx === activeIndex;
                const dotAccent = getCardAccentById(item.id, idx);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`View ${item.officialTitle}`}
                    onClick={() => {
                      setActiveIndex(idx);
                      resetHoverAndTilt();
                    }}
                    className="inline-flex min-h-[32px] items-center justify-center px-1"
                  >
                    <span
                      style={
                        active
                          ? {
                              backgroundColor: dotAccent.hex,
                              boxShadow: `0 0 10px rgba(${dotAccent.rgb}, 0.55)`,
                            }
                          : undefined
                      }
                      className={`block h-[3px] rounded-full transition-all duration-300 ${
                        active ? 'w-7 sm:w-8' : 'w-3 bg-white/20 hover:bg-white/45 sm:w-3.5'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={goNext}
              aria-label="Next featured competition"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#B8C7D9]/18 bg-[#B8C7D9]/[0.04] text-[#AEB7C2] transition-colors hover:border-[#AEDD00]/75 hover:text-[#AEDD00]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <Link
          to="/competitions"
          className="font-sans text-[11px] font-semibold tracking-[0.12em] text-[#AEB7C2] uppercase transition-colors hover:text-[#AEDD00]"
        >
          View All Competitions &rarr;
        </Link>
      </div>
    </section>
  );
}
