'use strict';

// Synchronisation opt-in du tableau de bord. Aucun accès aux sauvegardes,
// Les lectures Discord sont bornées et réservées aux fonctionnalités activées.
const REGAIA_GUILD_ID = '720057528351850547';
const INTERVAL_MS = 30_000;
const TIMEOUT_MS = 5_000;
const LOG_DELAY_MS = 10 * 60_000;
const noop = () => {};
const {createHash}=require("node:crypto");
const {writeDurableSync}=require('./durable-json');

// On real Fetch responses, enforce the budget while reading, not after allocation.
async function readBoundedResponse(response, maxBytes) {
    if (response.body?.getReader) {
        const reader=response.body.getReader(), decoder=new TextDecoder('utf-8',{fatal:true});
        let size=0,raw='';
        try {
            for (;;) {
                const {done,value}=await reader.read();
                if(done)break;
                size+=value.byteLength;
                if(size>maxBytes)throw Error('response too large');
                raw+=decoder.decode(value,{stream:true});
            }
            return raw+decoder.decode();
        } catch(error) {
            await reader.cancel().catch(noop);
            throw error;
        } finally { reader.releaseLock(); }
    }
    const raw=typeof response.text==='function'?await response.text():JSON.stringify(await response.json());
    if(Buffer.byteLength(raw,'utf8')>maxBytes)throw Error('response too large');
    return raw;
}

class SyncConfigError extends Error {}

function readConfig(env) {
    const raw = env?.CACABOT_SYNC_URL;
    const secret = env?.CACABOT_SYNC_SECRET;
    if (!raw && !secret) return null;
    if (typeof raw !== 'string' || !raw) throw new SyncConfigError('CACABOT_SYNC_URL absente.');
    if (typeof secret !== 'string' || !secret) throw new SyncConfigError('CACABOT_SYNC_SECRET absente.');
    if (secret.length < 40) throw new SyncConfigError('CACABOT_SYNC_SECRET trop courte (minimum 40 caractères ; ' + secret.length + ' reçu(s)' + (/^[*•]+$/.test(secret) ? ', valeur masquée détectée' : '') + ').');
    if (secret.length > 512) throw new SyncConfigError('CACABOT_SYNC_SECRET trop longue.');
    if (!/^[\x21-\x7e]+$/.test(secret)) throw new SyncConfigError('CACABOT_SYNC_SECRET contient un espace ou un caractère non ASCII.');
    let url;
    try { url = new URL(raw); }
    catch { throw new SyncConfigError('CACABOT_SYNC_URL mal formée.'); }
    if (url.protocol !== 'https:') throw new SyncConfigError('CACABOT_SYNC_URL doit commencer par HTTPS.');
    if (url.pathname !== '/v1/snapshot') throw new SyncConfigError('CACABOT_SYNC_URL doit se terminer par /v1/snapshot.');
    if (url.username || url.password || url.search || url.hash || url.port) {
        throw new SyncConfigError('CACABOT_SYNC_URL contient un paramètre, un port ou des identifiants interdits.');
    }
    return { url: url.href, secret };
}

function bounded(value, max) {
    return Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
}

function buildSnapshot(client, operational, now = Date.now(), uptime = process.uptime()) {
    const guild = client.guilds.cache.get('720057528351850547');
    const ready = Boolean(operational && client.isReady() && guild && guild.available !== false);
    return {
        version: 1,
        observedAt: now,
        ready,
        members: ready ? bounded(guild.memberCount, 100000000) : null,
        pingMs: ready ? bounded(Math.round(client.ws.ping), 600000) : null,
        uptimeSeconds: bounded(Math.floor(uptime), 1000000000) ?? 0
    };
}

