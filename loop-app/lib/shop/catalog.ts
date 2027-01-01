import 'server-only';
import { prisma } from '@/lib/prisma';

export interface ShopProduct {
  id: number;
  category: number;
  name: string;
  brand: string;
  price: number;
  oldPrice: number | null;
  stock: number;
}

// An explicit list: cost price and internal fields must never reach a browser.
const publicFields = {
  id: true,
  category: true,
  productName: true,
  productCompany: true,
  productPrice: true,
  productPriceBeforeDiscount: true,
  productAvailability: true,
  inventory: { select: { availableQty: true } },
} as const;

type Row = {
  id: number;
  category: number;
  productName: string | null;
  productCompany: string | null;
  productPrice: number | null;
  productPriceBeforeDiscount: number | null;
  productAvailability: string | null;
  inventory: { availableQty: number } | null;
};

const toProduct = (r: Row): ShopProduct => ({
  id: r.id,
  category: r.category,
  name: r.productName ?? 'Unnamed product',
  brand: r.productCompany ?? '',
  price: r.productPrice ?? 0,
  oldPrice: (r.productPriceBeforeDiscount ?? 0) > (r.productPrice ?? 0) ? r.productPriceBeforeDiscount : null,
  stock: r.productAvailability === 'In Stock' ? Math.max(0, r.inventory?.availableQty ?? 0) : 0,
});

export async function listProducts(): Promise<ShopProduct[]> {
  const rows = await prisma.product.findMany({
    where: { productPrice: { gt: 0 } },
    select: publicFields,
    orderBy: { id: 'asc' },
  });
  return rows.map(toProduct);
}

export async function getProduct(id: number) {
  const row = await prisma.product.findFirst({
    where: { id, productPrice: { gt: 0 } },
    select: { ...publicFields, productDescription: true, specifications: true },
  });
  if (!row) return null;
  let specs: [string, string][] = [];
  try {
    const parsed: unknown = JSON.parse(row.specifications ?? '{}');
    if (parsed && typeof parsed === 'object') {
      specs = Object.entries(parsed).map(([k, v]) => [k.replace(/_/g, ' '), String(v)]);
    }
  } catch {
    // Older rows hold free text here; the page then shows the description only.
  }
  return { ...toProduct(row), description: row.productDescription ?? '', specs };
}
