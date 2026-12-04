/**
 * Create (or reset the password of) a staff account for email + password login at /admin-login.
 * Usage (from apps/api):
 *   npx tsx scripts/create-staff-user.ts --email <e> --name "<display name>" --role super_admin [--password-from-env STAFF_PASSWORD] [--reset-password]
 * Without a password source a random 20-character password is generated and printed ONCE.
 */
import { pathToFileURL } from 'node:url';

export interface StaffOptions {
  email: string;
  name: string;
  role: string;
  password?: string;
  resetPassword?: boolean;
}
export interface StaffResult {
  userId: number;
  created: boolean;
  /** Only set when generated here; never stored in plaintext. */
  generatedPassword?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function createStaffUser(o: StaffOptions): Promise<StaffResult> {
  const { prisma } = await import('../src/lib/prisma');
  const { audit } = await import('../src/lib/audit');
  const { generatePassword, hashPassword, passwordPolicyError } = await import('../src/lib/password');

  const email = o.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) throw new Error('Invalid email address.');
  const name = o.name.trim();
  if (!name) throw new Error('--name is required.');
  const role = await prisma.role.findUnique({ where: { name: o.role } });
  if (!role) throw new Error(`Unknown role "${o.role}".`);
  if (!role.isStaff) throw new Error(`"${o.role}" is not a staff role.`);

  let password = o.password;
  let generated: string | undefined;
  if (password === undefined) password = generated = generatePassword(20);
  else {
    const bad = passwordPolicyError(password);
    if (bad) throw new Error(bad);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && !o.resetPassword) throw new Error('A user with this email already exists. Use --reset-password to set a new password.');
  const passwordHash = await hashPassword(password);

  let userId: number;
  if (existing) {
    userId = existing.id;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.id },
        data: { passwordHash, passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null, status: 'ACTIVE' },
      });
      await tx.session.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } });
      const has = await tx.userRole.findFirst({ where: { userId: existing.id, roleId: role.id, zoneId: null } });
      if (!has) await tx.userRole.create({ data: { userId: existing.id, roleId: role.id } });
      await audit(null, { action: 'user.reset_staff_password', entity: 'user', entityId: existing.id, summary: `Password reset for staff user ${email} (CLI)`, actor: { name: 'cli' } }, tx);
    });
  } else {
    const u = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { email, displayName: name, passwordHash, passwordChangedAt: new Date(), roles: { create: { roleId: role.id } } },
      });
      await audit(null, { action: 'user.create_staff', entity: 'user', entityId: created.id, summary: `Created staff user ${email} as ${role.name} (CLI)`, actor: { name: 'cli' } }, tx);
      return created;
    });
    userId = u.id;
  }
  return { userId, created: !existing, generatedPassword: generated };
}

function parseArgs(argv: string[]) {
  const o: Partial<StaffOptions> & { passwordEnv?: string } = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--email') o.email = argv[++i];
    else if (a === '--name') o.name = argv[++i];
    else if (a === '--role') o.role = argv[++i];
    else if (a === '--password-from-env') o.passwordEnv = argv[++i];
    else if (a === '--reset-password') o.resetPassword = true;
    else throw new Error(`Unknown argument ${a}`);
  }
  const usage = 'Usage: npx tsx scripts/create-staff-user.ts --email <e> --name "<name>" --role super_admin [--password-from-env VAR] [--reset-password]';
  if (!o.email || !o.name || !o.role) throw new Error(usage);
  let password: string | undefined;
  if (o.passwordEnv) {
    password = process.env[o.passwordEnv];
    if (!password) throw new Error(`Environment variable ${o.passwordEnv} is empty or not set.`);
  }
  return { email: o.email, name: o.name, role: o.role, password, resetPassword: o.resetPassword } satisfies StaffOptions;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) {
    try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* env provided by the container */ }
  }
  createStaffUser(parseArgs(process.argv.slice(2)))
    .then(async (r) => {
      console.log(`${r.created ? 'Created' : 'Updated'} staff user #${r.userId}.`);
      if (r.generatedPassword) {
        console.log('Generated password (store this now - it will not be shown again):');
        console.log(r.generatedPassword);
      }
      const { prisma } = await import('../src/lib/prisma');
      await prisma.$disconnect();
    })
    .catch(async (e) => {
      console.error(e instanceof Error ? e.message : String(e));
      process.exitCode = 1;
      try { const { prisma } = await import('../src/lib/prisma'); await prisma.$disconnect(); } catch { /* ignore */ }
    });
}
