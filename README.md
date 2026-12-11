# 🍰 La Bolaria Hauer · Curitiba — Página de Links

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Lucide](https://img.shields.io/badge/Lucide_Icons-3D5237?style=for-the-badge)
![Status](https://img.shields.io/badge/status-em%20produ%C3%A7%C3%A3o-C89D54?style=for-the-badge)

Página estática de links (estilo *Linktree*) da confeitaria **La Bolaria, unidade Hauer (Curitiba/PR)**. Ela reúne num só endereço os canais de atendimento da loja: WhatsApp, localização, cardápios e Instagram.

> *"Bolo mineiro com amor e tradição!"*

---

## 📖 Sobre o projeto

A La Bolaria vende bolos caseiros no estilo mineiro, feitos com receitas tradicionais. Esta página é o **link da bio do Instagram** da unidade Hauer: quem chega pelo perfil encontra na hora o canal de pedido (WhatsApp), o endereço e os cardápios.

### 🎨 Inspiração visual

O layout junta duas referências da marca:

A identidade segue a logo circular verde-sálvia e o feed do Instagram da unidade: atmosfera acolhedora, caseira e luminosa, de confeitaria mineira.

| Token Tailwind | Variável CSS | Cor | Uso |
|---|---|---|---|
| `bolaria-sage` | `--bolaria-sage` | `#96B08A` | Logo, faixa do topo, destaques |
| `bolaria-forest` | `--bolaria-forest` | `#3D5237` | Textos principais, botões e hover |
| `bolaria-sageLight` | `--bolaria-sage-light` | `#E6EDE2` | Fundo de ícones, badges e chips |
| `bolaria-cream` | `--bolaria-cream` | `#FAFBF8` | Fundo das páginas |
| `bolaria-caramel` | `--bolaria-caramel` | `#C89D54` | Detalhes quentes (selos, linhas) |
| `bolaria-olive` | `--bolaria-olive` | `#688048` | Verde do site oficial: botões, gradiente do topo |
| `bolaria-oliveDark` | `--bolaria-olive-dark` | `#3B4B26` | Rodapé e títulos |
| `bolaria-creamWarm` | `--bolaria-cream-warm` | `#F5EAC8` | Faixas creme e selos |
| `bolaria-gold` | `--bolaria-gold` | `#E3B45A` | Botão "Adicionar" e destaques |

Os tons oliva, creme e dourado vêm do [site oficial da La Bolaria](https://labolaria.com.br/), que também tem link no rodapé das duas páginas. Cada categoria do cardápio e cada botão da página inicial tem uma cor de destaque própria.

Fontes: **Playfair Display** (títulos, serifada) e **Plus Jakarta Sans** (textos de apoio).

---

## 🔗 Links configurados

| Canal | Destino | Status |
|---|---|---|
| 💬 **WhatsApp** (pedidos e atendimento) | `(41) 98452-5572`: [wa.me](https://wa.me/5541984525572?text=Ol%C3%A1!%20Vim%20pelo%20Instagram%20da%20La%20Bolaria%20Hauer%20e%20gostaria%20de%20fazer%20um%20pedido.) com a mensagem pré-preenchida *"Olá! Vim pelo Instagram da La Bolaria Hauer e gostaria de fazer um pedido."* | ✅ Ativo (botão em destaque) |
| 📍 **Localização** | [Google Maps](https://maps.app.goo.gl/7yaiewKTDXM7eFkc6) | ✅ Ativo |
| 📖 **Cardápio La Bolaria** | `pages/cardapio.html` (cardápio interativo) | ✅ Ativo |
| 🎁 **La Bolaria Cardápio Natal** | Link a definir | ⏳ "Em breve" |
| 📸 **Instagram** | [@labolaria.hauercuritiba](https://www.instagram.com/labolaria.hauercuritiba?dmpr=MWlqNzN0djU5YjNxMA==) | ✅ Ativo (botão e rodapé) |

## ✨ Funcionalidades

- **Renderização dinâmica:** todos os botões são gerados a partir de um único array (`linksData`) no `script/links.js`. Para atualizar o conteúdo, não é preciso mexer no HTML.
- **Botão de destaque para conversão:** o WhatsApp aparece primeiro, em verde e dourado, para chamar mais atenção que os outros.
- **Estado "Em breve" automático:** um item com `url` vazia aparece desabilitado, com o selo *Em breve*. Assim o cardápio pode ser anunciado antes de o PDF ficar pronto.
- **Compartilhar a página:** o botão no canto superior direito usa a **Web Share API** nativa (menu de compartilhar do celular). Quando ela não está disponível, o link é **copiado para a área de transferência** e aparece um aviso na tela.
- **Design responsivo e mobile-first:** no celular a coluna ocupa até `max-w-md`; no computador tudo cresce (`max-w-2xl`, avatar, títulos e botões maiores). Áreas de toque grandes e foco visível para navegação por teclado.
- **Animações suaves:** entrada em `fadeInUp` com atraso escalonado. A animação é desativada para quem usa `prefers-reduced-motion`.
- **Prévia ao compartilhar:** meta tags Open Graph e `theme-color` verde institucional.
- **Sem build step:** Tailwind CSS e Lucide carregam via CDN. Basta abrir o `index.html`.

---

## 📁 Estrutura de pastas

```
.
├── index.html            # Página inicial (links) com a paleta verde-sálvia
├── pages/
│   ├── admin.html        # Painel administrativo com login
│   └── cardapio.html     # Cardápio interativo (busca, filtros, pedido pelo WhatsApp)
├── css/
│   └── style.css         # Variáveis de cor, scrollbar, animações e estilos compartilhados
├── script/
│   ├── links.js          # Array linksData e botões da página inicial
│   ├── cardapio.js       # Catálogo inicial, filtros, busca e sacola
│   ├── admin.js          # Login e operações do painel administrativo
│   └── config.js         # URL pública da API Cloudflare
├── cloudflare/
│   ├── worker.mjs        # API, autenticação e acesso ao D1/R2
│   └── migrations/       # Esquema do banco D1
├── wrangler.toml         # Configuração de deploy Cloudflare
├── src/
│   └── logo.png          # Logo circular verde-sálvia (fundo transparente)
├── favicon.ico           # Favicons com o bolo da logo sobre o verde-sálvia
├── favicon-32x32.png
├── icon-192.png
├── apple-touch-icon.png
└── README.md
```

## 🍰 Cardápio interativo (`pages/cardapio.html`)

- **Busca** por nome, descrição ou selo, ignorando acentos ("fuba" encontra "Fubá").
- **Sabores do cardápio oficial** da marca, em 8 categorias: Nossos Bolos, Piscininha, Bolo no Pote, Molhadinhos, Tortas, Broas, Fit & Diet e Pudins.
- **Filtros por categoria**, cada uma com sua cor. O filtro fica na URL: `pages/cardapio.html?categoria=pote` abre direto nos bolos no pote.
- **Montar pedido:** o cliente adiciona sabores e quantidades, e a sacola fica salva no navegador. Ao enviar, abre o WhatsApp com a lista pronta e as observações. O preço aparece nos produtos em que foi cadastrado; produtos sem preço continuam como **"Valor sob consulta"**.
- Cards sem foto mostram uma **ilustração** no formato da categoria (bolo, piscininha, pote, torta, broa, pudim) com as cores do sabor, deduzidas pelo nome (ex.: "Cenoura com Brigadeiro" → massa laranja, calda de chocolate). Para usar foto real, preencha o campo `imagem`; para ajustar cores, use o campo `arte`.

O catálogo publicado é gerenciado pelo painel em `pages/admin.html`. Depois de configurar e publicar o backend Cloudflare, entre no painel para cadastrar categorias, produtos, preços, fotos, disponibilidade e links do iFood. No primeiro acesso, o painel cadastra automaticamente os 84 produtos e categorias que já existem no site, prontos para edição.

Até configurar o backend, a página continua exibindo o catálogo estático inicial. Esse conteúdo de demonstração fica nos arrays `categorias` e `bolos` no início de `script/cardapio.js`:

```js
{
  nome: 'Bolo de Cenoura',            // aparece no card e na mensagem do WhatsApp
  categoria: 'bolos',                 // id de uma das `categorias`
  descricao: 'Fofinho, do jeito da vó.', // opcional
  tags: ['Clássico'],                 // opcional
  imagem: '../src/bolos/cenoura.jpg', // opcional
  arte: { massa: '#E8893A', cobertura: '#4A2A1A' }, // opcional: força as cores
  preco: 30,                          // opcional; exibe o preço em reais
  ifoodUrl: 'https://www.ifood.com.br/...', // opcional
  disponivel: true,                   // false = "Indisponível"
},
```

---

## ☁️ Painel e armazenamento Cloudflare

O site e a API usam o Worker Cloudflare `link-tree-cleia`, publicado em `https://cleia.camutze.com`. O deploy conectado ao GitHub acompanha a branch `main`; cada push publica juntos os arquivos do site e o backend. O backend usa D1 para os dados do menu e R2 para as fotos. O painel fica em `pages/admin.html`; os segredos de acesso ficam nas configurações secretas do Worker, nunca no JavaScript do site.

Para preparar ou recriar o backend:

1. Crie os recursos D1 `la-bolaria-cardapio` e R2 `la-bolaria-cardapio`. O `database_id` do D1 fica em `wrangler.toml`; o bucket R2 é associado pelo nome.
2. Aplique a migração do banco:
   ```bash
   npx wrangler d1 migrations apply la-bolaria-cardapio --remote
   ```
3. Em **Workers & Pages → link-tree-cleia → Settings → Variables and Secrets**, cadastre:
   - `ADMIN_USERNAME`
   - `ADMIN_PASSWORD` (mínimo 12 caracteres)
   - `SESSION_SECRET` (segredo aleatório com pelo menos 32 caracteres)

   Não compartilhe esses valores no chat nem os salve no repositório.
4. Faça push na branch `main`; o deploy conectado publica o Worker e os arquivos estáticos. Para publicar manualmente:
   ```bash
   npm run deploy:worker
   ```

O painel aceita fotos JPG, PNG ou WebP de até 5 MB. R2 inclui cotas mensais gratuitas e cobra excedentes conforme o uso; acompanhe o consumo no painel Cloudflare. Se o site usar outro domínio/origem, inclua essa origem em `ALLOWED_ORIGINS`.

---

## 🛠️ Guia rápido de manutenção

Todo o conteúdo dos botões fica no início do **`script/links.js`**, no array `linksData`:

```js
const linksData = [
  {
    title: 'Faça seu pedido no WhatsApp',   // texto principal
    subtitle: '(41) 98452-5572',             // linha menor (opcional)
    url: 'https://wa.me/5541984525572?text=...',
    icon: 'whatsapp',                        // nome do ícone
    highlight: true,                         // botão em destaque (opcional)
  },
  // ...
];
```

| Campo | Obrigatório | Descrição |
|---|---|---|
| `title` | ✅ | Texto principal do botão. |
| `subtitle` | — | Texto menor abaixo do título. |
| `url` | — | Link de destino. Se ficar vazio (`''`), o botão aparece como **"Em breve"**. |
| `icon` | ✅ | Nome de um ícone do [Lucide](https://lucide.dev/icons) (ex.: `map-pin`, `cake`, `gift`, `book-open`) ou uma das marcas `whatsapp` / `instagram`. |
| `highlight` | — | `true` deixa o botão em verde e dourado. Use em **um** botão só. |

### ✏️ Ativar um cardápio
Cole o link do PDF ou do Google Drive no campo `url`:

```js
{
  title: 'La Bolaria Cardápio',
  subtitle: 'Nossos bolos tradicionais',
  url: 'https://drive.google.com/file/d/SEU_ID/view',
  icon: 'book-open',
},
```

> 💡 No Google Drive, configure o compartilhamento como **"Qualquer pessoa com o link pode ver"**.

### ➕ Adicionar um link
Copie um bloco `{ ... },` e cole na posição em que o botão deve aparecer. A ordem do array é a ordem na página. Exemplo de cardápio sazonal:

```js
{
  title: 'Cardápio de Páscoa',
  subtitle: 'Edição limitada',
  url: 'https://drive.google.com/...',
  icon: 'egg',
},
```

### ➖ Remover um link
Apague o bloco `{ ... },` inteiro do item. Para apenas "pausar" um link, deixe `url: ''` e ele vira "Em breve".

### 💬 Alterar a mensagem do WhatsApp
A mensagem vai **codificada para URL** depois de `?text=`. Para gerar a versão codificada de um texto novo, rode no console do navegador (F12):

```js
encodeURIComponent('Olá! Gostaria de encomendar um bolo.')
```

### 🖼️ Trocar o logo
Substitua o `src/logo.png` por uma imagem **quadrada** com o mesmo nome (600×600 px, de preferência com fundo transparente).

---

## 🚀 Como executar localmente

Não há dependências nem build. Escolha uma das opções:

1. **Direto no navegador:** dê dois cliques no `index.html`.
2. **Servidor local** (recomendado, para testar copiar/compartilhar):
   ```bash
   # Python 3
   python3 -m http.server 8080
   # ou Node.js
   npx serve .
   ```
   Depois acesse `http://localhost:8080`.

> A Web Share API só aparece em contexto seguro (HTTPS ou `localhost`) e em navegadores compatíveis, principalmente os de celular. Nos outros casos, o botão copia o link.

## 🌐 Deploy gratuito no GitHub Pages

1. Crie um repositório no GitHub e envie os arquivos:
   ```bash
   git add .
   git commit -m "Página de links La Bolaria Hauer"
   git branch -M main
   git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
   git push -u origin main
   ```
2. No repositório, abra **Settings → Pages**.
3. Em **Build and deployment → Source**, escolha **Deploy from a branch**.
4. Selecione a branch **`main`** e a pasta **`/ (root)`** e clique em **Save**.
5. Em 1 a 2 minutos, a página fica disponível em:
   `https://SEU_USUARIO.github.io/SEU_REPOSITORIO/`
6. Cole esse endereço no campo **Site** do perfil do Instagram. 🎉

A cada `git push` na `main`, o GitHub Pages publica a versão nova automaticamente.

---

<p align="center">Feito com 💚 e 💛 para a <strong>La Bolaria Hauer · Curitiba/PR</strong><br/>Desenvolvido por <a href="https://instagram.com/camutze"><strong>Camutze Solutions</strong></a></p>
