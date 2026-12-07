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
async function fetchServerAvatarURL(subject, options={}, guild=null) {
    if (!subject) return undefined;
    const id=subject.id||subject.user?.id;
    const context=guild||subject.guild;
    let member=context?.members?.cache?.get(id);
    if(!member&&context?.members?.fetch&&id)member=await context.members.fetch(id).catch(()=>null);
    return serverAvatarURL(member||subject,options,context);
}
module.exports={serverAvatarURL,fetchServerAvatarURL};
