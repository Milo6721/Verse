// Odpowiedzi trybu „Artificial intelligence”: Claude Haiku przez API Anthropic.
// Klucz jest tylko w ustawieniach Vercela, w zmiennej ANTHROPIC_API_KEY.
import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { redis } from './store.js';
import { HttpError, addMessage, findConversation, isVisible, limit, messagesAfter } from './common.js';
import { cleanBlocks } from './blocks.js';
import { toStrokes } from './draw.js';
import { dayKey, tally } from './stats.js';
import { instructions } from './instructions.js';

const MODEL = 'claude-haiku-5-5';
const EFFORT = 'medium'; // ile model myśli: low, medium albo high
const PER_DAY = 300; // odpowiedzi AI dziennie na całej stronie
const SEARCHES_PER_DAY = 40; // wyszukiwania są płatne osobno (ok. 1 centa za każde); 0 je wyłącza
const SEARCHES = 2; // najwyżej w jednej odpowiedzi
const PER_PERSON = 60; // odpowiedzi na godzinę dla jednego adresu IP
const HISTORY = 30; // tyle ostatnich wiadomości widzi AI
const IMAGES = 4; // i tyle ostatnich obrazów
const MAX_TOKENS = 12_000;
// Cennik Anthropic w dolarach za milion tokenów, a za wyszukiwanie od sztuki. Służy tylko do statystyk w panelu.
const PRICE = { input: 0.10, output: 0.50, cacheRead: 0.01, cacheWrite: 0.125, search: 0.01 };
const TIME = 52_000; // funkcja na Vercelu ma 60 s (vercel.json)

const words = { type: 'string' };
const object = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const list = items => ({ type: 'array', items });
const oneOf = (...names) => ({ type: 'string', enum: names });
const block = (type, properties) => object({ type: oneOf(type), ...properties });
const ANSWER = object({
  text: words,
  blocks: list({ anyOf: [
    block('table', { title: words, rows: list(list(words)) }),
    block('chart', { kind: oneOf('bar', 'line'), title: words, unit: words, points: list(object({ label: words, value: { type: 'number' } })) }),
    block('ask', { items: list(object({ text: words, many: { type: 'boolean' }, options: list(words) })) }),
    block('choices', { items: list(words) }),
    block('copy', { title: words, text: words }),
    block('sources', { items: list(object({ url: words, title: words })) }),
    block('think', { text: words }),
    block('draw', { title: words, shapes: list(words), labels: list(object({ text: words, x: { type: 'number' }, y: { type: 'number' } })) }),
  ] }),
});

const BUSY = 'Artificial intelligence nie zdążyła odpowiedzieć.';
const OFF = 'Artificial intelligence jest teraz niedostępna.';
const PROBLEM = 'ai:problem'; // ostatni kłopot, widoczny tylko w panelu

export const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());
/** Ile odpowiedzi AI z dzisiejszego limitu już wykorzystano. */
export async function aiToday() {
  const [used] = await redis(['GET', `ai:day:${dayKey()}`]);
  return { used: Math.min(Number(used) || 0, PER_DAY), max: PER_DAY };
}

/** Co admin ma naprawić, żeby AI działało, albo null. */
export async function aiProblem() {
  if (!aiReady()) return 'Artificial intelligence czeka na klucz: dodaj ANTHROPIC_API_KEY w ustawieniach Vercela (Settings → Environment Variables) i zrób Redeploy.';
  const [problem] = await redis(['GET', PROBLEM]);
  return problem && `Artificial intelligence: ${problem}`;
}

function problemOf(e) {
  if (e instanceof Anthropic.AuthenticationError) return [OFF, 'klucz ANTHROPIC_API_KEY jest nieprawidłowy albo wyłączony.'];
  if (e instanceof Anthropic.RateLimitError) return [BUSY, 'konto Anthropic doszło do limitu zapytań albo wydatków.'];
  if (e instanceof Anthropic.APIConnectionError || e instanceof Anthropic.APIUserAbortError || e.status >= 500) return [BUSY, null]; // chwilowe
  if (e instanceof Anthropic.APIError) return [OFF, `Anthropic odrzuca zapytania (${e.status}): ${e.error?.error?.message ?? e.message}`.slice(0, 400)];
  return [BUSY, null];
}

// --- Rozmowa w postaci, którą rozumie model ---

const day = () => new Intl.DateTimeFormat('pl', { dateStyle: 'full', timeZone: 'Europe/Warsaw' }).format();
/** Dodatek w takiej postaci, w jakiej pisze go model. */
function asWritten(b) {
  if (b.type === 'chart') return { ...b, points: b.points.map(([label, value]) => ({ label, value })) };
  if (b.type === 'draw') return { type: b.type, title: b.title, shapes: b.strokes, labels: b.labels };
  return b;
}

