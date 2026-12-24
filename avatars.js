// Resolve the avatar in the context of the current guild, never prefer User over GuildMember.
function serverAvatarURL(subject, options={}, guild=null) {
    if (!subject) return undefined;
    const id=subject.id||subject.user?.id;
    const member=guild?.members?.cache?.get(id);
    return member?.displayAvatarURL?.(options)
        || subject.displayAvatarURL?.(options)
        || subject.user?.displayAvatarURL?.(options)
        || undefined;
}
const memberRequests=new WeakMap();
const MAX_MEMBER_AVATAR_FETCHES=16;
let memberFetchesRunning=0;
async function fetchMemberOnce(context,id){
    let requests=memberRequests.get(context);
    if(!requests){requests=new Map();memberRequests.set(context,requests);}
    if(requests.has(id))return requests.get(id);
    // Ne pas remplir la file REST Discord avec des recherches facultatives.
    if(memberFetchesRunning>=MAX_MEMBER_AVATAR_FETCHES)return null;
    memberFetchesRunning++;
    const task=Promise.resolve().then(()=>context.members.fetch(id)).catch(()=>null).finally(()=>{
        memberFetchesRunning--;
        if(requests.get(id)===task)requests.delete(id);
    });
    requests.set(id,task);
    return task;
}
async function fetchServerAvatarURL(subject, options={}, guild=null) {
    if (!subject) return undefined;
    const id=subject.id||subject.user?.id;
    const context=guild||subject.guild;
    let member=context?.members?.cache?.get(id);
    if(!member&&context?.members?.fetch&&id)member=await fetchMemberOnce(context,id);
    return serverAvatarURL(member||subject,options,context);
}

// Le registre est celui de la Roulette, partagé par référence (y compris les données restaurées).
let canvasNicknameLocks=null;
function registerCanvasNicknameLocks(locks){
    canvasNicknameLocks=locks;
}
function canvasDisplayName(subject,fallback='Membre',guild=null){
    if(!subject)return fallback;
    const id=subject.id||subject.user?.id;
    const context=guild||subject.guild;
    const member=context?.members?.cache?.get(id)||subject;
    const user=member.user||subject.user||member;
    const lock=canvasNicknameLocks?.get(id);
    // Tant que le verrou est actif, ou que son pseudo attend encore d'être restauré.
    // Un originalNickname null signifie qu'il n'y avait aucun surnom de serveur.
    if(lock&&(!context?.id||context.id==='720057528351850547')&&
        (Number(lock.until)>Date.now()||(member.nickname!=null&&member.nickname===lock.pseudo))){
        return lock.originalNickname||user.globalName||user.username||fallback;
    }
    return member.displayName||member.nickname||user.globalName||user.username||fallback;
}
module.exports={serverAvatarURL,fetchServerAvatarURL,canvasDisplayName,registerCanvasNicknameLocks};
