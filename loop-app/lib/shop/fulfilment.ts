import 'server-only';
import { prisma } from '@/lib/prisma';

/** Which step may follow which. Anything else is refused. */
export const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'] } as const;
export type Target = 'confirmed' | 'shipped' | 'cancelled';

export async function moveOrder(
  id: number,
  target: Target,
  actor: string,
  { onlyUnpaid = false } = {},
): Promise<'ok' | 'missing' | 'conflict'> {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id }, select: { status: true, orderNumber: true, items: true } });
    if (!order) return 'missing';
    const from = order.status as keyof typeof NEXT;
    if (!(NEXT[from] as readonly string[] | undefined)?.includes(target)) return 'conflict';
    // The status is part of the condition, so two people cannot both move one order.
    const moved = await tx.order.updateMany({
      where: { id, status: from, ...(onlyUnpaid ? { OR: [{ paymentStatus: null }, { paymentStatus: { not: 'PAID' } }] } : {}) },
      data: { status: target, orderStatus: target.toUpperCase() },
    });
    if (moved.count !== 1) return 'conflict';
    if (target !== 'confirmed') {
      for (const line of [...order.items].sort((a, b) => a.productId - b.productId)) {
        await tx.inventory.update({
          where: { productId: line.productId },
          data: {
            reservedQty: { decrement: line.quantity },
            ...(target === 'shipped' ? { soldQty: { increment: line.quantity } } : { availableQty: { increment: line.quantity } }),
          },
        });
      }
    }
    await tx.orderTrackHistory.create({ data: { orderId: id, status: target, remark: `${from} to ${target} by ${actor}` } });
    return 'ok';
  });
}
