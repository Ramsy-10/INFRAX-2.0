import { ArrowRight, ArrowDownRight } from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { EVENT_CONFIG } from '../config/infraxConfig';
import { useSiteData } from '../context/SiteDataContext';
import { CountdownTimer } from './CountdownTimer';
import { InfrastructureCanvas } from './InfrastructureCanvas';

export function HeroSection() {
  const { siteContent, competitions } = useSiteData();

  const scrollToAbout = () => {
    const el = document.getElementById('about');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#050505] pt-24 pb-12 sm:pt-28 lg:pb-16">
      <InfrastructureCanvas />

      {/* Vignette Scrim for Typography Contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050505]/70 via-transparent to-[#050505]"
      />

      <div className="relative z-10 mx-auto flex w-full max-w-[1280px] flex-1 flex-col justify-center px-4 sm:px-6 lg:px-8">
        {siteContent.announcement.trim() && (
          <div className="mb-8 border border-[#AEDD00]/35 bg-[#111111]/90 px-4 py-3 font-sans text-xs sm:text-sm">
            <span className="ix-kicker mr-3 text-[11px]">
              Announcement
            </span>
            <span className="text-white/90">{siteContent.announcement}</span>
          </div>
        )}

        <div className="grid grid-cols-1 items-end gap-12 lg:grid-cols-12">
          {/* Primary Editorial Column */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <p className="ix-kicker">
              {EVENT_CONFIG.heroLabel}
            </p>

            <h1 className="ix-hero-title mt-5">
              Infra<span className="text-[#AEDD00]">X</span>
            </h1>

            <p className="mt-4 font-sans text-xl font-semibold tracking-[-0.01em] text-white/95 sm:text-2xl text-balance">
              The Future Is in Our Hands.
            </p>

            <p className="ix-body mt-5 max-w-xl text-[#A0A0A0]">
              {EVENT_CONFIG.heroDescription}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/competitions"
                className="ix-btn-primary min-h-[48px] rounded-none px-7 py-3.5"
              >
                <span>Explore Competitions</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <button
                type="button"
                onClick={scrollToAbout}
                className="ix-btn-secondary min-h-[48px] rounded-none bg-[#111111]/80 px-6 py-3.5"
              >
                <span>Discover InfraX</span>
                <ArrowDownRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>

          {/* Right Column: Visually Dominant Countdown */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6"
          >
            <CountdownTimer />
          </motion.div>
        </div>
      </div>

      {/* Bottom Metadata Bar */}
      <div className="relative z-10 mx-auto mt-12 w-full max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5 text-xs text-[#A0A0A0]">
          <span>{EVENT_CONFIG.organizer}</span>
          <div className="flex items-center gap-3">
            <span>Intra-School &amp; Inter-School Competitions</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#AEDD00]">{competitions.length} Tracks</span>
          </div>
        </div>
      </div>
    </section>
  );
}
