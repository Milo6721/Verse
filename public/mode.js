// Przełącznik „Actual intelligence” / „Artificial intelligence” nad polem pisania.
const MODES = [[false, 'Actual intelligence'], [true, 'Artificial intelligence']];

/** onPick(ai): ktoś zmienił tryb. Zwraca set(ai, disabled). */
export function modeSwitch(form, onPick) {
  const box = Object.assign(document.createElement('fieldset'), { className: 'modes' });
  box.innerHTML = '<legend class="sr">Tryb rozmowy</legend>';
  const inputs = MODES.map(([ai, name]) => {
    const label = document.createElement('label'), input = Object.assign(document.createElement('input'), { type: 'radio', name: 'mode', className: 'sr' });
    label.lang = 'en';
    label.append(input, name);
    label.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><path d="M1.500 5.400C18 2.900 34 2.500 52 3.700s33 1.700 46.500-.6"/></svg>'); // podkreślenie pisakiem
    input.onchange = () => onPick(ai);
    box.append(label);
    return input;
  });
  form.before(box);
  return (ai, disabled) => {
    inputs[ai ? 1 : 0].checked = true;
    box.disabled = disabled;
  };
}
