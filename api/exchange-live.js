import {CURRENCIES, unitFor} from '../lib/exchange-data.js';

const MAX_QUOTE_AGE = 5 * 60_000;
const CLOCK_SKEW = 60_000;

function normalizeQuotes(body, now) {
  const updatedAt = body?.meta?.last_updated_at;
  if (typeof updatedAt !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(updatedAt) || body.meta.base_currency !== 'KRW') return null;
  const age = now - Date.parse(updatedAt);
  if (!Number.isFinite(age) || age > MAX_QUOTE_AGE || age < -CLOCK_SKEW) return null;

  const rates = [];
  for (const code of CURRENCIES) {
    const quote = body.data?.[code];
    if (quote?.code !== code || typeof quote.value !== 'number' || !Number.isFinite(quote.value) || quote.value <= 0) continue;
    const unit = unitFor(code);
    const krw = unit / quote.value;
    if (Number.isFinite(krw) && krw > 0) rates.push({code, unit, krw});
  }
  return rates.length ? {updatedAt, rates} : null;
}

export async function handle(request, env = process.env, fetcher = fetch, now = Date.now()) {
  const reply = (status, body, cache = 'no-store') => Response.json(body, {status, headers:{
    'Cache-Control': cache,
    'X-Content-Type-Options': 'nosniff',
    ...(status === 405 ? {Allow:'GET'} : {})
  }});
  if (request.method !== 'GET') return reply(405, {ok:false});
  // Use a single shared URL. User input cannot vary the upstream request or its cache key.
  if (new URL(request.url).search) return reply(400, {ok:false});
  const key = env.CURRENCYAPI_KEY?.trim();
  if (!key) return reply(200, {ok:false, status:'not_configured'}, 'public, max-age=60, s-maxage=60');

  const url = new URL('https://api.currencyapi.com/v3/latest');
  url.search = new URLSearchParams({base_currency:'KRW', currencies:CURRENCIES.join(',')}).toString();
  try {
    const upstream = await fetcher(url.toString(), {
      signal:AbortSignal.timeout(8000), redirect:'error', headers:{Accept:'application/json', apikey:key}
    });
    if (!upstream.ok) throw new Error('UPSTREAM_FAILED');
    const quotes = normalizeQuotes(await upstream.json(), now);
    if (quotes) return reply(200, {ok:true, ...quotes}, 'public, max-age=15, s-maxage=60');
  } catch {
    // Provider errors may include request details. The browser only needs the availability status.
  }
  return reply(200, {ok:false, status:'unavailable'}, 'public, max-age=15, s-maxage=60');
}

export default {fetch:request => handle(request)};
