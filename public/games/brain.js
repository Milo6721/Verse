// Zasady gier i ruchy Veny, bez wyglądu. Wszystko liczy się w przeglądarce: od razu, za darmo i bez zapytań do AI.
// level: 0 łatwo, 1 średnio, 2 trudno. Gracz to 1, Vena to 2, puste pole to 0.
const pick = list => list[Math.floor(Math.random() * list.length)];
const range = n => Array.from({ length: n }, (_, i) => i);

// ---------- Kółko i krzyżyk: 9 pól ----------
const ROWS = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const threeWon = b => ROWS.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]);
const empty = b => range(b.length).filter(i => !b[i]);
const known = new Map(); // policzone pozycje, żeby każdą przeliczać tylko raz
function bestThree(b, who) { // ocena dla who: im szybciej wygrywa, tym lepiej
  const key = b.join('') + who;
  if (!known.has(key)) {
    const free = empty(b);
    known.set(key, threeWon(b) ? -10 - free.length : free.length ? Math.max(...free.map(i => { b[i] = who; const v = -bestThree(b, 3 - who); b[i] = 0; return v; })) : 0);
  }
  return known.get(key);
}
export function threeMove(board, level) {
  const b = [...board], free = empty(b), wins = who => free.find(i => { b[i] = who; const won = threeWon(b); b[i] = 0; return won; });
  if (level === 0) return Math.random() < .5 ? wins(2) ?? pick(free) : pick(free);
  if (level === 1) return wins(2) ?? wins(1) ?? (!b[4] && Math.random() < .5 ? 4 : pick(free));
  const scores = free.map(i => { b[i] = 2; const v = -bestThree(b, 1); b[i] = 0; return v; }), top = Math.max(...scores);
  return pick(free.filter((_, k) => scores[k] === top));
}

// ---------- Cztery w rzędzie: 7 kolumn × 6 rzędów, pole = rząd * 7 + kolumna, rząd 0 na górze ----------
const FOURS = range(42).flatMap(i => {
  const r = Math.floor(i / 7), c = i % 7;
  return [[0, 1], [1, 0], [1, 1], [1, -1]].filter(([dr, dc]) => r + 3 * dr < 6 && c + 3 * dc >= 0 && c + 3 * dc < 7).map(([dr, dc]) => range(4).map(k => (r + k * dr) * 7 + c + k * dc));
});
const FOURS_AT = range(42).map(i => FOURS.filter(f => f.includes(i)));
export const fourWon = b => FOURS.find(([w, x, y, z]) => b[w] && b[w] === b[x] && b[w] === b[y] && b[w] === b[z]);
export const landing = (b, c) => { for (let r = 5; r >= 0; r--) if (!b[r * 7 + c]) return r * 7 + c; return -1; };
const MIDDLE_FIRST = [3, 2, 4, 1, 5, 0, 6];
function rate(b) { // z punktu widzenia Veny
  let sum = 0;
  for (const f of FOURS) {
    let me = 0, you = 0;
    for (const i of f) { if (b[i] === 2) me++; else if (b[i] === 1) you++; }
    if (me && !you) sum += [0, 1, 6, 30][me]; else if (you && !me) sum -= [0, 1, 6, 30][you];
  }
  return sum;
}
function search(b, who, depth, low, high) {
  let any = false;
  for (const c of MIDDLE_FIRST) {
    const i = landing(b, c);
    if (i < 0) continue;
    any = true;
    b[i] = who;
    const won = FOURS_AT[i].some(f => f.every(k => b[k] === who));
    const v = won ? 10000 + depth : depth ? -search(b, 3 - who, depth - 1, -high, -low) : (who === 2 ? 1 : -1) * rate(b);
    b[i] = 0;
    if (v > low) low = v;
    if (low >= high) return low;
  }
  return any ? low : 0;
}
export function fourMove(board, level) {
  const b = [...board], open = range(7).filter(c => landing(b, c) >= 0), depth = [1, 3, 6][level];
  if (level === 0 && Math.random() < .35) return pick(open);
  const scores = open.map(c => {
    const i = landing(b, c);
    b[i] = 2;
    const v = FOURS_AT[i].some(f => f.every(k => b[k] === 2)) ? 20000 : empty(b).length ? -search(b, 1, depth - 1, -Infinity, Infinity) : 0;
    b[i] = 0;
    return v + (3 - Math.abs(3 - c)) * .1;
  });
  const top = Math.max(...scores);
  return pick(open.filter((_, k) => scores[k] > top - (level === 1 ? 1.500 : .001)));
}

