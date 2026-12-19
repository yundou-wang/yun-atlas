'use strict';
// The desktop importer accepts this allow-list only. No links, notes or attachments.
const WordFile=(()=>{
 const kinds={...GitHubLesson.part,available:'形容词',resident:'名词、形容词',conversation:'名词',direction:'名词',sheet:'名词'};
 const form=/^[a-zA-Z]+(?:[-'’][a-zA-Z]+)*$/;
 function build(rows){
  const words=[],keys=new Set();
  for(const row of rows){
   if(row.kind!=='word')continue;
   const word=row.caption.trim().replaceAll('’',"'"),key=word.toLowerCase();
   if(word.length>100||!form.test(word))throw Error('请检查「'+word.slice(0,36)+'」是否为单个英文单词。短语请单独存为短语。');
   if(keys.has(key))throw Error('「'+word+'」重复，请先合并同名单词。');
   keys.add(key);
   const meaning=(row.translation||'').trim();
   if(/(?:https?:\/\/|www\.)/i.test(meaning))throw Error('「'+word+'」的释义中含有网址，请将网址移到来源字段。');
   const match=/^词频记录：(\d{1,9}) 次$/u.exec(row.memo||'');
   words.push({word,meaning,part:kinds[key]||'',frequency:match?Number(match[1]):null,mastered:!!row.mastered});
  }
  if(!words.length)throw Error('还没有可同步的单词。');
  return {format:'yun-words-1',words};
 }
 return {build};
})();
