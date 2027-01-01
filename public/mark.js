import { still } from './motion.js';

// Logo jako kształt: kółko (ring) może się kręcić, a V stoi w miejscu.
export const MARK = `<svg class="mark" viewBox="0 0 100 100" aria-hidden="true">
  <path class="ring" pathLength="100" d="M77.9 19.1C74.8 16.2 72.2 14.0 68.6 12.7C65.0 11.4 60.3 11.3 56.2 11.3C52.1 11.3 48.4 11.6 43.9 12.9C39.4 14.2 33.4 16.5 29.0 19.1C24.6 21.7 20.6 24.8 17.3 28.7C14.0 32.6 11.1 37.8 9.0 42.3C6.9 46.8 5.3 51.6 4.8 55.9C4.3 60.2 4.5 64.2 5.8 68.3C7.1 72.4 9.6 77.2 12.4 80.4C15.2 83.6 19.1 86.0 22.9 87.5C26.7 89.0 30.9 89.1 35.2 89.1C39.5 89.0 44.0 88.7 48.8 87.2C53.5 85.8 59.0 83.4 63.7 80.4C68.5 77.5 73.5 73.3 77.3 69.5C81.0 65.7 84.1 61.9 86.2 57.8C88.3 53.7 89.8 49.4 89.9 44.8C90.1 40.2 89.1 34.3 87.1 30.0C85.1 25.7 81.0 22.0 77.9 19.1z"/>
  <path class="gap" d="M56.2 53.7L63.7 44.2L77.3 28.7L91.5 17.6L96.0 16.9L98.5 19.1L97.0 22.8L83.4 38.0L67.4 58.4z"/><path class="v" d="M9.0 47.5L16.7 40.1L24.1 35.9L31.5 33.3L36.5 33.7L38.4 36.7L43.9 49.8L50.7 64.1L56.2 53.7L63.7 44.2L77.3 28.7L91.5 17.6L96.0 16.9L98.5 19.1L97.0 22.8L83.4 38.0L67.4 58.4L58.1 73.2L52.3 79.4L48.6 80.4L44.6 77.9L38.9 68.9L32.8 55.9L26.2 43.2L17.3 48.5L9.0 57.2z"/>
</svg>`;

const TURN = 1200;    // ms na obrót; dwa obroty na jedną pętlę kropek
const REST = 84;      // długość kółka w spoczynku (w % obwodu)
const BRAKE = 1.9;    // jak miękko hamuje

/**
 * Kręci kółkiem logo; V stoi. Kółko rozpędza się, oddycha (raz dłuższe, raz krótsze, w rytmie kropek),
 * a stop() dokręca je łagodnie dokładnie do pozycji z logo. from: stan innego logo, od którego przejmuje ruch.
 */
export function spin(mark, from = { phase: 0, speed: 0, arc: REST, clock: 0 }) {
  const ring = mark.querySelector('.ring');
  const s = { phase: from.phase, speed: from.speed, arc: from.arc, clock: from.clock, rate: from.rate ?? 1, stop };
  if (still()) return s;
  let last = performance.now(), end = null;
  function stop() {
    if (end || still()) return;
    const goal = Math.ceil(s.phase + .35);
    end = { from: s.phase, way: goal - s.phase, arc: s.arc, t: 0, time: BRAKE * (goal - s.phase) * TURN / Math.max(.3, s.speed) };
  }
  function draw() {
    ring.style.strokeDashoffset = (s.phase % 1 * 100).toFixed(2);
    ring.style.strokeDasharray = `${s.arc.toFixed(2)} ${(100 - s.arc).toFixed(2)}`;
  }
  function tick(now) {
    if (!mark.isConnected) return;
    const dt = Math.min(50, Math.max(0, now - last));
    last = now;
    if (end) {
      end.t += dt;
      const u = Math.min(1, end.t / end.time);
      s.phase = end.from + end.way * (1 - (1 - u) ** BRAKE);
      s.arc = end.arc + (REST - end.arc) * (1 - (1 - u) ** 3);
      if (u === 1) { ring.removeAttribute('style'); return; }
    } else {
      s.speed += (s.rate - s.speed) * (1 - Math.exp(-dt / 170));
      s.clock += dt * s.speed;
      s.phase += dt * s.speed / TURN;
      const breath = REST - 13 + 13 * Math.cos(s.clock / (2 * TURN) * 2 * Math.PI);
      s.arc += (breath - s.arc) * (1 - Math.exp(-dt / 190));
    }
    draw();
    requestAnimationFrame(tick);
  }
  draw();
  requestAnimationFrame(tick);
  return s;
}
