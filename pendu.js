const {closeButton: qolCloseButton,closeRow: qolCloseRow,closePersonalMenu,sendPersonalMenu}=require('./qol.js');
/**
 * Module Pendu Quotidien pour Cacabot (Regaïa)
 * Rendez-vous tous les soirs à 21h00 dans #pendu (1559041872868024370)
 * Mots de 7 lettres • 3 essais par joueur • Durée : 1h
 * Modification sur place de l'embed • Suppression des lettres uniques
 * Victoire au plus grand nombre de bonnes lettres trouvées
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    MessageFlags
} = require('discord.js');

const {dailyGameLaunchPing,sendDailyGameNotificationOverflow,buildDailyGameNotificationButton,buildDailyGameNotificationRow,dailyResultPayload315,dailyGameCanvasStyle315,cleanDailyGameName315}=require('./minijeux.js');
function penduResultOptions315(session,winners=[],rewarded=[],participation=[]){
    const participants=Object.keys(session.tentativesJoueurs||{});
    const scores=Object.fromEntries(participants.map(id=>[id,Number(session.bonnesLettresParJoueur?.[id])||0]));
    for(const id of winners)if(!scores[id])scores[id]=1;
    return {game:'pendu',round:session.manche,total:session.totalManches,scores,winners,rewarded,participation,participants,unit:'LETTRES',solution:session.mot};
}

const PENDU_CHANNEL_ID = '1559041872868024370';
const EPSYS_ID = '436218312574107658';

let penduTestSessions = new Map(); // channelId -> sessionTest

// Étapes visuelles du pendu (7 étapes pour 7 erreurs collectives)
const PENDU_DESSINS = [
    "```\n  +---+\n  |   |\n      |\n      |\n      |\n      |\n=========\n```",
    "```\n  +---+\n  |   |\n  O   |\n      |\n      |\n      |\n=========\n```",
    "```\n  +---+\n  |   |\n  O   |\n  |   |\n      |\n      |\n=========\n```",
    "```\n  +---+\n  |   |\n  O   |\n /|   |\n      |\n      |\n=========\n```",
    "```\n  +---+\n  |   |\n  O   |\n /|\\  |\n      |\n      |\n=========\n```",
    "```\n  +---+\n  |   |\n  O   |\n /|\\  |\n /    |\n      |\n=========\n```",
    "```\n  +---+\n  |   |\n  O   |\n /|\\  |\n / \\  |\n      |\n=========\n```"
];

// Dictionnaire de 150 mots variés de 7 lettres
const PENDU_DICTIONNAIRE = [
    "ABRICOT", "ANIMAUX", "BAGARRE", "BATEAUX", "BICYCLE", "BISTROT", "BONHEUR", "BOUQUET", "BUREAUX", "CAPRICE",
    "CHATEAU", "CHARIOT", "CLAVIER", "COFFRET", "COPAINS", "COULEUR", "COURAGE", "COUTEAU", "CUISINE", "DANGERS",
    "DESTINS", "DIAMANT", "DIPLOME", "DRAPEAU", "ECLIPSE", "ENFANTS", "ENIGMES", "ETOILES", "FAMILLE", "FANTOME",
    "FLAMMES", "FLEUVES", "FORTUNE", "FOUDRES", "FROMAGE", "GALAXIE", "GATEAUX", "GLACONS", "GUITARE", "HORIZON",
    "JOURNAL", "JOURNEE", "JUNGLES", "LANGAGE", "LEGENDE", "LIVRETS", "LUMIERE", "LUNETTE", "MACHINE", "MAISONS",
    "MANIERE", "MARTEAU", "MESSAGE", "MINUTES", "MIRACLE", "MONSTRE", "MUSIQUE", "MYSTERE", "NATIONS", "NAVIGUE",
    "NOUVEAU", "NUMEROS", "OCTOBRE", "OISEAUX", "ORANGES", "PANIERS", "PAQUETS", "PARFUMS", "PATRONS", "PENSEES",
    "PIERRES", "PLANETE", "POISSON", "POLICES", "POMPIER", "PORTAIL", "POUVOIR", "PRINCES", "PROPOSE", "RACINES",
    "RAYONNE", "REGARDS", "RESEAUX", "RIDEAUX", "RIVAGES", "ROCHERS", "SAISONS", "SALADES", "SECRETS", "SERPENT",
    "SILENCE", "SOLEILS", "SOMMETS", "SOURCES", "TABLEAU", "TALENTS", "TORTUES", "TOURNER", "TRAVAIL", "TRESORS",
    "TROUPES", "TUNNELS", "VACANCE", "VALEURS", "VALISES", "VAPEURS", "VERTIGE", "VILLAGE", "VISAGES", "VOITURE",
    "VOYAGES", "VOYANTS", "CIRCULE", "CONSEIL", "CONTACT", "CORRECT", "COUREUR", "CREATIF", "CRISTAL", "CULTURE",
    "DECIDER", "DEFENSE", "DISCUTE", "ECHELLE", "EMOTION", "ENERGIE", "ESPACES", "ESSENCE", "EXEMPLE", "FACTEUR",
    "FESTIFS", "FIDELES", "FINALES", "FLEXION", "FORMULE", "FOULEES", "GLISSES", "HABITAT", "HORLOGE", "HAUTEUR",
    "HORREUR", "HAMEAUX", "IMPACTS", "INVENTE", "LECTEUR", "LOGIQUE", "LUNAIRE", "MEMOIRE", "MEMBRES", "MENSUEL",
    "NATURES", "OPINION", "ORGANES", "ORIGINE", "PARFUME", "PARTAGE", "PASSION", "PENSEUR", "PISTONS", "POURPRE",
    "PORTIER", "POTIONS", "PRESENT", "RAPIDES", "RECOLTE", "REFLETS", "REGULER", "RELIURE", "REPOSER", "ROUTIER",
    "SECONDE", "SENTIER", "STATION", "TACTILE", "TEMPLES", "TORRENT", "THEATRE", "UNIVERS", "VALIDES", "VARIETE"
].filter(m => m.length === 7);

let penduBridge = {
    getPenduData: () => ({}),
    setPenduData: () => {},
    getPenduStats: () => ({}),
    setPenduStats: () => {},

    getPenduPublicationPending: () => null,
    setPenduPublicationPending: () => {},

    getMotusStats: () => ({}),
    getRebusStats: () => ({}),
    demanderSauvegarde: () => {},
    saveAll: async () => {
        throw new Error('[PENDU] Sauvegarde immédiate non configurée.');
    },
    trackBattlePassProgress: () => {},
    grantTcgPoints: async () => []
};

function initPenduState(bridge) {
    penduBridge = { ...penduBridge, ...bridge };
}

function getPenduDateKey() {
    const now = new Date();
    const paris = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return paris.getFullYear() * 10000 + (paris.getMonth() + 1) * 100 + paris.getDate();
}

function getPenduWeekKey(dateKey = null) {
    let date;

    if (
        Number.isInteger(Number(dateKey)) &&
        /^\d{8}$/.test(String(dateKey))
    ) {
        const valeur = String(dateKey);

        const annee = Number(valeur.slice(0, 4));
        const mois = Number(valeur.slice(4, 6));
        const jour = Number(valeur.slice(6, 8));

        date = new Date(Date.UTC(annee, mois - 1, jour));

        // Rejeter une date impossible plutôt que de laisser
        // Date normaliser silencieusement le mois ou le jour.
        if (
            date.getUTCFullYear() !== annee ||
            date.getUTCMonth() !== mois - 1 ||
            date.getUTCDate() !== jour
        ) {
            throw new Error(
                `[PENDU] Date de session invalide : ${dateKey}`
            );
        }
    } else {
        const maintenant = new Date();

        const parties = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Paris',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(maintenant);

        const valeur = type =>
            Number(parties.find(partie => partie.type === type)?.value);

        date = new Date(Date.UTC(
            valeur('year'),
            valeur('month') - 1,
            valeur('day')
        ));
    }

    // ISO 8601 : lundi = premier jour de la semaine.
    const jourSemaine = date.getUTCDay() || 7;

    // Le jeudi détermine l'année ISO.
    date.setUTCDate(date.getUTCDate() + 4 - jourSemaine);

    const anneeISO = date.getUTCFullYear();
    const premierJanvier = new Date(Date.UTC(anneeISO, 0, 1));

    const semaine = Math.ceil(
        ((date - premierJanvier) / 86400000 + 1) / 7
    );

    return `${anneeISO}-W${semaine}`;
}

function getMotDuPendu(dateKey) {
    const x = Math.sin(dateKey + 2121) * 10000;
    const rnd = x - Math.floor(x);
    return PENDU_DICTIONNAIRE[Math.floor(rnd * PENDU_DICTIONNAIRE.length)];
}

function tempsAvantProchainPendu() {
    const now = new Date();
    const parisNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const h = parisNow.getHours();

    const cible = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    cible.setHours(21, 0, 0, 0);

    let jourStr = "ce soir";
    if (h >= 21) {
        cible.setDate(cible.getDate() + 1);
        jourStr = "demain";
    }

    const diff = cible - parisNow;
    const heures = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    return { jourStr, heures, minutes, timestamp: Math.floor((Date.now() + diff) / 1000) };
}

function buildMasqueMot(mot, lettresTrouvees) {
    return mot.split('').map(l => lettresTrouvees.includes(l) ? l : '_').join(' ');
}

function buildPenduEmbed(session) {
    const expireTimestamp = Math.floor(session.expireAt / 1000);

    // Révéler le mot dans l'embed principal une fois la partie terminée.
    // Pendant une partie active, conserver uniquement les lettres trouvées.
    const masque = session.termine
        ? session.mot.split('').join(' ')
        : buildMasqueMot(session.mot, session.lettresTrouvees);

    const erreursIndex = Math.min(session.erreursCollectives, PENDU_DESSINS.length - 1);
    const potence = PENDU_DESSINS[erreursIndex];

    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
    const trouvees = session.lettresTrouvees || [];
    const fausses = session.lettresFausses || [];

    // Lettres disponibles (non encore tentées)
    const disponibles = alphabet.filter(l => !trouvees.includes(l) && !fausses.includes(l));
    const disposStr = disponibles.length > 0 ? `\`${disponibles.join(' ')}\`` : '*Toutes les lettres ont été tentées*';
    const compteurDisponibles = `-# *${disponibles.length} lettre${disponibles.length > 1 ? 's' : ''} restante${disponibles.length > 1 ? 's' : ''}*`;

    // Lettres refusées barrées (ex: ~~A~~ • ~~I~~ • ~~M~~)
    const faussesTriees = [...new Set(fausses)].sort();
    const faussesStr = faussesTriees.length > 0
        ? faussesTriees.map(l => `~~${l}~~`).join(' • ')
        : '*Aucune pour l\'instant*';

    // Mots tentés
    const motsTentesStr = (session.motsTentes && session.motsTentes.length > 0)
        ? session.motsTentes.join(', ')
        : '*Aucun pour l\'instant*';

    // Jauge visuelle de vie (6 étapes avec tête de mort si dernière vie)
    const nbErreurs = Math.min(Math.max(session.erreursCollectives || 0, 0), 6);
    const jaugeErreurs = nbErreurs === 5
        ? '🟥🟥🟥🟥🟥💀'
        : '🟥'.repeat(nbErreurs) + '⬜'.repeat(6 - nbErreurs);

    let dernierCoupTexte = '';
    if (session.dernierCoup) {
        dernierCoupTexte = `🎯 **Dernier coup :** <@${session.dernierCoup.userId}> a tenté **« ${session.dernierCoup.proposition} »** ➔ ${session.dernierCoup.statut}\n\n`;
    }

    let participantsTxt = '';
    const entriesJoueurs = Object.entries(session.tentativesJoueurs || {});

    if (entriesJoueurs.length > 0) {
        const limiteAffichage = 15;

        const joueursAffiches = entriesJoueurs.slice(0, limiteAffichage);
        const joueursSupplementaires = Math.max(
            entriesJoueurs.length - limiteAffichage,
            0
        );

        const liste = joueursAffiches
            .map(([uid, nb]) => `<@${uid}> (${nb}/3)`)
            .join(' • ');

        participantsTxt =
            `👥 **Participants (${entriesJoueurs.length}) — essais utilisés :** ${liste}` +
            (
                joueursSupplementaires > 0
                    ? `\n-# … et ${joueursSupplementaires} autre(s) participant(s).`
                    : ''
            ) +
            '\n\n';
    }

    // Alerte et couleur d'ambiance selon le stade de la potence
    let alertePotence = '';
    let couleurEmbed = 0x9b59b6; // Violet calme au début
    if (session.erreursCollectives === 4) {
        couleurEmbed = 0xe67e22; // Orange d'avertissement (2 vies restantes)
        alertePotence = `⚠️ **Attention :** Plus que **2 erreurs** avant le pendu !\n`;
    } else if (session.erreursCollectives >= 6) {
        couleurEmbed = 0x7f1d1d;
        alertePotence = `💀 **PENDU COMPLET : LES 6 ERREURS ONT ÉTÉ ATTEINTES !**\n`;
    } else if (session.erreursCollectives === 5) {
        couleurEmbed = 0xff0000;
        alertePotence = `🚨🚨 **DANGER MORTEL : PLUS QU'UNE SEULE ERREUR !** 🚨🚨\n`;
    }

    const estModeTest = !session.dateKey;

    return new EmbedBuilder()
        .setColor(couleurEmbed)
        .setTitle(
            estModeTest
                ? '🧪 PENDU — MODE TEST'
                : `🪢 LE PENDU QUOTIDIEN — MANCHE ${session.manche || 1}/${session.totalManches || 1}`
        )
        .setDescription(
            (
                estModeTest
                    ? `🧪 **Session de test — sans notification**\n\n`
                    : ''
            ) +
            `🔤 **Mot de 7 lettres à deviner :**\n# \`${masque}\`\n\n` +
            `⌨️ **Disponibles :** ${disposStr}\n` +
            `${compteurDisponibles}\n` +
            `❌ **Éliminées :** ${faussesStr}\n` +
            `📝 **Mots tentés :** \`${motsTentesStr}\`\n\n` +
            `${potence}\n` +
            `⚠️ **Erreurs collectives :** **${session.erreursCollectives}/6**  \`[ ${jaugeErreurs} ]\`\n` +
            alertePotence + `\n` +
            (dernierCoupTexte || '') +
            (participantsTxt || '') +
            `⏳ **Fin de la session :** <t:${expireTimestamp}:R> (à <t:${expireTimestamp}:t>)\n\n` +
            (
                estModeTest
                    ? `-# 🧪 **Mode test :** essais illimités • Propose une lettre ou un mot de 7 lettres dans ce salon.`
                    : `-# 🎯 **Règle :** 3 essais personnels par joueur (lettre ou mot de 7 lettres) • Écris directement dans ce salon.`
            )
        )
        .setFooter({
            text: estModeTest
                ? 'Mode test du Pendu • Aucun classement officiel'
                : 'Rendez-vous tous les soirs à 21h00 ! • !pendu pour voir le statut • !jeux pour les horaires, stats et notifications'
        });
}


const penduAvatarCache315=new Map(),penduBackgroundCache315=new Map(),penduRefreshQueues315=new WeakMap();
function penduImage315(url,loadImage){
    if(!url)return Promise.resolve(null);
    const cached=penduAvatarCache315.get(url);if(cached&&cached.until>Date.now())return cached.promise;
    let timer;const promise=Promise.race([Promise.resolve().then(()=>loadImage(url)),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1800);})]).catch(()=>null).finally(()=>clearTimeout(timer));
    const entry={promise,until:Date.now()+600000};penduAvatarCache315.set(url,entry);
    promise.then(img=>{if(!img&&penduAvatarCache315.get(url)===entry)penduAvatarCache315.delete(url);});
    while(penduAvatarCache315.size>128)penduAvatarCache315.delete(penduAvatarCache315.keys().next().value);
    return promise;
}
function penduPng315(canvas){return new Promise((resolve,reject)=>canvas.toBuffer((err,buf)=>err?reject(err):resolve(buf),'image/png',{compressionLevel:1}));}
function penduBoardOnly315(payload){return {...payload,embeds:payload.embeds.slice(0,1),files:(payload.files||[]).slice(0,1)};}
function penduPodiumRows315(){return [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('pendu_my_stats').setLabel('Mes stats').setEmoji('📊').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('pendu_view_guide').setLabel('Guide').setEmoji('📘').setStyle(ButtonStyle.Secondary),
    buildDailyGameNotificationButton())];}
function refreshPendu315(channel,guild,session,test=false){
    if(!session.messageId&&!session.termine)return Promise.resolve();
    let q=penduRefreshQueues315.get(session);
    if(q){q.dirty=true;return q.promise;}
    q={dirty:true,promise:null};penduRefreshQueues315.set(session,q);
    q.promise=(async()=>{
        await new Promise(resolve=>setTimeout(resolve,100));
        while(q.dirty){
            q.dirty=false;
            const id=session.messageId;
            const snap=JSON.parse(JSON.stringify(session));
            const payload=await penduCanvasPayload315(guild,snap);
            if(q.dirty||id!==session.messageId){q.dirty=true;continue;}
            if(!test&&penduBridge.getPenduData()!==session)return;
            const board=id?(channel.messages.cache?.get(id)||await channel.messages.fetch(id).catch(()=>null)):null;
            if(q.dirty||id!==session.messageId){q.dirty=true;continue;}
            if(board)await board.edit({...penduBoardOnly315(payload),...(test&&!snap.termine?{}:{components:test?[]:buildPenduRow(session)})}).catch(console.error);
            if(!snap.termine||session.podiumMessageId315)continue;
            const won=snap.mot.split('').every(l=>(snap.lettresTrouvees||[]).includes(l));
            if(!test&&(!snap.recompensesParticipationTraitees||(won&&!snap.recompensesRevelationTraitees)))continue;
            if(q.dirty||id!==session.messageId){q.dirty=true;continue;}
            if(!test&&penduBridge.getPenduData()!==session)return;
            const content=won?'🎉 **Mot découvert !**':snap.erreursCollectives>=6?'💀 **Défaite collective !**':'⏰ **Temps écoulé !**';
            const token='pendu-podium:'+String(snap.sessionId||id);
            // Retrouver un podium déjà publié si le processus a été interrompu avant la sauvegarde.
            if(!test){
                const recent=await channel.messages.fetch({limit:50}).catch(()=>null);
                const existing=recent?.find(m=>m.author?.id===channel.client?.user?.id&&m.content?.includes(token));
                if(existing){session.podiumMessageId315=existing.id;await penduBridge.saveAll();continue;}
            }
            const result=await channel.send({content:content+'\n-# '+token,embeds:payload.embeds.length>1?[payload.embeds[1]]:payload.embeds,files:payload.embeds.length>1?payload.files.slice(1):[],components:penduPodiumRows315(),allowedMentions:{parse:[]}});
            session.podiumMessageId315=result.id;
            if(!test)await penduBridge.saveAll();
        }
    })().catch(console.error).finally(()=>{penduRefreshQueues315.delete(session);if(q.dirty)void refreshPendu315(channel,guild,session,test);});
    return q.promise;
}
async function penduCanvasPayload315(guild,s,preview=false){
    const fallback=()=>({embeds:[buildPenduEmbed(s)],attachments:[]});
    try{
        const {loadImage}=require('canvas');
        const {serverAvatarURL,canvasDisplayName}=require('./avatars.js');
        const {AttachmentBuilder}=require('discord.js');
        const found=new Set(s.lettresTrouvees||[]),bad=new Set(s.lettresFausses||[]);
        const won=Boolean(s.termine&&s.mot.split('').every(l=>found.has(l)));
        const errors=Math.min(6,Math.max(0,Number(s.erreursCollectives)||0));
        const ids=Object.keys(s.tentativesJoueurs||{}).filter(id=>s.tentativesJoueurs[id]>0);
        const scores=s.bonnesLettresParJoueur||{};
        const sorted=ids.map(id=>({id,score:Number(scores[id])||0})).sort((a,b)=>b.score-a.score);
        let rank=0,last=-1;sorted.forEach((p,i)=>{if(p.score!==last)rank=i+1;p.rank=rank;last=p.score;});
        const winners=new Set(won?(s.recompensesVainqueurs||sorted.filter(p=>p.rank===1&&p.score>0).map(p=>p.id)):[]);
        const top=sorted.filter(p=>p.rank<=3&&p.score>0),others=sorted.filter(p=>!top.includes(p));
        const visibleOthers=others.slice(0,48),words=(s.motsTentes||[]).slice(0,6);
        const profiles=new Map(), profileIds=[...new Set([...(s.termine?[...top.map(p=>p.id),...visibleOthers.map(p=>p.id)]:[]),s.dernierCoup?.userId].filter(Boolean))];
        for(let i=0;i<profileIds.length;i+=8)await Promise.all(profileIds.slice(i,i+8).map(async id=>{
            const member=guild?.members?.cache?.get(id)||await guild?.members?.fetch(id).catch(()=>null);
            const name=cleanDailyGameName315(canvasDisplayName(member||{id},'Membre',guild))||'Membre';
            let image=null;try{const url=serverAvatarURL(member,{extension:'png',size:128},guild);if(url)image=await penduImage315(url,loadImage);}catch{}
            profiles.set(id,{name,image});
        }));
        const W=1440, rows=Math.ceil(top.length/3),otherRows=Math.ceil(visibleOthers.length/8);
        const base=598+(s.indiceTexte315?42:0)+(s.dernierCoup?80:0);
        const H=base+(s.termine?54:82);
        const mixedOthers=visibleOthers.some(p=>reward(p)!==reward(visibleOthers[0]));
        const otherStep=mixedOthers?68:56;
        const podiumH=150+(rows?rows*310:90)+(otherRows?64+otherRows*otherStep:0)+(others.length>visibleOthers.length?24:0)+88;
        const subtitle=!s.dateKey?'MODE TEST':'MANCHE '+(s.manche||1)+'/'+(s.totalManches||2);
        // Les deux images sont indépendantes : Discord peut les afficher à pleine largeur.
        const board=dailyGameCanvasStyle315(W,H,'PENDU REGAÏEN',subtitle,true);
        const podium=s.termine?dailyGameCanvasStyle315(W,podiumH,won?(winners.size>1?'VICTOIRE PARTAGÉE !':'VICTOIRE COLLECTIVE !'):s.termine?'BILAN DE LA MANCHE':'CLASSEMENT PROVISOIRE',subtitle,true):null;
        let {canvas,round,txt,gold,white,muted}=board;
        let ctx=canvas.getContext('2d');
        const lost=Boolean(s.termine&&!won),defeat=lost&&errors===6;
        const green='#78DCA7',red=defeat?'#D65C70':'#EF8290',orange='#FFC17B',accent=errors>=5?red:errors>=4?orange:green;
        function plain(v,x,y,size,color=white,maxW=1000){ctx.save();ctx.font='bold '+size+'px "LemonMilk", "Sans"';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';if(color===red||color===orange){ctx.shadowColor=color;ctx.shadowBlur=6;}ctx.fillText(String(v),x,y,maxW);ctx.restore();}
        function line(x1,y1,x2,y2,c,w=2){ctx.save();ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';if(c===red||c===orange){ctx.shadowColor=c;ctx.shadowBlur=6;}ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();ctx.restore();}
        function avatar(id,x,y,r,c){const p=profiles.get(id)||{name:'Membre'};ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();ctx.fillStyle='#34415F';ctx.fillRect(x-r,y-r,2*r,2*r);if(p.image)ctx.drawImage(p.image,x-r,y-r,r*2,r*2);else plain(p.name[0],x,y,r);ctx.restore();ctx.save();const edge=r+1,ring=ctx.createRadialGradient(x,y,edge,x,y,edge+9);ring.addColorStop(0,c+'99');ring.addColorStop(.25,c+'77');ring.addColorStop(1,c+'00');ctx.beginPath();ctx.arc(x,y,edge+9,0,Math.PI*2);ctx.arc(x,y,edge,0,Math.PI*2,true);ctx.fillStyle=ring;ctx.fill();ctx.beginPath();ctx.arc(x,y,edge,0,Math.PI*2);ctx.strokeStyle=c;ctx.lineWidth=2;ctx.stroke();ctx.restore();}
        function atmosphere(height,seed){
            const key=[height,seed,subtitle,won,lost,winners.size>1].join(':');
            const cached=penduBackgroundCache315.get(key);if(cached){ctx.drawImage(cached,0,0);return;}
            // Des faisceaux très diffus, des arcs et de petites étoiles : décor derrière les informations.
            ctx.save();ctx.beginPath();ctx.rect(0,0,W,height);ctx.clip();
            const bg=ctx.createLinearGradient(0,0,W,height);bg.addColorStop(0,lost?'#080E20':'#101E3B');bg.addColorStop(.38,lost?'#14233B':'#234A7A');bg.addColorStop(.72,lost?'#301C32':'#403364');bg.addColorStop(1,lost?'#100B1C':'#161B38');
            ctx.fillStyle=bg;ctx.fillRect(0,0,W,height);
            for(const [x,y,r,c] of [[W*.19,height*.36,W*.40,won?'rgba(42,142,188,.30)':lost?'rgba(41,72,112,.15)':'rgba(51,105,181,.24)'],[W*.76,height*.65,W*.47,won?'rgba(157,84,175,.30)':lost?'rgba(142,35,61,.19)':'rgba(102,66,156,.22)'],[W*.55,height*.14,W*.30,won?'rgba(236,175,71,.16)':lost?'rgba(140,46,56,.09)':'rgba(67,116,188,.12)']]){
                const halo=ctx.createRadialGradient(x,y,0,x,y,r);halo.addColorStop(0,c);halo.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=halo;ctx.fillRect(0,0,W,height);
            }
            ctx.save();ctx.beginPath();ctx.rect(0,0,W,height);ctx.clip();
            for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(W*.08,height*.96,W*(.33+i*.055),height*(.45+i*.07),-.36,0,Math.PI*2);ctx.strokeStyle='rgba(146,191,238,.085)';ctx.lineWidth=1.5;ctx.stroke();}
            for(let i=0;i<4;i++){ctx.beginPath();ctx.ellipse(W*.94,height*.12,W*(.24+i*.055),height*(.35+i*.08),-.4,0,Math.PI*2);ctx.strokeStyle='rgba(218,173,255,.095)';ctx.lineWidth=1.5;ctx.stroke();}
            const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
            for(let i=0;i<Math.round(height*.18);i++){const x=28+rnd()*(W-56),y=26+rnd()*(height-52),r=1+rnd()*2.2;ctx.fillStyle='rgba(213,226,255,'+(.09+rnd()*.23)+')';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
            if(won){for(let i=0;i<Math.round(height*.48);i++){const x=28+rnd()*(W-56),y=26+rnd()*(height-52);ctx.save();ctx.translate(x,y);ctx.rotate(rnd()*Math.PI*2);ctx.globalAlpha=.24+rnd()*.30;ctx.fillStyle=['#FFD34E','#FF729A','#63E6BE','#70B8FF','#FF9D59','#B99AFF','#F5F7FF'][i%7];if(i%5===0){ctx.beginPath();ctx.arc(0,0,2+rnd()*2,0,Math.PI*2);ctx.fill();}else ctx.fillRect(-2,-4,3+rnd()*4,5+rnd()*6);ctx.restore();}}
            const vignette=ctx.createRadialGradient(W/2,height*.45,Math.min(W,height)*.2,W/2,height*.45,Math.hypot(W,height)*.55);vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.38)');ctx.fillStyle=vignette;ctx.fillRect(0,0,W,height);
            ctx.restore();ctx.restore();
            // Redessiner le cadre et l'en-tête par-dessus le décor pleine surface.
            ctx.save();ctx.shadowColor='#FFD34E';ctx.shadowBlur=19;round(18,18,W-36,height-36,22,null,'#FFD34E',2.4);ctx.restore();
            txt('✦',64,58,27,gold,45);txt('✦',W-64,58,27,gold,45);
            txt(canvas===board.canvas?'PENDU REGAÏEN':won?(winners.size>1?'VICTOIRE PARTAGÉE !':'VICTOIRE COLLECTIVE !'):s.termine?'BILAN DE LA MANCHE':'CLASSEMENT PROVISOIRE',W/2,58,35,gold,W-160);
            txt(subtitle,W/2,103,17,muted,W-110);
            ctx.save();ctx.shadowColor='#FFD34E';ctx.shadowBlur=5;round(45,133,W-90,2,1,'rgba(255,215,0,.65)');ctx.restore();
            const layer=require('canvas').createCanvas(W,height);layer.getContext('2d').drawImage(canvas,0,0);penduBackgroundCache315.set(key,layer);while(penduBackgroundCache315.size>8)penduBackgroundCache315.delete(penduBackgroundCache315.keys().next().value);
        }
        atmosphere(H,315);
        const status=won?(winners.size>1?'MOT DÉCOUVERT - VICTOIRE PARTAGÉE':'MOT DÉCOUVERT !'):s.termine?(errors===6?'DÉFAITE COLLECTIVE':'TEMPS ÉCOULÉ - MOT RÉVÉLÉ'):'MOT MYSTÈRE - 7 LETTRES';
        const leftX=45,leftW=410,rightX=475,rightW=920,cx=935;
        round(leftX,151,leftW,429,22,'rgba(13,23,43,.87)','#7789AC',1.4);
        plain('ERREURS COLLECTIVES',250,176,19,muted);plain(errors+' / 6',250,223,52,accent);
        for(let i=0;i<6;i++){ctx.save();if(i<errors){ctx.shadowColor=red;ctx.shadowBlur=6;}round(72+i*60,260,52,12,5,i<errors?red:'#34445E');ctx.restore();}
        const gx=331,gy=366;
        line(77,536,423,536,'#D3DBEC',8);line(121,536,121,302,'#D3DBEC',8);line(121,302,gx,302,'#D3DBEC',8);line(167,302,121,348,'#D3DBEC',7);line(gx,302,gx,gy-25,'#D3DBEC',6);
        function bodyPart(placed,draw){ctx.save();ctx.strokeStyle=placed?accent:'#8295B7';ctx.lineWidth=6;ctx.lineCap='round';if(placed){ctx.shadowColor=accent;ctx.shadowBlur=8;}else{ctx.globalAlpha=.6;ctx.setLineDash([5,9]);}ctx.beginPath();draw();ctx.stroke();ctx.restore();}
        bodyPart(errors>=1,()=>ctx.arc(gx,gy,25,0,Math.PI*2));
        [[gx,gy+25,gx,gy+95],[gx,gy+37,gx-44,gy+76],[gx,gy+37,gx+44,gy+76],[gx,gy+95,gx-36,gy+153],[gx,gy+95,gx+36,gy+153]].forEach(([x1,y1,x2,y2],i)=>bodyPart(errors>=i+2,()=>{ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);}));
        plain(errors===6?'PLUS AUCUNE VIE':(6-errors)+' ERREUR'+(errors===5?'':'S')+' AVANT LA DÉFAITE',250,558,15,accent,380);
        plain('MOT MYSTÈRE',cx,164,16,muted);
        s.mot.split('').forEach((l,i)=>{const known=found.has(l),reveal=known||s.termine,c=known?green:s.termine?red:'#7C90B5';const x=leftX+leftW+31+i*130;round(x,183,120,88,17,known?'#173D36':s.termine?'#472C40':'#202D49',c,2);if(c===red){ctx.save();ctx.shadowColor=red;ctx.shadowBlur=6;round(x,183,120,88,17,null,c,2);ctx.restore();}plain(reveal?l:'-',x+60,227,48,known?'#D8FFEA':s.termine?'#FFD5DB':'#A6B6D1');});
        plain(status,cx,294,19,won?green:s.termine?red:muted,880);
        ['AZERTYUIOP','QSDFGHJKLM','WXCVBN'].forEach((str,r)=>[...str].forEach((l,i)=>{const step=90,x=cx-(str.length*step-7)/2+i*step,y=312+r*62,c=found.has(l)?green:bad.has(l)?red:'#8295B7';round(x,y,83,54,10,found.has(l)?'#20553F':bad.has(l)?'#63303F':'#253552',c,1.3);plain(l,x+41.5,y+27,30,white);}));
        plain((26-found.size-bad.size)+' DISPONIBLES  -  '+found.size+' TROUVÉE'+(found.size===1?'':'S')+'  -  '+bad.size+' REFUSÉE'+(bad.size===1?'':'S'),cx,503,16,muted,880);
        if(words.length){plain('MOTS INCORRECTS',cx,527,14,muted);words.forEach((w,i)=>{const n=words.length,ww=Math.min(245,870/n-9),x=cx-(n*(ww+9)-9)/2+i*(ww+9);round(x,542,ww,35,8,'#422D43','#A36C81',1);plain(w,x+ww/2,559.5,17,'#F0B4C1',ww-10);});}
        else plain('AUCUN MOT INCORRECT',cx,558,15,muted);
        let y=598;
        if(s.indiceTexte315){plain(s.indiceTexte315,W/2,y+15,18,orange,W-100);y+=42;}
        if(s.dernierCoup){const d=s.dernierCoup,c=/incorrect|refus/i.test(d.statut)?red:/bonne|exact|poker/i.test(d.statut)?green:orange;round(45,y,W-90,64,22,'rgba(20,35,49,.92)',c,1.5);avatar(d.userId,88,y+32,23,c);plain('DERNIER COUP',305,y+17,13,muted,330);plain(profiles.get(d.userId)?.name||'Membre',305,y+40,21,white,330);plain('PROPOSITION : '+d.proposition,720,y+32,18,white,410);plain(cleanDailyGameName315(String(d.statut||'').replace(/[*#`]/g,'')),1160,y+32,19,c,410);y+=80;}
        function glowingClockFooter(label,fy){
            ctx.save();ctx.font='bold 18px "LemonMilk", "Sans"';const tw=Math.min(W-150,ctx.measureText(label).width);ctx.restore();
            const clockX=(W-tw-32)/2+10;
            ctx.save();ctx.strokeStyle=gold;ctx.lineWidth=2;ctx.shadowColor='rgba(255,196,45,.75)';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(clockX,fy,10,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(clockX,fy-6);ctx.lineTo(clockX,fy);ctx.lineTo(clockX+4,fy+3);ctx.stroke();
            ctx.font='bold 18px "LemonMilk", "Sans"';ctx.fillStyle=gold;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,W/2+16,fy,W-150);ctx.restore();
        }
        plain(s.termine?(won?'BRAVO À TOUTES LES PERSONNES AYANT PARTICIPÉ !':'LA MANCHE EST TERMINÉE'):'3 ESSAIS PAR MEMBRE - UNE LETTRE OU UN MOT DE 7 LETTRES',W/2,H-(s.termine?33:61),15,white,W-110);
        if(!s.termine){
            const minutes=Math.max(0,Math.ceil((Number(s.expireAt)-Date.now())/60000));
            const time=Number.isFinite(minutes)?(minutes<=1?'MOINS D’UNE MINUTE':minutes+' MIN'):'';
            glowingClockFooter('TEMPS RESTANT : '+time,H-33);
        }
        const boardFile=new AttachmentBuilder(await penduPng315(canvas),{name:'pendu.png'});
        if(!s.termine)return {embeds:[new EmbedBuilder().setColor(parseInt(accent.slice(1),16)).setImage('attachment://pendu.png')],files:[boardFile],attachments:[],allowedMentions:{parse:[]}};
        ({canvas,round,txt,gold,white,muted}=podium);ctx=canvas.getContext('2d');
        atmosphere(podiumH,925);
        y=150;
        function reward(p){if(!s.dateKey&&!preview)return winners.has(p.id)?'+10 PTS • +3 GEMMES REGADEX (SIMULÉS)':'+3 PTS REGADEX (SIMULÉS)';if(!s.termine)return p.rank===1&&p.score>0?'+10 PTS • +3 GEMMES REGADEX*':'+3 PTS REGADEX*';if(winners.has(p.id))return (s.recompensesCredites315||[]).includes(p.id)?'+10 PTS • +3 GEMMES REGADEX':s.recompensesRevelationTraitees?'NON ÉLIGIBLE':'GAIN À CONFIRMER';return (s.participationCreditee315||[]).includes(p.id)?'+3 PTS REGADEX':s.recompensesParticipationTraitees?'NON ÉLIGIBLE':'GAIN À CONFIRMER';}
        if(!top.length){plain(sorted.length?'AUCUNE BONNE LETTRE POUR LE MOMENT':'AUCUNE PARTICIPATION',W/2,y+42,24,muted);y+=90;}
        function rankIcon(x,y,rank,c){
            ctx.save();ctx.fillStyle=c;
            if(rank===1){ctx.beginPath();ctx.moveTo(x-20,y-12);ctx.lineTo(x-10,y-4);ctx.lineTo(x,y-18);ctx.lineTo(x+10,y-4);ctx.lineTo(x+20,y-12);ctx.lineTo(x+15,y+9);ctx.lineTo(x-15,y+9);ctx.closePath();ctx.fill();ctx.fillRect(x-15,y+13,30,3);}
            else{ctx.beginPath();ctx.moveTo(x-10,y-16);ctx.lineTo(x,y-3);ctx.lineTo(x+10,y-16);ctx.lineWidth=4;ctx.strokeStyle=c;ctx.stroke();ctx.beginPath();ctx.arc(x,y+5,12,0,Math.PI*2);ctx.fill();}
            ctx.restore();if(rank!==1)plain(rank,x,y+5,13,'#172034');
        }
        for(let i=0;i<top.length;i+=3){
            let batch=top.slice(i,i+3);if(batch.length===3&&batch[0].rank===1&&batch[1].rank>1)batch=[batch[1],batch[0],batch[2]];
            const gap=24,widths=batch.map(p=>p.rank===1?450:410);let x=(W-widths.reduce((a,b)=>a+b,0)-(batch.length-1)*gap)/2;
            for(let j=0;j<batch.length;j++){
                const p=batch[j],w=widths[j],first=p.rank===1,c=!s.termine||won?({1:'#FFD34E',2:'#C4D8F4',3:'#EAA16B'}[p.rank]):'#AAB6CE',cy=y+8+(first?0:p.rank===2?24:38),bottom=y+292,h=bottom-cy,center=x+w/2;
                const fill=({1:'rgba(37,40,58,.90)',2:'rgba(28,41,63,.90)',3:'rgba(45,39,53,.90)'})[p.rank];
                round(x,cy,w,h,22,fill);ctx.save();ctx.shadowColor=c;ctx.shadowBlur=first?21:15;round(x,cy,w,h,22,null,c,first?2.5:1.6);ctx.restore();
                if(!s.termine||won)rankIcon(center,cy+30,p.rank,c);else plain(p.rank+'E',center,cy+25,20,c);
                avatar(p.id,center,bottom-179-(first?9:0),first?45:36,c);
                plain(profiles.get(p.id)?.name||'Membre',center,bottom-110,first?27:23,white,w-26);
                plain(p.score+' LETTRE'+(p.score===1?'':'S'),center,bottom-78,first?32:27,c,w-26);
                plain((s.tentativesJoueurs[p.id]||0)+'/3 ESSAIS UTILISÉS',center,bottom-50,15,muted,w-26);
                ctx.save();ctx.shadowColor=c;ctx.shadowBlur=4;line(x+24,bottom-34,x+w-24,bottom-34,c+'88',1);ctx.restore();
                plain(reward(p),center,bottom-16,19,white,w-30);x+=w+gap;
            }y+=310;
        }
        if(otherRows){
            const panelY=y+2,panelH=60+otherRows*otherStep;
            const panelW=Math.min(W-92,Math.max(520,Math.min(8,visibleOthers.length)*166+64));round((W-panelW)/2,panelY,panelW,panelH,22,'rgba(20,34,58,.92)','#697A9B',1.5);
            plain('AUTRES PARTICIPANT.ES ('+others.length+')',W/2,panelY+16,19,gold);
            y=panelY+30;
            for(let i=0;i<visibleOthers.length;i+=8){const batch=visibleOthers.slice(i,i+8),step=166;batch.forEach((p,j)=>{const x=(W-(batch.length-1)*step)/2+j*step;avatar(p.id,x,y+22,17,'#9BAAC5');plain(profiles.get(p.id)?.name||'Membre',x,y+47,14,white,155);if(mixedOthers)plain(reward(p),x,y+61,10,white,155);});y+=otherStep;}
            const rewards=visibleOthers.map(reward),same=rewards.every(v=>v===rewards[0]);plain(same?rewards[0]+' PAR MEMBRE'+(!s.termine?' ÉLIGIBLE':''):'GAINS INDIQUÉS SOUS CHAQUE MEMBRE',W/2,panelY+panelH-16,16,white,W-130);
            y=panelY+panelH+12;if(others.length>visibleOthers.length){plain('ET '+(others.length-visibleOthers.length)+' AUTRES MEMBRES',W/2,y+10,15,muted);y+=24;}
        }
        plain(s.termine?'RÉCOMPENSES REGADEX - RÔLE COLLECTIONNEUR.EUSE REQUIS':'* GAINS INDICATIFS SI VICTOIRE - RÔLE COLLECTIONNEUR.EUSE REQUIS',W/2,podiumH-65,14,muted);
        const footer=s.termine?(s.manche===1&&s.totalManches===2?'PROCHAINE MANCHE DANS 15 SECONDES':'PROCHAIN PENDU : DEMAIN À 21H00'):'FIN DE MANCHE : '+new Date(s.expireAt).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit'});
        glowingClockFooter(footer,podiumH-40);
        const file=new AttachmentBuilder(await penduPng315(canvas),{name:'pendu-podium.png'});
        const color=parseInt((won?green:s.termine?red:accent).slice(1),16);
        return {embeds:[new EmbedBuilder().setColor(color).setImage('attachment://pendu.png'),new EmbedBuilder().setColor(color).setImage('attachment://pendu-podium.png')],files:[boardFile,file],attachments:[],allowedMentions:{parse:[]}};
    }catch(error){console.warn('[PENDU] Canvas :',error?.message||error);return fallback();}
}

function penduLaunchContent315(manche){return (manche===1?'📢 **LE PENDU QUOTIDIEN DE 21H EST LANCÉ !** 🪢\n':'')+'**MANCHE '+manche+'/2 — '+(manche===2?'C’EST REPARTI ! Vos 3 essais sont réinitialisés.':'C’EST PARTI !')+'**\nVenez deviner le mot mystère de 7 lettres !';}
function buildPenduRow(session) {
    // Aucun bouton pour une session absente, terminée ou expirée.
    if (
        !session ||
        session.termine ||
        !Number.isFinite(session.expireAt) ||
        Date.now() >= session.expireAt
    ) {
        return session?[buildDailyGameNotificationRow()]:[];
    }

    const nbVotes = (session.votesPacte || []).length;
    const estTropDangereux = session.erreursCollectives >= 5;
    const label = estTropDangereux 
        ? '💡 Pacte indisponible (1 seule vie restante)' 
        : `💡 Pacte : Indice (${nbVotes}/3 votes) | Sacrifier 1 vie`;

    const btnPacte = new ButtonBuilder()
        .setCustomId('pendu_pacte_indice')
        .setLabel(label)
        .setStyle(estTropDangereux ? ButtonStyle.Secondary : ButtonStyle.Danger)
        .setDisabled(estTropDangereux);

    return [new ActionRowBuilder().addComponents(btnPacte,buildDailyGameNotificationButton())];
}

let lancementPenduEnCours = false;

async function lancerPenduQuotidien(guild, force = false, mancheSuivante = false) {
    const channel = guild.channels.cache.get(PENDU_CHANNEL_ID);
    if (!channel) {
        console.warn('[PENDU] Salon officiel introuvable.');
        return false;
    }

    if (lancementPenduEnCours) {
        console.log('[PENDU] Un lancement est déjà en cours.');
        return false;
    }

    const dateKey = getPenduDateKey();
    const sessionActuelle = penduBridge.getPenduData();

    // Cette protection s'applique également à !penduforce.
    // Une publication incertaine ne doit jamais être rejouée
    // avant réconciliation avec les messages Discord.
    if (penduBridge.getPenduPublicationPending()) {
        console.error(
            '[PENDU] Lancement refusé : publication précédente ' +
            'en attente de réconciliation.'
        );

        return false;
    }

    if (mancheSuivante && (!sessionActuelle?.termine || sessionActuelle.dateKey !== dateKey || sessionActuelle.manche !== 1 || sessionActuelle.totalManches !== 2)) return false;
    if (!force && !mancheSuivante && sessionActuelle?.dateKey === dateKey) {
        console.log(
            `[PENDU] Session du ${dateKey} déjà enregistrée : lancement ignoré.`
        );
        return false;
    }

    lancementPenduEnCours = true;

    try {
        // Une session terminée peut encore posséder des récompenses
        // en attente de confirmation RegaDex.
        //
        // Ne jamais la remplacer avant d'avoir terminé et
        // sauvegardé son attribution, même lors d'un lancement forcé.
        // Une victoire historique sans marqueur ne doit jamais
        // être récompensée automatiquement : elle peut déjà
        // avoir été créditée par l'ancien système.
        const attributionAncienneEnAttente = Boolean(
            sessionActuelle?.termine &&
            sessionActuelle.recompensesClassementTraitees === true &&
            sessionActuelle.recompensesRevelationTraitees !== true
        );

        if (attributionAncienneEnAttente) {
            console.warn(
                '[PENDU] Récompenses de la session précédente en attente :',
                sessionActuelle.recompensesRewardKey ||
                sessionActuelle.messageId
            );

            try {
                await attribuerRecompensesRevelationPendu(
                    sessionActuelle,
                    sessionActuelle.vainqueurId || null
                );
            } catch (error) {
                console.error(
                    '[PENDU] Nouvelle partie reportée : les récompenses ' +
                    'de la précédente ne sont pas confirmées.',
                    error
                );

                return false;
            }

            if (!sessionActuelle.recompensesRevelationTraitees) {
                console.error(
                    '[PENDU] Nouvelle partie refusée : ' +
                    'attribution précédente toujours en attente.'
                );

                return false;
            }
        }

        // Signaler les anciennes sessions ambiguës sans
        // inventer une nouvelle attribution.
        if (
            sessionActuelle?.termine &&
            !sessionActuelle.recompensesClassementTraitees &&
            !sessionActuelle.recompensesRevelationTraitees
        ) {
            console.warn(
                '[PENDU] Session historique sans marqueur de récompense :',
                sessionActuelle.messageId,
                'Aucune attribution automatique supplémentaire.'
            );
        }

        // Enregistrer durablement la session précédente avant
        // de créer et publier la nouvelle.
        //
        // Si la sauvegarde échoue, conserver l'ancienne session
        // pour permettre une nouvelle tentative ultérieure.
        try {
            await penduBridge.saveAll();
        } catch (error) {
            console.error(
                '[PENDU] Nouvelle partie reportée : sauvegarde ' +
                'de la session précédente impossible.',
                error
            );

            return false;
        }

        const manche = mancheSuivante ? 2 : 1;
        let mot = getMotDuPendu(dateKey + (manche - 1) * 5555);
        if (mancheSuivante && mot === sessionActuelle.mot) mot = PENDU_DICTIONNAIRE.find(m => m !== sessionActuelle.mot);
        const expireAt = Date.now() + 60 * 60 * 1000;

        const nouvelleSession = {
            dateKey,
            manche,
            totalManches: 2,
            bilanManches: mancheSuivante ? [...(sessionActuelle.bilanManches||[])] : [],
            mot,
            lettresTrouvees: [],
            lettresFausses: [],
            motsTentes: [],
            erreursCollectives: 0,
            expireAt,
            termine: false,
            vainqueurId: null,
            coupDePoker: null,
            votesPacte: [],
            tentativesJoueurs: {},
            bonnesLettresParJoueur: {},
            dernierCoup: null,
            compteurMessagesLongs: 0,
            messageId: null,
            // Identifiant immuable, même si l'embed est republié plus bas.
            podiumSeparate315:true,
            sessionId: require('node:crypto').randomUUID()
        };

        const embed = await penduCanvasPayload315(guild,nouvelleSession);

        // Un identifiant aléatoire distingue les publications forcées
        // successives, y compris lorsqu'elles ont la même date.
        const publicationToken = require('node:crypto').randomUUID();

        const publicationPending = {
            token: publicationToken,
            // Figer l'intention avant l'envoi : ne pas partager l'objet mutable.
            session: structuredClone(nouvelleSession),
            createdAt: Date.now(),

            // Identifier précisément la session remplacée.
            // Nécessaire pour distinguer une reprise légitime
            // d'une incohérence entre deux publications.
            previousMessageId: sessionActuelle?.messageId || null
        };

        penduBridge.setPenduPublicationPending(publicationPending);

        // Étape indispensable : sauvegarder l'intention AVANT
        // de publier quoi que ce soit sur Discord.
        try {
            await penduBridge.saveAll();
        } catch (error) {
            // Un échec réseau ne prouve pas que Discord n'a pas reçu
            // la sauvegarde : garder le journal et bloquer un relancement.
            penduBridge.setPenduPublicationPending(publicationPending);

            console.error(
                '[PENDU] Publication annulée : intention non sauvegardée.',
                error
            );

            return false;
        }

        // Le token figure dans le message officiel.
        // Il permettra de retrouver exactement cette publication.
        const ping=dailyGameLaunchPing(guild,'pendu',channel,manche===1&&!force&&!mancheSuivante);
        const sent = await channel.send({
            allowedMentions: ping.allowedMentions,
            content: ping.prefix+penduLaunchContent315(manche)+`\n-# Référence Pendu : ${publicationToken}`,
            ...embed,
            components: buildPenduRow(nouvelleSession)
        });

        nouvelleSession.messageId = sent.id;

        // Le message Discord a été publié.
        // La session devient active en mémoire, mais le journal
        // reste présent tant que sa persistance n'est pas confirmée.
        penduBridge.setPenduData(nouvelleSession);
        penduBridge.demanderSauvegarde();
        void sendDailyGameNotificationOverflow(channel,ping).catch(console.error);

        try {
            // Première sauvegarde :
            // enregistrer la session et son messageId tout en
            // conservant l'intention de publication.
            await penduBridge.saveAll();

            // Le message et la session sont désormais retrouvables
            // depuis une sauvegarde confirmée.
            penduBridge.setPenduPublicationPending(null);

            try {
                // Deuxième sauvegarde :
                // confirmer durablement la clôture du journal.
                await penduBridge.saveAll();
            } catch (error) {
                // Si la clôture n'est pas confirmée, rétablir
                // le journal afin de bloquer tout nouveau lancement.
                penduBridge.setPenduPublicationPending(
                    publicationPending
                );

                penduBridge.demanderSauvegarde();

                console.error(
                    '[PENDU] Session sauvegardée, mais clôture ' +
                    'du journal non confirmée :',
                    error
                );
            }

            console.log(
                '[PENDU] Nouvelle session publiée :',
                nouvelleSession.messageId
            );
        } catch (error) {
            // La publication Discord a réussi, mais pas la
            // première sauvegarde de confirmation.
            //
            // Conserver le journal pour empêcher notamment
            // un nouveau !penduforce dans le même processus.
            penduBridge.setPenduPublicationPending(
                publicationPending
            );

            penduBridge.demanderSauvegarde();

            console.error(
                '[PENDU] Message publié, sauvegarde non confirmée. ' +
                'Nouveaux lancements bloqués jusqu’à réconciliation :',
                error
            );
        }

        // Fermer visuellement l'ancienne partie sans risquer
        // d'annuler le lancement de la nouvelle.
        if (
            sessionActuelle?.messageId &&
            sessionActuelle.messageId !== sent.id
        ) {
            try {
                const ancienMessage = await channel.messages
                    .fetch(sessionActuelle.messageId)
                    .catch(() => null);

                if (ancienMessage) {
                    const ancienneSessionTerminee = {
                        ...sessionActuelle,
                        termine: true
                    };

                    await ancienMessage.edit({
                        ...penduBoardOnly315(await penduCanvasPayload315(guild,ancienneSessionTerminee)),
                        components: [buildDailyGameNotificationRow()]
                    });
                }
            } catch (error) {
                console.warn(
                    '[PENDU] Impossible de clôturer visuellement l’ancienne partie :',
                    error
                );
            }
        }

        console.log(
            `[PENDU] Session ${dateKey} lancée avec succès ` +
            `(message ${sent.id}).`
        );

        return true;

    } catch (error) {
        console.error(
            '[PENDU] Échec du lancement de la session :',
            error
        );

        return false;

    } finally {
        // Libération garantie, même si Discord refuse l'envoi.
        lancementPenduEnCours = false;
    }
}

// ==========================================
//  CLASSEMENTS ET STATISTIQUES
// ==========================================

function buildPenduGuideEmbed() {
    return new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle('📘 Guide du Pendu Quotidien')
        .setDescription(
            `Le Pendu se joue tous les soirs à **21h00** dans <#${PENDU_CHANNEL_ID}> (**2 manches**, 1 heure maximum chacune) :\n\n` +
            `• **Mot mystère :** strictement **7 lettres**.\n` +
            `• **Essais personnels :** **3 essais** par joueur *(1 lettre unique ou directement le mot de 7 lettres)*.\n` +
            `• **Potence collective :** **6 erreurs max** pour tout le salon *(indice de survie auto à 4/6 erreurs + bouton Pacte à 3 votes)*.\n\n` +
            `### 🏆 Récompenses\n` +
            `• Le/la/les joueurs ayant trouvé le plus de bonnes lettres remportent la manche (**+3 pts** au classement hebdo \`!pendutop\`).\n` +
            `• **Prime Coup de Poker :** **+2 pts bonus** si tu trouves le mot entier alors qu'il reste au moins 3 lettres cachées !\n` +
            `• **+10 points RegaDex et 3 gemmes** pour le/la/les vainqueur·es, **+3 points RegaDex** pour les autres participant.e.s *(rôle Collectionneur.euse requis)*.`
        )
        .setFooter({ text: 'Tape !pendu pour voir l\'état de la partie ou remettre l\'embed en bas' });
}

function buildPenduStatsEmbed(cible) {
    const stats = penduBridge.getPenduStats() || {};
    const s = stats[cible.id] || {};

    // Compatibilité avec les anciens profils et les champs manquants.
    const nombreValide = (valeur) => {
        const nombre = Number(valeur);
        return Number.isFinite(nombre) && nombre >= 0 ? nombre : 0;
    };

    const victoires = nombreValide(s.victoires);
    const parties = nombreValide(s.parties);
    const points = nombreValide(s.points);

    const pct = parties > 0
        ? Math.round((victoires / parties) * 100)
        : 0;

    // Compatible avec GuildMember et User.
    const nom = cible.displayName
        || cible.globalName
        || cible.user?.globalName
        || cible.user?.username
        || cible.username
        || 'Joueur inconnu';

    return new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle(`🪢 Statistiques Pendu de ${nom}`)
        .addFields(
            { name: '🏆 Victoires', value: `**${victoires}**`, inline: true },
            { name: '⭐ Points gagnés', value: `**${points}**`, inline: true },
            { name: '🎮 Parties jouées', value: `**${parties}**`, inline: true },
            { name: '📈 Taux de réussite', value: `**${pct}%**`, inline: true }
        )
        .setFooter({
            text: 'Pendu Quotidien tous les soirs à 21h00 • Regaïa'
        });
}

function buildClassementHebdomadaireEmbed(guild, authorId) {
    const weekKey = getPenduWeekKey();
    const penduStats = penduBridge.getPenduStats();
    const motusStats = penduBridge.getMotusStats();
    const rebusStats = penduBridge.getRebusStats();

    const membresIds = new Set([
        ...Object.keys(penduStats),
        ...Object.keys(motusStats),
        ...Object.keys(rebusStats)
    ]);

    const table = [];

    const scoreValide = (valeur) => {
        const nombre = Number(valeur);
        return Number.isFinite(nombre) && nombre >= 0 ? nombre : 0;
    };

    for (const uid of membresIds) {
        const pPendu = scoreValide(
            penduStats[uid]?.hebdo?.[weekKey]
        );

        const pMotus = scoreValide(
            motusStats[uid]?.hebdo?.[weekKey]
        ) * 3;

        const pRebus = scoreValide(
            rebusStats[uid]?.hebdo?.[weekKey]
        );

        const total = pPendu + pMotus + pRebus;

        if (total > 0) {
            table.push({ uid, pMotus, pRebus, pPendu, total });
        }
    }

    table.sort((a, b) => b.total - a.total);
    const top7 = table.slice(0, 7);

    const medailles = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣'];

    const lignes = top7.map((item, i) => {
        const med = medailles[i];

        // Les mentions fonctionnent même si le membre n'est pas en cache.
        const joueur = `<@${item.uid}>`;

        return `${med} ${joueur}\n` +
               `> 🟩 Motus : **${item.pMotus} pts** | 🧩 Rébus : **${item.pRebus} pts** | 🪢 Pendu : **${item.pPendu} pts**\n` +
               `> 🌟 **Total Semaine : ${item.total} pts**`;
    });

    const userRankIndex = table.findIndex(item => item.uid === authorId);
    let footerTxt = "Participe au Motus (10h/19h), Rébus (15h) et Pendu (21h) pour marquer des points !";
    if (userRankIndex !== -1) {
        footerTxt = `Ta position : #${userRankIndex + 1} avec ${table[userRankIndex].total} points cumulés cette semaine !`;
    }

    const embed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle(`🏆 CLASSEMENT HEBDOMADAIRE DES MINI-JEUX (${weekKey})`)
        .setDescription(
            `Voici les scores des meilleurs joueurs de la semaine combinant tous les mini-jeux du serveur !\n\n` +
            (lignes.length > 0 ? lignes.join('\n\n') : '*Aucun point marqué cette semaine.*')
        )
        .setFooter({ text: footerTxt });

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`pendu_top10_${authorId}`)
            .setLabel('👑 Top 10 Général du Serveur')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`pendu_view_stats_${authorId}`)
            .setLabel('🪢 Mes Stats')
            .setStyle(ButtonStyle.Secondary)
    );

    row.addComponents(qolCloseButton('pendu_close_'+authorId));
    return { embed, row };
}

function buildTop10GlobalEmbed(guild, authorId) {
    const penduStats = penduBridge.getPenduStats();
    const motusStats = penduBridge.getMotusStats();
    const rebusStats = penduBridge.getRebusStats();

    const membresIds = new Set([
        ...Object.keys(penduStats),
        ...Object.keys(motusStats),
        ...Object.keys(rebusStats)
    ]);

    const table = [];

    const scoreValide = (valeur) => {
        const nombre = Number(valeur);
        return Number.isFinite(nombre) && nombre >= 0 ? nombre : 0;
    };

    for (const uid of membresIds) {
        const pPendu = scoreValide(
            penduStats[uid]?.points
        );

        const pMotus = scoreValide(
            motusStats[uid]?.victoires
        ) * 3;

        const pRebus = scoreValide(
            rebusStats[uid]?.points
        );

        const total = pPendu + pMotus + pRebus;

        if (total > 0) {
            table.push({ uid, pMotus, pRebus, pPendu, total });
        }
    }

    table.sort((a, b) => b.total - a.total);
    const top10 = table.slice(0, 10);

    const medailles = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];

    const colonnes = top10.map((item, i) => {
        const med = medailles[i];

        // Ne pas dépendre du cache des membres du serveur.
        const joueur = `<@${item.uid}>`;

        return `${med} ${joueur} — **${item.total} pts** (🟩 ${item.pMotus} | 🧩 ${item.pRebus} | 🪢 ${item.pPendu})`;
    });

    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('👑 TOP 10 DES MEILLEURS JOUEURS DU SERVEUR (GLOBAL)')
        .setDescription(
            `Le panthéon des maîtres des mini-jeux de Regaïa !\n\n` +
            (colonnes.length > 0 ? colonnes.join('\n') : '*Aucun joueur classé.*')
        )
        .setFooter({ text: 'Barème : 3 pts / victoire Motus • 1 pt / manche Rébus • 3 pts / victoire Pendu' });

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`pendu_hebdo_${authorId}`)
            .setLabel('⬅️ Retour au Classement Hebdo')
            .setStyle(ButtonStyle.Secondary)
    );

    row.addComponents(qolCloseButton('pendu_close_'+authorId));
    return { embed, row };
}

// ==========================================
//  GESTION DES MESSAGES (!)
// ==========================================

async function envoyerSolutionPrivee(message, titre, description, couleur) {
    if (message.author.id !== EPSYS_ID) return true;
    try {
        await message.author.send({
            embeds: [new EmbedBuilder().setColor(couleur).setTitle(titre)
                .setDescription(description).setFooter({ text: 'Epsys-only • Consultation sans modification de la partie' })],
            allowedMentions: { parse: [] }
        });
    } catch {
        if (message.guild) await message.reply({ content: '🔒 Impossible de t’envoyer la solution en MP. Vérifie tes paramètres de confidentialité.', allowedMentions: { repliedUser: false } }).catch(() => {});
    }
    return true;
}

async function handlePenduMessage(message, response, client, helpers) {
    const session = penduBridge.getPenduData();
    const penduStats = penduBridge.getPenduStats();
    const now = Date.now();
    const rawContent = message.content.trim();
    const cmd = rawContent.split(/\s+/)[0]?.toLowerCase();
    const command = cmd;

    if (cmd === '!pendusolve') {
        if (message.author.id !== EPSYS_ID) return true;
        const test = rawContent.split(/\s+/)[1]?.toLowerCase() === 'test';
        const current = test ? penduTestSessions.get(message.channel.id) : session;
        const active = current?.mot && !current.termine && Number.isFinite(current.expireAt) && now < current.expireAt;
        const description = active
            ? '🔤 **Réponse :** ' + current.mot + '\n⏳ **Fin :** <t:' + Math.floor(current.expireAt / 1000) + ':R>' + (test ? '\n🧪 Partie de test' : '')
            : 'Aucune partie de Pendu ' + (test ? 'test dans ce salon' : 'officielle') + ' n’est actuellement active.';
        return envoyerSolutionPrivee(message, '🔐 Solution du Pendu', description, 0x3498db);
    }

    // 0. Commande de test Pendu (Epsys-only)
    if (cmd === '!pendutest') {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande de test est réservée à Epsys.");
            return true;
        }

        // Un test ne doit jamais intercepter les propositions
        // destinées à la partie officielle du Pendu.
        if (message.channel.id === PENDU_CHANNEL_ID) {
            await message.reply(
                "⛔ **Impossible de lancer un Pendu test dans le salon officiel !** " +
                "Utilise un autre salon pour éviter de perturber la partie quotidienne."
            );
            return true;
        }

        const ancienneSession = penduTestSessions.get(message.channel.id);

        if (ancienneSession) {
            const testEncoreActif =
                !ancienneSession.termine &&
                Number.isFinite(ancienneSession.expireAt) &&
                Date.now() < ancienneSession.expireAt;

            if (testEncoreActif) {
                await message.reply(
                    "⚠️ Un test du Pendu est déjà actif dans ce salon. " +
                    "Termine-le ou utilise son bouton « Stopper le mini-jeu » avant d'en lancer un autre."
                );
                return true;
            }

            // Nettoyage d'un ancien test terminé ou expiré.
            penduTestSessions.delete(message.channel.id);

            if (ancienneSession.messageId) {
                const ancienMessage = await message.channel.messages
                    .fetch(ancienneSession.messageId)
                    .catch(() => null);

                if (ancienMessage) {
                    await ancienMessage.edit({
                        components: []
                    }).catch(console.error);
                }
            }
        }

        const motAlea = PENDU_DICTIONNAIRE[Math.floor(Math.random() * PENDU_DICTIONNAIRE.length)];
        const expireAt = Date.now() + 60 * 60 * 1000;

        const sessionTest = {
            mot: motAlea,
            lettresTrouvees: [],
            lettresFausses: [],
            motsTentes: [],
            erreursCollectives: 0,
            expireAt,
            termine: false,
            tentatives: 0,
            bonnesLettres: 0,
            tentativesJoueurs:{},bonnesLettresParJoueur:{},manche:1,totalManches:2,
            lettresRefusees: [],
            messageId: null
        };

        const embedTest = await penduCanvasPayload315(message.guild,sessionTest);
        const rowStop = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`stop_test_pendu_${message.channel.id}`)
                .setLabel('🛑 Stopper le mini-jeu')
                .setStyle(ButtonStyle.Danger)
        );

        const sentTest = await message.channel.send({
            content: `🧪 **[MODE TEST] Partie de Pendu lancée dans ce salon ! (Essais illimités)**`,
            ...embedTest,
            components: [rowStop]
        });

        sessionTest.messageId = sentTest.id;
        penduTestSessions.set(message.channel.id, sessionTest);
        return true;
    }

    // Gestion du salon de test solo
    if (penduTestSessions.has(message.channel.id) && !message.content.startsWith('!')) {
        const sTest = penduTestSessions.get(message.channel.id);

        // Nettoyage d'un test expiré lors du prochain message du salon.
        if (sTest && !sTest.termine && Date.now() >= sTest.expireAt) {
            sTest.termine = true;
            penduTestSessions.delete(message.channel.id);

            if (sTest.messageId) {
                const ancienMessage = await message.channel.messages
                    .fetch(sTest.messageId)
                    .catch(() => null);

                if (ancienMessage) {
                    await refreshPendu315(message.channel,message.guild,sTest,true);
                }
            }

            if(!sTest.podiumMessageId315)await refreshPendu315(message.channel,message.guild,sTest,true);

            return false;
        }

        if (sTest && !sTest.termine && Date.now() < sTest.expireAt) {
            // Une proposition au Pendu doit obligatoirement être un mot unique (pas une phrase de discussion)
            const motsMessage = message.content.trim().split(/\s+/);
            if (motsMessage.length !== 1) {
                return false;
            }

            const rawGuess = message.content.trim().toUpperCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "");

            // Accepter uniquement une lettre ou un mot de 7 lettres,
            // sans chiffres, ponctuation ni autres caractères parasites.
            if (
                !/^[A-Z]+$/.test(rawGuess) ||
                (rawGuess.length !== 1 && rawGuess.length !== 7)
            ) {
                return false;
            }

            // Détection des doublons en mode test
            const doublonTest =
                (rawGuess.length === 1 &&
                    (sTest.lettresTrouvees.includes(rawGuess) ||
                     sTest.lettresFausses.includes(rawGuess))) ||
                (rawGuess.length === 7 &&
                    (sTest.motsTentes || []).includes(rawGuess));

            if (doublonTest) {
                const terme = rawGuess.length === 1 ? `la lettre **« ${rawGuess} »**` : `le mot **« ${rawGuess} »**`;
                const mAvert = await message.channel.send(`⚠️ <@${message.author.id}>, ${terme} a déjà été proposé dans ce test !`);
                setTimeout(() => {
                    mAvert.delete().catch(() => {});
                    message.delete().catch(() => {});
                }, 5000);
                return true;
            }

            // Suppression automatique si c'est 1 seule lettre pour laisser le chat propre
            if (rawGuess.length === 1) {
                void message.delete().catch(() => {});
            }

            sTest.tentatives++;
            const previousScore=sTest.bonnesLettres;
            const uid=message.author.id;
            sTest.tentativesJoueurs||={};sTest.bonnesLettresParJoueur||={};
            sTest.tentativesJoueurs[uid]=(sTest.tentativesJoueurs[uid]||0)+1;

            // Cas 1 : Mot complet de 7 lettres
            if (rawGuess.length === 7) {
                if (rawGuess === sTest.mot) {
                    const lettresRestantes = [
                        ...new Set(
                            sTest.mot.split('').filter(
                                lettre => !sTest.lettresTrouvees.includes(lettre)
                            )
                        )
                    ];

                    sTest.bonnesLettres += lettresRestantes.length;
                    sTest.lettresTrouvees = [...new Set(sTest.mot.split(''))];

                    sTest.dernierCoup = {
                        userId: message.author.id,
                        proposition: rawGuess,
                        statut: '🟢 **Mot exact trouvé !** 🎉'
                    };
                } else {
                    sTest.erreursCollectives++;

                    if (!sTest.motsTentes) {
                        sTest.motsTentes = [];
                    }

                    if (!sTest.motsTentes.includes(rawGuess)) {
                        sTest.motsTentes.push(rawGuess);
                    }

                    sTest.dernierCoup = {
                        userId: message.author.id,
                        proposition: rawGuess,
                        statut: '❌ **Mot incorrect !**'
                    };
                }
            }
            // Cas 2 : Lettre individuelle
            else if (rawGuess.length === 1) {
                if (sTest.mot.includes(rawGuess)) {
                    sTest.lettresTrouvees.push(rawGuess);
                    sTest.bonnesLettres++;
                    sTest.dernierCoup = {
                        userId: message.author.id,
                        proposition: rawGuess,
                        statut: '🟢 **Bonne lettre !**'
                    };
                } else {
                    sTest.lettresFausses.push(rawGuess);
                    sTest.lettresRefusees.push(rawGuess);
                    sTest.erreursCollectives++;
                    sTest.dernierCoup = {
                        userId: message.author.id,
                        proposition: rawGuess,
                        statut: '❌ **Refusée !**'
                    };
                }
            }

            sTest.bonnesLettresParJoueur[uid]=(sTest.bonnesLettresParJoueur[uid]||0)+sTest.bonnesLettres-previousScore;
            // Vérification VICTOIRE
            const gagneTest = sTest.mot.split('').every(l => sTest.lettresTrouvees.includes(l));
            if (gagneTest) {
                sTest.termine = true;
                penduTestSessions.delete(message.channel.id);

                // Met à jour l'embed de base en retirant le bouton
                if (sTest.messageId) {
                    const msgEmbed = await message.channel.messages.fetch(sTest.messageId).catch(() => null);
                    if (msgEmbed) {
                        await refreshPendu315(message.channel,message.guild,sTest,true);
                    }
                }

                const lettresIncorrectesTest = [
                    ...new Set(sTest.lettresFausses || [])
                ].sort();

                const motsIncorrectsTest = [
                    ...new Set(sTest.motsTentes || [])
                ];

                const embedVictoireTest = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle('🎉 [TEST] MOT DÉCOUVERT AVEC SUCCÈS !')
                    .setDescription(
                        `🔤 **Le mot était bien :** \`${sTest.mot}\`\n\n` +
                        `• **Erreurs commises :** ${sTest.erreursCollectives}/6\n` +
                        `• **Lettres incorrectes :** \`${lettresIncorrectesTest.join(' ') || 'Aucune'}\`\n` +
                        `• **Mots incorrects :** \`${motsIncorrectsTest.join(', ') || 'Aucun'}\``
                    );

                if(!sTest.podiumMessageId315)await refreshPendu315(message.channel,message.guild,sTest,true);
                return true;
            }

            // Vérification DÉFAITE (6 erreurs atteintes) -> Envoi de l'embed de fin officiel
            if (sTest.erreursCollectives >= 6) {
                sTest.termine = true;
                penduTestSessions.delete(message.channel.id);

                // Met à jour l'embed de base en potence complète sans bouton
                if (sTest.messageId) {
                    const msgEmbed = await message.channel.messages.fetch(sTest.messageId).catch(() => null);
                    if (msgEmbed) {
                        await refreshPendu315(message.channel,message.guild,sTest,true);
                    }
                }

                const lettresFaussesTest = [
                    ...new Set(sTest.lettresFausses || [])
                ].sort();

                const motsIncorrectsTest = [
                    ...new Set(sTest.motsTentes || [])
                ];

                const embedDefaiteTest = new EmbedBuilder()
                    .setColor(0xe74c3c)
                    .setTitle('💀 [TEST] PENDU COMPLET ! (Fin de partie)')
                    .setDescription(
                        `${PENDU_DESSINS[6]}\n` +
                        `Le nombre d'erreurs maximal (6/6) a été atteint !\n\n` +
                        `🔤 **Le mot mystère était :** \`${sTest.mot}\`\n\n` +
                        `❌ **Lettres incorrectes :** \`${lettresFaussesTest.join(' ') || 'Aucune'}\`\n` +
                        `📝 **Mots incorrects :** \`${motsIncorrectsTest.join(', ') || 'Aucun'}\``
                    );

                if(!sTest.podiumMessageId315)await refreshPendu315(message.channel,message.guild,sTest,true);
                return true;
            }

            // Si la partie continue : mise à jour sur place de l'embed
            void refreshPendu315(message.channel,message.guild,sTest,true);
            return true;
        }
    }

    // 1. Détection des propositions dans le salon officiel #pendu
    if (message.channel.id === PENDU_CHANNEL_ID && !message.content.startsWith('!')) {

        // Fermer une session officielle expirée dès le prochain message.
        if (
            session.mot &&
            !session.termine &&
            Number.isFinite(session.expireAt) &&
            now >= session.expireAt
        ) {
            session.termine = true;
            penduBridge.demanderSauvegarde();

            if (session.messageId) {
                const ancienMessage = await message.channel.messages
                    .fetch(session.messageId)
                    .catch(() => null);

                if (ancienMessage) {
                    await refreshPendu315(message.guild.channels.cache.get(PENDU_CHANNEL_ID)||message.channel,message.guild,session);
                }
            }

            await attribuerParticipationPendu(session);
            await refreshPendu315(message.channel,message.guild,session);

            return false;
        }

        if (session.mot && !session.termine && session.expireAt && now < session.expireAt) {
            // Une proposition au Pendu doit être un mot unique (évite que "c'est bon" ou "ah ouais" fassent 7 lettres)
            const motsMessage = message.content.trim().split(/\s+/);
            const estMotUnique = (motsMessage.length === 1);

            const rawGuess = message.content.trim().toUpperCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "");

            // Une proposition doit contenir uniquement des lettres.
            // Les chiffres, symboles et ponctuations ne sont pas acceptés.
            if (estMotUnique && !/^[A-Z]+$/.test(rawGuess)) {
                return false;
            }

            // Initialisation des structures de données
            if (!session.tentativesJoueurs) session.tentativesJoueurs = {};
            if (!session.bonnesLettresParJoueur) session.bonnesLettresParJoueur = {};
            if (!session.lettresRefuseesParJoueur) session.lettresRefuseesParJoueur = {};

            const uid = message.author.id;

            // Cas A : Le joueur propose 1 seule lettre OU le mot entier de 7 lettres (UN SEUL MOT uniquement)
            if (estMotUnique && (rawGuess.length === 1 || rawGuess.length === 7)) {
                if (!session.tentativesJoueurs[uid]) session.tentativesJoueurs[uid] = 0;
                if (!session.bonnesLettresParJoueur[uid]) session.bonnesLettresParJoueur[uid] = 0;
                if (!session.lettresRefuseesParJoueur[uid]) session.lettresRefuseesParJoueur[uid] = [];

                // 1. Vérification : joueur ayant déjà épuisé ses 3 essais
                if (session.tentativesJoueurs[uid] >= 3) {
                    const mAvert = await message.channel.send(`❌ <@${uid}>, tu as déjà utilisé tes **3 essais** pour cette partie !`);
                    setTimeout(() => {
                        mAvert.delete().catch(() => {});
                        message.delete().catch(() => {});
                    }, 5000);
                    return true;
                }

                if (!session.motsTentes) session.motsTentes = [];
                if (!session.lettresFausses) session.lettresFausses = [];

                // 2. Vérification : doublons (lettre ou mot déjà proposé) -> réaction discrète anti-missclick, aucun spam dans le chat
                const estDoublonLettre = rawGuess.length === 1 && (session.lettresTrouvees.includes(rawGuess) || session.lettresFausses.includes(rawGuess));
                const estDoublonMot = rawGuess.length === 7 && session.motsTentes.includes(rawGuess);

                if (estDoublonLettre || estDoublonMot) {
                    // Tolérance anti-missclick : on réagit avec ⚠️ puis on supprime le message du joueur après 3 secondes sans polluer
                    await message.react('⚠️').catch(() => {});
                    setTimeout(() => {
                        message.delete().catch(() => {});
                    }, 3000);
                    return true;
                }

                // 3. Proposition valide : suppression immédiate de la lettre pour laisser le chat propre
                if (rawGuess.length === 1) {
                    void message.delete().catch(() => {});
                }

                session.tentativesJoueurs[uid]++;
                const motComplet = session.mot;
                const essaisRestants = 3 - session.tentativesJoueurs[uid];
                const pluriel = essaisRestants > 1 ? 's' : '';

                penduBridge.trackBattlePassProgress?.(uid, 'pendu_essai', 1);
                const nbTotalEssais = Object.values(session.tentativesJoueurs).reduce((a, b) => a + b, 0);
                if (nbTotalEssais === 1) {
                    penduBridge.trackBattlePassProgress?.(uid, 'pendu_premier', 1);
                }

                if (!penduStats[uid]) {
                    penduStats[uid] = {
                        victoires: 0,
                        parties: 0,
                        points: 0,
                        hebdo: {}
                    };
                }

                // Normaliser les anciens profils avant toute incrémentation.
                const statsJoueur = penduStats[uid];

                for (const champ of ['victoires', 'parties', 'points']) {
                    const valeur = Number(statsJoueur[champ]);

                    statsJoueur[champ] =
                        Number.isFinite(valeur) && valeur >= 0
                            ? valeur
                            : 0;
                }

                if (
                    !statsJoueur.hebdo ||
                    typeof statsJoueur.hebdo !== 'object' ||
                    Array.isArray(statsJoueur.hebdo)
                ) {
                    statsJoueur.hebdo = {};
                }

                if (session.tentativesJoueurs[uid] === 1) {
                    statsJoueur.parties++;
                    penduBridge.trackBattlePassProgress?.(uid, 'pendu_jours', 1);
                }

                // Cas 1 : Mot complet de 7 lettres
                if (rawGuess.length === 7) {
                    if (rawGuess === motComplet) {
                        // Compter les lettres distinctes encore cachées,
                        // et non leurs occurrences dans le mot.
                        const restantes = [
                            ...new Set(
                                motComplet.split('').filter(
                                    lettre => !session.lettresTrouvees.includes(lettre)
                                )
                            )
                        ];

                        const estCoupDePoker = restantes.length >= 3;

                        if (estCoupDePoker) {
                            session.coupDePoker = uid;
                        }

                        session.bonnesLettresParJoueur[uid] += Math.max(restantes.length, 1);
                        session.lettresTrouvees = [...new Set(motComplet.split(''))];
                        session.dernierCoup = {
                            userId: uid,
                            proposition: rawGuess,
                            statut: estCoupDePoker
                                ? `🎰 **COUP DE POKER RÉUSSI !** Mot exact avec **${restantes.length} lettres cachées** (+2 pts bonus) ! 🎉`
                                : `🟢 **Mot exact trouvé !** 🎉`
                        };
                    } else {
                        session.erreursCollectives++;

                        if (!session.motsTentes.includes(rawGuess)) {
                            session.motsTentes.push(rawGuess);
                        }

                        session.dernierCoup = {
                            userId: uid,
                            proposition: rawGuess,
                            statut: `❌ **Mot incorrect !** *(${essaisRestants}/3 essai${pluriel} restant${pluriel})*`
                        };

                        // L'indice de survie doit aussi se déclencher
                        // lorsque la quatrième erreur est un mot incorrect.
                        if (
                            session.erreursCollectives === 4 &&
                            !session.indiceDonne
                        ) {
                            session.indiceDonne = true;

                            const voyellesRestantes = [
                                ...new Set(
                                    motComplet.split('').filter(
                                        lettre =>
                                            'AEIOUY'.includes(lettre) &&
                                            !session.lettresTrouvees.includes(lettre)
                                    )
                                )
                            ];

                            if (voyellesRestantes.length > 0) {
                                session.indiceTexte315='INDICE DE SURVIE : '+voyellesRestantes.length+' VOYELLE(S) DISTINCTE(S) À TROUVER';
                                void message.channel.send(
                                    `🛡️ **INDICE DE SURVIE (4/6 erreurs) :** ` +
                                    `Il reste encore **${voyellesRestantes.length} voyelle(s) différente(s)** ` +
                                    `non découverte(s) dans ce mot !`
                                ).catch(console.error);
                            } else {
                                const lettresRestantes = [
                                    ...new Set(
                                        motComplet.split('').filter(
                                            lettre =>
                                                !session.lettresTrouvees.includes(lettre)
                                        )
                                    )
                                ];

                                if (lettresRestantes.length > 0) {
                                    const lettreOfferte = lettresRestantes[
                                        Math.floor(Math.random() * lettresRestantes.length)
                                    ];

                                    session.lettresTrouvees.push(lettreOfferte);
                                    session.indiceTexte315='INDICE DE SURVIE : LETTRE '+lettreOfferte+' OFFERTE';

                                    void message.channel.send(
                                        `🛡️ **INDICE DE SURVIE (4/6 erreurs) :** ` +
                                        `La potence approche ! Cacabot vous offre ` +
                                        `la lettre **« ${lettreOfferte} »** !`
                                    ).catch(console.error);
                                }
                            }
                        }
                    }
                }
                // Cas 2 : Lettre individuelle
                else if (rawGuess.length === 1) {
                    if (motComplet.includes(rawGuess)) {
                        session.lettresTrouvees.push(rawGuess);
                        session.bonnesLettresParJoueur[uid]++;
                        penduBridge.trackBattlePassProgress?.(uid, 'pendu_bonne_lettre', 1);
                        session.dernierCoup = {
                            userId: uid,
                            proposition: rawGuess,
                            statut: `🟢 **Bonne lettre !** *(${essaisRestants}/3 essai${pluriel} restant${pluriel})*`
                        };
                    } else {
                        if (!session.lettresFausses.includes(rawGuess)) {
                            session.lettresFausses.push(rawGuess);
                            session.erreursCollectives++;
                        }
                        session.dernierCoup = {
                            userId: uid,
                            proposition: rawGuess,
                            statut: `❌ **Refusée !** *(${essaisRestants}/3 essai${pluriel} restant${pluriel})*`
                        };

                        // Indice de survie automatique déclenché à la 4ème erreur collective (sur 6)
                        if (session.erreursCollectives === 4 && !session.indiceDonne) {
                            session.indiceDonne = true;

                            const voyellesRestantes = [
                                ...new Set(
                                    motComplet.split('').filter(
                                        lettre =>
                                            'AEIOUY'.includes(lettre) &&
                                            !session.lettresTrouvees.includes(lettre)
                                    )
                                )
                            ];

                            if (voyellesRestantes.length > 0) {
                                session.indiceTexte315='INDICE DE SURVIE : '+voyellesRestantes.length+' VOYELLE(S) DISTINCTE(S) À TROUVER';
                                void message.channel.send(
                                    `🛡️ **INDICE DE SURVIE (4/6 erreurs) :** ` +
                                    `Il reste encore **${voyellesRestantes.length} voyelle(s) différente(s)** ` +
                                    `non découverte(s) dans ce mot !`
                                ).catch(console.error);
                            } else {
                                const lettresRestantes = [
                                    ...new Set(
                                        motComplet.split('').filter(
                                            lettre => !session.lettresTrouvees.includes(lettre)
                                        )
                                    )
                                ];

                                if (lettresRestantes.length > 0) {
                                    const lettreOfferte = lettresRestantes[
                                        Math.floor(Math.random() * lettresRestantes.length)
                                    ];

                                    session.lettresTrouvees.push(lettreOfferte);
                                    session.indiceTexte315='INDICE DE SURVIE : LETTRE '+lettreOfferte+' OFFERTE';

                                    void message.channel.send(
                                        `🛡️ **INDICE DE SURVIE (4/6 erreurs) :** ` +
                                        `La potence approche ! Cacabot vous offre ` +
                                        `la lettre **« ${lettreOfferte} »** !`
                                    ).catch(console.error);
                                }
                            }
                        }
                    }
                }

                // Vérification de la victoire (mot complet révélé)
                const motEntierementTrouve = motComplet.split('').every(l => session.lettresTrouvees.includes(l));

                if (motEntierementTrouve) {
                    session.termine = true;

                    // Toutes les victoires utilisent désormais
                    // le même circuit de récompenses idempotent.
                    const vainqueurs = await attribuerRecompensesRevelationPendu(
                        session,
                        uid
                    );

                    const maxBonnes = Math.max(
                        0,
                        ...Object.values(
                            session.bonnesLettresParJoueur || {}
                        ).map(score => Number(score) || 0)
                    );

                    const tcgRewardPendu =
                        vainqueurs.tcgRewardPendu || [];

                    penduBridge.demanderSauvegarde();

                    // Bilan de victoire limité pour respecter la taille des embeds Discord.
                    // Les statistiques et les récompenses restent attribuées à tous les joueurs.
                    const participantsVictoire = Object.keys(
                        session.tentativesJoueurs || {}
                    );

                    const limiteParticipantsVictoire = 20;

                    // Afficher les vainqueurs en priorité.
                    const participantsTries = [
                        ...participantsVictoire.filter(pId => vainqueurs.includes(pId)),
                        ...participantsVictoire.filter(pId => !vainqueurs.includes(pId))
                    ];

                    const lignesVictoire = participantsTries
                        .slice(0, limiteParticipantsVictoire)
                        .map(pId => {
                            const bonnes = Number(
                                session.bonnesLettresParJoueur?.[pId]
                            ) || 0;

                            const essais = Number(
                                session.tentativesJoueurs[pId]
                            ) || 0;

                            const couronne = vainqueurs.includes(pId)
                                ? ' 👑'
                                : '';

                            return `• <@${pId}>${couronne} : **${bonnes}** bonne(s) lettre(s) ` +
                                `(${essais}/3 essai${essais > 1 ? 's' : ''})`;
                        });

                    const participantsSupplementaires = Math.max(
                        participantsTries.length - limiteParticipantsVictoire,
                        0
                    );

                    if (participantsSupplementaires > 0) {
                        lignesVictoire.push(
                            `*… et ${participantsSupplementaires} autre(s) participant(s).*`
                        );
                    }

                    const lignesParticipants = lignesVictoire.join('\n');

                    let texteAnnonceVictoire = vainqueurs.length > 1
                        ? `🤝 **ÉGALITÉ AU SOMMET !** Victoire partagée entre ${vainqueurs.map(id => `<@${id}>`).join(' et ')} (avec **${maxBonnes}** bonne(s) lettre(s) chacun·e) !\n⭐ **Récompense :** +3 points au classement hebdo pour chacun·e !`
                        : `🏆 **Vainqueur de la manche :** <@${vainqueurs[0]}> (avec **${maxBonnes}** bonne(s) lettre(s)) !\n⭐ **Récompense :** +3 points au classement hebdomadaire !`;

                    if (tcgRewardPendu.length > 0) {
                        texteAnnonceVictoire += `\n\n🃏 **Bonus RegaDex :** **+10 points RegaDex et 3 gemmes** par gagnant.e !`;

                        for (const uid of tcgRewardPendu) {
                            const soldePendu = tcgRewardPendu.balances?.[uid];

                            texteAnnonceVictoire += Number.isFinite(soldePendu)
                                ? `\n• <@${uid}> — 💰 **Nouveau solde : ${soldePendu} points RegaDex**`
                                : `\n• <@${uid}> — 🃏 **+10 points RegaDex et 3 gemmes attribués**`;
                        }
                    }

                    texteAnnonceVictoire += texteParticipationPendu(vainqueurs.participationPendu);
                    if (session.coupDePoker) {
                        texteAnnonceVictoire += `\n\n🎰 **PRIME COUP DE POKER :** <@${session.coupDePoker}> a osé tenter et trouver le mot entier alors qu'il restait au moins 3 lettres cachées ! **(+2 points bonus au classement hebdo)** 🔥`;
                    }

                    const faussesLettresFinal = (session.lettresFausses && session.lettresFausses.length > 0)
                        ? [...new Set(session.lettresFausses)].sort().join(' ') 
                        : 'Aucune';
                    const motsTentesFinal = (session.motsTentes && session.motsTentes.length > 0)
                        ? session.motsTentes.join(', ') 
                        : 'Aucun';

                    const embedVictoire = new EmbedBuilder()
                        .setColor(0x2ecc71)
                        .setTitle('🎉 LE MOT A ÉTÉ DÉCOUVERT ! 🎉')
                        .setDescription(
                            `🔤 **Le mot était bien :** \`${motComplet}\`\n\n` +
                            `${texteAnnonceVictoire}\n\n` +
                            `❌ **Lettres refusées :** \`${faussesLettresFinal}\`\n` +
                            `📝 **Mots tentés :** \`${motsTentesFinal}\`\n\n` +
                            `👥 **__Bilan des participant(e)s :__**\n${lignesParticipants || '*Aucun participant*'}`
                        )
                        .setFooter({ text: (session.manche === 1 && session.totalManches === 2 ? 'La manche 2/2 démarre dans 15 secondes !' : 'Rendez-vous demain soir à 21h00 pour le prochain Pendu !')+' • !jeux pour les horaires, stats et notifications' });

                    const rowStats = new ActionRowBuilder().addComponents(
                        new ButtonBuilder()
                            .setCustomId('pendu_my_stats')
                            .setLabel('Mes stats')
                            .setEmoji('📊')
                            .setStyle(ButtonStyle.Primary),
                        new ButtonBuilder()
                            .setCustomId('pendu_view_guide')
                            .setLabel('Guide')
                            .setEmoji('📘')
                            .setStyle(ButtonStyle.Secondary),
                        new ButtonBuilder()
                            .setCustomId(`pendu_view_hebdo_${vainqueurs[0]}`)
                            .setLabel('Classement Hebdomadaire')
                            .setEmoji('🏆')
                            .setStyle(ButtonStyle.Success),
                        buildDailyGameNotificationButton()
                    );

                    // Mise à jour finale de l'embed principal
                    // Le bouton Pacte est supprimé dès la victoire.
                    if (session.messageId) {
                        const msgEmbed = await message.channel.messages
                            .fetch(session.messageId)
                            .catch(() => null);

                        if (msgEmbed) {
                            await refreshPendu315(message.guild.channels.cache.get(PENDU_CHANNEL_ID)||message.channel,message.guild,session);
                        }
                    }

                    if(!session.podiumMessageId315)await refreshPendu315(message.channel,message.guild,session);

                    return true;
                }

                // Vérification de la défaite collective (6 erreurs atteintes)
                if (session.erreursCollectives >= 6) {
                    session.termine = true;
                    penduBridge.demanderSauvegarde();

                                        const participantsDefaite = Object.keys(
                        session.tentativesJoueurs || {}
                    );

                    // Limiter le bilan affiché sans supprimer les statistiques.
                    const limiteParticipants = 20;

                    const lignesParticipants = participantsDefaite
                        .slice(0, limiteParticipants)
                        .map(pId => {
                            const bonnes = Number(
                                session.bonnesLettresParJoueur?.[pId]
                            ) || 0;

                            const essais = Number(
                                session.tentativesJoueurs[pId]
                            ) || 0;

                            return `• <@${pId}> : **${bonnes}** bonne(s) lettre(s) ` +
                                `(${essais}/3 essai${essais > 1 ? 's' : ''})`;
                        });

                    const participantsMasques = Math.max(
                        participantsDefaite.length - limiteParticipants,
                        0
                    );

                    if (participantsMasques > 0) {
                        lignesParticipants.push(
                            `*… et ${participantsMasques} autre(s) participant(s).*`
                        );
                    }

                    const lignesDefaite = lignesParticipants.join('\n');

                    const faussesLettresFinal = (session.lettresFausses && session.lettresFausses.length > 0)
                        ? [...new Set(session.lettresFausses)].sort().join(' ') 
                        : 'Aucune';
                    const motsTentesFinal = (session.motsTentes && session.motsTentes.length > 0)
                        ? session.motsTentes.join(', ') 
                        : 'Aucun';

                    const embedDefaite = new EmbedBuilder()
                        .setColor(0xe74c3c)
                        .setTitle('💀 LE PENDU EST MORT ! (Défaite collective)')
                        .setDescription(
                            `${PENDU_DESSINS[6]}\n` +
                            `Le nombre d'erreurs maximal (6/6) a été atteint !\n\n` +
                            `🔤 **Le mot mystère était :** \`${motComplet}\`\n\n` +
                            `❌ **Lettres refusées :** \`${faussesLettresFinal}\`\n` +
                            `📝 **Mots tentés :** \`${motsTentesFinal}\`\n\n` +
                            `👥 **__Bilan des participant(e)s :__**\n${lignesDefaite || '*Aucune*'}\n\n` +
                            (session.manche === 1 && session.totalManches === 2 ? `La manche 2/2 démarre dans 15 secondes : une nouvelle chance !` : `Rendez-vous demain soir à **21h00** pour prendre votre revanche !`)
                        )
                        .setFooter({text:'!jeux pour les horaires, stats et notifications'});

                    const participationDefaite = await attribuerParticipationPendu(session);
                    if (participationDefaite.length) embedDefaite.setDescription(embedDefaite.data.description + texteParticipationPendu(participationDefaite));
                    await refreshPendu315(message.channel,message.guild,session);
                    return true;
                }

                // Modification directe sur place de l'embed principal du salon
                penduBridge.demanderSauvegarde();
                void refreshPendu315(message.channel,message.guild,session);
                return true;
            }

            // Cas B : Message de plus d'un caractère (discussion, phrase, mot hors format)
            if (rawContent.length > 1) {
                session.compteurMessagesLongs = (session.compteurMessagesLongs || 0) + 1;

                // Après 15 messages de discussion, replacer l'embed en bas du salon.
                if (session.compteurMessagesLongs >= 15) {
                    const ancienMessageId = session.messageId;

                    // Envoyer d'abord le rappel pour préserver l'embed actif
                    // si Discord refuse l'envoi du nouveau message.
                    const embedRappel = await penduCanvasPayload315(message.guild,session);

                    const sentRappel = await message.channel.send({
                        content: '🔔 **Rappel du mot à deviner :**',
                        ...embedRappel,
                        components: buildPenduRow(session),
                        flags: [MessageFlags.SuppressNotifications]
                    });

                    // Le nouveau message devient la référence officielle.
                    session.messageId = sentRappel.id;
                    session.compteurMessagesLongs = 0;
                    penduBridge.demanderSauvegarde();

                    // Supprimer l'ancien uniquement après l'envoi réussi.
                    if (ancienMessageId && ancienMessageId !== sentRappel.id) {
                        const ancienMsg = await message.channel.messages
                            .fetch(ancienMessageId)
                            .catch(() => null);

                        if (ancienMsg) {
                            await ancienMsg.delete().catch(console.error);
                        }
                    }
                }
            }
        }
    }

    // Commande manuelle d'indice pour le Pendu (Epsys-only)
    if (command === '!pendu' && rawContent.split(/\s+/)[1]?.toLowerCase() === 'indice') {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }
        if (!session.mot || session.termine) {
            await message.reply("Aucune partie de Pendu n'est en cours.");
            return true;
        }

        if (
            !Number.isFinite(session.expireAt) ||
            Date.now() >= session.expireAt
        ) {
            await message.reply("⏰ Cette partie de Pendu a expiré.");
            return true;
        }

        const lettresRestantes = [
            ...new Set(
                session.mot.split('').filter(
                    lettre => !session.lettresTrouvees.includes(lettre)
                )
            )
        ];

        if (lettresRestantes.length === 0) {
            await message.reply("Toutes les lettres ont déjà été trouvées !");
            return true;
        }

        const lettreOfferte = lettresRestantes[
            Math.floor(Math.random() * lettresRestantes.length)
        ];

        session.lettresTrouvees.push(lettreOfferte);

        const motComplete = session.mot
            .split('')
            .every(lettre => session.lettresTrouvees.includes(lettre));

        if (motComplete) {
            await attribuerRecompensesRevelationPendu(session);
        }

        penduBridge.demanderSauvegarde();

        const salonOfficiel = message.guild?.channels.cache.get(PENDU_CHANNEL_ID);

        if (session.messageId && salonOfficiel) {
            const msgEmbed = await salonOfficiel.messages
                .fetch(session.messageId)
                .catch(() => null);

            if (msgEmbed) {
                await refreshPendu315(message.guild.channels.cache.get(PENDU_CHANNEL_ID)||message.channel,message.guild,session);
            }
        }

        await message.channel.send(
            `💡 **Indice accordé par Epsys :** La lettre **« ${lettreOfferte} »** est présente dans le mot !` +
            (
                motComplete
                    ? `\n\n🎉 **Le mot est entièrement révélé : « ${session.mot} » !** La partie est terminée.`
                    : ''
            )
        );

        return true;
    }

    // Commande de redémarrage d'urgence / forçage Pendu (Epsys-only) : !penduforce ou !pendu restart
    if (command === '!penduforce' || (command === '!pendu' && (rawContent.split(/\s+/)[1]?.toLowerCase() === 'restart' || rawContent.split(/\s+/)[1]?.toLowerCase() === 'relancer'))) {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        if (!message.guild) {
            await message.reply(
                "❌ Impossible de relancer le Pendu en dehors du serveur."
            );
            return true;
        }

        // Le lancement forcé crée et enregistre la nouvelle session.
        // Ne pas fermer l'ancienne avant d'avoir confirmé sa réussite.
        const ancienneSession = session;
        const ancienMessageId = ancienneSession.messageId;

        const lancementReussi = await lancerPenduQuotidien(
            message.guild,
            true
        );

        if (!lancementReussi) {
            await message.reply(
                "❌ Le nouveau Pendu n'a pas pu être lancé. " +
                "L'ancienne session est conservée."
            );
            return true;
        }

        // Le nouveau Pendu existe : retirer le bouton de l'ancien message.
        if (ancienMessageId) {
            const salonOfficiel = message.guild.channels.cache.get(
                PENDU_CHANNEL_ID
            );

            const ancienMessage = await salonOfficiel?.messages
                .fetch(ancienMessageId)
                .catch(() => null);

            if (ancienMessage) {
                await ancienMessage.edit({
                    components: [buildDailyGameNotificationRow()]
                }).catch(console.error);
            }
        }

        await message.reply(
            "♻️ **Ancienne session remplacée !** " +
            "Un nouveau Pendu officiel de 7 lettres vient d'être lancé."
        );

        return true;
    }

    // 2. Commande principale !pendu
    if (command === '!pendu') {
        const enCours = session.mot && !session.termine && session.expireAt && now < session.expireAt;

        if (enCours) {
            // Si la commande est tapée dans le salon officiel du Pendu
            if (message.channel.id === PENDU_CHANNEL_ID) {
                const ancienMessageId = session.messageId;

                const embed = await penduCanvasPayload315(message.guild,session);

                // Envoyer d'abord le nouveau message pour ne jamais perdre
                // l'embed actif si Discord refuse l'envoi.
                const sent = await message.channel.send({
                    content: '🪢 **Partie de Pendu en cours (remise en bas du salon) :**',
                    ...embed,
                    components: buildPenduRow(session)
                });

                session.messageId = sent.id;
                penduBridge.demanderSauvegarde();

                // L'ancien message n'est supprimé qu'après la réussite
                // de l'envoi et l'enregistrement du nouveau.
                if (ancienMessageId && ancienMessageId !== sent.id) {
                    const ancienMsg = await message.channel.messages
                        .fetch(ancienMessageId)
                        .catch(() => null);

                    if (ancienMsg) {
                        await ancienMsg.delete().catch(console.error);
                    }
                }

                await message.delete().catch(() => {});

                return true;
            }

            // Si tapée dans un autre salon : simple affichage informatif sans toucher à l'embed officiel
            const embed = await penduCanvasPayload315(message.guild,session);
            const rowInfo = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('pendu_my_stats').setLabel('Mes stats').setEmoji('📊').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('pendu_view_guide').setLabel('Guide').setEmoji('📘').setStyle(ButtonStyle.Secondary)
            );
            rowInfo.addComponents(qolCloseButton('pendu_close_'+message.author.id));
            await sendPersonalMenu(message,'pendu',{ content: `🪢 **Une partie de Pendu est actuellement EN COURS dans <#${PENDU_CHANNEL_ID}> !**`, ...embed, components: [rowInfo] });
            return true;
        }

        const { jourStr, heures, minutes, timestamp } = tempsAvantProchainPendu();
        const embedAttente = new EmbedBuilder()
            .setColor(0x9b59b6)
            .setTitle('🪢 Pendu Quotidien de Regaïa (21h00)')
            .setDescription(
                `Le prochain Pendu aura lieu **${jourStr} à 21h00** (dans **${heures}h ${minutes}min**, <t:${timestamp}:R>) !\n\n` +
                `• **Longueur :** Strictement 7 lettres\n` +
                `• **Essais :** 3 essais personnels par membre\n` +
                `• **Durée :** 2 manches, 1 heure maximum chacune\n` +
                `• **Salon :** <#${PENDU_CHANNEL_ID}>`
            )
            .setFooter({ text: 'Rendez-vous tous les soirs à 21h00 • Tape !pendutop pour le classement' });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('pendu_my_stats').setLabel('Mes stats').setEmoji('📊').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('pendu_view_guide').setLabel('Guide').setEmoji('📘').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId(`pendu_view_hebdo_${message.author.id}`)
                .setLabel('Classement Hebdomadaire')
                .setEmoji('🏆')
                .setStyle(ButtonStyle.Success)
        );

        row.addComponents(qolCloseButton('pendu_close_'+message.author.id));
        await sendPersonalMenu(message,'pendu',{ embeds: [embedAttente], components: [row] });
        return true;
    }

    // 3. Commande !pendustats
    if (command === '!pendustats' || command === '!pendustat') {
        const query = message.content.trim().split(/\s+/).slice(1).join(" ");

        let cible = message.mentions.members.first() || null;

        if (!cible && query && helpers?.findMemberByName) {
            const resultat = await helpers.findMemberByName(message.guild, query);
            cible = resultat?.found || null;
        }

        // Une recherche explicite ne doit jamais afficher les
        // statistiques de l'auteur si aucun membre n'a été trouvé.
        if (query && !cible) {
            await message.reply(
                "❌ **Membre introuvable !** Vérifie le pseudo ou mentionne directement le membre.\n" +
                "💡 Utilise `!pendustats` sans argument pour consulter tes propres statistiques."
            );
            return true;
        }

        if (!cible) {
            cible = message.member;
        }

        if (!cible) {
            await message.reply(
                "❌ Impossible de récupérer les informations de ce membre."
            );
            return true;
        }

        const embed = buildPenduStatsEmbed(cible);
        await sendPersonalMenu(message,'pendustats',{ embeds: [embed], components:[qolCloseRow('pendu_close_'+message.author.id)] });

        return true;
    }

    // 4. Commande !pendutop / !classement
    if (command === '!pendutop' || command === '!minijeux' || command === '!jeutop') {
        const { embed, row } = buildClassementHebdomadaireEmbed(message.guild, message.author.id);
        await message.reply({ embeds: [embed], components: [row] });
        return true;
    }

    return false;
}

// ==========================================
//  GESTION DES COMMANDES SLASH (/)
// ==========================================

async function handlePenduSlash(interaction) {
    const cmd = interaction.commandName;
    const session = penduBridge.getPenduData();
    const now = Date.now();

    if (cmd === 'pendu') {
        const enCours = session.mot && !session.termine && session.expireAt && now < session.expireAt;

        if (enCours) {
            const embed = await penduCanvasPayload315(interaction.guild,session);
            const rowInfo = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId('pendu_my_stats').setLabel('Mes stats').setEmoji('📊').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId('pendu_view_guide').setLabel('Guide').setEmoji('📘').setStyle(ButtonStyle.Secondary)
            );
            rowInfo.addComponents(qolCloseButton('pendu_close_'+interaction.user.id));
            return interaction.reply({ content: '🪢 **Une partie de Pendu est actuellement EN COURS !**', ...embed, components: [rowInfo] });
        }

        const { jourStr, heures, minutes, timestamp } = tempsAvantProchainPendu();
        const embedAttente = new EmbedBuilder()
            .setColor(0x9b59b6)
            .setTitle('🪢 Pendu Quotidien de Regaïa (21h00)')
            .setDescription(
                `Le prochain Pendu aura lieu **${jourStr} à 21h00** (dans **${heures}h ${minutes}min**, <t:${timestamp}:R>) !\n\n` +
                `• **Longueur :** Strictement 7 lettres\n` +
                `• **Essais :** 3 essais individuels par joueur\n` +
                `• **Durée :** 2 manches, 1 heure maximum chacune\n` +
                `• **Salon :** <#${PENDU_CHANNEL_ID}>`
            )
            .setFooter({ text: 'Rendez-vous tous les soirs à 21h00' });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('pendu_my_stats').setLabel('Mes stats').setEmoji('📊').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId('pendu_view_guide').setLabel('Guide').setEmoji('📘').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId(`pendu_view_hebdo_${interaction.user.id}`)
                .setLabel('Classement Hebdomadaire')
                .setEmoji('🏆')
                .setStyle(ButtonStyle.Success)
        );

        row.addComponents(qolCloseButton('pendu_close_'+interaction.user.id));
        return interaction.reply({ embeds: [embedAttente], components: [row] });
    }

    if (cmd === 'pendustats') {
        const cibleUser = interaction.options.getUser('membre') ?? interaction.user;

        const member = interaction.guild?.members.cache.get(cibleUser.id)
            ?? await interaction.guild?.members.fetch(cibleUser.id).catch(() => null)
            ?? {
                id: cibleUser.id,
                displayName: cibleUser.globalName || cibleUser.username
            };

        return interaction.reply({
            embeds: [buildPenduStatsEmbed(member)],components:[qolCloseRow('pendu_close_'+interaction.user.id)]
        });
    }

    if (cmd === 'pendutop') {
        const { embed, row } = buildClassementHebdomadaireEmbed(interaction.guild, interaction.user.id);
        return interaction.reply({ embeds: [embed], components: [row] });
    }

    return false;
}

// ==========================================
//  GESTION DES BOUTONS D'INTERACTION
// ==========================================

// Finalisation commune : victoire classique, indice ou Pacte.
// Le classement et le Battle Pass sont enregistrés ensemble,
// puis les récompenses TCG peuvent être reprises après redémarrage.
function cleRecompensePendu(session) {
    return session.recompensesRewardKey || `pendu:${session.dateKey}:${session.sessionId || session.messageId || 'legacy'}`;
}
async function attribuerParticipationPendu(session, gagnants = []) {
    const ids = Object.keys(session.tentativesJoueurs || {}).filter(id => Number(session.tentativesJoueurs[id]) > 0 && !gagnants.includes(id));
    const participation = await penduBridge.grantTcgPoints(ids, 3, cleRecompensePendu(session), 0);
    if (!Array.isArray(participation)) throw new Error('[PENDU] Participation RegaDex non confirmée');
    session.recompensesParticipationTraitees = true;
    session.participationCreditee315=[...new Set([...(session.participationCreditee315||[]),...participation])];
    session.gainsParticipation315=session.participationCreditee315.length*3;
    if(session.manche===1&&session.totalManches===2)session.nextRoundAt ||= Date.now()+15000;
    await penduBridge.saveAll();
    return participation;
}
function texteParticipationPendu(ids) {
    return ids?.length ? '\n\n🎮 **Participation RegaDex : +3 points chacun.e** — ' + ids.map(id=>'<@'+id+'>').join(', ') : '';
}
async function attribuerRecompensesRevelationPendu(
    session,
    fallbackWinnerId = null
) {
    const scores = session.bonnesLettresParJoueur || {};
    const maxBonnes = Math.max(
        0,
        ...Object.values(scores).map(valeur => {
            const nombre = Number(valeur);
            return Number.isFinite(nombre) && nombre >= 0 ? nombre : 0;
        })
    );

    const vainqueurs = maxBonnes > 0
        ? Object.keys(scores).filter(
            id => Number(scores[id]) === maxBonnes
        )
        : fallbackWinnerId
            ? [fallbackWinnerId]
            : [];

    // Conserver les gagnants déterminés lors de la première attribution.
    const gagnants = Array.isArray(session.recompensesVainqueurs)
        ? session.recompensesVainqueurs
        : vainqueurs;

    const resultat = [...gagnants];
    resultat.tcgRewardPendu = [];
    resultat.participationPendu = [];

    if (session.recompensesRevelationTraitees) {
        return resultat;
    }

    // Identifiant stable de la partie, y compris après redémarrage.
    const rewardKey = session.recompensesRewardKey ||
        `pendu:${session.dateKey}:${session.sessionId || session.messageId || 'legacy'}`;

    if (!session.recompensesClassementTraitees) {
        const stats = penduBridge.getPenduStats();

        // Utiliser la semaine de lancement de la partie,
        // jamais celle du redémarrage ou de la reprise.
        const weekKey = session.recompensesWeekKey ||
            getPenduWeekKey(session.dateKey);

        const preparerStats = id => {
            if (!stats[id]) {
                stats[id] = {
                    victoires: 0,
                    parties: 0,
                    points: 0,
                    hebdo: {}
                };
            }

            const joueur = stats[id];

            for (const champ of ['victoires', 'parties', 'points']) {
                const valeur = Number(joueur[champ]);
                joueur[champ] =
                    Number.isFinite(valeur) && valeur >= 0
                        ? valeur
                        : 0;
            }

            if (
                !joueur.hebdo ||
                typeof joueur.hebdo !== 'object' ||
                Array.isArray(joueur.hebdo)
            ) {
                joueur.hebdo = {};
            }

            return joueur;
        };

        session.recompensesVainqueurs = [...gagnants];
        session.recompensesWeekKey = weekKey;
        session.recompensesRewardKey = rewardKey;
        session.termine = true;
        session.vainqueurId = gagnants[0] || null;

        for (const id of gagnants) {
            const joueur = preparerStats(id);

            joueur.victoires++;
            joueur.points += 3;
            joueur.hebdo[weekKey] =
                (Number(joueur.hebdo[weekKey]) || 0) + 3;

            penduBridge.trackBattlePassProgress?.(
                id,
                'pendu_win',
                1,
                { eventKey: rewardKey }
            );

            penduBridge.trackBattlePassProgress?.(
                id,
                'minijeu_win',
                1,
                { eventKey: rewardKey }
            );
        }

        if (session.coupDePoker) {
            const joueur = preparerStats(session.coupDePoker);

            joueur.points += 2;
            joueur.hebdo[weekKey] =
                (Number(joueur.hebdo[weekKey]) || 0) + 2;
        }

        for (const id of Object.keys(session.tentativesJoueurs || {})) {
            penduBridge.trackBattlePassProgress?.(
                id,
                'pendu_victoire_collective',
                1,
                { eventKey: rewardKey }
            );
        }

        // Aucune attente asynchrone avant ce marqueur.
        // Les statistiques, le Battle Pass et ce marqueur
        // seront sauvegardés dans le même fichier JSON.
        session.recompensesClassementTraitees = true;
        penduBridge.demanderSauvegarde();
    }

    // Ne jamais attribuer les points TCG avant que le classement
    // et le Battle Pass soient sauvegardés avec leur marqueur.
    await penduBridge.saveAll();

    const gagnantsPersistes = session.recompensesVainqueurs || gagnants;
    const clePersistante = session.recompensesRewardKey || rewardKey;

    if (gagnantsPersistes.length > 0) {
        // Une erreur Discord ou une sauvegarde RegaDex échouée
        // doit interrompre la finalisation, sans marquer
        // l'attribution comme terminée.
        const attribution = await penduBridge.grantTcgPoints(
            gagnantsPersistes,
            10,
            clePersistante,
            3
        );

        if (!Array.isArray(attribution)) {
            throw new Error(
                '[PENDU] Réponse RegaDex invalide : attribution non confirmée.'
            );
        }

        // [] est valide si aucun gagnant ne possède le rôle requis.
        // Les indisponibilités techniques sont désormais signalées
        // par des exceptions dans tcg.js.
        resultat.tcgRewardPendu = attribution;
        session.recompensesCredites315=[...new Set([...(session.recompensesCredites315||[]),...attribution])];
        session.gainsVictoire315={points:session.recompensesCredites315.length*10,gems:session.recompensesCredites315.length*3};
    }

    // Confirmer la finalisation uniquement après le traitement
    // RegaDex. Les registres persistants protègent les crédits
    // déjà effectués si cette étape doit être rejouée.
    resultat.participationPendu = await attribuerParticipationPendu(session, gagnantsPersistes);
    session.recompensesRevelationTraitees = true;

    try {
        await penduBridge.saveAll();
    } catch (error) {
        // La confirmation n'est pas fiable : autoriser une reprise.
        // Les points de classement ne seront pas réattribués,
        // car recompensesClassementTraitees reste à true.
        session.recompensesRevelationTraitees = false;
        penduBridge.demanderSauvegarde();

        console.error(
            '[PENDU] Confirmation finale non sauvegardée ; ' +
            'récompenses laissées en attente de reprise :',
            error
        );

        throw error;
    }

    return resultat;
}

async function handlePenduButton(interaction) {
    if (!interaction.isButton()) return false;
    const customId = interaction.customId;
    if(customId.startsWith('pendu_close_')){
        if(customId.slice('pendu_close_'.length)!==interaction.user.id)return interaction.reply({content:'Ce menu ne t’appartient pas.',flags:64});
        return closePersonalMenu(interaction);
    }

    // Gestion du Pacte du Pendu (Vote démocratique : 3 votes = 1 vie sacrifiée contre 1 lettre)
    if (customId === 'pendu_pacte_indice') {
        const session = penduBridge.getPenduData();
        if (
            !session ||
            !session.mot ||
            session.termine ||
            !Number.isFinite(session.expireAt) ||
            session.expireAt <= Date.now()
        ) {
            await interaction.followUp({
                content: "Aucune partie de Pendu n'est actuellement en cours !",
                flags: 64
            });
            return true;
        }

        if (session.messageId !== interaction.message?.id) {
            await interaction.followUp({
                content: "⚠️ Ce bouton appartient à un ancien message du Pendu. Utilise celui de la partie actuelle !",
                flags: 64
            });
            return true;
        }

        if (session.erreursCollectives >= 5) {
            await interaction.followUp({
                content: "⚠️ Trop dangereux ! Il ne reste qu'une seule erreur avant le pendu (5/6), vous ne pouvez plus sacrifier de vie !",
                flags: 64
            });
            return true;
        }

        if (!session.votesPacte) session.votesPacte = [];

        const uid = interaction.user.id;

        if (session.votesPacte.includes(uid)) {
            await interaction.followUp({
                content: "Tu as déjà voté pour ce pacte ! Attends que d'autres joueurs votent.",
                flags: 64
            });
            return true;
        }

        session.votesPacte.push(uid);

        if (session.votesPacte.length < 3) {
            penduBridge.demanderSauvegarde();

            if (interaction.message?.editable) {
                await interaction.editReply({
                    components: buildPenduRow(session)
                }).catch(error => {
                    console.error(
                        '[PENDU] Impossible d’actualiser les votes du Pacte :',
                        error
                    );
                });
            }

            await interaction.followUp({
                content:
                    `🕯️ <@${uid}> a voté pour le **Pacte du Pendu** ` +
                    `(${session.votesPacte.length}/3 votes requis pour ` +
                    `sacrifier 1 vie contre 1 indice) !`,
                flags: 0
            });

            return true;
        }

        // 3 votes atteints : Pacte scellé !
        session.votesPacte = [];
        session.erreursCollectives++;

        const motComplet = session.mot;

        // Chaque lettre distincte possède la même probabilité d'être offerte.
        const lettresRestantes = [
            ...new Set(
                motComplet.split('').filter(
                    lettre => !session.lettresTrouvees.includes(lettre)
                )
            )
        ];

        let lettreOfferte = null;

        if (lettresRestantes.length > 0) {
            lettreOfferte = lettresRestantes[
                Math.floor(Math.random() * lettresRestantes.length)
            ];

            session.lettresTrouvees.push(lettreOfferte);
        }

        // Vérifier immédiatement si le Pacte complète le mot.
        const motComplete = motComplet
            .split('')
            .every(lettre => session.lettresTrouvees.includes(lettre));

        let vainqueursPacte = [];

        // Verrouiller immédiatement la fin de partie.
        // Les récompenses seront traitées après l'accusé de réception Discord.
        if (motComplete) {
            session.termine = true;
        }

        session.dernierCoup = {
            userId: uid,
            proposition: 'PACTE',
            statut: lettreOfferte
                ? `🕯️ **Pacte scellé !** (+1 erreur) ➔ Lettre **« ${lettreOfferte} »** offerte !`
                : `🕯️ **Pacte scellé !** (+1 erreur)`
        };

        penduBridge.demanderSauvegarde();

        // Le clic a déjà été reconnu avant son entrée dans la file.
        // Actualiser le message sans répondre une deuxième fois.
        if (interaction.message?.editable) {
            await refreshPendu315(interaction.channel,interaction.guild,session);
        }

        // Les récompenses peuvent être traitées après l'accusé
        // de réception, sans expiration de l'interaction.
        if (motComplete) {
            vainqueursPacte = await attribuerRecompensesRevelationPendu(session);
        }

        await interaction.channel.send({
            content:
                `🕯️ **LE PACTE DU PENDU A ÉTÉ SCELLÉ !**\n` +
                `3 membres ont voté : **1 erreur collective a été sacrifiée** ` +
                `(potence à **${session.erreursCollectives}/6**), ` +
                (
                    lettreOfferte
                        ? `mais Cacabot vous offre la lettre **« ${lettreOfferte} »** ! 🪢`
                        : `mais aucune lettre ne restait à révéler. 🪢`
                )
        });

        // Si la lettre révélée par le Pacte complète le mot.
        if (motComplete) {
            if (session.messageId) {
                const msgEmbed = await interaction.channel.messages
                    .fetch(session.messageId)
                    .catch(() => null);

                if (msgEmbed) {
                    await refreshPendu315(interaction.channel,interaction.guild,session);
                }
            }

            const annonceVainqueurs = vainqueursPacte.length > 0
                ? `\n🏆 **Vainqueur(s) :** ${vainqueursPacte.map(id => `<@${id}>`).join(', ')} ` +
                  `— **+3 points** au classement et récompense RegaDex selon éligibilité.`
                : `\n🏆 Aucun vainqueur individuel : aucune bonne lettre n'avait été trouvée par un joueur.`;

            if(!session.podiumMessageId315)await refreshPendu315(interaction.channel,interaction.guild,session);
        }

        return true;
    }

    if (customId.startsWith('stop_test_pendu_')) {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({
                content: "Seule Epsys peut arrêter ce test.",
                flags: 64
            });
            return true;
        }

        const chId = customId.replace('stop_test_pendu_', '');
        const session = penduTestSessions.get(chId);

        if (!session || session.messageId !== interaction.message?.id) {
            await interaction.reply({
                content: "⚠️ Ce bouton appartient à un ancien test du Pendu.",
                flags: 64
            });
            return true;
        }

        const motSecret = session.mot;
        penduTestSessions.delete(chId);

        await interaction.update({ components: [] });

        await interaction.channel.send(
            `🛑 **Test Pendu arrêté !** Le mot était : **${motSecret}**.`
        );

        return true;
    }

    if (customId === 'pendu_my_stats' || customId.startsWith('pendu_view_stats_')) {
        const utilisateur = interaction.user;

        // Récupérer un véritable GuildMember lorsque c'est possible.
        // Sinon, conserver l'identifiant fiable du compte Discord.
        const membre = interaction.guild?.members.cache.get(utilisateur.id)
            ?? await interaction.guild?.members.fetch(utilisateur.id).catch(() => null)
            ?? {
                id: utilisateur.id,
                displayName: utilisateur.globalName || utilisateur.username
            };

        return interaction.reply({
            embeds: [buildPenduStatsEmbed(membre).addFields({name:'🎯 Tes essais restants',value:(()=>{const s=penduBridge.getPenduData();return s?.mot&&!s.termine&&s.expireAt>Date.now()?String(Math.max(0,3-(s.tentativesJoueurs?.[interaction.user.id]||0)))+'/3':'Aucune manche active';})()})],
            components:[qolCloseRow('pendu_close_'+interaction.user.id)],flags: 64
        });
    }

    if (customId === 'pendu_view_guide') {
        return interaction.reply({ embeds: [buildPenduGuideEmbed()], components:[qolCloseRow('pendu_close_'+interaction.user.id)],flags: 64 });
    }

    if (customId.startsWith('pendu_view_hebdo_') || customId.startsWith('pendu_hebdo_')) {
        const prefix = customId.startsWith('pendu_view_hebdo_')
            ? 'pendu_view_hebdo_'
            : 'pendu_hebdo_';

        const authorId=interaction.user.id;
        const {embed,row}=buildClassementHebdomadaireEmbed(interaction.guild,authorId);
        if(customId.startsWith('pendu_hebdo_')&&interaction.message?.flags?.has(MessageFlags.Ephemeral)&&customId.slice(prefix.length)===authorId)
            return interaction.update({embeds:[embed],components:[row]});
        return interaction.reply({embeds:[embed],components:[row],flags:64});
    }

    if (customId.startsWith('pendu_top10_')) {
        const authorId = customId.slice('pendu_top10_'.length)
            || interaction.user.id;

        const { embed, row } = buildTop10GlobalEmbed(
            interaction.guild,
            authorId
        );

        if(authorId!==interaction.user.id)return interaction.reply({content:'Ce menu ne t’appartient pas.',flags:64});
        const payload={embeds:[embed],components:[row]};
        return interaction.message?.flags?.has(MessageFlags.Ephemeral)?interaction.update(payload):interaction.reply({...payload,flags:64});
    }

    return false;
}

// Réconcilier une publication dont l'intention a été sauvegardée
// avant channel.send(), mais dont la confirmation est incertaine.
async function reconcilierPublicationPendu(client) {
    const pending = penduBridge.getPenduPublicationPending();

    if (!pending) return false;

    if (
        typeof pending.token !== 'string' ||
        !pending.token ||
        !pending.session ||
        typeof pending.session !== 'object'
    ) {
        console.error(
            '[PENDU] Journal de publication invalide. ' +
            'Lancement bloqué pour éviter un doublon.'
        );

        return false;
    }

    const channel = await client.channels.fetch(PENDU_CHANNEL_ID);

    if (!channel?.messages?.fetch) {
        throw new Error(
            '[PENDU] Salon indisponible pour la réconciliation.'
        );
    }

    let before = null;
    let trouve = null;

    // Rechercher au maximum les 1000 derniers messages.
    // Si le message n'est pas trouvé, ne PAS en republier un :
    // l'absence dans cette fenêtre n'est pas une preuve d'échec.
    for (let page = 0; page < 10 && !trouve; page++) {
        const messages = await channel.messages.fetch({
            limit: 100,
            ...(before ? { before } : {})
        });

        if (!messages.size) break;

        const lot = [...messages.values()];

        trouve = lot.find(message =>
            message.author?.id === client.user?.id &&
            typeof message.content === 'string' &&
            message.content.includes(
                `Référence Pendu : ${pending.token}`
            )
        );

        before = lot[lot.length - 1].id;

        if (messages.size < 100) break;
    }

    if (!trouve) {
        console.error(
            '[PENDU] Publication introuvable ou non confirmée. ' +
            'Aucun nouveau message ne sera envoyé automatiquement.',
            pending.token
        );

        return false;
    }

    const sessionActuelle = penduBridge.getPenduData();

    const messageActuel = sessionActuelle?.messageId || null;
    const messagePrecedent = pending.previousMessageId || null;

    // Un rappel peut remplacer messageId après la publication initiale.
    // L'identifiant de session, lui, ne change jamais.
    const memePublication = messageActuel === trouve.id || (
        typeof pending.session.sessionId === 'string' &&
        pending.session.sessionId.length > 0 &&
        sessionActuelle?.sessionId === pending.session.sessionId
    );

    const ancienneSessionAttendue =
        messageActuel === messagePrecedent &&
        sessionActuelle?.dateKey !== undefined;

    // Une session portant déjà l'identifiant du nouveau
    // message doit conserver intégralement sa progression.
    //
    // Sinon, seule la session explicitement enregistrée
    // comme précédente peut être remplacée.
    if (!memePublication && !ancienneSessionAttendue) {
        console.error(
            '[PENDU] Réconciliation refusée : incohérence ' +
            'entre la session sauvegardée et le journal.',
            {
                messageActuel,
                messagePrecedent,
                messagePublication: trouve.id,
                token: pending.token
            }
        );

        return false;
    }

    // Ne jamais restaurer la copie initiale sur une partie
    // déjà reconnue : cela effacerait les essais et les lettres.
    const session = memePublication
        ? sessionActuelle
        : {
            ...pending.session,
            messageId: trouve.id
        };

    // Si le message est déjà celui de la session active,
    // conserver intégralement son état actuel.
    penduBridge.setPenduData(session);

    try {
        // Première sauvegarde : session restaurée + journal.
        await penduBridge.saveAll();
    } catch (error) {
        // Conserver le journal : aucun nouveau lancement
        // ne doit être autorisé dans cet état.
        penduBridge.demanderSauvegarde();
        throw error;
    }

    // La session restaurée est maintenant confirmée.
    penduBridge.setPenduPublicationPending(null);

    try {
        // Deuxième sauvegarde : clôture du journal.
        await penduBridge.saveAll();
    } catch (error) {
        // La clôture n'est pas confirmée.
        // Réactiver le blocage jusqu'à une prochaine tentative.
        penduBridge.setPenduPublicationPending(pending);
        penduBridge.demanderSauvegarde();

        throw error;
    }

    console.log(
        '[PENDU] Publication récupérée et journal clôturé :',
        trouve.id
    );

    return true;
}

// Reprendre une attribution interrompue après un redémarrage.
// Ne concerne que les sessions utilisant le nouveau marqueur.
async function reprendreRecompensesPendu() {
    const session = penduBridge.getPenduData();

    if (
        !session ||
        !session.termine ||
        session.recompensesRevelationTraitees === true
    ) {
        return false;
    }

    // Ne reprendre que les attributions dont le classement
    // possède déjà un marqueur explicite.
    //
    // Les sessions historiques peuvent avoir été récompensées
    // avant l'introduction de ces marqueurs.
    if (session.recompensesClassementTraitees !== true) {
        return false;
    }

    if (
        !Array.isArray(session.recompensesVainqueurs) ||
        typeof session.recompensesRewardKey !== 'string' ||
        !session.recompensesRewardKey
    ) {
        console.error(
            '[PENDU] Reprise refusée : attribution marquée ' +
            'mais données de récompense incomplètes.',
            session.messageId
        );

        return false;
    }

    console.log(
        '[PENDU] Reprise des récompenses interrompues :',
        session.recompensesRewardKey
    );

    await attribuerRecompensesRevelationPendu(
        session,
        session.vainqueurId || null
    );

    return true;
}

// Le contrôle périodique reprend aussi la transition après un redémarrage.
async function verifierManchesPendu(guild) {
    if (!guild) return false;
    const session = penduBridge.getPenduData();
    if (!session?.mot || session.dateKey !== getPenduDateKey()) return false;
    const channel = guild.channels.cache.get(PENDU_CHANNEL_ID);
    if (!channel) return false;
    if (!session.termine && session.expireAt && Date.now() >= session.expireAt) {
        session.termine = true;
        await penduBridge.saveAll();
        if (session.messageId) {
            const msg = await channel.messages.fetch(session.messageId).catch(() => null);
            if (msg) await refreshPendu315(channel,guild,session);
        }
        await attribuerParticipationPendu(session);
        await refreshPendu315(channel,guild,session);
    }
    if (session.termine && session.totalManches === 2) {
        const revele = session.mot.split('').every(l => (session.lettresTrouvees || []).includes(l));
        if (revele && !session.recompensesRevelationTraitees) await attribuerRecompensesRevelationPendu(session, session.vainqueurId || null);
        if (!session.recompensesParticipationTraitees) await attribuerParticipationPendu(session, revele ? (session.recompensesVainqueurs || []) : []);
        if(session.podiumSeparate315&&!session.podiumMessageId315){await refreshPendu315(channel,guild,session);if(!session.podiumMessageId315)return false;}
        session.bilanManches||=[];
        if(!session.bilanManches.some(x=>x.manche===session.manche)){
            session.bilanManches.push({manche:session.manche,mot:session.mot,winners:revele?(session.recompensesVainqueurs||[]):[],points:(session.gainsVictoire315?.points||0)+(session.gainsParticipation315||0),gems:session.gainsVictoire315?.gems||0});
            await penduBridge.saveAll();
        }
        if(session.manche===1){
            if(!session.nextRoundAt){session.nextRoundAt=Date.now()+15000;await penduBridge.saveAll();}
            if(Date.now()>=session.nextRoundAt)return lancerPenduQuotidien(guild,false,true);
        }else if(!session.bilanAnnonce315){
            await channel.send({embeds:[new EmbedBuilder().setColor(0xf1c40f).setTitle('🏁 Bilan du Pendu quotidien').setDescription(session.bilanManches.map(x=>'**Manche '+x.manche+'** — '+x.mot+' • '+(x.winners.length?x.winners.map(id=>'<@'+id+'>').join(', '):'aucun.e gagnant.e')+'\n'+x.points+' pts / '+x.gems+' 💎 distribués').join('\n\n')).setFooter({text:'!jeux pour les horaires, stats et notifications'})],components:[buildDailyGameNotificationRow()]});
            session.bilanAnnonce315=true;await penduBridge.saveAll();
        }
    }
    return false;
}

// Sérialiser les opérations qui peuvent modifier une session Pendu.
// Une erreur ne doit jamais bloquer les traitements suivants.
let fileOperationsPendu = Promise.resolve();

function executerOperationPendu(operation) {
    const execution = fileOperationsPendu.then(operation);

    fileOperationsPendu = execution.catch(error => {
        console.error('[PENDU] Erreur dans une opération :', error);
    });

    return execution;
}

module.exports = {
    PENDU_CHANNEL_ID,
    initPenduState, penduCanvasPayload315, penduLaunchContent315, buildPenduRow,

    reconcilierPublicationPendu: client =>
        executerOperationPendu(
            () => reconcilierPublicationPendu(client)
        ),

    reprendreRecompensesPendu: () =>
        executerOperationPendu(
            () => reprendreRecompensesPendu()
        ),

    lancerPenduQuotidien: (guild, force = false) =>
        executerOperationPendu(
            () => lancerPenduQuotidien(guild, force)
        ),

    handlePenduMessage: (message, response, client, helpers) =>
        executerOperationPendu(
            () => handlePenduMessage(message, response, client, helpers)
        ),

    verifierManchesPendu: guild => executerOperationPendu(() => verifierManchesPendu(guild)),
    handlePenduSlash,

    handlePenduButton: async interaction => {
        if (
            !interaction.isButton() ||
            interaction.customId !== 'pendu_pacte_indice'
        ) {
            return handlePenduButton(interaction);
        }

        await interaction.deferUpdate();

        return executerOperationPendu(
            () => handlePenduButton(interaction)
        );
    }
};