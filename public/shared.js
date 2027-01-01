import { NAME } from './config.js';
import { render, write } from './write.js';
import { MARK } from './mark.js';
import { attachments, dropPicture, pictures } from './images.js';
import { move, still } from './motion.js';

export const $ = s => document.querySelector(s);
for (const el of document.querySelectorAll('[data-name]')) el.textContent = NAME;
document.title = document.title.replace('Vena', NAME);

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

const isEmpty = m => !m.text && !m.images?.length; // np. wiadomość, z której cofnięto jedyny obraz

function message(m, onUndo) {
  const el = make('article', `msg ${m.from === 'admin' ? 'answer' : 'question'}`);
  const body = make('div', 'body');
  const foot = make('div', 'foot');
  foot.append(make('time', '', when(m.at)));
  if (m.from === 'admin') {
    el.innerHTML = MARK;
    body.append(render(m.text));
    const copy = make('button', 'link', 'Kopiuj');
    copy.type = 'button';
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(m.text); copy.textContent = 'Skopiowano'; } catch { copy.textContent = 'Nie udało się skopiować'; }
      setTimeout(() => { copy.textContent = 'Kopiuj'; }, 1800);
    };
    if (m.text) foot.append(copy);
  } else body.textContent = m.text;
  body.hidden = !m.text;
  const pics = m.images ? [pictures(m.images, m.from === 'admin' && onUndo)] : [];
  el.append(...(m.from === 'admin' ? [body, ...pics] : [...pics, body]), foot);
  return el;
}

/**
 * Rozmowa na ekranie; dociąga nowe wiadomości co kilka sekund.
 * seen(id): ile wiadomości już widziano (nowsze odpowiedzi piszą się na żywo).
 * onUndo(obraz, przycisk): w panelu, cofnięcie wysłanego obrazu.
 * onAnswer(el): odpowiedź zaczyna się pisać; zwraca kręcące się logo ze stop().
 * onData(id, { count, last, pending, typing, banned }): po każdym udanym pobraniu.
 */
