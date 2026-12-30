export function HeroRobotFallback() {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-full w-full items-center justify-center bg-transparent select-none"
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_56%_56%_at_50%_48%,rgba(174,221,0,0.065)_0%,rgba(220,226,234,0.035)_44%,transparent_74%)]" />

      <svg
        viewBox="0 0 360 360"
        className="relative h-[240px] w-[240px] sm:h-[320px] sm:w-[320px] lg:h-[400px] lg:w-[400px]"
        fill="none"
      >
        <defs>
          <linearGradient id="ixRobotSilver" x1="20%" y1="10%" x2="80%" y2="90%">
            <stop offset="0%" stopColor="#EFF3F7" />
            <stop offset="50%" stopColor="#B8C1CC" />
            <stop offset="100%" stopColor="#5D646E" />
          </linearGradient>
          <linearGradient id="ixRobotGraphite" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#434952" />
            <stop offset="100%" stopColor="#1B1F25" />
          </linearGradient>
          <linearGradient id="ixRobotVisor" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#14181E" />
            <stop offset="50%" stopColor="#07090C" />
            <stop offset="100%" stopColor="#11151B" />
          </linearGradient>
          <radialGradient id="ixRobotFloor" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#AEDD00" stopOpacity="0.18" />
            <stop offset="48%" stopColor="#151715" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#080A08" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Grounded studio contact shadow */}
        <ellipse cx="180" cy="316" rx="76" ry="13" fill="url(#ixRobotFloor)" />

        {/* Antenna */}
        <line x1="214" y1="68" x2="220" y2="44" stroke="#B8C1CC" strokeWidth="4" strokeLinecap="round" />
        <circle cx="221" cy="40" r="6" fill="#AEDD00" />

        {/* Side Ear Pods */}
        <rect x="94" y="102" width="16" height="44" rx="7" fill="url(#ixRobotGraphite)" stroke="#AEDD00" strokeOpacity="0.55" strokeWidth="1.2" />
        <rect x="250" y="102" width="16" height="44" rx="7" fill="url(#ixRobotGraphite)" stroke="#AEDD00" strokeOpacity="0.55" strokeWidth="1.2" />

        {/* Robot Head Shell */}
        <rect x="108" y="68" width="144" height="106" rx="38" fill="url(#ixRobotSilver)" stroke="#F4F7FA" strokeOpacity="0.35" strokeWidth="1.2" />
        <rect x="142" y="64" width="76" height="12" rx="6" fill="url(#ixRobotGraphite)" />

        {/* Glossy Dark Visor */}
        <rect x="122" y="84" width="116" height="72" rx="24" fill="url(#ixRobotVisor)" stroke="#2F353D" strokeWidth="2.5" />

        {/* Expressive Illuminated Lime Digital Eyes */}
        <rect x="146" y="104" width="22" height="32" rx="11" fill="#AEDD00" />
        <rect x="192" y="104" width="22" height="32" rx="11" fill="#AEDD00" />
        <circle cx="155" cy="113" r="3.5" fill="#F4FFD1" />
        <circle cx="201" cy="113" r="3.5" fill="#F4FFD1" />

        {/* Neck & Arms */}
        <rect x="164" y="174" width="32" height="16" rx="4" fill="url(#ixRobotGraphite)" />
        <rect x="98" y="198" width="24" height="62" rx="12" fill="url(#ixRobotGraphite)" />
        <rect x="238" y="198" width="24" height="62" rx="12" fill="url(#ixRobotGraphite)" />

        {/* Torso & Chest Core */}
        <path
          d="M 126 192 C 126 184 234 184 234 192 L 224 268 C 222 282 138 282 136 268 Z"
          fill="url(#ixRobotSilver)"
          stroke="#F4F7FA"
          strokeOpacity="0.3"
          strokeWidth="1.2"
        />
        <rect x="146" y="202" width="68" height="44" rx="14" fill="url(#ixRobotGraphite)" />
        <circle cx="180" cy="224" r="13" fill="#15181D" stroke="#AEDD00" strokeWidth="3" />
        <circle cx="180" cy="224" r="4.5" fill="#AEDD00" />

        {/* Hover Base */}
        <ellipse cx="180" cy="288" rx="28" ry="6" fill="none" stroke="#AEDD00" strokeWidth="2.5" />
      </svg>
    </div>
  );
}
