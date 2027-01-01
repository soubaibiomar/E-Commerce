import { serviceRoute } from '@/lib/auth/service';
import { checkRateLimit, rateLimitSchema } from '@/lib/ops/guards';

export const POST = serviceRoute(rateLimitSchema, checkRateLimit);
