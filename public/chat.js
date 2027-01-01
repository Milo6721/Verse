import { $, api, composer, isToday, make, thread } from './shared.js';
import { MARK } from './mark.js';
import { prepare, render, write } from './write.js';
import { waiting } from './waiting.js';
import { drawer } from './drawer.js';
import { move, reorder } from './motion.js';
import { closeViewer } from './images.js';
import { modelPicker } from './model.js';
import { swipeRows } from './swipe.js';
import { ask } from './ask.js';

const KEY = 'rozmowy';
let saved = [];
try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved.slice(0, 50))); } catch {} };
const entry = id => saved.find(c => c.id === id);

const status = $('#status');
const showError = e => {
  if (e?.status === 404 && chat.id) { // admin usunął rozmowę albo minęło 90 dni
    saved = saved.filter(c => c.id !== chat.id);
    store();
    open(null);
    status.textContent = 'Ta rozmowa została usunięta.';
  } else status.textContent = e ? e.message : '';
};

let banInk = null;
function showBan(banned) {
  const box = $('#banned');
  if (box.hidden === !banned) return;
  box.hidden = !banned;
  for (const e of [$('main'), $('#side')]) e.inert = banned;
  banInk?.stop();
  $('#banned-title').replaceChildren();
  if (!banned) return;
  closeViewer();
  $('#banned-title').append(render('Ten czat został zbanowany'));
  banInk = write($('#banned-title'), new Promise(done => setTimeout(done, 650)), () => {});
  $('#banned-new').focus();
}

const chat = thread($('#messages'), '/api/chat', {
  seen: id => entry(id)?.seen ?? 0,
  onError: showError,
  onAnswer: el => wait.handOver(el),
  onData(id, { count, last, pending, typing, banned }) {
    showBan(banned);
    const c = entry(id);
    if (c && c.seen !== count) { c.seen = count; c.at = last?.at ?? c.at; store(); }
    if (banned || !(pending || last?.from === 'user')) return wait.hide();
    expect(typing ? 'typing' : 'waiting');
  },
});
const wait = waiting(chat.tail);
function expect(state, logo) {
  const fresh = !wait.state;
  wait.show(state, logo);
  if (!fresh) return;
  prepare($('#messages'));
  chat.follow();
}

const narrow = matchMedia('(max-width: 820px)');
function toggleMenu(open) {
  document.body.classList.toggle(narrow.matches ? 'menu-open' : 'menu-closed', narrow.matches ? open : !open);
  $('#menu').setAttribute('aria-expanded', String(open));
}
const menuIsOpen = () => (narrow.matches ? document.body.classList.contains('menu-open') : !document.body.classList.contains('menu-closed'));

// Wybór modelu: na komputerze w polu pisania, na telefonie na górnym pasku
const picker = modelPicker();
const placePicker = () => (narrow.matches ? $('#title').after(picker) : $('.tools').prepend(picker));
narrow.addEventListener('change', placePicker);
placePicker();

// Powitanie pisze się odręcznie za każdym razem, gdy pojawia się ekran startowy
async function greet() {
  const h = make('h1', 'unwritten', 'Co słychać?');
  $('#hello').innerHTML = MARK;
  $('#hello').append(h);
  await document.fonts.ready;
  if (!h.isConnected) return;
  const { width, height } = h.getBoundingClientRect();
  h.style.cssText = `min-width: ${Math.ceil(width)}px; min-height: ${Math.ceil(height)}px`; // napis nie przesuwa się w trakcie
  write(h, null, () => {}, 42);
  h.classList.remove('unwritten');
}

const swipe = swipeRows($('#list'));
async function remove(c, button) {
  button.disabled = true;
  try { await api('/api/chat', { action: 'delete', id: c.id }); } catch (e) {
    if (e.status !== 404) { button.disabled = false; return showError(e); } // 404: już jej nie ma
  }
  swipe.close();
  saved = saved.filter(s => s !== c);
  store();
  if (chat.id === c.id) open(null); else draw();
}

const TRASH = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.500h12M8 5.300V3.800h4v1.500M5.500 5.500l.7 9.200a2 2 0 0 0 2 1.800h3.600a2 2 0 0 0 2-1.800l.7-9.200"/></svg>';
function conversationRow(c) {
  const row = make('div', c.id === swipe.openId ? 'conv swipe open' : 'conv swipe');
  row.dataset.chat = c.id;
  const b = make('button', 'pick');
  b.type = 'button';
  b.append(make('span', '', c.title));
  if (c.id === chat.id) b.setAttribute('aria-current', 'true');
  b.onclick = () => open(c.id);
  const x = make('button', 'remove');
  x.type = 'button';
  x.innerHTML = TRASH;
  x.setAttribute('aria-label', `Usuń rozmowę: ${c.title}`);
  x.onclick = async () => { if (await ask('Usunąć tę rozmowę? Nie da się jej odzyskać.', 'Usuń')) remove(c, x); };
  const trash = make('button', 'trash', 'Usuń'); // po przesunięciu w lewo
  trash.type = 'button';
  trash.tabIndex = -1;
  trash.onclick = () => remove(c, trash);
  row.append(b, x, trash);
  return row;
}

