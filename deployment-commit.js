'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

function validCommit(value) {
    const sha = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
}

// La métadonnée de build décrit l'image qui tourne, pas la tête GitHub actuelle.
function deployedCommit({ cwd = __dirname, env = process.env, readFile = fs.readFileSync, exec = execFileSync } = {}) {
    try {
        const sha = validCommit(readFile(path.join(cwd, '.cacabot-deploy-commit'), 'utf8'));
        if (sha) return sha;
    } catch {}
    try {
        const sha = validCommit(exec('git', ['rev-parse', '--verify', 'HEAD'], {
            cwd, encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore']
        }));
        if (sha) return sha;
    } catch {}
    return validCommit(env.CACABOT_DEPLOY_COMMIT);
}

function commitLine(sha, verified) {
    sha = validCommit(sha);
    if (!sha) return '-# Commit déployé : indisponible';
    const label = verified ? 'Commit déployé' : 'Dernier commit GitHub (déploiement non vérifié)';
    return '-# ' + label + ' : [`' + sha.slice(0, 7) + '`](<https://github.com/R3GS/Cacabot/commit/' + sha + '>)';
}

function updateIdentity({ deployed, remote, previous, hasGithubToken }) {
    const actual = validCommit(deployed);
    const fallback = actual ? null : validCommit(remote);
    const sha = actual || fallback;
    return {
        sha,
        announce: sha ? sha !== previous : !hasGithubToken,
        line: commitLine(sha, !!actual)
    };
}

module.exports = { validCommit, deployedCommit, commitLine, updateIdentity };
