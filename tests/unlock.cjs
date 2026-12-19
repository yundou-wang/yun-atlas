// Password comes from stdin only. Test traffic is intercepted by the local suites.
const fs=require('node:fs')
const password=fs.readFileSync(0,'utf8').trim()
if(!password)throw Error('Supply the site password on stdin')
const root=process.env.YUN_BUILD||'docs'
async function visit(page,url){
 if(url)await page.goto(url)
 else await page.reload()
 if(await page.locator('#sample').count()){
  if(new URL(page.url()).origin!=='http://localhost')throw Error('Expected local test origin')
  await page.locator('#open').click()
  await page.locator('#sample').fill(password)
  await page.keyboard.press('Enter')
 }
 await page.waitForFunction(()=>!!document.getElementById('point')&&typeof Vault!=='undefined'&&typeof WordFile!=='undefined')
}
module.exports={visit,root}
