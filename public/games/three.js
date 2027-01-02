import { COLOR, GRAY, cross, line, pick, ring } from './paper.js';
import { threeMove, threeWon } from './brain.js';

const mid = i => [36 + i % 3 * 64, 36 + Math.floor(i / 3) * 64];

export default {
  id: 'kolko',
  name: 'Kółko i krzyżyk',
  about: 'Trzy w linii wygrywają',
  levels: true,
  thumb(pen) {
    for (const [i, d] of [line(41, 8, 41, 67), line(59, 8, 59, 67), line(21, 28, 79, 28), line(21, 47, 79, 47)].entries()) pen(d, { color: GRAY, wait: i * 60 });
    pen(cross(50, 37.500, 6), { color: COLOR.you, wait: 420 });
    pen(ring(68, 17, 6), { color: COLOR.vena, wait: 700 });
    pen(cross(31, 57, 6), { color: COLOR.you, wait: 980 });
  },
  play({ level, starts, paper, turn, say, think, end }) {
    const p = paper(200, 200, 'Plansza do gry w kółko i krzyżyk'), b = Array(9).fill(0);
    for (const [i, d] of [line(68, 6, 68, 194), line(132, 6, 132, 194), line(6, 68, 194, 68), line(6, 132, 194, 132)].entries()) p.pen(d, { color: GRAY, wait: i * 70, time: 260 });
    const nameOf = i => `Rząd ${Math.floor(i / 3) + 1}, kolumna ${i % 3 + 1}`;
    const spots = b.map((_, i) => p.spot(i % 3 * 64 + 4, Math.floor(i / 3) * 64 + 4, 64, 64, `${nameOf(i)}: puste`, () => { if (turn() && !b[i]) put(i, 1); }, cross(...mid(i), 19)));

    async function put(i, who) {
      turn(false);
      b[i] = who;
      spots[i].classList.add('taken');
      spots[i].setAttribute('aria-label', `${nameOf(i)}: ${who === 1 ? 'Twój krzyżyk' : 'kółko Veny'}`);
      await p.pen(who === 1 ? cross(...mid(i), 19) : ring(...mid(i), 20), { color: who === 1 ? COLOR.you : COLOR.vena, thick: 1.350 });
      const won = threeWon(b);
      if (won) {
        const [[x1, y1], [x2, y2]] = [mid(won[0]), mid(won[2])], dx = Math.sign(x2 - x1) * 27, dy = Math.sign(y2 - y1) * 27;
        await p.pen(line(x1 - dx, y1 - dy, x2 + dx, y2 + dy), { color: who === 1 ? COLOR.you : COLOR.vena, thick: 1.700, time: 420 });
        return end(who === 1 ? 'you' : 'vena');
      }
      if (b.every(Boolean)) return end('draw');
      if (who === 1) vena(); else { say('Twój ruch'); turn(true); }
    }
    async function vena() {
      await think();
      put(threeMove(b, level()), 2);
    }
    if (starts === 'you') { say(pick(['Zaczynasz', 'Twój ruch'])); turn(true); } else vena();
  },
};
