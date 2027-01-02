// Przycisk „Aa” w panelu: rozwija do góry formatowanie, dodatki i to, co widzi czekający użytkownik.
import { BLOCKS, siteOf } from './blocks.js';
import { ICONS } from './icons.js';
import { DOING } from './config.js';
import { closeMenu, menuButton, popUp } from './menu.js';
import { FORMATS, applyFormat, formatKeys, liveFormat } from './format.js';
import { editBlock } from './forms.js';

const MAX = 6;
const ONCE = ['think', 'choices', 'ask']; // te mogą być w odpowiedzi tylko raz
const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', ...(text !== undefined && { textContent: text }) });
const nameOf = b => ({
  copy: b.title, chart: b.title, table: b.title || b.rows?.[0].filter(Boolean).join(', '), ask: b.type === 'ask' && b.items.map(q => q.text).join(', '), choices: b.items?.join?.(', '),
  draw: b.title,
  sources: b.type === 'sources' && b.items.map(i => i.title || siteOf(i.url)).join(', '),
}[b.type]) || BLOCKS[b.type].name;

/**
 * Zwraca to, czego potrzebuje composer() w shared.js.
 * doing: { waits(): czy ktoś czeka na odpowiedź, now(): wybrana czynność albo null, pick(id albo null) }.
 */
export const extras = doing => (form, onChange) => {
  const input = form.querySelector('textarea'), open = form.querySelector('.extras');
  const row = Object.assign(make('div', 'chips'), { hidden: true });
  form.prepend(row);
  formatKeys(input);
  const repaint = liveFormat(input);
  let items = [];

  function draw() {
    const now = DOING.find(d => d.id === doing.now());
    row.replaceChildren(...items.map(b => {
      const fixed = BLOCKS[b.type].onlyAi, edit = make(fixed ? 'span' : 'button', 'chip-name', nameOf(b)); // rysunku ze szkicu AI nie da się poprawić, tylko usunąć
      edit.insertAdjacentHTML('afterbegin', ICONS[BLOCKS[b.type].icon]);
      if (!fixed) Object.assign(edit, { type: 'button', title: 'Popraw' });
      if (!fixed) edit.onclick = async () => {
        const next = await editBlock(b.type, b);
        if (next && items.includes(b)) { items = items.map(o => (o === b ? next : o)); draw(); }
        input.focus();
      };
      return chip(edit, `Usuń: ${BLOCKS[b.type].name}`, () => { items = items.filter(o => o !== b); draw(); input.focus(); });
    }), ...(now ? [chip(make('span', 'chip-name', `Użytkownik widzi: ${now.text}`), 'Przestań to pokazywać', () => doing.pick(null), 'is-doing')] : []));
    row.hidden = !row.children.length;
    onChange();
  }
  function chip(name, label, remove, cls = '') {
    const x = Object.assign(make('button', 'chip-x'), { type: 'button', innerHTML: ICONS.close, title: label, onclick: remove });
    x.setAttribute('aria-label', label);
    const box = make('div', `chip ${cls}`);
    box.append(name, x);
    return box;
  }
  async function add(type) {
    const single = ONCE.includes(type) && items.find(b => b.type === type);
    const block = await editBlock(type, single);
    if (block) {
      items = single ? items.map(b => (b === single ? block : b)) : [...items, block].slice(0, MAX);
      draw();
    }
    input.focus();
  }

  open.onclick = () => popUp(open, 'Formatowanie i dodatki', (menu, close) => {
    const group = (title, cls, buttons) => {
      const box = make('div', cls);
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', title);
      box.append(...buttons);
      menu.append(make('h3', '', title), box);
    };
    group('Tekst', 'tiles', FORMATS.map(f => menuButton(f.label, f.icon, () => { close(); applyFormat(input, f); })));
    group('Wstaw', 'inserts', Object.entries(BLOCKS).filter(([, b]) => !b.onlyAi).map(([type, { name, icon, about }]) => {
      const b = menuButton(name, icon, () => { close(); add(type); });
      if (about) { b.classList.add('wide'); b.append(make('small', '', about)); }
      b.disabled = items.length >= MAX && !items.some(i => i.type === type && ONCE.includes(type));
      return b;
    }));
    if (doing.waits()) {
      group('Co teraz widzi użytkownik', 'states', DOING.map(d => {
        const on = doing.now() === d.id, b = menuButton(d.text, '', () => { close(); doing.pick(on ? null : d.id); });
        b.setAttribute('role', 'menuitemradio');
        b.setAttribute('aria-checked', String(on));
        return b;
      }));
    }
  }, true);

  return {
    get items() { return items; },
    put(back) { items = [...back, ...items].slice(0, MAX); draw(); },
    /** Podmienia wszystkie dodatki (szkic od AI). */
    swap(next) { items = next.filter((b, i) => !ONCE.includes(b.type) || next.findIndex(o => o.type === b.type) === i).slice(0, MAX); draw(); },
    clear() { items = []; closeMenu(); draw(); },
    /** Po każdej zmianie tekstu w polu. */
    refresh: repaint,
    /** Zmieniło się to, co widzi użytkownik. */
    draw,
  };
};
