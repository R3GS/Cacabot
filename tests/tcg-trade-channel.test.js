const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../tcg.js'), 'utf8');

// La CI de sécurité n'installe pas Discord.js ni Canvas : exécuter les vrais
// handlers et leur parseur, avec les effets Discord et le stockage simulés.
function extract(name) {
    const start = source.search(new RegExp('^(?:async )?function ' + name + '\\(', 'm'));
    assert.notEqual(start, -1, name);
    const end = source.indexOf('\n}', start);
    assert.notEqual(end, -1, name);
    return source.slice(start, end + 2);
}
const constants = ['GUILD_ID', 'EPSYS_ID', 'TCG_ROLE_ID', 'TCG_CHANNEL_ID', 'TCG_TRADE_CHANNEL_ID', 'TCG_TEST_CHANNEL_ID', 'SHITPOST_CHANNEL_ID', 'ROLE_CHANNEL_ID']
    .map(name => source.match(new RegExp('^const ' + name + ' = .*?;', 'm'))[0]).join('\n');
let currentData;
const context = vm.createContext({
    handleAdminTcgCommand: async () => false,
    getOrCreateTcgUser: id => ((currentData.users ||= {})[id] ||= {}),
    replyTempSilent: async (message, content) => message.reply({ content }),
    initiateTradePrompt: async (message, member, target) => message.reply({ trade: { initiator: member.id, target } }),
});
const handlers = ['hasTcgRole', 'isAllowedTcgChannel', 'isAllowedFlexChannel', 'normalizeTcgSubcommand', 'parseTcgCommand', 'handleTcgMessage', 'handleTcgSlash'];
vm.runInContext(constants + '\n' + handlers.map(extract).join('\n') + '\nObject.assign(globalThis, { handleTcgMessage, handleTcgSlash, TCG_ROLE_ID, TCG_CHANNEL_ID, TCG_TEST_CHANNEL_ID });', context);
const { handleTcgMessage, handleTcgSlash, TCG_ROLE_ID, TCG_CHANNEL_ID, TCG_TEST_CHANNEL_ID } = context;

const TRADE = '1586824289795969246';
const OTHER = '720079691041472572';
const UID = '436218312574107658';
const GUILD = '720057528351850547';

function makeMessage(content, channelId = TRADE, collector = true) {
    const replies = [];
    const data = {};
    currentData = data;
    const message = {
        content, guild: { id: GUILD }, channel: { id: channelId },
        author: { id: UID }, member: { id: UID, roles: { cache: new Set(collector ? [TCG_ROLE_ID] : []) } },
        reply: async payload => { replies.push(payload); return {}; }
    };
    return { message, replies, data };
}

test('salon échanges : les commandes TCG normales, alias et admin sont bloqués avant mutation', async () => {
    for (const command of ['!tcg', '!regadex trade', '!tcgtrade', '!open', '!wrapped', '!flex', '!shop', '!booster give', '!givebooster', '!cartesperso', '!mpmarkettest', '!tcgadmin', '!tcgx', '!tcgtradeopen5min', '!rgxopenlast']) {
        const { message, replies, data } = makeMessage(command);
        assert.equal(await handleTcgMessage(message), true, command);
        assert.match(replies[0].content, /Seules les commandes `!trade`/, command);
        assert.deepEqual(data, {}, command);
    }
});

test('les commandes de consultation autorisées traversent le filtre mais exigent le rôle',async()=>{
    for(const cmd of ['!market','!recycle','!carte','!collection','!classeur','!wishlist']){
        const {message,replies,data}=makeMessage(cmd,TRADE,false);
        assert.equal(await handleTcgMessage(message),true,cmd);
        assert.match(replies[0].content,/collectionneur|rôle/,cmd);
        assert.deepEqual(data,{},cmd);
    }
    for(const sub of ['classeur','carte','wishlist']){
        const replies=[];
        assert.equal(await handleTcgSlash({commandName:'regadex',channel:{id:TRADE},options:{getSubcommand:()=>sub},reply:async payload=>replies.push(payload)}),true);
        assert.match(replies[0].content,/rôle/);
    }
});

test('salon échanges : les commandes non TCG et les discussions traversent le filtre', async () => {
    for (const command of ['!ping', '!play', '!spin', '!help', '!profil', '!tradeinfo', 'Bonjour !']) {
        const { message, replies } = makeMessage(command);
        assert.equal(await handleTcgMessage(message), false, command);
        assert.equal(replies.length, 0, command);
    }
});

test("!trade dirige vers le menu d'échange dans le nouveau salon et les deux salons existants", async () => {
    for (const channelId of [TRADE, TCG_CHANNEL_ID, TCG_TEST_CHANNEL_ID]) {
        const { message, replies } = makeMessage('!TrAdE', channelId);
        assert.equal(await handleTcgMessage(message), true);
        assert.equal(replies[0].trade.initiator, UID);
        assert.equal(replies[0].trade.target, null);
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
        assert.match(replies[0].content, /Utilise `!trade`/);
        assert.equal(replies[0].flags, 64);
    }
    assert.equal(await handleTcgSlash({ commandName: 'ping', channel: { id: TRADE } }), false);
});
