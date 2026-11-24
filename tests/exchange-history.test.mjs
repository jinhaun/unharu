import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {handle as historyAPI} from '../api/exchange-history.js';
import {handle as latestAPI} from '../api/exchange-rates.js';
import {normalizeHistory,latestRates,dateRange} from '../lib/exchange-data.js';
const now=Date.parse('2026-11-24T08:00:00Z');
const raw=(date,krw,quote='USD')=>({base:'KRW',quote,date,rate:(quote==='JPY'?100:quote==='VND'?1000:1)/krw});
const request=(query='',method='GET')=>new Request('https://example.com/api/exchange-history'+query,{method});
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../assets/exchange-rates-core.js',import.meta.url),'utf8'),ctx);
const core=ctx.UNHARU_EXCHANGE_CORE,usd=core.currencies.find(c=>c.code==='USD');

test('latest chooses last distinct valid date per currency; missing previous stays unknown',()=>{
 const history=normalizeHistory([raw('2026-11-24',1350),raw('2026-11-20',1340),raw('2026-11-24',900,'JPY'),raw('2026-11-23',1345),raw('2026-11-24',1350),raw('2026-11-25',1400)],now);
 const rates=latestRates(history);assert.equal(history.length,4);
 assert.equal(rates[0].krw,1350);assert.deepEqual(rates[0].previous,{date:'2026-11-23',krw:1345});assert.equal(rates[1].previous,null);
});
test('amount and percent use prior won quote, including 100 yen and 1000 dong',()=>{
 for(const [code,unit] of [['USD',1],['JPY',100],['VND',1000]]){
  const result=core.comparison({code,unit,date:'2026-11-24',krw:110,previous:{date:'2026-11-23',krw:100}});
  assert.equal(result.amount,10);assert.equal(result.percent,10);assert.equal(result.daily,true);
 }
 const down=core.comparison({code:'USD',unit:1,date:'2026-11-24',krw:90,previous:{date:'2026-11-23',krw:100}});assert.equal(down.amount,-10);assert.equal(down.percent,-10);
 const flat=core.comparison({code:'USD',unit:1,date:'2026-11-24',krw:100,previous:{date:'2026-11-23',krw:100}});assert.equal(flat.amount,0);
});
test('holiday gap is not called yesterday and unavailable/corrupt comparison is never zero',()=>{
 const row={code:'USD',unit:1,date:'2026-11-23',krw:1350,previous:{date:'2026-11-20',krw:1340}};
 assert.equal(core.comparison(row).daily,false);
 for(const previous of [null,{date:'2026-11-20',krw:0},{date:'2026-11-31',krw:1340},{date:'2026-11-23',krw:1340},{date:'2026-11-24',krw:1340}])assert.equal(core.comparison({...row,previous}),null);
});
test('latest API obtains previous observation without separate request per currency',async()=>{
 let calls=0;const response=await latestAPI(new Request('https://x/api/exchange-rates'),async url=>{
  calls++;const params=new URL(url).searchParams;assert.equal(params.get('from'),'2026-11-10');assert.equal(params.get('to'),'2026-11-24');
  return Response.json([raw('2026-11-24',1350),raw('2026-11-23',1340)]);
 },now);
 const body=await response.json();assert.equal(calls,1);assert.equal(body.rates[0].previous.krw,1340);
});
test('history periods are bounded, KRW units preserved and out-of-range/wrong-currency rows removed',async()=>{
 for(const [period,days] of [['1m',31],['3m',93],['1y',366]]){
  const response=await historyAPI(request('?currency=JPY&period='+period),async url=>{
   const params=new URL(url).searchParams;assert.equal(params.get('quotes'),'JPY');assert.equal(params.get('from'),dateRange(days,now).from);
   return Response.json([raw('2020-01-01',800,'JPY'),raw('2026-11-24',900,'JPY'),raw('2026-11-23',890,'JPY'),raw('2026-11-24',1350)]);
  },now);
  const body=await response.json();assert.equal(response.status,200);assert.equal(body.unit,100);assert.equal(body.period,period);assert.equal(body.points.length,2);assert.equal(body.points[0].krw,890);assert.match(response.headers.get('cache-control'),/s-maxage=3600/);
 }
});
test('bad currencies, inherited period keys, unlimited ranges and write methods never call provider',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return Response.json([]);};
 for(const query of ['','?currency=XYZ','?currency=USD&period=all','?currency=USD&period=toString','?currency=USD&period=__proto__'])assert.equal((await historyAPI(request(query),fetcher,now)).status,400);
 assert.equal((await historyAPI(request('?currency=USD','POST'),fetcher,now)).status,405);assert.equal(calls,0);
});
test('missing or failed historical data returns retryable failure, never a fabricated chart',async()=>{
 for(const fetcher of [async()=>{throw Error('private-debug');},async()=>new Response('error',{status:500}),async()=>Response.json([]),async()=>Response.json({rates:[]})]){
  const response=await historyAPI(request('?currency=USD'),fetcher,now);assert.equal(response.status,502);assert.equal(response.headers.get('cache-control'),'no-store');assert.deepEqual(await response.json(),{ok:false,error:'HISTORY_UNAVAILABLE'});
 }
});
test('range uses Korean calendar date near midnight and handles leap year',()=>{
 assert.deepEqual(dateRange(31,Date.parse('2026-11-23T15:01:00Z')),{from:'2026-10-24',to:'2026-11-24'});
 assert.deepEqual(dateRange(1,Date.parse('2024-03-01T00:00:00Z')),{from:'2024-02-29',to:'2024-03-01'});
});
test('chart validates and sorts points; date spacing reflects holiday gaps; constant/single values stay finite',()=>{
 const points=core.chartPoints([{code:'USD',unit:1,date:'2026-11-24',krw:1300},{code:'JPY',unit:100,date:'2026-11-23',krw:900},{code:'USD',unit:1,date:'2026-11-20',krw:1300},{code:'USD',unit:1,date:'2026-11-23',krw:1300}],usd);
 assert.equal(points.length,3);const geometry=core.chartGeometry(points);
 assert.equal(geometry.coords[1].x,76+524*.75);assert.ok(!/NaN|Infinity/.test(geometry.path));
 assert.ok(geometry.max>geometry.min);assert.equal(core.chartGeometry([]),null);assert.equal(core.chartGeometry([points[0]]).coords[0].x,330);
});

