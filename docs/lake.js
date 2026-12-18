'use strict';
const $ = id => document.getElementById(id);
const phases = ['dawn','day','sunset','blue','night'];
const titles = ['清晨','午后','黄昏','蓝调','深夜'];
const cities = {上海:[31.23,121.47],北京:[39.90,116.41],杭州:[30.27,120.15],南京:[32.06,118.80],苏州:[31.30,120.59],合肥:[31.82,117.23],武汉:[30.59,114.31],长沙:[28.23,112.94],广州:[23.13,113.26],深圳:[22.54,114.06],成都:[30.57,104.07],重庆:[29.56,106.55],西安:[34.34,108.94],郑州:[34.75,113.62],福州:[26.07,119.30],厦门:[24.48,118.09],济南:[36.65,117.12],哈尔滨:[45.8,126.53],沈阳:[41.8,123.43],昆明:[25.04,102.71],乌鲁木齐:[43.83,87.62]};
function getPref(k){try{return localStorage.getItem('yun.lake.'+k)}catch{return null}}
function setPref(k,v){try{localStorage.setItem('yun.lake.'+k,v)}catch{}}
const saved=getPref('city');
let city=Object.hasOwn(cities,saved)?saved:'上海';
let geo=null,requestId=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const images=phases.map(name=>{
 const img=new Image();img.alt='';img.src='assets/'+name+'.webp';$('photos').append(img);return img;
});
const ease=v=>v*v*(3-2*v);
const clamp=x=>Math.min(1,Math.max(0,x));
function format(t){
 const d=new Date(t);
 if(!geo)d.setTime(+d+8*3600000);
 const h=geo?d.getHours():d.getUTCHours(),m=geo?d.getMinutes():d.getUTCMinutes();
 return [h,m].map(i=>('0'+i).slice(-2)).join(':');
}
// Anchor the solar day at solar noon, handling time zones and day boundaries.
function solar(now){
 const [lat,lon]=geo||cities[city];
 const s=SunCalc.getTimes(new Date(now),lat,lon);
 const rise=+s.sunrise,set=+s.sunset,noon=+s.solarNoon;
 const h=3600000;
 if(!Number.isFinite(rise+set)||set-rise<4*h||set-rise>21*h){
  const altitude=SunCalc.getPosition(new Date(now),lat,lon).altitude;
  return {label:'极昼或极夜附近',stops:[0,1,2,3,4],position:altitude>0?1:4};
 }
 const stops=[rise+.32*h,noon,set-.33*h,set+.48*h,set+1.95*h];
 let position;
 if(now<stops[0]){
  position=4+ease(clamp((now-rise+1.45*h)/(1.77*h)));
 }else{
  position=4;
  for(let i=0;i<4;i++)if(now<stops[i+1]){
   position=i+ease(clamp((now-stops[i])/(stops[i+1]-stops[i])));break;
  }
 }
 return {position,stops,label:'日出 '+format(rise)+'　日落 '+format(set)};
}
const draw=(s)=>'<svg viewBox="0 0 24 24">'+s+'</svg>'
const path=d=>draw('<path d="'+d+'"/>')
const horiz='M2 18h20M5 21h14M7 15a5 5 0 0 1 10 0M2 14h2m1-7 1.5 1.5M22 14h-2m-1-7-1.5 1.5'
const icons=[path(horiz+'M12 8V2m-3 3 3-3 3 3'),draw('<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5M19 5l-1.5 1.5M5 19l1.5-1.5M19 19l-1.5-1.5"/>'),path(horiz+'M12 8V2M9 5l3 3 3-3'),path('M3 18h18M6 21h12M5 15a7 7 0 0 1 14 0M17 2v4m-2-2h4'),path('M20.8 14.1A9 9 0 0 1 9.9 3.2a9 9 0 1 0 10.9 10.9zM17 3v5m-2.5-2.5h5')]
const cycleIcon=path('M4 9A8 8 0 0 1 18 6l2 3m0-5v5h-5m5 6a8 8 0 0 1-14 3l-2-3m0 5v-5h5')
const chevron=path('M6 9l6 6 6-6'),pin=draw('<path d="M20 10q0 4-8 12-8-8-8-12a8 8 0 1 1 16 0"/><circle cx="12" cy="10" r="2.6"/>')
const shades=[[177,230,252],[218,245,255],[255,204,146],[154,199,255],[178,191,251]];
const inks=[[17,43,68,.34],[13,35,60,.37],[20,29,44,.255],[14,34,66,.29],[14,25,55,.23]];
const autoCheck=$('live'),slider=$('track'),buttons=[];
const previous=phases.indexOf(getPref('mode'));
let manual=getPref('control')===null?previous>=0:getPref('control')==='manual';
let pos=clamp(Number(getPref('selected')??previous)/4||0)*4;
const accentAt=(palette,weights)=>palette[0].map((_,j)=>weights.reduce((v,w,i)=>v+w*palette[i][j],0));
const waveY=x=>21+8*Math.sin(x/330*Math.PI*2+.94);
const wavePath=Array.from({length:331},(_,x)=>(x?'L':'M')+x+' '+waveY(x).toFixed(3)).join(' ');
$('wave').setAttribute('d',wavePath);$('tide').setAttribute('d',wavePath+'L330 42H0Z');
$('cycle').innerHTML=cycleIcon;$('pin').innerHTML=pin;
titles.forEach((title,i)=>{
 const b=document.createElement('button');
 b.innerHTML=icons[i]+'<span>'+title+'</span>';
 b.onclick=()=>setManual(i,true);
 document.querySelector('.presets').append(b);buttons.push(b);
});
const weightsFor=p=>phases.map((_,i)=>Math.max(0,1-Math.abs(i-p),1-Math.abs(i+5-p)));
let weights,current,request,displayPos,renderStudyLight;
// Normalize each layer against those below it so a crossfade stays opaque.
function blendPhotos(layers,w){
 let total=0;
 layers.forEach((img,i)=>{
  total+=w[i];img.style.opacity=total?w[i]/total:0;
 });
}
function drawScene(w,marker){
 weights=w;displayPos=marker;
 blendPhotos(images,w);
 renderStudyLight?.(w);
 $('scene').classList.add('ready');
 const style=document.documentElement.style;
 const tint=accentAt(shades,w).map(Math.round);
 style.setProperty('--spot','rgb('+tint.join(',')+')');
 style.setProperty('--ink','rgba('+accentAt(inks,w).join(',')+')');
 $('portals').style.setProperty('--glow',w.reduce((sum,v,i)=>sum+v*[.85,1,.88,.68,.48][i],0));
 positionThumb();
}
function positionThumb(){
 const width=slider.clientWidth||330;
 const x=18+(width-36)*displayPos/4;
 $('thumb').style.left=x+'px';$('thumb').style.top=waveY(x*330/width)+'px';
 const nearest=Math.round(displayPos);
 buttons.forEach((b,i)=>{
  b.classList.toggle('active',i===nearest);
  b.setAttribute('aria-pressed',String(i===nearest))
 });
 slider.setAttribute('aria-valuenow',displayPos.toFixed(2));
 slider.setAttribute('aria-valuetext',titles[nearest]);
}
function move(p,animate){
 const marker=p>4?(p<4.5?4:0):p,goal=weightsFor(p);
 cancelAnimationFrame(request);
 if(animate&&weights&&!reduced.matches&&Math.abs(p-current)>.002){
  const source=weights,old=displayPos,at=performance.now();
  const advance=t=>{
   const f=ease(clamp((t-at)/550));
   drawScene(goal.map((v,i)=>source[i]*(1-f)+v*f),old+(marker-old)*f);
   if(f<1)request=requestAnimationFrame(advance);
  };
  request=requestAnimationFrame(advance);
 }else drawScene(goal,marker);
 current=p;
}
let daylight;
function updateClock(){
 const i=Math.min(3,Math.floor(pos));
 if(manual&&daylight.stops[0]>4){
  const t=daylight.stops[i]+(.5-Math.sin(Math.asin(1-2*(pos-i))/3))*(daylight.stops[i+1]-daylight.stops[i]);
  $('panelClock').innerHTML='<small>模拟</small>'+format(t);
 }else $('panelClock').textContent=$('clock').textContent;
}
function localize(){
 $('cityName').textContent=geo?'当前位置':city;
 $('city').value=geo?'gps':city;
 $('place').textContent=manual?titles[Math.round(pos)]+' · 固定':$('cityName').textContent;
 $('live').checked=!manual;updateClock();
}
function refresh(animate=true){
 const now=Date.now(),s=solar(now);
 daylight=s; $('clock').textContent=format(now);localize();
 const dates=s.label.match(/\d\d:\d\d/g);
 $('sun').innerHTML=dates?icons[0]+'日出 '+dates[0]+'<i></i>'+icons[2]+'日落 '+dates[1]:s.label;
 if(!manual)move(s.position,animate);
 else if(!weights)move(pos,false);
}
function saveMode(){
 setPref('control',manual?'manual':'auto');
 if(manual)setPref('selected',String(pos));
}
function setManual(value,animate=false){
 pos=clamp(value/4)*4;manual=true;localize();move(pos,animate);saveMode();
}
function autoMode(){manual=false;saveMode();refresh()}
autoCheck.onchange=()=>autoCheck.checked?autoMode():setManual(displayPos);
function pointer(e){
 const r=slider.getBoundingClientRect();
 setManual((e.clientX-r.left-18)/(r.width-36)*4);
}
slider.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary)return;
 slider.setPointerCapture(e.pointerId);pointer(e)
};
slider.onpointermove=e=>{if(slider.hasPointerCapture(e.pointerId))pointer(e)};
slider.onkeydown=e=>{
 const k=e.key;let next;
 if(k==='ArrowLeft'||k==='ArrowDown')next=Math.ceil(displayPos)-1;
 else if(k==='ArrowRight'||k==='ArrowUp')next=Math.floor(displayPos)+1;
 else if(k==='Home')next=0;
 else if(k==='End')next=4;
 else return;
 e.preventDefault();setManual(next,true);
};
$('city').add(new Option('使用当前位置','gps'));
for(const c of Object.keys(cities))$('city').add(new Option(c,c));
$('city').onchange=e=>{
 const v=e.target.value,id=++requestId;
 $('notice').textContent='';
 if(v!=='gps'){city=v;geo=null;setPref('city',city);autoMode();return}
 localize();
 const fail=()=>{if(id===requestId)$('notice').textContent='暂时无法定位，可从城市列表中选择。'};
 if(!navigator.geolocation)return fail();
 $('notice').textContent='正在获取位置…';
 navigator.geolocation.getCurrentPosition(p=>{
  if(id!==requestId)return;
  geo=[p.coords.latitude,p.coords.longitude];autoMode();
  $('notice').textContent='定位仅本次有效，刷新后恢复'+city+'。';
  setTimeout(()=>{if(id===requestId)$('notice').textContent=''},3500);
 },fail,{timeout:10000,maximumAge:300000});
};
function openPanel(){
 document.body.classList.add('expanded');
 $('panel').showModal();positionThumb();
 $('panel').focus({preventScroll:true});
}
$('settings').onclick=openPanel;
$('panel').onclose=()=>document.body.classList.remove('expanded');
new ResizeObserver(()=>{if($('panel').open)positionThumb()}).observe(slider);
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{$('full').hidden=true}
};
if(!document.fullscreenEnabled)$('full').hidden=true;
document.onfullscreenchange=()=>{
 const el=$('full');el.title=document.fullscreenElement?'退出全屏':'全屏';el.setAttribute('aria-label',el.title);
 el.querySelector('path').setAttribute('d',document.fullscreenElement?'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6');
};
for(const dialog of document.querySelectorAll('dialog')){
 dialog.querySelector('.close').onclick=()=>dialog.close();
 dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}};
}
function layout(){
 const w=innerWidth,h=innerHeight,pw=Math.max(w,h*1.6),ph=pw/1.6;
 const x=Math.min(0,Math.max(w-pw,.8*w-.825*pw)),y=(h-ph)*.47;
 Object.assign($('scene').style,{width:pw+'px',height:ph+'px',left:x+'px',top:y+'px'});
 // The collection stays anchored to the lake. Keep both targets clear of the clock on wide screens.
 const left=Math.max(.235*w,x+.34722*pw);
 const top=Math.max(Math.min(90,h*.45),y+.38556*ph);
 const rise=Math.min(top-40,Math.max(32,Math.min(.082*h,112)));
 Object.assign($('portals').style,{left:left+'px',top:(top-rise)+'px',height:rise+'px'});
}
window.addEventListener('resize',layout);layout();

const breath=$('breath');
const preference=getPref('breath')??getPref('motion');
breath.checked=preference===null?!reduced.matches:preference==='yes';
document.body.classList.toggle('still',!breath.checked);
breath.onchange=()=>{
 setPref('breath',breath.checked?'yes':'no');
 document.body.classList.toggle('still',!breath.checked);
};
refresh(false);
function tick(){refresh();setTimeout(tick,15020-Date.now()%15000)}
setTimeout(tick,15020-Date.now()%15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
if(new URLSearchParams(location.search).has('open')||location.hash==='#open')openPanel();
