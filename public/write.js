import { glyph, warm, wordInk } from './pen.js';
import { still } from './motion.js';

// Efekt pisania na żywo: gotowa treść pojawia się kreska po kresce.

const letters = word => (Intl.Segmenter ? Array.from(new Intl.Segmenter('pl').segment(word), x => x.segment) : [...word]);

const fontOf = s => `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
// Części, które pojawiają się dopiero, gdy pióro do nich dojdzie
const PARTS = 'p, li, h3, blockquote, .snippet, pre, code, mark, tr, .bar-row, figcaption, .block-top, .plot';

/** Gdy ktoś czeka na odpowiedź, szykujemy litery, żeby pisanie ruszyło od razu. box: miejsce, w którym będzie odpowiedź. */
export function prepare(box) {
  if (still()) return;
  const probe = Object.assign(document.createElement('article'), { className: 'answer', hidden: true, innerHTML: '<div class="body"></div>' });
  box.append(probe);
  const style = getComputedStyle(probe.firstChild);
  warm(fontOf(style), style.color, 'aeiozntrswcykdpmujlłbgęhąóżśćfńź.,?!:-TNJKPSWZMCDABOGLRUIŻ0123456789');
  probe.remove();
}

/** Kolumny tabeli trzymają docelową szerokość, więc nic nie skacze, gdy przybywa słów. Zwraca funkcję, która je zwalnia. */
function steady(table) {
  const cells = [...(table.rows[0]?.cells ?? [])], widths = cells.map(c => c.getBoundingClientRect().width);
  cells.forEach((c, i) => { c.style.width = `${widths[i]}px`; });
  table.style.cssText = `table-layout: fixed; width: ${widths.reduce((a, b) => a + b, 0)}px`;
  return () => { table.style.cssText = ''; for (const c of cells) c.style.width = ''; };
}

/** Pisze gotową treść odręcznie: kreska po kresce, kilka liter naraz. slow: ile ms na literę. Zwraca { done, stop }. */
export function write(body, after, onStep, slow = 15) {
  if (still()) return { done: Promise.resolve(after), stop() {} };
  const blocks = [...body.querySelectorAll(PARTS)];
  const tables = [...body.querySelectorAll('table')].map(steady);
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, n => (n.parentElement.closest('svg, button, .sr') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
  const parts = [];
  while (walker.nextNode()) parts.push({ node: walker.currentNode, text: walker.currentNode.data });
  const total = parts.reduce((n, p) => n + p.text.length, 0);
  const pace = Math.min(slow, 12000 / total); // co tyle ms zaczyna się kolejna litera; długa odpowiedź trwa najwyżej ok. 12 s
  for (const p of parts) p.node.data = '';
  for (const b of blocks) b.hidden = true;

  let stopped = false, wake = null;
  const frame = () => new Promise(r => { wake = r; requestAnimationFrame(r); });
  const show = node => { for (let b = node.parentElement; b && b !== body; b = b.parentElement) b.hidden = false; };

  async function run() {
    await after;
    // Plan: które słowo kiedy się zaczyna
    const plan = [];
    let at = 0;
    for (const { node, text } of parts) {
      const style = getComputedStyle(node.parentElement);
      const look = { font: fontOf(style), color: style.color, thick: Number.parseFloat(style.webkitTextStrokeWidth) || 0, baseline: null };
      await document.fonts.load(look.font, text).catch(() => {});
      for (const chunk of text.match(/\s+|\S{1,14}/g) ?? []) {
        const chars = chunk.trim() ? letters(chunk) : null;
        plan.push({ node, chunk, chars, look, at });
        at += (chars ? chars.length : 1) * pace;
      }
    }
    // Przygotowanie liter z góry, po trochu, żeby nic nie przycięło
    let since = performance.now();
    for (const { chars, look } of plan) for (const ch of chars ?? []) {
      if (stopped) return;
      glyph(look, ch);
      if (performance.now() - since > 9) { await frame(); since = performance.now(); }
    }
    const start = performance.now();
    let next = 0, active = [];
    while (!stopped && (next < plan.length || active.length)) {
      const t = performance.now() - start;
      let added = false;
      for (; next < plan.length && plan[next].at <= t; next++) {
        const { node, chunk, chars, look, at: begin } = plan[next];
        show(node);
        const span = document.createElement('span');
        span.className = chars ? 'inked' : 'space';
        span.textContent = chunk;
        node.before(span);
        added = true;
        if (!chars) continue;
        if (look.baseline === null) {
          const probe = document.createElement('b');
          probe.className = 'probe';
          span.append(probe);
          look.baseline = probe.getBoundingClientRect().bottom - span.getBoundingClientRect().top;
          probe.remove();
        }
        active.push({ span, begin, draw: wordInk(span, chars, look, pace) });
      }
      if (added) onStep();
      active = active.filter(({ span, begin, draw }) => {
        if (!draw(t - begin)) return true;
        span.querySelector('canvas').remove();
        span.classList.add('dry');
        return false;
      });
      await frame();
    }
  }
  const done = run().catch(console.error).then(() => {
    for (const span of body.querySelectorAll('.inked, .space')) span.remove();
    for (const { node, text } of parts) node.data = text;
    for (const b of blocks) b.hidden = false;
    for (const free of tables) free();
  });
  return { done, stop() { stopped = true; wake?.(); } };
}
