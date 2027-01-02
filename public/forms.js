// Okienka, w których admin tworzy dodatki do odpowiedzi.
import { BLOCKS, drawBlock } from './blocks.js';
import { ICONS } from './icons.js';
import { move } from './motion.js';

const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', ...(text !== undefined && { textContent: text }) });
function field(tag, label, value = '', more = {}) {
  const e = Object.assign(make(tag, 'line'), { value, placeholder: label, autocomplete: 'off', ...more });
  e.setAttribute('aria-label', label);
  return e;
}
const wide = (label, value, more) => field('input', label, value, { type: 'text', ...more });

/** Wiersze z polami; gdy ostatni się zapełnia, pojawia się kolejny pusty. columns: [{ label, max, mode }]. */
function rowsField(columns, values, max) {
  const box = make('div', 'rows');
  box.style.setProperty('--cols', columns.map(c => c.size ?? '1fr').join(' '));
  const inputs = row => [...row.children];
  const empty = row => inputs(row).every(i => !i.value.trim());
  function add(filled = []) {
    const row = make('div'), n = box.children.length + 1;
    row.append(...columns.map(({ label, max: maxLength, mode }, i) => {
      const input = wide(label, filled[i] ?? '', { maxLength, inputMode: mode ?? 'text' });
      input.setAttribute('aria-label', `${label} ${n}`);
      return input;
    }));
    box.append(row);
  }
  const grow = () => { if (box.children.length < max && (!box.lastChild || !empty(box.lastChild))) add(); };
  for (const v of values.slice(0, max)) add(v);
  while (box.children.length < Math.min(2, max)) add();
  grow();
  box.addEventListener('input', grow);
  box.addEventListener('keydown', e => { // Enter idzie do następnego pola
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    const all = [...box.querySelectorAll('input')];
    all[all.indexOf(e.target) + 1]?.focus();
  });
  return { box, read: () => [...box.children].filter(r => !empty(r)).map(r => inputs(r).map(i => i.value.trim())) };
}

/** „1 200,50” na liczbę. Gdy się nie da: NaN. */
export function toNumber(text) {
  let t = text.replace(/[\s\u00a0]/g, '').replace('−', '-');
  t = t.includes(',') ? t.replaceAll('.', '').replace(',', '.') : t;
  return t ? Number(t) : NaN;
}

const plusButton = (label, run) => {
  const b = Object.assign(make('button', 'small', label), { type: 'button', onclick: run });
  b.insertAdjacentHTML('afterbegin', ICONS.plus);
  return b;
};
/** Przełącznik między kilkoma możliwościami. options: [[id, napis], ...]. */
function tabsField(options, value, onPick) {
  const tabs = make('div', 'tabs');
  const paint = () => { for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.id === value)); };
  for (const [id, label] of options) {
    const b = Object.assign(make('button', '', label), { type: 'button', onclick() { value = id; paint(); onPick(); } });
    b.dataset.id = id;
    tabs.append(b);
  }
  paint();
  return { box: tabs, read: () => value };
}

// Czego brakuje, gdy nie da się jeszcze dodać
const NEEDS = {
  ask: 'Wpisz pytanie i co najmniej 2 odpowiedzi', table: 'Wypełnij nagłówek i wiersz', chart: 'Wpisz co najmniej 2 nazwy z liczbami',
  choices: 'Wpisz co najmniej jedną', copy: 'Wpisz gotowy tekst', sources: 'Wpisz adres strony', think: 'Wpisz, o czym myślisz',
};

