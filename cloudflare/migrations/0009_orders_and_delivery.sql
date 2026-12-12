ALTER TABLE units ADD COLUMN delivery_origin_address TEXT NOT NULL DEFAULT '';

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  unit_id TEXT NOT NULL REFERENCES units(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  fulfillment TEXT NOT NULL CHECK (fulfillment IN ('pickup', 'delivery')),
  delivery_address TEXT NOT NULL DEFAULT '',
  subtotal_cents INTEGER NOT NULL CHECK (subtotal_cents >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  created_at INTEGER NOT NULL,
  CHECK (
    (fulfillment = 'pickup' AND delivery_address = '')
    OR (fulfillment = 'delivery' AND length(trim(delivery_address)) > 0)
  )
);

CREATE INDEX orders_unit_status_created ON orders(unit_id, status, created_at);

CREATE TABLE order_rate_limits (
  ip_hash TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);

CREATE INDEX order_rate_limits_ip_time ON order_rate_limits(ip_hash, attempted_at);
