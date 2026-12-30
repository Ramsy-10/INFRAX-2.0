import { ArrowRight } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_CONFIG } from '../config/infraxConfig';
import { CONTACT_UPDATED_EVENT, fetchPublicContactConfig } from '../lib/contactApi';
import type { ContactSettings } from '../types/infrax';

const INTER_SCHOOL_LINKS = [
  { label: 'Graphic Design', to: '/competitions/inter-school' },
  { label: 'Short Film', to: '/competitions/inter-school' },
  { label: 'ICT Quiz', to: '/competitions/inter-school' },
  { label: 'Debate', to: '/competitions/inter-school' },
] as const;

const INTRA_SCHOOL_LINKS = [
  { label: 'Graphic Design', to: '/competitions/intra-school' },
  { label: 'Presentation Design', to: '/competitions/intra-school' },
  { label: 'Web Design', to: '/competitions/intra-school' },
  { label: 'Video Editing', to: '/competitions/intra-school' },
] as const;

export function Footer() {
  const [contactCfg, setContactCfg] = useState<ContactSettings | null>(null);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await fetchPublicContactConfig();
        if (!cancelled) setContactCfg(data);
      } catch {
        if (!cancelled) setContactCfg(null);
      }
    };
    void load();

    const handleUpdate = () => void load();
    window.addEventListener(CONTACT_UPDATED_EVENT, handleUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener(CONTACT_UPDATED_EVENT, handleUpdate);
    };
  }, []);

  const instName = contactCfg?.institutionName || EVENT_CONFIG.organizer;
  const instLoc = contactCfg?.institutionLocation || EVENT_CONFIG.location;

  const socials = [
    {
      platform: 'Instagram',
      handle: '@bcis.official',
      url:
        contactCfg && !contactCfg.showInstagram
          ? ''
          : contactCfg?.instagramUrl || 'https://www.instagram.com/bcis.official/',
    },
    {
      platform: 'Facebook',
      handle: 'TheBCIS',
      url:
        contactCfg && !contactCfg.showFacebook
          ? ''
          : contactCfg?.facebookUrl || 'https://www.facebook.com/TheBCIS',
    },
    {
      platform: 'WhatsApp Channel',
      handle: 'Official Channel',
      url:
        contactCfg && !contactCfg.showWhatsapp
          ? ''
          : contactCfg?.whatsappUrl || 'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R',
    },
  ].filter((s) => Boolean(s.url.trim()));

  return (
    <footer className="relative z-10 border-t border-white/[0.08] bg-[#080A09] pt-16 pb-10">
      <div className="ix-container">
        <div className="grid grid-cols-1 gap-10 pb-12 sm:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-4">
            <Link to="/" className="inline-block">
              <img
                src="/assets/infrax-logo.svg"
                alt="InfraX"
                className="h-9 w-32 object-contain object-left"
              />
            </Link>
            <p className="mt-4 font-display text-base font-semibold tracking-tight text-white">
              {EVENT_CONFIG.theme}
            </p>
            <p className="mt-1 font-sans text-sm text-[#939A91]">
              {EVENT_CONFIG.brandPhrase}.
            </p>
            <p className="mt-4 font-sans text-xs leading-relaxed text-[#939A91]">
              {instName}
              <br />
              Bandaranayaka Maha Vidyalaya · {instLoc}
            </p>
            <div className="mt-6">
              <Link
                to="/register"
                className="ix-btn-primary min-h-[42px] rounded-full px-5 py-2 text-xs"
              >
                <span>Register Now</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Navigation */}
          <div className="lg:col-span-2">
            <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
              Navigation
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/" className="text-[#939A91] transition-colors hover:text-white">
                  Home
                </Link>
              </li>
              <li>
                <Link
                  to="/competitions"
                  className="text-[#939A91] transition-colors hover:text-white"
                >
                  Competitions
                </Link>
              </li>
              <li>
                <Link to="/workshops" className="text-[#939A91] transition-colors hover:text-white">
                  Workshops
                </Link>
              </li>
              <li>
                <Link to="/vote" className="text-[#939A91] transition-colors hover:text-white">
                  Voting
                </Link>
              </li>
              <li>
                <Link to="/#contact" className="text-[#939A91] transition-colors hover:text-white">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          {/* Competitions */}
          <div className="lg:col-span-3">
            <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
              Competitions
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="font-semibold text-white">Inter-School</p>
                <ul className="mt-2 space-y-2">
                  {INTER_SCHOOL_LINKS.map((item) => (
                    <li key={`inter-${item.label}`}>
                      <Link
                        to={item.to}
                        className="text-[#939A91] transition-colors hover:text-white"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-white">Intra-School</p>
                <ul className="mt-2 space-y-2">
                  {INTRA_SCHOOL_LINKS.map((item) => (
                    <li key={`intra-${item.label}`}>
                      <Link
                        to={item.to}
                        className="text-[#939A91] transition-colors hover:text-white"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Workshops & Social */}
          <div className="lg:col-span-3">
            <h3 className="text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
              Workshops &amp; Channels
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/workshops" className="text-[#939A91] transition-colors hover:text-white">
                  Photography Workshop
                </Link>
              </li>
              <li>
                <Link to="/workshops" className="text-[#939A91] transition-colors hover:text-white">
                  Web Design Workshop
                </Link>
              </li>
            </ul>

            <div className="mt-6 border-t border-white/[0.08] pt-5">
              <p className="text-xs text-[#939A91]">Official Social Media</p>
              <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-xs">
                {socials.map((social) => (
                  <li key={social.platform}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-white transition-colors hover:text-[#AEDD00]"
                    >
                      {social.platform}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start justify-between gap-3 border-t border-white/[0.08] pt-7 text-xs text-[#939A91] sm:flex-row sm:items-center">
          <p>
            &copy; {currentYear} InfraX 2027 · Bandaranayaka Maha Vidyalaya. All rights reserved.
          </p>
          <p>{EVENT_CONFIG.location}</p>
        </div>
      </div>
    </footer>
  );
}
