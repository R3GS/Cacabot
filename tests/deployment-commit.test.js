'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { deployedCommit, updateIdentity, validCommit } = require('../deployment-commit');

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const unavailable = () => { throw Error('unavailable'); };

test('the immutable image stamp wins over a moved checkout and remote metadata', () => {
    const sha = deployedCommit({ readFile: () => A + '\n', exec: () => B, env: { CACABOT_DEPLOY_COMMIT: B } });
    assert.equal(sha, A);
    const result = updateIdentity({ deployed: sha, remote: B, previous: null, hasGithubToken: true });
    assert.equal(result.announce, true);
    assert.equal(result.sha, A);
    assert.match(result.line, /Commit déployé/);
    assert.ok(result.line.includes('](<https://github.com/R3GS/Cacabot/commit/' + A + '>)'));
    assert.ok(!result.line.includes(B));
});

test('local checkout and explicitly supplied metadata work without GitHub API', () => {
    assert.equal(deployedCommit({ readFile: unavailable, exec: () => A, env: {} }), A);
    assert.equal(deployedCommit({ readFile: unavailable, exec: unavailable, env: { CACABOT_DEPLOY_COMMIT: B } }), B);
    assert.equal(deployedCommit({ readFile: () => 'invalid', exec: unavailable, env: {} }), null);
    assert.equal(validCommit('abc1234'), null);
    assert.equal(validCommit(A + '\nother'), null);
});

test('same deployed commit does not trigger a new update announcement', () => {
    assert.equal(updateIdentity({ deployed: A, remote: B, previous: A, hasGithubToken: true }).announce, false);
    assert.equal(updateIdentity({ deployed: B, previous: A, hasGithubToken: false }).announce, true);
});

test('unverified GitHub head is explicitly labelled, never presented as deployed', () => {
    const result = updateIdentity({ deployed: null, remote: B, previous: A, hasGithubToken: true });
    assert.equal(result.announce, true);
    assert.match(result.line, /déploiement non vérifié/);
    assert.ok(result.line.includes('](<https://github.com/R3GS/Cacabot/commit/' + B + '>)'));
    assert.equal(updateIdentity({ deployed: null, remote: null, previous: A, hasGithubToken: true }).announce, false);
    const unknown = updateIdentity({ deployed: null, remote: null, hasGithubToken: false });
    assert.equal(unknown.announce, true);
    assert.match(unknown.line, /indisponible/);
});

test('startup notification and ten-second edit share the exact same version and commit header', () => {
    const src = fs.readFileSync(require.resolve('../index.js'), 'utf8');
    assert.match(src, /const enTete = `[^\n]*\\n\$\{retour\.line\}`/);
    assert.ok(src.includes('content: `\${enTete}\\nLaisse-moi'));
    const send = src.slice(src.indexOf('const msgRetour = await salonNotif.send'), src.indexOf('if (retour.sha)',src.indexOf('const msgRetour = await salonNotif.send')));
    assert.ok(send.includes('flags: MessageFlags.SuppressEmbeds'));
    assert.ok(send.includes('components: construireBoutonsRedeploiement()'));
    assert.ok(src.includes('msgRetour.edit({ content: `\${enTete}\\nTout est prêt :)`, flags: MessageFlags.SuppressEmbeds })'));
    assert.ok(src.indexOf('dernierCommitSha = retour.sha') > src.indexOf('const msgRetour = await salonNotif.send'));
    const docker = fs.readFileSync(require.resolve('../Dockerfile'), 'utf8');
    assert.match(docker, /git rev-parse --verify HEAD[^\n]*> \/app\/\.cacabot-deploy-commit/);
});
