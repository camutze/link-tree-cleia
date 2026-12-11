CREATE TABLE categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'cake',
  shape TEXT,
  color TEXT NOT NULL DEFAULT '#688048',
  description TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '[]',
  price_cents INTEGER,
  image_key TEXT,
  ifood_url TEXT NOT NULL DEFAULT '',
  available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0,
  art TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX products_category_position ON products(category_id, position);

CREATE TABLE login_attempts (
  ip_hash TEXT NOT NULL,
  attempted_at INTEGER NOT NULL
);

CREATE INDEX login_attempts_ip_time ON login_attempts(ip_hash, attempted_at);
