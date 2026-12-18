// Five-word links share one five-word set, isolated from the user's library.
const previewMode=new URLSearchParams(location.search).get('demo');
const demo=location.hash==='#study'&&['five','story'].includes(previewMode);
function demoRows(){
 const entries=[
  ['available','可利用的、可得到的',414],
  ['resident','居民、定居的',395],
  ['conversation','交谈、谈话',392],
  ['direction','方向、指导',386],
  ['sheet','一张纸、表格、床单',312]
 ];
 return entries.reverse().map(([caption,translation,count],i)=>({
  uid:'48ef2f91-9d9a-44d7-9570-771a78ceb09'+i,kind:'word',caption,translation,tags:[],memo:'词频记录：'+count+' 次'
 }));
}
if(demo){
 pos=3;manual=true;localize();move(3,false);
 $('manager').hidden=true;
}