const MEMBERS_INTERVAL_MS = 5 * 60_000;
const MEMBERS_RETRY_MS = 60_000;
const MEMBERS_LIMIT = 1000;
const MEMBERS_MAX_BYTES = 768000;
const metric = value => bounded(value, 1000000000);
// An absent entry in a loaded sparse counter means zero, not an absent source.
const counterMetric=(source,id,key)=>{
    if(!source||typeof source!=='object'||Array.isArray(source))return null;
    if(!Object.hasOwn(source,id))return 0;
    return metric(key===undefined?source[id]:source[id]?.[key]);
};
const ROULETTE_COUNTERS=['tirages','bonus','malus','rien'];
function readRouletteCounters(source,id){
    if(!(source instanceof Map))return null;
    if(!source.has(id))return [0,0,0,0]; // Same default as !roulette stats.
    return ROULETTE_COUNTERS.map(k=>metric(source.get(id)?.[k]));
}
function sumRouletteCounter(source,key){
    if(!(source instanceof Map)||!ROULETTE_COUNTERS.includes(key))return null;
    let sum=0;
    for(const entry of source.values()){
        const value=metric(entry?.[key]);
        if(value===null)return null;
        sum+=value;
    }
    return bounded(sum,1000000000000);
}
function countOwnedCards(cards){
    if(!cards||typeof cards!=='object'||Array.isArray(cards))return null;
    const quantities=Object.values(cards);
    if(quantities.some(q=>!Number.isSafeInteger(q)||q<0))return null;
    return metric(quantities.filter(q=>q>0).length);
}
function cleanName(value,fallback) {
    const cleaned=typeof value==='string'?value.replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,100):'';
    return cleaned||fallback;
}
function memberAvatar(member) {
    try {
        const url=new URL(member.displayAvatarURL({size:64,extension:'webp',forceStatic:true}));
        if(url.origin!=='https://cdn.discordapp.com'||url.username||url.password||url.hash||
          !/^\/(?:avatars\/\d{17,20}\/|guilds\/\d{17,20}\/users\/\d{17,20}\/avatars\/|embed\/avatars\/)[\w-]+\.(?:png|webp|jpg|gif)$/.test(url.pathname)||
          (url.search&&!/^\?size=\d{2,4}$/.test(url.search))||url.href.length>240)return null;
        return url.href;
    } catch {return null;}
}
const INVENTORY_KEYS=["booster","weeklyBooster","communityBooster","masterBooster","fiveCardBooster","luckyBooster","holoTransform","negativeTransform","halfCooldown","secondChance","godPackBoost","focus","festiveBooster"];
const ROULETTE_INVENTORY_KEYS=["bouclier_1","bouclier_5","freeRoll1Min","ticketSkip","trefle20","eponge","miniHH","pityBoost","coupTriple","superBouclier","redirectChoix5","redirectChoix","redirectBonusChoix","partageBonus","pseudoChoix","pseudoLockSemaine","echangeurPoison","diviseur","epingleSalon","palierUltime"];
function readRouletteInventory(inv){
    const entries=ROULETTE_INVENTORY_KEYS.map(k=>[k,metric(inv?.[k]??0)]);
    return entries.some(([,v])=>v===null)?null:Object.fromEntries(entries);
}
function readBattlePass(p){
    if(!p||!Number.isSafeInteger(p.niveau)||p.niveau<1||p.niveau>25||!Number.isSafeInteger(p.xp)||p.xp<0||p.xp>(p.niveau===25?500:499)||!Array.isArray(p.paliersReclames)||!p.paliersReclames.every(n=>Number.isSafeInteger(n)&&n>=1&&n<=25))return null;
    const claimed=[...new Set(p.paliersReclames)].sort((a,b)=>a-b);
    const skipped=[...new Set(Array.isArray(p.paliersIgnoresAdmin)?p.paliersIgnoresAdmin:[])].filter(n=>Number.isSafeInteger(n)&&n>=1&&n<=25&&!claimed.includes(n)).sort((a,b)=>a-b);
    return {level:p.niveau,xp:p.xp,claimed,skipped};
}
function buildMembersSnapshot(client,data,now=Date.now()) {
    const guild=client.guilds.cache.get(REGAIA_GUILD_ID);
    if(!data||!client.isReady()||!guild||guild.available===false||!guild.members?.cache)return null;
    const total=bounded(guild.memberCount,100000000);
    if(total===null)return null;
    const hasRouletteInventory=data.rouletteInventory instanceof Map&&['rouletteStats','rouletteRules','warns'].every(k=>typeof data[k]==='function');
    const hasBattlePass=hasRouletteInventory&&data.battle&&typeof data.battle==='object';
    const hasItemOrder=hasBattlePass&&typeof data.rouletteItemStatus==='function';
    const hasArcade=hasItemOrder&&typeof data.arcadeStats==='function';
    const members=[];
    for(const member of guild.members.cache.values()){
        if(members.length>=Math.min(total,MEMBERS_LIMIT))break;
        const id=member.id;
        if(typeof id!=='string'||!/^\d{17,20}$/.test(id)||!member.user)continue;
        const u=data.tcg?.[id],bp=data.battle?.[id];
        const statsKnown=!member.user.bot;
        const username=cleanName(member.user.username,id);
        members.push({
            id,displayName:cleanName(member.displayName,username),username,bot:Boolean(member.user.bot),
            joinedAt:bounded(member.joinedTimestamp,now+30000),avatar:memberAvatar(member),
            messages:statsKnown?counterMetric(data.messages,id):metric(data.botActivity?.total?.[id]),
            today:statsKnown?counterMetric(data.today,id):Object.hasOwn(data.botActivity?.total||{},id)?counterMetric(data.botActivity?.today,id):null,
            points:u?metric(u.points):null,gems:u?metric(u.gems):null,
            cards:countOwnedCards(u?.cards),
            motus:statsKnown?counterMetric(data.motus,id,"victoires"):null,
            rebus:statsKnown?counterMetric(data.rebus,id,"victoires"):null,
            pendu:statsKnown?counterMetric(data.pendu,id,"victoires"):null,
            bpLevel:bp?metric(bp.niveau):null,
            ...(hasArcade?{arcadeStats:statsKnown?data.arcadeStats(id):null}:{}),
            ...(hasItemOrder?{rouletteItemOrder:statsKnown?[...new Set([...Object.keys(data.rouletteInventory.get(id)||{}).filter(k=>ROULETTE_INVENTORY_KEYS.includes(k)),...ROULETTE_INVENTORY_KEYS])].sort((a,b)=>data.rouletteItemStatus(id,a)-data.rouletteItemStatus(id,b)):null}:{}),
            ...(hasBattlePass?{battlePass:statsKnown?readBattlePass(bp):null}:{}),
            inventory:u&&u.inventory&&statsKnown?INVENTORY_KEYS.map(k=>metric(k==='festiveBooster'?(u.inventory[k]??0):u.inventory[k])):null,
            timeoutUntil:statsKnown?bounded(member.communicationDisabledUntilTimestamp>now?member.communicationDisabledUntilTimestamp:0,now+29*86400000):null,
            canTimeout:statsKnown&&member.id!==guild.ownerId&&member.id!=='436218312574107658'&&member.moderatable===true,
            ...(typeof data.rouletteRules==='function'?{roulette:statsKnown?data.rouletteRules(id):null}:{}),
            ...(hasRouletteInventory?{rouletteInventory:statsKnown?readRouletteInventory(data.rouletteInventory.get(id)):null}:{}),
            ...(typeof data.rouletteStats==='function'?{rouletteStats:statsKnown?data.rouletteStats(id):null}:{}),
            ...(typeof data.warns==='function'?{warns:statsKnown?data.warns(id).filter(x=>Number.isSafeInteger(x?.id)&&x.id>=0&&x.id<=999999999&&Number.isSafeInteger(x.timestamp)&&x.timestamp>0&&x.timestamp<=now+30000).slice(0,20).map(x=>[x.id,x.timestamp]):null}:{})
        });
    }
    const complete=members.length===total&&guild.members.cache.size===total;
    return {version:hasArcade?9:hasItemOrder?8:hasBattlePass?7:hasRouletteInventory?6:typeof data.rouletteStats==='function'&&typeof data.rouletteRules==='function'&&typeof data.warns==='function'?5:typeof data.rouletteRules==='function'&&typeof data.warns==='function'?4:typeof data.rouletteRules==='function'?3:2,observedAt:now,total,complete,members};
}

