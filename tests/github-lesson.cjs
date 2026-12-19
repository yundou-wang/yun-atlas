// Isolated Chromium session, all requests served from docs or blocked.
const assert=require('node:assert/strict'), path=require('node:path')
const {chromium}=require('playwright')
const {visit,root}=require('./unlock.cjs')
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
   return r.fulfill({path:path.resolve(root,name)})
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
  await visit(p,study);await waitN(p,17)
  const data=await entries()
  assert.equal(data.filter(t=>t.kind==='word').length,17)
  assert.equal(data.filter(t=>t.kind==='phrase').length,12)
  assert.equal(new Set(data.map(r=>r.uid)).size,29)
  assert.equal(new Set(data.map(r=>r.caption)).size,29)
  for(const row of data.slice(5)){
   assert.match(row.usage,/^[A-Z].+[.?!]\n.+[。？！]$/u)
   assert(row.memo.trim().length>0)
  }
  assert.deepEqual(await p.evaluate(async data=>{
   const pack=await Vault.pack(data)
   const saved=await Vault.unpack(Vault.exportFile(pack))
   return [saved.meta.items.length,WordFile.build(data).words.filter(w=>w.part).length]
  },data),[29,17])
  await visit(p);await waitN(p,17)
  console.log('PASS 12 GitHub dots + 5 originals, 29 records, reload, backup round trip, word export')
  const checks={issue:2,'pull request':0,repository:2,project:1,discussion:1,explore:1,feed:1,'MCP registry':0,Home:1,Codespaces:0,Copilot:0,Marketplace:0}
  const expected=[...Object.keys(checks),'available','resident','direction','sheet','conversation'].sort()
  const sky=()=>p.locator('.studyDot').allTextContents().then(t=>t.sort())
  assert.deepEqual(await sky(),expected)
  await click('#wordBook')
  // openSpace loads IndexedDB asynchronously after displaying the dialog.
  await p.locator('.entry').first().waitFor()
  assert.equal(await p.locator('.entry').count(),17)
  await click('#filters [data-kind=phrase]')
  assert.equal(await p.locator('.entry').count(),12)
  await esc()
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
  console.log('PASS six relation modes on all 12 GitHub nodes, available links to a saved example')
  await dot('issue')
  const rail=p.locator('#modes button')
  const x=await rail.nth(0).boundingBox(),y=await rail.nth(3).boundingBox()
  await p.mouse.move(x.x+x.width/2,x.y+x.height/2);await p.mouse.down()
  await p.mouse.move(y.x+y.width/2,y.y+y.height/2,{steps:14});await p.mouse.up()
  assert.equal(await rail.nth(3).getAttribute('aria-pressed'),'true')
  assert.deepEqual((await labels()).sort(),['raise an issue','resolve an issue'])
  await p.locator('#labels .relation').filter({hasText:'raise an issue'}).click()
  const action=text=>p.getByText(text,{exact:true}).click()
  await action('设为独立白点')
  await waitN(p,18)
  await visit(p);await waitN(p,18)
  assert((await sky()).includes('raise an issue'))
  const pinned=await entries()
  assert(await p.evaluate(async rows=>{
   const saved=await Vault.unpack(Vault.exportFile(await Vault.pack(rows)))
   return saved.meta.items.find(r=>r.caption==='raise an issue').independent===true
  },pinned))
  await dot('raise an issue');await action('收起独立白点')
  await waitN(p,17);await visit(p);await waitN(p,17)
  assert.deepEqual(await sky(),expected)
  await dot('issue');await mode(3)
  assert.deepEqual((await labels()).sort(),['raise an issue','resolve an issue'])
  await esc()
  console.log('PASS liquid drag, pin, reload, backup, unpin, collocations preserved')
  for(const [word,count] of [['pull request',5],['MCP registry',3],['Home',4],['resident',5]]){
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
  console.log('PASS 3 GitHub scenes + original, bilingual highlights, all 17 quiz answers')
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
  await visit(p,base+'?demo=five#study');await waitN(p,5)
  console.log('PASS phone layout, five-word demo isolated')
  // Recreate an older installation in the same isolated test origin.
  await visit(p,base)
  await p.evaluate(async()=>{
   localStorage.removeItem('yun.words.github.menu.v1')
   const db=await new Promise(resolve=>{
    const req=indexedDB.open('yun-atlas-lakeside-v1')
    req.onsuccess=()=>resolve(req.result)
   })
   await new Promise(resolve=>{
    const tx=db.transaction('items','readwrite'),store=tx.objectStore('items')
    store.clear()
    for(const row of demoRows())if(row.caption!=='sheet')store.add(row)
    for(const r of GitHubLesson.rows()){
     if(['issue','pull request'].includes(r.caption))continue
     if(r.caption==='raise an issue'){r.mastered=true;r.memo='手写笔记'}
     store.add(r)
    }
    store.add({kind:'word',uid:crypto.randomUUID(),caption:'Issue',memo:'私有笔记',mastered:true,tags:[]})
    store.add({kind:'phrase',uid:crypto.randomUUID(),caption:'PULL  request',translation:'已有翻译',tags:[]})
    tx.oncomplete=resolve
   })
   db.close()
  })
  const other=await ctx.newPage()
  await Promise.all([visit(p,study),visit(other,study)])
  await waitN(p,16);await waitN(other,16)
  const updated=await entries()
  assert.equal(updated.length,28)
  assert(updated.find(r=>r.caption==='raise an issue'&&r.mastered&&r.memo==='手写笔记'))
  assert.equal(updated.find(r=>r.caption==='Issue').memo,'私有笔记')
  assert(updated.find(r=>r.caption==='Issue').mastered)
  assert.equal(updated.find(r=>r.caption==='PULL  request').translation,'已有翻译')
  assert(!updated.some(r=>r.caption==='sheet'))
  await other.close()
  await dot('MCP registry');await click('#labels .root')
  p.once('dialog',d=>d.accept())
  await p.getByText('删除',{exact:true}).click()
  await waitN(p,15);await visit(p);await waitN(p,15)
  await dot('feed');await click('#memory')
  await p.locator('#compose').waitFor()
  assert(!await p.isVisible('#storyCard'))
  console.log('PASS simultaneous upgrade, old notes, duplicate handling, deleted words stay deleted, no missing scene nodes')
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
