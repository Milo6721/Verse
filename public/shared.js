import { NAME } from './config.js';
import { write } from './write.js';
import { plain, render } from './text.js';
import { asText, drawBlock, openThink } from './blocks.js';
import { measure } from './pen.js';
import { MARK } from './mark.js';
import { attachments, dropPicture, pictures } from './images.js';
import { ICONS, copyButton } from './icons.js';
import { dictation } from './dictate.js';
import { move, still } from './motion.js';

export const $ = s => document.querySelector(s);
for (const el of document.querySelectorAll('[data-name]')) el.textContent = NAME;
document.title = document.title.replace('Vena', NAME);

// Bradley Hand na iPhonie i Macu ma tylko jedną grubość, więc pogrubienie trzeba dorysować obrysem
document.fonts.load('700 40px "Bradley Hand"', 'm').catch(() => {}).then(() => {
  const wide = (weight, font) => measure(`${weight} 40px ${font}monospace`, 'mamowi').width, hand = '"Bradley Hand", ';
  document.documentElement.classList.toggle('one-weight', wide(400, hand) !== wide(400, '') && wide(400, hand) === wide(700, hand));
});

export function make(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export async function api(path, body) {
  let res;
  try {
    res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new Error('Brak połączenia z internetem.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Nie udało się. Spróbuj ponownie.'), { status: res.status });
  return data;
}

const time = new Intl.DateTimeFormat('pl', { hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('pl', { day: 'numeric', month: 'short' });
export const isToday = at => new Date(at).toDateString() === new Date().toDateString();
export const when = at => (isToday(at) ? time : day).format(at);

const isEmpty = m => !m.text && !m.images?.length && !m.blocks && !m.again; // np. cofnięta wiadomość

function message(m, onUndo) {
  if (m.again) {
    const line = make('p', 'again');
    line.innerHTML = ICONS.again;
    line.append('Prośba o inną odpowiedź');
    return line;
  }
  const el = make('article', `msg ${m.from === 'admin' ? 'answer' : 'question'}`);
  const body = make('div', 'body');
  const foot = make('div', 'foot');
  foot.append(make('time', '', when(m.at)));
  if (m.from === 'admin') {
    el.innerHTML = MARK;
    el.classList.toggle('by-ai', Boolean(m.ai));
    foot.append(Object.assign(make('span', 'kind', m.ai ? 'Artificial' : 'Actual'), { lang: 'en' })); // widać dopiero, gdy w rozmowie odpowiadała AI
    body.append(render(m.text));
    if (asText(m)) foot.prepend(copyButton('tool', () => asText(m)));
  } else if (m.qa) {
    body.append(...m.qa.map(([q, a]) => { const pair = make('div', 'qa'); pair.append(make('span', '', q), make('span', '', a)); return pair; }));
  } else body.textContent = m.text;
  body.hidden = !m.text;
  const pics = m.images ? [pictures(m.images, m.from === 'admin' && onUndo)] : [];
  if (m.from === 'admin') { // tok myślenia zawsze na górze, a propozycje i pytania na samym dole
    const place = b => ({ think: 0, choices: 2, ask: 3 }[b.type] ?? 1);
    const [above, between, ...below] = [0, 1, 2, 3].map(k => (m.blocks ?? []).filter(b => place(b) === k).map(drawBlock).filter(Boolean));
    el.append(...above, body, ...pics, ...between, ...below.flat(), foot);
  } else el.append(...pics, body, foot);
  return el;
}

/**
 * Rozmowa na ekranie; dociąga nowe wiadomości co kilka sekund.
 * seen(id): ile wiadomości już widziano (nowsze odpowiedzi piszą się na żywo).
 * onUndo(obraz, przycisk): w panelu, cofnięcie wysłanego obrazu.
 * decorate(el, wiadomość, numer): dodatkowe przyciski pod wiadomością.
 * onRate(el, ocena): odpowiedź ma (nową) ocenę: 1, -1 albo 0.
 * onAnswer(el): odpowiedź zaczyna się pisać; zwraca kręcące się logo ze stop(). onWritten(): skończyła się pisać.
 * waits(): czy ktoś czeka na odpowiedź; wtedy zaglądamy do serwera także w ukrytej karcie, tylko rzadziej.
 * hurry(): odpowiedź przyjdzie lada chwila, więc zaglądamy co sekundę.
 * onData(id, { count, last, pending, typing, banned, now, canAsk }): po każdym udanym pobraniu.
 */
export function thread(box, endpoint, { seen, waits, hurry, decorate, onData, onUndo, onRate, onAnswer, onWritten, onError }) {
  let id = null, count = 0, shown = [], drafts = [], busy = false, again = false, visit = 0, job = null, soon = false, failed = false;
  let own = new Map(); // oceny kliknięte tutaj: ważniejsze od tego, co jeszcze wraca z serwera
  const left = () => box.scrollHeight - box.scrollTop - box.clientHeight;
  const nearEnd = () => left() < 120;
  const toEnd = () => { box.scrollTop = box.scrollHeight; };
  const list = make('div', 'sheet');
  const tail = make('div', 'sheet tail');
  const live = make('div', 'sr');
  live.setAttribute('aria-live', 'polite');
  box.append(list, tail, live);

  // Płynne podążanie za końcem rozmowy. Przewinięcie w górę je przerywa, a powrót na dół wznawia.
  let chase = 0;
  function follow() {
    if (still()) return toEnd();
    cancelAnimationFrame(chase);
    let last = performance.now();
    const step = now => {
      const way = left(), dt = Math.min(50, now - last);
      last = now;
      if (way > 1) box.scrollTop += Math.ceil(way * (1 - Math.exp(-dt / 110)));
      chase = way > 1 || job ? requestAnimationFrame(step) : 0;
    };
    chase = requestAnimationFrame(step);
  }
  const letGo = () => { cancelAnimationFrame(chase); chase = 0; };
  box.addEventListener('wheel', e => { if (e.deltaY < 0) letGo(); }, { passive: true });
  box.addEventListener('touchstart', letGo, { passive: true });
  box.addEventListener('keydown', e => { if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) letGo(); });

  const down = make('button', 'to-end');
  down.type = 'button';
  down.hidden = true;
  down.setAttribute('aria-label', 'Na dół rozmowy');
  down.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v11.500M5 10.500l5 5 5-5"/></svg>';
  down.onclick = follow;
  box.nextElementSibling.prepend(down);
  let atEnd = true;
  const checkEnd = () => {
    atEnd = left() < 60;
    down.hidden = !id || Boolean(chase) || nearEnd();
    if (job && !chase && left() < 3) follow();
  };
  box.addEventListener('scroll', checkEnd, { passive: true });
  // Gdy pole na dole rośnie (pytania, dodatki), koniec rozmowy zostaje na widoku
  new ResizeObserver(() => { if (atEnd && !chase) toEnd(); }).observe(box);

  /** Odpowiedź, która pisze się na żywo: po kolei tok myślenia, tekst, obrazy i dodatki. Kilka odpowiedzi naraz ustawia się w kolejce. */
  function writeLive(el, text) {
    const previous = job;
    const parts = [...el.querySelectorAll(':scope > :is(.think, .body, .pics, .block)')].filter(p => !p.hidden);
    const shownWhole = p => p.matches('.pics, .is-ask'); // tu nie ma czego pisać
    const pace = Math.min(15, 14000 / Math.max(1, parts.reduce((n, p) => n + (shownWhole(p) ? 0 : p.textContent.length), 0))); // całość trwa najwyżej ok. 14 s
    let ink = null, stopped = false, wake = null;
    const pause = ms => !stopped && !still() && new Promise(r => { wake = r; setTimeout(r, ms); });
    el.classList.add('writing');
    el.hidden = Boolean(previous);
    for (const p of parts) p.hidden = true;
    const me = { stop() { previous?.stop(); stopped = true; wake?.(); ink?.stop(); } };
    job = me;
    async function run() {
      await previous?.done;
      if (!el.isConnected) return null;
      el.hidden = false;
      live.textContent = text;
      const logo = onAnswer?.(el);
      if (!chase && nearEnd()) follow();
      await pause(170); // kropki zbiegają się w miejsce, gdzie ruszy pióro
      for (const part of parts) {
        const thinks = part.matches('.think');
        part.hidden = false;
        if (stopped || shownWhole(part)) continue;
        if (part.ink) { ink = part.ink(); await ink.done; continue; } // rysunek powstaje kreska po kresce
        if (thinks) openThink(part, true);
        ink = write(part, null, () => {}, thinks ? pace * .7 : pace);
        await ink.done;
        if (!thinks) continue;
        await pause(700); // myśli zwijają się, zanim zacznie się odpowiedź
        openThink(part, false);
        await pause(260);
      }
      return logo;
    }
    me.done = run().catch(e => { console.error(e); for (const p of parts) p.hidden = false; }).then(logo => {
      el.classList.remove('writing');
      logo?.stop();
      if (job === me) job = null;
      if (chase) follow();
      onWritten?.();
    });
  }

  function rateAll(rates) {
    for (const s of shown) {
      if (s.m.from !== 'admin') continue;
      const value = own.get(s.n) ?? rates[s.n] ?? 0;
      if ((s.rate ?? 0) !== value) { s.rate = value; onRate?.(s.el, value); }
    }
  }
  function takeOff(i) {
    const [{ el }] = shown.splice(i, 1);
    move(el, [{}, { opacity: 0, transform: 'translateY(8px)' }], { duration: 160, easing: 'ease-in', fill: 'forwards' }).then(() => el.remove());
  }

  async function poll() {
    if (!id) return;
    if (busy) { again = true; return; }
    busy = true;
    const mine = visit, asked = id;
    try {
      const { from, messages, typing, banned, gone = [], rates = {}, now, canAsk } = await api(`${endpoint}?id=${asked}&after=${count}`);
      if (mine === visit) {
        if (from === count && messages.length) {
          const first = count === 0 && !drafts.length, stick = first || nearEnd();
          const known = seen ? seen(asked) : Infinity;
          messages.forEach((m, i) => {
            if (isEmpty(m)) return;
            // Wysłana przed chwilą wiadomość już jest na ekranie: podmieniamy ją bez mrugnięcia
            const draft = drafts.find(d => d.m.from === m.from && d.m.text === m.text && !d.m.again === !m.again);
            if (draft) m.images?.forEach((p, k) => { p.src = draft.m.images?.[k]?.src; });
            const el = message(m, onUndo);
            shown.push({ m, el, n: count + i });
            decorate?.(el, m, count + i);
            if (draft) {
              el.classList.add('sent');
              draft.el.replaceWith(el);
              drafts = drafts.filter(d => d !== draft);
            } else if (drafts.length) drafts[0].el.before(el);
            else list.append(el);
            if (m.from === 'admin' && count + i >= known) writeLive(el, asText(m) || 'Obraz');
          });
          count += messages.length;
          if (first) {
            toEnd();
            requestAnimationFrame(toEnd);
            move(list, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
          } else if (stick) follow();
        }
        for (const image of gone) {
          const whole = /^m\d+$/.test(image); // cała wiadomość, a nie obraz
          const i = shown.findIndex(({ m, n }) => (whole ? `m${n}` === image : m.images?.some(p => p.id === image)));
          if (i < 0) continue;
          if (whole) { takeOff(i); continue; }
          const { m, el } = shown[i];
          m.images = m.images.filter(p => p.id !== image);
          dropPicture(image);
          if (isEmpty(m)) { el.remove(); shown.splice(i, 1); }
        }
        rateAll(rates);
        soon = typing === 'typing'; // pisze, więc odpowiedź przyjdzie lada chwila
        requestAnimationFrame(checkEnd);
        onData?.(asked, { count, last: shown.at(-1)?.m ?? null, pending: drafts.length > 0, typing, banned, now, canAsk });
        if (failed) { failed = false; onError(null); }
      }
    } catch (e) { if (mine === visit) { failed = true; onError(e); } }
    busy = false;
    if (again) { again = false; await poll(); }
  }
  // Zwykle co 3 s, a gdy admin pisze, co sekundę, żeby odpowiedź doszła od razu
  let beat = 0, away = 0;
  setInterval(() => {
    if (!document.hidden) { if (soon || hurry?.() || ++beat % 3 === 0) poll(); return; }
    if (waits?.() && ++away % 20 === 0 && away <= 600) poll(); // ukryta karta: co 20 s, najdłużej 10 minut
  }, 1000);
  document.addEventListener('visibilitychange', () => { away = 0; if (!document.hidden) poll(); });
  return {
    poll, tail, follow,
    get id() { return id; },
    get visit() { return visit; },
    get last() { return shown.at(-1); },
    get pending() { return drafts.length > 0; },
    /** Pytania admina, na które nikt jeszcze nie odpowiedział: { el, n, items } albo null. */
    get asked() {
      if (drafts.length || job) return null;
      const since = shown.findLastIndex(s => s.m.from === 'user');
      const found = shown.slice(since + 1).findLast(s => s.m.blocks?.some(b => b.type === 'ask'));
      return found ? { el: found.el, n: found.n, items: found.m.blocks.find(b => b.type === 'ask').items } : null;
    },
    get writing() { return Boolean(job); },
    /** Od razu pokazuje całą odpowiedź, która właśnie się pisze. */
    skip() { job?.stop(); },
    /** Pokazuje wiadomość o numerze n i na chwilę ją wyróżnia. */
    reveal(n) {
      const el = shown.find(s => s.n === n)?.el;
      if (!el) return;
      letGo();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        el.scrollIntoView({ block: el.offsetHeight > box.clientHeight * .7 ? 'start' : 'center' });
        move(el, [{ background: '#f5090f12', boxShadow: '0 0 0 10px #f5090f12', borderRadius: '8px' }, { background: '#f5090f00', boxShadow: '0 0 0 10px #f5090f00', borderRadius: '8px' }], { duration: 1600, easing: 'ease-in' });
      }));
    },
    rate(n, value) { own.set(n, value); rateAll({}); },
    open(next) {
      job?.stop(); job = null;
      letGo();
      visit++; id = next; count = 0; shown = []; drafts = []; own = new Map(); failed = false;
      list.replaceChildren(); down.hidden = true;
      return poll();
    },
    /** Pokazuje wiadomość od razu, zanim serwer ją potwierdzi. Zwraca funkcję, która ją zdejmuje. */
    preview(m) {
      const draft = { m, el: message({ at: Date.now(), ...m }) };
      drafts.push(draft);
      list.append(draft.el);
      follow();
      return () => { drafts = drafts.filter(d => d !== draft); draft.el.remove(); };
    },
    /** Rozmowa zaczęta przez preview() dostała swój numer. */
    adopt(next) { id = next; return poll(); },
  };
}

