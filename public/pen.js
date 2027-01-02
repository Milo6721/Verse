// Pismo odręczne: z kształtu litery wyznaczamy linię, po której idzie pióro, i odsłaniamy literę wzdłuż tej linii.
// Działa dla każdej czcionki i każdego znaku, bo litera jest odczytywana z obrazka narysowanego przez przeglądarkę.
const FRAMES = 20; // tyle etapów rysowania ma jedna litera
const SCALE = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)));
const cache = new Map();
const ROOM = 60e6; // najwyżej tyle bajtów obrazków liter naraz
let used = 0;
const around = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, w), height: Math.max(1, h) });
const ruler = sheet(1, 1).getContext('2d');
export function measure(font, text) { ruler.font = font; return ruler.measureText(text); }

/** Ścienianie do linii o grubości 1 piksela (metoda Zhanga i Suena). */
function thin(ink, w, h) {
  const px = Uint8Array.from(ink), n = new Uint8Array(8);
  const near = around.map(([dx, dy]) => dy * w + dx);
  let live = [];
  for (let y = 1; y < h - 1; y++) for (let i = y * w + 1; i < y * w + w - 1; i++) if (px[i]) live.push(i);
  for (let changed = true; changed;) {
    changed = false;
    for (const pass of [0, 1]) {
      const drop = [];
      for (const i of live) {
        let sum = 0, turns = 0;
        for (let k = 0; k < 8; k++) n[k] = px[i + near[k]];
        for (let k = 0; k < 8; k++) { sum += n[k]; if (!n[k] && n[(k + 1) % 8]) turns++; }
        if (sum < 2 || sum > 6 || turns !== 1) continue;
        if (pass ? n[0] * n[2] * n[6] || n[0] * n[4] * n[6] : n[0] * n[2] * n[4] || n[2] * n[4] * n[6]) continue;
        drop.push(i);
      }
      for (const i of drop) px[i] = 0;
      if (drop.length) { changed = true; live = live.filter(i => px[i]); }
    }
  }
  return px;
}

/** Spójne kawałki linii: najpierw trzon litery, potem kropki i kreski nad nią. */
function pieces(line, w) {
  const seen = new Uint8Array(line.length), found = [];
  line.forEach((on, start) => {
    if (!on || seen[start]) return;
    const piece = [start];
    seen[start] = 1;
    for (let k = 0; k < piece.length; k++) for (const [dx, dy] of around) {
      const j = piece[k] + dy * w + dx;
      if (line[j] && !seen[j]) { seen[j] = 1; piece.push(j); }
    }
    found.push(piece);
  });
  return found.sort((a, b) => b.length - a.length);
}

/** Dzieli kawałek na pociągnięcia pióra. Najpierw długie, każde zaczęte od lewej i od góry. */
function strokes(piece, w, reach) {
  const left = new Set(piece), result = [];
  const near = i => around.map(([dx, dy]) => i + dy * w + dx).filter(j => left.has(j));
  const late = i => Math.floor(i / w) + (i % w) * .6;

  // Jedno pociągnięcie od danego punktu. Na skrzyżowaniach idzie jak najprościej.
  const follow = start => {
    const path = [start], used = new Set(path);
    let dir = [-.6, .8]; // kółka pisze się w lewo i w dół
    for (let now = start; ;) {
      const x = now % w, y = Math.floor(now / w);
      const ahead = j => {
        const dx = j % w - x, dy = Math.floor(j / w) - y, d = Math.hypot(dx, dy);
        return [(dx * dir[0] + dy * dir[1]) / d, d];
      };
      let next = -1, top = -2;
      for (const j of near(now)) { const [cos] = ahead(j); if (!used.has(j) && cos > top) { top = cos; next = j; } }
      if (next < 0) { // przejście przez kreskę narysowaną wcześniej
        let close = reach;
        for (const j of left) { if (used.has(j)) continue; const [cos, d] = ahead(j); if (cos > .75 && d < close) { close = d; next = j; } }
      }
      if (next < 0) return path;
      used.add(next);
      path.push(next);
      const back = path[Math.max(0, path.length - 7)];
      const dx = next % w - back % w, dy = Math.floor(next / w) - Math.floor(back / w), d = Math.hypot(dx, dy) || 1;
      dir = [dx / d, dy / d];
      now = next;
    }
  };
  while (left.size) {
    let starts = [...left].filter(i => near(i).length <= 1);
    if (!starts.length) starts = [[...left].reduce((m, i) => (late(i) < late(m) ? i : m))];
    let best = null, top = -Infinity;
    for (const start of starts) {
      const path = follow(start);
      if (late(path.at(-1)) < late(path[0])) path.reverse();
      const score = path.length - .4 * late(path[0]);
      if (score > top) { top = score; best = path; }
    }
    for (const i of best) left.delete(i);
    result.push(best);
  }
  const long = result.filter(p => p.length >= reach);
  return long.length ? long : result.slice(0, 1); // drobne odpryski dorysują się same
}

