'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {writeDurableSync}=require('../durable-json');
test('durable checkpoints replace complete files and leave no temporary file',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-durable-'));
 try{const file=path.join(dir,'state.json');writeDurableSync(file,'{"n":1}');writeDurableSync(file,'{"n":2}');assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),{n:2});assert.deepEqual(fs.readdirSync(dir),['state.json']);assert.equal(fs.statSync(file).mode&0o777,0o600);}
 finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('failed rename does not remove existing directory or leave a temp file',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cacabot-durable-'));
 try{const file=path.join(dir,'state');fs.mkdirSync(file);assert.throws(()=>writeDurableSync(file,'x'));assert.deepEqual(fs.readdirSync(dir),['state']);assert.ok(fs.statSync(file).isDirectory());}
 finally{fs.rmSync(dir,{recursive:true,force:true});}
});
