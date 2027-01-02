// Zamiana tekstu odpowiedzi na akapity, listy, cytaty i kod.
// Wszystko powstaje przez textContent, więc treść nigdy nie jest traktowana jak HTML.
import { copyButton } from './icons.js';

const TAGS = { '**': ['strong'], '*': ['em'], '***': ['strong', 'em'], '~~': ['s'], '==': ['mark'], '`': ['code'] };
const INLINE = /`[^`\n]+`|https?:\/\/[^\s<>()]*[^\s<>().,;:!?*]|(\*\*\*|\*\*|~~|==|\*)(?!\s)((?:(?!\1)[^\n])+)\1/g;
const inWord = char => /[\p{L}\p{N}]/u.test(char ?? '');

/** Dzieli linię na kawałki: { text }, { link, text } albo { mark, text }, gdzie mark to znak formatowania. */
export function pieces(line) {
  const found = [], rule = new RegExp(INLINE);
  let from = 0;
  const plainTo = to => { if (to > from) found.push({ text: line.slice(from, to) }); };
  for (let m; (m = rule.exec(line));) {
    const [all, mark, inner] = m, end = m.index + all.length;
    // „2*3*4” albo „a * b” to nie kursywa
    if (mark && (/\s$/.test(inner) || (mark === '*' && (inWord(line[m.index - 1]) || inWord(line[end]))))) { rule.lastIndex = m.index + mark.length; continue; }
    plainTo(m.index);
    found.push(mark ? { mark, text: inner } : all[0] === '`' ? { mark: '`', text: all.slice(1, -1) } : { link: all, text: all });
    from = end;
  }
  plainTo(line.length);
  return found;
}

export function inline(el, text) {
  for (const { mark, link, text: inner } of pieces(text)) {
    if (link) {
      el.append(Object.assign(document.createElement('a'), { href: link, target: '_blank', rel: 'noopener noreferrer', textContent: link }));
    } else if (mark) {
      let deep = el;
      for (const tag of TAGS[mark]) { const node = document.createElement(tag); deep.append(node); deep = node; }
      if (mark === '`') deep.textContent = inner; else inline(deep, inner);
    } else el.append(inner);
  }
  return el;
}

const FENCE = /^```/;
const HEAD = /^#{1,3}\s+(.*)/;
const QUOTE = /^>\s?(.*)/;
const ITEM = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)/;
const TASK = /^\[( |x)\]\s+(.*)/i;

export function render(text) {
  const out = document.createDocumentFragment();
  const add = (tag, parent = out) => { const e = document.createElement(tag); parent.append(e); return e; };
  let list = null, para = null, pre = null, quote = null;
  const write = (box, line) => {
    if (para) add('br', para); else para = add('p', box);
    inline(para, line);
  };
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (FENCE.test(line)) {
      if (pre) pre = null;
      else {
        const box = add('div'), code = add('pre', box);
        box.className = 'snippet';
        box.append(copyButton('tool', () => code.textContent));
        pre = code;
      }
      list = para = quote = null;
      continue;
    }
    if (pre) { pre.textContent += (pre.textContent ? '\n' : '') + line; continue; }
    const item = line.match(ITEM), head = line.match(HEAD), said = line.match(QUOTE);
    if (!said && quote) quote = para = null;
    if (item) {
      const tag = item[1] ? 'UL' : 'OL', task = item[1] && item[3].match(TASK);
      if (list?.tagName !== tag) {
        list = add(tag);
        if (item[2]) list.start = Number(item[2]);
      }
      const li = add('li', list);
      if (task) {
        li.className = 'task';
        const label = add('label', li);
        Object.assign(add('input', label), { type: 'checkbox', checked: task[1] !== ' ' });
        inline(add('span', label), task[2]);
      } else inline(li, item[3]);
      para = null;
    } else if (head) {
      inline(add('h3'), head[1]);
      list = para = null;
    } else if (said) {
      if (!quote) { quote = add('blockquote'); list = para = null; }
      if (said[1].trim()) write(quote, said[1]); else para = null;
    } else if (!line.trim()) list = para = null;
    else {
      list = null;
      write(out, line);
    }
  }
  return out;
}

const flat = line => pieces(line).map(p => (p.mark && p.mark !== '`' ? flat(p.text) : p.text)).join('');
/** Ta sama treść bez znaków formatowania: do kopiowania, czytania na głos i listy rozmów. */
export function plain(text) {
  let code = false;
  return text.replace(/\r/g, '').split('\n').flatMap(line => {
    if (FENCE.test(line)) { code = !code; return []; }
    if (code) return [line];
    return [flat(line.replace(HEAD, '$1').replace(QUOTE, '$1').replace(/^(\s*[-*•]\s+)\[[ x]\]\s+/i, '$1'))];
  }).join('\n').trim();
}
