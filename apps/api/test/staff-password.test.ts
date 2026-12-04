import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { bearer, freshIp, login, makeApp } from './helpers';
import { prisma } from '../src/lib/prisma';
import { generatePassword, hashPassword, passwordPolicyError, verifyPassword } from '../src/lib/password';
import { createStaffUser } from '../scripts/create-staff-user';

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PW = 'Correct-Horse-42x';
let app: FastifyInstance;
beforeAll(async () => { app = await makeApp(); });
afterAll(async () => { await app.close(); });

const pwLogin = (email: string, password: string, extra: Record<string, unknown> = {}) =>
  app.inject({ method: 'POST', url: '/api/auth/password/login', remoteAddress: freshIp(), payload: { email, password, ...extra } });
const change = (token: string, currentPassword: string, newPassword: string) =>
  app.inject({ method: 'POST', url: '/api/auth/password/change', headers: bearer(token), remoteAddress: freshIp(), payload: { currentPassword, newPassword } });

describe('password lib', () => {
  it('hashes and verifies (round-trip, format, salt)', async () => {
    const h = await hashPassword(PW);
    expect(h).toMatch(/^scrypt\$16384\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(Buffer.from(h.split('$')[5]!, 'base64')).toHaveLength(64);
    expect(await verifyPassword(PW, h)).toBe(true);
    expect(await verifyPassword(PW + 'x', h)).toBe(false);
    expect(await verifyPassword(PW, null)).toBe(false);
    expect(await verifyPassword(PW, 'garbage')).toBe(false);
    expect(await hashPassword(PW)).not.toBe(h);
  });
  it('enforces the policy', () => {
    expect(passwordPolicyError('short1')).toBeTruthy();
    expect(passwordPolicyError('onlyletterslongenough')).toBeTruthy();
    expect(passwordPolicyError('123456789012345')).toBeTruthy();
    expect(passwordPolicyError('a1' + 'x'.repeat(127))).toBeTruthy();
    expect(passwordPolicyError('abcdefghijk1')).toBeNull();
    const g = generatePassword();
    expect(g).toHaveLength(20);
    expect(passwordPolicyError(g)).toBeNull();
  });
});

describe('staff password login', () => {
  const staff = 'Staff.Login@Example.com';
  const staffKey = staff.toLowerCase();
  beforeAll(async () => {
    await createStaffUser({ email: staff, name: 'Test Admin', role: 'super_admin', password: PW });
    // a non-staff member who nevertheless has a password
    const head = await prisma.user.findFirstOrThrow({ where: { person: { isHead: true }, roles: { none: { role: { isStaff: true } } } } });
    await prisma.user.update({ where: { id: head.id }, data: { email: 'member.pw@example.com', passwordHash: await hashPassword(PW) } });
  });

  it('logs in (email normalised), issues a working token, audits', async () => {
    const r = await pwLogin(`  ${staff} `, PW, { trustDevice: true });
    expect(r.statusCode).toBe(200);
    const d = r.json().data;
    expect(d.user).toMatchObject({ name: 'Test Admin', email: staffKey, mobile: null, isStaff: true, hasPassword: true });
    expect(JSON.stringify(r.json())).not.toMatch(/passwordHash|scrypt\$/);
    expect(r.cookies.find((c) => c.name === 'msblr_rt')?.httpOnly).toBe(true);
    const me = await app.inject({ method: 'GET', url: '/api/me', headers: bearer(d.accessToken) });
    expect(me.statusCode).toBe(200);
    expect(me.json().data.user).toMatchObject({ email: staffKey, hasPassword: true, mobile: null });
    expect(me.body).not.toMatch(/passwordHash|scrypt\$/);
    const adminCall = await app.inject({ method: 'GET', url: '/api/admin/dashboard', headers: bearer(d.accessToken) });
    expect(adminCall.statusCode).not.toBe(401);
    const log = await prisma.auditLog.findFirst({ where: { action: 'auth.login', summary: { contains: '(password)' } }, orderBy: { id: 'desc' } });
    expect(log).toBeTruthy();
  });

  it('gives the same generic error for unknown email, wrong password, non-staff', async () => {
    const bodies = [];
    for (const [e, p] of [['nobody@example.com', PW], [staff, 'wrong-password-123'], ['member.pw@example.com', PW]] as const) {
      const r = await pwLogin(e, p);
      expect(r.statusCode).toBe(401);
      expect(r.json().error.code).toBe('INVALID_CREDENTIALS');
      bodies.push(r.json().error.message);
    }
    expect(new Set(bodies).size).toBe(1);
    const failed = await prisma.auditLog.findMany({ where: { action: 'auth.login_failed' } });
    expect(failed.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(failed)).not.toContain('wrong-password-123');
  });

  it('rejects a disabled staff user', async () => {
    await createStaffUser({ email: 'disabled@example.com', name: 'Disabled', role: 'finance', password: PW });
    await prisma.user.update({ where: { email: 'disabled@example.com' }, data: { status: 'DISABLED' } });
    const r = await pwLogin('disabled@example.com', PW);
    expect(r.json().error.code).toBe('INVALID_CREDENTIALS');
  });

  it('locks after 5 wrong passwords, even for the right one, and unlocks when time passes', async () => {
    await createStaffUser({ email: 'lock@example.com', name: 'Lock Me', role: 'content', password: PW });
    for (let i = 0; i < 5; i++) expect((await pwLogin('lock@example.com', 'bad-password-9999')).json().error.code).toBe('INVALID_CREDENTIALS');
    const locked = await pwLogin('lock@example.com', PW);
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe('ACCOUNT_LOCKED');
    expect(locked.json().error.details.retryAfterMin).toBeGreaterThan(0);
    await prisma.user.update({ where: { email: 'lock@example.com' }, data: { lockedUntil: new Date(Date.now() - 1000) } });
    expect((await pwLogin('lock@example.com', PW)).statusCode).toBe(200);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'lock@example.com' } });
    expect(u.failedLogins).toBe(0);
  });

  it('rate-limits per IP (5 per 15 min)', async () => {
    const ip = freshIp();
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) {
      const r = await app.inject({ method: 'POST', url: '/api/auth/password/login', remoteAddress: ip, payload: { email: 'x@example.com', password: 'nope-nope-nope1' } });
      codes.push(r.statusCode);
    }
    expect(codes.slice(0, 5).every((c) => c === 401)).toBe(true);
    expect(codes[5]).toBe(429);
  });

  it('OTP login still works for members', async () => {
    const head = await prisma.user.findFirstOrThrow({ where: { mobile: { not: null }, person: { isHead: true } } });
    const l = await login(app, head.mobile!);
    expect(l.token).toBeTruthy();
  });
});

