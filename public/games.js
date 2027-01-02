// Zakładka Games w menu: lista gier i jedna otwarta gra. Adres: #games albo np. #games/kolko, więc działa przycisk „wstecz”.
import { $, make } from './shared.js';
import { MARK, spin } from './mark.js';
import { write, writeHeading } from './write.js';
import { move } from './motion.js';
import { arrowKeys, paper as newPaper, pick } from './games/paper.js';
import three from './games/three.js';
import hangman from './games/hangman.js';
import four from './games/four.js';
import boxes from './games/boxes.js';
import sea from './games/sea.js';
import guess from './games/guess.js';

const GAMES = [three, hangman, four, boxes, sea, guess];
const LEVELS = ['Łatwo', 'Średnio', 'Trudno'];
const RESULT = {
  you: ['Wygrywasz!', 'Brawo, wygrywasz!', 'Ta runda jest Twoja'],
  vena: ['Tym razem ja', 'Wygrywam!', 'Ta runda jest moja'],
  draw: ['Remis', 'Remis. Jeszcze raz?'],
};

const KEY = 'gry'; // { kolko: { you, vena, draw, level, second } }: wyniki zostają w tej przeglądarce
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
const recordOf = id => (saved[id] ??= { you: 0, vena: 0, draw: 0, level: 1 });

