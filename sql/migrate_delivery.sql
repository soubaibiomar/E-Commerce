-- Delivery fee, kept apart from product prices. Older orders had none, so 0 is true for them.
-- Safe to run more than once. Run after migrate_storefront.sql.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deliveryFee DOUBLE NOT NULL DEFAULT 0;

-- These two were latin1, so an order with an Arabic city or address could not be saved.
ALTER TABLE orders
  MODIFY shippingCity VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NULL,
  MODIFY shippingAddress VARCHAR(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NULL;
