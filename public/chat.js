import { $, api, composer, isToday, make, thread } from './shared.js';
import { MARK } from './mark.js';
import { makeDots } from './dots.js';
import { render, write } from './write.js';
import { closeViewer } from './images.js';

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

// Słowa pokazywane po kolei, gdy pytanie czeka na odpowiedź. Można dopisać własne.
const WORDS = ['Thinking', 'Reversing', 'Pondering', 'Versing', 'Conversing', 'Musing', 'Traversing', 'Rhyming', 'Rehearsing', 'Scribbling'];
let step = 0, question = null;
function changingWord(asked) {
  if (asked !== question) { question = asked; step = 0; }
  const p = make('p');
  const show = () => {
    const word = make('span', 'word', WORDS[step % WORDS.length]);
    word.lang = 'en';
    word.setAttribute('aria-hidden', 'true');
    p.replaceChildren(make('span', 'sr', 'Czekamy na odpowiedź'), word);
  };
  show();
  const timer = setInterval(() => {
    if (!p.isConnected) return clearInterval(timer);
    step++;
    show();
  }, 3000);
  return p;
}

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

let tailState = '';
const chat = thread($('#messages'), '/api/chat', {
  seen: id => entry(id)?.seen ?? 0,
  onError: showError,
  onData(id, { count, last, typing, banned, tail }) {
    showBan(banned);
    const c = entry(id);
    if (c && c.seen !== count) { c.seen = count; c.at = last?.at ?? c.at; store(); }
    const state = banned || last?.from !== 'user' ? '' : typing ? 'typing' : 'waiting';
    if (state === tailState && (tail.firstChild || !state)) return;
    tailState = state;
    if (!state) return tail.replaceChildren();
    if (!tail.firstChild) {
      tail.innerHTML = MARK;
      tail.append(makeDots());
    }
    // Zmieniamy tylko tempo, więc kółko i kropki nie przeskakują.
    for (const e of tail.querySelectorAll('.ring, .dots i')) for (const a of e.getAnimations()) a.updatePlaybackRate(typing ? 1.25 : 1);
    tail.querySelector('p')?.remove();
    tail.append(typing ? make('p', '', 'Ktoś właśnie pisze odpowiedź') : changingWord(last.at));
    $('#messages').scrollTop = $('#messages').scrollHeight;
  },
});

const narrow = matchMedia('(max-width: 860px)');
function toggleMenu(open) {
  document.body.classList.toggle(narrow.matches ? 'menu-open' : 'menu-closed', narrow.matches ? open : !open);
  $('#menu').setAttribute('aria-expanded', String(open));
}
const menuIsOpen = () => (narrow.matches ? document.body.classList.contains('menu-open') : !document.body.classList.contains('menu-closed'));

function draw() {
  $('main').classList.toggle('empty', !chat.id);
  $('#title').textContent = entry(chat.id)?.title || '';
  const q = $('#search').value.trim().toLowerCase();
  const found = saved.filter(c => c.title.toLowerCase().includes(q));
  const nodes = [];
  for (const [label, rows] of [['Dzisiaj', found.filter(c => isToday(c.at ?? 0))], ['Wcześniej', found.filter(c => !isToday(c.at ?? 0))]]) {
    if (!rows.length) continue;
    nodes.push(make('h2', '', label));
    for (const c of rows) {
      const row = make('div', 'conv');
      const b = make('button', 'pick', c.title);
      b.type = 'button';
      if (c.id === chat.id) b.setAttribute('aria-current', 'true');
      b.onclick = () => open(c.id);
      const x = make('button', 'remove', '×');
      x.type = 'button';
      x.setAttribute('aria-label', `Usuń rozmowę: ${c.title}`);
      x.onclick = async () => {
        if (!confirm('Usunąć tę rozmowę? Nie da się jej odzyskać.')) return;
        x.disabled = true;
        try { await api('/api/chat', { action: 'delete', id: c.id }); } catch (e) {
          if (e.status !== 404) { x.disabled = false; return showError(e); } // 404: już jej nie ma
        }
        saved = saved.filter(s => s !== c);
        store();
        if (chat.id === c.id) open(null); else draw();
      };
      row.append(b, x);
      nodes.push(row);
    }
  }
  if (!nodes.length) nodes.push(make('p', 'hint', q ? 'Nic nie znaleziono.' : 'Tu pojawią się Twoje rozmowy.'));
  $('#list').replaceChildren(...nodes);
}

function open(id) {
  showBan(false);
  showError(null);
  showExamples(null);
  chat.open(id);
  draw();
  if (narrow.matches) toggleMenu(false);
  $('#text').focus();
}

const box = composer($('#form'), async (text, images) => {
  const current = chat.id;
  const { id } = await api('/api/chat', { id: current || undefined, text, images }).catch(e => { if (e.status === 403) chat.poll(); throw e; });
  if (current) return chat.id === current ? chat.poll() : undefined;
  saved.unshift({ id, title: text.slice(0, 80) || 'Obraz', at: Date.now(), seen: 0 });
  store();
  const loading = chat.open(id);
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
  $('#examples').replaceChildren(...(EXAMPLES[topic] ?? []).map(text => {
    const b = make('button', '', text.replace(/: $/, ''));
    b.type = 'button';
    b.onclick = () => { showExamples(null); box.set(text); };
    return b;
  }));
}
for (const t of topics) t.onclick = () => showExamples(t.getAttribute('aria-expanded') === 'true' ? null : t.dataset.topic);
$('#new').onclick = $('#banned-new').onclick = () => open(null);
$('#search').oninput = draw;
$('#menu').onclick = () => toggleMenu(!menuIsOpen());
$('#shade').onclick = () => toggleMenu(false);
$('#menu').setAttribute('aria-expanded', String(menuIsOpen()));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && narrow.matches) toggleMenu(false); });
draw();
