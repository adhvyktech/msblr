# Task State

## Project
- Name: MSBLR E-Directory (Maheshwari Sabha, Bengaluru)
- Purpose: community directory + business directory web app (PWA), Android/iOS apps to follow
- Branch: `main` (github.com/adhvyktech/msblr) · Live: https://msblr.com (demo data)
- Contract: signed Scope of Work §2.1–2.15, ₹55,000 + GST, Day 1 = 2026-11-06, demo milestone Day 25 = 2026-11-30
- Last updated: 2026-11-22

## Current objective
- Sabha answers `../Questions_for_Sabha.txt` (data fixes, admin team, settings, DLT/D-U-N-S/stores).
- Next build work: Capacitor Android/iOS apps + Codemagic.

## Status
- Completed (verified):
  - All scope modules built: auth/OTP, members & family & privacy, registration, payments/receipts/subscriptions, business, events/highlights/banners, trusts, contacts, ads & advertisers, notifications & wishes, admin dashboard/approvals/audit/reports/roles/settings.
  - Staff roles land on `/admin` after login (verified live for all 7 demo roles, 2026-11-22); "Member app" switch per tab.
  - 2026-12-04: real member import on production — 1,359 families, 2,654 persons, 1,354 head logins, 1,242 photos (MEMBERS-only); demo data wiped; demo OTP allowlist removed; 0 staff accounts. Backups before (20261204-144517) and after (20261204-151355). Bundle built by Antigravity (`scripts/import-members/build-bundle.mjs`), importer `apps/api/scripts/import-members.ts`; bundle deleted from server.
  - 2026-12-04: added 12 new members from the Sabha 30-Nov file (now 1,371 families / 2,677 persons); K-089 email NOT changed (typo in source). 15 members missing from the 30-Nov file and B-209/B-210 await Sabha answers. Staff login: email/password at /admin-login (adhvyktech@gmail.com super admin).
  - 2026-12-05: mobile app v1.0.0 in APP MODE — bundled, login-first (no website landing), API at https://msblr.com with app refresh tokens (X-Msblr-Client: app) + CORS for app origins; Capacitor 9 SystemBars insetsHandling=css. Tested on a Xiaomi (Android 14) over USB: login, all 5 tabs, back/exit, admin dashboard + drawer, live-server reachability. Final APK: ../MSBLR-app-v1.0.0-debug.apk. Test-against-local build: `CAP_APP_TEST=1` + `npm run build:app-test` + `adb reverse tcp:4000 tcp:4000`.
  - 2026-12-05: live admin walkthrough on emulator (read-only, user signed in): 21 admin screens + member tabs load without errors. Fixed: phone card tables, filter sheet, More menu, office-bearer email accounts (Admin → Roles → Staff), no pinch-zoom in app, overflow guard, highlights/trusts/banners phone layouts, tab strips, staff accounts without family. Re-crawl clean.
  - Public visitor website (landing redesigned in Direction C, about, events, trusts, privacy/terms drafts).
  - API suite 143/143 passing; root typecheck clean (last run 2026-11-19).
  - Deployed to VPS with Docker + Caddy HTTPS; SSH hardened (key-only, no root), ufw, fail2ban; nightly backups 02:15 UTC.
- In progress:
  - Sabha demo review.
- Blocked (waiting on Sabha):
  - DLT SMS registration (real OTP), D-U-N-S, Google Play + Apple developer accounts, Firebase project.
  - Content: office-bearers, real phone, UPI ID/QR, rate card, zones, member Excel, policy decisions.

## Decisions and constraints
- Default theme Direction C; A/B switchable via `theme` setting.
- No login possible until DLT SMS is live (no OTP bypass on production). Then create staff accounts from the Sabha admin list.
- iOS builds via Codemagic cloud (no Mac).
- No Claude attribution in commits.

## Validation
- Last full run: `npx vitest run` (apps/api) 143 passed; `npm run typecheck` 0 errors; live HTTP checks on msblr.com OK.
- Not yet tested: Capacitor apps (not started), real SMS provider, FCM push.

## Risks / open questions
- D-U-N-S delay may push store submission; fallback = publish under Adhvyk accounts and transfer.
- Production-only seed (reference data without demo families) not yet written — needed before real go-live.
- No off-server backup copy or uptime monitoring yet.

## Exact next action
1. User decides: demo copy (demo.msblr.com, sample data, OTP 123456) and/or email logins for named office-bearers.
2. Codemagic setup (connect repo, upload keystore; Firebase + ASC key when Sabha accounts exist).
3. Apply Sabha answers (Questions_for_Sabha.txt).

