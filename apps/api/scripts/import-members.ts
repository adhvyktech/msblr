/**
 * Member importer. Usage (from apps/api):
 *   npx tsx scripts/import-members.ts --bundle <dir> [--dry-run] [--wipe-demo]
 * <dir> holds members.json (+ photos/). Contract: docs/import/ANTIGRAVITY_MEMBER_IMPORT.md.
 * Prints counts and membership IDs only - never names or phone numbers.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

// ---------- contract ----------
const md = z.object({ day: z.number().int().min(1).max(31), month: z.number().int().min(1).max(12) }).nullable().optional();
const str = z.string().nullable().optional();
const rowSchema = z.object({
  memberId: z.string().trim().min(1).max(30),
  memberIdRaw: str,
  sno: z.union([z.string(), z.number()]).nullable().optional(),
  zone: z.enum(['North', 'South', 'East', 'West', 'Central']).nullable().optional(),
  memberType: z.enum(['LM', 'AM', 'PM', 'HM']).nullable().optional(),
  head: z.object({
    title: z.enum(['Shri', 'Smt', 'Dr']).nullable().optional(),
    gender: z.enum(['MALE', 'FEMALE']).nullable().optional(),
    relationNote: str,
    fatherOrHusbandName: str,
    nameNote: str,
    firstName: str,
    surname: str,
    fullName: z.string().trim().min(1),
    mobile: z.string().regex(/^[6-9]\d{9}$/).nullable().optional(),
    altMobile: z.string().regex(/^[6-9]\d{9}$/).nullable().optional(),
    mobileDuplicateOf: str,
    email: str,
    dob: md,
    anniversary: md,
    bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']).nullable().optional(),
    nativePlace: str,
    occupation: str,
    residencePhone: str,
    officePhone: str,
  }),
  spouse: z.object({
    firstName: str,
    fullName: z.string().trim().min(1),
    gender: z.enum(['MALE', 'FEMALE']).nullable().optional(),
    dob: md,
    bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']).nullable().optional(),
  }).nullable().optional(),
  address: z.object({
    lines: z.array(z.string()).default([]),
    city: str,
    pincode: z.string().regex(/^\d{6}$/).nullable().optional(),
    state: str,
  }),
  officePhone: str,
  profession: z.object({ category: str, segment: str, subCategory: str, occupation: str, guessed: z.boolean().optional() }).nullable().optional(),
  website: str,
  office: z.unknown().optional(),
  photo: z.object({
    source: z.string().optional(),
    file: str,
    output: z.string().regex(/^photos\/[\w.\- ]+\.jpe?g$/i, 'photo.output must be photos/<name>.jpg'),
    bytes: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
  }).nullable().optional(),
  warnings: z.array(z.object({ code: z.string(), field: z.string().optional() })).optional(),
});
export type MemberRow = z.infer<typeof rowSchema>;

export interface ImportOptions { bundle: string; dryRun?: boolean; wipeDemo?: boolean; log?: (s: string) => void }
export interface ImportResult {
  rows: number; created: number; skippedExisting: number; spouses: number; logins: number; photos: number; zonesCreated: number;
  wiped?: Record<string, number>;
}

const ZONES = ['North', 'South', 'East', 'West', 'Central'];
const LIFETIME = ['LM', 'PM', 'HM'];
const WIPE_FILE_KINDS = ['photo', 'document', 'payment_proof', 'receipt_pdf', 'ad_creative', 'business_photo'];
const BATCH = 50;

/** Reads and validates members.json. Throws (with memberIds / row indexes only) if anything is off. */
export function loadBundle(dir: string): MemberRow[] {
  const file = path.join(dir, 'members.json');
  if (!fs.existsSync(file)) throw new Error(`members.json not found in ${dir}`);
  const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(raw)) throw new Error('members.json must be an array');
  const rows: MemberRow[] = [];
  const problems: string[] = [];
  raw.forEach((r, i) => {
    const p = rowSchema.safeParse(r);
    if (p.success) rows.push(p.data);
    else {
      const id = (r as { memberId?: unknown })?.memberId;
      problems.push(`row ${i + 1} (${typeof id === 'string' ? id : 'no memberId'}): ${[...new Set(p.error.issues.map((x) => x.path.join('.')))].join(', ')}`);
    }
  });
  if (problems.length) throw new Error(`Validation failed for ${problems.length} row(s):\n${problems.slice(0, 50).join('\n')}`);
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const r of rows) (seen.has(r.memberId) ? dups : seen).add(r.memberId);
  if (dups.size) throw new Error(`Duplicate memberId(s): ${[...dups].join(', ')}`);
  return rows;
}