/** draft: szkic dla admina, więc bez dopisków o trybach. */
async function toTurns(messages, draft) {
  const recent = messages.filter(isVisible).slice(-HISTORY);
  const wanted = recent.flatMap(m => (m.from === 'user' ? m.images ?? [] : [])).slice(-IMAGES).map(i => i.id);
  const pictures = new Map((await redis(...wanted.map(id => ['GET', `img:${id}`]))).map((data, i) => [wanted[i], data]));
  const turns = [];
  let notMine = false;
  for (const m of recent) {
    if (m.from === 'admin') {
      notMine ||= !m.ai;
      const blocks = (m.blocks ?? []).map(asWritten);
      turns.push({ role: 'assistant', content: JSON.stringify({ text: [m.text, m.images && '[obraz]'].filter(Boolean).join('\n'), blocks }) });
      continue;
    }
    const content = (m.images ?? []).map(i => (pictures.get(i.id)
      ? { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: pictures.get(i.id) } }
      : { type: 'text', text: '[obraz, którego już nie widać]' }));
    if (notMine && !draft) content.push({ type: 'text', text: '[Poprzednia odpowiedź pochodzi z trybu Actual intelligence.]' });
    notMine = false;
    const text = m.again ? 'Poproszę o inną odpowiedź na poprzednie pytanie.' : m.text;
    if (text) content.push({ type: 'text', text });
    turns.push({ role: 'user', content });
  }
  if (draft && turns.at(-1)?.role !== 'user') turns.push({ role: 'user', content: '[Rozmówca nic nie dopisał od ostatniej odpowiedzi.]' });
  return turns.slice(Math.max(0, turns.findIndex(t => t.role === 'user'))); // pierwsza musi być wiadomość użytkownika
}

// --- Jedna odpowiedź modelu ---

/** Koszt jednego zapytania w milionowych częściach dolara. */
const costOf = u => u.input_tokens * PRICE.input + u.output_tokens * PRICE.output + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead
  + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite + (u.server_tool_use?.web_search_requests ?? 0) * PRICE.search * 1e6;

/** onDoing('search' albo 'draw'): co model właśnie robi. */
async function request(messages, { search, draft, onDoing }) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim(), maxRetries: 1 }); // trim: przy wklejaniu łatwo o spację
  const signal = AbortSignal.timeout(TIME), found = [];
  let searches = 0;
  for (let round = 0; round < 3; round++) {
    const stream = client.messages.stream({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      system: instructions({ today: day(), search, draft }),
      messages,
      output_config: { effort: EFFORT, format: { type: 'json_schema', schema: ANSWER } },
      cache_control: { type: 'ephemeral' },
      ...(search && { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: SEARCHES, allowed_callers: ['direct'], user_location: { type: 'approximate', timezone: 'Europe/Warsaw' } }] }),
    }, { signal });
    stream.on('streamEvent', e => { if (e.type === 'content_block_start' && e.content_block.type === 'server_tool_use') onDoing('search'); });
    let draws = false;
    stream.on('text', (_, all) => { if (!draws && /"type"\s*:\s*"draw"/i.test(all)) { draws = true; onDoing('draw'); } });
    const answer = await stream.finalMessage();
    await redis(...tally({ cost: costOf(answer.usage), searches: answer.usage.server_tool_use?.web_search_requests ?? 0 })).catch(() => {});
    searches += answer.usage.server_tool_use?.web_search_requests ?? 0;
    for (const b of answer.content) if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) found.push(...b.content.map(({ url, title }) => ({ url, title })));
    if (answer.stop_reason !== 'pause_turn') return { answer, found, searches };
    messages = [...messages, { role: 'assistant', content: answer.content }]; // długie wyszukiwanie: ciąg dalszy w następnym zapytaniu
  }
  throw new Error('AI: wyszukiwanie trwa za długo');
}

/** Z odpowiedzi modelu robi tekst i dodatki. Zły dodatek odpada, a reszta zostaje. */
function read({ answer, found }, messages) {
  if (answer.stop_reason === 'refusal') return { text: 'W tym nie mogę pomóc. Zapytaj o coś innego.', blocks: [] };
  if (answer.stop_reason !== 'end_turn') throw new Error(`AI: przerwana odpowiedź (${answer.stop_reason})`);
  const { text, blocks } = JSON.parse(answer.content.findLast(b => b.type === 'text')?.text ?? '');
  const cited = messages.flatMap(m => m.blocks ?? []).filter(b => b.type === 'sources').flatMap(b => b.items);
  const known = new Map([...cited, ...found].map(s => [s.url, s])); // strony, które naprawdę przyszły z wyszukiwania
  const good = [];
  for (let b of blocks) {
    b = { ...b, type: b.type.toLowerCase() }; // wielkość liter bywa inna niż w schemacie
    if (b.type === 'chart') b = { ...b, kind: b.kind.toLowerCase(), points: b.points.map(p => [p.label, p.value]) };
    if (b.type === 'draw') b = { ...b, strokes: b.shapes.flatMap(toStrokes).slice(0, 150), labels: b.labels.slice(0, 14) };
    if (b.type === 'sources') b = { ...b, items: b.items.filter(s => known.has(s.url)).slice(0, 8).map(s => ({ url: s.url, title: (s.title || known.get(s.url).title).slice(0, 100) })) };
    if (b.type === 'choices' && blocks.some(o => o.type.toLowerCase() === 'ask')) continue;
    if (good.some(o => o.type === b.type && ['ask', 'choices', 'sources', 'think'].includes(b.type))) continue; // te mają sens tylko raz
    try { good.splice(0, Infinity, ...cleanBlocks([...good, b])); } catch { console.warn('AI: pominięty dodatek', b.type); }
  }
  if (found.length && !good.some(b => b.type === 'sources')) good.push(...cleanBlocks([{ type: 'sources', items: found.slice(0, 3).map(s => ({ url: s.url, title: s.title.slice(0, 100) })) }]));
  if (!text.trim() && !good.length) throw new Error('AI: pusta odpowiedź');
  return { text: text.trim().slice(0, 12_000), blocks: good };
}

