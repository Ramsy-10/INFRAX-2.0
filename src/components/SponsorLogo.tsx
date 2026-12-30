import { useEffect, useState } from 'react';
import { isSafeImageUrl } from '../lib/videoUtils';
import type { SponsorRecord } from '../types/infrax';

interface SponsorLogoProps {
  sponsor: SponsorRecord;
  className?: string;
  isMain?: boolean;
}

export function SponsorLogo({ sponsor, className = '', isMain = false }: SponsorLogoProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [sponsor.logoUrl]);

  const trimmed = sponsor.logoUrl?.trim();
  const resolvedUrl = trimmed && isSafeImageUrl(trimmed) ? trimmed : null;

  if (resolvedUrl && !imgError) {
    const useLightPlate = sponsor.logoSurface === 'light';

    return (
      <div
        className={`inline-flex items-center justify-center transition-transform duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none ${
          useLightPlate
            ? isMain
              ? 'rounded-sm bg-white/95 px-7 py-4'
              : 'rounded-sm bg-white/95 px-5 py-3'
            : ''
        } ${className}`}
      >
        <img
          src={resolvedUrl}
          alt={`${sponsor.name} logo`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`w-auto max-w-full object-contain select-none ${
            isMain
              ? 'max-h-20 sm:max-h-24 md:max-h-28'
              : 'max-h-12 sm:max-h-14'
          }`}
        />
      </div>
    );
  }

  // Minimal typographic fallback when no logo image is uploaded yet or image fails to load
  const initials = sponsor.name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 3)
    .join('')
    .toUpperCase();

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div
        className={`flex items-center justify-center rounded-lg border border-[#AEDD00]/35 bg-[#151719] font-display font-semibold text-[#AEDD00] ${
          isMain ? 'h-14 w-14 text-lg' : 'h-11 w-11 text-xs'
        }`}
      >
        {initials || 'IX'}
      </div>
      <div className="flex flex-col text-left">
        <span
          className={`font-display font-semibold tracking-tight text-white ${
            isMain ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
          }`}
        >
          {sponsor.name}
        </span>
        <span className="ix-kicker mt-0.5 text-[#85898C]">
          {sponsor.category}
        </span>
      </div>
    </div>
  );
}
