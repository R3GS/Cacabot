const {closePersonalMenu}=require('./qol.js');
const {serverAvatarURL,fetchServerAvatarURL}=require('./avatars.js');
/**
 * Module Outils & Utilitaires pour Cacabot
 * Pomodoro, Rappels, Météo, Serveur, Botinfo, Ping, Prune, Say, Edit, Aternos
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    StringSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ButtonStyle,
    ChannelType
} = require('discord.js');

const EPSYS_ID = '436218312574107658';
const BUG_AUTORISE_ID = '704593833421438996';
const MODO_ROLE_ID = '720081311716606004';

function estAutoriseBug(userId) {
    return userId === EPSYS_ID || userId === BUG_AUTORISE_ID;
}

let toolsState = {
    client: null,
    getTopData: () => ({ messages: {} }),
    getVersionString: () => '3.010',
    demanderSauvegarde: () => {},
    estModo: () => false,
    getSuggestionsData: () => new Map(),
    getRouletteVotesPublics: () => new Map(),
    buildVoteRouletteRow: null,
    migrateVoteRouletteMessage: () => {}
};

function initToolsState(bridge) {
    toolsState.client = bridge.client;
    if (bridge.getTopData) toolsState.getTopData = bridge.getTopData;
    if (bridge.getDailyData)toolsState.getDailyData=bridge.getDailyData;
    if (bridge.getVersionString) toolsState.getVersionString = bridge.getVersionString;
    if (bridge.demanderSauvegarde) toolsState.demanderSauvegarde = bridge.demanderSauvegarde;
    if (bridge.estModo) toolsState.estModo = bridge.estModo;
    if (bridge.getSuggestionsData) toolsState.getSuggestionsData = bridge.getSuggestionsData;
    if (bridge.getRouletteVotesPublics) toolsState.getRouletteVotesPublics = bridge.getRouletteVotesPublics;
    if (bridge.buildVoteRouletteRow) toolsState.buildVoteRouletteRow = bridge.buildVoteRouletteRow;
    if (bridge.migrateVoteRouletteMessage) toolsState.migrateVoteRouletteMessage = bridge.migrateVoteRouletteMessage;
}

function estModoAutoriseUp(member, userId) {
    if (userId === EPSYS_ID) return true;
    if (member?.roles?.cache?.has(MODO_ROLE_ID)) return true;
    return Boolean(toolsState.estModo?.(member));
}

async function resolveMessagePourUp(rawRef, currentChannel, guild, client) {
    if (!rawRef) return null;
    const clean = rawRef.trim();

    const linkMatch = clean.match(/discord\.com\/channels\/\d+\/(\d{17,20})\/(\d{17,20})/);
    if (linkMatch) {
        const ch = guild?.channels.cache.get(linkMatch[1])
            || await client.channels.fetch(linkMatch[1]).catch(() => null);
        if (ch?.isTextBased()) {
            return await ch.messages.fetch(linkMatch[2]).catch(() => null);
        }
        return null;
    }

    if (/^\d{17,20}$/.test(clean)) {
        let cible = await currentChannel?.messages?.fetch(clean).catch(() => null);
        if (!cible && guild) {
            for (const ch of guild.channels.cache.values()) {
                if (ch.isTextBased()) {
                    cible = await ch.messages.fetch(clean).catch(() => null);
                    if (cible) break;
                }
            }
        }
        return cible;
    }

    return null;
}

async function remonterMessageUtile(cibleMsg, client) {
    if (!cibleMsg) {
        return { ok: false, error: "❌ Message introuvable." };
    }
    if (cibleMsg.author?.id !== client.user.id) {
        return { ok: false, error: "❌ Je ne peux remonter que les messages envoyés par Cacabot !" };
    }

    const suggestionsData = toolsState.getSuggestionsData?.() || new Map();
    const votesPublics = toolsState.getRouletteVotesPublics?.() || new Map();

    const estSuggestionEnMap = suggestionsData.has(cibleMsg.id);
    const estSuggestionEmbed = cibleMsg.embeds?.some(e => e.title?.includes('SUGGESTION DU SERVEUR'));
    const estVoteRouletteEnMap = votesPublics.has(cibleMsg.id);
    const estVoteRouletteEmbed = cibleMsg.embeds?.some(e => e.title?.includes('VOTE PUBLIC !'));

    const estSuggestion = estSuggestionEnMap || estSuggestionEmbed;
    const estVoteRoulette = estVoteRouletteEnMap || estVoteRouletteEmbed;

    if (!estSuggestion && !estVoteRoulette) {
        return { ok: false, error: "❌ `!up` est uniquement utilisable sur les **suggestions** et les **votes publics de roulette** !" };
    }

    if (estVoteRouletteEnMap) {
        const voteData = votesPublics.get(cibleMsg.id);
        if (!voteData || voteData.cloture || (voteData.expireAt && Date.now() >= voteData.expireAt)) {
            return { ok: false, error: "❌ Ce vote public de roulette est déjà clôturé !" };
        }
    } else if (estVoteRouletteEmbed) {
        return { ok: false, error: "❌ Ce vote public de roulette est déjà clôturé ou introuvable !" };
    }

    const embeds = (cibleMsg.embeds || []).map(e => EmbedBuilder.from(e));
    const files = [...(cibleMsg.attachments?.values() || [])].map(a => a.url);

    let components = [];
    if (estVoteRouletteEnMap && typeof toolsState.buildVoteRouletteRow === 'function') {
        const voteData = votesPublics.get(cibleMsg.id);
        components = [
            toolsState.buildVoteRouletteRow(
                voteData.pour?.length || 0,
                voteData.contre?.length || 0,
                Boolean(voteData.cloture)
            )
        ];
    } else if (cibleMsg.components?.length > 0) {
        components = cibleMsg.components.map(r => ActionRowBuilder.from(r));
    }

    const newMsg = await cibleMsg.channel.send({
        content: cibleMsg.content || undefined,
        embeds: embeds.length > 0 ? embeds : undefined,
        components: components.length > 0 ? components : undefined,
        files: files.length > 0 ? files : undefined
    }).catch(() => null);

    if (!newMsg) {
        return { ok: false, error: "❌ Impossible de reposter le message dans ce salon." };
    }

    if (estSuggestionEnMap) {
        const suggData = suggestionsData.get(cibleMsg.id);
        suggestionsData.delete(cibleMsg.id);
        suggestionsData.set(newMsg.id, suggData);
        toolsState.demanderSauvegarde?.();
    }

    if (estVoteRouletteEnMap) {
        toolsState.migrateVoteRouletteMessage?.(cibleMsg.id, newMsg.id);
    } else if (client.activeVotes?.has(cibleMsg.id)) {
        const accusedId = client.activeVotes.get(cibleMsg.id);
        client.activeVotes.delete(cibleMsg.id);
        client.activeVotes.set(newMsg.id, accusedId);
    }

    if (estSuggestion) {
        if (cibleMsg.components?.length > 0) {
            await cibleMsg.edit({ components: [] }).catch(() => {});
        }
    } else {
        await cibleMsg.delete().catch(() => {});
    }
    return { ok: true, newMsg };
}

// =========================
//     ÉTATS EN MÉMOIRE
// =========================
const pendingRappels = new Map();
const pomoStats315=new Map();
const Visuals315=require('./community-visuals.js');
const rappelReports = new Map();
const pomodoroSessions = new Map();
const bugsList = [];
const archivedBugs = [];
const dashboardTools = require("./dashboard-tools.js");
let toolsReceipt = null;
function archiveBug(b){if(b&&!archivedBugs.some(x=>x.id===b.id))archivedBugs.push({...b,discordResolved:true});}
const checklistsMap = new Map(); // userId -> [{ id, title, createdAt, tasks: [{ id, text, done, author, url, hasImage, createdAt }] }]

function parseChecklistTask315(raw){
    let text=String(raw).trim(),priority='normale',due=null;
    const p=text.match(/^\[(haute|normale|basse)\]\s*/i);if(p){priority=p[1].toLowerCase();text=text.slice(p[0].length);}
    const d=text.match(/^\[(\d{4}-\d{2}-\d{2})\]\s*/);
    if(d){const date=new Date(d[1]+'T12:00:00Z');if(Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===d[1]){due=d[1];text=text.slice(d[0].length);}}
    return {text:(text||raw).slice(0,300),priority,due};
}
function generateChecklistId(prefix = 'cl') {
    return prefix+require('node:crypto').randomUUID();
}

function getUserChecklists(userId) {
    if (!checklistsMap.has(userId)) {
        checklistsMap.set(userId, []);
    }
    return checklistsMap.get(userId);
}

function serializeChecklistsMap() {
    const out = {};
    for (const [uid, list] of checklistsMap.entries()) {
        if (Array.isArray(list) && list.length > 0) {
            out[uid] = list;
        }
    }
    return out;
}

function loadChecklistsFromObject(obj) {
    checklistsMap.clear();
    if (!obj || typeof obj !== 'object') return;
    for (const [uid, list] of Object.entries(obj)) {
        if (Array.isArray(list) && list.length > 0) {
            checklistsMap.set(uid, list);
        }
    }
}

function buildChecklistProgressBar(done, total) {
    if (total === 0) return '⬜⬜⬜⬜⬜';
    const filled = Math.round((done / total) * 5);
    return '🟩'.repeat(filled) + '⬜'.repeat(5 - filled);
}

function buildChecklistsOverviewPayload(userId, user = null) {
    const lists = getUserChecklists(userId);
    const nomUser = user?.displayName || user?.username;

    const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(lists.length > 0 ? `📋 Checklists actives (${lists.length})` : '📋 Checklists actives')
        .setTimestamp();

    if (nomUser) {
        embed.setAuthor({
            name: `Checklists de ${nomUser}`,
            iconURL: typeof user?.displayAvatarURL === 'function' ? user.displayAvatarURL({ dynamic: true }) : undefined
        });
    }

    if (lists.length === 0) {
        embed.setDescription(
            "📭 **Aucune checklist active pour le moment !**\n\n" +
            "Clique sur **➕ Nouvelle checklist** ci-dessous pour en créer une, " +
            "ou tape `!checklist new [nom]`."
        );
    } else {
        let desc = `Tu as actuellement **${lists.length}** checklist${lists.length > 1 ? 's' : ''} active${lists.length > 1 ? 's' : ''} :\n\n`;

        lists.forEach((cl, idx) => {
            const total = cl.tasks.length;
            const done = cl.tasks.filter(t => t.done).length;
            const toutFini = total > 0 && done === total;
            const icone = cl.archived ? '📦' : toutFini ? '✅' : '📋';
            const prochaine = cl.tasks.find(t => !t.done);
            const apercu = total === 0
                ? '*(Aucune tâche pour le moment)*'
                : toutFini
                    ? '*(Toutes les tâches sont terminées !)*'
                    : `Prochaine : *${prochaine.text.slice(0, 60)}${prochaine.text.length > 60 ? '...' : ''}*`;

            desc += `**${idx + 1}.** ${icone} **${cl.title}** — \`${done}/${total}\` ${buildChecklistProgressBar(done, total)}\n` +
                    `> ${apercu}\n\n`;
        });

        if (desc.length > 3950) {
            desc = desc.slice(0, 3947) + '...';
        }

        embed.setDescription(desc);
    }

    embed.setFooter({ text: 'Sélectionne une checklist pour l\'ouvrir • !checklist new [nom] • Réponds à un message avec !checklist' });

    const components = [];

    if (lists.length > 0) {
        const selectOptions = lists.slice(0, 25).map((cl, idx) => {
            const total = cl.tasks.length;
            const done = cl.tasks.filter(t => t.done).length;
            const toutFini = total > 0 && done === total;
            return {
                label: `${idx + 1}. ${cl.title}`.slice(0, 100),
                description: `${done}/${total} tâche${total > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''}`,
                emoji: toutFini ? '✅' : '📋',
                value: cl.id
            };
        });

        const deleteOptions = lists.slice(0, 25).map((cl, idx) => {
            const total = cl.tasks.length;
            return {
                label: `${idx + 1}. ${cl.title}`.slice(0, 100),
                description: `Supprimer (${total} tâche${total > 1 ? 's' : ''})`,
                emoji: '🗑️',
                value: cl.id
            };
        });

        components.push(
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`checklist_select_${userId}`)
                    .setPlaceholder('📂 Sélectionner une checklist à ouvrir...')
                    .addOptions(selectOptions)
            )
        );

        components.push(
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`checklist_delete_${userId}`)
                    .setPlaceholder('🗑️ Enlever une checklist...')
                    .addOptions(deleteOptions)
            )
        );
    }

    components.push(
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`checklist_newbtn_${userId}`)
                .setLabel('➕ Nouvelle checklist')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`checklist_close_${userId}`)
                .setLabel('Fermer')
                .setEmoji('✖️')
                .setStyle(ButtonStyle.Secondary)
        )
    );

    return { embeds: [embed], components };
}

