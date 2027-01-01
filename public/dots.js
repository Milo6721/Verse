// Trzy kropki zaplatające warkocz. Dwie sąsiednie okrążają się o pół obrotu, chwilę odpoczywają,
// potem to samo robi druga para. Każda kropka idzie tą samą drogą, przesuniętą o 1/3 cyklu.
const STEP = 1100; // ms na jedno przełożenie razem z odpoczynkiem; kółko logo kręci się raz na dwa takie kroki
const MOVE = .7;   // jaka część kroku to ruch, reszta to odpoczynek
const GAP = 13;    // odstęp kropek w px
// [skąd, dokąd, strona]: 1 = dołem, z przodu; -1 = górą, z tyłu; 0 = stoi
const PATH = [[0, 1, 1], [1, 2, -1], [2, 2, 0], [2, 1, 1], [1, 0, -1], [0, 0, 0]];
const SAMPLES = 16;

const frame = (offset, x, side) => ({
  offset,
  transform: `translate(${x.toFixed(2)}px, ${(side * 5.5).toFixed(2)}px) scale(${(1 + side * .14).toFixed(3)})`,
  opacity: (.68 + side * .22).toFixed(3),
});
const frames = PATH.flatMap(([from, to, side], i) =>
  Array.from({ length: SAMPLES + 1 }, (_, k) => {
    const t = k / SAMPLES;
    const turn = Math.PI * (1 - Math.cos(Math.PI * t)) / 2; // łagodny start i łagodne zatrzymanie
    const x = GAP * ((from + to) / 2 - (to - from) / 2 * Math.cos(turn));
    return frame((i + t * MOVE) / PATH.length, x, side * Math.sin(turn));
  }));
frames.push(frame(1, 0, 0));

export function makeDots() {
  const box = document.createElement('span');
  box.className = 'dots';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const [place, shift] of [[0, 0], [1, 4], [2, 2]]) {
    const dot = document.createElement('i');
    dot.style.transform = `translateX(${place * GAP}px)`;
    if (!still) dot.animate(frames, { duration: STEP * 6, iterations: Infinity, delay: -STEP * shift });
    box.append(dot);
  }
  return box;
}
