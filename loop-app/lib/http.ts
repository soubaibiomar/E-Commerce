import 'server-only';
import { NextResponse } from 'next/server';

export function fail(status: number, code: string, message: string, extra: object = {}) {
  return NextResponse.json({ error: { code, message, ...extra } }, { status });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

/**
 * Fixed-window limiter held in memory. It protects one server process; run a shared
 * store (Redis is already in docker-compose) before scaling to several instances.
 */
const windows = new Map<string, { count: number; resetAt: number }>();

export function rateLimited(req: Request, scope: string, max: number, windowMs = 60_000): boolean {
  const ip = req.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'local';
  const key = `${scope}:${ip}`;
  const now = Date.now();
  if (windows.size > 5000) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  current.count += 1;
  return current.count > max;
}