function buildChecklistDetailPayload(userId, checklistId, user = null) {
    const lists = getUserChecklists(userId);
    const cl = lists.find(c => c.id === checklistId);
    if (!cl) {
        return buildChecklistsOverviewPayload(userId, user);
    }

    const total = cl.tasks.length;
    const done = cl.tasks.filter(t => t.done).length;
    const toutFini = total > 0 && done === total;

    const embed = new EmbedBuilder()
        .setColor(toutFini ? 0x2ecc71 : 0x5865f2)
        .setTitle(`${toutFini ? '✅' : '📋'} Checklist : ${cl.title}${cl.archived?' (archivée)':''}`)
        .setTimestamp();

    if (total === 0) {
        embed.setDescription(
            "📭 **Aucune tâche dans cette checklist !**\n\n" +
            "Clique sur **➕ Ajouter une tâche** ci-dessous (ou réponds à un message avec `!checklist " + cl.title + "`)."
        );
    } else {
        let desc = `Progression : **${done}/${total}** tâche${total > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''} ${buildChecklistProgressBar(done, total)}\n\n`;

        cl.tasks.forEach((t, idx) => {
            const rawText = ((t.priority==='haute'?'[Priorité haute] ':t.priority==='basse'?'[Priorité basse] ':'')+(t.due?'[Échéance '+t.due.split('-').reverse().join('/')+'] ':'')+(t.text||'')).replace(/\n/g,' ').replace(/~~/g,'').trim();
            const truncated = rawText.length > 200 ? rawText.slice(0, 197) + '...' : rawText;

            if (t.done) {
                let line = `✅ **${idx + 1}.** ~~${truncated || 'Image / Média'}~~`;
                if (t.url) {
                    line += `\n— ${t.author ? `~~**${t.author}**~~ • ` : ''}([Aller au message](${t.url}))`;
                }
                desc += `${line}\n\n`;
            } else {
                let citation = '';
                if (truncated) {
                    citation = t.url ? `> *« ${truncated} »*` : truncated;
                }
                if (t.hasImage && t.url) {
                    citation += (citation ? '\n' : '') + `> 🖼️ [Lien vers le message avec image](${t.url})`;
                } else if (!citation && t.url) {
                    citation = `> [Accéder au message](${t.url})`;
                }
                let line = `⬜ **${idx + 1}.** ${citation}`;
                if (t.url) {
                    line += `\n— ${t.author ? `**${t.author}** • ` : ''}([Aller au message](${t.url}))`;
                }
                desc += `${line}\n\n`;
            }
        });

        if (desc.length > 3950) {
            desc = desc.slice(0, 3947) + '...';
        }
        embed.setDescription(desc);
    }

    embed.setFooter({
        text: total > 25
            ? 'Menu limité aux 25 premières tâches • Sélectionne une tâche pour la rayer/dérayer'
            : 'Sélectionne une tâche en bas pour la marquer comme terminée (elle sera rayée)'
    });

    const components = [];

    if (total > 0) {
        const taskOptions = cl.tasks.slice(0, 25).map((t, idx) => {
            const cleanText = (t.text || 'Image / Média').replace(/\n/g, ' ');
            return {
                label: `${idx + 1}. ${cleanText}`.slice(0, 100),
                description: t.done ? 'Terminée — cliquer pour décocher' : 'En cours — cliquer pour rayer',
                emoji: t.done ? '↩️' : '✅',
                value: t.id
            };
        });

        components.push(
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`checklist_toggle_${userId}_${cl.id}`)
                    .setPlaceholder('✅ Indiquer une tâche terminée (ou à refaire)...')
                    .setMinValues(1)
                    .setMaxValues(taskOptions.length)
                    .addOptions(taskOptions)
            )
        );
    }

    const btnRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`checklist_addbtn_${userId}_${cl.id}`)
            .setLabel('➕ Ajouter une tâche')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`checklist_back_${userId}`)
            .setLabel('⬅️ Toutes les checklists')
            .setStyle(ButtonStyle.Secondary)
    );

    if (done > 0) {
        btnRow.addComponents(
            new ButtonBuilder()
                .setCustomId(`checklist_cleardone_${userId}_${cl.id}`)
                .setLabel('🧹 Purger les rayées')
                .setStyle(ButtonStyle.Secondary)
        );
    }

    btnRow.addComponents(
        new ButtonBuilder()
            .setCustomId(`checklist_delone_${userId}_${cl.id}`)
            .setLabel('🗑️ Supprimer')
            .setStyle(ButtonStyle.Danger)
    );

    components.push(btnRow);

    return { embeds: [embed], components };
}

function buildBugListEmbed(bugs) {
    const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle("🐛 Liste des bugs à réparer dans le code")
        .setTimestamp();

    if (bugs.length === 0) {
        embed.setDescription("✅ **Aucun bug en attente !** Tout le code fonctionne à merveille.");
        return embed;
    }

    let desc = `Il y a actuellement **${bugs.length}** bug${bugs.length > 1 ? "s" : ""} répertorié${bugs.length > 1 ? "s" : ""} :\n\n`;

    bugs.forEach((b, idx) => {
        let citation = "";
        if (b.content && b.content.trim().length > 0) {
            const truncated = b.content.length > 200 ? b.content.slice(0, 197) + "..." : b.content;
            citation = `> *« ${truncated.replace(/\n/g, " ")} »*`;
        }
        if (b.hasImage) {
            citation += (citation ? "\n" : "") + `> 🖼️ [Lien vers le message avec image](${b.url})`;
        } else if (!citation) {
            citation = `> [Accéder au message](${b.url})`;
        }
        desc += `**${idx + 1}.** ${citation}\n— **${b.author}** • ([Aller au message](${b.url}))\n\n`;
    });

    embed.setDescription(desc.length>3900?desc.slice(0,3890)+"…":desc);
    embed.setFooter({ text: "!bug [texte] ou en réponse • !bug resolve [N] pour retirer" });
    return embed;
}

// Helper git commit count sécurisé
function getCommitCount() {
    try {
        const { execSync } = require('child_process');
        return execSync('git rev-list --count HEAD').toString().trim();
    } catch (e) {
        return null;
    }
}

