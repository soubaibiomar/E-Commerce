import 'server-only';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { zoneForCity } from './delivery';

/** 0612345678, 06 12 34 56 78 and +212612345678 all become +212612345678. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/[\s().-]/g, '').replace(/^00/, '+');
  const local = digits.match(/^(?:\+212|212|0)([5-7]\d{8})$/);
  return local ? `+212${local[1]}` : null;
}

const phone = z.string().max(30).transform((value, ctx) => {
  const normalized = normalizePhone(value);
  if (!normalized) {
    ctx.addIssue({ code: 'custom', message: 'Enter a Moroccan number, such as 06 12 34 56 78.' });
    return z.NEVER;
  }
  return normalized;
});

export const checkoutSchema = z.object({
  idempotencyKey: z.uuid(),
  name: z.string().trim().min(2, 'Enter your full name.').max(120),
  phone,
  city: z.string().trim().min(2, 'Enter your city.').max(100),
  address: z.string().trim().min(5, 'Enter your delivery address.').max(400),
  items: z
    .array(z.object({ id: z.number().int().positive(), quantity: z.number().int().min(1).max(10) }))
    .min(1, 'Your bag is empty.')
    .max(30),
  /** The fee the customer saw. Never used as the price: an order whose fee differs from ours is refused. */
  deliveryFee: z.number().min(0).optional(),
});
export const lookupSchema = z.object({ orderNumber: z.string().trim().toUpperCase().min(5).max(40), phone });

export class CheckoutError extends Error {
  constructor(readonly code: 'OUT_OF_STOCK' | 'UNKNOWN_PRODUCT', readonly productId: number) {
    super(code);
  }
}

export class DeliveryFeeError extends Error {
  constructor(readonly fee: number) {
    super('DELIVERY_CHANGED');
  }
}

// No 0/O or 1/I. Ten characters of 32 make the number impractical to guess.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const orderNumber = () => 'ZT-' + Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export async function placeOrder(input: z.output<typeof checkoutSchema>) {
  const wanted = new Map<number, number>();
  for (const item of input.items) wanted.set(item.id, (wanted.get(item.id) ?? 0) + item.quantity);
  // One fixed order of locks, so two carts with the same products cannot deadlock.
  const lines = [...wanted].sort(([a], [b]) => a - b);

  const replay = () =>
    prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { orderNumber: true, totalAmount: true, deliveryFee: true },
    });
  const existing = await replay();
  if (existing) return { orderNumber: existing.orderNumber!, total: existing.totalAmount!, deliveryFee: existing.deliveryFee };

  const { fee } = zoneForCity(input.city);
  if (input.deliveryFee !== undefined && input.deliveryFee !== fee) throw new DeliveryFeeError(fee);

  try {
    return await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: lines.map(([id]) => id) }, productAvailability: 'In Stock', productPrice: { gt: 0 } },
        select: { id: true, productPrice: true },
      });
      const prices = new Map(products.map((p) => [p.id, p.productPrice!]));
      for (const [id] of lines) if (!prices.has(id)) throw new CheckoutError('UNKNOWN_PRODUCT', id);

      for (const [id, quantity] of lines) {
        const reserved = await tx.inventory.updateMany({
          where: { productId: id, availableQty: { gte: quantity } },
          data: { availableQty: { decrement: quantity }, reservedQty: { increment: quantity } },
        });
        if (reserved.count !== 1) throw new CheckoutError('OUT_OF_STOCK', id);
      }

      const total = lines.reduce((sum, [id, quantity]) => sum + prices.get(id)! * quantity, fee);
      const order = await tx.order.create({
        data: {
          orderNumber: orderNumber(),
          idempotencyKey: input.idempotencyKey,
          // productId and quantity keep the older PHP screens readable.
          productId: String(lines[0][0]),
          quantity: lines[0][1],
          totalAmount: total,
          deliveryFee: fee,
          currency: 'MAD',
          paymentMethod: 'COD',
          paymentStatus: 'PENDING',
          orderStatus: 'PENDING',
          status: 'pending',
          shippingCity: input.city,
          shippingAddress: input.address,
          customer: { create: { name: input.name, phone: input.phone } },
          items: { create: lines.map(([id, quantity]) => ({ productId: id, quantity, unitPrice: prices.get(id)! })) },
        },
        select: { orderNumber: true },
      });
      return { orderNumber: order.orderNumber!, total, deliveryFee: fee };
    });
  } catch (error) {
    // The same checkout sent twice at once: the second attempt returns the first order.
    const winner = error instanceof CheckoutError ? null : await replay();
    if (winner) return { orderNumber: winner.orderNumber!, total: winner.totalAmount!, deliveryFee: winner.deliveryFee };
    throw error;
  }
}

/** Both the number and the phone must match, and the answer never says which one was wrong. */
export async function findOrder({ orderNumber, phone }: z.output<typeof lookupSchema>) {
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: {
      orderNumber: true,
      orderDate: true,
      status: true,
      paymentStatus: true,
      totalAmount: true,
      deliveryFee: true,
      currency: true,
      shippingCity: true,
      trackingNumber: true,
      customer: { select: { phone: true } },
      items: { select: { quantity: true, unitPrice: true, product: { select: { productName: true } } } },
    },
  });
  if (!order?.customer?.phone || normalizePhone(order.customer.phone) !== phone) return null;
  return {
    orderNumber: order.orderNumber,
    date: order.orderDate,
    status: order.status,
    paymentStatus: order.paymentStatus,
    total: order.totalAmount,
    deliveryFee: order.deliveryFee,
    currency: order.currency,
    city: order.shippingCity,
    trackingNumber: order.trackingNumber,
    items: order.items.map((i) => ({ name: i.product.productName, quantity: i.quantity, unitPrice: i.unitPrice })),
  };
}
