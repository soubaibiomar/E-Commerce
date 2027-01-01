import type { Metadata } from 'next';
import OrderLookup from '@/components/shop/OrderLookup';

export const metadata: Metadata = { title: 'Your order' };
export default function OrdersPage() {
  return <div className="page"><div className="in"><h1>Follow your order</h1><OrderLookup /></div></div>;
}
