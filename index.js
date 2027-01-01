require('dotenv').config();
const {closePersonalMenu}=require('./qol.js');
const { deployedCommit, updateIdentity } = require('./deployment-commit.js');
const perf315=require('./performance315.js');
const perfPanel315=require('./perf-dashboard.js');
const { startDashboardSync,readRouletteCounters,sumRouletteCounter } = require('./dashboard-sync.js');
const { GUILD_ID: dashboardGuildId, restoreCommunity, recordCommunityMessage, buildCommunitySnapshot, attachCommunityGames } = require('./dashboard-community.js');
let dashboardCommunity = restoreCommunity(null);
let dashboardVoiceSample = null;
let stopDashboardSync = () => {};
let dashboardMembersReady = false;
const { validateBackup, computeBackupChecksum } = require('./backup-validator.js');
const { acquireInstanceGuard } = require('./instance-guard.js');
const {createLocalSnapshot,chooseSnapshot,sequence}=require('./local-snapshot.js');
const localSnapshot315=createLocalSnapshot(process.env.CACABOT_STATE_DIR);
let snapshotSequence315=0;

let topData = { messages: {} };
let birthdayData = { birthdays: {}, channels: {} };
let dailyData = {};
let dashboardBotActivity={date:'',today:{},total:{}};
function restoreDashboardBots(raw){
    const clean=o=>Object.fromEntries(Object.entries(o&&typeof o==='object'&&!Array.isArray(o)?o:{}).filter(([id,v])=>/^\d{17,20}$/.test(id)&&Number.isSafeInteger(v)&&v>=0&&v<=1000000000).slice(0,1000));
    return {date:typeof raw?.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.date)?raw.date:'',today:clean(raw?.today),total:clean(raw?.total)};
}
let weeklyData = {};
let monthlyData = {};
let youtubeWatchData = {};
let reactionRolesData = {}; // messageId -> { channelId, roles: { emojiKey: roleId } }
let dashboardConfirmedPlans315=null;
let motusData = { dateKey: 0, mot: '', termine: false, vainqueurId: null, tentatives: {}, messageId: null };
let motusStats = {}; // userId -> { victoires: number, parties: number }
let rebusStats = {};
let rebusLastDateKey = 0;
let rebusSessionData = null;
let penduData = { dateKey: 0, mot: '', lettresTrouvees: [], lettresFausses: [], erreursCollectives: 0, expireAt: 0, termine: false, vainqueurId: null, tentativesJoueurs: {}, compteurMessages: 0, messageId: null };
let penduStats = {};

// Intention de publication Pendu, indépendante de la session active.
// Elle est enregistrée avant l'envoi du message Discord.
let penduPublicationPending = null;

let twitchLiveEnCours = false;
const {restoreWebhookAuthors,repairQuotes}=require('./quote-authors.js');
let quotesData = []; // [{ id, texte, authorId, authorName, addedById, timestamp, channelId }]
let welcomeData = { channelId: null, actif: true };
let warnsData = {}; // userId -> [{ id, reason, modoId, modoTag, timestamp, expiredNotified }]
let destitutionVotesData = {}; // messageId -> { targetId, targetTag, authorId, channelId, raison, pour: [], contre: [], endsAt, cloture }
let dernierCommitSha = null;
let dernierDeploiementDashboard = null;
let dernierMessageDashboard = null;

const dashboardNotice = '🌐 **Dashboard Cacabot mis à jour**\nLa nouvelle version du site est disponible. Vous pouvez actualiser la page.\nhttps://cacabot.sasha-d-dasilva.workers.dev';
async function sendDashboardNotice(channel, previousId) {
    const sent = await channel.send({content: dashboardNotice, allowedMentions: {parse: []}});
    try {
        const isNotice = m => m.author.id === sent.author.id && m.id !== sent.id &&
            m.content.replace(/\/$/, '') === dashboardNotice;
        const previous = previousId
            ? await channel.messages.fetch({message: previousId, force: true}).catch(() => null)
            : null;
        const older = previous && isNotice(previous) ? [previous] :
            [...(await channel.messages.fetch({before: sent.id, limit: 100})).values()].filter(isNotice);
        for (const message of older) {
            const content = message.content.split('\n').map(line => '-# ' + line).join('\n');
            await message.edit({content, allowedMentions: {parse: []}})
                .catch(() => console.warn('[DASHBOARD] Ancienne annonce non modifiable.', message.id));
        }
    } catch {
        console.warn('[DASHBOARD] Historique des annonces indisponible.');
    }
    return sent.id;
}
let numeroBuild = 0;
let battlePassData = {};
let tcgData = { users: {}, notifs: {}, activeTrades: {} };
let donneesChargees = false;

function getVersionString() {
    if (numeroBuild <= 0) return '3.010';
    return `3.${String(numeroBuild).padStart(3, '0')}`;
}
const suggestionsData = new Map();

const BACKUP_CHANNEL_ID = '1556005171744604161';

async function loadAll() {
    try {
        const channel = await client.channels.fetch(BACKUP_CHANNEL_ID).catch(() => null);
        let jsonRecord = null;
        if(localSnapshot315 && !channel)throw Error('Salon de sauvegarde inaccessible : impossible de vérifier la fraîcheur du snapshot local.');

        // 1. Rechercher les sauvegardes dans les 100 derniers
        // messages du salon, même si d'autres messages
        // ont été publiés après la dernière sauvegarde.
        if (channel) {
            const backupMessages = [];
            let avantMessageId = null;
            let messagesExamines = 0;
            const MAX_MESSAGES_BACKUP = 1000;

            while (messagesExamines < MAX_MESSAGES_BACKUP) {
                let messages;

                try {
                    messages = await channel.messages.fetch({
                        limit: 100,
                        ...(avantMessageId
                            ? { before: avantMessageId }
                            : {})
                    });
                } catch (err) {
                    console.error(
                        '❌ Impossible de poursuivre la recherche des sauvegardes :',
                        err
                    );
                    if(!backupMessages.length && localSnapshot315)throw err;
                    break;
                }

                if (!messages.size) break;

                messagesExamines += messages.size;

                const lot = [...messages.values()];

                backupMessages.push(
                    ...lot.filter(m =>
                        m.author?.id === client.user?.id &&
                        m.attachments.some(
                            attachment =>
                                attachment.name === 'cacabot_backup.json'
                        )
                    )
                );

                // Discord renvoie les messages les plus récents en premier.
                avantMessageId = lot[lot.length - 1].id;

                if (messages.size < 100) break;
            }

            console.log(
                `💾 ${backupMessages.length} sauvegarde(s) trouvée(s) ` +
                `parmi ${messagesExamines} messages Discord.`
            );

            // Essayer les sauvegardes de la plus récente
            // à la plus ancienne si l'une est corrompue.
            for (const backupMsg of backupMessages) {
                const attachment = backupMsg.attachments.find(
                    a => a.name === 'cacabot_backup.json'
                );

                if (!attachment) continue;

                try {
                    // A temporary CDN failure is not proof of corruption.
                    // Never overwrite newer data with an older snapshot for that reason.
                    let raw, lastError;
                    for (let attempt=0;attempt<3;attempt++) {
                        try {
                            const res = await fetch(attachment.url,{signal:AbortSignal.timeout(20000)});
                            if (!res.ok) throw Error('Téléchargement HTTP '+res.status);
                            raw = await res.text();
                            break;
                        } catch(error) {
                            lastError=error;
                            if(attempt<2)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
                        }
                    }
                    if(raw===undefined) {
                        const error=new Error('Sauvegarde récente inaccessible : restauration ancienne interdite.',{cause:lastError});
                        error.backupTransportFailure=true;
                        throw error;
                    }
                    let parsed;try{parsed=JSON.parse(raw);}catch{perf315.technical.backup('discord','failed',Buffer.byteLength(raw,'utf8'),null,'invalid',backupMsg.createdTimestamp);throw Error('JSON de sauvegarde invalide.');}

                    const validation = validateBackup(parsed);
                    if (!validation.valid) {
                        perf315.technical.backup('discord','failed',Buffer.byteLength(raw,'utf8'),sequence(parsed)||null,'invalid',backupMsg.createdTimestamp);
                        throw new Error(
                            'Structure de sauvegarde invalide : ' + validation.reason
                        );
                    }

                    jsonRecord = parsed;
                    perf315.technical.backup('discord','success',Buffer.byteLength(raw,'utf8'),sequence(parsed)||null,parsed.integrity?'verified':'legacy',backupMsg.createdTimestamp);

                    console.log(
                        '✅ Données chargées depuis le salon de backup Discord !'
                    );

                    break;
                } catch (err) {
                    if(err.backupTransportFailure)throw err;
                    console.error(
                        `⚠️ Sauvegarde Discord ${backupMsg.id} inutilisable :`,
                        err
                    );
                }
            }
        }

        // Compare uniquement des copies validées, sans retour vers un état plus ancien.
        if(localSnapshot315){
            let local;try{local=await localSnapshot315.read();}catch(e){perf315.technical.backup('local','failed',null,null,'unknown');throw e;}
            const meta=localSnapshot315.metadata();if(local&&meta)perf315.technical.backup('local','success',meta.bytes,meta.sequence,'verified',meta.at);
            jsonRecord=chooseSnapshot(jsonRecord,local);
        }
        snapshotSequence315=sequence(jsonRecord);

        if (!jsonRecord) {
            console.error(
                '🚨 Aucune sauvegarde Cacabot valide trouvée !'
            );

            console.error(
                '🚨 Chargement des données annulé pour éviter ' +
                'de remplacer les sauvegardes existantes ' +
                'par des données vides.'
            );

            // Ne jamais autoriser les sauvegardes tant
            // qu'aucune sauvegarde valide n'a été chargée.
            donneesChargees = false;

            // Arrêter le bot plutôt que démarrer avec
            // des inventaires, statistiques et points vides.
            throw new Error(
                'DÉMARRAGE ANNULÉ : aucune sauvegarde valide disponible.'
            );
        }

        // Mise à jour en place pour conserver les références mémoire de tous les modules
        topData.messages = jsonRecord.messages ?? {};
        birthdayData.birthdays = jsonRecord.birthdays ?? {};
        birthdayData.channels = jsonRecord.birthdayChannels ?? {};
        birthdayData.lastAnnouncements = jsonRecord.birthdayLastAnnouncements ?? {};
        birthdayData.boosterRewards = jsonRecord.birthdayBoosterRewards ?? {};
        
        Object.assign(dailyData, jsonRecord.daily ?? {});
        dashboardBotActivity=restoreDashboardBots(jsonRecord.dashboardBotActivity);
        dashboardCommunity=restoreCommunity(jsonRecord.dashboardCommunity);
        dashboardVoiceSample=null;
        Object.assign(weeklyData, jsonRecord.weekly ?? {});
        Object.assign(monthlyData, jsonRecord.monthly ?? {});
        youtubeWatchData = jsonRecord.youtubeWatch ?? {};
        reactionRolesData = jsonRecord.reactionRoles ?? {};
        motusData = jsonRecord.motusData ?? { dateKey: 0, mot: '', termine: false, vainqueurId: null, tentatives: {}, messageId: null };
        motusStats = jsonRecord.motusStats ?? {};
        rebusStats = jsonRecord.rebusStats ?? {};
        rebusLastDateKey = jsonRecord.rebusLastDateKey ?? 0;
        rebusSessionData = jsonRecord.rebusSessionData ?? null;
        penduData = jsonRecord.penduData ?? { dateKey: 0, mot: '', lettresTrouvees: [], lettresFausses: [], erreursCollectives: 0, expireAt: 0, termine: false, vainqueurId: null, tentativesJoueurs: {}, compteurMessages: 0, messageId: null };
        penduStats = jsonRecord.penduStats ?? {};

        penduPublicationPending =
            jsonRecord.penduPublicationPending &&
            typeof jsonRecord.penduPublicationPending === 'object' &&
            !Array.isArray(jsonRecord.penduPublicationPending)
                ? jsonRecord.penduPublicationPending
                : null;

        avertissementsRedemarrageMinijeux =
            jsonRecord.avertissementsRedemarrageMinijeux &&
            typeof jsonRecord.avertissementsRedemarrageMinijeux === 'object' &&
            !Array.isArray(jsonRecord.avertissementsRedemarrageMinijeux)
                ? { ...jsonRecord.avertissementsRedemarrageMinijeux }
                : {};

        quotesData = jsonRecord.quotes ?? [];
        client.webhookMessagesAuthors = restoreWebhookAuthors(jsonRecord.quoteWebhookAuthors);
        welcomeData = jsonRecord.welcomeData ?? { channelId: null, actif: true };
        warnsData = jsonRecord.warns ?? {};
        destitutionVotesData = jsonRecord.destitutionVotes ?? {};
        dernierCommitSha = jsonRecord.dernierCommitSha ?? null;
        dernierMessageDashboard = typeof jsonRecord.dernierMessageDashboard === 'string' ? jsonRecord.dernierMessageDashboard : null;
        dernierDeploiementDashboard = typeof jsonRecord.dernierDeploiementDashboard === 'string' ? jsonRecord.dernierDeploiementDashboard : null;
        if (jsonRecord.versionMajor === 3 && typeof jsonRecord.numeroBuild === 'number') {
            numeroBuild = jsonRecord.numeroBuild;
        } else {
            numeroBuild = -1; // Réinitialisation unique lors du passage en Version 3.0
        }
        if (jsonRecord.battlePassData) battlePassData = jsonRecord.battlePassData;
        if (jsonRecord.tcgData) tcgData = jsonRecord.tcgData;
        if (jsonRecord.bugs && typeof setBugsList === 'function') setBugsList(jsonRecord.bugs);
        require('./security.js').loadSecurity315(jsonRecord.security315);
        ama315.load(jsonRecord.ama315);

        suggestionsData.clear();
        for (const [k, v] of Object.entries(jsonRecord.suggestions ?? {})) {
            suggestionsData.set(k, v);
        }

        for (const [nom, map] of Object.entries(ROULETTE_ETATS)) {
            map.clear();
            for (const [k, v] of Object.entries(jsonRecord.roulette?.[nom] ?? {})) map.set(k, v);
        }

        donneesChargees = true;
        numeroBuild++; // Incrémentation uniquement au démarrage réussi !
        console.log(`✅ Toutes les données appliquées — Version ${getVersionString()}`);
        if (jsonRecord.versionMajor !== 3) demanderSauvegarde();

        // Si le salon était vide, on y dépose immédiatement le premier fichier de sauvegarde
        if (channel) {
            const messages = await channel.messages.fetch({ limit: 1 }).catch(() => null);
            if (!messages || messages.size === 0) {
                await saveAll();
            }
        }
    } catch (err) {
        // Interdire les sauvegardes si le chargement
        // des données a échoué.
        donneesChargees = false;

        console.error(
            '🚨 Échec critique du chargement des données Cacabot :',
            err
        );

        // Propager l'erreur pour interrompre
        // l'initialisation normale du bot.
        throw err;
    }
}

let lastsaveSaveTime = null;
let remoteBackupRetry315=null;
let messagesSinceLastsaveSave = 0;

// Chaque sauvegarde attend la précédente.
// Une erreur n'empêche pas les tentatives suivantes.
const {createSaveBatcher}=require('./save-batcher.js');
const fileSauvegardes=createSaveBatcher(async()=>{
    const finish=perf315.metrics.begin('backup:total');
    try{await writeBackup315();perf315.metrics.record('backup:success',0);}catch(error){perf315.metrics.record('error:backup',0);throw error;}finally{finish();}
});
function saveAll(){return fileSauvegardes.request();}
// Acknowledge administrative edits only after a durable snapshot succeeds.
async function persistDashboardEdit315(){
    for(let attempt=0;attempt<3;attempt++){
        try{await saveAll();return {state:'success',result:'config_saved'};}
        catch(error){
            console.error('[DASHBOARD] Sauvegarde administrative échouée',error?.message);
            if(arretEnCours||attempt===2)break;
            await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));
        }
    }
    demanderSauvegarde();
    return {state:'uncertain',result:'save_failed'};
}
function perfOptions315(){return {owner:EPSYS_ID,health:()=>perf315.currentHealth(require('./render-limiter.js').limitRender.stats(),fileSauvegardes.stats(),lastsaveSaveTime),details:()=>perf315.summary(require('./render-limiter.js').limitRender.stats(),fileSauvegardes.stats())};}
async function writeBackup315(){
            if (!donneesChargees) {
                throw new Error('Sauvegarde impossible : données non chargées.');
            }

            try {
        const payload = {
            snapshotSequence315:++snapshotSequence315,
            messages: topData.messages,
            birthdays: birthdayData.birthdays,
            birthdayChannels: birthdayData.channels,
            birthdayLastAnnouncements: birthdayData.lastAnnouncements ?? {},
            birthdayBoosterRewards: birthdayData.boosterRewards ?? {},
            daily: dailyData,
            dashboardBotActivity,
            dashboardCommunity,
            weekly: weeklyData,
            monthly: monthlyData,
            youtubeWatch: youtubeWatchData,
            reactionRoles: reactionRolesData,
            motusData: motusData,
            motusStats: motusStats,
            rebusStats: rebusStats,
            rebusLastDateKey: rebusLastDateKey,
            rebusSessionData: rebusSessionData,
            penduData: penduData,
            penduStats: penduStats,
            penduPublicationPending,
            avertissementsRedemarrageMinijeux,
            quotes: quotesData,
            quoteWebhookAuthors: Object.fromEntries(client.webhookMessagesAuthors || []),
            welcomeData: welcomeData,
            warns: warnsData,
            destitutionVotes: destitutionVotesData,
            dernierCommitSha: dernierCommitSha,
            dernierDeploiementDashboard,
            dernierMessageDashboard,
            versionMajor: 3,
            numeroBuild: numeroBuild,
            battlePassData: battlePassData,
            tcgData: tcgData,
            bugs: typeof getBugsList === 'function' ? getBugsList() : [],
            security315:require('./security.js').serializeSecurity315(),
            ama315:ama315.serialize(),
            suggestions: Object.fromEntries(suggestionsData),
            roulette: Object.fromEntries(
                Object.entries(ROULETTE_ETATS).map(([nom, map]) => [nom, Object.fromEntries(map)])
            )
        };

        // Empreinte calculée sur les données avant ajout de l'empreinte.
        // La vérification est effectuée AVANT tout chargement en mémoire.
        payload.integrity = {
            algorithm: 'sha256',
            value: computeBackupChecksum(payload)
        };

        const jsonStr = JSON.stringify(payload, null, 2);
        const verification = validateBackup(JSON.parse(jsonStr));
        const bytes=Buffer.byteLength(jsonStr,'utf8'),backupSeq=payload.snapshotSequence315;
        perf315.technical.backup('validation',verification.valid?'success':'failed',bytes,backupSeq,verification.valid?'verified':'invalid');
        if (!verification.valid) throw Error('Sauvegarde refusée avant publication : ' + verification.reason);
        if(localSnapshot315){
            const finish=perf315.metrics.begin('backup:local');
            try{await localSnapshot315.write(jsonStr);perf315.technical.backup('local','success',bytes,backupSeq,'verified');}catch(e){perf315.technical.backup('local','failed',bytes,backupSeq,'unknown');throw e;}finally{finish();}
        }
        if(localSnapshot315)lastsaveSaveTime=new Date();
        const buffer = Buffer.from(jsonStr, 'utf-8');
        try {
        const channel = await client.channels.fetch(BACKUP_CHANNEL_ID).catch(() => null);
        if (!channel) throw Error('Salon de sauvegarde introuvable !');

        const now = new Date();
        const dateStr = now.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) + ' à ' + now.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris' });

        const finishRemote=perf315.metrics.begin('backup:discord');
        try{await channel.send({
            content: `💾 **Sauvegarde Cacabot** — \`${dateStr}\``,
            files: [{ attachment: buffer, name: 'cacabot_backup.json' }]
        });}finally{finishRemote();}

        lastsaveSaveTime = new Date();
        console.log(`💾 Nouvelle sauvegarde postée dans #${channel.name}`);
        perf315.technical.backup('discord','success',bytes,backupSeq,'verified');
        perf315.metrics.record('backup:remote-success',0);
        if(remoteBackupRetry315){clearTimeout(remoteBackupRetry315);remoteBackupRetry315=null;}
        } catch(error) {
            // A successful durable local write must not trigger caller rollback.
            // Without a configured local store, Discord remains mandatory.
            perf315.technical.backup('discord','failed',bytes,backupSeq,'unknown');
            if(!localSnapshot315)throw error;
            perf315.metrics.record('error:backup-remote',0);
            console.error('[BACKUP] Copie locale validée ; export Discord différé.');
            if(!arretEnCours&&!remoteBackupRetry315){
                remoteBackupRetry315=setTimeout(()=>{remoteBackupRetry315=null;saveAll().catch(e=>{console.error('[BACKUP] Réessai :',e);demanderSauvegarde();});},60000);
                remoteBackupRetry315.unref();
            }
        }

        // Protection des données : ne jamais supprimer automatiquement
        // les sauvegardes historiques. Elles sont le dernier recours
        // si la plus récente est endommagée ou incomplète.
        // Toute politique de rétention devra être testée séparément
        // sur une copie, avec validation d'intégrité préalable.
            } catch (err) {
                console.error('Erreur sauvegarde Discord (détails sensibles non journalisés).');
                throw err;
            }
}

setInterval(() => {
    saveAll().catch(err => {
        console.error('❌ Sauvegarde automatique échouée :', err);
    });
}, 30 * 60 * 1000);

let saveEnAttente = null;
let delaiReessaiSauvegarde = 10000;

// Ne jamais perdre une demande de sauvegarde simplement parce que
// Discord a temporairement refusé l'envoi. La file saveAll()
// sérialise déjà les écritures ; un seul minuteur suffit ici.
function programmerSauvegardeDifferee(delai) {
    if (!donneesChargees || saveEnAttente) return;

    saveEnAttente = setTimeout(async () => {
        saveEnAttente = null;

        try {
            await saveAll();
            delaiReessaiSauvegarde = 10000;
        } catch (err) {
            console.error('❌ Sauvegarde différée échouée ; nouvel essai programmé :', err);
            delaiReessaiSauvegarde = Math.min(delaiReessaiSauvegarde * 2, 60000);
            programmerSauvegardeDifferee(delaiReessaiSauvegarde);
        }
    }, delai);
}

function demanderSauvegarde() {
    programmerSauvegardeDifferee(10000);
}

let arretEnCours = false;

// Messages de redémarrage à supprimer au prochain démarrage.
// Structure : { [channelId]: messageId }
let avertissementsRedemarrageMinijeux = {};

// Ne plus publier d'annonce au redémarrage : supprimer uniquement les anciens
// messages de service de Cacabot, y compris ceux dont l'identifiant a été perdu.
async function restaurerAvertissementsRedemarrageMinijeux() {
    const isOldNotice = message => message?.author?.id === client.user?.id && (
        message.content === '🔄 **Redémarrage imminent de Cacabot !** Veuillez patienter quelques secondes avant de reprendre la partie.' ||
        message.content === '✅ **Cacabot est de retour !** La session a été restaurée, vous pouvez reprendre la partie.' ||
        message.content === '✅ **Cacabot est de retour !** La session précédente est terminée.'
    );
    for (const channelId of new Set([MOTUS_CHANNEL_ID, PENDU_CHANNEL_ID, REBUS_CHANNEL_ID])) {
        try {
            const salon = await client.channels.fetch(channelId);
            if (!salon?.isTextBased() || !salon.messages) continue;
            const savedId = avertissementsRedemarrageMinijeux[channelId];
            if (savedId) {
                try {
                    const message = await salon.messages.fetch(savedId);
                    if (isOldNotice(message)) await message.delete();
                    delete avertissementsRedemarrageMinijeux[channelId];
                } catch (error) {
                    if (error?.code === 10008) delete avertissementsRedemarrageMinijeux[channelId];
                    else console.warn('[MINI-JEUX] Nettoyage du message enregistré :', error?.message);
                }
            }
            // Recherche bornée pour retrouver les annonces orphelines des anciens redémarrages.
            let before;
            for (let page = 0; page < 3; page++) {
                const messages = await salon.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
                for (const message of messages.values()) {
                    if (isOldNotice(message)) await message.delete().catch(error => {
                        if (error?.code !== 10008) console.warn('[MINI-JEUX] Suppression ancienne annonce :', error?.message);
                    });
                }
                if (messages.size < 100) break;
                before = messages.last()?.id;
                if (!before) break;
            }
        } catch (error) {
            console.warn('[MINI-JEUX] Nettoyage des annonces :', channelId, error?.message);
        }
    }
    demanderSauvegarde();
}

