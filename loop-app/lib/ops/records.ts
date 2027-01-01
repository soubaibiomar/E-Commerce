import 'server-only';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Reply } from '@/lib/auth/service';

const text = (max: number) => z.string().trim().min(1).max(max);
/** Logs are read by more people than orders are, so phone numbers do not go in. */
const hidePhones = (value: string) => value.replace(/(?:\+|00)?\d[\d\s().-]{7,}\d/g, '[number hidden]');

export const auditSchema = z.object({
  traceId: text(64),
  channel: text(32),
  senderId: text(128),
  decision: text(64),
  reply: z.string().max(20_000),
});

export async function writeAudit(a: z.output<typeof auditSchema>): Promise<Reply> {
  await prisma.$executeRaw`
    INSERT INTO audit_logs (trace_id, actor, channel, sender_id, decision, confidence, reply, created_at)
    VALUES (${a.traceId}, 'CUSTOMER', ${a.channel}, ${a.senderId}, ${a.decision}, NULL, ${hidePhones(a.reply)}, NOW())`;
  return { body: { logged: true, traceId: a.traceId } };
}

export const errorSchema = z.object({
  traceId: text(64),
  nodeName: text(128),
  severity: z.enum(['INFO', 'WARNING', 'ERROR', 'CRITICAL']),
  errorMessage: text(5000),
});

export async function writeError(e: z.output<typeof errorSchema>): Promise<Reply> {
  await prisma.$executeRaw`
    INSERT INTO platform_error_logs (trace_id, node_name, severity, error_message)
    VALUES (${e.traceId}, ${e.nodeName}, ${e.severity}, ${hidePhones(e.errorMessage)})`;
  return { body: { logged: true, traceId: e.traceId } };
}

/** Figures for the daily report. Money is kept per currency and never converted. */
export async function businessMetrics(): Promise<Reply> {
  const [products, byStatus, sales, stock, approvals] = await Promise.all([
    prisma.product.count({ where: { productPrice: { gt: 0 } } }),
    prisma.order.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.order.groupBy({ by: ['currency'], where: { status: { in: ['pending', 'confirmed', 'shipped', 'partially_shipped'] } }, _sum: { totalAmount: true } }),
    prisma.inventory.aggregate({ _sum: { availableQty: true, reservedQty: true, soldQty: true } }),
    prisma.$queryRaw<{ n: bigint }[]>`SELECT COUNT(*) AS n FROM ops_approval_queue WHERE status = 'PENDING_APPROVAL'`,
  ]);
  const orders = Object.fromEntries(byStatus.map((r) => [r.status ?? 'unknown', r._count._all]));
  const totals = sales.map((r) => ({ currency: r.currency ?? 'unknown', total: r._sum.totalAmount ?? 0 }));
  const units = { available: stock._sum.availableQty ?? 0, reserved: stock._sum.reservedQty ?? 0, sold: stock._sum.soldQty ?? 0 };
  const pendingApprovals = Number(approvals[0].n);
  const summary = [
    `Products: ${products}`,
    `Orders: ${Object.entries(orders).map(([status, n]) => `${n} ${status}`).join(', ') || 'none'}`,
    `Value of open and shipped orders: ${totals.map((t) => `${t.total.toLocaleString('en-US')} ${t.currency}`).join(', ') || '0 MAD'}`,
    `Stock: ${units.available} available, ${units.reserved} reserved, ${units.sold} sold`,
    `Waiting for a manager: ${pendingApprovals}`,
  ].join('\n');
  return { body: { products, orders, sales: totals, stock: units, pendingApprovals, summary } };
}
