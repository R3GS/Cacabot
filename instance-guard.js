'use strict';

// Verrou local sans données persistantes : le système d'exploitation
// libère automatiquement le port si le processus s'arrête brutalement.
// Protège les instances partageant le même espace réseau local.
// Un déploiement multi-hôtes nécessite EN PLUS un verrou distribué.
const net = require('node:net');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

function getLockPort(token, override = process.env.CACABOT_INSTANCE_LOCK_PORT) {
    if (override !== undefined && override !== '') {
        const port = Number(override);
        if (!Number.isInteger(port) || port < 1024 || port > 65535) {
            throw new Error('CACABOT_INSTANCE_LOCK_PORT doit être un port entre 1024 et 65535.');
        }
        return port;
    }
    if (typeof token !== 'string' || !token) {
        throw new Error('TOKEN Discord absent : impossible de protéger le démarrage.');
    }
    const hash = crypto.createHash('sha256').update(token).digest();
    return 30000 + (hash.readUInt32BE(0) % 25000);
}

function acquireLocalGuard(token, options = {}) {
    const port = getLockPort(token, options.port);
    const server = net.createServer(socket => socket.destroy());

    return new Promise((resolve, reject) => {
        const onError = error => {
            server.removeListener('listening', onListening);
            try { server.close(); } catch (_) {}
            const message = error?.code === 'EADDRINUSE'
                ? 'Une autre instance Cacabot utilise déjà ce verrou local.'
                : 'Impossible de réserver le verrou local Cacabot.';
            reject(new Error(message + ' Port : ' + port, { cause: error }));
        };
        const onListening = () => {
            server.removeListener('error', onError);
            resolve({
                port,
                release: () => new Promise(done => server.close(() => done()))
            });
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen({ host: '127.0.0.1', port, exclusive: true });
    });
}

// Optional shared filesystem guard. All replicas must mount the same directory.
// Never steal an existing lock by age: an old process might still be alive.
async function acquireInstanceGuard(token, options = {}) {
    const local = await acquireLocalGuard(token, options);
    const dir = options.sharedDir ?? process.env.CACABOT_SHARED_LOCK_DIR;
    if (!dir) return local;
    let lock;
    try {
        if (!path.isAbsolute(dir)) throw Error('CACABOT_SHARED_LOCK_DIR doit être un chemin absolu.');
        await fs.access(dir);
        lock = path.join(dir, 'cacabot-' + crypto.createHash('sha256').update(token).digest('hex').slice(0,32) + '.lock');
        await fs.mkdir(lock, {mode:0o700});
    } catch (error) {
        await local.release();
        throw new Error('Verrou partagé Cacabot indisponible : une autre instance peut être active.', {cause:error});
    }
    let released = false;
    return {port:local.port, shared:true, async release(){
        if(released)return;
        released=true;
        try { await fs.rmdir(lock); } finally { await local.release(); }
    }};
}

module.exports = { acquireInstanceGuard, getLockPort };
