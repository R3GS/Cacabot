'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {computeBackupChecksum}=require('../backup-validator');
const {createLocalSnapshot,chooseSnapshot}=require('../local-snapshot');
function record(n){const r={snapshotSequence315:n,messages:{},tcgData:{users:{}}};r.integrity={algorithm:'sha256',value:computeBackupChecksum(r)};return r;}
test('snapshot : écriture atomique, récupération et conflit détecté',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cacabot-snapshot-'));
 try{
 const storage=createLocalSnapshot(dir);assert.equal(await storage.read(),null);
 const a=record(1),b=record(2);await storage.write(JSON.stringify(b));
 assert.deepEqual(await storage.read(),b);
 assert.equal(chooseSnapshot(a,b),b);assert.equal(chooseSnapshot(b,a),b);
 assert.throws(()=>chooseSnapshot(b,{...b,integrity:{value:'different'}}),/Conflit/);
 await assert.rejects(storage.write('{}'));
 assert.deepEqual(await storage.read(),b);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
