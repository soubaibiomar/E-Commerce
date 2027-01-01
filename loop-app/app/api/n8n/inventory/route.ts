import { serviceRoute } from '@/lib/auth/service';
import { handleInventory, inventorySchema } from '@/lib/shop/reservations';

export const POST = serviceRoute(inventorySchema, handleInventory);
