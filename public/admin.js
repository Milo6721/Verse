import { $, api, composer, make, thread, when } from './shared.js';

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
const chat = thread($('#messages'), '/api/admin', { onError: showError });

async function select(c) {
  $('main').classList.toggle('empty', !c);
  $('#panel').classList.toggle('reading', Boolean(c));
  $('#title').textContent = c?.title || '';
  box.clear(); // szkic i obrazy nie mogą trafić do innej rozmowy
  const loading = chat.open(c?.id || null);
  draw();
  await loading;
  if (c) { text.focus(); await refresh(); }
}

function draw() {
  const waiting = conversations.filter(c => c.from === 'user' && !c.banned);
  $('#n-waiting').textContent = waiting.length;
  $('#n-all').textContent = conversations.length;
  document.title = document.title.replace(/^(\(\d+\) )?/, waiting.length ? `(${waiting.length}) ` : '');
  const current = conversations.find(c => c.id === chat.id);
  $('#ban').hidden = !current;
  $('#ban').textContent = current?.banned ? 'Unban this chat' : 'Ban this chat';
  $('#panel').classList.toggle('is-banned', Boolean(current?.banned));
  const q = $('#search').value.trim().toLowerCase();
  const rows = (filter === 'waiting' ? waiting : conversations).filter(c => `${c.title} ${c.last}`.toLowerCase().includes(q));
  const focused = document.activeElement?.dataset?.id;
  $('#list').replaceChildren(...rows.map(c => {
    const b = make('button', c.unread ? 'row unread' : 'row');
    b.type = 'button';
    b.dataset.id = c.id;
    if (c.id === chat.id) b.setAttribute('aria-current', 'true');
    b.append(make('span', 'row-title', c.title), make('time', '', when(c.at)),
      make('span', 'row-last', c.banned ? 'Zbanowany' : c.from === 'admin' ? `Ty: ${c.last.replace(/\*\*|`/g, '')}` : c.unread ? `Nowe wiadomości: ${c.unread}` : 'Czeka na odpowiedź'));
    b.onclick = () => select(c);
    return b;
  }));
  if (!rows.length) {
    $('#list').append(make('p', 'hint', q ? 'Nic nie znaleziono.' : filter === 'waiting' ? 'Wszystko odpisane. Nowe pytania pojawią się tu same.' : 'Nie ma jeszcze pytań.'));
  }
  if (focused) $(`#list [data-id="${focused}"]`)?.focus();
}

async function refresh() {
  try {
    ({ conversations } = await api('/api/admin'));
    if (!inside) show(true);
    draw();
  } catch (e) { showError(e); }
}

$('#login form').addEventListener('submit', async e => {
  e.preventDefault();
  $('#login-status').textContent = '';
  try {
    await api('/api/admin', { action: 'login', code: $('#code').value });
    $('#code').value = '';
    await refresh();
  } catch (err) { $('#login-status').textContent = err.message; $('#code').select(); }
});
$('#logout').onclick = async () => {
  try { await api('/api/admin', { action: 'logout' }); show(false); } catch (e) { showError(e); }
};
$('#back').onclick = () => select(null);
$('#ban').onclick = async () => {
  const c = conversations.find(c => c.id === chat.id);
  if (!c || (!c.banned && !confirm('Zbanować ten czat? Użytkownik zobaczy, że został zbanowany, i będzie musiał zacząć nowy.'))) return;
  try { await api('/api/admin', { action: 'ban', id: c.id, banned: !c.banned }); await refresh(); } catch (e) { showError(e); }
};
$('#search').oninput = draw;
for (const b of document.querySelectorAll('[data-filter]')) b.onclick = () => {
  filter = b.dataset.filter;
  for (const o of document.querySelectorAll('[data-filter]')) o.setAttribute('aria-pressed', String(o === b));
  draw();
};

const box = composer($('#form'), async (value, images) => {
  const id = chat.id;
  await api('/api/admin', { action: 'reply', id, text: value, images });
  typedAt = 0;
  await chat.poll();
  await refresh();
}, showError);

text.addEventListener('input', () => {
  if (!chat.id || !text.value.trim() || Date.now() - typedAt < 4000) return;
  typedAt = Date.now();
  api('/api/admin', { action: 'typing', id: chat.id }).catch(() => {});
});
for (const b of document.querySelectorAll('.format button')) b.onclick = () => {
  const { selectionStart: a, selectionEnd: z, value } = text;
  const w = b.dataset.wrap;
  const start = w ? a : value.lastIndexOf('\n', a - 1) + 1;
  const picked = value.slice(start, z);
  const next = w ? w + picked + w : picked.split('\n').map(l => b.dataset.line + l).join('\n');
  text.setRangeText(next, start, z, 'end');
  if (w && !picked) text.setSelectionRange(a + w.length, a + w.length);
  text.focus();
  text.dispatchEvent(new Event('input'));
};

setInterval(() => { if (inside && !document.hidden) refresh(); }, 5000);
refresh();
