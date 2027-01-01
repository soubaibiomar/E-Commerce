import { NextResponse } from 'next/server';
import { listProducts } from '@/lib/shop/catalog';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ products: await listProducts() });
}
