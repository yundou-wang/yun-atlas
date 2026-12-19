'use strict'
;(()=>{
const stage=document.querySelector('main'),rail=document.querySelector('#rail')
const button=document.querySelector('#open'),back=document.querySelector('#back')
const handle=document.querySelector('.bead')
const input=document.querySelector('#sample'),msg=document.querySelector('#message')
const hint=msg.querySelector('b'),caret=msg.querySelector('span')
let x=0,raf=0,drag=null,active=false,composing=false
const dots=[]
function paint(){
  if(composing)return
  const length=input.value.length,at=input.selectionStart??length,end=input.selectionEnd??length
  const first=Math.max(0,Math.min(at-7,length-15)),size=Math.min(15,length)
  if(!length){msg.replaceChildren(hint,caret);dots.length=0;caret.hidden=false;return}
  hint.remove()
  while(dots.length>size)dots.pop().remove()
  while(dots.length<size){
    const dot=document.createElement('i')
    dots.push(dot);msg.append(dot)
  }
  msg.style.setProperty('--gap',Math.min(.55,(14/size-.60)/2)+'cqw')
  dots.forEach((dot,j)=>dot.classList.toggle('selected',first+j>=at&&first+j<end))
  caret.hidden=at!==end
  const before=dots[at-first]||null
  if(caret.nextSibling!==before||caret.parentNode!==msg)msg.insertBefore(caret,before)
}
function mask(){if(!composing){notice.textContent="";paint()}}
input.addEventListener('compositionstart',()=>composing=true)
input.addEventListener('compositionend',()=>{composing=false;mask()})
input.addEventListener('input',mask)
input.addEventListener('select',paint)
input.addEventListener('keyup',paint)
document.addEventListener('selectionchange',()=>{if(document.activeElement===input)paint()})
input.addEventListener('click',()=>{const n=input.value.length;input.setSelectionRange(n,n);paint()})
// Measure displacement in cqw, including the motion as the bar widens.
const slide=13.45, travel=slide+3.75
function draw(t){
  x=Math.min(travel,Math.max(0,t))
  const p=Math.min(1,x/slide),e=Math.max(0,(x-slide)/(travel-slide))
  stage.style.setProperty('--p',p)
  stage.style.setProperty('--e',e)
}
function play(target){
  cancelAnimationFrame(raf)
  const origin=x,now=performance.now(),duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:200+600*Math.abs(target-x)/travel
  function next(t){
    const f=Math.min(1,Math.max(0,(t-now)/duration))
    draw(f===1?target:origin+(target-origin)*(.5-.5*Math.cos(Math.PI*f)))
    if(f<1)raf=requestAnimationFrame(next)
  }
  raf=requestAnimationFrame(next)
}
function expand(){
  if(active){play(travel);return}
  active=true;handle.tabIndex=0
  rail.classList.add('active')
  button.hidden=true
  input.disabled=false
  input.focus({preventScroll:true})
  back.tabIndex=0
  play(travel)
}
function collapse(animate=true){
  invalidate();handle.tabIndex=-1;active=false;composing=false;drag=null
  input.value='';input.disabled=true;back.tabIndex=-1;paint()
  rail.classList.remove('active')
  button.hidden=false
  if(animate){button.focus({preventScroll:true});play(0)}
  else{cancelAnimationFrame(raf);draw(0)}
}
function beginDrag(ev){
  if(!ev.isPrimary||ev.button!==0||drag||active!==(ev.currentTarget===handle))return
  ev.preventDefault()
  cancelAnimationFrame(raf)
  const unit=rail.getBoundingClientRect().width/(19.4+6.08*Math.max(0,(x-slide)/(travel-slide)))
  drag={id:ev.pointerId,start:ev.clientX,origin:x,moved:false,unit,closing:active}
  ev.currentTarget.setPointerCapture(ev.pointerId)
}
function moveDrag(ev){
  if(drag?.id!==ev.pointerId)return
  const dx=ev.clientX-drag.start
  if(Math.abs(dx)>4)drag.moved=true
  if(drag.moved)draw(drag.origin+dx/drag.unit)
}
function endDrag(ev){
  if(drag?.id!==ev.pointerId)return
  moveDrag(ev)
  const submit=drag.closing&&!drag.moved
  const open=!drag.moved||(drag.closing?x>travel/2:x>slide*.53)
  drag=null
  if(submit){play(travel);unlock();return}
  if(open)expand()
  else if(active)collapse()
  else play(0)
}
function cancelDrag(ev){
  if(drag?.id!==ev.pointerId)return
  drag=null
  play(active?travel:0)
}
for(const control of [button,handle]){
  control.onpointerdown=beginDrag
  control.onpointermove=moveDrag
  control.onpointerup=endDrag
  control.onlostpointercapture=control.onpointercancel=cancelDrag
}
button.onclick=ev=>{if(ev.detail===0)expand()}
back.onclick=()=>collapse()
document.onkeydown=ev=>{
  if(!stage.isConnected)return
  if(ev.isComposing||composing)return
  if(ev.key==='Escape'){ev.preventDefault();collapse();return}
  if(active){if((ev.key==='Enter'&&(ev.target===input||ev.target===handle))||(ev.key===' '&&ev.target===handle)){ev.preventDefault();unlock()};return}
  if(!drag&&['Enter','ArrowRight',' '].includes(ev.key)){ev.preventDefault();expand()}
}
window.addEventListener('pagehide',()=>collapse(false))

// Only authenticated site files are mounted. Keep the original origin and URL
// so existing IndexedDB, hash routes, Web Locks and cloud backup still work.
const notice=document.getElementById('notice')
const bytes=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))
const utf=s=>new TextEncoder().encode(s),text=b=>new TextDecoder().decode(b)
async function decrypt(key,label,box){
 const b=bytes(box)
 return new Uint8Array(await crypto.subtle.decrypt({
   name:'AES-GCM', iv:b.subarray(0,12),additionalData:utf(label)
 },key,b.subarray(12)))
}
async function unpack(raw,meta,sealed){
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt'])
 raw.fill(0)
 const paths=JSON.parse(text(await decrypt(key,'manifest',sealed[meta.manifest])))
 const files=Object.create(null)
 for(const [name,id] of Object.entries(paths))files[name]=await decrypt(key,name,sealed[id])
 return files
}
async function mount(files,id){
 const urls=Object.create(null)
 const asset=(b,type)=>URL.createObjectURL(new Blob([b],{type}))
 for(const [name,b] of Object.entries(files)){
  const type={jpg:'image/jpeg',webp:'image/webp',mp3:'audio/mpeg',svg:'image/svg+xml'}[name.split('.').pop()]
  if(type)urls[name]=asset(b,type)
 }
 const link=s=>s.replaceAll('assets/collection-shirt.jpg',urls['assets/collection-shirt.jpg'])
   .replaceAll('assets/study-portrait.jpg',urls['assets/study-portrait.jpg'])
   .replaceAll('mark.svg',urls['mark.svg'])
 for(const [name,b] of Object.entries(files)){
  if(name.endsWith('.css'))urls[name]=asset(link(text(b)),'text/css')
  if(name.endsWith('.js')){
   const js=text(b).replaceAll("'assets/'+name+'.webp'","window.lakeAssets['assets/'+name+'.webp']")
     .replaceAll("'assets/study-'+name+'.webp'","window.lakeAssets['assets/study-'+name+'.webp']")
     .replaceAll("'assets/cet/'+variant+'-'+w+'.mp3'","window.lakeAssets['assets/cet/'+variant+'-'+w+'.mp3']")
     .replaceAll("'assets/cet/'+id+'.mp3'","window.lakeAssets['assets/cet/'+id+'.mp3']")
   urls[name]=asset(js,'text/javascript')
  }
 }
 const html=link(text(files['index.html'])).replace(/(href|src)="([\w-]+\.(?:js|css))(?:\?[^"]*)?"/g,(_,attr,n)=>{
   if(!urls[n])throw Error('Missing resource')
   return attr+'="'+urls[n]+'"'
 })
 const root=new DOMParser().parseFromString(html,'text/html')
 const scripts=[...root.querySelectorAll('script[src]')].map(s=>s.src)
 if(!scripts.length||scripts.some(url=>!url.startsWith('blob:')))throw Error('Missing app')
 const styles=[]
 const css=[...root.querySelectorAll('link[rel=stylesheet]')].map(el=>new Promise((resolve,reject)=>{
  const l=document.createElement('link')
  l.rel='stylesheet';l.href=el.href;l.onload=resolve;l.onerror=reject;l.media='not all'
  styles.push(l);document.head.append(l)
 }))
 let ready=false
 try{
  await Promise.all(css)
  if(attempt!==id)return
  ready=true
 }finally{
  if(!ready){
   styles.forEach(el=>el.remove())
   for(const u of Object.values(urls))URL.revokeObjectURL(u)
  }
 }
 window.lakeAssets=Object.freeze(urls)
 document.onkeydown=null
 document.head.querySelector('style').remove()
 document.title=root.title
 document.body.replaceChildren(...root.body.childNodes)
 styles.forEach(el=>el.media='all')
 window.addEventListener('pagehide',()=>{
  document.documentElement.style.visibility='hidden'
  for(const u of Object.values(urls))URL.revokeObjectURL(u)
 },{once:true})
 window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()})
 for(const url of scripts)await new Promise((resolve,reject)=>{
  const el=document.createElement('script')
  el.src=url;el.onload=resolve;el.onerror=reject
  document.head.append(el)
 })
}
let payload,working=false,attempt=0
function invalidate(){attempt++;working=false;input.readOnly=false;notice.textContent=''}
function load(){
 return payload??=fetch('vault.json',{cache:'no-cache',credentials:'omit'}).then(r=>{
  if(!r.ok)throw Error('Download failed')
  return r.json()
 }).catch(err=>{payload=null;throw err})
}
async function unlock(){
 if(working||!active||composing||!stage.isConnected)return
 if(!input.value){notice.textContent='请输入访问密码';input.focus();return}
 if(!crypto.subtle){notice.textContent='请使用支持加密的浏览器和 HTTPS';return}
 const id=++attempt
 working=true;input.readOnly=true;notice.textContent='正在验证…'
 try{
  const seed=await crypto.subtle.importKey('raw',utf(input.value),'PBKDF2',false,['deriveKey'])
  const {meta,sealed}=await load()
  if(id!==attempt)return
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(meta.salt),iterations:meta.rounds,hash:'SHA-256'},seed,{name:'AES-GCM',length:256},false,['decrypt'])
  let raw
  try{raw=await decrypt(key,'visitor',meta.wrap)}
  catch(err){
   if(err.name!=='OperationError')throw err
   if(id===attempt){input.value='';paint();notice.textContent='密码不正确，请重试';input.focus()}
   return
  }
  if(id!==attempt){raw.fill(0);return}
  const files=await unpack(raw,meta,sealed)
  if(id!==attempt)return
  input.value='';paint();notice.textContent='正在打开湖畔…'
  await mount(files,id)
  payload=null
 }catch{
  if(id!==attempt)return
  payload=null
  if(!stage.isConnected){document.body.textContent='页面加载失败，请刷新后重试。';return}
  notice.textContent='加载失败，请检查网络后重试'
  input.focus()
 }finally{if(id===attempt){working=false;input.readOnly=false}}
}
handle.onclick=ev=>{if(ev.detail===0)unlock()}
document.getElementById('recover').onclick=()=>{
 invalidate();input.value='';paint()
 notice.textContent='请在本机用恢复密钥重设，随后重新发布。'
}
})()
