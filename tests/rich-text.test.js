// Tampilan jawaban AI: bentuk teks apa pun tidak boleh tampil mentah atau berantakan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { h, load, plain, render } from './helpers/app.js';

const { parseRichText, parseAmountRow, amountRows, keepTogether } = await load('/src/utils/richText.js');
const { default: RichText } = await load('/src/components/ai/RichText.jsx');
const html = (text) => render(h(RichText, { text }));
const types = (text) => parseRichText(text).map((b) => b.type).join(',');
const first = (text) => parseRichText(text)[0];

test('tabel: kolom angka rata kanan, baris total dikenali', () => {
  const text = 'Perbandingan:\n\n| Kategori | Nov | Des |\n|---|---|---|\n| Belanja | Rp 350.000 | +Rp 635.000 |\n| Pendidikan | – | Rp 299.000 |\n| **Total** | **Rp 1.015.000** | **Rp 2.006.000** |\n\nSelesai.';
  const table = parseRichText(text)[1];
  assert.equal(types(text), 'p,table,p');
  assert.deepEqual([table.numeric, table.total, table.rows.length], [[false, true, true], true, 3]);
  assert.ok(!html(text).includes('|'));
});

test('tabel yang tidak lengkap', () => {
  const loose = first('| Tanggal | Catatan | Nominal |\n| 3 Des | Listrik | Rp 420.000 |\n| 12 Des | Kopi | Rp 32.000 |');
  assert.deepEqual([loose.type, loose.rows.length, loose.numeric, loose.shortFirst], ['table', 2, [false, false, true], true]);
  assert.equal(first('Kategori | Nominal\n--- | ---:\nMakan | Rp 10.000').rows[0][1], 'Rp 10.000');
  assert.ok(first('| A | B |\n|---|---|\n| x | 1 | 2 |\n| y |').rows.every((r) => r.length === 3));
  assert.deepEqual(first('| A | B |\n|---|---|\n| makan \\| minum | a<br>b |').rows[0], ['makan | minum', 'a b']);
  assert.ok(!html('| A | B |\n|---|').includes('|'), 'jawaban terpotong di tengah tabel');
  assert.equal(types('pilih A | B saja'), 'p');
});

test('"Lewat Rp" dan "Habis" tetap kolom angka', () => {
  assert.deepEqual(first('| Kategori | Sisa |\n|---|---|\n| A | Lewat Rp 5.000 |\n| B | Habis |\n| C | Rp 1 |').numeric, [false, true]);
});

test('baris "nama: nominal"', () => {
  const row = (text) => { const r = parseAmountRow(text); return r && [r.label, r.amount, r.percent, r.note]; };
  assert.deepEqual(row('Belanja: Rp 635.000 (32%)'), ['Belanja', 'Rp 635.000', '32%', '']);
  assert.deepEqual(row('**Makanan & Minuman** — **Rp 273.000** (14%).'), ['Makanan & Minuman', 'Rp 273.000', '14%', '']);
  assert.deepEqual(row('3 Des – Listrik & internet – Rp 420.000 (Utama)'), ['3 Des – Listrik & internet', 'Rp 420.000', '', 'Utama']);
  assert.deepEqual(row('DANA: -Rp 162.000'), ['DANA', '-Rp 162.000', '', '']);
  assert.deepEqual(row('Gaji: Rp 8,5 juta'), ['Gaji', 'Rp 8,5 juta', '', '']);
  for (const text of ['Belanja: Rp 635.000, naik dari Rp 350.000', 'Batasi belanja maksimal Rp 500.000 per bulan', 'Sisanya kategori lain.']) assert.equal(row(text), null, text);
});

test('daftar dua kolom hanya bila sebagian besar isinya nominal', () => {
  assert.equal(amountRows(first('- Belanja: Rp 635.000\n- Tagihan: Rp 420.000\n- Sisanya kategori lain.')).length, 3);
  assert.equal(amountRows(first('- Kurangi jajan\n- Batas belanja: Rp 500.000\n- Catat tiap hari')), null);
  assert.equal(amountRows(first('- Total: Rp 5.000')), null);
});

test('daftar bertingkat dan bernomor', () => {
  for (const text of ['1. Makan\n   - kopi\n   - roti\n2. Transport', '1. Makan\n- kopi\n- roti\n2. Transport']) {
    assert.deepEqual(first(text).items.map((i) => i.children.flatMap((c) => c.items.map((x) => x.text))), [['kopi', 'roti'], []]);
  }
  assert.equal(first('1. Satu\n\n2. Dua\n\n3. Tiga').items.length, 3);
  assert.ok(html('1. Satu\n\nJeda\n\n2. Dua').includes('<ol start="2">'));
  assert.equal(first('- a\n  - b\n    - c\n- d').items[0].children[0].items[0].children[0].items[0].text, 'c');
});

test('judul, garis, kutipan, kode', () => {
  assert.equal(types('### Pemasukan\n- a\n\n**Pengeluaran:**\n- b'), 'heading,list,heading,list');
  assert.equal(types('**Rp 2.006.000**\n\nDari 11 transaksi.'), 'p,p', 'nominal tebal adalah jawaban, bukan judul');
  assert.equal(types('---\nA\n\n---\n\nB\n\n***'), 'p,rule,p');
  assert.equal(types('> catatan\n\n```\nx = 1'), 'quote,code');
});

test('penanda tidak lengkap, garis bawah di tengah kata, dan HTML sisipan', () => {
  assert.equal(plain(html('Total **Rp 5.000')), '<div class="rich-text"><p>Total Rp 5.000</p></div>');
  assert.ok(html('other_expense dan other_income, 2*3*4').includes('other_expense dan other_income, 2*3*4'));
  assert.doesNotMatch(html('<img src=x onerror=alert(1)>\n\n| <b>a</b> | b |\n|---|---|\n| <script>x</script> | 1 |'), /<(img|script|b)\b/);
  assert.equal(types('\n\n'), '');
  assert.ok(html(null));
});

test('"Rp" tidak terpisah dari angkanya', () => {
  assert.equal(keepTogether('ke -Rp 285.000 dan Rp 1,5 juta'), 'ke -\u2060Rp\u00a0285.000 dan Rp\u00a01,5\u00a0juta');
});

test('teks aneh yang panjang tidak membuat aplikasi macet', { timeout: 5000 }, () => {
  for (const text of [('| a '.repeat(200) + '|\n').repeat(50), '- x: '.repeat(3000), '- ' + 'a – '.repeat(5000), '*'.repeat(5000), '_a'.repeat(5000)]) html(text);
});