async function generate(id, messages, draft) {
  const today = dayKey();
  if (!(await limit(`ai:day:${today}`, PER_DAY, 2 * 86400))) {
    await redis(['SET', PROBLEM, `dzisiejszy limit ${PER_DAY} odpowiedzi jest wyczerpany. Zmienisz go w lib/ai.js.`, 'EX', 6 * 3600]);
    throw new HttpError(429, 'Dzisiejszy limit odpowiedzi Artificial intelligence jest wyczerpany. Wróci jutro.');
  }
  const turns = await toTurns(messages, draft);
  const [used] = await redis(['GET', `ai:search:${today}`]);
  let typing = Promise.resolve();
  const show = what => { if (!draft) typing = typing.then(() => redis(['SET', `typing:${id}`, what, 'EX', 60])).catch(() => {}); };
  if (messages.findLast(isVisible).images) show('look');
  const attempt = search => request(turns, { search, draft, onDoing: show });
  let result, problem = null;
  try {
    const search = Number(used ?? 0) < SEARCHES_PER_DAY;
    try { result = await attempt(search); } catch (e) {
      if (!search || !(e instanceof Anthropic.BadRequestError)) throw e;
      result = await attempt(false); // wyszukiwanie można wyłączyć w konsoli Anthropic; wtedy odpowiada bez niego
      problem = `odpowiada, ale bez wyszukiwania w internecie, bo Anthropic je odrzuca: ${e.error?.error?.message ?? e.message}`.slice(0, 400);
    }
  } catch (e) {
    const [message, fix] = problemOf(e);
    console.error('AI:', e.status ?? '', e.message);
    if (fix) await redis(['SET', PROBLEM, fix, 'EX', 86400]);
    throw new HttpError(503, draft && fix ? `Artificial intelligence: ${fix}` : message);
  } finally { await typing; }
  await redis(problem ? ['SET', PROBLEM, problem, 'EX', 86400] : ['DEL', PROBLEM], ['INCRBY', `ai:search:${today}`, result.searches], ['EXPIRE', `ai:search:${today}`, 2 * 86400]);
  try { return read(result, messages); } catch (e) {
    console.error(e.message);
    throw new HttpError(503, BUSY);
  }
}

/**
 * Odpowiada na ostatnią wiadomość w rozmowie. Zwraca, co się stało: 'done', 'busy' (odpowiedź już powstaje),
 * 'changed' (w międzyczasie ktoś coś dopisał, cofnął albo przełączył) lub 'off' (rozmowa nie jest w trybie AI).
 */
export async function aiReply(id, who) {
  const lock = `ai:lock:${id}`, mine = randomUUID();
  const [free] = await redis(['SET', lock, mine, 'EX', 65, 'NX']);
  if (!free) return 'busy';
  try {
    const [{ ai }, { messages }] = await Promise.all([findConversation(id), messagesAfter(id, 0)]);
    if (!ai) return 'off';
    const n = messages.findLastIndex(isVisible);
    if (messages[n]?.from !== 'user') return 'done';
    if (!aiReady()) throw new HttpError(503, OFF);
    if (!(await limit(`rl:ai:${who}`, PER_PERSON, 3600))) throw new HttpError(429, 'Za dużo pytań naraz. Odczekaj chwilę.');
    const { text, blocks } = await generate(id, messages);
    const now = await findConversation(id).catch(() => null);
    const { messages: after } = await messagesAfter(id, n);
    if (!now?.ai || now.banned || after.length !== messages.length - n || !isVisible(after[0])) return 'changed';
    await addMessage(id, 'admin', text, { blocks, ai: true });
    return 'done';
  } finally {
    const [holder] = await redis(['GET', lock]);
    await redis(['DEL', `typing:${id}`], ...(holder === mine ? [['DEL', lock]] : []));
  }
}

/** Szkic odpowiedzi dla admina: nic nie wysyła. hint: to, co admin już wpisał, czyli wskazówka albo początek. */
export async function aiDraft(id, hint) {
  const { messages } = await messagesAfter(id, 0);
  if (!aiReady()) throw new HttpError(503, await aiProblem());
  const draft = await generate(id, messages, { hint });
  await redis(...tally({ drafts: 1 }));
  return draft;
}
