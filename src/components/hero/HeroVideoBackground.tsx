import { useEffect, useRef, useState } from 'react';

export const DEFAULT_HERO_VIDEO_URL =
  'https://infrax.kegallebandaranayakans.lk/assets/videos/infrax-hero.mp4';
export const DEFAULT_HERO_POSTER_URL = '/assets/aistudio/image_8e934473.png';

interface HeroVideoBackgroundProps {
  /** Swap this URL later with a higher-resolution video without changing this component */
  videoSrc?: string;
  /** Optional WebM source for higher-efficiency delivery when available */
  webmSrc?: string;
  /** Fallback poster shown while video loads or if playback fails */
  posterSrc?: string;
  /** Normalized pointer coordinates (0–100%) inside the hero for subtle ambient glow */
  pointer?: { x: number; y: number; active: boolean };
  className?: string;
}

export function HeroVideoBackground({
  videoSrc = DEFAULT_HERO_VIDEO_URL,
  webmSrc,
  posterSrc = DEFAULT_HERO_POSTER_URL,
  pointer,
  className = '',
}: HeroVideoBackgroundProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hasVideoError, setHasVideoError] = useState(false);

  useEffect(() => {
    setHasVideoError(false);
  }, [videoSrc, webmSrc]);

  const attemptPlay = (videoEl: HTMLVideoElement | null) => {
    if (!videoEl) return;
    videoEl.defaultMuted = true;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute('muted', '');
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');

    if (videoEl.paused) {
      const playPromise = videoEl.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // Gracefully keep poster/frame visible if browser blocks immediate autoplay
        });
      }
    }
  };

  useEffect(() => {
    if (hasVideoError) return;
    attemptPlay(videoRef.current);
  }, [hasVideoError, videoSrc]);

  const glowX = pointer?.x ?? 50;
  const glowY = pointer?.y ?? 45;
  const glowVisible = Boolean(pointer?.active);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-0 h-full w-full overflow-hidden bg-[#080A09] ${className}`}
    >
      {!hasVideoError ? (
        <video
          ref={videoRef}
          className="block h-full w-full object-cover object-center"
          poster={posterSrc}
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          onCanPlay={(e) => attemptPlay(e.currentTarget)}
          onLoadedMetadata={(e) => attemptPlay(e.currentTarget)}
          onError={() => setHasVideoError(true)}
        >
          {webmSrc && <source src={webmSrc} type="video/webm" />}
          <source
            src={videoSrc}
            type="video/mp4"
            onError={() => setHasVideoError(true)}
          />
        </video>
      ) : (
        <img
          src={posterSrc}
          alt=""
          loading="eager"
          decoding="async"
          className="block h-full w-full object-cover object-center"
        />
      )}

      {/* Subtle dark atmospheric gradient scrim — preserves crisp moving video around text */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_74%_62%_at_50%_48%,rgba(8,10,9,0.50)_0%,rgba(8,10,9,0.34)_48%,rgba(8,10,9,0.72)_100%)]" />
      <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-[#080A09]/85 via-[#080A09]/35 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#080A09] via-[#080A09]/65 to-transparent" />

      {/* Restrained cursor-responsive lime ambient light (desktop fine pointers only) */}
      <div
        className="absolute inset-0 transition-opacity duration-500 ease-out"
        style={{
          opacity: glowVisible ? 1 : 0,
          background: `radial-gradient(520px circle at ${glowX}% ${glowY}%, rgba(174, 221, 0, 0.11) 0%, rgba(174, 221, 0, 0.035) 36%, transparent 68%)`,
        }}
      />
    </div>
  );
}
