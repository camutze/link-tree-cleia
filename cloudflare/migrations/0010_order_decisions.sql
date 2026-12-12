ALTER TABLE orders ADD COLUMN delivery_fee_cents INTEGER
  CHECK (delivery_fee_cents IS NULL OR delivery_fee_cents >= 0);

ALTER TABLE orders ADD COLUMN status_updated_at INTEGER NOT NULL DEFAULT 0;

UPDATE orders SET status_updated_at = created_at;

CREATE INDEX orders_status_created ON orders(status, created_at, id);
