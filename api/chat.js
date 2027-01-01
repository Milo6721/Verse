import { randomUUID } from 'node:crypto';
import { redis } from '../lib/store.js';
import { HttpError, addMessage, cleanText, handle, ip, json, limit, messagesAfter, openConversation, readBody, deleteConversation, findConversation } from '../lib/common.js';
import { cleanImages, saveImages } from '../lib/images.js';

export const GET = handle(async request => {
  const q = new URL(request.url).searchParams;
  const { id, banned, gone } = await findConversation(q.get('id'));
  const [data, [typing]] = await Promise.all([messagesAfter(id, q.get('after')), redis(['EXISTS', `typing:${id}`])]);
  return json({ ...data, typing: Boolean(typing), banned, gone });
});

export const POST = handle(async request => {
  const body = await readBody(request);
  if (body.action === 'delete') {
    if (!(await limit(`rl:delete:${ip(request)}`, 30, 60))) throw new HttpError(429, 'Za dużo naraz. Odczekaj minutę.');
    const { id, banned } = await findConversation(body.id);
    if (!banned) await deleteConversation(id); // zbanowaną rozmowę admin nadal widzi
    return json({ ok: true });
  }
  const images = cleanImages(body.images);
  const text = cleanText(body.text, undefined, images.length > 0);
  if (!(await limit(`rl:chat:${ip(request)}`, 15, 60))) throw new HttpError(429, 'Za dużo wiadomości naraz. Odczekaj minutę.');
  if (images.length && !(await limit(`rl:images:${ip(request)}`, 30, 3600, images.length))) throw new HttpError(429, 'Za dużo obrazów naraz. Spróbuj za godzinę.');
  // Identyfikator jest losowy i zna go tylko przeglądarka tej osoby.
  let id = body.id;
  if (id) await openConversation(id);
  else {
    id = randomUUID();
    await redis(['HSET', `conv:${id}`, 'title', text.slice(0, 80) || 'Obraz']);
  }
  await addMessage(id, 'user', text, await saveImages(images));
  return json({ id });
});
