'use strict'
;(()=>{
const stage=document.querySelector('main'),rail=document.querySelector('#rail')
const gateStyle=document.querySelector('head style'),gateTitle=document.title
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
  const id=attempt
  load().then(data=>{if(id===attempt&&active){install.hidden=!!data;install.dataset.ready="1"}}).catch(()=>{if(id===attempt)install.hidden=false})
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
const lessonFix='_uu7f2gPHO1KYxJkm-tl8C9RcrsCcKvl-iovmJcXePP5YG1LYxnSC_C7NxlCSM5idykUyyA--EacNtK_0We-8WkBYz_LtOwCGiJgM-J_F2w9Moqph2S5e6SpoX8CWcyNV75CV8oraGpKI-qySikpo37h0uMpWGTLPbvDrzQ3b1IGJncZxwhr7VcwlyPX2FIhwS3CsRtPIPLd3I5Gb6McFYlB3KMuyyRjSVArRTzMkl0p9zIy1Xc_jthsKjbtIMz0-fkkIcXTedAqIS8nxWzUmsUn_Biv1ntFm57z_-v_eJmbjVQo5KdSHpE1yZMXtBEjUjzhsGIoZWpOCEuVDiYrG-cIO06Ww4PHBuqqsXlCEKtGNzNBCbZIZUPWZEq3AqGtpJTrxXiNHaHmNBgM5i46fEwT6qcU8IiNwZRmBcQDyTKl90a9X8zZ0UoL-8jn4aoScKvFW3P6YVICXwz2l6GDqAriei1epl4-38xKkhR9ZBoNAyyE2s0INoCuFOYdlau3xnu7LcVouVQyyLM76HhcuIEkSCJUCTwCYIgBq10gXlKfwULwvfdFmFKbIs3ZIlpipVik2S9Lb3fn84_UMMVUr63hv1pK4KDqr3dUYASpF1Rh4d4Hjhsh72EchAsqryx3RPO_Gp46DSExFOx04GI6BKnMeUEWYR5NYp8Y3G3ZwCro0VxUkRrsBuHLfrKf-yTjkmyP8vaUlHpb0LUBi6je7LF5_1NtmhOX_GNkFU6DYAlJyRZzPWr4bTHyaPD6JbUG1g3EPLYItOtIZV96UwL09fpc6Nbyo7Yu-tKKldBLHnLPs-ykGsH5MvhVIFdtdjY5yY6nnSExkVckTyo4V1GN2gnU3rRMxR7LkRR-HWbnaPi1QUbpX_ZCsrACJkE7fUoifJ8VbeSIfJ7DS_1ryiKB4uS9ONefXOerAP4rz1t8F7IyRG14T_HnoaYVUD6tqOLwLezsSEC-CEpLc7o6Fi5ur6lf9qP4oMM7G86PqUKUv1F0kABRkBHgl-JFIRU7i6uc2r8hDAnIPmSode4dxJnQE16r1AxeIzsd2s5wyxp6p0Wo2lhMsjG94klyBDqscKV0e70SLkhYaCag_xb5JjOoFyPndKPK5DwCHCMGl3IETmgQNqsr3ip7ZZgCZJ-gCIUJO73rcC7VvAfN4y255jwpEIF5NmehZD2SqV3j-2cIN00HK5NTlY_xU1y23on2_ZACNFd5Y6X5XHOtYiFSvBjpXmty5_mX833IbuML6Pw6JkPsTy5SGY5ifBS9PfY2sHJS2zAQsyhkIQ1WzGYt_uEEeH9QJeXYWpz5Y_djrr3aCexveEiwUxrO1oZlw3pcOunm-Yy3rxgrbSpDY3VQoQ9rPRQGj9pWxnkVT_LruOHfWbJIaujTzL2anMix_H2N5jyu-efLKduQPWoSo_PTqwGVsbSx-H34xGhghqPdNqryVnepn2GqMEXzq_iX5SQlhCoQe25K4ttULLA59gubxmOhmiZw0VshVU2DvkTVM1V2Kz3SspGRLwCt2IBq28190qocgb5Q9frVr0OewJbguinzlsrkel9wDc8gpmOp0bmojRBcVGiR0jyzcutrpgbMCpU9O0iPX6kEW6buLxW176NOwJPi2bbHIAE-daNV2kZXHv4y0nBbf1SfzB5C4ZvbElq7jytGDrH04oForKeefUM1gJ19wXKmEteyuxa2Z8yAdiApy6OZc3ESAjPRtXsPEQP1sxReBSouA7z5JfOi8bIUN1Jq2lqTP0issXIVMcEbMEh515LI96IjIZd1ePRqcBd4IRCVAxs5-94uu1VA97oztIM7kfZnZyW6OcMfKTJShnI00NOxNy2-zgeOOiMl7CJZe-MvkKOtHO3opufyWoQDSVvKbJ5r0FFvVAcB5_asQqorD6EUKhqGhdnWx0jPlbHwEPlbWt2s-OTxACJCjDrZnOiedddpDLwdap1qxFjbwAk5QYrNuN5xkR99AqaYg0w4kMiaSukK5o4i3eTGRpX0vrmnyQznseK9pWc5gwRBPZyOoylEPCPjK-3zSjrfFL9GoIEgBmo5MlN9CYzjYTLqLMqvDhEfZwfCjvLNebaM5m5Eb8ApSzfzghmmboH8_3iv8jpjY3Ds9yGW9l6Y066Pf3puTX2uToH95nvtJfTaniV8IpxaBgNLh99NEp2C8N11IG23fkB8iGPtYIKp-s8VRrYn77BkfvasyPEuqkOhotQx28qetRM3RjNU3mu2ZR7OR24LByMMGZvKNn7VG-QC4puDUnRSp_ojAWZkkTlzJcOanCcsu3RYH_TCYwPcHUFPyC6FNY6-9qORIT-Ji4vd0SkSBrNSPRSxHSSlb_v0BGGRbnEQF85yuuE_whgxzAhDK_BcHfLgIEZzsMpjRKWKYPogs-jyvMI6qmUHoEk9PvGgPzwOT543C44831fR134D2qvDmIdDNaDwiegmZg9D1VYIQpzUuZXhMKzo31Fa7jmHvtCYjwjc7x6lunqV0ohcsMk0V6yDDhRj2SgFMS2dhI3NHRDdMG0zbzK2cGzmC75gvEj97ii9gswt--1xwphHjyi65yZ9aP2RZn1YrbVpyHkenskA2_egc_Gdxp-iv4apmdgHAqgLBqQ3m3GqiRjl-8Hd6s1HFjACUsDSbBByTME0xgZl0rkhVzuQV-iPju6WaUctYco39-_CnqEuQjukIZUCYXjfVyFu0-WL-e4GSL05YV4Aovvs9LoALJ9NCaq-8rM0ShsupkPAq0SRoxHTpCAyHDsQFgh6bpYf1eHNhn2h_XhU0ka25MjtpeksUB_oYq-nPBcikbe-jBbmGFEEa7RwutdBbV2CPcpRVHnlQoXyfo3pR5QBPLAKvBvHqVAgfBNZDDFRy00mPuDu8z0XHGf0Kkpc1w_e-K2BhhHprCFz4L13WzyXgRFZc4uqKFpGsLj02Ae8ubJDdt3pD4_YvKAbiZeDgmisIyrppQFWdWPeJQM3-cx6E7c574o_YwmpqMViBA8omYPpUcECVEhMmdPRvL2QYYSy2OkfxR_kXw9IOlqUUZ8CdSmGT8zPsA5-iUHa7Rh-fPvHDpuqTyFR5NmeZGyh7rooV-nkvDrC6fplgwO4XsvU7sLUtIZYaz6-2-BSW9WZ7x5jXycUviaxHNt5WDSJr7JlAxl7jIvRsd2UUAO_YlJ27rIrVBDq7rL4JEesRkKDe8RbxYGHkX2S0a_mYEiaqoZUbiTni6T6TbaeK-2jAhUOhmM2mC3t28yWGnlUf2MM96DKvIMF9t9f8Th8M58pUX1Pzutrez7L4hpM05a99YtvEQcgMK62JHDcLuIDz06nxbvXaXzLU9Tio-Ut7iN_OWvJmLg7xZoBnyX69f-tUmPpwdJD-DikZ3DqxgTXhJYYjJyjbjCmZcJQMeUDch5-CTDZylsVtyvS6p0wVbkPS153jQa4Fokeg-UOt-XpGevy0VGdlvSo6lo04p2kS9ktI1S_Ds0ZDh0VqxS4BbVO3P1-vY77GzpXg5S9wPN9WgpwwewB1wJsz7jVRSswCU7uNo5plHl4oPtGaBEbh8367rM6CuiVxvupQp-itdJ9rptKKhdasCGOymEVBTJiY2K6d85Kf_2f6B9Ba06LnVdLgq-hs5lhImxqq5B7jZwZexV1rXRKTwgvOSViOFkst7WBBXfLPrz8pz9B4ptZ6BXH9LKIK3OaKmAN27QESAF82UhQSq4xN9kSxurKXWb7qbG8Rf1tJjLVGunJQah2BAN9h0SMP1HI030NM6HH3fT5jx76mJiq5eeBc4ABH303GxPNKuL-eo9h7u-yj6mgT8dPjNB1zTlE7cJoNNOJV0pD-NWnQBijgP0sv6q0VrcUPfhAG_oj0cUETfOgOpF69x-NttxdBIn5KRsF-vMUCNVfX2VDB6t8xKu8DSTP1cvjWOZTE9OLTPcQCUsPBq1Iw2fl5sDFTUWTiProkxCy-YFNFZOoQPafa37t2G-fLC2yj9IzB_lZweS1GDf3pkLgLdNDxBrErCbUnugviyT9avfIsn6rVeg3mfx7S2LDkIAOS7spH3CFCD42uhUtM2G_euSMYs97a87crTlWMItFH_G9TYRi4MRwgzEfn2UPTiD37_xRY4Sh-ITO-6jtD42i0LQQQvlL9NUGNsXOzsy6kdecVWMieGHRkKaKpqcPXIaYXcQcaEVpKypo1HNttV7gMbtCHs_ndYVa_Y-uY-mg9d6RkzZ_ox1ZGA1KwMF_RJwQFqoJqFYuzmA0_jsoZiFbKQ'
async function digest(data){
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
 return Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')
}
// Only after unlocking the pinned package. No network or persistent writes.
async function applyLessonFix(key,files){
 const updates=JSON.parse(text(await decrypt(key,'yun-atlas/lesson-fix/v1/'+packageId,lessonFix)))
 const names=['cloud.js','collection.js','secure.js']
 if(updates.length!==names.length)throw Error()
 for(const [i,name] of names.entries()){
  const [start,end,insert,expected]=updates[i],base=files[name]
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<1||end<1||start+end>base.length)throw Error()
  const updated=await new Blob([base.subarray(0,start),bytes(insert),base.subarray(-end)]).arrayBuffer()
  if(await digest(updated)!==expected)throw Error()
  files[name]=new Uint8Array(updated)
 }
}
async function unpack(raw,meta,sealed){
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt'])
 const seed=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey'])
 const wrappingKey=await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:utf('yun-atlas'),info:utf('profile/v3')},seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 raw.fill(0)
 const paths=JSON.parse(text(await decrypt(key,'manifest',sealed[meta.manifest])))
 const files=Object.create(null)
 for(const [name,id] of Object.entries(paths))files[name]=await decrypt(key,name,sealed[id])
 if(lessonFix)await applyLessonFix(key,files)
 return {files,wrappingKey}
}
// The public page never requests an application or credentials from the network.
const packageId='ddd8ae8bacd001e004323b312930aefb3d8b6cdbfda7257b4145e3d2d697cce4'
const install=document.querySelector('#install'),picker=document.querySelector('#privateFile')
let payload,working=false,attempt=0,pending=false
function invalidate(){attempt++;working=false;pending=false;input.readOnly=false;notice.textContent=''}
function localPackage(data){
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open('yun-atlas/private-app',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('packages')
  r.onerror=()=>reject(r.error)
  r.onsuccess=()=>{
   const db=r.result
   try{
    const tx=db.transaction('packages',data?'readwrite':'readonly')
    const store=tx.objectStore('packages')
    const q=data?store.put(data,'current'):store.get('current')
    tx.oncomplete=()=>resolve(q.result)
    tx.onabort=()=>reject(tx.error)
   }catch(e){reject(e)}finally{db.close()}
  }
 })
}
async function checked(data){
 if(!(data instanceof ArrayBuffer)||data.byteLength>32*1024*1024)return null
 if(await digest(data)!==packageId)return null
 return JSON.parse(text(data))
}
async function load(){
 if(payload)return payload
 const saved=await localPackage().catch(()=>null)
 const data=await checked(saved)
 return payload??=data
}
install.onclick=()=>{if(!working)picker.click()}
picker.onchange=async()=>{
 const file=picker.files[0];picker.value=''
 if(!file||working||!active)return
 const id=++attempt
 working=true
 try{
  if(file.size>32*1024*1024)throw Error()
  const data=await file.arrayBuffer(),verified=await checked(data)
  if(!verified)throw Error()
  if(id!==attempt)return
  await localPackage(data)
  if(id!==attempt)return
  payload=verified
  install.hidden=true
  notice.textContent='本机已启用，请输入访问密码'
 }catch{
  if(id===attempt)notice.textContent='请选用本网站最新版 .yunapp 文件，并允许本机存储'
  return
 }finally{if(id===attempt)working=false}
 input.focus()
 if(pending&&input.value)unlock()
}
async function mount(files,id,wrappingKey){
 const url=URL.createObjectURL(new Blob([files['entry.js']],{type:'text/javascript'}))
 delete files['entry.js']
 try{
  const {default:start}=await import(url)
  if(id!==attempt)return
  window.atlasWrappingKey=wrappingKey
  try{await start({stage,gateStyle,gateTitle,collapse,current:()=>id===attempt,files})}
  finally{if(window.atlasWrappingKey===wrappingKey)delete window.atlasWrappingKey}
 }finally{URL.revokeObjectURL(url)}
}
async function unlock(){
 if(working||!active||composing||!stage.isConnected)return
 if(!input.value){notice.textContent='请输入访问密码';input.focus();return}
 if(!crypto.subtle){notice.textContent='请使用支持加密的浏览器和 HTTPS';return}
 const id=++attempt
 working=true;input.readOnly=true;notice.textContent='正在验证…'
 try{
  const seed=await crypto.subtle.importKey('raw',utf(input.value),'PBKDF2',false,['deriveKey'])
  const data=await load()
  if(id!==attempt)return
  if(!data){
   pending=true
   install.hidden=false
   notice.textContent='首次使用，请选择「个人数据库.yunapp」'
   return
  }
  install.hidden=true
  pending=false
  const {meta,sealed}=data
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(meta.salt),iterations:meta.rounds,hash:'SHA-256'},seed,{name:'AES-GCM',length:256},false,['decrypt'])
  let raw
  try{raw=await decrypt(key,'visitor',meta.wrap)}
  catch(err){
   if(err.name!=='OperationError')throw err
   if(id===attempt){input.value='';paint();notice.textContent='密码不正确，请重试';input.focus()}
   return
  }
  if(id!==attempt){raw.fill(0);return}
  const {files,wrappingKey}=await unpack(raw,meta,sealed)
  if(id!==attempt)return
  input.value='';notice.textContent='正在打开湖畔…'
  await mount(files,id,wrappingKey)
  payload=null
 }catch{
  if(id!==attempt)return
  payload=null
  if(!stage.isConnected){document.body.textContent='页面加载失败，请刷新后重试。';return}
  delete window.atlasWrappingKey;paint();notice.textContent='无法打开，请刷新后重试'
  input.focus()
 }finally{if(id===attempt){working=false;input.readOnly=false}}
}
handle.onclick=ev=>{if(ev.detail===0)unlock()}
document.getElementById('recover').onclick=()=>{
 invalidate();input.value='';paint()
 notice.textContent='请在本机用恢复密钥重设，随后重新发布。'
}
})()
