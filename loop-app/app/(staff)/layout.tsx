import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import SignOutButton from '@/components/SignOutButton';
import { getStaff } from '@/lib/auth/staff';
import './staff.css';

export const metadata: Metadata = { title: 'ZeyTech staff', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  if (!staff) redirect('/staff/login');
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen">
        <nav className="flex flex-wrap items-center gap-6 border-b border-slate-800 px-6 py-4 text-sm">
          <Link href="/admin/orders">Orders</Link>
          <Link href="/admin/escalations">Escalations (sample)</Link>
          <Link href="/admin/ai-observability">Telemetry (sample)</Link>
          <Link href="/admin/ai-generator">Spec generator</Link>
          <span className="ml-auto text-slate-400">{staff.name} ({staff.role})</span>
          <SignOutButton />
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
