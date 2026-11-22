# Architecture Reference (verified against code, 2026-11-22)

## Product
- Purpose: Maheshwari Sabha, Bengaluru e-directory — member families, business directory, events, trusts, subscriptions with UPI proof + receipts, ads, notifications.
- Roles (seeded): `super_admin`, `admin`, `finance`, `content` (zone-scoped), `ad_manager` (staff); `head`, `family_viewer`, `advertiser` (non-staff). Permissions are strings in `packages/shared/src/perms.ts`, bundled per role in DB.
- Public visitors: landing site (`/`, `/about`, `/public-events`, `/trusts-info`, `/privacy`, `/terms`), registration, advertiser sign-up.

## Stack
- Frontend: React 18, Vite 6, TypeScript, Tailwind 3.4 mapped to CSS variables (`apps/web/src/app/theme.css`, themes a/b/c), React Router 6, TanStack Query 5, react-i18next (en, hi), PWA (vite-plugin-pwa).
- Backend: Fastify 5, TypeScript (tsx), Zod validation, Prisma 6.
- Database: PostgreSQL (dev: `embedded-postgres` via `scripts/dev-db.mjs`, port 54329; prod: postgres:16 container).
- Auth: mobile + OTP only; 15-min JWT access token + rotating refresh token (httpOnly cookie `msblr_rt`, hashed in `Session`).
- Hosting: Hostinger VPS, Docker Compose (`deploy/`): db, api, web (static build copier), Caddy (HTTPS, serves web, proxies `/api` + `/files`).
- External: SMS provider pluggable (`lib/sms.ts`, console until DLT), FCM optional (`lib/push.ts`).

## Repository map
| Path | Responsibility |
|---|---|
| `apps/api/src/server.ts` | `buildApp()`; auto-registers `src/modules/*/routes.ts` at `/api/<folder>` (+ optional `rootRoutes`) |
| `apps/api/src/lib/` | env, prisma, auth/RBAC, audit, privacy, files, sms, push, pdf, excel, settings, pagination, errors |
| `apps/api/src/modules/` | 25 modules (auth, me, members, family, registrations, payments, receipts, subscriptions, business, events, highlights, banners, home, trusts, contacts, ads, advertisers, notifications, dashboard, approvals, audit, reports, roles, settings, public, files) |
| `apps/api/src/jobs/` | node-cron jobs: wishes, subscriptions, ads-lifecycle, ads-rollup, content-staleness (run when `JOBS_ENABLED=true`) |
| `apps/api/prisma/` | `schema.prisma`, migrations, `seed.ts` (reference + demo data; wipes demo tables) |
| `apps/api/test/` | Vitest + `app.inject()` suites per module; `setup.ts` migrates/truncates/seeds a `*_test` DB |
| `apps/web/src/app/` | router (glob-registers `features/*/routes.tsx`), theme loader, i18n |
| `apps/web/src/components/` | `ui/` kit, `layout/` (MemberLayout, AdminLayout, AuthLayout, PublicLayout) |
| `apps/web/src/features/` | one folder per feature: pages, `api.ts`, `routes.tsx`, `nav.ts` (admin sidebar), `i18n/` |
| `packages/shared` | Zod schemas, enums, permission constants |
| `deploy/` | Dockerfiles, compose, Caddyfile, backup.sh, DEPLOY.md |

## Data and request flow
- Browser → Caddy → `/api/*` Fastify (JSON `{data}` / `{error:{code,message}}`) → Prisma → Postgres.
- Files: uploads stored under `UPLOAD_DIR`; served by `GET /files/:id` with visibility PUBLIC / MEMBERS / PRIVATE + registered access rules.
- Web: features fetch via `@/lib/api` (Bearer token, auto-refresh on 401) with TanStack Query.

## Security boundaries
- Authorization: `authenticate`, `requirePerm`, `requireStaff`, `requireHead` preHandlers; staff = any role with `isStaff`.
- Privacy: member-facing person data via `toPublicPerson` (per-field PrivacySetting); search never matches hidden fields.
- Audit: every write records `AuditLog` (append-only, no update/delete routes).
- Secrets (names only): `apps/api/.env` (dev), `deploy/.env.production` (server only, mode 600). Never commit or print.

## Development commands
- Install `npm install` · DB `npm run db:start` · Migrate/seed `npm run db:migrate && npm run db:seed`
- Dev `npm run dev` · Typecheck `npm run typecheck` · Test `cd apps/api && npx vitest run` · Build `npm run build`

## Known constraints
- No linter configured.
- Demo OTP allowlist (`DEMO_OTP_MOBILES`) active on production until DLT SMS is approved.
