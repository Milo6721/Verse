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

/** Punkty jednej kreski z drżeniem ręki i grubością w każdym miejscu. */
function trace(d, index) {
  ruler.setAttribute('d', d);
  const long = ruler.getTotalLength();
  if (!long) return null;
  const n = Math.max(2, Math.ceil(long / STEP)), shake = Math.min(.55, long / 60), a = index * 2.400, b = index * 4.100;
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const s = long * i / n, p = ruler.getPointAtLength(s);
    return { s, x: p.x + shake * (Math.sin(s / 15 + a) + .35 * Math.sin(s / 5.500 + b)), y: p.y + shake * (Math.sin(s / 13 + b) + .35 * Math.sin(s / 6 + a)) };
  });
  points.forEach((p, i) => {
    const q = points[Math.min(n, i + 1)], o = points[Math.max(0, i - 1)], turn = Math.atan2(q.y - o.y, q.x - o.x);
    const end = Math.min(1, .5 + Math.min(p.s, long - p.s) / 9); // kreska zaczyna i kończy się cieniej
    p.w = (.76 + .44 * Math.abs(Math.sin(turn + .7))) * (long < 4 ? 1 : end);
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
export function drawing({ title, strokes, labels = [] }) {
  const box = document.createElement('figure'), canvas = document.createElement('canvas'), foot = document.createElement('figcaption');
  const lines = strokes.map(trace).filter(Boolean), dots = lines.flatMap(l => l.points);
  const half = labels.map(l => measure(fontOf(100), l.text).width / 200 * LABEL);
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
  foot.append(Object.assign(document.createElement('span'), { textContent: title || 'Rysunek' }), iconButton('tool', 'Zapisz rysunek', 'save', () => {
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
