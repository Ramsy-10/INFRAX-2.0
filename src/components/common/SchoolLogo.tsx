import { Building2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isSafeImageUrl } from '../../lib/videoUtils';

interface SchoolLogoProps {
  logoUrl?: string | null;
  schoolName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  surface?: 'dark' | 'clean';
  className?: string;
}

function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !/^(and|of|the|college|school|mv|vidyalaya)$/i.test(w));
  const source = words.length > 0 ? words : name.trim().split(/\s+/).filter(Boolean);
  if (source.length === 0) return 'SC';
  if (source.length === 1) return source[0].slice(0, 2).toUpperCase();
  return `${source[0][0]}${source[1][0]}`.toUpperCase();
}

export function SchoolLogo({
  logoUrl,
  schoolName,
  size = 'sm',
  surface = 'dark',
  className = '',
}: SchoolLogoProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [logoUrl]);

  const trimmed = logoUrl?.trim();
  const safeUrl = trimmed && isSafeImageUrl(trimmed) ? trimmed : null;

  const sizeClasses = {
    xs: 'h-6 w-6 text-[10px] rounded',
    sm: 'h-8 w-8 text-xs rounded-md',
    md: 'h-10 w-10 text-xs rounded-lg',
    lg: 'h-14 w-14 text-sm rounded-xl',
    xl: 'h-16 w-16 text-base rounded-xl',
  }[size];

  const imageSizeClasses = {
    xs: 'h-6 w-6 rounded p-0.5',
    sm: 'h-8 w-8 rounded-md p-0.5',
    md: 'h-10 w-10 rounded-lg p-1',
    lg: 'h-14 w-14 rounded-xl p-1.5',
    xl: 'h-16 w-16 rounded-xl p-1.5',
  }[size];

  const surfaceClasses =
    surface === 'clean'
      ? 'border border-[#F4F5F0]/25 bg-[#F4F5F0] shadow-sm'
      : 'border border-[#F4F5F0]/[0.12] bg-[#080A08] shadow-sm';

  if (safeUrl && !hasError) {
    return (
      <div
        className={`relative inline-flex shrink-0 items-center justify-center ${surfaceClasses} ${imageSizeClasses} ${className}`}
      >
        <img
          src={safeUrl}
          alt={`${schoolName} official logo`}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  const initials = getInitials(schoolName);

  return (
    <div
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center border border-[#AEDD00]/40 bg-[#151715] font-display font-bold tracking-[0.04em] text-[#AEDD00] shadow-sm ${sizeClasses} ${className}`}
    >
      {initials.length > 0 ? initials : <Building2 className="h-4 w-4" />}
    </div>
  );
}
