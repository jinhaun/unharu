// Local-only static preview: never proxy real APIs or read private configuration.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
function umbrellaPreview(html,{design=false,weather='clear'}={}){
 const korea=new Date(Date.now()+9*3600000).toISOString();
 const date=korea.slice(0,10).replaceAll('-',''),hour=Number(korea.slice(11,13));
 const time=offset=>String(Math.min(hour+offset,23)).padStart(2,'0')+':00';
 const base={date,time:time(0).replace(':','')};
 const now={ok:true,base,districts:[{name:'종로구',temp:9,pty:0},{name:'마포구',pty:1}]};
 const today={ok:true,date,districts:[
  {name:'종로구',min:5,max:11,hours:[{time:time(0),pop:0,pty:0,sky:4}]},
  {name:'마포구',hours:[{time:time(1),pop:80,pty:1}]},
  {name:'강남구',hours:[{time:time(2),pop:70,pty:1}]},
  {name:'송파구',hours:[{time:time(3),pop:65,pty:4}]},
  {name:'성동구',hours:[{time:time(4),pop:40,pty:0}]}
 ]};
 if(design){
  now.districts=now.districts.slice(0,1);
  today.districts=today.districts.slice(0,1);
  if(weather==='rain')now.districts[0].pty=1;
  if(weather==='forecast')today.districts[0].hours.push({time:time(1),pop:90,pty:1,sky:4});
 }
 const storageKey='dayflow-calendar-canal-editorial-preview';
 const month=korea.slice(0,7);
 const sample=[
  [2,'expense','점심 식사','12:20',12500,'식비'],[3,'task','운동하기','19:00'],
  [4,'meeting','다음 주 일정 정리','10:00'],[5,'expense','전시회 티켓','14:00',18000,'기타'],
  [7,'task','독서 모임 준비','09:30'],[7,'expense','카페','12:30',5800,'카페'],
  [8,'meeting','주간 회의','10:30'],[9,'task','도서관 들르기','18:00'],
  [10,'expense','저녁 식사','19:00',24000,'식비'],[12,'trip','주말 여행','',null,'',13],
  [15,'task','운동하기','19:00'],[18,'meeting','저녁 약속','19:30']
 ].map(([day,type,title,time,amount=null,category='',endDay],i)=>({
  id:`canal-demo-${i}`,type,title,time,amount,category,
  date:`${month}-${String(day).padStart(2,'0')}`,notes:'',review:false,createdAt:korea,
  ...(endDay ? {endDate:`${month}-${String(endDay).padStart(2,'0')}`} : {})
 }));
 if(design)html=html.replace("'dayflow-calendar-flex-expense-v11-test'",JSON.stringify(storageKey));
 return html.replace('</head>',`<script>
 ${design?`try { if(localStorage.getItem(${JSON.stringify(storageKey)})===null) localStorage.setItem(${JSON.stringify(storageKey)},${JSON.stringify(JSON.stringify(sample))}); } catch {}`:''}
 const previewWeather=${JSON.stringify({now,today})};
 const previewFetch=window.fetch.bind(window);
 window.fetch=(resource,options)=>{
  if(typeof resource==='string'&&resource.startsWith('/api/kma-weather?')){
   const part=new URL(resource,location.href).searchParams.get('part');
   if(Object.hasOwn(previewWeather,part))return Promise.resolve(Response.json(previewWeather[part]));
  }
  return previewFetch(resource,options);
 };
 </script></head>`)
  .replace("'dayflow-seoul-weather-v1'",design?"'dayflow-seoul-weather-editorial-preview'":"'dayflow-seoul-weather-umbrella-preview'")
  .replace('<strong>비 소식 있는 구</strong>','<strong>비 소식 있는 구 · 미리보기 예시</strong>')
  .replace('기상청 ${observed} 관측 · 오늘 남은 시간의 비 소식','예시 날씨 · 오늘 남은 시간의 비 소식')
  .replace('기상청 서울(종로) 기준','서울(종로) 예시');
}
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  const pathname=decodeURIComponent(url.pathname);
  if(pathname.startsWith('/api/')){
   res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});
   res.end(JSON.stringify({ready:false,error:'LOCAL_PREVIEW_NO_EXTERNAL_API'}));return;
  }
  const relative=pathname==='/'?'index.html':pathname.slice(1);
  if(!/^(index\.html|newsletter\.html|newsletter-v10-assets\/[^?]+|assets\/[^?]+|data\/[^?]+)$/.test(relative))throw new Error();
  const full=path.resolve(root,relative);
  if(!full.startsWith(root+path.sep))throw new Error();
  let data=await readFile(full);
  const preview=url.searchParams.get('test');
  if(relative==='index.html'&&['umbrella','canal-editorial'].includes(preview))data=umbrellaPreview(data.toString('utf8'),{design:preview==='canal-editorial',weather:url.searchParams.get('weather')});
  res.writeHead(200,{'Content-Type':types[path.extname(full)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(data);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(4259,'127.0.0.1',()=>console.log('Local preview: http://127.0.0.1:4259/?test=nanumsquare-v59'));
