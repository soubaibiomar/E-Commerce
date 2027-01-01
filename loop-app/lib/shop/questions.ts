import 'server-only';
import { z } from 'zod';
import type { Reply } from '@/lib/auth/service';
import { answer } from './assistant';
import { getProduct, listProducts } from './catalog';

export const questionSchema = z.object({
  /** What the model wants to look up. */
  query: z.string().trim().max(300).optional(),
  /** What the customer wrote. Used for the language, and when the query finds nothing. */
  message: z.string().trim().min(1).max(1000),
});

/** Prices and stock for the assistant, from the same rules the shop page uses. */
export async function catalogueQuestion({ query, message }: z.output<typeof questionSchema>): Promise<Reply> {
  const products = await listProducts();
  const original = answer(message, products);
  const searched = query ? answer(query, products) : original;
  const found = searched.kind === 'products' ? searched : original;
  // The sentence must be in the customer's language, so it is built from the customer's words when they match.
  const text = original.kind === 'products' || found.kind !== 'products' ? original.text : null;
  const details = found.products.length <= 2 ? await Promise.all(found.products.map((p) => getProduct(p.id))) : [];
  return {
    body: {
      language: original.lang,
      kind: found.kind,
      answer: text,
      products: found.products.map((p) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        priceMAD: p.price,
        inStock: p.stock > 0,
        unitsAvailable: p.stock,
        specs: Object.fromEntries(details.find((d) => d?.id === p.id)?.specs ?? []),
      })),
    },
  };
}
