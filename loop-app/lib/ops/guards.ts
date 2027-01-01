import 'server-only';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Reply } from '@/lib/auth/service';

const MESSAGES_PER_MINUTE = 20;
const setting = (name: string, fallback: number) => {
  const value = Number(process.env[name] || fallback);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export const rateLimitSchema = z.object({ senderId: z.string().trim().min(1).max(128), channel: z.string().trim().min(1).max(32) });

/** Kept in the database, so it survives a restart. The limit is ours, never the caller's. */
export async function checkRateLimit({ senderId, channel }: z.output<typeof rateLimitSchema>): Promise<Reply> {
  await prisma.$executeRaw`DELETE FROM rate_limit_events WHERE request_timestamp < NOW() - INTERVAL 1 HOUR`;
  await prisma.$executeRaw`INSERT INTO rate_limit_events (sender_id, channel, request_timestamp) VALUES (${senderId}, ${channel}, NOW())`;
  const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT COUNT(*) AS n FROM rate_limit_events
    WHERE sender_id = ${senderId} AND request_timestamp > NOW() - INTERVAL 60 SECOND`;
  return { body: { allowed: Number(row.n) <= MESSAGES_PER_MINUTE, limit: MESSAGES_PER_MINUTE, windowSeconds: 60 } };
}

export const budgetSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('claim') }),
  z.object({ action: z.literal('record'), tokens: z.number().int().min(0).max(1_000_000) }),
]);

/**
 * claim: counts one assistant request and says whether it may run.
 * record: adds the tokens it used. The price per token is a server setting.
 */
export async function useBudget(input: z.output<typeof budgetSchema>): Promise<Reply> {
  const maxUSD = setting('LLM_DAILY_BUDGET_USD', 25);
  const maxRequests = setting('LLM_DAILY_REQUEST_LIMIT', 500);
  await prisma.$executeRaw`INSERT INTO llm_usage_budget (date_key, total_calls) VALUES (CURDATE(), 0) ON DUPLICATE KEY UPDATE date_key = date_key`;

  let underBudget = true;
  if (input.action === 'claim') {
    // The limits are part of the update, so simultaneous requests cannot pass them together.
    const claimed = await prisma.$executeRaw`
      UPDATE llm_usage_budget SET total_calls = total_calls + 1
      WHERE date_key = CURDATE() AND total_calls < ${maxRequests} AND total_cost_usd < ${maxUSD}`;
    underBudget = claimed === 1;
  } else {
    const cost = (input.tokens / 1000) * setting('LLM_COST_PER_1K_TOKENS_USD', 0);
    await prisma.$executeRaw`
      UPDATE llm_usage_budget SET total_tokens = total_tokens + ${input.tokens}, total_cost_usd = total_cost_usd + ${cost}
      WHERE date_key = CURDATE()`;
  }
  const [row] = await prisma.$queryRaw<{ calls: number; tokens: number; usd: number }[]>`
    SELECT total_calls AS calls, total_tokens AS tokens, total_cost_usd AS usd FROM llm_usage_budget WHERE date_key = CURDATE()`;
  return { body: { underBudget, requestsToday: Number(row.calls), maxRequests, tokensToday: Number(row.tokens), spendUSD: Number(row.usd), maxUSD } };
}

export const eventSchema = z.object({ eventId: z.string().trim().min(1).max(128), eventType: z.string().trim().min(1).max(64) });

/** The primary key decides, so the same event sent twice at once is new only once. */
export async function claimEvent({ eventId, eventType }: z.output<typeof eventSchema>): Promise<Reply> {
  const inserted = await prisma.$executeRaw`
    INSERT IGNORE INTO idempotency_keys (event_id, event_type, processed_at) VALUES (${eventId}, ${eventType}, NOW())`;
  return { body: { alreadyProcessed: inserted !== 1, eventId, eventType } };
}
