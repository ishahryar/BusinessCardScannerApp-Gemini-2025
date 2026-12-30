# Business Card Scanner → Voice-Driven Sales CRM

> **Status:** Phase 0 is complete. The security and correctness fixes listed below
> are done and verified (`npm run verify`). Phases 1–5 have not been started —
> they depend on the four architecture decisions in *Assumptions* below, which
> are still open.
>
> **Two things remain unfixed by design and need your action:**
> 1. **Rotate your Gemini API key.** Any key used with a previously deployed build
>    should be treated as public. The build now refuses to bundle keys, but it
>    cannot un-publish one already shipped.
> 2. **Scans are still not saved.** The app no longer *claims* to save them —
>    that's the honest version, not the fixed one. Real persistence is Phase 1.

## Context

You asked how good this code is and how much better it can get. Honest answer: **what exists is a working demo, not a product.** It's ~1,100 lines that prove the Gemini OCR idea works. Every other thing you described — the database, the notes, the CRM, the voice commands, the app-store listing, reselling it to other sales teams — is not partially built. It is absent.

That is not a criticism of the effort. Demos are the right first step and the OCR prompt in `services/geminiService.ts` is genuinely decent. But you should go in knowing the gap between "this" and "what you described" is roughly 5% done, and one of the two headline features is fake.

### The three things that matter most

**1. Your CRM sync is theatre.** `services/crmService.ts:11` is this:

```ts
if (Math.random() > 0.1) {   // 90% success rate
  resolve({ success: true, message: `Successfully synced ${contactName} to ${crmName}.` });
}
```

It waits 1.5 seconds, rolls a die, and tells you it worked. No HubSpot call, no Salesforce call, no Google Contacts call. Nothing leaves the browser. If you have been scanning cards and seeing green "Successfully synced" messages, **those contacts do not exist anywhere.** Check your CRM before reading further — this is the most urgent item in this document.

**2. Nothing is saved, at all.** There is no database, no localStorage, no backend. Every scan lives in React `useState`. Close the tab and the contact is gone forever. Your stated main objective — "uploaded to my database... allow me to keep notes" — has zero lines of code behind it.

**3. Your Gemini API key is published to every visitor.** `vite.config.ts:14` inlines it into the JavaScript bundle. Anyone who opens DevTools on the deployed site can read it and bill their own usage to your account. This must be fixed before the app is deployed anywhere public, and the current key should be treated as compromised and rotated.

### Assumptions I'm making

You didn't pick from the options I offered, so I've chosen the defaults below. All four are stated so you can veto any of them before work starts:

- **Platform:** React Native + Expo. Your App Store / Play Store goal is *impossible* with the current stack — it's a web page that loads React and Tailwind from third-party CDNs. Neither store accepts that.
- **Backend:** Supabase (Postgres + auth + storage + Edge Functions). Row-level security gives you real multi-tenancy, which you need to sell this to other companies.
- **CRM role:** The app *is* the CRM. A scanner that syncs to HubSpot is a feature someone else will bundle for free. A voice-driven sales CRM is a product you can charge for.
- **Scope now:** Phase 0 + Phase 1 below.

**Phases 0 and 1 are platform-agnostic** — the server-side Gemini function and the database schema are 100% reused whether the client ends up React Native or web. So the platform decision can wait until Phase 2 without wasting a day of work. That's deliberate.

---

## Full code audit

### Security — fix before any public deploy

✅ = fixed in Phase 0 · ⚠️ = partially addressed · unmarked = outstanding


| # | Issue | Location |
|---|---|---|
| S1 ✅ | Gemini API key inlined into the client bundle; readable by any visitor. Rotate the key. | `vite.config.ts:14-16` |
| S2 ⚠️ | Google ID token decoded with `atob()` and trusted without signature verification. Any user can forge an identity by editing the JWT payload. Harmless today (display only), a real auth bypass the moment a backend exists. | `components/ConnectAccounts.tsx:42` |
| S3 ✅ | `cdn.tailwindcss.com` is explicitly not for production; React is fetched at runtime from `aistudiocdn.com` via importmap. Third-party CDN compromise = full app compromise. Also means `package.json` deps and importmap deps can silently diverge. | `index.html:6, 28-37` |
| S4 ⚠️ | No Content-Security-Policy, no Subresource Integrity on any external script. | `index.html` |
| S5 ✅ | AI-generated text interpolated into HTML email with only `\n → <br>`, no escaping. Model output containing `<` corrupts the email. | `services/messagingService.ts:16` |
| S6 | OAuth Client ID committed to git. Client IDs are public by design so this is low severity, but it's committed alongside a comment claiming it's a non-working placeholder — it isn't. | `config.ts:11` |

### Correctness bugs

