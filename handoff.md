# Handoff · 12/12/2026

## O que aconteceu

- A produção estava à frente do git: o PDF térmico de pedidos (`/api/admin/orders/:id/receipt-link` e `/api/order-receipts/:id.pdf`, `admin.js?v=13`) foi publicado às 00:41 sem commit. O código foi recuperado do bundle publicado na Cloudflare, comparado com o bundle local e reescrito em [cloudflare/order-receipt.mjs](./cloudflare/order-receipt.mjs) + rotas em [cloudflare/worker.mjs](./cloudflare/worker.mjs). O D1 remoto não tinha mudanças além das migrations 0001–0010.
- Cardápio limpo: sem catálogo fixo, sem ilustrações SVG, sem `/api/admin/seed`; produto sem foto usa o ícone da categoria.
- Bugs corrigidos: falha de rede apagava a sacola salva; `?categoria=` ignorado; botão “Falar no WhatsApp” sem estilo (`class` duplicado).
- `npm run deploy:worker` agora recusa publicar com alterações sem commit.

## Validação

- `npm test`: 52 testes passaram; `git diff --check` limpo.
- Cardápio conferido em `wrangler dev --local` (desktop) com produtos sem foto.

## Próxima ação

Commit e push destas mudanças, depois deploy **com autorização** e conferência em produção. Plano completo em [AGENTS.md](./AGENTS.md#plano-reestruturado-em-2026-12-12).
