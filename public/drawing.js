// Rysunek od AI: kreski powstają po kolei, jak czerwonym pisakiem. Lekko drżą i mają zmienną grubość, tak jak logo.
import { iconButton } from './icons.js';
import { measure } from './pen.js';
import { still } from './motion.js';

const RED = '#f5090f', INK = '#23211e', PAPER = '#fbfaf7';
const PAD = 7; // margines wokół rysunku, w jednostkach kartki 200 × 150
const LABEL = 8.500; // wysokość podpisu w tych samych jednostkach
const STEP = 1.100; // co tyle jednostek liczymy punkt kreski
const fontOf = size => `${size}px ${getComputedStyle(document.body).fontFamily}`;
const ruler = document.createElementNS('http://www.w3.org/2000/svg', 'path');
const tester = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const GRID = 2; // tyle punktów na jednostkę ma obrys używany do zasłaniania

/** Jedna rzecz na rysunku (np. cały kot): jej pociągnięcia pisaka i punkty na nich. */
function thing(path) {
  const lines = (path.match(/M[^M]+/g) ?? []).map(d => {
    ruler.setAttribute('d', d);
    const long = ruler.getTotalLength(), n = Math.max(2, Math.ceil(long / STEP));
    return long && { d, long, spots: Array.from({ length: n + 1 }, (_, i) => ruler.getPointAtLength(long * i / n)) };
  }).filter(Boolean);
  const all = lines.flatMap(l => l.spots), xs = all.map(p => p.x), ys = all.map(p => p.y);
  return { lines, left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Sylwetka rzeczy: covers(x, y) mówi, czy zasłania ten punkt. Małe przerwy w konturze się zamykają. Linie bez wnętrza nic nie zasłaniają. */
function outline({ lines, left, right, top, bottom }) {
  const size = Math.max(right - left, bottom - top), close = lines.length > 1 ? Math.min(12, size * .11) : 1.500, pad = close + 2;
  const w = Math.ceil((right - left + 2 * pad) * GRID), h = Math.ceil((bottom - top + 2 * pad) * GRID), c = tester;
  if (size < 6 || w * h > 4e6) return null;
  [c.canvas.width, c.canvas.height] = [w, h];
  c.setTransform(GRID, 0, 0, GRID, (pad - left) * GRID, (pad - top) * GRID);
  c.lineWidth = close;
  c.lineCap = c.lineJoin = 'round';
  c.stroke(new Path2D(lines.map(l => l.d).join('')));
  const px = c.getImageData(0, 0, w, h).data, far = new Float32Array(w * h).fill(1e6), todo = [0];
  far[0] = 0;
  while (todo.length) { // wszystko, do czego da się dojść z zewnątrz, nie jest sylwetką
    const i = todo.pop(), x = i % w;
    for (const j of [x && i - 1, x < w - 1 && i + 1, i >= w && i - w, i < w * (h - 1) && i + w]) if (j && far[j] && px[j * 4 + 3] < 128) { far[j] = 0; todo.push(j); }
  }
  // Odległość od zewnątrz, w dwóch przejściach; cofa pogrubienie, którym zamknęły się przerwy
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x) far[i] = Math.min(far[i], far[i - 1] + 1); if (y) far[i] = Math.min(far[i], far[i - w] + 1, x ? far[i - w - 1] + 1.400 : 1e6, x < w - 1 ? far[i - w + 1] + 1.400 : 1e6); }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (x < w - 1) far[i] = Math.min(far[i], far[i + 1] + 1); if (y < h - 1) far[i] = Math.min(far[i], far[i + w] + 1, x ? far[i + w - 1] + 1.400 : 1e6, x < w - 1 ? far[i + w + 1] + 1.400 : 1e6); }
  const inside = (close / 2 + 1.100) * GRID;
  return (x, y) => { const i = Math.round((x - left + pad) * GRID), j = Math.round((y - top + pad) * GRID); return i >= 0 && j >= 0 && i < w && j < h && far[j * w + i] > inside; };
}

