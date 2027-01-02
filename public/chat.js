import { $, api, composer, isToday, make, thread } from './shared.js';
import { MARK } from './mark.js';
import { prepare, write } from './write.js';
import { render } from './text.js';
import { asText } from './blocks.js';
import { qaText, questionCard } from './questions.js';
import { waiting } from './waiting.js';
import { drawer } from './drawer.js';
import { move, reorder } from './motion.js';
import { closeViewer, reuse } from './images.js';
import { modelPicker } from './model.js';
import { swipeRows } from './swipe.js';
import { ask, askText } from './ask.js';
import { ICONS, iconButton } from './icons.js';
import { closeMenu, popMenu } from './menu.js';
import { canSpeak, speak, stopSpeaking } from './speak.js';
import { modeSwitch } from './mode.js';
import { NAME, START_WITH_AI, SUGGEST_AI_AFTER } from './config.js';

const KEY = 'rozmowy';
let saved = [];
try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
const store = () => { // 50 ostatnich rozmów i wszystkie przypięte
  let room = 50;
  try { localStorage.setItem(KEY, JSON.stringify(saved.filter(c => c.pin || room-- > 0))); } catch {}
};
const entry = id => saved.find(c => c.id === id);

const status = $('#status');
let fading = 0;
const showError = e => {
  clearTimeout(fading);
  if (e?.status === 404 && chat.id) { // admin usunął rozmowę albo minęło 90 dni
    saved = saved.filter(c => c.id !== chat.id);
    store();
    open(null);
    status.textContent = 'Ta rozmowa została usunięta.';
  } else {
    status.textContent = e ? e.message : '';
    if (e) fading = setTimeout(() => { status.textContent = ''; }, 8000);
  }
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
  closeMenu();
  stopSpeaking();
  $('#banned-title').append(render('Ten czat został zbanowany'));
  banInk = write($('#banned-title'), new Promise(done => setTimeout(done, 650)), () => {});
  $('#banned-new').focus();
}

