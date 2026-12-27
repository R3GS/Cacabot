const test = require('node:test');
const assert = require('node:assert/strict');
const { handleTcgMessage, handleTcgSlash, initTcgState, TCG_ROLE_ID, TCG_CHANNEL_ID, TCG_TEST_CHANNEL_ID } = require('../tcg.js');

const TRADE = '1586824289795969246';
const OTHER = '720079691041472572';
const UID = '436218312574107658';
const GUILD = '720057528351850547';

function makeMessage(content, channelId = TRADE, collector = true) {
    const replies = [];
    const data = {};
    initTcgState({ getTcgData: () => data });
    const message = {
        content, guild: { id: GUILD }, channel: { id: channelId },
        author: { id: UID }, member: { id: UID, roles: { cache: new Set(collector ? [TCG_ROLE_ID] : []) } },
        reply: async payload => { replies.push(payload); return {}; }
    };
    return { message, replies, data };
}

test('salon échanges : les commandes TCG normales, alias et admin sont bloqués avant mutation', async () => {
    for (const command of ['!tcg', '!regadex trade', '!tcgtrade', '!open', '!market', '!recycle', '!wrapped', '!flex', '!shop', '!carte', '!collection', '!booster give', '!givebooster', '!cartesperso', '!mpmarkettest', '!tcgadmin', '!tcgx', '!tcgtradeopen5min', '!rgxopenlast']) {
        const { message, replies, data } = makeMessage(command);
        assert.equal(await handleTcgMessage(message), true, command);
        assert.match(replies[0].content, /Seule la commande `!trade`/, command);
        assert.deepEqual(data, {}, command);
    }
});

test('salon échanges : les commandes non TCG et les discussions traversent le filtre', async () => {
    for (const command of ['!ping', '!play', '!spin', '!help', '!profil', '!tradeinfo', 'Bonjour !']) {
        const { message, replies } = makeMessage(command);
        assert.equal(await handleTcgMessage(message), false, command);
        assert.equal(replies.length, 0, command);
    }
});

test('le vrai menu !trade reste utilisable dans le nouveau salon et les deux salons existants', async () => {
    for (const channelId of [TRADE, TCG_CHANNEL_ID, TCG_TEST_CHANNEL_ID]) {
        const { message, replies } = makeMessage('!TrAdE', channelId);
        assert.equal(await handleTcgMessage(message), true);
        assert.equal(replies[0].components[0].toJSON().components[0].custom_id, 'tcg:tradepick:' + UID);
    }
});

test('les restrictions de rôle et des autres salons restent intactes', async () => {
    const noRole = makeMessage('!trade', TRADE, false);
    assert.equal(await handleTcgMessage(noRole.message), true);
    assert.match(noRole.replies[0].content, /rôle/);
    const elsewhere = makeMessage('!trade', OTHER);
    assert.equal(await handleTcgMessage(elsewhere.message), true);
    assert.match(elsewhere.replies[0].content, /salon dédié/);
    const regular = makeMessage('!tcg', TCG_CHANNEL_ID, false);
    assert.equal(await handleTcgMessage(regular.message), true);
    assert.match(regular.replies[0].content, /rôle/);
});

test('dans le salon échanges, les commandes slash RegaDex ne contournent pas !trade', async () => {
    for (const sub of ['trade', 'hub', 'flex']) {
        const replies = [];
        const interaction = { commandName: 'regadex', channel: { id: TRADE }, options: { getSubcommand: () => sub }, reply: async payload => replies.push(payload) };
        assert.equal(await handleTcgSlash(interaction), true);
        assert.match(replies[0].content, /uniquement `!trade`/);
        assert.equal(replies[0].flags, 64);
    }
    assert.equal(await handleTcgSlash({ commandName: 'ping', channel: { id: TRADE } }), false);
});
