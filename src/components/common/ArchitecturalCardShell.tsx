export interface CardAccentColor {
  name: string;
  hex: string;
  rgb: string;
}

/**
 * Curated per-card accent palette for interactive backlight halos, rim speculars, and reflections.
 * Inactive panels stay deep matte charcoal/obsidian; accent hues illuminate cleanly on interaction.
 */
export const CARD_ACCENT_PALETTE: readonly CardAccentColor[] = [
  { name: 'Electric Lime', hex: '#AEDD00', rgb: '174, 221, 0' },
  { name: 'Cyan', hex: '#22D3EE', rgb: '34, 211, 238' },
  { name: 'Violet', hex: '#A78BFA', rgb: '167, 139, 250' },
  { name: 'Warm Orange', hex: '#FB923C', rgb: '251, 146, 60' },
  { name: 'Electric Blue', hex: '#3B82F6', rgb: '59, 130, 246' },
  { name: 'Magenta', hex: '#E879F9', rgb: '232, 121, 249' },
  { name: 'Emerald', hex: '#34D399', rgb: '52, 211, 153' },
  { name: 'Rose', hex: '#FB7185', rgb: '251, 113, 133' },
  { name: 'Amber Gold', hex: '#FBBF24', rgb: '251, 191, 36' },
  { name: 'Indigo', hex: '#818CF8', rgb: '129, 140, 248' },
] as const;

export const DEFAULT_CARD_ACCENT: CardAccentColor = CARD_ACCENT_PALETTE[0];

/** Returns a stable distinct accent colour for a card based on its list index. */
export function getCardAccentByIndex(index: number): CardAccentColor {
  const safeIdx =
    ((Math.floor(index) % CARD_ACCENT_PALETTE.length) + CARD_ACCENT_PALETTE.length) %
    CARD_ACCENT_PALETTE.length;
  return CARD_ACCENT_PALETTE[safeIdx];
}

/** Returns a deterministic accent colour for a given stable card ID/key. */
export function getCardAccentByKey(key: string): CardAccentColor {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return CARD_ACCENT_PALETTE[hash % CARD_ACCENT_PALETTE.length];
}

/**
 * Fixed per-card accent mapping ensuring all 8 competitions and 2 workshops each own
 * a unique, non-repeating hover accent colour consistently across the entire site.
 */
const CARD_ACCENT_BY_ID: Readonly<Record<string, number>> = {
  'inter-graphic-design': 0, // Electric Lime
  'inter-short-film': 1, // Cyan
  'inter-ict-quiz': 2, // Violet
  'inter-debate': 3, // Warm Orange
  'intra-graphic-design': 4, // Electric Blue
  'intra-presentation-design': 5, // Magenta
  'intra-web-design': 6, // Emerald
  'intra-video-editing': 7, // Rose
  'photography-workshop': 8, // Amber Gold
  'web-design-workshop': 9, // Indigo
};

/** Returns the card's consistent assigned accent colour by ID, falling back to index or key hash. */
export function getCardAccentById(id: string, fallbackIndex?: number): CardAccentColor {
  const mappedIndex = CARD_ACCENT_BY_ID[id];
  if (mappedIndex !== undefined) {
    return CARD_ACCENT_PALETTE[mappedIndex];
  }
  if (fallbackIndex !== undefined) {
    return getCardAccentByIndex(fallbackIndex);
  }
  return getCardAccentByKey(id);
}

/**
 * Single source of truth for the matte anodized 3D Floating Slab surface system
 * inspired directly by the monolithic floating deck reference:
 * - Matte charcoal face with fine bead-blasted micro-grain
 * - Visible machined 3D extruded slab thickness
 * - Crisp top-edge directional chamfer highlight
 * - Detached volumetric floating contact shadow & ambient backlight bloom
 */
export const INFRAX_CARD_TOKENS = {
  surfaceGradient:
    'linear-gradient(154deg, #252729 0%, #191B1D 38%, #101113 78%, #0B0C0D 100%)',
  surfaceGradientActive:
    'linear-gradient(154deg, #2A2D30 0%, #1D1F22 38%, #121416 78%, #0D0E10 100%)',
  borderRest: 'rgba(255, 255, 255, 0.12)',
  borderActive: 'rgba(255, 255, 255, 0.19)',
  shadowRest:
    '0 32px 62px -14px rgba(0,0,0,0.92), 0 14px 28px -10px rgba(0,0,0,0.78), inset 0 1px 0 rgba(255,255,255,0.20), inset 1px 0 0 rgba(255,255,255,0.07), inset 0 -1px 0 rgba(0,0,0,0.85)',
  shadowActive:
    '0 40px 76px -14px rgba(0,0,0,0.95), 0 18px 34px -10px rgba(0,0,0,0.82), inset 0 1px 0 rgba(255,255,255,0.26), inset 1px 0 0 rgba(255,255,255,0.09), inset 0 -1px 0 rgba(0,0,0,0.88)',
} as const;