All of the below are fixed and covered by `npm run verify`.


| # | Bug | Location |
|---|---|---|
| B1 ✅ | **Camera shows a black screen on first use.** `videoRef` is only mounted inside the `useCamera ? ...` branch, so `videoRef.current` is `null` when `startCamera` runs. The `srcObject` assignment at line 25 is skipped, then line 32 mounts a `<video>` that was never given the stream. Verified by reading the render tree. | `ImageCapture.tsx:24-32, 79-82` |
| B2 ✅ | **iPhone uploads send the wrong MIME type.** Uploads accept `image/*` but `geminiService` hardcodes `mimeType: 'image/jpeg'`. HEIC is the iPhone camera default — those scans fail or silently degrade. | `geminiService.ts:40`, `ImageCapture.tsx:117` |
| B3 ✅ | **Camera never released.** No unmount cleanup; `stopCamera` only fires on button press. Navigate away mid-scan and the camera light stays on. | `ImageCapture.tsx:39-45` |
| B4 ✅ | **`SETUP_REQUIRED` state is unreachable.** Guard checks `.includes("YOUR_GOOGLE_CLIENT_ID")` but `config.ts` holds a real ID, so it's always `false`. An entire screen is dead code. | `App.tsx:18` |
| B5 ✅ | **App white-screens with no message if the API key is missing.** `geminiService.ts:5` throws at module import, before React mounts. There's no `.env` in the repo, so this is what a fresh clone does *today*. | `geminiService.ts:5-7` |
| B6 ✅ | **WhatsApp links break for local numbers.** `replace(/\D/g,'')` strips the `+` and adds no country code, so a Qatar number `4444 5555` becomes `44445555` and `wa.me` rejects it. Needs `libphonenumber-js` with a default region. | `ResultsDisplay.tsx:126` |
| B7 ✅ | `responseSchema` declares no `required` fields — Gemini may legally return `{}` and it'll be treated as a successful scan. | `geminiService.ts:10-35` |
| B8 ✅ | `response.text.trim()` throws a `TypeError` if the response is empty or safety-blocked; surfaces as the generic "model might be busy". | `geminiService.ts:76` |
| B9 ✅ | Non-ASCII email subjects aren't RFC 2047 encoded — Arabic and accented business names produce mojibake subject lines. | `messagingService.ts:14` |
| B10 ✅ | Full-resolution phone photos (12MP+) are base64'd and uploaded whole. Slow on mobile data and materially more expensive per scan. Downscale to ~1600px first. | `ImageCapture.tsx:55` |
| B11 ✅ | GSI script polled every 100ms forever with no timeout if it never loads. | `ConnectAccounts.tsx:23-31` |
| B12 ✅ | `useEffect` depends on `onComplete`, an unmemoized inline prop, so `google.accounts.id.initialize` re-runs on every parent render. | `ConnectAccounts.tsx:84` |
| B13 ✅ | `alert()` used for camera errors; blocks the JS thread and looks unprofessional. | `ImageCapture.tsx:35` |
| B14 ✅ | No React error boundary — any render error is a blank white page. | `index.tsx` |

### Engineering hygiene

- ✅ **Zero tests.** No test runner, no CI, no lint, no `typecheck` script. Now: Vitest, 14 tests, GitHub Actions CI, `npm run verify`.
- ✅ **`@types/react` was never installed and `strict` was off.** The project had never been typechecked even once — enabling `strict` surfaced this immediately. Now installed, strict on, `tsc --noEmit` clean.
- ✅ **`animate-fade-in` was used by six components but never defined**, in the CDN config or anywhere else. It silently did nothing. Now a real keyframe animation, with a `prefers-reduced-motion` opt-out.
- `types.ts` hand-rolls an ambient `declare namespace google` instead of using `@types/google.accounts`. It will silently drift from the real API. *(outstanding)*
- `Crm.NONE = 'Select CRM'` — a UI placeholder string used as a data enum value. Presentation leaking into the model. *(outstanding)*
- ✅ `README.md` was the unmodified AI Studio scaffold and documented none of this.

### What Phase 0 delivered

| Change | Where |
|---|---|
| Production builds refuse to bundle the API key, and warn loudly if one is set | `vite.config.ts` |
| CI gate that greps the built bundle for credentials and fails the build | `scripts/check-bundle-secrets.mjs` |
| Fake CRM sync deleted; UI now states plainly that nothing is saved | `services/crmService.ts`, `ResultsDisplay.tsx` |
| Camera preview fixed, released on unmount, errors shown inline not via `alert()` | `components/ImageCapture.tsx` |
| Images downscaled to 1600px JPEG with EXIF rotation applied; HEIC handled | `lib/image.ts` |
| Phone numbers parsed to E.164 so WhatsApp links work for local-format numbers | `lib/phone.ts` |
| Gemini client lazily built, schema `required`, empty-response guard, retry with backoff | `services/geminiService.ts` |
| HTML escaping and RFC 2047 subject encoding for outbound mail | `services/messagingService.ts` |
| Tailwind compiled at build time; CDN script and duplicate-React importmap removed | `index.css`, `index.html` |
| Error boundary so render failures show a message instead of a white page | `components/ErrorBoundary.tsx` |