// ---------- wipe ----------
type Db = import('@prisma/client').Prisma.TransactionClient;
/** Ordered so foreign keys are satisfied. */
const wipeSteps: { name: string; run: (tx: Db) => Promise<{ count: number }>; count: (tx: Db) => Promise<number> }[] = [
  { name: 'AuditLog', run: (t) => t.auditLog.deleteMany(), count: (t) => t.auditLog.count() },
  { name: 'NotificationDelivery', run: (t) => t.notificationDelivery.deleteMany(), count: (t) => t.notificationDelivery.count() },
  { name: 'Notification', run: (t) => t.notification.deleteMany(), count: (t) => t.notification.count() },
  { name: 'DeviceToken', run: (t) => t.deviceToken.deleteMany(), count: (t) => t.deviceToken.count() },
  { name: 'Session', run: (t) => t.session.deleteMany(), count: (t) => t.session.count() },
  { name: 'OtpRequest', run: (t) => t.otpRequest.deleteMany(), count: (t) => t.otpRequest.count() },
  { name: 'AdView', run: (t) => t.adView.deleteMany(), count: (t) => t.adView.count() },
  { name: 'AdStatDaily', run: (t) => t.adStatDaily.deleteMany(), count: (t) => t.adStatDaily.count() },
  { name: 'Banner(AD)', run: (t) => t.banner.deleteMany({ where: { kind: 'AD' } }), count: (t) => t.banner.count({ where: { kind: 'AD' } }) },
  { name: 'Receipt', run: (t) => t.receipt.deleteMany(), count: (t) => t.receipt.count() },
  { name: 'ReceiptCounter', run: (t) => t.receiptCounter.deleteMany(), count: (t) => t.receiptCounter.count() },
  { name: 'Payment', run: (t) => t.payment.deleteMany(), count: (t) => t.payment.count() },
  { name: 'Ad', run: (t) => t.ad.deleteMany(), count: (t) => t.ad.count() },
  { name: 'AdRequest', run: (t) => t.adRequest.deleteMany(), count: (t) => t.adRequest.count() },
  { name: 'Business', run: (t) => t.business.deleteMany(), count: (t) => t.business.count() },
  { name: 'LoginActivationRequest', run: (t) => t.loginActivationRequest.deleteMany(), count: (t) => t.loginActivationRequest.count() },
  { name: 'RegistrationDocument', run: (t) => t.registrationDocument.deleteMany(), count: (t) => t.registrationDocument.count() },
  { name: 'Registration', run: (t) => t.registration.deleteMany(), count: (t) => t.registration.count() },
  { name: 'PrivacySetting', run: (t) => t.privacySetting.deleteMany(), count: (t) => t.privacySetting.count() },
  { name: 'WishLog', run: (t) => t.wishLog.deleteMany(), count: (t) => t.wishLog.count() },
  { name: 'UserRole', run: (t) => t.userRole.deleteMany(), count: (t) => t.userRole.count() },
  { name: 'User', run: (t) => t.user.deleteMany(), count: (t) => t.user.count() },
  { name: 'Advertiser', run: (t) => t.advertiser.deleteMany(), count: (t) => t.advertiser.count() },
  { name: 'Person', run: (t) => t.person.deleteMany(), count: (t) => t.person.count() },
  { name: 'Family', run: (t) => t.family.deleteMany(), count: (t) => t.family.count() },
  { name: 'Zone', run: (t) => t.zone.deleteMany(), count: (t) => t.zone.count() },
];

async function wipeDemo(prisma: import('@prisma/client').PrismaClient, dryRun: boolean, log: (s: string) => void) {
  const counts: Record<string, number> = {};
  const fileWhere = { kind: { in: WIPE_FILE_KINDS } };
  if (dryRun) {
    for (const s of wipeSteps) counts[s.name] = await s.count(prisma);
    counts['File(' + WIPE_FILE_KINDS.join('|') + ')'] = await prisma.file.count({ where: fileWhere });
    log('WARNING: --wipe-demo also removes ALL users (including staff/admin logins). Re-create staff afterwards.');
    return counts;
  }
  const paths: string[] = [];
  await prisma.$transaction(async (tx) => {
    // keep surviving content valid
    await tx.event.updateMany({ where: { zoneId: { not: null } }, data: { zoneId: null } });
    await tx.banner.updateMany({ where: { adId: { not: null } }, data: { adId: null } });
    await tx.file.updateMany({ where: { ownerUserId: { not: null } }, data: { ownerUserId: null } });
    for (const s of wipeSteps) counts[s.name] = (await s.run(tx)).count;
    const files = await tx.file.findMany({ where: fileWhere, select: { path: true } });
    paths.push(...files.map((f) => f.path));
    counts['File(' + WIPE_FILE_KINDS.join('|') + ')'] = (await tx.file.deleteMany({ where: fileWhere })).count;
  }, { timeout: 300_000, maxWait: 30_000 });
  const { absPath } = await import('../src/lib/files');
  let removed = 0;
  for (const p of paths) {
    try { await fs.promises.unlink(absPath({ path: p })); removed++; } catch { /* already gone */ }
  }
  log(`Removed ${removed} file(s) from disk`);
  return counts;
}

