import { randomUUID } from 'node:crypto';
import { redis } from './store.js';
import { HttpError, KEEP } from './common.js';

// Przeglądarka zmniejsza obrazy przed wysłaniem (public/images.js), a tu pilnujemy limitów.
const MAX_BASE64 = 400_000; // ok. 300 KB na obraz
const MAX_COUNT = 4; // w jednej wiadomości
const MAX_STORED = 250; // razem najwyżej ok. 100 MB; potem znikają najstarsze

/** Sprawdza obrazy z wiadomości. Przyjmujemy tylko JPEG. */
export function cleanImages(list) {
  if (list === undefined) return [];
  if (!Array.isArray(list) || list.length > MAX_COUNT) throw new HttpError(400, `Najwyżej ${MAX_COUNT} obrazy w jednej wiadomości.`);
  const side = n => Number.isInteger(n) && n > 0 && n <= 4000;
  return list.map(image => {
    const { data, w, h } = image ?? {};
    if (typeof data !== 'string' || !data.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || !side(w) || !side(h)) throw new HttpError(400, 'Nie udało się odczytać obrazu.');
    if (data.length > MAX_BASE64) throw new HttpError(413, 'Obraz jest za duży.');
    return { data, w, h };
  });
}

/** Zapisuje obrazy i zwraca to, co trafia do wiadomości: { id, w, h }. */
export async function saveImages(images) {
  return Promise.all(images.map(async ({ data, w, h }) => {
    const id = randomUUID();
    const [, , stored] = await redis(['SET', `img:${id}`, data, 'EX', KEEP], ['ZADD', 'imgs', Date.now(), id], ['ZCARD', 'imgs']);
    if (stored > MAX_STORED) {
      const [oldest] = await redis(['ZPOPMIN', 'imgs', stored - MAX_STORED]);
      await redis(...oldest.filter((_, i) => i % 2 === 0).map(old => ['DEL', `img:${old}`]));
    }
    return { id, w, h };
  }));
}
