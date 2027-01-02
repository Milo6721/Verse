import { COLOR, GRAY, cross, dot, line, pick, pill } from './paper.js';
import { SEA, around, placeFleet, seaMove } from './brain.js';

const CELL = 24, at = k => 4 + k * CELL, mid = i => [at(i % SEA) + CELL / 2, at(Math.floor(i / SEA)) + CELL / 2];
const nameOf = i => `${'ABCDEFGH'[i % SEA]}${Math.floor(i / SEA) + 1}`;
const hull = (ship, gap = 3.500) => { const a = ship[0], b = ship.at(-1); return pill(at(a % SEA) + gap, at(Math.floor(a / SEA)) + gap, (b % SEA - a % SEA + 1) * CELL - 2 * gap, (Math.floor(b / SEA) - Math.floor(a / SEA) + 1) * CELL - 2 * gap, 8); };
function grid(p) {
  for (let k = 0; k <= SEA; k++) {
    p.pen(line(at(k), 4, at(k), at(SEA), .005), { color: GRAY, thick: .7, wait: k * 25, time: 260 });
    p.pen(line(4, at(k), at(SEA), at(k), .005), { color: GRAY, thick: .7, wait: k * 25, time: 260 });
  }
}

export default {
  id: 'statki',
  name: 'Statki',
  about: 'Zatop moją flotę',
  levels: true,
  thumb(pen) {
    for (let k = 0; k < 6; k++) { pen(line(20 + k * 12, 8, 20 + k * 12, 68), { color: GRAY, thick: .8, wait: k * 30 }); pen(line(20, 8 + k * 12, 80, 8 + k * 12), { color: GRAY, thick: .8, wait: k * 30 }); }
    pen(pill(34, 22, 32, 8, 4), { color: COLOR.you, wait: 320 });
    pen(cross(50, 26, 3.800), { color: COLOR.vena, wait: 760 });
    pen(cross(62, 26, 3.800), { color: COLOR.vena, wait: 980 });
    pen(dot(38, 50, 1.400), { color: COLOR.vena, wait: 1200 });
  },
  play({ level, starts, paper, turn, say, think, wait, end, tally, button }) {
    const hers = { ships: placeFleet(), seen: Array(SEA * SEA).fill(0) }, mine = { ships: placeFleet(), seen: Array(SEA * SEA).fill(0) };
    hers.p = paper(200, 200, 'Plansza Veny: tu strzelasz', 'Tu strzelasz');
    mine.p = paper(200, 200, 'Twoja plansza', 'Twoje statki');
    mine.p.el.setAttribute('role', 'img');
    grid(hers.p);
    grid(mine.p);
    const fleet = wait => mine.ships.forEach((s, i) => mine.p.pen(hull(s), { color: COLOR.you, tag: 'fleet', wait: wait + i * 90 }));
    fleet(380);
    const spots = hers.seen.map((_, i) => hers.p.spot(at(i % SEA), at(Math.floor(i / SEA)), CELL, CELL, `${nameOf(i)}: nieznane`, () => { if (turn() && !hers.seen[i]) shoot(i); }, cross(...mid(i), 6.500)));
    const move = button('Ustaw statki inaczej', () => { mine.p.erase('fleet'); mine.ships = placeFleet(); fleet(0); });
    const sunk = b => b.ships.filter(s => s.every(i => b.seen[i] === 3)).length;
    const score = () => tally('Zatopione', sunk(hers), sunk(mine));
    const SAY = { 1: 'pudło', 2: 'trafiony', 3: 'zatopiony' };
    score();

    /** Zaznacza strzał i zwraca: 1 pudło, 2 trafiony, 3 zatopiony. */
    async function mark(b, i, color) {
      const ship = b.ships.find(s => s.includes(i));
      b.seen[i] = ship ? 2 : 1;
      await b.p.pen(ship ? cross(...mid(i), 7) : dot(...mid(i), 2.200), { color, thick: ship ? 1.150 : 1 });
      if (!ship?.every(k => b.seen[k] === 2)) return b.seen[i];
      for (const k of ship) b.seen[k] = 3;
      if (b === hers) b.p.pen(hull(ship), { color });
      const near = [...new Set(ship.flatMap(around))].filter(k => !b.seen[k]); // statki się nie stykają, więc obok nic już nie ma
      await Promise.all(near.map((k, n) => { b.seen[k] = 1; return b.p.pen(dot(...mid(k), 1.300), { color, thick: .8, wait: 120 + n * 30, time: 90 }); }));
      return 3;
    }
    async function shoot(i) {
      move.remove();
      turn(false);
      const got = await mark(hers, i, COLOR.you);
      hers.seen.forEach((v, k) => { if (v) { spots[k].classList.add('taken'); spots[k].setAttribute('aria-label', `${nameOf(k)}: ${SAY[v]}`); } });
      score();
      if (sunk(hers) === hers.ships.length) return end('you');
      if (got === 1) { say('Pudło'); await wait(350); return vena(); }
      say(got === 3 ? 'Zatopiony! Strzelasz dalej' : 'Trafiony! Strzelasz dalej');
      turn(true);
    }
    async function vena(again) {
      move.remove();
      await think(again ? .7 : 1);
      const i = seaMove(mine.seen, mine.ships.filter(s => s.some(k => mine.seen[k] !== 3)).map(s => s.length), level());
      const got = await mark(mine, i, COLOR.vena);
      score();
      if (sunk(mine) === mine.ships.length) {
        hers.ships.filter(s => s.some(k => hers.seen[k] !== 3)).forEach((s, n) => hers.p.pen(hull(s), { color: COLOR.vena, wait: n * 120 }));
        return end('vena');
      }
      if (got === 1) { say(pick(['Nie trafiam. Twój strzał', 'U mnie pudło. Teraz Ty'])); return turn(true); }
      say(got === 3 ? 'Zatapiam! Strzelam dalej' : 'Trafiam! Strzelam dalej');
      await wait(700);
      vena(true);
    }
    if (starts === 'you') { say('Wybierz pole i strzelaj'); turn(true); } else vena();
  },
};
