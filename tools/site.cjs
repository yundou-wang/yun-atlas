const fs=require('node:fs'),path=require('node:path')
const {randomBytes,pbkdf2Sync,createCipheriv,createDecipheriv}=require('node:crypto')
const enc=b=>b.toString('base64url'),dec=s=>Buffer.from(s,'base64url')

const root=path.resolve(__dirname,'../Yun-Dawn/Source')
const metaFile=path.resolve(__dirname,'../docs/vault.json')
const read=f=>fs.readFileSync(f,'utf8')
if(!process.argv[2])throw Error('Supply a recovery key file outside the repo. Read password from stdin.')
const keyPath=fs.realpathSync(process.argv[2])
if(keyPath.startsWith(path.resolve(__dirname,'..')+'/'))throw Error('Keep recovery key outside repository')
const owner=dec(read(keyPath).trim())
if(owner.length!==32)throw Error('Invalid recovery key')
const previous=JSON.parse(read(metaFile))
const original=unseal(owner,'recovery',previous.meta.backup)
const paths=JSON.parse(unseal(original,'manifest',previous.sealed[previous.meta.manifest]))
if(process.argv.includes('--extract')){
 if(fs.existsSync(root))throw Error('Source folder already exists, refusing to overwrite')
 fs.mkdirSync(root,{recursive:true,mode:0o700})
 for(const [file,id] of Object.entries(paths)){
  const dest=path.resolve(root,file)
  if(!dest.startsWith(root+'/'))throw Error('Bad source path')
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.writeFileSync(dest,unseal(original,file,previous.sealed[id]),{mode:0o600,flag:'wx'})
 }
 process.exit(0)
}
const secret=read(0).replace(/\r?\n$/,'')
if(secret.length<8||secret.trim()!==secret||secret===enc(owner))throw Error('Check password')
function seal(key,label,b){
 const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv)
 c.setAAD(Buffer.from(label))
 return enc(Buffer.concat([iv,c.update(b),c.final(),c.getAuthTag()]))
}
function unseal(key,label,s){
 const b=dec(s),c=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
 c.setAAD(Buffer.from(label));c.setAuthTag(b.subarray(-16))
 return Buffer.concat([c.update(b.subarray(12,-16)),c.final()])
}
const meta={version:enc(randomBytes(16)),salt:enc(randomBytes(16)),rounds:600000}
const visitor=pbkdf2Sync(secret,dec(meta.salt),meta.rounds,32,'sha256'),data=randomBytes(32)
meta.wrap=seal(visitor,'visitor',data)
meta.backup=seal(owner,'recovery',data)
const files={},sealed={}
for(const f of fs.readdirSync(root,{recursive:true})){
 if(!/^(?:[\w-]+\.(?:css|js)|index\.html|mark\.svg|assets\/(?:cet\/)?[\w-]+\.(?:webp|jpg|mp3))$/.test(f))continue
 const id=enc(randomBytes(18)),bytes=fs.readFileSync(path.join(root,f))
 files[f]=id;sealed[id]=seal(data,f,bytes)
 if(!unseal(data,f,sealed[id]).equals(bytes))throw Error(f)
}
if(!Object.keys(paths).every(f=>files[f]))throw Error('Missing files. Review changes before repacking.')
meta.manifest=enc(randomBytes(18))
sealed[meta.manifest]=seal(data,'manifest',Buffer.from(JSON.stringify(files)))
for(const [k,label,wrapped] of [[owner,'recovery',meta.backup],[visitor,'visitor',meta.wrap]]){
 if(!unseal(k,label,wrapped).equals(data))throw Error(label)
}
const payload=JSON.stringify({meta,sealed})
if(payload.includes(secret)||payload.includes(enc(owner)))throw Error('Invalid output')
if(process.argv.includes('--verify')){
 const m=previous.meta
 const visitorKey=pbkdf2Sync(secret,dec(m.salt),m.rounds,32,'sha256')
 if(!unseal(visitorKey,'visitor',m.wrap).equals(original))throw Error('Incorrect password')
 if(Object.keys(files).length!==Object.keys(paths).length)throw Error('Stale files')
 for(const [file,id] of Object.entries(paths)){
  if(!unseal(original,file,previous.sealed[id]).equals(fs.readFileSync(path.join(root,file))))throw Error('Not current: '+file)
 }
 for(const f of fs.readdirSync(path.dirname(metaFile))){
  const bytes=fs.readFileSync(path.join(path.dirname(metaFile),f))
  if(bytes.includes(secret)||bytes.includes(enc(owner)))throw Error('Unexpected plaintext in release')
 }
}else{
 const tmp=metaFile+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,payload,{mode:0o600,flag:'wx'})
 fs.renameSync(tmp,metaFile)
}
console.log(Object.keys(files).length,'encrypted files checked, both wrappers verified')