async function arreterAvecSauvegarde(signal) {
    if (arretEnCours) return;
    arretEnCours = true;
    stopDashboardSync();
    for(const entry of disambiguationCollectors.values())entry.collector?.stop('shutdown');
    try{await require('./roulette.js').prepareRouletteCollectorsShutdown();}catch(error){console.error('[INDEX] Arrêt des collecteurs Roulette :',error);}

    console.log(`🛑 ${signal} reçu, sauvegarde avant arrêt...`);

    if (donneesChargees && client.isReady()) {
        await Promise.allSettled([prepareBoosterShutdown(),prepareArcadeShutdown315()]);
    }

    if(remoteBackupRetry315){clearTimeout(remoteBackupRetry315);remoteBackupRetry315=null;}
    if (saveEnAttente) {
        clearTimeout(saveEnAttente);
        saveEnAttente = null;
    }

    // Un échec réseau transitoire pendant SIGTERM/SIGINT ne doit
    // pas provoquer un abandon immédiat de la dernière sauvegarde.
    // Le nombre d'essais est borné pour éviter de bloquer l'arrêt
    // indéfiniment si Discord reste indisponible.
    const MAX_ESSAIS_ARRET = 3;
    let sauvegardeConfirmee = !donneesChargees;

    for (let tentative = 1; tentative <= MAX_ESSAIS_ARRET && !sauvegardeConfirmee; tentative++) {
        try {
            await saveAll();
            sauvegardeConfirmee = true;
            console.log('✅ Sauvegarde finale effectuée.');
        } catch (err) {
            console.error(
                `🚨 Sauvegarde finale échouée (essai ${tentative}/${MAX_ESSAIS_ARRET}) :`,
                err
            );
            if (tentative < MAX_ESSAIS_ARRET) {
                await new Promise(resolve => setTimeout(resolve, 2000 * tentative));
            }
        }
    }

    if (!sauvegardeConfirmee) {
        console.error(
            '🚨 ARRÊT SANS CONFIRMATION DE SAUVEGARDE : ' +
            'conserver toutes les anciennes sauvegardes Discord.'
        );
    }

    // Libérer le verrou partagé seulement après fermeture de la connexion Discord.
    if (instanceGuard315) {
        try { await client.destroy(); await instanceGuard315.release(); }
        catch (error) { console.error('[INDEX] Libération du verrou :', error); process.exit(1); }
    }
    process.exit(sauvegardeConfirmee ? 0 : 1);
}

process.on('SIGTERM', () => {
    arreterAvecSauvegarde('SIGTERM').catch(console.error);
});

process.on('SIGINT', () => {
    arreterAvecSauvegarde('SIGINT').catch(console.error);
});

// Empêche le bot de crasher sur les rejets Discord bénins (suppression, timeout ou ack)
process.on('unhandledRejection', (error) => {
    if (
        error?.code === 50035 ||
        error?.code === 10008 ||
        error?.code === 10062 ||
        error?.code === 40060 ||
        error?.code === 10015 ||
        error?.code === 10003 ||
        error?.code === 50001 ||
        error?.code === 50013
    ) {
        return console.warn('⚠️ Requête Discord ignorée (message supprimé, interaction expirée, permission ou salon fermé).');
    }
    console.error('⚠️ Erreur non gérée capturée :', error);
});

// Aliases pour compatibilite
const saveTop = saveAll;
const saveBirthdays = saveAll;

const {
    Client,
    GatewayIntentBits,
    Partials,
    EmbedBuilder,
    ActionRowBuilder,
    StringSelectMenuBuilder,
    ChannelSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ButtonBuilder,
    ChannelType,
    ButtonStyle,
    SlashCommandBuilder,
    ContextMenuCommandBuilder,
    ApplicationCommandType,
    REST,
    Routes,
    MessageFlags
} = require('discord.js');

const { createCanvas, loadImage, registerFont } = require('canvas');
const fs = require('fs');

// =========================
//      INTERSECTIONS
// =========================

///repliques.js
const { getResponseDetails } = require('./repliques.js');

///!destin
const { getDestinReponse, handleDestinSlash } = require('./destin.js');

///!horoscope
const { getHoroscopeForSign, buildHoroscopeEmbed, execute: executeHoroscope } = require('./horoscope.js');

///animal.js
const { getAnimalResponse, handleAnimalMessage, handleAnimalSlash } = require('./animal.js');

///interaction.js
const { handleInteractionMessage, handleInteractionButton, handleInteractionSlash } = require('./interaction.js');

///help.js
const { getHelpResponse, handleHelpMessage, handleHelpInteraction } = require('./help.js');
const { prepareArcadeShutdown315,handlePlayMessage, handlePlayInteraction, startPlayScheduler, arcadeTextMalusSuspended315 } = require('./play.js');

///minijeux.js
const {
    MOTUS_CHANNEL_ID,
    REBUS_CHANNEL_ID,
    isRebusSessionActive,
    initMinijeuxState,
    prepareMotusEmojis, rewardExpiredMotus315, formatMotusParticipation, verifierSuiteMotus315,
    envoyerMotusQuotidien,
    lancerSessionRebus,
    restaurerSessionRebus,
    handleMotusMessage,
    handleMotusButton,
    handleMotusSlash,
    handleRebusMessage,
    handleRebusButton,
    handleRebusSlash
} = require('./minijeux.js');

///pendu.js
const {
    PENDU_CHANNEL_ID,
    initPenduState,
    lancerPenduQuotidien,
    handlePenduMessage,
    handlePenduSlash,
    handlePenduButton,
    reprendreRecompensesPendu,
    reconcilierPublicationPendu,
    verifierManchesPendu
} = require('./pendu.js');

///rolembed.js
const {
    handleRolembedMessage,
    handleRolembedInteraction
} = require('./rolembed.js');

///suggestion.js
const {
    initSuggestionState,
    handleSuggestionMessage,
    handleSuggestionSlash,
    handleSuggestionButton
} = require('./suggestion.js');

initSuggestionState({
    getSuggestionsData: () => suggestionsData,
    demanderSauvegarde,
    trackBattlePassProgress: (uid, type, amt, meta) => trackBattlePassProgress(uid, type, amt, meta)
});

initPenduState({
    getPenduData: () => penduData,
    setPenduData: (d) => { penduData = d; },
    getPenduStats: () => penduStats,
    setPenduStats: (s) => { penduStats = s; },

    getPenduPublicationPending: () => penduPublicationPending,
    setPenduPublicationPending: (publication) => {
        penduPublicationPending = publication;
    },

    getMotusStats: () => motusStats,
    getRebusStats: () => rebusStats,
    demanderSauvegarde: () => demanderSauvegarde(),
    saveAll: () => saveAll(),
    trackBattlePassProgress: (uid, type, amt, meta) =>
        trackBattlePassProgress(uid, type, amt, meta),
    grantTcgPoints: (uids, pts, rewardKey, gems = 0) =>
        grantMinigameTcgPoints(client, uids, pts, rewardKey, gems)
});

///welcome.js
const {
    handleWelcomeMessage,
    handleWelcomeSlash,
    handleWelcomeInteraction,
    handleWelcomeMemberAdd,
    initWelcomeState
} = require('./welcome.js');

///social.js
const {
    resoudreChoix,
    handleSocialMessage,
    handleSocialSlash,
    handleSocialInteraction
} = require('./social.js');

///roulette.js
const {
    ROULETTE_ETATS,
    initRouletteBridge,
    verifierHappyHour,
    declencherHappyHourRoulette,
    initialiserWebhooksRoulette,
    assurerWebhookRoulette,
    armerNotifRoulette,
    restaurerNotifsRoulette,
    deverrouillerSucces,
    rouletteNotifs,
    rouletteAntiFeurUntil,
    rouletteAntiFeurDodges,
    rouletteAchievements,
    rouletteStats,
    rouletteBouclierActif,
    rouletteRedirectCharges,
    crediterInventaireRoulette,
    buildRouletteStateEmbed,
    rouletteVotesPublics,
    buildVoteRouletteRow,
    migrateVoteRouletteMessage,
    restaurerVotesRoulette,
    handleRouletteMessage,
    handleRouletteSlash,
    handleRouletteButton,
    handleRouletteCouronne,
    estSalonExcluMalusTexte,
    handleRouletteTransfoMessage,
    handleRoulettePseudoLock
} = require('./roulette.js');

// Vérifie si un membre a un malus textuel en cours (message remplacé par webhook puis supprimé)
function aMalusTextuelActif(userId, channel = null) {
    if (!userId || !ROULETTE_ETATS) return false;
    if (channel && estSalonExcluMalusTexte(channel)) return false;
    const tf = ROULETTE_ETATS.transfos?.get(userId);
    if (tf && Object.values(tf).some(fin => typeof fin === 'number' && fin > Date.now())) return true;
    if (ROULETTE_ETATS.uwu?.get(userId) > Date.now()) return true;
    if (ROULETTE_ETATS.lettreInterdite?.get(userId)?.until > Date.now()) return true;
    if (ROULETTE_ETATS.emoji?.get(userId) > Date.now()) return true;
    if (ROULETTE_ETATS.leet?.get(userId) > Date.now()) return true;
    if (ROULETTE_ETATS.echo?.get(userId) > Date.now()) return true;
    return false;
}

///embeds.js
const {
    handleEmbedMessage,
    handleEmbedSlash,
    handleEmbedInteraction
} = require('./embeds.js');

///youtube.js
const {
    initYoutubeState,
    handleYoutubeMessage,
    handleYoutubeSlash,
    handleYoutubeButton,
    verifierNouvellesVideosYouTube
} = require('./youtube.js');

///anniversaire.js
const {
    initBirthdayState,
    getGuildBirthdays,
    getBirthdayChannelId,
    estAnniversaireAujourdhui,
    scheduleBirthdayCheck,
    handleAnniversaireMessage,
    handleAnniversaireSlash,
    handleAnniversaireButton
} = require('./anniversaire.js');

///security.js
const {
    initSecurityState,
    estModo,
    isChannelMuted,
    handleSecurityMessage,
    handleSecurityInteraction,
    handleSecurityMemberAdd,
    handleSecurityReactionAdd,
    handleSecurityReactionRemove
} = require('./security.js');

///quotes.js
const {
    initQuotesState,
    handleQuotesMessage,
    handleQuotesSlash,
    handleQuotesButton
} = require('./quotes.js');

initBirthdayState({
    getBirthdayData: () => birthdayData,
    grantBirthdayBoosters: (id,qty,member) => addTcgBoostersFromRoulette(id,qty,member),
    saveBirthdays: async () => saveAll(),
    findMemberByName,
    askDisambiguation,
    estModo,
    EPSYS_ID: '436218312574107658'
});

initQuotesState({
    getQuotesData: () => quotesData,
    demanderSauvegarde,
    findMemberByName,
    estModo,
    EPSYS_ID: '436218312574107658'
});

initWelcomeState({
    getWelcomeData: () => welcomeData,
    getReactionRolesData: () => reactionRolesData,
    demanderSauvegarde,
    EPSYS_ID: '436218312574107658'
});

///tools.js
const {
    initToolsState,
    handleToolsMessage,
    handleToolsSlash,
    handleToolsInteraction,
    getBugsList,
    setBugsList,
    restaurerRappels
} = require('./tools.js');

initMinijeuxState({
    getMotusData: () => motusData,
    getPenduData: () => penduData,
    getDailyGamePrefs: () => (tcgData.dailyGamePrefs ||= {}),
    setMotusEmojiIds: ids => {tcgData.motusEmojiIds=ids;},
    setMotusData: (d) => { motusData = d; },
    getMotusStats: () => motusStats,
    setMotusStats: (s) => { motusStats = s; },
    getRebusStats: () => rebusStats,
    setRebusStats: (s) => { rebusStats = s; },
    getRebusSession: () => rebusSessionData,
    setRebusSession: (s) => { rebusSessionData = s; },
    saveNow: () => saveAll(),
    getPenduStats: () => penduStats,
    setPenduStats: (s) => { penduStats = s; },
    demanderSauvegarde: () => demanderSauvegarde(),
    trackBattlePassProgress: (uid, type, amt, meta) => trackBattlePassProgress(uid, type, amt, meta),
    grantTcgPoints: (uids, pts, rewardKey, gems = 0) =>
        grantMinigameTcgPoints(client, uids, pts, rewardKey, gems)
});

///tcg.js
const {
    AFK_VOCAL_CHANNEL_ID,
    hasTcgRole,
    initTcgState,
    prepareBoosterShutdown,
    scanSet1Cards,
    getTcgCardsCount,
    restaurerNotifsTcg,
    verifierInactiviteTradesTcg,
    verifierBoosterHebdoTcg,
    verifierBoostersFestifsTcg,
    verifierSecretPantheonTcg,
    verifierQueteCommunautaireTcg,
    verifierRegaDex315, grantBattlePass315, migrateRegaDex315,
    backfillRecentOpeningsTcg,
    trackTcgMessagePoint,
    trackTcgVocalMinute,
    trackTcgRoulettePoint,
    addTcgPointsFromRoulette,
    addTcgGemsFromRoulette,
    addTcgBoostersFromRoulette,
    reduceTcgBoosterCooldown,
    grantMinigameTcgPoints,
    handleTcgTradeThreadMessage,
    handleTcgMessage,
    handleTcgSlash,
    handleTcgInteraction
} = require('./tcg.js');

initRouletteBridge({
    arcadeTextMalusSuspended315,
    topData,
    demanderSauvegarde,
    saveAll,
    estAnniversaireAujourdhui,
    estModo,
    EPSYS_ID: '436218312574107658',
    findMemberByName,
    askDisambiguation,
    suggestionsData,
    trackBattlePassProgress: (uid, type, amt, meta) => trackBattlePassProgress(uid, type, amt, meta),
    trackTcgRoulettePoint: (uid, member) => trackTcgRoulettePoint(uid, member),
    hasTcgCollectorRole: (member) => hasTcgRole(member),
    addTcgPoints: (uid, pts, member) => addTcgPointsFromRoulette(uid, pts, member),
    addTcgGems: (uid, amount, member) => addTcgGemsFromRoulette(uid, amount, member),
    addTcgBoosters: (uid, qty, member) => addTcgBoostersFromRoulette(uid, qty, member),
    reduceTcgBoosterCooldown: (uid, ms, member) => reduceTcgBoosterCooldown(uid, ms, member),
    appliquerPurgatoire: (member) => appliquerPurgatoire(member)
});


const lemonMilkPaths = [
    './Assets/Fonts/LEMONMILK-Bold.otf',
    './LemonMilk-Bold.otf',
    './lemonmilk-bold.otf',
    './LemonMilk.otf',
    './LEMONMILK.otf',
    './assets/LEMONMILK-Bold.otf',
    './assets/LemonMilk-Bold.otf'
];
for (const p of lemonMilkPaths) {
    if (fs.existsSync(p)) {
        try {
            registerFont(p, { family: 'LemonMilk', weight: 'bold' });
            registerFont(p, { family: 'LemonMilk', weight: 'normal' });
            break;
        } catch (e) { console.warn('[INDEX] Chargement de police impossible :', p, e); }
    }
}

// Signaler les erreurs techniques dans le salon privé, sans spam ni mentions.
const ERROR_REPORT_CHANNEL_ID = '1556891268498325554';
const ERROR_REPORT_REPAIR_BUTTON_ID = 'error_report_mark_repaired';

function buildErrorReportRepairRow(repaired = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(ERROR_REPORT_REPAIR_BUTTON_ID)
            .setLabel('Signalée comme réparée')
            .setStyle(repaired ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(repaired)
    );
}

async function handleErrorReportRepair(interaction) {
    if (interaction.channelId !== ERROR_REPORT_CHANNEL_ID ||
        interaction.message.author.id !== interaction.client.user.id ||
        interaction.user.id !== EPSYS_ID) {
        await interaction.reply({ content: 'Action réservée à Epsys dans le salon des erreurs.', flags: MessageFlags.Ephemeral });
        return;
    }

    await interaction.update({ components: [buildErrorReportRepairRow(true)] });
}

const originalConsoleError = console.error.bind(console);
const errorReportQueue = [];
const errorReportRecent = new Map();
let errorReportClient = null;
let errorReportSending = false;
let errorReportLastSent = 0;
let errorReportRetry315=null;

function sanitizeErrorReport(value) {
    let str = String(value ?? '');
    for (const secret of [process.env.TOKEN, process.env.DISCORD_TOKEN, process.env.GITHUB_TOKEN, process.env.CACABOT_SYNC_SECRET]) {
        if (typeof secret === 'string' && secret.length >= 8) {
            str = str.split(secret).join('[SECRET MASQUÉ]');
        }
    }
    return str.replace(/(authorization\s*[:=]\s*(?:bot|bearer)\s+)[^\s]+/gi, '$1[MASQUÉ]');
}

function queueDiscordErrorReport(args) {
    const prefix=typeof args[0]==='string'?args[0]:'';
    perf315.technical.error(prefix.startsWith('[DISCORD]')?'discord':prefix.startsWith('[NODE]')?'node':'runtime');
    const error = args.find(item => item instanceof Error);
    const context = args.filter(item => item !== error).map(item =>
        typeof item === 'string' ? item : '[détails supplémentaires]'
    ).join(' ');
    const stack = error?.stack || '';
    const frames = stack.split('\n').map(line => line.trim());
    const source = frames.find(line =>
        /\.js:\d+(:\d+)?/.test(line) && !line.includes('node_modules') && !line.includes('node:internal')
    ) || frames.find(line => /\.js:\d+(:\d+)?/.test(line))
      || 'Emplacement non disponible';
    const title = sanitizeErrorReport(context || error?.message || 'Erreur non précisée').slice(0, 300);
    const detail = sanitizeErrorReport(error?.message || context || 'Voir les journaux du bot').slice(0, 500);
    const location = sanitizeErrorReport(source).slice(0, 350);
    const key = [title, detail, location].join('|');
    const now = Date.now();
    const previous = errorReportRecent.get(key);
    if (previous && now - previous < 10 * 60 * 1000) {perf315.metrics.record('error:duplicate-alert',0);return;}
    errorReportRecent.set(key, now);
    // Limiter la mémoire : retirer d'abord les anciennes erreurs, puis les plus vieilles.
    if (errorReportRecent.size > 200) {
        for (const [oldKey, timestamp] of errorReportRecent) {
            if (now - timestamp > 10 * 60 * 1000) errorReportRecent.delete(oldKey);
        }
        while (errorReportRecent.size > 200) {
            errorReportRecent.delete(errorReportRecent.keys().next().value);
        }
    }
    if (errorReportQueue.length >= 30) errorReportQueue.shift();
    errorReportQueue.push({ title, detail, location });
    void flushDiscordErrorReports();
}

async function flushDiscordErrorReports() {
    if (errorReportSending || !errorReportClient?.isReady?.() || !errorReportQueue.length) return;
    errorReportSending = true;
    if(errorReportRetry315){clearTimeout(errorReportRetry315);errorReportRetry315=null;}
    try {
        while (errorReportQueue.length && errorReportClient?.isReady?.()) {
            const wait = Math.max(0, 2500 - (Date.now() - errorReportLastSent));
            if (wait) await new Promise(resolve => setTimeout(resolve, wait));
            const report = errorReportQueue[0];
            const channel = await errorReportClient.channels.fetch(ERROR_REPORT_CHANNEL_ID);
            if (!channel?.send) throw new Error('Salon de rapports introuvable ou inaccessible');
            await channel.send({
                embeds: [
                    new EmbedBuilder()
                        .setColor(report.recovered ? 0x2ecc71 : 0xe74c3c)
                        .setTitle(report.recovered ? 'Connexion Discord rétablie' : '🚨 Cacabot a rencontré un problème')
                        .addFields(
                            { name: 'Problème', value: report.title.slice(0, 1024) || 'Erreur inconnue' },
                            { name: 'Détail', value: report.detail.slice(0, 1024) || 'Aucun détail disponible' },
                            { name: 'Fichier / ligne', value: report.location.slice(0, 1024) || 'Emplacement non disponible' }
                        )
                        .setTimestamp()
                ],
                components: report.recovered ? [] : [buildErrorReportRepairRow()],
                allowedMentions: { parse: [] }
            });
            errorReportQueue.shift();
            errorReportLastSent = Date.now();
        }
    } catch (err) {
        originalConsoleError('[ERROR REPORTER] Envoi au salon impossible :', err);
        // Ne pas bloquer les commandes si Discord refuse les alertes.
        // Réessai borné, même sans nouvelle erreur, sans bloquer les commandes.
        if(!errorReportRetry315){errorReportRetry315=setTimeout(()=>{errorReportRetry315=null;void flushDiscordErrorReports();},30000);errorReportRetry315.unref?.();}
    } finally {
        errorReportSending = false;
    }
}

console.error = (...args) => {
    originalConsoleError(...args);
    try { queueDiscordErrorReport(args); }
    catch (err) { originalConsoleError('[ERROR REPORTER] Rapport impossible :', err); }
};

// Les avertissements Node fournissent une pile d'appels pour identifier leur origine.
process.on('warning', warning => {
    try {
        queueDiscordErrorReport(['[NODE] ' + warning.name, warning]);
    } catch (err) {
        originalConsoleError('[ERROR REPORTER] Avertissement non transmis :', err);
    }
});

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessageReactions
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});
errorReportClient = client;

// Les erreurs de connexion Discord passent aussi dans le salon de diagnostic.
client.on('error', err => console.error('[DISCORD] Erreur du client :', err));
require('./discord-connection-alerts').monitorDiscordConnection(client,{
    log:originalConsoleError,
    report:(id,count,error)=>queueDiscordErrorReport(['[DISCORD] Connexion interrompue depuis au moins 30 s (shard '+id+', '+count+' événements)',error]),
    recovered:(id,count,ms)=>{
        if(errorReportQueue.length>=30)errorReportQueue.shift();
        errorReportQueue.push({recovered:true,title:'Connexion Discord rétablie (shard '+id+')',detail:count+' événements regroupés · '+Math.round(ms/1000)+' s',location:'Passerelle Discord'});
        void flushDiscordErrorReports();
    }
});

initToolsState({
    client,
    getTopData: () => topData,
    getDailyData:()=>dailyData,
    getVersionString,
    demanderSauvegarde,
    estModo,
    getSuggestionsData: () => suggestionsData,
    getRouletteVotesPublics: () => rouletteVotesPublics,
    buildVoteRouletteRow,
    migrateVoteRouletteMessage
});

initYoutubeState({
    client,
    getYoutubeWatchData: () => youtubeWatchData,
    demanderSauvegarde
});

///battlepass.js
const {
    initBattlePassState,
    trackBattlePassProgress,
    handleBattlePassMessage,
    handleBattlePassSlash,
    handleBattlePassInteraction
} = require('./battlepass.js');

initBattlePassState({
    client,
    getBattlePassData: () => battlePassData,
    crediterRegaDex: (uid,key,level)=>grantBattlePass315(uid,key,level),
    demanderSauvegarde,
    crediterInventaireRoulette,
    declencherHappyHourRoulette: (duree, raison, cl) => declencherHappyHourRoulette(duree, raison, cl || client),
    rouletteBouclierActif,
    rouletteRedirectCharges,
    rouletteStats,
    EPSYS_ID: '436218312574107658'
});

///activity.js
const {
    initActivityState,
    handleActivityMessage,
    handleActivitySlash,
    handleActivityButton,
    cleanOldData,
    getTodayKey,
    getWeekKey,
    getMonthKey
} = require('./activity.js');

initActivityState({
    topData,
    dailyData,
    weeklyData,
    monthlyData,
    getGuildBirthdays,
    rouletteAchievements,
    rouletteStats,
    rouletteBouclierActif,
    getMotusStats: () => motusStats,
    getRebusStats: () => rebusStats,
    getPenduStats:()=>penduStats,
    getArcadeRewards:()=>tcgData.minigameRewardLedger||{},
    getQuotesData: () => quotesData,
    getBattlePassData: () => battlePassData,
    demanderSauvegarde,
    saveAll,
    findMemberByName,
    askDisambiguation,
    client,
    EPSYS_ID: '436218312574107658'
});

initSecurityState({
    saveAll:()=>saveAll(),
    getReactionRolesData: () => reactionRolesData,
    getWarnsData: () => warnsData,
    getDestitutionVotesData: () => destitutionVotesData,
    demanderSauvegarde,
    client,
    EPSYS_ID: '436218312574107658'
});

initTcgState({
    client,
    getTcgData: () => tcgData,
    demanderSauvegarde,
    saveAll,
    findMemberByName,
    askDisambiguation,
    estModo,
    trackBattlePassProgress: (uid, type, amt, meta) => trackBattlePassProgress(uid, type, amt, meta),
    declencherHappyHourRoulette: (duree, raison, cl) => declencherHappyHourRoulette(duree, raison, cl || client)
});

