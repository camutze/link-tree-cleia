# 🍰 La Bolaria Hauer · Curitiba — Página de Links

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)
![Lucide](https://img.shields.io/badge/Lucide_Icons-14452F?style=for-the-badge)
![Status](https://img.shields.io/badge/status-em%20produ%C3%A7%C3%A3o-D4AF37?style=for-the-badge)

Página estática de links (estilo *Linktree*) da confeitaria **La Bolaria, unidade Hauer (Curitiba/PR)**. Ela reúne num só endereço os canais de atendimento da loja: WhatsApp, localização, cardápios e Instagram.

> *"Bolo mineiro com amor e tradição!"*

---

## 📖 Sobre o projeto

A La Bolaria vende bolos caseiros no estilo mineiro, feitos com receitas tradicionais. Esta página é o **link da bio do Instagram** da unidade Hauer: quem chega pelo perfil encontra na hora o canal de pedido (WhatsApp), o endereço e os cardápios.

### 🎨 Inspiração visual

O layout junta duas referências da marca:

| Referência | O que veio dela |
|---|---|
| **Estrutura e UX:** página `bio.site` da unidade La Bolaria Barra | Arquitetura de informação *mobile-first*: avatar circular centralizado, título e slogan, botões em formato de pílula (`rounded-full`) empilhados com ícone à esquerda, e a ordem dos links essenciais (WhatsApp → Localização → Cardápio → Cardápio de Natal). |
| **Identidade visual:** arte oficial La Bolaria Hauer - Curitiba | Paleta e tipografia: verde institucional `#14452F`, dourado metálico `#D4AF37` / `#E8CD72`, tipografia serifada e o ícone do bolo com vapor (no avatar). O fundo claro `#F6F7F2` deixa a página leve e fácil de ler. |

| Token Tailwind | Cor | Uso |
|---|---|---|
| `bolaria.green` | `#14452F` | Faixa do topo, textos, botão de destaque |
| `bolaria.gold` | `#D4AF37` | Ícones, detalhes e bordas |
| `bolaria.gold-light` | `#E8CD72` | Gradientes dourados |
| `bolaria.cream` | `#F6F7F2` | Fundo da página |

Fontes: **Playfair Display** (títulos, serifada) e **Plus Jakarta Sans** (textos de apoio).

---

## 🔗 Links configurados

| Canal | Destino | Status |
|---|---|---|
| 💬 **WhatsApp** (pedidos e atendimento) | `(41) 98452-5572`: [wa.me](https://wa.me/5541984525572?text=Ol%C3%A1!%20Vim%20pelo%20Instagram%20da%20La%20Bolaria%20Hauer%20e%20gostaria%20de%20fazer%20um%20pedido.) com a mensagem pré-preenchida *"Olá! Vim pelo Instagram da La Bolaria Hauer e gostaria de fazer um pedido."* | ✅ Ativo (botão em destaque) |
| 📍 **Localização** | [Google Maps](https://maps.app.goo.gl/7yaiewKTDXM7eFkc6) | ✅ Ativo |
| 📖 **La Bolaria Cardápio** | Link de PDF/Drive a definir | ⏳ "Em breve" |
| 🎁 **La Bolaria Cardápio Natal** | Link de PDF/Drive a definir | ⏳ "Em breve" |
| 📸 **Instagram** | [@labolaria.hauercuritiba](https://www.instagram.com/labolaria.hauercuritiba?dmpr=MWlqNzN0djU5YjNxMA==) | ✅ Ativo (botão e rodapé) |

## ✨ Funcionalidades

- **Renderização dinâmica:** todos os botões são gerados a partir de um único array (`linksData`) no `script.js`. Para atualizar o conteúdo, não é preciso mexer no HTML.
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
├── index.html          # Estrutura da página, config do Tailwind (cores/fontes) e animações CSS
├── script.js           # Array linksData, renderização dos botões, compartilhamento
├── logo.jpeg           # Avatar circular (recorte quadrado da arte da unidade Hauer)
├── hauer cleia.jpeg    # Arte original da marca (fonte do logo)
├── favicon.ico         # Favicon (16/32/48 px) com o ícone do bolo
├── favicon-32x32.png   # Favicon PNG para navegadores modernos
├── icon-192.png        # Ícone para Android / atalho na tela inicial
├── apple-touch-icon.png # Ícone para iPhone/iPad (180×180)
└── README.md
```

---

## 🛠️ Guia rápido de manutenção

Todo o conteúdo dos botões fica no início do **`script.js`**, no array `linksData`:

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
Substitua o `logo.jpeg` por uma imagem **quadrada** com o mesmo nome (600×600 px é suficiente).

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

<p align="center">Feito com 💚 e 💛 para a <strong>La Bolaria Hauer · Curitiba/PR</strong></p>
