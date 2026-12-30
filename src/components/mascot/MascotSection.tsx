import { ArrowRight, Bot, Cpu, Eye, ShieldCheck, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MascotCanvas } from './MascotCanvas';

export function MascotSection() {
  const specs = [
    {
      icon: Eye,
      title: 'Reactive Cyber Optics',
      desc: 'Dual glowing lime-green (#AEDD00) digital eyes that actively track cursor coordinates.',
    },
    {
      icon: ShieldCheck,
      title: 'Ceramic & Titanium Plating',
      desc: 'Aerodynamic black metallic chassis reinforced with white ceramic armor panels.',
    },
    {
      icon: Zap,
      title: 'Neon Pulse Core',
      desc: 'Segmented power core with pulsating energy conduits tuned to InfraX frequencies.',
    },
    {
      icon: Cpu,
      title: 'Gaming Audio Rig',
      desc: 'High-tech cyber communication headset with illuminated LED halo rings and boom mic.',
    },
  ];

  return (
    <section
      id="mascot"
      className="relative overflow-hidden border-t border-white/10 bg-[#070709] py-20 sm:py-24 lg:py-28"
    >
      {/* Background cyber grid & subtle lime ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 right-1/4 h-96 w-96 rounded-full bg-[#AEDD00]/5 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 left-10 h-96 w-96 rounded-full bg-[#AEDD00]/5 blur-[120px]"
      />

      <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Left Column: Editorial, Identity & Specs */}
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 border border-[#AEDD00]/40 bg-[#111111] px-3.5 py-1.5 font-sans text-xs font-semibold text-[#AEDD00]">
              <Bot className="h-3.5 w-3.5" />
              <span>Official 3D Mascot · InfraX 2027</span>
            </div>

            <h2 className="ix-section-title mt-4">
              Meet <span className="text-[#AEDD00]">Nexus-X</span>
            </h2>

            <p className="mt-2 font-sans text-base font-medium text-[#A0A0A0]">
              The Innovation Ambassador
            </p>

            <p className="mt-4 text-sm leading-relaxed text-[#A0A0A0] sm:text-base">
              Engineered exclusively for InfraX by the ICT Club of Bandaranayaka Maha Vidyalaya – Kegalle.
              Nexus-X embodies our vision of next-generation digital infrastructure, creative
              problem-solving, and future technology exploration.
            </p>

            {/* Feature Spec Grid */}
            <div className="mt-7 grid grid-cols-1 gap-4 border-t border-white/10 pt-6 sm:grid-cols-2">
              {specs.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="border border-white/10 bg-[#111111] p-3.5">
                    <div className="flex items-center gap-2 text-[#AEDD00]">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="font-display text-xs font-semibold text-white">
                        {item.title}
                      </span>
                    </div>
                    <p className="mt-1.5 font-sans text-xs leading-relaxed text-[#A0A0A0]">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Action Buttons */}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/competitions"
                className="ix-btn-primary min-h-[46px] rounded-none px-6 py-3"
              >
                <span>Join Competitions</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/vote"
                className="ix-btn-secondary min-h-[46px] rounded-none bg-[#111111] px-5 py-3"
              >
                <span>Short Film Voting</span>
              </Link>
            </div>
          </div>

          {/* Right Column: Interactive 3D WebGL Viewport */}
          <div className="lg:col-span-7">
            <div className="relative border border-white/15 bg-gradient-to-b from-[#111114] to-[#060608] shadow-2xl">
              {/* Header Status Bar */}
              <div className="flex items-center justify-between border-b border-white/10 bg-[#050505]/70 px-4 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className="h-2 w-2 rounded-full bg-[#AEDD00]" />
                  <span className="font-sans text-xs font-medium text-white">
                    3D Viewport · Nexus-X Active Model
                  </span>
                </div>
                <span className="font-sans text-xs font-medium text-[#AEDD00]">
                  Three.js PBR Engine
                </span>
              </div>

              {/* 3D Canvas */}
              <MascotCanvas className="w-full" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
