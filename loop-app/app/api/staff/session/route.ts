import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { signIn, signOut, STAFF_COOKIE } from '@/lib/auth/staff';
import { fail, rateLimited, readJson } from '@/lib/http';

const schema = z.object({ email: z.email().max(255), password: z.string().min(1).max(72) });

export async function POST(req: Request) {
  if (rateLimited(req, 'staff', 5)) return fail(429, 'RATE_LIMITED', 'Too many attempts. Wait a minute and try again.');
  const parsed = schema.safeParse(await readJson(req));
  const session = parsed.success ? await signIn(parsed.data.email, parsed.data.password) : null;
  if (!session) return fail(401, 'INVALID_CREDENTIALS', 'Wrong email or password.');
  (await cookies()).set(STAFF_COOKIE, session.token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.COOKIE_SECURE !== 'false',
    path: '/',
    maxAge: session.maxAge,
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const jar = await cookies();
  const token = jar.get(STAFF_COOKIE)?.value;
  if (token) await signOut(token);
  jar.delete(STAFF_COOKIE);
  return NextResponse.json({ ok: true });
}
