import { redis } from '../lib/store.js';
import { HttpError, handle } from '../lib/common.js';

// Adres obrazu jest losowy i znają go tylko uczestnicy rozmowy.
export const GET = handle(async request => {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  const [data] = /^[0-9a-f-]{36}$/.test(id) ? await redis(['GET', `img:${id}`]) : [];
  if (!data) throw new HttpError(404, 'Tego obrazu już nie ma.');
  return new Response(Buffer.from(String(data), 'base64'), { headers: {
    'Content-Type': 'image/jpeg',
    'Cache-Control': 'private, max-age=604800, immutable',
    'Content-Security-Policy': "default-src 'none'",
    'X-Content-Type-Options': 'nosniff',
  } });
});
