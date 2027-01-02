// Kreski rysunku od AI. Każdy kształt zamienia się na proste ścieżki SVG z bezwzględnymi współrzędnymi,
// po jednej na pociągnięcie pisaka. Nic, czego tu nie rozpoznamy, nie trafia na stronę.
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const FAR = 2000; // dalej niż tyle nie ma już rysunku, tylko pomyłka
const LETTER = /[\s,]*([a-df-z])/iy, NUMBER = /[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/iy, FLAG = /[\s,]*([01])/y;
const round = n => Math.round(n * 10) / 10;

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

function fromPath(d) {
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

const SHAPES = {
  line: [4, (a, b, c, d) => `M${a} ${b}L${c} ${d}`],
  circle: [3, (x, y, r) => SHAPES.ellipse[1](x, y, r, r)],
  // Dwa łuki od góry w lewo, tak jak rysuje się kółko ręką
  ellipse: [4, (x, y, a, b) => `M${x} ${y - b}A${a} ${b} 0 0 0 ${x} ${y + b}A${a} ${b} 0 0 0 ${x} ${y - b}`],
  rect: [4, (x, y, w, h) => `M${x} ${y}L${x} ${y + h}L${x + w} ${y + h}L${x + w} ${y}Z`],
  // Zamalowana kropka: spirala od środka
  dot: [3, (x, y, size) => {
    const r = Math.min(Math.abs(size), 7), turns = Math.max(1, r / 1.3), steps = Math.ceil(turns * 9);
    return `M${round(x)} ${round(y)}${Array.from({ length: steps }, (_, i) => {
      const k = (i + 1) / steps, angle = k * turns * 2 * Math.PI;
      return `L${round(x + Math.cos(angle) * k * r)} ${round(y + Math.sin(angle) * k * r)}`;
    }).join('')}`;
  }],
};

/** Jeden kształt („circle 50 50 20” albo ścieżka SVG) na listę pociągnięć. Nieczytelny daje pustą listę. */
export function toStrokes(shape) {
  if (typeof shape !== 'string' || shape.length > 3000) return [];
  const name = shape.trim().match(/^[a-z]{3,}/i)?.[0].toLowerCase();
  if (!name) return fromPath(shape);
  const [count, path] = Object.hasOwn(SHAPES, name) ? SHAPES[name] : [];
  const numbers = (shape.match(/[-+]?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
  return count && numbers.length >= count ? fromPath(path(...numbers.slice(0, count))) : [];
}
