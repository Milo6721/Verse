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

/** Pisze gotową treść litera po literze, od lewej do prawej, jak długopisem. Zwraca { done, stop }. */
export function write(body, after, onStep) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return { done: Promise.resolve(after), stop() {} };
  const blocks = [...body.querySelectorAll('p, li, h3, pre')];
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const parts = [];
  while (walker.nextNode()) parts.push({ node: walker.currentNode, text: walker.currentNode.data });
  const letters = parts.reduce((n, p) => n + p.text.length, 0);
  const pace = Math.min(40, 25000 / letters); // ms na literę; długa odpowiedź pisze się najwyżej ok. 30 s
  for (const p of parts) p.node.data = '';
  for (const b of blocks) b.hidden = true;

  let stopped = false, wake = null;
  const wait = ms => (stopped ? null : new Promise(r => { wake = r; setTimeout(r, ms); }));
  const done = (async () => {
    await after;
    for (const { node, text } of parts) {
      for (let b = node.parentElement; b && b !== body; b = b.parentElement) b.hidden = false;
      for (const word of text.match(/\s+|\S+/g) ?? []) {
        if (stopped) break;
        const span = document.createElement('span');
        span.textContent = word;
        if (!word.trim()) { span.className = 'space'; node.before(span); await wait(pace); continue; }
        const ms = word.length * pace * (.85 + Math.random() * .3);
        span.className = 'word';
        span.style.animationDuration = `${ms}ms`;
        node.before(span);
        onStep();
        await wait(ms + (/[.!?:]$/.test(word) ? pace * 7 : /,$/.test(word) ? pace * 3 : 0));
      }
    }
    await wait(120);
    for (const span of body.querySelectorAll('.word, .space')) span.remove();
    for (const { node, text } of parts) node.data = text;
    for (const b of blocks) b.hidden = false;
  })();
  return { done, stop() { stopped = true; wake?.(); } };
}
