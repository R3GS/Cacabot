const {serverAvatarURL,fetchServerAvatarURL}=require('./avatars.js');
/**
 * Module Citations pour Cacabot
 * Commandes : !quote, !citation, /quote et bouton aléatoire
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

let quotesState = {
    getQuotesData: () => [],
    demanderSauvegarde: () => {},
    findMemberByName: () => ({ found: null, multiple: false, candidates: [] }),
    estModo: () => false,
    EPSYS_ID: '436218312574107658'
};

function initQuotesState(bridge) {
    quotesState = { ...quotesState, ...bridge };
}

const {fresh:chooseQuote315}=require('./community-qol.js');
const {resolveMessageAuthor,confirmQuoteAuthor}=require('./quote-authors.js');
async function buildQuoteEmbedAndRow(quote, totalQuotes, filterId, guild) {
    const auteurMembre = !quote.isWebhook ? (guild?.members.cache.get(quote.authorId) || await guild?.members.fetch(quote.authorId).catch(()=>null)) : null;
    const avatarUrl = serverAvatarURL(auteurMembre,{ dynamic: true, size: 256 }) ?? quote.avatarUrl;

    const lienMsg = quote.messageUrl ?? `https://discord.com/channels/${guild?.id}/${quote.channelId}`;
    const auteurMention = quote.isWebhook ? `**${quote.authorName}** *(Webhook)*` : `<@${quote.authorId}>`;

    const texteAffiche = quote.texte && quote.texte !== '(Image)'
        ? `## « ${quote.texte} »\n\n    -${auteurMention}\n\n-# *[source](${lienMsg})*`
        : `    -${auteurMention}\n\n-# *[source](${lienMsg})*`;

    const embedQuote = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`📜 Citation N°${quote.id}`)
        .setDescription(texteAffiche)
        .setFooter({ text: `[${quote.id}/${totalQuotes}] • Réponds à un message en faisant !quote pour l'enregistrer !` });

    if (avatarUrl) embedQuote.setThumbnail(avatarUrl);
    if (quote.imageUrl) embedQuote.setImage(quote.imageUrl);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`quote_random_${filterId}`)
            .setLabel('🎲 Une autre citation')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`quote_author_${quote.authorId}_0`).setLabel('Toutes ses citations').setStyle(ButtonStyle.Secondary).setDisabled(Boolean(quote.isWebhook)),
        new ButtonBuilder()
            .setCustomId(`quote_delete_${quote.id}`)
            .setLabel('🗑️ Supprimer')
            .setStyle(ButtonStyle.Danger)
    );

    return { embed: embedQuote, row };
}

// =========================
//  GESTION DES MESSAGES (!)
// =========================
async function handleQuotesMessage(message, response) {
    const raw = message.content.trim();
    const command = raw.split(/\s+/)[0]?.toLowerCase();

    if (command !== '!quote' && command !== '!citation' && !response?.needsQuote) {
        return false;
    }

    const quotesData = quotesState.getQuotesData();
    const args = raw.split(/\s+/);
    const sub = args[1]?.toLowerCase();

    // Attribution explicite d'une citation relayée, réservée à la modération.
    if (sub === 'repair' || sub === 'reparer') {
        if (message.author.id !== quotesState.EPSYS_ID && !quotesState.estModo(message.member)) {
            await message.reply("Seule la modération peut corriger l’auteur d’une citation.");
            return true;
        }
        if (args[2]?.toLowerCase() === 'pending') {
            const pending = quotesData.filter(q=>q.isWebhook);
            const page = Math.max(1, Number.parseInt(args[3],10)||1);
            const lines = pending.slice((page-1)*15,page*15).map(q=>'#'+q.id+' — '+String(q.authorName||'Webhook').slice(0,80));
            await message.reply({content:'Citations de webhooks non attribuées : '+pending.length+' · Page '+page+'/'+Math.max(1,Math.ceil(pending.length/15))+'\n'+(lines.join('\n')||'Aucune.')+'\n!quote repair [numéro] pseudo / mention / ID',allowedMentions:{parse:[]}});
            return true;
        }
        const id = /^#?\d+$/.test(args[2]||'') ? Number(args[2].replace('#','')) : null;
        const query = args.slice(3).join(' ').trim();
        const targetId = /^(?:<@!?(\d{17,20})>|(\d{17,20}))$/.exec(query);
        const quote = quotesData.find(q=>q.id===id);
        if (!quote || (!quote.isWebhook && !quote.sourceWebhookId) || !query) {
            await message.reply("Usage : `!quote repair 4 pseudo`, mention ou ID Discord (citation relayée uniquement), ou `!quote repair pending`.");
            return true;
        }
        let target;
        if (targetId) {
            target = await message.guild?.members.fetch(targetId[1] || targetId[2]).catch(()=>null);
        } else {
            const normalize = value => String(value || '').trim().toLowerCase();
            const cached = message.guild?.members.cache;
            const searched = await message.guild?.members.search({query,limit:100}).catch(()=>null);
            const members = new Map([...(cached || []), ...(searched || [])]);
            const matches = [...members.values()].filter(m => !m.user.bot && [m.displayName,m.user.username,m.user.globalName].some(n => normalize(n) === normalize(query)));
            if (!matches.length) {
                await message.reply("Aucun membre trouvé avec ce pseudo exact. Essaie son nom d’utilisateur ou son ID Discord.");
                return true;
            }
            if (matches.length > 1) {
                await message.reply({content:"Plusieurs membres correspondent. Utilise leur ID Discord :\n"+matches.slice(0,15).map(m=>m.user.username+" — "+m.id).join("\n"),allowedMentions:{parse:[]}});
                return true;
            }
            target = matches[0];
        }
        if (!target || target.user.bot) {
            await message.reply("Membre humain introuvable.");
            return true;
        }
        if (!quotesData.includes(quote)) { await message.reply('Citation supprimée entre-temps.'); return true; }
        if (confirmQuoteAuthor(quote,target.id,'moderator')) {
            if (quote.messageUrl) {
                const source = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/channels\/(\d+)\/(\d+)\/(\d+)\/?$/.exec(quote.messageUrl);
                if (source && source[1]===message.guild.id && source[2]===quote.channelId) {
                    const provenance = message.client.webhookMessagesAuthors;
                    if (provenance) {
                        provenance.delete(source[3]);
                        provenance.set(source[3],target.id);
                        while (provenance.size > require('./quote-authors.js').MAX_WEBHOOK_AUTHORS) provenance.delete(provenance.keys().next().value);
                    }
                }
            }
            quotesState.demanderSauvegarde();
        }
        if (quote.authorId!==target.id || quote.isWebhook) { await message.reply('Attribution impossible.'); return true; }
        await message.reply({content:'Citation #'+id+' attribuée à <@'+target.id+'>.',allowedMentions:{parse:[]}});
        return true;
    }

    // 1. Suppression : !quote remove [ID]
    if (sub === 'remove' || sub === 'delete' || sub === 'del') {
        const idToRemove = parseInt(args[2], 10);
        if (isNaN(idToRemove)) {
            await message.reply("Usage : `!quote remove [ID_citation]` (ex : `!quote remove 3`)");
            return true;
        }

        const index = quotesData.findIndex(q => q.id === idToRemove);
        if (index === -1) {
            await message.reply(`Aucune citation trouvée avec l'identifiant **#${idToRemove}** !`);
            return true;
        }

        const q = quotesData[index];
        const estAuteur = q.authorId === message.author.id || q.addedById === message.author.id;
        const estAdmin = message.author.id === quotesState.EPSYS_ID || quotesState.estModo(message.member);

        if (!estAuteur && !estAdmin) {
            await message.reply("Tu ne peux supprimer que les citations que tu as enregistrées ou dont tu es l'auteur !");
            return true;
        }

        quotesData.splice(index, 1);
        quotesState.demanderSauvegarde();
        await message.reply(`🗑️ La citation **#${idToRemove}** a été supprimée des archives.`);
        return true;
    }

    // 2. Enregistrement par réponse à un message
    if (message.reference) {
        const repliedMsg = await message.channel.messages.fetch(message.reference.messageId).catch(() => null);
        if (!repliedMsg) {
            await message.reply("Impossible de récupérer le message cité.");
            return true;
        }

        const {authorId, isWebhook: estWebhook} = resolveMessageAuthor(repliedMsg, message.client?.webhookMessagesAuthors);
        if (repliedMsg.author.bot && !repliedMsg.webhookId) {
            await message.reply("On ne cite pas les bots, seulement les membres et les webhooks !");
            return true;
        }

        const texteCité = repliedMsg.content?.trim() || '';
        const imagePieceJointe = repliedMsg.attachments.first()?.url ?? null;

        if (!texteCité && !imagePieceJointe) {
            await message.reply("Ce message ne contient ni texte ni image à citer !");
            return true;
        }

        const existeDeja = quotesData.some(q => estWebhook
            ? q.messageUrl === repliedMsg.url && Boolean(repliedMsg.url)
            : !q.isWebhook && q.texte === (texteCité || '(Image)') && q.authorId === authorId && q.imageUrl === imagePieceJointe);
        if (existeDeja) {
            await message.reply("Cette phrase ou image est déjà enregistrée dans les archives du serveur !");
            return true;
        }

        const nextId = quotesData.length > 0 ? Math.max(...quotesData.map(q => q.id)) + 1 : 1;
        const membreAuteur = !estWebhook ? (message.guild?.members.cache.get(authorId) || await message.guild?.members.fetch(authorId).catch(()=>null)) : null;
        const auteurNom = membreAuteur?.displayName ?? repliedMsg.member?.displayName ?? repliedMsg.author.username;
        const auteurAvatar = membreAuteur ? await fetchServerAvatarURL(membreAuteur,{ dynamic: true, size: 256 },message.guild) : repliedMsg.author.displayAvatarURL({ dynamic: true, size: 256 });

        const nouvelleCitation = {
            id: nextId,
            texte: texteCité || '(Image)',
            authorId,
            ...(repliedMsg.webhookId && !estWebhook ? {sourceWebhookId: repliedMsg.webhookId, authorEvidence:'message'} : {}),
            authorName: auteurNom,
            avatarUrl: auteurAvatar,
            isWebhook: estWebhook,
            imageUrl: imagePieceJointe,
            addedById: message.author.id,
            timestamp: repliedMsg.createdTimestamp,
            channelId: message.channel.id,
            messageUrl: repliedMsg.url ?? `https://discord.com/channels/${message.guild.id}/${message.channel.id}/${repliedMsg.id}`
        };

        quotesData.push(nouvelleCitation);
        quotesState.demanderSauvegarde();

        const descriptionConf = estWebhook
            ? `> *« ${texteCité || 'Image'} »*\n\n— **${auteurNom}** *(Webhook)* dans <#${message.channel.id}>`
            : `> *« ${texteCité || 'Image'} »*\n\n— <@${authorId}> dans <#${message.channel.id}>`;

        const embedConf = new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle(`📜 Citation #${nextId} enregistrée !`)
            .setDescription(descriptionConf)
            .setFooter({ text: `Enregistrée par ${message.member?.displayName ?? message.author.username} • Tape !quote pour afficher une citation` });

        if (imagePieceJointe) embedConf.setImage(imagePieceJointe);

        await message.reply({ embeds: [embedConf] });
        return true;
    }

    // 3. Affichage aléatoire / Recherche
    if (quotesData.length === 0) {
        await message.reply("📜 Aucune citation enregistrée pour l'instant ! Réponds à un message mythique avec `!quote` pour immortaliser une phrase.");
        return true;
    }

    let pool = quotesData;
    let cible = message.mentions.users.first();
    let customFilterId = 'all';

    if (sub === 'search' || sub === 'find' || sub === 'chercher') {
        const motCle = args.slice(2).join(" ").trim().toLowerCase();
        if (!motCle) {
            await message.reply("Usage : `!quote search [mot-clé]` (ex : `!quote search caca`)");
            return true;
        }

        const resultats = quotesData.filter(q => q.texte?.toLowerCase().includes(motCle));
        if (resultats.length === 0) {
            await message.reply(`🔍 Aucune citation ne contient le mot **« ${motCle} »** !`);
            return true;
        }
        pool = resultats;
        customFilterId = `search_${encodeURIComponent(motCle)}`;
    } else {
        const query = args.slice(1).join(" ").trim();
        const idDirect = parseInt(query, 10);

        if (!isNaN(idDirect) && !query.includes('@')) {
            const quoteTrouvee = quotesData.find(q => q.id === idDirect);
            if (!quoteTrouvee) {
                await message.reply(`Aucune citation trouvée avec le numéro **#${idDirect}** !`);
                return true;
            }
            pool = [quoteTrouvee];
        } else if (!cible && query.length > 0) {
            const result = quotesState.findMemberByName(message.guild, query);
            if (result.found) cible = result.found.user;
        }

        if (cible) {
            pool = quotesData.filter(q => q.authorId === cible.id);
            if (pool.length === 0) {
                const nom = message.guild?.members.cache.get(cible.id)?.displayName ?? cible.username;
                await message.reply(`Aucune citation enregistrée pour **${nom}** !`);
                return true;
            }
            customFilterId = cible.id;
        }
    }

    const quoteChoisie = chooseQuote315(pool,'quote:'+customFilterId,q=>String(q.id));
    const { embed, row } = await buildQuoteEmbedAndRow(quoteChoisie, quotesData.length, customFilterId, message.guild);
    await message.reply({ embeds: [embed], components: [row] });
    return true;
}

// =========================
//  GESTION DES SLASHS (/)
// =========================
async function handleQuotesSlash(interaction) {
    if (interaction.commandName !== 'quote' && interaction.commandName !== 'citation') {
        return false;
    }

    const quotesData = quotesState.getQuotesData();
    if (quotesData.length === 0) {
        await interaction.reply({ content: "📜 Aucune citation enregistrée pour l'instant !", flags: 64 });
        return true;
    }

    const query = interaction.options.getString('recherche')?.trim().toLowerCase();
    let pool = quotesData;
    let customFilterId = 'all';

    if (query) {
        const mentionId = /^<@!?(\d{17,20})>$/.exec(query)?.[1];
        const member = mentionId ? null : quotesState.findMemberByName(interaction.guild, query).found;
        const memberId = mentionId || member?.id;
        const idDirect = /^\d+$/.test(query) ? Number(query) : NaN;
        if (memberId) {
            pool = quotesData.filter(q => q.authorId === memberId && !q.isWebhook);
            customFilterId = memberId;
        } else if (!isNaN(idDirect)) {
            const q = quotesData.find(x => x.id === idDirect);
            pool = q ? [q] : [];
        } else {
            const parMot = quotesData.filter(x => x.texte?.toLowerCase().includes(query) || x.authorName?.toLowerCase().includes(query));
            if (parMot.length > 0) {
                pool = parMot;
                customFilterId = `search_${encodeURIComponent(query)}`;
            }
        }
    }

    if (!pool.length) { await interaction.reply({content:'Aucune citation trouvée !', flags:64}); return true; }
    await interaction.deferReply();
    const quoteChoisie = chooseQuote315(pool,'quote:'+customFilterId,q=>String(q.id));
    const { embed, row } = await buildQuoteEmbedAndRow(quoteChoisie, quotesData.length, customFilterId, interaction.guild);
    await interaction.editReply({ embeds: [embed], components: [row] });
    return true;
}

// =========================
//  GESTION DES BOUTONS
// =========================
async function handleQuotesButton(interaction) {
    if (!interaction.isButton()) return false;

    if(interaction.customId.startsWith('quote_author_')){
        const [, ,oldUid,rawPage]=interaction.customId.split('_');
        // An embed sent before the migration may still carry the old webhook ID.
        const oldQuoteId = /Citation N°(\d+)/.exec(interaction.message.embeds?.[0]?.title || '')?.[1];
        const data = quotesState.getQuotesData();
        const origin = oldQuoteId && data.find(q => String(q.id) === oldQuoteId);
        if (origin?.isWebhook || (!origin && data.some(q=>q.isWebhook && q.authorId===oldUid))) {
            await interaction.reply({content:'Auteur du webhook non identifié avec certitude. Ses citations ne peuvent pas être regroupées.',flags:64});
            return true;
        }
        const uid = origin && origin.sourceWebhookId === oldUid ? origin.authorId : oldUid;
        const list=data.filter(q=>!q.isWebhook && q.authorId===uid);
        const pages=Math.max(1,Math.ceil(list.length/8)),page=Math.min(pages-1,Math.max(0,Number(rawPage)||0));
        const lines=list.slice(page*8,page*8+8).map(q=>'**#'+q.id+'** — '+String(q.texte||'Image').slice(0,300)+(q.messageUrl?' · [Source]('+q.messageUrl+')':''));
        const embed=new EmbedBuilder().setColor(0xf1c40f).setTitle('📜 Toutes ses citations ('+list.length+')').setDescription('<@'+uid+'>\n\n'+(lines.join('\n\n')||'Aucune citation.')).setFooter({text:'Page '+(page+1)+'/'+pages+' • !quote [numéro] pour voir une citation'});
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('quote_author_'+uid+'_'+(page-1)).setLabel('Précédent').setStyle(ButtonStyle.Secondary).setDisabled(page===0),new ButtonBuilder().setCustomId('quote_author_'+uid+'_'+(page+1)).setLabel('Suivant').setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1));
        const payload={embeds:[embed],components:[row],allowedMentions:{parse:[]}};
        if(interaction.message.flags?.has(64))await interaction.update(payload);else await interaction.reply({...payload,flags:64});
        return true;
    }
    // Bouton de suppression en 1 clic
    if (interaction.customId.startsWith('quote_delete_')) {
        const quoteId = parseInt(interaction.customId.replace('quote_delete_', ''), 10);
        const quotesData = quotesState.getQuotesData();
        const index = quotesData.findIndex(q => q.id === quoteId);

        if (index === -1) {
            return interaction.reply({ content: "Cette citation a déjà été supprimée !", flags: 64 });
        }

        const q = quotesData[index];
        const estAuteur = q.authorId === interaction.user.id || q.addedById === interaction.user.id;
        const estAdmin = interaction.user.id === quotesState.EPSYS_ID || quotesState.estModo(interaction.member);

        if (!estAuteur && !estAdmin) {
            return interaction.reply({ content: "❌ Tu ne peux supprimer que les citations que tu as enregistrées ou dont tu es l'auteur !", flags: 64 });
        }

        quotesData.splice(index, 1);
        quotesState.demanderSauvegarde();

        await interaction.update({
            content: `🗑️ **La citation #${quoteId} a été supprimée des archives.**`,
            embeds: [],
            components: []
        });
        return true;
    }

    if (!interaction.customId.startsWith('quote_random_')) {
        return false;
    }

    const filterId = interaction.customId.replace('quote_random_', '');
    const quotesData = quotesState.getQuotesData();
    let pool = quotesData;

    if (filterId.startsWith('search_')) {
        const kw = decodeURIComponent(filterId.replace('search_', ''));
        pool = quotesData.filter(q => q.texte?.toLowerCase().includes(kw) || q.authorName?.toLowerCase().includes(kw));
    } else if (filterId !== 'all') {
        pool = quotesData.filter(q => q.authorId === filterId);
    }

    if (pool.length === 0) {
        await interaction.reply({ content: "Aucune citation trouvée !", flags: 64 });
        return true;
    }

    await interaction.deferUpdate();
    const quoteChoisie = chooseQuote315(pool,'quote:'+filterId,q=>String(q.id));
    const { embed, row } = await buildQuoteEmbedAndRow(quoteChoisie, quotesData.length, filterId, interaction.guild);
    await interaction.editReply({ embeds: [embed], components: [row] });
    return true;
}

module.exports = {
    initQuotesState,
    handleQuotesMessage,
    handleQuotesSlash,
    handleQuotesButton
};
