import { ICONS } from './icons.js';
import { move } from './motion.js';

let current = null;
const touch = matchMedia('(hover: none)');

/** Małe menu przy przycisku. items: [{ label, icon, run, danger }]. */
export function popMenu(anchor, label, items) {
  popUp(anchor, label, (menu, close) => {
    for (const { label, icon, run, danger } of items) menu.append(menuButton(label, icon, () => { close(); run(); }, danger ? 'danger' : ''));
  });
}
export function menuButton(label, icon, run, cls = '') {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, innerHTML: ICONS[icon] ?? '', onclick: run });
  b.setAttribute('role', 'menuitem');
  b.append(label);
  return b;
}

/**
 * Okienko przy przycisku. Drugie kliknięcie przycisku je zamyka.
 * fill(menu, close): wstawia zawartość. up: rozwija się do góry, wyśrodkowane nad przyciskiem.
 */
export function popUp(anchor, label, fill, up = false) {
  if (current?.anchor === anchor) return current.close();
  current?.close();
  const menu = Object.assign(document.createElement('div'), { className: up ? 'pop up' : 'pop' });
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  fill(menu, close);
  const options = [...menu.querySelectorAll('button')];
  document.body.append(menu);

  /** Pod przyciskiem, a gdy brakuje tam miejsca (także przez klawiaturę telefonu), nad nim. */
  function place() {
    if (!anchor.isConnected) return;
    const a = anchor.getBoundingClientRect();
    const view = window.visualViewport ?? { offsetTop: 0, height: innerHeight };
    if (up) menu.style.maxHeight = `${Math.max(160, a.top - 18 - view.offsetTop)}px`; // reszta przewija się w środku
    const w = menu.offsetWidth, h = menu.offsetHeight;
    const below = !up && a.bottom + 10 + h <= view.offsetTop + view.height - 8;
    menu.style.top = `${Math.max(view.offsetTop + 8, below ? a.bottom + 10 : a.top - 10 - h)}px`;
    menu.style.left = `${Math.max(8, Math.min(up ? a.left + (a.width - w) / 2 : a.left, document.documentElement.clientWidth - w - 8))}px`;
    menu.style.setProperty('--from', below ? '-8px' : '8px');
    menu.style.transformOrigin = `${Math.round(a.left + a.width / 2 - menu.offsetLeft)}px ${below ? 0 : h}px`;
  }
  const outside = e => { if (!menu.contains(e.target) && !anchor.contains(e.target)) close(); };
  const scrolled = e => { if (e.target.contains?.(anchor)) close(); };
  const keys = e => {
    const step = { ArrowDown: 1, ArrowUp: -1, ...(up && { ArrowRight: 1, ArrowLeft: -1 }) }[e.key];
    if (step) {
      e.preventDefault();
      const i = options.indexOf(document.activeElement);
      options[i < 0 ? (step > 0 ? 0 : options.length - 1) : (i + step + options.length) % options.length].focus();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      close();
      if (anchor.isConnected) anchor.focus();
    } else if (e.key === 'Tab') close();
  };
  function close() {
    if (current?.menu !== menu) return;
    current = null;
    anchor.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('scroll', scrolled, true);
    document.removeEventListener('keydown', keys, true);
    for (const type of ['resize', 'scroll']) window.visualViewport?.removeEventListener(type, place);
    menu.inert = true;
    const away = up ? { opacity: 0, transform: 'translateY(10px)' } : { opacity: 0, transform: 'scale(.96)' };
    move(menu, [{}, away], { duration: 120, easing: 'ease-in', fill: 'forwards' }).then(() => menu.remove());
  }
  current = { anchor, menu, close };
  anchor.setAttribute('aria-haspopup', 'menu');
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside);
  document.addEventListener('scroll', scrolled, true);
  document.addEventListener('keydown', keys, true);
  for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, place);
  place();
  if (up) move(menu, [{ clipPath: 'inset(calc(100% - 24px) -40px -50px -40px round 22px)', transform: 'translateY(8px)', opacity: .4 }, { clipPath: 'inset(-40px -40px -50px -40px round 22px)', transform: 'none', opacity: 1 }], { duration: 300 });
  if (!touch.matches) options[0].focus({ preventScroll: true }); // na telefonie schowałoby to klawiaturę
}
export const closeMenu = () => current?.close();
