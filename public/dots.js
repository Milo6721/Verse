import { still } from './motion.js';

// Trzy kropki zaplatające warkocz jednym ciągłym ruchem, bez przystanków.
// Każda płynie po tej samej gładkiej pętli, przesunięta o 1/3: od brzegu do środka dołem, ze środka na drugi brzeg górą.
const CYCLE = 2400; // ms na pełną pętlę; w tym czasie kółko logo obraca się dwa razy
const WIDTH = 13;   // px od środka do brzegu
const HEIGHT = 6.5;   // px w górę i w dół
const SAMPLES = 96;

const place = t => [WIDTH - WIDTH * Math.cos(t), HEIGHT * Math.sin(2 * t)];
// Punkty pętli w równych odstępach drogi, żeby kropka cały czas płynęła z tą samą prędkością.
function evenly() {
  const fine = 4000, length = [0];
  for (let i = 1; i <= fine; i++) {
    const [x, y] = place(i / fine * 2 * Math.PI), [px, py] = place((i - 1) / fine * 2 * Math.PI);
    length.push(length[i - 1] + Math.hypot(x - px, y - py));
  }
  let i = 0;
  return Array.from({ length: SAMPLES + 1 }, (_, k) => {
    while (i < fine && length[i] < length[fine] * k / SAMPLES) i++;
    return i / fine * 2 * Math.PI;
  });
}
const frames = evenly().map(t => {
  const [x, y] = place(t), depth = Math.sin(2 * t); // 1 = dołem, z przodu; -1 = górą, z tyłu
  return {
    transform: `translate(${x.toFixed(3)}px, ${y.toFixed(3)}px) scale(${(1 + depth * .14).toFixed(4)})`,
    opacity: (.7 + depth * .2).toFixed(4),
  };
});

export function makeDots() {
  const box = document.createElement('span');
  box.className = 'dots';
  for (let i = 0; i < 3; i++) {
    const dot = document.createElement('i');
    dot.style.transform = `translateX(${i * WIDTH}px)`;
    if (!still()) dot.animate(frames, { duration: CYCLE, iterations: Infinity, delay: -CYCLE * i / 3 });
    box.append(dot);
  }
  return box;
}

/** Kropki zbiegają się w jeden punkt i znikają: tam pióro zaczyna pisać. */
export function gather(box) {
  if (still()) return Promise.resolve();
  return Promise.all(Array.from(box.children, (dot, i) => {
    const { transform, opacity } = getComputedStyle(dot);
    for (const a of dot.getAnimations()) a.cancel();
    return dot.animate([{ transform, opacity }, { transform: 'translate(0px, 0px) scale(.5)', opacity: .9, offset: .75 }, { transform: 'translate(0px, 0px) scale(0)', opacity: 0 }],
      { duration: 300 + i * 30, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' }).finished.catch(() => {});
  }));
}
