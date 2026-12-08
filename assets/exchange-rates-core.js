(function(root){
  'use strict';
  const currencies = [
    ['USD','미국 달러',1,'달러'],['JPY','일본 엔',100,'엔'],['EUR','유로',1,'유로'],
    ['CNY','중국 위안',1,'위안'],['GBP','영국 파운드',1,'파운드'],['CHF','스위스 프랑',1,'프랑'],
    ['CAD','캐나다 달러',1,'달러'],['AUD','호주 달러',1,'달러'],['HKD','홍콩 달러',1,'달러'],
    ['SGD','싱가포르 달러',1,'달러'],['THB','태국 밧',1,'밧'],['TWD','대만 달러',1,'달러'],['VND','베트남 동',1000,'동']
  ].map(([code,name,unit,label])=>Object.freeze({code,name,unit,label}));
  const defaults = ['USD','JPY','EUR'];
  function selection(value) {
    if (!Array.isArray(value)) return [...defaults];
    return currencies.filter(c=>value.includes(c.code)).map(c=>c.code);
  }
  function validRate(row, currency) {
    const stamp = Date.parse(`${row?.date}T00:00:00Z`);
    return !!row && row.code === currency.code && row.unit === currency.unit && typeof row.krw === 'number' && Number.isFinite(row.krw) && row.krw > 0 && /^\d{4}-\d{2}-\d{2}$/.test(row.date) && Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10) === row.date;
  }
  function comparison(row){
    const currency=currencies.find(c=>c.code===row?.code),previous=row?.previous;
    if(!currency||!validRate(row,currency)||!validRate({...previous,code:row.code,unit:row.unit},currency)||previous.date>=row.date)return null;
    const amount=row.krw-previous.krw,percent=amount/previous.krw*100;
    if(!Number.isFinite(amount)||!Number.isFinite(percent))return null;
    return {amount,percent,previousDate:previous.date,daily:Date.parse(row.date)-Date.parse(previous.date)===86400000};
  }
  function liveQuote(body,currency,now=Date.now()){
    if(!body?.ok || !Array.isArray(body.rates) || typeof body.updatedAt!=='string')return null;
    const age=now-Date.parse(body.updatedAt);
    if(!Number.isFinite(age) || age>5*60_000 || age< -60_000)return null;
    return body.rates.find(row=>row?.code===currency.code && row.unit===currency.unit && Number.isFinite(row.krw) && row.krw>0) || null;
  }
  function chartPoints(points,currency){
    if(!Array.isArray(points))return [];
    const unique=new Map();
    for(const point of points)if(validRate(point,currency))unique.set(point.date,point);
    return [...unique.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  function chartGeometry(points,width=640){
    if(!points.length)return null;
    const low=Math.min(...points.map(p=>p.krw)),high=Math.max(...points.map(p=>p.krw));
    const pad=Math.max((high-low)*.12,high*.001,.01),min=low-pad,max=high+pad;
    const first=Date.parse(points[0].date),last=Date.parse(points.at(-1).date);
    const coords=points.map(p=>({x:last===first?(width+20)/2:76+(Date.parse(p.date)-first)/(last-first)*(width-116),y:190-(p.krw-min)/(max-min)*160}));
    return {width,min,max,low,high,coords,path:coords.map(p=>`${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')};
  }
  function exampleHistory(currency,days){
    const base=[1350,900,1500,190,1750,1600,1000,900,175,1050,40,43,55][currencies.findIndex(c=>c.code===currency.code)];
    const end=Date.parse(new Date(Date.now()+9*3600000).toISOString().slice(0,10)+'T00:00:00Z'),points=[];
    for(let i=days;i>=0;i--){
      const stamp=end-i*86400000,date=new Date(stamp);
      if([0,6].includes(date.getUTCDay()))continue;
      const day=stamp/86400000;
      points.push({code:currency.code,unit:currency.unit,krw:base*(1+Math.sin(day*.31)*.015+Math.cos(day*.07)*.01),date:date.toISOString().slice(0,10)});
    }
    return points;
  }
  root.UNHARU_EXCHANGE_CORE = Object.freeze({currencies:Object.freeze(currencies),selection,validRate,liveQuote,comparison,chartPoints,chartGeometry,exampleHistory});
})(globalThis);
