'use strict';
function initStory({forms,norm,wordNamed,node,activate,splitTerms}){
 const card=$('storyCard'),map=$('mapArea'),labels=$('labels'),svg=$('threads');
 const passage=$('passage'),en=$('storyEn'),zh=$('storyZh'),fold=$('foldStory');
 const quiz=$('testDialog'),next=$('nextQuestion'),answers=$('answers');
 const ns='http://www.w3.org/2000/svg';
 const dot=document.createElementNS(ns,'circle');
 dot.setAttribute('r','3.4');
 const hub=[50,47];
 let item,pinned,spoken,hover,active,flight,collapsed=false,bilingual=true,gloss=true;
 let links=[],nodes=[],tokens=[],positions=[];
 const player=Listening.init((word,offset)=>{
  if(!item)return;
  const index=offset===undefined?(word?lookup(word):-1):
   tokens.find(t=>offset>=t.start&&offset<t.start+t.text.length)?.i??-1;
  if(index===spoken)return;
  spoken=index;paint();
 });
 function lookup(part){
  const exact=item.words.indexOf(norm(part));
  return exact>=0?exact:item.words.findIndex(w=>forms(w).includes(norm(part)));
 }
 function animate(path){
  cancelAnimationFrame(flight);dot.remove();
  if(!path||reduced.matches)return;
  const start=performance.now(),length=path.getTotalLength();
  svg.append(dot);
  function step(t){
   const u=Math.min(1,Math.max(0,(t-start)/520));
   const {x,y}=path.getPointAtLength(length*u);
   dot.setAttribute('cx',x);dot.setAttribute('cy',y);dot.style.opacity=Math.sin(Math.PI*u);
   if(u<1)flight=requestAnimationFrame(step);else dot.remove();
  }
  flight=requestAnimationFrame(step);
 }
 function paint(){
  const i=hover>=0?hover:spoken>=0?spoken:pinned;
  if(active===i)return;
  active=i;
  labels.classList.toggle('tracking',i>=0);
  svg.classList.toggle('tracking',i>=0);
  for(const el of [...nodes,...links,...passage.querySelectorAll('[data-index]')]){
   const selected=Number(el.dataset.index)===i;
   el.classList.toggle('lit',selected);
   if(el.tagName==='BUTTON')el.setAttribute('aria-pressed',String(selected));
  }
  animate(links[i]);
 }
 function bind(el,i,isNode=false){
  el.dataset.index=i;
  el.onpointerenter=e=>{if(e.pointerType!=='touch'){hover=i;paint()}};
  el.onpointerleave=()=>{hover=-1;paint()};
  el.onfocus=()=>{if(el.matches(':focus-visible')){hover=i;paint()}};
  el.onblur=()=>{hover=-1;paint()};
  el.onclick=()=>{
   if(isNode&&pinned===i){activate(wordNamed(item.words[i]));return}
   pinned=pinned===i?-1:i;
   if(pinned<0)hover=-1;
   paint();
   if(!collapsed&&isNode){
    const target=en.querySelector('[data-index="'+i+'"]');
    if(target)target.scrollIntoView({block:'nearest',inline:'nearest'});
   }
  };
 }
 function wordButton(text,i){
  const b=document.createElement('button');b.textContent=text;
  bind(b,i);return b;
 }
 function fill(){
  let start=0;
  tokens=splitTerms(item.en,item.words).map(text=>{
   const token={text,start,i:lookup(text)};start+=text.length;return token;
  });
  en.replaceChildren(...tokens.map(({text,i})=>i<0?text:wordButton(text,i)));
  zh.replaceChildren();
  // Only link unambiguous translations. Do not infer Chinese word boundaries by position.
  const terms=item.zhWords||item.words.map(w=>(wordNamed(w).translation||'').split(/[，、,；;\s]/).find(t=>t.length>1&&item.zh.includes(t)));
  let n=0;
  while(n<item.zh.length){
   const i=terms.findIndex(t=>t&&terms.indexOf(t)===terms.lastIndexOf(t)&&item.zh.startsWith(t,n));
   if(i<0){zh.append(item.zh[n++]);continue}
   zh.append(wordButton(terms[i],i));n+=terms[i].length;
  }
  passage.scrollTop=0;
 }
 function setFold(value){
  const was=card.getBoundingClientRect(),changed=collapsed!==value;
  collapsed=value;card.classList.toggle('folded',value);
  card.querySelector('.storyHead').hidden=passage.hidden=value;
  fold.setAttribute('aria-label',value?'展开例句':'收起例句');
  fold.setAttribute('aria-expanded',String(!value));
  draw();
  if(changed&&!reduced.matches&&innerHeight>540){
   const delta=was.top-card.getBoundingClientRect().top;
   card.animate([{translate:'0 '+delta+'px',opacity:.74},{translate:'0 0',opacity:1}],{duration:290,easing:'cubic-bezier(.16,.8,.24,1)'});
  }
 }
 fold.onclick=()=>setFold(!collapsed);
 let origin;
 card.addEventListener('pointerdown',e=>{
  origin=e.target.closest('button,#passage')?null:e.clientY;
  if(origin!==null)card.setPointerCapture(e.pointerId);
 });
 card.addEventListener('pointercancel',()=>origin=null);
 card.addEventListener('pointerup',e=>{
  if(origin!==null&&Math.abs(e.clientY-origin)>24)setFold(e.clientY>origin);
  origin=null;
 });
 $('bilingual').onclick=()=>{
  bilingual=!bilingual;zh.hidden=!bilingual;
  $('bilingual').setAttribute('aria-pressed',String(bilingual));
  if(collapsed)setFold(false);
 };
 $('gloss').onclick=()=>{
  gloss=!gloss;labels.classList.toggle('noGloss',!gloss);
  $('gloss').textContent=gloss?'隐藏释义':'显示释义';
 };
 function draw(){
  if(!item)return;
  const w=map.clientWidth,h=map.clientHeight;
  if(!w||!h)return;
  const portrait=matchMedia('(max-aspect-ratio:112/100) and (min-height:640px)').matches;
  const tight=w<540||h<260;
  if(portrait){
   const actorHeight=Math.min(innerWidth*.48,innerHeight*.29);
   const top=$('graph').offsetTop+card.offsetTop;
   $('study').style.setProperty('--portrait-base',Math.max(0,innerHeight-top-actorHeight*.35)+'px');
  }
  const count=item.words.length;
  const points=tight?[[50,23],[17,48],[83,48],[23,72],[77,72]]:
   [[40,22],[13,47],[87,36],[22,73],[82,76]];
  positions=count===5?points:count===4?[[19,30],[81,25],[22,73],[78,73]]:
   count===3?[[50,23],[17,65],[83,65]]:[[19,40],[81,36]];
  if(portrait)positions=positions.map(([x,y])=>y>55&&x>50?[54,77]:[x,y]);
  const hx=hub[0]*w/100,hy=hub[1]*h/100;
  positions.forEach(([x,y],i)=>{
   const b=nodes[i],path=links[i],below=y>55;
   b.style.left=x+'%';b.style.top=y+'%';
   b.classList.toggle('above',!below);b.classList.toggle('below',below);
   const tx=w*x/100,ty=h*y/100,dx=tx-hx;
   const mx=portrait&&below&&x>50?hx+.34*w:below?hx+.93*dx:hx+.5*dx-(x===40?32:0);
   const my=below?hy+h*.04:(ty+hy)/2-Math.abs(dx)*.08;
   path.setAttribute('d','M'+hx+','+hy+' Q'+mx+','+my+' '+tx+','+ty);
  });
 }
 new ResizeObserver(draw).observe(map);
 function open(scene){
  if(item===scene){draw();return hub}
  leave();item=scene;
  pinned=hover=spoken=-1;active=null;
  labels.replaceChildren();svg.replaceChildren();
  $('storySource').textContent=item.source+' · '+item.words.length+' 词'+(item.clip?'':' · 设备朗读');
  const center=node(hub,{caption:item.english||item.name,translation:item.english?item.name:''},'orb below',fold.onclick);
  center.setAttribute('aria-label',item.name+'，展开或收起例句');
  nodes=item.words.map((w,i)=>{
   const row=wordNamed(w);
   const b=node([0,0],{...row,translation:item.meanings?.[i]||row.translation},'storyWord',null);
   b.title=w+' · 再点一次查看单词';bind(b,i,true);
   const p=document.createElementNS(ns,'path');p.dataset.index=i;p.setAttribute('pathLength','1');
   p.style.animationDelay=i*45+'ms';links.push(p);svg.append(p);
   return b;
  });
  fill();setFold(false);player.set(scene);paint();
  return hub;
 }
 function leave(){
  if(!item)return;
  $('study').style.removeProperty('--portrait-base');
  item=null;player.set(null);animate(null);
  labels.classList.remove('tracking');svg.classList.remove('tracking');
  links=[];nodes=[];tokens=[];
 }
 // Ask for the word as it occurs in the sentence, including inflected forms.
 let round,score,order;
 function question(){
  const id=order[round],term=tokens.find(t=>t.i===id).text;
  $('testTitle').textContent='记忆测试　'+(round+1)+' / '+order.length;
  $('question').textContent=tokens.map(t=>t.i===id?' _____ ':t.text).join('');
  $('feedback').textContent='请选择空缺的单词。';
  next.disabled=true;answers.replaceChildren();
  item.words.forEach((w,i)=>{
   const b=document.createElement('button');b.textContent=tokens.find(t=>t.i===i)?.text||w;
   b.onclick=()=>{
    const correct=id===i;
    if(correct)score++;
    for(const option of answers.children)option.disabled=true;
    answers.children[id].classList.add('correct');
    if(!correct)b.classList.add('incorrect');
    $('feedback').textContent=correct?'答对了！ '+term:'正确答案是 '+term+'。';
    next.disabled=false;next.focus();
   };
   answers.append(b);
  });
  next.textContent=round===order.length-1?'查看结果':'下一题';
 }
 $('practice').onclick=()=>{
  if(!item)return;
  player.stop();round=score=0;order=[...new Set(tokens.filter(t=>t.i>=0).map(t=>t.i))];
  if(!order.length)return;
  question();quiz.showModal();
 };
 next.onclick=()=>{
  round++;
  if(round<order.length){question();answers.firstChild.focus()}
  else if(round===order.length){
   $('testTitle').textContent='测试完成';$('question').textContent=item.en;
   answers.replaceChildren();$('feedback').textContent='答对 '+score+' / '+order.length+' 题';next.textContent='返回场景';
  }else quiz.close();
 };
 return {open,leave,stop:player.stop};
}
