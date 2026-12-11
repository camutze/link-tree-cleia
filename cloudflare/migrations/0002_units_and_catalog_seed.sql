CREATE TABLE units (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0
);

INSERT INTO units (id, name, whatsapp, position) VALUES
  ('hauer', 'Hauer', '5541984525572', 0),
  ('agua-verde', 'Água Verde', '', 1);

CREATE TABLE admin_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

DELETE FROM products
WHERE upper(name) = 'BOLO DA CLEIDE'
  AND category_id IN (SELECT id FROM categories WHERE lower(name) = 'pamonha');

DELETE FROM categories
WHERE lower(name) = 'pamonha'
  AND NOT EXISTS (SELECT 1 FROM products WHERE category_id = categories.id);
