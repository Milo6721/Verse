import { COLOR, GRAY, dot, hatch, line } from './paper.js';
import { EDGES, SIDE, boxesMove, closes } from './brain.js';

const GAP = 42, at = k => 16 + k * GAP;
const edge = ({ c, r, flat }) => (flat ? line(at(c) + 3, at(r), at(c + 1) - 3, at(r), .03) : line(at(c), at(r) + 3, at(c), at(r + 1) - 3, .03));

export default {
  id: 'kropki',
  name: 'Kropki i kreski',
  about: 'Kto zamknie więcej kratek',
  levels: true,
  thumb(pen) {
    const x = c => 23 + c * 18, y = r => 10 + r * 18;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) pen(dot(x(c), y(r), 1.100), { color: '#8b8577', wait: (r * 4 + c) * 25, time: 80 });
    [[0, 0, 1, 0, 1], [1, 0, 1, 1, 2], [0, 0, 0, 1, 1], [0, 1, 1, 1, 1], [2, 1, 2, 2, 2], [1, 2, 2, 2, 1], [2, 2, 3, 2, 2]].forEach(([a, b, c, d, who], i) => pen(line(x(a), y(b), x(c), y(d)), { color: who === 1 ? COLOR.you : COLOR.vena, wait: 480 + i * 130 }));
    pen(hatch(x(0) + 2.500, y(0) + 2.500, 13, 13, 4), { color: COLOR.you, wait: 1450 });
  },
  play({ level, starts, paper, turn, say, think, end, tally }) {
    const p = paper(200, 200, 'Plansza z kropkami'), taken = Array(EDGES.length).fill(0), own = [0, 0, 0];
    for (let r = 0; r <= SIDE; r++) for (let c = 0; c <= SIDE; c++) p.pen(dot(at(c), at(r)), { color: '#8b8577', wait: (r + c) * 45, time: 90 });
    const nameOf = e => (e.flat ? `Pozioma kreska, rząd ${e.r + 1}, miejsce ${e.c + 1}` : `Pionowa kreska, rząd ${e.r + 1}, miejsce ${e.c + 1}`);
    const spots = EDGES.map((e, i) => {
      const [x, y] = e.flat ? [at(e.c), at(e.r) - GAP / 2] : [at(e.c) - GAP / 2, at(e.r)];
      const b = p.spot(x, y, GAP, GAP, `${nameOf(e)}: wolna`, () => { if (turn() && !taken[i]) put(i, 1); }, edge(e));
      b.classList.add('diamond'); // pola stykają się rogami, więc palec zawsze trafia w najbliższą kreskę
      return b;
    });
    const score = () => tally('Kratki', own[1], own[2]);
    score();

    async function put(i, who) {
      turn(false);
      const shut = closes(taken, i), color = who === 1 ? COLOR.you : COLOR.vena;
      taken[i] = who;
      spots[i].classList.add('taken');
      spots[i].setAttribute('aria-label', `${nameOf(EDGES[i])}: ${who === 1 ? 'Twoja' : 'Veny'}`);
      await p.pen(edge(EDGES[i]), { color, thick: 1.250, time: 200 });
      for (const k of shut) await p.pen(hatch(at(k % SIDE) + 6, at(Math.floor(k / SIDE)) + 6, GAP - 12, GAP - 12, 7), { color, thick: .8, time: 380 });
      own[who] += shut.length;
      if (shut.length) score();
      if (taken.every(Boolean)) return end(own[1] > own[2] ? 'you' : own[1] < own[2] ? 'vena' : 'draw', `${own[1]} : ${own[2]}`);
      const next = shut.length ? who : 3 - who; // kto zamknął kratkę, rysuje dalej
      if (next === 2) vena(shut.length > 0); else { say(shut.length ? 'Kratka! Rysujesz dalej' : 'Twój ruch'); turn(true); }
    }
    async function vena(again) {
      await think(again ? .45 : 1);
      put(boxesMove(taken, level()), 2);
    }
    if (starts === 'you') { say('Połącz dwie kropki'); turn(true); } else vena();
  },
};
