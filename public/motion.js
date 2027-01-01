// Wspólne zasady ruchu. Przy włączonym „ogranicz ruch” w systemie nic się nie animuje.
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Animuje element; można poczekać na koniec. */
export function move(el, frames, options) {
  if (!el || still()) return Promise.resolve();
  return el.animate(frames, { duration: 320, easing: 'cubic-bezier(.3, .75, .2, 1)', ...options }).finished.catch(() => {});
}

/** Element płynie ze starego miejsca (before: wynik getBoundingClientRect) na obecne, także ze zmianą rozmiaru. */
export function glide(el, before, options) {
  const now = el.getBoundingClientRect();
  if (!before?.width || !now.width) return Promise.resolve();
  const from = `translate(${before.left - now.left}px, ${before.top - now.top}px) scale(${before.width / now.width})`;
  return move(el, [{ transformOrigin: '0 0', transform: from }, { transformOrigin: '0 0', transform: 'none' }], options);
}

/** Podmienia wiersze listy: te, które zmieniły miejsce, przesuwają się, a nowe pojawiają się miękko. */
export function reorder(list, change) {
  const rows = () => list.querySelectorAll('[data-chat]');
  const before = new Map(Array.from(rows(), row => [row.dataset.chat, row.offsetTop]));
  change();
  if (!before.size || still()) return;
  for (const row of rows()) {
    const was = before.get(row.dataset.chat), now = row.offsetTop;
    if (was === undefined) move(row, [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }]);
    else if (was !== now) move(row, [{ transform: `translateY(${was - now}px)` }, { transform: 'none' }]);
  }
}
