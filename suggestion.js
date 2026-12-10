const {serverAvatarURL,fetchServerAvatarURL}=require('./avatars.js');
/**
 * Module Suggestions pour Cacabot (Regaïa)
 * Commandes : !suggestion, !suggest, !sugg, /suggestion et boutons de vote
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,ModalBuilder,TextInputBuilder,TextInputStyle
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
    } else if (data.statut === 'developpement') {
        couleur=0x5865f2;statutTexte='🛠️ **Statut : EN COURS DE DÉVELOPPEMENT**';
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
            (data.justification?'**Justification du staff :**\n> '+String(data.justification).slice(0,600)+'\n\n':'') +
            (data.modifiedAt?'*Proposition modifiée*\n\n':'') +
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
    // Les décisions du staff restent modifiables ; seul le vote est verrouillé.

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
            .setDisabled(Boolean(data.verrouille)),
        new ButtonBuilder().setCustomId('sugg_edit').setLabel('Modifier').setStyle(ButtonStyle.Secondary).setDisabled(Boolean(data.verrouille))
    );

    const rowAdmin = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('sugg_adm_accepter').setLabel('🟢 Retenir').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId('sugg_adm_etude').setLabel('🟡 Étudier').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('sugg_adm_refuser').setLabel('🔴 Refuser').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('sugg_adm_dev').setLabel('En développement').setEmoji('🛠️').setStyle(ButtonStyle.Primary)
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
        texte: String(texte).slice(0,2500),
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
        texte: String(texte).slice(0,2500),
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
    const customId=interaction.customId||'';
    if(!customId.startsWith('sugg_')||(!interaction.isButton()&&!interaction.isModalSubmit()))return false;
    if(!SUGGESTION_CHANNEL_IDS.includes(interaction.channelId)){await interaction.reply({content:'Salon non autorisé.',flags:64});return true;}
    const modal=interaction.isModalSubmit(),parts=customId.split(':');
    const msgId=modal?parts[1]:interaction.message?.id;
    const suggestionsData=suggestionBridge.getSuggestionsData(),data=suggestionsData.get(msgId);
    if(!data){await interaction.reply({content:'Cette suggestion est introuvable.',flags:64});return true;}
    const staff=interaction.member?.roles?.cache?.has('720081311716606004')||interaction.user.id==='436218312574107658';
    const revision=Number(data.revision)||0;
    const statuses={sugg_adm_accepter:'acceptee',sugg_adm_etude:'etude',sugg_adm_refuser:'refusee',sugg_adm_dev:'developpement'};
    const action=parts[0],authorEdit=action==='sugg_edit';
    if(authorEdit||statuses[action]){
        if(authorEdit?(interaction.user.id!==data.authorId||data.verrouille):!staff){
            await interaction.reply({content:authorEdit?'Seul.e l’auteur.rice peut modifier une suggestion encore ouverte.':'Action réservée au staff.',flags:64});return true;
        }
        if(!modal){
            const form=new ModalBuilder().setCustomId(action+':'+msgId+':'+revision).setTitle(authorEdit?'Modifier ma suggestion':'Décision du staff');
            const input=new TextInputBuilder().setCustomId('value').setLabel(authorEdit?'Proposition':'Justification').setStyle(TextInputStyle.Paragraph).setMaxLength(authorEdit?2500:600).setRequired(authorEdit||action==='sugg_adm_refuser');
            const current=authorEdit?data.texte:data.justification;
            if(current)input.setValue(String(current).slice(0,authorEdit?2500:600));
            form.addComponents(new ActionRowBuilder().addComponents(input));await interaction.showModal(form);return true;
        }
        if(!interaction.isFromMessage?.()||interaction.message?.id!==msgId||Number(parts[2])!==revision){await interaction.reply({content:'La suggestion a changé. Rouvre le formulaire.',flags:64});return true;}
        const value=interaction.fields.getTextInputValue('value').trim();
        if((authorEdit||action==='sugg_adm_refuser')&&!value){await interaction.reply({content:'Merci de saisir un texte.',flags:64});return true;}
        if(authorEdit){
            if(value===data.texte){await interaction.reply({content:'Aucun changement.',flags:64});return true;}
            data.texte=value.slice(0,2500);data.pour=[];data.contre=[];data.statut='en_attente';data.verrouille=false;delete data.justification;data.modifiedAt=Date.now();
        }else{data.statut=statuses[action];data.verrouille=data.statut!=='etude';data.justification=value.slice(0,600);}
        data.revision=revision+1;suggestionBridge.demanderSauvegarde();
        await interaction.deferUpdate();
        const author=interaction.guild.members.cache.get(data.authorId);
        await interaction.editReply({embeds:[buildSuggestionEmbed(data,author)],components:buildSuggestionRow(data),allowedMentions:{parse:[]}});
        await interaction.followUp({content:authorEdit?'Suggestion modifiée : les votes ont été remis à zéro.':'Décision enregistrée.',flags:64});return true;
    }
    if(modal||!['sugg_vote_pour','sugg_vote_contre'].includes(customId))return false;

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