// Baza: Redis (Upstash) przez REST. Lokalnie, bez konfiguracji, dane są w pamięci.
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// Baza może być wspólna z innym projektem, więc każda nazwa zaczyna się od "verse:".
// To poprzednia nazwa strony. Zostaje, bo po zmianie zniknęłyby zapisane rozmowy.
const PREFIX = 'verse:';

const mem = new Map();
const exp = new Map();
const get = (k, make) => {
  if (exp.has(k) && exp.get(k) < Date.now()) { mem.delete(k); exp.delete(k); }
  if (!mem.has(k) && make) mem.set(k, make());
  return mem.get(k);
};
const slice = (a, from, to) => a.slice(Number(from), Number(to) === -1 ? undefined : Number(to) + 1);
const local = {
  GET: k => get(k) ?? null,
  SET: (k, v, ...how) => { if (how.includes('NX') && get(k) !== undefined) return null; mem.set(k, String(v)); if (how[0] === 'EX') exp.set(k, Date.now() + how[1] * 1000); return 'OK'; },
  DEL: k => { exp.delete(k); return mem.delete(k) ? 1 : 0; },
  EXISTS: k => (get(k) === undefined ? 0 : 1),
  INCRBY: (k, n) => { const v = Number(get(k) ?? 0) + Number(n); mem.set(k, String(v)); return v; },
  EXPIRE: (k, sec, nx) => { if (!(nx && exp.has(k))) exp.set(k, Date.now() + sec * 1000); return 1; },
  RPUSH: (k, v) => get(k, () => []).push(v),
  LSET: (k, i, v) => { get(k)[i] = v; return 'OK'; },
  LRANGE: (k, a, b) => slice(get(k) ?? [], a, b),
  HSET: (k, ...kv) => { const h = get(k, () => ({})); for (let i = 0; i < kv.length; i += 2) h[kv[i]] = String(kv[i + 1]); return 1; },
  HMGET: (k, ...fields) => fields.map(f => (get(k) ?? {})[f] ?? null),
  HGETALL: k => Object.entries(get(k) ?? {}).flat(),
  HINCRBY: (k, f, n) => { const h = get(k, () => ({})); h[f] = String(Number(h[f] ?? 0) + Number(n)); return Number(h[f]); },
  ZADD: (k, score, m) => { get(k, () => new Map()).set(m, Number(score)); return 1; },
  ZREM: (k, m) => (get(k)?.delete(m) ? 1 : 0),
  ZCARD: k => get(k)?.size ?? 0,
  ZPOPMIN: (k, n) => {
    const out = [...(get(k) ?? [])].sort((x, y) => x[1] - y[1]).slice(0, n);
    for (const [m] of out) get(k).delete(m);
    return out.flat();
  },
  ZREVRANGE: (k, a, b) => slice([...(get(k) ?? new Map())].sort((x, y) => y[1] - x[1]).map(x => x[0]), a, b),
};

/** Wykonuje kilka poleceń Redis naraz i zwraca tablicę wyników. Każde polecenie: [nazwa, klucz, ...reszta]. */
export async function redis(...commands) {
  if (!commands.length) return [];
  commands = commands.map(([name, key, ...args]) => [name, PREFIX + key, ...args]);
  if (!url || !token) {
    if (process.env.VERCEL) throw new Error('Brak bazy danych: podłącz Upstash Redis w ustawieniach projektu na Vercelu.');
    return commands.map(([name, ...args]) => local[name](...args));
  }
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Redis HTTP ${res.status}`);
  return (await res.json()).map(r => {
    if (r.error) throw new Error(`Redis: ${r.error}`);
    return r.result;
  });
}