// =========================
//        RAPPELS
// =========================
function scheduleRappel(channelId,targetId,texte,ms,imageUrl=null,options={}){
    const id=options.id||`${targetId}_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
    const triggerAt=options.triggerAt||Date.now()+ms,repeatMs=options.repeatMs||0;
    texte=String(texte||'Rappel').slice(0,1000);
    const record={id,targetId,texte,channelId,triggerAt,imageUrl,repeatMs,timeout:null};
    const previous=pendingRappels.get(id);if(previous?.timeout)clearTimeout(previous.timeout);

    const timeout = setTimeout(async () => {
        if(pendingRappels.get(id)!==record)return;
        const channel = toolsState.client?.channels.cache.get(channelId) 
            || await toolsState.client?.channels.fetch(channelId).catch(() => null);
        if(pendingRappels.get(id)!==record)return;
        if(!channel){scheduleRappel(channelId,targetId,texte,60_000,imageUrl,{id,triggerAt,repeatMs,retry:true});return;}

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`rappel_snooze_${targetId}_10min`)
                .setLabel('💤 +10 min')
                .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
                .setCustomId(`rappel_snooze_${targetId}_1h`)
                .setLabel('⏰ +1h')
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId(`rappel_report_${targetId}`)
                .setLabel('⏱️ Autre délai...')
                .setStyle(ButtonStyle.Secondary)
        );

        const payload = {
            content: `⏰ <@${targetId}> ! **Rappel :** ${texte}`,
            components: [row],allowedMentions:{parse:[],users:[targetId]},nonce:require('node:crypto').createHash('sha256').update(id+':'+triggerAt).digest('hex').slice(0,24),enforceNonce:true
        };

        if (imageUrl) {
            const embed = new EmbedBuilder()
                .setColor(0x5865f2)
                .setTitle('⏰ Ton Rappel')
                .setDescription(texte && texte !== '*(Image ci-jointe)*' ? texte : null)
                .setImage(imageUrl)
                .setFooter({ text: 'Cacabot Rappels' })
                .setTimestamp();
            payload.embeds = [embed];
        }

        const sent = await channel.send(payload).catch(() => null);

        if(pendingRappels.get(id)!==record)return;
        if(!sent){scheduleRappel(channelId,targetId,texte,60_000,imageUrl,{id,triggerAt,repeatMs,retry:true});return;}
        if (sent) {
            rappelReports.set(sent.id, { channelId, targetId, texte, imageUrl, sentAt: Date.now() });
            setTimeout(() => rappelReports.delete(sent.id), 24 * 60 * 60 * 1000);
        }
        if(repeatMs){const next=triggerAt+(Math.floor(Math.max(0,Date.now()-triggerAt)/repeatMs)+1)*repeatMs;scheduleRappel(channelId,targetId,texte,Math.max(0,next-Date.now()),imageUrl,{id,triggerAt:next,repeatMs});}
        else{pendingRappels.delete(id);toolsState.demanderSauvegarde?.();}
    }, Math.max(0,Math.min(ms,2147483647)));
    record.timeout=timeout;timeout.unref?.();pendingRappels.set(id,record);
    if(!options.restore&&!options.retry)toolsState.demanderSauvegarde?.();
    return id;
}

function buildRappelsListPayload(userId) {
    const mine = [...pendingRappels.entries()].filter(([, r]) => r.targetId === userId);
    if (mine.length === 0) {
        const embedVide = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle('⏰ Tes rappels')
            .setDescription("Tu n'as aucun rappel en attente pour le moment !");
        return { embeds: [embedVide], components: [] };
    }

    const fields = mine.sort((a, b) => a[1].triggerAt - b[1].triggerAt).slice(0, 25).map(([, r]) => {
        const remainingMs = r.triggerAt - Date.now();
        const mins = Math.max(0, Math.floor(remainingMs / 60000));
        const secs = Math.max(0, Math.floor((remainingMs % 60000) / 1000));
        const nomRappel = (r.texte || 'Image').slice(0, 250);
        const imgIcon = r.imageUrl ? ' 🖼️' : '';
        return { 
            name: `${nomRappel.slice(0,230)}${imgIcon}`, 
            value: `<t:${Math.floor(r.triggerAt/1000)}:f> • <t:${Math.floor(r.triggerAt/1000)}:R>`+(r.repeatMs?' • '+(r.repeatMs===86400000?'Quotidien':'Hebdomadaire'):''), 
            inline: false 
        };
    });

    const embed = new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(`⏰ Tes rappels (${mine.length})`)
        .addFields(fields);

    if (mine.length > 25) {
        embed.setFooter({ text: `Affichage des 25 premiers rappels sur ${mine.length}.` });
    }

    const options = mine.slice(0, 25).map(([id, r]) => {
        const remainingMs = r.triggerAt - Date.now();
        const mins = Math.max(0, Math.floor(remainingMs / 60000));
        const libelle = (r.texte || 'Image').slice(0, 80);
        return {
            label: `❌ ${libelle}`.slice(0, 100),
            description: mins > 0 ? `Expire dans environ ${mins} min` : 'Expire sous peu',
            value: id
        };
    });

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`rappel_delete_menu_${userId}`)
        .setPlaceholder('🗑️ Choisir un rappel à supprimer...')
        .addOptions(options);

    const row = new ActionRowBuilder().addComponents(menu);
    return { embeds: [embed], components: [row] };
}

// =========================
//        POMODORO
// =========================
function buildPomoControls(channelId) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`pomo_join_${channelId}`).setLabel('👥 Rejoindre').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`pomo_skip_${channelId}`).setLabel('⏭️ Passer').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`pomo_stop_${channelId}`).setLabel('⏹️ Arrêter').setStyle(ButtonStyle.Danger)
    );
}

async function startPomodoro(channel,participantsMention,workMin,breakMin,cycle,phase,reason,prior=null){
    if(prior?pomodoroSessions.get(channel.id)!==prior:pomodoroSessions.has(channel.id))return;
    if(!Number.isFinite(workMin)||!Number.isFinite(breakMin)||workMin<=0||breakMin<=0||workMin>120||breakMin>60)throw Error('Durée Pomodoro invalide.');
    const participants=[...new Set((participantsMention.match(/\d{17,20}/g)||[]))];
    const ownerId=prior?.ownerId||participants[0];if(!ownerId)return;
    const isWork=phase==='work',durationMin=isWork?workMin:breakMin;
    const session={ownerId,participants,joinedAt:new Map(participants.map(id=>[id,Date.now()])),message:null,timeout:null,phase,cycle,transitioning:false};
    pomodoroSessions.set(channel.id,session);
    const end=Date.now()+durationMin*60000;
    const embed=new EmbedBuilder().setColor(isWork?0xe74c3c:0x2ecc71).setTitle(isWork?'Pomodoro • Cycle '+cycle:'Pause • Cycle '+cycle).setDescription('**Objectif :** '+String(reason).slice(0,300)+'\nFin de la phase : <t:'+Math.floor(end/1000)+':R>').setFooter({text:'Cacabot Pomodoro • !pomodoro stats'});
    const payload={content:participants.map(id=>'<@'+id+'>').join(' '),embeds:[embed],components:[buildPomoControls(channel.id)],allowedMentions:{parse:[],users:participants}};
    try{const file=Visuals315.pomodoro({isWork,cycle,duration:durationMin,reason,end:new Date(end).toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris',hour:'2-digit',minute:'2-digit'}),participants:participants.length});embed.setDescription('Fin de la phase : <t:'+Math.floor(end/1000)+':R>').setImage('attachment://'+file.name);payload.files=[file];}catch(error){console.warn('[POMODORO] Canvas :',error.message);}
    try{session.message=await channel.send(payload);}catch(error){if(pomodoroSessions.get(channel.id)===session)pomodoroSessions.delete(channel.id);throw error;}
    if(pomodoroSessions.get(channel.id)!==session)return;
    const advance=async(completed)=>{
        if(session.transitioning||pomodoroSessions.get(channel.id)!==session)return;
        session.transitioning=true;clearTimeout(session.timeout);
        if(completed&&isWork){for(const uid of session.participants){const stats=pomoStats315.get(uid)||{minutes:0,sessions:0};const minutes=Math.max(0,Math.min(workMin,Math.floor((end-(session.joinedAt.get(uid)||end))/60000)));if(minutes){stats.minutes+=minutes;stats.sessions++;pomoStats315.set(uid,stats);}}toolsState.demanderSauvegarde?.();}
        await session.message.edit({components:[]}).catch(()=>{});
        try{await startPomodoro(channel,session.participants.map(id=>'<@'+id+'>').join(' '),workMin,breakMin,isWork?cycle:cycle+1,isWork?'break':'work',reason,session);}catch(error){console.error('[POMODORO]',error);}
    };
    session.timeout=setTimeout(()=>void advance(true),Math.max(0,end-Date.now()));session.timeout.unref?.();
    session.skip=()=>advance(false);
}

// =========================
//         MÉTÉO
// =========================
function serverDashboard315(guild,embed){
    const daily=toolsState.getDailyData?.()||{},today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),graph=[];
    for(let i=6;i>=0;i--){const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-i);const key=d.toISOString().slice(0,10);graph.push({label:key.slice(8)+'/'+key.slice(5,7),value:Object.values(daily[key]||{}).reduce((a,v)=>a+(Number(v)||0),0)});}
    const messages=Object.values(toolsState.getTopData().messages||{}).reduce((a,v)=>a+(Number(v)||0),0);
    embed.addFields({name:'Messages enregistrés',value:messages.toLocaleString('fr-FR'),inline:true},{name:'Activité des 7 derniers jours',value:graph.reduce((a,v)=>a+v.value,0).toLocaleString('fr-FR')+' messages',inline:true});
    return {embeds:[embed]};
}
async function fetchMeteoEmbed(ville) {
    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(ville)}&count=1&language=fr&format=json`,{signal:AbortSignal.timeout(8000)});if(!geoRes.ok)throw Error('Géocodage indisponible');
    const geoData = await geoRes.json();
    if (!geoData.results || geoData.results.length === 0) return null;

    const { latitude, longitude, name, country } = geoData.results[0];
    const meteoRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=4&timezone=auto`,{signal:AbortSignal.timeout(8000)});if(!meteoRes.ok)throw Error('Météo indisponible');
    const meteoData = await meteoRes.json();
    const current = meteoData.current;

    const weatherDesc = {
        0: '☀️ Ciel dégagé', 1: '🌤️ Plutôt dégagé', 2: '⛅ Partiellement nuageux', 3: '☁️ Couvert',
        45: '🌫️ Brouillard', 48: '🌫️ Brouillard givrant',
        51: '🌦️ Bruine légère', 53: '🌦️ Bruine', 55: '🌦️ Bruine forte',
        61: '🌧️ Pluie légère', 63: '🌧️ Pluie', 65: '🌧️ Pluie forte',
        71: '🌨️ Neige légère', 73: '🌨️ Neige', 75: '🌨️ Neige forte',
        80: '🌦️ Averses', 81: '🌦️ Averses fortes', 82: '⛈️ Averses violentes',
        95: '⛈️ Orage', 96: '⛈️ Orage avec grêle', 99: '⛈️ Orage violent avec grêle'
    };
    const description = weatherDesc[current.weather_code] || 'Conditions inconnues';

    const localTime = current.time.split('T')[1];
    const [h, m] = localTime.split(':');

    const forecast=(meteoData.daily?.time||[]).map((day,i)=>({label:day.slice(8)+'/'+day.slice(5,7),value:(weatherDesc[meteoData.daily.weather_code[i]]||'Conditions inconnues')+' • '+meteoData.daily.temperature_2m_min[i]+' à '+meteoData.daily.temperature_2m_max[i]+' °C • Pluie '+(meteoData.daily.precipitation_probability_max[i]??'—')+' %'}));
    const embed=new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle(`🌍 Météo à ${name}${country ? ', ' + country : ''}`)
        .setDescription(description)
        .addFields(
            { name: '🌡️ Température', value: `${current.temperature_2m}°C (ressenti ${current.apparent_temperature}°C)`, inline: true },
            { name: '💧 Humidité', value: `${current.relative_humidity_2m}%`, inline: true },
            { name: '💨 Vent', value: `${current.wind_speed_10m} km/h`, inline: true },
            { name: '🕒 Heure locale', value: `${h}h${m}`, inline: true }
        )
        .setFooter({ text: 'Données via Open-Meteo' })
        .setTimestamp();
    if(forecast.length)embed.addFields({name:'Prévisions sur 4 jours',value:forecast.map(d=>d.label+' — '+d.value).join('\n')});
    try{
        const days=(meteoData.daily?.time||[]).map((date,i)=>({date:date.slice(8)+'/'+date.slice(5,7),day:new Intl.DateTimeFormat('fr-FR',{weekday:'long',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z')),code:meteoData.daily.weather_code?.[i],description:weatherDesc[meteoData.daily.weather_code?.[i]]||'Conditions inconnues',min:meteoData.daily.temperature_2m_min?.[i],max:meteoData.daily.temperature_2m_max?.[i],rain:meteoData.daily.precipitation_probability_max?.[i]}));
        const file=Visuals315.weather({city:name,country,current,description,forecast:days,localTime:h+'h'+m});
        const visualEmbed=new EmbedBuilder().setColor(0x3498db).setTitle('Météo à '+name+(country?', '+country:'')).setImage('attachment://'+file.name).setFooter({text:'Données via Open-Meteo'}).setTimestamp();
        return {embeds:[visualEmbed],files:[file]};
    }catch(error){console.warn('[METEO] Canvas :',error.message);return {embeds:[embed]};}
}

// =========================
//    HANDLER MESSAGES (!)
// =========================
async function handleToolsMessage(message, response, client) {
    const raw = message.content.trim();
    const command = raw.split(/\s+/)[0].toLowerCase();

    // !aternos
    if (raw.toLowerCase().match(/!aternos\b/)) {
        await message.reply("L'IP actuelle du serveur Minecraft de Regaïa est : **papierprout.aternos.me**");
        return true;
    }

    // !ping
    if (command === '!ping' || response?.needsPing) {
        const sent = await message.reply('🏓 Pong !');
        const latence = sent.createdTimestamp - message.createdTimestamp;
        const wsLatence = client.ws.ping;
        const embed = new EmbedBuilder()
            .setColor(latence < 100 ? 0x2ecc71 : latence < 250 ? 0xf39c12 : 0xe74c3c)
            .setTitle('🏓 Pong !')
            .addFields(
                { name: '📨 Latence', value: `${latence}ms`, inline: true },
                { name: '🔌 WebSocket', value: `${wsLatence}ms`, inline: true }
            );
        await sent.edit({ content: null, embeds: [embed] });
        return true;
    }

    // !meteo
    if (command === '!meteo' || command === '!météo' || response?.needsMeteo) {
        const args = raw.split(/\s+/);
        const ville = args.slice(1).join(' ');
        if (!ville) {
            await message.reply('Usage : `!météo [ville]`\nEx : `!météo Paris`');
            return true;
        }
        try {
            const payload = await fetchMeteoEmbed(ville);
            if (!payload) return message.reply(`Ville introuvable : **${ville}**`);
            await message.reply(payload);
        } catch (e) {
            await message.reply("Erreur lors de la récupération de la météo.");
        }
        return true;
    }

    // !serveur
    if (command === '!serveur' || response?.needsServeur) {
        const guild = message.guild;
        if (!guild) return true;
        await guild.fetch();
        const owner = await guild.fetchOwner();
        const createdAt = guild.createdAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

        const embed = new EmbedBuilder()
            .setColor(0x00ebff)
            .setTitle(guild.name)
            .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }))
            .setDescription(guild.description || '*Aucune description*')
            .addFields(
                { name: '👑 Propriétaire', value: owner.user.tag, inline: true },
                { name: '📅 Création', value: createdAt, inline: true },
                { name: '\u200b', value: '\u200b', inline: true },
                { name: '👥 Membres', value: `${guild.memberCount}`, inline: true },
                { name: '💬 Salons', value: `${guild.channels.cache.size}`, inline: true },
                { name: '🏷️ Rôles', value: `${guild.roles.cache.size}`, inline: true },
                { name: '🚀 Niveau de boost', value: `Niveau ${guild.premiumTier}`, inline: true },
                { name: '💫 Boosts', value: `${guild.premiumSubscriptionCount}`, inline: true },
                { name: '🆔 ID', value: guild.id, inline: true }
            )
            .addFields({ name: '\u200b', value: '[🔗 Lien d\'invitation du serveur](https://discord.com/invite/maAbUYb)', inline: false });

        await message.reply(serverDashboard315(guild,embed));
        return true;
    }

    // !botinfo / !info
    if (command === '!botinfo' || command === '!about' || command === '!abt' || response?.needsInfo) {
        const startDate = new Date('2026-05-14T00:00:00');
        const diff = Date.now() - startDate;
        const totalHours = Math.floor(diff / (1000 * 60 * 60));
        const totalDays = Math.floor(totalHours / 24);
        const months = Math.floor(totalDays / 30);
        const days = totalDays % 30;
        const hours = totalHours % 24;

        let uptime = '';
        if (months > 0) uptime += `${months} mois, `;
        if (months > 0 || days > 0) uptime += `${days} jour${days > 1 ? 's' : ''}, `;
        uptime += `${hours} heure${hours > 1 ? 's' : ''}`;

        const versionStr = 'Version 3.010';

        const embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle('🤖 Infos de Cacabot')
            .setThumbnail(serverAvatarURL(message.guild?.members.me||client.user,{ dynamic: true, size: 256 }))
            .addFields(
                { name: '💻 Commandes', value: `69`, inline: true },
                { name: '💬 Messages de Cacabot', value: `${toolsState.getTopData().messages?.['1503495713097519355'] || 0}`, inline: true },
                { name: '\u200b', value: '\u200b', inline: true },
                { name: '👑 Créatrice', value: 'Epsys', inline: true },
                { name: '🤝 Collaboratrice', value: '[BDN](https://bdn-fr.xyz/)', inline: true },
                { name: '\u200b', value: '\u200b', inline: true },
                { name: '📑 Version', value: versionStr, inline: true },
                { name: '🕒 En ligne depuis', value: uptime, inline: true },
                { name: '\u200b', value: '\u200b', inline: true }
            );

        await message.reply({ embeds: [embed] });
        return true;
    }

    // !prune
    if (command === '!prune' || response?.needsPrune) {
        if (!message.member.permissions.has('ManageMessages') && message.author.id !== EPSYS_ID) {
            return message.reply("Tu n'as pas la permission de gérer les messages !");
        }
        const count = parseInt(raw.split(/\s+/)[1]);
        if (isNaN(count) || count < 1 || count > 100) {
            return message.reply("Précise un nombre entre 1 et 100 (ex: `!prune 10`).");
        }
        await message.delete().catch(() => {});
        const deleted = await message.channel.bulkDelete(count, true).catch(() => null);
        const msg = await message.channel.send(`🧹 **${deleted?.size ?? 0}** messages supprimés.`);
        setTimeout(() => msg.delete().catch(() => {}), 4000);
        return true;
    }

    // !rappel
    if (command === '!rappel' || response?.needsRappel) {
        const args = raw.split(/\s+/);
        const sub = args[1]?.toLowerCase();

        if (sub === 'list') {
            const payload = buildRappelsListPayload(message.author.id);
            return message.reply({ embeds: payload.embeds, components: payload.components });
        }

        if (sub === 'remove') {
            const query = args.slice(2).join(' ').trim().toLowerCase();
            if (!query) return message.reply("Précise le nom du rappel à supprimer.");

            const match = [...pendingRappels.entries()].find(([, r]) => r.targetId === message.author.id && r.texte.toLowerCase().includes(query));
            if (!match) return message.reply("Aucun rappel correspondant trouvé !");
            clearTimeout(match[1].timeout);
            pendingRappels.delete(match[0]);toolsState.demanderSauvegarde?.();
            return message.reply(`🗑️ Rappel supprimé : **${match[1].texte}**`);
        }

        const repeatMs=sub==='quotidien'?86400000:sub==='hebdomadaire'?7*86400000:0;
        if(repeatMs)args.splice(1,1);
        // Récupération de l'image (soit jointe, soit issue du message cité)
        let imageUrl = message.attachments.first()?.url || null;
        let texteCible = null;

        if (message.reference?.messageId) {
            const cibleMsg = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
            if (cibleMsg) {
                if (!imageUrl && cibleMsg.attachments.size > 0) {
                    imageUrl = cibleMsg.attachments.first().url;
                }
                if (!imageUrl && cibleMsg.embeds.length > 0 && cibleMsg.embeds[0].image) {
                    imageUrl = cibleMsg.embeds[0].image.url;
                }
                if (cibleMsg.content) {
                    texteCible = cibleMsg.content;
                }
            }
        }

        const isEpsys = message.author.id === EPSYS_ID;
        const looksLikeId = args[1] && /^\d{17,20}$/.test(args[1]);
        let targetId = message.author.id, timeStr, texte;

        if (looksLikeId && isEpsys) {
            targetId = args[1];
            timeStr = args[2]?.toLowerCase();
            texte = args.slice(3).join(' ');
        } else {
            timeStr = args[1]?.toLowerCase();
            texte = args.slice(2).join(' ');
        }

        const matchTemps = timeStr?.match(/^(\d+)(min|h|s)$/);
        if (!matchTemps) return message.reply('Format invalide ! Utilise `Xmin`, `Xh` ou `Xs`. Ex: `!rappel 10min gâteau au four`');

        const valeurTemps = Number(matchTemps[1]);
        const uniteTemps = matchTemps[2];
        const ms = valeurTemps * (uniteTemps === 'min' ? 60 * 1000 : uniteTemps === 'h' ? 60 * 60 * 1000 : 1000);

        if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 24 * 60 * 60 * 1000) return message.reply('Durée invalide (maximum 24h) !');

        texte = texte?.trim();
        if (!texte && !imageUrl) {
            if (texteCible) {
                texte = texteCible.slice(0, 200);
            } else {
                return message.reply('Ajoute le texte ou une image pour ton rappel. Exemple : `!rappel 10min sortir le gâteau`');
            }
        } else if (!texte && imageUrl) {
            texte = texteCible ? `« ${texteCible.slice(0, 150)} »` : '*(Image ci-jointe)*';
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`rappel_viewlist_${targetId}`)
                .setLabel('📋 Mes rappels')
                .setStyle(ButtonStyle.Secondary)
        );

        await message.reply({
            content: `⏰ Rappel enregistré ! Je ping <@${targetId}> dans **${timeStr}**.${imageUrl ? ' 🖼️' : ''}`,
            components: [row]
        });
        scheduleRappel(message.channel.id,targetId,texte,ms,imageUrl,{repeatMs});
        return true;
    }

    // !pomodoro
    if (command === '!pomodoro' || response?.needsPomodoro) {
        if(raw.split(/\s+/)[1]?.toLowerCase()==='stats'){const p=pomoStats315.get(message.author.id)||{minutes:0,sessions:0};return message.reply({embeds:[new EmbedBuilder().setColor(0xD4AF37).setTitle('🍅 Mes statistiques Pomodoro').setDescription('**'+p.sessions+' phases de travail terminées**\n**'+p.minutes+' minutes de concentration**\nObjectif conseillé : 25 min par session.')]});}
        if (pomodoroSessions.has(message.channel.id)) {
            return message.reply("Un pomodoro est déjà en cours dans ce salon !");
        }
        const workMenu = new StringSelectMenuBuilder()
            .setCustomId(`pomo_setup_work_${message.author.id}_${message.channel.id}`)
            .setPlaceholder('Durée de travail...')
            .addOptions([5,10,15,20,25,30,35,40,45,50,55,60].map(n => ({ label: `${n} minutes`, value: `${n}` })));

        const breakMenu = new StringSelectMenuBuilder()
            .setCustomId(`pomo_setup_break_${message.author.id}_${message.channel.id}`)
            .setPlaceholder('Durée de pause...')
            .addOptions([5,10,15,20,25,30].map(n => ({ label: `${n} minutes`, value: `${n}` })));

        const reasonMenu = new StringSelectMenuBuilder()
            .setCustomId(`pomo_setup_reason_${message.author.id}_${message.channel.id}`)
            .setPlaceholder('Raison...')
            .addOptions([
                { label: 'Devoirs', value: 'Devoirs', emoji: '📚' },
                { label: 'Montage', value: 'Montage', emoji: '🎬' },
                { label: 'Composition', value: 'Composition', emoji: '🎵' },
                { label: 'Écriture', value: 'Écriture', emoji: '✍️' },
                { label: 'Code', value: 'Code', emoji: '💻' }
            ]);

        const embed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('🍅 Configurer le Pomodoro')
            .setDescription('Choisis la durée de travail et la pause !')
            .addFields(
                { name: '⏱️ Travail', value: 'Non défini', inline: true },
                { name: '⏸️ Pause', value: 'Non défini', inline: true },
                { name: '🎯 Raison', value: 'Non défini', inline: true }
            );

        return message.reply({ embeds: [embed], components: [
            new ActionRowBuilder().addComponents(workMenu),
            new ActionRowBuilder().addComponents(breakMenu),
            new ActionRowBuilder().addComponents(reasonMenu)
        ]});
    }

    // !say (Epsys-only)
    if (command === '!say' || response?.needsSay) {
        if (message.author.id !== EPSYS_ID) return true;

        const args = raw.split(/\s+/);
        if (args.length < 2 && message.attachments.size === 0) {
            return message.reply("Usage : `!say [#salon ou ID_salon] [message]` (ou `!say [message]` dans le salon actuel)");
        }

        const firstArg = args[1] || '';
        let targetChannel = null;

        // 1. Mention Discord : #salon (<#123...>)
        if (message.mentions.channels.first()) {
            targetChannel = message.mentions.channels.first();
        }
        // 2. Par ID de salon direct : 1553954760900608091
        else if (/^\d{17,20}$/.test(firstArg)) {
            targetChannel = message.guild?.channels.cache.get(firstArg) 
                         ?? await message.client.channels.fetch(firstArg).catch(() => null);
        }
        // 3. Par nom tapé avec ou sans # : #roulette ou roulette
        else if (firstArg) {
            const cleanName = firstArg.replace(/^#/, '').toLowerCase();
            targetChannel = message.guild?.channels.cache.find(c => 
                c.isTextBased() && c.name.toLowerCase() === cleanName
            );
        }

        let texteToSend = '';
        if (targetChannel) {
            texteToSend = args.slice(2).join(' ');
        } else {
            // Si aucun salon n'a été spécifié, on envoie dans le salon actuel
            targetChannel = message.channel;
            texteToSend = raw.slice(4).trim();
        }

        const attachments = [...message.attachments.values()].map(a => a.url);
        if (!texteToSend && attachments.length === 0) {
            return message.reply("Précise un message ou ajoute une image à envoyer !");
        }

        await message.delete().catch(() => {});
        await targetChannel.send({
            content: texteToSend || undefined,
            files: attachments.length > 0 ? attachments : undefined
        }).catch(err => {
            message.channel.send(`❌ Impossible d'envoyer le message dans ce salon : ${err.message}`);
        });
        return true;
    }

    // !edit (Epsys-only)
    if (command === '!edit' || response?.needsEdit) {
        if (message.author.id !== EPSYS_ID) return true;
        const args = raw.split(/\s+/);
        const msgId = args[1];
        const newText = args.slice(2).join(' ');
        if (!msgId || !newText) return message.reply("Usage : `!edit [ID_message] [nouveau texte]`");
        const cible = await message.channel.messages.fetch(msgId).catch(() => null);
        if (!cible) return message.reply("Message introuvable.");
        if (cible.author.id !== client.user.id) return message.reply("Je ne peux modifier que mes messages !");
        await cible.edit(newText);
        await message.delete().catch(() => {});
        return true;
    }

    // !reply (Epsys-only, le petit frère de !say)
    if (command === '!reply' || response?.needsReply) {
        if (message.author.id !== EPSYS_ID) return true;

        const args = raw.split(/\s+/);
        const repliedMsgId = message.reference?.messageId;

        let targetMsgId = null;
        let texteToSend = '';

        if (/^\d{17,20}$/.test(args[1] || '')) {
            targetMsgId = args[1];
            texteToSend = args.slice(2).join(' ');
        } else if (repliedMsgId) {
            targetMsgId = repliedMsgId;
            texteToSend = args.slice(1).join(' ');
        }

        const attachments = [...message.attachments.values()].map(a => a.url);

        if (!targetMsgId || (!texteToSend && attachments.length === 0)) {
            return message.reply("Usage : `!reply [ID_message] [texte]` ou en répondant à un message : `!reply [texte]`");
        }

        let cibleMsg = await message.channel.messages.fetch(targetMsgId).catch(() => null);
        if (!cibleMsg && message.guild) {
            for (const ch of message.guild.channels.cache.values()) {
                if (ch.isTextBased()) {
                    cibleMsg = await ch.messages.fetch(targetMsgId).catch(() => null);
                    if (cibleMsg) break;
                }
            }
        }

        if (!cibleMsg) {
            return message.reply("❌ Message introuvable. Vérifie l'ID du message !");
        }

        await message.delete().catch(() => {});
        await cibleMsg.reply({
            content: texteToSend || undefined,
            files: attachments.length > 0 ? attachments : undefined
        }).catch(err => {
            message.channel.send(`❌ Impossible de répondre : ${err.message}`);
        });
        return true;
    }

    // !bug (Epsys + utilisatrice autorisée) / !bugs (Epsys-only)
    if (command === '!bug' || command === '!bugs') {
        if (command === '!bugs' && message.author.id !== EPSYS_ID) return true;
        if (command === '!bug' && !estAutoriseBug(message.author.id)) return true;

        const args = raw.split(/\s+/);
        const sub = args[1]?.toLowerCase();
        const repliedMsgId = message.reference?.messageId;
        const texteBug = raw.slice(command.length).trim();

        if (sub === 'clear' || sub === 'reset') {
            bugsList.forEach(archiveBug);
            bugsList.length = 0;
            toolsState.demanderSauvegarde?.();
            return message.reply("🧹 **Liste des bugs réinitialisée !**");
        }

        if (sub === 'resolve' || sub === 'del' || sub === 'remove') {
            const indexToRemove = parseInt(args[2], 10) - 1;
            if (isNaN(indexToRemove) || indexToRemove < 0 || indexToRemove >= bugsList.length) {
                return message.reply("Usage : `!bug resolve [numéro]` (ex: `!bug resolve 1`).");
            }

            const supprime = bugsList.splice(indexToRemove, 1)[0];
            archiveBug(supprime);
            toolsState.demanderSauvegarde?.();

            return message.reply(
                `✅ **Bug n°${indexToRemove + 1} résolu :**\n` +
                `> *« ${supprime.content ? supprime.content.slice(0, 80) : 'Image/Fichier'} »* de **${supprime.author}**`
            );
        }

        // !bug seul : afficher la liste des bugs enregistrés
        if (!texteBug && !repliedMsgId && message.attachments.size === 0) {
            const embed = buildBugListEmbed(bugsList);
            const components = [];

            if (bugsList.length > 0) {
                const options = bugsList.slice(0, 25).map((b, idx) => ({
                    label: `Bug #${idx + 1} (${b.author})`.slice(0, 50),
                    description: (b.content || 'Image / Média').slice(0, 50),
                    value: String(b.id)
                }));

                const menu = new StringSelectMenuBuilder()
                    .setCustomId('bug_resolve_select')
                    .setPlaceholder('✅ Marquer un bug comme résolu...')
                    .addOptions(options);

                components.push(new ActionRowBuilder().addComponents(menu));
            }

            return message.reply({ embeds: [embed], components });
        }

        let cibleMsg = message;

        // !bug en réponse, sans texte : enregistrer le message cité
        if (repliedMsgId && !texteBug) {
            cibleMsg = await message.channel.messages.fetch(repliedMsgId).catch(() => null);

            if (!cibleMsg) {
                return message.reply("❌ Impossible de récupérer le message répondu.");
            }
        }

        // !bug [texte] : enregistrer directement la description saisie
        // !bug [texte] en réponse : conserver aussi le lien du message cité
        let contenu = texteBug || cibleMsg.content || '';
        let auteur = cibleMsg.member?.displayName ?? cibleMsg.author.username;
        let auteurId = cibleMsg.author.id;
        let url = cibleMsg.url;
        let channelId = cibleMsg.channel.id;
        let hasImage = cibleMsg.attachments.size > 0;

        if (texteBug) {
            auteur = message.member?.displayName ?? message.author.username;
            auteurId = message.author.id;

            if (repliedMsgId) {
                const messageCite = await message.channel.messages.fetch(repliedMsgId).catch(() => null);

                if (messageCite) {
                    url = messageCite.url;
                    channelId = messageCite.channel.id;
                    hasImage = hasImage || messageCite.attachments.size > 0;
                }
            }
        }

        if (!contenu.trim() && !hasImage) {
            return message.reply(
                "❌ Précise un bug avec `!bug [texte]`, ajoute une image, " +
                "ou réponds à un message avec `!bug`."
            );
        }

        const bugId = texteBug ? message.id : cibleMsg.id;
        const dejaPresent = [...bugsList,...archivedBugs].some(b => b.id === bugId);

        if (dejaPresent) {
            return message.reply("⚠️ Ce bug est déjà présent dans la liste !");
        }

        bugsList.push({
            id: bugId,
            author: auteur,
            authorId: auteurId,
            channelId,
            url,
            content: contenu,
            hasImage,
            timestamp: Date.now()
        });

        toolsState.demanderSauvegarde?.();

        const embedListe = buildBugListEmbed(bugsList);

        await message.reply({
            content: "🐛 **Bug répertorié dans la liste avec succès !**",
            embeds: [embedListe]
        });

        return true;
    }

    // !checklist / !cl
    if (command === '!checklist' || command === '!checklists' || command === '!cl') {
        const userId = message.author.id;
        const userChecklists = getUserChecklists(userId);
        const rest = raw.slice(command.length).trim();
        const args = rest ? rest.split(/\s+/) : [];
        const sub = args[0]?.toLowerCase();
        const repliedMsgId = message.reference?.messageId;

        if (repliedMsgId) {
            const cibleMsg = await message.channel.messages.fetch(repliedMsgId).catch(() => null);
            if (!cibleMsg) {
                return message.reply("❌ Impossible de récupérer le message répondu.");
            }

            let targetChecklist = null;
            if (rest) {
                targetChecklist = userChecklists.find(c => c.title.toLowerCase() === rest.toLowerCase());
                if (!targetChecklist) {
                    targetChecklist = {
                        id: generateChecklistId('cl'),
                        title: rest.slice(0, 80),
                        createdAt: Date.now(),
                        tasks: []
                    };
                    userChecklists.push(targetChecklist);
                }
            } else if (userChecklists.length === 1) {
                targetChecklist = userChecklists[0];
            } else {
                targetChecklist = userChecklists.find(c => c.title.toLowerCase() === 'général');
                if (!targetChecklist) {
                    targetChecklist = {
                        id: generateChecklistId('cl'),
                        title: 'Général',
                        createdAt: Date.now(),
                        tasks: []
                    };
                    userChecklists.push(targetChecklist);
                }
            }

            const membreAuteur = cibleMsg.member?.displayName ?? cibleMsg.author.username;
            const hasImage = cibleMsg.attachments.size > 0;
            const dejaPresent = targetChecklist.tasks.some(t => t.url && t.url === cibleMsg.url);

            if (!dejaPresent) {
                targetChecklist.tasks.push({
                    id: generateChecklistId('t'),
                    text: cibleMsg.content || (hasImage ? 'Image / Média' : 'Message'),
                    done: false,
                    author: membreAuteur,
                    url: cibleMsg.url,
                    hasImage,
                    createdAt: Date.now()
                });
                toolsState.demanderSauvegarde?.();
            }

            const payload = buildChecklistDetailPayload(userId, targetChecklist.id, message.member || message.author);
            await message.reply({
                content: `📋 Tâche ajoutée à la checklist **${targetChecklist.title}** !`,
                ...payload
            });
            return true;
        }

        if(sub==='modele'||sub==='modèle'||sub==='template'){
            const models={courses:['Vérifier les placards','Faire la liste des courses','Passer au magasin'],menage:['Ranger','Dépoussiérer','Aspirer','Nettoyer les surfaces'],projet:['Définir l’objectif','Lister les tâches','Préparer les ressources','Vérifier le résultat']};
            const key=String(args[1]||'').toLowerCase();if(!models[key])return message.reply('Modèles : `!checklist modele courses`, `menage` ou `projet`.');
            const cl={id:generateChecklistId('cl'),title:'Modèle '+key,createdAt:Date.now(),tasks:models[key].map(text=>({id:generateChecklistId('t'),text,done:false,createdAt:Date.now()}))};
            userChecklists.push(cl);toolsState.demanderSauvegarde?.();return message.reply(buildChecklistDetailPayload(userId,cl.id,message.member||message.author));
        }
        if (sub === 'new' || sub === 'create' || sub === 'creer' || sub === 'créer') {
            const nom = args.slice(1).join(' ').trim();
            if (!nom) {
                return message.reply("Usage : `!checklist new [nom]` (ou clique sur **➕ Nouvelle checklist** après `!checklist`).");
            }
            const existante = userChecklists.find(c => c.title.toLowerCase() === nom.toLowerCase());
            if (existante) {
                const payload = buildChecklistDetailPayload(userId, existante.id, message.member || message.author);
                return message.reply({ content: `📋 La checklist **${existante.title}** existe déjà, la voici :`, ...payload });
            }
            const nouvelle = {
                id: generateChecklistId('cl'),
                title: nom.slice(0, 80),
                createdAt: Date.now(),
                tasks: []
            };
            userChecklists.push(nouvelle);
            toolsState.demanderSauvegarde?.();
            const payload = buildChecklistDetailPayload(userId, nouvelle.id, message.member || message.author);
            return message.reply({ content: `✅ Checklist **${nouvelle.title}** créée !`, ...payload });
        }

        if (sub === 'add' || sub === 'ajouter') {
            const body = args.slice(1).join(' ').trim();
            if (!body) {
                return message.reply("Usage : `!checklist add [nom] | [tâche]` (ou `!checklist add [tâche]` si tu n'as qu'une checklist).");
            }

            let targetChecklist = null;
            let taskText = '';

            if (body.includes('|')) {
                const [nomPart, ...taskParts] = body.split('|');
                const nom = nomPart.trim();
                taskText = taskParts.join('|').trim();
                if (!nom || !taskText) {
                    return message.reply("Usage : `!checklist add [nom] | [tâche]`");
                }
                targetChecklist = userChecklists.find(c => c.title.toLowerCase() === nom.toLowerCase());
                if (!targetChecklist) {
                    targetChecklist = {
                        id: generateChecklistId('cl'),
                        title: nom.slice(0, 80),
                        createdAt: Date.now(),
                        tasks: []
                    };
                    userChecklists.push(targetChecklist);
                }
            } else {
                taskText = body;
                if (userChecklists.length === 1) {
                    targetChecklist = userChecklists[0];
                } else {
                    targetChecklist = userChecklists.find(c => c.title.toLowerCase() === 'général');
                    if (!targetChecklist) {
                        targetChecklist = {
                            id: generateChecklistId('cl'),
                            title: 'Général',
                            createdAt: Date.now(),
                            tasks: []
                        };
                        userChecklists.push(targetChecklist);
                    }
                }
            }

            targetChecklist.tasks.push({
                id: generateChecklistId('t'),
                text: taskText.slice(0, 300),
                done: false,
                author: null,
                url: null,
                hasImage: false,
                createdAt: Date.now()
            });
            toolsState.demanderSauvegarde?.();

            const payload = buildChecklistDetailPayload(userId, targetChecklist.id, message.member || message.author);
            return message.reply({ content: `➕ Tâche ajoutée à **${targetChecklist.title}** !`, ...payload });
        }

        if (rest) {
            const match = userChecklists.find(c => c.title.toLowerCase() === rest.toLowerCase())
                || userChecklists.find(c => c.title.toLowerCase().includes(rest.toLowerCase()));
            if (match) {
                const payload = buildChecklistDetailPayload(userId, match.id, message.member || message.author);
                return message.reply(payload);
            }
        }

        const payload = buildChecklistsOverviewPayload(userId, message.member || message.author);
        return message.reply(payload);
    }

    // !up (Modos + Epsys)
    if (command === '!up' || response?.needsUp) {
        if (!estModoAutoriseUp(message.member, message.author.id)) {
            await message.reply("🛡️ Seuls les modérateurs peuvent utiliser `!up` !");
            return true;
        }

        const args = raw.split(/\s+/);
        let cibleMsg = null;

        if (message.reference?.messageId) {
            cibleMsg = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
        } else if (args[1]) {
            cibleMsg = await resolveMessagePourUp(args[1], message.channel, message.guild, client);
        } else {
            await message.reply("Usage : réponds à une suggestion ou à un vote roulette avec `!up` (ou `!up [ID / lien du message]`).");
            return true;
        }

        const res = await remonterMessageUtile(cibleMsg, client);
        if (!res.ok) {
            await message.reply(res.error);
        }
        return true;
    }

    return false;
}