## 2026-12-10 — Firebase push enabled
- Firebase project `msblr-e-directory` (Sabha Gmail). Files kept outside the repo in `..\firebase\`.
- Production: `FCM_SERVICE_ACCOUNT` added to `deploy/.env.production` (backup `.env.production.bak-*` on server), API recreated; Google auth verified OK.
- Android: `google-services.json` copied into `apps/web/android/app/` (gitignored); APK `MSBLR-app-v1.0.1-push-debug.apk` built. Not yet installed/tested on a device (0 device tokens so far).
- Todo: Codemagic env group `firebase` → `GOOGLE_SERVICES_JSON` (base64) for release builds; iOS plist + APNs key after Apple account.

## 2026-12-12 — UI redesign, Direction D "Nimantran" (branch `ui-d-nimantran`)
- Own concept, separate from the Antigravity directions in `docs/ui-redesign/`, which are left untouched. It is built from the logo's saffron, gold foil and cream: ivory card stock, foil hairlines, saffron gradients on buttons, and no flat colour-filled cards. Notes and previews (Home, Members list, Family profile) are in `docs/ui-d-nimantran/`.
- Switchable: theme `d` added to the `theme` setting. Admin → Settings → Appearance → C restores the old UI instantly, and `?theme=c|d` previews per session. Baseline is still at tag `ui-v1-baseline` / branch `ui-v1-backup`.
- Checks: `npm run typecheck` clean; API `admin.test.ts` + `auth.test.ts` 52/52; web vitest 4/4. Not run: full API suite, `npm run build`, device/APK.
- Not done: public website (landing) restyle; production deploy (needs approval).
- Motion add-on (user asked for gradients, "pulse radiator" and livelier animation): a motion layer in `theme-d.css` (breathing canvas glow, radiating waves round the medallion/birthdays/profile, live dots, badge pulse, button sheen, foil shimmer, rotating foil rims, card lift, ring ripples, page/list cascade, Ken Burns) plus `components/ui/Motion.tsx` (`Waves`, `CountUp`). Transform/opacity only; all off under reduced motion; D only. Business cover/logo, WhatsApp button and event date boxes moved off solid fills.
- Design samples awaiting the Sabha's approval: `docs/ui-d-nimantran/motion-samples.html` (live animations), `samples/` (49 screens, phone + web, member + admin), `overview-mobile.jpg`, `overview-web.jpg`. Checks: web `tsc --noEmit` clean. Not run: full API suite, `npm run build`, device test.
- 2026-12-12: D + motion approved by the user ("finalize and implement"). Backups verified: `ui-v1-baseline` tag, `ui-v1-backup` branch and `main` all at `fad43a0` (also on origin). Rollback tested locally through the real setting (super admin PUT theme c → old UI renders; d → Nimantran). Checks: `npm run typecheck` clean, `npm run build` OK, API vitest 172/172 (after fixing a pre-existing leak: admin.test changed the UPI setting without restoring it, breaking payments.test), web vitest 4/4. Not done: merge to main, production deploy, switching production's theme setting — waiting for approval. Deploy/rollback steps: `docs/ui-d-nimantran/README.md` → "Going live and rolling back".
- 2026-12-12 (later): public website (landing, about, events, trusts, legal, register) brought into D (`Landing.tsx` hook classes + landing block in `theme-d.css`; A/B/C unchanged, checked `?theme=c`). Local-test APK built: `../MSBLR-app-D-localtest-debug.apk` (needs `adb reverse tcp:4000 tcp:4000`; gradle needs `JAVA_HOME` = Android Studio `jbr` (JDK 21) and `ANDROID_HOME`). Headless crawl of every reachable screen (super admin: 25 admin + member pages at 1280 and 390 px; logged-out public pages): no exceptions, no console errors, no failing API calls, no horizontal overflow, all in theme D. Device test pending (phone not yet connected); then merge, push, deploy, set D live.
- 2026-12-12 GO-LIVE: `ui-d-nimantran` fast-forwarded into `main` and pushed; deployed to msblr.com (no seed). Live `theme` setting switched c → d (audit-log row "Theme switched to D (Nimantran) at go-live"). Rollback: Admin → Settings → Appearance → C, or deploy tag `ui-v1-baseline` (set theme C first).
- Demo content on production (and local): `apps/api/prisma/demo-media.ts` (additive, re-runnable; `--remove` undoes) — 2 image home banners, 3 live ads (HOME_CAROUSEL, WEB_SIDE, APP_CARD) with creatives, 3 events with posters, photos on 3 highlights. Run on server: `docker compose ... exec -T api npx tsx prisma/demo-media.ts`. Public site hides highlight photos until Admin → Settings → Public website → "Show highlight photos" is on (privacy default, left off).
- OTP autofill: Android app = native `SmsConsentPlugin` (SMS User Consent API), Android Chrome = WebOTP, iPhone = one-time-code. Needs the real SMS gateway + DLT template with the last line `@msblr.com #{#var#}` (`otpMessage()` in `apps/api/src/lib/sms.ts`, LAUNCH_CHECKLIST §1). Plugin verified to load/start on a Xiaomi (Android 14); end-to-end not testable until SMS is live.
- Live app build: `../MSBLR-app-v1.1.0-nimantran-debug.apk` (API https://msblr.com). Device test (local-test APK, super admin): all 25 admin screens + member screens open with no errors/overflow, theme D.