const FORMS = {
  ask(body, { items = [] } = {}) {
    const box = make('div', 'asks'), MAX = 5;
    const forms = [];
    const changed = () => body.dispatchEvent(new Event('input'));
    const more = plusButton('Kolejne pytanie', () => { add().querySelector('input').focus(); changed(); });
    function add({ text = '', many = false, options = [] } = {}) {
      const card = make('div', 'ask-form'), head = make('div', 'ask-head'), number = make('span');
      const name = wide('Pytanie, np. Jaki masz budżet?', text, { maxLength: 300 });
      const kind = tabsField([['one', 'Jedna odpowiedź'], ['many', 'Kilka odpowiedzi']], many ? 'many' : 'one', changed);
      const rows = rowsField([{ label: 'Odpowiedź', max: 120 }], options.map(o => [o]), 6);
      const drop = Object.assign(make('button', 'small'), { type: 'button', textContent: 'Usuń', onclick() { forms.splice(forms.findIndex(f => f.card === card), 1); card.remove(); paint(); changed(); } });
      name.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); rows.box.querySelector('input').focus(); } };
      head.append(number, drop);
      card.append(head, name, kind.box, rows.box);
      box.append(card);
      forms.push({ card, number, drop, read: () => ({ text: name.value.trim(), many: kind.read() === 'many', options: [...new Set(rows.read().flat())] }) });
      paint();
      return card;
    }
    const paint = () => {
      forms.forEach((f, i) => { f.number.textContent = `Pytanie ${i + 1}`; f.card.firstChild.hidden = forms.length < 2; });
      more.hidden = forms.length >= MAX;
    };
    body.append(make('p', 'about', 'Użytkownik zobaczy je zamiast pola pisania, po jednym naraz. Zawsze może też wpisać coś innego.'), box, more);
    for (const q of items.length ? items : [{}]) add(q);
    return () => {
      const list = forms.map(f => f.read());
      return list.length && list.every(q => q.text && q.options.length >= 2) ? { items: list } : null;
    };
  },
  table(body, { title = '', rows = [['', '', ''], ['', '', ''], ['', '', '']] } = {}) {
    const name = wide('Tytuł (niekonieczny)', title, { maxLength: 100 });
    const MAX_ROWS = 30, MAX_COLS = 8;
    let cells = rows.map(r => [...r]);
    const scroll = make('div', 'grid-scroll'), grid = make('div', 'grid');
    const draw = (r, c) => {
      grid.style.setProperty('--cols', cells[0].length);
      grid.replaceChildren(...cells.flatMap((row, i) => row.map((value, j) => {
        const e = wide(i ? `Wiersz ${i}, kolumna ${j + 1}` : `Nagłówek ${j + 1}`, value, { maxLength: 200, placeholder: i ? '' : 'Nagłówek' });
        if (!i) e.classList.add('head');
        e.oninput = () => { cells[i][j] = e.value; };
        e.onkeydown = k => {
          if (k.key !== 'Enter' || k.isComposing) return;
          k.preventDefault();
          if (i === cells.length - 1) addRow(j); else at(i + 1, j).focus();
        };
        e.onpaste = p => { // tabela skopiowana z Excela albo ze strony
          const pasted = p.clipboardData.getData('text/plain').replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t'));
          if (pasted.length < 2 && pasted[0].length < 2) return;
          p.preventDefault();
          const needRows = Math.min(MAX_ROWS, i + pasted.length), needCols = Math.min(MAX_COLS, j + Math.max(...pasted.map(l => l.length)));
          while (cells.length < needRows) cells.push(cells[0].map(() => ''));
          for (const row of cells) while (row.length < needCols) row.push('');
          pasted.forEach((l, a) => l.forEach((v, b) => { if (cells[i + a]?.[j + b] !== undefined) cells[i + a][j + b] = v.trim().slice(0, 200); }));
          draw(i, j);
          body.dispatchEvent(new Event('input'));
        };
        return e;
      })));
      more[0].disabled = cells.length >= MAX_ROWS;
      more[1].disabled = cells[0].length >= MAX_COLS;
      if (r !== undefined) at(r, c).focus();
    };
    const at = (r, c) => grid.children[r * cells[0].length + c];
    const addRow = c => { if (cells.length < MAX_ROWS) { cells.push(cells[0].map(() => '')); draw(cells.length - 1, c); } };
    const more = [plusButton('Wiersz', () => addRow(0)), plusButton('Kolumna', () => { for (const row of cells) row.push(''); draw(0, cells[0].length - 1); scroll.scrollLeft = 1e4; })];
    const tools = make('div', 'small-row');
    tools.append(...more);
    scroll.append(grid);
    body.append(name, scroll, tools);
    draw();
    return () => { // bez pustych wierszy i kolumn
      const full = cells.map(r => r.map(c => c.trim())).filter((r, i) => !i || r.some(Boolean));
      const keep = full[0].map((_, j) => full.some(r => r[j]));
      const clean = full.map(r => r.filter((_, j) => keep[j]));
      return clean.length > 1 && clean[0].length ? { title: name.value.trim(), rows: clean } : null;
    };
  },
  chart(body, { kind = 'bar', title = '', unit = '', points = [] } = {}) {
    const tabs = tabsField([['bar', 'Słupki'], ['line', 'Linia']], kind, () => body.dispatchEvent(new Event('input')));
    const name = wide('Tytuł wykresu', title, { maxLength: 100 }), sign = wide('Jednostka', unit, { maxLength: 12 });
    const top = make('div', 'pair'), preview = make('div', 'preview answer');
    const rows = rowsField([{ label: 'Nazwa', max: 60, size: '1.6fr' }, { label: 'Liczba', max: 20, mode: 'decimal' }], points.map(([l, v]) => [l, String(v).replace('.', ',')]), 30);
    top.append(name, sign);
    body.append(tabs.box, top, rows.box, preview);
    let seen = '';
    return () => {
      const list = rows.read().map(([label, value]) => [label, toNumber(value)]);
      for (const row of rows.box.children) {
        const number = row.lastChild, wrong = number.value.trim() && !Number.isFinite(toNumber(number.value));
        number.setAttribute('aria-invalid', String(Boolean(wrong)));
      }
      const ready = list.length >= 2 && list.every(([l, v]) => l && Number.isFinite(v));
      const value = { kind: tabs.read(), title: name.value.trim(), unit: sign.value.trim(), points: list };
      const now = ready ? JSON.stringify(value) : '';
      if (now !== seen) {
        seen = now;
        preview.replaceChildren(...(ready ? [drawBlock({ type: 'chart', ...value })] : []));
      }
      return ready ? value : null;
    };
  },
  choices(body, { items = [] } = {}) {
    const rows = rowsField([{ label: 'Propozycja', max: 120 }], items.map(i => [i]), 6);
    body.append(make('p', 'about', 'Gotowe zdania pod odpowiedzią. Kliknięte od razu wysyła się jako wiadomość użytkownika.'), rows.box);
    return () => { const list = rows.read().flat(); return list.length ? { items: list } : null; };
  },
  copy(body, { title = '', text = '' } = {}) {
    const name = wide('Tytuł, np. Mail z reklamacją', title, { maxLength: 100 });
    const area = field('textarea', 'Gotowy tekst', text, { rows: 8, maxLength: 6000 });
    body.append(make('p', 'about', 'Gotowy tekst w ramce z przyciskiem „Kopiuj”: mail, życzenia, opis.'), name, area);
    return () => (area.value.trim() ? { title: name.value.trim(), text: area.value.trim() } : null);
  },
  sources(body, { items = [] } = {}) {
    const rows = rowsField([{ label: 'Adres strony', max: 1000, mode: 'url', size: '1.4fr' }, { label: 'Nazwa (niekonieczna)', max: 100 }], items.map(i => [i.url, i.title]), 8);
    body.append(rows.box);
    const toUrl = text => {
      const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
      try { const { hostname, href } = new URL(url); return /^[^.\s]+(\.[^.\s]+)+$/.test(hostname) ? href : null; } catch { return null; }
    };
    return () => {
      for (const row of rows.box.children) row.firstChild.setAttribute('aria-invalid', String(Boolean(row.firstChild.value.trim() && !toUrl(row.firstChild.value.trim()))));
      const list = rows.read().map(([url, title]) => ({ url: toUrl(url), title }));
      return list.length && list.every(i => i.url) ? { items: list } : null;
    };
  },
  think(body, { text = '' } = {}) {
    const area = field('textarea', 'O czym myślisz, zanim odpowiesz', text, { rows: 6, maxLength: 3000 });
    body.append(make('p', 'about', 'Pokaże się nad odpowiedzią i zwinie, gdy zaczniesz odpowiadać. Można to rozwinąć.'), area);
    return () => (area.value.trim() ? { text: area.value.trim() } : null);
  },
};

