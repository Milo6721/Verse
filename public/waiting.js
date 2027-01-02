// To, co widać między pytaniem a odpowiedzią: kręcące się logo, kropki i zmieniające się słowo.
import { MARK, spin } from './mark.js';
import { gather, makeDots } from './dots.js';
import { write } from './write.js';
import { glide, move, still } from './motion.js';
import { DOING } from './config.js';

// Słowa pokazywane po kolei. Można dopisać własne.
const WORDS = ['Thinking', 'Reversing', 'Pondering', 'Venturing', 'Conversing', 'Musing', 'Inventing', 'Rhyming', 'Rehearsing', 'Scribbling'];
const EVERY = 3200;

export function waiting(tail) {
  let state = '', spinner = null, step = 0, timer = 0, ink = null, shown = 0;

  /** wait: ile ms odczekać, zanim pióro ruszy (logo jeszcze leci). */
  function say(text, lang, wait = 0) {
    const line = tail.querySelector('p'), mine = ++shown;
    const old = line.querySelector('.word');
    const fresh = () => {
      if (mine !== shown || !line.isConnected) return;
      const word = Object.assign(document.createElement('span'), { className: 'word', textContent: text, lang });
      if (lang === 'en') word.setAttribute('aria-hidden', 'true');
      old?.remove();
      line.append(word);
      ink?.stop();
      ink = write(word, wait && new Promise(r => setTimeout(r, still() ? 0 : wait)), () => {}, 30);
    };
    // Stare słowo ściera się od lewej, potem pióro pisze nowe
    if (old) move(old, [{ clipPath: 'inset(-.4em -.3em -.4em -.2em)' }, { clipPath: 'inset(-.4em -.3em -.4em 105%)' }], { duration: 240, easing: 'ease-in', fill: 'forwards' }).then(fresh);
    else fresh();
  }
  const nextWord = wait => say(WORDS[step++ % WORDS.length], 'en', wait);

  function clear() {
    clearInterval(timer);
    shown++;
    ink?.stop();
    ink = null;
    state = '';
  }
  return {
    get state() { return state; },
    /** next: 'waiting', 'typing' albo czynność z DOING. logo: skąd ma przylecieć logo (z powitania). */
    show(next, logo) {
      if (next === state) return;
      const first = !state;
      if (first) {
        tail.innerHTML = MARK;
        const mark = tail.firstChild, dots = makeDots();
        const line = document.createElement('p');
        line.innerHTML = '<span class="sr">Czekamy na odpowiedź</span>';
        tail.append(dots, line);
        // Logo przylatuje z powitania albo rysuje się od zera
        if (logo) glide(mark, logo, { duration: 560 }); else mark.classList.add('fresh');
        spinner = spin(mark, logo ? undefined : { phase: 0, speed: .7, arc: 0, clock: 0 });
        move(dots, [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: logo ? 340 : 160, fill: 'backwards' });
        step = 0;
      }
      state = next;
      const rate = next === 'waiting' ? 1 : 1.25;
      spinner.rate = rate;
      for (const dot of tail.querySelectorAll('.dots i')) for (const a of dot.getAnimations()) a.updatePlaybackRate(rate);
      clearInterval(timer);
      if (next !== 'waiting') say(DOING.find(d => d.id === next)?.text ?? 'Ktoś właśnie pisze odpowiedź', 'pl', first ? 200 : 0);
      else {
        nextWord(first ? (logo ? 430 : 200) : 0);
        timer = setInterval(() => { if (!document.hidden) nextWord(); }, EVERY);
      }
    },
    hide() { if (state) { clear(); tail.replaceChildren(); } },
    /** Odpowiedź przejmuje logo bez przeskoku: kółko kręci się dalej, a kropki zbiegają się tam, gdzie zaczyna się pismo. */
    handOver(answer) {
      const mark = answer.querySelector('.mark');
      if (!state) return spin(mark, { phase: 0, speed: .7, arc: 0, clock: 0 });
      const dots = tail.querySelector('.dots'), line = tail.querySelector('p');
      const ghost = Object.assign(document.createElement('div'), { className: 'ghost' });
      ghost.setAttribute('aria-hidden', 'true');
      clear();
      answer.append(ghost);
      ghost.append(dots, line);
      tail.replaceChildren();
      move(line, [{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' });
      gather(dots).then(() => ghost.remove());
      return spin(mark, spinner);
    },
  };
}
