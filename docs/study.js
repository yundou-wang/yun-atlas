'use strict';
// The room uses the existing English records. No example records are created.
function initStudy(read,show){
 const room=$('study'),home=document.querySelector('main'),field=$('words');
 const back=$('returnLake'),pages=$('wordPages'),status=$('studyStatus');
 let words=[],page=0,generation=0,opened=false;
 function layout(){
  if(!opened)return;
  const w=field.clientWidth,h=field.clientHeight;
  const cols=Math.max(1,Math.floor(w/58)),rows=Math.max(1,Math.floor(h/58));
  const limit=cols*rows,last=Math.max(0,Math.ceil(words.length/limit)-1);
  page=Math.min(page,last);
  pages.hidden=!last;
  pages.querySelector('span').textContent=(page+1)+' / '+(last+1);
  $('wordPrev').disabled=!page;$('wordNext').disabled=page===last;
  const entries=words.length?words.slice(page*limit,(page+1)*limit):[null];
  const cells=positions(cols,rows,entries.length);
  const old=document.activeElement?.dataset.uid;
  const fragment=document.createDocumentFragment();
  entries.forEach((entry,i)=>{
   const b=document.createElement('button'),tag=document.createElement('span');
   const [x,y]=cells[i];
   b.className='studyDot'+(entry?'':' first');
   b.dataset.uid=entry?.uid||'new';
   b.setAttribute('aria-haspopup','dialog');
   tag.textContent=entry?.caption||'添加第一个单词';
   b.append(tag);
   b.style.left=x*100+'%';b.style.top=y*100+'%';b.style.setProperty('--delay',-(i%17)*.73+'s');
   b.onclick=()=>show(entry?.uid||'new');
   b.onfocus=b.onpointerenter=()=>{
    tag.style.removeProperty('--shift');
    const rect=tag.getBoundingClientRect();
    tag.style.setProperty('--shift',Math.max(12-rect.left,Math.min(0,innerWidth-12-rect.right))+'px');
   };
   fragment.append(b);
  });
  field.replaceChildren(fragment);
  if(old)Array.from(field.children).find(b=>b.dataset.uid===old)?.focus({preventScroll:true});
 }
 // Spread the first entries across open sky and water, then fill free cells without overlap.
 function positions(cols,rows,count){
  const cells=[];
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
   const k=j*cols+i;
   cells.push([(i+.5+.10*Math.sin(k*7))/cols,(j+.5+.10*Math.cos(k*5))/rows,Math.sin(37*k+1)]);
  }
  const first=[[.44,.34],[.77,.61],[.19,.70],[.64,.11],[.9,.31],[.39,.86],[.12,.17],[.55,.58]];
  const out=[];
  for(const [x,y] of first.slice(0,count)){
   const dist=([a,b])=>(x-a)**2+(y-b)**2;
   let best=0;
   for(let i=1;i<cells.length;i++)if(dist(cells[i])<dist(cells[best]))best=i;
   out.push(cells.splice(best,1)[0]);
  }
  return out.concat(cells.sort((a,b)=>a[2]-b[2]));
 }
 async function refresh(){
  if(!opened)return;
  const ticket=++generation;
  status.hidden=true;
  try{
   const next=await read();
   if(ticket!==generation)return;
   words=next;layout();
  }catch{
   if(ticket!==generation)return;
   status.textContent='暂时无法读取英语记录，请检查浏览器存储权限。';status.hidden=false;
  }
 }
 function route(){
  const enter=location.hash==='#study';
  if(enter===opened)return;
  if($('library').open)$('library').close();
  if($('panel').open)$('panel').close();
  opened=enter;
  document.body.classList.toggle('in-study',enter);
  home.inert=enter;room.inert=!enter;
  document.title=enter?'YUN · 湖畔学习室':'YUN · 湖畔';
  if(enter){
   room.focus({preventScroll:true});page=0;refresh();
  }else{
   generation++;words=[];field.replaceChildren();pages.hidden=status.hidden=true;
   $('englishPoint').focus({preventScroll:true});
  }
 }
 function leave(){
  if(history.state?.fromLake)history.back();
  else{history.replaceState(null,'',location.pathname+location.search);route()}
 }
 $('englishPoint').onclick=()=>{history.pushState({fromLake:true},'','#study');route()};
 back.onclick=leave;
 $('wordBook').onclick=()=>show();
 $('newWord').onclick=()=>show('new');
 $('wordPrev').onclick=()=>{page--;layout()};
 $('wordNext').onclick=()=>{page++;layout()};
 document.addEventListener('keydown',e=>{
  if(opened&&e.key==='Escape'&&!e.repeat&&!$('library').open){e.preventDefault();leave()}
 });
 window.addEventListener('hashchange',route);
 window.addEventListener('popstate',route);
 window.addEventListener('focus',()=>{if(!$('library').open)refresh()});
 new ResizeObserver(layout).observe(field);
 route();
 return refresh;
}
