// Okno „Statystyki” w panelu: liczby z ostatnich dni i odpowiedzi, które dostały kciuk w dół.
import { api, make, when } from './shared.js';
import { amount, drawChart } from './chart.js';
import { ICONS, iconButton } from './icons.js';
import { move } from './motion.js';
import { plain } from './text.js';

const RANGES = [[7, '7 dni'], [30, '30 dni'], [90, '90 dni']];
const TILES = [
  { name: 'Rozmowy', of: d => d.chats, chart: 'Nowe rozmowy, dzień po dniu' },
  { name: 'Odpowiedzi AI', of: d => d.ai, chart: 'Odpowiedzi AI, dzień po dniu' },
  { name: 'Twoje odpowiedzi', of: d => d.own, chart: 'Twoje odpowiedzi, dzień po dniu' },
  { name: 'Koszt AI', of: d => d.cost / 1e6, unit: '$', chart: 'Koszt AI, dzień po dniu' },
];
const day = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const total = (n, unit) => (unit && n > 0 && n < .01 ? `< ${amount(.01, unit)}` : amount(Math.round(n * 100) / 100, unit));
const full = new Intl.DateTimeFormat('pl', { dateStyle: 'long', timeZone: 'Europe/Warsaw' });

/** onOpen(rozmowa, n): admin wybrał odpowiedź z listy. */
export function openStats({ onOpen, onError }) {
  const dialog = make('dialog', 'form form-stats'), head = make('div', 'stats-head'), title = make('h2', '', 'Statystyki'), body = make('div', 'form-body');
  title.id = 'stats-title';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = () => move(dialog, [{}, { opacity: 0, transform: 'translateY(4px) scale(.98)' }], { duration: 120, easing: 'ease-in' }).then(() => dialog.close());
  head.append(title, iconButton('icon', 'Zamknij', 'close', close));
  const tabs = make('div', 'tabs'), view = make('div', 'stats');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Z ilu dni');
  const buttons = RANGES.map(([days, text]) => Object.assign(make('button', '', text), { type: 'button', onclick: () => load(days) }));
  tabs.append(...buttons);
  body.append(tabs, view);
  dialog.append(head, body);
  dialog.onclick = e => { if (e.target === dialog) close(); };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();

  let range = 0, picked = 0;
  async function load(days) {
    range = days;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(RANGES[i][0] === days)));
    view.classList.add('loading');
    try {
      const data = await api(`/api/admin?stats=${days}`);
      if (range !== days || !dialog.open) return;
      draw(data);
    } catch (e) {
      if (range !== days) return;
      if (e.status === 401) { dialog.close(); return onError(e); }
      view.replaceChildren(make('p', 'hint', e.message));
    }
    view.classList.remove('loading');
  }

  function draw({ days, up, down, bad, today, start }) {
    const tiles = make('div', 'stat-tiles'), chart = make('figure', 'card');
    const points = tile => days.map(d => [day.format(new Date(d.day)), tile.of(d)]);
    const cells = TILES.map((tile, i) => {
      const b = Object.assign(make('button'), { type: 'button', onclick: () => pick(i) });
      b.append(make('span', '', tile.name), make('b', '', total(days.reduce((n, d) => n + tile.of(d), 0), tile.unit)));
      return b;
    });
    function pick(i) {
      picked = i;
      cells.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      const tile = TILES[i], top = make('div', 'block-top');
      top.append(make('span', '', tile.chart));
      chart.replaceChildren(top, drawChart({ kind: 'line', title: tile.chart, unit: tile.unit, points: points(tile) }).firstChild);
    }
    tiles.append(...cells);
    tiles.setAttribute('role', 'group');
    tiles.setAttribute('aria-label', 'Co pokazać na wykresie');
    pick(picked);

    const from = new Date(Number(start)), late = start && days[0].day < from.toLocaleDateString('sv', { timeZone: 'Europe/Warsaw' });
    const note = make('p', 'stats-note', `Dzisiejszy limit AI: ${today.used} z ${today.max} odpowiedzi.${start ? '' : ' Koszt pojawi się po pierwszej odpowiedzi AI.'}${late ? ` Koszt jest liczony od ${full.format(from)} według cennika Anthropic.` : ' Koszt jest liczony według cennika Anthropic.'}`);

    const line = make('h3', '', 'Kciuk w dół'), thumbs = make('p', 'thumbs');
    for (const [icon, n, name] of [['up', up, 'w górę'], ['down', down, 'w dół']]) {
      const s = make('span');
      s.innerHTML = ICONS[icon];
      s.append(make('span', 'sr', `Kciuki ${name}: `), String(n));
      thumbs.append(s);
    }
    const top = make('div', 'stats-down');
    top.append(line, thumbs);
    const list = make('div', 'bad');
    list.append(...bad.map(r => {
      const b = Object.assign(make('button'), { type: 'button', onclick() { dialog.close(); onOpen({ id: r.id, title: r.title }, r.n); } });
      if (r.question) b.append(make('span', 'bad-question', r.question));
      b.append(make('span', 'bad-answer', plain(r.answer)), make('small', '', `${r.ai ? 'AI' : 'Ty'}, ${when(r.at)}`));
      return b;
    }));
    if (!bad.length) list.append(make('p', 'hint', 'Nikt jeszcze nie dał kciuka w dół.'));
    view.replaceChildren(tiles, chart, note, top, list);
  }
  load(7);
}
