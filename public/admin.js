import { $, api, composer, make, thread, when } from './shared.js';
import { swipeRows } from './swipe.js';
import { ask } from './ask.js';
import { move, reorder } from './motion.js';
import { ICONS } from './icons.js';
import { extras } from './extras.js';
import { draftButton } from './draft.js';
import { openStats } from './stats.js';
import { plain } from './text.js';

const text = $('#text');
let inside = false, filter = 'waiting', conversations = [], typedAt = 0;

function show(loggedIn) {
  inside = loggedIn;
  $('#login').hidden = loggedIn;
  $('#panel').hidden = !loggedIn;
  if (!loggedIn) { conversations = []; draw(); select(null); $('#code').focus(); }
}
const showError = e => {
  if (e?.status === 401) return show(false);
  if (e?.status === 404 && chat.id) { select(null); refresh(); return; } // użytkownik usunął rozmowę
  $('#status').textContent = e ? e.message : '';
};
let undoing = Promise.resolve(); // po kolei, żeby dwa cofnięcia naraz się nie nadpisały
const chat = thread($('#messages'), '/api/admin', {
  onError: showError,
  onData: () => draft.draw(),
  decorate(el) { // w panelu to tylko podgląd
    for (const e of el.querySelectorAll('.choice, .ask-open, .task input')) e.disabled = true;
  },
  onRate(el, value) { // ocena użytkownika pod odpowiedzią
    el.querySelector('.rated')?.remove();
    if (!value) return;
    const note = make('span', value > 0 ? 'rated good' : 'rated');
    note.innerHTML = ICONS[value > 0 ? 'up' : 'down'];
    note.append(value > 0 ? 'Podoba się' : 'Nie podoba się');
    el.querySelector('.foot').prepend(note);
  },
  async onUndo(image, button) {
    const id = chat.id;
    if (!await ask('Cofnąć ten obraz? Zniknie też u użytkownika.', 'Cofnij')) return;
    button.disabled = true;
    undoing = undoing.then(() => api('/api/admin', { action: 'undo', id, image })).then(async () => {
      if (chat.id === id) await chat.poll();
      await refresh();
    }).catch(e => { button.disabled = false; $('#status').textContent = e.message; });
  },
});

const swipe = swipeRows($('#list'));
async function removeChat(c, button) {
  button.disabled = true;
  if (chat.id === c.id) select(null);
  try { await api('/api/admin', { action: 'delete', id: c.id }); } catch (e) {
    if (e.status !== 404) { button.disabled = false; return showError(e); } // 404: już jej nie ma
  }
  swipe.close();
  conversations = conversations.filter(o => o.id !== c.id);
  draw();
}

async function select(c) {
  $('main').classList.toggle('empty', !c);
  $('#panel').classList.toggle('reading', Boolean(c));
  $('#title').textContent = c?.title || '';
  box.clear(); // szkic i obrazy nie mogą trafić do innej rozmowy
  const loading = chat.open(c?.id || null);
  draft.reset();
  parts.draw();
  draw();
  await loading;
  if (c) { text.focus(); await refresh(); }
}

// Na pytania w trybie Artificial intelligence odpowiada AI. Gdy po minucie dalej nie ma odpowiedzi, czekają na admina jak inne.
const aiWorks = c => c.ai && Date.now() - c.at < 60_000;
function draw() {
  const waiting = conversations.filter(c => c.from === 'user' && !c.banned && !aiWorks(c));
  $('#n-waiting').textContent = waiting.length;
  $('#n-all').textContent = conversations.length;
  document.title = document.title.replace(/^(\(\d+\) )?/, waiting.length ? `(${waiting.length}) ` : '');
  const current = conversations.find(c => c.id === chat.id);
  $('#ban').hidden = !current;
  $('#by-ai').hidden = !current?.ai;
  $('#ban').textContent = current?.banned ? 'Unban this chat' : 'Ban this chat';
  $('#panel').classList.toggle('is-banned', Boolean(current?.banned));
  if (swipe.moving) return; // lista odświeży się po puszczeniu wiersza
  const q = $('#search').value.trim().toLowerCase();
  const rows = (filter === 'waiting' ? waiting : conversations).filter(c => `${c.title} ${c.last}`.toLowerCase().includes(q));
  const focused = document.activeElement?.closest('#list .swipe')?.dataset.chat;
  const part = document.activeElement?.matches('.trash') ? '.trash' : '.row';
  const nodes = rows.map(c => {
    const b = make('button', c.unread ? 'row unread' : 'row');
    b.type = 'button';
    if (c.id === chat.id) b.setAttribute('aria-current', 'true');
    b.append(make('span', 'row-title', c.title), make('time', '', when(c.at)),
      make('span', 'row-last', c.banned ? 'Zbanowany' : c.from === 'admin' ? `${c.byAi ? 'AI' : 'Ty'}: ${plain(c.last)}` : aiWorks(c) ? 'AI odpowiada' : c.unread ? `Nowe wiadomości: ${c.unread}` : 'Czeka na odpowiedź'));
    b.onclick = () => select(c);
    const trash = make('button', 'trash', 'Usuń');
    trash.type = 'button';
    trash.setAttribute('aria-label', `Usuń rozmowę: ${c.title}`);
    trash.onclick = () => removeChat(c, trash);
    const box = make('div', c.id === swipe.openId ? 'swipe open' : 'swipe');
    box.dataset.chat = c.id;
    box.append(b, trash);
    return box;
  });
  if (!rows.length) {
    nodes.push(make('p', 'hint', q ? 'Nic nie znaleziono.' : filter === 'waiting' ? 'Wszystko odpisane. Nowe pytania pojawią się tu same.' : 'Nie ma jeszcze pytań.'));
  }
  reorder($('#list'), () => $('#list').replaceChildren(...nodes));
  if (focused) $(`#list [data-chat="${focused}"] ${part}`)?.focus();
}

