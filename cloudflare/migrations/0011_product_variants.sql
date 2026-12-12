-- Tamanhos (variações) de um produto, cada um com preço e disponibilidade próprios.
-- Produto sem variações continua usando products.price_cents. Com variações,
-- products.price_cents guarda o menor preço ("a partir de").
CREATE TABLE product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON UPDATE CASCADE ON DELETE CASCADE,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  available INTEGER NOT NULL DEFAULT 1 CHECK (available IN (0, 1)),
  position INTEGER NOT NULL DEFAULT 0,
  UNIQUE (product_id, name)
);

CREATE INDEX product_variants_product_position ON product_variants(product_id, position);
