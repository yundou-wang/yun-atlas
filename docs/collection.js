'use strict';
{
 const lib=$('library'),form=$('edit'),detail=$('detail');
 const pane=lib.querySelector('.pane'), newtag=$('newtag'), drop=$('drop');
 let db,records=[],urls=[],tags=[],file,preview,kind='all',session=0;
 function openDB(){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open('yun-atlas-lakeside-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('items',{keyPath:'id',autoIncrement:true});
   req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
 }
 function tx(op,arg){
  return new Promise((resolve,reject)=>{
   const t=db.transaction('items',op==='getAll'?'readonly':'readwrite');
   const shop=t.objectStore('items'),r=op==='getAll'?shop.getAll():shop[op](arg);
   t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(t.error);
  });
 }
 function error(){ $('error').textContent='浏览器存储不可用或空间不足，请检查设置后重试。' }
 function clear(){urls.forEach(u=>URL.revokeObjectURL(u));urls=[]}
 function el(tag,text){const n=document.createElement(tag);n.textContent=text;return n}
 function picture(blob){
  const img=new Image();img.alt='';img.loading='lazy';urls.push(img.src=URL.createObjectURL(blob));return img;
 }
 function panel(name,title){
  clear();$('error').textContent='';$('libTitle').textContent=title;
  for(const id of ['browse','edit','detail'])$(id).hidden=name!==id;
  $('actions').hidden=name!=='edit';$('back').hidden=name==='browse';
  pane.scrollTop=lib.scrollTop=0;
 }
 function read(item){
  panel('detail','收藏详情');
  detail.replaceChildren(el('h3',item.caption));
  if(item.image)detail.append(picture(item.image));
  if(item.memo)detail.append(el('p',item.memo));
  if(item.tags?.length)detail.append(el('p',item.tags.map(t=>'#'+t).join('　')));
  if(item.link&&/^https?:\/\//i.test(item.link)){
   const a=el('a','打开原链接 ↗');a.href=item.link;a.target='_blank';a.rel='noopener noreferrer';detail.append(a);
  }
  const remove=el('button','删除收藏');
  remove.onclick=async()=>{
   if(!confirm('确定删除这条收藏？'))return;
   const active=session;
   try{
    await tx('delete',item.id);
    if(active===session){records=records.filter(r=>r.id!==item.id);browse()}
   }catch{error()}
  };
  detail.append(remove);$('back').focus({preventScroll:true});
 }
 // Read the current row first so that a deleted item cannot reappear from another tab.
 function toggleLike(item,b){
  b.disabled=true;
  const t=db.transaction('items','readwrite'),store=t.objectStore('items'),req=store.get(item.id);
  req.onsuccess=()=>{
   if(req.result)store.put({...req.result,liked:!req.result.liked});
  };
  t.oncomplete=()=>{
   b.disabled=false;
   if(!req.result){b.closest('.card')?.remove();return}
   item.liked=!req.result.liked;b.setAttribute('aria-pressed',String(item.liked));
  };
  t.onabort=()=>{b.disabled=false;error()};
 }
 function renderItems(){
  clear();
  const list=$('items');list.replaceChildren();
  const key=$('find').value.trim().toLowerCase();
  for(const b of $('filters').children)b.setAttribute('aria-pressed',String(kind===b.dataset.kind));
  for(const item of records){
   if(kind!=='all'&&!item[kind])continue;
   if(![item.caption,item.memo,item.link,...(item.tags||[])].join(' ').toLowerCase().includes(key))continue;
   const card=el('div',''),open=el('button',item.caption),like=el('button','');
   card.className='card';open.className='entry';open.title=item.caption;
   open.prepend(item.image?picture(item.image):el('span',item.link?'↗ 链接':'笔记'));
   open.onclick=()=>read(item);
   like.className='like';like.setAttribute('aria-label','喜欢 '+item.caption);
   like.setAttribute('aria-pressed',String(!!item.liked));
   like.innerHTML=path('M12 21 3.6 12.4C-2 5.7 6.6-1 12 5.8 17.4-1 26 5.7 20.4 12.4Z');
   like.onclick=()=>toggleLike(item,like);
   card.append(open,like);list.append(card);
  }
  if(!list.childElementCount)list.append(el('p',records.length?'没有匹配的收藏':'从一张图片、一条链接或一句笔记开始。'));
 }
 function browse(){
  panel('browse','我的收藏');detail.replaceChildren();renderItems();
 }
 function resetFilters(){kind='all';$('find').value=''}
 $('find').oninput=renderItems;
 $('filters').onclick=e=>{
  if(e.target.dataset.kind){kind=e.target.dataset.kind;renderItems()}
 };
 $('point').onclick=async()=>{
  const active=++session;
  resetFilters();browse();lib.showModal();
  try{
   db??=await openDB();
   const data=await tx('getAll');
   if(session!==active)return;
   records=data.reverse();
   if(!$('browse').hidden)renderItems();
  }catch{error()}
 };
 function resetForm(){
  form.reset();choose();tags=[];renderTags();
 }
 lib.onclose=()=>{
  session++;resetForm();clear();records=[];detail.replaceChildren();$('items').replaceChildren();
 };
 $('add').onclick=()=>{
  resetForm();panel('edit','新建收藏');
  if(innerWidth>730)form.elements.caption.focus({preventScroll:true});
 };
 $('back').onclick=$('cancel').onclick=()=>{resetForm();browse();$('add').focus({preventScroll:true})};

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
 function choose(image){
  if(image&&(!/^image\/(jpeg|png|webp|avif)$/.test(image.type)||image.size>20*1024*1024)){
   $('error').textContent='请使用 20 MB 以内的 JPG、PNG、WebP 或 AVIF 图片。';return;
  }
  $('error').textContent='';$('photo').value='';
  if(preview)URL.revokeObjectURL(preview);
  file=image;preview=null;drop.hidden=!!file;$('picked').hidden=!file;
  const img=$('picked').querySelector('img');
  if(file)img.src=preview=URL.createObjectURL(file);
  else img.removeAttribute('src');
 }
 drop.onclick=()=>$('photo').click();
 $('photo').onchange=()=>{if($('photo').files.length)choose($('photo').files[0])};
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('hover')};
 drop.ondragleave=()=>drop.classList.remove('hover');
 drop.ondrop=e=>{
  e.preventDefault();drop.classList.remove('hover');
  if(e.dataTransfer.files.length)choose(e.dataTransfer.files[0]);
 };
 $('removePhoto').onclick=()=>choose();
 document.addEventListener('paste',e=>{
  if(lib.open&&!form.hidden&&e.clipboardData?.files.length){
   e.preventDefault();choose(e.clipboardData.files[0]);
  }
 });
 form.onsubmit=async e=>{
  e.preventDefault();
  if($('save').disabled)return;
  commitTag();
  const data=new FormData(form),caption=data.get('caption').trim();
  if(!caption){$('error').textContent='请填写标题。';return}
  const active=session,item={caption,memo:data.get('memo'),link:data.get('link'),image:file,tags:[...tags]};
  $('save').disabled=true;
  try{
   db??=await openDB();
   item.id=await tx('add',item);
   if(active!==session)return;
   records.unshift(item);resetForm();resetFilters();browse();$('add').focus({preventScroll:true});
  }catch{error()}finally{$('save').disabled=false}
 };
 lib.onpointermove=e=>{
  if(reduced.matches||e.pointerType==='touch')return;
  const r=lib.getBoundingClientRect();
  lib.style.setProperty('--ray',Math.round(100*(e.clientX-r.left)/r.width)+'%');
 };
}
