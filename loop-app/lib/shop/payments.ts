import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Reply } from '@/lib/auth/service';
import { queueRefund } from './exceptions';

const paymentSchema = z.object({
  eventId: z.string().trim().min(1).max(100),
  eventType: z.literal('payment.succeeded'),
  orderNumber: z.string().trim().min(5).max(40),
  amount: z.number().positive().max(99_999_999),
  currency: z.string().trim().length(3),
});

const error = (status: number, code: string, message: string): Reply => ({ status, body: { verified: false, error: { code, message } } });

function signatureMatches(raw: Buffer, signature: string) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? '';
  if (secret.length < 32) {
    console.error('PAYMENT_WEBHOOK_SECRET is missing or shorter than 32 characters; payment webhooks are refused.');
    return false;
  }
  const expected = createHmac('sha256', secret).update(raw).digest();
  const given = Buffer.from(/^[0-9a-f]{64}$/i.test(signature) ? signature : '', 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** The signature covers the exact bytes received, so nothing is parsed before it is checked. */
export async function settlePayment(raw: Buffer, signature: string): Promise<Reply> {
  if (!signatureMatches(raw, signature)) return error(401, 'INVALID_SIGNATURE', 'The signature does not match.');
  let json: unknown = null;
  try {
    json = JSON.parse(raw.toString('utf8'));
  } catch {
    // Reported below as invalid input.
  }
  const parsed = paymentSchema.safeParse(json);
  if (!parsed.success) return error(422, 'INVALID', 'The payment event is not valid.');
  const event = parsed.data;

  return prisma.$transaction(async (tx): Promise<Reply> => {
    await tx.$queryRaw`SELECT id FROM orders WHERE orderNumber = ${event.orderNumber} FOR UPDATE`;
    const order = await tx.order.findUnique({
      where: { orderNumber: event.orderNumber },
      select: { id: true, status: true, paymentStatus: true, totalAmount: true, deliveryFee: true, currency: true, customer: { select: { name: true } }, items: { select: { quantity: true, unitPrice: true } } },
    });
    if (!order) return error(404, 'UNKNOWN_ORDER', 'No such order.');

    const [seen] = await tx.$queryRaw<{ order_id: number }[]>`SELECT order_id FROM payment_events WHERE provider_event_id = ${event.eventId}`;
    if (seen) return seen.order_id === order.id ? { body: { verified: true, duplicate: true } } : error(409, 'EVENT_REUSED', 'This event belongs to another order.');

    // Checked before anything is stored, so a wrong amount leaves no trace on the order.
    const due = order.items.length ? order.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, order.deliveryFee) : (order.totalAmount ?? 0);
    if (event.currency !== order.currency || Math.round(event.amount * 100) !== Math.round(due * 100)) {
      return error(422, 'AMOUNT_MISMATCH', 'The amount or currency differs from the order.');
    }
    if (order.paymentStatus === 'PAID') return error(409, 'ALREADY_PAID', 'This order already has a payment.');

    await tx.$executeRaw`
      INSERT INTO payment_events (provider_event_id, order_id, verified, amount, currency, verified_at)
      VALUES (${event.eventId}, ${order.id}, 1, ${event.amount}, ${event.currency}, NOW())`;
    await tx.paymentTransaction.create({
      data: { orderId: order.id, transactionId: event.eventId, amount: event.amount, currency: event.currency, provider: 'webhook', status: 'SUCCEEDED' },
    });
    await tx.order.update({ where: { id: order.id }, data: { paymentStatus: 'PAID' } });
    await tx.orderTrackHistory.create({ data: { orderId: order.id, status: order.status, remark: 'Payment received' } });

    const refundQueued =
      order.status === 'cancelled' &&
      (await queueRefund(tx, {
        orderId: order.id,
        orderNumber: event.orderNumber,
        amountMAD: event.amount,
        customer: order.customer?.name ?? 'Unknown',
        traceId: event.eventId.slice(0, 64),
        reason: 'Payment arrived after the order was cancelled',
      }));
    // Staff still confirm and ship the order; a payment does not skip those steps.
    return { body: { verified: true, duplicate: false, paymentStatus: 'PAID', refundQueued } };
  });
}
