'use strict';
const Album=(()=>{
 // Decode sequentially. Only the small previews are drawn on a canvas.
 async function thumbnail(file){
  const url=URL.createObjectURL(file),img=new Image();
  try{
   img.src=url;await img.decode();
   const scale=Math.min(1,320/Math.max(img.naturalWidth,img.naturalHeight));
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
   if(!blob)throw Error();
   return blob;
  }finally{URL.revokeObjectURL(url);img.removeAttribute('src')}
 }
 async function rebuild(row){
  const files=Vault.photos(row);
  if(!files.length)return;
  row.thumbs=[];
  for(const file of files){
   // An unsupported codec should not block restoration of an older original.
   try{row.thumbs.push(await thumbnail(file))}catch{row.thumbs.push(null)}
  }
 }
 function editor(){
  const strip=$('photoStrip'),coverButton=$('setCover');
  let entries=[],cover,selected,drag;
  function clear(){
   resetDrag();
   entries.forEach(e=>URL.revokeObjectURL(e.url));
   entries=[];selected=cover=drag=null;
   strip.replaceChildren();$('album').hidden=true;
  }
  function add(files,thumbs,index){
   for(const [i,file] of files.entries()){
    const thumb=thumbs?.[i];
    entries.push({file,thumb,url:URL.createObjectURL(thumb||file)});
   }
   cover??=entries[index]||entries[0];
   selected=index===undefined?entries.at(-1):cover;
   render();
  }
  function apply(item){
   if(!entries.length)return;
   if(entries.length===1)item.image=entries[0].file;
   else{
    item.photos=entries.map(e=>e.file);
    item.cover=entries.indexOf(cover);
   }
   item.thumbs=entries.map(e=>e.thumb);
  }
  function select(entry,focus=false){
   selected=entry;
   const index=entries.indexOf(entry);
   [...strip.children].forEach((b,i)=>{
    b.setAttribute('aria-pressed',String(i===index));
    b.classList.toggle('cover',entries[i]===cover);
    b.setAttribute('aria-label','第 '+(i+1)+' 张'+(entries[i]===cover?'，封面':''));
   });
   coverButton.disabled=entry===cover;
   coverButton.textContent=entry===cover?'当前封面':'设为封面';
   $('earlier').disabled=index===0;
   $('later').disabled=index===entries.length-1;
   if(focus)strip.children[index].focus({preventScroll:true});
   reveal();
  }
  function reveal(){
   const target=strip.children[entries.indexOf(selected)];
   if(!target||!strip.clientWidth)return;
   if(target.offsetLeft<strip.scrollLeft)strip.scrollLeft=target.offsetLeft-4;
   else if(target.offsetLeft+target.offsetWidth>strip.scrollLeft+strip.clientWidth)
    strip.scrollLeft=target.offsetLeft+target.offsetWidth-strip.clientWidth+4;
  }
  new ResizeObserver(reveal).observe(strip);
  function render(focus=false){
   $('album').hidden=!entries.length;
   $('drop').hidden=!!entries.length;
   strip.replaceChildren();
   if(!entries.length)return;
   $('photoCount').textContent=entries.length+' / '+Vault.maxPhotos+' 张';
   $('appendPhoto').disabled=entries.length>=Vault.maxPhotos;
   for(const entry of entries){
    const b=document.createElement('button'),img=new Image();
    b.type='button';img.src=entry.url;img.alt='';img.draggable=false;
    b.append(img);b.title='点击选择，拖动排序';
    b.onclick=()=>select(entry);
    strip.append(b);
   }
   select(selected,focus);
  }
  function move(to){
   if(to<0||to>=entries.length)return;
   entries.splice(entries.indexOf(selected),1);
   entries.splice(to,0,selected);
   render(true);
  }
  $('earlier').onclick=()=>move(entries.indexOf(selected)-1);
  $('later').onclick=()=>move(entries.indexOf(selected)+1);
  coverButton.onclick=()=>{cover=selected;select(selected,true)};
  $('discard').onclick=()=>{
   const i=entries.indexOf(selected);
   URL.revokeObjectURL(selected.url);entries.splice(i,1);
   if(selected===cover)cover=entries[0];
   selected=entries[Math.min(i,entries.length-1)];
   render(true);
   if(!entries.length)$('drop').focus();
  };
  // Keep horizontal scrolling available for touch. On mobile use the move buttons.
  strip.onpointerdown=e=>{
   const b=e.target.closest('button');
   if(!b||b.disabled||e.button!==0||e.pointerType==='touch')return;
   drag={b,x:e.clientX,id:e.pointerId};
   b.setPointerCapture(e.pointerId);
  };
  function resetDrag(){
   if(!drag)return;
   drag.b.classList.remove('moving');drag.target?.classList.remove('target');
   cancelAnimationFrame(drag.frame);drag=null;
  }
  function locate(){
   const rect=strip.getBoundingClientRect(),x=drag.current;
   const delta=x<rect.left+18?-6:x>rect.right-18?6:0;
   if(delta)strip.scrollLeft+=delta;
   const px=Math.max(rect.left+6,Math.min(x,rect.right-6));
   const dist=b=>Math.abs(b.getBoundingClientRect().left+b.offsetWidth/2-px);
   drag.target?.classList.remove('target');
   drag.target=[...strip.children].reduce((a,b)=>dist(a)<dist(b)?a:b);
   drag.target.classList.add('target');
   if(delta)drag.frame=requestAnimationFrame(locate);
  }
  strip.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId||(!drag.target&&Math.abs(e.clientX-drag.x)<6))return;
   drag.b.classList.add('moving');drag.current=e.clientX;
   cancelAnimationFrame(drag.frame);locate();
  };
  strip.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const {target,b}=drag;resetDrag();
   if(!target)return;
   selected=entries[[...strip.children].indexOf(b)];
   move([...strip.children].indexOf(target));
  };
  strip.onlostpointercapture=strip.onpointercancel=resetDrag;
  function refresh(){
   if(entries.length){
    $('appendPhoto').disabled=entries.length>=Vault.maxPhotos;
    select(selected);
   }
  }
  return {clear,add,apply,refresh,get count(){return entries.length}};
 }
 function gallery(item,{el,btn,fileUrl,download}){
  const viewer=$('viewer'),photos=Vault.photos(item),many=photos.length>1;
  const wrap=el('div','','gallery'),main=new Image(),large=$('original');
  const bar=el('div','','galleryBar'),counter=el('small');
  const urls=new Map();
  let index=item.cover||0;
  const prev=btn('‹',()=>go(-1)),next=btn('›',()=>go(1));
  prev.setAttribute('aria-label','上一张');next.setAttribute('aria-label','下一张');
  function draw(){
   if(!urls.has(index))urls.set(index,fileUrl(photos[index]));
   main.alt=item.caption+' · 第 '+(index+1)+' 张';
   main.src=urls.get(index);
   counter.textContent=(index+1)+' / '+photos.length+(many&&index===(item.cover||0)?' · 封面':'');
   if(viewer.open){
    large.src=main.src;large.alt=main.alt;
    $('viewIndex').textContent=counter.textContent;
   }
  }
  function go(delta){index=(index+delta+photos.length)%photos.length;draw()}
  function swipe(node,openOnTap=false){
   let start;
   node.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    start={x:e.clientX,y:e.clientY,id:e.pointerId};node.setPointerCapture(e.pointerId);
   };
   node.onpointercancel=()=>start=null;
   node.onpointerup=e=>{
    if(!start||start.id!==e.pointerId)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
    if(many&&Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.3)go(dx>0?-1:1);
    else if(openOnTap&&Math.hypot(dx,dy)<8)expand();
   };
  }
  function keyboard(e){
   if(!many||!['ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();go(e.key==='ArrowLeft'?-1:1);
  }
  function expand(){
   $('prevPhoto').hidden=$('nextPhoto').hidden=!many;
   $('prevPhoto').onclick=()=>go(-1);$('nextPhoto').onclick=()=>go(1);
   $('downloadPhoto').onclick=()=>{
    const file=photos[index],ext=file.type.split('/')[1].replace('jpeg','jpg');
    download(file,'Yun-'+(index+1)+'.'+ext);
   };
   viewer.onkeydown=keyboard;swipe(large);
   viewer.showModal();draw();
  }
  main.draggable=false;main.tabIndex=0;swipe(main,true);
  main.setAttribute('role','button');main.title='查看原图';main.style.cursor='zoom-in';
  main.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();expand()}};
  wrap.onkeydown=keyboard;counter.setAttribute('aria-live','polite');
  prev.hidden=next.hidden=!many;
  bar.append(prev,counter,next,btn('查看原图',expand));
  wrap.append(main,bar);draw();return wrap;
 }
 const viewer=$('viewer');
 viewer.onclose=()=>{
  const img=$('original');img.removeAttribute('src');img.alt='';
  img.onpointerdown=img.onpointercancel=img.onpointerup=viewer.onkeydown=null;
  for(const id of ['prevPhoto','nextPhoto','downloadPhoto'])$(id).onclick=null;
 };
 function usage(rows){
  const meter=$('storage').querySelector('meter'),quota=$('quota');
  const originals=rows.flatMap(Vault.photos),docs=rows.filter(r=>r.attachment);
  const bytes=[...originals,...docs.map(r=>r.attachment)].reduce((n,f)=>n+f.size,0);
  function format(value){
   const i=Math.min(4,Math.max(0,Math.floor(Math.log2(value||1)/10)));
   return Number((value/1024**i).toFixed(2))+' '+['B','KiB','MiB','GiB','TiB'][i];
  }
  $('totals').textContent=rows.length+' 条记录 · '+originals.length+' 张图片 · '+docs.length+' 个文档';
  $('assetSize').textContent='原图和文档合计 '+format(bytes);
  meter.hidden=true;quota.textContent='此浏览器未提供可用空间估算。';
  navigator.storage?.estimate?.().then(({usage,quota:limit})=>{
   if(!(limit>0&&Number.isFinite(usage)))return;
   meter.value=Math.min(1,usage/limit);meter.hidden=false;
   quota.textContent='本站已用约 '+format(usage)+' · 预计还可用 '+format(Math.max(0,limit-usage));
  }).catch(()=>{});
 }
 return {editor,gallery,usage,thumbnail,rebuild};
})();