const DAY = 24 * 3600 * 1000;
function group({ at = 0 }) {
  if (isToday(at)) return 'Dzisiaj';
  if (isToday(at + DAY)) return 'Wczoraj';
  return Date.now() - at < 7 * DAY ? 'Ostatnie 7 dni' : 'Wcześniej';
}
function draw() {
  $('main').classList.toggle('empty', !chat.id && !starting);
  $('#title').textContent = entry(chat.id)?.title || '';
  if (swipe.moving) return;
  const q = $('#search').value.trim().toLowerCase();
  const found = saved.filter(c => c.title.toLowerCase().includes(q));
  const nodes = [];
  const change = () => $('#list').replaceChildren(...nodes);
  for (const label of ['Dzisiaj', 'Wczoraj', 'Ostatnie 7 dni', 'Wcześniej']) {
    const rows = found.filter(c => group(c) === label);
    if (rows.length) nodes.push(make('h2', '', label), ...rows.map(conversationRow));
  }
  if (!nodes.length) nodes.push(make('p', 'hint', q ? 'Nic nie znaleziono.' : 'Tu pojawią się Twoje rozmowy.'));
  reorder($('#list'), change);
}

// Przejście między ekranem startowym a rozmową: pole pisania płynie na nowe miejsce
let starting = false;
function crossOver(change) {
  const top = () => $('#form').getBoundingClientRect().top;
  const before = top();
  change();
  const way = before - top();
  if (Math.abs(way) > 1) move($('.dock'), [{ transform: `translateY(${way}px)` }, { transform: 'none' }], { duration: 520 });
}

function open(id) {
  starting = false;
  wait.hide();
  showBan(false);
  showError(null);
  showExamples(null);
  const wasEmpty = $('main').classList.contains('empty');
  chat.open(id);
  if (wasEmpty === !id) draw(); else crossOver(draw);
  if (!id && !wasEmpty) greet();
  if (narrow.matches) toggleMenu(false);
  $('#text').focus();
}

const box = composer($('#form'), async (text, images, previews) => {
  const current = chat.id, mine = chat.visit, waited = wait.state;
  let logo = null;
  if (!current) {
    logo = $('#hello .mark')?.getBoundingClientRect();
    starting = true;
    showExamples(null);
    crossOver(draw);
  }
  const undo = chat.preview({ from: 'user', text, images: previews });
  expect(waited || 'waiting', logo);
  let id;
  try { ({ id } = await api('/api/chat', { id: current || undefined, text, images })); } catch (e) {
    if (mine === chat.visit) {
      undo();
      if (!waited) wait.hide();
      if (!current) { starting = false; crossOver(draw); greet(); } else if (e.status === 403) chat.poll();
    }
    throw e;
  }
  if (!current) {
    saved.unshift({ id, title: text.slice(0, 80) || 'Obraz', at: Date.now(), seen: 0 });
    store();
  }
  if (mine !== chat.visit) return draw(); // w międzyczasie otwarto inną rozmowę
  const loading = current ? chat.poll() : chat.adopt(id);
  starting = false;
  draw();
  await loading;
}, showError);

const EXAMPLES = {
  explain: ['Wyjaśnij mi prosto, czym jest inflacja', 'Wyjaśnij mi prosto, skąd się bierze zorza polarna', 'Wyjaśnij mi prosto, jak działa kredyt hipoteczny'],
  write: ['Pomóż mi napisać mail z reklamacją', 'Pomóż mi napisać życzenia urodzinowe', 'Pomóż mi napisać ogłoszenie o sprzedaży roweru'],
  advise: ['Co lepiej wybrać: kot czy pies?', 'Co lepiej wybrać na studia: laptop czy tablet?', 'Co lepiej wybrać na urlop: góry czy morze?'],
  check: ['Popraw błędy w tym tekście: ', 'Skróć ten tekst o połowę: ', 'Napisz to samo bardziej oficjalnie: '],
};
const topics = document.querySelectorAll('[data-topic]');
function showExamples(topic) {
  for (const t of topics) t.setAttribute('aria-expanded', String(t.dataset.topic === topic));
  $('#examples').hidden = !topic;
  $('#examples').replaceChildren(...(EXAMPLES[topic] ?? []).map((text, i) => {
    const b = make('button', '', text.replace(/: $/, ''));
    b.type = 'button';
    b.style.animationDelay = `${i * 45}ms`;
    b.onclick = () => { showExamples(null); box.set(text); };
    return b;
  }));
}
for (const t of topics) t.onclick = () => showExamples(t.getAttribute('aria-expanded') === 'true' ? null : t.dataset.topic);
for (const b of ['#new', '#bar-new', '#banned-new']) $(b).onclick = () => open(null);
$('#search').oninput = draw;
$('#menu').onclick = () => toggleMenu(true);
$('#close').onclick = $('#shade').onclick = () => { toggleMenu(false); $('#menu').focus(); };
$('#menu').setAttribute('aria-expanded', String(menuIsOpen()));
drawer({ main: $('main'), side: $('#side'), enabled: () => narrow.matches, isOpen: menuIsOpen, toggle: toggleMenu });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && narrow.matches) toggleMenu(false); });
draw();
greet();
