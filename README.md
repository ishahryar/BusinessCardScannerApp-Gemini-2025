# Gemini Contact Scanner

Scan a business card, sign board, or any printed contact details with your camera.
Gemini extracts the contact information and drafts a personalised outreach email
and WhatsApp message.

> **Current status: working prototype, not a product.**
>
> Scanned contacts are **not saved anywhere** — there is no database yet, so
> everything is lost on reload. The roadmap to a real product (persistence,
> notes, follow-ups, voice control, native apps) is in
> [`docs/AUDIT-AND-ROADMAP.md`](docs/AUDIT-AND-ROADMAP.md).

## What works today

- Camera capture and file upload, including HEIC photos from iPhones
- OCR and structured extraction: name, designation, company, email, phone,
  website, socials, industry
- AI-drafted intro email and WhatsApp message tailored to your business profile
- Gmail draft creation via Google OAuth
- WhatsApp deep link with proper country-code handling

## What doesn't

- **No persistence.** No database, no contact list, no search, no notes.
- **No CRM sync.** The previous build simulated this and reported false success;
  the simulation has been removed rather than left in place.
- **No voice control**, no follow-up scheduling, no native apps.

## Running locally

**Prerequisites:** Node.js 20+

```bash
npm install
cp .env.example .env.local   # then add your GEMINI_API_KEY
npm run dev
```

Get a Gemini key at <https://aistudio.google.com/apikey>.

For Google Sign-In, replace the OAuth client ID in `config.ts` with one from your
own Google Cloud project, and add your dev origin (`http://localhost:3000`) to its
Authorized JavaScript origins. The in-app troubleshooting panel walks through this.

## Security: the API key is dev-only

`vite.config.ts` inlines `GEMINI_API_KEY` into the browser bundle in development.
That is fine locally and **not** fine in production — anyone who opens DevTools
could read it and bill usage to your account.

Production builds therefore **refuse to bundle the key**, and `npm run check:secrets`
greps the built output and fails CI if a credential appears in it. Scanning will
not work in a production build until the Gemini call is moved behind a server-side
endpoint (Phase 0 of the roadmap).

If you have previously deployed this app publicly, **rotate your key** — assume it
is already public.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server on port 3000 |
| `npm run build` | Production build |
| `npm run typecheck` | `tsc --noEmit`, strict mode |
| `npm test` | Vitest unit tests |
| `npm run check:secrets` | Fail if credentials are present in `dist/` |
| `npm run verify` | Typecheck + test + build + secret check |

## Layout

```
lib/          image normalisation, phone parsing (unit tested)
services/     Gemini extraction, Gmail drafts, CRM stub
components/   UI, including icons/
scripts/      build-time security checks
docs/         audit and product roadmap
```
