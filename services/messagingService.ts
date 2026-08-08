import { ContactInfo, TokenClient } from '../types';

// Real integration with the Gmail API using client-side OAuth.
// The GAPI script must be loaded in index.html for `gapi` to be available.
declare const gapi: any;

/** Escape text before interpolating it into an HTML email body. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Base64url, UTF-8 safe. Replaces the deprecated `unescape` idiom. */
function base64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Encode a header value as an RFC 2047 encoded-word when it contains non-ASCII.
 * Without this, Arabic or accented business names produce mojibake subject lines.
 */
export function encodeHeader(value: string): string {
  // eslint-disable-next-line no-control-regex
  if (!/[^\x00-\x7F]/.test(value)) return value;
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

const createRfc2822Message = (from: string, to: string, subject: string, body: string): string => {
  const email = [
    `From: <${from}>`,
    `To: <${to}>`,
    'Content-type: text/html;charset=utf-8',
    'MIME-Version: 1.0',
    `Subject: ${encodeHeader(subject)}`,
    '',
    // The body is model-generated text, not trusted markup — escape it, then
    // convert newlines so the email still reads as paragraphs.
    escapeHtml(body).replace(/\r?\n/g, '<br>'),
  ].join('\r\n');

  return base64Url(email);
};

export const createGmailDraft = async (
  contact: ContactInfo,
  emailBody: string,
  fromEmail: string,
  tokenClient: TokenClient
): Promise<{ success: boolean; message: string }> => {
  if (!contact.email) {
    return { success: false, message: "Contact has no email address." };
  }
  if (!emailBody) {
    return { success: false, message: "Email body is empty." };
  }
  if (!fromEmail) {
    return { success: false, message: "Sender email is not configured." };
  }
  if (!gapi || !gapi.client || !gapi.client.gmail) {
    return { success: false, message: "Google API client not loaded or initialized." };
  }

  const subject = `Following up from ${contact.businessName || 'our meeting'}`;
  const rawMessage = createRfc2822Message(fromEmail, contact.email, subject, emailBody);

  return new Promise((resolve) => {
    // Requesting a token shows a consent popup if permissions aren't granted yet.
    tokenClient.callback = async (resp: { error?: string; access_token?: string }) => {
      if (resp.error !== undefined) {
        console.error('Google token error:', resp.error);
        resolve({ success: false, message: `Google Auth Error: ${resp.error}` });
        return;
      }

      try {
        // Authorises the subsequent API call.
        gapi.client.setToken({ access_token: resp.access_token });

        const response = await gapi.client.gmail.users.drafts.create({
          userId: 'me',
          resource: { message: { raw: rawMessage } },
        });

        if (response.result.id) {
          resolve({ success: true, message: "Email draft successfully created in your Gmail." });
        } else {
          resolve({ success: false, message: "Failed to create draft. Response was empty." });
        }
      } catch (err: any) {
        console.error('Gmail API Error:', err);
        const errorMessage = err.result?.error?.message || "An unknown error occurred with the Gmail API.";
        resolve({ success: false, message: `Gmail API Error: ${errorMessage}` });
      }
    };

    // 'consent' is only needed the first time; the token client reuses grants after that.
    tokenClient.requestAccessToken({ prompt: '' });
  });
};
