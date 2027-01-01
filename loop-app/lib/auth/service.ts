import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { fail, readJson } from '@/lib/http';

const MIN_LENGTH = 32;
const digest = (value: string) => createHash('sha256').update(value).digest();

/** Returns a 401 to send back, or null when the caller holds N8N_SERVICE_TOKEN. */
export function denyUnlessService(req: Request) {
  const expected = process.env.N8N_SERVICE_TOKEN ?? '';
  const given = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? '';
  const configured = expected.length >= MIN_LENGTH;
  if (!configured) console.error(`N8N_SERVICE_TOKEN is missing or shorter than ${MIN_LENGTH} characters; service calls are refused.`);
  // Equal-length digests, so the comparison takes the same time for every guess.
  const match = timingSafeEqual(digest(given), digest(expected));
  return configured && match ? null : fail(401, 'UNAUTHENTICATED', 'A valid service token is required.');
}

/** What a service function answers: a body, and a status when it is not 200. */
export interface Reply {
  status?: number;
  body: object;
}

export async function respond(work: () => Promise<Reply>) {
  try {
    const { status = 200, body } = await work();
    return NextResponse.json(body, { status });
  } catch (error) {
    console.error('Service call failed:', error);
    return fail(503, 'UNAVAILABLE', 'The shop could not complete this. Nothing was changed.');
  }
}

/** A POST handler for n8n: token first, then input, then the work. */
export function serviceRoute<S extends z.ZodType>(schema: S, work: (input: z.output<S>) => Promise<Reply>) {
  return async (req: Request) => {
    const denied = denyUnlessService(req);
    if (denied) return denied;
    const parsed = schema.safeParse(await readJson(req));
    if (!parsed.success) return fail(422, 'INVALID', 'The request is not valid.', { fields: z.flattenError(parsed.error).fieldErrors });
    return respond(() => work(parsed.data));
  };
}
