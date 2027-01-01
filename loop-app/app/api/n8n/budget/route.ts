import { serviceRoute } from '@/lib/auth/service';
import { budgetSchema, useBudget } from '@/lib/ops/guards';

export const POST = serviceRoute(budgetSchema, useBudget);
