// For live verification, allow only byte-identical static resources from the Pages origin.
// No production profile or GitHub API is used.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {chromium}=require('playwright')
const pass=fs.readFileSync(0,'utf8').trim()
assert.ok(pass.length>=8)
const root=process.env.YUN_BUILD||'docs', live=process.argv.includes('--live')
const base=(live?'https://yundou-wang.github.io':'http://localhost')+'/yun-atlas/'
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--disable-gpu']})
 try{
 for(const mobile of [false,true]){
  const ctx=await browser.newContext({serviceWorkers:'block',hasTouch:mobile,isMobile:mobile,viewport:mobile?{width:390,height:844}:{width:1440,height:850}})
  const errors=[],served=new Set()
  await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   const name=u.pathname.slice('/yun-atlas/'.length)||'index.html'
   if(req.method()!=='GET'||!u.href.startsWith(base)||!['index.html','gate.js','dawn.png','vault.json','mark.svg'].includes(name)){
    errors.push('unexpected request')
    return r.abort()
   }
   const file=path.resolve(root,name)
   const expected=fs.readFileSync(file)
   assert.ok(!expected.includes(pass))
   if(live){
    const res=await r.fetch({maxRedirects:0,timeout:30000})
    if(res.status()!==200||!(await res.body()).equals(expected)){
     errors.push('Build mismatch '+name)
     return r.abort()
    }
    served.add(name)
    return r.fulfill({response:res})
   }
   served.add(name)
   return r.fulfill({path:file})
  })
  const p=await ctx.newPage()
  p.setDefaultTimeout(live?35000:10000)
  p.on('pageerror',e=>{errors.push(e.name);console.log(e.name,e.message.slice(0,120))})
  p.on('console',m=>{if(m.type()==='error'){errors.push('console');console.log(m.text().slice(0,110))}})
  const touch=mobile&&await ctx.newCDPSession(p)
  async function drag(closing){
   const r=await p.locator(closing?'.bead':'#open').boundingBox()
   const x=r.x+r.height/2,y=r.y+r.height/2
   const distance=closing?-(await p.locator('#rail').boundingBox()).width*.8:r.width*.65
   if(mobile){
    const send=(type,d)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:d==null?[]:[{x:x+d,y}]})
    await send('touchStart',0)
    for(let i=1;i<=9;i++)await send('touchMove',i*distance/9)
    await send('touchEnd')
   }else{
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+distance,y,{steps:10});await p.mouse.up()
   }
   await p.waitForTimeout(920)
   assert.equal(await p.locator('#sample').isDisabled(),closing)
  }
  await p.goto(base+(mobile?'#study':''))
  assert.equal(await p.locator('#point').count(),0)
  assert(!served.has('vault.json'))
  await drag(false)
  await p.fill('#sample','dummy')
  await drag(true)
  assert.equal(await p.inputValue('#sample'),'')
  await drag(false)
  await p.fill('#sample','invalid-input')
  await p.keyboard.press('Enter')
  await p.waitForFunction(()=>document.querySelector('#notice')?.textContent.includes('不正确'))
  assert.equal(await p.locator('#point').count(),0)
  await p.fill('#sample',pass)
  if(mobile)await p.locator('.bead').tap()
  else await p.keyboard.press('Enter')
  await p.waitForFunction(()=>!!document.getElementById('point')?.onclick)
  await p.waitForFunction(()=>['#photos','#studyViews'].every(sel=>{
   const a=[...document.querySelectorAll(sel+' img')]
   return a.length===5&&a.every(i=>i.naturalWidth>0)
  }))
  if(!mobile)await p.click('#englishPoint')
  await p.waitForFunction(()=>document.querySelectorAll('.studyDot').length===17)
  const audioOK=await p.evaluate(()=>new Promise(resolve=>{
   const a=new Audio(window.lakeAssets['assets/cet/GB-F-resident.mp3'])
   a.onloadedmetadata=()=>resolve(a.duration>0);a.onerror=()=>resolve(false)
   setTimeout(()=>resolve(false),4000)
  }))
  assert(audioOK)
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>document.getElementById('study').inert)
  await p.click('#point');await p.locator('#library').waitFor()
  await p.reload()
  await p.locator('#open').waitFor()
  assert.equal(await p.locator('#library').count(),0)
  // A favicon request may still be in flight after the load event.
  await ctx.unrouteAll({behavior:'wait'})
  for(const name of ['index.html','gate.js','dawn.png','vault.json'])assert.ok(served.has(name))
  assert.deepEqual(errors,[])
  console.log('PASS',live?'live':'local',mobile?'touch & #study':'desktop','bidirectional drag, reject, unlock, 10 backgrounds, 17 words, audio, return, collections, relock')
  await ctx.close()
 }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e.name,e.message.split('\n')[0].slice(0,120),e.stack.split('\n').find(l=>l.includes('gate.cjs:')));process.exitCode=1})
