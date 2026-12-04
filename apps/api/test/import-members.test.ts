import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { prisma } from '../src/lib/prisma';
import { absPath } from '../src/lib/files';
import { loadBundle, runImport } from '../scripts/import-members';

// Synthetic, fake data only. Runs --wipe-demo against the shared test DB, then re-seeds it in afterAll.
const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let dir: string;
const quiet = () => undefined;

const row = (over: Record<string, unknown>) => ({
  memberId: 'T-001', memberIdRaw: 'T001', sno: '1', zone: 'North', memberType: 'AM',
  head: { title: 'Shri', gender: 'MALE', relationNote: 'S/o', fatherOrHusbandName: 'Fake Father', nameNote: 'Fake Note', firstName: 'Test', surname: 'One', fullName: 'Test One', mobile: '9111111101', altMobile: '9111111102', email: null, dob: { day: 24, month: 7 }, anniversary: { day: 2, month: 12 }, bloodGroup: 'B+', nativePlace: 'Faketown', occupation: 'Trader', residencePhone: '0801234567', officePhone: null },
  spouse: { firstName: 'Testa', fullName: 'Testa One', gender: 'FEMALE', dob: { day: 5, month: 1 }, bloodGroup: 'O-' },
  address: { lines: ['1 Fake Road', 'Fake Layout'], city: 'Bengaluru', pincode: '560001', state: 'Karnataka' },
  office: null, photo: null, officePhone: null,
  profession: { category: 'Trading', segment: 'Textiles', subCategory: 'Saree Retail', occupation: 'Saree Merchant', guessed: true }, website: 'fake.example', warnings: [],
  ...over,
});

async function makeBundle(rows: unknown[]) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'msblr-import-'));
  fs.mkdirSync(path.join(d, 'photos'));
  await sharp({ create: { width: 16, height: 16, channels: 3, background: '#B4532A' } }).jpeg().toFile(path.join(d, 'photos', 'T-001.jpg'));
  fs.writeFileSync(path.join(d, 'members.json'), JSON.stringify(rows));
  return d;
}
const rows3 = () => [
  row({ photo: { source: 'FINAL', file: 'x.jpg', output: 'photos/T-001.jpg', bytes: 1, width: 16, height: 16 } }),
  row({ memberId: 'T-002', memberType: 'LM', zone: 'Central', spouse: null, head: { ...row({}).head, fullName: 'Test Two', mobile: null, altMobile: null, dob: null, anniversary: null } }),
  row({ memberId: 'U-010', memberType: 'PM', zone: null, head: { ...row({}).head, fullName: 'Test Three', mobile: '9111111103', anniversary: null }, spouse: { fullName: 'Testb Three', gender: 'FEMALE' } }),
];

beforeAll(async () => {
  dir = await makeBundle(rows3());
});
afterAll(async () => {
  fs.rmSync(dir, { recursive: true, force: true });
  // restore the demo seed for any other suites
  execSync('npx tsx prisma/seed.ts', {
    cwd: apiDir, stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL, UPLOAD_DIR: './uploads-test' },
  });
}, 300_000);

