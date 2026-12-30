import { useEffect, useState } from 'react';

const SESSION_LOADED_KEY = 'infrax_session_loaded_v1';

export function LoadingScreen() {
  const [shouldRender, setShouldRender] = useState(() => {
    try {
      return !sessionStorage.getItem(SESSION_LOADED_KEY);
    } catch {
      return true;
    }
  });
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!shouldRender) return;

    try {
      sessionStorage.setItem(SESSION_LOADED_KEY, 'true');
    } catch {
      // ignore
    }

    let mounted = true;
    const timer = setTimeout(() => {
      if (mounted) setIsReady(true);
    }, 350);

    const fadeTimer = setTimeout(() => {
      if (mounted) setShouldRender(false);
    }, 850);

    return () => {
      mounted = false;
      clearTimeout(timer);
      clearTimeout(fadeTimer);
    };
  }, [shouldRender]);

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading InfraX 2027"
      className={`fixed inset-0 z-[99999] flex flex-col items-center justify-center bg-[#080A08] select-none transition-opacity duration-500 ease-out ${
        isReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center justify-center text-center px-4">
        {/* Transparent InfraX Logo */}
        <img
          src="/assets/infrax-logo.svg"
          alt="InfraX"
          className="h-10 w-36 object-contain object-center sm:h-12 sm:w-44 mb-6"
        />

        {/* Minimal Animated Lime Progress Line */}
        <div className="relative h-0.5 w-48 sm:w-56 overflow-hidden rounded-full bg-[#F4F5F0]/10">
          <div className="absolute inset-y-0 left-0 w-full bg-[#AEDD00] animate-[loadingLine_0.8s_cubic-bezier(0.16,1,0.3,1)_infinite]" />
        </div>

        <p className="mt-4 font-sans text-xs font-medium uppercase tracking-[0.14em] text-[#92978F]">
          Loading Experience...
        </p>
      </div>

      <style>{`
        @keyframes loadingLine {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(0%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
    </div>
  );
}
