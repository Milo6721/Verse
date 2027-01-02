import { HttpError } from './common.js';
import { toStroke } from './draw.js';

// Dodatki do odpowiedzi: tabela, wykres, przyciski itd. Rysuje je public/blocks.js, a tu pilnujemy kształtu i limitów.
const MAX_COUNT = 6;
const MAX_SIZE = 60_000; // wszystkie dodatki jednej wiadomości, w znakach

const bad = (message = 'Nieprawidłowy dodatek do odpowiedzi.') => { throw new HttpError(400, message); };
function text(value, max, needed = true) {
  if (value !== undefined && typeof value !== 'string') bad();
  const t = (value ?? '').trim();
  if (t.length > max || (needed && !t)) bad();
  return t;
}
function list(value, min, max) {
  if (!Array.isArray(value) || value.length < min || value.length > max) bad();
  return value;
}
function link(value) {
  const url = URL.canParse(text(value, 1000)) ? new URL(value) : bad();
  return /^https?:$/.test(url.protocol) ? url.href : bad();
}

/** Rysunek: shapes to zapis AI (wraca do niej, gdy ktoś prosi o poprawkę), a strokes to gotowe ścieżki dla strony. */
function drawn(shapes) {
  const good = list(shapes, 1, 120).map(shape => [shape, toStroke(shape)]).filter(([, stroke]) => stroke);
  if (!good.length) bad();
  return { shapes: good.map(([shape]) => shape.trim()), strokes: good.map(([, stroke]) => stroke) };
}
const TYPES = {
  think: b => ({ text: text(b.text, 3000) }),
  draw: b => ({
    title: text(b.title, 100, false),
    ...drawn(b.shapes),
    labels: list(b.labels ?? [], 0, 14).map(l => ([l?.x, l?.y].every(n => Number.isFinite(n) && Math.abs(n) < 2000) ? { text: text(l.text, 40), x: l.x, y: l.y } : bad())),
  }),
  table: b => {
    const title = text(b.title, 100, false), rows = list(b.rows, 1, 30).map(row => list(row, 1, 8).map(cell => text(cell, 200, false)));
    return rows.every(r => r.length === rows[0].length) ? { title, rows } : bad();
  },
  chart: b => ({
    kind: b.kind === 'line' ? 'line' : 'bar',
    title: text(b.title, 100, false),
    unit: text(b.unit, 12, false),
    points: list(b.points, 2, 30).map(p => {
      const [label, value] = list(p, 2, 2);
      return Number.isFinite(value) ? [text(label, 60), value] : bad();
    }),
  }),
  ask: b => ({
    items: list(b.items, 1, 5).map(q => ({ text: text(q?.text, 300), many: q.many === true, options: list(q.options, 2, 6).map(o => text(o, 120)) })),
  }),
  choices: b => ({ items: list(b.items, 1, 6).map(item => text(item, 120)) }),
  copy: b => ({ title: text(b.title, 100, false), text: text(b.text, 6000) }),
  sources: b => ({ items: list(b.items, 1, 8).map(s => ({ url: link(s?.url), title: text(s?.title, 100, false) })) }),
};

/** Odpowiedzi na pytania admina: [[pytanie, odpowiedź], ...]. */
export const cleanAnswers = qa => list(qa, 1, 5).map(pair => { const [q, a] = list(pair, 2, 2); return [text(q, 300), text(a, 1100)]; });

/** Sprawdza dodatki z wiadomości i zostawia tylko znane pola. */
export function cleanBlocks(blocks) {
  if (blocks === undefined) return [];
  const clean = list(blocks, 0, MAX_COUNT).map(b => (Object.hasOwn(TYPES, b?.type) ? { type: b.type, ...TYPES[b.type](b) } : bad()));
  if (JSON.stringify(clean).length > MAX_SIZE) bad('Za dużo treści w jednej wiadomości. Podziel ją na dwie.');
  return clean;
}
