-- Remove o que sobrou do login por senha (0007) e das ilustrações/links antigos do catálogo.
-- O código deixou de ler e gravar essas colunas antes desta migration (publique o Worker primeiro).
-- `units.ifood_url` continua: é o botão iFood de cada loja no Linktree.
DROP TABLE IF EXISTS admin_recovery_tokens;
DROP TABLE IF EXISTS admin_credentials;

ALTER TABLE categories DROP COLUMN shape;
ALTER TABLE products DROP COLUMN art;
ALTER TABLE products DROP COLUMN ifood_url;