async function refresh() {
  try {
    let problem;
    ({ conversations, problem } = await api('/api/admin'));
    $('#problem').textContent = problem ?? '';
    $('#problem').hidden = !problem;
    if (!inside) show(true);
    const gone = chat.id && conversations.length < 100 && !conversations.some(c => c.id === chat.id); // lista ma najwyżej 100 rozmów
    if (gone) select(null); // użytkownik usunął rozmowę
    else draw();
  } catch (e) { showError(e); }
}

$('#login form').addEventListener('submit', async e => {
  e.preventDefault();
  $('#login-status').textContent = '';
  try {
    await api('/api/admin', { action: 'login', code: $('#code').value });
    $('#code').value = '';
    await refresh();
  } catch (err) { 
    $('#login-status').textContent = err.message;
    $('#code').select();
    move($('.code'), [0, -9, 8, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 380, easing: 'ease-out' });
  }
});
$('#logout').onclick = async () => {
  try { await api('/api/admin', { action: 'logout' }); show(false); } catch (e) { showError(e); }
};
$('#stats').onclick = () => openStats({ onError: showError, async onOpen(c, n) { await select(conversations.find(o => o.id === c.id) ?? c); chat.reveal(n); } });
$('#back').onclick = () => select(null);
$('#ban').onclick = async () => {
  const c = conversations.find(c => c.id === chat.id);
  if (!c || (!c.banned && !await ask('Zbanować ten czat? Użytkownik zobaczy, że został zbanowany, i będzie musiał zacząć nowy.', 'Zbanuj'))) return;
  try { await api('/api/admin', { action: 'ban', id: c.id, banned: !c.banned }); await refresh(); } catch (e) { showError(e); }
};
$('#search').oninput = draw;
for (const b of document.querySelectorAll('[data-filter]')) b.onclick = () => {
  filter = b.dataset.filter;
  for (const o of document.querySelectorAll('[data-filter]')) o.setAttribute('aria-pressed', String(o === b));
  draw();
};

// Co widzi użytkownik, gdy czeka: wybrane w menu „Aa”, np. „Szukam w internecie”. Znika po 2 minutach albo gdy admin zacznie pisać.
const shownDoing = new Map(); // rozmowa: { id, timer }
function setDoing(id, what) {
  clearTimeout(shownDoing.get(id)?.timer);
  if (what) shownDoing.set(id, { id: what, timer: setTimeout(setDoing, 120_000, id, null) }); else shownDoing.delete(id);
  parts?.draw();
}
const doing = {
  waits: () => chat.last?.m.from === 'user',
  now: () => shownDoing.get(chat.id)?.id ?? null,
  async pick(what) {
    const id = chat.id, before = doing.now();
    setDoing(id, what);
    text.focus();
    try { await api('/api/admin', { action: 'typing', id, doing: what ?? '' }); } catch (e) { setDoing(id, before); showError(e); }
  },
};

let parts = null;
const box = composer($('#form'), async (value, images, previews, blocks) => {
  const id = chat.id, mine = chat.visit;
  const undo = chat.preview({ from: 'admin', text: value, images: previews, blocks });
  typedAt = 0;
  setDoing(id, null);
  draft.reset();
  try { await api('/api/admin', { action: 'reply', id, text: value, images, blocks }); } catch (e) { undo(); throw e; }
  if (mine === chat.visit) await chat.poll();
  await refresh();
}, showError, (...args) => (parts = extras(doing)(...args)));

const draft = draftButton($('#draft'), {
  chat,
  onError: showError,
  read: () => ({ text: text.value, blocks: parts.items }),
  put({ text: next, blocks }) { parts.swap(blocks); box.set(next); },
});

text.addEventListener('input', () => {
  draft.draw();
  if (!chat.id || !text.value.trim() || Date.now() - typedAt < 4000) return;
  typedAt = Date.now();
  setDoing(chat.id, null);
  api('/api/admin', { action: 'typing', id: chat.id }).catch(() => {});
});
setInterval(() => { if (inside && !document.hidden) refresh(); }, 5000);
refresh();
