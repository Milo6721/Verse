import { randomUUID } from 'node:crypto';
import { redis } from '../lib/store.js';
import { HttpError, addMessage, cleanText, handle, ip, json, limit, messagesAfter, openConversation, readBody, deleteConversation, findConversation, askAgain, rateAnswer, setMode, takeBack } from '../lib/common.js';
import { cleanImages, saveImages } from '../lib/images.js';
import { cleanAnswers } from '../lib/blocks.js';
import { aiReady, aiReply } from '../lib/ai.js';

export const GET = handle(async request => {
  const q = new URL(request.url).searchParams;
  const { id, banned, gone, rates, ai } = await findConversation(q.get('id'));
  const [data, [typing]] = await Promise.all([messagesAfter(id, q.get('after')), redis(['GET', `typing:${id}`])]);
  // now i canAsk: po kilku minutach bez odpowiedzi strona proponuje Artificial intelligence
  return json({ ...data, typing: typing ? String(typing) : false, banned, gone, rates, now: Date.now(), canAsk: !ai && aiReady() });
});

export const POST = handle(async request => {
  const body = await readBody(request);
  if (body.action === 'delete') {
    if (!(await limit(`rl:delete:${ip(request)}`, 30, 60))) throw new HttpError(429, 'Za dużo naraz. Odczekaj minutę.');
    const { id, banned } = await findConversation(body.id);
    if (!banned) await deleteConversation(id); // zbanowaną rozmowę admin nadal widzi
    return json({ ok: true });
  }
  if (body.action === 'rate' || body.action === 'take') {
    if (!(await limit(`rl:edit:${ip(request)}`, 40, 60))) throw new HttpError(429, 'Za dużo naraz. Odczekaj minutę.');
    const conversation = await findConversation(body.id);
    if (conversation.banned) throw new HttpError(403, 'Ten czat został zbanowany.');
    if (body.action === 'take') return json(await takeBack(conversation, body.n));
    await rateAnswer(conversation, body.n, body.value);
    return json({ ok: true });
  }
  if (body.action === 'mode') { // kto odpowiada: Actual albo Artificial intelligence
    if (!(await limit(`rl:edit:${ip(request)}`, 40, 60))) throw new HttpError(429, 'Za dużo naraz. Odczekaj minutę.');
    await setMode(await openConversation(body.id), body.ai === true);
    return json({ ok: true });
  }
  if (body.action === 'ai') { // prośba strony, żeby sztuczna inteligencja odpowiedziała na ostatnią wiadomość
    if (!(await limit(`rl:think:${ip(request)}`, 90, 60))) throw new HttpError(429, 'Za dużo naraz. Odczekaj minutę.');
    return json({ state: await aiReply(await openConversation(body.id), ip(request)) });
  }
  if (body.action === 'again') {
    if (!(await limit(`rl:chat:${ip(request)}`, 15, 60))) throw new HttpError(429, 'Za dużo wiadomości naraz. Odczekaj minutę.');
    await askAgain(await openConversation(body.id));
    return json({ ok: true });
  }
  if (body.action === 'answer') { // odpowiedzi na pytania, które pojawiły się zamiast pola pisania
    const qa = cleanAnswers(body.qa);
    if (!(await limit(`rl:chat:${ip(request)}`, 15, 60))) throw new HttpError(429, 'Za dużo wiadomości naraz. Odczekaj minutę.');
    const id = await openConversation(body.id);
    await addMessage(id, 'user', qa.map(pair => pair.join('\n')).join('\n\n'), { qa });
    return json({ id });
  }
  const images = cleanImages(body.images);
  const text = cleanText(body.text, undefined, images.length > 0);
  if (!(await limit(`rl:chat:${ip(request)}`, 15, 60))) throw new HttpError(429, 'Za dużo wiadomości naraz. Odczekaj minutę.');
  if (images.length && !(await limit(`rl:images:${ip(request)}`, 30, 3600, images.length))) throw new HttpError(429, 'Za dużo obrazów naraz. Spróbuj za godzinę.');
  // Identyfikator jest losowy i zna go tylko przeglądarka tej osoby.
  let id = body.id;
  const first = !id;
  if (id) await openConversation(id);
  else {
    id = randomUUID();
    await redis(['HSET', `conv:${id}`, 'title', text.slice(0, 80) || 'Obraz']);
  }
  if (typeof body.ai === 'boolean') await setMode(id, body.ai);
  await addMessage(id, 'user', text, { images: await saveImages(images), first });
  return json({ id });
});
