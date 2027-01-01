import { NextResponse } from 'next/server';
import { z } from 'zod';
import { fail, rateLimited, readJson } from '@/lib/http';
import { answer } from '@/lib/shop/assistant';
import { listProducts } from '@/lib/shop/catalog';

const schema = z.object({ message: z.string().trim().min(1).max(300) });

export async function POST(req: Request) {
  if (rateLimited(req, 'assistant', 30)) return fail(429, 'RATE_LIMITED', 'Too many questions. Wait a minute and try again.');
  const parsed = schema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, 'INVALID', 'Write a question of up to 300 characters.');
  return NextResponse.json(answer(parsed.data.message, await listProducts()));
}
