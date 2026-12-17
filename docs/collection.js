'use strict';
{
 const lib=$('library'),form=$('edit'),detail=$('detail');
 let db,records=[],urls=[];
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
  const img=new Image();img.alt='';urls.push(img.src=URL.createObjectURL(blob));return img;
 }
 function panel(name,title){
  clear();$('error').textContent='';$('libTitle').textContent=title;
  for(const id of ['browse','edit','detail'])$(id).hidden=name!==id;
  lib.scrollTop=0;
 }
 function read(item){
  panel('detail',item.caption);
  const back=el('button','← 返回'),remove=el('button','删除');
  back.onclick=browse;
  remove.onclick=async()=>{
   if(!confirm('确定删除这条收藏？'))return;
   try{await tx('delete',item.id);await reload()}catch{error()}
  };
  detail.replaceChildren(back,remove);
  if(item.image)detail.append(picture(item.image));
  if(item.memo)detail.append(el('p',item.memo));
  if(item.link&&/^https?:\/\//i.test(item.link)){
   const a=el('a','打开原链接 ↗');a.href=item.link;a.target='_blank';a.rel='noopener noreferrer';detail.append(el('br',''),a);
  }
 }
 function browse(){
  panel('browse','我的收藏');
  const list=$('items');list.replaceChildren();
  const key=$('find').value.trim().toLowerCase();
  for(const record of records){
   if(![record.caption,record.memo,record.link].join(' ').toLowerCase().includes(key))continue;
   const b=el('button',record.caption);
   if(record.image)b.prepend(picture(record.image));
   b.onclick=()=>read(record);list.append(b);
  }
  if(!list.childElementCount)list.append(el('p',key?'没有匹配的收藏':'从一张图片、一条链接或一句笔记开始。'));
 }
 async function reload(){records=(await tx('getAll')).reverse();browse()}
 $('point').onclick=async()=>{
  if(preview!==null)stop();
  $('find').value='';lib.showModal();browse();
  try{db??=await openDB();await reload()}catch{error()}
 };
 lib.onclose=()=>{form.reset();clear();records=[];detail.replaceChildren();$('items').replaceChildren()};
 $('find').oninput=browse;
 $('add').onclick=()=>{form.reset();panel('edit','新建收藏');form.elements.caption.focus()};
 $('cancel').onclick=browse;
 form.onsubmit=async e=>{
  e.preventDefault();
  const data=new FormData(form),caption=data.get('caption').trim(),image=$('photo').files[0];
  if(!caption){$('error').textContent='请填写标题。';return}
  if(image&&(!/^image\/(jpeg|png|webp|avif)$/.test(image.type)||image.size>20*1024*1024)){
   $('error').textContent='请使用 20 MB 以内的 JPG、PNG、WebP 或 AVIF 图片。';return;
  }
  const button=form.querySelector('.solid');button.disabled=true;
  try{
   await tx('add',{caption,memo:data.get('memo'),link:data.get('link'),image});
   form.reset();$('find').value='';await reload();
  }catch{error()}finally{button.disabled=false}
 };
}
