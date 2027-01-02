import { COLOR, GRAY, cross, line, pick, ring } from './paper.js';
import { WORDS } from './words.js';
import { make } from '../shared.js';
import { write } from '../write.js';

const LETTERS = [...'AĄBCĆDEĘFGHIJKLŁMNŃOÓPRSŚTUWYZŹŻ'];
const LIVES = [10, 8, 6]; // ile pomyłek kończy grę: łatwo, średnio, trudno
const parts = () => [line(22, 122, 92, 122), line(42, 122, 42, 10), line(42, 10, 104, 10), line(42, 34, 66, 10), line(104, 10, 104, 27),
  ring(104, 38, 11), line(104, 50, 104, 84), line(104, 58, 88, 73), line(104, 58, 120, 73), line(104, 84, 90, 107), line(104, 84, 118, 107)];
const plural = k => (k === 1 ? 'pomyłka' : k % 10 > 1 && k % 10 < 5 && (k % 100 < 12 || k % 100 > 14) ? 'pomyłki' : 'pomyłek');

let last = '';
export default {
  id: 'wisielec',
  name: 'Wisielec',
  about: 'Zgadnij słowo litera po literze',
  levels: true,
  thumb(pen) {
    for (const [i, d] of [line(24, 60, 46, 60), line(31, 60, 31, 12), line(31, 12, 54, 12), line(31, 22, 41, 12), line(54, 12, 54, 19), ring(54, 24.500, 5)].entries()) pen(d, { color: COLOR.vena, wait: i * 190 });
    for (let i = 0; i < 3; i++) pen(line(62 + i * 9, 60, 68 + i * 9, 60), { color: GRAY, wait: 150 + i * 60 });
    pen(line(63, 55, 65, 48) + line(65, 48, 67, 55) + line(64, 53, 66.500, 53), { color: COLOR.you, wait: 1250 });
  },
  async play({ level, paper, add, turn, say, end, tally, onKey, live }) {
    const all = Object.entries(WORDS).flatMap(([kind, words]) => words.map(word => ({ kind, word: word.toLocaleUpperCase('pl') })));
    const fits = [w => w.word.length <= 6, w => w.word.length >= 5 && w.word.length <= 9, w => w.word.length >= 7][level()];
    const fitting = all.filter(w => fits(w) && w.word !== last);
    const { kind, word } = pick(fitting.length ? fitting : all), lives = LIVES[level()], hard = level() === 2;
    last = word;
    const p = paper(150, 130, 'Szubienica: po każdej pomyłce przybywa kreska'), steps = parts(), keys = new Map();
    const row = add(make('div', 'slots')), board = add(make('div', 'keys'));
    const slots = [...word].map(() => { const s = make('span', 'slot'); s.append(make('span', 'letter')); row.append(s); return s; });
    const known = new Set(); // odgadnięte litery; na ekranie mogą się jeszcze pisać
    let misses = 0, over = false;
    const spell = () => { row.setAttribute('aria-label', `Słowo: ${[...word].map(l => (known.has(l) ? l : 'puste')).join(', ')}`); };
    row.setAttribute('role', 'img');
    spell();
    const hint = `${hard ? '' : `${kind}, `}${word.length} liter${word.length < 5 ? 'y' : ''}`;
    tally(hint[0].toUpperCase() + hint.slice(1));
    say('Zgadnij moje słowo');
    turn(true);

    function reveal(slot, letter, color) {
      const el = slot.firstChild;
      el.textContent = letter;
      el.style.color = color;
      return write(el, null, () => {}, 30).done;
    }
    for (const letter of LETTERS) {
      const b = make('button', 'key', letter);
      b.type = 'button';
      b.onclick = () => guess(letter);
      keys.set(letter, b);
      board.append(b);
    }
    onKey(e => { const letter = e.key.length === 1 && e.key.toLocaleUpperCase('pl'); if (keys.has(letter)) guess(letter); });

    async function guess(letter) {
      const b = keys.get(letter), good = word.includes(letter);
      if (over || b.disabled) return;
      b.disabled = true;
      b.classList.add(good ? 'good' : 'wrong');
      b.setAttribute('aria-label', `${letter}: ${good ? 'jest' : 'nie ma'}`);
      b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 40 40" aria-hidden="true"><path pathLength="1" d="${good ? ring(20, 20, 16) : cross(20, 20, 11)}"/></svg>`);
      if (good) {
        known.add(letter);
        spell();
        const found = slots.filter((_, i) => word[i] === letter), done = found.map(s => reveal(s, letter, COLOR.you));
        const solved = over = [...word].every(l => known.has(l));
        say(over ? 'Zgadza się' : pick(['Jest!', 'Tak', 'Dobrze']));
        await live(Promise.all(done));
        if (solved) end('you');
        return;
      }
      const from = Math.ceil(misses * steps.length / lives), to = Math.ceil(++misses * steps.length / lives), lost = misses === lives;
      over = lost;
      const rest = lives - misses;
      say(lost ? 'Koniec' : `Nie ma. ${rest === 1 ? 'Została' : rest % 10 > 1 && rest % 10 < 5 && (rest < 12 || rest > 14) ? 'Zostały' : 'Zostało'} ${rest} ${plural(rest)}`);
      for (const d of steps.slice(from, to)) await p.pen(d, { color: COLOR.vena, thick: 1.150 });
      if (!lost) return;
      await live(Promise.all(slots.map((s, i) => known.has(word[i]) || reveal(s, word[i], COLOR.vena))));
      row.setAttribute('aria-label', `Słowo: ${word}`);
      end('vena', `To było: ${word.toLocaleLowerCase('pl')}`);
    }
  },
};
