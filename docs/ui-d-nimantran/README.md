# Direction D — "Nimantran" (invitation card)

Branch `ui-d-nimantran`. This is a separate concept from the three directions in `docs/ui-redesign/` (ui-v2-redesign branch).

## Where it comes from
The real logo (`apps/web/public/brand/logo-orange.png`) is a saffron medallion with embossed gold rims and cream type, plus the line "Connect • Engage • Prosper". D keeps those colours and makes them the design language. It does not switch to another brand colour.

The idea: the app should feel like a printed Marwari invitation card (*nimantran patrika*): ivory card stock, gold-foil hairlines, saffron used as ink.

| Element | Treatment |
|---|---|
| Colours | Saffron `#BF440F` → `#E06A1F` (from the logo's rim and centre), foil gold gradient, antique-gold ink `#8C5E12`, ivory `#FBF7F0` |
| Type | Marcellus for headings (engraved, like the rim lettering), with Tiro Devanagari Hindi as its Hindi fallback. Mukta for body text, 15–16px |
| Surfaces | White cards with a gold-to-hairline gradient edge and a soft warm shadow. **No flat colour-filled cards or tiles.** |
| Gradients | Saffron lacquer on buttons (with a foil highlight), a sunrise glow and the logo's concentric rims drawn faintly at the top of each screen, and foil rules |
| Icons | Line icons inside a foil ring (quick links, nav, KPI cards) instead of solid chips |
| People | Photos and initials sit in a foil rim. Initials are shown as coloured ink on ivory, not on a filled disc |
| Status | Alerts and KPI chips are white cards with a coloured edge, not tinted blocks |
| Missing photos | The logo inside faint rims, instead of a yellow block |

## Previews (rendered from the local build, 390px phone, demo data)
- `screens/1-home-mobile.jpg`: greeting with the date, notices, framed banner, ring quick links, a community-numbers ribbon, birthdays, events with date marks, and highlights
- `screens/2-members-list-mobile.jpg`: directory entries styled like a printed Sabha register
- `screens/3-family-profile-mobile.jpg`: medallion header, then a family strip to switch person, then details

## Motion layer ("lively", added 2026-12-12)
Live board: `motion-samples.html` (one self-contained file; open it in any browser or send it as is).
| Effect | Where |
|---|---|
| Breathing sunrise glow | Background of every screen, very slow |
| Radiating foil rings ("pulse radiator") + turning foil rim | Logo medallion on login and the banner |
| Soft halo ripples + turning rim | Selected person on the family profile; birthday faces on Home |
| Live dot that keeps radiating | Events today/tomorrow ("Today" / "Tomorrow" label) |
| Radiating count badges | Notification bell; admin pending counts |
| Light streak across saffron buttons, press-in on tap | All main buttons and Call links |
| Ring ripple + lift | Home quick links, admin KPI cards |
| Glinting foil | Page-title underline, heading diamonds, foil numbers |
| Count-up numbers | Home community ribbon |
| Cascading entrance | Page content and card lists (directory, events, admin tables); admin sidebar |
| Ken Burns drift | Banner photos while shown |
| Tab marker draws in, icon hops | Phone bottom tabs |

Rules: only `transform` / `opacity` / `background-position` are animated (smooth on low-end phones); all of it is in `theme-d.css`; nothing moves for people who turn on "reduce motion".

Screen samples of every screen, phone (390 px) and web (1280 px), member and admin: `samples/` (`m-*` phone, `w-*` web). One-page overviews: `overview-mobile.jpg` (25 phone screens) and `overview-web.jpg` (24 web screens).

## How it's switched (the old UI is kept safe)
- D is a fourth value of the existing `theme` setting (`a | b | c | d`). **Admin → Settings → Appearance → "C · Warm Community (previous)"** puts the old UI back for everyone at once, with no redeploy. The app reads the same setting.
- `?theme=c` / `?theme=d` in the URL previews either look for the current tab session only.
- All D styling is in `apps/web/src/app/theme-d.css`, scoped to `[data-theme='d']`. Components get `ui-*` hook classes that do nothing under A, B or C. Markup changes sit behind `useIsD()` branches: AuthLayout, MemberLayout, AdminLayout, Carousel, Home `VariantD`, Directory card, Profile.
- The untouched baseline is still at tag `ui-v1-baseline` and branch `ui-v1-backup`.

### Default
- Code default and demo seed are now `d`.
- **Production keeps whatever is stored in its `theme` setting row**. The original seed stored `c`. If that row is still there (not checked), the live site stays on C after a deploy until an admin picks D. If the row is missing, the site shows D.

## Going live and rolling back
Backups of the old UI (all at `fad43a0`, also on origin): tag `ui-v1-baseline`, branch `ui-v1-backup`.

Tested locally on 2026-12-12: super admin sets theme C → whole app (login, member, admin) renders the old UI (Poppins, filled sidebar); set D → Nimantran again. No reload of the server needed.

Deploy (only with approval; production = msblr.com):
1. From this branch: `git archive --format=tar.gz -o /tmp/msblr.tgz HEAD`, scp it to the VPS, extract in `~/msblr`.
2. `docker compose --env-file deploy/.env.production -f deploy/docker-compose.yml up -d --build`. No migration and no seed are needed; do **not** re-run the seed (it wipes data).
3. Log in as super admin → Admin → Settings → Appearance → pick **D · Nimantran**. Until then the site keeps the theme stored in production (probably C).

Rollback, fastest first:
1. Admin → Settings → Appearance → **C · Warm Community (previous)**. Instant for everyone; no deploy.
2. If the code itself must go: deploy tag `ui-v1-baseline` the same way (`git archive --format=tar.gz -o /tmp/msblr.tgz ui-v1-baseline`). Note: that build only knows themes a/b/c, so set the theme to C first.

## Not covered yet
- Public visitor website (`features/site`, `landing.css`) still uses C's styling.
- A few deep admin screens still use the shared components only. They pick up D's tokens, cards and buttons, but have no bespoke layout.