export function thread(box, endpoint, { seen, onData, onUndo, onAnswer, onError }) {
  let id = null, count = 0, shown = [], drafts = [], busy = false, again = false, visit = 0, job = null, soon = false;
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
  const checkEnd = () => {
    down.hidden = !id || Boolean(chase) || nearEnd();
    if (job && !chase && left() < 3) follow();
  };
  box.addEventListener('scroll', checkEnd, { passive: true });

  /** Odpowiedź, która pisze się na żywo. Kilka naraz ustawia się w kolejce. */
  function writeLive(el, text) {
    const previous = job;
    el.classList.add('writing');
    el.hidden = Boolean(previous);
    let logo = null;
    const start = (previous?.done ?? Promise.resolve()).then(() => {
      if (!el.isConnected) return;
      el.hidden = false;
      live.textContent = text;
      logo = onAnswer?.(el);
      if (!chase && nearEnd()) follow();
      return new Promise(r => setTimeout(r, still() ? 0 : 170)); // kropki zbiegają się w miejsce, gdzie ruszy pióro
    });
    const mine = write(el.querySelector('.body'), start, () => {});
    const me = { stop() { previous?.stop(); mine.stop(); } };
    me.done = mine.done.then(() => {
      el.classList.remove('writing'); // teraz pokazują się też obrazy
      logo?.stop();
      if (job === me) job = null;
      if (chase) follow();
    });
    job = me;
  }

  async function poll() {
    if (!id) return;
    if (busy) { again = true; return; }
    busy = true;
    const mine = visit, asked = id;
    try {
      const { from, messages, typing, banned, gone = [] } = await api(`${endpoint}?id=${asked}&after=${count}`);
      if (mine === visit) {
        if (from === count && messages.length) {
          const first = count === 0 && !drafts.length, stick = first || nearEnd();
          const known = seen ? seen(asked) : Infinity;
          messages.forEach((m, i) => {
            if (isEmpty(m)) return;
            // Wysłana przed chwilą wiadomość już jest na ekranie: podmieniamy ją bez mrugnięcia
            const draft = drafts.find(d => d.m.from === m.from && d.m.text === m.text);
            if (draft) m.images?.forEach((p, k) => { p.src = draft.m.images?.[k]?.src; });
            const el = message(m, onUndo);
            shown.push({ m, el });
            if (draft) {
              el.classList.add('sent');
              draft.el.replaceWith(el);
              drafts = drafts.filter(d => d !== draft);
            } else if (drafts.length) drafts[0].el.before(el);
            else list.append(el);
            if (m.from === 'admin' && count + i >= known) writeLive(el, m.text || 'Obraz');
          });
          count += messages.length;
          if (first) {
            toEnd();
            requestAnimationFrame(toEnd);
            move(list, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
          } else if (stick) follow();
        }
        for (const image of gone) {
          const i = shown.findIndex(({ m }) => m.images?.some(p => p.id === image));
          if (i < 0) continue;
          const { m, el } = shown[i];
          m.images = m.images.filter(p => p.id !== image);
          dropPicture(image);
          if (isEmpty(m)) { el.remove(); shown.splice(i, 1); }
        }
        soon = Boolean(typing);
        requestAnimationFrame(checkEnd);
        onData?.(asked, { count, last: shown.at(-1)?.m ?? null, pending: drafts.length > 0, typing, banned });
        onError(null);
      }
    } catch (e) { if (mine === visit) onError(e); }
    busy = false;
    if (again) { again = false; await poll(); }
  }
  // Zwykle co 3 s, a gdy admin pisze, co sekundę, żeby odpowiedź doszła od razu
  let beat = 0;
  setInterval(() => { if (!document.hidden && (soon || ++beat % 3 === 0)) poll(); }, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  return {
    poll, tail, follow,
    get id() { return id; },
    get visit() { return visit; },
    open(next) {
      job?.stop(); job = null;
      letGo();
      visit++; id = next; count = 0; shown = []; drafts = [];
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

/** Pole wiadomości: Enter wysyła, Shift+Enter robi nową linię. Można dodać obrazy. */
export function composer(form, send, onError) {
  const input = form.querySelector('textarea');
  const button = form.querySelector('[type=submit]');
  const fit = () => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 220)}px`;
    form.classList.toggle('ready', Boolean(input.value.trim() || shots.items.length));
  };
  const shots = attachments(form, () => fit());
  input.addEventListener('input', fit);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    const mine = shots.version;
    await shots.ready(); // obraz może się jeszcze zmniejszać
    const text = input.value.trim(), images = shots.items;
    if (mine === shots.version && (text || images.length)) {
      input.value = '';
      shots.remove(images);
      input.focus();
      onError(null);
      // Strzałka odlatuje w górę i wraca od dołu
      move(button.firstElementChild, [
        { transform: 'none', opacity: 1, easing: 'cubic-bezier(.5, 0, .9, .5)' }, { transform: 'translateY(-18px)', opacity: 0, offset: .4 },
        { transform: 'translateY(16px)', opacity: 0, offset: .41, easing: 'cubic-bezier(.2, .7, .2, 1)' }, { transform: 'none', opacity: 1 },
      ], { duration: 460, easing: 'linear' });
      try {
        await send(text, images.length ? images.map(({ data, w, h }) => ({ data, w, h })) : undefined, images.map(({ src, w, h }) => ({ src, w, h })));
      } catch (err) {
        if (mine === shots.version) { // nie wyszło: treść wraca do pola
          input.value = [text, input.value].filter(Boolean).join('\n');
          shots.put(images);
        }
        onError(err);
      }
    }
    button.disabled = false;
  });
  return { clear() { input.value = ''; shots.clear(); }, set(text) { input.value = text; fit(); input.focus(); input.setSelectionRange(text.length, text.length); } };
}
