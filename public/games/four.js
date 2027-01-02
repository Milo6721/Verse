import { COLOR, GRAY, hatchRound, line, ring, spiral } from './paper.js';
import { fourMove, fourWon, landing } from './brain.js';

const mid = i => [17 + i % 7 * 30, 17 + Math.floor(i / 7) * 30];
const coin = (x, y, r, who) => ring(x, y, r) + (who === 1 ? hatchRound(x, y, r * .8) : spiral(x, y, r * .72, r * .29));

export default {
  id: 'cztery',
  name: 'Cztery w rzędzie',
  about: 'Połącz cztery swoje kółka',
  levels: true,
  thumb(pen) {
    for (let i = 0; i < 6; i++) pen(line(20 + i * 12, 12, 20 + i * 12, 62), { color: GRAY, wait: i * 40 });
    pen(line(20, 62, 80, 62), { color: GRAY, wait: 260 });
    [[26, 56, 1], [38, 56, 2], [38, 44, 1], [50, 56, 1], [50, 44, 2], [62, 56, 2], [50, 32, 1]].forEach(([x, y, who], i) => pen(coin(x, y, 4.400, who), { color: who === 1 ? COLOR.you : COLOR.vena, wait: 420 + i * 170 }));
  },
  play({ level, starts, paper, turn, say, think, end }) {
    const p = paper(214, 188, 'Plansza do gry w cztery w rzędzie'), b = Array(42).fill(0);
    for (let i = 0; i < 8; i++) p.pen(line(2 + i * 30, 4, 2 + i * 30, 184, .008), { color: GRAY, wait: i * 35, time: 300 });
    p.pen(line(2, 184, 212, 184, .008), { color: GRAY, wait: 260, time: 320 });
    const count = c => { let n = 0; for (let r = 0; r < 6; r++) if (b[r * 7 + c]) n++; return n; };
    const spots = Array.from({ length: 7 }, (_, c) => p.spot(2 + c * 30, 2, 30, 182, '', () => { const i = landing(b, c); if (turn() && i >= 0) put(i, 1); }, ring(...mid(35 + c), 11)));
    function label(c, last = '') {
      const i = landing(b, c);
      spots[c].setAttribute('aria-label', `Kolumna ${c + 1}, zajęte pola: ${count(c)} z 6${last}`);
      if (i < 0) spots[c].classList.add('taken'); else spots[c].querySelector('path').setAttribute('d', ring(...mid(i), 11));
    }
    spots.forEach((_, c) => label(c));

    async function put(i, who) {
      turn(false);
      b[i] = who;
      label(i % 7, who === 1 ? ', ostatni ruch Twój' : ', ostatni ruch Veny');
      const color = who === 1 ? COLOR.you : COLOR.vena;
      await p.pen(coin(...mid(i), 11, who), { color, time: 480 });
      const won = fourWon(b);
      if (won) {
        const [[x1, y1], [x2, y2]] = [mid(won[0]), mid(won[3])], dx = Math.sign(x2 - x1) * 12, dy = Math.sign(y2 - y1) * 12;
        await p.pen(line(x1 - dx, y1 - dy, x2 + dx, y2 + dy), { color, thick: 2, time: 480 });
        return end(who === 1 ? 'you' : 'vena');
      }
      if (b.every(Boolean)) return end('draw');
      if (who === 1) vena(); else { say('Twój ruch'); turn(true); }
    }
    async function vena() {
      await think();
      put(landing(b, fourMove(b, level())), 2);
    }
    if (starts === 'you') { say('Wybierz kolumnę'); turn(true); } else vena();
  },
};
