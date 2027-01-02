// Zamiana tekstu odpowiedzi na akapity, listy, cytaty i kod.
// Wszystko powstaje przez textContent, więc treść nigdy nie jest traktowana jak HTML.
import { copyButton } from './icons.js';
import { SIGNS, drawSign } from './signs.js';

const TAGS = { '**': ['strong'], '*': ['em'], '***': ['strong', 'em'], '~~': ['s'], '==': ['mark'], '__': ['u'], '((': ['span'], '`': ['code'] };
// Kolejno: kod, adres, znak pisakiem {?}, ((kółko wokół słowa)) i reszta formatowania
const INLINE = new RegExp(`\`[^\`\\n]+\`|https?:\\/\\/[^\\s<>()]*[^\\s<>().,;:!?*]|\\{(?:${Object.keys(SIGNS).map(id => id.replace(/[?!]/, '\\$&')).join('|')})\\}|\\(\\((?!\\s)[^()\\n]{1,40}\\)\\)|(\\*\\*\\*|\\*\\*|~~|==|__|\\*)(?!\\s)((?:(?!\\1)[^\\n])+)\\1`, 'g');
const RING = '<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M61 3.500C38 .8 8 4 2.800 17 -1.500 30 22 38 50 38 80 38 99 31 97.500 18.500 96 6 66 1.500 33 5"/></svg>';
/** Znak trzyma się słowa, przy którym stoi, więc nie zostaje sam na początku linii. */
function withWord(el, sign) {
  const keep = Object.assign(document.createElement('span'), { className: 'keep' }), last = el.lastChild;
  if (last?.nodeType === 3) {
    const end = last.data.match(/\S{0,25}\s?$/)[0], rest = last.data.slice(0, last.data.length - end.length), before = last.previousSibling;
    last.remove();
    if (rest) el.append(rest);
    else if (before && !end.trim() && before.textContent.length < 26) keep.append(before);
    keep.append(end);
  }
  keep.append(sign);
  el.append(keep);
}
const inWord = char => /[\p{L}\p{N}]/u.test(char ?? '');

/** Dzieli linię na kawałki: { text }, { link, text }, { sign, text } (znak pisakiem) albo { mark, text }, gdzie mark to znak formatowania. */
export function pieces(line) {
  const found = [], rule = new RegExp(INLINE);
  let from = 0;
  const plainTo = to => { if (to > from) found.push({ text: line.slice(from, to) }); };
  for (let m; (m = rule.exec(line));) {
    const [all, mark, inner] = m, end = m.index + all.length;
    // „2*3*4” albo „a * b” to nie kursywa
    if (mark && (/\s$/.test(inner) || (['*', '__'].includes(mark) && (inWord(line[m.index - 1]) || inWord(line[end]))))) { rule.lastIndex = m.index + mark.length; continue; }
    plainTo(m.index);
    found.push(mark ? { mark, text: inner } : all[0] === '`' ? { mark: '`', text: all.slice(1, -1) } : all[0] === '{' ? { sign: all.slice(1, -1), text: all }
      : all[0] === '(' ? { mark: '((', text: all.slice(2, -2) } : { link: all, text: all });
    from = end;
  }
  plainTo(line.length);
  return found;
}

export function inline(el, text) {
  for (const { mark, link, sign, text: inner } of pieces(text)) {
    if (link) {
      el.append(Object.assign(document.createElement('a'), { href: link, target: '_blank', rel: 'noopener noreferrer', textContent: link }));
    } else if (mark) {
      let deep = el;
      for (const tag of TAGS[mark]) { const node = document.createElement(tag); deep.append(node); deep = node; }
      if (mark === '`') deep.textContent = inner; else inline(deep, inner);
      if (mark === '((') { deep.className = 'ringed'; deep.insertAdjacentHTML('beforeend', RING); }
    } else if (sign) withWord(el, drawSign(sign));
    else el.append(inner);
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

const flat = line => pieces(line).map(p => (p.sign ? SIGNS[p.sign].plain : p.mark && p.mark !== '`' ? flat(p.text) : p.text)).join('');
/** Ta sama treść bez znaków formatowania: do kopiowania, czytania na głos i listy rozmów. */
export function plain(text) {
  let code = false;
  return text.replace(/\r/g, '').split('\n').flatMap(line => {
    if (FENCE.test(line)) { code = !code; return []; }
    if (code) return [line];
    return [flat(line.replace(HEAD, '$1').replace(QUOTE, '$1').replace(/^(\s*[-*•]\s+)\[[ x]\]\s+/i, '$1'))];
  }).join('\n').trim();
}
