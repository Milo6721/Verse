import { redis } from './store.js';
import { tally } from './stats.js';

export const MAX_TEXT = 2000;
export const KEEP = 90 * 24 * 3600; // rozmowy znikają po 90 dniach bez wiadomości

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

/** Zamienia błędy na czytelne odpowiedzi JSON. */
export const handle = fn => async request => {
  try { return await fn(request); } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: 'Coś poszło nie tak po naszej stronie. Spróbuj za chwilę.' }, 500);
  }
};

export async function readBody(request) {
  // Wymóg JSON blokuje też zwykłe formularze wysyłane z obcych stron.
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new HttpError(415, 'Oczekiwano JSON.');
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Nieprawidłowe dane.');
  return body;
}

export const ip = request => request.headers.get('x-real-ip') || 'nieznane';

export async function limit(key, max, seconds, by = 1) {
  const [count] = await redis(['INCRBY', key, by], ['EXPIRE', key, seconds, 'NX']);
  return count <= max;
}

export function cleanText(text, max = MAX_TEXT, canBeEmpty = false) {
  const t = typeof text === 'string' ? text.trim() : '';
  if (!t && !canBeEmpty) throw new HttpError(400, 'Wpisz wiadomość.');
  if (t.length > max) throw new HttpError(400, `Wiadomość może mieć najwyżej ${max} znaków.`);
  return t;
}

/**
 * Sprawdza, że rozmowa istnieje. Mówi też, czy jest zbanowana, co z niej cofnięto
 * (gone: numery obrazów albo "m" i numer wiadomości) i jak oceniono odpowiedzi (rates: { numer wiadomości: 1 albo -1 }).
 */
export async function findConversation(id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, 'Nie ma takiej rozmowy.');
  const [[at, banned, gone, rates, unread, ai]] = await redis(['HMGET', `conv:${id}`, 'at', 'banned', 'gone', 'rates', 'unread', 'ai']);
  if (!at) throw new HttpError(404, 'Ta rozmowa już nie istnieje.');
  return {
    id, banned: String(banned) === '1', ai: String(ai) === '1', unread: Number(unread) || 0,
    gone: gone ? String(gone).split(',') : [],
    rates: rates ? Object.fromEntries(String(rates).split(',').map(r => r.split(':').map(Number))) : {},
  };
}

/** Kto odpowiada w tej rozmowie: sztuczna inteligencja (ai) albo admin. */
export const setMode = (id, ai) => redis(['HSET', `conv:${id}`, 'ai', ai ? 1 : 0]);

/** Jak wyżej, ale do zbanowanej rozmowy nie da się nic dopisać. */
export async function openConversation(id) {
  if ((await findConversation(id)).banned) throw new HttpError(403, 'Ten czat został zbanowany.');
  return id;
}

/** Usuwa rozmowę razem z jej obrazami. */
export async function deleteConversation(id) {
  const { messages } = await messagesAfter(id, 0);
  const images = messages.flatMap(m => m.images ?? []);
  await redis(['DEL', `conv:${id}`], ['DEL', `msgs:${id}`], ['DEL', `typing:${id}`], ['DEL', `ai:lock:${id}`], ['ZREM', 'convs', id],
    ...images.flatMap(i => [['DEL', `img:${i.id}`], ['ZREM', 'imgs', i.id]]));
}

export const isVisible = m => m.text || m.images || m.blocks || m.again; // po cofnięciu wiadomość jest pusta, ale trzyma miejsce na liście
const preview = m => (m.again ? 'Prosi o inną odpowiedź' : (m.qa ? m.qa.map(([, a]) => a).join(', ') : m.text).slice(0, 120) || (m.images?.length ? 'Obraz' : 'Dodatek bez tekstu'));

