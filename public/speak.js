// Czytanie odpowiedzi na głos głosem wbudowanym w urządzenie.
const synth = window.speechSynthesis;
export const canSpeak = Boolean(synth && window.SpeechSynthesisUtterance);

const plain = text => text.replace(/^```.*$/gm, '').replace(/^#{1,3}\s+/gm, '').replace(/\*\*|`/g, '').replace(/https?:\/\/\S+/g, 'link');
const isEnglish = text => !/[ąćęłńóśźż]/i.test(text) && /\b(the|and|you|are|with|for)\b/i.test(text);

let now = null; // trzyma też zdania: bez tego Chrome potrafi je zgubić w połowie
export function stopSpeaking() { now?.stop(); }

/** Czyta tekst zdanie po zdaniu. onEnd: gdy skończy albo ktoś przerwie. */
export function speak(text, onEnd) {
  stopSpeaking();
  const clean = plain(text), lang = isEnglish(clean) ? 'en' : 'pl';
  const voice = synth.getVoices().find(v => v.lang.toLowerCase().startsWith(lang));
  const lines = (clean.match(/[\s\S]+?(?:[.!?…]+(?=\s|$)|\n+|$)/g) ?? []).map(s => s.trim()).filter(Boolean).map(s => {
    const u = new SpeechSynthesisUtterance(s);
    u.lang = lang === 'pl' ? 'pl-PL' : 'en-US';
    if (voice) u.voice = voice;
    return u;
  });
  const me = { lines, stop() { finish(); synth.cancel(); } };
  function finish() {
    if (now !== me) return;
    now = null;
    onEnd();
  }
  now = me;
  if (!lines.length) return finish();
  for (const u of lines) u.onerror = finish;
  lines.at(-1).onend = finish;
  for (const u of lines) synth.speak(u);
}
addEventListener('pagehide', stopSpeaking);
