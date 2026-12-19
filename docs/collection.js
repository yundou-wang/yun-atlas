'use strict';
{
 const lib=$('library'),pane=lib.querySelector('.pane'),form=$('edit'),f=form.elements;
 const album=Album.editor();
 const detail=$('detail'),newtag=$('newtag'),drop=$('drop');
 const labels={image:'图片',link:'链接',file:'文件',memo:'笔记',ai:'AI 作品',word:'单词',phrase:'短语',sentence:'句子'};
 const mainTypes=['image','link','file','memo','ai'],langTypes=['word','phrase','sentence'];
 const isEnglish=r=>langTypes.includes(r.kind);
 let database,session=0,controller,busy=false;
 let records=[],urls=[],tags=[],file,editing,detailOrigin;
 let refreshPending=false,refreshId=0;
 let page='browse',english=false,filter='all',kind='image';
 function el(tag,text='',cls=''){const n=document.createElement(tag);n.textContent=text;n.className=cls;return n}
 function btn(text,action,cls=''){
  const b=el('button',text,cls);b.type='button';b.onclick=action;return b;
 }
 function error(msg){
  $('error').textContent=msg;$('error').scrollIntoView({block:'nearest'});
 }
 function message(msg){
  $('message').textContent=msg;
  if(msg)$('message').scrollIntoView({block:'nearest'});
 }
 function openDB(){
  return database??=new Promise((resolve,reject)=>{
   const req=indexedDB.open(demo?'yun-word-preview-five-v2':'yun-atlas-lakeside-v1',1);
   req.onupgradeneeded=()=>{
    const store=req.result.createObjectStore('items',{keyPath:'id',autoIncrement:true});
    if(demo)for(const row of demoRows())store.add(row);
   };
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  }).catch(e=>{database=null;throw e});
 }
 // Only read when an entry is highlighted. Never treat a dangling link as a relationship.
 const portals=$('portals');
 async function checkLinks(){
  if(lib.open)return;
  const active=session;
  try{
   const db=await openDB();
   const rows=await new Promise((resolve,reject)=>{
    const req=db.transaction('items','readonly').objectStore('items').getAll();
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
   });
   if(active!==session)return;
   const ids=new Set(rows.filter(r=>r.uid&&!isEnglish(r)).map(r=>r.uid));
   portals.classList.toggle('linked',rows.some(r=>isEnglish(r)&&ids.has(r.related)));
  }catch{portals.classList.remove('linked')}
 }
 portals.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')checkLinks()});
 portals.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))checkLinks()});
 // Read and mutate in one transaction, including duplicate checks across tabs.
 async function transact(work){
  const db=await openDB();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('items','readwrite'),store=tx.objectStore('items'),read=store.getAll();
   let result;
   read.onsuccess=()=>{
    try{
     for(const r of read.result){
      if(!r.uid){
       r.uid=crypto.randomUUID();r.tags??=[];
       r.kind=r.image?'image':r.link?'link':'memo';store.put(r);
      }
     }
     result=work?.(store,read.result);
    }catch(e){tx.abort();reject(e)}
   };
   tx.oncomplete=()=>{
    resolve(result??read.result.reverse());
    if(work)cloud?.changed();
   };
   tx.onabort=()=>reject(tx.error||Error('保存失败，请检查浏览器存储空间。'));
  });
 }
 function clear(){
  if($('viewer').open)$('viewer').close();
  urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
  $('items').replaceChildren();detail.replaceChildren();
 }
 function fileUrl(blob){const url=URL.createObjectURL(blob);urls.push(url);return url}
 function picture(blob){
  const img=new Image();img.alt='';img.loading='lazy';img.src=fileUrl(blob);return img;
 }
 function setBusy(v){
  busy=v;
  lib.querySelectorAll('button:not(.close),input,textarea,select').forEach(b=>{
   if(v&&!b.disabled){b.disabled=true;b.dataset.busy='1'}
   if(!v&&b.dataset.busy){b.disabled=false;delete b.dataset.busy}
  });
  if(!v&&page==='edit')album.refresh();
  if(!v&&refreshPending)refreshLibrary();
 }
 // Re-read committed rows on notifications, including in manual/offline mode.
 // Never replace a live editor, its draft, or an open photo viewer.
 async function refreshLibrary(){
  refreshPending=false;
  if(!lib.open)return;
  if(busy){refreshPending=true;return}
  const active=session,id=++refreshId;
  try{
   const data=await transact();
   if(active!==session||id!==refreshId||!lib.open)return;
   if(busy){refreshPending=true;return}
   const changed=data.length!==records.length||data.some((row,i)=>{
    const old=records[i];
    return ['id','uid','revision','liked','mastered','related','independent'].some(k=>old[k]!==row[k]);
   });
   if(changed)records=data;
   if(page==='manage')Album.usage(data);
   if(page==='browse'&&changed){
    const position=$('items').scrollTop;
    render();
    $('items').scrollTop=position;
   }
  }catch{
   if(active===session&&id===refreshId&&lib.open)error('无法刷新本机记录，请重新打开收藏。');
  }
 }
 addEventListener('focus',refreshLibrary);
 addEventListener('pageshow',e=>{if(e.persisted)refreshLibrary()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshLibrary()});
 async function run(fn){
  if(busy)return;
  const active=session;
  setBusy(true);$('error').textContent='';message('');
  try{await fn(()=>active===session&&lib.open)}
  catch(e){
   if(active!==session||!lib.open)return;
   message('');
   if(e.name==='QuotaExceededError')return error('浏览器可用空间不足，请备份后释放空间再试。');
   error(e instanceof SyntaxError?'无法识别备份文件。':e instanceof TypeError?'操作失败，请检查网络或文件格式。':e instanceof DOMException?'浏览器未能完成操作，请检查存储权限及剩余空间。':e.message);
  }finally{if(active===session)setBusy(false)}
 }
 function panel(name,title){
  page=name;detailOrigin=null;clear();English.stop();message('');$('error').textContent='';
  $('libTitle').textContent=title;
  for(const id of ['browse','edit','detail','manage','auth'])$(id).hidden=id!==name;
  $('syncWords').hidden=!english||name!=='browse';
  $('actions').hidden=name!=='edit';$('back').hidden=name==='browse';$('manager').hidden=!!demo||name!=='browse';
  $('secret').value='';if(name==='auth')$('autoCloud').checked=false;lib.scrollTop=pane.scrollTop=0;
 }
 function download(blob,name){
  const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 function speech(text,lang='en-US',label=''){
  const b=btn(label,()=>English.speak(text,lang),'speak');
  b.insertAdjacentHTML('afterbegin',path(English.voice));b.setAttribute('aria-label','朗读'+label);return b;
 }
 function update(item,field,done){
  run(async alive=>{
   const value=await transact((store,rows)=>{
    const row=rows.find(x=>x.uid===item.uid);if(!row)throw Error('记录已删除，请重新打开空间。');
    if(field==='independent'){
     if(row.id!==item.id||GitHubLesson.isDot(row)!==GitHubLesson.isDot(item))
      throw Error('白点设置已在其他页面更改，请重新打开详情。');
     row.independent=!GitHubLesson.isDot(row);
     row.revision=crypto.randomUUID();
    }else row[field]=!row[field];
    store.put(row);return row;
   });
   if(alive()){
    const current=records.find(r=>r.uid===item.uid);
    if(current)Object.assign(current,value);
    done(value[field]);
   }
  });
 }
 function showDetail(item,origin){
  panel('detail',isEnglish(item)?labels[item.kind]+'详情':'收藏详情');
  detailOrigin=origin;
  detail.append(el('h3',item.caption));
  if(isEnglish(item)){
   const group=el('div','','tools');
   group.append(speech(item.caption,'en-GB','英音'),speech(item.caption,'en-US','美音'));
   detail.append(group);
  }
  if(Vault.photos(item).length)detail.append(Album.gallery(item,{el,btn,fileUrl,download}));
  if(item.attachment)detail.append(btn('下载 '+item.fileName,()=>download(item.attachment,item.fileName),'solid'));
  for(const [key,name] of [['translation','中文释义'],['phrases','重点表达'],['usage',item.kind==='sentence'?'语法与用法':'例句与用法'],['category','文件分类'],['model','模型'],['prompt','提示词'],['memo','笔记']]){
   if(item[key])detail.append(el('h4',name),el('p',item[key]));
  }
  if(item.tags.length)detail.append(el('p',item.tags.map(t=>'#'+t).join('　 ')));
  if(item.link&&Vault.linkOK(item.link)){
   const a=el('a','打开原链接 ↗');a.href=item.link;a.target='_blank';a.rel='noopener noreferrer';detail.append(a);
  }
  const related=isEnglish(item)&&records.find(r=>r.uid===item.related&&!isEnglish(r));
  if(related)detail.append(btn('关联收藏 · '+related.caption,()=>showDetail(related,item)));
  const controls=el('div','','tools');
  if(isEnglish(item))controls.append(btn(item.mastered?'重新复习':'标记已掌握',()=>update(item,'mastered',finishDetail)));
  if(isEnglish(item))controls.append(btn(GitHubLesson.isDot(item)?'收起独立白点':'设为独立白点',
   ()=>update(item,'independent',finishDetail)));
  controls.append(btn('编辑',()=>{
   if(detailOrigin)switchSpace(false);
   editor(item);
  }),btn('删除',()=>{
   if(!confirm('确定删除这条记录？已导出的备份不受影响。'))return;
   run(async alive=>{
    await transact((store,rows)=>{
     const current=rows.find(r=>r.uid===item.uid);
     if(!current||current.id!==item.id||current.revision!==item.revision)
      throw Error('这条记录已在其他页面更改或删除，未执行删除。请返回列表重新查看。');
     store.delete(item.id);
     for(const r of rows)if(r.related===item.uid){r.related='';r.revision=crypto.randomUUID();store.put(r)}
    });
    const data=await transact();if(alive()){records=data;finishDetail()}
   });
  }));
  detail.append(controls);$('back').focus({preventScroll:true});
 }
 function card(item){
  const box=el('div','','card'),open=btn('',()=>showDetail(item),'entry');open.title=item.caption;
  if(isEnglish(item)){
   open.append(el('b',item.caption),el('small',item.translation||'待补充翻译'));
   const kindText=el('small',item.mastered?'已掌握':labels[item.kind],'langKind');
   box.append(open,kindText,speech(item.caption));return box;
  }
  const type=item.kind==='file'?item.fileName.split('.').pop().toUpperCase():labels[item.kind];
  const photos=Vault.photos(item),cover=item.cover||0;
  const tile=photos.length?picture(item.thumbs?.[cover]||photos[cover]):el('span',type,'tile '+item.kind);
  if(photos.length>1)box.append(el('small',photos.length+' 张','albumCount'));
  open.append(tile,document.createTextNode(item.caption));
  const like=btn('',()=>update(item,'liked',v=>like.setAttribute('aria-pressed',String(v))),'like');
  like.setAttribute('aria-label','喜欢 '+item.caption);
  like.setAttribute('aria-pressed',String(!!item.liked));
  like.innerHTML=path('M12 21 3.6 12.4C-2 5.7 6.6-1 12 5.8 17.4-1 26 5.7 20.4 12.4Z');
  box.append(open,like);return box;
 }
 function render(){
  clear();
  const list=$('items'),key=$('find').value.trim().toLowerCase();
  list.scrollTop=0;list.classList.toggle('language',english);
  for(const b of $('filters').children)b.setAttribute('aria-pressed',String(filter===b.dataset.kind));
  const matching=records.filter(r=>{
   if(isEnglish(r)!==english)return false;
   if(filter==='dots'){if(!GitHubLesson.isDot(r))return false}
   else if(filter==='review'){if(r.mastered)return false}
   else if(filter!=='all'&&filter!==r.kind&&!(filter==='image'?Vault.photos(r).length:['link','memo'].includes(filter)&&r[filter]))return false;
   return !key||[r.caption,r.memo,r.link,r.translation,r.phrases,r.usage,r.category,r.fileName,r.model,r.prompt,...r.tags].join(' ').toLowerCase().includes(key);
  });
  if(!matching.length){
   list.append(el('p',key?'没有匹配的记录':filter==='review'?'暂无待复习的内容':filter!=='all'?'这个分类还没有内容':english?'从一个单词、一段短语或一句英文开始。':'从一张图片、一条链接或一份文件开始。'));return;
  }
  let i=0;
  function batch(){
   const end=Math.min(matching.length,i+60);
   for(;i<end;i++)list.append(card(matching[i]));
   if(i<matching.length){
    const more=btn('显示更多',()=>{more.remove();batch()},'more');list.append(more);
   }
  }
  batch();
 }
 function kinds(container,values,current,handler){
  container.replaceChildren();
  for(const v of values){
   const b=btn(labels[v]||(v==='review'?'复习':v==='dots'?'白点':'全部'),()=>handler(v));
   b.dataset.kind=v;b.setAttribute('aria-pressed',String(v===current));container.append(b);
  }
 }
 function browse(){
  panel('browse',english?'英语学习':'我的收藏');
  $('find').placeholder=english?'搜索英文或中文':'搜索标题、标签或笔记';
  $('add').textContent=english?'＋ 新增英语':'＋ 新建收藏';
  kinds($('filters'),english?['dots','all',...langTypes,'review']:['all',...mainTypes],filter,v=>{filter=v;render()});
  render();
 }
 function switchSpace(to){english=to;filter=to?'dots':'all';$('find').value='';browse()}
 let directEntry=false;
 function finishDetail(){
  if(directEntry)lib.close();
  else browse();
 }
 function openSpace(toEnglish,target){
  directEntry=!!target;
  session++;controller=new AbortController();switchSpace(toEnglish);lib.showModal();
  portals.classList.remove('linked');
  const active=session;
  run(async alive=>{
   const data=await transact();if(!alive())return;
   records=data;
   if(target==='new')editor();
   else if(target){
    const entry=records.find(r=>r.uid===target&&isEnglish(r));
    if(entry)showDetail(entry);
    else{render();error('此条目已被删除。')}
   }else render();
  }).then(()=>{
   if(active===session&&lib.open&&page==='edit'&&innerWidth>730)f.caption.focus({preventScroll:true});
  });
 }
 $('point').onclick=()=>openSpace(false);
 // Each lesson is installed once. Keep the original flag so deleted words stay deleted.
 const lessons=[['yun.words.initial.v1',demoRows],['yun.words.github.v1',GitHubLesson.rows],
  ['yun.words.github.menu.v1',GitHubLesson.menuRows]];
 async function studyData(){
  if(demo)return transact();
  let pending;
  try{pending=lessons.filter(([key])=>!localStorage.getItem(key))}catch{return transact()}
  if(!pending.length)return transact();
  const result=await transact((store,rows)=>{
   const name=r=>r.caption.trim().replace(/\s+/g,' ').toLowerCase();
   const names=new Set(rows.filter(isEnglish).map(name));
   const ids=new Set(rows.map(r=>r.uid));
   for(const [,entries] of pending)for(const row of entries()){
    if(names.has(name(row))||ids.has(row.uid))continue;
    names.add(name(row));ids.add(row.uid);
    store.add(row);rows.push(row);
   }
   return rows.reverse();
  });
  try{for(const [key] of pending)localStorage.setItem(key,'1')}catch{}
  return result;
 }
 const refreshStudy=initStudy(async()=>{
  const data=await studyData();
  return data.filter(isEnglish).map(({uid,caption,kind,translation,tags,usage,independent})=>({uid,caption,kind,translation,tags,usage,independent}));
 },target=>openSpace(true,target));
 $('find').oninput=render;
 lib.onclose=()=>{
  session++;controller?.abort();cloud?.close();detailOrigin=null;setBusy(false);English.stop();clear();resetForm();
  $('secret').value='';$('repository').value='yun-database';$('connected').textContent='';$('find').value='';records=[];f.related.replaceChildren();
  directEntry=false;refreshStudy();
  if(portals.matches(':hover')||portals.querySelector(':focus-visible'))checkLinks();
 };
 function resetForm(){
  form.reset();editing=null;file=null;album.clear();
  tags=[];renderTags();
 }
 $('add').onclick=()=>editor();
 $('back').onclick=$('cancel').onclick=()=>{
  if(detailOrigin){showDetail(detailOrigin);return}
  if(page==='auth'){manage();return}
  if(directEntry){lib.close();return}
  resetForm();browse();$('add').focus({preventScroll:true});
 };
 function editor(item){
  resetForm();editing=item;
  panel('edit',item?'编辑记录':english?'新增英语':'新建收藏');
  f.related.replaceChildren(new Option('无',''));
  for(const r of records)if(!isEnglish(r))f.related.add(new Option(r.caption,r.uid));
  if(item){
   for(const k of ['caption','link','memo','model','prompt','category','translation','usage','related','phrases'])
    f[k].value=item[k]||'';
   f.source.value=item.link||'';f.note.value=item.memo||'';
   tags=[...item.tags];renderTags();file=item.attachment;
  }
  setType(item?.kind||(labels[filter]?filter:english?'word':'image'));
  if(item&&Vault.photos(item).length)album.add(Vault.photos(item),item.thumbs,item.cover||0);
  if(innerWidth>730)f.caption.focus({preventScroll:true});
 }
 function setType(value){
  English.stop();
  if(!editing&&((file&&value!=='file')||(album.count&&!['image','ai'].includes(value)))){
   if(!confirm('切换后将移除当前附件，继续吗？'))return;
   file=null;album.clear();
  }
  form.scrollTop=0;kind=value;
  kinds($('types'),english?langTypes:mainTypes,kind,setType);
  $('types').hidden=!!editing;
  for(const block of form.querySelectorAll('[data-for]')){
   const allowed=block.dataset.for.split(' ');
   block.hidden=!(allowed.includes(kind)||(english&&allowed.includes('english')));
   for(const control of block.querySelectorAll('input,textarea,select'))control.disabled=block.hidden;
   if(block.tagName==='DETAILS')block.open=english&&!!(f.note.value||f.source.value);
  }
  $('analyze').hidden=$('sounds').hidden=!english;
  $('titleLine').querySelector('label').textContent=english?(kind==='sentence'?'英文原文':'英文'+labels[kind]):'标题';
  f.caption.placeholder=english?'输入或粘贴英文'+labels[kind]:kind==='file'?'上传后自动使用文件名，可修改':'给这份灵感起个名字';
  f.link.required=kind==='link';
  $('usage').textContent=kind==='sentence'?'语法与用法':'双语例句与用法';
  $('meaning').textContent=kind==='word'?'词性与释义':'中文翻译';
  $('save').textContent=editing?'保存更改':english||kind==='file'?'保存'+labels[kind]:'保存收藏';
  $('files').hidden=!['file','image','ai'].includes(kind);
  const doc=kind==='file';
  $('photo').multiple=!doc;
  $('photo').accept=doc?'.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.md,.txt,.csv':Vault.images.join(',');
  drop.querySelector('strong').textContent=doc?'选择文件或拖到这里':'点击上传或拖入图片';
  drop.querySelector('small').textContent=doc?'PDF、Word、PPT、Excel、Markdown、TXT、CSV · 20 MB 内':'可多选或粘贴 · 最多 20 张 · 每张 20 MB 内';
  showFile();
 }
 function renderTags(){
  $('tags').replaceChildren();
  tags.forEach((label,i)=>{
   const b=el('button',label);b.type='button';b.setAttribute('aria-label','移除标签 '+label);
   b.insertAdjacentHTML('beforeend',path('M6 6l12 12M6 18 18 6'));
   b.onclick=()=>{tags.splice(i,1);renderTags()};
   $('tags').append(b);
  });
  newtag.hidden=tags.length>=8;
 }
 function commitTag(){
  const label=newtag.value.trim();
  if(!label)return;
  if(!tags.includes(label)&&tags.length<8)tags.push(label);
  newtag.value='';renderTags();
 }
 newtag.onkeydown=e=>{
  if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commitTag()}
 };
 newtag.onblur=commitTag;
 function showFile(){
  $('picked').hidden=!file;drop.hidden=!!file||!!album.count;
  $('picked').querySelector('span').textContent=file?.name||editing?.fileName||'';
 }
 function choose(list){
  const files=Array.from(list);
  $('photo').value='';
  if(!files.length||busy||page!=='edit'||$('files').hidden)return;
  $('error').textContent='';
  const doc=kind==='file';
  if(doc&&files.length>1)return error('每条文件收藏只能添加一份文档。');
  if(!doc&&album.count+files.length>Vault.maxPhotos)
   return error('每条最多 20 张，还能添加 '+(Vault.maxPhotos-album.count)+' 张。本批未添加。');
  for(const next of files){
   if(next.size>Vault.limit||!next.size)return error(next.name+' 须非空且不超过 20 MB。本批未添加。');
   if(doc){
    if(!Vault.docs.test(next.name)||/[\\/\x00-\x1f]/.test(next.name))return error('请使用列表内的文档格式。');
   }else if(!Vault.images.includes(next.type))return error('请使用 JPG、PNG、WebP 或 AVIF 图片。本批未添加。');
  }
  run(async alive=>{
   if(doc){file=files[0];showFile()}
   else{
    const thumbs=[];
    for(const next of files){
     $('message').textContent='正在准备图片 '+(thumbs.length+1)+' / '+files.length;
     try{thumbs.push(await Album.thumbnail(next))}
     catch{throw Error('无法读取 '+next.name+'，本批未添加，请检查图片。')}
     if(!alive())return;
    }
    message('');album.add(files,thumbs);
   }
   if(!f.caption.value.trim())f.caption.value=files[0].name.replace(/\.[^.]+$/,'');
  });
 }
 drop.onclick=$('appendPhoto').onclick=()=>$('photo').click();
 $('photo').onchange=()=>choose($('photo').files);
 const zone=$('files');
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('hover')};
 zone.ondragleave=()=>zone.classList.remove('hover');
 zone.ondrop=e=>{e.preventDefault();zone.ondragleave();choose(e.dataTransfer.files)};
 $('removePhoto').onclick=()=>{file=null;showFile()};
 document.addEventListener('paste',e=>{
  if(lib.open&&page==='edit'&&!busy&&!$('files').hidden&&e.clipboardData?.files.length){
   e.preventDefault();choose(e.clipboardData.files);
  }
 });
 for(const b of $('sounds').children){
  b.insertAdjacentHTML('afterbegin',path(English.voice));b.onclick=()=>English.speak(f.caption.value,b.dataset.lang);
 }
 $('analyze').onclick=()=>English.analyze(form,kind);
 // The edit snapshot stays independent of the list refreshed by other tabs.
 // Merge only fields actually edited here, inside the same IndexedDB write.
 function mergeEdit(base,draft,current){
  if(!current||current.id!==base.id||current.kind!==base.kind)
   throw Error('原记录已被删除或替换，未保存。当前草稿已保留，请先复制需要的内容。');
  const merged={...current,revision:crypto.randomUUID()};
  const fields={caption:'标题',link:'链接',tags:'标签',memo:'笔记',category:'文件分类',
   prompt:'提示词',model:'模型',translation:'中文释义',usage:'用法',phrases:'重点表达',related:'关联收藏'};
  const conflict=name=>{throw Error('其他页面也修改了「'+name+'」，未覆盖最新记录。草稿仍在，请复制改动后返回列表重新编辑。')};
  for(const [key,name] of Object.entries(fields)){
   if(!(key in draft))continue;
   const value=row=>JSON.stringify(row[key]??'');
   if(value(draft)===value(base))continue;
   if(value(current)!==value(base)&&value(current)!==value(draft))conflict(name);
   merged[key]=draft[key];
  }
  // File references are stable between the editor and its base snapshot.
  // Treat photos, order, cover and thumbnails as a single unit.
  const photos=Vault.photos(draft),originals=Vault.photos(base);
  const mediaChanged=draft.attachment!==base.attachment||photos.length!==originals.length||
   photos.some((blob,i)=>blob!==originals[i])||(draft.cover??0)!==(base.cover??0);
  if(mediaChanged){
   if(current.revision!==base.revision)conflict('记录或附件');
   for(const k of ['attachment','fileName','image','photos','cover','thumbs']){
    if(k in draft)merged[k]=draft[k];else delete merged[k];
   }
  }
  return merged;
 }
 form.onsubmit=e=>{
  e.preventDefault();commitTag();
  const caption=f.caption.value.trim(),link=(english?f.source:f.link).value.trim();
  if(!caption)return error('请填写标题或英文原文。');
  if(!Vault.linkOK(link))return error('请输入以 https:// 或 http:// 开头的网址。');
  if(kind==='file'&&!file)return error('请先添加文件。');
  if(kind==='image'&&!album.count)return error('请先添加图片，或切换到链接或笔记。');
  const item={uid:editing?.uid||crypto.randomUUID(),kind,caption,link,tags:[...tags],memo:(english?f.note:f.memo).value};
  if(kind==='file'){
   item.attachment=file;item.fileName=file.name||editing?.fileName;item.category=f.category.value;
  }else if(kind==='image'||kind==='ai')album.apply(item);
  if(kind==='ai'){item.model=f.model.value;item.prompt=f.prompt.value}
  if(english){
   item.translation=f.translation.value;item.usage=f.usage.value;item.related=f.related.value;
   if(kind!=='word')item.phrases=f.phrases.value;
  }
  const previous=editing;
  run(async alive=>{
   if(item.thumbs?.some(t=>!t))await Album.rebuild(item);
   if(!alive())return;
   await transact((store,rows)=>{
    const next=previous?mergeEdit(previous,item,rows.find(r=>r.uid===item.uid)):item;
    if(next.related&&next.related!==previous?.related&&!rows.some(r=>r.uid===next.related&&!isEnglish(r)))
     throw Error('关联收藏已被删除，请重新选择或取消关联。');
    if(previous)store.put(next);else store.add(next);
   });
   const data=await transact();if(!alive())return;
   records=data;resetForm();
   if(directEntry){lib.close();return}
   switchSpace(english);
   if(english&&!GitHubLesson.isDot(records.find(r=>r.uid===item.uid)||item)){filter=kind;render()}
   $('add').focus({preventScroll:true});
  });
 };
 let cloudView={label:'尚未连接',state:'off'};
 function drawCloud(view){
  cloudView=view;
  const {remote,auto,label,state,last}=view;
  $('cloudTitle').textContent=auto?'自动备份 · 已开启':remote?'手动备份':'云端备份';
  $('connected').textContent=remote?'已连接 '+remote.name:auto?'yundou-wang/yun-database':state==='busy'?'正在断开…':'尚未连接';
  $('connect').textContent=remote||auto?'断开连接':'连接 GitHub';
  $('cloudBox').dataset.state=state;
  $('remoteOps').hidden=!remote;
  $('pushData').hidden=state==='busy';
  $('cloudStatus').textContent=remote||auto||state==='error'?label:'连接后可选择自动备份';
  $('cloudTime').textContent=last?'上次核对 '+new Date(last).toLocaleString('zh-CN',{hour12:false}):'';
  $('cloudRetry').hidden=!auto||!['error','pending'].includes(state);
  $('pushData').textContent=auto?'立即备份':'备份到私有库';
  $('saveNotice').textContent=auto?({ok:'已同步',busy:'同步中',error:'同步异常',pending:'待备份'}[state]||'本机已保存'):'保存在此浏览器';
 }
 const cloud=demo?null:createCloud(()=>transact(),drawCloud,refreshLibrary);
 function manage(){
  panel('manage','数据管理');
  Album.usage(records);
  drawCloud(cloudView);
 }
 $('syncWords').onclick=()=>run(async alive=>{
  const rows=await studyData();if(!alive())return;
  const packet=WordFile.build(rows);
  const blob=new Blob([JSON.stringify(packet,null,2)],{type:'application/octet-stream'});
  if(blob.size>8*1024*1024)throw Error('单词文件超过 8 MB，已停止。');
  download(blob,'湖畔单词-'+new Date().toISOString().replace(/[^0-9]/g,'').slice(0,14)+'.yunwords');
  message('已生成 '+packet.words.length+' 个单词。请在安装了「湖畔单词同步」的 Mac 上打开下载的 .yunwords 文件，确认后才会备份到 GitHub 并更新 Obsidian。');
 });
 $('manager').onclick=()=>manage();
 $('connect').onclick=()=>{
  if(cloud.remote||cloud.auto)run(async()=>cloud.disconnect());else panel('auth','连接 GitHub');
 };
 $('cloudRetry').onclick=()=>cloud.sync();
 $('authForm').onsubmit=e=>{
  e.preventDefault();
  const token=$('secret').value.trim();$('secret').value='';
  run(async alive=>{
   message('正在验证私有仓库…');
   if(token&&$('repository').value.trim().toLowerCase()==='yun-words')throw Error('单词专用库不接收完整备份。请在英语列表使用「同步单词」。');
   await cloud.connect($('repository').value.trim(),token,$('autoCloud').checked,controller.signal);
   if(alive())manage();
  });
 };
 function backup(action){
  if(action==='cloud'&&cloud.auto){cloud.sync(true);return}
  run(async alive=>{
   message('正在核对记录和附件…');
   const data=await transact(),packed=await Vault.pack(data);
   if(!alive())return;
   records=data;
   if(action==='cloud'){
    if(await cloud.remote.push(packed,t=>{if(alive())message(t)})&&alive())message('备份成功，GitHub 已确认 '+data.length+' 条记录。');
    else if(alive())message('已取消。');
   }else if(action==='export'){
    download(Vault.exportFile(packed),'Yun-'+new Date().toISOString().slice(0,10)+'.yun');
    message('已生成本地备份，请确认下载完成。');
   }else{
    const ids=new Set(data.map(i=>i.uid));
    const broken=data.filter(i=>i.related&&!ids.has(i.related)).length;
    message('校验完成，'+ids.size+' 条记录，'+packed.blobs.size+' 个独立附件，'+broken+' 个失效关联。');
   }
  });
 }
 function restore(file){
  run(async alive=>{
   message('正在读取并校验备份…');
   const incoming=file?await Vault.unpack(file):await cloud.remote.pull(t=>{if(alive())message(t)});
   const before=await transact(),local=await Vault.pack(before,file);
   if(!alive())return;
   const {additions,repairs,duplicate,conflict}=Vault.mergePlan(local,incoming);
   const pending=[...additions,...repairs];
   const summary='新增 '+additions.length+' 条，重复 '+duplicate+' 条，冲突 '+conflict+' 条。重复和冲突项保留本机版本。';
   if(!pending.length)return message(summary);
   const fix=repairs.length?'另有 '+repairs.length+' 条附件读取异常，将用已验证的原始备份修复。':'';
   if(!confirm(summary+fix+'\n'+pending.slice(0,4).map(x=>x.caption.slice(0,40)).join('\n')+'\n确认导入？'))return message('已取消，数据未更改。');
   for(const row of pending){
    await Album.rebuild(row);
    if(!alive())return;
   }
   const added=await transact((store,rows)=>{
    const existing=new Set(rows.map(r=>r.uid));
    const fresh=additions.filter(r=>!existing.has(r.uid));
    for(const r of fresh)store.add(r);
    for(const r of repairs){
     const old=rows.find(v=>v.uid===r.uid);
     const prior=before.find(v=>v.uid===r.uid);
     if(!old||old.kind!==r.kind||old.id!==prior.id||old.revision!==prior.revision)throw Error('记录已变化，请重新检查。');
     const {photos,image,attachment,thumbs}=r;
     store.put({...old,photos,image,attachment,thumbs,revision:crypto.randomUUID()});
    }
    return fresh.length;
   });
   const data=await transact();if(!alive())return;
   records=data;manage();message('已导入 '+added+' 条，'+(repairs.length?'已修复 '+repairs.length+' 条附件，':'')+'原有记录已保留。');
  });
 }
 $('exportData').onclick=()=>backup('export');
 $('verifyData').onclick=()=>backup('verify');
 $('pushData').onclick=()=>backup('cloud');
 $('pullData').onclick=()=>restore();
 $('importData').onclick=()=>$('restoreFile').click();
 $('restoreFile').onchange=e=>{const file=e.target.files[0];e.target.value='';if(file)restore(file)};
 lib.onpointermove=e=>{
  if(reduced.matches||e.pointerType==='touch')return;
  const r=lib.getBoundingClientRect();lib.style.setProperty('--ray',Math.round(100*(e.clientX-r.left)/r.width)+'%');
 };
}
