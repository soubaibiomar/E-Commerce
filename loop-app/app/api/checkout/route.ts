import { NextResponse } from 'next/server';
import { fail, rateLimited, readJson } from '@/lib/http';
import { CheckoutError, checkoutSchema, DeliveryFeeError, placeOrder } from '@/lib/shop/orders';

export async function POST(req: Request) {
  if (rateLimited(req, 'checkout', 10)) return fail(429, 'RATE_LIMITED', 'Too many attempts. Wait a minute and try again.');
  const parsed = checkoutSchema.safeParse(await readJson(req));
  if (!parsed.success) {
    const fields = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0] ?? 'form'), i.message]));
    return fail(422, 'INVALID', 'Check the highlighted fields.', { fields });
  }
  try {
    return NextResponse.json(await placeOrder(parsed.data), { status: 201 });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return fail(409, error.code, 'One product is no longer available in that quantity.', { productId: error.productId });
    }
    if (error instanceof DeliveryFeeError) {
      return fail(409, 'DELIVERY_CHANGED', `Delivery to this city costs ${error.fee} MAD. Check the new total and order again.`, { deliveryFee: error.fee });
    }
    console.error('checkout failed', error);
    return fail(500, 'SERVER_ERROR', 'The order was not placed. Try again.');
  }
}
