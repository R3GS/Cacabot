'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {encodeCanvas,writeCacheAtomically}=require('../async-canvas');
test('asynchronous canvas encoder preserves output and propagates errors',async()=>{
 const b=Buffer.from('image');
 assert.equal(await encodeCanvas({toBuffer(cb,mime){assert.equal(mime,'image/png');setImmediate(()=>cb(null,b));}},'image/png'),b);
 await assert.rejects(encodeCanvas({toBuffer(cb){cb(Error('encode'));}},'image/png'),/encode/);
});
test('cache replacement is atomic and leaves no temporary files',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cacabot-cache-'));
 try{const file=path.join(dir,'nested','image.png');await writeCacheAtomically(file,Buffer.from('old'));await writeCacheAtomically(file,Buffer.from('new'));assert.equal(await fs.readFile(file,'utf8'),'new');assert.deepEqual(await fs.readdir(path.dirname(file)),['image.png']);}finally{await fs.rm(dir,{recursive:true,force:true});}
});