/** blocks: tabele, wykresy itd. (blocks.js). ai: odpowiedź napisała sztuczna inteligencja (ai.js). qa: odpowiedzi na pytania admina. again: zamiast pytania prośba o jeszcze jedną odpowiedź. first: od tej wiadomości zaczyna się rozmowa. */
export async function addMessage(id, from, text, { images = [], blocks = [], qa, again = false, ai = false, first = false } = {}) {
  const at = Date.now();
  await redis(
    ['RPUSH', `msgs:${id}`, JSON.stringify({ from, text, at, ...(images.length && { images }), ...(blocks.length && { blocks }), ...(qa && { qa }), ...(again && { again }), ...(ai && { ai }) })],
    ['HSET', `conv:${id}`, 'last', preview({ text, images, qa, again }), 'from', from, 'by', ai ? 'ai' : '', 'at', at],
    from === 'user' ? ['HINCRBY', `conv:${id}`, 'unread', 1] : ['HSET', `conv:${id}`, 'unread', 0],
    ['ZADD', 'convs', at, id],
    ['EXPIRE', `msgs:${id}`, KEEP],
    ['EXPIRE', `conv:${id}`, KEEP],
    ...tally({ chats: first ? 1 : 0, [from === 'user' ? 'asks' : ai ? 'ai' : 'own']: 1 }, at),
  );
}

/** Cofa jeden obraz wysłany przez admina. Tekst wiadomości zostaje, a sama wiadomość trzyma miejsce na liście. */
export async function withdrawImage({ id, gone }, imageId) {
  const { messages } = await messagesAfter(id, 0);
  const index = messages.findIndex(m => m.from === 'admin' && m.images?.some(i => i.id === imageId));
  if (index < 0) throw new HttpError(404, 'Tego obrazu już nie ma.');
  const { images, ...rest } = messages[index];
  const left = images.filter(i => i.id !== imageId);
  messages[index] = left.length ? { ...rest, images: left } : rest;
  const last = messages.findLast(isVisible);
  await redis(
    ['LSET', `msgs:${id}`, index, JSON.stringify(messages[index])],
    ['HSET', `conv:${id}`, 'gone', [...gone, imageId].slice(-50).join(','), ...(last ? ['last', preview(last), 'from', last.from] : [])],
    ['DEL', `img:${imageId}`],
    ['ZREM', 'imgs', imageId],
  );
}

/** Użytkownik cofa swoją ostatnią wiadomość (numer n), dopóki nikt nie odpowiedział. Gdy nic więcej nie ma, znika cała rozmowa. */
export async function takeBack({ id, gone, unread }, n) {
  const { messages } = await messagesAfter(id, 0);
  const index = messages.findLastIndex(isVisible), m = messages[index];
  if (!m || index !== n || m.from !== 'user') throw new HttpError(409, 'Odpowiedź już przyszła, więc nie da się cofnąć pytania.');
  const last = messages.slice(0, index).findLast(isVisible);
  if (!last) {
    await deleteConversation(id);
    return { empty: true };
  }
  await redis(
    ['LSET', `msgs:${id}`, index, JSON.stringify({ from: 'user', text: '', at: m.at })],
    ['HSET', `conv:${id}`, 'gone', [...gone, `m${index}`].slice(-50).join(','), 'last', preview(last), 'from', last.from, 'unread', Math.max(0, unread - 1)],
    ...(m.images ?? []).flatMap(i => [['DEL', `img:${i.id}`], ['ZREM', 'imgs', i.id]]),
  );
  return { empty: false };
}

/** Prośba o inną odpowiedź. Można o nią prosić tylko wtedy, gdy jakaś odpowiedź już jest. */
export async function askAgain(id) {
  const { messages } = await messagesAfter(id, 0);
  if (messages.findLast(isVisible)?.from !== 'admin') throw new HttpError(409, 'Odpowiedź dopiero powstaje.');
  await addMessage(id, 'user', '', { again: true });
}

/** Ocena odpowiedzi o numerze n: 1 (pomogła), -1 (nie pomogła) albo 0 (bez oceny). */
export async function rateAnswer({ id, rates }, n, value) {
  if (!Number.isInteger(n) || n < 0 || ![1, 0, -1].includes(value)) throw new HttpError(400, 'Nieprawidłowe dane.');
  const { messages: [m] } = await messagesAfter(id, n, n);
  if (m?.from !== 'admin') throw new HttpError(404, 'Nie ma takiej odpowiedzi.');
  const next = Object.entries({ ...rates, [n]: value }).filter(([, v]) => v);
  await redis(['HSET', `conv:${id}`, 'rates', next.map(r => r.join(':')).join(',')]);
}

export async function messagesAfter(id, after, to = -1) {
  const from = Math.max(0, Number.parseInt(after, 10) || 0);
  const [rows] = await redis(['LRANGE', `msgs:${id}`, from, to]);
  return { from, messages: rows.map(r => (typeof r === 'string' ? JSON.parse(r) : r)) };
}