export function getCardBorderColor(options: {
  highlighted: boolean;
  moving: boolean;
  active?: boolean;
  accent?: CardAccentColor;
}): string {
  const rgb = (options.accent ?? DEFAULT_CARD_ACCENT).rgb;
  if (options.highlighted) {
    return options.moving ? `rgba(${rgb}, 0.72)` : `rgba(${rgb}, 0.54)`;
  }
  return options.active ? INFRAX_CARD_TOKENS.borderActive : INFRAX_CARD_TOKENS.borderRest;
}

export function getCardBoxShadow(options: {
  highlighted: boolean;
  moving: boolean;
  active?: boolean;
  accent?: CardAccentColor;
  tilt?: { rx: number; ry: number };
}): string {
  const rgb = (options.accent ?? DEFAULT_CARD_ACCENT).rgb;
  const rx = options.tilt?.rx ?? 0;
  const ry = options.tilt?.ry ?? 0;
  const sx = Number((-ry * 1.6).toFixed(1));
  const sy = Number((32 + rx * 1.5).toFixed(1));

  if (options.highlighted) {
    return options.moving
      ? `${sx}px ${sy + 8}px 82px -10px rgba(0,0,0,0.96), 0 0 34px rgba(${rgb},0.22), inset 0 1px 0 rgba(${rgb},0.56), inset 1px 0 0 rgba(255,255,255,0.12), inset 0 -1px 0 rgba(0,0,0,0.88)`
      : `${sx}px ${sy + 5}px 74px -10px rgba(0,0,0,0.94), 0 0 26px rgba(${rgb},0.16), inset 0 1px 0 rgba(${rgb},0.42), inset 1px 0 0 rgba(255,255,255,0.10), inset 0 -1px 0 rgba(0,0,0,0.86)`;
  }
  return options.active ? INFRAX_CARD_TOKENS.shadowActive : INFRAX_CARD_TOKENS.shadowRest;
}

interface ArchitecturalCardShellProps {
  highlighted: boolean;
  moving: boolean;
  tilting: boolean;
  active?: boolean;
  accent?: CardAccentColor;
  pointer: { x: number; y: number };
  /** Current 3D tilt angles (degrees) driving cast shadow, slab edge thickness, and lighting angle. */
  tilt?: { rx: number; ry: number };
}

/**
 * Tactile 3D Floating Matte Slab rendered behind foreground content.
 * Recreates the physical slab geometry, extruded thickness lip, subtle micro-grain matte finish,
 * soft backlight aura, and detached volumetric shadow from the InfraX 3D reference.
 */
const MATTE_GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

