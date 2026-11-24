import {CURRENCIES,normalizeHistory,latestRates,dateRange,fetchHistory} from '../lib/exchange-data.js';
export {CURRENCIES};
export function normalizeRates(rows, now = Date.now()) {
  const rates=latestRates(normalizeHistory(rows,now)).map(({previous,...rate})=>rate);
  if (!rates.length) throw new Error('EMPTY_RATES');
  return rates;
}
export async function handle(request, fetcher = fetch, now = Date.now()) {
  const reply = (status, body) => Response.json(body, {status, headers:{
    'Cache-Control':status === 200 ? 'public, max-age=60, s-maxage=3600, stale-while-revalidate=600' : 'no-store',
    'X-Content-Type-Options':'nosniff', ...(status === 405 ? {Allow:'GET'} : {})
  }});
  if (request.method !== 'GET') return reply(405, {ok:false,error:'GET_REQUIRED'});
  try {
    const history=await fetchHistory(CURRENCIES,dateRange(14,now),fetcher,now);
    const rates=latestRates(history);
    return reply(200, {ok:true, source:'Frankfurter', fetchedAt:new Date(now).toISOString(), rates});
  } catch {
    return reply(502, {ok:false,error:'RATES_UNAVAILABLE'});
  }
}
export default {fetch:request => handle(request)};
