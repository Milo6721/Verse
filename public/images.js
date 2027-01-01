// Obrazy: zmniejszanie przed wysłaniem, miniatury w polu pisania i podgląd na całym ekranie.
import { iconButton } from './icons.js';
import { closeMenu, popMenu } from './menu.js';
import { openSketch } from './sketch.js';

const MAX_BYTES = 295_000;
const MAX_COUNT = 4;
const STEPS = [[1600, .8], [1600, .65], [1280, .65], [1000, .6], [800, .5], [600, .4]]; // [dłuższy bok, jakość]

function button(cls, label, html = '') {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, innerHTML: html });
  b.setAttribute('aria-label', label);
  return b;
}

const toDataUrl = blob => new Promise((done, fail) => {
  const r = new FileReader();
  r.onload = () => done(r.result);
  r.onerror = fail;
  r.readAsDataURL(blob);
});
const asItem = (src, w, h) => ({ src, data: src.slice(src.indexOf(',') + 1), w, h });

/** Obraz z wysłanej wiadomości zamienia z powrotem na taki, który można wysłać. Gdy już go nie ma: null. */
export async function reuse({ id, src, w, h }) {
  if (src) return asItem(src, w, h);
  const res = await fetch(`/api/image?id=${encodeURIComponent(id)}`).catch(() => null);
  return res?.ok ? asItem(await toDataUrl(await res.blob()), w, h) : null;
}

/** Zmniejsza obraz i zapisuje jako JPEG. Przy okazji znikają ukryte dane zdjęcia, np. miejsce zrobienia. */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [side, quality] of STEPS) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      const w = canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
      const h = canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
      const c = canvas.getContext('2d');
      c.fillStyle = '#fff'; // JPEG nie ma przezroczystości
      c.fillRect(0, 0, w, h);
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, w, h);
      const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', quality));
      if (!blob || blob.size > MAX_BYTES) continue;
      return asItem(await toDataUrl(blob), w, h);
    }
    throw new Error();
  } finally { URL.revokeObjectURL(url); }
}

/** Dodaje do pola pisania przycisk „+”, wklejanie i upuszczanie obrazów oraz miniatury. */
export function attachments(form, onChange) {
  const input = form.querySelector('textarea');
  const row = Object.assign(document.createElement('div'), { className: 'shots', hidden: true });
  const note = Object.assign(document.createElement('p'), { className: 'shots-note' });
  note.setAttribute('role', 'status');
  const pick = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  const choose = camera => {
    if (camera) pick.setAttribute('capture', 'environment'); else pick.removeAttribute('capture');
    pick.click();
  };
  const add = iconButton('attach plus', 'Dodaj zdjęcie lub rysunek', 'plus', () => popMenu(add, 'Dodaj', [
    { label: 'Dodaj zdjęcie', icon: 'photo', run: () => choose(false) },
    ...(matchMedia('(hover: none)').matches ? [{ label: 'Zrób zdjęcie', icon: 'camera', run: () => choose(true) }] : []),
    { label: 'Narysuj', icon: 'draw', run: () => openSketch(file => { take([file]); input.focus(); }) },
  ]));
  form.prepend(row, pick, add);
  let items = [], version = 0, queue = Promise.resolve(), fade = 0;

  function draw(message = '') {
    clearTimeout(fade);
    note.textContent = message;
    if (message) fade = setTimeout(draw, 6000);
    row.hidden = !items.length && !message;
    row.replaceChildren(...items.map(item => {
      const shot = Object.assign(document.createElement('div'), { className: 'shot' });
      const x = button('', 'Usuń obraz', '×');
      x.onclick = () => { items = items.filter(i => i !== item); draw(); input.focus(); };
      shot.append(Object.assign(document.createElement('img'), { src: item.src, alt: 'Dodany obraz' }), x);
      return shot;
    }), note);
    onChange();
  }
  function take(files) {
    const mine = version;
    queue = queue.then(async () => {
      let message = '';
      for (const file of files) {
        if (mine !== version) return;
        if (items.length >= MAX_COUNT) { message = `Najwyżej ${MAX_COUNT} obrazy w jednej wiadomości.`; break; }
        try {
          const item = await shrink(file);
          if (mine !== version) return;
          items.push(item);
        } catch { message = 'Nie udało się otworzyć tego pliku.'; }
      }
      draw(message);
    });
  }

  pick.onchange = () => { take([...pick.files]); pick.value = ''; input.focus(); };
  input.addEventListener('paste', e => {
    const files = [...e.clipboardData.files].filter(f => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); take(files); }
  });
  const dragsFile = e => e.dataTransfer?.types.includes('Files');
  const canDrop = () => form.offsetParent && !form.closest('[inert]');
  let over = 0;
  document.addEventListener('dragover', e => {
    if (!dragsFile(e)) return;
    e.preventDefault();
    form.classList.toggle('drop', Boolean(canDrop()));
    clearTimeout(over);
    over = setTimeout(() => form.classList.remove('drop'), 200); // zdarzenie powtarza się, dopóki plik jest nad stroną
  });
  document.addEventListener('drop', e => {
    if (!dragsFile(e)) return;
    e.preventDefault(); // bez tego przeglądarka otworzyłaby plik zamiast strony
    form.classList.remove('drop');
    if (canDrop()) take([...e.dataTransfer.files]);
  });
  return {
    get items() { return items; },
    get version() { return version; },
    ready: () => queue,
    put(back) { items = [...back, ...items].slice(0, MAX_COUNT); draw(); },
    remove(sent) { items = items.filter(i => !sent.includes(i)); draw(); },
    clear() { version++; items = []; closeMenu(); draw(); },
  };
}

