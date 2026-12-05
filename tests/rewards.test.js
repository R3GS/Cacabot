'use strict';

// Simulation en memoire uniquement : aucun membre ni serveur reel.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const P315 = require('../regadex315.js');

function createHarness({ failSaveOnce = false, failFetchOnce = false, state = null } = {}) {
    const source = fs.readFileSync(path.join(__dirname, '..', 'tcg.js'), 'utf8');
    const begin = source.indexOf('const recompensesMinijeuxEnCours = new Set();');
    const end = source.indexOf('module.exports = {', begin);
    assert.ok(begin >= 0 && end > begin, 'bloc de recompenses introuvable');

    const users = state?.users || {};
    const data = state?.data || { minigameRewardLedger: {} };
    let saves = 0;
    let saveFailures = 0;
    let fetchFailures = 0;
    const guild = {
        members: {
            cache: new Map(),
            fetch: async uid => {
                if (failFetchOnce && fetchFailures++ === 0) {
                    throw new Error('Discord temporairement indisponible');
                }
                return { id: uid };
            }
        }
    };
    const client = {
        guilds: {
            cache: new Map([['test-guild', guild]]),
            fetch: async () => guild
        }
    };
    const tcgBridge = {
        client,
        demanderSauvegarde() {},
        async saveAll() {
            saves++;
            if (failSaveOnce && saveFailures++ === 0) {
                throw new Error('Sauvegarde temporairement indisponible');
            }
        }
    };
    const today='2026-12-04', week='2026-11-30';
    const context = {
        P315, isSandboxId:()=>false, parisDateKey:()=>today,
        getCurrentQuestWeekInfoParis:()=>({weekKey:week}),
        GUILD_ID: 'test-guild',
        tcgBridge, console,
        getStoreData: () => data,
        hasTcgRole: () => true,
        getOrCreateTcgUser(uid) {
            const u=users[uid] ||= { points: 0, cards:{}, inventory:{} };
            const p=P315.ensure(u);
            if(!p.quests.daily)p.quests.daily={key:today,items:[{type:'minigame',target:100,reward:5,progress:0,claimed:false}]};
            if(!p.quests.weekly)p.quests.weekly={key:week,items:[]};
            return u;
        }
    };
    const pb=source.indexOf('function progress315('), pe=source.indexOf('\nfunction cardQuestEvents315(',pb);
    assert.ok(pb>=0&&pe>pb,'progression 3.15 introuvable');
    vm.runInNewContext(source.slice(pb,pe)+'\n'+source.slice(begin, end) + '\nthis.grant = grantMinigameTcgPoints;', context);
    return { grant: context.grant, users, data, get saves() { return saves; } };
}

test('recompenses : deux appels concurrents avec la meme cle ne creditent qu une fois', async () => {
    const h = createHarness();
    await Promise.all([
        h.grant(null, ['a', 'a', 'b'], 2, 'pendu:unique'),
        h.grant(null, ['a', 'b'], 2, 'pendu:unique')
    ]);
    assert.equal(h.users.a.points, 2);
    assert.equal(h.users.b.points, 2);
    assert.equal(h.users.a.progress315.quests.daily.items[0].progress,1);
    assert.equal(h.users.b.progress315.quests.daily.items[0].progress,1);
    assert.equal(Object.values(h.users.a.progress315.months).reduce((n,m)=>n+(m.pointsGained||0),0),2);
    assert.equal(Object.keys(h.data.minigameRewardLedger).length, 2);
});

test('recompenses : echec de sauvegarde puis reprise sans double credit', async () => {
    const h = createHarness({ failSaveOnce: true });
    await assert.rejects(h.grant(null, ['a'], 2, 'pendu:retry'), /Sauvegarde temporairement indisponible/);
    assert.equal(h.users.a.points, 2);
    await h.grant(null, ['a'], 2, 'pendu:retry');
    assert.equal(h.users.a.points, 2);
    assert.equal(Object.keys(h.data.minigameRewardLedger).length, 1);
});

test('recompenses : echec Discord puis reprise sans perdre le joueur', async () => {
    const h = createHarness({ failFetchOnce: true });
    await assert.rejects(h.grant(null, ['a'], 2, 'pendu:fetch'), /Discord temporairement indisponible/);
    assert.equal(h.users.a, undefined);
    await h.grant(null, ['a'], 2, 'pendu:fetch');
    assert.equal(h.users.a.points, 2);
    assert.equal(Object.keys(h.data.minigameRewardLedger).length, 1);
});

test('redemarrage simule : un registre sauvegarde bloque une deuxieme attribution', async () => {
    const first = createHarness();
    await first.grant(null, ['a'], 2, 'pendu:restart');
    const saved = structuredClone({ users: first.users, data: first.data });
    const restarted = createHarness({ state: saved });
    await restarted.grant(null, ['a'], 2, 'pendu:restart');
    assert.equal(restarted.users.a.points, 2);
    assert.equal(Object.keys(restarted.data.minigameRewardLedger).length, 1);
});

test('redemarrage simule : un credit non sauvegarde est rejoue une seule fois', async () => {
    const first = createHarness({ failSaveOnce: true });
    const before = structuredClone({ users: first.users, data: first.data });
    await assert.rejects(first.grant(null, ['a'], 2, 'pendu:crash'));
    // Le processus disparait : seul le dernier etat persiste survit.
    const restarted = createHarness({ state: before });
    await restarted.grant(null, ['a'], 2, 'pendu:crash');
    await restarted.grant(null, ['a'], 2, 'pendu:crash');
    assert.equal(restarted.users.a.points, 2);
    assert.equal(Object.keys(restarted.data.minigameRewardLedger).length, 1);
});
