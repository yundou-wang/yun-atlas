// Run from the repository root with Playwright and Chromium. No live requests.
const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto')
const {visit,root}=require('./unlock.cjs')
const base='http://localhost/yun-atlas/', files=new Map(), errors=[], puts=[]
const repo='/repos/yundou-wang/yun-database', prefix=repo+'/contents/yun-space/', index=prefix+'latest.json'
const git=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')
function save(k,blob){files.set(k,{name:path.basename(k),size:blob.length,sha:git(blob),blob})}
let damageUpload=false
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--disable-gpu']})
 const ctx=await b.newContext({serviceWorkers:'block'})
 ctx.on('page',q=>q.on('pageerror',e=>errors.push(e.message)))
 const p=await ctx.newPage()
 p.setDefaultTimeout(11000)
 ctx.setDefaultTimeout(12000)
 p.on('console',m=>{if(m.text().includes('Content Security Policy'))errors.push(m.text().slice(0,90))})
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),k=url.pathname
  if(req.url().startsWith(base)){
   const name=k.slice('/yun-atlas/'.length)||'index.html'
   if(!/^[\w./-]+$/.test(name)||name.includes('..'))return r.abort()
   return r.fulfill({path:path.resolve(root,name)})
  }
  if(url.origin!=='https://api.github.com')return r.abort()
  const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, PUT, OPTIONS','access-control-allow-headers':'authorization, content-type, accept'}
  const answer=(body,status=200)=>r.fulfill({status,headers,body:Buffer.isBuffer(body)?body:JSON.stringify(body)})
  if(req.method()==='OPTIONS')return answer({})
  if(k==='/user')return answer({login:'yundou-wang',id:1})
  if(k===repo)return answer({id:1500859352,private:true,owner:{id:1},full_name:'yundou-wang/yun-database'})
  if(k===repo+'/contents')return answer([])
  if(!k.startsWith(prefix))return answer({},403)
  if(k===prefix+'assets')return answer({entries:[...files.values()].filter(e=>e.name.endsWith('bin')).map(({name,size,sha})=>({name,size,sha}))})
  const old=files.get(k)
  if(req.method()==='PUT'){
   const body=req.postDataJSON()
   if(body.sha!==old?.sha)return answer({},409)
   const blob=Buffer.from(body.content,'base64')
   if(damageUpload&&k.endsWith('.bin'))blob[0]^=1
   save(k,blob);puts.push(k)
   return answer({content:{sha:git(blob)}})
  }
  if(!old)return answer({},404)
  return answer(req.headers().accept.includes('raw')?old.blob:{size:old.size,sha:old.sha})
 })
 const click=s=>p.locator(s).click()
 const wait=(s,t)=>p.waitForFunction(([s,t])=>document.querySelector(s).textContent.includes(t),[s,t]).catch(e=>{throw Error('waiting for '+s+' '+t+' '+e.message)})
 const sync=()=>wait('#cloudStatus','已同步')
 const open=async()=>{await click('#point');await click('#manager')}
 const auth=async()=>{await p.fill('#secret','github_pat_dummytest');await click('#authForm button')}
 const add=async name=>{await click('#add');await click('#types [data-kind=memo]');await p.fill('#caption',name);await click('#save');await p.locator('#browse').waitFor()}
 const photo=async phase=>{
   const src=await p.evaluate(phase=>window.lakeAssets['assets/'+phase+'.webp'],phase)
   const buffer=Buffer.from(await p.evaluate(async src=>{
    const img=new Image();img.src=src;await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=180;canvas.height=120
    canvas.getContext('2d').drawImage(img,0,0,180,120)
    return canvas.toDataURL('image/webp').split(',')[1]
   },src),'base64')
   return {name:phase+'.webp',mimeType:'image/webp',buffer}
 }
 const manifest=()=>JSON.parse(files.get(index).blob)
 try{
  await visit(p,base);await open()
  await click('#connect');await p.check('#autoCloud')

  await auth();await wait('#cloudTitle','已开启')
  await click('#back');await add('Shared');await click('#manager');await sync()
  const tab=await ctx.newPage();await visit(tab,base);await tab.click('#point')
  await click('#back')
  for(const page of [p,tab]){
    await page.locator('.entry').first().click()
    await page.getByText('编辑',{exact:true}).click()
    assert.equal(await page.inputValue('#caption'),'Shared')
  }
  await p.fill('#edit [name=memo]','A-saved-first')
  await click('#save');await click('#manager');await sync()
  assert.equal(manifest().items[0].memo,'A-saved-first')
  await tab.fill('#caption','B-updated-title')
  await tab.click('#save');await tab.locator('#browse').waitFor()
  await tab.click('#manager')
  await tab.waitForFunction(()=>document.querySelector('#cloudStatus').textContent==='已同步')
  assert.equal(manifest().items[0].caption,'B-updated-title')
  assert.equal(manifest().items[0].memo,'A-saved-first')
  console.log('PASS independent field edits survive on the server')
  const editFirst=async q=>{
   await q.click('#back')
   await q.locator('.entry').first().click()
   await q.getByText('编辑',{exact:true}).click()
  }
  await editFirst(p);await editFirst(tab)
  await tab.fill('#caption','unsaved draft')
  await p.fill('#caption','first winner')
  await click('#save');await click('#manager');await sync()
  const before=puts.length
  await tab.click('#save')
  await tab.locator('#error').filter({hasText:'未覆盖'}).waitFor()
  assert.equal(await tab.inputValue('#caption'),'unsaved draft')
  assert.equal(manifest().items[0].caption,'first winner')
  await tab.click('#cancel')
  await tab.locator('.entry').filter({hasText:'first winner'}).waitFor()
  assert.equal(puts.length,before)
  console.log('PASS competing title refused, draft and winning version retained')
  await tab.click('#add');await tab.click('#types [data-kind=memo]');await tab.fill('#caption','second record')
  await tab.click('#save');await tab.locator('#browse').waitFor();await tab.click('#manager')
  await wait('#totals','2 条记录')
  await tab.waitForFunction(()=>document.querySelector('#cloudStatus').textContent==='已同步')
  await sync()
  assert.equal(manifest().items.length,2)
  console.log('PASS other tab updates totals without reopening')
  await click('#back');await click('#add');await p.setInputFiles('#photo',await photo('day'))
  await p.fill('#caption','photo');await click('#save');await p.locator('#browse').waitFor()
  await click('#manager');await sync()
  await tab.locator('#totals').filter({hasText:'3 条记录 · 1 张图片'}).waitFor()
  assert.equal(await tab.innerText('#assetSize'),await p.innerText('#assetSize'))
  const key=[...files.keys()].find(x=>x.endsWith('.bin'))
  const original=files.get(key).blob,broken=Buffer.from(original);broken[0]^=1;save(key,broken)
  await visit(p);await open();await wait('#cloudStatus','附件与本地不符')
  console.log('PASS auto mode blocks damaged file')
  await click('#connect');await wait('#connected','尚未连接')
  await tab.locator('#connected').filter({hasText:'尚未连接'}).waitFor()
  await click('#connect');await p.uncheck('#autoCloud');await auth();await wait('#connected','yundou-wang')
  const push=async()=>{p.once('dialog',d=>d.accept());await click('#pushData')}
  const previous=files.get(index).sha
  await push();await wait('#error','附件与本地不符')
  assert.equal(files.get(index).sha,previous)
  assert(!(await p.textContent('#message')).includes('成功'))
  await click('#pullData');await wait('#error','校验失败')
  console.log('PASS same-length corruption rejected by manual backup and restore')
  files.delete(key);damageUpload=true
  await push();await wait('#error','附件与本地不符')
  assert.equal(files.get(index).sha,previous)
  files.delete(key);damageUpload=false
  await push();await wait('#message','备份成功')
  assert(files.get(key).blob.equals(original))
  await click('#pullData');await wait('#message','重复 3')
  console.log('PASS damaged upload blocked, original re-upload verified and read back')
  await tab.click('#back')
  await tab.locator('.entry').filter({hasText:'photo'}).click()
  tab.once('dialog',d=>d.accept());await tab.getByText('删除',{exact:true}).click()
  await wait('#totals','2 条记录 · 0 张图片')
  p.once('dialog',d=>d.accept());await click('#pullData');await wait('#message','已导入 1')
  await tab.locator('.entry').filter({hasText:'photo'}).waitFor()
  await wait('#totals','3 条记录 · 1 张图片')
  await click('#back')
  for(const q of [p,tab])await q.locator('.entry').filter({hasText:'photo'}).click()
  await p.getByText('编辑',{exact:true}).click()
  await p.fill('#caption','changed photo');await click('#save');await p.locator('#browse').waitFor()
  tab.once('dialog',d=>d.accept());await tab.getByText('删除',{exact:true}).click()
  await tab.locator('#error').filter({hasText:'未执行删除'}).waitFor()
  await tab.click('#back')
  for(const q of [p,tab]){
   await q.locator('.entry').filter({hasText:'changed photo'}).click()
   await q.getByText('编辑',{exact:true}).click()
  }
  await tab.fill('#caption','photo with new file')
  await click('#discard')
  const sunset=await photo('sunset');await p.setInputFiles('#photo',sunset)
  await click('#save');await p.locator('#browse').waitFor()
  await tab.click('#save');await tab.locator('#browse').waitFor()
  await tab.click('#manager')
  await tab.locator('#totals').filter({hasText:'3 条记录 · 1 张图片'}).waitFor()
  await p.locator('.entry').filter({hasText:'photo with new file'}).waitFor()
  await click('#manager');await push();await wait('#message','备份成功')
  const savedPhoto=manifest().items.find(i=>i.kind==='image')
  assert.equal(savedPhoto.caption,'photo with new file')
  assert(files.get(prefix+'assets/'+savedPhoto.asset.hash+'.bin').blob.equals(
   sunset.buffer))
  console.log('PASS stale delete blocked; simultaneous attachment and title edits kept')
  await click('#back');await click('#add');await click('#types [data-kind=file]')
  await p.setInputFiles('#photo',{name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('sample')})
  await click('#save')
  await tab.locator('#totals').filter({hasText:'4 条记录 · 1 张图片 · 1 个文档'}).waitFor()
  await click('#manager');await push();await wait('#message','备份成功')
  const doc=manifest().items.find(i=>i.kind==='file'),docKey=prefix+'assets/'+doc.asset.hash+'.bin'
  const backup=files.get(index).sha
  save(docKey,Buffer.from('broken'))
  await push();await wait('#error','附件与本地不符')
  assert.equal(files.get(index).sha,backup)
  console.log('PASS document count and same-size document corruption')
  await click('#back')
  await p.evaluate(async()=>{
   window.dispatchEvent(new Event('focus'))
   const db=await new Promise(resolve=>{
    const req=indexedDB.open('yun-atlas-lakeside-v1')
    req.onsuccess=()=>resolve(req.result)
   })
   await new Promise(resolve=>{db.transaction('items').oncomplete=resolve})
   db.close()
  })
  const like=p.locator('.like').first()
  await like.click()
  await p.locator('.like[aria-pressed="true"]').waitFor()
  await p.fill('#find','sample')
  await p.fill('#find','')
  assert.equal(await like.getAttribute('aria-pressed'),'true')
  console.log('PASS favorite survives tab focus and search')
  assert.deepEqual(errors,[])
  console.log('PASS deletion, restore and live updates without automatic mode')
 }catch(e){console.error(e.message,errors,await p.locator('#library').innerText().catch(()=>''));process.exitCode=1}
 finally{await b.close()}
})()
