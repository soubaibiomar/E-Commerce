import { z } from 'zod';
import { serviceRoute } from '@/lib/auth/service';
import { businessMetrics } from '@/lib/ops/records';

export const POST = serviceRoute(z.object({}), businessMetrics);
