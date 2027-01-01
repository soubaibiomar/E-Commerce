import { serviceRoute } from '@/lib/auth/service';
import { identitySchema, verifyIdentity } from '@/lib/shop/exceptions';

export const POST = serviceRoute(identitySchema, verifyIdentity);
