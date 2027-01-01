import { serviceRoute } from '@/lib/auth/service';
import { errorSchema, writeError } from '@/lib/ops/records';

export const POST = serviceRoute(errorSchema, writeError);
