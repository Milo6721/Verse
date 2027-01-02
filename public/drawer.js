// Telefon: kartkę z rozmową można odsunąć palcem w prawo, żeby zobaczyć menu, i zsunąć z powrotem w lewo.
export function drawer({ main, side, enabled, isOpen, toggle }) {
  let start = null, dragging = false, width = 0, p = 0, speed = 0, last = null;

  function place(next) {
    p = Math.min(1, Math.max(0, next));
    Object.assign(main.style, { transition: 'none', transform: `translateX(${p * width}px)`, borderRadius: `${32 * p}px`, overflow: 'hidden' });
    main.style.setProperty('--dim', 1 - .6 * p);
    Object.assign(side.style, { transition: 'none', visibility: 'visible', opacity: p, transform: `translateX(${-32 * (1 - p)}px)` });
  }
  function release() {
    for (const k of ['transition', 'transform', 'border-radius', 'overflow', '--dim']) main.style.removeProperty(k);
    for (const k of ['transition', 'visibility', 'opacity', 'transform']) side.style.removeProperty(k);
    document.body.classList.remove('menu-drag');
  }

  document.addEventListener('touchstart', e => {
    start = null;
    if (!enabled() || e.touches.length > 1) return;
    const { clientX: x, clientY: y } = e.touches[0], open = isOpen();
    if (open ? !e.target.closest('#shade') : !e.target.closest('main') || e.target.closest('pre, .composer, .models, .area')) return;
    if (!open && x < 24) return; // sam brzeg należy do gestu „wstecz” w Safari
    start = { x, y, open };
    last = { x, t: e.timeStamp };
    speed = 0;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!start) return;
    const { clientX: x, clientY: y } = e.touches[0], dx = x - start.x, dy = y - start.y;
    if (!dragging) {
      if (Math.hypot(dx, dy) < 10) return;
      if (!e.cancelable || Math.abs(dy) >= Math.abs(dx) || (start.open ? dx > 0 : dx < 0)) { start = null; return; }
      dragging = true;
      width = side.offsetWidth;
      start.x = x; // bez skoku o te pierwsze piksele
      document.body.classList.add('menu-drag');
    }
    e.preventDefault();
    if (e.timeStamp > last.t) speed = .6 * speed + .4 * (x - last.x) / (e.timeStamp - last.t);
    last = { x, t: e.timeStamp };
    place((start.open ? 1 : 0) + (x - start.x) / width);
  }, { passive: false });
  for (const type of ['touchend', 'touchcancel']) document.addEventListener(type, () => {
    start = null;
    if (!dragging) return;
    dragging = false;
    release(); // dalej prowadzi zwykłe przejście w CSS, od miejsca, w którym puścił palec
    toggle(Math.abs(speed) > .35 ? speed > 0 : p > .5);
  });
}
