// Wykres z kilku liczb: poziome słupki albo linia. Jedna seria, więc jeden kolor i bez legendy.
import { move, still } from './motion.js';
import { measure } from './pen.js';

const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', ...(text !== undefined && { textContent: text }) });
const big = new Intl.NumberFormat('pl', { maximumFractionDigits: 2, useGrouping: 'always' }), small = new Intl.NumberFormat('pl', { maximumSignificantDigits: 2 });
const number = { format: n => (Math.abs(n) < 1 ? small : big).format(n) }; // 0,0042 nie może zamienić się w 0
/** Liczba z jednostką: „12,5 zł”, ale „40%”. */
export const amount = (value, unit = '') => number.format(value) + (unit && (unit === '%' ? '' : '\u00a0') + unit);

function bars({ points, unit }) {
  const box = make('div', 'bars'), values = points.map(p => p[1]);
  const em = texts => { const font = `100px ${getComputedStyle(document.body).fontFamily}`; return Math.max(...texts.map(t => measure(font, t).width)) / 100; };
  const low = Math.min(0, ...values), span = Math.max(0, ...values) - low || 1;
  // Podpisy i liczby zajmują tylko tyle, ile najdłuższe z nich; resztę dostają słupki
  box.style.setProperty('--label', `${(em(points.map(p => p[0])) + .1).toFixed(2)}em`);
  box.style.setProperty('--value', `${(em(values.map(v => amount(v, unit))) + .1).toFixed(2)}em`);
  if (low < 0) box.style.setProperty('--zero', `${-low / span * 100}%`);
  for (const [label, value] of points) {
    const row = make('div', 'bar-row'), track = make('div', 'track'), fill = make('i', value < 0 ? 'minus' : '');
    fill.style.cssText = `left: ${(Math.min(0, value) - low) / span * 100}%; width: ${Math.abs(value) / span * 100}%`;
    track.append(fill);
    row.append(make('span', '', label), track, make('b', '', amount(value, unit)));
    box.append(row);
  }
  return box;
}

/** Okrągłe wartości osi, najwyżej 5. */
function ticks(values) {
  let low = Math.min(...values), high = Math.max(...values);
  if (!low && !high) return [0, 1];
  if (low > 0 && low < high * .6) low = 0;
  if (low === high) { low -= 1; high += 1; }
  const rough = (high - low) / 4, unit = 10 ** Math.floor(Math.log10(rough));
  const whole = values.every(Number.isInteger); // przy liczbach całkowitych oś nie ma połówek
  const step = [1, 2, 2.5, 5, 10].map(k => k * unit).find(s => s >= rough && (!whole || Number.isInteger(s))) ?? 1;
  const from = Math.floor(low / step), to = Math.ceil(high / step);
  return Array.from({ length: to - from + 1 }, (_, i) => Number(((from + i) * step).toPrecision(12)));
}

