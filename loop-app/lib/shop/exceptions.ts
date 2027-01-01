import 'server-only';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Reply } from '@/lib/auth/service';
import { moveOrder } from './fulfilment';
import { findOrder, lookupSchema } from './orders';

const MAX_WRONG = 5;
export const identitySchema = lookupSchema;
export const exceptionSchema = lookupSchema.extend({
  action: z.enum(['cancel_order', 'request_refund']),
  reason: z.string().trim().max(500).optional(),
  traceId: z.string().trim().min(1).max(64),
});

const refused: Reply = {
  status: 403,
  body: { verified: false, error: { code: 'NOT_VERIFIED', message: 'No order matches that number and phone.' } },
};

/**
 * Order number plus phone, as on the order page. There is no one-time code, because nothing
 * here can send one. Wrong attempts are counted per order number, whether or not it exists.
 */
async function verifyOwner(input: z.output<typeof identitySchema>) {
  const key = `verify:${input.orderNumber}`;
  const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(*) AS n FROM rate_limit_events WHERE sender_id = ${key} AND request_timestamp > NOW() - INTERVAL 15 MINUTE`;
  if (Number(row.n) >= MAX_WRONG) {
    return { order: null, reply: { status: 429, body: { verified: false, error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many wrong attempts. Try again in 15 minutes.' } } } };
  }
  const order = await findOrder(input);
  if (!order) await prisma.$executeRaw`INSERT INTO rate_limit_events (sender_id, channel, request_timestamp) VALUES (${key}, 'IDENTITY', NOW())`;
  return { order, reply: refused };
}

export async function verifyIdentity(input: z.output<typeof identitySchema>): Promise<Reply> {
  const { order, reply } = await verifyOwner(input);
  return order ? { body: { verified: true, order } } : reply;
}

export async function handleException(input: z.output<typeof exceptionSchema>): Promise<Reply> {
  const { order, reply } = await verifyOwner(input);
  if (!order) return reply;
  return input.action === 'cancel_order' ? cancelOrder(input.orderNumber) : requestRefund(input);
}

async function cancelOrder(orderNumber: string): Promise<Reply> {
  const order = await prisma.order.findUniqueOrThrow({ where: { orderNumber }, select: { id: true, status: true, paymentStatus: true } });
  if (order.status === 'cancelled') return { body: { cancelled: true, orderNumber, message: 'This order was already cancelled.' } };
  if (order.paymentStatus === 'PAID') {
    return { status: 409, body: { cancelled: false, error: { code: 'ALREADY_PAID', message: 'This order is paid. Ask for a refund instead.' } } };
  }
  const result = await moveOrder(order.id, 'cancelled', 'customer', { onlyUnpaid: true });
  if (result === 'ok') return { body: { cancelled: true, orderNumber, message: 'The order is cancelled and its stock was released.' } };
  return { status: 409, body: { cancelled: false, error: { code: 'CANNOT_CANCEL', message: 'This order can no longer be cancelled.' } } };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Writes a request for a manager. It never moves money and never changes the order. */
export async function queueRefund(tx: Tx, r: { orderId: number; orderNumber: string; amountMAD: number; customer: string; traceId: string; reason: string }) {
  const [open] = await tx.$queryRaw<{ id: number }[]>`
    SELECT id FROM ops_approval_queue
    WHERE target_id = ${r.orderId} AND action_type = 'REFUND' AND status IN ('PENDING_APPROVAL', 'APPROVED') LIMIT 1`;
  if (open) return false;
  await tx.$executeRaw`
    INSERT INTO ops_approval_queue (trace_id, customer, channel, amount_mad, reason, flags, status, action_type, target_id)
    VALUES (${r.traceId}, ${r.customer}, 'N8N', ${r.amountMAD}, ${r.reason}, ${JSON.stringify({ orderNumber: r.orderNumber })}, 'PENDING_APPROVAL', 'REFUND', ${r.orderId})`;
  return true;
}

async function requestRefund(input: z.output<typeof exceptionSchema>): Promise<Reply> {
  return prisma.$transaction(async (tx): Promise<Reply> => {
    // Locked, so the same request sent twice at once is queued once.
    await tx.$queryRaw`SELECT id FROM orders WHERE orderNumber = ${input.orderNumber} FOR UPDATE`;
    const order = await tx.order.findUniqueOrThrow({
      where: { orderNumber: input.orderNumber },
      select: { id: true, status: true, paymentStatus: true, totalAmount: true, currency: true, customer: { select: { name: true } } },
    });
    // Cash is collected on delivery, so a shipped order may have been paid too.
    const mayBePaid = order.paymentStatus === 'PAID' || order.status === 'shipped';
    if (!mayBePaid || order.currency !== 'MAD') {
      return { status: 409, body: { refundRequested: false, error: { code: 'NOT_REFUNDABLE', message: 'No payment was taken for this order, so there is nothing to refund.' } } };
    }
    const added = await queueRefund(tx, {
      orderId: order.id,
      orderNumber: input.orderNumber,
      amountMAD: order.totalAmount ?? 0,
      customer: order.customer?.name ?? 'Unknown',
      traceId: input.traceId,
      reason: input.reason || 'Asked by the customer in chat',
    });
    return {
      body: {
        refundRequested: true,
        status: 'PENDING_APPROVAL',
        alreadyRequested: !added,
        message: 'A manager must approve this request. No money has been returned yet.',
      },
    };
  });
}

/** What a manager sees. Nothing in the app approves these yet; the queue is the record. */
export const listRefundRequests = () => prisma.$queryRaw<object[]>`
  SELECT id, customer, amount_mad AS amountMAD, reason, target_id AS orderId, created_at AS createdAt
  FROM ops_approval_queue WHERE status = 'PENDING_APPROVAL' AND action_type = 'REFUND' ORDER BY id`;