// ---------- Kropki i kreski: 4 × 4 kratki, 40 kresek ----------
export const SIDE = 4;
/** Kreski: { from: [kolumna, rząd], flat } oraz kratki, których dotykają. */
export const EDGES = [
  ...range(SIDE + 1).flatMap(r => range(SIDE).map(c => ({ c, r, flat: true }))),
  ...range(SIDE).flatMap(r => range(SIDE + 1).map(c => ({ c, r, flat: false }))),
].map(e => ({ ...e, boxes: (e.flat ? [[e.c, e.r - 1], [e.c, e.r]] : [[e.c - 1, e.r], [e.c, e.r]]).filter(([c, r]) => c >= 0 && r >= 0 && c < SIDE && r < SIDE).map(([c, r]) => r * SIDE + c) }));
const WALLS = range(SIDE * SIDE).map(k => range(EDGES.length).filter(i => EDGES[i].boxes.includes(k)));
const drawnSides = (taken, k) => WALLS[k].filter(i => taken[i]).length;
/** Które kratki zamyka kreska i. */
export const closes = (taken, i) => EDGES[i].boxes.filter(k => drawnSides(taken, k) === 3);
function endgame(taken, left) { // pełne przeliczenie końcówki
  const memo = new Int8Array(1 << left.length).fill(-99), at = new Map(left.map((e, k) => [e, k]));
  const boxes = left.map(e => EDGES[e].boxes.map(k => WALLS[k].filter(i => !taken[i]).reduce((m, i) => m | 1 << at.get(i), 0)));
  const gain = (mask, k) => boxes[k].filter(m => (m & mask) === 1 << k).length;
  const after = (mask, k) => { const g = gain(mask, k), v = value(mask & ~(1 << k)); return g ? g + v : -v; };
  function value(mask) {
    if (!mask) return 0;
    if (memo[mask] !== -99) return memo[mask];
    let best = -98;
    for (let k = 0; k < left.length; k++) if (mask >> k & 1) best = Math.max(best, after(mask, k));
    return memo[mask] = best;
  }
  const all = (1 << left.length) - 1, scores = left.map((_, k) => after(all, k)), top = Math.max(...scores);
  return pick(left.filter((_, k) => scores[k] === top));
}
export function boxesMove(takenNow, level) {
  const taken = [...takenNow], left = range(EDGES.length).filter(i => !taken[i]), closing = left.filter(i => closes(taken, i).length);
  if (level === 0) return closing.length && Math.random() < .7 ? pick(closing) : pick(left);
  if (level === 2 && left.length <= 15) return endgame(taken, left);
  if (closing.length) return pick(closing);
  const safe = left.filter(i => EDGES[i].boxes.every(k => drawnSides(taken, k) < 2));
  if (safe.length) return pick(safe);
  // Trzeba coś oddać: najmniej, ile się da
  const gives = i => { const t = [...taken]; t[i] = 1; let sum = 0; for (;;) { const e = left.find(k => !t[k] && closes(t, k).length); if (e === undefined) return sum; sum += closes(t, e).length; t[e] = 1; } };
  const cost = left.map(gives), least = Math.min(...cost);
  return pick(left.filter((_, k) => cost[k] === least));
}

// ---------- Statki: 8 × 8, statki nie stykają się nawet rogami ----------
export const SEA = 8;
export const FLEET = [4, 3, 3, 2, 2, 1];
export const around = i => { const r = Math.floor(i / SEA), c = i % SEA; return range(9).map(k => [r + Math.floor(k / 3) - 1, c + k % 3 - 1]).filter(([a, b]) => a >= 0 && b >= 0 && a < SEA && b < SEA).map(([a, b]) => a * SEA + b).filter(k => k !== i); };
const beside = i => around(i).filter(k => Math.floor(k / SEA) === Math.floor(i / SEA) || k % SEA === i % SEA);
const PLACES = new Map([...new Set(FLEET)].map(len => [len, range(SEA * SEA).flatMap(i => {
  const r = Math.floor(i / SEA), c = i % SEA;
  return [...(c + len <= SEA ? [range(len).map(k => i + k)] : []), ...(len > 1 && r + len <= SEA ? [range(len).map(k => i + k * SEA)] : [])];
})]));
export function placeFleet() {
  for (;;) {
    const ships = [], blocked = new Set();
    for (const len of FLEET) {
      const fits = PLACES.get(len).filter(p => p.every(i => !blocked.has(i)));
      if (!fits.length) break;
      const ship = pick(fits);
      ships.push(ship);
      for (const i of ship) { blocked.add(i); for (const k of around(i)) blocked.add(k); }
    }
    if (ships.length === FLEET.length) return ships;
  }
}
/** seen: co Vena wie o planszy gracza (0 nic, 1 pudło, 2 trafiony, 3 zatopiony). afloat: długości statków, które jeszcze pływają. */
export function seaMove(seen, afloat, level) {
  const unknown = range(SEA * SEA).filter(i => !seen[i]), hits = range(SEA * SEA).filter(i => seen[i] === 2);
  if (level === 0) {
    const near = hits.flatMap(beside).filter(i => !seen[i]);
    return near.length && Math.random() < .75 ? pick(near) : pick(unknown);
  }
  const weight = new Float32Array(SEA * SEA);
  for (const len of afloat) for (const place of PLACES.get(len)) {
    if (place.some(i => seen[i] === 1 || seen[i] === 3)) continue;
    const covers = place.filter(i => seen[i] === 2).length;
    if (hits.length && covers < hits.length) continue; // trafiony statek musi mieścić wszystkie trafienia
    for (const i of place) if (!seen[i]) weight[i]++;
  }
  const good = unknown.filter(i => weight[i]);
  if (!good.length) return pick(unknown);
  if (level === 1 && !hits.length) return pick(good);
  const top = Math.max(...good.map(i => weight[i]));
  return pick(good.filter(i => weight[i] === top));
}
