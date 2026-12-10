const {serverAvatarURL,fetchServerAvatarURL,canvasDisplayName}=require('./avatars.js');
const Community315=require('./community-qol.js');
/**
 * Module Activité & Profils pour Cacabot
 * Top, Actif (Jour/Semaine/Mois), Profils & Badges, Avatar, Setmessages
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

let activityState = {
    topData: { messages: {} },
    dailyData: {},
    weeklyData: {},
    monthlyData: {},
    getGuildBirthdays: () => ({}),
    rouletteAchievements: new Map(),
    rouletteStats: new Map(),
    rouletteBouclierActif: new Map(),
    getMotusStats: () => ({}),
    getRebusStats: () => ({}),
    getPenduStats: () => ({}),
    getArcadeRewards: () => ({}),
    getQuotesData: () => [],
    getBattlePassData: () => ({}),
    demanderSauvegarde: () => {},
    saveAll: async () => {},
    findMemberByName: null,
    askDisambiguation: null,
    client: null,
    EPSYS_ID: '436218312574107658'
};

function initActivityState(bridge) {
    activityState = { ...activityState, ...bridge };
}

// =========================
//    HELPERS DE DATES
// =========================

function getMonthKey() {
    const parisNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return `${parisNow.getFullYear()}-${String(parisNow.getMonth() + 1).padStart(2, '0')}`;
}

function getTodayKey() {
    const parisNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return `${parisNow.getFullYear()}-${String(parisNow.getMonth() + 1).padStart(2, '0')}-${String(parisNow.getDate()).padStart(2, '0')}`;
}

function getWeekKey() {
    const parisNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const startOfYear = new Date(parisNow.getFullYear(), 0, 1);
    const week = Math.ceil(((parisNow - startOfYear) / 86400000 + startOfYear.getDay() + 1) / 7);
    return `${parisNow.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

function cleanOldData() {
    const now = new Date();
    Object.keys(activityState.dailyData).forEach(key => {
        const d = new Date(key);
        if ((now - d) / 86400000 > 7) delete activityState.dailyData[key];
    });
    const currentWeek = getWeekKey();
    const [cy, cw] = currentWeek.split('-W').map(Number);
    Object.keys(activityState.weeklyData).forEach(key => {
        const [wy, ww] = key.split('-W').map(Number);
        const diff = (cy - wy) * 52 + (cw - ww);
        if (diff > 4) delete activityState.weeklyData[key];
    });
    const currentMonth = getMonthKey();
    const [cmy, cmm] = currentMonth.split('-').map(Number);
    Object.keys(activityState.monthlyData).forEach(key => {
        const [my, mm] = key.split('-').map(Number);
        const diff = (cmy - my) * 12 + (cmm - mm);
        if (diff > 6) delete activityState.monthlyData[key];
    });
}

// =========================
//    BUILDERS D'EMBEDS
// =========================

function buildActifEmbed(periode, guild) {
    const medals = ['🥇', '🥈', '🥉'];
    let counts, titre;
    if (periode === 'jour') {
        counts = activityState.dailyData[getTodayKey()] ?? {};
        titre = "📅 Membres les plus actifs aujourd'hui";
    } else if (periode === 'semaine') {
        counts = activityState.weeklyData[getWeekKey()] ?? {};
        titre = '🗓️ Membres les plus actifs cette semaine';
    } else {
        counts = activityState.monthlyData[getMonthKey()] ?? {};
        titre = '📆 Membres les plus actifs ce mois-ci';
    }

    const sorted = Object.entries(counts)
        .filter(([uid]) => uid !== '1503495713097519355')
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10);

    const fields = sorted.length > 0
        ? sorted.map(([uid, count], i) => {
            const member = guild.members.cache.get(uid);
            const name = member?.displayName ?? 'Membre inconnu';
            const medal = medals[i] ?? `**${i + 1}.**`;
            return { name: `${medal} ${name}`, value: `${count} messages`, inline: false };
        })
        : [{ name: 'Aucune donnée', value: 'Pas encore de messages !', inline: false }];

    return new EmbedBuilder().setColor(0xffd700).setTitle(titre).addFields(fields);
}

function buildActifRow(periode, authorId) {
    const jourBtn = new ButtonBuilder()
        .setCustomId(`actif_jour_${authorId}`)
        .setLabel('📅 Jour')
        .setStyle(periode === 'jour' ? ButtonStyle.Primary : ButtonStyle.Secondary);
    const semaineBtn = new ButtonBuilder()
        .setCustomId(`actif_semaine_${authorId}`)
        .setLabel('🗓️ Semaine')
        .setStyle(periode === 'semaine' ? ButtonStyle.Primary : ButtonStyle.Secondary);
    const moisBtn = new ButtonBuilder()
        .setCustomId(`actif_mois_${authorId}`)
        .setLabel('📆 Mois')
        .setStyle(periode === 'mois' ? ButtonStyle.Primary : ButtonStyle.Secondary);
    return new ActionRowBuilder().addComponents(jourBtn, semaineBtn, moisBtn);
}

function getSortedTop() {
    return Object.entries(activityState.topData.messages).sort((a, b) => b[1] - a[1]);
}

function buildTopEmbed(page, authorId, guild, allSorted = getSortedTop()) {
    const PAGE_SIZE = 10;
    const totalPages = Math.ceil(allSorted.length / PAGE_SIZE) || 1;

    const start = page * PAGE_SIZE;
    const slice = allSorted.slice(start, start + PAGE_SIZE);
    const medals = ['🥇', '🥈', '🥉'];
    const fields = slice.map(([uid, count], i) => {
        const member = guild?.members.cache.get(uid);
        if (!member) return null;
        const rank = start + i;
        const medal = rank < 3 ? medals[rank] : `**${rank + 1}.**`;
        const estAuteur = uid === authorId;
        const nomAffiche = estAuteur ? `👉 **${member.displayName} (Toi)**` : member.displayName;
        return { name: `${medal} ${nomAffiche}`, value: `${count} messages`, inline: false };
    }).filter(Boolean);

    const userRank = allSorted.findIndex(([uid]) => uid === authorId);
    const userCount = activityState.topData.messages[authorId] || 0;
    let infoPerso = '';

    if (userRank !== -1) {
        const position = userRank + 1;
        if (userRank >= 10 && allSorted[9]) {
            const diff = (allSorted[9][1] - userCount) + 1;
            infoPerso = `> 👤 **Ta position :** **#${position}** avec **${userCount} messages** *(à ${diff} message${diff > 1 ? 's' : ''} du Top 10 !)*\n\n`;
        } else {
            infoPerso = `> 👤 **Ta position :** **#${position}** avec **${userCount} messages** *(Tu es dans le Top 10 ! 🔥)*\n\n`;
        }
    }

    return new EmbedBuilder()
        .setColor(0xffd700)
        .setTitle('🏆 Classement des membres')
        .setDescription(infoPerso)
        .addFields(fields)
        .setFooter({ text: `Page ${page + 1}/${totalPages} • Compté depuis l'initialisation du bot` });
}

function buildTopRow(page, authorId, allSorted = getSortedTop()) {
    const PAGE_SIZE = 10;
    const totalPages = Math.ceil(allSorted.length / PAGE_SIZE) || 1;

    const userRank = allSorted.findIndex(([uid]) => uid === authorId);
    const userPage = userRank !== -1 ? Math.floor(userRank / PAGE_SIZE) : 0;
    const estSurSaPage = page === userPage;

    const prev = new ButtonBuilder()
        .setCustomId(`top_prev_${authorId}_${page}`)
        .setLabel('⬅️ Arrière')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page === 0);

    const myRankBtn = new ButtonBuilder()
        .setCustomId(`top_myrank_${authorId}_${userPage}`)
        .setLabel(userRank !== -1 ? `🎯 Mon rang (#${userRank + 1})` : '🎯 Mon rang')
        .setStyle(estSurSaPage ? ButtonStyle.Primary : ButtonStyle.Success)
        .setDisabled(userRank === -1 || estSurSaPage);

    const next = new ButtonBuilder()
        .setCustomId(`top_next_${authorId}_${page}`)
        .setLabel('Suivant ➡️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(page >= totalPages - 1);

    return new ActionRowBuilder().addComponents(prev, myRankBtn, next);
}

function buildProfilRow(cibleId, authorId, ongletActuel = 'profil') {
    const row = new ActionRowBuilder();

    if (ongletActuel === 'profil') {
        row.addComponents(
            new ButtonBuilder().setCustomId(`prof_tab_roulette_${cibleId}_${authorId}`).setLabel('🎰 Roulette').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`prof_tab_bp_${cibleId}_${authorId}`).setLabel('🎫 Battle Pass').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`prof_tab_minijeux_${cibleId}_${authorId}`).setLabel('🎮 Mini-jeux').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`prof_tab_avatar_${cibleId}_${authorId}`).setLabel('🖼️ Avatar HD').setStyle(ButtonStyle.Secondary)
        );
    } else {
        row.addComponents(
            new ButtonBuilder().setCustomId(`prof_tab_back_${cibleId}_${authorId}`).setLabel('👤 Fiche Profil').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`prof_tab_roulette_${cibleId}_${authorId}`).setLabel('🎰 Roulette').setStyle(ongletActuel === 'roulette' ? ButtonStyle.Success : ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`prof_tab_bp_${cibleId}_${authorId}`).setLabel('🎫 Battle Pass').setStyle(ongletActuel === 'bp' ? ButtonStyle.Success : ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`prof_tab_minijeux_${cibleId}_${authorId}`).setLabel('🎮 Mini-jeux').setStyle(ongletActuel === 'minijeux' ? ButtonStyle.Success : ButtonStyle.Secondary)
        );
    }

    return row;
}

function buildProfilSubEmbed(cibleUser, guild, tab) {
    const member = guild?.members.cache.get(cibleUser.id);
    const nom = member?.displayName ?? cibleUser.username;

    if (tab === 'roulette') {
        const stats = activityState.rouletteStats?.get(cibleUser.id) ?? { tirages: 0, bonus: 0, malus: 0, rien: 0, plusGrosGain: null, pireSerie: 0 };
        const userAchs = activityState.rouletteAchievements?.get(cibleUser.id) ?? {};
        const gain = stats.plusGrosGain ? `**${stats.plusGrosGain.nom}**` : '*Aucun bonus encore*';

        return new EmbedBuilder()
            .setColor(0xffd20a)
            .setTitle(`🎰 Statistiques Roulette — ${nom}`)
            .setThumbnail(serverAvatarURL(cibleUser,{ dynamic: true, size: 256 },guild))
            .setDescription(
                `🎲 **Tirages totaux :** \`${stats.tirages}\`\n` +
                `🎉 **Bonus obtenus :** \`${stats.bonus}\`\n` +
                `💀 **Malus subis :** \`${stats.malus}\`\n` +
                `😶 **Résultats « Rien » :** \`${stats.rien}\`\n\n` +
                `🏆 **Plus gros gain :** ${gain}\n` +
                `📉 **Pire série de malchance :** \`${stats.pireSerie}\`\n` +
                `🎖️ **Succès débloqués :** \`${Object.keys(userAchs).length}\``
            )
            .setFooter({ text: 'Tape !rlt go pour tenter ta chance !' });
    }

    if (tab === 'bp') {
        const bpData = activityState.getBattlePassData?.() || {};
        const p = bpData.joueurs?.[cibleUser.id] ?? { niveau: 1, xp: 0, streak: 0, actif: false, quetesDuJour: [] };
        const barre = '🟩'.repeat(Math.min(10, Math.round((p.xp / 500) * 10))) + '⬜'.repeat(Math.max(0, 10 - Math.min(10, Math.round((p.xp / 500) * 10))));

        const quetesActives = (p.quetesDuJour || []).map(q => `${q.terminee ? '✅' : '⏳'} ${q.desc} (\`${q.progression}/${q.objectif}\`)`).join('\n') || '*Aucune quête en cours*';

        return new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle(`🎫 Battle Pass — ${nom}`)
            .setThumbnail(serverAvatarURL(cibleUser,{ dynamic: true, size: 256 },guild))
            .setDescription(
                `⭐ **Niveau :** **Niv. ${p.niveau}/25**\n` +
                `📈 **Progression :** \`${barre}\` **${p.xp}/500 XP**\n` +
                `🔥 **Série active :** **${p.streak || 0} jour(s) consécutif(s)**\n\n` +
                `**__Quêtes Quotidiennes :__**\n${quetesActives}`
            )
            .setFooter({ text: 'Tape !bp pour ouvrir ton Battle Pass complet' });
    }

    if (tab === 'minijeux') {
        const motus = activityState.getMotusStats()[cibleUser.id] ?? { victoires: 0, parties: 0 };
        const rebus = activityState.getRebusStats()[cibleUser.id] ?? { victoires: 0, points: 0, parties: 0 };
        const pendu=activityState.getPenduStats()[cibleUser.id]||{};
        const arcade=Object.entries(activityState.getArcadeRewards()||{}).filter(([k,v])=>k.startsWith('play-')&&v?.userId===cibleUser.id);
        const scoreCombiné = (Number(motus.victoires)||0)*3+(Number(rebus.points)||0)+(Number(pendu.points)||0);

        return new EmbedBuilder()
            .setColor(0x00b0f4)
            .setTitle(`🎮 Mini-jeux du Serveur — ${nom}`)
            .setThumbnail(serverAvatarURL(cibleUser,{ dynamic: true, size: 256 },guild))
            .addFields(
                { name: '🟩 MOTUS (10h & 19h)', value: `• **Victoires :** \`${motus.victoires}\`\n• **Parties :** \`${motus.parties}\``, inline: true },
                { name: '🧩 RÉBUS (15h00)', value: `• **Points :** \`${rebus.points}\`\n• **Victoires :** \`${rebus.victoires}\``, inline: true },
                {name:'☠️ PENDU',value:'• Victoires : '+(pendu.victoires||0)+'\n• Points : '+(pendu.points||0),inline:true},
                {name:'🎮 ARCADE',value:'• Parties récompensées : '+arcade.length+'\n• Points RegaDex : '+arcade.reduce((n,[,v])=>n+(Number(v.points)||0),0),inline:true},
                { name: '🌟 SCORE GLOBAL COMBINÉ', value: `🏆 **${scoreCombiné} points cumulés**\n-# *(Classement des jeux quotidiens)*`, inline: false }
            )
            .setFooter({ text: 'Motus 10h/19h • Rébus 15h • Pendu 21h • Arcade 20h' });
    }

    if (tab === 'avatar') {
        return new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle(`🖼️ Avatar HD de ${nom}`)
            .setImage(serverAvatarURL(cibleUser,{ dynamic: true, size: 1024 },guild))
            .setFooter({ text: `ID : ${cibleUser.id}` });
    }

    return buildProfilEmbed(cibleUser, guild);
}

function activityCanvasPayload315(embed,components,title,subtitle,rows,graph=null){
    try{const file=Community315.board(title,subtitle,rows,{graph,name:'activite.png'});embed.setImage('attachment://'+file.name);return {embeds:[embed],components,files:[file]};}catch(error){console.warn('[PROFIL] Canvas :',error.message);return {embeds:[embed],components};}
}
function personalProfilePayload315(user,guild,author){
    const embed=buildProfilEmbed(user,guild),row=buildProfilRow(user.id,author,'profil'),member=guild?.members.cache.get(user.id),uid=user.id;
    const day=getTodayKey(),date=new Date(day+'T12:00:00Z'),graph=[];
    for(let i=6;i>=0;i--){const d=new Date(date);d.setUTCDate(d.getUTCDate()-i);const key=d.toISOString().slice(0,10);graph.push({label:key.slice(8)+'/'+key.slice(5,7),value:Math.max(0,Number(activityState.dailyData[key]?.[uid])||0)});}
    const rows=[{label:'Messages cumulés',value:(Number(activityState.topData.messages[uid])||0).toLocaleString('fr-FR')},{label:'Membre depuis',value:member?.joinedAt?.toLocaleDateString('fr-FR')||'Inconnu'},{label:'Citations cultes',value:String(activityState.getQuotesData().filter(q=>q.authorId===uid).length)},{label:'Victoires Motus / Rébus / Pendu',value:[activityState.getMotusStats(),activityState.getRebusStats(),activityState.getPenduStats()].map(s=>s[uid]?.victoires||0).join(' / ')}];
    return activityCanvasPayload315(embed,[row],'PROFIL REGAÏEN',canvasDisplayName(member||user,user.username,guild),rows,graph);
}
function rankingPayload315(guild,author,mode,page=0,allSorted=getSortedTop()){
    const top=mode==='top',pages=Math.max(1,Math.ceil(allSorted.length/10));page=Math.max(0,Math.min(pages-1,page));
    const counts=top?allSorted.slice(page*10,page*10+10):Object.entries(mode==='jour'?activityState.dailyData[getTodayKey()]||{}:mode==='semaine'?activityState.weeklyData[getWeekKey()]||{}:activityState.monthlyData[getMonthKey()]||{}).filter(([uid])=>uid!=='1503495713097519355').sort((a,b)=>b[1]-a[1]).slice(0,10);
    const rows=counts.map(([uid,n],i)=>{const rank=(top?page*10:0)+i+1,member=guild?.members.cache.get(uid);return {label:'#'+rank+' '+canvasDisplayName(member,'Ancien membre',guild),value:Number(n).toLocaleString('fr-FR')+' messages',accent:['#d4af37','#c9cedd','#c78c66'][rank-1]||'#807a9c'};});
    const embed=top?buildTopEmbed(page,author,guild,allSorted):buildActifEmbed(mode,guild),components=top?(pages>1?[buildTopRow(page,author,allSorted)]:[]):[buildActifRow(mode,author)];
    return activityCanvasPayload315(embed,components,top?'CLASSEMENT GÉNÉRAL':'MEMBRES LES PLUS ACTIFS',top?'Page '+(page+1)+'/'+pages:mode.toUpperCase(),rows.length?rows:[{label:'Aucune donnée',value:'Pas encore de messages'}]);
}
function buildProfilEmbed(cibleUser, guild) {
    const member = guild?.members.cache.get(cibleUser.id);
    const joinedAt = member?.joinedAt
        ? member.joinedAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
        : 'Inconnue';
    const createdAt = cibleUser.createdAt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    const roles = member?.roles.cache
        .filter(r => r.id !== guild.id)
        .sort((a, b) => b.position - a.position)
        .map(r => `<@&${r.id}>`)
        .slice(0, 5)
        .join(' ') || 'Aucun';

    const nbMessages = activityState.topData.messages[cibleUser.id] ?? 0;

    const guildBirthdays = activityState.getGuildBirthdays(guild.id);
    const birthdayRaw = guildBirthdays[cibleUser.id];
    const moisNoms = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
    let birthdayStr = 'Inconnu';
    if (birthdayRaw) {
        const [j, m] = birthdayRaw.split('/').map(Number);
        birthdayStr = `${j} ${moisNoms[m - 1]}`;
    }

    const userAchs=activityState.rouletteAchievements.get(cibleUser.id)||{};
    const nbTirages=activityState.rouletteStats.get(cibleUser.id)?.tirages||0;
    // Calcul des Succès du serveur
    const badges = [];
    if (cibleUser.id === activityState.EPSYS_ID) badges.push('• 👑 Créatrice du serveur et de Cacabot');
    if (nbTirages >= 500) badges.push('• 🎰 Gambling Addict (500+ tirages)');
    else if (nbTirages >= 100) badges.push('• 🎰 Habitué.e de la Roulette (100+ tirages)');

    const nbAchs = Object.keys(userAchs).length;
    if (nbAchs >= 15) badges.push(`• 🏆 Trophy Hunter (${nbAchs} succès)`);
    else if (nbAchs >= 5) badges.push(`• 🤠 Aventurier.e de la Roulette (${nbAchs} succès)`);

    const mStats = activityState.getMotusStats()[cibleUser.id];
    const nbVictoires = mStats?.victoires ?? 0;
    if (nbVictoires >= 10) badges.push(`• 🟩 Motus Master (${nbVictoires} victoires)`);
    else if (nbVictoires >= 3) badges.push(`• 🟨 Débutant.e du Motus (${nbVictoires} victoires)`);

    const rRebus = activityState.getRebusStats()[cibleUser.id];
    const nbTop1 = rRebus?.victoires ?? 0;
    if (nbTop1 >= 10) badges.push(`• 🥇 Maître du Rébus (10 médailles d'or)`);
    else if (nbTop1 >= 5) badges.push(`• 🥇 Expert.e du Rébus (5 médailles d'or)`);
    else if (nbTop1 >= 3) badges.push(`• 🥇 As du Rébus (3 médailles d'or)`);

    const nbQuotes = activityState.getQuotesData().filter(q => q.authorId === cibleUser.id).length;
    if (nbQuotes >= 5) badges.push(`• 📜 Légende (${nbQuotes} citations)`);
    const penduWins=activityState.getPenduStats()[cibleUser.id]?.victoires||0;
    if(penduWins>=10)badges.push('• ☠️ Maître du Pendu ('+penduWins+' victoires)');else if(penduWins>=3)badges.push('• ☠️ Habitué.e du Pendu ('+penduWins+' victoires)');

    if (nbMessages >= 5000) badges.push('• 🗣️ Monument de Regaïa (5 000+ messages)');
    else if (nbMessages >= 1000) badges.push('• 💬 Membre Bavard.e (1 000+ messages)');
    else if (nbMessages >= 250) badges.push('• 🌱 Jeune membre (250+ messages)');

    return new EmbedBuilder()
        .setColor(0x5865f2)
        .setTitle(member?.displayName ?? cibleUser.username)
        .setThumbnail(serverAvatarURL(cibleUser,{ dynamic: true, size: 256 },guild))
        .addFields(
            { name: '👤 Pseudo', value: `@${cibleUser.username}`, inline: true },
            { name: '💬 Messages envoyés', value: `${nbMessages.toLocaleString('fr-FR')}`, inline: true },
            { name: '\u200b', value: '\u200b', inline: true },
            { name: '📅 Arrivée sur le serveur', value: joinedAt+(member?.joinedTimestamp?' • <t:'+Math.floor(member.joinedTimestamp/1000)+':R>':''), inline: true },
            { name: '🎂 Anniversaire', value: birthdayStr, inline: true },
            { name:'📜 Citations cultes',value:String(nbQuotes),inline:true },
            { name: '\u200b', value: '\u200b', inline: true },
            { name: '🏆 Succès du serveur', value: badges.length > 0 ? badges.join('\n') : '*Aucun succès débloqué pour l\'instant.*', inline: false },
            { name: '🏷️ Rôles', value: roles, inline: false }
        )
        .setFooter({ text: `ID : ${cibleUser.id}` });
}

// =========================
//    HANDLER MESSAGES (!)
// =========================

async function handleActivityMessage(message, response) {
    // !profil
    if (response?.needsProfil) {
        let cible = message.mentions.users.first();
        if (!cible) {
            const args = message.content.trim().split(/\s+/).slice(1).join(" ");
            if (args.length > 0 && activityState.findMemberByName) {
                const result = activityState.findMemberByName(message.guild, args);
                if (result.multiple && activityState.askDisambiguation) {
                    activityState.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                        await fetchServerAvatarURL(user,{},message.guild);
                        await message.reply(personalProfilePayload315(user,message.guild,message.author.id));
                    });
                    return true;
                }
                if (result.found) cible = result.found.user;
            }
        }
        if (!cible) cible = message.author;
        await fetchServerAvatarURL(cible,{},message.guild);
        await message.reply(personalProfilePayload315(cible,message.guild,message.author.id));
        return true;
    }

    // !avatar
    if (response?.needsAvatar) {
        let cible = message.mentions.users.first();
        if (!cible) {
            const args = message.content.trim().split(/\s+/).slice(1).join(" ");
            if (args.length > 0 && activityState.findMemberByName) {
                const result = activityState.findMemberByName(message.guild, args);
                if (result.multiple && activityState.askDisambiguation) {
                    activityState.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                        const embed = new EmbedBuilder().setColor(0x5865f2).setImage(await fetchServerAvatarURL(user,{ dynamic: true, size: 1024 },message.guild));
                        message.reply({ embeds: [embed] });
                    });
                    return true;
                }
                if (result.found) cible = result.found.user;
            }
        }
        if (!cible) cible = message.author;
        const embed = new EmbedBuilder().setColor(0x5865f2).setImage(await fetchServerAvatarURL(cible,{ dynamic: true, size: 1024 },message.guild));
        await message.reply({ embeds: [embed] });
        return true;
    }

    // !actif
    if (response?.needsActif) {
        cleanOldData();
        const authorId = message.author.id;
        await message.reply(rankingPayload315(message.guild,authorId,'jour'));
        return true;
    }

    // !top
    if (response?.needsTop) {
        const allSorted = getSortedTop();
        if (allSorted.length === 0) {
            await message.reply("Pas encore de données !");
            return true;
        }
        const totalPages = Math.ceil(allSorted.length / 10);
        await message.reply(rankingPayload315(message.guild,message.author.id,'top',0,allSorted));
        return true;
    }

    // !setmessages
    if (response?.needsSetMessages) {
        if (message.author.id !== activityState.EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }
        const args = message.content.trim().split(/\s+/);
        const rawCount = args[args.length - 1];
        const count = Number(rawCount);
        const cible = message.mentions.users.first();
        const targetId = cible ? cible.id : args[1];

        if (!targetId || !/^\d+$/.test(rawCount) || !Number.isSafeInteger(count)) {
            await message.reply("Usage : `!setmessages @Membre NombreDeMessages` ou `!setmessages ID NombreDeMessages`");
            return true;
        }

        activityState.topData.messages[targetId] = count;
        activityState.demanderSauvegarde();

        const member = message.guild?.members.cache.get(targetId);
        const nom = member?.displayName ?? targetId;
        await message.reply(`✅ **${nom}** : ${count} messages enregistrés !`);
        return true;
    }

    return false;
}

// =========================
//    HANDLER SLASH (/)
// =========================

async function handleActivitySlash(interaction) {
    const { commandName } = interaction;

    if (commandName === 'profil' || commandName === 'profile') {
        const cibleUser = interaction.options.getUser('membre') ?? interaction.user;
        await fetchServerAvatarURL(cibleUser,{},interaction.guild);
        return interaction.reply(personalProfilePayload315(cibleUser,interaction.guild,interaction.user.id));
    }

    if (commandName === 'top') {
        const allSorted = getSortedTop();
        if (allSorted.length === 0) return interaction.reply({ content: "Pas encore de données !", flags: 64 });
        const totalPages = Math.ceil(allSorted.length / 10);
        return interaction.reply(rankingPayload315(interaction.guild,interaction.user.id,'top',0,allSorted));
    }

    if (commandName === 'actif') {
        cleanOldData();
        return interaction.reply(rankingPayload315(interaction.guild,interaction.user.id,'jour'));
    }

    if (commandName === 'avatar') {
        const cible = interaction.options.getUser('membre') ?? interaction.user;
        const embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle(`Avatar de ${cible.username}`)
            .setImage(await fetchServerAvatarURL(cible,{ dynamic: true, size: 1024 },interaction.guild));
        return interaction.reply({ embeds: [embed] });
    }

    return false;
}

// =========================
//    HANDLER BOUTONS
// =========================

async function handleActivityButton(interaction) {
    // Boutons de navigation du Profil
    if (interaction.isButton() && interaction.customId.startsWith('prof_tab_')) {
        const parts = interaction.customId.split('_');
        const tab = parts[2];
        const cibleId = parts[3];
        const authorId = parts[4];

        if (interaction.user.id !== authorId) {
            return interaction.reply({ content: "Ce profil ne t'est pas destiné 😌", flags: 64 });
        }

        const cibleUser = interaction.guild?.members.cache.get(cibleId)?.user 
                       || await interaction.client.users.fetch(cibleId).catch(() => null);

        if (!cibleUser) return interaction.reply({ content: "Membre introuvable !", flags: 64 });

        await fetchServerAvatarURL(cibleUser,{},interaction.guild);
        const embed = (tab === 'back') 
            ? buildProfilEmbed(cibleUser, interaction.guild) 
            : buildProfilSubEmbed(cibleUser, interaction.guild, tab);

        const row = buildProfilRow(cibleId, authorId, tab === 'back' ? 'profil' : tab);
        if(tab==='back')await interaction.update({...personalProfilePayload315(cibleUser,interaction.guild,authorId),attachments:[]});
        else await interaction.update({embeds:[embed],components:[row],attachments:[]});
        return true;
    }

    // Boutons Actif
    if (interaction.isButton() && (interaction.customId.startsWith('actif_jour_') || interaction.customId.startsWith('actif_semaine_') || interaction.customId.startsWith('actif_mois_'))) {
        const parts = interaction.customId.split('_');
        const periode = parts[1];
        const authorId = parts[2];

        if (interaction.user.id !== authorId) {
            return interaction.reply({ content: "Ce bouton ne t'est pas destiné !", flags: 64 });
        }

        return interaction.update({...rankingPayload315(interaction.guild,authorId,periode),attachments:[]});
    }

    // Boutons Top (Navigation & Téléportation "Mon rang")
    if (interaction.isButton() && (interaction.customId.startsWith('top_prev_') || interaction.customId.startsWith('top_next_') || interaction.customId.startsWith('top_myrank_'))) {
        const parts = interaction.customId.split('_');
        const action = parts[1];
        const authorId = parts[2];
        const pageArg = parseInt(parts[3], 10) || 0;

        if (interaction.user.id !== authorId) {
            return interaction.reply({ content: "Ce bouton ne t'est pas destiné !", flags: 64 });
        }

        let targetPage = pageArg;
        if (action === 'next') targetPage = pageArg + 1;
        else if (action === 'prev') targetPage = pageArg - 1;
        else if (action === 'myrank') targetPage = pageArg;

        const allSorted = getSortedTop();
        return interaction.update({...rankingPayload315(interaction.guild,authorId,'top',targetPage,allSorted),attachments:[]});
    }

    return false;
}

module.exports = {
    initActivityState,
    handleActivityMessage,
    handleActivitySlash,
    handleActivityButton,
    cleanOldData,
    getTodayKey,
    getWeekKey,
    getMonthKey
};