### The architecture problem (bigger than any single bug)

`App.tsx` is a one-way funnel: `Connect → Profile → Capture → Results → (reset, everything discarded)`.

There is no contact list. No search. No way to reopen a contact you scanned yesterday. No notes field. No follow-up date. No pipeline stage. You are forced to sign into Google *before* you're allowed to scan anything. Your profile is re-typed from scratch every session.

This is a correct architecture for demonstrating OCR and a wrong one for the product you described. Phase 1 replaces it rather than extending it — that's why this is a rebuild plan and not a bug-fix list.

---

## Build plan

### Phase 0 — Stop the bleeding (~2 days)

Everything here is throwaway-proof: it stays valid on any client platform.

1. Rotate the Gemini API key. Assume the current one is public.
2. Create the Supabase project. Move the Gemini call into an Edge Function (`supabase/functions/scan-card/`) that holds the key server-side; the client posts an image and receives JSON. Fixes **S1**.
3. Delete `services/crmService.ts` outright. A function that lies about success is worse than no function — it costs you real leads. Replace with a Supabase insert in Phase 1. Fixes **the fake sync**.
4. Fix **B1** (camera black screen), **B2** (HEIC), **B3** (camera release), **B5** (white screen), **B10** (downscale before upload) — these five make the existing demo actually usable while the rest is built.
5. Add `typecheck`, `lint`, and `test` scripts plus a GitHub Actions workflow that runs them on every push. Adding this now is ~1 hour; adding it after Phase 3 is a week.

### Phase 1 — Make it real (~2 weeks)

**Schema** (`supabase/migrations/`), multi-tenant from line one via row-level security keyed on `auth.uid()`:

```
organizations   id, name, plan, created_at
profiles        id → auth.users, org_id, full_name, role
contacts        id, org_id, owner_id, person_name, designation, company,
                email, phone_e164, website, socials jsonb, industry,
                stage, source, card_image_path, created_at
notes           id, contact_id, author_id, body, source (voice|typed), audio_path, created_at
tasks           id, contact_id, assignee_id, title, due_at, status, completed_at
interactions    id, contact_id, channel (email|whatsapp|call), direction, body, occurred_at
```

Every table gets an RLS policy scoped to `org_id`. This is what makes the app sellable to other companies — retrofitting tenancy later is a rewrite.

**Client work:**
- Supabase Auth replaces the hand-rolled GSI flow, fixing **S2**. Scanning no longer requires sign-in first.
- Scan result → editable review screen → saved row. Nothing is ever lost to a page refresh again.
- **Contact list** with search and filter — the single biggest missing screen.
- **Contact detail** with notes timeline, follow-up date, and pipeline stage.
- Persist the user profile to `profiles` instead of re-asking every session.
- Fix **B6** with `libphonenumber-js` (default region QA), **B7**–**B9**, **B11**–**B14**.
- Store card images in Supabase Storage — you'll want to re-OCR when models improve.

**Deliverable:** you can scan a card, add a note, set a follow-up, and find that contact again next week on another device. That's the point at which it stops being a demo.

### Phase 2 — Native app (~3 weeks)

Port to React Native + Expo, reusing `types.ts`, the Gemini prompt, and the entire Supabase layer unchanged.

- `expo-camera` with batch mode — scan ten cards in a row at an event without stopping.
- Offline-first queue. **Trade show halls have no signal, and that's exactly where business cards are collected.** Scans queue locally and sync when connectivity returns. This one feature will matter more in practice than anything else in this phase.
- Push notifications for due follow-ups.
- Native share-sheet import so you can scan a photo already in your camera roll.
- EAS Build → TestFlight and Play Internal Testing.

### Phase 3 — Voice (~2-3 weeks) — the feature you actually want

Two distinct modes, because they have different requirements:

**Voice notes (build first).** After a call, hold a button and talk. Audio → Gemini → structured output: a cleaned note, an extracted follow-up action, a parsed due date ("chase him Tuesday" → an actual timestamp), and a suggested pipeline stage. Review screen, then save. This is high value and low risk because there's always a confirmation step.

**Voice commands (build second).** "Next call." "Mark as qualified." "Remind me Thursday." A wake-word-free push-to-talk that maps speech to intents against a defined schema, executing directly. Riskier — a misheard command shouldn't silently mutate your pipeline — so destructive intents get spoken confirmation.

