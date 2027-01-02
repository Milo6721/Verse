// Kreski rysunku od AI. Każdy kształt zamienia się na jedną ścieżkę SVG z bezwzględnymi współrzędnymi;
// kolejne „M” w ścieżce to kolejne pociągnięcia pisaka. Nic, czego tu nie rozpoznamy, nie trafia na stronę.
import { readFileSync } from 'node:fs';

const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const FAR = 2000; // dalej niż tyle nie ma już rysunku, tylko pomyłka
const LETTER = /[\s,]*([a-df-z])/iy, NUMBER = /[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/iy, FLAG = /[\s,]*([01])/y;

/** „M10 10l5 5” na [['M', 10, 10], ['l', 5, 5]], a gdy coś się nie zgadza: null. */
function commands(d) {
  const out = [];
  let i = 0, name = '';
  const take = rule => { rule.lastIndex = i; const m = rule.exec(d); if (m) i = rule.lastIndex; return m?.[1]; };
  while (d.slice(i).trim()) {
    name = take(LETTER) ?? { M: 'L', m: 'l', Z: '', z: '' }[name] ?? name;
    const n = ARGS[name.toUpperCase()], args = [];
    if (n === undefined) return null;
    for (let k = 0; k < n; k++) {
      const value = take(name.toUpperCase() === 'A' && (k === 3 || k === 4) ? FLAG : NUMBER);
      if (value === undefined) return null;
      args.push(Number(value));
    }
    out.push([name, ...args]);
  }
  return out;
}

/** Lista pociągnięć: po jednym na każde „M”. digits: do ilu miejsc po przecinku zaokrąglać. */
export function fromPath(d, digits = 1) {
  const round = n => Number(n.toFixed(digits));
  const parts = [];
  let x = 0, y = 0, startX = 0, startY = 0, turnX = 0, turnY = 0, before = '', far = false;
  const list = commands(d);
  if (!list || !/^m/i.test(list[0]?.[0] ?? '')) return [];
  const add = (name, ...points) => {
    if (!parts.length || parts.at(-1).closed) parts.push({ d: `M${round(x)} ${round(y)}`, n: 0 });
    far ||= points.some(p => !(Math.abs(p) < FAR));
    parts.at(-1).d += name + points.map(round).join(' ');
    parts.at(-1).n++;
  };
  for (const [letter, ...v] of list) {
    const name = letter.toUpperCase(), rel = letter !== name;
    const X = n => (rel ? x + n : n), Y = n => (rel ? y + n : n);
    let to = [x, y];
    if (name === 'M') {
      [x, y] = [X(v[0]), Y(v[1])];
      [startX, startY, to] = [x, y, [x, y]];
      far ||= !(Math.abs(x) < FAR && Math.abs(y) < FAR);
      parts.push({ d: `M${round(x)} ${round(y)}`, n: 0 });
    } else if (name === 'Z') {
      if (parts.at(-1).n) parts.at(-1).d += 'Z';
      parts.at(-1).closed = true;
      to = [startX, startY];
    } else if (name === 'L' || name === 'H' || name === 'V') {
      to = [name === 'V' ? x : X(v[0]), name === 'H' ? y : Y(v.at(-1))];
      add('L', ...to);
    } else if (name === 'A') {
      to = [X(v[5]), Y(v[6])];
      add('A', Math.abs(v[0]), Math.abs(v[1]), v[2], v[3], v[4], ...to);
    } else { // krzywe; S i T zaczynają się odbiciem poprzedniego punktu
      const cubic = name === 'C' || name === 'S', smooth = name === 'S' || name === 'T';
      const same = (cubic ? 'CS' : 'QT').includes(before || ' ');
      const points = v.map((n, k) => (k % 2 ? Y(n) : X(n)));
      if (smooth) points.unshift(...(same ? [2 * x - turnX, 2 * y - turnY] : [x, y]));
      add(cubic ? 'C' : 'Q', ...points);
      [turnX, turnY] = points.slice(-4, -2);
      to = points.slice(-2);
    }
    [x, y] = to;
    before = name;
  }
  return far ? [] : parts.filter(p => p.n).map(p => p.d);
}

// Gotowe rysunki liniowe emoji (OpenMoji, CC BY-SA 4.0): { znak: [szerokość, wysokość, kreska, kreska...] }, lewy górny róg w 0 0
let library = null;
const noTone = s => s.replace(/[\u{1F3FB}-\u{1F3FF}\uFE0F]/gu, '');
function findEmoji(sign) {
  library ??= JSON.parse(readFileSync(new URL('./openmoji.json', import.meta.url), 'utf8')).emoji;
  const key = noTone(sign), first = key.split('\u200D')[0]; // bez rysunku całej sekwencji: pierwsza postać z niej
  return [key, first].filter(k => Object.hasOwn(library, k)).map(k => [k, library[k]])[0];
}
// Te rysunki patrzą w prawo, pozostałe w lewo albo na wprost
const RIGHT = new Set([...'⛷🏂🦝🐦🐧🐊🐍🐉🦕🦖🫍🐟🐠🦈🐌🐝✈🛩🛫🛬🚀', '🐦‍⬛']);
// Na tym się siedzi, a nie stoi na wierzchu: wysokość siedzenia oraz jego początek i koniec, jako część rysunku
const SEATS = { '🛋': [.7, .12, .75], '🪑': [.46, .33, 1] };
const facesRight = key => RIGHT.has(key) || key.includes('➡');

/** Punkty na rysunku, gęsto także na prostych i krzywych. */
export function spots(lines) {
  const out = [];
  for (const line of lines) {
    let x = 0, y = 0;
    for (const [, name, rest] of line.matchAll(/([MLQCD])([^MLQCZD]*)/g)) {
      const q = rest.trim().split(/ |(?<=\d)(?=-)/).map(Number);
      if (name === 'D') { out.push([q[0], q[1]]); continue; }
      const [X, Y] = q.slice(-2), steps = name === 'M' ? 0 : Math.max(2, Math.ceil(Math.hypot(X - x, Y - y) / 2));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, u = 1 - t, at = k => (name === 'L' ? u * [x, y][k] + t * q[k] : name === 'Q' ? u * u * [x, y][k] + 2 * u * t * q[k] + t * t * q[2 + k]
          : u ** 3 * [x, y][k] + 3 * u * u * t * q[k] + 3 * u * t * t * q[2 + k] + t ** 3 * q[4 + k]);
        out.push([at(0), at(1)]);
      }
      [x, y] = [X, Y];
    }
  }
  return out;
}
const span = list => [Math.min(...list), Math.max(...list)];
/** Wysokość, na której coś stanie między x = a i x = b. Pojedynczy wystający kawałek (szyja konia, komin) się nie liczy. */
function surface({ points, top }, a, b) {
  const highest = Array(8).fill(Infinity);
  for (const [x, y] of points) { const i = Math.floor((x - a) / (b - a) * 8); if (i >= 0 && i < 8) highest[i] = Math.min(highest[i], y); }
  const ys = highest.filter(Number.isFinite).sort((m, n) => m - n);
  return ys.length ? ys[Math.floor(ys.length * .4)] : top;
}
/** Jaka część rysunku ma odbicie po drugiej stronie środka. Twarze mają prawie 1. */
const EVEN = .7;
export function evenness({ points, left, right }) {
  const near = (right - left) * .035;
  return points.filter(([x, y]) => points.some(([a, b]) => Math.abs(left + right - x - a) < near && Math.abs(y - b) < near)).length / points.length;
}

