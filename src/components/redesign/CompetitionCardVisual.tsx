import { Code2, Film, Layers, MessageSquare, Palette, Presentation, Scissors, Zap } from 'lucide-react';
import type { BrandedCompetitionRecord } from '../../config/competitionBrands';

interface CompetitionCardVisualProps {
  competition: BrandedCompetitionRecord;
}

/**
 * Returns the minimal track icon used beside each competition title (matching reference).
 */
export function getCompetitionTrackIcon(linkedCompetitionId: string) {
  switch (linkedCompetitionId) {
    case 'graphic-design':
      return Palette;
    case 'short-film':
      return Film;
    case 'ict-quiz':
      return Zap;
    case 'debate':
      return MessageSquare;
    case 'presentation-design':
      return Presentation;
    case 'web-design':
      return Code2;
    case 'video-editing':
      return Scissors;
    default:
      return Layers;
  }
}

/**
 * Dedicated illuminated architectural visual stage per competition track.
 * Inspired by the layered dark-UI light-beam compositions in the reference image,
 * adapted strictly to InfraX's obsidian / graphite / metallic / #AEDD00 palette.
 */
export function CompetitionCardVisual({ competition }: CompetitionCardVisualProps) {
  const { linkedCompetitionId, scope } = competition;
  const isInter = scope === 'Inter-School';

  // Restrained internal beam palette per track (graphite/steel/lime/cool-slate)
  const beamColor =
    linkedCompetitionId === 'graphic-design'
      ? isInter
        ? 'rgba(174, 221, 0, 0.30)'
        : 'rgba(214, 226, 206, 0.24)'
      : linkedCompetitionId === 'short-film'
        ? 'rgba(196, 205, 222, 0.24)'
        : linkedCompetitionId === 'ict-quiz'
          ? 'rgba(174, 221, 0, 0.28)'
          : linkedCompetitionId === 'debate'
            ? 'rgba(148, 178, 198, 0.24)'
            : linkedCompetitionId === 'presentation-design'
              ? 'rgba(186, 200, 175, 0.24)'
              : linkedCompetitionId === 'web-design'
                ? 'rgba(174, 221, 0, 0.26)'
                : 'rgba(164, 184, 192, 0.24)';

  return (
    <div className="relative h-[186px] w-full overflow-hidden rounded-t-[20px] bg-[#080A09]">
      {/* Subtle architectural micro-grid */}
      <div
        aria-hidden="true"
        className="ix-card-grid-overlay pointer-events-none absolute inset-0 opacity-45"
      />

      {/* Directional volumetric light beam behind floating UI composition */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          opacity: 0.78,
          background: `radial-gradient(ellipse 68% 58% at ${isInter ? '46%' : '54%'} 42%, ${beamColor} 0%, rgba(8,10,9,0) 72%)`,
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-1/2 h-44 w-24 -translate-x-1/2 rotate-[26deg] blur-2xl transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-[-35%] group-hover:rotate-[18deg]"
        style={{ background: beamColor }}
      />

      {/* Bottom fade into card body */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0D100F] to-transparent"
      />

      {/* Track-specific minimal layered composition */}
      <div className="relative z-10 flex h-full w-full items-center justify-center p-5">
        {linkedCompetitionId === 'graphic-design' && (
          <div className="relative w-full max-w-[205px]">
            {/* Background artboard layer */}
            <div className="mx-auto w-[86%] rounded-xl border border-white/[0.08] bg-[#101412]/70 p-2.5 opacity-60 transition-transform duration-500 group-hover:-translate-y-1">
              <div className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm bg-white/15" />
                <span className="h-1.5 w-16 rounded-full bg-white/10" />
              </div>
            </div>
            {/* Primary highlighted canvas panel */}
            <div className="relative -mt-1.5 rounded-xl border border-white/16 bg-[#131715]/92 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.75)] transition-transform duration-500 group-hover:scale-[1.03]">
              <div className="flex items-center justify-between">
                <span className="font-sans text-[10px] font-semibold tracking-[0.12em] text-white/90 uppercase">
                  {isInter ? 'Canvas A' : 'Studio B'}
                </span>
                <span className="rounded bg-[#AEDD00]/16 px-1.5 py-0.5 font-sans text-[9px] font-semibold text-[#AEDD00] uppercase">
                  Active
                </span>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <div className="h-9 flex-1 rounded-lg border border-white/10 bg-gradient-to-br from-[#232A24] to-[#0E1110]" />
                <div className="flex flex-col gap-1.5">
                  <span className="h-2 w-8 rounded-full bg-[#AEDD00]/80" />
                  <span className="h-2 w-6 rounded-full bg-white/25" />
                  <span className="h-2 w-8 rounded-full bg-white/12" />
                </div>
              </div>
              {/* Selection anchor nodes */}
              <span className="absolute -top-1 -left-1 h-2 w-2 rounded-[2px] border border-[#AEDD00] bg-[#080A09]" />
              <span className="absolute -top-1 -right-1 h-2 w-2 rounded-[2px] border border-[#AEDD00] bg-[#080A09]" />
              <span className="absolute -bottom-1 -left-1 h-2 w-2 rounded-[2px] border border-[#AEDD00] bg-[#080A09]" />
              <span className="absolute -right-1 -bottom-1 h-2 w-2 rounded-[2px] border border-[#AEDD00] bg-[#080A09]" />
            </div>
          </div>
        )}

        {linkedCompetitionId === 'short-film' && (
          <div className="relative w-full max-w-[210px] rounded-xl border border-white/15 bg-[#111514]/92 p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.75)] transition-transform duration-500 group-hover:scale-[1.03]">
            <div className="flex items-center justify-between text-[9px] font-semibold tracking-[0.12em] text-[#9BA398] uppercase">
              <span>REC · 24FPS</span>
              <span className="text-[#AEDD00] tabular-nums">02:00 MAX</span>
            </div>
            <div className="relative mt-2.5 flex h-16 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0A0D0C]">
              <div className="h-9 w-9 rounded-full border border-white/25 p-1.5">
                <div className="h-full w-full rounded-full border border-[#AEDD00]/75 bg-[#AEDD00]/10" />
              </div>
              {/* Viewfinder corners */}
              <span className="absolute top-1.5 left-1.5 h-2.5 w-2.5 border-t border-l border-white/35" />
              <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 border-t border-r border-white/35" />
              <span className="absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b border-l border-white/35" />
              <span className="absolute right-1.5 bottom-1.5 h-2.5 w-2.5 border-r border-b border-white/35" />
            </div>
            <div className="mt-2.5 flex gap-1">
              <span className="h-1.5 flex-[2] rounded-full bg-white/22" />
              <span className="h-1.5 flex-[1.4] rounded-full bg-[#AEDD00]/70" />
              <span className="h-1.5 flex-[1] rounded-full bg-white/12" />
            </div>
          </div>
        )}

        {linkedCompetitionId === 'ict-quiz' && (
          <div className="relative w-full max-w-[205px] space-y-2">
            <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#101413]/75 px-3 py-2 opacity-65">
              <span className="font-sans text-[10px] text-[#9BA398]">Round 01</span>
              <span className="h-1.5 w-12 rounded-full bg-white/20" />
            </div>
            <div className="flex items-center justify-between rounded-xl border border-[#AEDD00]/45 bg-[#141916]/95 px-3.5 py-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.75)] transition-transform duration-500 group-hover:scale-[1.03]">
              <div>
                <p className="font-sans text-[10px] font-semibold text-white uppercase">
                  Team Squad · 05
                </p>
                <p className="mt-0.5 text-[9px] text-[#9BA398]">Rapid Logic Matrix</p>
              </div>
              <span className="font-display text-sm font-bold text-[#AEDD00] tabular-nums">
                Q·12
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#101413]/75 px-3 py-2 opacity-55">
              <span className="font-sans text-[10px] text-[#9BA398]">Final Stage</span>
              <span className="h-1.5 w-10 rounded-full bg-white/15" />
            </div>
          </div>
        )}

        {linkedCompetitionId === 'debate' && (
          <div className="relative flex w-full max-w-[215px] items-center justify-center gap-2.5">
            <div className="w-[46%] rounded-xl border border-white/12 bg-[#121615]/88 p-3 transition-transform duration-500 group-hover:-translate-x-0.5">
              <span className="text-[9px] font-semibold tracking-[0.12em] text-[#9BA398] uppercase">
                Prop.
              </span>
              <div className="mt-2 space-y-1.5">
                <span className="block h-1.5 w-full rounded-full bg-white/28" />
                <span className="block h-1.5 w-4/5 rounded-full bg-white/14" />
                <span className="block h-1.5 w-3/5 rounded-full bg-white/10" />
              </div>
            </div>
            <span className="h-12 w-px bg-gradient-to-b from-transparent via-[#AEDD00]/70 to-transparent" />
            <div className="w-[46%] rounded-xl border border-[#AEDD00]/40 bg-[#141916]/95 p-3 shadow-[0_12px_28px_rgba(0,0,0,0.7)] transition-transform duration-500 group-hover:translate-x-0.5">
              <span className="text-[9px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                Rebuttal
              </span>
              <div className="mt-2 space-y-1.5">
                <span className="block h-1.5 w-full rounded-full bg-[#AEDD00]/70" />
                <span className="block h-1.5 w-3/4 rounded-full bg-white/25" />
                <span className="block h-1.5 w-4/5 rounded-full bg-white/12" />
              </div>
            </div>
          </div>
        )}

        {linkedCompetitionId === 'presentation-design' && (
          <div className="relative h-[106px] w-full max-w-[205px]">
            <div className="absolute top-0 left-2 h-[74px] w-[78%] rounded-xl border border-white/[0.08] bg-[#101413]/75 transition-transform duration-500 group-hover:-translate-x-1" />
            <div className="absolute top-3.5 left-5 h-[80px] w-[82%] rounded-xl border border-white/14 bg-[#141917]/95 p-3.5 shadow-[0_16px_34px_rgba(0,0,0,0.8)] transition-transform duration-500 group-hover:translate-x-1 group-hover:-translate-y-0.5">
              <div className="flex items-center justify-between">
                <span className="h-2 w-12 rounded-full bg-white/35" />
                <span className="font-display text-[9px] font-bold text-[#AEDD00] tabular-nums">
                  01 / 10
                </span>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <span className="col-span-2 h-8 rounded-md border border-white/10 bg-white/[0.04]" />
                <span className="h-8 rounded-md bg-[#AEDD00]/22" />
              </div>
            </div>
          </div>
        )}

        {linkedCompetitionId === 'web-design' && (
          <div className="relative w-full max-w-[210px] rounded-xl border border-white/16 bg-[#111514]/94 p-3 shadow-[0_14px_34px_rgba(0,0,0,0.75)] transition-transform duration-500 group-hover:scale-[1.03]">
            <div className="flex items-center gap-1.5 border-b border-white/[0.08] pb-2">
              <span className="h-1.5 w-1.5 rounded-full bg-white/25" />
              <span className="h-1.5 w-1.5 rounded-full bg-white/25" />
              <span className="h-1.5 w-1.5 rounded-full bg-[#AEDD00]/80" />
              <span className="ml-2 h-1.5 w-20 rounded-full bg-white/10" />
            </div>
            <div className="mt-2.5 grid grid-cols-12 gap-1.5">
              <div className="col-span-7 h-14 rounded-md border border-white/[0.08] bg-[#181D1B] p-2">
                <span className="block h-2 w-10 rounded-full bg-[#AEDD00]/80" />
                <span className="mt-1.5 block h-1.5 w-full rounded-full bg-white/20" />
                <span className="mt-1 block h-1.5 w-4/5 rounded-full bg-white/12" />
              </div>
              <div className="col-span-5 flex flex-col gap-1.5">
                <span className="h-6 rounded-md border border-white/[0.08] bg-white/[0.04]" />
                <span className="h-6 rounded-md border border-white/[0.08] bg-white/[0.03]" />
              </div>
            </div>
          </div>
        )}

        {linkedCompetitionId === 'video-editing' && (
          <div className="relative w-full max-w-[210px] rounded-xl border border-white/16 bg-[#111514]/94 p-3 shadow-[0_14px_34px_rgba(0,0,0,0.75)] transition-transform duration-500 group-hover:scale-[1.03]">
            {/* Timeline scrubber playhead */}
            <div className="relative space-y-2 py-1">
              <div className="flex gap-1">
                <span className="h-5 flex-[1.5] rounded bg-white/14" />
                <span className="h-5 flex-[2.2] rounded border border-[#AEDD00]/45 bg-[#AEDD00]/22" />
                <span className="h-5 flex-[1] rounded bg-white/10" />
              </div>
              <div className="flex gap-1">
                <span className="h-4 flex-[2.4] rounded bg-white/10" />
                <span className="h-4 flex-[1.8] rounded bg-white/18" />
              </div>
              <div className="flex items-end gap-[3px] pt-1">
                {[45, 70, 35, 90, 60, 80, 40, 65, 95, 50, 72, 38, 60, 85].map((h, i) => (
                  <span
                    key={i}
                    className={`w-1 flex-1 rounded-full ${
                      i >= 5 && i <= 8 ? 'bg-[#AEDD00]/75' : 'bg-white/20'
                    }`}
                    style={{ height: `${Math.max(4, Math.round(h * 0.16))}px` }}
                  />
                ))}
              </div>
              {/* Vertical playhead line */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 bottom-0 left-[54%] w-px bg-[#AEDD00]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
