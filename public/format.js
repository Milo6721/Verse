// Formatowanie w polu odpowiedzi: pogrubienie, listy itd. W polu od razu widać efekt.
import { pieces, render } from './text.js';

export const FORMATS = [
  { label: 'Pogrub', icon: 'bold', wrap: '**' }, { label: 'Kursywa', icon: 'italic', wrap: '*' }, { label: 'Skreśl', icon: 'strike', wrap: '~~' },
  { label: 'Zakreśl', icon: 'marker', wrap: '==' }, { label: 'Kod', icon: 'code', wrap: '`' },
  { label: 'Nagłówek', icon: 'heading', line: '# ' }, { label: 'Lista', icon: 'bullets', line: '- ' }, { label: 'Numery', icon: 'numbers', line: '1. ' },
  { label: 'Cytat', icon: 'quote', line: '> ' }, { label: 'Zadania', icon: 'tasks', line: '- [ ] ' },
];
const SAMPLE = 'tekst';
const STARTS = /^(#{1,3} |> |[-*•] \[[ x]\] |[-*•] |\d+[.)] )/i; // znaki na początku linii
const letter = char => /[\p{L}\p{N}]/u.test(char ?? '');

/** Podmienia fragment pola tak, żeby działało Ctrl+Z, i zaznacza [from, to]. */
function replace(input, a, z, text, from, to) {
  const want = input.value.slice(0, a) + text + input.value.slice(z);
  input.focus();
  input.setSelectionRange(a, z);
  document.execCommand(text ? 'insertText' : 'delete', false, text);
  if (input.value !== want) {
    input.value = want;
    input.dispatchEvent(new Event('input'));
  }
  input.setSelectionRange(from, to);
}

function wrap(input, sign) {
  const { value } = input, n = sign.length;
  let { selectionStart: a, selectionEnd: z } = input;
  while (a < z && /\s/.test(value[a])) a++;
  while (z > a && /\s/.test(value[z - 1])) z--;
  if (a === z) { // nic nie zaznaczono: całe słowo pod kursorem
    while (letter(value[a - 1])) a--;
    while (letter(value[z])) z++;
  }
  const picked = value.slice(a, z);
  if (!picked) return replace(input, a, z, sign + SAMPLE + sign, a + n, a + n + SAMPLE.length);
  if (sign === '`' && picked.includes('\n')) return replace(input, a, z, `\`\`\`\n${picked}\n\`\`\``, a + 4, a + 4 + picked.length);
  // Drugie kliknięcie zdejmuje znaki. Gwiazdki liczymy, bo ** to pogrubienie, a * kursywa.
  const run = (from, step) => { let k = 0; while (value[from + k * step] === sign[0]) k++; return k; };
  const before = run(a - 1, -1), after = run(z, 1), has = k => (sign === '*' ? k % 2 === 1 : k >= n);
  if (has(before) && has(after)) return replace(input, a - n, z + n, picked, a - n, a - n + picked.length);
  if (picked.length > 2 * n && picked.startsWith(sign) && picked.endsWith(sign)) return replace(input, a, z, picked.slice(n, -n), a, z - 2 * n);
  if (!picked.includes('\n')) return replace(input, a, z, sign + picked + sign, a + n, z + n);
  const lines = picked.split('\n').map(line => { // znaki działają w obrębie linii
    const start = line.match(STARTS)?.[0] ?? '', rest = line.slice(start.length);
    return rest.trim() ? `${start}${sign}${rest.trim()}${sign}` : line;
  }).join('\n');
  replace(input, a, z, lines, a, a + lines.length);
}

function startLines(input, sign) {
  const { selectionStart: a, selectionEnd: z, value } = input;
  const from = value.lastIndexOf('\n', a - 1) + 1, next = value.indexOf('\n', z), to = next < 0 ? value.length : next;
  const lines = value.slice(from, to).split('\n'), start = i => (sign === '1. ' ? `${i + 1}. ` : sign);
  const kind = s => s?.replace(/\d+/, '1').replace('[x]', '[ ]');
  const off = lines.every(l => kind(l.match(STARTS)?.[0]) === sign);
  const text = lines.map((l, i) => (off ? '' : start(i)) + l.replace(STARTS, '')).join('\n');
  const end = from + text.length;
  replace(input, from, to, text, a === z ? end : from, end);
}

export const applyFormat = (input, { wrap: sign, line }) => (sign ? wrap(input, sign) : startLines(input, line));

const hasFinger = matchMedia('(hover: none)');
/** Skróty i listy, które same się ciągną. Trzeba podpiąć przed wysyłaniem Enterem. */
export function formatKeys(input) {
  input.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ['b', 'i'].includes(e.key.toLowerCase())) {
      e.preventDefault();
      wrap(input, e.key.toLowerCase() === 'b' ? '**' : '*');
    }
    // Na komputerze nową linię robi Shift+Enter, a na telefonie, który go nie ma, Enter wewnątrz listy
    if (e.key !== 'Enter' || e.isComposing || (!e.shiftKey && !hasFinger.matches)) return;
    const { selectionStart: a, selectionEnd: z, value } = input;
    const from = value.lastIndexOf('\n', a - 1) + 1, line = value.slice(from, a), start = line.match(STARTS)?.[0];
    if (a !== z || !start || start[0] === '#') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (line === start) return replace(input, from, a, '', from, from); // pusty punkt kończy listę
    const next = `\n${start.replace(/^\d+/, n => Number(n) + 1).replace(/\[x\]/i, '[ ]')}`;
    replace(input, a, a, next, a + next.length, a + next.length);
  });
}

