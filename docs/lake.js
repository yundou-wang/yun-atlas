'use strict';
const $ = id => document.getElementById(id);
const phases = ['dawn','day','sunset','blue','night'];
const titles = ['清晨','午后','黄昏','蓝调','深夜'];
const cities = {上海:[31.23,121.47],北京:[39.90,116.41],杭州:[30.27,120.15],南京:[32.06,118.80],苏州:[31.30,120.59],合肥:[31.82,117.23],武汉:[30.59,114.31],长沙:[28.23,112.94],广州:[23.13,113.26],深圳:[22.54,114.06],成都:[30.57,104.07],重庆:[29.56,106.55],西安:[34.34,108.94],郑州:[34.75,113.62],福州:[26.07,119.30],厦门:[24.48,118.09],济南:[36.65,117.12],哈尔滨:[45.8,126.53],沈阳:[41.8,123.43],昆明:[25.04,102.71],乌鲁木齐:[43.83,87.62]};
function getPref(k){try{return localStorage.getItem('yun.lake.'+k)}catch{return null}}
function setPref(k,v){try{localStorage.setItem('yun.lake.'+k,v)}catch{}}
const saved=getPref('city');
let city=Object.hasOwn(cities,saved)?saved:'上海';
let mode=phases.includes(getPref('mode'))?getPref('mode'):'auto';
let geo=null,preview=null,requestId=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
$('motion').checked=getPref('motion')===null?!reduced.matches:getPref('motion')==='yes';
const names=['auto',...phases];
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
function updateGlow(pos){
 const levels=[.85,1,.88,.68,.48];
 const i=Math.floor(pos)%5;
 $('point').style.setProperty('--glow',levels[i]*(1-pos%1)+levels[(i+1)%5]*(pos%1));
}
function mix(pos){
 updateGlow(pos);
 const a=Math.floor(pos)%5,b=(a+1)%5,f=pos%1;
 images.forEach((img,i)=>{
  img.style.zIndex=i===b?2:1;
  img.style.opacity=i===a?1:i===b?f:0;
 });
 $('scene').classList.add('ready');
}
let startPos,fromPos,animAt,current;
function crossfade(from,to,f){
 updateGlow(from+(to-from)*f);
 const weights=phases.map(()=>0);
 for(const [p,a] of [[from,1-f],[to,f]]){
  const i=Math.floor(p)%5;
  weights[i]+=a*(1-p%1);weights[(i+1)%5]+=a*(p%1);
 }
 let total=0;
 images.forEach((img,i)=>{
  total+=weights[i];img.style.zIndex=1;
  img.style.opacity=total?weights[i]/total:0;
 });
}
function transition(pos){
 const t=performance.now();
 if(current==null||reduced.matches||preview!==null||Math.abs(pos-current)<.03){animAt=null;current=pos;mix(pos);return}
 fromPos=current;startPos=pos;animAt=t;
}
function refresh(){
 const now=Date.now(),sun=solar(now);
 $('city').value=geo?'当前位置':city;
 $('sun').textContent=sun.label;
 for(const b of $('modes').children)b.setAttribute('aria-pressed',b.value===mode);
 if(preview!==null)return;
 $('playText').textContent='预览昼夜';
 $('place').textContent=mode==='auto'?(geo?'当前位置':city):titles[phases.indexOf(mode)]+' · 固定';
 $('clock').textContent=format(now);
 transition(mode==='auto'?sun.position%5:phases.indexOf(mode));
}
function stop(){
 preview=null;$('progress').hidden=true;
 $('playIcon').setAttribute('d','M13 10.5 21.5 16 13 21.5Z');
 refresh();
}
function tickDemo(t){
 const elapsed=(t-preview)/1000;
 if(elapsed>=24){stop();return}
 const times=[0,4.2,9.3,14,19.3,24],idx=times.findIndex(n=>n>elapsed)-1;
 if(idx<0)return;
 const f=(elapsed-times[idx])/(times[idx+1]-times[idx]);
 current=idx+ease(f);mix(current);
 const mins=[420,840,1050,1110,1380,1860];
 const minute=Math.floor(mins[idx]+(mins[idx+1]-mins[idx])*f);
 $('clock').textContent=('0'+Math.floor(minute/60)%24).slice(-2)+':'+('0'+minute%60).slice(-2);
 $('place').textContent=titles[Math.round(current)%5];
 $('progress').firstElementChild.style.transform='scaleX('+elapsed/24+')';
}
$('play').onclick=()=>{
 if(preview!==null){stop();return}
 preview=performance.now();animAt=null;
 $('playIcon').setAttribute('d','M11 11H21V21H11Z');
 $('playText').textContent='结束预览';$('progress').hidden=false;
 tickDemo(preview);
};
for(const name of names){
 const b=document.createElement('button');b.value=name;
 b.textContent=name==='auto'?'跟随日照':titles[phases.indexOf(name)];
 if(name!=='auto')b.style.backgroundImage='linear-gradient(#101e3340,#04112170),url(assets/'+name+'.webp)';
 b.onclick=()=>{mode=name;setPref('mode',mode);stop();$('panel').close()};
 $('modes').append(b);
}
for(const c of Object.keys(cities))$('city').add(new Option(c,c));
const currentOpt=new Option('当前位置','当前位置');currentOpt.disabled=true;currentOpt.hidden=true;$('city').add(currentOpt);
function autoMode(){mode='auto';setPref('mode',mode);stop()}
$('city').onchange=e=>{requestId++;city=e.target.value;geo=null;setPref('city',city);$('notice').textContent='';autoMode()};
$('locate').onclick=()=>{
 const id=++requestId;
 const fail=()=>{if(id===requestId)$('notice').textContent='无法定位，已保留当前设置。可直接选择城市。'};
 if(!navigator.geolocation)return fail();
 $('notice').textContent='正在定位，坐标仅用于本次页面计算。';
 navigator.geolocation.getCurrentPosition(p=>{
  if(id!==requestId)return;
  geo=[p.coords.latitude,p.coords.longitude];
  $('notice').textContent='本次使用当前位置，刷新后恢复所选城市。';autoMode()
 },fail,{timeout:10000,maximumAge:300000});
};
$('settings').onclick=()=>{if(preview!==null)stop();$('panel').showModal()};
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
 $('point').style.left=Math.max(.235*w,x+.34722*pw)+'px';
 $('point').style.top=(y+.38556*ph)+'px';
}
window.addEventListener('resize',layout);layout();
const ctx=$('water').getContext('2d');
function water(t){
 ctx.clearRect(0,0,840,525);
 if(!$('motion').checked)return;
 // Short highlights clipped to the lake. The sky and figure never move.
 for(let i=0;i<245;i++){
  const v=(i*.618034)%1,dx=Math.sin(i*78.233)*.5+Math.sin(12*i)*.5;
  const y=262+v*140+Math.sin(t*1.13+i*65)*1.15;
  const x=525+dx*(68+v*27)-23*v+Math.cos(i*22+t)*2.4;
  const a=Math.pow(.5+.5*Math.sin(t*(1.4+i%8*.25)+i*74),4);
  ctx.fillStyle='rgba(255,233,204,'+(a*(1-v)*.23)+')';
  ctx.fillRect(x,y,(2+v*10)*(.45+a),.42+v*.42);
 }
}
function setMotion(){document.body.classList.toggle('still',!$('motion').checked);water(0)}
$('motion').onchange=()=>{setPref('motion',$('motion').checked?'yes':'no');setMotion()};
setMotion();
let last=0;
function frame(t){
 if(preview!==null)tickDemo(t);
 else if(animAt!=null){
  const f=clamp((t-animAt)/850);crossfade(fromPos,startPos,ease(f));if(f===1)current=startPos;
  if(f===1)animAt=null;
 }
 if(t-last>55&&$('motion').checked){last=t;water(t/1000)}
 requestAnimationFrame(frame);
}
refresh();
function sync(){
 refresh();
 setTimeout(sync,15000-Date.now()%15000+30);
}
setTimeout(sync,15000-Date.now()%15000+30);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
requestAnimationFrame(frame);