describe('change password', () => {
  it('verifies current, enforces policy, revokes other sessions, keeps this one', async () => {
    const email = 'change@example.com';
    await createStaffUser({ email, name: 'Changer', role: 'admin', password: PW });
    const a = (await pwLogin(email, PW)).json().data.accessToken as string;
    const bRes = await pwLogin(email, PW);
    const b = bRes.json().data.accessToken as string;

    expect((await change(a, 'wrong-current-1234', 'Brand-New-Pass-77')).json().error.code).toBe('WRONG_PASSWORD');
    expect((await change(a, PW, 'tooshort1')).json().error.code).toBe('WEAK_PASSWORD');
    expect((await change(a, PW, 'noDigitsHereAtAll')).json().error.code).toBe('WEAK_PASSWORD');
    const ok = await change(a, PW, 'Brand-New-Pass-77');
    expect(ok.statusCode).toBe(200);

    expect((await app.inject({ method: 'GET', url: '/api/me', headers: bearer(a) })).statusCode).toBe(200);
    const other = await app.inject({ method: 'GET', url: '/api/me', headers: bearer(b) });
    expect(other.statusCode).toBe(401);
    expect(other.json().error.code).toBe('SESSION_REVOKED');

    expect((await pwLogin(email, PW)).statusCode).toBe(401);
    expect((await pwLogin(email, 'Brand-New-Pass-77')).statusCode).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'auth.password_change' } })).toBeGreaterThan(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).passwordChangedAt).toBeTruthy();
  });

  it('is staff only and requires auth', async () => {
    const head = await prisma.user.findFirstOrThrow({ where: { mobile: { not: null }, person: { isHead: true }, roles: { none: { role: { isStaff: true } } } } });
    const l = await login(app, head.mobile!);
    expect((await change(l.token, PW, 'Brand-New-Pass-77')).statusCode).toBe(403);
    const anon = await app.inject({ method: 'POST', url: '/api/auth/password/change', remoteAddress: freshIp(), payload: { currentPassword: PW, newPassword: 'Brand-New-Pass-77' } });
    expect(anon.statusCode).toBe(401);
  });

  it('OTP-only staff (no password) get NO_PASSWORD', async () => {
    const s = await prisma.user.findFirstOrThrow({ where: { mobile: { not: null }, passwordHash: null, roles: { some: { role: { name: 'super_admin' } } } } });
    const l = await login(app, s.mobile!);
    expect((await change(l.token, PW, 'Brand-New-Pass-77')).json().error.code).toBe('NO_PASSWORD');
    const me = await app.inject({ method: 'GET', url: '/api/me', headers: bearer(l.token) });
    expect(me.json().data.user.hasPassword).toBe(false);
  });
});