/** To, co narysowane później, jest bliżej i zasłania resztę. Zwraca widoczne kawałki kresek: { d, from, to }. */
function visible(things) {
  const covers = things.map(outline);
  return things.flatMap((t, i) => {
    const count = t.lines.reduce((n, l) => n + l.spots.length, 0);
    // Rzecz, która zniknęłaby prawie cała, zostaje widoczna (np. oko narysowane przed głową)
    const above = covers.slice(i + 1).filter(f => f && t.lines.reduce((n, l) => n + l.spots.filter(p => f(p.x, p.y)).length, 0) < count * .8);
    return t.lines.flatMap(({ d, long, spots }) => {
      const runs = [], n = spots.length - 1;
      let open = false;
      spots.forEach((p, k) => {
        const on = !above.some(f => f(p.x, p.y)), at = long * k / n;
        if (on && open) runs.at(-1).to = at; else if (on) runs.push({ d, from: at, to: at });
        open = on;
      });
      return runs.filter(r => r.to - r.from > Math.min(long, 3) * .9);
    });
  });
}

/** Punkty kawałka kreski z drżeniem ręki i grubością w każdym miejscu. */
function trace({ d, from, to }, index) {
  ruler.setAttribute('d', d);
  const long = to - from, dot = (d.match(/A/g) ?? []).length > 5; // zamalowana kropka: bez drżenia
  const n = Math.max(2, Math.ceil(long / STEP)), shake = dot ? 0 : Math.min(.55, long / 60), a = index * 2.400, b = index * 4.100;
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const s = long * i / n, p = ruler.getPointAtLength(from + s);
    return { s, x: p.x + shake * (Math.sin(s / 15 + a) + .35 * Math.sin(s / 5.500 + b)), y: p.y + shake * (Math.sin(s / 13 + b) + .35 * Math.sin(s / 6 + a)) };
  });
  points.forEach((p, i) => {
    const q = points[Math.min(n, i + 1)], o = points[Math.max(0, i - 1)], turn = Math.atan2(q.y - o.y, q.x - o.x);
    const end = Math.min(1, .5 + Math.min(p.s, long - p.s) / 9); // kreska zaczyna i kończy się cieniej
    p.w = (.76 + .44 * Math.abs(Math.sin(turn + .7))) * (long < 4 || dot ? 1 : end);
  });
  return { long, points };
}

