(function(){
 'use strict';
 const core=window.UNHARU_EXCHANGE_CORE;if(!core)return;
 const testMode=typeof IS_TEST_MODE!=='undefined'&&IS_TEST_MODE;
 const periods={'1m':{days:31,label:'최근 1개월'},'3m':{days:93,label:'최근 3개월'},'1y':{days:366,label:'최근 1년'}};
 const money=new Intl.NumberFormat('ko-KR',{minimumFractionDigits:2,maximumFractionDigits:2});
 let dialog,currency,period='1m',generation=0,controller,points=[],geometry,trigger;
 const cache=new Map();
 const q=id=>dialog.querySelector('#'+id);
 function setup(){
  if(dialog)return;
  dialog=document.createElement('dialog');dialog.id='exchange-history-dialog';dialog.className='exchange-history';dialog.setAttribute('aria-labelledby','exchange-history-title');
  dialog.innerHTML=`<div class="exchange-history-heading"><h2 id="exchange-history-title">환율 그래프</h2><button type="button" id="exchange-history-close">닫기</button></div>
   <p id="exchange-history-unit" class="exchange-note"></p><p class="exchange-note" id="exchange-history-demo"${testMode?'':' hidden'}>시험용 예시 그래프입니다. 실제 환율이 아닙니다.</p>
   <div class="exchange-periods" role="group" aria-label="환율 그래프 기간"></div>
   <p id="exchange-history-status" class="exchange-note" role="status" aria-live="polite"></p>
   <button type="button" id="exchange-history-retry" hidden>다시 불러오기</button>
   <div id="exchange-history-content" hidden><p id="exchange-history-summary"></p>
   <svg id="exchange-history-chart" viewBox="0 0 640 230" role="img" aria-label="날짜별 원화 기준 환율 그래프"></svg>
   <p class="exchange-note">세로축: 원화 금액(구간별 범위) · 가로축: 발표일 · 발표가 없는 날은 직전·다음 자료를 이어 표시합니다.</p>
   <label for="exchange-history-day">날짜를 움직여 금액 확인</label><input type="range" id="exchange-history-day" min="0" step="1">
   <output id="exchange-history-selected" for="exchange-history-day" aria-live="polite"></output>
   <details><summary>날짜별 금액 표 보기</summary><div class="exchange-table-wrap"><table><caption id="exchange-history-caption"></caption><thead><tr><th scope="col">기준일</th><th scope="col">원화 금액</th></tr></thead><tbody id="exchange-history-table"></tbody></table></div></details></div>
   <p class="exchange-note">자료: <a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Frankfurter</a> · 기준 환율이며 실제 환전 금액과 다를 수 있습니다.</p>`;
  document.body.append(dialog);
  for(const [value,entry] of Object.entries(periods)){
   const button=document.createElement('button');button.type='button';button.dataset.period=value;button.textContent=entry.label;
   button.addEventListener('click',()=>{period=value;load();});dialog.querySelector('.exchange-periods').append(button);
  }
  q('exchange-history-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{generation++;controller?.abort();points=[];if(trigger?.isConnected)trigger.focus();else document.getElementById('exchange-refresh')?.focus();});
  q('exchange-history-retry').addEventListener('click',()=>load(true));
  q('exchange-history-day').addEventListener('input',()=>selectPoint(Number(q('exchange-history-day').value)));
  q('exchange-history-chart').addEventListener('pointerdown',event=>{
   if(!points.length)return;const rect=event.currentTarget.getBoundingClientRect(),x=(event.clientX-rect.left)/rect.width*geometry.width;
   let index=0;geometry.coords.forEach((p,i)=>{if(Math.abs(p.x-x)<Math.abs(geometry.coords[index].x-x))index=i;});selectPoint(index);
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{
   if(dialog.open&&points.length&&!q('exchange-history-content').hidden&&Math.abs(q('exchange-history-chart').clientWidth-geometry.width)>1){const index=Number(q('exchange-history-day').value);draw();selectPoint(index);}
  }).observe(q('exchange-history-chart'));
 }
 function svgNode(name,attrs={},text){
  const node=document.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
  if(text!==undefined)node.textContent=text;return node;
 }
 function selectPoint(index){
  const point=points[index];if(!point)return;
  const spot=geometry.coords[index];q('exchange-history-day').value=String(index);
  q('exchange-history-day').setAttribute('aria-valuetext',point.date+' '+money.format(point.krw)+'원');
  q('exchange-history-selected').textContent=point.date.replaceAll('-','.')+' · '+money.format(point.krw)+'원';
  dialog.querySelector('[data-chart-marker]').setAttribute('cx',spot.x);dialog.querySelector('[data-chart-marker]').setAttribute('cy',spot.y);
 }
 function draw(){
  const chart=q('exchange-history-chart');chart.replaceChildren();
  // Reveal before measuring, so mobile tick labels keep a readable font size.
  q('exchange-history-content').hidden=false;
  const width=Math.max(280,chart.clientWidth||640);geometry=core.chartGeometry(points,width);chart.setAttribute('viewBox',`0 0 ${width} 230`);
  chart.append(svgNode('title',{},currency.name+' '+periods[period].label+' 환율'));
  for(let i=0;i<3;i++){
   const y=30+i*80,amount=geometry.max-(geometry.max-geometry.min)*i/2;
   chart.append(svgNode('line',{x1:76,y1:y,x2:width-40,y2:y,stroke:'#c4d8d3'}),svgNode('text',{x:68,y:y+4,'text-anchor':'end',fill:'#315b58','font-size':14},money.format(amount)));
  }
  chart.append(svgNode('text',{x:76,y:218,fill:'#315b58','font-size':14},points[0].date.replaceAll('-','.')),
   svgNode('text',{x:width-40,y:218,'text-anchor':'end',fill:'#315b58','font-size':14},points.at(-1).date.replaceAll('-','.')));
  if(points.length>1)chart.append(svgNode('polyline',{points:geometry.path,fill:'none',stroke:'#087780','stroke-width':3,'stroke-linejoin':'round','vector-effect':'non-scaling-stroke'}));
  chart.append(svgNode('circle',{'data-chart-marker':'',r:5,fill:'#087780',stroke:'#fff','stroke-width':2}));
  const delta=points.at(-1).krw-points[0].krw;
  q('exchange-history-summary').textContent=points.length===1?'이 기간에는 발표 자료가 한 건뿐입니다.':`기간 내 최저 ${money.format(geometry.low)}원 · 최고 ${money.format(geometry.high)}원 · 첫 발표일 대비 ${delta===0?'변동 없음':(delta>0?'상승':'하락')+' '+money.format(Math.abs(delta))+'원'}`;
  q('exchange-history-day').max=String(points.length-1);q('exchange-history-day').disabled=points.length<2;
  q('exchange-history-caption').textContent=currency.name+' · '+currency.unit.toLocaleString('ko-KR')+currency.label+' 기준';
  q('exchange-history-table').replaceChildren();
  for(const point of [...points].reverse()){
   const tr=document.createElement('tr'),date=document.createElement('th'),value=document.createElement('td');date.scope='row';date.textContent=point.date;value.textContent=money.format(point.krw)+'원';tr.append(date,value);q('exchange-history-table').append(tr);
  }
  selectPoint(points.length-1);
 }
 async function load(force=false){
  const mine=++generation,code=currency.code,key=code+':'+period,currentPeriod=period;
  controller?.abort();controller=new AbortController();const abort=controller;
  for(const button of dialog.querySelectorAll('[data-period]'))button.setAttribute('aria-pressed',String(button.dataset.period===period));
  points=[];q('exchange-history-content').hidden=true;q('exchange-history-retry').hidden=true;
  q('exchange-history-status').textContent=periods[period].label+' 자료를 불러오고 있습니다.';
  dialog.setAttribute('aria-busy','true');
  try{
   let next;const cached=cache.get(key);
   if(!force&&cached&&Date.now()-cached.at<300000)next=cached.body;
   else if(testMode)next={ok:true,currency:code,period:currentPeriod,unit:currency.unit,points:core.exampleHistory(currency,periods[currentPeriod].days)};
   else{
    const response=await fetch('/api/exchange-history?'+new URLSearchParams({currency:code,period:currentPeriod}),{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(12000)])});
    if(!response.ok)throw Error();next=await response.json();
   }
   if(mine!==generation||!dialog.open)return;
   if(!next?.ok||next.currency!==code||next.period!==currentPeriod||next.unit!==currency.unit)throw Error();
   points=core.chartPoints(next.points,currency);if(!points.length)throw Error();
   cache.set(key,{body:next,at:Date.now()});draw();q('exchange-history-content').hidden=false;
   q('exchange-history-status').textContent=`${points[0].date} ~ ${points.at(-1).date} · 발표 자료 ${points.length}건`;
  }catch{
   if(mine!==generation||!dialog.open)return;
   q('exchange-history-status').textContent='환율 그래프 자료를 불러오지 못했습니다. 다시 불러오기를 눌러 주세요.';q('exchange-history-retry').hidden=false;
  }finally{if(mine===generation)dialog.setAttribute('aria-busy','false');}
 }
 window.UNHARU_EXCHANGE_HISTORY=Object.freeze({open(selected,source){
  if(!core.currencies.some(c=>c.code===selected?.code))return;
  setup();currency=selected;trigger=source;period='1m';q('exchange-history-title').textContent=currency.name+' 환율 그래프';
  q('exchange-history-unit').textContent=currency.unit.toLocaleString('ko-KR')+currency.label+'당 원화 금액';
  if(!dialog.open)dialog.showModal();q('exchange-history-close').focus();load();
 }});
})();
