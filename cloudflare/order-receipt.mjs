// PDF térmico compacto (80 mm) para pedidos aprovados.
// Gera um PDF 1.4 mínimo com as fontes padrão Helvetica e Courier (logo ASCII), sem dependências externas.

const HELVETICA_WIDTH_UNITS = new Map(Object.entries({
  ' ': 278, '!': 278, '"': 355, '#': 556, $: 556, '%': 889, '&': 667, "'": 191,
  '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
  0: 556, 1: 556, 2: 556, 3: 556, 4: 556, 5: 556, 6: 556, 7: 556, 8: 556, 9: 556,
  ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500,
  K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611,
  U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  '[': 278, '\\': 278, ']': 278, '^': 469, _: 556, '`': 333,
  a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222,
  k: 500, l: 222, m: 833, n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278,
  u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
  '{': 334, '|': 260, '}': 334, '~': 584,
  '–': 556, '—': 1000, '‘': 222, '’': 222, '“': 333,
  '”': 333, '…': 1000, '€': 556,
}));

// Caracteres fora de Latin-1 que existem na WinAnsiEncoding.
const WIN_ANSI_SPECIAL_BYTES = new Map([
  ['€', 128], ['‚', 130], ['ƒ', 131], ['„', 132], ['…', 133],
  ['†', 134], ['‡', 135], ['ˆ', 136], ['‰', 137], ['Š', 138],
  ['‹', 139], ['Œ', 140], ['Ž', 142], ['‘', 145], ['’', 146],
  ['“', 147], ['”', 148], ['•', 149], ['–', 150], ['—', 151],
  ['˜', 152], ['™', 153], ['š', 154], ['›', 155], ['œ', 156],
  ['ž', 158], ['Ÿ', 159],
]);

// Logo em arte ASCII (Courier, largura fixa). Até 42 colunas cabem na bobina de 80 mm.
export const RECEIPT_LOGO = [
  '                 )   )   )',
  '                (_) (_) (_)',
  '                 |   |   |',
  '              .--+---+---+--.',
  '             (~~~~~~~~~~~~~~~)',
  '             |  * * * * * *  |',
  '             (~~~~~~~~~~~~~~~)',
  '             \'---------------\'',
  '',
  '               _       _',
  '              | |     /_\\',
  '              | |__  / _ \\',
  '              |____|/_/ \\_\\',
  ' ___   ___   _       _    ___  ___    _',
  '| _ ) / _ \\ | |     /_\\  | _ \\|_ _|  /_\\',
  '| _ \\| (_) || |__  / _ \\ |   / | |  / _ \\',
  '|___/ \\___/ |____|/_/ \\_\\|_|_\\|___|/_/ \\_\\',
];
const RECEIPT_FOOTER = 'camutze solutions';

function receiptTextWidth(text, fontSize) {
  let units = 0;
  for (const character of text) {
    const base = character.normalize('NFD').replace(/\p{M}/gu, '')[0] || character;
    units += HELVETICA_WIDTH_UNITS.get(character) || HELVETICA_WIDTH_UNITS.get(base) || 556;
  }
  return (units * fontSize) / 1000;
}

