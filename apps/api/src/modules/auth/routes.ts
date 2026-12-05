import crypto from 'node:crypto';
import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import { z } from 'zod';
import { otpRequestSchema, otpVerifySchema, refreshSchema } from '@msblr/shared';
import { prisma } from '../../lib/prisma';
import { env, isProd } from '../../lib/env';
import { parse } from '../../lib/parse';
import { httpError } from '../../lib/errors';
import { audit } from '../../lib/audit';
import { getSmsProvider, DEV_OTP, otpBypassFor, otpCodeFor } from '../../lib/sms';
import {
  ACCESS_TTL_SEC, REFRESH_COOKIE, authenticate, createSession, hashToken, loadAuthUser, requireStaff, rotateRefresh, signAccess,
} from '../../lib/auth';
import { burnPasswordTime, hashPassword, passwordPolicyError, verifyPassword } from '../../lib/password';

const MAX_PASSWORD_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const passwordLoginSchema = z.object({ email: z.string().trim().min(3).max(254), password: z.string().min(1).max(1024), trustDevice: z.boolean().optional() });
const passwordChangeSchema = z.object({ currentPassword: z.string().min(1).max(1024), newPassword: z.string().min(1).max(1024) });

/** Native app clients (header X-Msblr-Client: app) get the refresh token in the JSON body instead of relying on cookies. */
const isAppClient = (req: { headers: Record<string, unknown> }) => String(req.headers['x-msblr-client'] ?? '').toLowerCase() === 'app';
function appPlatform(req: { headers: Record<string, unknown> }): string {
  const p = String(req.headers['x-msblr-platform'] ?? '').toLowerCase();
  return p === 'android' || p === 'ios' ? p : 'app';
}

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS = 3;
const SEND_WINDOW_MS = 15 * 60_000;
const RESEND_AFTER_SEC = 30;

const hashOtp = (mobile: string, code: string) => crypto.createHmac('sha256', env.JWT_SECRET).update(`${mobile}:${code}`).digest('hex');

/** Resolves the login account for a mobile or throws a friendly, coded error. */
async function resolveUser(mobile: string) {
  const user = await prisma.user.findUnique({ where: { mobile } });
  if (user) {
    if (user.status !== 'ACTIVE') throw httpError(403, 'ACCOUNT_DISABLED', 'This account has been disabled. Please contact the Sabha office.');
    return user;
  }
  const person = await prisma.person.findFirst({
    where: { mobile, deletedAt: null },
    include: { family: { include: { persons: { where: { isHead: true }, select: { name: true } } } } },
  });
  if (person) {
    const head = person.family.persons[0]?.name ?? null;
    if (person.family.status === 'PENDING') {
      throw httpError(403, 'REGISTRATION_PENDING', 'Your family registration is under review. You can sign in once the Sabha approves it.', { headName: head });
    }
    throw httpError(403, 'LOGIN_PENDING', 'Login is not active for this number yet. The head of your family needs to request it, and the Sabha will approve it.', {
      personName: person.name,
      headName: head,
      membershipNo: person.family.membershipNo,
    });
  }
  throw httpError(404, 'NOT_REGISTERED', 'This mobile number is not registered with the Sabha. Please register your family first.');
}

function setRefreshCookie(reply: FastifyReply, token: string, expiresAt: Date, persistent: boolean) {
  reply.setCookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/api/auth',
    ...(persistent ? { expires: expiresAt } : {}),
  });
}
const clearRefreshCookie = (reply: FastifyReply) => reply.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });

