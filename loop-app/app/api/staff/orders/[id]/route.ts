import { NextResponse } from 'next/server';
import { z } from 'zod';
import { denyUnlessStaff, getStaff } from '@/lib/auth/staff';
import { fail, readJson } from '@/lib/http';
import { moveOrder } from '@/lib/shop/fulfilment';

const schema = z.object({ status: z.enum(['confirmed', 'shipped', 'cancelled']) });

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = schema.safeParse(await readJson(req));
  const denied = await denyUnlessStaff(parsed.data?.status === 'cancelled' ? ['manager', 'admin'] : undefined);
  if (denied) return denied;
  const id = Number((await params).id);
  if (!parsed.success || !Number.isInteger(id)) return fail(422, 'INVALID', 'Unknown order step.');
  const result = await moveOrder(id, parsed.data.status, (await getStaff())!.email);
  if (result === 'missing') return fail(404, 'NOT_FOUND', 'No such order.');
  if (result === 'conflict') return fail(409, 'CONFLICT', 'This order already moved on. Refresh the page.');
  return NextResponse.json({ ok: true });
}
