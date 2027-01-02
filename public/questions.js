// Pytania od admina w miejscu pola pisania: po jednym naraz, z jedną albo kilkoma odpowiedziami do wyboru.
import { ICONS, iconButton } from './icons.js';
import { move } from './motion.js';
import { write } from './write.js';

const SKIPPED = 'Pomijam';
const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', ...(text !== undefined && { textContent: text }) });
const hasMouse = matchMedia('(hover: hover)');

/** Zamienia odpowiedzi [[pytanie, odpowiedź], ...] na zwykły tekst. Serwer robi to tak samo (api/chat.js). */
export const qaText = qa => qa.map(([q, a]) => `${q}\n${a}`).join('\n\n');

/**
 * form: pole pisania, które pytania zastępują.
 * onDone(qa): ktoś odpowiedział na wszystko. onClose(key): zamknął pytania, więc wraca zwykłe pole.
 */
export function questionCard(form, { onDone, onClose }) {
  const card = Object.assign(make('section', 'questions'), { hidden: true, tabIndex: -1 });
  card.setAttribute('aria-labelledby', 'question-title');
  form.before(card);
  const kept = new Map(); // zaczęte odpowiedzi czekają, gdy ktoś zajrzy do innej rozmowy
  let key = null, items = [], state = null, ink = null;

  const answerOf = i => {
    const { picked, other } = state.answers[i];
    return [...items[i].options.filter((_, k) => picked.has(k)), other.trim()].filter(Boolean).join(', ');
  };
  function go(step) {
    const next = state.at + step;
    if (next < items.length) { state.at = next; state.far = Math.max(state.far, next); draw(step); return; }
    const qa = items.map((q, i) => [q.text, answerOf(i) || SKIPPED]);
    if (qa.every(([, a]) => a === SKIPPED)) close(); else onDone(qa);
  }
  let closing = false;
  function close() {
    if (closing) return;
    closing = true;
    const mine = key;
    shrink().then(() => { closing = false; onClose(mine); });
  }

  /** Zmienia zawartość, a wysokość płynnie się dopasowuje. */
  function change(from, fill) {
    fill();
    const to = card.offsetHeight;
    if (Math.abs(from - to) > 1) move(card, [{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 340 });
  }
  async function shrink() {
    const from = card.offsetHeight;
    form.hidden = false;
    card.hidden = true;
    const to = form.offsetHeight;
    form.hidden = true;
    card.hidden = false;
    for (const e of card.children) move(e, [{}, { opacity: 0 }], { duration: 120, fill: 'forwards' });
    await move(card, [{ height: `${from}px`, overflow: 'hidden' }, { height: `${to}px`, overflow: 'hidden' }], { duration: 220 });
  }

  function draw(step) {
    const { text, many, options } = items[state.at], mine = state.answers[state.at];
    change(card.offsetHeight, () => {
      const top = make('div', 'q-top'), title = make('h2', '', text), list = make('div', 'q-list'), end = make('div', 'q-end');
      title.id = 'question-title';
      top.append(title);
      if (items.length > 1) {
        const back = iconButton('q-step back', 'Poprzednie pytanie', 'next', () => go(-1)), on = iconButton('q-step', 'Następne pytanie', 'next', () => go(1));
        back.disabled = state.at === 0;
        on.disabled = state.at >= state.far;
        const count = make('span', 'q-count', `${state.at + 1} z ${items.length}`);
        top.append(back, count, on);
      }
      top.append(iconButton('q-step', 'Zamknij pytania', 'close', close));
      if (many) top.append(make('p', '', 'Możesz zaznaczyć kilka'));

      list.setAttribute('role', many ? 'group' : 'radiogroup');
      list.setAttribute('aria-labelledby', title.id);
      const rows = options.map((option, i) => {
        const b = make('button', 'q-row');
        b.type = 'button';
        b.setAttribute('role', many ? 'checkbox' : 'radio');
        const sign = make('i', many ? 'box' : 'number', many ? undefined : i + 1);
        if (many) sign.innerHTML = ICONS.done;
        b.append(sign, make('span', '', option));
        if (!many) b.insertAdjacentHTML('beforeend', ICONS.forward);
        b.onclick = () => pick(i);
        return b;
      });
      const other = make('label', 'q-row q-other'), sign = make('i', 'number'), input = Object.assign(make('input'), { type: 'text', placeholder: 'Coś innego', maxLength: 300, autocomplete: 'off', enterKeyHint: 'next', value: mine.other });
      sign.innerHTML = ICONS.pencil;
      input.setAttribute('aria-label', 'Inna odpowiedź');
      other.append(sign, input);
      const next = make('button');
      next.type = 'button';
      next.onclick = () => go(1);
      end.append(other, next);
      list.append(...rows);
      card.replaceChildren(top, list, end);

      function paint() {
        rows.forEach((b, i) => b.setAttribute('aria-checked', String(mine.picked.has(i))));
        const ready = Boolean(answerOf(state.at)), last = state.at === items.length - 1;
        next.className = ready ? 'primary' : 'quiet';
        next.textContent = !ready ? 'Pomiń' : last ? 'Wyślij' : 'Dalej';
      }
      let gone = false;
      function pick(i) {
        if (many) { if (!mine.picked.delete(i)) mine.picked.add(i); return paint(); }
        if (gone) return;
        gone = true;
        mine.picked = new Set([i]);
        mine.other = input.value = '';
        paint();
        setTimeout(() => { if (rows[0].isConnected) go(1); }, 190); // chwila, żeby było widać, co się zaznaczyło
      }
      card.pick = i => rows[i]?.click();
      input.oninput = () => {
        mine.other = input.value;
        if (!many && input.value.trim()) mine.picked.clear();
        paint();
      };
      input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (answerOf(state.at)) go(1); } };
      paint();

      // Pytanie pisze się odręcznie, a odpowiedzi wsuwają się z tej strony, w którą idziemy
      ink?.stop();
      if (!mine.seen) {
        title.style.minHeight = `${title.offsetHeight}px`;
        ink = write(title, null, () => {}, 14);
      }
      mine.seen = true;
      [...rows, end].forEach((e, i) => move(e, [{ opacity: 0, transform: step ? `translateX(${step * 26}px)` : 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 40 + i * 35, fill: 'backwards' }));
    });
    if (hasMouse.matches) card.focus({ preventScroll: true });
  }

  document.addEventListener('keydown', e => {
    if (card.hidden || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open], .pop') || card.closest('[inert]')) return;
    const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
    if (e.key === 'Escape' && (card.contains(e.target) || !typing)) { e.stopPropagation(); close(); }
    if (typing) return;
    if (/^[1-9]$/.test(e.key)) card.pick?.(Number(e.key) - 1);
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], rows = [...card.querySelectorAll('.q-row[role]')];
    if (step && card.contains(e.target)) {
      e.preventDefault();
      const i = rows.indexOf(document.activeElement);
      rows[i < 0 ? (step > 0 ? 0 : rows.length - 1) : (i + step + rows.length) % rows.length].focus();
    }
  });

  return {
    /** next: po czym poznać te same pytania. Drugie wywołanie z tym samym nic nie zmienia. */
    show(next, questions) {
      if (next === key) return;
      const height = form.offsetHeight || card.offsetHeight;
      key = next;
      items = questions;
      if (!kept.has(key)) kept.set(key, { at: 0, far: 0, answers: questions.map(() => ({ picked: new Set(), other: '', seen: false })) });
      state = kept.get(key);
      form.hidden = true;
      card.hidden = false;
      card.replaceChildren();
      change(height, () => draw(0)); // pole pisania rozrasta się w pytanie
    },
    hide() {
      if (!key) return;
      key = null;
      ink?.stop();
      card.hidden = true;
      card.replaceChildren();
      form.hidden = false;
    },
  };
}
