// Pengurai markdown ringan untuk jawaban AI → daftar blok yang dirender RichText.jsx.
// Sengaja toleran: AI kadang mengirim format yang tidak lengkap (tabel tanpa garis pemisah,
// ** yang tidak ditutup, sub-poin tanpa indentasi), dan itu tidak boleh tampil mentah.
//
// Jenis blok:
//   { type: 'p', lines }            { type: 'heading', text }        { type: 'rule' }
//   { type: 'quote', lines }        { type: 'code', text }
//   { type: 'list', ordered, start, items: [{ text, children }] }
//   { type: 'table', header, rows, numeric, total, shortFirst }

const FENCE = /^\s*```/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const HEADING = /^\s*#{1,6}\s+(.+?)\s*#*\s*$/;
const BOLD_LINE = /^\s*(?:\*\*([^*]+)\*\*|__([^_]+)__)\s*:?\s*$/;
const QUOTE = /^\s*>\s?(.*)$/;
const LIST_ITEM = /^(\s*)([-*•–]|\d{1,3}[.)])\s+(.*)$/;
const TABLE_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const LINE_BREAK = /<br\s*\/?>/gi;
const MAX_SOFT_HEADING = 60;

const last = (list) => list[list.length - 1];

export const stripMarks = (text) => String(text ?? '').replace(/\*\*|__|`/g, '').trim();

// "Rp" selalu menempel dengan angkanya (juga tanda minus di depannya dan "1,5 juta"),
// supaya nominal tidak terbelah saat ganti baris
export const keepTogether = (text) =>
  String(text)
    .replace(/([-−–])(?=Rp\s*\d)/g, '$1\u2060')
    .replace(/\bRp\s+(?=[-+−–]?\d)/g, 'Rp\u00A0')
    .replace(/(\d)\s+(?=(?:rb|ribu|jt|juta|miliar)\b)/gi, '$1\u00A0');

// ---------- Tabel ----------
const splitRow = (line) => {
  const source = line.trim().replace(LINE_BREAK, ' ').replace(/^\|/, '');
  const cells = [];
  let cell = '';
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === '\\' && source[i + 1] === '|') {
      cell += '|';
      i += 1;
    } else if (source[i] === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += source[i];
    }
  }
  if (cell.trim()) cells.push(cell.trim()); // baris tanpa "|" penutup
  return cells;
};

const NUMERIC_CELL =
  /^(?:(?:lewat|sisa|naik|turun)\s+)?[~≈]?\s*[-+−–]?\s*(?:Rp\s*)?[-+−–]?\s*\d+(?:[.,]\d+)*\s*(?:%|x|×|kali|rb|ribu|jt|juta|miliar)?(?:\s*\([^()]*\))?$/i;
const EMPTY_CELL = /^(?:[-–—]|habis)?$/i; // tidak menentukan rata kanan/kiri

const buildTable = (header, body) => {
  const columns = Math.max(header.length, ...body.map((r) => r.length));
  const fit = (row) => Array.from({ length: columns }, (_, i) => row[i] ?? '');
  const rows = body.map(fit);
  // Kolom angka rata kanan; kolom pertama selalu nama/tanggal
  const numeric = Array.from({ length: columns }, (_, i) => {
    if (i === 0) return false;
    const filled = rows.map((r) => stripMarks(r[i])).filter((v) => !EMPTY_CELL.test(v));
    return filled.length > 0 && filled.every((v) => NUMERIC_CELL.test(v));
  });
  const total = rows.length > 1 && /^(?:grand\s+)?(?:total|jumlah)\b/i.test(stripMarks(last(rows)[0]));
  // Kolom pertama yang isinya pendek (mis. "12 Des") tidak perlu terbelah dua baris
  const shortFirst = rows.every((r) => stripMarks(r[0]).length <= 8);
  return { type: 'table', header: fit(header), rows, numeric, total, shortFirst };
};

// Tabel mulai di baris i? Kembalikan { block, next } atau null
const readTable = (lines, i) => {
  if (!lines[i].includes('|') || i + 1 >= lines.length) return null;
  const hasRule = lines[i + 1].includes('|') && TABLE_RULE.test(lines[i + 1]);
  const looseTable = TABLE_ROW.test(lines[i]) && TABLE_ROW.test(lines[i + 1]);
  if (!hasRule && !looseTable) return null;

  const rows = [];
  let next = i + 1;
  while (next < lines.length && lines[next].trim() && lines[next].includes('|')) {
    if (!TABLE_RULE.test(lines[next])) rows.push(splitRow(lines[next]));
    next += 1;
  }
  return { block: buildTable(splitRow(lines[i]), rows), next };
};

// ---------- Daftar "nama: nominal" ----------
const AMOUNT_ROW =
  /^(.+?)(?:\s*[:=]|\s+[–—-])\s+((?:[~≈±]\s*)?[-+−–]?\s?Rp\s*[-+−–]?\d+(?:[.,]\d+)*(?:\s?(?:rb|ribu|jt|juta|miliar)\b)?)(.*)$/i;
const PERCENT = /^[~≈]?\s*\d+(?:[.,]\d+)?\s*%$/;
const MAX_LABEL = 48;

/**
 * "Belanja: Rp 635.000 (32%)" → { label, amount, percent, note }.
 * null bila kalimatnya bukan pasangan nama–nominal sederhana.
 */