// ---------- import ----------
export async function runImport(opts: ImportOptions): Promise<ImportResult> {
  const log = opts.log ?? ((s: string) => console.log(s));
  const dry = !!opts.dryRun;
  const rows = loadBundle(opts.bundle);
  const byType: Record<string, number> = {};
  for (const r of rows) byType[r.memberType ?? 'none'] = (byType[r.memberType ?? 'none'] ?? 0) + 1;
  log(`Validated ${rows.length} rows; unique memberIds OK; with spouse ${rows.filter((r) => r.spouse).length}; with photo ${rows.filter((r) => r.photo).length}; types ${JSON.stringify(byType)}`);
  const missingPhoto = rows.filter((r) => r.photo && !fs.existsSync(path.join(opts.bundle, r.photo.output))).map((r) => r.memberId);
  if (missingPhoto.length) throw new Error(`Photo file missing for memberId(s): ${missingPhoto.slice(0, 50).join(', ')}`);

  const { prisma } = await import('../src/lib/prisma');
  const { storeFile, absPath } = await import('../src/lib/files');
  const { audit } = await import('../src/lib/audit');

  const res: ImportResult = { rows: rows.length, created: 0, skippedExisting: 0, spouses: 0, logins: 0, photos: 0, zonesCreated: 0 };
  if (opts.wipeDemo) {
    log(dry ? 'DRY RUN - would delete (row counts):' : 'Wiping demo data in one transaction...');
    res.wiped = await wipeDemo(prisma, dry, log);
    log(Object.entries(res.wiped).map(([k, v]) => `  ${k}: ${v}`).join('\n'));
  }

  const headRole = await prisma.role.findUnique({ where: { name: 'head' } });
  if (!headRole) throw new Error('Role "head" not found - run the seed/migrations first');

  // zones
  const zoneId: Record<string, number> = {};
  for (const [i, name] of ZONES.entries()) {
    const z = await prisma.zone.findUnique({ where: { name } });
    if (z) zoneId[name] = z.id;
    else {
      res.zonesCreated++;
      if (!dry) zoneId[name] = (await prisma.zone.create({ data: { name, sort: i + 1 } })).id;
    }
  }

  // existing families (after a real wipe there are none; in a dry run with wipe, treat all as new)
  const existing = new Set<string>(
    opts.wipeDemo
      ? []
      : (await prisma.family.findMany({ where: { membershipNo: { in: rows.map((r) => r.memberId) } }, select: { membershipNo: true } })).map((f) => f.membershipNo!),
  );
  const todo = rows.filter((r) => !existing.has(r.memberId));
  res.skippedExisting = rows.length - todo.length;
  if (dry) {
    res.created = todo.length;
    res.spouses = todo.filter((r) => r.spouse).length;
    res.photos = todo.filter((r) => r.photo).length;
    res.logins = todo.filter((r) => r.head.mobile).length;
    log(`DRY RUN - would create ${res.created} families (${res.spouses} spouses, ${res.photos} photos, up to ${res.logins} head logins), skip ${res.skippedExisting} existing, create ${res.zonesCreated} zone(s). Nothing written.`);
    return res;
  }

  for (let i = 0; i < todo.length; i += BATCH) {
    const batch = todo.slice(i, i + BATCH);
    const photoFiles = new Map<string, number>();
    let current = '';
    try {
      for (const r of batch) {
        current = r.memberId;
        if (!r.photo) continue;
        const buffer = await fs.promises.readFile(path.join(opts.bundle, r.photo.output));
        const f = await storeFile({ buffer, filename: path.basename(r.photo.output), mime: 'image/jpeg', kind: 'photo', visibility: 'MEMBERS' });
        photoFiles.set(r.memberId, f.id);
      }
      const counts = { spouses: 0, logins: 0 };
      await prisma.$transaction(async (tx) => {
        for (const r of batch) {
          current = r.memberId;
          const h = r.head;
          const fam = await tx.family.create({
            data: {
              membershipNo: r.memberId,
              zoneId: r.zone ? zoneId[r.zone] ?? null : null,
              memberType: r.memberType ?? null,
              addressLine: r.address.lines.length ? r.address.lines.join(', ') : null,
              ...(r.address.city ? { city: r.address.city } : {}),
              pincode: r.address.pincode ?? null,
              status: 'ACTIVE',
              subscriptionStatus: r.memberType && LIFETIME.includes(r.memberType) ? 'ACTIVE' : 'DUE',
              subscriptionValidUntil: null,
            },
          });
          const head = await tx.person.create({
            data: {
              familyId: fam.id, isHead: true, relation: 'SELF', name: h.fullName, title: h.title ?? null, gender: h.gender ?? null,
              mobile: h.mobile ?? null, altMobile: h.altMobile ?? null, email: h.email ?? null,
              dobDay: h.dob?.day ?? null, dobMonth: h.dob?.month ?? null,
              anniversaryDay: h.anniversary?.day ?? null, anniversaryMonth: h.anniversary?.month ?? null,
              bloodGroup: h.bloodGroup ?? null, fatherOrHusbandName: h.fatherOrHusbandName || null, nativePlace: h.nativePlace || null,
              occupation: r.profession?.occupation || h.occupation || null, residencePhone: h.residencePhone || null,
              nameNote: h.nameNote || null, website: r.website || null,
              professionCategory: r.profession?.category || null, professionSegment: r.profession?.segment || null,
              professionSubCategory: r.profession?.subCategory || null, professionGuessed: !!r.profession?.guessed,
              photoFileId: photoFiles.get(r.memberId) ?? null,
            },
          });
          if (r.spouse) {
            const s = r.spouse;
            await tx.person.create({
              data: {
                familyId: fam.id, isHead: false, relation: 'SPOUSE', name: s.fullName, gender: s.gender ?? null,
                dobDay: s.dob?.day ?? null, dobMonth: s.dob?.month ?? null, bloodGroup: s.bloodGroup ?? null,
                anniversaryDay: h.anniversary?.day ?? null, anniversaryMonth: h.anniversary?.month ?? null,
              },
            });
            counts.spouses++;
          }
          if (h.mobile && !(await tx.user.findUnique({ where: { mobile: h.mobile } }))) {
            await tx.user.create({ data: { mobile: h.mobile, personId: head.id, displayName: h.fullName, roles: { create: { roleId: headRole.id } } } });
            counts.logins++;
          }
        }
      }, { timeout: 120_000, maxWait: 30_000 });
      res.created += batch.length;
      res.spouses += counts.spouses;
      res.logins += counts.logins;
      res.photos += photoFiles.size;
      log(`Imported ${res.created}/${todo.length}`);
    } catch (e) {
      // drop photos stored for this failed batch
      const ids = [...photoFiles.values()];
      if (ids.length) {
        const files = await prisma.file.findMany({ where: { id: { in: ids } } });
        await prisma.file.deleteMany({ where: { id: { in: ids } } }).catch(() => null);
        for (const f of files) await fs.promises.unlink(absPath(f)).catch(() => null);
      }
      const err = e as { code?: string; message?: string };
      throw new Error(`Import stopped at memberId ${current} (${err.code ?? 'error'}). Batch rolled back; earlier batches are kept - re-run to continue.`);
    }
  }

  await audit(null, {
    action: 'member.import', entity: 'member',
    summary: `Imported ${res.created} families (${res.spouses} spouses, ${res.photos} photos, ${res.logins} logins); skipped ${res.skippedExisting}`,
    after: { ...res, wiped: res.wiped ?? null },
    actor: { name: 'System', role: 'import' },
  });
  log(`Done: created ${res.created}, skipped existing ${res.skippedExisting}, spouses ${res.spouses}, head logins ${res.logins}, photos ${res.photos}, zones created ${res.zonesCreated}.`);
  return res;
}

// ---------- CLI ----------
function parseArgs(argv: string[]): ImportOptions {
  const o: ImportOptions = { bundle: '' };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--bundle') o.bundle = argv[++i] ?? '';
    else if (argv[i] === '--dry-run') o.dryRun = true;
    else if (argv[i] === '--wipe-demo') o.wipeDemo = true;
    else throw new Error(`Unknown argument ${argv[i]}`);
  }
  if (!o.bundle) throw new Error('Usage: npx tsx scripts/import-members.ts --bundle <dir> [--dry-run] [--wipe-demo]');
  return o;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) {
    try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* env provided by the container */ }
  }
  runImport(parseArgs(process.argv.slice(2)))
    .then(async () => {
      const { prisma } = await import('../src/lib/prisma');
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error(e instanceof Error ? e.message : String(e));
      process.exitCode = 1;
      try { const { prisma } = await import('../src/lib/prisma'); await prisma.$disconnect(); } catch { /* ignore */ }
    });
}
