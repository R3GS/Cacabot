'use strict';
const fs=require('node:fs'),path=require('node:path');
const file=process.env.CACABOT_SOCIAL_MEDIA_FILE||path.join(__dirname,'dashboard-social-media.json');
const names=new Set(["kissGifs","hugGifs","runGifs","danceGifsSolo","danceGifsDuo","insultGifs","laughGifs","rizzGifs","bangGifs","punchGifs","dieGifs","cryGifs","palarefGifs","jailarefGifs","explodeGifs","baitGifs","banGifs","chat:siamois","chat:maine coon","chat:sphynx","chat:ragdoll","chat:british shorthair","chat:chat roux","chat:chat noir","chat:chat blanc","chat:chat tigré","chat:chat calico","chat:chat tuxedo"]);
const validUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&/^(?:cdn\.discordapp\.com|media\.discordapp\.net|media\d*\.giphy\.com|media\d*\.tenor\.com|tenor\.com|i\.giphy\.com|static2\.klipy\.com)$/.test(u.hostname)&&v.length<=1024;}catch{return false;}};
let state={revision:0,pools:{}};let usage={};const usageFile=file+'.usage';let dirty=false;
try{const saved=JSON.parse(fs.readFileSync(usageFile,'utf8'));if(saved&&typeof saved==='object'&&!Array.isArray(saved))usage=saved;}catch{}
function valid(s){return s&&Number.isSafeInteger(s.revision)&&s.revision>=0&&s.pools&&Object.keys(s.pools).every(k=>names.has(k)&&Array.isArray(s.pools[k])&&s.pools[k].length<=300&&s.pools[k].every(validUrl));}
try{const s=JSON.parse(fs.readFileSync(file,'utf8'));if(valid(s))state=s;}catch{}
function apply(s){if(!valid(s)||s.revision<state.revision)return false;if(s.revision===state.revision)return true;fs.writeFileSync(file+'.tmp',JSON.stringify(s),{mode:0o600});fs.renameSync(file+'.tmp',file);state=s;return true;}
function pick(name,defaults,random=Math.random){const list=Object.hasOwn(state.pools,name)?state.pools[name]:defaults;const pool=[...new Set(list)];const url=pool.length?pool[Math.floor(random()*pool.length)]:null;if(url)record(name,url);return url;}
function active(name,defaults){return Object.hasOwn(state.pools,name)?state.pools[name]:defaults;}
function record(name,url){if(!names.has(name)||!validUrl(url))return;const key=JSON.stringify([name,url]);if(!Object.hasOwn(usage,key)&&Object.keys(usage).length>=500)return;usage[key]=(usage[key]||0)+1;dirty=true;}
function usageSnapshot(){if(dirty){fs.writeFileSync(usageFile+'.tmp',JSON.stringify(usage),{mode:0o600});fs.renameSync(usageFile+'.tmp',usageFile);dirty=false;}return usage;}
function revision(){return state.revision;}
module.exports={pick,active,apply,revision,valid,record,usageSnapshot};
