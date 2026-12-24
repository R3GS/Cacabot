/**
 * Module Anniversaires pour Cacabot
 * Commandes : !anniversaire, /anniversaire et notification quotidienne
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

const {rewardBirthdays}=require('./birthday-rewards.js');
const BIRTHDAY_CHANNEL_ID = '720057528867618909';
const BIRTHDAY_GIF = 'https://cdn.discordapp.com/attachments/1128032964924670053/1505358556851863583/jdg-joueur-du-grenier.gif';

let birthdayState = {
    getBirthdayData: () => ({ birthdays: {}, channels: {} }),
    saveBirthdays: async () => {},
    findMemberByName: () => ({ found: null, multiple: false, candidates: [] }),
    askDisambiguation: () => {},
    estModo: () => false,
    EPSYS_ID: '436218312574107658'
};

function initBirthdayState(bridge) {
    birthdayState = { ...birthdayState, ...bridge };
}

function estAutoriseModif(member, targetId) {
    if (!member) return false;
    if (targetId && member.id === targetId) return true;
    if (member.id === birthdayState.EPSYS_ID) return true;
    if (birthdayState.estModo && birthdayState.estModo(member)) return true;
    if (member.permissions?.has('ManageGuild') || member.permissions?.has('Administrator')) return true;
    return false;
}

function getGuildBirthdays(guildId) {
    const data = birthdayState.getBirthdayData();
    if (!data.birthdays[guildId]) data.birthdays[guildId] = {};
    return data.birthdays[guildId];
}

function getBirthdayChannelId(guildId) {
    const data = birthdayState.getBirthdayData();
    return data.channels[guildId] ?? BIRTHDAY_CHANNEL_ID;
}

function estAnniversaireAujourdhui(guildId, userId) {
    if (!guildId || !userId) return false;
    const data = birthdayState.getBirthdayData();
    const dateAnniv = data.birthdays[guildId]?.[userId];
    if (!dateAnniv) return false;
    const now = new Date();
    const parisNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const today = `${String(parisNow.getDate()).padStart(2, '0')}/${String(parisNow.getMonth() + 1).padStart(2, '0')}`;
    return dateAnniv === today;
}

const dejaSouhaites = new Set();
function pruneBirthdayMemory315(dateKey){
    for(const key of dejaSouhaites)if(!key.startsWith(dateKey+'_'))dejaSouhaites.delete(key);
}
let verificationAnniversairesEnCours = false;

function getDateParisKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Paris',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(date);

    const valeurs = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${valeurs.year}-${valeurs.month}-${valeurs.day}`;
}

async function checkBirthdays(client) {
    if (verificationAnniversairesEnCours) return;
    verificationAnniversairesEnCours = true;

    try {
        const dateKey = getDateParisKey();
        pruneBirthdayMemory315(dateKey);
        const today = `${dateKey.slice(8, 10)}/${dateKey.slice(5, 7)}`;
        const data = birthdayState.getBirthdayData();

        if (birthdayState.grantBirthdayBoosters) await rewardBirthdays(client,data,dateKey,birthdayState.grantBirthdayBoosters,birthdayState.saveBirthdays);
        if (!data.lastAnnouncements) {
            data.lastAnnouncements = {};
        }

        for (const guild of client.guilds.cache.values()) {
            const guildBirthdays = data.birthdays[guild.id] ?? {};

            for (const [userId, date] of Object.entries(guildBirthdays)) {
                if (date !== today) continue;

                const cleSouhait = `${guild.id}_${userId}`;
                const cleMemoire = `${dateKey}_${cleSouhait}`;

                if (dejaSouhaites.has(cleMemoire)) continue;
                if (data.lastAnnouncements[cleSouhait] === dateKey) continue;

                const channelId = getBirthdayChannelId(guild.id);
                const channel = guild.channels.cache.get(channelId)
                    || await guild.channels.fetch(channelId).catch(() => null);

                if (!channel || !channel.isTextBased()) continue;

                // Recherche complète des annonces du jour dans l'historique.
                // Si la vérification est incomplète, aucune annonce n'est envoyée.
                let annonceExistante = false;
                let historiqueVerifie = false;
                let avantMessageId = null;

                const MAX_PAGES_ANNIVERSAIRE = 100;

                try {
                    for (let page = 0; page < MAX_PAGES_ANNIVERSAIRE; page++) {
                        const messages = await channel.messages.fetch({
                            limit: 100,
                            ...(avantMessageId
                                ? { before: avantMessageId }
                                : {})
                        });

                        if (messages.size === 0) {
                            historiqueVerifie = true;
                            break;
                        }

                        const lot = [...messages.values()].sort(
                            (a, b) => b.createdTimestamp - a.createdTimestamp
                        );

                        for (const message of lot) {
                            const dateMessage = getDateParisKey(message.createdAt);

                            if (dateMessage < dateKey) {
                                historiqueVerifie = true;
                                break;
                            }

                            if (dateMessage !== dateKey) continue;
                            if (message.author.id !== client.user.id) continue;

                            const estAnnonce =
                                userId === client.user.id
                                    ? message.content ===
                                        'JOYEUX ANNIVERSAIRE À MOI !! 🎉🎉🎉'
                                    : message.content.startsWith(
                                        `JOYEUX ANNIVERSAIRE, COLLÈGUE <@${userId}> !`
                                    ) ||
                                    message.content ===
                                        `<@${userId}> JOYEUX ANNIVERSAIRE !!! 🎉🎉🎉`;

                            if (estAnnonce) {
                                annonceExistante = true;
                                historiqueVerifie = true;
                                break;
                            }
                        }

                        if (historiqueVerifie) break;

                        avantMessageId = lot[lot.length - 1].id;

                        if (lot.length < 100) {
                            historiqueVerifie = true;
                            break;
                        }
                    }
                } catch (err) {
                    console.error(
                        '❌ Vérification historique anniversaire échouée :',
                        err
                    );
                }

                if (!historiqueVerifie) {
                    console.warn(
                        `⚠️ Annonce anniversaire bloquée pour ${userId} : ` +
                        'historique non vérifié intégralement.'
                    );
                    continue;
                }

                if (annonceExistante) {
                    dejaSouhaites.add(cleMemoire);
                    data.lastAnnouncements[cleSouhait] = dateKey;

                    try {
                        await birthdayState.saveBirthdays();
                    } catch (err) {
                        console.error(
                            '❌ Impossible de sauvegarder une annonce existante :',
                            err
                        );
                    }

                    continue;
                }

                // Éviter une nouvelle tentative pendant cette exécution.
                dejaSouhaites.add(cleMemoire);

                try {
                    let messageAnniversaire;
                    let gifAnniversaire;

                    if (userId === client.user.id) {
                        messageAnniversaire =
                            'JOYEUX ANNIVERSAIRE À MOI !! 🎉🎉🎉';

                        gifAnniversaire =
                            'https://cdn.discordapp.com/attachments/1480756332373213275/1506635925126512790/dance.gif';
                    } else {
                        const member = guild.members.cache.get(userId);

                        if (member?.user.bot) {
                            messageAnniversaire =
                                `JOYEUX ANNIVERSAIRE, COLLÈGUE <@${userId}> ! 🎉\n` +
                                'Tu fais partie des bots qui rendent ce serveur encore meilleur, alors, que ta vie reste longue et belle <3';

                            gifAnniversaire =
                                'https://cdn.discordapp.com/attachments/1480756332373213275/1506636764771778660/cyclops-ryu.gif';
                        } else {
                            messageAnniversaire =
                                `<@${userId}> JOYEUX ANNIVERSAIRE !!! 🎉🎉🎉`;

                            gifAnniversaire = BIRTHDAY_GIF;
                        }
                    }

                    // La mention est envoyée une seule fois.
                    await channel.send(messageAnniversaire);

                    // Enregistrer immédiatement l'annonce après l'envoi.
                    data.lastAnnouncements[cleSouhait] = dateKey;

                    try {
                        await birthdayState.saveBirthdays();
                    } catch (err) {
                        console.error(
                            '❌ Sauvegarde de l’annonce d’anniversaire échouée :',
                            err
                        );
                    }

                    // Le GIF ne doit jamais déclencher une seconde mention.
                    await channel.send(gifAnniversaire).catch(err => {
                        console.warn(
                            '⚠️ GIF d’anniversaire non envoyé :',
                            err
                        );
                    });

                } catch (err) {
                    dejaSouhaites.delete(cleMemoire);

                    console.error(
                        `❌ Erreur anniversaire pour ${userId} :`,
                        err
                    );
                }
            }
        }
    } finally {
        verificationAnniversairesEnCours = false;
    }
}

let birthdayTimer = null;

function scheduleBirthdayCheck(client) {
    if (birthdayTimer) {
        clearTimeout(birthdayTimer);
        birthdayTimer = null;
    }

    // Vérification immédiate au démarrage.
    checkBirthdays(client).catch(err => {
        console.error(
            '❌ Erreur vérification anniversaires au démarrage :',
            err
        );
    });

    function programmerProchaineVerification() {
        const maintenant = new Date();

        const parties = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Europe/Paris',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
        }).formatToParts(maintenant);

        const valeurs = Object.fromEntries(
            parties.map(part => [part.type, part.value])
        );

        const secondesDepuisMinuit =
            Number(valeurs.hour) * 3600 +
            Number(valeurs.minute) * 60 +
            Number(valeurs.second);

        // Vérification à intervalles réguliers :
        // le suivi persistant empêche les doubles annonces.
        const secondesAvantProchainControle =
            300 - (secondesDepuisMinuit % 300);

        birthdayTimer = setTimeout(async () => {
            try {
                await checkBirthdays(client);
            } catch (err) {
                console.error(
                    '❌ Erreur vérification anniversaires :',
                    err
                );
            } finally {
                programmerProchaineVerification();
            }
        }, secondesAvantProchainControle * 1000);
    }

    programmerProchaineVerification();
}

// =========================
//  GESTION DES MESSAGES (!)
// =========================
async function handleAnniversaireMessage(message, response) {
    const raw = message.content.trim();
    const command = raw.split(/\s+/)[0]?.toLowerCase();

    if (command !== '!anniversaire' && command !== '!anniversairetest' && !response?.needsAnniversaire) {
        return false;
    }

    const isTest = command === '!anniversairetest';
    const audit=require('./admin-audit.js'),parsed=audit.commandReason(raw);
    const args = (/^!anniversaire\s+(?:set|remove|room)\b/i.test(raw)?parsed.command:raw).split(/\s+/);
    const sub = args[1]?.toLowerCase();
    const data = birthdayState.getBirthdayData();

    if (isTest) {
        const channel = message.guild?.channels.cache.get(getBirthdayChannelId(message.guild.id));
        if (!channel) { await message.reply("Salon introuvable !"); return true; }
        await channel.send(`<@${message.author.id}> JOYEUX ANNIVERSAIRE !!! 🎉🎉🎉`);
        await channel.send(BIRTHDAY_GIF);
        return true;
    }

    if (sub === 'room') {
        if (message.author.id !== birthdayState.EPSYS_ID) {
            await message.reply("Tu n'es pas autorisé(e) à faire cette commande.");
            return true;
        }
        const channelId = args[2];
        if (!channelId || !/^\d{17,19}$/.test(channelId)) {
            await message.reply("Usage : `!anniversaire room [ID_SALON] | motif`");
            return true;
        }
        const targetChannel = message.guild.channels.cache.get(channelId);
        if (!targetChannel) {
            await message.reply("Salon introuvable sur ce serveur !");
            return true;
        }
        if(!parsed.reason){await message.reply('Motif administratif obligatoire : ajoutez | motif à la commande.');return true;}
        const previous=getBirthdayChannelId(message.guild.id);
        data.channels[message.guild.id] = channelId;
        await birthdayState.saveBirthdays();
        if(previous!==channelId)audit.commandEvent(message,parsed.reason,message.guild.id,'Anniversaire · salon',previous,channelId);
        await message.reply(`🎂 Les messages d'anniversaire de ce serveur seront désormais envoyés dans <#${channelId}> !`);
        return true;
    }

    if (sub === 'set') {
const lastArg = args[args.length - 1];
const dateParts = lastArg.match(/^(\d{2})\/(\d{2})$/);
const jour = Number(dateParts?.[1]);
const mois = Number(dateParts?.[2]);
const isDate = Boolean(dateParts) &&
    mois >= 1 &&
    mois <= 12 &&
    jour >= 1 &&
    jour <= new Date(2000, mois, 0).getDate();

if (!isDate) {
    await message.reply("Date invalide ! Utilise `!anniversaire set JJ/MM` ou `!anniversaire set Pseudo JJ/MM`");
    return true;
}

        const date = lastArg;

        if (args.length > 3) {
            if (!estAutoriseModif(message.member, null)) {
                await message.reply("❌ Tu ne peux enregistrer que ton propre anniversaire ! Seul un modérateur ou Epsys peut modifier celui d'un autre membre.");
                return true;
            }
            if(!parsed.reason){await message.reply('Motif administratif obligatoire : ajoutez | motif à la commande.');return true;}
            const query = args.slice(2, args.length - 1).join(" ");
            const result = birthdayState.findMemberByName(message.guild, query);
            if (result.multiple) {
                birthdayState.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                    const actor=await message.guild.members.fetch(message.author.id).catch(()=>null);
                    if(!estAutoriseModif(actor,user.id))return message.reply('Permission administrative expirée.');
                    const entries=getGuildBirthdays(message.guild.id),previous=entries[user.id];
                    entries[user.id] = date;
                    await birthdayState.saveBirthdays();
                    if(user.id!==message.author.id&&previous!==date)audit.commandEvent(message,parsed.reason,user.id,'Anniversaire · modification',previous,date);
                    const nom = message.guild?.members.cache.get(user.id)?.displayName ?? user.username;
                    message.reply(`🎂 L'anniversaire de **${nom}** a été enregistré le **${date}** !`);
                });
                return true;
            }
            if (!result.found) {
                await message.reply("Membre introuvable !");
                return true;
            }
            const targetUser = result.found.user;
            const nom = message.guild?.members.cache.get(targetUser.id)?.displayName ?? targetUser.username;
            const entries=getGuildBirthdays(message.guild.id),previous=entries[targetUser.id];
            entries[targetUser.id] = date;
            await birthdayState.saveBirthdays();
            if(targetUser.id!==message.author.id&&previous!==date)audit.commandEvent(message,parsed.reason,targetUser.id,'Anniversaire · modification',previous,date);
            await message.reply(`🎂 L'anniversaire de **${nom}** a été enregistré le **${date}** !`);
            return true;
        }

        getGuildBirthdays(message.guild.id)[message.author.id] = date;
        await birthdayState.saveBirthdays();
        await message.reply(`🎂 Ton anniversaire a été enregistré le **${date}** !`);
        return true;
    }

    if (sub === 'remove') {
        const query = args.slice(2).join(" ");
        const guildBirthdays = getGuildBirthdays(message.guild.id);

        if (query && !estAutoriseModif(message.member, null)) {
            await message.reply("❌ Tu ne peux supprimer que ton propre anniversaire ! Seul un modérateur ou Epsys peut supprimer celui d'un autre membre.");
            return true;
        }

        if (!query) {
            if (!guildBirthdays[message.author.id]) {
                await message.reply("Tu n'as pas d'anniversaire enregistré !");
                return true;
            }
            delete guildBirthdays[message.author.id];
            await birthdayState.saveBirthdays();
            await message.reply("🗑️ Ton anniversaire a été supprimé !");
            return true;
        }

        if(!parsed.reason){await message.reply('Motif administratif obligatoire : ajoutez | motif à la commande.');return true;}
        const result = birthdayState.findMemberByName(message.guild, query);
        if (result.multiple) {
            birthdayState.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                const actor=await message.guild.members.fetch(message.author.id).catch(()=>null);
                if(!estAutoriseModif(actor,user.id))return message.reply('Permission administrative expirée.');
                if (!guildBirthdays[user.id]) {
                    message.reply("Ce membre n'a pas d'anniversaire enregistré !");
                    return;
                }
                const previous=guildBirthdays[user.id];delete guildBirthdays[user.id];
                await birthdayState.saveBirthdays();
                if(user.id!==message.author.id)audit.commandEvent(message,parsed.reason,user.id,'Anniversaire · suppression',previous,'');
                const nom = message.guild?.members.cache.get(user.id)?.displayName ?? user.username;
                message.reply(`🗑️ L'anniversaire de **${nom}** a été supprimé !`);
            });
            return true;
        }
        if (!result.found) {
            await message.reply("Membre introuvable !");
            return true;
        }
        const targetUser = result.found.user;
        if (!guildBirthdays[targetUser.id]) {
            await message.reply("Ce membre n'a pas d'anniversaire enregistré !");
            return true;
        }
        const nom = message.guild?.members.cache.get(targetUser.id)?.displayName ?? targetUser.username;
        const previous=guildBirthdays[targetUser.id];delete guildBirthdays[targetUser.id];
        await birthdayState.saveBirthdays();
        if(targetUser.id!==message.author.id)audit.commandEvent(message,parsed.reason,targetUser.id,'Anniversaire · suppression',previous,'');
        await message.reply(`🗑️ L'anniversaire de **${nom}** a été supprimé !`);
        return true;
    }

    if (sub === 'show') {
        let cible = message.mentions.users.first();
        if (!cible) {
            const query = args.slice(2).join(' ');
            if (query) {
                if (/^\d{17,19}$/.test(query)) {
                    cible = { id: query };
                } else {
                    const result = birthdayState.findMemberByName(message.guild, query);
                    if (result.multiple) {
                        birthdayState.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                            const date = getGuildBirthdays(message.guild.id)[user.id];
                            const nom = message.guild?.members.cache.get(user.id)?.displayName ?? user.username;
                            if (!date) return message.reply(`🎂 **${nom}** n'a pas encore enregistré son anniversaire.`);
                            const [d, m] = date.split('/').map(Number);
                            const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' })); const next = new Date(now.getFullYear(), m - 1, d);
                            if (next < new Date(now.getFullYear(), now.getMonth(), now.getDate())) next.setFullYear(now.getFullYear() + 1);
                            const diffDays = Math.ceil((next - now) / (1000 * 60 * 60 * 24));
                            const joursStr = diffDays === 0 ? "c'est aujourd'hui 🎉 !" : diffDays === 1 ? "c'est demain 🎉 !" : `dans **${diffDays} jours** !`;
                            return message.reply(`🎂 L'anniversaire de **${nom}** est le **${date}** — ${joursStr}`);
                        });
                        return true;
                    }
                    if (result.found) cible = result.found.user;
                }
            }
        }
        if (cible && cible.id !== message.author.id) {
            const date = getGuildBirthdays(message.guild.id)[cible.id];
            const nom = message.guild?.members.cache.get(cible.id)?.displayName ?? cible.username ?? cible.id;
            if (!date) { await message.reply(`🎂 **${nom}** n'a pas encore enregistré son anniversaire.`); return true; }
            const [d, m] = date.split('/').map(Number);
            const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const next = new Date(now.getFullYear(), m - 1, d);
            if (next < todayStart) next.setFullYear(now.getFullYear() + 1);
            const diffDays = Math.round((next - todayStart) / (1000 * 60 * 60 * 24));
            const joursStr = diffDays === 0 ? "c'est aujourd'hui 🎉 !" : diffDays === 1 ? "c'est demain 🎉 !" : `dans **${diffDays} jours** !`;
            await message.reply(`🎂 L'anniversaire de **${nom}** est le **${date}** — ${joursStr}`);
            return true;
        }
        const date = getGuildBirthdays(message.guild.id)[message.author.id];
        if (!date) { await message.reply("Tu n'as pas encore enregistré ton anniversaire ! Utilise `!anniversaire set JJ/MM`."); return true; }
        const [d, m] = date.split('/').map(Number);
        const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const next = new Date(now.getFullYear(), m - 1, d);
        if (next < todayStart) next.setFullYear(now.getFullYear() + 1);
        const diffDays = Math.round((next - todayStart) / (1000 * 60 * 60 * 24));
        const joursStr = diffDays === 0 ? "c'est aujourd'hui 🎉 !" : diffDays === 1 ? "c'est demain 🎉 !" : `dans **${diffDays} jours** !`;
        await message.reply(`🎂 Ton anniversaire est le **${date}** — ${joursStr}`);
        return true;
    }

    if (sub === 'list') {
        const entries = Object.entries(getGuildBirthdays(message.guild.id));
        if (entries.length === 0) { await message.reply("Aucun anniversaire enregistré !"); return true; }
        const authorId = message.author.id;
        const PAGE_SIZE = 10;

        const sortEntries = (ordre) => {
            if (ordre === 'chrono') {
                const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
                const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                return [...entries].sort((a, b) => {
                    const [da, ma] = a[1].split('/').map(Number);
                    const [db, mb] = b[1].split('/').map(Number);
                    const dateA = new Date(now.getFullYear(), ma - 1, da);
                    const dateB = new Date(now.getFullYear(), mb - 1, db);
                    if (dateA < todayStart) dateA.setFullYear(now.getFullYear() + 1);
                    if (dateB < todayStart) dateB.setFullYear(now.getFullYear() + 1);
                    return dateA - dateB;
                });
            } else {
                return [...entries].sort((a, b) => {
                    const [da, ma] = a[1].split('/').map(Number);
                    const [db, mb] = b[1].split('/').map(Number);
                    return ma !== mb ? ma - mb : da - db;
                });
            }
        };

        const sorted = sortEntries('chrono');
        const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
        const slice = sorted.slice(0, PAGE_SIZE);
        const lines = slice.map(([uid, date]) => `<@${uid}> — **${date}**`).join('\n');

        const embed = new EmbedBuilder()
            .setColor(0xff69b4)
            .setTitle('🎂 Anniversaires du serveur')
            .setDescription(lines)
            .setFooter({ text: `Page 1/${totalPages} • 🕒 Prochains anniversaires` });

        const prev = new ButtonBuilder().setCustomId(`anniv_list_chrono_${authorId}_0_prev`).setLabel('⬅️ Arrière').setStyle(ButtonStyle.Secondary).setDisabled(true);
        const next = new ButtonBuilder().setCustomId(`anniv_list_chrono_${authorId}_0_next`).setLabel('Suivant ➡️').setStyle(ButtonStyle.Secondary).setDisabled(totalPages <= 1);
        const chronoBtn = new ButtonBuilder().setCustomId(`anniv_list_chrono_${authorId}_0_switch`).setLabel('🕒 Prochains anniversaires').setStyle(ButtonStyle.Primary);
        const classiqueBtn = new ButtonBuilder().setCustomId(`anniv_list_classique_${authorId}_0_switch`).setLabel('📅 Ordre classique').setStyle(ButtonStyle.Secondary);

        const row1 = new ActionRowBuilder().addComponents(prev, next);
        const row2 = new ActionRowBuilder().addComponents(chronoBtn, classiqueBtn);

        await message.reply({ embeds: [embed], components: [row1, row2] });
        return true;
    }

    if (sub === 'next') {
        const entries = Object.entries(getGuildBirthdays(message.guild.id));
        if (entries.length === 0) { await message.reply("Aucun anniversaire enregistré !"); return true; }
        const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const toDate = (str) => {
            const [d, m] = str.split('/').map(Number);
            const dt = new Date(now.getFullYear(), m - 1, d);
            if (dt < todayStart) dt.setFullYear(now.getFullYear() + 1);
            return dt;
        };
        const next = entries.sort((a, b) => toDate(a[1]) - toDate(b[1]))[0];
        const member = message.guild?.members.cache.get(next[0]);
        const name = member?.displayName ?? `<@${next[0]}>`;
        const nextDate = toDate(next[1]);
        const diffMs = nextDate - todayStart;
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        const joursStr = diffDays === 0 ? "c'est aujourd'hui 🎉" : diffDays === 1 ? "demain 🎉" : `dans **${diffDays} jours**`;
        await message.reply(`🎂 Le prochain anniversaire est celui de **${name}** le **${next[1]}** — ${joursStr} !`);
        return true;
    }

    const anniversaireFields = [
        { name: '!anniversaire set JJ/MM', value: 'Enregistre ton anniversaire.', inline: false },
        { name: '!anniversaire set Pseudo JJ/MM', value: "Enregistre l'anniversaire de quelqu'un.", inline: false },
        { name: '!anniversaire show', value: 'Affiche ton anniversaire enregistré.', inline: false },
        { name: '!anniversaire list', value: 'Liste tous les anniversaires du serveur.', inline: false },
        { name: '!anniversaire next', value: 'Affiche le prochain anniversaire du serveur.', inline: false },
        { name: '!anniversaire remove', value: 'Supprime ton anniversaire enregistré.', inline: false }
    ];
    if (message.author.id === birthdayState.EPSYS_ID) {
        anniversaireFields.push({ name: '!anniversaire room [ID_SALON]', value: 'Définit le salon d\'annonce des anniversaires pour ce serveur. (Toi uniquement)', inline: false });
    }
    const anniversaireEmbed = new EmbedBuilder()
        .setColor(0xff69b4)
        .setTitle('🎂 Anniversaire')
        .addFields(...anniversaireFields);

    const rowSetModal = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('anniv_open_set_modal')
            .setLabel('📅 Enregistrer mon anniversaire')
            .setStyle(ButtonStyle.Success)
    );

    await message.reply({ embeds: [anniversaireEmbed], components: [rowSetModal] });
    return true;
}

// =========================
//  GESTION DES SLASHS (/)
// =========================
async function handleAnniversaireSlash(interaction) {
    if (interaction.commandName !== 'anniversaire') return false;

    const sub = interaction.options.getSubcommand();
    const guildBirthdays = getGuildBirthdays(interaction.guild.id);

    if (sub === 'show') {
        const cibleUser = interaction.options.getUser('membre') ?? interaction.user;
        const date = guildBirthdays[cibleUser.id];
        const nom = interaction.guild?.members.cache.get(cibleUser.id)?.displayName ?? cibleUser.username;
        if (!date) return interaction.reply({ content: `🎂 **${nom}** n'a pas encore enregistré son anniversaire.`, flags: 64 });
        const [d, m] = date.split('/').map(Number);
        const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const next = new Date(now.getFullYear(), m - 1, d);
        if (next < todayStart) next.setFullYear(now.getFullYear() + 1);
        const diffDays = Math.round((next - todayStart) / (1000 * 60 * 60 * 24));
        const joursStr = diffDays === 0 ? "c'est aujourd'hui 🎉 !" : diffDays === 1 ? "c'est demain 🎉 !" : `dans **${diffDays} jours** !`;
        return interaction.reply(`🎂 L'anniversaire de **${nom}** est le **${date}** — ${joursStr}`);
    }

    if (sub === 'set') {
        const date = interaction.options.getString('date');
        const dateParts = date.match(/^(\d{2})\/(\d{2})$/);
        const jour = Number(dateParts?.[1]);
        const mois = Number(dateParts?.[2]);
        const dateValide = Boolean(dateParts) &&
            mois >= 1 &&
            mois <= 12 &&
            jour >= 1 &&
            jour <= new Date(2000, mois, 0).getDate();

        if (!dateValide) {
            return interaction.reply({ content: "Date invalide ! Utilise le format `JJ/MM` (ex : `24/07`).", flags: 64 });
        }
        const cibleUser = interaction.options.getUser('membre') ?? interaction.user;
        if (cibleUser.id !== interaction.user.id && !estAutoriseModif(interaction.member, cibleUser.id)) {
            return interaction.reply({ content: "❌ Tu ne peux enregistrer que ton propre anniversaire ! Seul un modérateur ou Epsys peut modifier celui d'un autre membre.", flags: 64 });
        }
        const nom = interaction.guild?.members.cache.get(cibleUser.id)?.displayName ?? cibleUser.username;
        const admin=cibleUser.id!==interaction.user.id,reason=interaction.options.getString('motif')?.trim()||'';
        if(admin&&!reason)return interaction.reply({content:'Un motif administratif est obligatoire pour modifier un autre membre.',flags:64});
        const previous=guildBirthdays[cibleUser.id];guildBirthdays[cibleUser.id] = date;
        await birthdayState.saveBirthdays();
        if(admin&&previous!==date)require('./admin-audit.js').commandEvent({id:interaction.id,author:interaction.user},reason,cibleUser.id,'Anniversaire · modification',previous,date);
        return interaction.reply(`🎂 L'anniversaire de **${nom}** a été enregistré le **${date}** !`);
    }

    if (sub === 'list') {
        const entries = Object.entries(guildBirthdays);
        if (entries.length === 0) return interaction.reply({ content: "Aucun anniversaire enregistré !", flags: 64 });
        const authorId = interaction.user.id;
        const PAGE_SIZE = 10;

        const sorted = require('./community-qol.js').nextBirthdayOrder(entries);
        const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
        const slice = sorted.slice(0, PAGE_SIZE);
        const lines = slice.map(([uid, date]) => `<@${uid}> — **${date}**`).join('\n');
        const embed = new EmbedBuilder()
            .setColor(0xff69b4)
            .setTitle('🎂 Anniversaires du serveur')
            .setDescription(lines)
            .setFooter({ text: `Page 1/${totalPages} • 🕒 Prochains anniversaires` });

        const prev = new ButtonBuilder().setCustomId(`anniv_list_chrono_${authorId}_0_prev`).setLabel('⬅️ Arrière').setStyle(ButtonStyle.Secondary).setDisabled(true);
        const next = new ButtonBuilder().setCustomId(`anniv_list_chrono_${authorId}_0_next`).setLabel('Suivant ➡️').setStyle(ButtonStyle.Secondary).setDisabled(totalPages <= 1);
        const chronoBtn = new ButtonBuilder().setCustomId(`anniv_list_chrono_${authorId}_0_switch`).setLabel('🕒 Prochains anniversaires').setStyle(ButtonStyle.Primary);
        const classiqueBtn = new ButtonBuilder().setCustomId(`anniv_list_classique_${authorId}_0_switch`).setLabel('📅 Ordre classique').setStyle(ButtonStyle.Secondary);
        const row1 = new ActionRowBuilder().addComponents(prev, next);
        const row2 = new ActionRowBuilder().addComponents(chronoBtn, classiqueBtn);
        return interaction.reply({ embeds: [embed], components: [row1, row2] });
    }

    if (sub === 'next') {
        const entries = Object.entries(guildBirthdays);
        if (entries.length === 0) return interaction.reply({ content: "Aucun anniversaire enregistré !", flags: 64 });
        const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const toDate = (str) => {
            const [d, m] = str.split('/').map(Number);
            const dt = new Date(now.getFullYear(), m - 1, d);
            if (dt < todayStart) dt.setFullYear(now.getFullYear() + 1);
            return dt;
        };
        const next = entries.sort((a, b) => toDate(a[1]) - toDate(b[1]))[0];
        const member = interaction.guild?.members.cache.get(next[0]);
        const name = member?.displayName ?? `<@${next[0]}>`;
        const nextDate = toDate(next[1]);
        const diffMs = nextDate - todayStart;
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        const joursStr = diffDays === 0 ? "c'est aujourd'hui 🎉" : diffDays === 1 ? "demain 🎉" : `dans **${diffDays} jours**`;
        return interaction.reply(`🎂 Le prochain anniversaire est celui de **${name}** le **${next[1]}** — ${joursStr} !`);
    }

    if (sub === 'remove') {
        const cibleUser = interaction.options.getUser('membre') ?? interaction.user;
        if (cibleUser.id !== interaction.user.id && !estAutoriseModif(interaction.member, cibleUser.id)) {
            return interaction.reply({ content: "❌ Tu ne peux supprimer que ton propre anniversaire ! Seul un modérateur ou Epsys peut supprimer celui d'un autre membre.", flags: 64 });
        }
        if (!guildBirthdays[cibleUser.id]) {
            return interaction.reply({ content: "Cet anniversaire n'est pas enregistré !", flags: 64 });
        }
        const nom = interaction.guild?.members.cache.get(cibleUser.id)?.displayName ?? cibleUser.username;
        const admin=cibleUser.id!==interaction.user.id,reason=interaction.options.getString('motif')?.trim()||'';
        if(admin&&!reason)return interaction.reply({content:'Un motif administratif est obligatoire pour modifier un autre membre.',flags:64});
        const previous=guildBirthdays[cibleUser.id];delete guildBirthdays[cibleUser.id];
        await birthdayState.saveBirthdays();
        if(admin)require('./admin-audit.js').commandEvent({id:interaction.id,author:interaction.user},reason,cibleUser.id,'Anniversaire · suppression',previous,'');
        return interaction.reply(`🗑️ L'anniversaire de **${nom}** a été supprimé !`);
    }

    return false;
}

// =========================
//  GESTION DES BOUTONS
// =========================
async function handleAnniversaireButton(interaction) {
    // 1. Clic sur le bouton -> ouverture du formulaire interactif (Modal)
    if (interaction.isButton() && interaction.customId === 'anniv_open_set_modal') {
        const modal = new ModalBuilder()
            .setCustomId('anniv_modal_submit')
            .setTitle('Enregistrer ton anniversaire');

        const inputDate = new TextInputBuilder()
            .setCustomId('anniv_date_input')
            .setLabel('Ta date de naissance (Format JJ/MM)')
            .setPlaceholder('Ex : 24/07 ou 05/12')
            .setStyle(TextInputStyle.Short)
            .setMinLength(5)
            .setMaxLength(5)
            .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(inputDate));
        await interaction.showModal(modal);
        return true;
    }

    // 2. Soumission de la Modal
    if (interaction.isModalSubmit() && interaction.customId === 'anniv_modal_submit') {
        const dateSaisie = interaction.fields.getTextInputValue('anniv_date_input').trim();
        const dateParts = dateSaisie.match(/^(\d{2})\/(\d{2})$/);
        const jour = Number(dateParts?.[1]);
        const mois = Number(dateParts?.[2]);
        const dateValide = Boolean(dateParts) &&
            mois >= 1 &&
            mois <= 12 &&
            jour >= 1 &&
            jour <= new Date(2000, mois, 0).getDate();

        if (!dateValide) {
            return interaction.reply({ content: "❌ Date invalide ! Utilise le format `JJ/MM` (ex : `24/07`).", flags: 64 });
        }

        const guildBirthdays = getGuildBirthdays(interaction.guild.id);
        guildBirthdays[interaction.user.id] = dateSaisie;
        await birthdayState.saveBirthdays();

        return interaction.reply({
            content: `🎂 **C'est noté !** Ton anniversaire a été enregistré le **${dateSaisie}** ! Tu auras ton ping de fête le jour J ! 🎉`,
            flags: 64
        });
    }

    if (!interaction.isButton() || !interaction.customId.startsWith('anniv_list_')) return false;

    const parts = interaction.customId.split('_');
    const ordre = parts[2];
    const authorId = parts[3];
    const currentPage = parseInt(parts[4], 10) || 0;
    const action = parts[5];

    if (interaction.user.id !== authorId) {
        await interaction.reply({ content: "Ce bouton ne t'est pas destiné !", flags: 64 });
        return true;
    }

    const entries = Object.entries(getGuildBirthdays(interaction.guild.id));
    const PAGE_SIZE = 10;

    const sortEntries = (o) => {
        if (o === 'chrono') {
            const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
            const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            return [...entries].sort((a, b) => {
                const [da, ma] = a[1].split('/').map(Number);
                const [db, mb] = b[1].split('/').map(Number);
                const dateA = new Date(now.getFullYear(), ma - 1, da);
                const dateB = new Date(now.getFullYear(), mb - 1, db);
                if (dateA < todayStart) dateA.setFullYear(now.getFullYear() + 1);
                if (dateB < todayStart) dateB.setFullYear(now.getFullYear() + 1);
                return dateA - dateB;
            });
        } else {
            return [...entries].sort((a, b) => {
                const [da, ma] = a[1].split('/').map(Number);
                const [db, mb] = b[1].split('/').map(Number);
                return ma !== mb ? ma - mb : da - db;
            });
        }
    };

    let newOrdre = ordre;
    let newPage = currentPage;
    if (action === 'prev') newPage = currentPage - 1;
    else if (action === 'next') newPage = currentPage + 1;
    else if (action === 'switch') { newOrdre = ordre === 'chrono' ? 'classique' : 'chrono'; newPage = 0; }

    const sorted = sortEntries(newOrdre);
    const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
    const slice = sorted.slice(newPage * PAGE_SIZE, (newPage + 1) * PAGE_SIZE);
    const lines = slice.map(([uid, date]) => `<@${uid}> — **${date}**`).join('\n');

    const prev = new ButtonBuilder()
        .setCustomId(`anniv_list_${newOrdre}_${authorId}_${newPage}_prev`)
        .setLabel('⬅️ Arrière')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(newPage === 0);
    const next = new ButtonBuilder()
        .setCustomId(`anniv_list_${newOrdre}_${authorId}_${newPage}_next`)
        .setLabel('Suivant ➡️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(newPage >= totalPages - 1);
    const chronoBtn = new ButtonBuilder()
        .setCustomId(`anniv_list_chrono_${authorId}_${newPage}_switch`)
        .setLabel('🕒 Ordre chronologique')
        .setStyle(newOrdre === 'chrono' ? ButtonStyle.Primary : ButtonStyle.Secondary);
    const classiqueBtn = new ButtonBuilder()
        .setCustomId(`anniv_list_classique_${authorId}_${newPage}_switch`)
        .setLabel('📅 Ordre classique')
        .setStyle(newOrdre === 'classique' ? ButtonStyle.Primary : ButtonStyle.Secondary);

    const row1 = new ActionRowBuilder().addComponents(prev, next);
    const row2 = new ActionRowBuilder().addComponents(chronoBtn, classiqueBtn);

    const embed = new EmbedBuilder()
        .setColor(0xff69b4)
        .setTitle('🎂 Anniversaires du serveur')
        .setDescription(lines)
        .setFooter({ text: `Page ${newPage + 1}/${totalPages} • ${newOrdre === 'chrono' ? '🕒 Ordre chronologique' : '📅 Ordre classique'}` });

    await interaction.update({ embeds: [embed], components: [row1, row2] });
    return true;
}

module.exports = {
    initBirthdayState,
    getGuildBirthdays,
    getBirthdayChannelId,
    estAnniversaireAujourdhui,
    checkBirthdays,
    scheduleBirthdayCheck,
    handleAnniversaireMessage,
    handleAnniversaireSlash,
    handleAnniversaireButton
};