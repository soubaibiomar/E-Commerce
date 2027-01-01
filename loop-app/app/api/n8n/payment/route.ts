import { denyUnlessService, respond } from '@/lib/auth/service';
import { settlePayment } from '@/lib/shop/payments';

// Not serviceRoute: the signature is checked on the raw bytes, before any parsing.
export async function POST(req: Request) {
  const denied = denyUnlessService(req);
  if (denied) return denied;
  const raw = Buffer.from(await req.arrayBuffer());
  return respond(() => settlePayment(raw, req.headers.get('x-zeytech-signature') ?? ''));
}