const HEIGHT = 210, TOP = 26, BOTTOM = 30;
function line({ title, points, unit }) {
  const plot = make('div', 'plot'), tip = make('div', 'tip'), values = points.map(p => p[1]), axis = ticks(values);
  const svg = (tag, attrs, text) => {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text !== undefined) e.textContent = text;
    return e;
  };
  plot.tabIndex = 0;
  plot.setAttribute('role', 'group');
  plot.setAttribute('aria-label', `Wykres liniowy${title ? `: ${title}` : ''}. Strzałkami w lewo i w prawo przejdziesz po wartościach.`);
  tip.hidden = true;
  tip.setAttribute('role', 'status');
  const table = make('table', 'sr');
  for (const [label, value] of points) { const row = table.insertRow(); row.insertCell().textContent = label; row.insertCell().textContent = amount(value, unit); }

  let width = 0, x, y, hair, dot, at = -1;
  function draw() {
    const now = plot.clientWidth;
    if (!now || now === width) return;
    const first = !width;
    width = now;
    const font = `14px ${getComputedStyle(plot).fontFamily}`, wide = text => measure(font, text).width;
    const left = Math.ceil(Math.max(...axis.map(v => wide(number.format(v))))) + 12, right = 10;
    const low = axis[0], high = axis.at(-1);
    x = i => left + (width - left - right) * i / (points.length - 1);
    y = v => TOP + (HEIGHT - TOP - BOTTOM) * (1 - (v - low) / (high - low));
    const s = svg('svg', { width, height: HEIGHT, viewBox: `0 0 ${width} ${HEIGHT}`, 'aria-hidden': 'true' });
    for (const v of axis) {
      s.append(svg('line', { class: v === 0 || v === low ? 'base' : 'grid', x1: left, x2: width, y1: y(v), y2: y(v) }),
        svg('text', { x: left - 10, y: y(v) + 4.5, 'text-anchor': 'end' }, number.format(v)));
    }
    // Podpisy pod osią: tyle, ile się zmieści, zawsze z ostatnim
    const room = Math.max(...points.map(p => Math.min(110, wide(p[0])))) + 14;
    const every = Math.ceil(room / ((width - left - right) / (points.length - 1)));
    points.forEach(([label], i) => {
      if ((points.length - 1 - i) % every) return;
      const text = wide(label) > 110 ? `${label.slice(0, 13).trim()}…` : label, half = wide(text) / 2;
      s.append(svg('text', { x: Math.max(half, Math.min(width - half, x(i))), y: HEIGHT - 7, 'text-anchor': 'middle' }, text));
    });
    hair = svg('line', { class: 'hair', y1: TOP - 8, y2: HEIGHT - BOTTOM, visibility: 'hidden' });
    const path = svg('polyline', { class: 'path', points: points.map((p, i) => `${x(i)},${y(p[1])}`).join(' ') });
    const end = svg('circle', { class: 'dot', r: 5, cx: x(points.length - 1), cy: y(values.at(-1)) });
    const under = values.at(-1) < values.at(-2); // liczba po tej stronie, po której nie ma linii
    const last = svg('text', { class: 'last', x: width, y: y(values.at(-1)) + (under ? 22 : -12), 'text-anchor': 'end' }, amount(values.at(-1), unit));
    dot = svg('circle', { class: 'dot', r: 5, visibility: 'hidden' });
    s.append(hair, path, end, last, dot);
    plot.querySelector('svg')?.remove();
    plot.prepend(s);
    if (first && !still() && !plot.closest('.preview')) { // linia rysuje się jak piórem
      const long = path.getTotalLength();
      move(path, [{ strokeDasharray: `${long} ${long}`, strokeDashoffset: long }, { strokeDasharray: `${long} ${long}`, strokeDashoffset: 0 }], { duration: 1100, easing: 'cubic-bezier(.45, .1, .3, 1)' });
      for (const e of [end, last]) move(e, [{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: 950, fill: 'backwards' });
    }
    if (at >= 0) point(at);
  }
  function point(i) {
    at = i;
    const on = i >= 0 && Boolean(width);
    tip.hidden = !on;
    for (const e of [hair, dot]) e?.setAttribute('visibility', on ? 'visible' : 'hidden');
    plot.classList.toggle('pointing', on);
    if (!on) return;
    const [label, value] = points[i];
    hair.setAttribute('x1', x(i)); hair.setAttribute('x2', x(i));
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(value));
    tip.replaceChildren(make('b', '', amount(value, unit)), make('span', '', label));
    tip.style.left = `${Math.max(0, Math.min(width - tip.offsetWidth, x(i) - tip.offsetWidth / 2))}px`;
    const above = y(value) - tip.offsetHeight - 12;
    tip.style.top = `${above > -8 ? above : y(value) + 14}px`;
  }
  const follow = e => {
    if (!width) return;
    const from = e.clientX - plot.getBoundingClientRect().left;
    point(points.reduce((best, _, i) => (Math.abs(x(i) - from) < Math.abs(x(best) - from) ? i : best), 0));
  };
  plot.addEventListener('pointermove', follow);
  plot.addEventListener('pointerdown', follow);
  plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') point(-1); });
  plot.addEventListener('focus', () => { if (plot.matches(':focus-visible')) point(points.length - 1); });
  plot.addEventListener('blur', () => point(-1));
  plot.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    point(Math.max(0, Math.min(points.length - 1, (at < 0 ? points.length : at) + step)));
  });
  plot.append(tip, table);
  new ResizeObserver(draw).observe(plot);
  return plot;
}

export function drawChart(chart) {
  const box = make('figure');
  box.append(chart.kind === 'line' ? line(chart) : bars(chart));
  return box;
}