const { initPurgatory, startPurgatory, appliquerPurgatoire, handleMessage: handlePurgatoryMessage, handleInteraction: handlePurgatoryInteraction } = require('./purgatoire.js');
initPurgatory({ client, getData: () => tcgData, save: () => demanderSauvegarde() });

///watcher.js
const {
    verifierTwitchLive,
    handleWatcherMessage,
    handleVoiceStateUpdate
} = require('./watcher.js');

const FEUR_IMMUNE = ['1503495713097519355'];

// =========================
//     LOGIQUE MOTUS (10h & 19h)
// =========================
// Déporté dans ./minijeux.js

// =========================
//  RÉPLIQUES RÉFLEXES
// =========================
// Déporté dans ./repliques.js

const pendingCheh = new Map();

const cooldowns = new Map();

const vocalMessages = new Map();
const dernierMessageParUtilisateur = new Map();
const EPSYS_ID = '436218312574107658';

/* AMA — consultations communautaires persistantes */
const dashboardConsultations=require('./dashboard-consultations.js');
const ama315 = (() => {
 const D=require('discord.js'), crypto=require('node:crypto');
 const owner='436218312574107658', inbox='1573191389062365224';
 const safe={parse:[]}; let records={}; let queue=Promise.resolve();
 const logAma=(context,e)=>console.error('[AMA] '+context,typeof e?.code==='number'?'Discord '+e.code:'opération indisponible');
 const serial=fn=>{const p=queue.catch(()=>{}).then(fn);queue=p;return p;};
 const cut=(s,n)=>String(s||'').slice(0,n);
 const btn=(a,act,label,style=2,disabled=false)=>new D.ButtonBuilder().setCustomId('ama315:'+a.id+':'+act).setLabel(label).setStyle(style).setDisabled(disabled);
 const row=(...b)=>new D.ActionRowBuilder().addComponents(b);
 const embed=a=>{const e=new D.EmbedBuilder().setColor(a.color).setTitle(a.title).setDescription(a.text+'\n\n'+(a.open?'Les réponses ne sont pas visibles publiquement.'+(a.anon?' Elles sont anonymes pour Epsys.':''):'Cette consultation est clôturée.')).setFooter({text:'AMA • '+a.id});if(a.image)e.setImage(a.image);return e;};
 const publicPayload=a=>({embeds:[embed(a)],components:[row(btn(a,'answer',a.label,1,!a.open))],allowedMentions:safe});
 const admin=(a,notice='',mode='')=>({content:notice||null,embeds:[new D.EmbedBuilder().setColor(a.color).setTitle('Configuration AMA').setDescription('**'+a.title+'**\n'+cut(a.text,3500)).setImage(a.image||null).addFields({name:'Salon',value:a.channel?'<#'+a.channel+'>':'Non sélectionné',inline:true},{name:'Statut',value:a.archived?'Archivé':a.message?(a.open?'Publié':'Clôturé'):'Brouillon',inline:true},{name:'Réponses',value:String(a.answers.length),inline:true},{name:'Options',value:(a.anon?'Anonyme':'Identifié')+' • '+(a.single?'Une réponse':'Réponses multiples')})],components:[row(btn(a,'edit','Titre & texte'),btn(a,'style','Image / couleur'),btn(a,'channel','Choisir le salon'),btn(a,'preview','Aperçu'),btn(a,'publish',a.message?'Actualiser':'Publier',3,!a.channel)),row(btn(a,'anon',a.anon?'Anonymat : ON':'Anonymat : OFF',a.anon?3:2,!!a.message||!!a.pending||a.answers.length>0),btn(a,'single',a.single?'Une réponse : ON':'Une réponse : OFF',a.single?3:2),btn(a,'toggle',a.open?'Clôturer':'Réouvrir',a.open?4:3),btn(a,'export','Exporter'),btn(a,'list','Retour')),...(mode==='channel'?[row(new D.ChannelSelectMenuBuilder().setCustomId('ama315:'+a.id+':setchannel').setPlaceholder('Sélectionnez un salon').setChannelTypes(D.ChannelType.GuildText,D.ChannelType.GuildAnnouncement,D.ChannelType.GuildVoice,D.ChannelType.GuildStageVoice,D.ChannelType.PublicThread,D.ChannelType.PrivateThread,D.ChannelType.AnnouncementThread,D.ChannelType.GuildForum,D.ChannelType.GuildMedia))]:[])],allowedMentions:safe});
 const home=(g,page=0)=>{const all=Object.values(records).filter(a=>a.guild===g&&!a.deleted).reverse();const count=Math.max(1,Math.ceil(all.length/25));page=Math.max(0,Math.min(Number(page)||0,count-1));return {content:null,embeds:[new D.EmbedBuilder().setColor(0x5865f2).setTitle('Gestion des AMA').setDescription(all.length+' consultation(s) enregistrée(s). • Page '+(page+1)+'/'+count)],components:[row(new D.ButtonBuilder().setCustomId('ama315:new:new').setLabel('Créer un AMA').setStyle(3)),...(all.length?[row(new D.StringSelectMenuBuilder().setCustomId('ama315:new:select').setPlaceholder('Retrouver un AMA').addOptions(all.slice(page*25,page*25+25).map(a=>({label:cut(a.title,100),value:a.id,description:a.archived?'Archivé':a.open?'Ouvert':'Clôturé'}))))]:[]),...(count>1?[row(new D.ButtonBuilder().setCustomId('ama315:new:home'+Math.max(0,page-1)).setLabel('Précédent').setStyle(2).setDisabled(page===0),new D.ButtonBuilder().setCustomId('ama315:new:home'+Math.min(count-1,page+1)).setLabel('Suivant').setStyle(2).setDisabled(page===count-1))]:[])],allowedMentions:safe};};
 const modal=(a,act,title,fields)=>new D.ModalBuilder().setCustomId('ama315:'+a.id+':'+act).setTitle(title).addComponents(fields.map(([id,label,value,max,style,required])=>{const input=new D.TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setMaxLength(max).setRequired(required!==false);if(value)input.setValue(value);return row(input);}));
 const forum=c=>[D.ChannelType.GuildForum,D.ChannelType.GuildMedia].includes(c.type); const fetchChannel=async(id,guild)=>{const c=await client.channels.fetch(id,{force:true});if(!c||c.guildId!==guild||(!forum(c)&&(!c.isTextBased?.()||typeof c.send!=='function')))throw Error('Ce salon ne permet pas de publier des messages.');const me=c.guild.members.me||await c.guild.members.fetchMe();const p=c.permissionsFor(me);if(!p?.has([D.PermissionFlagsBits.ViewChannel,D.PermissionFlagsBits.ReadMessageHistory,D.PermissionFlagsBits.EmbedLinks,c.isThread?.()?D.PermissionFlagsBits.SendMessagesInThreads:D.PermissionFlagsBits.SendMessages]))throw Error('Permissions de publication ou de lecture manquantes dans ce salon.');if(c.isThread?.()&&(c.archived||c.locked))throw Error('Ce fil est archivé ou verrouillé.');return c;};
 const privateChannel=async a=>{const c=await fetchChannel(inbox,a.guild);const p=c.permissionsFor(c.guild.roles.everyone);if(!p||p.has(D.PermissionFlagsBits.ViewChannel)){const e=Error('Le salon de réception est visible par @everyone. Les réponses restent sauvegardées mais leur affichage est suspendu.');e.amaPrivacy=true;throw e;}return c;};
 // Up to twenty complete answers per page, within Discord's embed limits.
 const reportPages=a=>{const result=[];let current=[],length=0;for(const [n,r] of a.answers.entries()){const entry='**#'+(n+1)+' — '+(a.anon?'Anonyme':'<@'+r.user+'>')+'**'+(a.anon?'':' • <t:'+Math.floor(r.at/1000)+':f>')+'\n'+r.text;if(current.length&&(current.length>=20||length+entry.length+2>4096)){result.push(current.join('\n\n'));current=[];length=0;}current.push(entry);length+=entry.length+2;}if(current.length)result.push(current.join('\n\n'));return result.length?result:['Aucune réponse pour le moment.'];};
 const pages=a=>reportPages(a).length;
 const report=(a,p)=>{const all=reportPages(a);p=Math.max(0,Math.min(p,all.length-1));const e=new D.EmbedBuilder().setColor(0xd4af37).setTitle(cut('Réponses — '+a.title,256)).setDescription(all[p]).addFields({name:'Réponses reçues',value:String(a.answers.length),inline:true},{name:'Participants',value:String(new Set(a.answers.map(x=>x.key)).size),inline:true}).setFooter({text:'AMA '+a.id+' • Page '+(p+1)+'/'+all.length});return {embeds:[e],components:[row(btn(a,'page0','Première',2,p===0),btn(a,'page'+(p-1),'Précédent',2,p===0),btn(a,'page'+(p+1),'Suivant',2,p===all.length-1),btn(a,'pagelast','Dernière',2,p===all.length-1)),row(btn(a,'export','Exporter'),btn(a,'manage','Gérer'))],allowedMentions:safe};};
 async function upsert(c,id,payload,marker){let m;if(id){try{m=await c.messages.fetch(id);}catch(e){if(e.code!==10008)throw e;}}if(!m){const recent=await c.messages.fetch({limit:100});m=recent.find(x=>x.author.id===client.user.id&&x.embeds[0]?.footer?.text?.startsWith(marker));}if(m){if(m.author.id!==client.user.id)throw Error('Message non détenu par Cacabot.');return m.edit(payload);}return c.send(payload);}
 async function syncReport(a){const c=await privateChannel(a);const p=a.followLatest===false?Math.max(0,Math.min(a.reportPage||0,pages(a)-1)):pages(a)-1;const m=await upsert(c,a.report,report(a,p),'AMA '+a.id+' •');a.report=m.id;a.reportPage=p;}
 async function syncPublic(a){let c=await fetchChannel(a.channel,a.guild);if(forum(c)){if(!a.post){const active=await c.threads.fetchActive();let thread=active.threads.find(t=>t.ownerId===client.user.id&&t.name.endsWith(' [AMA '+a.id+']'));if(!thread){thread=await c.threads.create({name:cut(a.title,75)+' [AMA '+a.id+']',message:publicPayload(a)});}a.post=thread.id;await persist();}c=await fetchChannel(a.post,a.guild);if(!a.message){const starter=await c.fetchStarterMessage();if(starter)a.message=starter.id;}}const m=await upsert(c,a.message,publicPayload(a),'AMA • '+a.id);a.message=m.id;}
 const persist=()=>saveAll();
 async function deliver(a){try{await syncReport(a);if(a.answers.length>(a.notifiedCount??0)){const c=await privateChannel(a);const previous=a.ping;const m=await c.send({content:'<@'+owner+'> — '+(a.answers.length-(a.notifiedCount??0))+' nouvelle(s) réponse(s) à **'+cut(a.title,200)+'**',allowedMentions:{parse:[],users:[owner]}});a.ping=m.id;a.notifiedCount=a.answers.length;if(previous)await c.messages.delete(previous).catch(()=>{});}a.deliveryPending=false;await persist();return true;}catch(e){a.deliveryPending=true;demanderSauvegarde();if(!e.amaPrivacy)logAma('Réception différée',e);return false;}}
 async function handleMessage(m){if(m.content.trim()!=='!ama')return false;if(m.author.id===owner&&m.guild){await m.reply(home(m.guild.id));}return true;}
 async function handle(i){if(!i.customId?.startsWith('ama315:'))return false;const [,id,act]=i.customId.split(':');let a=records[id];const answer=act==='answer'||act==='submit';const reply=content=>i.reply({content,flags:64,allowedMentions:safe});
 try{
 if(!i.guildId||(!answer&&i.user.id!==owner)) {await reply('Action non autorisée.');return true;}
 if(id!=='new'&&(!a||a.deleted||a.guild!==i.guildId)){await reply('AMA introuvable.');return true;}
 if(act==='answer'){if(a.archived||!a.open||i.message?.id!==a.message){await reply('Cette consultation est indisponible.');return true;}await i.showModal(modal(a,'submit',cut(a.label,45),[['text','Votre réponse','',2000,2]]));return true;}
 if(act==='edit'){await i.showModal(modal(a,'saveedit','Titre et texte',[['title','Titre',a.title,200,1],['text','Description',a.text,3500,2],['label','Texte du bouton',a.label,80,1]]));return true;}
 if(act==='style'){await i.showModal(modal(a,'savestyle','Apparence',[['color','Couleur hexadécimale',a.color.toString(16).padStart(6,'0'),7,1],['image','URL image HTTPS',a.image||'',500,1,false]]));return true;}
 if(act==='channel'){await i.update(admin(a,'Sélectionnez le salon de publication.','channel'));return true;}
 if(act==='preview'){await i.update({...publicPayload(a),content:'Aperçu de la publication',components:[row(btn(a,'back','Retour à la configuration'))]});return true;}
 if(act==='export'){await i.deferReply({flags:64});const lines=a.answers.map((r,n)=>'#'+(n+1)+' | '+(a.anon?'Anonyme':new Date(r.at).toISOString()+' | '+r.user)+'\n'+r.text);const csv=['numero,date,auteur,reponse',...a.answers.map((r,n)=>[n+1,a.anon?'':new Date(r.at).toISOString(),a.anon?'Anonyme':r.user,r.text].map(v=>'"'+String(v).replace(/^[\s\u0000-\u001f]*[=+@\-]/,"'$&").replace(/"/g,'""')+'"').join(','))].join('\n');await i.editReply({files:[{attachment:Buffer.from(lines.join('\n\n')),name:'ama-'+a.id+'.txt'},{attachment:Buffer.from(csv),name:'ama-'+a.id+'.csv'}]});return true;}
 const reportAction=act==='manage';
 const privateReply=act==='submit';
 if(privateReply)await i.deferReply({flags:64});else if(reportAction)await i.deferReply({flags:64});else if(i.message)await i.deferUpdate();else {await i.reply({content:'Rouvrez !ama pour reprendre cette configuration.',flags:64});return true;}
 const render=payload=>i.editReply(payload);
 await serial(async()=>{
 if(a&&(records[id]!==a||a.deleted))throw Error('AMA introuvable.');
 if(a?.archived&&!['list','manage','back','export'].includes(act)&&!/^page(?:-?\d+|last)$/.test(act))throw Error('Restaurez cet AMA depuis le dashboard avant de le modifier.');
 if(act==='submit'){
 if(!a.open||!a.message)throw Error('Cette consultation est clôturée.');
 const key=crypto.createHash('sha256').update(a.id+':'+i.user.id).digest('hex');
 if(a.answers.some(r=>r.id===i.id)){await persist();return i.editReply('Réponse déjà enregistrée.');}
 const last=a.answers.filter(r=>r.key===key).at(-1);
 if(last&&(a.single||Date.now()-last.at<15000))throw Error(a.single?'Vous avez déjà répondu.':'Attendez 15 secondes avant de répondre de nouveau.');
 const value=i.fields.getTextInputValue('text').trim();if(!value)throw Error('La réponse est vide.');
 const r={id:i.id,key,user:a.anon?null:i.user.id,at:Date.now(),text:value};if(a.notifiedCount===undefined)a.notifiedCount=a.answers.length;a.answers.push(r);a.deliveryPending=true;
 try{await persist();}catch(e){demanderSauvegarde();throw Error('Sauvegarde temporairement indisponible. Votre réponse est conservée en mémoire ; ne la renvoyez pas immédiatement.');}
 await i.editReply('Votre réponse a bien été enregistrée.');
 await deliver(a);
 return;
 }
 if(act==='new'){a={id:crypto.randomBytes(6).toString('hex'),guild:i.guildId,title:'Nouvel AMA',text:'Votre question ici.',label:'Répondre',color:0x5865f2,image:'',open:true,anon:false,single:false,answers:[]};records[a.id]=a;await persist();return i.editReply(admin(a));}
 if(act==='list')return i.editReply(home(i.guildId));
 if(id==='new'&&/^home\d+$/.test(act))return i.editReply(home(i.guildId,Number(act.slice(4))));
 if(act==='select'){a=records[i.values[0]];if(!a||a.deleted||a.guild!==i.guildId)throw Error('AMA introuvable.');return i.editReply(admin(a));}
 if(act==='manage'||act==='back')return render(admin(a));
 if(/^page(?:-?\d+|last)$/.test(act)){if(i.channelId!==inbox||i.message?.id!==a.report)throw Error('Message de réception incorrect.');await privateChannel(a);const p=act==='pagelast'?pages(a)-1:Math.max(0,Math.min(Number(act.slice(4)),pages(a)-1));a.reportPage=p;a.followLatest=p===pages(a)-1;await render(report(a,p));demanderSauvegarde();return;}
 if(['saveedit','savestyle','setchannel','anon','single','toggle','publish'].includes(act))delete a.dashboardJob;
 if(act==='saveedit'){const title=i.fields.getTextInputValue('title').trim(),t=i.fields.getTextInputValue('text').trim(),label=i.fields.getTextInputValue('label').trim();if(!title||!t||!label)throw Error('Champs obligatoires.');Object.assign(a,{title,text:t,label});}
 else if(act==='savestyle'){const color=i.fields.getTextInputValue('color').replace(/^#/,'');const image=i.fields.getTextInputValue('image').trim();if(!/^[a-f0-9]{6}$/i.test(color)||image&&!/^https:\/\/[^\s]+$/i.test(image))throw Error('Couleur ou URL invalide.');Object.assign(a,{color:parseInt(color,16),image});}
 else if(act==='setchannel'){if(a.message&&a.channel!==i.values[0])throw Error('Un AMA publié conserve son salon.');await fetchChannel(i.values[0],a.guild);if(i.values[0]===inbox)throw Error('Le salon privé ne peut pas servir de publication.');a.channel=i.values[0];}
 else if(act==='anon'){if(a.message||a.pending||a.answers.length)throw Error('Anonymat verrouillé après publication.');a.anon=!a.anon;}
 else if(act==='single')a.single=!a.single;
 else if(act==='toggle')a.open=!a.open;
 else if(act==='publish'){if(!a.channel)throw Error('Choisissez un salon.');a.pending=true;await persist();await syncPublic(a);a.pending=false;await persist();await deliver(a);}
 else throw Error('Action inconnue.');
 await persist();
 if(a.message&&act!=='publish'){a.pending=true;await persist();await syncPublic(a);a.pending=false;await persist();await deliver(a);}
 const notices={anon:a.anon?'Anonymat activé.':'Anonymat désactivé.',single:a.single?'Une seule réponse par membre.':'Réponses multiples autorisées.',toggle:a.open?'AMA réouvert.':'AMA clôturé.',setchannel:'Salon sélectionné.',publish:'Publication actualisée.',saveedit:'Texte enregistré.',savestyle:'Apparence enregistrée.'};
 return render(admin(a,(notices[act]||'')+(a.deliveryPending?' ⚠️ Réception différée : vérifiez les permissions du salon '+inbox+'. Les réponses restent sauvegardées.':'')));
 });
 }catch(e){logAma('Action',e);const content='Impossible de terminer cette action : '+cut(e.message,300);if(i.deferred||i.replied){if(answer||act==='export')await i.editReply({content,embeds:[],components:[]}).catch(()=>{});else if(a&&!/^page/.test(act))await i.editReply(admin(a,content)).catch(()=>{});else await i.followUp({content,flags:64,allowedMentions:safe}).catch(()=>{});}else await reply(content).catch(()=>{});}
 return true;}
 async function restore(){for(const a of Object.values(records)){if(a.deleted||a.archived||(!a.message&&!a.pending))continue;try{await serial(async()=>{if(records[a.id]!==a||a.deleted||a.archived)return;if(a.notifiedCount===undefined)a.notifiedCount=a.answers.length;await syncPublic(a);a.pending=false;await persist();await deliver(a);});}catch(e){logAma('Restauration',e);}}}
 const retry=setInterval(()=>{if(!donneesChargees||arretEnCours)return;void serial(async()=>{for(const a of Object.values(records)){if(a.deleted)continue;if(a.pending&&a.channel){try{await syncPublic(a);a.pending=false;await persist();}catch(e){logAma('Publication différée',e);continue;}}if(a.message&&a.deliveryPending)await deliver(a);}}).catch(e=>logAma('Réessai',e));},60000);retry.unref();
 async function dashboardAction(job){
  if(!dashboardConsultations.validJob(job)||!job.op.startsWith('ama:'))return 'invalid';
  return serial(async()=>{
   let a=records[job.listId];
   if(job.op==='ama:create'){
    if(a)return a.dashboardJob===job.id?'success':'conflict';
    const d=job.data;
    const c=await fetchChannel(d.channel,dashboardConsultations.guild);
    if(c.id===inbox||forum(c)||c.type!==D.ChannelType.GuildText&&c.type!==D.ChannelType.GuildAnnouncement)return 'invalid';
    a={id:job.listId,guild:dashboardConsultations.guild,title:d.title.trim(),text:d.text.trim(),label:'Poser une question',color:0x5865f2,image:'',open:false,anon:true,single:d.single,channel:d.channel,answers:[],dashboardJob:job.id};
    records[a.id]=a;await persist();return 'success';
   }
   if(!a||a.guild!==dashboardConsultations.guild)return 'invalid';
   if(a.deleted){if(job.op==='ama:delete'&&a.dashboardJob===job.id){await persist();return 'success';}return 'invalid';}
   if(['ama:archive','ama:restore','ama:delete'].includes(job.op)){
    if(a.dashboardJob===job.id){await persist();return 'success';}
    if(dashboardConsultations.amaRevision(a)!==job.expected)return 'conflict';
    // Serialized with Discord modal submissions and admin actions. Never remove answers,
    // a live publication, or an unfinished publication (including forum threads).
    if(a.pending||((a.message||a.post)&&a.open)||(!a.message&&a.post))return 'invalid';
    if(job.op==='ama:restore'&&!a.archived||job.op==='ama:archive'&&a.archived)return 'invalid';
    if(job.op==='ama:delete'){
     if(!Array.isArray(a.answers)||a.answers.length!==0)return 'conflict';
     // Minimal persisted receipt: no questionnaire content or participant data.
     records[a.id]={id:a.id,guild:a.guild,deleted:true,dashboardJob:job.id};
    }else{
     a.archived=job.op==='ama:archive';a.open=false;a.lifecycleVersion=(a.lifecycleVersion||0)+1;a.dashboardJob=job.id;
    }
    await persist();return 'success';
   }
   if(a.archived)return 'invalid';
   const open=job.op==='ama:open';
   if(a.dashboardJob===job.id){if(a.open!==open)return 'conflict';}
   else{
    if(dashboardConsultations.amaRevision(a)!==job.expected)return 'conflict';
    if(!a.channel||a.channel===inbox||(!open&&!a.message))return 'invalid';
    await fetchChannel(a.post||a.channel,a.guild);
    a.open=open;a.pending=true;a.dashboardJob=job.id;
   }
   // Existing upsert uses the stable AMA marker and edits the original message on retry.
   if(a.pending||!a.message){await persist();await syncPublic(a);a.pending=false;await persist();}
   // The existing private report mechanism is independent of action success.
   await deliver(a);return 'success';
  });
 }
 return {handleMessage,handle,restore,dashboardAction,dashboardSnapshot:()=>dashboardConsultations.amaSnapshot(records),load(v){if(v!==undefined&&(!v||typeof v!=='object'||Array.isArray(v)))throw Error('Sauvegarde AMA invalide');records=v||{};},serialize:()=>records};
})();


// =========================
//           CHEH
// =========================

function checkCooldown(userId, cmd, seconds = 3) {
    const key = `${userId}_${cmd}`;
    const now = Date.now();
    if (cooldowns.has(key) && now - cooldowns.get(key) < seconds * 1000) return false;
    cooldowns.set(key, now);
    return true;
}
const CHEH_GIF = 'https://cdn.discordapp.com/attachments/1128032964924670053/1505363865137840180/cheh.gif';

// =========================
//     RECHERCHE PAR PSEUDO
// =========================

function findMemberByName(guild, query) {
    if (!guild) return { found: null, multiple: false, candidates: [] };
    const q = query.toLowerCase();

    const exact = guild.members.cache.filter(m =>
        (m.displayName && m.displayName.toLowerCase() === q) ||
        (m.user.username && m.user.username.toLowerCase() === q)
    );
    if (exact.size === 1) return { found: exact.first(), multiple: false, candidates: [] };
    if (exact.size > 1) {
        const candidates = exact.map(m => m.displayName ?? m.user.username);
        return { found: null, multiple: true, candidates };
    }

    const partial = guild.members.cache.filter(m =>
        (m.displayName && m.displayName.toLowerCase().includes(q)) ||
        (m.user.username && m.user.username.toLowerCase().includes(q))
    );
    if (partial.size === 0) return { found: null, multiple: false, candidates: [] };
    if (partial.size === 1) return { found: partial.first(), multiple: false, candidates: [] };
    const candidates = partial.map(m => m.displayName ?? m.user.username);
    return { found: null, multiple: true, candidates };
}

async function replyTemp(message, content, delaiSec = 6) {
    const msg = await message.reply(content).catch(() => null);
    if (msg) setTimeout(() => msg.delete().catch(() => {}), delaiSec * 1000);
    return msg;
}

const disambiguationCollectors = new Map();
async function askDisambiguation(message, guild, candidates, callback) {
    const key=message.channel.id+':'+message.author.id;
    if(arretEnCours || disambiguationCollectors.has(key)) return;
    const reservation={collector:null};disambiguationCollectors.set(key,reservation);
    try {
    const list = candidates.map(c => `* **${c}**`).join('\n');
    const prompt = await message.reply(`Il y a **${candidates.length}** personnes avec un pseudo similaire. Tu voulais parler de qui ? Essaie d'\u00eatre plus pr\u00e9cis.e !\n${list}`);

    const filter = m => m.author.id === message.author.id;
    if(arretEnCours){await prompt.delete().catch(()=>{});disambiguationCollectors.delete(key);return;}
    const collector = message.channel.createMessageCollector({ filter, time: 20000 });
    reservation.collector=collector;

    collector.on('collect', m => {
        const q = m.content.trim().toLowerCase();
        const match = candidates.find(c => c.toLowerCase() === q);
        if (match) {
            collector.stop('found');
            m.delete().catch(() => {});
            prompt.delete().catch(() => {});
            const member = guild.members.cache.find(mb =>
                (mb.displayName && mb.displayName === match) ||
                (mb.user.username && mb.user.username === match)
            );
            if (member && !arretEnCours) Promise.resolve().then(()=>callback(member.user)).catch(console.error);
        } else {
            const retry = candidates.map(c => `* **${c}**`).join('\n');
            message.reply(`Ce pseudo ne correspond pas exactement \u00e0 l'un des choix. Essaie encore !\n${retry}`)
                .then(msg => setTimeout(() => msg.delete().catch(() => {}), 5000));
            m.delete().catch(() => {});
        }
    });

    collector.on('end', (_, reason) => {
        if(disambiguationCollectors.get(key)===reservation)disambiguationCollectors.delete(key);
        if(reason==='shutdown'){prompt.delete().catch(()=>{});return;}
        if (reason !== 'found') {
            prompt.delete().catch(() => {});
            message.reply("Bon... On abandonne alors !").then(msg =>
                setTimeout(() => { msg.delete().catch(() => {}); message.delete().catch(() => {}); }, 3000)
            );
        }
    });
    } catch(error){if(disambiguationCollectors.get(key)===reservation)disambiguationCollectors.delete(key);throw error;}
}

async function runMessageCommandWithLoading(message, command) {
    if (!message.content?.trimStart().startsWith('!')) return command();

    let loadingMessage = null;
    let commandFinished = false;
    const timer = setTimeout(async () => {
        const sentMessage = await message.channel.send({
            content: '⏳ Je prépare le résultat, ça prend un peu plus de temps que prévu…',
            allowedMentions: { parse: [] }
        }).catch(() => null);

        // Si la commande s'est terminée pendant l'envoi, on supprime quand même
        // le message pour éviter qu'un indicateur de chargement reste orphelin.
        if (commandFinished) {
            await sentMessage?.delete().catch(() => {});
            return;
        }
        loadingMessage = sentMessage;
    }, 5000);

    const start=Date.now();
    try {
        const result=await command();
        if(result){const name=message.content.trim().split(/\s+/)[0].toLowerCase();if(/^![a-z0-9_-]{1,40}$/.test(name))perf315.metrics.record('command:'+name,Date.now()-start);}
        return result;
    } finally {
        commandFinished = true;
        clearTimeout(timer);
        if (loadingMessage) await loadingMessage.delete().catch(() => {});
    }
}

async function disableButtons(interaction) {
    try {
        const msg = interaction.message;
        const newRows = msg.components.map(row => {
            const newRow = new ActionRowBuilder();
            newRow.addComponents(row.components.map(btn => ButtonBuilder.from(btn).setDisabled(true)));
            return newRow;
        });
        await msg.edit({ components: newRows });
    } catch (e) { if (e?.code !== 10008) console.warn('[INDEX] Désactivation des boutons échouée :', e); }
}

// =========================
//     LISTENER MESSAGES
// =========================

    // Ping Notifs Shorts quand Gappy sort un nouveau TikTok

const memberAdminSessions = new Map();
function pruneMemberAdminSessions315(now=Date.now()){
 for(const [key,value] of memberAdminSessions)if(value.expires<=now)memberAdminSessions.delete(key);
}
const MEMBER_ADMIN_OWNER='436218312574107658';
function memberAdminSources(id){
 const direct=(obj,key=id)=>({get:()=>obj[key],set:v=>{obj[key]=v;},del:()=>delete obj[key]});
 const sources={activity:[['Messages cumulés',direct(topData.messages)]],games:[['Motus',direct(motusStats)],['Rébus',direct(rebusStats)],['Pendu',direct(penduStats)]],battle:[['Battle Pass',direct(battlePassData.joueurs||{})]],birthday:[['Anniversaire',direct(birthdayData.birthdays['720057528351850547']||{})]],moderation:[['Avertissements',direct(warnsData)]],tcg:[['Compte RegaDex',direct(tcgData.users)]],notifications:[['Notifications RegaDex',direct(tcgData.notifs||{})]],roulette:[]};
 for(const [name,map] of Object.entries(ROULETTE_ETATS))if(map instanceof Map)sources.roulette.push([name,{get:()=>map.get(id),set:v=>map.set(id,v),del:()=>map.delete(id)}]);
 for(const [label,obj] of [['Jour',dailyData],['Semaine',weeklyData],['Mois',monthlyData]])for(const [key,value] of Object.entries(obj).sort(([a],[b])=>b.localeCompare(a)))if(value&&typeof value==='object'&&Object.hasOwn(value,id))sources.activity.push([label+' '+(/^\d{4}-\d{2}-\d{2}$/.test(key)?key.slice(8,10)+'/'+key.slice(5,7):key),direct(value)]);
 return sources;
}
function memberAdminPayload(token,session){
 const {EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder}=require('discord.js');
 const sources=memberAdminSources(session.id),page=session.page||'home';
 const labels={roulette:'🎰 Roulette',tcg:'🃏 RegaDex',battle:'🎫 Battle Pass',activity:'📊 Activité',games:'🎮 Mini-jeux',birthday:'🎂 Anniversaire',moderation:'🛡️ Modération'};
 const embed=new EmbedBuilder().setColor(0xd4af37).setAuthor({name:session.name,iconURL:session.avatar}).setTitle('⚙️ Cacabot — Member Admin').setFooter({text:'Epsys-only • '+session.id}).setTimestamp();
 const btn=(action,label,emoji,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId('memberadmin:'+token+':'+action).setLabel(label).setEmoji(emoji).setStyle(style);
 const row=(...x)=>new ActionRowBuilder().addComponents(...x);
 const back=row(btn('home','Accueil','🏠',ButtonStyle.Primary),btn('close','Fermer','✖️'));
 const rows=[];
 const capsule=v=>'`'+String(v??'—').replace(/`/g,'′').slice(0,120)+'`';
 const metric=(label,v)=>'• **'+label+' :** '+capsule(v);
 const num=v=>Number(v||0).toLocaleString('fr-FR');
 const human=k=>({niveau:'Niveau',xp:'XP',streak:'Série',paliersReclames:'Paliers réclamés',until:'Expiration',charges:'Charges',count:'Quantité',victoires:'Victoires',parties:'Parties',points:'Points',reason:'Motif',date:'Date',actif:'Actif'}[k]||String(k).replace(/([a-z])([A-Z])/g,'$1 $2').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase()));
 const scalar=v=>typeof v==='boolean'?(v?'Oui':'Non'):typeof v==='number'?(v>1000000000000&&v<4102444800000?'<t:'+Math.floor(v/1000)+':f>':num(v)):v==null?'—':String(v);
 const format=v=>{if(v===undefined)return '*Aucune donnée enregistrée*';if(v===null||typeof v!=='object')return capsule(scalar(v));if(Array.isArray(v))return metric('Éléments',v.length)+(v.length?'\n'+v.slice(0,4).map((x,j)=>metric(String(j+1),typeof x==='object'?'Entrée enregistrée':scalar(x))).join('\n'):'');return Object.entries(v).slice(0,7).map(([k,x])=>metric(human(k),x&&typeof x==='object'?Object.keys(x).length+' éléments':scalar(x))).join('\n').slice(0,950)||'*Aucune donnée*';};
 if(page==='home'){
 const u=tcgData.users?.[session.id],bp=battlePassData.joueurs?.[session.id],m=motusStats[session.id]||{},r=rebusStats[session.id]||{},p=penduStats[session.id]||{};
 embed.setDescription('Panneau d’administration de **'+session.name+'**.\n\n👉 **Choisis le module à administrer.**\n-# *Les modifications concernent uniquement le membre sélectionné.*');
 const fields=[['🎰 ROULETTE',metric('États enregistrés',sources.roulette.filter(([,v])=>v.get()!==undefined).length)],['🃏 REGADEX',u?[metric('Points',num(u.points)),metric('Gemmes',num(u.gems)),metric('Cartes uniques',Object.keys(u.cards||{}).length)].join('\n'):'*Non inscrit*'],['🎫 BATTLE PASS',bp?[metric('Niveau',bp.niveau),metric('XP',num(bp.xp)),metric('Série',bp.streak||0)].join('\n'):'*Non inscrit*'],['📊 ACTIVITÉ',metric('Messages',num(topData.messages[session.id]))],['🎮 MINI-JEUX',[metric('Motus',m.victoires||0),metric('Rébus',r.victoires||0),metric('Pendu',p.victoires||0)].join('\n')],['🎂 ANNIVERSAIRE',format(sources.birthday[0][1].get())],['🛡️ MODÉRATION',metric('Données enregistrées',sources.moderation.filter(([,v])=>v.get()!==undefined).length)]];
 for(const [name,value] of fields)embed.addFields({name,value,inline:true});
 embed.addFields({name:'📋 INFORMATIONS DU MEMBRE',value:metric('Identifiant',session.id),inline:false});
 rows.push(row(btn('roulette','Roulette','🎰',ButtonStyle.Primary),btn('tcg','RegaDex','🃏',ButtonStyle.Primary),btn('battle','Battle Pass','🎫',ButtonStyle.Primary)),row(btn('activity','Activité','📊',ButtonStyle.Success),btn('games','Mini-jeux','🎮',ButtonStyle.Success),btn('birthday','Anniversaire','🎂',ButtonStyle.Success)),row(btn('moderation','Modération','🛡️')),row(btn('close','Fermer','✖️')));
 }else{
 if(page==='birthday'){
 const date=sources.birthday[0][1].get();
 embed.setDescription('Gestion de l’anniversaire de **'+session.name+'**.').addFields({name:'🎂 DATE D’ANNIVERSAIRE',value:date?capsule(date):'*Non renseignée*'});
 rows.push(row(btn('birthdayedit','Définir la date','🎂',ButtonStyle.Primary),btn('birthdaydelete','Supprimer la date','🗑️',ButtonStyle.Danger).setDisabled(!date)));
 if(session.confirm)rows.push(row(btn('birthdayconfirm','Confirmer la suppression','⚠️',ButtonStyle.Danger)));
 rows.push(back);return {embeds:[embed],components:rows,allowedMentions:{parse:[]}};
 }
  const entries=sources[page]||[], offset=session.offset||0, visible=entries.slice(offset,offset+6);
 embed.setDescription('**'+labels[page]+'**\n\nPanneau d’administration de **'+session.name+'**.\n\n'+(page==='roulette'||page==='tcg'||page==='notifications'?'Consultation uniquement ici : utilise les commandes spécialisées pour modifier ces états.':'Sélectionne une entrée pour la modifier ou la supprimer.'));
 for(const [name,v] of visible)embed.addFields({name:human(name).slice(0,256),value:format(v.get()),inline:true});
 if(!visible.length)embed.addFields({name:'Données',value:'Aucune entrée.'});
 if(!['roulette','tcg','notifications'].includes(page)&&visible.length)rows.push(row(new StringSelectMenuBuilder().setCustomId('memberadmin:'+token+':pick').setPlaceholder('Choisir une donnée').addOptions(visible.map(([name],j)=>({label:name.slice(0,100),value:String(offset+j)})))));
 if(entries.length>6)rows.push(row(btn('prev','Précédent','⬅️').setDisabled(offset===0),btn('next','Suivant','➡️').setDisabled(offset+6>=entries.length)));
 if(session.selected!==undefined&&!['roulette','tcg','notifications'].includes(page))rows.push(row(btn('edit','Modifier','✏️',ButtonStyle.Primary),btn('reset','Supprimer','🗑️',ButtonStyle.Danger)));
 if(session.confirm)rows.push(row(btn('confirm','Confirmer la suppression','⚠️',ButtonStyle.Danger)));
 rows.push(back);
 }
 return {embeds:[embed],components:rows,allowedMentions:{parse:[]}};
}
async function memberAdminMessage(message){
 if(!/^!memberadmin(?:\s|$)/i.test(message.content.trim()))return false;
 if(message.author.id!==MEMBER_ADMIN_OWNER||message.guild?.id!=='720057528351850547')return true;
 const q=message.content.trim().replace(/^!memberadmin\s*/i,'');
 if(!q){await message.reply('Utilisation : !memberadmin @membre, ID ou pseudo.');return true;}
 const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 let m=message.mentions.members.first();
 if(!m&&/^\d{17,20}$/.test(q))m=await message.guild.members.fetch(q).catch(()=>null);
 if(!m){const pool=new Map(message.guild.members.cache);const found=await message.guild.members.search({query:q.replace(/[^\p{L}\p{N} ]/gu,'').trim()||q,limit:100}).catch(()=>null);if(found)for(const [k,v] of found)pool.set(k,v);
 const needle=norm(q);const matches=[...pool.values()].filter(v=>needle&&[v.displayName,v.user.username,v.user.globalName].some(n=>norm(n).includes(needle)));
 const exact=matches.filter(v=>[v.displayName,v.user.username,v.user.globalName].some(n=>norm(n)===needle));
 if(exact.length===1)m=exact[0];else if(matches.length===1)m=matches[0];else if(matches.length){await message.reply({content:'Plusieurs membres : '+matches.slice(0,10).map(v=>v.displayName+' ('+v.id+')').join(', ')+'. Utilise un ID.',allowedMentions:{parse:[]}});return true;}}
 if(!m){await message.reply('Membre introuvable. Essaie son ID.');return true;}
 pruneMemberAdminSessions315();
 const token=Date.now().toString(36)+Math.random().toString(36).slice(2,8),session={id:m.id,name:m.displayName,avatar:m.displayAvatarURL({size:64}),expires:Date.now()+900000,page:'home'};
 memberAdminSessions.set(token,session);await message.reply(memberAdminPayload(token,session));return true;
}
const memberAdminBusy315=new Set();
async function memberAdminInteraction(i){
 if(!i.customId?.startsWith('memberadmin:')||i.user.id!==MEMBER_ADMIN_OWNER||i.guildId!=='720057528351850547')return memberAdminInteractionInner315(i);
 const token=i.customId.split(':')[1];
 if(memberAdminBusy315.has(token)){await i.reply({content:'Une modification est déjà en cours. Réessayez après sa fin.',flags:64});return true;}
 memberAdminBusy315.add(token);
 try{return await memberAdminInteractionInner315(i);}finally{memberAdminBusy315.delete(token);}
}
function memberAuditReasonModal(modal){
 const {ActionRowBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
 return modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('auditReason').setLabel('Motif administratif (facultatif)').setRequired(false).setMaxLength(250).setStyle(TextInputStyle.Paragraph)));
}
async function memberAuditSave(i,s,field,before,after,reason){
 let state='success';try{await saveAll();}catch{state='uncertain';}
 try{require('./admin-audit.js').record({id:i.id,actor:i.user.id,target:s.id,field,expected:before,value:after,reason,state});}catch{console.error('[AUDIT] Écriture locale impossible');}
 return state;
}
async function memberAdminInteractionInner315(i){
 if(!i.customId?.startsWith('memberadmin:'))return false;
 if(i.user.id!==MEMBER_ADMIN_OWNER||i.guildId!=='720057528351850547'){await i.reply({content:'Accès interdit.',flags:64});return true;}
 const [,token,action,modalPage,modalEntry]=i.customId.split(':'),s=memberAdminSessions.get(token);
 if(!s||s.expires<=Date.now()){memberAdminSessions.delete(token);await i.reply({content:'Menu expiré.',flags:64});return true;}
 if(['apply','deleteapply'].includes(action)&&(modalPage!==s.page||modalEntry!==String(s.selected))){await i.reply({content:'Ce formulaire ne correspond plus à la donnée sélectionnée. Rouvrez-le.',flags:64});return true;}
 const sources=memberAdminSources(s.id),entry=sources[s.page]?.[s.selected]?.[1];
 if(['birthdayedit','birthdaydelete','birthdayconfirm','birthdayapply','birthdayremove'].includes(action)){
 if(s.page!=='birthday'){await i.reply({content:'Action indisponible.',flags:64});return true;}
 if(action==='birthdayedit'){
 const {ModalBuilder,ActionRowBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
 const input=new TextInputBuilder().setCustomId('date').setLabel('Date d’anniversaire (JJ/MM)').setStyle(TextInputStyle.Short).setPlaceholder('25/12').setRequired(true).setMaxLength(5);
 const old=sources.birthday[0][1].get();if(typeof old==='string'&&old.length===5)input.setValue(old);
 await i.showModal(memberAuditReasonModal(new ModalBuilder().setCustomId('memberadmin:'+token+':birthdayapply').setTitle('Définir l’anniversaire').addComponents(new ActionRowBuilder().addComponents(input))));return true;
 }
 if(action==='birthdaydelete'){s.confirm=true;await i.update(memberAdminPayload(token,s));return true;}
 if(action==='birthdayconfirm'){if(!s.confirm){await i.reply({content:'Confirmation nécessaire.',flags:64});return true;}const {ModalBuilder}=require('discord.js');await i.showModal(memberAuditReasonModal(new ModalBuilder().setCustomId('memberadmin:'+token+':birthdayremove').setTitle('Supprimer l’anniversaire')));return true;}
 if(!i.isModalSubmit()||action==='birthdayremove'&&!s.confirm){await i.reply({content:'Action invalide.',flags:64});return true;}
 const reason=i.fields.getTextInputValue('auditReason').trim();
 const date=action==='birthdayapply'?i.fields.getTextInputValue('date').trim():null;
 if(date!==null){const m=/^(\d{2})\/(\d{2})$/.exec(date);const d=m&&new Date(Date.UTC(2000,Number(m[2])-1,Number(m[1])));if(!m||d.getUTCDate()!==Number(m[1])||d.getUTCMonth()+1!==Number(m[2])){await i.reply({content:'Date invalide. Format JJ/MM.',flags:64});return true;}}
 await i.deferUpdate();await saveAll();
 const dates=birthdayData.birthdays[i.guildId]??={};
 if(date===null)delete dates[s.id];else dates[s.id]=date;
 s.confirm=false;const state=await memberAuditSave(i,s,'Anniversaire', 'Date masquée',date===null?'Supprimée':'Modifiée',reason);await i.editReply(memberAdminPayload(token,s));if(state!=='success')await i.followUp({content:'Sauvegarde non confirmée. Consulte le journal.',flags:64});return true;
 }
 if(action==='close'){memberAdminSessions.delete(token);return closePersonalMenu(i);}
 if(action==='tcg'||action==='games'||action==='roulette'){
 await i.deferUpdate();
 const member=await i.guild.members.fetch(s.id).catch(()=>null);
 if(!member){await i.followUp({content:'Membre introuvable.',flags:64});return true;}
 if(action==='tcg'){await i.editReply(require('./tcg.js').buildMemberTcgAdmin(member));return true;}
 if(action==='roulette'){const r=require('./roulette.js');await i.editReply({embeds:[r.buildRouletteStatsSetEmbed(i.guild,s.id).setColor(0xd4af37)],components:r.buildRouletteStatsSetComponents(s.id)});return true;}
 const games=require('./minijeux.js');
 await i.editReply({embeds:[games.buildJeuPtsEmbed(i.guild,s.id)],components:games.buildJeuPtsComponents(s.id)});return true;
 }
 if(action==='home'||Object.hasOwn(sources,action)){s.page=action;s.offset=0;delete s.selected;s.confirm=false;}
 else if(action==='next'||action==='prev'){s.offset=Math.max(0,(s.offset||0)+(action==='next'?6:-6));delete s.selected;s.confirm=false;}
 else if(action==='pick'&&i.isStringSelectMenu()){s.selected=Number(i.values[0]);s.confirm=false;}
 else if(['edit','reset','confirm','apply','deleteapply'].includes(action)){
 if(!entry||['roulette','tcg','notifications'].includes(s.page)){await i.reply({content:'Action indisponible.',flags:64});return true;}
 if(action==='reset')s.confirm=true;
 else if(action==='edit'){
 const {ModalBuilder,ActionRowBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');const old=entry.get();
 if(typeof old!=='number'&&typeof old!=='string'){await i.reply({content:'Cette donnée structurée ne peut pas être modifiée directement.',flags:64});return true;}
 const modal=new ModalBuilder().setCustomId('memberadmin:'+token+':apply:'+s.page+':'+s.selected).setTitle('Modifier la valeur').addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('value').setLabel('Nouvelle valeur').setStyle(TextInputStyle.Short).setValue(String(old).slice(0,4000))));await i.showModal(memberAuditReasonModal(modal));return true;
 }else if(action==='confirm'&&s.confirm){const {ModalBuilder}=require('discord.js');await i.showModal(memberAuditReasonModal(new ModalBuilder().setCustomId('memberadmin:'+token+':deleteapply:'+s.page+':'+s.selected).setTitle('Confirmer la suppression')));return true;}
 else if(action==='deleteapply'&&s.confirm&&i.isModalSubmit()){const reason=i.fields.getTextInputValue('auditReason').trim();await i.deferUpdate();await saveAll();entry.del();s.confirm=false;const state=await memberAuditSave(i,s,'Member Admin · '+s.page,'Donnée présente','Supprimée',reason);await i.editReply(memberAdminPayload(token,s));if(state!=='success')await i.followUp({content:'Sauvegarde non confirmée.',flags:64});return true;}
 else if(action==='apply'&&i.isModalSubmit()){const reason=i.fields.getTextInputValue('auditReason').trim();const old=entry.get(),raw=i.fields.getTextInputValue('value'),v=typeof old==='number'?Number(raw):raw;if((typeof old!=='number'&&typeof old!=='string')||(typeof old==='number'&&(!Number.isSafeInteger(v)||v<0))){await i.reply({content:'Valeur invalide.',flags:64});return true;}await i.deferReply({flags:64});await saveAll();entry.set(v);const state=await memberAuditSave(i,s,'Member Admin · '+s.page,typeof old==='number'?old:'Valeur masquée',typeof v==='number'?v:'Valeur masquée',reason);await i.editReply(state==='success'?'Modification enregistrée.':'Sauvegarde non confirmée. Consulte le journal.');return true;}
 }
 await i.update(memberAdminPayload(token,s));return true;
}

    client.on('messageCreate', async (message) => {
        if (!donneesChargees || arretEnCours) return;

        recordCommunityMessage(dashboardCommunity,message);
        if(message.guildId==='720057528351850547'&&message.author.bot){
            const date=getTodayKey(),id=message.author.id;
            if(dashboardBotActivity.date!==date){dashboardBotActivity.date=date;dashboardBotActivity.today={};}
            if(Object.hasOwn(dashboardBotActivity.total,id)||Object.keys(dashboardBotActivity.total).length<1000){
                dashboardBotActivity.total[id]=Math.min(1000000000,(dashboardBotActivity.total[id]||0)+1);
                dashboardBotActivity.today[id]=Math.min(1000000000,(dashboardBotActivity.today[id]||0)+1);
            }
        }
        if (message.author.id === client.user.id) {
            topData.messages['1503495713097519355'] = (topData.messages['1503495713097519355'] || 0) + 1;
            return;
        }
        if (message.author.bot) return;

        // Rend les commandes tolérantes aux accents, à la casse et aux espaces
        // placés après le point d'exclamation, dans tous les modules.
        if (message.content.trimStart().startsWith('!')) {
            message = new Proxy(message, {
                get(target, property) {
                    if (property === 'content') {
                        const content = Reflect.get(target, property, target);
                        const match = content.match(/^\s*!\s*([^\s]+)([\s\S]*)$/);
                        if (!match) return content;
                        const command = match[1].normalize('NFD')
                            .replace(/[\u0300-\u036f]/g, '')
                            .toLowerCase();
                        return '!' + command + match[2].replace(/^\s+/, ' ');
                    }
                    const value = Reflect.get(target, property, target);
                    return typeof value === 'function' ? value.bind(target) : value;
                }
            });
        }

        if(message.content.trim()==='!perf'){
            if(message.author.id===EPSYS_ID)await perfPanel315.open(message,perfOptions315());
            return;
        }
        if (await ama315.handleMessage(message)) return;
        if (await memberAdminMessage(message)) return;
        if (await handlePlayMessage(message)) return;

        if (await handlePurgatoryMessage(message)) return;

        // Surveillance des threads d'échange RegaDex (activité 24h & blocage des tiers)
        if (await runMessageCommandWithLoading(message, () => handleTcgTradeThreadMessage(message))) return;

        // Commande prioritaire Rolembed (Epsys-only)
        if (message.content.trim().toLowerCase().startsWith('!rolembed')) {
            if (await runMessageCommandWithLoading(message, () => handleRolembedMessage(message))) return;
        }

        // =========================
        //  COMMANDE DIAGNOSTIC (EPSYS)
        // =========================
        const commandeDiagnostic = message.content.trim().toLowerCase();

        if (
            commandeDiagnostic === '!diag minijeux' ||
            commandeDiagnostic === '!diag roulette' ||
            commandeDiagnostic === '!diag tcg'
        ) {
            if (message.author.id !== '436218312574107658') return;

            const type = commandeDiagnostic.split(' ')[1];

            await message.reply(
                construireDiagnosticSpecialise(type, message.author.id)
            );
            return;
        }

        if (commandeDiagnostic === '!diag' || commandeDiagnostic === '!cacatest') {
            if (message.author.id !== '436218312574107658') return;

            const sent = await message.reply('🔍 **Diagnostic de Cacabot en cours...** Analyse de tous les modules...');

            const modules = [
                { nom: 'Roulette', obj: typeof handleRouletteMessage === 'function' && typeof ROULETTE_ETATS === 'object' },
                // [SET 2] >= 109 reste valide quand les cartes du Set 2 s'ajouteront
                { nom: 'RegaDex (TCG)', obj: typeof handleTcgMessage === 'function' && typeof getTcgCardsCount === 'function' && getTcgCardsCount() >= 109 },
                { nom: 'Tools & Utilitaires', obj: typeof handleToolsMessage === 'function' && typeof handleToolsSlash === 'function' },
                { nom: 'Minijeux (Motus/Rébus)', obj: typeof handleMotusMessage === 'function' && typeof handleRebusMessage === 'function' },
                { nom: 'Pendu Quotidien', obj: typeof handlePenduMessage === 'function' },
                { nom: 'Suggestions', obj: typeof handleSuggestionMessage === 'function' },
                { nom: 'Anniversaires', obj: typeof handleAnniversaireMessage === 'function' && typeof getGuildBirthdays === 'function' },
                { nom: 'Citations (Quotes)', obj: typeof handleQuotesMessage === 'function' && Array.isArray(quotesData) },
                { nom: 'Bienvenue (Canvas)', obj: typeof handleWelcomeMessage === 'function' },
                { nom: 'YouTube', obj: typeof handleYoutubeMessage === 'function' },
                { nom: 'Embeds (Epsys)', obj: typeof handleEmbedMessage === 'function' },
                { nom: 'Social & Jeux', obj: typeof handleSocialMessage === 'function' },
                { nom: 'Interactions', obj: typeof handleInteractionMessage === 'function' },
                { nom: 'Help', obj: typeof handleHelpMessage === 'function' }
            ];

            const rapport = [];
            let modulesOk = 0;
            for (const m of modules) {
                if (m.obj) {
                    rapport.push(`✅ **${m.nom}** : Opérationnel`);
                    modulesOk++;
                } else {
                    rapport.push(`❌ **${m.nom}** : Incomplet ou non importé`);
                }
            }

            const backupChan = client.channels.cache.get(BACKUP_CHANNEL_ID);
            const backupOk = backupChan ? '✅ Connecté' : '❌ Salon introuvable';

            let meteoOk = '❌ Déconnecté';
            try {
                const resMeteo = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=Paris&count=1&language=fr&format=json');
                if (resMeteo.ok) meteoOk = '✅ Opérationnel';
            } catch (e) {
                meteoOk = '⚠️ Timeout';
            }

            let twitchOk = '❌ Déconnecté';
            try {
                const resTwitch = await fetch('https://decapi.me/twitch/uptime/epsys_');
                if (resTwitch.ok) twitchOk = '✅ Opérationnel';
            } catch (e) {
                twitchOk = '⚠️ Timeout';
            }

            const ramMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
            const wsPing = client.ws.ping;
            const diffSave = lastsaveSaveTime ? `${Math.floor((Date.now() - lastsaveSaveTime) / 60000)} min` : 'Jamais';
            const totalMembres = client.guilds.cache.get('720057528351850547')?.memberCount ?? 0;

            const toutOk = modulesOk === modules.length;
            const embedDiag = new EmbedBuilder()
                .setColor(toutOk ? 0x2ecc71 : 0xe67e22)
                .setTitle('🩺 Cacabot • Tableau de santé')
                .setDescription(
                    `${toutOk ? '🟢 **Modules chargés avec succès**' : '🟠 **Certains modules sont à vérifier**'}\n` +
                    `**${modulesOk}/${modules.length} contrôles structurels validés**`
                )
                .addFields(
                    {
                        name: '🧩 Modules disponibles',
                        value: rapport.join('\n'),
                        inline: false
                    },
                    {
                        name: '💾 Persistance et services',
                        value: `**Sauvegarde :** ${backupOk} (dernière : ${diffSave})\n` +
                            `**Météo :** ${meteoOk}\n**Twitch :** ${twitchOk}`,
                        inline: false
                    },
                    {
                        name: '📡 Performances',
                        value: `**Discord :** ${wsPing} ms\n**Mémoire :** ${ramMb} Mo\n` +
                            `**Membres :** ${totalMembres}`,
                        inline: true
                    },
                    {
                        name: 'ℹ️ À savoir',
                        value: 'Ces indicateurs vérifient la présence des modules et la disponibilité ' +
                            'des services, pas toutes les fonctionnalités en conditions réelles.',
                        inline: false
                    }
                )
                .setFooter({ text: `Version ${getVersionString()} • Node.js ${process.version} • Dokploy` })
                .setTimestamp();

            await sent.edit({ content: null, embeds: [embedDiag] });
            return;
        }

        // Sentinelles, conversion de liens & surveillance
        if (await runMessageCommandWithLoading(message, () => handleWatcherMessage(message))) return;

        // =========================
        //   SALON DÉCODEUR D'EMOJIS
        // =========================
        if (await runMessageCommandWithLoading(message, () => handleRebusMessage(message, null, client, { findMemberByName }))) return;

        // =========================
        //     SALON MOTUS DU JOUR
        // =========================
        if (await runMessageCommandWithLoading(message, () => handleMotusMessage(message, null, client, { findMemberByName }))) return;

        // =========================
        //   SALON PENDU QUOTIDIEN
        // =========================
        if (await runMessageCommandWithLoading(message, () => handlePenduMessage(message, null, client, { findMemberByName }))) return;

    // =========================
    //   SÉCURITÉ & MODÉRATION
    // =========================
    if (await runMessageCommandWithLoading(message, () => handleSecurityMessage(message))) return;

    // =========================
    //   COMMANDES ROULETTE
    // =========================
    if (await runMessageCommandWithLoading(message, () => handleRouletteMessage(message, null, client, { findMemberByName, askDisambiguation }))) return;

    // Ping Cacabot seul -> "Quoi ? (Feur)" (Silencieux - ignoré si malus textuel pour éviter de répondre à un message supprimé)
    const strippedMsg = message.content.replace(/<@!?1503495713097519355>/g, '').trim();
    if (!isChannelMuted(message.channel.id) && message.content.includes('1503495713097519355') && strippedMsg.length === 0) {
        if (aMalusTextuelActif(message.author.id, message.channel)) return;
        const finAf = rouletteAntiFeurUntil.get(message.author.id);
        if (finAf && Date.now() < finAf) {
            const d = (rouletteAntiFeurDodges.get(message.author.id) || 0) + 1;
            rouletteAntiFeurDodges.set(message.author.id, d);
            if (d >= 5) deverrouillerSucces(message.author.id, 'tete-dure', message.channel);
            trackBattlePassProgress(message.author.id, 'feur_dodge', 1);
            return message.react('🛡️').catch(() => {});
        }
        return message.reply({ content: 'Quoi ? (Feur)', flags: [MessageFlags.SuppressNotifications], allowedMentions: { repliedUser: false } });
    }

    // Cheh (Silencieux - ignoré si malus textuel)
    const cleanedCheh = message.content.toLowerCase().trim();
    if (!isChannelMuted(message.channel.id) && pendingCheh.has(message.channel.id) && (cleanedCheh.includes('ntm') || cleanedCheh.includes('tg') || cleanedCheh.includes('nique ta') || cleanedCheh.includes('ta gueule') || cleanedCheh.includes('jte bz') || cleanedCheh.includes('bztmr') || cleanedCheh.includes('va te faire enculer') || cleanedCheh.includes('la ferme') || cleanedCheh.includes('tais-toi') || cleanedCheh.includes('mange tes'))) {
        pendingCheh.delete(message.channel.id);
        if (aMalusTextuelActif(message.author.id, message.channel)) return;
        return message.reply({ content: CHEH_GIF, flags: [MessageFlags.SuppressNotifications], allowedMentions: { repliedUser: false } });
    }

    // Comptage messages pour !top & Capteur Central Battle Pass
    if (message.guild && message.guild.id === '720057528351850547') {
        const uid = message.author.id;
        if (!topData.messages[uid]) topData.messages[uid] = 0;
        topData.messages[uid]++;

        const rawLower = message.content.trim().toLowerCase();
        const cmdPass = rawLower.split(/\s+/)[0];

        // Points RegaDex (1 pt tous les 10 messages naturels, tous salons confondus)
        if (!message.content.trim().startsWith('!')) {
            trackTcgMessagePoint(uid, message.member);
        }

        // 1. Quête messages simples avec métadonnées de salon et d'état
        if (message.content.trim().length >= 4 && !message.content.startsWith('!')) {
            const hasCooldown = (ROULETTE_ETATS.cooldowns?.get(uid) > Date.now());
            const hasCouronne = (ROULETTE_ETATS.couronne?.get(uid) > Date.now());
            trackBattlePassProgress(uid, 'message', 1, {
                channelId: message.channel.id,
                hasCooldown,
                hasCouronne
            });
            
            // Quête : parler sous un malus textuel
            const transfosMembre = ROULETTE_ETATS.transfos.get(uid);
            const aMalusActif = (transfosMembre && Object.keys(transfosMembre).length > 0) ||
                                (ROULETTE_ETATS.uwu.get(uid) > Date.now()) ||
                                (ROULETTE_ETATS.lettreInterdite.get(uid)?.until > Date.now()) ||
                                (ROULETTE_ETATS.emoji.get(uid) > Date.now()) ||
                                (ROULETTE_ETATS.leet.get(uid) > Date.now());
            if (aMalusActif && !estSalonExcluMalusTexte(message.channel)) {
                trackBattlePassProgress(uid, 'malus_msg', 1);
            }
        }

        // 2. Quêtes d'interactions & commandes (capturées AVANT que les sous-modules ne fassent return)
        if (['!kiss', '!hug', '!danse', '!dance', '!bisou', '!calin'].includes(cmdPass)) {
            trackBattlePassProgress(uid, 'interact_gentil', 1);
        } else if (['!punch', '!bang', '!insult', '!frappe', '!tir', '!pan'].includes(cmdPass)) {
            trackBattlePassProgress(uid, 'interact_combat', 1);
        } else if (['!horoscope', '!destin'].includes(cmdPass)) {
            trackBattlePassProgress(uid, 'oracle', 1);
        } else if (['!epsys', '!bougetoi', '!montage', '!video', '!lavideo'].includes(cmdPass)) {
            trackBattlePassProgress(uid, 'epsys_cmd', 1);
        } else if (['!quote', '!citation'].includes(cmdPass)) {
            trackBattlePassProgress(uid, 'quote', 1);
        } else if (['!jailaref', '!palaref', '!glaref', '!gref', '!pref'].includes(cmdPass)) {
            trackBattlePassProgress(uid, 'ref', 1);
        } else if (message.channel.id === MOTUS_CHANNEL_ID && rawLower.length >= 5 && rawLower.length <= 8) {
            trackBattlePassProgress(uid, 'minijeu_essai', 1);
            trackBattlePassProgress(uid, 'minijeu_part', 1);
        }

        // Comptage des messages avant sauvegarde
        messagesSinceLastsaveSave++;

        const todayKey = getTodayKey();
        if (!dailyData[todayKey]) dailyData[todayKey] = {};
        if (!dailyData[todayKey][uid]) dailyData[todayKey][uid] = 0;
        dailyData[todayKey][uid]++;

        const weekKey = getWeekKey();
        if (!weeklyData[weekKey]) weeklyData[weekKey] = {};
        if (!weeklyData[weekKey][uid]) weeklyData[weekKey][uid] = 0;
        weeklyData[weekKey][uid]++;

        const monthKey = getMonthKey();
        if (!monthlyData[monthKey]) monthlyData[monthKey] = {};
        if (!monthlyData[monthKey][uid]) monthlyData[monthKey][uid] = 0;
        monthlyData[monthKey][uid]++;
                // Sauvegarde après mise à jour de tous les compteurs
        if (messagesSinceLastsaveSave >= 75) {
            messagesSinceLastsaveSave = 0;

            saveAll().catch(err => {
                console.error(
                    '❌ Sauvegarde des 75 messages échouée :',
                    err
                );
            });
        }
    }

    const isExplicitCommand = message.content.trim().startsWith('!');
    const sousMalusTexte = !isExplicitCommand && aMalusTextuelActif(message.author.id, message.channel);
    const { response, antiFeur: estRepliqueAntiFeur } = (FEUR_IMMUNE.includes(message.author.id) || sousMalusTexte)
        ? { response: null, antiFeur: false }
        : await getResponseDetails(message.content);

    if (isChannelMuted(message.channel.id) && !isExplicitCommand) {
        return;
    }

    // Si ce n'est pas une réplique réflexe ET que ce n'est pas une commande commençant par !, on ignore
    if (!response && !isExplicitCommand) return;

// Commandes RegaDex TCG (!regadex, !rgdx, !tcg, !booster, !classeur, !carte, !trade...)
    if (await runMessageCommandWithLoading(message, () => handleTcgMessage(message, { findMemberByName, askDisambiguation }))) return;

// Commandes Battle Pass (!bp, !pass)
    if (await runMessageCommandWithLoading(message, () => handleBattlePassMessage(message, { findMemberByName, askDisambiguation }))) return;

    // Commandes YouTube (!youtube, !last, !stats)
    if (await runMessageCommandWithLoading(message, () => handleYoutubeMessage(message, response))) return;

    // !animal
    if (await runMessageCommandWithLoading(message, () => handleAnimalMessage(message, response, client, { findMemberByName, askDisambiguation }))) return;

    // Commandes Bienvenue (!welcome, !bienvenue)
    if (await runMessageCommandWithLoading(message, () => handleWelcomeMessage(message, response))) return;

    // Commandes Suggestions (!suggestion, !suggest, !sugg)
    if (await runMessageCommandWithLoading(message, () => handleSuggestionMessage(message, response))) return;

    // Commandes sociales (!lovecalc, !topchef, !flip, !blague, !question, !sylvain, !bougetoi)
    if (await runMessageCommandWithLoading(message, () => handleSocialMessage(message, response, client, { findMemberByName, askDisambiguation }))) return;

    if (await runMessageCommandWithLoading(message, () => handleInteractionMessage(message, response, client, { findMemberByName, askDisambiguation }))) return;

    // Commandes Motus (!motus, !motustats)
    if (await runMessageCommandWithLoading(message, () => handleMotusMessage(message, response, client, { findMemberByName }))) return;

    // Commandes Rébus (!rebus, !rebusstats)
    if (await runMessageCommandWithLoading(message, () => handleRebusMessage(message, response, client, { findMemberByName }))) return;

    // Commandes Quotes (!quote, !citation)
    if (await runMessageCommandWithLoading(message, () => handleQuotesMessage(message, response))) return;

    // Commandes Anniversaire (!anniversaire, !anniversairetest)
    if (await runMessageCommandWithLoading(message, () => handleAnniversaireMessage(message, response))) return;

    // Commandes Activité (!profil, !avatar, !actif, !top, !setmessages)
    if (await runMessageCommandWithLoading(message, () => handleActivityMessage(message, response))) return;

    // hé petit (Silencieux)
    if (response?.needsHePetit) {
        await message.reply({ files: ['./Assets/GIF/monty.gif'], flags: [MessageFlags.SuppressNotifications], allowedMentions: { repliedUser: false } });
        await message.channel.send({ files: ['./Assets/Audio/hé petit.mp3'], flags: [MessageFlags.SuppressNotifications] });
        return;
    }

    // jtm cacabot (Silencieux)
    if (response?.needsJtm) {
        const auteurNom = message.member?.displayName ?? message.author.username;
        return message.reply({ content: `Moi aussi jtm **${auteurNom}** ❤️`, flags: [MessageFlags.SuppressNotifications], allowedMentions: { repliedUser: false } });
    }

    // !horoscope
    if (response?.needsHoroscope) {
        await executeHoroscope(message, client, response);
        return;
    }

    // !save
    if (response?.needsSave) {
        if (message.author.id !== '436218312574107658') return;

        try {
            await saveAll();

            return message.reply(
                '💾 Sauvegarde forcée effectuée avec succès !'
            );
        } catch (err) {
            console.error(
                '❌ Échec de la sauvegarde forcée :',
                err
            );

            return message.reply(
                '❌ Impossible de sauvegarder les données actuellement. ' +
                'Vérifie le salon de sauvegarde Discord et les logs de Cacabot.'
            ).catch(() => {});
        }
    }

    // !helpx
    if (await runMessageCommandWithLoading(message, () => handleHelpMessage(message, response))) return;

    // Commandes Utilitaires (!pomodoro, !rappel, !prune, !ping, !meteo, !botinfo, !serveur, !say, !edit, !aternos)
    if (await runMessageCommandWithLoading(message, () => handleToolsMessage(message, response, client))) return;

    // !lastsave
    if (response?.needsLastsave) {
        if (message.author.id !== '436218312574107658') return;
        if (!lastsaveSaveTime) return message.reply('Aucune sauvegarde effectu\u00e9e depuis le d\u00e9marrage.');
        const diff = Date.now() - lastsaveSaveTime;
        const mins = Math.floor(diff / 60000);
        const secs = Math.floor((diff % 60000) / 1000);
        const dateStr = lastsaveSaveTime.toLocaleString('fr-FR', { timeZone: 'Europe/Paris' });
        return message.reply(`\ud83d\udcbe Derni\u00e8re sauvegarde : **${dateStr}** (il y a ${mins}min ${secs}s)`);
    }

    // !embed (Epsys-only)
    if (await runMessageCommandWithLoading(message, () => handleEmbedMessage(message, response, client))) return;

    // !question est pris en charge par handleSocialMessage

    // Réponse texte simple (100% silencieuse)
    if (response && typeof response === "object" && response.files) {
        return message.reply({ 
            files: response.files,
            flags: [MessageFlags.SuppressNotifications],
            allowedMentions: { repliedUser: false }
        });
    }

    if (typeof response === "string") {
        if (response.trim().length === 0) return;

        // Répliques réflexes (feur, stiti, bril, etc.) : 1 fois sur 3 seulement
        const estUrl = /^https?:\/\//i.test(response.trim());
        if (!isExplicitCommand && !estUrl && Math.random() >= 1 / 3) return;

        const finAntiFeur = rouletteAntiFeurUntil.get(message.author.id);

        // Le bouclier Anti-Feur ne s'active que sur les répliques réflexes (quoi, qui, oui, non...), jamais sur les commandes avec !
        if (!isExplicitCommand && estRepliqueAntiFeur && finAntiFeur && Date.now() < finAntiFeur) {
            const d = (rouletteAntiFeurDodges.get(message.author.id) || 0) + 1;
            rouletteAntiFeurDodges.set(message.author.id, d);
            if (d >= 5) deverrouillerSucces(message.author.id, 'tete-dure', message.channel);
            return message.react('🛡️').catch(() => {});
        }
        const autoReplyMsg = await message.reply({ 
            content: response,
            flags: [MessageFlags.SuppressNotifications],
            allowedMentions: { repliedUser: false }
        });
        if (pendingCheh.has(message.channel.id)) clearTimeout(pendingCheh.get(message.channel.id).timeout);
        const chehTimeout = setTimeout(() => { pendingCheh.delete(message.channel.id); }, 10000);
        pendingCheh.set(message.channel.id, { timeout: chehTimeout, replyMsg: autoReplyMsg });
        return;
    }
});



    // =========================
    //     DIAGNOSTICS SPÉCIALISÉS
    // =========================

function lireNombreCartesDiagnostic() {
    try {
        if (typeof getTcgCardsCount !== 'function') return 'Indisponible';

        const total = getTcgCardsCount();
        return Number.isFinite(total) ? total : 'Indisponible';
    } catch (error) {
        console.error('[DIAG TCG] Lecture du catalogue impossible :', error);
        return 'Indisponible';
    }
}

const DIAG_OWNER_ID = '436218312574107658';
const DIAG_REDEPLOY_PREFIX = 'diag_redeploy:';

function construireBoutonsRedeploiement() {
    return [new ActionRowBuilder().addComponents(
        ...[
            ['minijeux', 'Mini-jeux', '🎮'],
            ['roulette', 'Roulette', '🎰'],
            ['tcg', 'RegaDex', '🃏']
        ].map(([type, label, emoji]) =>
            new ButtonBuilder()
                .setCustomId(DIAG_REDEPLOY_PREFIX + type)
                .setLabel(label)
                .setEmoji(emoji)
                .setStyle(ButtonStyle.Secondary)
        )
    )];
}

async function retirerAnciensBoutonsRedeploiement(salon, nouveauMessageId) {
    // Limité aux 100 derniers messages, sans suppression ni édition
    // d'autres contenus que les composants de nos annonces.
    try {
        const recents = await salon.messages.fetch({ limit: 100 });
        for (const msg of recents.values()) {
            if (
                msg.id === nouveauMessageId ||
                msg.author?.id !== salon.client.user?.id ||
                !msg.content?.includes('Mise à jour faite, je suis de retour !') ||
                !msg.components?.some(row =>
                    row.components?.some(component =>
                        component.customId?.startsWith(DIAG_REDEPLOY_PREFIX)
                    )
                )
            ) continue;
            await msg.edit({ components: [] }).catch(error =>
                console.warn('[DIAG] Retrait des anciens boutons impossible :', error)
            );
        }
    } catch (error) {
        console.warn('[DIAG] Recherche des anciennes annonces impossible :', error);
    }
}

function construireDiagnosticSpecialise(type, ownerId) {
    const diagnostics = {
        minijeux: {
            titre: '🎮 Diagnostic des mini-jeux',
            controles: [
                ['Module Motus', typeof handleMotusMessage === 'function'],
                ['Module Rébus', typeof handleRebusMessage === 'function'],
                ['Module Pendu', typeof handlePenduMessage === 'function'],
                ['Restauration Rébus', typeof restaurerSessionRebus === 'function'],
                ['État Rébus', typeof isRebusSessionActive === 'function']
            ],
            informations: [
                `Rébus actif : **${isRebusSessionActive() ? 'Oui' : 'Non'}**`,
                `Session Rébus sauvegardée : **${rebusSessionData?.active ? 'Active' : 'Inactive'}**`,
                `Rébus en pause : **${rebusSessionData?.enPause ? 'Oui' : 'Non'}**`,
                `Transition Rébus : **${rebusSessionData?.transition || 'Aucune'}**`,
                `Manche Rébus : **${rebusSessionData?.manche || 0}/5**`,
                `Échéance Rébus : **${rebusSessionData?.limite16hTimestamp ? `<t:${Math.floor(rebusSessionData.limite16hTimestamp / 1000)}:F>` : 'Aucune'}**`,
                `Motus : **${!motusData?.mot ? 'Aucune partie chargée' : motusData.termine ? 'Terminé' : motusData.expireAt > Date.now() ? 'En cours' : 'Expiré'}**`,
                `Pendu : **${!penduData?.mot ? 'Aucune partie chargée' : penduData.termine ? 'Terminé' : penduData.expireAt > Date.now() ? 'En cours' : 'Expiré'}**`
            ]
        },
        roulette: {
            titre: '🎰 Diagnostic Roulette',
            controles: [
                ['Module Roulette', typeof handleRouletteMessage === 'function'],
                ['Boutons Roulette', typeof handleRouletteButton === 'function'],
                ['Restauration notifications', typeof restaurerNotifsRoulette === 'function'],
                ['États persistants', typeof ROULETTE_ETATS === 'object' && ROULETTE_ETATS !== null]
            ],
            informations: [
                `Salon Roulette : <#1553954760900608091>`,
                `Sauvegarde chargée : **${donneesChargees ? 'Oui' : 'Non'}**`,
                `Latence Discord : **${client.ws.ping} ms**`
            ]
        },
        tcg: {
            titre: '🃏 Diagnostic RegaDex',
            controles: [
                ['Module TCG', typeof handleTcgMessage === 'function'],
                ['Interactions TCG', typeof handleTcgInteraction === 'function'],
                ['Catalogue chargé', typeof getTcgCardsCount === 'function' && lireNombreCartesDiagnostic() >= 109],
                ['Sauvegarde utilisateurs', !!tcgData?.users],
                ['Sauvegarde échanges', !!tcgData?.activeTrades]
            ],
            informations: [
                `Cartes cataloguées : **${lireNombreCartesDiagnostic()}**`,
                `Profils enregistrés : **${Object.keys(tcgData?.users || {}).length}**`,
                `Sauvegarde chargée : **${donneesChargees ? 'Oui' : 'Non'}**`
            ]
        }
    };

    const diag = diagnostics[type] || diagnostics.minijeux;
    const controlesOk = diag.controles.filter(([, ok]) => ok).length;

    const complet = controlesOk === diag.controles.length;
    const embed = new EmbedBuilder()
        .setColor(complet ? 0x2ecc71 : 0xe67e22)
        .setTitle(diag.titre)
        .setDescription(
            `${complet ? '🟢 **Tous les contrôles sont validés**' : '🟠 **Attention : certains contrôles ont échoué**'}\n` +
            `**${controlesOk} / ${diag.controles.length} vérifications réussies**`
        )
        .addFields(
            {
                name: '🛡️ Vérifications des modules',
                value: diag.controles.map(([nom, ok]) =>
                    `${ok ? '🟢' : '🔴'} **${nom}** — ${ok ? 'Disponible' : 'À vérifier'}`
                ).join('\n'),
                inline: false
            },
            {
                name: '📊 État actuel',
                value: diag.informations.join('\n'),
                inline: false
            },
            {
                name: 'ℹ️ Lecture du diagnostic',
                value: '🟢 Disponible = module chargé. 🔴 À vérifier = contrôle non validé. ' +
                    'Cela ne remplace pas un test fonctionnel en conditions réelles.',
                inline: false
            }
        )
        .setFooter({ text: `Cacabot ${getVersionString()} • Diagnostic ${type} • Actualisé` })
        .setTimestamp();

    const navigation = new ActionRowBuilder().addComponents(
        ...[
            ['minijeux', 'Mini-jeux', '🎮'],
            ['roulette', 'Roulette', '🎰'],
            ['tcg', 'RegaDex', '🃏']
        ].map(([id, label, emoji]) =>
            new ButtonBuilder()
                .setCustomId(`diag_special:${ownerId}:${id}`)
                .setLabel(label)
                .setEmoji(emoji)
                .setStyle(id === type ? ButtonStyle.Primary : ButtonStyle.Secondary)
                .setDisabled(id === type)
        )
    );

    const fermeture = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`diag_special:${ownerId}:fermer`)
            .setLabel('Fermer')
            .setEmoji('🔒')
            .setStyle(ButtonStyle.Danger)
    );

    return {
        embeds: [embed],
        components: [navigation, fermeture],
        allowedMentions: { parse: [] }
    };
}

    // =========================
    //     LISTENER INTERACTIONS
    // =========================

const interactionGuard315=require('./interaction-guard.js').createInteractionGuard();
client.on('interactionCreate', async (interaction) => {
const reservation315=interactionGuard315.begin(interaction);
if(reservation315.state==='replay'){perf315.metrics.record('error:duplicate-replay',0);return;}
const rejectionFeedback315=reservation315.state!=='accepted'?interactionGuard315.reserveFeedback():null;
if(reservation315.state!=='accepted'&&!rejectionFeedback315){
    perf315.metrics.record('error:interaction-saturated',0);return;
}
const finishPerf315=perf315.observeInteraction(interaction);
let failedInteraction315=false;
try {
    if(reservation315.state==='saturated'){
        perf315.metrics.record('error:interaction-saturated',0);
        if(interaction.isRepliable())await interaction.reply({content:'Cacabot traite beaucoup d’actions. Réessaie dans quelques secondes.',flags:MessageFlags.Ephemeral}).catch(()=>{});
        return;
    }
    if(reservation315.state==='busy'){
        perf315.metrics.record('error:duplicate-busy',0);
        if(interaction.isRepliable())await interaction.reply({content:'Cette action est déjà en cours. Attends sa fin avant de réessayer.',flags:MessageFlags.Ephemeral}).catch(()=>{});
        return;
    }
    if (arretEnCours) {
        if (interaction.isRepliable()) await interaction.reply({ content: 'Cacabot est en train de se mettre à jour, réessaie dans 30 secondes !', flags: MessageFlags.Ephemeral }).catch(() => {});
        return;
    }
    if (interaction.isButton() && interaction.customId === ERROR_REPORT_REPAIR_BUTTON_ID) {
        await handleErrorReportRepair(interaction);
        return;
    }

    if (!donneesChargees) {
        if (interaction.isRepliable()) {
            await interaction.reply({
                content: 'Cacabot est en train de se mettre à jour, réessaie dans 30 secondes !',
                flags: MessageFlags.Ephemeral
            }).catch(() => {});
        }
        return;
    }

    // Les boutons d'ouverture doivent parvenir au TCG sans traverser les autres modules.
    if (interaction.isButton() && /^tcg:(open|open5|setpick|focuspick|halfcdpick):/.test(interaction.customId)) {
        await handleTcgInteraction(interaction);
        return;
    }
    // Roulette draws and inventory shortcuts must acknowledge before other modules.
    if(interaction.isButton()&&(/^(roulette_tenter_|rlt_quickskip:)/.test(interaction.customId)||interaction.customId==='roulette_tour')){
        await handleRouletteButton(interaction,client);return;
    }
    if (await perfPanel315.handle(interaction,perfOptions315())) return;
    if (await ama315.handle(interaction)) return;
    if (await memberAdminInteraction(interaction)) return;

    // Boutons des annonces de redéploiement : diagnostic privé,
    // sans modifier le message public.
    if (
        interaction.isButton() &&
        interaction.customId.startsWith(DIAG_REDEPLOY_PREFIX)
    ) {
        if (interaction.user.id !== DIAG_OWNER_ID) {
            await interaction.reply({
                content: '⛔ Diagnostic réservé à Epsys.',
                flags: MessageFlags.Ephemeral
            });
            return;
        }
        const type = interaction.customId.slice(DIAG_REDEPLOY_PREFIX.length);
        if (['minijeux', 'roulette', 'tcg'].includes(type)) {
            await interaction.reply({
                ...construireDiagnosticSpecialise(type, interaction.user.id),
                flags: MessageFlags.Ephemeral
            });
        }
        return;
    }

    // =========================
    //   BOUTONS DIAGNOSTICS (EPSYS)
    // =========================
    if (
        interaction.isButton() &&
        interaction.customId.startsWith('diag_special:')
    ) {
        const [, ownerId, action] = interaction.customId.split(':');

        if (
            interaction.user.id !== ownerId ||
            interaction.user.id !== '436218312574107658'
        ) {
            await interaction.reply({
                content: '⛔ Ce diagnostic est réservé à Epsys.',
                flags: MessageFlags.Ephemeral
            });
            return;
        }

        if (action === 'fermer') {
            await closePersonalMenu(interaction,{ownerId});
            return;
        }

        if (['minijeux', 'roulette', 'tcg'].includes(action)) {
            await interaction.update(
                construireDiagnosticSpecialise(action, ownerId)
            );
            return;
        }
    }

    // =========================
    //   COMMANDES SLASH (/)
    // =========================
    if (interaction.isChatInputCommand()) {
        if (interaction.guildId !== '720057528351850547') {
            return interaction.reply({ content: "Les commandes slash de Cacabot sont exclusivement réservées au serveur Regaïa !", flags: 64 });
        }

        const aliasMap = {
            rlt: 'roulette',
            roulettestats: 'rltstats',
            roulettestate: 'rltstate',
            roulettesucces: 'rltsucces',
            roulettetop: 'rlttop',
            bisou: 'kiss',
            calin: 'hug',
            court: 'run',
            dance: 'danse',
            frappe: 'punch',
            tir: 'bang',
            pan: 'bang',
            pleure: 'cry',
            explose: 'explode',
            citation: 'quote',
            decodeur: 'rebus',
            rebusstat: 'rebusstats',
            motustat: 'motustats',
            about: 'botinfo',
            montage: 'bougetoi',
            video: 'bougetoi',
            lavideo: 'bougetoi',
            sugg: 'suggestion',
            profile: 'profil'
        };

        const commandName = aliasMap[interaction.commandName] || interaction.commandName;

        // Commandes Motus
        if (commandName === 'motus' || commandName === 'motustats' || commandName === 'motustop') {
            return await handleMotusSlash(interaction);
        }

        // Commandes Rébus Regaïen
        if (commandName === 'rebus' || commandName === 'decodeur' || commandName === 'rebusstats' || commandName === 'rebustop') {
            return await handleRebusSlash(interaction);
        }

        // Commandes Pendu Quotidien
        if (commandName === 'pendu' || commandName === 'pendustats' || commandName === 'pendutop') {
            return await handlePenduSlash(interaction);
        }

        // Commande Quote (/quote, /citation)
        if (await handleQuotesSlash(interaction)) return;

        // Commandes sociales
        if (['lovecalc', 'flip', 'blague', 'topchef', 'choix', 'question', 'sylvain', 'epsys', 'bougetoi'].includes(commandName)) {
            return await handleSocialSlash(interaction);
        }

        // Commandes Utilitaires Slash (/ping, /prune, /serveur, /meteo, /pomodoro, /rappel, /botinfo, /aternos)
        if (await handleToolsSlash(interaction, client)) return;

        // Commande Rlttop
        if (await handleRouletteSlash(interaction, client)) return;

        if (commandName === 'help') {
            return await handleHelpInteraction(interaction);
        }

        if (await handleTcgSlash(interaction)) return;

        if (await handleBattlePassSlash(interaction)) return;

        // Commandes Activité (/profil, /top)
        if (await handleActivitySlash(interaction)) return;

        // Commandes d'interactions (/kiss, /hug, /punch, /bang, /rizz, /danse, /rire, /cry, /run, /die, /explode, /bait, /ban, /jailaref, /palaref)
        if (await handleInteractionSlash(interaction, client)) return;

        // =========================
        // LOT 2 : JEUX & DESTIN
        // =========================

        if (await handleDestinSlash(interaction)) return;

        if (commandName === 'horoscope') {
            return interaction.reply({ embeds: [buildHoroscopeEmbed()] });
        }

        if (await handleAnimalSlash(interaction, client)) return;

        // flip et blague sont pris en charge par handleSocialSlash

        // epsys, bougetoi et sylvain sont pris en charge par handleSocialSlash

        if (commandName === 'rltstate') {
            const cibleUser = interaction.options.getUser('membre') ?? interaction.user;
            const member = interaction.guild?.members.cache.get(cibleUser.id) ?? interaction.member;
            return interaction.reply({ embeds: [buildRouletteStateEmbed(member, interaction.guildId)] });
        }

        // =========================
        // LOT 3 : SALONS & VIE DU SERVEUR
        // =========================

        // topchef, question et choix sont pris en charge par handleSocialSlash

        if (await handleWelcomeSlash(interaction)) return;

        if (await handleSuggestionSlash(interaction)) return;

    if (await handleAnniversaireSlash(interaction)) return;

        if (await handleYoutubeSlash(interaction)) return;

        if (await handleEmbedSlash(interaction, client)) return;
    }

    // =========================
    //   MENUS CONTEXTUELS (Clic droit -> Applications)
    // =========================
    if (interaction.isMessageContextMenuCommand()) {
        if (interaction.guildId !== '720057528351850547') {
            return interaction.reply({ content: "Les commandes de Cacabot sont exclusivement réservées au serveur Regaïa !", flags: 64 });
        }
        if (await handleToolsInteraction(interaction, client)) return;
        return;
    }

    if (interaction.isUserContextMenuCommand()) {
        if (await handleTcgInteraction(interaction)) return;
        return;
    }

    if (await handlePlayInteraction(interaction)) return;

    if (await handlePurgatoryInteraction(interaction)) return;

    // Interactions RegaDex TCG (boutons, menus, modals)
    if (await handleTcgInteraction(interaction)) return;

    // Bouton pour tirer une autre citation au hasard
    if (await handleQuotesButton(interaction)) return;

    if (await handleMotusButton(interaction)) return;

    if (await handleRebusButton(interaction)) return;

    if (await handlePenduButton(interaction)) return;

    // Interactions Panneau Bienvenue
    if (await handleWelcomeInteraction(interaction)) return;

    // (Brouillons d'embeds gérés directement dans embeds.js)

    // Boutons de Sécurité & Rôles
    if (await handleRolembedInteraction(interaction)) return;
    if (await handleSecurityInteraction(interaction)) return;

    // =========================
    //     BOUTONS YOUTUBE
    // =========================
    if (await handleYoutubeButton(interaction)) return;

    if (await handleInteractionButton(interaction)) return;

    // Boutons Activité (actif jour/semaine/mois & pagination top)
    if (await handleActivityButton(interaction)) return;

    // =========================
    // BOUTONS ANNIVERSAIRE LIST
    // =========================
    if (await handleAnniversaireButton(interaction)) return;

    // Boutons du Battle Pass
    if (await handleBattlePassInteraction(interaction)) return;

    // Menus et boutons de !help et !helpx
    if (await handleHelpInteraction(interaction)) return;

    // Boutons et menus sociaux (flip, sylvain, blagues, questions)
    if (await handleSocialInteraction(interaction)) return;

    // sylvain_again est géré par handleSocialInteraction

    // =========================
    // BOUTONS ROULETTE
    // =========================
    if (await handleRouletteButton(interaction, client)) return;

    // =========================
    // INTERACTIONS EMBEDS (EPSYS)
    // =========================
    if (await handleEmbedInteraction(interaction, client)) return;

    // =========================
    // INTERACTIONS TOOLS
    // =========================
    if (await handleToolsInteraction(interaction, client)) return;

    // Boutons de vote Suggestions
    if (await handleSuggestionButton(interaction)) return;

    // blagues et questions sont gérées par handleSocialInteraction

    // question_new_ est géré par handleSocialInteraction
} catch (err) {
    failedInteraction315=true;
    if (err?.code === 10062 || err?.message?.includes('Unknown interaction') || err?.message?.includes('expired')) {
        perf315.metrics.record('error:expired-interaction',0);
        return; // Interaction expirée sur Discord, ignorer silencieusement
    }
    perf315.metrics.record('error:interaction',0);
    console.error('Erreur interactionCreate:', err);
    try {
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: "Une erreur est survenue lors de l'exécution.", flags: 64 }).catch(() => {});
        } else if (interaction.deferred && !interaction.replied && finishPerf315.kind()==='deferReply') {
            await interaction.editReply({content:"Une erreur est survenue lors de l’exécution.",embeds:[],components:[],attachments:[]}).catch(()=>{});
        } else if (interaction.deferred) {
            await interaction.followUp({ content: "Une erreur est survenue lors de l'exécution.", flags: 64 }).catch(() => {});
        }
    } catch (replyError) { console.warn('[INDEX] Notification d’erreur impossible :', replyError); }
} finally {
    try{
        // A retired component or forgotten route should return feedback rather
        // than leaving Discord waiting. Never defer a modal opener globally.
        if(!failedInteraction315&&reservation315.state==='accepted'&&finishPerf315.canFallback()&&(interaction.isMessageComponent?.()||interaction.isModalSubmit?.())){
            await interaction.reply({content:'Ce bouton ou formulaire n’est plus disponible. Rouvre le menu correspondant.',flags:64}).catch(()=>{});
        }
    }finally{reservation315.finish?.();finishPerf315();rejectionFeedback315?.();}
}
});

// =========================
//         CONNEXION
// =========================

client.on('channelCreate', async (channel) => {
    if (channel.type === ChannelType.GuildText) {
        await assurerWebhookRoulette(channel).catch(err => {
            console.error('[INDEX] Création du webhook roulette échouée :', err);
        });
    }
});

client.on('guildAuditLogEntryCreate',(entry,guild)=>{try{require('./admin-audit.js').native(entry,guild);}catch{console.error('[AUDIT] Écriture locale impossible');}});
client.once('clientReady', async () => {
    stopDashboardSync = startDashboardSync({
        client, isOperational: () => donneesChargees && !arretEnCours,
        getToolsData: () => {
            const base=require('./tools.js').getDashboardTools();
            const guild=client.guilds.cache.get(dashboardConsultations.guild);
            if(!guild||guild.available===false||!guild.members.me)return base;
            try{const channels=[...guild.channels.cache.values()].filter(c=>[0,5].includes(c.type)&&c.id!==dashboardConsultations.inbox&&c.permissionsFor?.(guild.members.me)?.has(['ViewChannel','SendMessages','ReadMessageHistory','EmbedLinks'])).map(c=>({id:c.id,name:String(c.name).slice(0,100)}));
            return {...base,consultations:{amas:ama315.dashboardSnapshot(),suggestions:dashboardConsultations.suggestionsSnapshot(suggestionsData,guild.members.cache),channels}};}catch{return base;}
        },
        executeToolsAction: job => require("./tools.js").applyDashboardTools(job,saveAll,async j=>{
            if(!dashboardConsultations.validJob(j))return 'invalid';
            if(j.op.startsWith('ama:'))return ama315.dashboardAction(j);
            return require('./suggestion.js').dashboardSuggestionAction(client,j,saveAll);
        }),
        executeAction: async a => {
            const reject=result=>({state:'rejected',result});
            if(!donneesChargees||arretEnCours||!dashboardMembersReady||!client.isReady())return reject('not_ready');
            if(a?.queue==='collection' && typeof a.field==='string' && a.field.startsWith('config:mod:')){
                const guild=client.guilds.cache.get('720057528351850547');
                return require('./security.js').dashboardSanction(guild,a,()=>!arretEnCours&&client.isReady());
            }
            const inventoryKeys=["booster","weeklyBooster","communityBooster","masterBooster","fiveCardBooster","luckyBooster","holoTransform","negativeTransform","halfCooldown","secondChance","godPackBoost","focus","festiveBooster"];
            const backup=a?.field==='config:backup',warn=typeof a?.field==='string'&&/^config:warn:\d{1,9}:\d{10,16}$/.test(a.field);
            const arcade=typeof a?.field==='string'&&/^config:arcade:\d{4}-\d{2}-\d{2}$/.test(a.field),roulette=typeof a?.field==='string'&&/^config:roulette:[a-z_]+$/.test(a.field);
            const collection=a?.field==='collection',cardId=typeof a?.field==='string'&&a.field.startsWith('card:')?a.field.slice(5):null;
            const inventoryKey=typeof a?.field==='string'&&a.field.startsWith('inventory:')?a.field.slice(10):null;
            const rouletteItem=typeof a?.field==='string'&&a.field.startsWith('config:rouletteItem:')?a.field.slice(20):null;
            const rouletteInventoryEdit=["bouclier_1","bouclier_5","freeRoll1Min","ticketSkip","trefle20","eponge","miniHH","pityBoost","coupTriple","superBouclier","redirectChoix5","redirectChoix","redirectBonusChoix","partageBonus","pseudoChoix","pseudoLockSemaine","echangeurPoison","diviseur","epingleSalon","palierUltime"].includes(rouletteItem);
            const rouletteBatch=typeof a?.field==='string'&&/^config:rouletteBatch:(?:\d{1,2},\d{1,10},\d{1,10};){0,19}\d{1,2},\d{1,10},\d{1,10}$/.test(a.field);
            const bpEdit=a?.field==='config:bpProgress',rouletteNext=a?.field==='config:rouletteNext';
            const timeout=a?.field==='timeout';
            const valid=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
            if(!a||!(['points','gems'].includes(a.field)||inventoryKeys.includes(inventoryKey)||timeout||collection||arcade||roulette||rouletteNext||rouletteInventoryEdit||rouletteBatch||bpEdit||backup||warn||(cardId&&/^[A-Za-z0-9_-]{1,64}$/.test(cardId)))||typeof a.target!=='string'||!/^\d{17,20}$/.test(a.target)||
                !valid(a.expected,timeout?Date.now()+29*86400000:1000000000)||!valid(a.value,timeout?10080:1000000000))return reject('invalid');
            if(!Number.isSafeInteger(a.expiresAt)||Date.now()>=a.expiresAt)return reject('expired');
            const guild=client.guilds.cache.get('720057528351850547');
            if(backup){
                if(a.target!=='720057528351850547'||a.expected!==0||a.value!==1||!guild||guild.available===false)return reject('invalid');
                if(fileSauvegardes.stats().running)return reject('conflict');
                try{await saveAll();return {state:'success',result:'config_saved'};}catch{return {state:'uncertain',result:'save_failed'};}
            }
            if(arcade){if(a.target!=='720057528351850547'||!guild||guild.available===false)return reject('invalid');return require('./play.js').dashboardArcadeSet315(a.field.slice(14),a.expected,a.value);}
            const member=guild?.available!==false?guild?.members.cache.get(a.target):null;
            if(!member||member.user.bot)return reject('member_missing');
            if(warn){const [, ,id,stamp]=a.field.split(':');if(a.expected!==0||a.value!==1)return reject('invalid');return require('./security.js').dashboardRemoveWarn315(guild,member,Number(id),Number(stamp));}
            if(bpEdit){
                const currentMonth=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit'}).formatToParts(new Date());
                const month=currentMonth.find(x=>x.type==='year').value+'-'+currentMonth.find(x=>x.type==='month').value;
                if(battlePassData.mois!==month)return reject('conflict');
                const createdAt=a.expiresAt-180000;
                const createdParts=new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit'}).formatToParts(new Date(createdAt));
                if(createdParts.find(x=>x.type==='year').value+'-'+createdParts.find(x=>x.type==='month').value!==month)return reject('conflict');
                const p=battlePassData.joueurs?.[a.target];
                if(!p||!Array.isArray(p.paliersReclames)||!Number.isSafeInteger(p.niveau)||!Number.isSafeInteger(p.xp))return reject('account_missing');
                if((p.niveau-1)*500+p.xp!==a.expected)return reject('conflict');
                if(a.value>12500)return reject('invalid');
                const level=Math.min(25,Math.floor(a.value/500)+1),xp=a.value-(level-1)*500;
                // Administrative adjustments do not grant rewards; retain all previous claims.
                p.paliersIgnoresAdmin=[...new Set([...(p.paliersIgnoresAdmin||[]),...Array.from({length:level},(_,i)=>i+1).filter(n=>!p.paliersReclames.includes(n))])];
                p.niveau=level;p.xp=xp;
                return await persistDashboardEdit315();
            }
            if(rouletteBatch){
                const keys=["bouclier_1","bouclier_5","freeRoll1Min","ticketSkip","trefle20","eponge","miniHH","pityBoost","coupTriple","superBouclier","redirectChoix5","redirectChoix","redirectBonusChoix","partageBonus","pseudoChoix","pseudoLockSemaine","echangeurPoison","diviseur","epingleSalon","palierUltime"];
                const edits=a.field.slice(21).split(';').map(x=>x.split(',').map(Number));
                if(a.expected!==0||a.value!==1||new Set(edits.map(x=>x[0])).size!==edits.length||edits.some(([i,e,v])=>!valid(i,19)||!valid(e,1000000000)||!valid(v,1000000000)||e===v))return reject('invalid');
                const inventory=require('./roulette.js').rouletteInventaire,inv=inventory.get(a.target)||{};
                if(edits.some(([i,e])=>(inv[keys[i]]??0)!==e))return reject('conflict');
                const next={...inv};
                for(const [i,e,v] of edits){if(v===0)delete next[keys[i]];else next[keys[i]]=v;}
                if(Object.keys(next).length)inventory.set(a.target,next);else inventory.delete(a.target);
                return await persistDashboardEdit315();
            }
            if(rouletteInventoryEdit){
                const inventory=require('./roulette.js').rouletteInventaire;
                const inv=inventory.get(a.target)||{};
                if((inv[rouletteItem]??0)!==a.expected)return reject('conflict');
                if(a.value===0)delete inv[rouletteItem];else inv[rouletteItem]=a.value;
                if(Object.keys(inv).length)inventory.set(a.target,inv);else inventory.delete(a.target);
                return await persistDashboardEdit315();
            }
            if(rouletteNext){
                const problem=require('./roulette.js').dashboardRouletteNext315(a.target,a.expected,a.value,hasTcgRole(member));
                if(problem)return reject(problem);
                return await persistDashboardEdit315();
            }
            if(roulette){
                const problem=require('./roulette.js').dashboardRouletteSet315(a.target,a.field.slice(16),a.expected,a.value);
                if(problem)return reject(problem);
                try{await saveAll();return {state:'success',result:'config_saved'};}catch{demanderSauvegarde();return {state:'uncertain',result:'save_failed'};}
            }
            if(collection||cardId){
                const tcg=require('./tcg.js');
                if(!tcgData.users?.[a.target])return reject('account_missing');
                const before=tcg.dashboardCollection315(a.target);
                if(!before)return reject('not_ready');
                if(collection)return {state:'success',result:'collection_read',collection:before};
                const problem=tcg.dashboardSetCard315(a.target,cardId,a.expected,a.value);
                if(problem)return reject(problem);
                try{await saveAll();const collection=tcg.dashboardCollection315(a.target);return collection?{state:'success',result:'saved',collection}:{state:'uncertain',result:'unknown'};}
                catch{demanderSauvegarde();return {state:'uncertain',result:'save_failed'};}
            }
            if(timeout){
                if(a.target===guild.ownerId||a.target===EPSYS_ID)return reject('permission');
                let current;
                try{current=await guild.members.fetch({user:a.target,force:true});}catch{return reject('member_missing');}
                if(arretEnCours||!client.isReady()||Date.now()>=a.expiresAt)return reject('expired');
                if(!current?.moderatable||current.user.bot)return reject('permission');
                const now=Date.now(),actual=current.communicationDisabledUntilTimestamp>now?current.communicationDisabledUntilTimestamp:0;
                if(actual!==(a.expected>now?a.expected:0))return reject('conflict');
                if(a.value===0&&actual===0)return reject('conflict');
                try{await current.timeout(a.value===0?null:a.value*60000,'Administration privée Cacabot');return {state:'success',result:'discord_confirmed'};}
                catch{return {state:'uncertain',result:'discord_unknown'};}
            }
            const user=tcgData.users?.[a.target];
            if(!user)return reject('account_missing');
            if(require('./tcg.js').isTcgEconomicBusy315(a.target))return reject('conflict');
            const container=inventoryKey?user.inventory:user,key=inventoryKey||a.field;
            if(inventoryKey==='festiveBooster'&&container&&!Object.hasOwn(container,key))container[key]=0;
            if(!container||!Object.hasOwn(container,key)||!valid(container[key],1000000000))return reject('conflict');
            const next=container[key]+(a.value-a.expected);
            if(!valid(next,inventoryKey==='festiveBooster'?6:1000000000))return reject('invalid');
            container[key]=next;
            try{await saveAll();return {state:'success',result:'saved'};}
            catch{demanderSauvegarde();return {state:'uncertain',result:'save_failed'};}
        },
        getCommunityData: async () => {
            if(!dashboardMembersReady||!client.isReady()){dashboardVoiceSample=null;return null;}
            const result=buildCommunitySnapshot(dashboardCommunity,client.guilds.cache.get(dashboardGuildId),suggestionsData,dashboardVoiceSample);
            if(!result){dashboardVoiceSample=null;return null;}
            dashboardVoiceSample=result.sample;
            return attachCommunityGames(result.data,async()=>{
                const now=Date.now();
                const games=require('./minijeux.js').dashboardNextGames(motusData,penduData,rebusSessionData,now,rebusLastDateKey);
                if(penduPublicationPending)games.pendu={state:'unknown',answers:[]};
                const plans=JSON.stringify([motusData.dashboardMotusPlan,motusData.dashboardRebusPlan,penduData.dashboardPenduPlan]);
                if(plans!==dashboardConfirmedPlans315){
                    await saveAll();dashboardConfirmedPlans315=plans;
                    const current=require('./minijeux.js').dashboardNextGames(motusData,penduData,rebusSessionData,Date.now(),rebusLastDateKey);
                    if(penduPublicationPending)current.pendu={state:'unknown',answers:[]};
                    if(JSON.stringify(current)!==JSON.stringify(games)||plans!==JSON.stringify([motusData.dashboardMotusPlan,motusData.dashboardRebusPlan,penduData.dashboardPenduPlan]))return null;
                }
                for(const g of Object.values(games))g.answers=g.answers.filter(x=>typeof x==='string'&&x.trim().length>0).slice(0,20).map(x=>x.slice(0,500));
                return games;
            });
        },
        acknowledgeTechnical: sent=>perf315.technical.acknowledge(sent),
        getSystemData: () => {
            if (!dashboardMembersReady) return null;
            const h=perfOptions315().health(), memory=process.memoryUsage();
            const warnings=Object.values(warnsData).filter(Array.isArray);
            const guild=client.guilds.cache.get('720057528351850547');
            const arcade=require('./play.js').arcadeHubData315('');
            const plan=p=>({date:p.date,name:p.name,end:p.end,active:!!p.active,today:!!p.today,special:!!p.special});
            return {technical:perf315.technical.snapshot(),metrics:{
                rssMb:Math.round(memory.rss/1048576),heapMb:Math.round(memory.heapUsed/1048576),
                healthScore:h.score,interactions:h.interactions,errors:h.errors,expired:h.expired,backupErrors:h.backupErrors,
                renderRunning:h.render.running,renderQueued:h.render.queued,backupRunning:Number(h.backup.running),backupWaiting:h.backup.waiting,
                lastSavedAt:lastsaveSaveTime?new Date(lastsaveSaveTime).getTime():null,localBackup:Number(!!localSnapshot315),
                remoteRetry:Number(!!remoteBackupRetry315),sequence:snapshotSequence315,
                rouletteRolls:sumRouletteCounter(rouletteStats,'tirages'),rouletteBonus:sumRouletteCounter(rouletteStats,'bonus'),
                rouletteMalus:sumRouletteCounter(rouletteStats,'malus'),rouletteNothing:sumRouletteCounter(rouletteStats,'rien'),roulettePlayers:rouletteStats.size,
                rouletteCooldowns:Array.from(ROULETTE_ETATS.cooldowns?.values()||[]).filter(v=>v>Date.now()).length,
                warningCount:warnings.reduce((n,v)=>n+v.length,0),warnedMembers:warnings.filter(v=>v.length).length,
                timeoutCount:guild?Array.from(guild.members.cache.values()).filter(m=>m.communicationDisabledUntilTimestamp>Date.now()).length:null,
                catalogCards:getTcgCardsCount(),registeredAccounts:Object.keys(tcgData.users||{}).length,
                activeTrades:Object.keys(tcgData.activeTrades||{}).length,arcadeReady:Number(!!arcade.ready)
            },next:arcade.ready?plan(arcade.next):null,week:arcade.ready?arcade.week.slice(0,7).map(plan):[],settings:require('./play.js').dashboardArcadeSettings315(),history:{members:guild?.memberCount??null,pingMs:Math.round(client.ws.ping),boostersOpened:Object.values(tcgData.users||{}).reduce((n,u)=>{const v=u?.stats?.boostersOpened;return n+(Number.isSafeInteger(v)&&v>=0?v:0);},0),messagesToday:Object.values(dailyData[getTodayKey()]||{}).reduce((n,v)=>n+(Number.isSafeInteger(v)&&v>=0?v:0),0)}};
        },
        getMembersData: () => dashboardMembersReady ? {
            messages: topData.messages, today: dailyData[getTodayKey()] || {},
            tcg: tcgData.users, battle: battlePassData.mois===new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit'}).format(new Date())?battlePassData.joueurs:{}, rouletteInventory: require('./roulette.js').rouletteInventaire, rouletteItemStatus: require('./roulette.js').rouletteItemStatus,
            arcadeStats: require('./play.js').dashboardArcadeStats315, motus: motusStats, rebus: rebusStats, pendu: penduStats, rouletteRules: (uid,member)=>require('./roulette.js').dashboardRouletteRules315(uid,hasTcgRole(member)), rouletteStats:uid=>readRouletteCounters(rouletteStats,uid), warns:uid=>Array.isArray(warnsData[uid])?warnsData[uid]:[], botActivity:{total:dashboardBotActivity.total,today:dashboardBotActivity.date===getTodayKey()?dashboardBotActivity.today:{}}
        } : null
    });
    console.log(`✅ ${client.user.tag} est connecté`);
    void flushDiscordErrorReports();

    // Enregistrement des commandes Slash (/)
    const slashCommands = [
        // Général & Aide
        new SlashCommandBuilder().setName('help').setDescription('Ouvre le guide d\'utilisation officiel de Cacabot'),
        new SlashCommandBuilder().setName('pass').setDescription('Ouvre le Battle Pass de la saison (quêtes, niveaux, échelle)'),
        new SlashCommandBuilder().setName('bp').setDescription('Ouvre le Battle Pass de la saison (raccourci)'),

        // Roulette & Raccourcis
        new SlashCommandBuilder()
            .setName('roulette')
            .setDescription('🎰 Roulette Regaïenne (jeu, inventaire, stats, état, classement)')
            .addStringOption(option =>
                option.setName('action')
                    .setDescription('Action à effectuer')
                    .setRequired(false)
                    .addChoices(
                        { name: '🎲 go — Lancer le tirage', value: 'go' },
                        { name: '🎁 claim — Inventaire de récompenses', value: 'claim' },
                        { name: '📊 state — Effets et malus actifs', value: 'state' },
                        { name: '📈 stats — Statistiques de tirage', value: 'stats' },
                        { name: '🎖️ succes — Succès débloqués', value: 'succes' },
                        { name: '🏆 top — Panthéon des succès', value: 'top' },
                        { name: '🎲 probas — Table des probabilités', value: 'probas' },
                        { name: '📖 help — Guide complet de la Roulette', value: 'help' }
                    )
            ),

        // Motus & Rébus Regaïen & Pendu
        new SlashCommandBuilder().setName('motus').setDescription('Statut du Motus du jour (10h et 19h) et compte à rebours'),
        new SlashCommandBuilder().setName('motustats').setDescription('Consulter les victoires et parties au Motus')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à inspecter')),
        new SlashCommandBuilder().setName('motustop').setDescription('Classement général du Motus'),
        new SlashCommandBuilder().setName('rebus').setDescription('Statut du Rébus Regaïen du jour (15h00) et compte à rebours'),
        new SlashCommandBuilder().setName('decodeur').setDescription('Statut du Rébus Regaïen (raccourci)'),
        new SlashCommandBuilder().setName('rebusstats').setDescription('Consulter les victoires et points au Rébus Regaïen')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à inspecter')),
        new SlashCommandBuilder().setName('rebustop').setDescription('Classement général du Rébus Regaïen'),
        new SlashCommandBuilder().setName('pendu').setDescription('Statut du Pendu Quotidien (20h00) et mot en cours'),
        new SlashCommandBuilder().setName('pendustats').setDescription('Consulter les statistiques du Pendu')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à inspecter')),
        new SlashCommandBuilder().setName('pendutop').setDescription('Classement hebdomadaire des mini-jeux et Top 10 global'),

        // Citations & Profils
        new SlashCommandBuilder().setName('quote').setDescription('Afficher une citation culte du serveur')
            .addStringOption(opt => opt.setName('recherche').setDescription('Numéro, mot-clé ou membre')),
        new SlashCommandBuilder().setName('citation').setDescription('Afficher une citation culte (raccourci)')
            .addStringOption(opt => opt.setName('recherche').setDescription('Numéro, mot-clé ou membre')),
        new SlashCommandBuilder().setName('profil').setDescription('Fiche détaillée d\'un·e membre (messages, badges, etc.)')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à inspecter')),
        new SlashCommandBuilder().setName('profile').setDescription('Fiche détaillée d\'un·e membre (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à inspecter')),
        new SlashCommandBuilder().setName('avatar').setDescription('Affiche l\'avatar d\'un·e membre en grand format')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à inspecter')),
        new SlashCommandBuilder().setName('top').setDescription('Classement général des membres les plus actifs'),
        new SlashCommandBuilder().setName('actif').setDescription('Podium des membres les plus actifs (Jour, Semaine, Mois)'),

        // Jeux & Social
        new SlashCommandBuilder().setName('lovecalc').setDescription('Calculer la compatibilité amoureuse entre deux membres')
            .addUserOption(opt => opt.setName('membre1').setDescription('Premier membre').setRequired(true))
            .addUserOption(opt => opt.setName('membre2').setDescription('Deuxième membre (facultatif, par défaut toi-même)').setRequired(false)),
        new SlashCommandBuilder().setName('flip').setDescription('Lancer une pièce à pile ou face (solo ou duel)'),
        new SlashCommandBuilder().setName('destin').setDescription('Prédit votre destin cosmique'),
        new SlashCommandBuilder().setName('horoscope').setDescription('L\'oracle cosmique du jour'),
        new SlashCommandBuilder().setName('animal').setDescription('Devine ton animal spirituel')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à analyser')),
        new SlashCommandBuilder().setName('blague').setDescription('Raconte une blague aléatoire')
            .addStringOption(opt => opt.setName('type').setDescription('Catégorie').addChoices(
                { name: 'Humour soft', value: 'soft' },
                { name: 'Humour classique', value: 'classique' },
                { name: 'Humour noir', value: 'noir' }
            )),
        new SlashCommandBuilder().setName('topchef').setDescription('Critique et note gastronomique d\'un plat')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à noter')),
        new SlashCommandBuilder().setName('epsys').setDescription('Envoie un GIF aléatoire d\'Epsys'),
        new SlashCommandBuilder().setName('bougetoi').setDescription('Rappelle (vigoureusement) à Epsys d\'aller monter sa vidéo'),
        new SlashCommandBuilder().setName('sylvain').setDescription('Singe fort ensemble (Sylvain Lévy)'),
        new SlashCommandBuilder().setName('question').setDescription('Question de débat du soir'),
        new SlashCommandBuilder().setName('choix').setDescription('Laisse Cacabot trancher un dilemme')
            .addStringOption(opt => opt.setName('question').setDescription('Ex : pizza ou burger ?').setRequired(true)),
        new SlashCommandBuilder().setName('welcome').setDescription("Configurer ou tester l'accueil (Epsys-only)")
            .addSubcommand(sub => sub.setName('config').setDescription('Ouvrir le panneau de configuration'))
            .addSubcommand(sub => sub.setName('test').setDescription("Tester l'affiche avec ta photo ou un membre")
                .addUserOption(opt => opt.setName('membre').setDescription('Membre à tester (facultatif)'))),
        new SlashCommandBuilder().setName('suggestion').setDescription('Proposer une idée pour le serveur')
            .addStringOption(opt => opt.setName('proposition').setDescription('Ton idée').setRequired(true)),
        new SlashCommandBuilder().setName('sugg').setDescription('Proposer une idée pour le serveur (raccourci)')
            .addStringOption(opt => opt.setName('proposition').setDescription('Ton idée').setRequired(true)),

        // Interactions (et leurs raccourcis français)
        new SlashCommandBuilder().setName('kiss').setDescription('Embrasser un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à embrasser').setRequired(true)),
        new SlashCommandBuilder().setName('bisou').setDescription('Embrasser un·e membre (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à embrasser').setRequired(true)),
        new SlashCommandBuilder().setName('hug').setDescription('Faire un câlin à un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à câliner').setRequired(true)),
        new SlashCommandBuilder().setName('calin').setDescription('Faire un câlin à un·e membre (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à câliner').setRequired(true)),
        new SlashCommandBuilder().setName('rizz').setDescription('Tenter de séduire un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à rizz').setRequired(true)),
        new SlashCommandBuilder().setName('punch').setDescription('Frapper un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à frapper').setRequired(true)),
        new SlashCommandBuilder().setName('frappe').setDescription('Frapper un·e membre (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à frapper').setRequired(true)),
        new SlashCommandBuilder().setName('bang').setDescription('Tirer sur un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à viser').setRequired(true)),
        new SlashCommandBuilder().setName('tir').setDescription('Tirer sur un·e membre (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à viser').setRequired(true)),
        new SlashCommandBuilder().setName('insult').setDescription('Insulter gratuitement un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à insulter').setRequired(true)),
        new SlashCommandBuilder().setName('bait').setDescription('Ragebait un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à bait').setRequired(true)),
        new SlashCommandBuilder().setName('ban').setDescription('Faussement bannir un·e membre')
            .addUserOption(opt => opt.setName('membre').setDescription('Le membre à bannir').setRequired(true)),
        new SlashCommandBuilder().setName('danse').setDescription('S\'ambiancer sur le dancefloor')
            .addUserOption(opt => opt.setName('membre').setDescription('Avec qui danser')),
        new SlashCommandBuilder().setName('dance').setDescription('S\'ambiancer sur le dancefloor (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Avec qui danser')),
        new SlashCommandBuilder().setName('rire').setDescription('Se taper une barre de rire')
            .addUserOption(opt => opt.setName('membre').setDescription('De qui rire')),
        new SlashCommandBuilder().setName('cry').setDescription('Pleurer en solo ou à cause de quelqu\'un')
            .addUserOption(opt => opt.setName('membre').setDescription('Qui te fait pleurer')),
        new SlashCommandBuilder().setName('pleure').setDescription('Pleurer en solo ou à cause de quelqu\'un (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Qui te fait pleurer')),
        new SlashCommandBuilder().setName('run').setDescription('Prendre la fuite')
            .addUserOption(opt => opt.setName('membre').setDescription('Qui fuir')),
        new SlashCommandBuilder().setName('court').setDescription('Prendre la fuite (raccourci)')
            .addUserOption(opt => opt.setName('membre').setDescription('Qui fuir')),
        new SlashCommandBuilder().setName('spin').setDescription('Tourner sur soi-même ou avec quelqu’un')
            .addUserOption(opt => opt.setName('membre').setDescription('Avec qui tourner')),
        new SlashCommandBuilder().setName('explode').setDescription('Exploser sans aucune raison'),
        new SlashCommandBuilder().setName('explose').setDescription('Exploser sans aucune raison (raccourci)'),
        new SlashCommandBuilder().setName('die').setDescription('Mourir dans d\'atroces souffrances')
            .addUserOption(opt => opt.setName('membre').setDescription('Qui cause ta mort')),
        new SlashCommandBuilder().setName('jailaref').setDescription('Affirmer fièrement que tu as la référence')
            .addUserOption(opt => opt.setName('membre').setDescription('De qui')),
        new SlashCommandBuilder().setName('palaref').setDescription('Assumer que tu n\'as rien compris')
            .addUserOption(opt => opt.setName('membre').setDescription('De qui')),

        // Anniversaires
        new SlashCommandBuilder().setName('anniversaire').setDescription('Gestion des anniversaires du serveur')
            .addSubcommand(sub => sub.setName('show').setDescription('Affiche un anniversaire et le compte à rebours')
                .addUserOption(opt => opt.setName('membre').setDescription('Le membre')))
            .addSubcommand(sub => sub.setName('set').setDescription('Enregistre un anniversaire (format JJ/MM)')
                .addStringOption(opt => opt.setName('date').setDescription('Format JJ/MM (ex : 24/07)').setRequired(true))
                .addUserOption(opt => opt.setName('membre').setDescription('Attribuer à'))
                .addStringOption(opt => opt.setName('motif').setDescription('Motif facultatif pour un autre membre').setMaxLength(250)))
            .addSubcommand(sub => sub.setName('list').setDescription('Liste complète des anniversaires'))
            .addSubcommand(sub => sub.setName('next').setDescription('Prochain anniversaire à fêter'))
            .addSubcommand(sub => sub.setName('remove').setDescription('Supprimer un anniversaire')
                .addUserOption(opt => opt.setName('membre').setDescription('Le membre'))
                .addStringOption(opt => opt.setName('motif').setDescription('Motif facultatif pour un autre membre').setMaxLength(250))),

        // Utilitaires & YouTube
        new SlashCommandBuilder().setName('serveur').setDescription('Informations complètes sur le serveur Regaïa'),
        new SlashCommandBuilder().setName('meteo').setDescription('Météo en direct d\'une ville')
            .addStringOption(opt => opt.setName('ville').setDescription('La ville').setRequired(true)),
        new SlashCommandBuilder().setName('pomodoro').setDescription('Session de travail Pomodoro')
            .addSubcommand(sub => sub.setName('lancer').setDescription('Démarrer un Pomodoro'))
            .addSubcommand(sub => sub.setName('stop').setDescription('Arrêter le Pomodoro')),
        new SlashCommandBuilder().setName('rappel').setDescription('Gérer tes rappels')
            .addSubcommand(sub => sub.setName('ajouter').setDescription('Programmer un rappel')
                .addStringOption(opt => opt.setName('temps').setDescription('Ex : 10min, 1h').setRequired(true))
                .addStringOption(opt => opt.setName('message').setDescription('Texte du rappel').setRequired(true))
                .addStringOption(opt=>opt.setName('recurrence').setDescription('Répéter le rappel').addChoices({name:'Tous les jours',value:'daily'},{name:'Toutes les semaines',value:'weekly'})))
            .addSubcommand(sub => sub.setName('list').setDescription('Voir tes rappels en attente'))
            .addSubcommand(sub => sub.setName('remove').setDescription('Supprimer un rappel')
                .addStringOption(opt => opt.setName('nom').setDescription('Nom du rappel').setRequired(true))),
        new SlashCommandBuilder().setName('aternos').setDescription('IP du serveur Minecraft'),
        new SlashCommandBuilder().setName('youtube').setDescription('Rechercher une vidéo sur YouTube')
            .addStringOption(opt => opt.setName('recherche').setDescription('Titre ou mot-clé').setRequired(true)),
        new SlashCommandBuilder().setName('last').setDescription('Dernière vidéo publiée d\'une chaîne')
            .addStringOption(opt => opt.setName('chaine').setDescription('Nom de la chaîne').setRequired(true)),
        new SlashCommandBuilder().setName('stats').setDescription('Statistiques d\'une chaîne YouTube')
            .addStringOption(opt => opt.setName('chaine').setDescription('Nom de la chaîne').setRequired(true)),
        new SlashCommandBuilder().setName('botinfo').setDescription('Infos techniques et version de Cacabot'),
        new SlashCommandBuilder().setName('about').setDescription('Infos techniques (raccourci)'),
        new SlashCommandBuilder().setName('ping').setDescription('Latence du bot et WebSocket'),
        new SlashCommandBuilder().setName('prune').setDescription('Supprimer les derniers messages')
            .addIntegerOption(opt => opt.setName('nombre').setDescription('Nombre de messages à supprimer').setRequired(true)),
        new SlashCommandBuilder().setName('embed').setDescription('Créateur ou modificateur d\'embed (Epsys-only)')
            .addStringOption(opt => opt.setName('modifier').setDescription('ID du message contenant l\'embed à modifier')),
        new SlashCommandBuilder().setName('up').setDescription('Remonter une suggestion ou un vote de roulette en bas du salon (Modos)')
            .addStringOption(opt => opt.setName('message').setDescription('ID ou lien du message de Cacabot à remonter').setRequired(true)),
        new SlashCommandBuilder()
            .setName('regadex')
            .setDescription('🃏 RegaDex TCG — Boosters, classeur, Store, flex & échanges')
            .addSubcommand(sub => sub.setName('hub').setDescription('Ouvrir le menu principal RegaDex'))
            .addSubcommand(sub => sub.setName('open').setDescription('Voir et ouvrir tes boosters Set 1 - Vestiges Regaïens disponibles'))
            .addSubcommand(sub => sub.setName('booster').setDescription('Alias de open — Ouvrir tes boosters disponibles'))
            .addSubcommand(sub => sub.setName('go').setDescription('Alias de open — Ouvrir tes boosters disponibles'))
            .addSubcommand(sub => sub.setName('store').setDescription('Ouvrir le RegaDex Store'))
            .addSubcommand(sub => sub.setName('claim').setDescription('Consulter et utiliser ton inventaire RegaDex'))
            .addSubcommand(sub => sub.setName('profil').setDescription('Voir ton profil RegaDex, tes paliers & ta wishlist'))
            .addSubcommand(sub => sub.setName('wishlist').setDescription('Gérer ta wishlist RegaDex (5 cartes max)')
                .addUserOption(opt => opt.setName('membre').setDescription('Voir la wishlist d\'un membre')))
            .addSubcommand(sub => sub.setName('classeur').setDescription('Afficher ton classeur Canvas (ou celui d\'un membre)')
                .addUserOption(opt => opt.setName('membre').setDescription('Membre à inspecter')))
            .addSubcommand(sub => sub.setName('carte').setDescription('Afficher une carte précise ou les explications')
                .addStringOption(opt => opt.setName('recherche').setDescription('Numéro (ex: 1-84, Ø1) ou nom de la carte')))
            .addSubcommand(sub => sub.setName('trade').setDescription('Proposer un échange de cartes (tous types d\'échanges autorisés)')
                .addUserOption(opt => opt.setName('membre').setDescription('Membre avec qui échanger')))
            .addSubcommand(sub => sub.setName('top').setDescription('Classements RegaDex (Total & Complétion Set 1 - Vestiges Regaïens)'))
            .addSubcommand(sub => sub.setName('flex').setDescription('Afficher ou modifier ta carte préférée (#regadex et #shitpost)')
                .addUserOption(opt => opt.setName('membre').setDescription('Voir la carte préférée d\'un membre'))
                .addStringOption(opt => opt.setName('modifier').setDescription('Définir ta nouvelle carte préférée (numéro ou nom)')))
            .addSubcommand(sub => sub.setName('notif').setDescription('Configurer la notification de booster gratuit')),
        new ContextMenuCommandBuilder()
            .setName('🆙 Remonter (up)')
            .setType(ApplicationCommandType.Message),
        new ContextMenuCommandBuilder()
            .setName('🔄 Échanger (RegaDex)')
            .setType(ApplicationCommandType.User)
    ].map(cmd => cmd.toJSON());

    // Priorité absolue : charger les données persistantes
    // avant les requêtes de déploiement des commandes Discord.
    // Une exception dans un écouteur async "ready" ne ferme PAS
    // automatiquement la connexion Discord. Refuser explicitement
    // tout fonctionnement sans données validées.
    try {
        await loadAll();
        await require('./security.js').synchroniserTribunauxExistants();
    } catch (error) {
        donneesChargees = false;
        console.error('🚨 ARRÊT DE SÉCURITÉ : restauration impossible.', error);
        process.exit(1);
        return;
    }

    try {
        if(!tcgData.migration315){
            await saveAll();
            migrateRegaDex315();
            await saveAll();
        }
    } catch (error) {
        donneesChargees = false;
        console.error('🚨 ARRÊT DE SÉCURITÉ : migration RegaDex impossible.', error);
        process.exit(1);
        return;
    }
    void ama315.restore().catch(()=>console.error('[AMA] Restauration indisponible'));
    void prepareMotusEmojis(client).catch(error=>console.error('[MOTUS] Initialisation des emojis :',error));

    // Retrouver d'abord une éventuelle publication Discord
    // effectuée avant la dernière confirmation de sauvegarde.
    // En cas d'échec, le journal reste présent et bloque
    // les nouveaux lancements, y compris forcés.
    await reconcilierPublicationPendu(client).catch(error => {
        console.error(
            '[PENDU] Réconciliation de publication impossible :',
            error
        );
    });

    // Reprendre une attribution Pendu interrompue seulement
    // après restauration des données Battle Pass et RegaDex.
    await reprendreRecompensesPendu().catch(error => {
        console.error(
            '[PENDU] Reprise des récompenses impossible :',
            error
        );
    });

    // Réessayer également sans redémarrer Cacabot lorsqu'une
    // attribution est restée en attente après une erreur réseau
    // ou un échec de sauvegarde.
    let repriseRecompensesPenduEnCours = false;
    const repriseRecompensesPenduInterval = setInterval(async () => {
        if (arretEnCours || repriseRecompensesPenduEnCours) return;
        repriseRecompensesPenduEnCours = true;
        try {
            // La réconciliation doit précéder la reprise des gains.
            await reconcilierPublicationPendu(client);
            await reprendreRecompensesPendu();
        } catch (error) {
            console.error(
                '[PENDU] Nouvelle tentative de réconciliation ' +
                'ou de reprise échouée :',
                error
            );
        } finally {
            repriseRecompensesPenduEnCours = false;
        }
    }, 60 * 1000);

    repriseRecompensesPenduInterval.unref?.();

    const serveurRebus = client.guilds.cache.get('720057528351850547')
        || await client.guilds.fetch('720057528351850547').catch(() => null);

    if (serveurRebus) {
        await restaurerSessionRebus(serveurRebus).catch(error => {
            console.error('[RÉBUS] Échec de restauration :', error);
        });
    }

    // Supprime les anciennes annonces sans publier de message de retour.
    await restaurerAvertissementsRedemarrageMinijeux();

    const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
    const REGAIA_GUILD_ID = '720057528351850547';

    for (const guild of client.guilds.cache.values()) {
        const body = guild.id === REGAIA_GUILD_ID ? slashCommands : [];

        try {
            await rest.put(
                Routes.applicationGuildCommands(client.user.id, guild.id),
                { body }
            );

            if (guild.id === REGAIA_GUILD_ID) {
                console.log(
                    `✅ Commandes Slash (/) déployées exclusivement sur ${guild.name}`
                );
            }
        } catch (err) {
            console.error(
                `Erreur déploiement Slash sur ${guild.name}:`,
                err.message
            );
        }
    }

    // Scan du Set 1 RegaDex + alerte intégrité si carte/asset manquant
    await scanSet1Cards(client);
    startPurgatory();
    await backfillRecentOpeningsTcg(client);
    void verifierSecretPantheonTcg(client).catch(err=>console.error('[TCG] Initialisation Panthéon secrètes :',err));
    scheduleNonOverlappingCheck('Panthéon secrètes',()=>verifierSecretPantheonTcg(client),60*1000);
    restaurerNotifsTcg(client);
    scheduleNonOverlappingCheck('inactivité des échanges TCG', () => verifierInactiviteTradesTcg(client), 10 * 60 * 1000);
    // Une vérification lente ne doit pas multiplier les appels Discord au tick suivant.
    let boosterHebdoEnCours = false;
    let queteCommunautaireEnCours = false;
    async function verifierBoosterHebdoSansChevauchement() {
        if (boosterHebdoEnCours) return;
        boosterHebdoEnCours = true;
        try {
            await verifierBoosterHebdoTcg(client);
        } catch (err) {
            console.error('[INDEX] Vérification booster hebdomadaire échouée :', err);
        } finally {
            boosterHebdoEnCours = false;
        }
    }
    async function verifierQueteCommunautaireSansChevauchement() {
        pruneMemberAdminSessions315();
        if (queteCommunautaireEnCours) return;
        queteCommunautaireEnCours = true;
        try {
            await verifierQueteCommunautaireTcg(client);
            await verifierRegaDex315(client);
        } catch (err) {
            console.error('[INDEX] Vérification quête communautaire échouée :', err);
        } finally {
            queteCommunautaireEnCours = false;
        }
    }
    // Rattrapage dès le démarrage, puis vérification toutes les minutes (heure de Paris).
    void verifierBoostersFestifsTcg(client).catch(err=>console.error('[FÊTES] Distribution différée :',err));
    scheduleNonOverlappingCheck('boosters festifs',()=>verifierBoostersFestifsTcg(client),60*1000);
    void verifierBoosterHebdoSansChevauchement();
    void verifierQueteCommunautaireSansChevauchement();
    setInterval(() => {
        void verifierBoosterHebdoSansChevauchement();
        void verifierQueteCommunautaireSansChevauchement();
    }, 60 * 1000);

    void startPlayScheduler(client, { getData: () => tcgData, save: () => demanderSauvegarde(), flush: () => saveAll() });

    // Réarmement des alertes roulette, votes publics et des rappels
    restaurerNotifsRoulette(client);
    if (typeof restaurerVotesRoulette === 'function') restaurerVotesRoulette(client);
    if (typeof restaurerRappels === 'function') restaurerRappels();

    // Envoi immédiat du message de retour à la seconde où les commandes sont opérationnelles
    (async () => {
        try {
            const salonNotif = await client.channels.fetch('1480756332373213275').catch(() => null);
            if (salonNotif) {
                const commitDeploie = deployedCommit();
                let commitDistant = null;
                if (!commitDeploie && process.env.GITHUB_TOKEN) {
                    const resCommits = await fetch('https://api.github.com/repos/R3GS/Cacabot/commits?sha=main&per_page=1', {
                        headers: {
                            'Authorization': `token ${process.env.GITHUB_TOKEN}`,
                            'Accept': 'application/vnd.github.v3+json'
                        },
                        signal: AbortSignal.timeout(5000)
                    }).then(r => r.ok ? r.json() : null).catch(() => null);
                    commitDistant = Array.isArray(resCommits) ? resCommits[0]?.sha : null;
                }
                const retour = updateIdentity({
                    deployed: commitDeploie, remote: commitDistant,
                    previous: dernierCommitSha, hasGithubToken: !!process.env.GITHUB_TOKEN
                });

                if (retour.announce) {
                    const versionTexte = ` *(Version ${getVersionString()})*`;
                    const enTete = `✅ Mise à jour faite, je suis de retour !${versionTexte}\n${retour.line}`;
                    const msgRetour = await salonNotif.send({
                        content: `${enTete}\nLaisse-moi encore 10 secondes et tu pourras exécuter des commandes...`,
                        components: construireBoutonsRedeploiement(),
                        flags: MessageFlags.SuppressEmbeds
                    });
                    if (retour.sha) {
                        dernierCommitSha = retour.sha;
                        demanderSauvegarde();
                    }
                    await retirerAnciensBoutonsRedeploiement(salonNotif, msgRetour.id);
                    setTimeout(async () => {
                        await msgRetour.edit({ content: `${enTete}\nTout est prêt :)`, flags: MessageFlags.SuppressEmbeds }).catch(() => {});
                    }, 10000);

                    // Envoi automatique du fichier index.js dans le salon d'archives de code
                    const salonCode = await client.channels.fetch('1556184304848085114').catch(() => null);
                    if (salonCode) {
                        const versionNom = getVersionString();
                        const dateStr = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) + ' à ' + new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris' });

                        await salonCode.send({
                            content: `📦 **Code source — Version ${versionNom}**\n-# *Déployé le ${dateStr}*`,
                            files: [{ attachment: './index.js', name: `index_v${versionNom}.js` }]
                        }).catch(err => console.error("Erreur envoi index.js :", err.message));
                    }
                }
            }
        } catch (err) {
            console.error("Erreur notification de mise à jour :", err.message);
        }
    })();

    cleanOldData();

    // Surveille les déploiements réellement actifs du Worker de production.
    const dashboardCfAccount = process.env.CACABOT_CF_ACCOUNT_ID;
    const dashboardCfToken = process.env.CACABOT_CF_READ_TOKEN;
    if (/^[a-f0-9]{32}$/i.test(dashboardCfAccount || '') && dashboardCfToken) {
        let dashboardDeployCheckRunning = false;
        let dashboardDeployWarned = false;
        const checkDashboardDeployment = async () => {
            if (arretEnCours || dashboardDeployCheckRunning) return;
            dashboardDeployCheckRunning = true;
            try {
                const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + dashboardCfAccount + '/workers/scripts/cacabot/deployments', {
                    headers: { Authorization: 'Bearer ' + dashboardCfToken, Accept: 'application/json' },
                    redirect: 'error', signal: AbortSignal.timeout(10000)
                });
                if (!response.ok) throw Error('HTTP ' + response.status);
                const body = await response.json();
                const deployments = body?.result?.deployments;
                if (!body.success || !Array.isArray(deployments)) throw Error('Réponse invalide');
                const latest = deployments.filter(d => typeof d?.id === 'string' && typeof d.created_on === 'string' && Number.isFinite(Date.parse(d.created_on))).sort((a,b) => Date.parse(b.created_on)-Date.parse(a.created_on))[0];
                if (!latest || latest.versions?.length !== 1 || latest.versions[0].percentage !== 100) return;
                if (dernierDeploiementDashboard === latest.id) return;
                if (dernierDeploiementDashboard !== null) {
                    const channel = await client.channels.fetch('1480756332373213275');
                    dernierMessageDashboard = await sendDashboardNotice(channel, dernierMessageDashboard);
                }
                dernierDeploiementDashboard = latest.id;
                demanderSauvegarde();
                dashboardDeployWarned = false;
            } catch {
                if (!dashboardDeployWarned) console.warn('[DASHBOARD] Vérification des déploiements Cloudflare indisponible.');
                dashboardDeployWarned = true;
            } finally { dashboardDeployCheckRunning = false; }
        };
        void checkDashboardDeployment();
        setInterval(() => void checkDashboardDeployment(), 60000).unref();
    }

    // Surveillance de l'activité en salon vocal pour le Battle Pass (chaque minute)
    setInterval(() => {
        const guildRegaia = client.guilds.cache.get('720057528351850547');
        if (!guildRegaia) return;

        const salonsVocaux = guildRegaia.channels.cache.filter(c => c.isVoiceBased());
        for (const salon of salonsVocaux.values()) {
            const membresHumains = salon.members.filter(m => !m.user.bot);
            // On compte les minutes si au moins 2 personnes sont ensemble dans le salon vocal
            if (membresHumains.size >= 2) {
                for (const membre of membresHumains.values()) {
                    if (!membre.voice.deaf && !membre.voice.serverDeaf) {
                        trackBattlePassProgress(membre.id, 'vocal_min', 1, {
                            groupeCount: membresHumains.size
                        });
                        // Points RegaDex : hors salon AFK et au moins 3 humains présents
                        if (salon.id !== AFK_VOCAL_CHANNEL_ID && membresHumains.size >= 3) {
                            trackTcgVocalMinute(membre.id, membre, salon.id);
                        }
                    }
                }
            }
        }
    }, 60 * 1000);

    // Évite les vérifications réseau simultanées si un appel dépasse son intervalle.
    function scheduleNonOverlappingCheck(label, task, intervalMs, immediate = false) {
        let running = false;
        const check = async () => {
            if (arretEnCours) return;
            if(running){perf315.metrics.record('task:overlap-skipped',0);return;}
            running = true;
            const finish=perf315.metrics.begin('task:'+label);
            try {
                await task();
            } catch (err) {
                console.error(`[INDEX] Vérification ${label} échouée :`, err);
            } finally {
                finish();
                running = false;
            }
        };
        const timer=setInterval(check,intervalMs);
        if(immediate)void check();
        return timer;
    }

    scheduleNonOverlappingCheck('Happy Hour', () => verifierHappyHour(client), 30 * 1000);
    scheduleNonOverlappingCheck('Twitch', () => verifierTwitchLive(client), 60 * 1000);
    scheduleNonOverlappingCheck('YouTube', () => verifierNouvellesVideosYouTube(), 3 * 60 * 1000); // Toutes les 3 minutes

    // Lancement et vérification automatique des mini-jeux (persisté contre les redéploiements)
    const verifierMotusAutomatique = async () => {
        if (!donneesChargees || arretEnCours) return;
        const {dailyParisParts,DAILY_LAUNCH_GRACE_MINUTES:dailyLaunchGraceMinutes}=require('./daily-game-plans.js');
        const {day:dateKey,hour:h,minute:m}=dailyParisParts(Date.now());
        // Rattrapage dans le quart d’heure, partagé avec les aperçus Dashboard.
        const guildRegaia = client.guilds.cache.get('720057528351850547');

        // 1. Lancement du Motus du matin à 10h00 (6 lettres)
        if (h === 10 && m >= 0 && m < dailyLaunchGraceMinutes && motusData.dateKey !== `${dateKey}_10h`) {
            if (guildRegaia) await envoyerMotusQuotidien(guildRegaia, 10);
            await saveAll().catch(err => console.error('[INDEX] Sauvegarde quotidienne échouée :', err));
        }

        // 2. Lancement du Rébus Regaïen à 15h00
        if (
            h === 15 &&
            m >= 0 &&
            m < dailyLaunchGraceMinutes &&
            rebusLastDateKey !== dateKey &&
            guildRegaia
        ) {
            const lancementReussi = await lancerSessionRebus(guildRegaia);

            if (lancementReussi) {
                rebusLastDateKey = dateKey;
                await saveAll().catch(console.error);
            }
        }

        // 3. Lancement du Motus du soir à 19h00 (7 lettres - Difficile)
        if (h === 19 && m >= 0 && m < dailyLaunchGraceMinutes && motusData.dateKey !== `${dateKey}_19h`) {
            if (guildRegaia) await envoyerMotusQuotidien(guildRegaia, 19);
            await saveAll().catch(err => console.error('[INDEX] Sauvegarde quotidienne échouée :', err));
        }

        // 4. Lancement du Pendu Quotidien à 20h00 (7 lettres - 1h)
        if (
            h === 20 &&
            m >= 0 &&
            m < dailyLaunchGraceMinutes &&
            penduData.dateKey !== dateKey
        ) {
            if (!guildRegaia) {
                console.warn(
                    '[PENDU] Lancement impossible : serveur Regaïa introuvable.'
                );
            } else {
                // Ne pas inscrire la date avant le lancement :
                // lancerPenduQuotidien() enregistre elle-même
                // la nouvelle session après l'envoi Discord.
                const lancementReussi = await lancerPenduQuotidien(
                    guildRegaia
                );

                if (lancementReussi) {
                    await saveAll().catch(error => {
                        console.error(
                            '[PENDU] Sauvegarde après lancement échouée :',
                            error
                        );
                    });
                } else {
                    console.warn(
                        '[PENDU] Lancement non confirmé. ' +
                        'Nouvelle vérification au prochain passage.'
                    );
                }
            }
        }

        // 5. Clôture de la manche du Pendu et lancement de la suivante.
        if (guildRegaia) await verifierManchesPendu(guildRegaia).catch(error => console.error('[PENDU] Vérification des manches :', error));

        if(guildRegaia) await verifierSuiteMotus315(guildRegaia).catch(error=>console.error('[MOTUS] Reprise des manches :',error));

    };
    scheduleNonOverlappingCheck('mini-jeux', verifierMotusAutomatique, 5 * 1000, true);

    // Tâches de fond sans bloquer l'état du bot
    const completeMembers = new Map();
    for (const guild of client.guilds.cache.values()) {
        const members = await guild.members.fetch().catch(() => null);
        if (members) completeMembers.set(guild.id, members);
    }
    dashboardMembersReady = true;
    console.log(`✅ Membres fetchés`);

    for (const guild of client.guilds.cache.values()) {
        await initialiserWebhooksRoulette(guild);
        if (guild.id === '720057528351850547') {
            try {
                const members = completeMembers.get(guild.id);
                const webhooks = await guild.fetchWebhooks().catch(() => null);
                const webhookIds = new Set([...(webhooks?.values() || [])]
                    .filter(w => w.name === 'Cacabot Roulette' && w.owner?.id === client.user.id)
                    .map(w => w.id));
                const result = repairQuotes(quotesData, {guildId:guild.id,
                    provenance:client.webhookMessagesAuthors, webhookIds, members,
                    locks:ROULETTE_ETATS.pseudoLock});
                if (result.repaired) {
                    demanderSauvegarde();
                    await saveAll();
                }
                console.log('[QUOTES] Migration : '+result.repaired+' réparées, '+result.unresolved+' non attribuées.');
            } catch (error) {
                console.warn('[QUOTES] Migration historique non terminée :', error?.message);
            }
        }
    }

    scheduleBirthdayCheck(client);
});

