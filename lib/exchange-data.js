// 공개 환율 자료의 검증·원화 환산. 계정 자료와 연결하지 않습니다.
export const CURRENCIES=['USD','JPY','EUR','CNY','GBP','CHF','CAD','AUD','HKD','SGD','THB','TWD','VND'];
export const unitFor=code=>code==='JPY'?100:code==='VND'?1000:1;
export function validDate(value){
 const stamp=typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)?Date.parse(value+'T00:00:00Z'):NaN;
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value;
}
export function dateRange(days,now=Date.now()){
 const to=new Date(now+9*3600000).toISOString().slice(0,10);
 return {from:new Date(Date.parse(to+'T00:00:00Z')-days*86400000).toISOString().slice(0,10),to};
}
export function normalizeHistory(rows,now=Date.now()){
 if(!Array.isArray(rows))throw Error('INVALID_RATES');
 const map=new Map(),today=dateRange(0,now).to;
 for(const row of rows){
  if(!row||row.base!=='KRW'||!CURRENCIES.includes(row.quote)||!validDate(row.date)||row.date>today||typeof row.rate!=='number'||!Number.isFinite(row.rate)||row.rate<=0)continue;
  const unit=unitFor(row.quote),krw=unit/row.rate;
  if(Number.isFinite(krw)&&krw>0)map.set(row.quote+':'+row.date,{code:row.quote,unit,krw,date:row.date});
 }
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.code.localeCompare(b.code));
}
export function latestRates(history){
 return CURRENCIES.flatMap(code=>{
  const points=history.filter(r=>r.code===code),latest=points.at(-1),previous=points.at(-2);
  return latest?[{...latest,previous:previous?{date:previous.date,krw:previous.krw}:null}]:[];
 });
}
export async function fetchHistory(codes,range,fetcher=fetch,now=Date.now()){
 const url=new URL('https://api.frankfurter.dev/v2/rates');
 url.search=new URLSearchParams({base:'KRW',quotes:codes.join(','),...range}).toString();
 const response=await fetcher(url.toString(),{signal:AbortSignal.timeout(8000),redirect:'error',headers:{Accept:'application/json'}});
 if(!response.ok)throw Error('UPSTREAM_FAILED');
 const points=normalizeHistory(await response.json(),now).filter(r=>codes.includes(r.code)&&r.date>=range.from&&r.date<=range.to);
 if(!points.length)throw Error('EMPTY_RATES');
 return points;
}