let starting = false; // pierwsza wiadomość jest w drodze, a rozmowa nie ma jeszcze numeru
const chat = thread($('#messages'), '/api/chat', {
  seen: id => entry(id)?.seen ?? 0,
  waits: () => Boolean(wait.state),
  hurry: () => asking.has(chat.id),
  decorate,
  onRate: markRate,
  onError: showError,
  onAnswer(el) {
    const logo = wait.handOver(el);
    if (document.hidden) document.title = `Nowa odpowiedź · ${NAME}`;
    controls();
    return logo;
  },
  onWritten: () => controls(),
  onData(id, { count, last, pending, typing, banned, now, canAsk }) {
    showBan(banned);
    showTrouble();
    const c = entry(id);
    if (c && c.seen !== count) { c.seen = count; c.at = last?.at ?? c.at; store(); }
    if (banned || !(pending || last?.from === 'user')) wait.hide();
    else if (!stuck()) expect(typing || 'waiting');
    suggestAi(canAsk && !isAi() && !banned && !pending && !typing && last?.from === 'user' && now - last.at > SUGGEST_AI_AFTER * 60_000);
    controls();
    if (isAi() && !banned && !pending && last?.from === 'user') askAi();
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

// Kto odpowiada w rozmowie: Actual intelligence (pisze admin w panelu) albo Artificial intelligence (lib/ai.js)
const MODE = 'tryb';
let prefersAi = START_WITH_AI, switching = Promise.resolve();
try { prefersAi = (localStorage.getItem(MODE) ?? String(START_WITH_AI)) === 'true'; } catch {}
const isAi = () => (chat.id ? Boolean(entry(chat.id)?.ai) : prefersAi);
const setSwitch = modeSwitch($('#form'), pickMode);
const drawMode = () => setSwitch(isAi(), starting);
async function pickMode(ai) {
  const c = entry(chat.id);
  prefersAi = ai;
  try { localStorage.setItem(MODE, String(ai)); } catch {}
  if (c) c.ai = ai;
  drawMode();
  if (!c) return;
  store();
  trouble = null;
  switching = switching.then(() => api('/api/chat', { action: 'mode', id: c.id, ai: c.ai })).catch(e => { c.ai = !ai; store(); drawMode(); showError(e); });
  await switching;
  if (chat.id === c.id) await chat.poll(); // pytanie bez odpowiedzi przejmuje nowy tryb
}

const asking = new Set(); // rozmowy, w których AI właśnie odpowiada
let trouble = null; // { key, message }: pytanie, na które AI nie odpowiedziała
const questionKey = () => `${chat.id}:${chat.last?.n}`;
const stuck = () => isAi() && !chat.pending && trouble?.key === questionKey();
async function askAi() {
  const id = chat.id, key = questionKey();
  if (asking.has(id) || stuck()) return;
  asking.add(id);
  let state = null;
  await switching;
  try { ({ state } = await api('/api/chat', { action: 'ai', id })); } catch (e) { trouble = { key, message: e.message }; }
  asking.delete(id);
  if (state === 'off' && entry(id)) { entry(id).ai = false; store(); drawMode(); } // przełączono w innej karcie
  if (id === chat.id && state !== 'busy') await chat.poll();
}
/** Zamiast czekania: co się stało i co można zrobić. */
function showTrouble() {
  const old = chat.tail.querySelector('.trouble');
  if (!stuck()) return old?.parentElement.replaceChildren();
  if (old?.firstChild.textContent === trouble.message) return;
  const box = make('div', 'trouble'), retry = make('button', '', 'Spróbuj ponownie'), change = make('button', '', 'Przełącz na Actual intelligence');
  retry.type = change.type = 'button';
  retry.onclick = () => { trouble = null; showTrouble(); expect('waiting'); controls(); askAi(); };
  change.onclick = () => pickMode(false);
  box.append(make('p', '', trouble.message), retry, change);
  box.setAttribute('role', 'alert');
  wait.hide();
  chat.tail.innerHTML = MARK;
  chat.tail.append(box);
  chat.follow();
}
/** Długo nie ma odpowiedzi: pod kropkami pojawia się propozycja. Decyduje użytkownik, a „Poczekam” chowa ją do następnego pytania. */
const patient = new Set();
function suggestAi(on) {
  const old = chat.tail.querySelector('.away');
  if (!on || !wait.state || patient.has(questionKey())) return old?.remove();
  if (old) return;
  const box = make('div', 'trouble away'), change = make('button', '', 'Przełącz na Artificial intelligence'), stay = make('button', '', 'Poczekam');
  change.type = stay.type = 'button';
  change.onclick = () => { box.remove(); pickMode(true); };
  stay.onclick = () => { patient.add(questionKey()); box.remove(); if (!narrow.matches) $('#text').focus(); };
  box.append(make('p', '', 'Odpowiedź może jeszcze potrwać. Możesz poczekać albo od razu zapytać Artificial intelligence.'), change, stay);
  box.setAttribute('role', 'status');
  chat.tail.append(box);
  chat.follow();
}
const TITLE = document.title;
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = TITLE; });

/** Kwadrat zamiast strzałki: cofa pytanie, na które nikt jeszcze nie odpisał, albo od razu pokazuje całą odpowiedź. */
function controls() {
  const waits = Boolean((wait.state || stuck()) && chat.id && !chat.pending && chat.last?.m.from === 'user');
  $('#messages').classList.toggle('waits', waits);
  if (chat.writing) box.onStop('Pokaż od razu całą odpowiedź', chat.skip);
  else if (waits) box.onStop('Cofnij pytanie', takeBack);
  else box.onStop();
  showQuestions();
}
// Pytania od admina zajmują miejsce pola pisania, dopóki ktoś nie odpowie albo ich nie zamknie
const closedQuestions = new Set();
const keyOf = asked => `${chat.id}:${asked.n}`;
const questions = questionCard($('#form'), {
  onDone: qa => sendMessage(qaText(qa), undefined, [], qa).catch(showError),
  onClose(key) { closedQuestions.add(key); showQuestions(); if (!narrow.matches) $('#text').focus(); },
});
function showQuestions() {
  const asked = chat.asked, closed = asked && closedQuestions.has(keyOf(asked));
  for (const line of document.querySelectorAll('#messages .is-ask')) {
    const mine = asked?.el.contains(line), open = line.querySelector('.ask-open');
    line.classList.toggle('past', !mine);
    open.disabled = !closed || !mine;
    if (!mine) { open.lastElementChild.textContent = open.title; continue; }
    open.lastElementChild.textContent = closed ? 'Odpowiedz na pytania' : 'Odpowiedz poniżej';
    open.onclick = () => { closedQuestions.delete(keyOf(asked)); showQuestions(); };
  }
  if (asked && !closed) questions.show(keyOf(asked), asked.items); else questions.hide();
}
let taking = false;
async function takeBack() {
  if (taking) return;
  taking = true;
  const id = chat.id, mine = chat.visit, { m, n } = chat.last;
  try {
    const images = (await Promise.all((m.images ?? []).map(reuse))).filter(Boolean); // zanim znikną z serwera
    const { empty } = await api('/api/chat', { action: 'take', id, n });
    if (empty) saved = saved.filter(c => c.id !== id);
    store();
    const here = mine === chat.visit;
    if (here && empty) open(null);
    else if (here) await chat.poll();
    draw();
    if (here && !m.again && !m.qa) box.restore(m.text, images); // po cofnięciu odpowiedzi pytania wracają same
  } catch (e) {
    if (mine === chat.visit) { showError(e); chat.poll(); }
  }
  taking = false;
}
async function again() {
  const mine = chat.visit, undo = chat.preview({ from: 'user', text: '', again: true });
  stopSpeaking();
  expect('waiting');
  controls();
  try {
    await api('/api/chat', { action: 'again', id: chat.id });
    if (mine === chat.visit) await chat.poll();
  } catch (e) {
    if (mine !== chat.visit) return;
    undo();
    wait.hide();
    controls();
    showError(e);
  }
}

// Przyciski pod wiadomościami
function decorate(el, m, n) {
  if (m.again) return;
  const foot = el.querySelector('.foot');
  if (m.from === 'user') return foot.prepend(iconButton('tool edit', 'Edytuj pytanie', 'pencil', takeBack));
  const rate = (value, label, icon) => {
    const b = iconButton('tool rate', label, icon, () => {
      const next = b.getAttribute('aria-pressed') === 'true' ? 0 : value;
      chat.rate(n, next);
      if (next) move(b.firstElementChild, [{ transform: 'none' }, { transform: `translateY(${-5 * value}px) rotate(${-14 * value}deg) scale(1.18)`, offset: .4 }, { transform: 'none' }], { duration: 420 });
      api('/api/chat', { action: 'rate', id: chat.id, n, value: next }).catch(showError);
    });
    b.dataset.value = value;
    b.setAttribute('aria-pressed', 'false');
    return b;
  };
  const voice = canSpeak && m.text && iconButton('tool', 'Czytaj na głos', 'speak', () => {
    if (voice.classList.contains('said')) return stopSpeaking();
    speak(m.text, () => show(false));
    show(true);
  });
  const show = on => {
    voice.classList.toggle('said', on);
    voice.innerHTML = ICONS[on ? 'stop' : 'speak'];
    voice.title = on ? 'Przestań czytać' : 'Czytaj na głos';
    voice.setAttribute('aria-label', voice.title);
  };
  // Przyciski do wyboru wysyłają swój napis jako wiadomość, a zadania pamiętają, co odhaczono
  for (const b of el.querySelectorAll('.choice')) b.onclick = () => { if (!chat.pending) sendMessage(b.textContent, undefined, []).catch(showError); };
  remember(el, n);
  foot.querySelector('time').before(...[rate(1, 'Dobra odpowiedź', 'up'), rate(-1, 'Słaba odpowiedź', 'down'), voice, iconButton('tool redo', 'Poproś o inną odpowiedź', 'again', again)].filter(Boolean));
}
function remember(el, n) {
  const boxes = [...el.querySelectorAll('.task input')], id = chat.id, done = entry(id)?.ticks?.[n];
  boxes.forEach((box, i) => {
    if (done) box.checked = done.includes(i);
    box.onchange = () => {
      const c = entry(id);
      if (!c) return;
      (c.ticks ??= {})[n] = boxes.flatMap((b, k) => (b.checked ? [k] : []));
      store();
    };
  });
}
function markRate(el, value) {
  for (const b of el.querySelectorAll('.rate')) b.setAttribute('aria-pressed', String(Number(b.dataset.value) === value));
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
async function remove(c, button = {}) {
  button.disabled = true;
  try { await api('/api/chat', { action: 'delete', id: c.id }); } catch (e) {
    if (e.status !== 404) { button.disabled = false; return showError(e); } // 404: już jej nie ma
  }
  swipe.close();
  saved = saved.filter(s => s !== c);
  store();
  if (chat.id === c.id) open(null); else draw();
}

const canShare = Boolean(navigator.share) && matchMedia('(hover: none)').matches;
/** Cała rozmowa jako zwykły tekst: na telefonie do udostępnienia, na komputerze do pobrania. */
async function exportChat(c) {
  try {
    const { messages } = await api(`/api/chat?id=${c.id}&after=0`);
    const day = new Intl.DateTimeFormat('pl', { dateStyle: 'medium', timeStyle: 'short' });
    const text = [c.title, ...messages.filter(m => m.text || m.images || m.blocks).map(m => `${m.from === 'user' ? 'Ty' : m.ai ? `${NAME} (Artificial)` : NAME}, ${day.format(m.at)}\n${[asText(m), m.images && `[obrazy: ${m.images.length}]`].filter(Boolean).join('\n')}`)].join('\n\n');
    if (canShare) {
      try { return await navigator.share({ title: c.title, text }); } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    Object.assign(document.createElement('a'), { href: url, download: `${c.title.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'Rozmowa'}.txt` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { showError(e); }
}
const rowMenu = (c, button) => popMenu(button, c.title, [
  { label: c.pin ? 'Odepnij' : 'Przypnij', icon: 'pin', run() { c.pin = !c.pin || undefined; store(); draw(); } },
  { label: 'Zmień nazwę', icon: 'pencil', async run() {
    const title = await askText('Nazwa rozmowy', 'Zapisz', c.title, 80);
    if (title) { c.title = title; store(); draw(); }
  } },
  { label: canShare ? 'Udostępnij' : 'Pobierz', icon: canShare ? 'share' : 'save', run: () => exportChat(c) },
  { label: 'Usuń', icon: 'trash', danger: true, async run() { if (await ask('Usunąć tę rozmowę? Nie da się jej odzyskać.', 'Usuń')) remove(c); } },
]);

function conversationRow(c) {
  const row = make('div', c.id === swipe.openId ? 'conv swipe open' : 'conv swipe');
  row.dataset.chat = c.id;
  const b = make('button', 'pick');
  b.type = 'button';
  b.append(make('span', '', c.title));
  if (c.id === chat.id) b.setAttribute('aria-current', 'true');
  b.onclick = () => open(c.id);
  const more = iconButton('more', `Opcje rozmowy: ${c.title}`, 'more', () => rowMenu(c, more));
  more.title = 'Opcje';
  const trash = make('button', 'trash', 'Usuń'); // po przesunięciu w lewo
  trash.type = 'button';
  trash.tabIndex = -1;
  trash.onclick = () => remove(c, trash);
  row.append(b, more, trash);
  return row;
}

const DAY = 24 * 3600 * 1000;
function group({ at = 0, pin }) {
  if (pin) return 'Przypięte';
  if (isToday(at)) return 'Dzisiaj';
  if (isToday(at + DAY)) return 'Wczoraj';
  return Date.now() - at < 7 * DAY ? 'Ostatnie 7 dni' : 'Wcześniej';
}
function draw() {
  $('main').classList.toggle('empty', !chat.id && !starting);
  $('#title').textContent = entry(chat.id)?.title || '';
  drawMode();
  if (swipe.moving) return;
  const q = $('#search').value.trim().toLowerCase();
  const found = saved.filter(c => c.title.toLowerCase().includes(q)).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const nodes = [];
  const change = () => $('#list').replaceChildren(...nodes);
  for (const label of ['Przypięte', 'Dzisiaj', 'Wczoraj', 'Ostatnie 7 dni', 'Wcześniej']) {
    const rows = found.filter(c => group(c) === label);
    if (rows.length) nodes.push(make('h2', '', label), ...rows.map(conversationRow));
  }
  if (!nodes.length) nodes.push(make('p', 'hint', q ? 'Nic nie znaleziono.' : 'Tu pojawią się Twoje rozmowy.'));
  reorder($('#list'), change);
}

// Przejście między ekranem startowym a rozmową: pole pisania płynie na nowe miejsce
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
  chat.tail.replaceChildren();
  stopSpeaking();
  showBan(false);
  showError(null);
  showExamples(null);
  const wasEmpty = $('main').classList.contains('empty');
  chat.open(id);
  controls();
  if (wasEmpty === !id) draw(); else crossOver(draw);
  if (!id && !wasEmpty) greet();
  if (narrow.matches) toggleMenu(false);
  $('#text').focus();
}

async function sendMessage(text, images, previews, qa) {
  const current = chat.id, mine = chat.visit, waited = wait.state, ai = isAi();
  let logo = null;
  if (!current) {
    logo = $('#hello .mark')?.getBoundingClientRect();
    starting = true;
    showExamples(null);
    crossOver(draw);
  }
  const undo = chat.preview({ from: 'user', text, images: previews, qa });
  expect(waited || 'waiting', logo);
  controls();
  let id;
  try { ({ id } = await api('/api/chat', qa ? { action: 'answer', id: current, qa } : { id: current || undefined, text, images, ai })); } catch (e) {
    if (mine === chat.visit) {
      undo();
      if (!waited) wait.hide();
      controls();
      if (!current) { starting = false; crossOver(draw); greet(); } else if (e.status === 403) chat.poll();
    }
    throw e;
  }
  if (!current) {
    saved.unshift({ id, title: text.slice(0, 80) || 'Obraz', at: Date.now(), seen: 0, ai });
    store();
  }
  if (mine !== chat.visit) return draw(); // w międzyczasie otwarto inną rozmowę
  const loading = current ? chat.poll() : chat.adopt(id);
  starting = false;
  draw();
  await loading;
}
const box = composer($('#form'), sendMessage, showError);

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