// Small DOM harness exercises request ordering, close/reopen and error recovery.
function uiHarness(){
 const nodes=new Map();let dialog,fetches=[];
 class Node{
  constructor(){this.children=[];this.attrs={};this.events={};this.dataset={};this.hidden=false;this.open=false;this.isConnected=true;}
  set id(value){this._id=value;nodes.set(value,this);}get id(){return this._id;}
  set innerHTML(html){for(const match of html.matchAll(/<([\w-]+)[^>]*\bid="([^"]+)"[^>]*>/g)){const node=new Node();node.id=match[2];node.hidden=/\bhidden\b/.test(match[0]);}nodes.set('.exchange-periods',new Node());}
  querySelector(selector){if(selector[0]==='#')return nodes.get(selector.slice(1));if(selector==='[data-chart-marker]')return nodes.get('marker');return nodes.get(selector);}
  querySelectorAll(){return nodes.get('.exchange-periods').children;}
  setAttribute(key,value){this.attrs[key]=value;if(key==='data-chart-marker')nodes.set('marker',this);}
  append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this.children=[...nodes];}
  addEventListener(event,fn){this.events[event]=fn;}focus(){}showModal(){this.open=true;}close(){this.open=false;this.events.close();}
 }
 const document={createElement:tag=>{const node=new Node();if(tag==='dialog')dialog=node;return node;},createElementNS:()=>new Node(),getElementById:id=>nodes.get(id),body:new Node()};
 const window={UNHARU_EXCHANGE_CORE:core};
 const sandbox={window,document,IS_TEST_MODE:false,Intl,URLSearchParams,AbortController,AbortSignal,fetch:(url)=>new Promise((resolve,reject)=>fetches.push({url,resolve,reject}))};
 vm.runInNewContext(fs.readFileSync(new URL('../assets/exchange-history.js',import.meta.url),'utf8'),sandbox);
 return {open:()=>window.UNHARU_EXCHANGE_HISTORY.open(usd,new Node()),nodes,fetches,get dialog(){return dialog;},settle:()=>new Promise(resolve=>setImmediate(resolve))};
}
const body=period=>({ok:true,currency:'USD',unit:1,period,points:[{code:'USD',unit:1,date:'2026-11-24',krw:1350}]});
test('rapid period change discards slower old response; closing also prevents a late chart',async()=>{
 const h=uiHarness();h.open();h.nodes.get('.exchange-periods').children[1].events.click();assert.equal(h.fetches.length,2);
 h.fetches[1].resolve(Response.json(body('3m')));await h.settle();assert.equal(h.nodes.get('exchange-history-content').hidden,false);
 h.fetches[0].resolve(Response.json(body('1m')));await h.settle();assert.equal(h.nodes.get('.exchange-periods').children[1].attrs['aria-pressed'],'true');
 h.dialog.close();h.open();h.dialog.close();h.fetches[2].resolve(Response.json(body('1m')));await h.settle();assert.equal(h.nodes.get('exchange-history-content').hidden,true);
});
test('graph network failure clears old graph, shows retry and recovers with fetched data',async()=>{
 const h=uiHarness();h.open();h.fetches[0].reject(Error('offline'));await h.settle();assert.equal(h.nodes.get('exchange-history-retry').hidden,false);assert.equal(h.nodes.get('exchange-history-content').hidden,true);
 h.nodes.get('exchange-history-retry').events.click();h.fetches[1].resolve(Response.json(body('1m')));await h.settle();assert.equal(h.nodes.get('exchange-history-retry').hidden,true);assert.equal(h.nodes.get('exchange-history-content').hidden,false);
});