/** Gdzie i jak szeroki jest czubek głowy. Na wprost: u góry na środku, a z boku: z tej strony, w którą patrzy. */
function headOf(thing) {
  const { points, left, right, top, bottom, toRight } = thing, w = right - left, h = bottom - top, mid = (left + right) / 2;
  const even = evenness(thing) > EVEN;
  if (even) {
    const [a, b] = span(points.filter(p => p[1] < top + h * .14).map(p => p[0])), wide = Math.min((b - a) * 1.250, w * .62);
    return { x: mid, y: surface(thing, mid - w * .1, mid + w * .1), wide };
  }
  const near = points.filter(([x]) => (toRight ? x > right - w * .26 : x < left + w * .26)), peak = Math.min(...near.map(p => p[1]));
  const [a, b] = span(near.filter(p => p[1] < peak + Math.min(w, h) * .14).map(p => p[0]));
  return { x: (a + b) / 2, y: peak, wide: Math.max(b - a, w * .16) * 1.150 };
}

/**
 * „emoji 🐈 20 30 120 100 w prawo”: mieści się w prostokącie, zachowuje proporcje i stoi na jego dole.
 * „emoji 🎩 na 🐈”: nakrycie głowy; miejsce i rozmiar liczą się same. „emoji 🐕 60 0 80 80 na 🛹”: stoi na górze tamtej rzeczy.
 * placed: co już jest na rysunku. Zwraca [zapis, pociągnięcia].
 */