/** Quebra o texto em linhas que cabem na largura, partindo palavras longas se necessário. */
export function wrapReceiptText(text, maxWidth, fontSize) {
  const words = String(text).normalize('NFC').trim().split(/\s+/u).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = '';
  for (const word of words) {
    const pieces = [];
    let piece = '';
    for (const character of word) {
      if (piece && receiptTextWidth(piece + character, fontSize) > maxWidth) {
        pieces.push(piece);
        piece = '';
      }
      piece += character;
    }
    if (piece) pieces.push(piece);
    for (const [index, part] of pieces.entries()) {
      const candidate = line ? `${line} ${part}` : part;
      if (line && receiptTextWidth(candidate, fontSize) > maxWidth) {
        lines.push(line);
        line = part;
      } else {
        line = candidate;
      }
      if (index < pieces.length - 1) {
        lines.push(line);
        line = '';
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function receiptTextHex(text) {
  const bytes = [];
  for (const character of text) {
    const codePoint = character.codePointAt(0);
    const byte = WIN_ANSI_SPECIAL_BYTES.get(character)
      ?? ((codePoint >= 32 && codePoint <= 126) || (codePoint >= 160 && codePoint <= 255) ? codePoint : 63);
    bytes.push(byte.toString(16).padStart(2, '0'));
  }
  return bytes.join('').toUpperCase();
}

function formatReceiptPhone(phone) {
  const digits = String(phone).replace(/\D/g, '');
  const match = digits.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
  return match ? `+55 (${match[1]}) ${match[2]}-${match[3]}` : phone;
}

const ORDER_NUMBER_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/**
 * Número legível do pedido: DDMMHHMMSS da criação, no horário de Brasília (ex.: 1212153045).
 * Só para exibição; o `id` (UUID) continua sendo a chave. Dois pedidos no mesmo segundo
 * teriam o mesmo número, o que é aceitável no volume da loja.
 */
export function formatOrderNumber(createdAt) {
  const parts = Object.fromEntries(
    ORDER_NUMBER_PARTS.formatToParts(new Date(createdAt)).map((part) => [part.type, part.value]),
  );
  return `${parts.day}${parts.month}${parts.hour}${parts.minute}${parts.second}`;
}

function formatReceiptDate(timestamp) {
  return new Date(timestamp).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/**
 * Recebe a linha de `orders` (snake_case), `unit_name` e `items` já decodificados
 * e devolve os bytes do PDF.
 */
export function createOrderReceiptPdf(order) {
  const pageWidth = 226.77; // 80 mm
  const margin = 15;
  const maxTextWidth = pageWidth - margin * 2;
  const lines = [];
  const addText = (text, { size = 9, bold = false, centered = false } = {}) => {
    // As larguras medidas são da Helvetica normal; o negrito é ~8% mais largo.
    const width = bold ? maxTextWidth * 0.92 : maxTextWidth;
    for (const line of wrapReceiptText(text, width, size)) {
      lines.push({ text: line, size, bold, centered, height: size + 3 });
    }
  };
  const addRule = (weight = 0.5) => lines.push({ rule: true, weight, height: weight > 1 ? 13 : 11 });
  const addLogo = (size = 7) => {
    const columns = Math.max(...RECEIPT_LOGO.map((line) => line.length));
    const x = (pageWidth - columns * 0.6 * size) / 2; // Courier: 600/1000 por caractere.
    for (const line of RECEIPT_LOGO) lines.push({ text: line, size, mono: true, x, height: size + 0.5 });
    lines.push({ spacer: true, height: 6 });
  };
  const currency = (cents) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

  addLogo();
  addText(`PEDIDO ${formatOrderNumber(order.created_at)}`, { size: 10, bold: true, centered: true });
  addText('PEDIDO APROVADO', { bold: true, centered: true });
  // Bloco de destaque: quem recebe (e onde, na entrega) em letra grande, para o motoboy
  // ou o balcão lerem de longe. Linhas grossas separam do resto do recibo.
  addRule(2);
  addText(order.fulfillment === 'delivery' ? 'ENTREGA' : 'RETIRADA NA LOJA', { size: 11, bold: true, centered: true });
  addText(order.customer_name.toUpperCase(), { size: 15, bold: true });
  if (order.fulfillment === 'delivery') addText(order.delivery_address, { size: 13, bold: true });
  if (order.customer_phone) addText(`Tel.: ${formatReceiptPhone(order.customer_phone)}`, { size: 11, bold: true });
  addRule(2);
  addText(`Loja: ${order.unit_name}`, { bold: true });
  addText(`Criado em: ${formatReceiptDate(order.created_at)}`);
  addText(`Aprovado em: ${formatReceiptDate(order.status_updated_at)}`);
  addRule();
  addText('ITENS', { bold: true });
  for (const item of order.items) {
    addText(`${item.quantity} x ${item.name}: ${currency(item.lineTotalCents)}`);
  }
  if (order.notes) addText(`Observações: ${order.notes}`);
  addRule();
  addText(`Subtotal: ${currency(order.subtotal_cents)}`);
  if (order.fulfillment === 'delivery') {
    addText(order.delivery_fee_cents == null ? 'Frete: a combinar' : `Frete combinado: ${currency(order.delivery_fee_cents)}`);
    if (order.delivery_fee_cents != null) {
      addText(`TOTAL: ${currency(order.subtotal_cents + order.delivery_fee_cents)}`, { size: 10, bold: true });
    }
  } else {
    addText(`TOTAL: ${currency(order.subtotal_cents)}`, { size: 10, bold: true });
  }
  lines.push({ spacer: true, height: 10 });
  addText(RECEIPT_FOOTER, { size: 6, centered: true });

  const pageHeight = Math.max(160, 28 + lines.reduce((total, line) => total + line.height, 0));
  const content = [];
  let y = pageHeight - 16;
  for (const line of lines) {
    y -= line.height;
    if (line.rule) {
      const ruleY = y + 3;
      content.push(`q ${line.weight} w ${margin} ${ruleY.toFixed(2)} m ${pageWidth - margin} ${ruleY.toFixed(2)} l S Q`);
      continue;
    }
    if (line.spacer || !line.text) continue;
    const font = line.mono ? 'F3' : line.bold ? 'F2' : 'F1';
    const x = line.mono ? line.x : line.centered ? (pageWidth - receiptTextWidth(line.text, line.size)) / 2 : margin;
    content.push(`BT /${font} ${line.size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm <${receiptTextHex(line.text)}> Tj ET`);
  }

  const contentStream = content.join('\n');
  const streamLength = new TextEncoder().encode(contentStream).length;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 7 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    `<< /Length ${streamLength} >>\nstream\n${contentStream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>',
  ];
  // O conteúdo é ASCII (texto em hex), então o tamanho da string coincide com os bytes.
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
