import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import StaffLogin from '@/components/shop/StaffLogin';
import { getStaff } from '@/lib/auth/staff';

export const metadata: Metadata = { title: 'Staff', robots: { index: false } };
export default async function StaffLoginPage() {
  if (await getStaff()) redirect('/admin/orders');
  return <div className="page"><div className="in"><h1>Staff sign-in</h1><StaffLogin /></div></div>;
}
