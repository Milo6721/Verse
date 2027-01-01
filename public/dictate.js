import { iconButton } from './icons.js';

// Dyktowanie: przeglądarka zamienia mowę na tekst w polu pisania. Gdy tego nie umie (np. Firefox), przycisku nie ma.
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const ERRORS = {
  'not-allowed': 'Przeglądarka nie ma zgody na mikrofon. Włącz ją w ustawieniach strony.',
  'service-not-allowed': 'Dyktowanie jest wyłączone w ustawieniach tego urządzenia.',
  'audio-capture': 'Nie znaleziono mikrofonu.',
  network: 'Dyktowanie wymaga połączenia z internetem.',
};

export function dictation(form, onError) {
  if (!Recognition) return;
  const input = form.querySelector('textarea');
  const hint = input.placeholder;
  const mic = iconButton('attach mic', 'Dyktuj', 'mic');
  mic.insertAdjacentHTML('beforeend', '<span class="waves" aria-hidden="true"><i></i><i></i><i></i><i></i></span>');
  form.querySelector('.send').before(mic);
  let rec = null;

  function listening(on) {
    form.classList.toggle('listening', on);
    mic.setAttribute('aria-pressed', String(on));
    mic.title = on ? 'Zakończ dyktowanie' : 'Dyktuj';
    mic.setAttribute('aria-label', mic.title);
    input.placeholder = on ? 'Słucham' : hint;
  }
  function start() {
    const before = input.value.trimEnd(), mine = new Recognition();
    rec = mine;
    mine.lang = 'pl-PL';
    mine.interimResults = true;
    mine.continuous = !matchMedia('(hover: none)').matches; // telefony w trybie ciągłym powtarzają zdania
    mine.onresult = e => {
      if (rec !== mine) return;
      const said = Array.from(e.results, r => r[0].transcript.trim()).filter(Boolean).join(' ');
      input.value = [before, said].filter(Boolean).join(' ').slice(0, input.maxLength);
      input.dispatchEvent(new Event('input'));
      input.scrollTop = input.scrollHeight;
    };
    mine.onerror = e => { if (rec === mine && !['aborted', 'no-speech'].includes(e.error)) onError(new Error(ERRORS[e.error] ?? 'Dyktowanie nie zadziałało. Spróbuj ponownie.')); };
    mine.onend = () => { if (rec === mine) { rec = null; listening(false); } };
    onError(null);
    try { mine.start(); listening(true); } catch { rec = null; }
  }
  function cancel() { // po wysłaniu nic już nie może dopisać się do pustego pola
    const mine = rec;
    rec = null;
    mine?.abort();
    listening(false);
  }
  mic.onclick = () => (rec ? rec.stop() : start());
  form.addEventListener('submit', () => { if (rec) cancel(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && rec) rec.stop(); });
  return { cancel };
}
