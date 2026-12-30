import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

export function CustomCursor() {
  const location = useLocation();

  const [isVisible, setIsVisible] = useState(false);
  const [isInteractive, setIsInteractive] = useState(false);
  const [isClicking, setIsClicking] = useState(false);
  const [isOverText, setIsOverText] = useState(false);
  const [isFinePointer, setIsFinePointer] = useState(false);

  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const lastPosRef = useRef({ x: -100, y: -100 });
  const isTouchRef = useRef(false);

  useEffect(() => {
    // Check if pointer is fine (desktop mouse)
    const mediaQuery = window.matchMedia('(pointer: fine)');
    setIsFinePointer(mediaQuery.matches);

    const handlePointerChange = (e: MediaQueryListEvent) => {
      setIsFinePointer(e.matches);
    };
    mediaQuery.addEventListener('change', handlePointerChange);
    return () => mediaQuery.removeEventListener('change', handlePointerChange);
  }, []);

  // Re-evaluate element under cursor upon route navigation
  useEffect(() => {
    setIsClicking(false);
    const { x, y } = lastPosRef.current;
    if (x >= 0 && y >= 0) {
      const target = document.elementFromPoint(x, y) as HTMLElement | null;
      if (target) {
        const isText = Boolean(
          target.closest(
            'input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="color"]), textarea, [contenteditable="true"]'
          )
        );
        setIsOverText(isText);

        const isClickable = Boolean(
          target.closest(
            'a, button, [role="button"], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], input[type="file"], select, summary, label, [tabindex]:not([tabindex="-1"]), .cursor-pointer'
          )
        );
        setIsInteractive(isClickable);
      }
    }
  }, [location.pathname]);

  useEffect(() => {
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMotionQuery.matches) {
      document.body.classList.remove('has-custom-cursor');
      return;
    }

    let mouseX = -100;
    let mouseY = -100;
    let ringX = -100;
    let ringY = -100;
    let hasMoved = false;
    let frameId = 0;

    const checkInteractive = (target: HTMLElement | null): boolean => {
      if (!target) return false;
      if (
        target.closest(
          'a, button, [role="button"], input[type="submit"], input[type="button"], input[type="checkbox"], input[type="radio"], input[type="file"], select, summary, label, [tabindex]:not([tabindex="-1"]), .cursor-pointer'
        )
      ) {
        return true;
      }
      try {
        const cursor = window.getComputedStyle(target).cursor;
        if (cursor === 'pointer') return true;
      } catch {
        // ignore
      }
      return false;
    };

    const checkTextInput = (target: HTMLElement | null): boolean => {
      if (!target) return false;
      return Boolean(
        target.closest(
          'input:not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="color"]), textarea, [contenteditable="true"]'
        )
      );
    };

    const updatePosition = (x: number, y: number, target: HTMLElement | null) => {
      if (isTouchRef.current) return;

      mouseX = x;
      mouseY = y;
      lastPosRef.current = { x, y };

      if (!hasMoved) {
        hasMoved = true;
        ringX = mouseX;
        ringY = mouseY;
      }

      setIsVisible(true);
      if (!document.body.classList.contains('has-custom-cursor')) {
        document.body.classList.add('has-custom-cursor');
      }

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mouseX}px, ${mouseY}px, 0)`;
      }

      const textTarget = checkTextInput(target);
      setIsOverText((prev) => (prev !== textTarget ? textTarget : prev));

      const interactiveTarget = checkInteractive(target);
      setIsInteractive((prev) => (prev !== interactiveTarget ? interactiveTarget : prev));
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        isTouchRef.current = true;
        setIsVisible(false);
        document.body.classList.remove('has-custom-cursor');
        return;
      }
      isTouchRef.current = false;
      updatePosition(e.clientX, e.clientY, e.target as HTMLElement | null);
    };

    const handleMouseMove = (e: MouseEvent) => {
      isTouchRef.current = false;
      updatePosition(e.clientX, e.clientY, e.target as HTMLElement | null);
    };

    const handleTouchStart = () => {
      isTouchRef.current = true;
      setIsVisible(false);
      document.body.classList.remove('has-custom-cursor');
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 0 && !isTouchRef.current) {
        setIsClicking(true);
      }
    };

    const handleMouseUp = () => {
      setIsClicking(false);
    };

    const handleMouseLeave = () => {
      setIsVisible(false);
      setIsClicking(false);
      document.body.classList.remove('has-custom-cursor');
    };

    const handleMouseEnter = () => {
      if (!isTouchRef.current && hasMoved) {
        setIsVisible(true);
        document.body.classList.add('has-custom-cursor');
      }
    };

    const tick = () => {
      ringX += (mouseX - ringX) * 0.25;
      ringY += (mouseY - ringY) * 0.25;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${ringX}px, ${ringY}px, 0)`;
      }

      frameId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true, capture: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true, capture: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('mousedown', handleMouseDown, { passive: true, capture: true });
    window.addEventListener('mouseup', handleMouseUp, { passive: true, capture: true });

    document.addEventListener('mouseleave', handleMouseLeave);
    document.addEventListener('mouseenter', handleMouseEnter);

    frameId = requestAnimationFrame(tick);

    return () => {
      document.body.classList.remove('has-custom-cursor');
      window.removeEventListener('pointermove', handlePointerMove, { capture: true });
      window.removeEventListener('mousemove', handleMouseMove, { capture: true });
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('mousedown', handleMouseDown, { capture: true });
      window.removeEventListener('mouseup', handleMouseUp, { capture: true });
      document.removeEventListener('mouseleave', handleMouseLeave);
      document.removeEventListener('mouseenter', handleMouseEnter);
      cancelAnimationFrame(frameId);
    };
  }, []);

  if (!isFinePointer) {
    return null;
  }

  const shouldShow = isVisible && !isOverText;

  return (
    <div
      aria-hidden="true"
      style={{ pointerEvents: 'none' }}
      className={`pointer-events-none fixed inset-0 z-[999999] select-none transition-opacity duration-150 ${
        shouldShow ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Outer Thin Ring */}
      <div
        ref={ringRef}
        style={{ pointerEvents: 'none', transform: 'translate3d(-100px, -100px, 0)' }}
        className="pointer-events-none fixed top-0 left-0 will-change-transform"
      >
        <div
          style={{ pointerEvents: 'none' }}
          className={`pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-full border transition-all duration-200 ease-out ${
            isInteractive
              ? 'h-9 w-9 border-[#AEDD00]/90 bg-[#AEDD00]/10 shadow-[0_0_16px_rgba(174,221,0,0.28)]'
              : 'h-6 w-6 border-[#AEDD00]/45 bg-transparent'
          } ${isClicking ? 'scale-75 border-[#AEDD00] bg-[#AEDD00]/22' : 'scale-100'}`}
        />
      </div>

      {/* Center Circular Dot */}
      <div
        ref={dotRef}
        style={{ pointerEvents: 'none', transform: 'translate3d(-100px, -100px, 0)' }}
        className="pointer-events-none fixed top-0 left-0 will-change-transform"
      >
        <div
          style={{ pointerEvents: 'none' }}
          className={`pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#AEDD00] shadow-[0_0_8px_rgba(174,221,0,0.85)] transition-all duration-150 ease-out ${
            isInteractive ? 'h-1.5 w-1.5 scale-125' : 'h-1.5 w-1.5 scale-100'
          } ${isClicking ? 'scale-75' : ''}`}
        />
      </div>
    </div>
  );
}
