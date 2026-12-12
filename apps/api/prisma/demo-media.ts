/* Demo media: adds sample home banners, live ads with creatives, event posters and highlight photos
 * so the Sabha can see how real content looks on the app, phone web and desktop.
 * Additive and re-runnable: it first removes whatever an earlier run added (files named "demo-media-*"),
 * then adds it again. It never truncates tables. Remove everything it added with `--remove`.
 *   npx tsx --env-file=.env prisma/demo-media.ts [--remove]
 */
if (!process.env.DATABASE_URL) {
  try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* ignore */ }
}
const fs = await import('node:fs');
const { fileURLToPath } = await import('node:url');
const { storeFile, absPath } = await import('../src/lib/files');
const { prisma } = await import('../src/lib/prisma');
const { syncBanner } = await import('../src/modules/ads/service');

const SRC = fileURLToPath(new URL('./demo-media/', import.meta.url));
const PREFIX = 'demo-media-';
const day = 86_400_000;
const now = new Date();

async function remove() {
  const files = await prisma.file.findMany({ where: { originalName: { startsWith: PREFIX } } });
  const ids = files.map((f) => f.id);
  if (!ids.length) return 0;
  const ads = await prisma.ad.findMany({ where: { creativeFileId: { in: ids } }, select: { id: true, requestId: true } });
  const reqIds = [...new Set(ads.map((a) => a.requestId))];
  await prisma.banner.deleteMany({ where: { OR: [{ fileId: { in: ids } }, { adId: { in: ads.map((a) => a.id) } }] } });
  await prisma.adStatDaily.deleteMany({ where: { adId: { in: ads.map((a) => a.id) } } });
  await prisma.adView.deleteMany({ where: { adId: { in: ads.map((a) => a.id) } } });
  await prisma.payment.deleteMany({ where: { adRequestId: { in: reqIds } } });
  await prisma.adRequest.deleteMany({ where: { id: { in: reqIds } } }); // cascades to ads
  await prisma.event.deleteMany({ where: { noticeFileId: { in: ids } } });
  for (const h of await prisma.highlight.findMany({ where: { mediaFileIds: { hasSome: ids } } })) {
    await prisma.highlight.update({ where: { id: h.id }, data: { mediaFileIds: h.mediaFileIds.filter((i) => !ids.includes(i)) } });
  }
  for (const f of files) { try { fs.unlinkSync(absPath(f)); } catch { /* already gone */ } }
  await prisma.file.deleteMany({ where: { id: { in: ids } } });
  return ids.length;
}

const store = (name: string, kind: string) =>
  storeFile({ buffer: fs.readFileSync(SRC + name + '.jpg'), filename: `${PREFIX}${name}.jpg`, mime: 'image/jpeg', kind, visibility: 'PUBLIC', ownerUserId: null });

async function advertiser(name: string, contactPerson: string, mobile: string) {
  return (await prisma.advertiser.findFirst({ where: { name } })) ?? prisma.advertiser.create({ data: { name, contactPerson, mobile } });
}

async function liveAd(adv: { id: number }, code: string, file: { id: number }, title: string, clickType: 'CALL' | 'WHATSAPP' | 'WEB' | 'NONE', clickValue: string | null) {
  const placement = await prisma.adPlacement.findUniqueOrThrow({ where: { code }, include: { plans: { orderBy: { id: 'asc' } } } });
  const plan = placement.plans.find((p) => p.period === 'HALF_YEARLY') ?? placement.plans[0]!;
  const req = await prisma.adRequest.create({ data: { advertiserId: adv.id, placementId: placement.id, planId: plan.id, status: 'LIVE', notes: 'Demo ad (sample creative)' } });
  await prisma.payment.create({ data: { kind: 'AD', adRequestId: req.id, amount: plan.price, utr: `DEMO${Date.now()}${req.id}`, paidOn: new Date(now.getTime() - 2 * day), purpose: `Ad: ${placement.name} (demo)`, status: 'APPROVED', verifiedAt: new Date(now.getTime() - day) } });
  const ad = await prisma.ad.create({ data: { requestId: req.id, creativeFileId: file.id, title, clickType, clickValue, priority: 3, shuffle: false, startsAt: new Date(now.getTime() - day), endsAt: new Date(now.getTime() + 180 * day) } });
  await syncBanner(ad.id);
  return ad;
}

const removed = await remove();
console.log(`removed ${removed} earlier demo files`);
if (process.argv.includes('--remove')) { await prisma.$disconnect(); process.exit(0); }

