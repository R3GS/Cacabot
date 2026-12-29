'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../tcg.js'), 'utf8');
const range = (start, end) => {
    const i = source.indexOf(start), j = source.indexOf(end, i);
    assert.ok(i >= 0 && j > i);
    return source.slice(i, j);
};

function setup({pool, guaranteed = [], triple = [], god = [], godRoll = false, blocked = [], roll = 0} = {}) {
    const cards = pool ?? ['Commune','Rare','Épique','Légendaire','Full Art'].flatMap(
        rarity => Array.from({length: 6}, (_, i) => ({id: rarity + i, rarity, category: 'Items', sortIndex: i, setNumber: 1}))
    );
    let calls = 0;
    const context = {
        DEFAULT_SET_NUMBER: 1, GOD_PACK_BASE_CHANCE: 0.001, GOD_PACK_BOOST_MULT: 10,
        RARITY_ORDER: {}, RARITY_WEIGHTS: {}, FOCUS_RARITY_WEIGHTS: {},
        getTripleTrollCards: () => triple, getSetCatalog: () => cards,
        getNextBoosterGuaranteedCards: () => guaranteed,
        isCardPullGuaranteed: () => false, isSandboxId: () => false,
        getRarityBaseWeightSums: () => ({}),
        getEffectiveCardWeight: c => blocked.includes(c.rarity) ? 0 : 1,
        pickWeightedCard: candidates => candidates[Math.floor(roll * candidates.length)],
        pickFocusCard: candidates => candidates[Math.floor(roll * candidates.length)],
        drawGodPackCards: () => [...god], sampleGuaranteedCards315: (pool, n) => pool.slice(0, n),
        Math: {random: () => calls++ === 0 && godRoll ? 0 : 0.5},
        console: {warn() {}}, Date
    };
    const engine = vm.runInNewContext(range('function resolveBoosterPity(', '// ==========================================\n//   RENDU CANVAS') +
        ';({drawBoosterCards,resolveBoosterPity})', context);
    return {...engine, cards};
}
const commons = cards => cards.filter(c => c.rarity === 'Commune').length;
const state = active => ({pityRare: active, activeBonuses: {}});
test('full common activates a one-common cap for the next pack only', () => {
    const {drawBoosterCards} = setup();
    const u = state(false);
    const first = drawBoosterCards(u);
    assert.equal(commons(first.cards), 3);
    assert.equal(u.pityRare, true);
    const next = drawBoosterCards(u);
    assert.equal(commons(next.cards), 1);
    assert.equal(next.pityUsed, true);
    assert.equal(u.pityRare, false);
    assert.equal(commons(drawBoosterCards(u).cards), 3);
});
test('pity allows zero commons and does not force an exact Rare', () => {
    const {drawBoosterCards} = setup({blocked:['Commune','Rare']});
    const u = state(true), result = drawBoosterCards(u);
    assert.equal(commons(result.cards), 0);
    assert.ok(result.cards.every(c => c.rarity !== 'Rare'));
    assert.equal(u.pityRare, false);
});
test('five-card and Focus boosters also cap commons at one', () => {
    const {drawBoosterCards} = setup();
    const u = state(true), result = drawBoosterCards(u, null, null, 1, 5, 'Items');
    assert.equal(result.cards.length, 5);
    assert.equal(commons(result.cards), 1);
    assert.equal(new Set(result.cards.map(c => c.id)).size, 5);
    assert.equal(result.pityUsed, true);
});
test('pity remains pending if restrictions prevent satisfying the cap', () => {
    const {drawBoosterCards} = setup({blocked:['Rare','Épique','Légendaire','Full Art']});
    const u = state(true), result = drawBoosterCards(u);
    assert.equal(commons(result.cards), 3);
    assert.equal(result.pityUsed, false);
    assert.equal(u.pityRare, true);
});
test('forced commons keep priority without losing pending pity', () => {
    const cards = setup().cards;
    const guaranteed = cards.filter(c => c.rarity === 'Commune').slice(0, 2);
    const {drawBoosterCards} = setup({pool: cards, guaranteed});
    const u = state(true), result = drawBoosterCards(u);
    assert.equal(commons(result.cards), 2);
    assert.equal(result.pityUsed, false);
    assert.equal(u.pityRare, true);
});
test('triple troll and God Pack satisfy or preserve pity by composition', () => {
    const cards = setup().cards;
    const common = cards.find(c => c.rarity === 'Commune');
    const u = state(true);
    assert.equal(setup({triple:[common]}).drawBoosterCards(u).pityUsed, false);
    assert.equal(u.pityRare, true);
    const god = [cards.find(c => c.rarity === 'Légendaire'), ...cards.filter(c => c.rarity === 'Full Art').slice(0,2)];
    const result = setup({god, godRoll:true}).drawBoosterCards(u);
    assert.equal(result.isGodPack, true);
    assert.equal(result.pityUsed, true);
    assert.equal(u.pityRare, false);
});
test('lucky bonus still forbids all commons', () => {
    const {drawBoosterCards} = setup();
    const u = state(true);
    u.activeBonuses.luckyBooster = true;
    const result = drawBoosterCards(u);
    assert.equal(commons(result.cards), 0);
    assert.equal(result.luckyUsed, true);
    assert.equal(result.pityUsed, true);
});
test('second chance recomputes pending pity from the original state', () => {
    const {resolveBoosterPity, cards} = setup();
    const c = cards.filter(c => c.rarity === 'Commune');
    const r = cards.filter(c => c.rarity === 'Rare');
    assert.equal(resolveBoosterPity([c[0],c[1],r[0]], 3, false).triggeredNextPity, false);
    assert.equal(resolveBoosterPity([c[0],c[1],r[0]], 3, true).triggeredNextPity, true);
    assert.equal(resolveBoosterPity([c[0],r[0],r[1]], 3, true).pityUsed, true);
    assert.equal(resolveBoosterPity([r[0]], 3, true).triggeredNextPity, true);
    assert.match(source, /'pityWasActive'/);
    assert.match(source, /resolveBoosterPity\(session\.cards, session\.cards\.length, pityWasActive\)/);
});
