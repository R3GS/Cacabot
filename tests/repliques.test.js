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
        require: name => {
            if (name === './community-qol.js') return require('../community-qol.js');
            if (name === './destin.js') return { getDestinReponse: () => 'destin' };
            if (name === './help.js') return { getHelpResponse: () => ({ data: [] }) };
            throw new Error('Dépendance inattendue : ' + name);
        }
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

test('Anti-Feur : les GIFs aléatoires ne se répètent pas immédiatement', async () => {
    const { getResponseDetails } = loadReplies();
    for (const raw of ['!epsys', 'bac blanc']) {
        const first = await getResponseDetails(raw);
        const second = await getResponseDetails(raw);
        assert.ok(first.response, raw);
        assert.ok(second.response, raw);
        assert.notEqual(first.response, second.response, raw);
        assert.equal(first.antiFeur, false, raw);
        assert.equal(second.antiFeur, false, raw);
    }
});

test('Anti-Feur : mots entiers, ponctuation et aucun suffixe lexical', async () => {
    const {getResponseDetails}=loadReplies();
    for(const raw of ['mignon','canon','prénom','non nonchalant','riquiqui','acquis','épanoui','réjoui','débit','biscuit','n.o.n','q.u.i','o.u.i','f-e-u-r','ahurie','avec riquiqui','pourquoique','non_','non2','noné']){
        const result=await getResponseDetails(raw);assert.equal(result.antiFeur,false,raw);assert.equal(result.response,null,raw);
    }
    for(const [raw,expected] of [['mais non !','Bril'],['non, non !','Bril bril'],['oui !','Stiti'],['mais oui ?','Stiti'],['qui ?','Quette'],['avec qui ?','Avec quette'],['quoi !','Feur'],['il débite !','Quoicoubite'],['c’est à quoi ?',"C'est à feur"]]){
        const result=await getResponseDetails(raw);assert.equal(result.antiFeur,true,raw);assert.equal(result.response,expected,raw);
    }
});
