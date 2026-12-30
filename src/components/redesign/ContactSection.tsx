import { ArrowUpRight, MessageCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CONTACT_UPDATED_EVENT, fetchPublicContactConfig } from '../../lib/contactApi';
import type { CommitteeMember, ContactSettings } from '../../types/infrax';

interface RoleCard {
  id: string;
  role: string;
  name: string;
  whatsappDisplay: string;
  whatsappHref: string | null;
  isPlaceholder: boolean;
}

const REQUIRED_ROLES = [
  { key: 'president', label: 'President', fallbackName: 'To Be Announced' },
  { key: 'vice president', label: 'Vice President', fallbackName: 'To Be Announced' },
  { key: 'secretary', label: 'Secretary', fallbackName: 'To Be Announced' },
  { key: 'organizer', label: 'Organizer', fallbackName: 'To Be Announced' },
] as const;

function normalizeWhatsappHref(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '').replace(/^\+/, '');
  if (!digits || digits.length < 9) return null;
  const normalized = digits.startsWith('0') && digits.length === 10 ? `94${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

function findMemberForRole(members: CommitteeMember[], roleKey: string): CommitteeMember | undefined {
  return members.find((m) => {
    const d = (m.designation || '').trim().toLowerCase();
    if (roleKey === 'president') {
      return d.includes('president') && !d.includes('vice');
    }
    if (roleKey === 'vice president') {
      return d.includes('vice') && d.includes('president');
    }
    return d.includes(roleKey);
  });
}

export function ContactSection() {
  const [contactCfg, setContactCfg] = useState<ContactSettings | null>(null);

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

  const cards = useMemo<RoleCard[]>(() => {
    const members = (contactCfg?.committeeMembers ?? []).filter((m) => m.show !== false);

    return REQUIRED_ROLES.map(({ key, label, fallbackName }) => {
      const matched = findMemberForRole(members, key);
      const name = matched?.name?.trim() || '';
      const whatsapp = matched?.whatsappNumber?.trim() || '';
      const href = whatsapp ? normalizeWhatsappHref(whatsapp) : null;

      return {
        id: matched?.id || `role-${key.replace(/\s+/g, '-')}`,
        role: label,
        name: name || fallbackName,
        whatsappDisplay: whatsapp || 'Number to be updated',
        whatsappHref: href,
        isPlaceholder: !name && !whatsapp,
      };
    });
  }, [contactCfg]);

  return (
    <section
      id="contact"
      aria-labelledby="contact-heading"
      className="relative scroll-mt-20 border-t border-white/[0.08] bg-[#080A09] py-20 sm:py-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-44 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(174,221,0,0.06),transparent_72%)]"
      />

      <div className="ix-container relative z-10">
        <div className="mx-auto max-w-2xl text-center">
          <p className="ix-kicker">Organizing Committee</p>
          <h2
            id="contact-heading"
            className="mt-3 font-display text-3xl font-bold tracking-tight text-white uppercase sm:text-4xl lg:text-5xl"
          >
            Need Help?
          </h2>
          <p className="mt-4 font-sans text-sm leading-relaxed text-[#939A91] sm:text-base">
            Have questions about registration, competitions or workshops? Get in touch with our
            organizing team.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => (
            <article
              key={card.id}
              className="group flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#101312]/90 p-5 backdrop-blur-md transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:border-[#AEDD00]/40 hover:bg-[#141816]"
            >
              <div>
                <p className="text-[11px] font-semibold tracking-[0.12em] text-[#AEDD00] uppercase">
                  {card.role}
                </p>
                <h3
                  className={`mt-2.5 font-display text-lg font-semibold leading-snug ${
                    card.isPlaceholder ? 'text-[#939A91]' : 'text-white'
                  }`}
                >
                  {card.name}
                </h3>
                <p className="mt-2 font-sans text-sm text-[#D6DAD2] tabular-nums">
                  {card.whatsappDisplay}
                </p>
              </div>

              <div className="mt-5 border-t border-white/[0.07] pt-4">
                {card.whatsappHref ? (
                  <a
                    href={card.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex w-full items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-2.5 text-xs font-semibold text-white transition-all duration-200 hover:border-[#AEDD00]/60 hover:bg-[#AEDD00] hover:text-[#080A09]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>WhatsApp</span>
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-75 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </a>
                ) : (
                  <span className="inline-flex w-full items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-xs font-medium text-[#939A91]">
                    <MessageCircle className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    <span>WhatsApp Pending</span>
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
