import { describe, it, expect } from 'vitest';
import { toE164, formatForDisplay, whatsAppLink } from './phone';

describe('toE164', () => {
  it('keeps an already-international number', () => {
    expect(toE164('+974 4444 5555')).toBe('+97444445555');
  });

  it('adds the default country code to a local number', () => {
    // The previous implementation stripped non-digits and produced "44445555",
    // which wa.me silently rejects.
    expect(toE164('4444 5555')).toBe('+97444445555');
  });

  it('honours an explicit region override', () => {
    expect(toE164('020 7946 0958', 'GB')).toBe('+442079460958');
  });

  it('returns null for text that is not a number', () => {
    expect(toE164('call me maybe')).toBeNull();
    expect(toE164('')).toBeNull();
    expect(toE164(undefined)).toBeNull();
  });
});

describe('formatForDisplay', () => {
  it('formats a valid number for reading', () => {
    expect(formatForDisplay('+97444445555')).toBe('+974 4444 5555');
  });

  it('falls back to the raw scan when unparseable', () => {
    expect(formatForDisplay('ext. 4021')).toBe('ext. 4021');
  });
});

describe('whatsAppLink', () => {
  it('builds a dialable link with the country code and no plus', () => {
    expect(whatsAppLink('4444 5555', 'Hi there')).toBe(
      'https://wa.me/97444445555?text=Hi%20there'
    );
  });

  it('returns null when the number cannot be dialled', () => {
    expect(whatsAppLink('not a phone', 'Hi')).toBeNull();
  });

  it('returns null when there is no message to send', () => {
    expect(whatsAppLink('4444 5555', '')).toBeNull();
  });
});
