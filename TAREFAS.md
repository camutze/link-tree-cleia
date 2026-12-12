# Tarefas · La Bolaria

O que falta fazer, atualizado em 12/12/2026. As regras de trabalho e publicação estão no [AGENTS.md](./AGENTS.md).

Ao terminar um item:
1. Confira em produção (`https://cleia.camutze.com`).
2. Marque `[x]`.
3. Mova o item para o histórico, numa linha.

Tamanho: **P** = horas, **M** = um dia, **G** = vários dias.

## 1. Pendências rápidas (P, com a loja)

- [ ] Primeiro "Fechar caixa" com a limpeza:
  - o CSV vai incluir também os 8 pedidos fechados antes da mudança;
  - conferir se o CSV abre certo no Excel;
  - conferir se o banco ficou só com os pendentes.
- [ ] Cadastrar foto nos produtos (115 de 116 estão sem foto) e revisar os ícones e as cores das categorias, que são o visual de quem não tem foto.

## 2. Pedidos agendados e Google Agenda (G)

O plano completo, dividido em 10 partes, está em [PLANO-AGENDAMENTOS.md](./PLANO-AGENDAMENTOS.md) (seção 13). Para um agente com pouco contexto, a mesma coisa está quebrada em 23 cartões pequenos (T01 a T23) em [TAREFAS-AGENDAMENTOS.md](./TAREFAS-AGENDAMENTOS.md). Antes da parte 3, confirmar com o usuário as decisões da seção 2 do plano, ou seguir com os padrões.

1. [x] Regras puras (`cloudflare/schedule.mjs` + testes).
2. [ ] Migration 0014 (backup do D1 antes).
3. [ ] Worker: catálogo e lojas (menu, produto sob encomenda, agenda da loja).
4. [ ] Worker: pedidos públicos (agenda com vagas, pedido agendado com vaga garantida).
5. [ ] Worker: painel e fechamento (lista Agendados, fechamento que preserva encomendas futuras, PDF).
6. [ ] Backup v3.
7. [ ] Cardápio: "Para quando?".
8. [ ] Painel: agenda da loja e produto sob encomenda.
9. [ ] Painel: pedidos agendados e botão do Google Agenda.
10. [ ] Conferência final em produção e documentação.

## 3. Motoboys e rotas (futuro, G)

Ideia da loja: uma aba **Motoboys** para cadastrar nome e WhatsApp de cada motoboy. Ao aprovar um pedido de entrega, o painel pergunta para qual motoboy vai; depois, organizar as rotas do dia.

**Perguntas antes de codar**
- Motoboy é de uma loja ou atende todas?
- Dá para trocar o motoboy depois de aprovar? E aprovar sem motoboy e definir depois?
- Há taxa por entrega que deve aparecer no fechamento ou no CSV?
- O motoboy recebe pelo WhatsApp (botão no painel) ou só pelo PDF impresso?

**Esboço**
1. [ ] Migration:
   - tabela `couriers` (`id`, `name`, `whatsapp`, `active`, `unit_id` opcional, `position`);
   - coluna `orders.courier_id`, `REFERENCES couriers ON DELETE SET NULL`;
   - o backup inclui as duas.
2. [ ] Aba **Motoboys** no painel: cadastrar, editar, ativar ou desativar e apagar.
3. [ ] Na aprovação de entrega, um seletor "Motoboy" (só os ativos, mais a opção "Definir depois"), também no link de aprovação. O Worker confere se o motoboy existe e está ativo.
4. [ ] No pedido aprovado:
   - o nome do motoboy aparece no cartão e no PDF;
   - um botão "Enviar para o motoboy" abre `api.whatsapp.com/send` com cliente, telefone, endereço, rota e valor a cobrar.
5. [ ] Rotas:
   - "Entregas do dia por motoboy", com um link **gratuito** do Maps com várias paradas (`/maps/dir/?api=1&origin=…&destination=…&waypoints=a|b|c`, até cerca de 9 paradas);
   - a ordem é definida arrastando a lista;
   - otimizar a ordem automaticamente exigiria a API paga do Google, que está fora das regras.

## Histórico (concluído e publicado)

Detalhes no `git log`.

- **12/12/2026**
  - **Pedidos:**
    - número DDMMHHMMSS;
    - PDF automático ao aprovar;
    - PDF restilizado, com QR code da rota;
    - frete grátis;
    - link de aprovação sem novo login.
  - **Fechar caixa:**
    - CSV com cabeçalho e nome da pessoa do caixa;
    - apaga os pedidos do banco depois do CSV.
  - **Painel:**
    - três abas;
    - avisos flutuantes;
    - busca de produtos;
    - apagar loja com os pedidos (segunda confirmação);
    - "Ver cardápio público" por loja.
  - **Cardápio e Linktree:**
    - cardápio verde;
    - ícones oficiais do Maps, do iFood e da 99;
    - WhatsApp flutuante;
    - mensagens com emojis via `api.whatsapp.com`;
    - "La Bolaria <loja> agradece".
  - **Manutenção:**
    - painel dividido em `script/admin/`;
    - migrations 0012 (limpeza do legado) e 0013 (fechamento);
    - backup v2;
    - cache da Cloudflare (estáticos fora do Worker, `/api/menu` 60 s na borda).
  - **Validados pela loja:**
    - pedido com dois tamanhos;
    - link de aprovação;
    - PDF e QR na térmica;
    - emojis;
    - painel logado.
  - **Descartados:**
    - extras do cardápio impresso;
    - fotos órfãs no R2;
    - logo dinâmica;
    - domínio próprio.
- **Antes:**
  - tamanhos de produto (0011);
  - decisões administrativas e frete combinado (0010);
  - fluxo de pedidos sem API paga (0009);
  - login Google;
  - seletor de lojas;
  - backup ZIP;
  - disponibilidade rápida.
