import { serviceRoute } from '@/lib/auth/service';
import { claimEvent, eventSchema } from '@/lib/ops/guards';

export const POST = serviceRoute(eventSchema, claimEvent);
