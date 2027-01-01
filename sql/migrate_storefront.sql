-- Next.js storefront: delivery address, safe retries, corrected Galaxy S25 Ultra facts.
-- Safe to run more than once. Run after the other migrations and the 48-product seed.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS shippingAddress VARCHAR(500) NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotencyKey VARCHAR(64) NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_idempotency ON orders (idempotencyKey);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders (customer_id);

-- Source: https://www.samsung.com/nz/smartphones/galaxy-s25-ultra/specs/
UPDATE products SET
  productDescription = REPLACE(productDescription, 'Snapdragon 8 Gen 4', 'Snapdragon 8 Elite'),
  specifications = JSON_SET(specifications,
    '$.Display', '6.9-inch Dynamic AMOLED 2X (3120x1440 QHD+, 1-120Hz)',
    '$.Chipset', 'Qualcomm Snapdragon 8 Elite (up to 4.47 GHz)',
    '$.Dimensions_Weight', '162.8 x 77.6 x 8.2 mm, 218 g (Titanium frame, IP68)')
WHERE id = 12 AND productName LIKE 'Samsung Galaxy S25 Ultra%' AND JSON_VALID(specifications);