/** onChange(): otwarto albo zamknięto grę. Zwraca { title, close, news }. */
export function gamesPage(onChange) {
  const box = $('#gry'), main = $('main'), out = $('#out'), fresh = $('#news');
  let game = null, shown = false, round = null;
  arrowKeys(box);

  function route() {
    const [, page, id] = location.hash.match(/^#(games)(?:\/(\w+))?$/) ?? [];
    round?.stop();
    round = null;
    game = GAMES.find(g => g.id === id) ?? null;
    shown = Boolean(page);
    main.classList.toggle('playing', shown);
    main.classList.toggle('in-game', Boolean(game));
    box.hidden = !shown;
    out.hidden = !game;
    if (!shown) fresh.hidden = true;
    for (const e of [$('#hello'), $('#messages'), $('.dock')]) e.inert = shown;
    if (shown) $('#play').setAttribute('aria-current', 'page'); else $('#play').removeAttribute('aria-current');
    box.replaceChildren();
    box.scrollTop = main.scrollTop = 0;
    if (game) open(game); else if (shown) list();
    onChange();
  }
  /** Nagłówek dostaje fokus, żeby klawiatura i czytnik ekranu wiedziały, że zmienił się widok. */
  function heading(el) { el.tabIndex = -1; el.focus({ preventScroll: true }); }

  function list() {
    const head = make('div', 'games-head'), h = make('h1', '', 'W co gramy?'), tiles = make('div', 'shelf');
    head.innerHTML = MARK;
    head.append(h);
    GAMES.forEach((g, i) => {
      const a = make('a', 'tile'), p = newPaper(100, 76, ''), { you, vena } = recordOf(g.id), text = make('span', 'tile-text');
      a.href = `#games/${g.id}`;
      p.el.removeAttribute('role');
      p.el.removeAttribute('aria-label');
      p.el.setAttribute('aria-hidden', 'true');
      text.append(make('b', '', g.name), you + vena ? scoreLine(you, vena) : make('small', '', g.about));
      a.append(p.el, text);
      a.style.animationDelay = `${i * 50}ms`;
      tiles.append(a);
      a.start = () => g.thumb((d, o = {}) => p.pen(d, { ...o, wait: 250 + i * 110 + (o.wait ?? 0) }));
    });
    box.append(head, tiles);
    for (const a of tiles.children) a.start();
    h.setAttribute('aria-label', h.textContent); // podczas pisania napis jest jeszcze niepełny
    writeHeading(h).then(() => { if (h.isConnected && !box.contains(document.activeElement)) heading(h); });
  }
  function scoreLine(you, vena) {
    const s = make('small', 'score');
    s.append('Ty ', make('i', 'you', String(you)), ', Vena ', make('i', 'vena', String(vena)));
    return s;
  }

  function open(g) {
    const record = recordOf(g.id), row = make('div', 'say'), line = make('p'), live = make('p', 'sr'), area = make('div', `area area-${g.id}`), foot = make('div', 'game-foot');
    row.innerHTML = MARK;
    line.setAttribute('aria-hidden', 'true'); // czytnik ekranu dostaje cały tekst naraz z live
    live.setAttribute('role', 'status');
    row.append(line, live);
    const count = make('p', 'tally'), buttons = make('div', 'game-buttons'), again = make('button', 'quiet', 'Od nowa'), total = make('p', 'total');
    again.type = 'button';
    again.onclick = start;
    buttons.append(again);
    foot.append(buttons, total, ...(g.levels ? [levels(record, () => start())] : []));
    box.append(row, count, area, foot);
    const h = make('h1', 'sr', g.name);
    box.prepend(h);
    heading(h);
    const showTotal = () => { total.replaceChildren(scoreLine(record.you, record.vena)); if (record.draw) total.append(`, remisy ${record.draw}`); };
    showTotal();

    let ink = null;
    function say(text) {
      if (live.textContent === text) return;
      ink?.stop();
      live.textContent = text;
      const next = make('span', '', text);
      line.replaceChildren(next);
      ink = write(next, null, () => {}, 16);
    }

    function start() {
      round?.stop();
      let on = true, mine = false, ended = false, spinner = null, keys = null;
      const timers = new Set();
      round = {
        stop() {
          on = false;
          spinner?.stop();
          for (const t of timers) clearTimeout(t);
          if (keys) document.removeEventListener('keydown', keys);
        },
      };
      // Po zamknięciu gry albo „Od nowa” stara runda po prostu już się nie budzi
      const alive = promise => new Promise(done => promise.then(v => { if (on) done(v); }));
      const wait = ms => new Promise(done => { const t = setTimeout(() => { timers.delete(t); if (on) done(); }, ms); timers.add(t); });
      area.replaceChildren();
      area.classList.remove('yours', 'over');
      for (const b of [...buttons.children]) if (b !== again) b.remove();
      again.textContent = 'Od nowa';
      again.className = 'quiet';
      count.replaceChildren();
      const ctx = {
        level: () => (g.levels ? record.level : 1),
        starts: record.second ? 'vena' : 'you',
        say, wait, live: alive,
        add(el) { area.append(el); return el; },
        paper(w, h, label, caption) {
          const p = newPaper(w, h, label), pen = p.pen;
          p.pen = (...args) => alive(pen(...args));
          if (!caption) { area.append(p.el); return p; }
          const figure = make('figure', 'sea');
          figure.append(p.el, make('figcaption', '', caption));
          area.append(figure);
          return p;
        },
        /** turn(): czy teraz gracz. turn(true): oddaje mu ruch. */
        turn(now) { if (now !== undefined) { mine = now; area.classList.toggle('yours', now); } return mine && on; },
        async think(part = 1) {
          say(part < 1 ? live.textContent : pick(['Mój ruch', 'Hmm…', 'Myślę…']));
          spinner = spin(row.querySelector('.mark'));
          await wait((520 + Math.random() * 480) * part);
          spinner.stop();
        },
        tally(label, a, b) {
          count.textContent = label;
          if (a !== undefined) count.append(' ', make('i', 'you', String(a)), ' : ', make('i', 'vena', String(b)));
        },
        button(label, run) { const b = make('button', 'quiet', label); b.type = 'button'; b.onclick = run; buttons.prepend(b); return b; },
        onKey(run) {
          keys = e => { if (!e.defaultPrevented && !e.target.closest('input[type=search], textarea') && !(e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph')))) run(e); };
          document.addEventListener('keydown', keys);
        },
        end(who, more) {
          if (ended) return;
          ended = true;
          mine = false;
          area.classList.remove('yours');
          area.classList.add('over');
          record[who]++;
          record.second = !record.second; // następną rundę zaczyna drugie
          store();
          showTotal();
          const text = pick(RESULT[who]);
          say(more ? `${text}${/[!?]$/.test(text) ? '' : '.'} ${more}` : text);
          again.textContent = 'Jeszcze raz';
          again.className = 'primary';
          move(again, [{ transform: 'scale(.9)' }, { transform: 'none' }]);
          if (area.contains(document.activeElement)) again.focus({ preventScroll: true });
        },
      };
      Promise.resolve(g.play(ctx)).catch(console.error);
    }
    start();
  }

  function levels(record, restart) {
    const set = Object.assign(make('fieldset', 'modes levels'), { innerHTML: '<legend class="sr">Poziom</legend>' });
    LEVELS.forEach((name, i) => {
      const label = make('label'), input = Object.assign(make('input', 'sr'), { type: 'radio', name: 'level', checked: record.level === i });
      label.append(input, name);
      label.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><path d="M1.500 5.400C18 2.900 34 2.500 52 3.700s33 1.700 46.500-.6"/></svg>');
      input.onchange = () => { record.level = i; store(); restart(); };
      set.append(label);
    });
    return set;
  }

  addEventListener('hashchange', route);
  out.onclick = () => { location.hash = 'games'; };
  return {
    title: () => (shown ? game?.name ?? 'Games' : null),
    close() {
      if (!shown) return;
      history.pushState(null, '', location.pathname + location.search);
      route();
    },
    /** W czacie pojawiła się odpowiedź, gdy ktoś grał. */
    news() { fresh.hidden = !shown; },
    start: route,
  };
}
