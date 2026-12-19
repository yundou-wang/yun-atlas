'use strict';
const Listening=(()=>{
 // Seconds from the start of each locally synthesized track, aligned per recording.
 const words=['conversation','resident','sheet','direction','available'];
 const cues={
  'US-F-CET4':[[.72,1.90],[2.90,3.84],[5.54,6.18],[6.35,7.12],[8.97,9.65]],
  'US-F-CET6':[[.60,1.62],[2.47,3.31],[4.85,5.37],[5.54,6.24],[7.86,8.56]],
  'US-M-CET4':[[.66,1.80],[2.74,3.67],[5.60,6.02],[6.27,6.94],[8.86,9.62]],
  'US-M-CET6':[[.59,1.61],[2.43,3.28],[4.88,5.33],[5.52,6.12],[7.82,8.49]],
  'GB-F-CET4':[[.69,1.88],[2.86,3.75],[5.36,5.84],[6.08,6.92],[9.02,9.77]],
  'GB-F-CET6':[[.61,1.67],[2.54,3.36],[4.72,5.12],[5.35,6.12],[7.91,8.62]],
  'GB-M-CET4':[[.62,1.69],[2.57,3.43],[5.04,5.88],[5.96,6.82],[8.91,9.58]],
  'GB-M-CET6':[[.53,1.45],[2.20,2.94],[4.36,5.08],[5.16,5.90],[7.77,8.67]]
 };
 const form=$('voiceForm'),dialog=$('voiceDialog'),button=$('readStory');
 const prefs={level:'4',accent:'US',voice:'F',rate:'1',mode:'once',sync:true};
 const prefKey=demo?'preview.reader':'reader';
 let saved;
 try{saved=JSON.parse(getPref(prefKey))}catch{}
 for(const k of Object.keys(prefs)){
  const input=form.elements[k];
  if(k==='sync'){prefs[k]=saved?.[k]!==false;input.checked=prefs[k]}
  else if([...input.options].some(o=>o.value===saved?.[k]))input.value=prefs[k]=saved[k];
 }
 let next='F',wordClip;
 function gender(){
  if(prefs.voice!=='both')return prefs.voice;
  const value=next;next=next==='F'?'M':'F';return value;
 }
 function stopWord(){
  if(wordClip){wordClip.pause();wordClip=null}
 }
 function playWord(text,lang,fallback){
  const w=text.trim().toLowerCase();
  if(!words.includes(w))return false;
  window.speechSynthesis?.cancel();
  const variant=(lang==='en-GB'?'GB':'US')+'-'+gender();
  const clip=wordClip=new Audio('assets/cet/'+variant+'-'+w+'.mp3');
  clip.playbackRate=prefs.level==='custom'?Number(prefs.rate):1;
  clip.play().catch(()=>{if(clip===wordClip){wordClip=null;fallback()}});
  return true;
 }
 function init(onWord){
  const synth=window.speechSynthesis,notice=$('readStatus');
  let item=null,track=null,line=null,frame=0,timer=0,state='idle',turn=0;
  function status(message=''){notice.hidden=!message;notice.textContent=message}
  function phase(value){
   state=value;
   button.querySelector('span').textContent={playing:'暂停',paused:'继续',idle:'朗读',waiting:'结束'}[state];
   button.querySelector('path').setAttribute('d',value==='playing'?'M10 8v8m4-8v8':value==='waiting'?'M9 9h6v6H9Z':'m10 8 6 4-6 4Z');
  }
  function stop(){
   turn++;clearTimeout(timer);cancelAnimationFrame(frame);
   if(track){track.pause();track=null}
   if(line){line=null;synth.cancel();if(synth.paused)synth.resume()}
   phase('idle');onWord(null);status();
  }
  function complete(ticket,duration){
   if(ticket!==turn)return;
   stop();
   if(prefs.mode==='once')return;
   const echo=prefs.mode==='echo';
   phase('waiting');
   if(echo)status('轮到你跟读，随后自动重播');
   timer=setTimeout(start,echo?Math.max(1500,duration*1000):500);
  }
  function device(ticket,failed){
   if(ticket!==turn)return;
   track=null;cancelAnimationFrame(frame);onWord(null);
   if(!synth||!window.SpeechSynthesisUtterance){stop();status('无法朗读，请检查设备英语语音。');return}
   const lang='en-'+prefs.accent;
   const options=synth.getVoices().filter(v=>v.localService&&/^en[-_]/i.test(v.lang));
   const voice=options.find(v=>v.lang.replace('_','-')===lang)||options[0];
   if(!voice){stop();status('未找到本机英语语音，请安装后重试。');return}
   status((failed?'录音未加载，已切换到':'')+'设备朗读 · '+voice.name);
   const utter=line=new SpeechSynthesisUtterance(item.en);
   utter.voice=voice;utter.lang=voice.lang;
   utter.rate=prefs.level==='custom'?+prefs.rate:prefs.level==='4'?.86:1;
   const begun=performance.now();
   utter.onboundary=e=>{
    if(ticket!==turn||!prefs.sync||e.name!=='word')return;
    const part=item.en.slice(e.charIndex).match(/^[a-z]+(?:[-’'][a-z]+)*/i);
    onWord(part?part[0].toLowerCase():null,e.charIndex);
   };
   utter.onend=()=>complete(ticket,(performance.now()-begun)/1000);
   utter.onerror=()=>{if(ticket===turn){stop();status('设备朗读失败，请检查英语语音。')}};
   phase('playing');synth.speak(utter);
  }
  function start(){
   if(!item)return;
   stop();stopWord();
   const ticket=turn;
   if(!item.clip){device(ticket,false);return}
   const id=prefs.accent+'-'+gender()+'-CET'+(prefs.level==='6'?6:4);
   const audio=track=new Audio('assets/cet/'+id+'.mp3');
   audio.playbackRate=prefs.level==='custom'?+prefs.rate:1;
   const tick=()=>{
    if(ticket!==turn||state!=='playing'||audio!==track)return;
    const at=audio.currentTime;
    onWord(words[cues[id].findIndex(([a,b])=>at>=a&&at<b)]||null);
    frame=requestAnimationFrame(tick);
   };
   function refreshCue(){
    if(ticket!==turn||track!==audio||!prefs.sync)return;
    cancelAnimationFrame(frame);tick();
   }
   audio.onplaying=audio.onseeked=audio.ontimeupdate=refreshCue;
   audio.onended=()=>complete(ticket,audio.duration/audio.playbackRate);
   phase('playing');
   audio.play().catch(()=>{if(ticket===turn&&state==='playing')device(ticket,true)});
  }
  button.onclick=()=>{
   if(state==='idle')return start();
   if(state==='waiting')return stop();
   if(state==='playing'){
    phase('paused');cancelAnimationFrame(frame);
    if(track)track.pause();else synth.pause();
   }else{
    phase('playing');
    const ticket=turn;
    if(track)track.play().catch(()=>{if(ticket===turn&&state==='playing')device(ticket,true)});
    else synth.resume();
   }
  };
  function hint(){
   const custom=prefs.level==='custom';
   $('speedRow').hidden=!custom;
   form.elements.voice.disabled=!item?.clip;
   const message=item?.clip?'AI 合成练习音频。男女交替会在每次重播时换声。':'自选例句使用设备英语语音，口音和逐词高亮取决于设备支持。';
   $('voiceHint').textContent=message+(prefs.mode==='echo'?' 每遍结束后留出等长时间跟读，不录音。':'');
   $('readPrefs').title='朗读设置 · '+(custom?prefs.rate+' 倍速':prefs.level==='4'?'四级':'六级');
  }
  form.onchange=()=>{
   for(const k of Object.keys(prefs))prefs[k]=k==='sync'?form.elements[k].checked:form.elements[k].value;
   setPref(prefKey,JSON.stringify(prefs));next='F';hint();
  };
  $('readPrefs').onclick=()=>{stop();hint();dialog.showModal()};
  for(const id of ['wordBook','newWord','settings'])$(id).addEventListener('click',stop);
  window.addEventListener('pagehide',()=>{stop();stopWord()});
  return {stop,set(value){stop();item=value;hint()}};
 }
 return {init,stopWord,playWord};
})();
