import { describe, it, expect } from 'vitest';
import { escapeHtml, encodeHeader } from './messagingService';

describe('escapeHtml', () => {
  it('neutralises markup in model-generated bodies', () => {
    // The email body is AI output interpolated into an HTML message. Before
    // escaping, a stray angle bracket corrupted the rendered email.
    expect(escapeHtml('<b>Hi</b> & welcome')).toBe('&lt;b&gt;Hi&lt;/b&gt; &amp; welcome');
  });

  it('escapes quotes', () => {
    expect(escapeHtml(`"quoted" and 'single'`)).toBe('&quot;quoted&quot; and &#39;single&#39;');
  });

  it('leaves plain text untouched', () => {
    expect(escapeHtml('Hello there')).toBe('Hello there');
  });
});

describe('encodeHeader', () => {
  it('leaves ASCII subjects as-is', () => {
    expect(encodeHeader('Following up from Acme')).toBe('Following up from Acme');
  });

  it('encodes non-ASCII subjects as RFC 2047 encoded-words', () => {
    // Without this, Arabic and accented business names arrived as mojibake.
    const encoded = encodeHeader('متابعة');
    expect(encoded).toMatch(/^=\?UTF-8\?B\?.+\?=$/);

    const payload = encoded.slice('=?UTF-8?B?'.length, -'?='.length);
    expect(new TextDecoder().decode(Uint8Array.from(atob(payload), c => c.charCodeAt(0)))).toBe('متابعة');
  });
});