/** Telefon: litery zostają w samym polu, więc kursor zawsze jest tam, gdzie tekst. Formatowanie pokazuje mały podgląd nad polem. */
function previewAbove(input) {
  const box = Object.assign(document.createElement('div'), { className: 'body typed', hidden: true, inert: true });
  input.closest('form').prepend(box);
  return () => {
    const ready = render(input.value);
    box.hidden = !ready.querySelector('strong, em, s, mark, code, pre, h3, blockquote, li');
    box.replaceChildren(...(box.hidden ? [] : [ready]));
    box.scrollTop = box.scrollHeight;
  };
}

/** Komputer: podkład pod polem, czyli ten sam tekst z widocznym formatowaniem, a znaki takie jak ** są przygaszone. Pole ma przezroczyste litery. */
export function liveFormat(input) {
  if (hasFinger.matches || CSS.supports('-webkit-touch-callout', 'none')) return previewAbove(input);
  const under = Object.assign(document.createElement('div'), { className: 'under' });
  under.setAttribute('aria-hidden', 'true');
  input.before(under);
  input.classList.add('clear-text');
  const TAG = { '**': 'strong', '*': 'em', '~~': 's', '==': 'mark', '`': 'code' };
  const sign = text => Object.assign(document.createElement('i'), { textContent: text });
  const put = (box, line) => {
    for (const { mark, text } of pieces(line)) {
      if (!mark) { box.append(text); continue; }
      const outer = document.createElement(TAG[mark] ?? 'strong'), inner = mark === '***' ? document.createElement('em') : outer;
      if (inner !== outer) outer.append(inner);
      if (mark === '`') inner.append(text); else put(inner, text);
      box.append(sign(mark), outer, sign(mark));
    }
  };
  const scroll = () => { under.scrollTop = input.scrollTop; };
  input.addEventListener('scroll', scroll, { passive: true });
  return () => {
    under.replaceChildren();
    let code = false;
    for (const line of input.value.split('\n')) {
      const fence = line.startsWith('```'), start = !code && !fence ? line.match(STARTS)?.[0] ?? '' : '';
      const box = document.createElement(start[0] === '#' ? 'strong' : 'span');
      if (fence) { box.append(sign(line)); code = !code; } else if (code) box.append(line);
      else { if (start) box.append(sign(start)); put(box, line.slice(start.length)); }
      under.append(box, '\n');
    }
    under.style.right = `${input.offsetWidth - input.clientWidth}px`; // bez paska przewijania, żeby linie łamały się tak samo
    scroll();
  };
}
