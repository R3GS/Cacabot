/**
 * Module Surveillance & Watchers pour Cacabot
 * Live Twitch Epsys, Surveillance Vocale, Conversion Instagram/TikTok, Sentinelles
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');

const TWITCH_CHANNEL_ID = '862253918583390238';
const TWITCH_ROLE_ID = '862058765674741760';
const TWITCH_USER = 'epsys_';
const EPSYS_ID = '436218312574107658';

let twitchLiveEnCours = false;
let twitchCheckRunning = false;
const vocalMessages = new Map();
const dernierMessageParUtilisateur = new Map();

const REPOST_WATCH_USER = '1070742213635625050';
const REPOST_WATCH_CHANNEL = '1230637295649034240';

const VOICE_WATCH_CONFIGS = [
    {
        guildId: '1515767395036172469',
        textChannelId: '1515767396407705762',
        vocalIds: [
            '1515767396407705763',
            '1515768236443173105',
            '1515768324892655720'
        ]
    },
    {
        guildId: '720057528351850547',
        textChannelId: '720080025130369115',
        vocalIds: [
            '720057528867618910',
            '1465882952251736165',
            '1514586546014261278',
            '1542345188385619988'
        ]
    }
];

// =========================
//    SURVEILLANCE TWITCH
// =========================

async function buildTwitchLivePayload() {
    const liveUrl = `https://twitch.tv/${TWITCH_USER}`;
    const previewUrl = `https://static-cdn.jtvnw.net/previews-ttv/live_user_${TWITCH_USER}-1280x720.jpg?t=${Date.now()}`;

    const [titreRaw, jeuRaw, avatarRaw] = await Promise.all([
        fetch(`https://decapi.me/twitch/title/${TWITCH_USER}`, { signal: AbortSignal.timeout(10000) }).then(r => r.text()).catch(() => 'Live Twitch !'),
        fetch(`https://decapi.me/twitch/game/${TWITCH_USER}`, { signal: AbortSignal.timeout(10000) }).then(r => r.text()).catch(() => 'Just Chatting'),
        fetch(`https://decapi.me/twitch/avatar/${TWITCH_USER}`, { signal: AbortSignal.timeout(10000) }).then(r => r.text()).catch(() => null)
    ]);

    const titre = titreRaw.trim() || 'En direct sur Twitch !';
    const jeu = jeuRaw.trim() || 'Just Chatting';
    const avatar = (avatarRaw && avatarRaw.startsWith('http')) ? avatarRaw.trim() : null;

    const embed = new EmbedBuilder()
        .setColor(0x9146ff)
        .setAuthor({ name: `En direct sur Twitch !`, url: liveUrl })
        .setTitle(titre)
        .setURL(liveUrl)
        .addFields(
            { name: '🎮 Jeu / Catégorie', value: `\`${jeu}\``, inline: true },
            { name: '📺 Chaîne', value: `[twitch.tv/${TWITCH_USER}](${liveUrl})`, inline: true }
        )
        .setImage(previewUrl)
        .setFooter({ text: '🔴 Live Twitch • Notification automatique' })
        .setTimestamp();

    if (avatar) embed.setThumbnail(avatar);

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel('▶️ Rejoindre le stream').setStyle(ButtonStyle.Link).setURL(liveUrl)
    );

    return {
        content: `📢 Hey <@&${TWITCH_ROLE_ID}> !\n**Epsys** vient de lancer un live !`,
        embeds: [embed],
        components: [row]
    };
}

async function verifierTwitchLive(client) {
    if (twitchCheckRunning) return;
    twitchCheckRunning = true;
    try {
        const res = await fetch(`https://decapi.me/twitch/uptime/${TWITCH_USER}`, { signal: AbortSignal.timeout(10000) }).catch(() => null);
        if (!res || !res.ok) return;

        const resUptime = (await res.text()).trim();
        if (!resUptime || resUptime.startsWith('<') || resUptime.toLowerCase().includes('error')) return;

        const estHorsLigne = resUptime.toLowerCase().includes('offline') || resUptime.toLowerCase().includes('not found');
        const aDureeValide = /\b(second|minute|hour|day)s?\b/i.test(resUptime);
        const estEnLigne = !estHorsLigne && aDureeValide;

        if (estEnLigne && !twitchLiveEnCours) {
            const channel = client.channels.cache.get(TWITCH_CHANNEL_ID) || await client.channels.fetch(TWITCH_CHANNEL_ID).catch(() => null);
            if (!channel) return;

            const payload = await buildTwitchLivePayload();
            // Reconcile recent announcements on restart before pinging again.
            const recent = await channel.messages.fetch({ limit: 50 });
            const units = { second: 1, minute: 60, hour: 3600, day: 86400 };
            const elapsed = [...resUptime.matchAll(/(\d+)\s*(second|minute|hour|day)s?/gi)].reduce((n,m)=>n+Number(m[1])*units[m[2].toLowerCase()],0);
            const startedAt = Date.now() - elapsed * 1000;
            const exists = elapsed > 0 && recent.some(m => m.author.id === client.user.id && m.embeds.some(e => e.url === `https://twitch.tv/${TWITCH_USER}` && e.footer?.text === '🔴 Live Twitch • Notification automatique') && m.createdTimestamp >= startedAt - 30000);
            if (!exists) await channel.send({ ...payload, allowedMentions: { roles: [TWITCH_ROLE_ID], parse: [] } });
            twitchLiveEnCours = true;
            console.log(`[Twitch] Vrai live détecté pour ${TWITCH_USER} (${resUptime}) !`);
        } else if (estHorsLigne && twitchLiveEnCours) {
            twitchLiveEnCours = false;
        }
    } catch (e) { console.warn('[Twitch] Vérification :', e.message); }
    finally { twitchCheckRunning = false; }
}

// =========================
//    SENTINELLES MESSAGES
// =========================

const PLATEFORMES_REPOST = [
    {
        motif: /https?:\/\/(?:www\.)?instagram\.com\/(?:reel|p)\/[^\s<>()]+/gi,
        annonce: "a reposté cette publication Instagram !\n-# *(je change juste le lien pour que tout le monde y ait accès)*",
        convertir: url => url.replace(/instagram\.com/i, 'kkinstagram.com')
    },
    {
        motif: /https?:\/\/(?:vm\.|vt\.|www\.|m\.)?tiktok\.com\/[^\s<>()]+/gi,
        annonce: "a reposté ce TikTok !\n-# *(je change juste le lien pour que tout le monde y ait accès)*",
        convertir: url => url.replace(/tiktok\.com/i, 'kkclip.com')
    },
    {
        motif: /https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/[a-zA-Z0-9_]+\/status\/[0-9]+[^\s<>()]*/gi,
        annonce: "a partagé un tweet !\n-# *(lien converti pour l'affichage vidéo et médias)*",
        convertir: url => url.replace(/^https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)/i, 'https://fxtwitter.com')
    }
];

