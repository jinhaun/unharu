import {CURRENCIES,unitFor,dateRange,fetchHistory} from '../lib/exchange-data.js';
export const PERIODS={'1m':31,'3m':93,'1y':366};
export async function handle(request,fetcher=fetch,now=Date.now()){
 const reply=(status,body)=>Response.json(body,{status,headers:{
  'Cache-Control':status===200?'public, max-age=60, s-maxage=3600, stale-while-revalidate=600':'no-store',
  'X-Content-Type-Options':'nosniff',...(status===405?{Allow:'GET'}:{})
 }});
 if(request.method!=='GET')return reply(405,{ok:false,error:'GET_REQUIRED'});
 const params=new URL(request.url).searchParams,currency=params.get('currency'),period=params.get('period')||'1m';
 if(!CURRENCIES.includes(currency)||!Object.hasOwn(PERIODS,period))return reply(400,{ok:false,error:'INVALID_SELECTION'});
 try{
  const range=dateRange(PERIODS[period],now),points=await fetchHistory([currency],range,fetcher,now);
  return reply(200,{ok:true,source:'Frankfurter',currency,unit:unitFor(currency),period,...range,points});
 }catch{return reply(502,{ok:false,error:'HISTORY_UNAVAILABLE'});}
}
export default {fetch:request=>handle(request)};
