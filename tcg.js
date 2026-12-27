const {serverAvatarURL,fetchServerAvatarURL,canvasDisplayName}=require('./avatars.js');
const {closeButton: qolCloseButton,closeRow: qolCloseRow,closePersonalMenu,sendPersonalMenu}=require('./qol.js');
// ==========================================
//   MODULE REGADEX (TCG) — CACABOT (REGAÏA)
// ==========================================

const fs = require('fs');
const path = require('path');
const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    UserSelectMenuBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ChannelType,
    AttachmentBuilder,
    MessageFlags
} = require('discord.js');
const { createCanvas, loadImage } = require('canvas');
const P315 = require('./regadex315.js');
const secretPantheon = require('./secret-pantheon.js');
const {MAX_FESTIVE_BOOSTERS,festiveStock,createFestiveScheduler}=require('./festive-boosters.js');
const verifierBoostersFestifsTcg = createFestiveScheduler({getData:getStoreData,getUser:getOrCreateTcgUser,save:()=>tcgBridge.saveAll()});

// ==========================================
//   CONSTANTES & CONFIGURATION
// ==========================================

const GUILD_ID = '720057528351850547';
const EPSYS_ID = '436218312574107658';
const TCG_ROLE_ID = '1572007430152261672'; // Collectionneur.euse
const TCG_CHANNEL_ID = '1572007962199851059'; // Salon TCG
const TCG_TRADE_CHANNEL_ID = '1586824289795969246'; // Salon dédié à !trade
const ROLE_CHANNEL_ID = '1559082682313474059'; // Salon choix des rôles
const TCG_TEST_CHANNEL_ID = '1480756332373213275'; // Crash-test & Alertes intégrité
const TCG_TRADE_LOG_CHANNEL_ID = '1572168354435964928'; // Salon privé Epsys
const TCG_PANTHEON_CHANNEL_ID = '1572421633937768519'; // Panthéon RegaDex
const SHITPOST_CHANNEL_ID = '720079691041472572'; // Salon shitpost autorisé pour !flex
const AFK_VOCAL_CHANNEL_ID = '1542345102930874449';

// ==========================================
//   [SET 2] CONFIGURATION MULTI-SETS REGADEX
//   Les deux sets publics sont inclus dans le marché RegaDex.
// ==========================================
const DEFAULT_SET_NUMBER = 2; // Les vues à Set unique ouvrent par défaut le Set le plus récent.
const SETS_CONFIG = {
    1: {
        number: 1,
        name: 'Set 1 - Vestiges Regaïens',
        shortName: 'Set 1',
        emoji: '🖥️',
        folderName: 'Set 1',
        expectedClassic: 96,
        expectedNegative: 13,
        expectedSecret: 0,
        totalExpected: 109,
        enabled: true,
        public: true
    },
    2: {
        number: 2,
        name: 'Set 2 - Terreurs Obscures',
        shortName: 'Set 2',
        emoji: '💀',
        folderName: 'Set 2',
        expectedClassic: 192,
        expectedNegative: 16,
        expectedSecret: 3,
        totalExpected: 211,
        enabled: true,
        public: true
    }
};

const SET1_NAME = SETS_CONFIG[1].name;
const BOOSTER_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6h
const HALF_COOLDOWN_MS = 3 * 60 * 60 * 1000; // 3h
const MAX_FREE_BOOSTERS = 2;
const MAX_FREE_RESERVE_LEVEL = 2;

function getFreeReserveLevel(u) {
    return Math.min(
        MAX_FREE_RESERVE_LEVEL,
        Math.max(0, Math.floor(Number(u?.freeReserveLevel) || 0))
    );
}

function getMaxFreeBoosters(u) {
    return MAX_FREE_BOOSTERS + getFreeReserveLevel(u);
}
const MAX_WEEKLY_BOOSTERS = 2; // Plafond de boosters du vendredi 8h
const MAX_COMMUNITY_BOOSTERS = 2; // Plafond de boosters communautaires
const COMMUNITY_QUEST_POINTS=100, COMMUNITY_QUEST_GEMS=50;
const MAX_WISHLIST = 5;
const COMPLETION_MILESTONES = [
    { pct: 25, reward: 25 },
    { pct: 50, reward: 50 },
    { pct: 75, reward: 75 },
    { pct: 100, reward: 150 }
];
const BOOSTER_GIF_DELAY_MS = 3500; // Durée cible du GIF depuis sa publication
const CARD_3_AUTO_RECAP_MS = 10 * 1000; // 10 secondes sur la carte 3 avant récap auto
const TRADE_INACTIVITY_MS = 24 * 60 * 60 * 1000; // 24h
const GOD_PACK_BASE_CHANCE = 0.001; // 0,1% de base
const GOD_PACK_BOOST_MULT = 10; // x10 pendant 5 jours (0,1% -> 1%)
const GOD_PACK_BOOST_DURATION_MS = 5 * 24 * 60 * 60 * 1000;
const EPSYS_FULL_ART_CARD_ID = '1-84';


const COMMUNITY_QUEST_POOL = [
    { type: 'open_boosters', target: 150, label: 'Ouvrir **150 boosters** au total' },
    { type: 'pull_rare', target: 100, label: 'Obtenir **100 cartes Rares**' },
    { type: 'pull_epic', target: 50, label: 'Obtenir **50 cartes Épiques**' },
    { type: 'pull_legendary', target: 25, label: 'Obtenir **25 cartes Légendaires**' },
    { type: 'pull_fullart', target: 10, label: 'Obtenir **10 cartes Full Art**' },
    { type: 'trades', target: 20, label: 'Effectuer **20 échanges** de cartes' },
    { type: 'recycle', target: 150, label: 'Recycler **150 doublons**' },
    { type: 'pull_holo', target: 75, label: 'Obtenir **75 cartes holographiques**' },
    { type: 'market_buy', target: 30, label: 'Acheter **30 cartes** au marché' }
];

const POINTS_PER_BOOSTER = 8;

const FIRST_DISCOVERY_POINTS_BY_RARITY = {
    'Commune': 1,
    'Rare': 3,
    'Épique': 5,
    'Légendaire': 10,
    'Full Art': 20,
    'Négative': 30,
    'Secrète': 300
};

const FIRST_DISCOVERY_BONUS_ENABLED = true;
const firstDiscoveryLocks = new Map();

async function acquireFirstDiscoveryLocks(cardIds) {
    const releases = [];
    for (const cardId of [...new Set(cardIds)].sort()) {
        const previous = firstDiscoveryLocks.get(cardId) || Promise.resolve();
        let unlock;
        const current = new Promise(resolve => { unlock = resolve; });
        firstDiscoveryLocks.set(cardId, current);
        await previous;
        releases.push(() => {
            unlock();
            if (firstDiscoveryLocks.get(cardId) === current) firstDiscoveryLocks.delete(cardId);
        });
    }
    return () => releases.reverse().forEach(release => release());
}

function initializeFirstDiscoveryRegistry() {
    const data = getStoreData();
    if (data.firstDiscoveryRegistryInitialized) return;
    const registry = data.firstDiscoveryRegistry;
    for (const [userId, user] of Object.entries(data.users || {})) {
        if (isSandboxId(userId)) continue;
        for (const [cardId, quantity] of Object.entries(user?.cards || {})) {
            if (Number(quantity) > 0 && cardById.has(cardId) && !registry[cardId]) {
                registry[cardId] = { preExisting: true, timestamp: Date.now() };
            }
        }
    }
    data.firstDiscoveryRegistryInitialized = true;
    tcgBridge.demanderSauvegarde();
}

async function claimFirstDiscovery(userId, card) {
    if (!FIRST_DISCOVERY_BONUS_ENABLED || isSandboxId(userId) || !card || card.isPerso) return 0;
    initializeFirstDiscoveryRegistry();
    const release = await acquireFirstDiscoveryLocks([card.id]);
    try {
        const data = getStoreData();
        if (data.firstDiscoveryRegistry[card.id]) return 0;
        const points = getFirstDiscoveryBonus(card);
        data.firstDiscoveryRegistry[card.id] = { userId, timestamp: Date.now() };
        if (points > 0) {
            const u = getOrCreateTcgUser(userId);
            P315.credit(u, points);
        }
        tcgBridge.demanderSauvegarde();
        return points;
    } finally {
        release();
    }
}

function getFirstDiscoveryBonus(card) {
    if (!FIRST_DISCOVERY_BONUS_ENABLED || !card || card.isPerso) return 0;
    return FIRST_DISCOVERY_POINTS_BY_RARITY[card.rarity] ?? 0;
}

const POINTS_PER_TRADE = 5;
const MESSAGES_PER_POINT = 10;
const VOCAL_MINUTES_PER_POINT = 10;

function isSetPublic(setNumber) {
    return Boolean(SETS_CONFIG[Number(setNumber)]?.public);
}

function getActiveSets() {
    return Object.values(SETS_CONFIG).filter(s => s.enabled);
}

function getPublicSets() {
    return Object.values(SETS_CONFIG).filter(s => s.enabled && s.public);
}

function getPlayableSets(includePrivate = false) {
    return includePrivate ? getActiveSets() : getPublicSets();
}

function isSetAccessible(setNumber, includePrivate = false) {
    const cfg = SETS_CONFIG[Number(setNumber)];
    return Boolean(cfg?.enabled && (includePrivate || cfg.public));
}

function getSetConfig(setNumber = DEFAULT_SET_NUMBER) {
    return SETS_CONFIG[Number(setNumber)] || SETS_CONFIG[DEFAULT_SET_NUMBER];
}

function getSetCatalog(setNumber = null, includePrivate = false) {
    if (!setNumber) {
        return cardCatalog.filter(c => isSetAccessible(c.setNumber || DEFAULT_SET_NUMBER, includePrivate));
    }
    if (!isSetAccessible(setNumber, includePrivate)) return [];
    return cardCatalog.filter(c => (c.setNumber || 1) === Number(setNumber));
}

function getSetCardsCount(setNumber = DEFAULT_SET_NUMBER) {
    return getSetCatalog(setNumber).length;
}

const PULL_BOOST_ROLE_KEY = 'ROLE_TCG';
const PULL_BOOST_GUARANTEED = 'GUARANTEED';
const PULL_BOOST_TRIPLE = 'GUARANTEED_X3';
const PULL_BOOST_ONCE = 'GUARANTEED_NEXT_BOOSTER';
const PULL_MULTIPLIERS = [1, 2, 3, 5, 10, 20, 50, 100, PULL_BOOST_GUARANTEED, PULL_BOOST_ONCE, PULL_BOOST_TRIPLE];
const PUNITION_RARITIES = [
    { code: 'E', rarity: 'Épique', emoji: '🟣' },
    { code: 'L', rarity: 'Légendaire', emoji: '🟡' },
    { code: 'F', rarity: 'Full Art', emoji: '🌈' },
    { code: 'N', rarity: 'Négative', emoji: '🕳️' }
];
const PUNITION_LEVELS = [1, 0.5, 0.2, 0.1, 0];

const STORE_PRICES = {
    focus: 25,
    secondChance: 25,
    halfCooldown: 35,
    holoTransform: 50,
    luckyBooster: 75,
    booster: 100,
    godPackBoost: 200,
    fiveCardBooster: 175,
    negativeTransform: 650,
    freeReserve1: 500,
    freeReserve2: 750
};

const CREDITS_LINKS = {
    texturelabs: 'https://texturelabs.org/',
    vectorstock: 'https://www.vectorstock.com/',
    magnific: 'https://magnific.ai/',
    pngimg: 'https://pngimg.com/',
    metalforge: 'https://metalforge.xyz/'
};

const RARITY_LIST = ['Commune', 'Rare', 'Épique', 'Légendaire', 'Full Art', 'Négative', 'Secrète'];
const RARITY_ORDER = {
    'Commune': 0,
    'Rare': 1,
    'Épique': 2,
    'Légendaire': 3,
    'Full Art': 4,
    'Négative': 5,
    'Secrète': 6,
    'Personnalisée': 7
};
// Six raretés de base = 100 ; la Secrète garde son poids supplémentaire
// de 0,03 uniquement dans un Set qui en contient. Le tirage normalise le pool.
const RARITY_WEIGHTS = {
    'Commune': 53,
    'Rare': 26.75,
    'Épique': 14,
    'Légendaire': 5.5,
    'Full Art': 0.6,
    'Négative': 0.15,
    'Secrète': 0.03
};

const FOCUS_RARITY_WEIGHTS = {
    'Commune': 52.36,
    'Rare': 30.24,
    'Épique': 10,
    'Légendaire': 5.5,
    'Full Art': 1.5,
    'Négative': 0.4,
    'Secrète': 0.08
};

const FOCUS_CATEGORY_WEIGHTS = {
    selected: 60,
    other: 20
};

const FOCUS_CHARGES_PER_PURCHASE = 2;
const RARITY_META = {
    'Commune': { color: 0xe6d5b8, hex: '#E6D5B8', glow: 'rgba(230, 213, 184, 0.55)', emoji: '⚪' },
    'Rare': { color: 0x009dff, hex: '#009DFF', glow: 'rgba(0, 157, 255, 0.55)', emoji: '🔵' },
    'Épique': { color: 0x9b59b6, hex: '#A855F7', glow: 'rgba(168, 85, 247, 0.55)', emoji: '🟣' },
    'Légendaire': { color: 0xf1c40f, hex: '#F1C40F', glow: 'rgba(241, 196, 15, 0.55)', emoji: '🟡' },
    'Full Art': { color: 0xffffff, hex: '#FFFFFF', glow: 'rgba(255, 255, 255, 0.55)', emoji: '🌈' },
    'Négative': { color: 0x2ecc71, hex: '#2ECC71', glow: 'rgba(46, 204, 113, 0.55)', emoji: '🕳️' },
    'Secrète': { color: 0xb000ff, hex: '#B000FF', glow: 'rgba(176, 0, 255, 0.70)', emoji: '🔮' },
    'Personnalisée': { color: 0xff6b9d, hex: '#FF6B9D', glow: 'rgba(255, 107, 157, 0.65)', emoji: '🌟' }
};

const CATEGORIES = ['Items', 'Personnages', 'Références'];
const BINDER_RARITY_CODES = {
    all: null,
    C: 'Commune',
    R: 'Rare',
    E: 'Épique',
    L: 'Légendaire',
    F: 'Full Art',
    N: 'Négative',
    S: 'Secrète'
};
const BINDER_RARITY_ORDER = ['all', 'C', 'R', 'E', 'L', 'F', 'N', 'S'];
const BINDER_RARITY_BTN = {
    all: { label: 'Rareté : OFF', emoji: '💎', style: ButtonStyle.Secondary },
    C: { label: 'Communes', emoji: '⚪', style: ButtonStyle.Primary },
    R: { label: 'Rares', emoji: '🔵', style: ButtonStyle.Primary },
    E: { label: 'Épiques', emoji: '🟣', style: ButtonStyle.Primary },
    L: { label: 'Légendaires', emoji: '🟡', style: ButtonStyle.Primary },
    F: { label: 'Full Art', emoji: '🌈', style: ButtonStyle.Primary },
    N: { label: 'Négatives', emoji: '🕳️', style: ButtonStyle.Primary },
    S: { label: 'Secrètes', emoji: '🔮', style: ButtonStyle.Primary }
};

// ==========================================
//   HELPERS SILENCIEUX (ZERO NOTIFS / PUSH)
// ==========================================

function withSilent(payload) {
    const obj = typeof payload === 'string' ? { content: payload } : { ...payload };
    if (obj.ephemeral || (Array.isArray(obj.flags) && obj.flags.includes(MessageFlags.Ephemeral))) {
        return obj;
    }
    const flags = Array.isArray(obj.flags)
        ? [...obj.flags]
        : (obj.flags ? [obj.flags] : []);
    if (!flags.includes(MessageFlags.SuppressNotifications)) {
        flags.push(MessageFlags.SuppressNotifications);
    }
    obj.flags = flags;
    if (!obj.allowedMentions) {
        obj.allowedMentions = { repliedUser: false };
    }
    return obj;
}

async function replySilent(target, payload) {
    const data = withSilent(payload);
    if (target.isRepliable?.()) {
        if (target.deferred || target.replied) {
            return target.followUp(data);
        }
        return target.reply(data);
    }
    return target.reply(data);
}

async function replyTempSilent(message, payload, delayMs = 8000, deleteTriggerMessage = false) {
    const sent = await replySilent(message, payload).catch(() => null);
    if (sent && typeof sent.delete === 'function') {
        const timer = setTimeout(() => {
            sent.delete().catch(() => {});
            if (deleteTriggerMessage) message.delete().catch(() => {});
        }, delayMs);
        timer.unref?.();
    }
    return sent;
}

async function sendSilent(channel, payload) {
    return channel.send(withSilent(payload));
}

async function deferReplySilent(interaction) {
    return interaction.deferReply({ flags: [MessageFlags.SuppressNotifications] });
}

const PANEL_AUTO_DELETE_MS = 20 * 60 * 1000; // 20 minutes d'inactivité
const panelAutoDeleteTimers = new Map(); // messageId -> Timeout

function cancelPanelAutoDelete(messageId) {
    if (!messageId) return;
    const t = panelAutoDeleteTimers.get(messageId);
    if (t) {
        clearTimeout(t);
        panelAutoDeleteTimers.delete(messageId);
    }
}

function schedulePanelAutoDelete(msg, triggerMessage = null) {
    if (!msg?.id || msg.flags?.has?.(MessageFlags.Ephemeral)) return msg;
    if (boosterSessions.has(msg.id)) return msg;
    cancelPanelAutoDelete(msg.id);
    const timer = setTimeout(async () => {
        panelAutoDeleteTimers.delete(msg.id);
        if (boosterSessions.has(msg.id)) return;
        const refId = triggerMessage?.id || msg.reference?.messageId;
        try {
            if (refId && msg.channel) {
                const trig = triggerMessage || await msg.channel.messages.fetch(refId).catch(() => null);
                if (trig && !trig.author?.bot) {
                    await trig.delete().catch(() => {});
                }
            }
            await msg.delete().catch(() => {});
        } catch (err) {
            console.warn('[TCG] Nettoyage automatique du panneau échoué :', msg.id, err);
        }
    }, PANEL_AUTO_DELETE_MS);
    timer.unref?.();
    panelAutoDeleteTimers.set(msg.id, timer);
    return msg;
}

async function replyPanelSilent(target, payload, ownerId = null) {
    if (isSandboxId(ownerId)) {
        return replySilent(target, payload);
    }
    const data = withSilent(payload);
    let sent = null;
    if (target.isRepliable?.()) {
        if (target.deferred || target.replied) {
            sent = await target.followUp(data);
        } else {
            await target.reply(data);
            sent = await target.fetchReply();
        }
        schedulePanelAutoDelete(sent);
        return sent;
    }
    sent = await target.reply(data);
    schedulePanelAutoDelete(sent, target);
    return sent;
}

// ==========================================
//   BRIDGE AVEC INDEX.JS
// ==========================================

let tcgBridge = {
    client: null,
    getTcgData: () => ({}),
    demanderSauvegarde: () => {},
    saveAll: async () => {},
    findMemberByName: () => ({ found: null, multiple: false, candidates: [] }),
    askDisambiguation: () => {},
    estModo: () => false,
    trackBattlePassProgress: () => {},
    declencherHappyHourRoulette: () => {}
};

function initTcgState(bridge) {
    tcgBridge = { ...tcgBridge, ...bridge };
}

const MARKET_STOCK_LIMIT = 10;
const MARKET_STOCK_VERSION = 2;

function getStoreData() {
    const data = tcgBridge.getTcgData();
    if (!data.users) data.users = {};
    if (!data.notifs) data.notifs = {};
    if (!data.activeTrades) data.activeTrades = {};
    if (!data.market || typeof data.market !== 'object') data.market = { cards: {}, showcase: null, gems: {} };
    if (!data.market.cards || typeof data.market.cards !== 'object') data.market.cards = {};
    if (!data.market.gems || typeof data.market.gems !== 'object') data.market.gems = {};
    if ((Number(data.market.stockVersion) || 0) < MARKET_STOCK_VERSION) {
        // Migration des anciens stocks sur 5 : on conserve le nombre déjà vendu, ainsi que les ruptures en cours.
        for (const entry of Object.values(data.market.cards)) {
            if (!entry || typeof entry !== 'object') continue;
            const previousStock = Number(entry.stock);
            if (Number.isFinite(previousStock) && previousStock > 0) {
                entry.stock = Math.min(MARKET_STOCK_LIMIT, previousStock + 5);
            }
        }
        data.market.stockVersion = MARKET_STOCK_VERSION;
        tcgBridge.demanderSauvegarde?.();
    }
    if (!data.pullBoosts) data.pullBoosts = {};
    if (!data.pullPunishments) data.pullPunishments = {};
    if (!data.firstDiscoveryRegistry || typeof data.firstDiscoveryRegistry !== 'object' || Array.isArray(data.firstDiscoveryRegistry)) data.firstDiscoveryRegistry = {};
    if (typeof data.lastWeeklyBoosterKey !== 'string') data.lastWeeklyBoosterKey = '';
    if (!data.communityQuest) data.communityQuest = null;
    if (!Array.isArray(data.recentOpenings)) data.recentOpenings = [];
    return data;
}

const MARKET_BASE_PRICES = { 'Commune': 10, 'Rare': 20, 'Épique': 30, 'Légendaire': 40, 'Full Art': 150, 'Négative': 300 };
const MARKET_RECYCLE_GEMS = { 'Commune': 1, 'Rare': 3, 'Épique': 5, 'Légendaire': 10, 'Full Art': 30, 'Négative': 100, 'Secrète': 750 };
function getHoloAdjustedValue(card, values) {
    const base = values[card.rarity] || 0;
    if (!card.isHolo || !base) return base;
    if(values===MARKET_BASE_PRICES&&card.rarity==='Légendaire')return base+10;
    const rarities = Object.keys(values);
    const next = values[rarities[rarities.indexOf(card.rarity) + 1]];
    // Sans rareté supérieure tarifée, conserver la valeur normale.
    return Number.isFinite(next) ? Math.round((base + next) / 2) : base;
}
function getCardRecycleValue(card) {
    return getHoloAdjustedValue(card, MARKET_RECYCLE_GEMS);
}
const MARKET_PAGE_SIZE = 10; // Dix cartes classiques visibles, en plus des cinq offres de vitrine.
const MARKET_SELECTION_SIZE = MARKET_PAGE_SIZE + 5;
const MARKET_RARITIES = ['Toutes', 'Commune', 'Rare', 'Épique', 'Légendaire', 'Full Art', 'Négative'];
const MARKET_RARITY_ORDER = ['Commune', 'Rare', 'Épique', 'Légendaire', 'Full Art', 'Négative'];
const MARKET_CLASSIC_QUOTAS = { 'Commune': 2, 'Rare': 2, 'Épique': 2, 'Légendaire': 2, 'Full Art': 1, 'Négative': 1 };
const MARKET_SET_CHOICES = [{ label: 'Set 1 • Vestiges Regaïens', value: '1' }, { label: 'Set 2 • Terreurs Obscures', value: '2' }];

function parisDateKey(date = new Date()) {
    return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
function marketRestockAt(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).formatToParts(date);
    const year = Number(parts.find(p => p.type === 'year')?.value);
    const month = Number(parts.find(p => p.type === 'month')?.value);
    const targetUtc = Date.UTC(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
    const parisAtTarget = new Date(new Date(targetUtc).toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return targetUtc - (parisAtTarget.getTime() - targetUtc);
}
function getMarketEntry(card) {
    const market = getStoreData().market;
    if (!market.cards[card.id]) market.cards[card.id] = { pulls: 0, stock: MARKET_STOCK_LIMIT, soldOutUntil: 0 };
    const e = market.cards[card.id];
    if (e.stock <= 0 && e.soldOutUntil && Date.now() >= e.soldOutUntil) {
        e.stock = MARKET_STOCK_LIMIT; e.pulls = 0; e.soldOutUntil = 0;
    }
    return { entry: e, ...getMarketPriceDetails(card, e) };
}

// Calcul partagé avec l'historique : aucun changement de stock ou de tirage.
function getMarketPriceDetails(card, entry) {
    const base = getHoloAdjustedValue(card, MARKET_BASE_PRICES);
    const recycle = getCardRecycleValue(card);
    // Les cartes soldées (Épiques, Légendaires, Full Art) ont un plancher calculé
    // pour que -25 % tombe exactement sur leur valeur de recyclage.
    const floor = ['Épique', 'Légendaire', 'Full Art'].includes(card.rarity)
        ? Math.ceil((recycle - 0.5) / 0.75) : recycle;
    if(card.isHolo&&card.rarity==='Légendaire'){
        const original=getCardByIdAny(card.baseCounterpartId)||{...card,isHolo:false};
        let originalEntry=getStoreData().market.cards[original.id];
        if(originalEntry?.stock<=0&&originalEntry.soldOutUntil&&Date.now()>=originalEntry.soldOutUntil)originalEntry=null;
        const originalPrice=getMarketPriceDetails({...original,isHolo:false},originalEntry).price;
        return {price:originalPrice+10,floor:Math.min(floor,originalPrice+10),recycle,base};
    }
    const marketPrice = Math.max(floor, Math.round(base * Math.pow(0.99, Math.max(0, entry?.pulls || 0))));
    return { price: marketPrice, floor, recycle, base };
}
function getDailyNegativeMarketIds() {
    const market = getStoreData().market;
    const today = parisDateKey();
    const allNegatives = cardCatalog.filter(card => !card.isPerso && !card.isSecret && card.rarity === 'Négative' && isSetPublic(card.setNumber));
    const valid = new Set(allNegatives.map(card => card.id));
    if (market.dailyNegativeCatalog?.date === today && Array.isArray(market.dailyNegativeCatalog.ids) &&
        market.dailyNegativeCatalog.ids.length === 2 && market.dailyNegativeCatalog.ids.every(id => valid.has(id))) {
        return new Set(market.dailyNegativeCatalog.ids);
    }
    const selected = [];
    for (const set of getPublicSets()) {
        const pool = allNegatives.filter(card => Number(card.setNumber) === Number(set.number));
        if (pool.length) selected.push(pool[Math.floor(Math.random() * pool.length)].id);
    }
    while (selected.length < 2 && selected.length < allNegatives.length) {
        const pool = allNegatives.filter(card => !selected.includes(card.id));
        if (!pool.length) break;
        selected.push(pool[Math.floor(Math.random() * pool.length)].id);
    }
    market.dailyNegativeCatalog = { date: today, ids: selected.slice(0, 2) };
    tcgBridge.demanderSauvegarde?.();
    return new Set(market.dailyNegativeCatalog.ids);
}

function dailyMarketOrder(bucket, key, count) {
    const market = getStoreData().market;
    const today = parisDateKey();
    market.dailyRotation ??= {};
    const previous = market.dailyRotation[key];
    const byId = new Map(bucket.map(c => [c.id,c]));
    if (previous?.date === today && previous.ids.length === bucket.length && previous.ids.every(id => byId.has(id))) {
        return previous.ids.map(id => byId.get(id));
    }
    const ids = bucket.map(c => c.id);
    for(let j=ids.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[ids[j],ids[k]]=[ids[k],ids[j]];}
    const old = new Set(previous?.selected || []);
    ids.sort((a,b)=>Number(old.has(a))-Number(old.has(b)));
    market.dailyRotation[key]={date:today,ids,selected:ids.slice(0,count)};
    tcgBridge.demanderSauvegarde?.();
    return ids.map(id=>byId.get(id));
}
function marketCards(setNumber, rarity = 'Toutes', excludeShowcase = false) {
    const dailyNegativeIds = getDailyNegativeMarketIds();
    const pool = cardCatalog
        .filter(card => !card.isPerso && !card.isSecret && Number(card.setNumber) === Number(setNumber) &&
            MARKET_BASE_PRICES[card.rarity] && (card.rarity !== 'Négative' || dailyNegativeIds.has(card.id)))
        .sort((a, b) => a.sortIndex - b.sortIndex);
    if (excludeShowcase) {
        const showcaseIds = new Set(getMarketShowcase().ids);
        const available = pool.filter(card => !showcaseIds.has(card.id));
        const selection = [];
        for (const [rarityKey, quota] of Object.entries(MARKET_CLASSIC_QUOTAS)) {
            const bucket = dailyMarketOrder(available.filter(card => card.rarity === rarityKey), 'classic:'+setNumber+':'+rarityKey, quota);
            const count = Math.min(quota, bucket.length);
            for (let i = 0; i < count; i++) {
                const index = i;
                selection.push(bucket[index]);
            }
        }
        return rarity === 'Toutes' ? selection : selection.filter(card => card.rarity === rarity);
    }
    const quotas = { 'Commune': 4, 'Rare': 3, 'Épique': 3, 'Légendaire': 3, 'Full Art': 1, 'Négative': 1 };
    const featured = [];
    for (const [rarityKey, quota] of Object.entries(quotas)) {
        const bucket = dailyMarketOrder(pool.filter(card => card.rarity === rarityKey), 'featured:'+setNumber+':'+rarityKey, quota);
        const count = Math.min(quota, bucket.length);
        for (let i = 0; i < count; i++) {
            const index = i;
            const card = bucket[index];
            if (!featured.some(existing => existing.id === card.id)) featured.push(card);
        }
    }
    if (featured.length < MARKET_SELECTION_SIZE) {
        for (const card of pool) {
            if (featured.length >= MARKET_SELECTION_SIZE) break;
            if (!featured.some(existing => existing.id === card.id)) featured.push(card);
        }
    }
    let selection = featured.sort((a, b) => a.sortIndex - b.sortIndex).slice(0, MARKET_SELECTION_SIZE);
    return rarity === 'Toutes' ? selection : selection.filter(card => card.rarity === rarity);
}

function isMarketListed(card) {
    if (!card || card.isPerso || card.isSecret || !MARKET_BASE_PRICES[card.rarity]) return false;
    const setNumber = card.setNumber || DEFAULT_SET_NUMBER;
    return marketCards(setNumber, 'Toutes').some(listed => listed.id === card.id) ||
        marketCards(setNumber, 'Toutes', true).some(listed => listed.id === card.id);
}

// Le marché utilise un cache dédié, sans lecture des originaux pendant le rendu.
const MARKET_PROXY_FORMATS = [
    { w: 230, h: 322, glow: true, label: 'Vitrine' },
    { w: 210, h: 294, glow: true, label: 'Marché classique' },
    { w: 236, h: 330, glow: true, label: 'Historique' },
    { w: 420, h: 588, glow: false, label: 'Aperçu achat' },
    { w: 250, h: 350, glow: false, label: 'Notification wishlist doublon' },
    { w: 280, h: 392, glow: false, label: 'Notification wishlist marché' }
];
const marketStaticCanvases = new Map();
const marketProxyQueue = new Map();
const marketProxyRetryAt = new Map();
const marketProxyReads = new Map();
const marketProxyMetrics = { ram: 0, disk: 0, missing: 0, generated: 0, failed: 0, lastRenderMs: null };
const collectionProxyMetrics = { ram: 0, disk: 0, missing: 0, generated: 0, failed: 0, lastRenderMs: null };
let marketProxyTimer = null;
let marketProxyWorkerBusy = false;
function marketProxyRoot() { return path.join(TCG_PROXIES_DIR, '_Market'); }
function marketCardJob(card, w, h, glow = true) {
    if (!card?.filePath || !card.filename) return null;
    const meta = RARITY_META[card.rarity] || RARITY_META.Commune;
    const fx = glow ? getProxyEffectOptions(w, { targetH: h, glowColor: meta.glow || 'rgba(255,255,255,.55)' }) : {};
    return { source: card.filePath, file: path.join(marketProxyRoot(), 'Set ' + card.setNumber, card.category, card.rarity, w+'x'+h, card.filename), w, h, fx };
}
function marketAssetJob(kind, name, source, w, h, contain = false) {
    if (!source) return null;
    return { source, file: path.join(marketProxyRoot(), '_Assets', kind, w+'x'+h, name), w, h, fx: { contain } };
}
function marketBackgroundJob(name) {
    return marketAssetJob('Fonds', name, path.join(TCG_ROOT, 'Market', name), 1600, 1100);
}
function marketLogoJob(number, w, h) {
    return marketAssetJob('Logos', 'Set '+number+'.png', setAssets[number]?.logo || (number===1 ? assetPaths.set1Logo : null), w, h, true);
}
function marketAssetJobs() {
    return ['Vitrine.png','Set 1.png','Set 2.png'].map(marketBackgroundJob).concat(
        getPublicSets().flatMap(set => [marketLogoJob(set.number,560,92),marketLogoJob(set.number,850,190)])
    ).filter(Boolean);
}
function marketProxyOnDisk(job) {
    try { return fs.statSync(job.file).size > 0; } catch { return false; }
}
function queueMarketProxy(job, force = false) {
    if (!job || (!force && marketProxyOnDisk(job))) return;
    const retry=marketProxyRetryAt.get(job.file)||0;if(retry>Date.now())return;if(retry)marketProxyRetryAt.delete(job.file);
    if (marketProxyQueue.size < 2000) marketProxyQueue.set(job.file, job);
    scheduleMarketProxyWorker();
}
function scheduleMarketProxyWorker() {
    if (marketProxyTimer || marketProxyWorkerBusy || !marketProxyQueue.size) return;
    marketProxyTimer = setTimeout(async () => {
        marketProxyTimer = null;
        if (proxyWarmupRunning) { scheduleMarketProxyWorker(); return; }
        marketProxyWorkerBusy = true;
        try {
            const job = marketProxyQueue.values().next().value;
            if (!job) return;
            marketProxyQueue.delete(job.file);
            const metrics=job.metrics||marketProxyMetrics;
            const result = await getOrCreateProxyImage(job.source,job.file,job.w,job.h,job.fx);
            if (result && marketProxyOnDisk(job)) {
                if (!result.fromDisk) metrics.generated++;
                marketProxyRetryAt.delete(job.file);
            } else {
                metrics.failed++;
                for(const [key,until] of marketProxyRetryAt)if(until<=Date.now())marketProxyRetryAt.delete(key);
                if(marketProxyRetryAt.size>=2000)marketProxyRetryAt.delete(marketProxyRetryAt.keys().next().value);
                marketProxyRetryAt.set(job.file,Date.now()+5*60000);
            }
        } catch (error) { console.warn('[RegaDex] Préparation proxy marché :',error?.message||error); }
        finally { marketProxyWorkerBusy=false; scheduleMarketProxyWorker(); }
    }, proxyWarmupRunning ? 1000 : 80);
    marketProxyTimer.unref?.();
}
async function readMarketProxy(job) {
    if (!job) return null;
    const metrics=job.metrics||marketProxyMetrics;
    const pad=job.fx.pad||0, valid=img=>img && img.width===job.w+2*pad && img.height===job.h+2*pad;
    const cached=proxyRamCache.get(job.file);
    if (valid(cached)) { metrics.ram++; setProxyRamCache(job.file,cached); return {img:cached,pad,fromDisk:true}; }
    if (cached) proxyRamCache.delete(job.file);
    if (marketProxyReads.has(job.file)) return marketProxyReads.get(job.file);
    const task = (async()=>{
        try {
            if (marketProxyOnDisk(job)) {
                const img=await loadImage(job.file);
                if (valid(img)) { metrics.disk++; setProxyRamCache(job.file,img); return {img,pad,fromDisk:true}; }
            }
        } catch {}
        metrics.missing++;
        // Pas de décodage de l'original ici. Un worker séparé prépare le fichier.
        queueMarketProxy(job,true);
        return null;
    })();
    marketProxyReads.set(job.file,task);
    try { return await task; } finally { marketProxyReads.delete(job.file); }
}
async function loadMarketBackground(name) {
    return (await readMarketProxy(marketBackgroundJob(name)))?.img || null;
}
async function loadMarketCardProxy(card,w,h,glow=true) {
    return readMarketProxy(marketCardJob(card,w,h,glow));
}
function collectMarketProxyJobs(scope='market') {
    const jobs=new Map(), add=job=>{if(job)jobs.set(job.file,job);};
    for (const job of marketAssetJobs()) add(job);
    if (scope==='marketactive') {
        for (const view of [0,1,2]) {
            for (const {card} of getMarketDisplayLayout(view)) {
                const format=MARKET_PROXY_FORMATS[view===0?0:1];
                add(marketCardJob(card,format.w,format.h,format.glow));
                for (const f of MARKET_PROXY_FORMATS.slice(2)) add(marketCardJob(card,f.w,f.h,f.glow));
            }
        }
    } else {
        const setNum=scope.startsWith('market:')?Number(scope.split(':')[1]):null;
        for (const card of cardCatalog) {
            if (card.isPerso||card.isSecret||!MARKET_BASE_PRICES[card.rarity]||!isSetPublic(card.setNumber)||(setNum!==null&&Number(card.setNumber)!==setNum)) continue;
            for (const f of MARKET_PROXY_FORMATS) add(marketCardJob(card,f.w,f.h,f.glow));
        }
    }
    return [...jobs.values()];
}
function prepareActiveMarketProxies() {
    if (!cardCatalog.length) return;
    for (const job of collectMarketProxyJobs('marketactive')) queueMarketProxy(job);
}

/** Deux formats de proxies Arcade, communs à tous les mini-jeux. */
const arcadeProxyMetrics={ram:0,disk:0,missing:0,generated:0,failed:0};
function arcadeProxyRoot(){return path.join(TCG_PROXIES_DIR,'_Arcade');}
function arcadeCardJob(card,large=false){
    if(!card?.filePath||!card.id)return null;
    const w=large?700:280,h=Math.round(w*1.4);
    return {source:card.filePath,file:path.join(arcadeProxyRoot(),'Cartes',String(card.setNumber||1),w+'x'+h,String(card.id)+'.png'),w,h,fx:{},metrics:arcadeProxyMetrics};
}
function arcadeAssetJob(source,w=1600,h=900,contain=false){
    if(!source)return null;
    const key=require('node:crypto').createHash('sha256').update(path.relative(process.cwd(),source)).digest('hex').slice(0,24);
    return {source,file:path.join(arcadeProxyRoot(),'Assets',w+'x'+h,key+'.png'),w,h,fx:contain?{contain:true}:{cover:true},metrics:arcadeProxyMetrics};
}
function collectArcadeProxyJobs(){
    const jobs=[];
    for(const card of getPublicSets().flatMap(set=>getSetCatalog(set.number)).filter(card=>isPlayEligibleCard(card,true))){
        jobs.push(arcadeCardJob(card),arcadeCardJob(card,true));
    }
    for(const set of getPublicSets()){
        const logo=setAssets[set.number]?.logo||assetPaths.set1Logo;
        if(logo)jobs.push(arcadeAssetJob(logo,184,76,true));
    }
    for(const source of [assetPaths.bgB,assetPaths.bgW])if(source)jobs.push(arcadeAssetJob(source));
    return [...new Map(jobs.filter(Boolean).map(job=>[job.file,job])).values()];
}
function prepareArcadeProxies(){
    for(const job of collectArcadeProxyJobs())queueMarketProxy(job);
}
let arcadePreparation=null;
async function ensureArcadeProxies(onMissing){
    if(arcadePreparation)return arcadePreparation;
    const missing=collectArcadeProxyJobs().filter(job=>!marketProxyOnDisk(job));
    if(!missing.length)return true;
    arcadePreparation=(async()=>{
        await onMissing?.(missing.length);
        let ok=true;
        for(const job of missing){
            if(marketProxyOnDisk(job))continue;
            const result=await getOrCreateProxyImage(job.source,job.file,job.w,job.h,job.fx);
            if(!result||!marketProxyOnDisk(job)){ok=false;arcadeProxyMetrics.failed++;}
            else if(!result.fromDisk)arcadeProxyMetrics.generated++;
            await new Promise(resolve=>setTimeout(resolve,12));
        }
        return ok;
    })();
    try{return await arcadePreparation;}finally{arcadePreparation=null;}
}
async function loadArcadeCardProxy(card,width=700){
    return (await readMarketProxy(arcadeCardJob(card,width>280)))?.img||null;
}
async function loadArcadeAssetProxy(source,{width=1600,height=900,contain=false,prepare=false}={}){
    const job=arcadeAssetJob(source,width,height,contain);
    if(!job)return null;
    const existing=await readMarketProxy(job);
    if(existing)return existing.img;
    if(!prepare)return null;
    return (await getOrCreateProxyImage(job.source,job.file,job.w,job.h,job.fx))?.img||null;
}
async function readArcadeCardBuffer(card){
    const job=arcadeCardJob(card,true);
    if(!job||!await readMarketProxy(job))return null;
    try{return await fs.promises.readFile(job.file);}catch{return null;}
}

function drawMissingMarketCard(ctx,x,y,w,h,card) {
    ctx.save();ctx.fillStyle=RARITY_META[card.rarity]?.hex||'#777';
    drawRoundRect(ctx,x,y,w,h,14);ctx.fill();
    ctx.fillStyle='rgba(15,18,30,.78)';drawRoundRect(ctx,x+5,y+5,w-10,h-10,12);ctx.fill();
    ctx.fillStyle='#F1F4FB';ctx.font='bold 14px "LemonMilk", "Sans"';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('IMAGE EN PRÉPARATION',x+w/2,y+h/2,w-16);ctx.restore();
}

function drawMarketBackdrop(ctx, width, height, variant = 'classic') {
    const isShowcase = variant === 'showcase';
    const isSet1 = variant === 'set1';
    const isSet2 = variant === 'set2';
    const base = ctx.createLinearGradient(0, 0, width * 0.72, height);
    if (isShowcase) {
        base.addColorStop(0, '#21190f');
        base.addColorStop(0.42, '#292018');
        base.addColorStop(0.74, '#171823');
        base.addColorStop(1, '#0c101b');
    } else if (isSet1) {
        base.addColorStop(0, '#0b1c2d');
        base.addColorStop(0.38, '#16404b');
        base.addColorStop(0.70, '#24443e');
        base.addColorStop(1, '#0b1822');
    } else if (isSet2) {
        base.addColorStop(0, '#060709');
        base.addColorStop(0.38, '#120b0f');
        base.addColorStop(0.72, '#2b0d14');
        base.addColorStop(1, '#080709');
    } else {
        base.addColorStop(0, '#11101d');
        base.addColorStop(0.42, '#17192c');
        base.addColorStop(0.74, '#101a2b');
        base.addColorStop(1, '#090d18');
    }
    ctx.fillStyle = base; ctx.fillRect(0, 0, width, height);
    const glows = isShowcase ? [
        { x: width * 0.15, y: height * 0.16, radius: height * 0.70, color: 'rgba(218,161,53,.28)' },
        { x: width * 0.82, y: height * 0.34, radius: height * 0.72, color: 'rgba(191,133,37,.23)' },
        { x: width * 0.50, y: height * 0.91, radius: height * 0.58, color: 'rgba(160,111,42,.20)' }
    ] : isSet1 ? [
        { x: width * 0.14, y: height * 0.18, radius: height * 0.68, color: 'rgba(43,133,207,.27)' },
        { x: width * 0.82, y: height * 0.38, radius: height * 0.72, color: 'rgba(48,177,131,.30)' },
        { x: width * 0.48, y: height * 0.92, radius: height * 0.56, color: 'rgba(222,246,241,.23)' }
    ] : isSet2 ? [
        { x: width * 0.13, y: height * 0.18, radius: height * 0.68, color: 'rgba(38,57,99,.13)' },
        { x: width * 0.86, y: height * 0.40, radius: height * 0.74, color: 'rgba(196,29,48,.38)' },
        { x: width * 0.50, y: height * 0.94, radius: height * 0.60, color: 'rgba(118,18,37,.28)' }
    ] : [
        { x: width * 0.12, y: height * 0.12, radius: height * 0.58, color: 'rgba(86,101,186,.22)' },
        { x: width * 0.84, y: height * 0.34, radius: height * 0.64, color: 'rgba(47,111,173,.20)' },
        { x: width * 0.50, y: height * 0.94, radius: height * 0.46, color: 'rgba(84,54,126,.18)' }
    ];
    for (const glow of glows) {
        const gradient = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, glow.radius);
        gradient.addColorStop(0, glow.color); gradient.addColorStop(1, 'rgba(8,10,20,0)');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
    }
    const frameColor = isShowcase ? '#FFD700' : isSet1 ? '#53B8FF' : isSet2 ? '#FF002B' : 'rgba(190,205,235,.16)';
    ctx.save(); ctx.strokeStyle = frameColor; ctx.lineWidth = (isShowcase || isSet1 || isSet2) ? 3 : 2;
    if (isShowcase) {
        ctx.shadowColor = 'rgba(255,215,0,.85)';
        ctx.shadowBlur = 20;
    } else if (isSet1 || isSet2) {
        ctx.shadowColor = isSet1 ? 'rgba(83,184,255,.70)' : 'rgba(255,0,24,.88)';
        ctx.shadowBlur = 12;
    }
    drawRoundRect(ctx, 18, 14, width - 36, height - 28, 26); ctx.stroke(); ctx.restore();
}

function drawMarketDiamond(ctx, centerX, centerY, size = 10, color = '#1688e8') {
    ctx.save(); ctx.beginPath();
    ctx.moveTo(centerX, centerY - size); ctx.lineTo(centerX + size * .82, centerY - size * .12);
    ctx.lineTo(centerX + size * .55, centerY + size * .72); ctx.lineTo(centerX, centerY + size);
    ctx.lineTo(centerX - size * .55, centerY + size * .72); ctx.lineTo(centerX - size * .82, centerY - size * .12);
    ctx.closePath(); ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
}

function getMarketShowcase() {
    const data = getStoreData().market;
    const today = parisDateKey();
    if (data.showcase?.date === today && Array.isArray(data.showcase.ids)) {
        const publicSets = getPublicSets();
        const listedIds = new Set(publicSets.flatMap(set => marketCards(set.number, 'Toutes').map(card => card.id)));
        const hasFourPerSet = data.showcase.ids.length === publicSets.length * 4 &&
            publicSets.every(set => data.showcase.ids.filter(id => Number(cardById.get(id)?.setNumber) === Number(set.number)).length === 4);
        const hasNoNegativeCards = data.showcase.ids.every(id => cardById.get(id)?.rarity !== 'Négative');
        if (hasFourPerSet && hasNoNegativeCards && data.showcase.ids.every(id => listedIds.has(id))) return data.showcase;
    }
    const weekend = [0, 6].includes(new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' })).getDay());
    const chosen = [];
    // À partir de trois sets, répartir quatre emplacements par Set (à revoir à l'ajout du Set 3).
    for (const set of getPublicSets()) {
        const preferredRarities = weekend ? ['Épique', 'Légendaire', 'Full Art'] : ['Épique', 'Légendaire'];
        const preferred = preferredRarities.flatMap(rarity => marketCards(set.number, rarity));
        const row = [];
        if (weekend) {
            for (const rarity of preferredRarities) {
                const bucket = marketCards(set.number, rarity).filter(card => !row.some(item => item.id === card.id));
                if (bucket.length) row.push(bucket[Math.floor(Math.random() * bucket.length)]);
            }
        }
        while (row.length < 4) {
            const pool = preferred.filter(card => !row.some(item => item.id === card.id));
            if (!pool.length) break;
            row.push(pool[Math.floor(Math.random() * pool.length)]);
        }
        if (row.length < 4) {
            const fallback = marketCards(set.number, 'Toutes').filter(card => card.rarity !== 'Négative' && !row.some(item => item.id === card.id));
            while (row.length < 4 && fallback.length) row.push(fallback.splice(Math.floor(Math.random() * fallback.length), 1)[0]);
        }
        chosen.push(...row.map(card => card.id));
    }
    data.showcase = { date: today, ids: chosen };
    tcgBridge.demanderSauvegarde?.();
    return data.showcase;
}
function marketViewSet(view) {
    return Number(view) === 1 ? 1 : (Number(view) === 2 ? 2 : null);
}

function getShowcaseCards() {
    return getMarketShowcase().ids.map(id => cardById.get(id)).filter(Boolean);
}

// Une seule liste de positions pour le canvas et le menu d'achat.
function getMarketDisplayLayout(view) {
    const compareRarity = (a, b) => MARKET_RARITY_ORDER.indexOf(a.rarity) - MARKET_RARITY_ORDER.indexOf(b.rarity);
    if (view === 0) {
        const cards = getShowcaseCards();
        return [1, 2].flatMap(setNumber => cards.filter(card => Number(card.setNumber) === setNumber)
            .sort(compareRarity).slice(0, 4)
            .map((card, index) => ({
                card, row: Math.floor(index / 2),
                x: (setNumber === 1 ? 400 : 1200) + (index % 2 === 0 ? -130 : 130)
            })));
    }
    const cards = marketCards(marketViewSet(view), 'Toutes', true).slice(0, MARKET_PAGE_SIZE)
        .sort((a, b) => compareRarity(a, b) || a.sortIndex - b.sortIndex);
    return cards.map((card, index) => {
        const row = Math.floor(index / 5), col = index % 5;
        const rowCount = Math.min(5, cards.length - row * 5);
        return { card, row, x: 800 - (rowCount - 1) * 282 / 2 + col * 282 };
    });
}

function getMarketMenuCards(layout) {
    // Le layout suit l'ordre des sets, puis des lignes, de gauche à droite.
    return layout.map(entry => entry.card);
}

async function renderMarketCanvas(...args) { return require('./render-limiter').limitRender(() => renderMarketCanvasUnbounded315(...args)); }
async function renderMarketCanvasUnbounded315(view, rarity, theme = 'B', user = null, layout = getMarketDisplayLayout(view)) {
    const W = 1600, H = 1100, canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
    const setNumber = marketViewSet(view);
    const backgroundName = view === 0 ? 'Vitrine.png' : (setNumber === 1 ? 'Set 1.png' : 'Set 2.png');
    const cachedBase = marketStaticCanvases.get(view);
    let baseReady = true;
    if (cachedBase) { ctx.drawImage(cachedBase,0,0); scheduleProxyRamClear(); }
    else {
    const background = await loadMarketBackground(backgroundName);
    if (background) {
        ctx.drawImage(background, 0, 0, W, H);
        // L'image remplace le fond généré, mais on conserve un contour discret dans la DA du marché.
        ctx.save();
        ctx.strokeStyle = view === 0 ? '#FFD700' : setNumber === 1 ? '#53B8FF' : '#FF002B';
        ctx.lineWidth = 3;
        if (view === 0) {
            ctx.shadowColor = 'rgba(255,215,0,.85)';
            ctx.shadowBlur = 20;
        } else {
            ctx.shadowColor = setNumber === 1 ? 'rgba(83,184,255,.70)' : 'rgba(255,0,24,.88)';
            ctx.shadowBlur = 12;
        }
        drawRoundRect(ctx, 18, 14, W - 36, H - 28, 26);
        ctx.stroke();
        ctx.restore();
    } else {
        drawMarketBackdrop(ctx, W, H, view === 0 ? 'showcase' : (setNumber === 1 ? 'set1' : 'set2'));
        baseReady=false;
    }
    }

    const drawHeader = (title, height = 76) => {
        ctx.save();
        const isShowcase = view === 0;
        ctx.font = 'bold 27px "LemonMilk", "Sans"';
        const headerWidth = isShowcase ? Math.min(W - 68, Math.ceil(ctx.measureText(title).width) + 60) : W - 68;
        const headerX = (W - headerWidth) / 2;
        ctx.fillStyle = 'rgba(12,15,27,.82)';
        drawRoundRect(ctx, headerX, 18, headerWidth, height, 18); ctx.fill();
        ctx.save();
        ctx.strokeStyle = isShowcase ? '#FFD700' : setNumber === 1 ? 'rgba(176,231,215,.50)' : 'rgba(201,65,78,.52)';
        ctx.lineWidth = 2;
        if (isShowcase) {
            ctx.shadowColor = 'rgba(255,215,0,.75)';
            ctx.shadowBlur = 12;
        }
        drawRoundRect(ctx, headerX, 18, headerWidth, height, 18); ctx.stroke();
        ctx.restore();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = isShowcase ? '#FFD700' : '#f1f5ff';
        if (isShowcase) {
            ctx.shadowColor = 'rgba(255,215,0,.85)';
            ctx.shadowBlur = 15;
        }
        tcgCanvasFillText(ctx,title,W/2,18+height/2,isShowcase?headerWidth-60:W-120);
        ctx.restore();
    };
    const drawSetLogo = async (number, centerX, centerY, maxWidth, maxHeight) => {
        const logo=await readMarketProxy(marketLogoJob(number,maxWidth,maxHeight));
        if (!logo?.img) { baseReady=false; return; }
        ctx.drawImage(logo.img,centerX-maxWidth/2,centerY-maxHeight/2);
    };
    if (!cachedBase) {
        if (view===0) {
            drawHeader('VITRINE DU JOUR');
            for (const number of [1,2]) await drawSetLogo(number,number===1?400:1200,142,560,92);
        } else await drawSetLogo(setNumber,W/2,115,850,190);
        if (baseReady) {
            const base=createCanvas(W,H);base.getContext('2d').drawImage(canvas,0,0);
            marketStaticCanvases.set(view,base);scheduleProxyRamClear();
        }
    }
    // Limiter la concurrence à quatre miniatures, sans attendre la génération des absentes.
    const cardImages=new Map(), f=MARKET_PROXY_FORMATS[view===0?0:1];
    for(let i=0;i<layout.length;i+=4) {
        await Promise.all(layout.slice(i,i+4).map(async ({card})=>{
            cardImages.set(card.id,await loadMarketCardProxy(card,f.w,f.h,f.glow));
        }));
    }
    const drawPrice = (card, centerX, y, discounted = false) => {
        const basePrice = getMarketEntry(card).price;
        const quote = quoteMarketCard(card);
        ctx.save(); ctx.textBaseline = 'middle';
        if (discounted && quote.discounted) {
            ctx.font = 'bold 23px "LemonMilk", "Sans"';
            const baseText = String(basePrice), saleText = String(quote.price);
            const baseWidth = ctx.measureText(baseText).width, saleWidth = ctx.measureText(saleText).width;
            const gap = 16, iconWidth = 18;
            const totalWidth = baseWidth + gap + saleWidth + gap + iconWidth;
            const startX = centerX - totalWidth / 2;
            ctx.textAlign = 'left'; ctx.fillStyle = '#ff7786'; ctx.fillText(baseText, startX, y);
            ctx.save(); ctx.strokeStyle = '#ff5369'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(startX - 2, y); ctx.lineTo(startX + baseWidth + 2, y); ctx.stroke(); ctx.restore();
            const saleX = startX + baseWidth + gap;
            if (view !== 0 && setNumber === 1) {
                ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
                ctx.strokeText(saleText, saleX, y);
            }
            ctx.fillStyle = '#a9dcff'; ctx.fillText(saleText, saleX, y);
            drawMarketDiamond(ctx, saleX + saleWidth + gap + iconWidth / 2, y, 9, '#53b8ff');
        } else {
            ctx.font = 'bold 23px "LemonMilk", "Sans"';
            const priceText = String(quote.price), priceWidth = ctx.measureText(priceText).width;
            const totalWidth = priceWidth + 12 + 16;
            const startX = centerX - totalWidth / 2;
            ctx.textAlign = 'left';
            if (view !== 0 && setNumber === 1) {
                ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
                ctx.strokeText(priceText, startX, y);
            }
            ctx.fillStyle = '#a9dcff'; ctx.fillText(priceText, startX, y);
            drawMarketDiamond(ctx, startX + priceWidth + 20, y, 8, '#53b8ff');
        }
        ctx.restore();
    };
    const drawStockMask = (card, x, y, width, height) => {
        if (getMarketEntry(card).entry.stock > 0) return;
        ctx.save(); ctx.fillStyle = 'rgba(24,27,38,.78)'; drawRoundRect(ctx, x, y, width, height, 14); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'bold 16px "LemonMilk", "Sans"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('RUPTURE DE STOCK', x + width / 2, y + height / 2, width - 16); ctx.restore();
    };

    if (view === 0) {
        for (let setIndex = 0; setIndex < 2; setIndex++) {
            const setNumberForRow = setIndex + 1;
            const rowCards = layout.filter(entry => Number(entry.card.setNumber) === setNumberForRow);
            for (const { card, row, x: cx } of rowCards) {
                const cardY = row === 0 ? 205 : 635;
                const cardW = 230, cardH = 322;
                const x = Math.round(cx - cardW / 2), proxy = cardImages.get(card.id);
                if (proxy?.img) ctx.drawImage(proxy.img, x - proxy.pad, cardY - proxy.pad);
                else drawMissingMarketCard(ctx,x,cardY,cardW,cardH,card);
                drawStockMask(card, x, cardY, cardW, cardH);
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f1f4fb'; ctx.font = 'bold 22px "LemonMilk", "Sans"';
                ctx.fillText(card.id, cx, cardY + cardH + 18, 340);
                drawPrice(card, cx, cardY + cardH + 52, true);
                ctx.textAlign = 'center'; ctx.fillStyle = '#b7c3d8'; ctx.font = 'bold 12px "LemonMilk", "Sans"';
                ctx.fillText(getMarketEntry(card).entry.stock > 0 ? `Stock ${getMarketEntry(card).entry.stock}/${MARKET_STOCK_LIMIT}` : 'Rupture de stock', cx, cardY + cardH + 78, 180);
                ctx.fillStyle = '#d5dced'; ctx.font = 'bold 11px "LemonMilk", "Sans"';
                ctx.fillText(`Possédée x${Math.max(0, Number(user?.cards?.[card.id]) || 0)}`, cx, cardY + cardH + 98, 180);
            }
        }
    } else {
        const cols = 5, cellStep = 282, cardW = 210, cardH = 294;
        const showcaseIds = new Set(getMarketShowcase().ids);
        const outlineText = setNumber === 1;
        const rowCountTotal = Math.ceil(layout.length / cols);
        const gridTop = 225, gridBottom = 1068, rowBlockHeight = 400;
        const rowGap = rowCountTotal ? Math.max(12, (gridBottom - gridTop - rowCountTotal * rowBlockHeight) / (rowCountTotal + 1)) : 0;
        for (const { card, row, x: centerX } of layout) {
            const cardY = gridTop + rowGap + row * (rowBlockHeight + rowGap);
            const x = Math.round(centerX - cardW / 2), proxy = cardImages.get(card.id);
            if (proxy?.img) ctx.drawImage(proxy.img, x - proxy.pad, cardY - proxy.pad);
            else drawMissingMarketCard(ctx,x,cardY,cardW,cardH,card);
            drawStockMask(card, x, cardY, cardW, cardH);
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#e8eefb'; ctx.font = 'bold 24px "LemonMilk", "Sans"';
            if (outlineText) { ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.strokeText(card.id, centerX, cardY + cardH + 20, cellStep - 12); }
            ctx.fillText(card.id, centerX, cardY + cardH + 20, cellStep - 12);
            drawPrice(card, centerX, cardY + cardH + 58, showcaseIds.has(card.id));
            ctx.textAlign = 'center'; ctx.fillStyle = '#b7c3d8'; ctx.font = 'bold 13px "LemonMilk", "Sans"';
            if (outlineText) { ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.strokeText(getMarketEntry(card).entry.stock > 0 ? `Stock ${getMarketEntry(card).entry.stock}/${MARKET_STOCK_LIMIT}` : 'Rupture de stock', centerX, cardY + cardH + 84, cellStep - 12); }
            ctx.fillText(getMarketEntry(card).entry.stock > 0 ? `Stock ${getMarketEntry(card).entry.stock}/${MARKET_STOCK_LIMIT}` : 'Rupture de stock', centerX, cardY + cardH + 84, cellStep - 12);
            ctx.fillStyle = '#d5dced'; ctx.font = 'bold 12px "LemonMilk", "Sans"';
            if (outlineText) { ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.strokeText(`Possédée x${Math.max(0, Number(user?.cards?.[card.id]) || 0)}`, centerX, cardY + cardH + 104, cellStep - 12); }
            ctx.fillText(`Possédée x${Math.max(0, Number(user?.cards?.[card.id]) || 0)}`, centerX, cardY + cardH + 104, cellStep - 12);
        }
    }
    const buffer = await new Promise((resolve, reject) => canvas.toBuffer((err, value) => err ? reject(err) : resolve(value), 'image/jpeg', { quality: .9 }));
    canvas.width = canvas.height = 0;
    return buffer;
}

async function buildMarketPayload(userId, view = 0, rarity = 'Toutes', previewUser = null) {
    view = Math.max(0, Math.min(2, Number(view) || 0));
    const setNumber = marketViewSet(view);
    const u = previewUser || getOrCreateTcgUser(userId);
    // Les anciens boutons de filtrage restent compatibles, mais ouvrent la vue complète.
    rarity = 'Toutes';
    const layout = getMarketDisplayLayout(view);
    const cards = getMarketMenuCards(layout);
    const renderStarted=Date.now();
    const rendered = await renderMarketCanvas(view, rarity, u.theme, u, layout);
    marketProxyMetrics.lastRenderMs=Date.now()-renderStarted;
    const title = view === 0 ? '💎 Vitrine du jour · Marché RegaDex' : `💎 Marché RegaDex · ${getSetConfig(setNumber).name}`;
    const description = view === 0
        ? `Solde : **${u.gems || 0} 💎**\nChoisis une offre pour acheter une carte, ou passe au marché classique. Les prix et stocks sont indiqués sur le canvas.`
        : `Solde : **${u.gems || 0} 💎**\nCatalogue du Set : **${cards.length} cartes** · Choisis une carte pour voir son aperçu et confirmer l’achat.`;
    const embed = new EmbedBuilder().setColor(0x398bd0).setTitle(title).setDescription(description)
        .setImage('attachment://regadex_market.jpg')
        .setFooter({ text: view === 0 ? '4 offres par Set • La vitrine est renouvelée chaque jour' : `${MARKET_STOCK_LIMIT} exemplaires par carte • Réassort le 1er du mois après rupture` });
    const pageNav = new ActionRowBuilder().addComponents(
        ...[
            { label: 'Vitrine', emoji: '🌟', style: ButtonStyle.Primary },
            { label: 'Set 1', emoji: '🖥️', style: ButtonStyle.Primary },
            { label: 'Set 2', emoji: '💀', style: ButtonStyle.Danger }
        ].map((tab, page) => new ButtonBuilder()
            .setCustomId(`tcg:marketview:${userId}:${page}:Toutes`)
            .setLabel(tab.label).setEmoji(tab.emoji)
            .setStyle(page === view ? tab.style : ButtonStyle.Secondary)
            .setDisabled(page === view))
    );
    const rows = [pageNav];
    if (cards.length) {
        const cardMenu = new StringSelectMenuBuilder().setCustomId(`tcg:marketcard:${userId}:${view}:${rarity}`)
            .setPlaceholder(view === 0 ? 'Choisir une carte de la vitrine' : 'Choisir une carte du catalogue')
            .addOptions(cards.map(card => {
                const quote = quoteMarketCard(card);
                const base = getMarketEntry(card).price;
                const priceLabel = quote.discounted ? `${base} → ${quote.price} 💎` : `${quote.price} 💎`;
                return {
                    label: `${card.name} · ${priceLabel}`.slice(0, 100),
                    value: card.id,
                    description: `${card.id} · ${card.rarity} · ${quote.entry.stock > 0 ? `Stock ${quote.entry.stock}/${MARKET_STOCK_LIMIT}` : 'Rupture de stock'}${quote.discounted ? ' · −25 %' : ''}`.slice(0, 100)
                };
            }));
        rows.push(new ActionRowBuilder().addComponents(cardMenu));
    }
    rows.push(new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`tcg:recyclehub:${userId}`).setLabel('Recycler / convertir').setEmoji('♻️').setStyle(ButtonStyle.Success),
        buildAccueilButton(userId), buildCloseButton(userId)
    ));
    return { embeds: [embed], files: [new AttachmentBuilder(rendered, { name: 'regadex_market.jpg' })], components: rows };
}

function marketDiscountedPrice(card, price) {
    return Math.max(getCardRecycleValue(card), Math.round(price * .75));
}
function quoteMarketCard(card) {
    const { entry, price } = getMarketEntry(card);
    const discounted = getMarketShowcase().ids.includes(card.id) && ['Épique', 'Légendaire', 'Full Art'].includes(card.rarity);
    return { entry, normalPrice: price, price: discounted ? marketDiscountedPrice(card, price) : price, discounted };
}

const MARKET_HISTORY_DAYS = 90;
const MARKET_HISTORY_PERIODS = [7, 14, 30];
function marketHistoryDayOffset(day, offset) {
    return new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
}
function decodeMarketHistoryPrice(value) {
    const parts = typeof value === 'string' ? value.split('/').map(Number) : [value];
    if (!Number.isSafeInteger(parts[0]) || parts[0] <= 0) return null;
    const promo = Number.isSafeInteger(parts[1]) && parts[1] > 0 && parts[1] < parts[0] ? parts[1] : null;
    return { normal: parts[0], promo };
}
// Une valeur compacte par carte et par jour : prix normal, ou "normal/promo".
// Les prix de référence sont suivis même hors rotation ; aucune date manquante n'est inventée.
function recordMarketPriceHistory(day = parisDateKey()) {
    const market = getStoreData().market;
    if (!market.priceHistory || typeof market.priceHistory !== 'object' || Array.isArray(market.priceHistory)) market.priceHistory = {};
    const history = market.priceHistory;
    const cutoff = marketHistoryDayOffset(day, 1 - MARKET_HISTORY_DAYS);
    const showcase = new Set(getMarketShowcase().ids);
    const now = Date.now(), prices = {};
    for (const card of cardCatalog) {
        if (card.isPerso || card.isSecret || !MARKET_BASE_PRICES[card.rarity] || !isSetPublic(card.setNumber)) continue;
        const entry = market.cards[card.id];
        const restocked = entry && entry.stock <= 0 && entry.soldOutUntil && now >= entry.soldOutUntil;
        const { price } = getMarketPriceDetails(card, restocked ? null : entry);
        const promo = showcase.has(card.id) && ['Épique', 'Légendaire', 'Full Art'].includes(card.rarity)
            ? marketDiscountedPrice(card, price) : price;
        prices[card.id] = promo < price ? price + '/' + promo : price;
    }
    const previous = history[day];
    let changed = !previous || Object.keys(previous).length !== Object.keys(prices).length ||
        Object.keys(prices).some(id => previous[id] !== prices[id]);
    if (changed) history[day] = prices;
    for (const key of Object.keys(history)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < cutoff) { delete history[key]; changed = true; }
    }
    if (changed) tcgBridge.demanderSauvegarde?.();
    return history;
}
function getMarketHistoryRows(history, cardId, today, days) {
    const first = marketHistoryDayOffset(today, 1 - days);
    return Object.keys(history).filter(day => day >= first && day <= today).sort().flatMap(day => {
        const price = decodeMarketHistoryPrice(history[day]?.[cardId]);
        return price ? [{ day, ...price }] : [];
    });
}
function marketCardView(value, card) {
    const view = Number(value);
    return Number.isInteger(view) && view >= 0 && view <= 2 ? view : (Number(card?.setNumber) === 1 ? 1 : 2);
}
// Les aperçus privés conservent le lien avec le marché qui les a ouverts.
const marketPreviewOrigins = new Map();
const marketPrivateWriters = new Map();
const marketPanelQueues = new Map();
function pruneMarketPanelLinks(now=Date.now()) {
    for (const map of [marketPreviewOrigins, marketPrivateWriters]) {
        for (const [id, entry] of map) if (entry.expires <= now) map.delete(id);
    }
}
function rememberMarketPrivateWriter(message, interaction) {
    if (!message?.flags?.has?.(MessageFlags.Ephemeral)) return;
    pruneMarketPanelLinks();
    marketPrivateWriters.set(message.id, { interaction, expires: Date.now() + 14 * 60000 });
}
function marketPanelView(message, userId) {
    for (const row of message?.components || []) {
        for (const component of row.components || []) {
            const parts = String(component.customId || component.data?.custom_id || '').split(':');
            if (parts[0] === 'tcg' && parts[1] === 'marketcard' && parts[2] === userId && /^[012]$/.test(parts[3])) return Number(parts[3]);
        }
    }
    return null;
}
async function withMarketPanelQueue(id, work) {
    if (!id) return work();
    const previous = marketPanelQueues.get(id) || Promise.resolve();
    const current = previous.catch(() => {}).then(work);
    marketPanelQueues.set(id, current);
    try { return await current; }
    finally { if (marketPanelQueues.get(id) === current) marketPanelQueues.delete(id); }
}
async function openMarketPurchasePreview(interaction, card, userId, view, linkMarket = false) {
    const source = linkMarket ? interaction.message : null;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const preview = await interaction.editReply(await buildMarketPurchasePayload(card, userId, view));
    if (source && preview?.id) {
        pruneMarketPanelLinks();
        marketPreviewOrigins.set(preview.id, {
            source, userId, expires: Date.now() + 15 * 60000
        });
    }
}
async function refreshMarketOrigin(interaction, userId) {
    pruneMarketPanelLinks();
    const origin = marketPreviewOrigins.get(interaction.message?.id);
    if (!origin || origin.userId !== userId) return false;
    const source = origin.source;
    try {
        return await withMarketPanelQueue(source.id, async () => {
            const isPrivate = source.flags?.has?.(MessageFlags.Ephemeral);
            const writer = isPrivate ? marketPrivateWriters.get(source.id)?.interaction : null;
            if (isPrivate && !writer) return false;
            const fetchCurrent = () => isPrivate ? writer.fetchReply() : source.channel.messages.fetch({ message: source.id, force: true });
            const current = await fetchCurrent();
            if (current?.id !== source.id) return false;
            const view = marketPanelView(current, userId);
            if (view === null) return false; // Ne jamais écraser le hub ou un autre menu ouvert depuis.
            const payload = await buildMarketPayload(userId, view, 'Toutes');
            const latest = await fetchCurrent();
            if (latest?.id !== source.id || marketPanelView(latest, userId) !== view) return false;
            const updated = { content: null, attachments: [], ...payload };
            if (isPrivate) await writer.editReply(updated);
            else await latest.edit(updated);
            return true;
        });
    } catch (error) {
        console.warn('[RegaDex] Actualisation du marché d’origine impossible :', error?.code || error?.message || error);
        return false;
    }
}
async function buildMarketPurchasePayload(card, userId, view = (Number(card?.setNumber) === 1 ? 1 : 2)) {
    const quote = quoteMarketCard(card);
    const balance = Number(getOrCreateTcgUser(userId).gems) || 0;
    const affordable = balance >= quote.price;
    const available = quote.entry.stock > 0;
    const priceText = quote.discounted && quote.normalPrice > quote.price
        ? `~~${quote.normalPrice} 💎~~ → **${quote.price} 💎** *(−25 % vitrine)*` : `**${quote.price} 💎**`;
    const embed = new EmbedBuilder().setColor((RARITY_META[card.rarity] || RARITY_META.Commune).color).setTitle(`💎 Acheter ${card.name}`)
        .setDescription(`Carte **${card.id}** · ${card.rarity}${card.isHolo ? ' · Holographique' : ''}${available ? '' : '\n\n⛔ En rupture de stock jusqu’au prochain réassort.'}`)
        .addFields(
            { name: 'Prix de la carte', value: priceText, inline: true },
            { name: 'Stock disponible', value: `**${quote.entry.stock}/${MARKET_STOCK_LIMIT}**`, inline: true },
            { name: '\u200b', value: '\u200b', inline: true },
            { name: 'Ton solde', value: `**${balance} 💎**`, inline: true },
            ...(available ? [{ name: affordable ? 'Solde après achat' : '⚠️ Gemmes manquantes', value: `**${Math.abs(balance - quote.price)} 💎**`, inline: true }] : []),
            { name: '\u200b', value: '\u200b', inline: true }
        );
    const job=marketCardJob(card,420,588,false), proxy=await readMarketProxy(job);
    const files=[];
    if (proxy?.img) {
        const preview=createCanvas(420,588);
        preview.getContext('2d').drawImage(proxy.img,0,0);
        const buffer=preview.toBuffer('image/png');preview.width=preview.height=0;
        files.push(new AttachmentBuilder(buffer,{name:'market_card.png'}));
        embed.setImage('attachment://market_card.png');
    } else embed.addFields({name:'🖼️ Aperçu',value:'Miniature en préparation. Tu peux toujours acheter la carte.'});
    const buttons = [
        new ButtonBuilder().setCustomId(`tcg:marketbuy:${userId}:${card.id}:${view}:${quote.price}`)
            .setLabel(!available ? 'Rupture de stock' : affordable ? 'Confirmer l’achat' : 'Solde insuffisant')
            .setEmoji(available && affordable ? '💎' : '🔒').setStyle(available && affordable ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(!available || !affordable),
        new ButtonBuilder().setCustomId(`tcg:markethistory:${userId}:${card.id}:${view}:7`).setLabel('Évolution du prix').setEmoji('📈').setStyle(ButtonStyle.Secondary),
        ...(!affordable && available ? [new ButtonBuilder().setCustomId(`tcg:convertstart:${userId}:${card.id}:${view}`).setLabel('Convertir des points').setEmoji('♻️').setStyle(ButtonStyle.Primary)] : []),
        new ButtonBuilder().setCustomId(`tcg:marketdismiss:${userId}`).setLabel('Retour au marché').setStyle(ButtonStyle.Secondary)
    ];
    return { embeds: [embed], files, components: [new ActionRowBuilder().addComponents(...buttons)] };
}
async function renderMarketHistoryCanvas(...args) { return require('./render-limiter').limitRender(() => renderMarketHistoryCanvasUnbounded315(...args)); }
async function renderMarketHistoryCanvasUnbounded315(card, rows, allRows, quote, days) {
    const W = 1200, H = 740, canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
    const isSet1 = Number(card.setNumber) === 1;
    const accent = isSet1 ? '#53B8FF' : '#FF002B';
    const showPromo = ['Épique', 'Légendaire', 'Full Art'].includes(card.rarity);
    const background = await loadMarketBackground(isSet1 ? 'Set 1.png' : 'Set 2.png');
    if (background) {
        // Même décor que le marché classique, légèrement assombri pour le graphique.
        ctx.drawImage(background, 0, 0, W, H);
        ctx.fillStyle = 'rgba(5,7,14,.32)'; ctx.fillRect(0, 0, W, H);
        ctx.save(); ctx.strokeStyle = accent; ctx.lineWidth = 3;
        ctx.shadowColor = isSet1 ? 'rgba(83,184,255,.70)' : 'rgba(255,0,24,.88)'; ctx.shadowBlur = 12;
        drawRoundRect(ctx, 18, 14, W - 36, H - 28, 26); ctx.stroke(); ctx.restore();
    } else drawMarketBackdrop(ctx, W, H, isSet1 ? 'set1' : 'set2');
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.font = 'bold 34px "LemonMilk", "Sans"'; ctx.fillStyle = accent;
    ctx.shadowColor = accent; ctx.shadowBlur = 12; ctx.fillText('ÉVOLUTION DU PRIX', W / 2, 60, W - 100); ctx.restore();
    ctx.fillStyle = '#F2F4FF'; ctx.font = 'bold 24px "LemonMilk", "Sans"';
    ctx.fillText(card.name + ' · ' + card.id, W / 2, 105, W - 100);
    const left = 366, right = 1130, top = 207, bottom = 515;
    ctx.fillStyle = 'rgba(8,10,20,.88)'; drawRoundRect(ctx, 318, 140, 843, 438, 22); ctx.fill();
    ctx.strokeStyle = 'rgba(220,230,255,.25)'; ctx.lineWidth = 1.5; drawRoundRect(ctx, 318, 140, 843, 438, 22); ctx.stroke();
    const cardW = 236, cardH = 330, cardX = 43, cardY = 164, cardCenter = cardX + cardW / 2;
    const proxy = await loadMarketCardProxy(card, cardW, cardH, true);
    if (proxy?.img) ctx.drawImage(proxy.img, cardX - proxy.pad, cardY - proxy.pad);
    else drawMissingMarketCard(ctx,cardX,cardY,cardW,cardH,card);
    const rarity=RARITY_META[card.rarity]||RARITY_META.Commune;
    ctx.save();ctx.strokeStyle=rarity.hex;ctx.lineWidth=2.5;ctx.shadowColor=rarity.glow;ctx.shadowBlur=18;
    drawRoundRect(ctx,cardX-3,cardY-3,cardW+6,cardH+6,20);ctx.stroke();ctx.restore();
    ctx.fillStyle = 'rgba(8,10,20,.82)'; drawRoundRect(ctx, 43, 510, 236, 68, 13); ctx.fill();
    ctx.font = 'bold 16px "LemonMilk", "Sans"'; ctx.fillStyle = '#DCE3F4'; ctx.fillText('PRIX ACTUEL', cardCenter, 528, 210);
    ctx.font = 'bold 32px "LemonMilk", "Sans"'; ctx.fillStyle = '#A9DCFF';
    const currentText = String(quote.price), currentWidth = ctx.measureText(currentText).width;
    ctx.textAlign = 'left'; ctx.fillText(currentText, cardCenter - (currentWidth + 32) / 2, 555);
    drawMarketDiamond(ctx, cardCenter + (currentWidth + 32) / 2 - 11, 555, 10, '#53B8FF'); ctx.textAlign = 'center';

    ctx.font = 'bold 15px "LemonMilk", "Sans"';
    ctx.fillStyle = accent; ctx.fillRect(385, 163, 28, 4);
    ctx.fillStyle = '#DCE3F4'; ctx.textAlign = 'left'; ctx.fillText(showPromo ? 'Prix hors promo' : 'Prix du marché', 423, 165);
    if (showPromo) {
        ctx.fillStyle = '#FFD700'; ctx.beginPath(); ctx.arc(675, 165, 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#DCE3F4'; ctx.fillText('Promotion vitrine', 689, 165);
    }
    ctx.textAlign = 'right'; ctx.fillText(days + ' JOURS', 1123, 165);
    if (rows.length) {
        const values = rows.flatMap(p => !showPromo || p.promo === null ? [p.normal] : [p.normal, p.promo]);
        const min = Math.min(...values), max = Math.max(...values);
        const padding = Math.max(1, Math.ceil((max - min) * .08), Math.ceil(max * .025));
        const lo = Math.max(0, min - padding);
        const step = Math.max(1, Math.ceil((max + padding - lo) / 4));
        const hi = lo + step * 4;
        const yFor = n => bottom - (n - lo) / (hi - lo) * (bottom - top);
        const timeFor = d => Date.parse(d + 'T00:00:00Z');
        const first = timeFor(rows[0].day), last = timeFor(rows[rows.length - 1].day);
        const xFor = d => last === first ? (left + right) / 2 : left + (timeFor(d) - first) / (last - first) * (right - left);
        ctx.font = '13px "LemonMilk", "Sans"'; ctx.textAlign = 'right';
        for (let i = 0; i <= 4; i++) {
            const v = lo + i * step, y = yFor(v);
            ctx.strokeStyle = 'rgba(210,225,255,.13)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(right, y); ctx.stroke();
            ctx.fillStyle = '#D0D9EA'; ctx.fillText(String(v), left - 12, y);
        }
        ctx.save(); ctx.strokeStyle = accent; ctx.lineWidth = 3.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.shadowColor = accent; ctx.shadowBlur = 9; ctx.beginPath();
        rows.forEach((p, i) => {
            const x = xFor(p.day), y = yFor(p.normal);
            if (!i || timeFor(p.day) - timeFor(rows[i - 1].day) !== 86400000) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }); ctx.stroke(); ctx.restore();
        for (const p of rows) {
            const x = xFor(p.day);
            ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(x, yFor(p.normal), 4, 0, Math.PI * 2); ctx.fill();
            if (showPromo && p.promo !== null) {
                ctx.save(); ctx.strokeStyle = 'rgba(255,215,0,.60)'; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
                ctx.beginPath(); ctx.moveTo(x, yFor(p.normal)); ctx.lineTo(x, yFor(p.promo)); ctx.stroke(); ctx.restore();
                ctx.save(); ctx.fillStyle = '#FFD700'; ctx.shadowColor = '#FFD700'; ctx.shadowBlur = 9;
                ctx.beginPath(); ctx.arc(x, yFor(p.promo), 6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
            }
        }
        const labelIndices = [...new Set([0, Math.floor((rows.length - 1) / 2), rows.length - 1])];
        ctx.textAlign = 'center'; ctx.fillStyle = '#D0D9EA'; ctx.font = '14px "LemonMilk", "Sans"';
        for (const i of labelIndices) {
            const p = rows[i]; ctx.fillText(p.day.slice(8, 10) + '/' + p.day.slice(5, 7), xFor(p.day), 544);
        }
        if (rows.length === 1) {
            ctx.fillStyle = '#DCE3F4'; ctx.font = '13px "LemonMilk", "Sans"';
            ctx.fillText('Premier relevé disponible', (left + right) / 2, 192);
        }
    } else {
        ctx.textAlign = 'center'; ctx.fillStyle = '#DCE3F4'; ctx.font = '18px "LemonMilk", "Sans"';
        ctx.fillText('Aucun relevé disponible', (left + right) / 2, (top + bottom) / 2);
    }
    const initial = getHoloAdjustedValue(card, MARKET_BASE_PRICES);
    const minimum = allRows.length ? Math.min(...allRows.flatMap(p => !showPromo || p.promo === null ? [p.normal] : [p.normal, p.promo])) : quote.price;
    const stats = [
        ['Prix initial', initial + ' 💎'], ['Minimum relevé (90 j)', minimum + ' 💎'],
        ['Économie actuelle', Math.max(0, initial - quote.price) + ' 💎'], ['Stock', quote.entry.stock + '/' + MARKET_STOCK_LIMIT]
    ];
    stats.forEach(([label, value], i) => {
        const x = 35 + i * 285, w = 275, cx = x + w / 2;
        ctx.fillStyle = 'rgba(8,10,20,.78)'; drawRoundRect(ctx, x, 605, w, 94, 15); ctx.fill();
        ctx.strokeStyle = 'rgba(220,230,255,.24)'; ctx.lineWidth = 1.2; drawRoundRect(ctx, x, 605, w, 94, 15); ctx.stroke();
        ctx.textAlign = 'center'; ctx.font = '15px "LemonMilk", "Sans"'; ctx.fillStyle = '#D0D9EA'; ctx.fillText(label, cx, 630, w - 20);
        ctx.font = 'bold 27px "LemonMilk", "Sans"'; ctx.fillStyle = i === 2 ? '#7AE5A0' : '#F2F4FF';
        if (i < 3) {
            const amount = value.replace(' 💎', ''), tw = ctx.measureText(amount).width;
            ctx.textAlign = 'left'; ctx.fillText(amount, cx - (tw + 26) / 2, 665);
            drawMarketDiamond(ctx, cx + (tw + 26) / 2 - 9, 665, 8, '#53B8FF');
        } else ctx.fillText(value, cx, 665);
    });
    return finishCanvas315(canvas, 'market-price-history.png');
}
async function buildMarketHistoryPayload(card, userId, view, period, preview = false) {
    const days = MARKET_HISTORY_PERIODS.includes(Number(period)) ? Number(period) : 7;
    const today = parisDateKey(), quote = quoteMarketCard(card);
    const history = preview ? (tcgBridge.getTcgData()?.market?.priceHistory || {}) : recordMarketPriceHistory(today);
    const rows = getMarketHistoryRows(history, card.id, today, days);
    const allRows = getMarketHistoryRows(history, card.id, today, MARKET_HISTORY_DAYS);
    const file = await renderMarketHistoryCanvas(card, rows, allRows, quote, days);
    const initial = getHoloAdjustedValue(card, MARKET_BASE_PRICES);
    const change = initial > 0 ? ((quote.price / initial - 1) * 100).toFixed(1).replace('.', ',') : '0';
    const embed = new EmbedBuilder().setColor(Number(card.setNumber) === 1 ? 0x53B8FF : 0xFF002B)
        .setTitle('📈 Évolution du prix · ' + card.name)
        .addFields(
            { name: '💎 Prix actuel', value: `**${quote.price}**`, inline: true },
            { name: '📊 Variation depuis le prix initial', value: `**${change} %**`, inline: true },
            { name: '📅 Période', value: `**${days} jours** · ${rows.length} relevé${rows.length === 1 ? '' : 's'}`, inline: false }
        )
        .setImage('attachment://' + file.name)
        .setFooter({ text: allRows.length ? 'Premier relevé conservé : ' + allRows[0].day.split('-').reverse().join('/') + ' · 90 jours maximum' : 'Historique en cours de constitution' });
    const showPromo = ['Épique', 'Légendaire', 'Full Art'].includes(card.rarity);
    embed.setDescription(showPromo
        ? '-# Le prix de référence est suivi même hors rotation. Les points dorés représentent les promotions de la vitrine.'
        : '-# Le prix de référence est suivi même hors rotation.');
    const periods = new ActionRowBuilder().addComponents(...MARKET_HISTORY_PERIODS.map(n =>
        new ButtonBuilder().setCustomId(`tcg:markethistory:${userId}:${card.id}:${view}:${n}`)
            .setLabel(n + ' jours').setStyle(n === days ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(n === days)));
    const nav = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`tcg:marketpreview:${userId}:${card.id}:${view}`).setLabel('Retour à la carte').setEmoji('↩️').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`tcg:marketdismiss:${userId}`).setLabel('Retour au marché').setStyle(ButtonStyle.Secondary)
    );
    return { embeds: [embed], files: [file], components: [periods, nav] };
}
const RECYCLE_RARITIES315=['Commune','Rare','Épique','Légendaire','Full Art','Négative','Secrète'];
const RECYCLE_EMOJI315=['⚪','🔵','🟣','🟡','🌈','🕳️','✨'];
function recycleSettings315(u){
    const p=u?.progress315?.recycleSettings||{};
    return {set:['all','1','2'].includes(p.set)?p.set:'all',
        protectedRarities:RECYCLE_RARITIES315.filter(r=>Array.isArray(p.protectedRarities)&&p.protectedRarities.includes(r)),
        keep:[1,2,3,4].includes(p.keep)?p.keep:1,
        variant:['all','normal','holo'].includes(p.variant)?p.variant:'all',
        wishlist:p.wishlist===true,flex:p.flex===true};
}
function recyclePlan315(userId,u){
    const prefs=recycleSettings315(u),sandbox=isSandboxId(userId),data=tcgBridge.getTcgData()||{};
    const wished=new Set(),offered=new Map();
    if(prefs.wishlist&&!sandbox)for(const [id,other] of Object.entries(data.users||{})){
        if(id===userId||isSandboxId(id))continue;
        for(const cid of Array.isArray(other?.wishlist)?other.wishlist:[])wished.add(cid);
    }
    // Ne jamais détruire une carte déjà proposée dans un échange actif.
    for(const trade of Object.values(data.activeTrades||{})){
        if(!trade||trade.closed||trade.finalizing)continue;
        for(const cid of Array.isArray(trade.offers?.[userId])?trade.offers[userId]:[])offered.set(cid,(offered.get(cid)||0)+1);
    }
    const rows=[],byRarity={},seen=new Set();let duplicates=0,copies=0,payout=0;
    for(const card of cardCatalog){
        if(!card||seen.has(card.id)||card.isPerso||!isSetAccessible(card.setNumber||DEFAULT_SET_NUMBER,sandbox))continue;
        seen.add(card.id);
        const owned=Number(u.cards?.[card.id]);
        if(!Number.isSafeInteger(owned)||owned<=1)continue;
        duplicates+=owned-1;
        const value=getCardRecycleValue(card);
        if(!Number.isSafeInteger(value)||value<=0)continue;
        if(prefs.set!=='all'&&Number(prefs.set)!==Number(card.setNumber||DEFAULT_SET_NUMBER))continue;
        if(prefs.protectedRarities.includes(card.rarity)||prefs.flex&&u.favoriteCardId===card.id)continue;
        if(prefs.variant==='normal'&&card.isHolo||prefs.variant==='holo'&&!card.isHolo)continue;
        const keep=Math.max(prefs.keep,prefs.wishlist&&wished.has(card.id)?2:1,1+(offered.get(card.id)||0));
        const count=Math.max(0,owned-keep);
        if(!count)continue;
        const row={id:card.id,name:card.name,rarity:card.rarity,holo:Boolean(card.isHolo),count,value,payout:count*value,owned};
        rows.push(row);copies+=count;payout+=row.payout;
        const group=byRarity[card.rarity]||={copies:0,payout:0};group.copies+=count;group.payout+=row.payout;
    }
    rows.sort((a,b)=>String(a.id).localeCompare(String(b.id),'fr',{numeric:true}));
    const protectedCopies=duplicates-copies;
    const hash=require('node:crypto').createHash('sha256').update(JSON.stringify([prefs,duplicates,rows.map(r=>[r.id,r.owned,r.count,r.value])])).digest('hex').slice(0,24);
    return {prefs,rows,byRarity,duplicates,copies,payout,protectedCopies,hash};
}
function recycleCanvas315(u,plan){
    const W=1200,H=710,{canvas,ctx,round,txt}=tcgAnnouncementStyle(W,H,'CENTRE DE RECYCLAGE','REGADEX  •  RECYCLAGE & CONVERSION',{colorful:true});
    const gold=TCG_CANVAS_TEXT_GOLD,blue='#69C5FF',white='#F5F7FF',muted='#C9D8EC';
    const num=n=>(Number(n)||0).toLocaleString('fr-FR');
    const balance=(x,title,value,accent,kind)=>{
        round(x,155,520,206,25,'rgba(9,19,45,.92)',accent,2);
        if(kind==='gem'){ctx.save();ctx.shadowColor=accent;ctx.shadowBlur=15;drawMarketDiamond(ctx,x+260,188,20,accent);ctx.restore();}
        else drawTcgGalleryIcon(ctx,'coin',x+260,188,21,gold);
        txt(title,x+260,235,24,muted,470);
        txt(value,x+260,294,53,accent,470);
        txt(kind==='gem'?'DANS L’INVENTAIRE':'5 PTS  →  1 GEMME',x+260,334,18,muted,470);
    };
    balance(62,'POINTS REGADEX',num(u.points)+' PTS',gold,'coin');
    balance(618,'GEMMES REGADEX',num(u.gems),blue,'gem');
    round(62,382,1076,230,25,'rgba(9,19,45,.94)','#6596D9',2);
    txt('DOUBLONS RECYCLABLES',600,415,25,white,1000);
    ctx.save();ctx.strokeStyle='#46618D';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(600,453);ctx.lineTo(600,571);ctx.stroke();ctx.restore();
    txt(num(plan.copies),330,493,67,gold,460);txt('CARTES À RECYCLER',330,555,22,muted,460);
    txt('+'+num(plan.payout),870,493,67,blue,460);txt('GEMMES POTENTIELLES',870,555,22,muted,460);
    txt(num(plan.protectedCopies)+' DOUBLON'+(plan.protectedCopies===1?'':'S')+' PROTÉGÉ'+(plan.protectedCopies===1?'':'S')+' PAR TES PARAMÈTRES',600,640,21,muted,1080);
    txt('DERNIÈRE COPIE DE CHAQUE CARTE TOUJOURS PROTÉGÉE',600,670,16,white,1080);
    return finishCanvas315(canvas,'regadex_recycle.png');
}
function recycleButton315(uid,action,label,emoji,style=ButtonStyle.Secondary,disabled=false,suffix=''){
    const b=new ButtonBuilder().setCustomId('tcg:'+action+':'+uid+suffix).setLabel(label).setStyle(style).setDisabled(disabled);
    if(emoji)b.setEmoji(emoji);return b;
}
function buildRecycleHub(userId,previewUser=null){
    const u=previewUser||getOrCreateTcgUser(userId),plan=recyclePlan315(userId,u),banner=recycleCanvas315(u,plan);
    const embed=new EmbedBuilder().setColor(0x55aaff).setImage('attachment://'+banner.name)
        .setFooter({text:'Tes paramètres de recyclage sont sauvegardés automatiquement.'});
    return {content:null,embeds:[embed],files:[banner],components:[
        row315(recycleButton315(userId,'convertstart','Convertir','🪙',ButtonStyle.Primary,(Number(u.points)||0)<5),
            recycleButton315(userId,'recycleallask','Recycler','♻️',ButtonStyle.Success,!plan.copies),
            recycleButton315(userId,'recyclesettings','Paramètres','⚙️')),
        row315(recycleButton315(userId,'marketview','Marché','🛍️',ButtonStyle.Secondary,false,':0:Toutes'),buildAccueilButton(userId),buildCloseButton(userId))
    ]};
}
function buildRecycleSettings315(uid,u){
    const plan=recyclePlan315(uid,u),p=plan.prefs;
    const select=(key,placeholder,options,min=1,max=1)=>row315(new StringSelectMenuBuilder().setCustomId('tcg:recyclesetting:'+uid+':'+key)
        .setPlaceholder(placeholder).setMinValues(min).setMaxValues(max).addOptions(options));
    const setOptions=[{label:'Tous les Sets',value:'all',default:p.set==='all'},...['1','2'].filter(n=>isSetAccessible(n,isSandboxId(uid))||p.set===n).map(n=>({label:n==='1'?'Set 1 — Vestiges Regaïens':'Set 2 — Terreurs Obscures',value:n,default:p.set===n}))];
    const embed=new EmbedBuilder().setColor(0x55aaff).setTitle('⚙️ Paramètres de recyclage')
        .setDescription('Tes choix sont enregistrés immédiatement et s’appliquent à chaque recyclage automatique. La dernière copie reste toujours protégée.')
        .addFields(
            {name:'📚 Sets concernés',value:p.set==='all'?'Tous les Sets':'Set '+p.set,inline:true},
            {name:'📦 Exemplaires à conserver',value:p.keep+' par carte',inline:true},
            {name:'🛡️ Raretés protégées',value:p.protectedRarities.join(' • ')||'Aucune',inline:false},
            {name:'✨ Variantes à recycler',value:{all:'Toutes',normal:'Classiques uniquement',holo:'Holos uniquement'}[p.variant],inline:true},
            {name:'🤝 Protection Wishlist',value:p.wishlist?'Activée':'Désactivée',inline:true},
            {name:'⭐ Protection Flex',value:p.flex?'Activée':'Désactivée',inline:true},
            {name:'♻️ Résultat avec ces paramètres',value:'**'+plan.copies+' doublon(s)** • **+'+plan.payout+' 💎**\n'+plan.protectedCopies+' doublon(s) protégés',inline:false})
        .setFooter({text:'Les cartes proposées dans un échange actif sont aussi réservées.'});
    return {content:null,embeds:[embed],files:[],components:[
        select('set','Sets concernés',setOptions),
        select('rarities','Raretés protégées (0 à 7)',RECYCLE_RARITIES315.map((r,i)=>({label:r,value:r,emoji:RECYCLE_EMOJI315[i],default:p.protectedRarities.includes(r)})),0,7),
        select('keep','Exemplaires à conserver',[1,2,3,4].map(n=>({label:n+' exemplaire(s) — '+(n-1)+' doublon(s) conservés',value:String(n),default:p.keep===n}))),
        select('variant','Variantes à recycler',[['all','Toutes les cartes'],['normal','Cartes classiques uniquement'],['holo','Cartes Holo uniquement']].map(([value,label])=>({label,value,default:p.variant===value}))),
        row315(recycleButton315(uid,'recyclewish','Wishlist','🤝',p.wishlist?ButtonStyle.Success:ButtonStyle.Secondary),
            recycleButton315(uid,'recycleflex','Flex','⭐',p.flex?ButtonStyle.Success:ButtonStyle.Secondary),
            recycleButton315(uid,'recyclereset','Réinitialiser','🔄',ButtonStyle.Danger),
            recycleButton315(uid,'recycletariffs','Tarifs','📊'),
            recycleButton315(uid,'recyclehub','Retour','↩️'))
    ]};
}
function buildRecycleTariffs315(uid){
    const embed=new EmbedBuilder().setColor(0x55aaff).setTitle('📊 Tarifs du recyclage')
        .setDescription(RECYCLE_RARITIES315.map((r,i)=>RECYCLE_EMOJI315[i]+' '+r+' : **'+getCardRecycleValue({rarity:r,isHolo:false})+' 💎**'+(i<5?' • Holo : **'+getCardRecycleValue({rarity:r,isHolo:true})+' 💎**':'')).join('\n')+
            '\n\n**Conversion : 5 pts → 1 💎**\nLes cartes secrètes peuvent être recyclées mais ne sont pas vendues au marché. Conversion et recyclage irréversibles.');
    return {content:null,embeds:[embed],files:[],components:[row315(recycleButton315(uid,'recyclesettings','Retour','↩️'))]};
}
function buildRecycleConfirmation315(uid,u,plan,nonce,detailPage=null){
    const suffix=':'+nonce+':'+plan.hash;
    const embed=new EmbedBuilder().setColor(0x55aaff).setTitle(detailPage===null?'♻️ Confirmation du recyclage':'📋 Cartes à recycler')
        .addFields({name:'Cartes à recycler',value:'**'+plan.copies+'**',inline:true},{name:'Doublons protégés',value:'**'+plan.protectedCopies+'**',inline:true},
            {name:'Solde actuel',value:(Number(u.gems)||0)+' 💎',inline:true},{name:'Gains du recyclage',value:'**+'+plan.payout+' 💎**',inline:true},{name:'Nouveau solde',value:'**'+((Number(u.gems)||0)+plan.payout)+' 💎**',inline:true})
        .setFooter({text:'Action irréversible • Les cartes protégées restent dans ton inventaire.'});
    const rows=[];
    if(detailPage!==null){
        const pageCount=Math.max(1,Math.ceil(plan.rows.length/8)),page=Math.max(0,Math.min(pageCount-1,Math.floor(Number(detailPage)||0)));
        embed.setDescription(plan.rows.slice(page*8,page*8+8).map(r=>'**'+r.id+' — '+String(r.name).slice(0,65)+'**'+(r.holo?' (Holo)':'')+' • '+r.count+' × '+r.value+' 💎 = **'+r.payout+' 💎**').join('\n')+'\n\nPage '+(page+1)+'/'+pageCount);
        rows.push(row315(recycleButton315(uid,'recycledetails','Précédent','⬅️',ButtonStyle.Secondary,page===0,suffix+':'+Math.max(0,page-1)+':prev'),
            recycleButton315(uid,'recycledetails','Suivant','➡️',ButtonStyle.Secondary,page>=pageCount-1,suffix+':'+Math.min(pageCount-1,page+1)+':next'),
            recycleButton315(uid,'recyclesummary','Récapitulatif','↩️',ButtonStyle.Secondary,false,suffix)));
    }else{
        embed.setDescription('Vérifie les gains et les cartes concernées avant de confirmer. Les protections sont revérifiées au moment du recyclage.');
    }
    rows.push(row315(...(detailPage===null?[recycleButton315(uid,'recycledetails','Voir les cartes','📋',ButtonStyle.Secondary,false,suffix+':0')]:[]),
        recycleButton315(uid,'recycleapply','Confirmer','✅',ButtonStyle.Success,!plan.copies,suffix),recycleButton315(uid,'recyclehub','Annuler','❌',ButtonStyle.Danger)));
    return {content:null,embeds:[embed],components:rows,files:[]};
}

// ==========================================
//   CATALOGUE & SCAN AUTOMATIQUE (MULTI-SETS)
// ==========================================

const TCG_ROOT = path.resolve(process.cwd(), 'TCG');
const TCG_ASSETS_DIR = path.join(TCG_ROOT, 'Assets');
const TCG_SET1_DIR = path.join(TCG_ROOT, 'Set 1');
const TCG_PERSO_DIR = path.join(TCG_ROOT, 'Cartes Perso');
const TCG_PROXIES_DIR = path.join(TCG_ROOT, 'Proxies'); // Volume persistant (/app/TCG/Proxies)

const PROXY_TTL_MS = 2 * 60 * 1000; // Micro-cache RAM éphémère de 2 min sur les miniatures uniquement
const PROXY_MAX_RAM_ITEMS = 120;

let cardCatalog = [];
let cardById = new Map();
let cardByNumCode = new Map();
let persoCatalog = [];
let persoById = new Map();
let persoByNumValue = new Map();

function getCardByIdAny(id) {
    if (!id) return null;
    return cardById.get(id) || persoById.get(id) || null;
}
let setAssets = {}; // [SET 2] Map setNumber -> { openingGif, boosterPng, eventBanner, logo }
let assetPaths = {
    openingGif: null,
    openThumbnail: null,
    mysteryCard: null,
    boosterPng: null,
    eventBanner: null,
    set1Logo: null,
    bgW: null,
    bgB: null
};

// Les miniatures déjà redimensionnées (avec lueur/ombre pré-cuites) sont stockées sur disque dans TCG/Proxies (volume Coolify).
// En RAM, on ne garde que les 2 fonds 900p, les buffers récurrents et un micro-cache TTL des proxies
// vidé automatiquement après 2 minutes d'inactivité (0 Mo gardés au repos).
const bgCanvases = new Map();     // 'W' | 'B' -> fond pré-redimensionné en 1600x900
const proxyRamCache = new Map();  // proxyPath -> Image miniature (éphémère)
const proxyInFlight = new Map();  // proxyPath -> Promise<{img, pad}|null> (anti double-génération)
let proxyRamClearTimer = null;
let lastProxyWriteError = null;
let proxyWarmupRunning = false;
const hotBuffers = new (require('./bounded-cache.js').BoundedCache)(64,32*1024*1024,b=>b.length);     // buffers des pièces jointes les plus envoyées
const boostersEnCours = new Set();
let boosterShutdown = false;
const openingTasks = new Set();
const boosterSessions = new Map(); // messageId -> session
const pendingFocusChoices = new Map(); // userId -> sélection Focus en attente
const focusConfirmationsEnCours = new Set();
const FOCUS_CHOICE_TIMEOUT_MS = 60 * 1000;

const pendingHalfCooldownChoices = new Map();
const HALF_COOLDOWN_CHOICE_TIMEOUT_MS = 60 * 1000;
const pendingConfirms = new Map(); // confirmId -> payload
const binderReturnStates = new Map(); // binderMsgId -> { ownerId, viewerId, setNumber, category, perPageMode, page, sortMode, rarityFilter, ownedOnly, fromHub, expiresAt }
const pullChanceSessions = new Map(); // sessionId -> { targetKey, cardId, mult, cardPage, createdAt }
const punitionSessions = new Map(); // sessionId -> { targetUserId, createdAt }
const notifTimers = new Map(); // userId -> Timeout

const TRADE_FREE_WINDOW_MS = 5 * 60 * 1000;
let tradeFreeModeUntil = 0;

function isTradeFreeModeActive() {
    return Date.now() < tradeFreeModeUntil;
}

function normalizeText(str) {
    return String(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();
}

function findExistingFile(dir, candidates) {
    if (!fs.existsSync(dir)) return null;
    for (const name of candidates) {
        const full = path.join(dir, name);
        if (fs.existsSync(full)) return full;
    }
    try {
        const files = fs.readdirSync(dir);
        const normalizedFiles = new Map();
        for (const file of files) {
            const key = normalizeText(file);
            if (!normalizedFiles.has(key)) normalizedFiles.set(key, file);
        }
        for (const cand of candidates) {
            const match = normalizedFiles.get(normalizeText(cand));
            if (match) return path.join(dir, match);
        }
    } catch (err) { if (err?.code !== 'ENOENT') console.warn('[TCG] Recherche de fichier impossible :', dir, err); }
    return null;
}

function findSubdir(parentDir, candidates) {
    if (!fs.existsSync(parentDir)) return null;
    for (const name of candidates) {
        const full = path.join(parentDir, name);
        if (fs.existsSync(full) && fs.statSync(full).isDirectory()) return full;
    }
    try {
        const entries = fs.readdirSync(parentDir, { withFileTypes: true }).filter(e => e.isDirectory());
        const normalizedDirs = new Map();
        for (const entry of entries) {
            const key = normalizeText(entry.name);
            if (!normalizedDirs.has(key)) normalizedDirs.set(key, entry.name);
        }
        for (const cand of candidates) {
            const match = normalizedDirs.get(normalizeText(cand));
            if (match) return path.join(parentDir, match);
        }
    } catch (err) { if (err?.code !== 'ENOENT') console.warn('[TCG] Recherche de dossier impossible :', parentDir, err); }
    return null;
}

function parseCardFilename(filename, category, folderRarity, setNumber = DEFAULT_SET_NUMBER) {
    if (!filename.toLowerCase().endsWith('.png')) return null;
    const match = filename.match(/^(?:(Ø)(\d+)|(S)(\d+)|(\d+))(?:\s*-\s*|\s+)(.+)\.png$/iu);
    if (!match) return null;

    const isNegative = Boolean(match[1]);
    const isSecret = Boolean(match[3]);
    const numValue = parseInt(isNegative ? match[2] : (isSecret ? match[4] : match[5]), 10);
    const numCode = isNegative ? `Ø${numValue}` : (isSecret ? `S${numValue}` : `${numValue}`);
    const rawName = match[6].trim();
    const isHolo = /\bholo$/i.test(rawName);
    const baseName = rawName.replace(/\s+holo$/i, '').trim();

    let displayName = isHolo
        ? rawName.replace(/\bholo$/i, 'Holographique')
        : rawName;

    // Afficher explicitement "Négative" sans modifier le nom de base.
    if (isNegative && !/\bnégative$/i.test(displayName)) {
        displayName += ' Négative';
    }

    let rarity = isSecret ? 'Secrète' : folderRarity;
    if (!isSecret && folderRarity === 'Full Art & Négative') {
        rarity = isNegative ? 'Négative' : 'Full Art';
    }

    if (isNegative && folderRarity !== 'Full Art & Négative') return null;
    if (isSecret && folderRarity !== 'Secrète') return null;

    const sortIndex = (setNumber * 100000) + (isSecret ? 90000 + numValue : (isNegative ? 1000 + numValue : numValue));
    const id = `${setNumber}-${numCode}`;

    return {
        id,
        setNumber,
        numCode,
        numValue,
        sortIndex,
        name: displayName,
        baseName,
        normalizedName: normalizeText(rawName),
        normalizedDisplayName: normalizeText(displayName),
        normalizedBaseName: normalizeText(baseName),
        category,
        rarity,
        isHolo,
        isNegative,
        isSecret,
        holoCounterpartId: null,
        baseCounterpartId: null,
        negativeCounterpartId: null,
        filePath: null,
        filename
    };
}

function parsePersoCardFilename(filename, fallbackNumValue = null) {
    const normalizedFile = String(filename || '').normalize('NFC');
    const extMatch = normalizedFile.match(/\.(png|jpe?g|webp)$/i);
    if (!extMatch) return null;
    const baseWithoutExt = normalizedFile.slice(0, -extMatch[0].length).trim();
    if (!baseWithoutExt) return null;

    const match = baseWithoutExt.match(/^sp[eé]\s*[-]?\s*(\d+)(?:(?:\s*-\s*|\s+)(.+))?$/iu);
    let rawDigits;
    let numValue;
    let rawName;

    if (match) {
        rawDigits = match[1];
        numValue = parseInt(rawDigits, 10);
        if (!Number.isFinite(numValue) || numValue <= 0) return null;
        rawName = (match[2] || `Spé-${rawDigits}`).trim();
    } else if (Number.isInteger(fallbackNumValue) && fallbackNumValue > 0) {
        numValue = fallbackNumValue;
        rawDigits = String(numValue).padStart(2, '0');
        rawName = baseWithoutExt;
    } else {
        return null;
    }

    const id = `Spé-${rawDigits}`;

    return {
        id,
        setNumber: 'perso',
        numCode: id,
        numValue,
        sortIndex: 9000000 + numValue,
        name: rawName,
        baseName: rawName,
        normalizedName: normalizeText(rawName),
        normalizedDisplayName: normalizeText(rawName),
        normalizedBaseName: normalizeText(rawName),
        category: 'Cartes Perso',
        rarity: 'Personnalisée',
        isPerso: true,
        isHolo: false,
        isNegative: false,
        holoCounterpartId: null,
        baseCounterpartId: null,
        negativeCounterpartId: null,
        filePath: null,
        filename
    };
}

async function scanSet1Cards(client = null) {
    const missingAssets = [];
    const missingCards = [];
    const unrecognizedFiles = [];
    const duplicateCodes = [];
    const orphanHolos = [];

    const newSetAssets = {};
    for (const setCfg of getActiveSets()) {
        const setDir = path.join(TCG_ROOT, setCfg.folderName);
        const setAssetsSub = findSubdir(TCG_ASSETS_DIR, [setCfg.folderName]) || path.join(TCG_ASSETS_DIR, setCfg.folderName);
        const sNum = setCfg.number;

        const assetsForSet = {
            openingGif: findExistingFile(TCG_ASSETS_DIR, [`Ouverture Set ${sNum}.gif`]) || findExistingFile(setDir, [`Ouverture Set ${sNum}.gif`]),
            boosterPng: findExistingFile(TCG_ASSETS_DIR, [`Booster Set ${sNum}.png`]) || findExistingFile(setDir, [`Booster Set ${sNum}.png`]),
            eventBanner: findExistingFile(setDir, [`Event banner Set ${sNum}.png`]) || findExistingFile(TCG_ASSETS_DIR, [`Event banner Set ${sNum}.png`]),
            logo: findExistingFile(setDir, ['Logo.png']) || findExistingFile(setAssetsSub, ['Logo.png'])
        };
        newSetAssets[sNum] = assetsForSet;

        if (!assetsForSet.openingGif) missingAssets.push(`TCG/Assets/Ouverture Set ${sNum}.gif`);
        if (!assetsForSet.boosterPng) missingAssets.push(`TCG/Assets/Booster Set ${sNum}.png`);
        if (!assetsForSet.eventBanner) missingAssets.push(`TCG/${setCfg.folderName}/Event banner Set ${sNum}.png`);
        if (!assetsForSet.logo) missingAssets.push(`TCG/${setCfg.folderName}/Logo.png`);
    }
    setAssets = newSetAssets;

    assetPaths = {
        openingGif: setAssets[1]?.openingGif || null,
        openThumbnail: findExistingFile(TCG_ASSETS_DIR, ['!open.png']),
        mysteryCard: findExistingFile(TCG_ASSETS_DIR, ['Carte mystère.png', 'Carte mystere.png']),
        boosterPng: setAssets[1]?.boosterPng || null,
        eventBanner: setAssets[1]?.eventBanner || null,
        set1Logo: setAssets[1]?.logo || null,
        bgW: findExistingFile(TCG_ASSETS_DIR, [
            'Background RegaDex W.jpg', 'Background RegaDex W.jpeg', 'Background RegaDex W.png',
            'Background Readex W.jpg', 'Background Readex W.jpeg', 'Background Readex W.png'
        ]),
        bgB: findExistingFile(TCG_ASSETS_DIR, [
            'Background RegaDex B.jpg', 'Background RegaDex B.jpeg', 'Background RegaDex B.png',
            'Background Readex B.jpg', 'Background Readex B.jpeg', 'Background Readex B.png'
        ])
    };

    // Les fonds source sont réduits une seule fois en 1600x900 puis libérés.
    bgCanvases.clear();
    await Promise.all([getBackground('W'), getBackground('B')]);

    if (!assetPaths.mysteryCard) missingAssets.push('TCG/Assets/Carte mystère.png');
    if (!assetPaths.bgW) missingAssets.push('TCG/Assets/Background RegaDex W.jpg (ou .png)');
    if (!assetPaths.bgB) missingAssets.push('TCG/Assets/Background RegaDex B.jpg (ou .png)');

    const newCatalog = [];
    const newById = new Map();
    const newByNumCode = new Map();

    const rarityFolders = [
        { key: 'Commune', candidates: ['Commune', 'Communes'] },
        { key: 'Rare', candidates: ['Rare', 'Rares'] },
        { key: 'Épique', candidates: ['Épique', 'Epique', 'Épiques', 'Epiques'] },
        { key: 'Légendaire', candidates: ['Légendaire', 'Legendaire', 'Légendaires', 'Legendaires'] },
        { key: 'Full Art & Négative', candidates: ['Full Art & Négative', 'Full Art & Négatives', 'Full Art & Negative', 'Full Art & Negatives'] },
        { key: 'Secrète', candidates: ['Secrète', 'Secrètes', 'Secrete', 'Secretes'] }
    ];

    // [SET 2] Boucle dynamique sur tous les sets activés dans SETS_CONFIG
    for (const setCfg of getActiveSets()) {
        const setDir = path.join(TCG_ROOT, setCfg.folderName);
        if (!fs.existsSync(setDir)) {
            unrecognizedFiles.push(`Dossier Set manquant : TCG/${setCfg.folderName}`);
            continue;
        }

        for (const cat of CATEGORIES) {
            const catDir = findSubdir(setDir, [cat]);
            if (!catDir) {
                unrecognizedFiles.push(`Dossier catégorie manquant : TCG/${setCfg.folderName}/${cat}`);
                continue;
            }

            for (const rf of rarityFolders) {
                const rarDir = findSubdir(catDir, rf.candidates);
                if (!rarDir) {
                    if (rf.key === 'Secrète' && !setCfg.expectedSecret) continue;
                    unrecognizedFiles.push(`Dossier rareté manquant : TCG/${setCfg.folderName}/${cat}/${rf.key}`);
                    continue;
                }

                const files = fs.readdirSync(rarDir).filter(f => !f.startsWith('.'));
                for (const file of files) {
                    const fullPath = path.join(rarDir, file);
                    if (fs.statSync(fullPath).isDirectory()) continue;

                    const parsed = parseCardFilename(file, cat, rf.key, setCfg.number);
                    if (!parsed) {
                        unrecognizedFiles.push(`TCG/${setCfg.folderName}/${cat}/${path.basename(rarDir)}/${file}`);
                        continue;
                    }
                    parsed.filePath = fullPath;

                    if (newById.has(parsed.id)) {
                        duplicateCodes.push(`${parsed.id} (${file} vs ${newById.get(parsed.id).filename})`);
                        continue;
                    }

                    newCatalog.push(parsed);
                    newById.set(parsed.id, parsed);
                    newByNumCode.set(parsed.id.toUpperCase(), parsed);
                    if (!newByNumCode.has(parsed.numCode.toUpperCase())) {
                        newByNumCode.set(parsed.numCode.toUpperCase(), parsed);
                    }
                }
            }
        }

        // Lier chaque carte Holo à sa version normale (au sein du même Set)
        const setCards = newCatalog.filter(c => c.setNumber === setCfg.number);
        for (const card of setCards) {
            if (!card.isHolo) continue;
            const baseMatch = setCards.find(c =>
                !c.isHolo &&
                !c.isNegative &&
                c.category === card.category &&
                c.rarity === card.rarity &&
                c.normalizedBaseName === card.normalizedBaseName
            );
            if (baseMatch) {
                card.baseCounterpartId = baseMatch.id;
                baseMatch.holoCounterpartId = card.id;
            } else {
                orphanHolos.push(`${card.id} - ${card.name} (${card.category}/${card.rarity})`);
            }
        }

        // Lier chaque carte Full Art à sa version Négative correspondante (au sein du même Set)
        const cleanVariantName = (str) => normalizeText(str)
            .replace(/\b(full\s*art|negatives?|négatives?)\b/g, '')
            .replace(/\s+/g, ' ')
            .trim();
        for (const card of setCards) {
            if (card.rarity !== 'Full Art' || card.isNegative || card.isHolo) continue;
            const negMatch =
                setCards.find(c => c.isNegative && c.rarity === 'Négative' && c.category === card.category && c.normalizedBaseName === card.normalizedBaseName) ||
                setCards.find(c => c.isNegative && c.rarity === 'Négative' && c.normalizedBaseName === card.normalizedBaseName) ||
                setCards.find(c => c.isNegative && c.rarity === 'Négative' && c.category === card.category && cleanVariantName(c.baseName) === cleanVariantName(card.baseName)) ||
                setCards.find(c => c.isNegative && c.rarity === 'Négative' && cleanVariantName(c.baseName) === cleanVariantName(card.baseName));
            if (negMatch) {
                card.negativeCounterpartId = negMatch.id;
            }
        }

        // Vérifier le nombre attendu de cartes classiques + négatives pour ce Set
        for (let i = 1; i <= setCfg.expectedClassic; i++) {
            const expectedId = `${setCfg.number}-${i}`;
            if (!newById.has(expectedId)) missingCards.push(expectedId);
        }
        for (let i = 1; i <= setCfg.expectedNegative; i++) {
            const expectedId = `${setCfg.number}-Ø${i}`;
            if (!newById.has(expectedId)) missingCards.push(expectedId);
        }
        for (let i = 1; i <= (setCfg.expectedSecret || 0); i++) {
            const expectedId = `${setCfg.number}-S${i}`;
            if (!newById.has(expectedId)) missingCards.push(expectedId);
        }
    }

    const newPersoCatalog = [];
    const newPersoById = new Map();
    const newPersoByNumValue = new Map();
    const resolvedPersoDir = findSubdir(TCG_ROOT, ['Cartes Perso', 'Cartes perso', 'CartesPerso']) || TCG_PERSO_DIR;
    if (fs.existsSync(resolvedPersoDir)) {
        const persoFiles = fs.readdirSync(resolvedPersoDir)
            .filter(f => !f.startsWith('.'))
            .filter(f => {
                try { return !fs.statSync(path.join(resolvedPersoDir, f)).isDirectory(); } catch { return false; }
            })
            .sort((a, b) => a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' }));

        const data = getStoreData();
        if (!data.persoCardRegistry || typeof data.persoCardRegistry !== 'object') {
            data.persoCardRegistry = {};
        }
        const registry = data.persoCardRegistry;
        let registryChanged = false;
        const unnumberedFiles = [];

        for (const file of persoFiles) {
            const fullPath = path.join(resolvedPersoDir, file);
            const parsed = parsePersoCardFilename(file);
            if (!parsed) {
                if (/\.(png|jpe?g|webp)$/i.test(file)) {
                    unnumberedFiles.push(file);
                } else {
                    unrecognizedFiles.push(`TCG/Cartes Perso/${file}`);
                }
                continue;
            }
            parsed.filePath = fullPath;

            if (newPersoByNumValue.has(parsed.numValue)) {
                duplicateCodes.push(`${parsed.id} (${file} vs ${newPersoByNumValue.get(parsed.numValue).filename})`);
                continue;
            }

            const regKey = file.normalize('NFC');
            if (registry[regKey] !== parsed.numValue) {
                registry[regKey] = parsed.numValue;
                registryChanged = true;
            }

            newPersoCatalog.push(parsed);
            newPersoById.set(parsed.id, parsed);
            newPersoByNumValue.set(parsed.numValue, parsed);
        }

        const reservedByOtherUnnumbered = new Set();
        for (const f of unnumberedFiles) {
            const k = f.normalize('NFC');
            const savedNum = Number(registry[k]);
            if (Number.isInteger(savedNum) && savedNum > 0 && !newPersoByNumValue.has(savedNum)) {
                reservedByOtherUnnumbered.add(savedNum);
            }
        }

        for (const file of unnumberedFiles) {
            const fullPath = path.join(resolvedPersoDir, file);
            const regKey = file.normalize('NFC');
            let assignedNum = Number(registry[regKey]);

            if (!Number.isInteger(assignedNum) || assignedNum <= 0 || newPersoByNumValue.has(assignedNum)) {
                assignedNum = 1;
                while (newPersoByNumValue.has(assignedNum) || reservedByOtherUnnumbered.has(assignedNum)) {
                    assignedNum++;
                }
                registry[regKey] = assignedNum;
                reservedByOtherUnnumbered.add(assignedNum);
                registryChanged = true;
            }

            const parsed = parsePersoCardFilename(file, assignedNum);
            if (!parsed) {
                unrecognizedFiles.push(`TCG/Cartes Perso/${file}`);
                continue;
            }
            parsed.filePath = fullPath;

            newPersoCatalog.push(parsed);
            newPersoById.set(parsed.id, parsed);
            newPersoByNumValue.set(parsed.numValue, parsed);
        }

        if (registryChanged) {
            tcgBridge.demanderSauvegarde();
        }
    }
    newPersoCatalog.sort((a, b) => a.numValue - b.numValue);

    newCatalog.sort((a, b) => a.sortIndex - b.sortIndex);
    cardCatalog = newCatalog;
    cardById = newById;
    cardByNumCode = newByNumCode;
    initializeFirstDiscoveryRegistry();
    persoCatalog = newPersoCatalog;
    persoById = newPersoById;
    persoByNumValue = newPersoByNumValue;
    marketStaticCanvases.clear();
    proxyRamCache.clear();
    if (proxyRamClearTimer) {
        clearTimeout(proxyRamClearTimer);
        proxyRamClearTimer = null;
    }
    hotBuffers.clear();
    try { prepareArcadeProxies(); } catch(error) { console.warn('[RegaDex] Préparation Arcade :',error); }
    try { prepareCollectionProxies(); } catch(error) { console.warn('[RegaDex] Préparation collections :',error); }

    const expectedTotal = getActiveSets().reduce((total, setCfg) => total + setCfg.totalExpected, 0);
    console.log(`🃏 RegaDex scanné : ${cardCatalog.length}/${expectedTotal} cartes reconnues (+ ${persoCatalog.length} carte(s) perso).`);

    const hasProblem =
        missingAssets.length > 0 ||
        missingCards.length > 0 ||
        unrecognizedFiles.length > 0 ||
        duplicateCodes.length > 0 ||
        orphanHolos.length > 0;

    if (client && hasProblem) {
        const alertChan = await client.channels.fetch(TCG_TEST_CHANNEL_ID).catch(() => null);
        if (alertChan) {
            const lines = [];
            if (missingAssets.length > 0) lines.push(`**🖼️ Assets manquants (${missingAssets.length}) :**\n${missingAssets.map(x => `• \`${x}\``).join('\n')}`);
            if (missingCards.length > 0) lines.push(`**🃏 Cartes manquantes (${missingCards.length}) :**\n\`${missingCards.join('`, `')}\``);
            if (unrecognizedFiles.length > 0) lines.push(`**❓ Fichiers non reconnus (${unrecognizedFiles.length}) :**\n${unrecognizedFiles.slice(0, 15).map(x => `• \`${x}\``).join('\n')}${unrecognizedFiles.length > 15 ? `\n*...et ${unrecognizedFiles.length - 15} autre(s)*` : ''}`);
            if (duplicateCodes.length > 0) lines.push(`**⚠️ Numéros en doublon (${duplicateCodes.length}) :**\n${duplicateCodes.map(x => `• ${x}`).join('\n')}`);
            if (orphanHolos.length > 0) lines.push(`**✨ Holos sans carte de base (${orphanHolos.length}) :**\n${orphanHolos.map(x => `• ${x}`).join('\n')}`);

            const embed = new EmbedBuilder()
                .setColor(0xe74c3c)
                .setTitle('⚠️ Rapport d\'intégrité RegaDex (Démarrage)')
                .setDescription(lines.join('\n\n').slice(0, 4000))
                .setFooter({ text: `Cartes valides chargées : ${cardCatalog.length}/${expectedTotal}` })
                .setTimestamp();

            await alertChan.send({ content: `<@${EPSYS_ID}>`, embeds: [embed] }).catch(() => {});
        }
    }

    return {
        total: cardCatalog.length,
        missingAssets,
        missingCards,
        unrecognizedFiles,
        duplicateCodes,
        orphanHolos
    };
}

function getTcgCardsCount() {
    return cardCatalog.length;
}

const MAX_RECENT_OPENINGS = 20;

function recordRecentOpeningTcg(entry) {
    if (!entry || isSandboxId(entry.userId)) return false;

    if (
        typeof entry.messageId !== 'string' ||
        !entry.messageId.trim()
    ) {
        console.warn(
            '[RegaDex] Historique : ouverture ignorée, messageId invalide.'
        );
        return false;
    }

    try {
        const data = getStoreData();

        const previousOpenings = Array.isArray(data.recentOpenings)
            ? data.recentOpenings
            : [];

        const updatedOpenings = previousOpenings
            .filter(o =>
                o &&
                typeof o === 'object' &&
                typeof o.messageId === 'string' &&
                o.messageId !== entry.messageId
            );

        updatedOpenings.unshift(entry);

        data.recentOpenings = updatedOpenings
            .sort((a, b) =>
                (Number(b.timestamp) || 0) -
                (Number(a.timestamp) || 0)
            )
            .slice(0, MAX_RECENT_OPENINGS);

        try {
            tcgBridge.demanderSauvegarde();
        } catch (saveError) {
            console.error(
                `[RegaDex] Historique enregistré en mémoire mais demande de sauvegarde échouée pour ${entry.messageId} :`,
                saveError
            );

            return false;
        }

        return true;
    } catch (err) {
        console.error(
            `[RegaDex] Impossible d'enregistrer l'ouverture ${entry.messageId} dans l'historique :`,
            err
        );

        return false;
    }
}

function parseRecapEmbedToOpening(msg, guild, botId) {
    if (!msg || msg.author?.id !== botId || !Array.isArray(msg.embeds) || msg.embeds.length === 0) return null;
    const recapEmbed = msg.embeds.find(e =>
        (typeof e?.title === 'string' && e.title.startsWith('📊 Récapitulatif du Booster')) ||
        (typeof e?.title === 'string' && e.title.includes('RÉCAPITULATIF') && e.title.includes('GOD PACK'))
    );
    if (!recapEmbed || !recapEmbed.description) return null;

    const authorTitle = recapEmbed.author?.name || '';
    const mName = authorTitle.match(/^Booster\s+.+?\s+de\s+(.+)$/i);
    const displayName = mName ? mName[1].trim() : 'Membre inconnu';

    let userId = null;
    if (guild?.members?.cache) {
        const lowerName = displayName.toLowerCase();
        const memberMatch = guild.members.cache.find(m =>
            (m.displayName && m.displayName.toLowerCase() === lowerName) ||
            (m.user?.username && m.user.username.toLowerCase() === lowerName)
        );
        if (memberMatch) userId = memberMatch.id;
    }

    const cards = [];
    for (const line of recapEmbed.description.split('\n')) {
        const mCard = line.trim().match(/^\S+\s+\*\*([^*]+)\*\*\s+—\s+\*\*(.+?)\*\*\s+\(\*([^*]+)\*\)\s+•\s+(.+)$/);
        if (mCard) {
            const cardId = mCard[1].trim();
            const catalogCard = cardById.get(cardId);
            cards.push({
                id: cardId,
                name: catalogCard?.name || mCard[2].trim(),
                rarity: catalogCard?.rarity || mCard[3].trim(),
                isHolo: Boolean(catalogCard?.isHolo),
                isNew: mCard[4].includes('Nouvelle')
            });
        }
        if (cards.length >= 5) break;
    }
    if (cards.length === 0) return null;

    const desc = recapEmbed.description;
    return {
        userId,
        displayName,
        channelId: msg.channelId,
        messageId: msg.id,
        timestamp: msg.createdTimestamp,
        isGodPack: Boolean(recapEmbed.title?.includes('GOD PACK') || desc.includes('GOD PACK DÉCROCHÉ')),
        luckyUsed: desc.includes('Booster Chanceux appliqué'),
        pityUsed: desc.includes('Pity appliquée'),
        cards
    };
}

async function backfillRecentOpeningsTcg(client) {
    try {
        if (!client) return;

        const data = getStoreData();

        // Compatibilité avec les sauvegardes anciennes
        // ou les historiques partiellement corrompus.
        if (!Array.isArray(data.recentOpenings)) {
            data.recentOpenings = [];
        }

        data.recentOpenings = data.recentOpenings.filter(
            entry =>
                entry &&
                typeof entry === 'object' &&
                typeof entry.messageId === 'string' &&
                entry.messageId.length > 0
        );

        if (data.recentOpenings.length >= MAX_RECENT_OPENINGS) {
            return;
        }

        const ch = client.channels.cache.get(TCG_CHANNEL_ID)
            || await client.channels.fetch(TCG_CHANNEL_ID).catch(() => null);
        if (!ch) return;

        const guild = ch.guild || client.guilds.cache.get(GUILD_ID) || null;
        const existingIds = new Set(data.recentOpenings.map(o => o.messageId));
        const found = [];

        let beforeId = undefined;
        for (let page = 0; page < 4; page++) {
            const batch = await ch.messages.fetch({ limit: 100, before: beforeId }).catch(() => null);
            if (!batch || batch.size === 0) break;

            for (const msg of batch.values()) {
                if (existingIds.has(msg.id)) continue;
                const parsed = parseRecapEmbedToOpening(msg, guild, client.user.id);
                if (parsed) {
                    found.push(parsed);
                    existingIds.add(msg.id);
                }
            }

            if (data.recentOpenings.length + found.length >= MAX_RECENT_OPENINGS) break;
            beforeId = batch.last()?.id;
            if (!beforeId) break;
        }

        if (found.length > 0) {
            data.recentOpenings = [...data.recentOpenings, ...found]
                .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
                .slice(0, MAX_RECENT_OPENINGS);
            tcgBridge.demanderSauvegarde();
            console.log(`📜 RegaDex : ${found.length} ouverture(s) rétroactive(s) récupérée(s) (${data.recentOpenings.length}/${MAX_RECENT_OPENINGS}).`);
        }
    } catch (err) {
        console.error('Erreur backfillRecentOpeningsTcg:', err);
    }
}

function buildOpenLastListPayload(guild) {
    const data = getStoreData();
    const list = (data.recentOpenings || []).slice(0, MAX_RECENT_OPENINGS);

    if (list.length === 0) {
        const emptyEmbed = new EmbedBuilder()
            .setColor(0x95a5a6)
            .setTitle('📜 20 dernières ouvertures RegaDex')
            .setDescription('*Aucune ouverture enregistrée pour le moment.*');
        return {
            embeds: [emptyEmbed],
            components: [new ActionRowBuilder().addComponents(buildCloseButton(EPSYS_ID))]
        };
    }

    const lines = list.map((o, idx) => {
        const who = o.userId ? `<@${o.userId}>` : `**${o.displayName || 'Inconnu'}**`;
        const ts = Math.floor((o.timestamp || Date.now()) / 1000);
        const cardsShort = (o.cards || []).map(c => {
            const meta = RARITY_META[c.rarity] || RARITY_META['Commune'];
            return `${meta.emoji}\`${c.id}\``;
        }).join(' ');
        const tag = o.isGodPack ? ' 🌟' : (o.pityUsed ? ' ✨' : (o.luckyUsed ? ' 🍀' : ''));
        const jump = (o.channelId && o.messageId)
            ? ` • [Voir](https://discord.com/channels/${GUILD_ID}/${o.channelId}/${o.messageId})`
            : '';
        return `**${idx + 1}.** <t:${ts}:R> — ${who} *(${getSetConfig(o.setNumber || Number(String(o.cards?.[0]?.id || '').match(/^(\d+)-/)?.[1]) || DEFAULT_SET_NUMBER).shortName})*${tag} ➔ ${cardsShort}${jump}`;
    });

    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`📜 ${list.length} dernière${list.length > 1 ? 's' : ''} ouverture${list.length > 1 ? 's' : ''} RegaDex`)
        .setDescription(
            `${lines.join('\n')}\n\n` +
            `-# Sélectionne une ouverture ci-dessous pour voir le détail exact dans l'ordre d'apparition.`
        )
        .setFooter({ text: 'Commande Epsys-Only • RegaDex TCG' });

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:ol:sel:${EPSYS_ID}`)
        .setPlaceholder('Inspecter une ouverture en détail...')
        .addOptions(list.map((o, idx) => {
            const member = o.userId ? guild?.members?.cache?.get(o.userId) : null;
            const name = (member?.displayName || o.displayName || 'Inconnu').slice(0, 35);
            const summary = (o.cards || []).map(c => `${c.id} (${c.rarity})`).join(' | ').slice(0, 100);
            const dStr = new Date(o.timestamp || Date.now()).toLocaleTimeString('fr-FR', {
                timeZone: 'Europe/Paris',
                hour: '2-digit',
                minute: '2-digit'
            });
            return {
                label: `#${idx + 1} • ${name} (${dStr})${o.isGodPack ? ' 🌟' : ''}`.slice(0, 100),
                description: summary || 'Détails de l\'ouverture',
                value: String(idx)
            };
        }));

    return {
        embeds: [embed],
        components: [
            new ActionRowBuilder().addComponents(menu),
            new ActionRowBuilder().addComponents(buildCloseButton(EPSYS_ID))
        ]
    };
}

function buildOpenLastDetailPayload(entry, index, guild) {
    const fallbackSetNumber = Number(String(entry.cards?.[0]?.id || '').match(/^(\d+)-/)?.[1]) || DEFAULT_SET_NUMBER;
    const setCfg = getSetConfig(entry.setNumber || fallbackSetNumber);
    const member = entry.userId ? guild?.members?.cache?.get(entry.userId) : null;
    const who = entry.userId ? `<@${entry.userId}> (${member?.displayName || entry.displayName})` : `**${entry.displayName}**`;
    const ts = Math.floor((entry.timestamp || Date.now()) / 1000);

    const totalEntryCards = (entry.cards || []).length || 3;

    const recordedPoints = (
        typeof entry.pointsEarned === 'number' &&
        Number.isFinite(entry.pointsEarned)
    )
        ? entry.pointsEarned
        : null;

    const cardLines = (entry.cards || []).map((c, i) => {
        const meta = RARITY_META[c.rarity] || RARITY_META['Commune'];

        let state;

        if (c.isNew) {
            state = '🆕 Nouvelle';
        } else if (
            typeof c.duplicatePoints === 'number' &&
            Number.isFinite(c.duplicatePoints) &&
            c.duplicatePoints > 0
        ) {
            state = `🔁 Doublon (+${c.duplicatePoints} pts)`;
        } else {
            state = '🔁 Doublon';
        }

        return (
            `**Carte ${i + 1}/${totalEntryCards} :** ` +
            `${meta.emoji} \`${c.id}\` **${c.name}** — ` +
            `*${c.rarity}*` +
            `${c.isHolo ? ' *(Holo)*' : ''}${c.firstDiscovery ? ` • 🌟 Première découverte +${getFirstDiscoveryBonus(cardById.get(c.id))} pts` : ''} • ${state}`
        );
    });

    const tags = [];

    if (totalEntryCards > 3) {
        tags.push(`🎴 Booster ${totalEntryCards} cartes`);
    }

    if (entry.isGodPack) tags.push('🌟 God Pack');
    if (entry.luckyUsed) tags.push('🍀 Chanceux');
    if (entry.pityUsed) tags.push('✨ Pity Rare');

    if (entry.focusUsed && entry.focusCategory) {
        tags.push(`🎯 Focus : ${entry.focusCategory}`);
    }

    const pointsLine = recordedPoints !== null
        ? `🪙 **Points gagnés :** +${recordedPoints}\n`
        : '';

    const jumpLine = (entry.channelId && entry.messageId)
        ? `\n🔗 [Aller au message d'origine](https://discord.com/channels/${GUILD_ID}/${entry.channelId}/${entry.messageId})`
        : '';

    const orderLabel = (entry.cards || []).map((_, i) => `Carte ${i + 1}/${totalEntryCards}`).join(' → ');

    const embed = new EmbedBuilder()
        .setColor(entry.isGodPack ? 0xFFD700 : 0x3498db)
        .setTitle(`🔍 Détail de l'ouverture #${index + 1} — ${setCfg.shortName}`)
        .setDescription(
            `👤 **Joueur :** ${who}\n` +
            `📅 **Date :** <t:${ts}:F> (<t:${ts}:R>)\n` +
            (tags.length > 0
                ? `🏷️ **Modificateurs :** ${tags.join(' • ')}\n`
                : '') +
            pointsLine +
            jumpLine +
            `\n────────────────────────────────────────\n` +
            cardLines.join('\n')
        )
        .setFooter({ text: `Ordre exact : ${orderLabel}` });

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:ol:back:${EPSYS_ID}`)
            .setLabel('Retour à la liste')
            .setEmoji('⬅️')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:ol:img:${index}:${EPSYS_ID}`)
            .setLabel('Visuel récap')
            .setEmoji('🖼️')
            .setStyle(ButtonStyle.Primary),
        buildCloseButton(EPSYS_ID)
    );

    return { embeds: [embed], components: [row], files: [], attachments: [] };
}

// ==========================================
//   PROFIL JOUEUR, COOLDOWN & NOTIFICATIONS
// ==========================================

const TCGX_SANDBOX_ID = 'tcgx_epsys';
let tcgxSandboxUser = null;
let tcgxBinderSetNumber = 2;

function isSandboxId(id) {
    return id === TCGX_SANDBOX_ID;
}

function canControlTcgOwner(interactionUserId, ownerId) {
    if (isSandboxId(ownerId)) return interactionUserId === EPSYS_ID;
    return interactionUserId === ownerId;
}

function buildTcgOwnerMismatchMessage(interaction) {
    const possibleOwners = String(interaction.customId || '').match(/\d{17,20}/g) || [];
    const owner = possibleOwners
        .map(id => interaction.guild?.members?.cache?.get(id))
        .find(member => member && member.id !== interaction.user.id);
    const ownerName = owner?.displayName || owner?.user?.username;
    const safeOwnerName = ownerName ? `**${ownerName.replace(/@/g, '@\u200b')}**` : 'un autre membre';
    return `Ce menu appartient à ${safeOwnerName}. Lance \`!tcg\` pour ouvrir le tien.`;
}

function buildTcgMemberProxy(realMember, userId) {
    if (!isSandboxId(userId)) return realMember;
    const baseName = canvasDisplayName(realMember,'Epsys');
    return {
        id: TCGX_SANDBOX_ID,
        displayName: `${baseName} [MODE TEST !tcgx]`,
        username: realMember?.user?.username || 'Epsys',
        user: realMember?.user || realMember,
        displayAvatarURL: (opts) => serverAvatarURL(realMember,opts) || null,
        roles: realMember?.roles
    };
}

function getOrCreateTcgxSandbox(forceReset = false) {
    if (!tcgxSandboxUser || forceReset) {
        if (forceReset) tcgxBinderSetNumber = 2;
        const cards = {};
        for (const c of cardCatalog) {
            cards[c.id] = 5;
        }
        tcgxSandboxUser = {
            points: 999999,
            gems: 999999,
            msgProgress: 0,
            vocalMinutes: 0,
            cards,
            freeBoosters: MAX_FREE_BOOSTERS,
            freeReserveLevel: 0,
            lastFreeRechargeAt: Date.now(),
            currentRechargeMs: BOOSTER_COOLDOWN_MS,
            inventory: {
                booster: 999,
                weeklyBooster: 2,
                communityBooster: 2,
                festiveBooster: 2,
                masterBooster: 2,
                fiveCardBooster: 99,
                luckyBooster: 99,
                holoTransform: 99,
                negativeTransform: 99,
                halfCooldown: 99,
                secondChance: 99,
                godPackBoost: 99,
                focus: 99
            },
            activeBonuses: {
                luckyBooster: false,
                halfCooldown: false,
                godPackBoostUntil: 0,
                secondChance: false
            },
            pityRare: false,
            theme: 'B',
            notifFreq: 'each',
            favoriteCardId: cardCatalog[0]?.id || null,
            wishlist: [],
            completionMilestones: {}, // [SET 2] Clés par numéro de set ('1', '2'...)
            masteredSets: { '1': Date.now() },
            stats: {
                boostersOpened: 0,
                boostersBySet: { '1': 0 },
                tradesCompleted: 0,
                duplicatesObtained: 0
            }
        };
    } else {
        if (!Number.isSafeInteger(tcgxSandboxUser.gems) || tcgxSandboxUser.gems < 0) {
            tcgxSandboxUser.gems = 999999;
        }
        for (const c of cardCatalog) {
            if ((tcgxSandboxUser.cards[c.id] || 0) < 1) {
                tcgxSandboxUser.cards[c.id] = 5;
            }
        }
        if (tcgxSandboxUser.points < 900000) {
            tcgxSandboxUser.points = 999999;
        }

        if ((tcgxSandboxUser.inventory?.booster || 0) < 50) {
            tcgxSandboxUser.inventory.booster = 999;
        }

        // Initialiser les objets manquants dans les anciennes
        // sessions de test, sans recharger les stocks à
        // chaque consultation.
        const sandboxItems = {
            fiveCardBooster: 99,
            negativeTransform: 99,
            focus: 99
        };

        for (const [item, initialQuantity] of Object.entries(sandboxItems)) {
            if (
                !Number.isSafeInteger(tcgxSandboxUser.inventory[item]) ||
                tcgxSandboxUser.inventory[item] < 0
            ) {
                tcgxSandboxUser.inventory[item] = initialQuantity;
            }
        }

        if (!Array.isArray(tcgxSandboxUser.wishlist)) tcgxSandboxUser.wishlist = [];
        if (!tcgxSandboxUser.completionMilestones) tcgxSandboxUser.completionMilestones = {};
        if (!tcgxSandboxUser.masteredSets) tcgxSandboxUser.masteredSets = { '1': Date.now() };
        if (!tcgxSandboxUser.stats.boostersBySet) tcgxSandboxUser.stats.boostersBySet = { '1': tcgxSandboxUser.stats.boostersOpened || 0 };
    }
    return tcgxSandboxUser;
}

function getOrCreateTcgUser(userId) {
    if (isSandboxId(userId)) {
        return getOrCreateTcgxSandbox(false);
    }
    const data = getStoreData();
    if (!data.users[userId]) {
        data.users[userId] = {
            points: 0,
            gems: 0,
            msgProgress: 0,
            vocalMinutes: 0,
            cards: {},
            freeBoosters: 1, // 1er booster prêt à l'arrivée dans le TCG
            freeReserveLevel: 0, // Extension permanente de réserve : 0, 1 ou 2
            lastFreeRechargeAt: Date.now(),
            currentRechargeMs: BOOSTER_COOLDOWN_MS,
            inventory: {
                booster: 0,
                weeklyBooster: 0,
                communityBooster: 0,
                festiveBooster: 0,
                masterBooster: 0,
                fiveCardBooster: 0,
                luckyBooster: 0,
                holoTransform: 0,
                negativeTransform: 0,
                halfCooldown: 0,
                secondChance: 0,
                godPackBoost: 0,
                focus: 0
            },
            activeBonuses: {
                luckyBooster: false,
                halfCooldown: false,
                secondChance: false,
                godPackBoostUntil: 0
            },
            pityRare: false,
            theme: 'B',
            notifFreq: 'each',
            favoriteCardId: null,
            wishlist: [],
            completionMilestones: {}, // [SET 2] Clés par numéro de set ('1', '2'...)
            masteredSets: {},
            stats: {
                boostersOpened: 0,
                tradesCompleted: 0,
                duplicatesObtained: 0
            }
        };
    }
    if (!Number.isFinite(Number(data.users[userId].gems))) data.users[userId].gems = 0;

    const u = data.users[userId];
    if (typeof u.points !== 'number') u.points = 0;
    if (typeof u.msgProgress !== 'number') u.msgProgress = 0;
    if (typeof u.vocalMinutes !== 'number') u.vocalMinutes = 0;
    if (!u.cards) u.cards = {};
    if (typeof u.freeBoosters !== 'number') u.freeBoosters = 1;
    u.freeReserveLevel = getFreeReserveLevel(u);
    if (!u.lastFreeRechargeAt) u.lastFreeRechargeAt = Date.now();
    if (!u.currentRechargeMs) u.currentRechargeMs = BOOSTER_COOLDOWN_MS;
    if (!u.inventory) {
        u.inventory = {
            booster: 0,
            fiveCardBooster: 0,
            weeklyBooster: 0,
            communityBooster: 0,
            festiveBooster: 0,
            masterBooster: 0,
            luckyBooster: 0,
            holoTransform: 0,
            negativeTransform: 0,
            halfCooldown: 0,
            secondChance: 0,
            godPackBoost: 0,
            focus: 0
        };
    }
    if (typeof u.inventory.weeklyBooster !== 'number') u.inventory.weeklyBooster = 0;
    if (u.inventory.weeklyBooster > MAX_WEEKLY_BOOSTERS) u.inventory.weeklyBooster = MAX_WEEKLY_BOOSTERS;
    if (typeof u.inventory.communityBooster !== 'number') u.inventory.communityBooster = 0;
    if (u.inventory.communityBooster > MAX_COMMUNITY_BOOSTERS) u.inventory.communityBooster = MAX_COMMUNITY_BOOSTERS;
    u.inventory.festiveBooster = festiveStock(u.inventory.festiveBooster);
    if (typeof u.inventory.masterBooster !== 'number') u.inventory.masterBooster = 0;
    if (typeof u.inventory.fiveCardBooster !== 'number') u.inventory.fiveCardBooster = 0;
    if (typeof u.inventory.negativeTransform !== 'number') u.inventory.negativeTransform = 0;
    if (typeof u.inventory.godPackBoost !== 'number') u.inventory.godPackBoost = 0;
    if (typeof u.inventory.secondChance !== 'number') u.inventory.secondChance = 0;
    // Une charge Focus est toujours un entier positif ou nul.
    // Conserver les charges valides déjà achetées.
    if (
        !Number.isSafeInteger(u.inventory.focus) ||
        u.inventory.focus < 0
    ) {
        u.inventory.focus = 0;
    }
    if (!u.activeBonuses) u.activeBonuses = { luckyBooster: false, halfCooldown: false, godPackBoostUntil: 0 };
    if (typeof u.activeBonuses.godPackBoostUntil !== 'number') u.activeBonuses.godPackBoostUntil = 0;
    if (typeof u.activeBonuses.secondChance !== 'boolean') u.activeBonuses.secondChance = false;
    if (typeof u.pityRare !== 'boolean') u.pityRare = false;
    if (u.theme !== 'W' && u.theme !== 'B') u.theme = 'B';
    if (u.notifFreq !== 'each' && u.notifFreq !== 'full') u.notifFreq = 'each';
    if (!Array.isArray(u.wishlist)) u.wishlist = [];
    if (!u.completionMilestones || typeof u.completionMilestones !== 'object') u.completionMilestones = {};
    if (!u.masteredSets || typeof u.masteredSets !== 'object') u.masteredSets = {};
    if (!u.stats) u.stats = { boostersOpened: 0, boostersBySet: {}, tradesCompleted: 0, duplicatesObtained: 0 };
    if (!u.stats.boostersBySet || typeof u.stats.boostersBySet !== 'object') {
        u.stats.boostersBySet = {};
        if ((u.stats.boostersOpened || 0) > 0) {
            u.stats.boostersBySet['1'] = u.stats.boostersOpened;
        }
    }

    syncFreeBoosters(u);
    P315.ensure(u);
    return u;
}

function syncFreeBoosters(u) {
    const now = Date.now();
    const maxFree = getMaxFreeBoosters(u);

    if (u.freeBoosters >= maxFree) {
        u.freeBoosters = maxFree;
        u.lastFreeRechargeAt = now;
        u.currentRechargeMs = BOOSTER_COOLDOWN_MS;
        return;
    }

    const stepMs = u.currentRechargeMs || BOOSTER_COOLDOWN_MS;
    let elapsed = now - (u.lastFreeRechargeAt || now);

    if (elapsed >= stepMs) {
        u.freeBoosters += 1;
        u.lastFreeRechargeAt += stepMs;
        u.currentRechargeMs = BOOSTER_COOLDOWN_MS;
        elapsed = now - u.lastFreeRechargeAt;

        if (u.freeBoosters < maxFree && elapsed >= BOOSTER_COOLDOWN_MS) {
            const extra = Math.floor(elapsed / BOOSTER_COOLDOWN_MS);
            u.freeBoosters = Math.min(maxFree, u.freeBoosters + extra);
            u.lastFreeRechargeAt += extra * BOOSTER_COOLDOWN_MS;
        }
    }

    if (u.freeBoosters >= maxFree) {
        u.freeBoosters = maxFree;
        u.lastFreeRechargeAt = now;
        u.currentRechargeMs = BOOSTER_COOLDOWN_MS;
    }
}

function getNextBoosterTimestamp(u) {
    syncFreeBoosters(u);
    if (u.freeBoosters >= getMaxFreeBoosters(u)) return null;
    const stepMs = u.currentRechargeMs || BOOSTER_COOLDOWN_MS;
    return (u.lastFreeRechargeAt || Date.now()) + stepMs;
}

function getFullBoosterTimestamp(u) {
    const nextTs = getNextBoosterTimestamp(u);
    if (!nextTs) return null;

    const missing = getMaxFreeBoosters(u) - u.freeBoosters;

    return nextTs + Math.max(0, missing - 1) * BOOSTER_COOLDOWN_MS;
}

function getTotalAvailableBoosters(u) {
    syncFreeBoosters(u);
    return (u.freeBoosters || 0)
        + (u.inventory?.weeklyBooster || 0)
        + (u.inventory?.communityBooster || 0)
        + festiveStock(u.inventory?.festiveBooster)
        + (u.inventory?.masterBooster || 0)
        + (u.inventory?.booster || 0);
}

function getCurrentQuestWeekInfoParis() {
    const now = new Date();
    const parisNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const mondayParis = new Date(parisNow.getTime());

    if (mondayParis.getDay() === 1 && mondayParis.getHours() < 8) {
        mondayParis.setDate(mondayParis.getDate() - 7);
    } else {
        const day = mondayParis.getDay();
        const diffToMonday = day === 0 ? -6 : (1 - day);
        mondayParis.setDate(mondayParis.getDate() + diffToMonday);
    }
    mondayParis.setHours(8, 0, 0, 0);

    const yyyy = mondayParis.getFullYear();
    const mm = String(mondayParis.getMonth() + 1).padStart(2, '0');
    const dd = String(mondayParis.getDate()).padStart(2, '0');
    const weekKey = `${yyyy}-${mm}-${dd}`;

    const nextMonday = new Date(mondayParis.getTime());
    nextMonday.setDate(nextMonday.getDate() + 7);
    const nextResetTs = Math.floor((Date.now() + (nextMonday.getTime() - parisNow.getTime())) / 1000);
    return { weekKey, nextResetTs, parisNow };
}

function getOrEnsureCommunityQuest() {
    const data = getStoreData();
    const { weekKey } = getCurrentQuestWeekInfoParis();
    if (!data.communityQuest || data.communityQuest.weekKey !== weekKey) {
        const prevType = data.communityQuest?.type || null;
        const candidates = COMMUNITY_QUEST_POOL.filter(q => q.type !== prevType);
        const picked = candidates[Math.floor(Math.random() * candidates.length)] || COMMUNITY_QUEST_POOL[0];
        data.communityQuest = {
            weekKey,
            type: picked.type,
            target: picked.target,
            label: picked.label,
            progress: 0,
            completed: false,
            completedAt: null,
            participants: []
        };
        tcgBridge.demanderSauvegarde();
    }
    if (!Array.isArray(data.communityQuest.participants)) {
        data.communityQuest.participants = [];
    }
    return data.communityQuest;
}


function drawTcgGalleryIcon(ctx,kind,x,y,r,color=TCG_CANVAS_TEXT_GOLD){
    const golden=typeof color==='string'&&TCG_CANVAS_GOLD_TEXT_COLORS.has(color.toLowerCase());
    if(golden)color=TCG_CANVAS_TEXT_GOLD;
    ctx.save();ctx.translate(x,y);ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=3.5;ctx.lineCap='round';ctx.lineJoin='round';
    ctx.shadowColor=golden?TCG_CANVAS_GOLD_GLOW:color;ctx.shadowBlur=golden?TCG_CANVAS_GOLD_BLUR:10;
    const line=(...points)=>{ctx.beginPath();points.forEach(([a,b],i)=>i?ctx.lineTo(a,b):ctx.moveTo(a,b));ctx.stroke();};
    const ellipse=(rx,ry)=>{ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.stroke();};
    if(kind==='globe'){
        ellipse(r,r);ellipse(r*.47,r);ellipse(r,r*.43);line([-r,0],[r,0]);
    }else if(kind==='coin'){
        ellipse(r,r);ellipse(r*.78,r*.78);line([r*.32,-r*.36],[-r*.29,-r*.36],[-r*.29,0],[r*.24,0],[r*.24,r*.36],[-r*.32,r*.36]);line([0,-r*.55],[0,r*.55]);
    }else if(kind==='hourglass'){
        line([-r,-r],[r,-r]);line([-r,r],[r,r]);line([-r*.72,-r],[-r*.63,-r*.52],[0,0],[r*.63,r*.52],[r*.72,r]);
        line([r*.72,-r],[r*.63,-r*.52],[0,0],[-r*.63,r*.52],[-r*.72,r]);line([-r*.38,r*.7],[r*.38,r*.7]);
    }else if(kind==='booster'){
        drawRoundRect(ctx,-r*.72,-r,r*1.44,r*2,5);ctx.stroke();line([-r*.72,-r*.65],[r*.72,-r*.65]);line([-r*.72,r*.65],[r*.72,r*.65]);
        drawFivePointStar(ctx,0,0,r*.45,r*.2,color,color);
    }else if(kind==='heart'){
        ctx.beginPath();ctx.moveTo(0,r*.75);ctx.bezierCurveTo(-r*1.5,-r*.2,-r*.9,-r*1.2,0,-r*.43);ctx.bezierCurveTo(r*.9,-r*1.2,r*1.5,-r*.2,0,r*.75);ctx.stroke();
    }
    ctx.restore();
}

const TCG_CANVAS_TEXT_GOLD='#FFD700';
const TCG_CANVAS_GOLD_GLOW='rgba(255,196,45,.85)';
const TCG_CANVAS_GOLD_BLUR=18;
const TCG_CANVAS_GOLD_TEXT_COLORS=new Set(['#ffd34f','#ffd700','#ffe066','#f5d98e','#f3d889','#f8df99','#fff0c1','#9a6700','#7a5200']);

function tcgCanvasFillText(ctx,value,x,y,limit,color=ctx.fillStyle){
    const golden=typeof color==='string'&&TCG_CANVAS_GOLD_TEXT_COLORS.has(color.toLowerCase());
    ctx.save();
    try{
        ctx.fillStyle=golden?TCG_CANVAS_TEXT_GOLD:color;
        if(golden){
            ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;
            ctx.shadowBlur=TCG_CANVAS_GOLD_BLUR;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
            // Les anciens ors sombres des thèmes clairs gardent un contour lisible.
            if(['#9a6700','#7a5200'].includes(color.toLowerCase())){
                ctx.save();ctx.shadowBlur=0;ctx.strokeStyle='#594000';ctx.lineWidth=2;ctx.lineJoin='round';
                if(limit===undefined)ctx.strokeText(String(value),x,y);else ctx.strokeText(String(value),x,y,limit);
                ctx.restore();
            }
        }
        if(limit===undefined)ctx.fillText(String(value),x,y);
        else ctx.fillText(String(value),x,y,limit);
    }finally{ctx.restore();}
}

function tcgAnnouncementStyle(W,H,title,subtitle,options={}){
    const art=collectionStyle315(W,H,title,subtitle,options),{ctx,gold,round,txt}=art;
    for(const [x,y] of [[85,58],[W-85,58]])drawFivePointStar(ctx,x,y,13,6,'#FFD700','rgba(255,215,0,.7)');
    const dividerY=subtitle?130:96;
    round(40,dividerY,W-80,2,1,gold(40,dividerY,W-80,2));
    return art;
}

function communityQuestCanvas315(quest,nextResetTs){
    const W=1320,H=850;
    const {canvas,ctx,gold,round,txt}=tcgAnnouncementStyle(W,H,'NOUVELLE QUÊTE COMMUNAUTAIRE','REGADEX  •  DÉFI HEBDOMADAIRE',{colorful:true});
    const ink='#FFD700',white='#F5F8FF',muted='#CAD8F0',blue='#ADD9FF';
    const goldText=(value,x,y,size,limit)=>txt(value,x,y,size,TCG_CANVAS_TEXT_GOLD,limit);
    const labels={open_boosters:'BOOSTERS À OUVRIR',pull_rare:'CARTES RARES À OBTENIR',pull_epic:'CARTES ÉPIQUES À OBTENIR',pull_legendary:'CARTES LÉGENDAIRES À OBTENIR',pull_fullart:'CARTES FULL ART À OBTENIR',trades:'ÉCHANGES À EFFECTUER',recycle:'DOUBLONS À RECYCLER',pull_holo:'CARTES HOLOGRAPHIQUES À OBTENIR',market_buy:'CARTES À ACHETER AU MARCHÉ'};
    const date=new Intl.DateTimeFormat('fr-FR',{timeZone:'Europe/Paris',day:'2-digit',month:'long'}).format(new Date(nextResetTs*1000));
    // Objectif : bleu nuit soutenu, le chiffre reste l'élément dominant.
    const objective=ctx.createLinearGradient(48,154,1272,382);
    objective.addColorStop(0,'#091941');objective.addColorStop(1,'#050D29');
    round(48,154,1224,228,22,objective,'#93B9FF',2.5);
    txt('OBJECTIF DE LA SEMAINE',660,186,25,blue,1120);
    round(90,209,1140,1.5,.75,'rgba(173,217,255,.35)');
    drawTcgGalleryIcon(ctx,'globe',194,288,57,ink);
    ctx.save();ctx.shadowColor='#9EBEFF';ctx.shadowBlur=18;txt(quest.target,W/2,269,87,'#EAF4FF',790);ctx.restore();
    txt(labels[quest.type]||String(quest.label||'').replace(/\*\*/g,''),W/2,341,32,white,790);
    // Récompenses : cadre bleu indépendant, doré réservé aux textes et aux icônes.
    const rewards=ctx.createLinearGradient(48,404,1272,626);
    rewards.addColorStop(0,'#071334');rewards.addColorStop(.55,'#0A1B44');rewards.addColorStop(1,'#06122F');
    round(48,404,1224,220,22,rewards,'#689DFA',2.5);
    goldText('RÉCOMPENSES',660,434,29,1120);
    round(90,456,1140,1.5,.75,'rgba(149,190,255,.36)');
    const rewardTiles=[
        {x:68,icon:'booster',value:'JUSQU’À +2 BOOSTERS',sub:'COMMUNAUTAIRES • STOCK MAX '+MAX_COMMUNITY_BOOSTERS},
        {x:470,icon:'coin',value:'+'+COMMUNITY_QUEST_POINTS+' POINTS',sub:'PAR PARTICIPANT.E'},
        {x:872,icon:'gem',value:'+'+COMMUNITY_QUEST_GEMS+' GEMMES',sub:'PAR PARTICIPANT.E'}
    ];
    for(const tile of rewardTiles){
        const w=380,cx=tile.x+w/2;
        round(tile.x,472,w,132,22,'rgba(5,16,42,.66)','rgba(120,169,255,.52)',1.5);
        if(tile.icon==='gem'){ctx.save();ctx.shadowColor='#53B8FF';ctx.shadowBlur=15;drawMarketDiamond(ctx,cx,500,18,'#53B8FF');ctx.restore();}
        else drawTcgGalleryIcon(ctx,tile.icon,cx,500,18,ink);
        goldText(tile.value,cx,543,tile.icon==='booster'?23:30,w-24);
        txt(tile.sub,cx,578,15,muted,w-24);
    }
    // Condition de participation distincte de la date de fin.
    round(48,646,1224,114,22,'rgba(7,18,47,.95)','#769BD4',2);
    txt('CONDITION DE PARTICIPATION',660,674,23,'#B6D7FF',1140);
    txt('OUVRE UN BOOSTER OU CONTRIBUE À L’OBJECTIF',660,711,23,white,1140);
    txt('PENDANT LA QUÊTE POUR ÊTRE ÉLIGIBLE AUX RÉCOMPENSES',660,739,16,muted,1140);
    // Centrer le groupe icône + texte ensemble, quelle que soit la longueur de la date.
    const deadlineText='FIN DE LA QUÊTE : LUNDI '+date.toUpperCase()+' À 8 H';
    ctx.save();ctx.font='bold 20px "LemonMilk", "Sans"';
    const textW=Math.min(1140,ctx.measureText(deadlineText).width);ctx.restore();
    const iconR=17,gap=16,left=(W-(iconR*2+gap+textW))/2;
    drawTcgGalleryIcon(ctx,'hourglass',left+iconR,794,iconR,ink);
    goldText(deadlineText,left+iconR*2+gap+textW/2,794,20,1140);
    return finishCanvas315(canvas,'quete-communautaire.png');
}

async function wishlistDuplicateCanvas315(card,name,copies,opener=null){
    const W=1100,H=590,{canvas,ctx,gold,round,txt}=tcgAnnouncementStyle(W,H,'UN DOUBLON DE TA WISHLIST !','REGADEX  •  CARTE DISPONIBLE POUR UN ÉCHANGE');
    for(const y of [18,H-18]){ctx.save();ctx.fillStyle=TCG_CANVAS_TEXT_GOLD;ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;ctx.shadowBlur=18;ctx.beginPath();ctx.moveTo(W/2,y-9);ctx.lineTo(W/2+7,y);ctx.lineTo(W/2,y+9);ctx.lineTo(W/2-7,y);ctx.closePath();ctx.fill();ctx.restore();}
    // Même taille et position que la carte de la notification Wishlist au marché.
    const cardW=250,cardH=350,cardX=139,cardY=170;
    const rarity=RARITY_META[card.rarity]||RARITY_META.Commune;
    const accent=rarity.hex,glow=rarity.glow;
    ctx.save();ctx.fillStyle='#110C1C';ctx.shadowColor=glow;ctx.shadowBlur=21;
    drawRoundRect(ctx,cardX-8,cardY-8,cardW+16,cardH+16,25);ctx.fill();ctx.restore();
    const proxy=await loadMarketCardProxy(card,cardW,cardH,false);
    ctx.save();drawRoundRect(ctx,cardX,cardY,cardW,cardH,17);ctx.clip();
    if(proxy?.img)ctx.drawImage(proxy.img,cardX-proxy.pad,cardY-proxy.pad);
    else if(original)ctx.drawImage(original,cardX,cardY,cardW,cardH);
    else drawMissingMarketCard(ctx,cardX,cardY,cardW,cardH,card);
    ctx.restore();
    ctx.save();ctx.strokeStyle=accent;ctx.lineWidth=2.5;ctx.shadowColor=glow;ctx.shadowBlur=18;
    drawRoundRect(ctx,cardX-8,cardY-8,cardW+16,cardH+16,25);ctx.stroke();ctx.restore();
    // Alignement de la colonne de droite sur celle de la notification du marché.
    const cx=755;
    round(475,160,560,126,22,'#1B172E','#BCA16A',2);
    txt(card.name,cx,205,31,'#FFF8E9',518);txt(card.id+' • '+card.rarity,cx,252,19,'#D8CFE8',518);
    // Les deux lignes de texte suivent exactement l'axe des cartouches (cx).
    const avatarSize=46,avatarGap=12,rowY=336,subtitleY=378;
    const displayName=String(canvasDisplayName(opener,name||'?')).trim()||'?';
    const nameMaxW=2*(cx-475-20-avatarSize-avatarGap);
    let nameSize=34;
    ctx.save();
    ctx.font=`bold ${nameSize}px "LemonMilk", "Sans"`;
    while(nameSize>22&&ctx.measureText(displayName).width>nameMaxW){
        nameSize--;ctx.font=`bold ${nameSize}px "LemonMilk", "Sans"`;
    }
    const nameWidth=Math.min(nameMaxW,ctx.measureText(displayName).width);ctx.restore();
    const avatarX=cx-nameWidth/2-avatarGap-avatarSize,avatarY=rowY-avatarSize/2;
    const avatarCx=avatarX+avatarSize/2,avatarCy=rowY;
    const avatarUrl=opener?.displayAvatarURL?.({extension:'png',size:128})||opener?.user?.displayAvatarURL?.({extension:'png',size:128});
    let avatarImg=null;
    if(avatarUrl)try{avatarImg=await loadImage(avatarUrl);}catch(error){console.warn('[TCG] Avatar wishlist :',error?.message||error);}
    ctx.save();ctx.beginPath();ctx.arc(avatarCx,avatarCy,avatarSize/2,0,Math.PI*2);
    ctx.fillStyle='#242039';ctx.fill();ctx.clip();
    if(avatarImg)ctx.drawImage(avatarImg,avatarX,avatarY,avatarSize,avatarSize);
    else txt(Array.from(displayName)[0]?.toUpperCase()||'?',avatarCx,avatarCy,22,TCG_CANVAS_TEXT_GOLD,avatarSize-8);
    ctx.restore();
    ctx.save();ctx.strokeStyle=TCG_CANVAS_TEXT_GOLD;ctx.lineWidth=2;ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;ctx.shadowBlur=10;
    ctx.beginPath();ctx.arc(avatarCx,avatarCy,avatarSize/2,0,Math.PI*2);ctx.stroke();ctx.restore();
    txt(displayName,cx,rowY,nameSize,'#FFF8E9',nameMaxW);
    txt('VIENT DE TIRER UN DOUBLON',cx,subtitleY,21,'#D8CFE8',518);
    round(475,427,560,118,22,'#1B172E','#BCA16A',2);
    txt('PROPOSE UN ÉCHANGE',cx,462,29,TCG_CANVAS_TEXT_GOLD,518);
    txt('!TRADE '+displayName,cx,507,21,'#FFF8E9',518);
    return finishCanvas315(canvas,'wishlist-doublon.png');
}

function buildBoosterAvailableDmEmbed315(userObj,notificationCanvas=null){
    if(notificationCanvas)return new EmbedBuilder().setColor(0xf1c40f).setImage('attachment://'+notificationCanvas.name);
    return new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('🃏 Booster gratuit RegaDex disponible !')
        .setDescription(
            `Un **booster gratuit RegaDex** est disponible ! Choisis ton Set à l’ouverture dans <#${TCG_CHANNEL_ID}>.\n` +
            `Stock gratuit actuel : **${userObj.freeBoosters}/${getMaxFreeBoosters(userObj)}**\n\n` +
            `👉 Rejoins le salon <#${TCG_CHANNEL_ID}> et fais \`!tcg\` ou \`!open\` pour l'ouvrir, ou garde-le au chaud dans ton stock !`
        );
}

async function boosterAvailableCanvas315(free,max,recipient=null){
    const W=1100,H=456,{canvas,ctx,round,txt}=tcgAnnouncementStyle(W,H,'BOOSTER GRATUIT DISPONIBLE !','');
    const x=115,size=170,radius=25,nameSize=22,nameOffset=size+31;
    const name=canvasDisplayName(recipient,'Collectionneur.euse');
    // Centrer le bloc avatar + pseudo entre le bas du séparateur et l'intérieur du cadre général.
    const dividerBottom=98,frameBottom=H-18-1.5;
    ctx.save();ctx.font=`bold ${nameSize}px "LemonMilk", "Sans"`;ctx.textBaseline='middle';
    const nameMetrics=ctx.measureText(name);ctx.restore();
    const nameDescent=Number.isFinite(nameMetrics.actualBoundingBoxDescent)?nameMetrics.actualBoundingBoxDescent:nameSize/2;
    const y=(dividerBottom+frameBottom-(nameOffset+nameDescent-1))/2;
    const nameY=y+nameOffset,avatarCx=x+size/2,avatarCy=y+size/2;
    const url=recipient?.displayAvatarURL?.({extension:'png',size:256})||recipient?.user?.displayAvatarURL?.({extension:'png',size:256});
    let avatar=null;
    if(url)try{avatar=await loadImage(url);}catch(error){console.warn('[TCG] Avatar notification booster :',error?.message||error);}
    round(x,y,size,size,radius,'#231B38');
    ctx.save();drawRoundRect(ctx,x,y,size,size,radius);ctx.clip();
    if(avatar){const side=Math.min(avatar.width,avatar.height);ctx.drawImage(avatar,(avatar.width-side)/2,(avatar.height-side)/2,side,side,x,y,size,size);}
    else drawTcgGalleryIcon(ctx,'booster',avatarCx,avatarCy,70,TCG_CANVAS_TEXT_GOLD);
    ctx.restore();
    ctx.save();ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;ctx.shadowBlur=10;drawRoundRect(ctx,x,y,size,size,radius);ctx.strokeStyle=TCG_CANVAS_TEXT_GOLD;ctx.lineWidth=2;ctx.stroke();ctx.restore();
    txt(name,avatarCx,nameY,nameSize,'#FFF8E9',290);
    round(360,124,680,246,22,'#1B172E','#BCA16A',2);
    txt('BOOSTERS DISPONIBLES',700,167,23,'#D8CFE8',610);
    txt(free+' / '+max,700,235,68,TCG_CANVAS_TEXT_GOLD,610);
    round(410,291,580,14,7,'#39344B');
    if(free>0)round(410,291,580*Math.min(1,free/Math.max(1,max)),14,7,TCG_CANVAS_TEXT_GOLD);
    txt('OUVRE UN BOOSTER OU GARDE-LE EN RÉSERVE',700,337,17,'#FFF8E9',610);
    txt('!TCG  •  !OPEN',550,415,23,TCG_CANVAS_TEXT_GOLD,1000);
    return finishCanvas315(canvas,'booster-disponible.png');
}

async function tcgOptionalCanvas(render){
    try{return await render();}catch(error){console.warn('[TCG] Canvas notification :',error?.message||error);return null;}
}

async function buildCommunityQuestAnnouncement315(quest,nextResetTs){
    const embed=new EmbedBuilder().setColor(0x3498db)
        .setTitle('🤝 Nouvelle Quête Communautaire de la semaine !')
        .addFields(
            {name:'🎯 Objectif',value:quest.label,inline:true},
            {name:'🎁 Récompense',value:'Jusqu’à **2 boosters** + **'+COMMUNITY_QUEST_POINTS+' pts** + **'+COMMUNITY_QUEST_GEMS+' 💎**',inline:true},
            {name:'👥 Éligibilité',value:'Ouvrir un booster ou contribuer à l’objectif',inline:true},
            {name:'⏳ Réinitialisation',value:'<t:'+nextResetTs+':R>',inline:true}
        )
        .setFooter({text:'Quête du lundi 8h • Visuel non généré par IA ⚠️'});
    const file=await tcgOptionalCanvas(()=>communityQuestCanvas315(quest,nextResetTs));
    if(file)embed.setImage('attachment://'+file.name);
    return {embeds:[embed],files:file?[file]:[]};
}

let communityQuestAnnouncementBusy315=false;
async function verifierQueteCommunautaireTcg(client){
    if(communityQuestAnnouncementBusy315)return false;
    communityQuestAnnouncementBusy315=true;
    try{
        const data=getStoreData();
        const {weekKey,nextResetTs}=getCurrentQuestWeekInfoParis();
        const quest=getOrEnsureCommunityQuest();
        if(!client)return false;
        const receipt=data.communityQuestAnnouncement315;
        if(receipt?.weekKey===weekKey&&receipt.pinned===true&&receipt.cleanupDone===true)return false;
        const channel=client.channels.cache.get(TCG_CHANNEL_ID)||await client.channels.fetch(TCG_CHANNEL_ID).catch(()=>null);
        if(!channel?.messages)return false;
        const isAnnouncement=m=>m?.author?.id===client.user?.id&&!m.components?.length&&m.embeds?.some(e=>e.title==='🤝 Nouvelle Quête Communautaire de la semaine !');
        const resetMarker='<t:'+nextResetTs+':R>';
        const isCurrent=m=>isAnnouncement(m)&&m.embeds.some(e=>e.description?.includes(resetMarker)||e.fields?.some(f=>f.value?.includes(resetMarker)));
        let message=receipt?.weekKey===weekKey&&receipt.messageId?await channel.messages.fetch(receipt.messageId).catch(()=>null):null;
        // API actuelle discord.js : récupérer toutes les pages d'épingles.
        const pins=[];
        let before;
        for(;;){
            const result=await channel.messages.fetchPins({limit:50,...(before?{before}:{})});
            for(const item of result.items)if(item.message)pins.push(item.message);
            if(!result.hasMore)break;
            const cursor=result.items[result.items.length-1]?.pinnedTimestamp;
            if(!Number.isFinite(cursor)||(before&&cursor>=before))throw Error('Pagination des épingles invalide');
            before=cursor;
        }
        if(!message)message=pins.find(isCurrent)||null;
        if(!message){
            const recent=await channel.messages.fetch({limit:100}).catch(()=>null);
            if(recent)message=recent.find(isCurrent)||null;
        }
        if(!message){
            const payload=await buildCommunityQuestAnnouncement315(quest,nextResetTs);
            message=await sendSilent(channel,payload);
        }else if(receipt?.weekKey!==weekKey||receipt.messageId!==message.id){
            // Adopte l'annonce existante lors d'un redémarrage ou de la migration, sans doublon.
            const payload=await buildCommunityQuestAnnouncement315(quest,nextResetTs);
            await message.edit({...payload,attachments:[]});
        }
        const previousId=receipt?.weekKey===weekKey?receipt.previousId:receipt?.messageId;
        data.communityQuestAnnouncement315={weekKey,messageId:message.id,previousId:previousId||null,pinned:Boolean(message.pinned),cleanupDone:false};
        await tcgBridge.saveAll().catch(()=>tcgBridge.demanderSauvegarde());
        if(!message.pinned)await message.pin('Quête communautaire RegaDex de la semaine');
        data.communityQuestAnnouncement315.pinned=true;
        const oldPins=new Map(pins.filter(m=>isAnnouncement(m)&&m.id!==message.id).map(m=>[m.id,m]));
        if(previousId&&previousId!==message.id&&!oldPins.has(previousId)){
            const previous=await channel.messages.fetch(previousId).catch(()=>null);
            if(isAnnouncement(previous)&&previous.pinned)oldPins.set(previous.id,previous);
        }
        for(const old of oldPins.values())await old.unpin('Nouvelle quête communautaire RegaDex');
        data.communityQuestAnnouncement315.cleanupDone=true;
        await tcgBridge.saveAll().catch(()=>tcgBridge.demanderSauvegarde());
        return true;
    }catch(error){console.error('[TCG] Annonce/épinglage quête communautaire :',error);return false;}
    finally{communityQuestAnnouncementBusy315=false;}
}

async function progressCommunityQuest(client, events, boosterOpenerId = null) {
    const quest = getOrEnsureCommunityQuest();
    if (quest.completed) return false;

    let modified = false;
    for (const uid of (Array.isArray(boosterOpenerId) ? boosterOpenerId : [boosterOpenerId])) {
        if (uid && !isSandboxId(uid) && !quest.participants.includes(uid)) {
            quest.participants.push(uid);
            modified = true;
        }
    }

    for (const ev of (events || [])) {
        if (quest.type === ev.type && ev.amount > 0) {
            quest.progress = Math.min(quest.target, (quest.progress || 0) + ev.amount);
            modified = true;
        }
    }

    if (quest.progress >= quest.target && !quest.completed) {
        quest.completed = true;
        quest.completedAt = Date.now();
        modified = true;

        for (const uid of quest.participants) {
            const u = getOrCreateTcgUser(uid);
            P315.credit(u, COMMUNITY_QUEST_POINTS);
            u.gems=(Number(u.gems)||0)+COMMUNITY_QUEST_GEMS;
            P315.stat(u,'gemsGained',COMMUNITY_QUEST_GEMS);
            u.inventory.communityBooster = Math.min(MAX_COMMUNITY_BOOSTERS, (u.inventory.communityBooster || 0) + 2);
        }

        tcgBridge.demanderSauvegarde();

        const c = client || tcgBridge.client;
        const tcgChan = c
            ? (c.channels.cache.get(TCG_CHANNEL_ID) || await c.channels.fetch(TCG_CHANNEL_ID).catch(() => null))
            : null;
        if (tcgChan) {
            const mentionsList = quest.participants.length > 0
                ? quest.participants.map(id => `<@${id}>`).join(' ')
                : '*Aucun·e participant.e*';
            const { nextResetTs } = getCurrentQuestWeekInfoParis();

            const soldesParticipants = quest.participants.map(uid => {
                const u = getOrCreateTcgUser(uid);
                return `• <@${uid}> — 💰 **Nouveau solde : ${u.points || 0} points RegaDex**`;
            });

            const MAX_SOLDES_EMBED = 2500;
            const soldesAffiches = [];
            let longueurSoldes = 0;

            for (const ligne of soldesParticipants) {
                if (longueurSoldes + ligne.length + 1 > MAX_SOLDES_EMBED) break;

                soldesAffiches.push(ligne);
                longueurSoldes += ligne.length + 1;
            }

            const nbSoldesRestants = soldesParticipants.length - soldesAffiches.length;

            const texteSoldes = soldesAffiches.join('\n') +
                (nbSoldesRestants > 0
                    ? `\n\n*${nbSoldesRestants} autre(s) participant(s) récompensé(s), non affiché(s) ici.*`
                    : '');

            const embed = new EmbedBuilder()
                .setColor(0x2ecc71)
                .setTitle('🎉 QUÊTE COMMUNAUTAIRE TERMINÉE !')
                .setDescription(
                    `Bravo la team ! L'objectif de la semaine a été atteint : ${quest.label} (**${quest.progress}/${quest.target}**)\n\n` +
                    `🎁 **Récompenses de la quête communautaire :**\n` +
                    `• **Jusqu'à +2 Boosters communautaires** *(selon la place disponible, stock max ${MAX_COMMUNITY_BOOSTERS})*\n` +
                    `• **+${COMMUNITY_QUEST_POINTS} points RegaDex et +${COMMUNITY_QUEST_GEMS} gemmes par participant.e**\n\n` +
                    `💰 **Nouveaux soldes des participants :**\n` +
                    (texteSoldes || '*Aucun participant*') +
                    `\n\n⏳ Prochaine quête communautaire : <t:${nextResetTs}:R>`
                )
                .setFooter({ text: `RegaDex ${SET1_NAME} • Quête communautaire` })
                .setTimestamp();

            await sendSilent(tcgChan, {
                content: `🎊 **Quête communautaire RegaDex terminée !** ${quest.participants.length} participant(s) récompensé(s).`,
                embeds: [embed],
                allowedMentions: { parse: [] }
            }).catch(() => {});
        }
        tcgBridge.declencherHappyHourRoulette?.(30, `Quête communautaire RegaDex terminée (${quest.label.replace(/\*\*/g, '')})`, c);
        return true;
    }

    if (modified) tcgBridge.demanderSauvegarde();
    return false;
}

let distributionHebdoEnCours = false;

async function verifierBoosterHebdoTcg(client) {
    if (distributionHebdoEnCours) return false;

    distributionHebdoEnCours = true;

    try {
        const now = new Date();
        const paris = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
        // Tous les vendredis à partir de 8h00 (fenêtre 8h00 -> 8h59 Paris)
        if (paris.getDay() !== 5 || paris.getHours() !== 8) return false;

        const yyyy = paris.getFullYear();
        const mm = String(paris.getMonth() + 1).padStart(2, '0');
        const dd = String(paris.getDate()).padStart(2, '0');
        const fridayKey = `${yyyy}-${mm}-${dd}`;

        const data = getStoreData();
        if (data.lastWeeklyBoosterKey === fridayKey) return false;

        const guild = client.guilds.cache.get(GUILD_ID)
            || await client.guilds.fetch(GUILD_ID).catch(() => null);

        if (!guild) return false;

        // Une récupération incomplète des membres ne doit pas
        // déclencher une distribution partielle.
        try {
            await guild.members.fetch();
        } catch (err) {
            console.error(
                '[RegaDex] Impossible de récupérer les membres pour les boosters hebdomadaires :',
                err
            );
            return false;
        }

        const targets = [...guild.members.cache.values()]
            .filter(m => !m.user.bot && hasTcgRole(m));

        if (targets.length === 0) {
            console.warn(
                '[RegaDex] Distribution hebdomadaire ignorée : aucun membre Collectionneur.euse trouvé.'
            );
            return false;
        }

        // Marquer la distribution uniquement lorsque le serveur
        // et la liste des membres ont été récupérés.
        data.lastWeeklyBoosterKey = fridayKey;

        let credited = 0;
        let capped = 0;
        for (const m of targets) {
            const u = getOrCreateTcgUser(m.id);
            if ((u.inventory.weeklyBooster || 0) < MAX_WEEKLY_BOOSTERS) {
                u.inventory.weeklyBooster = (u.inventory.weeklyBooster || 0) + 1;
                credited++;
            } else {
                capped++;
            }
        }

        await tcgBridge.saveAll().catch(() => tcgBridge.demanderSauvegarde());

        const tcgChan = client.channels.cache.get(TCG_CHANNEL_ID)
            || await client.channels.fetch(TCG_CHANNEL_ID).catch(() => null);
        if (tcgChan) {
            const embed = new EmbedBuilder()
                .setColor(0xf1c40f)
                .setTitle('📅 Booster hebdomadaire du vendredi offert !')
                .setDescription(
                    `Bon vendredi les collectionneur·euses ! ☀️\n` +
                    (credited > 0
                        ? `**+1 Booster gratuit hebdomadaire** a été ajouté aux stocks des membres éligibles !\n\n`
                        : `Aucun booster supplémentaire n'a été distribué cette semaine : les membres éligibles sont déjà au plafond de stockage.\n\n`) +
                    `• 🎁 **Bénéficiaires :** **${credited}** membre${credited > 1 ? 's' : ''} crédité${credited > 1 ? 's' : ''}` +
                    (capped > 0 ? ` *(${capped} déjà au plafond de ${MAX_WEEKLY_BOOSTERS}/${MAX_WEEKLY_BOOSTERS})*` : '') + `\n` +
                    `• 📦 **Stock hebdo max :** **${MAX_WEEKLY_BOOSTERS}/${MAX_WEEKLY_BOOSTERS}** *(pense à ouvrir tes boosters avant vendredi prochain pour ne pas bloquer le suivant !)*\n\n` +
                    `👉 Tape \`!tcggo\` ou \`!open\` pour gérer tes boosters !`
                )
                .setFooter({ text: `RegaDex ${SET1_NAME} • Bonus du vendredi 8h` })
                .setTimestamp();

            await tcgChan.send({
                content: `<@&${TCG_ROLE_ID}>`,
                embeds: [embed],
                allowedMentions: { roles: [TCG_ROLE_ID] }
            }).catch(() => {});
        }
        return true;
    } catch (err) {
        console.error('Erreur verifierBoosterHebdoTcg:', err);
        return false;
    } finally {
        distributionHebdoEnCours = false;
    }
}

function armerNotifBooster(userId, client) {
    if (notifTimers.has(userId)) {
        clearTimeout(notifTimers.get(userId));
        notifTimers.delete(userId);
    }

    const data = getStoreData();
    const notif = data.notifs?.[userId];
    if (!notif) return;

    const u = getOrCreateTcgUser(userId);
    const freq = (notif.frequency === 'full' || (!notif.frequency && u.notifFreq === 'full')) ? 'full' : 'each';
    notif.frequency = freq;

    const nextAt = getNextBoosterTimestamp(u);
    if (!nextAt) {
        // Choix permanent conservé même lorsque le stock atteint sa capacité individuelle maximale.
        notif.notifyAt = null;
        notif.armedAtFreeCount = u.freeBoosters;
        tcgBridge.demanderSauvegarde();
        return;
    }

    notif.notifyAt = freq === 'full' ? getFullBoosterTimestamp(u) : nextAt;
    notif.armedAtFreeCount = u.freeBoosters;

    const delay = Math.max(1000, nextAt - Date.now());
    const safeDelay = Math.min(delay, 2147483000);

    const timer = setTimeout(async () => {
        notifTimers.delete(userId);
        const latestData = getStoreData();
        const latestNotif = latestData.notifs?.[userId];
        if (!latestNotif) return;

        const userObj = getOrCreateTcgUser(userId);
        const currentFreq = latestNotif.frequency === 'full' ? 'full' : 'each';

        const maxFree = getMaxFreeBoosters(userObj);

        if (currentFreq === 'full') {
            if (userObj.freeBoosters < maxFree && getNextBoosterTimestamp(userObj)) {
                return armerNotifBooster(userId, client);
            }
            latestNotif.notifyAt = null;
            latestNotif.armedAtFreeCount = userObj.freeBoosters;
            tcgBridge.demanderSauvegarde();
        } else {
            if (userObj.freeBoosters <= (latestNotif.armedAtFreeCount ?? 0) && getNextBoosterTimestamp(userObj)) {
                return armerNotifBooster(userId, client);
            }
            if (userObj.freeBoosters < maxFree && getNextBoosterTimestamp(userObj)) {
                armerNotifBooster(userId, client);
            } else {
                latestNotif.notifyAt = null;
                latestNotif.armedAtFreeCount = userObj.freeBoosters;
                tcgBridge.demanderSauvegarde();
            }
        }

        try {
            const c = client || tcgBridge.client;
            if (!c) return;
            const notifEmbed = new EmbedBuilder()
                .setColor(0xf1c40f)
                .setTitle('🃏 Booster gratuit RegaDex disponible !')
                .setDescription(
                    `Un **booster gratuit RegaDex** est disponible ! Choisis ton Set à l’ouverture.\n` +
                    `Stock gratuit actuel : **${userObj.freeBoosters}/${getMaxFreeBoosters(userObj)}**\n\n` +
                    `👉 Ouvre-le avec le bouton ci-dessous ou garde-le en réserve.`
                );

            const guild=c.guilds.cache.get(GUILD_ID);
            const recipient=guild?.members.cache.get(userId)||(guild?await guild.members.fetch(userId).catch(()=>null):null)||await c.users.fetch(userId).catch(()=>null);
            const notificationCanvas=await tcgOptionalCanvas(()=>boosterAvailableCanvas315(userObj.freeBoosters,getMaxFreeBoosters(userObj),recipient));
            if(notificationCanvas)notifEmbed.setTitle(null).setDescription(null).setImage('attachment://'+notificationCanvas.name);
            const notificationFiles=notificationCanvas?[notificationCanvas]:[];
            const channelRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:open:${userId}`)
                    .setLabel('Ouvrir le booster')
                    .setEmoji('🎁')
                    .setStyle(ButtonStyle.Success),
                buildAccueilButton(userId),
                buildCloseButton(userId)
            );

            if (latestNotif.mode === 'dm') {
                const dmEmbed = buildBoosterAvailableDmEmbed315(userObj,notificationCanvas);
                const dmRow = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setLabel('Aller ouvrir dans #tcg')
                        .setEmoji('📍')
                        .setStyle(ButtonStyle.Link)
                        .setURL(`https://discord.com/channels/${GUILD_ID}/${TCG_CHANNEL_ID}`)
                );

                const user = await c.users.fetch(userId).catch(() => null);
                let dmOk = false;
                if (user) {
                    dmOk = await user.send({ embeds: [dmEmbed], components: [dmRow],files:notificationFiles }).then(() => true).catch(() => false);
                }
                if (!dmOk) {
                    const fallbackCh = await c.channels.fetch(latestNotif.channelId || TCG_CHANNEL_ID).catch(() => null);
                    if (fallbackCh) {
                        await fallbackCh.send({
                            content: `<@${userId}> *(Tes MP Discord étant fermés, je te préviens ici)*`,
                            embeds: [notifEmbed],
                            components: [channelRow],files:notificationFiles
                        }).catch(() => {});
                    }
                }
            } else {
                const ch = await c.channels.fetch(latestNotif.channelId || TCG_CHANNEL_ID).catch(() => null);
                if (ch) {
                    await ch.send({
                        content: `<@${userId}>`,
                        embeds: [notifEmbed],
                        components: [channelRow],files:notificationFiles
                    }).catch(() => {});
                }
            }
        } catch (err) { console.warn('[TCG] Notification différée échouée :', userId, err); }
    }, safeDelay);

    notifTimers.set(userId, timer);
}

function restaurerNotifsTcg(client) {
    void recoverPendingBoosterAnimations(client).catch(console.error);
    void restoreBoosterSessions(client).catch(console.error);
    try { prepareActiveMarketProxies(); } catch(error) { console.warn('[RegaDex] Préparation marché :',error); }
    try { prepareCollectionProxies(); } catch(error) { console.warn('[RegaDex] Préparation collections :',error); }
    const data = getStoreData();
    let collectionMigrationChanged=false;
    for(const [uid,u] of Object.entries(data.users||{})){
        if(isSandboxId(uid)||!u||typeof u!=='object')continue;
        if(P315.reconcileCirque(u).changed)collectionMigrationChanged=true;
    }
    if(collectionMigrationChanged)tcgBridge.demanderSauvegarde();
    if (!data.notifs) return;
    for (const uid of Object.keys(data.notifs)) {
        armerNotifBooster(uid, client);
    }
}

async function disableNotifButtonsOnMessage(message) {
    if (!message || !Array.isArray(message.components) || message.components.length === 0) return;
    let modified = false;
    const updatedRows = message.components.map(row => {
        const newRow = new ActionRowBuilder();
        for (const comp of row.components) {
            const json = comp.toJSON();
            if (json.custom_id && (json.custom_id.startsWith('tcg:notif:here:') || json.custom_id.startsWith('tcg:notif:dm:'))) {
                json.disabled = true;
                modified = true;
            }
            newRow.addComponents(ButtonBuilder.from(json));
        }
        return newRow;
    });
    if (modified) {
        await message.edit({ components: updatedRows }).catch(() => {});
    }
}

// ==========================================
//   GAINS DE POINTS REGADEX (MSG / VOCAL / RLT)
// ==========================================

function trackTcgMessagePoint(userId, member) {
    if (!member?.roles?.cache?.has(TCG_ROLE_ID)) return;
    const u = getOrCreateTcgUser(userId);
    u.msgProgress = (u.msgProgress || 0) + 1;
    if (u.msgProgress >= MESSAGES_PER_POINT) {
        u.msgProgress -= MESSAGES_PER_POINT;
        P315.credit(u, 1);
    }
    progress315(userId, u, [{type:'messages',amount:1}]);
}

function trackTcgVocalMinute(userId, member, voiceChannelId) {
    if (!voiceChannelId || voiceChannelId === AFK_VOCAL_CHANNEL_ID) return;
    if (!member?.roles?.cache?.has(TCG_ROLE_ID)) return;
    const u = getOrCreateTcgUser(userId);
    u.vocalMinutes = (u.vocalMinutes || 0) + 1;
    if (u.vocalMinutes >= VOCAL_MINUTES_PER_POINT) {
        u.vocalMinutes = 0;
        P315.credit(u, 1);
    }
}

function trackTcgRoulettePoint(userId, member) {
    if (!member?.roles?.cache?.has(TCG_ROLE_ID)) return null;

    const u = getOrCreateTcgUser(userId);
    const pointsGagnes = P315.credit(u, 2);
    progress315(userId, u, [{type:'roulette',amount:1}]);
    tcgBridge.demanderSauvegarde();

    return {
        pointsGagnes,
        nouveauSolde: u.points
    };
}

// ==========================================
//   CONTRÔLES D'ACCÈS & RÉSOLUTION MEMBRE/CARTE
// ==========================================

function hasTcgRole(member) {
    if (!member) return false;
    return member.roles?.cache?.has(TCG_ROLE_ID) || false;
}

function isAllowedTcgChannel(channel) {
    if (!channel) return false;
    if (channel.id === TCG_CHANNEL_ID || channel.id === TCG_TEST_CHANNEL_ID) return true;
    if (channel.isThread && channel.isThread() && (channel.parentId === TCG_CHANNEL_ID || channel.parentId === TCG_TEST_CHANNEL_ID)) {
        return true;
    }
    return false;
}

function isAllowedFlexChannel(channel) {
    if (!channel) return false;
    if (isAllowedTcgChannel(channel)) return true;
    if (channel.id === SHITPOST_CHANNEL_ID) return true;
    if (channel.isThread && channel.isThread() && channel.parentId === SHITPOST_CHANNEL_ID) {
        return true;
    }
    return false;
}

function getUserCompletionStats(u, setNumber = null, includePrivate = false) {
    const list = getSetCatalog(setNumber, includePrivate);
    const setCfg = getSetConfig(setNumber || DEFAULT_SET_NUMBER);
    let uniqueCount = 0;
    let totalCopies = 0;
    const byCategory = {
        'Items': { owned: 0, total: 0 },
        'Personnages': { owned: 0, total: 0 },
        'Références': { owned: 0, total: 0 }
    };

    for (const c of list) {
        if (byCategory[c.category]) byCategory[c.category].total++;
        const q = u.cards?.[c.id] || 0;
        if (q > 0) {
            uniqueCount++;
            totalCopies += q;
            if (byCategory[c.category]) byCategory[c.category].owned++;
        }
    }
    const fallbackTotal = setNumber
        ? setCfg.totalExpected
        : getPublicSets().reduce((acc, s) => acc + s.totalExpected, 0);
    return { uniqueCount, totalCopies, totalSet: list.length || fallbackTotal, byCategory };
}

function checkAndGrantCompletionMilestones(userId, setNumber = DEFAULT_SET_NUMBER) {
    if (isSandboxId(userId)) return { unlocked: [], totalBonusPts: 0, masteredSets: [] };
    const u = getOrCreateTcgUser(userId);
    const comp = getUserCompletionStats(u, setNumber);
    if (!comp.totalSet || comp.totalSet <= 0) return { unlocked: [], totalBonusPts: 0, masteredSets: [] };

    const setKey = String(setNumber);
    if (!u.completionMilestones || typeof u.completionMilestones !== 'object') {
        u.completionMilestones = {};
    }
    if (!Array.isArray(u.completionMilestones[setKey])) {
        u.completionMilestones[setKey] = [];
    }
    if (!u.masteredSets || typeof u.masteredSets !== 'object') {
        u.masteredSets = {};
    }

    const setCfg = getSetConfig(setNumber);
    const exactPct = (comp.uniqueCount / comp.totalSet) * 100;
    const unlocked = [];
    const masteredSets = [];
    let totalBonusPts = 0;

    for (const m of COMPLETION_MILESTONES) {
        const reached = m.pct === 100 ? (comp.uniqueCount >= comp.totalSet) : (exactPct >= m.pct);
        if (reached && !u.completionMilestones[setKey].includes(m.pct)) {
            u.completionMilestones[setKey].push(m.pct);
            P315.credit(u, m.reward);
            totalBonusPts += m.reward;
            unlocked.push({ pct: m.pct, reward: m.reward, setNumber, setName: setCfg.name });

            if (m.pct === 100 && !u.masteredSets[setKey]) {
                u.masteredSets[setKey] = Date.now();
                u.inventory.masterBooster = (u.inventory.masterBooster || 0) + 2;
                masteredSets.push(setNumber);
            }
        }
    }

    if (unlocked.length > 0) {
        tcgBridge.demanderSauvegarde();
    }
    return { unlocked, totalBonusPts, masteredSets };
}

function getCardDuplicateOwners(cardId, excludeUserId = null) {
    const data = getStoreData();
    const owners = [];
    for (const [uid, u] of Object.entries(data.users || {})) {
        if (isSandboxId(uid) || uid === excludeUserId) continue;
        const qty = u?.cards?.[cardId] || 0;
        if (qty >= 2) {
            owners.push({ uid, qty, extra: qty - 1 });
        }
    }
    owners.sort((a, b) => b.qty - a.qty);
    return owners;
}

function getSanitizedWishlist(u) {
    if (!Array.isArray(u?.wishlist)) return [];
    const includePrivate = u === tcgxSandboxUser;
    const seen = new Set();
    const valid = [];
    for (const id of u.wishlist) {
        const card = cardById.get(id);
        if (card && isSetAccessible(card.setNumber || DEFAULT_SET_NUMBER, includePrivate) && !seen.has(id)) {
            seen.add(id);
            valid.push(id);
            if (valid.length >= MAX_WISHLIST) break;
        }
    }
    return valid;
}

function resolveCardQuery(rawQuery, preferredSetNumber = null) {
    if (!rawQuery) return { card: null, matches: [], isCodeQuery: false };
    const q = String(rawQuery).trim();
    if (!q) return { card: null, matches: [], isCodeQuery: false };

    const cleaned = q.replace(/^#/, '').trim();

    // 0. Format Carte Perso : Spé-01, Spe-1, Spé 01
    const persoMatch = cleaned.match(/^sp[eé]\s*[-]?\s*(\d+)$/iu);
    if (persoMatch) {
        const rawDigits = persoMatch[1];
        const numVal = parseInt(rawDigits, 10);
        const exactPerso = persoCatalog.find(c => c.id.toLowerCase() === `spé-${rawDigits}`.toLowerCase())
            || persoByNumValue.get(numVal)
            || null;
        if (exactPerso) return { card: exactPerso, matches: [exactPerso], isCodeQuery: true };
        return { card: null, matches: [], isCodeQuery: true };
    }

    // 1. Format explicite 1-48, 2-48, 1-Ø12, Ø12, 48 ([SET 2] multi-sets)
    const codeMatch = cleaned.match(/^(?:(?:set\s*)?(\d+)\s*[-\s]\s*)?(Ø|O)?\s*(\d+)$/iu);
    if (codeMatch) {
        const explicitSet = codeMatch[1] ? parseInt(codeMatch[1], 10) : null;
        const isNeg = Boolean(codeMatch[2]);
        const num = parseInt(codeMatch[3], 10);
        const numKey = isNeg ? `Ø${num}` : `${num}`;

        if (explicitSet !== null) {
            const fullId = `${explicitSet}-${numKey}`.toUpperCase();
            const found = isSetAccessible(explicitSet) ? (cardByNumCode.get(fullId) || cardById.get(`${explicitSet}-${numKey}`)) : null;
            if (found) return { card: found, matches: [found], isCodeQuery: true };
        } else {
            const codeMatches = getSetCatalog().filter(c => c.numCode.toUpperCase() === numKey.toUpperCase());
            if (codeMatches.length === 1) {
                return { card: codeMatches[0], matches: codeMatches, isCodeQuery: true };
            }
            if (codeMatches.length > 1) {
                if (preferredSetNumber) {
                    const pref = codeMatches.find(c => (c.setNumber || 1) === preferredSetNumber);
                    if (pref) return { card: pref, matches: codeMatches, isCodeQuery: true };
                }
                return { card: null, matches: codeMatches, isCodeQuery: true };
            }
        }
    }

    // 2. Recherche intelligente par nom + modificateurs optionnels (rareté, holo, set)
    const normQ = normalizeText(q);
    if (!normQ) return { card: null, matches: [], isCodeQuery: false };
    const allSearchable = [...getSetCatalog(), ...persoCatalog];

    // 2a. Les correspondances exactes seront vérifiées après
    // l'analyse des modificateurs de rareté et de variante.

    // 2b. Extraction des mots-clés de rareté / holo / set ("epsys full art", "tasty crousty full art", etc.)
    let stripped = ` ${normQ} `;
    let wantedRarity = null;
    let wantedHolo = null;
    let wantedPerso = false;
    let wantedSet = null;

    const setInText = stripped.match(/\bset\s*(\d+)\b/);
    if (setInText) {
        wantedSet = parseInt(setInText[1], 10);
        stripped = stripped.replace(/\bset\s*\d+\b/g, ' ');
    }

    const hasFullArt = /\b(?:full\s*arts?|fullart|fa)\b/.test(stripped);
    const hasNegative = /\b(?:negatives?|negatifs?|neg)\b/.test(stripped);

    if (hasFullArt || hasNegative) {
        // "Full Art Négative" ou "Full Art Négatif" désigne la Négative.
        // "Full Art" seul désigne exclusivement la Full Art normale.
        wantedRarity = hasNegative ? 'Négative' : 'Full Art';

        stripped = stripped
            .replace(/\b(?:full\s*arts?|fullart|fa)\b/g, ' ')
            .replace(/\b(?:negatives?|negatifs?|neg)\b/g, ' ');
    } else if (/\b(?:legendaires?|leg)\b/.test(stripped)) {
        wantedRarity = 'Légendaire';
        stripped = stripped.replace(/\b(?:legendaires?|leg)\b/g, ' ');
    } else if (/\b(?:epiques?|epic)\b/.test(stripped)) {
        wantedRarity = 'Épique';
        stripped = stripped.replace(/\b(?:epiques?|epic)\b/g, ' ');
    } else if (/\b(?:rares?)\b/.test(stripped)) {
        wantedRarity = 'Rare';
        stripped = stripped.replace(/\b(?:rares?)\b/g, ' ');
    } else if (/\b(?:communes?|commons?)\b/.test(stripped)) {
        wantedRarity = 'Commune';
        stripped = stripped.replace(/\b(?:communes?|commons?)\b/g, ' ');
    } else if (/\b(?:personnalisees?|perso|speciales?)\b/.test(stripped)) {
        wantedPerso = true;
        stripped = stripped.replace(/\b(?:personnalisees?|perso|speciales?)\b/g, ' ');
    }

    if (/\b(?:holographiques?|holos?)\b/.test(stripped)) {
        wantedHolo = true;
        stripped = stripped.replace(/\b(?:holographiques?|holos?)\b/g, ' ');
    }

    const cleanNameQuery = stripped.replace(/\s+/g, ' ').trim();
    const filteredPool = allSearchable.filter(c => {
        if (wantedRarity && c.rarity !== wantedRarity) return false;
        if (wantedPerso && !c.isPerso) return false;
        if (wantedHolo === true && !c.isHolo) return false;
        if (wantedSet !== null && Number(c.setNumber) !== wantedSet) return false;
        return true;
    });

    // Ne jamais ignorer une rareté explicitement demandée.
    const searchPool = (wantedRarity || wantedPerso || wantedHolo || wantedSet !== null)
        ? filteredPool
        : allSearchable;

    if (searchPool.length === 0) {
        return { card: null, matches: [], isCodeQuery: false };
    }
    if (!cleanNameQuery && filteredPool.length > 0) {
        if (filteredPool.length === 1) return { card: filteredPool[0], matches: filteredPool, isCodeQuery: false };
        return { card: null, matches: filteredPool, isCodeQuery: false };
    }

    const effectiveQuery = cleanNameQuery || normQ;

    const exactFiltered = searchPool.filter(c =>
        c.normalizedName === effectiveQuery ||
        c.normalizedDisplayName === effectiveQuery ||
        c.normalizedBaseName === effectiveQuery
    );
    if (exactFiltered.length === 1) return { card: exactFiltered[0], matches: exactFiltered, isCodeQuery: false };
    if (exactFiltered.length > 1) return { card: null, matches: exactFiltered, isCodeQuery: false };

    const tokens = effectiveQuery.split(/\s+/).filter(Boolean);
    const compactQ = effectiveQuery.replace(/\s+/g, '');
    const partial = searchPool.filter(c => {
        const hay = `${c.normalizedDisplayName || ''} ${c.normalizedBaseName || ''} ${c.normalizedName || ''}`;
        const compactHay = hay.replace(/\s+/g, '');
        if (hay.includes(effectiveQuery) || (compactQ.length >= 3 && compactHay.includes(compactQ))) return true;
        if (tokens.length > 1 && tokens.every(t => hay.includes(t))) return true;
        return c.id.toLowerCase() === cleaned.toLowerCase();
    });
    if (partial.length === 1) return { card: partial[0], matches: partial, isCodeQuery: false };
    if (partial.length > 1) return { card: null, matches: partial, isCodeQuery: false };

    // 2c. Fallback sur tout le catalogue (si un mot de rareté faisait partie du nom de la carte)
    const rawTokens = normQ.split(/\s+/).filter(Boolean);
    const fallbackMatches = allSearchable.filter(c => {
        const hay = `${c.normalizedDisplayName || ''} ${c.normalizedBaseName || ''} ${normalizeText(c.rarity)}`;
        return rawTokens.every(t => hay.includes(t));
    });
    if (fallbackMatches.length === 1) return { card: fallbackMatches[0], matches: fallbackMatches, isCodeQuery: false };
    return { card: null, matches: fallbackMatches, isCodeQuery: false };
}

async function resolveMemberArg(message, rawArg, onResolved) {
    const mentioned = message.mentions?.users?.first();
    if (mentioned) {
        const m = await message.guild.members.fetch(mentioned.id).catch(() => null);
        return onResolved(m || mentioned);
    }

    const clean = (rawArg || '').trim();
    if (!clean) return onResolved(null);

    if (/^\d{17,20}$/.test(clean)) {
        const m = await message.guild.members.fetch(clean).catch(() => null);
        if (m) return onResolved(m);
        return replySilent(message, '❌ Membre introuvable avec cet ID.');
    }

    const res = tcgBridge.findMemberByName(message.guild, clean);
    if (res.found) return onResolved(res.found);
    if (res.multiple) {
        return tcgBridge.askDisambiguation(message, message.guild, res.candidates, async (chosenUser) => {
            const m = await message.guild.members.fetch(chosenUser.id).catch(() => null);
            await onResolved(m || chosenUser);
        });
    }
    return replySilent(message, `❌ Aucun membre trouvé pour \`${clean}\`.`);
}

// ==========================================
//   TIRAGE DE BOOSTER (PROBAS, HOLO, PITY)
// ==========================================

function getRarityBaseWeightSums(setNumber = null, includePrivate = false) {
    const sums = {};
    for (const c of getSetCatalog(setNumber, includePrivate)) {
        sums[c.rarity] = (sums[c.rarity] || 0) + (c.isHolo ? 1 : 2);
    }
    return sums;
}

function isCardPullGuaranteed(cardId, userId = null, member = null) {
    if (!cardId || isSandboxId(userId)) return false;
    const data = getStoreData();
    const boosts = data.pullBoosts || {};

    if (userId && boosts[userId]?.[cardId] === PULL_BOOST_GUARANTEED) {
        return true;
    }

    const hasRole = member ? hasTcgRole(member) : Boolean(userId);
    if (hasRole && boosts[PULL_BOOST_ROLE_KEY]?.[cardId] === PULL_BOOST_GUARANTEED) {
        return true;
    }

    return false;
}

function getNextBoosterGuaranteedCards(userId, setPool) {
    if (!userId || isSandboxId(userId)) return [];
    const boosts = getStoreData().pullBoosts?.[userId] || {};
    return setPool.filter(c => boosts[c.id] === PULL_BOOST_ONCE);
}

function consumeNextBoosterGuarantees(userId, cards) {
    if (!userId || isSandboxId(userId) || !cards.length) return;
    const data = getStoreData();
    const map = data.pullBoosts?.[userId];
    if (!map) return;
    let changed = false;
    for (const card of cards) {
        if (map[card.id] === PULL_BOOST_ONCE) {
            delete map[card.id];
            changed = true;
        }
    }
    if (changed) {
        if (!Object.keys(map).length) delete data.pullBoosts[userId];
        tcgBridge.demanderSauvegarde();
    }
}

function getTripleTrollCards(userId = null, member = null) {
    if (isSandboxId(userId)) return [];
    const data = getStoreData();
    const boosts = data.pullBoosts || {};
    const found = [];
    const seenIds = new Set();

    const collectFromMap = (map) => {
        if (!map || typeof map !== 'object') return;
        for (const [cid, val] of Object.entries(map)) {
            if (val === PULL_BOOST_TRIPLE && !seenIds.has(cid)) {
                const c = cardById.get(cid);
                if (c) {
                    found.push(c);
                    seenIds.add(cid);
                }
            }
        }
    };

    if (userId) collectFromMap(boosts[userId]);
    const hasRole = member ? hasTcgRole(member) : Boolean(userId);
    if (hasRole) collectFromMap(boosts[PULL_BOOST_ROLE_KEY]);

    return found;
}

function getCardPullMultiplier(cardId, userId = null, member = null) {
    if (!cardId || isSandboxId(userId)) return 1;
    const data = getStoreData();
    const boosts = data.pullBoosts || {};
    let mult = 1;

    const userMult = userId ? boosts[userId]?.[cardId] : null;
    if (typeof userMult === 'number' && userMult > 1) {
        mult = Math.max(mult, userMult);
    }

    const roleMult = boosts[PULL_BOOST_ROLE_KEY]?.[cardId];
    const hasRole = member ? hasTcgRole(member) : Boolean(userId);
    if (hasRole && typeof roleMult === 'number' && roleMult > 1) {
        mult = Math.max(mult, roleMult);
    }

    return mult;
}

function getRarityPunishmentFactor(rarity, userId = null) {
    if (!rarity || !userId || isSandboxId(userId)) return 1;
    const data = getStoreData();
    const factor = data.pullPunishments?.[userId]?.[rarity];
    if (typeof factor === 'number' && factor >= 0 && factor < 1) {
        return factor;
    }
    return 1;
}

function getEffectiveCardWeight(
    card,
    raritySums,
    userId = null,
    member = null,
    rarityWeights = RARITY_WEIGHTS
) {
    if (!card) return 0;

    const punishFactor = getRarityPunishmentFactor(card.rarity, userId);
    if (punishFactor <= 0) return 0;

    const rarityW = rarityWeights[card.rarity] || 0;
    const denom = raritySums[card.rarity] || 1;

    const cardBaseShare = rarityW * ((card.isHolo ? 1 : 2) / denom);
    const mult = getCardPullMultiplier(card.id, userId, member);

    return cardBaseShare * mult * punishFactor;
}

function getRarityPullSummary(userId = null, member = null) {
    const publicCatalog = getSetCatalog();
    const raritySums = getRarityBaseWeightSums();
    const totalsByRarity = {};
    let totalW = 0;
    for (const r of RARITY_LIST) totalsByRarity[r] = 0;
    for (const c of publicCatalog) {
        const w = getEffectiveCardWeight(c, raritySums, userId, member);
        totalsByRarity[c.rarity] = (totalsByRarity[c.rarity] || 0) + w;
        totalW += w;
    }
    const result = {};
    for (const r of RARITY_LIST) {
        result[r] = totalW > 0 ? (totalsByRarity[r] / totalW) * 100 : 0;
    }
    return result;
}

function getCardPullProbability(card, luckyUsed = false, userId = null, member = null) {
    if (!card) return 0;
    const setNumber = card.setNumber || DEFAULT_SET_NUMBER;
    const raritySums = getRarityBaseWeightSums(setNumber, isSandboxId(userId));
    const pool = getSetCatalog(setNumber, isSandboxId(userId)).filter(c => !(luckyUsed && c.rarity === 'Commune'));
    let totalW = 0;
    let cardW = 0;
    for (const c of pool) {
        const w = getEffectiveCardWeight(c, raritySums, userId, member);
        totalW += w;
        if (c.id === card.id) cardW = w;
    }
    if (totalW <= 0) return 0;
    return (cardW / totalW) * 100;
}

function formatPullPercent(pct) {
    if (!Number.isFinite(pct) || pct <= 0) return '0';
    let decimals = 2;
    if (pct < 0.01) decimals = 4;
    else if (pct < 0.1) decimals = 3;
    else if (pct >= 10) decimals = 1;
    let str = pct.toFixed(decimals);
    if (str.includes('.')) {
        str = str.replace(/0+$/, '').replace(/\.$/, '');
    }
    return str.replace('.', ',');
}

function pickWeightedCard(candidates, raritySums, userId = null, member = null) {
    if (!candidates || candidates.length === 0) return null;

    const weightedCandidates = candidates
        .map(card => ({
            card,
            weight: getEffectiveCardWeight(
                card,
                raritySums,
                userId,
                member
            )
        }))
        .filter(entry =>
            Number.isFinite(entry.weight) &&
            entry.weight > 0
        );

    if (weightedCandidates.length === 0) {
        return null;
    }

    const totalWeight = weightedCandidates.reduce(
        (sum, entry) => sum + entry.weight,
        0
    );

    let roll = Math.random() * totalWeight;

    for (const entry of weightedCandidates) {
        roll -= entry.weight;

        if (roll <= 0) {
            return entry.card;
        }
    }

    return weightedCandidates[weightedCandidates.length - 1].card;
}

function pickFocusCard(
    candidates,
    raritySums,
    userId = null,
    member = null,
    focusCategory = null,
    forcedRarity = null
) {
    const categories = ['Items', 'Personnages', 'Références'];

    if (!candidates?.length) return null;

    if (!categories.includes(focusCategory)) {
        return pickWeightedCard(candidates, raritySums, userId, member);
    }

    const rarityWeights = FOCUS_RARITY_WEIGHTS;

    const weightedCandidates = candidates.filter(c =>
        getEffectiveCardWeight(
            c,
            raritySums,
            userId,
            member,
            rarityWeights
        ) > 0
    );

    // Ne jamais réintroduire une carte interdite par un poids nul.
    const available = weightedCandidates;

    if (available.length === 0) {
        return null;
    }

    const weightedPick = (pool) => {
        if (!pool.length) return null;

        const entries = pool
            .map(card => ({
                card,
                weight: getEffectiveCardWeight(
                    card,
                    raritySums,
                    userId,
                    member,
                    rarityWeights
                )
            }))
            .filter(entry =>
                Number.isFinite(entry.weight) &&
                entry.weight > 0
            );

        if (entries.length === 0) {
            return null;
        }

        const total = entries.reduce(
            (sum, entry) => sum + entry.weight,
            0
        );

        let roll = Math.random() * total;

        for (const entry of entries) {
            roll -= entry.weight;

            if (roll <= 0) {
                return entry.card;
            }
        }

        return entries[entries.length - 1].card;
    };

    let rarity = forcedRarity;

    if (!rarity) {
        const rarityTotals = new Map();

        for (const card of available) {
            const weight = getEffectiveCardWeight(
                card,
                raritySums,
                userId,
                member,
                rarityWeights
            );

            rarityTotals.set(
                card.rarity,
                (rarityTotals.get(card.rarity) || 0) + weight
            );
        }

        const entries = [...rarityTotals.entries()]
            .filter(([, weight]) => weight > 0);

        const total = entries.reduce(
            (sum, [, weight]) => sum + weight,
            0
        );

        if (total <= 0) {
            return weightedPick(available);
        }

        let roll = Math.random() * total;

        for (const [candidateRarity, weight] of entries) {
            roll -= weight;

            if (roll <= 0) {
                rarity = candidateRarity;
                break;
            }
        }

        if (!rarity) rarity = entries[entries.length - 1][0];
    }

    const rarityPool = available.filter(c => c.rarity === rarity);

    if (!rarityPool.length) {
        // Une rareté explicitement imposée ne peut jamais
        // être remplacée silencieusement par une autre.
        // L'appelant décidera comment gérer l'absence
        // de candidat autorisé.
        if (forcedRarity) {
            return null;
        }

        return weightedPick(available);
    }

    const availableCategories = categories.filter(category =>
        rarityPool.some(c => c.category === category)
    );

    if (!availableCategories.length) {
        return weightedPick(rarityPool);
    }

    // Focus filtre strictement la catégorie sélectionnée.
    const finalPool = rarityPool.filter(c => c.category === focusCategory);
    return weightedPick(finalPool);
}

function drawGodPackCards(
    setNumber = DEFAULT_SET_NUMBER,
    userId = null,
    member = null,
    cardCount = 3,
    focusCategory = null
) {
    const includePrivate = isSandboxId(userId);
    const setPool = getSetCatalog(setNumber, includePrivate);
    const raritySums = getRarityBaseWeightSums(setNumber, includePrivate);
    const picked = [];
    const pickedIds = new Set();

    const pickByRarity = (targetRarity) => {
        const rarityWeights = focusCategory
            ? FOCUS_RARITY_WEIGHTS
            : RARITY_WEIGHTS;

        // Ne retenir que les cartes autorisées par les poids
        // effectifs, y compris les punitions de rareté.
        const candidates = setPool.filter(c =>
            (!focusCategory || c.category === focusCategory) &&
            c.rarity === targetRarity &&
            !pickedIds.has(c.id) &&
            getEffectiveCardWeight(
                c,
                raritySums,
                userId,
                member,
                rarityWeights
            ) > 0
        );

        if (candidates.length === 0) {
            return null;
        }

        const c = focusCategory
            ? pickFocusCard(
                candidates,
                raritySums,
                userId,
                member,
                focusCategory,
                targetRarity
            )
            : pickWeightedCard(
                candidates,
                raritySums,
                userId,
                member
            );

        if (c) {
            picked.push(c);
            pickedIds.add(c.id);
        }

        return c;
    };

    // 1 Légendaire + 1 Full Art + une troisième carte.
    // Le Set 2 a 10% de chance de placer une Secrète en troisième position.
    pickByRarity('Légendaire');
    pickByRarity('Full Art');
    const thirdRarity = setNumber === 2 && Math.random() < 0.1
        ? 'Secrète'
        : (Math.random() < 0.5 ? 'Full Art' : 'Négative');
    if (!pickByRarity(thirdRarity)) {
        pickByRarity(thirdRarity === 'Full Art' ? 'Négative' : 'Full Art');
    }

    while (picked.length < cardCount) {
        const roll = Math.random();

        const extraRarity =
            roll < 0.45
                ? 'Légendaire'
                : (roll < 0.80 ? 'Full Art' : 'Négative');

        // Un God Pack ne contient que des Légendaires,
        // Full Art et Négatives.
        // Si ces raretés sont indisponibles, le tirage
        // incomplet sera refusé par drawBoosterCards,
        // qui poursuivra avec un booster normal.
        if (
            !pickByRarity(extraRarity) &&
            !pickByRarity('Légendaire') &&
            !pickByRarity('Full Art') &&
            !pickByRarity('Négative')
        ) {
            break;
        }
    }

    const secretCard = picked.find(card => card.rarity === 'Secrète');
    const ordered = picked.filter(card => card.rarity !== 'Secrète').sort((a, b) => {
        const ra = RARITY_ORDER[a.rarity] ?? 0;
        const rb = RARITY_ORDER[b.rarity] ?? 0;
        if (ra !== rb) return ra - rb;
        if (a.isHolo !== b.isHolo) return a.isHolo ? 1 : -1;
        return a.sortIndex - b.sortIndex;
    });
    if (secretCard && ordered.length >= 2) ordered.splice(2, 0, secretCard);
    else if (secretCard) ordered.push(secretCard);
    return ordered;
}

function drawBoosterCards(
    u,
    userId = null,
    member = null,
    setNumber = DEFAULT_SET_NUMBER,
    cardCount = 3,
    focusCategory = null
) {
    // Les tirages forcés ne doivent utiliser que les cartes
    // appartenant au set du booster en cours.
    const tripleCards = getTripleTrollCards(userId, member)
        .filter(c =>
            (c.setNumber || DEFAULT_SET_NUMBER) === setNumber
        );

    if (tripleCards.length > 0) {
        const pityWasActive = Boolean(u.pityRare);
        const pickedTriple = [];

        for (let i = 0; i < cardCount; i++) {
            pickedTriple.push(
                tripleCards[i % tripleCards.length]
            );
        }

        const allCommunes =
            pickedTriple.length === cardCount &&
            pickedTriple.every(c => c.rarity === 'Commune');

        const rareObtained = pickedTriple.some(
            c => c.rarity === 'Rare'
        );

        // Un tirage forcé ne doit pas faire disparaître
        // une pity si aucune Rare n'a été obtenue.
        u.pityRare =
            allCommunes ||
            (pityWasActive && !rareObtained);

        return {
            cards: pickedTriple,
            luckyUsed: false,
            pityUsed: pityWasActive && rareObtained,
            triggeredNextPity: u.pityRare,
            isGodPack: false,
            godBoostUsed: false,
            consumedGuaranteeCards: []
        };
    }

    const includePrivate = isSandboxId(userId);
    const setPool = getSetCatalog(setNumber, includePrivate);
    const onceCards = getNextBoosterGuaranteedCards(userId, setPool);
    const guaranteedPool = setPool.filter(c => isCardPullGuaranteed(c.id, userId, member) || onceCards.some(once => once.id === c.id));
    const guaranteedCards = guaranteedPool.length > cardCount
        ? sampleGuaranteedCards315(guaranteedPool, cardCount)
        : guaranteedPool;

    const godBoostActive = Boolean(u.activeBonuses?.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil);
    const godChance = godBoostActive ? (GOD_PACK_BASE_CHANCE * GOD_PACK_BOOST_MULT) : GOD_PACK_BASE_CHANCE;
    if (Math.random() < godChance) {
        const godCards = drawGodPackCards(
            setNumber,
            userId,
            member,
            cardCount,
            focusCategory
        );
        // Une garantie administrative reste prioritaire,
        // mais elle ne doit pas dénaturer un God Pack.
        // Si une carte garantie est de rareté inférieure
        // à Légendaire, le booster suit le tirage normal.
        const godCompatibleRarities = new Set([
            'Légendaire',
            'Full Art',
            'Négative',
            'Secrète'
        ]);

        const guaranteesCompatibleWithGodPack =
            guaranteedCards.every(c =>
                godCompatibleRarities.has(c.rarity)
            );

        if (
            godCards.length === cardCount &&
            guaranteesCompatibleWithGodPack
        ) {
            for (const gCard of guaranteedCards) {
                if (!godCards.some(c => c.id === gCard.id)) {
                    const replaceIdx = godCards.findIndex(c =>
                        !guaranteedCards.some(gc => gc.id === c.id)
                    );

                    if (replaceIdx !== -1) {
                        godCards[replaceIdx] = gCard;
                    }
                }
            }

            // Vérifier la composition APRÈS remplacement
            // par les éventuelles cartes garanties.
            const hasLegendary = godCards.some(
                c => c.rarity === 'Légendaire'
            );

            const hasFullArt = godCards.some(
                c => c.rarity === 'Full Art'
            );

            const onlyGodRarities = godCards.every(c =>
                c.rarity === 'Légendaire' ||
                c.rarity === 'Full Art' ||
                c.rarity === 'Négative' ||
                c.rarity === 'Secrète'
            );

            // Le God Pack doit conserver au minimum
            // une Légendaire et une Full Art.
            // Sinon, abandonner ce tirage exceptionnel
            // et continuer avec un booster normal.
            if (hasLegendary && hasFullArt && onlyGodRarities) {
                const secretCard = godCards.find(card => card.rarity === 'Secrète');
                const orderedGodCards = godCards.filter(card => card.rarity !== 'Secrète').sort((a, b) => {
                    const ra = RARITY_ORDER[a.rarity] ?? 0;
                    const rb = RARITY_ORDER[b.rarity] ?? 0;
                    if (ra !== rb) return ra - rb;
                    if (a.isHolo !== b.isHolo) return a.isHolo ? 1 : -1;
                    return a.sortIndex - b.sortIndex;
                });
                if (secretCard && orderedGodCards.length >= 2) orderedGodCards.splice(2, 0, secretCard);
                else if (secretCard) orderedGodCards.push(secretCard);
                godCards.splice(0, godCards.length, ...orderedGodCards);

                // Les garanties à usage unique ne sont pas encore consommées.
            // Elles seront validées après publication du booster.
            // Conserver la pity en attente si le God Pack
            // n'a pas satisfait la garantie d'une carte Rare.
            const rareObtainedInGodPack = godCards.some(
                c => c.rarity === 'Rare'
            );

            const pityUsedInGodPack =
                Boolean(u.pityRare) && rareObtainedInGodPack;

            if (pityUsedInGodPack) {
                u.pityRare = false;
            }

            return {
                cards: godCards,
                luckyUsed: false,
                pityUsed: pityUsedInGodPack,
                triggeredNextPity: Boolean(u.pityRare),
                isGodPack: true,
                godBoostUsed: godBoostActive,
                consumedGuaranteeCards: onceCards.filter(c =>
                    godCards.some(g => g.id === c.id)
                )
            };
            }
        }
    }

    const luckyActive = Boolean(u.activeBonuses?.luckyBooster);
    const pityActive = Boolean(u.pityRare);
    const raritySums = getRarityBaseWeightSums(setNumber, includePrivate);
    const picked = [];
    const pickedIds = new Set();

    let slots = cardCount;
    for (const gCard of guaranteedCards) {
        if (slots <= 0) break;
        if (!pickedIds.has(gCard.id)) {
            picked.push(gCard);
            pickedIds.add(gCard.id);
            slots--;
        }
    }

    // Si pityRare est actif : tenter de garantir une Rare
    // parmi les cartes effectivement autorisées.
    if (pityActive && slots > 0 && !picked.some(c => c.rarity === 'Rare')) {
        const rarityWeights = focusCategory
            ? FOCUS_RARITY_WEIGHTS
            : RARITY_WEIGHTS;

        const rareCandidates = setPool.filter(c =>
            (!focusCategory || c.category === focusCategory) &&
            c.rarity === 'Rare' &&
            !pickedIds.has(c.id) &&
            getEffectiveCardWeight(
                c,
                raritySums,
                userId,
                member,
                rarityWeights
            ) > 0
        );

        if (rareCandidates.length > 0) {
            const c = focusCategory
                ? pickFocusCard(
                    rareCandidates,
                    raritySums,
                    userId,
                    member,
                    focusCategory,
                    'Rare'
                )
                : pickWeightedCard(
                    rareCandidates,
                    raritySums,
                    userId,
                    member
                );

            // Ne jamais ajouter une carte inexistante.
            if (c) {
                picked.push(c);
                pickedIds.add(c.id);
                slots--;
            }
        }
    }

    for (let i = 0; i < slots; i++) {
        const rarityWeights = focusCategory
            ? FOCUS_RARITY_WEIGHTS
            : RARITY_WEIGHTS;

        let pool = setPool.filter(c =>
            (!focusCategory || c.category === focusCategory) &&
            !(luckyActive && c.rarity === 'Commune') &&
            !pickedIds.has(c.id) &&
            getEffectiveCardWeight(
                c,
                raritySums,
                userId,
                member,
                rarityWeights
            ) > 0
        );

        // Ne jamais annuler silencieusement la promesse
        // du Booster Chanceux : aucune Commune.
        // Si aucun candidat non Commun n'est disponible,
        // le tirage sera incomplet et l'ouverture échouera
        // avant publication, avec restauration des ressources.
        if (pool.length === 0 && luckyActive) {
            console.warn(
                `[RegaDex] Booster Chanceux impossible pour ${userId} : ` +
                'aucune carte non Commune autorisée disponible.'
            );
            break;
        }

        // Pour un booster normal, aucune carte interdite
        // par un poids nul ne doit être réintroduite.
        // Le contrôle commun ci-dessous gère le pool vide.

        // Le pool contient uniquement des cartes dont le poids
        // effectif est strictement positif.
        // Ne pas réintroduire les cartes exclues par une punition.
        if (pool.length === 0) {
            console.warn(
                `[RegaDex] Aucun candidat autorisé pour le booster de ${userId}.`
            );
            break;
        }

        const chosenCard = focusCategory
            ? pickFocusCard(
                pool,
                raritySums,
                userId,
                member,
                focusCategory
            )
            : pickWeightedCard(
                pool,
                raritySums,
                userId,
                member
            );

        if (!chosenCard) {
            console.warn(
                `[RegaDex] Tirage impossible pour ${userId} : poids disponibles nuls.`
            );
            break;
        }

        picked.push(chosenCard);
        pickedIds.add(chosenCard.id);
    }

    // Trier de la plus commune à la plus rare.
    picked.sort((a, b) => {
        const ra = RARITY_ORDER[a.rarity] ?? 0;
        const rb = RARITY_ORDER[b.rarity] ?? 0;
        if (ra !== rb) return ra - rb;
        if (a.isHolo !== b.isHolo) return a.isHolo ? 1 : -1;
        return a.sortIndex - b.sortIndex;
    });

    // Une pity active n'est consommée que si le booster
    // contient effectivement une carte Rare.
    const allCommunes =
        picked.length === cardCount &&
        picked.every(c => c.rarity === 'Commune');

    const rareObtained = picked.some(c => c.rarity === 'Rare');

    const pityStillPending = pityActive && !rareObtained;

    u.pityRare = allCommunes || pityStillPending;

    // Reporter la consommation des garanties jusqu'à la publication.
    const consumedGuaranteeCards = onceCards.filter(c =>
        picked.some(g => g.id === c.id)
    );

    return {
        cards: picked,
        luckyUsed: luckyActive,
        pityUsed: pityActive && rareObtained,
        triggeredNextPity: u.pityRare,
        isGodPack: false,
        godBoostUsed: godBoostActive,
        consumedGuaranteeCards
    };
}

// ==========================================
//   RENDU CANVAS (LEMON MILK BOLD + POLYFILL)
// ==========================================

function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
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

function scheduleProxyRamClear() {
    if (proxyRamClearTimer) clearTimeout(proxyRamClearTimer);
    proxyRamClearTimer = setTimeout(() => {
        proxyRamCache.clear();
        marketStaticCanvases.clear();
        proxyRamClearTimer = null;
    }, PROXY_TTL_MS);
    proxyRamClearTimer.unref?.();
}

function setProxyRamCache(key, img) {
    if (proxyRamCache.has(key)) proxyRamCache.delete(key);
    while (proxyRamCache.size >= PROXY_MAX_RAM_ITEMS) {
        const oldestKey = proxyRamCache.keys().next().value;
        proxyRamCache.delete(oldestKey);
    }
    proxyRamCache.set(key, img);
    scheduleProxyRamClear();
}

function getProxyEffectOptions(targetW, opts = {}) {
    if (opts.glowColor) {
        const blur = Math.max(8, Math.round(targetW * 0.08));
        const pad = Math.max(12, Math.ceil(blur * 2));
        return {
            pad,
            blur,
            offsetY: 0,
            alpha: 1,
            shadowColor: opts.glowColor
        };
    }
    if (opts.mysteryShadow) {
        const targetH = opts.targetH || Math.round(targetW * 1.4);
        const blur = Math.max(5, Math.round(targetW * 0.05));
        const offsetY = Math.max(2, Math.round(targetH * 0.02));
        const pad = Math.max(10, Math.ceil(blur * 2) + offsetY);
        return {
            pad,
            blur,
            offsetY,
            alpha: 0.78,
            shadowColor: 'rgba(0, 0, 0, 0.42)'
        };
    }
    return { pad: 0, blur: 0, offsetY: 0, alpha: 1, shadowColor: null };
}

async function generateProxyBuffer(sourcePath, proxyPath, targetW, targetH, fx = {}) {
    const pad = fx.pad || 0;
    const outW = targetW + pad * 2;
    const outH = targetH + pad * 2;

    const srcImg = await loadImage(sourcePath);
    const c = createCanvas(outW, outH);
    const pctx = c.getContext('2d');
    pctx.imageSmoothingEnabled = true;
    pctx.patternQuality = 'best';

    if (typeof fx.alpha === 'number' && fx.alpha < 1) {
        pctx.globalAlpha = fx.alpha;
    }
    if (fx.shadowColor && fx.blur > 0) {
        pctx.shadowColor = fx.shadowColor;
        pctx.shadowBlur = fx.blur;
        pctx.shadowOffsetX = 0;
        pctx.shadowOffsetY = fx.offsetY || 0;
    }

    if (fx.contain) {
        const scale=Math.min(targetW/srcImg.width,targetH/srcImg.height);
        const w=srcImg.width*scale,h=srcImg.height*scale;
        pctx.drawImage(srcImg,pad+(targetW-w)/2,pad+(targetH-h)/2,w,h);
    } else if(fx.cover){
        const scale=Math.max(targetW/srcImg.width,targetH/srcImg.height),w=srcImg.width*scale,h=srcImg.height*scale;
        pctx.drawImage(srcImg,pad+(targetW-w)/2,pad+(targetH-h)/2,w,h);
    } else pctx.drawImage(srcImg, pad, pad, targetW, targetH);
    if(fx.grayscale){
        const image=pctx.getImageData(0,0,outW,outH),data=image.data;
        for(let i=0;i<data.length;i+=4){
            const v=Math.round((data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722)*.48);
            data[i]=data[i+1]=data[i+2]=v;
        }
        pctx.putImageData(image,0,0);
    }
    let pngBuf;
    try{pngBuf=await require('./async-canvas.js').encodeCanvas(c,'image/png');}
    finally{c.width=c.height=0;}
    try {
        await require('./async-canvas.js').writeCacheAtomically(proxyPath,pngBuf);
        lastProxyWriteError = null;
    } catch (err) {
        lastProxyWriteError = err?.message || String(err);
        console.warn(`⚠️ Impossible d'écrire le proxy (${proxyPath}) :`, lastProxyWriteError);
    }

    return pngBuf;
}

async function getOrCreateProxyImage(sourcePath, proxyPath, targetW, targetH, fx = {}) {
    if (!sourcePath) return null;

    const pad = fx.pad || 0;
    const expectedW = targetW + pad * 2;
    const expectedH = targetH + pad * 2;

    if (proxyRamCache.has(proxyPath)) {
        const cached = proxyRamCache.get(proxyPath);
        if (cached && cached.width === expectedW && cached.height === expectedH) {
            setProxyRamCache(proxyPath, cached);
            return { img: cached, pad, fromDisk: true };
        }
        proxyRamCache.delete(proxyPath);
    }

    if (proxyInFlight.has(proxyPath)) {
        return proxyInFlight.get(proxyPath);
    }

    const task = (async () => {
        try {
            try { await fs.promises.access(sourcePath); } catch { return null; }
            let proxyImg = null;
            let fromDisk = false;
            let hasDiskProxy = false;
            try {
                hasDiskProxy = (await fs.promises.stat(proxyPath)).size > 0;
            } catch {
                hasDiskProxy = false;
            }

            if (hasDiskProxy) {
                try {
                    const loaded = await loadImage(proxyPath);
                    if (loaded && loaded.width === expectedW && loaded.height === expectedH) {
                        proxyImg = loaded;
                        fromDisk = true;
                    }
                } catch {
                    proxyImg = null;
                }
            }

            if (!proxyImg) {
                const pngBuf = await generateProxyBuffer(sourcePath, proxyPath, targetW, targetH, fx);
                proxyImg = await loadImage(pngBuf);
                fromDisk = false;
            }

            if (proxyImg) setProxyRamCache(proxyPath, proxyImg);
            return proxyImg ? { img: proxyImg, pad, fromDisk } : null;
        } catch {
            return null;
        } finally {
            proxyInFlight.delete(proxyPath);
        }
    })();

    proxyInFlight.set(proxyPath, task);
    return task;
}

function getCardProxyPath(card, targetW, targetH) {
    if (card.isPerso) {
        return path.join(
            TCG_PROXIES_DIR,
            'Cartes Perso',
            `${targetW}x${targetH}`,
            card.filename
        );
    }
    return path.join(
        TCG_PROXIES_DIR,
        `Set ${card.setNumber || 1}`,
        card.category,
        card.rarity,
        `${targetW}x${targetH}`,
        card.filename
    );
}

async function loadCardProxy(card, targetW, targetH, opts = {}) {
    if (!card?.filePath) return null;
    const useGlow = opts.glow !== false;
    const meta = RARITY_META[card.rarity] || RARITY_META['Commune'];
    const fx = useGlow
        ? getProxyEffectOptions(targetW, { targetH, glowColor: meta.glow || 'rgba(255, 255, 255, 0.55)' })
        : getProxyEffectOptions(targetW, {});
    return getOrCreateProxyImage(card.filePath, getCardProxyPath(card, targetW, targetH), targetW, targetH, fx);
}

async function loadAssetProxy(filePath, targetW, targetH, opts = {}) {
    if (!filePath) return null;
    const proxyPath = path.join(
        TCG_PROXIES_DIR,
        '_Assets',
        `${targetW}x${targetH}`,
        opts.cacheKey || path.basename(filePath)
    );
    const fx = opts.mysteryShadow
        ? getProxyEffectOptions(targetW, { targetH, mysteryShadow: true })
        : getProxyEffectOptions(targetW, {});
    return getOrCreateProxyImage(filePath, proxyPath, targetW, targetH, fx);
}

// Buffer d'une pièce jointe récurrente (bannière, booster, GIF d'ouverture).
function getAssetBuffer(filePath) {
    if (!filePath || !fs.existsSync(filePath)) return null;
    if (hotBuffers.has(filePath)) return hotBuffers.get(filePath);
    try {
        const buffer = fs.readFileSync(filePath);
        hotBuffers.set(filePath, buffer);
        return buffer;
    } catch {
        return null;
    }
}

function drawCoverImage(ctx, img, w, h) {
    const scale = Math.max(w / img.width, h / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
}

async function getBackground(theme) {
    if (bgCanvases.has(theme)) return bgCanvases.get(theme);
    const p = theme === 'W' ? assetPaths.bgW : assetPaths.bgB;
    if (!p || !fs.existsSync(p)) return null;
    try {
        const src = await loadImage(p);
        const c = createCanvas(1600, 900);
        drawCoverImage(c.getContext('2d'), src, 1600, 900);
        bgCanvases.set(theme, c);
        return c;
    } catch {
        return null;
    }
}

function drawBackground(ctx, theme, w, h) {
    const bg = bgCanvases.get(theme);
    if (bg) return drawCoverImage(ctx, bg, w, h);
    ctx.fillStyle = theme === 'W' ? '#F4F1EA' : '#13151B';
    ctx.fillRect(0, 0, w, h);
}

function toPng(canvas) {
    const buffer = canvas.toBuffer('image/png');
    canvas.width = canvas.height = 0; // Libère immédiatement la mémoire native Cairo
    return buffer;
}

function toJpeg(canvas, quality = 0.90) {
    const buffer = canvas.toBuffer('image/jpeg', { quality, progressive: false, chromaSubsampling: true });
    canvas.width = canvas.height = 0; // Libère immédiatement la mémoire native Cairo
    return buffer;
}

function normalizeBinderOwnedMode(val) {
    if (val === '2' || val === 'dups') return '2';
    if (val === '1' || val === 'owned' || val === true) return '1';
    return '0';
}

function getFilteredSortedCards(categoryFilter, sortMode, u = null, ownedModeInput = '0', rarityCode = 'all', setNumber = DEFAULT_SET_NUMBER, includePrivate = false) {
    if (categoryFilter === 'perso') {
        let list = u ? persoCatalog.filter(c => (u.cards?.[c.id] || 0) > 0) : [];
        const ownedMode = normalizeBinderOwnedMode(ownedModeInput);
        if (ownedMode === '2' && u) {
            list = list.filter(c => (u.cards?.[c.id] || 0) >= 2);
        }
        if (sortMode === 'quantity' && u) {
            list.sort((a, b) => ((u.cards?.[b.id] || 0) - (u.cards?.[a.id] || 0)) || (a.numValue - b.numValue));
        } else {
            list.sort((a, b) => a.numValue - b.numValue);
        }
        return list;
    }

    const baseList = getSetCatalog(setNumber, includePrivate);
    let list = categoryFilter === 'complet'
        ? [...baseList]
        : baseList.filter(c => c.category === categoryFilter);

    list = list.filter(c => !c.isSecret || (u?.cards?.[c.id] || 0) > 0);

    const targetRarity = BINDER_RARITY_CODES[rarityCode] || null;
    if (targetRarity) {
        list = list.filter(c => c.rarity === targetRarity);
    }

    const ownedMode = normalizeBinderOwnedMode(ownedModeInput);
    if (ownedMode === '1' && u) {
        list = list.filter(c => (u.cards?.[c.id] || 0) > 0);
    } else if (ownedMode === '2' && u) {
        list = list.filter(c => (u.cards?.[c.id] || 0) >= 2);
    }

    const effectiveSortMode = (targetRarity && sortMode === 'rarity') ? 'number' : sortMode;
    if (effectiveSortMode === 'quantity' && u) {
        list.sort((a, b) => {
            const qa = u.cards?.[a.id] || 0;
            const qb = u.cards?.[b.id] || 0;
            if (qb !== qa) return qb - qa;
            return a.sortIndex - b.sortIndex;
        });
    } else if (effectiveSortMode === 'rarity') {
        list.sort((a, b) => {
            const ra = RARITY_ORDER[a.rarity] ?? 0;
            const rb = RARITY_ORDER[b.rarity] ?? 0;
            if (ra !== rb) return ra - rb;
            if (a.isHolo !== b.isHolo) return a.isHolo ? 1 : -1;
            return a.sortIndex - b.sortIndex;
        });
    } else {
        list.sort((a, b) => a.sortIndex - b.sortIndex);
    }
    return list;
}

function getBinderGridConfig(perPageMode, totalInCategory) {
    if (perPageMode === '4' || perPageMode === '9') return { cols: 4, rows: 1, perPage: 4 };
    if (perPageMode === '8') return { cols: 4, rows: 2, perPage: 8 };
    if (perPageMode === '18') return { cols: 6, rows: 3, perPage: 18 };
    if (perPageMode === '36') return { cols: 9, rows: 4, perPage: 36 };
    // Mode 'all'
    if (totalInCategory <= 27) return { cols: 9, rows: 3, perPage: Math.max(totalInCategory, 1) };
    if (totalInCategory <= 36) return { cols: 9, rows: 4, perPage: Math.max(totalInCategory, 1) };
    if (totalInCategory <= 50) return { cols: 10, rows: 5, perPage: Math.max(totalInCategory, 1) };
    return { cols: 16, rows: 7, perPage: 112 };
}

function computeBinderCardDims(W, H, grid) {
    const padX = 40;
    const startY = 96;
    const availW = W - padX * 2;
    const availH = H - startY - 20;

    const cellW = availW / grid.cols;
    const cellH = availH / grid.rows;
    const labelH = grid.rows === 1 ? 32 : (grid.rows >= 6 ? 19 : (grid.rows >= 4 ? 22 : 28));
    const maxCardH = cellH - labelH - 8;
    const maxCardW = cellW - (grid.cols <= 4 ? 24 : 12);
    const cardRatio = 500 / 700;

    let cardH = maxCardH;
    let cardW = cardH * cardRatio;
    if (cardW > maxCardW) {
        cardW = maxCardW;
        cardH = cardW / cardRatio;
    }
    return {
        padX,
        startY,
        cellW,
        cellH,
        labelH,
        cardW: Math.floor(cardW),
        cardH: Math.floor(cardH),
        fontSize: grid.rows === 1 ? 22 : (grid.rows >= 6 ? 12 : (grid.rows >= 4 ? 15 : 19))
    };
}

async function renderBinderCanvas(...args) { return require('./render-limiter').limitRender(() => renderBinderCanvasUnbounded315(...args)); }
async function renderBinderCanvasUnbounded315(targetUser, u, options) {
    const {
        setNumber = DEFAULT_SET_NUMBER,
        category = 'complet',
        perPageMode = '18',
        page = 0,
        sortMode = 'number',
        rarityFilter = 'all',
        playOnly = false
    } = options;
    const ownedMode = normalizeBinderOwnedMode(options.ownedMode ?? options.ownedOnly);

    const W = 1600;
    const H = 900;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    const isLight = u.theme === 'W';
    const textColor = isLight ? '#111111' : '#FFFFFF';
    const subTextColor = isLight ? '#333333' : '#CCCCCC';

    if(playOnly){
        const bg=await loadArcadeAssetProxy(isLight?assetPaths.bgW:assetPaths.bgB);
        if(bg)drawCoverImage(ctx,bg,W,H);else{ctx.fillStyle=isLight?'#F4F1EA':'#13151B';ctx.fillRect(0,0,W,H);}
    }else drawBackground(ctx, isLight ? 'W' : 'B', W, H);

    const rawCategoryCards = getFilteredSortedCards(category, sortMode, u, '0', rarityFilter, setNumber, isSandboxId(targetUser.id));
    const allCategoryCards = playOnly
        ? rawCategoryCards.filter(card=>isPlayEligibleCard(card))
        : rawCategoryCards;
    const cardsList = ownedMode === '1'
        ? allCategoryCards.filter(c => (u.cards?.[c.id] || 0) > 0)
        : (ownedMode === '2' ? allCategoryCards.filter(c => (u.cards?.[c.id] || 0) >= 2) : allCategoryCards);
    const grid = getBinderGridConfig(perPageMode, cardsList.length);
    const totalPages = Math.max(1, Math.ceil(cardsList.length / grid.perPage));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = cardsList.slice(safePage * grid.perPage, (safePage + 1) * grid.perPage);

    // En-tête (LEMON MILK Bold)
    const isPersoView = category === 'perso';
    const setCfg = getSetConfig(setNumber);
    const ownedInView = allCategoryCards.filter(c => (u.cards?.[c.id] || 0) > 0).length;
    const totalInView = allCategoryCards.length;
    const pct = totalInView > 0 ? Math.round((ownedInView / totalInView) * 100) : 0;
    const rarityLabel = isPersoView ? null : BINDER_RARITY_CODES[rarityFilter];
    const baseLabel = playOnly
        ? `RegaDex Arcade • ${setCfg.shortName}`
        : (isPersoView
            ? 'RegaDex • Cartes Perso'
            : (category === 'complet' ? `RegaDex • ${setCfg.shortName}` : `RegaDex • ${category}`));
    const headerTags = [];
    if (rarityLabel) headerTags.push(rarityLabel);
    if (ownedMode === '1' && !isPersoView) headerTags.push('Possédées');
    else if (ownedMode === '2') headerTags.push('Doublons');
    const headerLabel = headerTags.length > 0 ? `${baseLabel} (${headerTags.join(' • ')})` : baseLabel;

    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.72)' : 'rgba(15,17,24,0.72)';
    drawRoundRect(ctx, 32, 18, W - 64, 62, 14);
    ctx.fill();

    const logoH = 76;
    const logoW = Math.round((1132 / 467) * logoH);
    const logoX = Math.round((W - logoW) / 2);
    // [SET 2] Décalage vertical du logo par Set (Set 1 remonté de 3 px)
    const logoOffsetY = setNumber === 1 ? -3 : 0;
    const logoY = Math.round(49 - logoH / 2) + logoOffsetY;
    const maxSideW = Math.max(200, logoX - 56 - 24);

    ctx.fillStyle = textColor;
    ctx.font = 'bold 25px "LemonMilk", "Sans"';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const rawName = canvasDisplayName(targetUser,'Collectionneur').trim();
    const displayName = rawName.split(/\s+/)[0] || 'Collectionneur';
    ctx.fillText(`${headerLabel} — ${displayName}`, 56, 49, maxSideW);

    ctx.textAlign = 'right';
    ctx.font = 'bold 20px "LemonMilk", "Sans"';
    const rightSummary = playOnly
        ? `${cardsList.length} cartes éligibles  •  Page ${safePage + 1}/${totalPages}`
        : (ownedMode === '2'
            ? `${cardsList.length} doublon${cardsList.length > 1 ? 's' : ''}  •  Page ${safePage + 1}/${totalPages}`
            : (isPersoView
                ? `${ownedInView} carte${ownedInView > 1 ? 's' : ''} perso  •  Page ${safePage + 1}/${totalPages}`
                : `${ownedInView}/${totalInView} (${pct}%)  •  Page ${safePage + 1}/${totalPages}`));
    ctx.fillText(rightSummary, W - 56, 49, maxSideW);

    // Logo du Set en premier plan, petit et centré tout en haut ([SET 2] dynamique par Set)
    const activeLogoPath = setAssets[setNumber]?.logo || assetPaths.set1Logo;
    if (!isPersoView && activeLogoPath) {
        const arcadeLogo=playOnly?await loadArcadeAssetProxy(activeLogoPath,{width:logoW,height:logoH,contain:true}):null;
        const logoProxy=playOnly?(arcadeLogo?{img:arcadeLogo,pad:0}:null):await loadAssetProxy(activeLogoPath, logoW, logoH, { cacheKey: `Set${setNumber}_Logo_header.png` });
        if (logoProxy?.img) {
            ctx.drawImage(logoProxy.img, logoX - logoProxy.pad, logoY - logoProxy.pad);
        }
    }

    // Zone grille
    const { padX, startY, cellW, cellH, labelH, cardW, cardH, fontSize } = computeBinderCardDims(W, H, grid);
    const mysteryProxy = playOnly || ownedMode !== '0' ? null : await loadAssetProxy(assetPaths.mysteryCard, cardW, cardH, { mysteryShadow: true });

    if (slice.length === 0) {
        ctx.fillStyle = subTextColor;
        ctx.font = 'bold 28px "LemonMilk", "Sans"';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const emptyTxt = ownedMode === '2'
            ? 'Aucune carte en doublon dans cette vue.'
            : (rarityLabel ? 'Aucune carte trouvée pour ce filtre.' : 'Aucune carte possédée dans cette catégorie.');
        ctx.fillText(emptyTxt, W / 2, H / 2 + 20, W - 120);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `bold ${fontSize}px "LemonMilk", "Sans"`;

    for (let idx = 0; idx < slice.length; idx++) {
        const card = slice[idx];
        const col = idx % grid.cols;
        const row = Math.floor(idx / grid.cols);

        const cx = padX + col * cellW + cellW / 2;
        const topY = startY + row * cellH + Math.max(2, (cellH - cardH - labelH) / 2);
        const cardX = Math.round(cx - cardW / 2);
        const cardY = Math.round(topY);

        const count = u.cards?.[card.id] || 0;
        const owned = count > 0;

        if (owned) {
            // Lueur de rareté déjà pré-cuite dans le proxy (0 ombre noire, 0 shadowBlur en direct)
            const arcadeImg=playOnly?await loadArcadeCardProxy(card,cardW):null;
            const proxy=playOnly?(arcadeImg?{img:arcadeImg,pad:0}:null):await loadCardProxy(card, cardW, cardH, { glow: true });
            if (proxy?.img) {
                if(playOnly){ctx.save();ctx.shadowColor=RARITY_META[card.rarity]?.glow||'rgba(255,255,255,.55)';ctx.shadowBlur=10;ctx.drawImage(proxy.img,cardX,cardY,cardW,cardH);ctx.restore();}
                else ctx.drawImage(proxy.img, cardX - proxy.pad, cardY - proxy.pad);
            } else {
                ctx.fillStyle = RARITY_META[card.rarity]?.hex || '#888888';
                drawRoundRect(ctx, cardX, cardY, cardW, cardH, 8);
                ctx.fill();
            }
        } else {
            // Carte mystère : opacité 0.78 + ombre noire pré-cuites dans _Assets (aucun spoiler)
            if (mysteryProxy?.img) {
                ctx.drawImage(mysteryProxy.img, cardX - mysteryProxy.pad, cardY - mysteryProxy.pad);
            } else {
                ctx.fillStyle = isLight ? 'rgba(204, 204, 204, 0.78)' : 'rgba(44, 47, 58, 0.78)';
                drawRoundRect(ctx, cardX, cardY, cardW, cardH, 8);
                ctx.fill();
            }
        }

        ctx.fillStyle = owned ? textColor : subTextColor;
        const cellLabel = playOnly ? `${card.numCode} • ${card.name}` : `${card.id} • x${count}`;
        ctx.fillText(cellLabel, cx, cardY + cardH + 4, cellW - 8);
    }

    let buffer;
    try {
        buffer = await new Promise((resolve, reject) => {
            canvas.toBuffer((error, jpeg) => {
                if (error) reject(error);
                else resolve(jpeg);
            }, 'image/jpeg', { quality: 0.90, progressive: false, chromaSubsampling: true });
        });
    } finally {
        canvas.width = canvas.height = 0; // Libère la surface Cairo après l'encodage.
    }

    return {
        buffer,
        totalPages,
        safePage,
        displayedCount: slice.length,
        ownedInView,
        totalInView
    };
}

async function renderBoosterRecapCanvas(...args) { return require('./render-limiter').limitRender(() => renderBoosterRecapCanvasUnbounded315(...args)); }
async function renderBoosterRecapCanvasUnbounded315(cards, isNewFlags, theme = 'B', isGodPack = false, setNumber = DEFAULT_SET_NUMBER) {
    const W = 1280;
    const H = 1040;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const isLight = theme === 'W';

    drawBackground(ctx, isLight ? 'W' : 'B', W, H);

    if (isGodPack) {
        const grad = ctx.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, W * 0.72);
        grad.addColorStop(0, 'rgba(255, 215, 0, 0.24)');
        grad.addColorStop(0.55, 'rgba(241, 196, 15, 0.12)');
        grad.addColorStop(1, 'rgba(255, 165, 0, 0.04)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = 8;
        ctx.shadowColor = 'rgba(255, 215, 0, 0.85)';
        ctx.shadowBlur = 24;
        drawRoundRect(ctx, 18, 14, W - 36, H - 28, 24);
        ctx.stroke();
        ctx.restore();
    }

    ctx.fillStyle = isGodPack
        ? (isLight ? 'rgba(255, 248, 220, 0.90)' : 'rgba(28, 22, 8, 0.88)')
        : (isLight ? 'rgba(255,255,255,0.78)' : 'rgba(12,14,20,0.78)');
    drawRoundRect(ctx, 40, 22, W - 80, 66, 16);
    ctx.fill();

    if (isGodPack) {
        ctx.save();
        ctx.strokeStyle = '#F1C40F';
        ctx.lineWidth = 3;
        drawRoundRect(ctx, 40, 22, W - 80, 66, 16);
        ctx.stroke();
        ctx.restore();
    }

    ctx.fillStyle = isGodPack ? (isLight ? '#9A6700' : '#FFD700') : (isLight ? '#111111' : '#FFFFFF');
    ctx.font = 'bold 31px "LemonMilk", "Sans"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const isFivePack = cards.length > 3;
    const setName = getSetConfig(setNumber).name;
    const titleText = isGodPack
        ? (isFivePack ? `★ GOD PACK ${cards.length} CARTES ! — ${setName} ★` : `★ GOD PACK ! — ${setName} ★`)
        : (isFivePack ? `Récapitulatif du Booster ${cards.length} Cartes — ${setName}` : `Récapitulatif du Booster ${setName}`);
    tcgCanvasFillText(ctx,titleText,W/2,55,W-120);

    let cardW = 285;
    let cardH = 399;
    let positions;

    if (isFivePack) {
        // 5 cartes rangées par ordre d'obtention de gauche à droite et de haut en bas (3 en haut, 2 centrées en bas)
        cardW = 270;
        cardH = 378;
        const gapTop = 85;
        const topStartX = Math.round((W - (3 * cardW + 2 * gapTop)) / 2);
        const bottomCount = Math.max(1, cards.length - 3);
        const gapBottom = 110;
        const bottomStartX = Math.round((W - (bottomCount * cardW + (bottomCount - 1) * gapBottom)) / 2);

        positions = [
            { x: topStartX, y: 112 },
            { x: topStartX + cardW + gapTop, y: 112 },
            { x: topStartX + (cardW + gapTop) * 2, y: 112 },
            { x: bottomStartX, y: 560 },
            { x: bottomStartX + cardW + gapBottom, y: 560 }
        ];
    } else {
        // Triangle inversé : 2 cartes en haut, 1 centrée en bas
        positions = [
            { x: W / 2 - cardW - 60, y: 112 },
            { x: W / 2 + 60, y: 112 },
            { x: W / 2 - cardW / 2, y: 565 }
        ];
    }

    for (let i = 0; i < Math.min(cards.length, positions.length); i++) {
        const card = cards[i];
        const pos = positions[i];

        const proxy = await loadCardProxy(card, cardW, cardH, { glow: true });
        if (proxy?.img) {
            ctx.drawImage(proxy.img, pos.x - proxy.pad, pos.y - proxy.pad);
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = 'bold 18px "LemonMilk", "Sans"';
        ctx.fillStyle = isGodPack ? (isLight ? '#7A5200' : '#FFE066') : (isLight ? '#111111' : '#FFFFFF');
        const statusTxt = isNewFlags[i] ? 'NOUVELLE !' : 'DOUBLON';
        tcgCanvasFillText(ctx,`${card.id} • ${card.rarity} • ${statusTxt}`,pos.x+cardW/2,pos.y+cardH+10,isFivePack?cardW+70:cardW+90);
    }

    return toJpeg(canvas, 0.90);
}

function formatMasterDisplayName(member) {
    const raw = canvasDisplayName(member,'Collectionneur').trim();
    if (/\(\s*OG\b/i.test(raw)) {
        const cleaned = raw.replace(/\s*\([^)]*\bOG\b[^)]*\)/gi, '').trim();
        if (cleaned) {
            return cleaned.split(/\s+/)[0];
        }
        const noParens = raw.replace(/[()]/g, '').trim();
        return noParens.split(/\s+/)[0] || member?.user?.username || 'Collectionneur';
    }
    return raw;
}

function drawFivePointStar(ctx, cx, cy, outerR, innerR, fillStyle, shadowCol = null) {
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (-Math.PI / 2) + (i * Math.PI / 5);
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const golden=typeof fillStyle==='string'&&TCG_CANVAS_GOLD_TEXT_COLORS.has(fillStyle.toLowerCase());
    ctx.fillStyle = golden?TCG_CANVAS_TEXT_GOLD:fillStyle;
    if (golden||shadowCol) {
        ctx.shadowColor = golden?TCG_CANVAS_GOLD_GLOW:shadowCol;
        ctx.shadowBlur = golden?TCG_CANVAS_GOLD_BLUR:18;
    }
    ctx.fill();
    ctx.restore();
}

function computeFittedWrappedLines(ctx, text, maxWidth, startSize = 38, minSize = 22, maxCharsPerLine = 15) {
    const str = String(text || '').trim();
    if (!str) return { lines: [], fontSize: startSize, lineH: Math.round(startSize * 1.24) };

    const words = str.split(/\s+/);
    const shouldForceWrap = words.length > 1 && str.length > maxCharsPerLine;

    if (!shouldForceWrap) {
        ctx.font = `bold ${startSize}px "LemonMilk", "Sans"`;
        if (ctx.measureText(str).width <= maxWidth) {
            return { lines: [str], fontSize: startSize, lineH: Math.round(startSize * 1.24) };
        }
        if (words.length === 1) {
            for (let size = startSize - 2; size >= minSize; size -= 2) {
                ctx.font = `bold ${size}px "LemonMilk", "Sans"`;
                if (ctx.measureText(str).width <= maxWidth) {
                    return { lines: [str], fontSize: size, lineH: Math.round(size * 1.24) };
                }
            }
            return { lines: [str], fontSize: minSize, lineH: Math.round(minSize * 1.24) };
        }
    }

    for (let size = startSize; size >= minSize; size -= 2) {
        ctx.font = `bold ${size}px "LemonMilk", "Sans"`;
        let line1 = '';
        let line2 = '';
        for (const w of words) {
            const test = line1 ? `${line1} ${w}` : w;
            const fitsChars = !line1 || test.length <= maxCharsPerLine;
            if (fitsChars && ctx.measureText(test).width <= maxWidth) {
                line1 = test;
            } else {
                line2 = line2 ? `${line2} ${w}` : w;
            }
        }
        if (line1 && (!line2 || ctx.measureText(line2).width <= maxWidth || size === minSize)) {
            const lines = line2 ? [line1, line2] : [line1];
            return { lines, fontSize: size, lineH: Math.round(size * 1.24) };
        }
    }

    return { lines: [str], fontSize: minSize, lineH: Math.round(minSize * 1.24) };
}

function drawFittedWrappedText(ctx, text, centerX, startY, maxWidth, startSize = 38, minSize = 22, maxCharsPerLine = 15) {
    const layout = computeFittedWrappedLines(ctx, text, maxWidth, startSize, minSize, maxCharsPerLine);
    if (layout.lines.length === 0) return;
    ctx.font = `bold ${layout.fontSize}px "LemonMilk", "Sans"`;
    layout.lines.forEach((line, idx) => {
        ctx.fillText(line, centerX, startY + idx * layout.lineH, maxWidth);
    });
}

async function renderMasterSetCanvas(...args) { return require('./render-limiter').limitRender(() => renderMasterSetCanvasUnbounded315(...args)); }
async function renderMasterSetCanvasUnbounded315(member, u, setNumber = DEFAULT_SET_NUMBER) {
    const W = 1600;
    const H = 900;
    const MID_Y = 500; // Centre de la zone utile sous le titre
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.patternQuality = 'best';

    const isLight = false; // Visuel Panthéon dédié, indépendant du thème du classeur.
    const textColor = isLight ? '#111111' : '#FFFFFF';
    const shadowCol = isLight ? 'rgba(0, 0, 0, 0.25)' : 'rgba(0, 0, 0, 0.85)';

    // Sanctuaire astral : fond dessiné en Canvas, sans image générée.
    const night=ctx.createLinearGradient(0,0,W,H);
    night.addColorStop(0,'#080c28');night.addColorStop(.52,'#211039');night.addColorStop(1,'#08091c');ctx.fillStyle=night;ctx.fillRect(0,0,W,H);
    for(const [x,y,r,color] of [[W*.5,H*.47,550,'rgba(119,75,220,.25)'],[W*.18,H*.72,420,'rgba(37,103,206,.21)'],[W*.85,H*.32,400,'rgba(170,55,153,.18)']]){
        const halo=ctx.createRadialGradient(x,y,0,x,y,r);halo.addColorStop(0,color);halo.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=halo;ctx.fillRect(0,0,W,H);
    }
    ctx.save();ctx.strokeStyle='rgba(221,177,87,.16)';ctx.lineWidth=1.5;
    for(const radius of [270,340,415]){ctx.beginPath();ctx.arc(W/2,MID_Y,radius,0,Math.PI*2);ctx.stroke();}
    for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(W/2+Math.cos(a)*340,MID_Y+Math.sin(a)*340);ctx.lineTo(W/2+Math.cos(a)*415,MID_Y+Math.sin(a)*415);ctx.stroke();}
    ctx.restore();
    for(let i=0;i<145;i++){const x=50+(i*137+59)%(W-100),y=125+(i*83+29)%(H-170);ctx.fillStyle=i%5===0?'rgba(255,218,122,.65)':'rgba(190,189,255,.31)';ctx.beginPath();ctx.arc(x,y,i%9===0?2.3:1,0,Math.PI*2);ctx.fill();}

    // Aura & contour doré identique au God Pack
    const grad = ctx.createRadialGradient(W / 2, H / 2, 90, W / 2, H / 2, W * 0.72);
    grad.addColorStop(0, 'rgba(255, 215, 0, 0.09)');
    grad.addColorStop(0.55, 'rgba(241, 196, 15, 0.04)');
    grad.addColorStop(1, 'rgba(255, 165, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = '#FFD700';
    ctx.lineWidth = 9;
    ctx.shadowColor = 'rgba(255, 215, 0, 0.85)';
    ctx.shadowBlur = 26;
    drawRoundRect(ctx, 20, 16, W - 40, H - 32, 28);
    ctx.stroke();
    ctx.restore();

    // 1. Rectangle doré d'en-tête (identique au God Pack) + Titre "MAÎTRE DU SET" + étoiles
    ctx.fillStyle = isLight ? 'rgba(255, 248, 220, 0.90)' : 'rgba(28, 22, 8, 0.88)';
    drawRoundRect(ctx, 48, 34, W - 96, 76, 18);
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = '#F1C40F';
    ctx.lineWidth = 3;
    drawRoundRect(ctx, 48, 34, W - 96, 76, 18);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 48px "LemonMilk", "Sans"';
    const titleStr = 'MAÎTRE DU SET';
    const titleW = ctx.measureText(titleStr).width;
    const titleY = 72;
    ctx.fillStyle = isLight ? '#9A6700' : '#FFD700';
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 3;
    tcgCanvasFillText(ctx,titleStr,W/2,titleY,W-260);
    ctx.restore();

    const starOffset = (titleW / 2) + 38;
    drawFivePointStar(ctx, (W / 2) - starOffset, titleY - 2, 19, 8.5, '#FFD700', 'rgba(255, 215, 0, 0.75)');
    drawFivePointStar(ctx, (W / 2) + starOffset, titleY - 2, 19, 8.5, '#FFD700', 'rgba(255, 215, 0, 0.75)');

    // 2. Logo du Set juste en dessous
    const activeLogoPath = setAssets[setNumber]?.logo || assetPaths.set1Logo;
    if (activeLogoPath && fs.existsSync(activeLogoPath)) {
        try {
            const logoImg = await loadImage(activeLogoPath);
            const logoScale=Math.min(380/logoImg.width,140/logoImg.height);
            const logoH=Math.round(logoImg.height*logoScale),logoW=Math.round(logoImg.width*logoScale);
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
            ctx.shadowBlur = 14;
            ctx.drawImage(logoImg, Math.round((W - logoW) / 2), 160+(140-logoH)/2, logoW, logoH);
            ctx.restore();
        } catch (err) { console.warn('[TCG] Dessin du logo impossible :', err); }
    }

    // 3. Colonne gauche : Booster du Set + Boosters ouverts + Cartes totales du Set
    const activeBoosterPath = setAssets[setNumber]?.boosterPng || assetPaths.boosterPng;
    const leftCenterX = 330;
    const leftCenterY = MID_Y;
    const boosterH = 490;
    const boosterGap = 16;
    const boosterTextH = 110;
    const leftBlockTotalH = boosterH + boosterGap + boosterTextH;
    const boosterY = Math.round(leftCenterY - leftBlockTotalH / 2);

    if (activeBoosterPath && fs.existsSync(activeBoosterPath)) {
        try {
            const boosterImg = await loadImage(activeBoosterPath);
            const targetW = Math.round((boosterImg.width / boosterImg.height) * boosterH);
            const bx = Math.round(leftCenterX - targetW / 2);
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
            ctx.shadowBlur = 26;
            ctx.shadowOffsetY = 12;
            ctx.drawImage(boosterImg, bx, boosterY, targetW, boosterH);
            ctx.restore();
        } catch (err) { console.warn('[TCG] Dessin du booster impossible :', err); }
    }

    const setKey = String(setNumber);
    const setBoostersCount = u?.stats?.boostersBySet?.[setKey]
        ?? (setNumber === 1 ? (u?.stats?.boostersOpened || 0) : 0);
    const setTotalCards = getUserCompletionStats(u || { cards: {} }, setNumber).totalCopies;
    const textStartY = boosterY + boosterH + boosterGap;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    ctx.font = 'bold 21px "LemonMilk", "Sans"';
    ctx.fillStyle = textColor;
    ctx.fillText(`Boosters Set ${setNumber} Ouverts = ${setBoostersCount}`, leftCenterX, textStartY, 440);

    ctx.font = 'bold 19px "LemonMilk", "Sans"';
    ctx.fillStyle = textColor;
    ctx.fillText(`Cartes totales (Set ${setNumber})`, leftCenterX, textStartY + 48, 440);

    ctx.shadowColor = isLight ? 'rgba(218, 165, 32, 0.70)' : 'rgba(255, 215, 0, 0.85)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.font = 'bold 36px "LemonMilk", "Sans"';
    ctx.fillStyle = isLight ? '#9A6700' : '#FFD700';
    tcgCanvasFillText(ctx,`${setTotalCards}`,leftCenterX,textStartY+74,440);
    ctx.restore();

    // 4. Colonne centrale : PP centrée sur la méridienne + pseudo dessous
    const ppSize = 315;
    const ppX = Math.round((W - ppSize) / 2);
    const ppY = 334;
    const avatarUrl = member?.displayAvatarURL?.({ extension: 'png', size: 512 })
        || member?.user?.displayAvatarURL?.({ extension: 'png', size: 512 });

    ctx.save();
    ctx.shadowColor = 'rgba(241, 196, 15, 0.85)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = isLight ? '#FFFFFF' : '#1E212D';
    drawRoundRect(ctx, ppX, ppY, ppSize, ppSize, 30);
    ctx.fill();
    ctx.restore();

    if (avatarUrl) {
        try {
            const avatarImg = await loadImage(avatarUrl);
            ctx.save();
            drawRoundRect(ctx, ppX, ppY, ppSize, ppSize, 30);
            ctx.clip();
            ctx.drawImage(avatarImg, ppX, ppY, ppSize, ppSize);
            ctx.restore();
        } catch (err) { console.warn('[TCG] Dessin de l’avatar impossible :', err); }
    }

    ctx.save();
    ctx.strokeStyle = '#F1C40F';
    ctx.lineWidth = 5;
    drawRoundRect(ctx, ppX, ppY, ppSize, ppSize, 30);
    ctx.stroke();
    ctx.restore();

    const masterName = formatMasterDisplayName(member);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = textColor;
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
    drawFittedWrappedText(ctx, masterName, W / 2, ppY + ppSize + 26, 420, 36, 22, 16);
    ctx.restore();

    // 5. Colonne droite : Ensemble ("CARTE FLEXÉE" + Carte pleine résolution + Nom) centré sur la méridienne
    const rightCenterX = W - 330;
    const flexCard = (u?.favoriteCardId && (u?.cards?.[u.favoriteCardId] || 0) > 0 && getCardByIdAny(u.favoriteCardId))
        || cardById.get(EPSYS_FULL_ART_CARD_ID)
        || cardCatalog[0];

    const cW = 364;
    const cH = 510;
    const cX = Math.round(rightCenterX - cW / 2);

    if (flexCard) {
        const labelTopH = 26;
        const gapTop = 14;
        const gapBottom = 18;
        const nameLayout = computeFittedWrappedLines(ctx, flexCard.name, 360, 26, 15, 14);
        const nameTotalH = nameLayout.lines.length > 1
            ? (nameLayout.fontSize + nameLayout.lineH)
            : (nameLayout.fontSize || 26);

        const rightBlockTotalH = labelTopH + gapTop + cH + gapBottom + nameTotalH;
        const rightTopY = Math.round(MID_Y - rightBlockTotalH / 2);
        const cY = rightTopY + labelTopH + gapTop;

        // Libellé "CARTE PRÉFÉRÉE" juste au-dessus de la carte
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.font = 'bold 25px "LemonMilk", "Sans"';
        ctx.fillStyle = textColor;
        ctx.shadowColor = shadowCol;
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 3;
        ctx.fillText('CARTE PRÉFÉRÉE', rightCenterX, cY - gapTop, cW);
        ctx.restore();

        const meta = RARITY_META[flexCard.rarity] || RARITY_META['Commune'];
        const job=marketCardJob(flexCard,cW,cH,false);
        const proxy=job&&(await readMarketProxy(job)||await getOrCreateProxyImage(job.source,job.file,job.w,job.h,job.fx));
        if(proxy?.img){
            ctx.save();ctx.shadowColor=meta.glow;ctx.shadowBlur=32;
            ctx.drawImage(proxy.img,cX,cY,cW,cH);ctx.restore();
        }else drawMissingMarketCard(ctx,cX,cY,cW,cH,flexCard);

        // Nom de la carte sous la carte
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = textColor;
        ctx.shadowColor = shadowCol;
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.font = `bold ${nameLayout.fontSize}px "LemonMilk", "Sans"`;
        nameLayout.lines.forEach((line, idx) => {
            ctx.fillText(line, rightCenterX, cY + cH + gapBottom + idx * nameLayout.lineH, 360);
        });
        ctx.restore();
    }

    const buffer = canvas.toBuffer('image/jpeg', { quality: 0.96, progressive: false, chromaSubsampling: false });
    canvas.width = canvas.height = 0;
    return buffer;
}

async function renderTradeRecapCanvas(...args) { return require('./render-limiter').limitRender(() => renderTradeRecapCanvasUnbounded315(...args)); }
async function renderTradeRecapCanvasUnbounded315(nameA, cardsA, nameB, cardsB, ptsA = 0, ptsB = 0) {
    const W = 1360;
    const H = 680;
    const canvas = createCanvas(W, H);
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#151822';
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#1E2331';
    drawRoundRect(ctx, 24, 24, W - 48, H - 48, 22);
    ctx.fill();

    // Titre + étoile dorée de chaque côté
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 30px "LemonMilk", "Sans"';
    const mainTitle = 'Échange RegaDex terminé';
    const mainTitleW = ctx.measureText(mainTitle).width;
    const mainTitleY = 66;
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 10;
    ctx.fillText(mainTitle, W / 2, mainTitleY, W - 200);
    ctx.restore();

    const starOff = (mainTitleW / 2) + 28;
    drawFivePointStar(ctx, (W / 2) - starOff, mainTitleY - 1, 13, 6, '#FFD700', 'rgba(255, 215, 0, 0.75)');
    drawFivePointStar(ctx, (W / 2) + starOff, mainTitleY - 1, 13, 6, '#FFD700', 'rgba(255, 215, 0, 0.75)');

    const boxY = 112;
    const boxH = H - 156;
    const boxW = 564;

    // Logo d'échange vert agrandi au centre des deux rectangles
    ctx.save();
    ctx.fillStyle = '#2ECC71';
    ctx.shadowColor = 'rgba(46, 204, 113, 0.45)';
    ctx.shadowBlur = 16;
    ctx.font = 'bold 74px "Sans"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⇄', W / 2, boxY + boxH / 2);
    ctx.restore();

    const drawPointsBadge = (pts, cx, cy, large = false) => {
        const txt = `+${pts} pt${pts > 1 ? 's' : ''} RegaDex`;
        ctx.save();
        ctx.font = `bold ${large ? 24 : 16}px "LemonMilk", "Sans"`;
        const tw = ctx.measureText(txt).width;
        const pw = tw + (large ? 44 : 30);
        const ph = large ? 54 : 34;
        ctx.fillStyle = 'rgba(241, 196, 15, 0.16)';
        ctx.strokeStyle = '#FFD700';
        ctx.lineWidth = large ? 2.5 : 1.8;
        ctx.shadowColor = 'rgba(255, 215, 0, 0.45)';
        ctx.shadowBlur = large ? 16 : 10;
        drawRoundRect(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph / 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFD700';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        tcgCanvasFillText(ctx,txt,cx,cy+1,pw-16);
        ctx.restore();
    };

    const drawSide = async (title, list, pts, startX) => {
        // Rectangle gris clair avec ombre portée
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
        ctx.shadowBlur = 24;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 8;
        ctx.fillStyle = '#262C3D';
        drawRoundRect(ctx, startX, boxY, boxW, boxH, 18);
        ctx.fill();
        ctx.restore();

        // "OFFRE DE " en blanc + pseudo en doré uniquement
        const prefixTxt = 'Offre de ';
        const nameTxt = String(title || '');
        ctx.save();
        let fSize = 22;
        const maxHeaderW = boxW - 44;
        while (fSize > 13) {
            ctx.font = `bold ${fSize}px "LemonMilk", "Sans"`;
            if (ctx.measureText(prefixTxt).width + ctx.measureText(nameTxt).width <= maxHeaderW) break;
            fSize--;
        }
        const pW = ctx.measureText(prefixTxt).width;
        const nW = ctx.measureText(nameTxt).width;
        const sX = startX + (boxW - (pW + nW)) / 2;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(prefixTxt, sX, boxY + 38);
        ctx.fillStyle = '#FFD700';
        tcgCanvasFillText(ctx,nameTxt,sX+pW,boxY+38);
        ctx.restore();

        const cardsZoneTop = boxY + 68;
        const cardsZoneBottom = boxY + boxH - (pts > 0 && list.length > 0 ? 58 : 18);

        if (list.length === 0) {
            if (pts > 0) {
                drawPointsBadge(pts, startX + boxW / 2, (cardsZoneTop + cardsZoneBottom) / 2, true);
            } else {
                ctx.save();
                ctx.fillStyle = '#AAAAAA';
                ctx.font = 'bold 20px "LemonMilk", "Sans"';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('Aucune carte', startX + boxW / 2, (cardsZoneTop + cardsZoneBottom) / 2, boxW - 40);
                ctx.restore();
            }
            return;
        }

        let cW, cH, gap;
        if (list.length === 1) {
            cW = 240;
            cH = 336;
            gap = 0;
        } else if (list.length === 2) {
            cW = 215;
            cH = 301;
            gap = 34;
        } else {
            cW = 160;
            cH = 224;
            gap = 18;
        }

        const cols=list.length>3?Math.ceil(list.length/2):list.length, rows=Math.ceil(list.length/cols);
        const labelFontSize = list.length <= 2 ? 18 : 15;
        const labelBlockH = 12 + labelFontSize;
        const rowGap=12;
        if(rows>1){cW=Math.floor(Math.min((boxW-40-(cols-1)*gap)/cols,((cardsZoneBottom-cardsZoneTop-(rows-1)*rowGap)/rows-labelBlockH)/1.4));cH=Math.floor(cW*1.4);}
        const totalH=rows*(cH+labelBlockH)+(rows-1)*rowGap;
        const firstY=Math.round(cardsZoneTop+(cardsZoneBottom-cardsZoneTop-totalH)/2);

        for (let i = 0; i < list.length; i++) {
            const card = cardById.get(list[i]);
            if (!card) continue;
            const rowIndex=Math.floor(i/cols),col=i%cols,n=Math.min(cols,list.length-rowIndex*cols);
            const x=Math.round(startX+(boxW-(n*cW+(n-1)*gap))/2)+col*(cW+gap);
            const y=firstY+rowIndex*(cH+labelBlockH+rowGap);
            const proxy = await loadCardProxy(card, cW, cH, { glow: true });
            if (proxy?.img) ctx.drawImage(proxy.img, x - proxy.pad, y - proxy.pad);

            ctx.save();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `bold ${labelFontSize}px "LemonMilk", "Sans"`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
            ctx.shadowBlur = 6;
            ctx.fillText(card.id, x + cW / 2, y + cH + 12, cW + 10);
            ctx.restore();
        }

        if (pts > 0) {
            drawPointsBadge(pts, startX + boxW / 2, boxY + boxH - 28, false);
        }
    };

    await drawSide(nameA, cardsA, Math.max(0, Number(ptsA) || 0), 48);
    await drawSide(nameB, cardsB, Math.max(0, Number(ptsB) || 0), W - 48 - boxW);

    return toJpeg(canvas, 0.90);
}

// ==========================================
//   EMBEDS & MENUS PRINCIPAUX (HUB, STORE, TOP, CRÉDITS)
// ==========================================

function buildAccueilButton(userId) {
    return new ButtonBuilder()
        .setCustomId(`tcg:hub:${userId}`)
        .setLabel('Accueil')
        .setEmoji('🏠')
        .setStyle(ButtonStyle.Secondary);
}

function buildCloseButton(userId) {
    return new ButtonBuilder()
        .setCustomId(`tcg:close:${userId}`)
        .setLabel('Fermer')
        .setEmoji('🗑️')
        .setStyle(ButtonStyle.Danger);
}

function buildProgressBar(current, total, length = 14) {
    if (!total || total <= 0) return '▱'.repeat(length);
    const ratio = Math.max(0, Math.min(1, current / total));
    const filled = Math.round(ratio * length);
    return '▰'.repeat(filled) + '▱'.repeat(length - filled);
}

function buildHubEmbed(member, u) {
    const setNumber = DEFAULT_SET_NUMBER;
    const setCfg = getSetConfig(setNumber);
    const publicSets = getPublicSets();
    const nextTs = getNextBoosterTimestamp(u);
    const totalAvail = getTotalAvailableBoosters(u);

    const timerLine = u.freeBoosters >= getMaxFreeBoosters(u)
        ? `• Recharge : **Stock max (\`${u.freeBoosters}/${getMaxFreeBoosters(u)}\`)**`
        : `• Prochain : <t:${Math.floor(nextTs / 1000)}:R>`;

    const activeEffects = [];
    if (u.activeBonuses?.luckyBooster) activeEffects.push('🍀 **Booster Chanceux** *(sans Communes)*');
    if (u.activeBonuses?.halfCooldown) activeEffects.push('⚡ **Cooldown /2** *(3h)*');
    if (u.activeBonuses?.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil) {
        activeEffects.push(`🌟 **Taux God Pack ×10** *(jusqu'au premier God Pack, expiration <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:R> au plus tard)*`);
    }
    if (u.pityRare) activeEffects.push('✨ **Pity Rare garantie**');

    const favCard = u.favoriteCardId && (u.cards?.[u.favoriteCardId] || 0) > 0
        ? getCardByIdAny(u.favoriteCardId)
        : null;

    const boosterLines = [
        `• Prêts à ouvrir : **${totalAvail}**`,
        `• Gratuits : **${u.freeBoosters}/${getMaxFreeBoosters(u)}**`,
        `• Extension de réserve : **${getFreeReserveLevel(u)}/${MAX_FREE_RESERVE_LEVEL}**${getFreeReserveLevel(u) === MAX_FREE_RESERVE_LEVEL ? ' *(MAX)*' : ''}`
    ];
    if ((u.inventory?.weeklyBooster || 0) > 0) boosterLines.push(`• Hebdos (Vendredi) : **${u.inventory.weeklyBooster}/${MAX_WEEKLY_BOOSTERS}**`);
    if ((u.inventory?.communityBooster || 0) > 0) boosterLines.push(`• Communautaires : **${u.inventory.communityBooster}/${MAX_COMMUNITY_BOOSTERS}**`);
    if ((u.inventory?.festiveBooster || 0) > 0) boosterLines.push(`• Festifs : **${u.inventory.festiveBooster}/${MAX_FESTIVE_BOOSTERS}**`);
    if ((u.inventory?.masterBooster || 0) > 0) boosterLines.push(`• De Maître : **${u.inventory.masterBooster}**`);
    if ((u.inventory?.booster || 0) > 0) boosterLines.push(`• Bonus / Achetés : **${u.inventory.booster}**`);
    if ((u.inventory?.fiveCardBooster || 0) > 0) boosterLines.push(`• Boosters 5 cartes : **${u.inventory.fiveCardBooster}**`);
    boosterLines.push(timerLine);

    const progressFields = publicSets.map(set => {
        const comp = getUserCompletionStats(u, set.number, isSandboxId(member.id));
        const pct = comp.totalSet > 0 ? Math.round((comp.uniqueCount / comp.totalSet) * 100) : 0;
        const bar = buildProgressBar(comp.uniqueCount, comp.totalSet, 16);
        return {
            name: `📚 ${set.name}`,
            value: `\`${bar}\` **${pct}%** — **${comp.uniqueCount}/${comp.totalSet}** cartes découvertes *(${comp.totalCopies} exemplaires)*\n` +
                `🧰 Items **${comp.byCategory['Items'].owned}/${comp.byCategory['Items'].total}** · ` +
                `🧑 Persos **${comp.byCategory['Personnages'].owned}/${comp.byCategory['Personnages'].total}** · ` +
                `🎬 Réfs **${comp.byCategory['Références'].owned}/${comp.byCategory['Références'].total}**`,
            inline: false
        };
    });
    const progressDivider = {
        name: '\u200b',
        value: '────────────────────────────────────────',
        inline: false
    };
    const separatedProgressFields = progressFields.flatMap((field, index) =>
        index === 0 ? [field] : [{ ...progressDivider }, field]
    );

    const embed = new EmbedBuilder()
        .setColor(0xF1C40F)
        .setAuthor({
            name: `${member.displayName} • RegaDex TCG`,
            iconURL: member.displayAvatarURL({ dynamic: true })
        })
        .setTitle('🃏 Tableau de bord — RegaDex')
        .setDescription('Bienvenue dans ton espace **RegaDex** !\nOuvre tes boosters, remplis tes classeurs et échange tes cartes.')
        .addFields(
            { ...progressDivider },
            ...separatedProgressFields,
            { ...progressDivider },
            {
                name: '🎁 Tes Boosters',
                value: boosterLines.join('\n'),
                inline: true
            },
            {
                name: '👤 Ton Profil',
                value:
                    `• Points RegaDex : **${u.points} pts 🪙**\n` +
                    `• Gemmes RegaDex : **${Number(u.gems) || 0} 💎**\n` +
                    `• Thème : ${u.theme === 'W' ? 'Mode Clair ☀️' : 'Mode Nuit 🌙'}\n` +
                    `• Flex : ${favCard ? `\`${favCard.id}\` ${favCard.name}` : '*Aucune carte*'}`,
                inline: true
            }
        )
        .setFooter({ text: `RegaDex TCG • ${setCfg.name} sélectionné par défaut — Clique sur 📘 Guide si tu débutes` });

    if (activeEffects.length > 0) {
        embed.addFields({ name: '🔥 Effets actifs sur tes prochains boosters', value: activeEffects.join('\n'), inline: false });
    }

    const f315=P315.ensure(u).fidelity;
    if(P315.expirePause(f315))tcgBridge.demanderSauvegarde();
    embed.addFields({name:'🔥 Fidélité quotidienne',value:f315.pauseUntil?'⚠️ Série interrompue : '+f315.day+' jours • restauration contre 20 💎 avant <t:'+Math.floor(f315.pauseUntil/1000)+':R>': '**'+f315.day+' jour(s)** • ouvre un booster chaque jour.',inline:false});
    const quest = getOrEnsureCommunityQuest();
    const { nextResetTs } = getCurrentQuestWeekInfoParis();
    const qBar = buildProgressBar(quest.progress, quest.target, 16);
    const qPct = quest.target > 0 ? Math.min(100, Math.round((quest.progress / quest.target) * 100)) : 0;
    const qLines = quest.completed
        ? [
            `• ✅ **Quête terminée !** *(Récompenses envoyées aux **${quest.participants.length}** participant.es)*`,
            `• 🔄 Prochaine quête : <t:${nextResetTs}:R>`
        ]
        : [
            `• Récompense : **2 boosters communautaires** + **${COMMUNITY_QUEST_POINTS} pts** + **${COMMUNITY_QUEST_GEMS} 💎**`,
            `• Participant.es : **${quest.participants.length}** *(participe à la quête ou ouvre un booster)*`,
            `• Fin : <t:${nextResetTs}:R>`
        ];
    embed.addFields({
        name: '\u200b',
        value:
            `────────────────────────────────────────\n` +
            `**🌍 Quête communautaire de la semaine**\n` +
            `\`${qBar}\` **${qPct}%** — **${quest.progress}/${quest.target}** *(${quest.label.replace(/\*\*/g, '')})*\n\n` +
            qLines.join('\n'),
        inline: false
    });

    return embed;
}


/* RegaDex 3.15 — intégration des nouvelles progressions et interfaces. */
function migrateRegaDex315(){
    const data=tcgBridge.getTcgData();
    if(data.migration315)return false;
    for(const [uid,u] of Object.entries(data.users||{})){
        if(!u||typeof u!=='object'||isSandboxId(uid))continue;
        P315.ensure(u);P315.syncWishlist(u);
    }
    // Les anciennes ouvertures sont utiles pour les cartes déjà revendues.
    for(const opening of (Array.isArray(data.recentOpenings)?data.recentOpenings:[])){
        const u=data.users?.[opening.userId];
        if(!u||isSandboxId(opening.userId))continue;
        const known=P315.ensure(u).known;
        for(const c of (opening.cards||[]))if(c?.id)known[c.id]=true;
    }
    data.migration315=parisDateKey();
    return true;
}
function economicHistoryPayload315(uid,requestedPage=0){
    const rows=require('./launch-qol.js').personalHistory(getStoreData(),uid);
    const pages=Math.max(1,Math.ceil(rows.length/8)),page=Math.min(pages-1,Math.max(0,Number.isSafeInteger(requestedPage)?requestedPage:0));
    const fmt=(n)=>Number.isFinite(n)?String(n):'—';
    const details=e=>{
        switch(e.action){
            case 'market':return 'Carte '+e.card+' • −'+fmt(e.cost)+' gemmes';
            case 'convert':return '−'+fmt(e.points)+' pts • +'+fmt(e.gems)+' gemmes';
            case 'recycle':return '+'+fmt(e.gems)+' gemmes • '+(e.cards||[]).length+' type(s) de cartes';
            case 'store':return String(e.item)+' • −'+fmt(e.cost)+' pts';
            case 'trade':return 'Échange avec <@'+e.partner+'> • −'+fmt(e.pointsOut)+' / +'+fmt(e.pointsIn)+' pts';
            case 'booster':return 'Set '+fmt(e.setNumber)+' • '+(e.cards||[]).length+' cartes'+(e.godPack?' • God Pack':'');
            case 'transform':return String(e.from)+' → '+String(e.to);
            case 'secondchance':return String(e.from)+' → '+String(e.to);
            case 'minigame':return e.source+' • +'+fmt(e.points)+' pts • +'+fmt(e.gems||0)+' gemmes';
            default:return 'Opération enregistrée';
        }
    };
    const labels={market:'Achat au marché',convert:'Conversion',recycle:'Recyclage',store:'Shop',trade:'Échange',booster:'Booster',transform:'Transformation',secondchance:'Seconde chance',minigame:'Récompense'};
    const desc=rows.slice(page*8,page*8+8).map(e=>'**'+(labels[e.action]||'Transaction')+'** • <t:'+Math.floor(e.at/1000)+':f>\n'+details(e).slice(0,260)).join('\n\n');
    return {embeds:[new EmbedBuilder().setColor(0xD4AF37).setTitle('📜 Mon historique RegaDex').setDescription(desc||'Aucune transaction enregistrée.').setFooter({text:'Page '+(page+1)+'/'+pages+' • Historique disponible, pas un relevé exhaustif'})],components:[row315(menuButton315('tcg:history315:'+uid+':'+(page-1),'Précédent','◀️',ButtonStyle.Secondary,page===0),menuButton315('tcg:history315:'+uid+':'+(page+1),'Suivant','▶️',ButtonStyle.Secondary,page===pages-1),buildCloseButton(uid))],allowedMentions:{parse:[]}};
}
function auditEconomy315(action, uid, details = {}) {
    if (isSandboxId(uid)) return;
    const data = getStoreData();
    if (!Array.isArray(data.economyAudit315)) data.economyAudit315 = [];
    const entry={at:Date.now(),action,uid,...details};
    data.economyAudit315.push(entry);
    secretPantheon.fromAudit(data,entry,getCardByIdAny);
    if (data.economyAudit315.length > 5000) data.economyAudit315.splice(0,data.economyAudit315.length-5000);
}
function auditBalance315(uid,u) {
    if(isSandboxId(uid))return true;
    const invalid = [];
    for(const key of ['points','gems','freeBoosters']) if(!Number.isSafeInteger(u[key]??0)||(u[key]??0)<0)invalid.push(key);
    for(const [key,value] of Object.entries(u.cards||{})) if(!Number.isSafeInteger(value)||value<0)invalid.push('cards:'+key);
    for(const [key,value] of Object.entries(u.inventory||{})) if(!Number.isSafeInteger(value)||value<0)invalid.push('inventory:'+key);
    if(invalid.length){auditEconomy315('anomaly',uid,{fields:invalid.slice(0,30)});console.error('[RegaDex] Solde/inventaire anormal',uid,invalid);}
    return invalid.length===0;
}
const economyBusy315 = new Set();
const economyTasks315 = new Set();
// Les mutations administratives ne doivent pas invalider une dépense déjà préparée.
function isTcgEconomicBusy315(uid) {
    return boosterShutdown || boostersEnCours.has(uid) ||
        economyBusy315.has(isSandboxId(uid) ? EPSYS_ID : uid) ||
        (uid === EPSYS_ID && boostersEnCours.has(TCGX_SANDBOX_ID));
}
const economyActions315 = new Set(['marketbuy','convertyes','recycleapply','buy','buyholoconf','buynegconf','reserveconf','use','negpick','holopick','cardholoconf','cardnegconf','secondchance']);
async function persistEconomicMutation315(uid) {
    if(isSandboxId(uid))return true;
    try { await tcgBridge.saveAll(); return true; }
    catch(error) {
        console.error('[RegaDex] Sauvegarde de transaction à réessayer :',error);
        tcgBridge.demanderSauvegarde?.();
        return false;
    }
}
async function finishEconomicUpdate315(interaction,uid,payload) {
    // Start the durable write even if Discord refuses the interaction ACK.
    const persisted=persistEconomicMutation315(uid);
    if(!interaction.deferred&&!interaction.replied)await interaction.deferUpdate();
    const saved=await persisted;
    if(!saved)payload={...payload,content:'⚠️ Opération appliquée, sauvegarde en attente. Ne recommence pas cette opération.'};
    await interaction.editReply(payload);
}
function receipt315(u,key){
    const p=P315.ensure(u);p.receipts||={};
    const now=Date.now();
    for(const [k,at] of Object.entries(p.receipts))if(now-at>7*86400000)delete p.receipts[k];
    if(p.receipts[key])return false;
    p.receipts[key]=now;return true;
}
function fresh315(id){
    if(!/^\d{17,20}$/.test(String(id||'')))return false;
    try{const timestamp=Number((BigInt(id)>>22n)+1420070400000n);return Date.now()-timestamp<=900000&&Date.now()-timestamp>=-60000;}catch{return false;}
}
function progress315(uid,u,events){
    if(isSandboxId(uid))return {points:0,notes:[]};
    const result=P315.progress(u,uid,events,parisDateKey(),getCurrentQuestWeekInfoParis().weekKey);
    tcgBridge.demanderSauvegarde();
    return result;
}
function cardQuestEvents315(c){
    const type={Rare:'pull_rare','Épique':'pull_epic','Légendaire':'pull_legendary','Full Art':'pull_fullart'}[c.rarity];
    return type?[{type,amount:1}]:[];
}
function grantBattlePass315(uid,key,level){
    if(isSandboxId(uid)||!P315.BP[level])return 0;
    const member=tcgBridge.client?.guilds?.cache?.get(GUILD_ID)?.members?.cache?.get(uid);
    if(!member||!hasTcgRole(member))return 0;
    const value=P315.battlePassReward(getOrCreateTcgUser(uid),key,level);
    if(value)tcgBridge.demanderSauvegarde();return value;
}
function btn315(uid,page,label,emoji,style=ButtonStyle.Primary,disabled=false){
    return new ButtonBuilder().setCustomId('tcg:v315:'+uid+':'+page).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
}
function row315(...buttons){return new ActionRowBuilder().addComponents(...buttons);}
function nav315(uid,back='hub'){
    return back==='hub'?row315(buildAccueilButton(uid),buildCloseButton(uid)):row315(return315(uid,back),buildAccueilButton(uid),buildCloseButton(uid));
}
function return315(uid,parent,label='Retour'){
    return btn315(uid,parent,label,'↩️',ButtonStyle.Secondary);
}
function wrappedAvailable315(){const d=parisDateKey(),start=getStoreData().migration315;return Number(d.slice(-2))<=7&&(!start||P315.previousMonth(d)>=String(start).slice(0,7));}
function buildHubComponents(uid,u){
    const q=P315.ensureQuests(u,uid,parisDateKey(),getCurrentQuestWeekInfoParis().weekKey);
    const f=P315.ensure(u).fidelity;
    const rows=[
        row315(btn315(uid,'boosters','Boosters ('+(getTotalAvailableBoosters(u)+(u.inventory?.fiveCardBooster||0))+')','🎁',ButtonStyle.Success),menuButton315('tcg:binder:open:'+uid+':'+uid+':1','Classeur','📚'),btn315(uid,'quest','Quêtes ('+q.daily.items.filter(x=>x.claimed).length+'/3)','📜')),
        row315(menuButton315('tcg:marketview:'+uid+':0:Toutes','Marché','💎'),menuButton315('tcg:store:open:'+uid+':1','Shop','🛒'),btn315(uid,'profile','Mon profil','👤',ButtonStyle.Secondary))
    ];
    const bottom=[btn315(uid,'more','Autres','⚙️',ButtonStyle.Secondary)];
    if(wrappedAvailable315())bottom.push(btn315(uid,'wrapped','Wrapped','⭐'));
    if(f.pauseUntil&&f.pauseUntil>Date.now())bottom.push(btn315(uid,'fidelity','Restaurer la fidélité','🔥',ButtonStyle.Danger));
    bottom.push(buildCloseButton(uid));
    rows.push(row315(...bottom));return rows;
}
// Une présentation commune aux sous-menus du hub, sans modifier les actions existantes.
const MENU315_SEPARATOR='\n───────────────────────────────\n';
function menuSection315(heading,description,detail=''){
    return '__**'+heading+'**__\n'+description+(detail?'\n'+detail:'');
}
function menuSections315(intro,sections){
    return [intro,...sections].filter(Boolean).join(MENU315_SEPARATOR);
}
function menuButton315(id,label,emoji,style=ButtonStyle.Primary,disabled=false){
    return new ButtonBuilder().setCustomId(id).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
}
function menuRows315(uid,buttons,parent='hub'){
    return [row315(buttons[0],buttons[1]),row315(buttons[2],buttons[3]),nav315(uid,parent)];
}
function panel315(member,title,description,components){
    const embed=new EmbedBuilder().setColor(0xD4AF37).setTitle(title).setDescription(description).setAuthor({name:member.displayName||'RegaDex',iconURL:member.displayAvatarURL?.()});
    return {embeds:[embed],components};
}
function canvas315(w,h,title,subtitle=''){
    const canvas=createCanvas(w,h),ctx=canvas.getContext('2d');
    const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#171326');g.addColorStop(1,'#291943');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='#d4af37';ctx.lineWidth=3;drawRoundRect(ctx,14,14,w-28,h-28,22);ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 34px "LemonMilk", Sans';tcgCanvasFillText(ctx,title,w/2,55,w-50,TCG_CANVAS_TEXT_GOLD);
    ctx.fillStyle='#e3dcef';ctx.font='20px "LemonMilk", "Sans"';if(subtitle)ctx.fillText(subtitle,w/2,94,w-50);
    return {canvas,ctx};
}
function cardPanel315(ctx,x,y,w,h,accent='#555169'){
    ctx.fillStyle='#232035';drawRoundRect(ctx,x,y,w,h,12);ctx.fill();ctx.strokeStyle=accent;ctx.lineWidth=2;drawRoundRect(ctx,x,y,w,h,12);ctx.stroke();
}
function finishCanvas315(canvas,name){
    const buffer=canvas.toBuffer('image/png');canvas.width=canvas.height=0;
    return new AttachmentBuilder(buffer,{name});
}
function binderContext315(ownerId,options){
    const category=['complet','Items','Personnages','Références','perso'].indexOf(options.category);
    const sort=['number','rarity','quantity'].indexOf(options.sortMode);
    return [ownerId,options.setNumber,Math.max(0,category),options.perPageMode,options.page,Math.max(0,sort),options.rarityFilter||'all',options.ownedMode||'0',options.fromHub?'1':'0'].join('.');
}
function parseBinderContext315(token){
    const [ownerId,set,cat,size,page,sort,rarity,owned,hub,...rest]=String(token||'').split('.');
    if(rest.length||!ownerId||(!/^\d{17,20}$/.test(ownerId)&&!isSandboxId(ownerId))||!['1','2'].includes(set)||!['0','1','2','3','4'].includes(cat)||!['4','18','36','all'].includes(size)||!/^\d{1,5}$/.test(page||'')||!['0','1','2'].includes(sort)||!Object.hasOwn(BINDER_RARITY_CODES,rarity)||!['0','1','2'].includes(owned)||!['0','1'].includes(hub))return null;
    return {ownerId,options:{setNumber:Number(set),category:['complet','Items','Personnages','Références','perso'][Number(cat)],perPageMode:size,page:Number(page),sortMode:['number','rarity','quantity'][Number(sort)],rarityFilter:rarity,ownedMode:owned,fromHub:hub==='1'}};
}
function collectionSelect315(uid,selected='',context=''){
    return row315(new StringSelectMenuBuilder().setCustomId('tcg:v315:'+uid+':selectcollection'+(context?':'+context:'')).setPlaceholder('Choisir une collection thématique').addOptions(P315.COLLECTIONS.map(d=>({label:d.name,value:d.id,default:d.id===selected,description:d.cards.length+' cartes · '+d.reward+' points'}))));
}
function collectionStyle315(W,H,title,subtitle,options={}){
    const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    const colorful=options.colorful===true;
    const bg=ctx.createLinearGradient(0,0,colorful?W:0,H);
    if(colorful){
        bg.addColorStop(0,'#071436');bg.addColorStop(.38,'#0A1B48');bg.addColorStop(.73,'#061236');bg.addColorStop(1,'#040B24');
    }else{
        bg.addColorStop(0,'#130e24');bg.addColorStop(.62,'#26143d');bg.addColorStop(1,'#0c0a18');
    }
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    if(colorful){
        for(const [x,y,r,color] of [[W*.12,H*.22,W*.46,'rgba(26,65,194,.13)'],[W*.86,H*.45,W*.48,'rgba(24,73,201,.10)'],[W*.42,H*.82,W*.44,'rgba(23,54,170,.08)']]){
            const halo=ctx.createRadialGradient(x,y,0,x,y,r);halo.addColorStop(0,color);halo.addColorStop(1,'rgba(0,0,0,0)');
            ctx.fillStyle=halo;ctx.fillRect(0,0,W,H);
        }
    }
    const gold=(x,y,w,h)=>{
        const g=ctx.createLinearGradient(x,y,x+w,y+h);
        [[0,'#85500e'],[.18,'#dca73b'],[.36,'#fff0a1'],[.53,'#e7b74a'],[.73,'#b67a17'],[.9,'#ffdb73'],[1,'#a46b13']].forEach(([pos,color])=>g.addColorStop(pos,color));
        return g;
    };
    const round=(x,y,w,h,r,fill,stroke,width=1)=>{
        if(w<=0||h<=0)return;
        drawRoundRect(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
        if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    };
    const txt=(value,x,y,size,color,limit=W-70)=>{
        ctx.font='bold '+size+'px "LemonMilk", "Sans"';tcgCanvasFillText(ctx,value,x,y,limit,color);
    };
    ctx.textAlign='center';ctx.textBaseline='middle';
    round(22,18,W-44,H-36,colorful?22:24,colorful?'rgba(13,15,37,.22)':'rgba(10,12,22,.58)',gold(22,18,W-44,H-36),3);
    txt(title,W/2,58,39,TCG_CANVAS_TEXT_GOLD);
    if(subtitle)txt(subtitle,W/2,105,19,'#d9d4e7');
    return {canvas,ctx,gold,round,txt};
}
function collectionProxyRoot(){return path.join(TCG_PROXIES_DIR,'_Collections');}
function collectionCardDimensions(def){
    const cols=Math.min(5,def.cards.length),cellW=1104/cols;
    const w=Math.min(180,Math.floor(cellW-40)),h=Math.round(w*7/5);
    return {w,h,cols,cellW};
}
function collectionCardJob(card,w,h,obtained){
    if(!card?.filePath||!card.filename||card.isSecret||!isSetPublic(card.setNumber))return null;
    const meta=RARITY_META[card.rarity]||RARITY_META.Commune;
    const fx=obtained?getProxyEffectOptions(w,{targetH:h,glowColor:meta.glow||'rgba(255,255,255,.55)'}):{grayscale:true};
    return {source:card.filePath,file:path.join(collectionProxyRoot(),obtained?'Couleur':'Gris','Set '+card.setNumber,card.category,card.rarity,w+'x'+h,card.filename),w,h,fx,metrics:collectionProxyMetrics};
}
function collectCollectionProxyJobs(){
    const jobs=new Map(),add=job=>{if(job)jobs.set(job.file,job);};
    for(const def of P315.COLLECTIONS){
        const {w,h}=collectionCardDimensions(def);
        for(const id of def.cards){
            const base=getCardByIdAny(id);
            if(!base||base.isSecret||!isSetPublic(base.setNumber))continue;
            add(collectionCardJob(base,w,h,false));
            add(collectionCardJob(base,w,h,true));
            for(const card of cardCatalog){
                if(!card.isSecret&&isSetPublic(card.setNumber)&&P315.sameCollectionCard315(base,card))add(collectionCardJob(card,w,h,true));
            }
        }
    }
    return [...jobs.values()];
}
function prepareCollectionProxies(){
    for(const job of collectCollectionProxyJobs())queueMarketProxy(job);
}
function sortedCollectionEntries315(def,state){
    return def.cards.map(id=>{
        const base=getCardByIdAny(id),unlocked=getCardByIdAny(state.cards?.[id]);
        const allowed=c=>c&&!c.isSecret&&isSetPublic(c.setNumber||DEFAULT_SET_NUMBER);
        const obtained=Boolean(allowed(unlocked));
        return {id,c:obtained?unlocked:allowed(base)?base:null,obtained};
    }).sort((a,b)=>{
        const rank=e=>e.c?((RARITY_ORDER[e.c.rarity]??99)*2+Number(Boolean(e.c.isHolo))):999;
        return rank(a)-rank(b)||(a.c?.sortIndex??Infinity)-(b.c?.sortIndex??Infinity)||a.id.localeCompare(b.id,'fr',{numeric:true});
    });
}
function collectionProgressColor315(fraction){
    const p=Math.max(0,Math.min(1,Number(fraction)||0));
    if(p>=1)return TCG_CANVAS_TEXT_GOLD;
    const a=p<.5?[242,63,75]:[255,164,50],b=p<.5?[255,164,50]:[46,204,113],t=p<.5?p*2:(p-.5)*2;
    return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')+')';
}
function drawCollectionProgress315(ctx,round,x,y,w,h,r,count,total){
    const p=total?Math.min(1,Math.max(0,count/total)):0;
    round(x,y,w,h,r,'#39344b');
    if(!p)return;
    ctx.save();if(p===1){ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;ctx.shadowBlur=12;}
    round(x,y,w*p,h,Math.min(r,w*p/2),collectionProgressColor315(p));ctx.restore();
}
async function collectionCanvas315(...args) { return require('./render-limiter').limitRender(() => collectionCanvas315Unbounded315(...args)); }
async function collectionCanvas315Unbounded315(u,def=null){
    const states=P315.ensure(u).collections;
    if(!def){
        const W=1200,H=890,defs=P315.COLLECTIONS,completed=defs.filter(d=>d.cards.every(id=>states[d.id]?.cards?.[id])).length;
        const {canvas,ctx,gold,round,txt}=collectionStyle315(W,H,'COLLECTIONS THÉMATIQUES',completed+'/'+defs.length+' COLLECTIONS COMPLÉTÉES');
        drawCollectionProgress315(ctx,round,48,132,1104,9,5,completed,defs.length);
        defs.forEach((d,i)=>{
            const x=48+(i%3)*373,y=165+Math.floor(i/3)*205,w=358,h=190;
            const count=d.cards.filter(id=>states[d.id]?.cards?.[id]).length,pct=Math.round(count/d.cards.length*100),done=count===d.cards.length;
            if(done){
                ctx.save();ctx.shadowColor='rgba(232,176,53,.38)';ctx.shadowBlur=14;
                round(x,y,w,h,17,gold(x,y,w,h),'#fff0a5',1.8);ctx.restore();
                round(x+7,y+7,w-14,h-14,12,'rgba(255,235,166,.14)','rgba(94,57,9,.5)');
            }else round(x,y,w,h,17,'rgba(27,30,51,.88)','#49465e',1.5);
            const ink=done?'#352009':'#f5f7ff';
            txt(d.name,x+w/2,y+36,23,ink,w-30);
            txt(count+'/'+d.cards.length+' CARTES  •  '+pct+'%',x+w/2,y+76,21,ink,w-30);
            drawCollectionProgress315(ctx,round,x+25,y+104,w-50,10,5,count,d.cards.length);
            txt('+'+d.reward+'pts',x+w/2,y+139,27,done?'#352009':TCG_CANVAS_TEXT_GOLD);
            txt(done?'TERMINÉE':count?'EN COURS':'À DÉCOUVRIR',x+w/2,y+169,14,done?'#352009':'#b0a9bf');
        });
        const reward=defs.filter(d=>states[d.id]?.claimed).reduce((n,d)=>n+d.reward,0);
        txt('RÉCOMPENSES OBTENUES : '+reward+' / '+defs.reduce((n,d)=>n+d.reward,0)+' PTS',600,828,22,TCG_CANVAS_TEXT_GOLD);
        return finishCanvas315(canvas,'collections315.png');
    }
    const state=states[def.id]||{cards:{}};
    const started=Date.now(),entries=sortedCollectionEntries315(def,state);
    const {w:cardW,h:cardH,cols,cellW}=collectionCardDimensions(def);
    const count=def.cards.filter(id=>state.cards?.[id]).length,done=count===def.cards.length,rows=Math.ceil(def.cards.length/cols),W=1200,H=220+rows*337;
    const {canvas,ctx,gold,round,txt}=collectionStyle315(W,H,def.name.toUpperCase(),count+'/'+def.cards.length+' CARTES  •  +'+def.reward+'pts'+(state.claimed?'  •  TERMINÉE':''));
    drawCollectionProgress315(ctx,round,48,130,1104,10,5,count,def.cards.length);
    const proxies=[];
    for(let i=0;i<entries.length;i+=4){
        proxies.push(...await Promise.all(entries.slice(i,i+4).map(e=>readMarketProxy(collectionCardJob(e.c,cardW,cardH,e.obtained)))));
    }
    for(let i=0;i<entries.length;i++){
        const {id,c,obtained}=entries[i],visible=Boolean(c);
        const row=Math.floor(i/cols),rowCount=Math.min(cols,entries.length-row*cols),x=(W-rowCount*cellW)/2+(i%cols)*cellW+(cellW-cardW)/2,y=160+row*337;
        round(x-8,y-8,cardW+16,cardH+16,12,obtained?'#17382f':'#191827',obtained?gold(x,y,cardW,cardH):'#49465e',obtained?2:1.5);
        const proxy=proxies[i];
        if(proxy?.img)ctx.drawImage(proxy.img,x-proxy.pad,y-proxy.pad);
        else txt(visible?'IMAGE EN PRÉPARATION':'CARTE INDISPONIBLE',x+cardW/2,y+cardH/2,13,'#9b93ab',cardW-12);
        txt(visible?c.id:id,x+cardW/2,y+cardH+23,16,obtained?'#f3d889':'#9992aa',cellW-12);
        txt(visible?c.name:'Carte indisponible',x+cardW/2,y+cardH+48,18,obtained?'#f5f7ff':'#b0a9bf',cellW-12);
    }
    txt(done?'COLLECTION COMPLÉTÉE':'OBTIENS LES CARTES POUR COMPLÉTER LA COLLECTION',600,H-35,17,done?TCG_CANVAS_TEXT_GOLD:'#d9d4e7');
    const attachment=finishCanvas315(canvas,'collection-'+def.id+'.png');
    collectionProxyMetrics.lastRenderMs=Date.now()-started;
    return attachment;
}

async function completedCollectionPayload315(u,session){
    const embeds=[],files=[];
    for(const id of (session.completed315||[]).slice(0,8)){
        const def=P315.COLLECTIONS.find(d=>d.id===id);if(!def)continue;
        const file=await collectionCanvas315(u,def);files.push(file);
        embeds.push(new EmbedBuilder().setColor(0xD4AF37).setTitle('🏆 COLLECTION THÉMATIQUE COMPLÉTÉE !').setDescription(def.emoji+' **'+def.name+'** — **+'+def.reward+' points RegaDex**').setImage('attachment://'+file.name));
    }
    return {embeds,files};
}
function fidelityCanvas315(u,page){
    const f=P315.ensure(u).fidelity;
    const max=Math.max(25,Math.ceil((Math.floor(f.day/365)+1)*365/15));
    const p=Math.max(1,Math.min(max,Math.floor(Number(page)||Math.floor(f.day/15)+1)));
    const start=(p-1)*15+1,W=1200,H=890;
    const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    // Même fond que le centre de recyclage.
    const bg=ctx.createLinearGradient(0,0,0,H);
    bg.addColorStop(0,'#130e24');bg.addColorStop(.62,'#26143d');bg.addColorStop(1,'#0c0a18');
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    const gold=(x,y,w,h)=>{
        const g=ctx.createLinearGradient(x,y,x+w,y+h);
        [[0,'#85500e'],[.18,'#dca73b'],[.36,'#fff0a1'],[.53,'#e7b74a'],[.73,'#b67a17'],[.9,'#ffdb73'],[1,'#a46b13']].forEach(([pos,color])=>g.addColorStop(pos,color));
        return g;
    };
    const round=(x,y,w,h,r,fill,stroke,width=1)=>{
        drawRoundRect(ctx,x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();
        if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    };
    const txt=(value,x,y,size,color,limit=W-60)=>{
        ctx.font='bold '+size+'px "LemonMilk", "Sans"';tcgCanvasFillText(ctx,value,x,y,limit,color);
    };
    ctx.textAlign='center';ctx.textBaseline='middle';
    round(22,18,W-44,H-36,24,'rgba(10,12,22,.58)',gold(22,18,W-44,H-36),3);
    txt('FIDÉLITÉ QUOTIDIENNE',600,59,39,TCG_CANVAS_TEXT_GOLD);
    txt(f.day+' JOUR'+(f.day===1?'':'S')+' DE FIDÉLITÉ  •  PAGE '+p+'/'+max,600,108,19,'#d9d4e7');
    const pageProgress=Math.max(0,Math.min(15,f.day-start+1));
    round(48,134,1104,9,5,'#302b42');
    if(pageProgress)round(48,134,1104*pageProgress/15,9,5,gold(48,134,1104,9));
    for(let i=0;i<15;i++){
        const day=start+i,x=48+i%5*224,y=163+Math.floor(i/5)*177,w=208,h=161;
        const done=day<=f.day,next=day===f.day+1,boosters=P315.fidelityBoosterReward(day);
        const secret=day%365===0,special=boosters>0||secret;
        if(special){
            ctx.save();ctx.shadowColor='rgba(232,176,53,.38)';ctx.shadowBlur=14;
            round(x,y,w,h,17,gold(x,y,w,h),'#fff0a5',1.8);ctx.restore();
            round(x+7,y+7,w-14,h-14,12,'rgba(255,235,166,.14)','rgba(94,57,9,.5)',1);
        }else{
            round(x,y,w,h,17,done?'#17382f':'rgba(27,30,51,.88)',done?'#71c6a0':next?'#9bd7ff':'#49465e',next?2.5:1.5);
        }
        const ink=special?'#352009':done?'#c5f5da':'#f5f7ff';
        txt('JOUR '+day,x+w/2,y+25,20,ink,w-16);
        txt('+'+P315.dayReward(day)+'pts',x+w/2,y+66,31,ink,w-18);
        const bonus=[boosters?'+'+boosters+' BOOSTER'+(boosters>1?'S':''):'',secret?'CARTE SECRÈTE':''].filter(Boolean).join(' • ');
        if(bonus)txt(bonus,x+w/2,y+101,15,'#352009',w-18);
        const status=done?'VALIDÉ':next?(f.pauseUntil?'EN ATTENTE':'PROCHAIN JOUR'):'VERROUILLÉ';
        const pillFill=done?(special?'#22563d':'#255a47'):special?'rgba(75,44,9,.82)':next?'#263f59':'#353345';
        round(x+17,y+121,w-34,27,9,pillFill);
        txt(status,x+w/2,y+135,13,done?'#d2ffe3':special?'#fff0c1':next?'#d3eeff':'#b0a9bf',w-42);
    }
    const secretDay=Math.ceil(start/365)*365,monthly=Math.ceil(start/30)*30;
    const secret=secretDay>=start&&secretDay<=start+14;
    const footerY=710;
    round(48,footerY,1104,126,18,gold(48,footerY,1104,126),'#ffe9a0',2);
    round(55,footerY+7,1090,112,13,'rgba(31,20,12,.91)','rgba(255,226,137,.45)',1);
    txt(secret?'PALIER SECRET • JOUR '+secretDay:'PALIER MENSUEL • JOUR '+monthly,600,footerY+32,20,'#f8df99');
    txt(secret?'1 CARTE SECRÈTE ALÉATOIRE':'+150pts  •  +3 BOOSTERS',600,footerY+66,29,TCG_CANVAS_TEXT_GOLD);
    ctx.font='19px Sans';ctx.fillStyle='#efe5d7';
    ctx.fillText('Ouvrir un booster = Récompense quotidienne',600,footerY+100,1040);
    return {file:finishCanvas315(canvas,'fidelite315.png'),page:p,max};
}
const WRAPPED_RARITIES315=['Commune','Rare','Épique','Légendaire','Full Art','Négative','Secrète'];
const WRAPPED_PAGES315=['Introduction','Ouvertures','Raretés','Meilleures cartes','Économie','Marché','Activité','Récapitulatif'];
function wrappedRecordDraws315(u,cards,{reroll=false,godpack=false,setNumber=null}={}){
    const today=parisDateKey(),m=P315.month(u,today);
    m.drawDetailSince||=today;m.drawRarities||={};m.drawCards||={};m.drawSets||={};m.boosterSets||={};
    if(reroll)m.rerolls=(m.rerolls||0)+1;
    else if(setNumber){m.boosterSets[setNumber]=(m.boosterSets[setNumber]||0)+1;if(cards.length===5)m.fiveBoosters=(m.fiveBoosters||0)+1;if(godpack)m.godpacks=(m.godpacks||0)+1;}
    for(const c of cards){
        if(!c||!WRAPPED_RARITIES315.includes(c.rarity))continue;
        m.drawTracked=(m.drawTracked||0)+1;
        m.drawRarities[c.rarity]=(m.drawRarities[c.rarity]||0)+1;
        m.drawCards[c.id]=(m.drawCards[c.id]||0)+1;
        m.drawSets[c.setNumber]=(m.drawSets[c.setNumber]||0)+1;
        if(c.isHolo)m.holoDraws=(m.holoDraws||0)+1;
    }
}
function wrappedRecordPurchase315(u,card,price,discounted){
    const today=parisDateKey(),m=P315.month(u,today);
    m.marketDetailSince||=today;m.marketSpent=(m.marketSpent||0)+price;m.marketTracked=(m.marketTracked||0)+1;
    m.marketCards||={};m.marketCards[card.id]=(m.marketCards[card.id]||0)+1;
    if(discounted)m.marketPromos=(m.marketPromos||0)+1;
}
function wrappedRecordTrade315(u,incoming,outgoing){
    const today=parisDateKey(),m=P315.month(u,today);
    m.tradeDetailSince||=today;m.tradeCardsIn=(m.tradeCardsIn||0)+Object.values(incoming).reduce((a,b)=>a+Number(b||0),0);
    m.tradeCardsOut=(m.tradeCardsOut||0)+Object.values(outgoing).reduce((a,b)=>a+Number(b||0),0);
}
async function wrappedCanvas315(...args) { return require('./render-limiter').limitRender(() => wrappedCanvas315Unbounded315(...args)); }
async function wrappedCanvas315Unbounded315(member,u,page=0,preview=false){
    page=Math.max(0,Math.min(WRAPPED_PAGES315.length-1,Math.floor(Number(page)||0)));
    const key=P315.previousMonth(),m=P315.ensure(u).months[key]||{},W=900,H=1260;
    const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=true;ctx.patternQuality='best';
    const gold=TCG_CANVAS_TEXT_GOLD,white='#F5F4FF',muted='#C7C4DB',blue='#6AC7FF',violet='#C39CFF',green='#75E0AC';
    const palette=[
        ['#0C112B','#24103F','#8A3EDA','#352D9F'],
        ['#07152E','#101D45','#3288DF','#4241AC'],
        ['#160D2C','#24113D','#994AE2','#60299C'],
        ['#101020','#292037','#B88624','#5B3489'],
        ['#081B31','#123138','#1F9CBB','#186A80'],
        ['#110D2D','#231342','#7D49D8','#3B62CA'],
        ['#151126','#30192C','#A64B89','#A45C2E'],
        ['#101026','#26143E','#9853D9','#2F55B4']
    ][page];
    const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,palette[0]);bg.addColorStop(.52,palette[1]);bg.addColorStop(1,'#080B19');
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    const round=(x,y,w,h,r,fill,stroke,line=1.5)=>{if(w<=0||h<=0)return;drawRoundRect(ctx,x,y,w,h,Math.min(r,w/2,h/2));ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.stroke();}};
    const txt=(value,x,y,size,color=white,limit=W-100,align='center')=>{
        ctx.save();ctx.textAlign=align;ctx.textBaseline='middle';
        ctx.font='bold '+size+'px "LemonMilk", "Sans"';tcgCanvasFillText(ctx,String(value??'—'),x,y,limit,color);ctx.restore();
    };
    const number=n=>(Number(n)||0).toLocaleString('fr-FR');
    const detail=(n,since)=>since?number(n):'—';
    const drawN=Number(m.drawTracked)||0;
    const hasDraw=Boolean(m.drawDetailSince);
    const hasMarket=Boolean(m.marketDetailSince);
    const hasTrade=Boolean(m.tradeDetailSince);
    const dateFR=value=>{const match=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return match?match[3]+'/'+match[2]+'/'+match[1]:String(value||'—');};
    const pct=(n,total)=>total?((Number(n)||0)*100/total).toLocaleString('fr-FR',{maximumFractionDigits:2})+' %':'—';
    const rank=preview?'#3':m.boosters?'#'+(1+Object.entries(getStoreData().users||{}).filter(([id,v])=>!isSandboxId(id)&&(v.progress315?.months?.[key]?.boosters||0)>m.boosters).length):'—';
    const best=getCardByIdAny(m.bestCard);
    const ranked=Object.entries(m.drawCards||{}).filter(([,n])=>Number(n)>0).map(([id,count])=>({card:getCardByIdAny(id),count})).filter(e=>e.card)
        .sort((a,b)=>WRAPPED_RARITIES315.indexOf(b.card.rarity)-WRAPPED_RARITIES315.indexOf(a.card.rarity)||Number(Boolean(b.card.isHolo))-Number(Boolean(a.card.isHolo))||b.count-a.count);
    const frequent=Object.entries(m.drawCards||{}).filter(([,n])=>Number(n)>0).sort((a,b)=>b[1]-a[1])[0];
    const bought=Object.entries(m.marketCards||{}).filter(([,n])=>Number(n)>0).sort((a,b)=>b[1]-a[1])[0];
    const monthName=new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'Europe/Paris'}).format(new Date(key+'-15T12:00:00Z')).toUpperCase();
    const halo=(x,y,r,color)=>{const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);};
    ctx.save();drawRoundRect(ctx,20,20,W-40,H-40,25);ctx.clip();
    // Une composition originale par story, avec une zone de lecture toujours sombre.
    const polygon=(points,fill,stroke=null,width=1)=>{
        ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
        if(fill){ctx.fillStyle=fill;ctx.fill();}
        if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    };
    const diamond=(x,y,w,h,fill,stroke=null)=>polygon([[x,y-h/2],[x+w/2,y],[x,y+h/2],[x-w/2,y]],fill,stroke);
    const arc=(x,y,r,a,b,color,width=1)=>{
        ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    };
    const line=(points,color,width=1)=>{
        ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    };
    const ribbon=(x,y,angle)=>{
        ctx.save();ctx.translate(x,y);ctx.rotate(angle);
        for(let i=11;i>=0;i--){
            const off=i*24,g=ctx.createLinearGradient(-230,off,420,off+100);
            g.addColorStop(0,palette[3]+'08');g.addColorStop(.48,palette[2]+'90');g.addColorStop(1,palette[3]+'30');
            polygon([[-360+off,off],[400+off,off],[490+off,off+24],[-290+off,off+24]],g);
        }
        ctx.restore();
    };
    switch(page){
    case 0: // Ouverture : rubans obliques et portail violet.
        halo(450,480,520,palette[2]+'29');
        ribbon(-270,-175,.51);ribbon(1130,1435,Math.PI+.51);
        for(const r of [175,220,270])arc(450,455,r,0,Math.PI*2,palette[2]+'23',1.8);
        break;
    case 1: // Tirages : trajectoires orbitales, bleu électrique et indigo.
        halo(450,470,510,palette[2]+'22');halo(900,1030,390,palette[3]+'31');
        for(let i=0;i<8;i++){
            arc(-100,300,155+i*43,-1.05,1.08,palette[2]+(i%2?'25':'40'),2.1);
            arc(1000,910,145+i*43,Math.PI*.67,Math.PI*1.35,palette[3]+(i%2?'22':'42'),2.1);
        }
        for(const [x,y] of [[85,184],[110,511],[795,723],[805,1064]])diamond(x,y,13,22,palette[2]+'75');
        break;
    case 2: // Raretés : éventails de bandes prismatiques sur les côtés.
        halo(450,275,400,palette[2]+'26');
        for(let i=0;i<7;i++){
            const offset=i*24,c=['#E5E5F0','#68B5FF','#AF68FF','#FFD700','#F18BF5','#65D5AB','#AFA4FF'][i];
            polygon([[20,168+offset],[20,205+offset],[224,20+offset*.38],[175,20]],c+'27');
            polygon([[880,1110-offset],[880,1150-offset],[680,1240-offset*.38],[740,1240]],c+'25');
        }
        break;
    case 3: // Meilleures cartes : halo de couronne et rayons dorés.
        halo(450,450,460,'#B8862430');halo(450,965,370,palette[3]+'1C');
        for(let i=0;i<24;i++){
            const a=i*Math.PI/12,delta=.035,r1=226,r2=560;
            polygon([[450+Math.cos(a-delta)*r1,450+Math.sin(a-delta)*r1],[450+Math.cos(a-delta)*r2,450+Math.sin(a-delta)*r2],[450+Math.cos(a+delta)*r2,450+Math.sin(a+delta)*r2],[450+Math.cos(a+delta)*r1,450+Math.sin(a+delta)*r1]],'#FFD70012');
        }
        for(const r of [215,245,273])arc(450,452,r,0,Math.PI*2,'#FFD70023',1.5);
        for(const [x,y] of [[125,315],[775,315],[110,755],[790,755]])diamond(x,y,22,32,'#FFD70026','#FFD70055');
        break;
    case 4: // Économie : maillage de facettes et cristaux cyan.
        halo(80,480,430,palette[2]+'30');halo(820,880,430,palette[3]+'35');
        for(const side of [-1,1]){
            const edge=side<0?20:880;
            for(let i=0;i<5;i++){
                const y=160+i*215,x=edge-side*(i%2?53:10);
                diamond(x,y,side<0?210:190,270,i%2?palette[3]+'19':palette[2]+'20',palette[2]+'40');
                line([[x,y-135],[x,y+135]],palette[2]+'29');
            }
        }
        break;
    case 5: // Marché : gemmes imbriquées et lignes de facettes, sans rubans.
        halo(450,292,350,palette[2]+'30');halo(810,900,410,palette[3]+'24');
        for(const [x,y,scale] of [[70,236,1],[846,1020,.9]]){
            for(let i=0;i<4;i++)diamond(x,y,(126+i*63)*scale,(178+i*88)*scale,i===3?palette[2]+'0C':null,palette[i%2?2:3]+'38');
            line([[x-100*scale,y],[x,y-140*scale],[x+100*scale,y],[x,y+140*scale],[x-100*scale,y]],palette[2]+'43',1.5);
        }
        break;
    case 6: // Activité : vagues fluides et arcs ascendants rose/cuivre.
        halo(450,425,460,palette[2]+'25');halo(820,1120,440,palette[3]+'28');
        for(let i=0;i<8;i++){
            ctx.beginPath();ctx.moveTo(20,315+i*30);ctx.bezierCurveTo(150,210+i*31,165,490+i*28,20,600+i*24);
            ctx.strokeStyle=palette[2]+(i%2?'24':'43');ctx.lineWidth=2;ctx.stroke();
            ctx.beginPath();ctx.moveTo(880,790+i*28);ctx.bezierCurveTo(745,670+i*26,735,1020+i*24,880,1130+i*22);
            ctx.strokeStyle=palette[3]+(i%2?'24':'43');ctx.lineWidth=2;ctx.stroke();
        }
        break;
    case 7: // Finale : cadre intérieur en losanges et constellation solennelle.
        halo(450,400,480,palette[2]+'24');halo(450,450,330,'#FFD70019');
        for(let i=0;i<4;i++)diamond(450,403,420+i*115,410+i*105,null,i===0?'#FFD70046':palette[2]+'23');
        for(const [x,y,dx,dy] of [[65,185,1,1],[835,185,-1,1],[65,1100,1,-1],[835,1100,-1,-1]]){
            line([[x,y+dy*85],[x,y],[x+dx*85,y]],'#FFD70060',2);
            diamond(x,y,13,18,'#FFD70080');
            line([[x+dx*17,y+dy*67],[x+dx*17,y+dy*17],[x+dx*67,y+dy*17]],palette[2]+'70',1.4);
        }
        break;
    }
    // Particules fixes, distinctes pour chaque slide ; aucun mouvement au changement de page.
    for(let i=0;i<40;i++){
        const x=48+(i*137+59+page*73)%(W-96),y=100+(i*89+17+page*61)%(H-200);
        ctx.fillStyle=i%6===0?'#FFD70045':'#C9BBFF32';ctx.beginPath();ctx.arc(x,y,i%6===0?2:1,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    ctx.save();ctx.strokeStyle=gold;ctx.lineWidth=2.2;ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;ctx.shadowBlur=10;drawRoundRect(ctx,20,20,W-40,H-40,25);ctx.stroke();ctx.restore();
    // Frise de progression façon stories, avec le segment courant mis en lumière.
    const segGap=7,segW=(W-100-segGap*(WRAPPED_PAGES315.length-1))/WRAPPED_PAGES315.length;
    WRAPPED_PAGES315.forEach((_,i)=>round(50+i*(segW+segGap),43,segW,6,3,i<=page?gold:'#FFFFFF30'));
    txt('REGADEX WRAPPED',W/2,91,29,gold,770);
    txt(monthName+'  •  '+canvasDisplayName(member,'Collectionneur'),W/2,133,19,muted,770);
    const icon=(kind,x,y,r=26,color=gold)=>{
        if(kind==='gem'){ctx.save();ctx.shadowColor=blue;ctx.shadowBlur=16;drawMarketDiamond(ctx,x,y,r,blue);ctx.restore();}
        else if(kind==='star')drawFivePointStar(ctx,x,y,r,r*.44,color,color===gold?TCG_CANVAS_GOLD_GLOW:color);
        else drawTcgGalleryIcon(ctx,kind,x,y,r,color);
    };
    const divider=(y,w=670)=>{ctx.save();const g=ctx.createLinearGradient((W-w)/2,y,(W+w)/2,y);g.addColorStop(0,'#FFD70000');g.addColorStop(.5,'#FFD70085');g.addColorStop(1,'#FFD70000');ctx.strokeStyle=g;ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo((W-w)/2,y);ctx.lineTo((W+w)/2,y);ctx.stroke();ctx.restore();icon('star',W/2,y,7);};
    const chapter=(label,y=205)=>txt(label,W/2,y,26,muted,780);
    const panel=(x,y,w,h,fill='rgba(12,13,31,.85)',stroke='#74629C')=>round(x,y,w,h,25,fill,stroke);
    const stat=(x,y,label,value,color=gold,limit=340)=>{txt(value,x,y,58,color,limit);txt(label,x,y+57,19,muted,limit);};
    const note=(message,y=1138)=>txt(message,W/2,y,16,muted,780);
    const showCard=async(card,cx,y,w,h)=>{
        if(!card)return false;
        const meta=RARITY_META[card.rarity]||RARITY_META.Commune,job=marketCardJob(card,w,h,false);
        const proxy=job&&(await readMarketProxy(job)||await getOrCreateProxyImage(job.source,job.file,w,h,job.fx));
        ctx.save();ctx.shadowColor=meta.glow;ctx.shadowBlur=23;round(cx-w/2-5,y-5,w+10,h+10,23,'#0B0B1C',meta.hex,2.5);ctx.restore();
        ctx.save();drawRoundRect(ctx,cx-w/2,y,w,h,17);ctx.clip();
        if(proxy?.img)ctx.drawImage(proxy.img,cx-w/2,y,w,h);else drawMissingMarketCard(ctx,cx-w/2,y,w,h,card);
        ctx.restore();return true;
    };
    if(page===0){
        icon('star',450,264,56);
        txt('TON MOIS SUR',450,395,43,white);
        txt('REGADEX',450,481,81,gold,790);
        divider(565);
        txt(number(m.boosters),450,704,144,gold,770);
        txt('BOOSTERS OUVERTS',450,816,31,white);
        txt('ET CE N’EST QUE LE DÉBUT DU BILAN.',450,963,22,muted,780);
        txt('DÉCOUVRE TES TEMPS FORTS',450,1082,25,gold,780);
    }else if(page===1){
        chapter('UN MOIS DE TIRAGES');
        icon('booster',450,302,61,blue);
        txt(number(m.cards),450,477,152,gold,780);
        txt('CARTES TIRÉES',450,595,34,white);
        txt('DONT '+number(m.newCards)+' NOUVELLES ACQUISITIONS',450,650,23,muted,780);
        divider(719);
        stat(245,802,'BOOSTERS SET 1',detail(m.boosterSets?.[1],hasDraw),blue);
        stat(655,802,'BOOSTERS SET 2',detail(m.boosterSets?.[2],hasDraw),'#FF6887');
        stat(245,963,'BOOSTERS 5 CARTES',detail(m.fiveBoosters,hasDraw));
        stat(655,963,'CLASSEMENT OUVERTURES',rank);
        note(hasDraw?'DÉTAILS DES SETS DEPUIS LE '+dateFR(m.drawDetailSince):'DÉTAILS DES SETS NON ENREGISTRÉS POUR CE MOIS');
    }else if(page===2){
        chapter('LA CHANCE ÉTAIT-ELLE AVEC TOI ?');
        txt(number(drawN),450,298,85,gold,780);
        txt('TIRAGES DÉTAILLÉS • RELANCES INCLUSES',450,370,19,muted,780);
        WRAPPED_RARITIES315.forEach((rarity,i)=>{
            const y=433+i*74,n=Number(m.drawRarities?.[rarity])||0,p=drawN?Math.max(0,Math.min(1,n/drawN)):0,col=RARITY_META[rarity]?.hex||gold;
            txt(rarity,62,y,19,white,225,'left');
            txt(drawN?number(n)+'  •  '+pct(n,drawN):'—',838,y,19,white,240,'right');
            round(62,y+21,776,12,6,'#FFFFFF20');
            if(p)round(62,y+21,776*p,12,6,col);
        });
        divider(974);
        stat(245,1033,'HOLOS TIRÉES',detail(m.holoDraws,hasDraw),violet);
        stat(655,1033,'GOD PACKS',detail(m.godpacks,hasDraw));
        note(hasDraw?'DÉTAILS ENREGISTRÉS DEPUIS LE '+dateFR(m.drawDetailSince):'AUCUN HISTORIQUE DÉTAILLÉ POUR CE MOIS',1154);
    }else if(page===3){
        chapter('LES CARTES QUI ONT MARQUÉ TON MOIS');
        const hero=ranked[0]?.card||best;
        if(hero){
            await showCard(hero,450,256,280,392);
            txt(hero.name,450,690,32,gold,770);
            txt(hero.rarity+(hero.isHolo?' HOLO':''),450,736,20,white);
            txt(ranked.length?'TON MEILLEUR TIRAGE DÉTAILLÉ':'TA MEILLEURE CARTE OBTENUE',450,776,18,muted,780);
        }else txt('AUCUNE CARTE ENREGISTRÉE',450,510,28,muted,760);
        const others=ranked.slice(1,3);
        for(let i=0;i<others.length;i++){
            const cx=others.length===1?450:260+i*380,c=others[i].card;
            await showCard(c,cx,813,125,175);
            txt('#'+(i+2)+'  '+c.name,cx,1016,20,white,340);
            txt(c.rarity,cx,1048,15,muted,340);
        }
        if(!others.length)txt('PAS D’AUTRE TIRAGE DÉTAILLÉ',450,917,19,muted,760);
        note('CARTE LA PLUS TIRÉE : '+(frequent?(getCardByIdAny(frequent[0])?.name||frequent[0])+' • '+number(frequent[1])+' X':'—'),1134);
    }else if(page===4){
        chapter('TES POINTS ET TES GEMMES');
        icon('coin',450,285,48);
        txt(number(m.pointsGained),450,429,113,gold,780);
        txt('POINTS REGADEX GAGNÉS',450,516,28,white);
        txt(number(m.pointsSpent)+' POINTS DÉPENSÉS',450,577,23,muted);
        divider(655);
        icon('gem',450,735,45);
        txt(number(m.gemsGained),450,869,113,blue,780);
        txt('GEMMES GAGNÉES',450,956,28,white);
        txt(number(m.gemsSpent)+' GEMMES DÉPENSÉES',450,1019,23,muted);
        note('TES GAINS ET DÉPENSES DU MOIS',1140);
    }else if(page===5){
        chapter('TON MOIS AU MARCHÉ');
        icon('gem',450,282,45);
        txt(number(m.marketBuys),450,410,124,gold,780);
        txt('CARTES ACHETÉES',450,506,30,white);
        divider(584);
        stat(245,669,'GEMMES DÉPENSÉES',detail(m.marketSpent,hasMarket),blue);
        stat(655,669,'ACHATS EN PROMO',detail(m.marketPromos,hasMarket));
        txt('PRIX MOYEN : '+(m.marketTracked?number(Math.round(m.marketSpent/m.marketTracked))+' GEMMES':'—'),450,790,23,muted,780);
        const c=bought&&getCardByIdAny(bought[0]);
        if(c){
            // Centrer le groupe entier (carte + colonne de texte) selon le nom réel.
            const cardW=165,cardH=231,gap=40,maxTextW=465;
            const labels=[['CARTE LA PLUS ACHETÉE',20], [c.name,29], [number(bought[1])+' EXEMPLAIRE'+(Number(bought[1])===1?'':'S'),23]];
            ctx.save();
            const textW=Math.min(maxTextW,Math.ceil(Math.max(240,...labels.map(([value,size])=>{
                ctx.font='bold '+size+'px "LemonMilk", "Sans"';return ctx.measureText(String(value)).width;
            })))+8);
            ctx.restore();
            const groupLeft=(W-cardW-gap-textW)/2,textX=groupLeft+cardW+gap+textW/2;
            // Milieu exact entre le prix moyen (790) et la note du marché (1140).
            const groupY=(790+1140)/2,cardY=Math.round(groupY-cardH/2);
            await showCard(c,groupLeft+cardW/2,cardY,cardW,cardH);
            txt(labels[0][0],textX,groupY-58,20,muted,textW);
            txt(labels[1][0],textX,groupY,29,gold,textW);
            txt(labels[2][0],textX,groupY+58,23,white,textW);
        }else txt('CARTE LA PLUS ACHETÉE : —',450,(790+1140)/2,22,muted,780);
        note(hasMarket?'DÉTAILS DU MARCHÉ DEPUIS LE '+dateFR(m.marketDetailSince):'DÉTAILS DES ACHATS NON ENREGISTRÉS POUR CE MOIS',1140);
    }else if(page===6){
        chapter('TU AS FAIT VIVRE LE REGADEX');
        icon('hourglass',450,291,48);
        txt(number(m.fidelity),450,425,126,gold,780);
        txt('JOURS • RECORD DE FIDÉLITÉ',450,520,27,white);
        divider(605);
        icon('heart',245,673,23,violet);icon('globe',655,673,23,blue);
        stat(245,753,'ÉCHANGES VALIDÉS',number(m.trades));
        stat(655,753,'DOUBLONS RECYCLÉS',number(m.recycled));
        stat(245,916,'CARTES REÇUES',detail(m.tradeCardsIn,hasTrade),green);
        stat(655,916,'CARTES DONNÉES',detail(m.tradeCardsOut,hasTrade),violet);
        txt('SECONDE CHANCE : '+detail(m.rerolls,hasDraw)+' RELANCES',450,1082,23,muted,780);
        note('LES DÉTAILS NON ENREGISTRÉS SONT INDIQUÉS PAR —',1140);
    }else{
        chapter('TON RÉCAPITULATIF');
        // Une affiche synthétique et partageable, à la manière du dernier écran Wrapped.
        const hero=best||ranked[0]?.card;
        if(hero){
            icon('star',250,425,31);icon('star',650,425,31);
            await showCard(hero,450,252,205,287);
            txt(hero.name,450,577,30,gold,770);
            txt('MEILLEURE CARTE OBTENUE',450,615,18,muted);
        }else{
            icon('star',450,370,57);txt('TON MOIS EN CHIFFRES',450,504,30,gold);
        }
        divider(665);
        const items=[
            ['BOOSTERS',number(m.boosters)],['CARTES TIRÉES',number(m.cards)],
            ['NOUVELLES CARTES',number(m.newCards)],['RANG DES OUVERTURES',rank],
            ['POINTS GAGNÉS',number(m.pointsGained)],['GEMMES GAGNÉES',number(m.gemsGained)],
            ['ACHATS',number(m.marketBuys)],['ÉCHANGES',number(m.trades)]
        ];
        // Deux colonnes centrées, libellés lisibles et valeurs sur leur axe.
        items.forEach(([label,value],i)=>{
            const col=i%2,y=711+Math.floor(i/2)*91,x=col?650:250;
            txt(label,x,y,19,white,355);
            txt(value,x,y+38,40,gold,355);
        });
        // Un séparateur discret structure le récap sans revenir à une grille de cartouches.
        line([[450,695],[450,1039]],'#FFD70028',1.2);
        txt('À TRÈS VITE POUR UN NOUVEAU MOIS !',450,1100,22,white,780);
    }
    txt(WRAPPED_PAGES315[page].toUpperCase()+'  •  '+(page+1)+' / '+WRAPPED_PAGES315.length,450,1201,18,gold,780);
    return finishCanvas315(canvas,'wrapped315.png');
}
async function buildWrappedPayload315(member,uid,u,page=0,preview=false,visitedLast=false){
    const last=WRAPPED_PAGES315.length-1;
    page=Math.max(0,Math.min(last,Math.floor(Number(page)||0)));
    // L'état de lecture voyage dans les boutons du message, même après un redémarrage.
    const unlocked=visitedLast===true||page===last;
    const state=unlocked?'seen':'unseen';
    const file=await wrappedCanvas315(member,u,page,preview);
    const button=(target,emoji,kind,disabled,style=ButtonStyle.Secondary)=>new ButtonBuilder()
        .setCustomId((preview?'tcg:wrappedpreview:'+EPSYS_ID+':'+target:'tcg:v315:'+uid+':wrapped-'+target)+':'+state+':'+kind)
        .setEmoji(emoji).setStyle(disabled?ButtonStyle.Secondary:style).setDisabled(disabled);
    // Identifiants distincts même lorsque deux flèches mènent à la même page.
    const buttons=[
        button(0,'⏪','first',page===0),
        button(Math.max(0,page-1),'⬅️','prev',page===0),
        button(Math.min(last,page+1),'➡️','next',page===last,ButtonStyle.Primary)
    ];
    // Le raccourci reste invisible tant que la dernière story n'a pas été consultée.
    if(unlocked)buttons.push(button(last,'⏩','last',page===last));
    const rows=[row315(...buttons,...(preview?[]:[buildCloseButton(uid)]))];
    if(page===last){
        const share=new ButtonBuilder().setCustomId((preview?'tcg:wrappedsharepreview:'+EPSYS_ID:'tcg:wrappedshare:'+uid)+':'+P315.previousMonth())
            .setLabel('Partager mon Wrapped').setEmoji('📤').setStyle(ButtonStyle.Success);
        rows.push(row315(share));
    }
    const embed=new EmbedBuilder().setColor(0xD4AF37).setImage('attachment://'+file.name)
        .setFooter({text:'RegaDex Wrapped • '+(page+1)+'/'+WRAPPED_PAGES315.length+' • Disponible du 1er au 7'});
    return {embeds:[embed],files:[file],components:rows};
}
async function build315Page(member,uid,page,arg='',context='',previewUser=null){
    const u=previewUser||getOrCreateTcgUser(uid),p=P315.ensure(u);
    const nav=nav315(uid);
    switch(page){
    case 'hub':return buildHubPayload(member,u);
    case 'boosters':return panel315(member,'🎁 Mes boosters','**'+getTotalAvailableBoosters(u)+' boosters disponibles** · '+(u.inventory.fiveCardBooster||0)+' boosters 5 cartes\nRéserve gratuite : '+u.freeBoosters+'/'+getMaxFreeBoosters(u)+'\nBoosters festifs : '+festiveStock(u.inventory.festiveBooster)+'/'+MAX_FESTIVE_BOOSTERS,[
        row315(new ButtonBuilder().setCustomId('tcg:open:'+uid+':1').setLabel('Ouvrir 3 cartes').setEmoji('🎁').setStyle(ButtonStyle.Success).setDisabled(getTotalAvailableBoosters(u)<=0),new ButtonBuilder().setCustomId('tcg:open5:'+uid+':1').setLabel('Ouvrir 5 cartes').setEmoji('🎴').setStyle(ButtonStyle.Success).setDisabled(!(u.inventory.fiveCardBooster>0)),new ButtonBuilder().setCustomId('tcg:claim:open:'+uid+':1').setLabel('Inventaire').setEmoji('🎒').setStyle(ButtonStyle.Primary)),nav]);
    case 'binder':return buildBinderReplyPayload(member,uid,{fromHub:true});
    case 'set1':case 'set2':{
        const setNumber=Number(page.slice(-1));
        return buildBinderReplyPayload(member,uid,{setNumber:isSetAccessible(setNumber,isSandboxId(uid))?setNumber:DEFAULT_SET_NUMBER,fromHub:true});
    }
    case 'wishlist':return buildWishlistPayload(member,uid,true,true);
    case 'search':return buildCarteHubPayload(member,null);
    case 'economy':return buildMarketPayload(uid,0,'Toutes');
    case 'profile':{
        const comp=getUserCompletionStats(u,null,isSandboxId(uid));
        const favorite=u.favoriteCardId&&(u.cards?.[u.favoriteCardId]||0)>0?getCardByIdAny(u.favoriteCardId):null;
        const wishCount=getSanitizedWishlist(u).length;
        const description=menuSections315('Retrouve tout ce qui concerne ton aventure sur le RegaDex, de tes premières cartes à tes plus belles découvertes.',[
            menuSection315('📊 Statistiques','Consulte tes ouvertures, tes échanges, tes cartes et ta progression vers les paliers de complétion.','**'+comp.totalCopies+' cartes possédées • '+(u.stats?.boostersOpened||0)+' boosters ouverts**'),
            menuSection315('🏆 Classements','Compare ta collection, ta progression dans les deux Sets et ta série de fidélité à celles des autres membres.'),
            menuSection315('⭐ Carte favorite','Choisis la carte de ta collection que tu souhaites mettre en avant lorsque tu utilises la commande \x60!flex\x60.','-# Carte actuelle : '+(favorite?favorite.name:'Aucune carte sélectionnée')),
            menuSection315('❤️ Wishlist','Ajoute les cartes que tu recherches à ta liste de souhaits pour faciliter tes échanges et recevoir des notifications.','**'+wishCount+'/'+MAX_WISHLIST+' cartes dans ta Wishlist**')
        ]);
        return panel315(member,'👤 Mon profil',description,menuRows315(uid,[
            menuButton315('tcg:profile:'+uid+':1:0','Statistiques','📊'),
            menuButton315('tcg:top:total:'+uid+':1','Classements','🏆'),
            menuButton315('tcg:hubflex:'+uid,'Carte favorite','⭐',ButtonStyle.Secondary),
            btn315(uid,'wishlist','Wishlist ('+wishCount+'/'+MAX_WISHLIST+')','❤️',ButtonStyle.Secondary)
        ]).map((r,i)=>i===1?r.addComponents(menuButton315('tcg:history315:'+uid+':0','Historique','📜',ButtonStyle.Secondary)):r));
    }
    case 'more':{
        const notif=getStoreData().notifs?.[uid];
        const description=menuSections315('Personnalise tes notifications et retrouve toutes les informations utiles pour profiter du RegaDex.',[
            menuSection315('🔔 Notifications','Gère les alertes de boosters gratuits et de Wishlist depuis un seul menu.','-# Boosters : '+(notif?'ON':'OFF')+' • Marché : '+(p.marketNotifications===false?'OFF':'ON')+' • Doublons : '+(p.duplicateNotifications===false?'OFF':'ON')),
            menuSection315('📘 Guide du RegaDex','Découvre le fonctionnement des boosters, des raretés, des bonus et des fonctionnalités du TCG.'),
            menuSection315('📜 Crédits & remerciements','Retrouve les personnes qui ont contribué au projet et les ressources utilisées pour le créer.')
        ]);
        return panel315(member,'⚙️ Autres fonctionnalités',description,[
            row315(btn315(uid,'notifications','Notifications','🔔'),menuButton315('tcg:guide:'+uid+':1','Guide','📘',ButtonStyle.Secondary)),
            row315(btn315(uid,'credits','Crédits','📜',ButtonStyle.Secondary)),nav]);
    }
    case 'credits':return buildCreditsPayload(uid,true);
    case 'notifications':return buildNotificationCenter315(member,u,'home');
    case 'notifboosters':return buildNotifMenuPayload(member,u,true);
    case 'wishnotifs':return buildNotificationCenter315(member,u,'wishlist');
    case 'collections':case 'collection':{
        const def=page==='collection'?P315.COLLECTIONS.find(d=>d.id===arg):null;
        const file=await collectionCanvas315(u,def);
        const embed=new EmbedBuilder().setColor(0xD4AF37).setImage('attachment://'+file.name).setFooter({text:'Utilise le menu contextuel ci-dessous pour afficher la collection que tu souhaites consulter.'});
        return {embeds:[embed],files:[file],components:[collectionSelect315(uid,def?.id||'',context),row315(btn315(uid,(def?'collections':'binderback')+(context?':'+context:''),'Retour','↩️',ButtonStyle.Secondary),...(def?[btn315(uid,'binderback'+(context?':'+context:''),'Classeur','📖',ButtonStyle.Secondary)]:[]),buildAccueilButton(uid),buildCloseButton(uid))]};
    }
    case 'quest':case 'daily':case 'weekly':case 'community':{
        const week=getCurrentQuestWeekInfoParis();
        const quests=P315.ensureQuests(u,uid,parisDateKey(),week.weekKey),q=getOrEnsureCommunityQuest(),f=p.fidelity;
        if(P315.expirePause(f))tcgBridge.demanderSauvegarde();
        const daily=quests.daily.items.filter(t=>t.claimed).length,weekly=quests.weekly.items.filter(t=>t.claimed).length;
        const bar=(current,total,length=12)=>'\x60'+buildProgressBar(current,total,length)+'\x60  **'+current+'/'+total+'**';
        const streak=f.day+' jour'+(f.day===1?'':'s');
        const status=f.pauseUntil?'⚠️ Série interrompue — restauration possible':f.last===parisDateKey()?'✅ Récompense du jour obtenue':'🎁 Récompense du jour disponible';
        const format=(kind)=>quests[kind].items.map(t=>menuSection315((t.claimed?'✅':'📜')+' '+t.label,bar(t.progress,t.target),'**+'+t.reward+' pts** '+(t.claimed?'· Récompense obtenue':'· À gagner'))).join(MENU315_SEPARATOR);
        let description,title='📜 Quêtes RegaDex';
        if(page==='daily'){
            title='📅 Quêtes quotidiennes';
            description='Trois objectifs personnels à terminer avant minuit pour obtenir automatiquement tes récompenses.\n'+bar(daily,3)+MENU315_SEPARATOR+format('daily');
        }else if(page==='weekly'){
            title='🗓️ Quêtes hebdomadaires';
            description='Progresse à ton rythme dans tes trois objectifs de la semaine. Renouvellement <t:'+week.nextResetTs+':R>.\n'+bar(weekly,3)+MENU315_SEPARATOR+format('weekly');
        }else if(page==='community'){
            title='🌍 Quête communautaire';
            description=menuSections315('Un objectif commun à tous les collectionneur.euses ! Participe à sa réalisation pour obtenir ta part des récompenses.',[
                menuSection315('🎯 Objectif de la semaine',q.label,bar(q.progress,q.target,16)),
                menuSection315('🎁 Récompenses','**'+COMMUNITY_QUEST_POINTS+' points RegaDex**, **'+COMMUNITY_QUEST_GEMS+' gemmes** et jusqu’à **2 boosters communautaires**.',q.completed?'✅ Quête terminée':'-# Renouvellement <t:'+week.nextResetTs+':R>')
            ]);
        }else{
            description=menuSections315('De nouveaux objectifs et des récompenses t’attendent chaque jour ! Choisis une catégorie pour consulter ta progression.',[
                menuSection315('📅 Quêtes quotidiennes','Trois objectifs personnels à réaliser avant minuit pour gagner des points RegaDex.',bar(daily,3)),
                menuSection315('🗓️ Quêtes hebdomadaires','Trois objectifs sur la semaine, renouvelés chaque lundi à 8h, avec des récompenses plus importantes.',bar(weekly,3)),
                menuSection315('🌍 Quête communautaire','Un objectif à réaliser ensemble pour gagner des points et des boosters communautaires.',q.label+'\n'+bar(q.progress,q.target)+(q.completed?'  ✅':'')),
                menuSection315('🔥 Fidélité quotidienne','Ouvre un booster chaque jour pour entretenir ta série et débloquer des récompenses de plus en plus intéressantes.','**'+streak+' de fidélité**\n-# '+status)
            ]);
        }
        const questButton=(key,label,emoji)=>btn315(uid,key,label,emoji,page===key?ButtonStyle.Secondary:key==='fidelity'?ButtonStyle.Success:ButtonStyle.Primary,page===key);
        return panel315(member,title,description,menuRows315(uid,[
            questButton('daily','Quotidiennes','📅'),
            questButton('weekly','Hebdomadaires','🗓️'),
            questButton('community','Communautaire','🌍'),
            questButton('fidelity','Fidélité','🔥')
        ],page==='quest'?'hub':'quest'));
    }
    case 'fidelity':{
        if(P315.expirePause(p.fidelity)&&!previewUser)tcgBridge.demanderSauvegarde();
        const c=fidelityCanvas315(u,arg),embed=new EmbedBuilder().setColor(0xD4AF37).setImage('attachment://'+c.file.name).setFooter({text:'Ouvre un booster chaque jour · Heure de Paris'});
        const rows=[row315(btn315(uid,'fidelity-'+(c.page-1),'Précédent','⬅️',ButtonStyle.Secondary,c.page<=1),btn315(uid,'fidelity-'+(c.page+1),'Suivant','➡️',ButtonStyle.Secondary,c.page>=c.max))];
        if(p.fidelity.pauseUntil){embed.setDescription('⚠️ Série interrompue. Restauration possible avant <t:'+Math.floor(p.fidelity.pauseUntil/1000)+':R>.');rows.push(row315(btn315(uid,'restore','Restaurer (20 💎)','💎',ButtonStyle.Success,u.gems<20),btn315(uid,'restart','Repartir au jour 1','🔄',ButtonStyle.Danger)));}
        rows.push(nav315(uid,'quest'));return {embeds:[embed],files:[c.file],components:rows};
    }
    case 'wrapped':{
        if(!previewUser&&!wrappedAvailable315())return panel315(member,'⭐ RegaDex Wrapped','Disponible du 1er au 7 du mois.',[nav]);
        return buildWrappedPayload315(member,uid,u,arg,Boolean(previewUser),context==='seen');
    }
    default:return buildHubPayload(member,u);
    }
}
async function handle315Interaction(interaction,parts){
    const uid=parts[2];if(interaction.guildId!==GUILD_ID||!canControlTcgOwner(interaction.user.id,uid)||!hasTcgRole(interaction.member)&&interaction.user.id!==EPSYS_ID){await interaction.reply({content:'Ce menu ne t’est pas accessible.',flags:64});return true;}
    const member=buildTcgMemberProxy(interaction.member,uid),u=getOrCreateTcgUser(uid),p=P315.ensure(u);
    let page=parts[3],arg='',context=parts[4]||'';
    if(page==='selectcollection'&&interaction.isStringSelectMenu()){page='collection';arg=interaction.values[0];}
    else if(page==='notifselect'&&interaction.isStringSelectMenu()){
        if(!['boosters','wishlist'].includes(interaction.values[0])){await interaction.reply({content:'Catégorie invalide.',flags:64});return true;}
        page=interaction.values[0]==='boosters'?'notifboosters':'wishnotifs';
    }else if(!interaction.isButton())return false;
    if(isSandboxId(uid)&&['notifboosters','wishnotifs','togglemarket','toggledups'].includes(page)){await interaction.reply({content:'Les notifications sont désactivées en mode test.',flags:64});return true;}
    await interaction.deferUpdate();
    if(page.startsWith('fidelity-')){arg=page.slice(9);page='fidelity';}
    if(page.startsWith('wrapped-')){arg=page.slice(8);page='wrapped';}
    if(page==='togglemarket'||page==='toggledups'){const key=page==='togglemarket'?'marketNotifications':'duplicateNotifications';p[key]=p[key]===false;tcgBridge.demanderSauvegarde();page='wishnotifs';}
    if(page==='restore'||page==='restart'){
        const error=P315.resolvePause(u,parisDateKey(),Date.now(),page==='restore');
        tcgBridge.demanderSauvegarde();
        if(error)await interaction.followUp({content:error,flags:64});
        page='fidelity';
    }
    if(page==='binderback'){
        const prior=parseBinderContext315(context);
        const ownerId=prior?.ownerId||uid;
        const sandbox=isSandboxId(ownerId)&&interaction.user.id===EPSYS_ID;
        if(!isSandboxId(ownerId)||sandbox){
            const owner=ownerId===uid?member:await interaction.guild.members.fetch(ownerId).catch(()=>null);
            const options=prior?.options||{fromHub:true};
            if(owner&&(!options.setNumber||isSetAccessible(options.setNumber,sandbox))){
                await interaction.editReply({content:null,attachments:[],...await buildBinderReplyPayload(owner,uid,options)});return true;
            }
        }
        page='binder';
    }
    if(page!=='wrapped'&&(!['collections','collection'].includes(page)||!parseBinderContext315(context)))context='';
    const updated = await interaction.editReply({content:null,attachments:[],...await build315Page(member,uid,page,arg,context)});
    if (page === 'economy') rememberMarketPrivateWriter(updated, interaction);
    return true;
}
async function buildWishlistDuplicateNotification315(c,name,copies,opener){
    const commandName=String(name||opener?.user?.username||opener?.username||'?').replace(/[`\r\n]/g,' ').trim();
    const embed=new EmbedBuilder().setColor(0xe91e63).setTitle("Un doublon d'une carte de ta Wishlist a été tirée !")
        .setDescription('**'+name+'** vient de tirer un doublon de **'+c.name+'** ('+c.id+').\nPropose-lui un échange dans le salon TCG : `!trade '+commandName+'`');
    const file=await tcgOptionalCanvas(()=>wishlistDuplicateCanvas315(c,name,copies,opener));if(file)embed.setImage('attachment://'+file.name);
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Aller au salon TCG').setEmoji('📍').setStyle(ButtonStyle.Link).setURL('https://discord.com/channels/'+GUILD_ID+'/'+TCG_CHANNEL_ID));
    return {embeds:[embed],files:file?[file]:[],components:[row],allowedMentions:{parse:[]}};
}

async function notifyWishlistDuplicates315(client,openerId,cards,name){
    if(!client||!cards.length)return;
    const openerGuild=client.guilds.cache.get(GUILD_ID);
    let opener=openerGuild?.members.cache.get(openerId)||client.users.cache.get(openerId)||null;
    let openerResolved=false;
    for(const [uid,u] of Object.entries(getStoreData().users||{})){
        if(uid===openerId||isSandboxId(uid)||!(u.wishlist||[]).length)continue;
        const p=P315.ensure(u),wish=P315.syncWishlist(u);
        if(p.duplicateNotifications===false)continue;
        if(!cards.some(c=>wish[c.id]&&!wish[c.id].duplicateNotified))continue;
        const guild=client.guilds.cache.get(GUILD_ID),recipient=guild&&(guild.members.cache.get(uid)||await guild.members.fetch(uid).catch(()=>null));
        if(!recipient||!hasTcgRole(recipient))continue;
        for(const c of cards){
            const state=P315.syncWishlist(u)[c.id];if(!state||state.duplicateNotified||p.duplicateNotifications===false)continue;
            state.duplicateNotified=true;tcgBridge.demanderSauvegarde();
            if(!openerResolved){
                openerResolved=true;
                opener=openerGuild?.members.cache.get(openerId)||(openerGuild?await openerGuild.members.fetch(openerId).catch(()=>null):null)||opener||await client.users.fetch(openerId).catch(()=>null);
            }
            try{const user=recipient.user,copies=getOrCreateTcgUser(openerId).cards[c.id]||0;await user.send(await buildWishlistDuplicateNotification315(c,name,copies,opener));}catch(err){console.warn('[RegaDex] Notification Wishlist doublon non délivrée :',err?.code||err.message);}
        }
    }
}
async function wishlistMarketCanvas315(card,quote){
    const W=1100,H=590,canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    const gold='#FFD700',softGold='#F5D98E',cx=755;
    const nameBoxY=144,nameBoxH=112,stockBoxY=445,stockBoxH=95;
    const cardW=280,cardH=392,cardX=124;
    const rarity=RARITY_META[card.rarity]||RARITY_META.Commune;
    const cardY=Math.round((nameBoxY+stockBoxY+stockBoxH-cardH)/2);
    // Fond violet profond, halos localisés et vignette.
    const bg=ctx.createLinearGradient(0,0,W,H);
    bg.addColorStop(0,'#100D1C');bg.addColorStop(.52,'#211335');bg.addColorStop(1,'#100B1D');
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    const halo=(x,y,r,color)=>{
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');
        ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    };
    halo(cardX+cardW/2,cardY+cardH/2,320,'rgba(127,53,206,.26)');
    halo(745,335,295,'rgba(101,38,172,.23)');
    const vignette=ctx.createRadialGradient(W/2,H/2,120,W/2,H/2,640);
    vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(1,'rgba(0,0,0,.62)');
    ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    // Particules déterministes, derrière le contenu.
    for(let i=0;i<78;i++){
        const x=38+((i*137+59)%1024),y=112+((i*83+29)%430);
        ctx.fillStyle=i%4===0?'rgba(255,213,122,.42)':'rgba(190,141,255,.21)';
        ctx.beginPath();ctx.arc(x,y,i%6===0?1.7:.75,0,Math.PI*2);ctx.fill();
    }
    const star=(x,y,r,color=TCG_CANVAS_TEXT_GOLD)=>{
        ctx.save();ctx.fillStyle=color;ctx.shadowColor=TCG_CANVAS_GOLD_GLOW;ctx.shadowBlur=TCG_CANVAS_GOLD_BLUR;
        ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x+2,y-2,x+r,y);
        ctx.quadraticCurveTo(x+2,y+2,x,y+r);ctx.quadraticCurveTo(x-2,y+2,x-r,y);
        ctx.quadraticCurveTo(x-2,y-2,x,y-r);ctx.closePath();ctx.fill();ctx.restore();
    };
    const separator=(x,y,w)=>{
        const g=ctx.createLinearGradient(x-w/2,y,x+w/2,y);
        g.addColorStop(0,'rgba(245,217,142,0)');g.addColorStop(.5,'rgba(245,217,142,.83)');g.addColorStop(1,'rgba(245,217,142,0)');
        ctx.strokeStyle=g;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x-w/2,y);ctx.lineTo(x+w/2,y);ctx.stroke();star(x,y,6);
    };
    // Double contour lumineux, or uni (pas de texture métallique).
    ctx.save();ctx.strokeStyle=gold;ctx.lineWidth=2.7;
    ctx.shadowColor='rgba(255,190,67,.78)';ctx.shadowBlur=17;
    drawRoundRect(ctx,16,16,W-32,H-32,26);ctx.stroke();ctx.restore();
    ctx.strokeStyle='rgba(245,217,142,.35)';ctx.lineWidth=1;
    drawRoundRect(ctx,23,23,W-46,H-46,21);ctx.stroke();
    star(W/2,16,10);star(W/2,H-16,9);
    // Titre : même couleur et esprit que les God Packs.
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.save();ctx.font='bold 34px "LemonMilk", "Sans"';ctx.fillStyle=gold;
    ctx.shadowColor='rgba(255,196,45,.85)';ctx.shadowBlur=18;
    tcgCanvasFillText(ctx,'Carte de ta wishlist au marché !',W/2,61,W-100);ctx.restore();
    ctx.font='21px "LemonMilk", "Sans"';ctx.fillStyle='#E8DDF5';ctx.fillText('Set '+card.setNumber,W/2,105);
    const sideLine=(x1,x2)=>{
        ctx.strokeStyle='rgba(245,217,142,.48)';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(x1,105);ctx.lineTo(x2,105);ctx.stroke();
    };
    sideLine(365,496);sideLine(604,735);
    // Cadre arrondi à 25 px, sans cercles ni socle décoratif.
    ctx.save();ctx.fillStyle='#110C1C';ctx.shadowColor=rarity.glow;ctx.shadowBlur=23;
    drawRoundRect(ctx,cardX-8,cardY-8,cardW+16,cardH+16,25);ctx.fill();ctx.restore();
    const proxy=await loadMarketCardProxy(card,cardW,cardH,false);
    const original=proxy?.img?null:await loadImage(card.filePath).catch(()=>null);
    // Masquer uniquement les coins de l'image pour éviter qu'ils dépassent du cadre.
    ctx.save();drawRoundRect(ctx,cardX,cardY,cardW,cardH,17);ctx.clip();
    if(proxy?.img)ctx.drawImage(proxy.img,cardX-proxy.pad,cardY-proxy.pad);
    else drawMissingMarketCard(ctx,cardX,cardY,cardW,cardH,card);
    ctx.restore();
    ctx.save();ctx.strokeStyle=rarity.hex;ctx.lineWidth=2.5;ctx.shadowColor=rarity.glow;ctx.shadowBlur=18;
    drawRoundRect(ctx,cardX-8,cardY-8,cardW+16,cardH+16,25);ctx.stroke();ctx.restore();
    // Cartouche agrandi en hauteur, nom et numéro officiel de carte (X-Y).
    ctx.fillStyle='rgba(16,11,28,.76)';drawRoundRect(ctx,475,nameBoxY,560,nameBoxH,16);ctx.fill();
    ctx.strokeStyle='rgba(245,217,142,.46)';ctx.lineWidth=1.5;
    drawRoundRect(ctx,475,nameBoxY,560,nameBoxH,16);ctx.stroke();
    star(475,nameBoxY+nameBoxH/2,6);star(1035,nameBoxY+nameBoxH/2,6);
    ctx.font='bold 39px "LemonMilk", "Sans"';ctx.fillStyle='#FFF6E7';ctx.fillText(card.name,cx,nameBoxY+36,518);
    ctx.font='bold 23px "LemonMilk", "Sans"';ctx.fillStyle='#DCCEEF';ctx.fillText(String(card.id),cx,nameBoxY+81,518);
    // Prix réel et ancien prix du marché, jamais le prix de base du catalogue.
    const oldPrice=quote.discounted?getMarketEntry(card).price:quote.price;
    const onSale=quote.discounted&&oldPrice>quote.price;
    if(onSale){
        const oldText=String(oldPrice);
        ctx.font='bold 25px "LemonMilk", "Sans"';ctx.fillStyle='#F396A4';
        const oldWidth=ctx.measureText(oldText).width;
        ctx.fillText(oldText,cx-44,286);
        ctx.strokeStyle='#FF6479';ctx.lineWidth=2.5;
        ctx.beginPath();ctx.moveTo(cx-44-oldWidth/2-3,286);ctx.lineTo(cx-44+oldWidth/2+3,286);ctx.stroke();
        const discountText='−'+Math.round((1-quote.price/oldPrice)*100)+' %';
        ctx.font='bold 18px "LemonMilk", "Sans"';ctx.fillStyle='rgba(114,39,65,.72)';
        drawRoundRect(ctx,cx+3,269,92,34,10);ctx.fill();
        ctx.fillStyle='#FFC2CC';ctx.fillText(discountText,cx+49,286);
    }
    const priceY=onSale?365:345,priceText=String(quote.price);
    ctx.font='bold 90px "LemonMilk", "Sans"';
    const priceWidth=ctx.measureText(priceText).width,gemSize=30,gap=20;
    const priceX=cx-(priceWidth+gap+gemSize*2)/2;
    halo(cx,priceY,126,'rgba(113,64,185,.11)');
    ctx.save();ctx.textAlign='left';ctx.fillStyle='#E9F5FF';
    ctx.shadowColor='rgba(115,192,255,.78)';ctx.shadowBlur=15;
    ctx.fillText(priceText,priceX,priceY);ctx.restore();
    ctx.save();ctx.shadowColor='rgba(83,184,255,.87)';ctx.shadowBlur=15;
    const gemX=priceX+priceWidth+gap+gemSize;
    drawMarketDiamond(ctx,gemX,priceY,gemSize,'#53b8ff');ctx.restore();
    // Facettes discrètes, sur la même forme que l'icône du marché.
    ctx.save();ctx.strokeStyle='rgba(235,249,255,.75)';ctx.lineWidth=1.2;
    ctx.beginPath();ctx.moveTo(gemX-gemSize*.82,priceY-gemSize*.12);
    ctx.lineTo(gemX+gemSize*.82,priceY-gemSize*.12);
    ctx.moveTo(gemX,priceY-gemSize);ctx.lineTo(gemX-gemSize*.34,priceY-gemSize*.12);
    ctx.lineTo(gemX,priceY+gemSize);ctx.lineTo(gemX+gemSize*.34,priceY-gemSize*.12);
    ctx.lineTo(gemX,priceY-gemSize);ctx.stroke();ctx.restore();
    star(gemX+gemSize-3,priceY-gemSize+1,5,'#D6F1FF');
    separator(cx,428,460);
    // Stock lisible, accompagné d'une jauge proportionnelle.
    const stock=Math.max(0,Math.min(MARKET_STOCK_LIMIT,Number(quote.entry.stock)||0));
    ctx.fillStyle='rgba(16,11,28,.73)';drawRoundRect(ctx,cx-145,stockBoxY,290,stockBoxH,14);ctx.fill();
    ctx.strokeStyle='rgba(245,217,142,.38)';ctx.lineWidth=1.2;
    drawRoundRect(ctx,cx-145,stockBoxY,290,stockBoxH,14);ctx.stroke();
    ctx.font='bold 26px "LemonMilk", "Sans"';ctx.fillStyle='#F0E7FA';ctx.fillText('Stock '+stock+'/'+MARKET_STOCK_LIMIT,cx,stockBoxY+30);
    const barX=cx-110,barY=stockBoxY+61,barW=220,barH=9;
    ctx.fillStyle='rgba(255,255,255,.12)';drawRoundRect(ctx,barX,barY,barW,barH,4);ctx.fill();
    if(stock>0){
        ctx.fillStyle=stock<=2?'#FF8799':'#A6E5BC';
        drawRoundRect(ctx,barX,barY,barW*stock/MARKET_STOCK_LIMIT,barH,4);ctx.fill();
    }
    return finishCanvas315(canvas,'wishlist-market315.png');
}
async function buildWishlistMarketNotification315(card,quote){
    const file=await wishlistMarketCanvas315(card,quote);
    const embed=new EmbedBuilder().setColor(0xe91e63).setImage('attachment://'+file.name).setFooter({text:'Dans le salon TCG, utilise !market pour acheter la carte.'});
    const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Aller au salon TCG').setEmoji('📍').setStyle(ButtonStyle.Link).setURL('https://discord.com/channels/'+GUILD_ID+'/'+TCG_CHANNEL_ID));
    return {embeds:[embed],files:[file],components:[row]};
}
let verifier315EnCours=false;
async function verifierRegaDex315(client){
    pruneTcgRuntimeSessions315();
    if(verifier315EnCours||!client||!cardCatalog.length)return;
    verifier315EnCours=true;
    try{
        const data=getStoreData(),date=parisDateKey(),month=date.slice(0,7);
        try { prepareActiveMarketProxies(); } catch(error) { console.warn('[RegaDex] Préparation marché :',error); }
        // Relevé quotidien mis à jour si les prix évoluent, sauvegardé avec le marché.
        try { recordMarketPriceHistory(date); }
        catch (error) { console.error('[RegaDex] Historique des prix du marché :', error); }
        if(wrappedAvailable315()&&data.wrapped315Announced!==month){
            const channel=client.channels.cache.get(TCG_CHANNEL_ID)||await client.channels.fetch(TCG_CHANNEL_ID).catch(()=>null);
            if(channel){await channel.send({content:'<@&'+TCG_ROLE_ID+'> ⭐ **TON REGADEX WRAPPED EST DISPONIBLE !**\nDécouvre ton bilan du mois précédent avec \u0060!wrapped\u0060 ou le bouton ⭐ du hub. Disponible jusqu’au 7 inclus !',allowedMentions:{parse:[],roles:[TCG_ROLE_ID]}});data.wrapped315Announced=month;tcgBridge.demanderSauvegarde();}
        }
        const listed=new Set([...getShowcaseCards(),...getPublicSets().flatMap(set=>marketCards(set.number,'Toutes',true))].map(c=>c.id));
        for(const [uid,u] of Object.entries(data.users||{})){
            if(isSandboxId(uid)||!(u.wishlist||[]).length)continue;
            const p=P315.ensure(u),wish=P315.syncWishlist(u);
            for(const [id,state] of Object.entries(wish)){
                const card=getCardByIdAny(id),quote=card&&listed.has(id)?quoteMarketCard(card):null;
                const available=Boolean(quote&&quote.entry.stock>0);
                if(!available){if(state.marketActive){state.marketActive=false;tcgBridge.demanderSauvegarde();}continue;}
                if(state.marketActive||p.marketNotifications===false)continue;
                const guild=client.guilds.cache.get(GUILD_ID),recipient=guild&&(guild.members.cache.get(uid)||await guild.members.fetch(uid).catch(()=>null));
                if(!recipient||!hasTcgRole(recipient))continue;
                state.marketActive=true;tcgBridge.demanderSauvegarde();
                try{const user=recipient.user;await user.send(await buildWishlistMarketNotification315(card,quote));}catch(err){console.warn('[RegaDex] Notification marché non délivrée :',err?.code||err.message);}
            }
        }
    }finally{verifier315EnCours=false;}
}

function buildHubComponentsOld(userId, u) {
    const totalAvail = getTotalAvailableBoosters(u);
    const data = getStoreData();
    const hasNotif = Boolean(data.notifs?.[userId]);

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:open:${userId}:1`)
            .setLabel(`Ouvrir (${totalAvail})`)
            .setEmoji('🎁')
            .setStyle(ButtonStyle.Success)
            .setDisabled(totalAvail <= 0)
    );
    if ((u.inventory?.fiveCardBooster || 0) > 0) {
        row1.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:open5:${userId}:1`)
                .setLabel(`Ouvrir 5 cartes (${u.inventory.fiveCardBooster})`)
                .setEmoji('🎴')
                .setStyle(ButtonStyle.Success)
        );
    }
    row1.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:binder:open:${userId}:${userId}:1`)
            .setLabel('Classeur')
            .setEmoji('📖')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:profile:${userId}:1:0`)
            .setLabel('Mon profil')
            .setEmoji('👤')
            .setStyle(ButtonStyle.Secondary)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:store:open:${userId}:1`)
            .setLabel('Store')
            .setEmoji('🛒')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:claim:open:${userId}:1`)
            .setLabel('Inventaire')
            .setEmoji('🎒')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:top:total:${userId}:1`)
            .setLabel('Top')
            .setEmoji('🏆')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:marketview:${userId}:0:Toutes`)
            .setLabel('Marché')
            .setEmoji('💎')
            .setStyle(ButtonStyle.Primary)
    );

    const row3 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:notif:menu:${userId}:1`)
            .setLabel(hasNotif ? 'Notifications ✓' : 'Notifications')
            .setEmoji('🔔')
            .setStyle(hasNotif ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:guide:${userId}:1`)
            .setLabel('Guide')
            .setEmoji('📘')
            .setStyle(ButtonStyle.Secondary),
        buildCloseButton(userId)
    );

    return [row1, row2, row3];
}

function buildProfilePayload(member, u, fromHub = false, showRarities = false) {
    const setNumber = isSandboxId(member.id) ? tcgxBinderSetNumber : DEFAULT_SET_NUMBER;
    const setCfg = getSetConfig(setNumber);
    const setCatalog = getSetCatalog(setNumber, isSandboxId(member.id));
    const comp = getUserCompletionStats(u, setNumber, isSandboxId(member.id));
    const pct = comp.totalSet > 0 ? Math.round((comp.uniqueCount / comp.totalSet) * 100) : 0;
    const msgCur = u.msgProgress || 0;
    const vocCur = u.vocalMinutes || 0;

    let rarestCard = null;
    for (const c of setCatalog) {
        if ((u.cards?.[c.id] || 0) <= 0) continue;
        if (!rarestCard) {
            rarestCard = c;
            continue;
        }
        const ra = RARITY_ORDER[rarestCard.rarity] ?? 0;
        const rb = RARITY_ORDER[c.rarity] ?? 0;
        if (rb > ra || (rb === ra && c.isHolo && !rarestCard.isHolo)) {
            rarestCard = c;
        }
    }

    const rarestMeta = rarestCard ? (RARITY_META[rarestCard.rarity] || RARITY_META['Commune']) : null;
    const rarestLine = rarestCard
        ? `${rarestMeta.emoji} \`${rarestCard.id}\` **${rarestCard.name}** (*${rarestCard.rarity}*${rarestCard.isHolo ? ' • Holo' : ''})`
        : '*Aucune carte obtenue pour le moment*';

    const favCard = u.favoriteCardId && (u.cards?.[u.favoriteCardId] || 0) > 0
        ? getCardByIdAny(u.favoriteCardId)
        : null;

    const unlockedSet = Array.isArray(u.completionMilestones?.[String(setNumber)]) ? u.completionMilestones[String(setNumber)] : [];
    const milestoneTags = COMPLETION_MILESTONES.map(m =>
        `${unlockedSet.includes(m.pct) ? '✅' : '⬜'} ${m.pct}%`
    ).join(' • ');

    const masteredKeys = Object.keys(u.masteredSets || {}).sort((a, b) => Number(a) - Number(b));
    const masterRanksLine = masteredKeys.length > 0
        ? masteredKeys.map(k => `🏆 **Maître du ${getSetConfig(Number(k)).name}**`).join(' • ')
        : '*Aucun rang de Maître pour le moment*';
    const godBoostLine = (u.activeBonuses?.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil)
        ? `\n• 🌟 **Taux God Pack ×10 :** actif jusqu'au premier God Pack, au plus tard le <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:F>`
        : '';

    const wishlistIds = getSanitizedWishlist(u);
    const wishlistSummary = wishlistIds.length > 0
        ? wishlistIds.map(id => {
            const c = cardById.get(id);
            const owned = (u.cards?.[id] || 0) > 0;
            return owned && c ? `\`${id}\` ${c.name}` : `\`${id}\` *(🔒)*`;
        }).join(', ')
        : '*Vide (`!tcgwishlist` pour ajouter jusqu\'à 5 cartes)*';

    let rarityBlock = '';
    if (showRarities) {
        const visibleRarities = RARITY_LIST.filter(r => r !== 'Secrète' || setCatalog.some(c => c.rarity === 'Secrète'));
        const rarityLines = visibleRarities.map(r => {
            const meta = RARITY_META[r] || RARITY_META['Commune'];
            let totalInRarity = 0;
            let uniqueOwned = 0;
            let copiesOwned = 0;
            for (const c of setCatalog) {
                if (c.rarity !== r) continue;
                totalInRarity++;
                const q = u.cards?.[c.id] || 0;
                if (q > 0) {
                    uniqueOwned++;
                    copiesOwned += q;
                }
            }
            return `${meta.emoji} **${r} :** **${copiesOwned}** carte${copiesOwned > 1 ? 's' : ''} *(\`${uniqueOwned}/${totalInRarity}\` uniques)*`;
        });
        rarityBlock = `\n────────────────────────────────────────\n### 💎 Cartes par rareté\n${rarityLines.join('\n')}`;
    }

    const embed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setAuthor({
            name: `Profil RegaDex • ${member.displayName}`,
            iconURL: member.displayAvatarURL({ dynamic: true })
        })
        .setTitle(`👤 Mon profil & Statistiques ${setCfg.name}`)
        .setDescription(
            `### 🎯 Progression Points RegaDex *(Solde : **${u.points} pts**)*\n` +
            `• 💬 **Messages :** \`${buildProgressBar(msgCur, MESSAGES_PER_POINT, 10)}\` **${msgCur}/${MESSAGES_PER_POINT}** *(+1 pt à 10)*\n` +
            `• 🎙️ **Vocal :** \`${buildProgressBar(vocCur, VOCAL_MINUTES_PER_POINT, 10)}\` **${vocCur}/${VOCAL_MINUTES_PER_POINT} min** *(+1 pt / 10 min, ≥ 3 membres, hors AFK)*\n` +
            `-# 💡 Autres gains : Roulette **+2 pts** • Booster ouvert **+8 pts** • Échange **+5 pts** *(1×/fil, 3×/jour)* • Les doublons se recyclent contre des gemmes.\n` +
            `────────────────────────────────────────\n` +
            `### 📊 Statistiques de collection\n` +
            `• 🎁 **Boosters ouverts :** **${u.stats?.boostersOpened || 0}**\n` +
            `• 🃏 **Cartes obtenues :** **${comp.totalCopies}** au total *(\`${comp.uniqueCount}/${comp.totalSet}\` uniques — **${pct}%**)*\n` +
            `• 🏆 **Paliers ${setCfg.shortName} :** ${milestoneTags}\n` +
            `• 👑 **Rang(s) de Maître :** ${masterRanksLine}${godBoostLine}\n` +
            `• 🔁 **Doublons obtenus :** **${u.stats?.duplicatesObtained || 0}**\n` +
            `• 🔄 **Échanges effectués :** **${u.stats?.tradesCompleted || 0}**\n` +
            `• 💎 **Carte la plus rare :** ${rarestLine}\n` +
            `• ⭐ **Carte Flex :** ${favCard ? `\`${favCard.id}\` **${favCard.name}**` : '*Aucune*'}\n` +
            `• ❤️ **Wishlist (${wishlistIds.length}/${MAX_WISHLIST}) :** ${wishlistSummary}` +
            rarityBlock
        )
        .setFooter({ text: `RegaDex TCG • ${setCfg.name}` });

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:profile:${member.id}:${fromHub ? '1' : '0'}:${showRarities ? '0' : '1'}`)
            .setLabel(showRarities ? 'Nb cartes par rareté : ON' : 'Nb cartes par rareté : OFF')
            .setEmoji('💎')
            .setStyle(showRarities ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:wish:open:${member.id}:${fromHub ? '1' : '0'}:1`)
            .setLabel(`Wishlist (${wishlistIds.length}/${MAX_WISHLIST})`)
            .setEmoji('❤️')
            .setStyle(ButtonStyle.Secondary),
    );
    return { embeds: [embed], components: [row,nav315(member.id,fromHub?'profile':'hub')] };
}

const WISH_FILTER_ORDER = ['missing', 'dups', 'all', 'owned'];
const WISH_FILTER_LABELS = {
    missing: 'Manquantes',
    dups: 'Dispo en doublon',
    all: 'Toutes les cartes',
    owned: 'Possédées'
};

function buildWishlistPayload(ownerMember, viewerId, fromHub = false, fromProfile = false, statusNote = null, options = {}) {
    const ownerId = ownerMember.id;
    const ownerU = getOrCreateTcgUser(ownerId);
    const viewerU = getOrCreateTcgUser(viewerId);
    const canEdit = canControlTcgOwner(viewerId, ownerId);
    const wishlistIds = getSanitizedWishlist(ownerU);
    ownerU.wishlist = wishlistIds; P315.syncWishlist(ownerU);

    const hubFlag = fromHub ? '1' : '0';
    const profFlag = fromProfile ? '1' : '0';
    const addFilter = WISH_FILTER_ORDER.includes(options.addFilter) ? options.addFilter : 'missing';

    const lines = wishlistIds.length === 0
        ? ['*Aucune carte dans cette Wishlist pour le moment.*']
        : wishlistIds.map((id, idx) => {
            const c = cardById.get(id);
            const ownerQty = ownerU.cards?.[id] || 0;
            const ownedTag = ownerQty > 0 ? ` *(déjà obtenue ×${ownerQty})*` : '';
            if (c) {
                const meta = RARITY_META[c.rarity] || RARITY_META['Commune'];
                return `**${idx + 1}.** ${meta.emoji} \`${c.id}\` **${c.name}** *(${c.rarity})*${ownedTag}`;
            }
            return `**${idx + 1}.** \`${id}\` *(Carte indisponible dans le catalogue)*${ownedTag}`;
        });

    const embed = new EmbedBuilder()
        .setColor(0xe91e63)
        .setAuthor({
            name: `Wishlist RegaDex • ${ownerMember.displayName || ownerMember.username || 'Membre'}`,
            iconURL: serverAvatarURL(ownerMember,{ dynamic: true }) || undefined
        })
        .setTitle(`❤️ Wishlist RegaDex (${wishlistIds.length}/${MAX_WISHLIST})`)
        .setDescription(
            (statusNote ? `${statusNote}\n\n` : '') +
            lines.join('\n') +
            `\n\n-# 💡 Les cartes de ta Wishlist apparaissent tout en haut avec un ❤️ quand un membre te propose un \`!trade\`.`
        )
        .setFooter({ text: `Maximum ${MAX_WISHLIST} cartes • !wishlist [n° ou nom]` });

    const components = [];

    if (canEdit) {
        if (wishlistIds.length > 0) {
            const remMenu = new StringSelectMenuBuilder()
                .setCustomId(`tcg:wish:remsel:${ownerId}:${hubFlag}:${profFlag}`)
                .setPlaceholder('💔 Retirer une carte de ta Wishlist...')
                .addOptions(wishlistIds.map(id => {
                    const c = cardById.get(id);
                    return {
                        label: c ? `${id} • ${c.name}`.slice(0, 100) : `${id} • Carte indisponible`,
                        description: c ? `${c.rarity} • Retirer de la Wishlist` : 'Retirer de la Wishlist',
                        value: id
                    };
                }));
            components.push(new ActionRowBuilder().addComponents(remMenu));
        }

        if (wishlistIds.length < MAX_WISHLIST) {
            const wishSet = new Set(wishlistIds);
            const dupsCache = new Map();
            const getDupsCount = (cid) => {
                if (!dupsCache.has(cid)) dupsCache.set(cid, getCardDuplicateOwners(cid, ownerId).length);
                return dupsCache.get(cid);
            };

            const pool = getSetCatalog().filter(c => {
                if (wishSet.has(c.id)) return false;
                const qty = ownerU.cards?.[c.id] || 0;
                if (addFilter === 'missing') return qty <= 0;
                if (addFilter === 'dups') return qty <= 0 && getDupsCount(c.id) > 0;
                if (addFilter === 'owned') return qty > 0;
                return true;
            });

            if (pool.length > 0) {
                const perPage = pool.length > 25 ? 23 : 25;
                const totalPages = Math.max(1, Math.ceil(pool.length / perPage));
                const safePage = Math.max(0, Math.min(options.addPage || 0, totalPages - 1));
                const slice = pool.slice(safePage * perPage, (safePage + 1) * perPage);
                const opts = [];

                if (totalPages > 1 && safePage > 0) {
                    opts.push({
                        label: `⬅️ Page précédente (${safePage}/${totalPages})`,
                        description: 'Voir les cartes précédentes',
                        value: `__page:${safePage - 1}`
                    });
                }

                for (const c of slice) {
                    const meta = RARITY_META[c.rarity] || RARITY_META['Commune'];
                    const viewerOwns = (viewerU.cards?.[c.id] || 0) > 0;
                    const dupsCount = getDupsCount(c.id);
                    const dupsTxt = dupsCount > 0 ? `👥 ${dupsCount} en doublon` : 'Aucun doublon dispo';
                    opts.push({
                        label: `${viewerOwns ? '' : '🔒 '}${c.id} • ${c.name}`.slice(0, 100),
                        description: viewerOwns
                            ? `${meta.emoji} ${c.rarity} • ×${viewerU.cards[c.id]} • ${dupsTxt}`.slice(0, 100)
                            : `${meta.emoji} ${c.rarity} • Non possédée • ${dupsTxt}`.slice(0, 100),
                        value: c.id
                    });
                }

                if (totalPages > 1 && safePage < totalPages - 1) {
                    opts.push({
                        label: `➡️ Page suivante (${safePage + 2}/${totalPages})`,
                        description: 'Voir la suite des cartes',
                        value: `__page:${safePage + 1}`
                    });
                }

                const addMenu = new StringSelectMenuBuilder()
                    .setCustomId(`tcg:wish:addsel:${ownerId}:${hubFlag}:${profFlag}:${addFilter}`)
                    .setPlaceholder(`➕ Ajouter (${WISH_FILTER_LABELS[addFilter]} • ${safePage + 1}/${totalPages})...`)
                    .addOptions(opts);
                components.push(new ActionRowBuilder().addComponents(addMenu));
            }
        }

        const nextFilter = WISH_FILTER_ORDER[(WISH_FILTER_ORDER.indexOf(addFilter) + 1) % WISH_FILTER_ORDER.length];
        const rowActions = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:wish:add:${ownerId}:${hubFlag}:${profFlag}`)
                .setLabel('Chercher (nom/n°)')
                .setEmoji('🔎')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(wishlistIds.length >= MAX_WISHLIST),
            new ButtonBuilder()
                .setCustomId(`tcg:wish:filter:${nextFilter}:${ownerId}:${hubFlag}:${profFlag}`)
                .setLabel(`Filtre : ${WISH_FILTER_LABELS[addFilter]}`)
                .setEmoji('🎯')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(wishlistIds.length >= MAX_WISHLIST),
            new ButtonBuilder()
                .setCustomId(`tcg:wish:dups:${ownerId}`)
                .setLabel('Trouver les doublons')
                .setEmoji('👥')
                .setStyle(ButtonStyle.Success)
                .setDisabled(wishlistIds.length === 0),
            new ButtonBuilder()
                .setCustomId(`tcg:wish:clear:${ownerId}:${hubFlag}:${profFlag}`)
                .setLabel('Vider')
                .setEmoji('🧹')
                .setStyle(ButtonStyle.Danger)
                .setDisabled(wishlistIds.length === 0)
        );
        components.push(rowActions);

        const rowNav = new ActionRowBuilder();
        if (fromProfile) {
            rowNav.addComponents(
                new ButtonBuilder()
                     .setCustomId(fromHub?'tcg:v315:'+ownerId+':profile':`tcg:profile:${ownerId}:${hubFlag}:0`)
                    .setLabel('Retour Profil')
                    .setEmoji('👤')
                    .setStyle(ButtonStyle.Secondary)
            );
        }
        rowNav.addComponents(buildAccueilButton(viewerId), buildCloseButton(viewerId));
        components.push(rowNav);
    } else {
        components.push(new ActionRowBuilder().addComponents(buildAccueilButton(viewerId), buildCloseButton(viewerId)));
    }

    return { embeds: [embed], components };
}

function buildHelpPayload(userId) {
    const embed = new EmbedBuilder()
        .setColor(0xF1C40F)
        .setTitle('📖 Commandes utiles — RegaDex TCG')
        .setDescription(
            `Voici toutes les commandes disponibles pour naviguer rapidement dans le **RegaDex** :\n` +
            `────────────────────────────────────────\n` +
            `### 🃏 Menu & Infos\n` +
            `• \`!tcg\` • \`!regadex\` • \`!rgdx\` — Ouvrir le **Tableau de bord**\n` +
            `• \`!tcg profil\` — Ton profil RegaDex, quêtes de points & stats\n` +
            `• \`!tcg help\` • \`!tcghelp\` *(ou avec \`regadex\`/\`rgdx\`)* — Afficher ce mémo\n` +
            `• \`!tcg guide\` — Règles détaillées & taux de tirage\n` +
            `• \`!tcg credits\` — Crédits & remerciements\n\n` +
            `### 🎁 Boosters & Alertes\n` +
            `• \`!open\` • \`!booster\` • \`!tcggo\` • \`!tcgbooster\` — Ouvrir un booster ou voir ton timer\n` +
            `• \`!tcgnotif\` — Configurer tes notifications de booster *(choix permanent, ici ou en MP)*\n\n` +
            `### 📚 Collection, Wishlist & Classement\n` +
            `• \`!classeur\` *(\`@membre\` pour demander l'accès à un autre)*\n` +
            `• \`!carte [n° ou nom]\` — Inspecter une carte & voir **qui l'a en doublon**\n` +
            `• \`!wishlist\` *(\`!tcgwishlist\`)* — Gérer tes **${MAX_WISHLIST} cartes recherchées**\n` +
            `• \`!tcgtop\` — Classement du serveur\n\n` +
            `### 🛒 Boutique, Échanges & Flex\n` +
            `• \`!tcgstore\` — Dépenser tes points RegaDex\n` +
            `• \`!tcg quest\` — Quêtes et fidélité\n` +
            `• \`!tcg collection\` — Collections thématiques\n` +
            `• \`!wrapped\` — Bilan mensuel (du 1er au 7)\n` +
            `• \`!tcgclaim\` — Inventaire, achats & boosters hebdomadaires *(vendredi 8h)*\n` +
            `• \`!trade [@membre]\` — Lancer un échange *(tous types d'échanges autorisés)*\n` +
            `• \`!flex\` *(\`!tcgflex\`)* — Montrer ta carte préférée *(<#${TCG_CHANNEL_ID}> & <#${SHITPOST_CHANNEL_ID}>)* • \`!flex @membre\`\n` +
            `• \`!flexmodify [N°Set]-[N°Carte]\` pour la changer\n` +
            `────────────────────────────────────────\n` +
            `💡 *Les slash commands \`/regadex\` fonctionnent aussi, et toutes les commandes \`!tcg\` / \`!regadex\` / \`!rgdx\` marchent avec ou sans espace !*`
        )
        .setFooter({ text: `RegaDex ${SET1_NAME} • Cacabot` });

    const row = new ActionRowBuilder().addComponents(
        buildAccueilButton(userId),
        new ButtonBuilder()
            .setCustomId(`tcg:guide:${userId}:1`)
            .setLabel('Guide complet')
            .setEmoji('📘')
            .setStyle(ButtonStyle.Secondary),
        buildCloseButton(userId)
    );

    return { embeds: [embed], components: [row] };
}

function buildGuidePayload(userId, fromHub = true, chapter = 'home') {
    const chapters = {
        home: {
            title: '📘 Guide du RegaDex',
            description:
                `Bienvenue dans le guide du **RegaDex** !\n\n` +
                `Collectionne les **109 cartes** du **${SET1_NAME}**, ` +
                `ouvre des boosters, gagne des points et échange avec les autres membres.\n\n` +
                `📚 **Choisis un chapitre dans le menu ci-dessous** pour découvrir les règles et fonctionnalités du TCG.\n\n` +
                `💡 *Tu peux changer de chapitre à tout moment sans quitter ce message.*`
        },

        boosters: {
            title: '🎁 Boosters & Notifications',
            description:
                `### 🎁 Boosters gratuits\n` +
                `• **1 booster toutes les 6 heures**, avec une capacité initiale de **2 boosters gratuits** en réserve.\n` +
                `• 📦 **Extension de réserve I :** ${STORE_PRICES.freeReserve1} points pour passer définitivement à **3 boosters gratuits**.\n` +
                `• 📦 **Extension de réserve II :** ${STORE_PRICES.freeReserve2} points pour passer définitivement à **4 boosters gratuits**.\n` +
                `• Ces améliorations sont permanentes, communes à tous les Sets et ne modifient pas la fréquence de recharge.\n` +
                `• **Vendredi à 8h :** un booster hebdomadaire offert, avec un stock limité à **2**.\n` +
                `• **Quêtes communautaires :** chaque lundi à 8h, un objectif collectif est lancé. Les membres ayant participé en ouvrant un booster peuvent gagner **2 boosters communautaires et 50 points** si l'objectif est atteint.\n\n` +
                `### 🃏 Ouverture\n` +
                `• Un booster classique contient **3 cartes différentes**.\n` +
                `• Les cartes sont révélées de la plus commune à la plus rare.\n` +
                `• **God Pack :** **0,1 %** de chance de base, ou **1 %** avec le bonus ×10 actif (5 jours maximum, jusqu'au premier God Pack obtenu).\n\n` +
                `### ✨ Pity\n` +
                `Si ton booster contient **uniquement des Communes**, une garantie Rare s'active pour le prochain booster.\n` +
                `Si une punition empêche d'obtenir une Rare, la garantie reste en attente jusqu'à ce qu'une Rare soit obtenue.\n\n` +
                `### 🔔 Notifications\n` +
                `Avec \`!tcgnotif\`, choisis d'être prévenu.e à chaque recharge ou lorsque ta réserve atteint sa **capacité maximale (2/2, 3/3 ou 4/4)**.\n` +
                `Tes préférences sont conservées et modifiables à tout moment.`
        },

        rarities: {
            title: '✨ Raretés & Cartes spéciales',
            description:
                `### 🎲 Probabilités de tirage\n` +
                `⚪ **Commune :** \`52,79 %\`\n` +
                `🔵 **Rare :** \`30,96 %\`\n` +
                `🟣 **Épique :** \`10 %\`\n` +
                `🟡 **Légendaire :** \`5,5 %\`\n` +
                `🌈 **Full Art :** \`0,6 %\`\n` +
                `🕳️ **Négative :** \`0,15 %\`\n\n` +
                `### 🌟 Cartes spéciales\n` +
                `• **Holographiques :** certaines cartes possèdent une version Holo avec son propre numéro, deux fois plus rare que la version originale.\n` +
                `• **Négatives :** **13 cartes secrètes**, numérotées de \`1-Ø1\` à \`1-Ø13\`.\n` +
                `• **Full Art :** des cartes particulièrement rares à collectionner.\n\n` +
                `💡 *Les probabilités affichées sont les taux de base, avant application des bonus et garanties.*`
        },

        points: {
            title: '🪙 Points & Boutique',
            description:
                `### 💰 Gagner des points\n` +
                `• **10 messages :** +1 point\n` +
                `• **10 minutes en vocal** (3 membres minimum, hors AFK) : +1 point\n` +
                `• **1 roulette :** +2 points, hors gains supplémentaires\n` +
                `• **1 booster ouvert :** +8 points\n` +
                `• **Doublons :** recyclables contre des gemmes via le classeur ou la commande **!recycle**.\n` +
                `• **1 échange terminé :** +5 points par fil (3 récompenses par jour maximum)\n` +
                `• **Victoire Motus, Rébus ou !play :** +10 points\n\n` +
                `### 🏆 Complétion du Set\n` +
                `• **25 %, 50 % et 75 % :** +25, +50 et +75 points\n` +
                `• **100 % :** +150 points et **2 boosters de Maître**\n\n` +
                `### 📜 Nouvelles récompenses\n• Quêtes personnelles automatiques : trois quotidiennes et trois hebdomadaires.\n• Fidélité : un booster par jour, 5 à 20 pts par jour et 150 pts tous les 15 jours (750 pts sur 30 jours), 1 booster tous les 5 jours (3 au lieu de 1 tous les 30 jours) et une Secrète tous les 365 jours.\n• Restauration d’une série interrompue : 20 gemmes sous 7 jours.\n• Collections thématiques : nouvelles acquisitions uniquement, variantes acceptées.\n\n` +
                `### 🛒 Boutique RegaDex\n` +
                `🎯 **Focus RegaDex (2 charges) :** ${STORE_PRICES.focus} pts\n` +
                `• Choisis une catégorie avant chaque booster : Items, Personnages ou Références.\n` +
                `• Catégorie choisie : **100 % des tirages ordinaires** ; autres catégories : **20 %** chacune.\n` +
                `• Avec Focus : **1,5 % Full Art** et **0,4 % Négative**.\n` +
                `• Les doublons restent possibles et aucune nouvelle carte n'est garantie.\n\n` +
                `🎁 **Booster classique (3 cartes) :** ${STORE_PRICES.booster} pts\n` +
                `🎴 **Booster 5 cartes :** ${STORE_PRICES.fiveCardBooster} pts\n` +
                `🍀 **Booster Chanceux :** ${STORE_PRICES.luckyBooster} pts\n` +
                `✨ **Transformation Holo :** ${STORE_PRICES.holoTransform} pts\n` +
                `🕳️ **Transformation Négative :** ${STORE_PRICES.negativeTransform} pts\n` +
                `⚡ **Demi-cooldown :** ${STORE_PRICES.halfCooldown} pts\n` +
                `-# Avant une ouverture compatible, Cacabot te propose automatiquement d'utiliser ou de conserver ton demi-cooldown grâce aux boutons **Activer** et **Garder**.\n` +
                `-# Une seule charge est consommée par recharge. Si tu possèdes aussi un Focus, son choix est proposé en premier.\n` +
                `🔄 **Seconde Chance :** ${STORE_PRICES.secondChance} pts\n` +
                `🌟 **God Pack ×10 (5 jours max.) :** ${STORE_PRICES.godPackBoost} pts\n-# Prend fin dès l'obtention d'un God Pack.\n\n` +
                `### 📦 Améliorations permanentes\n` +
                `📦 **Extension de réserve I (2 → 3) :** ${STORE_PRICES.freeReserve1} pts\n` +
                `📦 **Extension de réserve II (3 → 4) :** ${STORE_PRICES.freeReserve2} pts\n` +
                `-# Augmente uniquement la capacité de stockage des boosters gratuits générés toutes les 6 heures.\n\n` +
                `💡 **Seconde Chance :** permet de remplacer une Commune de ton prochain booster par un nouveau tirage normal.\n` +
                `Les objets achetés sont accessibles dans ton **inventaire** via \`!tcgclaim\`. Les extensions de réserve s'appliquent immédiatement et définitivement après confirmation de l'achat.`
        },

        binder: {
            title: '📖 Classeur & Wishlist',
            description:
                `### 📚 Ton classeur\n` +
                `Retrouve toutes tes cartes avec \`!classeur\`.\n\n` +
                `• Filtre par **catégorie** et par **rareté**.\n` +
                `• Affiche toutes les cartes, uniquement celles possédées ou tes doublons.\n` +
                `• Choisis l'affichage **4, 18, 36 ou All**.\n` +
                `• Change le thème entre **Clair (W)** et **Nuit (B)**.\n\n` +
                `### 👀 Collections des autres\n` +
                `Tu peux consulter librement les classeurs des autres membres, sans autorisation préalable.\n\n` +
                `### 💜 Wishlist\n` +
                `• Ajoute jusqu'à **${MAX_WISHLIST} cartes recherchées** avec \`!wishlist\`.\n` +
                `• Tes cartes recherchées sont mises en avant lors des échanges.\n\n` +
                `### 🔍 Inspection des cartes\n` +
                `Avec \`!carte [numéro ou nom]\`, consulte une carte et découvre **qui la possède en doublon**.\n\n` +
                `💡 *Utilise aussi \`!flex\` pour montrer ta carte préférée !*`
        },

        trades: {
            title: '🔄 Échanges entre membres',
            description:
                `### 🤝 Lancer un échange\n` +
                `Utilise \`!trade @membre\` ou le menu contextuel Discord sur un membre.\n` +
                `La personne invitée peut **accepter ou refuser**.\n` +
                `Le fil d'échange peut être public ou silencieux.\n\n` +
                `### 🃏 Proposer des cartes & des points\n` +
                `• Chaque participant peut proposer jusqu'à **8 cartes** et/ou des **points RegaDex**.\n` +
                `• Les dons *(de cartes ou de points)*, dernières copies et échanges déséquilibrés sont autorisés.\n` +
                `• Un indicateur montre les cartes manquantes pour terminer le Set.\n\n` +
                `### 🔒 Validation\n` +
                `• Les deux participants doivent **verrouiller leur offre**.\n` +
                `• Toute modification déverrouille automatiquement les deux offres.\n` +
                `• Un échange déséquilibré ou incluant des points demande une **double confirmation**.\n\n` +
                `### ✅ Fin de l'échange\n` +
                `• Les cartes et points sont transférés et un récapitulatif visuel est publié.\n` +
                `• Le bonus de **+5 points RegaDex** est attribué dès le premier échange *(1× par fil ; non accordé au bénéficiaire d'un transfert de points)*.\n` +
                `• Après chaque échange, les participants peuvent décider de continuer ou de fermer le fil.\n` +
                `• Un fil inactif pendant **24 heures** se ferme automatiquement.`
        },

        commands: {
            title: '⌨️ Commandes utiles',
            description:
                `### 🏠 Navigation\n` +
                `• \`!tcg\` — Tableau de bord\n` +
                `• \`!tcg profil\` — Profil et statistiques\n` +
                `• \`!tcg guide\` — Ce guide\n` +
                `• \`!tcg credits\` — Crédits\n\n` +
                `### 🎁 Boosters\n` +
                `• \`!open\` — Ouvrir un booster\n` +
                `• \`!tcgnotif\` — Notifications\n` +
                `• \`!tcgclaim\` — Inventaire\n` +
                `• \`!tcgstore\` — Boutique\n\n` +
                `### 📚 Collection\n` +
                `• \`!classeur\` — Collection\n` +
                `• \`!carte [numéro ou nom]\` — Inspecter une carte\n` +
                `• \`!wishlist\` — Cartes recherchées\n` +
                `• \`!tcgtop\` — Classement\n\n` +
                `### 🔄 Interactions\n` +
                `• \`!trade @membre\` — Échanger\n` +
                `• \`!flex\` — Montrer sa carte préférée\n` +
                `• \`!flexmodify [Set]-[Carte]\` — Modifier sa carte favorite\n\n` +
                `💡 *Les alias \`!regadex\` et \`!rgdx\` sont également disponibles.*`
        }
    };

    const selected = chapters[chapter] || chapters.home;

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle(selected.title)
        .setDescription(selected.description)
        .setFooter({
            text: `RegaDex • ${SET1_NAME} • Guide interactif`
        });

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:guidechapter:${userId}:${fromHub ? 1 : 0}`)
        .setPlaceholder('📚 Sélectionner un chapitre...')
        .addOptions([
            {
                label: 'Accueil du guide',
                value: 'home',
                emoji: '🏠',
                description: 'Présentation du RegaDex',
                default: chapter === 'home'
            },
            {
                label: 'Boosters & Notifications',
                value: 'boosters',
                emoji: '🎁',
                description: 'Recharges, God Packs, Pity et alertes',
                default: chapter === 'boosters'
            },
            {
                label: 'Raretés & Cartes spéciales',
                value: 'rarities',
                emoji: '✨',
                description: 'Taux de tirage, Holos et Négatives',
                default: chapter === 'rarities'
            },
            {
                label: 'Points & Boutique',
                value: 'points',
                emoji: '🪙',
                description: 'Gains, prix et bonus',
                default: chapter === 'points'
            },
            {
                label: 'Classeur & Wishlist',
                value: 'binder',
                emoji: '📖',
                description: 'Collection, filtres et doublons',
                default: chapter === 'binder'
            },
            {
                label: 'Échanges',
                value: 'trades',
                emoji: '🔄',
                description: 'Proposer et valider un échange',
                default: chapter === 'trades'
            },
            {
                label: 'Commandes utiles',
                value: 'commands',
                emoji: '⌨️',
                description: 'Toutes les commandes principales',
                default: chapter === 'commands'
            }
        ]);

    const components = [
        new ActionRowBuilder().addComponents(menu),
        new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:guidehome:${userId}:${fromHub ? 1 : 0}`)
                .setLabel('Accueil du guide')
                .setEmoji('📘')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(chapter === 'home'),
            new ButtonBuilder()
                .setCustomId(`tcg:help:${userId}:1`)
                .setLabel('Commandes')
                .setEmoji('📖')
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId(`tcg:credits:${userId}:${fromHub?'1':'0'}:guide`)
                .setLabel('Crédits')
                .setEmoji('📜')
                .setStyle(ButtonStyle.Secondary)
        ),nav315(userId,fromHub?'more':'hub')
    ];
    return { embeds: [embed], components };
}

function buildHubPayload(member, u) {
    const embed = buildHubEmbed(member, u);
    const components = buildHubComponents(member.id, u);
    const files = [];
    const setNumber = DEFAULT_SET_NUMBER;
    const bannerPath = setAssets[setNumber]?.eventBanner || assetPaths.eventBanner;
    const bannerName = setNumber === 2 ? 'event_banner_set2.png' : 'event_banner_set1.png';
    if (bannerPath && fs.existsSync(bannerPath)) {
        files.push(new AttachmentBuilder(bannerPath, { name: bannerName }));
        embed.setImage(`attachment://${bannerName}`);
    }
    return { embeds: [embed], components, files };
}

function buildCreditsPayload(userId, fromHub = true, parent = 'more') {
    const embed = new EmbedBuilder()
        .setColor(0xE67E22)
        .setTitle('📜 Crédits & Remerciements — RegaDex TCG')
        .setDescription(
            `────────────────────────────────────────\n` +
            `Merci à <@704593833421438996> d'héberger Cacabot, ce qui me permet de créer ce genre de jeux pour vous;\n` +
            `Merci aussi à <@1070742213635625050> de m'avoir donné quelques inspirations pour créer les cartes;\n` +
            `Merci infiniment à ma femme <@738191002187202630> qui m'a aidée et soutenue tout du long ❤️;\n` +
            `Sans oublier <@390562565417336834>, la bêta-testeuse officielle du TCG, qui est toujours présente pour m'aider à vous offrir la meilleure qualité visuelle possible.\n\n` +
            `Et surtout, merci à toutes les personnes qui ouvrent des boosters, complètent leur classeur et font vivre le **RegaDex** sur **Regaïa** ! 💜\n` +
            `Chaque carte du ${SET1_NAME} a été imaginée et montée avec soin pour la communauté.\n\n` +
            `— ***Epsys***\n` +
            `────────────────────────────────────────`
        )
        .addFields(
            {
                name: '🎨 Sites & Ressources utilisés pour les assets',
                value:
                    `• **[TextureLabs](${CREDITS_LINKS.texturelabs})** — Textures et effets graphiques\n` +
                    `• **[VectorStock](${CREDITS_LINKS.vectorstock})** — Éléments vectoriels\n` +
                    `• **[Magnific](${CREDITS_LINKS.magnific})** — FX haute définition\n` +
                    `• **[PNGimg](${CREDITS_LINKS.pngimg})** — Ressources PNG détourées\n` +
                    `• **[MetalForge](${CREDITS_LINKS.metalforge})** — Effets et textures métalliques\n` +
                    `────────────────────────────────────────`,
                inline: false
            },
            {
                name: '⚠️ Note de prévention — Utilisation d\'IA',
                value:
                    `De l'intelligence artificielle a pu être utilisée sur certaines cartes **purement** à des fins d'**upscaling** *(amélioration de la résolution et de la netteté)*, ou pour de légères retouches visuelles sur certains détails *(comme la **67 Full Art** et la **Maid Dress Légendaire**)*.\n` +
                    `**Aucune carte** n'a été **imaginée** ou **générée à 100 %** par intelligence artificielle.\n` +
                    `────────────────────────────────────────`,
                inline: false
            }
        )
        .setFooter({ text: 'RegaDex • Créé par Epsys, pour Regaïa' });

    const components = [parent==='guide'?row315(menuButton315('tcg:guide:'+userId+':'+(fromHub?'1':'0'),'Retour guide','↩️',ButtonStyle.Secondary),buildAccueilButton(userId),buildCloseButton(userId)):nav315(userId,fromHub?'more':'hub')];
    return { embeds: [embed], components };
}

async function boosterSetChoiceCanvas315(sets){
    // Bandeau compact et transparent : les visuels restent en bas de l'embed
    // et les deux boosters gardent une taille lisible sur Discord mobile.
    const width = 760;
    const height = 390;
    const previewHeight = 322;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const loadedSets = [];
    for (const setCfg of sets) {
        const imagePath = setAssets[setCfg.number]?.boosterPng;
        if (!imagePath || !fs.existsSync(imagePath)) continue;
        loadedSets.push({ setCfg, image: await loadImage(imagePath) });
    }
    loadedSets.sort((a,b)=>a.setCfg.number-b.setCfg.number);
    const previewWidth=250;
    const pair=loadedSets.length===2;
    const step=pair?Math.max(70,Math.min(...loadedSets.map(({image})=>Math.min(previewWidth,previewHeight*image.width/image.height)))*.76):0;
    for (let index = 0; index < loadedSets.length; index++) {
        const { setCfg, image } = loadedSets[index];
        const scale = Math.min(previewWidth / image.width, previewHeight / image.height);
        const drawWidth = image.width * scale;
        const drawHeight = image.height * scale;
        const centerX=width/2+(pair?(index===0?-step/2:step/2):0),centerY=height/2+(pair?(index===0?-9:9):0);
        const x=centerX-drawWidth/2,y=centerY-drawHeight/2;

        const glow = ctx.createRadialGradient(
            x + drawWidth / 2, y + drawHeight / 2, drawWidth * 0.12,
            x + drawWidth / 2, y + drawHeight / 2, Math.max(drawWidth, drawHeight) * 0.68
        );
        glow.addColorStop(0, setCfg.number === 1 ? 'rgba(63, 139, 255, 0.14)' : 'rgba(178, 91, 255, 0.16)');
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 24, y - 18, drawWidth + 48, drawHeight + 36);
        ctx.save();
        ctx.shadowColor = setCfg.number === 1 ? 'rgba(72, 152, 255, 0.32)' : 'rgba(188, 105, 255, 0.32)';
        ctx.shadowBlur = 18;
        ctx.translate(centerX,centerY);ctx.rotate(pair?(index===0?-.13:.12):0);
        ctx.drawImage(image,-drawWidth/2,-drawHeight/2,drawWidth,drawHeight);
        ctx.restore();
    }
    return finishCanvas315(canvas,'choix_boosters.png');
}

async function buildSetSelectionPayload(member, boosterType = 'normal', previewUser = null) {
    const sets = getPlayableSets(isSandboxId(member.id));
    const u = previewUser || getOrCreateTcgUser(member.id);
    const totalAvailable = getTotalAvailableBoosters(u);
    const fiveCardCount = u.inventory?.fiveCardBooster || 0;
    const nextTs = getNextBoosterTimestamp(u);
    const maxFree = getMaxFreeBoosters(u);
    const hasNotif = Boolean(getStoreData().notifs?.[member.id]);

    const selectionCanvas=await boosterSetChoiceCanvas315(sets);
    const isTest = isSandboxId(member.id);
    const stockBreakdown = [
        u.freeBoosters > 0 ? `Gratuits **${u.freeBoosters}/${maxFree}**` : null,
        u.inventory?.weeklyBooster > 0 ? `Hebdos **${u.inventory.weeklyBooster}**` : null,
        u.inventory?.communityBooster > 0 ? `Communautaires **${u.inventory.communityBooster}**` : null,
        u.inventory?.festiveBooster > 0 ? `Festifs **${u.inventory.festiveBooster}**` : null,
        u.inventory?.masterBooster > 0 ? `de Maître **${u.inventory.masterBooster}**` : null,
        u.inventory?.booster > 0 ? `Bonus / achetés **${u.inventory.booster}**` : null
    ].filter(Boolean).join(' · ');
    const embed = new EmbedBuilder()
        .setColor(0x2c3e50)
        .setAuthor({ name: `Boosters de ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
        .setTitle(boosterType === 'five' ? '🎴 Choisis ton booster 5 cartes' : '🃏 Choisis ton booster')
        .setDescription(isTest
            ? 'Sélectionne un set pour ton tirage de test.'
            : 'Sélectionne le set que tu veux ouvrir.')
        .addFields(
            {
                name: '🎁 Disponibles maintenant',
                value: `Boosters classiques : **${totalAvailable}**\nBoosters 5 cartes : **${fiveCardCount}**${stockBreakdown ? `\n${stockBreakdown}` : ''}`,
                inline: true
            },
            {
                name: '⏱️ Prochaine recharge gratuite',
                value: nextTs
                    ? `<t:${Math.floor(nextTs / 1000)}:R>\nRéserve : **${u.freeBoosters}/${maxFree}**`
                    : `✅ Réserve pleine\n**${u.freeBoosters}/${maxFree}** boosters gratuits`,
                inline: true
            }
        );
    const row = new ActionRowBuilder();
    const canOpenSelectedType = boosterType === 'five' ? fiveCardCount > 0 : totalAvailable > 0;
    for (const setCfg of sets) {
        row.addComponents(new ButtonBuilder()
            .setCustomId(`tcg:setpick:${member.id}:${setCfg.number}:${boosterType}`)
            .setLabel(setCfg.number === 1 ? 'Vestiges Regaïens' : 'Terreurs Obscures')
            .setEmoji(setCfg.number === 1 ? '📺' : '💀')
            .setStyle(setCfg.number === 1 ? ButtonStyle.Primary : ButtonStyle.Danger)
            .setDisabled(!canOpenSelectedType));
    }
    const utilityRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:notif:menu:${member.id}:ephem`)
            .setLabel(hasNotif ? 'Notifications ✓' : 'Notifications')
            .setEmoji('🔔')
            .setStyle(hasNotif ? ButtonStyle.Primary : ButtonStyle.Secondary),
        buildAccueilButton(member.id),
        buildCloseButton(member.id)
    );
    return {
        files: [selectionCanvas],
        // Pas de miniature en haut à droite : les boosters sont le visuel bas de l'embed.
        embeds: [embed.setImage('attachment://choix_boosters.png')],
        components: [row, utilityRow]
    };
}

async function showSetSelectionPublic(interaction, member, boosterType, preserveOriginal = false) {
    const wasEphemeral = interaction.message?.flags?.has?.(MessageFlags.Ephemeral) === true;
    const isOwnNotification = !preserveOriginal && !wasEphemeral &&
        interaction.message?.mentions?.users?.has(member.id) &&
        interaction.message?.components?.some(row=>row.components?.some(c=>c.customId?.startsWith('tcg:open:'+member.id)));
    await interaction.deferUpdate();
    const payload = await buildSetSelectionPayload(member, boosterType);
    if (isOwnNotification) {
        await interaction.editReply({content:null,attachments:[],...payload});
        return;
    }
    const sent = await sendSilent(interaction.channel, payload).catch(() => null);
    if (!sent?.id) {
        const error = '❌ Impossible de publier le choix du Set dans le salon. Aucun booster n’a été consommé.';
        if (wasEphemeral) {
            await interaction.editReply({ content: error, embeds: [], components: [], attachments: [] });
        } else {
            await interaction.followUp({ content: error, flags: MessageFlags.Ephemeral });
        }
        return;
    }
    if (wasEphemeral && !preserveOriginal) await interaction.deleteReply().catch(()=>{});
}

function buildOpenPromptPayload(member, u, fromHub = false) {
    const totalAvail = getTotalAvailableBoosters(u);
    const nextTs = getNextBoosterTimestamp(u);
    const data = getStoreData();
    const hasNotif = Boolean(data.notifs?.[member.id]);
    const hubSuffix = fromHub ? ':1' : '';

    const unactivatedReminders = [];
    if ((u.inventory?.luckyBooster || 0) > 0 && !u.activeBonuses?.luckyBooster) {
        unactivatedReminders.push(`🍀 **Booster Chanceux** (\`${u.inventory.luckyBooster}\` en inventaire)`);
    }
    // Le demi-cooldown est désormais proposé automatiquement avant ouverture.
    if ((u.inventory?.godPackBoost || 0) > 0 && !(u.activeBonuses?.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil)) {
        unactivatedReminders.push(`🌟 **Taux God Pack ×10** (\`${u.inventory.godPackBoost}\` en inventaire)`);
    }
    const reminderBlock = unactivatedReminders.length > 0
        ? `\n\n💡 *Rappel : tu as des bonus non activés dans ton inventaire (\`!regadex claim\`) :*\n${unactivatedReminders.map(r => `• ${r}`).join('\n')}`
        : '';

    const extraSegments = [];
    if ((u.inventory?.weeklyBooster || 0) > 0) extraSegments.push(`📅 **Hebdos (Vendredi) :** \`${u.inventory.weeklyBooster}/${MAX_WEEKLY_BOOSTERS}\``);
    if ((u.inventory?.communityBooster || 0) > 0) extraSegments.push(`🤝 **Communautaires :** \`${u.inventory.communityBooster}/${MAX_COMMUNITY_BOOSTERS}\``);
    if ((u.inventory?.festiveBooster || 0) > 0) extraSegments.push(`🎉 **Festifs :** \`${u.inventory.festiveBooster}/${MAX_FESTIVE_BOOSTERS}\``);
    if ((u.inventory?.masterBooster || 0) > 0) extraSegments.push(`🏆 **De Maître :** \`${u.inventory.masterBooster}\``);
    if ((u.inventory?.booster || 0) > 0) extraSegments.push(`🛒 **Bonus / Achetés :** \`${u.inventory.booster}\``);
    const fiveCardCount = u.inventory?.fiveCardBooster || 0;
    const extraLine = extraSegments.length > 0 ? ` • ${extraSegments.join(' • ')}` : '';
    const fiveLine = fiveCardCount > 0 ? `\n🎴 **Boosters 5 cartes en stock :** \`${fiveCardCount}\`` : '';

    const desc = (totalAvail > 0 || fiveCardCount > 0)
        ? `### Vous avez **${totalAvail + fiveCardCount} booster${(totalAvail + fiveCardCount) > 1 ? 's' : ''} prêt${(totalAvail + fiveCardCount) > 1 ? 's' : ''} à ouvrir** !\nEn ouvrir un maintenant ?\n\n` +
          `🎁 **Gratuits :** \`${u.freeBoosters}/${getMaxFreeBoosters(u)}\`${extraLine}${fiveLine}` +
          (nextTs
              ? `\n⏱️ Prochain booster gratuit <t:${Math.floor(nextTs / 1000)}:R>`
              : `\n✅ Jauge gratuite pleine (\`${u.freeBoosters}/${getMaxFreeBoosters(u)}\`)`) +
          reminderBlock
        : `### Vous n'avez aucun booster disponible pour le moment.\n` +
          `⏱️ Prochain booster gratuit <t:${Math.floor(nextTs / 1000)}:R>\n` +
          `💡 Tu peux aussi acheter un booster à **${STORE_PRICES.booster} pts** dans le Store *(Solde : **${u.points} pts**)*.`;

    const embed = new EmbedBuilder()
        .setColor((totalAvail > 0 || fiveCardCount > 0) ? 0x2ecc71 : 0x95a5a6)
        .setAuthor({ name: `Boosters de ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
        .setTitle(`🃏 Booster ${SET1_NAME} — RegaDex`)
        .setDescription(desc);

    const files = [];
    if (assetPaths.openThumbnail && fs.existsSync(assetPaths.openThumbnail)) {
        files.push(new AttachmentBuilder(assetPaths.openThumbnail, { name: 'open.png' }));
        embed.setThumbnail('attachment://open.png');
    }

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:open:${member.id}${hubSuffix}`)
            .setLabel('Ouvrir un booster')
            .setEmoji('✨')
            .setStyle(ButtonStyle.Success)
            .setDisabled(totalAvail <= 0)
    );
    if (fiveCardCount > 0) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:open5:${member.id}${hubSuffix}`)
                .setLabel(`Ouvrir 5 cartes (${fiveCardCount})`)
                .setEmoji('🎴')
                .setStyle(ButtonStyle.Success)
        );
    }
    row.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:notif:menu:${member.id}:ephem`)
            .setLabel(hasNotif ? 'Notifications ✓' : 'Notifications')
            .setEmoji('🔔')
            .setStyle(hasNotif ? ButtonStyle.Primary : ButtonStyle.Secondary),
        buildAccueilButton(member.id),
        buildCloseButton(member.id)
    );

    return { embeds: [embed], components: [row], files };
}

function notificationSelect315(uid,selected='home'){
    return row315(new StringSelectMenuBuilder().setCustomId('tcg:v315:'+uid+':notifselect').setPlaceholder('Choisir une catégorie de notifications').addOptions([
        {label:'Notifications boosters',value:'boosters',emoji:'🔔',description:'Disponibilité des boosters gratuits',default:selected==='boosters'},
        {label:'Notifications wishlist',value:'wishlist',emoji:'💌',description:'Marché et doublons recherchés',default:selected==='wishlist'}
    ]));
}
function buildNotificationCenter315(member,u,section='home'){
    const uid=member.id,p=P315.ensure(u),notif=getStoreData().notifs?.[uid];
    const select=notificationSelect315(uid,section);
    if(section==='wishlist'){
        const market=p.marketNotifications!==false,dups=p.duplicateNotifications!==false;
        return panel315(member,'💌 Notifications Wishlist',menuSections315('Choisis les alertes que tu souhaites recevoir en message privé.',[
            menuSection315('💎 Marché','Reçois une alerte lorsqu’une carte de ta Wishlist apparaît au marché. Le visuel indique son prix, son stock et sa réduction éventuelle.','**'+(market?'🟢 Activées':'⚪ Désactivées')+'**'),
            menuSection315('🤝 Doublons','Sois prévenu.e lorsqu’un membre tire un doublon d’une carte recherchée. Une seule alerte par carte ajoutée à ta Wishlist.','**'+(dups?'🟢 Activées':'⚪ Désactivées')+'**')
        ]),[select,row315(btn315(uid,'togglemarket','Marché : '+(market?'ON':'OFF'),'💎',market?ButtonStyle.Success:ButtonStyle.Secondary),btn315(uid,'toggledups','Doublons : '+(dups?'ON':'OFF'),'🤝',dups?ButtonStyle.Success:ButtonStyle.Secondary)),nav315(uid,'notifications')]);
    }
    const description=menuSections315('Personnalise les notifications que tu souhaites recevoir. Sélectionne une catégorie pour modifier ses paramètres.',[
        menuSection315('🔔 Notifications boosters','Sois prévenu.e à chaque booster gratuit disponible ou lorsque ta réserve est pleine, dans le salon ou en MP.','-# '+(notif?'🟢 Activées':'⚪ Désactivées')),
        menuSection315('💌 Notifications Wishlist','Sois prévenu.e lorsqu’une carte recherchée devient disponible au marché ou qu’un membre en obtient un doublon.','-# Marché : '+(p.marketNotifications===false?'OFF':'ON')+' • Doublons : '+(p.duplicateNotifications===false?'OFF':'ON'))
    ]);
    return panel315(member,'🔔 Notifications RegaDex',description,[select,nav315(uid,'more')]);
}
function buildNotifMenuPayload(member, u, fromHub = false, statusNote = null, ephemeralMode = false) {
    const nextTs = getNextBoosterTimestamp(u);
    const fullTs = getFullBoosterTimestamp(u);
    const data = getStoreData();
    const currentNotif = data.notifs?.[member.id];
    const freq = (currentNotif?.frequency === 'full' || (!currentNotif && u.notifFreq === 'full')) ? 'full' : 'each';
    const modeTag = fromHub ? ':1' : (ephemeralMode ? ':ephem' : '');

    const maxFree = getMaxFreeBoosters(u);
    const fullStockLabel = `${maxFree}/${maxFree}`;

    let statusText = '🔕 **Notifications actuelles :** Désactivées';
    if (currentNotif) {
        const freqTxt = freq === 'full'
            ? `lorsque la réserve est pleine (${fullStockLabel})`
            : 'à chaque booster gratuit';

        statusText = currentNotif.mode === 'dm'
            ? `📩 **Notifications actuelles :** Actives en **Message Privé** *(${freqTxt})*`
            : `🔔 **Notifications actuelles :** Actives **dans ce salon** *(${freqTxt})*`;
    }

    let timerLine = '';
    if (!nextTs) {
        timerLine = `✅ Ta jauge de boosters gratuits est actuellement pleine (**${u.freeBoosters}/${maxFree}**).\n\n`;
    } else if (freq === 'full') {
        timerLine = `⏱️ Stock plein (**${fullStockLabel}**) prêt **<t:${Math.floor(fullTs / 1000)}:R>**` +
            (nextTs !== fullTs
                ? ` *(prochain booster <t:${Math.floor(nextTs / 1000)}:R>)*`
                : '') + '.\n\n';
    } else {
        timerLine = `⏱️ Prochain booster gratuit prêt **<t:${Math.floor(nextTs / 1000)}:R>**` +
            (fullTs && fullTs !== nextTs
                ? ` *(stock ${fullStockLabel} <t:${Math.floor(fullTs / 1000)}:R>)*`
                : '') + '.\n\n';
    }

    const embed = new EmbedBuilder()
        .setColor(currentNotif ? 0x3498db : 0x95a5a6)
        .setAuthor({ name: `Notifications Booster • ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
        .setTitle('🔔 Notifications de boosters gratuits')
        .setDescription(
            `📦 **Réserve actuelle :** ${u.freeBoosters}/${maxFree}\n\n` +
            timerLine +
            `🎯 **Fréquence :** ${freq === 'full' ? `Réserve pleine *(${fullStockLabel})*` : 'À chaque booster gratuit'}\n` +
            statusText +
            `\n-# 💡 Ce choix reste **sauvegardé définitivement** entre tes ouvertures *(modifiable ou désactivable à tout moment)*.` +
            (statusNote ? `\n\n${statusNote}` : '')
        );

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:notif:freq_each:${member.id}${modeTag}`)
            .setLabel('Me prévenir à chaque booster')
            .setEmoji('🔔')
            .setStyle(freq === 'each' ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:notif:freq_full:${member.id}${modeTag}`)
            .setLabel(`Réserve pleine (${fullStockLabel})`)
            .setEmoji('📦')
            .setStyle(freq === 'full' ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:notif:here:${member.id}${modeTag}`)
            .setLabel('Me prévenir ici')
            .setEmoji('📍')
            .setStyle(currentNotif?.mode === 'channel' ? ButtonStyle.Success : ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:notif:dm:${member.id}${modeTag}`)
            .setLabel('Me prévenir par MP')
            .setEmoji('📩')
            .setStyle(currentNotif?.mode === 'dm' ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:notif:off:${member.id}${modeTag}`)
            .setLabel('Désactiver')
            .setEmoji('🔕')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!currentNotif)
    );

    const rows = [notificationSelect315(member.id,'boosters'),row1,row2,nav315(member.id,'notifications')];

    return { embeds: [embed], components: rows };
}

const DAILY_BOOSTER_PURCHASE_LIMIT = 5;
function isStoreBooster(key) {
    return key === 'booster' || key === 'fiveCardBooster';
}
function getDailyBoosterPurchaseCount(userId) {
    const data = getStoreData();
    const record = data.dailyBoosterPurchases?.[userId];
    return record?.date === parisDateKey() ? Math.max(0, Math.floor(Number(record.count) || 0)) : 0;
}
function recordDailyBoosterPurchase(userId) {
    const data = getStoreData();
    data.dailyBoosterPurchases ??= {};
    data.dailyBoosterPurchases[userId] = { date: parisDateKey(), count: getDailyBoosterPurchaseCount(userId) + 1 };
}
function buildStorePayload(member, u, fromHub = false) {
    const hubSuffix = fromHub ? ':1' : '';
    const purchasedToday = getDailyBoosterPurchaseCount(member.id);
    const remainingToday = Math.max(0, DAILY_BOOSTER_PURCHASE_LIMIT - purchasedToday);
    const boosterStock = `${remainingToday}/${DAILY_BOOSTER_PURCHASE_LIMIT}`;

    const reserveLevel = getFreeReserveLevel(u);
    const reserveMax = reserveLevel >= MAX_FREE_RESERVE_LEVEL;
    const reserveKey = reserveLevel === 0 ? 'freeReserve1' : 'freeReserve2';
    const reservePrice = STORE_PRICES[reserveKey];

    const reserveDescription = reserveMax
        ? `📦 **Extension de réserve — MAX**\n` +
          `-# Ta capacité permanente maximale de **4 boosters gratuits** est atteinte.`
        : `📦 **Extension de réserve ${reserveLevel === 0 ? 'I' : 'II'}** — \`${reservePrice} pts\`\n` +
          `-# Augmente définitivement ta réserve de **${getMaxFreeBoosters(u)} à ${getMaxFreeBoosters(u) + 1} boosters gratuits**.\n` +
          `-# Recharge inchangée : **1 booster toutes les 6h**.`;

    const embed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setAuthor({ name: `RegaDex Store • ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
        .setTitle('🛒 RegaDex Store')
        .setDescription(
            `🪙 **Ton solde :** **${u.points} points RegaDex**\n` +
            `🎁 **Achats de boosters restants aujourd’hui :** \`${boosterStock}\`\n` +
            `-# Maximum 5 achats par jour au total (3 et 5 cartes confondus). Stock personnel commun, renouvelé à minuit (heure de Paris).\n` +
            `────────────────────────────────────────\n` +
            `🎯 **Focus RegaDex (2 charges)** — \`${STORE_PRICES.focus} pts\`\n` +
            `-# Avant chaque booster, choisis librement une catégorie : **Items**, **Personnages** ou **Références**.\n` +
            `-# Catégorie choisie : **60%** • Autres catégories : **20% chacune**.\n` +
            `-# Full Art : **1,5%** • Négative : **0,4%** avec Focus.\n` +
            `-# ⚠️ **Fair-play :** aucune carte nouvelle ou rare n'est garantie. Doublons possibles, pity et God Packs inchangés.\n\n` +
            `🔄 **Seconde Chance** — \`${STORE_PRICES.secondChance} pts\`\n` +
            `-# Active une relance pour ton prochain booster : choisis **une Commune** du récapitulatif et remplace-la par un nouveau tirage normal.\n\n` +
            `⚡ **Diviser le cooldown par 2** — \`${STORE_PRICES.halfCooldown} pts\`\n` +
            `-# Avant chaque ouverture compatible, choisis **Activer** ou **Garder**. Divise par deux le temps de recharge restant de ton prochain booster gratuit.\n` +
            `-# Aucune activation manuelle nécessaire. Tes charges inutilisées restent dans ton inventaire.\n\n` +
            `✨ **Transformer une carte en Holographique** — \`${STORE_PRICES.holoTransform} pts\`\n` +
            `-# Transforme 1 de tes cartes compatibles possédées en sa version **holographique** !\n\n` +
            `🍀 **Prochain booster chanceux** — \`${STORE_PRICES.luckyBooster} pts\`\n` +
            `-# Supprime toutes les cartes **Communes** de ton prochain booster.\n\n` +
            `🎁 **Booster 3 cartes** — \`${STORE_PRICES.booster} pts\` • Stock : \`${boosterStock}\`\n` +
            `-# 3 cartes du Set de ton choix, à sélectionner lors de l'ouverture.\n\n` +
            `🌟 **Taux de God Pack ×10 (5j max.)** — \`${STORE_PRICES.godPackBoost} pts\`\n` +
            `-# Passe tes chances d'obtenir un **God Pack** de **0,1 % à 1 %** pendant **5 jours maximum, ou jusqu'à l'obtention d'un God Pack** *(bonus personnel)*.\n\n` +
            `🎴 **Booster 5 cartes** — \`${STORE_PRICES.fiveCardBooster} pts\` • Stock : \`${boosterStock}\`\n` +
            `-# 5 cartes du Set de ton choix, à sélectionner lors de l'ouverture (sans doublon dans le même pack).\n\n` +
            `🕳️ **Transformer une Full Art en Négative** — \`${STORE_PRICES.negativeTransform} pts\`\n` +
            `-# Transforme 1 de tes cartes **Full Art** possédées en sa version **Négative** !\n\n` +
            reserveDescription
        );

    const storeBtn = (key, label, emoji) => new ButtonBuilder()
        .setCustomId(`tcg:buy:${key}:${member.id}${hubSuffix}`)
        .setLabel(`${label} (${STORE_PRICES[key]} pts)${isStoreBooster(key) ? ` • ${boosterStock}` : ''}`)
        .setEmoji(emoji)
        .setStyle(ButtonStyle.Primary)
        .setDisabled(u.points < STORE_PRICES[key] || (isStoreBooster(key) && getDailyBoosterPurchaseCount(member.id) >= DAILY_BOOSTER_PURCHASE_LIMIT));

    // Ordre croissant de prix : gauche → droite, haut → bas
    const row = new ActionRowBuilder().addComponents(
        storeBtn('focus', 'Focus', '🎯'),
        storeBtn('secondChance', 'Seconde Chance', '🔄'),
        storeBtn('halfCooldown', 'CD /2', '⚡'),
        storeBtn('holoTransform', 'Holo', '✨'),
        storeBtn('luckyBooster', 'Chanceux', '🍀')
    );

    const row2 = new ActionRowBuilder().addComponents(
        storeBtn('booster', 'Booster 3 cartes', '🎁'),
        storeBtn('godPackBoost', 'God Pack ×10', '🌟'),
        storeBtn('fiveCardBooster', 'Booster 5 cartes', '🎴'),
        storeBtn('negativeTransform', 'Full Art → Négative', '🕳️')
    );

    const reserveButton = new ButtonBuilder()
        .setCustomId(`tcg:buy:${reserveKey}:${member.id}${hubSuffix}`)
        .setLabel(
            reserveMax
                ? 'Réserve MAX (4/4)'
                : `Réserve +1 (${reservePrice} pts)`
        )
        .setEmoji('📦')
        .setStyle(reserveMax ? ButtonStyle.Secondary : ButtonStyle.Success)
        .setDisabled(reserveMax || u.points < reservePrice);

    const itemButtons = [
        ...row.components,
        ...row2.components
    ];

    if (!reserveMax && reserveLevel === 0) {
        itemButtons.splice(itemButtons.length - 1, 0, reserveButton);
    } else {
        itemButtons.push(reserveButton);
    }

    const storeButtons = [
        ...itemButtons,
        new ButtonBuilder()
            .setCustomId(`tcg:claim:open:${member.id}:1`)
            .setLabel('Mon Inventaire')
            .setEmoji('🎒')
            .setStyle(ButtonStyle.Secondary)
    ];

    const storeRows = [];

    // Maximum de 4 lignes d'articles.
    // La cinquième est réservée à Accueil / Fermer.
    // Chaque ligne Discord peut contenir jusqu'à 5 boutons.
    const STORE_BUTTONS_PER_ROW = 3;
    const MAX_STORE_ITEM_ROWS = 4;

    for (
        let i = 0;
        i < storeButtons.length;
        i += STORE_BUTTONS_PER_ROW
    ) {
        if (storeRows.length >= MAX_STORE_ITEM_ROWS) {
            throw new Error(
                '[RegaDex] Store : trop de boutons pour les lignes disponibles.'
            );
        }

        storeRows.push(
            new ActionRowBuilder().addComponents(
                ...storeButtons.slice(
                    i,
                    i + STORE_BUTTONS_PER_ROW
                )
            )
        );
    }

    storeRows.push(
        new ActionRowBuilder().addComponents(
            buildAccueilButton(member.id),
            buildCloseButton(member.id)
        )
    );

    return {
        embeds: [embed],
        components: storeRows
    };
}

function buildClaimPayload(member, u, fromHub = false) {
    const inv = u.inventory || {};
    const hubSuffix = fromHub ? ':1' : '';
    const godBoostActive = Boolean(u.activeBonuses?.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil);

    const boosterDetails = [];
    if ((inv.weeklyBooster || 0) > 0) boosterDetails.push(`📅 **Hebdomadaires (Vendredi 8h) :** \`${inv.weeklyBooster}/${MAX_WEEKLY_BOOSTERS}\``);
    if ((inv.communityBooster || 0) > 0) boosterDetails.push(`🤝 **Communautaires :** \`${inv.communityBooster}/${MAX_COMMUNITY_BOOSTERS}\``);
    if ((inv.festiveBooster || 0) > 0) boosterDetails.push(`🎉 **Festifs :** \`${inv.festiveBooster}/${MAX_FESTIVE_BOOSTERS}\``);
    if ((inv.masterBooster || 0) > 0) boosterDetails.push(`🏆 **Boosters de Maître :** \`${inv.masterBooster}\``);
    if ((inv.booster || 0) > 0) boosterDetails.push(`🛒 **Bonus / Achetés :** \`${inv.booster}\``);
    const boosterSubBlock = boosterDetails.length > 0 ? boosterDetails.join('\n') + '\n' : '';

    const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setAuthor({ name: `Inventaire RegaDex • ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
        .setTitle('🎒 Inventaire RegaDex (`!regadex claim`)')
        .setDescription(
            `Voici tes bonus en réserve :\n\n` +
            `🎁 **Boosters prêts à ouvrir :** \`${getTotalAvailableBoosters(u)}\` *(${SET1_NAME})*\n` +
            `🆓 **Boosters gratuits :** \`${u.freeBoosters}/${getMaxFreeBoosters(u)}\`\n` +
            `📦 **Extension de réserve :** \`${getFreeReserveLevel(u)}/${MAX_FREE_RESERVE_LEVEL}\` ${getFreeReserveLevel(u) === MAX_FREE_RESERVE_LEVEL ? '*(Capacité maximale atteinte)*' : '*(Amélioration permanente)*'}\n` +
            boosterSubBlock +
            `🎴 **Boosters 5 cartes :** \`${inv.fiveCardBooster || 0}\`\n` +
            `🎯 **Focus RegaDex :** \`${inv.focus || 0}\` charge(s) disponibles\n` +
            `🍀 **Prochain booster chanceux :** \`${inv.luckyBooster || 0}\` ${u.activeBonuses?.luckyBooster ? '*(Déjà actif sur le prochain booster !)*' : ''}\n` +
            `✨ **Transformation Holographique :** \`${inv.holoTransform || 0}\`\n` +
            `🕳️ **Transformation Full Art → Négative :** \`${inv.negativeTransform || 0}\`\n` +
            `⚡ **Demi-cooldown (3h) :** \`${inv.halfCooldown || 0}\` ${u.activeBonuses?.halfCooldown ? '*(Déjà armé sur le prochain booster compatible !)*' : (inv.halfCooldown || 0) > 0 ? '*(Proposé avant chaque ouverture compatible)*' : ''}\n` +
            `🔄 **Seconde Chance :** \`${inv.secondChance || 0}\` ${u.activeBonuses?.secondChance ? '*(Armée pour le prochain booster)*' : ''}\n` +
            `🌟 **Taux God Pack ×10 (5j max.) :** \`${inv.godPackBoost || 0}\` ${godBoostActive ? `*(Actif : **1 %** jusqu'au premier God Pack, au plus tard le <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:F>)*` : '*(0,1 % → 1 %, jusqu’au premier God Pack ou 5 jours)*'}`
        );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:open:${member.id}${hubSuffix}`)
            .setLabel(`Ouvrir Booster (${getTotalAvailableBoosters(u)})`)
            .setEmoji('🎁')
            .setStyle(ButtonStyle.Success)
            .setDisabled(getTotalAvailableBoosters(u) <= 0),
        new ButtonBuilder()
            .setCustomId(`tcg:open5:${member.id}${hubSuffix}`)
            .setLabel(`Booster 5 cartes (${inv.fiveCardBooster || 0})`)
            .setEmoji('🎴')
            .setStyle(ButtonStyle.Success)
            .setDisabled((inv.fiveCardBooster || 0) <= 0),
        new ButtonBuilder()
            .setCustomId(`tcg:use:luckyBooster:${member.id}${hubSuffix}`)
            .setLabel(`Chanceux (${inv.luckyBooster || 0})`)
            .setEmoji('🍀')
            .setStyle(ButtonStyle.Primary)
            .setDisabled((inv.luckyBooster || 0) <= 0 || Boolean(u.activeBonuses?.luckyBooster)),
        new ButtonBuilder()
            .setCustomId(`tcg:use:halfCooldown:${member.id}${hubSuffix}`)
            .setLabel(`CD /2 (${inv.halfCooldown || 0})`)
            .setEmoji('⚡')
            .setStyle(ButtonStyle.Primary)
            .setDisabled((inv.halfCooldown || 0) <= 0 || Boolean(u.activeBonuses?.halfCooldown)),
        new ButtonBuilder()
            .setCustomId(`tcg:use:godPackBoost:${member.id}${hubSuffix}`)
            .setLabel(`God Pack ×10 (${inv.godPackBoost || 0})`)
            .setEmoji('🌟')
            .setStyle(ButtonStyle.Primary)
            .setDisabled((inv.godPackBoost || 0) <= 0 || godBoostActive)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:use:holoTransform:${member.id}${hubSuffix}`)
            .setLabel(`Holo (${inv.holoTransform || 0})`)
            .setEmoji('✨')
            .setStyle(ButtonStyle.Primary)
            .setDisabled((inv.holoTransform || 0) <= 0),
        new ButtonBuilder()
            .setCustomId(`tcg:use:secondChance:${member.id}${hubSuffix}`)
            .setLabel(`Seconde Chance (${inv.secondChance || 0})`)
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary)
            .setDisabled((inv.secondChance || 0) <= 0 || Boolean(u.activeBonuses?.secondChance)),
        new ButtonBuilder()
            .setCustomId(`tcg:use:negativeTransform:${member.id}${hubSuffix}`)
            .setLabel(`Négative (${inv.negativeTransform || 0})`)
            .setEmoji('🕳️')
            .setStyle(ButtonStyle.Primary)
            .setDisabled((inv.negativeTransform || 0) <= 0),
        new ButtonBuilder()
            .setCustomId(`tcg:store:open:${member.id}:1`)
            .setLabel('RegaDex Store')
            .setEmoji('🛒')
            .setStyle(ButtonStyle.Secondary),
        buildAccueilButton(member.id)
    );
    const row3 = fromHub?row315(return315(member.id,'boosters','Retour boosters'),buildCloseButton(member.id)):row315(buildCloseButton(member.id));

    return { embeds: [embed], components: [row, row2, row3] };
}

function buildTopEmbed(guild, mode='total'){
    const set=mode==='completion2'?2:mode==='completion'||mode==='completion1'?1:null;
    const title=mode==='fidelity'?'Fidélité':set?'Complétion Set '+set:'Total de cartes';
    const entries=Object.entries(getStoreData().users||{}).filter(([uid])=>!isSandboxId(uid)).map(([uid,u])=>{
        const comp=getUserCompletionStats(u,set);
        return {uid,unique:comp.uniqueCount,total:comp.totalCopies,totalSet:comp.totalSet,day:P315.ensure(u).fidelity.day};
    });
    entries.sort((a,b)=>mode==='fidelity'?b.day-a.day:set?b.unique-a.unique||b.total-a.total:b.total-a.total||b.unique-a.unique);
    const top=entries.filter(e=>mode==='fidelity'?e.day>0:e.total>0).slice(0,15);
    const lines=top.map((e,i)=>(['🥇','🥈','🥉'][i]||'**'+(i+1)+'.**')+' **'+(guild?.members?.cache?.get(e.uid)?.displayName||'<@'+e.uid+'>')+'** — '+(mode==='fidelity'?e.day+' jours':set?e.unique+'/'+e.totalSet+' ('+Math.round(e.unique/Math.max(1,e.totalSet)*100)+' %)':e.total+' cartes'));
    return new EmbedBuilder().setColor(0xd4af37).setTitle('🏆 Classement RegaDex — '+title).setDescription(lines.join('\n')||'Aucune donnée pour le moment.');
}


function buildTopComponents(uid,mode='total',fromHub=false){
    const make=(key,label,emoji)=>new ButtonBuilder().setCustomId('tcg:top:'+key+':'+uid+(fromHub?':1':'')).setLabel(label).setEmoji(emoji).setStyle(mode===key?ButtonStyle.Primary:ButtonStyle.Secondary);
    return [row315(make('total','Total de cartes','🃏'),make('completion1','Set 1','🖥️'),make('completion2','Set 2','💀'),make('fidelity','Fidélité','🔥')),nav315(uid,fromHub?'profile':'hub')];
}

// ==========================================
//   OUVERTURE DE BOOSTER (SÉQUENCE 5.5s)
// ==========================================

const BOOSTER_INSPECT_IDLE_MS = 5 * 60 * 1000; // 5 minutes

function clearCard3AutoRecapTimer(session) {
    if (session?.card3AutoRecapTimer) {
        clearTimeout(session.card3AutoRecapTimer);
        session.card3AutoRecapTimer = null;
    }
}

function clearBoosterInspectTimeout(session) {
    if (session?.inspectTimeout) {
        clearTimeout(session.inspectTimeout);
        session.inspectTimeout = null;
    }
}

function scheduleCard3AutoRecap(member, session, client) {
    clearCard3AutoRecapTimer(session);
    const lastIdx = Math.max(0, (session?.cards?.length || 3) - 1);
    if (!session?.message || session.hasReachedRecap || session.step !== lastIdx) return;

    session.card3AutoRecapTimer = setTimeout(async () => {
        session.card3AutoRecapTimer = null;
        if (boosterSessions.get(session.message.id) !== session) return;
        if (session.hasReachedRecap || session.step !== lastIdx) return;
        session.hasReachedRecap = true;
        try {
            const dualPayload = await buildBoosterStepPayload(member, session);
            await session.message.edit({ content: null, ...dualPayload, attachments: [] });
        } catch (err) { if (err?.code !== 10008) console.warn('[TCG] Récapitulatif automatique échoué :', err); }
        await triggerSessionPantheonIfNeeded(client, member, session).catch(() => {});
    }, CARD_3_AUTO_RECAP_MS);
    session.card3AutoRecapTimer.unref?.();
}

function scheduleBoosterInspectTimeout(member, session) {
    clearBoosterInspectTimeout(session);
    if (!session?.message) return;

    session.inspectTimeout = setTimeout(async () => {
        session.inspectTimeout = null;
        if (boosterSessions.get(session.message.id) !== session) return;
        const recapStep = session.cards.length;
        if (session.step >= recapStep) return;
        clearCard3AutoRecapTimer(session);
        session.hasReachedRecap = true;
        session.step = recapStep;
        try {
            const recapPayload = await buildBoosterRecapPayload(member, session);
            await session.message.edit({ content: null, ...recapPayload, attachments: [] });
        } catch (err) { if (err?.code !== 10008) console.warn('[TCG] Récapitulatif après inactivité échoué :', err); }
        await triggerSessionPantheonIfNeeded(tcgBridge.client, member, session).catch(() => {});
    }, BOOSTER_INSPECT_IDLE_MS);
    session.inspectTimeout.unref?.();
}

async function disableBoosterOpenButtonOnMessage(message) {
    if (!message || !Array.isArray(message.components) || message.components.length === 0) return;
    let modified = false;
    const updatedRows = message.components.map(row => {
        const newRow = new ActionRowBuilder();
        for (const comp of row.components) {
            const json = comp.toJSON();
            if (json.custom_id && (json.custom_id.startsWith('tcg:open:') || json.custom_id.startsWith('tcg:open5:'))) {
                json.disabled = true;
                modified = true;
            }
            newRow.addComponents(ButtonBuilder.from(json));
        }
        return newRow;
    });
    if (modified) {
        await message.edit({ components: updatedRows }).catch(() => {});
    }
}

function buildBoosterCardEmbed(member, session, stepIndex) {
    const totalCards = session.cards.length;
    const lastIdx = Math.max(0, totalCards - 1);
    const card = session.cards[stepIndex];
    const isNew = session.isNewFlags[stepIndex];
    const setCfg = getSetConfig(session.setNumber || DEFAULT_SET_NUMBER);
    const firstDiscoveryPoints = session.firstDiscoveryFlags?.[stepIndex] ? getFirstDiscoveryBonus(card) : 0;
    const meta = RARITY_META[card.rarity] || RARITY_META['Commune'];

    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setAuthor({ name: `Ouverture de ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
        .setTitle(`${meta.emoji} Carte ${stepIndex + 1}/${totalCards} — ${card.name}`)
        .setDescription(
            `🆔 **Numéro :** \`${card.id}\`\n` +
            `📁 **Catégorie :** \`${card.category}\`\n` +
            `✨ **Rareté :** **${card.rarity}**${card.isHolo ? ' **(Holographique)**' : ''}\n` +
            (isNew
                ? `🆕 **NOUVELLE CARTE AJOUTÉE AU REGADEX !**`
                : `🔁 **Doublon — recyclable contre des gemmes.**`) +
            (firstDiscoveryPoints > 0 ? `\n🌟 **Première découverte du serveur ! +${firstDiscoveryPoints} pts**` : '')
        )
        .setImage('attachment://carte_booster.png')
        .setFooter({ text: `Booster ${totalCards > 3 ? `${totalCards} cartes ` : ''}${setCfg.name} • Révélation ${stepIndex + 1}/${totalCards}` });

    const files = [];
    if (card.filePath && fs.existsSync(card.filePath)) {
        files.push(new AttachmentBuilder(card.filePath, { name: 'carte_booster.png' }));
    }

    const row = new ActionRowBuilder();
    if (stepIndex > 0) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:bstep:prev:${session.userId}`)
                .setLabel('Arrière')
                .setEmoji('◀️')
                .setStyle(ButtonStyle.Secondary)
        );
    }
    if (stepIndex < lastIdx) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:bstep:next:${session.userId}`)
                .setLabel('Suivant')
                .setEmoji('▶️')
                .setStyle(ButtonStyle.Primary)
        );
    }

    if (session.hasReachedRecap) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:bstep:recap:${session.userId}`)
                .setLabel('Juste le récap')
                .setEmoji('📊')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`tcg:brecap:theme:${session.userId}`)
                .setLabel('Thème B/W')
                .setEmoji('🌗')
                .setStyle(ButtonStyle.Secondary)
        );
    } else if (stepIndex === lastIdx) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:bstep:recap:${session.userId}`)
                .setLabel('Récapitulatif')
                .setEmoji('📊')
                .setStyle(ButtonStyle.Success)
        );
    } else if (!session.skipUsed) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:bstep:skip:${session.userId}`)
                .setLabel('Skip')
                .setEmoji('⏭️')
                .setStyle(ButtonStyle.Secondary)
        );
    }

    const uOwner = getOrCreateTcgUser(session.userId);
    const isAlreadyFlex = uOwner.favoriteCardId === card.id;
    row.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:setflex:${card.id}:${session.userId}:booster`)
            .setLabel(isAlreadyFlex ? 'Flex actuel' : 'Définir Flex')
            .setEmoji('⭐')
            .setStyle(isAlreadyFlex ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(isAlreadyFlex)
    );

    return { embeds: [embed], components: [row], files };
}

// Conserver les gains réellement crédités, y compris pour les anciens récaps sauvegardés.
function getRecapDiscoveries315(session) {
    if(Array.isArray(session.personalDiscoveries315))return session.personalDiscoveries315;
    const entries=[];
    for(const note of session.progress315Notes||[]){
        const m=String(note).match(/^🃏 \*\*Découverte personnelle :\*\* (.+) — \*\*\+(\d+) pts\*\*$/u);
        if(!m)continue;
        const points=Number(m[2]);
        const card=session.cards.find((c,i)=>c.name===m[1]&&P315.DISCOVERY[c.rarity]===points&&session.isNewFlags?.[i]&&!entries.some(e=>e.id===c.id));
        entries.push({id:card?.id||null,name:m[1],points});
    }
    return entries;
}
function buildBoosterRecapEmbed(member, session, u) {
    const nextTs = getNextBoosterTimestamp(u);
    const totalAvail = getTotalAvailableBoosters(u);
    const setNumber = session.setNumber || DEFAULT_SET_NUMBER;
    const setCfg = getSetConfig(setNumber);
    const comp = getUserCompletionStats(u, setNumber, isSandboxId(session.userId));

    const pctSet = comp.totalSet > 0
        ? Math.round((comp.uniqueCount / comp.totalSet) * 100)
        : 0;

    // Les emojis indiquent déjà la rareté et le statut de la carte.
    // On conserve uniquement les informations utiles.
    const discoveries = getRecapDiscoveries315(session);
    const shownDiscoveries = new Set();
    const lines = session.cards.map((card, i) => {
        const meta = RARITY_META[card.rarity] || RARITY_META['Commune'];

        const firstDiscovery = session.firstDiscoveryFlags?.[i] ? ` • 🌟 Première découverte +${getFirstDiscoveryBonus(card)} pts` : '';
        const discovery = discoveries.find(d=>d.id===card.id&&!shownDiscoveries.has(d));
        if(discovery)shownDiscoveries.add(discovery);
        const statut = (session.isNewFlags[i] || discovery
            ? '🆕'+(discovery ? ` **+${discovery.points}pts**` : '')
            : '🔁 Doublon recyclable') + firstDiscovery;

        return `${meta.emoji} **${card.id}** — **${card.name}** • ${statut}`;
    });

    // Identifier les cartes du booster présentes sur la wishlist.
    // On déduplique pour éviter plusieurs annonces de la même carte.
    const wishlistIds = new Set(getSanitizedWishlist(u));
    const wishlistObtenues = [
        ...new Map(
            session.cards
                .filter(card => wishlistIds.has(card.id))
                .map(card => [card.id, card])
        ).values()
    ];

    const bonusInfo = [];

    if (session.fiveCardUsed) {
        bonusInfo.push(`🎴 **Booster ${session.cards.length} cartes**`);
    }

    if (session.focusUsed && session.focusCategory) {
        bonusInfo.push(
            `🎯 **Focus RegaDex utilisé : ${session.focusCategory}**` +
            ` *(1 charge consommée)*`
        );
    }

    if (session.isGodPack) {
        bonusInfo.push(
            `🌟 **GOD PACK DÉCROCHÉ !** ` +
            `*(Tirage légendaire${session.godBoostUsed ? ' • Boost ×10 actif' : ''})*`
        );
        if (session.godBoostUsed && !isSandboxId(session.userId)) {
            bonusInfo.push('🌟 **Bonus God Pack ×10 consommé :** tes chances reviennent à **0,1 %**.');
        }
    }

    if (session.luckyUsed) {
        bonusInfo.push('🍀 Booster Chanceux appliqué');
    }

    if (session.pityUsed) {
        bonusInfo.push('✨ Pity appliquée (Rare garantie)');
    }

    if (session.halfCdUsed) {
        bonusInfo.push(
            '⚡ Demi-cooldown appliqué — recharge divisée par deux !'
        );
    }

    if (session.triggeredNextPity) {
        bonusInfo.push(
            '🛡️ Que des Communes : ton **prochain** booster aura une **Rare** garantie !'
        );
    }

    if (
        Array.isArray(session.unlockedMilestones) &&
        session.unlockedMilestones.length > 0
    ) {
        for (const ms of session.unlockedMilestones) {
            const extraMaster = ms.pct === 100
                ? ' & **+2 Boosters de Maître** (rang **Maître du Set** débloqué !)'
                : '';

            bonusInfo.push(
                `🏆 **Palier de complétion ${ms.pct}% (${ms.setName}) atteint :** ` +
                `**+${ms.reward} pts RegaDex**${extraMaster} !`
            );
        }
    }

    // Les cartes de wishlist sont affichées avec les autres événements
    // du booster, avant les statistiques du joueur.
    if (wishlistObtenues.length > 0) {
        bonusInfo.push(
            ...wishlistObtenues.map(card =>
                `💖 **Carte de ta wishlist obtenue :** ${card.name} (${card.id}) !`
            )
        );
    }

    const remainingMinutes=nextTs?Math.max(0,Math.ceil((nextTs-Date.now())/60000)):0;
    const cooldownText=nextTs?'Prochain booster gratuit : dans '+(remainingMinutes>=60?Math.floor(remainingMinutes/60)+' h ':'')+(remainingMinutes%60||remainingMinutes<60?remainingMinutes%60+' min':''): 'Réserve gratuite pleine : '+u.freeBoosters+'/'+getMaxFreeBoosters(u);

    const recapColor = session.isGodPack
        ? 0xFFD700
        : (u.theme === 'W' ? 0xffffff : 0x111216);

    const milestoneNote = session.milestoneBonusPts > 0
        ? ` *(+${session.milestoneBonusPts} pts de palier)*`
        : '';

    const recapTitle = session.isGodPack
        ? '🌟 RÉCAPITULATIF — GOD PACK ! 🌟'
        : (
            session.fiveCardUsed
                ? `📊 Récapitulatif du Booster ${session.cards.length} Cartes`
                : `📊 Récapitulatif du Booster ${setCfg.name}`
        );

    // Une carte remplacée par Seconde Chance peut avoir déjà rapporté des points :
    // conserver ce gain sans le présenter comme celui de la nouvelle carte.
    for(const d of discoveries.filter(d=>!shownDiscoveries.has(d))){
        lines.push('↪️ **'+d.name+'** • 🆕 **+'+d.points+'pts** *(avant Seconde Chance / ancien tirage)*');
    }
    const progressNotes=(session.progress315Notes||[]).filter(note=>!String(note).startsWith('🃏 **Découverte personnelle :** '));
    const separator='\n───────────────────────\n';
    const events=[...bonusInfo,...progressNotes];
    const sectionBonus=events.length?separator+events.join('\n'):'';
    const sectionStats =
        separator+`🪙 **Points RegaDex gagnés :** **+${session.ptsEarned} pts** (Solde : ${u.points} pts)${milestoneNote}` +
        `\n📚 **Progression ${setCfg.name} :** **${comp.uniqueCount}/${comp.totalSet}** (${pctSet}%)`;

    return new EmbedBuilder()
        .setColor(recapColor)
        .setAuthor({
            name: `Booster ${setCfg.name} de ${member.displayName}`,
            iconURL: member.displayAvatarURL({ dynamic: true })
        })
        .setTitle(recapTitle)
        .setDescription(
            lines.join('\n') +
            sectionBonus +
            sectionStats
        )
        .setImage('attachment://recap_booster.jpg')
        .setFooter({
            text:cooldownText.trim()
        });
}

async function ensureSessionRecapBuffer(session, theme) {
    if (!session.recapBuffer || session.recapTheme !== theme) {
        session.recapBuffer = await renderBoosterRecapCanvas(session.cards, session.isNewFlags, theme, Boolean(session.isGodPack), session.setNumber || DEFAULT_SET_NUMBER);
        session.recapTheme = theme;
    }
    return session.recapBuffer;
}

async function buildBoosterRecapPayload(member, session, previewUser = null) {
    const u = previewUser || getOrCreateTcgUser(session.userId);
    const buffer = await ensureSessionRecapBuffer(session, u.theme);
    const data = getStoreData();
    const hasNotif = Boolean(data.notifs?.[session.userId]);
    const totalAvail = getTotalAvailableBoosters(u);
    const hubSuffix = session.fromHub ? ':1' : '';

    const embed = buildBoosterRecapEmbed(member, session, u);

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:bstep:back3:${session.userId}`)
            .setLabel('Arrière')
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
    );

    if (totalAvail > 0) {
        row1.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:open:${session.userId}${hubSuffix}:another`)
                .setLabel('Ouvrir un autre booster')
                .setEmoji('🎁')
                .setStyle(ButtonStyle.Success)
        );
    }

    row1.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:brecap:theme:${session.userId}`)
            .setLabel('Thème B/W')
            .setEmoji('🌗')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:notif:menu:${session.userId}:ephem`)
            .setLabel(hasNotif ? 'Notifications ✓' : 'Notifications')
            .setEmoji('🔔')
            .setStyle(hasNotif ? ButtonStyle.Primary : ButtonStyle.Secondary)
    );

    if (session.fromHub) {
        row1.addComponents(buildAccueilButton(session.userId));
    }

    const components = [row1];
    if(session.fromHub)components.push(row315(return315(session.userId,'boosters','Retour boosters')));
    if ((u.inventory?.fiveCardBooster || 0) > 0) {
        components.push(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:open5:${session.userId}${hubSuffix}`)
                    .setLabel(`Ouvrir 5 cartes (${u.inventory.fiveCardBooster})`)
                    .setEmoji('🎴')
                    .setStyle(ButtonStyle.Success)
            )
        );
    }

    if (session.secondChanceAvailable && !session.secondChanceUsed) {
        const rerollButtons = session.cards.map((card, i) => ({ card, i }))
            .filter(({ card }) => card.rarity === 'Commune')
            .map(({ card, i }) => new ButtonBuilder()
                .setCustomId(`tcg:secondchance:${i}:${session.userId}`)
                .setLabel(`Relancer carte ${i + 1}`)
                .setEmoji('🔄')
                .setStyle(ButtonStyle.Primary));
        if (rerollButtons.length) components.push(new ActionRowBuilder().addComponents(...rerollButtons));
    }

    const completed=await completedCollectionPayload315(u,session).catch(error=>{console.error('[RegaDex] Canvas de complétion :',error);return {embeds:[],files:[]};});
    return {
        embeds: [embed,...completed.embeds],
        components,
        files: [new AttachmentBuilder(buffer, { name: 'recap_booster.jpg' }),...completed.files]
    };
}

async function buildBoosterStepPayload(member, session) {
    if (session.step >= session.cards.length) {
        clearBoosterInspectTimeout(session);
        if (!session.milestoneAnnounced) {
            session.milestoneAnnounced = true;
            if (session.milestoneTimer) {
                clearTimeout(session.milestoneTimer);
                session.milestoneTimer = null;
            }
        }
        return buildBoosterRecapPayload(member, session);
    }

    const cardPayload = buildBoosterCardEmbed(member, session, session.step);
    if (!session.hasReachedRecap) {
        return cardPayload;
    }

    // Une fois le récap atteint, on le garde affiché AU-DESSUS de la visu individuelle
    scheduleBoosterInspectTimeout(member, session);
    const u = getOrCreateTcgUser(session.userId);
    const buffer = await ensureSessionRecapBuffer(session, u.theme);
    const recapEmbed = buildBoosterRecapEmbed(member, session, u);

    const completed=await completedCollectionPayload315(u,session).catch(error=>{console.error('[RegaDex] Canvas de complétion :',error);return {embeds:[],files:[]};});
    return {
        embeds: [recapEmbed,...completed.embeds,...cardPayload.embeds],
        components: cardPayload.components,
        files: [new AttachmentBuilder(buffer, { name: 'recap_booster.jpg' }),...completed.files,...cardPayload.files]
    };
}

// Un reçu par tirage (message du booster + emplacement), pas par carte :
 // deux vrais tirages identiques restent deux exploits distincts.
const pantheonInFlight = new Map();
const pantheonSessionInFlight = new Map();
// Une ancienne annonce sans référence ne peut être attribuée à deux boosters.
let pantheonLegacyQueue = Promise.resolve();
function pantheonReceipts() {
    const data = getStoreData();
    if (!data.pantheonReceipts || typeof data.pantheonReceipts !== 'object' || Array.isArray(data.pantheonReceipts)) data.pantheonReceipts = {};
    return data.pantheonReceipts;
}
function prunePantheonReceipts(receipts) {
    const cutoff = Date.now() - 7 * 86400000;
    for (const [key, entry] of Object.entries(receipts)) {
        if (!entry || (key.startsWith('booster:') && entry.at < cutoff)) delete receipts[key];
    }
}
async function findPantheonReceiptMessage(salon, key, legacyMatch, since, receipts) {
    let before;
    const claimed = new Set(Object.values(receipts).map(entry => entry?.messageId).filter(Boolean));
    const marker = ' • Réf. ' + key;
    let legacy = null;
    // Les boosters restaurables durent deux heures. Limiter la recherche réseau,
    // mais parcourir plusieurs pages si le salon est très actif.
    for (let page = 0; page < 10; page++) {
        const batch = await salon.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
        if (!batch.size) return legacy;
        let oldest = Infinity;
        for (const message of batch.values()) {
            oldest = Math.min(oldest, message.createdTimestamp);
            if (message.author?.id !== salon.client.user?.id || message.createdTimestamp < since) continue;
            const embed = message.embeds?.[0];
            const safety=require('./daily-game-safety');
            // Discord peut consommer la pièce jointe dans l'embed et renvoyer attachments=[].
            const imageUrl=embed?.image?.url;
            let embeddedMarker=false;
            try{
                const url=new URL(imageUrl);
                embeddedMarker=url.protocol==='https:'&&['cdn.discordapp.com','media.discordapp.net'].includes(url.hostname)&&decodeURIComponent(url.pathname.split('/').pop()).startsWith(safety.marker('pantheon',key)+'.');
            }catch{}
            if (embed?.footer?.text?.endsWith(marker)||safety.hasMarker(message,'pantheon',key)||embeddedMarker) return message;
            if (legacyMatch && !claimed.has(message.id) && embed?.footer?.text === 'Panthéon RegaDex • Regaïa' && legacyMatch(embed)) legacy = message;
        }
        if (batch.size < 100 || oldest < since) return legacy;
        before = batch.last()?.id;
        if (!before) return legacy;
    }
    throw new Error('Historique du Panthéon trop volumineux pour vérifier le tirage');
}
async function sendPantheonOnce(salon, key, payload, options = {}) {
    if (!key) throw new Error('Annonce Panthéon sans identifiant');
    const receipts = pantheonReceipts();
    prunePantheonReceipts(receipts);
    if (receipts[key]?.messageId) return true;
    if (pantheonInFlight.has(key)) return pantheonInFlight.get(key);
    const publish = async () => {
        if (receipts[key]?.messageId) return true;
        const since = Number(options.since) || Date.now() - 7200000;
        // Rechercher aussi une annonce envoyée juste avant un crash, avant sauvegarde.
        const existing = await findPantheonReceiptMessage(salon, key, options.legacyMatch, since, receipts);
        let sent = existing;
        if (!sent && options.reconcileOnly) {
            // Un booster restauré n'est jamais une autorisation de publier.
            // Une sauvegarde ancienne peut précéder un envoi pourtant réussi.
            console.warn('[TCG] Panthéon : annonce historique non retrouvée, aucun renvoi :', key);
            return false;
        }
        if (!sent) {
            for (const embed of payload.embeds || []) {
                embed.setFooter({ text: 'Panthéon RegaDex • Regaïa' });
            }
            const nonce = require('node:crypto').createHash('sha256').update(key).digest('hex').slice(0, 25);
            const outbound={ ...require('./daily-game-safety').markPayload(payload,'pantheon',key), nonce, enforceNonce: true };
            // Seules les secrètes doivent envoyer une notification réelle au destinataire.
            sent = options.notifyUser ? await salon.send(outbound) : await sendSilent(salon,outbound);
        }
        if (!sent?.id) throw new Error('Annonce Panthéon non confirmée');
        receipts[key] = { messageId: sent.id, at: Date.now() };
        tcgBridge.demanderSauvegarde();
        return true;
    };
    const task = options.legacyMatch
        ? pantheonLegacyQueue.catch(() => {}).then(publish)
        : publish();
    if (options.legacyMatch) pantheonLegacyQueue = task;
    pantheonInFlight.set(key, task);
    try { return await task; }
    finally { if (pantheonInFlight.get(key) === task) pantheonInFlight.delete(key); }
}
function pantheonBoosterOptions(session, legacyMatch) {
    return {
        since: session.message?.createdTimestamp || Date.now() - 7200000,
        legacyMatch: session.pantheonRecoveryOnly || session.pantheonReceiptVersion !== 1 ? legacyMatch : null,
        reconcileOnly: Boolean(session.pantheonRecoveryOnly)
    };
}

async function buildSecretPantheonPayload(userId,card,at,source='booster',quantity=1,variant=0,notify=true){
    const buffer=await require('./render-limiter').limitRender(()=>secretPantheon.renderCard(card.filePath));
    const message=secretPantheon.announcementText(userId,card,quantity,variant,notify);
    const embed=new EmbedBuilder().setColor(0xD6B66C).setTitle(message.title)
        .setDescription(message.description+'\n\n-# '+getSetConfig(card.setNumber).name+' • '+({booster:'Ouverture de booster',fidelity:'Fidélité',trade:'Échange'}[source]||'Obtention')+' • <t:'+Math.floor(at/1000)+':F>')
        .setImage('attachment://secret_pantheon.png').setFooter({text:'Panthéon RegaDex • Regaïa'}).setTimestamp(at);
    return {content:message.content,embeds:[embed],files:[new AttachmentBuilder(buffer,{name:'secret_pantheon.png'})],allowedMentions:message.allowedMentions};
}
const secretTestRotation={};
let secretPantheonTask=null;
function verifierSecretPantheonTcg(client){
    if(secretPantheonTask)return secretPantheonTask;
    const task=runSecretPantheonTcg(client);
    secretPantheonTask=task;
    return task.finally(()=>{if(secretPantheonTask===task)secretPantheonTask=null;});
}
async function runSecretPantheonTcg(client){
    if(!client?.user||!cardCatalog.length||boosterShutdown)return;
    const data=getStoreData(),state=secretPantheon.ledger(data);
    // Fenêtre fixée au premier lancement de la fonctionnalité, même si le réseau échoue.
    if(!state.backfill)state.backfill={from:Date.now()-secretPantheon.WINDOW_MS,to:Date.now(),done:false};
    if(!state.backfill.done){
        const {from,to}=state.backfill;
        secretPantheon.recoverHistory(data,getCardByIdAny,from,to);
        await tcgBridge.saveAll();
        try{
            const channel=client.channels.cache.get(TCG_CHANNEL_ID)||await client.channels.fetch(TCG_CHANNEL_ID);
            let before;
            for(;;){
                const batch=await channel.messages.fetch({limit:100,...(before?{before}:{})});
                if(!batch.size)break;
                let oldest=Infinity;
                for(const msg of batch.values()){
                    oldest=Math.min(oldest,msg.createdTimestamp);
                    if(msg.createdTimestamp<from||msg.createdTimestamp>to)continue;
                    for(const e of secretPantheon.recapEvidence(msg,client.user.id,getCardByIdAny)){
                        if(data.users[e.userId])secretPantheon.enqueue(data,e,getCardByIdAny);
                    }
                }
                if(batch.size<100||oldest<from)break;
                const next=batch.last()?.id;if(!next||next===before)throw Error('Pagination historique secrètes incomplète');
                before=next;
            }
            state.backfill.done=true;
            await tcgBridge.saveAll();
        }catch(error){console.error('[TCG] Rattrapage historique des secrètes à reprendre :',error);}
    }
    const pending=Object.values(state.events).filter(e=>e&&!e.sentAt).sort((a,b)=>a.at-b.at);
    if(!pending.length)return;
    const salon=client.channels.cache.get(TCG_PANTHEON_CHANNEL_ID)||await client.channels.fetch(TCG_PANTHEON_CHANNEL_ID);
    for(const event of pending){
        if(boosterShutdown)break;
        try{
            const card=getCardByIdAny(event.cardId);
            if(!card||card.rarity!=='Secrète')throw Error('Carte secrète indisponible : '+event.cardId);
            // Une intention et l'acquisition doivent être durables avant tout envoi.
            secretPantheon.reserveMessageVariant(state,event);
            await secretPantheon.deliverEvent(event,{
                save:()=>tcgBridge.saveAll(),
                receipt:key=>pantheonReceipts()[key]?.messageId,
                publish:async e=>{
                    const payload=await buildSecretPantheonPayload(e.userId,card,e.at,e.source,e.quantity,e.messageVariant,true);
                    await sendPantheonOnce(salon,e.key,payload,{since:e.publishSince,notifyUser:true});
                }
            });
        }catch(error){console.error('[TCG] Annonce secrète à reprendre :',event.key,error);tcgBridge.demanderSauvegarde();}
    }
}

async function envoyerPantheonTcg(client, member, card, isNew, luckyUsed = false, session = null, cardIndex = null) {
    if (!card || (card.rarity !== 'Full Art' && card.rarity !== 'Négative')) return;
    if (!member || isSandboxId(member.id) || !session?.message?.id || !Number.isInteger(cardIndex)) return;

    const c = client || tcgBridge.client;
    if (!c) return;

    const salon = c.channels.cache.get(TCG_PANTHEON_CHANNEL_ID)
        ?? await c.channels.fetch(TCG_PANTHEON_CHANNEL_ID).catch(() => null);
    if (!salon) throw new Error('Salon Panthéon indisponible');

    const meta = RARITY_META[card.rarity] || RARITY_META['Full Art'];
    const nom = member?.displayName ?? member?.user?.username ?? 'Un·e membre';
    const avatar = serverAvatarURL(member,{ dynamic: true, size: 256 });

    const rawPct = getCardPullProbability(card, luckyUsed, null, null);
    const pctStr = formatPullPercent(rawPct);
    const tauxText = `**${pctStr}%** *(/carte)*${card.isHolo ? ' *(Holo)*' : ''}${luckyUsed ? ' *(🍀 Chanceux)*' : ''}`;

    const titre = card.rarity === 'Négative'
        ? '🕳️ CARTE NÉGATIVE AU PANTHÉON !'
        : '🌈 CARTE FULL ART AU PANTHÉON !';

    const description =
        `Le destin a parlé ! Une carte **${card.rarity}**${card.isHolo ? ' **(Holographique)**' : ''} vient d'être tirée dans un **Booster ${getSetConfig(card.setNumber || DEFAULT_SET_NUMBER).name}** !\n` +
        (isNew ? `🆕 **Première découverte dans son RegaDex !**` : `🔁 **Nouvel exemplaire obtenu !**`);

    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(titre)
        .setDescription(description)
        .addFields(
            { name: '👤 Collectionneur·euse', value: `<@${member.id}>`, inline: true },
            { name: `${meta.emoji} Carte obtenue`, value: `**${card.id} — ${card.name}**`, inline: true },
            { name: '\u200b', value: '\u200b', inline: true },
            { name: '✨ Rareté', value: `**${card.rarity}**${card.isHolo ? ' *(Holo)*' : ''}`, inline: true },
            { name: '📁 Catégorie', value: `**${card.category}**`, inline: true },
            { name: '🎲 Taux de tirage', value: tauxText, inline: true },
            { name: '📅 Date du tirage', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: false }
        )
        .setFooter({ text: 'Panthéon RegaDex • Regaïa' })
        .setTimestamp();

    if (avatar) embed.setThumbnail(avatar);

    const files = [];
    if (card.filePath && fs.existsSync(card.filePath)) {
        files.push(new AttachmentBuilder(card.filePath, { name: 'carte_pantheon.png' }));
        embed.setImage('attachment://carte_pantheon.png');
    }

    const key = 'booster:' + session.message.id + ':' + cardIndex + ':' + card.id;
    const legacyMatch = old => old.title === titre &&
        old.fields?.some(field => field.name === '👤 Collectionneur·euse' && field.value === `<@${member.id}>`) &&
        old.fields?.some(field => field.name.endsWith('Carte obtenue') && field.value === `**${card.id} — ${card.name}**`) &&
        old.description?.includes(isNew ? 'Première découverte dans son RegaDex' : 'Nouvel exemplaire obtenu');
    return sendPantheonOnce(salon, key, {
        content: `🎉 Félicitations à <@${member.id}> pour ce tirage exceptionnel !`,
        embeds: [embed],
        files
    }, pantheonBoosterOptions(session, legacyMatch));
}

async function envoyerTransfoNegativeTcg(client, member, baseCard, negCard, isNew, interaction = null) {
    // La confirmation publique suffit déjà dans le salon RegaDex.
    if (interaction?.channelId === TCG_CHANNEL_ID && interaction.message && !interaction.message.flags?.has(64)) return;
    if (!baseCard || !negCard || !member || isSandboxId(member.id)) return;

    const c = client || tcgBridge.client;
    if (!c) return;

    const salon = c.channels.cache.get(TCG_CHANNEL_ID)
        ?? await c.channels.fetch(TCG_CHANNEL_ID).catch(() => null);
    if (!salon) return;

    const meta = RARITY_META['Négative'];
    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setTitle('🕳️ TRANSFORMATION NÉGATIVE !')
        .setDescription(
            `<@${member.id}> a transformé sa **Full Art** \`${baseCard.id}\` **${baseCard.name}** en **${negCard.id} — ${negCard.name}** grâce au Store !\n` +
            (isNew ? `🆕 **Première découverte dans son RegaDex !**` : `🔁 **Nouvel exemplaire obtenu !**`)
        )
        .setFooter({ text: 'RegaDex • Regaïa' })
        .setTimestamp();

    const files = [];
    if (negCard.filePath && fs.existsSync(negCard.filePath)) {
        files.push(new AttachmentBuilder(negCard.filePath, { name: 'carte_negative.png' }));
        embed.setImage('attachment://carte_negative.png');
    }

    await sendSilent(salon, { embeds: [embed], files }).catch(() => {});
}

async function buildGodPackPantheonPayload(member, cards, isNewFlags, theme = 'B', godBoostUsed = false, isTest = false, setNumber = DEFAULT_SET_NUMBER) {
    const setCfg = getSetConfig(setNumber);
    const buffer = await renderBoosterRecapCanvas(cards, isNewFlags, theme, true, setNumber);
    const cardLines = cards.map((c, i) => {
        const meta = RARITY_META[c.rarity] || RARITY_META['Légendaire'];
        const status = isNewFlags[i] ? '🆕 Première découverte' : '🔁 Doublon';
        return `${meta.emoji} \`${c.id}\` **${c.name}** — *${c.rarity}*${c.isHolo ? ' *(Holo)*' : ''} • ${status}`;
    });

    const embed = new EmbedBuilder()
        .setColor(0xFFD700)
        .setTitle(isTest ? '🌟 [TEST] GOD PACK AU PANTHÉON ! 🌟' : '🌟 GOD PACK AU PANTHÉON ! 🌟')
        .setDescription(
            `Incroyable exploit sur le **${setCfg.name}** ! <@${member.id}> vient de tirer un **God Pack**${godBoostUsed ? ' *(Boost ×10 actif)*' : ''} !\n\n` +
            cardLines.join('\n')
        )
        .addFields(
            { name: '🎲 Taux du God Pack', value: godBoostUsed ? '**1 %** *(×10 actif)*' : '**0,1%** *(Base)*', inline: true }
        )
        .setImage('attachment://godpack_pantheon.jpg')
        .setFooter({ text: 'Panthéon RegaDex • Regaïa' })
        .setTimestamp();

    const avatar = serverAvatarURL(member,{ dynamic: true, size: 256 });
    if (avatar) embed.setThumbnail(avatar);

    return {
        content: `🌟 Légendaire !! Félicitations à <@${member.id}> pour ce **God Pack** !`,
        embeds: [embed],
        files: [new AttachmentBuilder(buffer, { name: 'godpack_pantheon.jpg' })]
    };
}

async function envoyerGodPackPantheonTcg(client, member, session) {
    if (!member || isSandboxId(member.id)) return;
    const c = client || tcgBridge.client;
    if (!c) return;
    const salon = c.channels.cache.get(TCG_PANTHEON_CHANNEL_ID)
        ?? await c.channels.fetch(TCG_PANTHEON_CHANNEL_ID).catch(() => null);
    if (!salon) return;

    const u = getOrCreateTcgUser(member.id);
    const key = 'booster:' + session.message.id + ':godpack';
    if (pantheonReceipts()[key]?.messageId) return true;
    const payload = await buildGodPackPantheonPayload(member, session.cards, session.isNewFlags, u.theme, Boolean(session.godBoostUsed), false, session.setNumber || DEFAULT_SET_NUMBER);
    const legacyMatch = old => old.title === '🌟 GOD PACK AU PANTHÉON ! 🌟' &&
        (old.description?.includes(`<@${member.id}>`)||old.fields?.some(field => field.name === '👤 Collectionneur·euse' && field.value === `<@${member.id}>`)) &&
        session.cards.every(card => old.description?.includes('`' + card.id + '`'));
    return sendPantheonOnce(salon, key, payload, pantheonBoosterOptions(session, legacyMatch));
}

async function buildMasterSetPantheonPayload(member, u, setNumber = DEFAULT_SET_NUMBER, isTest = false) {
    const setCfg = getSetConfig(setNumber);
    const buffer = await renderMasterSetCanvas(member, u, setNumber);

    const embed = new EmbedBuilder()
        .setColor(0xF1C40F)
        .setTitle(isTest ? `👑 [TEST] MAÎTRE DU ${setCfg.name.toUpperCase()} !` : `👑 MAÎTRE DU ${setCfg.name.toUpperCase()} !`)
        .setDescription(
            `Immense bravo à <@${member.id}> qui vient de compléter les **${setCfg.totalExpected} cartes** du **${setCfg.name}** !\n\n` +
            `🏆 **Rang permanent débloqué :** **Maître du ${setCfg.name}**\n` +
            `🎁 **Récompenses :** **+150 points RegaDex** & **+2 Boosters de Maître**\n` +
            `💰 **Nouveau solde : ${u.points || 0} points RegaDex**`
        )
        .setImage('attachment://maitre_du_set.jpg')
        .setFooter({ text: 'Panthéon RegaDex • Regaïa' })
        .setTimestamp();

    return {
        content: `👑🎉 Chapeau bas à <@${member.id}>, nouveau/nouvelle **Maître du ${setCfg.name}** !`,
        embeds: [embed],
        files: [new AttachmentBuilder(buffer, { name: 'maitre_du_set.jpg' })]
    };
}

async function envoyerMaitreDuSetPantheonTcg(client, member, setNumber = DEFAULT_SET_NUMBER, session = null) {
    if (!member || isSandboxId(member.id)) return;
    const c = client || tcgBridge.client;
    if (!c) return;
    const salon = c.channels.cache.get(TCG_PANTHEON_CHANNEL_ID)
        ?? await c.channels.fetch(TCG_PANTHEON_CHANNEL_ID).catch(() => null);
    if (!salon) return;

    const key = 'master:' + member.id + ':' + setNumber;
    if (pantheonReceipts()[key]?.messageId) return true;
    const u = getOrCreateTcgUser(member.id);
    const payload = await buildMasterSetPantheonPayload(member, u, setNumber, false);
    const legacyMatch = old => old.title === `👑 MAÎTRE DU ${getSetConfig(setNumber).name.toUpperCase()} !` &&
        old.description?.includes(`<@${member.id}>`);
    return sendPantheonOnce(salon, key, payload, session ? pantheonBoosterOptions(session, legacyMatch) : {});

}

async function triggerSessionPantheonIfNeeded(client, member, session) {
    if (!session || session.pantheonSent || session.pantheonRecoveryChecked || isSandboxId(session.userId)) return;
    const id = session.message?.id;
    if (!id) return;
    if (pantheonSessionInFlight.has(id)) return pantheonSessionInFlight.get(id);
    const task = (async () => {
        let complete = true, hadAnnouncements = false, lookupFailed = false;
        const publish = async fn => {
            hadAnnouncements = true;
            try { if (await fn() !== true) complete = false; }
            catch (err) { complete = false; lookupFailed = true; console.error('[TCG] Annonce Panthéon échouée :', err); }
        };
        if (session.isGodPack) {
            await publish(() => envoyerGodPackPantheonTcg(client, member, session));
        } else {
            for (let i = 0; i < session.cards.length; i++) {
                const card = session.cards[i];
                if (card.rarity === 'Full Art' || card.rarity === 'Négative') {
                    await publish(() => envoyerPantheonTcg(client, member, card, session.isNewFlags[i], session.luckyUsed, session, i));
                }
            }
        }
        for (const setNumber of session.pendingMasterSets || []) {
            await publish(() => envoyerMaitreDuSetPantheonTcg(client, member, setNumber, session));
        }
        if (complete) {
            session.pantheonSent = true;
            session.pantheonReceiptVersion = 1;
        }
        // Pour un ancien booster, conserver les reçus retrouvés sans jamais
        // transformer une absence de preuve en autorisation de renvoyer.
        if (session.pantheonRecoveryOnly && !lookupFailed) session.pantheonRecoveryChecked = true;
        persistBoosterSession(session);
        if (hadAnnouncements) {
            try { await tcgBridge.saveAll(); }
            catch (err) {
                console.error('[TCG] Sauvegarde immédiate des reçus Panthéon :', err);
                tcgBridge.demanderSauvegarde();
            }
        }
    })();
    pantheonSessionInFlight.set(id, task);
    try { await task; }
    finally { if (pantheonSessionInFlight.get(id) === task) pantheonSessionInFlight.delete(id); }
}

async function showFocusChoice(
    interaction,
    member,
    fromHub = false,
    boosterType = 'normal',
    setNumber = DEFAULT_SET_NUMBER,
    publicFlow = false
) {
    const userId = member.id;
    const u = getOrCreateTcgUser(userId);
    const charges = u.inventory?.focus || 0;

    if (boostersEnCours.has(userId)) {
        await interaction.reply({
            content: "⏳ Tu as déjà une ouverture de booster en cours.",
            flags: 64
        });
        return;
    }

    if (focusConfirmationsEnCours.has(userId)) {
        await interaction.reply({
            content: "⏳ Une confirmation d'ouverture est déjà en cours.",
            flags: 64
        });
        return;
    }

    const existingHalfCooldownChoice = pendingHalfCooldownChoices.get(userId);

    if (existingHalfCooldownChoice) {
        if (Date.now() < existingHalfCooldownChoice.expiresAt) {
            await interaction.reply({
                content:
                    "⚡ Tu as déjà un choix de demi-cooldown en attente.\n" +
                    "Termine ton choix ou attends son expiration.",
                flags: 64
            });
            return;
        }

        pendingHalfCooldownChoices.delete(userId);
    }

    const existingFocusChoice = pendingFocusChoices.get(userId);

    if (existingFocusChoice) {
        if (Date.now() < existingFocusChoice.expiresAt) {
            await interaction.reply({
                content:
                    "🎯 Tu as déjà un menu Focus en attente.\n" +
                    "Termine ton choix sur ce menu ou attends son expiration.",
                flags: 64
            });
            return;
        }

        pendingFocusChoices.delete(userId);
    }

    if (boosterShutdown) return replySilent(interaction, {content:'🔄 Cacabot redémarre. Réessaie après son retour.',flags:64});
    const isFiveCard = boosterType === 'five';

    const available = isFiveCard
        ? (u.inventory?.fiveCardBooster || 0)
        : getTotalAvailableBoosters(u);

    if (available <= 0) {
        await interaction.reply({
            content: "❌ Tu n'as aucun booster de ce type disponible.",
            flags: 64
        });
        return;
    }

    if (charges <= 0) {
        await showHalfCooldownChoice(
            interaction,
            member,
            interaction.client,
            fromHub,
            boosterType,
            null,
            setNumber,
            publicFlow
        );
        return;
    }

    const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

    pendingFocusChoices.set(userId, {
        token,
        boosterType,
        fromHub,
        setNumber,
        publicFlow,
        expiresAt: Date.now() + FOCUS_CHOICE_TIMEOUT_MS
    });

    const embed = new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle('🎯 Focus RegaDex — Choisis ton ouverture')
        .setDescription(
            `Tu possèdes **${charges} charge(s) Focus**.\n\n` +
            `**Avec Focus :**\n` +
            `• Catégorie choisie : **100 % des tirages ordinaires**\n` +
            `• Autres catégories : **exclues des tirages ordinaires**\n` +
            `• Full Art : **1,5 %** de poids de base\n` +
            `• Négative : **0,4 %** de poids de base\n\n` +
            `**Ouverture normale :** aucun Focus consommé.\n\n` +
            `⚠️ **Fair-play :** le Focus ne garantit ni carte manquante, ` +
            `ni carte rare. Les doublons restent possibles. ` +
            `Les chances de God Pack et la pity ne changent pas.\n\n` +
            `⏳ Tu disposes de **60 secondes** pour choisir. ` +
            `Sans réponse, l'ouverture est annulée et rien n'est consommé.`
        );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:focuspick:items:${userId}:${token}`)
            .setLabel('Items')
            .setEmoji('📦')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId(`tcg:focuspick:personnages:${userId}:${token}`)
            .setLabel('Personnages')
            .setEmoji('👤')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId(`tcg:focuspick:references:${userId}:${token}`)
            .setLabel('Références')
            .setEmoji('📚')
            .setStyle(ButtonStyle.Primary),

        new ButtonBuilder()
            .setCustomId(`tcg:focuspick:normal:${userId}:${token}`)
            .setLabel('Ouvrir normalement')
            .setEmoji('🎁')
            .setStyle(ButtonStyle.Secondary)
    );

    try {
        if (publicFlow) {
            await interaction.update({ content: null, embeds: [embed], components: [row], attachments: [] });
        } else {
            await interaction.reply({ embeds: [embed], components: [row], flags: 64 });
        }

        // Expiration automatique du menu Focus.
        // Le token évite qu'un ancien timer annule un menu plus récent.
        const focusTimeout = setTimeout(async () => {
            const pending = pendingFocusChoices.get(userId);

            if (!pending || pending.token !== token) {
                return;
            }

            if (Date.now() < pending.expiresAt) {
                return;
            }

            pendingFocusChoices.delete(userId);

            try {
                await interaction.editReply({
                    content:
                        '⏳ **Choix Focus expiré.**\n' +
                        'Aucun booster et aucune charge Focus ' +
                        "n'ont été consommés.\n" +
                        'Tu peux relancer une ouverture quand tu veux.',
                    embeds: [],
                    components: [],
                    attachments: []
                });
            } catch (err) {
                console.error(
                    `[RegaDex] Impossible de fermer le menu Focus de ${userId} :`,
                    err
                );
            }
        }, FOCUS_CHOICE_TIMEOUT_MS);

        focusTimeout.unref?.();

    } catch (err) {
        const pending = pendingFocusChoices.get(userId);

        if (pending?.token === token) {
            pendingFocusChoices.delete(userId);
        }

        throw err;
    }
}

function canOfferHalfCooldown(u, boosterType = 'normal') {
    if (u.activeBonuses?.halfCooldown) return false;
    if ((u.inventory?.halfCooldown || 0) <= 0) return false;

    const maxFree = getMaxFreeBoosters(u);

    const consumesFreeBooster =
        boosterType !== 'five' &&
        u.freeBoosters > 0;

    const freeAfterOpening =
        u.freeBoosters - (consumesFreeBooster ? 1 : 0);

    const startsNewRecharge =
        consumesFreeBooster &&
        u.freeBoosters >= maxFree;

    if (freeAfterOpening >= maxFree) return false;

    if (
        !startsNewRecharge &&
        u.currentRechargeMs === HALF_COOLDOWN_MS
    ) {
        return false;
    }

    return true;
}

async function showHalfCooldownChoice(
    interaction,
    member,
    client,
    fromHub = false,
    boosterType = 'normal',
    focusCategory = null,
    setNumber = DEFAULT_SET_NUMBER,
    publicFlow = false
) {
    const userId = member.id;
    const u = getOrCreateTcgUser(userId);

    if (!canOfferHalfCooldown(u, boosterType)) {
        return startBoosterOpening(
            interaction,
            member,
            client,
            fromHub,
            boosterType,
            focusCategory,
            false,
            setNumber,
            publicFlow
        );
    }

    const charges = u.inventory.halfCooldown;
    const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

    pendingHalfCooldownChoices.set(userId, {
        token,
        boosterType,
        fromHub,
        focusCategory,
        setNumber,
        publicFlow,
        expiresAt: Date.now() + HALF_COOLDOWN_CHOICE_TIMEOUT_MS
    });

    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('⚡ Demi-cooldown disponible !')
        .setDescription(
            `Tu possèdes **${charges} demi-cooldown${charges > 1 ? 's' : ''}** dans ton inventaire.\n\n` +
            `Souhaites-tu utiliser une charge pour réduire de moitié le temps de recharge de ton prochain booster gratuit ?\n\n` +
            `⏱️ **Recharge :** ~~6 heures~~ → **3 heures**\n` +
            `-# Si une recharge est déjà en cours, son temps restant sera divisé par deux.\n\n` +
            (focusCategory
                ? `🎯 **Focus sélectionné :** ${focusCategory}\n\n`
                : '') +
            `🟢 **Activer :** utilise une charge et ouvre ton booster.\n` +
            `🔴 **Garder :** conserve ton bonus et ouvre ton booster.\n\n` +
            `-# Sans réponse après 60 secondes, l'ouverture est annulée et rien n'est consommé.`
        );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:halfcdpick:activate:${userId}:${token}`)
            .setLabel('Activer')
            .setEmoji('⚡')
            .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
            .setCustomId(`tcg:halfcdpick:keep:${userId}:${token}`)
            .setLabel('Garder')
            .setEmoji('📦')
            .setStyle(ButtonStyle.Danger)
    );

    try {
        const payload = {
            content: null,
            embeds: [embed],
            components: [row]
        };

        if (interaction.customId?.startsWith('tcg:focuspick:') || publicFlow) {
            await interaction.update({
                ...payload,
                attachments: []
            });
        } else {
            await interaction.reply({
                ...payload,
                flags: 64
            });
        }

        const halfCooldownTimeout = setTimeout(async () => {
            const pending = pendingHalfCooldownChoices.get(userId);

            if (!pending || pending.token !== token) return;
            if (Date.now() < pending.expiresAt) return;

            pendingHalfCooldownChoices.delete(userId);

            try {
                await interaction.editReply({
                    content:
                        '⏳ **Choix demi-cooldown expiré.**\n' +
                        "Aucun booster ni aucun bonus n'a été consommé.\n" +
                        'Tu peux relancer une ouverture quand tu veux.',
                    embeds: [],
                    components: [],
                    attachments: []
                });
            } catch (err) {
                console.error(
                    `[RegaDex] Impossible de fermer le menu demi-cooldown de ${userId} :`,
                    err
                );
            }
        }, HALF_COOLDOWN_CHOICE_TIMEOUT_MS);

        halfCooldownTimeout.unref?.();

    } catch (err) {
        const pending = pendingHalfCooldownChoices.get(userId);

        if (pending?.token === token) {
            pendingHalfCooldownChoices.delete(userId);
        }

        throw err;
    }
}

function applyBoosterChanges(target, before, after) {
    for (const key of Object.keys(after || {})) {
        const a = before?.[key], b = after[key];
        if (b && typeof b === 'object' && !Array.isArray(b)) {
            target[key] ??= {};
            applyBoosterChanges(target[key], a || {}, b);
        } else if (typeof b === 'number' && b !== a) {
            target[key] = (Number(target[key]) || 0) + b - (Number(a) || 0);
        } else if (b !== a) target[key] = b;
    }
}

async function publishBoosterAbort(message, restart) {
    const embed = new EmbedBuilder()
        .setColor(restart ? 0xf39c12 : 0xe74c3c)
        .setTitle(restart ? '🔄 REDÉMARRAGE DE CACABOT' : '⚠️ ERREUR D’OUVERTURE DU BOOSTER')
        .setDescription('Ton booster et tes bonus ont été conservés. Aucun tirage ne t’a été facturé.\n\n' +
            (restart ? 'Tu peux réessayer d’ouvrir ton booster.' : "Réessaie d'ouvrir ton booster. Si l'erreur persiste, attends le signal d'<@" + EPSYS_ID + "> pour qu'elle soit réparée."));
    const payload = { content: restart ? null : '<@'+EPSYS_ID+'>', embeds:[embed], components:[], attachments:[], allowedMentions:{users:restart?[]:[EPSYS_ID],parse:[]} };
    try { await message.edit(payload); return true; }
    catch (err) {
        console.error('[RegaDex] Impossible de modifier le booster interrompu :',err);
        if(restart&&[10008,10003].includes(err?.code))return true;
        if(!restart)await message.channel.send({...payload,content:payload.content || 'Booster interrompu.'}).catch(console.error);
        return false;
    }
}

async function recoverPendingBoosterAnimations(client, startupIds=Object.keys(getStoreData().pendingBoosterAnimations||{}), attempt=0) {
    const data = getStoreData();
    for (const id of startupIds) {
        const pending=data.pendingBoosterAnimations?.[id];
        if(!pending)continue;
        try {
            const channel = await client.channels.fetch(pending.channelId);
            const message = await channel.messages.fetch(id);
            // The persisted pending marker means the opening was not committed in this snapshot.
            if (BoosterDelivery315.shouldAbortPending(data,id)) {
                if(!await publishBoosterAbort(message,true))continue;
            }
            delete data.pendingBoosterAnimations[id];
            tcgBridge.demanderSauvegarde();
        } catch (err) {
            if (err?.code === 10008 || err?.code === 10003) {
                delete data.pendingBoosterAnimations[id];
                tcgBridge.demanderSauvegarde();
            } else console.error('[RegaDex] Récupération du booster interrompu :',err);
        }
    }
    const remaining=startupIds.filter(id=>data.pendingBoosterAnimations?.[id]);
    if(remaining.length&&!boosterShutdown){
        const timer=setTimeout(()=>void recoverPendingBoosterAnimations(client,remaining,attempt+1).catch(console.error),Math.min(300000,10000*2**Math.min(attempt,5)));
        timer.unref?.();
    }
}

const BOOSTER_RESTART_NOTICE = "🔄 **REDÉMARRAGE DE CACABOT**\n\nEn raison de mon redémarrage imminent, la révélation de tes cartes a été écourtée. Toutes tes cartes et tes récompenses sont conservées.\n\nTu pourras de nouveau utiliser les boutons de ton booster dès mon retour.";

function persistBoosterSession(session) {
    if (isSandboxId(session.userId)) return;
    const data = getStoreData();
    data.savedBoosterSessions ??= {};
    const fields = ['userId','setNumber','isNewFlags','firstDiscoveryFlags','ptsEarned','boosterSequence','unlockedMilestones','milestoneBonusPts','pendingMasterSets','milestoneAnnounced','luckyUsed','pityUsed','fiveCardUsed','focusUsed','focusCategory','isGodPack','godBoostUsed','halfCdUsed','secondChanceAvailable','secondChanceUsed','triggeredNextPity','fromHub','step','hasReachedRecap','skipUsed','pantheonSent','pantheonReceiptVersion','pantheonRecoveryChecked','restartNotice','progress315Notes','completed315','personalDiscoveries315'];
    const record = Object.fromEntries(fields.map(key=>[key,session[key]]));
    data.savedBoosterSessions[session.message.id] = {...record, cardIds:session.cards.map(c=>c.id), channelId:session.message.channelId, expires:session.expires || (session.expires=Date.now()+7200000)};
    tcgBridge.demanderSauvegarde();
}
async function restoreBoosterSessions(client) {
    const data = getStoreData();
    for (const [id, record] of Object.entries(data.savedBoosterSessions || {})) {
        if (record.expires <= Date.now()) { delete data.savedBoosterSessions[id]; continue; }
        try {
            const channel = await client.channels.fetch(record.channelId);
            const message = await channel.messages.fetch(id);
            const cards = record.cardIds.map(id=>cardById.get(id));
            if (cards.some(c=>!c)) continue;
            // Verrou inconditionnel pour toutes les sessions issues du JSON,
            // y compris les anciens backups et les sessions inachevées.
            const session = {...record,cards,message,pantheonRecoveryOnly:true,recapBuffer:null,recapTheme:null,inspectTimeout:null,card3AutoRecapTimer:null,milestoneTimer:null,gifTimeout:null};
            boosterSessions.set(id,session);
            if (record.hasReachedRecap && !record.pantheonSent) {
                const member = await message.guild?.members.fetch(record.userId).catch(() => null);
                if (member) await triggerSessionPantheonIfNeeded(client, member, session);
            }
            if (record.restartNotice || message.content === BOOSTER_RESTART_NOTICE) {
                const noticeTimer = setTimeout(async () => {
                    try {
                        const latest = await channel.messages.fetch({message:id,force:true});
                        if (latest.content === BOOSTER_RESTART_NOTICE) await latest.edit({content:null});
                        session.restartNotice = false;
                        persistBoosterSession(session);
                    } catch(err) { console.error('[RegaDex] Retrait du message de redémarrage :',err); }
                },30000);
                noticeTimer.unref?.();
            }
            const timer = setTimeout(()=>{clearBoosterInspectTimeout(session);clearCard3AutoRecapTimer(session);boosterSessions.delete(id);delete data.savedBoosterSessions[id];tcgBridge.demanderSauvegarde();},Math.max(1,record.expires-Date.now()));
            timer.unref?.();
        } catch(err) { if ([10008,10003].includes(err?.code)) delete data.savedBoosterSessions[id]; else console.error('[RegaDex] Restauration session booster :',err); }
    }
}
async function prepareBoosterShutdown() {
    boosterShutdown = true;
    await Promise.allSettled([...openingTasks, ...economyTasks315]);
    await Promise.allSettled([...boosterSessions.values()].map(async session=>{
        clearBoosterInspectTimeout(session);
        clearCard3AutoRecapTimer(session);
        if (session.milestoneTimer) clearTimeout(session.milestoneTimer);
        if (session.step >= session.cards.length && session.hasReachedRecap) {
            if (!session.pantheonSent && !isSandboxId(session.userId)) {
                const member = await session.message.guild.members.fetch(session.userId).catch(() => null);
                if (member) await triggerSessionPantheonIfNeeded(tcgBridge.client, member, session);
            }
            persistBoosterSession(session); return;
        }
        try {
            const member = await session.message.guild.members.fetch(session.userId);
            const payload = await buildBoosterRecapPayload(member,session);
            await session.message.edit({content:BOOSTER_RESTART_NOTICE,...payload,attachments:[]});
            session.restartNotice = true;
            session.step=session.cards.length;
            session.hasReachedRecap=true;
            session.milestoneAnnounced=true;
            persistBoosterSession(session);
            await triggerSessionPantheonIfNeeded(tcgBridge.client,member,session).catch(console.error);
            persistBoosterSession(session);
        } catch(err) { console.error('[RegaDex] Récapitulatif avant arrêt :',err); persistBoosterSession(session); }
    }));
}
function startBoosterOpening(...args) {
    const task = runBoosterOpening(...args);
    openingTasks.add(task);
    task.then(()=>openingTasks.delete(task),()=>openingTasks.delete(task));
    return task;
}

const BoosterDelivery315=require('./booster-delivery.js');
async function runBoosterOpening(
    targetResponder,
    member,
    client,
    fromHub = false,
    boosterType = 'normal',
    focusCategory = null,
    useHalfCooldown = false,
    setNumber = DEFAULT_SET_NUMBER,
    publicFlow = false
) {
    const userId = member.id;
    if (boosterShutdown) return replySilent(targetResponder, '🔄 Cacabot redémarre. Réessaie après son retour.');
    const isFiveCard = boosterType === 'five';
    // Accuser réception avant toute normalisation du profil ou préparation.
    if (targetResponder.isButton?.() && !targetResponder.deferred && !targetResponder.replied) {
        try { await targetResponder.deferUpdate(); }
        catch(err) {
            if (BoosterDelivery315.isExpiredInteraction(err) || err?.code === 40060) {
                console.warn('[RegaDex] Clic de booster expiré ou déjà traité ; aucun débit.');
                return;
            }
            throw err;
        }
    }
    if (cardCatalog.length === 0) {
        const msg = `❌ Les cartes ${SET1_NAME} ne sont pas encore chargées.`;
        return targetResponder.replied || targetResponder.deferred
            ? targetResponder.followUp({ content: msg, flags: 64 })
            : replySilent(targetResponder, msg);
    }

    if (boostersEnCours.has(userId) || economyBusy315.has(isSandboxId(userId)?EPSYS_ID:userId)) {
        const msg = "⏳ Tu as déjà une ouverture de booster en cours ! Attends la fin de l'animation.";
        return targetResponder.isRepliable?.()
            ? replySilent(targetResponder, { content: msg, flags: 64 })
            : replySilent(targetResponder, msg);
    }

    let u = getOrCreateTcgUser(userId);
    let sentMsg = null;
    let gifPublishedAt = null;
    let boosterPublished = false;
    let baseline = null;
    if (isFiveCard) {
        if ((u.inventory?.fiveCardBooster || 0) <= 0) {
            const msg = "❌ Tu n'as aucun **Booster 5 cartes** dans ton inventaire (`!regadex store` pour en acheter).";
            return targetResponder.isRepliable?.()
                ? replySilent(targetResponder, { content: msg, flags: 64 })
                : replySilent(targetResponder, msg);
        }
    } else {
        const totalAvail = getTotalAvailableBoosters(u);
        if (totalAvail <= 0) {
            const payload = buildOpenPromptPayload(member, u, fromHub);
            if (targetResponder.isButton?.()) {
                const isExistingRecap = Boolean(
                    targetResponder.message?.id && (
                        boosterSessions.has(targetResponder.message.id) ||
                        targetResponder.message.embeds?.some(e =>
                            (typeof e?.title === 'string' && e.title.startsWith('📊 Récapitulatif du Booster')) ||
                            (typeof e?.title === 'string' && e.title.includes('RÉCAPITULATIF') && e.title.includes('GOD PACK'))
                        )
                    )
                );
                if (!isExistingRecap) {
                    if (!targetResponder.deferred && !targetResponder.replied) await targetResponder.deferUpdate();
                    return targetResponder.message?.flags?.has?.(MessageFlags.Ephemeral) ? targetResponder.editReply({ content: null, ...payload, attachments: [] }) : BoosterDelivery315.editPublicBoosterPanel(targetResponder.message,{ content: null, ...payload, attachments: [] });
                }
            }
            return targetResponder.isRepliable?.()
                ? replySilent(targetResponder, { ...payload, flags: 64 })
                : replySilent(targetResponder, payload);
        }
    }

    const validFocusCategories = ['Items', 'Personnages', 'Références'];

    if (focusCategory !== null && !validFocusCategories.includes(focusCategory)) {
        return replySilent(targetResponder, "❌ Catégorie Focus invalide.");
    }

    if (focusCategory && (u.inventory?.focus || 0) <= 0) {
        return replySilent(targetResponder, "❌ Tu n'as plus de charges Focus.");
    }

    if (useHalfCooldown && !canOfferHalfCooldown(u, boosterType)) {
        return replySilent(targetResponder, {
            content:
                "❌ Le demi-cooldown sélectionné n'est plus disponible.\n" +
                "Aucun booster ni aucun bonus n'a été consommé.",
            flags: 64
        });
    }

    let releaseDiscoveryLocks = null;

    boostersEnCours.add(userId);


    try {
        const gifEmbed = new EmbedBuilder()
            .setColor(0xf1c40f)
            .setAuthor({ name: `Ouverture de ${member.displayName}`, iconURL: member.displayAvatarURL({ dynamic: true }) })
            .setTitle(isFiveCard ? `🎴 Ouverture du Booster 5 Cartes ${getSetConfig(setNumber).name} en cours...` : `✨ Ouverture du Booster ${getSetConfig(setNumber).name} en cours...`);

        const files = [];
        const openingGif = setAssets[setNumber]?.openingGif;
        const openingGifName = `ouverture_set${setNumber}.gif`;
        if (openingGif && fs.existsSync(openingGif)) {
            files.push(new AttachmentBuilder(openingGif, { name: openingGifName }));
            gifEmbed.setImage(`attachment://${openingGifName}`);
        }


        if (targetResponder.isButton?.()) {
            const isExistingRecap = Boolean(
                targetResponder.message?.id && (
                    boosterSessions.has(targetResponder.message.id) ||
                    targetResponder.message.embeds?.some(e =>
                        (typeof e?.title === 'string' && e.title.startsWith('📊 Récapitulatif du Booster')) ||
                        (typeof e?.title === 'string' && e.title.includes('RÉCAPITULATIF') && e.title.includes('GOD PACK'))
                    )
                )
            );

            const canReusePublicPanel = publicFlow && !isExistingRecap &&
                targetResponder.message?.id &&
                !targetResponder.message.flags?.has?.(MessageFlags.Ephemeral);

            if (canReusePublicPanel) {
                // Le choix du Set, les bonus, le GIF et les cartes partagent le même message public.
                sentMsg = await BoosterDelivery315.editPublicBoosterPanel(targetResponder.message,{
                    content: null,
                    embeds: [gifEmbed],
                    components: [],
                    attachments: [],
                    files
                });
                gifPublishedAt = performance.now();
                cancelPanelAutoDelete(sentMsg.id);
            } else {
                if (!targetResponder.channel) {
                    throw new Error('Impossible de trouver le salon pour publier le booster.');
                }

                // Un récapitulatif ou un panneau éphémère ne doit jamais devenir le nouveau booster.
                sentMsg = await sendSilent(targetResponder.channel, { embeds: [gifEmbed], files });
                gifPublishedAt = performance.now();

                if (isExistingRecap) {
                    disableBoosterOpenButtonOnMessage(targetResponder.message).catch(() => {});
                } else if (targetResponder.message?.flags?.has?.(MessageFlags.Ephemeral)) {
                    // Le message privé ne peut pas devenir public : le retirer, sans confirmation superflue.
                    await targetResponder.deleteReply().catch(err => {if(!BoosterDelivery315.isExpiredInteraction(err)&&err?.code!==10008)console.warn('[RegaDex] Fermeture du menu privé :',err);});
                } else {
                    await targetResponder.message.delete().catch(err => {if(err?.code!==10008)console.warn('[RegaDex] Fermeture du menu :',err);});
                }
            }
        } else if (targetResponder.isRepliable?.()) {
            if (targetResponder.deferred || targetResponder.replied) {
                sentMsg = await targetResponder.followUp(
                    withSilent({
                        embeds: [gifEmbed],
                        files
                    })
                );
                gifPublishedAt = performance.now();
            } else {
                await targetResponder.reply(
                    withSilent({
                        embeds: [gifEmbed],
                        files
                    })
                );
                gifPublishedAt = performance.now();
                sentMsg = await targetResponder.fetchReply();
            }

        } else {
            sentMsg = await targetResponder.reply(
                withSilent({
                    embeds: [gifEmbed],
                    files
                })
            );
            gifPublishedAt = performance.now();
        }

        if (!sentMsg?.id) {
            throw new Error(
                'Impossible de confirmer la création du message du booster.'
            );
        }

        if (!isSandboxId(userId)) {
            const data = getStoreData();
            data.pendingBoosterAnimations ??= {};
            data.pendingBoosterAnimations[sentMsg.id] = { userId, channelId: sentMsg.channelId };
            await tcgBridge.saveAll();
        }
        // Le GIF est déjà visible pendant le nettoyage et la sauvegarde du marqueur.
        // Attendre uniquement le temps restant, sans contourner la sauvegarde.
        const gifRemainingMs = Math.max(0, BOOSTER_GIF_DELAY_MS - (performance.now() - (gifPublishedAt ?? performance.now())));
        if (!boosterShutdown && gifRemainingMs > 0) {
            await new Promise(resolve => setTimeout(resolve, gifRemainingMs));
        }
        if (boosterShutdown) throw new Error('Redémarrage en cours');
        const live = getOrCreateTcgUser(userId);
        if (isFiveCard ? (live.inventory?.fiveCardBooster || 0) <= 0 : getTotalAvailableBoosters(live) <= 0) {
            throw new Error('Booster indisponible après animation.');
        }
        if (focusCategory && (live.inventory?.focus || 0) <= 0) throw new Error('Focus indisponible.');
        baseline = structuredClone(live);
        u = structuredClone(baseline);

        if (isFiveCard) {
            u.inventory.fiveCardBooster -= 1;
        } else {
            // Ordre : gratuit -> hebdo -> communautaire -> festif -> maître -> inventaire
            if (u.freeBoosters > 0) {
                const wasFull = u.freeBoosters >= getMaxFreeBoosters(u);
                u.freeBoosters -= 1;
                if (wasFull) {
                    u.lastFreeRechargeAt = Date.now();
                    u.currentRechargeMs = BOOSTER_COOLDOWN_MS;
                }
            } else if ((u.inventory.weeklyBooster || 0) > 0) {
                u.inventory.weeklyBooster -= 1;
            } else if ((u.inventory.communityBooster || 0) > 0) {
                u.inventory.communityBooster -= 1;
            } else if (u.inventory.festiveBooster > 0) {
                u.inventory.festiveBooster -= 1;
            } else if ((u.inventory.masterBooster || 0) > 0) {
                u.inventory.masterBooster -= 1;
            } else {
                u.inventory.booster -= 1;
            }
        }

        // Demi-cooldown sélectionné avant ouverture ou déjà armé manuellement.
        let halfCdUsed = false;

        const halfCooldownArmed = Boolean(u.activeBonuses.halfCooldown);

        const halfCooldownAvailable =
            halfCooldownArmed ||
            (
                useHalfCooldown &&
                (u.inventory?.halfCooldown || 0) > 0
            );

        if (
            halfCooldownAvailable &&
            u.freeBoosters < getMaxFreeBoosters(u) &&
            u.currentRechargeMs !== HALF_COOLDOWN_MS
        ) {
            if (halfCooldownArmed) {
                // Charge déjà débitée lors de l'activation manuelle.
                u.activeBonuses.halfCooldown = false;
            } else {
                // Charge sélectionnée dans le menu de préouverture.
                u.inventory.halfCooldown -= 1;
            }

            halfCdUsed = true;

            const now = Date.now();
            const currentRechargeMs =
                u.currentRechargeMs || BOOSTER_COOLDOWN_MS;

            const remaining = Math.max(
                0,
                (u.lastFreeRechargeAt + currentRechargeMs) - now
            );

            u.currentRechargeMs = HALF_COOLDOWN_MS;

            u.lastFreeRechargeAt = now - Math.max(
                0,
                HALF_COOLDOWN_MS - Math.ceil(remaining / 2)
            );
        }

        // Seconde Chance : consommée sur ce booster uniquement.
        const secondChanceArmed = Boolean(u.activeBonuses.secondChance);
        u.activeBonuses.secondChance = false;

        // Tirage des cartes (3 ou 5), avec Focus facultatif.
        const cardCount = isFiveCard ? 5 : 3;

        const draw = drawBoosterCards(
            u,
            userId,
            member,
            setNumber,
            cardCount,
            focusCategory
        );

        if (!draw?.cards || draw.cards.length !== cardCount) {
            throw new Error(
                `Tirage incomplet : ${draw?.cards?.length || 0}/${cardCount} cartes.`
            );
        }

        // Ne jamais publier un Focus contenant une carte imposée
        // hors catégorie : l'appelant restaure les ressources.
        if (focusCategory && draw.cards.some(c => c.category !== focusCategory)) {
            throw new Error(
                'Focus incompatible avec une garantie hors catégorie : ' +
                'ouverture annulée avant publication.'
            );
        }

        // Un Booster Chanceux ne doit jamais produire
        // de Commune, y compris lorsqu'une carte est
        // imposée par une garantie administrative.
        // Le God Pack est exempté : il ne consomme pas
        // le bonus Chanceux.
        if (
            !draw.isGodPack &&
            u.activeBonuses?.luckyBooster &&
            draw.cards.some(c => c.rarity === 'Commune')
        ) {
            throw new Error(
                'Tirage incompatible avec le Booster Chanceux : ' +
                'une carte Commune a été imposée.'
            );
        }

        // Réserver la charge Focus avant publication.
        // Si l'envoi du booster échoue, le snapshot restaurera
        // automatiquement cette charge avec les autres ressources.
        const focusUsed = Boolean(focusCategory);

        if (focusUsed) {
            if (
                !Number.isSafeInteger(u.inventory?.focus) ||
                u.inventory.focus <= 0
            ) {
                throw new Error(
                    'Charge Focus indisponible au moment du tirage.'
                );
            }

            u.inventory.focus -= 1;
        }

        // Le bonus Chanceux est désarmé uniquement
        // si le tirage n'est pas un God Pack.
        if (!draw.isGodPack) {
            u.activeBonuses.luckyBooster = false;
        }

        // Rendre Seconde Chance si aucune Commune n'a été tirée.
        if (secondChanceArmed && !draw.cards.some(c => c.rarity === 'Commune')) {
            u.inventory.secondChance = (u.inventory.secondChance || 0) + 1;
        }

        let firstDiscoveryFlags = draw.cards.map(() => false);
        let firstDiscoveryPoints = 0;
        if (!isSandboxId(userId)) {
            initializeFirstDiscoveryRegistry();
            releaseDiscoveryLocks = await acquireFirstDiscoveryLocks(draw.cards.map(card => card.id));
            const registry = getStoreData().firstDiscoveryRegistry;
            const claimedInPack = new Set();
            firstDiscoveryFlags = draw.cards.map(card => {
                if (registry[card.id] || claimedInPack.has(card.id)) return false;
                claimedInPack.add(card.id);
                const points = getFirstDiscoveryBonus(card);
                firstDiscoveryPoints += points;
                return points > 0;
            });
        }

        const isNewFlags = [];
        let duplicatesInPack = 0;
        for (const card of draw.cards) {
            const before = u.cards[card.id] || 0;
            u.cards[card.id] = before + 1;
            if (before === 0) {
                isNewFlags.push(true);
            } else {
                isNewFlags.push(false);
                duplicatesInPack++;
            }
        }

        const ptsEarned = POINTS_PER_BOOSTER + firstDiscoveryPoints;
        u.points += ptsEarned;

        // Un seul booster ouvert = une seule ouverture comptabilisée.
        u.stats.boostersOpened = (u.stats.boostersOpened || 0) + 1;

        if (!u.stats.boostersBySet) u.stats.boostersBySet = {};

        // [SET 2] Remplacer DEFAULT_SET_NUMBER par le setNumber du booster ouvert
        u.stats.boostersBySet[String(setNumber)] =
            (u.stats.boostersBySet[String(setNumber)] || 0) + 1;

        u.stats.duplicatesObtained =
            (u.stats.duplicatesObtained || 0) + duplicatesInPack;

        // Les récompenses de complétion seront calculées et attribuées
        // uniquement après confirmation de la publication du booster.
        // Cela évite de débloquer un palier pour une ouverture
        // dont le message Discord n'a pas pu être créé.
        let milestoneInfo = {
            unlocked: [],
            totalBonusPts: 0,
            masteredSets: []
        };

        // Les événements externes seront déclenchés après confirmation
        // de la publication du message d'ouverture.
        // On prépare uniquement les données nécessaires.
        const boosterQuestEvents = [
            { type: 'open_boosters', amount: 1 },
            { type: 'pull_holo', amount: draw.cards.filter(c=>c.isHolo).length }
        ];

        for (const c of draw.cards) {
            if (c.rarity === 'Rare') {
                boosterQuestEvents.push({
                    type: 'pull_rare',
                    amount: 1
                });
            } else if (c.rarity === 'Épique') {
                boosterQuestEvents.push({
                    type: 'pull_epic',
                    amount: 1
                });
            } else if (c.rarity === 'Légendaire') {
                boosterQuestEvents.push({
                    type: 'pull_legendary',
                    amount: 1
                });
            } else if (c.rarity === 'Full Art') {
                boosterQuestEvents.push({
                    type: 'pull_fullart',
                    amount: 1
                });
            }
        }

        const session = {
            userId,
            cards: draw.cards,
            setNumber,
            isNewFlags,
            firstDiscoveryFlags,
            ptsEarned,
            boosterSequence: u.stats.boostersOpened,
            unlockedMilestones: milestoneInfo.unlocked,
            milestoneBonusPts: milestoneInfo.totalBonusPts,
            pendingMasterSets: milestoneInfo.masteredSets || [],
            milestoneAnnounced: false,
            milestoneTimer: null,
            luckyUsed: draw.luckyUsed,
            pityUsed: draw.pityUsed,
            fiveCardUsed: isFiveCard,
            focusUsed: Boolean(focusCategory),
            focusCategory: focusCategory || null,
            isGodPack: Boolean(draw.isGodPack),
            godBoostUsed: Boolean(draw.godBoostUsed),
            halfCdUsed,
            secondChanceAvailable: secondChanceArmed && draw.cards.some(c => c.rarity === 'Commune'),
            secondChanceUsed: false,
            triggeredNextPity: draw.triggeredNextPity,
            fromHub: Boolean(fromHub),
            step: 0,
            hasReachedRecap: false,
            skipUsed: false,
            pantheonSent: false,
            pantheonReceiptVersion: 1,
            pantheonRecoveryOnly: false,
            recapBuffer: null,
            recapTheme: null,
            inspectTimeout: null,
            card3AutoRecapTimer: null,
            gifTimeout: null,
            message: sentMsg
        };
        // Les ressources restent intactes tant que la première carte n'est pas affichée.
        const firstPayload = buildBoosterCardEmbed(member, session, 0);
        if (!firstPayload.files?.length) throw new Error('Image de la première carte indisponible.');
        if (boosterShutdown) throw new Error('Redémarrage en cours');
        await sentMsg.edit({ ...firstPayload, attachments: [] });
        const current = getOrCreateTcgUser(userId);
        // Appliquer uniquement les changements du tirage, sans écraser les autres gains.
        for (const field of ['cards','inventory','stats']) applyBoosterChanges(current[field], baseline[field], u[field]);
        for (const field of ['points','freeBoosters']) current[field] = (current[field] || 0) + (u[field] - baseline[field]);
        for (const field of ['lastFreeRechargeAt','currentRechargeMs','pityRare']) {
            if (u[field] !== baseline[field]) current[field] = u[field];
        }
        for (const field of Object.keys(u.activeBonuses)) {
            if (u.activeBonuses[field] !== baseline.activeBonuses[field]) current.activeBonuses[field] = u.activeBonuses[field];
        }
        u = current;
        boosterPublished = true;
        if (!isSandboxId(userId)) delete getStoreData().pendingBoosterAnimations?.[sentMsg.id];
        session.boosterSequence = u.stats.boostersOpened;
        if (!isSandboxId(userId)) {
          try {
            P315.stat(u,'pointsGained',ptsEarned); P315.stat(u,'boosters'); P315.stat(u,'cards',draw.cards.length);
            wrappedRecordDraws315(u,draw.cards,{godpack:Boolean(draw.isGodPack),setNumber});
            const acq=P315.acquire(u,draw.cards,getCardByIdAny,'booster');
            const fidelity=P315.fidelity(u,parisDateKey(),Date.now(),cardCatalog.filter(c=>c.isSecret && isSetAccessible(c.setNumber,false)));
            if(fidelity.secret)auditEconomy315('secret-fidelity',userId,{messageId:sentMsg.id,cardId:fidelity.secret.id});
            const quests=progress315(userId,u,[...boosterQuestEvents,{type:'new_cards',amount:acq.newCount}]);
            session.personalDiscoveries315=acq.discoveries;
            session.progress315Notes=[...acq.notes,...fidelity.notes,...quests.notes];
            session.completed315=acq.completed;
            session.ptsEarned+=acq.points+fidelity.points+quests.points;
            if(fidelity.secret&&Number(fidelity.secret.setNumber)!==Number(setNumber))session.secret315Set=fidelity.secret.setNumber;
            void notifyWishlistDuplicates315(client,userId,draw.cards.filter(c=>(u.cards[c.id]||0)>1),member.displayName).catch(console.error);
          } catch(error) {console.error('[RegaDex] Progression 3.15 après ouverture :',error);}
        }
        // La bourse ne bouge qu'après un vrai tirage public, jamais lors des tests !tcgx.
        if (!isSandboxId(userId)) {
            for (const card of draw.cards) {
                if (!card.isSecret && !card.isPerso) {
                    const marketState = getMarketEntry(card).entry;
                    marketState.pulls = (marketState.pulls || 0) + 1;
                }
            }
        }
        // Le bonus ×10 est consommé par le premier God Pack obtenu,
        // mais uniquement après confirmation de sa publication.
        if (draw.isGodPack && draw.godBoostUsed && !isSandboxId(userId)) {
            u.activeBonuses.godPackBoostUntil = 0;
        }
        if (releaseDiscoveryLocks) {
            const registry = getStoreData().firstDiscoveryRegistry;
            for (let index = 0; index < draw.cards.length; index++) {
                if (firstDiscoveryFlags[index] && !registry[draw.cards[index].id]) {
                    registry[draw.cards[index].id] = { userId, timestamp: Date.now(), messageId: sentMsg.id };
                }
            }
            releaseDiscoveryLocks();
            releaseDiscoveryLocks = null;
            try { tcgBridge.demanderSauvegarde(); } catch (saveError) { console.error('[RegaDex] Sauvegarde du registre de première découverte échouée :', saveError); }
        }

        // La charge Focus a déjà été réservée avant publication.
        // Elle est maintenant définitivement affectée à ce booster.
        // Aucun second débit n'est nécessaire.

        // Le message du booster est publié.
        // Les erreurs des traitements secondaires ne doivent plus
        // empêcher la création de la session d'ouverture.

        const guaranteesToConsume = draw.consumedGuaranteeCards || [];

        if (guaranteesToConsume.length > 0) {
            try {
                consumeNextBoosterGuarantees(
                    userId,
                    guaranteesToConsume
                );
            } catch (guaranteeError) {
                console.error(
                    `[RegaDex] Erreur de validation des garanties pour ${userId} :`,
                    guaranteeError
                );
            }
        }

        // Les récompenses de complétion sont indépendantes
        // de l'affichage des cartes du booster.
        try {
            milestoneInfo = checkAndGrantCompletionMilestones(
                userId,
                setNumber
            );
        } catch (milestoneError) {
            console.error(
                `[RegaDex] Erreur de complétion après ouverture pour ${userId} :`,
                milestoneError
            );
        }

        // Une erreur de demande de sauvegarde ne doit pas
        // bloquer la navigation dans un booster déjà publié.
        if (!isSandboxId(userId)) {
            try {
                tcgBridge.demanderSauvegarde();
            } catch (saveError) {
                console.error(
                    `[RegaDex] Erreur de sauvegarde après ouverture pour ${userId} :`,
                    saveError
                );
            }
        }

        if(session.secret315Set){const extra=checkAndGrantCompletionMilestones(userId,session.secret315Set);milestoneInfo.unlocked.push(...extra.unlocked);milestoneInfo.totalBonusPts+=extra.totalBonusPts;milestoneInfo.masteredSets.push(...extra.masteredSets);}
        session.unlockedMilestones = milestoneInfo.unlocked;
        session.milestoneBonusPts = milestoneInfo.totalBonusPts;
        session.pendingMasterSets = milestoneInfo.masteredSets || [];
        cancelPanelAutoDelete(sentMsg.id);
        boosterSessions.set(sentMsg.id, session);
        persistBoosterSession(session);
        if (!isSandboxId(userId)) {
            auditEconomy315('booster',userId,{messageId:sentMsg.id,setNumber,cards:draw.cards.map(c=>c.id),godPack:Boolean(draw.isGodPack),points:u.points,gems:u.gems});
            auditBalance315(userId,u);
            try { await tcgBridge.saveAll(); } catch(error) { console.error('[RegaDex] Sauvegarde booster après publication',error);tcgBridge.demanderSauvegarde(); }
        }
        boostersEnCours.delete(userId);
        scheduleBoosterInspectTimeout(member, session);
        // La session existe désormais et le booster est publié.
        // Les événements externes ne doivent pas interrompre
        // l'ouverture si l'un de leurs traitements échoue.
        if (!isSandboxId(userId)) {
            // Les erreurs du Battle Pass, synchrones ou
            // asynchrones, ne doivent pas interrompre le booster.
            const trackBoosterBattlePass = (type, amount) => {
                try {
                    const result = tcgBridge.trackBattlePassProgress(
                        userId,
                        type,
                        amount
                    );

                    Promise.resolve(result).catch(err => {
                        console.error(
                            `[RegaDex] Erreur Battle Pass ${type} pour ${userId} :`,
                            err
                        );
                    });
                } catch (err) {
                    console.error(
                        `[RegaDex] Erreur Battle Pass ${type} pour ${userId} :`,
                        err
                    );
                }
            };

            trackBoosterBattlePass('tcg_booster', 1);

            if (duplicatesInPack > 0) {
                trackBoosterBattlePass(
                    'tcg_doublon',
                    duplicatesInPack
                );
            }

            // L'ouverture du booster ne doit jamais attendre
            // la fin des appels Discord de la quête communautaire.
            // La progression est lancée immédiatement, mais
            // sa finalisation ne bloque pas l'animation.
            try {
                void progressCommunityQuest(
                    client,
                    boosterQuestEvents,
                    userId
                ).catch(err => {
                    console.error(
                        `[RegaDex] Erreur de progression communautaire pour ${userId} :`,
                        err
                    );
                });
            } catch (err) {
                console.error(
                    `[RegaDex] Impossible de lancer la progression communautaire pour ${userId} :`,
                    err
                );
            }

            try {
                const data = getStoreData();

                if (data.notifs?.[userId]) {
                    armerNotifBooster(userId, client);
                }
            } catch (err) {
                console.error(
                    `[RegaDex] Erreur de notification booster pour ${userId} :`,
                    err
                );
            }
        }

        if (!isSandboxId(userId)) {
            recordRecentOpeningTcg({
                userId,
                displayName: member?.displayName || member?.user?.username || userId,
                channelId: sentMsg.channelId,
                messageId: sentMsg.id,
                timestamp: Date.now(),
                setNumber,

                isGodPack: Boolean(draw.isGodPack),
                luckyUsed: Boolean(draw.luckyUsed),
                pityUsed: Boolean(draw.pityUsed),

                // Informations sur le Focus utilisé.
                focusUsed: Boolean(focusCategory),
                focusCategory: focusCategory || null,
                focusChargesConsumed: focusCategory ? 1 : 0,

                // Récompenses obtenues lors de cette ouverture.
                pointsEarned: session.ptsEarned,
                duplicatesObtained: duplicatesInPack,

                cards: draw.cards.map((c, idx) => ({
                    id: c.id,
                    name: c.name,
                    rarity: c.rarity,
                    isHolo: Boolean(c.isHolo),
                    isNew: Boolean(isNewFlags[idx]),
                    firstDiscovery: Boolean(firstDiscoveryFlags[idx]),

                    // Montant réellement attribué au doublon.
                    duplicatePoints: 0
                }))
            });
        }

        // Si un palier a été franchi et que le récapitulatif n'est pas affiché sous 2 minutes, mention discrète dans le salon
        if (session.unlockedMilestones.length > 0 && sentMsg?.channel) {
            session.milestoneTimer = setTimeout(async () => {
                session.milestoneTimer = null;
                if (session.milestoneAnnounced) return;
                session.milestoneAnnounced = true;
                const latestU = getOrCreateTcgUser(userId);
                const labels = session.unlockedMilestones.map(m => `**${m.pct}%** (+${m.reward} pts)`).join(', ');
                await sendSilent(
                    sentMsg.channel,
                    `🏆 <@${userId}>, bravo ! Tu as atteint ${session.unlockedMilestones.length > 1 ? 'les paliers' : 'le palier'} ${labels} de complétion du **${getSetConfig(session.setNumber || DEFAULT_SET_NUMBER).name}** *(Nouveau solde : **${latestU.points} pts**)* !`
                ).catch(() => {});
            }, 2 * 60 * 1000);
            session.milestoneTimer.unref?.();
        }

        // Libérer le buffer image du récap après 15 min, et la session après 2h
        const recapCleanTimer = setTimeout(() => {
            session.recapBuffer = null;
        }, 15 * 60 * 1000);
        recapCleanTimer.unref?.();

        const sessionExpireTimer = setTimeout(() => {
            if (session.gifTimeout) {
                clearTimeout(session.gifTimeout);
                session.gifTimeout = null;
            }
            if (session.milestoneTimer) {
                clearTimeout(session.milestoneTimer);
                session.milestoneTimer = null;
            }
            clearCard3AutoRecapTimer(session);
            clearBoosterInspectTimeout(session);
            session.recapBuffer = null;
            boosterSessions.delete(sentMsg.id);
            if (!isSandboxId(userId)) delete getStoreData().savedBoosterSessions?.[sentMsg.id];
        }, 2 * 60 * 60 * 1000);
        sessionExpireTimer.unref?.();


    } catch (err) {
        boostersEnCours.delete(userId);

        console.error(
            `[RegaDex] Erreur d'ouverture du booster pour ${userId} :`,
            err
        );

        if (releaseDiscoveryLocks) { releaseDiscoveryLocks(); releaseDiscoveryLocks = null; }

        if (!boosterPublished && sentMsg) {
            if (!isSandboxId(userId)) {
                delete getStoreData().pendingBoosterAnimations?.[sentMsg.id];
                tcgBridge.demanderSauvegarde();
            }
            await publishBoosterAbort(sentMsg, boosterShutdown);
            return;
        }
        const errorMessage = !boosterPublished
            ? "❌ L'ouverture de ton booster a échoué.\n" +
              "Tes ressources ont été restaurées. " +
              "Tu peux réessayer."
            : "⚠️ Une erreur est survenue après la publication de ton booster.\n" +
              "Ne relance pas immédiatement l'ouverture : " +
              "vérifie ton inventaire et contacte un administrateur " +
              "si le récapitulatif ne s'affiche pas.";

        try {
            await BoosterDelivery315.notifyBoosterError(targetResponder,errorMessage,userId,sendSilent);
        } catch (notificationError) {
            console.error(
                `[RegaDex] Impossible de signaler l'erreur d'ouverture pour ${userId} :`,
                notificationError
            );
        }
    }

}

// ==========================================
//   AFFICHAGE CLASSEUR & CARTE & FLEX
// ==========================================

function buildBinderComponents(ownerId, viewerId, options, totalPages, ownerTheme = 'B') {
    const { setNumber = DEFAULT_SET_NUMBER, category, perPageMode, page, sortMode, rarityFilter = 'all', fromHub = false } = options;
    const isPersoView = category === 'perso';
    const ownedMode = normalizeBinderOwnedMode(options.ownedMode ?? options.ownedOnly);
    const hubFlag = fromHub ? '1' : '0';
    const ownedFlag = ownedMode;

    const effectiveSort = (isPersoView && sortMode === 'rarity')
        ? 'number'
        : ((rarityFilter !== 'all' && sortMode === 'rarity') ? 'number' : sortMode);
    const setCfg = getSetConfig(setNumber);
    const setCardsAll = getSetCatalog(setNumber, isSandboxId(ownerId));
    const countCat = (cat) => setCardsAll.filter(c => c.category === cat).length;

    const uOwner = getOrCreateTcgUser(ownerId);
    const ownedPersoCount = persoCatalog.filter(c => (uOwner.cards?.[c.id] || 0) > 0).length;
    const catOptions = [
        { label: `Complet ${setCfg.name} (${setCardsAll.length} cartes)`, value: 'complet', emoji: '📚', default: category === 'complet' },
        { label: `Items (${countCat('Items')} cartes)`, value: 'Items', emoji: '🧰', default: category === 'Items' },
        { label: `Personnages (${countCat('Personnages')} cartes)`, value: 'Personnages', emoji: '🧑', default: category === 'Personnages' },
        { label: `Références (${countCat('Références')} cartes)`, value: 'Références', emoji: '🎬', default: category === 'Références' }
    ];
    if (ownedPersoCount > 0 || isPersoView) {
        catOptions.push({
            label: `Cartes Perso (${ownedPersoCount} carte${ownedPersoCount > 1 ? 's' : ''})`,
            value: 'perso',
            emoji: '🌟',
            default: isPersoView
        });
    }

    const catMenu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:bcat:${ownerId}:${viewerId}:${perPageMode}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
        .setPlaceholder('Choisir un classeur...')
        .addOptions(catOptions);

    const nextPerPage = perPageMode === '4' ? '18' : (perPageMode === '18' ? '36' : (perPageMode === '36' ? 'all' : '4'));
    const sizeLabel = perPageMode === 'all' ? (Number(setNumber)===2?String(options.displayedCount??112):'All') : perPageMode;
    const availableRarityOrder = BINDER_RARITY_ORDER.filter(code => code !== 'S' || setCardsAll.some(c => c.rarity === 'Secrète' && (uOwner.cards?.[c.id] || 0) > 0));
    const rIdx = availableRarityOrder.indexOf(rarityFilter);
    const nextRarity = availableRarityOrder[(rIdx === -1 ? 0 : rIdx + 1) % availableRarityOrder.length];
    const rBtn = BINDER_RARITY_BTN[rarityFilter] || BINDER_RARITY_BTN.all;
    const canSortByRarity = rarityFilter === 'all';
    const nextSort = canSortByRarity
        ? (effectiveSort === 'number' ? 'rarity' : (effectiveSort === 'rarity' ? 'quantity' : 'number'))
        : (effectiveSort === 'number' ? 'quantity' : 'number');
    const currentSortLabel = effectiveSort === 'rarity'
        ? 'Tri : Rareté'
        : (effectiveSort === 'quantity' ? 'Tri : Quantité' : 'Tri : Numéro');
    const canInspect = canControlTcgOwner(viewerId, ownerId);

    const navRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:bnav:prev:${ownerId}:${viewerId}:${category}:${perPageMode}:${page}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page <= 0)
    );

    if (perPageMode !== 'all' || totalPages>1) {
        navRow.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:bpage:${ownerId}:${viewerId}:${category}:${perPageMode}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
                .setLabel(`Page ${page + 1}/${totalPages}`)
                .setEmoji('🔢')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(totalPages <= 1)
        );
    }

    if (isSandboxId(ownerId) || getPublicSets().length > 1) {
        const nextSet = setNumber === 1 ? 2 : 1;
        navRow.addComponents(new ButtonBuilder()
            .setCustomId(`tcg:bset:${ownerId}:${viewerId}:${nextSet}:${hubFlag}`)
            .setLabel(`Set ${setNumber}`)
            .setEmoji(setNumber === 2 ? '💀' : '📺')
            .setStyle(ButtonStyle.Primary));
    }

    navRow.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:bnav:next:${ownerId}:${viewerId}:${category}:${perPageMode}:${page}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page >= totalPages - 1),
        new ButtonBuilder()
            .setCustomId(`tcg:bsize:${ownerId}:${viewerId}:${category}:${nextPerPage}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setLabel(`Grille : ${sizeLabel}`)
            .setEmoji('📐')
            .setStyle(ButtonStyle.Secondary)
    );

    const nextOwnedMode = ownedMode === '0' ? '1' : (ownedMode === '1' ? '2' : '0');
    const ownedBtnCfg = ownedMode === '2'
        ? { label: 'Affichage : Doublons', emoji: '🔁', style: ButtonStyle.Success }
        : (ownedMode === '1'
            ? { label: 'Affichage : Possédées', emoji: '✅', style: ButtonStyle.Primary }
            : { label: 'Affichage : Tout', emoji: '👁️', style: ButtonStyle.Secondary });

    const persoSortNext = effectiveSort === 'number' ? 'quantity' : 'number';
    const oldFilterRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:bowned:${ownerId}:${viewerId}:${category}:${perPageMode}:${effectiveSort}:${rarityFilter}:${hubFlag}:${nextOwnedMode}:${setNumber}`)
            .setLabel(ownedBtnCfg.label)
            .setEmoji(ownedBtnCfg.emoji)
            .setStyle(ownedBtnCfg.style)
            .setDisabled(isPersoView),
        new ButtonBuilder()
            .setCustomId(`tcg:brarity:${ownerId}:${viewerId}:${category}:${perPageMode}:${nextRarity}:${nextRarity !== 'all' && effectiveSort === 'rarity' ? 'number' : effectiveSort}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setLabel(rBtn.label)
            .setEmoji(rBtn.emoji)
            .setStyle(rBtn.style)
            .setDisabled(isPersoView),
        new ButtonBuilder()
            .setCustomId(`tcg:bsort:${ownerId}:${viewerId}:${category}:${perPageMode}:${page}:${isPersoView ? persoSortNext : nextSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setLabel(currentSortLabel)
            .setEmoji('🔀')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:btheme:${ownerId}:${viewerId}:${category}:${perPageMode}:${page}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setLabel(ownerTheme === 'W' ? 'Mode Clair' : 'Mode Nuit')
            .setEmoji(ownerTheme === 'W' ? '☀️' : '🌙')
            .setStyle(ButtonStyle.Secondary)
    );

    const filterOptions=[];
    if(!isPersoView){
        for(const [value,label] of [['0','Tout'],['1','Possédées'],['2','Doublons']])filterOptions.push({label:'Affichage : '+label,value:'owned:'+value,description:ownedMode===value?'Actuel':'Changer l’affichage'});
        for(const code of availableRarityOrder)filterOptions.push({label:'Rareté : '+(BINDER_RARITY_CODES[code]||'Toutes'),value:'rarity:'+code,description:rarityFilter===code?'Actuel':'Filtrer'});
    }
    for(const [value,label] of [['number','Numéro'],['rarity','Rareté'],['quantity','Quantité']])if(value!=='rarity'||!isPersoView&&rarityFilter==='all')filterOptions.push({label:'Tri : '+label,value:'sort:'+value,description:effectiveSort===value?'Actuel':'Changer le tri'});
    if(canInspect)for(const [value,label] of [['W','Mode clair'],['B','Mode nuit']])filterOptions.push({label,value:'theme:'+value,description:ownerTheme===value?'Actuel':'Changer le thème'});
    const filterRow=row315(new StringSelectMenuBuilder().setCustomId(`tcg:bfilters:${ownerId}:${viewerId}:${category}:${perPageMode}:${page}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`).setPlaceholder('Affichage · Rareté · Tri · Thème').addOptions(filterOptions));
    const bottomRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:binspect:${ownerId}:${viewerId}:${category}:${perPageMode}:${page}:${effectiveSort}:${rarityFilter}:${hubFlag}:${ownedFlag}:${setNumber}`)
            .setLabel('Inspecter')
            .setEmoji('🔎')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!canInspect),
        new ButtonBuilder()
            .setCustomId(`tcg:recyclehub:${viewerId}`)
            .setLabel('Recycler / gemmes')
            .setEmoji('♻️')
            .setStyle(ButtonStyle.Success),
        btn315(viewerId,'collections:'+binderContext315(ownerId,{...options,sortMode:effectiveSort,ownedMode}),'Collections thématiques','📚'),
        buildAccueilButton(viewerId),
        buildCloseButton(viewerId)
    );

    return [
        new ActionRowBuilder().addComponents(catMenu),
        navRow,
        filterRow,
        bottomRow
    ];
}

async function buildBinderReplyPayload(ownerMember, viewerId, options = {}, previewUser = null) {
    const ownerUser = ownerMember.user || ownerMember;
    const u = previewUser || getOrCreateTcgUser(ownerMember.id);
    const rawPerPage = options.perPageMode || '18';
    const isPersoCat = options.category === 'perso';
    const requestedRarity = isPersoCat ? 'all' : (BINDER_RARITY_CODES[options.rarityFilter] !== undefined ? options.rarityFilter : 'all');
    const hasOwnedSecret = Object.entries(u.cards || {}).some(([id, qty]) => id.startsWith('2-S') && Number(qty) > 0);
    const rarityFilter = requestedRarity === 'S' && (!isSetAccessible(2, isSandboxId(ownerMember.id)) || !hasOwnedSecret) ? 'all' : requestedRarity;
    const rawSort = options.sortMode || 'number';
    const ownedMode = isPersoCat ? '0' : normalizeBinderOwnedMode(options.ownedMode ?? options.ownedOnly);
    const opts = {
        setNumber: options.setNumber || (isSandboxId(ownerMember.id) ? tcgxBinderSetNumber : DEFAULT_SET_NUMBER), // [SET 2]
        category: options.category || 'complet',
        perPageMode: rawPerPage === '9' ? '4' : rawPerPage,
        page: options.page || 0,
        sortMode: (isPersoCat && rawSort === 'rarity') ? 'number' : ((rarityFilter !== 'all' && rawSort === 'rarity') ? 'number' : rawSort),
        rarityFilter,
        ownedMode,
        fromHub: Boolean(options.fromHub)
    };

    const rendered = await renderBinderCanvas(ownerMember, u, opts);
    opts.page = rendered.safePage;
    opts.displayedCount=rendered.displayedCount;
    const rarityLabel = BINDER_RARITY_CODES[opts.rarityFilter];
    const ownedTag = opts.ownedMode === '2' ? ' *(Doublons x2+)*' : (opts.ownedMode === '1' ? ' *(Possédées)*' : '');
    const catTitle = isPersoCat ? 'Cartes Perso' : (opts.category === 'complet' ? getSetConfig(opts.setNumber).name : opts.category);
    const countTxt = isPersoCat
        ? `**${rendered.ownedInView}** carte${rendered.ownedInView > 1 ? 's' : ''}`
        : `**${rendered.ownedInView}/${rendered.totalInView}** cartes`;

    const embed = new EmbedBuilder()
        .setColor(u.theme === 'W' ? 0xecf0f1 : 0x2c3e50)
        .setAuthor({ name: `Classeur de ${ownerMember.displayName || ownerUser.username}`, iconURL: serverAvatarURL(ownerMember,{ dynamic: true }) })
        .setDescription(
            `📖 **${catTitle}**` +
            `${rarityLabel ? ` • 💎 **${rarityLabel}**` : ''}` +
            `${ownedTag} • ${countTxt} • Tri : **${opts.sortMode === 'rarity' ? 'Rareté' : (opts.sortMode === 'quantity' ? 'Quantité' : 'Numéro')}**`
        )
        .setImage('attachment://regadex_classeur.jpg')
        .setFooter({ text: `Page ${rendered.safePage + 1}/${rendered.totalPages} • Mode ${u.theme === 'W' ? 'Clair (W)' : 'Nuit (B)'} • Classeur d'un membre : !classeur @membre` });

    return {
        embeds: [embed],
        files: [new AttachmentBuilder(rendered.buffer, { name: 'regadex_classeur.jpg' })],
        components: buildBinderComponents(ownerMember.id, viewerId, opts, rendered.totalPages, u.theme)
    };
}

function buildBinderInspectPayload(card, ownerId, viewerId, binderMsgId) {
    const meta = RARITY_META[card.rarity] || RARITY_META['Commune'];
    const u = getOrCreateTcgUser(ownerId);
    const qty = u.cards?.[card.id] || 0;
    const isAlreadyFlex = u.favoriteCardId === card.id;

    let extraLines = '';
    if (card.holoCounterpartId && (u.cards?.[card.holoCounterpartId] || 0) > 0) {
        extraLines += `\n✨ **Version Holographique :** \`${card.holoCounterpartId}\` *(x${u.cards[card.holoCounterpartId]})*`;
    } else if (card.baseCounterpartId && (u.cards?.[card.baseCounterpartId] || 0) > 0) {
        extraLines += `\n🃏 **Version Classique :** \`${card.baseCounterpartId}\` *(x${u.cards[card.baseCounterpartId]})*`;
    }
    if (card.negativeCounterpartId && (u.cards?.[card.negativeCounterpartId] || 0) > 0) {
        extraLines += `\n🕳️ **Version Négative :** \`${card.negativeCounterpartId}\` *(x${u.cards[card.negativeCounterpartId]})*`;
    }

    const rarityDesc = card.isPerso
        ? `🌟 **Rareté :** **${card.rarity}** *(Unique & Non échangeable)*`
        : `✨ **Rareté :** **${card.rarity}**${card.isHolo ? ' *(Holographique — 2× plus rare)*' : ''}`;

    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(`${meta.emoji} ${card.id} — ${card.name}`)
        .setDescription(
            `📁 **Catégorie :** ${card.category}\n` +
            `${rarityDesc}\n` +
            `📦 **Dans ton RegaDex :** \`x${qty}\`` +
            (isMarketListed(card) ? `\n💎 **Marché :** ${quoteMarketCard(card).entry.stock > 0 ? `${quoteMarketCard(card).price} gemmes · stock ${quoteMarketCard(card).entry.stock}/${MARKET_STOCK_LIMIT}` : 'Rupture de stock'}` : '') +
            extraLines
        )
        .setImage('attachment://carte_regadex.png')
        .setFooter({ text: card.isPerso ? 'RegaDex • Cartes Perso • Inspection depuis le classeur' : `RegaDex ${getSetConfig(card.setNumber || DEFAULT_SET_NUMBER).name} • Inspection depuis le classeur` });

    const files = [];
    if (card.filePath && fs.existsSync(card.filePath)) {
        files.push(new AttachmentBuilder(card.filePath, { name: 'carte_regadex.png' }));
    }

    const inWishlist = getSanitizedWishlist(u).includes(card.id);
    const wishlistFull = getSanitizedWishlist(u).length >= MAX_WISHLIST;

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:binback:${binderMsgId}:${ownerId}:${viewerId}`)
            .setLabel('Retour au classeur')
            .setEmoji('⬅️')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:setflex:${card.id}:${ownerId}:binspect`)
            .setLabel(isAlreadyFlex ? 'Flex actuel' : 'Définir Flex')
            .setEmoji('⭐')
            .setStyle(isAlreadyFlex ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(isAlreadyFlex || qty <= 0)
    );
    if (!card.isPerso) {
        row1.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:wish:toggle:${card.id}:${ownerId}:binspect:${binderMsgId}`)
                .setLabel(inWishlist ? 'Dans la Wishlist' : '+ Wishlist')
                .setEmoji(inWishlist ? '💔' : '❤️')
                .setStyle(inWishlist ? ButtonStyle.Success : ButtonStyle.Secondary)
                .setDisabled(!inWishlist && wishlistFull)
        );
    }

    const canTransformHolo = !card.isPerso && !card.isHolo && Boolean(card.holoCounterpartId) && qty >= 1 && (u.inventory?.holoTransform || 0) >= 1;
    const canTransformNeg = !card.isPerso && card.rarity === 'Full Art' && Boolean(card.negativeCounterpartId) && qty >= 1 && (u.inventory?.negativeTransform || 0) >= 1;

    const row2 = new ActionRowBuilder();
    if (!card.isPerso) {
        row2.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:carddups:${card.id}:${viewerId}`)
                .setLabel('Qui l\'a en doublon ?')
                .setEmoji('👥')
                .setStyle(ButtonStyle.Secondary)
        );
    }
    if (canTransformHolo) {
        row2.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:cardholo:${card.id}:${ownerId}:binspect`)
                .setLabel('Passer en Holo')
                .setEmoji('✨')
                .setStyle(ButtonStyle.Primary)
        );
    }
    if (canTransformNeg) {
        row2.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:cardneg:${card.id}:${ownerId}:binspect`)
                .setLabel('Passer en Négative')
                .setEmoji('🕳️')
                .setStyle(ButtonStyle.Primary)
        );
    }
    row2.addComponents(
        buildAccueilButton(viewerId),
        buildCloseButton(viewerId)
    );

    return { embeds: [embed], files, components: [row1, row2] };
}

function buildSingleCardPayload(card, viewerId, options = {}) {
    const meta = RARITY_META[card.rarity] || RARITY_META['Commune'];
    const u = getOrCreateTcgUser(viewerId);
    const qty = u.cards?.[card.id] || 0;
    const isPersoCard = Boolean(card.isPerso) || options.setNumber === 'perso';
    const activeSetNumber = isPersoCard ? 'perso' : (options.setNumber || card.setNumber || DEFAULT_SET_NUMBER);
    const setCfg = isPersoCard ? { name: 'Cartes Perso', shortName: 'Perso' } : getSetConfig(Number(activeSetNumber));
    const setOwned = isPersoCard
        ? persoCatalog.filter(c => (u.cards?.[c.id] || 0) > 0)
        : getSetCatalog(Number(activeSetNumber)).filter(c => (u.cards?.[c.id] || 0) > 0);
    const ownedCards = setOwned.length > 0 ? setOwned : getSetCatalog().filter(c => (u.cards?.[c.id] || 0) > 0);
    const currentIdx = Math.max(0, ownedCards.findIndex(c => c.id === card.id));
    const canNav = ownedCards.length > 1;
    const isAlreadyFlex = u.favoriteCardId === card.id;

    // Anti-spoiler : n'afficher la version alternative que si le joueur la possède déjà !
    let extraLines = '';
    if (card.holoCounterpartId && (u.cards?.[card.holoCounterpartId] || 0) > 0) {
        extraLines += `\n✨ **Version Holo :** \`${card.holoCounterpartId}\` *(x${u.cards[card.holoCounterpartId]})*`;
    } else if (card.baseCounterpartId && (u.cards?.[card.baseCounterpartId] || 0) > 0) {
        extraLines += `\n🃏 **Version Classique :** \`${card.baseCounterpartId}\` *(x${u.cards[card.baseCounterpartId]})*`;
    }
    if (card.negativeCounterpartId && (u.cards?.[card.negativeCounterpartId] || 0) > 0) {
        extraLines += `\n🕳️ **Version Négative :** \`${card.negativeCounterpartId}\` *(x${u.cards[card.negativeCounterpartId]})*`;
    }

    const rarityDesc = card.isPerso
        ? `🌟 **Rareté :** **${card.rarity}** *(Unique & Non échangeable)*`
        : `✨ **Rareté :** **${card.rarity}**${card.isHolo ? ' *(Holographique — 2× plus rare)*' : ''}`;

    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(`${meta.emoji} ${card.id} — ${card.name}`)
        .setDescription(
            `📁 **Catégorie :** ${card.category}\n` +
            `${rarityDesc}\n` +
            `📦 **Dans ton RegaDex :** \`x${qty}\`` +
            (isMarketListed(card) ? `\n💎 **Prix du marché :** ${quoteMarketCard(card).entry.stock > 0 ? `${quoteMarketCard(card).price} gemmes` : 'Rupture de stock'}` : '') +
            extraLines
        )
        .setImage('attachment://carte_regadex.png')
        .setFooter({
            text: ownedCards.length > 0
                ? `RegaDex ${setCfg.name} • Carte possédée ${currentIdx + 1}/${ownedCards.length} • !carte [n° ou nom]`
                : `RegaDex ${setCfg.name} • Utilise !carte [numéro ou nom]`
        });

    const files = [];
    if (card.filePath && fs.existsSync(card.filePath)) {
        files.push(new AttachmentBuilder(card.filePath, { name: 'carte_regadex.png' }));
    }

    const inWishlist = getSanitizedWishlist(u).includes(card.id);
    const wishlistFull = getSanitizedWishlist(u).length >= MAX_WISHLIST;
    const activeSets = getPublicSets();
    const ownedPersoCount = persoCatalog.filter(c => (u.cards?.[c.id] || 0) > 0).length;
    const setTargetsCount = activeSets.length + (ownedPersoCount > 0 || isPersoCard ? 1 : 0);

    const components = [];

    if (ownedCards.length > 0) {
        const perMenuPage = ownedCards.length > 25 ? 23 : 25;
        const menuTotalPages = Math.max(1, Math.ceil(ownedCards.length / perMenuPage));
        const defaultMenuPage = Math.floor(currentIdx / perMenuPage);
        const safeMenuPage = typeof options.menuPage === 'number'
            ? Math.max(0, Math.min(options.menuPage, menuTotalPages - 1))
            : defaultMenuPage;

        const slice = ownedCards.slice(safeMenuPage * perMenuPage, (safeMenuPage + 1) * perMenuPage);
        const menuOptions = [];

        if (menuTotalPages > 1 && safeMenuPage > 0) {
            menuOptions.push({
                label: `⬅️ Cartes précédentes (Page ${safeMenuPage}/${menuTotalPages})`,
                description: 'Afficher les cartes précédentes de ta collection',
                value: `__page:${safeMenuPage - 1}`
            });
        }

        for (const c of slice) {
            const cMeta = RARITY_META[c.rarity] || RARITY_META['Commune'];
            menuOptions.push({
                label: `${c.id} • ${c.name}`.slice(0, 100),
                description: `${cMeta.emoji} ${c.rarity} • x${u.cards[c.id]}${u.favoriteCardId === c.id ? ' • ⭐ Flex' : ''}`.slice(0, 100),
                value: c.id,
                default: c.id === card.id
            });
        }

        if (menuTotalPages > 1 && safeMenuPage < menuTotalPages - 1) {
            menuOptions.push({
                label: `➡️ Cartes suivantes (Page ${safeMenuPage + 2}/${menuTotalPages})`,
                description: 'Afficher la suite de tes cartes possédées',
                value: `__page:${safeMenuPage + 1}`
            });
        }

        const cardMenu = new StringSelectMenuBuilder()
            .setCustomId(`tcg:cartesel:${viewerId}:${card.id}:${activeSetNumber}`)
            .setPlaceholder(
                menuTotalPages > 1
                    ? `Tes cartes possédées (Liste ${safeMenuPage + 1}/${menuTotalPages})...`
                    : `Tes cartes possédées (${ownedCards.length})...`
            )
            .addOptions(menuOptions);

        components.push(new ActionRowBuilder().addComponents(cardMenu));
    }

    const canTransformHolo = !card.isPerso && !card.isHolo && Boolean(card.holoCounterpartId) && qty >= 1 && (u.inventory?.holoTransform || 0) >= 1;
    const canTransformNeg = !card.isPerso && card.rarity === 'Full Art' && Boolean(card.negativeCounterpartId) && qty >= 1 && (u.inventory?.negativeTransform || 0) >= 1;

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:cartenav:prev:${card.id}:${viewerId}`)
            .setLabel('Précédente')
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!canNav),
        new ButtonBuilder()
            .setCustomId(`tcg:cartenav:next:${card.id}:${viewerId}`)
            .setLabel('Suivante')
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!canNav),
        new ButtonBuilder()
            .setCustomId(`tcg:setflex:${card.id}:${viewerId}:card`)
            .setLabel(isAlreadyFlex ? 'Flex actuel' : 'Définir Flex')
            .setEmoji('⭐')
            .setStyle(isAlreadyFlex ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(isAlreadyFlex || qty <= 0)
    );
    if (!card.isPerso) {
        row1.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:wish:toggle:${card.id}:${viewerId}:card`)
                .setLabel(inWishlist ? 'Dans la Wishlist' : '+ Wishlist')
                .setEmoji(inWishlist ? '💔' : '❤️')
                .setStyle(inWishlist ? ButtonStyle.Success : ButtonStyle.Secondary)
                .setDisabled(!inWishlist && wishlistFull)
        );
    }
    if (canTransformHolo) {
        row1.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:cardholo:${card.id}:${viewerId}:card`)
                .setLabel('Passer en Holo')
                .setEmoji('✨')
                .setStyle(ButtonStyle.Primary)
        );
    }

    // S'active dès qu'un 2e Set ou des Cartes Perso sont disponibles
    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:carteset:${activeSetNumber}:${card.id}:${viewerId}`)
            .setLabel(`Changer de Set (${setCfg.shortName})`)
            .setEmoji('🗂️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(setTargetsCount <= 1)
    );
    if (!card.isPerso) {
        row2.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:carddups:${card.id}:${viewerId}`)
                .setLabel('Qui l\'a en doublon ?')
                .setEmoji('👥')
                .setStyle(ButtonStyle.Secondary)
        );
    }
    if (canTransformNeg) {
        row2.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:cardneg:${card.id}:${viewerId}:card`)
                .setLabel('Passer en Négative')
                .setEmoji('🕳️')
                .setStyle(ButtonStyle.Primary)
        );
    }
    row2.addComponents(
        buildAccueilButton(viewerId),
        buildCloseButton(viewerId)
    );

    components.push(row1, row2);
    if (isMarketListed(card)) {
        const q = quoteMarketCard(card);
        components.push(new ActionRowBuilder().addComponents(new ButtonBuilder()
            .setCustomId(`tcg:marketquote:${viewerId}:${card.id}`).setLabel(q.entry.stock > 0 ? `Acheter · ${q.price} 💎` : 'Rupture de stock')
            .setEmoji('💎').setStyle(ButtonStyle.Success).setDisabled(q.entry.stock <= 0)));
    }
    return { embeds: [embed], files, components };
}

function buildUnownedCardPayload(card, viewerId) {
    if (card.isPerso) {
        const row = new ActionRowBuilder().addComponents(
            buildAccueilButton(viewerId),
            buildCloseButton(viewerId)
        );
        return {
            content: `🔒 Tu ne possèdes pas la carte personnalisée \`${card.id}\`. *(Carte unique & non échangeable)*`,
            components: [row]
        };
    }

    const u = getOrCreateTcgUser(viewerId);
    const inWishlist = getSanitizedWishlist(u).includes(card.id);
    const wishlistFull = getSanitizedWishlist(u).length >= MAX_WISHLIST;

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:carddups:${card.id}:${viewerId}`)
            .setLabel('Qui l\'a en doublon ?')
            .setEmoji('👥')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:wish:toggle:${card.id}:${viewerId}:unowned`)
            .setLabel(inWishlist ? 'Dans la Wishlist' : '+ Wishlist')
            .setEmoji(inWishlist ? '💔' : '❤️')
            .setStyle(inWishlist ? ButtonStyle.Success : ButtonStyle.Secondary)
            .setDisabled(!inWishlist && wishlistFull),
        new ButtonBuilder()
            .setCustomId(`tcg:cartemissing:${viewerId}:0`)
            .setLabel('Non découvertes')
            .setEmoji('🔒')
            .setStyle(ButtonStyle.Secondary),
        buildAccueilButton(viewerId),
        buildCloseButton(viewerId)
    );

    const meta = RARITY_META[card.rarity] || RARITY_META['Commune'];

    const embed = new EmbedBuilder()
        .setColor(meta.color)
        .setTitle(`${meta.emoji} ${card.id} — ${card.name}`.slice(0, 256))
        .setDescription(
            `💎 **Rareté :** ${card.rarity}\n` +
            `📂 **Catégorie :** ${card.category}\n` +
            `📚 **Collection :** ${getSetConfig(card.setNumber || DEFAULT_SET_NUMBER).name}\n\n` +
            (isMarketListed(card) ? `💎 **Marché :** ${quoteMarketCard(card).entry.stock > 0 ? `${quoteMarketCard(card).price} gemmes · stock ${quoteMarketCard(card).entry.stock}/${MARKET_STOCK_LIMIT}` : 'Rupture de stock'}\n\n` : '') +
            `🔒 Tu ne possèdes pas encore cette carte.\n` +
            `Tu peux rechercher ses doublons ou l'ajouter à ta Wishlist !`
        )
        .setFooter({ text: 'RegaDex • Carte non possédée' });

    return {
        content: null,
        embeds: [embed],
        components: [row, ...(isMarketListed(card) ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`tcg:marketquote:${viewerId}:${card.id}`).setLabel('Acheter sur le marché').setEmoji('💎').setStyle(ButtonStyle.Success).setDisabled(quoteMarketCard(card).entry.stock <= 0))] : [])]
    };
}

function buildCarteHubPayload(authorMember, channel, options = {}) {
    const uid = authorMember.id;
    const u = getOrCreateTcgUser(uid);
    const data = getStoreData();
    const activeTrade = data.activeTrades?.[channel?.id];

    const publicCatalog = getSetCatalog();
    const ownedCards = [...publicCatalog, ...persoCatalog].filter(c => (u.cards?.[c.id] || 0) > 0);
    const unownedCards = publicCatalog.filter(c => (u.cards?.[c.id] || 0) <= 0);
    const mode = options.mode === 'missing' ? 'missing' : 'owned';

    const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle('🔎 Cartes RegaDex (`!carte`)')
        .setDescription(
            `Sélectionne directement une carte ci-dessous ou clique sur **🔎 Chercher** *(ex : \`1-84\`, \`1-Ø1\`, \`Epsys Full Art\`)*.\n\n` +
            `• 📦 **Possédées :** \`${ownedCards.length}\` carte(s)\n` +
            `• 🔒 **Non découvertes :** \`${unownedCards.length}\` carte(s) *(consulte leurs noms, recherche leurs doublons ou ajoute-les à ta Wishlist)*`
        );

    const components = [];

    if (mode === 'missing') {
        if (unownedCards.length > 0) {
            const perPage = unownedCards.length > 25 ? 23 : 25;
            const totalPages = Math.max(1, Math.ceil(unownedCards.length / perPage));
            const safePage = Math.max(0, Math.min(options.page || 0, totalPages - 1));
            const slice = unownedCards.slice(safePage * perPage, (safePage + 1) * perPage);
            const opts = [];

            if (totalPages > 1 && safePage > 0) {
                opts.push({
                    label: `⬅️ Page précédente (${safePage}/${totalPages})`,
                    description: 'Voir les cartes non découvertes précédentes',
                    value: `__page:${safePage - 1}`
                });
            }
            for (const c of slice) {
                const meta = RARITY_META[c.rarity] || RARITY_META['Commune'];
                const dups = getCardDuplicateOwners(c.id, uid).length;
                opts.push({
                    label: `🔒 ${c.id} • ${c.name}`.slice(0, 100),
                    description: `${meta.emoji} ${c.rarity} • ${dups > 0 ? `👥 ${dups} membre(s) en doublon` : 'Aucun doublon dispo'}`.slice(0, 100),
                    value: c.id
                });
            }
            if (totalPages > 1 && safePage < totalPages - 1) {
                opts.push({
                    label: `➡️ Page suivante (${safePage + 2}/${totalPages})`,
                    description: 'Voir la suite des cartes non découvertes',
                    value: `__page:${safePage + 1}`
                });
            }

            components.push(
                new ActionRowBuilder().addComponents(
                    new StringSelectMenuBuilder()
                        .setCustomId(`tcg:cartemissingsel:${uid}`)
                        .setPlaceholder(`🔒 Cartes non découvertes (Page ${safePage + 1}/${totalPages})...`)
                        .addOptions(opts)
                )
            );
        }
    } else if (ownedCards.length > 0) {
        const perPage = ownedCards.length > 25 ? 23 : 25;
        const totalPages = Math.max(1, Math.ceil(ownedCards.length / perPage));
        const safePage = Math.max(0, Math.min(options.page || 0, totalPages - 1));
        const slice = ownedCards.slice(safePage * perPage, (safePage + 1) * perPage);
        const opts = [];

        if (totalPages > 1 && safePage > 0) {
            opts.push({
                label: `⬅️ Page précédente (${safePage}/${totalPages})`,
                description: 'Voir tes cartes précédentes',
                value: `__page:${safePage - 1}`
            });
        }
        for (const c of slice) {
            const meta = RARITY_META[c.rarity] || RARITY_META['Commune'];
            opts.push({
                label: `${c.id} • ${c.name}`.slice(0, 100),
                description: `${meta.emoji} ${c.rarity} • ×${u.cards[c.id]}${u.favoriteCardId === c.id ? ' • ⭐ Flex' : ''}`.slice(0, 100),
                value: c.id
            });
        }
        if (totalPages > 1 && safePage < totalPages - 1) {
            opts.push({
                label: `➡️ Page suivante (${safePage + 2}/${totalPages})`,
                description: 'Voir la suite de tes cartes possédées',
                value: `__page:${safePage + 1}`
            });
        }

        components.push(
            new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId(`tcg:cartesel:${uid}:__hub:${DEFAULT_SET_NUMBER}`)
                    .setPlaceholder(`📦 Tes cartes possédées (Page ${safePage + 1}/${totalPages})...`)
                    .addOptions(opts)
            )
        );
    }

    const rowTools = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:cartesearch:${uid}`)
            .setLabel('Chercher (nom/n°)')
            .setEmoji('🔎')
            .setStyle(ButtonStyle.Primary),
        mode === 'missing'
            ? new ButtonBuilder()
                .setCustomId(`tcg:cartehub:${uid}:0`)
                .setLabel(`Possédées (${ownedCards.length})`)
                .setEmoji('📦')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(ownedCards.length === 0)
            : new ButtonBuilder()
                .setCustomId(`tcg:cartemissing:${uid}:0`)
                .setLabel(`Non découvertes (${unownedCards.length})`)
                .setEmoji('🔒')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(unownedCards.length === 0),
        new ButtonBuilder()
            .setCustomId(`tcg:binder:open:${uid}:${uid}:1`)
            .setLabel('Mon classeur')
            .setEmoji('📖')
            .setStyle(ButtonStyle.Secondary)
    );
    components.push(rowTools);

    const rowNav = new ActionRowBuilder();
    if (activeTrade) {
        const partnerId = activeTrade.initiatorId === uid ? activeTrade.targetId : activeTrade.initiatorId;
        rowNav.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:binder:ask:${partnerId}:${uid}`)
                .setLabel('Classeur partenaire')
                .setEmoji('🤝')
                .setStyle(ButtonStyle.Secondary)
        );
    }
    rowNav.addComponents(buildAccueilButton(uid), buildCloseButton(uid));
    components.push(rowNav);

    if (!activeTrade) {
        components.push(
            new ActionRowBuilder().addComponents(
                new UserSelectMenuBuilder()
                    .setCustomId(`tcg:binder:pickuser:${uid}`)
                    .setPlaceholder('Consulter le classeur d\'un autre membre...')
            )
        );
    }

    return { embeds: [embed], components };
}

async function sendBinderAccessWarning(targetResponder, requesterId, targetMember) {
    const targetName = targetMember.displayName || targetMember.username || 'ce membre';
    const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('🔔 Confirmation avant mention')
        .setDescription(
            `Demander l'accès au classeur RegaDex de **${targetName}** (<@${targetMember.id}>) va **le/la mentionner** *(avec notification)* pour lui demander son autorisation.\n\n` +
            `Souhaites-tu envoyer la demande ?`
        );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:binder:confirm:${targetMember.id}:${requesterId}`)
            .setLabel('Envoyer et mentionner')
            .setEmoji('🔔')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:binder:cancelask:${requesterId}`)
            .setLabel('Annuler')
            .setEmoji('❌')
            .setStyle(ButtonStyle.Secondary)
    );

    if (targetResponder.isRepliable?.()) {
        return targetResponder.reply({ embeds: [embed], components: [row], flags: 64 });
    }
    return replyPanelSilent(targetResponder, { embeds: [embed], components: [row] }, requesterId);
}

async function handleCarteCommand(targetResponder, authorMember, rawArg, channel) {
    const query = (rawArg || '').trim();
    if (!query) {
        return replyPanelSilent(targetResponder, buildCarteHubPayload(authorMember, channel), authorMember.id);
    }

    const u = getOrCreateTcgUser(authorMember.id);
    const res = resolveCardQuery(query);

    const matches = res.card ? [res.card] : (res.matches || []);

    if (matches.length === 1) {
        const card = matches[0];
        const payload = (u.cards?.[card.id] || 0) > 0
            ? buildSingleCardPayload(card, authorMember.id)
            : buildUnownedCardPayload(card, authorMember.id);

        return replyPanelSilent(targetResponder, payload, authorMember.id);
    }

    if (matches.length > 1) {
        const opts = matches.slice(0, 25).map(c => {
            const qty = u.cards?.[c.id] || 0;
            return {
                label: `${qty > 0 ? '' : '🔒 '}${c.id} • ${c.name}`.slice(0, 100),
                description: `${c.category} • ${c.rarity} • ${qty > 0 ? `Possédée ×${qty}` : 'Non possédée'}`.slice(0, 100),
                value: c.id
            };
        });

        const menu = new StringSelectMenuBuilder()
            .setCustomId(`tcg:cartesel:${authorMember.id}`)
            .setPlaceholder('Plusieurs cartes correspondent, choisis...')
            .addOptions(opts);

        const navRow = new ActionRowBuilder().addComponents(
            buildAccueilButton(authorMember.id),
            buildCloseButton(authorMember.id)
        );

        return replyPanelSilent(targetResponder, {
            content: `🔎 **${matches.length}** carte(s) correspondent à \`${query}\` :` +
                (matches.length > 25 ? '\n-# Seuls les 25 premiers résultats sont affichés. Précise ta recherche.' : ''),
            components: [new ActionRowBuilder().addComponents(menu), navRow]
        }, authorMember.id);
    }

    return replyPanelSilent(
        targetResponder,
        `❌ Aucune carte du catalogue ne correspond à \`${query}\`. Tape \`!carte\` pour consulter le catalogue.`,
        authorMember.id
    );
}

async function buildFlexCardAttachment(card){
    if(!card?.filePath||!fs.existsSync(card.filePath))return null;
    if(card.rarity==='Secrète'){
        try{return new AttachmentBuilder(await require('./render-limiter').limitRender(()=>secretPantheon.renderCard(card.filePath,'flex')),{name:'flex_card.png'});}
        catch(error){console.warn('[TCG] Flex secrète :',error);return new AttachmentBuilder(card.filePath,{name:'flex_card.png'});}
    }
    const w=250,h=350,pad=32,meta=RARITY_META[card.rarity]||RARITY_META.Commune;
    try{
        const job=marketCardJob(card,w,h,false);
        const proxy=job&&(await readMarketProxy(job)||await getOrCreateProxyImage(job.source,job.file,w,h,job.fx));
        if(!proxy?.img)throw Error('Proxy flex indisponible');
        const canvas=createCanvas(w+pad*2,h+pad*2),ctx=canvas.getContext('2d');
        ctx.imageSmoothingEnabled=true;ctx.patternQuality='best';
        ctx.save();ctx.fillStyle=meta.hex;ctx.shadowColor=meta.glow;ctx.shadowBlur=22;
        drawRoundRect(ctx,pad-2,pad-2,w+4,h+4,20);ctx.fill();ctx.restore();
        ctx.save();drawRoundRect(ctx,pad,pad,w,h,18);ctx.clip();ctx.drawImage(proxy.img,pad,pad,w,h);ctx.restore();
        ctx.save();ctx.strokeStyle=meta.hex;ctx.lineWidth=2;ctx.shadowColor=meta.glow;ctx.shadowBlur=16;
        drawRoundRect(ctx,pad,pad,w,h,18);ctx.stroke();ctx.restore();
        return new AttachmentBuilder(toPng(canvas),{name:'flex_card.png'});
    }catch(error){console.warn('[TCG] Flex proxy :',error?.message||error);return new AttachmentBuilder(card.filePath,{name:'flex_card.png'});}
}

async function handleFlexCommand(targetResponder, authorMember, guild, rawArg) {
    const arg = (rawArg || '').trim();
    const authorU = getOrCreateTcgUser(authorMember.id);

    // 1. Modification : !tcg flex modify ...
    if (/^modify(?:\s+|$)/i.test(arg)) {
        const cardQuery = arg.replace(/^modify\s*/i, '').trim();
        if (!cardQuery) {
            return sendFlexPicker(targetResponder, authorMember, 0);
        }
        const res = resolveCardQuery(cardQuery);
        if (!res.card) {
            if (res.matches.length > 1) {
                const ownedMatches = res.matches.filter(c => (authorU.cards?.[c.id] || 0) > 0);
                if (ownedMatches.length === 0) {
                    return replySilent(targetResponder, "❌ Tu ne possèdes aucune des cartes correspondant à cette recherche.");
                }
                const menu = new StringSelectMenuBuilder()
                    .setCustomId(`tcg:flexset:${authorMember.id}`)
                    .setPlaceholder('Choisis ta nouvelle carte préférée...')
                    .addOptions(ownedMatches.slice(0, 25).map(c => ({
                        label: `${c.id} • ${c.name}`.slice(0, 100),
                        description: `${c.rarity} • Possédée x${authorU.cards[c.id]}`,
                        value: c.id
                    })));
                return replyPanelSilent(targetResponder, {
                    content: '✨ Choisis la carte à définir en préférée :',
                    components: [new ActionRowBuilder().addComponents(menu)]
                }, authorMember.id);
            }
            return replySilent(targetResponder, `❌ Carte introuvable pour \`${cardQuery}\`.`);
        }

        if ((authorU.cards?.[res.card.id] || 0) <= 0) {
            return replySilent(targetResponder, "❌ Tu dois d'abord posséder cette carte pour la mettre en carte préférée !");
        }

        authorU.favoriteCardId = res.card.id;
        tcgBridge.demanderSauvegarde();
        return replySilent(targetResponder, `⭐ Ta carte préférée est maintenant **${res.card.id} • ${res.card.name}** !`);
    }

    // 2. Flex d'un autre membre : !tcg flex <ID / @ / pseudo>
    if (arg) {
        const showMemberFlex = async (targetMember) => {
            if (!targetMember) return;
            const tu = getOrCreateTcgUser(targetMember.id);
            const fav = tu.favoriteCardId ? getCardByIdAny(tu.favoriteCardId) : null;
            if (!fav || (tu.cards?.[fav.id] || 0) <= 0) {
                return replySilent(targetResponder, `❌ **${targetMember.displayName || targetMember.username}** n'a pas encore défini de carte préférée.`);
            }
            const meta = RARITY_META[fav.rarity] || RARITY_META['Commune'];
            const embed = new EmbedBuilder()
                .setColor(meta.color)
                .setAuthor({ name: `Flex RegaDex de ${targetMember.displayName || targetMember.username}`, iconURL: serverAvatarURL(targetMember,{ dynamic: true }) })
                .setTitle(`⭐ ${fav.id} — ${fav.name}`)
                .setDescription(`${meta.emoji} **Rareté :** ${fav.rarity}\n📦 **Exemplaires possédés :** \`x${tu.cards[fav.id]}\``)
                .setImage('attachment://flex_card.png');
            const flexAtt = await buildFlexCardAttachment(fav);
            const files = flexAtt ? [flexAtt] : [];
            return replySilent(targetResponder, { embeds: [embed], files });
        };

        if (targetResponder.isRepliable?.()) {
            return showMemberFlex(arg);
        }
        return resolveMemberArg(targetResponder, arg, showMemberFlex);
    }

    // 3. Flex personnel
    const fav = authorU.favoriteCardId ? getCardByIdAny(authorU.favoriteCardId) : null;
    if (!fav || (authorU.cards?.[fav.id] || 0) <= 0) {
        return sendFlexPicker(targetResponder, authorMember, 0);
    }

    if (!isSandboxId(authorMember.id)) {
        tcgBridge.trackBattlePassProgress(authorMember.id, 'tcg_flex', 1);
    }

    const meta = RARITY_META[fav.rarity] || RARITY_META['Commune'];
    const embed=buildOwnFlexEmbed315(authorMember,fav);
    const flexAtt = await buildFlexCardAttachment(fav);
    const files = flexAtt ? [flexAtt] : [];
    return replySilent(targetResponder, { embeds: [embed], files });
}

function sendFlexPicker(targetResponder, member, page = 0) {
    const u = getOrCreateTcgUser(member.id);
    const owned = [...getSetCatalog(null, isSandboxId(member.id)), ...persoCatalog]
        .filter(c => (u.cards?.[c.id] || 0) > 0)
        .sort((a, b) => {
            const ra = RARITY_ORDER[a.rarity] ?? 0;
            const rb = RARITY_ORDER[b.rarity] ?? 0;
            if (rb !== ra) return rb - ra;
            if (a.isHolo !== b.isHolo) return b.isHolo ? 1 : -1;
            return a.sortIndex - b.sortIndex;
        });
    if (owned.length === 0) {
        return replySilent(targetResponder, "❌ Tu n'as pas encore de carte ! Ouvre d'abord un booster dans <#1572007962199851059>.");
    }

    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(owned.length / perPage));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = owned.slice(safePage * perPage, (safePage + 1) * perPage);

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:flexset:${member.id}`)
        .setPlaceholder(`Choisis ta carte préférée (Page ${safePage + 1}/${totalPages})...`)
        .addOptions(slice.map(c => ({
            label: `${c.id} • ${c.name}`.slice(0, 100),
            description: `${c.rarity} • x${u.cards[c.id]}`,
            value: c.id
        })));

    const btnRow = new ActionRowBuilder();
    if (totalPages > 1) {
        btnRow.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:flexpage:${member.id}:${safePage - 1}`)
                .setLabel('Précédent')
                .setEmoji('◀️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage <= 0),
            new ButtonBuilder()
                .setCustomId(`tcg:flexpage:${member.id}:${safePage + 1}`)
                .setLabel('Suivant')
                .setEmoji('▶️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage >= totalPages - 1)
        );
    }
    btnRow.addComponents(return315(member.id,'profile','Retour profil'),buildAccueilButton(member.id), buildCloseButton(member.id));

    const rows = [new ActionRowBuilder().addComponents(menu), btnRow];

    const content = '⭐ **Choisis ta carte préférée parmi ta collection :**';
    if (targetResponder.isButton?.() || targetResponder.isStringSelectMenu?.()) {
        return targetResponder.update({ content, embeds: [], components: rows, files: [], attachments: [] });
    }
    return replyPanelSilent(targetResponder, { content, components: rows }, member.id);
}

function sendHoloTransformPicker(targetResponder, member, page = 0, fromHub = false) {
    const u = getOrCreateTcgUser(member.id);
    const hubFlag = fromHub ? '1' : '0';
    const compatible = getSetCatalog().filter(c =>
        !c.isHolo &&
        c.holoCounterpartId &&
        (u.cards?.[c.id] || 0) >= 1
    );

    if (compatible.length === 0) {
        const msg = "❌ Tu ne possèdes actuellement aucune carte compatible pouvant être transformée en version Holographique.";
        return targetResponder.isRepliable?.()
            ? targetResponder.reply({ content: msg, flags: 64 })
            : replySilent(targetResponder, msg);
    }

    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(compatible.length / perPage));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = compatible.slice(safePage * perPage, (safePage + 1) * perPage);

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:holopick:${member.id}:${hubFlag}`)
        .setPlaceholder(`Choisis la carte à transformer (Page ${safePage + 1}/${totalPages})...`)
        .addOptions(slice.map(c => {
            const holo = cardById.get(c.holoCounterpartId);
            return {
                label: `${c.id} • ${c.name} → ${holo ? holo.id : 'Holo'}`.slice(0, 100),
                description: `${c.rarity} • Possédée x${u.cards[c.id]}`,
                value: c.id
            };
        }));

    const btnRow = new ActionRowBuilder();
    if (totalPages > 1) {
        btnRow.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:holopage:${member.id}:${safePage - 1}:${hubFlag}`)
                .setLabel('Précédent')
                .setEmoji('◀️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage <= 0),
            new ButtonBuilder()
                .setCustomId(`tcg:holopage:${member.id}:${safePage + 1}:${hubFlag}`)
                .setLabel('Suivant')
                .setEmoji('▶️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage >= totalPages - 1)
        );
    }
    btnRow.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:claim:open:${member.id}:1`)
            .setLabel('Inventaire')
            .setEmoji('🎒')
            .setStyle(ButtonStyle.Secondary),
        buildAccueilButton(member.id),
        buildCloseButton(member.id)
    );
    const rows = [new ActionRowBuilder().addComponents(menu), btnRow];

    const payload = {
        content: '✨ **Transformation Holographique :** Choisis la carte à convertir *(consomme 1 copie normale → +1 version Holo)* :',
        embeds: [],
        components: rows,
        files: [],
        attachments: []
    };
    if (targetResponder.isButton?.()) return targetResponder.update(payload);
    return replySilent(targetResponder, payload);
}

// ==========================================
//   SYSTÈME D'ÉCHANGE (!TRADE & THREADS)
// ==========================================

function sendNegativeTransformPicker(targetResponder, member, page = 0, fromHub = false) {
    const u = getOrCreateTcgUser(member.id);
    const hubFlag = fromHub ? '1' : '0';
    const compatible = getSetCatalog().filter(c =>
        c.rarity === 'Full Art' &&
        !c.isHolo &&
        c.negativeCounterpartId &&
        (u.cards?.[c.id] || 0) >= 1
    );

    if (compatible.length === 0) {
        const msg = "❌ Tu ne possèdes actuellement aucune carte **Full Art** pouvant être transformée en version Négative.";
        return targetResponder.isRepliable?.()
            ? targetResponder.reply({ content: msg, flags: 64 })
            : replySilent(targetResponder, msg);
    }

    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(compatible.length / perPage));
    const safePage = Math.max(0, Math.min(page, totalPages - 1));
    const slice = compatible.slice(safePage * perPage, (safePage + 1) * perPage);

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:negpick:${member.id}:${hubFlag}`)
        .setPlaceholder(`Choisis la Full Art à transformer (Page ${safePage + 1}/${totalPages})...`)
        .addOptions(slice.map(c => ({
            label: `${c.id} • ${c.name}`.slice(0, 100),
            description: `Full Art • Possédée x${u.cards[c.id]} • ➔ Négative`.slice(0, 100),
            value: c.id
        })));

    const btnRow = new ActionRowBuilder();
    if (totalPages > 1) {
        btnRow.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:negpage:${member.id}:${safePage - 1}:${hubFlag}`)
                .setLabel('Précédent')
                .setEmoji('◀️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage <= 0),
            new ButtonBuilder()
                .setCustomId(`tcg:negpage:${member.id}:${safePage + 1}:${hubFlag}`)
                .setLabel('Suivant')
                .setEmoji('▶️')
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safePage >= totalPages - 1)
        );
    }
    btnRow.addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:claim:open:${member.id}:1`)
            .setLabel('Inventaire')
            .setEmoji('🎒')
            .setStyle(ButtonStyle.Secondary),
        buildAccueilButton(member.id),
        buildCloseButton(member.id)
    );
    const rows = [new ActionRowBuilder().addComponents(menu), btnRow];

    const payload = {
        content: '🕳️ **Transformation Négative :** Choisis la Full Art à convertir *(consomme 1 copie → +1 version Négative)* :',
        embeds: [],
        components: rows,
        files: [],
        attachments: []
    };
    if (targetResponder.isButton?.()) return targetResponder.update(payload);
    return replySilent(targetResponder, payload);
}

function buildTradeConfirmPayload(confirmId, conf) {
    const embed = new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle('🔄 Proposition d\'échange RegaDex')
        .setDescription(
            `<@${conf.initiatorId}> souhaite ouvrir un échange de cartes avec <@${conf.targetId}> !\n\n` +
            `⚙️ **Paramètres du thread :**\n` +
            `• **Accessible au public :** ${conf.isPublic ? '✅ Oui' : '❌ Non *(silencieux)*'}\n` +
            (conf.isPublic
                ? `• **Tout le monde peut y parler :** ${conf.canEveryoneTalk ? '✅ Oui' : '❌ Non *(seuls les échangeurs parlent)*'}`
                : `• **Tout le monde peut y parler :** ❌ Non`) +
            `\n\n<@${conf.targetId}>, confirme ta présence pour lancer l'échange !`
        );

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:tconf:accept:${confirmId}`)
            .setLabel('Accepter l\'échange')
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`tcg:tconf:decline:${confirmId}`)
            .setLabel('Refuser')
            .setEmoji('❌')
            .setStyle(ButtonStyle.Danger)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:tconf:pub:${confirmId}`)
            .setLabel(`Public : ${conf.isPublic ? 'Oui' : 'Non'}`)
            .setEmoji('👁️')
            .setStyle(ButtonStyle.Secondary)
    );

    if (conf.isPublic) {
        row2.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:tconf:talk:${confirmId}`)
                .setLabel(`Tout le monde parle : ${conf.canEveryoneTalk ? 'Oui' : 'Non'}`)
                .setEmoji('💬')
                .setStyle(ButtonStyle.Secondary)
        );
    }

    return {
        content: `<@${conf.targetId}>`,
        embeds: [embed],
        components: [row1, row2]
    };
}

async function initiateTradePrompt(targetResponder, initiatorMember, targetMember) {
    if (!targetMember) {
        const embed = new EmbedBuilder()
            .setColor(0x3498db)
            .setTitle('🔄 Lancer un échange RegaDex')
            .setDescription('Choisis le membre avec qui tu souhaites échanger des cartes dans le menu ci-dessous :');
        const row = new ActionRowBuilder().addComponents(
            new UserSelectMenuBuilder()
                .setCustomId(`tcg:tradepick:${initiatorMember.id}`)
                .setPlaceholder('Sélectionner un.e Collectionneur.euse...')
        );
        return replySilent(targetResponder, { embeds: [embed], components: [row] });
    }

    if (targetMember.user?.bot || targetMember.bot) {
        return targetResponder.reply({ content: "❌ Tu ne peux pas échanger avec un bot !", flags: 64 });
    }
    if (targetMember.id === initiatorMember.id) {
        return targetResponder.reply({ content: "❌ Tu ne peux pas échanger avec toi-même !", flags: 64 });
    }
    if (!hasTcgRole(targetMember)) {
        return targetResponder.reply({ content: `❌ <@${targetMember.id}> n'a pas le rôle <@&${TCG_ROLE_ID}>.`, flags: 64 });
    }

    const confirmId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const conf = {
        id: confirmId,
        initiatorId: initiatorMember.id,
        targetId: targetMember.id,
        isPublic: true,
        canEveryoneTalk: false,
        createdAt: Date.now()
    };
    pendingConfirms.set(confirmId, conf);
    const confirmExpiryTimer = setTimeout(() => pendingConfirms.delete(confirmId), 15 * 60 * 1000);
    confirmExpiryTimer.unref?.();

    const payload = buildTradeConfirmPayload(confirmId, conf);
    return replySilent(targetResponder, payload);
}

function getTradePointOffer(trade, uid) {
    return Math.max(0, Math.floor(Number(trade?.pointOffers?.[uid]) || 0));
}

function formatOfferLines(offerIds, ownerUserId = null, pointsOffered = 0) {
    const pts = Math.max(0, Math.floor(Number(pointsOffered) || 0));
    const lines = [];
    if (Array.isArray(offerIds) && offerIds.length > 0) {
        const counts = {};
        for (const id of offerIds) counts[id] = (counts[id] || 0) + 1;
        const ownerU = ownerUserId ? getOrCreateTcgUser(ownerUserId) : null;
        for (const [id, q] of Object.entries(counts)) {
            const c = cardById.get(id);
            const meta = c ? (RARITY_META[c.rarity] || RARITY_META['Commune']) : { emoji: '🃏' };
            const isLast = ownerU ? ((ownerU.cards?.[id] || 0) - q <= 0) : false;
            lines.push(`${meta.emoji} \`${id}\` **${c ? c.name : id}**${q > 1 ? ` ×${q}` : ''}${isLast ? ' *(⚠️ dernière copie)*' : ''}`);
        }
    }
    if (pts > 0) {
        lines.push(`🪙 **${pts} point${pts > 1 ? 's' : ''} RegaDex**`);
    }
    return lines.length > 0 ? lines.join('\n') : '*Aucune carte ni point*';
}

function buildTradeThreadPayload(trade) {
    const lockA = trade.lockedOffers[trade.initiatorId] ? '✅ Validée' : '⏳ En modification';
    const lockB = trade.lockedOffers[trade.targetId] ? '✅ Validée' : '⏳ En modification';
    const uA = getOrCreateTcgUser(trade.initiatorId);
    const uB = getOrCreateTcgUser(trade.targetId);
    const compA = getUserCompletionStats(uA);
    const compB = getUserCompletionStats(uB);
    const missingA = Math.max(0, compA.totalSet - compA.uniqueCount);
    const missingB = Math.max(0, compB.totalSet - compB.uniqueCount);
    const ptsA = getTradePointOffer(trade, trade.initiatorId);
    const ptsB = getTradePointOffer(trade, trade.targetId);

    const sep = '────────────────────────────────────────';
    const embed = new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle('🔄 Table d\'échange RegaDex')
        .setDescription(
            `### 📜 Règles de l'échange\n` +
            `• **Offre :** jusqu'à **8 cartes** et/ou des **points RegaDex** *(dons purs autorisés)*\n` +
            `• **Liberté totale :** tous les types d'échanges sont possibles *(double confirmation si inéquitable ou avec points)*\n` +
            `• **Bonus :** **+${POINTS_PER_TRADE} pts RegaDex** dès le 1er échange *(1×/fil, 3×/jour ; non accordé au bénéficiaire d'un transfert de points)*\n` +
            `-# ⚠️ Toute modification déverrouille automatiquement la validation des deux joueurs.\n` +
            `${sep}\n` +
            `### 📊 Repère — ${SET1_NAME}\n` +
            `• <@${trade.initiatorId}> : il manque **${missingA}/${compA.totalSet}** cartes • Solde : **${uA.points || 0} pts**\n` +
            `• <@${trade.targetId}> : il manque **${missingB}/${compB.totalSet}** cartes • Solde : **${uB.points || 0} pts**\n` +
            `${sep}\n` +
            `### 🟦 Offre de <@${trade.initiatorId}> *(${lockA} • ${trade.offers[trade.initiatorId].length}/8${ptsA > 0 ? ` • ${ptsA} pts` : ''})*\n` +
            `${formatOfferLines(trade.offers[trade.initiatorId], trade.initiatorId, ptsA)}\n\n` +
            `### 🟪 Offre de <@${trade.targetId}> *(${lockB} • ${trade.offers[trade.targetId].length}/8${ptsB > 0 ? ` • ${ptsB} pts` : ''})*\n` +
            `${formatOfferLines(trade.offers[trade.targetId], trade.targetId, ptsB)}`
        )
        .setFooter({ text: `Échange #${(trade.tradeCount || 0) + 1} • Fermeture auto après 24h d'inactivité` });

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:tr:add:${trade.id}:${trade.tradeCount||0}`)
            .setLabel('Ajouter une carte')
            .setEmoji('➕')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:tr:rem:${trade.id}:${trade.tradeCount||0}`)
            .setLabel('Retirer une carte')
            .setEmoji('➖')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:tr:pts:${trade.id}:${trade.tradeCount||0}`)
            .setLabel('Points')
            .setEmoji('🪙')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`tcg:tr:lock:${trade.id}:${trade.tradeCount||0}`)
            .setLabel('Valider / Déverrouiller')
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`tcg:tr:cancel:${trade.id}:${trade.tradeCount||0}`)
            .setLabel('Annuler l\'échange')
            .setEmoji('❌')
            .setStyle(ButtonStyle.Danger)
    );

    return { embeds: [embed], components: [row1] };
}

function buildPostTradeDecisionPayload(trade) {
    const vA = trade.postTradeVotes?.[trade.initiatorId];
    const vB = trade.postTradeVotes?.[trade.targetId];
    const labelVote = (v) => v === 'again' ? '🔄 Nouvel échange' : (v === 'close' ? '🔒 Fermer' : '⏳ En attente');

    const embed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('🤝 Échange terminé ! Que souhaitez-vous faire ?')
        .setDescription(
            `Pour continuer ou clôturer le thread, les **deux** participant.es doivent faire le même choix :\n\n` +
            `• <@${trade.initiatorId}> : ${labelVote(vA)}\n` +
            `• <@${trade.targetId}> : ${labelVote(vB)}\n\n` +
            (trade.tradeCount >= 1
                ? `-# 🔒 Si vous fermez maintenant, le thread sera **archivé et verrouillé** (historique conservé).`
                : `-# 🗑️ Aucun échange effectué : si vous fermez, le thread sera **supprimé**.`)
        );

    // Chaque décision est liée au numéro de l'échange
    // qui vient d'être terminé.
    // Les anciens boutons deviennent invalides dès
    // qu'un nouvel échange est effectué.
    const decisionVersion = trade.tradeCount || 0;

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(
                `tcg:trpost:again:${trade.id}:${decisionVersion}`
            )
            .setLabel('Faire un autre échange')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(
                `tcg:trpost:close:${trade.id}:${decisionVersion}`
            )
            .setLabel('Fermer le thread')
            .setEmoji('🔒')
            .setStyle(ButtonStyle.Danger)
    );

    return { embeds: [embed], components: [row] };
}

function getTradableDuplicates(userId, currentOfferIds) {
    const u = getOrCreateTcgUser(userId);
    const offeredCount = {};
    for (const id of currentOfferIds) offeredCount[id] = (offeredCount[id] || 0) + 1;

    return getSetCatalog().filter(c => {
        const owned = u.cards?.[c.id] || 0;
        const already = offeredCount[c.id] || 0;
        return (owned - already) >= 1;
    });
}

async function refreshTradePanel(thread, trade) {
    if (!trade.statusMessageId) return;
    const id=trade.statusMessageId;
    await withMarketPanelQueue(id,async()=>{
        if(trade.statusMessageId!==id)return;
        const msg=await thread.messages.fetch(id).catch(()=>null);
        if(!msg||trade.statusMessageId!==id)return;
        await msg.edit(buildTradeThreadPayload(trade)).catch(error=>console.warn('[TCG] Actualisation échange :',error?.message||error));
    });
}

function buildTradeAddCardEphemeralPayload(trade, uid, page = 0, filterMode = 0, setFilter=0) {
    const slots=Math.max(0,8-trade.offers[uid].length);
    const version=trade.tradeCount||0;
    const footer=row315(new ButtonBuilder().setCustomId(`tcg:tr:search:${trade.id}:${version}:${page}:${filterMode}:${setFilter}`).setLabel('Rechercher').setStyle(ButtonStyle.Primary).setDisabled(!slots),new ButtonBuilder().setCustomId(`tcg:tr:rem:${trade.id}:${version}`).setLabel('Retirer').setStyle(ButtonStyle.Secondary).setDisabled(!trade.offers[uid].length),new ButtonBuilder().setCustomId(`tcg:tr:done:${trade.id}:${version}`).setLabel('Terminer').setStyle(ButtonStyle.Success));
    const summary='**Offre : '+trade.offers[uid].length+'/8 cartes** • '+slots+' place(s) restante(s).';
    if(!slots)return {content:summary+'\nLimite atteinte. Retire une carte pour continuer.',components:[footer]};
    setFilter=[1,2].includes(Number(setFilter))?Number(setFilter):0;
    // 0 : Toutes les cartes disponibles
    // 1 : Cartes manquantes chez le partenaire
    // 2 : Mes doublons qui manquent au partenaire
    const mode = [0, 1, 2].includes(Number(filterMode))
        ? Number(filterMode)
        : 0;

    const allTradables = getTradableDuplicates(uid, trade.offers[uid]);
    const partnerId = uid === trade.initiatorId
        ? trade.targetId
        : trade.initiatorId;

    const uPartner = getOrCreateTcgUser(partnerId);
    const u = getOrCreateTcgUser(uid);

    const offeredCount = {};
    for (const id of trade.offers[uid]) {
        offeredCount[id] = (offeredCount[id] || 0) + 1;
    }

    const partnerWishSet = new Set(getSanitizedWishlist(uPartner));

    const filtered = allTradables
        .filter(c => !setFilter || Number(c.setNumber)===setFilter)
        .filter(c => {
            const partnerOwned = uPartner.cards?.[c.id] || 0;
            const remaining = (u.cards?.[c.id] || 0) -
                (offeredCount[c.id] || 0);

            if (mode === 1) {
                return partnerOwned === 0;
            }

            if (mode === 2) {
                return partnerOwned === 0 && remaining >= 2;
            }

            return true;
        })
        .sort((a, b) => {
            const wa = partnerWishSet.has(a.id) ? 1 : 0;
            const wb = partnerWishSet.has(b.id) ? 1 : 0;

            if (wb !== wa) return wb - wa;

            return a.sortIndex - b.sortIndex;
        });

    const modes = [
        {
            label: 'Toutes mes cartes',
            emoji: '📚',
            description: 'Toutes les cartes disponibles'
        },
        {
            label: 'Ce qui lui manque',
            emoji: '🎯',
            description: 'Cartes absentes de sa collection'
        },
        {
            label: 'Mes doublons qui lui manquent',
            emoji: '🔁',
            description: 'Uniquement mes copies supplémentaires qu’il ne possède pas'
        }
    ];

    const filterButtons = modes.map((option, index) =>
        new ButtonBuilder()
            .setCustomId(`tcg:tr:addmiss:${trade.id}:${index}:${setFilter}:${version}`)
            .setLabel(option.label)
            .setEmoji(option.emoji)
            .setStyle(
                mode === index
                    ? ButtonStyle.Success
                    : ButtonStyle.Secondary
            )
            .setDisabled(mode === index)
    );

    const filterRow = new ActionRowBuilder()
        .addComponents(filterButtons);
    const setRow=row315(...[0,1,2].map(n=>new ButtonBuilder().setCustomId(`tcg:tr:addset:${trade.id}:${n}:${mode}:${version}`).setLabel(n?'Set '+n:'Tous les Sets').setStyle(n===setFilter?ButtonStyle.Success:ButtonStyle.Secondary).setDisabled(n===setFilter)));

    if (filtered.length === 0) {
        const emptyMessages = [
            "❌ Tu n'as aucune carte disponible à proposer dans ton inventaire.",
            '🎯 Aucune de tes cartes disponibles ne manque actuellement à ton partenaire.',
            '🔁 Aucun de tes doublons disponibles ne manque actuellement à ton partenaire.'
        ];

        return {
            content: summary+'\n'+emptyMessages[mode],
            components: [setRow,filterRow,footer]
        };
    }

    const totalPages = Math.max(1, Math.ceil(filtered.length / 25));
    const safePage = Math.max(
        0,
        Math.min(Number(page) || 0, totalPages - 1)
    );

    const slice = filtered.slice(
        safePage * 25,
        (safePage + 1) * 25
    );

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:tr:addsel:${trade.id}:${safePage}:${mode}:${setFilter}:${version}`)
        .setMinValues(1).setMaxValues(Math.min(slots,slice.length))
        .setPlaceholder(
            `Choisir une ou plusieurs cartes (Page ${safePage + 1}/${totalPages})...`
        )
        .addOptions(slice.map(c => {
            const inWish = partnerWishSet.has(c.id);
            const missingForPartner =
                (uPartner.cards?.[c.id] || 0) === 0;

            const remainingBeforeAdd =
                (u.cards?.[c.id] || 0) -
                (offeredCount[c.id] || 0);

            const lastCopyTag = remainingBeforeAdd === 1
                ? ' • ⚠️ Dernière copie'
                : '';

            return {
                label:
                    `${inWish ? '❤️ ' : ''}${c.id} • ${c.name}`
                        .slice(0, 100),

                description:
                    `${c.rarity} • x${u.cards[c.id]}` +
                    `${inWish ? ' • ❤️ Wishlist' : ''}` +
                    `${missingForPartner ? ' • 🆕 Lui manque' : ''}` +
                    lastCopyTag,

                value: c.id
            };
        }).map(option => ({
            ...option,
            description: option.description.slice(0, 100)
        })));

    const components = [
        new ActionRowBuilder().addComponents(menu)
    ];

    if (totalPages > 1) {
        components.push(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(
                        `tcg:tr:addpage:${trade.id}:${safePage - 1}:${mode}:${setFilter}:${version}`
                    )
                    .setEmoji('◀️')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(safePage <= 0),

                new ButtonBuilder()
                    .setCustomId(
                        `tcg:tr:addpage:${trade.id}:${safePage + 1}:${mode}:${setFilter}:${version}`
                    )
                    .setEmoji('▶️')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(safePage >= totalPages - 1)
            )
        );
    }

    components.push(setRow,filterRow,footer);

    const descriptions = [
        '➕ Choisis une carte à ajouter à ton offre :',
        '🎯 Choisis une carte qui manque à ton partenaire :',
        '🔁 Choisis un de tes doublons que ton partenaire ne possède pas :'
    ];

    return {
        content: summary+'\n'+descriptions[mode].replace('une carte','une ou plusieurs cartes'),
        components
    };
}

function buildTradeUnfairConfirmPayload(trade) {
    const idA = trade.initiatorId;
    const idB = trade.targetId;
    const offerA = trade.offers[idA] || [];
    const offerB = trade.offers[idB] || [];
    const ptsA = getTradePointOffer(trade, idA);
    const ptsB = getTradePointOffer(trade, idB);
    const uA = getOrCreateTcgUser(idA);
    const uB = getOrCreateTcgUser(idB);
    const countMap = (arr) => {
        const m = {};
        for (const id of arr) m[id] = (m[id] || 0) + 1;
        return m;
    };
    const needA = countMap(offerA);
    const needB = countMap(offerB);
    const hasLastA = Object.entries(needA).some(([cid, q]) => ((uA.cards?.[cid] || 0) - q) <= 0);
    const hasLastB = Object.entries(needB).some(([cid, q]) => ((uB.cards?.[cid] || 0) - q) <= 0);

    const fmtSummary = (arr, pts) => {
        const parts = [];
        if (arr.length > 0) {
            parts.push(arr.map(id => {
                const c = cardById.get(id);
                const r = c?.rarity || 'Commune';
                const m = RARITY_META[r] || RARITY_META['Commune'];
                return `${m.emoji} ${r}`;
            }).join(', '));
        }
        if (pts > 0) parts.push(`🪙 **${pts} pt${pts > 1 ? 's' : ''}**`);
        return parts.length > 0 ? parts.join(' + ') : '*Rien (don)*';
    };
    const vA = Boolean(trade.unfairConfirm?.votes?.[idA]);
    const vB = Boolean(trade.unfairConfirm?.votes?.[idB]);

    const extraWarns = [];
    if ((offerA.length === 0 && ptsA === 0) || (offerB.length === 0 && ptsB === 0)) {
        extraWarns.push('🎁 **Don à sens unique** *(aucune contrepartie en retour)*');
    }
    if (ptsA > 0 || ptsB > 0) {
        extraWarns.push('🪙 **Points RegaDex engagés** *(vérifiez bien les montants)*');
    }
    if (hasLastA || hasLastB) {
        const who = [hasLastA ? `<@${idA}>` : null, hasLastB ? `<@${idB}>` : null].filter(Boolean).join(' & ');
        extraWarns.push(`⚠️ **Dernière copie sans doublon** engagée par ${who}`);
    }

    const embed = new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('⚠️ Confirmation d’échange requise')
        .setDescription(
            `Cet échange est asymétrique ou inclut des points RegaDex :\n\n` +
            `• **<@${idA}>** : ${fmtSummary(offerA, ptsA)}\n` +
            `• **<@${idB}>** : ${fmtSummary(offerB, ptsB)}\n` +
            (extraWarns.length > 0 ? `\n${extraWarns.join('\n')}\n` : '') +
            `\nConfirmez-vous quand même cet échange ? Les **deux** participant.es doivent valider :\n` +
            `• <@${idA}> : ${vA ? '✅ Confirmé' : '⏳ En attente'}\n` +
            `• <@${idB}> : ${vB ? '✅ Confirmé' : '⏳ En attente'}`
        );

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:tr:uok:${trade.id}:${trade.tradeCount||0}:${trade.unfairConfirm?.nonce||'legacy'}`)
            .setLabel("Confirmer l'échange")
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
            .setCustomId(`tcg:tr:ucancel:${trade.id}:${trade.tradeCount||0}:${trade.unfairConfirm?.nonce||'legacy'}`)
            .setLabel('Annuler')
            .setEmoji('❌')
            .setStyle(ButtonStyle.Danger)
    );

    return { embeds: [embed], components: [row] };
}

async function executeTradeIfBothLocked(thread, trade, client) {
    const idA = trade.initiatorId;
    const idB = trade.targetId;
    if (trade.finalizing || !trade.lockedOffers[idA] || !trade.lockedOffers[idB]) return false;
    if (boosterShutdown || [idA,idB].some(id=>boostersEnCours.has(id)||economyBusy315.has(id))) {
        trade.lockedOffers[idA]=false;trade.lockedOffers[idB]=false;trade.unfairConfirm=null;
        tcgBridge.demanderSauvegarde();
        await refreshTradePanel(thread,trade);
        await sendSilent(thread,'Une opération RegaDex est en cours chez un participant. Validez de nouveau après sa fin.').catch(()=>{});
        return false;
    }

    const freeMode = isTradeFreeModeActive();
    const offerA = trade.offers[idA] || [];
    const offerB = trade.offers[idB] || [];
    const ptsA = getTradePointOffer(trade, idA);
    const ptsB = getTradePointOffer(trade, idB);
    if(offerA.length>8||offerB.length>8){trade.lockedOffers[idA]=false;trade.lockedOffers[idB]=false;trade.unfairConfirm=null;tcgBridge.demanderSauvegarde();await refreshTradePanel(thread,trade);await sendSilent(thread,'⚠️ Échange bloqué : 8 cartes maximum par personne.').catch(()=>{});return false;}
    if (offerA.length === 0 && offerB.length === 0 && ptsA === 0 && ptsB === 0) {
        trade.lockedOffers[idA] = false;
        trade.lockedOffers[idB] = false;
        trade.unfairConfirm = null;
        tcgBridge.demanderSauvegarde();
        await refreshTradePanel(thread, trade);
        await sendSilent(thread, "❌ **Échange bloqué :** au moins un·e participant.e doit proposer **1 carte ou des points**.").catch(() => {});
        return false;
    }

    if ([...offerA, ...offerB].some(id => persoById.has(id))) {
        trade.lockedOffers[idA] = false;
        trade.lockedOffers[idB] = false;
        trade.unfairConfirm = null;
        tcgBridge.demanderSauvegarde();
        await refreshTradePanel(thread, trade);
        await sendSilent(thread, "❌ **Échange bloqué :** les cartes personnalisées (`Spé-X`) sont **uniques et non échangeables**.").catch(() => {});
        return false;
    }

    const uA = getOrCreateTcgUser(idA);
    const uB = getOrCreateTcgUser(idB);

    const countIds = (arr) => {
        const map = {};
        for (const id of arr) map[id] = (map[id] || 0) + 1;
        return map;
    };
    const needA = countIds(offerA);
    const needB = countIds(offerB);

    for (const [cid, q] of Object.entries(needA)) {
        if ((uA.cards[cid] || 0) - q < 0) {
            trade.lockedOffers[idA] = false;
            trade.lockedOffers[idB] = false;
            trade.unfairConfirm = null;
            tcgBridge.demanderSauvegarde();
            await refreshTradePanel(thread, trade);
            await sendSilent(thread, `❌ <@${idA}> ne possède plus assez d'exemplaires pour \`${cid}\`. Validation annulée.`).catch(() => {});
            return false;
        }
    }
    for (const [cid, q] of Object.entries(needB)) {
        if ((uB.cards[cid] || 0) - q < 0) {
            trade.lockedOffers[idA] = false;
            trade.lockedOffers[idB] = false;
            trade.unfairConfirm = null;
            tcgBridge.demanderSauvegarde();
            await refreshTradePanel(thread, trade);
            await sendSilent(thread, `❌ <@${idB}> ne possède plus assez d'exemplaires pour \`${cid}\`. Validation annulée.`).catch(() => {});
            return false;
        }
    }

    if ((uA.points || 0) < ptsA) {
        trade.lockedOffers[idA] = false;
        trade.lockedOffers[idB] = false;
        trade.unfairConfirm = null;
        tcgBridge.demanderSauvegarde();
        await refreshTradePanel(thread, trade);
        await sendSilent(thread, `❌ <@${idA}> n'a plus assez de points RegaDex (**${ptsA} pts** requis). Validation annulée.`).catch(() => {});
        return false;
    }
    if ((uB.points || 0) < ptsB) {
        trade.lockedOffers[idA] = false;
        trade.lockedOffers[idB] = false;
        trade.unfairConfirm = null;
        tcgBridge.demanderSauvegarde();
        await refreshTradePanel(thread, trade);
        await sendSilent(thread, `❌ <@${idB}> n'a plus assez de points RegaDex (**${ptsB} pts** requis). Validation annulée.`).catch(() => {});
        return false;
    }

    const getSortedRarities = (arr) => arr
        .map(id => cardById.get(id)?.rarity || 'Commune')
        .sort((a, b) => (RARITY_ORDER[a] ?? 0) - (RARITY_ORDER[b] ?? 0));
    const raritiesA = getSortedRarities(offerA);
    const raritiesB = getSortedRarities(offerB);
    const isBalanced = offerA.length === offerB.length && raritiesA.join('|') === raritiesB.join('|');
    const needsDoubleConfirm = !isBalanced || ptsA > 0 || ptsB > 0;

    if (!freeMode && needsDoubleConfirm && !(trade.unfairConfirm?.votes?.[idA] && trade.unfairConfirm?.votes?.[idB])) {
        // Deux acquittements Discord peuvent revenir en même temps. Garder
        // le nonce et les votes de la confirmation déjà ouverte.
        if (trade.unfairConfirm) return false;
        trade.unfairConfirm = { nonce: require('node:crypto').randomBytes(8).toString('hex'), votes: { [idA]: false, [idB]: false } };
        tcgBridge.demanderSauvegarde();
        const confirmation = trade.unfairConfirm;
        try { await sendSilent(thread, buildTradeUnfairConfirmPayload(trade)); }
        catch (error) {
            // Si le message n'a pas été publié, permettre de relancer la validation.
            if (trade.unfairConfirm === confirmation) {
                trade.unfairConfirm = null;
                trade.lockedOffers[idA] = false;
                trade.lockedOffers[idB] = false;
                tcgBridge.demanderSauvegarde();
            }
            console.error('[RegaDex] Confirmation d’échange non publiée :', error);
        }
        return false;
    }

    // Transfert atomique
    for (const [cid, q] of Object.entries(needA)) {
        uA.cards[cid] -= q;
        if (uA.cards[cid] <= 0) {
            delete uA.cards[cid];
            if (uA.favoriteCardId === cid) uA.favoriteCardId = null;
        }
        uB.cards[cid] = (uB.cards[cid] || 0) + q;
    }
    for (const [cid, q] of Object.entries(needB)) {
        uB.cards[cid] -= q;
        if (uB.cards[cid] <= 0) {
            delete uB.cards[cid];
            if (uB.favoriteCardId === cid) uB.favoriteCardId = null;
        }
        uA.cards[cid] = (uA.cards[cid] || 0) + q;
    }
    if (ptsA > 0 || ptsB > 0) {
        uA.points = Math.max(0, (uA.points || 0) - ptsA + ptsB);
        uB.points = Math.max(0, (uB.points || 0) - ptsB + ptsA);
        P315.spend(uA,ptsA);P315.spend(uB,ptsB);P315.stat(uA,'pointsGained',ptsB);P315.stat(uB,'pointsGained',ptsA);
    }

    if (!isSandboxId(idA) && !isSandboxId(idB)) {
        const acquiredA = P315.acquire(uA, Object.keys(needB).map(getCardByIdAny), getCardByIdAny, 'trade');
        const acquiredB = P315.acquire(uB, Object.keys(needA).map(getCardByIdAny), getCardByIdAny, 'trade');
        trade.progress315Notes = [...acquiredA.notes.map(n=>'<@'+idA+'> '+n), ...acquiredB.notes.map(n=>'<@'+idB+'> '+n)];
        P315.stat(uA,'trades'); P315.stat(uB,'trades');
        wrappedRecordTrade315(uA,needB,needA);wrappedRecordTrade315(uB,needA,needB);
        trade.progress315Notes.push(...progress315(idA,uA,[{type:'new_cards',amount:acquiredA.newCount}]).notes.map(n=>'<@'+idA+'> '+n),...progress315(idB,uB,[{type:'new_cards',amount:acquiredB.newCount}]).notes.map(n=>'<@'+idB+'> '+n));
    }
    trade.unfairConfirm = null;
    uA.stats.tradesCompleted = (uA.stats.tradesCompleted || 0) + 1;
    uB.stats.tradesCompleted = (uB.stats.tradesCompleted || 0) + 1;
    trade.tradeCount = (trade.tradeCount || 0) + 1;
    if (!trade.pointsRewarded) {
        trade.pointsRewarded = true;
        const recipients = [];
        if (ptsA === 0 && ptsB === 0) {
            recipients.push(idA, idB);
        } else if (ptsA > 0 && ptsB === 0) {
            recipients.push(idA);
        } else if (ptsB > 0 && ptsA === 0) {
            recipients.push(idB);
        }
        trade.rewardRecipients = recipients.filter(rid => P315.tradeReward(getOrCreateTcgUser(rid), parisDateKey(), POINTS_PER_TRADE));
    }
    trade.lastActivityAt = Date.now();

    // Les cartes et points ont été transférés.
    // Bloquer les interactions pendant la finalisation
    // des annonces et du récapitulatif.
    trade.finalizing = true;

    // Conserver offerA, offerB, ptsA et ptsB pour les récapitulatifs,
    // mais vider les offres actives immédiatement.
    trade.offers = {
        [idA]: [],
        [idB]: []
    };
    trade.pointOffers = {
        [idA]: 0,
        [idB]: 0
    };

    trade.lockedOffers = {
        [idA]: false,
        [idB]: false
    };

    trade.unfairConfirm = null;

    // Enregistrer le transfert et le verrou avant les opérations réseau suivantes.
    auditEconomy315('trade',idA,{partner:idB,threadId:thread.id,given:needA,received:needB,pointsOut:ptsA,pointsIn:ptsB});
    auditBalance315(idA,uA);auditBalance315(idB,uB);
    tcgBridge.demanderSauvegarde();

    // Protéger toute la finalisation après le transfert.
    // Les cartes ont déjà changé de propriétaire :
    // une erreur d'annonce ne doit pas bloquer le thread.
    try {
        if(!await persistEconomicMutation315(idA))await sendSilent(thread,'⚠️ Échange appliqué, sauvegarde en attente. Ne recommencez pas cet échange.').catch(()=>{});
        const tradeMilestones = [];
        const masteredAfterTrade = [];

        for (const setCfg of getPublicSets()) {
            const msA = checkAndGrantCompletionMilestones(idA, setCfg.number);

            if (msA.unlocked.length > 0) {
                const soldeA = getOrCreateTcgUser(idA).points || 0;

                tradeMilestones.push(
                    `<@${idA}> : ${msA.unlocked.map(m =>
                        `**${m.pct}%** (+${m.reward} pts${m.pct === 100 ? ' & +2 Boosters de Maître' : ''})`
                    ).join(', ')}\n💰 **Nouveau solde : ${soldeA} points RegaDex**`
                );
            }

            for (const sNum of (msA.masteredSets || [])) {
                masteredAfterTrade.push({ uid: idA, setNumber: sNum });
            }

            const msB = checkAndGrantCompletionMilestones(idB, setCfg.number);

            if (msB.unlocked.length > 0) {
                const soldeB = getOrCreateTcgUser(idB).points || 0;

                tradeMilestones.push(
                    `<@${idB}> : ${msB.unlocked.map(m =>
                        `**${m.pct}%** (+${m.reward} pts${m.pct === 100 ? ' & +2 Boosters de Maître' : ''})`
                    ).join(', ')}\n💰 **Nouveau solde : ${soldeB} points RegaDex**`
                );
            }

            for (const sNum of (msB.masteredSets || [])) {
                masteredAfterTrade.push({ uid: idB, setNumber: sNum });
            }
        }

    // Les transferts, statistiques et récompenses
    // sont déjà enregistrés en mémoire.
    // Demander leur sauvegarde avant toute attente réseau.
    tcgBridge.demanderSauvegarde();

    // Rétablir la progression Battle Pass pour
    // les deux participants de l'échange validé.
    try {
        tcgBridge.trackBattlePassProgress(idA, 'tcg_trade', 1);
    } catch (err) {
        console.error(
            `[RegaDex] Erreur Battle Pass échange pour ${idA} :`,
            err
        );
    }

    try {
        tcgBridge.trackBattlePassProgress(idB, 'tcg_trade', 1);
    } catch (err) {
        console.error(
            `[RegaDex] Erreur Battle Pass échange pour ${idB} :`,
            err
        );
    }

    // La quête communautaire est indépendante
    // de la finalisation de cet échange.
    try {
        void Promise.resolve(
            progressCommunityQuest(
                client,
                [{ type: 'trades', amount: 1 }],
                getOrEnsureCommunityQuest().type === 'trades' ? [idA,idB] : null
            )
        ).catch(err => {
            console.error(
                '[RegaDex] Erreur de progression communautaire après échange :',
                err
            );
        });
    } catch (err) {
        console.error(
            '[RegaDex] Impossible de lancer la progression communautaire après échange :',
            err
        );
    }

    const guild = thread.guild;
    const [mA, mB] = await Promise.all([
        guild.members.fetch(idA).catch(() => null),
        guild.members.fetch(idB).catch(() => null)
    ]);
    const nameA = canvasDisplayName(mA||{id:idA},idA,guild);
    const nameB = canvasDisplayName(mB||{id:idB},idB,guild);

    for (const entry of masteredAfterTrade) {
        const masterMember = entry.uid === idA ? mA : mB;
        if (masterMember) {
            await envoyerMaitreDuSetPantheonTcg(client, masterMember, entry.setNumber).catch(() => {});
        }
    }

    const recapBuffer = await renderTradeRecapCanvas(nameA, offerA, nameB, offerB, ptsA, ptsB);
    const dateStr = new Date().toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) + ' à ' +
        new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris' });

    const recList = Array.isArray(trade.rewardRecipients) ? trade.rewardRecipients : [idA, idB];
    const bonusTradeLine = trade.tradeCount === 1
        ? (recList.length === 2
            ? `\n\n🪙 **Bonus de trade :** chacun a reçu **+${POINTS_PER_TRADE} points RegaDex**.`
            : recList.length === 1
                ? `\n\n🪙 **Bonus de trade :** <@${recList[0]}> a reçu **+${POINTS_PER_TRADE} points RegaDex** *(non accordé au bénéficiaire d'un transfert de points)*.`
                : `\n\n🪙 **Bonus de trade :** aucun point bonus accordé *(plafond quotidien atteint ou transfert de points non éligible)*.`)
        : '';

    const recapEmbed=buildTradeRecapEmbed315({trade,nameA,nameB,idA,idB,offerA,offerB,ptsA,ptsB,bonusTradeLine,tradeMilestones,dateStr});

    await sendSilent(thread, {
        embeds: [recapEmbed],
        files: [new AttachmentBuilder(recapBuffer, { name: 'trade_recap.jpg' })]
    }).catch(() => {});

    // Log privé Epsys-only dans 1572168354435964928
    const logChan = await client.channels.fetch(TCG_TRADE_LOG_CHANNEL_ID).catch(() => null);
    if (logChan) {
        const logEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle(`📜 Log d'échange RegaDex — Thread ${thread.name}`)
            .setDescription(
                `📅 **Date :** ${dateStr}\n` +
                `👥 **Échangeur·euses :** **${nameA}** (<@${idA}>) ⇄ **${nameB}** (<@${idB}>)\n` +
                `🧵 **Thread :** <#${thread.id}>\n\n` +
                `**${nameA} → ${nameB} :**\n${formatOfferLines(offerA, null, ptsA)}\n\n` +
                `**${nameB} → ${nameA} :**\n${formatOfferLines(offerB, null, ptsB)}`
            )
            .setImage('attachment://trade_recap_log.jpg')
            .setTimestamp();

        await sendSilent(logChan, {
            embeds: [logEmbed],
            files: [new AttachmentBuilder(recapBuffer, { name: 'trade_recap_log.jpg' })]
        }).catch(() => {});
    }

    // Les offres ont déjà été vidées après le transfert.
    trade.postTradeVotes = {
        [idA]: null,
        [idB]: null
    };

    // Désactiver l'ancien panneau d'échange.
    if (trade.statusMessageId) {
        const oldPanel = await thread.messages
            .fetch(trade.statusMessageId)
            .catch(() => null);

        if (oldPanel) {
            await oldPanel.edit({
                components: []
            }).catch(() => {});
        }

        trade.statusMessageId = null;
    }

        // Enregistrer le message de décision réellement envoyé.
        const decisionMessage = await sendSilent(
            thread,
            buildPostTradeDecisionPayload(trade)
        );

        trade.postTradeMessageId = decisionMessage.id;
        tcgBridge.demanderSauvegarde();

    } catch (err) {
        console.error(
            `[RegaDex] Erreur pendant la finalisation de l'échange dans ${thread.id} :`,
            err
        );

        // Les cartes ont déjà été transférées.
        // Ne jamais recommencer le transfert ici.
        // Préparer uniquement une nouvelle phase de décision.
        trade.postTradeVotes = {
            [idA]: null,
            [idB]: null
        };

        // L'ancien panneau ne doit plus autoriser
        // la modification des offres.
        if (trade.statusMessageId) {
            try {
                const oldPanel = await thread.messages.fetch(
                    trade.statusMessageId
                );

                await oldPanel.edit({
                    components: []
                });
            } catch (panelError) {
                console.error(
                    '[RegaDex] Impossible de désactiver l’ancien panneau :',
                    panelError
                );
            }

            trade.statusMessageId = null;
        }

        // Tenter de proposer les choix de fin d'échange,
        // même si le récapitulatif a échoué.
        try {
            const decisionMessage = await sendSilent(
                thread,
                buildPostTradeDecisionPayload(trade)
            );

            trade.postTradeMessageId = decisionMessage.id;
            tcgBridge.demanderSauvegarde();
        } catch (decisionError) {
            console.error(
                '[RegaDex] Impossible de restaurer les choix de fin d’échange :',
                decisionError
            );
        }

    } finally {
        // Toujours libérer le verrou, même si le rendu,
        // une annonce ou la récupération a échoué.
        trade.finalizing = false;

        try {
            tcgBridge.demanderSauvegarde();
        } catch (saveError) {
            console.error(
                '[RegaDex] Impossible de demander la sauvegarde après échange :',
                saveError
            );
        }
    }

    return true;
}

const annoncesPointsEchangeEnCours = new Set();

async function sendTradeRewardBeforeClose(thread, trade) {
    if (!thread || !trade) return false;

    // Rien à annoncer, ou annonce déjà effectuée.
    if (!trade.pointsRewarded || trade.rewardAnnounced) return true;

    // Une autre tentative est déjà en cours.
    if (annoncesPointsEchangeEnCours.has(thread.id)) return false;

    annoncesPointsEchangeEnCours.add(thread.id);

    try {
        const recipients = Array.isArray(trade.rewardRecipients)
            ? trade.rewardRecipients
            : [trade.initiatorId, trade.targetId];

        if (recipients.length === 0) {
            trade.rewardAnnounced = true;
            tcgBridge.demanderSauvegarde();
            return true;
        }

        const lignes = recipients.map(rid => {
            const ru = getOrCreateTcgUser(rid);
            return `• <@${rid}> : **+${POINTS_PER_TRADE} pts** *(Nouveau solde : **${ru.points} pts**)*`;
        });

        const embed = new EmbedBuilder()
            .setColor(0xf1c40f)
            .setTitle('🪙 Rappel du bonus RegaDex')
            .setDescription(
                `Le bonus de **+${POINTS_PER_TRADE} points RegaDex** a déjà été crédité lors du premier échange réussi de ce fil *(bonus unique par fil)* :\n\n` +
                lignes.join('\n')
            );

        await sendSilent(thread, { embeds: [embed] });

        trade.rewardAnnounced = true;
        tcgBridge.demanderSauvegarde();

        return true;
    } catch (err) {
        console.error(
            `[RegaDex] Impossible d'annoncer les points de l'échange ${thread.id} :`,
            err
        );

        return false;
    } finally {
        annoncesPointsEchangeEnCours.delete(thread.id);
    }
}

async function handleTcgTradeThreadMessage(message) {
    if (!message.channel?.isThread?.()) return false;
    const data = getStoreData();
    const trade = data.activeTrades?.[message.channel.id];
    if (!trade || trade.closed) return false;

    trade.lastActivityAt = Date.now();

    const command = String(message.content || '').trim().toLowerCase();
    if (!trade.isPublic || !trade.canEveryoneTalk) {
        const uid = message.author.id;
        const isTrader = uid === trade.initiatorId || uid === trade.targetId;
        const isStaff = uid === EPSYS_ID || tcgBridge.estModo(message.member);
        if (!isTrader && !isStaff) {
            await message.delete().catch(() => {});
            return true;
        }
    }
    const isMenuRefresh = /^!(?:up|trade)$/.test(command);
    if (isMenuRefresh) {
        const old = trade.statusMessageId ? await message.channel.messages.fetch(trade.statusMessageId).catch(() => null) : null;
        if (old) await old.edit({ components: [] }).catch(() => {});
        const panel = await sendSilent(message.channel, buildTradeThreadPayload(trade)).catch(() => null);
        if (panel) { trade.statusMessageId = panel.id; trade.menuMessageIds = [panel.id]; trade.messagesSinceMenu = 0; tcgBridge.demanderSauvegarde?.(); }
        await message.delete().catch(() => {});
        return true;
    }
    if (!message.author.bot && !command.startsWith('!')) {
        trade.messagesSinceMenu = (trade.messagesSinceMenu || 0) + 1;
        if (trade.messagesSinceMenu >= 15) {
            const old = trade.statusMessageId ? await message.channel.messages.fetch(trade.statusMessageId).catch(() => null) : null;
            if (old) await old.edit({ components: [] }).catch(() => {});
            const panel = await sendSilent(message.channel, buildTradeThreadPayload(trade)).catch(() => null);
            if (panel) { trade.statusMessageId = panel.id; trade.menuMessageIds = [panel.id]; trade.messagesSinceMenu = 0; tcgBridge.demanderSauvegarde?.(); }
        }
    }
    return false;
}

async function verifierInactiviteTradesTcg(client) {
    const data = getStoreData();
    if (!data.activeTrades) return;

    const now = Date.now();
    let changed = false;

    for (const [threadId, trade] of Object.entries(data.activeTrades)) {
        if (!trade) {
            delete data.activeTrades[threadId];
            changed = true;
            continue;
        }

        // Une fermeture demandée mais non terminée doit
        // rester suivie pour permettre une nouvelle tentative.
        if (trade.closed) {
            trade.closed = false;
            trade.lastActivityAt = Date.now() - TRADE_INACTIVITY_MS;
            changed = true;
        }

        // Récupérer une finalisation interrompue sans
        // transférer les cartes une deuxième fois.
        if (
            trade.finalizing &&
            now - (trade.lastActivityAt || now) >= 5 * 60 * 1000
        ) {
            try {
                const thread = await client.channels.fetch(threadId);

                if (!thread) {
                    throw new Error('Thread introuvable');
                }

                // Désactiver l'ancien panneau d'offres.
                if (trade.statusMessageId) {
                    const oldPanel = await thread.messages
                        .fetch(trade.statusMessageId)
                        .catch(() => null);

                    if (oldPanel) {
                        await oldPanel.edit({
                            components: []
                        });
                    }

                    trade.statusMessageId = null;
                }

                // Préserver les votes existants lorsqu'ils
                // ont déjà été enregistrés.
                if (!trade.postTradeVotes) {
                    trade.postTradeVotes = {
                        [trade.initiatorId]: null,
                        [trade.targetId]: null
                    };
                }

                // Créer le message de décision de secours.
                const decisionMessage = await sendSilent(
                    thread,
                    buildPostTradeDecisionPayload(trade)
                );

                // Enregistrer le seul message autorisé
                // à recevoir les prochains votes.
                trade.postTradeMessageId = decisionMessage.id;

                trade.finalizing = false;
                trade.lastActivityAt = Date.now();
                changed = true;

                console.log(
                    `[RegaDex] Échange ${threadId} récupéré après interruption.`
                );

            } catch (err) {
                console.error(
                    `[RegaDex] Échec de récupération de l'échange ${threadId} :`,
                    err
                );
            }

            continue;
        }

        // Ne pas fermer un échange en cours de finalisation.
        if (trade.finalizing) continue;

        if (now - (trade.lastActivityAt || now) >= TRADE_INACTIVITY_MS) {
            const thread = await client.channels
                .fetch(threadId)
                .catch(() => null);

            if (!thread) {
                console.warn(
                    `[RegaDex] Échange ${threadId} expiré : thread inaccessible, fermeture reportée.`
                );
                continue;
            }

            const hadTrades = (trade.tradeCount || 0) >= 1;

            if (hadTrades) {
                const annonceOk = await sendTradeRewardBeforeClose(thread, trade);

                if (!annonceOk) {
                    console.warn(
                        `[RegaDex] Échange ${threadId} : annonce des points impossible, fermeture reportée.`
                    );
                    continue;
                }

                try {
                    await thread.setLocked(true);
                    await thread.setArchived(true);
                } catch (err) {
                    console.error(
                        `[RegaDex] Impossible d'archiver l'échange ${threadId} :`,
                        err
                    );
                    continue;
                }
            } else {
                try {
                    await thread.delete();
                } catch (err) {
                    console.error(
                        `[RegaDex] Impossible de supprimer l'échange inactif ${threadId} :`,
                        err
                    );
                    continue;
                }
            }

            delete data.activeTrades[threadId];
            changed = true;
        }
    }

    if (changed) {
        tcgBridge.demanderSauvegarde();
    }
}

// ==========================================
//   COMMANDES ADMIN (EPSYS-ONLY)
// ==========================================

function buildPullChancePayload(sessionId, session, guild) {
    const data = getStoreData();
    const boosts = data.pullBoosts || {};
    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(cardCatalog.length / perPage));
    const safePage = Math.max(0, Math.min(session.cardPage || 0, totalPages - 1));
    session.cardPage = safePage;

    const cardSlice = cardCatalog.slice(safePage * perPage, (safePage + 1) * perPage);
    const selectedCard = session.cardId ? cardById.get(session.cardId) : null;

    let targetLabel = '*Aucune cible sélectionnée*';
    if (session.targetKey === PULL_BOOST_ROLE_KEY) {
        targetLabel = `👥 Tous les <@&${TCG_ROLE_ID}>`;
    } else if (session.targetKey) {
        const m = guild?.members?.cache?.get(session.targetKey);
        targetLabel = `👤 <@${session.targetKey}>${m ? ` (${m.displayName})` : ''}`;
    }

    const cardLabel = selectedCard
        ? `${RARITY_META[selectedCard.rarity]?.emoji || '🃏'} \`${selectedCard.id}\` **${selectedCard.name}** (*${selectedCard.rarity}*${selectedCard.isHolo ? ' • Holo' : ''})`
        : '*Aucune carte sélectionnée*';
    const multLabel = session.mult === 1
        ? '×1 *(Retirer le boost)*'
        : session.mult === PULL_BOOST_GUARANTEED
            ? '🎯 **Garantie 1× (par booster)**'
            : session.mult === PULL_BOOST_ONCE
                ? '🎁 **Garantie au prochain booster uniquement**'
                : session.mult === PULL_BOOST_TRIPLE
                    ? '🤡 **Full Troll 3× (tout le booster, tout set)**'
                    : `**×${session.mult}**`;

    const activeLines = [];
    for (const [tKey, cardMap] of Object.entries(boosts)) {
        if (!cardMap || typeof cardMap !== 'object') continue;
        const entries = Object.entries(cardMap).filter(([, m]) =>
            m === PULL_BOOST_GUARANTEED ||
            m === PULL_BOOST_ONCE ||
            m === PULL_BOOST_TRIPLE ||
            (typeof m === 'number' && m > 1)
        );
        if (entries.length === 0) continue;
        const tStr = tKey === PULL_BOOST_ROLE_KEY ? `<@&${TCG_ROLE_ID}>` : `<@${tKey}>`;
        const cStr = entries.map(([cid, m]) => {
            const c = cardById.get(cid);
            const boostTxt = m === PULL_BOOST_TRIPLE
                ? '🤡 **Full Troll 3×**'
                : m === PULL_BOOST_GUARANTEED
                    ? '🎯 **Garantie 1×**'
                    : m === PULL_BOOST_ONCE
                        ? '🎁 **Garantie prochain booster**'
                        : `**×${m}**`;
            return `\`${cid}\` ${c ? c.name : ''} (${boostTxt})`;
        }).join(', ');
        activeLines.push(`• ${tStr} : ${cStr}`);
    }

    const embed = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle('🎯 Panneau !tcgpullchance (Epsys-Only)')
        .setDescription(
            `Modifie les probabilités de tirage d'une carte précise pour un·e membre ou tout le rôle <@&${TCG_ROLE_ID}>.\n\n` +
            `• **Cible :** ${targetLabel}\n` +
            `• **Carte :** ${cardLabel}\n` +
            `• **Multiplicateur :** ${multLabel}\n` +
            `────────────────────────────────────────\n` +
            `### Taux de base par carte (hors bonus)\n` +
            RARITY_LIST.filter(r=>r!=='Secrète').map(r=>`${r} : **${RARITY_WEIGHTS[r].toLocaleString('fr-FR',{maximumFractionDigits:2})} %**`).join(' · ') + '\n' +
            `Secrète : **${RARITY_WEIGHTS['Secrète'].toLocaleString('fr-FR')} %** de poids supplémentaire au Set 2 (normalisation à 100 %, aucune au Set 1).\n\n` +
            `### 📌 Boosts actifs actuellement\n` +
            (activeLines.length > 0 ? activeLines.join('\n').slice(0, 1800) : '*Aucun boost actif (taux normaux à 100%).*')
        )
        .setFooter({ text: `${SET1_NAME} • Page cartes ${safePage + 1}/${totalPages}` });

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:pc:role:${sessionId}`)
            .setLabel('Rôle Collectionneur.euse')
            .setEmoji('👥')
            .setStyle(session.targetKey === PULL_BOOST_ROLE_KEY ? ButtonStyle.Success : ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`tcg:pc:cpage:${sessionId}:${safePage - 1}`)
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(safePage <= 0),
        new ButtonBuilder()
            .setCustomId(`tcg:pc:cpage:${sessionId}:${safePage + 1}`)
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(safePage >= totalPages - 1),
        new ButtonBuilder()
            .setCustomId(`tcg:pc:clear:${sessionId}`)
            .setLabel('Reset cible')
            .setEmoji('🧹')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!session.targetKey),
        buildCloseButton(EPSYS_ID)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
            .setCustomId(`tcg:pc:user:${sessionId}`)
            .setPlaceholder('Ou choisir un·e membre spécifique...')
    );

    const row3 = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId(`tcg:pc:card:${sessionId}`)
            .setPlaceholder(`Choisir une carte (Page ${safePage + 1}/${totalPages})...`)
            .addOptions(cardSlice.length > 0
                ? cardSlice.map(c => ({
                    label: `${c.id} • ${c.name}`.slice(0, 100),
                    description: `${c.category} • ${c.rarity}${c.isHolo ? ' • Holo' : ''}`.slice(0, 100),
                    value: c.id,
                    default: session.cardId === c.id
                }))
                : [{ label: 'Aucune carte chargée', value: 'none' }])
    );

    const row4 = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId(`tcg:pc:mult:${sessionId}`)
            .setPlaceholder('Choisir le multiplicateur de chance...')
            .addOptions(PULL_MULTIPLIERS.map(m => {
                if (m === PULL_BOOST_GUARANTEED) {
                    return {
                        label: '🎯 Garantie 1× à tous les coups',
                        description: 'La carte tombera 1 fois dans chaque booster de son set',
                        value: PULL_BOOST_GUARANTEED,
                        default: session.mult === PULL_BOOST_GUARANTEED
                    };
                }
                if (m === PULL_BOOST_ONCE) {
                    return {
                        label: '🎁 Garantie au prochain booster seulement',
                        description: 'Une seule carte garantie, puis bonus supprimé',
                        value: PULL_BOOST_ONCE,
                        default: session.mult === PULL_BOOST_ONCE
                    };
                }
                if (m === PULL_BOOST_TRIPLE) {
                    return {
                        label: '🤡 Full Troll 3× (Tout le booster)',
                        description: 'Les 3 cartes du booster seront cette carte (peu importe le set)',
                        value: PULL_BOOST_TRIPLE,
                        default: session.mult === PULL_BOOST_TRIPLE
                    };
                }
                return {
                    label: m === 1 ? '×1 — Retirer le boost (Taux normal)' : `×${m} — Chance de pull multipliée par ${m}`,
                    value: String(m),
                    default: session.mult === m
                };
            }))
    );

    const hasAnyBoost = activeLines.length > 0;
    const row5 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:pc:apply:${sessionId}`)
            .setLabel(
                session.mult === 1
                    ? 'Retirer le boost'
                    : session.mult === PULL_BOOST_GUARANTEED
                        ? 'Appliquer : Garantie 1×'
                        : session.mult === PULL_BOOST_ONCE
                            ? 'Garantir au prochain booster'
                            : session.mult === PULL_BOOST_TRIPLE
                                ? 'Appliquer : Full Troll 3×'
                                : `Appliquer ×${session.mult}`
            )
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success)
            .setDisabled(!session.targetKey || !session.cardId),
        new ButtonBuilder()
            .setCustomId(`tcg:pc:clearall:${sessionId}`)
            .setLabel('Tout supprimer')
            .setEmoji('🗑️')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!hasAnyBoost)
    );

    return { embeds: [embed], components: [row1, row2, row3, row4, row5] };
}

function formatPunitionFactor(factor) {
    if (factor === 0) return '🚫 0% (Bloqué)';
    if (factor === 0.1) return '÷10';
    if (factor === 0.2) return '÷5';
    if (factor === 0.5) return '÷2';
    return 'Normal';
}

function buildPunitionPayload(sessionId, session, guild) {
    const data = getStoreData();
    const allPunishments = data.pullPunishments || {};
    const targetId = session.targetUserId || null;
    const userPunish = targetId ? (allPunishments[targetId] || {}) : {};

    let targetLabel = '*Aucun·e membre sélectionné·e*';
    if (targetId) {
        const m = guild?.members?.cache?.get(targetId);
        targetLabel = `👤 <@${targetId}>${m ? ` (${m.displayName})` : ''}`;
    }

    const restrictionLines = PUNITION_RARITIES.map(r => {
        const f = typeof userPunish[r.rarity] === 'number' ? userPunish[r.rarity] : 1;
        return `${r.emoji} **${r.rarity} :** ${formatPunitionFactor(f)}`;
    }).join('  •  ');

    let ratesLine = '';
    if (targetId && cardCatalog.length > 0) {
        const m = guild?.members?.cache?.get(targetId) || null;
        const summary = getRarityPullSummary(targetId, m);
        const rateParts = RARITY_LIST.map(r => {
            const meta = RARITY_META[r] || RARITY_META['Commune'];
            return `${meta.emoji} ${r} **${formatPullPercent(summary[r])}%**`;
        });
        ratesLine = `\n🎲 **Taux réels actuels :**\n${rateParts.join(' • ')}\n`;
    }

    const activeLines = [];
    for (const [uid, map] of Object.entries(allPunishments)) {
        if (!map || typeof map !== 'object') continue;
        const entries = PUNITION_RARITIES
            .filter(r => typeof map[r.rarity] === 'number' && map[r.rarity] >= 0 && map[r.rarity] < 1)
            .map(r => `${r.emoji} ${r.rarity} (**${formatPunitionFactor(map[r.rarity])}**)` );
        if (entries.length === 0) continue;
        activeLines.push(`• <@${uid}> : ${entries.join(', ')}`);
    }

    const hasTargetPunish = Boolean(targetId && PUNITION_RARITIES.some(r => typeof userPunish[r.rarity] === 'number' && userPunish[r.rarity] < 1));

    const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('⚖️ Panneau !tcgpunition (Epsys-Only)')
        .setDescription(
            `Réduit ou bloque les chances de tirer des cartes **Épiques**, **Légendaires**, **Full Art** et **Négatives** pour un·e membre.\n` +
            `-# Clique sur un bouton de rareté pour alterner : \`Normal → ÷2 → ÷5 → ÷10 → 0% (Bloqué)\`\n\n` +
            `• **Cible :** ${targetLabel}\n` +
            `• **Restrictions :** ${restrictionLines}` +
            ratesLine +
            `\n────────────────────────────────────────\n` +
            `### 📌 Punitions actives actuellement\n` +
            (activeLines.length > 0 ? activeLines.join('\n').slice(0, 1600) : '*Aucune punition active sur le serveur.*')
        )
        .setFooter({ text: `${SET1_NAME} • Commande secrète Epsys-Only` });

    const row1 = new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
            .setCustomId(`tcg:pun:user:${sessionId}`)
            .setPlaceholder('Choisir ou changer le/la membre ciblé·e...')
    );

    const row2 = new ActionRowBuilder().addComponents(
        ...PUNITION_RARITIES.map(r => {
            const f = targetId && typeof userPunish[r.rarity] === 'number' ? userPunish[r.rarity] : 1;
            const style = f === 0 ? ButtonStyle.Danger : (f < 1 ? ButtonStyle.Primary : ButtonStyle.Secondary);
            return new ButtonBuilder()
                .setCustomId(`tcg:pun:rar:${sessionId}:${r.code}`)
                .setLabel(`${r.rarity} : ${f === 0 ? '0% (Bloqué)' : formatPunitionFactor(f)}`)
                .setEmoji(r.emoji)
                .setStyle(style)
                .setDisabled(!targetId);
        })
    );

    const row3 = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:pun:all5:${sessionId}`)
            .setLabel('Tout ÷5')
            .setEmoji('📉')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(!targetId),
        new ButtonBuilder()
            .setCustomId(`tcg:pun:all0:${sessionId}`)
            .setLabel('Tout bloquer (0%)')
            .setEmoji('🚫')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(!targetId),
        new ButtonBuilder()
            .setCustomId(`tcg:pun:clear:${sessionId}`)
            .setLabel('Lever punition')
            .setEmoji('✅')
            .setStyle(ButtonStyle.Success)
            .setDisabled(!hasTargetPunish),
        new ButtonBuilder()
            .setCustomId(`tcg:pun:clearall:${sessionId}`)
            .setLabel('Tout reset')
            .setEmoji('🗑️')
            .setStyle(ButtonStyle.Danger)
            .setDisabled(activeLines.length === 0),
        buildCloseButton(EPSYS_ID)
    );

    return { embeds: [embed], components: [row1, row2, row3] };
}

function walkProxyStats(dir) {
    let files = 0;
    let bytes = 0;
    const byDim = {};
    const scan = (curr) => {
        if (!fs.existsSync(curr)) return;
        for (const entry of fs.readdirSync(curr, { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue;
            const full = path.join(curr, entry.name);
            if (entry.isDirectory()) {
                scan(full);
            } else if (entry.name.toLowerCase().endsWith('.png')) {
                files++;
                let sz = 0;
                try { sz = fs.statSync(full).size; } catch (err) { if (err?.code !== 'ENOENT') console.warn('[TCG] Taille de proxy indisponible :', full, err); }
                bytes += sz;
                const parentName = path.basename(curr);
                const dimKey = /^\d+x\d+$/.test(parentName) ? parentName : 'autre';
                if (!byDim[dimKey]) byDim[dimKey] = { files: 0, bytes: 0 };
                byDim[dimKey].files++;
                byDim[dimKey].bytes += sz;
            }
        }
    };
    scan(dir);
    return { files, bytes, byDim };
}

function collectProxyJobs(targetScope = 'all') {
    const scope = String(targetScope || 'all').toLowerCase();
    // Le warmup est Epsys-only : un Set privé peut donc être ciblé ici sans
    // le rendre visible aux commandes publiques ni l'inclure dans « Tout ».
    const targetSets = ['all','binder'].includes(scope)
        ? getPublicSets()
        : (scope.startsWith('set:')
            ? getActiveSets().filter(s => s.number === parseInt(scope.slice(4), 10))
            : []);
    const includePerso = ['all','binder','perso'].includes(scope);

    const jobs = [];
    const seenJobKeys = new Set();
    const mysterySizes = new Map();
    const logoTargets = [];

    for (const setCfg of targetSets) {
        const setCards = getSetCatalog(setCfg.number, true);
        if (setCards.length === 0) continue;

        if (setAssets[setCfg.number]?.logo) {
            logoTargets.push({
                path: setAssets[setCfg.number].logo,
                cacheKey: `Set${setCfg.number}_Logo_header.png`
            });
        }

        const sizeMap = new Map();
        const catCounts = {
            complet: setCards.length,
            ...Object.fromEntries(CATEGORIES.map(cat => [cat, setCards.filter(c => c.category === cat).length]))
        };
        for (const count of Object.values(catCounts)) {
            for (const mode of ['4', '18', '36', 'all']) {
                const grid = getBinderGridConfig(mode, count);
                const dims = computeBinderCardDims(1600, 900, grid);
                const key = `${dims.cardW}x${dims.cardH}`;
                if (!sizeMap.has(key)) {
                    sizeMap.set(key, { w: dims.cardW, h: dims.cardH, glow: true, mystery: true });
                }
            }
        }
        if (!sizeMap.has('285x399')) {
            sizeMap.set('285x399', { w: 285, h: 399, glow: true, mystery: false });
        }

        for (const [k, s] of sizeMap.entries()) {
            if (s.mystery && !mysterySizes.has(k)) {
                mysterySizes.set(k, { w: s.w, h: s.h });
            }
            for (const card of setCards) {
                const jobKey = `${card.id}|${k}`;
                if (!seenJobKeys.has(jobKey)) {
                    seenJobKeys.add(jobKey);
                    jobs.push({ card, w: s.w, h: s.h, glow: s.glow });
                }
            }
        }
    }

    if (includePerso && persoCatalog.length > 0) {
        const persoSizeMap = new Map();
        for (const mode of ['4', '18', '36', 'all']) {
            const grid = getBinderGridConfig(mode, persoCatalog.length);
            const dims = computeBinderCardDims(1600, 900, grid);
            const key = `${dims.cardW}x${dims.cardH}`;
            if (!persoSizeMap.has(key)) {
                persoSizeMap.set(key, { w: dims.cardW, h: dims.cardH, glow: true });
            }
        }
        for (const [k, s] of persoSizeMap.entries()) {
            for (const card of persoCatalog) {
                const jobKey = `${card.id}|${k}`;
                if (!seenJobKeys.has(jobKey)) {
                    seenJobKeys.add(jobKey);
                    jobs.push({ card, w: s.w, h: s.h, glow: s.glow });
                }
            }
        }
    }

    return {
        jobs,
        mysterySizes: [...mysterySizes.values()],
        logoTargets,
        marketJobs: scope==='all' ? collectMarketProxyJobs('market') : scope.startsWith('market') ? collectMarketProxyJobs(scope) : [],
        collectionJobs: ['all','collections'].includes(scope)?collectCollectionProxyJobs():[],
        arcadeJobs: ['all','arcade'].includes(scope)?collectArcadeProxyJobs():[]
    };
}

function proxyScopeLabel(scope) {
    if(scope==='all')return 'Tout le RegaDex (Sets publics, perso, marché, collections, Arcade)';
    if(scope==='arcade')return 'RegaDex Arcade · tous les mini-jeux';
    if(scope==='collections')return 'Collections thématiques';
    if(scope==='binder')return 'Classeurs et cartes perso';
    if(scope==='perso')return 'Cartes Perso';
    if(scope==='market')return 'Marché complet';
    if(scope==='marketactive')return 'Offres en vente actuellement';
    if(scope.startsWith('market:'))return 'Marché · '+getSetConfig(Number(scope.split(':')[1])).name;
    if(scope.startsWith('set:'))return getSetConfig(Number(scope.split(':')[1])).name;
    return scope;
}
function validProxyScope(scope) {
    return ['all','binder','perso','market','marketactive','collections','arcade'].includes(scope) ||
        getActiveSets().some(set=>scope==='set:'+set.number) ||
        getPublicSets().some(set=>scope==='market:'+set.number);
}
function proxyWarmupCount(prep) {
    return prep.jobs.length+prep.marketJobs.length+prep.collectionJobs.length+prep.arcadeJobs.length+prep.logoTargets.length+(assetPaths.mysteryCard?prep.mysterySizes.length:0);
}
function clearProxyMemory() {
    proxyRamCache.clear();marketStaticCanvases.clear();
    if(proxyRamClearTimer){clearTimeout(proxyRamClearTimer);proxyRamClearTimer=null;}
}
function proxyButton(action,label,emoji,style=ButtonStyle.Secondary,disabled=false) {
    return new ButtonBuilder().setCustomId('tcg:proxy:'+action+':'+EPSYS_ID).setLabel(label).setEmoji(emoji).setStyle(style).setDisabled(disabled);
}
function proxyDashboardPayload(page='home', notice='') {
    const stats=walkProxyStats(TCG_PROXIES_DIR),market=walkProxyStats(marketProxyRoot());
    const mb=n=>(n/1048576).toFixed(2)+' Mo';
    const busy=proxyWarmupRunning;
    const collectionJobs=collectCollectionProxyJobs();
    const collectionReady=collectionJobs.filter(marketProxyOnDisk).length;
    const arcadeJobs=collectArcadeProxyJobs(),arcadeReady=arcadeJobs.filter(marketProxyOnDisk).length;
    const embed=new EmbedBuilder().setColor(lastProxyWriteError?0xe67e22:0x398bd0).setTitle('🗂️ Proxies RegaDex — '+({home:'Tableau de bord',market:'Diagnostic marché',formats:'Formats sur disque',purge:'Maintenance',purgeMarket:'Maintenance marché'}[page]||'Tableau de bord'))
        .setDescription((notice?notice+'\n\n':'')+(busy?'🔥 **Génération manuelle en cours**':marketProxyWorkerBusy||marketProxyQueue.size?'⚙️ **Préparation automatique du marché / collections / Arcade en cours**':'✅ Aucune génération manuelle en cours')+'\n-# Les rendus du marché, des collections et de l’Arcade utilisent leurs proxies.');
    embed.addFields(
        {name:'💾 Disque',value:stats.files+' fichiers · '+mb(stats.bytes),inline:true},
        {name:'🧠 RAM',value:proxyRamCache.size+'/'+PROXY_MAX_RAM_ITEMS+' miniatures · TTL 2 min',inline:true},
        {name:'🛍️ Marché',value:market.files+' fichiers · '+mb(market.bytes),inline:true},
        {name:'⚙️ File automatique',value:marketProxyQueue.size+' en attente · '+proxyInFlight.size+' traitement(s)',inline:true},
        {name:'⏱️ Dernier canvas marché',value:marketProxyMetrics.lastRenderMs===null?'Pas encore mesuré':marketProxyMetrics.lastRenderMs+' ms (hors envoi Discord)',inline:true},
        {name:'📚 Collections',value:collectionReady+' / '+collectionJobs.length+' proxies présents',inline:true},
        {name:'🎮 Arcade',value:arcadeReady+' / '+arcadeJobs.length+' proxies présents · RAM '+arcadeProxyMetrics.ram+' · Disque '+arcadeProxyMetrics.disk+' · Manquants '+arcadeProxyMetrics.missing,inline:true},
        {name:'⏱️ Dernière collection',value:collectionProxyMetrics.lastRenderMs===null?'Pas encore mesuré':collectionProxyMetrics.lastRenderMs+' ms (hors envoi Discord)',inline:true},
        {name:'📦 Volume',value:lastProxyWriteError?'⚠️ '+String(lastProxyWriteError).slice(0,220):'Aucune erreur d’écriture signalée',inline:true}
    );
    if(page==='market'){
        const all=collectMarketProxyJobs('market'),active=collectMarketProxyJobs('marketactive');
        const ready=jobs=>jobs.filter(marketProxyOnDisk).length;
        embed.addFields({name:'📋 Couverture des offres en vente',value:ready(active)+' / '+active.length+' fichiers non vides',inline:false},
            {name:'🗃️ Couverture catalogue public',value:ready(all)+' / '+all.length+' fichiers non vides',inline:false},
            {name:'📐 Formats du marché',value:MARKET_PROXY_FORMATS.map(f=>'• '+f.label+' : '+f.w+' × '+f.h).join('\n'),inline:false},
            {name:'📊 Depuis le démarrage',value:'RAM : '+marketProxyMetrics.ram+' · Disque : '+marketProxyMetrics.disk+' · Manquants : '+marketProxyMetrics.missing+'\nGénérés automatiquement : '+marketProxyMetrics.generated+' · Échecs : '+marketProxyMetrics.failed,inline:false});
        embed.setFooter({text:'La présence d’un fichier n’est pas une validation complète de son contenu.'});
    } else if(page==='formats'){
        const lines=Object.entries(stats.byDim).sort((a,b)=>a[0].localeCompare(b[0])).map(([k,v])=>'• '+k+' : '+v.files+' · '+mb(v.bytes));
        let chunk='';
        for(const line of lines){if((chunk+line).length>950){embed.addFields({name:'📐 Formats',value:chunk});chunk='';}chunk+=line+'\n';if(embed.data.fields.length>=14)break;}
        if(chunk||!lines.length)embed.addFields({name:'📐 Formats',value:chunk||'Aucun fichier'});
    }
    if(page==='purge'||page==='purgeMarket'){
        const onlyMarket=page==='purgeMarket';
        embed.addFields({name:'⚠️ Confirmation requise',value:onlyMarket?'Supprimer uniquement les miniatures du marché. Les offres en cours seront préparées à nouveau.':'Supprimer tous les proxies sur disque. Les cartes originales, les collections et les gemmes ne sont pas touchées.'});
        return {content:null,embeds:[embed],components:[new ActionRowBuilder().addComponents(proxyButton(onlyMarket?'confirmmarket':'confirmall','Confirmer la purge','🗑️',ButtonStyle.Danger,busy),proxyButton('home','Annuler','↩️'),buildCloseButton(EPSYS_ID))]};
    }
    const options=[
        {label:'RegaDex Arcade',value:'arcade',description:'Cartes et fonds des mini-jeux'},
        {label:'Collections thématiques',value:'collections',description:'Miniatures couleur et gris'},
        {label:'Tous les classeurs + cartes perso',value:'binder',description:'Sans le marché ni les collections'},
        ...getActiveSets().map(set=>({label:set.name,value:'set:'+set.number,description:'Proxies du classeur de ce Set'})),
        ...getPublicSets().map(set=>({label:'Marché · '+set.name,value:'market:'+set.number,description:'Tous les formats du marché de ce Set'})),
        {label:'Cartes Perso',value:'perso',description:'Proxies des cartes personnalisées'}
    ].slice(0,25);
    return {content:null,embeds:[embed],components:[
        new ActionRowBuilder().addComponents(proxyButton('home','Actualiser','🔄'),proxyButton('market','Diagnostic marché','📊',page==='market'?ButtonStyle.Primary:ButtonStyle.Secondary),proxyButton('formats','Formats','📐',page==='formats'?ButtonStyle.Primary:ButtonStyle.Secondary)),
        new ActionRowBuilder().addComponents(proxyButton('run:marketactive','Offres actuelles','⚡',ButtonStyle.Success,busy),proxyButton('run:market','Marché complet','🛍️',ButtonStyle.Primary,busy),proxyButton('run:collections','Collections','📚',ButtonStyle.Primary,busy),proxyButton('run:arcade','Arcade','🎮',ButtonStyle.Primary,busy),proxyButton('run:all','Tout générer','🔥',ButtonStyle.Success,busy)),
        new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tcg:proxy:gen:'+EPSYS_ID).setPlaceholder('Générer par Set ou par usage…').setDisabled(busy).addOptions(options)),
        new ActionRowBuilder().addComponents(proxyButton('ram','Vider la RAM','🧠'),proxyButton('purgeMarket','Purger marché','🧹',ButtonStyle.Danger,busy),proxyButton('purge','Tout purger','🗑️',ButtonStyle.Danger,busy),buildCloseButton(EPSYS_ID))
    ]};
}
function proxyProgressPayload(scopeLabel,done,total,generated,existing,failed,started,finished=false) {
    const pct=total?Math.round(done/total*100):100,filled=Math.round(pct/10);
    const embed=new EmbedBuilder().setColor(finished?(failed?0xe67e22:0x2ecc71):0xf1c40f)
        .setTitle(finished?'✅ Préparation terminée':'🔥 Préparation des proxies')
        .setDescription('**'+scopeLabel+'**\n\n'+ '█'.repeat(filled)+'░'.repeat(10-filled)+' **'+pct+' %**\n'+done+' / '+total+' fichiers vérifiés')
        .addFields({name:'🆕 Générés',value:String(generated),inline:true},{name:'💾 Déjà prêts',value:String(existing),inline:true},{name:'⚠️ Échecs',value:String(failed),inline:true},{name:'⏱️ Durée',value:((Date.now()-started)/1000).toFixed(1)+' s',inline:true});
    if(lastProxyWriteError)embed.addFields({name:'Écriture disque',value:String(lastProxyWriteError).slice(0,500)});
    return {content:null,embeds:[embed],components:finished?[new ActionRowBuilder().addComponents(proxyButton('home','Tableau de bord','↩️',ButtonStyle.Primary),proxyButton('market','Diagnostic marché','📊'),buildCloseButton(EPSYS_ID))]:[]};
}
async function runProxyWarmup(targetScope, scopeLabel, onProgressEdit) {
    if(proxyWarmupRunning)return false;
    proxyWarmupRunning=true;
    const started=Date.now();
    let done=0,generated=0,existing=0,failed=0,lastEdit=0,total=0;
    try{
        const prep=collectProxyJobs(targetScope);total=proxyWarmupCount(prep);
        const update=async finished=>{if(onProgressEdit)await onProgressEdit(proxyProgressPayload(scopeLabel,done,total,generated,existing,failed,started,finished));};
        await update(false);
        const work=[
            ...[...prep.arcadeJobs,...prep.marketJobs,...prep.collectionJobs].map(job=>({run:()=>getOrCreateProxyImage(job.source,job.file,job.w,job.h,job.fx),disk:()=>marketProxyOnDisk(job)})),
            ...prep.logoTargets.map(lg=>({run:()=>loadAssetProxy(lg.path,184,76,{cacheKey:lg.cacheKey})})),
            ...(assetPaths.mysteryCard?prep.mysterySizes.map(m=>({run:()=>loadAssetProxy(assetPaths.mysteryCard,m.w,m.h,{mysteryShadow:true})})):[]),
            ...prep.jobs.map(job=>({run:()=>loadCardProxy(job.card,job.w,job.h,{glow:job.glow})}))
        ];
        for(const item of work){
            let result=null;try{result=await item.run();}catch(error){console.warn('[TCG] Warmup proxy :',error?.message||error);}
            done++;if(!result||(item.disk&&!item.disk()))failed++;else if(result.fromDisk)existing++;else generated++;
            if(!result?.fromDisk||done%15===0)await new Promise(resolve=>setTimeout(resolve,12));
            if(Date.now()-lastEdit>=3000){lastEdit=Date.now();await update(false);}
        }
        await update(true);return true;
    }finally{proxyWarmupRunning=false;scheduleMarketProxyWorker();}
}
function purgeProxyFiles(onlyMarket=false) {
    if(proxyWarmupRunning||arcadePreparation||marketProxyWorkerBusy||proxyInFlight.size||marketProxyReads.size)return null;
    clearProxyMemory();marketProxyQueue.clear();marketProxyRetryAt.clear();
    if(marketProxyTimer){clearTimeout(marketProxyTimer);marketProxyTimer=null;}
    let removed=0,failed=0;
    const root=onlyMarket?marketProxyRoot():TCG_PROXIES_DIR;
    if(fs.existsSync(root))for(const entry of fs.readdirSync(root)){
        if(entry.startsWith('.'))continue;
        try{fs.rmSync(path.join(root,entry),{recursive:true,force:true});removed++;}catch(error){failed++;console.warn('[TCG] Purge proxy :',error);}
    }
    if(!failed)lastProxyWriteError=null;
    prepareActiveMarketProxies();
    prepareCollectionProxies();
    prepareArcadeProxies();
    return {removed,failed};
}

function getPersoCardOwners(cardId) {
    const data = getStoreData();
    const owners = [];
    for (const [uid, u] of Object.entries(data.users || {})) {
        if (!isSandboxId(uid) && (u?.cards?.[cardId] || 0) > 0) {
            owners.push(uid);
        }
    }
    return owners;
}

function buildPersoAdminPayload(selectedCardId = null, requestedPage = 0, guild = null) {
    if (persoCatalog.length === 0) {
        const embed = new EmbedBuilder()
            .setColor(0xff6b9d)
            .setTitle('🌟 Cartes Perso RegaDex (0)')
            .setDescription(
                `Aucune carte personnalisée n'a été détectée dans \`TCG/Cartes Perso\`.\n\n` +
                `**Format attendu :** \`Spé-01 - Nom de la carte.png\`\n` +
                `Dépose tes cartes dans \`TCG/Cartes Perso/\` puis clique sur **🔄 Recharger** !`
            );
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('tcg:persoview:rescan:0:none')
                .setLabel('Recharger le dossier')
                .setEmoji('🔄')
                .setStyle(ButtonStyle.Primary),
            buildCloseButton(EPSYS_ID)
        );
        return { embeds: [embed], files: [], components: [row] };
    }

    let selectedIdx = selectedCardId ? persoCatalog.findIndex(c => c.id === selectedCardId) : 0;
    if (selectedIdx === -1) selectedIdx = 0;
    const perPage = 25;
    const totalPages = Math.max(1, Math.ceil(persoCatalog.length / perPage));
    const safePage = selectedCardId
        ? Math.floor(selectedIdx / perPage)
        : Math.max(0, Math.min(requestedPage, totalPages - 1));
    const slice = persoCatalog.slice(safePage * perPage, (safePage + 1) * perPage);
    const card = persoCatalog[selectedIdx] || slice[0] || persoCatalog[0];

    const owners = getPersoCardOwners(card.id);
    const ownerText = owners.length > 0
        ? owners.map(uid => `<@${uid}>`).join(', ')
        : '*🟢 Disponible (non attribuée)*';

    let assignedCount = 0;
    const listLines = slice.map(c => {
        const cOwners = getPersoCardOwners(c.id);
        const marker = c.id === card.id ? '▶️ ' : '';
        const status = cOwners.length > 0 ? `✅ ${cOwners.map(uid => `<@${uid}>`).join(', ')}` : '⚪ Libre';
        return `${marker}\`${c.id}\` **${c.name}** — ${status}`;
    });
    for (const c of persoCatalog) {
        if (getPersoCardOwners(c.id).length > 0) assignedCount++;
    }

    const embed = new EmbedBuilder()
        .setColor(0xff6b9d)
        .setTitle(`🌟 ${card.id} — ${card.name}`)
        .setDescription(
            `**📦 Total Cartes Perso :** **${persoCatalog.length}** *(Attribuées : **${assignedCount}** • Libres : **${persoCatalog.length - assignedCount}**)*\n` +
            `**📁 Fichier :** \`TCG/Cartes Perso/${card.filename}\`\n` +
            `**👤 Propriétaire :** ${ownerText}\n` +
            `**⚡ Donner :** \`!tcgcard give @membre ${card.id}\`\n` +
            `────────────────────────────────────────\n` +
            listLines.join('\n').slice(0, 2500)
        )
        .setImage('attachment://carte_perso_admin.png')
        .setFooter({ text: `Carte ${selectedIdx + 1}/${persoCatalog.length} • Page ${safePage + 1}/${totalPages} • Unique & Non échangeable` });

    const files = [];
    if (card.filePath && fs.existsSync(card.filePath)) {
        files.push(new AttachmentBuilder(card.filePath, { name: 'carte_perso_admin.png' }));
    }

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`tcg:persoview:sel:${safePage}`)
        .setPlaceholder(`Choisir une carte perso (${safePage + 1}/${totalPages})...`)
        .addOptions(slice.map(c => {
            const cOwners = getPersoCardOwners(c.id);
            const mOwner = cOwners[0] && guild ? guild.members.cache.get(cOwners[0]) : null;
            const ownerDesc = cOwners.length > 0
                ? `✅ Attribuée${mOwner ? ` à ${mOwner.displayName}` : ''}`
                : '⚪ Disponible (non attribuée)';
            return {
                label: `🌟 ${c.id} • ${c.name}`.slice(0, 100),
                description: ownerDesc.slice(0, 100),
                value: c.id,
                default: c.id === card.id
            };
        }));

    const btnRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`tcg:persoview:card:prev:${card.id}`)
            .setLabel('Précédente')
            .setEmoji('◀️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(persoCatalog.length <= 1),
        new ButtonBuilder()
            .setCustomId(`tcg:persoview:card:next:${card.id}`)
            .setLabel('Suivante')
            .setEmoji('▶️')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(persoCatalog.length <= 1),
        new ButtonBuilder()
            .setCustomId(`tcg:persoview:rescan:${safePage}:${card.id}`)
            .setLabel('Recharger')
            .setEmoji('🔄')
            .setStyle(ButtonStyle.Primary),
        buildCloseButton(EPSYS_ID)
    );

    const components = [new ActionRowBuilder().addComponents(menu), btnRow];
    if (totalPages > 1) {
        components.push(
            new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:persoview:page:${Math.max(0, safePage - 1)}:${card.id}`)
                    .setLabel('Page préc.')
                    .setEmoji('⏪')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(safePage <= 0),
                new ButtonBuilder()
                    .setCustomId(`tcg:persoview:page:${Math.min(totalPages - 1, safePage + 1)}:${card.id}`)
                    .setLabel('Page suiv.')
                    .setEmoji('⏩')
                    .setStyle(ButtonStyle.Secondary)
                    .setDisabled(safePage >= totalPages - 1)
            )
        );
    }

    return { embeds: [embed], files, components };
}


const tcgAdminSessions = new Map();
function pruneTcgRuntimeSessions315(now=Date.now()){
    pruneMarketPanelLinks(now);
    for(const [map,expiry] of [
        [tcgAdminSessions,s=>s.expires],
        [binderReturnStates,s=>s.expiresAt],
        [pullChanceSessions,s=>(s.createdAt||0)+3600000],
        [punitionSessions,s=>(s.createdAt||0)+3600000]
    ])for(const [id,session] of map)if(expiry(session)<=now)map.delete(id);
}
const tcgAdminResetFields = [
 ['cards','Toutes les cartes du set'], ['stats','Ouvertures du set'],
 ['milestones','Paliers de complétion'], ['master','Maîtrise du set'],
 ['discoveries','Premières découvertes'], ['wishlist','Wishlist du set'],
 ['favorite','Carte favorite du set'], ['points','Points (compte entier)'],
 ['gems','Gemmes (compte entier)'], ['inventory','Inventaire (compte entier)'],
 ['bonuses','Bonus et garanties (compte entier)'], ['cooldown','Cooldown (compte entier)']
];

const tcgAdminLabels = {booster:'Booster classique',weeklyBooster:'Booster hebdomadaire',communityBooster:'Booster communautaire',festiveBooster:'Booster festif',masterBooster:'Booster maître',fiveCardBooster:'Booster 5 cartes',luckyBooster:'Booster chanceux',holoTransform:'Transformation Full Art',negativeTransform:'Transformation négative',halfCooldown:'Demi-cooldown',secondChance:'Seconde chance',godPackBoost:'Boost God Pack',focus:'Focus',boostersOpened:'Boosters ouverts',tradesCompleted:'Échanges terminés',duplicatesObtained:'Doublons obtenus'};
function tcgAdminPanel(id, session) {
 const u = getStoreData().users[session.target], page=session.page||'home';
 const fmt=v=>Number(v||0).toLocaleString('fr-FR');
 const embed=new EmbedBuilder().setColor(0xd4af37).setAuthor({name:session.name||'Membre RegaDex',...(session.avatar?{iconURL:session.avatar}:{})}).setTitle('⚙️ RegaDex • Administration').setFooter({text:'Panneau privé Epsys • '+session.target}).setTimestamp();
 const button=(action,label,emoji,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId('tcg:admin:'+id+':'+action).setLabel(label).setEmoji(emoji).setStyle(style);
 const row=(...buttons)=>new ActionRowBuilder().addComponents(...buttons);
 const back=()=>row(button('home','Accueil','🏠',ButtonStyle.Primary),button('close','Fermer','✖️'));
 const edit=(f,k,label,emoji='✏️')=>button('field~'+f+'~'+k,label,emoji,ButtonStyle.Primary);
 const sep='━━━━━━━━━━━━━━━━━━━━';
 const rows=[];
 if(page==='home'){
  embed.setDescription('Gestion du compte de <@'+session.target+'>\n'+sep+'\n**💰 Économie**\n'+fmt(u.points)+' points • '+fmt(u.gems)+' gemmes\n**📦 Réserve**\n'+u.freeBoosters+'/'+getMaxFreeBoosters(u)+' boosters gratuits\n**📊 Activité**\n'+fmt(u.stats.boostersOpened)+' boosters • '+fmt(u.stats.tradesCompleted)+' échanges');
  for(const n of [1,2]){const c=getUserCompletionStats(u,n,true);embed.addFields({name:'📚 '+getSetConfig(n).name,value:'**'+c.uniqueCount+'/'+c.totalSet+'** cartes • '+(c.totalSet?Math.round(c.uniqueCount/c.totalSet*100):0)+' %\n'+fmt(c.totalCopies)+' exemplaires • '+fmt(u.stats.boostersBySet[n])+' ouvertures',inline:true});}
  const p=P315.ensure(u),q=P315.ensureQuests(u,session.target,parisDateKey(),getCurrentQuestWeekInfoParis().weekKey);
  embed.addFields({name:'🔥 Fidélité',value:p.fidelity.day+' jours'+(p.fidelity.pauseUntil?' · suspendue':''),inline:true},{name:'📜 Quêtes',value:q.daily.items.filter(t=>t.claimed).length+'/3 quotidiennes · '+q.weekly.items.filter(t=>t.claimed).length+'/3 hebdomadaires',inline:true},{name:'📚 Collections thématiques',value:Object.values(p.collections).filter(t=>t.claimed).length+'/'+P315.COLLECTIONS.length+' complètes',inline:true});
  rows.push(row(button('economy','Économie','💎',ButtonStyle.Success),button('collection','Classeur','📚',ButtonStyle.Primary),button('inventory','Inventaire','📦',ButtonStyle.Primary)),row(button('stats','Statistiques','📊'),button('bonuses','Bonus & pity','🎯'),button('cooldown','Cooldown','⏳')),row(button('resetmenu','Réinitialiser','🗑️',ButtonStyle.Danger),button('undo','Annuler','↩️'),button('close','Fermer','✖️')));
 }else if(page==='economy'){
  embed.setDescription('**💎 Économie**\n'+sep+'\nPoints : **'+fmt(u.points)+'**\nGemmes : **'+fmt(u.gems)+'**\nLes valeurs saisies remplacent les valeurs actuelles.');
  rows.push(row(edit('points','','Points','💰'),edit('gems','','Gemmes','💎')),back());
 }else if(page==='collection'){
  embed.setDescription('**📚 Classeur**\n'+sep+'\nChoisis le set à administrer. La complétion est calculée à partir des cartes réellement possédées.');
  rows.push(row(button('set1','Set 1','🖥️',ButtonStyle.Primary),button('set2','Set 2','💀',ButtonStyle.Primary)),back());
 }else if(page==='set1'||page==='set2'){
  const n=Number(page.slice(-1)),c=getUserCompletionStats(u,n,true);
  embed.setDescription('**📚 '+getSetConfig(n).name+'**\n'+sep+'\nCartes uniques : **'+c.uniqueCount+'/'+c.totalSet+'**\nExemplaires : **'+c.totalCopies+'**\nPaliers : '+(u.completionMilestones[n]||[]).join(', ')+'\nMaîtrise : '+(u.masteredSets[n]?'Oui':'Non'));
  rows.push(row(edit('completion',String(n),'Complétion (%)','📈'),button('card'+n,'Modifier une carte','🃏',ButtonStyle.Primary)),row(button('reset'+n,'Réinitialiser ce set','🗑️',ButtonStyle.Danger)),back());
 }else if(page==='inventory'||page==='stats'){
  const obj=page==='inventory'?u.inventory:u.stats, entries=Object.entries(obj).filter(([,v])=>typeof v==='number');
  embed.setDescription('**'+(page==='inventory'?'📦 Inventaire':'📊 Statistiques')+'**\n'+sep+'\n'+entries.map(([k,v])=>'• '+(tcgAdminLabels[k]||k)+' : **'+fmt(v)+'**').join('\n'));
  rows.push(row(new StringSelectMenuBuilder().setCustomId('tcg:admin:'+id+':pick').setPlaceholder('Choisir une valeur à modifier').addOptions(entries.slice(0,25).map(([k,v])=>({label:tcgAdminLabels[k]||k,value:page+'~'+k,description:'Actuellement : '+fmt(v)})))),back());
 }else if(page==='bonuses'){
  embed.setDescription('**🎯 Bonus et garanties**\n'+sep+'\nPity rare : **'+(u.pityRare?'Actif':'Inactif')+'**\n'+Object.entries(u.activeBonuses).map(([k,v])=>'• '+(tcgAdminLabels[k]||k)+' : '+(typeof v==='boolean'?(v?'Actif':'Inactif'):(v>Date.now()?'<t:'+Math.floor(v/1000)+':R>':'Inactif'))).join('\n')+'\nGaranties individuelles : '+Object.keys(getStoreData().pullBoosts[session.target]||{}).length);
  rows.push(row(edit('pity','','Modifier le pity','🎯')),back());
 }else if(page==='cooldown'){
  embed.setDescription('**⏳ Recharge**\n'+sep+'\nBoosters gratuits : **'+u.freeBoosters+'/'+getMaxFreeBoosters(u)+'**\nDurée : '+Math.round(u.currentRechargeMs/60000)+' minutes\nRéserve améliorée : '+u.freeReserveLevel);
  rows.push(row(edit('freeBoosters','','Boosters gratuits','📦'),edit('freeReserveLevel','','Niveau de réserve','📈'),edit('recharge','','Recharge (min)','⏳')),back());
 }else if(page==='resetmenu'){
  embed.setDescription('**🗑️ Réinitialisation personnalisée**\n'+sep+'\nChoisis un set puis les données à supprimer. Les données communes affectent le compte entier.');
  rows.push(row(button('reset1','Set 1','🖥️',ButtonStyle.Danger),button('reset2','Set 2','💀',ButtonStyle.Danger)),back());
 }else if(page==='reset'){
  embed.setDescription('**⚠️ Réinitialisation du Set '+session.set+'**\n'+sep+'\n'+tcgAdminResetFields.map(([k,l])=>(session.fields.includes(k)?'✅ ':'▫️ ')+l).join('\n')+'\n'+sep+'\nLes options « compte entier » affectent les deux sets. Les découvertes supprimées pourront être gagnées à nouveau.');
  rows.push(row(new StringSelectMenuBuilder().setCustomId('tcg:admin:'+id+':select').setPlaceholder('Données à réinitialiser').setMinValues(1).setMaxValues(12).addOptions(tcgAdminResetFields.map(([value,label])=>({value,label,default:session.fields.includes(value)})))),row(button('confirm','Confirmer la suppression','🗑️',ButtonStyle.Danger)),back());
 }
 return {embeds:[embed],components:rows,allowedMentions:{parse:[]}};
}
async function tcgAdminInteraction(i, parts) {
 if(i.user.id!==EPSYS_ID || i.guildId!==GUILD_ID) {await i.reply({content:'Accès interdit.',flags:64});return true;}
 const id=parts[2], action=parts[3], session=tcgAdminSessions.get(id);
 const auditModal=m=>m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('auditReason').setLabel('Motif administratif (facultatif)').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(250)));
 const audit=(field,expected,value,reason)=>{try{require('./admin-audit.js').record({id:i.id,actor:i.user.id,target:session.target,field,expected,value,reason,state:'observed'});}catch{console.error('[AUDIT] Écriture locale impossible');}};
 if(!session || Date.now()>=session.expires) {tcgAdminSessions.delete(id);await i.reply({content:'Menu expiré. Relance !tcgadmin.',flags:64});return true;}
 const data=getStoreData(), u=data.users[session.target];
 if(!u) {await i.reply({content:'Compte introuvable.',flags:64});return true;}
 if(action==='close'){tcgAdminSessions.delete(id);return closePersonalMenu(i);}
 if(action==='reset1'||action==='reset2'){session.page='reset';session.set=Number(action.slice(-1));session.fields=tcgAdminResetFields.map(x=>x[0]);await i.update(tcgAdminPanel(id,session));return true;}
 if(action==='select'){session.fields=i.values.filter(v=>tcgAdminResetFields.some(x=>x[0]===v));await i.update(tcgAdminPanel(id,session));return true;}

 if(['home','economy','collection','inventory','stats','bonuses','cooldown','resetmenu','set1','set2'].includes(action)){session.page=action;session.set=null;await i.update(tcgAdminPanel(id,session));return true;}
 if(action.startsWith('field~')||action==='pick'||/^card[12]$/.test(action)){
  const [f,k]=action==='pick'?i.values[0].split('~'):action.startsWith('field~')?action.split('~').slice(1):['card',''];
  const modal=new ModalBuilder().setCustomId('tcg:admin:'+id+':applyfield~'+f+'~'+k+'~'+(action.startsWith('card')?action.slice(-1):'')).setTitle('Modifier '+(tcgAdminLabels[k]||({points:'les points',gems:'les gemmes',completion:'la complétion',card:'une carte',pity:'le pity',freeBoosters:'les boosters gratuits',freeReserveLevel:'la réserve',recharge:'la recharge'}[f]||'la valeur')));
  if(f==='card')modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('key').setLabel('Identifiant de carte (ex. 2-15)').setStyle(TextInputStyle.Short).setRequired(true)));
  modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('value').setLabel(f==='pity'?'0 = inactif, 1 = actif':'Nouvelle valeur').setStyle(TextInputStyle.Short).setRequired(true)));
  await i.showModal(auditModal(modal));return true;
 }
 if(action==='edit'){
  const modal=new ModalBuilder().setCustomId('tcg:admin:'+id+':apply').setTitle('Modifier une donnée');
  for(const [key,label,placeholder] of [['field','Donnée à modifier','points, gems, card, completion, inventory, stats, pity'],['key','Précision (si nécessaire)','ID carte, set 1/2, nom objet ou statistique'],['value','Nouvelle valeur','Entier positif ou zéro']]){
   modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(key).setLabel(label).setPlaceholder(placeholder).setStyle(TextInputStyle.Short).setRequired(key!=='key')));
  }
  await i.showModal(auditModal(modal));return true;
 }
 if(action==='undo'||action==='confirm'&&session.set){const suffix=action==='undo'?'undoapply':'resetapply~'+session.set+'~'+require('node:crypto').createHash('sha256').update(session.fields.join(',')).digest('hex').slice(0,12);await i.showModal(auditModal(new ModalBuilder().setCustomId('tcg:admin:'+id+':'+suffix).setTitle('Confirmer la modification')));return true;}
 if(i.isModalSubmit()&&(action==='undoapply'||action==='apply'||action.startsWith('resetapply~')||action.startsWith('applyfield~'))&&isTcgEconomicBusy315(session.target)){
  await i.reply({content:'Une opération RegaDex est en cours pour ce membre. Réessaie après sa fin.',flags:64});return true;
 }
 const snapshot=()=>({user:structuredClone(u),boosts:structuredClone(data.pullBoosts[session.target]??null),discoveries:Object.fromEntries(Object.entries(data.firstDiscoveryRegistry).filter(([,v])=>v?.userId===session.target))});
 const save=()=>{tcgBridge.demanderSauvegarde();armerNotifBooster(session.target,i.client);};
 if(action==='undoapply'&&i.isModalSubmit()){
  const reason=i.fields.getTextInputValue('auditReason').trim();
  if(!session.backup || JSON.stringify(snapshot())!==session.after){await i.reply({content:'Annulation impossible : aucune sauvegarde ou compte modifié depuis.',flags:64});return true;}
  const b=session.backup;data.users[session.target]=b.user;
  if(b.boosts===null)delete data.pullBoosts[session.target];else data.pullBoosts[session.target]=b.boosts;
  for(const [k,v] of Object.entries(b.discoveries))if(data.firstDiscoveryRegistry[k]&&data.firstDiscoveryRegistry[k].userId!==session.target){await i.reply({content:'Attention : une découverte a été réattribuée. Elle est conservée.',flags:64});save();audit('RegaDex · annulation','Compte modifié','Restauration partielle',reason);session.backup=null;return true;}
  Object.assign(data.firstDiscoveryRegistry,b.discoveries);session.backup=null;save();audit('RegaDex · annulation','Compte modifié','Restauration demandée',reason);await i.update(tcgAdminPanel(id,session));return true;
 }
 if(action.startsWith('resetapply~')&&i.isModalSubmit()&&session.set){
  const [,set,hash]=action.split('~'),reason=i.fields.getTextInputValue('auditReason').trim();if(String(session.set)!==set||hash!==require('node:crypto').createHash('sha256').update(session.fields.join(',')).digest('hex').slice(0,12)){await i.reply({content:'Sélection modifiée.',flags:64});return true;}
  const n=session.set, key=String(n), pool=getSetCatalog(n,true);
  if(!pool.length){await i.reply({content:'Catalogue indisponible.',flags:64});return true;}
  const ids=new Set(pool.map(c=>c.id)), has=k=>session.fields.includes(k);
  session.backup=snapshot();
  if(has('cards'))for(const k of ids)delete u.cards[k];
  if(has('stats')){const old=Number(u.stats.boostersBySet[key])||0;delete u.stats.boostersBySet[key];u.stats.boostersOpened=Math.max(0,(u.stats.boostersOpened||0)-old);}
  if(has('milestones'))delete u.completionMilestones[key];
  if(has('master'))delete u.masteredSets[key];
  if(has('discoveries'))for(const k of ids)if(data.firstDiscoveryRegistry[k]?.userId===session.target)delete data.firstDiscoveryRegistry[k];
  if(has('wishlist'))u.wishlist=u.wishlist.filter(k=>!ids.has(k));
  if(has('favorite')&&ids.has(u.favoriteCardId))u.favoriteCardId=null;
  if(has('points')){u.points=0;u.msgProgress=0;u.vocalMinutes=0;}
  if(has('gems'))u.gems=0;
  if(has('inventory')){for(const k of Object.keys(u.inventory))u.inventory[k]=0;u.freeReserveLevel=0;u.freeBoosters=0;}
  if(has('bonuses')){for(const k of Object.keys(u.activeBonuses))u.activeBonuses[k]=typeof u.activeBonuses[k]==='boolean'?false:0;u.pityRare=false;delete data.pullBoosts[session.target];pendingFocusChoices.delete(session.target);}
  if(has('cooldown')){u.freeBoosters=1;u.lastFreeRechargeAt=Date.now();u.currentRechargeMs=BOOSTER_COOLDOWN_MS;}
  audit('RegaDex · reset Set '+n,session.fields.join(','),'Réinitialisation demandée',reason);session.set=null;session.page='home';save();session.after=JSON.stringify(snapshot());await i.update(tcgAdminPanel(id,session));return true;
 }
 if((action==='apply'||action.startsWith('applyfield~'))&&i.isModalSubmit()){
  const reason=i.fields.getTextInputValue('auditReason').trim();
  const direct=action.startsWith('applyfield~'), args=action.split('~'), f=direct?args[1]:i.fields.getTextInputValue('field').trim().toLowerCase(), k=direct?(f==='card'?i.fields.getTextInputValue('key').trim():args[2]):i.fields.getTextInputValue('key').trim(), raw=i.fields.getTextInputValue('value').trim(), v=Number(raw);
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(v)||v>1000000000){await i.reply({content:'Valeur invalide.',flags:64});return true;}
  const before=snapshot();let ok=true;
  if(['points','gems'].includes(f))u[f]=v;
  else if(f==='freeBoosters'&&v<=getMaxFreeBoosters(u)){u.freeBoosters=v;u.lastFreeRechargeAt=Date.now();}
  else if(f==='freeReserveLevel'&&v<=MAX_FREE_RESERVE_LEVEL){u.freeReserveLevel=v;u.freeBoosters=Math.min(u.freeBoosters,getMaxFreeBoosters(u));}
  else if(f==='recharge'&&v>=1&&v<=10080){u.currentRechargeMs=v*60000;u.lastFreeRechargeAt=Date.now();}
  else if(f==='card'&&cardById.has(k)&&(!direct||!args[3]||Number(cardById.get(k).setNumber)===Number(args[3]))){if(v)u.cards[k]=v;else delete u.cards[k];}
  else if(f==='inventory'&&Object.hasOwn(u.inventory,k)&&(k!=='festiveBooster'||v<=MAX_FESTIVE_BOOSTERS))u.inventory[k]=v;
  else if(f==='stats'&&Object.hasOwn(u.stats,k)&&typeof u.stats[k]==='number')u.stats[k]=v;
  else if(f==='pity'&&v<=1)u.pityRare=Boolean(v);
  else if(f==='completion'&&['1','2'].includes(k)&&v<=100){
   const pool=getSetCatalog(Number(k),true);if(!pool.length)ok=false;else{
    const count=Math.round(pool.length*v/100);const ordered=[...pool].sort((a,b)=>Number(!!u.cards[b.id])-Number(!!u.cards[a.id]));
    ordered.forEach((c,j)=>{if(j<count)u.cards[c.id]=u.cards[c.id]||1;else delete u.cards[c.id];});
    u.completionMilestones[k]=COMPLETION_MILESTONES.filter(m=>count/pool.length*100>=m.pct).map(m=>m.pct);
    if(count===pool.length)u.masteredSets[k]=Date.now();else delete u.masteredSets[k];
   }
  }else ok=false;
  if(!ok){await i.reply({content:'Donnée ou précision invalide. Utilise points, gems, card (ID), completion (set), inventory (objet), stats (compteur), pity (0/1).',flags:64});return true;}
  session.backup=before;save();const old=f==='card'?before.user.cards[k]??0:f==='inventory'?before.user.inventory[k]:f==='stats'?before.user.stats[k]:before.user[f];audit('RegaDex · '+f+(k?' '+k:''),typeof old==='number'||typeof old==='boolean'?old:'—',v,reason);session.after=JSON.stringify(snapshot());if(i.isFromMessage?.())await i.update(tcgAdminPanel(id,session));else await i.reply({content:'Modification enregistrée.',flags:64});return true;
 }
 await i.reply({content:'Action invalide.',flags:64});return true;
}

async function handleAdminTcgCommand(message, lowerContent) {
    if (/^!tcgadmin(?:\s|$)/i.test(lowerContent)) {
        if (message.author.id !== EPSYS_ID) return true;
        const query = message.content.trim().replace(/^!tcgadmin\s*/i, '').trim();
        const users = getStoreData().users;
        let target = message.mentions.users.first()?.id || (/^\d{17,20}$/.test(query) ? query : null);
        if (!target && query) {
            const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
            const needle = normalize(query);
            if (!needle) { await replySilent(message,'Indique un pseudo valide.'); return true; }
            const distance = (a,b) => {
                let row=Array.from({length:b.length+1},(_,j)=>j);
                for(let i=1;i<=a.length;i++){
                    const next=[i];
                    for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,row[j]+1,row[j-1]+Number(a[i-1]!==b[j-1]));
                    row=next;
                }
                return row[b.length];
            };
            const members = new Map(message.guild.members.cache);
            const found = await message.guild.members.search({query:query.replace(/^@/,'').replace(/[^\p{L}\p{N} ]/gu,'').trim()||query,limit:100}).catch(()=>null);
            if(found)for(const [id,m] of found)members.set(id,m);
            const missing=Object.keys(users).filter(id=>/^\d{17,20}$/.test(id)&&!members.has(id));
            // REST individuel : ne dépend pas du chargement global des membres par Gateway.
            for(let j=0;j<missing.length;j+=5){
                const batch=await Promise.all(missing.slice(j,j+5).map(id=>message.guild.members.fetch({user:id,cache:true}).catch(()=>null)));
                for(const m of batch)if(m)members.set(m.id,m);
            }
            const candidates=[];
            for(const m of members.values()){
                if(!Object.hasOwn(users,m.id))continue;
                const names=[m.displayName,m.user.username,m.user.globalName,m.user.tag].map(normalize).filter(Boolean);
                const score=Math.min(...names.map(n=>n===needle?0:n.startsWith(needle)?1:needle.length>=3&&n.includes(needle)?2:needle.length>=4&&distance(n,needle)<=Math.min(2,Math.floor(needle.length/3))?3:99));
                if(score<99)candidates.push({m,score});
            }
            candidates.sort((a,b)=>a.score-b.score);
            if(candidates.length===1&&candidates[0].score===0)target=candidates[0].m.id;
            else if(candidates.length){
                const choices=candidates.slice(0,10);
                const embed=new EmbedBuilder().setColor(0xd4af37).setTitle('🔎 RegaDex — Recherche de membre').setDescription('Choisis le compte correspondant à ta recherche.');
                const menu=new StringSelectMenuBuilder().setCustomId('tcg:adminlookup:'+message.author.id).setPlaceholder('Sélectionner un membre').addOptions(choices.map(({m})=>({label:m.displayName.slice(0,100),description:m.user.username.slice(0,100),value:m.id})));
                await replySilent(message,{embeds:[embed],components:[new ActionRowBuilder().addComponents(menu)]});return true;
            }
        }
        if (!target || !Object.hasOwn(users,target)) {
            await replySilent(message, 'Utilisation : !tcgadmin @membre, ID ou pseudo exact (compte RegaDex existant).'); return true;
        }
        getOrCreateTcgUser(target);
        for (const [k,v] of tcgAdminSessions) if(v.expires<Date.now())tcgAdminSessions.delete(k);
        const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
        const member=await message.guild.members.fetch(target).catch(()=>null);
        const session={target,name:member?.displayName||target,avatar:member?.displayAvatarURL({size:64}),page:'home',expires:Date.now()+900000,set:null,fields:[]};
        tcgAdminSessions.set(id,session);
        await replySilent(message,tcgAdminPanel(id,session));return true;
    }
    // -1. !tcgopenlast / !tcglastopen (Epsys-only)
    if (/^!(?:tcg|regadex|rgdx|rgx)\s*(?:open\s*last|last\s*open)(?:\s|$)/i.test(lowerContent)) {
        if (message.author.id !== EPSYS_ID) return true;
        if (getStoreData().recentOpenings.length === 0) {
            await backfillRecentOpeningsTcg(message.client);
        }
        await replySilent(message, buildOpenLastListPayload(message.guild));
        return true;
    }

    // 0. !tcgpullchance (Epsys-only)
    if (/^!(?:tcg|rgdx|regadex)\s*pull\s*chance(?:\s|$)/i.test(lowerContent)) {
        if (message.author.id !== EPSYS_ID) return true;
        if (cardCatalog.length === 0) {
            await replySilent(message, `❌ Les cartes ${SET1_NAME} ne sont pas chargées.`);
            return true;
        }
        const now = Date.now();
        for (const [k, s] of pullChanceSessions.entries()) {
            if (now - (s.createdAt || 0) > 60 * 60 * 1000) pullChanceSessions.delete(k);
        }
        const sessionId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        const session = {
            targetKey: PULL_BOOST_ROLE_KEY,
            cardId: cardCatalog[0]?.id || null,
            mult: 5,
            cardPage: 0,
            createdAt: now
        };
        pullChanceSessions.set(sessionId, session);
        await replySilent(message, buildPullChancePayload(sessionId, session, message.guild));
        return true;
    }

    // 0bis. !tcgpunition [ID/@/pseudo] (Epsys-only)
    if (/^!(?:tcg|rgdx|regadex)\s*punition(?:\s|$)/i.test(lowerContent)) {
        if (message.author.id !== EPSYS_ID) return true;
        const now = Date.now();
        for (const [k, s] of punitionSessions.entries()) {
            if (now - (s.createdAt || 0) > 60 * 60 * 1000) punitionSessions.delete(k);
        }
        const rawArg = message.content.trim().replace(/^!(?:tcg|rgdx|regadex)\s*punition\s*/i, '').trim();
        const openPanel = async (targetUserId = null) => {
            const sessionId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
            const session = { targetUserId, createdAt: now };
            punitionSessions.set(sessionId, session);
            await replySilent(message, buildPunitionPayload(sessionId, session, message.guild));
        };

        if (!rawArg && message.mentions.users.size === 0) {
            await openPanel(null);
            return true;
        }
        await resolveMemberArg(message, rawArg, async (target) => {
            if (!target) return;
            if (target.user?.bot || target.bot) {
                await replySilent(message, '❌ Impossible de cibler un bot.');
                return;
            }
            await openPanel(target.id);
        });
        return true;
    }
    // 1. !boostergive [@membre/ID] [nb] / !booster give ...
    let m = lowerContent.match(/^!booster\s*give(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const audit = require('./admin-audit.js');
        const {command, reason} = audit.commandReason(message.content.trim());
        const rawArgs = command.replace(/^!booster\s*give\s*/i, '').trim();
        const tokens = rawArgs.split(/\s+/).filter(Boolean);
        let qty = 1;
        if (tokens.length > 0 && /^\d+$/.test(tokens[tokens.length - 1]) && tokens[tokens.length - 1].length <= 4) {
            qty = parseInt(tokens.pop(), 10);
        }
        const memberQuery = tokens.join(' ');
        if (!memberQuery && message.mentions.users.size === 0) {
            await replySilent(message, "Usage : `!boostergive [@membre/ID] [quantité]`");
            return true;
        }
        await resolveMemberArg(message, memberQuery, async (target) => {
            if (!target) return;
            const u = getOrCreateTcgUser(target.id);
            const before = u.inventory.booster || 0;
            u.inventory.booster = before + Math.max(1, qty);
            audit.commandEvent(message, reason, target.id, 'RegaDex · distribution boosters', before, u.inventory.booster);
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `🎁 **+${Math.max(1, qty)} booster(s)** ajouté(s) à l'inventaire de <@${target.id}> *(Total inventaire : ${u.inventory.booster})*.`);
        });
        return true;
    }

    // 1bis. !givebooster @rôle [nb] (Epsys-only)
    m = lowerContent.match(/^!give\s*booster(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const audit = require('./admin-audit.js');
        const {command, reason} = audit.commandReason(message.content.trim());
        const rawArgs = command.replace(/^!give\s*booster\s*/i, '').trim();
        const tokens = rawArgs.split(/\s+/).filter(Boolean);
        let qty = 1;
        const exactRoleMatch = rawArgs && message.guild.roles.cache.find(r => normalizeText(r.name) === normalizeText(rawArgs));
        if (!exactRoleMatch && tokens.length >= 2 && /^\d{1,4}$/.test(tokens[tokens.length - 1])) {
            qty = Math.max(1, parseInt(tokens.pop(), 10));
        }
        const roleQuery = tokens.join(' ').trim();

        let role = message.mentions.roles.first() || null;
        if (!role && roleQuery) {
            const idMatch = roleQuery.match(/^(?:<@&)?(\d{17,20})>?$/);
            if (idMatch) {
                role = message.guild.roles.cache.get(idMatch[1]) || await message.guild.roles.fetch(idMatch[1]).catch(() => null);
            } else if (roleQuery.toLowerCase() === '@everyone' || roleQuery.toLowerCase() === 'everyone') {
                role = message.guild.roles.everyone;
            } else {
                const normRole = normalizeText(roleQuery);
                role = message.guild.roles.cache.find(r => normalizeText(r.name) === normRole)
                    || message.guild.roles.cache.find(r => normalizeText(r.name).includes(normRole))
                    || null;
            }
        }

        if (!role) {
            await replySilent(message, "❌ Rôle introuvable. Usage : `!givebooster @rôle [quantité]` *(pour un seul membre, utilise `!boostergive @membre [quantité]`)*.");
            return true;
        }

        await message.guild.members.fetch().catch(() => {});
        const targets = [...role.members.values()].filter(mem => !mem.user.bot);
        if (targets.length === 0) {
            await replySilent(message, `❌ Aucun membre humain ne possède le rôle **${role.name}**.`);
            return true;
        }

        let totalBefore = 0;
        for (const target of targets) {
            const u = getOrCreateTcgUser(target.id);
            totalBefore += u.inventory.booster || 0;
            u.inventory.booster = (u.inventory.booster || 0) + qty;
        }
        tcgBridge.demanderSauvegarde();
        audit.commandEvent(message, reason, role.id, 'RegaDex · distribution boosters rôle', {members:targets.length,total:totalBefore}, {members:targets.length,total:totalBefore+qty*targets.length});

        await replySilent(
            message,
            `🎁 **+${qty} booster${qty > 1 ? 's' : ''}** ajouté${qty > 1 ? 's' : ''} à l'inventaire des **${targets.length} membre${targets.length > 1 ? 's' : ''}** possédant le rôle **${role.name}** !`
        );
        return true;
    }

    // 2. !boosterremove [@membre/ID] [nb] / !booster remove ...
    m = lowerContent.match(/^!booster\s*remove(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const rawArgs = message.content.trim().replace(/^!booster\s*remove\s*/i, '').trim();
        const tokens = rawArgs.split(/\s+/).filter(Boolean);
        let qty = 1;
        if (tokens.length > 0 && /^\d+$/.test(tokens[tokens.length - 1]) && tokens[tokens.length - 1].length <= 4) {
            qty = parseInt(tokens.pop(), 10);
        }
        const memberQuery = tokens.join(' ');
        await resolveMemberArg(message, memberQuery, async (target) => {
            if (!target) return replySilent(message, "Usage : `!boosterremove [@membre/ID] [quantité]`");
            const u = getOrCreateTcgUser(target.id);
            u.inventory.booster = Math.max(0, (u.inventory.booster || 0) - Math.max(1, qty));
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `🗑️ **-${Math.max(1, qty)} booster(s)** retiré(s) de l'inventaire de <@${target.id}> *(Reste inventaire : ${u.inventory.booster})*.`);
        });
        return true;
    }

    // 3. !rgdxpts give/set | !tcgpts give/set | !regadexpts give/set
    m = lowerContent.match(/^!(?:rgdx|tcg|regadex)\s*givepts(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const tokens = (m[1] || '').trim().split(/\s+/).filter(Boolean);
        const amount = Number(tokens.pop()); const query = tokens.join(' ').trim();
        if (!Number.isInteger(amount) || amount <= 0 || !query) { await replySilent(message, 'Usage : `!tcggivepts @rôle/@membre/ID/Nom [montant]`'); return true; }
        const role = message.mentions.roles.first() || message.guild.roles.cache.get(query.replace(/[<@&>]/g, '')) || message.guild.roles.cache.find(r => normalizeText(r.name) === normalizeText(query));
        if (role) {
            await message.guild.members.fetch().catch(() => null);
            let count = 0;
            for (const member of role.members.values()) { const u = getOrCreateTcgUser(member.id); u.points += amount; count++; }
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `🪙 **${amount} pts** RegaDex attribués individuellement aux **${count} membres** du rôle ${role}.`);
            return true;
        }
        await resolveMemberArg(message, query, async (target) => {
            if (!target) return;
            const u = getOrCreateTcgUser(target.id); u.points += amount; tcgBridge.demanderSauvegarde();
            await replySilent(message, `🪙 **${amount} pts** RegaDex attribués à <@${target.id}> *(nouveau solde : ${u.points} pts)*.`);
        });
        return true;
    }

    // !tcggivegems @rôle/@membre/ID/Pseudo [montant] — Epsys uniquement.
    m = lowerContent.match(/^!(?:rgdx|tcg|regadex)\s*givegems(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const tokens = (m[1] || '').trim().split(/\s+/).filter(Boolean);
        const amount = Number(tokens.pop());
        const query = tokens.join(' ').trim();
        if (!Number.isSafeInteger(amount) || amount <= 0 || !query) {
            await replySilent(message, 'Usage : `!tcggivegems @rôle/@membre/ID/Pseudo [nombre]`');
            return true;
        }

        const role = message.mentions.roles.first()
            || message.guild.roles.cache.get(query.replace(/[<@&>]/g, ''))
            || message.guild.roles.cache.find(r => normalizeText(r.name) === normalizeText(query));
        if (role) {
            await message.guild.members.fetch().catch(() => null);
            const members = [...role.members.values()];
            for (const member of members) {
                const u = getOrCreateTcgUser(member.id);
                u.gems = (u.gems || 0) + amount;
            }
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `💎 **${amount} gemmes** RegaDex attribuées individuellement aux **${members.length} membres** du rôle ${role}.`);
            return true;
        }

        await resolveMemberArg(message, query, async (target) => {
            if (!target) return;
            const u = getOrCreateTcgUser(target.id);
            u.gems = (u.gems || 0) + amount;
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `💎 **${amount} gemmes** RegaDex attribuées à <@${target.id}> *(nouveau solde : ${u.gems} 💎)*.`);
        });
        return true;
    }

    m = lowerContent.match(/^!(?:rgdx|tcg|regadex)\s*pts\s*(give|set)(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const action = m[1].toLowerCase();
        const rawArgs = message.content.trim().replace(/^!(?:rgdx|tcg|regadex)\s*pts\s*(?:give|set)\s*/i, '').trim();
        const tokens = rawArgs.split(/\s+/).filter(Boolean);
        const amountStr = tokens.pop();
        const amount = parseInt(amountStr, 10);
        const memberQuery = tokens.join(' ');
        if (isNaN(amount)) {
            await replySilent(message, `Usage : \`!rgdxpts ${action} [@membre/ID] [nombre]\``);
            return true;
        }
        await resolveMemberArg(message, memberQuery, async (target) => {
            if (!target) return;
            const u = getOrCreateTcgUser(target.id);
            if (action === 'give') u.points = Math.max(0, u.points + amount);
            else u.points = Math.max(0, amount);
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `🪙 Points RegaDex de <@${target.id}> : **${u.points} pts**.`);
        });
        return true;
    }

    // 4. !rgdxcard give/remove | !tcgcard give/remove | !regadexcard give/remove
    m = lowerContent.match(/^!(?:rgdx|tcg|regadex)\s*card\s*(give|remove)(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const action = m[1].toLowerCase();
        const rawArgs = message.content.trim().replace(/^!(?:rgdx|tcg|regadex)\s*card\s*(?:give|remove)\s*/i, '').trim();
        const tokens = rawArgs.split(/\s+/).filter(Boolean);
        if (tokens.length < 2) {
            await replySilent(message, `Usage : \`!rgdxcard ${action} [@membre/ID] [carte]\``);
            return true;
        }
        const memberToken = tokens.shift();
        const cardQuery = tokens.join(' ');
        const res = resolveCardQuery(cardQuery);
        if (!res.card) {
            await replySilent(message, `❌ Carte introuvable pour \`${cardQuery}\`.`);
            return true;
        }
        await resolveMemberArg(message, memberToken, async (target) => {
            if (!target) return;
            const u = getOrCreateTcgUser(target.id);

            if (res.card.isPerso && action === 'give') {
                const data = getStoreData();
                const otherOwner = Object.entries(data.users || {}).find(([uid, ud]) =>
                    uid !== target.id && !isSandboxId(uid) && (ud?.cards?.[res.card.id] || 0) > 0
                );
                if (otherOwner) {
                    await replySilent(
                        message,
                        `⚠️ **Carte perso unique :** \`${res.card.id}\` (**${res.card.name}**) est déjà possédée par <@${otherOwner[0]}>.\n` +
                        `-# Si tu veux la transférer, retire-la d'abord avec \`!tcgcard remove ${otherOwner[0]} ${res.card.id}\`.`
                    );
                    return;
                }
                if ((u.cards[res.card.id] || 0) >= 1) {
                    await replySilent(message, `ℹ️ <@${target.id}> possède déjà sa carte perso unique **${res.card.id} • ${res.card.name}** *(gardée à vie)*.`);
                    return;
                }
                u.cards[res.card.id] = 1; P315.ensure(u).known[res.card.id]=true;
                tcgBridge.demanderSauvegarde();
                await replySilent(message, `🌟 Carte personnalisée **${res.card.id} • ${res.card.name}** attribuée **à vie** à <@${target.id}> !`);
                return;
            }

            if (action === 'give') {
                u.cards[res.card.id] = (u.cards[res.card.id] || 0) + 1; P315.ensure(u).known[res.card.id]=true;
            } else {
                u.cards[res.card.id] = Math.max(0, (u.cards[res.card.id] || 0) - 1);
                if (u.cards[res.card.id] === 0) delete u.cards[res.card.id];
            }
            tcgBridge.demanderSauvegarde();
            await replySilent(message, `🃏 **${res.card.id} • ${res.card.name}** ${action === 'give' ? 'ajoutée à' : 'retirée de'} <@${target.id}> *(Quantité : ${u.cards[res.card.id] || 0})*.`);
        });
        return true;
    }

    // 5. !rgdxcooldown reset | !tcgcooldown reset | !regadexcooldown reset
    m = lowerContent.match(/^!(?:rgdx|tcg|regadex)\s*cooldown\s*reset(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;

        const memberQuery = message.content.trim().replace(/^!(?:rgdx|tcg|regadex)\s*cooldown\s*reset\s*/i, '').trim();

        const resetMemberCooldown = async (userId) => {
            const u = getOrCreateTcgUser(userId);
            const maxFree = getMaxFreeBoosters(u);

            u.freeBoosters = maxFree;
            u.lastFreeRechargeAt = Date.now();
            u.currentRechargeMs = BOOSTER_COOLDOWN_MS;

            if (getStoreData().notifs?.[userId]) {
                armerNotifBooster(userId, message.client);
            }

            tcgBridge.demanderSauvegarde();

            await replySilent(
                message,
                `⏱️ Cooldown booster RegaDex réinitialisé pour <@${userId}> (**${maxFree}/${maxFree} gratuits** prêts) !`
            );
        };

        if (!memberQuery && message.mentions.users.size === 0) {
            await resetMemberCooldown(message.author.id);
            return true;
        }

        await resolveMemberArg(message, memberQuery, async (target) => {
            if (!target) return;
            await resetMemberCooldown(target.id);
        });

        return true;
    }

    // 5bis. !tcgperso / !rgdxperso / !cartesperso (Epsys-only) — Visualiseur de toutes les Cartes Perso
    m = lowerContent.match(/^!(?:(?:rgdx|tcg|regadex)\s*perso|cartes?\s*perso)(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const q = (m[1] || '').trim();
        let initialCardId = null;
        if (q) {
            const res = resolveCardQuery(q);
            if (res.card?.isPerso) initialCardId = res.card.id;
            else {
                const matchPerso = res.matches.find(c => c.isPerso);
                if (matchPerso) initialCardId = matchPerso.id;
            }
        }
        const payload = buildPersoAdminPayload(initialCardId, 0, message.guild);
        await replySilent(message, payload);
        return true;
    }

    // 6. !rgdxproxies [warmup [set|perso|all] / purge] | !tcgproxies (Epsys-only)
    m = lowerContent.match(/^!(?:rgdx|tcg|regadex)\s*proxies(?:\s+(.*))?$/i);
    if (m) {
        if (message.author.id !== EPSYS_ID) return true;
        const arg = (m[1] || '').trim().toLowerCase();

        if (['purge','clear','reset'].includes(arg)) {
            await replySilent(message,proxyDashboardPayload('purge'));return true;
        }
        const warmMatch=arg.match(/^(?:warmup|warm|build|pregen)(?:\s+(.+))?$/i);
        if(warmMatch){
            let scope=(warmMatch[1]||'all').trim();
            if(/^(?:set\s*)?\d+$/i.test(scope))scope='set:'+parseInt(scope.replace(/\D/g,''),10);
            if(scope==='persos')scope='perso';
            if(!validProxyScope(scope)){await replySilent(message,'❌ Périmètre inconnu. Utilise !tcgproxies.');return true;}
            if(proxyWarmupRunning){await replySilent(message,'⏳ Une génération est déjà en cours.');return true;}
            const status=await replySilent(message,{embeds:[new EmbedBuilder().setColor(0xf1c40f).setTitle('🔥 Préparation des proxies')]});
            await runProxyWarmup(scope,proxyScopeLabel(scope),payload=>status.edit(payload).catch(()=>{}));return true;
        }
        await replySilent(message,proxyDashboardPayload(arg==='market'?'market':arg==='formats'?'formats':'home'));return true;
    }

    return false;
}

// ==========================================
//   PARSEUR COMMANDES PRÉFIXE (AVEC OU SANS ESPACE)
// ==========================================

function normalizeTcgSubcommand(rawSub, rawRest = '') {
    let sub = (rawSub || 'hub').toLowerCase();
    let rest = (rawRest || '').trim();

    if (sub === 'flexmodify') {
        sub = 'flex';
        rest = `modify ${rest}`.trim();
    } else if (sub === 'booster' || sub === 'go' || sub === 'boosteropen' || sub === 'openbooster' || sub === 'boostergo' || sub === 'gobooster') {
        sub = 'open';
    } else if (sub === 'collection') {
        sub = 'classeur';
    } else if (sub === 'profile') {
        sub = 'profil';
    } else if (sub === 'aide') {
        sub = 'help';
    } else if (sub === 'notifs') {
        sub = 'notif';
    } else if (sub === 'inventaire' || sub === 'inv') {
        sub = 'claim';
    } else if (sub === 'boutique' || sub === 'shop') {
        sub = 'store';
    }

    return { sub, rest };
}

function parseTcgCommand(content) {
    const trimmed = (content || '').trim();
    if (!trimmed.startsWith('!')) return null;

    // 1. Commandes préfixées !tcg / !regadex / !rgdx (avec ou sans espace)
    let m = trimmed.match(/^!(?:regadex|rgdx|tcg)\s*(flexmodify|flex|boosteropen|openbooster|boostergo|gobooster|open|booster|go|store|shop|boutique|claim|inventaire|inv|classeur|collection|carte|trade|top|notifs?|profile|profil|wishlist|credits|guide|help|aide|hub)(?:\s+(.*))?$/i);
    if (m) {
        return normalizeTcgSubcommand(m[1], m[2] || '');
    }

    if (/^!(?:regadex|rgdx|tcg)(?:\s|$)/i.test(trimmed)) {
        return { sub: 'hub', rest: '' };
    }

    if (/^!shop$/i.test(trimmed)) return { sub: 'store', rest: '' };

    // 2. Alias directs !open, !booster, !boosteropen, !boostergo, !booster open / !booster go
    m = trimmed.match(/^!(boosteropen|openbooster|boostergo|gobooster|booster|open|op)(?:\s+(.*))?$/i);
    if (m) {
        const cmd = m[1].toLowerCase();
        const rest = (m[2] || '').trim();
        if (cmd === 'booster' && rest && !/^(?:open|go)$/i.test(rest)) return null;
        return { sub: 'open', rest: '' };
    }

    m = trimmed.match(/^!(?:classeur|collection)(?:\s+(.*))?$/i);
    if (m) return { sub: 'classeur', rest: (m[1] || '').trim() };

    m = trimmed.match(/^!carte(?:\s+(.*))?$/i);
    if (m) return { sub: 'carte', rest: (m[1] || '').trim() };

    m = trimmed.match(/^!trade(?:\s+(.*))?$/i);
    if (m) return { sub: 'trade', rest: (m[1] || '').trim() };

    m = trimmed.match(/^!wishlist(?:\s+(.*))?$/i);
    if (m) return { sub: 'wishlist', rest: (m[1] || '').trim() };

    m = trimmed.match(/^!(flexmodify|flex)(?:\s+(.*))?$/i);
    if (m) {
        let rest = (m[2] || '').trim();
        if (m[1].toLowerCase() === 'flexmodify') {
            rest = `modify ${rest}`.trim();
        }
        return { sub: 'flex', rest };
    }

    return null;
}

async function handleWishlistCommand(targetResponder, authorMember, rawArg) {
    const arg = (rawArg || '').trim();
    const u = getOrCreateTcgUser(authorMember.id);
    u.wishlist = getSanitizedWishlist(u);

    if (!arg) {
        return replyPanelSilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false), authorMember.id);
    }

    if (/^(?:clear|vider|reset)$/i.test(arg)) {
        u.wishlist = []; P315.syncWishlist(u);
        if (!isSandboxId(authorMember.id)) tcgBridge.demanderSauvegarde();
        return replyPanelSilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false, '🧹 *Wishlist vidée.*'), authorMember.id);
    }

    if (/^(?:add|ajouter|\+)\s+/i.test(arg)) {
        const q = arg.replace(/^(?:add|ajouter|\+)\s+/i, '').trim();
        const res = resolveCardQuery(q);
        if (!res.card) {
            const pickable = (res.matches || []).filter(c => !c.isPerso && !u.wishlist.includes(c.id));

            if (pickable.length > 0 && u.wishlist.length >= MAX_WISHLIST) {
                return replySilent(targetResponder, `⚠️ Ta Wishlist est pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**).`);
            }

            if (pickable.length > 0 && u.wishlist.length < MAX_WISHLIST) {
                const menu = new StringSelectMenuBuilder()
                    .setCustomId(`tcg:wish:addpick:${authorMember.id}:0:0`)
                    .setPlaceholder('Plusieurs cartes correspondent, choisis...')
                    .addOptions(pickable.slice(0, 25).map(c => {
                        const owned = (u.cards?.[c.id] || 0) > 0;
                        return {
                            label: `${owned ? '' : '🔒 '}${c.id} • ${c.name}`.slice(0, 100),
                            description: `${c.rarity} • ${owned ? 'Possédée' : 'Non possédée'} • Ajouter à la Wishlist`.slice(0, 100),
                            value: c.id
                        };
                    }));
                return replyPanelSilent(targetResponder, {
                    content: `🔎 Plusieurs cartes correspondent à \`${q}\` :`,
                    components: [new ActionRowBuilder().addComponents(menu)]
                }, authorMember.id);
            }
            return replySilent(targetResponder, `❌ Aucune carte trouvée pour \`${q}\`. Utilise \`!wishlist\` pour choisir directement dans le menu !`);
        }
        if (res.card.isPerso) {
            return replySilent(targetResponder, `❌ Les cartes personnalisées (\`${res.card.id}\`) sont **uniques et non échangeables**, impossible de les ajouter à la Wishlist.`);
        }
        if (u.wishlist.includes(res.card.id)) {
            return replySilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false, `ℹ️ \`${res.card.id}\` est déjà dans ta Wishlist.`));
        }
        if (u.wishlist.length >= MAX_WISHLIST) {
            return replySilent(targetResponder, `⚠️ Ta Wishlist est pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**). Retire d'abord une carte via \`!wishlist\`.`);
        }
        u.wishlist.push(res.card.id); P315.syncWishlist(u);
        if (!isSandboxId(authorMember.id)) tcgBridge.demanderSauvegarde();
        return replySilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false, `❤️ \`${res.card.id}\` ajoutée à ta Wishlist !`));
    }

    if (/^(?:remove|rem|retirer|del|-)\s+/i.test(arg)) {
        const q = arg.replace(/^(?:remove|rem|retirer|del|-)\s+/i, '').trim();
        const res = resolveCardQuery(q);
        if (!res.card || !u.wishlist.includes(res.card.id)) {
            return replySilent(targetResponder, `❌ Cette carte n'est pas dans ta Wishlist.`);
        }
        u.wishlist = u.wishlist.filter(id => id !== res.card.id); P315.syncWishlist(u);
        if (!isSandboxId(authorMember.id)) tcgBridge.demanderSauvegarde();
        return replySilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false, `💔 \`${res.card.id}\` retirée de ta Wishlist.`));
    }

    // Si une carte directe est tapée (!wishlist 1-84), basculer ajout/retrait
    const cardRes = resolveCardQuery(arg);
    if (cardRes.card) {
        if (cardRes.card.isPerso) {
            return replyPanelSilent(targetResponder, `❌ Les cartes personnalisées (\`${cardRes.card.id}\`) sont **uniques et non échangeables**, impossible de les ajouter à la Wishlist.`, authorMember.id);
        }
        if (u.wishlist.includes(cardRes.card.id)) {
            u.wishlist = u.wishlist.filter(id => id !== cardRes.card.id); P315.syncWishlist(u);
            if (!isSandboxId(authorMember.id)) tcgBridge.demanderSauvegarde();
            return replyPanelSilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false, `💔 \`${cardRes.card.id}\` retirée de ta Wishlist.`), authorMember.id);
        }
        if (u.wishlist.length >= MAX_WISHLIST) {
            return replyPanelSilent(targetResponder, `⚠️ Ta Wishlist est pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**).`, authorMember.id);
        }
        u.wishlist.push(cardRes.card.id); P315.syncWishlist(u);
        if (!isSandboxId(authorMember.id)) tcgBridge.demanderSauvegarde();
        return replyPanelSilent(targetResponder, buildWishlistPayload(authorMember, authorMember.id, false, false, `❤️ \`${cardRes.card.id}\` ajoutée à ta Wishlist !`), authorMember.id);
    }

    // Plusieurs cartes correspondent : ouvrir le menu d'ajout.
    if ((cardRes.matches || []).some(c => !c.isPerso)) {
        return handleWishlistCommand(targetResponder, authorMember, `add ${arg}`);
    }

    // Sinon consulter la wishlist d'un membre mentionné / cherché
    if (targetResponder.isRepliable?.()) {
        return replyPanelSilent(targetResponder, `❌ Carte introuvable pour \`${arg}\`.`, authorMember.id);
    }
    return resolveMemberArg(targetResponder, arg, async (targetMember) => {
        if (!targetMember) return;
        await replyPanelSilent(targetResponder, buildWishlistPayload(targetMember, authorMember.id, false, false), authorMember.id);
    });
}


const TCG_CANVAS_GALLERY=[
    ['quest','Quête communautaire du lundi','🌍','Annonce hebdomadaire'],
    ['booster-notif','MP • Booster disponible','🎁','Notification de réserve gratuite'],
    ['wishlist-duplicate','MP • Doublon de Wishlist','❤️','Carte disponible pour un échange'],
    ['wishlist-market','MP • Wishlist au marché','💎','Notification du marché'],
    ['wishlist-sale','MP • Wishlist en promotion','🏷️','Notification avec ancien prix barré'],
    ['showcase','Marché • Vitrine','🌟','Offres quotidiennes'],
    ['market1','Marché • Set 1','📺','Vestiges Regaïens'],
    ['market2','Marché • Set 2','💀','Terreurs Obscures'],
    ['history','Marché • Historique des prix','📈','Graphique sur 30 jours'],
    ['recycle','Centre de recyclage','♻️','Points et gemmes'],
    ['binder1','Classeur • Set 1','📚','Vue 18 cartes'],
    ['binder2','Classeur • Set 2','📚','Vue 18 cartes'],
    ['booster-choice','Choix du booster','🎴','Bandeau des Sets'],
    ['recap3','Récapitulatif • Booster 3 cartes','🃏','Tirage standard'],
    ['recap5','Récapitulatif • Booster 5 cartes','🎴','Tirage cinq cartes'],
    ['godpack','Panthéon • God Pack','✨','Récapitulatif doré'],
    ['master1','Panthéon • Maître du Set 1','👑','Carte favorite et statistiques'],
    ['master2','Panthéon • Maître du Set 2','👑','Carte favorite et statistiques'],
    ['trade','Échange terminé','🔄','Récapitulatif des deux offres'],
    ['collections','Collections thématiques • Accueil','🗂️','Progression des collections'],
    ['collection','Collections • Détail / complétion','🏆','Exemple de collection'],
    ['fidelity','Fidélité quotidienne','🔥','Grille des quinze jours'],
    ['wrapped','RegaDex Wrapped','⭐','Bilan mensuel'],
    ['flex','Carte flexée','🖼️','Visuel individuel']
];
function tcgCanvasGalleryMenu(selected=''){
    return new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tcg:canvasgallery:'+EPSYS_ID)
        .setPlaceholder('Choisir un canvas RegaDex').addOptions(TCG_CANVAS_GALLERY.map(([value,label,emoji,description])=>({value,label,emoji,description,default:value===selected}))));
}
function tcgCanvasPreviewUser(member){
    const original=tcgBridge.getTcgData()?.users?.[member.id];
    const u=structuredClone(original||{});
    u.cards||={};u.inventory||={};u.stats||={};u.theme||='B';u.points??=0;u.gems??=0;
    return u;
}
function buildTradeRecapEmbed315({trade,nameA,nameB,idA,idB,offerA,offerB,ptsA=0,ptsB=0,bonusTradeLine='',tradeMilestones=[],dateStr}){
    return new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle(`✅ Échange #${trade.tradeCount} validé !`)
        .setDescription(
            `**${nameA}** (<@${idA}>) a donné :\n${formatOfferLines(offerA, null, ptsA)}\n\n` +
            `**${nameB}** (<@${idB}>) a donné :\n${formatOfferLines(offerB, null, ptsB)}` +
            bonusTradeLine +
            (trade.progress315Notes?.length ? '\n\n'+trade.progress315Notes.join('\n').slice(0,1600) : '') +
            (tradeMilestones.length > 0 ? `\n\n🏆 **Palier(s) de complétion atteint(s) :**\n${tradeMilestones.map(l => `• ${l}`).join('\n')}` : '')
        )
        .setImage('attachment://trade_recap.jpg')
        .setFooter({ text: `Effectué le ${dateStr}` });

}

function buildOwnFlexEmbed315(authorMember,fav){
    const meta=RARITY_META[fav.rarity]||RARITY_META.Commune;
    return new EmbedBuilder()
        .setColor(meta.color)
        .setAuthor({ name: `${authorMember.displayName} flex sa carte préférée !`, iconURL: authorMember.displayAvatarURL({ dynamic: true }) })
        .setTitle(`⭐ ${fav.id} — ${fav.name}`)
        .setImage('attachment://flex_card.png')
        .setFooter({ text: `Modifie avec !flex modify [carte] • ${SET1_NAME}` });
}

async function tcgCanvasGalleryPayload(member,key='',wrappedPage=0,wrappedVisitedLast=false){
    const entry=TCG_CANVAS_GALLERY.find(e=>e[0]===key);
    const menu=tcgCanvasGalleryMenu(entry?key:'');
    if(!entry)return {content:null,embeds:[],components:[menu],files:[],allowedMentions:{parse:[]}};
    const u=tcgCanvasPreviewUser(member);
    u.freeBoosters??=1;u.lastFreeRechargeAt??=Date.now();
    const publicCards=cardCatalog.filter(c=>!c.isSecret&&!c.isPerso&&isSetPublic(c.setNumber));
    const pool=set=>publicCards.filter(c=>Number(c.setNumber)===set&&!c.isHolo);
    const picks=(set,n,rare=false)=>{
        const list=pool(set).filter(c=>!rare||['Légendaire','Full Art','Négative'].includes(c.rarity));
        return [...list,...pool(set).filter(c=>!list.includes(c))].slice(0,n);
    };
    const card=publicCards.find(c=>c.rarity==='Épique'&&!c.isHolo)||publicCards[0];
    const image=(buffer,name)=>new AttachmentBuilder(buffer,{name});
    let payload;
    try{
        switch(key){
        case 'quest':{
            const info=getCurrentQuestWeekInfoParis(),stored=tcgBridge.getTcgData()?.communityQuest;
            const quest=stored?.weekKey===info.weekKey?stored:COMMUNITY_QUEST_POOL[0];
            payload=await buildCommunityQuestAnnouncement315(quest,info.nextResetTs);break;
        }
        case 'booster-notif':{
            u.freeBoosters=Math.max(1,Number(u.freeBoosters)||1);
            const file=await boosterAvailableCanvas315(u.freeBoosters,getMaxFreeBoosters(u),member);
            const embed=buildBoosterAvailableDmEmbed315(u,file);
            payload={embeds:[embed],files:[file],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setLabel('Aller ouvrir dans #tcg').setEmoji('📍').setStyle(ButtonStyle.Link).setURL('https://discord.com/channels/'+GUILD_ID+'/'+TCG_CHANNEL_ID))]};break;
        }
        case 'wishlist-duplicate':if(card)payload=await buildWishlistDuplicateNotification315(card,member.displayName,2,member);break;
        case 'wishlist-market':case 'wishlist-sale':{
            if(!card)break;
            const base=getMarketEntry(card),promo=key==='wishlist-sale';
            payload=await buildWishlistMarketNotification315(card,{...base,entry:{...base.entry,stock:Math.max(1,base.entry.stock)},discounted:promo,price:promo?marketDiscountedPrice(card,base.price):base.price});break;
        }
        case 'showcase':case 'market1':case 'market2':{
            const view=key==='showcase'?0:Number(key.slice(-1));
            if(view&&!isSetPublic(view))throw Error('Set non public.');
            payload=await buildMarketPayload(member.id,view,'Toutes',u);break;
        }
        case 'history':if(card)payload=await buildMarketHistoryPayload(card,member.id,0,30,true);break;
        case 'recycle':payload=buildRecycleHub(member.id,u);break;
        case 'binder1':case 'binder2':{
            const setNumber=Number(key.slice(-1));if(!isSetPublic(setNumber))throw Error('Set non public.');
            payload=await buildBinderReplyPayload(member,member.id,{setNumber,perPageMode:'18',page:0},u);break;
        }
        case 'booster-choice':payload=await buildSetSelectionPayload(member,'normal',u);break;
        case 'recap3':case 'recap5':case 'godpack':{
            const n=key==='recap5'?5:3,cards=picks(DEFAULT_SET_NUMBER,n,key==='godpack');
            if(cards.length<n)throw Error('Catalogue insuffisant.');
            const flags=cards.map((_,i)=>i%2===0);
            if(key==='godpack')payload=await buildGodPackPantheonPayload(member,cards,flags,u.theme,false,false,DEFAULT_SET_NUMBER);
            else payload=await buildBoosterRecapPayload(member,{userId:member.id,cards,isNewFlags:flags,setNumber:DEFAULT_SET_NUMBER,fiveCardUsed:n===5,ptsEarned:POINTS_PER_BOOSTER,fromHub:false},u);
            break;
        }
        case 'master1':case 'master2':{
            const setNumber=Number(key.slice(-1));if(!isSetPublic(setNumber))throw Error('Set non public.');
            payload=await buildMasterSetPantheonPayload(member,u,setNumber,false);break;
        }
        case 'trade':{
            const cards=picks(DEFAULT_SET_NUMBER,4);if(cards.length<4)throw Error('Catalogue insuffisant.');
            const offerA=cards.slice(0,2).map(c=>c.id),offerB=cards.slice(2).map(c=>c.id);
            const other=member.guild?.members.cache.find(m=>m.id!==member.id&&!m.user.bot);
            const nameA=canvasDisplayName(member),nameB=canvasDisplayName(other,'Membre exemple'),idA=member.id,idB=other?.id||member.id;
            const buffer=await renderTradeRecapCanvas(nameA,offerA,nameB,offerB);
            const dateStr=new Date().toLocaleDateString('fr-FR',{timeZone:'Europe/Paris'})+' à '+new Date().toLocaleTimeString('fr-FR',{timeZone:'Europe/Paris'});
            const embed=buildTradeRecapEmbed315({trade:{tradeCount:1},nameA,nameB,idA,idB,offerA,offerB,dateStr,bonusTradeLine:'\n\n🪙 **Bonus de trade :** chacun a reçu **+'+POINTS_PER_TRADE+' points RegaDex**.'});
            payload={embeds:[embed],files:[image(buffer,'trade_recap.jpg')]};break;
        }
        case 'collections':payload=await build315Page(member,member.id,'collections','','',u);break;
        case 'collection':payload=await build315Page(member,member.id,'collection',P315.COLLECTIONS[0].id,'',u);break;
        case 'fidelity':payload=await build315Page(member,member.id,'fidelity','1','',u);break;
        case 'wrapped':{
            const m=P315.ensure(u).months,keyMonth=P315.previousMonth(),ranked=publicCards.filter(c=>['Full Art','Légendaire','Épique','Rare','Commune','Négative'].includes(c.rarity));
            const counts=[['Commune',174],['Rare',62],['Épique',28],['Légendaire',14],['Full Art',4],['Négative',1]],drawCards={},marketCards={};
            for(const [rarity,n] of counts){
                const candidates=ranked.filter(c=>c.rarity===rarity).slice(0,4);
                candidates.forEach((c,i)=>{const count=Math.floor(n/candidates.length)+(i<n%candidates.length?1:0);if(count>0)drawCards[c.id]=count;});
            }
            const best=ranked.find(c=>c.rarity==='Négative')||ranked.find(c=>c.rarity==='Full Art')||card;
            if(card)marketCards[card.id]=5;
            const another=ranked.find(c=>c.id!==card?.id);if(another)marketCards[another.id]=3;
            m[keyMonth]={boosters:87,cards:279,newCards:64,recycled:112,pointsGained:2385,pointsSpent:1320,gemsGained:496,gemsSpent:375,trades:14,fidelity:23,bestCard:best?.id,drawTracked:283,drawRarities:Object.fromEntries(counts),drawCards,holoDraws:21,godpacks:1,rerolls:4,fiveBoosters:9,boosterSets:{1:35,2:52},drawSets:{1:113,2:170},drawDetailSince:keyMonth+'-01',marketBuys:8,marketTracked:8,marketSpent:246,marketPromos:3,marketCards,marketDetailSince:keyMonth+'-01',tradeCardsIn:19,tradeCardsOut:17,tradeDetailSince:keyMonth+'-01'};
            payload=await buildWrappedPayload315(member,member.id,u,wrappedPage,true,wrappedVisitedLast);break;
        }
        case 'flex':{
            const favorite=u.favoriteCardId?getCardByIdAny(u.favoriteCardId):null;
            const fav=favorite||card;if(!fav)break;
            const file=await buildFlexCardAttachment(fav);if(!file)break;
            payload={embeds:[buildOwnFlexEmbed315(member,fav)],files:[file]};break;
        }
        }
        if(!payload?.embeds?.length||!payload.files?.length)throw Error('Aucun visuel disponible.');
        // Garder les contrôles d'origine visibles mais inactifs : aucun achat/tirage réel.
        // Discord impose cinq lignes maximum ; réserver une ligne au menu de sélection.
        const rows=(payload.components||[]).slice(0,4).map(row=>{
            const data=typeof row.toJSON==='function'?row.toJSON():row;
            return {...data,components:data.components.map(component=>({...component,disabled:component.custom_id?.startsWith('tcg:wrappedpreview:')||component.custom_id?.startsWith('tcg:wrappedsharepreview:')||component.style===ButtonStyle.Link?Boolean(component.disabled):true}))};
        });
        return {...payload,content:payload.content??null,components:[...rows,menu],allowedMentions:{parse:[],users:[],roles:[],repliedUser:false}};
    }catch(error){
        console.warn('[TCG] Galerie canvas '+key+' :',error?.message||error);
        return {content:'❌ '+String(error?.message||'Erreur de rendu').slice(0,300),embeds:[],files:[],components:[menu],allowedMentions:{parse:[]}};
    }
}

let tcgSimRunning = false;
async function runTcgSimulation(message) {
    if (tcgSimRunning) { await replySilent(message, 'Une simulation est déjà en cours.'); return; }
    tcgSimRunning = true;
    try {
        const sets = getPublicSets();
        const N = 100000;
        const embeds = [];
        for (const set of sets) {
            const pool = getSetCatalog(set.number, true);
            if (!pool.length) continue;
            const counts = Object.fromEntries(RARITY_LIST.map(r => [r, 0]));
            const first = {...counts};
            let god = 0, pity = 0, fullPacks = 0, valid = 0, invalid = 0, firstTotal = 0;
            const state = {pityRare:false, activeBonuses:{}};
            const start = Date.now();
            for (let i = 0; i < N; i++) {
                const before = state.pityRare;
                const draw = drawBoosterCards(state, TCGX_SANDBOX_ID, null, set.number, 3, null);
                if (draw.cards.length !== 3) { invalid++; state.pityRare = before; }
                else {
                    valid++;
                    if (draw.isGodPack) god++;
                    if (draw.pityUsed) pity++;
                    if (draw.cards.some(c => c.rarity === 'Full Art')) fullPacks++;
                    for (const c of draw.cards) counts[c.rarity]++;
                }
                // Yield regularly so the Discord heartbeat and other commands stay responsive.
                if (i % 25 === 24) await new Promise(resolve => setImmediate(resolve));
            }
            // Independent first-slot control: same picker, full pool, no pity or God Pack.
            const sums = getRarityBaseWeightSums(set.number, true);
            for (let i = 0; i < N; i++) {
                const c = pickWeightedCard(pool, sums, TCGX_SANDBOX_ID, null);
                if (c) { first[c.rarity]++; firstTotal++; }
                if (i % 100 === 99) await new Promise(resolve => setImmediate(resolve));
            }
            const totalWeight = RARITY_LIST.reduce((sum,r) => sum + (sums[r] ? RARITY_WEIGHTS[r] || 0 : 0), 0);
            const pct = (n,d) => (d ? 100*n/d : 0).toFixed(3).replace('.',',')+' %';
            const rows = RARITY_LIST.map(r => {
                const expected = sums[r] ? RARITY_WEIGHTS[r] || 0 : 0;
                return '**'+r+'** : '+pct(expected,totalWeight)+' → '+pct(first[r],firstTotal)+' | '+pct(counts[r],valid*3)+' ('+counts[r].toLocaleString('fr-FR')+')';
            });
            embeds.push(new EmbedBuilder().setColor(0xD4AF37)
                .setTitle('SIMULATION REGADEX — SET '+set.number)
                .setDescription('**'+N.toLocaleString('fr-FR')+' boosters classiques simulés (3 cartes)**\nSans bonus ni multiplicateurs administratifs. Pity naturelle conservée, God Packs inclus.\n\n**Base théorique → contrôle 1er tirage | boosters complets**\n'+rows.join('\n'))
                .addFields(
                    {name:'Full Art par booster',value:fullPacks.toLocaleString('fr-FR')+' / '+valid.toLocaleString('fr-FR')+' • '+pct(fullPacks,valid),inline:true},
                    {name:'God Packs (base 0,1 %)',value:god.toLocaleString('fr-FR')+' • '+pct(god,valid),inline:true},
                    {name:'Pity consommées',value:pity.toLocaleString('fr-FR')+' • '+pct(pity,valid),inline:true},
                    {name:'Contrôle',value:firstTotal.toLocaleString('fr-FR')+' tirages indépendants • '+invalid+' boosters incomplets • '+((Date.now()-start)/1000).toFixed(1)+' s'}
                ).setFooter({text:'Simulation locale • aucune carte, récompense ou statistique réelle modifiée'}));
        }
        if (!embeds.length) { await replySilent(message, 'Aucun Set public chargé.'); return; }
        await replyPanelSilent(message, {embeds, components:[new ActionRowBuilder().addComponents(buildCloseButton(EPSYS_ID))]}, EPSYS_ID);
    } catch (error) {
        console.error('[TCG] Simulation :',error);
        await replySilent(message,'Simulation interrompue : '+String(error?.message||error).slice(0,250));
    } finally { tcgSimRunning = false; }
}

async function handleTcgMessage(message) {
    if (!message.guild || message.guild.id !== GUILD_ID) return false;
    const raw = message.content.trim();
    if (!raw.startsWith('!')) return false;
    const inTradeChannel = message.channel?.id === TCG_TRADE_CHANNEL_ID;
    const directTrade = /^!trade(?:\s|$)/i.test(raw);
    if (inTradeChannel && !directTrade) {
        // Filtrer avant les commandes spéciales/admin qui précèdent le contrôle habituel.
        const tcgCommand = parseTcgCommand(raw) ||
            /^!(?:tcg|regadex|rgdx|rgx)/i.test(raw) ||
            /^!(?:market|recycle|recycler|rec|wrapped|mpmarkettest|cartes?\s*perso|booster\s*(?:give|remove)|give\s*booster)(?:\s|$)/i.test(raw);
        if (!tcgCommand) return false;
        await replyTempSilent(message, '🔄 Seule la commande `!trade` est autorisée ici pour RegaDex. Pour le reste, utilise <#' + TCG_CHANNEL_ID + '>.', 8000, true);
        return true;
    }
    if (/^!tcgsim\s*$/i.test(raw)) {
        if (message.author.id === EPSYS_ID) await runTcgSimulation(message);
        return true;
    }
    if(/^!tcgaudit\s*$/i.test(raw)){
        if(message.author.id!==EPSYS_ID)return true;
        const data=getStoreData(), entries=Array.isArray(data.economyAudit315)?data.economyAudit315:[];
        const anomalies=entries.filter(e=>e.action==='anomaly');
        const lines=entries.slice(-12).reverse().map(e=>'<t:'+Math.floor(e.at/1000)+':R> • '+e.action+' • <@'+e.uid+'>');
        const embed=new EmbedBuilder().setColor(0xD4AF37).setTitle('JOURNAL ÉCONOMIQUE REGADEX').setDescription(lines.join('\n')||'Aucune transaction enregistrée.').addFields({name:'Transactions conservées',value:String(entries.length),inline:true},{name:'Anomalies détectées',value:String(anomalies.length),inline:true});
        await replyPanelSilent(message,{embeds:[embed],components:[new ActionRowBuilder().addComponents(buildCloseButton(EPSYS_ID))],allowedMentions:{parse:[]}},EPSYS_ID);return true;
    }
    if(/^!tcgcanvas\s*$/i.test(raw)){
        if(message.author.id===EPSYS_ID)await replyPanelSilent(message,await tcgCanvasGalleryPayload(message.member),EPSYS_ID);
        return true;
    }

    if (/^!tcgsecretetest\s*$/i.test(raw)) {
        if (message.author.id !== EPSYS_ID) return true;
        if (message.channel.id === TCG_PANTHEON_CHANNEL_ID) {
            await replySilent(message,'❌ Fais le test dans un autre salon pour préserver le Panthéon.');
            return true;
        }
        const cards=cardCatalog.filter(c=>c.rarity==='Secrète'&&isSetPublic(c.setNumber));
        if(!cards.length){await replySilent(message,'❌ Aucune secrète chargée.');return true;}
        try{
            const card=cards[Math.floor(Math.random()*cards.length)];
            const variant=secretPantheon.reserveMessageVariant(secretTestRotation,{});
            await sendSilent(message.channel,await buildSecretPantheonPayload(message.author.id,card,Date.now(),'booster',1,variant,false));
        }catch(error){console.error('[TCG] Test secrète :',error);await replySilent(message,'❌ Impossible de générer le Canvas de la secrète.');}
        return true;
    }

    if (await handleAdminTcgCommand(message, raw.toLowerCase())) return true;
    const special315=raw.match(/^!(?:(?:tcg|regadex|rgdx)\s*(quest(?:s)?|collection|wrapped)|(wrapped))\s*$/i);
    if(special315){
        if(!hasTcgRole(message.member)){await replySilent(message,'🔒 Réservé aux collectionneur.euses.');return true;}
        if(!isAllowedTcgChannel(message.channel)){await replyTempSilent(message,'🃏 Utilise cette commande dans <#'+TCG_CHANNEL_ID+'>.',8000,true);return true;}
        const page=(special315[1]||special315[2]).toLowerCase();
        await replyPanelSilent(message,await build315Page(message.member,message.author.id,page==='collection'?'collections':page.startsWith('quest')?'quest':'wrapped'),message.author.id);return true;
    }

    if (/^!(?:(?:tcg|regadex|rgdx)\s*)?market(?:\s|$)/i.test(raw)) {
        const u = getOrCreateTcgUser(message.author.id);
        const payload = await buildMarketPayload(message.author.id, 0, 'Toutes');
        await replyPanelSilent(message, payload, message.author.id);
        return true;
    }
    if (/^!(?:(?:tcg|regadex|rgdx)\s*)?(?:recycle|recycler|rec)(?:\s|$)/i.test(raw)) {
        await replyPanelSilent(message, buildRecycleHub(message.author.id), message.author.id);
        return true;
    }

    if (/^!tcgtradeopen5min(?:\s|$)/i.test(raw)) {
        if (message.author.id !== EPSYS_ID) return true;
        const arg = (raw.split(/\s+/)[1] || '').toLowerCase();
        if (arg === 'off' || arg === 'stop') {
            tradeFreeModeUntil = 0;
            await replySilent(message, '🔒 **Mode échange libre RegaDex désactivé** *(retour aux critères normaux)*.');
        } else {
            tradeFreeModeUntil = Date.now() + TRADE_FREE_WINDOW_MS;
            const endTs = Math.floor(tradeFreeModeUntil / 1000);
            await replySilent(
                message,
                `🔓 **Mode échange libre RegaDex activé pour 5 minutes** *(expiration <t:${endTs}:R>)*.\n` +
                `-# Tous les critères d'échange (rareté, dernière copie, dons à sens unique, confirmation déséquilibrée) sont temporairement supprimés sans rien afficher aux membres dans les échanges.`
            );
        }
        return true;
    }

    if (/^!mpmarkettest(?:\s|$)/i.test(raw)) {
        if (message.author.id !== EPSYS_ID) return true;
        const mode = raw.slice('!mpmarkettest'.length).trim().toLowerCase();
        if (mode && !['promo', 'normal'].includes(mode)) {
            await replySilent(message, '🧪 Utilisation : `!mpmarkettest [promo|normal]`');
            return true;
        }
        // Même sélection que les notifications réelles ; aucun achat ni changement de Wishlist.
        const listed = new Map([
            ...getShowcaseCards(),
            ...getPublicSets().flatMap(set => marketCards(set.number, 'Toutes', true))
        ].map(card => [card.id, card]));
        const available = [...listed.values()].map(card => ({card, quote: quoteMarketCard(card)}))
            .filter(({card, quote}) => {
                if (quote.entry.stock <= 0) return false;
                const onSale = quote.discounted && getMarketEntry(card).price > quote.price;
                return mode === 'promo' ? onSale : mode === 'normal' ? !onSale : true;
            });
        if (!available.length) {
            await replySilent(message, '❌ Aucune carte en stock ne correspond à ce test sur le marché actuel.');
            return true;
        }
        const {card, quote} = available[Math.floor(Math.random() * available.length)];
        const payload = await buildWishlistMarketNotification315(card, quote);
        await sendSilent(message.channel, {content: '🧪 **Test de notification Wishlist — aucun MP envoyé.**', ...payload});
        return true;
    }

    if (/^!tcgmastertest(?:\s|$)/i.test(raw)) {
        if (message.author.id !== EPSYS_ID) return true;
        const u = getOrCreateTcgUser(message.author.id);
        const payload = await buildMasterSetPantheonPayload(message.member, u, DEFAULT_SET_NUMBER, true);
        await sendSilent(message.channel, payload);
        return true;
    }

    if (/^!tcggodpacktest(?:\s|$)/i.test(raw)) {
        if (message.author.id !== EPSYS_ID) return true;
        if (cardCatalog.length === 0) {
            await replySilent(message, `❌ Les cartes ${SET1_NAME} ne sont pas chargées.`);
            return true;
        }
        const u = getOrCreateTcgUser(message.author.id);
        const testCards = drawGodPackCards(DEFAULT_SET_NUMBER, message.author.id, message.member);
        const testFlags = testCards.map(c => (u.cards?.[c.id] || 0) <= 0);
        const payload = await buildGodPackPantheonPayload(message.member, testCards, testFlags, u.theme, false, true);
        await sendSilent(message.channel, payload);
        return true;
    }

    if (/^!tcgtradetest(?:\s|$)/i.test(raw)) {
        if (message.author.id !== EPSYS_ID) return true;
        if (cardCatalog.length === 0) {
            await replySilent(message, `❌ Les cartes ${SET1_NAME} ne sont pas chargées.`);
            return true;
        }
        const argMatch = raw.match(/^!tcgtradetest\s+([1-3])$/i);
        const countA = argMatch ? parseInt(argMatch[1], 10) : 1;
        const countB = argMatch ? parseInt(argMatch[1], 10) : 2;

        const pickRandomIds = (n) => {
            const pool = [...cardCatalog];
            const picked = [];
            while (picked.length < n && pool.length > 0) {
                const idx = Math.floor(Math.random() * pool.length);
                picked.push(pool.splice(idx, 1)[0].id);
            }
            return picked;
        };

        const cardsA = pickRandomIds(countA);
        const cardsB = pickRandomIds(countB);
        const nameA = canvasDisplayName(message.member||message.author,message.author.username,message.guild);
        const nameB = 'Hyaeros';
        const recapBuffer = await renderTradeRecapCanvas(nameA, cardsA, nameB, cardsB);

        const testEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('✅ [TEST] Échange #1 validé !')
            .setDescription(
                `**${nameA}** (<@${message.author.id}>) a donné :\n${formatOfferLines(cardsA)}\n\n` +
                `**${nameB}** a donné :\n${formatOfferLines(cardsB)}`
            )
            .setImage('attachment://trade_recap_test.jpg')
            .setFooter({ text: `Aperçu Visuel Trade • !tcgtradetest [1|2|3]` });

        await sendSilent(message.channel, {
            embeds: [testEmbed],
            files: [new AttachmentBuilder(recapBuffer, { name: 'trade_recap_test.jpg' })]
        });
        return true;
    }

    const sandboxMatch = raw.match(/^!tcgx\s*([a-z]*)(?:\s+(.*))?$/i);
    if (sandboxMatch) {
        if (message.author.id !== EPSYS_ID) return true;
        const norm = normalizeTcgSubcommand(sandboxMatch[1] || 'hub', sandboxMatch[2] || '');
        const sub = norm.sub;
        const rest = norm.rest;

        if (sub === 'reset') {
            getOrCreateTcgxSandbox(true);
            await replySilent(message, '🧪 **Compte test `!tcgx` réinitialisé !** (`211/211` cartes en `x5`, `999 999 pts`, `999 999 💎`, `999` boosters en inventaire).');
            return true;
        }

        if (sub === 'trade') {
            await replySilent(message, '❌ Les échanges sont désactivés en mode test `!tcgx` pour préserver le fair-play du serveur.');
            return true;
        }
        if (sub === 'market' || sub === 'shop') {
            await sendSilent(message.channel, await buildMarketPayload(TCGX_SANDBOX_ID, 0, 'Toutes'));
            return true;
        }
        if (sub === 'recycle' || sub === 'recycler' || sub === 'rec') {
            await sendSilent(message.channel, buildRecycleHub(TCGX_SANDBOX_ID));
            return true;
        }

        const sandboxMember = buildTcgMemberProxy(message.member, TCGX_SANDBOX_ID);
        const su = getOrCreateTcgUser(TCGX_SANDBOX_ID);

        if (sub === 'hub') {
            await replySilent(message, buildHubPayload(sandboxMember, su));
            return true;
        }
        if (sub === 'help') {
            await replySilent(message, buildHelpPayload(TCGX_SANDBOX_ID));
            return true;
        }
        if (sub === 'guide') {
            await replySilent(message, buildGuidePayload(TCGX_SANDBOX_ID, false));
            return true;
        }
        if (sub === 'credits') {
            await replySilent(message, buildCreditsPayload(TCGX_SANDBOX_ID, false));
            return true;
        }
        if (sub === 'profil' || sub === 'profile') {
            await replySilent(message, buildProfilePayload(sandboxMember, su, false, false));
            return true;
        }
        if (sub === 'open' || sub === 'booster' || sub === 'go') {
            await replySilent(message, await buildSetSelectionPayload(sandboxMember));
            return true;
        }
        if (sub === 'store') {
            await replySilent(message, buildStorePayload(sandboxMember, su, false));
            return true;
        }
        if (sub === 'claim') {
            await replySilent(message, buildClaimPayload(sandboxMember, su, false));
            return true;
        }
        if (sub === 'wishlist') {
            await handleWishlistCommand(message, sandboxMember, rest);
            return true;
        }
        if (sub === 'top') {
            await replySilent(message, {
                embeds: [buildTopEmbed(message.guild, 'total')],
                components: buildTopComponents(TCGX_SANDBOX_ID, 'total', false)
            });
            return true;
        }
        if (sub === 'classeur') {
            const sent = await replySilent(message, '📖 Chargement du classeur test `!tcgx`...');
            const payload = await buildBinderReplyPayload(sandboxMember, TCGX_SANDBOX_ID, { fromHub: false });
            await sent.edit({ content: null, ...payload });
            return true;
        }
        if (sub === 'carte') {
            await handleCarteCommand(message, sandboxMember, rest, message.channel);
            return true;
        }
        if (sub === 'flex') {
            await handleFlexCommand(message, sandboxMember, message.guild, rest);
            return true;
        }

        await replySilent(message, buildHubPayload(sandboxMember, su));
        return true;
    }

    const parsed = parseTcgCommand(raw);
    if (!parsed) return false;

    if (!hasTcgRole(message.member)) {
        await replyTempSilent(
            message,
            `🔒 <@${message.author.id}>, le **RegaDex TCG** et toutes ses commandes se passent exclusivement dans le salon dédié : <#${TCG_CHANNEL_ID}>\n(Si tu n'as pas accès à ce salon, c'est que tu n'as pas encore choisi le rôle <@&${TCG_ROLE_ID}> dans <#${ROLE_CHANNEL_ID}>)`,
            8000,
            true
        );
        return true;
    }

    if (parsed.sub === 'flex' && !isAllowedFlexChannel(message.channel)) {
        await replyTempSilent(
            message,
            `⭐ <@${message.author.id}>, la commande \`!flex\` est uniquement autorisée dans <#${TCG_CHANNEL_ID}> et <#${SHITPOST_CHANNEL_ID}>.`,
            8000,
            true
        );
        return true;
    }

    if (parsed.sub !== 'flex' && !isAllowedTcgChannel(message.channel) && !(inTradeChannel && directTrade && parsed.sub === 'trade')) {
        await replyTempSilent(
            message,
            `🃏 <@${message.author.id}>, le **RegaDex TCG** et ses commandes se passent exclusivement dans le salon dédié : <#${TCG_CHANNEL_ID}> *(seul \`!flex\` / \`!tcg flex\` est autorisé dans <#${TCG_CHANNEL_ID}> et <#${SHITPOST_CHANNEL_ID}>)*.\n(Si tu n'as pas accès à ce salon, c'est que tu n'as pas encore choisi le rôle <@&${TCG_ROLE_ID}> dans <#${ROLE_CHANNEL_ID}>)`,
            8000,
            true
        );
        return true;
    }

    const u = getOrCreateTcgUser(message.author.id);

    if (parsed.sub === 'hub') {
        await replyPanelSilent(message, buildHubPayload(message.member, u), message.author.id);
        return true;
    }

    if (parsed.sub === 'help') {
        await replyPanelSilent(message, buildHelpPayload(message.author.id), message.author.id);
        return true;
    }

    if (parsed.sub === 'guide') {
        await replyPanelSilent(message, buildGuidePayload(message.author.id, false), message.author.id);
        return true;
    }

    if (parsed.sub === 'credits') {
        await replyPanelSilent(message, buildCreditsPayload(message.author.id, false), message.author.id);
        return true;
    }

    if (parsed.sub === 'open') {
        const payload = getPublicSets().length > 1
            ? await buildSetSelectionPayload(message.member)
            : buildOpenPromptPayload(message.member, u, false);
        await replyPanelSilent(message, payload, message.author.id);
        return true;
    }

    if (parsed.sub === 'store') {
        await replyPanelSilent(message, buildStorePayload(message.member, u, false), message.author.id);
        return true;
    }

    if (parsed.sub === 'claim') {
        await replyPanelSilent(message, buildClaimPayload(message.member, u, false), message.author.id);
        return true;
    }

    if (parsed.sub === 'top') {
        await replyPanelSilent(message, {
            embeds: [buildTopEmbed(message.guild, 'total')],
            components: buildTopComponents(message.author.id, 'total', false)
        }, message.author.id);
        return true;
    }

    if (parsed.sub === 'notif') {
        await replyPanelSilent(message, buildNotifMenuPayload(message.member, u, false), message.author.id);
        return true;
    }

    if (parsed.sub === 'profil') {
        await replyPanelSilent(message, buildProfilePayload(message.member, u, false, false), message.author.id);
        return true;
    }

    if (parsed.sub === 'wishlist') {
        await handleWishlistCommand(message, message.member, parsed.rest);
        return true;
    }

    if (parsed.sub === 'classeur') {
        if (!parsed.rest) {
            const sent = await replyPanelSilent(message, '📖 Chargement de ton classeur RegaDex...', message.author.id);
            const payload = await buildBinderReplyPayload(message.member, message.author.id, { fromHub: false });
            await sent.edit({ content: null, ...payload });
            return true;
        }

        await resolveMemberArg(message, parsed.rest, async (targetMember) => {
            if (!targetMember) return;
            if (targetMember.id === message.author.id) {
                const sent = await replyPanelSilent(message, '📖 Chargement de ton classeur RegaDex...', message.author.id);
                const payload = await buildBinderReplyPayload(message.member, message.author.id, { fromHub: false });
                await sent.edit({ content: null, ...payload });
                return;
            }
            const sent = await replyPanelSilent(
                message,
                '📖 Chargement du classeur RegaDex...',
                message.author.id
            );
            const payload = await buildBinderReplyPayload(
                targetMember,
                message.author.id,
                { fromHub: false }
            );
            await sent.edit({ content: null, ...payload });
        });
        return true;
    }

    if (parsed.sub === 'carte') {
        await handleCarteCommand(message, message.member, parsed.rest, message.channel);
        return true;
    }

    if (parsed.sub === 'flex') {
        await handleFlexCommand(message, message.member, message.guild, parsed.rest);
        return true;
    }

    if (parsed.sub === 'trade') {
        if (!parsed.rest) {
            await initiateTradePrompt(message, message.member, null);
            return true;
        }
        await resolveMemberArg(message, parsed.rest, async (targetMember) => {
            if (targetMember) await initiateTradePrompt(message, message.member, targetMember);
        });
        return true;
    }

    return false;
}

// ==========================================
//   COMMANDES SLASH (/regadex)
// ==========================================

async function handleTcgSlash(interaction) {
    if (interaction.commandName !== 'regadex') return false;

    const sub = interaction.options.getSubcommand();
    const member = interaction.member;

    if (interaction.channel?.id === TCG_TRADE_CHANNEL_ID) {
        await interaction.reply({ content: '🔄 Utilise uniquement `!trade` ici pour RegaDex. Les autres commandes restent dans <#' + TCG_CHANNEL_ID + '>.', flags: 64 });
        return true;
    }

    if (!hasTcgRole(member)) {
        await interaction.reply({ content: `🔒 Le **RegaDex TCG** est réservé aux membres ayant le rôle <@&${TCG_ROLE_ID}> ! (Récupère-le dans <#${ROLE_CHANNEL_ID}> pour accéder à <#${TCG_CHANNEL_ID}>.)`, flags: 64 });
        return true;
    }

    if (sub === 'flex' && !isAllowedFlexChannel(interaction.channel)) {
        await interaction.reply({ content: `⭐ La commande \`/regadex flex\` est uniquement autorisée dans <#${TCG_CHANNEL_ID}> et <#${SHITPOST_CHANNEL_ID}>.`, flags: 64 });
        return true;
    }

    if (sub !== 'flex' && !isAllowedTcgChannel(interaction.channel)) {
        await interaction.reply({ content: `🃏 Le **RegaDex TCG** se joue exclusivement dans <#${TCG_CHANNEL_ID}> ! *(Seule la sous-commande \`/regadex flex\` est autorisée dans <#${TCG_CHANNEL_ID}> et <#${SHITPOST_CHANNEL_ID}>. Si tu n'y as pas accès, choisis ton rôle dans <#${ROLE_CHANNEL_ID}>.)*`, flags: 64 });
        return true;
    }

    const u = getOrCreateTcgUser(interaction.user.id);

    if (sub === 'hub') {
        await replyPanelSilent(interaction, buildHubPayload(member, u), interaction.user.id);
        return true;
    }
    if (sub === 'open' || sub === 'booster' || sub === 'go') {
        await replyPanelSilent(interaction, buildOpenPromptPayload(member, u, false), interaction.user.id);
        return true;
    }
    if (sub === 'store') {
        await replyPanelSilent(interaction, buildStorePayload(member, u, false), interaction.user.id);
        return true;
    }
    if (sub === 'claim') {
        await replyPanelSilent(interaction, buildClaimPayload(member, u, false), interaction.user.id);
        return true;
    }
    if (sub === 'top') {
        await replyPanelSilent(interaction, {
            embeds: [buildTopEmbed(interaction.guild, 'total')],
            components: buildTopComponents(interaction.user.id, 'total', false)
        }, interaction.user.id);
        return true;
    }
    if (sub === 'notif') {
        await replyPanelSilent(interaction, buildNotifMenuPayload(member, u, false), interaction.user.id);
        return true;
    }
    if (sub === 'profil') {
        await replyPanelSilent(interaction, buildProfilePayload(member, u, false, false), interaction.user.id);
        return true;
    }
    if (sub === 'wishlist') {
        const cible = interaction.options.getMember('membre');
        if (cible && cible.id !== interaction.user.id) {
            await replyPanelSilent(interaction, buildWishlistPayload(cible, interaction.user.id, false, false), interaction.user.id);
            return true;
        }
        await replyPanelSilent(interaction, buildWishlistPayload(member, interaction.user.id, false, false), interaction.user.id);
        return true;
    }
    if (sub === 'classeur') {
        const cible = interaction.options.getMember('membre');
        if (!cible || cible.id === interaction.user.id) {
            await deferReplySilent(interaction);
            const payload = await buildBinderReplyPayload(member, interaction.user.id, { fromHub: false });
            const msg = await interaction.editReply(payload);
            schedulePanelAutoDelete(msg);
            return true;
        }
        await deferReplySilent(interaction);
        const payload = await buildBinderReplyPayload(
            cible,
            interaction.user.id,
            { fromHub: false }
        );
        const msg = await interaction.editReply(payload);
        schedulePanelAutoDelete(msg);
        return true;
    }
    if (sub === 'carte') {
        const q = interaction.options.getString('recherche') || '';
        await handleCarteCommand(interaction, member, q, interaction.channel);
        return true;
    }
    if (sub === 'trade') {
        const cible = interaction.options.getMember('membre');
        await initiateTradePrompt(interaction, member, cible || null);
        return true;
    }
    if (sub === 'flex') {
        const cible = interaction.options.getMember('membre');
        const modif = interaction.options.getString('modifier');
        if (modif) {
            await handleFlexCommand(interaction, member, interaction.guild, `modify ${modif}`);
        } else if (cible) {
            await handleFlexCommand(interaction, member, interaction.guild, cible);
        } else {
            await handleFlexCommand(interaction, member, interaction.guild, '');
        }
        return true;
    }

    return false;
}

// ==========================================
//   INTERACTIONS (BOUTONS, MENUS, MODALS, CONTEXT)
// ==========================================

async function handleTcgInteraction(interaction) {
    const parts = interaction.customId?.split(':') || [];
    const action = parts[0]==='tcg' ? parts[1] : null;
    const economic = economyActions315.has(action) || (action==='postbuy' && parts[2]==='use' && !['booster','fiveCardBooster'].includes(parts[3]));
    if (!economic) return handleTcgInteractionInner(interaction);
    const uid = interaction.user.id;
    if (boosterShutdown || economyBusy315.has(uid) || boostersEnCours.has(uid) ||
        (uid===EPSYS_ID && boostersEnCours.has(TCGX_SANDBOX_ID))) {
        await replySilent(interaction,{content:'Une opération RegaDex est déjà en cours. Réessaie après sa fin.',flags:64});
        return true;
    }
    economyBusy315.add(uid);
    const task = handleTcgInteractionInner(interaction);
    economyTasks315.add(task);
    try { return await task; }
    finally { economyBusy315.delete(uid); economyTasks315.delete(task); }
}

async function handleTcgInteractionInner(interaction) {
    // 1. Menu Contextuel Utilisateur (Clic droit -> Applications -> 🔄 Échanger (RegaDex))
    if (interaction.isUserContextMenuCommand?.() && interaction.commandName === '🔄 Échanger (RegaDex)') {
        if (interaction.guildId !== GUILD_ID) {
            await interaction.reply({ content: "Réservé au serveur Regaïa !", flags: 64 });
            return true;
        }
        if (!hasTcgRole(interaction.member)) {
            await interaction.reply({ content: `🔒 Tu dois posséder le rôle <@&${TCG_ROLE_ID}>.`, flags: 64 });
            return true;
        }
        if (!isAllowedTcgChannel(interaction.channel)) {
            await interaction.reply({ content: `🃏 Lance les échanges dans <#${TCG_CHANNEL_ID}> !`, flags: 64 });
            return true;
        }
        const targetMember = await interaction.guild.members.fetch(interaction.targetId).catch(() => null);
        await initiateTradePrompt(interaction, interaction.member, targetMember);
        return true;
    }

    const cid = interaction.customId;
    if (!cid || !cid.startsWith('tcg:')) return false;

    const parts = cid.split(':');
    const action = parts[1];
    if(action==='history315'){
        const uid=parts[2];
        if(interaction.guildId!==GUILD_ID||interaction.user.id!==uid||isSandboxId(uid)||!interaction.isButton()){await interaction.reply({content:'Historique réservé à son propriétaire.',flags:64});return true;}
        const payload=economicHistoryPayload315(uid,Number(parts[3]));
        if(interaction.message?.flags?.has(64))await interaction.update(payload);else await interaction.reply({...payload,flags:64});
        return true;
    }
    if (boosterShutdown && ['open','open5','setpick','focuspick','halfcdpick','bstep','secondchance','brecap'].includes(action)) {
        await replySilent(interaction,{content:'🔄 Cacabot redémarre. Réessaie après son retour.',flags:64});
        return true;
    }
    if(action==='wrappedsharepreview'){
        if(interaction.guildId!==GUILD_ID||interaction.user.id!==EPSYS_ID||parts[2]!==EPSYS_ID||!interaction.isButton()){await interaction.reply({content:'Accès réservé à Epsys.',flags:64});return true;}
        await interaction.reply({content:'✅ Bouton de partage fonctionnel en mode test : le vrai Wrapped sera publié dans le salon TCG. Aucun bilan fictif n’a été publié.',flags:64});
        return true;
    }
    if(action==='wrappedshare'){
        const uid=parts[2],month=parts[3];
        if(interaction.guildId!==GUILD_ID||interaction.user.id!==uid||isSandboxId(uid)||!interaction.isButton()||(!hasTcgRole(interaction.member)&&uid!==EPSYS_ID)){
            await interaction.reply({content:'Seul le propriétaire de ce Wrapped peut le partager.',flags:64});return true;
        }
        if(month!==P315.previousMonth()||!wrappedAvailable315()){
            await interaction.reply({content:'Ce Wrapped n’est plus disponible au partage.',flags:64});return true;
        }
        await interaction.deferReply({flags:64});
        await withMarketPanelQueue('wrapped-share:'+uid,async()=>{
            const u=getOrCreateTcgUser(uid),p=P315.ensure(u),receiptKey='wrapped-share:'+interaction.message.id;
            if(p.receipts?.[receiptKey]){await interaction.editReply({content:'Ton Wrapped a déjà été partagé depuis ce message.'});return;}
            try{
                const channel=interaction.client.channels.cache.get(TCG_CHANNEL_ID)||await interaction.client.channels.fetch(TCG_CHANNEL_ID).catch(()=>null);
                if(!channel?.isTextBased?.()||typeof channel.send!=='function')throw Error('Salon TCG inaccessible');
                // Reconstruire uniquement la dernière story avec les véritables données du propriétaire.
                const file=await wrappedCanvas315(interaction.member,u,WRAPPED_PAGES315.length-1,false);
                const embed=new EmbedBuilder().setColor(0xD4AF37).setImage('attachment://'+file.name)
                    .setFooter({text:'RegaDex Wrapped • '+interaction.member.displayName});
                const published=await sendSilent(channel,{content:'⭐ <@'+uid+'> partage son RegaDex Wrapped !',embeds:[embed],files:[file],allowedMentions:{parse:[]}});
                receipt315(u,receiptKey);tcgBridge.demanderSauvegarde();
                await interaction.editReply({content:'✅ Ton Wrapped a été partagé dans <#'+TCG_CHANNEL_ID+'> ! '+published.url,allowedMentions:{parse:[]}});
            }catch(error){
                console.warn('[TCG] Partage Wrapped :',error?.message||error);
                await interaction.editReply({content:'Impossible de partager ton Wrapped pour le moment. Réessaie.'});
            }
        });
        return true;
    }
    if(action==='wrappedpreview'){
        if(interaction.guildId!==GUILD_ID||interaction.user.id!==EPSYS_ID||parts[2]!==EPSYS_ID||!interaction.isButton()){await interaction.reply({content:'Accès réservé à Epsys.',flags:64});return true;}
        await interaction.deferUpdate();
        await withMarketPanelQueue(interaction.message?.id,async()=>interaction.editReply({attachments:[],...await tcgCanvasGalleryPayload(interaction.member,'wrapped',parts[3],parts[4]==='seen')}));
        return true;
    }
    if(action==='canvasgallery'){
        if(interaction.guildId!==GUILD_ID||interaction.user.id!==EPSYS_ID||parts[2]!==EPSYS_ID||!interaction.isStringSelectMenu()){
            await interaction.reply({content:'Accès réservé à Epsys.',flags:64});return true;
        }
        await interaction.deferUpdate();
        await withMarketPanelQueue(interaction.message?.id,async()=>interaction.editReply({attachments:[],...await tcgCanvasGalleryPayload(interaction.member,interaction.values[0])}));
        return true;
    }
    if (action === 'admin') return tcgAdminInteraction(interaction, parts);
    if(action==='adminlookup'){
        if(interaction.user.id!==EPSYS_ID||interaction.guildId!==GUILD_ID||!interaction.isStringSelectMenu()||parts[2]!==EPSYS_ID){await interaction.reply({content:'Accès interdit.',flags:64});return true;}
        const target=interaction.values[0];
        if(!Object.hasOwn(getStoreData().users,target)){await interaction.reply({content:'Compte introuvable.',flags:64});return true;}
        await interaction.deferUpdate();
        const member=await interaction.guild.members.fetch(target).catch(()=>null);
        getOrCreateTcgUser(target);
        const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
        const session={target,name:member?.displayName||target,avatar:member?.displayAvatarURL({size:64}),page:'home',expires:Date.now()+900000,set:null,fields:[]};
        tcgAdminSessions.set(id,session);
        await interaction.editReply(tcgAdminPanel(id,session));return true;
    }
    const client = interaction.client;
    if(action==='v315')return handle315Interaction(interaction,parts);

    if (action.startsWith('market') || action.startsWith('recycle') || action.startsWith('convert') || action === 'gemconvertyes') {
        if(interaction.guildId!==GUILD_ID||!hasTcgRole(interaction.member)&&interaction.user.id!==EPSYS_ID){await interaction.reply({content:'Ce menu est réservé aux collectionneur.euses.',flags:64});return true;}
        const ownerId = parts[2];
        if (ownerId && !canControlTcgOwner(interaction.user.id, ownerId)) {
            if ((action === 'market' || action === 'marketview') && interaction.isButton()) {
                await interaction.deferReply({ flags: MessageFlags.Ephemeral });
                const marketMessage = await interaction.editReply(await buildMarketPayload(interaction.user.id, 0, 'Toutes'));
                rememberMarketPrivateWriter(marketMessage, interaction);
                return true;
            }
            await interaction.reply({ content: 'Ce menu appartient à une autre personne.', flags: 64 });
            return true;
        }
        const marketUserId = isSandboxId(ownerId) ? ownerId : interaction.user.id;
        const updateMarketPanel = async (view, rarity) => {
            // Accuser réception avant le rendu du canvas : celui-ci peut dépasser le délai Discord.
            await interaction.deferUpdate();
            await withMarketPanelQueue(interaction.message?.id, async () => {
                const marketMessage = await interaction.editReply({ content: null, attachments: [], ...await buildMarketPayload(marketUserId, view, rarity) });
                rememberMarketPrivateWriter(marketMessage, interaction);
            });
        };
        if (action === 'marketdismiss' && interaction.isButton()) {
            if (!interaction.message?.flags?.has?.(MessageFlags.Ephemeral)) {
                await interaction.reply({ content: 'Ce bouton ferme uniquement un aperçu privé du marché.', flags: 64 }); return true;
            }
            await interaction.deferUpdate();
            await interaction.deleteReply();
            marketPreviewOrigins.delete(interaction.message.id);
            return true;
        }
        if (action === 'marketview' && interaction.isButton()) {
            // Les anciens aperçus privés encore ouverts doivent également se fermer.
            const oldTitle = interaction.message?.embeds?.[0]?.title || '';
            if (interaction.message?.flags?.has?.(MessageFlags.Ephemeral) && /^(💎 Acheter |📈 Évolution du prix · |✅ Achat effectué)/u.test(oldTitle)) {
                await interaction.deferUpdate(); await interaction.deleteReply();
                marketPreviewOrigins.delete(interaction.message.id); return true;
            }
            await updateMarketPanel(Number(parts[3]), parts[4] || 'Toutes'); return true;
        }
        // Compatibilité avec les anciens panneaux de marché encore affichés.
        if (action === 'market' && interaction.isButton()) {
            const oldSet = Number(parts[3]) === 1 ? 1 : 2;
            await updateMarketPanel(oldSet, parts[4] || 'Toutes'); return true;
        }
        if (action === 'marketpage' && interaction.isButton()) {
            const oldSet = Number(parts[3]) === 1 ? 1 : 2;
            await updateMarketPanel(oldSet, parts[4] || 'Toutes'); return true;
        }
        if (action === 'marketsetbutton' && interaction.isButton()) {
            await updateMarketPanel(Number(parts[3]) === 1 ? 1 : 2, parts[4] || 'Toutes'); return true;
        }
        if (action === 'marketcycle' && interaction.isButton()) {
            const current = Math.max(0, MARKET_RARITIES.indexOf(parts[4]));
            const next = MARKET_RARITIES[(current + 1) % MARKET_RARITIES.length];
            const oldSet = Number(parts[3]) === 1 ? 1 : 2;
            await updateMarketPanel(oldSet, next); return true;
        }
        if (action === 'marketset' && interaction.isStringSelectMenu()) {
            const nextView = Number(interaction.values[0]) === 1 ? 1 : 2;
            await updateMarketPanel(nextView, parts[3] || 'Toutes'); return true;
        }
        if (action === 'marketrarity' && interaction.isStringSelectMenu()) {
            await updateMarketPanel(Number(parts[3]), interaction.values[0]); return true;
        }
        if (action === 'marketcard' && interaction.isStringSelectMenu()) {
            const card = cardById.get(interaction.values[0]);
            if (!card || !isSetPublic(card.setNumber) || !isMarketListed(card)) { await interaction.reply({ content: 'Cette carte n’est pas vendue au marché.', flags: 64 }); return true; }
            const view = marketCardView(parts[3], card);
            await openMarketPurchasePreview(interaction, card, marketUserId, view, true); return true;
        }
        if ((action === 'markethistory' || action === 'marketpreview') && interaction.isButton()) {
            const card = cardById.get(parts[3]), view = marketCardView(parts[4], card);
            if (!card || !isSetPublic(card.setNumber) || !isMarketListed(card)) {
                await interaction.reply({ content: 'Cette offre n’est plus disponible. Rouvre le marché.', flags: 64 }); return true;
            }
            await interaction.deferUpdate();
            const payload = action === 'markethistory'
                ? await buildMarketHistoryPayload(card, marketUserId, view, parts[5])
                : await buildMarketPurchasePayload(card, marketUserId, view);
            await interaction.editReply({ content: null, attachments: [], ...payload }); return true;
        }
        if (action === 'marketquote' && interaction.isButton()) {
            const card = cardById.get(parts.slice(3).join(':'));
            if (!isMarketListed(card)) { await interaction.reply({ content: 'Cette carte n’est pas achetable.', flags: 64 }); return true; }
            const view = Number(card.setNumber) === 1 ? 1 : 2;
            await openMarketPurchasePreview(interaction, card, marketUserId, view); return true;
        }
        if (action === 'marketbuy' && interaction.isButton()) {
            const card = cardById.get(parts[3]);
            if (!isMarketListed(card)) { await interaction.reply({ content: 'Achat invalide.', flags: 64 }); return true; }
            if(isSandboxId(marketUserId)){await interaction.reply({content:'Le marché de test ne peut pas débiter le stock public.',flags:64});return true;}
            await interaction.deferUpdate();
            // Recompute stock, balance and price after acknowledging the click.
            const quote = quoteMarketCard(card); const u = getOrCreateTcgUser(marketUserId);
            if(!auditBalance315(marketUserId,u)||!Number.isSafeInteger(quote.price)||quote.price<=0||!Number.isSafeInteger(quote.entry.stock)||!Number.isSafeInteger((u.cards[card.id]||0)+1)){await interaction.followUp({content:'Solde, inventaire ou offre incohérente. Aucun achat effectué ; contacte Epsys.',flags:64});return true;}
            if(!fresh315(interaction.message.id)||Number(parts[5])!==quote.price){await interaction.followUp({content:'Cette offre a changé ou a expiré. Rouvre le marché.',flags:64});return true;}
            if (quote.entry.stock <= 0) { await interaction.followUp({ content: '⛔ Cette carte vient d’être épuisée.', flags: 64 }); return true; }
            if ((u.gems || 0) < quote.price) { await interaction.followUp({ content: `Il te manque **${quote.price - (u.gems || 0)} 💎**.`, flags: 64 }); return true; }
            if(!receipt315(u,'market:'+interaction.message.id)){await interaction.followUp({content:'Cet achat a déjà été validé.',flags:64});return true;}
            let marketNotes=[];
            u.gems -= quote.price; u.cards[card.id] = (u.cards[card.id] || 0) + 1; quote.entry.stock -= 1;
            auditEconomy315('market',marketUserId,{card:card.id,cost:quote.price,messageId:interaction.message.id});auditBalance315(marketUserId,u);
            if (!isSandboxId(marketUserId)) {
                P315.stat(u,'gemsSpent',quote.price); P315.stat(u,'marketBuys');
                wrappedRecordPurchase315(u,card,quote.price,quote.discounted);
                const acq=P315.acquire(u,[card],getCardByIdAny,'market');
                marketNotes=[...acq.notes,...progress315(marketUserId,u,[{type:'market_buy',amount:1},{type:'new_cards',amount:acq.newCount}]).notes];
                checkAndGrantCompletionMilestones(marketUserId,card.setNumber);
                void progressCommunityQuest(client,[{type:'market_buy',amount:1}],getOrEnsureCommunityQuest().type==='market_buy'?marketUserId:null).catch(console.error);
            }
            if (quote.entry.stock <= 0) quote.entry.soldOutUntil = marketRestockAt();
            tcgBridge.demanderSauvegarde?.();
            const alreadyFlex = u.favoriteCardId === card.id;
            const afterPurchase = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`tcg:marketdismiss:${marketUserId}`).setLabel('Retour au marché').setEmoji('🛍️').setStyle(ButtonStyle.Primary),
                new ButtonBuilder().setCustomId(`tcg:setflex:${card.id}:${marketUserId}:market`).setLabel(alreadyFlex ? 'Déjà en flex' : 'Mettre en flex').setEmoji('⭐').setStyle(alreadyFlex ? ButtonStyle.Success : ButtonStyle.Secondary).setDisabled(alreadyFlex),
                buildCloseButton(marketUserId)
            );
            const marketRefresh = refreshMarketOrigin(interaction, marketUserId);
            await finishEconomicUpdate315(interaction,marketUserId,{ attachments: [], embeds: [new EmbedBuilder().setColor(0x2ecc71).setTitle('✅ Achat effectué').setDescription(`Tu as acheté **${card.name}** pour **${quote.price} 💎**.\nSolde : **${u.gems} 💎** · Stock restant : **${Math.max(0, quote.entry.stock)}/${MARKET_STOCK_LIMIT}**`+(marketNotes.length?'\n\n'+marketNotes.join('\n'):''))], components: [afterPurchase], files: [] });
            await marketRefresh;
            return true;
        }
        if (action === 'recyclehub' && interaction.isButton()) { await interaction.deferUpdate(); await interaction.editReply({content:null,...buildRecycleHub(marketUserId),attachments:[]}); return true; }
        if (action === 'convertstart' && interaction.isButton()) {
            const originCard = parts[3] && cardById.get(parts[3]);
            const origin = originCard && isSetPublic(originCard.setNumber) ? ':' + originCard.id + ':' + marketCardView(parts[4], originCard) : '';
            const modal = new ModalBuilder().setCustomId(`tcg:convertmodal:${marketUserId}${origin}`).setTitle('Convertir des points en gemmes');
            modal.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('points').setLabel('Nombre de points (multiple de 5)').setPlaceholder('Ex. 100').setRequired(true).setStyle(TextInputStyle.Short)));
            await interaction.showModal(modal); return true;
        }
        // Les anciens boutons et formulaires restent bloqués côté serveur.
        if (['convertgemstart','convertgemmodal','gemconvertyes'].includes(action)) {
            await interaction.reply({ content: '❌ La conversion de gemmes en points RegaDex a été supprimée. Tes gemmes restent disponibles pour les achats au marché.', flags: 64 });
            return true;
        }
        if (action === 'convertmodal' && interaction.isModalSubmit()) {
            const points = Number(interaction.fields.getTextInputValue('points'));
            const u = getOrCreateTcgUser(marketUserId);
            if (!Number.isInteger(points) || points <= 0 || points % 5 || points > u.points) { await interaction.reply({ content: `Entre un multiple positif de 5 ne dépassant pas ton solde de **${u.points} pts**.`, flags: 64 }); return true; }
            const gems = points / 5;
            const originCard = parts[3] && cardById.get(parts[3]);
            const origin = originCard && isSetPublic(originCard.setNumber) ? ':' + originCard.id + ':' + marketCardView(parts[4], originCard) : '';
            const canReturn = origin && isMarketListed(originCard);
            const returnId = canReturn ? `tcg:marketpreview:${marketUserId}${origin}` : `tcg:recyclehub:${marketUserId}`;
            const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`tcg:convertyes:${marketUserId}:${points}:${interaction.id}${origin}`).setLabel('Oui, convertir').setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId(returnId).setLabel(canReturn ? 'Non, retour à la carte' : 'Non, revenir au menu').setStyle(ButtonStyle.Secondary));
            const confirmation = new EmbedBuilder().setColor(0x55aaff).setTitle('💱 Confirmation de conversion').setDescription(`**${points} points RegaDex → ${gems} 💎**\n\nEs-tu sûr.e de procéder à cette conversion ?\n-# Cette conversion est irréversible.`);
            if (interaction.isFromMessage?.()) {
                await interaction.update({content:null,embeds:[confirmation],components:[row],attachments:[]});
            } else {
                await interaction.reply({embeds:[confirmation],components:[row]});
            }
            return true;
        }
        if (action === 'convertyes' && interaction.isButton()) {
            const points = Number(parts[3]); const u = getOrCreateTcgUser(marketUserId);
            if(!auditBalance315(marketUserId,u)||!Number.isSafeInteger((u.gems||0)+points/5)){await interaction.reply({content:'Solde incohérent. Aucune conversion effectuée ; contacte Epsys.',flags:64});return true;}
            if (!Number.isInteger(points) || points <= 0 || points % 5 || points > u.points) { await interaction.reply({ content: 'Solde modifié ou conversion invalide. Rouvre le menu.', flags: 64 }); return true; }
            if(!fresh315(parts[4])||!receipt315(u,'convert:'+parts[4])){await interaction.reply({content:'Cette conversion a expiré ou a déjà été validée.',flags:64});return true;}
            u.points -= points; u.gems = (u.gems || 0) + points / 5; P315.spend(u,points); P315.stat(u,'gemsGained',points/5); auditEconomy315('convert',marketUserId,{points,gems:points/5});auditBalance315(marketUserId,u);tcgBridge.demanderSauvegarde?.();
            const result = new EmbedBuilder().setColor(0x2ecc71).setTitle('✅ Conversion effectuée').setDescription(`**${points} pts → ${points / 5} 💎**\n\n🪙 **Points restants :** \`${u.points}\`\n💎 **Gemmes disponibles :** \`${u.gems}\``);
            const originCard = parts[5] && cardById.get(parts[5]);
            const originView = originCard ? marketCardView(parts[6], originCard) : 0;
            const canReturn = originCard && isSetPublic(originCard.setNumber) && isMarketListed(originCard);
            const navigation = new ActionRowBuilder().addComponents(
                ...(canReturn ? [new ButtonBuilder().setCustomId(`tcg:marketpreview:${marketUserId}:${originCard.id}:${originView}`).setLabel('Retour à la carte').setEmoji('↩️').setStyle(ButtonStyle.Primary)] : []),
                new ButtonBuilder().setCustomId(`tcg:recyclehub:${marketUserId}`).setLabel('Recycler / convertir').setEmoji('♻️').setStyle(canReturn ? ButtonStyle.Secondary : ButtonStyle.Primary),
                new ButtonBuilder().setCustomId(originCard && interaction.message?.flags?.has?.(MessageFlags.Ephemeral) ? `tcg:marketdismiss:${marketUserId}` : `tcg:marketview:${marketUserId}:${originView}:Toutes`).setLabel('Retour au marché').setEmoji('🛍️').setStyle(ButtonStyle.Secondary),
                buildCloseButton(marketUserId)
            );
            const marketRefresh = originCard ? refreshMarketOrigin(interaction, marketUserId) : null;
            await finishEconomicUpdate315(interaction,marketUserId,{content:null,embeds:[result],components:[navigation],attachments:[]});
            if (marketRefresh) await marketRefresh;
            return true;
        }
        if (['recyclesettings','recyclesetting','recyclewish','recycleflex','recyclereset','recycletariffs'].includes(action)) {
            if(action==='recyclesetting'?!interaction.isStringSelectMenu():!interaction.isButton())return false;
            await interaction.deferUpdate();
            await withMarketPanelQueue('recycle:'+marketUserId,async()=>{
                const u=getOrCreateTcgUser(marketUserId),prefs=recycleSettings315(u);
                let changed=false;
                if(action==='recyclesetting'){
                    const key=parts[3],values=interaction.values||[],v=values[0];
                    if(key==='set'&&['all','1','2'].includes(v)&&(v==='all'||isSetAccessible(v,isSandboxId(marketUserId)))){prefs.set=v;changed=true;}
                    if(key==='rarities'&&values.every(x=>RECYCLE_RARITIES315.includes(x))){prefs.protectedRarities=RECYCLE_RARITIES315.filter(x=>values.includes(x));changed=true;}
                    if(key==='keep'&&['1','2','3','4'].includes(v)){prefs.keep=Number(v);changed=true;}
                    if(key==='variant'&&['all','normal','holo'].includes(v)){prefs.variant=v;changed=true;}
                }else if(action==='recyclewish'){prefs.wishlist=!prefs.wishlist;changed=true;}
                else if(action==='recycleflex'){prefs.flex=!prefs.flex;changed=true;}
                else if(action==='recyclereset'){Object.assign(prefs,recycleSettings315({}));changed=true;}
                if(changed){P315.ensure(u).recycleSettings=prefs;if(!isSandboxId(marketUserId))tcgBridge.demanderSauvegarde?.();}
                await interaction.editReply({attachments:[],...(action==='recycletariffs'?buildRecycleTariffs315(marketUserId):buildRecycleSettings315(marketUserId,u))});
            });return true;
        }
        // Les anciens menus ne peuvent plus contourner les protections : ils rouvrent le centre.
        if (['recyclerarity','recycleconfirm','recycleallconfirm'].includes(action)) {
            await interaction.deferUpdate();
            await interaction.editReply({attachments:[],...buildRecycleHub(marketUserId)});
            return true;
        }
        if(action==='recycleallask'&&interaction.isButton()){
            await interaction.deferUpdate();
            const u=getOrCreateTcgUser(marketUserId),plan=recyclePlan315(marketUserId,u);
            if(!plan.copies){await interaction.editReply({attachments:[],...buildRecycleHub(marketUserId)});await interaction.followUp({content:'Aucun doublon recyclable avec tes paramètres.',flags:64});return true;}
            await interaction.editReply({attachments:[],...buildRecycleConfirmation315(marketUserId,u,plan,interaction.id)});
            return true;
        }
        if(['recycledetails','recyclesummary','recycleapply'].includes(action)&&interaction.isButton()){
            await interaction.deferUpdate();
            await withMarketPanelQueue('recycle:'+marketUserId,async()=>{
                const u=getOrCreateTcgUser(marketUserId),plan=recyclePlan315(marketUserId,u),nonce=parts[3],hash=parts[4];
                if(!fresh315(nonce)||hash!==plan.hash||!plan.copies||P315.ensure(u).receipts?.['recycle-plan:'+nonce]){
                    await interaction.editReply({attachments:[],...buildRecycleHub(marketUserId)});
                    await interaction.followUp({content:'Tes cartes ou tes paramètres ont changé, ou la confirmation a expiré. Vérifie le nouvel aperçu.',flags:64});return;
                }
                if(action!=='recycleapply'){
                    await interaction.editReply({attachments:[],...buildRecycleConfirmation315(marketUserId,u,plan,nonce,action==='recycledetails'?parts[5]:null)});return;
                }
                if(!auditBalance315(marketUserId,u)||!Number.isSafeInteger((u.gems||0)+plan.payout)||plan.rows.some(row=>!Number.isSafeInteger(row.count)||row.count<=0||row.count>(u.cards[row.id]||0))){await interaction.followUp({content:'Inventaire incohérent. Aucun recyclage effectué ; contacte Epsys.',flags:64});return;}
                if(!receipt315(u,'recycle-plan:'+nonce))return;
                // Mutation synchrone après vérification du plan exact : aucun await entre calcul et débit.
                for(const row of plan.rows)u.cards[row.id]-=row.count;
                u.gems=(Number(u.gems)||0)+plan.payout;
                auditEconomy315('recycle',marketUserId,{cards:plan.rows.map(r=>[r.id,r.count]),gems:plan.payout});auditBalance315(marketUserId,u);
                if(!isSandboxId(marketUserId)){
                    P315.stat(u,'gemsGained',plan.payout);P315.stat(u,'recycled',plan.copies);
                    progress315(marketUserId,u,[{type:'recycle',amount:plan.copies}]);
                    void progressCommunityQuest(client,[{type:'recycle',amount:plan.copies}],getOrEnsureCommunityQuest().type==='recycle'?marketUserId:null).catch(console.error);
                    tcgBridge.demanderSauvegarde?.();
                }
                const payload=buildRecycleHub(marketUserId);
                payload.embeds[0].setDescription('✅ **'+plan.copies+' doublon(s) recyclé(s) • +'+plan.payout+' 💎**');
                await finishEconomicUpdate315(interaction,marketUserId,{attachments:[],...payload});
            });return true;
        }
        return false;
    }

    // Les actions personnelles depuis le hub d'un autre membre s'ouvrent
    // dans un panneau éphémère propre au membre qui clique.
    if (interaction.isButton() && parts[0] === 'tcg') {
        const personalOwnerByAction = {
            open: parts[2],
            open5: parts[2],
            profile: parts[2],
            guide: parts[2],
            notif: parts[3],
            store: parts[3],
            claim: parts[3],
            top: parts[3]
        };
        const hubOwnerId = personalOwnerByAction[action];
        if (hubOwnerId && hubOwnerId !== interaction.user.id &&
            !canControlTcgOwner(interaction.user.id, hubOwnerId)) {
            const viewerId = interaction.user.id;
            const viewerMember = interaction.member;
            const viewerProxy = buildTcgMemberProxy(viewerMember, viewerId);

            if (action === 'open' || action === 'open5') {
                if (!hasTcgRole(viewerMember) && viewerId !== EPSYS_ID) {
                    await interaction.reply({content:'Ce menu est réservé aux collectionneur.euses.',flags:64});return true;
                }
                await showSetSelectionPublic(interaction, viewerProxy, action === 'open5' ? 'five' : 'normal', true);
                return true;
            }

            const viewerData = getOrCreateTcgUser(viewerId);
            let payload;

            if (action === 'profile') {
                payload = buildProfilePayload(viewerProxy, viewerData, false, false);
            } else if (action === 'guide') {
                payload = buildGuidePayload(viewerId, false);
            } else if (action === 'notif') {
                payload = buildNotifMenuPayload(viewerProxy, viewerData, false, null, true);
            } else if (action === 'store') {
                payload = buildStorePayload(viewerProxy, viewerData, false);
            } else if (action === 'claim') {
                payload = buildClaimPayload(viewerProxy, viewerData, false);
            } else if (action === 'top') {
                payload = {
                    embeds: [buildTopEmbed(interaction.guild, 'total')],
                    components: buildTopComponents(viewerId, 'total', false)
                };
            }

            if (payload) {
                await interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
                return true;
            }
        }
    }

    if (action === 'binder' && parts[2] === 'open' && interaction.isButton()) {
        const ownerId = parts[3];
        if (ownerId !== interaction.user.id && !canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.deferReply({ flags: MessageFlags.Ephemeral });
            const viewerMember = buildTcgMemberProxy(interaction.member, interaction.user.id);
            const payload = await buildBinderReplyPayload(viewerMember, interaction.user.id, { fromHub: false });
            await interaction.editReply(payload);
            return true;
        }
    }

    if (interaction.message?.id && panelAutoDeleteTimers.has(interaction.message.id) && action !== 'close') {
        schedulePanelAutoDelete(interaction.message);
    }

    // ----- FERMER UN MENU (+ MESSAGE DE COMMANDE SI RÉPONSE) -----
    if (action === 'close' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Seul l'auteur de ce menu peut le fermer !", flags: 64 });
            return true;
        }
        cancelPanelAutoDelete(interaction.message?.id);
        return closePersonalMenu(interaction,{ownerId});
    }

    // ----- RETOUR ACCUEIL HUB -----
    if (action === 'hub' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const msg = interaction.message;
        const isBoosterRecap = Boolean(
            msg?.id && (
                boosterSessions.has(msg.id) ||
                msg.embeds?.some(e =>
                    (typeof e?.title === 'string' && e.title.startsWith('📊 Récapitulatif du Booster')) ||
                    (typeof e?.title === 'string' && e.title.includes('RÉCAPITULATIF') && e.title.includes('GOD PACK'))
                )
            )
        );
        const u = getOrCreateTcgUser(ownerId);
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);

        if (isBoosterRecap) {
            const updatedRows = (msg.components || []).map(row => {
                const newRow = new ActionRowBuilder();
                for (const comp of row.components) {
                    const json = comp.toJSON();
                    if (json.custom_id && json.custom_id.startsWith('tcg:hub:')) {
                        json.disabled = true;
                    }
                    newRow.addComponents(ButtonBuilder.from(json));
                }
                return newRow;
            });
            await interaction.update({ components: updatedRows }).catch(() => {});
            const sentHub = interaction.channel
                ? await sendSilent(interaction.channel, buildHubPayload(actorMember, u)).catch(() => null)
                : null;
            if (sentHub) schedulePanelAutoDelete(sentHub);
            return true;
        }

        await interaction.deferUpdate();
        await interaction.editReply({
            content: null,
            ...buildHubPayload(actorMember, u),
            attachments: []
        });
        return true;
    }

    // ----- AIDE COMMANDES -----
    if (action === 'help' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        await interaction.update({ content: null, files: [], attachments: [], ...buildHelpPayload(ownerId) });
        return true;
    }

    // ----- PROFIL REGADEX & STATS -----
    if (action === 'profile' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';
        const showRarities = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const u = getOrCreateTcgUser(ownerId);
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await interaction.update({
            content: null,
            files: [],
            attachments: [],
            ...buildProfilePayload(actorMember, u, fromHub, showRarities)
        });
        return true;
    }

    // ----- DÉFINIR FLEX DEPUIS LE HUB -----
    if (action === 'hubflex' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await sendFlexPicker(interaction, actorMember, 0);
        return true;
    }

    // ----- GUIDE INTERACTIF -----
    if (action === 'guide' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        await interaction.update({
            content: null,
            files: [],
            attachments: [],
            ...buildGuidePayload(ownerId, fromHub, 'home')
        });

        return true;
    }

    // ----- CHOIX DU CHAPITRE -----
    if (action === 'guidechapter' && interaction.isStringSelectMenu()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        const chapter = interaction.values[0];

        await interaction.update({
            content: null,
            files: [],
            attachments: [],
            ...buildGuidePayload(ownerId, fromHub, chapter)
        });

        return true;
    }

    // ----- RETOUR À L'ACCUEIL DU GUIDE -----
    if (action === 'guidehome' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        await interaction.update({
            content: null,
            files: [],
            attachments: [],
            ...buildGuidePayload(ownerId, fromHub, 'home')
        });

        return true;
    }

    // ----- CRÉDITS -----
    if (action === 'credits' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const payload = buildCreditsPayload(ownerId, fromHub,parts[4]==='guide'?'guide':'more');
        await interaction.update({ content: null, files: [], attachments: [], ...payload });
        return true;
    }

    // ----- CHOIX DU SET AVANT L'OUVERTURE -----
    if (action === 'setpick' && interaction.isButton()) {
        const ownerId = parts[2];
        const setNumber = Number(parts[3]);
        const boosterType = parts[4] === 'five' ? 'five' : 'normal';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const includePrivate = isSandboxId(ownerId) && interaction.user.id === EPSYS_ID;
        if (!isSetAccessible(setNumber, includePrivate)) {
            await interaction.reply({ content: '❌ Ce set est réservé aux tests `!tcgx`.', flags: 64 });
            return true;
        }
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        const publicFlow = Boolean(interaction.message?.id && !interaction.message.flags?.has?.(MessageFlags.Ephemeral));
        await showFocusChoice(interaction, actorMember, false, boosterType, setNumber, publicFlow);
        return true;
    }

    // ----- OUVERTURE DE BOOSTER -----
    if (action === 'open' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        if (isSandboxId(ownerId) || getPublicSets().length > 1 || parts.includes('another')) {
            await showSetSelectionPublic(interaction, actorMember, 'normal');
        } else {
            const publicFlow = !fromHub && interaction.message?.embeds?.[0]?.title === `🃏 Booster ${SET1_NAME} — RegaDex` && !interaction.message.flags?.has?.(MessageFlags.Ephemeral);
            await showFocusChoice(interaction, actorMember, fromHub, 'normal', DEFAULT_SET_NUMBER, publicFlow);
        }

        return true;
    }

    // ----- OUVERTURE BOOSTER 5 CARTES -----
    if (action === 'open5' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        if (isSandboxId(ownerId) || getPublicSets().length > 1) {
            await showSetSelectionPublic(interaction, actorMember, 'five');
        } else {
            const publicFlow = !fromHub && interaction.message?.embeds?.[0]?.title === `🃏 Booster ${SET1_NAME} — RegaDex` && !interaction.message.flags?.has?.(MessageFlags.Ephemeral);
            await showFocusChoice(interaction, actorMember, fromHub, 'five', DEFAULT_SET_NUMBER, publicFlow);
        }

        return true;
    }

    // ----- CONFIRMATION DU CHOIX FOCUS -----
    if (action === 'focuspick' && interaction.isButton()) {
        const choice = parts[2];
        const ownerId = parts[3];
        const token = parts[4];

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: "Ce menu Focus ne t'appartient pas !",
                flags: 64
            });
            return true;
        }

        const pending = pendingFocusChoices.get(ownerId);

        if (!pending || pending.token !== token) {
            await interaction.reply({
                content: "❌ Ce choix Focus n'est plus valide. Relance une ouverture.",
                flags: 64
            });
            return true;
        }

        if (Date.now() >= pending.expiresAt) {
            pendingFocusChoices.delete(ownerId);

            await interaction.update({
                content: "⏳ Choix Focus expiré. Aucun booster ni aucune charge n'a été consommé.",
                embeds: [],
                components: [],
                attachments: []
            });

            return true;
        }

        const categoryByChoice = {
            items: 'Items',
            personnages: 'Personnages',
            references: 'Références',
            normal: null
        };

        if (!Object.prototype.hasOwnProperty.call(categoryByChoice, choice)) {
            await interaction.reply({
                content: "❌ Choix Focus invalide.",
                flags: 64
            });
            return true;
        }

        if (
            boostersEnCours.has(ownerId) ||
            focusConfirmationsEnCours.has(ownerId)
        ) {
            await interaction.reply({
                content: "⏳ Une ouverture est déjà en cours.",
                flags: 64
            });
            return true;
        }

        const focusCategory = categoryByChoice[choice];
        const u = getOrCreateTcgUser(ownerId);

        if (focusCategory && (u.inventory?.focus || 0) <= 0) {
            pendingFocusChoices.delete(ownerId);

            await interaction.update({
                content: "❌ Tu n'as plus de charges Focus. Aucun booster n'a été consommé.",
                embeds: [],
                components: [],
                attachments: []
            });

            return true;
        }

        // Réserver immédiatement cette confirmation.
        // Aucun await entre la vérification et la réservation.
        focusConfirmationsEnCours.add(ownerId);
        pendingFocusChoices.delete(ownerId);

        try {
            const actorMember = buildTcgMemberProxy(
                interaction.member,
                ownerId
            );

            await showHalfCooldownChoice(
                interaction,
                actorMember,
                client,
                pending.fromHub,
                pending.boosterType,
                focusCategory,
                pending.setNumber || DEFAULT_SET_NUMBER,
                pending.publicFlow || false
            );
        } finally {
            focusConfirmationsEnCours.delete(ownerId);
        }

        return true;
    }

    // ----- CONFIRMATION DU DEMI-COOLDOWN -----
    if (action === 'halfcdpick' && interaction.isButton()) {
        const choice = parts[2];
        const ownerId = parts[3];
        const token = parts[4];

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: "Ce menu demi-cooldown ne t'appartient pas !",
                flags: 64
            });
            return true;
        }

        if (!['activate', 'keep'].includes(choice)) {
            await interaction.reply({
                content: '❌ Choix demi-cooldown invalide.',
                flags: 64
            });
            return true;
        }

        const pending = pendingHalfCooldownChoices.get(ownerId);

        if (!pending || pending.token !== token) {
            await interaction.reply({
                content: "❌ Ce choix n'est plus valide. Relance une ouverture.",
                flags: 64
            });
            return true;
        }

        if (Date.now() >= pending.expiresAt) {
            pendingHalfCooldownChoices.delete(ownerId);

            await interaction.update({
                content: "⏳ Choix expiré. Aucun booster ni aucun bonus n'a été consommé.",
                embeds: [],
                components: [],
                attachments: []
            });

            return true;
        }

        if (
            boostersEnCours.has(ownerId) ||
            focusConfirmationsEnCours.has(ownerId)
        ) {
            await interaction.reply({
                content: '⏳ Une ouverture est déjà en cours.',
                flags: 64
            });
            return true;
        }

        const u = getOrCreateTcgUser(ownerId);

        if (
            choice === 'activate' &&
            !canOfferHalfCooldown(u, pending.boosterType)
        ) {
            pendingHalfCooldownChoices.delete(ownerId);

            await interaction.update({
                content:
                    "⚠️ Ce demi-cooldown ne peut plus être utilisé actuellement.\n" +
                    "Aucun booster ni aucun bonus n'a été consommé. Relance une ouverture.",
                embeds: [],
                components: [],
                attachments: []
            });

            return true;
        }

        // Réserver le choix avant tout await pour éviter les doubles clics.
        focusConfirmationsEnCours.add(ownerId);
        pendingHalfCooldownChoices.delete(ownerId);

        try {
            const actorMember = buildTcgMemberProxy(
                interaction.member,
                ownerId
            );

            await startBoosterOpening(
                interaction,
                actorMember,
                client,
                pending.fromHub,
                pending.boosterType,
                pending.focusCategory,
                choice === 'activate',
                pending.setNumber || DEFAULT_SET_NUMBER,
                pending.publicFlow || false
            );
        } finally {
            focusConfirmationsEnCours.delete(ownerId);
        }

        return true;
    }

    // ----- NAVIGATION DANS LE BOOSTER -----
    if (action === 'bstep' && interaction.isButton()) {
        const dir = parts[2];
        const ownerId = parts[3];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Ce booster ne t'appartient pas !", flags: 64 });
            return true;
        }
        const session = boosterSessions.get(interaction.message.id);
        if (!session) {
            await interaction.reply({ content: "⏳ Session d'ouverture expirée.", flags: 64 });
            return true;
        }
        if (dir === 'skip') {
            if (session.skipUsed) {
                await interaction.reply({ content: "⏭️ Le bouton Skip n'est utilisable qu'une seule fois par ouverture !", flags: 64 });
                return true;
            }
            if (session.gifTimeout) {
                clearTimeout(session.gifTimeout);
                session.gifTimeout = null;
            }
            clearCard3AutoRecapTimer(session);
            // La navigation d'une ancienne session ne possède pas le verrou
            // d'ouverture : une nouvelle ouverture peut déjà être en cours.
            session.skipUsed = true;
            session.hasReachedRecap = true;
            session.step = session.cards.length;
        } else if (dir === 'next') {
            session.step = Math.min(session.cards.length - 1, session.step + 1);
        } else if (dir === 'prev') {
            clearCard3AutoRecapTimer(session);
            session.step = Math.max(0, session.step - 1);
        } else if (dir === 'back3') {
            session.step = session.cards.length - 1;
        } else if (dir === 'recap') {
            clearCard3AutoRecapTimer(session);
            session.hasReachedRecap = true;
            session.step = session.cards.length;
        }

        await interaction.deferUpdate();
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        const stepPayload = await buildBoosterStepPayload(actorMember, session);
        await interaction.editReply({ content: null, ...stepPayload, attachments: [] });

        if (session.step < session.cards.length) {
            scheduleBoosterInspectTimeout(actorMember, session);
        }
        if (session.step === session.cards.length - 1 && !session.hasReachedRecap) {
            scheduleCard3AutoRecap(actorMember, session, client);
        } else if (session.hasReachedRecap) {
            await triggerSessionPantheonIfNeeded(client, actorMember, session).catch(() => {});
        }
        return true;
    }

    // ----- SECONDE CHANCE : RELANCER UNE COMMUNE DU RÉCAP -----
    if (action === 'secondchance' && interaction.isButton()) {
        const cardIndex = Number(parts[2]);
        const ownerId = parts[3];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: 'Ce booster ne t’appartient pas !', flags: 64 });
            return true;
        }
        const session = boosterSessions.get(interaction.message.id);
        if (!session || session.userId !== ownerId || !session.hasReachedRecap || !session.secondChanceAvailable || session.secondChanceUsed ||
            !Number.isInteger(cardIndex) || cardIndex < 0 || cardIndex >= session.cards.length ||
            session.cards[cardIndex]?.rarity !== 'Commune') {
            await interaction.reply({ content: '⏳ Cette relance n’est plus disponible.', flags: 64 });
            return true;
        }
        // Verrou immédiat contre les doubles clics.
        session.secondChanceUsed = true;

        try {
            await interaction.deferUpdate();
        } catch (err) {
            // Aucune carte n'a encore été modifiée :
            // autoriser une nouvelle tentative.
            session.secondChanceUsed = false;

            console.error(
                `[RegaDex] Impossible d'acquitter Seconde Chance pour ${ownerId} :`,
                err
            );

            return true;
        }

        const u = getOrCreateTcgUser(ownerId);
        const oldCard = session.cards[cardIndex];

        // Une carte déjà échangée ou retirée de la collection
        // ne peut plus être remplacée par Seconde Chance.
        if (
            !oldCard ||
            !Number.isSafeInteger(u.cards?.[oldCard.id]) ||
            u.cards[oldCard.id] <= 0
        ) {
            session.secondChanceUsed = false;

            await interaction.followUp({
                content:
                    '❌ Impossible de relancer cette carte : ' +
                    'tu ne possèdes plus cet exemplaire dans ta collection.',
                flags: 64
            });

            return true;
        }

        // Une Seconde Chance doit réellement changer la carte.
        // Exclure l'ancienne carte et les autres cartes
        // déjà présentes dans ce booster.
        const pool = getSetCatalog(
            oldCard.setNumber || DEFAULT_SET_NUMBER, isSandboxId(ownerId)
        ).filter(c =>
            c.id !== oldCard.id &&
            !session.cards.some(
                (other, i) =>
                    i !== cardIndex &&
                    other.id === c.id
            )
        );

        const raritySums = getRarityBaseWeightSums(oldCard.setNumber || DEFAULT_SET_NUMBER, isSandboxId(ownerId));

        const newCard = pickWeightedCard(
            pool,
            raritySums,
            ownerId,
            interaction.member
        );
        const validNewCard =
            newCard &&
            newCard.id !== oldCard.id &&
            (newCard.setNumber || DEFAULT_SET_NUMBER) ===
                (oldCard.setNumber || DEFAULT_SET_NUMBER) &&
            !session.cards.some(
                (other, i) =>
                    i !== cardIndex &&
                    other.id === newCard.id
            );

        if (!validNewCard) {
            session.secondChanceUsed = false;

            await interaction.followUp({
                content:
                    '❌ Aucun tirage valide disponible pour cette relance. ' +
                    'Réessaie.',
                flags: 64
            });

            return true;
        }

        // Retirer l'ancienne carte, puis recalculer le statut du nouvel exemplaire.
        const oldWasDuplicate = !session.isNewFlags[cardIndex];
        u.cards[oldCard.id] = Math.max(0, (u.cards[oldCard.id] || 0) - 1);
        if (u.cards[oldCard.id] === 0) delete u.cards[oldCard.id];
        const newWasDuplicate = (u.cards[newCard.id] || 0) > 0;
        u.cards[newCard.id] = (u.cards[newCard.id] || 0) + 1;
        // Récupérer les gains d'un ancien récap avant de remplacer sa carte.
        session.personalDiscoveries315=getRecapDiscoveries315(session);
        session.cards[cardIndex] = newCard;
        session.isNewFlags[cardIndex] = !newWasDuplicate;
        auditEconomy315('secondchance',ownerId,{from:oldCard.id,to:newCard.id,messageId:interaction.message.id});
        if (!isSandboxId(ownerId)) {
            wrappedRecordDraws315(u,[newCard],{reroll:true});
            const acq=P315.acquire(u,[newCard],getCardByIdAny,'booster');
            const quests=progress315(ownerId,u,[{type:'new_cards',amount:acq.newCount},{type:'pull_holo',amount:Number(newCard.isHolo)||0},...cardQuestEvents315(newCard)]);
            session.ptsEarned+=acq.points+quests.points;
            session.personalDiscoveries315.push(...acq.discoveries);
            session.progress315Notes=[...(session.progress315Notes||[]),...acq.notes,...quests.notes];
            session.completed315=[...new Set([...(session.completed315||[]),...acq.completed])];
            if(newWasDuplicate)void notifyWishlistDuplicates315(client,ownerId,[newCard],interaction.member?.displayName||interaction.user.username).catch(console.error);
            const rerollEvents=[...cardQuestEvents315(newCard),{type:'pull_holo',amount:Number(Boolean(newCard.isHolo))}];
            void progressCommunityQuest(client,rerollEvents,rerollEvents.some(e=>e.amount>0&&e.type===getOrEnsureCommunityQuest().type)?ownerId:null).catch(console.error);
        }
        const duplicateDelta = Number(newWasDuplicate) - Number(oldWasDuplicate);
        u.stats.duplicatesObtained = Math.max(
            0,
            (u.stats.duplicatesObtained || 0) + duplicateDelta
        );

        // Recalculer la pity de cette session sans modifier
        // celle d'un booster ouvert ultérieurement.
        const allCommunesAfterSecondChance =
            session.cards.length > 0 &&
            session.cards.every(c => c.rarity === 'Commune');

        const rarePresentAfterSecondChance =
            session.cards.some(c => c.rarity === 'Rare');

        const pityForThisSession =
            allCommunesAfterSecondChance ||
            (
                Boolean(session.triggeredNextPity) &&
                !rarePresentAfterSecondChance
            );

        // La pity globale ne peut être recalculée que si
        // aucune ouverture plus récente n'a eu lieu.
        if (
            Number.isSafeInteger(session.boosterSequence) &&
            session.boosterSequence === u.stats.boostersOpened
        ) {
            u.pityRare = pityForThisSession;
        }

        session.triggeredNextPity = pityForThisSession;
        session.secondChanceAvailable = false;
        session.recapBuffer = null;
        session.recapTheme = null;

        const milestone = checkAndGrantCompletionMilestones(ownerId, oldCard.setNumber || DEFAULT_SET_NUMBER);
        if (milestone?.unlocked?.length) {
            session.unlockedMilestones.push(...milestone.unlocked);
            session.milestoneBonusPts += milestone.totalBonusPts || 0;
        }
        if (!isSandboxId(ownerId)) {
            // Mettre à jour l'historique avant tout appel réseau.
            const entry = getStoreData().recentOpenings?.find(
                o => o.messageId === interaction.message.id
            );

            if (entry?.cards?.[cardIndex]) {
                entry.cards[cardIndex] = {
                    id: newCard.id,
                    name: newCard.name,
                    rarity: newCard.rarity,
                    isHolo: Boolean(newCard.isHolo),
                    isNew: !newWasDuplicate,
                    duplicatePoints: 0
                };

                entry.pointsEarned = session.ptsEarned;

                entry.duplicatesObtained = session.isNewFlags.filter(
                    isNew => !isNew
                ).length;

                entry.pityUsed = Boolean(session.pityUsed);
            }

            persistBoosterSession(session);
            // La nouvelle carte, les points et la pity
            // sont déjà modifiés : sauvegarder immédiatement.
            tcgBridge.demanderSauvegarde();

            // Le Battle Pass ne doit pas bloquer la relance.
            if (duplicateDelta > 0) {
                try {
                    Promise.resolve(
                        tcgBridge.trackBattlePassProgress(
                            ownerId,
                            'tcg_doublon',
                            duplicateDelta
                        )
                    ).catch(err => {
                        console.error(
                            '[RegaDex] Erreur Battle Pass Seconde Chance :',
                            err
                        );
                    });
                } catch (err) {
                    console.error(
                        '[RegaDex] Impossible de lancer le Battle Pass Seconde Chance :',
                        err
                    );
                }
            }

            // Même principe pour la quête communautaire.
            const questType = {
                Rare: 'pull_rare',
                'Épique': 'pull_epic',
                'Légendaire': 'pull_legendary',
                'Full Art': 'pull_fullart'
            }[newCard.rarity];

            if (questType) {
                try {
                    void Promise.resolve(
                        progressCommunityQuest(
                            client,
                            [{ type: questType, amount: 1 }],
                            ownerId
                        )
                    ).catch(err => {
                        console.error(
                            '[RegaDex] Erreur quête Seconde Chance :',
                            err
                        );
                    });
                } catch (err) {
                    console.error(
                        '[RegaDex] Impossible de lancer la quête Seconde Chance :',
                        err
                    );
                }
            }
        }
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        // Seconde Chance est un nouveau tirage réel, même depuis un booster
        // restauré : il possède sa propre carte/emplacement et peut être annoncé.
        try {
            const sent = await envoyerPantheonTcg(client, actorMember, newCard, !newWasDuplicate, false,
                { ...session, pantheonRecoveryOnly:false, pantheonReceiptVersion:1 }, cardIndex);
            if (sent === true) await tcgBridge.saveAll();
        } catch (err) {
            console.error('[TCG] Annonce ou sauvegarde Seconde Chance :', err);
            tcgBridge.demanderSauvegarde();
        }
        const payload = await buildBoosterRecapPayload(actorMember, session);
        await interaction.editReply({ content: null, ...payload, attachments: [] });
        await interaction.followUp({
            content: `🔄 **Seconde Chance !** ${oldCard.name} → **${newCard.name}** (${newCard.rarity}).`,
            flags: 64
        });
        return true;
    }

    // ----- THÈME B/W DANS LE RÉCAPITULATIF DE BOOSTER -----
    if (action === 'brecap' && parts[2] === 'theme' && interaction.isButton()) {
        const ownerId = parts[3];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Ce booster ne t'appartient pas !", flags: 64 });
            return true;
        }
        const session = boosterSessions.get(interaction.message.id);
        if (!session) {
            await interaction.reply({ content: "⏳ Session d'ouverture expirée.", flags: 64 });
            return true;
        }
        const u = getOrCreateTcgUser(ownerId);
        u.theme = u.theme === 'W' ? 'B' : 'W';
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        session.recapBuffer = null;
        session.recapTheme = null;

        await interaction.deferUpdate();
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        const stepPayload = await buildBoosterStepPayload(actorMember, session);
        await interaction.editReply({ content: null, ...stepPayload, attachments: [] });
        return true;
    }

    // ----- NOTIFICATIONS BOOSTER -----
    if (action === 'notif' && interaction.isButton()) {
        const sub = parts[2];
        const ownerId = parts[3];
        const fromHub = parts[4] === '1';
        const ephemeralMode = parts[4] === 'ephem';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        if (isSandboxId(ownerId)) {
            await interaction.reply({ content: "ℹ️ Mode test `!tcgx` : les notifications sont désactivées *(boosters déjà illimités)*.", flags: 64 });
            return true;
        }
        const data = getStoreData();
        const u = getOrCreateTcgUser(ownerId);
        const nextTs = getNextBoosterTimestamp(u);

        if (sub === 'menu') {
            if (fromHub) {
                await interaction.update({
                    content: null,
                    files: [],
                    attachments: [],
                    ...buildNotifMenuPayload(interaction.member, u, true, null, false)
                });
                return true;
            }
            await interaction.reply({
                ...buildNotifMenuPayload(interaction.member, u, false, null, true),
                flags: 64
            });
            return true;
        }

        const isNotifPanel = fromHub || ephemeralMode || interaction.message?.embeds?.[0]?.title?.startsWith('🔔 Notifications');

        if (sub === 'freq_each' || sub === 'freq_full') {
            u.notifFreq = sub === 'freq_full' ? 'full' : 'each';
            if (data.notifs[ownerId]) {
                data.notifs[ownerId].frequency = u.notifFreq;
                armerNotifBooster(ownerId, client);
            }
            tcgBridge.demanderSauvegarde();
            const maxFree = getMaxFreeBoosters(u);

            const note = u.notifFreq === 'full'
                ? `📦 *Mode sélectionné : **réserve pleine (${maxFree}/${maxFree})**.*`
                : '🔔 *Mode sélectionné : **à chaque nouveau booster gratuit**.*';
            await interaction.update({
                content: null,
                files: [],
                attachments: [],
                ...buildNotifMenuPayload(interaction.member, u, fromHub, note, ephemeralMode)
            });
            return true;
        }

        if (sub === 'off') {
            if (notifTimers.has(ownerId)) {
                clearTimeout(notifTimers.get(ownerId));
                notifTimers.delete(ownerId);
            }
            delete data.notifs[ownerId];
            tcgBridge.demanderSauvegarde();
            if (isNotifPanel) {
                await interaction.update({
                    content: null,
                    files: [],
                    attachments: [],
                    ...buildNotifMenuPayload(interaction.member, u, fromHub, '🔕 *Notifications booster désactivées.*', ephemeralMode)
                });
                return true;
            }
            await interaction.reply({ content: "🔕 Notifications booster désactivées.", flags: 64 });
            return true;
        }

        const chosenFreq = u.notifFreq === 'full' ? 'full' : 'each';
        const targetTs = nextTs ? (chosenFreq === 'full' ? getFullBoosterTimestamp(u) : nextTs) : null;
        data.notifs[ownerId] = {
            mode: sub === 'dm' ? 'dm' : 'channel',
            frequency: chosenFreq,
            channelId: interaction.channelId,
            notifyAt: targetTs
        };
        armerNotifBooster(ownerId, client);
        tcgBridge.demanderSauvegarde();

        const maxFree = getMaxFreeBoosters(u);
        const freqLabel = chosenFreq === 'full'
            ? `lorsque ta réserve est pleine (${maxFree}/${maxFree})`
            : 'à chaque nouveau booster gratuit';

        const modeLabel = sub === 'dm' ? 'en MP' : 'dans ce salon';

        const confirmNote = targetTs
            ? `✅ *C'est enregistré ! Je te préviendrai **${modeLabel}** (${freqLabel}) <t:${Math.floor(targetTs / 1000)}:R>, puis automatiquement à chaque futur cycle.*`
            : `✅ *C'est enregistré ! Ton stock est actuellement plein (**${maxFree}/${maxFree}**). Je reprendrai les notifications **${modeLabel}** (${freqLabel}) dès qu'une nouvelle recharge sera possible.*`;

        if (isNotifPanel) {
            await interaction.update({
                content: null,
                files: [],
                attachments: [],
                ...buildNotifMenuPayload(interaction.member, u, fromHub, confirmNote, ephemeralMode)
            });
            return true;
        }

        await interaction.reply({
            content: confirmNote.replace(/\*/g, '**'),
            flags: 64
        });
        await disableNotifButtonsOnMessage(interaction.message);
        return true;
    }

    // ----- THÈME HUB -----
    if (action === 'theme' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const u = getOrCreateTcgUser(ownerId);
        u.theme = u.theme === 'W' ? 'B' : 'W';
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await interaction.update({ embeds: [buildHubEmbed(actorMember, u)], components: buildHubComponents(ownerId, u) });
        return true;
    }

    // ----- STORE & ACHATS & CLAIM -----
    if (action === 'store' && interaction.isButton()) {
        const ownerId = parts[3];
        const fromHub = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const u = getOrCreateTcgUser(ownerId);
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        const payload = buildStorePayload(actorMember, u, fromHub);
        await interaction.update({ content: null, files: [], attachments: [], ...payload });
        return true;
    }

    if (action === 'claim' && interaction.isButton()) {
        const ownerId = parts[3];
        const fromHub = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const u = getOrCreateTcgUser(ownerId);
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        const payload = buildClaimPayload(actorMember, u, fromHub);
        await interaction.update({ content: null, files: [], attachments: [], ...payload });
        return true;
    }

    if (action === 'buyholocancel' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        await interaction.update({ content: '❌ Achat annulé.', embeds: [], components: [] });
        return true;
    }

    if (action === 'buyholoconf' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';
        const storeMsgId = parts[4] || '';
        const hubSuffix = fromHub ? ':1' : '';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

        const price = STORE_PRICES.holoTransform;
        const u = getOrCreateTcgUser(ownerId);
        if (u.points < price) {
            await interaction.update({ content: "❌ Tu n'as plus assez de points RegaDex !", embeds: [], components: [] });
            return true;
        }

        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.reply({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        await interaction.deferUpdate();
        u.points -= price; P315.spend(u,price);
        auditEconomy315('store',ownerId,{item:'holoTransform',cost:price});
        u.inventory.holoTransform = (u.inventory.holoTransform || 0) + 1;
        if (!isSandboxId(ownerId)) {
            tcgBridge.trackBattlePassProgress(ownerId, 'tcg_store_buy', 1);
            tcgBridge.demanderSauvegarde();
        }

        if (storeMsgId && interaction.channel) {
            const storeMsg = await interaction.channel.messages.fetch(storeMsgId).catch(() => null);
            if (storeMsg) {
                const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
                await storeMsg.edit(buildStorePayload(actorMember, u, fromHub)).catch(() => {});
            }
        }

        const doneEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('✅ Achat effectué dans le RegaDex Store !')
            .setDescription(
                `Tu as acheté : **✨ Transformer une carte en Holographique** pour \`${price} pts\` *(Solde restant : **${u.points} pts**)*.` +
                `\n\nSouhaites-tu l'utiliser tout de suite ou le garder dans ton inventaire (\`!regadex claim\`) ?`
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:postbuy:use:holoTransform:${ownerId}${hubSuffix}`)
                .setLabel('Activer maintenant')
                .setEmoji('⚡')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`tcg:postbuy:keep:holoTransform:${ownerId}${hubSuffix}`)
                .setLabel('Garder en inventaire')
                .setEmoji('🎒')
                .setStyle(ButtonStyle.Secondary)
        );
        await interaction.editReply({ content: null, embeds: [doneEmbed], components: [row] });
        return true;
    }

    if (action === 'buynegconf' && interaction.isButton()) {
        const ownerId = parts[2];
        const fromHub = parts[3] === '1';
        const storeMsgId = parts[4] || '';
        const hubSuffix = fromHub ? ':1' : '';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

        const price = STORE_PRICES.negativeTransform;
        const u = getOrCreateTcgUser(ownerId);
        if (u.points < price) {
            await interaction.update({ content: "❌ Tu n'as plus assez de points RegaDex !", embeds: [], components: [] });
            return true;
        }

        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.reply({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        await interaction.deferUpdate();
        u.points -= price; P315.spend(u,price);
        auditEconomy315('store',ownerId,{item:'negativeTransform',cost:price});
        u.inventory.negativeTransform = (u.inventory.negativeTransform || 0) + 1;
        if (!isSandboxId(ownerId)) {
            tcgBridge.trackBattlePassProgress(ownerId, 'tcg_store_buy', 1);
            tcgBridge.demanderSauvegarde();
        }

        if (storeMsgId && interaction.channel) {
            const storeMsg = await interaction.channel.messages.fetch(storeMsgId).catch(() => null);
            if (storeMsg) {
                const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
                await storeMsg.edit(buildStorePayload(actorMember, u, fromHub)).catch(() => {});
            }
        }

        const doneEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('✅ Achat effectué dans le RegaDex Store !')
            .setDescription(
                `Tu as acheté : **🕳️ Transformer une Full Art en Négative** pour \`${price} pts\` *(Solde restant : **${u.points} pts**)*.` +
                `\n\nSouhaites-tu l'utiliser tout de suite ou le garder dans ton inventaire (\`!regadex claim\`) ?`
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:postbuy:use:negativeTransform:${ownerId}${hubSuffix}`)
                .setLabel('Activer maintenant')
                .setEmoji('⚡')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`tcg:postbuy:keep:negativeTransform:${ownerId}${hubSuffix}`)
                .setLabel('Garder en inventaire')
                .setEmoji('🎒')
                .setStyle(ButtonStyle.Secondary)
        );
        await interaction.editReply({ content: null, embeds: [doneEmbed], components: [row] });
        return true;
    }

    if (action === 'reservecancel' && interaction.isButton()) {
        const ownerId = parts[2];

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        await interaction.update({
            content: '❌ Achat annulé. Aucun point dépensé.',
            embeds: [],
            components: []
        });

        return true;
    }

    if (action === 'reserveconf' && interaction.isButton()) {
        const ownerId = parts[2];
        const requestedLevel = Number(parts[3]);

        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({
                content: buildTcgOwnerMismatchMessage(interaction),
                flags: 64
            });
            return true;
        }

        if (!hasTcgRole(interaction.member) && interaction.user.id !== EPSYS_ID) {
            await interaction.reply({
                content: '❌ Tu dois posséder le rôle Collectionneur.euse.',
                flags: 64
            });
            return true;
        }

        const u = getOrCreateTcgUser(ownerId);
        const currentLevel = getFreeReserveLevel(u);

        if (
            ![1, 2].includes(requestedLevel) ||
            requestedLevel !== currentLevel + 1 ||
            currentLevel >= MAX_FREE_RESERVE_LEVEL
        ) {
            await interaction.update({
                content: '⚠️ Cette offre est expirée ou cette extension a déjà été achetée. Rouvre le Store.',
                embeds: [],
                components: []
            });
            return true;
        }

        const price = STORE_PRICES[`freeReserve${requestedLevel}`];

        if (u.points < price) {
            await interaction.update({
                content: "❌ Tu n'as plus assez de points RegaDex pour cet achat.",
                embeds: [],
                components: []
            });
            return true;
        }

        syncFreeBoosters(u);

        const oldMax = getMaxFreeBoosters(u);
        const wasFull = u.freeBoosters >= oldMax;

        // Mutation synchrone avant tout await :
        // une même extension ne peut pas être achetée deux fois.
        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.reply({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        u.points -= price; P315.spend(u,price);
        auditEconomy315('store',ownerId,{item:'reserve',level:requestedLevel,cost:price});
        u.freeReserveLevel = requestedLevel;

        if (wasFull) {
            u.lastFreeRechargeAt = Date.now();
            u.currentRechargeMs = BOOSTER_COOLDOWN_MS;
        }

        const newMax = getMaxFreeBoosters(u);
        const nextAt = getNextBoosterTimestamp(u);

        if (!isSandboxId(ownerId)) {
            tcgBridge.demanderSauvegarde();

            if (getStoreData().notifs?.[ownerId]) {
                armerNotifBooster(ownerId, client);
            }

            tcgBridge.trackBattlePassProgress(
                ownerId,
                'tcg_store_buy',
                1
            );
        }

        const doneEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('📦 Extension de réserve achetée !')
            .setDescription(
                `🎉 Ta réserve de boosters gratuits a été améliorée définitivement !\n\n` +
                `📈 **Capacité :** ${oldMax} → **${newMax} boosters gratuits**\n` +
                `🎁 **Stock actuel :** ${u.freeBoosters}/${newMax}\n` +
                `🏆 **Niveau :** ${requestedLevel}/${MAX_FREE_RESERVE_LEVEL}\n` +
                `🪙 **Prix payé :** ${price} pts\n` +
                `💰 **Solde restant :** ${u.points} pts\n\n` +
                (nextAt
                    ? `⏱️ **Prochain booster gratuit :** <t:${Math.floor(nextAt / 1000)}:R>\n\n`
                    : '') +
                `-# La fréquence de recharge reste inchangée : 1 booster toutes les 6 heures.`
            );

        const doneRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:store:open:${ownerId}:1`)
                .setLabel('Retour au Store')
                .setEmoji('🛒')
                .setStyle(ButtonStyle.Primary),
            buildCloseButton(ownerId)
        );

        await interaction.update({
            content: null,
            embeds: [doneEmbed],
            components: [doneRow]
        });

        return true;
    }

    if (action === 'buy' && interaction.isButton()) {
        const itemKey = parts[2];
        const ownerId = parts[3];
        const fromHub = parts[4] === '1';
        const hubSuffix = fromHub ? ':1' : '';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

        const price = STORE_PRICES[itemKey];
        const u = getOrCreateTcgUser(ownerId);
        if (isStoreBooster(itemKey) && getDailyBoosterPurchaseCount(ownerId) >= DAILY_BOOSTER_PURCHASE_LIMIT) {
            const limitEmbed = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle('🎁 Limite quotidienne atteinte')
                .setDescription('Tu as déjà acheté **5/5 boosters aujourd’hui**, tous types et Sets confondus.\n\nTu pourras en acheter de nouveau à **minuit (heure de Paris)**. Tes points et tes boosters en stock sont conservés.');
            await interaction.reply({embeds:[limitEmbed],flags:64});
            return true;
        }
        if (!price || u.points < price) {
            await interaction.reply({ content: "❌ Tu n'as pas assez de points RegaDex !", flags: 64 });
            return true;
        }

        if (itemKey === 'freeReserve1' || itemKey === 'freeReserve2') {
            const currentLevel = getFreeReserveLevel(u);
            const requestedLevel = itemKey === 'freeReserve1' ? 1 : 2;

            if (
                requestedLevel !== currentLevel + 1 ||
                currentLevel >= MAX_FREE_RESERVE_LEVEL
            ) {
                await interaction.reply({
                    content: '⚠️ Cette offre est expirée ou déjà achetée. Rouvre le Store.',
                    flags: 64
                });
                return true;
            }

            const confEmbed = new EmbedBuilder()
                .setColor(0x9b59b6)
                .setTitle(`📦 Confirmation — Extension de réserve ${requestedLevel === 1 ? 'I' : 'II'}`)
                .setDescription(
                    `📈 **Capacité actuelle :** ${getMaxFreeBoosters(u)} boosters gratuits\n` +
                    `📦 **Nouvelle capacité :** ${getMaxFreeBoosters(u) + 1} boosters gratuits\n\n` +
                    `🪙 **Prix :** ${price} pts\n` +
                    `💰 **Solde actuel :** ${u.points} pts\n` +
                    `💰 **Solde après achat :** ${u.points - price} pts\n\n` +
                    `♾️ Cette amélioration est **permanente** et commune à tous les Sets.\n` +
                    `⏱️ La recharge reste de **6 heures** par booster.\n` +
                    `🎁 Aucun booster supplémentaire n'est offert immédiatement.\n\n` +
                    `Confirmer cet achat ?`
                );

            const confRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:reserveconf:${ownerId}:${requestedLevel}`)
                    .setLabel(`Confirmer (${price} pts)`)
                    .setEmoji('✅')
                    .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId(`tcg:reservecancel:${ownerId}`)
                    .setLabel('Annuler')
                    .setEmoji('❌')
                    .setStyle(ButtonStyle.Secondary)
            );

            await interaction.reply({
                embeds: [confEmbed],
                components: [confRow],
                flags: 64
            });

            return true;
        }

        if (itemKey === 'holoTransform') {
            const compatibleCount = getSetCatalog().filter(c =>
                !c.isHolo &&
                c.holoCounterpartId &&
                (u.cards?.[c.id] || 0) >= 1
            ).length;
            const confEmbed = new EmbedBuilder()
                .setColor(compatibleCount > 0 ? 0xf1c40f : 0xe67e22)
                .setTitle('✨ Confirmation — Transformation Holographique')
                .setDescription(
                    `🪙 **Coût :** \`${price} pts\` *(Solde actuel : **${u.points} pts**)*\n` +
                    `🃏 **Cartes disponibles à transformer :** **${compatibleCount}** carte${compatibleCount > 1 ? 's' : ''}\n\n` +
                    (compatibleCount === 0
                        ? `⚠️ *Tu ne possèdes actuellement aucune carte compatible (non-Holo avec version Holographique). L'objet restera dans ton inventaire pour plus tard.*\n\n`
                        : '') +
                    `Confirmer cet achat ?`
                );
            const confRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:buyholoconf:${ownerId}:${fromHub ? '1' : '0'}:${interaction.message?.id || ''}`)
                    .setLabel(`Confirmer (${price} pts)`)
                    .setEmoji('✅')
                    .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId(`tcg:buyholocancel:${ownerId}`)
                    .setLabel('Annuler')
                    .setEmoji('❌')
                    .setStyle(ButtonStyle.Secondary)
            );
            await interaction.reply({ embeds: [confEmbed], components: [confRow], flags: 64 });
            return true;
        }

        if (itemKey === 'negativeTransform') {
            const compatibleCount = getSetCatalog().filter(c =>
                c.rarity === 'Full Art' &&
                !c.isHolo &&
                c.negativeCounterpartId &&
                (u.cards?.[c.id] || 0) >= 1
            ).length;
            const confEmbed = new EmbedBuilder()
                .setColor(compatibleCount > 0 ? 0x2ecc71 : 0xe67e22)
                .setTitle('🕳️ Confirmation — Transformation Négative')
                .setDescription(
                    `🪙 **Coût :** \`${price} pts\` *(Solde actuel : **${u.points} pts**)*\n` +
                    `🌈 **Full Art disponibles à transformer :** **${compatibleCount}** carte${compatibleCount > 1 ? 's' : ''}\n\n` +
                    (compatibleCount === 0
                        ? `⚠️ *Tu ne possèdes actuellement aucune Full Art compatible. L'objet restera dans ton inventaire pour plus tard.*\n\n`
                        : '') +
                    `Confirmer cet achat ?`
                );
            const confRow = new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:buynegconf:${ownerId}:${fromHub ? '1' : '0'}:${interaction.message?.id || ''}`)
                    .setLabel(`Confirmer (${price} pts)`)
                    .setEmoji('✅')
                    .setStyle(ButtonStyle.Success),
                new ButtonBuilder()
                    .setCustomId(`tcg:buyholocancel:${ownerId}`)
                    .setLabel('Annuler')
                    .setEmoji('❌')
                    .setStyle(ButtonStyle.Secondary)
            );
            await interaction.reply({ embeds: [confEmbed], components: [confRow], flags: 64 });
            return true;
        }

        await interaction.deferUpdate();
        if (!receipt315(u,'store:interaction:'+interaction.id)) {
            await interaction.followUp({content:'Ce clic a déjà été traité. Tu peux effectuer un nouvel achat depuis le Store.',flags:64});return true;
        }
        if (itemKey === 'focus') {
            const charges = FOCUS_CHARGES_PER_PURCHASE;

            u.points -= price; P315.spend(u,price);
            u.inventory.focus = (u.inventory.focus || 0) + charges;

            if (!isSandboxId(ownerId)) {
                tcgBridge.trackBattlePassProgress(ownerId, 'tcg_store_buy', 1);
                tcgBridge.demanderSauvegarde();
            }

            const focusEmbed = new EmbedBuilder()
                .setColor(0x9b59b6)
                .setTitle('🎯 Focus RegaDex acheté !')
                .setDescription(
                    `🪙 **Prix :** ${price} points\n` +
                    `🎯 **Charges obtenues :** +${charges}\n` +
                    `🎒 **Charges disponibles :** ${u.inventory.focus}\n` +
                    `💰 **Solde restant :** ${u.points} points\n\n` +
                    `**Comment ça marche ?**\n` +
                    `Avant l'ouverture d'un booster, tu pourras choisir ` +
                    `une catégorie à favoriser : **Items**, **Personnages** ` +
                    `ou **Références**.\n\n` +
                    `• Catégorie choisie : **100 % des tirages ordinaires**\n` +
                    `• Autres catégories : **exclues des tirages ordinaires**\n` +
                    `• Full Art : **1,5 %**\n` +
                    `• Négative : **0,4 %**\n\n` +
                    `⚠️ **Information importante — Fair-play**\n` +
                    `Le Focus augmente tes chances, mais ne garantit ` +
                    `aucune carte manquante ou rare. Les doublons restent ` +
                    `possibles. La pity et les chances de God Pack ` +
                    `restent inchangées.\n\n` +
                    `Tu pourras aussi ouvrir normalement sans utiliser ` +
                    `de charge Focus.`
                );

            const persisted=persistEconomicMutation315(ownerId);
            const actorMember=buildTcgMemberProxy(interaction.member,ownerId);
            await interaction.editReply({content:null,attachments:[],...buildStorePayload(actorMember,u,fromHub)}).catch(error=>console.warn('[RegaDex] Rafraîchissement Store :',error?.message||error));
            const saved=await persisted;
            await interaction.followUp({embeds:[focusEmbed],content:saved?undefined:'⚠️ Achat appliqué, sauvegarde en attente.',flags:64}).catch(()=>{});

            return true;
        }

        u.points -= price; P315.spend(u,price);
        u.inventory[itemKey] = (u.inventory[itemKey] || 0) + 1;
        auditEconomy315('store',ownerId,{item:itemKey,cost:price});auditBalance315(ownerId,u);
        if (isStoreBooster(itemKey)) recordDailyBoosterPurchase(ownerId);

        if (!isSandboxId(ownerId)) {
            if (itemKey !== 'booster') {
                tcgBridge.trackBattlePassProgress(ownerId, 'tcg_store_buy', 1);
            }
            tcgBridge.demanderSauvegarde();
        }

        const labels = {
            booster: '🎁 Booster 3 cartes',
            luckyBooster: '🍀 Prochain booster chanceux',
            fiveCardBooster: '🎴 Booster 5 cartes',
            holoTransform: '✨ Transformer une carte en Holographique',
            halfCooldown: '⚡ Diviser le cooldown du prochain booster par 2',
            secondChance: '🔄 Seconde Chance',
            godPackBoost: '🌟 Taux de God Pack ×10 (5j max.)'
        };

        const isBoosterBuy = isStoreBooster(itemKey);
        const confirmEmbed = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('✅ Achat effectué dans le RegaDex Store !')
            .setDescription(
                `Tu as acheté : **${labels[itemKey]}** pour \`${price} pts\` *(Solde restant : **${u.points} pts**)*.` +
                (isBoosterBuy
                    ? (itemKey === 'fiveCardBooster'
                        ? `\n\n🎴 Il est **prêt à ouvrir** ! *(Boosters 5 cartes en stock : **${u.inventory.fiveCardBooster}**)*`
                        : `\n\n🎁 Il est **prêt à ouvrir** ! *(Total disponible : **${getTotalAvailableBoosters(u)}**)*`) + `\n\n📅 **Achats de boosters aujourd’hui :** \`${getDailyBoosterPurchaseCount(ownerId)}/${DAILY_BOOSTER_PURCHASE_LIMIT}\``
                    : (itemKey === 'godPackBoost'
                        ? `\n\n🎲 **Probabilités :** tes chances de tirer un **God Pack** passent de **0,1% à 1 %** *(×10)* pendant **5 jours maximum, ou jusqu'à l'obtention d'un God Pack**.\n👤 **Bonus personnel :** il s'applique **uniquement à tes propres boosters**.`
                        : '') +
                      `\n\nSouhaites-tu l'utiliser tout de suite ou le garder dans ton inventaire (\`!regadex claim\`) ?`)
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:postbuy:use:${itemKey}:${ownerId}${hubSuffix}`)
                .setLabel(isBoosterBuy ? 'Ouvrir maintenant' : 'Activer maintenant')
                .setEmoji(isBoosterBuy ? '🎁' : '⚡')
                .setStyle(ButtonStyle.Success)
        );
        if (!isBoosterBuy) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId(`tcg:postbuy:keep:${itemKey}:${ownerId}${hubSuffix}`)
                    .setLabel('Garder en inventaire')
                    .setEmoji('🎒')
                    .setStyle(ButtonStyle.Secondary)
            );
        }
        row.addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:store:open:${ownerId}:1`)
                .setLabel('Store')
                .setEmoji('🛒')
                .setStyle(ButtonStyle.Secondary),
            buildAccueilButton(ownerId),
            buildCloseButton(ownerId)
        );

        const persisted=persistEconomicMutation315(ownerId);
        const actorMember=buildTcgMemberProxy(interaction.member,ownerId);
        await interaction.editReply({content:null,attachments:[],...buildStorePayload(actorMember,u,fromHub)}).catch(error=>console.warn('[RegaDex] Rafraîchissement Store :',error?.message||error));
        const saved=await persisted;
        // The confirmation is personal; the original Store stays available.
        // No Store/Home button here: the original panel is already visible.
        const privateRow=new ActionRowBuilder().addComponents(...row.components.slice(0,isBoosterBuy?1:2));
        await interaction.followUp({embeds:[confirmEmbed],components:[privateRow],content:saved?undefined:'⚠️ Achat appliqué, sauvegarde en attente.',flags:64}).catch(()=>{});

        return true;
    }

    if (action === 'postbuy' && interaction.isButton()) {
        const sub = parts[2];
        const itemKey = parts[3];
        const ownerId = parts[4];
        const fromHub = parts[5] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);

        const backRows = [
            new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`tcg:store:open:${ownerId}:1`).setLabel('Retour Store').setEmoji('🛒').setStyle(ButtonStyle.Secondary),
                buildAccueilButton(ownerId),
                buildCloseButton(ownerId)
            )
        ];

        if (sub === 'keep') {
            await interaction.update({
                content: "🎒 Parfait ! L'objet reste bien au chaud dans ton inventaire (`!regadex claim`).",
                embeds: [],
                components: backRows,
                files: [],
                attachments: []
            });
            return true;
        }

        const u = getOrCreateTcgUser(ownerId);
        if ((u.inventory[itemKey] || 0) <= 0) {
            await interaction.reply({ content: "❌ Cet objet n'est plus dans ton inventaire.", flags: 64 });
            return true;
        }

        if (itemKey === 'booster') {
            await showFocusChoice(
                interaction,
                actorMember,
                fromHub,
                'normal'
            );
            return true;
        }
        if (itemKey === 'fiveCardBooster') {
            await showFocusChoice(
                interaction,
                actorMember,
                fromHub,
                'five'
            );
            return true;
        }
        if (itemKey === 'negativeTransform') {
            await sendNegativeTransformPicker(interaction, actorMember, 0, fromHub);
            return true;
        }
        if (itemKey === 'luckyBooster') {
            if (u.activeBonuses.luckyBooster) {
                await interaction.reply({ content: "⚠️ Tu as déjà un bonus **Chanceux** actif pour ton prochain booster !", flags: 64 });
                return true;
            }
            u.inventory.luckyBooster -= 1;
            u.activeBonuses.luckyBooster = true;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update({
                content: "🍀 **Prochain booster chanceux activé !** Aucune carte Commune ne tombera dans ton prochain booster.",
                embeds: [],
                components: backRows,
                files: [],
                attachments: []
            });
            return true;
        }
        if (itemKey === 'halfCooldown') {
            if (u.activeBonuses.halfCooldown) {
                await interaction.reply({ content: "⚠️ Tu as déjà un bonus **Demi-cooldown** armé pour ton prochain booster !", flags: 64 });
                return true;
            }
            u.inventory.halfCooldown -= 1;
            u.activeBonuses.halfCooldown = true;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update({
                content: "⚡ **Demi-cooldown armé !** Dès l'ouverture de ton prochain booster, le suivant mettra **3h** au lieu de 6h.",
                embeds: [],
                components: backRows,
                files: [],
                attachments: []
            });
            return true;
        }
        if (itemKey === 'secondChance') {
            if (u.activeBonuses.secondChance) {
                await interaction.reply({ content: '⚠️ Seconde Chance déjà armée pour ton prochain booster !', flags: 64 });
                return true;
            }
            u.inventory.secondChance -= 1;
            u.activeBonuses.secondChance = true;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update({
                content: '🔄 **Seconde Chance armée !** Tu pourras relancer une Commune du prochain booster depuis son récapitulatif.',
                embeds: [], components: backRows, files: [], attachments: []
            });
            return true;
        }
        if (itemKey === 'godPackBoost') {
            if (u.activeBonuses.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil) {
                await interaction.reply({
                    content: `⚠️ Ton bonus **God Pack ×10** est déjà actif jusqu'au <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:F> !`,
                    flags: 64
                });
                return true;
            }
            u.inventory.godPackBoost -= 1;
            u.activeBonuses.godPackBoostUntil = Date.now() + GOD_PACK_BOOST_DURATION_MS;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update({
                content: `🌟 **Taux de God Pack ×10 (0,1 % → 1 %) activé !**\nValable pendant 5 jours maximum, ou jusqu'à ton premier God Pack. *(Expiration au plus tard <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:R>.)*`,
                embeds: [],
                components: backRows,
                files: [],
                attachments: []
            });
            return true;
        }
        if (itemKey === 'holoTransform') {
            await sendHoloTransformPicker(interaction, actorMember, 0, fromHub);
            return true;
        }
    }

    if (action === 'use' && interaction.isButton()) {
        const itemKey = parts[2];
        const ownerId = parts[3];
        const fromHub = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const u = getOrCreateTcgUser(ownerId);
        if ((u.inventory[itemKey] || 0) <= 0) return interaction.reply({ content: "❌ Stock insuffisant.", flags: 64 }), true;
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);

        if (itemKey === 'negativeTransform') {
            await sendNegativeTransformPicker(interaction, actorMember, 0, fromHub);
            return true;
        }
        if (itemKey === 'luckyBooster') {
            if (u.activeBonuses.luckyBooster) return interaction.reply({ content: "⚠️ Déjà actif sur ton prochain booster !", flags: 64 }), true;
            u.inventory.luckyBooster -= 1;
            u.activeBonuses.luckyBooster = true;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update(buildClaimPayload(actorMember, u, fromHub));
            await interaction.followUp({ content: "🍀 **Prochain booster chanceux activé !**", flags: 64 });
            return true;
        }
        if (itemKey === 'halfCooldown') {
            if (u.activeBonuses.halfCooldown) return interaction.reply({ content: "⚠️ Déjà armé sur ton prochain booster !", flags: 64 }), true;
            u.inventory.halfCooldown -= 1;
            u.activeBonuses.halfCooldown = true;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update(buildClaimPayload(actorMember, u, fromHub));
            await interaction.followUp({ content: "⚡ **Demi-cooldown armé !**", flags: 64 });
            return true;
        }
        if (itemKey === 'godPackBoost') {
            if (u.activeBonuses.godPackBoostUntil && Date.now() < u.activeBonuses.godPackBoostUntil) {
                return interaction.reply({
                    content: `⚠️ Ton bonus **God Pack ×10** est déjà actif jusqu'au <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:F> !`,
                    flags: 64
                }), true;
            }
            u.inventory.godPackBoost -= 1;
            u.activeBonuses.godPackBoostUntil = Date.now() + GOD_PACK_BOOST_DURATION_MS;
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update(buildClaimPayload(actorMember, u, fromHub));
            await interaction.followUp({
                content: `🌟 **Taux de God Pack ×10 (0,1 % → 1 %) activé !**\nValable pendant 5 jours maximum, ou jusqu'à ton premier God Pack. *(Expiration au plus tard <t:${Math.floor(u.activeBonuses.godPackBoostUntil / 1000)}:R>.)*`,
                flags: 64
            });
            return true;
        }
        if (itemKey === 'holoTransform') {
            await sendHoloTransformPicker(interaction, actorMember, 0, fromHub);
            return true;
        }
    }

    if (action === 'negpage' && interaction.isButton()) {
        const ownerId = parts[2];
        const page = parseInt(parts[3], 10) || 0;
        const fromHub = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await sendNegativeTransformPicker(interaction, actorMember, page, fromHub);
        return true;
    }

    if (action === 'negpick' && interaction.isStringSelectMenu()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

        const baseId = interaction.values[0];
        const baseCard = cardById.get(baseId);
        const negCard = baseCard?.negativeCounterpartId ? cardById.get(baseCard.negativeCounterpartId) : null;
        const u = getOrCreateTcgUser(ownerId);

        if (!baseCard || !negCard || baseCard.rarity !== 'Full Art' || (u.cards[baseId] || 0) < 1 || (u.inventory.negativeTransform || 0) < 1) {
            await interaction.reply({ content: "❌ Transformation impossible (carte ou bonus manquant).", flags: 64 });
            return true;
        }

        const wasNew = (u.cards[negCard.id] || 0) === 0;
        await interaction.deferUpdate();
        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.followUp({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        u.inventory.negativeTransform -= 1;
        auditEconomy315('transform',ownerId,{from:baseId,to:negCard.id});
        u.cards[baseId] -= 1;
        if (u.cards[baseId] <= 0) {
            delete u.cards[baseId];
            if (u.favoriteCardId === baseId) u.favoriteCardId = null;
        }
        u.cards[negCard.id] = (u.cards[negCard.id] || 0) + 1; P315.ensure(u).known[negCard.id]=true;
        const firstDiscoveryPts = await claimFirstDiscovery(ownerId, negCard);
        const negMilestones = checkAndGrantCompletionMilestones(ownerId, baseCard.setNumber || DEFAULT_SET_NUMBER);
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        for (const sNum of (negMilestones.masteredSets || [])) {
            await envoyerMaitreDuSetPantheonTcg(client, interaction.member, sNum).catch(() => {});
        }

        const msTxt = negMilestones.unlocked.length > 0
            ? `\n\n🏆 **Palier(s) de complétion atteint(s) :** ${negMilestones.unlocked.map(m => `**${m.pct}%** (+${m.reward} pts${m.pct === 100 ? ' & +2 Boosters de Maître' : ''})`).join(', ')}` +
              `\n💰 **Nouveau solde : ${u.points || 0} points RegaDex**`
            : '';

        const embed = new EmbedBuilder()
            .setColor(RARITY_META['Négative']?.color || 0x2ecc71)
            .setTitle('🕳️ Transformation Négative réussie !')
            .setDescription(
                `Ta carte **${baseCard.id} • ${baseCard.name}** a basculé en **${negCard.id} • ${negCard.name}** !` +
                `${wasNew ? '\n🆕 **NOUVELLE CARTE AJOUTÉE AU REGADEX !**' : ''}` +
                `${firstDiscoveryPts > 0 ? `\n🌟 **Première découverte du serveur ! +${firstDiscoveryPts} pts**` : ''}${msTxt}`
            )
            .setImage('attachment://negative_result.png');

        const files = negCard.filePath && fs.existsSync(negCard.filePath)
            ? [new AttachmentBuilder(negCard.filePath, { name: 'negative_result.png' })]
            : [];
        const resultRows = [
            new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`tcg:claim:open:${ownerId}:1`).setLabel('Inventaire').setEmoji('🎒').setStyle(ButtonStyle.Secondary),
                buildAccueilButton(ownerId),
                buildCloseButton(ownerId)
            )
        ];

        await interaction.editReply({ content: null, embeds: [embed], files, attachments: [], components: resultRows });
        envoyerTransfoNegativeTcg(client, interaction.member, baseCard, negCard, wasNew, interaction).catch(() => {});
        return true;
    }

    if (action === 'holopage' && interaction.isButton()) {
        const ownerId = parts[2];
        const page = parseInt(parts[3], 10) || 0;
        const fromHub = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await sendHoloTransformPicker(interaction, actorMember, page, fromHub);
        return true;
    }

    if (action === 'holopick' && interaction.isStringSelectMenu()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

        const baseId = interaction.values[0];
        const baseCard = cardById.get(baseId);
        const holoCard = baseCard?.holoCounterpartId ? cardById.get(baseCard.holoCounterpartId) : null;
        const u = getOrCreateTcgUser(ownerId);

        if (!baseCard || !holoCard || (u.cards[baseId] || 0) < 1 || (u.inventory.holoTransform || 0) < 1) {
            await interaction.reply({ content: "❌ Transformation impossible (carte ou bonus manquant).", flags: 64 });
            return true;
        }

        await interaction.deferUpdate();
        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.followUp({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        u.inventory.holoTransform -= 1;
        auditEconomy315('transform',ownerId,{from:baseId,to:holoCard.id});
        u.cards[baseId] -= 1;
        if (u.cards[baseId] === 0) delete u.cards[baseId];
        u.cards[holoCard.id] = (u.cards[holoCard.id] || 0) + 1; P315.ensure(u).known[holoCard.id]=true;
        const holoMilestones = checkAndGrantCompletionMilestones(ownerId, baseCard.setNumber || DEFAULT_SET_NUMBER);
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        for (const sNum of (holoMilestones.masteredSets || [])) {
            await envoyerMaitreDuSetPantheonTcg(client, interaction.member, sNum).catch(() => {});
        }

        const msTxt = holoMilestones.unlocked.length > 0
            ? `\n\n🏆 **Palier(s) de complétion atteint(s) :** ${holoMilestones.unlocked.map(m => `**${m.pct}%** (+${m.reward} pts${m.pct === 100 ? ' & +2 Boosters de Maître' : ''})`).join(', ')}` +
              `\n💰 **Nouveau solde : ${u.points || 0} points RegaDex**`
            : '';

        const embed = new EmbedBuilder()
            .setColor(RARITY_META[holoCard.rarity]?.color || 0xf1c40f)
            .setTitle('✨ Transformation Holographique réussie !')
            .setDescription(`Ta carte **${baseCard.id} • ${baseCard.name}** a évolué en **${holoCard.id} • ${holoCard.name}** !${msTxt}`)
            .setImage('attachment://holo_result.png');

        const files = holoCard.filePath && fs.existsSync(holoCard.filePath)
            ? [new AttachmentBuilder(holoCard.filePath, { name: 'holo_result.png' })]
            : [];
        const resultRows = [
            new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`tcg:claim:open:${ownerId}:1`).setLabel('Inventaire').setEmoji('🎒').setStyle(ButtonStyle.Secondary),
                buildAccueilButton(ownerId),
                buildCloseButton(ownerId)
            )
        ];

        await interaction.editReply({ content: null, embeds: [embed], files, attachments: [], components: resultRows });
        return true;
    }

    // ----- CLASSEUR (NAVIGATION, FILTRE, TRI, PERMISSION) -----
    if (action === 'binder') {
        const sub = parts[2];

        if (sub === 'pickuser' && interaction.isUserSelectMenu()) {
            const viewerId = parts[3];
            if (!canControlTcgOwner(interaction.user.id, viewerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
            const targetId = interaction.values[0];
            if (targetId === viewerId) {
                await deferReplySilent(interaction);
                const actorMember = buildTcgMemberProxy(interaction.member, viewerId);
                const payload = await buildBinderReplyPayload(actorMember, viewerId, { fromHub: false });
                await interaction.editReply(payload);
                return true;
            }
            const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
            if (!targetMember) {
                await interaction.reply({
                    content: "❌ Impossible de trouver ce membre.",
                    flags: 64
                });
                return true;
            }

            await deferReplySilent(interaction);
            const payload = await buildBinderReplyPayload(
                targetMember,
                viewerId,
                { fromHub: false }
            );
            await interaction.editReply(payload);
            return true;
        }

        if (sub === 'ask' && interaction.isButton()) {
            const targetId = parts[3];
            const viewerId = parts[4];

            if (interaction.user.id !== viewerId) {
                return interaction.reply({
                    content: buildTcgOwnerMismatchMessage(interaction),
                    flags: 64
                }), true;
            }

            const targetMember = await interaction.guild.members.fetch(targetId).catch(() => null);
            if (!targetMember) {
                await interaction.reply({
                    content: "❌ Impossible de trouver ce membre.",
                    flags: 64
                });
                return true;
            }

            await deferReplySilent(interaction);
            const payload = await buildBinderReplyPayload(
                targetMember,
                viewerId,
                { fromHub: false }
            );
            await interaction.editReply(payload);
            return true;
        }

        if (sub === 'cancelask' && interaction.isButton()) {
            const viewerId = parts[3];
            if (interaction.user.id !== viewerId) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
            await interaction.update({ content: '❌ Demande de consultation annulée.', embeds: [], components: [] });
            return true;
        }

        if (sub === 'confirm' && interaction.isButton()) {
            const targetId = parts[3];
            const viewerId = parts[4];
            if (interaction.user.id !== viewerId) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

            await interaction.update({ content: `📨 Demande envoyée à <@${targetId}> *(avec mention)* !`, embeds: [], components: [] });

            const embed = new EmbedBuilder()
                .setColor(0x3498db)
                .setTitle('📖 Demande de consultation de classeur')
                .setDescription(`<@${viewerId}> demande l'autorisation de consulter le classeur RegaDex de <@${targetId}>.`);
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`tcg:binder:allow:${targetId}:${viewerId}`).setLabel('Autoriser l\'accès').setEmoji('✅').setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`tcg:binder:deny:${targetId}:${viewerId}`).setLabel('Refuser').setEmoji('❌').setStyle(ButtonStyle.Danger)
            );

            // Envoi NON silencieux pour que la personne soit réellement mentionnée / notifiée
            await interaction.channel.send({
                content: `<@${targetId}>`,
                embeds: [embed],
                components: [row],
                allowedMentions: { users: [targetId] }
            });
            return true;
        }

        if ((sub === 'allow' || sub === 'deny') && interaction.isButton()) {
            const ownerId = parts[3];
            const viewerId = parts[4];
            if (interaction.user.id !== ownerId) {
                await interaction.reply({ content: `Seul <@${ownerId}> peut répondre à cette demande !`, flags: 64 });
                return true;
            }
            if (sub === 'deny') {
                await interaction.update({ content: `❌ <@${ownerId}> a refusé l'accès à son classeur.`, embeds: [], components: [] });
                schedulePanelAutoDelete(interaction.message);
                return true;
            }
            await interaction.deferUpdate();
            const ownerMember = await interaction.guild.members.fetch(ownerId).catch(() => interaction.member);
            const payload = await buildBinderReplyPayload(ownerMember, viewerId, { fromHub: false });
            const edited = await interaction.editReply({ content: null, ...payload, attachments: [] });
            schedulePanelAutoDelete(edited || interaction.message);
            return true;
        }

        if (sub === 'open' && interaction.isButton()) {
            const ownerId = parts[3];
            const viewerId = parts[4];
            const fromHub = parts[5] === '1';
            if (!canControlTcgOwner(interaction.user.id, viewerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

            if(fromHub)await interaction.deferUpdate();else await deferReplySilent(interaction);
            const ownerMember = isSandboxId(ownerId)
                ? buildTcgMemberProxy(interaction.member, TCGX_SANDBOX_ID)
                : await interaction.guild.members.fetch(ownerId).catch(() => interaction.member);

            if (fromHub) {
                const payload = await buildBinderReplyPayload(ownerMember, viewerId, { fromHub: true });
                await interaction.editReply({ content: null, ...payload, attachments: [] });
            } else {
                const payload = await buildBinderReplyPayload(ownerMember, viewerId, { fromHub: false });
                await interaction.editReply(payload);
            }
            return true;
        }
    }

    if (action === 'bset' && interaction.isButton()) {
        const ownerId = parts[2];
        const viewerId = parts[3];
        const setNumber = Number(parts[4]);
        const sandboxAccess = isSandboxId(ownerId) && interaction.user.id === EPSYS_ID;
        const publicAccess = !isSandboxId(ownerId) && interaction.user.id === viewerId && isSetAccessible(setNumber);
        if ((!sandboxAccess && !publicAccess) || ![1, 2].includes(setNumber)) {
            await interaction.reply({ content: '❌ Ce sélecteur de set n’est pas accessible ici.', flags: 64 });
            return true;
        }
        await interaction.deferUpdate();
        if (sandboxAccess) tcgxBinderSetNumber = setNumber;
        const ownerMember = isSandboxId(ownerId)
            ? buildTcgMemberProxy(interaction.member, ownerId)
            : await interaction.guild.members.fetch(ownerId).catch(() => interaction.member);
        const payload = await buildBinderReplyPayload(ownerMember, viewerId, { setNumber, fromHub: parts[5]==='1' });
        await interaction.editReply({ content: null, ...payload, attachments: [] });
        return true;
    }

    if (action === 'binspect' && interaction.isButton()) {
        const ownerId = parts[2];
        const viewerId = parts[3];
        const category = parts[4];
        const perPageMode = parts[5];
        const page = parseInt(parts[6], 10) || 0;
        const sortMode = parts[7];
        const rarityFilter = parts[8] || 'all';
        const fromHub = parts[9] === '1';
        const ownedMode = normalizeBinderOwnedMode(parts[10]);
        const setNumber = Number(parts[11]) || DEFAULT_SET_NUMBER;

        if (!canControlTcgOwner(interaction.user.id, viewerId) && !canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Ce classeur n'est pas à toi !", flags: 64 });
            return true;
        }
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "🔒 Tu ne peux inspecter en grand format que les cartes de ton propre classeur (anti-spoiler) !", flags: 64 });
            return true;
        }

        const uOwner = getOrCreateTcgUser(ownerId);
        const cardsList = getFilteredSortedCards(category, sortMode, uOwner, ownedMode, rarityFilter, setNumber, isSandboxId(ownerId));
        const grid = getBinderGridConfig(perPageMode, cardsList.length);
        const totalPages = Math.max(1, Math.ceil(cardsList.length / grid.perPage));
        const safePage = Math.max(0, Math.min(page, totalPages - 1));
        const slice = cardsList.slice(safePage * grid.perPage, (safePage + 1) * grid.perPage);
        const ownedOnPage = slice.filter(c => (uOwner.cards?.[c.id] || 0) > 0);

        if (ownedOnPage.length === 0) {
            await interaction.reply({ content: "🔒 Tu ne possèdes aucune carte sur cette page du classeur à inspecter !", flags: 64 });
            return true;
        }

        const now = Date.now();
        for (const [k, v] of binderReturnStates.entries()) {
            if (now > (v.expiresAt || 0)) binderReturnStates.delete(k);
        }
        if(binderReturnStates.size>=5000&&!binderReturnStates.has(interaction.message.id))binderReturnStates.delete(binderReturnStates.keys().next().value);
        binderReturnStates.set(interaction.message.id, {
            ownerId,
            viewerId,
            setNumber,
            category,
            perPageMode,
            page: safePage,
            sortMode,
            rarityFilter,
            ownedMode,
            fromHub,
            expiresAt: now + 30 * 60 * 1000
        });

        const menu = new StringSelectMenuBuilder()
            .setCustomId(`tcg:binsel:${interaction.message.id}:${ownerId}:${viewerId}`)
            .setPlaceholder('Choisis une carte possédée à inspecter...')
            .addOptions(ownedOnPage.slice(0, 25).map(c => ({
                label: `${c.id} • ${c.name}`.slice(0, 100),
                description: `${c.rarity} • Possédées : x${uOwner.cards[c.id]}`.slice(0, 100),
                value: c.id
            })));

        const content = ownedOnPage.length > 25
            ? '🔎 **Choisis la carte à inspecter** *(25 premières cartes possédées de cette vue — change de grille ou utilise les filtres si besoin)* :'
            : '🔎 **Choisis une carte possédée de cette page à inspecter :**';
        await interaction.reply({ content, components: [new ActionRowBuilder().addComponents(menu)], flags: 64 });
        return true;
    }

    if (action === 'binsel' && interaction.isStringSelectMenu()) {
        const binderMsgId = parts[2];
        const ownerId = parts[3];
        const viewerId = parts[4];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const card = getCardByIdAny(interaction.values[0]);
        const uOwner = getOrCreateTcgUser(ownerId);
        if (!card || (uOwner.cards?.[card.id] || 0) <= 0) {
            await interaction.reply({ content: "🔒 Tu ne possèdes pas cette carte !", flags: 64 });
            return true;
        }
        await interaction.deferUpdate();
        const binderMsg = await interaction.channel?.messages?.fetch(binderMsgId).catch(() => null);
        if (!binderMsg) {
            await interaction.editReply({ content: "❌ Le message du classeur n'existe plus.", components: [] });
            return true;
        }
        await withMarketPanelQueue(binderMsgId,async()=>{
            const inspectPayload = buildBinderInspectPayload(card, ownerId, viewerId, binderMsgId);
            await binderMsg.edit({ content: null, ...inspectPayload, attachments: [] });
        });
        await interaction.editReply({ content: `🔎 **${card.id} • ${card.name}** affichée dans le classeur !`, components: [] });
        return true;
    }

    if (action === 'binback' && interaction.isButton()) {
        const binderMsgId = parts[2];
        const ownerId = parts[3];
        const viewerId = parts[4];
        if (!canControlTcgOwner(interaction.user.id, viewerId) && !canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Ce classeur n'est pas à toi !", flags: 64 });
            return true;
        }
        const state = binderReturnStates.get(binderMsgId) || binderReturnStates.get(interaction.message.id) || {
            ownerId,
            viewerId,
            fromHub: false
        };
        await interaction.deferUpdate();
        await withMarketPanelQueue(interaction.message?.id,async()=>{
            const ownerMember = isSandboxId(state.ownerId)
                ? buildTcgMemberProxy(interaction.member, TCGX_SANDBOX_ID)
                : await interaction.guild.members.fetch(state.ownerId).catch(()=>interaction.member);
            const payload = await buildBinderReplyPayload(ownerMember, state.viewerId, state);
            await interaction.editReply({ content: null, ...payload, attachments: [] });
        });
        return true;
    }

    if (action === 'bpage' && interaction.isButton()) {
        const ownerId = parts[2];
        const viewerId = parts[3];
        const category = parts[4];
        const perPageMode = parts[5];
        const sortMode = parts[6];
        const rarityFilter = parts[7] || 'all';
        const fromHub = parts[8] === '1';
        const ownedMode = normalizeBinderOwnedMode(parts[9]);
        const setNumber = Number(parts[10]) || DEFAULT_SET_NUMBER;

        if (!canControlTcgOwner(interaction.user.id, viewerId) && !canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Ce classeur n'est pas à toi !", flags: 64 });
            return true;
        }

        const uOwner = getOrCreateTcgUser(ownerId);
        const cardsList = getFilteredSortedCards(category, sortMode, uOwner, ownedMode, rarityFilter, setNumber, isSandboxId(ownerId));
        const grid = getBinderGridConfig(perPageMode, cardsList.length);
        const totalPages = Math.max(1, Math.ceil(cardsList.length / grid.perPage));

        const modal = new ModalBuilder()
            .setCustomId(`tcg:bpagesub:${ownerId}:${viewerId}:${category}:${perPageMode}:${sortMode}:${rarityFilter}:${fromHub ? '1' : '0'}:${ownedMode}:${setNumber}`)
            .setTitle('Aller à une page du classeur');
        const input = new TextInputBuilder()
            .setCustomId('page_number')
            .setLabel(`Numéro de page (entre 1 et ${totalPages})`)
            .setPlaceholder(`Ex : 1 à ${totalPages}`)
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
            .setMaxLength(5);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        await interaction.showModal(modal);
        return true;
    }

    if(action==='bfilters'&&interaction.isStringSelectMenu()){
        const [ownerId,viewerId,category,perPageMode,rawPage,sort,rarity,hubFlag,owned,set]=parts.slice(2);
        if(!canControlTcgOwner(interaction.user.id,viewerId)&&!canControlTcgOwner(interaction.user.id,ownerId)){await interaction.reply({content:'Ce classeur n’est pas à toi.',flags:64});return true;}
        const [kind,value]=String(interaction.values[0]).split(':');
        let sortMode=sort,rarityFilter=rarity,ownedMode=normalizeBinderOwnedMode(owned),page=0;
        if(kind==='owned'&&['0','1','2'].includes(value))ownedMode=value;
        else if(kind==='rarity'&&BINDER_RARITY_ORDER.includes(value)){rarityFilter=value;if(value!=='all'&&sortMode==='rarity')sortMode='number';}
        else if(kind==='sort'&&['number','rarity','quantity'].includes(value))sortMode=value;
        else if(kind==='theme'&&['W','B'].includes(value)&&canControlTcgOwner(interaction.user.id,ownerId)){getOrCreateTcgUser(ownerId).theme=value;page=Number(rawPage)||0;tcgBridge.demanderSauvegarde();}
        else {await interaction.reply({content:'Filtre invalide.',flags:64});return true;}
        await interaction.deferUpdate();
        await withMarketPanelQueue(interaction.message?.id,async()=>{
            const owner=isSandboxId(ownerId)?buildTcgMemberProxy(interaction.member,ownerId):await interaction.guild.members.fetch(ownerId).catch(()=>null);
            if(!owner){await interaction.editReply({content:'Membre introuvable.',embeds:[],components:[],attachments:[]});return;}
            const payload=await buildBinderReplyPayload(owner,viewerId,{category,perPageMode,page,sortMode,rarityFilter,ownedMode,fromHub:hubFlag==='1',setNumber:Number(set)||DEFAULT_SET_NUMBER});
            await interaction.editReply({content:null,attachments:[],...payload});
        });return true;
    }
    if ((action === 'bcat' || action === 'bsize' || action === 'bnav' || action === 'brarity' || action === 'bsort' || action === 'bowned' || action === 'btheme' || action === 'bpagesub')) {
        let ownerId, viewerId, category, perPageMode, page, sortMode, rarityFilter, fromHub, ownedMode, setNumber = DEFAULT_SET_NUMBER;

        if (action === 'bcat' && interaction.isStringSelectMenu()) {
            ownerId = parts[2];
            viewerId = parts[3];
            perPageMode = parts[4];
            sortMode = parts[5];
            rarityFilter = parts[6] || 'all';
            fromHub = parts[7] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[8]);
            setNumber = Number(parts[9]) || DEFAULT_SET_NUMBER;
            category = interaction.values[0];
            if (category === 'perso') {
                rarityFilter = 'all';
                ownedMode = '0';
                if (sortMode === 'rarity') sortMode = 'number';
            }
            page = 0;
        } else if (action === 'bsize' && interaction.isButton()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            perPageMode = parts[5];
            sortMode = parts[6];
            rarityFilter = parts[7] || 'all';
            fromHub = parts[8] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[9]);
            setNumber = Number(parts[10]) || DEFAULT_SET_NUMBER;
            page = 0;
        } else if (action === 'bsize' && interaction.isStringSelectMenu()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            sortMode = parts[5];
            rarityFilter = 'all';
            fromHub = parts[6] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[7]);
            perPageMode = interaction.values[0];
            page = 0;
        } else if (action === 'bnav' && interaction.isButton()) {
            const dir = parts[2];
            ownerId = parts[3];
            viewerId = parts[4];
            category = parts[5];
            perPageMode = parts[6];
            page = parseInt(parts[7], 10) || 0;
            sortMode = parts[8];
            rarityFilter = parts[9] || 'all';
            fromHub = parts[10] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[11]);
            setNumber = Number(parts[12]) || DEFAULT_SET_NUMBER;
            if (dir === 'first') page = 0;
            else if (dir === 'prev') page = Math.max(0, page - 1);
            else if (dir === 'next') page = page + 1;
            else if (dir === 'last') page = 999999;
        } else if (action === 'brarity' && interaction.isButton()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            perPageMode = parts[5];
            rarityFilter = parts[6] || 'all';
            sortMode = (rarityFilter !== 'all' && parts[7] === 'rarity') ? 'number' : parts[7];
            fromHub = parts[8] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[9]);
            setNumber = Number(parts[10]) || DEFAULT_SET_NUMBER;
            page = 0;
        } else if (action === 'bsort' && interaction.isButton()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            perPageMode = parts[5];
            page = 0;
            rarityFilter = parts[8] || 'all';
            sortMode = (rarityFilter !== 'all' && parts[7] === 'rarity') ? 'number' : parts[7];
            fromHub = parts[9] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[10]);
            setNumber = Number(parts[11]) || DEFAULT_SET_NUMBER;
        } else if (action === 'bowned' && interaction.isButton()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            perPageMode = parts[5];
            sortMode = parts[6];
            rarityFilter = parts[7] || 'all';
            fromHub = parts[8] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[9]);
            setNumber = Number(parts[10]) || DEFAULT_SET_NUMBER;
            page = 0;
        } else if (action === 'btheme' && interaction.isButton()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            perPageMode = parts[5];
            page = parseInt(parts[6], 10) || 0;
            sortMode = parts[7];
            rarityFilter = parts[8] || 'all';
            fromHub = parts[9] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[10]);
            setNumber = Number(parts[11]) || DEFAULT_SET_NUMBER;
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: "❌ Seul le propriétaire du classeur peut changer son thème Clair/Nuit.", flags: 64 });
                return true;
            }
            const uOwner = getOrCreateTcgUser(ownerId);
            uOwner.theme = uOwner.theme === 'W' ? 'B' : 'W';
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        } else if (action === 'bpagesub' && interaction.isModalSubmit()) {
            ownerId = parts[2];
            viewerId = parts[3];
            category = parts[4];
            perPageMode = parts[5];
            sortMode = parts[6];
            rarityFilter = parts[7] || 'all';
            fromHub = parts[8] === '1';
            ownedMode = normalizeBinderOwnedMode(parts[9]);
            setNumber = Number(parts[10]) || DEFAULT_SET_NUMBER;
            const rawPage = interaction.fields.getTextInputValue('page_number').trim();
            const pageNum = parseInt(rawPage, 10);
            if (!/^\d+$/.test(rawPage) || isNaN(pageNum) || pageNum < 1) {
                await interaction.reply({ content: "❌ Merci d'entrer un numéro de page valide (nombre entier ≥ 1).", flags: 64 });
                return true;
            }
            page = pageNum - 1;
        } else {
            return false;
        }

        if (!canControlTcgOwner(interaction.user.id, viewerId) && !canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: "Ce classeur n'est pas à toi !", flags: 64 });
            return true;
        }

        if (action === 'bpagesub' && !interaction.isFromMessage?.()) {
            await deferReplySilent(interaction);
        } else {
            await interaction.deferUpdate();
        }
        await withMarketPanelQueue(interaction.message?.id,async()=>{
            const ownerMember = isSandboxId(ownerId)
                ? buildTcgMemberProxy(interaction.member, TCGX_SANDBOX_ID)
                : await interaction.guild.members.fetch(ownerId).catch(()=>interaction.member);
            const payload = await buildBinderReplyPayload(ownerMember, viewerId, { setNumber, category, perPageMode, page, sortMode, rarityFilter, ownedMode, fromHub });
            if (action === 'bpagesub' && !interaction.isFromMessage?.()) {
                const msg = await interaction.editReply(payload);
                schedulePanelAutoDelete(msg);
            } else {
                await interaction.editReply({ content: null, ...payload, attachments: [] });
            }
        });
        return true;
    }

    // ----- SÉLECTION & NAVIGATION CARTE (!carte) + CHANGER DE SET + DÉFINIR FLEX -----
    if ((action === 'cartehub' || action === 'cartemissing') && interaction.isButton()) {
        const ownerId = parts[2];
        const page = parseInt(parts[3], 10) || 0;
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await interaction.update({
            content: null,
            ...buildCarteHubPayload(actorMember, interaction.channel, { mode: action === 'cartemissing' ? 'missing' : 'owned', page }),
            files: [],
            attachments: []
        });
        return true;
    }

    if (action === 'cartemissingsel' && interaction.isStringSelectMenu()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const selected = interaction.values[0];
        if (selected.startsWith('__page:')) {
            const nextPage = parseInt(selected.slice('__page:'.length), 10) || 0;
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
            await interaction.update({
                content: null,
                ...buildCarteHubPayload(actorMember, interaction.channel, { mode: 'missing', page: nextPage }),
                files: [],
                attachments: []
            });
            return true;
        }
        const card = cardById.get(selected);
        if (!card) return interaction.reply({ content: "❌ Carte introuvable.", flags: 64 }), true;
        const u = getOrCreateTcgUser(ownerId);
        const payload = (u.cards?.[card.id] || 0) > 0
            ? buildSingleCardPayload(card, ownerId)
            : buildUnownedCardPayload(card, ownerId);
        await interaction.update({ content: null, embeds: [], files: [], attachments: [], ...payload });
        return true;
    }

    if (action === 'cartesearch' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const modal = new ModalBuilder()
            .setCustomId(`tcg:cartemodalsub:${ownerId}`)
            .setTitle('Rechercher une carte RegaDex');
        const input = new TextInputBuilder()
            .setCustomId('carte_query')
            .setLabel('Nom (ex: Epsys Full Art) ou N° (ex: 1-84)')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
            .setMaxLength(80);
        modal.addComponents(new ActionRowBuilder().addComponents(input));
        await interaction.showModal(modal);
        return true;
    }

    if (action === 'cartemodalsub' && interaction.isModalSubmit()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const query = interaction.fields.getTextInputValue('carte_query').trim();
        const u = getOrCreateTcgUser(ownerId);
        const res = resolveCardQuery(query);

        const sendOrUpdate = async (payload) => {
            if (interaction.isFromMessage?.()) {
                await interaction.deferUpdate();
                await interaction.editReply({ content: null, embeds: [], files: [], attachments: [], ...payload });
            } else {
                await interaction.reply({ ...payload, flags: 64 });
            }
        };

        const matches = res.card ? [res.card] : (res.matches || []);

        if (matches.length === 1) {
            const card = matches[0];

            await sendOrUpdate(
                (u.cards?.[card.id] || 0) > 0
                    ? buildSingleCardPayload(card, ownerId)
                    : buildUnownedCardPayload(card, ownerId)
            );
            return true;
        }

        if (matches.length > 1) {
            const menu = new StringSelectMenuBuilder()
                .setCustomId(`tcg:cartesel:${ownerId}`)
                .setPlaceholder('Plusieurs cartes correspondent, choisis...')
                .addOptions(matches.slice(0, 25).map(c => {
                    const qty = u.cards?.[c.id] || 0;

                    return {
                        label: `${qty > 0 ? '' : '🔒 '}${c.id} • ${c.name}`.slice(0, 100),
                        description: `${c.category} • ${c.rarity} • ${qty > 0 ? `Possédée ×${qty}` : 'Non possédée'}`.slice(0, 100),
                        value: c.id
                    };
                }));

            await sendOrUpdate({
                content: `🔎 **${matches.length}** carte(s) correspondent à \`${query}\` :` +
                    (matches.length > 25 ? '\n-# Seuls les 25 premiers résultats sont affichés. Précise ta recherche.' : ''),
                embeds: [],
                components: [
                    new ActionRowBuilder().addComponents(menu),
                    new ActionRowBuilder().addComponents(buildAccueilButton(ownerId), buildCloseButton(ownerId))
                ]
            });
            return true;
        }

        await interaction.reply({
            content: `❌ Aucune carte du catalogue ne correspond à \`${query}\`.`,
            flags: 64
        });
        return true;
    }

    if (action === 'cartesel' && interaction.isStringSelectMenu()) {
        const ownerId = parts[2];
        const currentCardId = parts[3] || null;
        const rawSet = parts[4] || String(DEFAULT_SET_NUMBER);
        const activeSetNumber = rawSet === 'perso' ? 'perso' : (parseInt(rawSet, 10) || DEFAULT_SET_NUMBER);
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;

        const selected = interaction.values[0];
        if (selected.startsWith('__page:') && currentCardId) {
            const nextMenuPage = parseInt(selected.slice('__page:'.length), 10) || 0;
            if (currentCardId === '__hub') {
                const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
                await interaction.update({
                    content: null,
                    ...buildCarteHubPayload(actorMember, interaction.channel, { mode: 'owned', page: nextMenuPage }),
                    files: [],
                    attachments: []
                });
                return true;
            }
            const currentCard = getCardByIdAny(currentCardId);
            if (!currentCard) return true;
            await interaction.update({
                components: buildSingleCardPayload(currentCard, ownerId, { menuPage: nextMenuPage, setNumber: activeSetNumber }).components
            });
            return true;
        }

        const card = getCardByIdAny(selected);
        const u = getOrCreateTcgUser(ownerId);

        if (!card) {
            await interaction.reply({
                content: '❌ Carte introuvable dans le catalogue.',
                flags: 64
            });
            return true;
        }

        const payload = (u.cards?.[card.id] || 0) > 0
            ? buildSingleCardPayload(card, ownerId, {
                setNumber: card.isPerso ? 'perso' : (card.setNumber || activeSetNumber)
            })
            : buildUnownedCardPayload(card, ownerId);

        await interaction.deferUpdate();
        await interaction.editReply({
            content: null,
            embeds: [],
            files: [],
            attachments: [],
            ...payload
        });
        return true;
    }

    if (action === 'cartenav' && interaction.isButton()) {
        const dir = parts[2];
        const currentCardId = parts[3];
        const ownerId = parts[4];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const u = getOrCreateTcgUser(ownerId);
        const currentCard = getCardByIdAny(currentCardId);
        const activeSetNumber = currentCard?.isPerso ? 'perso' : (currentCard?.setNumber || DEFAULT_SET_NUMBER);
        const setOwned = activeSetNumber === 'perso'
            ? persoCatalog.filter(c => (u.cards?.[c.id] || 0) > 0)
            : getSetCatalog(activeSetNumber).filter(c => (u.cards?.[c.id] || 0) > 0);
        const ownedCards = setOwned.length > 0 ? setOwned : getSetCatalog().filter(c => (u.cards?.[c.id] || 0) > 0);
        if (ownedCards.length === 0) {
            await interaction.reply({ content: "🔒 Tu ne possèdes aucune carte dans ton RegaDex !", flags: 64 });
            return true;
        }
        let idx = ownedCards.findIndex(c => c.id === currentCardId);
        if (idx === -1) idx = 0;
        const targetIdx = dir === 'prev'
            ? (idx - 1 + ownedCards.length) % ownedCards.length
            : (idx + 1) % ownedCards.length;
        await interaction.deferUpdate();
        await interaction.editReply({
            content: null,
            ...buildSingleCardPayload(ownedCards[targetIdx], ownerId, { setNumber: activeSetNumber }),
            attachments: []
        });
        return true;
    }

    // Changement de Set (Set 1, Set 2..., Cartes Perso) dans !carte
    if (action === 'carteset' && interaction.isButton()) {
        const rawCurrentSet = parts[2] || String(DEFAULT_SET_NUMBER);
        const ownerId = parts[4];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const u = getOrCreateTcgUser(ownerId);
        const ownedPerso = persoCatalog.filter(c => (u.cards?.[c.id] || 0) > 0);
        const activeSets = getPublicSets();
        const targets = [
            ...activeSets.map(s => ({ key: String(s.number), label: s.name, setNum: s.number })),
            ...(ownedPerso.length > 0 ? [{ key: 'perso', label: 'Cartes Perso', setNum: 'perso' }] : [])
        ];
        if (targets.length <= 1) {
            await interaction.reply({ content: "⏳ Aucun autre Set disponible pour le moment !", flags: 64 });
            return true;
        }
        const curIdx = Math.max(0, targets.findIndex(t => t.key === rawCurrentSet));
        const nextTarget = targets[(curIdx + 1) % targets.length];
        const nextOwned = nextTarget.key === 'perso'
            ? ownedPerso
            : getSetCatalog(nextTarget.setNum).filter(c => (u.cards?.[c.id] || 0) > 0);
        if (nextOwned.length === 0) {
            await interaction.reply({ content: `🔒 Tu ne possèdes encore aucune carte dans **${nextTarget.label}** !`, flags: 64 });
            return true;
        }
        await interaction.deferUpdate();
        await interaction.editReply({
            content: null,
            ...buildSingleCardPayload(nextOwned[0], ownerId, { setNumber: nextTarget.setNum }),
            attachments: []
        });
        return true;
    }

    // ----- PASSER EN HOLO DEPUIS !CARTE / INSPECTER -----
    if (action === 'cardholo' && interaction.isButton()) {
        const cardId = parts[2];
        const ownerId = parts[3];
        const context = parts[4] || 'card';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const card = cardById.get(cardId);
        const holoCard = card?.holoCounterpartId ? cardById.get(card.holoCounterpartId) : null;
        const u = getOrCreateTcgUser(ownerId);

        if (!card || !holoCard || (u.cards?.[card.id] || 0) < 1 || (u.inventory?.holoTransform || 0) < 1) {
            await interaction.reply({ content: "❌ Transformation impossible (carte ou bonus manquant).", flags: 64 });
            return true;
        }

        const qty = u.cards[card.id];
        const warnLast = qty === 1
            ? `\n⚠️ *Attention : tu n'as qu'**1 seule copie** de \`${card.id}\` — elle sera remplacée par la version Holo.*`
            : '';

        const confEmbed = new EmbedBuilder()
            .setColor(RARITY_META[holoCard.rarity]?.color || 0xf1c40f)
            .setTitle('✨ Passer cette carte en Holographique ?')
            .setDescription(
                `**${card.id} • ${card.name}** ➔ **${holoCard.id} • ${holoCard.name}**\n` +
                `🎒 Consomme **1 Transformation Holographique** *(restant après transfo : \`${u.inventory.holoTransform - 1}\`)*` +
                warnLast
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:cardholoconf:${card.id}:${ownerId}:${context}:${interaction.message?.id || ''}`)
                .setLabel('Confirmer')
                .setEmoji('✅')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`tcg:cardholocancel:${ownerId}`)
                .setLabel('Annuler')
                .setEmoji('❌')
                .setStyle(ButtonStyle.Secondary)
        );

        await interaction.reply({ embeds: [confEmbed], components: [row], flags: 64 });
        return true;
    }

    if (action === 'cardholocancel' && interaction.isButton()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        await interaction.update({ content: '❌ Transformation annulée.', embeds: [], components: [] });
        return true;
    }

    if (action === 'cardholoconf' && interaction.isButton()) {
        const cardId = parts[2];
        const ownerId = parts[3];
        const context = parts[4] || 'card';
        const origMsgId = parts[5] || '';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const card = cardById.get(cardId);
        const holoCard = card?.holoCounterpartId ? cardById.get(card.holoCounterpartId) : null;
        const u = getOrCreateTcgUser(ownerId);

        if (!card || !holoCard || (u.cards?.[card.id] || 0) < 1 || (u.inventory?.holoTransform || 0) < 1) {
            await interaction.update({ content: "❌ Transformation impossible (carte ou bonus manquant).", embeds: [], components: [] });
            return true;
        }

        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.reply({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        u.inventory.holoTransform -= 1;
        auditEconomy315('transform',ownerId,{from:card.id,to:holoCard.id});
        u.cards[card.id] -= 1;
        if (u.cards[card.id] <= 0) {
            delete u.cards[card.id];
            if (u.favoriteCardId === card.id) u.favoriteCardId = null;
        }
        u.cards[holoCard.id] = (u.cards[holoCard.id] || 0) + 1; P315.ensure(u).known[holoCard.id]=true;
        const holoMilestones = checkAndGrantCompletionMilestones(ownerId, card.setNumber || DEFAULT_SET_NUMBER);
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        for (const sNum of (holoMilestones.masteredSets || [])) {
            await envoyerMaitreDuSetPantheonTcg(client, interaction.member, sNum).catch(() => {});
        }

        if (origMsgId && interaction.channel) {
            const origMsg = await interaction.channel.messages.fetch(origMsgId).catch(() => null);
            if (origMsg) {
                if (context === 'binspect') {
                    const state = binderReturnStates.get(origMsgId);
                    await origMsg.edit({
                        content: null,
                        ...buildBinderInspectPayload(holoCard, ownerId, state?.viewerId || ownerId, origMsgId),
                        attachments: []
                    }).catch(() => {});
                } else {
                    await origMsg.edit({
                        content: null,
                        ...buildSingleCardPayload(holoCard, ownerId),
                        attachments: []
                    }).catch(() => {});
                }
            }
        }

        const msTxt = holoMilestones.unlocked.length > 0
            ? `\n🏆 **Palier(s) atteint(s) :** ${holoMilestones.unlocked.map(m => `**${m.pct}%** (+${m.reward} pts)`).join(', ')}` +
              `\n💰 **Nouveau solde : ${u.points || 0} points RegaDex**`
            : '';

        await interaction.update({
            content: `✨ **${card.id} • ${card.name}** a évolué en **${holoCard.id} • ${holoCard.name}** ! *(Transformations restantes : \`${u.inventory.holoTransform}\`)*${msTxt}`,
            embeds: [],
            components: []
        });
        return true;
    }

    // ----- PASSER EN NÉGATIVE DEPUIS !CARTE / INSPECTER -----
    if (action === 'cardneg' && interaction.isButton()) {
        const cardId = parts[2];
        const ownerId = parts[3];
        const context = parts[4] || 'card';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const card = cardById.get(cardId);
        const negCard = card?.negativeCounterpartId ? cardById.get(card.negativeCounterpartId) : null;
        const u = getOrCreateTcgUser(ownerId);

        if (!card || !negCard || card.rarity !== 'Full Art' || (u.cards?.[card.id] || 0) < 1 || (u.inventory?.negativeTransform || 0) < 1) {
            await interaction.reply({ content: "❌ Transformation impossible (carte ou bonus manquant).", flags: 64 });
            return true;
        }

        const qty = u.cards[card.id];
        const negOwned = u.cards?.[negCard.id] || 0;
        const warnLast = qty === 1
            ? `\n⚠️ *Attention : tu n'as qu'**1 seule copie** de \`${card.id}\` — elle sera remplacée par sa version Négative.*`
            : '';

        const confEmbed = new EmbedBuilder()
            .setColor(RARITY_META['Négative']?.color || 0x2ecc71)
            .setTitle('🕳️ Passer cette carte en Négative ?')
            .setDescription(
                `**${card.id} • ${card.name}** ➔ 🕳️ **Version Négative**` +
                (negOwned > 0 ? ` *(\`${negCard.id}\`, déjà possédée x${negOwned})*` : '') + `\n` +
                `🎒 Consomme **1 Transformation Négative** *(restant après transfo : \`${u.inventory.negativeTransform - 1}\`)*` +
                warnLast
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`tcg:cardnegconf:${card.id}:${ownerId}:${context}:${interaction.message?.id || ''}`)
                .setLabel('Confirmer')
                .setEmoji('✅')
                .setStyle(ButtonStyle.Success),
            new ButtonBuilder()
                .setCustomId(`tcg:cardholocancel:${ownerId}`)
                .setLabel('Annuler')
                .setEmoji('❌')
                .setStyle(ButtonStyle.Secondary)
        );

        await interaction.reply({ embeds: [confEmbed], components: [row], flags: 64 });
        return true;
    }

    if (action === 'cardnegconf' && interaction.isButton()) {
        const cardId = parts[2];
        const ownerId = parts[3];
        const context = parts[4] || 'card';
        const origMsgId = parts[5] || '';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }
        const card = cardById.get(cardId);
        const negCard = card?.negativeCounterpartId ? cardById.get(card.negativeCounterpartId) : null;
        const u = getOrCreateTcgUser(ownerId);

        if (!card || !negCard || card.rarity !== 'Full Art' || (u.cards?.[card.id] || 0) < 1 || (u.inventory?.negativeTransform || 0) < 1) {
            await interaction.update({ content: "❌ Transformation impossible (carte ou bonus manquant).", embeds: [], components: [] });
            return true;
        }

        const wasNew = (u.cards[negCard.id] || 0) === 0;
        if (!fresh315(interaction.message.id) || !receipt315(u,'confirm:'+action+':'+interaction.message.id)) {
            await interaction.reply({content:'Cette confirmation a expiré ou a déjà été utilisée.',flags:64});return true;
        }
        u.inventory.negativeTransform -= 1;
        auditEconomy315('transform',ownerId,{from:card.id,to:negCard.id});
        u.cards[card.id] -= 1;
        if (u.cards[card.id] <= 0) {
            delete u.cards[card.id];
            if (u.favoriteCardId === card.id) u.favoriteCardId = null;
        }
        u.cards[negCard.id] = (u.cards[negCard.id] || 0) + 1; P315.ensure(u).known[negCard.id]=true;
        const firstDiscoveryPts = await claimFirstDiscovery(ownerId, negCard);
        const negMilestones = checkAndGrantCompletionMilestones(ownerId, card.setNumber || DEFAULT_SET_NUMBER);
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        for (const sNum of (negMilestones.masteredSets || [])) {
            await envoyerMaitreDuSetPantheonTcg(client, interaction.member, sNum).catch(() => {});
        }

        if (origMsgId && interaction.channel) {
            const origMsg = await interaction.channel.messages.fetch(origMsgId).catch(() => null);
            if (origMsg) {
                if (context === 'binspect') {
                    const state = binderReturnStates.get(origMsgId);
                    await origMsg.edit({
                        content: null,
                        ...buildBinderInspectPayload(negCard, ownerId, state?.viewerId || ownerId, origMsgId),
                        attachments: []
                    }).catch(() => {});
                } else {
                    await origMsg.edit({
                        content: null,
                        ...buildSingleCardPayload(negCard, ownerId),
                        attachments: []
                    }).catch(() => {});
                }
            }
        }

        const msTxt = negMilestones.unlocked.length > 0
            ? `\n🏆 **Palier(s) atteint(s) :** ${negMilestones.unlocked.map(m => `**${m.pct}%** (+${m.reward} pts)`).join(', ')}` +
              `\n💰 **Nouveau solde : ${u.points || 0} points RegaDex**`
            : '';

        await interaction.update({
            content: `🕳️ **${card.id} • ${card.name}** a basculé en **${negCard.id} • ${negCard.name}** ! *(Transformations restantes : \`${u.inventory.negativeTransform}\`)*${firstDiscoveryPts > 0 ? `\n🌟 **Première découverte du serveur ! +${firstDiscoveryPts} pts**` : ''}${msTxt}`,
            embeds: [],
            components: []
        });
        envoyerTransfoNegativeTcg(client, interaction.member, card, negCard, wasNew, interaction).catch(() => {});
        return true;
    }

    // ----- QUI A CETTE CARTE EN DOUBLON ? (!carte & Inspecter) -----
    if (action === 'carddups' && interaction.isButton()) {
        const cardId = parts[2];
        const ownerId = parts[3];
        if (!hasTcgRole(interaction.member) && interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: `🔒 Réservé aux membres ayant le rôle <@&${TCG_ROLE_ID}>.`, flags: 64 });
            return true;
        }
        if (isSandboxId(ownerId) && interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
            return true;
        }

        const card = cardById.get(cardId);
        const cardTitle = card
            ? `\`${card.id}\` **${card.name}**`
            : `\`${cardId}\``;

        const dups = getCardDuplicateOwners(cardId, interaction.user.id);
        if (dups.length === 0) {
            await interaction.reply({
                content: `😔 Personne sur le serveur ne possède ${cardTitle} en doublon pour le moment.`,
                flags: 64
            });
            return true;
        }

        const topDups = dups.slice(0, 20);
        await interaction.guild.members.fetch({ user: topDups.map(d => d.uid) }).catch(() => {});
        const lines = topDups.map(d => {
            const m = interaction.guild.members.cache.get(d.uid);
            const name = m ? `**${m.displayName}** (<@${d.uid}>)` : `<@${d.uid}>`;
            return `• ${name} — \`x${d.qty}\` *(${d.extra} doublon${d.extra > 1 ? 's' : ''})*`;
        });

        await interaction.reply({
            content:
                `👥 **Collectionneur·euses ayant ${cardTitle} en doublon (${dups.length}) :**\n` +
                lines.join('\n') +
                (dups.length > 20 ? `\n*...et ${dups.length - 20} autre(s) membre(s)*` : ''),
            flags: 64
        });
        return true;
    }

    // ----- WISHLIST (5 CARTES MAX) -----
    if (action === 'wish') {
        const sub = parts[2];

        // Recherche des propriétaires de doublons de la Wishlist
        if (sub === 'dups' && interaction.isButton()) {
            const ownerId = parts[3];

            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({
                    content: buildTcgOwnerMismatchMessage(interaction),
                    flags: 64
                });
                return true;
            }

            if (!hasTcgRole(interaction.member) && interaction.user.id !== EPSYS_ID) {
                await interaction.reply({
                    content: `🔒 Réservé aux membres ayant le rôle <@&${TCG_ROLE_ID}>.`,
                    flags: 64
                });
                return true;
            }

            const u = getOrCreateTcgUser(ownerId);
            const wishlistIds = getSanitizedWishlist(u);

            if (wishlistIds.length === 0) {
                await interaction.reply({
                    content: '❤️ Ta Wishlist est vide pour le moment.',
                    flags: 64
                });
                return true;
            }

            await interaction.deferReply({
                flags: MessageFlags.Ephemeral
            });

            const results = wishlistIds.map(cardId => ({
                cardId,
                card: cardById.get(cardId),
                owners: getCardDuplicateOwners(
                    cardId,
                    interaction.user.id
                )
            }));

            const memberIds = [...new Set(
                results.flatMap(result =>
                    result.owners.map(owner => owner.uid)
                )
            )];

            // Récupération des membres par lots.
            for (let i = 0; i < memberIds.length; i += 100) {
                await interaction.guild.members.fetch({
                    user: memberIds.slice(i, i + 100)
                }).catch(() => {});
            }

            // Exclure les bots et les anciens membres du serveur.
            for (const result of results) {
                result.owners = result.owners.filter(owner => {
                    const member = interaction.guild.members.cache.get(owner.uid);
                    return member && !member.user.bot;
                });
            }

            const matchedCards = results.filter(
                result => result.owners.length > 0
            ).length;

            const uniqueOwners = new Set(
                results.flatMap(result =>
                    result.owners.map(owner => owner.uid)
                )
            );

            const totalDuplicates = results.reduce(
                (total, result) =>
                    total + result.owners.reduce(
                        (sum, owner) => sum + owner.extra,
                        0
                    ),
                0
            );

            const embed = new EmbedBuilder()
                .setColor(0xe91e63)
                .setTitle('👥 Doublons de ta Wishlist')
                .setDescription(
                    `🔎 **Cartes trouvées :** ${matchedCards}/${wishlistIds.length}\n` +
                    `👤 **Collectionneur·euses :** ${uniqueOwners.size}\n` +
                    `🔁 **Doublons recensés :** ${totalDuplicates}\n\n` +
                    `Voici les membres possédant plusieurs exemplaires des cartes que tu recherches.`
                )
                .setFooter({
                    text: 'RegaDex • Les échanges nécessitent l’accord des propriétaires.'
                })
                .setTimestamp();

            for (const result of results) {
                const { cardId, card, owners } = result;

                const meta = RARITY_META[card?.rarity]
                    || RARITY_META['Commune'];

                const title = card
                    ? `${meta.emoji} ${cardId} — ${card.name}`
                    : `${cardId} — Carte indisponible`;

                const visibleOwners = owners.slice(0, 20);

                const lines = visibleOwners.map(owner =>
                    `• <@${owner.uid}> — **${owner.extra}** doublon${owner.extra > 1 ? 's' : ''}`
                );

                if (owners.length > visibleOwners.length) {
                    lines.push(
                        `*… et ${owners.length - visibleOwners.length} autre(s) membre(s).*`
                    );
                }

                embed.addFields({
                    name: `${title} (${owners.length})`.slice(0, 256),
                    value: lines.length > 0
                        ? lines.join('\n').slice(0, 1024)
                        : '*😔 Aucun doublon trouvé.*',
                    inline: false
                });
            }

            await interaction.editReply({
                embeds: [embed],
                allowedMentions: { parse: [] }
            });

            return true;
        }

        if (sub === 'open' && interaction.isButton()) {
            const ownerId = parts[3];
            const fromHub = parts[4] === '1';
            const fromProfile = parts[5] === '1';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
            await interaction.update({
                content: null,
                files: [],
                attachments: [],
                ...buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile)
            });
            return true;
        }

        if (sub === 'toggle' && interaction.isButton()) {
            const cardId = parts[3];
            const ownerId = parts[4];
            const context = parts[5] || 'card';
            const binderMsgId = parts[6] || null;
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const card = cardById.get(cardId);
            if (!card) {
                await interaction.reply({ content: "❌ Carte introuvable.", flags: 64 });
                return true;
            }
            const u = getOrCreateTcgUser(ownerId);
            u.wishlist = getSanitizedWishlist(u);
            let feedback;
            if (u.wishlist.includes(cardId)) {
                u.wishlist = u.wishlist.filter(id => id !== cardId); P315.syncWishlist(u);
                feedback = `💔 \`${cardId}\` retirée de ta Wishlist.`;
            } else if (u.wishlist.length >= MAX_WISHLIST) {
                await interaction.reply({ content: `⚠️ Ta Wishlist est déjà pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**).`, flags: 64 });
                return true;
            } else {
                u.wishlist.push(cardId); P315.syncWishlist(u);
                feedback = `❤️ \`${cardId}\` ajoutée à ta Wishlist !`;
            }
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();

            if (context === 'card') {
                await interaction.update({ components: buildSingleCardPayload(card, ownerId).components });
            } else if (context === 'unowned') {
                await interaction.update({ components: buildUnownedCardPayload(card, ownerId).components });
            } else if (context === 'binspect') {
                const state = binderReturnStates.get(interaction.message?.id);
                await interaction.update({
                    components: buildBinderInspectPayload(card, ownerId, state?.viewerId || ownerId, binderMsgId || interaction.message?.id).components
                });
            }
            await interaction.followUp({ content: feedback, flags: 64 });
            return true;
        }

        if (sub === 'filter' && interaction.isButton()) {
            const nextFilter = parts[3] || 'missing';
            const ownerId = parts[4];
            const fromHub = parts[5] === '1';
            const fromProfile = parts[6] === '1';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
            await interaction.update({
                content: null,
                files: [],
                attachments: [],
                ...buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile, null, { addPage: 0, addFilter: nextFilter })
            });
            return true;
        }

        if ((sub === 'addsel' || sub === 'addpick') && interaction.isStringSelectMenu()) {
            const ownerId = parts[3];
            const fromHub = parts[4] === '1';
            const fromProfile = parts[5] === '1';
            const addFilter = parts[6] || 'missing';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const selected = interaction.values[0];
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);

            if (selected.startsWith('__page:')) {
                const nextPage = parseInt(selected.slice('__page:'.length), 10) || 0;
                await interaction.update({
                    content: null,
                    files: [],
                    attachments: [],
                    ...buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile, null, { addPage: nextPage, addFilter })
                });
                return true;
            }

            const card = cardById.get(selected);
            if (!card) {
                await interaction.reply({ content: "❌ Carte introuvable.", flags: 64 });
                return true;
            }
            const u = getOrCreateTcgUser(ownerId);
            u.wishlist = getSanitizedWishlist(u);
            if (u.wishlist.includes(card.id)) {
                await interaction.reply({ content: `ℹ️ \`${card.id}\` est déjà dans ta Wishlist.`, flags: 64 });
                return true;
            }
            if (u.wishlist.length >= MAX_WISHLIST) {
                await interaction.reply({ content: `⚠️ Ta Wishlist est déjà pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**).`, flags: 64 });
                return true;
            }
            u.wishlist.push(card.id); P315.syncWishlist(u);
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            await interaction.update({
                content: null,
                files: [],
                attachments: [],
                ...buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile, `❤️ \`${card.id}\` ajoutée à ta Wishlist !`, { addPage: 0, addFilter })
            });
            return true;
        }

        if (sub === 'add' && interaction.isButton()) {
            const ownerId = parts[3];
            const fromHub = parts[4] === '1';
            const fromProfile = parts[5] === '1';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const modal = new ModalBuilder()
                .setCustomId(`tcg:wish:addsub:${ownerId}:${fromHub ? '1' : '0'}:${fromProfile ? '1' : '0'}`)
                .setTitle('Ajouter à ta Wishlist');
            const input = new TextInputBuilder()
                .setCustomId('wish_query')
                .setLabel('Nom (ex: Epsys Full Art) ou N° (ex: 1-84)')
                .setStyle(TextInputStyle.Short)
                .setRequired(true)
                .setMaxLength(80);
            modal.addComponents(new ActionRowBuilder().addComponents(input));
            await interaction.showModal(modal);
            return true;
        }

        if (sub === 'addsub' && interaction.isModalSubmit()) {
            const ownerId = parts[3];
            const fromHub = parts[4] === '1';
            const fromProfile = parts[5] === '1';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const query = interaction.fields.getTextInputValue('wish_query').trim();
            const u = getOrCreateTcgUser(ownerId);
            u.wishlist = getSanitizedWishlist(u);
            const res = resolveCardQuery(query);
            if (!res.card) {
                const matches = (res.matches || []).filter(c => !c.isPerso);
                const pickable = matches.filter(c => !u.wishlist.includes(c.id));

                if (matches.length > 0 && pickable.length === 0) {
                    await interaction.reply({
                        content: 'ℹ️ Toutes les cartes correspondant à cette recherche sont déjà dans ta Wishlist.',
                        flags: 64
                    });
                    return true;
                }

                if (pickable.length > 0 && u.wishlist.length >= MAX_WISHLIST) {
                    await interaction.reply({
                        content: `⚠️ Ta Wishlist est pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**).`,
                        flags: 64
                    });
                    return true;
                }

                if (pickable.length > 0) {
                    const menu = new StringSelectMenuBuilder()
                        .setCustomId(`tcg:wish:addpick:${ownerId}:${fromHub ? '1' : '0'}:${fromProfile ? '1' : '0'}`)
                        .setPlaceholder('Plusieurs cartes correspondent, choisis...')
                        .addOptions(pickable.slice(0, 25).map(c => {
                            const owned = (u.cards?.[c.id] || 0) > 0;

                            return {
                                label: `${owned ? '' : '🔒 '}${c.id} • ${c.name}`.slice(0, 100),
                                description: `${c.rarity} • ${owned ? 'Possédée' : 'Non possédée'} • Ajouter à la Wishlist`.slice(0, 100),
                                value: c.id
                            };
                        }));

                    await interaction.reply({
                        content: `🔎 **${pickable.length}** carte(s) disponibles correspondent à \`${query}\` :` +
                            (pickable.length > 25 ? '\n-# Seuls les 25 premiers résultats sont affichés. Précise ta recherche.' : ''),
                        components: [new ActionRowBuilder().addComponents(menu)],
                        flags: 64
                    });
                    return true;
                }

                await interaction.reply({
                    content: `❌ Aucune carte échangeable trouvée pour \`${query}\`.`,
                    flags: 64
                });
                return true;
            }
            if (res.card.isPerso) {
                await interaction.reply({
                    content: `❌ Les cartes personnalisées (\`${res.card.id}\`) sont **uniques et non échangeables**, impossible de les ajouter à la Wishlist.`,
                    flags: 64
                });
                return true;
            }
            if (u.wishlist.includes(res.card.id)) {
                await interaction.reply({ content: `ℹ️ \`${res.card.id}\` est déjà dans ta Wishlist.`, flags: 64 });
                return true;
            }
            if (u.wishlist.length >= MAX_WISHLIST) {
                await interaction.reply({ content: `⚠️ Ta Wishlist est déjà pleine (**${MAX_WISHLIST}/${MAX_WISHLIST}**).`, flags: 64 });
                return true;
            }
            u.wishlist.push(res.card.id); P315.syncWishlist(u);
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
            const payload = buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile, `❤️ \`${res.card.id}\` ajoutée à ta Wishlist !`);
            if (interaction.isFromMessage?.()) {
                await interaction.update({ content: null, files: [], attachments: [], ...payload });
            } else {
                await interaction.reply({ ...payload, flags: 64 });
            }
            return true;
        }

        if (sub === 'remsel' && interaction.isStringSelectMenu()) {
            const ownerId = parts[3];
            const fromHub = parts[4] === '1';
            const fromProfile = parts[5] === '1';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const cardId = interaction.values[0];
            const u = getOrCreateTcgUser(ownerId);
            u.wishlist = getSanitizedWishlist(u).filter(id => id !== cardId); P315.syncWishlist(u);
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
            await interaction.deferUpdate();
            await interaction.editReply({
                content: null,
                files: [],
                attachments: [],
                ...buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile, `💔 \`${cardId}\` retirée de ta Wishlist.`)
            });
            return true;
        }

        if (sub === 'clear' && interaction.isButton()) {
            const ownerId = parts[3];
            const fromHub = parts[4] === '1';
            const fromProfile = parts[5] === '1';
            if (!canControlTcgOwner(interaction.user.id, ownerId)) {
                await interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 });
                return true;
            }
            const u = getOrCreateTcgUser(ownerId);
            u.wishlist = []; P315.syncWishlist(u);
            if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
            const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
            await interaction.deferUpdate();
            await interaction.editReply({
                content: null,
                files: [],
                attachments: [],
                ...buildWishlistPayload(actorMember, ownerId, fromHub, fromProfile, '🧹 *Wishlist vidée.*')
            });
            return true;
        }
    }

    if (action === 'setflex' && interaction.isButton()) {
        const cardId = parts[2];
        const ownerId = parts[3];
        const context = parts[4] || 'card';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const card = getCardByIdAny(cardId);
        const u = getOrCreateTcgUser(ownerId);
        if (!card || (u.cards?.[card.id] || 0) <= 0) {
            await interaction.reply({ content: "❌ Tu ne possèdes pas cette carte.", flags: 64 });
            return true;
        }
        u.favoriteCardId = card.id;
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();

        if (context === 'booster') {
            const session = boosterSessions.get(interaction.message?.id);
            if (session && session.step < session.cards.length) {
                const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
                const cardPayload = buildBoosterCardEmbed(actorMember, session, session.step);
                await interaction.update({ components: cardPayload.components });
                await interaction.followUp({
                    content: `⭐ Ta carte préférée est maintenant **${card.id} • ${card.name}** ! Tape \`!flex\` pour frimer !`,
                    flags: 64
                });
                return true;
            }
        } else if (context === 'card') {
            const cardPayload = buildSingleCardPayload(card, ownerId);
            await interaction.update({ components: cardPayload.components });
            await interaction.followUp({
                content: `⭐ Ta carte préférée est maintenant **${card.id} • ${card.name}** ! Tape \`!flex\` pour frimer !`,
                flags: 64
            });
            return true;
        } else if (context === 'binspect') {
            const state = binderReturnStates.get(interaction.message?.id);
            const inspectPayload = buildBinderInspectPayload(card, ownerId, state?.viewerId || ownerId, interaction.message?.id);
            await interaction.update({ components: inspectPayload.components });
            await interaction.followUp({
                content: `⭐ Ta carte préférée est maintenant **${card.id} • ${card.name}** ! Tape \`!flex\` pour frimer !`,
                flags: 64
            });
            return true;
        }

        await interaction.reply({
            content: `⭐ Ta carte préférée est maintenant **${card.id} • ${card.name}** ! Tape \`!flex\` pour frimer !`,
            flags: 64
        });
        return true;
    }

    if (action === 'flexpage' && interaction.isButton()) {
        const ownerId = parts[2];
        const page = parseInt(parts[3], 10) || 0;
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const actorMember = buildTcgMemberProxy(interaction.member, ownerId);
        await sendFlexPicker(interaction, actorMember, page);
        return true;
    }

    if (action === 'flexset' && interaction.isStringSelectMenu()) {
        const ownerId = parts[2];
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const card = getCardByIdAny(interaction.values[0]);
        const u = getOrCreateTcgUser(ownerId);
        if (!card || (u.cards[card.id] || 0) <= 0) {
            await interaction.reply({ content: "❌ Tu ne possèdes pas cette carte.", flags: 64 });
            return true;
        }
        u.favoriteCardId = card.id;
        if (!isSandboxId(ownerId)) tcgBridge.demanderSauvegarde();
        await interaction.update({
            content: `⭐ Ta carte préférée est maintenant **${card.id} • ${card.name}** ! Tape \`!flex\` pour frimer !`,
            embeds: [],
            components: [new ActionRowBuilder().addComponents(buildAccueilButton(ownerId), buildCloseButton(ownerId))],
            files: [],
            attachments: []
        });
        return true;
    }

    // ----- CLASSEMENTS (!regadex top / Hub) -----
    if (action === 'top' && interaction.isButton()) {
        const mode = parts[2];
        const ownerId = parts[3];
        const fromHub = parts[4] === '1';
        if (!canControlTcgOwner(interaction.user.id, ownerId)) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        const payload = {
            content: null,
            files: [],
            attachments: [],
            embeds: [buildTopEmbed(interaction.guild, mode)],
            components: buildTopComponents(ownerId, mode, fromHub)
        };
        await interaction.update(payload);
        return true;
    }

    if (action === 'tradepick' && interaction.isUserSelectMenu()) {
        const initiatorId = parts[2];
        if (interaction.user.id !== initiatorId) return interaction.reply({ content: buildTcgOwnerMismatchMessage(interaction), flags: 64 }), true;
        await interaction.deferUpdate();
        const targetMember = await interaction.guild.members.fetch(interaction.values[0]).catch(() => null);
        if (!targetMember || targetMember.user.bot || targetMember.id===initiatorId || !hasTcgRole(targetMember)) { await interaction.followUp({content:'Partenaire indisponible ou non éligible.',flags:64}); return true; }
        await interaction.message.delete().catch(() => {});
        await initiateTradePrompt({reply:payload=>interaction.followUp(payload)}, interaction.member, targetMember);
        return true;
    }

    if (action === 'tconf' && interaction.isButton()) {
        const sub = parts[2];
        const confirmId = parts[3];
        const conf = pendingConfirms.get(confirmId);
        if (!conf) {
            await interaction.reply({ content: "⏳ Cette proposition d'échange a expiré.", flags: 64 });
            return true;
        }

        if (interaction.guildId !== GUILD_ID || conf.accepting) { await interaction.reply({content:'Cette proposition est indisponible ou en cours de traitement.',flags:64}); return true; }
        if (sub === 'pub' || sub === 'talk') {
            if (interaction.user.id !== conf.initiatorId) {
                await interaction.reply({ content: `Seul <@${conf.initiatorId}> peut régler les options du thread.`, flags: 64 });
                return true;
            }
            if (sub === 'pub') {
                conf.isPublic = !conf.isPublic;
                if (!conf.isPublic) conf.canEveryoneTalk = false;
            } else {
                conf.canEveryoneTalk = !conf.canEveryoneTalk;
            }
            await interaction.update(buildTradeConfirmPayload(confirmId, conf));
            return true;
        }

        if (sub === 'decline') {
            if (interaction.user.id !== conf.targetId && interaction.user.id !== conf.initiatorId) {
                await interaction.reply({ content: "Cet échange ne te concerne pas !", flags: 64 });
                return true;
            }
            pendingConfirms.delete(confirmId);
            await interaction.update({ content: `❌ Échange annulé par <@${interaction.user.id}>.`, embeds: [], components: [] });
            return true;
        }

        if (sub === 'accept') {
            if (interaction.user.id !== conf.targetId) {
                await interaction.reply({ content: `Seul <@${conf.targetId}> peut accepter cette proposition !`, flags: 64 });
                return true;
            }
            conf.accepting = true;
            let thread;
            try {
            await interaction.deferUpdate();

            const parentChannel = await client.channels.fetch(TCG_CHANNEL_ID).catch(() => interaction.channel);
            const mA = await interaction.guild.members.fetch(conf.initiatorId).catch(() => null);
            const mB = await interaction.guild.members.fetch(conf.targetId).catch(() => null);
            const nameA = (mA?.displayName || 'Membre1').slice(0, 20);
            const nameB = (mB?.displayName || 'Membre2').slice(0, 20);

            if (!mA || !mB || !hasTcgRole(mA) || !hasTcgRole(mB)) throw Error('Participant non éligible');
            thread = await parentChannel.threads.create({
                name: `🔄 Échange • ${nameA} × ${nameB}`,
                type: ChannelType.PublicThread,
                autoArchiveDuration: 1440
            });

            const data = getStoreData();
            const trade = {
                id: thread.id,
                initiatorId: conf.initiatorId,
                targetId: conf.targetId,
                isPublic: conf.isPublic,
                canEveryoneTalk: conf.isPublic ? conf.canEveryoneTalk : false,
                offers: { [conf.initiatorId]: [], [conf.targetId]: [] },
                lockedOffers: { [conf.initiatorId]: false, [conf.targetId]: false },
                postTradeVotes: { [conf.initiatorId]: null, [conf.targetId]: null },
                tradeCount: 0,
                closed: false,
                lastActivityAt: Date.now(),
                statusMessageId: null
            };
            data.activeTrades[thread.id] = trade;
            tcgBridge.demanderSauvegarde();

            const introMsg = await sendSilent(thread, {
                content: `👋 Bienvenue <@${conf.initiatorId}> et <@${conf.targetId}> dans votre salon d'échange !\n` +
                    ((!trade.isPublic || !trade.canEveryoneTalk) ? `-# 🔒 Thread en mode restreint : les messages des autres membres sont automatiquement supprimés.` : ''),
                ...buildTradeThreadPayload(trade)
            });
            trade.statusMessageId = introMsg.id;
            tcgBridge.demanderSauvegarde();

            pendingConfirms.delete(confirmId);
            await interaction.editReply({
                content: `✅ Échange accepté ! Rendez-vous dans le thread : <#${thread.id}>`,
                embeds: [],
                components: []
            }).catch(console.warn);
            } catch(error) {
                console.warn('[TCG] Acceptation échange :',error);
                if(thread){ const deleted=await thread.delete().then(()=>true).catch(()=>false); if(deleted){delete getStoreData().activeTrades[thread.id];tcgBridge.demanderSauvegarde();} else {pendingConfirms.delete(confirmId);await interaction.editReply({content:'Échange créé mais initialisation incomplète : <#'+thread.id+'>. Utilise !up dans le fil.',embeds:[],components:[]}).catch(()=>{});return true;} }
                conf.accepting=false;
                if(interaction.deferred)await interaction.followUp({content:'Impossible de créer le fil. Réessaie.',flags:64}).catch(()=>{});
            }
            return true;
        }
    }

    // ----- TRADE EN COURS DANS LE THREAD -----
    if (action === 'tr') {
        const sub = parts[2];
        const threadId = parts[3];
        const data = getStoreData();
        const trade = data.activeTrades?.[threadId];
        if (interaction.guildId!==GUILD_ID || interaction.channelId!==threadId || !trade || trade.closed) {
            await interaction.reply({ content: "❌ Cet échange est terminé ou n'existe plus.", flags: 64 });
            return true;
        }

        if (interaction.user.id !== trade.initiatorId && interaction.user.id !== trade.targetId) {
            await interaction.reply({
                content: "❌ Seul.es les deux participant.es de l'échange peuvent utiliser ces contrôles.",
                flags: 64
            });
            return true;
        }

        // Refuser les anciens boutons et menus pendant
        // la finalisation d'un transfert déjà effectué.
        if (trade.finalizing || trade.awaitingPostTradeDecision) {
            await interaction.reply({
                content:
                    '⏳ **Échange en cours de finalisation.**\n' +
                    'Les cartes ont déjà été transférées. ' +
                    'Attends les boutons permettant de continuer ' +
                    'ou de fermer cet échange.',
                flags: 64
            });
            return true;
        }

        if(!require('./trade-control-version.js').validTradeControl(trade,parts,interaction.message?.id,Boolean(interaction.message?.flags?.has(64)))){
            await interaction.reply({content:'Ce contrôle est obsolète. Utilise le panneau actuel de l’échange (ou !up pour le retrouver).',flags:64});
            return true;
        }
        trade.lastActivityAt = Date.now();
        const uid = interaction.user.id;
        const thread = interaction.channel;

        if (sub === 'cancel' && interaction.isButton()) {
            await interaction.deferReply({ flags: MessageFlags.Ephemeral });

            const hadTrades = (trade.tradeCount || 0) >= 1;

            if (hadTrades) {
                const annonceOk = await sendTradeRewardBeforeClose(thread, trade);

                if (!annonceOk) {
                    await interaction.editReply(
                        '⚠️ Impossible d’annoncer les points RegaDex pour le moment. ' +
                        'La fermeture est reportée et pourra être réessayée.'
                    );
                    return true;
                }
            }

            try {
                if (hadTrades) {
                    await thread.setLocked(true);
                    await thread.setArchived(true);
                } else {
                    await thread.delete();
                }

                trade.closed = true;
                delete data.activeTrades[threadId];
                tcgBridge.demanderSauvegarde();

                await interaction.editReply(
                    `✅ Échange annulé par <@${uid}>. Thread fermé.`
                ).catch(() => {});
            } catch (err) {
                console.error(
                    `[RegaDex] Impossible de fermer l'échange ${threadId} :`,
                    err
                );

                trade.lastActivityAt = Date.now() - TRADE_INACTIVITY_MS;
                tcgBridge.demanderSauvegarde();

                await interaction.editReply(
                    '⚠️ La fermeture Discord a échoué. ' +
                    'L’échange reste enregistré pour une nouvelle tentative.'
                ).catch(() => {});
            }

            return true;
        }

        if (sub === 'lock' && interaction.isButton()) {
            trade.lockedOffers[uid] = !trade.lockedOffers[uid];
            trade.unfairConfirm = null;
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildTradeThreadPayload(trade));
            await executeTradeIfBothLocked(thread, trade, client);
            return true;
        }

        if (sub === 'clear' && interaction.isButton()) {
            if (trade.offers[uid].length === 0) {
                await interaction.reply({ content: "Ton offre est déjà vide.", flags: 64 });
                return true;
            }
            trade.offers[uid] = [];
            trade.lockedOffers[trade.initiatorId] = false;
            trade.lockedOffers[trade.targetId] = false;
            trade.unfairConfirm = null;
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildTradeThreadPayload(trade));
            return true;
        }

        if (sub === 'uok' && interaction.isButton()) {
            if (!trade.unfairConfirm || !trade.lockedOffers[trade.initiatorId] || !trade.lockedOffers[trade.targetId]) {
                await interaction.reply({ content: "⏳ Cette demande de confirmation n'est plus active (les offres ont été modifiées ou déverrouillées).", flags: 64 });
                return true;
            }
            trade.unfairConfirm.votes = trade.unfairConfirm.votes || {};
            trade.unfairConfirm.votes[uid] = true;
            if (trade.unfairConfirm.votes[trade.initiatorId] && trade.unfairConfirm.votes[trade.targetId]) {
                await interaction.update({ content: "✅ **Double confirmation validée !** Exécution de l'échange...", embeds: [], components: [] });
                await executeTradeIfBothLocked(thread, trade, client);
                return true;
            }
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildTradeUnfairConfirmPayload(trade));
            return true;
        }

        if (sub === 'ucancel' && interaction.isButton()) {
            trade.unfairConfirm = null;
            trade.lockedOffers[trade.initiatorId] = false;
            trade.lockedOffers[trade.targetId] = false;

            tcgBridge.demanderSauvegarde();

            // Acquitter le clic avant le rafraîchissement
            // du panneau principal de l'échange.
            await interaction.update({
                content:
                    `❌ **Confirmation annulée par <@${uid}>** ` +
                    `*(échange déséquilibré)*. ` +
                    `Les offres ont été déverrouillées.`,
                embeds: [],
                components: []
            });

            await refreshTradePanel(thread, trade);

            return true;
        }


        if (['add','addpage','addmiss','addset'].includes(sub) && interaction.isButton()) {
            const p=buildTradeAddCardEphemeralPayload(trade,uid,sub==='addpage'?Number(parts[4]):0,sub==='addmiss'?Number(parts[4]):Number(parts[5]),sub==='addset'?Number(parts[4]):Number(parts[6]|| (sub==='addmiss'?parts[5]:0)));
            if(sub==='add')await interaction.reply({...p,flags:64});else await interaction.update(p);return true;
        }
        if(sub==='done'&&interaction.isButton()){await interaction.update({content:'Offre enregistrée.',components:[]});return true;}
        if(sub==='addsel'&&interaction.isStringSelectMenu()){
            if(parts[7]!==String(trade.tradeCount||0)){await interaction.reply({content:'Menu obsolète.',flags:64});return true;}
            const ids=interaction.values,u=getOrCreateTcgUser(uid);
            if(!ids.length||new Set(ids).size!==ids.length||trade.offers[uid].length+ids.length>8||ids.some(id=>!cardById.get(id)||cardById.get(id).isPerso||(u.cards[id]||0)<=trade.offers[uid].filter(x=>x===id).length)){await interaction.reply({content:'Sélection indisponible ou limite de 8 cartes atteinte.',flags:64});return true;}
            const last=ids.filter(id=>(u.cards[id]||0)-trade.offers[uid].filter(x=>x===id).length===1);
            trade.offers[uid].push(...ids);trade.lockedOffers[trade.initiatorId]=false;trade.lockedOffers[trade.targetId]=false;trade.unfairConfirm=null;tcgBridge.demanderSauvegarde();
            const p=buildTradeAddCardEphemeralPayload(trade,uid,Number(parts[4]),Number(parts[5]),Number(parts[6]));
            await interaction.update({...p,content:'✅ '+ids.length+' carte(s) ajoutée(s).'+(last.length&&!isTradeFreeModeActive()?' ⚠️ Derniers exemplaires : '+last.join(', '):'')+'\n'+p.content});await refreshTradePanel(thread,trade);return true;
        }
        if(sub==='rem'&&interaction.isButton()){
            if(!trade.offers[uid].length){await interaction.reply({content:'Ton offre est vide.',flags:64});return true;}
            const menu=new StringSelectMenuBuilder().setCustomId('tcg:tr:remsel:'+threadId+':'+(trade.tradeCount||0)).setPlaceholder('Cartes à retirer').setMinValues(1).setMaxValues(trade.offers[uid].length).addOptions(trade.offers[uid].map((id,i)=>({label:(id+' • '+(cardById.get(id)?.name||id)).slice(0,100),value:i+':'+id})));
            const p={content:'Choisis les cartes à retirer.',components:[row315(menu),row315(new ButtonBuilder().setCustomId('tcg:tr:addback:'+threadId+':'+(trade.tradeCount||0)).setLabel('Retour').setStyle(ButtonStyle.Secondary))]};
            if(interaction.message?.flags?.has(64))await interaction.update(p);else await interaction.reply({...p,flags:64});return true;
        }
        if(sub==='addback'&&interaction.isButton()){await interaction.update(buildTradeAddCardEphemeralPayload(trade,uid));return true;}
        if(sub==='remsel'&&interaction.isStringSelectMenu()){
            const selections=interaction.values.map(v=>{const sep=v.indexOf(':');return {idx:Number(v.slice(0,sep)),id:v.slice(sep+1),sep};});
            if(!selections.length||new Set(selections.map(x=>x.idx)).size!==selections.length||selections.some(x=>x.sep<0||!Number.isSafeInteger(x.idx)||x.idx<0||trade.offers[uid][x.idx]!==x.id)){const p=buildTradeAddCardEphemeralPayload(trade,uid);await interaction.update({...p,content:'⚠️ Offre modifiée depuis la sélection.\n'+p.content});return true;}
            for(const x of selections.sort((a,b)=>b.idx-a.idx))trade.offers[uid].splice(x.idx,1);
            trade.lockedOffers[trade.initiatorId]=false;trade.lockedOffers[trade.targetId]=false;trade.unfairConfirm=null;tcgBridge.demanderSauvegarde();
            const p=buildTradeAddCardEphemeralPayload(trade,uid);
            await interaction.update({...p,content:'✅ '+selections.length+' carte(s) retirée(s).\n'+p.content});
            await refreshTradePanel(thread,trade);return true;
        }

        if (sub === 'pts' && interaction.isButton()) {
            const u = getOrCreateTcgUser(uid);
            const curPts = getTradePointOffer(trade, uid);
            const modal = new ModalBuilder()
                .setCustomId(`tcg:tr:ptsmodal:${threadId}:${trade.tradeCount||0}`)
                .setTitle('🪙 Proposer des points RegaDex');
            const input = new TextInputBuilder()
                .setCustomId('points_amount')
                .setLabel(`Montant (0 pour retirer • Solde : ${u.points || 0} pts)`)
                .setStyle(TextInputStyle.Short)
                .setPlaceholder('Ex : 15')
                .setRequired(true);
            if (curPts > 0) input.setValue(String(curPts));
            modal.addComponents(new ActionRowBuilder().addComponents(input));
            await interaction.showModal(modal);
            return true;
        }

        if (sub === 'ptsmodal' && interaction.isModalSubmit()) {
            const rawVal = interaction.fields.getTextInputValue('points_amount').trim();
            if (!/^\d+$/.test(rawVal) || !Number.isSafeInteger(Number(rawVal))) {
                await interaction.reply({ content: '❌ Entre un nombre entier positif valide (ou `0` pour retirer).', flags: 64 });
                return true;
            }
            const amount = parseInt(rawVal, 10);
            const u = getOrCreateTcgUser(uid);
            if (amount > (u.points || 0)) {
                await interaction.reply({
                    content: `❌ Solde insuffisant ! Tu possèdes actuellement **${u.points || 0} pts RegaDex**.`,
                    flags: 64
                });
                return true;
            }
            trade.pointOffers = trade.pointOffers || { [trade.initiatorId]: 0, [trade.targetId]: 0 };
            trade.pointOffers[uid] = amount;
            trade.lockedOffers[trade.initiatorId] = false;
            trade.lockedOffers[trade.targetId] = false;
            trade.unfairConfirm = null;
            tcgBridge.demanderSauvegarde();

            await interaction.reply({
                content: amount === 0
                    ? '🪙 Points retirés de ton offre.'
                    : `🪙 **${amount} point${amount > 1 ? 's' : ''} RegaDex** proposé${amount > 1 ? 's' : ''} dans ton offre !`,
                flags: 64
            });
            await refreshTradePanel(thread, trade);
            return true;
        }

        if (sub === 'search' && interaction.isButton()) {
            const modal = new ModalBuilder()
                .setCustomId(`tcg:tr:modal:${threadId}:${trade.tradeCount||0}:${parts[5]||0}:${parts[6]||0}:${parts[7]||0}`)
                .setTitle('Ajouter une carte par nom ou numéro');
            const input = new TextInputBuilder()
                .setCustomId('card_query')
                .setLabel('Numéro (ex: 1-48, Ø1) ou Nom de carte')
                .setStyle(TextInputStyle.Short)
                .setRequired(true);
            modal.addComponents(new ActionRowBuilder().addComponents(input));
            await interaction.showModal(modal);
            return true;
        }

        if (sub === 'modal' && interaction.isModalSubmit()) {
            if (trade.offers[uid].length >= 8) {
                await interaction.reply({ content: "⚠️ Limite de 8 cartes atteinte.", flags: 64 });
                return true;
            }
            if(parts[4]!==undefined&&parts[4]!==String(trade.tradeCount||0)){await interaction.reply({content:'Ce menu appartient à un échange précédent.',flags:64});return true;}
            const query = interaction.fields.getTextInputValue('card_query');
            const res = resolveCardQuery(query);
            if (res.card?.isPerso) {
                await interaction.reply({
                    content: `❌ Les cartes personnalisées (\`${res.card.id}\`) sont **uniques et non échangeables** !`,
                    flags: 64
                });
                return true;
            }
            const u = getOrCreateTcgUser(uid);

            if (res.card) {
                const already = trade.offers[uid].filter(id => id === res.card.id).length;
                const remainingBefore = (u.cards[res.card.id] || 0) - already;
                if (remainingBefore < 1) {
                    await interaction.reply({ content: `❌ Tu ne possèdes pas d'exemplaire disponible pour cette carte.`, flags: 64 });
                    return true;
                }
                const isLastCopy = remainingBefore === 1;

                trade.offers[uid].push(res.card.id);
                trade.lockedOffers[trade.initiatorId] = false;
                trade.lockedOffers[trade.targetId] = false;
                trade.unfairConfirm = null;

                tcgBridge.demanderSauvegarde();

                const p=buildTradeAddCardEphemeralPayload(trade,uid,Number(parts[5]||0),Number(parts[6]||0),Number(parts[7]||0));
                const warn=isLastCopy&&!isTradeFreeModeActive();
                const payload={...p,content:'✅ **'+res.card.id+' • '+res.card.name+'** ajoutée.'+(warn?'\n⚠️ C’est ton dernier exemplaire.':'')+'\n'+p.content};
                if(interaction.isFromMessage?.()&&interaction.message?.flags?.has(MessageFlags.Ephemeral))await interaction.update(payload);else await interaction.reply({...payload,flags:64});
                await refreshTradePanel(thread,trade);
                if(warn)await sendSilent(thread,'⚠️ **Prévention :** <@'+uid+'> propose son dernier exemplaire de '+res.card.id+' (**'+res.card.name+'**).').catch(()=>{});
                return true;
            }

            const tradableMatches = res.matches.filter(c => {
                if (c.isPerso) return false;
                const already = trade.offers[uid].filter(id => id === c.id).length;
                return (u.cards[c.id] || 0) - already >= 1;
            });
            if (tradableMatches.length === 0) {
                await interaction.reply({ content: `❌ Aucune carte disponible trouvée pour \`${query}\`.`, flags: 64 });
                return true;
            }

            const partnerId = uid === trade.initiatorId ? trade.targetId : trade.initiatorId;
            const uPartner = getOrCreateTcgUser(partnerId);
            const menu = new StringSelectMenuBuilder()
                .setCustomId(`tcg:tr:addsel:${threadId}:0:0:0:${trade.tradeCount||0}`).setMinValues(1).setMaxValues(Math.min(8-trade.offers[uid].length,tradableMatches.length,25))
                .setPlaceholder('Plusieurs cartes trouvées...')
                .addOptions(tradableMatches.slice(0, 25).map(c => {
                    const already = trade.offers[uid].filter(id => id === c.id).length;
                    const rem = (u.cards[c.id] || 0) - already;
                    const missingForPartner = (uPartner.cards?.[c.id] || 0) <= 0;
                    return {
                        label: `${c.id} • ${c.name}`.slice(0, 100),
                        description: `${c.rarity} • x${u.cards[c.id]}${rem === 1 ? ' • ⚠️ Dernière copie' : ''}${missingForPartner ? ' • 🆕 Lui manque' : ''}`.slice(0, 100),
                        value: c.id
                    };
                }));
            const p={content:'🔍 Choisis les cartes à ajouter :',components:[new ActionRowBuilder().addComponents(menu),row315(new ButtonBuilder().setCustomId(`tcg:tr:addback:${trade.id}:${trade.tradeCount||0}`).setLabel('Retour aux cartes').setStyle(ButtonStyle.Secondary))]};if(interaction.isFromMessage?.()&&interaction.message?.flags?.has(MessageFlags.Ephemeral))await interaction.update(p);else await interaction.reply({...p,flags:64});
            return true;
        }
    }

    // ----- POST-ÉCHANGE (ENCHAÎNER OU FERMER) -----
    if (action === 'trpost' && interaction.isButton()) {
        const choice = parts[2];
        const threadId = parts[3];
        const decisionVersion = parts[4];

        const data = getStoreData();
        const trade = data.activeTrades?.[threadId];

        if (!trade || trade.closed) {
            await interaction.reply({
                content: "❌ Ce thread est déjà clôturé.",
                flags: 64
            });
            return true;
        }

        if (
            interaction.user.id !== trade.initiatorId &&
            interaction.user.id !== trade.targetId
        ) {
            await interaction.reply({
                content: "Seul.es les deux participant.es peuvent voter !",
                flags: 64
            });
            return true;
        }

        // Les anciens boutons sans version et ceux
        // d'un échange précédent sont invalides.
        if (
            decisionVersion !== String(trade.tradeCount || 0)
        ) {
            await interaction.reply({
                content:
                    '⏳ **Ce message de décision est obsolète.**\n' +
                    'Utilise les boutons du dernier échange terminé.',
                flags: 64
            });
            return true;
        }

        // Seul le message de décision enregistré
        // peut accepter un vote.
        if (
            !trade.postTradeMessageId ||
            interaction.message.id !== trade.postTradeMessageId
        ) {
            await interaction.reply({
                content:
                    '⏳ Ce panneau de décision est obsolète ou ' +
                    'n’a pas pu être restauré correctement.',
                flags: 64
            });
            return true;
        }

        // Un vote de fin d'échange n'est autorisé
        // que pendant la phase de décision.
        if (
            trade.finalizing ||
            trade.statusMessageId ||
            !trade.postTradeVotes ||
            !['again', 'close'].includes(choice)
        ) {
            await interaction.reply({
                content:
                    '⏳ Ce choix n’est plus disponible. ' +
                    'Utilise les contrôles de l’échange actuel.',
                flags: 64
            });
            return true;
        }

        trade.lastActivityAt = Date.now();
        trade.postTradeVotes[interaction.user.id] = choice;
        tcgBridge.demanderSauvegarde();

        const vA = trade.postTradeVotes[trade.initiatorId];
        const vB = trade.postTradeVotes[trade.targetId];

        if (vA === 'again' && vB === 'again') {
            // Bloquer les autres interactions pendant
            // la création du nouveau panneau.
            trade.finalizing = true;
            tcgBridge.demanderSauvegarde();

            try {
                // Acquitter l'interaction sans supprimer
                // immédiatement les boutons existants.
                await interaction.deferUpdate();

                // Préparer le nouvel échange.
                trade.offers = {
                    [trade.initiatorId]: [],
                    [trade.targetId]: []
                };

                trade.pointOffers = {
                    [trade.initiatorId]: 0,
                    [trade.targetId]: 0
                };

                trade.lockedOffers = {
                    [trade.initiatorId]: false,
                    [trade.targetId]: false
                };

                trade.unfairConfirm = null;

                // Créer le panneau avant de désactiver
                // les anciens boutons de décision.
                const panel = await sendSilent(
                    interaction.channel,
                    buildTradeThreadPayload(trade)
                );

                trade.statusMessageId = panel.id;

                trade.postTradeVotes = {
                    [trade.initiatorId]: null,
                    [trade.targetId]: null
                };

                tcgBridge.demanderSauvegarde();

                // Le nouveau panneau existe :
                // les anciens boutons peuvent être retirés.
                await interaction.editReply({
                    content: '🔄 **Nouvel échange lancé !**',
                    embeds: [],
                    components: []
                }).catch(err => {
                    console.error(
                        '[RegaDex] Impossible de désactiver les anciens boutons de décision :',
                        err
                    );
                });

            } catch (err) {
                console.error(
                    `[RegaDex] Impossible de lancer le nouvel échange dans ${threadId} :`,
                    err
                );

                // Si aucun nouveau panneau n'a été créé,
                // restaurer une phase de décision utilisable.
                if (!trade.statusMessageId) {
                    trade.postTradeVotes = {
                        [trade.initiatorId]: null,
                        [trade.targetId]: null
                    };

                    tcgBridge.demanderSauvegarde();

                    try {
                        if (interaction.deferred || interaction.replied) {
                            await interaction.editReply(
                                buildPostTradeDecisionPayload(trade)
                            );
                        } else {
                            await interaction.reply({
                                content:
                                    '❌ Impossible de relancer l’échange. ' +
                                    'Réessaie avec les boutons de décision.',
                                flags: 64
                            });
                        }
                    } catch (restoreError) {
                        console.error(
                            '[RegaDex] Impossible de restaurer les boutons de décision :',
                            restoreError
                        );
                    }
                }

            } finally {
                trade.finalizing = false;
                tcgBridge.demanderSauvegarde();
            }

            return true;
        }

        if (vA === 'close' && vB === 'close') {
            await interaction.deferUpdate();

            const hadTrades = (trade.tradeCount || 0) >= 1;

            if (hadTrades) {
                const annonceOk = await sendTradeRewardBeforeClose(
                    interaction.channel,
                    trade
                );

                if (!annonceOk) {
                    await interaction.followUp({
                        content:
                            '⚠️ Impossible d’annoncer les points RegaDex. ' +
                            'La fermeture est reportée pour permettre une nouvelle tentative.',
                        flags: MessageFlags.Ephemeral
                    }).catch(() => {});

                    return true;
                }
            }

            try {
                if (hadTrades) {
                    await interaction.channel.setLocked(true);
                    await interaction.channel.setArchived(true);
                } else {
                    await interaction.channel.delete();
                }

                trade.closed = true;
                delete data.activeTrades[threadId];
                tcgBridge.demanderSauvegarde();

                if (hadTrades) {
                    await interaction.editReply({
                        content:
                            '🔒 **Les deux membres ont validé la fermeture.** ' +
                            'Le thread est désormais verrouillé et archivé.',
                        embeds: [],
                        components: []
                    }).catch(() => {});
                }
            } catch (err) {
                console.error(
                    `[RegaDex] Impossible de fermer l'échange ${threadId} :`,
                    err
                );

                trade.lastActivityAt = Date.now() - TRADE_INACTIVITY_MS;
                tcgBridge.demanderSauvegarde();

                await interaction.followUp({
                    content:
                        '⚠️ La fermeture du thread a échoué. ' +
                        'L’échange reste enregistré pour une nouvelle tentative.',
                    flags: MessageFlags.Ephemeral
                }).catch(() => {});
            }

            return true;
        }

        await interaction.update(buildPostTradeDecisionPayload(trade));
        return true;
    }

    // ----- !TCGOPENLAST (EPSYS-ONLY) -----
    if (action === 'ol') {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: "Réservé à Epsys 😌", flags: 64 });
            return true;
        }
        const sub = parts[2];
        const list = getStoreData().recentOpenings || [];

        if (sub === 'sel' && interaction.isStringSelectMenu()) {
            const idx = parseInt(interaction.values[0], 10);
            const entry = list[idx];
            if (!entry) {
                await interaction.reply({ content: "❌ Ouverture introuvable.", flags: 64 });
                return true;
            }
            await interaction.update(buildOpenLastDetailPayload(entry, idx, interaction.guild));
            return true;
        }

        if (sub === 'back' && interaction.isButton()) {
            await interaction.update({ ...buildOpenLastListPayload(interaction.guild), files: [], attachments: [] });
            return true;
        }

        if (sub === 'img' && interaction.isButton()) {
            const idx = parseInt(parts[3], 10);
            const entry = list[idx];
            if (!entry) {
                await interaction.reply({ content: "❌ Ouverture introuvable.", flags: 64 });
                return true;
            }
            await interaction.deferUpdate();
            const cardsObj = (entry.cards || []).map(c => cardById.get(c.id)).filter(Boolean);
            if (cardsObj.length === 0) return true;
            const flags = (entry.cards || []).map(c => Boolean(c.isNew));
            const buffer = await renderBoosterRecapCanvas(cardsObj, flags, 'B', Boolean(entry.isGodPack), cardsObj[0]?.setNumber || DEFAULT_SET_NUMBER);
            const detail = buildOpenLastDetailPayload(entry, idx, interaction.guild);
            detail.embeds[0].setImage('attachment://recap_openlast.jpg');
            detail.files = [new AttachmentBuilder(buffer, { name: 'recap_openlast.jpg' })];
            await interaction.editReply(detail);
            return true;
        }
    }

    // ----- !TCGPULLCHANCE (EPSYS-ONLY) -----
    if (action === 'pc') {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: "Réservé à Epsys 😌", flags: 64 });
            return true;
        }
        const sub = parts[2];
        const sessionId = parts[3];
        const session = pullChanceSessions.get(sessionId);
        if (!session || Date.now() >= (session.createdAt || 0) + 3600000) {
            pullChanceSessions.delete(sessionId);
            await interaction.reply({ content: "⏳ Session `!tcgpullchance` expirée. Relance la commande.", flags: 64 });
            return true;
        }
        const data = getStoreData();

        if (sub === 'role' && interaction.isButton()) {
            session.targetKey = PULL_BOOST_ROLE_KEY;
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
        if (sub === 'user' && interaction.isUserSelectMenu()) {
            session.targetKey = interaction.values[0];
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
        if (sub === 'cpage' && interaction.isButton()) {
            session.cardPage = parseInt(parts[4], 10) || 0;
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
        if (sub === 'card' && interaction.isStringSelectMenu()) {
            const val = interaction.values[0];
            if (val !== 'none') session.cardId = val;
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
        if (sub === 'mult' && interaction.isStringSelectMenu()) {
            const rawVal = interaction.values[0];
            if (
                rawVal === PULL_BOOST_GUARANTEED ||
                rawVal === PULL_BOOST_ONCE ||
                rawVal === PULL_BOOST_TRIPLE
            ) {
                session.mult = rawVal;
            } else {
                const mVal = parseInt(rawVal, 10);
                if (!isNaN(mVal) && mVal >= 1) session.mult = mVal;
            }
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }

        if (sub === 'apply' && interaction.isButton()) {
            if (!session.targetKey || !session.cardId) {
                await interaction.reply({
                    content: "❌ Choisis une cible et une carte.",
                    flags: 64
                });
                return true;
            }

            if (session.mult === PULL_BOOST_ONCE && session.targetKey === PULL_BOOST_ROLE_KEY) {
                await interaction.reply({
                    content: "❌ Pour garantir une carte au prochain booster, sélectionne d'abord un membre précis dans le menu « Ou choisir un·e membre spécifique... », puis clique à nouveau sur « Garantir au prochain booster ».",
                    flags: 64
                });
                return true;
            }

            if (!data.pullBoosts) data.pullBoosts = {};
            if (
                session.mult !== PULL_BOOST_GUARANTEED &&
                session.mult !== PULL_BOOST_ONCE &&
                session.mult !== PULL_BOOST_TRIPLE &&
                session.mult <= 1
            ) {
                if (data.pullBoosts[session.targetKey]) {
                    delete data.pullBoosts[session.targetKey][session.cardId];
                    if (Object.keys(data.pullBoosts[session.targetKey]).length === 0) {
                        delete data.pullBoosts[session.targetKey];
                    }
                }
            } else {
                if (!data.pullBoosts[session.targetKey]) data.pullBoosts[session.targetKey] = {};
                data.pullBoosts[session.targetKey][session.cardId] = session.mult;
            }
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
        if (sub === 'clear' && interaction.isButton()) {
            if (session.targetKey && data.pullBoosts?.[session.targetKey]) {
                delete data.pullBoosts[session.targetKey];
                tcgBridge.demanderSauvegarde();
            }
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
        if (sub === 'clearall' && interaction.isButton()) {
            data.pullBoosts = {};
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildPullChancePayload(sessionId, session, interaction.guild));
            return true;
        }
    }

    // ----- !TCGPUNITION (EPSYS-ONLY) -----
    if (action === 'pun') {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: "Réservé à Epsys 😌", flags: 64 });
            return true;
        }
        const sub = parts[2];
        const sessionId = parts[3];
        const session = punitionSessions.get(sessionId);
        if (!session || Date.now() >= (session.createdAt || 0) + 3600000) {
            punitionSessions.delete(sessionId);
            await interaction.reply({ content: "⏳ Session `!tcgpunition` expirée. Relance la commande.", flags: 64 });
            return true;
        }
        const data = getStoreData();
        if (!data.pullPunishments) data.pullPunishments = {};

        if (sub === 'user' && interaction.isUserSelectMenu()) {
            const chosenId = interaction.values[0];
            const chosenMember = await interaction.guild.members.fetch(chosenId).catch(() => null);
            if (chosenMember?.user?.bot) {
                await interaction.reply({ content: "❌ Impossible de cibler un bot.", flags: 64 });
                return true;
            }
            session.targetUserId = chosenId;
            await interaction.update(buildPunitionPayload(sessionId, session, interaction.guild));
            return true;
        }

        if (sub === 'rar' && interaction.isButton()) {
            const code = parts[4];
            const info = PUNITION_RARITIES.find(r => r.code === code);
            if (!session.targetUserId || !info) return true;
            const userMap = data.pullPunishments[session.targetUserId] || {};
            const current = typeof userMap[info.rarity] === 'number' ? userMap[info.rarity] : 1;
            const idx = PUNITION_LEVELS.indexOf(current);
            const next = PUNITION_LEVELS[(idx === -1 ? 0 : idx + 1) % PUNITION_LEVELS.length];

            if (next >= 1) {
                delete userMap[info.rarity];
            } else {
                userMap[info.rarity] = next;
            }
            if (Object.keys(userMap).length === 0) {
                delete data.pullPunishments[session.targetUserId];
            } else {
                data.pullPunishments[session.targetUserId] = userMap;
            }
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildPunitionPayload(sessionId, session, interaction.guild));
            return true;
        }

        if ((sub === 'all5' || sub === 'all0') && interaction.isButton()) {
            if (!session.targetUserId) return true;
            const val = sub === 'all0' ? 0 : 0.2;
            const userMap = {};
            for (const r of PUNITION_RARITIES) userMap[r.rarity] = val;
            data.pullPunishments[session.targetUserId] = userMap;
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildPunitionPayload(sessionId, session, interaction.guild));
            return true;
        }

        if (sub === 'clear' && interaction.isButton()) {
            if (session.targetUserId && data.pullPunishments[session.targetUserId]) {
                delete data.pullPunishments[session.targetUserId];
                tcgBridge.demanderSauvegarde();
            }
            await interaction.update(buildPunitionPayload(sessionId, session, interaction.guild));
            return true;
        }

        if (sub === 'clearall' && interaction.isButton()) {
            data.pullPunishments = {};
            tcgBridge.demanderSauvegarde();
            await interaction.update(buildPunitionPayload(sessionId, session, interaction.guild));
            return true;
        }
    }

    // ----- GESTION DES PROXIES (EPSYS-ONLY) -----
    if(action==='proxy'&&(interaction.isStringSelectMenu()||interaction.isButton())){
        if(interaction.user.id!==EPSYS_ID){await interaction.reply({content:'Réservé à Epsys 😌',flags:64});return true;}
        const sub=parts[2];
        await interaction.deferUpdate();
        const edit=payload=>interaction.editReply({attachments:[],...payload});
        if(['home','market','formats','purge','purgeMarket'].includes(sub)){await edit(proxyDashboardPayload(sub));return true;}
        if(sub==='ram'){clearProxyMemory();await edit(proxyDashboardPayload('home','✅ Cache RAM et fonds statiques vidés. Les proxies sur disque sont conservés.'));return true;}
        if(sub==='confirmmarket'||sub==='confirmall'){
            const result=purgeProxyFiles(sub==='confirmmarket');
            await edit(proxyDashboardPayload('home',result?'🧹 '+result.removed+' dossier(s) supprimé(s)'+(result.failed?' · '+result.failed+' échec(s)':''):'⏳ Des proxies sont en cours de lecture ou de génération. Réessaie après leur traitement.'));
            return true;
        }
        if(sub==='run'||sub==='gen'){
            const scope=sub==='gen'?interaction.values?.[0]:['set','market'].includes(parts[3])&&parts.length>=6&&/^\d+$/.test(parts[4]||'')?parts[3]+':'+parts[4]:parts[3];
            // Les anciens boutons restent compatibles.
            if(!validProxyScope(scope)){await edit(proxyDashboardPayload('home','❌ Périmètre inconnu.'));return true;}
            if(proxyWarmupRunning){await interaction.followUp({content:'⏳ Une génération est déjà en cours.',flags:64});return true;}
            await runProxyWarmup(scope,proxyScopeLabel(scope),payload=>edit(payload).catch(()=>{}));
            return true;
        }
        await edit(proxyDashboardPayload());return true;
    }

    // ----- !TCGPERSO VISUALISEUR ADMIN (EPSYS-ONLY) -----
    if (action === 'persoview') {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: "Réservé à Epsys 😌", flags: 64 });
            return true;
        }
        const sub = parts[2];

        if (sub === 'sel' && interaction.isStringSelectMenu()) {
            const cardId = interaction.values[0];
            await interaction.deferUpdate();
            await interaction.editReply({ content: null, ...buildPersoAdminPayload(cardId, 0, interaction.guild), attachments: [] });
            return true;
        }

        if (sub === 'card' && interaction.isButton()) {
            const dir = parts[3];
            const currentId = parts[4];
            if (persoCatalog.length === 0) {
                await interaction.update({ content: null, ...buildPersoAdminPayload(null, 0, interaction.guild), attachments: [] });
                return true;
            }
            let idx = persoCatalog.findIndex(c => c.id === currentId);
            if (idx === -1) idx = 0;
            const nextIdx = dir === 'prev'
                ? (idx - 1 + persoCatalog.length) % persoCatalog.length
                : (idx + 1) % persoCatalog.length;
            await interaction.deferUpdate();
            await interaction.editReply({ content: null, ...buildPersoAdminPayload(persoCatalog[nextIdx].id, 0, interaction.guild), attachments: [] });
            return true;
        }

        if (sub === 'page' && interaction.isButton()) {
            const targetPage = parseInt(parts[3], 10) || 0;
            const firstOfPage = persoCatalog[targetPage * 25]?.id || null;
            await interaction.deferUpdate();
            await interaction.editReply({ content: null, ...buildPersoAdminPayload(firstOfPage, targetPage, interaction.guild), attachments: [] });
            return true;
        }

        if (sub === 'rescan' && interaction.isButton()) {
            const currentPage = parseInt(parts[3], 10) || 0;
            const currentId = parts[4] === 'none' ? null : parts[4];
            await interaction.deferUpdate();
            await scanSet1Cards(client);
            await interaction.editReply({ content: null, ...buildPersoAdminPayload(currentId, currentPage, interaction.guild), attachments: [] });
            return true;
        }
    }

    return false;
}

function sampleGuaranteedCards315(pool, count, random = Math.random) {
    const shuffled = [...pool];
    for (let i = 0; i < Math.min(count, shuffled.length); i++) {
        const j = i + Math.floor(random() * (shuffled.length - i));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, count);
}

function addTcgPointsFromRoulette(userId, points, member) {
    if (!member || member.id !== userId || !hasTcgRole(member) || !Number.isSafeInteger(points) || points <= 0) {
        return { applied: false, balance: null };
    }

    const u = getOrCreateTcgUser(userId);
    P315.credit(u, points);
    tcgBridge.demanderSauvegarde();

    return { applied: true, balance: u.points };
}

function addTcgGemsFromRoulette(userId, amount, member) {
    if (!member || member.id !== userId || !hasTcgRole(member) || !Number.isSafeInteger(amount) || amount <= 0) {
        return { applied: false, balance: null };
    }
    const u = getOrCreateTcgUser(userId);
    u.gems = (Number(u.gems) || 0) + amount;
    P315.stat(u, 'gemsGained', amount);
    tcgBridge.demanderSauvegarde();
    return { applied: true, balance: u.gems };
}

function addTcgBoostersFromRoulette(userId, qty, member) {
    if (!member || member.id !== userId || !hasTcgRole(member) || !Number.isSafeInteger(qty) || qty <= 0) return false;
    const u = getOrCreateTcgUser(userId);
    u.inventory.booster = (u.inventory.booster || 0) + qty;
    tcgBridge.demanderSauvegarde();
    return true;
}

function reduceTcgBoosterCooldown(userId, reductionMs = 3 * 60 * 60 * 1000, member = null) {
    if (!Number.isSafeInteger(reductionMs) || reductionMs <= 0) return { applied: false, invalid: true };
    if (member && (member.id !== userId || !hasTcgRole(member))) {
        return { applied: false, noRole: true };
    }

    const u = getOrCreateTcgUser(userId);
    const maxFree = getMaxFreeBoosters(u);

    if (u.freeBoosters >= maxFree) {
        return {
            applied: false,
            alreadyFull: true,
            freeBoosters: u.freeBoosters,
            maxFree
        };
    }

    const freeBefore = u.freeBoosters;

    u.lastFreeRechargeAt = (u.lastFreeRechargeAt || Date.now()) - Math.max(0, reductionMs);

    syncFreeBoosters(u);
    tcgBridge.demanderSauvegarde();

    if (getStoreData().notifs?.[userId]) {
        armerNotifBooster(userId, tcgBridge.client);
    }

    return {
        applied: true,
        alreadyFull: false,
        grantedFree: u.freeBoosters > freeBefore,
        freeBoosters: u.freeBoosters,
        maxFree,
        nextAt: getNextBoosterTimestamp(u)
    };
}

const recompensesMinijeuxEnCours = new Set();

async function attribuerPointsMinijeuInterne(client, userIds, points = 2, rewardKey = null, gems = 0) {
    if (!Number.isSafeInteger(gems) || gems < 0) throw new Error('Récompense gemmes mini-jeu invalide');
    if (!Number.isSafeInteger(points) || points<0) throw new Error('Récompense points mini-jeu invalide');
    if (!Array.isArray(userIds) || userIds.length === 0) return [];

    const c = client || tcgBridge.client;

    if (!c) {
        throw new Error(
            '[RegaDex] Attribution mini-jeu impossible : client Discord absent.'
        );
    }

    const guild = c.guilds.cache.get(GUILD_ID)
        || await c.guilds.fetch(GUILD_ID);

    if (!guild) {
        throw new Error(
            '[RegaDex] Attribution mini-jeu impossible : serveur introuvable.'
        );
    }

    const data = getStoreData();

    if (
        !data.minigameRewardLedger ||
        typeof data.minigameRewardLedger !== 'object' ||
        Array.isArray(data.minigameRewardLedger)
    ) {
        data.minigameRewardLedger = {};
    }

    const rewarded = [];
    rewarded.balances = {};
    rewarded.gemBalances = {};
    rewarded.confirmed = [];

    // Si un gagnant provoque une erreur après le crédit
    // des précédents, conserver leurs crédits et leurs
    // clés anti-doublons dans une sauvegarde immédiate.
    let erreurAttribution = null;
    let creditDejaInscrit=false;

    try {
        for (const uid of [...new Set(userIds)]) {
        const operationId = rewardKey ? `${rewardKey}:${uid}` : null;
        if(operationId&&data.minigameRewardLedger[operationId]){
            creditDejaInscrit=true;
            const entry=data.minigameRewardLedger[operationId];
            if(entry.points===points&&(entry.gems||0)===gems)rewarded.confirmed.push(uid);
        }

        if (
            operationId &&
            (
                data.minigameRewardLedger[operationId] ||
                recompensesMinijeuxEnCours.has(operationId)
            )
        ) {
            continue;
        }

        if (operationId) recompensesMinijeuxEnCours.add(operationId);

        try {
            let member = guild.members.cache.get(uid);

            if (!member) {
                try {
                    member = await guild.members.fetch(uid);
                } catch (error) {
                    // Un membre ayant réellement quitté le serveur
                    // n'est plus éligible. Les autres erreurs doivent
                    // déclencher une reprise ultérieure.
                    if (error?.code === 10007) {
                        continue;
                    }

                    throw error;
                }
            }

            if (isSandboxId(uid) || !member || member.user?.bot || !hasTcgRole(member)) continue;

            const u = getOrCreateTcgUser(uid);
            P315.credit(u, points);
            if (gems > 0) {
                u.gems = (Number(u.gems) || 0) + gems;
                P315.stat(u, 'gemsGained', gems);
            }

            if (operationId) {
                data.minigameRewardLedger[operationId] = {
                    userId: uid,
                    points,
                    gems,
                    timestamp: Date.now()
                };
            }

            rewarded.push(uid);
            rewarded.confirmed.push(uid);
            progress315(uid, u, [{type:'minigame',amount:1}]);
            rewarded.balances[uid] = u.points;
            rewarded.gemBalances[uid] = u.gems;
            } finally {
                if (operationId) {
                    recompensesMinijeuxEnCours.delete(operationId);
                }
            }
        }
    } catch (error) {
        erreurAttribution = error;

        console.error(
            '[RegaDex] Attribution mini-jeu interrompue après ' +
            `${rewarded.length} crédit(s) :`,
            error
        );
    }

    if (rewarded.length > 0 || creditDejaInscrit) {
        tcgBridge.demanderSauvegarde();

        // Sauvegarder ensemble les soldes et le registre
        // anti-doublons, même après une attribution partielle.
        try {
            await tcgBridge.saveAll();
        } catch (error) {
            console.error(
                '[RegaDex] Sauvegarde immédiate des récompenses mini-jeux échouée :',
                error
            );

            if (erreurAttribution) {
                console.error(
                    '[RegaDex] L’attribution partielle et sa sauvegarde ' +
                    'ont toutes deux échoué.',
                    erreurAttribution
                );
            }

            throw error;
        }
    }

    // Les gagnants déjà crédités sont sauvegardés.
    // L'erreur remonte ensuite au Pendu pour permettre
    // une reprise des joueurs qui n'ont pas été crédités.
    if (erreurAttribution) {
        throw erreurAttribution;
    }

    return rewarded;
}

// Sérialiser toute l'attribution, sauvegarde incluse : deux appels
// concurrents ne peuvent plus créditer le même rewardKey avant
// confirmation de la première sauvegarde.
let fileAttributionsMinijeux = Promise.resolve();

function grantMinigameTcgPoints(client, userIds, points = 2, rewardKey = null, gems = 0) {
    const operation = fileAttributionsMinijeux
        .catch(() => {})
        .then(() => attribuerPointsMinijeuInterne(client, userIds, points, rewardKey, gems));
    fileAttributionsMinijeux = operation.catch(() => {});
    return operation;
}

function isPlayEligibleCard(card, allowFullArt = false) {
    return Boolean(
        card?.filePath &&
        !card.isPerso &&
        !card.isHolo &&
        !card.isNegative &&
        !card.isSecret &&
        card.rarity !== 'Secrète' &&
        card.id !== '1-42' && // Hein : exclue de tous les mini-jeux.
        (allowFullArt || card.rarity !== 'Full Art') &&
        card.rarity !== 'Négative'
    );
}

function getPlayCatalog(allowFullArt = false) {
    // Les mini-jeux publics et !playx restent limités aux Sets publics.
    return getPublicSets().flatMap(set => getSetCatalog(set.number))
        .filter(card => isPlayEligibleCard(card, allowFullArt))
        .map(card => ({
            id: card.id,
            name: card.name,
            baseName: card.baseName,
            numCode: card.numCode,
            rarity: card.rarity,
            category: card.category,
            setNumber: card.setNumber,
            setLabel: getSetConfig(card.setNumber || DEFAULT_SET_NUMBER).shortName,
            filePath: card.filePath
        }));
}

function getPlayCards(userId) {
    const inventory = tcgBridge.getTcgData()?.users?.[userId]?.cards;
    if (!inventory) return [];
    return Object.keys(inventory)
        .filter(id => inventory[id] > 0)
        .map(getCardByIdAny)
        .filter(card=>isPlayEligibleCard(card)&&isSetPublic(card.setNumber))
        .sort((a, b) => a.sortIndex - b.sortIndex)
        .map(card => ({
            id: card.id,
            name: card.name,
            baseName: card.baseName,
            numCode: card.numCode,
            filePath: card.filePath,
            rarity: card.rarity,
            category: card.category,
            setNumber: card.setNumber,
            setLabel: card.setNumber ? getSetConfig(card.setNumber).shortName : 'Cartes Perso'
        }));
}

async function renderPlayBinder(viewer, requestedSet, page, theme, perPageMode = '18',category='complet',rarityFilter='all') {
    const sets = getPublicSets().map(set => ({ id: set.number, name: set.name }));
    const selected = sets.find(set => set.id === requestedSet) || sets[0];
    const set = selected?.id || DEFAULT_SET_NUMBER;
    const allowedSizes = ['4', '8', '18', '36'];
    const safeSize = allowedSizes.includes(String(perPageMode)) ? String(perPageMode) : '18';
    const cards = Object.fromEntries(getSetCatalog(set).filter(card=>isPlayEligibleCard(card)&&isSetPublic(card.setNumber)).map(card => [card.id, 1]));
    const rendered = await renderBinderCanvas(viewer, { cards, theme }, { setNumber: set, perPageMode: safeSize, page, playOnly: true,category,rarityFilter });
    return {
        buffer: rendered.buffer,
        page: rendered.safePage,
        totalPages: rendered.totalPages,
        perPageMode: safeSize,
        set,
        setName: getSetConfig(set).name,
        sets
    };
}

// Read-only collection export for the owner dashboard; no paths or image data.
function dashboardCollection315(userId) {
    const u=tcgBridge.getTcgData()?.users?.[userId];
    if(!u||!u.cards||!cardCatalog.length)return null;
    const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(id);
    const entries=[...cardCatalog,...persoCatalog.filter(c=>Object.hasOwn(u.cards,c.id))];
    if(entries.length>1200)return null;
    const cards=[];
    const seen=new Set();
    const clean=(v,max)=>String(v||'').replace(/[\x00-\x1f\x7f]/g,'').trim().slice(0,max);
    for(const c of entries){
        if(!validId(c.id)||seen.has(c.id))continue;
        seen.add(c.id);
        const quantity=Object.hasOwn(u.cards,c.id)?u.cards[c.id]:0;
        cards.push({id:c.id,name:clean(c.name,120)||c.id,rarity:clean(c.rarity,40)||'Non renseignée',set:Number.isSafeInteger(c.setNumber)&&c.setNumber>=1&&c.setNumber<=100?c.setNumber:0,
          quantity:Number.isSafeInteger(quantity)&&quantity>=0&&quantity<=1000000000?quantity:null,editable:cardById.has(c.id)});
    }
    return {cards,unrecognized:Object.keys(u.cards).filter(k=>!seen.has(k)).length};
}
function dashboardSetCard315(userId,cardId,expected,value){
    const u=tcgBridge.getTcgData()?.users?.[userId];
    if(!u||!u.cards)return 'account_missing';
    if(isTcgEconomicBusy315(userId))return 'conflict';
    if(!cardById.has(cardId)||![expected,value].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000))return 'invalid';
    const current=Object.hasOwn(u.cards,cardId)?u.cards[cardId]:0;
    if(current!==expected)return 'conflict';
    if(value)u.cards[cardId]=value;else delete u.cards[cardId];
    return null;
}

module.exports = {
    verifierBoostersFestifsTcg,
    verifierSecretPantheonTcg,
    dashboardCollection315, dashboardSetCard315, isTcgEconomicBusy315,
    verifierRegaDex315, grantBattlePass315, migrateRegaDex315, prepareBoosterShutdown,
    buildMemberTcgAdmin: (member) => {
        if (!getStoreData().users[member.id]) return {content:'Ce membre ne possède pas de compte RegaDex.',embeds:[],components:[]};
        getOrCreateTcgUser(member.id);
        const id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
        const session={target:member.id,name:member.displayName,avatar:member.displayAvatarURL({size:64}),page:'home',expires:Date.now()+900000,set:null,fields:[]};
        tcgAdminSessions.set(id,session);
        return tcgAdminPanel(id,session);
    },
    getPlayCards,
    getPlayCatalog,
    ensureArcadeProxies,
    loadArcadeCardProxy,
    loadArcadeAssetProxy,
    readArcadeCardBuffer,
    renderPlayBinder,
    TCG_ROLE_ID,
    TCG_CHANNEL_ID,
    TCG_TEST_CHANNEL_ID,
    TCG_TRADE_LOG_CHANNEL_ID,
    TCG_PANTHEON_CHANNEL_ID,
    AFK_VOCAL_CHANNEL_ID,
    hasTcgRole,
    initTcgState,
    scanSet1Cards,
    getTcgCardsCount,
    restaurerNotifsTcg,
    verifierInactiviteTradesTcg,
    verifierBoosterHebdoTcg,
    verifierQueteCommunautaireTcg,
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
};