// Keep recent reports in every packet and rotate the historical archive across successful packets.
function bugWindow(bugs,cursor=0){
    if(!Array.isArray(bugs))return {bugs:[],next:0};
    const budget=240000;
    if(bugs.length<=1000&&Buffer.byteLength(JSON.stringify(bugs))<=budget)return {bugs,next:0};
    const sorted=[...bugs].sort((a,b)=>(b.timestamp||0)-(a.timestamp||0));
    const selected=[];let size=2;
    const add=b=>{const n=Buffer.byteLength(JSON.stringify(b))+1;if(size+n>budget||selected.length>=1000)return false;selected.push(b);size+=n;return true;};
    const recent=sorted.slice(0,20);for(const b of recent)add(b);
    const old=sorted.slice(20);let index=old.length?cursor%old.length:0;
    for(let i=0;i<old.length;i++){if(!add(old[index]))break;index=(index+1)%old.length;}
    return {bugs:selected,next:index};
}

function startDashboardSync({
    client, isOperational = () => true, getMembersData = null, getSystemData = null, acknowledgeTechnical = null, getCommunityData = null, getToolsData = null, executeToolsAction = null, executeAction = null, env = process.env, fetchImpl = globalThis.fetch,
    logger = console, setIntervalImpl = setInterval, clearIntervalImpl = clearInterval,
    now = Date.now, uptime = process.uptime
}) {
    let config;
    const log = (level, message) => {
        try { logger[level]?.('[DASHBOARD] ' + message); } catch {}
    };
    try { config = readConfig(env); }
    catch (error) {
        log('warn', 'Synchronisation désactivée : ' + (error instanceof SyncConfigError ? error.message : 'configuration invalide.'));
        return noop;
    }
    if (!config) return noop;
    if (typeof fetchImpl !== 'function') {
        log('warn', 'Synchronisation désactivée : fetch indisponible.');
        return noop;
    }
    let stopped = false;
    const fs=require('node:fs'),path=require('node:path');
    const movementFile=env.CACABOT_MOVEMENTS_FILE||path.join(__dirname,'dashboard-member-movements.json');
    let movementQueue=[],movementFileReadable=true;
    try{const saved=JSON.parse(fs.readFileSync(movementFile,'utf8'));if(!Array.isArray(saved))throw Error('invalid queue');movementQueue=saved;}catch(error){if(error.code!=='ENOENT'){movementFileReadable=false;log('warn','Lecture de la file des mouvements impossible ; fichier conservé.');}}
    const validMovementShape=p=>!!p&&Object.keys(p).length===6&&typeof p.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(p.id)&&typeof p.memberId==='string'&&/^\d{17,20}$/.test(p.memberId)&&typeof p.name==='string'&&p.name.length>0&&p.name.length<=100&&['join','leave'].includes(p.kind)&&Number.isSafeInteger(p.at)&&p.at>0&&(p.joinedAt===null||Number.isSafeInteger(p.joinedAt)&&p.joinedAt>0&&p.joinedAt<=p.at);
    function quarantineMovement(p){
        const file=movementFile+'.invalid.json';let old=[];
        try{old=JSON.parse(fs.readFileSync(file,'utf8'));if(!Array.isArray(old))throw Error('invalid quarantine');}catch(error){if(error.code!=='ENOENT')throw error;}
        if(!old.some(x=>JSON.stringify(x)===JSON.stringify(p)))writeDurableSync(file,JSON.stringify([...old,p]));
        log('warn','Mouvement invalide isolé localement pour vérification.');
    }
    function persistMovements(){
        try{if(!movementFileReadable)return false;writeDurableSync(movementFile,JSON.stringify(movementQueue));return true;}
        catch{log('warn','Sauvegarde locale des mouvements impossible.');return false;}
    }
    let movementActive=null,lastMovementFailure=-Infinity,nextMovementRetryAt=0;
    function recordMovement(member,kind){
        if(stopped||member.guild?.id!==REGAIA_GUILD_ID||member.user?.bot||!/^\d{17,20}$/.test(member.id))return;
        const at=now();
        if(movementQueue.length>=10000){log('warn','Historique des mouvements saturé.');return;}
        movementQueue.push({id:require('node:crypto').randomUUID(),memberId:member.id,name:cleanName(member.displayName||member.user?.username,member.id),kind,at,joinedAt:Number.isSafeInteger(member.joinedTimestamp)&&member.joinedTimestamp>0&&member.joinedTimestamp<=at?member.joinedTimestamp:null});
        persistMovements();
        void movementTick();
    }
    const onJoin=m=>recordMovement(m,'join'),onLeave=m=>recordMovement(m,'leave');
    client.on?.('guildMemberAdd',onJoin);client.on?.('guildMemberRemove',onLeave);
    async function movementTick(){
        if(stopped||movementActive||!movementQueue.length||!movementFileReadable||now()<nextMovementRetryAt)return;
        const controller=new AbortController();movementActive=controller;
        const timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);timeout.unref?.();
        try{
            while(movementQueue.length&&!validMovementShape(movementQueue[0])){
                quarantineMovement(movementQueue[0]);
                const invalid=movementQueue.shift();
                if(!persistMovements()){movementQueue.unshift(invalid);return;}
            }
            if(!movementQueue.length)return;
            const endpoint=new URL(config.url);endpoint.pathname='/v1/member-movements';
            const response=await fetchImpl(endpoint.href,{method:'POST',headers:{authorization:'Bearer '+config.secret,'content-type':'application/json'},body:JSON.stringify(movementQueue[0]),redirect:'error',signal:controller.signal});
            if(response.body)await response.body.cancel().catch(noop);
            if(stopped)return;
            if(response.status!==204)throw Error('HTTP '+response.status);
            const sent=movementQueue.shift();if(!persistMovements()){movementQueue.unshift(sent);nextMovementRetryAt=now()+INTERVAL_MS;}
        }catch{
            nextMovementRetryAt=now()+INTERVAL_MS;
            if(!stopped&&now()-lastMovementFailure>=LOG_DELAY_MS){lastMovementFailure=now();log('warn','Historique des mouvements indisponible, nouvel essai automatique.');}
        }
        finally{clearTimeout(timeout);movementActive=null;}
    }
    let active = null;
    let lastFailure = -Infinity;
    let membersActive = null, nextMembersAt = 0, lastMembersFailure = -Infinity, membersConnected = false;
    let connected = false;
    let actionActive=false, actionController=null, reportPending=null, lastActionFailure=-Infinity;
    const actionJournalFile=env.CACABOT_ACTION_REPORT_FILE||(env===process.env?path.join(__dirname,'dashboard-action-report.json'):null);
    let actionJournalReadable=true;
    function storeActionReport(report){
        if(actionJournalFile)writeDurableSync(actionJournalFile,JSON.stringify(report));
    }
    if(actionJournalFile){
        try{
            reportPending=JSON.parse(fs.readFileSync(actionJournalFile,'utf8'));
            if(reportPending!==null&&(!['/v1/actions/result','/v1/collection/result'].includes(reportPending?.path)||!reportPending.body||typeof reportPending.body.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(reportPending.body.id)||!['success','rejected','uncertain'].includes(reportPending.body.state)||typeof reportPending.body.result!=='string'))throw Error('invalid receipt');
        }catch(error){if(error.code!=='ENOENT'){actionJournalReadable=false;log('warn','Journal administratif illisible ; actions suspendues sans effacer le fichier.');}}
    }
    let communityActive=null,nextCommunityAt=0,lastCommunityFailure=-Infinity,communityConnected=false;
    let systemActive=null, nextSystemAt=0, lastSystemFailure=-Infinity, systemConnected=false;
    const fail = (status) => {
        if (stopped) return;
        const at = now();
        if (connected || at - lastFailure >= LOG_DELAY_MS) {
            log('warn', 'Synchronisation indisponible' + (status ? ' (HTTP ' + status + ')' : '') + '. Nouvel essai automatique.');
            lastFailure = at;
        }
        connected = false;
    };
    async function tick() {
        if (stopped || active) return;
        const controller = new AbortController();
        active = controller;
        const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
        timeout.unref?.();
        try {
            const payload = buildSnapshot(client, isOperational(), now(), uptime());
            const response = await fetchImpl(config.url, {
                method: 'POST',
                headers: { authorization: 'Bearer ' + config.secret, 'content-type': 'application/json' },
                body: JSON.stringify(payload),
                redirect: 'error',
                signal: controller.signal
            });
            // Ne jamais lire ou journaliser un corps distant.
            if (response.body) await response.body.cancel().catch(noop);
            if (stopped) return;
            if (response.status !== 204) {
                // Un redémarrage rapproché peut être rejeté par l'anti-doublon.
                if (response.status !== 409) fail(response.status);
            } else if (!connected) {
                connected = true;
                log('info', 'Synchronisation connectée.');
            }
        } catch { fail(); }
        finally {
            clearTimeout(timeout);
            if (active === controller) active = null;
        }
    }
    async function membersTick(actionId) {
        if(stopped||membersActive||typeof getMembersData!=='function'||now()<nextMembersAt)return;
        let controller=null;
        let timeout=null;
        const failMembers=(status)=>{
            if(stopped)return;
            const at=now();
            nextMembersAt=at+MEMBERS_RETRY_MS;
            if(membersConnected||at-lastMembersFailure>=LOG_DELAY_MS){
                log('warn','Synchronisation des membres indisponible'+(status?' (HTTP '+status+')':'')+'. Nouvel essai automatique.');
                lastMembersFailure=at;
            }
            membersConnected=false;
        };
        try {
            if(!isOperational())return;
            const payload=buildMembersSnapshot(client,getMembersData(),now());
            if(!payload)return;
            const body=JSON.stringify(payload);
            if(Buffer.byteLength(body,'utf8')>MEMBERS_MAX_BYTES){failMembers();return;}
            controller=new AbortController();membersActive=controller;
            timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);timeout.unref?.();
            const endpoint=new URL(config.url);endpoint.pathname='/v1/members';
            const response=await fetchImpl(endpoint.href,{
                method:'POST',headers:{...(actionId?{'x-dashboard-action':actionId}:{}),authorization:'Bearer '+config.secret,'content-type':'application/json'},
                body,redirect:'error',signal:controller.signal
            });
            if(response.body)await response.body.cancel().catch(noop);
            if(stopped)return;
            if(response.status===204){
                if(actionId===pendingMembersAction)pendingMembersAction=null;
                nextMembersAt=now()+MEMBERS_INTERVAL_MS;
                if(!membersConnected){membersConnected=true;log('info','Synchronisation des membres connectée.');}
            }else if(response.status===409){nextMembersAt=now()+MEMBERS_RETRY_MS;}
            else failMembers(response.status);
        }catch{failMembers();}
        finally{
            if(timeout)clearTimeout(timeout);
            if(membersActive===controller)membersActive=null;
        }
    }
    let toolsActive=null,nextToolsAt=0,toolsJob=null,toolsReceipt=null,toolsReceiptCommunity=false,bugWindowCursor=0,lastLargeConsultationDigest=null,lastLargeConsultationAt=0,lastToolsFailure=-Infinity;
    async function toolsTick(){
        if(stopped||toolsActive||!getToolsData||!executeToolsAction||!isOperational()||now()<nextToolsAt)return;
        nextToolsAt=now()+30000;
        const controller=new AbortController();toolsActive=controller;
        let timeout,actionFailed=false;
        try{
            if(toolsJob&&!toolsReceipt){
                try{toolsReceipt=await executeToolsAction(toolsJob);toolsReceiptCommunity=/^(ama|suggestion):/.test(toolsJob.op||"");toolsJob=null;}
                catch{actionFailed=true;if(now()-lastToolsFailure>=LOG_DELAY_MS){lastToolsFailure=now();log('warn','Action des outils différée ; nouvel essai automatique.');}}
            }
            if(stopped)return;
            timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);timeout.unref?.();
            const endpoint=new URL(config.url);endpoint.pathname='/v1/tools';
            const payload={version:1,observedAt:now(),...getToolsData(),receipt:toolsReceipt};
            const window=bugWindow(payload.bugs,bugWindowCursor);payload.bugs=window.bugs;
            const omitConsultations=()=>{delete payload.consultations;if(toolsReceiptCommunity&&toolsReceipt?.state==='success')payload.receipt=null;};
            if(!payload.consultations)omitConsultations();
            const request=body=>fetchImpl(endpoint.href,{method:'POST',headers:{authorization:'Bearer '+config.secret,'content-type':'application/json'},body,redirect:'error',signal:controller.signal});
            let body=JSON.stringify(payload),largeDigest=null;
            if(payload.consultations&&Buffer.byteLength(body,'utf8')>1500000){
                largeDigest=createHash('sha256').update(JSON.stringify(payload.consultations)).digest('hex');
                if(largeDigest===lastLargeConsultationDigest&&now()-lastLargeConsultationAt<90000&&!(toolsReceiptCommunity&&toolsReceipt?.state==='success')){omitConsultations();body=JSON.stringify(payload);}
            }
            if(Buffer.byteLength(JSON.stringify({...payload,consultations:undefined}),'utf8')>1500000)throw Error('size');
            if(Buffer.byteLength(body,'utf8')>8000000&&payload.consultations){omitConsultations();body=JSON.stringify(payload);if(now()-lastToolsFailure>=LOG_DELAY_MS){lastToolsFailure=now();log('warn','Instantané communautaire trop volumineux ; outils personnels conservés.');}}
            if(Buffer.byteLength(body,'utf8')>(payload.consultations?8000000:1500000))throw Error('size');
            let r=await request(body);
            // Old Sync versions or an invalid optional community projection must not interrupt personal tools.
            if([400,413,502,503,504].includes(r.status)&&payload.consultations){
                if(r.body)await r.body.cancel().catch(noop);
                omitConsultations();r=await request(JSON.stringify(payload));
                if(now()-lastToolsFailure>=LOG_DELAY_MS){lastToolsFailure=now();log('warn','Instantané communautaire refusé ; outils personnels conservés.');}
            }
            if(!r.ok)throw Error('HTTP '+r.status);
            const response=JSON.parse(await readBoundedResponse(r,1500000));if(!response||!Object.hasOwn(response,'job'))throw Error('invalid response');
            bugWindowCursor=window.next;
            if(largeDigest&&payload.consultations){lastLargeConsultationDigest=largeDigest;lastLargeConsultationAt=now();}
            if(payload.receipt||!response.job||response.job.id!==toolsReceipt?.id){toolsReceipt=null;toolsReceiptCommunity=false;}
            toolsJob=toolsReceipt?null:response.job;
            if(toolsJob&&!actionFailed)nextToolsAt=0;
        }catch{if(!stopped&&now()-lastToolsFailure>=LOG_DELAY_MS){lastToolsFailure=now();log('warn','Synchronisation des outils indisponible ; nouvel essai automatique.');}}
        finally{clearTimeout(timeout);toolsActive=null;}
    }
    async function communityTick(){
        if(stopped||communityActive||typeof getCommunityData!=='function'||now()<nextCommunityAt)return;
        nextCommunityAt=now()+60000;
        let controller=null,timeout=null;
        try{
            if(!isOperational())return;
            controller=new AbortController();communityActive=controller;
            const data=await getCommunityData();if(!data||stopped)return;
            const packet={...data,version:1,observedAt:now()};
            const body=JSON.stringify(packet);
            if(Buffer.byteLength(body,'utf8')>1600000)throw Error('size');
            timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);timeout.unref?.();
            const endpoint=new URL(config.url);endpoint.pathname='/v1/community';
            const send=body=>fetchImpl(endpoint.href,{method:'POST',headers:{authorization:'Bearer '+config.secret,'content-type':'application/json'},body,redirect:'error',signal:controller.signal});
            let response=await send(body);
            if(response.body)await response.body.cancel().catch(noop);
            // During a rolling upgrade the previous Sync may reject new optional statistics.
            if(response.status===400&&(Object.hasOwn(packet,'voiceDates')||Object.hasOwn(packet,'suggestionCounts'))){
                const {voiceDates,suggestionCounts,...legacy}=packet;
                response=await send(JSON.stringify(legacy));
                if(response.body)await response.body.cancel().catch(noop);
            }
            if(response.status!==204&&response.status!==409)throw Error('HTTP '+response.status);
            if(!communityConnected){communityConnected=true;log('info','Synchronisation communautaire connectée.');}
        }catch(error){
            const status=/^HTTP (\d{3})$/.exec(error?.message||'')?.[1];
            if(!stopped&&(communityConnected||now()-lastCommunityFailure>=LOG_DELAY_MS)){lastCommunityFailure=now();log('warn','Synchronisation communautaire indisponible'+(status?' (HTTP '+status+')':'')+'. Nouvel essai automatique.');}
            communityConnected=false;
        }finally{if(timeout)clearTimeout(timeout);if(communityActive===controller)communityActive=null;}
    }
    async function systemTick(actionId){
        if(stopped||systemActive||typeof getSystemData!=='function'||now()<nextSystemAt)return;
        let controller=null,timeout=null;
        const failSystem=status=>{
            if(stopped)return;
            nextSystemAt=now()+60000;
            if(systemConnected||now()-lastSystemFailure>=LOG_DELAY_MS){
                log('warn','Synchronisation technique indisponible'+(status?' (HTTP '+status+')':'')+'. Nouvel essai automatique.');
                lastSystemFailure=now();
            }
            systemConnected=false;
        };
        try{
            if(!isOperational())return;
            const data=getSystemData();if(!data)return;
            const metrics={};
            for(const key of ["rssMb","heapMb","healthScore","interactions","errors","expired","backupErrors","renderRunning","renderQueued","backupRunning","backupWaiting","lastSavedAt","localBackup","remoteRetry","sequence","rouletteRolls","rouletteBonus","rouletteMalus","rouletteNothing","roulettePlayers","rouletteCooldowns","warningCount","warnedMembers","timeoutCount","catalogCards","registeredAccounts","activeTrades","arcadeReady"])metrics[key]=bounded(data.metrics?.[key],key==='lastSavedAt'?now()+30000:1000000000000);
            const basePayload={version:data.settings&&data.history?3:data.settings?2:1,observedAt:now(),metrics,next:data.next,week:data.week,...(data.settings?{settings:data.settings}:{}),...(data.settings&&data.history?{history:Object.fromEntries(['members','pingMs','messagesToday',...(Object.hasOwn(data.history,'boostersOpened')?['boostersOpened']:[])].map(k=>[k,bounded(data.history[k],1000000000)]))}:{})};
            let body=JSON.stringify({...basePayload,...(data.technical?{technical:data.technical}:{})});
            if(Buffer.byteLength(body,'utf8')>16000){failSystem();return;}
            controller=new AbortController();systemActive=controller;
            timeout=setTimeout(()=>controller.abort(),TIMEOUT_MS);timeout.unref?.();
            const endpoint=new URL(config.url);endpoint.pathname='/v1/system';
            const send=body=>fetchImpl(endpoint.href,{method:'POST',headers:{...(actionId?{'x-dashboard-action':actionId}:{}),authorization:'Bearer '+config.secret,'content-type':'application/json'},body,redirect:'error',signal:controller.signal});
            let response=await send(body);
            if(response.status===400&&data.technical){if(response.body)await response.body.cancel().catch(noop);response=await send(JSON.stringify(basePayload));}
            if(response.body)await response.body.cancel().catch(noop);
            if(response.status===204&&response.headers?.get('x-cacabot-technical')==='stored'&&data.technical)acknowledgeTechnical?.(data.technical);
            if(stopped)return;
            if(response.status===204||response.status===409){
                if(response.status===204&&actionId===pendingSystemAction)pendingSystemAction=null;
                nextSystemAt=now()+(response.status===409&&actionId?MEMBERS_RETRY_MS:60000);
                if(response.status===204&&!systemConnected){systemConnected=true;log('info','Synchronisation technique connectée.');}
            }else failSystem(response.status);
        }catch{failSystem();}
        finally{if(timeout)clearTimeout(timeout);if(systemActive===controller)systemActive=null;}
    }
    async function actionRequest(path,payload){
        const controller=new AbortController();actionController=controller;
        const timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);timer.unref?.();
        try{
            const endpoint=new URL(config.url);endpoint.pathname=path;
            const response=await fetchImpl(endpoint.href,{method:'POST',headers:{authorization:'Bearer '+config.secret,'content-type':'application/json'},body:JSON.stringify(payload),redirect:'error',signal:controller.signal});
            if(path.endsWith('/claim')&&response.status===200){
                const raw=await readBoundedResponse(response,path==='/v1/announcements/claim'?32000:2048);
                return {status:200,data:JSON.parse(raw)};
            }
            if(response.body)await response.body.cancel().catch(noop);
            return {status:response.status};
        }finally{clearTimeout(timer);if(actionController===controller)actionController=null;}
    }
    async function actionTick(){
        if(stopped||actionActive||!actionJournalReadable||typeof executeAction!=='function')return;
        actionActive=true;
        try{
            if(!reportPending){
                if(!isOperational())return;
                const r=await actionRequest('/v1/actions/claim',{version:3});
                if(r.status===204)return;
                if(r.status!==200)throw Error('claim failed');
                const a=r.data;
                if(!a||typeof a.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(a.id))return;
                if(stopped)return;
                const resultPath=a.queue==='collection'?'/v1/collection/result':'/v1/actions/result';
                // Write the claim intent before executing anything. A crash may leave an
                // uncertain result, but never causes the action to execute twice.
                reportPending={path:resultPath,body:{state:'uncertain',result:'unknown',id:a.id}};
                storeActionReport(reportPending);
                let result;
                if(!isOperational())result={state:'rejected',result:'not_ready'};
                else if(!Number.isSafeInteger(a.expiresAt)||now()>=a.expiresAt)result={state:'rejected',result:'expired'};
                else try{result=await executeAction(a);}catch{result={state:'uncertain',result:'unknown'};}
                reportPending={path:resultPath,body:{...result,id:a.id}};
                storeActionReport(reportPending);

            }
            if(stopped)return;
            const r=await actionRequest(reportPending.path,reportPending.body);
            if(r.status===204||r.status===409){
                if(reportPending.body.state!=='rejected'){
                    nextMembersAt=0;
                    nextSystemAt=0;
                }
                const actionId=reportPending.body.state==='success'?reportPending.body.id:null;
                storeActionReport(null);
                reportPending=null;
                return actionId;
            }
            throw Error('report failed');
        }catch{
            if(!stopped&&now()-lastActionFailure>=LOG_DELAY_MS){lastActionFailure=now();log('warn','Canal administratif indisponible. Aucune action réclamée ne sera rejouée automatiquement.');}
        }finally{actionActive=false;}
    }
    let announcementReport=null;
    async function announcementTick(){
        if(stopped||typeof getCommunityData!=='function'||!isOperational()||!client.isReady())return;
        try{
            if(!announcementReport){
                const r=await actionRequest('/v1/announcements/claim',{version:1});
                if(r.status===204)return;
                if(r.status!==200)throw Error('announcement claim HTTP '+r.status);
                const a=r.data;
                if(!a||typeof a.id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(a.id))return;
                let state='rejected';
                if(a.confirm===true&&Number.isSafeInteger(a.expiresAt)&&now()<a.expiresAt&&typeof a.channel==='string'&&/^\d{17,20}$/.test(a.channel)&&typeof a.title==='string'&&a.title.length<=256&&typeof a.body==='string'&&a.body.trim()&&a.body.length<=4096&&typeof a.footer==='string'&&a.footer.length<=2048&&a.title.length+a.body.length+a.footer.length<=6000&&typeof a.color==='string'&&/^#[0-9a-f]{6}$/i.test(a.color)){
                    const guild=client.guilds.cache.get(REGAIA_GUILD_ID);
                    const channel=guild?.channels.cache.get(a.channel)||await guild?.channels.fetch(a.channel).catch(()=>null);
                    if(guild?.available!==false&&channel&&[0,5].includes(channel.type)&&guild.members?.me&&channel.permissionsFor?.(guild.members.me)?.has(['ViewChannel','SendMessages','EmbedLinks'])&&now()<a.expiresAt&&!stopped&&isOperational()&&client.isReady()){
                        try{await channel.send({embeds:[{...(a.title?{title:a.title}:{}),description:a.body,color:parseInt(a.color.slice(1),16),...(a.footer?{footer:{text:a.footer}}:{})}],allowedMentions:{parse:[]},nonce:a.id.replace(/-/g,'').slice(0,24),enforceNonce:true});state='success';}catch{state='uncertain';}
                    }
                }
                announcementReport={id:a.id,state};
            }
            const result=await actionRequest('/v1/announcements/result',announcementReport);
            if(result.status===204||result.status===409)announcementReport=null;
            else throw Error('announcement result HTTP '+result.status);
        }catch(error){if(!stopped&&now()-lastActionFailure>=LOG_DELAY_MS){lastActionFailure=now();log('warn','Publication Discord : '+error.message);}}
    }
    // Publish snapshots after the result, so an older in-flight upload
    // cannot postpone the refresh for another five minutes.
    let nextMediaAt=0,mediaActive=null,nextPreviewAt=0,previewActive=false,pendingPreviews=[],importActive=false,pendingImport=null,importRetryAt=0;
    async function mediaTick(){
        if(stopped||mediaActive||now()<nextMediaAt||!isOperational()||typeof executeAction!=='function')return;
        nextMediaAt=now()+60000;
        const controller=new AbortController();mediaActive=controller;
        const timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);timer.unref?.();
        try{const media=require('./social-media.js'),endpoint=new URL(config.url);endpoint.pathname='/v1/social-media';
            const requested=!previewActive&&!importActive&&now()>=nextPreviewAt,results=pendingPreviews;
            const packet={revision:media.revision(),usage:media.usageSnapshot()};
            const importResult=pendingImport;
            if(requested||results.length||importResult)packet.preview={request:requested,results};
            if(now()>=importRetryAt&&packet.preview&&(requested||importResult))packet.messageImport={request:requested&&!importActive&&!importResult,result:importResult};
            if(requested)nextPreviewAt=now()+300000;
            const response=await fetchImpl(endpoint.href,{method:'POST',headers:{authorization:'Bearer '+config.secret,'content-type':'application/json'},body:JSON.stringify(packet),redirect:'error',signal:controller.signal});
            if(response.status===200){
                const raw=await readBoundedResponse(response,1500000),data=JSON.parse(raw);
                if(stopped)return;
                if(Object.hasOwn(data,'revision')&&!media.apply({revision:data.revision,pools:data.pools}))throw Error('media configuration');
                if(pendingPreviews===results)pendingPreviews=[];
                if(packet.messageImport&&Object.hasOwn(data,'importJob')){
                    if(pendingImport===importResult)pendingImport=null;
                    if(!importActive&&data.importJob){
                        importActive=true;
                        void require('./social-previews.js').resolveMessageImport(client,REGAIA_GUILD_ID,data.importJob,{now:now(),stopped:()=>stopped||!isOperational()}).then(result=>{if(!stopped)pendingImport=result;}).catch(noop).finally(()=>{importActive=false;});
                    }
                }
                if(requested&&!previewActive&&!importActive&&Array.isArray(data.previewTargets)&&data.previewTargets.length>0){
                    previewActive=true;nextPreviewAt=now()+60000;
                    // History reads are isolated from the existing snapshot and action queues.
                    void require('./social-previews.js').resolvePreviews(client,REGAIA_GUILD_ID,data.previewTargets,{now:now(),hints:data.previewHints,stopped:()=>stopped||!isOperational(),diagnostic:data=>{console.warn('[GIF previews]',JSON.stringify(data));require('./performance315.js').technical.error('gif_'+data.reason);}}).then(found=>{if(!stopped)pendingPreviews=found;}).catch(noop).finally(()=>{previewActive=false;});
                }
            }else{
                if(response.status===204&&pendingPreviews===results)pendingPreviews=[];
                // A Worker that has not deployed yet can still receive legacy sync packets.
                if(response.status===400&&packet.messageImport){importRetryAt=now()+300000;nextPreviewAt=now();}else if(response.status===400&&packet.preview){nextPreviewAt=now()+300000;if(pendingPreviews===results)pendingPreviews=[];}
                if(response.body)await response.body.cancel().catch(noop);
            }
        }catch{/* Keep the last durable configuration. */}finally{clearTimeout(timer);mediaActive=null;}
    }
    let nextAuditAt=0,auditActive=null;
    async function auditTick(){
        if(stopped||auditActive||now()<nextAuditAt||!isOperational()||typeof executeAction!=='function')return;
        nextAuditAt=now()+60000;
        const controller=new AbortController();auditActive=controller;
        const timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);timer.unref?.();
        try{
            const audit=require('./admin-audit.js'),channel=await audit.privateChannel(client,env).catch(()=>null);
            if(stopped||controller.signal.aborted)return;
            const packet=audit.packet(!!channel);
            if(!channel&&!packet.events.length&&!packet.ack.length)return;
            const endpoint=new URL(config.url);endpoint.pathname='/v1/audit';
            const response=await fetchImpl(endpoint.href,{method:'POST',headers:{authorization:'Bearer '+config.secret,'content-type':'application/json'},body:JSON.stringify(packet),redirect:'error',signal:controller.signal});
            if(response.status!==200){if(response.body)await response.body.cancel().catch(noop);return;}
            const raw=await readBoundedResponse(response,64000);
            const data=JSON.parse(raw);if(stopped||!Array.isArray(data.accepted)||!Array.isArray(data.alerts))return;
            audit.accepted(packet,data);
            if(channel)for(const alert of data.alerts.slice(0,10)){if(stopped||!audit.channelPrivate(channel,channel.guild))break;if(!Number.isSafeInteger(alert.id)||alert.id<=0)continue;await channel.send({content:'Action sensible enregistrée dans le journal Cacabot · '+String(alert.label||alert.target).slice(0,150)+(alert.subject_id?( ' · '+String(channel.guild.members?.cache?.get(alert.subject_id)?.displayName||channel.guild.channels?.cache?.get(alert.subject_id)?.name||channel.guild.roles?.cache?.get(alert.subject_id)?.name||'Élément non identifié').slice(0,100)):'')+' · #'+alert.id,allowedMentions:{parse:[]},nonce:'audit'+alert.id,enforceNonce:true});audit.delivered(alert.id);}
        }catch{/* Retry durable events and undelivered alerts. */}finally{clearTimeout(timer);auditActive=null;}
    }
    let polling=false,nextHeartbeat=0, pendingMembersAction=null,pendingSystemAction=null;
    const runTicks=async()=>{
        if(stopped)return;
        if(now()>=nextHeartbeat){
                nextHeartbeat=now()+INTERVAL_MS;
                void tick();
            }
            void communityTick();
            void toolsTick();
            void movementTick();
            void mediaTick();
            void auditTick();
        if(polling)return;
        polling=true;
        try{
            const actionId=await actionTick();
            await announcementTick();
            if(stopped)return;
            if(actionId){pendingMembersAction=actionId;pendingSystemAction=actionId;nextMembersAt=0;nextSystemAt=0;}
            await Promise.all([membersTick(pendingMembersAction),systemTick(pendingSystemAction)]);
        }finally{polling=false;}
    };
    const timer = setIntervalImpl(runTicks, typeof executeAction==='function'?5000:INTERVAL_MS);
    timer.unref?.();
    runTicks();
    return () => {
        if (stopped) return;
        stopped = true;
        clearIntervalImpl(timer);
        client.removeListener?.('guildMemberAdd',onJoin);client.removeListener?.('guildMemberRemove',onLeave);movementActive?.abort();
        active?.abort();
        membersActive?.abort();
        systemActive?.abort();
        communityActive?.abort();
        toolsActive?.abort();
        actionController?.abort();
        mediaActive?.abort();
        auditActive?.abort();
    };
}

module.exports = {readBoundedResponse,readRouletteCounters,sumRouletteCounter,bugWindow, startDashboardSync, buildSnapshot, buildMembersSnapshot, readConfig };