export const parseAmountRow = (text) => {
  const m = stripMarks(text).replace(/[.;,]$/, '').match(AMOUNT_ROW);
  if (!m) return null;
  const label = m[1].trim();
  if (!label || label.length > MAX_LABEL) return null;

  const extra = m[3].trim();
  const row = { label, amount: m[2].trim(), percent: '', note: '' };
  if (!extra) return row;
  const inside = extra.match(/^\(([^()]{1,40})\)$/)?.[1].trim();
  const value = inside ?? extra.replace(/^[,·–—-]\s*/, '');
  if (PERCENT.test(value)) return { ...row, percent: value };
  return inside ? { ...row, note: inside } : null;
};

/**
 * Baris dua kolom (nama di kiri, nominal di kanan) bila sebagian besar isi daftar berbentuk itu.
 * Isi yang tidak cocok (mis. "Sisanya kategori lain") tetap tampil sebagai teks. null = daftar biasa.
 */
export const amountRows = (list) => {
  if (list.items.some((it) => it.children.length || it.text.includes('\n'))) return null;
  const rows = list.items.map((it) => parseAmountRow(it.text) || { text: it.text });
  const matched = rows.filter((r) => r.amount).length;
  return matched >= 2 && matched / rows.length >= 0.6 ? rows : null;
};

// ---------- Pengurai utama ----------
const newList = (ordered, marker) => ({
  type: 'list',
  ordered,
  start: ordered ? parseInt(marker, 10) : 1,
  items: [],
});

export const parseRichText = (text) => {
  const lines = String(text ?? '')
    .replace(/\r/g, '')
    .replace(/\t/g, '    ')
    .split('\n')
    .flatMap((line) => (line.includes('|') ? [line] : line.split(LINE_BREAK)));

  const blocks = [];
  let stack = []; // daftar yang masih terbuka, dari luar ke dalam: { indent, list }
  let paragraph = null;
  let afterBlank = false;

  const push = (block) => {
    stack = [];
    paragraph = null;
    blocks.push(block);
  };

  const addItem = (indent, marker, content) => {
    const ordered = /\d/.test(marker);
    const item = { text: content.trim(), children: [] };
    paragraph = null;

    while (stack.length > 1 && indent < last(stack).indent) stack.pop();
    const top = last(stack);

    if (!top) {
      const list = newList(ordered, marker);
      list.items.push(item);
      blocks.push(list);
      stack = [{ indent, list }];
      return;
    }

    const parent = last(top.list.items);
    if (indent >= top.indent + 2) {
      const list = newList(ordered, marker);
      list.items.push(item);
      parent.children.push(list);
      stack.push({ indent, list });
      return;
    }
    top.indent = Math.min(top.indent, indent);

    if (top.list.ordered === ordered) {
      top.list.items.push(item);
      return;
    }
    // Poin tanpa indentasi tepat di bawah nomor = sub-poin nomor itu
    if (top.list.ordered && !afterBlank) {
      const child = last(parent.children);
      if (child && !child.ordered) child.items.push(item);
      else parent.children.push({ ...newList(false, marker), items: [item] });
      return;
    }
    const list = newList(ordered, marker);
    list.items.push(item);
    if (stack.length > 1) {
      stack.pop();
      last(last(stack).list.items).children.push(list);
      stack.push({ indent, list });
    } else {
      blocks.push(list);
      stack = [{ indent, list }];
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) {
      paragraph = null;
      afterBlank = true;
      continue;
    }

    const table = readTable(lines, i);
    if (table) {
      push(table.block);
      i = table.next - 1;
      afterBlank = false;
      continue;
    }

    let m;
    if (FENCE.test(line)) {
      const code = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      if (code.length) push({ type: 'code', text: code.join('\n') });
    } else if (RULE.test(line)) {
      push({ type: 'rule' });
    } else if ((m = line.match(HEADING))) {
      push({ type: 'heading', text: stripMarks(m[1]) });
    } else if ((m = line.match(LIST_ITEM))) {
      addItem(m[1].length, m[2], m[3]);
    } else if ((m = line.match(QUOTE))) {
      const previous = last(blocks);
      if (previous?.type === 'quote' && !afterBlank) previous.lines.push(m[1].trim());
      else push({ type: 'quote', lines: [m[1].trim()] });
    } else if (stack.length && /^\s{2,}/.test(line)) {
      const item = last(last(stack).list.items); // lanjutan teks poin sebelumnya
      item.text += `\n${line.trim()}`;
    } else {
      const bold = line.match(BOLD_LINE);
      const title = (bold?.[1] || bold?.[2] || '').replace(/:\s*$/, '').trim();
      // Satu baris yang seluruhnya tebal dipakai AI sebagai sub-judul ("**Pemasukan**"),
      // kecuali isinya nominal — itu jawabannya, bukan judul
      if (title && title.length <= MAX_SOFT_HEADING && !/Rp\s*\d/.test(title)) {
        push({ type: 'heading', text: title, soft: true });
      } else if (paragraph && !afterBlank) {
        paragraph.lines.push(line.trim());
      } else {
        const block = { type: 'p', lines: [line.trim()] };
        push(block);
        paragraph = block;
      }
    }
    afterBlank = false;
  }

  // Garis pemisah di awal/akhir tidak memisahkan apa pun
  while (blocks[0]?.type === 'rule') blocks.shift();
  while (last(blocks)?.type === 'rule') blocks.pop();

  // Baris tebal tanpa isi di bawahnya bukan judul
  const tail = last(blocks);
  if (tail?.type === 'heading' && tail.soft) blocks[blocks.length - 1] = { type: 'p', lines: [`**${tail.text}**`] };
  return blocks;
};
