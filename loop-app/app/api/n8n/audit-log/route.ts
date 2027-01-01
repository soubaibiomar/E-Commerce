import { serviceRoute } from '@/lib/auth/service';
import { auditSchema, writeAudit } from '@/lib/ops/records';

export const POST = serviceRoute(auditSchema, writeAudit);