async function handleWatcherMessage(message) {
    // 1. Notification Shorts/TikTok Gappy
    if (message.channel.id === '1460051840015269908' && message.author.id === '1525026449768321098') {
        await message.channel.send(`<@&1504492103194120273>`);
    }

    // 2. Nettoyage de double pub Twitch Shin dans #Promo
    if (message.author.id === REPOST_WATCH_USER && message.channel.id === REPOST_WATCH_CHANNEL) {
        if (message.content.includes('https://www.twitch.tv/belrose_shin')) {
            const cle = `${message.channel.id}-${message.author.id}`;
            const precedent = dernierMessageParUtilisateur.get(cle);
            if (precedent) await precedent.delete().catch(() => {});
            dernierMessageParUtilisateur.set(cle, message);
        }
    }

    // Conserver le message original : ses pièces jointes, réponses et texte
    // ne peuvent pas être transférés fidèlement par un repost.
    const conversions = new Map();
    for (const { motif, convertir } of PLATEFORMES_REPOST) {
        for (const url of message.content.match(motif) || []) conversions.set(url, convertir(url));
    }
    for (const url of message.content.match(/https?:\/\/(?:www\.)?reddit\.com\/r\/[^\s<>()]+/gi) || []) {
        conversions.set(url, url.replace(/reddit\.com/i, 'rxddit.com'));
    }
    if (conversions.size) {
        for (const [original, converted] of conversions) {
            if (converted.length > 2000) continue;
            const payload = { content: converted, allowedMentions: { parse: [], repliedUser: false } };
            if (original.length <= 512) {
                payload.components = [new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setLabel('Lien original').setStyle(ButtonStyle.Link).setURL(original)
                )];
            }
            await message.reply(payload);
        }
        return true;
    }

    // 7. Commande !streamtest (Epsys-only)
    if (message.content.trim().toLowerCase() === '!streamtest') {
        if (message.author.id !== EPSYS_ID) return true;
        try {
            const payload = await buildTwitchLivePayload();
            await message.reply({ ...payload, allowedMentions: { repliedUser: false, parse: [] } });
            await message.react('🟣').catch(() => {});
        } catch (err) {
            await message.reply(`❌ Erreur lors du test : \`${err.message}\``);
        }
        return true;
    }

    return false;
}