**Call mode**, which is the workflow you described: the app builds today's call list from due follow-ups, then loops — show contact → you call → you speak the outcome → it updates the record and advances. Hands-free through an entire calling session.

### Phase 4 — Automation & outreach (~2 weeks)

- Move Gmail sending server-side (fixes **S5**), add sequences and templates.
- WhatsApp Business Cloud API for real sends. **Note:** `wa.me` links, which the app uses now, cannot be automated — they require a manual tap every time. Real automation needs the Business API and pre-approved message templates. Budget approval time for this; it is not instant.
- Rules: no reply in 3 days → auto follow-up.
- Pipeline dashboard and conversion reporting.

### Phase 5 — Commercial launch (~3 weeks)

- Stripe subscriptions, seat management, team invitations.
- **Legal — do not skip.** You will be storing personal data about people who never signed up for your app, and then selling that capability to other companies. That needs: privacy policy, terms, DPA, a documented lawful basis for processing scanned contacts, deletion/export flows, and Qatar PDPL compliance (plus GDPR if you sell into Europe). Both app stores require a Data Safety declaration that must match what the app actually does. I'll run the `launch-ready-audit` skill against the finished build before submission.
- App Store and Play Store submission, onboarding, docs, support.

---

## Effort and cost

| Phase | Time | Result |
|---|---|---|
| 0 | 2 days | Secure, key rotated, no fake sync, camera works |
| 1 | 2 weeks | Real product for you personally |
| 2 | 3 weeks | Native apps, offline, on your phone |
| 3 | 2-3 weeks | Voice-driven — the thing you asked for |
| 4 | 2 weeks | Automated outreach |
| 5 | 3 weeks | Sellable to other businesses |

**~12-13 weeks to a store-listed, sellable product.** Phases 0-1 alone (~2.5 weeks) get you something that genuinely stops leads falling through the cracks.

Running costs at your own usage are near zero — Supabase free tier, Gemini Flash at roughly $0.001/scan. Budget ~$25/month for Supabase Pro plus $99/yr Apple and $25 one-off Google once you have customers.

---

## Files

**Delete:** `services/crmService.ts` (fabricates success), `config.ts` (superseded by Supabase auth).

**Rewrite:** `App.tsx` (linear funnel → navigation + list/detail), `services/geminiService.ts` (client SDK → Edge Function call), `services/messagingService.ts` (client GAPI → server-side send), `index.html` (drop CDN Tailwind and importmap, add CSP), `README.md`.

**Keep and extend:** `types.ts` (drop the ambient `google` namespace, add DB types), all of `components/icons/`, the OCR prompt in `geminiService.ts:46-64` — genuinely good, moves to the Edge Function nearly verbatim.

**New:** `supabase/migrations/`, `supabase/functions/scan-card/`, `supabase/functions/voice-note/`, `lib/db/`, `components/ContactList.tsx`, `components/ContactDetail.tsx`, `components/VoiceRecorder.tsx`, `.github/workflows/ci.yml`, tests.

---

## Verification

**Phase 0**
- `npm run build && grep -rE "AIza[0-9A-Za-z_-]{35}" dist/` → **must return nothing.** This is the check that proves the key leak is closed.
- Old key revoked in Google Cloud Console; app still scans on the new server-side one.
- Camera opens to a live preview on first tap, on a real phone (regression test for **B1** — this passes trivially on desktop, so test on a phone).
- Upload a HEIC photo straight from an iPhone → correct extraction (**B2**).
- Navigate away mid-scan → camera indicator goes out (**B3**).
- `npm run typecheck && npm run lint && npm test` green in CI.

**Phase 1**
- Scan → save → hard refresh → contact still listed. (Fails today by design.)
- Sign in as a second user in a different org → cannot see the first user's contacts. Verify with a direct SQL query as that user, not just the UI — RLS is the security boundary and the UI hiding rows proves nothing.
- Add a note and a follow-up date; both survive sign-out and sign-in on a different device.
- Qatar local number → WhatsApp link opens the correct chat (**B6**).
- Unit tests: phone normalisation, schema validation, RFC 2047 subject encoding.

**Phase 2** — Airplane mode: scan 5 cards, confirm all 5 queue; re-enable network, confirm all 5 sync exactly once (no duplicates on retry).

**Phase 3** — Fixed set of ~20 recorded voice notes as a regression suite; assert extracted action, date parsing, and stage against expected values. Confirm destructive intents always require confirmation.

**Phase 5** — `launch-ready-audit` skill run clean; Data Safety declarations match actual behaviour; deletion and export flows verified end-to-end.
