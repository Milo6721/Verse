import { redis } from './store.js';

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

/** Sprawdza, że rozmowa istnieje, i mówi, czy jest zbanowana. */
export async function findConversation(id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, 'Nie ma takiej rozmowy.');
  const [[at, banned]] = await redis(['HMGET', `conv:${id}`, 'at', 'banned']);
  if (!at) throw new HttpError(404, 'Ta rozmowa już nie istnieje.');
  return { id, banned: String(banned) === '1' };
}

/** Jak wyżej, ale do zbanowanej rozmowy nie da się nic dopisać. */
export async function openConversation(id) {
  if ((await findConversation(id)).banned) throw new HttpError(403, 'Ten czat został zbanowany.');
  return id;
}

/** Usuwa rozmowę razem z jej obrazami. */
export async function deleteConversation(id) {
  const { messages } = await messagesAfter(id, 0);
  const images = messages.flatMap(m => m.images ?? []);
  await redis(['DEL', `conv:${id}`], ['DEL', `msgs:${id}`], ['DEL', `typing:${id}`], ['ZREM', 'convs', id],
    ...images.flatMap(i => [['DEL', `img:${i.id}`], ['ZREM', 'imgs', i.id]]));
}

export async function addMessage(id, from, text, images = []) {
  const at = Date.now();
  await redis(
    ['RPUSH', `msgs:${id}`, JSON.stringify({ from, text, at, ...(images.length && { images }) })],
    ['HSET', `conv:${id}`, 'last', text.slice(0, 120) || 'Obraz', 'from', from, 'at', at],
    from === 'user' ? ['HINCRBY', `conv:${id}`, 'unread', 1] : ['HSET', `conv:${id}`, 'unread', 0],
    ['ZADD', 'convs', at, id],
    ['EXPIRE', `msgs:${id}`, KEEP],
    ['EXPIRE', `conv:${id}`, KEEP],
  );
}

export async function messagesAfter(id, after) {
  const from = Math.max(0, Number.parseInt(after, 10) || 0);
  const [rows] = await redis(['LRANGE', `msgs:${id}`, from, -1]);
  return { from, messages: rows.map(r => (typeof r === 'string' ? JSON.parse(r) : r)) };
}
