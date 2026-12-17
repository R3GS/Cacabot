'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
// Critical synchronous checkpoints: never acknowledge before the rename and fsync.
// Preserve the old file on any failure before rename.
function writeDurableSync(file,content){
 const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true});
 const tmp=file+'.'+randomUUID()+'.tmp';let fd;
 try{
  fd=fs.openSync(tmp,'wx',0o600);
  try{fs.writeFileSync(fd,content,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);fd=undefined;}
  fs.renameSync(tmp,file);
  const d=fs.openSync(dir,'r');try{fs.fsyncSync(d);}finally{fs.closeSync(d);}
 }finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
module.exports={writeDurableSync};