/**
 * Pole wiadomości: Enter wysyła, Shift+Enter robi nową linię. Można dodać obrazy.
 * extras(form, onChange): w panelu, dodatki do odpowiedzi (extras.js).
 */
export function composer(form, send, onError, extras) {
  const input = form.querySelector('textarea');
  const button = form.querySelector('[type=submit]');
  const isBlank = () => !input.value.trim() && !shots.items.length && !added?.items.length;
  const sendLabel = button.getAttribute('aria-label');
  let halt = null; // co robi przycisk przy pustym polu, np. cofa pytanie
  button.insertAdjacentHTML('beforeend', ICONS.stop);
  const fit = () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 220)}px`;
    form.classList.toggle('ready', !isBlank());
    const stops = Boolean(halt) && isBlank();
    form.classList.toggle('halt', stops);
    button.title = stops ? halt.label : '';
    button.setAttribute('aria-label', stops ? halt.label : sendLabel);
    added?.refresh();
  };
  const added = extras?.(form, () => fit());
  const shots = attachments(form, () => fit());
  const voice = dictation(form, onError);
  const putBack = (text, images, blocks) => {
    input.value = [text, input.value].filter(Boolean).join('\n');
    if (blocks) added?.put(blocks);
    shots.put(images);
  };
  input.addEventListener('input', fit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    if (e.submitter && halt && isBlank()) return halt.run();
    button.disabled = true;
    const mine = shots.version;
    await shots.ready(); // obraz może się jeszcze zmniejszać
    const text = input.value.trim(), images = shots.items, blocks = added?.items ?? [];
    if (mine === shots.version && (text || images.length || blocks.length)) {
      input.value = '';
      added?.clear();
      shots.remove(images);
      input.focus();
      onError(null);
      // Strzałka odlatuje w górę i wraca od dołu
      move(button.firstElementChild, [
        { transform: 'none', opacity: 1, easing: 'cubic-bezier(.5, 0, .9, .5)' }, { transform: 'translateY(-18px)', opacity: 0, offset: .4 },
        { transform: 'translateY(16px)', opacity: 0, offset: .41, easing: 'cubic-bezier(.2, .7, .2, 1)' }, { transform: 'none', opacity: 1 },
      ], { duration: 460, easing: 'linear' });
      try {
        await send(text, images.length ? images.map(({ data, w, h }) => ({ data, w, h })) : undefined, images.map(({ src, w, h }) => ({ src, w, h })), blocks.length ? blocks : undefined);
      } catch (err) {
        if (mine === shots.version) { // nie wyszło: treść wraca do pola
          putBack(text, images, blocks);
        }
        onError(err);
      }
    }
    button.disabled = false;
  });
  return {
    clear() { voice?.cancel(); input.value = ''; added?.clear(); shots.clear(); },
    set(text) { input.value = text; fit(); input.focus(); input.setSelectionRange(text.length, text.length); },
    /** Cofnięta wiadomość wraca do pola, przed tym, co ktoś już zaczął pisać. */
    restore(text, images) { putBack(text, images); input.focus(); },
    /** Przy pustym polu strzałka zmienia się w kwadrat, który robi run(). Bez argumentów: znowu zwykła strzałka. */
    onStop(label, run) { halt = run ? { label, run } : null; fit(); },
  };
}
