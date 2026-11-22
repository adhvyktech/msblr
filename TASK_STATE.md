# Task State

## Project
- Name: MSBLR E-Directory (Maheshwari Sabha, Bengaluru)
- Purpose: community directory + business directory web app (PWA), Android/iOS apps to follow
- Branch: `main` (github.com/adhvyktech/msblr) · Live: https://msblr.com (demo data)
- Contract: signed Scope of Work §2.1–2.15, ₹55,000 + GST, Day 1 = 2026-11-06, demo milestone Day 25 = 2026-11-30
- Last updated: 2026-11-22

## Current objective
- Staff roles (super admin, admin, finance, content, ad manager) should land directly in their admin dashboard after login; heads/family/advertisers keep the member home.
- Then share demo logins with the Sabha for role testing.

## Status
- Completed (verified):
  - All scope modules built: auth/OTP, members & family & privacy, registration, payments/receipts/subscriptions, business, events/highlights/banners, trusts, contacts, ads & advertisers, notifications & wishes, admin dashboard/approvals/audit/reports/roles/settings.
  - Public visitor website (landing redesigned in Direction C, about, events, trusts, privacy/terms drafts).
  - API suite 143/143 passing; root typecheck clean (last run 2026-11-19).
  - Deployed to VPS with Docker + Caddy HTTPS; SSH hardened (key-only, no root), ufw, fail2ban; nightly backups 02:15 UTC.
- In progress:
  - Role-based landing (staff → `/admin`).
- Blocked (waiting on Sabha):
  - DLT SMS registration (real OTP), D-U-N-S, Google Play + Apple developer accounts, Firebase project.
  - Content: office-bearers, real phone, UPI ID/QR, rate card, zones, member Excel, policy decisions.

## Decisions and constraints
- Default theme Direction C; A/B switchable via `theme` setting.
- Live demo login: `DEMO_OTP_MOBILES` allowlist on server (123456 works only for 9845012345, 9900045678, 9000000*). Remove before real members onboard.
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
1. Implement staff landing on `/admin` (web routing only), typecheck, deploy, share demo logins.
2. Start Capacitor app setup + `codemagic.yaml`.