// =========================
//    HANDLER SLASH (/)
// =========================
async function handleToolsSlash(interaction, client) {
    const { commandName } = interaction;

    if (commandName === 'ping') {
        await interaction.deferReply();
        const replyMsg = await interaction.fetchReply();
        const latence = replyMsg.createdTimestamp - interaction.createdTimestamp;
        const wsLatence = client.ws.ping;
        const embed = new EmbedBuilder()
            .setColor(latence < 100 ? 0x2ecc71 : latence < 250 ? 0xf39c12 : 0xe74c3c)
            .setTitle('🏓 Pong !')
            .addFields(
                { name: '📨 Latence', value: `${latence}ms`, inline: true },
                { name: '🔌 WebSocket', value: `${wsLatence}ms`, inline: true }
            );
        return interaction.editReply({ embeds: [embed] });
    }

    if (commandName === 'aternos') {
        return interaction.reply("L'IP actuelle du serveur Minecraft de Regaïa est : **papierprout.aternos.me**");
    }

    if (commandName === 'serveur') {
        const guild = interaction.guild;
        if (!guild) return interaction.reply({ content: "Uniquement sur serveur.", flags: 64 });
        await guild.fetch();
        const owner = await guild.fetchOwner();
        const createdAt = guild.createdAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

        const embed = new EmbedBuilder()
            .setColor(0x00ebff)
            .setTitle(guild.name)
            .setThumbnail(guild.iconURL({ dynamic: true, size: 256 }))
            .setDescription(guild.description || '*Aucune description*')
            .addFields(
                { name: '👑 Propriétaire', value: owner.user.tag, inline: true },
                { name: '📅 Création', value: createdAt, inline: true },
                { name: '\u200b', value: '\u200b', inline: true },
                { name: '👥 Membres', value: `${guild.memberCount}`, inline: true },
                { name: '💬 Salons', value: `${guild.channels.cache.size}`, inline: true },
                { name: '🏷️ Rôles', value: `${guild.roles.cache.size}`, inline: true },
                { name: '🚀 Boost', value: `Niveau ${guild.premiumTier}`, inline: true },
                { name: '💫 Boosts', value: `${guild.premiumSubscriptionCount}`, inline: true },
                { name: '🆔 ID', value: guild.id, inline: true }
            )
            .addFields({ name: '\u200b', value: '[🔗 Invitation](https://discord.com/invite/maAbUYb)', inline: false });

        return interaction.reply(serverDashboard315(guild,embed));
    }

    if (commandName === 'meteo') {
        const ville = interaction.options.getString('ville');
        await interaction.deferReply();
        try {
            const payload = await fetchMeteoEmbed(ville);
            if (!payload) return interaction.editReply(`Ville introuvable : **${ville}**`);
            return interaction.editReply(payload);
        } catch (e) {
            return interaction.editReply("Erreur météo.");
        }
    }

    if (commandName === 'prune') {
        if (!interaction.member.permissions.has('ManageMessages') && interaction.user.id !== EPSYS_ID) {
            return interaction.reply({ content: "Permission insuffisante !", flags: 64 });
        }
        const count = interaction.options.getInteger('nombre');
        await interaction.deferReply({ flags: 64 });
        const deleted = await interaction.channel.bulkDelete(count, true).catch(() => null);
        return interaction.editReply(`🧹 **${deleted?.size ?? 0}** messages supprimés.`);
    }

    if (commandName === 'pomodoro') {
        const sub = interaction.options.getSubcommand();
        if (sub === 'stop') {
            if (!pomodoroSessions.has(interaction.channel.id)) {
                return interaction.reply({ content: "Aucun pomodoro en cours !", flags: 64 });
            }
            const s = pomodoroSessions.get(interaction.channel.id);
            if (s.ownerId !== interaction.user.id && interaction.user.id !== EPSYS_ID) {
                return interaction.reply({ content: "Seule la personne qui a lancé ce pomodoro peut l'arrêter.", flags: 64 });
            }
            clearTimeout(s.timeout);pomodoroSessions.delete(interaction.channel.id);
            await s.message?.delete().catch(()=>{});
            return interaction.reply("⏹️ Pomodoro arrêté !");
        }
        if (sub === 'lancer') {
            if (pomodoroSessions.has(interaction.channel.id)) {
                return interaction.reply({ content: "Un pomodoro est déjà en cours !", flags: 64 });
            }
            const workMenu = new StringSelectMenuBuilder()
                .setCustomId(`pomo_setup_work_${interaction.user.id}_${interaction.channel.id}`)
                .setPlaceholder('Durée travail...')
                .addOptions([5,10,15,20,25,30,35,40,45,50,55,60].map(n => ({ label: `${n} minutes`, value: `${n}` })));

            const breakMenu = new StringSelectMenuBuilder()
                .setCustomId(`pomo_setup_break_${interaction.user.id}_${interaction.channel.id}`)
                .setPlaceholder('Durée pause...')
                .addOptions([5,10,15,20,25,30].map(n => ({ label: `${n} minutes`, value: `${n}` })));

            const reasonMenu = new StringSelectMenuBuilder()
                .setCustomId(`pomo_setup_reason_${interaction.user.id}_${interaction.channel.id}`)
                .setPlaceholder('Raison...')
                .addOptions([
                    { label: 'Devoirs', value: 'Devoirs', emoji: '📚' },
                    { label: 'Montage', value: 'Montage', emoji: '🎬' },
                    { label: 'Composition', value: 'Composition', emoji: '🎵' },
                    { label: 'Écriture', value: 'Écriture', emoji: '✍️' },
                    { label: 'Code', value: 'Code', emoji: '💻' }
                ]);

            const embed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle('🍅 Configurer le Pomodoro')
                .setDescription('Choisis la durée de travail et la pause !')
                .addFields(
                    { name: '⏱️ Travail', value: 'Non défini', inline: true },
                    { name: '⏸️ Pause', value: 'Non défini', inline: true },
                    { name: '🎯 Raison', value: 'Non défini', inline: true }
                );

            return interaction.reply({ embeds: [embed], components: [
                new ActionRowBuilder().addComponents(workMenu),
                new ActionRowBuilder().addComponents(breakMenu),
                new ActionRowBuilder().addComponents(reasonMenu)
            ]});
        }
    }

    if (commandName === 'rappel') {
        const sub = interaction.options.getSubcommand();
        if (sub === 'list') {
            const payload = buildRappelsListPayload(interaction.user.id);
            return interaction.reply({ embeds: payload.embeds, components: payload.components });
        }
        if (sub === 'remove') {
            const query = interaction.options.getString('nom').trim().toLowerCase();
            if (!query) return interaction.reply({ content: "Indique un mot du rappel à supprimer.", flags: 64 });
            const match = [...pendingRappels.entries()].find(([, r]) => r.targetId === interaction.user.id && r.texte.toLowerCase().includes(query));
            if (!match) return interaction.reply({ content: "Rappel introuvable !", flags: 64 });
            clearTimeout(match[1].timeout);
            pendingRappels.delete(match[0]);toolsState.demanderSauvegarde?.();
            return interaction.reply(`🗑️ Rappel supprimé : **${match[1].texte}**`);
        }
        if (sub === 'ajouter') {
            const timeStr = interaction.options.getString('temps').toLowerCase();
            const texte = interaction.options.getString('message');
            const matchTemps = timeStr.match(/^(\d+)(min|h|s)$/);
            if (!matchTemps) return interaction.reply({ content: "Format invalide ! (ex: `15min`)", flags: 64 });

            const valeurTemps = Number(matchTemps[1]);
            const uniteTemps = matchTemps[2];
            const ms = valeurTemps * (uniteTemps === 'min' ? 60 * 1000 : uniteTemps === 'h' ? 60 * 60 * 1000 : 1000);

            if (!Number.isSafeInteger(ms) || ms <= 0 || ms > 24 * 60 * 60 * 1000) {
                return interaction.reply({ content: "Durée invalide : utilise un délai supérieur à zéro et inférieur ou égal à 24 heures.", flags: 64 });
            }
            if (!texte?.trim()) {
                return interaction.reply({ content: "Ajoute le texte du rappel.", flags: 64 });
            }

            const repeat=interaction.options.getString('recurrence');
            scheduleRappel(interaction.channel.id,interaction.user.id,texte.trim(),ms,null,{repeatMs:repeat==='daily'?86400000:repeat==='weekly'?7*86400000:0});
            return interaction.reply(`⏰ Rappel enregistré dans **${timeStr}** pour : **${texte}**.`);
        }
    }

    if (commandName === 'botinfo' || commandName === 'about') {
        const startDate = new Date('2026-05-14T00:00:00');
        const diff = Date.now() - startDate;
        const totalHours = Math.floor(diff / (1000 * 60 * 60));
        const totalDays = Math.floor(totalHours / 24);
        const months = Math.floor(totalDays / 30);
        const days = totalDays % 30;
        const hours = totalHours % 24;

        let uptime = '';
        if (months > 0) uptime += `${months} mois, `;
        if (months > 0 || days > 0) uptime += `${days} jour${days > 1 ? 's' : ''}, `;
        uptime += `${hours} heure${hours > 1 ? 's' : ''}`;

        const versionStr = 'Version 3.010';

        const embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle('🤖 Infos de Cacabot')
            .setThumbnail(serverAvatarURL(interaction.guild?.members.me||client.user,{ dynamic: true, size: 256 }))
            .addFields(
                { name: '💻 Commandes', value: `69`, inline: true },
                { name: '💬 Messages envoyés', value: `${toolsState.getTopData().messages?.['1503495713097519355'] || 0}`, inline: true },
                { name: '\u200b', value: '\u200b', inline: true },
                { name: '👑 Créatrice', value: 'Epsys', inline: true },
                { name: '🤝 Collaboratrice', value: '[BDN](https://bdn-fr.xyz/)', inline: true },
                { name: '\u200b', value: '\u200b', inline: true },
                { name: '📑 Version', value: versionStr, inline: true },
                { name: '🕒 En ligne depuis', value: uptime, inline: true },
                { name: '\u200b', value: '\u200b', inline: true }
            );

        return interaction.reply({ embeds: [embed] });
    }

    if (commandName === 'up') {
        if (!estModoAutoriseUp(interaction.member, interaction.user.id)) {
            return interaction.reply({ content: "🛡️ Seuls les modérateurs peuvent utiliser `/up` !", flags: 64 });
        }

        const ref = interaction.options.getString('message');
        await interaction.deferReply({ flags: 64 });

        const cibleMsg = await resolveMessagePourUp(ref, interaction.channel, interaction.guild, client);
        const res = await remonterMessageUtile(cibleMsg, client);

        if (!res.ok) {
            return interaction.editReply({ content: res.error });
        }
        return interaction.editReply({ content: "🆙 Message remonté tout en bas du salon !" });
    }

    return false;
}

