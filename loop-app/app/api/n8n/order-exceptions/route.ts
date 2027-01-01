import { serviceRoute } from '@/lib/auth/service';
import { exceptionSchema, handleException } from '@/lib/shop/exceptions';

export const POST = serviceRoute(exceptionSchema, handleException);
