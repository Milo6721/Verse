import { ICONS } from './icons.js';
import { move } from './motion.js';

let current = null;
const touch = matchMedia('(hover: none)');

/** Małe menu przy przycisku. items: [{ label, icon, run, danger }]. Drugie kliknięcie przycisku je zamyka. */
export function popMenu(anchor, label, items) {
  if (current?.anchor === anchor) return current.close();
  current?.close();
  const menu = Object.assign(document.createElement('div'), { className: 'pop' });
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', label);
  const options = items.map(({ label, icon, run, danger }) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: danger ? 'danger' : '', innerHTML: ICONS[icon] });
    b.setAttribute('role', 'menuitem');
    b.append(label);
    b.onclick = () => { close(); run(); };
    return b;
  });
  menu.append(...options);
  document.body.append(menu);

  /** Pod przyciskiem, a gdy brakuje tam miejsca (także przez klawiaturę telefonu), nad nim. */
  function place() {
    if (!anchor.isConnected) return;
    const a = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    const view = window.visualViewport ?? { offsetTop: 0, height: innerHeight };
    const below = a.bottom + 10 + h <= view.offsetTop + view.height - 8;
    menu.style.top = `${Math.max(view.offsetTop + 8, below ? a.bottom + 10 : a.top - 10 - h)}px`;
    menu.style.left = `${Math.max(8, Math.min(a.left, document.documentElement.clientWidth - w - 8))}px`;
    menu.style.setProperty('--from', below ? '-8px' : '8px');
    menu.style.transformOrigin = `${Math.round(a.left + a.width / 2 - menu.offsetLeft)}px ${below ? 0 : h}px`;
  }
  const outside = e => { if (!menu.contains(e.target) && !anchor.contains(e.target)) close(); };
  const scrolled = e => { if (e.target.contains?.(anchor)) close(); };
  const keys = e => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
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
    move(menu, [{}, { opacity: 0, transform: 'scale(.96)' }], { duration: 120, easing: 'ease-in', fill: 'forwards' }).then(() => menu.remove());
  }
  current = { anchor, menu, close };
  anchor.setAttribute('aria-haspopup', 'menu');
  anchor.setAttribute('aria-expanded', 'true');
  document.addEventListener('pointerdown', outside);
  document.addEventListener('scroll', scrolled, true);
  document.addEventListener('keydown', keys, true);
  for (const type of ['resize', 'scroll']) window.visualViewport?.addEventListener(type, place);
  place();
  if (!touch.matches) options[0].focus({ preventScroll: true }); // na telefonie schowałoby to klawiaturę
}
export const closeMenu = () => current?.close();
