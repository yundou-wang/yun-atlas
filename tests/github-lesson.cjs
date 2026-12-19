// Isolated Chromium session, all requests served from docs or blocked.
const assert=require('node:assert/strict'), path=require('node:path')
const {chromium}=require('playwright')
const base='http://localhost/yun-atlas/'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--disable-gpu']})
 const errors=[]
 try{
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:900}})
  ctx.setDefaultTimeout(5500)
  ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.message)))
  await ctx.route('**/*',r=>{
   const url=r.request().url()
   if(!url.startsWith(base))return r.abort()
   const name=new URL(url).pathname.slice('/yun-atlas/'.length)||'index.html'
   if(!/^[\w./-]+$/.test(name)||name.includes('..'))return r.abort()
   return r.fulfill({path:path.resolve('docs',name)})
  })
  const p=await ctx.newPage()
  const study=base+'#study'
  const waitN=(q,n)=>q.waitForFunction(n=>document.querySelectorAll('.studyDot').length===n,n)
  const click=s=>p.locator(s).click()
  const dot=word=>p.locator('.studyDot').filter({hasText:new RegExp('^'+word+'$')}).click()
  const mode=i=>p.locator('#modes button').nth(i).click()
  const labels=()=>p.locator('#labels .relation:not(.root) b').allTextContents()
  const esc=()=>p.keyboard.press('Escape')
  const entries=()=>p.evaluate(async()=>{
   const db=await new Promise(resolve=>{
    const req=indexedDB.open('yun-atlas-lakeside-v1')
    req.onsuccess=()=>resolve(req.result)
   })
   const rows=await new Promise(resolve=>{
    const req=db.transaction('items').objectStore('items').getAll()
    req.onsuccess=()=>resolve(req.result)
   })
   db.close()
   return rows
  })
  await p.goto(study);await waitN(p,25)
  const data=await entries()
  assert.equal(data.filter(t=>t.kind==='word').length,13)
  assert.equal(data.filter(t=>t.kind==='phrase').length,12)
  assert.equal(new Set(data.map(r=>r.uid)).size,25)
  assert.equal(new Set(data.map(r=>r.caption)).size,25)
  for(const row of data.slice(5)){
   assert.match(row.usage,/^[A-Z].+[.?!]\n.+[。？！]$/u)
   assert(row.memo.trim().length>0)
  }
  assert.deepEqual(await p.evaluate(async data=>{
   const pack=await Vault.pack(data)
   const saved=await Vault.unpack(Vault.exportFile(pack))
   return [saved.meta.items.length,WordFile.build(data).words.filter(w=>w.part).length]
  },data),[25,13])
  await p.reload();await waitN(p,25)
  console.log('PASS 8 words + 12 phrases + 5 originals, reload, backup round trip, word export')
  const checks={issue:2,request:2,repository:2,project:1,discussion:1,explore:1,feed:1,registry:1}
  for(const [word,n] of Object.entries(checks)){
   await dot(word)
   await mode(0);assert.equal((await labels()).length,0)
   await mode(1);assert.deepEqual(await labels(),word==='discussion'?['conversation']:[])
   await mode(2);assert.equal(await p.locator('#threads path').count(),0)
   await mode(3);assert.equal((await labels()).length,n)
   await mode(4);assert((await labels()).length>=1)
   await mode(5);assert((await labels()).length>=1)
   await esc()
  }
  await dot('available');await mode(4)
  assert((await labels()).some(t=>t.includes('projects are available')))
  await click('.relation.example');await p.locator('#detail h3').filter({hasText:'repository'}).waitFor()
  await esc();await p.locator('#library').waitFor({state:'hidden'});await esc()
  console.log('PASS six relation modes on all eight words, available links to a saved example')
  await dot('issue')
  const rail=p.locator('#modes button')
  const x=await rail.nth(0).boundingBox(),y=await rail.nth(3).boundingBox()
  await p.mouse.move(x.x+x.width/2,x.y+x.height/2);await p.mouse.down()
  await p.mouse.move(y.x+y.width/2,y.y+y.height/2,{steps:14});await p.mouse.up()
  assert.equal(await rail.nth(3).getAttribute('aria-pressed'),'true')
  assert.deepEqual((await labels()).sort(),['raise an issue','resolve an issue'])
  await esc()
  console.log('PASS liquid slider drag from family to collocations')
  for(const [word,count] of [['project',5],['feed',3],['resident',5]]){
   await dot(word);await click('#memory')
   await p.locator('#storyCard').waitFor()
   for(const selector of ['.storyWord','#storyEn button','#storyZh button','#threads path'])
    assert.equal(await p.locator(selector).count(),count,word+' '+selector)
   const text=await p.innerText('#storyEn')
   await click('#practice')
   for(let i=0;i<count;i++){
    const prompt=await p.innerText('#question')
    const choices=await p.locator('#answers button').allTextContents()
    const pos=choices.findIndex(c=>prompt.replace(/\s*_____\s*/, ' '+c+' ').replace(/\s+([.,])/g,'$1').trim()===text)
    assert(pos>=0,prompt)
    await p.locator('#answers button').nth(pos).click();await click('#nextQuestion')
   }
   assert((await p.innerText('#feedback')).includes(count+' / '+count))
   await click('#nextQuestion');await click('#exitStory');await esc()
  }
  console.log('PASS 2 new scenes + original, bilingual highlights, all 13 quiz answers')
  await p.setViewportSize({width:390,height:844})
  await dot('repository');await mode(3)
  assert.equal((await labels()).length,2)
  await mode(4)
  assert.equal((await labels()).length,1)
  await p.waitForTimeout(450)
  const overlap=await p.evaluate(()=>{
   const boxes=[...document.querySelectorAll('#labels .caption,#modes')].map(b=>b.getBoundingClientRect())
   return boxes.some((b,i)=>b.x<0||b.right>innerWidth||boxes.slice(i+1).some(a=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top))
  })
  assert(!overlap)
  await esc()
  await dot('project');await click('#memory');await p.locator('#storyCard').waitFor()
  assert.equal(await p.locator('#storyEn button').count(),5)
  await p.goto(base+'?demo=five#study');await waitN(p,5)
  console.log('PASS phone layout, five-word demo isolated')
  // Recreate an older installation in the same isolated test origin.
  await p.goto(base)
  await p.evaluate(async()=>{
   localStorage.removeItem('yun.words.github.v1')
   const db=await new Promise(resolve=>{
    const req=indexedDB.open('yun-atlas-lakeside-v1')
    req.onsuccess=()=>resolve(req.result)
   })
   await new Promise(resolve=>{
    const tx=db.transaction('items','readwrite'),store=tx.objectStore('items')
    store.clear()
    for(const row of demoRows())if(row.caption!=='sheet')store.add(row)
    store.add({kind:'word',uid:crypto.randomUUID(),caption:'Issue',memo:'私有笔记',mastered:true,tags:[]})
    store.add({kind:'phrase',uid:crypto.randomUUID(),caption:'PULL  request',translation:'已有翻译',tags:[]})
    tx.oncomplete=resolve
   })
   db.close()
  })
  const other=await ctx.newPage()
  await Promise.all([p.goto(study),other.goto(study)])
  await waitN(p,24);await waitN(other,24)
  const updated=await entries()
  assert.equal(updated.length,24)
  assert.equal(updated.find(r=>r.caption==='Issue').memo,'私有笔记')
  assert(updated.find(r=>r.caption==='Issue').mastered)
  assert.equal(updated.find(r=>r.caption==='PULL  request').translation,'已有翻译')
  assert(!updated.some(r=>r.caption==='sheet'))
  await other.close()
  await dot('registry');await click('#labels .root')
  p.once('dialog',d=>d.accept())
  await p.getByText('删除',{exact:true}).click()
  await waitN(p,23);await p.reload();await waitN(p,23)
  await dot('feed');await click('#memory')
  await p.locator('#compose').waitFor()
  assert(!await p.isVisible('#storyCard'))
  console.log('PASS simultaneous upgrade, old notes, duplicate handling, deleted words stay deleted, no missing scene nodes')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
