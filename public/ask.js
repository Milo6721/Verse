import { move } from './motion.js';

function open(question, yes, field) {
  const dialog = Object.assign(document.createElement('dialog'), { className: 'ask' });
  const text = Object.assign(document.createElement(field ? 'label' : 'p'), { textContent: question, id: 'ask-text' });
  dialog.setAttribute('aria-labelledby', text.id);
  const row = document.createElement('div');
  const close = value => move(dialog, [{}, { opacity: 0, transform: 'translateY(4px) scale(.98)' }], { duration: 120, easing: 'ease-in' }).then(() => dialog.close(value));
  const button = (label, cls, value) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: cls, textContent: label });
    b.onclick = () => close(value);
    return b;
  };
  row.append(button('Anuluj', 'quiet', ''), button(yes, 'primary', 'tak'));
  dialog.append(text, ...(field ? [field] : []), row);
  if (field) {
    field.id = 'ask-field';
    text.htmlFor = field.id;
    field.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); close('tak'); } };
  }
  dialog.onclick = e => { if (e.target === dialog) close(''); }; // kliknięcie obok okna
  document.body.append(dialog);
  dialog.showModal();
  if (field) { field.focus(); field.select(); }
  return new Promise(done => {
    dialog.onclose = () => { dialog.remove(); done(dialog.returnValue === 'tak'); };
  });
}

/** Pytanie „na pewno?” w stylu strony. Zwraca true, gdy ktoś potwierdzi. */
export const ask = (question, yes) => open(question, yes);

/** Pytanie z polem do wpisania. Zwraca wpisany tekst albo null. */
export async function askText(question, yes, value, maxLength) {
  const field = Object.assign(document.createElement('input'), { type: 'text', value, maxLength, autocomplete: 'off' });
  return (await open(question, yes, field)) && field.value.trim() ? field.value.trim() : null;
}
