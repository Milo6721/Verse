import { COLOR, pick, ring, roadOf, shuffle } from './paper.js';
import { make } from '../shared.js';
import { still } from '../motion.js';

const ROUNDS = 5;
const OPTIONS = [4, 6, 8], TIME = [13000, 10000, 7500]; // łatwo, średnio, trudno: ile odpowiedzi i jak długo powstaje rysunek

export default {
  id: 'rysunek',
  name: 'Co rysuję?',
  about: 'Zgadnij, zanim skończę',
  levels: true,
  thumb(pen) { // pół kota i znak zapytania
    ['M12 24Q14 17 20 20Q25 23 30 24Q44 22 56 25', 'M12 24L10 33Q13 39 19 36', 'M24 32Q21 40 24 44Q20 50 22 56'].forEach((d, i) => pen(d, { color: COLOR.vena, wait: i * 330, time: 330 }));
    pen('M67 27Q68 17 77 18Q87 20 84 30Q81 36 76 39Q74 42 74 48', { color: COLOR.you, wait: 1050, time: 420 });
    pen('M74 56L74.600 57.500', { color: COLOR.you, thick: 1.700, wait: 1500, time: 90 });
  },
  async play({ level, paper, add, say, think, wait, end, tally, live }) {
    const p = paper(200, 150, 'Rysunek Veny'), box = add(make('div', 'options')), points = [0, 0];
    say('Ja rysuję, Ty zgadujesz');
    const { SKETCHES } = await live(import('./sketches.js'));
    const all = Object.entries(SKETCHES).flatMap(([kind, list]) => Object.entries(list).map(([name, d]) => ({ kind, name, d })));
    const score = () => tally('Punkty', ...points);
    score();
    await wait(900);
    for (const [n, it] of shuffle(all).slice(0, ROUNDS).entries()) {
      const hard = level(), others = shuffle(all.filter(o => o !== it)), same = others.filter(o => o.kind === it.kind);
      const wrong = [...new Set([...same.slice(0, [1, 3, 7][hard]), ...others])].slice(0, OPTIONS[hard] - 1);
      let choose;
      const answer = new Promise(r => { choose = r; }), buttons = new Map();
      for (const o of shuffle([it, ...wrong])) {
        const b = make('button', 'option', o.name);
        b.type = 'button';
        b.onclick = () => choose(o);
        buttons.set(o, b);
      }
      box.style.setProperty('--cols', OPTIONS[hard] / 2);
      box.replaceChildren(...buttons.values());
      say(`Rysunek ${n + 1} z ${ROUNDS}. Co to?`);

      const strokes = it.d.match(/M[^M]+/g).map(d => ({ d, road: roadOf(d) })), whole = strokes.reduce((s, x) => s + x.road, 0);
      if (hard) strokes.sort((a, b) => a.road - b.road); // trudniej: najpierw drobiazgi, na końcu zarys
      const rest = [];
      let chosen;
      answer.then(o => { chosen = o; p.hurry(); });
      for (const { d, road } of strokes) {
        if (chosen) { rest.push(p.pen(d, { color: COLOR.vena, time: 320, wait: rest.length * 25 })); continue; } // po odpowiedzi reszta dorysowuje się naraz
        const time = TIME[hard] * (.15 / strokes.length + .85 * road / whole), drawn = p.pen(d, { color: COLOR.vena, time });
        if (!chosen && still()) await Promise.race([wait(time), live(answer)]);
        await drawn;
      }
      await Promise.all(rest);
      const got = chosen ?? await Promise.race([live(answer), wait(5000)]), good = got === it;
      for (const [o, b] of buttons) {
        b.disabled = true;
        if (o === it) { b.classList.add(good ? 'good' : 'shown'); b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${ring(50, 20, 17).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${(50 + (x - 50) * 2.650).toFixed(1)} ${y}`)}"/></svg>`); }
        else if (o === got) { b.classList.add('wrong'); b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M12 23Q50 17 88 21"/></svg>'); }
      }
      points[good ? 0 : 1]++;
      score();
      say(good ? pick(['Tak! Punkt dla Ciebie', 'Zgadza się', 'Brawo']) : got ? `Nie, to ${it.name}. Punkt dla mnie` : `Czas minął. To ${it.name}`);
      await wait(1900);
      if (n < ROUNDS - 1) p.erase();
    }
    end(points[0] > points[1] ? 'you' : 'vena', `${points[0]} : ${points[1]}`);
  },
};
