import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';

// Business cards routinely print numbers in local format with no country code
// ("4444 5555"). Stripping non-digits and handing the result to wa.me produces a
// link that silently opens to nothing, so numbers are parsed against a default
// region before use.

/**
 * Region assumed when a scanned number carries no country code.
 * Change this if your cards mostly come from elsewhere.
 */
export const DEFAULT_REGION: CountryCode = 'QA';

/** Normalise a scanned number to E.164 (`+97444445555`), or null if unparseable. */
export function toE164(raw: string | undefined, region: CountryCode = DEFAULT_REGION): string | null {
  if (!raw?.trim()) return null;
  const parsed = parsePhoneNumberFromString(raw, region);
  return parsed?.isValid() ? parsed.number : null;
}

/** Human-readable international format, falling back to the raw scan. */
export function formatForDisplay(raw: string | undefined, region: CountryCode = DEFAULT_REGION): string {
  if (!raw?.trim()) return '';
  const parsed = parsePhoneNumberFromString(raw, region);
  return parsed?.isValid() ? parsed.formatInternational() : raw;
}

/**
 * Build a wa.me deep link, or null when the number can't be dialled.
 * wa.me expects digits only, with country code and no leading `+`.
 */
export function whatsAppLink(
  raw: string | undefined,
  message: string | undefined,
  region: CountryCode = DEFAULT_REGION
): string | null {
  const e164 = toE164(raw, region);
  if (!e164 || !message?.trim()) return null;
  return `https://wa.me/${e164.replace('+', '')}?text=${encodeURIComponent(message)}`;
}