// =========================
//    HANDLER INTERACTIONS
// =========================
async function handleToolsInteraction(interaction, client) {
    // Menu contextuel Discord (clic droit -> Applications -> 🆙 Remonter (up))
    if (interaction.isMessageContextMenuCommand() && interaction.commandName === '🆙 Remonter (up)') {
        if (!estModoAutoriseUp(interaction.member, interaction.user.id)) {
            return interaction.reply({ content: "🛡️ Seuls les modérateurs peuvent utiliser cette action !", flags: 64 });
        }

        await interaction.deferReply({ flags: 64 });
        const cibleMsg = interaction.targetMessage;
        const res = await remonterMessageUtile(cibleMsg, client);

        if (!res.ok) {
            return interaction.editReply({ content: res.error });
        }
        return interaction.editReply({ content: "🆙 Message remonté tout en bas du salon !" });
    }

    // Résolution d'un bug en 1 clic via le menu
    if (interaction.isStringSelectMenu() && interaction.customId === 'bug_resolve_select') {
        if (!estAutoriseBug(interaction.user.id)) {
            return interaction.reply({
                content: "🛡️ Tu n'as pas l'autorisation de résoudre les bugs.",
                flags: 64
            });
        }

        const idx = bugsList.findIndex(b=>b.id===interaction.values[0]);
        if (idx<0) {
            return interaction.reply({ content: "Bug introuvable ou déjà résolu.", flags: 64 });
        }

        const supprime = bugsList.splice(idx, 1)[0];
        archiveBug(supprime);
        toolsState.demanderSauvegarde?.();

        const embedMaj = buildBugListEmbed(bugsList);
        const componentsMaj = [];
        if (bugsList.length > 0) {
            const options = bugsList.slice(0, 25).map((b, i) => ({
                label: `Bug #${i + 1} (${b.author})`.slice(0, 50),
                description: (b.content || 'Image / Média').slice(0, 50),
                value: String(b.id)
            }));
            const menu = new StringSelectMenuBuilder()
                .setCustomId('bug_resolve_select')
                .setPlaceholder('✅ Marquer un bug comme résolu...')
                .addOptions(options);
            componentsMaj.push(new ActionRowBuilder().addComponents(menu));
        }

        await interaction.update({ embeds: [embedMaj], components: componentsMaj });
        await interaction.followUp({ content: `✅ **Bug n°${idx + 1} résolu :**\n> *« ${supprime.content ? supprime.content.slice(0, 80) : 'Image'} »* de **${supprime.author}**`, flags: 64 });
        return true;
    }

    // =========================
    //        CHECKLISTS
    // =========================

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('checklist_select_')) {
        const ownerId = interaction.customId.split('_')[2];
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce n'est pas ta checklist ! Tape `!checklist` pour gérer les tiennes.", flags: 64 });
        }

        const checklistId = interaction.values[0];
        const payload = buildChecklistDetailPayload(ownerId, checklistId, interaction.member || interaction.user);
        await interaction.update({ content: null, ...payload });
        return true;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('checklist_delete_')) {
        const ownerId = interaction.customId.split('_')[2];
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce n'est pas ta checklist !", flags: 64 });
        }

        const checklistId = interaction.values[0];
        const lists = getUserChecklists(ownerId);
        const idx = lists.findIndex(c => c.id === checklistId);
        if (idx === -1) {
            return interaction.reply({ content: "Checklist introuvable ou déjà supprimée.", flags: 64 });
        }

        const supprimee = lists.splice(idx, 1)[0];
        toolsState.demanderSauvegarde?.();

        const payload = buildChecklistsOverviewPayload(ownerId, interaction.member || interaction.user);
        await interaction.update({ content: null, ...payload });
        await interaction.followUp({ content: `🗑️ Checklist **${supprimee.title}** supprimée.`, flags: 64 });
        return true;
    }

    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('checklist_toggle_')) {
        const parts = interaction.customId.split('_');
        const ownerId = parts[2];
        const checklistId = parts[3];

        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce n'est pas ta checklist !", flags: 64 });
        }

        const lists = getUserChecklists(ownerId);
        const cl = lists.find(c => c.id === checklistId);
        if (!cl) {
            return interaction.reply({ content: "Cette checklist n'existe plus.", flags: 64 });
        }

        for (const taskId of interaction.values) {
            const task = cl.tasks.find(t => t.id === taskId);
            if (task) {
                task.done = !task.done;
            }
        }
        toolsState.demanderSauvegarde?.();

        const payload = buildChecklistDetailPayload(ownerId, checklistId, interaction.member || interaction.user);
        await interaction.update({ content: null, ...payload });
        return true;
    }

    if (interaction.isButton() && interaction.customId.startsWith('checklist_back_')) {
        const ownerId = interaction.customId.split('_')[2];
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce menu ne t'est pas destiné !", flags: 64 });
        }

        const payload = buildChecklistsOverviewPayload(ownerId, interaction.member || interaction.user);
        await interaction.update({ content: null, ...payload });
        return true;
    }

    if (interaction.isButton() && interaction.customId.startsWith('checklist_close_')) {
        const ownerId = interaction.customId.split('_')[2];
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Tu ne peux pas fermer ce panneau !", flags: 64 });
        }
        return closePersonalMenu(interaction,{ownerId});
    }

    if (interaction.isButton() && interaction.customId.startsWith('checklist_cleardone_')) {
        const parts = interaction.customId.split('_');
        const ownerId = parts[2];
        const checklistId = parts[3];

        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce n'est pas ta checklist !", flags: 64 });
        }

        const cl = getUserChecklists(ownerId).find(c => c.id === checklistId);
        if (!cl) return interaction.reply({ content: "Checklist introuvable.", flags: 64 });

        const avant = cl.tasks.length;
        cl.tasks = cl.tasks.filter(t => !t.done);
        const retirees = avant - cl.tasks.length;
        toolsState.demanderSauvegarde?.();

        const payload = buildChecklistDetailPayload(ownerId, checklistId, interaction.member || interaction.user);
        await interaction.update({ content: null, ...payload });
        await interaction.followUp({ content: `🧹 **${retirees}** tâche${retirees > 1 ? 's' : ''} terminée${retirees > 1 ? 's' : ''} retirée${retirees > 1 ? 's' : ''}.`, flags: 64 });
        return true;
    }

    if (interaction.isButton() && interaction.customId.startsWith('checklist_delone_')) {
        const parts = interaction.customId.split('_');
        const ownerId = parts[2];
        const checklistId = parts[3];

        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce n'est pas ta checklist !", flags: 64 });
        }

        const lists = getUserChecklists(ownerId);
        const idx = lists.findIndex(c => c.id === checklistId);
        if (idx === -1) return interaction.reply({ content: "Checklist introuvable.", flags: 64 });

        const supprimee = lists.splice(idx, 1)[0];
        toolsState.demanderSauvegarde?.();

        const payload = buildChecklistsOverviewPayload(ownerId, interaction.member || interaction.user);
        await interaction.update({ content: null, ...payload });
        await interaction.followUp({ content: `🗑️ Checklist **${supprimee.title}** supprimée.`, flags: 64 });
        return true;
    }

    if (interaction.isButton() && interaction.customId.startsWith('checklist_newbtn_')) {
        const ownerId = interaction.customId.split('_')[2];
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce menu ne t'est pas destiné !", flags: 64 });
        }

        const modal = new ModalBuilder()
            .setCustomId(`checklist_modal_new_${ownerId}`)
            .setTitle('📋 Nouvelle checklist');

        const titleInput = new TextInputBuilder()
            .setCustomId('cl_title')
            .setLabel('Nom de la checklist')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Ex: Ménage, Devoirs, Courses...')
            .setMaxLength(80)
            .setRequired(true);

        const tasksInput = new TextInputBuilder()
            .setCustomId('cl_tasks')
            .setLabel('Tâches de départ (optionnel, 1 par ligne)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Acheter des coquillettes\nAssassiner Jordan Bardella\nRemplir cette checklist')
            .setRequired(false);

        modal.addComponents(
            new ActionRowBuilder().addComponents(titleInput),
            new ActionRowBuilder().addComponents(tasksInput)
        );

        await interaction.showModal(modal);
        return true;
    }

    if (interaction.isButton() && interaction.customId.startsWith('checklist_addbtn_')) {
        const parts = interaction.customId.split('_');
        const ownerId = parts[2];
        const checklistId = parts[3];

        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Ce n'est pas ta checklist !", flags: 64 });
        }

        const cl = getUserChecklists(ownerId).find(c => c.id === checklistId);
        if (!cl) return interaction.reply({ content: "Checklist introuvable.", flags: 64 });

        const modal = new ModalBuilder()
            .setCustomId(`checklist_modal_add_${ownerId}_${checklistId}`)
            .setTitle(`➕ Ajouter à ${cl.title}`.slice(0, 45));

        const tasksInput = new TextInputBuilder()
            .setCustomId('cl_tasks')
            .setLabel('Tâche(s) à ajouter (1 par ligne)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Ex : [haute] [2026-12-31] Acheter le cadeau')
            .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(tasksInput));
        await interaction.showModal(modal);
        return true;
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith('checklist_modal_new_')) {
        const ownerId = interaction.customId.split('_')[3];
        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Action non autorisée.", flags: 64 });
        }

        const title = interaction.fields.getTextInputValue('cl_title').trim();
        const rawTasks = interaction.fields.getTextInputValue('cl_tasks') || '';
        const lines = rawTasks.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

        const nouvelle = {
            id: generateChecklistId('cl'),
            title: title.slice(0, 80),
            createdAt: Date.now(),
            tasks: lines.slice(0,100).map(text => ({
                id: generateChecklistId('t'),
                ...parseChecklistTask315(text),
                done: false,
                author: null,
                url: null,
                hasImage: false,
                createdAt: Date.now()
            }))
        };

        getUserChecklists(ownerId).push(nouvelle);
        toolsState.demanderSauvegarde?.();

        const payload = buildChecklistDetailPayload(ownerId, nouvelle.id, interaction.member || interaction.user);
        if (interaction.isFromMessage?.() && interaction.message) {
            await interaction.update({ content: null, ...payload });
        } else {
            await interaction.reply(payload);
        }
        return true;
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith('checklist_modal_add_')) {
        const parts = interaction.customId.split('_');
        const ownerId = parts[3];
        const checklistId = parts[4];

        if (interaction.user.id !== ownerId) {
            return interaction.reply({ content: "Action non autorisée.", flags: 64 });
        }

        const cl = getUserChecklists(ownerId).find(c => c.id === checklistId);
        if (!cl) {
            return interaction.reply({ content: "Checklist introuvable.", flags: 64 });
        }

        const rawTasks = interaction.fields.getTextInputValue('cl_tasks') || '';
        const lines = rawTasks.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

        for (const text of lines.slice(0,Math.max(0,100-cl.tasks.length))) {
            const parsed=parseChecklistTask315(text);
            cl.tasks.push({
                id: generateChecklistId('t'),
                ...parsed,
                done: false,
                author: null,
                url: null,
                hasImage: false,
                createdAt: Date.now()
            });
        }
        toolsState.demanderSauvegarde?.();

        const payload = buildChecklistDetailPayload(ownerId, checklistId, interaction.member || interaction.user);
        if (interaction.isFromMessage?.() && interaction.message) {
            await interaction.update({ content: null, ...payload });
        } else {
            await interaction.reply(payload);
        }
        return true;
    }

    // Boutons Snooze Instantané (+10 min et +1h)
    if (interaction.isButton() && interaction.customId.startsWith('rappel_snooze_')) {
        const parts = interaction.customId.split('_');
        const targetId = parts[2];
        const delayStr = parts[3]; // '10min' ou '1h'

        if (interaction.user.id !== targetId) {
            return interaction.reply({ content: "Ce rappel n'est pas pour toi !", flags: 64 });
        }
        const data = rappelReports.get(interaction.message.id);
        if (!data) return interaction.reply({ content: "Ce rappel a expiré !", flags: 64 });

        const ms = delayStr === '10min' ? 10 * 60 * 1000 : 60 * 60 * 1000;
        const libelleTemps = delayStr === '10min' ? '10 minutes' : '1 heure';

        await interaction.update({
            content: `⏰ Rappel reporté de **${libelleTemps}** ! (<t:${Math.floor((Date.now() + ms) / 1000)}:R>)`,
            components: []
        });

        scheduleRappel(data.channelId, targetId, data.texte, ms, data.imageUrl);
        return true;
    }

    // Bouton Rappel Reporter (Menu personnalisé)
    if (interaction.isButton() && interaction.customId.startsWith('rappel_report_')) {
        const targetId = interaction.customId.replace('rappel_report_', '');
        if (interaction.user.id !== targetId) {
            return interaction.reply({ content: "Ce rappel n'est pas pour toi !", flags: 64 });
        }
        const data = rappelReports.get(interaction.message.id);
        if (!data) return interaction.reply({ content: "Ce rappel a expiré !", flags: 64 });

        const delayMenu = new StringSelectMenuBuilder()
            .setCustomId(`rappel_delay_${targetId}`)
            .setPlaceholder('Choisis un délai personnalisé...')
            .addOptions(
                { label: '5 minutes', value: '5min' },
                { label: '15 minutes', value: '15min' },
                { label: '30 minutes', value: '30min' },
                { label: '1 heure', value: '1h' },
                { label: '2 heures', value: '2h' },
                { label: '4 heures', value: '4h' }
            );
        return interaction.update({ content: 'Choisis quand le rappel sera renvoyé :', components: [new ActionRowBuilder().addComponents(delayMenu)] });
    }

    // Menu Délai Rappel (Reporter)
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('rappel_delay_')) {
        const targetId = interaction.customId.replace('rappel_delay_', '');
        if (interaction.user.id !== targetId) return interaction.reply({ content: "Ce rappel n'est pas pour toi !", flags: 64 });
        const data = rappelReports.get(interaction.message.id);
        if (!data) return interaction.reply({ content: "Ce rappel a expiré !", flags: 64 });

        const value = interaction.values[0];
        let ms = 0;
        if (value.endsWith('min')) ms = parseInt(value) * 60 * 1000;
        else if (value.endsWith('h')) ms = parseInt(value) * 60 * 60 * 1000;

        await interaction.update({ content: `⏰ Rappel reporté dans **${value}**.`, components: [] });
        scheduleRappel(data.channelId, targetId, data.texte, ms, data.imageUrl);
        return true;
    }

    // Bouton Voir la liste des rappels (modifie le message sur place pour limiter le spam)
    if (interaction.isButton() && interaction.customId.startsWith('rappel_viewlist_')) {
        const targetId = interaction.customId.replace('rappel_viewlist_', '');
        if (interaction.user.id !== targetId) {
            return interaction.reply({ content: "Ce n'est pas ta liste de rappels !", flags: 64 });
        }
        const payload = buildRappelsListPayload(targetId);
        await interaction.update({ content: null, embeds: payload.embeds, components: payload.components });
        return true;
    }

    // Menu contextuel de suppression d'un rappel
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('rappel_delete_menu_')) {
        const targetId = interaction.customId.replace('rappel_delete_menu_', '');
        if (interaction.user.id !== targetId) {
            return interaction.reply({ content: "Ce n'est pas ta liste de rappels !", flags: 64 });
        }

        const idToDelete = interaction.values[0];
        const match = pendingRappels.get(idToDelete);
        if (match) {
            clearTimeout(match.timeout);
            pendingRappels.delete(idToDelete);toolsState.demanderSauvegarde?.();
        }

        const payload = buildRappelsListPayload(targetId);
        await interaction.update({ embeds: payload.embeds, components: payload.components });
        await interaction.followUp({ 
            content: `🗑️ Rappel **${match ? match.texte : 'sélectionné'}** annulé avec succès !`, 
            flags: 64 
        });
        return true;
    }

    // Pomodoro Menu Setup
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith('pomo_setup_')) {
        const parts = interaction.customId.split('_');
        const type = parts[2];
        const authorId = parts[3];
        const channelId = parts[4];

        if (interaction.user.id !== authorId) return interaction.reply({ content: "Ce menu ne t'est pas destiné !", flags: 64 });

        const value = interaction.values[0];
        const fields = interaction.message.embeds[0].fields;
        const workVal = type === 'work' ? `${value} min` : fields[0].value;
        const breakVal = type === 'break' ? `${value} min` : fields[1].value;
        const reasonVal = type === 'reason' ? value : (fields[2]?.value ?? 'Non défini');
        const ready = workVal !== 'Non défini' && breakVal !== 'Non défini' && reasonVal !== 'Non défini';

        const embed = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('🍅 Configurer le Pomodoro')
            .setDescription(ready ? 'Prêt à lancer !' : 'Choisis la durée de travail et de pause !')
            .addFields(
                { name: '⏱️ Travail', value: workVal, inline: true },
                { name: '⏸️ Pause', value: breakVal, inline: true },
                { name: '🎯 Raison', value: reasonVal, inline: true }
            );

        const rows = [
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder().setCustomId(`pomo_setup_work_${authorId}_${channelId}`).setPlaceholder('Durée travail...').addOptions([5,10,15,20,25,30,35,40,45,50,55,60].map(n => ({ label: `${n} minutes`, value: `${n}` })))
            ),
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder().setCustomId(`pomo_setup_break_${authorId}_${channelId}`).setPlaceholder('Durée pause...').addOptions([5,10,15,20,25,30].map(n => ({ label: `${n} minutes`, value: `${n}` })))
            ),
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder().setCustomId(`pomo_setup_reason_${authorId}_${channelId}`).setPlaceholder('Raison...').addOptions([
                    { label: 'Devoirs', value: 'Devoirs', emoji: '📚' },
                    { label: 'Montage', value: 'Montage', emoji: '🎬' },
                    { label: 'Composition', value: 'Composition', emoji: '🎵' },
                    { label: 'Écriture', value: 'Écriture', emoji: '✍️' },
                    { label: 'Code', value: 'Code', emoji: '💻' }
                ])
            )
        ];

        if (ready) {
            rows.push(new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`pomo_start_${authorId}_${channelId}_${parseInt(workVal)}_${parseInt(breakVal)}_${encodeURIComponent(reasonVal)}`)
                    .setLabel('🍅 Lancer !')
                    .setStyle(ButtonStyle.Danger)
            ));
        }

        await interaction.update({ embeds: [embed], components: rows });
        return true;
    }

    // Pomodoro Boutons
    if (interaction.isButton() && interaction.customId.startsWith('pomo_')) {
        const parts = interaction.customId.split('_');
        const action = parts[1];

        if (action === 'start') {
            const authorId = parts[2];
            const channelId = parts[3];
            const workMin = parseInt(parts[4]);
            const breakMin = parseInt(parts[5]);
            const reason = decodeURIComponent(parts[6] ?? 'Travail');

            if (interaction.user.id !== authorId) return interaction.reply({ content: "Ce n'est pas ton pomodoro !", flags: 64 });
            if (pomodoroSessions.has(channelId)) return interaction.reply({ content: "Un pomodoro est déjà en cours ici !", flags: 64 });

            if(channelId!==interaction.channelId)return interaction.reply({content:'Ce panneau est invalide.',flags:64});
            await interaction.deferUpdate();await interaction.message.delete().catch(() => {});
            const channel = interaction.guild.channels.cache.get(channelId);
            if (channel) await startPomodoro(channel, `<@${authorId}>`, workMin, breakMin, 1, 'work', reason);
            return true;
        }

        const channelId = parts[2];
        const session = pomodoroSessions.get(channelId);
        if (!session) return interaction.reply({ content: "Ce pomodoro n'existe plus !", flags: 64 });
        if(interaction.channelId!==channelId||interaction.message?.id!==session.message?.id||session.transitioning)return interaction.reply({content:'Cette phase est terminée.',flags:64});
        if (action!=='join'&&session.ownerId !== interaction.user.id && interaction.user.id !== EPSYS_ID) {
            return interaction.reply({ content: "Seule la personne qui a lancé ce pomodoro peut le contrôler.", flags: 64 });
        }

        if (action === 'join') {
            if (!session.participants) session.participants = [session.ownerId];
            if (session.participants.includes(interaction.user.id)) {
                return interaction.reply({ content: "Tu fais déjà partie de cette session de travail !", flags: 64 });
            }

            session.participants.push(interaction.user.id);session.joinedAt.set(interaction.user.id,Date.now());
            const nomRejoint = interaction.member?.displayName ?? interaction.user.username;
            return interaction.reply(`🤝 **${nomRejoint}** rejoint la session de Pomodoro ! Tu seras pingé.e aux prochains changements de phase !`);
        }

        if (action === 'stop') {
            clearTimeout(session.timeout);
            pomodoroSessions.delete(channelId);
            await session.message.delete().catch(() => {});
            return interaction.reply("⏹️ Pomodoro arrêté !");
        }

        if (action === 'skip') {
            await interaction.reply({content:'⏭️ Phase passée !',flags:64});await session.skip?.();return true;
        }
    }

    return false;
}