const routes: FastifyPluginAsync = async (app) => {
  app.post('/otp/request', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req) => {
    const { mobile } = parse(otpRequestSchema, req.body);
    await resolveUser(mobile);
    const since = new Date(Date.now() - SEND_WINDOW_MS);
    const sends = await prisma.otpRequest.findMany({ where: { mobile, createdAt: { gte: since } }, orderBy: { createdAt: 'desc' } });
    if (sends.length >= MAX_SENDS) {
      const wait = Math.max(1, Math.ceil((sends[sends.length - 1]!.createdAt.getTime() + SEND_WINDOW_MS - Date.now()) / 60_000));
      throw httpError(429, 'OTP_SEND_LIMIT', `Too many OTP requests. Please try again in ${wait} minute${wait > 1 ? 's' : ''}.`, { retryAfterMin: wait });
    }
    const last = sends[0];
    if (last && Date.now() - last.createdAt.getTime() < RESEND_AFTER_SEC * 1000 && !otpBypassFor(mobile)) {
      throw httpError(429, 'OTP_TOO_SOON', `Please wait ${RESEND_AFTER_SEC} seconds before requesting another OTP.`);
    }
    const code = otpCodeFor(mobile, () => String(crypto.randomInt(100000, 1000000)));
    await prisma.otpRequest.create({
      data: { mobile, otpHash: hashOtp(mobile, code), expiresAt: new Date(Date.now() + OTP_TTL_MS), ip: req.ip },
    });
    await getSmsProvider().sendOtp(mobile, code);
    return { data: { sent: true, expiresInSec: OTP_TTL_MS / 1000, resendAfterSec: RESEND_AFTER_SEC, sendsLeft: MAX_SENDS - sends.length - 1 } };
  });

  app.post('/otp/verify', { config: { rateLimit: { max: 20, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const b = parse(otpVerifySchema, req.body);
    const user = await resolveUser(b.mobile);

    const bypass = otpBypassFor(b.mobile) && b.code === DEV_OTP;
    if (!bypass) {
      const otp = await prisma.otpRequest.findFirst({
        where: { mobile: b.mobile, consumed: false, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      });
      if (!otp) throw httpError(400, 'OTP_EXPIRED', 'This OTP has expired. Please request a new one.');
      if (otp.attempts >= MAX_ATTEMPTS) throw httpError(429, 'OTP_ATTEMPTS', 'Too many wrong attempts. Please request a new OTP.');
      const ok = crypto.timingSafeEqual(Buffer.from(hashOtp(b.mobile, b.code)), Buffer.from(otp.otpHash));
      if (!ok) {
        const upd = await prisma.otpRequest.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
        const left = MAX_ATTEMPTS - upd.attempts;
        throw httpError(400, 'OTP_INVALID', left > 0 ? `Incorrect OTP. ${left} attempt${left > 1 ? 's' : ''} left.` : 'Too many wrong attempts. Please request a new OTP.', { attemptsLeft: left });
      }
      await prisma.otpRequest.update({ where: { id: otp.id }, data: { consumed: true } });
    } else {
      await prisma.otpRequest.updateMany({ where: { mobile: b.mobile, consumed: false }, data: { consumed: true } });
    }

    const app = isAppClient(req);
    const platform = app ? appPlatform(req) : (b.platform ?? 'web');
    const s = await createSession(user.id, { trustDevice: b.trustDevice, deviceName: b.deviceName ?? (req.headers['user-agent'] as string | undefined)?.slice(0, 80), platform });
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const u = (await loadAuthUser(user.id, s.sessionId))!;
    const accessToken = signAccess(u, s.sessionId);
    await audit(req, { action: 'auth.login', entity: 'user', entityId: user.id, summary: `${u.name} signed in (${platform})`, actor: { userId: u.id, name: u.name, role: u.roles.join(',') } });
    setRefreshCookie(reply, s.refreshToken, s.expiresAt, s.persistent);
    return {
      data: {
        accessToken,
        expiresIn: ACCESS_TTL_SEC,
        ...(app || platform !== 'web' ? { refreshToken: s.refreshToken } : {}),
        user: { id: u.id, name: u.name, mobile: u.mobile, roles: u.roles, isStaff: u.isStaff, isHead: u.isHead, language: u.language },
      },
    };
  });

  // ---------- staff email + password login (hidden /admin-login page) ----------
  app.post('/password/login', { config: { rateLimit: { max: 5, timeWindow: '15 minutes' } } }, async (req, reply) => {
    const b = parse(passwordLoginSchema, req.body);
    const email = b.email.trim().toLowerCase();
    const invalid = () => httpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
    const user = await prisma.user.findUnique({ where: { email }, include: { roles: { include: { role: { select: { isStaff: true } } } } } });
    const eligible = !!user && !!user.passwordHash && user.status === 'ACTIVE' && user.roles.some((r) => r.role.isStaff);
    if (!user || !eligible) {
      await burnPasswordTime(b.password);
      await audit(req, { action: 'auth.login_failed', entity: 'user', summary: `Failed password sign-in for ${email}`, actor: { userId: null, name: email } });
      throw invalid();
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const mins = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000));
      await audit(req, { action: 'auth.login_failed', entity: 'user', entityId: user.id, summary: `Sign-in attempt while locked for ${email}`, actor: { userId: null, name: email } });
      throw httpError(429, 'ACCOUNT_LOCKED', `Too many failed attempts. Try again in ${mins} minute${mins > 1 ? 's' : ''}.`, { retryAfterMin: mins });
    }
    const ok = await verifyPassword(b.password, user.passwordHash);
    if (!ok) {
      const upd = await prisma.user.update({ where: { id: user.id }, data: { failedLogins: { increment: 1 } }, select: { failedLogins: true } });
      if (upd.failedLogins >= MAX_PASSWORD_FAILS) {
        await prisma.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MS) } });
      }
      await audit(req, { action: 'auth.login_failed', entity: 'user', entityId: user.id, summary: `Failed password sign-in for ${email}`, actor: { userId: null, name: email } });
      throw invalid();
    }
    const s = await createSession(user.id, { trustDevice: b.trustDevice, deviceName: (req.headers['user-agent'] as string | undefined)?.slice(0, 80), platform: isAppClient(req) ? appPlatform(req) : 'web' });
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null } });
    const u = (await loadAuthUser(user.id, s.sessionId))!;
    const accessToken = signAccess(u, s.sessionId);
    await audit(req, { action: 'auth.login', entity: 'user', entityId: user.id, summary: `${u.name} signed in (password)`, actor: { userId: u.id, name: u.name, role: u.roles.join(',') } });
    setRefreshCookie(reply, s.refreshToken, s.expiresAt, s.persistent);
    return {
      data: {
        accessToken,
        expiresIn: ACCESS_TTL_SEC,
        ...(isAppClient(req) ? { refreshToken: s.refreshToken } : {}),
        user: { id: u.id, name: u.name, mobile: u.mobile, email: u.email, hasPassword: u.hasPassword, roles: u.roles, isStaff: u.isStaff, isHead: u.isHead, language: u.language },
      },
    };
  });

  app.post('/password/change', { preHandler: requireStaff, config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req) => {
    const b = parse(passwordChangeSchema, req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { passwordHash: true } });
    if (!user?.passwordHash) throw httpError(400, 'NO_PASSWORD', 'This account does not use a password.');
    if (!(await verifyPassword(b.currentPassword, user.passwordHash))) throw httpError(400, 'WRONG_PASSWORD', 'Current password is incorrect.');
    const policy = passwordPolicyError(b.newPassword);
    if (policy) throw httpError(400, 'WEAK_PASSWORD', policy);
    if (b.newPassword === b.currentPassword) throw httpError(400, 'WEAK_PASSWORD', 'New password must be different from the current one.');
    const passwordHash = await hashPassword(b.newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: req.user.id }, data: { passwordHash, passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null } });
      await tx.session.updateMany({
        where: { userId: req.user.id, revokedAt: null, ...(req.user.sessionId ? { id: { not: req.user.sessionId } } : {}) },
        data: { revokedAt: new Date() },
      });
      await audit(req, { action: 'auth.password_change', entity: 'user', entityId: req.user.id, summary: `${req.user.name} changed their password` }, tx);
    });
    return { data: { ok: true } };
  });

  app.post('/refresh', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = parse(refreshSchema, req.body ?? {});
    const token = req.cookies[REFRESH_COOKIE] ?? body.refreshToken;
    if (!token) throw httpError(401, 'INVALID_REFRESH', 'Please sign in.');
    try {
      const r = await rotateRefresh(token);
      const persistent = r.expiresAt.getTime() - Date.now() > 36 * 3600_000;
      setRefreshCookie(reply, r.refreshToken, r.expiresAt, persistent);
      const fromBody = !req.cookies[REFRESH_COOKIE] || isAppClient(req);
      return { data: { accessToken: r.accessToken, expiresIn: ACCESS_TTL_SEC, ...(fromBody ? { refreshToken: r.refreshToken } : {}) } };
    } catch (e) {
      clearRefreshCookie(reply);
      throw e;
    }
  });

  app.post('/logout', async (req, reply) => {
    const body = parse(refreshSchema, req.body ?? {});
    const token = req.cookies[REFRESH_COOKIE] ?? body.refreshToken;
    if (token) {
      const s = await prisma.session.findUnique({ where: { refreshHash: hashToken(token) } });
      if (s && !s.revokedAt) {
        await prisma.session.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
        await audit(req, { action: 'auth.logout', entity: 'user', entityId: s.userId, summary: 'Signed out', actor: { userId: s.userId } });
      }
    }
    clearRefreshCookie(reply);
    return { data: { ok: true } };
  });

  app.get('/sessions', { preHandler: authenticate }, async (req) => {
    const rows = await prisma.session.findMany({
      where: { userId: req.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
    });
    return {
      data: rows.map((s) => ({
        id: s.id, deviceName: s.deviceName, platform: s.platform, createdAt: s.createdAt, lastUsedAt: s.lastUsedAt, expiresAt: s.expiresAt,
        current: s.id === req.user.sessionId,
      })),
    };
  });

  app.delete('/sessions/:id', { preHandler: authenticate }, async (req) => {
    const { id } = req.params as { id: string };
    const s = await prisma.session.findFirst({ where: { id, userId: req.user.id, revokedAt: null } });
    if (!s) throw httpError(404, 'NOT_FOUND', 'Session not found');
    await prisma.session.update({ where: { id }, data: { revokedAt: new Date() } });
    await audit(req, { action: 'auth.session_revoke', entity: 'session', entityId: id, summary: `Revoked session ${s.deviceName ?? id}` });
    return { data: { ok: true } };
  });
};
export default routes;
