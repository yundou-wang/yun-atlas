'use strict';
// A browser profile gets its own non-exportable key. Trust is scoped to this
// origin, not to a URL path. No credentials are included in collection exports.
function createCloud(readRows,render,onLibraryChange){
 const key='yun-atlas/cloud-v1',bus=typeof BroadcastChannel==='function'?new BroadcastChannel(key):null;
 let dbPromise,remote,abort,profile,timer,attempt=0,revision=0,epoch=0,running=false,queued=false;
 let label='尚未连接',state='off',last=0;
 function show(text=label,mode=state){
  label=text;state=mode;
  render({remote,label,state,last,auto:!!profile});
 }
 function db(){
  return dbPromise??=new Promise((resolve,reject)=>{
   const req=indexedDB.open(key,1);
   req.onupgradeneeded=()=>req.result.createObjectStore('config');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>resolve(req.result);
  }).catch(e=>{dbPromise=null;throw e});
 }
 async function config(edit){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction('config',edit?'readwrite':'readonly');
   const store=tx.objectStore('config'),get=store.get('active');
   let value;
   get.onsuccess=()=>{
    value=get.result;
    if(!edit)return;
    const next=edit(value);
    if(next===undefined)return;
    if(next===null)store.delete('active');else store.put(next,'active');
    value=next;
   };
   tx.oncomplete=()=>resolve(value);
   tx.onabort=()=>reject(tx.error||Error('连接设置未能保存。'));
  });
 }
 const algo=p=>({name:'AES-GCM',iv:p.iv,additionalData:new TextEncoder().encode([location.origin,p.name,p.id,p.uuid].join('|'))});
 async function remember(client,token){
  const p={name:client.name,id:client.id,uuid:crypto.randomUUID(),iv:crypto.getRandomValues(new Uint8Array(12))};
  p.key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  p.data=await crypto.subtle.encrypt(algo(p),p.key,new TextEncoder().encode(token));
  return p;
 }
 function reset(){
  ++epoch;clearTimeout(timer);abort?.abort();remote=null;profile=null;last=attempt=0;queued=false;
  abort=new AbortController();
 }
 async function connect(repo,token,auto,signal){
  if(auto&&(!navigator.locks||!bus))throw Error('此浏览器无法协调多个标签页，请使用手动连接。');
  const session=epoch,ctrl=new AbortController();
  const cancel=()=>ctrl.abort();
  signal.addEventListener('abort',cancel,{once:true});
  try{
   const client=await Vault.connect(repo,token,ctrl.signal);
   if(auto&&!(client.name==='yundou-wang/yun-database'&&client.id===1500859352))throw Error('自动备份只允许连接 yundou-wang/yun-database。');
   const p=auto?await remember(client,token):null;
   if(signal.aborted||epoch!==session)return;
   if(p){
    const stored=await config(old=>old?undefined:p);
    if(stored.uuid!==p.uuid)throw Error('已有自动备份连接，请先断开原连接。');
   }
   reset();abort=ctrl;profile=p;remote=client;
   if(p){bus.postMessage('settings');schedule(0)}
   else show('手动备份 · 关闭收藏空间后断开','manual');
  }finally{signal.removeEventListener('abort',cancel)}
 }
 async function restore(){
  reset();
  const session=epoch;
  try{
   const saved=await config();
   if(session!==epoch)return;
   if(!saved){show('尚未连接','off');return}
   profile=saved;last=saved.last||0;
   schedule(0);
  }catch{if(epoch===session)show('无法读取本机的连接设置','error')}
 }
 async function disconnect(){
  const p=profile;
  reset();
  const session=epoch;
  if(p){
   show('正在清除本机授权…','busy');
   try{await config(old=>old?.uuid===p.uuid?null:undefined)}
   catch{await restore();throw Error('未能清除本机授权，请重试。')}
   bus?.postMessage('settings');
  }
  if(session===epoch)show('尚未连接','off');
 }
 function schedule(delay=1600){
  if(!profile)return;
  clearTimeout(timer);
  if(!navigator.onLine){show('离线 · 联网后自动补传','pending');return}
  show('待备份','pending');
  timer=setTimeout(()=>sync(),delay);
 }
 async function sync(manual=false){
  if(!profile)return;
  if(running){if(!manual)queued=true;return}
  clearTimeout(timer);
  const session=epoch,signal=abort.signal,start=revision,p=profile;
  const current=()=>session===epoch;
  const progress=text=>{if(current())show(text,'busy')};
  running=true;
  try{
   progress(remote?'正在检查备份…':'正在恢复连接…');
   await navigator.locks.request(key,{signal},async()=>{
    const saved=await config();
    if(!current())return;
    if(saved?.uuid!==p.uuid){await restore();return}
    if(!remote){
     const bytes=await crypto.subtle.decrypt(algo(saved),saved.key,saved.data);
     const client=await Vault.connect('yun-database',new TextDecoder().decode(bytes),signal);
     if(!current())return;
     if(client.name!=='yundou-wang/yun-database'||client.id!==1500859352||client.id!==saved.id||client.name!==saved.name)
      throw Error('账号或私有库不匹配，已停止。');
     remote=client;
    }
    progress('正在核对本地数据…');
    const packed=await Vault.pack(await readRows());
    if(!current())return;
    if(!packed.meta.items.length&&saved.sha&&!manual){
     show('本机为空，已保留云端版本。可导入或手动确认清空。','error');return;
    }
    const result=await remote.snapshot(packed,progress,saved.sha,manual);
    if(!current())return;
    if(!result){show('已取消 · 尚未同步','pending');return}
    const time=Date.now();
    const updated=await config(old=>old?.uuid===p.uuid?{...old,sha:result.sha,last:time}:undefined);
    if(!current())return;
    if(updated?.uuid!==p.uuid){await restore();return}
    last=time;attempt=0;
    if(revision===start)show(result.sha?'已同步':'暂无可备份的内容','ok');
    else queued=true;
   });
  }catch(e){
   if(!current())return;
   if(!navigator.onLine){show('离线 · 联网后自动补传','pending');return}
   if(e.status===401)remote=null;
   const retry=e instanceof TypeError||e.name==='AbortError'||e.status===429||e.status>=500;
   if(retry){
    const delay=Math.min(300,5*2**Math.min(6,attempt++));
    show(navigator.onLine?'同步失败 · '+delay+' 秒后重试':'离线 · 联网后自动补传','pending');
    if(navigator.onLine)timer=setTimeout(()=>sync(),delay*1000);
   }else show(e.status===401?'授权失效，请断开后重新连接':e.name==='OperationError'?'无法解锁，请断开后重新连接':e.message||'自动备份失败，请重试','error');
  }finally{
   running=false;
   if(queued){queued=false;schedule()}
  }
 }
 function changed(){
  revision++;
  if(profile)schedule();
  bus?.postMessage('change');
 }
 if(bus)bus.onmessage=e=>{
  if(e.data==='settings')restore();
  if(e.data==='change'){
   if(profile){revision++;schedule(2600)}
   onLibraryChange();
  }
 };
 addEventListener('online',()=>schedule(100));
 addEventListener('offline',()=>schedule());
 addEventListener('pageshow',e=>{if(e.persisted)restore()});
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&profile&&!running&&state==='pending')schedule(100);
 });
 restore();
 return {connect,disconnect,changed,sync,close(){if(!profile&&remote)disconnect()},get remote(){return remote},get auto(){return !!profile}};
}
