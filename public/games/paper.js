// Kartka do gry: kreski powstają na niej na żywo, tym samym pisakiem co rysunki. Gracz pisze na czarno, Vena na czerwono.
import { INK, RED, inkStroke, trace } from '../drawing.js';
import { make } from '../shared.js';
import { still } from '../motion.js';

export { INK, RED };
export const GRAY = '#cdc7b9'; // plansza
export const COLOR = { you: INK, vena: RED };

const rnd = a => (Math.random() * 2 - 1) * a;
const n = v => v.toFixed(1);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

// Kształty rysowane ręką: za każdym razem wychodzą trochę inaczej
export function line(x1, y1, x2, y2, bend = .02) {
  const long = Math.hypot(x2 - x1, y2 - y1), b = rnd(long * bend);
  return `M${n(x1)} ${n(y1)}Q${n((x1 + x2) / 2 - (y2 - y1) / long * b)} ${n((y1 + y2) / 2 + (x2 - x1) / long * b)} ${n(x2)} ${n(y2)}`;
}
export function cross(x, y, r) {
  const p = v => v + rnd(r * .12);
  return line(p(x - r), p(y - r), p(x + r), p(y + r), .06) + line(p(x + r), p(y - r), p(x - r), p(y + r), .06);
}
/** Miękka linia przez punkty. */
function through(points) {
  let d = `M${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b] = points[i], [c, e] = points[i + 1], last = i === points.length - 2;
    d += `Q${n(a)} ${n(b)} ${n(last ? c : (a + c) / 2)} ${n(last ? e : (b + e) / 2)}`;
  }
  return d;
}
/** Kółko jak w logo: od prawej góry w lewo, koniec lekko mija początek. */
export function ring(x, y, r) {
  const from = -1 + rnd(.3), turn = Math.PI * 2 + .3, phase = rnd(3), count = 16;
  return through(Array.from({ length: count + 1 }, (_, i) => {
    const t = from - turn * i / count, k = r * (1 + .045 * Math.sin(2 * t + phase) + .07 * (i / count - .5));
    return [x + k * Math.cos(t), y + k * Math.sin(t)];
  }));
}
/** Zamalowane kółko: spirala od środka. */
export function spiral(x, y, r, gap = 3.200) {
  const turns = r / gap, count = Math.ceil(turns * 10), from = rnd(3);
  return through(Array.from({ length: count + 1 }, (_, i) => { const t = i / count; return [x + r * t * Math.cos(from + turns * t * Math.PI * 2), y + r * t * Math.sin(from + turns * t * Math.PI * 2)]; }));
}
/** Zakreskowane pole: zygzak jedną kreską, na ukos. */
export function hatch(x, y, w, h, gap = 6) {
  const points = [], steps = Math.round((w + h) / gap);
  for (let i = 1; i < steps; i++) {
    const s = i * gap, top = [x + Math.min(s, w), y + Math.max(0, s - w)], low = [x + Math.max(0, s - h), y + Math.min(s, h)];
    points.push(...(i % 2 ? [low, top] : [top, low]));
  }
  return points.map(([a, b], i) => `${i ? 'L' : 'M'}${n(a + rnd(.6))} ${n(b + rnd(.6))}`).join('');
}
/** To samo w kółku. */
export function hatchRound(x, y, r) {
  const points = [-.72, -.24, .24, .72].flatMap((t, i) => {
    const w = r * Math.sqrt(1 - t * t), turn = ([a, b]) => [x + (a + b) * .707, y + (b - a) * .707], ends = [turn([-w, t * r]), turn([w, t * r])];
    return i % 2 ? ends.reverse() : ends;
  });
  return points.map(([a, b], i) => `${i ? 'L' : 'M'}${n(a)} ${n(b)}`).join('');
}
export const dot = (x, y, r = 1.600) => spiral(x, y, r, .8);

/** Zaokrąglona ramka, np. statek. */
export function pill(x, y, w, h, r) {
  const j = v => n(v + rnd(.7)), [a, b, c, d] = [x, y, x + w, y + h];
  return `M${j(c - r)} ${j(b)}L${j(a + r)} ${j(b)}Q${n(a)} ${n(b)} ${j(a)} ${j(b + r)}L${j(a)} ${j(d - r)}Q${n(a)} ${n(d)} ${j(a + r)} ${j(d)}L${j(c - r)} ${j(d)}Q${n(c)} ${n(d)} ${j(c)} ${j(d - r)}L${j(c)} ${j(b + r)}Q${n(c)} ${n(b)} ${n(c - r - 2)} ${j(b + .6)}`;
}
export const roadOf = d => { ruler.setAttribute('d', d); return ruler.getTotalLength(); };

/** Kartka w × h jednostek. Szerokość 200 wygląda tak samo jak rysunek w czacie. */
export function paper(w, h, label) {
  const el = make('div', 'paper'), canvas = el.appendChild(make('canvas')), strokes = [], active = new Set();
  let scale = 0, thick = 0, running = false;
  el.style.setProperty('--ratio', w / h);
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', label);

  function ink(s, to) {
    if (scale) {
      const c = canvas.getContext('2d');
      c.lineCap = c.lineJoin = 'round';
      c.strokeStyle = s.color;
      let at = 0;
      for (const { long, points } of s.lines) {
        if (to > at && s.done < at + long) inkStroke(c, points, Math.max(0, s.done - at), to - at, { scale, thick: thick * s.thick });
        at += long + GAP;
      }
    }
    s.done = to;
  }
  function repaint() {
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    for (const s of strokes) { const to = s.done; s.done = 0; ink(s, to); }
  }
  new ResizeObserver(() => {
    const width = el.clientWidth, dense = Math.min(3, devicePixelRatio || 1);
    if (!width || canvas.width === Math.round(width * dense)) return;
    [canvas.width, canvas.height] = [Math.round(width * dense), Math.round(width * h / w * dense)];
    scale = canvas.width / w;
    thick = Math.max(2.300, Math.min(4.200, width / 105)) * dense;
    repaint();
  }).observe(el);

  function tick(now) {
    running = false;
    if (!el.isConnected) return;
    for (const s of active) {
      const t = Math.min(1, Math.max(0, (now - s.start) / s.time));
      if (t > 0) ink(s, s.road * (1 - (1 - t) ** 1.400)); // pisak rusza od razu, a na końcu lekko zwalnia
      if (t === 1) { active.delete(s); s.finish(); }
    }
    if (active.size) go();
  }
  function go() { if (!running) { running = true; requestAnimationFrame(tick); } }

  return {
    el,
    /** Rysuje ścieżkę SVG na żywo i czeka do końca. time: ile ms ma trwać, wait: po ilu ms zacząć, thick: grubość, tag: nazwa do usuwania. */
    pen(d, { color = INK, thick = 1, wait = 0, time, tag } = {}) {
      const lines = d.match(/M[^M]+/g).map(part => {
        ruler.setAttribute('d', part);
        return trace({ d: part, from: 0, to: ruler.getTotalLength() }, Math.random() * 90);
      });
      const road = lines.reduce((sum, l) => sum + l.long + GAP, -GAP);
      const s = { lines, road, color, thick, tag, done: 0 };
      strokes.push(s);
      if (still()) { ink(s, road); return Promise.resolve(); }
      return new Promise(finish => {
        Object.assign(s, { finish, start: performance.now() + wait, time: time ?? Math.min(900, 90 + road * 2.600) });
        active.add(s);
        go();
      });
    },
    /** Zaczęte kreski kończą się prawie od razu. */
    hurry() {
      const now = performance.now();
      for (const s of active) { const t = Math.min(1, Math.max(0, (now - s.start) / s.time)); s.time = 260; s.start = now - t * 260; }
    },
    erase(tag) {
      for (const s of strokes.filter(s => s.tag === tag)) { strokes.splice(strokes.indexOf(s), 1); active.delete(s); }
      repaint();
    },
    /** Niewidzialny przycisk nad kawałkiem kartki. ghost: ścieżka, która blado podpowiada ruch pod kursorem. */
    spot(x, y, sw, sh, name, onClick, ghost) {
      const b = make('button', 'spot');
      b.type = 'button';
      b.setAttribute('aria-label', name);
      Object.assign(b.style, { left: `${x / w * 100}%`, top: `${y / h * 100}%`, width: `${sw / w * 100}%`, height: `${sh / h * 100}%` });
      if (ghost) b.innerHTML = `<svg viewBox="${x} ${y} ${sw} ${sh}" aria-hidden="true"><path d="${ghost}"/></svg>`;
      b.onclick = onClick;
      el.append(b);
      return b;
    },
  };
}
const GAP = 6; // odrywanie pisaka między kreskami
const ruler = document.createElementNS('http://www.w3.org/2000/svg', 'path');

/** Strzałki na klawiaturze przenoszą na najbliższe pole w tę stronę. */
export function arrowKeys(box) {
  box.addEventListener('keydown', e => {
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!way || !e.target.matches('.spot')) return;
    e.preventDefault();
    const mid = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, [x, y] = mid(e.target);
    let best = null, least = Infinity;
    for (const b of e.target.parentElement.querySelectorAll('.spot')) {
      const [a, c] = mid(b), along = (a - x) * way[0] + (c - y) * way[1], aside = Math.abs((a - x) * way[1]) + Math.abs((c - y) * way[0]);
      if (along > 4 && along + aside * 2 < least) { least = along + aside * 2; best = b; }
    }
    best?.focus();
  });
}