// =========================
//    SURVEILLANCE VOCALE
// =========================

async function handleVoiceStateUpdate(oldState, newState) {
    const config = VOICE_WATCH_CONFIGS.find(c => c.guildId === newState.guild.id);
    if (!config) return;
    const { guildId: GUILD_ID, textChannelId: TEXT_CHANNEL_ID, vocalIds: VOCAL_IDS } = config;

    const textChannel = newState.guild.channels.cache.get(TEXT_CHANNEL_ID);
    if (!textChannel) return;

    const supprimerAncien = async () => {
        const ancien = vocalMessages.get(GUILD_ID);
        if (!ancien) return;
        ancien.timeouts.forEach(t => clearTimeout(t));
        await ancien.message.delete().catch(() => {});
        vocalMessages.delete(GUILD_ID);
    };

    // Quelqu'un quitte le vocal surveillé
    if (
        oldState.channelId && VOCAL_IDS.includes(oldState.channelId) &&
        oldState.channelId !== newState.channelId
    ) {
        const ancien = vocalMessages.get(GUILD_ID);
        if (ancien?.memberId === newState.member?.id) {
            await supprimerAncien();
        }
    }

    // Quelqu'un rejoint un vocal surveillé
    if (!newState.channelId || !VOCAL_IDS.includes(newState.channelId)) return;
    if (oldState.channelId === newState.channelId) return;

    const channel = newState.channel;
    if (!channel) return;
    if (channel.members.size >= 2) {
        if (vocalMessages.get(GUILD_ID)?.channelId === channel.id) await supprimerAncien();
        return;
    }

    const memberNom = newState.member?.displayName ?? newState.member?.user.username ?? 'Quelqu\'un';
    const memberId = newState.member?.id;
    const channelName = channel.name;

    await supprimerAncien();

    const msg = await textChannel.send({ content: `**${memberNom}** a rejoint **${channelName}** ! On se fait un ptit voc ? 👀`, allowedMentions: { parse: [] } });

    const t1 = setTimeout(async () => {
        await newState.guild.members.fetch(memberId).catch(() => {});
        const member = newState.guild.members.cache.get(memberId);
        if (member?.voice.channelId !== channel.id || channel.members.size !== 1) return;
        await msg.edit(`**${memberNom}** attend depuis **30 minutes** en vocal... Quelqu'un ? 👀`).catch(() => {});
    }, 30 * 60 * 1000);

    const t2 = setTimeout(async () => {
        const member = newState.guild.members.cache.get(memberId);
        if (member?.voice.channelId !== channel.id || channel.members.size !== 1) return;
        await msg.edit(`**${memberNom}** attend depuis **1 heure** en vocal... C'est long quand même. 👀`).catch(() => {});
    }, 60 * 60 * 1000);

    const t3 = setTimeout(async () => {
        const member = newState.guild.members.cache.get(memberId);
        if (member?.voice.channelId !== channel.id || channel.members.size !== 1) return;
        await msg.edit(`**${memberNom}** attend depuis **2 heures** en vocal. Y a vraiment personne là ? 👀`).catch(() => {});
    }, 120 * 60 * 1000);

    vocalMessages.set(GUILD_ID, { message: msg, memberId, channelName, channelId: channel.id, timeouts: [t1, t2, t3] });
}

module.exports = {
    verifierTwitchLive,
    buildTwitchLivePayload,
    handleWatcherMessage,
    handleVoiceStateUpdate
};