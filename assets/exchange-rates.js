(function(){
  'use strict';
  const core=window.UNHARU_EXCHANGE_CORE, weather=document.getElementById('seoul-weather');
  if (!core || !weather) return;
  const testMode=typeof IS_TEST_MODE!=='undefined' && IS_TEST_MODE;
  const livePreview=testMode && new URLSearchParams(location.search).get('test')==='exchange-live';
  const storageKey='unharu-exchange-currencies-v1'+(testMode?'-test':'');
  let chosen;
  try { chosen=core.selection(JSON.parse(localStorage.getItem(storageKey))); } catch { chosen=core.selection(null); }
  let data=null, busy=false, lastAttempt=0, failed=false;
  let liveData=null, liveBusy=false, liveAttempt=0;
  const card=document.createElement('section'); card.className='exchange-card'; card.id='exchange-rates'; card.setAttribute('aria-labelledby','exchange-title');
  card.innerHTML=`<div class="exchange-heading"><h2 id="exchange-title">자주 보는 환율</h2><button type="button" id="exchange-refresh">환율 새로고침</button></div>
    <p class="exchange-note">원화 기준 · 실제 환전 금액은 은행 수수료 등에 따라 달라집니다.</p>
    <p class="exchange-note" id="exchange-status" role="status" aria-live="polite">환율을 확인하고 있습니다.</p>
    <p class="exchange-note" id="exchange-live-status"></p>
    <div class="exchange-list" id="exchange-list"></div>
    <details id="exchange-settings"><summary>표시할 통화 선택 · <span id="exchange-count"></span></summary>
    <p class="exchange-note">선택한 통화는 이 브라우저에 자동으로 기억합니다.</p>
    <div class="exchange-actions"><button type="button" id="exchange-default">기본 통화</button><button type="button" id="exchange-none">전체 해제</button></div>
    <div class="exchange-options" id="exchange-options"></div><button type="button" id="exchange-close">선택 닫기</button></details>
    <p class="exchange-note"><span id="exchange-live-source" hidden>실시간 시세 <a href="https://currencyapi.com/" target="_blank" rel="noopener noreferrer">currencyapi</a> · </span>기준 환율·그래프 <a href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">Frankfurter</a> · 휴일에는 이전 영업일 자료가 표시될 수 있습니다.</p>`;
  weather.after(card);
  const q=id=>card.querySelector('#'+id), money=new Intl.NumberFormat('ko-KR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const quoteTime=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'});
  function render(){
    q('exchange-count').textContent=chosen.length+'개 선택됨';
    for(const input of q('exchange-options').querySelectorAll('input'))input.checked=chosen.includes(input.value);
    const list=q('exchange-list');
    const buttons=new Map([...list.querySelectorAll('button')].map(button=>[button.dataset.currency,button]));
    list.querySelector('.exchange-note')?.remove();
    for(const [code,button] of buttons)if(!chosen.includes(code))button.remove();
    const selected=core.currencies.filter(c=>chosen.includes(c.code));
    const liveCount=selected.filter(c=>core.liveQuote(liveData,c)).length;
    q('exchange-live-source').hidden=!liveCount||livePreview;
    q('exchange-live-status').textContent=livePreview?'실시간 표시 미리보기입니다. 아래 시세는 예시입니다.'
      : !selected.length||testMode ? '' : liveCount===selected.length ? '화면을 보고 있는 동안 실시간 시세를 1분마다 확인합니다.'
      : liveCount ? '실시간 시세가 없는 통화는 기준 환율을 표시합니다.'
      : liveBusy ? '실시간 시세를 확인하고 있습니다.' : data ? '실시간 시세를 받을 수 없어 기준 환율을 표시합니다.' : '';
    if(!chosen.length){const empty=document.createElement('p');empty.className='exchange-note';empty.textContent='표시할 통화를 선택해 주세요.';q('exchange-list').append(empty);return;}
    for(const [index,currency] of selected.entries()){
      const row=data?.rates?.find(r=>core.validRate(r,currency));
      const live=core.liveQuote(liveData,currency);
      let item=buttons.get(currency.code);
      if(!item){
        item=document.createElement('button');item.type='button';item.className='exchange-item';item.dataset.currency=currency.code;
        item.setAttribute('aria-label',currency.name+' 환율 그래프 보기');item.setAttribute('aria-haspopup','dialog');
        item.addEventListener('click',()=>window.UNHARU_EXCHANGE_HISTORY?.open(currency,item));
        list.insertBefore(item,list.children[index]||null);
      }
      const title=document.createElement('span');title.className='exchange-name';title.textContent=currency.name;
      const unit=document.createElement('span');unit.className='exchange-unit';unit.textContent=currency.unit.toLocaleString('ko-KR')+currency.label+' 기준';
      const displayed=live||row;
      const value=document.createElement('strong');value.textContent=displayed?money.format(displayed.krw)+'원':'—';
      const date=document.createElement('small');
      if(live)date.textContent=`${livePreview?'예시 시세':'실시간 시세'} · ${quoteTime.format(new Date(liveData.updatedAt))} 갱신 (한국 시간)`;
      else date.textContent=row?row.date.replaceAll('-','.')+' 기준 환율':busy?'불러오는 중':'자료를 확인하지 못했습니다';
      const change=document.createElement('span');change.className='exchange-change';const comparison=core.comparison(row);
      if(comparison){
        const {amount,percent,daily,previousDate}=comparison;
        change.dataset.direction=amount>0?'up':amount<0?'down':'flat';
        const amountText=Math.abs(amount)<.005?'0.01원 미만':money.format(Math.abs(amount))+'원';
        const percentText=Math.abs(percent)<.005?'0.01% 미만':money.format(Math.abs(percent))+'%';
        change.textContent=(daily?'전일 대비 ':`직전 발표일(${previousDate.slice(5).replace('-','.')}) 대비 `)+(amount===0?'변동 없음':`${amount>0?'상승':'하락'} ${amountText} (${percentText})`);
        if(live)change.textContent='기준 환율 '+change.textContent;
        change.title=previousDate+' → '+row.date+' 비교';
      }else change.textContent=busy?'변동 확인 중':'비교 자료 없음';
      const hint=document.createElement('span');hint.className='exchange-chart-hint';hint.textContent='환율 그래프 보기 →';
      item.replaceChildren(title,unit,value,date,change,hint);
    }
  }
  function choose(value){
    chosen=core.selection(value);
    let stored=true;try{localStorage.setItem(storageKey,JSON.stringify(chosen));}catch{stored=false;}
    render();
    if(chosen.length && Date.now()-liveAttempt>=60_000)loadLive();
    q('exchange-status').textContent=(testMode?'시험용 예시 금액입니다. 실제 환율이 아닙니다. ':'')+(stored?'통화 선택을 이 브라우저에 기억했습니다.':'통화는 적용했지만 이 브라우저에 기억하지 못했습니다.');
    if(failed)q('exchange-status').textContent+=' 환율 조회에 실패했습니다. 새로고침해 주세요.';
  }
  for(const currency of core.currencies){
    const label=document.createElement('label'), input=document.createElement('input');input.type='checkbox';input.value=currency.code;
    input.addEventListener('change',()=>choose([...q('exchange-options').querySelectorAll('input:checked')].map(i=>i.value)));
    label.append(input,document.createTextNode(currency.name));q('exchange-options').append(label);
  }
  async function loadLive(){
    if(liveBusy || !chosen.length || (testMode && !livePreview))return;
    liveBusy=true;
    liveAttempt=Date.now();
    try{
      if(livePreview){
        const rates=core.currencies.map(currency=>{
          const row=core.exampleHistory(currency,14).at(-1);
          return {code:currency.code,unit:currency.unit,krw:row.krw*1.003};
        });
        liveData={ok:true,updatedAt:new Date().toISOString(),rates};
      }else{
        const response=await fetch('/api/exchange-live',{signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw new Error();
        const next=await response.json();
        if(next?.ok && (!liveData || Date.parse(next.updatedAt)>=Date.parse(liveData.updatedAt)))liveData=next;
      }
    }catch{
      // A recent quote can stay visible until it passes the freshness check.
    }finally{
      liveBusy=false;
      render();
    }
  }

  async function load(){
    if(busy)return;busy=true;failed=false;lastAttempt=Date.now();card.dataset.state='loading';q('exchange-refresh').disabled=true;
    loadLive();
    q('exchange-status').textContent='환율을 확인하고 있습니다.';render();
    try{
      let next;
      if(testMode){
        next={ok:true,fetchedAt:new Date().toISOString(),rates:core.currencies.map(c=>{const points=core.exampleHistory(c,14),previous=points.at(-2);return {...points.at(-1),previous:{date:previous.date,krw:previous.krw}};})};
      }else{
        const response=await fetch('/api/exchange-rates',{signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw new Error();next=await response.json();
      }
      if(!next?.ok || !Array.isArray(next.rates) || !core.currencies.some(c=>next.rates.some(r=>core.validRate(r,c))))throw new Error();
      data=next;card.dataset.state='ready';
      q('exchange-status').textContent=testMode?'시험용 예시 금액입니다. 실제 환율이 아닙니다.':`최근 조회: ${new Date().toLocaleString('ko-KR')} · 통화별 기준일을 확인해 주세요.`;
    }catch{
      failed=true;card.dataset.state='error';
      q('exchange-status').textContent=data?'새 기준 환율을 가져오지 못해 이전 조회 자료를 표시합니다.':'기준 환율을 불러오지 못했습니다. 환율 새로고침을 눌러 다시 시도해 주세요.';
    }finally{busy=false;q('exchange-refresh').disabled=false;render();}
  }
  q('exchange-refresh').addEventListener('click',load);
  q('exchange-default').addEventListener('click',()=>choose(null));
  q('exchange-none').addEventListener('click',()=>choose([]));
  q('exchange-close').addEventListener('click',()=>{q('exchange-settings').open=false;q('exchange-settings').querySelector('summary').focus();});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    if(Date.now()-lastAttempt>1_800_000)load();
    else if(Date.now()-liveAttempt>=60_000){render();loadLive();}
  });
  if(!testMode || livePreview)setInterval(()=>{
    if(!document.hidden && chosen.length && Date.now()-liveAttempt>=55_000){render();loadLive();}
  },60_000);
  load();
})();
