// Fixed GET-only endpoints. Never follow redirects or forward upstream request URLs.
export const repositories=['Cacabot','Cacabot-Dashboard'];
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/i.test(v)?v.toLowerCase():null;
const id=v=>Number.isSafeInteger(v)&&v>0?String(v):null;
const time=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
const enumValue=(v,allowed)=>allowed.includes(v)?v:null;
export const failures=['failure','timed_out','startup_failure','action_required'];
const statuses=['queued','in_progress','completed','requested','waiting','pending'];
const conclusions=['success','failure','neutral','cancelled','skipped','timed_out','action_required','stale','startup_failure'];
const deployments=['error','failure','inactive','in_progress','queued','pending','success'];
const safeText=(v,token,n=160)=>typeof v==='string'?v.split(token).join('[masqué]').replace(/\b(?:github_pat_[A-Za-z0-9_]+|gh[pousr]_[A-Za-z0-9_]+|(?:Bearer|Basic)\s+\S+|(?:token|secret|password|api[_-]?key)\s*[:=]\s*\S+)/gi,'[masqué]').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,n):'';
export const configured=env=>typeof env?.CACABOT_GITHUB_READ_TOKEN==='string'&&env.CACABOT_GITHUB_READ_TOKEN.length>=20&&env.CACABOT_GITHUB_READ_TOKEN.length<=512&&/^[\x21-\x7e]+$/.test(env.CACABOT_GITHUB_READ_TOKEN);
function reason(status){return status===401?'auth':status===403||status===429?'limited':status===404?'unavailable':'upstream';}
async function request(fetcher,token,repo,path,etag=null){
 const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28','User-Agent':'Cacabot-Dashboard'};
 if(typeof etag==='string'&&/^W\/"[^"\r\n]{1,150}"$|^"[^"\r\n]{1,150}"$/.test(etag))headers['If-None-Match']=etag;
 // Use the portable controller rather than depending on AbortSignal.timeout in the Worker runtime.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
 try{
  const response=await fetcher('https://api.github.com/repos/R3GS/'+repo+path,{method:'GET',headers,redirect:'error',signal:controller.signal});
  if(response.status===304)return {unchanged:true};
  if(!response.ok){try{await response.body?.cancel();}catch{}return {error:reason(response.status)};}
  let raw;try{raw=await response.json();}catch{return {error:controller.signal.aborted?'timeout':'upstream'};}
  const e=response.headers.get('etag');
  return {raw,etag:typeof e==='string'&&e.length<160?e:null};
 }catch(error){
  // Only persist fixed codes; exception messages or response bodies may contain credentials.
  return {error:controller.signal.aborted||error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':/illegal invocation/i.test(error?.message||'')?'runtime':'network'};
 }finally{clearTimeout(timer);}
}
// One unauthenticated, fixed-origin probe only when all authenticated reads fail in transit.
// A response (even an HTTP error) establishes reachability, not token validity.
export async function probeGithub(fetcher,now=Date.now()){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
 try{
  const res=await fetcher('https://api.github.com/',{method:'GET',redirect:'error',headers:{Accept:'application/vnd.github+json','User-Agent':'Cacabot-Dashboard'},signal:controller.signal});
  try{await res.body?.cancel();}catch{}return {at:now,status:Number.isInteger(res.status)&&res.status>=100&&res.status<=599?res.status:null,error:null};
 }catch(error){return {at:now,status:null,error:controller.signal.aborted||error?.name==='TimeoutError'||error?.name==='AbortError'?'timeout':'network'};}
 finally{clearTimeout(timer);}
}
async function collect(fetcher,token,repo,path,previous,normalize,now){
 const result=await request(fetcher,token,repo,path,previous?.etag);
 if(result.unchanged&&previous?.items)return {...previous,asOf:now,error:null};
 if(result.error||result.unchanged)return {...(previous||{}),error:result.error||'upstream'};
 try{const items=normalize(result.raw);if(!Array.isArray(items))throw Error();return {items,asOf:now,etag:result.etag,error:null};}
 catch{return {...(previous||{}),error:'upstream'};}
}
const list=(raw,fn,max)=>{if(!Array.isArray(raw))throw Error();return raw.slice(0,max).map(fn).filter(Boolean);};
export async function collectRepository(fetcher,token,repo,previous={},now=Date.now()){
 if(!repositories.includes(repo))throw Error('repository');
 const [commits,runs,deployList]=await Promise.all([
  collect(fetcher,token,repo,'/commits?sha=main&per_page=10',previous.commits,raw=>list(raw,c=>{
   const hash=sha(c?.sha);return hash?{sha:hash,title:safeText(c.commit?.message?.split('\n')[0],token,180),at:time(c.commit?.committer?.date)}:null;
  },10),now),
  collect(fetcher,token,repo,'/actions/runs?per_page=15',previous.runs,raw=>list(raw?.workflow_runs,r=>{
   const key=id(r?.id);return key?{id:key,workflowId:id(r.workflow_id),attempt:Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0?r.run_attempt:1,name:safeText(r.name,token)||'Workflow',branch:safeText(r.head_branch,token,80),sha:sha(r.head_sha),status:enumValue(r.status,statuses),conclusion:enumValue(r.conclusion,conclusions),at:time(r.updated_at),createdAt:time(r.created_at)}:null;
  },15),now),
  collect(fetcher,token,repo,'/deployments?per_page=8',previous.deployList,raw=>list(raw,d=>{
   const key=id(d?.id);return key?{id:key,sha:sha(d.sha),environment:safeText(d.environment,token,80)||'Non précisé',at:time(d.created_at)}:null;
  },8),now)
 ]);
 let deployStatuses={};
 if(!deployList.error&&deployList.items){
  const entries=await Promise.all(deployList.items.map(async d=>[d.id,await collect(fetcher,token,repo,'/deployments/'+d.id+'/statuses?per_page=3',previous.deployStatuses?.[d.id],raw=>list(raw,s=>id(s?.id)?{id:id(s.id),state:enumValue(s.state,deployments),at:time(s.created_at)}:null,3),now)]));
  deployStatuses=Object.fromEntries(entries);
 }else deployStatuses=previous.deployStatuses||{};
 return {commits,runs,deployList,deployStatuses};
}
