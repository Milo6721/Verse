import { NAME } from './config.js';
import { render, write } from './write.js';
import { MARK } from './mark.js';
import { attachments, dropPicture, pictures } from './images.js';

export const $ = s => document.querySelector(s);
for (const el of document.querySelectorAll('[data-name]')) el.textContent = NAME;
document.title = document.title.replace('Verse', NAME);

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
 * onData(id, { count, last, typing, banned }): po każdym udanym pobraniu.
 */
export function thread(box, endpoint, { seen, onData, onUndo, onError }) {
  let id = null, count = 0, shown = [], busy = false, again = false, visit = 0, job = null, soon = false;
  const nearEnd = () => box.scrollHeight - box.scrollTop - box.clientHeight < 120;
  const toEnd = () => { box.scrollTop = box.scrollHeight; };
  const list = make('div', 'sheet');
  const tail = make('div', 'sheet tail');
  const live = make('div', 'sr');
  live.setAttribute('aria-live', 'polite');
  box.append(list, tail, live);

  async function poll() {
    if (!id) return;
    if (busy) { again = true; return; }
    busy = true;
    const mine = visit, asked = id;
    try {
      const { from, messages, typing, banned, gone = [] } = await api(`${endpoint}?id=${asked}&after=${count}`);
      if (mine === visit) {
        if (from === count && messages.length) {
          const stick = count === 0 || nearEnd() || messages.at(-1).from === 'user';
          const known = seen ? seen(asked) : Infinity;
          messages.forEach((m, i) => {
            if (isEmpty(m)) return;
            const el = message(m, onUndo);
            shown.push({ m, el });
            list.append(el);
            if (m.from === 'admin' && count + i >= known) {
              live.textContent = m.text || 'Obraz';
              el.classList.add('writing');
              const previous = job;
              const mineJob = write(el.querySelector('.body'), previous?.done, () => { if (nearEnd()) toEnd(); });
              job = { done: mineJob.done, stop() { previous?.stop(); mineJob.stop(); } };
              mineJob.done.then(() => {
                const stay = nearEnd();
                el.classList.remove('writing'); // teraz pokazują się też obrazy
                if (stay) toEnd();
              });
            }
          });
          count += messages.length;
          if (stick) requestAnimationFrame(toEnd);
        }
        for (const image of gone) {
          const i = shown.findIndex(({ m }) => m.images?.some(p => p.id === image));
          if (i < 0) continue;
          const { m, el } = shown[i];
          m.images = m.images.filter(p => p.id !== image);
          dropPicture(image);
          if (isEmpty(m)) { el.remove(); shown.splice(i, 1); }
        }
        const last = shown.at(-1)?.m ?? null;
        soon = Boolean(typing);
        onData?.(asked, { count, last, typing, banned, tail });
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
    poll,
    get id() { return id; },
    open(next) {
      job?.stop(); job = null;
      visit++; id = next; count = 0; shown = [];
      list.replaceChildren(); tail.replaceChildren();
      return poll();
    },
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
      try {
        await send(text, images.length ? images.map(({ data, w, h }) => ({ data, w, h })) : undefined);
        input.value = '';
        shots.remove(images);
        onError(null);
      } catch (err) { onError(err); }
    }
    button.disabled = false;
    input.focus();
  });
  return { clear() { input.value = ''; shots.clear(); }, set(text) { input.value = text; fit(); input.focus(); input.setSelectionRange(text.length, text.length); } };
}
