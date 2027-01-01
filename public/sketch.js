import { iconButton } from './icons.js';
import { move } from './motion.js';

// Rysunek odręczny: palcem, myszką albo rysikiem. Trafia do wiadomości jak zdjęcie.
const COLORS = [['#23211e', 'Czarny'], ['#d9111a', 'Czerwony'], ['#2f7a4d', 'Zielony']];
const SCALE = 2;    // zapas ostrości
const MARGIN = 28;  // px wokół rysunku po przycięciu

let dialog = null, canvas, ctx, add, undo, wipe, hint, stage;
let strokes = [], color = COLORS[0][0], onAdd = null, live = null;

/** Jeden odcinek kreski: gładki łuk między środkami kolejnych punktów. */
function segment(c, stroke, i) {
  const p = stroke.points, a = p[Math.max(0, i - 2)], b = p[i - 1], d = p[i];
  c.strokeStyle = stroke.color;
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = d.w;
  c.beginPath();
  c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2);
  c.quadraticCurveTo(b.x, b.y, (b.x + d.x) / 2, (b.y + d.y) / 2);
  c.stroke();
}
function paint(c, stroke) {
  const [p] = stroke.points;
  if (stroke.points.length === 1) {
    c.fillStyle = stroke.color;
    c.beginPath();
    c.arc(p.x, p.y, p.w * .6, 0, 7);
    c.fill();
  }
  for (let i = 1; i < stroke.points.length; i++) segment(c, stroke, i);
}
function redraw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const s of strokes) paint(ctx, s);
  state();
}
function state() {
  add.disabled = undo.disabled = wipe.disabled = !strokes.length;
  hint.hidden = strokes.length > 0;
}

/** Szybki ruch daje cieńszą kreskę, jak pisak. Rysik sam podaje nacisk. */
function point(e) {
  const r = canvas.getBoundingClientRect(), k = canvas.width / r.width;
  const x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k, last = live.points.at(-1);
  if (last && Math.hypot(x - last.x, y - last.y) < 2) return;
  const speed = last ? Math.hypot(x - last.x, y - last.y) / SCALE / Math.max(1, e.timeStamp - last.t) : 0;
  const goal = SCALE * (e.pointerType === 'pen' ? 1.500 + 6 * e.pressure : 5.200 - Math.min(2.600, speed * 1.300));
  live.points.push({ x, y, t: e.timeStamp, w: last ? last.w + (goal - last.w) * .25 : goal });
  if (live.points.length > 1) segment(ctx, live, live.points.length - 1);
}
function finish() {
  if (!live) return;
  live = null;
  redraw();
}

async function picture() {
  const all = strokes.flatMap(s => s.points), pad = MARGIN * SCALE;
  const x = Math.min(...all.map(p => p.x)) - pad, y = Math.min(...all.map(p => p.y)) - pad;
  const out = document.createElement('canvas');
  out.width = Math.ceil(Math.max(...all.map(p => p.x)) + pad - x);
  out.height = Math.ceil(Math.max(...all.map(p => p.y)) + pad - y);
  const c = out.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, out.width, out.height);
  c.translate(-x, -y);
  for (const s of strokes) paint(c, s);
  return new Promise(done => out.toBlob(done, 'image/png'));
}

function close() {
  live = null;
  return move(dialog, [{}, { opacity: 0, transform: 'translateY(10px) scale(.98)' }], { duration: 150, easing: 'ease-in' }).then(() => dialog.close());
}

function build() {
  dialog = Object.assign(document.createElement('dialog'), { className: 'sketch' });
  dialog.setAttribute('aria-label', 'Rysunek');
  stage = Object.assign(document.createElement('div'), { className: 'stage' });
  hint = Object.assign(document.createElement('p'), { textContent: matchMedia('(hover: none)').matches ? 'Narysuj coś palcem' : 'Narysuj coś myszką' });
  canvas = document.createElement('canvas');
  ctx = canvas.getContext('2d');
  stage.append(hint, canvas);

  const colors = Object.assign(document.createElement('div'), { className: 'colors' });
  colors.setAttribute('role', 'group');
  colors.setAttribute('aria-label', 'Kolor');
  const dots = COLORS.map(([value, name]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: name });
    b.setAttribute('aria-label', name);
    b.style.setProperty('--pen', value);
    b.onclick = () => { color = value; dots.forEach((d, i) => d.setAttribute('aria-pressed', String(COLORS[i][0] === color))); };
    return b;
  });
  colors.append(...dots);
  dots[0].click();

  undo = iconButton('icon', 'Cofnij kreskę', 'undo', () => { strokes.pop(); redraw(); });
  wipe = iconButton('icon', 'Wyczyść', 'trash', () => { strokes = []; redraw(); });
  add = Object.assign(document.createElement('button'), { type: 'button', className: 'primary', textContent: 'Dodaj' });
  add.onclick = async () => {
    add.disabled = true;
    const blob = await picture();
    strokes = [];
    await close();
    if (blob) onAdd(new File([blob], 'rysunek.png', { type: 'image/png' }));
  };
  const bar = Object.assign(document.createElement('div'), { className: 'sketch-bar' });
  bar.append(colors, undo, wipe, add);
  dialog.append(iconButton('icon sketch-close', 'Zamknij', 'close', close), stage, bar);
  dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
  document.body.append(dialog);

  canvas.addEventListener('pointerdown', e => {
    if (live || e.button) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    live = { id: e.pointerId, color, points: [] };
    strokes.push(live);
    point(e);
    paint(ctx, live);
    state();
  });
  canvas.addEventListener('pointermove', e => {
    if (live?.id !== e.pointerId) return;
    const all = e.getCoalescedEvents?.() ?? [];
    for (const one of all.length ? all : [e]) point(one);
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, e => { if (live?.id === e.pointerId) finish(); });
}

/** Otwiera kartkę do rysowania. Zamknięcie bez „Dodaj” zostawia rysunek na później. */
export function openSketch(add) {
  if (!dialog) build();
  onAdd = add;
  dialog.showModal();
  if (!strokes.length) { // rozmiar kartki ustalamy tylko dla nowego rysunku, więc obrót telefonu go nie zepsuje
    canvas.width = Math.round(stage.clientWidth * SCALE);
    canvas.height = Math.round(stage.clientHeight * SCALE);
  }
  redraw();
}
