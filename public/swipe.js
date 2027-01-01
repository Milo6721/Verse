// Przesunięcie wiersza w lewo odsłania przycisk „Usuń”. Działa palcem, myszą i dwoma palcami na gładziku.
// Układ: .swipe[data-chat] > .row + .trash. Z klawiatury wystarczy przejść Tabem na „Usuń”.
const WIDTH = 84; // szerokość przycisku, jak --trash w style.css

export function swipeRows(list) {
  let openId = null, press = null, moving = null, x = 0, base = 0, skipClick = false, timer = 0;
  const boxOf = e => e.target.closest('.swipe');
  const isOpen = box => box.dataset.chat === openId;

  function setOpen(id) {
    openId = id;
    for (const box of list.querySelectorAll('.swipe')) box.classList.toggle('open', isOpen(box));
  }
  function begin(box) {
    if (!isOpen(box)) setOpen(null);
    moving = box;
    x = base = isOpen(box) ? -WIDTH : 0;
    box.classList.add('moving');
  }
  function place(next) {
    x = Math.min(0, Math.max(-WIDTH, next));
    moving.style.setProperty('--x', `${x}px`);
  }
  function settle() {
    const box = moving;
    moving = null;
    box.classList.remove('moving');
    box.style.removeProperty('--x');
    setOpen(x < (base ? -WIDTH * .6 : -WIDTH * .4) ? box.dataset.chat : null);
  }

  list.addEventListener('pointerdown', e => {
    const box = boxOf(e);
    skipClick = false;
    if (e.button || moving || e.target.closest('.trash')) return;
    if (!box || !isOpen(box)) setOpen(null);
    press = box && { box, id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  list.addEventListener('pointermove', e => {
    if (!press || e.pointerId !== press.id) return;
    if (!e.buttons) { press = null; return; }
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (!moving) {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dy) >= Math.abs(dx) || !press.box.isConnected) { press = null; return; } // zwykłe przewijanie listy
      press.box.setPointerCapture(e.pointerId);
      begin(press.box);
    }
    place(base + dx);
  });
  for (const type of ['pointerup', 'pointercancel']) list.addEventListener(type, e => {
    if (!press || e.pointerId !== press.id) return;
    press = null;
    if (moving) { settle(); skipClick = true; }
  });
  list.addEventListener('click', e => {
    const box = boxOf(e);
    const stop = skipClick || (box && isOpen(box) && !e.target.closest('.trash'));
    if (!stop) return;
    e.preventDefault();
    e.stopPropagation();
    if (!skipClick) setOpen(null);
    skipClick = false;
  }, true);

  list.addEventListener('wheel', e => {
    const box = boxOf(e);
    if (!box || press || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    if (moving && moving !== box) return;
    if (!moving && (isOpen(box) ? e.deltaX > 0 : e.deltaX < 0)) return; // nie ma dokąd przesunąć
    e.preventDefault();
    if (!moving) begin(box);
    place(x - e.deltaX);
    clearTimeout(timer);
    timer = setTimeout(() => { if (moving) settle(); }, 140);
  }, { passive: false });

  list.addEventListener('focusin', e => { if (e.target.matches('.trash:focus-visible')) setOpen(boxOf(e).dataset.chat); });
  return { get moving() { return Boolean(moving); }, get openId() { return openId; }, close: () => setOpen(null) };
}
