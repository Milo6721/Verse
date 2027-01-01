import { move } from './motion.js';

/** Pytanie „na pewno?” w stylu strony. Zwraca true, gdy ktoś potwierdzi. */
export function ask(question, yes) {
  const dialog = Object.assign(document.createElement('dialog'), { className: 'ask' });
  const text = Object.assign(document.createElement('p'), { textContent: question, id: 'ask-text' });
  dialog.setAttribute('aria-labelledby', text.id);
  const row = document.createElement('div');
  const close = value => move(dialog, [{}, { opacity: 0, transform: 'translateY(4px) scale(.98)' }], { duration: 120, easing: 'ease-in' }).then(() => dialog.close(value));
  const button = (label, cls, value) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, textContent: label });
    b.onclick = () => close(value);
    return b;
  };
  row.append(button('Anuluj', 'quiet', ''), button(yes, 'primary', 'tak'));
  dialog.append(text, row);
  dialog.onclick = e => { if (e.target === dialog) close(''); }; // kliknięcie obok okna
  document.body.append(dialog);
  dialog.showModal();
  return new Promise(done => {
    dialog.onclose = () => { dialog.remove(); done(dialog.returnValue === 'tak'); };
  });
}
