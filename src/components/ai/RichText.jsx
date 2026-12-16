import React from 'react';

// Markdown sangat sederhana untuk jawaban AI: paragraf, daftar (-, *, 1.), **tebal**, *miring*, `kode`.
// Dirender sebagai elemen React (tanpa innerHTML), jadi aman dari HTML sisipan.
const INLINE = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`)/g;
const WORD_CHAR = /[\p{L}\p{N}]/u;

const isEmphasis = (part, marker) => part.length > 2 && part.startsWith(marker) && part.endsWith(marker);

const renderInline = (text, keyBase) => {
  const parts = text.split(INLINE).filter(Boolean);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (isEmphasis(part, '**') || isEmphasis(part, '__')) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={key}>{part.slice(1, -1)}</code>;
    if (isEmphasis(part, '*') || isEmphasis(part, '_')) {
      // Penanda di TENGAH kata bukan format: other_expense, bank_bca_utama, 2*3*4
      const before = parts[i - 1]?.slice(-1) || '';
      const after = parts[i + 1]?.charAt(0) || '';
      if (!WORD_CHAR.test(before) && !WORD_CHAR.test(after)) return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
};

const RichText = ({ text }) => {
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const blocks = [];
  let list = null;

  const flushList = () => {
    if (list) blocks.push(list);
    list = null;
  };

  lines.forEach((raw) => {
    const line = raw.trim();
    const bullet = line.match(/^[-*•]\s+(.*)$/);
    const numbered = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol';
      if (!list || list.type !== type) {
        flushList();
        // Daftar bernomor yang terputus (baris kosong / sub-poin) melanjutkan nomornya
        list = { type, items: [], start: numbered ? Number(numbered[1]) : 1 };
      }
      list.items.push(bullet ? bullet[1] : numbered[2]);
      return;
    }
    flushList();
    if (!line) return;
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    blocks.push({ type: 'p', text: heading ? `**${heading[1]}**` : line });
  });
  flushList();

  return (
    <div className="rich-text">
      {blocks.map((b, i) => {
        if (b.type === 'p') return <p key={i}>{renderInline(b.text, i)}</p>;
        const List = b.type;
        return (
          <List key={i} {...(b.type === 'ol' && b.start !== 1 ? { start: b.start } : {})}>
            {b.items.map((item, j) => <li key={j}>{renderInline(item, `${i}-${j}`)}</li>)}
          </List>
        );
      })}
    </div>
  );
};

export default RichText;
