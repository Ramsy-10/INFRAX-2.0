import { useEffect, useRef, useState, type PointerEvent } from 'react';

interface UseCardTiltOptions {
  /** Maximum additional rotation around the X axis in degrees when tracking mouse. */
  maxRotateX?: number;
  /** Maximum additional rotation around the Y axis in degrees when tracking mouse. */
  maxRotateY?: number;
  /** Subtle poised 3D floating angle on X axis at rest on desktop (degrees). */
  restRotateX?: number;
  /** Subtle poised 3D floating angle on Y axis at rest on desktop (degrees). */
  restRotateY?: number;
  /** Subtle lift on hover in px (default 10). */
  hoverLiftPx?: number;
  /** Perspective distance in px (default 1150). */
  perspectivePx?: number;
}

export interface CardTiltState {
  cardRef: React.RefObject<HTMLElement | null>;
  isHovered: boolean;
  isTilting: boolean;
  isMovingGlow: boolean;
  isPressed: boolean;
  tilt: { rx: number; ry: number };
  pointer: { x: number; y: number };
  prefersReducedMotion: boolean;
  isCoarsePointer: boolean;
  cardTransform: string;
  cardTransition: string;
  handlers: {
    onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
  };
}

/**
 * Shared, accessible pointer-tracking 3D floating-panel hook across InfraX 2027 cards.
 * - Provides a subtle, physical resting 3D float poise on desktop mouse devices.
 * - Smoothly tracks cursor position at 60fps via requestAnimationFrame.
 * - Uses static depth (zero tilt distortion) on touch devices and when prefers-reduced-motion is set.
 */
export function useCardTilt(options: UseCardTiltOptions = {}): CardTiltState {
  const {
    maxRotateX = 7.5,
    maxRotateY = 8.5,
    restRotateX = 2.6,
    restRotateY = -3.4,
    hoverLiftPx = 10,
    perspectivePx = 1150,
  } = options;

  const cardRef = useRef<HTMLElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const decayTimerRef = useRef<number | null>(null);

  const [isHovered, setIsHovered] = useState(false);
  const [isTilting, setIsTilting] = useState(false);
  const [isPointerMoving, setIsPointerMoving] = useState(false);
  const [isPressed, setIsPressed] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [pointer, setPointer] = useState({ x: 38, y: 24 });

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [isCoarsePointer, setIsCoarsePointer] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(hover: none), (pointer: coarse)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQuery = window.matchMedia('(hover: none), (pointer: coarse)');

    const onMotionChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(event.matches);
      if (event.matches) {
        setTilt({ rx: 0, ry: 0 });
        setIsTilting(false);
      }
    };
    const onPointerChange = (event: MediaQueryListEvent) => {
      setIsCoarsePointer(event.matches);
      if (event.matches) {
        setTilt({ rx: 0, ry: 0 });
        setIsTilting(false);
        setIsHovered(false);
      }
    };

    motionQuery.addEventListener('change', onMotionChange);
    pointerQuery.addEventListener('change', onPointerChange);
    return () => {
      motionQuery.removeEventListener('change', onMotionChange);
      pointerQuery.removeEventListener('change', onPointerChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (decayTimerRef.current !== null) {
        window.clearTimeout(decayTimerRef.current);
      }
    };
  }, []);

  const resetAll = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (decayTimerRef.current !== null) {
      window.clearTimeout(decayTimerRef.current);
      decayTimerRef.current = null;
    }
    setIsHovered(false);
    setIsTilting(false);
    setIsPointerMoving(false);
    setIsPressed(false);
    setTilt({ rx: 0, ry: 0 });
  };

  const onPointerEnter = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch' || isCoarsePointer) return;
    setIsHovered(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch' || isCoarsePointer) return;
    setIsHovered(true);

    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));

    const nextRx = prefersReducedMotion
      ? 0
      : Number(((0.5 - py) * maxRotateX * 2).toFixed(2));
    const nextRy = prefersReducedMotion
      ? 0
      : Number(((px - 0.5) * maxRotateY * 2).toFixed(2));
    const nextX = Number((px * 100).toFixed(1));
    const nextY = Number((py * 100).toFixed(1));

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
    }

    rafRef.current = window.requestAnimationFrame(() => {
      setTilt({ rx: nextRx, ry: nextRy });
      setPointer({ x: nextX, y: nextY });
      if (!prefersReducedMotion) {
        setIsTilting(true);
      }
      setIsPointerMoving(true);
    });

    if (decayTimerRef.current !== null) {
      window.clearTimeout(decayTimerRef.current);
    }
    decayTimerRef.current = window.setTimeout(() => {
      setIsPointerMoving(false);
    }, 340);
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch' || isCoarsePointer) {
      setIsPressed(true);
    }
  };

  const onPointerUp = () => {
    setIsPressed(false);
  };

  const isMovingGlow = isHovered && isPointerMoving;
  const effectiveTilt = prefersReducedMotion || isCoarsePointer
    ? { rx: 0, ry: 0 }
    : isTilting
      ? tilt
      : { rx: restRotateX, ry: restRotateY };

  const cardTransform = prefersReducedMotion
    ? 'translate3d(0, 0, 0)'
    : isCoarsePointer
      ? isPressed
        ? 'translate3d(0, 1px, 0) scale(0.988)'
        : 'translate3d(0, 0, 0)'
      : isTilting
        ? `perspective(${perspectivePx}px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translate3d(0, -${hoverLiftPx}px, 24px)`
        : isHovered
          ? `perspective(${perspectivePx}px) rotateX(${(restRotateX * 0.45).toFixed(2)}deg) rotateY(${(
              restRotateY * 0.45
            ).toFixed(2)}deg) translate3d(0, -${Math.max(5, hoverLiftPx - 3)}px, 16px)`
          : `perspective(${perspectivePx}px) rotateX(${restRotateX}deg) rotateY(${restRotateY}deg) translate3d(0, 0, 6px)`;

  const cardTransition = prefersReducedMotion
    ? 'none'
    : isTilting
      ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)'
      : 'transform 660ms cubic-bezier(0.16, 1, 0.3, 1)';

  return {
    cardRef,
    isHovered,
    isTilting,
    isMovingGlow,
    isPressed,
    tilt: effectiveTilt,
    pointer,
    prefersReducedMotion,
    isCoarsePointer,
    cardTransform,
    cardTransition,
    handlers: {
      onPointerEnter,
      onPointerMove,
      onPointerLeave: resetAll,
      onPointerDown,
      onPointerUp,
      onPointerCancel: resetAll,
    },
  };
}
