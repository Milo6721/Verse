// „Podpowiedź AI” nad polem w panelu: szkic trafia do pola, a admin go poprawia i wysyła sam.
// To, co już jest w polu, AI bierze za wskazówkę.
import { api, make } from './shared.js';
import { MARK, spin } from './mark.js';

/**
 * chat: otwarta rozmowa (thread z shared.js). read() i put({ text, blocks }): to, co jest w polu.
 * Zwraca { draw(), reset() }.
 */
export function draftButton(row, { chat, read, put, onError }) {
  let made = null; // ostatni szkic: { text, hint, before }
  let job = null, spinner = null;
  const button = Object.assign(make('button'), { type: 'button', innerHTML: MARK }), label = make('span');
  const back = Object.assign(make('button', '', 'Cofnij szkic'), { type: 'button', onclick() { const { before } = made; made = null; put(before); draw(); } });
  button.append(label);
  button.setAttribute('aria-live', 'polite');
  row.append(button, back);

  const untouched = () => Boolean(made) && read().text === made.text;
  function draw() {
    row.hidden = !chat.id || !(job || made || (chat.last?.m.from === 'user' && !chat.pending));
    label.textContent = job ? 'AI pisze szkic…' : untouched() ? 'Inny szkic' : 'Podpowiedź AI';
    button.title = job ? 'Przerwij' : read().text.trim() && !untouched() ? 'AI dokończy to, co jest w polu' : '';
    back.hidden = Boolean(job) || !made;
    if (job && !spinner) spinner = spin(button.firstChild);
    if (!job && spinner) { spinner.stop(); spinner = null; }
  }
  button.onclick = async () => {
    if (job) { job = null; return draw(); }
    const mine = job = {}, now = read(), fresh = !untouched();
    const before = fresh ? now : made.before, hint = fresh ? now.text.trim() : made.hint;
    onError(null);
    draw();
    try {
      const { text, blocks } = await api('/api/admin', { action: 'draft', id: chat.id, hint });
      if (job !== mine) return; // przerwane albo otwarta jest już inna rozmowa
      const later = read();
      made = { text, hint, before: later.text === now.text ? before : later }; // „Cofnij szkic” oddaje też to, co admin dopisał w trakcie
      put({ text, blocks: [...before.blocks, ...blocks] });
    } catch (e) { if (job === mine) onError(e); }
    if (job === mine) job = null;
    draw();
  };
  return { draw, reset() { job = made = null; draw(); } };
}
