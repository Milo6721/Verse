import { glyph, warm, wordInk } from './pen.js';
import { still } from './motion.js';

// Zamiana tekstu odpowiedzi na akapity, listy i kod oraz efekt pisania na żywo.
// Wszystko powstaje przez textContent, więc treść nigdy nie jest traktowana jak HTML.

function inline(el, text) {
  for (const part of text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`|https?:\/\/[^\s<>()]*[^\s<>().,;:!?])/)) {
    if (!part) continue;
    let node;
    if (/^\*\*.+\*\*$/.test(part)) { node = document.createElement('strong'); node.textContent = part.slice(2, -2); }
    else if (/^`.+`$/.test(part)) { node = document.createElement('code'); node.textContent = part.slice(1, -1); }
    else if (/^https?:\/\//.test(part)) {
      node = document.createElement('a');
      node.href = part; node.target = '_blank'; node.rel = 'noopener noreferrer'; node.textContent = part;
    } else node = document.createTextNode(part);
    el.append(node);
  }
  return el;
}

export function render(text) {
  const out = document.createDocumentFragment();
  let list = null, para = null, pre = null;
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (/^```/.test(line)) {
      if (pre) pre = null; else { pre = document.createElement('pre'); out.append(pre); }
      list = para = null;
      continue;
    }
    if (pre) { pre.textContent += (pre.textContent ? '\n' : '') + line; continue; }
    const item = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)/);
    const head = line.match(/^#{1,3}\s+(.*)/);
    if (item) {
      const tag = item[1] ? 'UL' : 'OL';
      if (list?.tagName !== tag) {
        list = document.createElement(tag);
        if (item[2]) list.start = Number(item[2]);
        out.append(list);
      }
      list.append(inline(document.createElement('li'), item[3]));
      para = null;
    } else if (head) {
      out.append(inline(document.createElement('h3'), head[1]));
      list = para = null;
    } else if (!line.trim()) list = para = null;
    else {
      list = null;
      if (para) para.append(document.createElement('br'));
      else { para = document.createElement('p'); out.append(para); }
      inline(para, line);
    }
  }
  return out;
}

const letters = word => (Intl.Segmenter ? Array.from(new Intl.Segmenter('pl').segment(word), x => x.segment) : [...word]);

const fontOf = s => `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;

/** Gdy ktoś czeka na odpowiedź, szykujemy litery, żeby pisanie ruszyło od razu. box: miejsce, w którym będzie odpowiedź. */
export function prepare(box) {
  if (still()) return;
  const probe = Object.assign(document.createElement('article'), { className: 'answer', hidden: true, innerHTML: '<div class="body"></div>' });
  box.append(probe);
  const style = getComputedStyle(probe.firstChild);
  warm(fontOf(style), style.color, 'aeiozntrswcykdpmujlłbgęhąóżśćfńź.,?!:-TNJKPSWZMCDABOGLRUIŻ0123456789');
  probe.remove();
}

/** Pisze gotową treść odręcznie: kreska po kresce, kilka liter naraz. slow: ile ms na literę. Zwraca { done, stop }. */
export function write(body, after, onStep, slow = 15) {
  if (still()) return { done: Promise.resolve(after), stop() {} };
  const blocks = [...body.querySelectorAll('p, li, h3, pre')];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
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
      const look = { font: fontOf(style), color: style.color, baseline: null };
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
      glyph(look.font, look.color, ch);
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
        active.push({ span, begin, draw: wordInk(span, chars, look.font, look.color, pace, look.baseline) });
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
  });
  return { done, stop() { stopped = true; wake?.(); } };
}
