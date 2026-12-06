'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'repliques.js'), 'utf8');
function loadReplies(random = .5) {
    const module = { exports: {} };
    const math = Object.create(Math);
    math.random = () => random;
    vm.runInNewContext(source, {
        module, Math: math,
        require: () => ({ getDestinReponse: () => 'destin', getHelpResponse: () => ({ data: [] }) })
    });
    return module.exports;
}

test('Anti-Feur : jeux de mots et variantes restent protégés', async () => {
    const { getResponseDetails, getResponse } = loadReplies();
    for (const raw of ['quoi','QUI','ou quoi','avec quoi','pourquoi','pour quoi faire','c’est à quoi','de qui','oui oui','OUI','ouient','non non','bite','hein','allo','de','pk','ah','c','feur','re','Mais comment ?']) {
        const result = await getResponseDetails(raw);
        assert.equal(result.antiFeur, true, raw);
        assert.equal(result.response, await getResponse(raw), raw);
    }
    const video = await loadReplies(.01).getResponseDetails('kwa');
    assert.equal(video.response, 'VIDEO');
    assert.equal(video.antiFeur, true);
});

test('Anti-Feur : GIFs, vidéos, audios, réactions et commandes non bloqués', async () => {
    const { getResponseDetails } = loadReplies();
    for (const raw of ['67','six seven','j’ai menti','jai menti','singapour','henry tran','absolute cacabot','bac blanc','lexys','pas le prouver','monster','ntm jax','papayou','lele','hé petit','cacabot jtm','!epsys','!aternos','!destin','!help','!ping']) {
        const result = await getResponseDetails(raw);
        assert.ok(result.response, raw);
        assert.equal(result.antiFeur, false, raw);
    }
    const no = await getResponseDetails('bonjour');
    assert.equal(no.response, null);
    assert.equal(no.antiFeur, false);
});

test('Anti-Feur : le bouclier et le compteur exigent une réplique marquée', () => {
    const index = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
    assert.match(index, /if \(!isExplicitCommand && estRepliqueAntiFeur && finAntiFeur && Date\.now\(\) < finAntiFeur\) \{\s*const d = \(rouletteAntiFeurDodges/);
});