function restaurerRappels(){
    for(const [id,r] of [...pendingRappels]){
        if(r.timeout)continue;
        scheduleRappel(r.channelId,r.targetId,r.texte,Math.max(0,r.triggerAt-Date.now()),r.imageUrl,{id,triggerAt:r.triggerAt,repeatMs:r.repeatMs,restore:true});
    }
}
function serializeTools315(){
    return {reminders:[...pendingRappels.values()].map(({id,channelId,targetId,texte,triggerAt,imageUrl,repeatMs})=>({id,channelId,targetId,texte,triggerAt,imageUrl,repeatMs})),pomoStats:Object.fromEntries(pomoStats315)};
}
function loadTools315(data){
    for(const r of pendingRappels.values())clearTimeout(r.timeout);
    pendingRappels.clear();pomoStats315.clear();
    for(const r of Array.isArray(data?.reminders)?data.reminders:[]){
        if(!r||!/^\d{17,20}$/.test(r.channelId)||!/^\d{17,20}$/.test(r.targetId)||typeof r.id!=='string'||typeof r.texte!=='string'||!Number.isSafeInteger(r.triggerAt)||![0,86400000,604800000].includes(r.repeatMs||0))continue;
        pendingRappels.set(r.id,{...r,timeout:null});
    }
    for(const [uid,v] of Object.entries(data?.pomoStats||{}))if(/^\d{17,20}$/.test(uid)&&Number.isSafeInteger(v?.minutes)&&v.minutes>=0&&Number.isSafeInteger(v?.sessions)&&v.sessions>=0)pomoStats315.set(uid,v);
}