describe('create-staff-user CLI', () => {
  it('creates, refuses duplicates, resets on request', async () => {
    const r = await createStaffUser({ email: 'New.Staff@Example.com', name: 'New Staff', role: 'ad_manager' });
    expect(r.created).toBe(true);
    expect(r.generatedPassword).toHaveLength(20);
    const u = await prisma.user.findUniqueOrThrow({ where: { email: 'new.staff@example.com' }, include: { roles: { include: { role: true } } } });
    expect(u.mobile).toBeNull();
    expect(u.roles.map((x) => x.role.name)).toEqual(['ad_manager']);
    expect(u.passwordHash).not.toContain(r.generatedPassword!);
    expect((await pwLogin('new.staff@example.com', r.generatedPassword!)).statusCode).toBe(200);
    expect(await prisma.auditLog.count({ where: { action: 'user.create_staff', entityId: String(u.id) } })).toBe(1);

    await expect(createStaffUser({ email: 'new.staff@example.com', name: 'X', role: 'admin' })).rejects.toThrow(/already exists/);
    await expect(createStaffUser({ email: 'x2@example.com', name: 'X', role: 'head' })).rejects.toThrow(/not a staff role/);
    await expect(createStaffUser({ email: 'x3@example.com', name: 'X', role: 'admin', password: 'weak' })).rejects.toThrow();

    await prisma.user.update({ where: { id: u.id }, data: { failedLogins: 3, lockedUntil: new Date(Date.now() + 600_000) } });
    const reset = await createStaffUser({ email: 'new.staff@example.com', name: 'New Staff', role: 'ad_manager', resetPassword: true, password: 'Reset-Pass-Word-55' });
    expect(reset.created).toBe(false);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(after.lockedUntil).toBeNull();
    expect(after.failedLogins).toBe(0);
    expect((await pwLogin('new.staff@example.com', 'Reset-Pass-Word-55')).statusCode).toBe(200);
  });

  it('runs as a script: prints a generated password once; reads password from env', () => {
    const run = (args: string[], env: Record<string, string> = {}) =>
      execFileSync('npx', ['tsx', 'scripts/create-staff-user.ts', ...args], { cwd: apiDir, env: { ...process.env, ...env }, encoding: 'utf8', shell: true });
    const out = run(['--email', 'cli.one@example.com', '--name', '"Cli One"', '--role', 'finance']);
    expect(out).toMatch(/store this now/i);
    const generated = out.trim().split(/\r?\n/).pop()!;
    expect(generated).toHaveLength(20);
    const out2 = run(['--email', 'cli.two@example.com', '--name', '"Cli Two"', '--role', 'finance', '--password-from-env', 'STAFF_PASSWORD'], { STAFF_PASSWORD: 'Env-Supplied-Pw-99' });
    expect(out2).not.toContain('Env-Supplied-Pw-99');
    expect(() => run(['--email', 'cli.two@example.com', '--name', '"Cli Two"', '--role', 'finance'])).toThrow();
  }, 120_000);
});
