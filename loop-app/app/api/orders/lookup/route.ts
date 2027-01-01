import { NextResponse } from 'next/server';
import { fail, rateLimited, readJson } from '@/lib/http';
import { findOrder, lookupSchema } from '@/lib/shop/orders';

// POST, so the phone number stays out of URLs and server logs.
export async function POST(req: Request) {
  if (rateLimited(req, 'lookup', 10)) return fail(429, 'RATE_LIMITED', 'Too many attempts. Wait a minute and try again.');
  const parsed = lookupSchema.safeParse(await readJson(req));
  if (!parsed.success) return fail(422, 'INVALID', 'Enter the order number and the phone used to order.');
  const order = await findOrder(parsed.data);
  return order ? NextResponse.json(order) : fail(404, 'NOT_FOUND', 'No order matches that number and phone.');
}
