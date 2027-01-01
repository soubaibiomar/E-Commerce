import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Reply } from '@/lib/auth/service';

const HOLD_MINUTES = 30;
/** A chat visitor is anonymous, so a hold stays small. Checkout has its own limit. */
const MAX_UNITS = 2;

const productId = z.number().int().positive();
const sessionId = z.uuid();
export const inventorySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('check'), productId }),
  z.object({ action: z.literal('reserve'), productId, quantity: z.number().int().min(1).max(MAX_UNITS), sessionId }),
  z.object({ action: z.literal('release'), productId, sessionId }),
  z.object({ action: z.literal('expire') }),
]);

interface Hold {
  id: string;
  product_id: number;
  quantity: number;
}

/** Gives one hold back. The status is part of the condition, so it cannot be given back twice. */
const giveBack = (hold: Hold) =>
  prisma.$transaction(async (tx) => {
    const closed = await tx.$executeRaw`UPDATE inventory_reservations SET status = 'RELEASED' WHERE id = ${hold.id} AND status = 'ACTIVE'`;
    if (closed !== 1) return 0;
    await tx.inventory.update({
      where: { productId: hold.product_id },
      data: { availableQty: { increment: hold.quantity }, reservedQty: { decrement: hold.quantity } },
    });
    return hold.quantity;
  });

async function releaseExpired() {
  const expired = await prisma.$queryRaw<Hold[]>`
    SELECT id, product_id, quantity FROM inventory_reservations WHERE status = 'ACTIVE' AND expires_at <= NOW()`;
  let units = 0;
  for (const hold of expired) units += await giveBack(hold);
  return units;
}

export async function handleInventory(input: z.output<typeof inventorySchema>): Promise<Reply> {
  const expiredUnits = await releaseExpired();
  if (input.action === 'expire') return { body: { releasedUnits: expiredUnits } };

  const product = await prisma.product.findFirst({
    where: { id: input.productId, productPrice: { gt: 0 } },
    select: { productName: true, productAvailability: true, inventory: { select: { availableQty: true } } },
  });
  if (!product) return { status: 404, body: { error: { code: 'UNKNOWN_PRODUCT', message: 'No such product.' } } };
  const name = product.productName;
  const onSale = product.productAvailability === 'In Stock';

  if (input.action === 'check') {
    const available = onSale ? (product.inventory?.availableQty ?? 0) : 0;
    return { body: { productId: input.productId, name, available, inStock: available > 0 } };
  }

  if (input.action === 'release') {
    const holds = await prisma.$queryRaw<Hold[]>`
      SELECT id, product_id, quantity FROM inventory_reservations
      WHERE session_id = ${input.sessionId} AND product_id = ${input.productId} AND status = 'ACTIVE'`;
    let units = 0;
    for (const hold of holds) units += await giveBack(hold);
    return { body: { productId: input.productId, name, releasedUnits: units } };
  }

  const { quantity } = input;
  return prisma.$transaction(async (tx): Promise<Reply> => {
    // Locking the stock row first makes simultaneous requests for one product wait for each other.
    const [stock] = await tx.$queryRaw<{ available_qty: number }[]>`
      SELECT available_qty FROM inventory WHERE product_id = ${input.productId} FOR UPDATE`;
    const [held] = await tx.$queryRaw<(Hold & { expires_at: Date })[]>`
      SELECT id, product_id, quantity, expires_at FROM inventory_reservations
      WHERE session_id = ${input.sessionId} AND product_id = ${input.productId} AND status = 'ACTIVE' LIMIT 1`;
    if (held) return { body: { reserved: true, alreadyHeld: true, reservationId: held.id, name, quantity: held.quantity } };
    if (!onSale || !stock || stock.available_qty < quantity) {
      return { status: 409, body: { reserved: false, error: { code: 'OUT_OF_STOCK', message: 'Not enough units in stock.' }, name } };
    }
    const id = randomUUID();
    await tx.inventory.update({
      where: { productId: input.productId },
      data: { availableQty: { decrement: quantity }, reservedQty: { increment: quantity } },
    });
    await tx.$executeRaw`
      INSERT INTO inventory_reservations (id, product_id, quantity, session_id, status, expires_at)
      VALUES (${id}, ${input.productId}, ${quantity}, ${input.sessionId}, 'ACTIVE', NOW() + INTERVAL ${HOLD_MINUTES} MINUTE)`;
    return { body: { reserved: true, reservationId: id, name, quantity, minutes: HOLD_MINUTES } };
  });
}
