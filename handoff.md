# Handoff · 12/12/2026

## Estado

- Produção atualizada até a migration 0011 (tamanhos de produto) e com o catálogo oficial: 11 categorias, 116 produtos, 165 tamanhos.
- Pendente de publicação (Etapa A do [AGENTS.md](./AGENTS.md#plano-reestruturado-em-2026-12-12)): checkout com dois botões Retirar/Entrega e painel de pedidos ordenado por horário e separado por dia. Não exige migration.

## Lições

- O PDF de pedidos foi publicado sem commit e precisou ser recuperado do bundle da Cloudflare; por isso `npm run deploy:worker` recusa árvore suja.
- O Linktree abre o cardápio com `?unidade=<id da loja>` (não o slug); ao testar localmente use o id.

## Próxima ação

Publicar a Etapa A com autorização e seguir a Etapa B (validação com a loja).
