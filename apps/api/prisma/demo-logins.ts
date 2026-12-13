/**
 * Demo logins for the live site (before DLT SMS is approved).
 * Adds 5 made-up families whose heads can log in, plus 1 demo admin, on the mobiles below.
 * Additive and re-runnable: it first removes anything it created before. `--remove` only removes.
 * These mobiles must also be in DEMO_OTP_MOBILES on the server so OTP 123456 works for them.
 *
 *   npx tsx prisma/demo-logins.ts            # add (or refresh)
 *   npx tsx prisma/demo-logins.ts --remove   # delete everything this script added
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const DEMO_MEMBERS = [
  { mobile: '9000090001', head: 'Ankit Daga', spouse: 'Neha Daga', area: 'Jayanagar', no: 'MSB-9901', occupation: 'Chartered Accountant' },
  { mobile: '9000090002', head: 'Vikas Bangur', spouse: 'Pooja Bangur', area: 'Malleshwaram', no: 'MSB-9902', occupation: 'Businessman' },
  { mobile: '9000090003', head: 'Rohit Somani', spouse: 'Kavita Somani', area: 'Koramangala', no: 'MSB-9903', occupation: 'Software Engineer' },
  { mobile: '9000090004', head: 'Manish Kabra', spouse: 'Ritu Kabra', area: 'Basavanagudi', no: 'MSB-9904', occupation: 'Trader' },
  { mobile: '9000090005', head: 'Sanjay Lahoti', spouse: 'Anita Lahoti', area: 'Whitefield', no: 'MSB-9905', occupation: 'Doctor' },
] as const;
export const DEMO_ADMIN = { mobile: '9000090006', name: 'Demo Admin' } as const;
const ALL_MOBILES = [...DEMO_MEMBERS.map((m) => m.mobile), DEMO_ADMIN.mobile];

async function remove() {
  const users = await prisma.user.findMany({ where: { mobile: { in: ALL_MOBILES } }, select: { id: true, person: { select: { familyId: true } } } });
  const userIds = users.map((u) => u.id);
  const familyIds = [...new Set(users.map((u) => u.person?.familyId).filter((x): x is number => !!x))];
  // also catch families left without a user (e.g. a half-finished earlier run)
  const byNo = await prisma.family.findMany({ where: { membershipNo: { in: DEMO_MEMBERS.map((m) => m.no) } }, select: { id: true } });
  for (const f of byNo) if (!familyIds.includes(f.id)) familyIds.push(f.id);

  await prisma.notificationDelivery.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.file.updateMany({ where: { ownerUserId: { in: userIds } }, data: { ownerUserId: null } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await prisma.business.deleteMany({ where: { familyId: { in: familyIds } } });
  await prisma.payment.deleteMany({ where: { familyId: { in: familyIds } } });
  await prisma.family.deleteMany({ where: { id: { in: familyIds } } });
  console.log(`removed ${userIds.length} logins, ${familyIds.length} families`);
}

async function add() {
  const zones = await prisma.zone.findMany({ orderBy: { sort: 'asc' } });
  const role = async (name: string) => (await prisma.role.findUniqueOrThrow({ where: { name } })).id;
  const headRole = await role('head');
  const adminRole = await role('admin');

  for (const [i, m] of DEMO_MEMBERS.entries()) {
    const family = await prisma.family.create({
      data: {
        membershipNo: m.no, zoneId: zones.length ? zones[i % zones.length]!.id : null, status: 'ACTIVE',
        subscriptionStatus: 'ACTIVE', subscriptionValidUntil: new Date(2027, 2, 31),
        addressLine: `${12 + i * 7}, ${3 + i}th Cross, ${m.area}`, area: m.area, pincode: `5600${String(11 + i * 9).padStart(2, '0')}`,
      },
    });
    const head = await prisma.person.create({
      data: { familyId: family.id, isHead: true, name: m.head, relation: 'SELF', gender: 'MALE', mobile: m.mobile,
        dob: new Date(1978 + i * 2, i * 2, 5 + i * 4), occupation: m.occupation, education: 'B.Com', bloodGroup: 'B+' },
    });
    await prisma.person.create({
      data: { familyId: family.id, isHead: false, name: m.spouse, relation: 'SPOUSE', gender: 'FEMALE',
        dob: new Date(1981 + i * 2, i * 2 + 1, 9 + i * 3), occupation: 'Homemaker', education: 'M.Com', bloodGroup: 'O+' },
    });
    await prisma.user.create({ data: { mobile: m.mobile, personId: head.id, displayName: m.head, roles: { create: { roleId: headRole } } } });
  }
  await prisma.user.create({ data: { mobile: DEMO_ADMIN.mobile, displayName: DEMO_ADMIN.name, roles: { create: { roleId: adminRole } } } });
  console.log(`added ${DEMO_MEMBERS.length} member logins + 1 admin login`);
}

async function main() {
  const clash = await prisma.person.count({ where: { mobile: { in: ALL_MOBILES }, user: null } });
  if (clash) throw new Error(`${clash} existing member(s) already use a demo mobile — pick other numbers`);
  await remove();
  if (!process.argv.includes('--remove')) await add();
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