const viewer = document.createElement('dialog');
viewer.className = 'viewer';
viewer.setAttribute('aria-label', 'Obraz');
viewer.onclick = () => viewer.close();
document.body.append(viewer);
export const closeViewer = () => viewer.close();

/** Zdejmuje cofnięty obraz z ekranu, także z podglądu. */
export function dropPicture(id) {
  document.querySelector(`.pic-box[data-image="${CSS.escape(id)}"]`)?.remove();
  if (viewer.open && viewer.dataset.image === id) viewer.close();
}

/** Obrazy w wiadomości. onUndo(id): gdy podane, każdy obraz ma przycisk „Cofnij”. Rozmiar jest znany z góry, więc nic nie skacze przy wczytywaniu. */
export function pictures(images, onUndo) {
  const box = Object.assign(document.createElement('div'), { className: 'pics' });
  const size = images.length > 1 ? 180 : 320;
  for (const { id = '', w, h, src = `/api/image?id=${encodeURIComponent(id)}` } of images) {
    const b = button('pic', 'Powiększ obraz');
    b.style.width = `${Math.round(Math.max(64, Math.min(w, size, size * w / h)))}px`;
    b.style.aspectRatio = `${w} / ${h}`;
    const frame = Object.assign(document.createElement('div'), { className: 'pic-box' });
    frame.dataset.image = id;
    const img = Object.assign(document.createElement('img'), { src, alt: '' });
    img.onerror = () => b.replaceWith(Object.assign(document.createElement('p'), { className: 'pic-gone', textContent: 'Tego obrazu już nie ma.' }));
    b.append(img);
    b.onclick = () => {
      const close = iconButton('icon', 'Zamknij', 'close');
      viewer.replaceChildren(Object.assign(document.createElement('img'), { src, alt: 'Obraz z wiadomości' }), close);
      viewer.dataset.image = id;
      viewer.showModal();
    };
    frame.append(b);
    if (onUndo && id) {
      const undo = button('undo', 'Cofnij obraz', 'Cofnij');
      undo.onclick = () => onUndo(id, undo);
      frame.append(undo);
    }
    box.append(frame);
  }
  return box;
}