function fromEmoji(shape, placed) {
  const [, sign, rest] = shape.match(/^emoji\s*([^\s\d]+)([\s\S]*)$/iu) ?? [], [key, drawn] = (sign && findEmoji(sign)) || [];
  if (!drawn) return [shape, []];
  const [wide, high, ...lines] = drawn, on = rest.match(/\sna\s+(?:głowie\s+)?([^\s\d]+)/iu)?.[1], base = on && placed.get(noTone(on));
  let [x, y, w, h = w] = (rest.match(/[-+]?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
  const wants = /w\s+prawo/i.test(rest) ? true : /w\s+lewo/i.test(rest) ? false : facesRight(key), flip = wants !== facesRight(key);
  let k, left, top;
  if (base && !(h > 0)) {
    const head = headOf(base);
    k = head.wide / wide;
    left = head.x - head.wide / 2;
    top = head.y - high * k * .86;
  } else {
    if (!(w > 0 && h > 0)) return [shape, []];
    k = Math.min(w / wide, h / high);
    left = x + (w - wide * k) / 2;
    const seat = base && SEATS[base.key.replace('\uFE0F', '')], size = wide * k;
    if (seat) {
      const long = base.right - base.left, [from, to] = base.flip ? [1 - seat[2], 1 - seat[1]] : seat.slice(1), a = base.left + from * long, b = base.left + to * long;
      left = size > b - a ? (a + b - size) / 2 : Math.min(Math.max(left, a), b - size);
      top = base.top + seat[0] * (base.bottom - base.top) + 1 - high * k;
    } else {
      if (base && (left + size < base.left || left > base.right)) left = (base.left + base.right - size) / 2;
      top = (base ? surface(base, left + size * .25, left + size * .75) + 1 : y + h) - high * k;
    }
  }
  const X = v => left + (flip ? wide - v : Number(v)) * k, Y = v => top + v * k;
  placed.set(noTone(sign), { key, flip, points: spots(lines).map(([a, b]) => [X(a), Y(b)]), left, right: left + wide * k, top, bottom: top + high * k, toRight: wants });
  const strokes = lines.flatMap(line => {
    let n = 0;
    if (line[0] === 'D') { const [a, b, r] = line.slice(1).split(' '); return fromPath(SHAPES.dot[1](X(a), Y(b), r * k)); } // oko, guzik
    return fromPath(line.replace(/-?[\d.]+/g, v => `${(n++ % 2 ? Y(v) : X(v)).toFixed(2)} `));
  });
  // W zapisie zostaje prawdziwy prostokąt, żeby przy poprawkach AI wiedziała, gdzie co jest
  return [on ? shape : `emoji ${sign} ${[left, top, wide * k, high * k].map(Math.round).join(' ')}${flip ? (wants ? ' w prawo' : ' w lewo') : ''}`, strokes];
}

const SHAPES = {
  // Strzałka z grotem na końcu; z sześcioma liczbami: łukiem przez punkt w środku
  arrow: [4, (a, b, c, d, e, f) => {
    const bent = f !== undefined, [x, y] = bent ? [e, f] : [c, d], from = bent ? [c, d] : [a, b], turn = Math.atan2(y - from[1], x - from[0]);
    const size = Math.max(4, Math.min(9, Math.hypot(x - a, y - b) * .3)), side = by => `${(x - size * Math.cos(turn + by)).toFixed(1)} ${(y - size * Math.sin(turn + by)).toFixed(1)}`;
    return `M${a} ${b}${bent ? `Q${c} ${d} ${x} ${y}` : `L${x} ${y}`}M${side(.5)}L${x} ${y}L${side(-.5)}`;
  }],
  line: [4, (a, b, c, d) => `M${a} ${b}L${c} ${d}`],
  circle: [3, (x, y, r) => SHAPES.ellipse[1](x, y, r, r)],
  // Dwa łuki od góry w lewo, tak jak rysuje się kółko ręką
  ellipse: [4, (x, y, a, b) => `M${x} ${y - b}A${a} ${b} 0 0 0 ${x} ${y + b}A${a} ${b} 0 0 0 ${x} ${y - b}`],
  rect: [4, (x, y, w, h) => `M${x} ${y}L${x} ${y + h}L${x + w} ${y + h}L${x + w} ${y}Z`],
  // Zamalowana kropka: gęsta spirala od środka, z półkoli
  dot: [3, (x, y, size) => {
    const r = Math.max(.7, Math.min(Math.abs(size), 9) - .9), halves = Math.max(6, Math.ceil(r / .35));
    return `M${x} ${y}${Array.from({ length: halves }, (_, i) => {
      const side = i % 2 ? -1 : 1, to = r * (i + 1) / halves, from = r * i / halves;
      return `A${(to + from) / 2} ${(to + from) / 2} 0 0 1 ${x + side * to} ${y}`;
    }).join('')}`;
  }],
};

/** Kształty rysunku („emoji 🐈 20 30 120 100”, „circle 50 50 20”, ścieżki SVG) na pary [zapis, ścieżka]. Nieczytelne odpadają. */
export function toStrokes(shapes) {
  const placed = new Map();
  return shapes.filter(s => typeof s === 'string' && s.length <= 3000).map(s => s.trim())
    .map(s => (/^emoji/i.test(s) ? fromEmoji(s, placed) : [s, read(s)])).map(([s, strokes]) => [s, strokes.join('')]).filter(([, path]) => path);
}
function read(shape) {
  const name = shape.match(/^[a-z]{3,}/i)?.[0].toLowerCase();
  if (!name) return fromPath(shape);
  const [count, path] = Object.hasOwn(SHAPES, name) ? SHAPES[name] : [];
  const numbers = (shape.match(/[-+]?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
  return count && numbers.length >= count ? fromPath(path(...numbers.slice(0, path.length))) : [];
}
