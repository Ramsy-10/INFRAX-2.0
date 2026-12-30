/**
 * Formatting and URL generation helpers for WhatsApp click-to-chat links.
 * Official format: https://wa.me/PHONENUMBER (digits only, with international country code).
 */

const ALLOWED_PHONE_INPUT_RE = /^[+\d\s().-]+$/;
const SRI_LANKAN_E164_RE = /^94[1-9][0-9]{8}$/;
const INTERNATIONAL_E164_RE = /^[1-9][0-9]{7,14}$/;

/**
 * Normalizes a raw phone number into WhatsApp's required international digit-only
 * string (e.g. "+94 77 123 4567" -> "94771234567", "077-123-4567" -> "94771234567").
 * Returns null when the input is empty or not a valid phone number.
 */
export function formatWhatsAppNumber(rawPhone: string | null | undefined): string | null {
  if (typeof rawPhone !== 'string') return null;
  const trimmed = rawPhone.trim();
  if (!trimmed || !ALLOWED_PHONE_INPUT_RE.test(trimmed)) {
    return null;
  }

  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  // Strip international dialing prefix "00" (e.g. "0094 77 123 4567" -> "94771234567")
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  if (!digits || /^0+$/.test(digits)) {
    return null;
  }

  // Handle accidental leading zero before Sri Lankan country code (e.g. "094771234567")
  if (/^094[1-9][0-9]{8}$/.test(digits)) {
    digits = digits.slice(1);
  }

  // Handle "+94 (0) 77 123 4567" where local leading 0 was left after country code 94
  if (/^940[1-9][0-9]{8}$/.test(digits)) {
    digits = `94${digits.slice(3)}`;
  }

  // Standard Sri Lankan 10-digit local format: "0771234567" or "0112345678" -> "94771234567"
  if (digits.startsWith('0')) {
    if (/^0[1-9][0-9]{8}$/.test(digits)) {
      return `94${digits.slice(1)}`;
    }
    return null;
  }

  // Sri Lankan 9-digit mobile entered without leading 0 or country code (e.g. "771234567")
  if (/^7[0-9]{8}$/.test(digits)) {
    return `94${digits}`;
  }

  // If Sri Lankan country code 94 is used, enforce exact 11-digit structure (94 + 9 digits)
  if (digits.startsWith('94')) {
    return SRI_LANKAN_E164_RE.test(digits) ? digits : null;
  }

  // General international E.164 validation (8 to 15 digits, non-zero leading digit)
  return INTERNATIONAL_E164_RE.test(digits) ? digits : null;
}

/**
 * Generates an official WhatsApp click-to-chat URL (https://wa.me/PHONENUMBER),
 * or null if no valid phone number is configured.
 */
export function buildWhatsAppChatUrl(rawPhone: string | null | undefined): string | null {
  const formatted = formatWhatsAppNumber(rawPhone);
  if (!formatted) return null;
  return `https://wa.me/${formatted}`;
}
