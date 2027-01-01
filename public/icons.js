// Ikony rysowane jedną kreską, pole 20 × 20.
const icon = inner => `<svg viewBox="0 0 20 20" aria-hidden="true">${inner}</svg>`;
const PENCIL = '<path d="m4 16 .8-3.500L13 4.300a1.600 1.600 0 0 1 2.300 0l.4.4a1.600 1.600 0 0 1 0 2.300l-8.200 8.200z"/>';
const THUMB = '<path d="M6.500 9 9.300 3.300c1.300 0 2.200 1 2 2.300L10.900 8h3.900a1.700 1.700 0 0 1 1.700 2l-.9 5a1.900 1.900 0 0 1-1.900 1.500H6.500zM6.500 9H4.700a1.200 1.200 0 0 0-1.200 1.200v5.100a1.200 1.200 0 0 0 1.200 1.200h1.800"/>';
export const ICONS = {
  plus: icon('<path d="M10 4.500v11M4.500 10h11"/>'),
  photo: icon('<rect x="3" y="4" width="14" height="12" rx="2.500"/><circle cx="7.300" cy="8.200" r="1.200"/><path d="m3.500 14.500 3.700-3.500 2.600 2.300 3.200-3.300 3.700 3.600"/>'),
  camera: icon('<path d="M3 7.500a1.800 1.800 0 0 1 1.800-1.800h1.700L7.700 4h4.600l1.200 1.700h1.700A1.800 1.800 0 0 1 17 7.500v6.200a1.800 1.800 0 0 1-1.800 1.800H4.800A1.800 1.800 0 0 1 3 13.700z"/><circle cx="10" cy="10.400" r="2.700"/>'),
  draw: icon('<path d="M3.300 13.700c1.900-5.300 4.600-8.200 5.900-7.100 1.500 1.300-3 6.400-1.300 7.200 1.500.7 3-3.400 4.500-2.900 1.200.4-.3 2.800 1 3.100 1 .2 2-.8 3.300-2.200"/>'),
  mic: icon('<rect x="7.500" y="3" width="5" height="9" rx="2.500"/><path d="M4.800 9.800a5.200 5.200 0 0 0 10.400 0M10 15v2.300"/>'),
  copy: icon('<rect x="7" y="7" width="9.500" height="9.500" rx="2.500"/><path d="M4.600 12.700a1.700 1.700 0 0 1-1.100-1.600V5.700a2.200 2.200 0 0 1 2.200-2.200h5.400a1.700 1.700 0 0 1 1.600 1.100"/>'),
  done: icon('<path d="m4.500 10.500 3.700 3.800 7.300-8.300"/>'),
  up: icon(THUMB),
  down: icon(`<g transform="rotate(180 10 10)">${THUMB}</g>`),
  speak: icon('<path d="M3.500 8v4h2.700l3.800 3.300V4.700L6.200 8zM12.800 7.500a3.500 3.500 0 0 1 0 5M14.900 5.300a6.600 6.600 0 0 1 0 9.400"/>'),
  stop: icon('<rect x="6" y="6" width="8" height="8" rx="1.800" fill="currentColor"/>'),
  again: icon('<path d="M15.900 11.300a6 6 0 1 1-1.300-5.200L16.500 8M16.500 4.200V8h-3.800"/>'),
  more: icon('<path d="M5 10h.01M10 10h.01M15 10h.01" stroke-width="2.700"/>'),
  pin: icon('<path d="M7.300 3.500h5.400l-.6 4.700 2.400 2.900h-9l2.400-2.900zM10 11.100v5.400"/>'),
  pencil: icon(PENCIL),
  share: icon('<path d="M10 12.300V3.700M6.700 6.700 10 3.400l3.300 3.300M5.500 9.500h-1v5.700a1.300 1.300 0 0 0 1.300 1.300h8.400a1.300 1.300 0 0 0 1.300-1.300V9.500h-1"/>'),
  save: icon('<path d="M10 3.700v8.600M6.700 9.300l3.300 3.300 3.300-3.300M4.500 12.500v2.700a1.300 1.300 0 0 0 1.300 1.300h8.400a1.300 1.300 0 0 0 1.300-1.300v-2.700"/>'),
  trash: icon('<path d="M4 5.500h12M8 5.300V3.800h4v1.500M5.500 5.500l.7 9.200a2 2 0 0 0 2 1.800h3.600a2 2 0 0 0 2-1.800l.7-9.200"/>'),
  undo: icon('<path d="M7.500 4.500 3.800 8.200l3.700 3.700M4 8.200h7.700a4 4 0 0 1 0 8H8.500"/>'),
  close: icon('<path d="m5 5 10 10M15 5 5 15"/>'),
};

/** Mały przycisk z samą ikoną. */
export function iconButton(cls, label, name, onClick) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, innerHTML: ICONS[name], title: label, onclick: onClick });
  b.setAttribute('aria-label', label);
  return b;
}
