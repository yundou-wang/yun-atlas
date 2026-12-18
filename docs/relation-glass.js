'use strict';

// One lens follows the pointer. Only a committed destination changes the graph.
function initRelationGlass(rail,buttons,choose){
 const lens=rail.querySelector('.modeLens'),last=buttons.length-1;
 const bound=x=>Math.min(last,Math.max(0,x));
 const easeInOut=t=>(1-Math.cos(Math.PI*Math.min(1,t)))/2;
 let selected=-1,position=0,frame=0,gesture=null,blockClick=false;
 let center=0,pitch=0;

 // Encode inward displacement in red/green once per size, never per drag frame.
 // The transparent CSS lens remains usable without SVG backdrop support.
 function refraction(width,height){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const map=ctx.createImageData(width,height),r=Math.min(width,height)/2;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const u=x+.5-width/2,v=y+.5-height/2;
   const dx=Math.sign(u)*Math.max(0,Math.abs(u)-width/2+r);
   const dy=Math.sign(v)*Math.max(0,Math.abs(v)-height/2+r);
   const t=Math.max(0,Math.min(1,(Math.hypot(dx,dy)/r-.6)/.4));
   const bend=.78*t*t*(2-t),k=4*(y*width+x);
   map.data[k]=128-127*(dx/r*bend+.14*u/(width/2));
   map.data[k+1]=128-127*(dy/r*bend+.20*v/(height/2));
   map.data[k+3]=255;
  }
  ctx.putImageData(map,0,0);
  $('lensMap').setAttribute('href',canvas.toDataURL());
  lens.style.backdropFilter='url("#lakeLens") saturate(112%) contrast(1.09)';
 }
 function measure(){
  const pad=parseFloat(getComputedStyle(rail).paddingLeft),width=rail.getBoundingClientRect().width;
  if(!width)return;
  pitch=(width-2*pad)/buttons.length;center=pad+pitch/2;
  lens.style.width=(pitch*.93)+'px';
  const size=lens.offsetWidth+'x'+lens.offsetHeight;
  if(lens.dataset.size!==size&&lens.offsetHeight){
   lens.dataset.size=size;
   refraction(lens.offsetWidth,lens.offsetHeight);
  }
  paint(position);
 }
 function paint(x,velocity=0,pressure=0,bounce=0){
  position=x;
  const speed=reduced.matches?0:Math.min(1.15,Math.abs(velocity)/3);
  const stretch=.173*speed;
  const sx=1+stretch-.045*pressure-.055*bounce;
  const sy=1-.41*stretch-.077*pressure+.084*bounce;
  const lag=Math.sign(velocity)*.05*speed;
  const margin=Math.max(0,.465*(sx-1));
  const at=Math.min(last-margin,Math.max(margin,x-lag));
  const left=center+pitch*at;
  rail.style.setProperty('--lens-x',left+'px');
  lens.style.transform='translate3d('+left+'px,-50%,0) translateX(-50%) scale('+sx+','+sy+')';
  lens.style.setProperty('--glint',(20+6*Math.sin(x*1.02))+'%');
  buttons.forEach((b,i)=>{
   const near=Math.max(0,1-Math.abs(at-i)*1.9);
   b.style.setProperty('--zoom',reduced.matches?1:1+.058*near);
  });
 }
 function stop(){
  cancelAnimationFrame(frame);frame=0;
 }
 function slide(target,released=false){
  stop();
  if(reduced.matches){paint(target);return}
  const origin=position,start=performance.now(),duration=released?210:412;
  const amplitude=released?.055:.025;
  function tick(now){
   const t=Math.max(0,now-start),p=Math.min(1,t/duration);
   const tail=Math.max(0,t-duration)/1000;
   const velocity=(target-origin)*Math.PI*500/duration*Math.sin(Math.PI*p);
   const offset=amplitude*Math.sin(20*tail)*Math.exp(-8*tail);
   const bounce=Math.sin(22*tail)*Math.exp(-5.8*tail);
   if(tail>.5){frame=0;paint(target);return}
   paint(origin+(target-origin)*easeInOut(p)+offset,velocity,0,bounce);
   frame=requestAnimationFrame(tick);
  }
  frame=requestAnimationFrame(tick);
 }
 function select(index){
  if(index===selected)return;
  const first=selected<0;
  selected=index;
  if(first){position=index;measure()}
  else slide(index);
 }
 function reset(){
  stop();gesture=null;selected=-1;blockClick=false;
 }
 new ResizeObserver(()=>{
  if(selected<0)return;
  if(gesture)cancelDrag();
  measure();
 }).observe(rail);
 function point(x){
  return bound((x-rail.getBoundingClientRect().left-center)/pitch);
 }
 function cancelDrag(){
  if(!gesture)return;
  blockClick=true;gesture=null;slide(selected,true);
 }
 rail.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||gesture||!pitch)return;
  blockClick=false;
  const button=e.target.closest('button');
  if(!button)return;
  button.setPointerCapture(e.pointerId);
  gesture={id:e.pointerId,start:e.clientX,offset:point(e.clientX)-buttons.indexOf(button),
   last:e.clientX,time:e.timeStamp,drag:false};
  if(button===buttons[selected]&&!reduced.matches){stop();paint(selected,0,1)}
 });
 rail.addEventListener('pointermove',e=>{
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  if(!g.drag&&Math.abs(e.clientX-g.start)<4)return;
  g.drag=true;stop();
  const v=(e.clientX-g.last)*1000/pitch/Math.max(8,e.timeStamp-g.time);
  g.last=e.clientX;g.time=e.timeStamp;
  const x=bound(point(e.clientX)-g.offset);
  paint(x-.049*Math.sin(2*Math.PI*x),v,reduced.matches?0:1);
 });
 rail.addEventListener('pointerup',e=>{
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  gesture=null;
  if(g.drag){
   blockClick=true;
   const index=Math.round(bound(point(e.clientX)-g.offset));
   selected=index;slide(index,true);
   buttons[index].focus({preventScroll:true});choose(index);
  }else if(!frame)paint(selected);
 });
 for(const type of ['pointercancel','lostpointercapture']){
  rail.addEventListener(type,e=>{if(gesture?.id===e.pointerId)cancelDrag()});
 }
 // Captured pointers can dispatch a click to the original button after a drag.
 rail.addEventListener('click',e=>{
  if(blockClick&&e.detail){e.stopPropagation();e.preventDefault()}
  blockClick=false;
 },true);
 rail.addEventListener('keydown',e=>{
  const i=buttons.indexOf(e.target);
  if(i<0||gesture||e.altKey||e.ctrlKey||e.metaKey)return;
  const to={ArrowLeft:bound(i-1),ArrowRight:bound(i+1),Home:0,End:last}[e.key];
  if(to===undefined)return;
  e.preventDefault();buttons[to].focus({preventScroll:true});choose(to);
 });
 return {select,reset};
}
