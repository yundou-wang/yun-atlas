'use strict';
// App-specific backup. A length-prefixed JSON manifest followed by unique, hashed blobs.
const Vault=(()=>{
 const types=['image','file','link','ai','memo','word','phrase','sentence'];
 const images=['image/png','image/jpeg','image/webp','image/avif'];
 const docs=/\.(pdf|docx?|xlsx?|pptx?|md|txt|csv)$/i;
 const limit=20*1024*1024;
 const fields=['uid','kind','caption','link','memo','category','model','prompt','translation','phrases','usage','related','fileName'];
 const encoder=new TextEncoder();
 const version='yun-space-1',albumVersion='yun-space-2',maxPhotos=20;
 const photos=row=>row.photos??(row.image?[row.image]:[]);
 const check=(ok,msg='备份格式不正确或文件不完整。')=>{if(!ok)throw Error(msg)};
 function linkOK(s){
  if(!s)return true;
  try{return /^https?:\/\//i.test(s)&&!!new URL(s).hostname}catch{return false}
 }
 function validate(item){
  check(item&&typeof item==='object'&&types.includes(item.kind));
  check(typeof item.uid==='string'&&/^[a-f0-9-]{36}$/.test(item.uid));
  check(typeof item.caption==='string'&&item.caption.trim()&&item.caption.length<=2000);
  const out={};
  for(const key of fields)if(item[key]!=null){
   check(typeof item[key]==='string'&&item[key].length<=10000);out[key]=item[key];
  }
  check(linkOK(out.link),'包含无效来源网址。');
  check(Array.isArray(item.tags)&&item.tags.length<=8&&item.tags.every(t=>typeof t==='string'&&t.length<=20));
  out.tags=[...item.tags];out.liked=!!item.liked;out.mastered=!!item.mastered;
  if(typeof item.independent==='boolean'&&['word','phrase','sentence'].includes(item.kind))
   out.independent=item.independent;
  function asset(ref){
   const {hash,size,type}=ref||{};
   check(typeof hash==='string'&&/^[0-9a-f]{64}$/.test(hash)&&Number.isInteger(size)&&size>0&&size<=limit);
   if(out.kind==='file')check(out.fileName&&docs.test(out.fileName)&&!/[\\/\x00-\x1F]/.test(out.fileName)&&type==='application/octet-stream');
   else check(images.includes(type)&&['image','ai'].includes(out.kind));
   return {hash,size,type};
  }
  if(item.assets!==undefined){
   check(!item.asset&&['image','ai'].includes(out.kind)&&Array.isArray(item.assets)&&item.assets.length>=2&&item.assets.length<=maxPhotos,'图片组无效。');
   check(Number.isInteger(item.cover)&&item.cover>=0&&item.cover<item.assets.length,'封面位置无效。');
   out.assets=item.assets.map(asset);
   out.cover=item.cover;
  }else if(item.asset)out.asset=asset(item.asset);
  else check(item.kind!=='file','文档附件缺失。');
  return out;
 }
 async function digest(buffer){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',buffer));
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
 }
 async function pack(rows,restoreFile){
  const blobs=new Map(),items=[],damaged=new Map();
  let sourceHash;
  for(const row of rows){
   const files=row.attachment?[row.attachment]:photos(row),refs=[];
   for(const file of files){
    const bytes=await file.arrayBuffer(),hash=await digest(bytes);
    // Some WebKit versions persist the whole backing file for a sliced Blob.
    // Allow repair only when those bytes match the exact verified source backup.
    if(bytes.byteLength!==file.size){
     const warning='附件大小异常，备份已停止。请重新导入原始 .yun 备份。';
     check(restoreFile&&bytes.byteLength===restoreFile.size,warning);
     sourceHash??=await digest(await restoreFile.arrayBuffer());
     check(hash===sourceHash,warning);
     damaged.set(row.uid,sourceHash);
    }
    blobs.set(hash,file);
    refs.push({hash,size:file.size,type:row.attachment?'application/octet-stream':file.type});
   }
   items.push(validate({...row,asset:refs.length===1?refs[0]:undefined,assets:refs.length>1?refs:undefined}));
  }
  // A v1 reader must reject a multi-photo backup instead of silently losing images.
  const format=items.some(row=>row.assets)?albumVersion:version;
  return {meta:{version:format,created:new Date().toISOString(),items},blobs,damaged};
 }
 function validateMeta(m){
  check([version,albumVersion].includes(m?.version)&&Array.isArray(m.items));
  const ids=new Set(),assets=new Map();
  m.items=m.items.map(validate);
  for(const row of m.items){
   check(!ids.has(row.uid));ids.add(row.uid);
   check(!row.assets||m.version===albumVersion);
   for(const {hash,size} of row.assets||(row.asset?[row.asset]:[])){
    check(!assets.has(hash)||assets.get(hash)===size);
    assets.set(hash,size);
   }
  }
  return assets;
 }
 function exportFile({meta,blobs}){
  const data=encoder.encode(JSON.stringify(meta));
  check(data.length<=32*1024*1024,'索引超过 32 MB，请先减少条目。');
  const header=new DataView(new ArrayBuffer(4));header.setUint32(0,data.length);
  return new Blob([header,data,...blobs.values()],{type:'application/octet-stream'});
 }
 async function unpack(file){
  check(file.size>=5);
  const n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0);
  check(n<=32*1024*1024&&n<=file.size-4);
  const meta=JSON.parse(await file.slice(4,n+4).text()),blobs=new Map();
  let offset=n+4;
  for(const [hash,size] of validateMeta(meta)){
   const bytes=await file.slice(offset,offset+size).arrayBuffer();offset+=size;
   check(bytes.byteLength===size&&await digest(bytes)===hash,'附件校验失败，未导入。');
   blobs.set(hash,new Blob([bytes]));
  }
  check(offset===file.size);
  return {meta,blobs};
 }
 function mergePlan(local,incoming){
  const known=new Map(local.meta.items.map(r=>[r.uid,r]));
  const additions=[],repairs=[];let duplicate=0,conflict=0;
  for(const item of incoming.meta.items){
   const current=known.get(item.uid);
   if(current){
    if(JSON.stringify(current)===JSON.stringify(item)){duplicate++;continue}
    const metadata=r=>JSON.stringify(r,(key,val)=>key==='hash'?undefined:val);
    const broken=local.damaged?.get(item.uid);
    const refs=r=>r.assets||[r.asset];
    if(!broken||metadata(current)!==metadata(item)||refs(current).some((ref,i)=>ref.hash!==broken&&ref.hash!==refs(item)[i].hash)){
     conflict++;continue;
    }
   }
   const {asset,assets,...row}=item;
   function original(ref){
    const binary=incoming.blobs.get(ref.hash);
    check(binary?.size===ref.size);
    return new Blob([binary],{type:ref.type});
   }
   if(assets)row.photos=assets.map(original);
   else if(asset)row[row.kind==='file'?'attachment':'image']=original(asset);
   if(current)repairs.push(row);else additions.push(row);
  }
  return {additions,repairs,duplicate,conflict};
 }
 async function base64(blob){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);
   reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);
  });
 }
 // Never put credentials in request URLs or exported snapshots.
 async function connect(repo,token,signal){
  check(/^github_pat_[a-zA-Z0-9_]+$/.test(token),'请使用只授权目标私有库的精细权限令牌。');
  check(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(repo),'仓库名称无效。');
  async function api(path,{put,raw,missing}={}){
   const headers={Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':path.includes('/contents/')?'application/vnd.github.object+json':'application/vnd.github+json'};
   if(put)headers['Content-Type']='application/json';
   const request=new AbortController(),stop=()=>request.abort();
   signal.throwIfAborted();
   signal.addEventListener('abort',stop,{once:true});
   const timer=setTimeout(stop,90000);
   try{
    const r=await fetch('https://api.github.com'+path,{method:put?'PUT':'GET',headers,signal:request.signal,redirect:'error',
     credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',body:put?JSON.stringify(put):undefined});
    if(missing&&r.status===404)return null;
    if(!r.ok)throw Object.assign(Error(({401:'令牌无效或过期。',403:'无权限或请求额度不足。请检查目标库的 Contents 权限。',404:'未找到私有库或备份，请检查仓库名称和授权。',409:'仓库已有新版本，请重新读取后再操作。',422:'GitHub 未接受本次写入，请重新连接后重试。'})[r.status]||'GitHub 请求失败，请稍后重试。'),{status:r.status});
    return await (raw?r.blob():r.json());
   }finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
  }
  const owner=await api('/user');
  const root='/repos/'+encodeURIComponent(owner.login)+'/'+repo;
  const initial=await api(root);
  async function verify(){
   const info=await api(root);
   check(info.id===initial.id&&info.private===true&&info.owner.id===owner.id&&!info.fork&&!info.archived,'仅允许连接自己名下、未归档的独立私有库。');
  }
  await verify();
  const dir=root+'/contents/yun-space/',index=dir+'latest.json';
  const info=()=>api(index,{missing:true});
  // Use the very same byte and SHA-256 checks for manual backup and restore.
  async function verifiedAsset(hash,size,message){
   const file=await api(dir+'assets/'+hash+'.bin',{raw:true});
   const bytes=await file.arrayBuffer();
   check(bytes.byteLength===size&&await digest(bytes)===hash,message);
   return bytes;
  }
  async function uploadAsset(path,blob){
   await verify();
   await api(path,{put:{message:'Store attachment',content:await base64(blob)}});
  }
  await api(root+'/contents');
  return {
   name:initial.full_name,id:initial.id,
   async pull(progress){
    await verify();
    const file=await api(index,{raw:true,missing:true});
    check(file,'这个仓库还没有备份。');
    check(file.size<=32*1024*1024);
    const meta=JSON.parse(await file.text()),blobs=new Map();
    const files=validateMeta(meta);
    for(const [hash,size] of files){
     progress('校验附件 '+(blobs.size+1)+' / '+files.size);
     const bytes=await verifiedAsset(hash,size,'云端附件校验失败，未导入。');
     blobs.set(hash,new Blob([bytes]));
    }
    return {meta,blobs};
   },
   async snapshot({meta,blobs},progress,baseline,manual=false){
    await verify();
    const prev=await info();
    let same=false;
    const conflict=()=>{throw Object.assign(Error('云端版本已变化，已暂停。请先从私有库导入并核对，再手动备份。'),{status:409})};
    if(prev){
     check(prev.sha&&prev.size<=32*1024*1024,'云端清单异常，已暂停。');
     const file=await api(index,{raw:true});
     const other=JSON.parse(await file.text());
     validateMeta(other);
     if((await info())?.sha!==prev.sha)conflict();
     const local=new Map(meta.items.map(row=>[row.uid,JSON.stringify(row)]));
     const includes=other.items.every(row=>local.get(row.uid)===JSON.stringify(row));
     same=includes&&local.size===other.items.length;
     if(!manual&&!same&&prev.sha!==baseline&&(baseline||!includes))conflict();
    }else if(baseline&&!manual)conflict();
    if(!meta.items.length&&!prev)return {sha:null};
    if(manual&&!same&&!confirm('用本机 '+meta.items.length+' 条记录更新 '+initial.full_name+' 的最新备份？不会自动合并云端修改，旧版本保留在提交历史中。'))return null;
    const manifest=new Blob([JSON.stringify(meta)]);
    check(manifest.size<=32*1024*1024,'索引过大，请先使用本地备份。');
    let i=0;
    const listing=blobs.size?await api(dir+'assets',{missing:true}):null;
    const entries=Array.isArray(listing)?listing:(listing?.entries||[]);
    const listed=new Map(entries.map(e=>[e.name,e]));
    for(const [hash,b] of blobs){
     progress('检查附件 '+(++i)+' / '+blobs.size);
     const name=hash+'.bin',path=dir+'assets/'+name;
     const existing=listed.get(name)||(entries?.length>=1000?await api(path,{missing:true}):null);
     if(existing){
      const gitBlob=new Blob(['blob '+b.size+'\0',b]);
      const bytes=await crypto.subtle.digest('SHA-1',await gitBlob.arrayBuffer());
      const oid=Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
      check(existing.size===b.size&&existing.sha===oid,'云端附件与本地不符，已暂停。');
      continue;
     }
     progress('上传附件 '+i+' / '+blobs.size);
     await uploadAsset(path,b);
     await verifiedAsset(hash,b.size,'上传后附件校验失败，未更新备份清单。');
    }
    await verify();
    if((await info())?.sha!==prev?.sha)conflict();
    if(same)return {sha:prev.sha};
    const result=await api(index,{put:{message:'Save collection snapshot',content:await base64(manifest),sha:prev?.sha}});
    check(result.content?.sha&&(await info())?.sha===result.content.sha,'未能确认新备份，请检查私有库。');
    return {sha:result.content.sha};
   },
   async push({meta,blobs},progress){
    check(meta.items.length,'没有可备份的内容。');
    await verify();
    const prev=await info();
    const manifest=new Blob([JSON.stringify(meta)]);
    check(manifest.size<=32*1024*1024,'索引过大，请先使用本地备份。');
    if(!confirm('将 '+meta.items.length+' 条记录和 '+blobs.size+' 个附件上传到私有库 '+initial.full_name+'。'+
     (prev?'将更新最新备份，不会自动合并另一台设备的数据。请确认已先导入需要保留的内容。':'')+'提交历史会保留旧内容。继续吗？'))return false;
    let i=0;
    for(const [hash,b] of blobs){
     progress('备份并校验附件 '+(++i)+' / '+blobs.size);
     const path=dir+'assets/'+hash+'.bin';
     const existing=await api(path,{missing:true});
     if(!existing)await uploadAsset(path,b);
     await verifiedAsset(hash,b.size,'云端附件与本地不符，备份已停止。未更新备份清单，请保留本地原件。');
    }
    await verify();
    const result=await api(index,{put:{message:'Save collection snapshot',content:await base64(manifest),sha:prev?.sha}});
    check(result.content?.sha&&(await info())?.sha===result.content.sha,'未能确认新备份，请检查私有库。');
    return true;
   }
  };
 }
 return {types,images,docs,limit,maxPhotos,photos,linkOK,pack,unpack,mergePlan,exportFile,connect};
})();
