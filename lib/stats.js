// Liczniki do statystyk w panelu. Jeden dzień to jeden wpis w bazie, bez treści rozmów.
import { redis } from './store.js';

const KEEP = 400 * 86400;
const date = new Intl.DateTimeFormat('sv', { timeZone: 'Europe/Warsaw' });
export const dayKey = (at = Date.now()) => date.format(at); // 2027-01-31
const FIELDS = ['chats', 'asks', 'ai', 'own', 'drafts', 'searches', 'cost']; // cost: w milionowych częściach dolara

/** Polecenia, które dopisują do dzisiejszego dnia, np. { chats: 1, asks: 1 }. */
export const tally = (counts, at = Date.now()) => [
  ...Object.entries(counts).filter(([, n]) => n).map(([field, n]) => ['HINCRBY', `stat:${dayKey(at)}`, field, Math.round(n)]),
  ['EXPIRE', `stat:${dayKey(at)}`, KEEP],
  ['SET', 'stat:start', at, 'NX'],
];

const parse = row => (typeof row === 'string' ? JSON.parse(row) : row);

/** Rozmowy sprzed powstania statystyk dolicza raz, przy pierwszym otwarciu. */
async function countOlder(ids) {
  const [first] = await redis(['SET', 'stat:older', 1, 'NX']);
  if (!first) return;
  const [start] = await redis(['GET', 'stat:start']);
  const rows = await redis(...ids.map(id => ['LRANGE', `msgs:${id}`, 0, -1]));
  const days = new Map();
  const add = (at, field) => {
    if (start && at >= Number(start)) return;
    const day = days.get(dayKey(at)) ?? {};
    day[field] = (day[field] ?? 0) + 1;
    days.set(dayKey(at), day);
  };
  for (const row of rows) row.map(parse).forEach((m, i) => {
    if (!i) add(m.at, 'chats');
    add(m.at, m.from === 'user' ? 'asks' : m.ai ? 'ai' : 'own');
  });
  await redis(...[...days].flatMap(([day, counts]) => [...Object.entries(counts).map(([field, n]) => ['HINCRBY', `stat:${day}`, field, n]), ['EXPIRE', `stat:${day}`, KEEP]]));
}

const short = (m, max) => (m?.text || (m?.images ? 'Obraz' : m?.again ? 'Prośba o inną odpowiedź' : 'Dodatek bez tekstu')).slice(0, max);

/** Wszystko, co pokazuje okno „Statystyki”: liczby z ostatnich dni i odpowiedzi z kciukiem w dół. */
export async function stats(count) {
  const [ids] = await redis(['ZREVRANGE', 'convs', 0, 299]);
  await countOlder(ids);
  const [start] = await redis(['GET', 'stat:start']);
  const days = Array.from({ length: count }, (_, i) => dayKey(Date.now() - (count - 1 - i) * 86400_000));
  const rows = await redis(...days.map(day => ['HMGET', `stat:${day}`, ...FIELDS]), ...ids.map(id => ['HMGET', `conv:${id}`, 'title', 'rates']));
  const rates = rows.slice(count).flatMap(([title, all], i) => (all ? String(all).split(',').map(r => r.split(':').map(Number)).map(([n, value]) => ({ id: ids[i], title: String(title), n, value })) : []));
  const down = rates.filter(r => r.value < 0).slice(0, 40);
  const texts = await redis(...down.map(r => ['LRANGE', `msgs:${r.id}`, Math.max(0, r.n - 3), r.n]));
  const bad = down.flatMap(({ id, title, n }, i) => {
    const around = texts[i].map(parse), answer = around.pop();
    return answer ? [{ id, title, n, at: answer.at, ai: Boolean(answer.ai), answer: short(answer, 300), question: short(around.findLast(m => m.from === 'user'), 200) }] : [];
  });
  return {
    start: Number(start) || null, // od kiedy liczą się koszty
    days: days.map((day, i) => ({ day, ...Object.fromEntries(FIELDS.map((field, k) => [field, Number(rows[i][k]) || 0])) })),
    up: rates.filter(r => r.value > 0).length, down: rates.filter(r => r.value < 0).length,
    bad: bad.sort((a, b) => b.at - a.at),
  };
}
