import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { compare } from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { fail } from '@/lib/http';

export const STAFF_COOKIE = 'zeytech_staff';
const SESSION_HOURS = 4;

export type StaffRole = 'support' | 'manager' | 'admin';
export interface Staff {
  id: number;
  email: string;
  name: string;
  role: StaffRole;
}

/** Same staff_users and staff_sessions tables as the PHP console, so both accept one account. */
export async function getStaff(): Promise<Staff | null> {
  const bearer = (await headers()).get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  const token = bearer ?? (await cookies()).get(STAFF_COOKIE)?.value;
  if (!token) return null;
  const rows = await prisma.$queryRaw<Staff[]>`
    SELECT u.id, u.email, u.name, u.role
    FROM staff_sessions s JOIN staff_users u ON u.id = s.staff_id
    WHERE s.session_token = ${token} AND s.expires_at > NOW() AND u.status = 'active'
    LIMIT 1`;
  return rows[0] ?? null;
}

/** Returns an error response to send back, or null when the caller is allowed. */
export async function denyUnlessStaff(roles?: StaffRole[]) {
  const staff = await getStaff();
  if (!staff) return fail(401, 'UNAUTHENTICATED', 'Sign in as staff to use this.');
  if (roles && !roles.includes(staff.role)) return fail(403, 'FORBIDDEN', 'Your role cannot do this.');
  return null;
}

const UNKNOWN_USER_HASH = '$2b$12$' + createHash('sha256').update('zeytech').digest('hex').slice(0, 53);

export async function signIn(email: string, password: string) {
  const rows = await prisma.$queryRaw<(Staff & { password_hash: string })[]>`
    SELECT id, email, name, role, password_hash FROM staff_users
    WHERE email = ${email} AND status = 'active' LIMIT 1`;
  // Always run one comparison, so timing does not reveal which emails exist.
  const ok = await compare(password, rows[0]?.password_hash ?? UNKNOWN_USER_HASH).catch(() => false);
  if (!rows[0] || !ok) return null;
  const staff = rows[0];
  const token = `zt_sess_${randomBytes(32).toString('hex')}`;
  await prisma.$transaction([
    prisma.$executeRaw`DELETE FROM staff_sessions WHERE expires_at <= NOW()`,
    prisma.$executeRaw`
      INSERT INTO staff_sessions (session_token, staff_id, email, role, expires_at)
      VALUES (${token}, ${staff.id}, ${staff.email}, ${staff.role}, DATE_ADD(NOW(), INTERVAL ${SESSION_HOURS} HOUR))`,
  ]);
  return { token, maxAge: SESSION_HOURS * 3600 };
}

export async function signOut(token: string) {
  await prisma.$executeRaw`DELETE FROM staff_sessions WHERE session_token = ${token}`;
}
