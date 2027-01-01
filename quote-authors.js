'use strict';

const {createHash} = require('node:crypto');
const MAX_WEBHOOK_AUTHORS = 20000;
const snowflake = value => typeof value === 'string' && /^\d{17,20}$/.test(value);
const fingerprint = value => createHash('sha256').update(String(value ?? '').trim().toLowerCase()).digest('hex');

// Only identify records potentially modified by the previous unsafe migration.
// These fingerprints are NEVER used to assign an author.
const previousAliasFingerprints = new Set([
    '57d9f2ba39e74edb21eb3a955641f588fe468ce87a57f4e5ce855a32847e20b0',
    '628bec12af716cc00dd6ffa8e4a41a958bbc1a436b0924029acf9ef1e076a6dd',
    'ec871f6badd728834eb4b5b92b0156c8bf4e774438a5dfb2945900a8a4f6b21c'
]);
const historicalCutoff = Date.UTC(2027, 0, 2);
const confirmedLegacy = {
    guildId: '720057528351850547',
    quoteId: 4,
    // Quote and webhook ID confirmed by the operator's screenshot; the
    // account is identified by its other displayed quotes, not its nickname.
    webhookId: '1554241942240362577',
    anchors: [1, 3, 11, 15, 20, 21, 24, 26]
};

function restoreWebhookAuthors(data) {
    return new Map(Object.entries(data ?? {})
        .filter(([message, author]) => snowflake(message) && snowflake(author))
        .slice(-MAX_WEBHOOK_AUTHORS));
}

function sourceMessageId(quote, guildId) {
    const parts = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/channels\/(\d+)\/(\d+)\/(\d+)\/?$/.exec(quote.messageUrl ?? '');
    return parts && parts[1] === guildId && parts[2] === quote.channelId ? parts[3] : null;
}

function confirmQuoteAuthor(quote, authorId, evidence) {
    const source = quote.sourceWebhookId || (quote.isWebhook ? quote.authorId : null);
    if (!snowflake(source) || !snowflake(authorId) || source === authorId) return false;
    if (!quote.isWebhook && quote.authorId === authorId && quote.authorEvidence === evidence) return false;
    quote.sourceWebhookId = source;
    quote.authorId = authorId;
    quote.isWebhook = false;
    quote.authorEvidence = evidence;
    return true;
}

function anchorAuthor(quotes, rule) {
    const anchors = quotes.filter(q => rule.anchors.includes(q.id) && !q.isWebhook && !q.sourceWebhookId);
    if (new Set(anchors.map(q=>q.id)).size < 3) return null;
    const ids = new Set(anchors.map(q => q.authorId));
    return ids.size === 1 && snowflake(anchors[0].authorId) ? anchors[0].authorId : null;
}

function repairQuotes(quotes, {guildId, provenance, rule=confirmedLegacy, previousAliases=previousAliasFingerprints}) {
    let repaired = 0, reverted = 0, unresolved = 0;
    const confirmedId = guildId === rule.guildId ? anchorAuthor(quotes, rule) : null;
    for (const quote of quotes) {
        const source = quote.sourceWebhookId || (quote.isWebhook ? quote.authorId : null);
        if (!snowflake(source)) continue;
        // Never reinterpret an explicit moderator decision, even on a later restart.
        if (quote.authorEvidence === 'moderator' && !quote.isWebhook) continue;
        const messageId = sourceMessageId(quote, guildId);
        const authorId = messageId ? provenance?.get(messageId) : null;
        if (snowflake(authorId) && authorId !== source) {
            if (confirmQuoteAuthor(quote, authorId, 'message')) repaired++;
            continue;
        }
        if (confirmedId && quote.id === rule.quoteId && source === rule.webhookId) {
            if (confirmQuoteAuthor(quote, confirmedId, 'confirmed-quote')) repaired++;
            continue;
        }
        // Undo possibly wrong historical alias-based assignments from the first
        // patch. Keep exact-provenance assignments and every original field.
        if (!quote.isWebhook && !quote.authorEvidence &&
            Number.isFinite(quote.timestamp) && quote.timestamp < historicalCutoff &&
            previousAliases.has(fingerprint(quote.authorName))) {
            quote.authorId = source;
            quote.isWebhook = true;
            delete quote.authorEvidence;
            reverted++;
        }
        if (quote.isWebhook) unresolved++;
    }
    return {repaired, reverted, unresolved};
}

function resolveMessageAuthor(message, provenance) {
    const relayed = Boolean(message.webhookId);
    const original = relayed ? provenance?.get(message.id) : null;
    const verified = snowflake(original) && original !== message.author.id;
    return {
        authorId: verified ? original : message.author.id,
        isWebhook: relayed && !verified
    };
}

module.exports = {MAX_WEBHOOK_AUTHORS, restoreWebhookAuthors, repairQuotes, resolveMessageAuthor, confirmQuoteAuthor};
