import { randomUUID } from 'node:crypto';
import { redis } from '../lib/store.js';
import { HttpError, addMessage, cleanText, handle, ip, json, limit, messagesAfter, readBody, requireConversation } from '../lib/common.js';

export const GET = handle(async request => {
  const q = new URL(request.url).searchParams;
  const id = await requireConversation(q.get('id'));
  const [data, [typing]] = await Promise.all([messagesAfter(id, q.get('after')), redis(['EXISTS', `typing:${id}`])]);
  return json({ ...data, typing: Boolean(typing) });
});

export const POST = handle(async request => {
  const body = await readBody(request);
  const text = cleanText(body.text);
  if (!(await limit(`rl:chat:${ip(request)}`, 15, 60))) throw new HttpError(429, 'Za dużo wiadomości naraz. Odczekaj minutę.');
  // Identyfikator jest losowy i zna go tylko przeglądarka tej osoby.
  let id = body.id;
  if (id) await requireConversation(id);
  else {
    id = randomUUID();
    await redis(['HSET', `conv:${id}`, 'title', text.slice(0, 80)]);
  }
  await addMessage(id, 'user', text);
  return json({ id });
});