/** Otwiera okienko dodatku. Zwraca gotowy dodatek albo null, gdy ktoś zrezygnuje. */
export function editBlock(type, block) {
  const dialog = make('dialog', `form form-${type}`), title = make('h2', '', BLOCKS[type].name), body = make('div', 'form-body'), row = make('div', 'form-end');
  title.id = 'form-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const read = FORMS[type](body, block);
  const no = Object.assign(make('button', 'quiet', 'Anuluj'), { type: 'button' });
  const yes = Object.assign(make('button', 'primary', block ? 'Zapisz' : 'Dodaj'), { type: 'button' });
  const need = make('p', 'need', NEEDS[type]);
  const check = () => { const value = read(); yes.disabled = !value; need.hidden = Boolean(value); return value; };
  let result = null;
  const close = () => move(dialog, [{}, { opacity: 0, transform: 'translateY(4px) scale(.98)' }], { duration: 120, easing: 'ease-in' }).then(() => dialog.close());
  no.onclick = close;
  yes.onclick = () => { const value = check(); if (value) { result = { type, ...value }; close(); } };
  body.addEventListener('input', check);
  row.append(need, no, yes);
  dialog.append(title, body, row);
  document.body.append(dialog);
  dialog.showModal();
  check();
  body.querySelector(type === 'table' ? '.grid input' : 'input, textarea').focus();
  return new Promise(done => { dialog.onclose = () => { dialog.remove(); done(result); }; });
}