export function ArchitecturalCardShell({
  highlighted,
  moving,
  tilting,
  active = false,
  accent = DEFAULT_CARD_ACCENT,
  pointer,
  tilt = { rx: 0, ry: 0 },
}: ArchitecturalCardShellProps) {
  const rgb = accent.rgb;
  const borderColor = getCardBorderColor({ highlighted, moving, active, accent });
  const boxShadow = getCardBoxShadow({ highlighted, moving, active, accent, tilt });

  // Directional physics offsets derived from live slab tilt (restrained & grounded)
  const shadowX = Number((-tilt.ry * 2.5).toFixed(2));
  const shadowY = Number((22 + tilt.rx * 2.2).toFixed(2));

  // Tangible extruded slab thickness bevel (shifts gently to expose edge mass cleanly)
  const edgeX = Number((tilt.ry < 0 ? -3.5 + tilt.ry * 0.45 : -2.5 - tilt.ry * 0.35).toFixed(2));
  const edgeY = Number((4.5 + Math.abs(tilt.rx) * 0.35).toFixed(2));

  const sheenShiftX = tilting ? Number(((pointer.x - 50) * 0.42).toFixed(1)) : -6;
  const sheenShiftY = tilting ? Number(((pointer.y - 50) * 0.24).toFixed(1)) : -4;
  const motionTransition = tilting
    ? 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)'
    : 'transform 660ms cubic-bezier(0.16, 1, 0.3, 1)';

  return (
    <>
      {/* Layer 0: Detached deep volumetric shadow cast below/behind the floating panel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-1 top-6 -bottom-3 rounded-[26px] blur-2xl"
        style={{
          transform: `translate3d(${shadowX}px, ${shadowY}px, -42px) scale(${
            highlighted ? 0.99 : 0.95
          })`,
          transition: `${motionTransition}, opacity 340ms ease`,
          opacity: highlighted ? 0.96 : active ? 0.86 : 0.72,
          background:
            'radial-gradient(ellipse 88% 82% at 50% 60%, rgba(0, 0, 0, 0.98) 0%, rgba(0, 0, 0, 0.65) 56%, transparent 86%)',
        }}
      />

      {/* Layer 1: Soft radial backlight aura behind the floating slab (neutral at rest, accent hue on hover) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-8 rounded-[38px] blur-2xl transition-opacity duration-500"
        style={{
          transform: 'translate3d(0px, -6px, -32px)',
          opacity: highlighted ? (moving ? 0.90 : 0.72) : active ? 0.42 : 0.22,
          background: highlighted
            ? `radial-gradient(ellipse 76% 68% at ${pointer.x * 0.4 + 30}% ${
                pointer.y * 0.35 + 22
              }%, rgba(${rgb}, ${moving ? 0.34 : 0.25}) 0%, rgba(${rgb}, 0.11) 46%, transparent 78%)`
            : 'radial-gradient(ellipse 72% 62% at 50% 34%, rgba(255, 255, 255, 0.10) 0%, rgba(210, 214, 218, 0.03) 48%, transparent 78%)',
        }}
      />

      {/* Layer 2: Physical machined 3D extruded slab thickness edge (visible under & beside the panel) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[20px]"
        style={{
          transform: `translate3d(${edgeX}px, ${edgeY}px, -8px)`,
          transition: `${motionTransition}, background 300ms ease, box-shadow 300ms ease`,
          background: highlighted
            ? 'linear-gradient(145deg, #272A2C 0%, #141618 46%, #070809 100%)'
            : 'linear-gradient(145deg, #202225 0%, #111214 50%, #070809 100%)',
          border: `1px solid ${
            highlighted ? `rgba(${rgb}, 0.34)` : 'rgba(255, 255, 255, 0.08)'
          }`,
          boxShadow: highlighted
            ? `0 22px 42px -10px rgba(0,0,0,0.92), inset 0 -1px 0 rgba(${rgb}, 0.18)`
            : '0 18px 34px -10px rgba(0,0,0,0.88)',
        }}
      />

      {/* Layer 3: Primary monolithic matte charcoal floating slab face */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px] border bg-[#16181A] transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
        style={{
          backgroundImage: active
            ? INFRAX_CARD_TOKENS.surfaceGradientActive
            : INFRAX_CARD_TOKENS.surfaceGradient,
          borderColor,
          boxShadow,
        }}
      >
        {/* Soft matte upper-surface ambient studio falloff */}
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: highlighted ? 1 : 0.85,
            background: highlighted
              ? `radial-gradient(ellipse 84% 66% at 24% 8%, rgba(${rgb}, 0.11) 0%, rgba(255, 255, 255, 0.045) 38%, transparent 74%)`
              : 'radial-gradient(ellipse 84% 66% at 24% 8%, rgba(255, 255, 255, 0.07) 0%, rgba(255, 255, 255, 0.02) 42%, transparent 76%)',
          }}
        />

        {/* Lower subtle matte shading for curvature & sculpted panel mass */}
        <div
          className="absolute inset-x-0 bottom-0 h-32"
          style={{
            background:
              'linear-gradient(0deg, rgba(0, 0, 0, 0.42) 0%, rgba(0, 0, 0, 0.12) 55%, transparent 100%)',
          }}
        />

        {/* Dynamic pointer-reactive matte reflection */}
        <div
          className="absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: highlighted ? 1 : 0,
            background: `radial-gradient(380px circle at ${pointer.x}% ${pointer.y}%, rgba(${rgb}, ${
              moving ? 0.14 : 0.09
            }) 0%, rgba(255, 255, 255, 0.035) 36%, transparent 70%)`,
          }}
        />

        {/* Broad subtle satin reflection sweep reacting to panel tilt */}
        <div
          className="absolute -inset-16 ease-out"
          style={{
            opacity: highlighted ? 0.85 : 0.42,
            transition: `${motionTransition}, opacity 320ms ease`,
            transform: `translate3d(${sheenShiftX}%, ${sheenShiftY}%, 0) rotate(-20deg)`,
            background: highlighted
              ? `linear-gradient(90deg, transparent 30%, rgba(255, 255, 255, 0.048) 46%, rgba(${rgb}, 0.065) 52%, transparent 68%)`
              : 'linear-gradient(90deg, transparent 34%, rgba(255, 255, 255, 0.035) 49%, transparent 65%)',
          }}
        />

        {/* Bead-blasted anodized micro-grain texture matching physical matte reference surface */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.055] mix-blend-overlay"
          style={{ backgroundImage: MATTE_GRAIN_DATA_URI, backgroundSize: '180px 180px' }}
        />

        {/* Crisp top chamfer bevel highlight */}
        <div
          className="absolute inset-x-4 top-0 h-[1px] transition-all duration-300"
          style={{
            opacity: highlighted ? 1 : 0.72,
            background: highlighted
              ? `linear-gradient(90deg, transparent 2%, rgba(255,255,255,0.45) 18%, rgba(${rgb}, 0.92) 52%, rgba(255,255,255,0.35) 86%, transparent 98%)`
              : 'linear-gradient(90deg, transparent 2%, rgba(255,255,255,0.32) 32%, rgba(255,255,255,0.16) 72%, transparent 98%)',
          }}
        />

        {/* Crisp left-edge vertical bevel catchlight */}
        <div
          className="absolute top-4 bottom-8 left-0 w-[1px] transition-opacity duration-300"
          style={{
            opacity: highlighted ? 0.85 : 0.45,
            background: highlighted
              ? `linear-gradient(180deg, rgba(${rgb}, 0.65) 0%, rgba(255,255,255,0.16) 45%, transparent 100%)`
              : 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 55%, transparent 100%)',
          }}
        />
      </div>
    </>
  );
}
