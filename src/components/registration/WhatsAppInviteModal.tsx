import { X } from 'lucide-react';
import { useEffect } from 'react';
import type { WhatsAppGroupInvitation } from '../../lib/registrationWhatsapp';

export function WhatsAppLogoIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.79 14.01c-.24.68-1.42 1.3-1.97 1.38-.52.08-1.18.11-1.9-.12-.44-.14-1-.33-1.72-.64-3.03-1.31-5.01-4.37-5.16-4.57-.15-.2-1.23-1.64-1.23-3.13 0-1.49.78-2.22 1.06-2.52.28-.3.61-.38.81-.38.2 0 .41 0 .59.01.19.01.44-.07.69.53.26.62.88 2.14.95 2.3.08.15.13.34.03.54-.1.2-.15.33-.3.5-.15.17-.32.38-.45.51-.15.15-.31.31-.13.62.18.3.79 1.3 1.7 2.11 1.17 1.04 2.15 1.36 2.46 1.51.31.15.49.13.67-.08.18-.2.78-.91.99-1.22.21-.31.41-.26.69-.15.28.1 1.78.84 2.09.99.3.15.51.23.58.36.08.13.08.74-.16 1.42z" />
    </svg>
  );
}

interface WhatsAppInviteModalProps {
  isOpen: boolean;
  invitations: WhatsAppGroupInvitation[];
  registrationCode: string;
  competitionTitle: string;
  onClose: () => void;
}

export function WhatsAppInviteModal({
  isOpen,
  invitations,
  registrationCode,
  competitionTitle,
  onClose,
}: WhatsAppInviteModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || invitations.length === 0) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ix-whatsapp-popup-heading"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#080A08]/85 p-4 backdrop-blur-md"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-xl border border-[#AEDD00]/45 bg-[#151715] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.8)] sm:p-8">
        {/* Subtle top accent bar */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#AEDD00]/80 via-[#25D366] to-[#AEDD00]/80"
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close popup"
          className="absolute top-4 right-4 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#92978F] transition hover:bg-[#1B1E1B] hover:text-[#F4F5F0]"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <div className="inline-flex h-14 w-14 items-center justify-center rounded-full border border-[#25D366]/45 bg-[#25D366]/15 text-[#25D366] shadow-[0_0_28px_rgba(37,211,102,0.2)]">
            <WhatsAppLogoIcon className="h-7 w-7" />
          </div>

          <p className="ix-kicker mt-4">
            Registration Saved · {registrationCode}
          </p>

          <h2
            id="ix-whatsapp-popup-heading"
            className="mt-2 font-display text-2xl font-bold tracking-tight text-[#F4F5F0] sm:text-3xl"
          >
            You&apos;re Almost There!
          </h2>

          <p className="mt-1.5 text-xs font-medium text-[#AEDD00]">
            {competitionTitle}
          </p>

          <p className="mt-4 text-sm leading-relaxed text-[#D1D4CC]">
            Joining the official WhatsApp group is essential. All future
            competition announcements, important updates, instructions and
            notifications will be shared through this group. Make sure you join
            to stay informed and avoid missing important details.
          </p>

          <div className="mt-6 w-full space-y-3">
            {invitations.map((invite) => (
              <div
                key={invite.key}
                className={
                  invitations.length > 1
                    ? 'rounded-lg border border-[#F4F5F0]/10 bg-[#0F110F] p-3.5 text-left'
                    : ''
                }
              >
                {invitations.length > 1 && (
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#AEDD00]">
                    {invite.categoryLabel} Category
                  </p>
                )}
                <a
                  href={invite.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-lg bg-[#1CA64C] px-6 py-3 font-sans text-sm font-bold text-white shadow-[0_10px_28px_rgba(28,166,76,0.3)] transition hover:bg-[#20B856] hover:shadow-[0_12px_32px_rgba(32,184,86,0.38)] active:translate-y-px"
                >
                  <WhatsAppLogoIcon className="h-5 w-5 shrink-0" />
                  <span>Join WhatsApp Group</span>
                </a>
                {invitations.length === 1 && (
                  <p className="mt-2 text-xs font-medium text-[#92978F]">
                    {invite.networkName}
                  </p>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="mt-5 text-xs font-medium text-[#92978F] underline underline-offset-4 transition hover:text-[#D1D4CC]"
          >
            I&apos;ll Join Later
          </button>
        </div>
      </div>
    </div>
  );
}