const toBlob = canvas => new Promise(done => canvas.toBlob(done, 'image/png'));
async function save(title, canvas) {
  const file = new File([await toBlob(canvas)], `${title.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'Rysunek'}.png`, { type: 'image/png' });
  if (matchMedia('(hover: none)').matches && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  Object.assign(document.createElement('a'), { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Zwraca ramkę z rysunkiem. Jej ink() rysuje go na żywo: { done, stop }. */
/** Podpis, który wszedłby na kreski albo na inny podpis, przesuwa się w najbliższe wolne miejsce. */
function settle(labels, half, dots) {
  const placed = [], big = 1.200; // na wąskim ekranie litery są większe niż LABEL
  const free = (x, y, w) => !dots.some(p => Math.abs(p.x - x) < w * big + 2 && Math.abs(p.y - y) < LABEL * big * .6)
    && !placed.some(o => Math.abs(o.x - x) < (w + o.w) * big + 2 && Math.abs(o.y - y) < LABEL * big);
  labels.forEach((l, i) => {
    let best = l;
    search: for (let far = 0; far <= 48; far += 3) for (let k = 0; k < (far ? 16 : 1); k++) {
      const x = l.x + far * Math.cos(k * Math.PI / 8), y = l.y + far * Math.sin(k * Math.PI / 8);
      if (free(x, y, half[i])) { best = { ...l, x, y }; break search; }
    }
    placed.push({ ...best, w: half[i] });
  });
  return placed;
}

export function drawing({ title, shapes = [], strokes, labels: words = [] }) {
  const box = document.createElement('figure'), canvas = document.createElement('canvas'), foot = document.createElement('figcaption');
  const lines = visible(strokes.map(thing).filter(t => t.lines.length)).map(trace), dots = lines.flatMap(l => l.points);
  const half = words.map(l => measure(fontOf(100), l.text).width / 200 * LABEL), labels = settle(words, half, dots);
  const xs = [...dots.map(p => p.x), ...labels.flatMap((l, i) => [l.x - half[i], l.x + half[i]])], ys = [...dots.map(p => p.y), ...labels.flatMap(l => [l.y - LABEL / 2, l.y + LABEL / 2])];
  const left = Math.min(...xs) - PAD, top = Math.min(...ys) - PAD, wide = Math.max(40, Math.max(...xs) + PAD - left), high = Math.max(30, Math.max(...ys) + PAD - top);
  box.style.setProperty('--shape', (wide / high).toFixed(3));
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Rysunek${title ? `: ${title}` : ''}${labels.length ? `. Podpisy: ${labels.map(l => l.text).join(', ')}` : ''}`);

  /** Maluje na płótnie szerokości width (w pikselach ekranu). part: jaka część całej drogi pisaka jest już za nami. */
  const road = lines.reduce((n, l) => n + l.long + 7, 0);
  function paint(on, width, dense, part = 1) {
    on.width = Math.round(width * dense);
    on.height = Math.round(width * high / wide * dense);
    const c = on.getContext('2d'), scale = on.width / wide, thick = Math.max(2.300, Math.min(4.200, width / 105)) * dense;
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = RED;
    let way = road * part;
    for (const { long, points } of lines) {
      if (way <= 0) break;
      for (let i = 1; i < points.length && points[i - 1].s < way; i++) {
        const p = points[i - 1], q = points[i], k = Math.min(1, (way - p.s) / (q.s - p.s || 1));
        c.lineWidth = (p.w + q.w) / 2 * thick;
        c.beginPath();
        c.moveTo((p.x - left) * scale, (p.y - top) * scale);
        c.lineTo((p.x + (q.x - p.x) * k - left) * scale, (p.y + (q.y - p.y) * k - top) * scale);
        c.stroke();
      }
      way -= long + 7;
    }
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = fontOf(Math.max(LABEL * scale, 13 * dense));
    c.globalAlpha = Math.max(0, Math.min(1, (part - .9) * 10)); // podpisy na koniec
    for (const l of labels) c.fillText(l.text, (l.x - left) * scale, (l.y - top) * scale);
    c.globalAlpha = 1;
  }

  let part = 1;
  const draw = () => { if (canvas.clientWidth) paint(canvas, canvas.clientWidth, Math.min(3, devicePixelRatio || 1), part); };
  let seen = 0;
  new ResizeObserver(() => { if (canvas.clientWidth !== seen) { seen = canvas.clientWidth; draw(); } }).observe(canvas);
  document.fonts.ready.then(draw);

  box.ink = () => {
    if (still()) return { done: Promise.resolve(), stop() {} };
    const time = Math.min(6500, 700 + road * 3.200), start = performance.now();
    let stopped = false;
    part = 0;
    const done = new Promise(finish => {
      const step = now => {
        const t = stopped || !box.isConnected ? 1 : Math.min(1, Math.max(0, now - start) / time);
        part = t;
        draw();
        if (t < 1) requestAnimationFrame(step); else finish();
      };
      requestAnimationFrame(step);
    });
    return { done, stop() { stopped = true; } };
  };
  const name = Object.assign(document.createElement('span'), { textContent: title || 'Rysunek' });
  if (shapes.some(s => /^emoji/i.test(s))) { // gotowe kontury są z OpenMoji, a licencja wymaga podpisu
    name.append(' · ', Object.assign(document.createElement('a'), { href: 'https://openmoji.org', target: '_blank', rel: 'noopener noreferrer', textContent: 'OpenMoji', title: 'Kontury z OpenMoji, licencja CC BY-SA 4.0' }));
  }
  foot.append(name, iconButton('tool', 'Zapisz rysunek', 'save', () => {
    const big = document.createElement('canvas'), out = document.createElement('canvas');
    paint(big, 700, 2);
    [out.width, out.height] = [big.width, big.height];
    const c = out.getContext('2d');
    c.fillStyle = PAPER;
    c.fillRect(0, 0, out.width, out.height);
    c.drawImage(big, 0, 0);
    save(title, out);
  }));
  box.append(canvas, foot);
  return box;
}
