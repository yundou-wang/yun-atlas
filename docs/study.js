'use strict';
// Share the lake's solar weights, including the overnight transition back to dawn.
function initStudyLight(){
 const room=$('study'),views=$('studyViews');
 const layers=phases.map((name,i)=>{
  const img=new Image();
  img.alt='';img.className='studyLake';
  img.fetchPriority=location.hash==='#study'&&weights[i]>0?'high':'low';
  img.onload=()=>paintViews(weights);
  img.src='assets/study-'+name+'.webp';
  views.append(img);
  return img;
 });
 // A partial WebP can report its width before a single frame can be painted.
 const ready=img=>img.complete&&img.naturalWidth>0;
 function paintViews(w){
  const available=w.map((v,i)=>ready(layers[i])?v:0);
  // Keep the last loaded scene visible while a preset is still downloading.
  if(available.some(Boolean))blendPhotos(layers,available);
  else if(layers.every(img=>!img.style.opacity)){
   const first=layers.find(ready);
   if(first)first.style.opacity=1;
  }
 }
 // In phase order: portrait exposure, saturation, rim, reading lamp, dot glow,
 // then the four opacity stops for the sky and lake shading.
 const light=[
  [.94,.81,.10,.035,.85,.13,.065,.115,.165],
  [.99,.93,0,0,1,.09,0,.05,.112],
  [.90,.85,.13,.055,.88,.10,0,.04,.16],
  [.78,.71,.12,.105,.71,.14,.018,.04,.16],
  [.51,.62,.12,.16,.52,.03,0,0,.05]
 ];
 const rim=[[187,215,255],[255,255,255],[255,196,149],[146,172,204],[105,134,182]];
 const lamp=[[255,207,170],[255,255,255],[255,191,147],[255,191,138],[255,185,123]];
 // Dawn, day, sunset, blue hour and night use the same interpolation as the lake.
 // RGB, base opacity, upper/lower frost, lens opacity, local shade strength.
 const glass=[
  [232,243,250,.12,.49,.25,.42,.12],
  [195,232,251,.10,.49,.25,.42,.15],
  [255,230,191,.14,.49,.25,.42,.18],
  [65,98,139,.20,.06,.00,.083,.24],
  [9,25,49,.26,.04,.00,.083,.28]
 ];
 const glints=[[242,255,255],[255,255,255],[255,227,178],[232,247,255],[224,235,255]];
 const dayInk=[[10,39,65],[10,39,65],[52,44,38],[10,39,65],[10,39,65]];
 const rgb=values=>values.map(Math.round).join(' ');
 const rail=$('modes');
 function lightGlass(w){
  const [r,g,b,density,top,bottom,lens,shade]=accentAt(glass,w);
  const style=rail.style;
  style.setProperty('--tint',rgb([r,g,b]));
  style.setProperty('--shine',rgb(accentAt(glints,w)));
  style.setProperty('--density',density);
  style.setProperty('--frost-top',top);
  style.setProperty('--frost-bottom',bottom);
  style.setProperty('--lens-fill',lens);
  $('focusShade').style.setProperty('--shade',shade);
  // Change polarity once instead of interpolating through illegible grey text.
  const daylight=w[0]+w[1]+w[2];
  // The night-to-dawn blend starts darker than the sunset-to-blue blend.
  rail.classList.toggle('light-glass',daylight>=.57+.25*w[4]);
  const card=$('storyCard');
  card.classList.toggle('sunlit',rail.classList.contains('light-glass'));
  card.style.setProperty('--lake',rgb([r,g,b]));
  card.style.setProperty('--spot','rgb('+rgb(accentAt(glints,w))+')');
  const depth=clamp((daylight-.55)/.45);
  style.setProperty('--day-ink',rgb(accentAt(dayInk,w).map(value=>value*depth)));
 }
 const props=['exposure','saturation','rimLight','lampLight','glow','zenith','sky','shore','water'];
 renderStudyLight=w=>{
  paintViews(w);
  lightGlass(w);
  accentAt(light,w).forEach((v,i)=>room.style.setProperty('--'+props[i],v));
  for(const [key,palette] of [['rim',rim],['lamp',lamp]]){
   room.style.setProperty('--'+key,'rgb('+accentAt(palette,w).map(Math.round).join(',')+')');
  }
 };
 renderStudyLight(weights);
}

// The room uses the existing English records. No example records are created.
function initStudy(read,show){
 const room=$('study'),home=document.querySelector('main'),field=$('words');
 const clockHeader=document.querySelector('header');
 initStudyLight();
 const back=$('returnLake'),pages=$('wordPages'),status=$('studyStatus');
 let words=[],library=[],page=0,generation=0,opened=false;
 const graph=initRelations(show);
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
   const graphEntry=entry&&GitHubLesson.graphTerm(entry);
   if(!graphEntry)b.setAttribute('aria-haspopup','dialog');
   tag.textContent=entry?.caption||'添加第一个单词';
   b.append(tag);
   b.style.left=x*100+'%';b.style.top=y*100+'%';b.style.setProperty('--delay',-(i%17)*.73+'s');
   b.onclick=()=>graphEntry?graph.select(entry):show(entry?.uid||'new');
   b.onfocus=b.onpointerenter=()=>{
    tag.style.removeProperty('--shift');
    const rect=tag.getBoundingClientRect();
    tag.style.setProperty('--shift',Math.max(12-rect.left,Math.min(0,innerWidth-12-rect.right))+'px');
   };
   fragment.append(b);
  });
  field.replaceChildren(fragment);graph.update(library);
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
   library=next;words=next.filter(GitHubLesson.isDot);layout();
  }catch{
   if(ticket!==generation)return;
   status.textContent='暂时无法读取英语记录，请检查浏览器存储权限。';status.hidden=false;
  }
 }
 function route(){
  const enter=location.hash==='#study';
  if(enter===opened)return;
  // Leaving the sample returns to the real library and its own light preference.
  if(!enter&&demo){location.replace(location.pathname);return}
  if($('library').open)$('library').close();
  if($('panel').open)$('panel').close();
  for(const id of ['voiceDialog','testDialog'])if($(id).open)$(id).close();
  if($('compose').open)$('compose').close();
  opened=enter;
  document.body.classList.toggle('in-study',enter);
  // Move the same clock and controls out of the inactive, inert scene.
  if(enter)room.insertBefore(clockHeader,$('studyBar'));
  else home.insertBefore(clockHeader,$('portals'));
  home.inert=enter;room.inert=!enter;
  document.title=enter?'YUN · 湖畔学习室':'YUN · 湖畔';
  if(enter){
   room.focus({preventScroll:true});page=0;refresh();
  }else{
   graph.close();generation++;words=[];library=[];field.replaceChildren();pages.hidden=status.hidden=true;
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
  if(opened&&e.key==='Escape'&&!e.repeat&&!document.querySelector('dialog[open]')){e.preventDefault();if(!graph.dismiss())leave()}
 });
 window.addEventListener('hashchange',route);
 window.addEventListener('popstate',route);
 window.addEventListener('focus',()=>{if(!$('library').open)refresh()});
 new ResizeObserver(layout).observe(field);
 route();
 return refresh;
}
