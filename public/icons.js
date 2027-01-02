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

// Ikony menu „Aa” i dodatków do odpowiedzi
Object.assign(ICONS, {
  bold: icon('<path d="M6.500 4h4.300a2.900 2.900 0 0 1 0 5.800H6.500zM6.500 9.800h5.100a3.100 3.100 0 0 1 0 6.200H6.500z" stroke-width="2.300"/>'),
  italic: icon('<path d="M8.500 4h6M5.500 16h6M11.700 4 8.300 16"/>'),
  strike: icon('<path d="M14 6.300C13.400 4.800 12 4 10 4 7.700 4 6.200 5.100 6.200 6.800c0 3.800 7.900 2.200 7.900 6.200 0 1.900-1.700 3-4.100 3-2.300 0-3.900-1-4.400-2.700M3.500 10h13"/>'),
  marker: icon('<path d="m7.500 14.400.5-2.900 6-7.300 2.800 2.300-6 7.300zM8 11.500l2.800 2.300"/><path d="M3.500 17h9" stroke-width="2.600" opacity=".35"/>'),
  code: icon('<path d="M7 6 3 10l4 4M13 6l4 4-4 4"/>'),
  heading: icon('<path d="M5.500 4v12M14.500 4v12M5.500 10h9"/>'),
  bullets: icon('<path d="M8 5.500h8.500M8 10h8.500M8 14.500h8.500"/><path d="M4 5.500h.01M4 10h.01M4 14.500h.01" stroke-width="2.700"/>'),
  numbers: icon('<path d="M9 5.500h7.500M9 10h7.500M9 14.500h7.500M3.500 4.300 4.800 3.500v4.200M3.300 12.700c.3-1.300 2.700-1.200 2.500.3-.1.900-1.500 1.700-2.600 3h2.800"/>'),
  quote: icon('<path d="M4 4.500v11M8 6.500h8.500M8 10h8.500M8 13.500h5"/>'),
  tasks: icon('<rect x="3" y="3.500" width="5" height="5" rx="1.500"/><path d="M11 6h6M11 14h6M3.200 14l1.700 1.800 3.200-3.800"/>'),
  table: icon('<rect x="3" y="4" width="14" height="12" rx="2.500"/><path d="M3 8.200h14M8 8.200V16M12.700 8.200V16"/>'),
  chart: icon('<path d="M4.500 16v-5M10 16V4.500M15.500 16V8.500" stroke-width="2.600"/>'),
  choices: icon('<rect x="3" y="3.500" width="14" height="5.300" rx="2.650"/><rect x="3" y="11.200" width="14" height="5.300" rx="2.650"/><path d="M6.500 6.150h4M6.500 13.850h6"/>'),
  think: icon('<path d="M7.700 14.300c0-1.500-2.700-2.700-2.700-5.900a5 5 0 0 1 10 0c0 3.200-2.700 4.400-2.700 5.900zM8.200 17h3.600"/>'),
  sources: icon('<path d="M8.500 11.500a3.200 3.200 0 0 0 4.600 0l2.700-2.700a3.250 3.250 0 0 0-4.600-4.600l-1 1M11.500 8.500a3.200 3.200 0 0 0-4.600 0l-2.700 2.700a3.250 3.250 0 0 0 4.600 4.600l1-1"/>'),
  eye: icon('<path d="M2.800 10S5.300 5.300 10 5.300 17.200 10 17.200 10 14.700 14.700 10 14.700 2.800 10 2.800 10z"/><circle cx="10" cy="10" r="2.200"/>'),
  next: icon('<path d="m7.500 5 5 5-5 5"/>'),
  forward: icon('<path d="M4.500 10H15M10.800 5.800 15 10l-4.200 4.200"/>'),
  follow: icon('<path d="M5 4.500v3.700a3 3 0 0 0 3 3h7M11.800 8l3.200 3.200-3.200 3.200"/>'),
  stats: icon('<path d="M3.500 15.500 7.800 10l3 2.700 5.700-7.200M12.700 5.300l3.900.1.2 3.900"/>'),
  ask: icon('<path d="M5.800 3.500h8.400A2.800 2.800 0 0 1 17 6.300v5.400a2.800 2.800 0 0 1-2.800 2.800h-4L6.500 17.300v-2.800h-.7A2.800 2.800 0 0 1 3 11.700V6.300a2.800 2.800 0 0 1 2.800-2.800z"/><path d="M8.300 7.500c.2-1 .9-1.500 1.800-1.500 1 0 1.700.6 1.700 1.500 0 1.200-1.700 1.300-1.700 2.400M10.050 11.900h.01"/>'),
});

/** Mały przycisk z samą ikoną. */
export function iconButton(cls, label, name, onClick) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, innerHTML: ICONS[name], title: label, onclick: onClick });
  b.setAttribute('aria-label', label);
  return b;
}

/** Przycisk „Kopiuj”. text(): co ma trafić do schowka. */
export function copyButton(cls, text) {
  const b = iconButton(cls, 'Kopiuj', 'copy', async () => {
    let ok = true;
    try { await navigator.clipboard.writeText(text()); } catch { ok = false; }
    b.innerHTML = ICONS[ok ? 'done' : 'close'];
    b.title = ok ? 'Skopiowano' : 'Nie udało się skopiować';
    b.classList.add('said');
    setTimeout(() => { b.innerHTML = ICONS.copy; b.title = 'Kopiuj'; b.classList.remove('said'); }, 1800);
  });
  return b;
}