// =========================
//     LISTENER REACTIONS
// =========================

client.on('messageReactionAdd', async (reaction, user) => {
    if (!donneesChargees || arretEnCours) return;

    try {
        await handleSecurityReactionAdd(reaction, user);
    } catch (err) {
        console.error('[INDEX] Réaction de sécurité échouée :', err);
    }

    if (user.bot) return;

    // Anti-triche vote public : suppression immédiate de la réaction si l'accusé.e vote pour son propre sort
    if (client.activeVotes && client.activeVotes.has(reaction.message.id)) {
        const accusedId = client.activeVotes.get(reaction.message.id);
        if (user.id === accusedId) {
            await reaction.users.remove(user.id).catch(() => {});
            return;
        }
    }

    trackBattlePassProgress(user.id, 'reaction_add', 1, { targetAuthorId: reaction.message?.author?.id });
    if (reaction.emoji.name !== '🖕' && reaction.emoji.name !== 'middle_finger') return;

    const msg = reaction.message;
    if (msg.author.id !== client.user.id) return;

    const emojiReaction = msg.reactions.cache.find(r =>
        r.emoji.name === '🖕' || r.emoji.name === 'middle_finger'
    );
    if (emojiReaction && emojiReaction.count > 1) return;

    const memberNom = msg.guild?.members.cache.get(user.id)?.displayName ?? user.username;
    await msg.channel.send({ 
        content: `Bah alors, **${memberNom}**, on m'envoie un doigt d'honneur ?`,
        flags: [MessageFlags.SuppressNotifications]
    }).catch(err => console.error('[INDEX] Réponse à la réaction impossible :', err));
});