const f = {
  bannerNavami: await store('banner-navami', 'banner'),
  bannerSports: await store('banner-sports', 'banner'),
  adCarousel: await store('ad-carousel-sweets', 'ad_creative'),
  adSide: await store('ad-side-steel', 'ad_creative'),
  adCard: await store('ad-card-jewellers', 'ad_creative'),
  posterNavami: await store('poster-navami', 'document'),
  posterSports: await store('poster-sports', 'document'),
  posterHealth: await store('poster-health', 'document'),
  hlDiwali: await store('hl-diwali', 'highlight'),
  hlBlood: await store('hl-blood', 'highlight'),
  hlNavami: await store('hl-navami', 'highlight'),
};

// events with posters
const zones = await prisma.zone.findMany({ orderBy: { sort: 'asc' } });
const ev = (title: string, kind: 'RELIGIOUS' | 'SPORTS' | 'OTHER' | 'CULTURAL', startsAt: string, endsAt: string | null, venue: string, body: string, noticeFileId: number, zoneId: number | null = null) =>
  prisma.event.create({ data: { title, kind, startsAt: new Date(startsAt), endsAt: endsAt ? new Date(endsAt) : null, venue, body, noticeFileId, zoneId, status: 'PUBLISHED' } });
const navami = await ev('Mahesh Navami Mahotsav 2027', 'RELIGIOUS', '2027-05-25T11:30:00Z', '2027-05-27T17:30:00Z', 'Palace Grounds, Bengaluru',
  'Three days of Shobha Yatra, pooja, cultural nights, youth sports and Mahaprasad for every Maheshwari family in Bengaluru.', f.posterNavami.id);
const sports = await ev('Maheshwari Premier League · Season 4', 'SPORTS', '2027-01-17T01:30:00Z', '2027-01-18T12:30:00Z', 'Whitefield Cricket Ground',
  'Eight zone teams, two days of cricket. Team registrations close on 5 January.', f.posterSports.id, zones[4]?.id ?? null);
await ev('Free Health Check-up Camp', 'OTHER', '2027-02-08T02:30:00Z', '2027-02-08T07:30:00Z', 'Maheshwari Bhavan, Okalipuram',
  'Organised by Maheshwari Medical Relief Trust: BP, sugar, eye and dental check-ups. Open to all members and their families.', f.posterHealth.id);

// home banners (shown first in the carousel)
await prisma.banner.create({ data: { kind: 'BANNER', title: null, subtitle: null, fileId: f.bannerNavami.id, linkUrl: `/events/${navami.id}`, sort: -2, durationMs: 6000 } });
await prisma.banner.create({ data: { kind: 'BANNER', title: null, subtitle: null, fileId: f.bannerSports.id, linkUrl: `/events/${sports.id}`, sort: -1, durationMs: 6000 } });

// live ads in the three placements the app and website show
await liveAd(await advertiser('Bhutada Sweets', 'Pawan Bhutada', '9886600011'), 'HOME_CAROUSEL', f.adCarousel, 'Bhutada Sweets — pure ghee sweets for every celebration', 'WHATSAPP', '9886600011');
await liveAd(await advertiser('Mundra Steel', 'Rakesh Mundra', '9000000005'), 'WEB_SIDE', f.adSide, 'Mundra Steel — TMT bars, structural steel & roofing', 'CALL', '9886600022');
await liveAd(await advertiser('Rathi Jewellers', 'Suresh Rathi', '9886600033'), 'APP_CARD', f.adCard, 'Rathi Jewellers — wedding season collection', 'CALL', '9886600033');

// photos on highlights (existing demo highlights get the photo; missing ones are created)
for (const [title, summary, file] of [
  ['Diwali Sneh Milan 2026', '600+ members came together at Maheshwari Bhavan for lamps, sweets and music.', f.hlDiwali],
  ['Blood Donation Camp — 85 units collected', 'Thank you to every donor from Zone 2.', f.hlBlood],
  ['Navami Cultural Evening', 'An evening of Rajasthani folk dance and poetry.', f.hlNavami],
] as const) {
  const h = await prisma.highlight.findFirst({ where: { title } });
  if (h) await prisma.highlight.update({ where: { id: h.id }, data: { mediaFileIds: [file.id, ...h.mediaFileIds] } });
  else await prisma.highlight.create({ data: { title, summary, mediaFileIds: [file.id] } });
}

console.log('added: 2 home banners, 3 live ads (carousel, web side, app card), 3 events with posters, 3 highlight photos');
await prisma.$disconnect();
