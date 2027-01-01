import { denyUnlessStaff } from '@/lib/auth/staff';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

// Helper to safely serialize BigInts to JSON
function serializeOrder(order: any) {
  return JSON.parse(
    JSON.stringify(order, (key, value) =>
      typeof value === 'bigint' ? value.toString() : value
    )
  );
}

// GET: List recent orders
export async function GET(req: NextRequest) {
  const denied = await denyUnlessStaff();
  if (denied) return denied;

  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    const orders = await prisma.order.findMany({
      where: userId ? { userId: Number(userId) } : undefined,
      include: {
        items: { include: { product: true } },
        user: { select: { id: true, name: true, email: true, role: true } },
        payments: true,
      },
      orderBy: { id: 'desc' },
      take: 50,
    });

    return NextResponse.json(serializeOrder({ total: orders.length, orders }));
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Orders are created by POST /api/checkout, which prices them on the server.
