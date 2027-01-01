import { MODELS } from './config.js';
import { move } from './motion.js';

const KEY = 'model';
const icon = inner => `<svg viewBox="0 0 20 20" aria-hidden="true">${inner}</svg>`;
const element = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });

/** Przycisk z nazwą modelu i rozwijaną listą. */
export function modelPicker() {
  let current = MODELS[0], isOpen = false;
  try { current = MODELS.find(m => m.id === localStorage.getItem(KEY)) ?? current; } catch {}

  const box = element('div', 'picker');
  const button = Object.assign(element('button', 'model'), { type: 'button' });
  const menu = Object.assign(element('div', 'models'), { hidden: true });
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', 'Model');
  button.setAttribute('aria-haspopup', 'menu');
  box.append(button, menu);

  const options = MODELS.map(m => {
    const o = Object.assign(element('button', '', `${icon(m.icon)}<b></b><small></small>${icon('<path d="m4.500 10.500 3.700 3.800 7.300-8.300"/>')}`), { type: 'button' });
    o.setAttribute('role', 'menuitemradio');
    o.querySelector('b').textContent = m.name;
    o.querySelector('small').textContent = m.about;
    o.querySelector('small').lang = 'en';
    o.onclick = () => {
      current = m;
      try { localStorage.setItem(KEY, m.id); } catch {}
      draw();
      toggle(false);
      button.focus();
    };
    menu.append(o);
    return o;
  });
  function draw() {
    const name = element('span', 'word');
    name.textContent = current.name;
    button.replaceChildren(name);
    button.insertAdjacentHTML('beforeend', icon('<path d="m6 8 4 4 4-4"/>'));
    button.setAttribute('aria-label', `Model: ${current.name}`);
    options.forEach((o, i) => o.setAttribute('aria-checked', String(MODELS[i] === current)));
  }
  function toggle(open) {
    if (!open && isOpen) move(menu, [{}, { opacity: 0, transform: 'translateY(4px) scale(.98)' }], { duration: 130, easing: 'ease-in' }).then(() => { menu.hidden = !isOpen; });
    else menu.hidden = !open;
    isOpen = open;
    button.setAttribute('aria-expanded', String(open));
    if (open) options[MODELS.indexOf(current)].focus({ preventScroll: true });
  }
  button.onclick = () => toggle(!isOpen);
  box.addEventListener('keydown', e => {
    if (!isOpen) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      options[(options.indexOf(document.activeElement) + step + options.length) % options.length].focus();
    } else if (e.key === 'Escape') { e.stopPropagation(); toggle(false); button.focus(); }
  });
  document.addEventListener('pointerdown', e => { if (isOpen && !box.contains(e.target)) toggle(false); });
  box.addEventListener('focusout', e => { if (isOpen && e.relatedTarget && !box.contains(e.relatedTarget)) toggle(false); });
  draw();
  toggle(false);
  return box;
}
