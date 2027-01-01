import type { Metadata } from 'next';
import CheckoutForm from '@/components/shop/CheckoutForm';

export const metadata: Metadata = { title: 'Order', robots: { index: false } };
export default function CheckoutPage() {
  return <div className="page"><div className="in"><CheckoutForm /></div></div>;
}
