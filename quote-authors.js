'use strict';

const {createHash} = require('node:crypto');
const MAX_WEBHOOK_AUTHORS = 20000;
const snowflake = value => typeof value === 'string' && /^\d{17,20}$/.test(value);
const normalize = value => String(value ?? '').trim().toLowerCase();

// Historical aliases explicitly reported for Regaïa. Never infer identity from
// an arbitrary webhook username; roulette aliases can be reused by other users.
const fingerprint = value => createHash('sha256').update(normalize(value)).digest('hex');
const knownAliases = new Map([
    ['57d9f2ba39e74edb21eb3a955641f588fe468ce87a57f4e5ce855a32847e20b0', 'e7eaf6b969354fc8af083618a516ae068496af93c65823e54cd3292c5637c864'],
    ['628bec12af716cc00dd6ffa8e4a41a958bbc1a436b0924029acf9ef1e076a6dd', 'e94ef4a4f65f7088c15133fbe737000c9b1d6457e6c6f7fa7eb2a6ed5c62db64'],
    ['ec871f6badd728834eb4b5b92b0156c8bf4e774438a5dfb2945900a8a4f6b21c', 'e94ef4a4f65f7088c15133fbe737000c9b1d6457e6c6f7fa7eb2a6ed5c62db64']
]);
const historicalCutoff = Date.UTC(2027, 0, 2);

function restoreWebhookAuthors(data) {
    return new Map(Object.entries(data ?? {})
        .filter(([message, author]) => snowflake(message) && snowflake(author))
        .slice(-MAX_WEBHOOK_AUTHORS));
}

function sourceMessageId(quote, guildId) {
    const parts = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/channels\/(\d+)\/(\d+)\/(\d+)\/?$/.exec(quote.messageUrl ?? '');
    return parts && parts[1] === guildId && parts[2] === quote.channelId ? parts[3] : null;
}

function uniqueMember(members, alias, locks) {
    const matches = [...members.values()].filter(member =>
        [member.displayName, member.user?.username, member.user?.globalName,
            locks?.get(member.id)?.originalNickname].some(name => fingerprint(name) === alias));
    return matches.length === 1 && snowflake(matches[0].id) ? matches[0].id : null;
}

function repairQuotes(quotes, {guildId, provenance, webhookIds, members, locks, aliases = knownAliases, cutoff = historicalCutoff}) {
    let repaired = 0, unresolved = 0;
    for (const quote of quotes) {
        if (!quote.isWebhook) continue;
        const messageId = sourceMessageId(quote, guildId);
        let authorId = messageId ? provenance?.get(messageId) : null;
        if (!snowflake(authorId) && webhookIds?.has(quote.authorId) && Number.isFinite(quote.timestamp) && quote.timestamp < cutoff) {
            const alias = aliases.get(fingerprint(quote.authorName));
            authorId = alias && members ? uniqueMember(members, alias, locks) : null;
        }
        if (!snowflake(authorId)) {
            if (webhookIds?.has(quote.authorId)) unresolved++;
            continue;
        }
        // Keep the original display name, image, message URL, date and ID.
        quote.sourceWebhookId = quote.authorId;
        quote.authorId = authorId;
        quote.isWebhook = false;
        repaired++;
    }
    return {repaired, unresolved};
}

function resolveMessageAuthor(message, provenance) {
    const relayed = Boolean(message.webhookId);
    const original = relayed ? provenance?.get(message.id) : null;
    return {
        authorId: snowflake(original) ? original : message.author.id,
        isWebhook: relayed && !snowflake(original)
    };
}

module.exports = {MAX_WEBHOOK_AUTHORS, restoreWebhookAuthors, repairQuotes, resolveMessageAuthor};