client.on('messageReactionRemove', async (reaction, user) => {
    if (!donneesChargees || arretEnCours) return;
    try {
        await handleSecurityReactionRemove(reaction, user);
    } catch (err) {
        console.error('[INDEX] Retrait de réaction de sécurité échoué :', err);
    }
});

function estSessionMiniJeuActive(channelId) {
    const maintenant = Date.now();

    if (channelId === MOTUS_CHANNEL_ID) {
        return Boolean(
            motusData?.mot &&
            !motusData.termine &&
            motusData.expireAt > maintenant
        );
    }

    if (channelId === REBUS_CHANNEL_ID) {
        return isRebusSessionActive();
    }

    if (channelId === PENDU_CHANNEL_ID) {
        return Boolean(
            penduData?.mot &&
            !penduData.termine &&
            penduData.expireAt > maintenant
        );
    }

    return false;
}

const dernierAuteurParSalon = new Map();
client.on('messageCreate', async (message) => {
    if (!donneesChargees || arretEnCours) return;
    try {
        await handleRouletteCouronne(message, dernierAuteurParSalon);

        // Les malus textuels ne modifient pas les propositions
        // pendant une session de Motus, Rébus, Pendu ou Arcade.
        // La Roulette vérifie aussi l'exemption Arcade à chaque envoi.
        if (estSessionMiniJeuActive(message.channelId)) return;

        await handleRouletteTransfoMessage(message, client);
    } catch (err) {
        console.error('[INDEX] Traitement des effets roulette échoué :', err);
    }
});

