const {serverAvatarURL,fetchServerAvatarURL,canvasDisplayName}=require('./avatars.js');
const {closeButton: qolCloseButton,closeRow: qolCloseRow,closePersonalMenu,sendPersonalMenu}=require('./qol.js');
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomInt,createHash } = require('node:crypto');
const { gzipSync,gunzipSync }=require('node:zlib');
const {writeDurableSync}=require('./durable-json.js');
const {
    ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder,
    MessageFlags, ModalBuilder, StringSelectMenuBuilder, TextInputBuilder,
    TextInputStyle, UserSelectMenuBuilder
} = require('discord.js');
const { createCanvas, loadImage } = require('canvas');
const LaunchQol = require('./launch-qol.js');
const ArcadeAdmin315=require('./arcade-admin.js');
const BmcGrammar = require('./bmc-grammar.js');
const DevineBots = require('./devine-bots.js');
const UndercoverBots = require('./undercover-bots.js');
const ArcadeQol=require('./arcade-qol.js');
const { getPlayCards, getPlayCatalog, renderPlayBinder, grantMinigameTcgPoints, ensureArcadeProxies, loadArcadeCardProxy, loadArcadeAssetProxy, readArcadeCardBuffer } = require('./tcg.js');

const REGAIA_GUILD_ID = '720057528351850547';
const PLAY_CHANNEL_ID = '1575601558458994758';
const PLAY_TEST_CHANNEL_ID = '1480756332373213275';
const PLAY_TEST_OWNER_ID = '436218312574107658';
const TEST_NAMES = ['Moka', 'Pixel', 'Biscotte', 'Cookie', 'Nugget'];
const STATE_PATH = process.env.REGADEX_PLAY_STATE_PATH || path.join(__dirname, '.play-schedule.json');
const PLAY_ROLE_CHANNEL_ID = '1559082682313474059';
const PARIS_TZ = 'Europe/Paris';
const TCG_BG_PATH = path.resolve(process.cwd(), 'TCG', 'Assets', 'Background RegaDex B.jpg');
const IDLE_MS = 15 * 60_000;
const JOIN_MS = 10 * 60_000;
const LOBBY_MAX_MS = 20 * 60_000;
const LOBBY_START_COUNTDOWN_MS = 5 * 60_000;
const DEVINE_VOLUNTEER_MS = 30_000;
const PICK_MS = 90_000;
const RATE_MS = 15_000;
const RANKING_PRESENT_MS = 15_000;
const CAVALE_CARD_COUNT = 8;
const gameRoundCount = game => game === 'cavale' ? CAVALE_CARD_COUNT : ROUND_COUNT;
const CAVALE_REVEAL_GAP_MS = 10_000;
const CAVALE_ZOOM_MS = 30_000;
const CAVALE_ZOOM_LEVELS = 5;
const BMC_DECK_SIZE = 8;
const UNDERCOVER_WORD_MS = 120_000;
const UNDERCOVER_EXTENSION_MS = 30_000;
const UNDERCOVER_VOTE_MS = 180_000;
const UNDERCOVER_FINAL_VOTE_MS = 60_000;
const FMK_PRESENT_MS = 5 * 60_000;
const FMK_ROUNDS = 3;
const FMK_SCORE_PAGE_SIZE = 7;
const CONTINUE_MS = 60_000;
const DEVINE_TURN_MS = 90_000;
const WRITE_MS = 75_000;
const STOP_VOTE_MS = 120_000;
const ROUND_COUNT = 5;
const COLOR = 0xf1c40f;
const SEP = '────────────────────────────────────────';
const IGNORABLE_DISCORD_CODES = new Set([10003, 10008, 10062, 40060, 50001, 50013, 50083]);
const GAME_COLORS = {
    vitrine: 0x9b59b6,
    cavale: 0xe67e22,
    undercover: 0x6f42c1,
    devine: 0x3498db,
    classement: 0x1abc9c,
    fmk: 0xe91e63
};
const GAME_META = {
    vitrine: '5 manches • ~8 min',
    cavale: '8 cartes • ~3-22 min',
    undercover: 'Enquête secrète • 3 joueur.euses+',
    devine: 'Déduction • 2 joueur.euses+',
    classement: 'Top 4 • 2 joueur.euses+',
    fmk: '3 manches • Affinités et bonus • 2 joueur.euses+'
};
const RARITY_STYLE = {
    Commune: { emoji: '⚪', hex: '#E6D5B8', glow: 'rgba(230, 213, 184, 0.50)' },
    Rare: { emoji: '🔵', hex: '#009DFF', glow: 'rgba(0, 157, 255, 0.55)' },
    'Épique': { emoji: '🟣', hex: '#A855F7', glow: 'rgba(168, 85, 247, 0.60)' },
    'Légendaire': { emoji: '🟡', hex: '#F1C40F', glow: 'rgba(241, 196, 15, 0.65)' },
    Personnalisée: { emoji: '🌟', hex: '#FF6B9D', glow: 'rgba(255, 107, 157, 0.60)' },
    'Full Art': { emoji: '🌈', hex: '#FFFFFF', glow: 'rgba(255, 255, 255, 0.55)' },
    'Négative': { emoji: '🕳️', hex: '#2ECC71', glow: 'rgba(46, 204, 113, 0.55)' },
    'Secrète': { emoji: '🔮', hex: '#B000FF', glow: 'rgba(176, 0, 255, 0.70)' }
};
const RATINGS = [
    ['like', 'J’aime', 50, ButtonStyle.Success, '👍'],
    ['meh', 'Meh', 0, ButtonStyle.Secondary, '😐'],
    ['no', 'Pas drôle', -50, ButtonStyle.Danger, '👎'],
    ['love', 'J’adore !', 100, ButtonStyle.Primary, '❤️']
];
const GUIDES = {
    vitrine: ['Blanc Manger Caca', 'Complète la phrase avec 1 ou 2 cartes du TCG.', '🎭',
        'Cinq manches. Chaque personne reçoit un deck privé de 8 Personnages et 8 Items, sans Holo ni Full Art. Les cartes jouées sont remplacées entre les manches; une même personne ne reçoit jamais deux fois la même carte pendant la session. Chaque manche autorise une seule catégorie : Personnages ou Items. Pour les phrases compatibles avec les deux, la catégorie est tirée au sort à 50/50 et reste identique pour tout le monde, même avec deux cartes à placer. Les réponses anonymes défilent 15 secondes chacune.'],
    cavale: ['Cartes zoom', 'Reconnais les illustrations à partir de détails zoomés.', '🔍',
        'Écris le nom dans le salon. Les petites fautes sont acceptées si le nom reste reconnaissable. L’image dézoome toutes les 30 secondes (5 indices). Première bonne réponse gagnante, révélation après 2 min 30 maximum. Huit cartes par partie, dont les Full Art.'],
    undercover: ['Undercover', 'Donnez un mot par personne sur votre carte et repérez les personnes qui n’ont pas la même.', '🕵️',
        'À partir de 3 joueur.euses : 1 Undercover pour 3 à 5 joueur.euses, puis 1 de plus par tranche de 5. Les civil.e.s partagent une carte et les Undercover une autre carte liée. Personne ne connaît son rôle. Chaque personne a 2 minutes pour donner un indice inédit lié à sa carte (puis 30 secondes après un rappel). Le nom de la carte est interdit. Après chaque tour, vote privé de 3 minutes pour continuer ou éliminer une personne suspectée; si au moins la moitié des joueur.euses choisit de continuer, aucune élimination n’a lieu. Un seul vote par manche : une personne est éliminée si elle obtient le plus de voix sans égalité et au moins la moitié des votes possibles. En cas d’égalité ou de majorité insuffisante, nouvelle manche sans élimination. À deux survivant.e.s, les personnes éliminées départagent les finalistes en 1 minute; une égalité relance le dernier mot et le vote. Le rôle et la carte sont révélés à l’élimination. La carte privée est accessible via Voir ma carte, sans MP.'],
    devine: ['Devine-carte', 'Devine une carte à tour de rôle avec les réponses Oui/Non du MJ.', '🎯',
        'Le rôle de MJ est attribué au hasard parmi les volontaires. Tu peux poser une question, proposer une carte en privé ou passer sans dépenser ton quota. Après deux tours expirés, tu peux revenir avec Reprendre ma place. Une dernière minute s’ouvre quand les questions sont épuisées.'],
    classement: ['Le Classement impossible', 'Classe quatre cartes selon un sujet donné et défends ton choix devant le peuple.', '📋',
        'Tout le monde reçoit les mêmes quatre cartes (Personnages ou Items) et une consigne préparée. Classe-les en privé, puis chaque classement défile 15 secondes avec des votes D’accord (+50) et Pas d’accord (-50).'],
    fmk: ['Fuck, Marry, Kill', 'Le jeu à la con parfait pour les cartes du TCG.', '💌',
        'Trois manches avec trois nouvelles cartes communes. Place les cartes et justifie tes choix en 4 min 30. Les affinités et les bonus rapportent jusqu’à 450 points par manche, auxquels s’ajoutent les votes d’accord (+50) et de désaccord (−50). Chaque présentation ouvre une discussion de 5 minutes maximum ; une majorité stricte peut passer à la suivante. Le score cumulé détermine le podium.']
};
const MIN_PLAYERS = { vitrine: 2, cavale: 2, undercover: 3, devine: 2, classement: 2, fmk: 2 };
const PROMPT_BLANK = '〔…〕';
const BMC_PROMPT_DEFS = [
    { text: 'Jordan Bardella a été remplacé par 〔…〕 pendant son congé maladie, et c’est un excellent choix.', deck: 'Personnages', slots: ["ind"] },
    { text: 'Le serveur allait bien, jusqu’au jour où 〔…〕 est devenu modo.', deck: 'Personnages', slots: ["ind"], agreement: 'modo' },
    { text: 'La seule bonne raison de voter RN, ce serait 〔…〕.', deck: 'Personnages', slots: ["ind"] },
    { text: 'La pire chose qu’on a retrouvée dans les archives du serveur : 〔…〕.', deck: 'Items', slots: ["ind"] },
    { text: 'La commu attendait la nouvelle vidéo d’Epsys. À la place, elle a sorti 〔…〕.', deck: 'Items', slots: ["ind"] },
    { text: 'La raison officielle du retard de la prochaine vidéo d’Epsys : 〔…〕.', deck: 'both', slots: ["ind"] },
    { text: '〔…〕 et 〔…〕 ont décidé de refaire tout le serveur à 4 h du matin.', deck: 'Personnages', slots: ["ind","ind"] },
    { text: 'Le duo le moins crédible pour sauver le pays : 〔…〕 et 〔…〕.', deck: 'Personnages', slots: ["ind","ind"] },
    { text: 'Pour demander conseil sur mes hémorroïdes, j’ai demandé de l’aide à 〔…〕.', deck: 'Personnages', slots: ["a"] },
    { text: 'J’ai croisé 〔…〕 à KFC. Je savais pas si je devais m’enfuir ou rester sur place.', deck: 'Personnages', slots: ["ind"] },
    { text: 'Le premier débat de la soirée oppose 〔…〕 à 〔…〕.', deck: 'Personnages', slots: ["ind","a"] },
    { text: 'Maman, pourquoi t’as mis 〔…〕 dans mon sandwich ?', deck: 'Items', slots: ["ind"] },
    { text: 'Rien n’a jamais autant sali mon esprit que 〔…〕', deck: 'Personnages', slots: ["ind"] },
    { text: 'Ce qui a définitivement foutu en l’air mes examens, c’est 〔…〕', deck: 'both', slots: ["ind"] },
    { text: 'À l’enterrement de mamie, on a tous trouvé 〔…〕 dans son cercueil.', deck: 'both', slots: ["ind"] },
    { text: 'Le truc le plus dégueulasse que j’ai jamais goûté, c’est 〔…〕', deck: 'Items', slots: ["ind"] },
    { text: 'Quand je me sens vraiment pas bien, je me console en pensant à 〔…〕.', deck: 'both', slots: ["a"] },
    { text: 'Le jour où j’ai découvert que papa collectionnait des photos de 〔…〕, mon innocence a été foutue en l’air.', deck: 'Personnages', slots: ["de"] },
    { text: '〔…〕 = le problème. 〔…〕 = la solution.', deck: 'both', slots: ["ind","ind"] },
    { text: 'Je pense que 〔…〕 ferait un.e excellent.e président.e', deck: 'Personnages', slots: ["ind"], agreement: 'president' },
    { text: 'Marre des wokistes ! Je voterai pour 〔…〕 aux prochaines présidentielles.', deck: 'Personnages', slots: ["ind"] },
    { text: 'Quand quelqu’un m’énerve, j’ai envie de lui mettre 〔…〕 dans la gueule.', deck: 'Items', slots: ["ind"] },
    { text: 'Si le monde pensait un peu plus à 〔…〕, les choses seraient sans doute meilleures...', deck: 'both', slots: ["a"] },
    { text: 'Je pensais avoir contracté un cancer, mais finalement, on m’a annoncé que j’avais 〔…〕...', deck: 'Items', slots: ["ind"] },
    { text: 'Maman m’a annoncé un secret... Elle trompe mon père avec 〔…〕.', deck: 'Personnages', slots: ["ind"] },
    { text: 'La seule chose que j’ai ramenée de la crémation de papa, c’est 〔…〕.', deck: 'Items', slots: ["ind"] },
    { text: 'J’ai ouvert l’urne de mamie pour voir. Franchement, je m’attendais à autre chose que 〔…〕.', deck: 'Items', slots: ["ind"] },
    { text: 'Le médecin m’a dit qu’il me restait six mois. J’ai demandé si je pouvais les passer avec 〔…〕.', deck: 'Personnages', slots: ["ind"] },
    { text: 'Sur sa carte de donneur d’organes, papa avait écrit à la main « je garde 〔…〕 ».', deck: 'Items', slots: ["def"] },
    { text: 'Le psy m’a proposé de donner un nom à mon traumatisme. J’ai choisi 〔…〕.', deck: 'both', slots: ["ind"] },
    { text: 'Le premier mot de mon enfant, c’était « 〔…〕 ». Depuis, on pense à le faire adopter.', deck: 'both', slots: ["raw"] },
    { text: 'Le pire, dans le divorce, c’est que le juge m’a laissé la garde de 〔…〕.', deck: 'Personnages', slots: ["de"] },
    { text: 'Dans son exposé sur le petit Grégory, mon fils avait mis 〔…〕 dans son PowerPoint, tout le monde était choqué.', deck: 'both', slots: ["ind"] },
    { text: 'Papi refuse de parler de l’Occupation allemande depuis qu’on a retrouvé une photo de lui avec 〔…〕.', deck: 'Personnages', slots: ["ind"] },
    { text: 'Le Débarquement aurait duré vingt minutes si les Alliés avaient pensé à emmener 〔…〕 avec eux.', deck: 'both', slots: ["ind"] },
    { text: 'C’était un buffet à volonté, et pourtant, je n’ai pas arrêté de prendre du 〔…〕.', deck: 'Items', slots: ["part"] },
    { text: 'Le Premier ministre a promis de réduire la dette en vendant 〔…〕 sur Leboncoin.', deck: 'Items', slots: ["ind"] },
    { text: 'On m’a dit « votez bien », alors j’ai voté 〔…〕.', deck: 'Personnages', slots: ["ind"], vote: true },
    { text: 'Mon secret pour garder jeunesse éternelle ? C’est 〔…〕.', deck: 'both', slots: ["ind"] },
    { text: 'J’ai acheté 〔…〕 dans votre magasin. J’aimerais me faire rembourser immédiatement s’il vous plaît.', deck: 'Items', slots: ["ind"] },
    { text: 'Si j’ai un enfant un jour, j’aimerais l’appeler 〔…〕. C’est le nom de sa grand-mère.', deck: 'Personnages', slots: ["raw"] },
    { text: 'Ok, j’avoue tout, j’avais un crush sur 〔…〕 y a quelques années.', deck: 'Personnages', slots: ["ind"] },
    { text: 'Qui c’est qui me fournit ma coke ? 〔…〕.', deck: 'Personnages', slots: ["ind"] },
    { text: '〔…〕, la meilleure solution contre les mycoses de pied ! Seulement 29,99€ dans votre pharmacie préférée !', deck: 'Items', slots: ["ind"] },
    { text: 'Si je devais remplacer mes deux parents, je prendrais 〔…〕 et 〔…〕.', deck: 'Personnages', slots: ["ind","ind"] },
    { text: 'Quand j’ai appris le décès de 〔…〕, j’ai énormément pleuré...', deck: 'Personnages', slots: ["de"] },
    { text: 'On oublie GTA VI, ce soir c’est 〔…〕 Simulator.', deck: 'both', slots: ["raw"] },
    { text: '« Vous voulez une inhumation ou une crémation ? » Maman a répondu « 〔…〕 ».', deck: 'both', slots: ["raw"] },
    { text: 'Le sujet du bac, c’était « Expliquez les causes de la Seconde Guerre mondiale ». J’ai écrit « 〔…〕 ».', deck: 'both', slots: ["raw"] },
    { text: 'Mon programme pour 2027 tient en deux mesures. Rendre 〔…〕 obligatoire et rembourser 〔…〕 à 100 %.', deck: 'Items', slots: ["def","def"], agreement: 'programme' },
    { text: 'Je suis en train de mater une série en ce moment, c’est « La Légende de 〔…〕 », c’est pas mal !', deck: 'Personnages', slots: ["de"] }
];
const PROMPTS = BMC_PROMPT_DEFS.map(def => def.text);
const BMC_PROMPT_DECKS = new Map(BMC_PROMPT_DEFS.map(def => [def.text, def]));
const STEP_TIPS = {
    volunteer: 'Être volontaire t’ajoute au tirage au sort du rôle de maître.sse du jeu.',
    mjReady: 'Ouvrir la carte secrète est réservé au MJ. La carte reste cachée aux autres joueur.euses.',
    turn: 'Poser une question ouvre un formulaire • Proposer une carte envoie une tentative privée • Passer conserve ton quota.',
    waitingMJ: 'Ouvrir le pupitre MJ montre la question en privé pour répondre Oui, Non ou À reformuler.',
    stopVote: 'Arrêter ajoute ta voix (moitié des joueur.euses hors MJ requise).',
    dormant: 'Reprendre la partie relance le tour • Reprendre ma place te réinscrit dans la rotation.',
    finalGuess: 'Proposer ma dernière carte envoie une tentative privée unique.',
    undercoverWords: 'À ton tour, donne un mot en 2 minutes avec le bouton (puis 30 secondes après rappel). Le mot est public; ta carte reste privée et aucun rôle n’est révélé.',
    undercoverVote: 'Vote privé pendant 3 minutes : continuer ou désigner une personne. Les choix restent anonymes.',
    undercoverFinal: 'Les personnes éliminées départagent les deux dernières en 1 minute. En cas d’égalité, les deux donnent un dernier mot puis le vote recommence.',
    socialChoices: 'Ouvre ton panneau privé, place tes cartes puis valide.',
    presenting: 'FMK : discute des choix pendant 5 minutes maximum ou vote pour continuer. Classement : note les choix présentés.'
};

const menus = new Map();
const sessions = new Map();
let playReady = false;
let arcadeShuttingDown315=false;
const arcadeInFlight315=new Set();
// L'admission des actions humaines est distincte des transitions/minuteurs.
// Une session saturée ne doit jamais pouvoir bloquer sa propre récupération.
const arcadePlayerWork315=new WeakMap();
const MAX_ARCADE_PLAYER_WORK315=128;
function reserveArcadePlayer315(session){
    const count=arcadePlayerWork315.get(session)||0;
    if(count>=MAX_ARCADE_PLAYER_WORK315)return null;
    arcadePlayerWork315.set(session,count+1);
    let done=false;
    return ()=>{if(done)return;done=true;const left=(arcadePlayerWork315.get(session)||1)-1;if(left)arcadePlayerWork315.set(session,left);else arcadePlayerWork315.delete(session);};
}
async function runArcadePlayer315(session,work,onBusy=()=>true){
    const release=reserveArcadePlayer315(session);
    if(!release)return onBusy();
    try{return await work();}finally{release();}
}
// Les commandes texte ne passent pas par le garde global des interactions.
const arcadeBusyReplies315=new WeakMap();
async function arcadeBusyReply315(session,message){
    const at=Date.now(),previous=arcadeBusyReplies315.get(session);
    if(previous&&(previous.running||at<previous.nextAt))return true;
    const record={running:true,nextAt:at+3000};arcadeBusyReplies315.set(session,record);
    try{await message.reply(silent({content:'L’Arcade traite déjà beaucoup d’actions. Réessaie dans quelques secondes.'})).catch(()=>{});}
    finally{record.running=false;}
    return true;
}
let scheduleState = { weekKey: '', order: [], started: {}, daily: {}, notificationPrefs: {} };
let scheduleDataBridge = null;
let schedulerTimer = null;
let schedulerBusy315=false;
const launchingChannels315=new Set();
let playBgCache = null;
const ACTIVE_PLAY_PATH315=STATE_PATH+'.active.json';
const restoredVisualEmbeds315=new WeakMap();
const restoredSocialChoiceSessions315=new WeakSet();
const runtimeKeys315=new Set(['channel','queue','timer','botTimer','curfewTimer','lobbyReminderTimer','qolReminder315','advancePhase','choose','canFinishEarly','rewardJobs315','bmcInteractions','bmcDraftDeckImages','privateCanvases','secretCanvasPromise','fmkPresentationCache','privatePanels315','lobbyRosterCache315']);
function encodeArcade315(value,key='',ancestors=new Set()){
    if(runtimeKeys315.has(key)||value===undefined||typeof value==='function'||(key==='image'&&value&&typeof value==='object'&&!value.url&&!value.proxy_url&&!value.proxyURL))return undefined;
    if(value===null||typeof value!=='object')return value;
    if(Buffer.isBuffer(value))return {__arcade315:'buffer',data:value.toString('base64')};
    if(value instanceof EmbedBuilder)return {__arcade315:'embed',data:value.toJSON()};
    if(value instanceof AttachmentBuilder)return {__arcade315:'attachment',data:encodeArcade315(value.attachment),name:value.name};
    if(value.id&&(value.missing315||(value.channelId&&value.author&&typeof value.edit==='function')))return {__arcade315:'message',id:value.id,content:value.content||'',embeds:ArcadeVisuals.messageEmbeds(value),components:(value.components||[]).map(c=>typeof c.toJSON==='function'?c.toJSON():c)};
    if(ancestors.has(value))throw Error('Cycle dans la sauvegarde Arcade : '+key);
    ancestors.add(value);let out;
    if(value instanceof Map)out={__arcade315:'map',data:[...value].map(([k,v])=>[k,encodeArcade315(v,'',ancestors)])};
    else if(value instanceof Set)out={__arcade315:'set',data:[...value].map(v=>encodeArcade315(v,'',ancestors))};
    else if(Array.isArray(value))out=value.map(v=>encodeArcade315(v,'',ancestors));
    else{out={};for(const k of Object.keys(value)){const v=encodeArcade315(value[k],k,ancestors);if(v!==undefined)out[k]=v;}}
    ancestors.delete(value);return out;
}
async function decodeArcade315(value,channel,messages){
    if(value===null||typeof value!=='object')return value;
    if(value.__arcade315==='buffer')return Buffer.from(value.data,'base64');
    if(value.__arcade315==='embed')return new EmbedBuilder(value.data);
    if(value.__arcade315==='attachment')return new AttachmentBuilder(await decodeArcade315(value.data,channel,messages),{name:value.name});
    if(value.__arcade315==='message'){
        if(!messages.has(value.id))messages.set(value.id,channel.messages.fetch({message:value.id,force:true}).catch(error=>{if(error?.code!==10008)throw error;return {id:value.id,missing315:true,content:value.content||'',embeds:value.embeds||[],components:value.components||[],delete:async()=>{}};}));
        const msg=await messages.get(value.id);restoredVisualEmbeds315.set(msg,ArcadeVisuals.canonicalEmbeds(value.embeds||[]));ArcadeVisuals.rememberEmbeds(msg,restoredVisualEmbeds315.get(msg));return msg;
    }
    if(value.__arcade315==='map')return new Map(await Promise.all(value.data.map(async([k,v])=>[k,await decodeArcade315(v,channel,messages)])));
    if(value.__arcade315==='set')return new Set(await Promise.all(value.data.map(v=>decodeArcade315(v,channel,messages))));
    if(Array.isArray(value))return Promise.all(value.map(v=>decodeArcade315(v,channel,messages)));
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async([k,v])=>[k,await decodeArcade315(v,channel,messages)])));
}
let activeSnapshots315={},snapshotStamp315=0,noticeCleanup315={},quarantinedSnapshots315={};
let restoreBusy315=false,restoreRetryAt315=0;
const retryRestoreChannels315=new Set();
function snapshotEnvelope315(){
    const body=JSON.stringify({records:activeSnapshots315,notices:noticeCleanup315,quarantine:quarantinedSnapshots315});
    return {version:2,stamp:snapshotStamp315,sha:createHash('sha256').update(body).digest('hex'),body};
}
function unpackSnapshots315(value){
    if(!value||typeof value!=='object')throw Error('Sauvegarde Arcade invalide');
    if(value.version!==2)return {stamp:0,records:value,notices:{}};
    if(createHash('sha256').update(value.body).digest('hex')!==value.sha)throw Error('Empreinte Arcade invalide');
    const data=JSON.parse(value.body);
    if(!data.records||typeof data.records!=='object'||!Number.isSafeInteger(value.stamp))throw Error('Structure Arcade invalide');
    return {...data,stamp:value.stamp};
}
function loadSnapshots315(){
    const candidates=[];
    for(const file of [ACTIVE_PLAY_PATH315,ACTIVE_PLAY_PATH315+'.bak']){
        try{if(fs.existsSync(file))candidates.push(unpackSnapshots315(JSON.parse(fs.readFileSync(file,'utf8'))));}catch(error){console.warn('[PLAY] Copie locale illisible :',error.message);}
    }
    try{const packed=scheduleDataBridge?.getData?.()?.playActiveBackup315;if(packed)candidates.push(unpackSnapshots315(JSON.parse(gunzipSync(Buffer.from(packed,'base64'),{maxOutputLength:64*1024*1024}).toString('utf8'))));}catch(error){console.warn('[PLAY] Copie distante illisible :',error.message);}
    const best=candidates.sort((a,b)=>b.stamp-a.stamp)[0];
    if(best){activeSnapshots315=best.records;noticeCleanup315=best.notices||{};quarantinedSnapshots315=best.quarantine||{};snapshotStamp315=best.stamp;}
}
function writeArcadeSnapshots315(){
    snapshotStamp315=Math.max(Date.now(),snapshotStamp315+1);
    // Les snapshots sont atomiques et indépendants de la disponibilité de Discord.
    fs.mkdirSync(path.dirname(ACTIVE_PLAY_PATH315),{recursive:true});
    const envelope=snapshotEnvelope315(),raw=JSON.stringify(envelope);
    if(fs.existsSync(ACTIVE_PLAY_PATH315)){try{const old=fs.readFileSync(ACTIVE_PLAY_PATH315,'utf8');unpackSnapshots315(JSON.parse(old));writeDurableSync(ACTIVE_PLAY_PATH315+'.bak',old);}catch(error){console.warn('[PLAY] Ancienne copie non répliquée :',error.message);}}
    writeDurableSync(ACTIVE_PLAY_PATH315,raw);
    const data=scheduleDataBridge?.getData?.();
    if(data){data.playActiveBackup315=gzipSync(raw).toString('base64');scheduleDataBridge.save?.();}
}
function quarantineArcadeSnapshot315(id,record,reason){
    const key=id+':'+createHash('sha256').update(JSON.stringify(record)).digest('hex');
    const previous=quarantinedSnapshots315[key];
    quarantinedSnapshots315[key]={channelId:id,record,reason,at:Date.now()};
    delete activeSnapshots315[id];
    try{writeArcadeSnapshots315();}
    catch(error){
        activeSnapshots315[id]=record;
        if(previous)quarantinedSnapshots315[key]=previous;else delete quarantinedSnapshots315[key];
        throw error;
    }
    retryRestoreChannels315.delete(id);
    console.warn('[PLAY] Sauvegarde Arcade isolée sans suppression :',id,reason);
}
function arcadeSnapshotInvalid315(record,id){
    if(!record||record.version!==1||!record.data||typeof record.data!=='object')return 'Format de sauvegarde inconnu';
    const d=record.data;
    if(!Object.hasOwn(GUIDES,d.game)||!d.runId||!['players','people','pending'].every(k=>d[k]?.__arcade315==='map'&&Array.isArray(d[k].data)))return 'Structure de partie invalide';
    const privateRoom=id!==PLAY_CHANNEL_ID;
    if(d.test ? (!privateRoom||d.host!==PLAY_TEST_OWNER_ID||d.forced||d.scheduled)
        : (privateRoom && (d.forced!==true||d.privateForceOwner315!==PLAY_TEST_OWNER_ID)) || (d.forced&&d.scheduled))return 'Contexte de partie invalide';
    if(!d.test && (d.bots?.data?.length || ['players','people','pending'].some(k=>d[k].data.some(([key,value])=>String(key).startsWith('bot-')||String(value?.id).startsWith('bot-')))))return 'Bots hors mode test';
    return null;
}
function checkpointArcade315(session,strict=false){
    if(!session||session.canvasPreview||sessions.get(session.channel.id)!==session||session.restoring315)return;
    try{
        if(session.phase==='closed'){delete activeSnapshots315[session.channel.id];writeArcadeSnapshots315();return;}
        if(!session.resumeTimer315&&!['stopVote'].includes(session.state?.step)){if(strict)throw Error('Transition Arcade non stabilisée');return;}
        if(!['lobby','pick','rating','intermission','continue','ballot','game','idle'].includes(session.phase)){if(strict)throw Error('Phase Arcade non sauvegardable');return;}
        if(session.phase==='game'&&!session.resumeTimer315&&session.state?.step!=='stopVote'){if(strict)throw Error('Minuteur Arcade manquant');return;}
        if(session.phase==='continue'&&(!session.continuing||!session.leaving)){if(strict)throw Error('Vote de continuation incomplet');return;}
        if(session.phase==='ballot'&&!session.ballot?.resumeKind315){if(strict)throw Error('Scrutin Arcade incomplet');return;}
        activeSnapshots315[session.channel.id]={version:1,savedAt:Date.now(),data:encodeArcade315(session),visuals:ArcadeVisuals.snapshotFiles(session,restartRefs315(session).map(([obj,key])=>obj[key].id))};
        writeArcadeSnapshots315();
    }catch(error){console.error('[PLAY] Sauvegarde de la partie :',error);if(strict)throw error;}
}
function restoredTimer315(session,key){
    const st=session.state;
    const actions={
        startSelected:()=>startSelectedGame(session),lobbyDeadline:()=>checkLobbyDeadline(session),lobbyStart:()=>prepareGameStart(session),
        bmcRatings:()=>startRatings(session),bmcRating:()=>finishBmcRating(session,session.entries[session.voteIndex]),bmcNext:()=>session.round>=ROUND_COUNT?showPodium(session):startRound(session),
        continue:()=>finishContinue(session),ballot:()=>finishBallot(session,session.ballot),idleClose:()=>closeSession(session,publicClosedReason315(session)),
        zoom:()=>advanceCavaleZoom(session),cavaleNext:()=>cavaleRound(session),
        devineSetup:()=>setupDevine(session),devineStop:()=>openDevineStop(session),devinePass:()=>devinePass(session,true),devineDormant:()=>finishDevine(session,'Personne n’a repris la partie.'),devineLast:()=>finishDevine(session,'Personne n’a trouvé pendant la dernière chance.'),
        underExtension:()=>undercoverWordExtension(session),underEliminate:async()=>{const current=st.order[st.wordIndex];await eliminateUndercover(session,current,'délai dépassé',true);st.wordIndex++;return undercoverNextWord(session);},
        underVote:()=>finishUndercoverVote(session),underRound:()=>startUndercoverRound(session),underFinalVote:()=>finishUndercoverFinalVote(session),
        underFinalExtension:()=>undercoverFinalExtension315(session),underFinalEliminate:()=>undercoverFinalEliminate315(session),
        socialChoices:()=>finishSocialChoices(session),fmkNext:()=>startSocialChoices(session,'fmk'),fmkPresent:()=>presentNext(session),rankingPresent:()=>presentRankingNext(session)
    };
    return actions[key]||null;
}
function restoreBallot315(session,ballot){
    if(!ballot)return;
    ballot.canFinishEarly=()=>true;
    if(ballot.resumeKind315==='stop'){
        ballot.choose=async(_leaders,votes)=>{const stop=[...votes.values()].filter(v=>v==='stop').length,resume=[...votes.values()].filter(v=>v==='resume').length;session.stopVoteActive=false;if(stop>resume){session.pausedState=null;return closeSession(session,'🛑 La partie a été arrêtée par vote.');}return resumeFromStopVote(session);};
    }else if(['public','next','testSunday'].includes(ballot.resumeKind315)){
        ballot.choose=async(leaders,votes)=>{if(!leaders.length||!publicWindowOpen(session))return closeSession(session,'Aucun nouveau jeu sélectionné.');session.game=leaders[randomInt(leaders.length)];if(ballot.resumeKind315==='public'&&!ballot.first315)for(const id of session.players.keys())if(!votes.has(id))session.players.delete(id);await sendArcadeVisual(session,silent({embeds:[embed('📊 Résultat du vote',gameColor(session.game)).setDescription('Le prochain jeu est **'+GUIDES[session.game][0]+'**.')]}));return openLobby(session);};
    }else if(ballot.resumeKind315==='ranking'){
        ballot.choose=async(leaders,votes)=>{const counts=new Map();for(const id of votes.values())counts.set(id,(counts.get(id)||0)+1);await rewardMinigameWinners(session,leaders,ranked([...counts].map(([user,score])=>({user,score}))));return finishGame(session,leaders.length?'🏆 '+leaders.map(id=>playerRef(session,id)).join(', '):'Aucun vote enregistré.');};
    }else throw Error('Type de scrutin Arcade inconnu.');
}
// Seuls les panneaux actifs sont retirés : les résultats historiques restent visibles.
function restartRefs315(session){
    const refs=arcadeBumpRefs315(session);
    if(['game','pick','rating'].includes(session.phase)&&session.state?.step!=='finished'){
        if(session.state?.fmkPresentationView)refs.push([session.state.fmkPresentationView,'message']);
    }
    return refs.filter(([obj,key])=>obj?.[key]?.id);
}
function replaceRestartRef315(session,id,msg){
    const refs=[[session,'board'],[session,'lobby'],[session,'continueMessage'],[session,'idleMessage315'],[session.ballot,'message'],[session.pausedState?.ballot,'message'],[session.state,'turnPromptMsg'],[session.state,'statusMessage'],[session.state?.fmkPresentationView,'message'],...(session.state?.presentationMsgs||[]).map(x=>[x,'message'])];
    for(const [obj,key] of refs)if(obj?.[key]?.id===id)obj[key]=msg;
}
async function captureRestartPanel315(msg,session,original=msg){
    const cached=ArcadeVisuals.cachedFiles(session,msg.id);
    const embeds=ArcadeVisuals.cachedEmbeds(session,original);
    const downloaded=await ArcadeVisuals.downloadFiles(msg,cached,embeds);
    const files=[...new Map([...cached,...downloaded].map(f=>[f.name,f])).values()];
    ArcadeVisuals.assertComplete({embeds,files});
    return {id:msg.id,content:msg.content||'',embeds,components:msg.components.map(c=>c.toJSON()),files:files.map(f=>({name:f.name,description:f.description,data:f.attachment}))};
}

const {PAUSE:RESTART_PAUSE315,RESUMED:RESTART_RESUMED315,shouldAnnounceRestart, isRestartNotice,cleanRestartNotices}=require('./arcade-restart-notices.js');
async function prepareArcadeShutdown315(){
    arcadeShuttingDown315=true;playReady=false;clearInterval(schedulerTimer);
    const active=[...sessions.values()].filter(s=>s.phase!=='closed'&&!s.canvasPreview);
    for(const session of active){session.restarting315=true;clearTimeout(session.timer);clearTimeout(session.botTimer);clearTimeout(session.lobbyReminderTimer);clearTimeout(session.qolReminder315);}
    // Attendre les actions déjà acceptées, sans laisser de nouveaux tours entrer.
    await Promise.allSettled([...arcadeInFlight315,...active.map(s=>s.queue)]);
    for(const session of active){
        if(session.phase==='closed'||session.restoring315)continue;
        clearTimeout(session.timer);clearTimeout(session.botTimer);clearTimeout(session.lobbyReminderTimer);clearTimeout(session.qolReminder315);
        try{
            const remaining=session.deadline?Math.max(1000,session.deadline-Date.now()):0;
            session.restart315={remaining,pausedAt:Date.now(),panels:[]};
            checkpointArcade315(session,true);
            // Keep the lobby checkpoint but never announce a restart before a game starts.
            try{
                await cleanRestartNotices(session.channel,session.channel.client.user.id);
                if(shouldAnnounceRestart(session)){
                    const notice=await sendArcadeVisual(session,silent({content:RESTART_PAUSE315}));
                    session.restart315.noticeId=notice.id;checkpointArcade315(session,true);
                }
            }catch(error){console.warn('[PLAY] Annonce de redémarrage ignorée :',error?.message||error);}
            const unique=new Map(restartRefs315(session).map(([obj,key])=>[obj[key].id,obj[key]]));
            for(const msg of unique.values()){
                // The idle panel is a persistent entry point, not an active game panel.
                // Its message reference is already saved in the session checkpoint.
                if(session.phase==='idle'&&msg.id===session.idleMessage315?.id)continue;
                try{const fresh=await session.channel.messages.fetch({message:msg.id,force:true});const panel=await captureRestartPanel315(fresh,session,msg);session.restart315.panels.push(panel);}catch(error){console.warn('[PLAY] Panneau conservé pendant le redémarrage :',error?.message||error);}
            }
            // Ne supprimer aucun panneau tant que son contenu complet n'est pas durablement enregistré.
            checkpointArcade315(session,true);
            if(!scheduleDataBridge?.flush)continue;
            await scheduleDataBridge.flush();
            for(const panel of session.restart315.panels){
                try{await session.channel.messages.delete(panel.id);}catch(error){if(error?.code!==10008)console.warn('[PLAY] Retrait du panneau :',error?.message||error);}
            }
        }catch(error){console.error('[PLAY] Préparation du redémarrage :',error);try{checkpointArcade315(session);}catch{}}
    }
}
async function restoreRestartPanels315(session,oldDeadline){
    const restart=session.restart315;
    if(!restart)return;
    const channel=session.channel;
    for(const panel of restart.panels||[]){
        // Après un second arrêt pendant la restauration, réutiliser le panneau déjà recréé.
        let msg=await fetchRestartMessage315(channel,panel.restoredId||panel.id);
        if(!msg&&panel.restoredId&&panel.restoredId!==panel.id)msg=await fetchRestartMessage315(channel,panel.id);
        const adjust=v=>typeof v==='string'&&oldDeadline&&session.deadline?v.replaceAll('<t:'+Math.ceil(oldDeadline/1000)+':R>','<t:'+Math.ceil(session.deadline/1000)+':R>'):v;
        if(session.phase==='lobby'&&[panel.id,panel.restoredId].includes(session.lobby?.id)){
            const previousId=panel.restoredId;
            msg=await publishLobby315(session,[],msg);
            replaceRestartRef315(session,panel.id,msg);if(previousId)replaceRestartRef315(session,previousId,msg);panel.restoredId=msg.id;
            activeSnapshots315[channel.id]={version:1,savedAt:restart.pausedAt,data:encodeArcade315(session),visuals:ArcadeVisuals.snapshotFiles(session,restartRefs315(session).map(([obj,key])=>obj[key].id))};writeArcadeSnapshots315();
            continue;
        }
        if(ArcadeRecovery.isCurrentSocialChoicePanel(session,panel)){
            const previousId=panel.restoredId;
            msg=await restoreSocialChoices315(session,msg||{id:previousId||panel.id,missing315:true},panel,createHash('sha256').update(session.runId+':'+restart.pausedAt+':'+panel.id).digest('hex').slice(0,24));
            replaceRestartRef315(session,panel.id,msg);if(previousId)replaceRestartRef315(session,previousId,msg);panel.restoredId=msg.id;
            activeSnapshots315[channel.id]={version:1,savedAt:restart.pausedAt,data:encodeArcade315(session),visuals:ArcadeVisuals.snapshotFiles(session,restartRefs315(session).map(([obj,key])=>obj[key].id))};writeArcadeSnapshots315();
            continue;
        }
        if(ArcadeRecovery.isCurrentFmkPanel(session,panel)){
            const previousId=panel.restoredId;
            const view=session.state.fmkPresentationView||={};
            if(msg)view.message=msg;
            else view.message={id:previousId||panel.id,missing315:true};
            await restoreFmkPresentation315(session,createHash('sha256').update(session.runId+':'+restart.pausedAt+':'+panel.id).digest('hex').slice(0,24));
            msg=session.state.fmkPresentationView.message;replaceRestartRef315(session,panel.id,msg);if(previousId)replaceRestartRef315(session,previousId,msg);panel.restoredId=msg.id;
            activeSnapshots315[channel.id]={version:1,savedAt:restart.pausedAt,data:encodeArcade315(session),visuals:ArcadeVisuals.snapshotFiles(session,restartRefs315(session).map(([obj,key])=>obj[key].id))};writeArcadeSnapshots315();
            continue;
        }
        if((panel.embeds||[]).some(e=>ArcadeVisuals.requiredMedia([e]).some(r=>['tirage.png','tirage-commun.png'].includes(r.name)))&&(session.state?.kind==='fmk'&&session.state.step==='presenting'||!restartRefs315(session).some(([obj,key])=>[panel.id,panel.restoredId].includes(obj[key].id))))continue;
        const embeds=panel.embeds.map(e=>({...e,...(e.description?{description:adjust(e.description)}:{}),...(e.fields?{fields:e.fields.map(f=>({...f,value:adjust(f.value)}))}:{}),...(e.footer?{footer:{...e.footer,text:adjust(e.footer.text)}}:{})}));
        if(!msg){
            msg=await sendArcadeVisual(session,silent({nonce:createHash('sha256').update(session.runId+':'+restart.pausedAt+':'+panel.id).digest('hex').slice(0,24),enforceNonce:true,content:panel.content||undefined,embeds,components:panel.components,files:panel.files.map(f=>new AttachmentBuilder(f.data,{name:f.name,description:f.description})),allowedMentions:{parse:[]}}));
        }else {
            const missing=!ArcadeVisuals.filesConfirmed(msg,{embeds,files:panel.files.map(f=>({name:f.name,attachment:f.data}))});
            msg=await editPlayMessage(session,msg,{embeds,components:panel.components,allowedMentions:{parse:[]},...(missing?{attachments:[],files:panel.files.map(f=>new AttachmentBuilder(f.data,{name:f.name,description:f.description}))}:{})});
        }
        if(!ArcadeVisuals.filesConfirmed(msg,{embeds,files:panel.files.map(f=>({name:f.name,attachment:f.data}))})){msg=await fetchRestartMessage315(channel,msg.id);if(!msg||!ArcadeVisuals.filesConfirmed(msg,{embeds,files:panel.files.map(f=>({name:f.name,attachment:f.data}))}))throw Error('Panneau restauré incomplet ou pièce jointe incorrecte');}
        replaceRestartRef315(session,panel.id,msg);
        if(panel.restoredId)replaceRestartRef315(session,panel.restoredId,msg);
        panel.restoredId=msg.id;
        // Journaliser chaque panneau avant de passer au suivant.
        activeSnapshots315[channel.id]={version:1,savedAt:restart.pausedAt,data:encodeArcade315(session),visuals:ArcadeVisuals.snapshotFiles(session,restartRefs315(session).map(([obj,key])=>obj[key].id))};
        writeArcadeSnapshots315();
    }
}
async function fetchRestartMessage315(channel,id){try{return await channel.messages.fetch({message:id,force:true});}catch(error){if(error?.code===10008)return null;throw error;}}
async function restoreArcade315(client){
    if(restoreBusy315||arcadeShuttingDown315)return;
    restoreBusy315=true;try{
    for(const [id,record] of Object.entries(activeSnapshots315)){
        if(![PLAY_CHANNEL_ID,PLAY_TEST_CHANNEL_ID].includes(id)&&(!/^\d{17,20}$/.test(id)||!(record?.data?.test===true||record?.data?.forced===true)))continue;
        if(sessions.get(id)&&sessions.get(id).phase!=='closed'&&!retryRestoreChannels315.has(id))continue;
        retryRestoreChannels315.add(id);
        let session;
        try{
            const invalid=arcadeSnapshotInvalid315(record,id);
            if(invalid){quarantineArcadeSnapshot315(id,record,invalid);sessions.delete(id);continue;}
            const channel=await client.channels.fetch(id);
            if(!channel?.isTextBased()||channel.guildId!==REGAIA_GUILD_ID)throw Error('Salon Arcade introuvable.');
            if(id!==PLAY_CHANNEL_ID&&!arcadeTestChannel315(channel)){quarantineArcadeSnapshot315(id,record,'Le salon de test n’est plus privé ou accessible.');sessions.delete(id);continue;}
            session=await decodeArcade315(record.data,channel,new Map());session.channel=channel;ArcadeVisuals.restoreFiles(session,record.visuals);
            if(!GUIDES[session.game]||!(session.players instanceof Map)||!(session.people instanceof Map)||!(session.pending instanceof Map)||!session.runId)throw Error('Données de partie Arcade incomplètes');
            if(!session.test && session.bots?.size)throw Error('Bots hors mode test.');
            session.queue=Promise.resolve();session.timer=null;session.botTimer=null;session.working315=false;session.transitionError315=false;session.rewardJobs315=new Map();
            session.bmcInteractions=new Map();session.bmcDraftDeckImages=new Map();
            if(session.state){session.state.privateCanvases=new Map();session.state.fmkPresentationCache=new Map();session.state.secretCanvasPromise=null;}
            if(session.phase==='ballot'&&session.ballot)restoreBallot315(session,session.ballot);
            if(session.pausedState){const saved=session.pausedState;restoreBallot315(session,saved.ballot);saved.advancePhase=saved.phase==='ballot'&&saved.ballot?()=>finishBallot(session,saved.ballot):restoredTimer315(session,saved.resumeTimer315);}
            const action=restoredTimer315(session,session.resumeTimer315);
            if(!action&&session.state?.step!=='stopVote'){quarantineArcadeSnapshot315(id,record,'Transition de reprise inconnue');sessions.delete(id);continue;}
            if(session.game==='cavale'&&session.state?.step==='guess'){
                session.state.image=await loadArcadeCardProxy(session.state.cards[session.state.index],700);
                if(!session.state.image)throw Error('Illustration Arcade indisponible.');
            }
            const downtime=Math.max(0,Date.now()-record.savedAt);
            if(session.state?.roundStarted)session.state.roundStarted+=downtime;
            if(session.state?.startedAt)session.state.startedAt+=downtime;
            const remaining=session.restart315?Math.max(1000,session.restart315.remaining||1000):Math.max(1000,(session.deadline||record.savedAt)-record.savedAt);
            const cutoff=session.scheduled&&['lobby','ballot','continue','idle'].includes(session.phase)&&!session.stopVoteActive;
            const ms=cutoff?Math.min(remaining,Math.max(1,publicCutoff(session)-Date.now())):remaining;
            const oldDeadline=session.deadline;
            session.deadline=action?Date.now()+ms+(session.restart315&&shouldAnnounceRestart(session)&&session.restart315.noticeId?5000:0):0;
            if(session.phase==='lobby'&&!session.scheduled){for(const k of ['lobbyHardDeadline','signupDeadline','lobbyOpenedAt'])if(Number.isFinite(session[k]))session[k]+=downtime;}
            if(session.state?.choiceDeadline&&session.state.step==='socialChoices')session.state.choiceDeadline=session.deadline;
            session.restoring315=true;sessions.set(id,session);
            if(session.scheduled&&session.scheduleDate){scheduleState.started[session.scheduleDate]=true;saveScheduleState();}
            const plannedRestart=session.restart315;
            if(plannedRestart)await restoreRestartPanels315(session,oldDeadline);
            if(cutoff&&!publicWindowOpen(session)){session.restoring315=false;session.restarting315=false;delete session.restart315;retryRestoreChannels315.delete(id);await closeSession(session,publicClosedReason315(session));continue;}
            if(session.phase==='idle'){
                const panel=session.idleMessage315;
                const existing=panel?.id?await fetchRestartMessage315(channel,panel.id):null;
                session.idleMessage315=existing?await editPlayMessage(session,existing,idlePayload315(session)):await sendArcadeVisual(session,idlePayload315(session));
                if(!session.idleMessage315)throw Error('Panneau Arcade en attente indisponible');
            }
            else if(session.phase==='lobby'){if(session.lobby)session.lobby=await publishLobby315(session,[],session.lobby)||session.lobby;else {session.lobby=await publishLobby315(session);}}
            else if(session.phase==='ballot'&&session.ballot){session.ballot.message=await editPlayMessage(session,session.ballot.message,ballotPayload(session,session.ballot))||session.ballot.message;}
            else if(session.phase==='continue'&&session.continueMessage)session.continueMessage=await editPlayMessage(session,session.continueMessage,continuePayload(session))||session.continueMessage;
            else if(session.phase==='rating'&&session.ratingPage&&session.board){session.ratingPage.setDescription(bmcRatingDescription(session,session.entries[session.voteIndex]));await editPlayMessage(session,session.board,{embeds:[session.ratingPage]});}
            if(session.phase==='game'&&session.state?.step==='guess'&&session.game==='cavale'&&session.board?.missing315){session.board=null;await cavaleZoom(session,ms);}
            if(session.phase==='pick'&&session.board?.missing315){session.board=await sendArcadeVisual(session,await pickPayload(session));}
            if(session.phase==='game'&&session.state?.step==='socialChoices')await restoreSocialChoices315(session,session.board);
            if(session.phase==='game'&&session.state?.step==='presenting'&&session.state.kind==='fmk')await restoreFmkPresentation315(session);
            // Restore a saved image even when Discord returns an existing but degraded panel.
            for(const [obj,key] of restartRefs315(session)){
                const msg=obj[key],embeds=restoredVisualEmbeds315.get(msg);
                if(session.state?.step==='socialChoices'&&session.phase==='game'&&[session.board?.id,session.state.statusMessage?.id].includes(msg.id))continue;
                if(msg.missing315||!embeds?.length||!ArcadeVisuals.requiredMedia(embeds).length||ArcadeVisuals.filesConfirmed(msg,{embeds}))continue;
                const files=ArcadeVisuals.cachedFiles(session,msg.id);
                obj[key]=await editPlayMessage(session,msg,files.length?{embeds,files,attachments:[]}:{embeds});
            }
            const refs=[...new Map(restartRefs315(session).map(([obj,key])=>[obj[key].id,obj[key]])).values()];
            const replacements=new Map();
            for(const msg of refs){if(replacements.has(msg.id))continue;const embeds=ArcadeVisuals.cachedEmbeds(session,msg);const components=(msg.components||[]).map(c=>typeof c.toJSON==='function'?c.toJSON():c);const revised=embeds.map(e=>{const adjust=t=>typeof t==='string'&&oldDeadline&&session.deadline?t.replaceAll('<t:'+Math.ceil(oldDeadline/1000)+':R>','<t:'+Math.ceil(session.deadline/1000)+':R>'):t;return {...e,...(e.description?{description:adjust(e.description)}:{}),...(e.fields?{fields:e.fields.map(f=>({...f,value:adjust(f.value)}))}:{})};});if(msg.missing315){if(!components.length)continue;const saved=ArcadeVisuals.cachedFiles(session,msg.id);const sent=await sendArcadeVisual(session,silent({content:msg.content||undefined,embeds:revised,components,files:saved}));replacements.set(msg.id,sent);}else if(oldDeadline&&session.deadline&&JSON.stringify(embeds)!==JSON.stringify(revised)){await editPlayMessage(session,msg,{embeds:revised});}}
            const replace=m=>m&&replacements.get(m.id)||m;session.board=replace(session.board);if(session.state){session.state.turnPromptMsg=replace(session.state.turnPromptMsg);session.state.statusMessage=replace(session.state.statusMessage);if(session.state.fmkPresentationView)session.state.fmkPresentationView.message=replace(session.state.fmkPresentationView.message);for(const item of session.state.presentationMsgs||[])item.message=replace(item.message);}
            for(const [obj,key] of restartRefs315(session)){if(obj[key]?.missing315)throw Error('Panneau actif introuvable');}
            let notice=null;
            if(plannedRestart){
                // Only edit an existing, verified notice. Never create a new notice during recovery.
                try{
                    const saved=plannedRestart.noticeId?await fetchRestartMessage315(channel,plannedRestart.noticeId):null;
                    if(saved&&isRestartNotice(saved,client.user.id)){
                        if(shouldAnnounceRestart(session)){
                            notice=saved;
                            const content='✅ **Mise à jour terminée !** La partie reprend <t:'+Math.ceil((Date.now()+5000)/1000)+':R> (5 secondes).';
                            await notice.edit({content,allowedMentions:{parse:[]}});
                            await new Promise(resolve=>setTimeout(resolve,5000));
                        }else await saved.delete();
                    }
                }catch(error){notice=null;console.warn('[PLAY] Reprise silencieuse :',error?.message||error);}
            }
            if(arcadeShuttingDown315)return;
            const resumeMs=cutoff?Math.min(ms,Math.max(1,publicCutoff(session)-Date.now())):ms;
            const finalDeadline=Date.now()+resumeMs;
            const displayed=session.deadline;
            for(const msg of new Map(restartRefs315(session).map(([obj,key])=>[obj[key].id,obj[key]])).values()){const logical=ArcadeVisuals.cachedEmbeds(session,msg);if(!logical.length)continue;const adjust=v=>typeof v==='string'?v.replaceAll('<t:'+Math.ceil(displayed/1000)+':R>','<t:'+Math.ceil(finalDeadline/1000)+':R>'):v;const embeds=logical.map(e=>{const d={...e};if(d.description)d.description=adjust(d.description);if(d.fields)d.fields=d.fields.map(f=>({...f,value:adjust(f.value)}));if(d.footer)d.footer={...d.footer,text:adjust(d.footer.text)};return d;});if(JSON.stringify(embeds)!==JSON.stringify(logical))await editPlayMessage(session,msg,{embeds});}
            if(session.state?.choiceDeadline&&session.state.step==='socialChoices')session.state.choiceDeadline=finalDeadline;
            if(notice)noticeCleanup315[id]={id:notice.id,at:Date.now()+10000};
            session.restoring315=false;session.restarting315=false;delete session.restart315;retryRestoreChannels315.delete(id);
            if(action)phaseTimer(session,resumeMs,action,session.resumeTimer315);else checkpointArcade315(session);
            if(notice){await notice.edit({content:RESTART_RESUMED315,allowedMentions:{parse:[]}}).catch(()=>{});const timer=setTimeout(()=>cleanupRestartNotices315(client).catch(console.error),10000);timer.unref?.();}
        }catch(error){console.error('[PLAY] Reprise de partie '+id+' :',error);retryRestoreChannels315.add(id);if(session){clearTimeout(session.timer);clearTimeout(session.botTimer);clearTimeout(session.qolReminder315);session.restoring315=true;sessions.set(id,session);}restoreRetryAt315=Date.now()+30000;}
    }
    }finally{restoreBusy315=false;}
}
let restartCleanupBusy315 = false;
async function cleanupRestartNotices315(client){
    if(restartCleanupBusy315 || arcadeShuttingDown315)return;
    restartCleanupBusy315=true;
    try { for(const [id,n] of Object.entries(noticeCleanup315)){if(Date.now()<n.at)continue;try{const channel=await client.channels.fetch(id);const msg=await fetchRestartMessage315(channel,n.id);if(isRestartNotice(msg,client.user.id))await msg.delete();delete noticeCleanup315[id];writeArcadeSnapshots315();}catch(error){console.warn('[PLAY] Nettoyage annonce :',error.message);}}
    } finally { restartCleanupBusy315=false; }
}

const escapeText = text => String(text).replace(/[\\`*_~|<>]/g, '\\$&');
const normalize = text => String(text)
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
const cleanCanvasRaw = str => String(str || '')
    .replace(/<a?:\w+:\d+>/g, '')
    .replace(/<@!?\d+>/g, '@Membre')
    .replace(/\*\*|__|~~|`/g, '')
    .replace(/·/g, '•')
    .replace(/〔/g, '[')
    .replace(/〕/g, ']')
    .replace(/[\p{Extended_Pictographic}\uFE00-\uFE0F\u200D\u20E3]/gu, '')
    .replace(/[^\u0020-\u007E\u00A0-\u017F\u2013-\u2026\u20AC]/g, '')
    .replace(/\s+/g, ' ');
const cleanCanvasText = str => cleanCanvasRaw(str).trim();
const cut = (text, size) => String(text).slice(0, size).replace(/[\uD800-\uDBFF]$/, '');
const expiry = time => '<t:' + Math.ceil(time / 1000) + ':R>';
const idFor = (...parts) => ['play', ...parts].join(':');
const row = (...components) => new ActionRowBuilder().addComponents(components);
const button = (id, label, style = ButtonStyle.Secondary, emoji = null) => {
    const btn = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
    if (emoji) btn.setEmoji(emoji);
    return btn;
};
const gameColor = game => GAME_COLORS[game] || COLOR;
const embed = (title, color = COLOR) => new EmbedBuilder().setColor(color).setTitle(title);
const cardSetLabel = card => card?.setLabel || (card?.id ? 'Set ' + String(card.id).split('-')[0] : 'RegaDex');
const bmcCardNumberLabel = card => String(card?.id || ((card?.setNumber || '?') + '-' + (card?.numCode || '?')));
const cardNumberLabel = card => bmcCardNumberLabel(card);
const progressBar = (current, total, length = 12) => {
    if (!total || total <= 0) return '▱'.repeat(length);
    const filled = Math.max(0, Math.min(length, Math.round((current / total) * length)));
    return '▰'.repeat(filled) + '▱'.repeat(length - filled);
};
const silent = (payload, users = []) => ({
    ...payload,
    flags: [MessageFlags.SuppressNotifications],
    allowedMentions: users.length ? { parse: [], users } : { parse: [], repliedUser: false }
});
// Les interactions FMK sont acquittées avant d'attendre la file du jeu.
const fmkAcknowledgements = new WeakMap();
const privateResponse = (interaction, content) => {
    const mode = fmkAcknowledgements.get(interaction);
    if (mode === 'reply') return interaction.editReply({content,embeds:[],components:[],attachments:[]});
    if (mode === 'update') return interaction.followUp({content,flags:MessageFlags.Ephemeral});
    return interaction.reply({ content, flags: MessageFlags.Ephemeral });
};

async function acknowledgeFmkInteraction(interaction, op) {
    if (!['socialPanel','socialPick','socialReset','socialSkipReasons','socialUnlock','fmkReasons','fmkContinue'].includes(op)) return false;
    const mode = ['socialPanel','fmkContinue'].includes(op) || (op === 'fmkReasons' && !interaction.message?.flags?.has(MessageFlags.Ephemeral)) ? 'reply' : 'update';
    if (!interaction.deferred && !interaction.replied) {
        if (mode === 'reply') await interaction.deferReply({flags:MessageFlags.Ephemeral});
        else await interaction.deferUpdate();
    }
    fmkAcknowledgements.set(interaction,mode);
    return true;
}

function localParisParts(date = new Date()) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: PARIS_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
        weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date).map(part => [part.type, part.value]));
    return parts;
}
function localDateKey(parts) { return parts.year + '-' + parts.month + '-' + parts.day; }
function isScheduledPublic(session) { return session.scheduled && !session.test; }
// Scope the exemption to the actual public Arcade channel and session lifetime,
// not the clock: ongoing games may continue past the public cutoff.
function arcadeTextMalusSuspended315(channel) {
    if(channel?.id!==PLAY_CHANNEL_ID||(channel.guildId||channel.guild?.id)!==REGAIA_GUILD_ID)return false;
    const session=sessions.get(PLAY_CHANNEL_ID);
    if(session)return Boolean(session.phase&&session.phase!=='closed'&&!session.test&&!session.canvasPreview);
    // During startup, a persisted active game is protected while it is decoded.
    const pending=activeSnapshots315?.[PLAY_CHANNEL_ID];
    return !playReady&&pending?.version===1&&Boolean(pending.data?.phase&&pending.data.phase!=='closed');
}
function specialFor315(date){return ArcadeAdmin315.specialRecord(scheduleState.overrides315?.[date],GUIDES);}
function endMinute315(date){return specialFor315(date)?.endMinute||ArcadeAdmin315.PUBLIC_END_MINUTE;}
function endLabel315(date){return ArcadeAdmin315.timeLabel(endMinute315(date));}
function sessionEndLabel315(session){return session.publicCutoffAt!=null&&isScheduledPublic(session)?new Intl.DateTimeFormat('fr-FR',{timeZone:PARIS_TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(session.publicCutoffAt)).replace(':',' h ').replace(/ h 00$/,' h'):ArcadeAdmin315.timeLabel(session.special315?ArcadeAdmin315.SPECIAL_END_MINUTE:ArcadeAdmin315.PUBLIC_END_MINUTE);}
function canChangeSpecial315(date){const now=localParisParts(),today=localDateKey(now);return playReady&&ArcadeAdmin315.validDate(date)&&date>=today&&date<=ArcadeAdmin315.addDays(today,90)&&(date>today||Number(now.hour)*60+Number(now.minute)<ArcadeAdmin315.PUBLIC_START_MINUTE)&&!scheduleState.started[date];}
async function saveSpecial315(date,record){
    if(!canChangeSpecial315(date)||record&&!ArcadeAdmin315.specialRecord(record,GUIDES))throw Error('Programmation invalide');
    const previous=scheduleState.overrides315,next={...previous};
    if(record)next[date]=record;else delete next[date];
    scheduleState.overrides315=next;
    let mirrored;
    try{mirrored=saveScheduleState();}catch(error){scheduleState.overrides315=previous;throw error;}
    // Keep the locally committed plan even if Discord is temporarily unavailable.
    // The usual deferred backup already retries failures.
    return ArcadeAdmin315.confirmScheduleBackup(scheduleDataBridge,mirrored);
}
const arcadeAdmin315=ArcadeAdmin315.createArcadeAdmin({guides:GUIDES,minPlayers:MIN_PLAYERS,owner:PLAY_TEST_OWNER_ID,guildId:REGAIA_GUILD_ID,arcadeChannel:PLAY_CHANNEL_ID,roleChannel:PLAY_ROLE_CHANNEL_ID,ready:()=>playReady,parts:localParisParts,getOverride:specialFor315,saveOverride:saveSpecial315,allOverrides:()=>ArcadeAdmin315.cleanOverrides(scheduleState.overrides315,GUIDES),canChange:canChangeSpecial315,rewards:()=>({podium:ARCADE_PODIUM_REWARDS,win:ARCADE_WIN_REWARD315,participation:ARCADE_PARTICIPATION_REWARD315})});
function publicCutoff(session, now = Date.now()) {
    if (session.publicCutoffAt != null) return session.publicCutoffAt;
    const key=session.scheduleDate||localDateKey(localParisParts(new Date(now)));
    return session.publicCutoffAt=ArcadeAdmin315.parisCutoff(key,session.special315?ArcadeAdmin315.SPECIAL_END_MINUTE:ArcadeAdmin315.PUBLIC_END_MINUTE);
}
function publicWindowOpen(session, now = Date.now()) {
    return !isScheduledPublic(session) || now < publicCutoff(session, now);
}
function publicDayLimitReached(session) { return false; }
const publicClosedReason315=session=>'Les inscriptions et votes publics ferment à '+sessionEndLabel315(session)+'. Rendez-vous demain à 21 h 30 !';
function mondayOf(dateKey) {
    const [year, month, day] = dateKey.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    return date.toISOString().slice(0, 10);
}
function saveScheduleState() {
    const previousStamp=scheduleState.updatedAt315;
    scheduleState.updatedAt315=Math.max(Date.now(),(Number.isSafeInteger(previousStamp)?previousStamp:0)+1);
    try{
        writeDurableSync(STATE_PATH,JSON.stringify(scheduleState));
    }catch(error){scheduleState.updatedAt315=previousStamp;throw error;}
    try {
        const data = scheduleDataBridge?.getData?.();
        if (data && typeof data === 'object') {
            data.playScheduleState = JSON.parse(JSON.stringify(scheduleState));
            scheduleDataBridge.save?.();
            return true;
        }
    } catch (error) {
        console.warn('[PLAY] Sauvegarde persistante du calendrier :', error.message);
    }
    return false;
}
function ensureScheduleWeek(dateKey) {
    const monday = mondayOf(dateKey);
    if (scheduleState.weekKey !== monday || !Array.isArray(scheduleState.order) || scheduleState.order.length !== Object.keys(GUIDES).length) {
        scheduleState = {
            weekKey: monday,
            order: shuffled(Object.keys(GUIDES)),
            started: {},
            daily: {},
            notificationPrefs: scheduleState.notificationPrefs || {},notificationGames:scheduleState.notificationGames||{},reminderGames315:scheduleState.reminderGames315||{},binderPrefs315:scheduleState.binderPrefs315||{},history315:scheduleState.history315||{},zoomAnchors315:scheduleState.zoomAnchors315||{},pendingRewards315:scheduleState.pendingRewards315||{},recentContent315:scheduleState.recentContent315||{},overrides315:ArcadeAdmin315.cleanOverrides(scheduleState.overrides315,GUIDES,monday),updatedAt315:scheduleState.updatedAt315||0
        };
        saveScheduleState();
    }
}
function weekdayGame(dateKey) {
    // Reading tomorrow must never rotate the current week early.
    if(scheduleState.weekKey!==mondayOf(dateKey))return null;
    const weekday = new Date(dateKey + 'T00:00:00Z').getUTCDay();
    if (weekday === 0) return null;
    return scheduleState.order[(weekday + 6) % 7] || null;
}
function plannedGame315(date){
    const special=specialFor315(date),sunday=special?special.game==='vote':new Date(date+'T12:00:00Z').getUTCDay()===0;
    return {date,sunday,game:sunday?null:special?.game||weekdayGame(date),special:!!special,end:endLabel315(date)};
}
function nextPlayInfo(now = new Date()) {
    const parts=localParisParts(now),today=localDateKey(parts),active=sessions.get(PLAY_CHANNEL_ID);
    const availableToday=Number(parts.hour)*60+Number(parts.minute)<endMinute315(today)&&(!scheduleState.started[today]||active&&active.phase!=='closed'&&active.scheduleDate===today);
    return plannedGame315(availableToday?today:ArcadeAdmin315.addDays(today,1));
}
// Read-only snapshot for the !jeux Arcade tab, using the official calendar
// and the same preferences as the notification delivery code.
function arcadeHubData315(uid){
    const today=localDateKey(localParisParts()),next=nextPlayInfo();
    const available=Object.keys(GUIDES);
    const route=scheduleState.notificationPrefs?.[uid];
    const raw=scheduleState.notificationGames?.[uid];
    const selected=Array.isArray(raw)?available.filter(key=>raw.includes(key)):available;
    const label=plan=>plan.sunday?'Vote de la communauté':GUIDES[plan.game]?.[0]||'À annoncer';
    const dateLabel=date=>new Intl.DateTimeFormat('fr-FR',{weekday:'short',day:'numeric',month:'numeric',timeZone:PARIS_TZ}).format(new Date(date+'T12:00:00Z'));
    const active=sessions.get(PLAY_CHANNEL_ID);
    const inProgress=Boolean(active&&isScheduledPublic(active)&&active.phase!=='closed'&&active.scheduleDate===today);
    return {
        ready:playReady,channelId:PLAY_CHANNEL_ID,
        route:['channel','dm'].includes(route)?route:'off',selected,
        games:available.map(key=>({key,name:GUIDES[key][0],emoji:GUIDES[key][2],min:MIN_PLAYERS[key]})),
        next:{...next,name:label(next),label:dateLabel(next.date),active:inProgress&&next.date===today},
        week:LaunchQol.weekRows(today,scheduleState.weekKey===mondayOf(today)?scheduleState.order:[]).map(d=>{const plan=plannedGame315(d.date);return {...plan,name:label(plan),label:dateLabel(d.date),today:d.date===today};})
    };
}
function setArcadeHubPreference315(uid,guildId,choice,values=[]){
    if(!playReady||guildId!==REGAIA_GUILD_ID||!/^\d{17,20}$/.test(uid))throw Error('Réglages Arcade indisponibles.');
    const prevPrefs=scheduleState.notificationPrefs,prevGames=scheduleState.notificationGames;
    if(choice==='games'){
        if(!Array.isArray(values)||values.some(v=>!Object.hasOwn(GUIDES,v)))throw Error('Jeu inconnu.');
        scheduleState.notificationGames={...prevGames,[uid]:[...new Set(values)]};
    }else if(['channel','dm','off'].includes(choice)){
        const prefs={...prevPrefs};if(choice==='off')delete prefs[uid];else prefs[uid]=choice;
        scheduleState.notificationPrefs=prefs;
    }else throw Error('Réglage inconnu.');
    try{saveScheduleState();}catch(error){scheduleState.notificationPrefs=prevPrefs;scheduleState.notificationGames=prevGames;throw error;}
}
function arcadeCalendarEmbed315(){
    const today=localDateKey(localParisParts());
    const days=LaunchQol.weekRows(today,scheduleState.weekKey===mondayOf(today)?scheduleState.order:[]);
    return embed('📅 RegaDex Arcade • Programme de la semaine',0xD4AF37).setDescription(days.map(d=>{
        const date=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:PARIS_TZ}).format(new Date(d.date+'T12:00:00Z'));
        const plan=plannedGame315(d.date);
        const game=plan.sunday?'🗳️ Vote de la communauté':(GUIDES[plan.game]?.[2]||'🎮')+' '+(GUIDES[plan.game]?.[0]||'À annoncer');
        return (d.date===today?'**'+date+' — Aujourd’hui**':date)+' : '+game+' • 21 h 30 – '+plan.end+(plan.special?' • ⭐ Exceptionnel':'');
    }).join('\n')).setFooter({text:'Heure de Paris • Nouveau programme chaque lundi'});
}
function playInfoEmbed(activeSession = null) {
    const next = nextPlayInfo();
    const date = new Date(next.date + 'T12:00:00Z');
    const dateLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS_TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(date);
    const chosen = next.sunday ? '🗳️ **Vote de la communauté** pour choisir le jeu' :
        (GUIDES[next.game]?.[2] || '🎮') + ' **' + (GUIDES[next.game]?.[0] || 'Mini-jeu RegaDex') + '**';
    const active = activeSession && !activeSession.test && !activeSession.forced && activeSession.phase !== 'closed'
        ? '\n\n### 🟢 Session en cours\n' + (activeSession.sunday && activeSession.phase === 'ballot' ? (activeSession.special315?'🗳️ **Vote de la soirée exceptionnelle en cours**':'🗳️ **Vote du dimanche en cours**') :
            (GUIDES[activeSession.game]?.[2] || '🎮') + ' **' + (GUIDES[activeSession.game]?.[0] || 'Mini-jeu') + '**') +
            ' — rejoins-la dans <#' + PLAY_CHANNEL_ID + '>.'
        : '';
    return embed('🎮 RegaDex Arcade · Les mini-jeux', 0x9b59b6)
        .setAuthor({ name: 'Les rendez-vous RegaDex' })
        .setDescription(
            'Chaque jour à **21 h 30 (heure de Paris)**, Cacabot ouvre une session publique dans <#' + PLAY_CHANNEL_ID + '>. Les inscriptions et les votes de sélection restent accessibles jusqu’à **22 h 45**, ou **23 h 15** lors d’une soirée exceptionnelle. Une partie lancée peut se terminer après la clôture.\n' +
            'Dès que le minimum est atteint, départ dans **5 minutes maximum** (plus tôt à l’approche de la clôture). Sans assez de joueur.euses, le lobby reste ouvert jusqu’à la fin des inscriptions.\n\n' +
            '### 🎲 Au programme\n' +
            Object.entries(GUIDES).map(([id, [name, summary, icon]]) => icon + ' **' + name + '** — ' + summary).join('\n') +
            '\n\n' + SEP + '\n\n### ⏰ Prochaine session\n' + chosen +
            '\n📅 **' + dateLabel + ' • 21 h 30 – '+next.end+'**'+(next.special?' • ⭐ Session exceptionnelle':'')+'\n\nRejoins <#' + PLAY_CHANNEL_ID + '> et appuie sur **Rejoindre** quand les inscriptions ouvrent.' +
            '\nSi tu ne vois pas ce salon, prends le rôle correspondant dans <#' + PLAY_ROLE_CHANNEL_ID + '>. ' +
            'Les tests Epsys se font avec !playx dans <#' + PLAY_TEST_CHANNEL_ID + '>. ' + active
        )
        .setFooter({ text: 'Du lundi au samedi : jeu planifié • Dimanche : vote libre • Sauf soirée exceptionnelle' });
}
async function announceTomorrow(channel) {
    const date = new Date(localDateKey(localParisParts()) + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + 1);
    const key = date.toISOString().slice(0, 10);
    const plan=plannedGame315(key),sunday=plan.sunday;
    const dateLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: PARIS_TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(date);
    const game = sunday ? '🗳️ **Vote de la communauté** pour choisir le mini-jeu' :
        '🎮 **' + (GUIDES[plan.game]?.[0]||'Jeu annoncé lundi à la rotation du calendrier') + '**';
    await channel.send(silent({ embeds: [embed('📅 Prochain rendez-vous RegaDex', 0x5865f2)
        .setDescription('La prochaine session aura lieu **' + dateLabel + ' de 21 h 30 à '+plan.end+' (heure de Paris)**.'+(plan.special?' ⭐ Session exceptionnelle.':'')+'\n' + game)
        .setFooter({ text: 'Rendez-vous dans le salon des mini-jeux à 21 h 30 • !play pour le programme' })] }))
        .catch(error => console.warn('[PLAY] Annonce du prochain rendez-vous :', error));
}
function arcadeTestChannel315(channel){
    return ArcadeRecovery.testChannelAllowed(channel,{guildId:REGAIA_GUILD_ID,publicId:PLAY_CHANNEL_ID,testId:PLAY_TEST_CHANNEL_ID});
}
async function makeSession(channel, options={}){
    if(retryRestoreChannels315.has(channel.id)||launchingChannels315.has(channel.id)||sessions.get(channel.id)&&sessions.get(channel.id).phase!=='closed')return null;
    launchingChannels315.add(channel.id);
    try{return await makeSessionUnlocked315(channel,options);}finally{launchingChannels315.delete(channel.id);}
}
async function makeSessionUnlocked315(channel, { host, game, test = false, invited = null, botCount = 0, startRound = 1, scheduled = false, sunday = false, forced = false } = {}) {
    const id = channel.id;
    const existing = sessions.get(id);
    if (existing && existing.phase !== 'closed') return null;
    const privateRoom = id !== PLAY_CHANNEL_ID;
    if (channel.guildId !== REGAIA_GUILD_ID || (privateRoom && (!arcadeTestChannel315(channel) || (!forced && !test))) ||
        (test && (!privateRoom || forced)) || (!test && botCount !== 0) ||
        ((test || forced) && (scheduled || host !== PLAY_TEST_OWNER_ID))) throw Error('Contexte de session Arcade interdit.');
    const totalRounds = (game === 'vitrine' || game === 'cavale') ? gameRoundCount(game) : 1;
    const safeStartRound = test ? Math.min(totalRounds, Math.max(1, Number(startRound) || 1)) : 1;
    const member = host && host !== channel.client.user.id ? (channel.guild.members.cache.get(host)||await channel.guild.members.fetch(host).catch(()=>null)) : null;
    if ((test || forced) && !member) throw Error("Hôte Arcade introuvable.");
    const hostPlayer = member
        ? { id: host, get name(){return canvasDisplayName(member,member.user.username,channel.guild);}, avatar: serverAvatarURL(member,{ extension: 'png', size: 128 }) }
        : { id: channel.client.user.id, name: 'Cacabot', avatar: serverAvatarURL(channel.guild?.members.me||channel.client.user,{ extension: 'png', size: 128 }) };
    const bots = new Map(test ? TEST_NAMES.slice(0, botCount).map((name, i) => ['bot-' + i, { id: 'bot-' + i, name: name + ' [bot]' }]) : []);
    const players = new Map(host && !scheduled ? [[host, hostPlayer], ...bots] : [...bots]);
    const session = {
        channel, phase:'opening', transitionAt315:Date.now(), host: hostPlayer.id, game, invited, test, bots, allowLate: !test && game !== 'undercover', queue: Promise.resolve(),
        players, people: new Map(players), pending: new Map(), optedOut: new Set(), results: new Map(),
        timer: null, botTimer: null, curfewTimer: null, round: 0, startRound: safeStartRound, roundStarted: false,
        scheduled, sunday, forced, privateForceOwner315: privateRoom && forced ? host : null, scheduleDate: scheduled ? localDateKey(localParisParts()) : null,
        runId: Date.now().toString(36) + '-' + randomInt(1_000_000_000).toString(36)
    };
    sessions.set(id, session);
    return session;
}
async function launchScheduledSession(client, { game = null, sunday = false, dateKey, special=false }) {
    const channel = await client.channels.fetch(PLAY_CHANNEL_ID).catch(() => null);
    if (!channel?.isTextBased()) return;
    if (sessions.get(channel.id)?.phase && sessions.get(channel.id).phase !== 'closed') return;
    const session = await makeSession(channel, { host: client.user.id, game: game || 'vitrine', scheduled: true, sunday });
    if(!session)return false;
    session.scheduleDate = dateKey;
    session.special315=special;
    publicCutoff(session);
    try{if(sunday)await openPublicGameVote(session,true);else await openLobby(session);return true;}catch(error){await closeSession(session,'Le lancement a échoué.');throw error;}
}
async function tickPlaySchedule(client){
    if(!playReady||schedulerBusy315||arcadeShuttingDown315)return;
    schedulerBusy315=true;try{return await tickPlaySchedule315(client);}finally{schedulerBusy315=false;}
}
async function tickPlaySchedule315(client) {
    if(!playReady)return;
    const parts=localParisParts(),dateKey=localDateKey(parts),minute=Number(parts.hour)*60+Number(parts.minute);
    ensureScheduleWeek(dateKey);
    if(minute<ArcadeAdmin315.PUBLIC_START_MINUTE)return;
    const active=sessions.get(PLAY_CHANNEL_ID);
    if(retryRestoreChannels315.has(PLAY_CHANNEL_ID)||active?.restoring315)return;
    if(active&&active.phase!=='closed'){
        if(active.scheduled&&!publicWindowOpen(active)&&!active.lastSessionNotice315&&!['lobby','ballot','continue','idle'].includes(active.phase)){
            active.lastSessionNotice315=true;
            await active.channel.send(silent({embeds:[embed('⏰ Dernière partie de la soirée',0xFFD700).setDescription('Il est '+sessionEndLabel315(active)+'. La partie en cours se termine normalement ; aucun nouveau lobby ne sera ouvert.')] })).catch(()=>{});
            checkpointArcade315(active);
        }
        return;
    }
    if(scheduleState.started[dateKey])return;
    if(minute>=endMinute315(dateKey)){scheduleState.started[dateKey]=true;saveScheduleState();return;}
    const plan=plannedGame315(dateKey);
    if(!plan.sunday&&!plan.game)return;
    if(!plan.sunday)scheduleState.daily[dateKey]||={sessions:0,game:plan.game};
    if(await launchScheduledSession(client,{game:plan.game,sunday:plan.sunday,dateKey,special:plan.special})){scheduleState.started[dateKey]=true;saveScheduleState();}
}
async function startPlayScheduler(client, storageBridge = null) {
    scheduleDataBridge = storageBridge;
    let local=null,remote=null;
    try{remote=scheduleDataBridge?.getData?.()?.playScheduleState;}catch(error){console.warn('[PLAY] Lecture du calendrier distant :',error?.message||error);}
    try{if(fs.existsSync(STATE_PATH))local=JSON.parse(fs.readFileSync(STATE_PATH,'utf8'));}catch(error){console.warn('[PLAY] Lecture du calendrier local :',error?.message||error);}
    const persistent=ArcadeAdmin315.chooseScheduleSnapshot(local,remote);
    if(persistent){
        scheduleState={
            weekKey:persistent.weekKey,order:persistent.order,
            started:persistent.started,daily:persistent.daily,
            notificationPrefs:persistent.notificationPrefs&&typeof persistent.notificationPrefs==='object'?persistent.notificationPrefs:{},
            notificationGames:persistent.notificationGames||{},
            reminderGames315:persistent.reminderGames315||{},binderPrefs315:persistent.binderPrefs315||{},history315:persistent.history315||{},zoomAnchors315:persistent.zoomAnchors315||{},
            pendingRewards315:persistent.pendingRewards315||{},
            recentContent315:persistent.recentContent315||{},
            overrides315:ArcadeAdmin315.cleanOverrides(persistent.overrides315,GUIDES),
            updatedAt315:persistent.updatedAt315||0
        };
    }else{
        scheduleState={weekKey:'',order:[],started:{},daily:{},notificationPrefs:{},overrides315:{}};
    }
    // Even in the same week, resync the restored calendar into the main backup.
    // Do not discard recovered plans if a new local write fails.
    try{
        ensureScheduleWeek(localDateKey(localParisParts()));
        saveScheduleState();
    }catch(error){
        console.error('[PLAY] Calendrier restauré mais sauvegarde locale impossible :',error);
        try{
            const data=scheduleDataBridge?.getData?.();
            if(data){data.playScheduleState=JSON.parse(JSON.stringify(scheduleState));scheduleDataBridge.save?.();}
        }catch(backupError){console.error('[PLAY] Resynchronisation calendrier :',backupError);}
    }
    loadSnapshots315();
    await restoreArcade315(client);
    await cleanupRestartNotices315(client);
    // Reconcile orphan notices even when no session or persisted notice exists.
    for(const id of [PLAY_CHANNEL_ID,PLAY_TEST_CHANNEL_ID]){
        try{
            const channel=await client.channels.fetch(id);
            if(channel?.isTextBased()&&channel.guildId===REGAIA_GUILD_ID)await cleanRestartNotices(channel,client.user.id,noticeCleanup315[id]?.id);
        }catch(error){console.warn('[PLAY] Nettoyage des anciennes annonces :',error?.message||error);}
    }
    playReady = true;
    void Promise.all([getPlayBgCanvas(true),getVitrineBg(false,true),getVitrineBg(true,true)]).catch(error=>console.warn('[PLAY] Préparation des fonds :',error));
    if (schedulerTimer) clearInterval(schedulerTimer);
    schedulerTimer = setInterval(() => { void tickPlaySchedule(client).catch(error => console.error('[PLAY] Planification :', error));void retryArcadeRewards315(client).catch(console.error);if(retryRestoreChannels315.size&&Date.now()>=restoreRetryAt315)void restoreArcade315(client).catch(console.error);void cleanupRestartNotices315(client).catch(console.error); }, 10_000);
    schedulerTimer.unref?.();
    await retryArcadeRewards315(client);
    await tickPlaySchedule(client);
}

function enqueue(session, action) {
    const metrics=require('./performance315.js').metrics;
    const queuedAt=Date.now();
    const job = session.queue.then(async()=>{metrics.record('arcade:queue',Date.now()-queuedAt);if(session.restarting315||arcadeShuttingDown315||sessions.get(session.channel.id)!==session||session.phase==='closed')return;const finish=metrics.begin('arcade:work');session.working315=true;try{return await action();}catch(error){if(ArcadeRecovery.needsTransitionRecovery(session))session.transitionError315=true;throw error;}finally{session.working315=false;try{checkpointArcade315(session);}finally{finish();}}});
    session.queue = job.catch(() => {});
    return job;
}

function arcadeWaiting315(session){
    const s=session.state||{};
    let ids=[];
    if(session.phase==='pick')ids=[...(session.roundPlayers||[])].filter(id=>!session.answers?.has(id));
    else if(session.phase==='ballot')ids=[...(session.ballot?.voters||[])].filter(id=>!session.ballot?.votes?.has(id));
    else if(session.phase==='continue')ids=[...session.players.keys()].filter(id=>!session.continuing?.has(id)&&!session.leaving?.has(id));
    else if(s.step==='turn')ids=[s.current];
    else if(s.step==='undercoverWords')ids=[s.order?.[s.wordIndex]];
    else if(s.step==='undercoverFinalWord')ids=[s.finalTurnOrder?.[s.finalWordIndex]];
    else if(s.step==='undercoverVote')ids=[...(s.voters||[])].filter(id=>!s.votes?.has(id));
    else if(s.step==='socialChoices')ids=[...(s.slots||[])].filter(([,slot])=>!isSlotReady(s,slot)).map(([id])=>id);
    else if(session.phase==='rating')ids=[...session.players.keys(),...session.pending.keys()].filter(id=>id!==session.entries?.[session.voteIndex]?.user&&!session.entries?.[session.voteIndex]?.votes.has(id));
    else if(s.step==='undercoverFinal')ids=[...(s.finalVoters||[])].filter(id=>!s.finalVotes?.has(id));
    return [...new Set(ids.filter(id=>id&&session.players.has(id)&&!session.bots.has(id)&&!session.afk315?.has(id)))];
}
function arcadeTurnOwner315(session){
    const s=session.state||{};
    return s.step==='turn'?s.current:s.step==='undercoverWords'?s.order?.[s.wordIndex]:s.step==='undercoverFinalWord'?s.finalTurnOrder?.[s.finalWordIndex]:null;
}
function toggleArcadeAfk315(session,id){
    session.afk315||=new Set();
    if(session.afk315.delete(id))return false;
    session.afk315.add(id);
    if(arcadeTurnOwner315(session)===id&&session.advancePhase&&session.deadline>Date.now()+10000)phaseTimer(session,10000,session.advancePhase);
    return true;
}
function phaseTimer(session, ms, action, resumeKey=null) {
    // Une galerie de visuels ne planifie jamais de transition ni de bot.
    if(session.canvasPreview){session.deadline=Date.now()+ms;return;}
    if(session.restarting315||arcadeShuttingDown315){session.deadline=Date.now()+ms;session.resumeTimer315=resumeKey||session.resumeTimer315;session.advancePhase=action;checkpointArcade315(session);return;}
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    clearTimeout(session.qolReminder315);
    if(session.afk315?.has(arcadeTurnOwner315(session)))ms=Math.min(ms,10000);
    const revision = session.timerRevision = (session.timerRevision || 0) + 1;
    session.deadline = Date.now() + ms;
    session.transitionError315=false;session.transitionAt315=0;
    session.timer = setTimeout(() => {
        void enqueue(session, async () => {
            if (sessions.get(session.channel.id) === session && session.timerRevision === revision && session.phase !== 'closed') {
                await action();
            }
        }).catch(error => recoverSession(session, error));
    }, ms);
    session.timer.unref();
    session.advancePhase = action;
    session.resumeTimer315=resumeKey||session.resumeTimer315;
    if(!session.test&&ms>15000){
        session.qolReminder315=setTimeout(()=>{
            if(sessions.get(session.channel.id)!==session||session.timerRevision!==revision||session.phase==='closed'||session.restarting315||session.restoring315||arcadeShuttingDown315)return;
            const ids=arcadeWaiting315(session).filter(id=>(scheduleState.reminderGames315?.[id]||Object.keys(GUIDES)).includes(session.game));
            if(ids.length)sendArcadeVisual(session,{content:'⏳ Plus que 15 secondes pour jouer : '+ids.map(id=>'<@'+id+'>').join(' ')+(session.phase==='pick'?' — pense à valider ta réponse, même si les cartes sont déjà sélectionnées.':''),allowedMentions:{parse:[],users:ids}}).then(msg=>{const timer=setTimeout(()=>msg.delete().catch(()=>{}),15000);timer.unref?.();}).catch(()=>{});
        },ms-15000);session.qolReminder315.unref?.();
    }
    if (session.test) scheduleTestBots(session, revision, ms);
    checkpointArcade315(session);
}

function shuffled(values) {
    const copy = [...values];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = randomInt(i + 1);
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function chooseGameMenu(menu, guide) {
    if (guide) {
        const current = GUIDES[guide];
        const minP = MIN_PLAYERS[guide];
        const meta = current ? GAME_META[guide].replace(/\s*•\s*\d+\s*(?:personnes?|joueur\.euses?|joueurs?)\+?/i, '') : '';
        const main = embed(current ? current[2] + ' Guide — ' + current[0] : '📘 Guide des mini-jeux RegaDex', gameColor(guide) || 0x3498db)
            .setAuthor({ name: menu.test ? 'RegaDex Arcade • Guide (Mode test)' : 'RegaDex Arcade • Règles & Astuces' })
            .setDescription(
                current
                    ? '### 📜 Principe\n' + current[1] + '\n\n### 📘 Déroulement\n' + current[3] + '\n\n' +
                      '👥 **Joueur.euses minimum :** `' + minP + '`\n' +
                      '⏱️ **Format :** ' + meta
                    : 'Sélectionne un mini-jeu dans le menu déroulant ci-dessous pour afficher ses règles complètes.'
            )
            .setFooter({ text: 'RegaDex Arcade • Choisis un autre jeu ou reviens au menu principal' });
        const select = new StringSelectMenuBuilder()
            .setCustomId(idFor('guidegame', menu.id))
            .setPlaceholder('Quel guide veux-tu lire ?')
            .addOptions(Object.entries(GUIDES).map(([value, [label, , emoji]]) => ({ label, value, emoji, default: value === guide })));
        return { embeds: [main], components: [row(select), row(button(idFor('menu', menu.id), 'Retour au menu', ButtonStyle.Secondary, '⬅️'))] };
    }

    const intro = menu.test
        ? 'Choisis un mini-jeu, puis ajoute **1 à 3 bots adverses**.\nLes cartes et décisions des bots sont tirées au hasard.'
        : 'Sélectionne un mini-jeu à tester dans ce salon. La partie sera simulée avec des bots et des résultats aléatoires.';

    const gameList = Object.entries(GUIDES).map(([key, [name, value, icon]]) => {
        const min = MIN_PLAYERS[key];
        const playersTag = min > 1 ? min + '+ joueur.euses' : '1+ joueur.euse';
        const meta = GAME_META[key].replace(/\s*•\s*\d+\s*(?:personnes?|joueur\.euses?|joueurs?)\+?/i, '');
        return icon + ' **' + name + '**  •  `' + playersTag + '`  •  *' + meta + '*\n> ' + value;
    }).join('\n\n');

    const main = embed(menu.test ? '🧪 Mini-jeux RegaDex Arcade • Mode test' : '🎮 Mini-jeux RegaDex Arcade', 0xf1c40f)
        .setAuthor({ name: menu.test ? 'RegaDex Arcade • Environnement de test' : 'RegaDex Arcade • Salon de jeu' })
        .setDescription(intro + '\n\n' + SEP + '\n\n' + gameList)
        .setFooter({ text: 'Les cartes disponibles dépendent du mini-jeu • Holo et Négatives exclues • !stop possible en partie' });

    const select = new StringSelectMenuBuilder()
        .setCustomId(idFor('game', menu.id))
        .setPlaceholder('🎲 Choisir un mini-jeu à lancer...')
        .addOptions(Object.entries(GUIDES).map(([value, [label, description, emoji]]) => ({
            label,
            value,
            description: cut('Min. ' + MIN_PLAYERS[value] + ' • ' + description, 100),
            emoji
        })));

    return { embeds: [main], components: [row(select), row(
        button(idFor('guide', menu.id), 'Guide des jeux', ButtonStyle.Secondary, '📘'),
        ...(menu.test ? [button(idFor('sundaytest', menu.id), 'Tester le dimanche', ButtonStyle.Primary, '☀️')] : [])
    )] };
}

function launchMenu(menu) {
    const [name, description, icon, rules] = GUIDES[menu.game];
    const min = MIN_PLAYERS[menu.game];
    const meta = GAME_META[menu.game].replace(/\s*•\s*\d+\s*(?:personnes?|joueur\.euses?|joueurs?)\+?/i, '');
    if (menu.test) {
        const minBots = menu.game === 'undercover' ? MIN_PLAYERS.undercover - 1 : 1;
        const botsCount = Math.min(TEST_NAMES.length, Math.max(minBots, Number(menu.botCount) || 2));
        const hasRounds = menu.game === 'vitrine' || menu.game === 'cavale';
        const totalRounds = hasRounds ? gameRoundCount(menu.game) : 1;
        const startRound = hasRounds ? Math.min(totalRounds, Math.max(1, Number(menu.startRound) || 1)) : 1;
        const botList = TEST_NAMES.slice(0, botsCount).map(n => n + ' [bot]').join(', ');
        const preview = embed('🧪 ' + icon + ' ' + name + ' • Mode test', gameColor(menu.game))
            .setAuthor({ name: 'RegaDex Arcade • Configuration !playx' })
            .setDescription(
                '### 📜 Principe\n' + description + '\n\n' +
                SEP + '\n\n' +
                '🤖 **Bots choisis :** `' + botsCount + '` *(' + escapeText(botList) + ')*\n' +
                '🎯 **Manche choisie :** `' + startRound + '/' + totalRounds + '`' + (hasRounds ? '' : ' *(partie en 1 manche)*') + '\n' +
                '⏱️ **Format :** ' + meta + '\n\n' +
                '> Ajuste tes options ci-dessous puis clique sur **🚀 Lancer le test**.'
            )
            .setFooter({ text: 'Dans le salon : !playx next avance le chrono, !playx stop ferme le test' });
        const rows = [
            row(new StringSelectMenuBuilder().setCustomId(idFor('bots', menu.id)).setPlaceholder('🤖 Nombre de bots')
                .addOptions(TEST_NAMES.map((_, i) => ({
                    label: String(i + 1) + ' bot' + (i > 0 ? 's' : ''),
                    description: TEST_NAMES.slice(0, i + 1).join(', '),
                    value: String(i + 1),
                    emoji: '🤖',
                    default: i + 1 === botsCount
                })).filter((_, i) => i + 1 >= minBots)))
        ];
        if (hasRounds) {
            rows.push(row(new StringSelectMenuBuilder().setCustomId(idFor('startround', menu.id)).setPlaceholder('🎯 Manche de départ')
                .addOptions(Array.from({ length: totalRounds }, (_, i) => ({
                    label: 'Manche ' + (i + 1) + '/' + totalRounds,
                    description: i === totalRounds - 1 ? 'Tester directement la manche finale / podium' : 'Démarrer à la manche ' + (i + 1),
                    value: String(i + 1),
                    emoji: '🎯',
                    default: i + 1 === startRound
                })))));
        }
        rows.push(row(
            button(idFor('starttest', menu.id), 'Lancer le test', ButtonStyle.Success, '🚀'),
            button(idFor('menu', menu.id), 'Retour', ButtonStyle.Secondary, '⬅️')
        ));
        return { embeds: [preview], components: rows };
    }

    const preview = embed(icon + ' ' + name, gameColor(menu.game))
        .setAuthor({ name: 'RegaDex Arcade • Configuration de partie' })
        .setDescription(
            '### 📜 Principe\n' + description + '\n\n' +
            '### 📘 Règles rapides\n' + rules + '\n\n' +
            SEP + '\n\n' +
            '🌐 **Partie ouverte** — Tout le salon peut rejoindre librement.\n' +
            '🎟️ **Sur invitation** — L’inscription est réservée aux personnes invitées.\n\n' +
            '👥 **Minimum :** `' + min + '` joueur.euse.s  •  ⏱️ **Format :** ' + meta
        )
        .setFooter({ text: 'Le jeu se déroule publiquement dans ce salon • !stop permet de demander l’arrêt' });
    return {
        embeds: [preview],
        components: [row(
            button(idFor('open', menu.id), 'Lancer (Ouvert)', ButtonStyle.Success, '🚀'),
            button(idFor('invite', menu.id), 'Sur invitation', ButtonStyle.Primary, '🎟️'),
            button(idFor('menu', menu.id), 'Retour', ButtonStyle.Secondary, '⬅️')
        )]
    };
}

// Remontée des commandes publiques sans relancer la manche ni modifier ses délais.
const arcadeBumpTraffic315=new WeakMap();
const arcadeLastChat315=new WeakMap();
function arcadeBumpRefs315(session){
    const st=session.state;
    if(session.phase==='idle')return [[session,'idleMessage315']];
    if(session.phase==='ballot')return [[session.ballot,'message']];
    if(session.phase==='lobby')return [[session,'lobby']];
    if(session.phase==='continue')return [[session,'continueMessage']];
    if(!['game','pick','rating'].includes(session.phase))return [];
    const refs=[[session,'board']];
    if(st)refs.push([st,'turnPromptMsg'],[st,'statusMessage']);
    if(st?.fmkPresentationView)refs.push([st.fmkPresentationView,'message']);
    if(st?.step==='presenting'&&session.game==='classement'){
        const current=(st.presentationMsgs||[]).find(x=>x.presenter===st.presenter);
        if(current)refs.push([current,'message']);
    }
    return refs;
}
function arcadeBumpTarget315(session){
    if(session.phase==='lobby'&&session.lobby?.id)return session.lobby;
    if(session.game==='cavale'&&session.phase==='game'&&session.state?.step==='guess'&&session.board?.id)return session.board;
    return arcadeBumpRefs315(session).map(([obj,key])=>obj?.[key]).filter(msg=>msg?.id&&msg.components?.some(row=>row.components?.some(c=>{
        const id=c.customId||c.custom_id||'';
        return !c.disabled&&id.startsWith('play:')&&!/^play:(arcadeRules|qolpanel|join|late|guide|rules|quit|cancel):/.test(id);
    }))).sort((a,b)=>a.id===b.id?0:BigInt(a.id)>BigInt(b.id)?-1:1)[0];
}
function undercoverChatRestricted315(session,uid){
    const state=session?.state;
    return session?.game==='undercover'&&session.phase==='game'&&!session.stopVoteActive&&!session.resultPublished315&&Boolean(state)&&!state.finishedAt&&state.step!=='finished'&&Boolean(state.eliminated?.includes(uid));
}
function arcadeTrackChat315(session,message,manual=false){
    if(!session||(!manual&&session.test)||session.canvasPreview||session.restoring315||session.phase==='closed'||(!manual&&message.content.trim().startsWith('!')))return;
    if(!manual&&undercoverChatRestricted315(session,message.author.id))return;
    if(!manual)arcadeLastChat315.set(session,message.id);
    const quoted=manual&&message.reference?.messageId;
    const target=quoted?{id:quoted}:arcadeBumpTarget315(session);
    if(!target||(!manual&&BigInt(message.id)<=BigInt(target.id)))return;
    let traffic=arcadeBumpTraffic315.get(session);
    if(!traffic||traffic.id!==target.id){
        traffic={id:target.id,count:0,pending:false,last:traffic?.last||0};
        arcadeBumpTraffic315.set(session,traffic);
    }
    traffic.count++;
    if(traffic.pending||(!manual&&(traffic.count<(session.phase==='idle'?15:10)||Date.now()-traffic.last<12000)))return;
    traffic.pending=true;
    void enqueue(session,async()=>{
        try{
            if(sessions.get(session.channel.id)!==session||session.restoring315||session.phase==='closed')return;
            if(session.deadline&&session.deadline-Date.now()<(manual?1000:5000))return;
            if(!manual&&session.phase==='lobby'&&Date.now()-(arcadeBumpTarget315(session)?.createdTimestamp||session.lobbyOpenedAt||0)<12000)return;
            const current=quoted?{id:quoted}:arcadeBumpTarget315(session);
            if(!current||current.id!==traffic.id)return;
            // Relire le message Discord, pas un ancien objet mis en cache.
            let old;
            try{old=await session.channel.messages.fetch({message:current.id,force:true});}
            catch(error){
                if(error?.code!==10008||quoted||session.phase!=='lobby'||session.lobby?.id!==current.id)throw error;
                const replacement=await publishLobby315(session);
                session.lobby=replacement;traffic.id=replacement.id;traffic.count=0;traffic.last=Date.now();
                checkpointArcade315(session);return;
            }
            const active=arcadeBumpTarget315(session);
            if(quoted){
                if(old.author?.id!==session.channel.client.user.id||(!old.embeds?.length&&!old.attachments?.size)||old.createdTimestamp<(session.lobbyOpenedAt||0))return;
                const refs=arcadeBumpRefs315(session).map(([obj,key])=>obj?.[key]?.id);
                if(old.components?.length&&!refs.includes(old.id))return;
            }else if(!active||active.id!==old.id||(!old.components?.length&&!(session.game==='cavale'&&session.phase==='game'&&session.state?.step==='guess')))return;
            // Reuse the exact current panel (including both lobby canvases), rather
            // than generating a new lobby on every flood bump. Download bytes first
            // so Discord never receives expired CDN URLs or partially uploaded art.
            const captured=await captureRestartPanel315(old,session,arcadeBumpRefs315(session).map(([obj,key])=>obj?.[key]).find(m=>m?.id===old.id)||old);
            const resend={content:captured.content||undefined,embeds:captured.embeds,components:captured.components,
                files:captured.files.map(a=>({attachment:a.data,name:a.name,description:a.description})),
                allowedMentions:{parse:[],repliedUser:false},flags:MessageFlags.SuppressNotifications};
            const moved=await sendArcadeVisual(session,resend);
            let verified=moved;
            const hasAllFiles=msg=>ArcadeVisuals.filesConfirmed(msg,{embeds:captured.embeds,files:captured.files.map(f=>({name:f.name,attachment:f.data}))});
            // A successful POST already contains attachment metadata. Only perform a GET when incomplete.
            if(!hasAllFiles(moved)){
                try{verified=await session.channel.messages.fetch({message:moved.id,force:true});}
                catch(error){if(error?.code===10008){traffic.last=Date.now();return;}console.warn('[PLAY] Vérification différée du panneau :',error?.message||error);}
            }
            const missing=!hasAllFiles(verified);
            if(missing){console.warn('[PLAY] Remontée : pièce jointe réellement manquante, ancien panneau conservé.');await moved.delete().catch(()=>{});traffic.last=Date.now();return;}
            // Tous les alias doivent suivre le même message, y compris les références de présentation.
            const refs=[[session,'board'],[session,'lobby'],[session,'continueMessage'],[session,'idleMessage315'],[session.ballot,'message'],[session.pausedState?.ballot,'message'],[session.state,'turnPromptMsg'],[session.state,'statusMessage'],[session.state?.fmkPresentationView,'message'],...(session.state?.presentationMsgs||[]).map(x=>[x,'message'])];
            for(const [obj,key] of refs)if(obj?.[key]?.id===old.id)obj[key]=moved;
            traffic.id=moved.id;traffic.count=0;traffic.last=Date.now();
            checkpointArcade315(session);
            // Si la suppression échoue, neutraliser l'ancien panneau pour éviter les doublons.
            try{await old.delete();}catch(error){try{await old.edit({components:[]});}catch{console.warn('[PLAY] Ancien panneau non supprimé :',error?.message||error);}}
        }catch(error){traffic.last=Date.now();console.warn('[PLAY] Remontée du panneau :',error?.message||error);}
        finally{traffic.pending=false;}
    }).catch(error=>console.warn('[PLAY] Remontée du panneau :',error?.message||error)).finally(()=>{traffic.pending=false;});
}

async function resetBlockedArcade315(channel,active){
    const id=channel.id,previous=activeSnapshots315[id];
    const oldIds=new Set([...(active?restartRefs315(active).map(([obj,key])=>obj[key].id):[]),...(previous?.data?.restart315?.panels||[]).flatMap(panel=>[panel.id,panel.restoredId]).filter(Boolean)]);
    const noticeId=active?.restart315?.noticeId||previous?.data?.restart315?.noticeId;
    // Keep an explicit reset durable before opening a replacement session.
    delete activeSnapshots315[id];
    try{writeArcadeSnapshots315();}catch(error){if(previous)activeSnapshots315[id]=previous;throw error;}
    if(active){
        active.phase='closed';active.restoring315=false;active.restarting315=false;active.timerRevision=(active.timerRevision||0)+1;
        for(const timer of ['timer','botTimer','curfewTimer','lobbyReminderTimer','qolReminder315'])clearTimeout(active[timer]);
        active.resumeTimer315=null;active.advancePhase=null;
    }
    retryRestoreChannels315.delete(id);sessions.delete(id);
    if(noticeId)void channel.messages.delete(noticeId).catch(()=>{});
    for(const messageId of oldIds)void channel.messages.edit(messageId,{components:[]}).catch(()=>{});
    // Stale controls cannot affect the new session (lobby ID and revision checks).
}
async function handleArcadeForce315(message,force,active){
    if(message.guild?.id!==REGAIA_GUILD_ID||message.author.id!==PLAY_TEST_OWNER_ID)return false;
    const privateRoom=message.channelId!==PLAY_CHANNEL_ID;
    if(privateRoom&&!arcadeTestChannel315(message.channel)){await message.reply(silent({content:'Utilise !tcgforce dans le salon Arcade ou dans un salon textuel privé où Cacabot peut envoyer des images.'}));return true;}
    const aliases={undercover:'undercover',blanc:'vitrine',zoom:'cavale',devine:'devine',classement:'classement',fmk:'fmk'};
    const requested=force[1]?.toLowerCase(),sunday=requested==='dimanche',game=sunday?'vitrine':aliases[requested],reset=Boolean(force[2]);
    const reply=content=>message.reply(silent({content}));
    const reason=force[3]?.trim()||'';
    const audit=(field,value)=>{try{require('./admin-audit.js').record({actor:message.author.id,target:message.channelId,field:'Arcade · '+field,value,reason});}catch(e){console.error('[AUDIT]',e);}};
    if(!game){await reply('Jeu inconnu. Choix : undercover, blanc, zoom, devine, classement, fmk ou dimanche.');return true;}
    const decision=ArcadeRecovery.forceDecision({ready:playReady,shuttingDown:arcadeShuttingDown315,restoreBusy:restoreBusy315,retrying:retryRestoreChannels315.has(message.channelId),active,reset});
    if(decision==='starting'||decision==='restoring'){await reply('🔧 Reprise de l’Arcade en cours. Réessaie dans quelques secondes ; aucune nouvelle partie ne sera lancée pendant la restauration.');return true;}
    if(decision==='active'){await reply('Une session est déjà en cours dans le salon des mini-jeux. Termine-la avant de forcer un autre jeu.');return true;}
    if(decision==='retry'){
        await reply('🔧 Je retente la reprise de la partie sauvegardée. Si elle reste bloquée, utilise !tcgforce '+requested+' reset pour abandonner la partie bloquée et en ouvrir une nouvelle.');
        audit('reprise manuelle',requested);restoreRetryAt315=0;void restoreArcade315(message.channel.client).catch(error=>console.error('[PLAY] Reprise manuelle :',error));return true;
    }
    if(launchingChannels315.has(message.channelId)){await reply('Une ouverture est déjà en cours.');return true;}
    if(decision==='stalled'){await reply('⚠️ La transition est bloquée. Utilise !tcgforce '+requested+' reset pour abandonner cette partie et ouvrir un nouveau lobby.');return true;}
    let session;
    launchingChannels315.add(message.channelId);
    try{
        if(decision==='reset'){await resetBlockedArcade315(message.channel,active);audit('réinitialisation',requested);await reply('🛠️ Partie bloquée abandonnée ; ouverture d’un nouveau lobby.');}
        session=await makeSessionUnlocked315(message.channel,{host:message.author.id,game,forced:true,test:false,botCount:0,sunday});
        if(!session){await reply('Une ouverture est déjà en cours.');return true;}
        if(sunday){session.publicCutoffAt=Date.now()+60*60*1000;await openPublicGameVote(session,true);}else await openLobby(session);
        audit(privateRoom?'lancement test privé':'lancement forcé',requested);
        await reply((privateRoom?'🎮 Session privée (sans bots ni récompenses) : **':'🎮 Session publique forcée : **')+(sunday?'Dimanche (vote communautaire)':GUIDES[game][0])+'**.').catch(error=>console.warn('[PLAY] Confirmation du lancement :',error?.message||error));
    }catch(error){
        console.error('[PLAY] Lancement forcé :',error);
        if(session){session.transitionError315=true;await recoverSession(session,error);}
        await reply('⚠️ Le lancement a échoué. Réessaie avec !tcgforce '+requested+'.').catch(()=>{});
    }finally{launchingChannels315.delete(message.channelId);}
    return true;
}

async function handlePlayMessage(message) {
    if (message.author.bot) return false;
    const trimmed = message.content.trim();
    if(/^!(arcadeprez|arcadenew)(?:\s|$)/i.test(trimmed))return arcadeAdmin315.message(message);
    if(/^!playcanvastrace$/i.test(trimmed)){
        if(message.guild?.id!==REGAIA_GUILD_ID||message.author.id!==PLAY_TEST_OWNER_ID||!arcadeTestChannel315(message.channel))return false;
        const trace=require('./arcade-visual-trace').report(message.channelId);
        await message.reply(silent(trace?{files:[new AttachmentBuilder(Buffer.from(trace),{name:'arcade-canvas-trace.txt'})]}:{content:'Aucune trace disponible dans ce salon. Lance une partie privée avec !tcgforce ou !playx.'}));
        return true;
    }
    if(/^!playcanvas$/i.test(trimmed)){
        if(message.guild?.id!==REGAIA_GUILD_ID||message.author.id!==PLAY_TEST_OWNER_ID)return false;
        await message.reply(silent(await playCanvasGallery315(message.channel,'vitrine','lobby')));
        return true;
    }
    const active = sessions.get(message.channelId);
    const force=trimmed.match(/^!tcgforce(?:\s+([^\s|]+))?(?:\s+(reset))?(?:\s*\|\s*(.+))?$/i);
    if(force)return handleArcadeForce315(message,force,active);

    if(retryRestoreChannels315.has(message.channelId)||active?.restoring315||active?.restarting315||arcadeShuttingDown315){
        if((active||retryRestoreChannels315.has(message.channelId)||[PLAY_CHANNEL_ID,PLAY_TEST_CHANNEL_ID].includes(message.channelId))&&/^!(?:up|afk|stop|playx|play)(?:\s|$)/i.test(trimmed)){await message.reply(silent({content:'🔧 L’Arcade est en cours de reprise. Réessaie dans quelques secondes.'})).catch(()=>{});return true;}
        return !trimmed.startsWith('!')&&Boolean(retryRestoreChannels315.has(message.channelId)||active&&active.phase!=='closed');
    }
    if(/^!up$/i.test(trimmed)&&active&&active.phase!=='closed'){
        if(!active.test||message.author.id===PLAY_TEST_OWNER_ID){arcadeTrackChat315(active,message,true);await message.delete().catch(()=>{});}
        return true;
    }
    arcadeTrackChat315(active,message);
    if(active&&active.phase!=='closed'&&/^!afk$/i.test(trimmed)){
        if(!active.players.has(message.author.id))return false;
        await runArcadePlayer315(active,()=>enqueue(active,async()=>{const afk=toggleArcadeAfk315(active,message.author.id);await message.reply(silent({content:afk?'💤 Mode AFK activé. Tes tours individuels durent 10 secondes. Tape !afk pour revenir.':'✅ De retour dans la partie !'}));}),()=>arcadeBusyReply315(active,message));return true;
    }
    if (undercoverChatRestricted315(active,message.author.id)) {
        await message.delete().catch(() => {});
        if (!active.state.lastEliminatedWarning || Date.now() - active.state.lastEliminatedWarning >= 30_000) {
            active.state.lastEliminatedWarning = Date.now();
            await message.channel.send(silent({ content: '⚠️ Les personnes éliminées ne peuvent pas parler ici avant la fin de la partie d’Undercover. ⚠️' })).catch(() => {});
        }
        return true;
    }
    if (active && active.phase !== 'closed' && /^!stop$/i.test(trimmed)) {
        return runArcadePlayer315(active,()=>enqueue(active, () => triggerStopVote(active, message)).catch(async error => { await recoverSession(active, error); return true; }),()=>arcadeBusyReply315(active,message));
    }
    if (active?.game === 'cavale' && !active.stopVoteActive && active.phase === 'game' && active.state?.step === 'guess' &&
        active.players.has(message.author.id) && !trimmed.startsWith('!')) {
        const index=active.state.index;
        return runArcadePlayer315(active,()=>enqueue(active, () => active.state?.index===index?cavaleGuess(active,message):false).catch(async error => { await recoverSession(active, error); return true; }));
    }

    const testMatch = trimmed.match(/^!playx(?:\s+(next|stop))?$/i);
    if (testMatch) {
        if (message.guild?.id!==REGAIA_GUILD_ID || !arcadeTestChannel315(message.channel) || message.author.id !== PLAY_TEST_OWNER_ID) return false;
        if(launchingChannels315.has(message.channelId)){await message.reply(silent({content:'Une ouverture est déjà en cours.'}));return true;}
        const action = testMatch[1]?.toLowerCase();
        const testSession = sessions.get(message.channelId);
        if (testSession && !testSession.test && testSession.phase !== 'closed') {
            await message.reply(silent({content:'Une partie entre membres est en cours. !playx ne peut pas la modifier.'}));
            return true;
        }
        if (action === 'next') {
            if (!testSession || testSession.phase === 'closed' || !testSession.advancePhase) {
                await message.reply(silent({ content: 'Aucun chrono de test actif. Lance !playx pour préparer un test.' }));
                return true;
            }
            const revision=testSession.timerRevision;
            await enqueue(testSession,async()=>{if(testSession.phase==='closed'||revision!==testSession.timerRevision||!testSession.advancePhase)return;const advance=testSession.advancePhase;clearTimeout(testSession.timer);clearTimeout(testSession.botTimer);testSession.timerRevision++;await advance();});
            await message.reply(silent({content:'⏩ Chrono avancé.'}));
            return true;
        }
        if (action === 'stop') {
            if (!testSession || testSession.phase === 'closed') {
                await message.reply(silent({ content: 'Aucun test actif à arrêter.' }));
                return true;
            }
            await enqueue(testSession,()=>closeSession(testSession,'Test arrêté par Epsys.'));
            await message.reply(silent({ content: '🛑 Test fermé.' }));
            return true;
        }
        if (!playReady) {
            await message.reply(silent({ content: '⏳ Le module RegaDex Arcade se charge encore. Réessaie dans quelques secondes.' }));
            return true;
        }
        if (testSession && testSession.phase !== 'closed') {
            await message.reply(silent({ content: 'Un test est déjà actif dans ce salon. Utilise !playx next pour avancer ou !playx stop pour l’arrêter.' }));
            return true;
        }
        const menu = { id: message.id, owner: message.author.id, channelId: message.channelId, test: true, launching: false, expires: Date.now() + IDLE_MS };
        const reply = await message.reply(silent(chooseGameMenu(menu)));
        menu.messageId = reply.id; menus.set(menu.id, menu);
        setTimeout(() => menus.delete(menu.id), IDLE_MS).unref();
        return true;
    }


    if (!/^!play$/i.test(trimmed)) return false;
    if (!message.guild || message.guild.id !== REGAIA_GUILD_ID) return false;
    if (!playReady) {
        await message.reply(silent({ content: '⏳ Le calendrier des mini-jeux se charge encore. Réessaie dans quelques secondes.' }));
        return true;
    }
    const reply = await message.reply({ embeds: [playInfoEmbed(sessions.get(PLAY_CHANNEL_ID)),arcadeCalendarEmbed315()], allowedMentions: { parse: [] } });
    return Boolean(reply);
}

function readPlayer(interaction) {
    return {
        id: interaction.user.id,
        get name(){return canvasDisplayName(interaction.member||interaction.user,interaction.user.globalName||interaction.user.username,interaction.guild);},
        avatar: serverAvatarURL(interaction.member || interaction.user,{ extension: 'png', size: 128 },interaction.guild)
    };
}

function playNotificationPanel(userId) {
    const current = scheduleState.notificationPrefs?.[userId];
    const currentLabel = current === 'channel' ? 'dans le salon des mini-jeux' : current === 'dm' ? 'par message privé' : 'désactivées';
    const games=scheduleState.notificationGames?.[userId]||Object.keys(GUIDES),reminders=scheduleState.reminderGames315?.[userId]||Object.keys(GUIDES);
    return {
        embeds: [embed('🔔 Notifications RegaDex Arcade', 0x5865f2)
            .setDescription('Choisis comment recevoir une alerte quand un nouveau lobby public ouvre.\n\n**Réglage actuel :** ' + currentLabel + '\n\nTu peux modifier ces réglages à tout moment depuis !jeux → Arcade.')],
        components: [row(
            button(idFor('notify', 'channel'), 'Dans le salon', ButtonStyle.Primary, '📣'),
            button(idFor('notify', 'dm'), 'Par message privé', ButtonStyle.Primary, '✉️'),
            button(idFor('notify', 'off'), 'Désactiver', ButtonStyle.Secondary, '🔕'),qolCloseButton(idFor('qolclose',userId))
        ),row(new StringSelectMenuBuilder().setCustomId(idFor('notify','games')).setPlaceholder('Mini-jeux à suivre').setMinValues(0).setMaxValues(Object.keys(GUIDES).length).addOptions(Object.entries(GUIDES).map(([key,v])=>({label:v[0],value:key,default:games.includes(key)})))),row(new StringSelectMenuBuilder().setCustomId(idFor('notify','reminders')).setPlaceholder('Rappels en cours de partie').setMinValues(0).setMaxValues(Object.keys(GUIDES).length).addOptions(Object.entries(GUIDES).map(([key,v])=>({label:v[0],value:key,default:reminders.includes(key)})))),row(button('dailygames:notifications:'+userId,'Jeux quotidiens',ButtonStyle.Secondary,'↩️'),button('dailygames:arcade:'+userId,'Arcade',ButtonStyle.Secondary,'🎮'))]
    };
}

async function handlePlayNotification(interaction, choice) {
    const userId = interaction.user.id;
    if (choice === 'open') return require('./minijeux.js').openDailyGameNotifications315(interaction,true);
    if(choice==='reminders'&&interaction.isStringSelectMenu()){scheduleState.reminderGames315||={};scheduleState.reminderGames315[userId]=interaction.values.filter(key=>GUIDES[key]);saveScheduleState();return interaction.update(playNotificationPanel(userId));}
    if(choice==='games'&&interaction.isStringSelectMenu()){
        scheduleState.notificationGames ||= {};scheduleState.notificationGames[userId]=interaction.values.filter(key=>GUIDES[key]);saveScheduleState();return interaction.update(playNotificationPanel(userId));
    }
    if (!['channel', 'dm', 'off'].includes(choice)) return privateResponse(interaction, 'Ce réglage de notification n’est pas reconnu.');
    scheduleState.notificationPrefs ||= {};
    if (choice === 'off') delete scheduleState.notificationPrefs[userId];
    else scheduleState.notificationPrefs[userId] = choice;
    saveScheduleState();
    const confirmation = choice === 'off' ? '🔕 Notifications désactivées.' :
        choice === 'channel' ? '📣 Tu recevras une mention dans le salon des mini-jeux à l’ouverture des prochains lobbys publics.' :
            '✉️ Tu recevras un message privé à l’ouverture des prochains lobbys publics.';
    const panel=playNotificationPanel(userId);
    return interaction.update({...panel,content:confirmation});
}

async function notifyPlaySubscribers(session, selection = false) {
    if (!session || session.test || session.forced || session.invited) return;
    if (isScheduledPublic(session)) {
        if (session.publicNotified) return;
        session.publicNotified = true;
    }
    const prefs = scheduleState.notificationPrefs || {};
    const allowed=id=>{if(!/^\d{17,20}$/.test(id))return false;const member=session.channel.guild?.members.cache.get(id);if(member?.user?.bot||member&&session.channel.permissionsFor(member)?.has('ViewChannel')===false)return false;const games=scheduleState.notificationGames?.[id];return !Array.isArray(games)||(selection?games.length>0:games.includes(session.game));};
    const channelUsers = Object.entries(prefs).filter(([id,route]) => route === 'channel'&&allowed(id)).map(([id]) => id);
    const dmUsers = Object.entries(prefs).filter(([id,route]) => route === 'dm'&&allowed(id)).map(([id]) => id);
    for (let i = 0; i < channelUsers.length; i += 50) {
        const users = channelUsers.slice(i, i + 50);
        const content = (selection ? (session.special315?'🔔 Soirée exceptionnelle RegaDex : le vote est ouvert ! ':'🔔 Dimanche RegaDex : le vote pour choisir le mini-jeu est ouvert ! ') : '🔔 Nouveau lobby public : **' + GUIDES[session.game][0] + '**. Les inscriptions sont ouvertes. ') +
            users.map(id => '<@' + id + '>').join(' ');
        await sendArcadeVisual(session,{ content, allowedMentions: { parse: [], users } })
            .catch(error => console.warn('[PLAY] Notification salon échouée :', error?.message || error));
    }
    for (let i = 0; i < dmUsers.length; i += 5) {
        await Promise.allSettled(dmUsers.slice(i, i + 5).map(async userId => {
            try {
                const user = await session.channel.client.users.fetch(userId);
                await user.send({
                    embeds: [embed('🔔 Nouveau lobby RegaDex Arcade', gameColor(session.game))
                        .setDescription(selection ? (session.special315?'Le vote de la soirée exceptionnelle est ouvert ! ':'Le vote du dimanche est ouvert ! ')+'Choisis le prochain mini-jeu dans <#' + session.channel.id + '>.' : '**' + GUIDES[session.game][0] + '** ouvre ses inscriptions. Tu peux rejoindre le lobby dans <#' + session.channel.id + '>.')
                        .setFooter({ text: 'Réglages : !jeux → Arcade' })],
                    allowedMentions: { parse: [] }
                });
            } catch (error) {
                console.warn('[PLAY] Notification privée échouée pour ' + userId + ':', error?.message || error);
            }
        }));
    }
}

async function startTestSundayVote(session) {
    const voters = new Set(session.players.keys());
    await sendArcadeVisual(session,silent({ embeds: [embed('☀️ Simulation du dimanche', 0xf1c40f)
        .setDescription('Les bots vont voter au hasard. Vote aux côtés des bots pour choisir le premier jeu, puis teste les scrutins après les parties. Les chronos restent accélérables avec !playx next.')]}));
    await openBallot(session, {
        resumeKind315:'testSunday',title: '🗳️ Vote test · Choisissez le mini-jeu',
        description: 'Vote aléatoire des bots activé. Le vote se ferme dès que tous les bots et Epsys ont répondu ou après une minute.',
        voters, options: Object.entries(GUIDES).map(([value, [label, , emoji]]) => ({ value, label, emoji })), ms: 60_000,
        choose: async (leaders, votes) => {
            if (!leaders.length) return closeSession(session, 'Aucun choix enregistré. Simulation du dimanche terminée.');
            session.game = leaders[randomInt(leaders.length)];
            const counts = new Map();
            for (const value of votes.values()) counts.set(value, (counts.get(value) || 0) + 1);
            const stats = Object.entries(GUIDES).map(([id, [name, , icon]]) =>
                icon + ' **' + name + '** — ' + (counts.get(id) || 0) + ' vote(s)').join('\n');
            await sendArcadeVisual(session,silent({ embeds: [embed('📊 Résultat simulé', gameColor(session.game))
                .setDescription('Premier jeu : **' + GUIDES[session.game][0] + '**.\n\n' + stats)] }));
            await openLobby(session);
        }
    });
}

async function createSession(interaction, menu, invited = null, botCount = 0, startRound = 1, sunday = false) {
    menu.launching = true;
    try {
        await interaction.deferUpdate();
        const channel = interaction.channel;
        if (!channel?.isTextBased()) throw new Error('Salon de jeu inaccessible.');
        const existing = sessions.get(channel.id);
        if (existing && existing.phase !== 'closed') {
            await interaction.editReply({ embeds: [embed('Une session est déjà active', 0xe67e22)
                .setDescription('Le salon de test ne peut héberger qu’une session à la fois. Utilise !playx next ou !playx stop.')], components: [] });
            return;
        }
        const session = await makeSession(channel, {
            host: menu.owner, game: menu.game, invited, test: menu.test, botCount, startRound
        });
        if(!session)return interaction.editReply({embeds:[embed('Une session est déjà active')],components:[]});
        if (sunday && menu.test) {
            session.sunday = true;
            await startTestSundayVote(session);
        } else await openLobby(session);
        menus.delete(menu.id);
        const [name, summary, icon] = GUIDES[session.game];
        await interaction.editReply({
            embeds: [embed(icon + ' ' + name + ' • Session publique', gameColor(session.game))
                .setAuthor({ name: 'RegaDex Arcade' })
                .setDescription(summary + '\n' + SEP + '\n' +
                    (session.test
                        ? '🧪 Test lancé dans ce salon avec **' + session.bots.size + ' bot(s)**, au départ de la manche **' + session.startRound + '/' + ((session.game === 'vitrine' || session.game === 'cavale') ? gameRoundCount(session.game) : 1) + '**.\n**!playx next** avance le chrono ; **!playx stop** ferme le test.'
                        : '🎮 Les inscriptions restent ouvertes jusqu’à 10 minutes. Dès que le minimum est atteint, le départ est annoncé 5 minutes à l’avance; le lobby ferme au plus tard après 20 minutes.')
                )],
            components: []
        });
    } finally {
        menu.launching = false;
    }
}

const {normalizeArcadeEdit}=require('./arcade-attachments');
const ArcadeVisuals=require('./arcade-visuals');
const ArcadeRecovery=require('./arcade-recovery');
const sendArcadeVisual=(session,payload)=>ArcadeVisuals.sendVisual(session,payload);
async function editPlayMessage(session, message, payload) {
    if (!message) return null;
    try {
        const editPayload={...payload};delete editPayload.flags;
        const updated=await ArcadeVisuals.editVisual(session,message,editPayload,normalizeArcadeEdit);
        if(updated)replaceRestartRef315(session,message.id,updated);
        return updated;
    } catch (error) {
        if (error?.code===10003) {
            session.phase='closed';clearTimeout(session.timer);clearTimeout(session.botTimer);
            return null;
        }
        throw error;
    }
}

function controlId(session, action, ...rest) {
    return idFor(action, session.channel.id, ...rest);
}

function lateJoinButton(session) {
    if (session.test || !session.allowLate || ['lobby', 'continue', 'closed'].includes(session.phase) || session.state?.step === 'finished') return null;
    return button(controlId(session, 'join', session.lobbyId), 'Rejoindre ensuite', ButtonStyle.Secondary, '✋');
}

function arcadeRulesButton(session) {
    return button(controlId(session, 'arcadeRules', session.lobbyId, session.game), 'Règles', ButtonStyle.Secondary, '📖');
}

function withArcadeRules(session, rows = [], extra = null) {
    if (!GUIDES[session.game] || session.state?.step === 'finished' || rows.length >= 5) return rows;
    return [...rows, row(...(extra ? [extra] : []), arcadeRulesButton(session),button(controlId(session,'qolpanel',session.lobbyId),'Mon état',ButtonStyle.Secondary,'📊'))];
}

function withLateJoin(session, rows = []) {
    const btn = lateJoinButton(session);
    if (rows.length >= 5) return rows;
    if (session.state?.step === 'finished') return rows;
    return withArcadeRules(session, rows, btn);
}

function undercoverRulesButton(session) { return arcadeRulesButton(session); }

const ARCADE_RULE_GUIDES = {
    "vitrine": {
        "intro": "Complète une phrase et fais rire le groupe.",
        "format": "5 manches",
        "rhythm": "1 min 30 de sélection\n15 s par réponse",
        "chapters": [
            [
                "🃏 01 • Deck et réponse",
                "8 Personnages et 8 Items prêtés, sans Holo ni Full Art. Choisis 1 ou 2 cartes dans la catégorie imposée, puis valide. Les cartes jouées sont remplacées."
            ],
            [
                "🗳️ 02 • Notation",
                "Réponses anonymes, 15 s chacune (moins si tout le monde vote). Pas de vote sur sa réponse. Note modifiable jusqu’à la clôture.\n👍 J’aime **+50** • 😐 Meh **0**\n👎 Pas drôle **−50** • ❤️ J’adore ! **+100** (1 fois/manche)."
            ],
            [
                "🏆 03 • Victoire",
                "Les notes s’additionnent. Les auteur.rices sont révélé.e.s au bilan. Meilleur total après 5 manches = victoire. Moins de 2 réponses : manche passée."
            ]
        ],
        "footer": "RegaDex Arcade • Blanc Manger Caca"
    },
    "cavale": {
        "intro": "Reconnais une carte avant les autres.",
        "format": "8 cartes à deviner",
        "rhythm": "5 indices par carte\n30 s par indice",
        "chapters": [
            [
                "🔍 01 • Indices",
                "5 zooms successifs, un toutes les 30 s. Révélation après 2 min 30 maximum."
            ],
            [
                "💬 02 • Réponse",
                "Écris le nom dans le salon, sans commande. Plusieurs essais possibles ; petites fautes tolérées si le nom est identifiable."
            ],
            [
                "🏆 03 • Victoire",
                "Première bonne réponse : **1 point**. Sinon 0. Le nombre de cartes trouvées sur 8 détermine le podium ; les temps ne départagent pas les ex æquo."
            ]
        ],
        "footer": "RegaDex Arcade • Cartes Zoom"
    },
    "undercover": {
        "intro": "Repère l’autre équipe sans connaître ton propre rôle.",
        "format": "Manches jusqu’à élimination",
        "rhythm": "2 min par indice (+30 s)\n3 min pour voter",
        "chapters": [
            [
                "🃏 01 • Cartes secrètes",
                "Les civil.e.s ont la même carte ; les Undercover, une carte liée. 1 Undercover pour 3–5 personnes, puis +1 par tranche de 5. Consulte **Voir ma carte** en privé."
            ],
            [
                "💬 02 • Indices",
                "À ton tour, donne un mot inédit lié à ta carte, jamais son nom. Après 2 min + 30 s de rappel, l’absence d’indice entraîne l’élimination."
            ],
            [
                "🗳️ 03 • Vote",
                "Vote anonyme et modifiable : continuer ou désigner une autre personne. Si **au moins 50 %** choisissent de continuer, pas d’élimination. Sinon, seule une cible seule en tête avec au moins 50 % des voix possibles est éliminée. Égalité ou seuil non atteint : manche suivante. Rôle et carte révélés à l’élimination."
            ],
            [
                "🏆 04 • Finale",
                "Élimine toute l’équipe adverse. S’il reste un.e civil.e et un Undercover, les personnes éliminées votent pendant 1 min. Égalité : nouvel indice des finalistes puis nouveau vote."
            ]
        ],
        "footer": "RegaDex Arcade • Undercover"
    },
    "devine": {
        "intro": "Identifie la carte secrète grâce aux réponses du MJ.",
        "format": "1 carte secrète • 1 MJ",
        "rhythm": "90 s par tour\n3 à 5 questions par personne",
        "chapters": [
            [
                "🎛️ 01 • MJ",
                "30 s pour se porter volontaire. Cacabot tire au sort le ou la MJ, qui découvre la carte en privé."
            ],
            [
                "❓ 02 • Enquête",
                "À ton tour : question Oui/Non, proposition privée ou passage (pas deux fois de suite). Quota hors MJ : **1–2 personnes : 5 questions ; 3–4 : 4 ; 5+ : 3**. Seules les réponses Oui/Non consomment une question."
            ],
            [
                "⏳ 03 • Absences",
                "Le MJ a 1 min pour répondre ; sinon, vote d’arrêt (au moins 50 % des enquêteur.rices). Après 2 tours expirés, utilise **Reprendre ma place**."
            ],
            [
                "🏆 04 • Victoire",
                "Première bonne proposition = victoire. Quota épuisé : 1 min pour une ultime tentative privée par personne. Si personne ne trouve, carte révélée."
            ]
        ],
        "footer": "RegaDex Arcade • Devine-carte"
    },
    "classement": {
        "intro": "Convaincs le groupe avec ton top 4.",
        "format": "1 classement • 4 cartes",
        "rhythm": "2 min 30 de sélection\n15 s par présentation",
        "chapters": [
            [
                "📋 01 • Classement",
                "Même consigne et 4 cartes (Personnages ou Items) pour tout le monde. Classe-les en privé de la 1re à la 4e place, puis valide avant la fin du chrono."
            ],
            [
                "🎙️ 02 • Présentations",
                "Les tops validés sont révélés toutes les 15 s. Explique tes choix et réagis dans le salon."
            ],
            [
                "🗳️ 03 • Vote et victoire",
                "👍 D’accord **+50 pts** • 👎 Pas d’accord **−50 pts**. Pas de vote sur ton top ; tu peux modifier ta note jusqu’à la fin des présentations. Les notes reçues s’additionnent : meilleur score = victoire."
            ]
        ],
        "footer": "RegaDex Arcade • Classement impossible"
    },
    "fmk": {
        "intro": "Rapproche tes choix de ceux du groupe.",
        "format": "3 manches • 9 cartes",
        "rhythm": "4 min 30 de sélection\n5 min de discussion par trio",
        "chapters": [
            [
                "🃏 01 • Choix",
                "3 nouvelles cartes communes par manche. Attribue une carte à **Fuck**, **Marry** et **Kill**, puis valide. Justifications facultatives."
            ],
            [
                "💬 02 • Discussion",
                "Chaque trio est présenté 5 min maximum. **Voter pour continuer** passe au suivant si **plus de 50 %** votent (3 sur 4). Aucun effet sur les scores. Vote D’accord (+50) ou Pas d’accord (−50) pour le trio présenté ; un vote modifiable par présentation, pas sur soi."
            ],
            [
                "🤝 03 • Affinités",
                "Jusqu’à 100 pts par carte selon la proportion des autres trios validés ayant fait le même choix, arrondie au point. Exemple : 3 sur 5 = **60 pts**."
            ],
            [
                "✨ 04 • Bonus",
                "**Même longueur d’onde : +25** si un autre trio est identique.\n**Unanimité : +25/carte** si tout le monde fait ce choix.\n**Esprit collectif : +50** si tes 3 choix sont seuls en tête de leur catégorie.\nAu moins 2 trios validés pour marquer."
            ],
            [
                "🏆 05 • Victoire",
                "Total sur 3 manches (450 pts max/manche hors votes du public). Trio non validé : 0 pt. Ex æquo conservés."
            ]
        ],
        "footer": "RegaDex Arcade • FMK"
    }
};

const ARCADE_SHORT_RULES = {
    vitrine: '🃏 Choisis 1 ou 2 cartes pour compléter la phrase.\n🗳️ Note les réponses anonymes des autres.\n🏆 Accumule des points en 5 manches.',
    cavale: '🔍 Observe les indices zoomés.\n💬 Écris le nom de la carte dans le salon.\n🏆 Trouve la carte avant les autres, sur 8 cartes.',
    devine: '🎛️ Une personne volontaire obtient le rôle de MJ.\n❓ Pose des questions pour obtenir des réponses Oui ou Non.\n🎯 Devine sa carte secrète.',
    classement: '🃏 Découvre les quatre cartes communes.\n📋 Classe-les selon la consigne.\n🗳️ Vote sur les classements des autres.',
    fmk: '🃏 Trois manches, trois cartes communes à chaque fois.\n💖 Attribue Fuck, Marry et Kill.\n🤝 Marque des points d’affinité et des bonus.\n🏆 Le total détermine le podium.'
};

function arcadeShortRules(game) {
    return game === 'undercover' ? UNDERCOVER_LOBBY_GUIDE : ARCADE_SHORT_RULES[game];
}

function arcadeRulesEmbed(game) {
    const guide=ARCADE_RULE_GUIDES[game];
    const [name,,icon]=GUIDES[game];
    return embed(icon+' '+name+' • Règles du jeu',gameColor(game))
        .setAuthor({name:'RegaDex Arcade • Guide officiel'})
        .setDescription('**🎯 OBJECTIF**\n'+guide.intro+'\n\n'+SEP)
        .addFields(
            {name:'👥 Groupe',value:'**'+MIN_PLAYERS[game]+' joueur.euses minimum**',inline:true},
            {name:'🎮 Format',value:guide.format,inline:true},
            {name:'⏱️ Chronos',value:guide.rhythm,inline:true},
            ...guide.chapters.map(([name,value],i)=>({name:(i===0?SEP+'\n':'')+name,value:value+'\n\u200b',inline:false})),
            {name:'🎁 Récompenses RegaDex',value:arcadeRewardText315(game)+'\n*Rôle Collectionneur.euse et participation réelle requis. Aucun gain en test.*',inline:false}
        )
        .setFooter({text:guide.footer});
}

function undercoverRulesEmbed() { return arcadeRulesEmbed('undercover'); }

const UNDERCOVER_LOBBY_GUIDE = '🃏 Découvre secrètement ta carte.\n💬 Donne un indice à chaque manche.\n🔍 Repère les joueur.euses suspect.e.s.\n🗳️ Vote pour éliminer ou continuer.\n\n*Attention : personne ne connaît son propre rôle !*';

function sessionButtons(session, joinLabel = 'Rejoindre') {
    const rules = [arcadeRulesButton(session)];
    const notify=()=>button('dailygames:open-arcade-notifications','Notifications',ButtonStyle.Secondary,'🔔');
    const quick=()=>row(button(controlId(session,'quickStart',session.lobbyId),'Départ 30 s ('+[...(session.quickVotes315||[])].filter(id=>session.players.has(id)).length+'/'+Math.ceil(session.players.size/2)+')',ButtonStyle.Success,'⏩').setDisabled(session.players.size<MIN_PLAYERS[session.game]||Boolean(session.quickAccepted315)),notify());
    if (session.phase === 'lobby') {
        if (session.scheduled) return [row(
            button(controlId(session, 'join', session.lobbyId), joinLabel, ButtonStyle.Success, '🙋'),
            button(controlId(session, 'quit', session.lobbyId), 'Me retirer', ButtonStyle.Secondary, '🚪'), ...rules
        ),quick()];
        return [
            row(
                button(controlId(session, 'join', session.lobbyId), joinLabel, ButtonStyle.Success, '🙋').setDisabled(session.test),
                button(controlId(session, 'quit', session.lobbyId), 'Quitter', ButtonStyle.Secondary, '🚪').setDisabled(session.test), ...rules
            ),
            row(
                button(controlId(session, 'late', session.lobbyId), 'Arrivées : ' + (session.allowLate ? 'ON' : 'OFF'), ButtonStyle.Secondary, '🔓').setDisabled(session.test),
                button(controlId(session, 'settings', session.lobbyId), 'Paramètres', ButtonStyle.Secondary, '⚙️'),
                button(controlId(session, 'cancel', session.lobbyId), 'Annuler', ButtonStyle.Danger, '✖️')
            ),
            ...(!session.test?[quick()]:[]),
            ...(session.forced && !session.scheduled ? [row(button(controlId(session, 'forceStart', session.lobbyId, session.runId), 'Démarrer maintenant (Epsys)', ButtonStyle.Primary, '⏩').setDisabled(session.players.size < MIN_PLAYERS[session.game]))] : [])
        ];
    }
    if (session.scheduled) return rules.length ? [row(...rules)] : [];
    return [row(
        button(controlId(session, 'join', session.lobbyId), joinLabel, ButtonStyle.Primary, '🙋').setDisabled(session.test || !session.allowLate),
        button(controlId(session, 'quit', session.lobbyId), 'Quitter', ButtonStyle.Secondary, '🚪').setDisabled(session.test),
        button(controlId(session, 'settings', session.lobbyId), 'Paramètres', ButtonStyle.Secondary, '⚙️'),
        button(controlId(session, 'cancel', session.lobbyId), 'Annuler', ButtonStyle.Danger, '✖️'), ...rules
    )];
}

async function lobbyVisual315(session, payload){
    try{
        return await ArcadeVisuals.retryRender(()=>renderLobbyVisual315(session,payload),p=>Array.isArray(p?.files)&&p.files.some(f=>f.name==='arcade-lobby-members.png'&&Buffer.isBuffer(f.attachment)&&f.attachment.length>0));
    }catch(error){console.warn('[PLAY] Lobby visuel :',error?.message||error);return payload;}
}
async function renderLobbyVisual315(session,payload){
    {
        const players=[...session.players.values()],shown=players.slice(0,100),W=1200,cols=8,H=160+Math.max(1,Math.ceil(shown.length/cols))*112;
        const signature=JSON.stringify([players.length,...shown.map(p=>[p.id,p.name,p.avatar||null])]);
        let image=session.lobbyRosterCache315?.signature===signature&&session.lobbyRosterCache315.until>Date.now()?session.lobbyRosterCache315.image:null;
        if(!image){
            const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
            try{
                cavaleArcadeBackground(ctx,W,H,'#FFD700',{minimal:true});
                drawGlassCard(ctx,18,18,W-36,H-36,{radius:22,fill:'rgba(12,14,30,.76)',border:'#FFD700',lineWidth:2});
                cavaleText(ctx,'LOBBY • '+players.length+' PARTICIPANT.E.S',W/2,54,30,'#FFD700',W-100,true);
                const avatars=await Promise.all(shown.map(loadAvatar));
                for(let i=0;i<shown.length;i++){
                    const start=Math.floor(i/cols)*cols,n=Math.min(cols,shown.length-start),x=W/2+(i-start-(n-1)/2)*140,y=130+Math.floor(i/cols)*112;
                    drawAvatar(ctx,avatars[i],shown[i],x,y,34,'#FFD700');
                    cavaleText(ctx,shown[i].name,x,y+49,14,'#FFFFFF',132);
                }
                if(!shown.length)cavaleText(ctx,'EN ATTENTE DES INSCRIPTIONS',W/2,150,22,'#C3BAD7',W-100);
                if(players.length>shown.length)cavaleText(ctx,'+'+(players.length-shown.length)+' AUTRES MEMBRES',W/2,H-25,14,'#FFFFFF',W-100);
                image=exportPng(canvas);
                if(!Buffer.isBuffer(image)||!image.length)throw Error('Canvas lobby vide');
                session.lobbyRosterCache315={signature,image,until:shown.some((p,i)=>p.avatar&&!avatars[i])?Date.now()+30_000:Infinity};
            }finally{canvas.width=canvas.height=0;}
        }
        const name='arcade-lobby-members.png';
        const file=new AttachmentBuilder(image,{name,description:cut('Participants : '+(shown.map(p=>p.name).join(', ')||'aucune inscription'),1024)});
        const panel=new EmbedBuilder().setColor(0xFFD700).setImage('attachment://'+name);
        // Keep the readable full list for a render failure / text-only fallback.
        // When the roster is present, avoid showing every name twice.
        const first=payload.embeds[0];
        if(players.length&&players.length<=100&&typeof first?.spliceFields==='function'){
            first.spliceFields(0,1,{name:'👥 Participant.e.s ('+players.length+')',value:'Liste dans le visuel ci-dessous.',inline:true});
        }
        return {...payload,embeds:[...payload.embeds,panel],files:[...(payload.files||[]),file],attachments:[]};
    }
}
function lobbyPayload(session, joined = [], textOnly = false) {
    const [name, desc, icon] = GUIDES[session.game];
    const minP = MIN_PLAYERS[session.game];
    const isUndercover = session.game === 'undercover';
    const isPublic = isScheduledPublic(session);
    const totalRounds = (session.game === 'vitrine' || session.game === 'cavale') ? gameRoundCount(session.game) : 1;
    const chosenRound = Math.min(totalRounds, Math.max(1, session.startRound || 1));
    const hasRounds = totalRounds > 1;
    const hostPlayer = session.people.get(session.host);
    const list = [...session.players.values()].map(player => '• **' + escapeText(player.name) + '**' + (player.id === session.host ? ' 👑' : '')).join('\n') || '*Aucune inscription*';
    const timing = session.test
        ? '🧪 **Lancement automatique du test**'
        : session.lobbyCountdownStarted
            ? '⏳ **Départ automatique :** ' + expiry(session.deadline) + ' • Les inscriptions restent ouvertes jusque-là.'
            : isPublic ? '📝 **Inscriptions ouvertes :** jusqu’à ' + expiry(session.lobbyHardDeadline) + '. Le compte à rebours commence dès que le minimum est atteint.'
            : Date.now() < session.signupDeadline
                ? '📝 **Inscriptions ouvertes :** jusqu’à ' + expiry(session.signupDeadline) + '. Si le minimum n’est pas atteint, elles restent ouvertes jusqu’à ' + expiry(session.lobbyHardDeadline) + '.'
                : '📝 **Minimum pas encore atteint :** les inscriptions sont prolongées jusqu’à ' + expiry(session.lobbyHardDeadline) + '.';
    const page = embed(icon + ' ' + name + ' • Inscriptions', gameColor(session.game))
        .setAuthor({
            name: session.scheduled ? (session.special315?'RegaDex Arcade • Soirée exceptionnelle':'RegaDex Arcade • Session publique quotidienne') :
                (session.test ? 'RegaDex Arcade • Test de ' : 'RegaDex Arcade • Salon de ') + (hostPlayer?.name || 'l’hôte'),
            iconURL: hostPlayer?.avatar || undefined
        })
        .setDescription(timing +
            (session.forced && !session.scheduled ? '\n⏩ Epsys peut démarrer immédiatement dès que le minimum est atteint.' : ''))
        .addFields(
            { name: '👥 Participant.e.s (' + session.players.size + ')', value: cut(list, 1024), inline: true },
            {
                name: '⚙️ Paramètres',
                value:
                    '• **Accès :** ' + (session.test ? '🧪 Mode test (' + session.bots.size + ' bots' + (hasRounds ? ' • Manche ' + chosenRound + '/' + totalRounds : '') + ')' : session.invited ? '🎟️ Sur invitation' : '🌐 Ouvert') + '\n' +
                    '• **Minimum :** `' + minP + '` joueur.euse.s\n' +
                    (isUndercover ? '• **Undercover :** `' + (session.players.size >= minP ? undercoverRoleCount(session.players.size) : '—') + '`\n' : '') +
                    '• **Arrivées en cours :** ' + (session.allowLate ? '✅ Ouvertes' : '🔒 Fermées'),
                inline: true
            }
        )
        .setFooter({ text: 'RegaDex Arcade • ' + name });
    if (!session.test) page.addFields({ name: '⏳ Départ', value: isPublic ? '5 min maximum après avoir atteint le minimum. Les inscriptions ferment à '+sessionEndLabel315(session)+'.' : '5 min maximum après avoir atteint le minimum. Fermeture du lobby au plus tard après 20 min.', inline: false });
    page.addFields({name:'🎁 Récompenses RegaDex',value:session.test?'🧪 Partie de test : aucune récompense.':session.privateForceOwner315?'Partie privée sans récompenses.':arcadeRewardText315(session.game),inline:false});
    const art = textOnly ? {} : arcadeLobbyArt315(page,session.game);
    if(!art.files)page.addFields({name:'📘 Comment jouer',value:arcadeShortRules(session.game),inline:false});
    const realJoined = joined.filter(id => !session.bots.has(id));
    if (realJoined.length && !session.test) {
        return {
            content: '🔔 Nouvelle session ! ' + realJoined.map(id => playerRef(session, id)).join(' ') + ' rejoint la partie !',
            embeds: [page], ...art,
            components: sessionButtons(session),
            allowedMentions: { parse: [], users: realJoined }
        };
    }
    return silent({ embeds: [page], ...art, components: sessionButtons(session) });
}

async function publishLobby315(session,joined=[],message=null){
    const publish=async(textOnly)=>{
        const payload=textOnly?lobbyPayload(session,joined,true):await lobbyVisual315(session,lobbyPayload(session,joined));
        if(message&&!message.missing315)return editPlayMessage(session,message,{...payload,attachments:[]});
        delete payload.attachments;
        return sendArcadeVisual(session,payload);
    };
    try{return await publish(false);}
    catch(error){
        if(error?.code!=='ARCADE_VISUAL_INVALID')throw error;
        console.warn('[PLAY] Lobby : visuel indisponible, inscriptions maintenues.');
        return publish(true);
    }
}
async function openLobby(session) {
    if (!publicWindowOpen(session)) return closeSession(session, publicClosedReason315(session));
    clearTimeout(session.lobbyReminderTimer);
    if (isScheduledPublic(session)) { session.allowLate = session.game !== 'undercover'; session.optedOut.clear(); }
    clearTimeout(session.curfewTimer);
    session.curfewTimer = null;
    if (session.lobby) await editPlayMessage(session, session.lobby, { components: [] });
    if (session.lobbyId) session.startRound = 1;
    session.roundStarted = false;session.resultPublished315=false;session.resumeTimer315=null;
    for(const key of ['results','qolRewards','fmkResults','fmkScoreResults','rankingRecaps','rewardJobs315']){const map=session[key];if(map instanceof Map)while(map.size>8)map.delete(map.keys().next().value);}
    session.privatePanels315=new Map();session.bmcDraftDeckImages?.clear();session.bmcInteractions?.clear();session.bmcRedrawn315=new Set();session.bmcDecks=new Map();session.bmcSeen=new Map();session.bmcDealt=new Set();session.bmcWarned=new Set();
    const joined = promotePending(session);
    session.phase = 'lobby';
    session.lobby=null;session.lobbyRosterCache315=null;
    session.board = null; session.state = null; session.ballot = null;
    session.lobbyId = (session.lobbyId || (Date.now()*1000+randomInt(1000))) + 1; session.round = 0;
    session.participants315=new Set();
    session.rewardActivity315=new Set();
    session.ratedAnswers315=new Set();
    session.scores = new Map(); session.loveUsed = new Set(); session.best = [];
    session.prompts = arcadeFresh315(session,'vitrine:prompts',shuffled(PROMPTS)); session.usedPrompts = new Set();
    const openedAt = Date.now();
    session.lobbyOpenedAt = openedAt;
    session.lobbyHardDeadline = isScheduledPublic(session) ? publicCutoff(session) : openedAt + LOBBY_MAX_MS;
    session.signupDeadline = isScheduledPublic(session) ? session.lobbyHardDeadline : openedAt + JOIN_MS;
    session.lobbyCountdownStarted = false;
    session.quickVotes315=new Set();session.quickAccepted315=false;session.lastSessionNotice315=false;
    session.deadline = session.test ? openedAt + 1_000 : session.signupDeadline;
    session.lobby = await publishLobby315(session,joined);
    void notifyPlaySubscribers(session);
    if (session.test) {
        phaseTimer(session, Math.max(1, session.deadline - Date.now()), () => startSelectedGame(session),'startSelected');
        return;
    }
    phaseTimer(session, Math.max(1, session.deadline - Date.now()), () => checkLobbyDeadline(session),'lobbyDeadline');
    await maybeStartLobbyCountdown(session);
}
function lobbyCountdownDuration(session, now = Date.now()) {
    return Math.max(0, Math.min(LOBBY_START_COUNTDOWN_MS, session.lobbyHardDeadline - now));
}

function armLobbyReminder(session) {
    clearTimeout(session.lobbyReminderTimer);
    const delay = session.deadline - Date.now() - 60_000, revision = session.timerRevision;
    if (!isScheduledPublic(session) || delay <= 0) return;
    session.lobbyReminderTimer = setTimeout(() => {
        void enqueue(session, async () => {
            if (session.phase !== 'lobby' || session.timerRevision !== revision || !session.lobbyCountdownStarted || session.stopVoteActive) return;
            const ids = [...session.players.keys()].filter(id => !session.bots.has(id));
            for (let i = 0; i < ids.length; i += 50) {
                const users = ids.slice(i, i + 50);
                await sendArcadeVisual(session,{content: '⏰ La partie commence dans une minute ! ' + users.map(id => '<@' + id + '>').join(' '), allowedMentions: {parse: [], users}}).catch(() => {});
            }
        }).catch(error => console.warn('[PLAY] Rappel lobby :', error));
    }, delay);
    session.lobbyReminderTimer.unref?.();
}

async function maybeStartLobbyCountdown(session) {
    if (session.phase !== 'lobby' || session.test) return false;
    const enoughPlayers = session.players.size >= MIN_PLAYERS[session.game];
    if (session.lobbyCountdownStarted && !enoughPlayers) {
        session.lobbyCountdownStarted = false;session.quickAccepted315=false;session.quickVotes315=new Set();
        clearTimeout(session.lobbyReminderTimer);
        const nextDeadline = Date.now() < session.signupDeadline ? session.signupDeadline : session.lobbyHardDeadline;
        if (nextDeadline <= Date.now()) {await checkLobbyDeadline(session);return true;}
        phaseTimer(session, nextDeadline - Date.now(), () => checkLobbyDeadline(session),'lobbyDeadline');
        await updateLobby(session);
        return true;
    }
    if (session.lobbyCountdownStarted || !enoughPlayers) return false;
    session.lobbyCountdownStarted = true;
    const ms = lobbyCountdownDuration(session);
    if (ms <= 0) {await prepareGameStart(session);return true;}
    phaseTimer(session, ms, () => prepareGameStart(session),'lobbyStart');
    armLobbyReminder(session);
    await updateLobby(session);
    await sendArcadeVisual(session,silent({ content: '⏳ Le minimum de participant.e.s est atteint. **Départ ' + expiry(session.deadline) + '** ; les inscriptions restent ouvertes jusque-là.' })).catch(() => {});
    return true;
}

async function checkLobbyDeadline(session) {
    if (session.phase !== 'lobby') return;
    if(isScheduledPublic(session)&&!publicWindowOpen(session))return closeSession(session,publicClosedReason315(session));
    if (session.players.size >= MIN_PLAYERS[session.game]) {
        if (Date.now() >= session.lobbyHardDeadline || session.lobbyCountdownStarted) return prepareGameStart(session);
        return maybeStartLobbyCountdown(session);
    }
    if (Date.now() >= session.lobbyHardDeadline) {
        return closeSession(session, isScheduledPublic(session) ? publicClosedReason315(session) : 'Le lobby est fermé : le nombre minimum de participant.e.s n’a pas été atteint en 20 minutes.');
    }
    phaseTimer(session, Math.max(1, session.lobbyHardDeadline - Date.now()), () => checkLobbyDeadline(session),'lobbyDeadline');
    await updateLobby(session);
}

async function forceLobbyStart(interaction, session, parts) {
    if (interaction.user.id !== PLAY_TEST_OWNER_ID)
        return privateResponse(interaction, 'Ce bouton est réservé à Epsys.');
    if (!session.forced || session.scheduled || session.phase !== 'lobby' ||
        Number(parts[0]) !== session.lobbyId || parts[1] !== session.runId ||
        interaction.message?.id !== session.lobby?.id)
        return privateResponse(interaction, 'Ce bouton de démarrage a expiré.');
    if (session.stopVoteActive)
        return privateResponse(interaction, 'La partie est en pause.');
    if (session.players.size < MIN_PLAYERS[session.game])
        return privateResponse(interaction, 'Il faut encore ' + (MIN_PLAYERS[session.game] - session.players.size) + ' participant.e.s.');
    await interaction.deferUpdate();
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    session.timerRevision = (session.timerRevision || 0) + 1;
    session.advancePhase = null;
    return prepareGameStart(session);
}

async function prepareGameStart(session) {
    if (session.phase !== 'lobby') return;
    if(isScheduledPublic(session)&&!publicWindowOpen(session))return closeSession(session,publicClosedReason315(session));
    if (session.players.size < MIN_PLAYERS[session.game]) {
        if (Date.now() >= session.lobbyHardDeadline) return checkLobbyDeadline(session);
        return maybeStartLobbyCountdown(session);
    }
    clearTimeout(session.lobbyReminderTimer);
    session.phase = 'starting';
    await editPlayMessage(session, session.lobby, { components: [] });
    const ids = session.test ? [] : [...session.players.keys()].filter(id => !session.bots.has(id));
    for (let i = 0; i < ids.length; i += 50) {
        const mentions = ids.slice(i, i + 50);
        await sendArcadeVisual(session,{
            content: '🎮 La session commence maintenant. ' + mentions.map(id => '<@' + id + '>').join(' '),
            allowedMentions: { parse: [], users: mentions }
        });
    }
    await startSelectedGame(session);
}

async function updateLobby(session) {
    if (session.phase === 'lobby') {
        const updated = await publishLobby315(session,[],session.lobby);
        if (updated) session.lobby = updated;
    } else if (session.phase !== 'closed') {
        const [name, , icon] = GUIDES[session.game];
        const page = embed(icon + ' ' + name + ' • Partie en cours', gameColor(session.game))
            .setDescription(
                '**' + session.players.size + '** joueur.euse.s en lice • ' +
                (session.test ? 'Mode test en cours.' : session.allowLate ? 'Les arrivées rejoignent dès la manche/partie suivante.' : 'Les arrivées en cours sont fermées.')
            )
            .addFields({ name: '📘 Rappel des règles', value: arcadeShortRules(session.game), inline: false });
        const updated = await editPlayMessage(session, session.lobby, {
            embeds: [page], ...arcadeLobbyArt315(page,session.game),
            components: sessionButtons(session, 'Rejoindre ensuite')
        });
        if (updated) session.lobby = updated;
    }
}

function drawWrappedLemonMilk(ctx, value, centerX, centerY, maxW, maxH, baseSize = 42, minSize = 20, color = '#f4f7fb') {
    const words = cleanCanvasText(value).split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const makeLines = fontSize => {
        ctx.font = 'bold ' + fontSize + 'px "LemonMilk", "Sans"';
        const lines = [];
        let line = '';
        for (const word of words) {
            const candidate = line ? line + ' ' + word : word;
            if (line && ctx.measureText(candidate).width > maxW) { lines.push(line); line = word; }
            else line = candidate;
        }
        if (line) lines.push(line);
        return lines;
    };
    let fontSize = baseSize;
    let lines = makeLines(fontSize);
    while (fontSize > minSize && lines.length * fontSize * 1.28 > maxH) { fontSize--; lines = makeLines(fontSize); }
    ctx.save();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + fontSize + 'px "LemonMilk", "Sans"';
    const lineHeight = fontSize * 1.28;
    const startY = centerY - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => ctx.fillText(line, centerX, startY + index * lineHeight, maxW));
    ctx.restore();
}

// Conserve exactement les accords du moteur grammatical et colore seulement les noms.
// Les mots traversant deux segments (par ex. une apostrophe) restent insécables.
function bmcPhraseSegments(phrase, cards) {
    return BmcGrammar.completePhrase(phrase, cards, BMC_PROMPT_DECKS.get(phrase), true)
        .map(seg => ({ text: seg.text, color: seg.cardIndex === undefined ? '#f4f7fb' : cardTheme(cards[seg.cardIndex]).hex }));
}

function drawBmcPhrase(ctx, segments, cx, cy, maxW, maxH, baseSize, minSize) {
    const words = [];
    let word = [];
    for (const segment of segments) {
        for (const part of cleanCanvasRaw(segment.text).split(/(\s+)/)) {
            if (!part) continue;
            if (/^\s+$/.test(part)) { if (word.length) words.push(word); word = []; }
            else word.push({ text: part, color: segment.color });
        }
    }
    if (word.length) words.push(word);
    if (!words.length) return;
    ctx.save();
    const layout = size => {
        ctx.font = 'bold ' + size + 'px "LemonMilk", "Sans"';
        const space = ctx.measureText(' ').width;
        const lines = [];
        let current = [], width = 0;
        for (const parts of words) {
            const w = parts.reduce((sum, part) => sum + ctx.measureText(part.text).width, 0);
            if (current.length && width + space + w > maxW) {
                lines.push({ words: current, width }); current = []; width = 0;
            }
            if (current.length) width += space;
            current.push({ parts, width: w }); width += w;
        }
        if (current.length) lines.push({ words: current, width });
        return { lines, space };
    };
    let size = baseSize, arranged = layout(size);
    while (size > minSize && (arranged.lines.length * size * 1.28 > maxH || arranged.lines.some(l => l.width > maxW))) arranged = layout(--size);
    const lineH = size * 1.28, scaleY = Math.min(1, maxH / (arranged.lines.length * lineH));
    ctx.translate(cx, cy); ctx.scale(1, scaleY);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    arranged.lines.forEach((line, i) => {
        ctx.save();
        ctx.scale(Math.min(1, maxW / Math.max(1, line.width)), 1);
        let x = -line.width / 2;
        const y = (i - (arranged.lines.length - 1) / 2) * lineH;
        for (const item of line.words) {
            for (const part of item.parts) {
                ctx.fillStyle = part.color; ctx.fillText(part.text, x, y);
                x += ctx.measureText(part.text).width;
            }
            x += arranged.space;
        }
        ctx.restore();
    });
    ctx.restore();
}

async function phraseCanvas(value, cards = null) {
    const width = 1200;
    const height = 420;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    await stage(ctx, width, height, { accent: '#00bcd4', noCornerStars: true });
    drawGlassCard(ctx, 36, 30, width - 72, height - 60, {
        radius: ARCADE_CORNER_RADIUS,
        fill: 'rgba(13, 12, 24, 0.84)',
        border: 'rgba(0, 188, 212, 0.55)',
        lineWidth: 2.5
    });
    if (cards) drawBmcPhrase(ctx, bmcPhraseSegments(value, cards), width / 2, height / 2, width - 150, height - 112, 46, 22);
    else drawWrappedLemonMilk(ctx, value, width / 2, height / 2, width - 150, height - 112, 46, 22);
    return exportPng(canvas);
}


const BMC_CATEGORIES = ['Personnages', 'Items'];

function bmcSeenSet(session, id) {
    if (!session.bmcSeen.has(id)) session.bmcSeen.set(id, new Set());
    return session.bmcSeen.get(id);
}

// Cartes FNAF du Set 2, variantes comprises (Bon de Walten Files exclu).
const ARCADE_FNAF_IDS315=new Set(['1','2','3','4','5','44','45','55','56','95','111','135','154','155','175','176','183','184','Ø7','Ø8'].map(n=>'2-'+n));
function arcadeFnaf315(card){return ARCADE_FNAF_IDS315.has(card?.id);}
function arcadeWeightedFnaf315(items,isFnaf){
    const total=items.reduce((sum,item)=>sum+(isFnaf(item)?1:4),0);
    if(!total)return undefined;
    let roll=randomInt(total);
    for(const item of items){roll-=isFnaf(item)?1:4;if(roll<0)return item;}
}
async function drawBmcCard(session, id, category) {
    const hand=session.bmcDecks.get(id);
    const capReached=Object.values(hand||{}).flat().filter(arcadeFnaf315).length>=2;
    const pool = playCatalog(session).filter(card => card.category === category && card.rarity !== 'Full Art' && card.rarity !== 'Négative' && (!capReached||!arcadeFnaf315(card)));
    const seen = bmcSeenSet(session, id);
    let available = pool.filter(card => !seen.has(card.id) && !session.bmcDealt.has(card.id));
    if (!available.length) {
        if (!session.bmcWarned.has(category)) {
            session.bmcWarned.add(category);
            await sendArcadeVisual(session,silent({ content: '⚠️ Le stock de cartes **' + category + '** est épuisé. Cacabot peut désormais distribuer des cartes déjà apparues à d’autres joueur.euses; personne ne recevra deux fois la même carte pendant cette session.' })).catch(() => {});
        }
        available = pool.filter(card => !seen.has(card.id));
    }
    const card = arcadeFresh315(session,'vitrine:cards',shuffled(available),c=>c.id)[0];
    if (!card) return null;
    arcadeRemember315(session,'vitrine:cards',[card],c=>c.id);
    seen.add(card.id);
    session.bmcDealt.add(card.id);
    return card;
}

async function ensureBmcDecks(session, ids) {
    for (const id of ids) {
        if (!session.bmcDecks.has(id)) session.bmcDecks.set(id, { Personnages: [], Items: [] });
        const hand = session.bmcDecks.get(id);
        bmcSeenSet(session, id);
        for (const category of BMC_CATEGORIES) {
            while (hand[category].length < BMC_DECK_SIZE) {
                const card = await drawBmcCard(session, id, category);
                if (!card) break;
                hand[category].push(card);
            }
        }
    }
}

// Une seule catégorie pour toute la manche, y compris les phrases à deux trous.
function chooseBmcPromptCategory(prompt) {
    const deck = BMC_PROMPT_DECKS.get(prompt)?.deck;
    if (BMC_CATEGORIES.includes(deck)) return deck;
    return deck === 'both' ? BMC_CATEGORIES[randomInt(2)] : null;
}

function bmcPromptCategories(session, prompt = session?.prompt) {
    const deck = BMC_PROMPT_DECKS.get(prompt)?.deck;
    if (BMC_CATEGORIES.includes(deck)) return [deck];
    const selected = session?.bmcRoundCategory;
    return deck === 'both' && prompt === session?.prompt && BMC_CATEGORIES.includes(selected) ? [selected] : [];
}

function bmcCardsForPrompt(session, id, prompt = session.prompt) {
    const hand = session.bmcDecks?.get(id);
    return bmcPromptCategories(session, prompt).flatMap(category => hand?.[category] || []);
}

function bmcDeckCategories(session, newCards = []) {
    return bmcPromptCategories(session);
}

function bmcDeckLayout(categories,scale=1){
    const panelW=576,gap=28,margin=30;
    return {panelW,gap,margin,scale,width:Math.ceil((margin*2+categories.length*panelW+(categories.length-1)*gap)*scale),height:Math.ceil(510*scale)};
}

// Même géométrie pour les illustrations et les textes, sans agrandir de texte rasterisé.
async function drawBmcDeckPanels(ctx,session,id,newCards,categories,layout,{images=true,labels=true,offsetX=0,offsetY=0}={}){
    const {panelW,gap,margin,scale}=layout;
    const px=x=>offsetX+x*scale,py=y=>offsetY+y*scale;
    const sz=n=>n*scale,font=n=>Math.max(1,Math.round(sz(n)));
    const hand=session.bmcDecks?.get(id);
    const newIds=new Set(newCards.map(card=>card.id));
    for(const [categoryIndex,category] of categories.entries()){
        const cards=hand?.[category]||[];
        const baseX=margin+categoryIndex*(panelW+gap);
        if(labels){
            drawGlassCard(ctx,px(baseX),py(22),sz(panelW),sz(42),{radius: ARCADE_CORNER_RADIUS,fill:'rgba(12, 15, 26, 0.88)',border:'#9b59b6'});
            ctx.fillStyle='#fff';
            ctx.font='bold '+font(22)+'px "LemonMilk", "Sans"';
            ctx.textAlign='center';ctx.textBaseline='middle';
            ctx.fillText(category.toUpperCase()+' · '+cards.length+'/'+BMC_DECK_SIZE,px(baseX+panelW/2),py(43));
            if(!cards.length){
                drawWrappedLemonMilk(ctx,'Aucune carte restante',px(baseX+panelW/2),py(255),sz(panelW-40),sz(50),font(20),font(14));
            }
        }
        const cellW=panelW/4,cardW=120,cardH=168;
        for(const [index,card] of cards.entries()){
            const col=index%4,rowIndex=Math.floor(index/4);
            const rowCount=Math.min(4,cards.length-rowIndex*4);
            const centerX=baseX+(panelW-rowCount*cellW)/2+(col+.5)*cellW;
            const y=74+rowIndex*215,isNew=newIds.has(card.id),theme=cardTheme(card);
            if(images){
                await drawCard(ctx,card,px(centerX-cardW/2),py(y),sz(cardW),sz(cardH),{
                    glow:isNew?'rgba(255,255,255,0.98)':theme.glow,
                    border:isNew?'#FFFFFF':theme.hex,radius: ARCADE_CORNER_RADIUS,
                    placeholderLabel:labels
                });
            }
            if(labels){
                drawWrappedLemonMilk(ctx,card.name,px(centerX),py(y+cardH+17),sz(cellW-10),sz(32),font(14),font(10),theme.hex);
                if(isNew){
                    ctx.fillStyle='#FFFFFF';ctx.font='bold '+font(10)+'px "LemonMilk", "Sans"';
                    ctx.textAlign='center';ctx.textBaseline='middle';
                    ctx.fillText('NOUVELLE CARTE',px(centerX),py(y+cardH+42),sz(cellW-12));
                }
            }
        }
    }
}

async function bmcDeckCanvas(session,id,newCards=[],categories=bmcDeckCategories(session,newCards),transparent=false){
    const layout=bmcDeckLayout(categories);
    const canvas=createCanvas(layout.width,layout.height),ctx=canvas.getContext('2d');
    if(!transparent)await stage(ctx,layout.width,layout.height,{accent:'#9b59b6',noCornerStars:true});
    await drawBmcDeckPanels(ctx,session,id,newCards,categories,layout);
    return exportPng(canvas);
}

async function bmcDeckPayload(session, id, newCards = []) {
    const categories = bmcDeckCategories(session, newCards);
    if (!categories.length) return { embeds: [embed('🃏 Ton deck · Blanc Manger Caca', gameColor('vitrine')).setDescription('La catégorie de la prochaine manche n’est pas encore définie.')], components: [] };
    const image = await bmcDeckCanvas(session, id, newCards, categories);
    const scope = categories.length === 1 ? ' · ' + categories[0] : '';
    const description = newCards.length
        ? 'Tes nouvelles cartes sont signalées par une lueur blanche. Les cartes jouées quittent ton deck.'
        : categories.length === 1
            ? 'Voici ton deck **' + categories[0] + '**, adapté à la phrase de cette manche.'
            : 'Aucune catégorie de manche disponible pour le moment.';
    const page = embed('🃏 Ton deck' + scope + ' · Blanc Manger Caca', gameColor('vitrine'))
        .setDescription(description)
        .setImage('attachment://deck.png')
        .setFooter({ text: '8 ' + categories[0] + ' au départ' });
    return { embeds: [page], files: [new AttachmentBuilder(image, { name: 'deck.png' })], components: [] };
}

async function replenishBmcDecks(session) {
    for (const id of session.players.keys()) {
        const answer = session.answers.get(id);
        const counts = new Map();
        for (const card of answer?.cards || []) counts.set(card.category, (counts.get(card.category) || 0) + 1);
        const hand = session.bmcDecks.get(id);
        for (const [category, count] of counts) {
            for (let i = 0; i < count; i++) {
                const card = await drawBmcCard(session, id, category);
                if (card) hand[category].push(card);
            }
        }
    }
}

async function pickPayload(session, joined = []) {
    const done = session.answers.size;
    const total = session.roundPlayers.size;
    const statusLines = [...session.roundPlayers].map(uid => {
        const pName = escapeText(session.people.get(uid)?.name || 'Membre');
        return (session.answers.has(uid) ? '✅ ' : '⏳ ') + pName;
    }).join('  •  ');
    const phraseImage = await ArcadeVisuals.retryRender(()=>phraseCanvas(session.prompt)).catch(error=>{console.warn('[PLAY] Phrase BMC :',error);return null;});

    const botAvatar = serverAvatarURL(session.channel.guild?.members.me||session.channel.client.user,{ extension: 'png', size: 64 });
    const page = embed('🎭 Manche ' + session.round + '/' + ROUND_COUNT + ' · À vous de jouer', gameColor('vitrine'))
        .setAuthor({
            name: 'REGADEX ARCADE  •  BLANC MANGER CACA',
            iconURL: botAvatar || undefined
        })
        .setDescription(
            '## ✍️ La phrase à compléter\n' +
            (phraseImage?'La phrase est affichée dans le visuel ci-dessous. ':'**'+escapeText(session.prompt)+'**\n\n')+'Choisis tes cartes dans le classeur : ' +
            '**' + session.holes + '** carte' + (session.holes > 1 ? 's' : '') +
            ' à placer pour composer ta réponse.\n' +
            '🗂️ **Cartes autorisées :** ' + bmcPromptCategories(session).join(' et ') + '\n' +
            '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n' +
            '📥 **Réponses reçues**\n' + progressBar(done, total, 14) + '  **' + done + '/' + total + '**' +
            '   ·   ⏳ **' + expiry(session.deadline) + '**'
        )
        .addFields({
            name: '👥 Joueur.euses de cette manche',
            value: cut(statusLines || '*Personne*', 900),
            inline: false
        })
        .setFooter({
            text: 'Réponse anonyme jusqu’au vote  •  Tes boutons apparaissent en privé  •  Manche ' +
                session.round + ' sur ' + ROUND_COUNT
        });

    if(phraseImage)page.setImage('attachment://phrase.png');
    const components = withLateJoin(session, [
        row(button(controlId(session, 'pick', session.lobbyId, session.round), 'Choisir ma réponse', ButtonStyle.Primary, '🃏'))
    ]);
    const realJoined = joined.filter(id => !session.bots.has(id));
    if (realJoined.length && !session.test) {
        return {
            content: '🔔 Nouvelle manche ! ' + realJoined.map(id => playerRef(session, id)).join(' ') + ' rejoint la partie !',
            embeds: [page],
            files: phraseImage?[new AttachmentBuilder(phraseImage, { name: 'phrase.png' })]:[],
            components,
            allowedMentions: { parse: [], users: realJoined }
        };
    }
    return silent({
        embeds: [page],
        files: phraseImage?[new AttachmentBuilder(phraseImage, { name: 'phrase.png' })]:[],
        components
    });
}

function selectBmcRoundPrompt(session) {
    for (const prompt of session.prompts) {
        if (session.usedPrompts.has(prompt)) continue;
        const holes = prompt.split(PROMPT_BLANK).length - 1;
        const category = chooseBmcPromptCategory(prompt);
        if (!category || holes < 1) continue;
        // Si la catégorie tirée manque de cartes, on passe à une autre phrase,
        // sans ajouter l'autre catégorie ni changer le tirage pour cette phrase.
        const eligible = [...session.players.keys()].filter(id =>
            (session.bmcDecks?.get(id)?.[category]?.length || 0) >= holes
        );
        if (eligible.length >= 2) return { prompt, category };
    }
    return null;
}

async function startRound(session) {
    const joined = [...new Set([...(session._freshJoined || []), ...promotePending(session)])];
    session._freshJoined = null;
    await ensureBmcDecks(session, [...session.players.keys()]);
    const starting = !session.roundStarted;
    session.roundStarted = true;
    session.round = session.round === 0 ? (session.startRound || 1) : session.round + 1;
    // Chaque joueur (bots compris) retrouve son J’adore ! au début de la manche.
    session.loveUsed = new Set();
    const selected = selectBmcRoundPrompt(session);
    if (!selected) return closeSession(session, 'Il ne reste aucune phrase adaptée aux cartes disponibles.');
    session.prompt = selected.prompt;
    session.bmcRoundCategory = selected.category;
    session.usedPrompts.add(session.prompt);
    arcadeRemember315(session,'vitrine:prompts',[session.prompt]);
    session.holes = session.prompt.split(PROMPT_BLANK).length - 1;
    session.roundPlayers = new Set([...session.players.keys()].filter(id => bmcCardsForPrompt(session, id).length >= session.holes));
    if (session.roundPlayers.size < 2) {
        await closeSession(session, 'Il faut au moins deux joueur.euses avec assez de cartes éligibles pour cette manche.');
        return;
    }
    session.phase = 'pick';
    session.answers = new Map();
    session.drafts = new Map();
    session.bmcDraftDeckImages = new Map();
    session.deadline = Date.now() + PICK_MS;
    if (starting && session.lobby) await editPlayMessage(session, session.lobby, { components: [] });
    session.board = await sendArcadeVisual(session,await pickPayload(session, joined));
    phaseTimer(session, Math.max(1, session.deadline - Date.now()), () => startRatings(session),'bmcRatings');
}

function searchModal(session, player, draft) {
    const query = new TextInputBuilder()
        .setCustomId('query')
        .setLabel('Nom, numéro ou mot-clé de la carte')
        .setPlaceholder('Ex : Caca, 042, Set 1...')
        .setStyle(TextInputStyle.Short)
        .setRequired(false)
        .setMaxLength(100);
    if (draft.query) query.setValue(cut(draft.query, 100));
    return new ModalBuilder()
        .setCustomId(controlId(session, 'search', session.lobbyId, session.round, player))
        .setTitle('Chercher une carte')
        .addComponents(row(query));
}

function cardSearchRank(card, rawQuery) {
    const qNorm = normalize(rawQuery);
    const qKey = answerKey(rawQuery);
    const qNoArt = stripFrenchArticle(qKey);
    const qCompact = qKey.replace(/\s+/g, '');
    const qNum = qKey.replace(/^0+(?=\d)/, '');
    if (!qKey && !qNorm) return 0;

    const names = [...new Set([
        answerKey(card.name),
        answerKey(card.baseName),
        stripFrenchArticle(answerKey(card.name)),
        stripFrenchArticle(answerKey(card.baseName))
    ].filter(Boolean))];
    const codeKey = answerKey(card.numCode);
    const codeNoZero = codeKey.replace(/^0+(?=\d)/, '');
    const idNorm = normalize(card.id);
    const setKey = answerKey(cardSetLabel(card));

    if (names.includes(qKey) || (qNoArt && names.includes(qNoArt)) ||
        (codeKey && (codeKey === qKey || codeNoZero === qNum)) || idNorm === qNorm) return 1;
    if (names.some(n => n.startsWith(qKey) || (qNoArt && n.startsWith(qNoArt)) || n.replace(/\s+/g, '').startsWith(qCompact)) ||
        (codeKey && (codeKey.startsWith(qKey) || codeNoZero.startsWith(qNum)))) return 2;

    const tokens = qKey.split(/\s+/).filter(Boolean);
    const wordList = names.flatMap(n => n.split(/\s+/)).filter(Boolean);
    if (wordList.some(w => w.startsWith(qKey) || (qNoArt && w.startsWith(qNoArt)))) return 3;

    const haystack = [names.join(' '), codeKey, codeNoZero, setKey, answerKey(card.category), answerKey(card.rarity)].filter(Boolean).join(' ');
    if (haystack.includes(qKey) || (qCompact.length >= 2 && haystack.replace(/\s+/g, '').includes(qCompact))) return 4;
    const hayWords = haystack.split(/\s+/).filter(Boolean);
    if (tokens.length > 1 && tokens.every(t => {
        const tNum = t.replace(/^0+(?=\d)/, '');
        return hayWords.some(w => w.startsWith(t) || (tNum && w.replace(/^0+(?=\d)/, '').startsWith(tNum)));
    })) return 5;

    if (qCompact.length >= 3) {
        const threshold = qCompact.length >= 8 ? 2 : 1;
        for (const n of names) {
            if (distance(qKey, n) <= threshold || distance(qCompact, n.replace(/\s+/g, '')) <= threshold) return 6;
            for (const w of n.split(/\s+/)) {
                if (w.length >= 3 && distance(qKey, w) <= 1) return 6;
            }
        }
    }
    return 0;
}

function playingCards(session, player, draft) {
    const rawQuery = String(draft?.query || '').trim();
    const cards = playCardsFor(session, player).filter(card => !draft.cards.includes(card.id));
    if (!rawQuery) return cards;
    return cards
        .map((card, index) => ({ card, index, rank: cardSearchRank(card, rawQuery) }))
        .filter(item => item.rank > 0)
        .sort((a, b) => a.rank - b.rank || a.index - b.index)
        .map(item => item.card);
}

function completePhrase(phrase, cards) {
    return BmcGrammar.completePhrase(phrase, cards, BMC_PROMPT_DECKS.get(phrase));
}

function formatPhraseMarkdown(phrase, cards) {
    return escapeText(completePhrase(phrase, cards));
}

async function bmcPrivateQuestionCanvas(session,user,cards){
    const categories=bmcPromptCategories(session);
    const width=1240,questionH=230,layout=bmcDeckLayout(categories,categories.length===1?1.85:1);
    const deckX=Math.round((width-layout.width)/2),height=questionH+layout.height+32;
    session.bmcDraftDeckImages??=new Map();
    const cache=session.bmcDraftDeckImages;
    const hand=session.bmcDecks?.get(user);
    const signature=JSON.stringify(categories.map(category=>[category,(hand?.[category]||[]).map(card=>card.id)]));
    let record=cache.get(user);
    if(!record||record.signature!==signature){
        // Cache transparent des cartes seules, directement à la résolution finale.
        const layer=createCanvas(layout.width,layout.height),layerCtx=layer.getContext('2d');
        record={signature,promise:drawBmcDeckPanels(layerCtx,session,user,[],categories,layout,{labels:false}).then(()=>layer)};
        cache.set(user,record);
        record.promise.catch(()=>{if(cache.get(user)===record)cache.delete(user);});
    }
    const deck=await record.promise;
    const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
    await stage(ctx,width,height,{accent:'#9b59b6',noCornerStars:true});
    drawGlassCard(ctx,38,30,width-76,questionH-45,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,12,24,.92)',border:'#00bcd4',lineWidth:2});
    drawBmcPhrase(ctx,bmcPhraseSegments(session.prompt,cards),width/2,30+(questionH-45)/2,width-150,questionH-85,38,19);
    ctx.drawImage(deck,deckX,questionH);
    // Titres, compteurs et noms : dessin natif sur le canvas final à chaque sélection.
    await drawBmcDeckPanels(ctx,session,user,[],categories,layout,{images:false,offsetX:deckX,offsetY:questionH});
    return exportPng(canvas);
}

async function draftPayload(session, user, draft) {
    const owned = playCardsFor(session, user);
    const cards = draft.cards.map(id => owned.find(c => c.id === id)).filter(Boolean);
    const key = [session.lobbyId, session.round, user];
    const available = playingCards(session, user, draft);
    const pages = Math.max(1, Math.ceil(available.length / 25));
    draft.page = Math.min(Math.max(draft.page, 0), pages - 1);
    const queryText = String(draft.query || '').trim();
    const chosenLine = cards.length ? '\n🃏 **Sélection :** ' + cards.map(c => '**' + escapeText(c.name) + '**').join(' · ') : '';
    const filterLine = queryText ? '\n🔎 **Filtre actif :** `' + escapeText(cut(queryText, 60)) + '` (' + available.length + ' résultat' + (available.length > 1 ? 's' : '') + ')' : '';
    const phraseImage = await ArcadeVisuals.retryRender(()=>bmcPrivateQuestionCanvas(session,user,cards)).catch(error=>{console.warn('[PLAY] Choix BMC :',error);return null;});
    const preview = embed('🃏 Ta réponse • Manche ' + session.round + '/' + ROUND_COUNT, gameColor('vitrine'))
        .setDescription(
            'Ta phrase et ton deck privé sont réunis dans le visuel ci-dessous.\nTu peux changer de deck une seule fois par partie. '+(session.bmcRedrawn315?.has(user)?'**Déjà utilisé.**':'**Disponible.**')+'\n\n' +
            '📦 **Cartes choisies :** `' + cards.length + '/' + session.holes + '`\n' +
            '🗂️ **Catégories :** ' + bmcPromptCategories(session).join(' et ') +
            chosenLine +
            filterLine +
            (session.answers.has(user) ? '\n✅ *Ta réponse précédente est déjà enregistrée.*' : '')
        )
        .setFooter({ text: 'Page ' + (draft.page + 1) + '/' + pages + ' • ' + available.length + ' carte' + (available.length > 1 ? 's' : '') + ' disponible' + (available.length > 1 ? 's' : '') });

    if(phraseImage)preview.setImage('attachment://phrase.png');else preview.setDescription(cut('**'+escapeText(session.prompt)+'**\n\n'+preview.data.description,4096));
    const controls = [
        button(controlId(session, 'query', ...key), 'Rechercher', ButtonStyle.Secondary, '🔎'),
        button(controlId(session, 'clearfilter', ...key), 'Effacer filtre', ButtonStyle.Secondary, '✖️').setDisabled(!queryText),
        ...(session.holes > 1 ? [
            button(controlId(session, 'clear', ...key), 'Reset', ButtonStyle.Secondary, '🧹').setDisabled(cards.length === 0),
            button(controlId(session, 'swap', ...key), 'Inverser', ButtonStyle.Secondary, '🔄').setDisabled(cards.length !== 2)
        ] : []),
        button(controlId(session, 'lock', ...key), 'Valider', ButtonStyle.Success, '✅').setDisabled(cards.length !== session.holes)
    ];
    const components = [row(...controls)];
    const canPickFromMenu = cards.length < session.holes || session.holes === 1;
    const navButtons = [];
    if (canPickFromMenu && available.length) {
        const options = available.slice(draft.page * 25, (draft.page + 1) * 25).map(card => {
            const rEmoji = (RARITY_STYLE[card.rarity] || RARITY_STYLE.Commune).emoji;
            return {
                label: cut(card.name, 100),
                value: card.id,
                description: cut(rEmoji + ' ' + bmcCardNumberLabel(card) + ' • ' + card.rarity, 100)
            };
        });
        const placeholder = queryText
            ? 'Choisir parmi les résultats...'
            : (session.holes === 1 && cards.length === 1 ? 'Changer de carte...' : 'Choisir une carte possédée...');
        components.unshift(row(new StringSelectMenuBuilder().setCustomId(controlId(session, 'card', ...key))
            .setPlaceholder(placeholder).addOptions(options)));
        if (pages > 1) {
            navButtons.push(
                button(controlId(session, 'prev', ...key), 'Précédente', ButtonStyle.Secondary, '◀️').setDisabled(draft.page === 0),
                button(controlId(session, 'next', ...key), 'Suivante', ButtonStyle.Secondary, '▶️').setDisabled(draft.page + 1 >= pages)
            );
        }
    } else if (cards.length < session.holes || queryText) {
        preview.setFooter({ text: queryText ? 'Aucune carte trouvée pour ce filtre. Clique sur Effacer filtre.' : 'Aucune carte restante disponible.' });
    }
    navButtons.push(button(controlId(session, 'pbinder', ...key), 'Classeur', ButtonStyle.Secondary, '📖'),button(controlId(session,'redrawdeck',...key),'Changer de deck',ButtonStyle.Primary,'🔄').setDisabled(Boolean(session.bmcRedrawn315?.has(user)||session.answers.has(user))));
    components.push(row(...navButtons));
    // Un seul embed et une seule pièce jointe, exclusivement éphémères.
    return {embeds:[preview],attachments:[],files:phraseImage?[new AttachmentBuilder(phraseImage,{name:'phrase.png'})]:[],components};
}

async function applySlowmode() {}
async function restoreSlowmode() {}

async function startRatings(session) {
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    session.phase = 'reveal';
    session.entries = shuffled([...session.answers.values()]);
    if (session.entries.length < 2) {
        const updated = await editPlayMessage(session, session.board, {
            embeds: [embed('🎭 Manche ' + session.round + ' • Vote annulé', gameColor('vitrine')).setDescription('Il faut au moins deux réponses valides pour ouvrir le vote.')],
            components: []
        });
        if (updated) session.board = updated;
        await finishRound(session);
        return;
    }
    session.voteIndex = 0;
    await showRating(session);
}

function bmcRatingProgress(session,entry){
    const eligible=new Set(ArcadeQol.activeIds(new Set([...session.players.keys(),...session.pending.keys(),...entry.votes.keys()]),session.afk315,entry.votes));
    eligible.delete(entry.user);
    return {done:entry.votes.size,total:eligible.size};
}

function bmcRatingDescription(session,entry){
    const {done,total}=bmcRatingProgress(session,entry);
    return 'Regarde la phrase et les cartes dans le visuel, puis note cette réponse.\n\n'+
        '📥 **Notes reçues**\n'+progressBar(done,total,14)+'  **'+done+'/'+total+'**\n'+
        '⏳ Clôture '+expiry(session.deadline)+' *— sans note, elle vaut Meh (0).*';
}

async function refreshBmcRating(session){
    if(session.phase!=='rating'||session.stopVoteActive)return;
    const entry=session.entries[session.voteIndex];
    if(!entry||!session.ratingPage)return;
    session.ratingPage.setDescription(bmcRatingDescription(session,entry));
    const updated=await editPlayMessage(session,session.board,{embeds:[session.ratingPage]});
    if(updated)session.board=updated;
    const {done,total}=bmcRatingProgress(session,entry);
    if(done>=total)return finishBmcRating(session,entry);
}

async function finishBmcRating(session,entry){
    if(session.phase!=='rating'||session.stopVoteActive||session.entries[session.voteIndex]!==entry)return;
    // Invalider le timer et les bots avant tout await : une réponse ne peut être créditée qu'une fois.
    session.phase='reveal';
    clearTimeout(session.timer);clearTimeout(session.botTimer);
    session.timerRevision=(session.timerRevision||0)+1;
    session.advancePhase=null;
    for(const points of entry.votes.values())entry.score+=points;
    if(entry.votes.size){session.ratedAnswers315 ||= new Set();session.ratedAnswers315.add(entry.user);}
    session.scores.set(entry.user,(session.scores.get(entry.user)??0)+entry.score);
    session.voteIndex++;
    await showRating(session);
}

async function showRating(session) {
    const entry = session.entries[session.voteIndex];
    if (!entry) { await finishRound(session); return; }
    session.phase = 'reveal';
    if (session.board) await editPlayMessage(session, session.board, { components: [] });
    const cardImage = await drawVoteCards(entry.cards, { phrase: completePhrase(session.prompt, entry.cards), bmcPrompt: session.prompt, accent: '#00bcd4' }).catch(error => {
        console.warn('[PLAY] Aperçu des cartes :', error);
        return null;
    });
    session.deadline = Date.now() + RATE_MS;
    const page = embed('🎭 Manche ' + session.round + '/' + ROUND_COUNT + ' • Réponse ' +
        (session.voteIndex + 1) + '/' + session.entries.length, gameColor('vitrine'))
        .setAuthor({ name: 'RegaDex Arcade • Vote anonyme' })
        .setDescription(bmcRatingDescription(session,entry))
        .setFooter({ text: '❤️ J’adore ! est utilisable une fois par manche • Tu ne notes que les réponses des autres' });
    if (cardImage) page.setImage('attachment://reponse.png');
    session.ratingPage=page;
    session.board = await sendArcadeVisual(session,silent({
        embeds: [page],
        files: cardImage ? [new AttachmentBuilder(cardImage, { name: 'reponse.png' })] : [],
        components: withLateJoin(session, [row(...RATINGS.map(([key, label, points, style, emoji]) => button(
            controlId(session, 'rate', session.lobbyId, session.round, session.voteIndex, key),
            label + ' (' + (points > 0 ? '+' : '') + points + ')', style, emoji
        )))])
    }));
    session.phase = 'rating';
    phaseTimer(session, RATE_MS, () => finishBmcRating(session,entry),'bmcRating');
    if(bmcRatingProgress(session,entry).total===0)await finishBmcRating(session,entry);
}

function ranked(entries) {
    const sorted = [...entries].sort((a, b) => b.score - a.score);
    let lastRank = 0;
    return sorted.map((entry, index) => {
        if (!index || sorted[index - 1].score !== entry.score) lastRank = index + 1;
        return { ...entry, rank: lastRank };
    });
}

async function finishRound(session) {
    session.phase = 'reveal';
    // Le deck actualisé est déjà visible dans le canvas de sélection privé suivant.
    await replenishBmcDecks(session);
    await restoreSlowmode(session);
    if (session.board) await editPlayMessage(session, session.board, { components: [] });

    // Les résultats de manche affichent toutes les réponses valides, pas seulement le podium.
    const standings = ranked(session.entries.length >= 2 ? session.entries : []);
    for (const entry of standings.filter(item => item.rank === 1)) {
        if (!session.best.length || entry.score > session.best[0].score) session.best = [];
        if (!session.best.length || entry.score === session.best[0].score) session.best.push({ ...entry, prompt: session.prompt });
    }
    const isFinalRound = session.round >= ROUND_COUNT;
    const footer = standings.length
        ? (isFinalRound
            ? 'Podium final dans 10 secondes !'
            : 'Début de la manche ' + (session.round + 1) + '/' + ROUND_COUNT + ' dans 10 secondes !')
        : undefined;
    if (standings.length) await sendBmcRoundResults(session, standings, footer);

    if (standings.length) {
        session.phase = 'intermission';
        phaseTimer(session, 10_000, () => (isFinalRound ? showPodium(session) : startRound(session)),'bmcNext');
        return;
    }
    if (isFinalRound) await showPodium(session);
    else await startRound(session);
}

function bestResponseDescription(best) {
    if (!best.length) return '';
    const label = best.length === 1 ? '⭐ Meilleure réponse de la session' : '⭐ Meilleures réponses ex æquo';
    const lines = best.map(entry => '• ' + formatPhraseMarkdown(entry.prompt, entry.cards) + ' — **' + entry.score + ' pts**');
    let description = '**' + label + '**\n';
    for (const line of lines) {
        if (description.length + line.length > 3800) break;
        description += line + '\n';
    }
    return description;
}

async function showPodium(session) {
    session.phase = 'continue';
    const entries = [];
    for (const player of session.players.values()) if(session.ratedAnswers315?.has(player.id))entries.push({ user: player.id, score: session.scores.get(player.id) ?? 0 });
    const standings = ranked(entries);
    const top = standings.filter(entry => entry.rank <= 3);
    session.results.set(session.lobbyId, { entries: [...top.slice(3), ...standings.filter(entry => entry.rank > 3)], best: session.best });
    const best = bestResponseDescription(session.best);
    await rewardMinigameWinners(session, standings.filter(entry => entry.rank === 1).map(entry => entry.user), standings);
    await sendResult(session, 'Blanc Manger Caca • Podium final', standings, {
        podium: true, description: best, best: session.best
    });
    return offerNextPublicRound(session);
}

function continuePayload(session) {
    const mentionList = set => [...set].map(id => '• ' + playerRef(session, id)).join('\n') || '*En attente*';
    const sunday = session.sunday;
    const title = sunday ? '🗳️ Continuer avec un autre mini-jeu ?' : '🔁 Rejouer une session ?';
    const desc = sunday
        ? 'Indique si tu restes pour la suite. Les personnes qui restent participeront au vote du prochain jeu. Clôture ' + expiry(session.deadline)
        : 'Indique si tu veux rejouer ' + (session.test ? 'ou arrêter le test' : '**' + (GUIDES[session.game]?.[0] || 'ce jeu') + '**') +
          '. Les personnes qui quittent ne sont plus comptées. Clôture ' + expiry(session.deadline);
    const page = embed(title, 0x3498db)
        .setDescription(desc)
        .addFields(
            { name: '✅ Restent (' + session.continuing.size + ')', value: cut(mentionList(session.continuing), 1024), inline: true },
            { name: '👋 Quittent (' + session.leaving.size + ')', value: cut(mentionList(session.leaving), 1024), inline: true }
        );
    return silent({ embeds: [page], components: [row(
        button(controlId(session, 'yes', session.lobbyId), sunday ? 'Oui, voter pour la suite' : 'Oui, on rejoue', ButtonStyle.Success, '✅'),
        button(controlId(session, 'leave', session.lobbyId), 'Non, je quitte', ButtonStyle.Secondary, '👋')
    )] });
}

async function finishContinue(session) {
    clearTimeout(session.timer); clearTimeout(session.botTimer);
    if (session.continueMessage) await editPlayMessage(session, session.continueMessage, { components: [] });
    for (const user of [...session.players.keys()]) {
        if (!session.continuing.has(user) && !(session.afk315?.has(user)&&!session.leaving.has(user)) && !(session.test && session.bots.has(user))) session.players.delete(user);
    }
    for (const user of session.leaving || []) session.optedOut.add(user);
    if (isScheduledPublic(session)) {
        if (!publicWindowOpen(session)) return closeSession(session, publicClosedReason315(session));
        if(!session.players.size&&!session.pending.size)return enterArcadeIdle315(session);
        if(session.sunday)return openPublicGameVote(session);
        return openLobby(session);
    }
    if (!session.players.size || (session.test && !session.continuing.has(PLAY_TEST_OWNER_ID))) {
        await closeSession(session, 'La session est terminée. Merci d’avoir joué !');
        return;
    }
    if (session.forced) return closeSession(session, session.privateForceOwner315?'Partie privée terminée sans récompenses.':'Session forcée terminée — récompenses normales, quota officiel inchangé.');
    if (session.test || session.sunday) {
        return nextGamePoll(session, await sessionVoters(session, true));
    }
    const day = session.scheduleDate || localDateKey(localParisParts());
    const daily = scheduleState.daily[day] || { sessions: 1, game: session.game };
    daily.sessions++;
    daily.game = session.game;
    scheduleState.daily[day] = daily;
    saveScheduleState();
    await sendArcadeVisual(session,silent({ embeds: [embed('🔁 Même mini-jeu, nouvelle session', gameColor(session.game))
        .setDescription('Vous avez choisi de continuer. **' + GUIDES[session.game][0] + '** ouvre un nouveau lobby.')
        .setFooter({ text: 'Inscriptions jusqu’à 10 min • départ 5 min après le minimum • lobby fermé au plus tard après 20 min' })] }));
    await openLobby(session);
}

function idlePayload315(session){
    const page=embed('🎮 RegaDex Arcade • En attente',0x5865f2).setDescription('**L’Arcade reste ouverte jusqu’à '+sessionEndLabel315(session)+' !**\nAucune partie en cours. De nouvelles inscriptions peuvent être ouvertes à tout moment.\n\n'+(session.sunday?'🗳️ Vote communautaire pour choisir le prochain jeu.':'🎮 Jeu du jour : **'+GUIDES[session.game][0]+'**'));
    return silent({embeds:[page],components:[row(button(controlId(session,'idleOpen',session.idleId315),session.sunday?'Ouvrir un vote':'Ouvrir un lobby',ButtonStyle.Success,'🎮'),button('dailygames:open-arcade-notifications','Notifications',ButtonStyle.Secondary,'🔔'),...(!session.sunday?[arcadeRulesButton(session)]:[]))]});
}
async function enterArcadeIdle315(session){
    if(!isScheduledPublic(session)||!publicWindowOpen(session))return closeSession(session,publicClosedReason315(session));
    if(session.phase==='idle')return;
    clearTimeout(session.timer);clearTimeout(session.botTimer);clearTimeout(session.lobbyReminderTimer);clearTimeout(session.qolReminder315);
    const old=[...new Map([session.lobby,session.board,session.continueMessage,session.ballot?.message,session.pausedState?.ballot?.message,session.state?.statusMessage,session.state?.turnPromptMsg,session.state?.fmkPresentationView?.message,...(session.state?.presentationMsgs||[]).map(x=>x.message)].filter(m=>m?.id).map(m=>[m.id,m])).values()];
    await Promise.allSettled(old.map(m=>editPlayMessage(session,m,{components:[]})));
    await restoreSlowmode(session);
    session.phase='idle';session.stopVoteActive=false;session.pausedState=null;session.state=null;session.ballot=null;session.lobby=null;session.lobbyRosterCache315=null;session.continueMessage=null;session.board=null;session.players.clear();session.pending.clear();session.optedOut.clear();session.idleId315=(session.idleId315||Date.now()*1000)+1;
    session.deadline=publicCutoff(session);session.resumeTimer315='idleClose';checkpointArcade315(session);
    session.idleMessage315=await sendArcadeVisual(session,idlePayload315(session));
    phaseTimer(session,Math.max(1,publicCutoff(session)-Date.now()),()=>closeSession(session,publicClosedReason315(session)),'idleClose');
}
async function closeSession(session, reason) {
    if (session.phase === 'closed') return;
    if(isScheduledPublic(session)&&publicWindowOpen(session)&&session.phase!=='idle')return enterArcadeIdle315(session);
    const wasIdle=session.phase==='idle';
    session.phase = 'closed'; session.stopVoteActive = false; session.pausedState = null;checkpointArcade315(session);
    if(session.state?.fmkPresentationView){await updateFmkPresentationFooter(session,'🛑 Présentation interrompue',true);session.state.fmkPresentationView=null;}
    clearTimeout(session.timer); clearTimeout(session.botTimer); clearTimeout(session.curfewTimer); clearTimeout(session.lobbyReminderTimer);clearTimeout(session.qolReminder315);session.timerRevision++;session.advancePhase=null;
    await restoreSlowmode(session);
    const promptMsg = session.state?.turnPromptMsg;
    if (session.state) session.state.turnPromptMsg = null;
    if (promptMsg) await promptMsg.delete().catch(() => {});
    const presMsgs = (session.state?.presentationMsgs || []).map(item => item.message);
    const messages = [session.lobby, session.board, session.state?.statusMessage, session.continueMessage, session.ballot?.message, ...presMsgs].filter(Boolean);
    await Promise.allSettled(messages.map(message => editPlayMessage(session, message, { components: [] })));
    const page = embed('🏁 Session terminée', 0x95a5a6).setDescription(reason)
        .setFooter({ text: 'Merci d’avoir joué à RegaDex Arcade !' });
    const closedPayload=silent({embeds:[page],components:[row(button('dailygames:open-arcade-notifications','Me prévenir des prochaines parties',ButtonStyle.Primary,'🔔'))]});
    if(wasIdle&&session.idleMessage315){await editPlayMessage(session,session.idleMessage315,closedPayload).catch(()=>null);}else await sendArcadeVisual(session,closedPayload).catch(error=>console.warn('[PLAY] Clôture :',error));
    if (session.scheduled && !session.test) await announceTomorrow(session.channel);
    session.bmcDraftDeckImages?.clear();session.bmcInteractions?.clear();session.state?.privateCanvases?.clear();session.state?.fmkPresentationCache?.clear();
    if(session.state){session.state.image=null;session.state.secretCanvasPromise=null;session.state.fmkChoiceArt=null;}
}

async function recoverSession(session, error) {
    console.error('[PLAY] Déroulement de la partie :', error);
    try{await enqueue(session, () => closeSession(session, 'La partie a été interrompue par une erreur. Vous pouvez en relancer une avec !play.'));}catch(recoveryError){session.transitionError315=true;console.error('[PLAY] Échec de récupération de la partie :',recoveryError);}
}

function cardTheme(card) {
    const s = RARITY_STYLE[card?.rarity] || {};
    return {
        hex: s.hex || '#e6d5b8',
        glow: s.glow || 'rgba(230, 213, 184, 0.45)',
        emoji: s.emoji || '🃏'
    };
}

const ARCADE_CORNER_RADIUS = 22;

function drawRoundRect(ctx, x, y, w, h, r = ARCADE_CORNER_RADIUS, exactRadius = false) {
    // Les miniatures FMK seules peuvent demander un rayon réduit ; ailleurs, 22 px.
    const radius = Math.min(exactRadius ? Math.max(0,r) : ARCADE_CORNER_RADIUS, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

function drawGlassCard(ctx, x, y, w, h, { radius = ARCADE_CORNER_RADIUS, fill = 'rgba(17, 14, 29, 0.78)', border = 'rgba(255, 255, 255, 0.14)', lineWidth = 1.5, glow = null, glowBlur = 24, exactRadius = false } = {}) {
    ctx.save();
    drawRoundRect(ctx, x, y, w, h, radius, exactRadius);
    if (glow) {
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = glowBlur;
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.restore();
    } else {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (border) {
        ctx.strokeStyle = border;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
    ctx.restore();
}

function drawFivePointStar(ctx, cx, cy, outerR, innerR, fillStyle, glow = null) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    if (glow) {
        ctx.shadowColor = glow;
        ctx.shadowBlur = 14;
    }
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.restore();
}

const playAssetCache = new (require('./bounded-cache.js').BoundedCache)(48,64*1024*1024,img=>Math.max(1,img.width*img.height*4));
const playAssetInflight315=new Map();
const missingAssetLogged = new Set();

function findSubdirCI(parentDir, name) {
    if (!parentDir || !fs.existsSync(parentDir)) return null;
    const direct = path.join(parentDir, name);
    try {
        if (fs.existsSync(direct) && fs.statSync(direct).isDirectory()) return direct;
        const target = name.toLowerCase();
        const hit = fs.readdirSync(parentDir, { withFileTypes: true })
            .find(entry => entry.isDirectory() && entry.name.toLowerCase() === target);
        return hit ? path.join(parentDir, hit.name) : null;
    } catch {
        return null;
    }
}

function findImageInSegments(baseDir, folderSegments, baseNames) {
    let dir = baseDir;
    for (const seg of folderSegments) {
        dir = findSubdirCI(dir, seg);
        if (!dir) return null;
    }
    try {
        const files = fs.readdirSync(dir);
        const exts = ['.jpg', '.jpeg', '.png', '.webp'];
        for (const base of baseNames) {
            for (const ext of exts) {
                const target = (base + ext).toLowerCase();
                const hit = files.find(f => f.toLowerCase() === target);
                if (hit) return path.join(dir, hit);
            }
        }
    } catch {
        return null;
    }
    return null;
}

async function getPlayAssetImage(filePath,prepare=false) {
    if (!filePath) return null;
    if (playAssetCache.has(filePath)) return playAssetCache.get(filePath);
    try {
        if (fs.existsSync(filePath)) {
            const img=await loadArcadeAssetProxy(filePath,{prepare});
            if(img)playAssetCache.set(filePath,img);
            return img;
        }
    } catch (error) {
        console.warn('[PLAY] Fond indisponible (' + path.basename(filePath) + ') :', error.message);
    }
    return null;
}

async function getVitrineBg(isFinal,prepare=false) {
    return LaunchQol.coalesce(playAssetInflight315,'vitrine:'+isFinal+':'+prepare,()=>getVitrineBgUncached315(isFinal,prepare));
}
async function getVitrineBgUncached315(isFinal,prepare=false) {
    const cacheKey = isFinal ? 'vitrine:top' : 'vitrine:classic';
    if (playAssetCache.has(cacheKey)) return playAssetCache.get(cacheKey);
    const roots = [...new Set([process.cwd(), __dirname])];
    const folderCandidates = isFinal
        ? [['Assets', 'Backgrounds'], ['Arcade', 'Backgrounds'], ['Arcade', 'Assets', 'Backgrounds'], ['TCG', 'Assets', 'Backgrounds'], ['Assets'], ['Arcade']]
        : [['Arcade', 'Backgrounds'], ['Arcade', 'Assets', 'Backgrounds'], ['Assets', 'Backgrounds'], ['TCG', 'Assets', 'Backgrounds'], ['Arcade']];
    const nameCandidates = isFinal ? ['Top', 'Final', 'Podium'] : ['Classic', 'Classique'];
    let resolved = null;
    for (const root of roots) {
        for (const segs of folderCandidates) {
            resolved = findImageInSegments(root, segs, nameCandidates);
            if (resolved) break;
        }
        if (resolved) break;
    }
    if (!resolved) {
        if (!missingAssetLogged.has(cacheKey)) {
            missingAssetLogged.add(cacheKey);
            let rootDirs = [];
            try { rootDirs = fs.readdirSync(process.cwd()); } catch {}
            console.warn('[PLAY] Fond vitrine introuvable (' + cacheKey + ') | cwd=' + process.cwd() + ' | contenu=' + rootDirs.join(', '));
        }
        return null;
    }
    const img = await getPlayAssetImage(resolved,prepare);
    if (img) playAssetCache.set(cacheKey, img);
    return img;
}

async function getPlayBgCanvas(prepare=false) {
    if (playBgCache) return playBgCache;
    return LaunchQol.coalesce(playAssetInflight315,'main:'+prepare,async()=>{
        playBgCache = await getPlayAssetImage(TCG_BG_PATH,prepare);
        return playBgCache;
    });
}

function exportPng(canvas) {
    try {
        return canvas.toBuffer('image/png',{compressionLevel:1});
    } finally {
        canvas.width = canvas.height = 0;
    }
}

function encodeJpeg(canvas, quality = 0.92) {
    try {
        return canvas.toBuffer('image/jpeg', { quality, progressive: false, chromaSubsampling: true });
    } finally {
        canvas.width = canvas.height = 0;
    }
}

async function drawVoteCards(cards, options = {}) {
    const count = Math.max(1, cards.length);
    const phrase = options.phrase ? cleanCanvasText(options.phrase) : '';
    const bmc = typeof options.bmcPrompt === 'string';
    const cardW = options.cardW || (bmc ? (count === 1 ? 300 : 270) : 212);
    const cardH = Math.round(cardW * 1.4);
    const gap = options.gap || 28;
    const padX = 44;
    const numbered = Boolean(options.numbered);
    const rankingPromptY=options.player315?160:82;
    const headerH = options.ranking315 ? rankingPromptY+76+(numbered?48:18) : phrase ? (bmc ? 166 : 244) : options.subtitle ? 124 : (options.header ? (numbered ? 92 : 70) : (numbered ? 46 : 24));
    const width = Math.max(540, padX * 2 + count * cardW + (count - 1) * gap);
    const height = headerH + cardH + (options.ranking315?94:bmc ? 46 : 80);
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const bg = await getPlayBgCanvas();

    await stage(ctx, width, height, { bg, accent: options.accent || '#a78bfa', noCornerStars: Boolean(phrase || options.header) });

    if (phrase) {
        drawGlassCard(ctx, 26, 14, width - 52, headerH - 24, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(13, 12, 24, 0.84)', border: 'rgba(0, 188, 212, 0.55)', lineWidth: 2 });
        if (bmc) drawBmcPhrase(ctx, bmcPhraseSegments(options.bmcPrompt, cards), width / 2, 14 + (headerH - 24) / 2, width - 92, headerH - 48, 28, 16);
        else drawWrappedLemonMilk(ctx, phrase, width / 2, 14 + (headerH - 24) / 2, width - 92, headerH - 48, 32, 18);
    }

    if (options.header) {
        const headerText=cleanCanvasText(options.header);
        const headerFont='bold '+(options.compactHeader?16:21)+'px "LemonMilk", "Sans"';
        ctx.font=headerFont;
        const headerWidth=options.ranking315?Math.min(width-52,Math.ceil(ctx.measureText(headerText).width)+132):width-52;
        const headerX=(width-headerWidth)/2;
        drawGlassCard(ctx, headerX, 14, headerWidth, 48, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(12, 15, 26, 0.86)', border: options.accent || '#a78bfa', lineWidth: 2 });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fff7e9';
        ctx.font = headerFont;
        ctx.fillText(headerText, width / 2, 38, headerWidth-108);
        const accent = options.accent || '#a78bfa';
        drawFivePointStar(ctx, headerX+30, 38, 11, 5, accent, accent);
        drawFivePointStar(ctx, headerX+headerWidth-30, 38, 11, 5, accent, accent);
    }
    if(options.ranking315){
        const person=options.player315;
        if(person){
            const name=cleanCanvasText(person.name||'Membre');
            ctx.font='bold 22px "LemonMilk", "Sans"';
            const nameW=Math.min(width-190,ctx.measureText(name).width);
            const groupW=58+18+nameW,groupX=(width-groupW)/2;
            drawAvatar(ctx,await loadAvatar(person),person,groupX+29,110,29,'#FFD700');
            cavaleText(ctx,name,groupX+76+nameW/2,110,22,'#FFFFFF',nameW+2);
        }
        drawGlassCard(ctx,30,rankingPromptY,width-60,76,{radius:22,fill:'rgba(12,15,26,.95)',border:'#FFD700',lineWidth:2});
        drawWrappedLemonMilk(ctx,options.subtitle||'CLASSE LES QUATRE CARTES',width/2,rankingPromptY+38,width-110,58,29,17,'#FFD700');
    }else if (options.subtitle) {
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e2e8f0'; ctx.font = '18px Sans';
        ctx.fillText(cleanCanvasText(options.subtitle), width / 2, 88, width - 100);
    }

    const totalCardsW = count * cardW + (count - 1) * gap;
    const startX = Math.round((width - totalCardsW) / 2);
    const startY = headerH + 6;
    const rankColors = ['#FFD700', '#D7DEEB', '#CD7F32', '#1ABC9C'];

    await Promise.all(cards.map(async (card, index) => {
        const x = startX + index * (cardW + gap);
        const theme = cardTheme(card);
        const rankHex = rankColors[index] || '#a78bfa';
        await drawCard(ctx, card, x, startY, cardW, cardH, {
            glow: numbered && index === 0 ? 'rgba(255, 215, 0, 0.65)' : theme.glow,
            border: numbered ? rankHex : theme.hex,
            radius: ARCADE_CORNER_RADIUS
        });

        if (numbered) {
            const badgeW = 68;
            const badgeH = 30;
            const bx = x + cardW / 2 - badgeW / 2;
            const by = startY - (options.ranking315?40:18);
            drawGlassCard(ctx, bx, by, badgeW, badgeH, {
                radius: ARCADE_CORNER_RADIUS,
                fill: index === 0 ? 'rgba(42, 32, 8, 0.96)' : 'rgba(13, 16, 28, 0.94)',
                border: rankHex,
                lineWidth: 2.2
            });
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = rankHex;
            ctx.font = 'bold 17px "LemonMilk", "Sans"';
            ctx.fillText('#' + (index + 1), x + cardW / 2, by + badgeH / 2 + 1);
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        if (!bmc) {
            ctx.fillStyle = theme.hex;
            ctx.font = 'bold 17px "LemonMilk", "Sans"';
            ctx.fillText(cleanCanvasText(card.name), x + cardW / 2, startY + cardH + (options.ranking315?15:10), cardW + 16);
        }
        ctx.fillStyle = theme.hex;
        ctx.font = 'bold 13px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText((bmc ? bmcCardNumberLabel(card) : cardNumberLabel(card)) + ' • ' + card.rarity), x + cardW / 2, startY + cardH + (options.ranking315?42:bmc ? 13 : 34), cardW + 16);
    }));

    return exportPng(canvas);
}

async function drawCard(ctx, card, x, y, width, height, options = {}) {
    const image=await loadArcadeCardProxy(card,width);
    const radius=options.fmkFinalThumbnail?6:ARCADE_CORNER_RADIUS;
    const exactRadius=Boolean(options.fmkFinalThumbnail);
    if(!image){
        drawGlassCard(ctx,x,y,width,height,{radius,exactRadius,fill:'#161225',border:options.border||cardTheme(card).hex,glow:options.glow});
        if(options.placeholderLabel!==false)drawWrappedLemonMilk(ctx,card.name,x+width/2,y+height/2,width-10,height-12,16,8,cardTheme(card).hex);
        return;
    }
    const scale = Math.min(width / image.width, height / image.height);
    const w = image.width * scale;
    const h = image.height * scale;
    const dx = x + (width - w) / 2;
    const dy = y + (height - h) / 2;

    ctx.save();
    if (options.angle) {
        const cx = x + width / 2;
        const cy = y + height / 2;
        ctx.translate(cx, cy);
        ctx.rotate(options.angle);
        ctx.translate(-cx, -cy);
    }

    ctx.save();
    if (options.glow) {
        ctx.shadowColor = options.glow;
        ctx.shadowBlur = 18;
    } else {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
    }
    drawRoundRect(ctx, dx, dy, w, h, radius, exactRadius);
    ctx.fillStyle = '#120d22';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundRect(ctx, dx, dy, w, h, radius, exactRadius);
    ctx.clip();
    ctx.drawImage(image, dx, dy, w, h);
    ctx.restore();

    if (options.border) {
        ctx.save();
        drawRoundRect(ctx, dx, dy, w, h, radius, exactRadius);
        ctx.strokeStyle = options.border;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
    }

    ctx.restore();
}

const playAvatarCache=new Map();
const MAX_PLAY_AVATAR_FETCHES315=16;
let playAvatarFetches315=0;
async function loadAvatar(player){
    if(!player?.avatar)return null;
    const key=player.avatar,now=Date.now(),existing=playAvatarCache.get(key);
    if(existing&&existing.until>now){playAvatarCache.delete(key);playAvatarCache.set(key,existing);return existing.promise;}
    if(existing)playAvatarCache.delete(key);
    if(playAvatarFetches315>=MAX_PLAY_AVATAR_FETCHES315)return null;
    playAvatarFetches315++;
    const record={until:now+15*60_000,promise:null};
    record.promise=(async()=>{
        try{
            const response=await fetch(key,{signal:AbortSignal.timeout(1800)});
            if(response.ok){
                const reader=response.body?.getReader();
                if(!reader)throw Error('Avatar sans flux');
                const chunks=[];let size=0;
                try{
                    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024)throw Error('Avatar trop volumineux');chunks.push(Buffer.from(value));}
                    return await loadImage(Buffer.concat(chunks,size));
                }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
            }
            await response.body?.cancel().catch(()=>{});
        }catch{}
        record.until=Date.now()+30_000;return null;
    })().finally(()=>{playAvatarFetches315--;});
    while(playAvatarCache.size>=128)playAvatarCache.delete(playAvatarCache.keys().next().value);
    playAvatarCache.set(key,record);return record.promise;
}

function drawAvatar(ctx, avatar, player, x, y, radius, ringColor = '#a78bfa') {
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(x, y, radius + 3.5, 0, Math.PI * 2);
    ctx.fillStyle = ringColor;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#533582';
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    if (avatar) {
        ctx.drawImage(avatar, x - radius, y - radius, radius * 2, radius * 2);
    } else {
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold ' + Math.round(radius * 0.9) + 'px "LemonMilk", "Sans"';
        ctx.fillText(cut(cleanCanvasText(player?.name || '?'), 1).toUpperCase() || '?', x, y + 1);
    }
    ctx.restore();
}

async function stage(ctx, width, height, opts = {}) {
    const accent = opts.accent || '#FFD20A';
    if (opts.darkGrayBg) {
        const background = ctx.createLinearGradient(0, 0, 0, height);
        background.addColorStop(0, '#2c2f36');
        background.addColorStop(0.55, '#1e2026');
        background.addColorStop(1, '#121317');
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, width, height);
    } else {
        if (opts.blackBackdrop) {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, width, height);
        }
        const bg = opts.bg !== undefined ? opts.bg : await getPlayBgCanvas();
        if (bg) {
            const scale = Math.max(width / bg.width, height / bg.height);
            const bw = bg.width * scale;
            const bh = bg.height * scale;
            ctx.save();
            ctx.globalAlpha = opts.bgOpacity ?? 1;
            ctx.drawImage(bg, (width - bw) / 2, (height - bh) / 2, bw, bh);
            ctx.restore();
            if (!opts.plainStage) {
                const veil = ctx.createLinearGradient(0, 0, 0, height);
                veil.addColorStop(0, 'rgba(11, 13, 24, 0.52)');
                veil.addColorStop(0.55, 'rgba(16, 14, 30, 0.44)');
                veil.addColorStop(1, 'rgba(8, 10, 20, 0.72)');
                ctx.fillStyle = veil;
                ctx.fillRect(0, 0, width, height);
            }
        } else if (!opts.blackBackdrop) {
            const background = ctx.createLinearGradient(0, 0, 0, height);
            background.addColorStop(0, '#130e24');
            background.addColorStop(0.65, '#26143d');
            background.addColorStop(1, '#0c0a18');
            ctx.fillStyle = background;
            ctx.fillRect(0, 0, width, height);
        }

        if (!opts.plainStage) {
            for (const center of [width * 0.22, width * 0.78]) {
                const beam = ctx.createRadialGradient(center, 0, 16, center, height * 0.28, height * 0.85);
                beam.addColorStop(0, accent.startsWith('#') && accent.length === 7 ? accent + '30' : 'rgba(255, 210, 10, 0.20)');
                beam.addColorStop(1, 'rgba(0, 0, 0, 0)');
                ctx.fillStyle = beam;
                ctx.fillRect(0, 0, width, height);
            }
        }
    }

    if (opts.frame !== false && width >= 900) {
        drawGlassCard(ctx, 18, 14, width - 36, height - 28, {
            radius: ARCADE_CORNER_RADIUS,
            fill: opts.plainStage || opts.darkGrayBg ? 'rgba(255, 255, 255, 0.02)' : 'rgba(10, 12, 22, 0.18)',
            border: opts.plainStage || opts.darkGrayBg
                ? 'rgba(255, 255, 255, 0.16)'
                : (accent.startsWith('#') && accent.length === 7 ? accent + '66' : 'rgba(255, 210, 10, 0.4)'),
            lineWidth: 2.5
        });
    }

    if (!opts.noCornerStars) {
        const starInset = Number.isFinite(opts.starInset) ? opts.starInset : 56;
        drawFivePointStar(ctx, starInset, 52, 11, 5, accent, accent);
        drawFivePointStar(ctx, width - starInset, 52, 11, 5, accent, accent);
    }
}



/** Cartes Zoom : identité Arcade néon, distincte du théâtre BMC. */
function cavaleArcadeBackground(ctx, w, h, accent = '#FFD76A', { bottomStars = true, minimal = false } = {}) {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#100C24'); bg.addColorStop(.48, '#25143E'); bg.addColorStop(1, '#080B1B');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    for (const [x, y, color] of [[w*.16,h*.25,'rgba(108,47,215,.46)'],[w*.82,h*.34,'rgba(0,157,255,.25)'],[w*.5,h*.14,'rgba(255,177,71,.18)']]) {
        const glow=ctx.createRadialGradient(x,y,0,x,y,w*.46);
        glow.addColorStop(0,color); glow.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
    }
    const line = (points,color,width=1) => {
        ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    };
    // Undercover conserve uniquement les dégradés et le cadre lumineux.
    if(!minimal){
    // Sol quadrillé perspective, panneaux latéraux et motifs de circuits en retrait.
    const horizon=h*.72;
    for(let i=-13;i<=13;i++)line([[w/2+i*w*.025,horizon],[w/2+i*w*.12,h-20]],'rgba(151,115,232,.16)');
    for(let i=1;i<=9;i++){const y=horizon+(h-horizon)*Math.pow(i/9,1.8);line([[22,y],[w-22,y]],'rgba(136,111,225,.15)');}
    for(const mirror of [false,true]){
        ctx.save();if(mirror){ctx.translate(w,0);ctx.scale(-1,1);}
        for(let i=0;i<5;i++){
            const x=30+i*18,y=120+i*38;
            line([[x,y],[x+36,y],[x+96,y+60],[x+96,y+126]],'rgba(179,136,255,.22)',2);
            ctx.fillStyle=i%2?'#8757CE':'#B78ADD';ctx.fillRect(x+92,y+125,8,8);
        }
        ctx.save();ctx.translate(w*.12,h*.52);ctx.rotate(-.25);
        for(let i=0;i<3;i++){drawRoundRect(ctx,-65-i*11,-90-i*15,130+i*22,180+i*30, ARCADE_CORNER_RADIUS);ctx.strokeStyle='rgba(163,119,255,.12)';ctx.lineWidth=2;ctx.stroke();}
        ctx.restore();ctx.restore();
    }
    for(let i=0;i<100;i++){
        const x=25+(i*197+19)%(w-50),y=25+(i*113+37)%(h-50);
        ctx.fillStyle=['rgba(255,210,120,.28)','rgba(189,153,255,.28)','rgba(72,201,255,.24)'][i%3];
        if(i%11===0)drawFivePointStar(ctx,x,y,5,2,ctx.fillStyle);else ctx.fillRect(x,y,2+i%3,2+i%3);
    }
    }
    ctx.save();ctx.strokeStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=15;ctx.lineWidth=3;
    drawRoundRect(ctx,17,17,w-34,h-34, ARCADE_CORNER_RADIUS);ctx.stroke();ctx.restore();
    if(!minimal)for(const x of [44,w-44])for(const y of (bottomStars?[44,h-44]:[44]))drawFivePointStar(ctx,x,y,12,5,accent,accent);
}

function cavaleText(ctx,value,x,y,size,color='#F6F2FF',maxW=1200,glow=false){
    ctx.save();ctx.font='bold '+size+'px "LemonMilk", "Sans"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;
    if(glow){ctx.shadowColor=color==='#FFD700'?'rgba(255,196,45,.48)':color;ctx.shadowBlur=6;}
    ctx.fillText(cleanCanvasText(String(value)),x,y,maxW);ctx.restore();
}

async function cavaleRevealCanvas(...args) { return require('./render-limiter').limitRender(() => cavaleRevealCanvasUnbounded315(...args)); }
async function cavaleRevealCanvasUnbounded315(session,record,round,total){
    const w=1120,h=790,canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    const {card,winner,elapsed,zoom,skipped}=record,theme=cardTheme(card),gold='#FFD700',accent=winner?gold:'#B99AEF';
    cavaleArcadeBackground(ctx,w,h,accent);
    drawGlassCard(ctx,148,34,w-296,106,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.92)',border:accent+'AA',lineWidth:2});
    cavaleText(ctx,'REGADEX ARCADE  /  CARTES ZOOM',w/2,58,18,'#FFE5A0');
    cavaleText(ctx,'CARTE RÉVÉLÉE  '+round+'/'+total,w/2,105,38,gold,780,true);
    drawGlassCard(ctx,66,164,420,570,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(11,10,25,.89)',border:theme.hex,glow:theme.glow,lineWidth:2});
    await drawCard(ctx,card,100,191,352,492,{border:theme.hex,glow:theme.glow,radius: ARCADE_CORNER_RADIUS});
    cavaleText(ctx,cavaleCardId(card)+'  •  '+card.rarity,276,707,19,theme.hex,382);
    drawGlassCard(ctx,515,164,540,570,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.92)',border:accent+'AA',lineWidth:2});
    drawWrappedLemonMilk(ctx,card.name,785,225,475,92,42,24,theme.hex);
    const player=winner?session.people.get(winner):null;
    if(winner){
        const avatar=await loadAvatar(player);
        const cx=515+540/2;
        const victories=session.scores.get(winner)||1;
        const ordinal=victories===1?'1ère':victories===2?'2nde':victories+'ème';
        cavaleText(ctx,'Trouvé par',cx,304,22,'#FFFFFF',470);
        drawAvatar(ctx,avatar,player,cx,412,77,gold);
        cavaleText(ctx,player?.name||'Membre',cx,520,31,'#FFFFFF',470);
        cavaleText(ctx,ordinal+' victoire !',cx,567,24,gold,470,true);
    }else{
        cavaleText(ctx,skipped?'MANCHE PASSÉE':'TEMPS ÉCOULÉ',785,386,37,gold,470,true);
        cavaleText(ctx,'AUCUN POINT ATTRIBUÉ',785,449,21,'#FFE5A0',470);
    }
    drawGlassCard(ctx,554,626,218,78,{radius: ARCADE_CORNER_RADIUS,fill:'#221838',border:'#70569B'});
    drawGlassCard(ctx,797,626,218,78,{radius: ARCADE_CORNER_RADIUS,fill:'#221838',border:'#70569B'});
    cavaleText(ctx,'TEMPS',663,644,13,'#FFE5A0');cavaleText(ctx,cavaleDuration(elapsed),663,678,27,gold,190);
    cavaleText(ctx,'INDICE',906,644,13,'#FFE5A0');cavaleText(ctx,(zoom+1)+' / '+CAVALE_ZOOM_LEVELS,906,678,27,gold,190);
    return encodeJpeg(canvas,.92);
}

async function cavaleFinalCanvas(...args) { return require('./render-limiter').limitRender(() => cavaleFinalCanvasUnbounded315(...args)); }
async function cavaleFinalCanvasUnbounded315(session,entries,records){
    const w=1600,shown=entries.filter(entry=>entry.rank<=3),gold='#FFD700';
    const won=shown.map(entry=>records.filter(record=>record.winner===entry.user).map(record=>record.card));
    const cols=3,cardW=116,cardH=162,cardRow=210,pw=444;
    const rankCounts=new Map();
    for(const entry of shown)rankCounts.set(entry.rank,(rankCounts.get(entry.rank)||0)+1);
    // Les ex æquo gardent leur vrai rang et tous apparaissent, sur une autre ligne si nécessaire.
    const panels=[];
    let offset=0,floor=860;
    for(let start=0;start<shown.length;start+=3){
        const group=shown.slice(start,start+3);
        const centers=group.length===1?[800]:group.length===2?[545,1055]:[800,310,1290];
        const base=600+offset,rows=Math.max(1,Math.ceil(Math.max(...won.slice(start,start+group.length).map(cards=>cards.length))/cols));
        floor=base+rows*cardRow+50;
        group.forEach((entry,i)=>panels.push({entry,index:start+i,cx:centers[i],offset,base,floor}));
        offset=floor+30-208;
    }
    const h=floor+160;
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    cavaleArcadeBackground(ctx,w,h,gold);
    // Projecteurs et confettis statiques, dans la même DA que le BMC.
    ctx.save();ctx.beginPath();ctx.rect(21,21,w-42,h-42);ctx.clip();
    for(const [source,target,spread,rgb,opacity] of [[315,450,235,'170,92,255',.30],[800,800,330,'255,216,110',.25],[1285,1150,235,'70,161,255',.29]]){
        const beam=ctx.createLinearGradient(source,145,target,floor);
        beam.addColorStop(0,'rgba('+rgb+','+opacity+')');beam.addColorStop(.62,'rgba('+rgb+','+(opacity*.36)+')');beam.addColorStop(1,'rgba('+rgb+',0)');
        ctx.beginPath();ctx.moveTo(source-11,145);ctx.lineTo(source+11,145);ctx.lineTo(target+spread,floor);ctx.lineTo(target-spread,floor);ctx.closePath();ctx.fillStyle=beam;ctx.fill();
    }
    const confettiCount=Math.min(300,Math.round(112*h/1090));
    for(let i=0;i<confettiCount;i++){
        const x=45+(i*197+31)%(w-90),y=172+(i*113+17)%Math.max(1,floor-185);
        ctx.save();ctx.translate(x,y);ctx.rotate((i*1.37)%Math.PI);
        ctx.globalAlpha=.27+(i%5)*.08;ctx.fillStyle=[gold,'#B65CFF','#33C9FF','#F58BDA'][i%4];
        if(i%9===0){ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=9;drawFivePointStar(ctx,0,0,5,2,ctx.fillStyle);}
        else ctx.fillRect(-2,-5,3+i%3,8+i%6);
        ctx.restore();
    }
    ctx.restore();
    drawGlassCard(ctx,272,37,1056,128,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.95)',border:gold,glow:'rgba(255,196,45,.35)',lineWidth:3});
    cavaleText(ctx,'REGADEX ARCADE  /  CARTES ZOOM',800,64,23,'#FFFFFF');
    cavaleText(ctx,'PODIUM FINAL',800,117,57,gold,970,true);
    const styles={1:{light:gold,dark:'#694516',y:208},2:{light:'#D8E9FC',dark:'#425575',y:242},3:{light:'#EFB38C',dark:'#70432C',y:266}};
    const avatars=await Promise.all(shown.map(entry=>loadAvatar(session.people.get(entry.user))));
    for(const {entry,index:i,cx,offset:rowOffset,base,floor:panelFloor} of panels){
        const player=session.people.get(entry.user),style=styles[entry.rank]||styles[3],y=style.y+rowOffset,x=cx-pw/2;
        // Panneau de classement façon borne Arcade : bord chromé, bandeau, gradins et cartes.
        const panel=ctx.createLinearGradient(x,y,x+pw,panelFloor);panel.addColorStop(0,'#1C152D');panel.addColorStop(.35,style.dark);panel.addColorStop(1,'#111021');
        drawGlassCard(ctx,x,y,pw,panelFloor-y,{radius: ARCADE_CORNER_RADIUS,fill:panel,border:style.light,glow:style.light+'55',lineWidth:3,glowBlur:22});
        drawGlassCard(ctx,x+13,y+13,pw-26,panelFloor-y-26,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,11,28,.89)',border:style.light+'55',lineWidth:1});
        const tied=rankCounts.get(entry.rank)>1;
        cavaleText(ctx,'#'+entry.rank+(tied?' EX ÆQUO':''),cx,y+43,tied?27:36,style.light,380,true);
        drawAvatar(ctx,avatars[i],player,cx,y+137,65,style.light);
        cavaleText(ctx,player?.name||'Membre',cx,y+233,30,style.light,392);
        cavaleText(ctx,entry.score+' CARTE'+(entry.score===1?'':'S')+' TROUVÉE'+(entry.score===1?'':'S'),cx,y+282,23,style.light,392,true);
        const cardAreaY=base-4;
        drawGlassCard(ctx,x+23,cardAreaY-27,pw-46,panelFloor-cardAreaY+5,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(7,8,21,.93)',border:style.light+'55'});
        cavaleText(ctx,'CARTES TROUVÉES',cx,cardAreaY-8,15,style.light,380);
        const cards=won[i];
        // Centrer verticalement une rangée unique (image, numéro et nom compris).
        const cardStart=cardAreaY+10;
        const contentBottom=panelFloor-22;
        const singleRowOffset=cards.length<=cols?Math.max(0,(contentBottom-cardStart-(cardH+36))/2):0;
        for(let j=0;j<cards.length;j++){
            const card=cards[j],theme=cardTheme(card),rowIndex=Math.floor(j/cols),col=j%cols;
            const inRow=Math.min(cols,cards.length-rowIndex*cols),cardX=cx-inRow*(cardW+12)/2+col*(cardW+12)+6,cardY=cardStart+singleRowOffset+rowIndex*cardRow;
            await drawCard(ctx,card,cardX,cardY,cardW,cardH,{border:theme.hex,glow:theme.glow,radius: ARCADE_CORNER_RADIUS});
            cavaleText(ctx,cavaleCardId(card),cardX+cardW/2,cardY+cardH+13,13,theme.hex,cardW);
            cavaleText(ctx,card.name,cardX+cardW/2,cardY+cardH+30,12,theme.hex,cardW+4);
        }
    }
    if(!shown.length)cavaleText(ctx,'AUCUNE CARTE TROUVÉE',800,480,43,'#FFE5A0',1300);
    const found=records.filter(record=>record.winner),fastest=found.length?found.reduce((best,record)=>record.elapsed<best.elapsed?record:best):null;
    const avg=found.length?found.reduce((sum,record)=>sum+record.elapsed,0)/found.length:null;
    const statsX=panels.length?Math.min(...panels.map(panel=>panel.cx-pw/2)):100;
    const statsRight=panels.length?Math.max(...panels.map(panel=>panel.cx+pw/2)):1500;
    const statsW=statsRight-statsX,statW=statsW/3;
    drawGlassCard(ctx,statsX,floor+21,statsW,112,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(12,10,26,.95)',border:gold,glow:'rgba(255,196,45,.35)',lineWidth:3});
    const stats=[['CARTES TROUVÉES',found.length+' / '+records.length],['MEILLEUR TEMPS',fastest?cavaleDuration(fastest.elapsed):'—'],['TEMPS MOYEN',avg===null?'—':cavaleDuration(avg)]];
    stats.forEach(([label,value],i)=>{const cx=statsX+statW*(i+.5);cavaleText(ctx,label,cx,floor+48,statW<200?14:18,'#FFE5A0',statW-16);cavaleText(ctx,value,cx,floor+93,statW<200?28:38,gold,statW-16,true);});
    // Un seul losange, au centre du bord supérieur.
    {
        const y=17;
        ctx.save();ctx.fillStyle='#F5D98E';ctx.shadowColor='rgba(255,199,62,.76)';ctx.shadowBlur=10;
        ctx.beginPath();ctx.moveTo(w/2,y-10);ctx.quadraticCurveTo(w/2+2,y-2,w/2+10,y);
        ctx.quadraticCurveTo(w/2+2,y+2,w/2,y+10);ctx.quadraticCurveTo(w/2-2,y+2,w/2-10,y);
        ctx.quadraticCurveTo(w/2-2,y-2,w/2,y-10);ctx.closePath();ctx.fill();ctx.restore();
    }
    return encodeJpeg(canvas,.92);
}

/** Podium final dédié au BMC : scène entièrement dessinée en Canvas, sans nouvel asset. */
async function bmcFinalPodiumCanvas(...args) { return require('./render-limiter').limitRender(() => bmcFinalPodiumCanvasUnbounded315(...args)); }
async function bmcFinalPodiumCanvasUnbounded315(session, entries, options = {}) {
    const width = 1600, floor = 805;
    const fmk=Boolean(options.fmk);
    const best = Array.isArray(options.best) ? options.best : [];
    const showcase = best[0];
    const height = showcase ? 1090 : 900;
    const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
    const gold = '#FFD700';
    const palette = {
        1: { light: '#FFF2A6', mid: '#FFD700', dark: '#805006', edge: '#FFD700', top: 245 },
        2: { light: '#F4F9FF', mid: '#B9D2F2', dark: '#40567D', edge: '#D8E9FC', top: 279 },
        3: { light: '#FFD7B3', mid: '#E69558', dark: '#784322', edge: '#EFB38C', top: 307 }
    };
    const gradient = (x1, y1, x2, y2, stops) => {
        const g = ctx.createLinearGradient(x1, y1, x2, y2);
        stops.forEach(([at, color]) => g.addColorStop(at, color));
        return g;
    };
    const pathFill = (points, fill, stroke = null, lineWidth = 1) => {
        ctx.beginPath();
        points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
    };
    const text = (value, x, y, size, color = '#FFFFFF', maxW = 1400, bold = true) => {
        ctx.save();
        ctx.font = (bold ? 'bold ' : '') + size + 'px "LemonMilk", "Sans"';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
        if (color === gold) { ctx.shadowColor = 'rgba(255,196,45,.48)'; ctx.shadowBlur = 6; }
        else if (color === '#F4F9FF' || color === '#FFD7B3') { ctx.shadowColor = color; ctx.shadowBlur = 5; }
        ctx.fillText(cleanCanvasText(String(value)), x, y, maxW);
        ctx.restore();
    };
    const line = (x1, y1, x2, y2, color, size = 1) => {
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
        ctx.strokeStyle = color; ctx.lineWidth = size; ctx.stroke();
    };
    const ring = (x, y, radius, stroke, weight = 2) => {
        ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = stroke; ctx.lineWidth = weight; ctx.stroke();
    };
    // Éclairage du théâtre et dégradé de fond.
    ctx.fillStyle = gradient(0, 0, width, height, fmk?[[0,'#1D160E'],[.42,'#493318'],[.75,'#211A18'],[1,'#0B0B13']]:[[0, '#100C24'], [0.42, '#28134C'], [0.75, '#111B36'], [1, '#080B1B']]);
    ctx.fillRect(0, 0, width, height);
    // Halos violets et bleu nuit issus de la palette de Cartes Zoom.
    for (const [x,y,r,color] of (fmk?[[250,300,770,'rgba(193,124,39,.32)'],[1300,360,760,'rgba(245,174,67,.28)'],[800,220,650,'rgba(255,215,100,.32)']]:[[250,300,770,'rgba(108,47,215,.48)'],[1300,360,760,'rgba(0,157,255,.28)'],[800,220,650,'rgba(181,71,244,.23)']])) {
        const halo=ctx.createRadialGradient(x,y,0,x,y,r);
        halo.addColorStop(0,color);halo.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=halo;ctx.fillRect(0,0,width,height);
    }
    // Rideaux en velours : plis et liserés dessinés directement.
    for (const side of [0, 1]) {
        ctx.save();
        if (side) { ctx.translate(width, 0); ctx.scale(-1, 1); }
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(290, 0);
        ctx.bezierCurveTo(270, 162, 163, 295, 101, 390);
        ctx.bezierCurveTo(146, 520, 195, 632, 210, 760);
        ctx.bezierCurveTo(220, 840, 240, height-60, 250, height);
        ctx.lineTo(0, height); ctx.closePath();
        ctx.save(); ctx.clip();
        ctx.fillStyle = gradient(0, 0, 290, 0, (fmk?[[0,'#1D1209'],[.28,'#86551C'],[.60,'#33200E'],[1,'#C7973C']]:[[0, '#1A0935'], [0.28, '#7829AB'], [0.60, '#34145F'], [1, '#A44CDE']]));
        ctx.fillRect(0, 0, 290, height);
        for (let i = 0; i < 10; i++) {
            const x = 14 + i * 31;
            ctx.fillStyle = gradient(x - 9, 0, x + 17, 0, [[0, 'rgba(0,0,0,0)'], [0.5, 'rgba(0,0,0,0.38)'], [1, 'rgba(219,168,255,0.16)']]);
            ctx.fillRect(x - 9, 0, 26, height);
        }
        // L'attache s'arrête sur le contour du velours, même avec son épaisseur.
        line(0, 390, 101, 390, '#E7B853', 5);
        ctx.restore();
        // Le cordon change le chemin courant : retracer seulement le bord intérieur.
        ctx.beginPath(); ctx.moveTo(290, 0);
        ctx.bezierCurveTo(270, 162, 163, 295, 101, 390);
        ctx.bezierCurveTo(146, 520, 195, 632, 210, 760);
        ctx.bezierCurveTo(220, 840, 240, height-60, 250, height);
        ctx.strokeStyle = fmk?'#D8AE56':'#AC65DC'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.restore();
    }
    // Projecteurs, sol brillant et géométrie de scène.
    for (const [source,target,spread,rgb,opacity] of (fmk?[[315,450,220,'255,186,75',.36],[800,800,320,'255,216,110',.40],[1285,1150,220,'255,186,75',.34]]:[[315,450,220,'170,92,255',.36],[800,800,320,'255,216,110',.32],[1285,1150,220,'70,161,255',.34]])) {
        const beam = gradient(source, 125, target, floor, [[0, 'rgba('+rgb+','+opacity+')'], [.62,'rgba('+rgb+','+(opacity*.36)+')'], [1, 'rgba('+rgb+',0)']]);
        pathFill([[source - 11, 140], [source + 11, 140], [target + spread, floor], [target - spread, floor]], beam);
    }
    ctx.fillStyle = gradient(0, 670, 0, height, (fmk?[[0,'rgba(24,18,12,0)'],[.45,'#33251B'],[1,'#100E14']]:[[0, 'rgba(18,12,32,0)'], [0.45, '#241741'], [1, '#0B0B20']]));
    ctx.fillRect(0, 670, width, height-670);
    for (let i = -5; i <= 5; i++) line(800 + i * 26, 686, 800 + i * 275*(height-686)/189, height, (fmk?'rgba(234,184,89,.19)':'rgba(149,112,235,0.19)'));
    for (let y=730;y<height;y+=55) line(95, y, 1505, y, (fmk?'rgba(234,184,89,.19)':'rgba(149,112,235,0.19)'));
    // Confettis déterministes pour ne pas modifier le rendu à chaque affichage.
    for (let i = 0; i < 112; i++) {
        const x = 105 + ((i * 197 + 31) % 1390), y = 172 + ((i * 113 + 17) % 545);
        ctx.save(); ctx.translate(x, y); ctx.rotate((i * 1.37) % Math.PI);
        ctx.globalAlpha = 0.27 + (i % 5) * 0.08;
        ctx.fillStyle = (fmk?[gold,'#ec4899','#34d399','#a78bfa']:[gold,'#B65CFF','#33C9FF','#F58BDA'])[i % 4];
        if(i%9===0){ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=9;drawFivePointStar(ctx,0,0,5,2,ctx.fillStyle);}
        else ctx.fillRect(-2, -5, 3 + i % 3, 8 + i % 6);
        ctx.restore();
    }
    // Cartouche titre, logo typographique et filet doré.
    drawGlassCard(ctx, 282, 29, 1036, 124, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(15,11,30,0.94)', border: gold, glow: 'rgba(255,196,45,.35)', lineWidth: 3 });
    text(fmk?'REGADEX ARCADE  /  FUCK • MARRY • KILL':'REGADEX ARCADE  /  BLANC MANGER CACA', 800, 58, 21, '#FFFFFF');
    text('PODIUM FINAL', 800, 108, 57, gold);
    // Rang réel, même hauteur pour les ex æquo ; premier au centre à trois personnes.
    const shown = entries.slice(0, 3);
    const centers = shown.length === 1 ? [800] : shown.length === 2 ? [550, 1050] : [800, 325, 1275];
    const avatars = await Promise.all(shown.map(entry => loadAvatar(session.people.get(entry.user))));
    for (let i = 0; i < shown.length; i++) {
        const entry = shown[i], player = session.people.get(entry.user);
        const style = palette[entry.rank] || palette[3];
        const cx=centers[i],top=style.top,w=shown.length===1?450:410,x=cx-w/2,h=floor-top;
        // Fenêtre Arcade plane : même rang, même couleur et même hauteur pour les ex æquo.
        const panel=gradient(x,top,x+w,floor,[[0,'#1C152D'],[.35,style.dark],[1,'#111021']]);
        drawGlassCard(ctx,x,top,w,h,{radius: ARCADE_CORNER_RADIUS,fill:panel,border:style.edge,glow:style.edge+'55',lineWidth:3,glowBlur:22});
        drawGlassCard(ctx,x+13,top+13,w-26,h-26,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,11,28,.89)',border:style.edge+'55',lineWidth:1});
        const tied=entries.filter(other=>other.rank===entry.rank).length>1;
        text('#'+entry.rank+(tied?' EX ÆQUO':''),cx,top+57,tied?34:48,entry.rank===1?gold:style.light,w-48);
        const avR=entry.rank===1?78:67,avY=top+205;
        const aura=ctx.createRadialGradient(cx,avY,avR*.75,cx,avY,avR+45);
        aura.addColorStop(0,style.mid+'AA');aura.addColorStop(1,style.mid+'00');
        ctx.fillStyle=aura;ctx.fillRect(cx-avR-46,avY-avR-46,(avR+46)*2,(avR+46)*2);
        ctx.save();ctx.shadowColor=style.edge;ctx.shadowBlur=13;
        ring(cx,avY,avR+12,style.edge,1.8);ctx.restore();
        ring(cx,avY,avR+19,style.mid+'99',1);
        drawAvatar(ctx,avatars[i],player,cx,avY,avR,style.edge);
        if(entry.rank===1){
            const cy=top-27;
            ctx.save();ctx.shadowColor='rgba(255,196,45,.78)';ctx.shadowBlur=14;
            pathFill([[cx-31,cy+14],[cx-38,cy-15],[cx-16,cy-2],[cx,cy-23],[cx+16,cy-2],[cx+38,cy-15],[cx+31,cy+14]],gradient(cx-35,cy,cx+35,cy,[[0,'#D99B12'],[.5,'#FFF4B0'],[1,'#FFD700']]),'#FFE8AA',1.5);
            line(cx-29,cy+19,cx+29,cy+19,gold,3);ctx.restore();
        }
        text(player?.name||'Membre',cx,top+330,29,'#FFFFFF',w-48);
        const scoreY=top+402;
        drawGlassCard(ctx,x+35,scoreY-32,w-70,64,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,11,28,.82)',border:style.edge+'88'});
        text(entry.score+' '+(options.unit||'pts'),cx,scoreY,36,entry.rank===1?gold:style.light,w-96);
    }
    if (!shown.length) text('AUCUN CLASSEMENT DISPONIBLE', 800, 470, 32, '#E2D6F1');
    // La meilleure réponse est affichée dans un panneau indépendant ; l’embed garde tous les ex æquo.
    if (showcase) {
        const y = 848, h = 212;
        drawGlassCard(ctx, 80, y, 1440, h, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(15,12,28,0.96)', border: gold, glow: 'rgba(255,196,45,.35)', lineWidth: 3 });
        drawFivePointStar(ctx, 120, y+36, 15, 7, gold);
        drawFivePointStar(ctx, 1480, y+36, 15, 7, gold);
        text(best.length > 1 ? 'MEILLEURES RÉPONSES EX ÆQUO  •  '+best.length+' RÉPONSES' : 'MEILLEURE RÉPONSE DE LA SESSION', 800, y+34, 24, gold, 1300);
        line(190, y+59, 1410, y+59, 'rgba(255,215,0,0.30)');
        drawBmcPhrase(ctx, bmcPhraseSegments(showcase.prompt, showcase.cards), 800, y+112, 1320, 88, 29, 17);
        const author = session.people.get(showcase.user)?.name || 'Membre';
        text(author+'  •  '+showcase.score+' '+(options.unit || 'pts')+(best.length>1?'  •  Autres réponses dans l’embed':''), 800, y+180, 19, '#D7C2E8', 1320, false);
    } else {
        text(fmk&&entries.length>shown.length?'CLASSEMENT COMPLET ET EX ÆQUO DANS LE RÉCAPITULATIF':'MERCI D’AVOIR JOUÉ !', 800, 861, 22, fmk?'#F5D98E':'#D7C2E8');
    }
    // Même double contour et halo doré que la notification Wishlist du marché.
    ctx.save(); ctx.strokeStyle = gold; ctx.lineWidth = 3;
    ctx.shadowColor = 'rgba(255,190,67,.78)'; ctx.shadowBlur = 17;
    drawRoundRect(ctx, 19, 16, width-38, height-32, ARCADE_CORNER_RADIUS); ctx.stroke(); ctx.restore();
    for (const y of [16, height-16]) {
        ctx.save(); ctx.fillStyle = '#F5D98E'; ctx.shadowColor = 'rgba(255,199,62,.76)'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.moveTo(800,y-10); ctx.quadraticCurveTo(802,y-2,810,y);
        ctx.quadraticCurveTo(802,y+2,800,y+10); ctx.quadraticCurveTo(798,y+2,790,y);
        ctx.quadraticCurveTo(798,y-2,800,y-10); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    return fmk?exportPng(canvas):encodeJpeg(canvas, 0.92);
}


// Résultats de manche BMC : fenêtres Arcade autonomes, textes natifs et illustrations proxy.
async function bmcRoundResultsCanvas(...args) { return require('./render-limiter').limitRender(() => bmcRoundResultsCanvasUnbounded315(...args)); }
async function bmcRoundResultsCanvasUnbounded315(session, entries, { continuation=false, tiedRanks=new Set(), page=0, pages=1 }={}){
    const width=1600, gold='#FFD700', margin=48, gap=28, panelH=744;
    const headerH=continuation?36:218, rowGap=28;
    const rows=Math.max(1,Math.ceil(entries.length/3));
    const height=headerH+rows*panelH+(rows-1)*rowGap+36;
    const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
    // Palette Cartes Zoom, sans projecteurs, confettis ni décor masqué par les fenêtres.
    const bg=ctx.createLinearGradient(0,0,width,height);
    bg.addColorStop(0,'#100C24');bg.addColorStop(.48,'#25143E');bg.addColorStop(1,'#080B1B');
    ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
    for(const [x,y,color] of [[width*.16,height*.25,'rgba(108,47,215,.46)'],[width*.82,height*.34,'rgba(0,157,255,.25)']]){
        const halo=ctx.createRadialGradient(x,y,0,x,y,width*.46);
        halo.addColorStop(0,color);halo.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=halo;ctx.fillRect(0,0,width,height);
    }
    ctx.save();ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.shadowColor='rgba(255,196,45,.78)';ctx.shadowBlur=15;
    drawRoundRect(ctx,17,17,width-34,height-34, ARCADE_CORNER_RADIUS);ctx.stroke();ctx.restore();
    // Les pages suivantes prolongent directement la grille de la première.
    if(!continuation){
        drawGlassCard(ctx,margin,34,width-2*margin,164,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,11,28,.94)',border:gold,glow:'rgba(255,196,45,.30)',lineWidth:3});
        cavaleText(ctx,'REGADEX ARCADE / BLANC MANGER CACA',width/2,61,22,'#FFFFFF',width-160);
        cavaleText(ctx,'MANCHE '+session.round+' • RÉSULTATS',width/2,103,43,gold,width-160,true);
        drawWrappedLemonMilk(ctx,session.prompt,width/2,158,width-190,64,26,17);
    }
    const styles={
        1:{edge:gold,text:gold,fill:'#694516'},
        2:{edge:'#D8E9FC',text:'#D8E9FC',fill:'#425575'},
        3:{edge:'#EFB38C',text:'#EFB38C',fill:'#70432C'}
    };
    const avatars=await Promise.all(entries.map(e=>loadAvatar(session.people.get(e.user))));
    for(let i=0;i<entries.length;i++){
        const entry=entries[i],player=session.people.get(entry.user),cards=entry.cards||[];
        const style=styles[entry.rank]||{edge:'#B99AEF',text:'#D6C1FF',fill:'#302044'};
        const rowIndex=Math.floor(i/3),col=i%3,cols=Math.min(3,entries.length-rowIndex*3);
        // Une ou deux fenêtres centrées, sans étirer inutilement les cartes.
        const panelW=cols===1?720:cols===2?660:(width-2*margin-2*gap)/3;
        const x=(width-cols*panelW-(cols-1)*gap)/2+col*(panelW+gap);
        const y=headerH+rowIndex*(panelH+rowGap),cx=x+panelW/2;
        // Un seul contour par joueur, légèrement lumineux, et un fond uni lisible.
        drawGlassCard(ctx,x,y,panelW,panelH,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,11,28,.94)',border:style.edge,glow:style.edge+'40',glowBlur:12,lineWidth:2.5});
        const tied=tiedRanks.has(entry.rank);
        cavaleText(ctx,'#'+entry.rank+(tied?' EX ÆQUO':''),cx,y+41,tied?27:34,style.text,panelW-48,true);
        const avR=52,avY=y+121;
        drawAvatar(ctx,avatars[i],player,cx,avY,avR,style.edge);
        cavaleText(ctx,player?.name||'Membre',cx,y+190,27,'#FFFFFF',panelW-52);
        drawGlassCard(ctx,cx-128,y+215,256,57,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(255,255,255,.045)',border:style.edge+'80'});
        cavaleText(ctx,entry.score+' PTS',cx,y+244,33,style.text,232,true);
        // La réponse complète dispose de sa propre fenêtre, avec les noms colorés.
        const phraseX=x+24,phraseW=panelW-48;
        drawGlassCard(ctx,phraseX,y+292,phraseW,126,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(8,10,23,.94)',border:style.edge+'80'});
        drawBmcPhrase(ctx,bmcPhraseSegments(session.prompt,cards),cx,y+355,phraseW-28,100,26,15);
        const count=cards.length,cardW=count===1?184:Math.min(170,(panelW-80-(count-1)*18)/Math.max(1,count));
        const cardH=Math.round(cardW*1.4),cardGap=18;
        // Images et légendes centrées dans la moitié inférieure du cartouche.
        const cardY=y+436+(258-cardH)/2;
        for(const [j,card] of cards.entries()){
            const cardX=cx+(j-(count-1)/2)*(cardW+cardGap),theme=cardTheme(card);
            await drawCard(ctx,card,cardX-cardW/2,cardY,cardW,cardH,{glow:theme.glow,border:theme.hex,radius: ARCADE_CORNER_RADIUS});
            cavaleText(ctx,bmcCardNumberLabel(card)+' • '+card.rarity,cardX,cardY+cardH+18,15,theme.hex,cardW+12);
        }
    }
    return encodeJpeg(canvas,.92);
}

async function resultsCanvas(...args) { return require('./render-limiter').limitRender(() => resultsCanvasUnbounded315(...args)); }
async function resultsCanvasUnbounded315(session, title, entries, options = {}) {
    if (session.game === 'vitrine' && options.podium && !options.cards) return bmcFinalPodiumCanvas(session, entries, options);
    const width = 1600;
    const stageHeight = 900;
    const showcase = options.podium && options.best?.length === 1 ? options.best[0] : null;
    const height = stageHeight;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const unit = options.unit || 'pts';
    const isVitrine = session.game === 'vitrine';
    const isFinalVitrinePodium = isVitrine && Boolean(options.podium && !options.cards);
    const bg = isVitrine ? await getVitrineBg(isFinalVitrinePodium) : await getPlayBgCanvas();
    const accent = options.accent || '#FFD20A';

    await stage(ctx, width, height, {
        bg,
        accent,
        blackBackdrop: isVitrine,
        bgOpacity: isVitrine ? 0.5 : 1,
        plainStage: isVitrine,
        darkGrayBg: false,
        noCornerStars: true
    });

    drawGlassCard(ctx, 48, 28, width - 96, options.prompt ? 114 : 88, {
        radius: ARCADE_CORNER_RADIUS,
        fill: isVitrine ? 'rgba(26, 28, 34, 0.90)' : 'rgba(12, 15, 26, 0.88)',
        border: isVitrine ? 'rgba(255, 255, 255, 0.22)' : accent,
        lineWidth: 2.5
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff7e9';
    ctx.font = 'bold 34px "LemonMilk", "Sans"';
    ctx.fillText(cleanCanvasText(title), width / 2, options.prompt ? 64 : 72, width - (isVitrine ? 160 : 220));
    if (!isVitrine) {
        const starY = 28 + (options.prompt ? 114 : 88) / 2;
        drawFivePointStar(ctx, 82, starY, 11, 5, accent, accent);
        drawFivePointStar(ctx, width - 82, starY, 11, 5, accent, accent);
    }

    if (options.prompt) {
        drawWrappedLemonMilk(ctx, options.prompt, width / 2, 114, width - 140, 48, 24, 17);
    }

    if (!entries.length) return encodeJpeg(canvas, 0.92);

    const avatars = await Promise.all(entries.map(entry => loadAvatar(session.people.get(entry.user))));
    const rankPalette = {
        1: { ring: '#FFD700', fill: 'rgba(42, 30, 10, 0.88)', border: '#FFD700', text: '#FFD700', glow: 'rgba(255, 215, 0, 0.35)' },
        2: { ring: '#D7DEEB', fill: 'rgba(26, 32, 48, 0.86)', border: '#D7DEEB', text: '#E2E8F0', glow: 'rgba(215, 222, 235, 0.30)' },
        3: { ring: '#CD7F32', fill: 'rgba(38, 24, 18, 0.86)', border: '#CD7F32', text: '#F4A261', glow: 'rgba(205, 127, 50, 0.35)' }
    };

    if (options.podium && !options.cards) {
        const podSlots = entries.length === 1
            ? [{ idx: 0, x: 520, y: 186, w: 560, h: 446 }]
            : entries.length === 2
                ? [{ idx: 0, x: 220, y: 182, w: 540, h: 452 }, { idx: 1, x: 840, y: 232, w: 540, h: 402 }]
                : [
                    { idx: 1, x: 74, y: 248, w: 438, h: 388 },
                    { idx: 0, x: 548, y: 170, w: 504, h: 466 },
                    { idx: 2, x: 1088, y: 274, w: 438, h: 362 }
                ];

        for (const pod of podSlots) {
            const entry = entries[pod.idx];
            if (!entry) continue;
            const player = session.people.get(entry.user);
            const first = entry.rank === 1;
            const style = rankPalette[entry.rank] || {
                ring: '#a78bfa',
                fill: 'rgba(26, 22, 46, 0.84)',
                border: 'rgba(167, 139, 250, 0.45)',
                text: '#ffffff'
            };

            drawGlassCard(ctx, pod.x, pod.y, pod.w, pod.h, {
                radius: ARCADE_CORNER_RADIUS,
                fill: style.fill,
                border: style.border,
                lineWidth: first ? 3 : 2,
                glow: isVitrine ? style.glow : null,
                glowBlur: 24
            });

            const cx = pod.x + pod.w / 2;
            const avR = isVitrine ? 56 : (first ? 66 : 52);
            const avY = pod.y + avR + 28;
            drawAvatar(ctx, avatars[pod.idx], player, cx, avY, avR, style.ring);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = style.text;
            ctx.font = 'bold ' + (first ? 24 : 20) + 'px "LemonMilk", "Sans"';
            ctx.fillText('#' + entry.rank + (first ? '  •  CHAMPION' : ''), cx, avY + avR + 40, pod.w - 40);

            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold ' + (first ? 32 : 26) + 'px "LemonMilk", "Sans"';
            ctx.fillText(cleanCanvasText(player?.name || 'Membre'), cx, avY + avR + 84, pod.w - 48);

            drawGlassCard(ctx, cx - 130, pod.y + pod.h - 92, 260, 58, {
                radius: ARCADE_CORNER_RADIUS,
                fill: 'rgba(255, 255, 255, 0.08)',
                border: style.border,
                lineWidth: 1.5
            });
            ctx.fillStyle = style.text;
            ctx.font = 'bold 30px "LemonMilk", "Sans"';
            ctx.fillText(cleanCanvasText(entry.score + ' ' + unit), cx, pod.y + pod.h - 63, 236);
        }

        const extraY = 664;
        if (showcase) {
            drawGlassCard(ctx, 48, extraY, width - 96, 194, {
                radius: ARCADE_CORNER_RADIUS,
                fill: isVitrine ? 'rgba(26, 28, 34, 0.92)' : 'rgba(16, 15, 32, 0.90)',
                border: '#FFD700',
                lineWidth: 2.5
            });
            if (!isVitrine) {
                drawFivePointStar(ctx, 96, extraY + 42, 13, 5, '#FFD700', '#FFD700');
                drawFivePointStar(ctx, width - 96, extraY + 42, 13, 5, '#FFD700', '#FFD700');
            }
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#FFD700';
            ctx.font = 'bold 24px "LemonMilk", "Sans"';
            ctx.fillText(cleanCanvasText('MEILLEURE RÉPONSE • ' + showcase.score + ' ' + unit), width / 2, extraY + 38, width - 220);
            drawWrappedLemonMilk(ctx, completePhrase(showcase.prompt, showcase.cards), width / 2, extraY + 120, width - 140, 112, 28, 17);
            const authorName = cleanCanvasText(session.people.get(showcase.user)?.name || 'Membre');
            ctx.save();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.font = 'italic 20px Sans';
            ctx.fillText('- ' + authorName, width / 2, extraY + 148, width - 160);
            ctx.restore();
        } else if (options.bonusCards?.length) {
            drawGlassCard(ctx, 48, extraY, width - 96, 194, {
                radius: ARCADE_CORNER_RADIUS,
                fill: 'rgba(14, 16, 28, 0.88)',
                border: accent,
                lineWidth: 2
            });
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = accent;
            ctx.font = 'bold 20px "LemonMilk", "Sans"';
            ctx.fillText(cleanCanvasText(options.bonusLabel || 'CARTES TROUVÉES'), 82, extraY + 40, 420);
            const list = options.bonusCards.slice(0, 5);
            const cW = 94;
            const cH = 132;
            const totalW = list.length * (cW + 18) - 18;
            const startX = width - 82 - totalW;
            await Promise.all(list.map((c, idx) => drawCard(ctx, c, startX + idx * (cW + 18), extraY + 30, cW, cH, {
                glow: cardTheme(c).glow, border: cardTheme(c).hex, radius: ARCADE_CORNER_RADIUS
            })));
        } else {
            const rest = options.standings?.slice(3, 7) || [];
            drawGlassCard(ctx, 48, extraY + 24, width - 96, 140, {
                radius: ARCADE_CORNER_RADIUS,
                fill: 'rgba(12, 15, 26, 0.86)',
                border: 'rgba(255, 255, 255, 0.16)',
                lineWidth: 1.5
            });
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#cbd5e1';
            ctx.font = 'bold 21px "LemonMilk", "Sans"';
            const summaryLine = rest.length
                ? rest.map(item => '#' + item.rank + ' ' + cleanCanvasText(session.people.get(item.user)?.name || 'Membre') + ' (' + item.score + ' ' + unit + ')').join('   •   ')
                : 'MERCI D’AVOIR JOUÉ SUR REGADEX ARCADE !';
            ctx.fillText(summaryLine, width / 2, extraY + 94, width - 160);
        }

        return encodeJpeg(canvas, 0.92);
    }

    const colW = (width - 96) / Math.max(1, entries.length);
    const positions = options.podium && entries.length === 3 ? [1, 0, 2] : entries.map((_, index) => index);

    for (const [index, entry] of entries.entries()) {
        const player = session.people.get(entry.user);
        const x = 48 + colW * (positions[index] + 0.5);
        const first = entry.rank === 1;
        const style = rankPalette[entry.rank] || (isVitrine
            ? { ring: '#94a3b8', fill: 'rgba(34, 37, 45, 0.88)', border: 'rgba(255, 255, 255, 0.22)', text: '#ffffff' }
            : { ring: '#a78bfa', fill: 'rgba(26, 22, 46, 0.84)', border: 'rgba(167, 139, 250, 0.45)', text: '#ffffff' });

        if (options.cards) {
            const cards = entry.cards || [];
            if (isVitrine && cards.length) {
                const phraseW = colW - 28;
                drawGlassCard(ctx, x - phraseW/2, 154, phraseW, 88, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(13,12,24,0.86)', border: 'rgba(0,188,212,0.45)' });
                drawBmcPhrase(ctx, bmcPhraseSegments(options.prompt || session.prompt, cards), x, 198, phraseW-26, 68, 23, 14);
                const w = cards.length === 1 ? 240 : Math.min(170, (colW-54)/2);
                const h = Math.round(w * 1.4), gap = 14;
                for (const [cardIndex, card] of cards.entries()) {
                    const cx = x + (cardIndex - (cards.length-1)/2) * (w+gap);
                    const y = 257 + (336-h)/2;
                    const theme = cardTheme(card);
                    await drawCard(ctx, card, cx-w/2, y, w, h, { glow: theme.glow, border: theme.hex, radius: ARCADE_CORNER_RADIUS });
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.font = 'bold 14px "LemonMilk", "Sans"'; ctx.fillStyle = theme.hex;
                    ctx.fillText(cleanCanvasText(bmcCardNumberLabel(card)+' • '+card.rarity), cx, y+h+18, w+12);
                }
            } else {
                for (let cardIndex = 0; cardIndex < cards.length; cardIndex++) {
                    const card = cards[cardIndex];
                    const w = isVitrine ? 160 : (first ? 168 : 146);
                    const t = cardTheme(card);
                    await drawCard(
                        ctx, card,
                        x - (cards.length * (w + 14) - 14) / 2 + cardIndex * (w + 14),
                        172, w, w * 1.4,
                        { glow: t.glow, border: t.hex, radius: ARCADE_CORNER_RADIUS }
                    );
                }
            }
        }

        const avatarR = isVitrine ? 46 : (first ? 54 : 44);
        const avatarY = isVitrine ? (options.cards ? 688 : 260) : (options.cards ? 496 : 240);
        drawAvatar(ctx, avatars[index], player, x, avatarY, avatarR, style.ring);
        const blockHeight = isVitrine ? (options.cards ? 122 : 140) : null;
        const top = isVitrine
            ? (options.cards ? stageHeight - 28 - blockHeight : avatarY + avatarR + 16)
            : (avatarY + (first ? 68 : 58));
        const finalBlockHeight = blockHeight || (stageHeight - 36 - top);
        const blockWidth = Math.min(390, colW - 28);

        drawGlassCard(ctx, x - blockWidth / 2, top, blockWidth, finalBlockHeight, {
            radius: ARCADE_CORNER_RADIUS,
            fill: style.fill,
            border: style.border,
            lineWidth: first ? 2.8 : 1.8
        });

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = style.text;
        ctx.font = 'bold 24px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText('#' + entry.rank + '  •  ' + (player?.name || 'Membre')), x, top + (isVitrine ? 18 : 20), blockWidth - 28);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold ' + (isVitrine ? 38 : 42) + 'px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(entry.score + ' ' + unit), x, top + (isVitrine ? 56 : 64), blockWidth - 28);
    }

    return encodeJpeg(canvas, 0.92);
}

function devineStats(state,now=Date.now()){
    return {
        questions:state.questionsAsked??state.log?.length??0,
        proposals:state.proposals??0,
        wrong:state.wrongProposals??0,
        elapsed:state.startedAt==null?null:Math.max(0,(state.finishedAt??now)-state.startedAt)
    };
}
function devineDuration(ms){
    if(ms===null)return '—';
    const seconds=Math.floor(Math.max(0,ms)/1000);
    return seconds>=60?Math.floor(seconds/60)+' MIN '+String(seconds%60).padStart(2,'0')+' S':seconds+' S';
}
function devineFrame(ctx,w,h,title){
    const gold='#FFD700';
    cavaleArcadeBackground(ctx,w,h,gold,{bottomStars:false});
    drawGlassCard(ctx,170,34,w-340,118,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.94)',border:gold,lineWidth:3,glow:'rgba(255,196,45,.28)'});
    cavaleText(ctx,'REGADEX ARCADE / DEVINE-CARTE',w/2,65,21,'#FFFFFF',w-400);
    cavaleText(ctx,title,w/2,111,44,gold,w-400,true);
    ctx.save();ctx.shadowColor=gold;ctx.shadowBlur=14;ctx.fillStyle='#FFE5A0';
    ctx.beginPath();ctx.moveTo(w/2,7);ctx.lineTo(w/2+10,17);ctx.lineTo(w/2,27);ctx.lineTo(w/2-10,17);ctx.closePath();ctx.fill();ctx.restore();
}
async function devineCardPanel(ctx,card,x,y,w,h){
    const theme=cardTheme(card);
    drawGlassCard(ctx,x,y,w,h,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(11,10,25,.89)',border:theme.hex,glow:theme.glow,lineWidth:2});
    const cardH=h-82,cardW=Math.min(w-56,cardH/1.4);
    await drawCard(ctx,card,x+(w-cardW)/2,y+22,cardW,cardW*1.4,{border:theme.hex,glow:theme.glow,radius: ARCADE_CORNER_RADIUS});
    cavaleText(ctx,bmcCardNumberLabel(card)+' • '+card.rarity,x+w/2,y+h-29,23,theme.hex,w-30);
}
async function devineSecretCanvas(...args) { return require('./render-limiter').limitRender(() => devineSecretCanvasUnbounded315(...args)); }
async function devineSecretCanvasUnbounded315(session){
    const card=session.state.card,theme=cardTheme(card),w=1440,h=960,gold='#FFD700';
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    devineFrame(ctx,w,h,'CARTE SECRÈTE');
    await devineCardPanel(ctx,card,60,180,508,716);
    drawGlassCard(ctx,596,180,784,716,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.88)',border:gold+'AA',lineWidth:2});
    drawWrappedLemonMilk(ctx,card.name,988,255,718,100,49,26,theme.hex);
    const normalized=DevineBots.key(card.name||card.baseName);
    const letters=[...normalized].filter(c=>/\p{L}/u.test(c)).length;
    const words=normalized?normalized.split(' ').length:0;
    const info=[['SET',cardSetLabel(card),'#FFFFFF'],['RARETÉ',card.rarity,theme.hex],
        ['TYPE',card.category||'—','#FFFFFF'],['NUMÉRO',cardNumberLabel(card),'#FFFFFF'],
        ['LETTRES',letters,'#FFFFFF'],['MOTS',words,'#FFFFFF']];
    for(const [i,[label,value,color]] of info.entries()){
        const x=626+(i%2)*365,y=326+Math.floor(i/2)*148;
        drawGlassCard(ctx,x,y,344,126,{radius: ARCADE_CORNER_RADIUS,fill:'#201832',border:'#70569B',lineWidth:1.5});
        cavaleText(ctx,label,x+172,y+32,20,'#D6C1FF',310);
        cavaleText(ctx,value,x+172,y+79,34,color,310);
    }
    cavaleText(ctx,'RÉSERVÉ AU RÔLE DE MAÎTRE.SSE DU JEU',988,849,22,'#D6C1FF',724);
    return encodeJpeg(canvas,.94);
}
async function devineVictoryCanvas(...args) { return require('./render-limiter').limitRender(() => devineVictoryCanvasUnbounded315(...args)); }
async function devineVictoryCanvasUnbounded315(session,winner){
    const state=session.state,card=state.card,gold='#FFD700',w=1440,h=960;
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    devineFrame(ctx,w,h,winner?'CARTE TROUVÉE !':'CARTE RÉVÉLÉE');
    await devineCardPanel(ctx,card,60,180,508,600);
    const x=596,y=180,pw=784,cx=x+pw/2;
    drawGlassCard(ctx,x,y,pw,600,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.90)',border:winner?gold:'#B99AEF',lineWidth:2});
    const winPlayer=winner?session.people.get(winner):null,mjPlayer=session.people.get(state.mj);
    const [winAv,mjAv]=await Promise.all([loadAvatar(winPlayer),loadAvatar(mjPlayer)]);
    if(winner){
        cavaleText(ctx,'TROUVÉE PAR',cx,239,28,'#FFFFFF',720);
        // Halo doré réservé au gagnant ; le portrait et le MJ restent inchangés.
        ctx.save();
        ctx.shadowColor='rgba(255,215,0,.92)';ctx.shadowBlur=24;
        ctx.strokeStyle=gold;ctx.lineWidth=5;
        ctx.beginPath();ctx.arc(cx,379,102,0,Math.PI*2);ctx.stroke();
        ctx.restore();
        drawAvatar(ctx,winAv,winPlayer,cx,379,100,gold);
        cavaleText(ctx,winPlayer?.name||'Membre',cx,516,42,'#FFFFFF',720);
    }else{
        const cy=350;
        ctx.save();ctx.strokeStyle='#B99AEF';ctx.fillStyle='#D6C1FF';ctx.lineWidth=5;ctx.shadowColor='#B99AEF';ctx.shadowBlur=14;
        ctx.beginPath();ctx.arc(cx,cy,62,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;
        for(const dx of [-20,20]){ctx.beginPath();ctx.arc(cx+dx,cy-12,5,0,Math.PI*2);ctx.fill();}
        ctx.beginPath();ctx.moveTo(cx-22,cy+21);ctx.lineTo(cx+22,cy+21);ctx.stroke();ctx.restore();
        cavaleText(ctx,'PERSONNE N’A TROUVÉ',cx,467,35,'#FFFFFF',720);
    }
    drawGlassCard(ctx,x+35,590,pw-70,148,{radius: ARCADE_CORNER_RADIUS,fill:'#201832',border:'#70569B',lineWidth:1.5});
    drawAvatar(ctx,mjAv,mjPlayer,x+116,664,52,'#B99AEF');
    cavaleText(ctx,'MAÎTRE.SSE DU JEU',x+442,633,21,'#D6C1FF',480);
    cavaleText(ctx,mjPlayer?.name||'MJ',x+442,686,32,'#FFFFFF',480);
    const stats=devineStats(state);
    drawGlassCard(ctx,60,808,w-120,116,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.95)',border:gold,lineWidth:3,glow:'rgba(255,196,45,.25)'});
    for(const [i,[label,value]] of [['QUESTIONS POSÉES',stats.questions],['DURÉE',devineDuration(stats.elapsed)],['PROPOSITIONS',stats.proposals]].entries()){
        const xx=60+(i+.5)*(w-120)/3;
        cavaleText(ctx,label,xx,838,20,'#FFFFFF',400);
        cavaleText(ctx,value,xx,885,39,gold,400,true);
    }
    return encodeJpeg(canvas,.94);
}

// Le visuel secret est généré une seule fois par carte et partagé seulement entre les vues privées du MJ.
async function devinePrivatePayload(session,title,description,components=[]){
    const state=session.state;
    if(!state.secretCanvasPromise){
        const pending=ArcadeVisuals.retryRender(()=>devineSecretCanvas(session));
        state.secretCanvasPromise=pending;
        pending.catch(()=>{if(state.secretCanvasPromise===pending)state.secretCanvasPromise=null;});
    }
    const page=embed(title,gameColor('devine')).setDescription(description);
    try{
        const image=await state.secretCanvasPromise;
        page.setImage('attachment://carte-secrete.jpg');
        return {embeds:[page],files:[new AttachmentBuilder(image,{name:'carte-secrete.jpg'})],components};
    }catch(error){
        console.warn('[PLAY] Canvas carte secrète :',error);
        try{const file=await cardFile(state.card);page.setImage('attachment://carte.png');return {embeds:[page],files:[file],components};}
        catch(fallbackError){console.warn('[PLAY] Carte secrète de secours :',fallbackError?.message||fallbackError);page.setDescription(cut(description+'\n\n**Carte secrète : '+escapeText(state.card.name)+'**',4096));return {embeds:[page],attachments:[],files:[],components};}
    }
}
function devineSecretControls315(session){
    const choice=String(session.state.secretChoice315||0);
    return [row(gameButton(session,'secretreroll','Changer de carte',ButtonStyle.Secondary,choice,'🔄'),gameButton(session,'secretready','Confirmer la carte',ButtonStyle.Success,choice,'✅'))];
}
function devineCanChoose315(state){return !state.startedAt&&(state.step==='mjReady'||(state.step==='stopVote'&&!state.pendingQuestion));}
function devineReroll315(session){
    const state=session.state,previous=state.card.id;
    const seen=new Set([...(state.secretSeen315||[]),previous]);
    const catalog=getPlayCatalog().filter(c=>c.id!==previous&&answerKey(c.baseName||c.name)!==answerKey(state.card.baseName||state.card.name));
    let pool=catalog.filter(c=>!seen.has(c.id));
    if(!pool.length){seen.clear();seen.add(previous);pool=catalog;}
    const next=sampleCards(1,new Set(),true,null,pool,session,'devine:cards')[0];
    if(!next)return false;
    state.card=next;state.secretSeen315=[...seen,next.id];state.secretChoice315=(state.secretChoice315||0)+1;
    state.secretCanvasPromise=null;checkpointArcade315(session);return true;
}
async function sendDevinePrivate(interaction,session,title,description,components=[]){
    // Double contrôle : aucun appel à un rendu secret pour un autre joueur.
    if(interaction.user.id!==session.state.mj)return privateResponse(interaction,'La carte secrète est réservée à la personne en charge du jeu.');
    await interaction.deferReply({flags:MessageFlags.Ephemeral});
    return interaction.editReply(ArcadeVisuals.embeddedPayload({attachments:[],...await devinePrivatePayload(session,title,description,components)}));
}

async function rankingVictoryCanvas(...args) { return require('./render-limiter').limitRender(() => rankingVictoryCanvasUnbounded315(...args)); }
async function rankingVictoryCanvasUnbounded315(session, leaders, votes) {
    const state = session.state;
    const W = 1600, H = 900;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    await stage(ctx, W, H, { accent: '#1abc9c', noCornerStars: true });

    drawGlassCard(ctx, 48, 28, W - 96, 114, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(12, 15, 26, 0.88)', border: '#1abc9c', lineWidth: 2.5 });
    drawFivePointStar(ctx, 90, 85, 11, 5, '#1abc9c', '#1abc9c');
    drawFivePointStar(ctx, W - 90, 85, 11, 5, '#1abc9c', '#1abc9c');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 32px "LemonMilk", "Sans"';
    ctx.fillText('LE CLASSEMENT IMPOSSIBLE  •  VICTOIRE !', W / 2, 64, W - 220);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '22px Sans';
    ctx.fillText(cleanCanvasText(state.prompt), W / 2, 108, W - 160);

    const voteCounts = new Map();
    for (const v of votes.values()) voteCounts.set(v, (voteCounts.get(v) || 0) + 1);
    const mainWinner = leaders[0];
    const winPlayer = session.people.get(mainWinner);
    const av = await loadAvatar(winPlayer);

    drawGlassCard(ctx, 48, 166, W - 96, 134, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(14, 24, 28, 0.88)', border: '#FFD700', lineWidth: 2.5 });
    drawAvatar(ctx, av, winPlayer, 138, 233, 46, '#FFD700');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFD700';
    ctx.font = 'bold 18px "LemonMilk", "Sans"';
    ctx.fillText(leaders.length > 1 ? 'GAGNANT.E.S EX ÆQUO' : 'MEILLEUR CLASSEMENT DÉFENDU', 210, 206);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px "LemonMilk", "Sans"';
    ctx.fillText(cleanCanvasText(leaders.map(id => session.people.get(id)?.name || 'Membre').join(' & ')), 210, 248, 950);

    const wVotes = voteCounts.get(mainWinner) || 0;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 28px "LemonMilk", "Sans"';
    ctx.fillText(wVotes + ' VOTE' + (wVotes > 1 ? 'S' : ''), W - 86, 233);

    const slot = state.slots.get(mainWinner);
    const cards = (slot?.order || []).map(cid => slot.cards.find(c => c.id === cid)).filter(Boolean);
    const rankColors = ['#FFD700', '#D7DEEB', '#CD7F32', '#1ABC9C'];
    const cardW = 248;
    const cardH = 347;
    const gap = 74;
    const totalW = cards.length * cardW + Math.max(0, cards.length - 1) * gap;
    const startX = Math.round((W - totalW) / 2);

    await Promise.all(cards.map(async (card, idx) => {
        const cx = startX + idx * (cardW + gap);
        const cy = 368;
        const rColor = rankColors[idx] || '#1abc9c';
        await drawCard(ctx, card, cx, cy, cardW, cardH, { glow: cardTheme(card).glow, border: rColor, radius: ARCADE_CORNER_RADIUS });
        drawGlassCard(ctx, cx + cardW / 2 - 44, cy - 22, 88, 36, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(12, 15, 26, 0.96)', border: rColor, lineWidth: 2.5 });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = rColor;
        ctx.font = 'bold 20px "LemonMilk", "Sans"';
        ctx.fillText('#' + (idx + 1), cx + cardW / 2, cy - 4);
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 21px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(card.name), cx + cardW / 2, cy + cardH + 14, cardW + 30);
    }));

    return encodeJpeg(canvas, 0.92);
}

async function fmkVictoryCanvas(...args) { return require('./render-limiter').limitRender(() => fmkVictoryCanvasUnbounded315(...args)); }
async function fmkVictoryCanvasUnbounded315(session, leaders, votes) {
    const winner=leaders[0];
    const count=[...votes.values()].filter(id=>id===winner).length;
    const names=leaders.map(id=>session.people.get(id)?.name||'Membre').join(' & ');
    const title=(leaders.length>1?'EX ÆQUO':'MEILLEURE JUSTIFICATION')+' • '+count+' VOTE'+(count>1?'S':'');
    return fmkPresenterCanvas(session,winner,session.state.slots.get(winner),0,0,{
        winner:true,title,name:names,summarySlots:session.state.slots,
        shownName:leaders.length>1?(session.people.get(winner)?.name||'Membre'):null
    });
}


async function sendBmcRoundResults(session,entries,footer){
    if(!entries.length)return;
    const counts=new Map();
    for(const entry of entries)counts.set(entry.rank,(counts.get(entry.rank)||0)+1);
    const tiedRanks=new Set([...counts].filter(([,n])=>n>1).map(([rank])=>rank));
    // Discord accepte au plus dix embeds/pièces jointes par message.
    // Les groupes dépassant 30 personnes utilisent plusieurs lignes par canvas.
    const groupSize=Math.max(3,Math.ceil(entries.length/10));
    const groups=[];
    for(let i=0;i<entries.length;i+=groupSize)groups.push(entries.slice(i,i+groupSize));
    const medals=['🥇','🥈','🥉'];
    const line=entry=>(medals[entry.rank-1]||'**#'+entry.rank+'**')+' · **'+escapeText(session.people.get(entry.user)?.name||'Membre')+'** — \x60'+entry.score+' pts\x60';
    const result=embed('Manche '+session.round+' • Résultats',gameColor('vitrine')).setAuthor({name:'RegaDex Arcade • Résultats'});
    // Un seul bloc de texte, au-dessus du premier canvas.
    result.setDescription(cut(entries.map(line).join('\n'),4096));
    const embeds=[result],files=[];
    for(const [page,group] of groups.entries()){
        const image=await bmcRoundResultsCanvas(session,group,{continuation:page>0,tiedRanks,page,pages:groups.length}).catch(error=>{
            console.warn('[PLAY] Canvas résultats de manche BMC :',error);return null;
        });
        if(!image)continue;
        const name='bmc-resultats-'+(page+1)+'.jpg';
        const visual=page===0?result:new EmbedBuilder().setColor(gameColor('vitrine'));
        visual.setImage('attachment://'+name);
        if(page>0)embeds.push(visual);
        files.push(new AttachmentBuilder(image,{name}));
    }
    if(footer)embeds[embeds.length-1].setFooter({text:footer});
    await sendArcadeVisual(session,{...silent({embeds,files,components:[]}),allowedMentions:{parse:[]}});
}

async function sendResult(session, title, entries, options = {}) {
    const unit = options.unit || 'pts';
    const result = embed(title, gameColor(session.game))
        .setAuthor({ name: 'RegaDex Arcade • Résultats' });
    const medals = ['🥇', '🥈', '🥉'];
    const lines = entries.map(entry => (medals[entry.rank - 1] || '**#' + entry.rank + '**') + ' · **' +
        escapeText(session.people.get(entry.user)?.name || 'Membre') + '** — `' + entry.score + ' ' + unit + '`');
    const description = [lines.join('\n'), options.description].filter(Boolean).join('\n' + SEP + '\n');
    if (description) result.setDescription(cut(description, 4096));
    if (options.footer) result.setFooter({ text: options.footer });
    let image = await resultsCanvas(session, title, entries, options).catch(error => {
        console.warn('[PLAY] Canvas des résultats :', error);
        return null;
    });
    if(options.podium){image=await arcadeRewardArt315(session,image);arcadeRewardField315(session,result);}
    if (image) result.setImage('attachment://resultats.jpg');
    const components = [...(options.components || [])];
    await sendArcadeVisual(session,{
        ...silent({
            embeds: [result],
            files: image ? [new AttachmentBuilder(image, { name: 'resultats.jpg' })] : [],
            components
        }),
        allowedMentions: { parse: [] }
    });
}

async function standingsPayload(session, lobbyId, page) {
    const results = session.results.get(lobbyId);
    const lines = [
        ...results.entries.map(entry => '**#' + entry.rank + '** · **' +
            escapeText(session.people.get(entry.user)?.name || 'Membre') + '** — `' + entry.score + ' pts`'),
        ...results.best.map(entry => '⭐ ' + escapeText(completePhrase(entry.prompt, entry.cards)) + ' — `' + entry.score + ' pts`')
    ];
    const pages = Math.max(1, Math.ceil(lines.length / 3));
    const safe = Math.max(0, Math.min(page, pages - 1));
    const view = embed('🏆 Blanc Manger Caca · Classement', gameColor('vitrine'))
        .setAuthor({ name: 'RegaDex · Classement complet' })
        .setDescription(lines.slice(safe * 3, (safe + 1) * 3).join('\n') || 'Tout le classement figure sur le podium.')
        .setFooter({ text: 'Page ' + (safe + 1) + '/' + pages });
    const entries = results.entries.slice(safe * 3, (safe + 1) * 3);
    const image = entries.length ? await resultsCanvas(session, 'Blanc Manger Caca · Classement', entries)
        .catch(error => { console.warn('[PLAY] Canvas du classement :', error); return null; }) : null;
    if (image) view.setImage('attachment://classement.jpg');
    return {
        embeds: [view], attachments: [], files: image ? [new AttachmentBuilder(image, { name: 'classement.jpg' })] : [],
        components: pages > 1 ? [row(
            button(controlId(session, 'standing', lobbyId, safe - 1), 'Précédent', ButtonStyle.Secondary, '⬅️').setDisabled(safe === 0),
            button(controlId(session, 'standing', lobbyId, safe + 1), 'Suivant', ButtonStyle.Secondary, '➡️').setDisabled(safe === pages - 1)
        )] : []
    };
}

const BINDER_SIZES = ['4', '8', '18', '36'];

async function showBinder(interaction, session, action, parts, pickContext = null) {
    const saved=scheduleState.binderPrefs315?.[interaction.user.id];
    if(['binder','pbinder'].includes(action)&&saved)parts=[saved.set,0,saved.theme,saved.size,saved.category,saved.rarity];
    const [rawSet, rawPage, rawTheme, rawSize, rawCategory, rawRarity] = parts;
    const category=['complet','Personnages','Items','Références'].includes(rawCategory)?rawCategory:'complet';
    const rarity=['all','C','R','E','L'].includes(rawRarity)?rawRarity:'all';
    const set = Number(rawSet) || 1;
    const page = Number(rawPage) || 0;
    const theme = rawTheme === 'W' ? 'W' : 'B';
    const size = BINDER_SIZES.includes(rawSize) ? rawSize : '18';

    if (action === 'binder'||action==='pbinder') await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    else await interaction.deferUpdate();

    const result = await renderPlayBinder(interaction.member||interaction.user, set, page, theme, size, category, rarity);
    const curSize = BINDER_SIZES.includes(result.perPageMode) ? result.perPageMode : size;
    if(!session.test){const uid=interaction.user.id,next={set:result.set,theme,size:curSize,category,rarity};scheduleState.binderPrefs315||={};if(JSON.stringify(scheduleState.binderPrefs315[uid])!==JSON.stringify(next)){scheduleState.binderPrefs315[uid]=next;try{saveScheduleState();}catch(e){console.warn('[PLAY] Préférences classeur :',e.message);}}}
    const curIdx = BINDER_SIZES.indexOf(curSize);
    const biggerSize = BINDER_SIZES[Math.max(0, curIdx - 1)];
    const smallerSize = BINDER_SIZES[Math.min(BINDER_SIZES.length - 1, curIdx + 1)];
    const biggerPage = Math.floor((result.page * Number(curSize)) / Number(biggerSize));
    const smallerPage = Math.floor((result.page * Number(curSize)) / Number(smallerSize));

    const navAction = pickContext ? 'pbrowse' : 'browse';
    const setAction = pickContext ? 'pbinderset' : 'binderset';
    const ctxParts = pickContext ? [pickContext.lobbyId, pickContext.round, pickContext.owner] : [];

    const view = embed('📖 RegaDex • Classeur des mini-jeux', gameColor(session.game))
        .setAuthor({ name: 'Cartes classiques éligibles (hors Holo, Full Art & Négative)' })
        .setDescription('**' + escapeText(result.setName) + '** • Grille **' + curSize + '** cartes/page')
        .setImage('attachment://classeur.jpg')
        .setFooter({ text: 'Page ' + (result.page + 1) + '/' + result.totalPages + ' • Thème ' + (theme === 'W' ? 'Clair' : 'Nuit') });
    const components = [row(
        button(controlId(session, navAction, ...ctxParts, result.set, result.page - 1, theme, curSize, category, rarity), 'Précédente', ButtonStyle.Secondary, '⬅️').setDisabled(result.page === 0),
        button(controlId(session, navAction, ...ctxParts, result.set, result.page + 1, theme, curSize, category, rarity), 'Suivante', ButtonStyle.Secondary, '➡️').setDisabled(result.page + 1 >= result.totalPages),
        button(controlId(session, navAction, ...ctxParts, result.set, biggerPage, theme, biggerSize, category, rarity), 'Agrandir', ButtonStyle.Primary, '🔍').setDisabled(curIdx === 0),
        button(controlId(session, navAction, ...ctxParts, result.set, smallerPage, theme, smallerSize, category, rarity), 'Réduire', ButtonStyle.Secondary, '🔎').setDisabled(curIdx === BINDER_SIZES.length - 1),
        button(controlId(session, navAction, ...ctxParts, result.set, result.page, theme === 'W' ? 'B' : 'W', curSize, category, rarity), 'Thème', ButtonStyle.Secondary, '🎨')
    )];
    if (result.sets.length > 1) components.push(row(new StringSelectMenuBuilder().setCustomId(controlId(session, setAction, ...ctxParts, theme, curSize, category, rarity))
        .setPlaceholder('Changer de set').addOptions(result.sets.map(item => ({ label: item.name, value: String(item.id), default: item.id === result.set })))));
    if(!pickContext){
        components.push(row(new StringSelectMenuBuilder().setCustomId(controlId(session,'binderfilter',result.set,theme,curSize,category,rarity)).setPlaceholder('Filtrer les cartes').addOptions([
            ...[['complet','Toutes catégories'],['Personnages','Personnages'],['Items','Items'],['Références','Références']].map(([value,label])=>({label,value:'cat-'+value,description:category===value?'Actuel':'Catégorie'})),
            ...[['all','Toutes raretés'],['C','Communes'],['R','Rares'],['E','Épiques'],['L','Légendaires']].map(([value,label])=>({label,value:'rar-'+value,description:rarity===value?'Actuel':'Rareté'}))
        ])));
    }
    if (pickContext) {
        components.push(row(button(controlId(session, 'pback', ...ctxParts), 'Retour', ButtonStyle.Secondary, '⬅️')));
    }
    await interaction.editReply(ArcadeVisuals.embeddedPayload({
        embeds: [view], components, attachments: [], files: [new AttachmentBuilder(result.buffer, { name: 'classeur.jpg' })]
    }));
}

async function menuInteraction(interaction, action, menu) {
    if (interaction.user.id !== menu.owner) return privateResponse(interaction, 'Ce menu appartient à la personne qui a lancé la commande.');
    if (menu.launching) return privateResponse(interaction, 'La session est déjà en cours d’ouverture.');
    switch (action) {
        case 'menu': { menu.sunday = false; return interaction.update(chooseGameMenu(menu)); }
        case 'guide': return interaction.update(chooseGameMenu(menu, 'all'));
        case 'guidegame': return interaction.update(chooseGameMenu(menu, interaction.values[0]));
        case 'game':
            if (interaction.values && GUIDES[interaction.values[0]]) {
                menu.game = interaction.values[0];
                if (menu.test) {
                    const minBots = menu.game === 'undercover' ? MIN_PLAYERS.undercover - 1 : 1;
                    menu.botCount = Math.min(TEST_NAMES.length, Math.max(minBots, (MIN_PLAYERS[menu.game] || 1) - 1, menu.botCount || 2));
                    menu.startRound = 1;
                }
            }
            return menu.game ? interaction.update(launchMenu(menu)) : interaction.update(chooseGameMenu(menu));
        case 'bots': {
            const amount = Number(interaction.values?.[0]);
            const minBots = menu.game === 'undercover' ? MIN_PLAYERS.undercover - 1 : 1;
            if (menu.test && menu.game && Number.isInteger(amount) && amount >= minBots && amount <= TEST_NAMES.length) {
                menu.botCount = amount;
                return interaction.update(launchMenu(menu));
            }
            return privateResponse(interaction, 'Choisis le nombre de bots requis pour ce jeu.');
        }
        case 'startround': {
            const chosen = Number(interaction.values?.[0]);
            if (menu.test && menu.game && Number.isInteger(chosen) && chosen >= 1 && chosen <= gameRoundCount(menu.game)) {
                menu.startRound = chosen;
                return interaction.update(launchMenu(menu));
            }
            return privateResponse(interaction, 'Manche invalide.');
        }
        case 'sundaytest': {
            if (!menu.test) return privateResponse(interaction, 'Cette option est réservée au mode test.');
            menu.sunday = true; menu.game = 'vitrine'; menu.startRound = 1;
            menu.botCount = Math.min(TEST_NAMES.length, Math.max(1, Number(menu.botCount) || 2));
            return interaction.update(launchMenu(menu));
        }
        case 'starttest': {
            if (!menu.test || !menu.game) return privateResponse(interaction, 'Ce lancement est indisponible.');
            const minBots = menu.game === 'undercover' ? MIN_PLAYERS.undercover - 1 : 1;
            const botsCount = Math.min(TEST_NAMES.length, Math.max(minBots, Number(menu.botCount) || 2));
            const startRound = (menu.game === 'vitrine' || menu.game === 'cavale')
                ? Math.min(gameRoundCount(menu.game), Math.max(1, Number(menu.startRound) || 1))
                : 1;
            return createSession(interaction, menu, null, botsCount, startRound, Boolean(menu.sunday));
        }
        case 'open': return !menu.test && menu.game ? createSession(interaction, menu) :
            privateResponse(interaction, 'Ce lancement est indisponible.');
        case 'invite': {
            if (menu.test || !menu.game) return privateResponse(interaction, 'Ce lancement est indisponible.');
            const users = new UserSelectMenuBuilder().setCustomId(idFor('inviteusers', menu.id))
                .setPlaceholder('Choisir les membres invité.e.s').setMinValues(1).setMaxValues(25);
            return interaction.update({
                embeds: [embed('🎟️ Sur invitation', gameColor(menu.game)).setDescription('Sélectionne les membres qui pourront jouer.')],
                components: [row(users), row(button(idFor('game', menu.id), 'Retour', ButtonStyle.Secondary, '⬅️'))]
            });
        }
        case 'inviteusers': return !menu.test && menu.game ? createSession(interaction, menu, new Set([menu.owner, ...interaction.values])) :
            privateResponse(interaction, 'Ce lancement est indisponible.');
        default: return privateResponse(interaction, 'Ce bouton a expiré.');
    }
}

async function rateResponse(interaction, session, parts) {
    const respond=content=>interaction.deferred?interaction.editReply({content}):privateResponse(interaction,content);
    if (session.stopVoteActive) return respond('⏸️ La partie est en pause pendant le vote d’arrêt (`!stop`).');
    const [lobbyId, round, index, rating] = parts;
    const voteIdx = Number(index);
    if (session.phase !== 'rating' || Number(lobbyId) !== session.lobbyId || Number(round) !== session.round ||
        voteIdx !== session.voteIndex || Date.now() >= session.deadline) return respond('Vote clos pour cette réponse.');
    const id = interaction.user.id;
    const entry = session.entries[session.voteIndex];
    if (id === entry.user || (!session.players.has(id) && !session.pending.has(id)))
        return respond('Tu ne peux pas noter cette réponse.');
    const previousNote=entry.votes.get(id);
    if (session.game === 'vitrine') session.bmcInteractions?.set(id, interaction);
    const note = RATINGS.find(item => item[0] === rating);
    if (!note) return respond('Note inconnue.');
    if (rating === 'love' && previousNote!==100 && session.loveUsed.has(id)) return respond('Tu as déjà utilisé **J’adore !** pendant cette manche.');
    if(previousNote===100&&rating!=='love')session.loveUsed.delete(id);
    if (rating === 'love') session.loveUsed.add(id);
    entry.votes.set(id, note[2]);
    markArcadeActivity315(session,id);
    touchInteraction(session, interaction);
    const prefix = note[4] ? note[4] + ' ' : '';
    await respond(prefix + '**' + note[1] + '** enregistré (`' + (note[2] > 0 ? '+' : '') + note[2] + ' pts`).');
    await refreshBmcRating(session);

}

async function registerPrivatePanel315(session,user,kind,interaction){
    if(session.test||session.canvasPreview)return;
    session.privatePanels315||=new Map();const key=kind+':'+user,old=session.privatePanels315.get(key);
    const msg=await interaction.fetchReply().catch(()=>null);if(!msg?.id)return;
    session.privatePanels315.set(key,{id:msg.id,interaction,lobby:session.lobbyId,round:session.round,revision:session.state?.revision});
    if(old&&old.id!==msg.id)await old.interaction.editReply({components:[]}).catch(()=>{});
}
function isOldPrivatePanel315(session,user,kind,interaction){
    const p=session.privatePanels315?.get(kind+':'+user);
    return Boolean(p&&p.lobby===session.lobbyId&&p.round===session.round&&p.revision===session.state?.revision&&interaction.message?.flags?.has(MessageFlags.Ephemeral)&&interaction.message.id!==p.id);
}
async function pickInteraction(interaction, session, action, parts) {
    if (session.stopVoteActive) return privateResponse(interaction, '⏸️ La partie est en pause pendant le vote d’arrêt (`!stop`).');
    const id = interaction.user.id;
    const [lobbyId, round, owner] = parts;
    if (session.phase !== 'pick' || Number(lobbyId) !== session.lobbyId || Number(round) !== session.round || Date.now() >= session.deadline)
        return privateResponse(interaction, 'La sélection de cette manche est terminée.');
    if (!session.players.has(id) || !session.roundPlayers.has(id) || (owner && owner !== id)) return privateResponse(interaction, 'Cette sélection ne t’est pas ouverte.');
    if(action!=='pick'&&action!=='back'&&isOldPrivatePanel315(session,id,'bmc',interaction))return privateResponse(interaction,'Ce panneau a été remplacé. Utilise le dernier menu.');
    let draft = session.drafts.get(id);
    if (!draft) {
        draft = { query: '', page: 0, cards: [] };
        session.drafts.set(id, draft);
    }
    touchInteraction(session, interaction);
    session.bmcInteractions?.set(id, interaction);
    const isEphemeralMsg = Boolean(interaction.message?.flags?.has(MessageFlags.Ephemeral));

    if (action === 'pick') {
        if (session.answers.has(id)) return privateResponse(interaction, 'Ta réponse est déjà verrouillée pour cette manche.');
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await interaction.editReply(ArcadeVisuals.embeddedPayload(await draftPayload(session, id, draft)));return registerPrivatePanel315(session,id,'bmc',interaction);
    }
    if(action==='redrawdeck'){
        if(session.answers.has(id)||session.bmcRedrawn315?.has(id))return privateResponse(interaction,'Le changement de deck est indisponible.');
        const payload={embeds:[embed('🔄 Changer de deck ?',gameColor('vitrine')).setDescription('Cette action utilise ton unique changement de deck de la partie.')],attachments:[],components:[row(button(controlId(session,'redrawconfirm',session.lobbyId,session.round,id),'Confirmer',ButtonStyle.Danger),button(controlId(session,'redrawcancel',session.lobbyId,session.round,id),'Annuler',ButtonStyle.Secondary))]};
        if(interaction.deferred||interaction.replied)return interaction.editReply(payload);
        return isEphemeralMsg?interaction.update(payload):interaction.reply({...payload,flags:MessageFlags.Ephemeral});
    }
    if(action==='redrawcancel'){if(!interaction.deferred&&!interaction.replied)await interaction.deferUpdate();return interaction.editReply(ArcadeVisuals.embeddedPayload(await draftPayload(session,id,draft)));}
    if(action==='redrawconfirm'){
        session.bmcRedrawn315 ||= new Set();
        if(session.answers.has(id)||session.bmcRedrawn315.has(id))return privateResponse(interaction,'Le changement de deck est indisponible.');
        const seen=bmcSeenSet(session,id),pool=playCatalog(session).filter(c=>c.rarity!=='Full Art'&&c.rarity!=='Négative');
        if(BMC_CATEGORIES.some(cat=>pool.filter(c=>c.category===cat&&!seen.has(c.id)&&!arcadeFnaf315(c)).length<BMC_DECK_SIZE))return privateResponse(interaction,'Il ne reste pas assez de nouvelles cartes pour renouveler ton deck.');
        if(!interaction.deferred&&!interaction.replied){if(isEphemeralMsg)await interaction.deferUpdate();else await interaction.deferReply({flags:MessageFlags.Ephemeral});}
        session.bmcRedrawn315.add(id);session.bmcDecks.set(id,{Personnages:[],Items:[]});
        await ensureBmcDecks(session,[id]);session.bmcDraftDeckImages?.delete(id);draft.cards=[];draft.query='';draft.page=0;
        checkpointArcade315(session);return interaction.editReply(ArcadeVisuals.embeddedPayload(await draftPayload(session,id,draft)));
    }
    if (action === 'query') {
        return interaction.showModal(searchModal(session, id, draft));
    }
    if (action === 'search') {
        draft.query = interaction.fields.getTextInputValue('query').trim();
        draft.page = 0;
        if(isEphemeralMsg) await interaction.deferUpdate();
        else await interaction.deferReply({flags:MessageFlags.Ephemeral});
        return interaction.editReply(ArcadeVisuals.embeddedPayload(await draftPayload(session,id,draft)));
    }
    if (action === 'clearfilter') {
        draft.query = '';
        draft.page = 0;
    }
    if (action === 'prev') draft.page--;
    if (action === 'next') draft.page++;
    if (action === 'clear') draft.cards = [];
    if (action === 'swap') draft.cards.reverse();
    if (action === 'card') {
        const selected = interaction.values[0];
        if (playingCards(session, id, draft).some(card => card.id === selected)) {
            if (session.holes === 1) {
                draft.cards = [selected];
                draft.query = '';
                draft.page = 0;
            } else if (draft.cards.length < session.holes) {
                draft.cards.push(selected);
                draft.query = '';
                draft.page = 0;
            }
        }
    }
    if (action === 'lock') {
        if (session.answers.has(id)) return privateResponse(interaction, 'Ta réponse est déjà verrouillée pour cette manche.');
        const owned = playCardsFor(session, id);
        const selected = draft.cards.map(cardId => owned.find(card => card.id === cardId));
        if (selected.length !== session.holes || selected.some(card => !card) || new Set(draft.cards).size !== session.holes) return privateResponse(interaction, 'Choisis des cartes distinctes parmi les catégories autorisées pour cette phrase.');
        if(!interaction.deferred&&!interaction.replied){
            if(isEphemeralMsg)await interaction.deferUpdate();else await interaction.deferReply({flags:MessageFlags.Ephemeral});
            fmkAcknowledgements.set(interaction,isEphemeralMsg?'update':'reply');
        }
        if(session.phase!=='pick'||Number(round)!==session.round||session.answers.has(id)||Date.now()>=session.deadline)return privateResponse(interaction,'Cette sélection est déjà terminée.');
        session.answers.set(id, { user: id, cards: selected, votes: new Map(), score: 0 });
        markArcadeActivity315(session,id);
        const hand = session.bmcDecks.get(id);
        for (const card of selected) {
            const list = hand?.[card.category];
            if (list) { const at = list.findIndex(item => item.id === card.id); if (at >= 0) list.splice(at, 1); }
        }
        const confirmImage = await phraseCanvas(session.prompt, selected).catch(error=>{console.warn('[PLAY] Confirmation BMC :',error);return null;});
        const confirmPayload = {
            embeds: [embed('✅ Réponse enregistrée (secrète)', gameColor('vitrine'))
                .setDescription('Ta réponse est enregistrée et restera anonyme jusqu’au vote.')
                ],
            components: [], attachments: [], files: []
        };
        if(confirmImage){confirmPayload.embeds[0].setImage('attachment://phrase.png');confirmPayload.files=[new AttachmentBuilder(confirmImage,{name:'phrase.png'})];}
        await interaction.editReply(ArcadeVisuals.embeddedPayload(confirmPayload)).catch(error=>console.warn('[PLAY] Confirmation BMC :',error));
        if (ArcadeQol.allDone(session.roundPlayers,session.afk315,session.answers)) await startRatings(session);
        else await editPlayMessage(session, session.board, await pickPayload(session));
        return;
    }
    if(isEphemeralMsg) await interaction.deferUpdate();
    else await interaction.deferReply({flags:MessageFlags.Ephemeral});
    return interaction.editReply(ArcadeVisuals.embeddedPayload(await draftPayload(session,id,draft)));
}

function qolStatePayload315(session,user){
    const state=session.state||{},slot=state.slots?.get(user),inv=state.investigators?.get(user),fields=[];
    if(session.scores?.has(user))fields.push('**Score :** '+session.scores.get(user));
    if(session.phase==='pick'){const draft=session.drafts?.get(user);fields.push('**Réponse :** '+(session.answers?.has(user)?'validée':(draft?.cards?.length||0)+'/'+session.holes+' cartes — à valider'));}
    if(session.phase==='rating'){const e=session.entries?.[session.voteIndex];fields.push('**Note :** '+(e?.user===user?'ta réponse':e?.votes.has(user)?'enregistrée, modifiable':'à donner'));}
    if(state.step==='socialChoices'&&slot)fields.push('**Choix :** '+slot.order.length+'/'+slot.cards.length+' · '+(isSlotReady(state,slot)?'validés':slot.locked?'justifications à valider':'à valider'));
    if(inv)fields.push('**Questions restantes :** '+inv.left);
    if(state.alive)fields.push('**État :** '+(state.alive.has(user)?'En jeu':'Éliminé.e'));
    if(state.step==='undercoverVote'&&state.voters.has(user))fields.push('**Vote :** '+(state.votes.has(user)?'enregistré':'à donner'));
    if(state.step==='undercoverFinal'&&state.finalVoters.has(user))fields.push('**Vote final :** '+(state.finalVotes.has(user)?'enregistré':'à donner'));
    if(state.step==='guess')fields.push('**Carte :** '+(state.index+1)+'/'+state.cards.length+' · indice '+(state.zoom+1)+'/5');
    if(state.step==='presenting'&&state.kind==='fmk')fields.push('**Continuer :** '+(state.fmkContinueVotes?.has(user)?'voté':'non voté'));
    if(session.phase==='ballot'&&session.ballot?.voters.has(user))fields.push('**Vote :** '+(session.ballot.votes.has(user)?'enregistré':'à donner'));
    fields.push('**Mode AFK :** '+(session.afk315?.has(user)?'Activé':'Désactivé'));
    if(session.deadline>Date.now())fields.push('**Fin de l’étape :** '+expiry(session.deadline));
    return {embeds:[embed('📊 Mon état • '+GUIDES[session.game][0],gameColor(session.game)).setDescription(fields.join('\n'))],components:[row(button(controlId(session,'qolafk',session.lobbyId),session.afk315?.has(user)?'Revenir':'Être AFK',ButtonStyle.Secondary,'💤'),button(controlId(session,'qolhistory',session.lobbyId),'Mes parties',ButtonStyle.Secondary,'📚'),qolCloseButton(idFor('qolclose',user)))]};
}
async function refreshAfk315(session){
    if(session.stopVoteActive)return;
    const st=session.state||{};
    if(session.phase==='rating')return refreshBmcRating(session);
    if(session.phase==='pick'&&session.answers.size&&ArcadeQol.allDone(session.roundPlayers,session.afk315,session.answers))return startRatings(session);
    if(session.phase==='ballot'&&!session.ballot.publicGameVote&&session.ballot.votes.size&&ArcadeQol.allDone(session.ballot.voters,session.afk315,session.ballot.votes)&&session.ballot.canFinishEarly(session.ballot.votes))return finishBallot(session,session.ballot);
    if(st.step==='guess')return refreshZoomVotes315(session);
    if(st.step==='socialChoices'&&socialAllReady(st,session)&&[...st.slots.values()].some(slot=>isSlotReady(st,slot)))return finishSocialChoices(session);
    if(st.step==='presenting'&&st.kind==='fmk')return refreshFmkContinue(session);
    if(st.step==='undercoverVote'){if(st.votes.size&&ArcadeQol.allDone(st.voters,session.afk315,st.votes))return finishUndercoverVote(session);return undercoverRefreshVote(session);}
    if(st.step==='undercoverFinal'){if(st.finalVotes.size&&ArcadeQol.allDone(st.finalVoters,session.afk315,st.finalVotes))return finishUndercoverFinalVote(session);return undercoverRefreshFinal(session);}
}
async function sessionInteraction(interaction, session, action, parts) {
    const player = readPlayer(interaction);
    const user = player.id;
    if(action==='qolafk'){
        if(Number(parts[0])!==session.lobbyId||!session.players.has(user)||session.phase==='closed')return privateResponse(interaction,'Cette partie ne t’est pas ouverte.');
        toggleArcadeAfk315(session,user);
        await interaction.update(qolStatePayload315(session,user));
        return refreshAfk315(session);
    }
    if(action==='qolpanel'||action==='qolrecap'||action==='qolhistory'){
        const lobby=Number(parts[0]);
        if(action==='qolhistory'){const records=scheduleState.history315?.[user]||[];const page=embed('📚 Mes dernières parties',gameColor(session.game)).setDescription(records.length?records.slice(0,15).map(x=>'**'+(GUIDES[x.game]?.[0]||x.game)+'** · <t:'+Math.floor(x.at/1000)+':d> · '+(x.rank?'#'+x.rank+' · ':'')+(x.score!==null?x.score+' pts jeu · ':'')+(x.points===null?'Récompense non confirmée':'+'+x.points+' pts RegaDex / '+x.gems+' gemmes')).join('\n'):'Aucune partie enregistrée depuis cette mise à jour.');return interaction.reply({embeds:[page],components:[qolCloseRow(idFor('qolclose',user))],flags:MessageFlags.Ephemeral});}
        if(action==='qolrecap'){
            const record=session.qolRewards?.get(lobby)?.get(user);
            const page=embed('📊 Mon bilan',gameColor(session.game)).setDescription(record?record.label+'\n**+'+record.points+' points RegaDex'+(record.gems?' et '+record.gems+' gemme(s)':'')+'** crédités.':'Aucune récompense confirmée pour toi dans cette session.');
            return interaction.reply({embeds:[page],components:[qolCloseRow(idFor('qolclose',user))],flags:MessageFlags.Ephemeral});
        }
        if(lobby!==session.lobbyId||!session.players.has(user))return privateResponse(interaction,'Cette partie ne t’est pas ouverte.');
        return interaction.reply({...qolStatePayload315(session,user),flags:MessageFlags.Ephemeral});
    }
    if (action === 'arcadeRules' || action === 'undercoverRules') {
        const game = action === 'undercoverRules' ? 'undercover' : parts[1];
        if (!GUIDES[game] || game !== session.game || Number(parts[0]) !== session.lobbyId || session.phase === 'closed')
            return privateResponse(interaction, 'Ce guide a expiré.');
        return interaction.reply({ embeds: [arcadeRulesEmbed(game)],components:[qolCloseRow(idFor('qolclose',user))], flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
    }
    if (action === 'bmcdeck') return privateResponse(interaction, 'Le deck est désormais intégré au visuel de sélection privé.');
    if (action === 'standing') {
        const [lobby, page] = parts.map(Number);
        if (!session.results.has(lobby)) return privateResponse(interaction, 'Ce classement a expiré.');
        if (interaction.message.flags?.has(MessageFlags.Ephemeral)) await interaction.deferUpdate();
        else await interaction.deferReply({ flags: MessageFlags.Ephemeral });
                return interaction.editReply(ArcadeVisuals.embeddedPayload(await standingsPayload(session, lobby, page)));
    }
    if (action === 'binder' || action === 'browse' || action === 'binderset'||action==='binderfilter') {
        let params=action==='binderset'?[interaction.values[0],0,...parts]:parts;
        if(action==='binderfilter'){const [set,theme,size,cat,rar]=parts,v=interaction.values[0];params=[set,0,theme,size,v.startsWith('cat-')?v.slice(4):cat,v.startsWith('rar-')?v.slice(4):rar];}
        return showBinder(interaction, session, action, params);
    }
    if (action === 'pbinder' || action === 'pbrowse' || action === 'pbinderset') {
        if (session.phase === 'closed') return privateResponse(interaction, 'Cette partie est terminée.');
        if (session.stopVoteActive) return privateResponse(interaction, '⏸️ La partie est en pause pendant le vote d’arrêt (`!stop`).');
        const [lobbyId, round, owner, ...rest] = parts;
        if (session.phase !== 'pick' || Number(lobbyId) !== session.lobbyId || Number(round) !== session.round || Date.now() >= session.deadline)
            return privateResponse(interaction, 'La sélection de cette manche est terminée.');
        if (!session.players.has(user) || !session.roundPlayers.has(user) || (owner && owner !== user))
            return privateResponse(interaction, 'Cette sélection ne t’est pas ouverte.');
        const params = action === 'pbinder'
            ? [1, 0, 'B', '18']
            : (action === 'pbinderset' ? [interaction.values[0], 0, ...rest] : rest);
        return showBinder(interaction, session, action, params, { lobbyId, round, owner: user });
    }
    if (['fmkScore','fmkScoreSelect','fmkScoreRound','fmkMyStats'].includes(action))return fmkScoreInteraction(interaction,session,action,parts);
    if (action === 'pages') return gameResultPages(interaction, session, parts);
    if (action === 'rankrecap') return rankingRecapPages(interaction, session, parts);
    if(action==='idleOpen'){
        if(!isScheduledPublic(session)||session.phase!=='idle'||!publicWindowOpen(session)||String(parts[0])!==String(session.idleId315)||interaction.user.bot)return privateResponse(interaction,'Ce lobby ne peut plus être ouvert.');
        if(!interaction.deferred&&!interaction.replied)await interaction.deferUpdate();
        clearTimeout(session.timer);session.timerRevision++;session.phase='opening';
        await editPlayMessage(session,session.idleMessage315,{components:[]});session.idleMessage315=null;
        session.publicNotified=true;
        try{if(session.sunday)return await openPublicGameVote(session);session.players.set(user,player);session.people.set(user,player);return await openLobby(session);}catch(error){console.warn('[PLAY] Réouverture :',error);return enterArcadeIdle315(session);}
    }
    if (session.phase === 'closed'||session.phase==='idle') return privateResponse(interaction, 'Cette partie est terminée.');
    if (action === 'ballot') return voteBallot(interaction, session, parts);
    if (action === 'forceStart') return forceLobbyStart(interaction, session, parts);
    if(action==='quickStart'){
        if(session.test||session.phase!=='lobby'||session.stopVoteActive||Number(parts[0])!==session.lobbyId||!session.players.has(user)||session.players.size<MIN_PLAYERS[session.game]||session.quickAccepted315||Date.now()>=session.deadline)return privateResponse(interaction,'Ce vote n’est plus disponible.');
        session.quickVotes315||=new Set();session.quickVotes315.add(user);
        await privateResponse(interaction,'Vote de départ enregistré.');
        if([...session.quickVotes315].filter(id=>session.players.has(id)).length>=Math.ceil(session.players.size/2)){
            session.quickAccepted315=true;session.lobbyCountdownStarted=true;clearTimeout(session.lobbyReminderTimer);
            phaseTimer(session,Math.max(1,Math.min(30000,session.deadline-Date.now(),session.lobbyHardDeadline-Date.now())),()=>prepareGameStart(session),'lobbyStart');
        }
        return updateLobby(session);
    }
    if (session.stopVoteActive && !['cancel', 'quit', 'rate'].includes(action) && !(session.test && ['settings', 'skipClock'].includes(action))) {
        return privateResponse(interaction, '⏸️ La partie est en pause pendant le vote d’arrêt (`!stop`).');
    }
    if (action === 'rankvote') return rankVoteInteraction(interaction, session, parts);
    if (action === 'gameaction') return gameInteraction(interaction, session, parts);
    if (['join', 'late', 'cancel', 'quit', 'settings', 'settingsLate', 'settingsInvite', 'settingsUsers', 'skipClock'].includes(action) && Number(parts[0]) !== session.lobbyId)
        return privateResponse(interaction, 'Ce menu d’inscription a expiré.');
    if (['settings', 'settingsLate', 'settingsInvite', 'settingsUsers', 'skipClock'].includes(action))
        return sessionSettings(interaction, session, action, parts);
    if (action === 'rate') return rateResponse(interaction, session, parts);
    if (['pick', 'query', 'search', 'prev', 'next', 'clear', 'clearfilter', 'swap', 'card', 'lock', 'pback','redrawdeck','redrawconfirm','redrawcancel'].includes(action))
        return pickInteraction(interaction, session, action === 'pback' ? 'back' : action, parts);
    if (action === 'join') {
        if (session.test || (session.optedOut.has(user) && !isScheduledPublic(session)) || (session.invited && !session.invited.has(user)))
            return privateResponse(interaction, 'Cette partie ne t’est pas ouverte.');
        if (session.players.has(user) || session.pending.has(user)) return privateResponse(interaction, 'Tu es déjà inscrit.e.');
        if (session.phase === 'starting' || (session.phase === 'lobby' && (Date.now() >= session.deadline || !publicWindowOpen(session)))) return privateResponse(interaction, 'Les inscriptions viennent de se terminer.');
        if (session.phase !== 'lobby' && (!session.allowLate||!publicWindowOpen(session)||session.state?.step==='finished')) return privateResponse(interaction, 'Les arrivées en cours sont fermées.');
        const target = session.phase === 'lobby' ? session.players : session.pending;
        target.set(user, player);
        session.people.set(user, player);
        if (session.phase === 'lobby') {
            await privateResponse(interaction, '✅ Tu es inscrit.e !');
            if(!await maybeStartLobbyCountdown(session))await updateLobby(session);
            return;
        }
        if (session.phase === 'ballot' && session.ballot?.allowPendingVoter && Date.now() < session.deadline) {
            session.ballot.voters.add(user);
            await editPlayMessage(session, session.ballot.message, ballotPayload(session, session.ballot)).catch(() => {});
        }
        const msg = session.game === 'vitrine'
            ? '✅ Tu rejoindras dès la prochaine manche ! En attendant, tu peux voter sur les réponses.'
            : session.game === 'cavale'
                ? '✅ Tu rejoindras dès la prochaine carte !'
                : session.game === 'devine'
                    ? '✅ Tu es en attente : tu participes aux votes finaux et pourras poser des questions à la prochaine partie.'
                    : session.game==='fmk' ? '✅ Tu es en attente : tu rejoindras la prochaine partie !' : '✅ Tu es en attente : tu participes aux votes et rejoindras la prochaine session !';
        await privateResponse(interaction, msg);
        if(session.phase==='rating')await refreshBmcRating(session);
        return;
    }
    if (action === 'quit') {
        if (session.test) return privateResponse(interaction, 'Indisponible en mode test.');
        if (!session.players.has(user) && !session.pending.has(user))
            return privateResponse(interaction, 'Tu n’es pas inscrit.e à cette partie.');
                session.players.delete(user);
        session.quickVotes315?.delete(user);
        session.pending.delete(user);
        if (session.phase !== 'lobby') session.optedOut.add(user);
        if (user === session.host) {
            session.host = session.players.keys().next().value || session.pending.keys().next().value || null;
        }
        if (session.phase === 'lobby') {
            if (!isScheduledPublic(session) && !session.players.size && !session.pending.size) {
                await interaction.deferUpdate();
                await closeSession(session, 'Tou.te.s les participant.e.s ont quitté la partie.');
                return;
            }
            await privateResponse(interaction, '🚪 Tu as quitté les inscriptions.');
            if(!await maybeStartLobbyCountdown(session))await updateLobby(session);
            return;
        }
        await privateResponse(interaction, '🚪 Tu as quitté la partie.');
        
        if (!session.players.size && !session.pending.size) await closeSession(session, 'Tou.te.s les participant.e.s ont quitté la partie.');
        else if(session.phase==='rating')await refreshBmcRating(session);
        else if(session.game==='fmk'&&session.state?.step==='presenting')await refreshFmkContinue(session);
        return;
    }
    if (action === 'late' || action === 'cancel') {
        if (session.host !== user) return privateResponse(interaction, 'Cette commande est réservée à l’hôte.');
        touchInteraction(session, interaction);
        if(!interaction.deferred&&!interaction.replied)await interaction.deferUpdate();
        if (action === 'cancel') await closeSession(session, 'Partie annulée par l’hôte.');
        else {
            session.allowLate = !session.allowLate;
            await updateLobby(session);
        }
        return;
    }
    if (action === 'yes' || action === 'leave') {
        if (session.phase !== 'continue' || Number(parts[0]) !== session.lobbyId || Date.now() >= session.deadline)
            return privateResponse(interaction, 'Ce vote est terminé.');
        if (!session.players.has(user)) return privateResponse(interaction, 'Ce vote est réservé au groupe de jeu.');
        touchInteraction(session, interaction);
        if(!interaction.deferred&&!interaction.replied)await interaction.deferUpdate();
        session.continuing.delete(user);
        session.leaving.delete(user);
        (action === 'yes' ? session.continuing : session.leaving).add(user);
        if (ArcadeQol.activeIds(session.players.keys(),session.afk315).every(id=>session.continuing.has(id)||session.leaving.has(id))) await finishContinue(session);
        else await editPlayMessage(session, session.continueMessage, continuePayload(session));
        return;
    }
    return privateResponse(interaction, 'Ce bouton a expiré.');
}

async function handlePlayInteraction(interaction) {
    if(!interaction.customId?.startsWith('play:'))return false;
    if(arcadeShuttingDown315||retryRestoreChannels315.has(interaction.channelId)){await privateResponse(interaction,'🔧 Mise à jour en cours. La partie reprendra automatiquement.').catch(()=>{});return true;}
    const [, , sessionId]=interaction.customId.split(':');
    const session=sessionId===interaction.channelId?sessions.get(sessionId):null;
    const dispatch=async()=>{const task=handlePlayInteraction315(interaction);arcadeInFlight315.add(task);try{return await task;}finally{arcadeInFlight315.delete(task);}};
    if(session)return runArcadePlayer315(session,dispatch,async()=>{await privateResponse(interaction,'L’Arcade traite déjà beaucoup d’actions. Réessaie dans quelques secondes.').catch(()=>{});return true;});
    return dispatch();
}
async function handlePlayInteraction315(interaction) {
    if (!interaction.customId?.startsWith('play:')) return false;
    if(interaction.guildId!==REGAIA_GUILD_ID){await privateResponse(interaction,'Cette interaction est réservée à Regaïa.');return true;}
    const [, action, id, ...parts] = interaction.customId.split(':');
    if(['prez','prezread','prezselect','arcadenew','audit'].includes(action))return arcadeAdmin315.interaction(interaction);
    if(action==='canvasgallery'){
        if(interaction.guildId!==REGAIA_GUILD_ID||interaction.user.id!==PLAY_TEST_OWNER_ID){await privateResponse(interaction,'Cette galerie est réservée à Epsys.');return true;}
        if(!interaction.isStringSelectMenu())return true;
        await interaction.deferUpdate();
        const game=id==='game'?interaction.values[0]:parts[0],view=id==='game'?'lobby':interaction.values[0];
        await interaction.editReply({attachments:[],...await playCanvasGallery315(interaction.channel,game,view)});
        return true;
    }
    if(action==='qolclose'){
        if(id!==interaction.user.id||!interaction.message?.flags?.has(MessageFlags.Ephemeral))return true;
        await closePersonalMenu(interaction);return true;
    }
    if (action === 'notify') {
        try {
            await handlePlayNotification(interaction, id);
        } catch (error) {
            console.error('[PLAY] Réglage des notifications :', error);
            if (!interaction.deferred && !interaction.replied) await privateResponse(interaction, 'Impossible d’enregistrer ce réglage pour le moment.').catch(() => {});
            else await interaction.followUp({ content: 'Impossible d’enregistrer ce réglage pour le moment.', flags: MessageFlags.Ephemeral }).catch(() => {});
        }
        return true;
    }
    const menu = menus.get(id);
    const session = sessions.get(id);
    try {
        if (menu && interaction.channelId === menu.channelId && interaction.message?.id === menu.messageId && menu.expires > Date.now())
            await menuInteraction(interaction, action, menu);
        else if (session && interaction.channelId === id) {
            if(session.restoring315||session.restarting315){await privateResponse(interaction,'La partie est en cours de restauration.');return true;}
            if (session.test && interaction.user.id !== PLAY_TEST_OWNER_ID) {
                await privateResponse(interaction, 'Cette session de test est réservée à Epsys.');
                return true;
            }
            if (['fmkReview','fmkReviewPage','fmkReviewVote'].includes(action)) {
                await privateResponse(interaction,'Le vote FMK a été supprimé.');
            } else if (action === 'gameaction' && session.game === 'fmk' && ['socialLock','socialReasons'].includes(parts[2])) {
                // Une modale doit être ouverte comme première réponse Discord, jamais après un defer.
                await sessionInteraction(interaction,session,action,parts);
            } else if (action === 'gameaction' && session.game === 'fmk' && await acknowledgeFmkInteraction(interaction,parts[2])) {
                await enqueue(session,()=>sessionInteraction(interaction,session,action,parts));
            } else if(['join','ballot','rankvote','quickStart'].includes(action)){
                await interaction.deferReply({flags:MessageFlags.Ephemeral});fmkAcknowledgements.set(interaction,'reply');
                let executed=false;
                await enqueue(session,async()=>{executed=true;await sessionInteraction(interaction,session,action,parts);});
                if(!executed)await privateResponse(interaction,'Cette partie n’est plus disponible.').catch(()=>{});
            } else if(['yes','leave','late','cancel','idleOpen'].includes(action)){
                await interaction.deferUpdate();fmkAcknowledgements.set(interaction,'update');
                let executed=false;
                await enqueue(session,async()=>{executed=true;await sessionInteraction(interaction,session,action,parts);});
                if(!executed)await privateResponse(interaction,'Cette partie n’est plus disponible.').catch(()=>{});
            } else if(['lock','redrawdeck','redrawconfirm','redrawcancel'].includes(action)&&session.game==='vitrine') {
                const mode=interaction.message?.flags?.has(MessageFlags.Ephemeral)||action==='redrawcancel'?'update':'reply';
                if(mode==='update')await interaction.deferUpdate();else await interaction.deferReply({flags:MessageFlags.Ephemeral});
                fmkAcknowledgements.set(interaction,mode);
                let executed=false;
                await enqueue(session,async()=>{executed=true;await sessionInteraction(interaction,session,action,parts);});
                if(!executed)await privateResponse(interaction,'Cette partie n’est plus disponible.').catch(()=>{});

            } else if(action==='rate') {
                await interaction.deferReply({flags:MessageFlags.Ephemeral});
                await enqueue(session,()=>rateResponse(interaction,session,parts));
            } else if (['arcadeRules', 'undercoverRules', 'pick', 'query', 'search', 'prev', 'next', 'clear', 'clearfilter', 'swap', 'card', 'bmcdeck', 'binder', 'browse', 'binderset','binderfilter', 'pbinder', 'pbrowse', 'pbinderset', 'pback', 'standing', 'pages', 'rankrecap', 'fmkScore', 'fmkScoreSelect', 'fmkScoreRound', 'fmkMyStats'].includes(action))
                await sessionInteraction(interaction, session, action, parts);
            else await enqueue(session, () => sessionInteraction(interaction, session, action, parts));
        } else await privateResponse(interaction, 'Ce menu a expiré. Lance une nouvelle partie avec `!play`.');
    } catch (error) {
        if (IGNORABLE_DISCORD_CODES.has(error?.code)){if(ArcadeRecovery.needsTransitionRecovery(session))await recoverSession(session,error);return true;}
        console.error('[PLAY] Interaction :', error);
        if (fmkAcknowledgements.has(interaction) || (!interaction.deferred && !interaction.replied)) await privateResponse(interaction, 'Le mini-jeu a rencontré une erreur.').catch(() => {});
        else await interaction.followUp({ content: 'Le mini-jeu a rencontré une erreur.', flags: MessageFlags.Ephemeral }).catch(() => {});
        if (session && ['lock', 'join', 'late', 'cancel', 'quit', 'yes', 'leave', 'gameaction', 'ballot', 'skipClock', 'forceStart'].includes(action))
            await recoverSession(session, error);
    }finally{if(session)checkpointArcade315(session);}
    return true;
}

const RANKING_PROMPTS = [
    // PERSONNAGES — seules les cartes de la catégorie « Personnages » seront tirées.
    { category: 'Personnages', text: 'Du plus au moins fiable pour garder un bébé.' },
    { category: 'Personnages', text: 'Du premier au dernier que tu appellerais pour déménager.' },
    { category: 'Personnages', text: 'Du plus au moins drôle.' },
    { category: 'Personnages', text: 'Du plus au moins capable de devenir un danger public.' },
    { category: 'Personnages', text: 'Du meilleur au pire YouTuber si le personnage en était un.' },
    { category: 'Personnages', text: 'Du plus au moins probable de devenir un pointeur.' },
    { category: 'Personnages', text: 'Du plus sain d’esprit au plus gros fou du bus.' },
    { category: 'Personnages', text: 'Du plus au moins capable de pécho ta mère.' },
    { category: 'Personnages', text: 'Du meilleur personnage au plus éclaté selon toi.' },
    { category: 'Personnages', text: 'Du plus politisé à gauche (LFI) au plus politisé à droite (RN).' },
    { category: 'Personnages', text: 'Du plus au moins capable de devenir ton ou ta meilleur.e pote.' },
    { category: 'Personnages', text: 'De premier au dernier qui lâcherait une caisse à ton enterrement.' },
    { category: 'Personnages', text: 'Du premier au dernier qui pourrait tuer quelqu’un pour 20 balles.' },
    { category: 'Personnages', text: 'Du premier au dernier qui pourrait devenir Président.e de la République.' },
    { category: 'Personnages', text: 'Du plus au moins probable de casser la gueule de Jordan Bardella en pleine rue.' },
    { category: 'Personnages', text: 'Du premier au dernier que tu mettrais en fond d’écran d’ordinateur.' },
    { category: 'Personnages', text: 'Du premier au dernier qui pourrait faire un feat avec Squeezie.' },
    { category: 'Personnages', text: 'Du premier au dernier qui pourrait faire son coming-out transgenre.' },

    // ITEMS — seules les cartes de la catégorie « Items » seront tirées.
    { category: 'Items', text: 'Du premier au dernier que tu mangerais si c’était de la nourriture.' },
    { category: 'Items', text: 'Du premier au dernier que tu mettrais dans le fion de ton pire ennemi.' },
    { category: 'Items', text: 'Du premier au dernier que t’achèterais au marché si tu le voyais.' },
    { category: 'Items', text: 'Du meilleur au pire item pour tuer quelqu’un en pleine rue.' },
    { category: 'Items', text: 'Du premier au dernier objet que tu adorerais avoir chez toi.' },
    { category: 'Items', text: 'Du premier au dernier que tu prendrais sur toi pour vivre sur une île déserte.' },
    { category: 'Items', text: 'Du premier au dernier que tu voudrais retrouver dans ton cercueil à ta mort.' },
    { category: 'Items', text: 'Du plus au moins glauque que tu pourrais léguer à ton ex.' },
    { category: 'Items', text: 'Du plus au moins déplacé à trouver dans une chambre d’hôpital.' },
    { category: 'Items', text: 'Du plus au moins étrange à trouver dans une boîte échangiste.' },
    { category: 'Items', text: 'Du plus au moins génial à recevoir sous le sapin à Noël.' },
    { category: 'Items', text: 'Du premier au dernier dont tu pourrais te servir comme une arme.' },
];
const FMK_LABELS = ['Fuck', 'Marry', 'Kill'];
const answerKey = value => normalize(value ?? '').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim();
const stripFrenchArticle = key => key.replace(/^(?:le|la|les|l|un|une|des|du)\s+/i, '').trim();
const nameKeys = card => new Set([answerKey(card.name), answerKey(card.baseName)].filter(Boolean));

async function triggerStopVote(session, message) {
    if (session.phase === 'closed') return true;
    if (isScheduledPublic(session) && (['lobby', 'continue', 'starting','idle'].includes(session.phase) || session.ballot?.publicGameVote && session.phase === 'ballot')) {
        await message.reply(silent({ content: 'Les inscriptions et votes publics restent accessibles jusqu’à '+sessionEndLabel315(session)+'. Tu peux te retirer du lobby sans le fermer.' })).catch(() => {});
        return true;
    }
    const uid = message.author.id;
    if (!session.players.has(uid) && !session.pending.has(uid) && session.host !== uid) {
        await message.reply(silent({ content: '🛑 Seul.e.s les participant.e.s peuvent proposer d’arrêter la partie.' })).catch(() => {});
        return true;
    }
    if (session.stopVoteActive) {
        await message.reply(silent({ content: '⏳ Un vote d’arrêt est déjà en cours dans ce salon.' })).catch(() => {});
        return true;
    }
    const voters = await sessionVoters(session, true);
    for (const pid of session.players.keys()) voters.add(pid);
    if (session.test) for (const bid of session.bots.keys()) voters.delete(bid);
    if (!voters.size) return true;

    const now = Date.now();
    session.pausedState = {
        pausedAt: now,
        phase: session.phase,
        hadDeadline: Boolean(session.deadline && session.deadline > now),
        deadlineRemaining: session.advancePhase && session.deadline > now ? Math.max(5_000, session.deadline - now) : 0,
        advancePhase: session.advancePhase || null,resumeTimer315:session.resumeTimer315,
        ballot: session.phase === 'ballot' ? session.ballot : null,
        ballotDeadlineRemaining: session.phase === 'ballot' && session.ballot ? Math.max(5_000, (session.deadline || now) - now) : 0
    };
    session.stopVoteActive = true;
    if(session.state?.fmkPresentationView)await updateFmkPresentationFooter(session,'⏸️ Présentation en pause');
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    session.timerRevision = (session.timerRevision || 0) + 1;

    await openBallot(session, {
        resumeKind315:'stop',title: '🛑 Vote d’arrêt de la partie (!stop)',
        description: playerRef(session, uid) + ' demande d’arrêter la partie en cours.\n⏸️ **Le jeu et le chronomètre sont mis en pause** jusqu’à la clôture du vote *(2 minutes)*.',
        voters,
        ms: STOP_VOTE_MS,
        options: [
            { value: 'stop', label: 'Arrêter la partie', emoji: '🛑' },
            { value: 'resume', label: 'Continuer la partie', emoji: '▶️' }
        ],
        choose: async (_leaders, votes) => {
            const stopVotes = [...votes.values()].filter(v => v === 'stop').length;
            const resumeVotes = [...votes.values()].filter(v => v === 'resume').length;
            session.stopVoteActive = false;
            if (stopVotes > resumeVotes) {
                session.pausedState = null;
                await closeSession(session, '🛑 La partie a été arrêtée par vote (`!stop`).\nTu peux relancer une partie dans <#' + PLAY_CHANNEL_ID + '>.');
                return;
            }
            await resumeFromStopVote(session);
        }
    });
    return true;
}

async function resumeFromStopVote(session) {
    const saved = session.pausedState;
    session.pausedState = null;
    if (!saved || session.phase === 'closed') return;
    const pauseElapsed = Math.max(0, Date.now() - saved.pausedAt);
    if (session.state?.roundStarted) session.state.roundStarted += pauseElapsed;
    if (session.state?.choiceDeadline) session.state.choiceDeadline += pauseElapsed;

    await sendArcadeVisual(session,silent({
        embeds: [embed('▶️ Reprise de la partie', gameColor(session.game))
            .setDescription('Le vote n’a pas atteint la majorité pour arrêter. Le chronomètre reprend là où il s’était arrêté.')]
    })).catch(() => {});

    if (saved.phase === 'ballot' && saved.ballot) {
        session.phase = 'ballot';
        session.ballot = saved.ballot;
        session.deadline = Date.now() + saved.ballotDeadlineRemaining;
        await editPlayMessage(session, saved.ballot.message, ballotPayload(session, saved.ballot));
        phaseTimer(session, Math.max(1000, saved.ballotDeadlineRemaining), () => finishBallot(session, saved.ballot),'ballot');
        return;
    }

    session.phase = saved.phase;
    if (saved.phase === 'game' && session.game === 'cavale' && session.state?.step === 'guess') {
        return cavaleZoom(session, Math.max(1000, saved.deadlineRemaining));
    }
    if (saved.advancePhase) {
        session.deadline = saved.hadDeadline ? Date.now() + saved.deadlineRemaining : 0;
        phaseTimer(session, Math.max(1000, saved.deadlineRemaining), saved.advancePhase,saved.resumeTimer315);
    }
    if (saved.phase === 'lobby' && session.lobby) await updateLobby(session).catch(() => {});
    else if (saved.phase === 'pick' && session.board) await editPlayMessage(session, session.board, await pickPayload(session));
    else if(saved.phase==='rating')await refreshBmcRating(session);
    else if (saved.phase === 'game' && session.state?.step === 'socialChoices') await renderSocialBoard(session);
    else if(saved.phase==='game'&&session.state?.fmkPresentationView){await updateFmkPresentationFooter(session,'💬 Discussion : '+Math.ceil(Math.max(0,session.deadline-Date.now())/1000)+' s restantes · Plus de 50 % pour continuer');await refreshFmkContinue(session);}
}

function promotePending(session) {
    const joined = [];
    for (const [id, player] of session.pending) {
        if (!session.players.has(id)) joined.push(id);
        session.players.set(id, player);
        if(session.phase!=='lobby')session.participants315?.add(id);
    }
    session.pending.clear();
    return joined;
}

const FMK_EXCLUDED_NAMES=new Set(["Compte abandonné d'Epsys","Uboa","Eric Sandoval","Jérémy"].map(name=>stripFrenchArticle(answerKey(name))));
function isFmkEligibleCard(card){
    return ![card.name,card.baseName].some(name=>FMK_EXCLUDED_NAMES.has(stripFrenchArticle(answerKey(name))));
}

function arcadeFresh315(session,scope,items,key=x=>x){
    if(!arcadeRewardsEnabled315(session))return items;
    return LaunchQol.preferFresh(items,scheduleState.recentContent315?.[scope]||[],key);
}
function arcadeUnseen315(session,scope,items,key=x=>x){
    if(!arcadeRewardsEnabled315(session))return items;
    const history=scheduleState.recentContent315?.[scope]||[];
    const fresh=items.filter(item=>!history.includes(key(item)));
    return fresh.length?fresh:items.slice(0,Math.max(1,Math.ceil(items.length/4)));
}
function arcadeRemember315(session,scope,items,key=x=>x){
    if(!arcadeRewardsEnabled315(session))return;
    scheduleState.recentContent315||={};
    LaunchQol.remember(scheduleState.recentContent315,scope,items.map(key),scope.endsWith(':prompts')?80:150);
    saveScheduleState();
}
function sampleCards(count, excluded = new Set(), distinctNames = false, category = null, catalog = null, session=null, scope=null) {
    const cards = arcadeFresh315(session,scope,shuffled(catalog || getPlayCatalog()).filter(card => !excluded.has(card.id) && (!category || card.category === category)),card=>card.id);
    const seen=new Set(),eligible=cards.filter(card=>{
        if(!distinctNames)return true;
        const name=answerKey(card.baseName||card.name);
        if(seen.has(name))return false;
        seen.add(name);return true;
    });
    if(scope==='devine:cards'&&count===1){const fresh=arcadeUnseen315(session,scope,eligible,c=>c.id);const chosen=arcadeWeightedFnaf315(fresh,arcadeFnaf315);return chosen?[chosen]:[];}
    const cap=({'cavale:cards':2,'classement:cards':1,'fmk:cards':1})[scope]??Infinity;
    const result=[];let fnaf=0;
    for(const card of eligible){
        if(result.length>=count)break;
        if(arcadeFnaf315(card)){if(fnaf>=cap)continue;fnaf++;}
        result.push(card);
    }
    return result;
}

function gameTitle(session) {
    const [name, , icon] = GUIDES[session.game];
    return icon + ' ' + name;
}

function gameButton(session, action, label, style, argument = '', emoji = null) {
    return button(controlId(session, 'gameaction', session.lobbyId, session.state.revision, action, argument), label, style, emoji);
}

function gameSelect(session, action, options, label) {
    return new StringSelectMenuBuilder()
        .setCustomId(controlId(session, 'gameaction', session.lobbyId, session.state.revision, action))
        .setPlaceholder(label).addOptions(options);
}

function gameStep(session, step) {
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    clearTimeout(session.qolReminder315);
    session.timerRevision = (session.timerRevision || 0) + 1;
    session.phase = 'game';
    session.state.step = step;
    session.resumeTimer315=null;session.advancePhase=null;session.transitionAt315=Date.now();session.transitionError315=false;
    session.state.revision++;
    session.deadline = 0;
}

async function gameBoard(session, text, components = [], attachment = null, mentions = [], title = gameTitle(session), fields = [], opts = {}) {
    const page = embed(title, gameColor(session.game)).setAuthor({ name: 'RegaDex · Mini-jeux' }).setDescription(cut(text, 4000));
    if (fields.length) page.addFields(fields);
    const tip = STEP_TIPS[session.state?.step];
    if (tip && components.length) page.setFooter({ text: cut(opts.footer || tip, 2048) });
    else if (opts.footer) page.setFooter({ text: cut(opts.footer, 2048) });
    if (attachment) page.setImage('attachment://' + attachment.name);
    const finalComponents = opts.noLateJoin ? withArcadeRules(session, components) : withLateJoin(session, components);
    const realMentions = mentions.filter(id => !session.bots.has(id));
    const payload = { embeds: [page], components: finalComponents, allowedMentions: { parse: [], users: realMentions } };
    if (opts.contentPrefix) payload.content = opts.contentPrefix;
    else if (realMentions.length) payload.content = realMentions.map(id => playerRef(session, id)).join(' ');
    if (attachment) payload.files = [attachment];
    const publishBoard=async(p,inPlace)=>{
        if(inPlace&&session.board){const updated=await editPlayMessage(session,session.board,{...p,attachments:[]});if(updated){session.board=updated;return updated;}}
        if(session.board)await editPlayMessage(session,session.board,{components:[]});
        session.board=await sendArcadeVisual(session,(realMentions.length||opts.contentPrefix)?p:silent(p));return session.board;
    };
    return ArcadeVisuals.publishWithTextFallback(()=>publishBoard(payload,opts.inPlace),()=>{
        if(!attachment)throw Object.assign(Error('Arcade : panneau sans illustration non publié'),{code:'ARCADE_VISUAL_INVALID'});
        page.setImage(null);const fallback={...payload,embeds:[page]};delete fallback.files;return publishBoard(fallback,opts.inPlace);
    });
}

async function sessionVoters(session, includePending = false) {
    const ids = new Set(session.players.keys());
    if (!session.test && includePending) {
        for (const id of session.pending.keys()) ids.add(id);
    }
    return ids;
}

async function startSelectedGame(session) {
    const joined = promotePending(session);
    if (session.players.size < MIN_PLAYERS[session.game]) {
        await closeSession(session, 'Pas assez de personnes inscrites pour lancer ce jeu.');
        return;
    }
    // Les originaux ne sont traités qu'avant le démarrage du chronomètre de jeu.
    if(!await ensureArcadeProxies(async count=>{await sendArcadeVisual(session,silent({content:'⚙️ Préparation des illustrations Arcade ('+count+' proxies manquants).'}));}))return closeSession(session,'Des illustrations Arcade n’ont pas pu être préparées. Réessaie après la génération des proxies.');
    await Promise.all([getPlayBgCanvas(true),getVitrineBg(false,true),getVitrineBg(true,true)]);
    await Promise.all([...session.players.values()].map(loadAvatar));
    session.participants315=new Set([...session.players.keys()]);
    session.afk315=new Set();
    if (isScheduledPublic(session)) {
        const day = session.scheduleDate || localDateKey(localParisParts());
        const daily = scheduleState.daily[day] || { sessions: 0, game: session.game };
        daily.countedLobbies315||=[];if(!daily.countedLobbies315.includes(session.lobbyId)){daily.countedLobbies315.push(session.lobbyId);daily.sessions++;}daily.game = session.game; scheduleState.daily[day] = daily; saveScheduleState();
    }
    if (session.game === 'vitrine') {
        session._freshJoined = joined;
        session.bmcDecks ||= new Map();
        session.bmcSeen ||= new Map();
        session.bmcDealt ||= new Set();
        session.bmcWarned ||= new Set();
        session.bmcInteractions ||= new Map();
        await ensureBmcDecks(session, [...session.players.keys()]);
        return startRound(session);
    }
    session.state = { revision: 0, step: '' };
    session.phase = 'game';
    if (session.game === 'cavale') {
        session._freshJoined = joined;
        return startCavale(session);
    }
    const realJoined = joined.filter(id => !session.bots.has(id));
    if (realJoined.length && !session.test) {
        await sendArcadeVisual(session,{
            content: '🔔 Nouvelle session ! ' + realJoined.map(id => playerRef(session, id)).join(' ') + ' rejoint la partie !',
            allowedMentions: { parse: [], users: realJoined }
        }).catch(() => {});
    }
    if (session.game === 'undercover') return startUndercover(session);
    if (session.game === 'devine') return startDevine(session);
    if (session.game === 'classement') return startRanking(session);
    return startSocialChoices(session, 'fmk');
}

const ARCADE_PODIUM_GAMES = new Set(['vitrine','cavale','classement','fmk']);
const ARCADE_PODIUM_REWARDS = [
    {rank:1,points:25,gems:5,label:'🥇 1ère place'},
    {rank:2,points:15,gems:3,label:'🥈 2ème place'},
    {rank:3,points:10,gems:2,label:'🥉 3ème place'}
];
const ARCADE_WIN_REWARD315 = {rank:1,points:25,gems:5,label:'🏆 Victoire'};
const ARCADE_PARTICIPATION_REWARD315 = {rank:null,points:5,gems:0,label:'🎮 Participation'};
const ARCADE_REWARD_VERSION315=3;
const ARCADE_UNDER_PART315={rank:null,points:10,gems:2,label:'🎮 Équipe adverse'};
const ARCADE_MJ315={rank:4,points:10,gems:2,label:'🎙️ MJ'};
const ARCADE_MJ_WIN315={rank:4,points:20,gems:4,label:'🎙️ MJ · carte non trouvée'};
function arcadeTiers315(game){
    return [...(ARCADE_PODIUM_GAMES.has(game)?ARCADE_PODIUM_REWARDS:[ARCADE_WIN_REWARD315]),game==='undercover'?ARCADE_UNDER_PART315:ARCADE_PARTICIPATION_REWARD315,...(game==='devine'?[ARCADE_MJ315,ARCADE_MJ_WIN315]:[])];
}

function arcadeRewardLabel315(t){
    return t.label+' : **'+t.points+' pts'+(t.gems?' + '+t.gems+' gemme'+(t.gems>1?'s':''):'')+'**';
}

function arcadeRewardText315(game) {
    return arcadeTiers315(game).map(t=>arcadeRewardLabel315(t.rank===null&&game!=='undercover'?{...t,label:'🎮 Autres participant.e.s actifs'}:t)).join('\n')+'\n*Points RegaDex distincts du score. Rôle Collectionneur.euse requis.*';
}
function arcadeRewardsEnabled315(session) {
    return Boolean(session && !session.test && !session.canvasPreview &&
        session.channel?.id===PLAY_CHANNEL_ID && session.channel?.guildId===REGAIA_GUILD_ID);
}
function markArcadeActivity315(session,id) {
    if(!/^\d{17,20}$/.test(String(id)) || session.bots.has(id) || !session.players.has(id))return;
    session.rewardActivity315 ||= new Set();
    session.rewardActivity315.add(id);
}
function arcadeRewardGroups(session, userIds, standings = null) {
    const real=id=>Boolean(/^\d{17,20}$/.test(String(id))&&!session.bots.has(id)&&!session.optedOut?.has(id));
    const human=id=>real(id)&&session.rewardActivity315?.has(id);
    const winners = [...new Set((userIds || []).filter(session.game==='undercover'?real:human))];
    const participants = [...new Set([...(session.rewardActivity315 || [])].filter(human))];
    const podium = ARCADE_PODIUM_GAMES.has(session.game);
    const assigned = new Set();
    const groups = [];
    if (podium) {
        const entries = standings || winners.map(user => ({user,rank:1}));
        for (const tier of ARCADE_PODIUM_REWARDS) {
            const ids = [...new Set(entries.filter(entry => entry.rank === tier.rank).map(entry => entry.user ?? entry.id).filter(human))].filter(id => !assigned.has(id));
            ids.forEach(id => assigned.add(id));
            groups.push({...tier,ids});
        }
    } else {
        winners.forEach(id => assigned.add(id));
        groups.push({...ARCADE_WIN_REWARD315,ids:winners});
    }
    if(session.game==='devine'&&session.state?.mj&&real(session.state.mj)){
        const mj=session.state.mj;
        if(session.state.mjCompleted315&&!assigned.has(mj)){groups.push({...(!winners.length?ARCADE_MJ_WIN315:ARCADE_MJ315),ids:[mj]});}
        assigned.add(mj);
    }
    groups.push({... (session.game==='undercover'?ARCADE_UNDER_PART315:ARCADE_PARTICIPATION_REWARD315),ids:participants.filter(id=>!assigned.has(id))});
    return groups;
}

async function rewardMinigameWinners(session, userIds, standings = null) {
    if (!arcadeRewardsEnabled315(session)) return [];
    const key = 'play-' + session.runId + '-' + session.lobbyId + '-' + session.game;
    session.rewardJobs315||=new Map();if(session.rewardJobs315.has(key))return session.rewardJobs315.get(key);
    const job=rewardArcadeOnce315(session,userIds,standings,key).then(result=>{recordArcadeHistory315(session,key,userIds,standings);return result;}).catch(error=>{session.rewardJobs315.delete(key);throw error;});session.rewardJobs315.set(key,job);return job;
}
function recordArcadeHistory315(session,key,winners,standings){
    scheduleState.history315||={};const ranks=new Map((standings||[]).map(e=>[e.user??e.id,e]));
    for(const id of new Set([...(session.participants315||[]),...(session.rewardActivity315||[])])){
        if(session.bots.has(id)||!/^\d{17,20}$/.test(id))continue;
        const reward=session.qolRewards?.get(session.lobbyId)?.get(id),rank=ranks.get(id),list=scheduleState.history315[id]||[];
        const record={key,game:session.game,at:Date.now(),rank:rank?.rank??(winners?.includes(id)?1:null),score:rank?.score??session.scores?.get(id)??null,points:reward?.points??null,gems:reward?.gems??null};
        scheduleState.history315[id]=[record,...list.filter(x=>x.key!==key)].slice(0,30);
    }
    try{saveScheduleState();}catch(e){console.warn('[PLAY] Historique personnel :',e.message);}
}
let rewardRetryBusy315=false;
const liveRewardKeys315=new Set();
function validArcadeRewardRecord315(key,record){
    if(!/^play-[a-z0-9]+-[a-z0-9]+-\d+-(vitrine|cavale|classement|fmk|devine|undercover)$/.test(key)||record?.public315!==true||record.channelId!==PLAY_CHANNEL_ID||record.guildId!==REGAIA_GUILD_ID||!Array.isArray(record.groups))return false;
    // Une reprise conserve le barème figé lors de la création du plan.
    // Les anciens plans publics vérifiés ne doivent être ni bloqués ni recalculés.
    const podium=ARCADE_PODIUM_GAMES.has(key.split('-').pop());
    const tiers=record.rewardVersion315===ARCADE_REWARD_VERSION315
        ? arcadeTiers315(key.split('-').pop())
        : record.rewardVersion315===2
            ? [...(podium?[{rank:1,points:15,gems:3},{rank:2,points:10,gems:2},{rank:3,points:7,gems:1}]:[{rank:1,points:15,gems:3}]),{rank:null,points:5,gems:0}]
        : record.rewardVersion315===undefined
            ? [...(podium?[{rank:1,points:10,gems:3},{rank:2,points:8,gems:1},{rank:3,points:5,gems:0}]:[{rank:1,points:10,gems:3}]),{rank:null,points:3,gems:0}]
            : [];
    const ids=new Set(),ranks=new Set();
    for(const g of record.groups){
        if(!g||!Array.isArray(g.ids)||ranks.has(g.rank)||!tiers.some(t=>g.rank===t.rank&&g.points===t.points&&g.gems===t.gems))return false;
        ranks.add(g.rank);
        for(const id of g.ids){if(!/^\d{17,20}$/.test(id)||ids.has(id))return false;ids.add(id);}
    }
    return true;
}
async function retryArcadeRewards315(client){
    if(rewardRetryBusy315)return;rewardRetryBusy315=true;
    const invalid=retryArcadeRewards315.invalid ||= new Set();
    try{
        const pending=scheduleState.pendingRewards315||{};
        for(const key of invalid)if(!Object.hasOwn(pending,key))invalid.delete(key);
        for(const [key,record] of Object.entries(pending)){
            if(liveRewardKeys315.has(key))continue;
            if(!validArcadeRewardRecord315(key,record)){
                if(!invalid.has(key)){invalid.add(key);console.warn('[PLAY] Plan de récompense invalide, conservé pour vérification :',key);}
                continue;
            }
            invalid.delete(key);liveRewardKeys315.add(key);
            try{
                for(const group of record.groups||[]){
                    if(!group.ids.length)continue;
                    const credited=await grantMinigameTcgPoints(client,group.ids,group.points,key,group.gems);
                    const ledger=scheduleDataBridge?.getData?.()?.minigameRewardLedger||{};
                    for(const id of group.ids){
                        const entry=ledger[key+':'+id];
                        if(!credited?.includes(id)&&!(entry?.points===group.points&&(entry.gems||0)===group.gems))continue;
                        const history=scheduleState.history315?.[id]?.find(item=>item.key===key);
                        if(history){history.points=group.points;history.gems=group.gems;}
                    }
                }
                delete pending[key];
                try{saveScheduleState();}catch(error){pending[key]=record;throw error;}
            }catch(error){console.warn('[PLAY] Reprise récompenses :',key,error?.message||error);}
            finally{liveRewardKeys315.delete(key);}
        }
    }finally{rewardRetryBusy315=false;}
}
async function rewardArcadeOnce315(session,userIds,standings,key){
    if(liveRewardKeys315.has(key))throw Error('Distribution Arcade déjà en cours ; reprise nécessaire.');
    const winnersRewarded = [];
    const lines = [], recipients = [];
    session.qolRewards ||= new Map();
    if(!session.qolRewards.has(session.lobbyId))session.qolRewards.set(session.lobbyId,new Map());
    const rewardRecords=session.qolRewards.get(session.lobbyId);
    scheduleState.pendingRewards315||={};
    const previous=scheduleState.pendingRewards315[key];
    if(previous && !validArcadeRewardRecord315(key,previous))throw Error('Plan de récompense Arcade non vérifié.');
    const groups=previous?.groups||arcadeRewardGroups(session,userIds,standings);
    if(!groups.some(g=>g.ids.length))return [];
    if(!previous)scheduleState.pendingRewards315[key]={groups,createdAt:Date.now(),channelId:PLAY_CHANNEL_ID,guildId:REGAIA_GUILD_ID,public315:true,rewardVersion315:ARCADE_REWARD_VERSION315};
    saveScheduleState();liveRewardKeys315.add(key);
    try {
        if(scheduleDataBridge?.flush)await scheduleDataBridge.flush();
        for (const group of groups) {
            if (!group.ids.length) continue;
            const credited = await grantMinigameTcgPoints(session.channel.client, group.ids, group.points, key, group.gems);
            const ledger=scheduleDataBridge?.getData?.()?.minigameRewardLedger||{};
            const confirmed=[...new Set([...credited,...group.ids.filter(id=>{const entry=ledger[key+':'+id];return entry?.points===group.points&&entry?.gems===group.gems;})])];
            if (!confirmed.length) continue;
            if (group.rank === 1) winnersRewarded.push(...confirmed);
            recipients.push(...confirmed);
            for(const uid of confirmed)rewardRecords.set(uid,{label:group.label,points:group.points,gems:group.gems});
            const reward = '+' + group.points + ' points RegaDex' + (group.gems ? ' et ' + group.gems + ' gemme' + (group.gems>1?'s':'') : '');
            lines.push(group.label + ' — **' + reward + '** : ' + confirmed.map(id=>playerRef(session,id)).join(', '));
        }
        delete scheduleState.pendingRewards315[key];saveScheduleState();
    } catch (error) {
        console.error('[PLAY] Récompenses RegaDex :', error);
        lines.push('⚠️ Certaines récompenses sont en attente de confirmation. Une nouvelle attribution sera tentée automatiquement.');
    }finally{liveRewardKeys315.delete(key);}
    if(lines.some(l=>l.startsWith('⚠️')))await sendArcadeVisual(session,silent({content:lines.filter(l=>l.startsWith('⚠️')).join('\n')})).catch(()=>{});
    return winnersRewarded;
}

// Prolonge le canvas existant, sans ajouter de second message ni pièce jointe.
async function arcadeRewardArt315(session,buffer,lobbyId=session.lobbyId){
    const records=session.qolRewards?.get(lobbyId);
    if(!buffer||!records?.size)return buffer;
    try{
        const art=await loadImage(buffer),w=art.width,cols=w>=1000?2:1,rows=Math.ceil(records.size/cols);
        const rowH=64,h=art.height+102+rows*rowH+30;
        const c=createCanvas(w,h),ctx=c.getContext('2d');
        ctx.fillStyle='#111126';ctx.fillRect(0,0,w,h);ctx.drawImage(art,0,0);
        drawGlassCard(ctx,24,art.height+18,w-48,h-art.height-36,{radius:22,fill:'#131629',border:'#FFD700',lineWidth:2});
        cavaleText(ctx,'RÉCOMPENSES REGADEX CRÉDITÉES',w/2,art.height+49,25,'#FFD700',w-90);
        const cell=(w-96)/cols;
        [...records].forEach(([id,r],i)=>{
            const x=48+(i%cols)*cell,y=art.height+87+Math.floor(i/cols)*rowH;
            cavaleText(ctx,session.people.get(id)?.name||'Membre',x+cell/2,y,20,'#FFFFFF',cell-24);
            cavaleText(ctx,'+'+r.points+' PTS REGADEX  •  +'+r.gems+' GEMME'+(r.gems>1?'S':''),x+cell/2,y+26,18,'#FFD700',cell-24);
        });
        return buffer[0]===137?exportPng(c):encodeJpeg(c,.94);
    }catch(error){console.warn('[PLAY] Rendu récompenses :',error);return buffer;}
}
function arcadeRewardField315(session,page,lobbyId=session.lobbyId){
    const records=session.qolRewards?.get(lobbyId);
    if(records?.size&&(page.data.fields?.length||0)<25)page.addFields({name:'🎁 Récompenses RegaDex créditées',value:cut([...records].map(([id,r])=>playerRef(session,id)+' : +'+r.points+' pts / +'+r.gems+' gemmes').join('\n'),1024)});
    return page;
}
async function finishGame(session, text, attachment = null, components = [], reuseBoard = false, extraAttachment = null, leadingEmbed = null) {
    if(session.phase==='closed'||session.resultPublished315)return;session.resultPublished315=true;
    if (session.game === 'undercover' && typeof text === 'string' && /^\*\*Les (civils|Undercover) gagnent !\*\*/.test(text) && session.state?.roles) {
        const role = text.startsWith('**Les civils') ? 'civil' : 'undercover';
        const winners = [...session.state.roles].filter(([id, value]) => value === role && !session.bots.has(id)).map(([id]) => id);
        await rewardMinigameWinners(session, winners);
    }
    gameStep(session, 'finished');
    if (text instanceof EmbedBuilder) {
        if(session.qolRewards?.get(session.lobbyId)?.size){
            const target=extraAttachment||attachment;
            if(Buffer.isBuffer(target?.attachment)){target.attachment=await arcadeRewardArt315(session,target.attachment);}
            arcadeRewardField315(session,text);
        }
        const payload = { embeds: [leadingEmbed,text].filter(Boolean), components, files: [attachment, extraAttachment].filter(Boolean), attachments: [], allowedMentions: { parse: [] } };
        if (reuseBoard && session.board) {
            const updated = await editPlayMessage(session, session.board, payload);
            if (updated) session.board = updated;
            else session.board = await sendArcadeVisual(session,silent(payload));
        } else {
            if (session.board) await editPlayMessage(session, session.board, { components: [] });
            session.board = await sendArcadeVisual(session,silent(payload));
        }
    } else {
        if (session.game === 'undercover') {
            await undercoverBoard(session, text, components, [], gameTitle(session), [], 'PARTIE TERMINÉE', text);
        } else {
            if (session.board) await editPlayMessage(session, session.board, { components: [] });
            await gameBoard(session, text, components, attachment, [], gameTitle(session), [], { noLateJoin: true });
        }
    }
    return offerNextPublicRound(session);
}

async function offerNextPublicRound(session) {
    if (!publicWindowOpen(session)) return closeSession(session, publicClosedReason315(session));
    if (session.sunday&&!isScheduledPublic(session)) {
        if(session.forced&&Date.now()>=publicCutoff(session))return closeSession(session,session.privateForceOwner315?'Partie privée terminée sans récompenses.':'Session du dimanche forcée terminée — récompenses normales, quota officiel inchangé.');
        return isScheduledPublic(session)||session.forced ? openPublicGameVote(session) : nextGamePoll(session, await sessionVoters(session, true));
    }
    session.phase = 'continue';
    session.continuing = new Set();
    session.leaving = new Set();
    const ms = isScheduledPublic(session) ? Math.min(CONTINUE_MS, Math.max(1, publicCutoff(session) - Date.now())) : CONTINUE_MS;
    session.deadline = Date.now() + ms;
    session.continueMessage = await sendArcadeVisual(session,continuePayload(session));
    phaseTimer(session, Math.max(1, session.deadline - Date.now()), () => finishContinue(session),'continue');
}

async function openBallot(session, { title, description, voters, options, choose, ms = CONTINUE_MS, canFinishEarly = () => true, allowPendingVoter = false, publicGameVote = false, resultInPlace = false, fmkPreview = null, resumeKind315=null,first315=false }) {
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    session.phase = 'ballot';
    const ballot = {
        id: session.ballotId = (session.ballotId || (Date.now()*1000+randomInt(1000))) + 1,
        voters, options, votes: new Map(), choose, title, description, canFinishEarly, allowPendingVoter, publicGameVote, resultInPlace, fmkPreview:Boolean(fmkPreview), publicVoteStarted: false,resumeKind315,first315
    };
    session.ballot = ballot;
    session.deadline = publicGameVote ? publicCutoff(session) : Date.now() + ms;
    const payload=ballotPayload(session,ballot);
    if(fmkPreview)payload.files=[new AttachmentBuilder(fmkPreview,{name:'fmk-vote-apercu.png'})];
    ballot.message = await sendArcadeVisual(session,silent(payload));
    phaseTimer(session, Math.max(1, session.deadline - Date.now()), () => finishBallot(session, ballot),'ballot');
}

function ballotPayload(session, ballot) {
    const options = ballot.options;
    const customId = controlId(session, 'ballot', ballot.id);
    const controls = options.length > 25
        ? new UserSelectMenuBuilder().setCustomId(customId).setPlaceholder('Sélectionner un.e participant.e')
        : new StringSelectMenuBuilder().setCustomId(customId).setPlaceholder('Choisir ton vote')
            .addOptions(options.map(({ value, label, emoji }) => ({ value, label: cut(label, 100), ...(emoji ? { emoji } : {}) })));
    const voteRows=[row(controls)];
    const components = (!session.stopVoteActive && !session.sunday && session.game)
        ? withLateJoin(session, voteRows)
        : voteRows;
    const page=embed(ballot.title, gameColor(session.game))
            .setAuthor({ name: 'Urne RegaDex · Vote en cours' })
            .setDescription(
                ballot.description + '\n' + SEP + '\n' +
                (ballot.publicGameVote ? '**' + ballot.votes.size + '** vote(s) · ' + (ballot.publicVoteStarted ? 'Clôture ' : 'En attente du premier vote · limite ') + expiry(session.deadline) : progressBar(ballot.votes.size, ballot.voters.size) + ' **' + ballot.votes.size + '/' + ballot.voters.size + '** vote(s) · Clôture ' + expiry(session.deadline))
            )
            .setFooter({ text: 'Ton choix reste anonyme jusqu’à la clôture' });
    if(ballot.publicGameVote||ballot.resumeKind315==='next'){
        const counts=new Map(options.map(o=>[o.value,0]));
        for(const value of ballot.votes.values())if(counts.has(value))counts.set(value,counts.get(value)+1);
        page.addFields({name:'Votes par mini-jeu',value:options.map(o=>(o.emoji||'🎮')+' **'+o.label+'** — '+counts.get(o.value)+' vote(s)').join('\n')});
        page.setFooter({text:'Les choix individuels restent anonymes.'});
    }
    if(ballot.fmkPreview)page.setImage('attachment://fmk-vote-apercu.png');
    return {embeds:[page],components,allowedMentions:{parse:[]}};
}

async function voteBallot(interaction, session, [id], explicitValue = null) {
    const ballot = session.ballot;
    const user = interaction.user.id;
    const value = explicitValue ?? interaction.values?.[0];
    if (session.phase !== 'ballot' || ballot?.id !== Number(id) || Date.now() >= session.deadline)
        return privateResponse(interaction, 'Ce vote est clos.');
    if (ballot.publicGameVote ? interaction.user.bot : !ballot.voters.has(user)) return privateResponse(interaction, 'Ce vote ne t’est pas ouvert.');
    if (!ballot.options.some(option => option.value === value)) return privateResponse(interaction, 'Ce choix ne fait pas partie du vote.');
    ballot.votes.set(user, value);
    if(ballot.resumeKind315==='ranking')markArcadeActivity315(session,user);
    if (ballot.publicGameVote && !ballot.publicVoteStarted) {
        ballot.publicVoteStarted = true;
        const remaining = Math.max(1, publicCutoff(session) - Date.now());
        phaseTimer(session, Math.min(CONTINUE_MS, Math.max(1, Math.floor(remaining / 2))), () => finishBallot(session, ballot),'ballot');
    }
    touchInteraction(session, interaction);
    await privateResponse(interaction, '✅ Ton vote est enregistré.');
    if (!ballot.publicGameVote && ArcadeQol.allDone(ballot.voters,session.afk315,ballot.votes) && ballot.canFinishEarly(ballot.votes)) await finishBallot(session, ballot);
    else await editPlayMessage(session, ballot.message, ballotPayload(session, ballot));
}

async function finishBallot(session, ballot) {
    if (session.ballot !== ballot || session.phase !== 'ballot') return;
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    session.phase = 'game';
    const counts = new Map();
    for (const choice of ballot.votes.values()) counts.set(choice, (counts.get(choice) || 0) + 1);
    const maximum = Math.max(0, ...counts.values());
    const leaders = [...counts].filter(([, count]) => count === maximum).map(([value]) => value);
    const summary = ballot.votes.size
        ? ballot.options
            .filter(option => counts.has(option.value))
            .sort((a, b) => (counts.get(b.value) || 0) - (counts.get(a.value) || 0))
            .map(option => {
                const count = counts.get(option.value) || 0;
                const crown = count === maximum ? '👑 ' : '• ';
                return crown + '**' + escapeText(option.label) + '** — `' + count + ' vote' + (count > 1 ? 's' : '') + '`';
            })
            .join('\n').slice(0, 3800)
        : 'Aucun vote enregistré.';
    if(ballot.resultInPlace){
        await editPlayMessage(session,ballot.message,{components:[]});
    }else{
        await editPlayMessage(session, ballot.message, {
            embeds: [embed(ballot.title, gameColor(session.game)).setAuthor({ name: 'Résultat du scrutin' }).setDescription(summary)],
            components: []
        });
    }
    await ballot.choose(leaders, ballot.votes, summary);
}

async function openPublicGameVote(session, first = false) {
    if (!publicWindowOpen(session)) return closeSession(session, publicClosedReason315(session));
    if (first) { session.players.clear(); session.people.clear(); }
    await openBallot(session, {
        resumeKind315:'public',first315:first,title: first ? (session.special315?'⭐ Soirée exceptionnelle · Choisissez le jeu':'☀️ Dimanche RegaDex · Choisissez le jeu') : '🎮 Prochain mini-jeu',
        description: 'Choisis parmi les six mini-jeux. Le vote attend le premier choix jusqu’à '+sessionEndLabel315(session)+', puis laisse une minute maximum pour voter (moins à l’approche de la clôture). En cas d’égalité, Cacabot tire au sort. Une partie lancée peut se terminer après la clôture.',
        voters: new Set(), publicGameVote: true,
        options: Object.entries(GUIDES).map(([value, [label, , emoji]]) => ({ value, label, emoji })),
        choose: async (leaders, votes) => {
            if (!leaders.length || !publicWindowOpen(session)) return closeSession(session, publicClosedReason315(session));
            session.game = leaders[randomInt(leaders.length)];
            if (!first) for (const id of session.players.keys()) if (!votes.has(id)) session.players.delete(id);
            await sendArcadeVisual(session,silent({ embeds: [embed('📊 Résultat du vote', gameColor(session.game))
                .setDescription('Le prochain jeu est **' + GUIDES[session.game][0] + '**. Les inscriptions ouvrent maintenant.')] }));
            return openLobby(session);
        }
    });
    if (first) void notifyPlaySubscribers(session, true);
}

async function nextGamePoll(session, voters) {
    if (session.test && !session.sunday) voters = new Set([...voters].filter(id => !session.bots.has(id)));
    if (!voters.size) return closeSession(session, 'Session terminée. Merci d’avoir joué !');
    const options = Object.entries(GUIDES).map(([value, [label, , emoji]]) => ({ value, label, emoji }));
    await openBallot(session, {
        resumeKind315:'next',title: '🎮 Prochain mini-jeu',
        description: session.sunday
            ? 'Votez pour le prochain mini-jeu. Le scrutin se ferme quand tout le monde a voté ou après une minute. En cas d’égalité, Cacabot tire au sort.'
            : 'Choisissez le prochain jeu à enchaîner. En cas d’égalité, Cacabot départage au hasard.',
        voters, options, choose: async (leaders, votes) => {
            if (!leaders.length) return closeSession(session, 'Aucun vote enregistré. La session est terminée.');
            const winner = leaders[randomInt(leaders.length)];
            if (!session.players.has(session.host)) session.host = session.players.keys().next().value || votes.keys().next().value;
            session.game = winner;

            const counts = new Map();
            for (const choice of votes.values()) counts.set(choice, (counts.get(choice) || 0) + 1);
            const votedGames = [...counts.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([gid, cnt]) => {
                    const [gName, , gEmoji] = GUIDES[gid] || [gid, '', '🎮'];
                    return (gid === winner ? '👑 ' : '• ') + gEmoji + ' **' + gName + '** — `' + cnt + ' vote' + (cnt > 1 ? 's' : '') + '`';
                }).join('\n');

            await sendArcadeVisual(session,silent({
                embeds: [embed(gameTitle(session), gameColor(winner))
                    .setAuthor({ name: 'RegaDex Arcade • Changement de mini-jeu' })
                    .setDescription(
                        (leaders.length > 1
                            ? '🎲 Égalité départagée en faveur de **' + GUIDES[winner][0] + '** !'
                            : '🏆 Le scrutin a sélectionné **' + GUIDES[winner][0] + '** !') +
                        '\n' + SEP + '\n**🗳️ Jeux votés :**\n' + (votedGames || '*Aucun vote*')
                    )
                    .setFooter({ text: 'Ouverture d’une nouvelle table d’inscription...' })],
                allowedMentions: { parse: [] }
            }));
            await openLobby(session);
        }
    });
}

function gameModal(session, op, title, fields) {
    const modal = new ModalBuilder()
        .setCustomId(controlId(session, 'gameaction', session.lobbyId, session.state.revision, op))
        .setTitle(title);
    for (const field of fields) {
        const input=new TextInputBuilder().setCustomId(field.id).setLabel(field.label).setStyle(field.paragraph ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(field.required !== false).setMaxLength(field.max || 180);
        if(field.value)input.setValue(cut(field.value,field.max||180));modal.addComponents(row(input));
    }
    return modal;
}

async function cardFile(card,name='carte.png'){
    let buffer=await readArcadeCardBuffer(card);
    if(!buffer){
        const canvas=createCanvas(280,392),ctx=canvas.getContext('2d');
        ctx.fillStyle='#161225';ctx.fillRect(0,0,280,392);
        drawWrappedLemonMilk(ctx,card.name,140,196,250,300,24,12,cardTheme(card).hex);
        buffer=exportPng(canvas);
    }
    return new AttachmentBuilder(buffer,{name});
}

function distance(a, b) {
    let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
    let older;
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(next[j - 1] + 1, previous[j] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                next[j] = Math.min(next[j], older[j - 2] + 1);
            }
        }
        older = previous;
        previous = next;
    }
    return previous[b.length];
}

function matchesCard(query, target, names) {
    const guess = answerKey(query);
    if (!guess || guess.length > 100) return false;
    const expected = nameKeys(target);
    if (expected.has(guess)) return true;

    const compactGuess = guess.replace(/\s+/g, '');
    const compactExpected = new Set([...expected].map(n => n.replace(/\s+/g, '')));
    if (compactExpected.has(compactGuess)) return true;

    const noArtGuess = stripFrenchArticle(guess);
    const noArtExpected = new Set([...expected].map(stripFrenchArticle).filter(Boolean));
    if (noArtGuess.length >= 3 && noArtExpected.has(noArtGuess) && !names.has(guess)) return true;

    const threshold = guess.length >= 8 ? 2 : guess.length >= 4 ? 1 : 0;
    if (!threshold || names.has(guess)) return false;
    let best = Infinity;
    for (const name of expected) best = Math.min(best, distance(guess, name));
    for (const name of compactExpected) best = Math.min(best, distance(compactGuess, name));
    return best <= threshold && ![...names].some(name => !expected.has(name) && Math.abs(guess.length - name.length) <= best && distance(guess, name) <= best);
}

const CAVALE_IGNORED_WORDS = new Set([
    'a', 'à', 'au', 'aux', 'avec', 'ce', 'ces', 'cette', 'ceux', 'chaque', 'chez',
    'comme', 'dans', 'de', 'des', 'du', 'elle', 'elles', 'en', 'entre', 'est', 'et',
    'eux', 'il', 'ils', 'je', 'la', 'le', 'les', 'leur', 'leurs', 'lui', 'ma', 'mais',
    'me', 'meme', 'mes', 'moi', 'mon', 'ne', 'nos', 'notre', 'nous', 'on', 'ou', 'par',
    'pas', 'pour', 'que', 'quel', 'quelle', 'quelles', 'quels', 'qui', 'sa', 'sans',
    'se', 'ses', 'son', 'sous', 'sur', 'ta', 'te', 'tes', 'toi', 'ton', 'tous', 'tout',
    'toute', 'toutes', 'tu', 'un', 'une', 'vos', 'votre', 'vous', 'y', 'c', 'd', 'j',
    'l', 'm', 'n', 's', 't', 'qu', 'the', 'and', 'for', 'from', 'of', 'to', 'in', 'on',
    'at', 'by', 'with', 'a', 'an'
]);

function cavaleMeaningfulTokens(value) {
    return answerKey(value).split(/\s+/).filter(token =>
        token.length >= 3 && !CAVALE_IGNORED_WORDS.has(token)
    );
}

function isEpsysCard(target) {
    return /\bepsys\b/i.test(answerKey(target?.name || ''));
}

function epsysTokenMatches(gTok, tTok) {
    if (gTok === tTok) return true;
    if (gTok === 'pepys' && tTok === 'epsys') return false;
    const maxDist = tTok.length >= 8 ? 2 : tTok.length >= 4 ? 1 : 0;
    return maxDist > 0 && Math.abs(gTok.length - tTok.length) <= maxDist && distance(gTok, tTok) <= maxDist;
}

function matchesCavaleCard(query, target, names) {
    const guess = answerKey(query);
    if (!guess || guess.length > 100) return false;

    if (isEpsysCard(target)) {
        const exactTarget = { ...target, baseName: target.name };
        if (matchesCard(guess, exactTarget, names)) return true;
        const targetTokens = cavaleMeaningfulTokens(target.name);
        if (targetTokens.length <= 1) return false;
        const guessTokens = guess.split(/\s+/).filter(Boolean);
        const used = new Set();
        return targetTokens.every(tTok => {
            const idx = guessTokens.findIndex((gTok, i) => !used.has(i) && epsysTokenMatches(gTok, tTok));
            if (idx === -1) return false;
            used.add(idx);
            return true;
        });
    }

    if (matchesCard(guess, target, names)) return true;

    const expectedTokens = new Set([...nameKeys(target)].flatMap(cavaleMeaningfulTokens));
    return cavaleMeaningfulTokens(guess).some(token => expectedTokens.has(token));
}

function cavaleStandingsLine(session) {
    const entries = ranked([...session.scores].map(([user, score]) => ({ user, score })));
    return entries.length
        ? entries.slice(0, 10).map(item => '**#' + item.rank + '** · ' + escapeText(session.people.get(item.user)?.name || 'Membre') + ' — **' + item.score + '** carte' + (item.score === 1 ? '' : 's')).join('\n')
        : '*Aucune carte trouvée pour l’instant*';
}

const cavaleCardId = card => String(card.id || (card.setNumber + '-' + card.numCode));
const cavaleDuration = ms => (Math.max(0, ms) / 1000).toFixed(1).replace('.', ',') + ' s';

function cavaleTestControls(session, reveal = false, last = false) {
    if (!session.test) return [];
    return [row(
        ...(!reveal ? [gameButton(session, 'cavaleNextZoom', session.state.zoom + 1 < CAVALE_ZOOM_LEVELS ? 'Prochain zoom' : 'Révéler la carte', ButtonStyle.Primary, '', '🔍')] : []),
        gameButton(session, 'cavaleNextRound', last ? 'Voir le podium' : 'Prochaine manche', ButtonStyle.Success, '', '⏩')
    )];
}

async function startCavale(session) {
    const state = session.state;
    const catalog = playCatalog(session, true);
    state.cards = sampleCards(CAVALE_CARD_COUNT, new Set(), true, null, catalog,session,'cavale:cards');
    arcadeRemember315(session,'cavale:cards',state.cards,c=>c.id);
    if (!state.cards.length) return finishGame(session, 'Aucune carte disponible dans le catalogue.');
    state.catalog = catalog;
    state.names = new Set(catalog.flatMap(card => [...nameKeys(card)]));
    state.wonCards = new Map();
    state.records = [];
    state.index = Math.min(Math.max(0, state.cards.length - 1), Math.max(0, (session.startRound || 1) - 1));
    await cavaleRound(session);
}

async function cavaleRound(session) {
    const state = session.state;
    if (state.index >= state.cards.length) {
        const entries = ranked([...session.scores].map(([user, score]) => ({ user, score })));
        const top = entries.filter(entry => entry.rank <= 3);
        await rewardMinigameWinners(session, entries.filter(entry => entry.rank === 1).map(entry => entry.user), entries);
        const result = embed('🔍 Cartes Zoom • Podium', gameColor(session.game))
            .setAuthor({ name: 'RegaDex Arcade • Résultats' })
            .setDescription(cut(entries.length ? entries.map(entry => (['🥇','🥈','🥉'][entry.rank-1] || '**#'+entry.rank+'**') + ' · **' + escapeText(session.people.get(entry.user)?.name || 'Membre') + '** — ' + entry.score + ' carte' + (entry.score === 1 ? '' : 's')).join('\n') : 'Aucune carte trouvée pendant la partie.', 4096));
        const found = state.records.filter(record => record.winner);
        const best = found.length ? Math.min(...found.map(record => record.elapsed)) : null;
        const mean = found.length ? found.reduce((sum, record) => sum + record.elapsed, 0) / found.length : null;
        result.addFields({ name: 'Cartes trouvées', value: found.length + ' / ' + state.records.length, inline: true },
            { name: 'Meilleur temps', value: best === null ? '—' : cavaleDuration(best), inline: true },
            { name: 'Temps moyen', value: mean === null ? '—' : cavaleDuration(mean), inline: true });
        const image = await cavaleFinalCanvas(session, top, state.records).catch(error => { console.warn('[PLAY] Podium Cartes Zoom :', error); return null; });
        if (image) result.setImage('attachment://zoom-podium.jpg');
        return finishGame(session, result, image ? new AttachmentBuilder(image, { name: 'zoom-podium.jpg' }) : null);
    }
    const joined = [...new Set([...(session._freshJoined || []), ...promotePending(session)])];
    session._freshJoined = null;
    state.lateJoined = joined;
    gameStep(session, 'guess');
    state.zoom = 0;
    state.zoomAnchor315=null;state.zoomVotes315=new Set();
    state.botGuesses = new Map();
    try {
        state.image = await loadArcadeCardProxy(state.cards[state.index],700);
        if(!state.image)throw Error('Proxy Arcade indisponible : '+state.cards[state.index].id);
    } catch (error) {
        console.warn('[PLAY] Illustration de Cartes zoom indisponible :', error);
        state.index++;
        session._freshJoined = joined;
        return cavaleRound(session);
    }
    state.roundStarted = Date.now();
    await cavaleZoom(session);
}

async function advanceCavaleZoom(session) {
    const state = session.state;
    if (session.phase !== 'game' || state.step !== 'guess' || session.stopVoteActive) return;
    if (state.zoom + 1 >= CAVALE_ZOOM_LEVELS) return revealCavale(session);
    state.zoom++;state.zoomVotes315=new Set();
    return cavaleZoom(session);
}

async function cavaleAction(interaction, session, op) {
    const state = session.state;
    if(op==='cavaleFastZoom'){
        if(state.step!=='guess'||state.zoom>=CAVALE_ZOOM_LEVELS-1||session.afk315?.has(interaction.user.id))return privateResponse(interaction,'Ce vote de dézoom est indisponible.');
        state.zoomVotes315||=new Set();state.zoomVotes315.add(interaction.user.id);
        await interaction.deferUpdate();
        return refreshZoomVotes315(session);
    }
    if (!session.test || interaction.user.id !== session.host) return privateResponse(interaction, 'Cette action est réservée au mode test.');
    if (op === 'cavaleNextZoom' && state.step === 'guess') {
        await interaction.deferUpdate();
        return advanceCavaleZoom(session);
    }
    if (op === 'cavaleNextRound' && ['guess','reveal'].includes(state.step)) {
        await interaction.deferUpdate();
        if (state.step === 'guess') return revealCavale(session, null, true);
        return cavaleRound(session);
    }
    return privateResponse(interaction, 'Cette action a expiré.');
}

function zoomVoteRows315(session){
    const state=session.state,ids=ArcadeQol.activeIds(session.players.keys(),session.afk315);
    const count=ids.filter(id=>state.zoomVotes315?.has(id)).length,needed=Math.max(1,Math.ceil(ids.length/2));
    return state.zoom<CAVALE_ZOOM_LEVELS-1?[row(gameButton(session,'cavaleFastZoom','Dézoomer ('+count+'/'+needed+')',ButtonStyle.Primary,'','🔍'))]:[];
}
async function refreshZoomVotes315(session){
    if(session.state?.step!=='guess'||session.stopVoteActive)return;
    const ids=ArcadeQol.activeIds(session.players.keys(),session.afk315);
    if(session.state.zoom<CAVALE_ZOOM_LEVELS-1&&ids.length&&ids.filter(id=>session.state.zoomVotes315?.has(id)).length>=Math.ceil(ids.length/2))return advanceCavaleZoom(session);
    if(session.board)await editPlayMessage(session,session.board,{components:withLateJoin(session,[...cavaleTestControls(session),...zoomVoteRows315(session)])});
}
async function cavaleZoom(session, duration = CAVALE_ZOOM_MS) {
    const state = session.state;
    gameStep(session, 'guess');
    const source = state.image;
    if(!state.zoomAnchor315){
        const w=source.width,h=source.height,scan=createCanvas(w,h),ctx=scan.getContext('2d');
        ctx.drawImage(source,0,0,w,h);
        const id=state.cards[state.index].id,previous=scheduleState.zoomAnchors315?.[id]||[];
        state.zoomAnchor315=ArcadeQol.chooseAnchor(w,h,ctx.getImageData(0,0,w,h).data,previous);
        scan.width=scan.height=0;
        if(!session.test&&!session.canvasPreview){scheduleState.zoomAnchors315||={};scheduleState.zoomAnchors315[id]=[state.zoomAnchor315,...previous].slice(0,5);try{saveScheduleState();}catch(e){console.warn('[PLAY] Historique zoom :',e.message);}}
    }
    const {sx,sy,side}=ArcadeQol.crop(source.width,source.height,state.zoomAnchor315,state.zoom);

    const canvas = createCanvas(720, 780);
    const ctx = canvas.getContext('2d');
    await stage(ctx, canvas.width, canvas.height, { accent: '#00bcd4', noCornerStars: true });

    drawGlassCard(ctx, 32, 18, canvas.width - 64, 54, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(13, 12, 24, 0.84)', border: 'rgba(0, 188, 212, 0.45)' });
    drawFivePointStar(ctx, 90, 45, 11, 5, '#00bcd4', '#00bcd4');
    drawFivePointStar(ctx, canvas.width - 90, 45, 11, 5, '#00bcd4', '#00bcd4');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e0f7fa';
    ctx.font = 'bold 22px "LemonMilk", "Sans"';
    ctx.fillText('CARTE ' + (state.index + 1) + '/' + state.cards.length + '  •  INDICE ' + (state.zoom + 1) + '/' + CAVALE_ZOOM_LEVELS, canvas.width / 2, 45);

    const frameX = 48;
    const frameY = 92;
    const frameSize = 624;
    drawGlassCard(ctx, frameX - 6, frameY - 6, frameSize + 12, frameSize + 12, { radius: ARCADE_CORNER_RADIUS, fill: '#0b0916', border: '#00bcd4', lineWidth: 2.5 });
    ctx.save();
    drawRoundRect(ctx, frameX, frameY, frameSize, frameSize, ARCADE_CORNER_RADIUS);
    ctx.clip();
    ctx.drawImage(source, sx, sy, side, side, frameX, frameY, frameSize, frameSize);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#a5b4fc';
    ctx.font = 'bold 16px "LemonMilk", "Sans"';
    ctx.fillText('ÉCRIS LE NOM DE LA CARTE DANS LE SALON', canvas.width / 2, 748);

    const png = exportPng(canvas);
    const realJoined = (state.lateJoined || []).filter(id => !session.bots.has(id));
    state.lateJoined = [];
    const contentPrefix = (realJoined.length && !session.test)
        ? '🔔 Nouvelle manche ! ' + realJoined.map(id => playerRef(session, id)).join(' ') + ' rejoint la partie !'
        : null;
    const deadline = Date.now() + duration;
    await gameBoard(
        session,
        'Écris directement le nom de la carte dans le salon *(fautes légères tolérées)*.\n' +
        'Temps écoulé : **' + cavaleDuration(Date.now() - state.roundStarted) + '**\n' +
        (state.zoom + 1 < CAVALE_ZOOM_LEVELS ? 'Prochain dézoom : ' : 'Révélation : ') + expiry(deadline),
        [...cavaleTestControls(session),...zoomVoteRows315(session)],
        new AttachmentBuilder(png, { name: 'indice.png' }),
        realJoined,
        '🔍 Cartes zoom · Carte ' + (state.index + 1) + '/' + state.cards.length,
        [
            { name: 'Niveau de zoom', value: progressBar(state.zoom + 1, CAVALE_ZOOM_LEVELS, CAVALE_ZOOM_LEVELS) + ' **Indice ' + (state.zoom + 1) + '/' + CAVALE_ZOOM_LEVELS + '**', inline: true },
            { name: 'Scores actuels', value: cavaleStandingsLine(session), inline: false }
        ],
        { ...(contentPrefix ? { contentPrefix } : {}), inPlace: state.zoom > 0 || duration !== CAVALE_ZOOM_MS }
    );
    phaseTimer(session, Math.max(1, deadline - Date.now()), () => advanceCavaleZoom(session),'zoom');
}

async function cavaleGuess(session, message) {
    if (session.stopVoteActive || session.phase !== 'game' || session.state.step !== 'guess' || !session.players.has(message.author.id)) return false;
    const state = session.state;
    if (session.deadline <= (message.createdTimestamp||Date.now()) || (message.createdTimestamp&&message.createdTimestamp<state.roundStarted))return false;
    const guess=answerKey(message.content);
    const correct=matchesCavaleCard(message.content,state.cards[state.index],state.names);
    if(correct||state.names.has(guess))markArcadeActivity315(session,message.author.id);
    if(!correct)return false;
    await revealCavale(session, message.author.id);
    return true;
}

async function revealCavale(session, winner = null, skipped = false) {
    const state = session.state;
    if (session.phase !== 'game' || state.step !== 'guess') return;
    const elapsed = Math.max(0, Date.now() - state.roundStarted);
    gameStep(session, 'reveal');
    const card = state.cards[state.index], theme = cardTheme(card);
    const last = state.index === state.cards.length - 1;
    const record = { card, winner, elapsed, zoom: state.zoom, skipped };
    state.records.push(record);
    if (winner) {
        session.scores.set(winner, (session.scores.get(winner) || 0) + 1);
        const list = state.wonCards.get(winner) || [];
        list.push(card);
        state.wonCards.set(winner, list);
    }
    const image = await cavaleRevealCanvas(session, record, state.index + 1, state.cards.length).catch(error => {
        console.warn('[PLAY] Canvas révélation Cartes Zoom :', error); return null;
    });
    const text = winner ? '🎉 ' + playerRef(session, winner) + ' **remporte la carte !**\n⏱️ **' + cavaleDuration(elapsed) + '** · Indice ' + (state.zoom+1) + '/' + CAVALE_ZOOM_LEVELS
        : skipped ? '⏩ Manche passée en mode test.' : '⌛ Temps écoulé ! Personne n’a trouvé la carte.';
    await gameBoard(session, text + '\n' + SEP + '\n**' + escapeText(card.name) + '** · `' + cavaleCardId(card) + '`\n' + theme.emoji + ' *' + escapeText(card.rarity) + '* · ' + escapeText(cardSetLabel(card)),
        skipped ? [] : cavaleTestControls(session, true, last),
        image ? new AttachmentBuilder(image, { name: 'zoom-revelation.jpg' }) : await cardFile(card),
        [], '🔍 Carte révélée · ' + (state.index + 1) + '/' + state.cards.length,
        [{ name: 'Classement provisoire', value: cavaleStandingsLine(session), inline: false }],
        { noLateJoin: skipped, footer: skipped ? 'Manche passée' : last ? 'Dernière carte • Podium dans 10 secondes' : 'Prochaine carte dans 10 secondes' });
    state.image = null;
    state.index++;
    if (skipped) return cavaleRound(session);
    phaseTimer(session, CAVALE_REVEAL_GAP_MS, () => cavaleRound(session),'cavaleNext');
}

async function renderDevineVolunteers(session) {
    const state = session.state;
    if(session.test){
        const bots=[...session.bots.keys()].filter(id=>session.players.has(id));
        const controls=[row(
            gameButton(session,'testmj','Assurer le rôle de MJ',ButtonStyle.Primary,'host','🎭'),
            gameButton(session,'testmj','MJ bot aléatoire',ButtonStyle.Secondary,'bot','🤖').setDisabled(!bots.length),
            gameButton(session,'testmj','Tirage au sort',ButtonStyle.Success,'random','🎲')
        )];
        if(bots.length)controls.push(row(gameSelect(session,'testmjbot',bots.map(id=>({label:session.bots.get(id).name,value:id})), 'Choisir précisément le bot MJ')));
        return gameBoard(session,'**Mode test :** choisis qui assurera le rôle de MJ. Sans choix, tirage au sort '+expiry(session.deadline)+'.',controls,null,[],'🎯 Devine-carte · Choix du MJ',[],{inPlace:true});
    }
    const list = [...state.volunteers].map(id => '• ' + playerRef(session, id)).join('\n') || '*Aucun.e volontaire pour le moment*';
    await gameBoard(
        session,
        'Qui souhaite incarner le rôle de **Maître.sse du Jeu (MJ)** ?\nLe tirage au sort aura lieu ' + expiry(session.deadline) + '.',
        [row(
            gameButton(session, 'volunteer', 'Être volontaire', ButtonStyle.Primary, '', '✋'),
            gameButton(session,'unvolunteer','Me retirer',ButtonStyle.Secondary,'','↩️'),
            gameButton(session, 'drawmj', 'Lancer le tirage', ButtonStyle.Success, '', '🎲').setDisabled(state.volunteers.size === 0)
        )],
        null, [], '🎯 Devine-carte · Choix du MJ',
        [{ name: 'Volontaires (' + state.volunteers.size + ')', value: list, inline: false }],{inPlace:true}
    );
}

async function startDevine(session) {
    const state = session.state;
    state.volunteers = new Set();
    gameStep(session, 'volunteer');
    session.deadline = Date.now() + DEVINE_VOLUNTEER_MS;
    await renderDevineVolunteers(session);
    phaseTimer(session, DEVINE_VOLUNTEER_MS, () => setupDevine(session),'devineSetup');
}

async function setupDevine(session, forcedMj = null) {
    const state = session.state;
    clearTimeout(session.timer);
    clearTimeout(session.botTimer);
    if(session.test){
        if(forcedMj&&!session.players.has(forcedMj))return;
        state.mj=forcedMj||shuffled(session.players.keys())[0];
    }else{
        if (!state.volunteers.size) return finishGame(session, 'Aucun.e volontaire pour être MJ. On passe au vote du prochain jeu.');
        const volunteers=shuffled([...state.volunteers].filter(id=>session.players.has(id)));
        if(!volunteers.length)return finishGame(session,'Aucun.e volontaire disponible.');
        const recent=scheduleState.recentContent315?.['devine:mj']||[];
        const fresh=volunteers.filter(id=>!recent.includes(id));
        if(fresh.length)state.mj=fresh[0];
        else if(volunteers.length===1)state.mj=volunteers[0];
        else return finishGame(session,'Aucun.e volontaire éligible : les MJ des deux dernières parties ne peuvent pas être désigné.e.s à nouveau.');
    }
    state.card = sampleCards(1, new Set(), true,null,null,session,'devine:cards')[0];
    state.secretChoice315=0;
    state.secretSeen315=state.card?[state.card.id]:[];
    if (!state.card) return finishGame(session, 'Le catalogue ne contient aucune carte disponible.');
    if(arcadeRewardsEnabled315(session)){
        scheduleState.recentContent315||={};
        const recent=scheduleState.recentContent315['devine:mj']||[];
        scheduleState.recentContent315['devine:mj']=[...recent,state.mj].slice(-2);
        saveScheduleState();
    }
    state.names = new Set(getPlayCatalog().flatMap(card => [...nameKeys(card)]));
    if(session.test){
        state.botCatalog=getPlayCatalog();
        state.botQuestionBank=DevineBots.questionBank(state.botCatalog);
        state.botAttempts=new Map();
    }
    const ids = [...session.players.keys()].filter(id => id !== state.mj);
    const limit = ids.length >= 5 ? 3 : ids.length >= 3 ? 4 : 5;
    state.investigators = new Map(ids.map(id => [id, { left: limit, misses: 0, paused: false, lastPassed: false }]));
    state.order = shuffled(ids);
    state.cursor = 0;
    state.log = [];
    state.idleActors = new Set();
    state.questionLimit=limit;
    state.questionsAsked=0;state.proposals=0;state.wrongProposals=0;state.attemptedCards315=[];
    state.startedAt=null;state.finishedAt=null;state.secretCanvasPromise=null;
    gameStep(session, 'mjReady');
    await gameBoard(
        session,
        playerRef(session, state.mj) + (session.test ? ' est désigné.e comme **Maître.sse du Jeu** !\n' : ' est tiré.e au sort comme **Maître.sse du Jeu** !\n') +
        'Clique ci-dessous pour découvrir ta carte secrète, en changer si nécessaire, puis confirmer pour lancer la partie *(**' + limit + '** questions par joueur.euse)*.\n\n' +
        'Expiration ' + expiry(Date.now() + CONTINUE_MS) + '.',
        [row(gameButton(session, 'secret', 'Ouvrir la carte secrète', ButtonStyle.Primary, '', '🗝️'))],
        null, [state.mj]
    );
    phaseTimer(session, CONTINUE_MS, () => openDevineStop(session),'devineStop');
}

function devineHistory(session) {
    return session.state.log.map(({asker,question,answer},i)=>{
        const icon=answer==='Oui'?'✅':answer==='Non'?'❌':'🔁';
        return '**'+String(i+1).padStart(2,'0')+'.** '+escapeText(question)+'\n'+icon+' **'+answer+'** · '+playerRef(session,asker);
    });
}

function clearTurnPrompt(state) {
    const msg = state?.turnPromptMsg;
    if (state) state.turnPromptMsg = null;
    if (msg) void msg.delete().catch(() => {});
}

function devineUtilities(session) {
    return [row(
        button(controlId(session, 'binder'), 'Classeur', ButtonStyle.Secondary, '📖'),
        gameButton(session, 'history', 'Historique', ButtonStyle.Secondary, '', '📜').setDisabled(!session.state.log?.length)),row(
        gameButton(session, 'return', 'Reprendre', ButtonStyle.Secondary, '', '🔄').setDisabled(![...session.state.investigators.values()].some(p => p.paused)),
        gameButton(session, 'secretView', 'Carte Secrète', ButtonStyle.Secondary, '', '🗝️')
    )];
}

async function devineBoard(session,status,controls,mentions=[]){
    const state=session.state,players=[...state.investigators.entries()];
    const remaining=players.reduce((n,[,p])=>n+Math.max(0,p.left),0);
    const total=players.length*(state.questionLimit||0);
    const used=Math.max(0,total-remaining);
    const lines=devineHistory(session),recent=[];
    let size=0;
    for(const line of lines.slice(-5).reverse()){
        if(size+line.length+2>1024)break;
        recent.unshift(line);size+=line.length+2;
    }
    const quotas=players.map(([id,p])=>(p.paused?'💤 ':id===state.current?'▶️ ':'• ')+playerRef(session,id)+' : **'+p.left+'/'+state.questionLimit+'**').join('\n');
    const fields=[
        {name:'🎭 Maître.sse du jeu',value:playerRef(session,state.mj),inline:false},
        {name:'📊 Questions utilisées',value:progressBar(used,total,14)+' **'+used+'/'+total+'**\n'+remaining+' restante(s) · '+(state.questionsAsked??state.log.length)+' posée(s), reformulations comprises',inline:false},
        {name:'👥 Questions restantes par joueur.euse',value:cut(quotas||'—',1024),inline:false},
        {name:'📜 Dernières questions ('+state.log.length+')',value:recent.join('\n\n')||'*Aucune question répondue pour le moment.*',inline:false}
    ];
    const attempts=state.attemptedCards315||[];
    fields.push({name:'Cartes tentées ('+attempts.length+')',value:cut(attempts.slice(-20).map(a=>'• '+escapeText(a.name)).join('\n')||'Aucune carte tentée.',1024),inline:false});
    let art=null;
    try{
        const log=[...(state.log||[]),...(state.pendingQuestion&&['waitingMJ','stopVote'].includes(state.step)?[{...state.pendingQuestion,answer:'En attente'}]:[])],shown=log.slice(-40),W=1100,baseH=130+Math.max(1,shown.length)*92,attemptList=[...new Map(attempts.map(a=>[a.id||a.name,a])).values()].slice(-20),H=baseH+(attemptList.length?85+Math.ceil(attemptList.length/2)*45:0);
        const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
        cavaleArcadeBackground(ctx,W,H,'#FFD700',{minimal:true});
        cavaleText(ctx,'HISTORIQUE DES QUESTIONS • '+log.length,W/2,48,32,'#FFD700',W-80,true);
        shown.forEach((q,i)=>{
            const y=90+i*92,color=q.answer==='Oui'?'#56D99B':q.answer==='Non'?'#F07180':q.answer==='En attente'?'#777783':'#B29BFF';
            drawGlassCard(ctx,35,y,W-70,80,{radius:22,fill:'rgba(12,15,26,.95)',border:color,lineWidth:2});
            drawWrappedLemonMilk(ctx,(log.length-shown.length+i+1)+'. '+q.question,445,y+39,770,67,23,14,q.answer==='En attente'?'#9B9BA8':'#FFFFFF');
            cavaleText(ctx,q.answer,925,y+40,20,color,230,true);
        });
        if(!shown.length)cavaleText(ctx,'AUCUNE QUESTION RÉPONDUE',W/2,132,22,'#C3BAD7',W-80);
        if(attemptList.length){cavaleText(ctx,'CARTES DÉJÀ PROPOSÉES',W/2,baseH+25,25,'#FFD700',W-80);attemptList.forEach((a,i)=>cavaleText(ctx,a.name,275+(i%2)*550,baseH+65+Math.floor(i/2)*45,19,'#FFFFFF',510));}
        art=new AttachmentBuilder(exportPng(canvas),{name:'devine-historique.png'});
    }catch(error){console.warn('[PLAY] Historique Devine-carte :',error?.message||error);}
    const old=session.board,chat=arcadeLastChat315.get(session),prompt=state.turnPromptMsg;
    const latest=prompt?.id&&old?.id&&BigInt(prompt.id)>BigInt(old.id)?prompt.id:old?.id;
    const move=Boolean(old&&latest&&chat&&BigInt(chat)>BigInt(latest));
    if(move)session.board=null;
    try{
        await gameBoard(session,status,[...controls,...devineUtilities(session)],art,mentions,'🎯 Devine-carte',art?[...fields.slice(0,3),fields[fields.length-1]]:fields,{inPlace:!move});
        if(move&&session.board&&session.board.id!==old.id){
            await old.delete().catch(()=>old.edit({components:[]}).catch(()=>{}));
            clearTurnPrompt(state);
        }
    }catch(error){if(move&&!session.board)session.board=old;throw error;}
}

async function devineTurn(session, samePlayer = null) {
    const state = session.state;
    const withQuestions = [...state.investigators].filter(([, player]) => player.left > 0);
    const available = state.order.filter(id => !state.investigators.get(id).paused);
    if (!withQuestions.length) return devineLastChance(session);
    if (!available.length || available.every(id => state.idleActors.has(id))) return devineDormant(session);
    const finalQuestioner = withQuestions.length === 1 ? withQuestions[0][0] : null;
    if (finalQuestioner && !available.includes(finalQuestioner)) return devineLastChance(session);
    let current = samePlayer || finalQuestioner;
    if (!current) {
        for (let i = 0; i < state.order.length; i++) {
            const candidate = state.order[state.cursor++ % state.order.length];
            if (available.includes(candidate)) { current = candidate; break; }
        }
    }
    if (!current) return devineDormant(session);
    state.current = current;
    state.lastQuestioner = Boolean(finalQuestioner);
    state.pendingQuestion = null;state.guessChoices315=new Map();
    const investigator = state.investigators.get(current);
    gameStep(session, 'turn');
    session.deadline = Date.now() + DEVINE_TURN_MS;
    await devineBoard(
        session,
        'Au tour de ' + playerRef(session, current) + ' · **' + investigator.left + '** question(s) restante(s)\nFin du tour ' + expiry(session.deadline),
        [], []
    );
    const currentName = session.people.get(current)?.name || 'Enquêteur.rice';
    const turnEmbed = embed('❓ Question de ' + currentName, gameColor('devine'))
        .setDescription(
            playerRef(session, current) + ', à toi de jouer ! **' + investigator.left + '** question(s) restante(s).\n' +
            'Fin du tour ' + expiry(session.deadline) +
            (investigator.lastPassed ? '\n*Tu as passé le tour précédent : impossible de passer deux fois de suite.*' : '') +
            (session.test && session.bots.has(state.mj) && !session.bots.has(current) ? '\n\n🤖 Le bot en charge du jeu comprend les questions sur le Set, la rareté, la catégorie, le numéro et le nom (lettres, mots, début/fin). Il demande une reformulation si nécessaire.' : '')
        );
    const control = row(
        gameButton(session, 'ask', 'Poser Question', ButtonStyle.Primary, '', '❓').setDisabled(!investigator.left),
        gameButton(session, 'guess', 'Proposer Carte', ButtonStyle.Success, '', '🎯'),
        gameButton(session, 'pass', finalQuestioner ? 'Dernières réponses' : 'Passer Tour', ButtonStyle.Secondary, '', '⏭️').setDisabled(Boolean(investigator.lastPassed))
    );
    const realCurrent = session.bots.has(current) ? [] : [current];
    const promptPayload = {
        embeds: [turnEmbed],
        components: withLateJoin(session, [control,...devineUtilities(session)]),
        allowedMentions: { parse: [], users: realCurrent }
    };
    if (realCurrent.length) promptPayload.content = playerRef(session, current);
    if(state.turnPromptMsg){promptPayload.content=realCurrent.length?playerRef(session,current):'';state.turnPromptMsg=await editPlayMessage(session,state.turnPromptMsg,promptPayload)||state.turnPromptMsg;}
    else state.turnPromptMsg = await sendArcadeVisual(session,realCurrent.length ? promptPayload : silent(promptPayload)).catch(() => null);
    phaseTimer(session, Math.max(1,session.deadline-Date.now()), () => devinePass(session, true),'devinePass');
}

async function devinePass(session, expired) {
    const state = session.state;
    const player = state.investigators.get(state.current);
    if (expired && ++player.misses >= 2) player.paused = true;
    if (!expired) player.misses = 0;
    if (state.lastQuestioner) return devineLastChance(session);
    state.idleActors.add(state.current);
    await devineTurn(session);
}

async function devineDormant(session) {
    clearTurnPrompt(session.state);
    gameStep(session, 'dormant');
    session.deadline = Date.now() + CONTINUE_MS;
    await devineBoard(
        session,
        '⏸️ Personne n’a joué pendant le dernier tour de table. Cliquez pour reprendre avant ' + expiry(session.deadline) + '.',
        [row(gameButton(session, 'resume', 'Reprendre la partie', ButtonStyle.Primary, '', '▶️'))]
    );
    phaseTimer(session, CONTINUE_MS, () => finishDevine(session, 'Personne n’a repris la partie.'),'devineDormant');
}

async function devineLastChance(session) {
    clearTurnPrompt(session.state);
    gameStep(session, 'finalGuess');
    session.state.finalGuesses = new Set();
    session.deadline = Date.now() + CONTINUE_MS;
    await devineBoard(
        session,
        '⏳ **Dernière chance** — Chaque joueur.euse peut tenter une ultime proposition en privé avant ' + expiry(session.deadline) + '.',
        [row(gameButton(session, 'guess', 'Dernière Carte', ButtonStyle.Success, '', '🎯'))]
    );
    phaseTimer(session, CONTINUE_MS, () => finishDevine(session, 'Personne n’a trouvé pendant la dernière chance.'),'devineLast');
}

async function devineWaitingMJ(session) {
    gameStep(session, 'waitingMJ');
    session.deadline = Date.now() + CONTINUE_MS;
    const state = session.state;
    const { mj, pendingQuestion } = state;
    await devineBoard(
        session,
        playerRef(session, mj) + ', réponds à la question de ' + playerRef(session, pendingQuestion.asker) + ' avant ' + expiry(session.deadline) + '.',
        [row(gameButton(session, 'mjpanel', 'Pupitre MJ', ButtonStyle.Primary, '', '🎛️'))],
        []
    );
    const askerName = session.people.get(pendingQuestion.asker)?.name || 'Enquêteur.rice';
    const mjEmbed = embed('🎛️ Question de ' + askerName, gameColor('devine'))
        .setDescription(
            playerRef(session, mj) + ', réponds à ' + playerRef(session, pendingQuestion.asker) + ' :\n\n' +
            '> *' + escapeText(pendingQuestion.question) + '*\n\n⏳ Expiration ' + expiry(session.deadline)
        );
    const mjButtons = row(
        gameButton(session, 'answer', 'Oui', ButtonStyle.Success, 'yes', '✅'),
        gameButton(session, 'answer', 'Non', ButtonStyle.Danger, 'no', '❌'),
        gameButton(session, 'answer', 'À reformuler', ButtonStyle.Secondary, 'retry', '🔁')
    );
    if (state.turnPromptMsg) {
        const updated = await editPlayMessage(session, state.turnPromptMsg, {
            content: session.bots.has(mj) ? '' : playerRef(session, mj),
            embeds: [mjEmbed],
            components: withLateJoin(session, [mjButtons,...devineUtilities(session)]),
            allowedMentions: { parse: [], users: session.bots.has(mj) ? [] : [mj] }
        });
        if (updated) state.turnPromptMsg = updated;
    } else {
        const realMj = session.bots.has(mj) ? [] : [mj];
        state.turnPromptMsg = await sendArcadeVisual(session,silent({
            content: realMj.length ? playerRef(session, mj) : undefined,
            embeds: [mjEmbed],
            components: withLateJoin(session, [mjButtons,...devineUtilities(session)]),
            allowedMentions: { parse: [], users: realMj }
        })).catch(() => null);
    }
    phaseTimer(session, CONTINUE_MS, () => openDevineStop(session),'devineStop');
}

async function openDevineStop(session) {
    gameStep(session, 'stopVote');
    const state = session.state;
    state.stopVotes = new Set();
    await showDevineStop(session);
    session.resumeTimer315=null;checkpointArcade315(session);
    if (session.test) scheduleTestBots(session, session.timerRevision, CONTINUE_MS);
}

async function showDevineStop(session) {
    const state = session.state;
    const mjAction = state.pendingQuestion
        ? gameButton(session, 'mjpanel', 'Pupitre MJ', ButtonStyle.Primary, '', '🎛️')
        : gameButton(session, 'secret', 'Ouvrir la carte secrète', ButtonStyle.Primary, '', '🗝️');
    await devineBoard(
        session,
        '⚠️ La personne en charge du jeu n’a pas répondu à temps. Vous pouvez attendre ou voter pour arrêter (**' +
        state.stopVotes.size + '/' + Math.ceil(state.investigators.size / 2) + '** vote(s)).',
        [row(mjAction, gameButton(session, 'stop', 'Arrêter la partie', ButtonStyle.Danger, '', '🛑'))]
    );
}

async function finishDevine(session,reason,winner=null){
    const state=session.state;
    // Invalider les anciens contrôles avant le rendu et figer les statistiques.
    if(state.finishedAt!=null)return;
    state.finishedAt=Date.now();
    state.mjCompleted315=Boolean(state.startedAt&&(winner||reason==='Personne n’a trouvé pendant la dernière chance.'));
    if(winner)markArcadeActivity315(session,winner);
    clearTurnPrompt(state);
    gameStep(session,'finished');
    const theme=cardTheme(state.card),stats=devineStats(state);
    if(session.board)await editPlayMessage(session,session.board,{components:[]});
    session.board=null;
    const poster=await devineVictoryCanvas(session,winner).catch(error=>{
        console.warn('[PLAY] Canvas Devine-carte :',error);return null;
    });
    const attachment=poster?new AttachmentBuilder(poster,{name:'devine-resultat.jpg'}):await cardFile(state.card);
    await rewardMinigameWinners(session,winner?[winner]:[]);
    const page=embed(winner?'🎉 Carte trouvée !':'🎯 Carte révélée',gameColor('devine'))
        .setAuthor({name:'RegaDex Arcade • Devine-carte'})
        .setDescription((winner?playerRef(session,winner)+' a trouvé la carte secrète !':reason)+'\n\n**'+escapeText(state.card.name)+'** · '+theme.emoji+' '+escapeText(state.card.rarity)+' · '+escapeText(bmcCardNumberLabel(state.card)))
        .addFields({name:'Propositions incorrectes',value:String(stats.wrong),inline:true})
        .setImage('attachment://'+attachment.name);
    return finishGame(session,page,attachment);
}

async function devineAction(interaction, session, op, argument) {
    const state = session.state;
    const user = interaction.user.id;
    const investigator = state.investigators?.get(user);
    const ack = async message => {
        touchInteraction(session, interaction);
        await privateResponse(interaction, message);
    };
    if(['testmj','testmjbot'].includes(op)){
        if(!session.test||state.step!=='volunteer'||user!==session.host)return privateResponse(interaction,'Choix du MJ réservé à l’hôte du mode test.');
        let mj;
        if(op==='testmjbot'){
            mj=interaction.values?.[0];
            if(!session.bots.has(mj)||!session.players.has(mj))return privateResponse(interaction,'Ce bot ne participe pas.');
        }else if(argument==='host')mj=session.host;
        else if(argument==='bot')mj=shuffled([...session.bots.keys()].filter(id=>session.players.has(id)))[0];
        else if(argument==='random')mj=shuffled(session.players.keys())[0];
        if(!mj||!session.players.has(mj))return privateResponse(interaction,'Aucun MJ disponible.');
        await interaction.deferUpdate();
        return setupDevine(session,mj);
    }
    if (op === 'volunteer' && state.step === 'volunteer' && session.players.has(user)) {
        state.volunteers.add(user);
        await ack('✋ Tu es volontaire pour être MJ.');
        await renderDevineVolunteers(session);
        return;
    }
    if(op==='unvolunteer'&&state.step==='volunteer'){state.volunteers.delete(user);await ack('Tu ne te portes plus volontaire.');return renderDevineVolunteers(session);}
    if (op === 'drawmj' && state.step === 'volunteer') {
        if (user !== session.host) return privateResponse(interaction, 'Le lancement du tirage est réservé à la personne qui organise.');
        if (!state.volunteers.size) return privateResponse(interaction, 'Il faut au moins un.e volontaire.');
        touchInteraction(session, interaction);
        await interaction.deferUpdate();
        return setupDevine(session);
    }
    if (op === 'secretView' && state.step !== 'finished') {
        if(user!==state.mj)return privateResponse(interaction,'🗝️ La carte secrète est réservée à la personne en charge du jeu.');
        touchInteraction(session,interaction);
        return sendDevinePrivate(interaction,session,'🗝️ Rappel · Carte secrète','Les caractéristiques de ta carte sont affichées ci-dessous.',devineCanChoose315(state)?devineSecretControls315(session):[]);
    }
    if (['secret','secretreroll','secretready'].includes(op)) {
        if(user!==state.mj||!devineCanChoose315(state))return privateResponse(interaction,'Cette sélection est réservée au MJ avant le début de la partie.');
        if(op!=='secret'&&String(state.secretChoice315||0)!==argument)return privateResponse(interaction,'Cette carte a changé. Ouvre à nouveau le menu de la carte secrète.');
        touchInteraction(session,interaction);
        const description='Si tu ne connais pas cette carte, change-la autant de fois que nécessaire. Confirme uniquement lorsque tu souhaites lancer la partie.';
        if(op==='secret'&&!session.bots.has(user))return sendDevinePrivate(interaction,session,'🗝️ Carte secrète',description,devineSecretControls315(session));
        if(op==='secretreroll'){
            if(!devineReroll315(session))return privateResponse(interaction,'Aucune autre carte disponible.');
            await interaction.deferUpdate();
            return interaction.editReply(ArcadeVisuals.embeddedPayload({attachments:[],...await devinePrivatePayload(session,'🗝️ Carte secrète',description,devineSecretControls315(session))}));
        }
        if(!session.bots.has(user))await interaction.deferUpdate();
        state.startedAt=Date.now();
        arcadeRemember315(session,'devine:cards',[state.card],c=>c.id);
        await devineTurn(session);
        checkpointArcade315(session);
        if(!session.bots.has(user)){
            await interaction.editReply({components:[]}).catch(console.error);
        }
        return;
    }
    if (op === 'history' && state.log?.length) {
        const lines = devineHistory(session);
        const text = lines.join('\n');
        touchInteraction(session, interaction);
        if (text.length < 3900) return interaction.reply({
            embeds: [embed('📜 Historique des questions', gameColor('devine')).setDescription(text)],
            flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] }
        });
        const plain = state.log.map((item, index) => (index + 1) + '. ' + item.question + ' — ' + item.answer).join('\n');
        return interaction.reply({
            files: [new AttachmentBuilder(Buffer.from(plain), { name: 'historique-devine-carte.txt' })],
            flags: MessageFlags.Ephemeral
        });
    }
    if (op === 'return' && investigator?.paused && state.step !== 'finished') {
        investigator.paused = false;
        investigator.misses = 0;
        await ack('🔄 Tu reprends ta place dans la rotation.');
        if (state.step === 'dormant') {
            state.idleActors.clear();
            await devineTurn(session);
        }
        return;
    }
    if (op === 'resume' && state.step === 'dormant' && investigator) {
        investigator.paused = false;
        investigator.misses = 0;
        state.idleActors.clear();
        await ack('▶️ La partie reprend.');
        return devineTurn(session);
    }
    if (op === 'stop' && state.step === 'stopVote' && investigator) {
        state.stopVotes.add(user);
        await ack('🛑 Ton vote d’arrêt est enregistré.');
        if (state.stopVotes.size >= Math.ceil(state.investigators.size / 2)) return finishDevine(session, 'Les joueur.euses ont arrêté la partie.');
        return showDevineStop(session);
    }
    if (op === 'mjpanel' && user === state.mj && state.pendingQuestion && ['waitingMJ','stopVote'].includes(state.step)) {
        touchInteraction(session,interaction);
        return sendDevinePrivate(interaction,session,'🎛️ Pupitre du MJ',
            '**Question de '+playerRef(session,state.pendingQuestion.asker)+' :**\n> '+escapeText(state.pendingQuestion.question)+'\n\nRéponds Oui, Non ou demande une reformulation.',[row(
                gameButton(session,'answer','Oui',ButtonStyle.Success,'yes','✅'),
                gameButton(session,'answer','Non',ButtonStyle.Danger,'no','❌'),
                gameButton(session,'answer','À reformuler',ButtonStyle.Secondary,'retry','🔁')
            )]);
    }
    if (op === 'answer' && state.pendingQuestion && ['waitingMJ', 'stopVote'].includes(state.step) &&
        ['yes', 'no', 'retry'].includes(argument)) {
        if (user !== state.mj) return privateResponse(interaction, '🎭 La réponse est réservée à la personne en charge du jeu (' + playerRef(session, state.mj) + ') !');
        const question = state.pendingQuestion;
        touchInteraction(session, interaction);
        await interaction.deferUpdate().catch(() => {});
        if (argument === 'retry') {
            state.log.push({ ...question, answer: 'À reformuler' });
            return devineTurn(session, question.asker);
        }
        state.investigators.get(question.asker).left--;
        state.log.push({ ...question, answer: argument === 'yes' ? 'Oui' : 'Non' });
        markArcadeActivity315(session,user);
        state.idleActors.clear();
        return devineTurn(session);
    }
    if (['ask', 'guess', 'pass'].includes(op) && state.step === 'turn' && user !== state.current) {
        return privateResponse(interaction, '⏳ Ce n’est pas ton tour ! C’est à ' + playerRef(session, state.current) + ' de jouer.');
    }
    const onTurn = investigator && user === state.current && state.step === 'turn';
    const inFinal = investigator && state.step === 'finalGuess' && !state.finalGuesses.has(user);
    if (session.deadline > 0 && Date.now() >= session.deadline) return privateResponse(interaction, 'Le délai a expiré.');
    if (op === 'pass' && onTurn) {
        if (investigator.lastPassed) {
            return privateResponse(interaction, '⏭️ Tu ne peux pas passer deux fois de suite ! Pose une question ou propose une carte.');
        }
        investigator.lastPassed = true;
        await ack('⏭️ Tu passes sans dépenser de question.');
        return devinePass(session, false);
    }
    if (op === 'ask' && onTurn && investigator.left) {
        touchInteraction(session, interaction);
        return interaction.showModal(gameModal(session, 'question', 'Poser Question', [{ id: 'text', label: 'Question pour la personne en charge', max: 240 }]));
    }
    if (op === 'question' && onTurn && investigator.left) {
        const text = interaction.fields.getTextInputValue('text').trim();
        if (!text) return privateResponse(interaction, 'Écris une question avant de valider.');
        investigator.misses = 0;
        investigator.lastPassed = false;
        state.pendingQuestion = { asker: user, question: text };
        markArcadeActivity315(session,user);
        state.questionsAsked=(state.questionsAsked||0)+1;
        touchInteraction(session, interaction);
        await interaction.deferUpdate().catch(() => {});
        return devineWaitingMJ(session);
    }
    if (op === 'guess' && (onTurn || inFinal)) {
        touchInteraction(session, interaction);
        return interaction.showModal(gameModal(session, 'guessSubmit', 'Proposer Carte', [{ id: 'text', label: 'Nom de la carte', max: 100 }]));
    }
    if (['guessSubmit','guessSelect'].includes(op) && (onTurn || inFinal)) {
        const catalog=getPlayCatalog(),names=state.names||new Set(catalog.flatMap(c=>[...nameKeys(c)]));
        let chosen;
        if(op==='guessSelect'){
            const id=interaction.values?.[0];
            if(!state.guessChoices315?.get(user)?.includes(id))return privateResponse(interaction,'Cette proposition a expiré.');
            chosen=catalog.find(c=>c.id===id);
        }else{
            const guess=interaction.fields.getTextInputValue('text').trim();
            if(!guess)return privateResponse(interaction,'Indique le nom de la carte.');
            const key=answerKey(guess);
            const exact=catalog.filter(c=>nameKeys(c).has(key));
            const matches=exact.length?exact:catalog.filter(c=>matchesCavaleCard(guess,c,names));
            const unique=[...new Map(matches.map(c=>[answerKey(c.baseName||c.name),c])).values()];
            if(unique.length===1)chosen=unique[0];
            else{
                const candidates=(unique.length?unique:catalog.map(c=>({c,d:Math.min(...[...nameKeys(c)].map(n=>distance(key,n)))})).sort((a,b)=>a.d-b.d).slice(0,5).map(x=>x.c)).slice(0,25);
                if(!candidates.length)return privateResponse(interaction,'Aucune carte reconnue. Réessaie.');
                state.guessChoices315||=new Map();state.guessChoices315.set(user,candidates.map(c=>c.id));
                return interaction.reply({content:'Quelle carte voulais-tu proposer ?',components:[row(gameSelect(session,'guessSelect',candidates.map(c=>({label:cut(c.name,100),value:c.id,description:cut(c.id+' • '+c.rarity,100)})),'Choisir la carte'))],flags:MessageFlags.Ephemeral});
            }
        }
        if(!chosen)return privateResponse(interaction,'Carte introuvable.');
        state.guessChoices315?.delete(user);
        if (inFinal) state.finalGuesses.add(user);
        else investigator.lastPassed = false;
        const correct = chosen.id===state.card.id;
        markArcadeActivity315(session,user);
        state.proposals=(state.proposals||0)+1;
        if(!correct){state.wrongProposals=(state.wrongProposals||0)+1;state.attemptedCards315 ||= [];state.attemptedCards315.push({id:chosen.id,name:chosen.name,user});}
        await ack(correct ? '🎉 Bonne réponse !' : '❌ '+escapeText(chosen.name)+' : ce n’est pas la bonne carte.');
        if (correct) return finishDevine(session, '', user);
        if (inFinal) {
            if([...state.investigators.keys()].every(id=>state.finalGuesses.has(id)))return finishDevine(session,'Personne n’a trouvé pendant la dernière chance.');
            return devineBoard(session,'Dernière chance : propose une carte avant '+expiry(session.deadline)+'.',[row(gameButton(session,'guess','Dernière Carte',ButtonStyle.Success,'','🎯'))]);
        }
        investigator.misses = 0;
        state.idleActors.clear();
        return devineTurn(session);
    }
    return privateResponse(interaction, 'Cette action ne t’est pas ouverte maintenant.');
}


// Parcours commun aux mini-jeux.

const UNDERCOVER_PAIRS = [
    "Sonic.exe × Missingno",
    "Cacabot × PipiBot",
    "Jax (Maid Dress) × Maid Dress",
    "Hatsune Miku × Kasane Teto",
    "Kasane Teto × Kasane Pearto",
    "Feldup × Farod",
    "Jeff the Killer × Laughing Jack",
    "Slenderman × Jeff the Killer",
    "Slenderman × Laughing Jack",
    "Adobe Flash Player × You Are An Idiot",
    "Monika × Natsuki",
    "Monika × Sayori",
    "Monika × Yuri",
    "Sayori × Natsuki",
    "Sayori × Yuri",
    "Yuri × Natsuki",
    "67 × Quoicoubeh",
    "Candle Cove × Don't Hug Me I'm Scared",
    "Bonnie × Chica",
    "Bonnie × Springtrap",
    "Circus Baby × Funtime Foxy",
    "Circus Baby × Springtrap",
    "Foxy × Funtime Foxy",
    "Freddy Fazbear × Bonnie",
    "Freddy Fazbear × Chica",
    "Freddy Fazbear × Golden Freddy",
    "Puppet × Balloon Boy",
    "Purple Guy × Springtrap",
    "Springtrap × Golden Freddy",
    "SCP-035 × SCP-049",
    "SCP-049 × SCP-096",
    "SCP-096 × SCP-173",
    "Ben Drowned × Missingno",
    "Faux PNG × Erreur 404",
    "Internet Explorer × Adobe Flash Player",
    "Petscop × MyHouse.wad",
    "JDG × Gros JDG",
    "Jean-Luc Mélenchon × David Guiraud",
    "Slenderman × 8 Pages de Slender",
    "Ben Drowned × Lavanville",
    "Missingno × Lavanville",
    "Epsys × Compte abandonné d'Epsys",
    "Bendy × Huggy Wuggy",
    "Grumpy Cat × Maxwell Cat",
    "Oiia Cat × Nyan Cat",
    "Enderman × Herobrine",
    "Sirenhead × Cthulhu",
    "Sirenhead × Slenderman",
    "Gaster × Herobrine",
    "Internet Explorer × Erreur 404",
    "Jean-Luc Mélenchon × Marine Le Pen",
    "Erreur 404 × Captcha impossible",
    "Epsys × Evil Epsys",
    "Jamy Gourmaud × Baldi",
    "Monika × KinitoPET",
    "You Are An Idiot × Captcha impossible",
    "Emmanuel Macron × Gabriel Attal",
    "Emmanuel Macron × Jean-Luc Mélenchon",
    "Emmanuel Macron × Marine Le Pen",
    "Jean-Luc Mélenchon × Meeting de Jean-Luc Mélenchon",
    "Jean-Luc Mélenchon × Philippe Poutou",
    "Jordan Bardella × Éric Zemmour",
    "Marine Le Pen × Éric Zemmour",
    "Sponsorisation Cyberghost VPN × Sponsorisation NordVPN",
    "Marine Le Pen × Jordan Bardella",
    "Reddit × rplace",
    "Cacabot × Erreurs de code de Cacabot",
    "Epsys × Cravate d'Epsys",
    "Feldup × Piscine de jus de Feldup",
    "Pepys × Lunettes de Pepys",
    "Pâtes de la hess × Plateau du Crous",
    "Gaster × Missingno",
    "Sanic × Sonic.exe",
    "Caine × Jax",
    "Jax (Maid Dress) × Jax",
    "Jax × Pomni",
    "Feldup × JDG",
    "Faux PNG × Adobe Flash Player",
    "JDG × Siphano",
    "JDG × Squeezie Prime 2015",
    "Siphano × Farod",
    "Squeezie Prime 2015 × Farod",
    "Squeezie Prime 2015 × Siphano",
    "Poppy × THÉA",
    "THÉA × Hatsune Miku",
    "THÉA × Kasane Teto",
    "Hatsune Miku × The Living Tombstone",
    "Kasane Teto × The Living Tombstone",
    "Kasane Pearto × Hatsune Miku",
    "Epsys × Feldup",
    "MyHouse.wad × Lavanville",
    "Petscop × Lavanville",
    "Gaster × Uboa",
    "Cacabot × Modération",
    "Ben Drowned × Herobrine",
    "Révolte lycéenne × Mai 68",
    "Mai 68 × Gilets Jaunes",
    "RER B × Châtelet - Les Halles",
    "Faux PNG × Captcha impossible",
    "Sainte Monster × Monster Blanche",
    "Un pneu × Un autre pneu",
    "Puppet × Golden Freddy",
    "Purple Guy × Golden Freddy"
];

function undercoverPairCards(session) {
    const byName = new Map();
    for (const card of playCatalog(session)) {
        for (const name of [card.name, card.baseName]) {
            const key = normalize(name);
            if (key && !byName.has(key)) byName.set(key, card);
        }
    }
    return UNDERCOVER_PAIRS.map(pair => pair.split(' × ').map(name => byName.get(normalize(name))))
        .filter(pair => pair.length === 2 && pair[0] && pair[1] && pair[0].id !== pair[1].id);
}

function undercoverRoleCount(n) {
    return Math.max(1, Math.floor((n - 1) / 5) + 1);
}

async function startUndercover(session) {
    const state=session.state;
    session.allowLate=false;
    const ids=shuffled([...session.players.keys()]),pairs=undercoverPairCards(session);
    if(!pairs.length)return finishGame(session,'Aucune paire validée ne correspond aux cartes disponibles.');
    const pairKey=pair=>pair.map(c=>c.id).sort().join(':');
    const pair=arcadeWeightedFnaf315(arcadeUnseen315(session,'undercover:pairs',arcadeFresh315(session,'undercover:pairs',shuffled(pairs),pairKey),pairKey),pair=>pair.some(arcadeFnaf315));
    arcadeRemember315(session,'undercover:pairs',[pair],pairKey);
    const [civilCard,undercoverCard]=shuffled(pair);
    state.undercoverCount=undercoverRoleCount(ids.length);
    state.roles=new Map(ids.map((id,i)=>[id,i<state.undercoverCount?'undercover':'civil']));
    state.cards=new Map(ids.map(id=>[id,state.roles.get(id)==='undercover'?undercoverCard:civilCard]));
    state.alive=new Set(ids);state.eliminated=[];state.usedWords=[];state.history=[];
    state.round=0;state.rotationOrder=[...ids];state.rotationPointer=randomInt(ids.length);
    state.finalTieRound=0;state.startedAt=Date.now();state.privateCanvases=new Map();state.testSpeed='fast';
    state.teamCards={civil:civilCard,undercover:undercoverCard};
    gameStep(session,'undercoverIntro');
    await undercoverBoard(session,'**La partie commence !** Chaque joueur.euse dispose d’une carte secrète. Aucun rôle n’est indiqué. Consulte ta carte via le bouton ci-dessous : aucun MP ne sera envoyé.',[],[],'🎮 Undercover · Distribution',[], '', '', await ArcadeVisuals.retryRender(()=>undercoverIntroCanvas(session)).catch(error=>{console.warn('[PLAY] Introduction Undercover :',error);return null;}));
    return startUndercoverRound(session);
}

// Les six jeux partagent la composition du lobby Undercover, avec une identité propre.
const ARCADE_LOBBY_ART315={
    vitrine:{accent:'#E5A4FF',dark:'#281337',secondary:'#B044D0',duration:'~ 15 MIN',motif:'speech',rules:[
        'Complète une phrase avec une ou deux cartes.',
        'Note les réponses anonymes des autres.',
        'Fais rire le groupe et marque des points en 5 manches.'
    ]},
    cavale:{accent:'#6AC7FF',dark:'#0A2349',secondary:'#347AE2',duration:'~ 12 MIN',motif:'zoom',rules:[
        'Observe les détails zoomés d’une carte.',
        'Écris son nom dans le salon avant les autres.',
        'Un dézoom toutes les 30 secondes • 8 cartes à deviner.'
    ]},
    undercover:{accent:'#B99AEF',dark:'#231536',secondary:'#7251C8',duration:'~ 30 MIN',motif:'secret',rules:[
        'Découvre ta carte secrète et donne un indice.',
        'Repère les personnes qui n’ont pas la même carte.',
        'Vote pour éliminer ou continuer • Ton rôle reste inconnu.'
    ]},
    devine:{accent:'#65D7DD',dark:'#0B2639',secondary:'#228B9C',duration:'~ 10 MIN',motif:'target',rules:[
        'Une personne volontaire devient maître du jeu.',
        'Pose des questions auxquelles le MJ répond oui ou non.',
        'Identifie sa carte secrète avant les autres.'
    ]},
    classement:{accent:'#76E7B5',dark:'#102B2A',secondary:'#298D6F',duration:'~ 7 MIN',motif:'rank',rules:[
        'Classe quatre cartes selon la consigne du jour.',
        'Présente ton top 4 au reste du groupe.',
        'Vote sur les classements des autres.'
    ]},
    fmk:{accent:'#FF8BB5',dark:'#341426',secondary:'#B53D67',duration:'~ 30 MIN',motif:'heart',rules:[
        'Attribue Fuck, Marry et Kill à trois cartes.',
        'Justifie tes choix et compare-les à ceux du groupe.',
        'Affinités, bonus et votes : D’accord +50 / Pas d’accord −50.'
    ]}
};
const arcadeLobbyBanners315=new Map();
function arcadeLobbyArt315(page,game){
    const art=ARCADE_LOBBY_ART315[game];
    if(!art||!GUIDES[game])return {};
    try{
        if(!arcadeLobbyBanners315.has(game)){
            const w=1200,h=600,canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
            const accent=art.accent,gold='#FFD700',white='#F6F2FF';
            try{
                ctx.save();drawRoundRect(ctx,0,0,w,h,25);ctx.clip();
                const bg=ctx.createLinearGradient(0,0,w,h);
                bg.addColorStop(0,'#100C24');bg.addColorStop(.52,art.dark);bg.addColorStop(1,'#080B1B');
                ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
                for(const [x,y,color] of [[120,170,art.secondary+'48'],[1080,360,accent+'22'],[600,100,accent+'1A']]){
                    const g=ctx.createRadialGradient(x,y,0,x,y,460);g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
                }
                // Pictogrammes vectoriels monochromes : aucun emoji bitmap, aucun remplissage coloré.
                const motif=(x,y,kind,right=false)=>{
                    ctx.save();ctx.translate(x,y);ctx.rotate((right?1:-1)*Math.PI/15);
                    const scale=kind==='target'?.59:.76;
                    ctx.scale(scale,scale);
                    ctx.strokeStyle=accent+'78';ctx.lineWidth=3.6;ctx.lineCap='round';ctx.lineJoin='round';
                    const shape=(draw)=>{ctx.beginPath();draw();ctx.stroke();};
                    const line=(points)=>shape(()=>points.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b)));
                    const ellipse=(x,y,rx,ry,angle=0)=>shape(()=>ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2));
                    const circle=(x,y,r)=>ellipse(x,y,r,r);
                    if(kind==='speech'){
                        shape(()=>{ctx.moveTo(-44,-43);ctx.lineTo(44,-43);ctx.quadraticCurveTo(63,-43,63,-24);ctx.lineTo(63,21);ctx.quadraticCurveTo(63,40,44,40);ctx.lineTo(-7,40);ctx.lineTo(-34,62);ctx.lineTo(-30,40);ctx.lineTo(-44,40);ctx.quadraticCurveTo(-63,40,-63,21);ctx.lineTo(-63,-24);ctx.quadraticCurveTo(-63,-43,-44,-43);ctx.closePath();});
                        for(const a of [-25,0,25])circle(a,-1,3);
                    }else if(kind==='laugh'){
                        circle(0,0,55);
                        for(const x of [-23,23])shape(()=>{ctx.moveTo(x-12,-12);ctx.quadraticCurveTo(x,-27,x+12,-12);});
                        shape(()=>{ctx.moveTo(-31,5);ctx.quadraticCurveTo(0,18,31,5);ctx.bezierCurveTo(28,45,-28,45,-31,5);ctx.closePath();});
                        shape(()=>{ctx.moveTo(-20,25);ctx.quadraticCurveTo(0,17,20,25);});
                        for(const sign of [-1,1])shape(()=>{ctx.moveTo(sign*41,-8);ctx.bezierCurveTo(sign*48,1,sign*67,8,sign*65,19);ctx.bezierCurveTo(sign*62,33,sign*42,25,sign*41,-8);ctx.closePath();});
                    }else if(kind==='magnifier'){
                        circle(-11,-13,40);
                        shape(()=>{ctx.arc(-11,-13,29,Math.PI*1.08,Math.PI*1.55);});
                        // Deux côtés parallèles relient le cercle au manche fermé.
                        line([[21,11],[32,22]]);
                        line([[13,19],[24,30]]);
                        shape(()=>{ctx.moveTo(32,22);ctx.lineTo(66,56);ctx.quadraticCurveTo(72,62,65,69);ctx.quadraticCurveTo(58,76,52,70);ctx.lineTo(18,36);ctx.closePath();});
                    }else if(kind==='question'){
                        // Silhouette fermée du point d'interrogation, sans remplissage.
                        shape(()=>{
                            ctx.moveTo(-37,-28);
                            ctx.bezierCurveTo(-37,-51,-20,-64,3,-64);
                            ctx.bezierCurveTo(30,-64,46,-49,46,-28);
                            ctx.bezierCurveTo(46,-8,32,1,18,11);
                            ctx.bezierCurveTo(10,17,8,22,8,32);
                            ctx.lineTo(-9,32);
                            ctx.bezierCurveTo(-9,13,-4,5,9,-4);
                            ctx.bezierCurveTo(21,-13,28,-19,28,-29);
                            ctx.bezierCurveTo(28,-41,18,-48,3,-48);
                            ctx.bezierCurveTo(-11,-48,-19,-41,-20,-28);
                            ctx.closePath();
                        });
                        circle(0,51,8);
                    }else if(kind==='disguise'){
                        circle(0,0,58);
                        for(const x of [-26,26]){
                            circle(x,-6,20);
                            shape(()=>{ctx.moveTo(x-18,-34);ctx.quadraticCurveTo(x,-45,x+18,-34);ctx.quadraticCurveTo(x,-30,x-18,-34);});
                        }
                        shape(()=>{ctx.moveTo(-6,-9);ctx.quadraticCurveTo(0,-14,6,-9);});
                        shape(()=>{ctx.moveTo(0,-8);ctx.bezierCurveTo(-8,1,-17,18,-5,21);ctx.quadraticCurveTo(0,23,5,21);ctx.bezierCurveTo(17,18,8,1,0,-8);});
                        shape(()=>{ctx.moveTo(0,28);ctx.bezierCurveTo(-12,19,-22,35,-39,28);ctx.bezierCurveTo(-32,49,-12,45,0,35);ctx.bezierCurveTo(12,45,32,49,39,28);ctx.bezierCurveTo(22,35,12,19,0,28);ctx.closePath();});
                    }else if(kind==='eyes'){
                        for(const x of [-31,31]){
                            ellipse(x,0,25,44,-.10);
                            ellipse(x-7,1,10,19,-.10);
                            circle(x-10,-5,3);
                        }
                    }else if(kind==='thinking'){
                        circle(0,-5,55);
                        shape(()=>{ctx.moveTo(-34,-29);ctx.quadraticCurveTo(-22,-40,-10,-29);});
                        line([[11,-29],[34,-36]]);
                        ellipse(-22,-13,3,7);ellipse(23,-13,3,7);
                        shape(()=>{ctx.moveTo(9,12);ctx.quadraticCurveTo(22,5,34,11);});
                        shape(()=>{ctx.moveTo(-30,49);ctx.bezierCurveTo(-42,37,-33,22,-23,25);ctx.lineTo(-4,30);ctx.lineTo(17,20);ctx.quadraticCurveTo(25,19,25,25);ctx.lineTo(7,40);ctx.lineTo(18,43);ctx.quadraticCurveTo(23,51,13,57);ctx.quadraticCurveTo(-9,69,-30,49);ctx.closePath();});
                    }else if(kind==='target'){
                        for(const r of [25,49,74])circle(0,0,r);
                        line([[-92,0],[-45,0]]);line([[45,0],[92,0]]);line([[0,-92],[0,-45]]);line([[0,45],[0,92]]);
                    }else if(kind==='rank'){
                        for(let i=0;i<4;i++){drawRoundRect(ctx,-65,-63+i*34,38+i*24,20,8,true);ctx.stroke();}
                    }else if(kind==='trophy'){
                        shape(()=>{ctx.moveTo(-32,-47);ctx.lineTo(32,-47);ctx.lineTo(28,-14);ctx.quadraticCurveTo(25,14,0,22);ctx.quadraticCurveTo(-25,14,-28,-14);ctx.closePath();});
                        for(const a of [-1,1])shape(()=>{ctx.moveTo(a*31,-35);ctx.lineTo(a*49,-35);ctx.quadraticCurveTo(a*54,-6,a*27,1);});
                        line([[0,22],[0,40]]);line([[-15,40],[15,40]]);
                        drawRoundRect(ctx,-32,41,64,15,4,true);ctx.stroke();
                        shape(()=>{for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?7:15;const x=Math.cos(a)*r,y=-17+Math.sin(a)*r;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();});
                    }else if(kind==='heart'){
                        shape(()=>{ctx.moveTo(0,55);ctx.bezierCurveTo(-15,43,-65,12,-65,-22);ctx.bezierCurveTo(-65,-57,-25,-67,0,-33);ctx.bezierCurveTo(25,-67,65,-57,65,-22);ctx.bezierCurveTo(65,12,15,43,0,55);ctx.closePath();});
                        shape(()=>{ctx.moveTo(-49,-21);ctx.quadraticCurveTo(-48,-38,-33,-42);});
                    }else if(kind==='knife'){
                        // Lame et manche en contours, sans aplat ni texture.
                        shape(()=>{ctx.moveTo(-53,62);ctx.quadraticCurveTo(-58,24,-14,-13);ctx.lineTo(0,-24);ctx.lineTo(24,0);ctx.quadraticCurveTo(-16,42,-53,62);ctx.closePath();});
                        shape(()=>{ctx.moveTo(0,-24);ctx.lineTo(34,-58);ctx.quadraticCurveTo(45,-69,55,-59);ctx.lineTo(59,-55);ctx.quadraticCurveTo(68,-45,58,-34);ctx.lineTo(24,0);ctx.closePath();});
                        circle(39,-39,3);circle(49,-49,3);
                    }
                    ctx.restore();
                };
                const motifs={speech:['speech','laugh'],zoom:['magnifier','question'],secret:['disguise','eyes'],target:['thinking','target'],rank:['rank','trophy'],heart:['heart','knife']};
                const [leftMotif,rightMotif]=motifs[art.motif];
                motif(112,329,leftMotif);motif(1088,329,rightMotif,true);
                for(let i=0;i<32;i++){
                    const x=35+(i*137+17)%(w-70),y=40+(i*83+11)%(h-80);
                    if(x>210&&x<w-210)continue;
                    ctx.fillStyle=i%4===0?accent+'95':accent+'32';ctx.beginPath();ctx.arc(x,y,i%4===0?2.4:1.2,0,Math.PI*2);ctx.fill();
                }
                ctx.save();ctx.strokeStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=15;ctx.lineWidth=3;
                drawRoundRect(ctx,17,17,w-34,h-34,25);ctx.stroke();ctx.restore();
                drawGlassCard(ctx,47,38,w-94,188,{radius:25,fill:'rgba(13,10,29,.68)',border:accent+'70',lineWidth:2});
                cavaleText(ctx,'REGADEX ARCADE',w/2,79,22,white,w-150);
                const title=GUIDES[game][0].toUpperCase();
                // Centrage optique entre le bas du libellé et le haut du losange.
                // Réduction de la police elle-même : fillText sans maxWidth évite tout écrasement horizontal.
                ctx.save();
                ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=white;
                ctx.shadowColor='rgba(246,242,255,.55)';ctx.shadowBlur=6;
                const titleText=cleanCanvasText(title),titleCenterY=(99+194)/2;
                let titleSize=game==='vitrine'?76:title.length>19?72:94;
                let titleMetrics;
                while(true){
                    ctx.font='bold '+titleSize+'px "LemonMilk", "Sans"';
                    titleMetrics=ctx.measureText(titleText);
                    const height=(titleMetrics.actualBoundingBoxAscent||titleSize*.78)+(titleMetrics.actualBoundingBoxDescent||0);
                    if((titleMetrics.width<=w-184&&height<=84)||titleSize<=32)break;
                    titleSize--;
                }
                const titleAscent=titleMetrics.actualBoundingBoxAscent||titleSize*.78;
                const titleDescent=titleMetrics.actualBoundingBoxDescent||0;
                ctx.fillText(titleText,w/2,titleCenterY+(titleAscent-titleDescent)/2);
                ctx.restore();
                ctx.save();ctx.strokeStyle=accent;ctx.shadowColor=accent;ctx.shadowBlur=12;ctx.lineWidth=2;
                for(const [from,to] of [[350,568],[632,850]]){ctx.beginPath();ctx.moveTo(from,207);ctx.lineTo(to,207);ctx.stroke();}
                ctx.fillStyle=accent;ctx.beginPath();ctx.moveTo(600,197);ctx.lineTo(610,207);ctx.lineTo(600,217);ctx.lineTo(590,207);ctx.closePath();ctx.fill();ctx.restore();
                cavaleText(ctx,'LE PRINCIPE',w/2,265,23,gold,900,true);
                art.rules.forEach((rule,i)=>{
                    const y=315+i*57;
                    // Laisser une marge entre les pictogrammes et les lignes de règles.
                    ctx.save();let ruleSize=25;
                    const ruleText=cleanCanvasText(String(rule));
                    while(ruleSize>18){
                        ctx.font='bold '+ruleSize+'px "LemonMilk", "Sans"';
                        if(ctx.measureText(ruleText).width<=860)break;
                        ruleSize--;
                    }
                    ctx.font='bold '+ruleSize+'px "LemonMilk", "Sans"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=white;
                    ctx.fillText(ruleText,w/2,y);ctx.restore();
                });
                // Le seul cartouche bas contient les deux renseignements pratiques.
                drawGlassCard(ctx,190,477,820,91,{radius:25,fill:'rgba(10,11,26,.88)',border:accent+'85',lineWidth:2});
                ctx.save();ctx.strokeStyle=accent+'60';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(600,492);ctx.lineTo(600,553);ctx.stroke();ctx.restore();
                cavaleText(ctx,'JOUEUR.EUSES',395,500,16,'#DCD6E8',360);
                cavaleText(ctx,String(MIN_PLAYERS[game])+'+',395,537,30,gold,360,true);
                cavaleText(ctx,'DURÉE ESTIMÉE',805,500,16,'#DCD6E8',360);
                cavaleText(ctx,art.duration,805,537,29,gold,360,true);
                ctx.restore();
                arcadeLobbyBanners315.set(game,canvas.toBuffer('image/png'));
            }finally{canvas.width=canvas.height=0;}
        }
        const name='arcade-lobby-'+game+'.png';
        const image=arcadeLobbyBanners315.get(game);
        if(!Buffer.isBuffer(image)||!image.length){arcadeLobbyBanners315.delete(game);throw Error('Canvas bannière vide');}
        const file=new AttachmentBuilder(image,{name});
        page.setImage('attachment://'+name);
        return {files:[file],attachments:[]};
    }catch(error){console.warn('[PLAY] Canvas inscriptions '+game+' :',error?.message||error);return {};}
}

function undercoverFrame(ctx,w,h,title){
    const gold='#FFD700';cavaleArcadeBackground(ctx,w,h,gold,{minimal:true});
    drawGlassCard(ctx,46,30,w-92,100,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.94)',border:gold,lineWidth:3,glow:'rgba(255,215,0,.25)'});
    cavaleText(ctx,'REGADEX ARCADE / UNDERCOVER',w/2,55,18,'#FFFFFF',w-130);
    cavaleText(ctx,title,w/2,96,39,gold,w-130,true);
    ctx.save();ctx.fillStyle='#FFE5A0';ctx.shadowColor=gold;ctx.shadowBlur=12;ctx.beginPath();ctx.moveTo(w/2,7);ctx.lineTo(w/2+10,17);ctx.lineTo(w/2,27);ctx.lineTo(w/2-10,17);ctx.closePath();ctx.fill();ctx.restore();
}
async function undercoverIntroCanvas(...args) { return require('./render-limiter').limitRender(() => undercoverIntroCanvasUnbounded315(...args)); }
async function undercoverIntroCanvasUnbounded315(session){
    const ids=session.state.rotationOrder,w=1200,cols=Math.min(6,ids.length),rows=Math.ceil(ids.length/cols);
    const panelY=156,panelH=rows*146+20,footerY=panelY+panelH+22,h=footerY+86;
    const c=createCanvas(w,h),ctx=c.getContext('2d');undercoverFrame(ctx,w,h,'LA PARTIE COMMENCE');
    drawGlassCard(ctx,54,panelY,w-108,panelH,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.72)',border:'#70569B',lineWidth:1.5});
    const avatars=await Promise.all(ids.map(id=>loadAvatar(session.people.get(id))));
    const cellW=Math.min(180,(w-140)/cols);
    for(const [i,id] of ids.entries()){
        const col=i%cols,n=Math.min(cols,ids.length-Math.floor(i/cols)*cols);
        const x=w/2+(col-(n-1)/2)*cellW,y=panelY+65+Math.floor(i/cols)*146;
        const p=session.people.get(id);
        drawAvatar(ctx,avatars[i],p,x,y,43,'#B99AEF');
        cavaleText(ctx,p?.name||'Membre',x,y+65,19,'#FFFFFF',cellW-14);
    }
    drawGlassCard(ctx,54,footerY,w-108,58,{radius: ARCADE_CORNER_RADIUS,fill:'#100E20',border:'#FFD700',lineWidth:2});
    const count=session.state.undercoverCount;
    cavaleText(ctx,ids.length+' JOUEUR.EUSES • '+count+' UNDERCOVER'+(count>1?'S':''),w/2,footerY+29,23,'#FFD700',w-150,true);
    return encodeJpeg(c,.92);
}
async function undercoverPrivateCardCanvas(...args) { return require('./render-limiter').limitRender(() => undercoverPrivateCardCanvasUnbounded315(...args)); }
async function undercoverPrivateCardCanvasUnbounded315(session,userId){
    const state=session.state,card=state.cards.get(userId);if(!card)return null;
    // Le cache est indexé par carte, jamais par rôle ; composition strictement identique.
    if(!state.privateCanvases.has(card.id)){
        const promise=(async()=>{const w=780,h=1010,c=createCanvas(w,h),ctx=c.getContext('2d'),theme=cardTheme(card);
            undercoverFrame(ctx,w,h,'TA CARTE');
            drawGlassCard(ctx,65,152,w-130,806,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.90)',border:theme.hex,glow:theme.glow});
            await drawCard(ctx,card,130,178,520,728,{radius: ARCADE_CORNER_RADIUS,border:theme.hex,glow:theme.glow});
            cavaleText(ctx,bmcCardNumberLabel(card)+' • '+card.rarity,w/2,932,24,theme.hex,w-150);
            return encodeJpeg(c,.94);})();
        state.privateCanvases.set(card.id,promise);promise.catch(()=>state.privateCanvases.delete(card.id));
    }
    return state.privateCanvases.get(card.id);
}
async function undercoverEliminationCanvas(...args) { return require('./render-limiter').limitRender(() => undercoverEliminationCanvasUnbounded315(...args)); }
async function undercoverEliminationCanvasUnbounded315(session,id,votes,total,reason=''){
    const w=1200,h=840,c=createCanvas(w,h),ctx=c.getContext('2d'),state=session.state;
    const card=state.cards.get(id),theme=cardTheme(card),role=state.roles.get(id),accent=role==='civil'?'#80BFFF':'#B99AEF',p=session.people.get(id);
    undercoverFrame(ctx,w,h,'JOUEUR.EUSE ÉLIMINÉ.E');
    const x=54,y=156,pw=600,ph=552,cx=x+pw/2,cardX=678,cardPanelW=468,cardCX=cardX+cardPanelW/2;
    drawGlassCard(ctx,x,y,pw,ph,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.92)',border:accent,lineWidth:2});
    drawAvatar(ctx,await loadAvatar(p),p,cx,287,88,accent);
    cavaleText(ctx,p?.name||'Membre',cx,402,36,'#FFFFFF',pw-56);
    drawGlassCard(ctx,x+68,446,pw-136,72,{radius: ARCADE_CORNER_RADIUS,fill:role==='civil'?'#15283F':'#2A1D43',border:accent,lineWidth:1.5});
    cavaleText(ctx,role==='civil'?'CIVIL.E':'UNDERCOVER',cx,482,37,accent,pw-170,true);
    drawGlassCard(ctx,x+68,548,pw-136,116,{radius: ARCADE_CORNER_RADIUS,fill:'#171326',border:'#70569B',lineWidth:1.5});
    cavaleText(ctx,total?'VOTES REÇUS':'MOTIF DE L’ÉLIMINATION',cx,576,18,'#FFFFFF',pw-160);
    cavaleText(ctx,total?votes+' / '+total:(reason||'DÉLAI DÉPASSÉ'),cx,625,total?38:23,'#FFD700',pw-170,true);
    drawGlassCard(ctx,cardX,y,cardPanelW,ph,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.92)',border:theme.hex,glow:theme.glow,lineWidth:2});
    await drawCard(ctx,card,cardCX-172,176,344,481.6,{radius: ARCADE_CORNER_RADIUS,border:theme.hex,glow:theme.glow});
    cavaleText(ctx,bmcCardNumberLabel(card)+' • '+card.rarity,cardCX,681,20,theme.hex,cardPanelW-38);
    drawGlassCard(ctx,x,732,w-2*x,78,{radius: ARCADE_CORNER_RADIUS,fill:'#100E20',border:'#FFD700',lineWidth:2,glow:'rgba(255,215,0,.24)'});
    const remaining=[...state.alive].filter(i=>state.roles.get(i)==='undercover').length;
    for(const [i,[label,value]] of [['SURVIVANT.E.S',state.alive.size+' / '+state.roles.size],['UNDERCOVER RESTANT.E.S',remaining]].entries()){
        const sx=x+(i+.5)*(w-2*x)/2;
        cavaleText(ctx,label,sx,754,17,'#FFFFFF',480);
        cavaleText(ctx,value,sx,785,29,'#FFD700',480,true);
    }
    return encodeJpeg(c,.92);
}
async function undercoverFinalCanvas(...args) { return require('./render-limiter').limitRender(() => undercoverFinalCanvasUnbounded315(...args)); }
async function undercoverFinalCanvasUnbounded315(session,winner){
    const state=session.state,w=1440,gold='#FFD700',panelW=654,panelY=156;
    const teams=['civil','undercover'].map(role=>({role,ids:[...state.roles].filter(([,v])=>v===role).map(([id])=>id)}));
    const maxRows=Math.max(1,...teams.map(t=>Math.ceil(t.ids.length/2)));
    const cardW=440,cardH=616,cardY=250,rosterY=934,rowH=100,rosterH=maxRows*rowH;
    const panelBottom=rosterY+rosterH+22,footerY=panelBottom+24,h=footerY+116;
    const c=createCanvas(w,h),ctx=c.getContext('2d');
    undercoverFrame(ctx,w,h,winner==='civil'?'VICTOIRE DES CIVIL.E.S':'VICTOIRE DES UNDERCOVER');
    // La carte est l'élément principal ; les personnes ont chacun un cartouche indépendant.
    for(const [t,team] of teams.entries()){
        const x=54+t*678,cx=x+panelW/2,win=winner===team.role,edge=win?gold:'#B99AEF';
        const card=state.teamCards[team.role],theme=cardTheme(card);
        drawGlassCard(ctx,x,panelY,panelW,panelBottom-panelY,{radius: ARCADE_CORNER_RADIUS,fill:'rgba(13,10,29,.92)',border:edge,lineWidth:3,glow:win?'rgba(255,215,0,.4)':null});
        cavaleText(ctx,team.role==='civil'?'CIVIL.E.S':'UNDERCOVER',cx,190,34,edge,panelW-42,true);
        cavaleText(ctx,win?'ÉQUIPE GAGNANTE':'ÉQUIPE ADVERSE',cx,226,19,'#FFFFFF',panelW-42);
        await drawCard(ctx,card,cx-cardW/2,cardY,cardW,cardH,{radius: ARCADE_CORNER_RADIUS,border:theme.hex,glow:theme.glow});
        cavaleText(ctx,bmcCardNumberLabel(card)+' • '+card.rarity,cx,893,24,theme.hex,panelW-50);
        const avatars=await Promise.all(team.ids.map(id=>loadAvatar(session.people.get(id))));
        const nRows=Math.ceil(team.ids.length/2),offsetY=(maxRows-nRows)*rowH/2;
        const cellW=(panelW-52-14)/2,cellH=86;
        for(const [i,id] of team.ids.entries()){
            const n=Math.min(2,team.ids.length-Math.floor(i/2)*2);
            const left=cx+(i%2-(n-1)/2)*(cellW+14)-cellW/2;
            const top=rosterY+offsetY+Math.floor(i/2)*rowH;
            const alive=state.alive.has(id),p=session.people.get(id),ax=left+44,ay=top+43;
            drawGlassCard(ctx,left,top,cellW,cellH,{radius: ARCADE_CORNER_RADIUS,fill:'#1C172B',border:alive?edge:'#60566C',lineWidth:1.5});
            if(win&&alive){ctx.save();ctx.shadowColor=gold;ctx.shadowBlur=14;ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.beginPath();ctx.arc(ax,ay,31,0,Math.PI*2);ctx.stroke();ctx.restore();}
            drawAvatar(ctx,avatars[i],p,ax,ay,27,alive?edge:'#82768F');
            const tx=left+82+(cellW-96)/2;
            cavaleText(ctx,p?.name||'Membre',tx,top+29,20,'#FFFFFF',cellW-98);
            cavaleText(ctx,alive?'SURVIVANT.E':'ÉLIMINÉ.E',tx,top+59,15,alive?edge:'#B9ACC9',cellW-98);
        }
    }
    drawGlassCard(ctx,54,footerY,w-108,86,{radius: ARCADE_CORNER_RADIUS,fill:'#100E20',border:gold,lineWidth:2,glow:'rgba(255,215,0,.24)'});
    for(const [i,[label,value]] of [['MANCHES',state.round],['DURÉE',devineDuration((state.finishedAt||Date.now())-state.startedAt)],['ÉLIMINATIONS',state.eliminated.length],['SURVIVANT.E.S',state.alive.size+'/'+state.roles.size]].entries()){
        const x=54+(i+.5)*(w-108)/4;
        cavaleText(ctx,label,x,footerY+24,18,'#FFFFFF',310);
        cavaleText(ctx,value,x,footerY+58,30,gold,310,true);
    }
    return encodeJpeg(c,.94);
}
function undercoverName(session,id){return escapeText(session.people.get(id)?.name||session.bots.get(id)?.name||'Membre');}
function undercoverControls(session,components=[]){
    const rows=[...components];
    const card=gameButton(session,'undercoverCard','Voir ma carte',ButtonStyle.Success,'','🃏');
    if(['undercoverWords','undercoverFinalWord'].includes(session.state?.step)&&rows.length){
        rows[0].addComponents(card);
    }else{
        rows.push(row(card));
    }
    rows.push(row(gameButton(session,'undercoverHistory','Historique',ButtonStyle.Secondary,'','📜'),undercoverRulesButton(session)));
    if(session.test)rows.push(row(gameButton(session,'undercoverTest','Pupitre test',ButtonStyle.Secondary,'','⚙️')));
    return rows.slice(0,5);
}
// Historique public uniquement : aucun rôle encore secret ni carte privée.
function undercoverClueFields(session,{budget=3800,showWaiting=false,current=null,final=false,highlightLatest=true,showRoles=true}={}){
    const state=session.state,ids=state.rotationOrder||[...state.roles.keys()],history=state.history||[];
    const byId=new Map(ids.map(id=>[id,[]]));
    for(const entry of history)if(byId.has(entry.id))byId.get(entry.id).push(entry);
    const rows=ids.map(id=>{
        const alive=state.alive.has(id),entries=byId.get(id);
        const name=escapeText(cut(session.people.get(id)?.name||session.bots.get(id)?.name||'Membre',48));
        const latest=final?state.finalWords?.get(id):state.roundWords?.get(id);
        const prefix=(id===current?'▶️ ':alive||!showRoles?'':'❌ ')+'**'+name+'**'+(!alive&&showRoles?' ('+(state.roles.get(id)==='civil'?'Civil.e':'Undercover')+' éliminé.e)':'')+' — ';
        const tokens=entries.map(e=>{
            const value=escapeText(undercoverDisplayWord(e.word));
            return highlightLatest&&(final?e.final&&e.word===latest:!e.final&&e.round===state.round)?'**'+value+'**':value;
        });
        if(showWaiting&&alive&&!latest&&(!final||state.finalCandidates?.includes(id)))tokens.push('⏳ En attente');
        return {prefix,tokens};
    }).filter(row=>row.tokens.length);
    if(!rows.length)return [];
    // Répartir le budget entre les personnes, puis supprimer seulement les indices
    // les plus anciens si une très longue partie dépasse les limites de Discord.
    const perRow=Math.max(80,Math.min(990,Math.floor((budget-100)/rows.length)-2));
    const lines=rows.map(({prefix,tokens})=>{
        let omitted=false;
        while(tokens.length>1&&prefix.length+tokens.join(' · ').length>perRow-6){tokens.shift();omitted=true;}
        const value=prefix+(omitted?'… · ':'')+tokens.join(' · ');
        return cut(value,Math.min(1010,Math.max(perRow,prefix.length+tokens.at(-1).length+6)));
    });
    const chunks=[];let chunk='',used=0;
    for(const line of lines){
        if(chunk&&chunk.length+line.length+1>1024){chunks.push(chunk);used+=chunk.length;chunk='';}
        if(used+chunk.length+line.length+1>budget-100)break;
        chunk+=(chunk?'\n':'')+line;
    }
    if(chunk)chunks.push(chunk);
    return chunks.slice(0,10).map((value,i)=>({name:i?'↳ Suite des indices':'💬 Indices par joueur.euse',value,inline:false}));
}

async function undercoverBoard(session,text,components=[],mentions=[],title=gameTitle(session),fields=[],canvasTitle='',canvasDetail='',image=null,{archive=false,separateResult=false}={}){
    const state=session.state,step=state.step;
    const newRound=Boolean(state.pendingRoundBoard);state.pendingRoundBoard=false;
    const result=separateResult||step==='undercoverResult'||Boolean(image)&&step!=='undercoverIntro';
    const final=step==='undercoverFinalWord'||step==='undercoverFinal'||(result&&state.inFinalStage);
    const words=final?(state.finalWords?.size?state.finalWords:state.roundWords):state.roundWords;
    const current=step==='undercoverWords'?state.order?.[state.wordIndex]:step==='undercoverFinalWord'?state.finalTurnOrder?.[state.finalWordIndex]:null;
    const data=[...fields];
    if(step!=='undercoverIntro'&&step!=='finished'){
        data.push({name:'👥 En jeu',value:state.alive.size+'/'+state.roles.size+' · '+[...state.alive].filter(id=>state.roles.get(id)==='undercover').length+' Undercover restant(s)',inline:false});
        if(!result&&(step==='undercoverWords'||step==='undercoverFinalWord')){
            const total=step==='undercoverWords'?state.order.length:state.finalTurnOrder.length,done=words?.size||0;
            data.push({name:'📥 Indices reçus',value:progressBar(done,total,14)+' **'+done+'/'+total+'**',inline:false});
        }
        const descriptionLength=Math.min(text.length,3900);
        const existingLength=data.reduce((n,f)=>n+f.name.length+f.value.length,0);
        const budget=Math.max(0,Math.min(4300,5600-descriptionLength-existingLength-title.length));
        if(!result&&budget>=120)data.push(...undercoverClueFields(session,{
            budget,showWaiting:!archive&&(step==='undercoverWords'||step==='undercoverFinalWord'),current:archive?null:current,final
        }));

    }
    const page=embed(title,gameColor('undercover')).setAuthor({name:'RegaDex Arcade • Undercover'}).setDescription(cut(text,3900));
    if(data.length)page.addFields(data);
    const files=[];if(image){const name='undercover-'+state.round+'-'+step+'.jpg';page.setImage('attachment://'+name);files.push(new AttachmentBuilder(image,{name}));}
    const controls=step==='finished'||archive||result?[]:undercoverControls(session,components);
    const real=mentions.filter(id=>!session.bots.has(id));
    const payload={embeds:[page],components:controls,files,attachments:[],content:real.map(id=>playerRef(session,id)).join(' '),allowedMentions:{parse:[],users:real}};
    if(!newRound&&!result&&session.board){const updated=await editPlayMessage(session,session.board,payload);if(updated){session.board=updated;return;}}
    // Conserver les indices et les votes de la manche avant de publier le résultat.
    if(session.board)await editPlayMessage(session,session.board,{components:[],content:''});
    delete payload.attachments;session.board=await sendArcadeVisual(session,real.length?payload:silent(payload));
}


async function undercoverArchiveBoard(session,description='Les propositions de cette manche sont terminées.'){
    const state=session.state,step=state.step;
    if(!session.board||!['undercoverWords','undercoverVote','undercoverFinalWord','undercoverFinal'].includes(step))return;
    const final=step==='undercoverFinal'||step==='undercoverFinalWord';
    const voting=step==='undercoverVote'||step==='undercoverFinal';
    const fields=[];
    if(voting){
        const votes=final?state.finalVotes:state.votes,voters=final?state.finalVoters:state.voters;
        fields.push({name:'📥 Votes reçus',value:progressBar(votes.size,voters.size,14)+' **'+votes.size+'/'+voters.size+'**'});
    }
    await undercoverBoard(session,description,[],[],
        final?'💬 Undercover · Indices et vote final':'💬 Manche '+state.round+' · '+(voting?'Indices et votes':'Indices proposés'),
        fields,'','',null,{archive:true});
}

function undercoverVoteComponents(session){
    return [row(gameButton(session,'undercoverContinue','Continuer sans élimination',ButtonStyle.Secondary,'','⏩'),
        gameButton(session,'undercoverSuspectOpen','Voter contre un.e joueur.euse',ButtonStyle.Danger,'','🗳️'))];
}
function undercoverFinalVoteComponents(session){
    return [row(gameSelect(session,'undercoverFinalVote',session.state.finalCandidates.map(id=>({label:cut(session.people.get(id)?.name||'Membre',100),value:id})),'Choisir la personne à éliminer'))];
}

function undercoverSuspectPicker(session, user, requestedPage = 0) {
    const state = session.state;
    const targets = [...state.alive].filter(id => id !== user).sort((a, b) => {
        const nameA = session.people.get(a)?.name || session.bots.get(a)?.name || '';
        const nameB = session.people.get(b)?.name || session.bots.get(b)?.name || '';
        return nameA.localeCompare(nameB, 'fr', { sensitivity: 'base' });
    });
    const pageSize = 25;
    const pageCount = Math.max(1, Math.ceil(targets.length / pageSize));
    const page = Math.max(0, Math.min(Number(requestedPage) || 0, pageCount - 1));
    const options = targets.slice(page * pageSize, (page + 1) * pageSize).map(id => ({
        label: cut(session.people.get(id)?.name || session.bots.get(id)?.name || 'Membre', 100),
        value: id,
        description: cut((state.history||[]).filter(e=>e.id===id).slice(-3).map(e=>undercoverDisplayWord(e.word)).join(' · ')||'Aucun indice',100)
    }));
    const select = new StringSelectMenuBuilder()
        .setCustomId(controlId(session, 'gameaction', session.lobbyId, state.revision, 'undercoverSuspectSelect', page))
        .setPlaceholder('Choisir un.e joueur.euse encore en jeu')
        .addOptions(options);
    const components = [row(select)];
    if (pageCount > 1) components.push(row(
        button(controlId(session, 'gameaction', session.lobbyId, state.revision, 'undercoverSuspectPage', Math.max(0, page - 1)), 'Précédent', ButtonStyle.Secondary, '⬅️').setDisabled(page === 0),
        button(controlId(session, 'gameaction', session.lobbyId, state.revision, 'undercoverSuspectPage', Math.min(pageCount - 1, page + 1)), 'Suivant', ButtonStyle.Secondary, '➡️').setDisabled(page + 1 >= pageCount)
    ));
    return {
        content: '**Choisis une personne encore en jeu**' + (pageCount > 1 ? ' · Page ' + (page + 1) + '/' + pageCount : '') + '. Seules les personnes qui jouent apparaissent ici; ton choix reste privé.',
        components,
        allowedMentions: { parse: [] }
    };
}


function undercoverMs(session,kind){
    const normal={word:UNDERCOVER_WORD_MS,extension:UNDERCOVER_EXTENSION_MS,vote:UNDERCOVER_VOTE_MS,final:UNDERCOVER_FINAL_VOTE_MS,between:10000};
    const fast={word:35000,extension:10000,vote:25000,final:20000,between:2500};
    const instant={word:15000,extension:5000,vote:8000,final:8000,between:800};
    return (!session.test||session.state.testSpeed==='normal'?normal:session.state.testSpeed==='instant'?instant:fast)[kind];
}
function undercoverWordButton(session){return [row(gameButton(session,'undercoverWord','Proposer un mot',ButtonStyle.Primary,'','💬'))];}
async function startUndercoverRound(session){
    const state=session.state;if(await checkUndercoverEnd(session))return;
    state.round++;state.pendingRoundBoard=true;state.roundWords=new Map();state.wordIndex=0;state.inFinalStage=false;
    const count=state.rotationOrder.length;let start=state.rotationPointer%count;
    while(!state.alive.has(state.rotationOrder[start]))start=(start+1)%count;
    state.order=Array.from({length:count},(_,i)=>state.rotationOrder[(start+i)%count]).filter(id=>state.alive.has(id));state.rotationPointer=(start+1)%count;
    return undercoverNextWord(session);
}
async function undercoverNextWord(session){
    const state=session.state;if(await checkUndercoverEnd(session))return;
    while(state.wordIndex<state.order.length&&!state.alive.has(state.order[state.wordIndex]))state.wordIndex++;
    if(state.wordIndex>=state.order.length)return startUndercoverVote(session);
    const current=state.order[state.wordIndex];gameStep(session,'undercoverWords');
    const ms=undercoverMs(session,'word');session.deadline=Date.now()+ms;
    const next=state.order.slice(state.wordIndex+1).find(id=>state.alive.has(id));
    await undercoverBoard(session,'**À '+undercoverName(session,current)+' de jouer.** Propose un indice lié à ta carte, sans en donner le nom. '+expiry(session.deadline)+'.'+(next?'\n*Ensuite : '+undercoverName(session,next)+'*':''),undercoverWordButton(session),[current],'💬 Undercover · Manche '+state.round);
    phaseTimer(session,ms,()=>undercoverWordExtension(session),'underExtension');
}
async function undercoverWordExtension(session){
    const state=session.state,current=state.order[state.wordIndex];if(!current||!state.alive.has(current))return undercoverNextWord(session);
    const ms=undercoverMs(session,'extension');session.deadline=Date.now()+ms;
    await undercoverBoard(session,'⏰ Dernière chance : '+expiry(session.deadline)+'. Sans indice, tu seras éliminé.e.',undercoverWordButton(session),[current],'💬 Undercover · Manche '+state.round);
    phaseTimer(session,ms,async()=>{await eliminateUndercover(session,current,'délai dépassé',true);state.wordIndex++;return undercoverNextWord(session);},'underEliminate');
}
function undercoverDisplayWord(word){
    const chars=Array.from(String(word??'').trim());
    if(!chars.length)return '';
    return chars[0].toLocaleUpperCase('fr-FR')+chars.slice(1).join('');
}
function undercoverRecordWord(state,user,word,final=false){
    word=undercoverDisplayWord(word);
    state.usedWords.push({word,key:UndercoverBots.key(word)});
    state.history.push({id:user,word,round:state.round,final});
    (final?state.finalWords:state.roundWords).set(user,word);
    return word;
}
async function undercoverWordSubmit(interaction,session,final=false){
    const state=session.state,user=interaction.user.id;
    if(state.step!==(final?'undercoverFinalWord':'undercoverWords'))return privateResponse(interaction,'Ce tour est terminé.');
    const current=final?state.finalTurnOrder[state.finalWordIndex]:state.order[state.wordIndex];
    if(user!==current||!state.alive.has(user))return privateResponse(interaction,'Ce n’est pas ton tour.');
    const word=interaction.fields.getTextInputValue('word').trim();
    const refusal=UndercoverBots.refusal(word,state.cards.get(user),state.usedWords,distance);
    if(refusal)return privateResponse(interaction,refusal==='duplicate'?'Cet indice a déjà été donné (ou est trop proche d’un indice précédent).':refusal==='card'?'Ton indice contient le nom de ta carte ou lui ressemble trop.':'Propose un indice non vide.');
    const displayedWord=undercoverRecordWord(state,user,word,final);
    markArcadeActivity315(session,user);
    if(session.bots.has(user))await interaction.deferUpdate().catch(()=>{});
    else await privateResponse(interaction,'✅ Ton indice « '+escapeText(displayedWord)+' » est enregistré.');
    if(final){state.finalWordIndex++;return undercoverFinalWordNext(session);}
    state.wordIndex++;return undercoverNextWord(session);
}
async function startUndercoverVote(session){
    const state=session.state;if(await checkUndercoverEnd(session))return;
    // Un seul scrutin d'élimination par manche, en test comme en public.
    if(state.voteStartedRound===state.round)return;
    state.voteStartedRound=state.round;
    gameStep(session,'undercoverVote');state.votes=new Map();state.voters=new Set(state.alive);
    const ms=undercoverMs(session,'vote');session.deadline=Date.now()+ms;
    await undercoverRefreshVote(session);
    phaseTimer(session,ms,()=>finishUndercoverVote(session),'underVote');
}
async function undercoverRefreshVote(session){
    const state=session.state,done=state.votes.size,total=ArcadeQol.activeIds(state.voters,session.afk315,state.votes).length;
    const text='Vote contre une personne suspectée ou choisis de continuer sans élimination.';
    await undercoverBoard(session,text+'\nSi au moins la moitié des joueur.euses choisit de continuer, ou si aucune personne n’obtient la majorité requise sans égalité, la manche suivante commence sans élimination. Les votes sont anonymes et modifiables jusqu’à la clôture. '+expiry(session.deadline)+'.',undercoverVoteComponents(session),[],'🗳️ Manche '+state.round+' · Vote d’élimination',[{name:'📥 Votes reçus',value:progressBar(done,total,14)+' **'+done+'/'+total+'**'}]);
}
async function submitUndercoverVote(interaction,session,target){
    const state=session.state,user=interaction.user.id;
    if(state.step!=='undercoverVote'||!state.voters.has(user))return privateResponse(interaction,'Ce vote ne t’est pas ouvert.');
    if(target&&(!state.alive.has(target)||target===user))return privateResponse(interaction,'Choisis une autre personne en jeu.');
    state.votes.set(user,target||null);
    markArcadeActivity315(session,user);
    await privateResponse(interaction,'✅ Vote enregistré. Tu peux modifier ton choix avant la clôture.');
    if(ArcadeQol.allDone(state.voters,session.afk315,state.votes))return finishUndercoverVote(session);
    return undercoverRefreshVote(session);
}
function undercoverVoteDecision(state){
    const {tally,max,top}=UndercoverBots.leaders(state.votes,state.alive);
    const total=state.votes.size,eligible=ArcadeQol.activeIds(state.voters,state.afkVoters315,state.votes).length,threshold=Math.ceil(eligible/2);
    const continueCount=[...state.votes.values()].filter(v=>!v).length;
    const result={tally,max,total,continueCount,chosen:null};
    if(threshold>0&&continueCount>=threshold)return {...result,reason:'Au moins la moitié des joueur.euses a choisi de continuer.'};
    if(!max||max<threshold)return {...result,reason:top.length>1?'Égalité entre les personnes suspectées.':'Aucune personne suspectée n’a obtenu assez de voix.'};
    if(top.length!==1)return {...result,reason:'Égalité entre les personnes suspectées.'};
    return {...result,chosen:top[0],reason:''};
}
async function finishUndercoverVote(session){
    const state=session.state;if(state.step!=='undercoverVote')return;
    state.afkVoters315=session.afk315;
    const {tally,max,total,continueCount,chosen,reason}=undercoverVoteDecision(state);
    const summary=[...tally].sort((a,b)=>b[1]-a[1]).map(([id,n])=>undercoverName(session,id)+' : **'+n+'**').concat(continueCount?['Continuer : **'+continueCount+'**']:[]).join('\n')||'Aucun vote.';
    await undercoverArchiveBoard(session,'Les indices sont conservés ci-dessous. Le scrutin est clôturé.');
    gameStep(session,'undercoverResult');
    if(chosen)await eliminateUndercover(session,chosen,'vote des joueur.euses',true,max,total,summary);
    else await undercoverBoard(session,'**Personne n’est éliminée.** '+reason,[],[],'🎯 Manche '+state.round+' · Résultats',[{name:'🗳️ Dépouillement',value:cut(summary,1024),inline:false}]);
    if(await checkUndercoverEnd(session))return;
    const ms=undercoverMs(session,'between');
    phaseTimer(session,ms,()=>startUndercoverRound(session),'underRound');
}
async function eliminateUndercover(session,id,reason,revealRole,votes=0,total=0,summary=''){
    const state=session.state;if(!state.alive.has(id))return;
    const duringWords=['undercoverWords','undercoverFinalWord'].includes(state.step);
    if(duringWords)await undercoverArchiveBoard(session,'Tour interrompu par une élimination. Les indices restent consultables.');
    state.alive.delete(id);state.eliminated.push(id);
    const role=state.roles.get(id)==='undercover'?'Undercover':'Civil.e';
    let image=null;try{image=await undercoverEliminationCanvas(session,id,votes,total,reason);}catch(e){console.warn('[PLAY] Undercover élimination :',e);}
    const verdict='**'+undercoverName(session,id)+' est éliminé.e !**\n'+(image?'':('Rôle : **'+role+'** · Carte : **'+escapeText(state.cards.get(id).name)+'**\n'))+(total?'**'+votes+'/'+total+' votes**':escapeText(reason));
    const voteField=summary?[{name:'🗳️ Dépouillement',value:cut(summary,1024),inline:false}]:[];
    await undercoverBoard(session,verdict,[],[],'🎯 Undercover · Élimination',voteField,'','',image,{separateResult:true});
    if(duringWords)state.pendingRoundBoard=true;
}
async function finishUndercover(session,winner){
    const state=session.state;if(state.finishedAt)return;state.finishedAt=Date.now();
    let image=null;try{image=await undercoverFinalCanvas(session,winner);}catch(e){console.warn('[PLAY] Undercover final :',e);}
    const winners=[...state.roles].filter(([,v])=>v===winner).map(([id])=>id);
    const page=embed(winner==='civil'?'🏆 Victoire des civil.e.s !':'🏆 Victoire des Undercover !',gameColor('undercover')).setAuthor({name:'RegaDex Arcade • Undercover'})
        .setDescription(image?'Retour sur les indices proposés pendant la partie.':(['civil','undercover'].map(role=>'**'+(role==='civil'?'Civil.e.s':'Undercover')+' — '+escapeText(state.teamCards[role].name)+'**\n'+[...state.roles].filter(([,v])=>v===role).map(([id])=>undercoverName(session,id)+(state.alive.has(id)?'':' (éliminé.e)')).join(', ')).join('\n\n')));
    const attachment=image?new AttachmentBuilder(image,{name:'undercover-final.jpg'}):null;if(attachment)page.setImage('attachment://'+attachment.name);
    const description=page.data.description||'';
    const historyFields=undercoverClueFields(session,{budget:Math.max(0,Math.min(4200,5500-description.length)),final:Boolean(state.inFinalStage),highlightLatest:false,showRoles:false});
    if(historyFields.length)page.addFields(historyFields);
    await rewardMinigameWinners(session,winners);
    return finishGame(session,page,attachment);
}
async function checkUndercoverEnd(session){
    const state=session.state;if(!state?.roles)return false;
    const alive=[...state.alive],under=alive.filter(id=>state.roles.get(id)==='undercover'),civils=alive.filter(id=>state.roles.get(id)==='civil');
    if(!under.length||!civils.length){await finishUndercover(session,!under.length?'civil':'undercover');return true;}
    if(alive.length===2&&under.length===1&&civils.length===1){await startUndercoverFinal(session);return true;}
    return false;
}
async function startUndercoverFinal(session){
    const state=session.state;state.inFinalStage=true;state.pendingRoundBoard=true;gameStep(session,'undercoverFinal');
    state.finalVotes=new Map();state.finalVoters=new Set(state.eliminated);state.finalCandidates=[...state.alive];
    if(!state.finalVoters.size){const out=state.finalCandidates[randomInt(state.finalCandidates.length)];await eliminateUndercover(session,out,'départage sans vote',true);return finishUndercover(session,state.roles.get(out)==='civil'?'undercover':'civil');}
    const ms=undercoverMs(session,'final');session.deadline=Date.now()+ms;
    await undercoverRefreshFinal(session);phaseTimer(session,ms,()=>finishUndercoverFinalVote(session),'underFinalVote');
}
async function undercoverRefreshFinal(session){
    const state=session.state,done=state.finalVotes.size,total=ArcadeQol.activeIds(state.finalVoters,session.afk315,state.finalVotes).length;
    await undercoverBoard(session,'Les personnes éliminées départagent les deux finalistes : '+state.finalCandidates.map(id=>undercoverName(session,id)).join(' · ')+'. '+expiry(session.deadline)+'.',undercoverFinalVoteComponents(session),[],'⚖️ Undercover · Vote final',[{name:'📥 Votes reçus',value:progressBar(done,total,14)+' **'+done+'/'+total+'**'}]);
}
async function finishUndercoverFinalVote(session){
    const state=session.state;if(state.step!=='undercoverFinal')return;
    const {top,max}=UndercoverBots.leaders(state.finalVotes,new Set(state.finalCandidates));
    if(top.length!==1){state.finalTieRound++;state.finalWords=new Map();state.finalWordIndex=0;state.finalTurnOrder=shuffled([...state.finalCandidates]);return undercoverFinalWordNext(session);}
    const out=top[0];await undercoverArchiveBoard(session,'Le scrutin final est clôturé.');gameStep(session,'undercoverResult');await eliminateUndercover(session,out,'vote final des personnes éliminées',true,max,state.finalVotes.size);
    return finishUndercover(session,state.roles.get(out)==='civil'?'undercover':'civil');
}
async function undercoverFinalWordNext(session){
    const state=session.state;if(state.finalWordIndex>=state.finalTurnOrder.length)return startUndercoverFinal(session);
    const current=state.finalTurnOrder[state.finalWordIndex];gameStep(session,'undercoverFinalWord');
    const ms=undercoverMs(session,'word');session.deadline=Date.now()+ms;
    await undercoverBoard(session,'Égalité au vote final. **'+undercoverName(session,current)+'**, propose un nouvel indice. '+expiry(session.deadline)+'.',undercoverWordButton(session),[current],'💬 Undercover · Dernier mot');
    phaseTimer(session,ms,()=>undercoverFinalExtension315(session),'underFinalExtension');
}
async function undercoverFinalExtension315(session){
    const state=session.state,current=state.finalTurnOrder[state.finalWordIndex],extra=undercoverMs(session,'extension');session.deadline=Date.now()+extra;
    await undercoverBoard(session,'⏰ Dernière chance : '+expiry(session.deadline),undercoverWordButton(session),[current],'💬 Undercover · Dernier mot');
    phaseTimer(session,extra,()=>undercoverFinalEliminate315(session),'underFinalEliminate');
}
async function undercoverFinalEliminate315(session){
    const state=session.state,current=state.finalTurnOrder[state.finalWordIndex];await eliminateUndercover(session,current,'absence au dernier mot',true);return finishUndercover(session,state.roles.get(current)==='civil'?'undercover':'civil');
}
function undercoverBotWord(session,id){const state=session.state;return UndercoverBots.chooseWord(state.cards.get(id),state.usedWords,state.history.map(e=>e.word),session.bots.get(id)?.name?.split(' ')[0],randomInt,distance);}
function undercoverBotVote(session,id,targets,allowContinue){return UndercoverBots.chooseVote(stateCard(session,id),session.state.history,targets,session.bots.get(id)?.name?.split(' ')[0],randomInt,allowContinue);}
function stateCard(session,id){return session.state.cards.get(id);}


// Le journal complet reste consultable en éphémère, sans pièce jointe.
function undercoverHistoryPayload(session,requestedPage=0){
    const history=session.state.history||[],pages=[];
    let body='',lastGroup=null;
    for(const entry of history){
        const group=entry.final?'Derniers mots':'Manche '+entry.round;
        const line='• **'+undercoverName(session,entry.id)+'** — '+escapeText(undercoverDisplayWord(entry.word));
        const heading='**'+group+'**\n';
        let block=(group!==lastGroup?(body?'\n\n':'')+heading:'\n')+line;
        if(body&&body.length+block.length>3500){
            pages.push(body);body='';block=heading+line;
        }
        body+=block;lastGroup=group;
    }
    if(body)pages.push(body);
    if(!pages.length)pages.push('*Aucun indice pour le moment.*');
    const pageIndex=Math.max(0,Math.min(Math.floor(Number(requestedPage)||0),pages.length-1));
    const page=embed('📜 Historique des indices',gameColor('undercover')).setDescription(pages[pageIndex]);
    const components=[];
    if(pages.length>1){
        page.setFooter({text:'Page '+(pageIndex+1)+'/'+pages.length});
        components.push(row(
            gameButton(session,'undercoverHistoryPage','Précédent',ButtonStyle.Secondary,Math.max(0,pageIndex-1),'⬅️').setDisabled(pageIndex===0),
            gameButton(session,'undercoverHistoryPage','Suivant',ButtonStyle.Secondary,Math.min(pages.length-1,pageIndex+1),'➡️').setDisabled(pageIndex===pages.length-1)
        ));
    }
    return {embeds:[page],components,allowedMentions:{parse:[]}};
}

async function undercoverAction(interaction,session,op,argument){
    const state=session.state,user=interaction.user.id;
    if(op==='undercoverCard'){
        if(!state.cards.has(user))return privateResponse(interaction,'Aucune carte ne t’a été attribuée.');
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        const jpg=await ArcadeVisuals.retryRender(()=>undercoverPrivateCardCanvas(session,user)).catch(error=>{console.warn('[PLAY] Carte privée Undercover :',error?.message||error);return null;});
        const page=embed('🃏 Ta carte · Undercover',gameColor('undercover')).setDescription('Garde cette carte pour toi. Ton rôle reste secret.');
        if(jpg)page.setImage('attachment://carte-undercover.jpg');
        else page.setDescription('Ta carte : **'+escapeText(state.cards.get(user).name)+'**. Garde cette information pour toi. Ton rôle reste secret.');
        return interaction.editReply(ArcadeVisuals.embeddedPayload({embeds:[page],attachments:[],files:jpg?[new AttachmentBuilder(jpg,{name:'carte-undercover.jpg'})]:[],allowedMentions:{parse:[]}}));
    }
    if(op==='undercoverHistory'||op==='undercoverHistoryPage'){
        const payload=undercoverHistoryPayload(session,op==='undercoverHistoryPage'?argument:0);
        return op==='undercoverHistoryPage'?interaction.update(payload):interaction.reply({...payload,flags:MessageFlags.Ephemeral});
    }
    if(op.startsWith('undercoverTest')){
        if(!session.test||user!==session.host)return privateResponse(interaction,'Réservé à l’hôte du mode test.');
        if(op==='undercoverTest'){
            const page=embed('⚙️ Pupitre test · Undercover',gameColor('undercover')).setDescription('Vitesse : **'+state.testSpeed+'**. Les commandes de simulation n’affectent jamais les parties publiques.');
            return interaction.reply({embeds:[page],flags:MessageFlags.Ephemeral,components:[
                row(gameButton(session,'undercoverTestWords','Terminer les indices',ButtonStyle.Primary),gameButton(session,'undercoverTestVotes','Terminer les votes',ButtonStyle.Primary)),
                row(gameButton(session,'undercoverTestRoles','Voir les rôles',ButtonStyle.Secondary),gameButton(session,'undercoverTestPreview','Canvas final',ButtonStyle.Secondary)),
                row(gameButton(session,'undercoverTestSpeed','Normale',ButtonStyle.Secondary,'normal'),gameButton(session,'undercoverTestSpeed','Rapide',ButtonStyle.Secondary,'fast'),gameButton(session,'undercoverTestSpeed','Instantanée',ButtonStyle.Secondary,'instant')),
                row(gameSelect(session,'undercoverTestEliminate',[...state.alive].slice(0,25).map(id=>({label:cut(session.people.get(id)?.name||'Membre',100),value:id})),'Simuler une élimination'))
            ]});
        }
        if(op==='undercoverTestRoles')return privateResponse(interaction,[...state.roles].map(([id,role])=>undercoverName(session,id)+' : '+role+' · '+state.cards.get(id).name).join('\n'));
        if(op==='undercoverTestSpeed'){if(['normal','fast','instant'].includes(argument))state.testSpeed=argument;return privateResponse(interaction,'✅ Vitesse appliquée aux prochaines étapes.');}
        if(op==='undercoverTestPreview'){
            await interaction.deferReply({flags:MessageFlags.Ephemeral});
            const image=await undercoverFinalCanvas(session,'civil');return interaction.editReply({attachments:[],files:[new AttachmentBuilder(image,{name:'undercover-apercu.jpg'})]});
        }
        if(op==='undercoverTestWords'&&state.step==='undercoverWords'){
            await privateResponse(interaction,'⏩ Indices terminés pour le test.');
            for(const id of state.order.slice(state.wordIndex))if(state.alive.has(id)&&session.bots.has(id)){const word=undercoverBotWord(session,id);if(word)undercoverRecordWord(state,id,word);}
            state.wordIndex=state.order.length;return startUndercoverVote(session);
        }
        if(op==='undercoverTestVotes'&&state.step==='undercoverVote'){
            await privateResponse(interaction,'⏩ Dépouillement immédiat.');
            for(const id of state.voters)if(!state.votes.has(id)&&session.bots.has(id)){const targets=[...state.alive].filter(t=>t!==id);state.votes.set(id,undercoverBotVote(session,id,targets,true));}
            return finishUndercoverVote(session);
        }
        if(op==='undercoverTestVotes'&&state.step==='undercoverFinal'){
            await privateResponse(interaction,'⏩ Dépouillement final.');
            for(const id of state.finalVoters)if(!state.finalVotes.has(id)&&session.bots.has(id))state.finalVotes.set(id,undercoverBotVote(session,id,state.finalCandidates,false));
            return finishUndercoverFinalVote(session);
        }
        if(op==='undercoverTestEliminate'&&state.alive.has(interaction.values?.[0])){
            await privateResponse(interaction,'⏩ Élimination simulée.');await undercoverArchiveBoard(session,'Étape clôturée pour le test.');gameStep(session,'undercoverResult');
            await eliminateUndercover(session,interaction.values[0],'simulation',true);if(await checkUndercoverEnd(session))return;
            return phaseTimer(session,undercoverMs(session,'between'),()=>startUndercoverRound(session),'underRound');
        }
        return privateResponse(interaction,'Cette commande ne correspond pas à la phase actuelle.');
    }
    if(op==='undercoverWord'){
        const final=state.step==='undercoverFinalWord';
        if(!final&&state.step!=='undercoverWords')return privateResponse(interaction,'Le tour est terminé.');
        const current=final?state.finalTurnOrder[state.finalWordIndex]:state.order[state.wordIndex];
        if(current!==user)return privateResponse(interaction,'Ce n’est pas ton tour.');
        return interaction.showModal(gameModal(session,final?'undercoverSubmitFinalWord':'undercoverSubmitWord','Ton indice',[{id:'word',label:'Indice inédit, sans nom de carte',max:40}]));
    }
    if(op==='undercoverSubmitWord'||op==='undercoverSubmitFinalWord')return undercoverWordSubmit(interaction,session,op==='undercoverSubmitFinalWord');
    if(op==='undercoverContinue')return submitUndercoverVote(interaction,session,null);
    if(op==='undercoverSuspectOpen'||op==='undercoverSuspectPage'){
        if(state.step!=='undercoverVote'||!state.voters.has(user))return privateResponse(interaction,'Ce vote ne t’est pas ouvert.');
        const payload=undercoverSuspectPicker(session,user,argument);
        return op==='undercoverSuspectPage'?interaction.update(payload):interaction.reply({...payload,flags:MessageFlags.Ephemeral});
    }
    if(op==='undercoverSuspectSelect'||op==='undercoverSuspect')return submitUndercoverVote(interaction,session,interaction.values?.[0]);
    if(op==='undercoverFinalVote'){
        if(state.step!=='undercoverFinal'||!state.finalVoters.has(user))return privateResponse(interaction,'Ce vote est réservé aux personnes éliminées.');
        const target=interaction.values?.[0];if(!state.finalCandidates.includes(target))return privateResponse(interaction,'Choisis un finaliste.');
        state.finalVotes.set(user,target);markArcadeActivity315(session,user);await privateResponse(interaction,'✅ Ton vote final est enregistré.');
        if(state.finalVotes.size&&ArcadeQol.allDone(state.finalVoters,session.afk315,state.finalVotes))return finishUndercoverFinalVote(session);
        return undercoverRefreshFinal(session);
    }
    return privateResponse(interaction,'Cette action n’est pas ouverte.');
}

async function startRanking(session) {
    const state = session.state;
    const selectedPrompt = arcadeFresh315(session,'classement:prompts',shuffled(RANKING_PROMPTS),p=>p.text)[0];
    arcadeRemember315(session,'classement:prompts',[selectedPrompt],p=>p.text);
    state.prompt = selectedPrompt.text;
    state.rankingCategory = selectedPrompt.category;
    return startSocialChoices(session, 'classement', 'common');
}

function isSlotReady(state, slot) {
    return slot.locked && (state.kind !== 'fmk' || slot.reasons !== null);
}

function fmkChoiceProgress(session) {
    const state = session.state;
    const ready = state.members.filter(id => isSlotReady(state,state.slots.get(id))).length;
    const people = state.members.map(id => {
        const slot = state.slots.get(id);
        const status = isSlotReady(state,slot) ? '✅' : slot.locked ? '✍️' : '⏳';
        return status + ' **' + escapeText(session.people.get(id)?.name || 'Membre') + '**';
    }).join(' · ');
    return {
        name: '📊 Suivi des choix (' + ready + '/' + state.members.length + ')',
        value: progressBar(ready,state.members.length,14) + ' **' + ready + '/' + state.members.length + '**\n' + cut(people,750) + '\n\n'+(state.step==='socialReveal'?'✅ Sélection terminée':'⏱️ Fin de sélection '+expiry(state.choiceDeadline)),
        inline: false
    };
}

async function socialChoiceArt315(session){
    const state=session.state,kind=state.kind;
    if(!ArcadeRecovery.socialChoiceName(state))return null;
    const common=state.slots.values().next().value?.cards;
    if(!common?.length)throw Error('Tirage Arcade absent');
    const art=await ArcadeVisuals.retryRender(()=>drawVoteCards(common,{header:kind==='fmk'?'FUCK • MARRY • KILL  —  '+state.fmkRound+'/'+FMK_ROUNDS:'TIRAGE · '+(state.rankingCategory||'PERSONNAGES').toUpperCase(),subtitle:kind==='classement'?state.prompt:'',ranking315:kind==='classement',compactHeader:false,cardW:kind==='fmk'?212:190,accent:kind==='fmk'?'#e91e63':'#1abc9c'}),v=>Buffer.isBuffer(v)&&v.length>0);
    return new AttachmentBuilder(art,{name:kind==='classement'?'tirage-commun.png':'tirage.png'});
}
// A restart can contain attachment://tirage.png but no corresponding bytes.
// Recover from the saved round, never from a fresh random draw.
async function restoreSocialChoices315(session,message=session.board,panel=null,nonce=null){
    const state=session.state,name=ArcadeRecovery.socialChoiceName(state);
    const oldId=message?.id||session.board?.id;
    const valid=Boolean(name&&message&&!message.missing315&&ArcadeVisuals.filesConfirmed(message,{embeds:[{image:{url:'attachment://'+name}}]}));
    if(valid&&!panel){session.board=message;if(state.kind==='classement')state.statusMessage=message;return message;}
    if(!panel&&restoredSocialChoiceSessions315.has(session)&&state.socialChoiceFallback315&&message&&!message.missing315&&message.embeds?.some(e=>e.description?.includes('Illustration indisponible. Tirage :'))){session.board=message;return message;}
    let art=name?ArcadeRecovery.savedSocialChoiceArt(name,state.fmkChoiceArt||[],ArcadeVisuals.cachedFiles(session,oldId),ArcadeVisuals.cachedFiles(session,panel?.id),panel?.files||[]):null;
    if(name&&!art&&(!valid||panel)){
        try{art=await socialChoiceArt315(session);}catch(error){console.warn('[PLAY] Reprise du tirage : rendu indisponible, affichage textuel :',error);}
    }
    session.board=message&&!message.missing315?message:null;
    const options={forceUpload:Boolean(art),nonce,textFallback:Boolean(name&&!art&&!valid)};
    try{await renderSocialBoard(session,art||undefined,options);}
    catch(error){
        if(error?.code!=='ARCADE_VISUAL_INVALID'||options.textFallback)throw error;
        console.warn('[PLAY] Reprise du tirage : fichier rejeté, affichage textuel.');
        await renderSocialBoard(session,null,{textFallback:true});
    }
    if(!session.board)throw Error('Tirage Arcade non publié après reprise');
    // Update aliases even if the previous message no longer exists.
    if(oldId)replaceRestartRef315(session,oldId,session.board);
    restoredSocialChoiceSessions315.add(session);return session.board;
}
async function renderSocialBoard(session, attachment = undefined, options={}) {
    const state=session.state,name=ArcadeRecovery.socialChoiceName(state);
    const listed=name&&[...(session.board?.attachments?.values?.()||[])].find(a=>a.name===name&&a.size>0);
    const existing=listed||(name&&session.board&&ArcadeVisuals.filesConfirmed(session.board,{embeds:[{image:{url:'attachment://'+name}}]})?{name}:null);
    if(name&&!options.textFallback&&!attachment&&!existing){
        attachment=ArcadeRecovery.savedSocialChoiceArt(name,state.fmkChoiceArt||[],ArcadeVisuals.cachedFiles(session,session.board?.id));
        if(!attachment&&!state.socialChoiceFallback315)try{attachment=await socialChoiceArt315(session);}catch(error){console.warn('[PLAY] Tirage Arcade indisponible :',error);}
    }
    if(options.textFallback)attachment=null;
    const fallback=Boolean(name&&(options.textFallback||(!attachment&&!existing)));
    state.socialChoiceFallback315=fallback;
    const choices=fallback?'\n\n⚠️ Illustration indisponible. Tirage : **'+state.slots.values().next().value.cards.map(c=>escapeText(c.name)).join(' • ')+'**.':'';
    const send=payload=>sendArcadeVisual(session,silent({...payload,...(options.nonce?{nonce:options.nonce,enforceNonce:true}:{})}));

    if (state.kind === 'classement') {
        const readyCount = [...state.slots.values()].filter(slot => isSlotReady(state, slot)).length;
        const people = state.members.map(id => {
            const slot = state.slots.get(id);
            const stateLabel = slot?.locked ? '✅ Choix verrouillés' : slot?.order?.length ? '🟡 En cours (' + slot.order.length + '/4)' : '⏳ Pas encore commencé';
            return playerRef(session, id) + ' · ' + stateLabel;
        }).join('\n');
        const page = embed('📋 Classement impossible · Tirage commun', gameColor(session.game))
            .setAuthor({ name: 'RegaDex Arcade · Choix des cartes' })
            .setDescription('**Consigne**\n' + escapeText(state.prompt) + '\n\n' +
                '**Tirage : ' + escapeText(state.rankingCategory || 'Personnages') + '.** Les mêmes quatre cartes pour tout le monde. Fais ton classement en privé, puis verrouille-le.\n' +
                'Les choix des autres restent cachés jusqu’au tour de présentation.\n\n' + SEP + '\n' +
                '📊 **Avancée · ' + readyCount + '/' + state.members.length + ' verrouillé(s)**\n' +
                progressBar(readyCount, state.members.length) + '\n' + people + '\n\n' +
                '⏱️ Fin des choix ' + expiry(state.choiceDeadline)+choices)
            .setFooter({ text: 'Clique sur « Faire mon classement » pour choisir l’ordre en privé.' });
        const existingImage = !fallback&&existing;
        if (!fallback&&(attachment || existingImage)) page.setImage('attachment://tirage-commun.png');
        const payload = {
            embeds: [page],
            components: withLateJoin(session, [row(gameButton(session, 'socialPanel', 'Faire mon classement', ButtonStyle.Primary, '', '📋'))]),
            allowedMentions: { parse: [] }
        };
        if (!fallback&&attachment) {payload.attachments=[];payload.files=[attachment];}
        else if (existingImage?.id) {payload.attachments=[{id:existingImage.id}];}
        if (session.board) {
            const updated = await editPlayMessage(session, session.board, payload);
            if (updated) session.board = updated;
            else session.board = await send(payload);
        } else session.board = await send(payload);
        state.statusMessage = session.board;
        return;
    }
    if (attachment !== undefined) state.fmkChoiceArt=attachment;
    if(fallback)state.fmkChoiceArt=null;
    const page = embed('💌 Fuck, Marry, Kill · Manche '+state.fmkRound+'/'+FMK_ROUNDS, gameColor('fmk'))
        .setAuthor({name:'RegaDex Arcade • Choix des cartes'})
        .setDescription('Répartis secrètement ces 3 cartes Personnage entre **💖 Fuck**, **💍 Marry** et **💀 Kill**.\nClique sur **Faire mes choix** pour répondre en privé.'+choices)
        .addFields(fmkChoiceProgress(session))
        .setFooter({text:'Place les trois cartes, valide et justifie tes choix.'});
    const art=fallback?null:state.fmkChoiceArt;
    if (!fallback&&(art||existing))page.setImage('attachment://'+name);
    const payload = {
        embeds:[page],
        components:withLateJoin(session,[row(gameButton(session,'socialPanel','Faire mes choix',ButtonStyle.Primary,'','💌'))]),
        allowedMentions:{parse:[]}
    };
    if (session.board) {
        const updated = await editPlayMessage(session,session.board,art&&(options.forceUpload||!existing)?{...payload,attachments:[],files:[art]}:payload);
        if (updated) session.board=updated;
        else session.board=null;
    }
    if (!session.board)session.board=await send({...payload,files:art?[art]:[]});
    state.statusMessage=null;
}

async function startSocialChoices(session, kind, mode = 'common') {
    const state = session.state;
    state.kind = kind;
    state.common = kind === 'classement' || mode === 'common';
    if (session.board) {
        await editPlayMessage(session, session.board, { components: [] }).catch(() => {});
        session.board = null;
    }
    state.statusMessage = null;state.socialChoiceFallback315=false;
    if(kind==='fmk'){
        state.fmkRound=(state.fmkRound||0)+1;
        state.fmkHistory ||= [];
        state.fmkUsed ||= new Set();
        state.fmkChoiceArt=null;
        state.fmkPresentationView=null;
        session.round=state.fmkRound;
    }
    const size = kind === 'fmk' ? 3 : 4;
    const category = kind === 'fmk' ? 'Personnages' : kind === 'classement' ? state.rankingCategory : null;
    state.members = [...session.players.keys()];
    const catalog=kind==='fmk'?getPlayCatalog().filter(isFmkEligibleCard):null;
    const common = sampleCards(size, kind==='fmk'?state.fmkUsed:new Set(), true, category,catalog,session,kind+':cards');
    if (common.length < size) return finishGame(session, 'Le catalogue ne contient pas assez de cartes différentes pour ce jeu.');
    if(kind==='fmk')for(const card of common)state.fmkUsed.add(card.id);
    state.slots = new Map(state.members.map(id => [id, {
        cards: state.common ? common : sampleCards(size, new Set(), true, category,catalog,session,kind+':cards'),
        order: [], locked: false, reasons: null
    }]));
    arcadeRemember315(session,kind+':cards',[...state.slots.values()].flatMap(slot=>slot.cards),c=>c.id);
    gameStep(session, 'socialChoices');
    const ms = kind === 'fmk' ? 270_000 : 150_000;
    let art=null;try{art=await socialChoiceArt315(session);}catch(error){console.warn('[PLAY] Tirage Arcade indisponible :',error);}
    state.choiceDeadline = Date.now() + ms;
    try{await renderSocialBoard(session,art,{textFallback:Boolean(ArcadeRecovery.socialChoiceName(state)&&!art)});}catch(error){if(error?.code!=='ARCADE_VISUAL_INVALID')throw error;await renderSocialBoard(session,null,{textFallback:true});}
    phaseTimer(session, Math.max(1, state.choiceDeadline - Date.now()), () => finishSocialChoices(session),'socialChoices');
}

function socialLabels(state) {
    return state.kind === 'fmk' ? FMK_LABELS : ['1er', '2e', '3e', '4e'];
}

function socialTag(state, index) {
    if (state.kind === 'fmk') return ['💖 Fuck', '💍 Marry', '💀 Kill'][index] || FMK_LABELS[index];
    return ['🥇 1er', '🥈 2e', '🥉 3e', '4️⃣ 4e'][index] || (index + 1) + 'e';
}

function socialLines(state, slot) {
    return socialLabels(state).map((_, i) => {
        const card = slot.order[i] ? slot.cards.find(item => item.id === slot.order[i]) : null;
        return '**' + socialTag(state, i) + '** · ' + (card ? escapeText(card.name) : '*À placer*');
    }).join('\n');
}

async function fmkSelectionCanvas(...args) { return require('./render-limiter').limitRender(() => fmkSelectionCanvasUnbounded315(...args)); }
async function fmkSelectionCanvasUnbounded315(slot) {
    const W=1200,H=710,cardW=330,cardH=462,gap=44;
    const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    const neutral='#D4D8E0',accent='#ec4899';
    try {
        await stage(ctx,W,H,{accent,noCornerStars:true});
        drawGlassCard(ctx,42,24,W-84,76,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(13,12,24,.92)',border:accent,glow:'rgba(236,72,153,.28)',lineWidth:2.5});
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold 34px "LemonMilk", "Sans"';ctx.fillStyle='#FFF7E9';
        ctx.fillText('FUCK  •  MARRY  •  KILL',W/2,62,W-210);
        drawFivePointStar(ctx,78,62,13,6,accent,accent);
        drawFivePointStar(ctx,W-78,62,13,6,accent,accent);
        const subtitle=slot.locked?'Tes choix sont verrouillés !':slot.order.length===3?'Valide tes choix !':'Choisis tes cartes !';
        ctx.font='bold 23px "LemonMilk", "Sans"';ctx.fillStyle=neutral;
        const lineEnd=W/2-ctx.measureText(subtitle).width/2-24;
        ctx.save();ctx.strokeStyle='rgba(212,216,224,.65)';ctx.lineWidth=1.5;
        ctx.beginPath();ctx.moveTo(52,134);ctx.lineTo(lineEnd,134);ctx.moveTo(W-lineEnd,134);ctx.lineTo(W-52,134);ctx.stroke();ctx.restore();
        ctx.fillText(subtitle,W/2,134);
        const left=(W-(3*cardW+2*gap))/2,top=185;
        for(let i=0;i<3;i++){
            const x=left+i*(cardW+gap),cx=x+cardW/2;
            const label=FMK_LABELS[i].toUpperCase();
            const card=slot.cards.find(item=>item.id===slot.order[i]);
            if(card){
                const theme=cardTheme(card);
                await drawCard(ctx,card,x,top,cardW,cardH,{border:theme.hex,glow:theme.glow,radius:ARCADE_CORNER_RADIUS});
                ctx.fillStyle=theme.hex;
            }else{
                drawGlassCard(ctx,x,top,cardW,cardH,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(20,19,32,.87)',border:neutral,glow:'rgba(212,216,224,.48)',glowBlur:26,lineWidth:3});
                ctx.save();ctx.shadowColor='rgba(212,216,224,.9)';ctx.shadowBlur=18;
                ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=neutral;ctx.font='bold 39px "LemonMilk", "Sans"';
                ctx.fillText(label,cx,top+cardH/2,cardW-36);ctx.restore();
                ctx.fillStyle=neutral;
            }
            ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 22px "LemonMilk", "Sans"';
            ctx.fillText(label,cx,top+cardH+30,cardW-12);
        }
        return exportPng(canvas);
    } catch(error) {
        canvas.width=canvas.height=0;
        throw error;
    }
}

async function fmkSelectionPayload(session,slot) {
    const art=await ArcadeVisuals.retryRender(()=>fmkSelectionCanvas(slot),v=>Buffer.isBuffer(v)&&v.length>0).catch(error=>{console.warn('[PLAY] Canvas choix FMK :',error);return null;});
    slot.artAvailable=Boolean(art);
    const payload=socialPanel(session,slot);
    return {...payload,attachments:[],files:art?[new AttachmentBuilder(art,{name:'mes-cartes.png'})]:[]};
}

function socialPanel(session, slot) {
    const state = session.state;
    const lockedText = slot.locked
        ? (state.kind === 'fmk' && !slot.reasons
            ? '\n' + SEP + '\n🔒 **Trio verrouillé.** Rédige tes justifications ou valide tel quel.'
            : '\n' + SEP + '\n✅ **Choix enregistrés !**')
        : '';
    const display = embed(state.kind === 'fmk' ? '💌 Tes choix FMK' : '📋 Ton classement', gameColor(session.game))
        .setDescription((state.kind === 'fmk' && slot.artAvailable ? (slot.locked ? 'Tes trois cartes sont placées.' : slot.order.length === 3 ? 'Tes trois cartes sont placées. Tu peux valider ou recommencer.' : 'Choisis ta carte pour **' + FMK_LABELS[slot.order.length] + '** dans le menu ci-dessous.') : socialLines(state, slot)) + lockedText);
    if(state.kind==='classement')display.setDescription('**Consigne :** '+escapeText(state.prompt)+'\n\n'+socialLines(state,slot)+lockedText);
    if (slot.artAvailable) display.setImage('attachment://mes-cartes.png');
    const remaining = slot.cards.filter(card => !slot.order.includes(card.id));
    const components = [];
    if (!slot.locked && remaining.length) components.push(row(gameSelect(
        session, 'socialPick',
        remaining.map(card => ({
            value: card.id,
            label: cut(card.name, 100),
            description: cut(cardNumberLabel(card) + ' · ' + card.rarity, 100)
        })),
        'Choisir la carte pour ' + socialLabels(state)[slot.order.length]
    )));
    if (!slot.locked) components.push(row(
        gameButton(session, 'socialReset', 'Recommencer', ButtonStyle.Secondary, '', '🔄').setDisabled(!slot.order.length),
        gameButton(session, 'socialLock', 'Valider', ButtonStyle.Success, '', '✅').setDisabled(remaining.length > 0)
    ));
    if(slot.locked&&state.kind==='classement')components.push(row(gameButton(session,'socialUnlock','Modifier mon classement',ButtonStyle.Primary,'','✏️')));
    if (slot.locked && state.kind === 'fmk') {
        components.push(row(
            gameButton(session, 'socialReasons', slot.reasons?'Modifier les textes':'Rédiger mes justifications', ButtonStyle.Primary, '', '✍️'),
            gameButton(session, 'socialSkipReasons', 'Valider sans texte', ButtonStyle.Success, '', '✅'),
            gameButton(session,'socialUnlock','Modifier mon trio',ButtonStyle.Secondary,'','✏️')
        ));
    }
    return { embeds: [display], components };
}

function fmkModal(session, slot) {
    return gameModal(session, 'fmkReasons', 'Tes trois justifications', FMK_LABELS.map((label, i) => {
        const card = slot.cards.find(item => item.id === slot.order[i]);
        return { id: 'why' + i, label: cut(label + ' · ' + card.name, 45), paragraph: true, max: 4000, required: false,value:slot.reasons?.[i]||'' };
    }));
}

function socialAllReady(state,session) {
    return [...state.slots].every(([id,slot]) => session?.afk315?.has(id)||isSlotReady(state, slot));
}

async function socialAction(interaction, session, op) {
    const state = session.state;
    const user = interaction.user.id;
    if(op==='fmkContinue')return voteFmkContinue(interaction,session);
    if(['fmkAgree','fmkDisagree'].includes(op)){
        if(state.kind!=='fmk'||state.step!=='presenting'||!state.fmkPresentationView||!session.players.has(user)||user===state.presenter)return privateResponse(interaction,'Tu ne peux pas voter pour ce trio.');
        state.rankVotes ||= new Map();if(!state.rankVotes.has(state.presenter))state.rankVotes.set(state.presenter,new Map());
        state.rankVotes.get(state.presenter).set(user,op==='fmkAgree'?50:-50);
        return privateResponse(interaction,'Vote enregistré : '+(op==='fmkAgree'?'+50':'−50')+' pts pour ce trio.');
    }
    if (['presentDone','presentPass'].includes(op) && state.step==='presenting' && state.kind==='fmk') return privateResponse(interaction,'Utilise le bouton Voter pour continuer de la présentation active.');
    const slot = state.slots?.get(user);
    if (state.step !== 'socialChoices' || !slot || Date.now() >= state.choiceDeadline)
        return privateResponse(interaction, 'Ce choix ne t’est pas ouvert ou la sélection est terminée.');
    if(state.kind==='fmk'&&op!=='socialPanel'&&isOldPrivatePanel315(session,user,'fmk',interaction))return privateResponse(interaction,'Ce panneau a été remplacé. Utilise le dernier menu.');
    if (op === 'socialPanel') {
        touchInteraction(session, interaction);
        if (!interaction.deferred && !interaction.replied) await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        if(state.kind==='fmk'){await interaction.editReply(ArcadeVisuals.embeddedPayload(await fmkSelectionPayload(session,slot)));return registerPrivatePanel315(session,user,'fmk',interaction);}
        const art = state.kind==='classement'||!state.common
            ? await drawVoteCards(slot.cards, { header: 'TES CARTES POUR LE CLASSEMENT',subtitle:state.prompt,ranking315:true,player315:session.people.get(user) }).catch(error => { console.warn('[PLAY] Cartes du classement :', error); return null; })
            : null;
        slot.artAvailable = Boolean(art);
        const payload = socialPanel(session, slot);
        if (art) payload.files = [new AttachmentBuilder(art, { name: 'mes-cartes.png' })];
        payload.attachments=[];
        return interaction.editReply(ArcadeVisuals.embeddedPayload(payload));
    }
    const panelUpdate = () => {
        const payload=socialPanel(session,slot);
        const media=ArcadeVisuals.embeddedAsset(interaction.message,{index:0,key:'image',name:'mes-cartes.png'});
        const listed=[...(interaction.message?.attachments?.values?.()||[])].filter(a=>a.name==='mes-cartes.png');
        const image=media?listed.find(a=>String(a.id)===String(media.id)):listed.at(-1);
        if(slot.artAvailable&&image){payload.embeds[0].setImage('attachment://'+image.name);payload.attachments=[{id:image.id}];}
        else if(slot.artAvailable&&media){payload.embeds[0].setImage(media.url);payload.attachments=[];}
        else if(!slot.artAvailable)payload.attachments=[];
        return payload;
    };
    const refreshPanel = async () => {
        if(state.kind!=='fmk'||session.bots.has(user))return interaction.update(ArcadeVisuals.embeddedPayload(panelUpdate(),[...(interaction.message?.attachments?.values?.()||[])]));
        if (!interaction.deferred && !interaction.replied) await interaction.deferUpdate();
        return interaction.editReply(ArcadeVisuals.embeddedPayload(await fmkSelectionPayload(session,slot)));
    };
    if (op === 'fmkReasons' && state.kind === 'fmk' && slot.locked) {
        slot.reasons = FMK_LABELS.map((_, i) => normalizeFmkReason(interaction.fields.getTextInputValue('why' + i)));
        touchInteraction(session, interaction);
        if (interaction.message?.flags?.has(MessageFlags.Ephemeral)) await refreshPanel();
        else await privateResponse(interaction, '✅ Tes justifications sont enregistrées.');
        if (socialAllReady(state,session)) await finishSocialChoices(session);
        else await renderSocialBoard(session);
        return;
    }
    if (op === 'socialSkipReasons' && state.kind === 'fmk' && slot.locked) {
        slot.reasons = FMK_LABELS.map(() => '');
        touchInteraction(session, interaction);
        await refreshPanel();
        if (socialAllReady(state,session)) await finishSocialChoices(session);
        else await renderSocialBoard(session);
        return;
    }
    if (op === 'socialReasons' && state.kind === 'fmk' && slot.locked) {
        touchInteraction(session, interaction);
        return interaction.showModal(fmkModal(session, slot));
    }
    if (slot.locked && state.kind === 'fmk' && op === 'socialLock' && !slot.reasons) return interaction.showModal(fmkModal(session,slot));
    if(op==='socialUnlock'&&slot.locked){slot.locked=false;if(state.kind==='fmk'){slot.reasons=null;slot.order=[];}await refreshPanel();return renderSocialBoard(session);}
    if (slot.locked) return privateResponse(interaction, 'Tes choix sont déjà verrouillés.');
    if (op === 'socialPick') {
        const value = interaction.values?.[0];
        if (!slot.cards.some(card => card.id === value) || slot.order.includes(value))
            return privateResponse(interaction, 'Cette carte est déjà placée ou indisponible.');
        slot.order.push(value);
    } else if (op === 'socialReset') slot.order = [];
    else if (op === 'socialLock' && slot.order.length === slot.cards.length) {
        slot.locked = true;
        touchInteraction(session, interaction);
        if (state.kind === 'fmk') {
            try {
                await interaction.showModal(fmkModal(session, slot));
            } catch(error) {
                slot.locked = false;
                throw error;
            }
            markArcadeActivity315(session,user);
            checkpointArcade315(session);
            // La modale est déjà ouverte ; ne sérialiser que l'actualisation publique.
            if (session.bots.has(user)) return;
            return enqueue(session,async()=>{
                if(session.state===state&&state.step==='socialChoices'&&session.phase==='game')await renderSocialBoard(session);
            });
        }
        markArcadeActivity315(session,user);
        await interaction.update(ArcadeVisuals.embeddedPayload(panelUpdate(),[...(interaction.message?.attachments?.values?.()||[])]));
        if (socialAllReady(state,session)) await finishSocialChoices(session);
        else await renderSocialBoard(session);
        return;
    } else return privateResponse(interaction, 'Complète la liste avant de la verrouiller.');
    touchInteraction(session, interaction);
    return refreshPanel();
}

async function fmkChart(common, slots) {
    const canvas = createCanvas(1120, 690);
    const ctx = canvas.getContext('2d');
    await stage(ctx, canvas.width, canvas.height, { accent: '#ec4899', noCornerStars: true });

    drawGlassCard(ctx, 36, 18, canvas.width - 72, 64, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(14, 12, 26, 0.84)', border: 'rgba(236, 72, 153, 0.45)' });
    drawFivePointStar(ctx, 76, 50, 10, 4.5, '#ec4899', '#ec4899');
    drawFivePointStar(ctx, canvas.width - 76, 50, 10, 4.5, '#ec4899', '#ec4899');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 30px "LemonMilk", "Sans"';
    ctx.fillStyle = '#fff7e9';
    ctx.fillText('FUCK  •  MARRY  •  KILL  —  RÉSULTATS', canvas.width / 2, 50, canvas.width - 210);

    const lockedCount = [...slots.values()].filter(slot => slot.locked).length;
    const counts = common.map(card => ({
        card,
        values: FMK_LABELS.map((_, index) => [...slots.values()].filter(slot => slot.locked && slot.order[index] === card.id).length)
    }));
    const max = Math.max(1, ...counts.flatMap(item => item.values));
    const colors = ['#ec4899', '#34d399', '#a78bfa'];

    for (const [i, item] of counts.entries()) {
        const colX = 44 + i * 354;
        const colW = 324;
        const cx = colX + colW / 2;
        const theme = cardTheme(item.card);

        drawGlassCard(ctx, colX, 102, colW, 560, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(19, 15, 34, 0.82)', border: 'rgba(255, 255, 255, 0.14)' });
        await drawCard(ctx, item.card, cx - 64, 122, 128, 179, { glow: theme.glow, border: theme.hex, radius: ARCADE_CORNER_RADIUS });

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 20px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(item.card.name), cx, 316, colW - 28);

        ctx.fillStyle = theme.hex;
        ctx.font = 'bold 13px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(cardNumberLabel(item.card) + ' • ' + item.card.rarity), cx, 344, colW - 28);

        for (const [j, value] of item.values.entries()) {
            const y = 390 + j * 82;
            const pct = lockedCount > 0 ? Math.round((value / lockedCount) * 100) : 0;
            const barW = colW - 56;
            const bx = colX + 28;

            ctx.textAlign = 'left';
            ctx.fillStyle = colors[j];
            ctx.font = 'bold 18px "LemonMilk", "Sans"';
            ctx.fillText(FMK_LABELS[j].toUpperCase(), bx, y);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#fff7e9';
            ctx.font = 'bold 17px "LemonMilk", "Sans"';
            ctx.fillText(value + ' (' + pct + '%)', bx + barW, y);

            drawRoundRect(ctx, bx, y + 28, barW, 18, ARCADE_CORNER_RADIUS);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
            ctx.fill();

            if (value > 0) {
                const fillW = Math.max(18, (barW * value) / max);
                drawRoundRect(ctx, bx, y + 28, fillW, 18, ARCADE_CORNER_RADIUS);
                ctx.fillStyle = colors[j];
                ctx.fill();
            }
        }
    }

    return exportPng(canvas);
}

async function fmkPeopleCanvas(...args) { return require('./render-limiter').limitRender(() => fmkPeopleCanvasUnbounded315(...args)); }
async function fmkPeopleCanvasUnbounded315(session, items, safe, pages) {
    const canvas = createCanvas(1120, 148 + 124 * Math.max(1, items.length));
    const ctx = canvas.getContext('2d');
    await stage(ctx, canvas.width, canvas.height, { accent: '#ec4899', noCornerStars: true });

    drawGlassCard(ctx, 36, 18, canvas.width - 72, 60, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(14, 12, 26, 0.84)', border: 'rgba(236, 72, 153, 0.4)' });
    drawFivePointStar(ctx, 76, 48, 10, 4.5, '#ec4899', '#ec4899');
    drawFivePointStar(ctx, canvas.width - 76, 48, 10, 4.5, '#ec4899', '#ec4899');
    ctx.fillStyle = '#fff7e9';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 26px "LemonMilk", "Sans"';
    ctx.fillText('FMK  •  CHOIX INDIVIDUELS  (' + (safe + 1) + '/' + pages + ')', canvas.width / 2, 48, canvas.width - 210);

    const avatars = await Promise.all(items.map(([id]) => loadAvatar(session.people.get(id))));
    const badgeColors = ['#ec4899', '#34d399', '#a78bfa'];

    for (const [i, [id, slot]] of items.entries()) {
        const y = 104 + i * 124;
        const player = session.people.get(id);
        drawGlassCard(ctx, 44, y, canvas.width - 88, 108, {
            radius: ARCADE_CORNER_RADIUS,
            fill: 'rgba(22, 17, 39, 0.84)',
            border: slot.locked ? 'rgba(236, 72, 153, 0.35)' : 'rgba(255, 255, 255, 0.10)'
        });
        drawAvatar(ctx, avatars[i], player, 102, y + 54, 34, slot.locked ? '#ec4899' : '#64748b');

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#fff7e9';
        ctx.font = 'bold 21px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(player?.name || 'Membre'), 160, y + 18, 860);

        if (!slot.locked) {
            ctx.fillStyle = '#94a3b8';
            ctx.font = '19px Sans';
            ctx.fillText('Vote nul (non verrouillé à temps)', 160, y + 58);
        } else {
            for (const [j, label] of FMK_LABELS.entries()) {
                const card = slot.cards.find(item => item.id === slot.order[j]);
                const bx = 160 + j * 298;
                drawGlassCard(ctx, bx, y + 52, 282, 38, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(255, 255, 255, 0.06)', border: badgeColors[j] });
                const cy=y+71;
                ctx.textAlign='left';ctx.textBaseline='middle';
                ctx.fillStyle=badgeColors[j];ctx.font='bold 14px "LemonMilk", "Sans"';
                ctx.fillText(label.toUpperCase(),bx+12,cy);
                const dotX=bx+12+ctx.measureText(label.toUpperCase()).width+12;
                ctx.fillStyle=badgeColors[j];ctx.fillText('•',dotX,cy);
                const nameX=dotX+16;
                ctx.fillStyle='#ffffff';ctx.font='bold 14px "LemonMilk", "Sans"';
                ctx.fillText(cleanCanvasText(card?.name||'—'),nameX,cy,bx+270-nameX);
            }
        }
    }
    return exportPng(canvas);
}

async function gameResultPages(interaction, session, [rawLobby, rawPage, rawRound]) {
    const lobby = Number(rawLobby);
    const result = rawRound?session.fmkScoreResults?.get(lobby)?.get(Number(rawRound)):session.fmkResults?.get(lobby);
    if (!result) return privateResponse(interaction, 'Ce résultat a expiré.');
    if (interaction.message.flags?.has(MessageFlags.Ephemeral)) await interaction.deferUpdate();
    else await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    touchInteraction(session, interaction);
    const items = [...result.slots];
    const pages = Math.max(1, Math.ceil(items.length / 4));
    const page = Math.max(0, Math.min(Number(rawPage) || 0, pages - 1));
    const selected = items.slice(page * 4, page * 4 + 4);
    const display = embed('💌 FMK · Choix des participant.e.s', gameColor('fmk'))
        .setFooter({ text: 'Page ' + (page + 1) + '/' + pages });
    const canvas = await fmkPeopleCanvas(result.people?{...session,people:result.people}:session, selected, page, pages).catch(error => {
        console.warn('[PLAY] Canvas FMK des choix :', error);
        return null;
    });
    if(canvas)display.setImage('attachment://fmk-choix.png');
    else display.setDescription(selected.map(([id,slot])=>'**'+escapeText(session.people.get(id)?.name||'Membre')+'**\n'+(slot.locked?socialLines({kind:'fmk'},slot):'*Vote nul*')).join('\n\n')||'Aucun choix.');
    await interaction.editReply(ArcadeVisuals.embeddedPayload({
        embeds: [display], attachments: [], files: canvas ? [new AttachmentBuilder(canvas, { name: 'fmk-choix.png' })] : [],
        components: pages > 1 ? [row(
            button(controlId(session, 'pages', lobby, page - 1, rawRound||''), 'Précédente', ButtonStyle.Secondary, '⬅️').setDisabled(!page),
            button(controlId(session, 'pages', lobby, page + 1, rawRound||''), 'Suivante', ButtonStyle.Secondary, '➡️').setDisabled(page + 1 >= pages)
        )] : []
    }));
}

function saveFmkResult(session,state){
    if(!session.fmkResults)session.fmkResults=new Map();
    session.fmkResults.set(session.lobbyId,{slots:state.slots});
}

function fmkResultText(state){
    const common=state.slots.values().next().value?.cards||[];
    return common.map(card=>'**'+escapeText(card.name)+'** — '+['💖','💍','💀'].map((icon,i)=>
        icon+' '+[...state.slots.values()].filter(slot=>slot.locked&&slot.order[i]===card.id).length).join(' · ')).join('\n');
}

function drawFmkSummary(ctx,W,y,slot,slots){
    const locked=[...slots.values()].filter(s=>s.locked),colors=['#ec4899','#34d399','#a78bfa'];
    drawGlassCard(ctx,36,y,W-72,46,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(14,12,28,.88)',border:'#ec4899'});
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 20px "LemonMilk", "Sans"';ctx.fillStyle='#f472b6';
    ctx.fillText('RÉPARTITION DES CHOIX  •  '+locked.length+' PARTICIPANT.E'+(locked.length===1?'':'.S'),W/2,y+23,W-150);
    for(let i=0;i<3;i++){
        const card=slot.cards.find(c=>c.id===slot.order[i]),x=36+i*454,cw=420;
        drawGlassCard(ctx,x,y+58,cw,176,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(14,17,30,.86)',border:'rgba(255,255,255,.15)'});
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 17px "LemonMilk", "Sans"';ctx.fillStyle=cardTheme(card).hex;
        ctx.fillText(cleanCanvasText(card?.name||'—'),x+cw/2,y+80,cw-32);
        for(let j=0;j<3;j++){
            const count=locked.filter(s=>s.order[j]===card?.id).length,pct=locked.length?Math.round(count*100/locked.length):0;
            const by=y+107+j*37;
            ctx.textAlign='left';ctx.font='bold 14px "LemonMilk", "Sans"';ctx.fillStyle=colors[j];ctx.fillText(FMK_LABELS[j].toUpperCase(),x+18,by);
            ctx.textAlign='right';ctx.fillStyle='#fff7e9';ctx.fillText(count+' ('+pct+' %)',x+cw-18,by);
            drawGlassCard(ctx,x+18,by+10,cw-36,10,{fill:'rgba(255,255,255,.11)',border:null});
            if(pct)drawGlassCard(ctx,x+18,by+10,(cw-36)*pct/100,10,{fill:colors[j],border:null});
        }
    }
}

function computeFmkScores(slots){
    const valid=[...slots].filter(([,s])=>s.locked&&s.order.length===3&&new Set(s.order).size===3&&s.order.every(id=>s.cards.some(c=>c.id===id)));
    const n=valid.length,counts=FMK_LABELS.map((_,i)=>{
        const tally=new Map();
        for(const [,s] of valid)tally.set(s.order[i],(tally.get(s.order[i])||0)+1);
        return tally;
    });
    return [...slots].map(([id,slot])=>{
        const eligible=n>1&&valid.some(([uid])=>uid===id);
        const matches=eligible?slot.order.map((card,i)=>counts[i].get(card)||0):[0,0,0];
        const affinityParts=matches.map(c=>eligible&&n>1?Math.round(100*(c-1)/(n-1)):0);
        const identical=eligible&&valid.some(([uid,other])=>uid!==id&&other.order.every((card,i)=>card===slot.order[i]));
        const unanimous=eligible&&n>1?matches.filter(c=>c===n).length:0;
        const collective=eligible&&n>1&&matches.every((c,i)=>[...counts[i]].every(([card,num])=>card===slot.order[i]||num<c));
        const bonuses=[identical?25:0,unanimous*25,collective?50:0];
        const affinity=affinityParts.reduce((a,b)=>a+b,0),bonus=bonuses.reduce((a,b)=>a+b,0);
        return {id,eligible,slot,matches,affinityParts,bonuses,affinity,bonus,total:affinity+bonus,n};
    });
}

function rankFmkScores(entries){
    const ordered=entries.slice().sort((a,b)=>Number(b.eligible)-Number(a.eligible)||b.total-a.total||a.id.localeCompare(b.id));
    let rank=0,last=null;
    return ordered.map((e,i)=>{
        if(!e.eligible)return {...e,rank:null};
        if(last!==e.total)rank=i+1;
        last=e.total;
        return {...e,rank};
    });
}

function fmkCumulative(history){
    const totals=new Map();
    for(const round of history)for(const e of round.entries){
        if(!totals.has(e.id))totals.set(e.id,{id:e.id,eligible:false,affinity:0,bonus:0,total:0,rounds:[]});
        const t=totals.get(e.id);t.eligible ||= e.eligible;
        for(const key of ['affinity','bonus','total'])t[key]+=e[key];
        t.rounds.push({...e,round:round.round});
    }
    return rankFmkScores([...totals.values()]);
}

function fmkBonusRows(snapshot,focus,ctx,maxWidth){
    if(!focus)return [];
    const rounds=snapshot.round?[{...focus,round:snapshot.round}]:(focus.rounds||[]);
    const bonuses=[0,1,2].map(i=>rounds.reduce((sum,e)=>sum+(e.bonuses?.[i]||0),0));
    const names=['Même longueur d’onde','Unanimité','Esprit collectif','Votes du public'];
    bonuses.push(rounds.reduce((sum,e)=>sum+(e.votePoints315||0),0));
    const descriptions=['Au moins une autre personne a fait exactement les mêmes trois choix que toi.','Tout le monde a fait les mêmes choix pour les cartes suivantes :','Tes trois choix sont les plus populaires de la manche.','D’accord : +50 pts ; Pas d’accord : −50 pts.'];
    ctx.save();ctx.font='bold 22px "LemonMilk", "Sans"';
    const wrap=value=>{
        const lines=[];let current='';
        for(const word of cleanCanvasText(value).split(/\s+/u)){
            const next=current?current+' '+word:word;
            if(current&&ctx.measureText(next).width>maxWidth){lines.push(current);current=word;}
            else current=next;
        }
        if(current)lines.push(current);
        return lines;
    };
    const rows=[];
    for(const [i,value] of bonuses.entries()){
        if(!value)continue;
        const lines=wrap(descriptions[i]);
        if(i===1){
            for(const e of rounds){
                if(!e.eligible||e.n<2||!e.bonuses?.[1])continue;
                const choices=e.slot.order.flatMap((id,j)=>{
                    if(e.matches[j]!==e.n)return [];
                    const card=e.slot.cards.find(c=>c.id===id);
                    return [FMK_LABELS[j].toUpperCase()+' : '+(card?.name||id)];
                });
                if(choices.length)lines.push(...wrap((snapshot.round?'':'MANCHE '+e.round+' — ')+choices.join('  •  ')));
            }
        }
        rows.push({name:names[i]+(i===1?' ×'+value/25:''),value,lines});
    }
    ctx.restore();return rows;
}

async function fmkScoreCanvas(...args) { return require('./render-limiter').limitRender(() => fmkScoreCanvasUnbounded315(...args)); }
async function fmkScoreCanvasUnbounded315(snapshot,selected,page=0){
    const W=2400,canvas=createCanvas(W,1510),ctx=canvas.getContext('2d');
    const final=!snapshot.round,personal=Boolean(snapshot.personal);
    const pink='#ec4899',gold='#ffd76a',white='#fff7e9',muted='#c3b9d1',colors=[pink,'#34d399','#a78bfa'];
    const entries=snapshot.entries,focus=entries.find(e=>e.id===selected)||entries[0],player=snapshot.people.get(focus?.id);
    const bonusRows=fmkBonusRows(snapshot,focus,ctx,1336);
    const bonusH=Math.max(322,100+bonusRows.reduce((h,b)=>h+40+b.lines.length*29,0)+22);
    const H=Math.max(1510,1100+bonusH+88);
    canvas.height=H;
    const rankColor=rank=>rank===1?gold:rank===2?'#d2d7e5':rank===3?'#d89b72':muted;
    const frame=(x,y,w,h,border='rgba(255,255,255,.16)',fill='rgba(14,12,26,.94)')=>drawGlassCard(ctx,x,y,w,h,{radius:ARCADE_CORNER_RADIUS,fill,border,lineWidth:3});
    const text=(v,x,y,size,c=white,align='center',mw=1000,lemon=true)=>{
        ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=c;
        ctx.font='bold '+size+'px '+(lemon?'"LemonMilk", "Sans"':'Sans');
        ctx.fillText(cleanCanvasText(String(v)),x,y,mw);
    };
    try{
        const accent=final?gold:pink;
        if(final){
            const bg=ctx.createLinearGradient(0,0,W,H);
            bg.addColorStop(0,'#493619');bg.addColorStop(.42,'#171321');bg.addColorStop(1,'#33250e');
            ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
            for(const x of [W*.2,W*.8]){
                const glow=ctx.createRadialGradient(x,0,20,x,H*.28,H*.75);
                glow.addColorStop(0,'rgba(255,215,100,.22)');glow.addColorStop(1,'rgba(255,215,100,0)');
                ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
            }
            frame(18,14,W-36,H-28,gold,'rgba(10,9,15,.18)');
        }else await stage(ctx,W,H,{accent:pink,noCornerStars:true,bgOpacity:.6});
        frame(44,34,W-88,122,accent);
        text('FUCK • MARRY • KILL',W/2,72,37,accent);
        text(snapshot.round?'RÉSULTATS DE LA MANCHE '+snapshot.round+'/'+FMK_ROUNDS:personal?'MES STATS DE SESSION • '+snapshot.history.length+'/'+FMK_ROUNDS+' MANCHES':'RÉCAPITULATIF • '+snapshot.history.length+' MANCHES',W/2,120,43,white);
        drawFivePointStar(ctx,100,95,16,7,accent,accent);drawFivePointStar(ctx,W-100,95,16,7,accent,accent);
        const left=44,leftW=690,right=760,rightW=W-right-44,bodyY=184;
        frame(left,bodyY,leftW,H-bodyY-44,final?'#80652e':undefined);frame(right,bodyY,rightW,H-bodyY-44,accent);
        text('CLASSEMENT '+(snapshot.round?'DE MANCHE':'GÉNÉRAL'),left+leftW/2,233,32,accent);
        const visible=entries.slice(page*FMK_SCORE_PAGE_SIZE,(page+1)*FMK_SCORE_PAGE_SIZE);
        const avatars=await Promise.all(visible.map(e=>loadAvatar(snapshot.people.get(e.id))));
        for(const [i,e] of visible.entries()){
            const y=285+i*157,pc=rankColor(e.rank),p=snapshot.people.get(e.id);
            frame(left+18,y,leftW-36,139,e.id===focus?.id?pc:'rgba(255,255,255,.12)',e.id===focus?.id?(final?'rgba(89,68,31,.72)':'rgba(75,41,69,.65)'):'rgba(24,20,39,.92)');
            text(e.rank?'#'+e.rank:'—',left+66,y+69,36,pc);
            drawAvatar(ctx,avatars[i],p,left+147,y+69,37,pc);
            text(p?.name||'Membre',left+204,y+40,29,white,'left',300);
            text(e.affinity+' pts • +'+e.bonus+' bonus',left+204,y+89,25,muted,'left',300,false);
            text(e.total,left+leftW-38,y+69,42,pc,'right',150);
        }
        text('PAGE '+(page+1)+'/'+Math.max(1,Math.ceil(entries.length/FMK_SCORE_PAGE_SIZE)),left+leftW/2,H-82,26,muted);
        if(!focus){text('AUCUN SCORE',right+rightW/2,440,48);return exportPng(canvas);}
        drawAvatar(ctx,await loadAvatar(player),player,right+100,284,58,rankColor(focus.rank));
        text(player?.name||'Membre',right+186,250,42,white,'left',rightW-560);
        text((focus.rank?'#'+focus.rank:'NON CLASSÉ.E')+' • '+focus.affinity+' PTS + '+focus.bonus+' BONUS',right+186,312,30,muted,'left',rightW-570);
        text(focus.total+' PTS',right+rightW-42,280,64,gold,'right',410);
        if(snapshot.round&&focus.eligible){
            const cw=492,gap=24,top=370;
            for(let i=0;i<3;i++){
                const x=right+24+i*(cw+gap),cx=x+cw/2,card=focus.slot.cards.find(c=>c.id===focus.slot.order[i]),c=colors[i],theme=cardTheme(card);
                frame(x,top,cw,705,c);text(FMK_LABELS[i].toUpperCase(),cx,top+42,34,c);
                if(card)await drawCard(ctx,card,cx-174,top+81,348,487,{glow:theme.glow,border:theme.hex});
                text(card?.name||'—',cx,top+590,28,white,'center',cw-34);
                text(focus.matches[i]+'/'+focus.n+' CHOIX IDENTIQUES',cx,top+633,25,muted,'center',cw-30);
                text('+'+focus.affinityParts[i]+' PTS',cx,top+676,40,c);
            }
        }else if(!snapshot.round){
            for(const [i,e] of (focus.rounds||[]).entries()){
                const y=370+i*220;
                frame(right+24,y,rightW-48,194,rankColor(e.rank),'rgba(26,20,40,.92)');
                text('MANCHE '+e.round,right+58,y+43,35,gold,'left',470);
                text(e.eligible?e.affinity+' PTS • +'+e.bonus+' BONUS':'CHOIX NON VALIDÉS',right+58,y+115,28,muted,'left',460);
                if(e.eligible){
                    for(let j=0;j<3;j++){
                        const card=e.slot.cards.find(c=>c.id===e.slot.order[j]),cx=right+650+j*138;
                        text(FMK_LABELS[j].toUpperCase(),cx,y+21,19,colors[j]);
                        if(card)await drawCard(ctx,card,cx-51,y+38,102,143,{border:cardTheme(card).hex,fmkFinalThumbnail:true});
                    }
                }
                text(e.total+' PTS',right+rightW-58,y+96,55,gold,'right',300);
            }
        }else{text('CHOIX NON VALIDÉS',right+rightW/2,620,48,muted);text('Aucun point pour cette manche.',right+rightW/2,700,34,white,'center',rightW-80,false);}
        frame(right+24,1100,rightW-48,bonusH,'#a78843','rgba(37,28,26,.96)');
        text('BONUS OBTENUS',right+58,1142,36,gold,'left');text('+'+focus.bonus+' PTS',right+rightW-56,1142,43,gold,'right');
        if(!bonusRows.length)text('Aucun bonus obtenu',right+58,1250,32,muted,'left',rightW-100);
        let y=1198;
        for(const bonus of bonusRows){
            text(bonus.name,right+58,y,28,white,'left',rightW-260);
            text('+'+bonus.value,right+rightW-56,y+10,34,gold,'right');
            for(const [i,line] of bonus.lines.entries())text(line,right+58,y+29+i*29,22,'#B9B2C7','left',rightW-260);
            y+=40+bonus.lines.length*29;
        }
        return exportPng(canvas);
    }catch(error){canvas.width=canvas.height=0;throw error;}
}

function fmkScoreControls(session,lobby,snapshot,focus,page,privateView=false){
    const entries=snapshot.entries,pages=Math.max(1,Math.ceil(entries.length/FMK_SCORE_PAGE_SIZE));
    const visible=entries.slice(page*FMK_SCORE_PAGE_SIZE,(page+1)*FMK_SCORE_PAGE_SIZE),rows=[];
    if(privateView&&visible.length){
        rows.push(row(new StringSelectMenuBuilder().setCustomId(controlId(session,'fmkScoreSelect',lobby,snapshot.round,page))
            .setPlaceholder('Choisir un.e participant.e').addOptions(visible.map(e=>({label:cut(snapshot.people.get(e.id)?.name||'Membre',100),value:e.id,default:e.id===focus})))));
        if(pages>1)rows.push(row(button(controlId(session,'fmkScore',lobby,snapshot.round,page-1,'first'),'Précédent',ButtonStyle.Secondary,'⬅️').setDisabled(page===0),button(controlId(session,'fmkScore',lobby,snapshot.round,page+1,'first'),'Suivant',ButtonStyle.Secondary,'➡️').setDisabled(page+1>=pages)));
        const rounds=[...session.fmkScoreResults.get(lobby).keys()].sort((a,b)=>a-b);
        if(rounds.length>1)rows.push(row(new StringSelectMenuBuilder().setCustomId(controlId(session,'fmkScoreRound',lobby,focus)).setPlaceholder('Choisir une manche').addOptions(rounds.map(r=>({value:String(r),label:r?'Manche '+r:'Classement final',default:r===snapshot.round})))));
    }else{
        rows.push(row(button(controlId(session,'fmkScore',lobby,snapshot.round,0,'first'),'Détail des scores',ButtonStyle.Primary,'📊'),button(controlId(session,'pages',lobby,0,snapshot.round||snapshot.history.length),'Choix individuels',ButtonStyle.Secondary,'👥'),button(controlId(session,'fmkMyStats',lobby),'Mes stats de session',ButtonStyle.Success,'📈')));
    }
    return rows;
}

async function fmkScorePayload(session,lobby,snapshot,selected,page=0,privateView=false){
    page=Math.max(0,Math.min(Math.max(0,Math.ceil(snapshot.entries.length/FMK_SCORE_PAGE_SIZE)-1),page||0));
    const focus=snapshot.entries.find(e=>e.id===selected)||snapshot.entries[page*FMK_SCORE_PAGE_SIZE]||snapshot.entries[0];
    if(focus)page=Math.floor(snapshot.entries.indexOf(focus)/FMK_SCORE_PAGE_SIZE);
    const art=await fmkScoreCanvas(snapshot,focus?.id,page).catch(error=>{console.warn('[PLAY] Scores FMK :',error);return null;});
    const display=new EmbedBuilder().setColor(snapshot.round?gameColor('fmk'):0xffd700),name='fmk-scores-'+snapshot.round+'.png';
    if(art)display.setImage('attachment://'+name);
    else display.setTitle(snapshot.round?'FMK · Manche '+snapshot.round:snapshot.personal?'FMK · Mes stats de session':'FMK · Récapitulatif').setDescription(cut(snapshot.entries.map(e=>(e.rank?'#'+e.rank:'—')+' **'+escapeText(snapshot.people.get(e.id)?.name||'Membre')+'** — '+e.total+' pts ('+e.affinity+' + '+e.bonus+')').join('\n'),3500)||'Aucun score');
    return {embeds:[display],files:art?[new AttachmentBuilder(art,{name})]:[],attachments:[],components:fmkScoreControls(session,lobby,snapshot,focus?.id,page,privateView),allowedMentions:{parse:[]}};
}

async function fmkScoreInteraction(interaction,session,action,parts){
    const lobby=Number(parts[0]),archive=session.fmkScoreResults?.get(lobby);
    if(action==='fmkMyStats'){
        if(!archive)return privateResponse(interaction,'Ce résultat a expiré.');
        const history=[...archive.values()].filter(r=>r.round>0).sort((a,b)=>a.round-b.round);
        const final=archive.get(0),entries=final?.entries||fmkCumulative(history),id=interaction.user.id;
        if(!entries.some(e=>e.id===id))return privateResponse(interaction,'Tu n’as pas participé à cette session FMK.');
        await interaction.deferReply({flags:MessageFlags.Ephemeral});
        const snapshot={round:0,entries,history,people:final?.people||history[history.length-1].people,personal:true};
        const payload=await fmkScorePayload(session,lobby,snapshot,id,0,true);
        payload.components=[];
        return interaction.editReply(ArcadeVisuals.embeddedPayload(payload));
    }
    const round=action==='fmkScoreRound'?Number(interaction.values?.[0]):Number(parts[1]),snapshot=archive?.get(round);
    if(!snapshot)return privateResponse(interaction,'Ce résultat a expiré.');
    const selected=action==='fmkScoreSelect'?interaction.values?.[0]:action==='fmkScoreRound'?parts[1]:parts[3];
    const page=action==='fmkScoreRound'?0:Number(parts[2])||0;
    if(interaction.message?.flags?.has(MessageFlags.Ephemeral))await interaction.deferUpdate();
    else await interaction.deferReply({flags:MessageFlags.Ephemeral});
    return interaction.editReply(ArcadeVisuals.embeddedPayload(await fmkScorePayload(session,lobby,snapshot,selected,page,true)));
}

async function finishFmkCombined(session){
    const state=session.state,round=state.fmkRound;
    state.fmkHistory ||= [];
    if(state.fmkHistory.some(r=>r.round===round))return;
    gameStep(session,'fmkScores');
    const entries=rankFmkScores(computeFmkScores(state.slots).map(e=>{const votes=e.eligible?[...(state.rankVotes?.get(e.id)?.values()||[])].reduce((a,b)=>a+b,0):0;return {...e,votePoints315:votes,bonus:e.bonus+votes,total:e.total+votes};})),people=new Map(session.people);
    const snapshot={round,entries,people,slots:state.slots};
    state.fmkHistory.push(snapshot);
    session.fmkScoreResults ||= new Map();
    if(!session.fmkScoreResults.has(session.lobbyId))session.fmkScoreResults.set(session.lobbyId,new Map());
    const archive=session.fmkScoreResults.get(session.lobbyId);
    archive.set(round,snapshot);
    const payload=await fmkScorePayload(session,session.lobbyId,snapshot,null);
    if(session.board)session.board=await editPlayMessage(session,session.board,payload);
    else{delete payload.attachments;session.board=await sendArcadeVisual(session,silent(payload));}
    state.fmkPresentationCache?.clear();
    if(round<FMK_ROUNDS){
        session.board=null;phaseTimer(session,10_000,()=>startSocialChoices(session,'fmk'),'fmkNext');return;
    }
    const final={round:0,entries:fmkCumulative(state.fmkHistory),people,history:state.fmkHistory.slice()};
    archive.set(0,final);
    const finalPayload=await fmkScorePayload(session,session.lobbyId,final,null);
    const winners=final.entries.filter(e=>e.rank===1).map(e=>e.id);
    await rewardMinigameWinners(session,winners,final.entries);
    session.board=null;
    const podiumArt=await bmcFinalPodiumCanvas({people:final.people},final.entries.filter(e=>e.rank!==null&&e.rank<=3).map(e=>({user:e.id,rank:e.rank,score:e.total})),{fmk:true,unit:'PTS'}).catch(error=>{console.warn('[PLAY] Podium FMK :',error);return null;});
    const podiumAttachment=podiumArt?new AttachmentBuilder(podiumArt,{name:'fmk-podium.png'}):null;
    const podiumEmbed=podiumAttachment?new EmbedBuilder().setColor(0xffd700).setImage('attachment://fmk-podium.png'):null;
    return finishGame(session,finalPayload.embeds[0],finalPayload.files[0]||null,finalPayload.components,false,podiumAttachment,podiumEmbed);
}

async function finishSocialChoices(session) {
    const state = session.state;
    gameStep(session, 'socialReveal');
    if (session.board) {
        if (state.kind === 'fmk') {
            await renderSocialBoard(session);
            state.fmkChoiceArt = null;
        }
        await editPlayMessage(session, session.board, { components: [] });
    }
    state.presenters = state.members.filter(id => state.slots.get(id).locked);
    if(state.kind==='fmk')state.fmkPresentationCache=new Map();
    if (!state.presenters.length) return state.kind==='fmk'?finishFmkCombined(session):finishGame(session, 'Personne n’a validé ses choix à temps.');
    state.presentIndex = 0;
    state.presentationOrder = [];
    state.rankVotes = new Map();
    state.presentationMsgs = [];
    state.presentationStarted = false;
    if (state.kind === 'classement') return presentRankingNext(session);
    session.board = null;
    state.statusMessage = null;
    await presentNext(session);
}

function normalizeFmkReason(value) {
    let text=String(value??'').trim();
    if(!text)return '';
    // Éviter les guillemets doublés si le joueur en a déjà saisi.
    if (/^(?:«[\s\S]*»|“[\s\S]*”|"[\s\S]*")$/u.test(text)) text=text.slice(1,-1).trim();
    if(!text)return '';
    text=text.replace(/\p{L}/u,c=>c.toLocaleUpperCase('fr-FR'));
    if(!/[.!?…][\s»”"’')\]]*$/u.test(text))text+='.';
    return text;
}

function fmkQuote(value) {
    const reason=normalizeFmkReason(value);
    return reason?'« '+reason+' »':'';
}

function fmkReasonLayout(ctx, value, maxW=344) {
    const quote=fmkQuote(value);
    const font='italic 19px Sans',lineHeight=27,maxLines=10;
    if(!quote)return {font,lineHeight,lines:[],height:0,truncated:false};
    const text=cleanCanvasText(quote);
    ctx.save();ctx.font=font;
    const lines=[];
    let line='';
    for(const word of text.split(/\s+/u).filter(Boolean)){
        const candidate=line?line+' '+word:word;
        if(line&&ctx.measureText(candidate).width>maxW){lines.push(line);line='';}
        let remainder=line?candidate:word;
        // Un mot très long ne doit pas déborder de son cadre.
        while(ctx.measureText(remainder).width>maxW&&remainder.length>1){
            const chars=Array.from(remainder);
            let take=1;
            while(take<chars.length&&ctx.measureText(chars.slice(0,take+1).join('')).width<=maxW)take++;
            lines.push(chars.slice(0,take).join(''));
            remainder=chars.slice(take).join('');
        }
        line=remainder;
    }
    if(line)lines.push(line);
    const truncated=lines.length>maxLines;
    if(truncated){
        lines.length=maxLines;
        const suffix=quote?'… »':'…';
        let last=lines[maxLines-1].trimEnd();
        while(last&&ctx.measureText(last+suffix).width>maxW)last=Array.from(last).slice(0,-1).join('');
        lines[maxLines-1]=last+suffix;
    }
    ctx.restore();
    return {font,lineHeight,lines,height:Math.max(56,24+lines.length*lineHeight),truncated};
}

function drawFmkPlayerHeader(ctx,W,player,avatar,title,name,accent='#ec4899'){
    const titleFont='bold 18px "LemonMilk", "Sans"',nameFont='bold 30px "LemonMilk", "Sans"';
    ctx.save();
    ctx.font=titleFont;const titleW=ctx.measureText(title).width;
    ctx.font=nameFont;const nameW=ctx.measureText(name).width;
    const textW=Math.min(W-240,Math.max(titleW,nameW)),avatarR=31,gap=20,pad=24;
    const contentW=2*avatarR+gap+textW,boxW=contentW+2*pad;
    const x=(W-boxW)/2,textX=x+pad+2*avatarR+gap;
    drawGlassCard(ctx,x,20,boxW,90,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(14,12,28,.88)',border:accent,lineWidth:2.2});
    drawAvatar(ctx,avatar,player,x+pad+avatarR,65,avatarR,accent);
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=titleFont;ctx.fillStyle=accent;
    ctx.fillText(title,textX,48,textW);
    ctx.font=nameFont;ctx.fillStyle='#FFFFFF';ctx.fillText(name,textX,80,textW);
    ctx.restore();
}

function fmkPresentationGeometry(quotes){
    const top=194,metaH=66,bottomPadding=52,ratio=1.4;
    const H=Math.max(top+Math.round(364*ratio)+metaH+bottomPadding,
        top+308+metaH+Math.max(0,...quotes.map(q=>q.height?q.height+12:0))+bottomPadding);
    const available=H-bottomPadding-top;
    const columns=quotes.map(quote=>{
        const extra=quote.height?quote.height+12:0;
        const cardW=Math.min(quote.height?320:364,Math.floor((available-metaH-extra)/ratio));
        const cardH=Math.round(cardW*ratio),contentH=cardH+metaH+extra;
        const cardY=top+Math.floor((available-contentH)/2);
        return {cardW,cardH,cardY,cardBottom:cardY+cardH,quoteY:cardY+cardH+metaH+12};
    });
    return {H,columns,panelBottom:H-32};
}

async function fmkPresenterCanvas(...args) { return require('./render-limiter').limitRender(() => fmkPresenterCanvasUnbounded315(...args)); }
async function fmkPresenterCanvasUnbounded315(session, presenter, slot, index, total, options={}) {
    const W=1400,colW=420,gap=34,panelY=130;
    const canvas=createCanvas(W,792),ctx=canvas.getContext('2d');
    const quotes=FMK_LABELS.map((_,i)=>fmkReasonLayout(ctx,slot?.reasons?.[i],colW-76));
    const {H,columns,panelBottom}=fmkPresentationGeometry(quotes);
    const totalH=H+(options.summarySlots?252:0);
    canvas.height=totalH;
    try {
        await stage(ctx,W,totalH,{accent:'#ec4899',noCornerStars:true});
        const player=session.people.get(presenter),av=await loadAvatar(player);
        const title=options.title||('PRÉSENTATION FMK  •  '+index+'/'+total);
        const name=cleanCanvasText(options.name||player?.name||'Membre');
        drawFmkPlayerHeader(ctx,W,player,av,cleanCanvasText(title),name,options.winner?'#FFD700':'#f472b6');
        const colors=['#ec4899','#34d399','#a78bfa'];
        for(let i=0;i<3;i++){
            const colX=36+i*(colW+gap),cx=colX+colW/2,quote=quotes[i];
            const card=slot?.cards.find(c=>c.id===slot.order[i]);
            const {cardW,cardH,cardY,cardBottom,quoteY}=columns[i];
            drawGlassCard(ctx,colX,panelY,colW,panelBottom-panelY,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(14,17,30,.86)',border:colors[i],lineWidth:2.2});
            ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=colors[i];ctx.font='bold 24px "LemonMilk", "Sans"';
            ctx.fillText(FMK_LABELS[i].toUpperCase(),cx,166);
            if(card){
                const theme=cardTheme(card);
                await drawCard(ctx,card,cx-cardW/2,cardY,cardW,cardH,{glow:theme.glow,border:theme.hex,radius:ARCADE_CORNER_RADIUS});
                ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#FFFFFF';ctx.font='bold 20px "LemonMilk", "Sans"';
                ctx.fillText(cleanCanvasText(card.name),cx,cardBottom+22,colW-36);
                ctx.fillStyle=theme.hex;ctx.font='bold 14px "LemonMilk", "Sans"';
                ctx.fillText(cleanCanvasText(cardNumberLabel(card)+' • '+card.rarity),cx,cardBottom+48,colW-36);
            }
            if(quote.height){
                drawGlassCard(ctx,colX+20,quoteY,colW-40,quote.height,{radius:ARCADE_CORNER_RADIUS,fill:'rgba(255,255,255,.05)',border:'rgba(255,255,255,.14)',lineWidth:1.2});
                ctx.fillStyle='#e2e8f0';ctx.font=quote.font;ctx.textAlign='center';ctx.textBaseline='middle';
                const firstY=quoteY+quote.height/2-(quote.lines.length-1)*quote.lineHeight/2;
                quote.lines.forEach((line,j)=>ctx.fillText(line,cx,firstY+j*quote.lineHeight,colW-76));
            }
        }
        if(options.shownName){
            ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#e2e8f0';ctx.font='italic 15px Sans';
            ctx.fillText('Choix présentés : '+cleanCanvasText(options.shownName),W/2,H-14,W-100);
        }
        if(options.summarySlots)drawFmkSummary(ctx,W,H,slot,options.summarySlots);
        if(options.active){
            // Deux rendus issus du même canvas : seul le cadre extérieur change.
            const archivedImage=canvas.toBuffer('image/jpeg',{quality:.94,chromaSubsampling:false});
            ctx.save();drawRoundRect(ctx,18,14,W-36,totalH-28,ARCADE_CORNER_RADIUS);ctx.strokeStyle='#FFD700';ctx.lineWidth=4;ctx.stroke();ctx.restore();
            return {image:encodeJpeg(canvas,.94),archivedImage,truncated:quotes.some(q=>q.truncated)};
        }
        return {image:encodeJpeg(canvas,.92),truncated:quotes.some(q=>q.truncated)};
    }catch(error){canvas.width=canvas.height=0;throw error;}
}

function fmkFullReasonsAttachment(slot){
    const plain=FMK_LABELS.flatMap((label,i)=>{const quote=fmkQuote(slot?.reasons?.[i]);return quote?[label+' · '+quote]:[];}).join('\n\n');
    return new AttachmentBuilder(Buffer.from(plain),{name:'justifications.txt'});
}

function fmkContinueTally(session){
    const votes=session.state.fmkContinueVotes||new Set();
    const eligible=ArcadeQol.activeIds(session.players.keys(),session.afk315);
    const count=eligible.filter(id=>votes.has(id)).length;
    return {count,needed:Math.floor(eligible.length/2)+1};
}

function fmkContinueComponents(session){
    const {count,needed}=fmkContinueTally(session);
    return withLateJoin(session,[row(gameButton(session,'fmkAgree','D’accord',ButtonStyle.Success,'','👍'),gameButton(session,'fmkDisagree','Pas d’accord',ButtonStyle.Danger,'','👎')),row(gameButton(session,'fmkContinue','Continuer / Annuler ('+count+'/'+needed+')',ButtonStyle.Success,'','⏭️').setDisabled(Boolean(session.stopVoteActive)))]);
}

function fmkTextView315(session,presenter,slot){
    const state=session.state;
    const details=FMK_LABELS.flatMap((_,i)=>{const quote=fmkQuote(slot.reasons?.[i]);return quote?['**'+socialTag(state,i)+'** · *'+escapeText(quote)+'*']:[];}).join('\n\n');
    const page=new EmbedBuilder().setColor(0xffd700).setTitle('💌 Présentation '+state.presentIndex+'/'+state.presenters.length)
        .setDescription('⚠️ Illustration temporairement indisponible. Les choix restent jouables.\n\n'+playerRef(session,presenter)+'\n\n'+socialLines(state,slot)+'\n\n'+cut(details,2900))
        .setFooter({text:'💬 Discussion : 5 minutes maximum · Plus de 50 % pour continuer'});
    return {page,files:details.length>2900?[fmkFullReasonsAttachment(slot)]:[],archivedImage:null,fallback315:true};
}
async function buildFmkView315(session,presenter,slot){
    const state=session.state;
    try{
        const poster=await ArcadeVisuals.retryRender(()=>fmkPresenterCanvas(session,presenter,slot,state.presentIndex,state.presenters.length,{active:true}),p=>Buffer.isBuffer(p?.image)&&p.image.length>0);
        state.fmkPresentationCache||=new Map();state.fmkPresentationCache.set(presenter,poster);
        const name='fmk-presentation-'+state.presentIndex+'.jpg';
        const page=new EmbedBuilder().setColor(0xffd700).setImage('attachment://'+name).setFooter({text:'💬 Discussion : 5 minutes maximum · Plus de 50 % pour continuer'});
        return {page,files:[{attachment:poster.image,name},...(poster.truncated?[fmkFullReasonsAttachment(slot)]:[])],archivedImage:poster.archivedImage};
    }catch(error){console.warn('[PLAY] Canvas FMK indisponible, présentation textuelle de secours :',error);return fmkTextView315(session,presenter,slot);}
}
async function publishFmkView315(session,view,message=null,nonce=null){
    const publish=async()=>{
        const payload={embeds:[view.page],files:view.files,components:fmkContinueComponents(session),allowedMentions:{parse:[]}};
        if(message&&!message.missing315)return editPlayMessage(session,message,{...payload,attachments:[]});
        return sendArcadeVisual(session,silent({...payload,...(nonce?{nonce,enforceNonce:true}:{})}));
    };
    try{return await publish();}
    catch(error){
        // Only a positively identified attachment failure permits a text fallback.
        // An unknown transport error may already have published a live panel.
        if(error?.code!=='ARCADE_VISUAL_INVALID'||view.fallback315)throw error;
        const st=session.state;
        Object.assign(view,fmkTextView315(session,st.presenter,st.slots.get(st.presenter)));
        console.warn('[PLAY] Panneau FMK : repli textuel après échec des images.');
        // A new nonce is required when the invalid POST was already deleted.
        if(!message||message.missing315)nonce=null;
        return publish();
    }
}
async function restoreFmkPresentation315(session,nonce=null){
    const st=session.state,slot=st.slots?.get(st.presenter);
    if(!slot||!Array.isArray(st.presenters)||!Number.isInteger(st.presentIndex))throw Error('Présentation FMK sauvegardée incomplète');
    let view=st.fmkPresentationView;
    const message=view?.message||session.board;
    if(!view||!view.page||(!view.fallback315&&(!ArcadeVisuals.requiredMedia([view.page]).length||!view.files?.some(f=>Buffer.isBuffer(f.attachment)&&f.attachment.length>0&&f.name.endsWith('.jpg'))))){
        view={...await buildFmkView315(session,st.presenter,slot),message};st.fmkPresentationView=view;
    }
    view.files=(view.files||[]).map(f=>({attachment:f.attachment,name:f.name,description:f.description}));
    const payload={embeds:[view.page],files:view.files};
    // A fallback may have replaced a failed original; verify the text itself too.
    const expectedDescription=view.page.toJSON().description;
    if(!message||message.missing315||!ArcadeVisuals.filesConfirmed(message,payload)||(view.fallback315&&message.embeds?.[0]?.description!==expectedDescription)){
        const updated=await publishFmkView315(session,view,message,nonce);if(!updated)throw Error('Panneau FMK introuvable après reprise');
        view.message=updated;
    }else view.message=message;
    st.fmkPresentationView=view;session.board=view.message;
}
async function refreshFmkContinue(session){
    const state=session.state,view=state?.fmkPresentationView;
    if(session.game!=='fmk'||session.phase!=='game'||state?.step!=='presenting'||!view||session.stopVoteActive)return;
    const {count,needed}=fmkContinueTally(session);
    if(count>=needed)return presentNext(session,'majority');
    // Ne modifier ni les embeds ni les pièces jointes pendant les votes.
    try{
        view.message=await editPlayMessage(session,view.message,{components:fmkContinueComponents(session)});
        if(view.message)session.board=view.message;
    }catch(error){if(!IGNORABLE_DISCORD_CODES.has(error?.code))console.warn('[PLAY] Vote de continuation FMK :',error);}
}

async function voteFmkContinue(interaction,session){
    const state=session.state,user=interaction.user.id;
    if(state.kind!=='fmk'||state.step!=='presenting'||session.phase!=='game'||session.stopVoteActive||!state.fmkPresentationView||Date.now()>=session.deadline)
        return privateResponse(interaction,'Cette présentation est terminée ou en pause.');
    if(!session.players.has(user))return privateResponse(interaction,'Ce vote est réservé aux joueur.euses de la partie.');
    if(session.afk315?.has(user))return privateResponse(interaction,'Reviens en jeu avant de voter.');
    const cancelled=state.fmkContinueVotes.delete(user);if(!cancelled)state.fmkContinueVotes.add(user);
    const {count,needed}=fmkContinueTally(session);
    await privateResponse(interaction,(cancelled?'↩️ Vote annulé. ':'✅ Vote enregistré ! ')+count+'/'+needed+' votes nécessaires pour continuer.');
    return refreshFmkContinue(session);
}

async function updateFmkPresentationFooter(session,text,final=false){
    const view=session.state?.fmkPresentationView;
    if(!view?.message)return;
    const page=new EmbedBuilder(view.page.toJSON()).setFooter({text});
    if(final)page.setColor(gameColor('fmk'));
    // Le footer ne change aucun fichier. Conserver les IDs actuels évite
    // d'invalider le CDN à chaque mise à jour. Seul le visuel d'archive change.
    const files=final&&view.archivedImage?view.files.map((file,i)=>new AttachmentBuilder(i===0?view.archivedImage:file.attachment,{name:file.name,description:file.description})):null;
    try{
        view.message=await editPlayMessage(session,view.message,{
            embeds:[page],...(files?{attachments:[],files}:{}),components:final?[]:fmkContinueComponents(session)
        });
        if(view.message){view.page=page;if(files)view.files=files.map(f=>({attachment:f.attachment,name:f.name,description:f.description}));session.board=view.message;}
    }catch(error){if(!IGNORABLE_DISCORD_CODES.has(error?.code))console.warn('[PLAY] Chrono FMK :',error);}
}


async function archiveFmkPresentation(session,reason='timeout'){
    if(session.state?.fmkPresentationView){
        await updateFmkPresentationFooter(session,reason==='majority'?'✅ Présentation terminée · Majorité pour continuer':'✅ Présentation terminée',true);
        session.state.fmkPresentationView=null;
    }
    session.board=null;
}

async function fmkPreRecapCooldown(session,reason) {
    const state=session.state;
    await archiveFmkPresentation(session,reason);
    gameStep(session,'fmkCooldown');
    saveFmkResult(session,state);
    return finishFmkCombined(session);
}

async function presentNext(session,reason='timeout') {
    const state=session.state;
    if(state.kind==='classement')return presentRankingNext(session);
    const presenter=state.presenters[state.presentIndex++];
    if(!presenter)return fmkPreRecapCooldown(session,reason);
    await archiveFmkPresentation(session,reason);
    state.presenter=presenter;
    state.fmkContinueVotes=new Set();
    state.fmkTestDiscussion=null;
    const slot=state.slots.get(presenter);
    gameStep(session,'presenting');
    const ms=FMK_PRESENT_MS;
    const view=await buildFmkView315(session,presenter,slot);
    session.board=await publishFmkView315(session,view);
    if(!session.board)throw Error('Présentation FMK non publiée');
    state.fmkPresentationView={...view,message:session.board,files:view.files.map(file=>({attachment:file.attachment,name:file.name,description:file.description}))};
    if(session.test){
        const speakers=shuffled([...session.bots.keys()].filter(id=>session.players.has(id)));
        state.fmkTestDiscussion={speakers:speakers.slice(0,4),next:0,voted:false};
    }
    phaseTimer(session,ms,()=>presentNext(session),'fmkPresent');
}

function rankVoteButtons(session, presenter) {
    return withLateJoin(session, [row(
        button(controlId(session, 'rankvote', session.lobbyId, presenter, 'agree'), 'D’accord', ButtonStyle.Success, '👍'),
        button(controlId(session, 'rankvote', session.lobbyId, presenter, 'disagree'), 'Pas d’accord', ButtonStyle.Danger, '👎')
    )]);
}

async function rankVoteInteraction(interaction, session, [rawLobby, presenterId, choice]) {
    const state = session.state;
    const user = interaction.user.id;
    if (session.phase !== 'game' || session.game !== 'classement' || state?.step !== 'presenting' || Number(rawLobby) !== session.lobbyId || state.presenter!==presenterId || Date.now()>=session.deadline) {
        return privateResponse(interaction, 'Les votes pour ces présentations sont clos.');
    }
    if (!session.players.has(user) && !session.pending.has(user)) {
        return privateResponse(interaction, 'Rejoins d’abord la partie avec **Rejoindre ensuite** pour voter.');
    }
    if (user === presenterId) {
        return privateResponse(interaction, 'Tu ne peux pas voter pour ton propre classement.');
    }
    const votesMap = state.rankVotes?.get(presenterId);
    if (!votesMap || !['agree', 'disagree'].includes(choice)) {
        return privateResponse(interaction, 'Ce vote a expiré.');
    }
    const pts = choice === 'agree' ? 50 : -50;
    votesMap.set(user, pts);
    markArcadeActivity315(session,user);
    touchInteraction(session, interaction);
    const presenterName = escapeText(session.people.get(presenterId)?.name || 'Membre');
    await privateResponse(interaction, (pts > 0 ? '👍 **D’accord (+50 pts)**' : '👎 **Pas d’accord (-50 pts)**') + ' enregistré pour **' + presenterName + '** !');
    const eligible = Math.max(0, session.players.size + session.pending.size - 1);
    // Les bots de test n'ont pas de interaction.message. Utiliser le panneau
    // officiel de la présentation (également actualisé par !up).
    const presentation=state.presentationMsgs?.find(item=>item.presenter===presenterId);
    if(!presentation?.message)return;
    try{
        const message=await session.channel.messages.fetch({message:presentation.message.id,force:true});
        const original=ArcadeVisuals.cachedEmbeds(session,message)[0];
        if(!original)return;
        const description=String(original.description||'').split('\n\n🗳️ Votes enregistrés')[0];
        const page=new EmbedBuilder(original.toJSON?.()||original).setDescription(description+'\n\n🗳️ Votes enregistrés : '+votesMap.size+'/'+eligible);
        const payload={embeds:[page],components:rankVoteButtons(session,presenterId)};
        const image=message.attachments?.find(a=>a.name==='presentation.png');
        if(image){page.setImage('attachment://presentation.png');payload.attachments=[{id:image.id}];}
        const updated=await editPlayMessage(session,presentation.message,payload);
        if(updated)presentation.message=updated;
    }catch(error){console.warn('[PLAY] Actualisation du vote Classement :',error?.message||error);}

}

async function presentRankingNext(session) {
    const state = session.state;
    if (session.board && !state.presentationStarted) {
        state.presentationStarted = true;
        await editPlayMessage(session, session.board, { components: [] });
        session.board = null;
        state.statusMessage = null;
    }
    const presenter = state.presenters[state.presentIndex++];
    if (!presenter) return finishRankingPresentation(session);
    state.presenter = presenter;
    state.presentationOrder.push(presenter);
    const votesMap = new Map();
    state.rankVotes.set(presenter, votesMap);
    const slot = state.slots.get(presenter);
    gameStep(session, 'presenting');
    session.deadline = Date.now() + RANKING_PRESENT_MS;
    const ordered = slot.order.map(id => slot.cards.find(card => card.id === id)).filter(Boolean);
    const playerName = session.people.get(presenter)?.name || 'Membre';
    const art = await ArcadeVisuals.retryRender(()=>drawVoteCards(ordered, {
        header: 'TIRAGE · ' + (state.rankingCategory || 'PERSONNAGES').toUpperCase(),
        subtitle: state.prompt,
        compactHeader: false,ranking315:true,player315:session.people.get(presenter),
        cardW: 220,
        numbered: true,
        accent: '#1abc9c'
    }),v=>Buffer.isBuffer(v)&&v.length>0).catch(error=>{console.warn('[PLAY] Classement : rendu indisponible',error?.message||error);return null;});
    const page = embed('📋 Classement impossible · Présentation ' + state.presentIndex + '/' + state.presenters.length, gameColor(session.game))
        .setAuthor({ name: 'RegaDex Arcade · À vous de voter' })
        .setDescription('🎙️ **' + escapeText(playerName) + '**\n\n' +
            socialLines(state, slot) + '\n\n' + SEP + '\n' +
            'Es-tu d’accord avec ce classement ? Prochaine présentation ' + expiry(session.deadline) + '.')
        .setFooter({ text: 'Classement de ' + cleanCanvasText(playerName) + ' • 15 secondes' });
    if (art) page.setImage('attachment://presentation.png');
    const sent = await ArcadeVisuals.publishWithTextFallback(
        ()=>sendArcadeVisual(session,silent({
            embeds:[page],files:art?[new AttachmentBuilder(art,{name:'presentation.png'})]:[],
            components:rankVoteButtons(session,presenter)
        })),
        ()=>{page.setImage(null);return sendArcadeVisual(session,silent({embeds:[page],components:rankVoteButtons(session,presenter)}));}
    );
    if (sent) state.presentationMsgs.push({ presenter, message: sent });
    phaseTimer(session, RANKING_PRESENT_MS, () => presentRankingNext(session),'rankingPresent');
}

async function classementRecapPage1Canvas(...args) { return require('./render-limiter').limitRender(() => classementRecapPage1CanvasUnbounded315(...args)); }
async function classementRecapPage1CanvasUnbounded315(session, recap) {
    const W = 1400, H = 860;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    await stage(ctx, W, H, { accent: '#1abc9c', noCornerStars: true });

    drawGlassCard(ctx, 36, 20, W - 72, 96, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(12, 15, 26, 0.88)', border: '#1abc9c', lineWidth: 2.2 });
    drawFivePointStar(ctx, 76, 68, 11, 5, '#1abc9c', '#1abc9c');
    drawFivePointStar(ctx, W - 76, 68, 11, 5, '#1abc9c', '#1abc9c');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 28px "LemonMilk", "Sans"';
    ctx.fillText('CLASSEMENT IMPOSSIBLE  •  STATISTIQUES TOP 1 À TOP 4', W / 2, 52, W - 210);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '20px Sans';
    ctx.fillText(cleanCanvasText(recap.prompt), W / 2, 92, W - 180);

    const total = Math.max(1, recap.presentationOrder.length);
    const stats = recap.cards.map(card => {
        const counts = [0, 0, 0, 0];
        for (const uid of recap.presentationOrder) {
            const pos = recap.slots.get(uid)?.order?.indexOf(card.id) ?? -1;
            if (pos >= 0 && pos < 4) counts[pos]++;
        }
        return { card, counts, pcts: counts.map(c => Math.round((c / total) * 100)) };
    }).sort((a, b) =>
        b.counts[0] - a.counts[0] ||
        b.counts[1] - a.counts[1] ||
        b.counts[2] - a.counts[2] ||
        a.card.name.localeCompare(b.card.name)
    );

    const colPalette = [
        { hex: '#FFD700', glow: 'rgba(255, 215, 0, 0.42)', fill: 'rgba(42, 32, 10, 0.86)' },
        { hex: '#D7DEEB', glow: 'rgba(215, 222, 235, 0.34)', fill: 'rgba(24, 30, 44, 0.86)' },
        { hex: '#CD7F32', glow: 'rgba(205, 127, 50, 0.38)', fill: 'rgba(36, 22, 16, 0.86)' },
        { hex: '#78909C', glow: 'rgba(120, 144, 156, 0.34)', fill: 'rgba(20, 26, 36, 0.86)' }
    ];
    const barColors = ['#FFD700', '#D7DEEB', '#CD7F32', '#78909C'];
    const colW = 314, gap = 24;
    const startX = Math.round((W - (4 * colW + 3 * gap)) / 2);

    for (const [idx, item] of stats.entries()) {
        const colX = startX + idx * (colW + gap);
        const cx = colX + colW / 2;
        const st = colPalette[idx];
        const theme = cardTheme(item.card);

        drawGlassCard(ctx, colX, 136, colW, 692, {
            radius: ARCADE_CORNER_RADIUS, fill: st.fill, border: st.hex, lineWidth: idx === 0 ? 3 : 2, glow: st.glow, glowBlur: 24
        });

        drawGlassCard(ctx, cx - 44, 152, 88, 30, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(10, 12, 22, 0.9)', border: st.hex, lineWidth: 1.8 });
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = st.hex;
        ctx.font = 'bold 17px "LemonMilk", "Sans"';
        ctx.fillText('#' + (idx + 1), cx, 167);

        await drawCard(ctx, item.card, cx - 68, 194, 136, 190, { glow: st.glow, border: st.hex, radius: ARCADE_CORNER_RADIUS });

        ctx.textBaseline = 'top';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 18px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(item.card.name), cx, 396, colW - 28);
        ctx.fillStyle = theme.hex;
        ctx.font = 'bold 13px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(cardNumberLabel(item.card) + ' • ' + item.card.rarity), cx, 422, colW - 28);

        for (let j = 0; j < 4; j++) {
            const y = 468 + j * 86;
            const bx = colX + 24;
            const bw = colW - 48;
            const pct = item.pcts[j];
            const cnt = item.counts[j];

            ctx.textAlign = 'left';
            ctx.fillStyle = barColors[j];
            ctx.font = 'bold 16px "LemonMilk", "Sans"';
            ctx.fillText('TOP ' + (j + 1), bx, y);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 15px "LemonMilk", "Sans"';
            ctx.fillText(pct + '% (' + cnt + ')', bx + bw, y);

            drawRoundRect(ctx, bx, y + 26, bw, 18, ARCADE_CORNER_RADIUS);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
            ctx.fill();
            if (pct > 0) {
                drawRoundRect(ctx, bx, y + 26, Math.max(18, (bw * pct) / 100), 18, ARCADE_CORNER_RADIUS);
                ctx.fillStyle = barColors[j];
                ctx.fill();
            }
        }
    }
    return encodeJpeg(canvas, 0.92);
}

async function classementRecapRankingsCanvas(...args) { return require('./render-limiter').limitRender(() => classementRecapRankingsCanvasUnbounded315(...args)); }
async function classementRecapRankingsCanvasUnbounded315(session, recap, listPage, totalPages) {
    const slice = recap.presentationOrder.slice(listPage * 4, listPage * 4 + 4);
    const W = 1500;
    const H = 138 + 186 * Math.max(1, slice.length) + 22;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    await stage(ctx, W, H, { accent: '#1abc9c', noCornerStars: true });

    drawGlassCard(ctx, 36, 20, W - 72, 96, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(12, 15, 26, 0.88)', border: '#1abc9c', lineWidth: 2.2 });
    drawFivePointStar(ctx, 76, 68, 11, 5, '#1abc9c', '#1abc9c');
    drawFivePointStar(ctx, W - 76, 68, 11, 5, '#1abc9c', '#1abc9c');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 28px "LemonMilk", "Sans"';
    ctx.fillText('CLASSEMENTS INDIVIDUELS  •  PAGE ' + (listPage + 2) + '/' + totalPages, W / 2, 52, W - 210);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '20px Sans';
    ctx.fillText(cleanCanvasText(recap.prompt), W / 2, 92, W - 180);

    const avatars = await Promise.all(slice.map(id => loadAvatar(session.people.get(id))));
    const rankColors = ['#FFD700', '#D7DEEB', '#CD7F32', '#78909C'];

    for (const [idx, uid] of slice.entries()) {
        const y = 138 + idx * 186;
        const player = session.people.get(uid);
        const slot = recap.slots.get(uid);
        const st = recap.standings.find(e => e.user === uid);
        const isTop = st?.rank === 1;
        const score = st?.score ?? 0;

        drawGlassCard(ctx, 36, y, W - 72, 168, {
            radius: ARCADE_CORNER_RADIUS,
            fill: isTop ? 'rgba(34, 28, 12, 0.86)' : 'rgba(18, 20, 36, 0.84)',
            border: isTop ? '#FFD700' : 'rgba(26, 188, 156, 0.35)',
            lineWidth: isTop ? 2.4 : 1.5
        });

        drawAvatar(ctx, avatars[idx], player, 102, y + 84, 38, isTop ? '#FFD700' : '#1abc9c');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 21px "LemonMilk", "Sans"';
        ctx.fillText(cleanCanvasText(player?.name || 'Membre'), 156, y + 36, 235);

        ctx.fillStyle = isTop ? '#FFD700' : '#2dd4bf';
        ctx.font = 'bold 17px "LemonMilk", "Sans"';
        ctx.fillText(score + 'pts', 156, y + 72, 235);

        ctx.fillStyle = '#94a3b8';
        ctx.font = '15px Sans';
        ctx.fillText('Passage #' + (listPage * 4 + idx + 1), 156, y + 104, 235);

        const cards = (slot?.order || []).map(cid => slot.cards.find(c => c.id === cid)).filter(Boolean);
        for (const [cIdx, card] of cards.entries()) {
            const sx = 414 + cIdx * 260;
            const rHex = rankColors[cIdx] || '#1abc9c';
            drawGlassCard(ctx, sx, y + 16, 248, 136, { radius: ARCADE_CORNER_RADIUS, fill: 'rgba(255, 255, 255, 0.04)', border: rHex, lineWidth: 1.5 });
            await drawCard(ctx, card, sx + 12, y + 26, 82, 115, { glow: cardTheme(card).glow, border: rHex, radius: ARCADE_CORNER_RADIUS });
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillStyle = rHex;
            ctx.font = 'bold 18px "LemonMilk", "Sans"';
            ctx.fillText('#' + (cIdx + 1), sx + 106, y + 34);
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 16px "LemonMilk", "Sans"';
            ctx.fillText(cleanCanvasText(card.name), sx + 106, y + 64, 130);
            ctx.fillStyle = cardTheme(card).hex;
            ctx.font = '13px Sans';
            ctx.fillText(cleanCanvasText(cardNumberLabel(card)), sx + 106, y + 92, 130);
        }
    }
    return encodeJpeg(canvas, 0.92);
}

async function classementRecapPayload(session, lobbyId, pageIndex) {
    const recap = session.rankingRecaps?.get(lobbyId);
    if (!recap) return null;
    const totalListPages = Math.max(1, Math.ceil(recap.presentationOrder.length / 4));
    const totalPages = 1 + totalListPages;
    const safePage = Math.max(0, Math.min(pageIndex, totalPages - 1));
    const nav = totalPages > 1 ? [row(
        button(controlId(session, 'rankrecap', lobbyId, safePage - 1), 'Précédent', ButtonStyle.Secondary, '⬅️').setDisabled(safePage === 0),
        button(controlId(session, 'rankrecap', lobbyId, safePage + 1), 'Suivant', ButtonStyle.Secondary, '➡️').setDisabled(safePage + 1 >= totalPages)
    )] : [];

    if (safePage === 0) {
        let img = await classementRecapPage1Canvas(session, recap).catch(error => { console.warn('[PLAY] Canvas stats classement :', error); return null; });
        const medals = ['🥇', '🥈', '🥉'];
        const podLines = recap.standings.slice(0, 6).map(item =>
            (medals[item.rank - 1] || '**#' + item.rank + '**') + ' ' + playerRef(session, item.user) + ' — `' + item.score + ' pts`'
        ).join('\n');
        const page = embed('📋 Classement impossible · Récapitulatif global', gameColor('classement'))
            .setAuthor({ name: 'RegaDex Arcade • Statistiques & Podium' })
            .setDescription(
                '**Consigne :** ' + escapeText(recap.prompt) + '\n' + SEP + '\n' +
                '**🏆 Podium des votes**\n' + (podLines || '*Aucun classement validé*') + '\n\n' +
                '*Utilise ➡️ Suivant pour consulter les classements individuels (4 par page, par ordre de passage).*'
            )
            .setFooter({ text: 'Page 1/' + totalPages + ' • Trié de la plus à la moins placée en Top 1' });
        if(session.canvasPreview||session.state?.step==='finished'||session.lobbyId!==lobbyId){img=await arcadeRewardArt315(session,img,lobbyId);arcadeRewardField315(session,page,lobbyId);}
        if (img) page.setImage('attachment://recap-classement-stats.jpg');
        return {
            embeds: [page],
            attachments: [],
            files: img ? [new AttachmentBuilder(img, { name: 'recap-classement-stats.jpg' })] : [],
            components: nav
        };
    }

    const listPage = safePage - 1;
    const slice = recap.presentationOrder.slice(listPage * 4, listPage * 4 + 4);
    const img = await classementRecapRankingsCanvas(session, recap, listPage, totalPages).catch(error => { console.warn('[PLAY] Canvas page classement :', error); return null; });
    const desc = slice.map((uid, idx) => {
        const slot = recap.slots.get(uid);
        const st = recap.standings.find(e => e.user === uid);
        const sc = st?.score ?? 0;
        return '**#' + (listPage * 4 + idx + 1) + ' · ' + escapeText(session.people.get(uid)?.name || 'Membre') + '** (`' + sc + ' pts`)\n' +
            socialLines({ kind: 'classement' }, slot);
    }).join('\n\n');
    const page = embed('📋 Classement impossible · Classements (' + (safePage + 1) + '/' + totalPages + ')', gameColor('classement'))
        .setAuthor({ name: 'RegaDex Arcade • Ordre de passage' })
        .setDescription('**Consigne :** ' + escapeText(recap.prompt) + '\n' + SEP + '\n' + cut(desc, 3500))
        .setFooter({ text: 'Page ' + (safePage + 1) + '/' + totalPages + ' • 4 classements par page' });
    if (img) page.setImage('attachment://recap-classements.jpg');
    return {
        embeds: [page],
        attachments: [],
        files: img ? [new AttachmentBuilder(img, { name: 'recap-classements.jpg' })] : [],
        components: nav
    };
}

async function rankingRecapPages(interaction, session, [rawLobby, rawPage]) {
    const lobby = Number(rawLobby);
    if (!session.rankingRecaps?.has(lobby)) return privateResponse(interaction, 'Ce récapitulatif a expiré.');
    await interaction.deferUpdate();
    touchInteraction(session, interaction);
    const payload = await classementRecapPayload(session, lobby, Number(rawPage) || 0);
    if (!payload) return;
    await interaction.editReply(ArcadeVisuals.embeddedPayload({ ...payload, allowedMentions: { parse: [] } }));
}

async function finishRankingPresentation(session) {
    const state = session.state;
    await Promise.allSettled((state.presentationMsgs || []).map(item => editPlayMessage(session, item.message, { components: [] })));
    const standings = ranked(state.presentationOrder.filter(uid=>state.rankVotes?.get(uid)?.size).map(uid => {
        const votes = state.rankVotes?.get(uid);
        let score = 0;
        if (votes) for (const pts of votes.values()) score += pts;
        return { user: uid, score };
    }));
    const leaders = standings.filter(entry => entry.rank === 1).map(entry => entry.user);
    await rewardMinigameWinners(session, leaders, standings);

    if (!session.rankingRecaps) session.rankingRecaps = new Map();
    const commonCards = state.members.length ? [...state.slots.values()][0].cards : [];
    const recap = {
        lobbyId: session.lobbyId,
        prompt: state.prompt,
        category: state.rankingCategory || 'Personnages',
        cards: commonCards,
        presentationOrder: state.presentationOrder.filter(id => state.slots.get(id)?.locked),
        slots: state.slots,
        standings,
        rankVotes: state.rankVotes
    };
    session.rankingRecaps.set(session.lobbyId, recap);
    const payload = await classementRecapPayload(session, session.lobbyId, 0);
    return finishGame(session, payload.embeds[0], payload.files[0] || null, payload.components, false);
}

async function socialFinalVote(session) {
    // Conservé pour le classement impossible ; le FMK ne passe jamais par un scrutin.
    const state=session.state;
    if(state.kind==='fmk')return finishFmkCombined(session);
    const ids=state.presenters;
    if(!ids.length)return finishGame(session,'Merci d’avoir joué !');
    const voters=await sessionVoters(session,true);
    if(!voters.size)return finishGame(session,'Les présentations sont terminées.');
    if(session.board)await editPlayMessage(session,session.board,{components:[]});
    session.board=null;
    await openBallot(session,{
        resumeKind315:'ranking',title:'📋 Meilleur classement défendu',
        description:'Votez pour la prestation la plus drôle ou la mieux argumentée.',
        voters,allowPendingVoter:true,
        options:ids.map(value=>({value,label:session.people.get(value)?.name||'Membre',emoji:'📋'})),
        choose:async(leaders,votes)=>{
            const poster=leaders.length?await rankingVictoryCanvas(session,leaders,votes).catch(error=>{console.warn('[PLAY] Canvas victoire social :',error);return null;}):null;
            const counts = new Map();
            for (const choice of votes.values()) counts.set(choice,(counts.get(choice)||0)+1);
            const standings = ranked([...counts].map(([user,score])=>({user,score})));
            await rewardMinigameWinners(session,leaders,standings);
            return finishGame(session,leaders.length?(leaders.length>1?'🤝 **Ex æquo** : ':'🏆 **Victoire de** ')+leaders.map(id=>playerRef(session,id)).join(', ')+' !':'Aucun vote enregistré. Merci d’avoir joué !',poster?new AttachmentBuilder(poster,{name:'victoire.jpg'}):null);
        }
    });
}

function touchInteraction() {}

async function gameInteraction(interaction, session, [lobby, revision, op, argument]) {
    if (session.stopVoteActive) return privateResponse(interaction, '⏸️ La partie est en pause pendant le vote d’arrêt (`!stop`).');
    const state = session.state;
    const isDevineSecretView = session.game === 'devine' && op === 'secretView' && state?.step !== 'finished';
    const isUndercoverUtility=session.game==='undercover'&&['undercoverCard','undercoverHistory','undercoverHistoryPage','undercoverTest'].includes(op)&&state?.step!=='finished';
    if (!state || session.phase !== 'game' || session.lobbyId !== Number(lobby) ||
        (!isDevineSecretView && !isUndercoverUtility && (state.revision !== Number(revision) || (session.deadline > 0 && Date.now() >= session.deadline))))
        return privateResponse(interaction, 'Cette action a expiré.');
    if(!session.players.has(interaction.user.id) && !isDevineSecretView && !isUndercoverUtility && op!=='history')return privateResponse(interaction,'Tu ne participes plus à cette partie.');
    if (session.game === 'cavale') return cavaleAction(interaction, session, op);
    if (session.game === 'devine') return devineAction(interaction, session, op, argument);
    if (session.game === 'undercover') return undercoverAction(interaction, session, op, argument);
    if (session.game === 'classement' || session.game === 'fmk') return socialAction(interaction, session, op);
    return privateResponse(interaction, 'Cette action n’est pas disponible.');
}

function playerRef(session, id) {
    const bot = session.bots.get(id);
    return bot ? '**' + escapeText(bot.name) + '**' : '<@' + id + '>';
}

function playCatalog(session, allowFullArt = false) {
    return getPlayCatalog(allowFullArt).map(card => ({ ...card, setLabel: cardSetLabel(card) }));
}

function playCardsFor(session, id) {
    if (session.game === 'vitrine') return bmcCardsForPrompt(session, id);
    if (!session.test) return getPlayCards(id);
    return playCatalog(session);
}

function settingsPayload(session, invites = false) {
    const view = embed('⚙️ Paramètres du test', gameColor(session.game)).setDescription(session.test
        ? 'Les autres membres sont des bots. Le chronomètre de cette étape peut être avancé pour tester la suivante.'
        : '**Accès :** ' + (session.invited ? '🎟️ Sur invitation' : '🌐 Ouvert') + ' · **Arrivées en cours :** ' + (session.allowLate ? '✅ Ouvertes' : '🔒 Fermées') +
        '\nLes personnes qui arrivent en cours de jeu entrent à la manche suivante.');
    const current = session.advancePhase && session.deadline > Date.now();
    if (session.test) {
        return {
            embeds: [view],
            components: [row(button(controlId(session, 'skipClock', session.lobbyId, session.timerRevision), 'Avancer le chrono', ButtonStyle.Primary, '⏩').setDisabled(!current))]
        };
    }
    const components = [row(
        button(controlId(session, 'settingsLate', session.lobbyId), session.allowLate ? 'Fermer les arrivées' : 'Ouvrir les arrivées', ButtonStyle.Secondary, '🔓'),
        button(controlId(session, 'settingsInvite', session.lobbyId), 'Ajouter des invité.e.s', ButtonStyle.Primary, '🎟️').setDisabled(!session.invited)
    )];
    if (invites) components.push(row(new UserSelectMenuBuilder().setCustomId(controlId(session, 'settingsUsers', session.lobbyId))
        .setPlaceholder('Ajouter des membres à la liste des invité.e.s').setMaxValues(25)));
    components.push(qolCloseRow(idFor('qolclose',session.host)));
    return { embeds: [view], components };
}

async function sessionSettings(interaction, session, action, parts) {
    if (interaction.user.id !== session.host) return privateResponse(interaction, 'Ces réglages sont réservés à l’hôte.');
    if (action === 'settings') {
        touchInteraction(session, interaction);
        return interaction.reply({ ...settingsPayload(session), flags: MessageFlags.Ephemeral });
    }
    if (action === 'skipClock') {
        if (!session.test || session.timerRevision !== Number(parts[1]) || session.deadline <= Date.now() || !session.advancePhase)
            return privateResponse(interaction, 'Ce chrono a déjà changé. Rouvre les paramètres pour voir le chrono actuel.');
        const advance = session.advancePhase;
        clearTimeout(session.timer);
        clearTimeout(session.botTimer);
        session.timerRevision++;
        touchInteraction(session, interaction);
        await interaction.update({ embeds: [embed('⚙️ Paramètres du test', gameColor(session.game)).setDescription('⏩ Chrono de test avancé.')], components: [] });
        return advance();
    }
    if (session.test) return privateResponse(interaction, 'Ces réglages sont réservés aux parties publiques.');
    touchInteraction(session, interaction);
    if (action === 'settingsLate') {
        session.allowLate = !session.allowLate;
        await interaction.update(settingsPayload(session));
        return updateLobby(session);
    }
    if (!session.invited) return privateResponse(interaction, 'Tout le salon peut rejoindre cette partie.');
    if (action === 'settingsInvite') return interaction.update(settingsPayload(session, true));
    if (action === 'settingsUsers') {
        for (const id of interaction.values) {
            session.invited.add(id);
            session.optedOut.delete(id);
        }
        await interaction.update(settingsPayload(session));
        return updateLobby(session);
    }
}

function mockInteraction(session, id, values = [], fields = {}) {
    const noop = async () => {};
    return {
        user: { id, username: session.bots.get(id).name, displayAvatarURL: () => null },
        client: session.channel.client, values, fields: { getTextInputValue: key => fields[key] ?? '' },
        reply: noop, update: noop, deferUpdate: noop, deferReply: noop, editReply: noop, showModal: noop
    };
}

function fmkBotReaction(session,id){
    const state=session.state,slot=state.slots?.get(state.presenter),own=state.slots?.get(id);
    if(!slot?.order?.length)return 'Il faut qu’on en parle deux minutes mdr.';
    const i=randomInt(slot.order.length),card=slot.cards.find(c=>c.id===slot.order[i]);
    const name=card?.name||'cette carte',label=FMK_LABELS[i].toUpperCase();
    let phrases;
    if(id===state.presenter){
        phrases=['Je maintiens le '+label+' pour '+name+', j’assume.','J’ai hésité pour '+name+' mais on ne me fera pas changer d’avis.','Je sens que mon choix pour '+name+' va faire débat mdrr.','Attendez, laissez-moi défendre mon dossier pour '+name+' avant de me juger.'];
    }else if(own?.order?.[i]===slot.order[i]){
        phrases=['Ah mais '+name+' en '+label+' je valide à 100%.','Enfin quelqu’un qui a compris pour '+name+' !','Pour '+name+' on est d’accord, le reste je sais pas encore.','Le '+label+' pour '+name+' me paraît totalement logique mdrr.'];
    }else{
        const common=['Pardon ??? '+name+' en '+label+' ???','J’ai besoin d’explications pour '+name+' là.','Le choix de '+name+' me termine mdrrr.','On va devoir ouvrir un tribunal pour ce choix sur '+name+'.','Je ne m’attendais PAS à voir '+name+' en '+label+'.'];
        const specific=[[''+name+' en Fuck, c’est un choix audacieux on va dire.','On ne va pas demander trop de détails pour '+name+' mdr.'],['Le mariage avec '+name+', je veux voir la tête des invité.e.s.','Vous imaginez vraiment une vie de couple avec '+name+' ?'],['Mais qu’est-ce que '+name+' a fait pour mériter ça ??','Justice pour '+name+' svp.']];
        phrases=[...common,...specific[i]];
    }
    return phrases[randomInt(phrases.length)];
}

function fmkTestDiscussionEvent(session){
    const discussion=session.state?.fmkTestDiscussion;
    if(!discussion||discussion.voted)return null;
    const elapsed=Math.max(0,FMK_PRESENT_MS-Math.max(0,session.deadline-Date.now()));
    const nextAt=discussion.next<discussion.speakers.length?1800+discussion.next*2000:10_000;
    return {vote:discussion.next>=discussion.speakers.length,delay:Math.max(1,nextAt-elapsed)};
}

function scheduleFmkTestDiscussion(session,revision,ms){
    const event=fmkTestDiscussionEvent(session);
    if(!event||ms<=event.delay)return;
    session.botTimer=setTimeout(()=>{
        void enqueue(session,async()=>{
            if(sessions.get(session.channel.id)!==session||session.timerRevision!==revision||session.phase!=='game'||session.stopVoteActive||session.state?.kind!=='fmk'||session.state.step!=='presenting'||Date.now()>=session.deadline)return;
            const discussion=session.state.fmkTestDiscussion;
            if(!discussion||discussion.voted)return;
            if(event.vote){
                discussion.voted=true;
                return runTestBots(session,revision);
            }
            const id=discussion.speakers[discussion.next++];
            if(session.players.has(id)&&session.bots.has(id)){
                await sendArcadeVisual(session,silent({content:'🤖 **'+escapeText(session.bots.get(id).name)+'** : '+escapeText(fmkBotReaction(session,id)),allowedMentions:{parse:[]}})).catch(()=>{});
            }
            if(session.timerRevision===revision&&session.phase==='game'&&!session.stopVoteActive)
                scheduleFmkTestDiscussion(session,revision,session.deadline-Date.now());
        }).catch(error=>recoverSession(session,error));
    },event.delay);
    session.botTimer.unref();
}

function scheduleTestBots(session, revision, ms) {
    const zoom = session.game === 'cavale' && session.phase === 'game' && session.state?.step === 'guess';
    if (zoom && (!session.bots.size || ms < 1000)) return;
    const under=session.game==='undercover'&&session.phase==='game';
    if(session.game==='fmk'&&session.phase==='game'&&session.state?.step==='presenting')return scheduleFmkTestDiscussion(session,revision,ms);
    const delay = Math.min(Math.max(1, ms - 50), under?(session.state.testSpeed==='instant'?80:session.state.testSpeed==='normal'?900:250)+randomInt(under&&session.state.testSpeed==='instant'?100:350):zoom ? 1500 + randomInt(1001) : 900 + randomInt(1101));
    session.botTimer = setTimeout(() => {
        void enqueue(session, async () => {
            if (sessions.get(session.channel.id) !== session || session.timerRevision !== revision || session.phase === 'closed') return;
            if (zoom && (session.stopVoteActive || session.state?.step !== 'guess' || Date.now() >= session.deadline)) return;
            if(['devine','undercover'].includes(session.game) && session.phase==='game' && session.stopVoteActive)return;
            await runTestBots(session, revision);
            // Plusieurs vagues par niveau, sans survivre à un changement de carte, de phase ou à un arrêt.
            if (zoom && sessions.get(session.channel.id) === session && session.timerRevision === revision && session.phase === 'game' && session.state?.step === 'guess' && !session.stopVoteActive) {
                const remaining = session.deadline - Date.now();
                if (remaining > 1800) scheduleTestBots(session, revision, remaining);
            }
        }).catch(error => recoverSession(session, error));
    }, delay);
    session.botTimer.unref();
}

const BOT_REASONS = [
    'Le dossier est solide.',
    'Toute la salle avait déjà deviné.',
    'Ça répond à la question sans vraiment y répondre.',
    'Il fallait trancher.',
    'La carte a gagné au premier regard.',
    'Ce choix fait plus de sens dans ma tête.'
];
const botReason = () => BOT_REASONS[randomInt(BOT_REASONS.length)];



async function runTestBots(session, revision) {
    if(session.game==='fmk'&&session.phase==='game'&&session.state?.step==='presenting'){
        if(session.timerRevision!==revision||session.stopVoteActive||Date.now()>=session.deadline)return;
        for(const id of session.bots.keys()){
            if(session.players.has(id))session.state.fmkContinueVotes.add(id);
        }
        return refreshFmkContinue(session);
    }
    // Une seule édition du suivi FMK par vague de bots, au lieu de deux par bot.
    if (session.game==='fmk'&&session.phase==='game'&&session.state?.step==='socialChoices') {
        if(session.timerRevision!==revision||session.stopVoteActive||Date.now()>=session.state.choiceDeadline)return;
        const state=session.state;
        let changed=false;
        for(const id of shuffled(session.bots.keys())){
            const slot=state.slots.get(id);
            if(!slot||!session.players.has(id))continue;
            if(!slot.locked){slot.order=shuffled(slot.cards).map(card=>card.id);slot.locked=true;changed=true;}
            if(slot.reasons===null){slot.reasons=FMK_LABELS.map(()=>normalizeFmkReason(botReason()));changed=true;}
        }
        if(changed){
            if(socialAllReady(state,session))await finishSocialChoices(session);
            else await renderSocialBoard(session);
        }
        return;
    }
    for (const id of shuffled(session.bots.keys())) {
        if (session.timerRevision !== revision || session.phase === 'closed') break;
        if (session.players.has(id)) await runTestBot(session, id);
    }
}

async function runTestBot(session, id) {
    const interaction = mockInteraction(session, id);
    if (session.phase === 'ballot') {
        const ballot = session.ballot;
        if (!ballot.voters.has(id)) return;
        const option = shuffled(ballot.options)[0];
        if(!option)return;
        return voteBallot(mockInteraction(session, id, [option.value]), session, [ballot.id]);
    }
    if (session.phase === 'pick' && session.roundPlayers.has(id) && !session.answers.has(id)) {
        const cards = shuffled(playCardsFor(session, id)).slice(0, session.holes).map(card => card.id);
        session.drafts.set(id, { cards, page: 0, query: '' });
        return pickInteraction(interaction, session, 'lock', [session.lobbyId, session.round, id]);
    }
    if (session.phase === 'rating') {
        const ratings = RATINGS.filter(([key]) => key !== 'love' || !session.loveUsed.has(id));
        return rateResponse(interaction, session, [session.lobbyId, session.round, session.voteIndex, shuffled(ratings)[0][0]]);
    }
    if (session.phase === 'continue') {
        return sessionInteraction(interaction, session, 'yes', [session.lobbyId]);
    }
    if (session.phase !== 'game' || !session.state) return;
    const state = session.state;
    switch (state.step) {
        case 'guess': {
            if (session.game !== 'cavale' || Date.now() >= session.deadline) return;
            const target = state.cards[state.index];
            if (!target) return;
            const tried = state.botGuesses.get(id) || new Set();
            state.botGuesses.set(id, tried);
            const chance = [6, 10, 16, 24, 35][state.zoom] || 6;
            const guess = randomInt(100) < chance ? target : shuffled(state.catalog.filter(card => !tried.has(card.id) && card.id !== target.id && !matchesCavaleCard(card.name, target, state.names)))[0];
            if (!guess) return;
            tried.add(guess.id);
            await sendArcadeVisual(session,{
                content: '🤖 **' + escapeText(session.bots.get(id).name) + '** propose **' + escapeText(guess.name) + '**.',
                allowedMentions: { parse: [] }
            });
            return cavaleGuess(session, { author: { id }, content: guess.name });
        }
        case 'volunteer':
            // Le testeur choisit le MJ ; le délai choisit au hasard en l'absence de choix.
            if(session.game==='devine'&&session.test)break;
            return devineAction(interaction,session,'volunteer');
        case 'mjReady':
            if(state.mj===id)return devineAction(interaction,session,'secret');
            break;
        case 'waitingMJ':
            if(state.mj===id&&state.pendingQuestion){
                const answer=DevineBots.answerQuestion(state.pendingQuestion.question,state.card,state.botCatalog,state.botQuestionBank);
                return devineAction(interaction,session,'answer',answer);
            }
            break;
        case 'stopVote':
            // En test, ne pas faire voter les bots pour arrêter si le testeur est MJ.
            if(state.mj!==id&&!session.test)return devineAction(interaction,session,'stop');
            break;
        case 'turn':
        case 'finalGuess': {
            if(session.game!=='devine'||Date.now()>=session.deadline)break;
            const final=state.step==='finalGuess',player=state.investigators.get(id);
            if(!player||(final?state.finalGuesses.has(id):state.current!==id))break;
            const attempts=state.botAttempts.get(id)||new Set();
            state.botAttempts.set(id,attempts);
            // Seuls le catalogue public et les réponses publiques alimentent la décision.
            const move=DevineBots.chooseMove(state.botCatalog,state.log,attempts,player.left,randomInt,state.botQuestionBank,final);
            if(move.kind==='question')return devineAction(mockInteraction(session,id,[],{text:move.text}),session,'question');
            if(move.kind==='guess'){
                attempts.add(move.card.id);
                return devineAction(mockInteraction(session,id,[],{text:move.card.name}),session,'guessSubmit');
            }
            // Même en cas d'indices contradictoires, terminer proprement sans lire le secret.
            if(final){
                state.finalGuesses.add(id);
                if([...state.investigators.keys()].every(user=>state.finalGuesses.has(user)))return finishDevine(session,'Personne n’a trouvé pendant la dernière chance.');
                break;
            }
            if(!player.lastPassed)return devineAction(interaction,session,'pass');
            // Toutes les propositions cohérentes ont été tentées : laisser jouer les autres.
            player.lastPassed=false;
            return devinePass(session,false);
        }
        case 'undercoverWords':
        case 'undercoverFinalWord': {
            const final=state.step==='undercoverFinalWord',current=final?state.finalTurnOrder[state.finalWordIndex]:state.order[state.wordIndex];
            if(current!==id||!state.alive.has(id))break;
            const word=undercoverBotWord(session,id);
            if(word)return undercoverWordSubmit(mockInteraction(session,id,[],{word}),session,final);
            // Plus d'indice pertinent inédit : passer en test plutôt qu'inventer un mot.
            if(final){state.finalWordIndex++;return undercoverFinalWordNext(session);}
            state.wordIndex++;return undercoverNextWord(session);
        }
        case 'undercoverVote': {
            if(!state.voters.has(id)||state.votes.has(id))break;
            return submitUndercoverVote(interaction,session,undercoverBotVote(session,id,[...state.alive].filter(target=>target!==id),true));
        }
        case 'undercoverFinal': {
            if(!state.finalVoters.has(id)||state.finalVotes.has(id))break;
            const target=undercoverBotVote(session,id,state.finalCandidates,false);
            if(target)return undercoverAction(mockInteraction(session,id,[target]),session,'undercoverFinalVote');
            break;
        }


        case 'socialChoices': {
            const slot = state.slots.get(id);
            if (!slot || slot.locked) break;
            slot.order = shuffled(slot.cards).map(card => card.id);
            await socialAction(interaction, session, 'socialLock');
            if (state.kind === 'fmk') {
                const fields = Object.fromEntries(FMK_LABELS.map((_, i) => ['why' + i, botReason()]));
                await socialAction(mockInteraction(session, id, [], fields), session, 'fmkReasons');
            }
            break;
        }
        case 'presenting':
            if (state.kind === 'classement') {
                if (state.presenter === id) {
                    await sendArcadeVisual(session,{
                        content: '🤖 **' + escapeText(session.bots.get(id).name) + '** : ' + botReason(),
                        allowedMentions: { parse: [] }
                    });
                } else if (state.presenter) {
                    await rankVoteInteraction(interaction, session, [session.lobbyId, state.presenter, randomInt(2) ? 'agree' : 'disagree']);
                }
            }
            break;
    }
}

// Galerie Epsys : les générateurs réels travaillent sur un état fictif isolé.
const PLAY_CANVAS_VIEWS315={
    vitrine:[['pick','Pendant · Phrase à compléter'],['deck','Privé · Deck'],['draft','Privé · Choix de la réponse'],['rating','Pendant · Vote anonyme'],['round','Après · Résultats de manche'],['podium','Après · Podium final'],['standings','Après · Classement complet']],
    cavale:[['zoom0','Pendant · Indice 1/5'],['zoom2','Pendant · Indice 3/5'],['zoom4','Pendant · Indice 5/5'],['reveal','Après · Carte trouvée'],['miss','Après · Carte non trouvée'],['podium','Après · Podium final']],
    undercover:[['intro','Avant · Distribution des cartes'],['private','Privé · Carte secrète'],['words','Pendant · Indices'],['vote','Pendant · Vote d’élimination'],['archive','Pendant · Récapitulatif des mots'],['history','Privé · Historique des indices'],['elimination','Après · Élimination'],['finalword','Pendant · Derniers mots'],['finalvote','Pendant · Vote final'],['civil','Après · Victoire des civil.e.s'],['undercover','Après · Victoire des Undercover']],
    devine:[['volunteers','Avant · Choix du MJ'],['mj','Avant · MJ désigné.e'],['secret','Privé · Carte secrète du MJ'],['questions','Pendant · Tour de questions'],['answer','Pendant · Réponse du MJ'],['last','Pendant · Dernière chance'],['history','Privé · Historique'],['win','Après · Carte trouvée'],['lose','Après · Carte révélée']],
    classement:[['choice','Pendant · Tirage commun'],['private','Privé · Mon classement'],['present','Pendant · Présentation et votes'],['victory','Après · Victoire'],['recap','Après · Récapitulatif global'],['individual','Après · Classements individuels']],
    fmk:[['choice','Pendant · Tirage commun'],['private','Privé · Choix en cours'],['locked','Privé · Choix verrouillés'],['present','Pendant · Présentation des choix'],['round','Après · Scores de manche'],['scoreDetail','Après · Détail individuel'],['final','Après · Récapitulatif final'],['personal','Après · Mes stats de session'],['podium','Après · Podium final']]
};
function playCanvasViews315(game){
    return [['lobby','Avant · Inscriptions'],['rules','Avant · Règles du jeu'],...(PLAY_CANVAS_VIEWS315[game]||[]),['running','Pendant · Partie en cours'],['continue','Après · Rejouer une session']];
}
function playCanvasFixture315(channel,game){
    const ids=['preview-moka','preview-pixel','preview-biscotte','preview-cookie'];
    const people=new Map(ids.map((id,i)=>[id,{id,name:['Moka','Pixel','Biscotte','Cookie'][i]}]));
    const now=Date.now(),catalog=getPlayCatalog().filter(c=>c?.id&&c?.name),characters=catalog.filter(c=>c.category==='Personnages'&&!c.isHolo&&c.rarity!=='Full Art'),items=catalog.filter(c=>c.category==='Items'&&!c.isHolo&&c.rarity!=='Full Art');
    const cards=(characters.length>=4?characters:catalog).slice(0,8),picked=cards.slice(0,4);
    const captures=[];
    // Aucun appel Discord réel depuis les fonctions de rendu qui écrivent normalement dans un salon.
    const capture=async payload=>{if(payload.files?.length)ArcadeVisuals.assertComplete(payload);captures.push(payload);return {id:'canvas-preview',attachments:new Map(),delete:async()=>{},edit:async p=>capture(p)};};
    const fakeChannel={id:'canvas-preview',client:{user:channel.client.user},send:capture,messages:{edit:async(id,p)=>capture(p)}};
    const session={canvasPreview:true,channel:fakeChannel,host:ids[0],game,test:false,scheduled:true,sunday:false,allowLate:game!=='undercover',invited:null,
        phase:'lobby',people,players:new Map(people),bots:new Map(people),pending:new Map(),optedOut:new Set(),scores:new Map(ids.map((id,i)=>[id,150-i*35])),
        lobbyId:1,runId:'canvas-preview',round:2,deadline:now+60_000,lobbyOpenedAt:now,lobbyHardDeadline:now+600_000,signupDeadline:now+600_000,publicCutoffAt:now+600_000,
        startRound:1,board:null,results:new Map(),continuing:new Set([ids[0],ids[1]]),leaving:new Set([ids[2]]),participants315:new Set(ids),
        answers:new Map(),roundPlayers:new Set(ids),bmcDecks:new Map(ids.map(id=>[id,{Personnages:characters.slice(0,8),Items:items.slice(0,8)}])),best:[],
        state:{revision:1,step:'',startedAt:now-420_000,finishedAt:now}};
    return {session,ids,cards,picked,catalog,captures,now};
}
function previewImage315(game,title,description,image,name='apercu.jpg',components=[]){
    const page=embed(title,gameColor(game));
    if(description)page.setDescription(description);
    if(image&&!Buffer.isBuffer(image))throw Error('Aperçu Canvas : fichier invalide');
    if(image)page.setImage('attachment://'+name);
    return {embeds:[page],files:image?[new AttachmentBuilder(image,{name})]:[],components};
}
async function renderPlayCanvas315(channel,game,view){
    const {session:s,ids,cards,picked,catalog,captures,now}=playCanvasFixture315(channel,game),st=s.state;
    const [a,b,c,d]=ids;
    const rendered=()=>{const p=captures.slice().reverse().find(x=>x?.embeds?.length);if(!p)throw Error('Aucun embed généré.');return p;};
    const image=(title,desc,art,name,components)=>previewImage315(game,title,desc,art,name,components);
    // Données fictives uniquement : même barème et même rendu que les gains publics.
    const demoRewards=(entries,winners=[],mj=null,mjWon=false)=>{
        const records=new Map();
        for(const id of ids){
            const rank=entries?.find(e=>(e.user??e.id)===id)?.rank;
            const tier=id===mj?(mjWon?ARCADE_MJ_WIN315:ARCADE_MJ315):
                ARCADE_PODIUM_GAMES.has(game)?ARCADE_PODIUM_REWARDS.find(t=>t.rank===rank)||ARCADE_PARTICIPATION_REWARD315:
                winners.includes(id)?ARCADE_WIN_REWARD315:game==='undercover'?ARCADE_UNDER_PART315:ARCADE_PARTICIPATION_REWARD315;
            records.set(id,tier);
        }
        s.qolRewards=new Map([[s.lobbyId,records]]);
    };
    const rewardImage=async(title,desc,art,name,components)=>{
        const payload=image(title,desc,await arcadeRewardArt315(s,art),name,components);
        arcadeRewardField315(s,payload.embeds[0]);return payload;
    };
    if(view==='lobby')return lobbyVisual315(s,lobbyPayload(s));
    if(view==='rules')return {embeds:[arcadeRulesEmbed(game)]};
    if(view==='running'){s.phase='game';s.lobby={id:'canvas-preview'};await updateLobby(s);return rendered();}
    if(view==='continue'){s.phase='continue';return continuePayload(s);}
    if(picked.length<4)throw Error('Catalogue Arcade indisponible : quatre cartes sont nécessaires pour cet aperçu.');
    s.phase='game';
    const standings=ranked(ids.map((user,i)=>({user,score:150-i*35})));
    const publicControls=(...buttons)=>[row(...buttons)];
    const ctrl=(op,label,style=ButtonStyle.Primary,emoji)=>gameButton(s,op,label,style,'',emoji);
    if(game==='vitrine'){
        s.prompt=PROMPTS.find(p=>BMC_PROMPT_DECKS.get(p)?.deck==='Personnages')||PROMPTS[0];
        s.bmcRoundCategory='Personnages';s.holes=(s.prompt.match(/〔…〕/g)||[]).length||1;
        const hand=bmcCardsForPrompt(s,a);if(hand.length<s.holes)throw Error('Deck de démonstration incomplet.');
        const entries=ranked(ids.map((user,i)=>({user,score:150-i*35,cards:Array.from({length:s.holes},(_,j)=>hand[(i+j)%hand.length]),prompt:s.prompt,votes:new Map([[b,50]])})));
        s.answers=new Map([[a,entries[0]],[b,entries[1]]]);s.entries=entries;s.voteIndex=0;s.best=[entries[0]];
        if(view==='pick')return pickPayload(s);
        if(view==='deck')return bmcDeckPayload(s,a);
        if(view==='draft')return draftPayload(s,a,{cards:[],page:0,query:''});
        if(view==='rating'){await showRating(s);return rendered();}
        if(view==='round'){await sendBmcRoundResults(s,entries,'La prochaine manche commence bientôt.');return rendered();}
        if(view==='podium'){demoRewards(entries);await sendResult(s,'🏆 Blanc Manger Caca · Podium',entries.slice(0,3),{podium:true,best:s.best,standings:entries});return rendered();}
        if(view==='standings'){s.results.set(1,{entries,best:s.best});return standingsPayload(s,1,0);}
    }
    if(game==='cavale'){
        const roundCards=Array.from({length:8},(_,i)=>cards[i%cards.length]);
        const records=roundCards.map((card,i)=>({card,winner:i===7?null:ids[i%3],elapsed:9000+i*4200,zoom:i%5,skipped:false}));
        s.scores=new Map([[a,3],[b,2],[c,2],[d,0]]);
        Object.assign(st,{cards:roundCards,records,index:1,zoom:0,step:'guess',roundStarted:now-25_000,lateJoined:[]});
        if(view.startsWith('zoom')){
            st.zoom=Number(view.slice(4));st.image=await loadArcadeCardProxy(roundCards[1],700);
            if(!st.image)throw Error('Proxy de la carte indisponible.');
            await cavaleZoom(s);return rendered();
        }
        if(view==='reveal'||view==='miss'){
            const record=view==='reveal'?records[1]:{...records[1],winner:null,elapsed:150000,zoom:4};
            return image('🔍 Cartes Zoom · Carte révélée',record.winner?'🎉 '+playerRef(s,record.winner)+' **remporte la carte !**':'⌛ Personne n’a trouvé la carte.',await cavaleRevealCanvas(s,record,2,8),'zoom-reveal.jpg');
        }
        if(view==='podium'){
            const all=ranked([...s.scores].map(([user,score])=>({user,score})));demoRewards(all);const entries=all.filter(e=>e.rank<=3);
            return rewardImage('🔍 Cartes Zoom • Podium','7 cartes trouvées sur 8.',await cavaleFinalCanvas(s,entries,records),'zoom-podium.jpg');
        }
    }
    if(game==='undercover'){
        Object.assign(st,{round:2,rotationOrder:ids,order:ids,wordIndex:2,undercoverCount:1,
            cards:new Map([[a,picked[0]],[b,picked[0]],[c,picked[1]],[d,picked[0]]]),teamCards:{civil:picked[0],undercover:picked[1]},
            roles:new Map([[a,'civil'],[b,'civil'],[c,'undercover'],[d,'civil']]),alive:new Set(ids),eliminated:[],privateCanvases:new Map(),
            roundWords:new Map([[a,'Mystère'],[b,'Lumière']]),history:[{id:a,round:1,word:'Ancien'},{id:b,round:1,word:'Objet'},{id:a,round:2,word:'Mystère'},{id:b,round:2,word:'Lumière'}],
            finalWords:new Map([[a,'Secret']]),finalTurnOrder:[a,c],finalWordIndex:1,finalCandidates:[a,c],voters:new Set(ids),votes:new Map([[a,c],[b,c]]),finalVoters:new Set([b,d]),finalVotes:new Map([[b,c]])});
        if(view==='intro'){st.step='undercoverIntro';await undercoverBoard(s,'**La partie commence !** Consulte ta carte privée sans révéler son nom.',[],[],'🎮 Undercover · Distribution',[],'','',await undercoverIntroCanvas(s));return rendered();}
        if(view==='private')return image('🃏 Ta carte · Undercover','Garde cette carte pour toi. Ton rôle reste secret.',await undercoverPrivateCardCanvas(s,a),'carte-undercover.jpg');
        if(view==='history')return undercoverHistoryPayload(s);
        if(view==='words'||view==='archive'||view==='vote'||view==='finalword'||view==='finalvote'){
            const steps={words:'undercoverWords',archive:'undercoverWords',vote:'undercoverVote',finalword:'undercoverFinalWord',finalvote:'undercoverFinal'};
            st.step=steps[view];
            if(view.startsWith('final')){st.alive=new Set([a,c]);st.eliminated=[b,d];}
            const voting=view==='vote'||view==='finalvote',text=voting?'Vote pour éliminer une personne suspectée ou continuer.':'Donne un mot inédit lié à ta carte, sans en révéler le nom.';
            const controls=view==='archive'?[]:voting?publicControls(ctrl('undercoverVote','Voter',ButtonStyle.Primary,'🗳️')):publicControls(ctrl('undercoverWord','Donner un indice',ButtonStyle.Primary,'💬'));
            const fields=voting?[{name:'📥 Votes reçus',value:progressBar(2,4,14)+' **2/4**'}]:[];
            await undercoverBoard(s,view==='archive'?'Les propositions de cette manche sont terminées.':text,controls,[],'🕵️ Undercover · '+(voting?'Vote':'Manche 2'),fields,'','',null,{archive:view==='archive'});return rendered();
        }
        if(view==='elimination'){st.alive.delete(b);st.eliminated=[b];st.step='undercoverResult';await undercoverBoard(s,'**Pixel** est éliminé.e.',[],[],'🕵️ Undercover · Élimination',[],'','',await undercoverEliminationCanvas(s,b,3,4),{separateResult:true});return rendered();}
        if(view==='civil'||view==='undercover'){st.alive=new Set(view==='civil'?[a,d]:[c]);st.eliminated=ids.filter(id=>!st.alive.has(id));demoRewards(null,ids.filter(id=>st.roles.get(id)===view));return rewardImage('🏆 Undercover · Fin de la partie',view==='civil'?'Victoire des civil.e.s !':'Victoire des Undercover !',await undercoverFinalCanvas(s,view),'undercover-podium.jpg');}
    }
    if(game==='devine'){
        Object.assign(st,{step:'question',mj:a,card:picked[0],volunteers:new Set([a,b]),questionLimit:5,current:b,investigators:new Map([[b,{left:3}],[c,{left:4}],[d,{left:5}]]),
            log:[{asker:b,question:'Est-ce un personnage ?',answer:'Oui'},{asker:c,question:'Est-ce une carte rare ?',answer:'Non'}],questionsAsked:2,proposals:1,wrongProposals:1});
        if(view==='volunteers'){st.step='volunteer';await renderDevineVolunteers(s);return rendered();}
        if(view==='mj'){await gameBoard(s,playerRef(s,a)+' est tiré.e au sort comme **Maître.sse du Jeu** !\nClique ci-dessous pour découvrir la carte secrète, en changer si nécessaire, puis confirmer.',publicControls(ctrl('secret','Ouvrir la carte secrète',ButtonStyle.Primary,'🗝️')),null,[],'🎯 Devine-carte · MJ désigné.e');return rendered();}
        if(view==='secret')return devinePrivatePayload(s,'🗝️ Ta carte secrète','Change de carte autant de fois que nécessaire, puis confirme pour lancer la partie.',devineSecretControls315(s));
        if(view==='history')return {embeds:[embed('📜 Historique des questions',gameColor(game)).setDescription(devineHistory(s).join('\n\n'))]};
        if(['questions','answer','last'].includes(view)){
            const status=view==='answer'?'**Question :** Est-ce un personnage ?\nLe MJ doit répondre.':view==='last'?'⏳ Dernière chance : propose une carte !':playerRef(s,b)+' : à toi de poser une question ou de proposer une carte.';
            const controls=view==='answer'?publicControls(ctrl('answer','Oui',ButtonStyle.Success,'✅'),ctrl('answer','Non',ButtonStyle.Danger,'❌')):publicControls(ctrl('ask','Poser Question',ButtonStyle.Primary,'❓'),ctrl('guess','Proposer Carte',ButtonStyle.Success,'🎯'),ctrl('pass','Passer',ButtonStyle.Secondary,'⏩'));
            await devineBoard(s,status,controls);return rendered();
        }
        if(view==='win'||view==='lose'){demoRewards(null,view==='win'?[b]:[],a,view==='lose');return rewardImage('🎯 Devine-carte · '+(view==='win'?'Carte trouvée !':'Carte révélée'),view==='win'?'**Pixel** a deviné la carte secrète.':'Personne n’a trouvé la carte.',await devineVictoryCanvas(s,view==='win'?b:null),'devine-resultat.jpg');}
    }
    if(game==='classement'||game==='fmk'){
        const fmk=game==='fmk',shared=picked.slice(0,fmk?3:4);
        const slots=new Map(ids.map((id,i)=>[id,{cards:shared,order:shared.map((_,j)=>shared[(j+(i===3?1:0))%shared.length].id),locked:true,reasons:['Un choix évident !','Très bon choix pour le groupe.','Il fallait bien choisir.']}]));
        Object.assign(st,{kind:game,step:'socialChoice',members:ids,slots,prompt:'Du plus au moins drôle.',rankingCategory:'Personnages',choiceDeadline:now+120_000,fmkRound:2});
        const slot=slots.get(a);
        if(view==='choice'){slots.get(d).locked=false;slots.get(d).order=[];const png=await drawVoteCards(shared,{header:fmk?'FUCK • MARRY • KILL — 2/3':'TIRAGE · PERSONNAGES',subtitle:fmk?'':st.prompt,ranking315:!fmk,cardW:fmk?212:190,accent:fmk?'#ec4899':'#1abc9c',numbered:false});await renderSocialBoard(s,new AttachmentBuilder(png,{name:fmk?'tirage.png':'tirage-commun.png'}));return rendered();}
        if(view==='private'){slot.locked=false;slot.order=slot.order.slice(0,1);return fmk?fmkSelectionPayload(s,slot):socialPanel(s,slot);}
        if(view==='locked'){slot.reasons=null;return fmkSelectionPayload(s,slot);}
        if(view==='present'){
            if(fmk){
                Object.assign(st,{presentIndex:1,presenters:ids,presenter:a});
                const view=await buildFmkView315(s,a,slot);
                return {embeds:[view.page],files:view.files,components:fmkContinueComponents(s)};
            }
            const art=await drawVoteCards(slot.order.map(id=>shared.find(c=>c.id===id)),{header:'TIRAGE · PERSONNAGES',subtitle:st.prompt,ranking315:true,player315:s.people.get(a),cardW:220,numbered:true,accent:'#1abc9c'});
            return image('📋 Classement impossible · Présentation','**Moka** présente ses choix.',art,'presentation.png',publicControls(ctrl('agree','D’accord (+50)',ButtonStyle.Success,'👍'),ctrl('disagree','Pas d’accord (-50)',ButtonStyle.Danger,'👎')));
        }
        if(!fmk){
            const recap={prompt:st.prompt,cards:shared,slots,presentationOrder:ids,standings};
            demoRewards(standings);
            if(view==='victory')return rewardImage('🏆 Classement impossible · Victoire','Moka remporte la partie !',await rankingVictoryCanvas(s,[a],new Map([[b,a],[c,a],[d,b]])),'classement-victoire.jpg');
            s.rankingRecaps=new Map([[1,recap]]);
            if(view==='recap'||view==='individual')return classementRecapPayload(s,1,view==='recap'?0:1);
        }else{
            const entries=rankFmkScores(computeFmkScores(slots)),rounds=[1,2,3].map(round=>({round,entries,people:s.people,slots}));
            const final={round:0,entries:fmkCumulative(rounds),history:rounds,people:s.people,slots};
            s.fmkScoreResults=new Map([[1,new Map([[0,final],...rounds.map(r=>[r.round,r])])]]);
            if(view==='round'||view==='scoreDetail')return fmkScorePayload(s,1,rounds[1],a,0,view==='scoreDetail');
            if(view==='final'||view==='personal')return fmkScorePayload(s,1,{...final,personal:view==='personal'},a,0,view==='personal');
            if(view==='podium'){demoRewards(final.entries);return rewardImage('🏆 FMK · Podium final','Classement cumulé des trois manches.',await bmcFinalPodiumCanvas(s,final.entries.filter(e=>e.rank&&e.rank<=3).map(e=>({user:e.id,rank:e.rank,score:e.total})),{fmk:true}),'fmk-podium.png');}
        }
    }
    throw Error('Aperçu non disponible.');
}
async function playCanvasGallery315(channel,rawGame,rawView){
    const game=Object.hasOwn(GUIDES,rawGame)?rawGame:'vitrine',views=playCanvasViews315(game);
    const view=views.some(([key])=>key===rawView)?rawView:'lobby';
    const gameMenu=row(new StringSelectMenuBuilder().setCustomId('play:canvasgallery:game').setPlaceholder('Choisir un mini-jeu').addOptions(Object.entries(GUIDES).map(([id,[label,,emoji]])=>({label,value:id,emoji,default:id===game}))));
    const viewMenu=row(new StringSelectMenuBuilder().setCustomId('play:canvasgallery:view:'+game).setPlaceholder('Choisir un embed à prévisualiser').addOptions(views.map(([key,label])=>({label,value:key,default:key===view}))));
    let payload;
    try{payload=await renderPlayCanvas315(channel,game,view);}
    catch(error){console.warn('[PLAY] Galerie '+game+'/'+view+' :',error?.message||error);payload={embeds:[embed('⚠️ Aperçu indisponible',gameColor(game)).setDescription(cut(String(error?.message||error),300))],files:[],components:[]};}
    // Aucun composant issu d'une partie ne conserve son identifiant ou son action.
    const originalRows=(payload.components||[]).slice(0,3).map((r,i)=>{
        const data=typeof r.toJSON==='function'?r.toJSON():r;
        return {...data,components:(data.components||[]).map((c,j)=>{
            if(c.style===ButtonStyle.Link)return {...c,disabled:true};
            return {...c,custom_id:'play:canvasdisabled:'+i+':'+j,disabled:true};
        })};
    }).filter(r=>r.components.length);
    return ArcadeVisuals.embeddedPayload({content:'🧪 **Galerie RegaDex Arcade** · '+GUIDES[game][0]+' · '+views.find(([key])=>key===view)[1]+'\nDonnées fictives • Contrôles de jeu désactivés.',embeds:payload.embeds||[],files:payload.files||[],
        components:[gameMenu,viewMenu,...originalRows],allowedMentions:{parse:[],users:[],roles:[],repliedUser:false}});
}

function dashboardArcadeSettings315(){
 const today=localDateKey(localParisParts()),max=ArcadeAdmin315.addDays(today,90);
 const options=["vitrine","cavale","undercover","devine","classement","fmk","vote"];
 const overrides=Object.entries(ArcadeAdmin315.cleanOverrides(scheduleState.overrides315,GUIDES,today)).filter(([date])=>date<=max).map(([date,record])=>[date,options.indexOf(record.game)+1]).filter(x=>x[1]>0);
 return {today,max,overrides,ready:playReady};
}
async function dashboardArcadeSet315(date,expected,value){
 const options=["vitrine","cavale","undercover","devine","classement","fmk","vote"];
 if(!Number.isSafeInteger(expected)||expected<0||expected>options.length||!Number.isSafeInteger(value)||value<0||value>options.length||!canChangeSpecial315(date))return {state:'rejected',result:'invalid'};
 const actual=specialFor315(date),current=actual?options.indexOf(actual.game)+1:0;
 if(current!==expected)return {state:'rejected',result:'conflict'};
 if(current===value)return {state:'rejected',result:'invalid'};
 try{const saved=await saveSpecial315(date,value?{game:options[value-1],endMinute:ArcadeAdmin315.SPECIAL_END_MINUTE}:null);return saved?{state:'success',result:'config_saved'}:{state:'uncertain',result:'save_failed'};}
 catch{return {state:'uncertain',result:'unknown'};}
}
function dashboardArcadeStats315(uid){
 if(!playReady)return null;
 const games=['vitrine','cavale','classement','fmk','devine','undercover'];
 const stats=games.map(()=>[0,0]);
 const list=scheduleState.history315?.[uid];
 if(Array.isArray(list))for(const record of list.slice(0,30)){const index=games.indexOf(record?.game);if(index<0)continue;stats[index][0]++;if(record.rank===1)stats[index][1]++;}
 return stats;
}
module.exports = { renderPlayCanvas315,playCanvasViews315,dashboardArcadeStats315,dashboardArcadeSettings315,dashboardArcadeSet315,prepareArcadeShutdown315,handlePlayMessage, handlePlayInteraction, startPlayScheduler,playNotificationPanel,arcadeCalendarEmbed315,arcadeHubData315,setArcadeHubPreference315,arcadeTextMalusSuspended315 };
