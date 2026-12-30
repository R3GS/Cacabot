'use strict';
const {randomUUID}=require('node:crypto');
const DRAFT_TTL=15*60_000;
const PAGE_COUNT=9;
const PUBLIC_START_MINUTE=21*60+30, PUBLIC_END_MINUTE=22*60+45, SPECIAL_END_MINUTE=23*60+15;
function timeLabel(minutes){return Math.floor(minutes/60)+' h'+(minutes%60?' '+String(minutes%60).padStart(2,'0'):'');}
// Keep at most one encoded image per page. Never retain Discord builders:
// each upload receives a new builder around the same immutable PNG bytes.
function createPresentationCache(renderPage,pageCount){
    const pages=new Map();
    function get(page,key){
        if(!Number.isInteger(page)||page<0||page>=pageCount)throw Error('Page inconnue');
        const cached=pages.get(page);
        if(cached?.key===key)return cached;
        const file=renderPage(page);
        if(!Buffer.isBuffer(file.attachment))throw Error('Canvas Arcade invalide');
        const entry={key,name:file.name,bytes:file.attachment};
        pages.set(page,entry);return entry;
    }
    return {get};
}
function validDate(key){
    if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;
    const d=new Date(key+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===key;
}
function addDays(key,n){const d=new Date(key+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function specialRecord(record,guides){return record&&[1290,SPECIAL_END_MINUTE].includes(record.endMinute)&&(record.game==='vote'||Object.hasOwn(guides,record.game))?{...record,endMinute:SPECIAL_END_MINUTE}:null;}
function cleanOverrides(records,guides,minDate='0000-01-01'){
    return Object.fromEntries(Object.entries(records&&typeof records==='object'?records:{}).filter(([date,r])=>validDate(date)&&date>=minDate&&specialRecord(r,guides)).map(([date,r])=>[date,specialRecord(r,guides)]));
}
function parisCutoff(key,minutes){
    if(!validDate(key))throw Error('Date Arcade invalide.');
    const noon=new Date(key+'T12:00:00Z');
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',hour:'2-digit',hourCycle:'h23'}).format(noon));
    return Date.parse(key+'T00:00:00Z')+(minutes-(hour-12)*60)*60000;
}
function pageSpecs(guides,minPlayers){
    const details={
        vitrine:['HUMOUR & CRÉATIVITÉ','Complétez une phrase avec une ou deux cartes.','Les réponses sont anonymes : les autres participant.e.s les notent.','5 manches • Les meilleurs scores forment le podium.','#BC8CFF','cards'],
        cavale:['OBSERVATION & RAPIDITÉ','Retrouvez une carte à partir d’un détail de son illustration.','Le zoom recule toutes les 30 secondes. Écrivez le nom dans le salon.','8 cartes • La première bonne réponse remporte la manche.','#FFAC60','zoom'],
        undercover:['BLUFF & DÉDUCTION','Tout le monde reçoit une carte secrète. Certaines personnes en ont une différente.','Proposez un mot lié à votre carte, puis votez pour éliminer les personnes suspectées.','Les civil.e.s ou les Undercover remportent la partie.','#AE94FF','spy'],
        devine:['QUESTIONS & DÉDUCTION','Une personne volontaire devient MJ et découvre une carte secrète.','À tour de rôle, posez une question Oui/Non ou proposez une carte.','Trouvez la carte avant la fin des questions.','#65CFFF','question'],
        classement:['OPINIONS & DÉBATS','Classez quatre cartes selon une consigne donnée.','Découvrez les classements des autres et votez pour ceux qui vous convainquent.','Les classements les mieux notés forment le podium.','#57E4BF','ranking'],
        fmk:['AFFINITÉS & DISCUSSION','Attribuez Fuck, Marry et Kill à trois cartes, puis justifiez vos choix.','Découvrez les choix des autres et discutez des résultats.','3 manches • Les affinités et les bonus déterminent le score.','#FF88BE','heart']
    };
    return [{type:'cover',title:'REGADEX ARCADE',subtitle:'LES MINI-JEUX DU REGADEX',lines:['6 mini-jeux autour des cartes de Regaïa','Tous les jours à 21 h 30 • Heure de Paris','Des points et des gemmes à gagner'],accent:'#FFD700'},
        ...Object.entries(guides).map(([id,g])=>({type:'game',title:g[0],subtitle:details[id][0],lines:details[id].slice(1,4),accent:details[id][4],icon:details[id][5],min:minPlayers[id]})),
        {type:'rewards',title:'LES RÉCOMPENSES',subtitle:'JOUEZ • GAGNEZ • COLLECTIONNEZ',accent:'#FFD700'},
        {type:'join',title:'COMMENT PARTICIPER ?',subtitle:'RENDEZ-VOUS À 21 H 30',accent:'#62DFFF',lines:['Consultez !play ou le calendrier dans !jeux.','Dans le salon Arcade, cliquez sur Rejoindre à l’ouverture des inscriptions.','Minimum de participant.e.s atteint : départ dans 5 minutes maximum.','Les notifications sont personnalisables dans !jeux.']}];
}
// Choose one complete snapshot so an old backup cannot resurrect a cancellation.
function chooseScheduleSnapshot(local,remote){
    const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
    const valid=x=>object(x)&&typeof x.weekKey==='string'&&Array.isArray(x.order)&&object(x.started)&&object(x.daily)&&(!Object.hasOwn(x,'overrides315')||object(x.overrides315));
    const stamp=x=>Number.isSafeInteger(x?.updatedAt315)?x.updatedAt315:0;
    if(valid(local)&&(!valid(remote)||stamp(local)>=stamp(remote)))return local;
    return valid(remote)?remote:null;
}
async function confirmScheduleBackup(bridge,mirrored){
    if(!mirrored||typeof bridge?.flush!=='function')return false;
    try{await bridge.flush();return true;}
    catch(error){console.warn('[PLAY] Sauvegarde immédiate du calendrier :',error?.message||error);return false;}
}
function welcomeEmbed315(EmbedBuilder,arcadeChannel,roleChannel){
    return new EmbedBuilder().setColor(0xFFD700).setTitle('🎮 Bienvenue dans le RegaDex Arcade !').setDescription([
        'Le RegaDex ne se résume plus à ouvrir des boosters ! Retrouvez ici **6 mini-jeux** autour des cartes de Regaïa, pour jouer ensemble et gagner des points et des gemmes.',
        '**🕗 Rendez-vous tous les jours à 21h30** (heure de Paris) dans <#'+arcadeChannel+'> ! Consultez le programme avec \x60!play\x60 et gérez vos notifications dans \x60!jeux\x60. Le rôle Arcade est disponible dans <#'+roleChannel+'>.',
        '**📖 Comment lire la présentation ?**\nUtilisez les boutons Précédent / Suivant ou le menu « Accéder à une page » sous le canvas pour découvrir les jeux, leurs règles et les récompenses. Une fois la présentation publiée, chaque membre peut la parcourir sans changer la page des autres.'
    ].join('\n\n'));
}
function createArcadeAdmin(api){
    // Discord builders are needed only by the live UI, not offline calendar/cache tests.
    const {ActionRowBuilder,ButtonBuilder,ButtonStyle,ChannelSelectMenuBuilder,ChannelType,EmbedBuilder,StringSelectMenuBuilder,MessageFlags}=require('discord.js');
    const {guides,minPlayers,owner,guildId,arcadeChannel,roleChannel,ready,parts,getOverride,saveOverride,allOverrides,canChange}=api;
    const drafts=new Map(),auditDrafts=new Map();
    const row=(...components)=>new ActionRowBuilder().addComponents(...components);
    const btn=(id,label,style=ButtonStyle.Secondary,disabled=false)=>new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style).setDisabled(disabled);
    const specs=pageSpecs(guides,minPlayers);
    if(specs.length!==PAGE_COUNT)throw Error('Pages de présentation incohérentes');
    const cache=createPresentationCache(page=>require('./community-visuals.js').arcadePresentation({spec:specs[page],page,pages:specs.length,games:Object.values(guides).map(g=>g[0]),rewards:api.rewards()}),specs.length);
    // Only the reward page needs invalidating if the official barème changes.
    const cacheKey=page=>specs[page].type==='rewards'?JSON.stringify(api.rewards()):'static';
    const getImage=page=>cache.get(page,cacheKey(page));
    let warming=false;
    function warmPresentation(){
        if(warming)return;
        warming=true;
        let page=0;
        const step=()=>{
            try{if(page<specs.length)getImage(page++);}
            catch(error){console.warn('[ARCADE PREZ] Préchargement :',error?.message||error);}
            if(page<specs.length)setImmediate(step);
            else warming=false;
        };
        setImmediate(step);
    }
    const quiet={allowedMentions:{parse:[]}};
    const priv=(i,content)=>i.deferred||i.replied?i.followUp({content,flags:MessageFlags.Ephemeral,...quiet}):i.reply({content,flags:MessageFlags.Ephemeral,...quiet});
    const dayLabel=d=>new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Paris'}).format(new Date(d+'T12:00:00Z'));
    function pagePayload(page,preview=null,withImage=true){
        if(!Number.isInteger(page)||page<0||page>=specs.length)throw Error('Page inconnue');
        const spec=specs[page],image=withImage?getImage(page):null;
        const embed=new EmbedBuilder().setColor(0xFFD700).setTitle(spec.type==='cover'?'🎮 RegaDex Arcade':spec.title).setFooter({text:'RegaDex Arcade • '+(page+1)+'/'+specs.length+' • Visuel non généré par IA'});
        if(image)embed.setImage('attachment://'+image.name);
        if(spec.type==='join')embed.setDescription('📍 <#'+arcadeChannel+'> • Rôle disponible dans <#'+roleChannel+'>');
        const prefix=preview?'play:prez:'+preview.id+':page:':'play:prezread:';
        const nav=row(btn(prefix+(page-1),'◀ Précédent',ButtonStyle.Secondary,page===0),btn(prefix+(page+1),'Suivant ▶',ButtonStyle.Primary,page===specs.length-1));
        const select=new StringSelectMenuBuilder().setCustomId(preview?'play:prez:'+preview.id+':select':'play:prezselect:0').setPlaceholder('Accéder à une page').addOptions(specs.map((s,i)=>({label:s.title,value:String(i),default:i===page})));
        const components=[nav,row(select)];
        if(preview){
            components.push(row(new ChannelSelectMenuBuilder().setCustomId('play:prez:'+preview.id+':channel').setPlaceholder('Salon de publication').setChannelTypes(ChannelType.GuildText,ChannelType.GuildAnnouncement)));
            components.push(row(btn('play:prez:'+preview.id+':publish','Publier',ButtonStyle.Success,!preview.target),btn('play:prez:'+preview.id+':cancel','Annuler',ButtonStyle.Danger)));
        }
        return {...(image?{embeds:page===0?[welcomeEmbed315(EmbedBuilder,arcadeChannel,roleChannel),embed]:[embed],files:[new (require('discord.js').AttachmentBuilder)(image.bytes,{name:image.name})]}:{}),components,content:preview?'**Aperçu avant publication** • '+(preview.target?'Destination : <#'+preview.target+'>':'Choisissez le salon de destination.')+(page===0?'\n\n**C’est parti pour le RegaDex Arcade !**':''):page===0?'**C’est parti pour le RegaDex Arcade !**':null,...quiet};
    }
    function planPayload(d){
        const prev=getOverride(d.date);
        const title=d.game==='vote'?'Vote libre de la communauté':guides[d.game]?.[0]||'À choisir';
        const embed=new EmbedBuilder().setColor(0xFFD700).setTitle('📅 Soirée exceptionnelle RegaDex Arcade').setDescription('**'+dayLabel(d.date)+' • 21 h 30 – 23 h 15 (Paris)**\nJeu : **'+title+'**\n\nCette session remplace le rendez-vous normal de cette date. Les récompenses officielles restent inchangées. '+(d.game==='vote'?'La communauté choisit les jeux au fil de la soirée.':'Le jeu choisi reste le même, sans limite de parties avant la fermeture des inscriptions.')).addFields({name:'Programmation actuelle',value:prev?(prev.game==='vote'?'Vote libre':guides[prev.game]?.[0]||'—')+' • 21 h 30 – 23 h 15':'Programme hebdomadaire normal'});
        return {embeds:[embed],components:[row(new StringSelectMenuBuilder().setCustomId('play:arcadenew:'+d.id+':game').setPlaceholder('Choisir le jeu de la soirée').addOptions([{label:'Vote libre de la communauté',value:'vote',default:d.game==='vote'},...Object.entries(guides).map(([value,g])=>({label:g[0],value,emoji:g[2],default:d.game===value}))])),row(btn('play:arcadenew:'+d.id+':save','Confirmer',ButtonStyle.Success,!d.game),btn('play:arcadenew:'+d.id+':cancel','Annuler',ButtonStyle.Danger))],...quiet};
    }
    function createDraft(kind,message,extra){
        const id=randomUUID().replace(/-/g,'').slice(0,16),d={id,kind,owner:message.author.id,channel:message.channelId,expires:Date.now()+DRAFT_TTL,busy:false,...extra};
        drafts.set(id,d);setTimeout(()=>drafts.delete(id),DRAFT_TTL).unref?.();return d;
    }
    async function message(message){
        const match=message.content.trim().match(/^!(arcadeprez|arcadenew)(?:\s+([\s\S]+))?$/i);
        if(!match)return false;
        if(message.guildId!==guildId&&message.guild?.id!==guildId||message.author.id!==owner)return true;
        if(match[1].toLowerCase()==='arcadeprez'){
            const d=createDraft('prez',message,{page:0,target:null});
            const sent=await message.reply(pagePayload(0,d));d.message=sent.id;warmPresentation();return true;
        }
        if(!ready()){await message.reply('Le calendrier Arcade est en cours de chargement.');return true;}
        const arg=(match[2]||'').trim(),now=parts(),today=now.year+'-'+now.month+'-'+now.day;
        if(arg==='list'||arg==='liste'){
            const list=Object.entries(allOverrides()).filter(([k])=>k>=today).sort(([a],[b])=>a.localeCompare(b));
            await message.reply({...quiet,content:list.length?list.slice(0,15).map(([k,r])=>'• '+dayLabel(k)+' : '+(r.game==='vote'?'Vote libre':guides[r.game][0])+' • 21 h 30–23 h 15').join('\n')+(list.length>15?'\n… et '+(list.length-15)+' autre(s) soirée(s).':''):'Aucune soirée exceptionnelle prévue.'});return true;
        }
        const cancel=arg.match(/^annuler\s+(\S+)(?:\s*\|\s*(.+))?$/i);
        if(cancel){
            const reason=cancel[2]?.trim()||'';
            if(!validDate(cancel[1])||!canChange(cancel[1])||!getOverride(cancel[1])){await message.reply('Aucune programmation annulable à cette date.');return true;}
            try{const previous=getOverride(cancel[1]);const confirmed=await saveOverride(cancel[1],null);require('./admin-audit.js').record({id:message.id,actor:message.author.id,target:cancel[1],field:'Arcade · annulation',expected:JSON.stringify(previous),value:'Programme normal',reason,state:confirmed?'success':'observed'});await message.reply('Programmation exceptionnelle annulée pour le '+dayLabel(cancel[1])+'. Le programme normal est rétabli.'+(confirmed?'\n✅ Sauvegarde Discord confirmée.':'\n⚠️ Annulation sauvegardée localement. Sauvegarde Discord en attente de confirmation.'));}catch(error){console.error('[ARCADE ADMIN] Annulation :',error);await message.reply('Annulation impossible : la sauvegarde locale a échoué.');}return true;
        }
        const date=arg||(Number(now.hour)*60+Number(now.minute)<PUBLIC_START_MINUTE?today:addDays(today,1));
        if(!validDate(date)||date<today||date>addDays(today,90)||!canChange(date)){
            await message.reply('Date non disponible. Utilisez !arcadenew AAAA-MM-JJ (jusqu’à 90 jours à l’avance, avant 21 h 30 le jour choisi).');return true;
        }
        const d=createDraft('arcadenew',message,{date,game:getOverride(date)?.game||null,originalGame:getOverride(date)?.game||null});
        const sent=await message.reply(planPayload(d));d.message=sent.id;return true;
    }
    async function interaction(i){
        if(i.user.id===owner)return require('./admin-audit.js').confirm(i,x=>{const [,kind,id,op]=String(x.customId||'').split(':');const d=drafts.get(id)||auditDrafts.get(id);if(!d||!['save','publish'].includes(op)||!['arcadenew','prez'].includes(kind))return null;return {target:kind==='arcadenew'?d.date:d.target,field:'Arcade · '+op,value:kind==='arcadenew'?getOverride(d.date):d.published||null,selection:[d.game,d.target]};},interactionUnchecked);
        return interactionUnchecked(i);
    }
    async function interactionUnchecked(i){
        const [prefix,kind,id,op,value]=String(i.customId||'').split(':');
        if(prefix!=='play'||!['prez','prezread','prezselect','arcadenew'].includes(kind))return false;
        if(i.guildId!==guildId)return true;
        if(kind==='prezread'||kind==='prezselect'){
            if(i.message?.author?.id!==i.client.user.id)return true;
            const page=Number(kind==='prezselect'?i.values?.[0]:id);
            if(!Number.isInteger(page)||page<0||page>=specs.length)return true;
            if(i.message.flags?.has(MessageFlags.Ephemeral)){
                await i.deferUpdate();
                const current=i.message.embeds?.map(e=>e.footer?.text?.match(/RegaDex Arcade • (\d+)\//)).find(Boolean);
                if(!current||Number(current[1])!==page+1)await i.editReply({attachments:[],...pagePayload(page)});
            }
            else {await i.deferReply({flags:MessageFlags.Ephemeral});await i.editReply(pagePayload(page));}
            return true;
        }
        const d=drafts.get(id);
        if(i.user.id!==owner||!d||d.kind!==kind||d.channel!==i.channelId||d.message!==i.message?.id||d.expires<Date.now()){await priv(i,'Ce panneau est réservé à Epsys ou a expiré.');return true;}
        if(d.busy){await priv(i,'Une action est déjà en cours.');return true;}
        d.busy=true;
        try{
            if(op==='cancel'){drafts.delete(id);await i.update({content:'Opération annulée.',embeds:[],components:[],attachments:[],...quiet});return true;}
            if(kind==='arcadenew'){
                if(op==='game'&&i.isStringSelectMenu()){
                    const game=i.values[0];if(game!=='vote'&&!Object.hasOwn(guides,game))return true;
                    d.game=game;await i.update(planPayload(d));return true;
                }
                if(op==='save'&&i.isButton()){
                    if(!d.game||!canChange(d.date)){await priv(i,'Cette date n’est plus modifiable.');return true;}
                    if((getOverride(d.date)?.game||null)!==d.originalGame){await priv(i,'La programmation a changé depuis cet aperçu. Rouvrez !arcadenew.');return true;}
                    await i.deferUpdate();
                    if(!canChange(d.date)||(getOverride(d.date)?.game||null)!==d.originalGame){await priv(i,'La programmation a changé. Rouvrez !arcadenew.');return true;}
                    const confirmed=await saveOverride(d.date,{game:d.game,endMinute:SPECIAL_END_MINUTE});auditDrafts.set(id,d);setTimeout(()=>auditDrafts.delete(id),300000).unref?.();drafts.delete(id);
                    await i.editReply({content:'✅ Soirée exceptionnelle programmée le '+dayLabel(d.date)+' de 21 h 30 à 23 h 15.'+(confirmed?'\n💾 Sauvegardée localement et dans le salon de backup Discord.':'\n⚠️ Sauvegardée localement. La sauvegarde Discord n’est pas encore confirmée ; une nouvelle tentative est prévue.'),embeds:[],components:[],...quiet});return true;
                }
            }else{
                if(op==='channel'&&i.isChannelSelectMenu()){
                    d.target=i.values[0];await i.update(pagePayload(d.page,d,false));return true;
                }
                else if(op==='page'||op==='select'){
                    const page=Number(op==='select'?i.values[0]:value);if(!Number.isInteger(page)||page<0||page>=specs.length)return true;
                    if(page===d.page){await i.deferUpdate();return true;}d.page=page;
                }else if(op==='publish'&&i.isButton()){
                    if(!d.target){await priv(i,'Choisissez un salon.');return true;}
                    await i.deferUpdate();
                    const channel=await i.guild.channels.fetch(d.target).catch(()=>null);
                    const me=i.guild.members.me;
                    if(!channel||![ChannelType.GuildText,ChannelType.GuildAnnouncement].includes(channel.type)||!channel.permissionsFor(me)?.has(['ViewChannel','SendMessages','EmbedLinks','AttachFiles'])||!channel.permissionsFor(i.member)?.has(['ViewChannel','SendMessages'])){
                        await i.followUp({content:'Publication impossible : permissions insuffisantes dans ce salon.',flags:MessageFlags.Ephemeral});return true;
                    }
                    const published=await channel.send(pagePayload(0));d.published=published.id;auditDrafts.set(id,d);setTimeout(()=>auditDrafts.delete(id),300000).unref?.();warmPresentation();
                    drafts.delete(id);
                    await i.editReply({content:'✅ Présentation publiée : '+published.url,embeds:[],components:[],attachments:[],...quiet});return true;
                }else return true;
                await i.deferUpdate();await i.editReply({attachments:[],...pagePayload(d.page,d)});return true;
            }
        }catch(error){console.error('[ARCADE ADMIN]',error);await priv(i,'Impossible de terminer cette action. Vérifiez le salon ou réessayez.').catch(()=>{});}
        finally{d.busy=false;}
        return true;
    }
    return {message,interaction};
}
module.exports={PUBLIC_START_MINUTE,PUBLIC_END_MINUTE,SPECIAL_END_MINUTE,timeLabel,createArcadeAdmin,validDate,addDays,cleanOverrides,specialRecord,parisCutoff,pageSpecs,createPresentationCache,chooseScheduleSnapshot,confirmScheduleBackup};
