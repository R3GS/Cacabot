const {serverAvatarURL,fetchServerAvatarURL}=require('./avatars.js');
/**
 * Module Suggestions pour Cacabot (Regaïa)
 * Commandes : !suggestion, !suggest, !sugg, /suggestion et boutons de vote
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const SUGGESTION_CHANNEL_IDS = ['720079866199801937', '1553957252925235311'];

let suggestionBridge = {
    getSuggestionsData: () => new Map(),
    demanderSauvegarde: () => {},
    trackBattlePassProgress: () => {}
};

function initSuggestionState(bridge) {
    suggestionBridge = { ...suggestionBridge, ...bridge };
}

function buildSuggestionEmbed(data, authorMember) {
    const pourList = Array.isArray(data.pour) ? data.pour : [];
    const contreList = Array.isArray(data.contre) ? data.contre : [];
    const pourCount = pourList.length;
    const contreCount = contreList.length;
    const total = pourCount + contreCount;

    const pourPct = total > 0 ? Math.round((pourCount / total) * 100) : 0;
    const contrePct = total > 0 ? (100 - pourPct) : 0;

    let barre = '░░░░░░░░░░';
    if (total > 0) {
        const nbVert = Math.round((pourCount / total) * 10);
        const nbRouge = 10 - nbVert;
        barre = '🟩'.repeat(nbVert) + '🟥'.repeat(nbRouge);
    }

    const avatarUrl = serverAvatarURL(authorMember, { dynamic: true, size: 256 });

    let couleur = 0xd96b00;
    let statutTexte = "⏳ **Statut :** En attente des votes de la communauté";

    if (data.statut === 'acceptee') {
        couleur = 0x2ecc71;
        statutTexte = "🟢 **Statut :** **RETENUE PAR LE STAFF !** 🎉";
    } else if (data.statut === 'etude') {
        couleur = 0xf1c40f;
        statutTexte = "🟡 **Statut :** **EN COURS D'ÉTUDE PAR LE STAFF** 🧐";
    } else if (data.statut === 'refusee') {
        couleur = 0xe74c3c;
        statutTexte = "🔴 **Statut :** **NON RETENUE**";
    }

    const embed = new EmbedBuilder()
        .setColor(couleur)
        .setTitle('💡 SUGGESTION DU SERVEUR')
        .setDescription(
            `${statutTexte}\n\n` +
            `**Proposition :**\n> ${data.texte}\n\n` +
            `**Auteur·rice :** <@${data.authorId}>\n\n` +
            `**Votes actuels :**\n` +
            `✅ **Pour :** ${pourCount} (${pourPct}%)\n` +
            `❌ **Contre :** ${contreCount} (${contrePct}%)\n\n` +
            `\`${barre}\``
        )
        .setFooter({ text: data.verrouille ? 'Votes clôturés par le staff' : 'Clique sur un bouton pour voter ou modifier ton vote !' })
        .setTimestamp();

    if (avatarUrl) embed.setThumbnail(avatarUrl);
    return embed;
}

function buildSuggestionRow(data) {
    // Si la proposition est retenue, étudiée ou refusée : on retire tous les boutons
    if (data.statut && data.statut !== 'en_attente') {
        return [];
    }

    const rowVotes = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('sugg_vote_pour')
            .setLabel(`Pour (${data.pour.length})`)
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success)
            .setDisabled(Boolean(data.verrouille)),
        new ButtonBuilder()
            .setCustomId('sugg_vote_contre')
            .setLabel(`Contre (${data.contre.length})`)
            .setEmoji('❌')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(Boolean(data.verrouille))
    );

    const rowAdmin = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('sugg_adm_accepter').setLabel('🟢 Retenir').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('sugg_adm_etude').setLabel('🟡 Étudier').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('sugg_adm_refuser').setLabel('🔴 Refuser').setStyle(ButtonStyle.Secondary)
    );

    return [rowVotes, rowAdmin];
}

// =========================
//  GESTION DES MESSAGES (!)
// =========================
async function handleSuggestionMessage(message, response) {
    const raw = message.content.trim();
    const cmd = raw.split(/\s+/)[0]?.toLowerCase();
    const estCmd = cmd === '!suggestion' || cmd === '!suggest' || cmd === '!sugg';

    if (!estCmd && !response?.needsSuggestion) return false;

    if (!SUGGESTION_CHANNEL_IDS.includes(message.channel.id)) {
        await message.channel.send(`💡 <@${message.author.id}>, les suggestions se font uniquement dans <#720079866199801937> ou <#1553957252925235311> !`);
        return true;
    }

    const texte = raw.split(/\s+/).slice(1).join(" ");
    if (!texte) {
        await message.reply("Usage : `!suggestion [ton idée/proposition]`\nExemple : `!suggestion Créer un salon Meubles IKEA`");
        return true;
    }

    const data = {
        authorId: message.author.id,
        texte: texte,
        statut: 'en_attente',
        verrouille: false,
        pour: [],
        contre: []
    };

    const embed = buildSuggestionEmbed(data, message.member);
    const rows = buildSuggestionRow(data);

    await message.delete().catch(() => {});
    const sent = await message.channel.send({ embeds: [embed], components: rows });

    const suggestionsData = suggestionBridge.getSuggestionsData();
    suggestionsData.set(sent.id, data);
    suggestionBridge.demanderSauvegarde();
    return true;
}

// =========================
//  GESTION DES SLASHS (/)
// =========================
async function handleSuggestionSlash(interaction) {
    const cmd = interaction.commandName;
    if (cmd !== 'suggestion' && cmd !== 'sugg') return false;

    if (!SUGGESTION_CHANNEL_IDS.includes(interaction.channel.id)) {
        await interaction.reply({ content: `💡 Les suggestions se font uniquement dans <#720079866199801937> ou <#1553957252925235311> !`, flags: 64 });
        return true;
    }

    const texte = interaction.options.getString('proposition');
    const data = {
        authorId: interaction.user.id,
        texte: texte,
        statut: 'en_attente',
        verrouille: false,
        pour: [],
        contre: []
    };

    const embed = buildSuggestionEmbed(data, interaction.member);
    const rows = buildSuggestionRow(data);

    await interaction.reply({ embeds: [embed], components: rows });
    const sent = await interaction.fetchReply();
    const suggestionsData = suggestionBridge.getSuggestionsData();
    suggestionsData.set(sent.id, data);
    suggestionBridge.demanderSauvegarde();
    return true;
}

// =========================
//  GESTION DES BOUTONS DE VOTE
// =========================
async function handleSuggestionButton(interaction) {
    if (!interaction.isButton()) return false;
    const customId = interaction.customId;
    if (!customId.startsWith('sugg_')) return false;

    const msgId = interaction.message.id;
    const suggestionsData = suggestionBridge.getSuggestionsData();
    const data = suggestionsData.get(msgId);

    if (!data) {
        await interaction.reply({ content: "Cette suggestion est trop ancienne ou introuvable.", flags: 64 });
        return true;
    }

    // 1. Décisions Staff / Epsys
    if (customId.startsWith('sugg_adm_')) {
        const estModo = interaction.member?.roles?.cache?.has('720081311716606004') || interaction.user.id === '436218312574107658';
        if (!estModo) {
            return interaction.reply({ content: "Seul le staff ou Epsys peut définir le statut d'une suggestion 😌", flags: 64 });
        }

        if (customId === 'sugg_adm_accepter') {
            data.statut = 'acceptee';
            data.verrouille = true;
        } else if (customId === 'sugg_adm_etude') {
            data.statut = 'etude';
            data.verrouille = false;
        } else if (customId === 'sugg_adm_refuser') {
            data.statut = 'refusee';
            data.verrouille = true;
        }

        suggestionsData.set(msgId, data);
        suggestionBridge.demanderSauvegarde();

        const authorMember = interaction.guild.members.cache.get(data.authorId) || await interaction.guild.members.fetch(data.authorId).catch(()=>null);
        const embed = buildSuggestionEmbed(data, authorMember);
        const rows = buildSuggestionRow(data);

        await interaction.update({ embeds: [embed], components: rows });
        return true;
    }

    // 2. Votes des membres
    if (data.verrouille) {
        return interaction.reply({ content: "Les votes sont clos sur cette suggestion !", flags: 64 });
    }

    const userId = interaction.user.id;
    const votePour = customId === 'sugg_vote_pour';
    let feedback = '';

    if (votePour) {
        if (data.pour.includes(userId)) {
            data.pour = data.pour.filter(id => id !== userId);
            feedback = '❌ Vote « Pour » retiré !';
        } else {
            data.pour.push(userId);
            data.contre = data.contre.filter(id => id !== userId);
            feedback = '✅ Tu as voté « Pour » !';
            suggestionBridge.trackBattlePassProgress(userId, 'sugg_vote', 1);
        }
    } else {
        if (data.contre.includes(userId)) {
            data.contre = data.contre.filter(id => id !== userId);
            feedback = '❌ Vote « Contre » retiré !';
        } else {
            data.contre.push(userId);
            data.pour = data.pour.filter(id => id !== userId);
            feedback = '❌ Tu as voté « Contre » !';
            suggestionBridge.trackBattlePassProgress(userId, 'sugg_vote', 1);
        }
    }

    suggestionsData.set(msgId, data);
    suggestionBridge.demanderSauvegarde();

    const authorMember = interaction.guild.members.cache.get(data.authorId) || await interaction.guild.members.fetch(data.authorId).catch(()=>null);
    const embed = buildSuggestionEmbed(data, authorMember);
    const rows = buildSuggestionRow(data);

    await interaction.update({ embeds: [embed], components: rows });
    await interaction.followUp({ content: feedback, flags: 64 });
    return true;
}

module.exports = {
    initSuggestionState,
    buildSuggestionEmbed,
    buildSuggestionRow,
    handleSuggestionMessage,
    handleSuggestionSlash,
    handleSuggestionButton
};