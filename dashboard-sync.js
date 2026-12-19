'use strict';

// Synchronisation opt-in du tableau de bord. Aucun accès aux sauvegardes,
// aucune commande distante et aucune requête supplémentaire vers Discord.
const REGAIA_GUILD_ID = '720057528351850547';
const INTERVAL_MS = 30_000;
const TIMEOUT_MS = 5_000;
const LOG_DELAY_MS = 10 * 60_000;
const noop = () => {};

function readConfig(env) {
    const raw = env?.CACABOT_SYNC_URL;
    const secret = env?.CACABOT_SYNC_SECRET;
    if (!raw && !secret) return null;
    if (typeof raw !== 'string' || typeof secret !== 'string' ||
        secret.length < 40 || secret.length > 512 || !/^[\x21-\x7e]+$/.test(secret)) {
        throw new Error('Invalid sync configuration');
    }
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.search ||
        url.hash || url.pathname !== '/v1/snapshot' || url.port) {
        throw new Error('Invalid sync endpoint');
    }
    return { url: url.href, secret };
}

function bounded(value, max) {
    return Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
}

function buildSnapshot(client, operational, now = Date.now(), uptime = process.uptime()) {
    const guild = client.guilds.cache.get(REGAIA_GUILD_ID);
    const ready = Boolean(operational && client.isReady() && guild && guild.available !== false);
    return {
        version: 1,
        observedAt: now,
        ready,
        members: ready ? bounded(guild.memberCount, 100000000) : null,
        pingMs: ready ? bounded(Math.round(client.ws.ping), 600000) : null,
        uptimeSeconds: bounded(Math.floor(uptime), 1000000000) ?? 0
    };
}

function startDashboardSync({
    client, isOperational = () => true, env = process.env, fetchImpl = globalThis.fetch,
    logger = console, setIntervalImpl = setInterval, clearIntervalImpl = clearInterval,
    now = Date.now, uptime = process.uptime
}) {
    let config;
    const log = (level, message) => {
        try { logger[level]?.('[DASHBOARD] ' + message); } catch {}
    };
    try { config = readConfig(env); }
    catch {
        log('warn', 'Synchronisation désactivée : variables invalides.');
        return noop;
    }
    if (!config) return noop;
    if (typeof fetchImpl !== 'function') {
        log('warn', 'Synchronisation désactivée : fetch indisponible.');
        return noop;
    }
    let stopped = false;
    let active = null;
    let lastFailure = -Infinity;
    let connected = false;
    const fail = (status) => {
        if (stopped) return;
        const at = now();
        if (connected || at - lastFailure >= LOG_DELAY_MS) {
            log('warn', 'Synchronisation indisponible' + (status ? ' (HTTP ' + status + ')' : '') + '. Nouvel essai automatique.');
            lastFailure = at;
        }
        connected = false;
    };
    async function tick() {
        if (stopped || active) return;
        const controller = new AbortController();
        active = controller;
        const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
        timeout.unref?.();
        try {
            const payload = buildSnapshot(client, isOperational(), now(), uptime());
            const response = await fetchImpl(config.url, {
                method: 'POST',
                headers: { authorization: 'Bearer ' + config.secret, 'content-type': 'application/json' },
                body: JSON.stringify(payload),
                redirect: 'error',
                signal: controller.signal
            });
            // Ne jamais lire ou journaliser un corps distant.
            if (response.body) await response.body.cancel().catch(noop);
            if (stopped) return;
            if (response.status !== 204) {
                // Un redémarrage rapproché peut être rejeté par l'anti-doublon.
                if (response.status !== 409) fail(response.status);
            } else if (!connected) {
                connected = true;
                log('info', 'Synchronisation connectée.');
            }
        } catch { fail(); }
        finally {
            clearTimeout(timeout);
            if (active === controller) active = null;
        }
    }
    const timer = setIntervalImpl(() => { void tick(); }, INTERVAL_MS);
    timer.unref?.();
    void tick();
    return () => {
        if (stopped) return;
        stopped = true;
        clearIntervalImpl(timer);
        active?.abort();
    };
}

module.exports = { startDashboardSync, buildSnapshot, readConfig };
