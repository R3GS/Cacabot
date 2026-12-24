'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const {validateBackup}=require('./backup-validator');
function sequence(record){return Number.isSafeInteger(record?.snapshotSequence315)&&record.snapshotSequence315>=0?record.snapshotSequence315:0;}
function chooseSnapshot(remote,local){
 if(!remote)return local;
 if(!local)return remote;
 const a=sequence(remote),b=sequence(local);
 if(a===b&&a>0&&remote.integrity?.value!==local.integrity?.value)throw Error('Conflit de sauvegardes de même séquence.');
 return b>a?local:remote;
}
function createLocalSnapshot(dir){
 if(!dir)return null;
 if(!path.isAbsolute(dir))throw Error('CACABOT_STATE_DIR doit être absolu.');
 const file=path.join(dir,'cacabot-snapshot.json');
 let readMetadata=null;
 return {
  async read(){
   readMetadata=null;
   let raw;
   try{raw=await fs.readFile(file,'utf8');}catch(e){if(e.code==='ENOENT'){await fs.access(dir);return null;}throw e;}
   const record=JSON.parse(raw),validation=validateBackup(record);
   if(!validation.valid||!record.integrity||!sequence(record))throw Error('Snapshot local invalide : '+validation.reason);
   const stat=await fs.stat(file).catch(()=>null);readMetadata=stat?{bytes:Buffer.byteLength(raw,'utf8'),at:Math.floor(stat.mtimeMs),sequence:sequence(record)}:null;
   return record;
  },
  metadata:()=>readMetadata,
  async write(raw){
   const record=JSON.parse(raw),validation=validateBackup(record);
   if(!validation.valid||!record.integrity||!sequence(record))throw Error('Snapshot local non valide.');
   const temp=file+'.'+crypto.randomUUID()+'.tmp';
   let created=false;
   try{
    const handle=await fs.open(temp,'wx',0o600);created=true;
    try{await handle.writeFile(raw,'utf8');await handle.sync();}finally{await handle.close();}
    await fs.rename(temp,file);
    const directory=await fs.open(dir,'r');try{await directory.sync();}finally{await directory.close();}
   }finally{if(created)await fs.unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
  }
 };
}
module.exports={createLocalSnapshot,chooseSnapshot,sequence};
