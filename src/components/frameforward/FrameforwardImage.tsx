import { Camera } from 'lucide-react';
import { useEffect, useState } from 'react';
import { resolveFrameforwardMediaUrl } from '../../lib/frameforwardFirestore';

interface FrameforwardImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function FrameforwardImage({
  src,
  alt,
  className = 'h-full w-full object-cover',
  fallbackLabel = 'FRAMEFORWARD · InfraX 2027',
}: FrameforwardImageProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);

    if (!src || !src.trim()) {
      setResolvedUrl(null);
      return;
    }

    if (!src.startsWith('frameforward-media://')) {
      setResolvedUrl(src);
      return;
    }

    void resolveFrameforwardMediaUrl(src).then((url) => {
      if (!cancelled) {
        setResolvedUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!resolvedUrl || failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-[#0F110F] px-6 text-center text-[#92978F]">
        <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#F4F5F0]/12 bg-[#151715] text-[#AEDD00]">
          <Camera className="h-5 w-5" />
        </div>
        <span className="font-sans text-xs font-medium tracking-wide text-[#92978F]">
          {fallbackLabel}
        </span>
      </div>
    );
  }

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
