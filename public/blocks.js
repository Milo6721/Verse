// Dodatki do odpowiedzi: tok myślenia, tabela, wykres, przyciski, tekst do skopiowania i źródła.
import { ICONS, copyButton } from './icons.js';
import { inline, plain, render } from './text.js';
import { amount, drawChart } from './chart.js';
import { drawing } from './drawing.js';

export const BLOCKS = {
  ask: { name: 'Pytania', icon: 'ask', about: 'Pojawią się zamiast pola pisania' },
  table: { name: 'Tabela', icon: 'table' },
  chart: { name: 'Wykres', icon: 'chart' },
  choices: { name: 'Propozycje', icon: 'choices' },
  copy: { name: 'Do skopiowania', icon: 'copy' },
  sources: { name: 'Źródła', icon: 'sources' },
  think: { name: 'Tok myślenia', icon: 'think' },
  draw: { name: 'Rysunek', icon: 'draw', onlyAi: true }, // admin rysuje sam, w menu „+”
};

const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', ...(text !== undefined && { textContent: text }) });
export const siteOf = url => new URL(url).hostname.replace(/^www\./, '');
/** Nagłówek dodatku: tytuł i przycisk kopiowania. */
function top(title, copy, tag = 'div') {
  const box = make(tag, 'block-top');
  box.append(make('span', '', title), copyButton('tool', copy));
  return box;
}
const isNumber = cell => /^[-+−]?[\d\s\u00a0]+([.,]\d+)?\s*\S{0,4}$/.test(cell);

const DRAW = {
  think({ text }) {
    const open = make('button', 'think-top'), body = make('div', 'think-body'), inner = make('div');
    open.type = 'button';
    open.innerHTML = `Tok myślenia${ICONS.next}`;
    inner.append(render(text));
    body.append(inner);
    const box = make('div');
    box.append(open, body);
    open.onclick = () => openThink(box, !box.classList.contains('open'));
    openThink(box, false);
    return box;
  },
  /** U admina lista pytań. U użytkownika pytania są w miejscu pola pisania (questions.js), a tu zostaje tylko wiersz. */
  ask({ items }) {
    const box = make('div'), open = make('button', 'ask-open'), list = make('ol'), n = items.length;
    open.type = 'button';
    open.innerHTML = ICONS.ask;
    open.title = `Zadano ${n} ${n === 1 ? 'pytanie' : n < 5 ? 'pytania' : 'pytań'}`;
    open.append(make('span', '', open.title));
    list.append(...items.map(({ text, many, options }) => {
      const li = make('li', '', text);
      li.append(make('small', '', `${many ? 'Kilka z: ' : ''}${options.join(', ')}`));
      return li;
    }));
    box.append(open, list);
    return box;
  },
  table({ title, rows: all }) {
    const [head, ...rows] = all, table = make('table'), box = make('div'), scroll = make('div', 'table-scroll');
    const numeric = head.map((_, i) => rows.length > 0 && rows.every(r => !r[i] || isNumber(r[i])) && rows.some(r => r[i]));
    const fill = (row, cells, tag) => cells.forEach((cell, i) => {
      const c = inline(make(tag, numeric[i] ? 'number' : ''), cell);
      if (tag === 'th') c.scope = 'col';
      row.append(c);
    });
    fill(table.createTHead().insertRow(), head, 'th');
    const body = table.createTBody();
    for (const row of rows) fill(body.insertRow(), row, 'td');
    scroll.append(table);
    if (title) box.append(top(title, () => tsv(all)));
    box.append(scroll);
    return box;
  },
  chart(chart) {
    const box = drawChart(chart);
    if (chart.title) box.prepend(top(chart.title, () => AS_TEXT.chart(chart), 'figcaption'));
    return box;
  },
  choices({ items }) {
    const box = make('div');
    box.append(...items.map((item, i) => {
      const b = make('button', 'choice');
      b.type = 'button';
      b.innerHTML = ICONS.follow;
      b.append(make('span', '', item));
      b.style.animationDelay = `${i * 70}ms`;
      return b;
    }));
    return box;
  },
  draw: drawing,
  copy({ title, text }) {
    const box = make('div');
    box.append(top(title || 'Tekst do skopiowania', () => text), make('p', '', text));
    return box;
  },
  sources({ items }) {
    const box = make('div');
    box.append(make('span', '', 'Źródła'), ...items.map(({ url, title }, i) => {
      const a = Object.assign(make('a'), { href: url, target: '_blank', rel: 'noopener noreferrer', title: url });
      a.style.animationDelay = `${(i + 1) * 70}ms`;
      a.append(make('i', '', i + 1), make('span', '', title || siteOf(url)));
      return a;
    }));
    return box;
  },
};

/** Rysuje dodatek. Nieznany (np. z nowszej wersji strony) pomija. */
export function drawBlock(block) {
  const el = DRAW[block.type]?.(block);
  if (!el) return null;
  el.classList.add(block.type === 'think' ? 'think' : 'block', `is-${block.type}`);
  if (['table', 'chart', 'copy'].includes(block.type)) el.classList.add('card');
  return el;
}

export function openThink(box, open) {
  box.classList.toggle('open', open);
  box.querySelector('.think-top').setAttribute('aria-expanded', String(open));
  box.querySelector('.think-body').inert = !open;
}

const tsv = rows => rows.map(r => r.map(plain).join('\t')).join('\n'); // tak wkleja się też do Excela
const AS_TEXT = {
  ask: ({ items }) => items.map(q => [q.text, ...q.options.map(o => `• ${o}`)].join('\n')).join('\n\n'),
  table: ({ title, rows }) => [title, tsv(rows)].filter(Boolean).join('\n'),
  chart: ({ title, unit, points }) => [title, ...points.map(([label, value]) => `${label}: ${amount(value, unit)}`)].filter(Boolean).join('\n'),
  choices: ({ items }) => items.map(i => `• ${i}`).join('\n'),
  draw: ({ title }) => `[rysunek${title ? `: ${title}` : ''}]`,
  copy: ({ title, text }) => [title, text].filter(Boolean).join('\n\n'),
  sources: ({ items }) => ['Źródła:', ...items.map(({ url, title }) => (title ? `${title}: ${url}` : url))].join('\n'),
};
/** Cała wiadomość jako zwykły tekst: do kopiowania i pobierania. */
export const asText = m => [m.from === 'admin' ? plain(m.text) : m.text, ...(m.blocks ?? []).map(b => AS_TEXT[b.type]?.(b))].filter(Boolean).join('\n\n');
