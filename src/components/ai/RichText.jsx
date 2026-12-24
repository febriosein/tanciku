import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { amountRows, keepTogether, parseRichText } from '../../utils/richText';
import './RichText.css';

// Penampil jawaban AI: paragraf, sub-judul, daftar bertingkat, tabel, garis pemisah, kutipan,
// serta **tebal**, *miring*, `kode`. Dirender sebagai elemen React (tanpa innerHTML), jadi aman
// dari HTML sisipan. Pengurainya ada di utils/richText.js.
const INLINE = /(\*\*\*[^*]+\*\*\*|\*\*(?:[^*]|\*(?!\*))+\*\*|__[^_]+__|\*[^*\s][^*]*\*|_[^_\s][^_]*_|`[^`]+`)/g;
const WORD_CHAR = /[\p{L}\p{N}]/u;

const wrappedIn = (part, marker) =>
  part.length > marker.length * 2 && part.startsWith(marker) && part.endsWith(marker);

const renderInline = (text, keyBase) => {
  const parts = text.split(INLINE).filter(Boolean);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (wrappedIn(part, '`')) return <code key={key}>{part.slice(1, -1)}</code>;
    if (wrappedIn(part, '***')) return <strong key={key}><em>{keepTogether(part.slice(3, -3))}</em></strong>;
    if (wrappedIn(part, '**') || wrappedIn(part, '__')) {
      return <strong key={key}>{keepTogether(part.slice(2, -2))}</strong>;
    }
    if (wrappedIn(part, '*') || wrappedIn(part, '_')) {
      // Penanda di TENGAH kata bukan format: other_expense, bank_bca_utama, 2*3*4
      const before = parts[i - 1]?.slice(-1) || '';
      const after = parts[i + 1]?.charAt(0) || '';
      if (!WORD_CHAR.test(before) && !WORD_CHAR.test(after)) {
        return <em key={key}>{keepTogether(part.slice(1, -1))}</em>;
      }
    }
    // "**" yang tidak punya pasangan (jawaban terpotong) tidak ditampilkan mentah
    return <React.Fragment key={key}>{keepTogether(part.replace(/\*\*+/g, ''))}</React.Fragment>;
  });
};

const renderLines = (lines, keyBase) =>
  lines.map((line, i) => (
    <React.Fragment key={i}>
      {i > 0 && <br />}
      {renderInline(line, `${keyBase}-${i}`)}
    </React.Fragment>
  ));

// Daftar "nama: nominal" → dua kolom dengan nominal sejajar di kanan
const AmountList = ({ rows, ordered, start }) => {
  const hasPercent = rows.some((row) => row.percent);
  const List = ordered ? 'ol' : 'ul';
  return (
    <List className="rich-rows">
      {rows.map((row, i) =>
        row.amount ? (
          <li key={i} className="rich-rows__item">
            <span className="rich-rows__label">
              {ordered && <span className="rich-rows__number">{start + i}.</span>}
              <span>
                {renderInline(row.label, i)}
                {row.note && <span className="rich-rows__note"> {keepTogether(row.note)}</span>}
              </span>
            </span>
            <span className="rich-rows__value">
              <span className="rich-rows__amount">{keepTogether(row.amount)}</span>
              {hasPercent && <span className="rich-rows__percent"> {row.percent}</span>}
            </span>
          </li>
        ) : (
          <li key={i} className="rich-rows__item rich-rows__item--text">{renderInline(row.text, i)}</li>
        )
      )}
    </List>
  );
};

const ListBlock = ({ list }) => {
  const rows = amountRows(list);
  if (rows) return <AmountList rows={rows} ordered={list.ordered} start={list.start} />;
  const List = list.ordered ? 'ol' : 'ul';
  return (
    <List {...(list.ordered && list.start !== 1 ? { start: list.start } : {})}>
      {list.items.map((item, i) => (
        <li key={i}>
          {renderLines(item.text.split('\n'), i)}
          {item.children.map((child, j) => <ListBlock key={j} list={child} />)}
        </li>
      ))}
    </List>
  );
};

// Apakah tabel perlu digeser, dan masih adakah kolom tersembunyi di kanan?
const useOverflow = () => {
  const ref = useRef(null);
  const [state, setState] = useState({ scrollable: false, more: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const check = () => {
      const hidden = el.scrollWidth - el.clientWidth;
      const next = { scrollable: hidden > 1, more: hidden - el.scrollLeft > 1 };
      setState((prev) => (prev.scrollable === next.scrollable && prev.more === next.more ? prev : next));
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    observer?.observe(el);
    return () => {
      el.removeEventListener('scroll', check);
      observer?.disconnect();
    };
  }, []);
  return [ref, state];
};

const TableBlock = ({ table }) => {
  const { header, rows, numeric, total, shortFirst } = table;
  const [ref, { scrollable, more }] = useOverflow();
  const className = [
    'rich-table',
    header.length > 3 && 'rich-table--wide',
    shortFirst && 'rich-table--short-first',
    more && 'rich-table--more',
  ].filter(Boolean).join(' ');
  const cellClass = (i) => (numeric[i] ? 'rich-table__number' : undefined);
  return (
    <div
      ref={ref}
      className={className}
      // Tabel yang bisa digeser harus bisa difokus, supaya keyboard bisa menggesernya
      {...(scrollable ? { tabIndex: 0, role: 'region', 'aria-label': 'Tabel, geser ke samping untuk melihat semua kolom' } : {})}
    >
      <table>
        <thead>
          <tr>
            {header.map((cell, i) => (
              <th key={i} scope="col" className={cellClass(i)}>{renderInline(cell, `h${i}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className={total && r === rows.length - 1 ? 'rich-table__total' : undefined}>
              {row.map((cell, i) => (
                <td key={i} className={cellClass(i)}>{renderInline(cell, `${r}-${i}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

const Block = ({ block }) => {
  switch (block.type) {
    case 'heading':
      return <p className="rich-text__heading" role="heading" aria-level={3}>{renderInline(block.text, 'h')}</p>;
    case 'rule':
      return <hr />;
    case 'quote':
      return <blockquote>{renderLines(block.lines, 'q')}</blockquote>;
    case 'code':
      return <pre>{block.text}</pre>;
    case 'list':
      return <ListBlock list={block} />;
    case 'table':
      return <TableBlock table={block} />;
    default:
      return <p>{renderLines(block.lines, 'p')}</p>;
  }
};

const RichText = ({ text }) => {
  const blocks = useMemo(() => parseRichText(text), [text]);
  return (
    <div className="rich-text">
      {blocks.map((block, i) => <Block key={i} block={block} />)}
    </div>
  );
};

export default memo(RichText);