describe('member importer', () => {
  it('rejects invalid rows and duplicate memberIds without writing', async () => {
    const dup = await makeBundle([row({}), row({})]);
    expect(() => loadBundle(dup)).toThrow(/Duplicate memberId.*T-001/);
    const bad = await makeBundle([row({ zone: 'Nowhere' })]);
    expect(() => loadBundle(bad)).toThrow(/row 1 \(T-001\)/);
    const badDate = await makeBundle([row({ head: { ...row({}).head, dob: { day: 40, month: 13 } } })]);
    expect(() => loadBundle(badDate)).toThrow(/Validation failed/);
    const before = await prisma.family.count();
    await expect(runImport({ bundle: dup, log: quiet })).rejects.toThrow(/Duplicate/);
    expect(await prisma.family.count()).toBe(before);
    for (const d of [dup, bad, badDate]) fs.rmSync(d, { recursive: true, force: true });
  });

  it('dry-run (with and without wipe) writes nothing', async () => {
    const snap = async () => [await prisma.family.count(), await prisma.person.count(), await prisma.user.count(), await prisma.zone.count(), await prisma.auditLog.count(), await prisma.file.count()];
    const before = await snap();
    const r1 = await runImport({ bundle: dir, dryRun: true, log: quiet });
    expect(r1).toMatchObject({ rows: 3, created: 3, spouses: 2, photos: 1 });
    const r2 = await runImport({ bundle: dir, dryRun: true, wipeDemo: true, log: quiet });
    expect(r2.wiped!.Family).toBeGreaterThan(0);
    expect(r2.wiped!.Person).toBeGreaterThan(0);
    expect(await snap()).toEqual(before);
  });

  it('--wipe-demo deletes member/ad/payment data, keeps reference + content, then imports', async () => {
    const keep = async () => ({
      role: await prisma.role.count(), perm: await prisma.rolePermission.count(), setting: await prisma.setting.count(),
      cat: await prisma.businessCategory.count(), placement: await prisma.adPlacement.count(), plan: await prisma.adPlan.count(),
      contact: await prisma.staticContact.count(), trust: await prisma.trust.count(), event: await prisma.event.count(),
      highlight: await prisma.highlight.count(), announcement: await prisma.announcement.count(), banner: await prisma.banner.count({ where: { kind: { not: 'AD' } } }),
    });
    const before = await keep();
    expect(before.role).toBeGreaterThan(0);
    expect(await prisma.family.count()).toBeGreaterThan(3);
    const photoPaths = (await prisma.file.findMany({ where: { kind: 'photo' } })).map((f) => absPath(f));

    const r = await runImport({ bundle: dir, wipeDemo: true, log: quiet });
    expect(r).toMatchObject({ rows: 3, created: 3, skippedExisting: 0, spouses: 2, photos: 1, logins: 2, zonesCreated: 5 });

    expect(await keep()).toEqual(before);
    for (const p of photoPaths) expect(fs.existsSync(p)).toBe(false);
    expect(await prisma.family.count()).toBe(3);
    expect(await prisma.person.count()).toBe(5);
    expect((await prisma.zone.findMany({ orderBy: { sort: 'asc' } })).map((z) => z.name)).toEqual(['North', 'South', 'East', 'West', 'Central']);
    expect(await prisma.payment.count()).toBe(0);
    expect(await prisma.advertiser.count()).toBe(0);
    expect(await prisma.banner.count({ where: { kind: 'AD' } })).toBe(0);
    expect(await prisma.file.count({ where: { kind: { in: ['document', 'payment_proof', 'receipt_pdf', 'ad_creative', 'business_photo'] } } })).toBe(0);
    expect(await prisma.file.count({ where: { kind: 'photo' } })).toBe(1);
    const audits = await prisma.auditLog.findMany();
    expect(audits).toHaveLength(1);
    expect(audits[0]!.action).toBe('member.import');
    expect(JSON.stringify(audits[0])).not.toMatch(/Test One|9111111101/);

    const t1 = await prisma.family.findUniqueOrThrow({ where: { membershipNo: 'T-001' }, include: { zone: true, persons: { include: { photo: true, user: { include: { roles: { include: { role: true } } } } } }, } });
    expect(t1).toMatchObject({ memberType: 'AM', subscriptionStatus: 'DUE', status: 'ACTIVE', subscriptionValidUntil: null, addressLine: '1 Fake Road, Fake Layout', pincode: '560001' });
    expect(t1.zone!.name).toBe('North');
    const head = t1.persons.find((p) => p.isHead)!;
    expect(head).toMatchObject({ name: 'Test One', title: 'Shri', gender: 'MALE', relation: 'SELF', dobDay: 24, dobMonth: 7, anniversaryDay: 2, anniversaryMonth: 12, altMobile: '9111111102', fatherOrHusbandName: 'Fake Father', nativePlace: 'Faketown', residencePhone: '0801234567', bloodGroup: 'B+', dob: null, nameNote: 'Fake Note', website: 'fake.example', professionCategory: 'Trading', professionSegment: 'Textiles', professionSubCategory: 'Saree Retail', professionGuessed: true, occupation: 'Saree Merchant' });
    expect(head.photo).toMatchObject({ kind: 'photo', visibility: 'MEMBERS' });
    expect(head.user!.roles.map((x) => x.role.name)).toEqual(['head']);
    const sp = t1.persons.find((p) => !p.isHead)!;
    expect(sp).toMatchObject({ relation: 'SPOUSE', gender: 'FEMALE', dobDay: 5, dobMonth: 1, anniversaryDay: 2, anniversaryMonth: 12, bloodGroup: 'O-' });
    expect((await prisma.family.findUniqueOrThrow({ where: { membershipNo: 'T-002' } }))).toMatchObject({ memberType: 'LM', subscriptionStatus: 'ACTIVE' });
    expect((await prisma.family.findUniqueOrThrow({ where: { membershipNo: 'U-010' } })).memberType).toBe('PM');
    expect(await prisma.user.count()).toBe(2); // T-002 has no mobile
    // directory search matches profession fields
    const { buildApp } = await import('../src/server');
    const app = await buildApp();
    await app.ready();
    const login = await app.inject({ method: 'POST', url: '/api/auth/otp/verify', remoteAddress: '10.9.9.9', payload: { mobile: '9111111101', code: '123456', trustDevice: true } });
    const token = login.json().data.accessToken as string;
    for (const q of ['Saree Retail', 'Textiles', 'Trading', 'Saree Merchant']) {
      const r = await app.inject({ method: 'GET', url: `/api/members?q=${encodeURIComponent(q)}`, headers: { authorization: `Bearer ${token}` }, remoteAddress: '10.9.9.9' });
      expect(r.json().total).toBe(3); // all three rows share the profession
    }
    await app.close();
  });

  it('is idempotent: re-running skips existing families', async () => {
    const r = await runImport({ bundle: dir, log: quiet });
    expect(r).toMatchObject({ created: 0, skippedExisting: 3, zonesCreated: 0 });
    expect(await prisma.family.count()).toBe(3);
    expect(await prisma.person.count()).toBe(5);
    expect(await prisma.auditLog.count({ where: { action: 'member.import' } })).toBe(2);
  });
});