/** Litera pocięta na etapy rysowania. thick: grubość dodatkowego obrysu przy pogrubieniu. */
export function glyph({ font, color, thick = 0 }, char) {
  const key = `${font}|${color}|${thick}|${char}`;
  if (cache.has(key)) return cache.get(key);
  const m = measure(font, char);
  const pad = Math.ceil(Math.max(4, m.fontBoundingBoxAscent * .25)) * SCALE;
  const base = Math.ceil(Math.max(m.fontBoundingBoxAscent, m.actualBoundingBoxAscent)) * SCALE + pad;
  const w = Math.ceil(m.width * SCALE) + 2 * pad;
  const h = base + Math.ceil(Math.max(m.fontBoundingBoxDescent, m.actualBoundingBoxDescent)) * SCALE + pad;
  const c = sheet(w, h).getContext('2d', { willReadFrequently: true });
  c.scale(SCALE, SCALE);
  c.font = font; c.fillStyle = color;
  c.fillText(char, pad / SCALE, base / SCALE);
  if (thick) {
    Object.assign(c, { strokeStyle: color, lineWidth: thick, lineJoin: 'round' });
    c.strokeText(char, pad / SCALE, base / SCALE);
  }
  const image = c.getImageData(0, 0, w, h), data = image.data;

  const ink = new Uint8Array(w * h);
  let area = 0;
  for (let i = 0; i < ink.length; i++) if (data[i * 4 + 3] > 110) { ink[i] = 1; area++; }
  const line = thin(ink, w, h);
  const all = pieces(line, w);
  const width = area / Math.max(1, all.reduce((n, p) => n + p.length, 0)); // średnia grubość kreski

  // Kiedy pióro dociera do każdego piksela
  const time = new Float32Array(w * h).fill(-1), queue = [];
  let length = 0;
  for (const piece of all) for (const path of strokes(piece, w, Math.max(4, width * 1.6))) {
    path.forEach((i, k) => {
      if (k) length += i % w === path[k - 1] % w || Math.abs(i - path[k - 1]) === 1 ? 1 : 1.414;
      time[i] = length;
      queue.push(i);
    });
    length += 3 * SCALE; // oderwanie pióra
  }
  for (let k = 0; k < queue.length; k++) for (const [dx, dy] of around) {
    const j = queue[k] + dy * w + dx;
    if (j >= 0 && j < time.length && time[j] < 0 && data[j * 4 + 3]) { time[j] = time[queue[k]]; queue.push(j); }
  }

  const strip = sheet(w * FRAMES, h), out = strip.getContext('2d'), painted = new Uint8Array(FRAMES);
  const soft = Math.max(3, length * .07), size = w * h * FRAMES * 4;
  /** Maluje etap f, jeśli jeszcze go nie ma. Dzięki temu praca rozkłada się na czas pisania. */
  function stage(f) {
    if (painted[f]) return;
    painted[f] = 1;
    const reached = (f + 1) / FRAMES * (length + soft), part = new ImageData(new Uint8ClampedArray(data), w, h);
    for (let i = 0; i < time.length; i++) if (data[i * 4 + 3]) part.data[i * 4 + 3] = data[i * 4 + 3] * Math.min(1, Math.max(0, (reached - time[i]) / soft));
    out.putImageData(part, f * w, 0);
  }
  const made = { strip, stage, size, w, h, pad, base, ms: Math.min(420, 150 + length / SCALE * 5) };
  cache.set(key, made);
  used += size;
  for (const [old, g] of cache) {
    if (used <= ROOM || old === key) break;
    cache.delete(old);
    used -= g.size;
  }
  return made;
}

const idle = window.requestIdleCallback ?? (f => setTimeout(f, 40));
/** Przygotowuje litery na zapas, po jednej, w wolnych chwilach. */
export function warm(font, color, chars) {
  const queue = [...new Set(chars)];
  const next = () => {
    if (!queue.length) return;
    glyph({ font, color }, queue.shift());
    idle(next);
  };
  document.fonts.load(font, chars).catch(() => {}).then(() => idle(next));
}

/** Płótno nad jednym słowem. draw(t) rysuje stan po t ms i zwraca true, gdy słowo jest gotowe. */
export function wordInk(span, chars, look, pace) {
  const { font, baseline } = look;
  const letters = chars.map((ch, i) => ({ g: glyph(look, ch), x: measure(font, chars.slice(0, i).join('')).width }));
  const pad = Math.max(...letters.map(l => l.g.pad)), base = Math.max(...letters.map(l => l.g.base));
  const canvas = sheet(Math.ceil(measure(font, chars.join('')).width * SCALE) + 2 * pad, base + Math.max(...letters.map(l => l.g.h - l.g.base)));
  Object.assign(canvas.style, {
    left: `${-pad / SCALE}px`, top: `${baseline - base / SCALE}px`, width: `${canvas.width / SCALE}px`, height: `${canvas.height / SCALE}px`,
  });
  span.append(canvas);
  const c = canvas.getContext('2d');
  return t => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    let ready = true;
    letters.forEach(({ g, x }, i) => {
      const f = Math.min(FRAMES - 1, Math.floor((t - i * pace) / g.ms * FRAMES));
      if (f < FRAMES - 1) ready = false;
      if (f < 0) return;
      g.stage(f);
      c.drawImage(g.strip, f * g.w, 0, g.w, g.h, Math.round(x * SCALE) + pad - g.pad, base - g.base, g.w, g.h);
    });
    return ready;
  };
}
