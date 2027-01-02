import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { redis } from '../lib/store.js';
import { HttpError, addMessage, cleanText, handle, ip, json, limit, messagesAfter, openConversation, readBody, deleteConversation, findConversation, withdrawImage } from '../lib/common.js';
import { cleanImages, saveImages } from '../lib/images.js';
import { cleanBlocks } from '../lib/blocks.js';
import { aiDraft, aiProblem, aiToday } from '../lib/ai.js';
import { stats } from '../lib/stats.js';

const SESSION = 12 * 3600;
const sha = s => createHash('sha256').update(s).digest();
const sessionKey = t => `admin:${sha(t).toString('hex')}`;
const tokenOf = request => request.headers.get('cookie')?.match(/(?:^|;\s*)admin=([0-9a-f]{64})/)?.[1];
const cookie = (value, age) =>
  `admin=${value}; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age=${age}${process.env.VERCEL ? '; Secure' : ''}`;

async function requireAdmin(request) {
  const token = tokenOf(request);
  const [ok] = token ? await redis(['GET', sessionKey(token)]) : [];
  if (!ok) throw new HttpError(401, 'Zaloguj się.');
  return token;
}

async function login(request, code) {
  const expected = process.env.ADMIN_CODE;
  if (!expected) throw new HttpError(503, 'Brak kodu: ustaw zmienną ADMIN_CODE w ustawieniach Vercela i zrób Redeploy.');
  const mine = `rl:login:${ip(request)}`;
  const all = 'rl:login:all';
  if (!(await limit(mine, 5, 900)) || !(await limit(all, 50, 3600))) throw new HttpError(429, 'Za dużo prób. Spróbuj ponownie później.');
  if (!timingSafeEqual(sha(String(code ?? '')), sha(expected))) throw new HttpError(401, 'Zły kod.');
  const token = randomBytes(32).toString('hex');
  await redis(['SET', sessionKey(token), '1', 'EX', SESSION], ['DEL', mine], ['INCRBY', all, -1]);
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(token, SESSION) });
}

export const GET = handle(async request => {
  await requireAdmin(request);
  const q = new URL(request.url).searchParams;
  if (q.has('stats')) {
    const [all, today] = await Promise.all([stats([7, 30, 90].find(n => n === Number(q.get('stats'))) ?? 7), aiToday()]);
    return json({ ...all, today });
  }
  if (q.has('id')) {
    const { id, gone, rates } = await findConversation(q.get('id'));
    const result = await messagesAfter(id, q.get('after'));
    if (result.messages.length) await redis(['HSET', `conv:${id}`, 'unread', 0]);
    return json({ ...result, gone, rates });
  }
  const [[ids], problem] = await Promise.all([redis(['ZREVRANGE', 'convs', 0, 99]), aiProblem()]);
  const rows = await redis(...ids.map(id => ['HGETALL', `conv:${id}`]));
  const conversations = rows.flatMap((flat, i) => {
    const h = {};
    for (let j = 0; j < (flat?.length ?? 0); j += 2) h[flat[j]] = flat[j + 1];
    return h.at ? [{ id: ids[i], title: String(h.title), last: String(h.last), from: h.from, at: Number(h.at), unread: Number(h.unread), banned: String(h.banned) === '1', ai: String(h.ai) === '1', byAi: h.by === 'ai' }] : [];
  });
  return json({ conversations, problem });
});

export const POST = handle(async request => {
  const body = await readBody(request);
  if (body.action === 'login') return login(request, body.code);
  const token = await requireAdmin(request);
  if (body.action === 'logout') {
    await redis(['DEL', sessionKey(token)]);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  }
  if (body.action === 'reply') {
    const images = cleanImages(body.images);
    const blocks = cleanBlocks(body.blocks);
    const text = cleanText(body.text, 6000, images.length + blocks.length > 0);
    const id = await openConversation(body.id);
    await addMessage(id, 'admin', text, { images: await saveImages(images), blocks });
    await redis(['DEL', `typing:${id}`]);
    return json({ ok: true });
  }
  if (body.action === 'draft') { // szkic odpowiedzi od AI; hint: to, co admin już wpisał
    return json(await aiDraft(await openConversation(body.id), cleanText(body.hint, 6000, true)));
  }
  if (body.action === 'typing') {
    // doing: co widzi czekający, np. "search" (lista w public/config.js). Zwykłe pisanie wygasa szybko, a pusty napis je zdejmuje.
    const { doing } = body, key = `typing:${await openConversation(body.id)}`;
    if (doing !== undefined && (typeof doing !== 'string' || !/^[a-z]{0,10}$/.test(doing))) throw new HttpError(400, 'Nieprawidłowe dane.');
    await redis(doing === '' ? ['DEL', key] : ['SET', key, doing ?? 'typing', 'EX', doing ? 120 : 8]);
    return json({ ok: true });
  }
  if (body.action === 'ban') {
    const { id } = await findConversation(body.id);
    await redis(['HSET', `conv:${id}`, 'banned', body.banned ? 1 : 0, 'unread', 0], ['DEL', `typing:${id}`]);
    return json({ ok: true });
  }
  if (body.action === 'undo') {
    await withdrawImage(await findConversation(body.id), body.image);
    return json({ ok: true });
  }
  if (body.action === 'delete') {
    await deleteConversation((await findConversation(body.id)).id);
    return json({ ok: true });
  }
  throw new HttpError(400, 'Nieznana akcja.');
});
