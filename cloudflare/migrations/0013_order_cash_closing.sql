-- Fechamento de caixa: pedidos decididos ganham `closed_at` e saem do histórico do painel.
-- Nada é apagado; os pedidos continuam no banco e no backup.
ALTER TABLE orders ADD COLUMN closed_at INTEGER;
CREATE INDEX orders_closed_status_created ON orders(closed_at, status, created_at);
