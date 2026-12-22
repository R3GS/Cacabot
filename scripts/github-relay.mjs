// Run only on a trusted default-branch GitHub Actions runner. No tokens or bodies are logged.
import {collectRepository,repositories} from './dashboard-github-client.mjs';
const repo=process.env.GITHUB_REPOSITORY?.replace(/^R3GS\//,'');
const token=process.env.GITHUB_TOKEN,secret=process.env.CACABOT_GITHUB_RELAY_SECRET;
if(!repositories.includes(repo)||process.env.GITHUB_REPOSITORY!=='R3GS/'+repo||!token||!secret||secret.length<40||secret.length>512)throw Error('Missing relay configuration');
const observedAt=Date.now();
const data=await collectRepository((input,init)=>fetch(input,init),token,repo,{},observedAt);
if(!['commits','runs','deployList'].some(key=>Array.isArray(data[key]?.items)))throw Error('GitHub API unavailable; no report sent');
// ETags are not needed by the relay receiver; transmit only normalized metadata.
for(const section of [...['commits','runs','deployList'].map(k=>data[k]),...Object.values(data.deployStatuses)])if(Object.hasOwn(section,'etag'))section.etag=null;
const payload=JSON.stringify({version:1,repository:repo,observedAt,data});
const url='https://cacabot-sync.sasha-d-dasilva.workers.dev/v1/github-relay/'+repo;
let success=false;for(let i=0;i<3;i++){
 try{const res=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:payload,redirect:'error',signal:AbortSignal.timeout(12000)});await res.body?.cancel();if(res.status===204||res.status===409){success=true;break;}if(res.status<500&&res.status!==429)throw new Error('Rejected');}catch(e){if(e.message==='Rejected')break;}
 if(i<2)await new Promise(r=>setTimeout(r,2000*(i+1)));
}
if(!success)throw Error('Dashboard relay failed');
console.log('GitHub report accepted or already superseded');