module.exports = {
    initToolsState,
    handleToolsMessage,
    handleToolsSlash,
    handleToolsInteraction,
    getBugsList: () => {
        const serialized = serializeChecklistsMap();
        return [...bugsList,{__type:'dashboard_tools_store',data:{archivedBugs,receipt:toolsReceipt}},{__type:'checklists_store',data:serialized},{__type:'tools_store315',data:serializeTools315()}];
    },
    setBugsList: (l) => {
        bugsList.length = 0;
        archivedBugs.length=0;toolsReceipt=null;
        checklistsMap.clear();loadTools315(null);
        if (!Array.isArray(l)) return;
        for (const item of l) {
            if (item && item.__type === 'checklists_store' && item.data) {
                loadChecklistsFromObject(item.data);
            } else if(item?.__type==='dashboard_tools_store'){if(Array.isArray(item.data?.archivedBugs))archivedBugs.push(...item.data.archivedBugs);toolsReceipt=item.data?.receipt||null;
            } else if(item?.__type==='tools_store315'){loadTools315(item.data);
            } else if (item) {
                bugsList.push(item);
            }
        }
    },
    getDashboardTools: () => dashboardTools.snapshot(getUserChecklists(EPSYS_ID),[...bugsList,...archivedBugs]),
    applyDashboardTools: async (job,save,communityAction) => {
        if(!job||typeof job.id!=='string')throw Error('invalid job');
        if(toolsReceipt?.id!==job.id){
            const state=/^(ama|suggestion):/.test(job.op||"")&&communityAction?await communityAction(job):dashboardTools.apply(getUserChecklists(EPSYS_ID),job);
            toolsReceipt={id:job.id,state};
        }
        // Persist the receipt together with the checklist before acknowledging.
        await save();
        return toolsReceipt;
    },
    getChecklistsMap: () => checklistsMap,
    getPendingRappels: () => pendingRappels,
    restaurerRappels
};