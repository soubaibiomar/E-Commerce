import OrderActions from '@/components/OrderActions';
import { prisma } from '@/lib/prisma';
import { NEXT } from '@/lib/shop/fulfilment';
import { getStaff } from '@/lib/auth/staff';

export default async function StaffOrdersPage() {
  const staff = await getStaff();
  if (!staff) return null;
  const orders = await prisma.order.findMany({
    orderBy: { id: 'desc' },
    take: 50,
    select: { id: true, orderNumber: true, orderDate: true, status: true, totalAmount: true, currency: true, shippingCity: true, shippingAddress: true, customer: { select: { name: true, phone: true } }, items: { select: { quantity: true, product: { select: { productName: true } } } } },
  });
  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <h1 className="text-3xl font-bold">Orders</h1>
      <p className="mt-2 text-slate-400">The latest {orders.length}. Shipping moves stock from reserved to sold; cancelling puts it back.</p>
      <div className="mt-8 divide-y divide-slate-700">
        {orders.map((o) => (
          <article key={o.id} className="grid gap-4 py-5 md:grid-cols-[1.1fr_1.6fr_1fr_auto]">
            <div><b>{o.orderNumber}</b><br /><span className="text-slate-400">{o.orderDate?.toLocaleString('en-GB', { timeZone: 'Africa/Casablanca', dateStyle: 'medium', timeStyle: 'short' })}</span></div>
            <div>{o.items.length ? o.items.map((i, n) => <div key={n}>{i.quantity} × {i.product.productName}</div>) : <span className="text-slate-400">Old order without lines</span>}</div>
            <div>{o.customer?.name}<br /><span className="text-slate-400">{o.customer?.phone} {o.shippingAddress} {o.shippingCity}</span></div>
            <div className="md:text-right"><b>{(o.totalAmount ?? 0).toLocaleString('en-US')} {o.currency}</b><br />{o.status}<OrderActions id={o.id} next={[...(NEXT[o.status as keyof typeof NEXT] ?? [])].filter((s) => s !== 'cancelled' || staff.role !== 'support')} /></div>
          </article>
        ))}
      </div>
    </div>
  );
}