client.on('guildMemberUpdate', async (oldMember, newMember) => {
    if (!donneesChargees || arretEnCours) return;
    try {
        await handleRoulettePseudoLock(oldMember, newMember);
    } catch (err) {
        console.error('[INDEX] Gestion du pseudo roulette échouée :', err);
    }
});

// =========================
//   LISTENER MEMBER JOIN
// =========================

client.on('guildMemberAdd', async (member) => {
    if (!donneesChargees || arretEnCours) return;
    if (!Object.prototype.hasOwnProperty.call(topData.messages, member.id)) {
        topData.messages[member.id] = 0;

        demanderSauvegarde();

        console.log(
            `✅ Nouveau membre : ${member.displayName} ajouté au top`
        );
    }

    try {
        await handleWelcomeMemberAdd(member);
    } catch (err) {
        console.error('[INDEX] Accueil du nouveau membre échoué :', err);
    }
    try {
        await handleSecurityMemberAdd(member);
    } catch (err) {
        console.error('[INDEX] Vérification de sécurité du nouveau membre échouée :', err);
    }
});

client.on('voiceStateUpdate', async (oldState, newState) => {
    if (!donneesChargees || arretEnCours) return;

    if (oldState.channelId && !newState.channelId) {
        const bpJoueur = battlePassData?.joueurs?.[newState.id];
        if (bpJoueur) bpJoueur.vocalCurrentSessionMinutes = 0;
    }
    try {
        await handleVoiceStateUpdate(oldState, newState);
    } catch (err) {
        console.error('[INDEX] Traitement du salon vocal échoué :', err);
    }
});

// Ne pas ouvrir une session Discord si une autre instance locale
// utilise déjà le même jeton. Le verrou est libéré par l'OS au crash.
let instanceGuard315;
async function demarrerAvecVerrou() {
    const verrou = await acquireInstanceGuard(process.env.TOKEN);
    instanceGuard315 = verrou;
    console.log('🔒 Verrou local Cacabot actif (port ' + verrou.port + ').');
    try {
        await client.login(process.env.TOKEN);
    } catch (error) {
        await verrou.release();
        throw error;
    }
}

demarrerAvecVerrou().catch(error => {
    console.error('🚨 Démarrage Cacabot refusé :', error);
    // Les minuteurs du bot existent déjà à ce stade : un simple
    // exitCode laisserait un processus inactif tourner indéfiniment.
    // Aucun état membre n'a été chargé ou modifié par cette étape.
    process.exit(1);
});
