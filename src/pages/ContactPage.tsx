import {
  ArrowUpRight,
  ExternalLink,
  Mail,
  MapPin,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { FacebookIcon, InstagramIcon, WhatsappIcon } from '../components/common/BrandIcons';
import {
  CONTACT_UPDATED_EVENT,
  fetchPublicContactConfig,
  subscribePublicContactConfig,
} from '../lib/contactApi';
import { buildWhatsAppChatUrl } from '../lib/whatsappUtils';
import type { CommitteeMember, ContactSettings } from '../types/infrax';

const OFFICIAL_EMAIL = 'ictclub.bmv@gmail.com';
const OFFICIAL_INSTAGRAM_URL = 'https://www.instagram.com/bcis.official/';
const OFFICIAL_FACEBOOK_URL = 'https://www.facebook.com/TheBCIS';
const OFFICIAL_WHATSAPP_URL = 'https://whatsapp.com/channel/0029Vb9LYhx96H4Z2tntrh2R';

const DESIGNATED_COMMITTEE_ROLES = [
  {
    index: '01',
    role: 'President',
    scope: 'Overall event direction, official school representation, and leadership inquiries.',
  },
  {
    index: '02',
    role: 'Secretary',
    scope: 'Inter-school invitations, official correspondence, and documentation.',
  },
  {
    index: '03',
    role: 'Organizer',
    scope: 'Competition scheduling, submission logistics, and participant coordination.',
  },
] as const;

function extractSocialHandle(url: string, fallback: string): string {
  try {
    const parsed = new URL(url);
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    if (!seg) return fallback;
    if (parsed.hostname.includes('instagram.com')) {
      return seg.startsWith('@') ? seg : `@${seg}`;
    }
    return seg;
  } catch {
    return fallback;
  }
}

const ROLE_ALIASES: Record<string, string[]> = {
  president: ['president'],
  secretary: ['secretary'],
  organizer: ['organizer', 'organiser'],
};

function findRoleMember(
  members: CommitteeMember[] | undefined,
  targetRole: string
): CommitteeMember | null {
  if (!Array.isArray(members)) return null;
  const normalizedTarget = targetRole.trim().toLowerCase();
  const aliases = ROLE_ALIASES[normalizedTarget] ?? [normalizedTarget];
  const sorted = [...members].sort((a, b) => a.displayOrder - b.displayOrder);
  const matchingRole = sorted.filter(
    (m) => m.show !== false && aliases.includes(m.designation.trim().toLowerCase())
  );
  if (matchingRole.length === 0) return null;
  return (
    matchingRole.find((m) => Boolean(buildWhatsAppChatUrl(m.whatsappNumber))) ??
    matchingRole.find((m) => Boolean(m.name.trim())) ??
    matchingRole[0]
  );
}

export function ContactPage() {
  const [config, setConfig] = useState<ContactSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = 'Contact Us | InfraX 2027';
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const data = await fetchPublicContactConfig();
        if (!cancelled) setConfig(data);
      } catch {
        if (!cancelled) setConfig(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();

    const unsubscribe = subscribePublicContactConfig((data) => {
      if (!cancelled) {
        setConfig(data);
        setLoading(false);
      }
    });

    const handleUpdate = () => {
      void load();
    };
    window.addEventListener(CONTACT_UPDATED_EVENT, handleUpdate);
    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener(CONTACT_UPDATED_EVENT, handleUpdate);
    };
  }, []);

  const heading = config?.pageHeading || 'Contact Us';
  const intro =
    config?.introDescription ||
    'For event inquiries, school invitations, competition rules, or participation assistance, contact the InfraX 2027 organizing committee through our official channels.';
  const sectionHeading = config?.contactSectionHeading || 'Official Channels';
  const instName = config?.institutionName || 'ICT Club of Bandaranayaka Maha Vidyalaya';
  const instDesc = config?.institutionDescription || 'Organizing Committee, InfraX ICT Day 2027';
  const instLoc = config?.institutionLocation || 'Kegalle, Sri Lanka';

  const rawEmail = (config?.emailAddress || OFFICIAL_EMAIL).trim() || OFFICIAL_EMAIL;
  const rawInsta = (config?.instagramUrl || OFFICIAL_INSTAGRAM_URL).trim() || OFFICIAL_INSTAGRAM_URL;
  const rawFb = (config?.facebookUrl || OFFICIAL_FACEBOOK_URL).trim() || OFFICIAL_FACEBOOK_URL;
  const rawWa = (config?.whatsappUrl || OFFICIAL_WHATSAPP_URL).trim() || OFFICIAL_WHATSAPP_URL;

  const contactCards: Array<{
    key: string;
    label: string;
    displayValue: string;
    helperText: string;
    href: string;
    icon: LucideIcon | ComponentType<{ className?: string }>;
    accentBorder: string;
    iconBgClass: string;
    show: boolean;
  }> = [
    {
      key: 'email',
      label: 'Official Email',
      displayValue: rawEmail,
      helperText: 'General event & school invitation inquiries',
      href: `mailto:${rawEmail}`,
      icon: Mail,
      accentBorder: 'hover:border-[#AEDD00]/65',
      iconBgClass: 'text-[#AEDD00]',
      show: Boolean(config?.showEmail ?? true),
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp Channel',
      displayValue: 'InfraX Official Channel',
      helperText: 'Real-time announcements & competition alerts',
      href: rawWa,
      icon: WhatsappIcon,
      accentBorder: 'hover:border-[#25D366]/55',
      iconBgClass: 'text-[#25D366]',
      show: Boolean(config?.showWhatsapp ?? true),
    },
    {
      key: 'instagram',
      label: 'Instagram',
      displayValue: extractSocialHandle(rawInsta, '@bcis.official'),
      helperText: 'Event highlights & official ICT society updates',
      href: rawInsta,
      icon: InstagramIcon,
      accentBorder: 'hover:border-[#E1306C]/55',
      iconBgClass: 'text-[#E1306C]',
      show: Boolean(config?.showInstagram ?? true),
    },
    {
      key: 'facebook',
      label: 'Facebook',
      displayValue: extractSocialHandle(rawFb, 'TheBCIS'),
      helperText: 'Official circulars, schedules & photo updates',
      href: rawFb,
      icon: FacebookIcon,
      accentBorder: 'hover:border-[#1877F2]/55',
      iconBgClass: 'text-[#1877F2]',
      show: Boolean(config?.showFacebook ?? true),
    },
  ];

  const activeCards = contactCards.filter((c) => c.show && c.href.trim());

  const committeeCards = DESIGNATED_COMMITTEE_ROLES.map((slot) => {
    const matched = findRoleMember(config?.committeeMembers, slot.role);
    const configuredName = matched?.name?.trim() || '';
    const whatsappUrl = buildWhatsAppChatUrl(matched?.whatsappNumber);
    return {
      ...slot,
      name: configuredName,
      whatsappUrl,
    };
  });

  return (
    <main className="min-h-screen bg-[#080A08] bg-infra-atmosphere pt-28 pb-24 text-[#F4F5F0] sm:pt-32">
      <div className="ix-container-compact">
        {/* Hero Header */}
        <header className="border-b ix-divider pb-10 sm:pb-12">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <p className="ix-kicker text-[#AEDD00]">
                Bandaranayaka Maha Vidyalaya – Kegalle
              </p>
              <h1 className="ix-page-title mt-3 text-[#F4F5F0]">{heading}</h1>
              <p className="ix-body mt-4 max-w-2xl text-[#D1D4CC]">{intro}</p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5">
                <a href={`mailto:${rawEmail}`} className="ix-btn-primary w-full sm:w-auto">
                  <Mail className="h-4 w-4 shrink-0" />
                  <span>Email Organizing Committee</span>
                </a>
                <a
                  href={rawWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ix-btn-secondary w-full bg-[#151715] sm:w-auto"
                >
                  <span>Join WhatsApp Channel</span>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-[#AEDD00]" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="rounded-xl border border-[#F4F5F0]/[0.10] bg-[#151715] p-5">
                <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-[#AEDD00]">
                  Inquiry Desk
                </p>
                <p className="mt-2 font-display text-base font-semibold text-[#F4F5F0]">
                  {instName}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#92978F]">
                  All official competition, school invitation, and event inquiries are handled
                  through our verified channels below.
                </p>
              </div>
            </div>
          </div>
        </header>

        {loading ? (
          <div className="mt-12 space-y-10" aria-busy="true" aria-label="Loading contact details">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[0, 1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-xl border ix-divider bg-[#151715]"
                />
              ))}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[0, 1, 2].map((n) => (
                <div
                  key={n}
                  className="h-32 rounded-xl border ix-divider bg-[#151715]"
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-12 space-y-14">
            {/* Official Communication Channels */}
            <section aria-labelledby="channels-heading">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="ix-kicker text-[#AEDD00]">{sectionHeading}</p>
                  <h2
                    id="channels-heading"
                    className="ix-subsection-title mt-2 text-[#F4F5F0]"
                  >
                    Connect With InfraX 2027
                  </h2>
                </div>
                <p className="text-xs text-[#92978F]">
                  Verified communication channels only
                </p>
              </div>

              {activeCards.length === 0 ? (
                <div className="ix-card mt-5 p-6 text-sm text-[#92978F]">
                  Official channels will be updated soon.
                </div>
              ) : (
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {activeCards.map((card) => {
                    const Icon = card.icon;
                    const isEmail = card.key === 'email';
                    return (
                      <a
                        key={card.key}
                        href={card.href}
                        {...(!isEmail
                          ? { target: '_blank', rel: 'noopener noreferrer' }
                          : {})}
                        className={`group flex items-start gap-4 rounded-xl border border-[#F4F5F0]/[0.10] bg-[#151715] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1B1E1B] hover:shadow-[0_14px_34px_rgba(0,0,0,0.45)] ${card.accentBorder}`}
                      >
                        <span
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#F4F5F0]/[0.13] bg-[#080A08] ${card.iconBgClass}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-medium text-[#92978F]">{card.label}</p>
                            {isEmail ? (
                              <ArrowUpRight className="h-4 w-4 shrink-0 text-[#92978F] transition-colors group-hover:text-[#AEDD00]" />
                            ) : (
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#92978F] transition-colors group-hover:text-[#F4F5F0]" />
                            )}
                          </div>
                          <p className="mt-1 truncate font-display text-base font-semibold text-[#F4F5F0] transition-colors group-hover:text-white">
                            {card.displayValue}
                          </p>
                          <p className="mt-1 text-xs text-[#92978F]">{card.helperText}</p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Organizing Committee Contacts (Strictly President, Secretary, Organizer — no phone numbers) */}
            <section aria-labelledby="committee-heading" className="border-t ix-divider pt-12">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="ix-kicker inline-flex items-center gap-2 text-[#AEDD00]">
                    <Users className="h-3.5 w-3.5" />
                    <span>Organizing Committee</span>
                  </p>
                  <h2
                    id="committee-heading"
                    className="ix-subsection-title mt-2 text-[#F4F5F0]"
                  >
                    Committee Points of Contact
                  </h2>
                </div>
                <p className="text-xs text-[#92978F]">
                  Direct inquiries via{' '}
                  <a
                    href={`mailto:${rawEmail}`}
                    className="break-all font-semibold text-[#AEDD00] hover:underline"
                  >
                    {rawEmail}
                  </a>
                </p>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {committeeCards.map((member) => (
                  <article
                    key={member.role}
                    className="flex flex-col justify-between rounded-xl border border-[#F4F5F0]/[0.10] bg-[#151715] p-6 transition-colors duration-200 hover:border-[#AEDD00]/45"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans text-xs font-semibold uppercase tracking-[0.14em] text-[#AEDD00]">
                          {member.role}
                        </span>
                        <span className="font-sans text-xs font-medium text-[#92978F] tabular-nums">
                          {member.index}
                        </span>
                      </div>

                      <h3 className="mt-3 font-display text-lg font-semibold text-[#F4F5F0]">
                        {member.name || `${member.role} — ICT Club`}
                      </h3>

                      <p className="mt-2 text-xs leading-relaxed text-[#92978F]">
                        {member.scope}
                      </p>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t ix-divider pt-3.5">
                      {member.whatsappUrl ? (
                        <a
                          href={member.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Chat with ${member.role} on WhatsApp`}
                          className="inline-flex items-center gap-2 font-sans text-xs font-semibold text-[#F4F5F0] transition-colors hover:text-[#AEDD00]"
                        >
                          <WhatsappIcon className="h-3.5 w-3.5 text-[#25D366]" />
                          <span>Contact {member.role}</span>
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#AEDD00]" />
                        </a>
                      ) : (
                        <>
                          <span className="font-sans text-xs text-[#92978F]">
                            WhatsApp unavailable
                          </span>
                          <a
                            href={`mailto:${rawEmail}?subject=${encodeURIComponent(
                              `InfraX 2027 Inquiry — ${member.role}`
                            )}`}
                            className="inline-flex items-center gap-1 font-sans text-xs font-medium text-[#AEDD00] hover:underline"
                          >
                            <span>Email {member.role}</span>
                            <ArrowUpRight className="h-3 w-3" />
                          </a>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Organized By Summary */}
            <section
              aria-labelledby="institution-heading"
              className="border-t ix-divider pt-12"
            >
              <div className="rounded-xl border border-[#F4F5F0]/[0.10] bg-[#151715] p-6 sm:p-8">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p id="institution-heading" className="ix-kicker text-[#AEDD00]">
                      Organized By
                    </p>
                    <h2 className="ix-card-title mt-2 text-[#F4F5F0]">{instName}</h2>
                    {instDesc && (
                      <p className="ix-description mt-1 text-[#92978F]">{instDesc}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 rounded-lg border border-[#F4F5F0]/[0.13] bg-[#080A08] px-4 py-3">
                    <MapPin className="h-4 w-4 text-[#AEDD00]" />
                    <span className="font-sans text-xs font-semibold text-[#F4F5F0]">
                      {instLoc}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
