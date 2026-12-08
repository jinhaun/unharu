import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handle} from '../api/exchange-live.js';

const now=Date.parse('2026-12-04T03:00:00Z');
const request=(suffix='')=>new Request('https://example.com/api/exchange-live'+suffix);
const env={CURRENCYAPI_KEY:'test-key'};
const fresh={meta:{base_currency:'KRW',last_updated_at:'2026-12-04T02:59:00Z'},data:{
  USD:{code:'USD',value:1/1350}, JPY:{code:'JPY',value:1/9}, VND:{code:'VND',value:20}, CAD:{code:'EUR',value:.001}
}};
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('../assets/exchange-rates-core.js',import.meta.url),'utf8'),ctx);
const core=ctx.UNHARU_EXCHANGE_CORE;

test('provider call uses a fixed KRW basket and server credential, preserving 100 yen and 1,000 dong',async()=>{
  const reply=await handle(request(),env,async(raw,options)=>{
    const url=new URL(raw);
    assert.equal(url.origin,'https://api.currencyapi.com');
    assert.equal(url.pathname,'/v3/latest');
    assert.equal(url.searchParams.get('base_currency'),'KRW');
    assert.equal(url.searchParams.get('currencies').split(',').length,13);
    assert.equal(url.searchParams.has('apikey'),false);
    assert.equal(options.headers.apikey,'test-key');
    assert.equal(options.redirect,'error');
    return Response.json(fresh);
  },now);
  assert.equal(reply.status,200);
  assert.match(reply.headers.get('cache-control'),/s-maxage=60/);
  const payload=await reply.json();
  assert.deepEqual(payload,{ok:true,updatedAt:'2026-12-04T02:59:00Z',rates:[
    {code:'USD',unit:1,krw:1350},{code:'JPY',unit:100,krw:900},{code:'VND',unit:1000,krw:50}
  ]});
});

test('misconfigured or manipulated requests never call the provider',async()=>{
  let calls=0;
  const fetcher=async()=>{calls++;return Response.json(fresh);};
  assert.deepEqual(await (await handle(request(),{},fetcher,now)).json(),{ok:false,status:'not_configured'});
  assert.equal((await handle(request('?break_cache=1'),env,fetcher,now)).status,400);
  assert.equal((await handle(new Request(request(),{method:'POST'}),env,fetcher,now)).status,405);
  assert.equal(calls,0);
});

test('stale, future, malformed, wrong-base and unavailable snapshots never claim a live rate',async()=>{
  for(const meta of [
    {last_updated_at:'2026-12-04T02:54:59Z'}, {last_updated_at:'2026-12-04T03:02:00Z'},
    {last_updated_at:'2026-12-04T02:59:00'}, {last_updated_at:'invalid'}, {base_currency:'USD'}
  ]){
    const reply=await handle(request(),env,async()=>Response.json({...fresh,meta:{...fresh.meta,...meta}}),now);
    assert.deepEqual(await reply.json(),{ok:false,status:'unavailable'});
  }
  for(const fetcher of [async()=>new Response('not authorized: test-key',{status:403}),async()=>{throw Error('test-key');},async()=>Response.json({...fresh,data:{}})]){
    const reply=await handle(request(),env,fetcher,now);
    assert.deepEqual(await reply.json(),{ok:false,status:'unavailable'});
  }
});

test('browser rejects expired quotes and missing or mismatched currency units',()=>{
  const usd=core.currencies.find(currency=>currency.code==='USD');
  const body={ok:true,updatedAt:fresh.meta.last_updated_at,rates:[{code:'USD',unit:1,krw:1350}]};
  assert.equal(core.liveQuote(body,usd,now).krw,1350);
  assert.equal(core.liveQuote(body,usd,now+5*60_000),null);
  assert.equal(core.liveQuote({...body,rates:[{code:'USD',unit:100,krw:1350}]},usd,now),null);
  assert.equal(core.liveQuote({...body,updatedAt:undefined},usd,now),null);
});
