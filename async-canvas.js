'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),crypto=require('node:crypto');
function encodeCanvas(canvas,mime,options={}){
 return new Promise((resolve,reject)=>canvas.toBuffer((error,buffer)=>error?reject(error):resolve(buffer),mime,options));
}
// Derived thumbnails only: no user data is written by this helper.
async function writeCacheAtomically(file,buffer){
 await fs.mkdir(path.dirname(file),{recursive:true});
 const temp=file+'.tmp.'+process.pid+'.'+crypto.randomUUID();
 try{await fs.writeFile(temp,buffer,{flag:'wx'});await fs.rename(temp,file);}
 finally{await fs.unlink(temp).catch(error=>{if(error.code!=='ENOENT')throw error;});}
}
module.exports={encodeCanvas,writeCacheAtomically};
