const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');

const GUILD_ID = '720057528351850547';
const PURGATORY_CHANNEL_ID = '1578098467044204714';
const DAMNED_ROLE_ID = '1578098055834632352';
const ROULETTE_CHANNEL_ID = '1553954760900608091';
const EPSYS_ID = '436218312574107658';
const TERM_MS = 30 * 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const VOTE_MS = 6 * 60 * 60 * 1000;
let ctx = null;

const taunts = [
  'Le conseil du jour : profite de la vue. Elle est limitée à ce salon.',
  'Bonne nouvelle : tu as gagné une visite guidée. Mauvaise nouvelle : elle ne sort pas d’ici.',
  'On a vérifié la porte. Elle est toujours aussi décorative.',
  'Ton séjour se passe bien ? Le formulaire de satisfaction est dans 29 jours.',
  'Le monde extérieur pense parfois à toi. Nous, on a un rappel automatique.',
  'Aujourd’hui encore, la liberté est en maintenance.',
  'Tu peux compter les jours. Cacabot compte aussi.',
  'La météo dehors est excellente. Dommage pour la fenêtre imaginaire.',
  'Un petit coucou du bot qui connaît très bien ton adresse… de salon.',
  'On t’enverrait une carte postale, mais tu es déjà dans la bonne pièce.',
  'Le purgatoire : tout le confort d’un salon, sans le choix des salons.',
  'Nouveau record personnel : une journée de plus sans croiser un autre canal.',
  'Tu as demandé le room service ? Il arrive dans trente jours.',
  'Le comité des portes reste inflexible. Et la porte aussi.',
  'Cacabot passe vérifier que tu n’as pas trouvé une sortie dans les paramètres.',
  'Ton séjour est temporaire. Le calendrier, lui, ne négocie pas.',
  'Tu nous manques dans les autres salons. Enfin, c’est ce qu’on dit dans les communiqués.',
  'Petit rappel : la sortie existe, elle est juste planifiée.',
  'Les murs du salon te trouvent très sympathique. Ils te voient souvent.',
  'Une pensée pour toi depuis l’autre côté du menu des salons.'
];

function state() {
  const d = ctx.getData();
  if (!d.purgatory || typeof d.purgatory !== 'object') d.purgatory = { damned: {}, appeals: {} };
  d.purgatory.damned ||= {}; d.purgatory.appeals ||= {};
  return d.purgatory;
}
function save() { try { ctx.save(); } catch (e) { console.error('[PURGATOIRE] sauvegarde', e); } }
function now() { return Date.now(); }
function nextDailyAt() {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const y = +p.find(x => x.type === 'year').value, m = +p.find(x => x.type === 'month').value, d = +p.find(x => x.type === 'day').value;
  const hour = 10 + Math.floor(Math.random() * 8), minute = Math.floor(Math.random() * 60);
  const targetUtc = Date.UTC(y, m - 1, d, hour, minute);
  const parisAtTarget = new Date(new Date(targetUtc).toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  return targetUtc - (parisAtTarget.getTime() - targetUtc);
}
function randomTaunt() { return taunts[Math.floor(Math.random() * taunts.length)]; }
function isTauntWindow(date = new Date()) {
  const p = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).formatToParts(date);
  const hour = Number(p.find(x => x.type === 'hour')?.value);
  return hour >= 10 && hour < 18;
}
function voteRow(appealId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`purg:vote:${appealId}:yes`).setLabel('Libérer').setEmoji('🕊️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`purg:vote:${appealId}:no`).setLabel('Maintenir la condamnation').setEmoji('⛓️').setStyle(ButtonStyle.Danger)
  );
}
async function fetchChannel(id) { return ctx.client.channels.fetch(id).catch(() => null); }
async function fetchMember(uid) { const g = await ctx.client.guilds.fetch(GUILD_ID); return g.members.fetch(uid); }

async function appliquerPurgatoire(member, reason = 'Roulette Regaïenne') {
  const ch = await fetchChannel(PURGATORY_CHANNEL_ID);
  const role = member.guild.roles.cache.get(DAMNED_ROLE_ID) || await member.guild.roles.fetch(DAMNED_ROLE_ID).catch(() => null);
  if (!ch || !role) throw new Error('Salon ou rôle du purgatoire introuvable.');
  const until = now() + TERM_MS;
  const item = { userId: member.id, startedAt: now(), endsAt: until, nextTauntAt: nextDailyAt(), appealAvailableAt: 0, releaseAt: 0, reason, active: true, noticeMessageId: null };
  state().damned[member.id] = item;
  await member.roles.add(role, reason);
  const ts = Math.floor(until / 1000);
  const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`purg:appeal:${member.id}`).setLabel('Faire appel (1 fois par semaine)').setEmoji('🗳️').setStyle(ButtonStyle.Primary));
  const msg = await ch.send({ content: `<@${member.id}>`, embeds: [new EmbedBuilder().setColor(0x5b2c6f).setTitle('⛓️ Condamnation au purgatoire').setDescription(`Tu es assigné.e au purgatoire pour **30 jours**, jusqu’au <t:${ts}:F>.\nSeul le salon <#${PURGATORY_CHANNEL_ID}> t’est accessible. Tu peux faire appel une fois tous les 7 jours depuis le bouton ci-dessous.`).setFooter({ text: 'Roulette Regaïenne • peine temporaire' })], components: [row], allowedMentions: { users: [member.id] } });
  item.noticeMessageId = msg.id; save();
  return `⛓️ **${member.displayName}** est condamné.e au purgatoire pour **30 jours**.`;
}

async function launchAppeal(personId) {
  const s = state(), person = s.damned[personId];
  if (!person?.active) throw new Error('Cette personne n’est plus au purgatoire.');
  const current = Object.values(s.appeals).find(a => a.personId === personId && !a.closed);
  if (current) throw new Error('Un appel est déjà en cours.');
  const appeal = { id: `${personId}-${now()}`, personId, startedAt: now(), endsAt: now() + VOTE_MS, nextRefreshAt: now() + 60 * 60 * 1000, yes: [], no: [], closed: false, messages: [] };
  s.appeals[appeal.id] = appeal;
  const ch = await fetchChannel(ROULETTE_CHANNEL_ID);
  if (!ch) throw new Error('Salon de la roulette inaccessible.');
  const msg = await ch.send({ content: `🗳️ Appel de <@${personId}> au purgatoire`, embeds: [new EmbedBuilder().setColor(0x8e44ad).setTitle('Vote d’appel').setDescription('Souhaitez-vous libérer cette personne ? Le vote dure **6 heures**. Il faut au moins **50 % de votes “Libérer”** parmi les suffrages exprimés.').addFields({ name: 'Résultat actuel', value: `🕊️ ${appeal.yes.length} · ⛓️ ${appeal.no.length}` })], components: [voteRow(appeal.id)], allowedMentions: { users: [personId] } });
  appeal.messages.push(msg.id); person.appealAvailableAt = now() + WEEK_MS; save();
}
async function handleMessage(message) {
  if (!message.guild || message.guild.id !== GUILD_ID || message.author.bot) return false;
  if (message.content.trim().toLowerCase() !== '!purgatoire') return false;
  if (message.author.id !== EPSYS_ID) { await message.reply('🔒 Cette commande est réservée à Epsys.'); return true; }
  const active = Object.values(state().damned).filter(x => x.active);
  const embed = new EmbedBuilder().setColor(0x5b2c6f).setTitle('⛓️ État du purgatoire').setDescription(active.length ? active.map(x => `<@${x.userId}> · fin <t:${Math.floor((x.releaseAt || x.endsAt)/1000)}:R>${x.releaseAt ? ' · retour anticipé programmé' : ''}`).join('\n') : 'Personne ne purge actuellement sa peine.');
  const opts = active.slice(0,25).map(x => ({ label: message.guild.members.cache.get(x.userId)?.displayName || x.userId, value: x.userId }));
  const rows = [];
  if (opts.length) rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('purg:adminselect').setPlaceholder('Choisir une personne à libérer dans 24 h').addOptions(opts)));
  await message.reply({ embeds: [embed], components: rows }); return true;
}
async function handleInteraction(i) {
  if (!i.customId?.startsWith('purg:')) return false;
  if(i.user.id===EPSYS_ID&&(i.customId.startsWith('purg:adminrelease:')||i.customId.startsWith('purg:audit:'))){
    return require('./admin-audit.js').confirm(i,x=>{const uid=x.customId.split(':')[2],person=state().damned[uid];return {target:uid,field:'Purgatoire · retour anticipé',value:person?.releaseAt||0,selection:!!person?.active};},handleInteractionUnchecked);
  }
  return handleInteractionUnchecked(i);
}
async function handleInteractionUnchecked(i) {
  if (!i.customId?.startsWith('purg:')) return false;
  const [, action, ...args] = i.customId.split(':');
  if (action === 'appeal') {
    const uid = args[0], p = state().damned[uid];
    if (i.user.id !== uid) { await i.reply({ content: 'Seule la personne condamnée peut faire appel.', ephemeral: true }); return true; }
    if (!p?.active) { await i.reply({ content: 'Cette condamnation est terminée.', ephemeral: true }); return true; }
    if (p.appealAvailableAt > now()) { await i.reply({ content: `Tu pourras refaire appel <t:${Math.floor(p.appealAvailableAt/1000)}:R>.`, ephemeral: true }); return true; }
    await i.deferReply({flags:64}); await launchAppeal(uid); await i.editReply({ content: 'Ton appel est lancé dans le salon de la roulette. Le vote restera ouvert 6 heures.' }); return true;
  }
  if (action === 'vote') {
    const id = args[0], choice = args[1], a = state().appeals[id];
    if (!a || a.closed || a.endsAt <= now()) { await i.reply({ content: 'Ce vote est terminé.', ephemeral: true }); return true; }
    await i.deferReply({flags:64});
    const ch = await fetchChannel(ROULETTE_CHANNEL_ID);
    if (!ch?.permissionsFor(i.member)?.has('ViewChannel')) { await i.editReply({ content: 'Ce vote est réservé aux membres ayant accès au salon de la roulette.' }); return true; }
    if(a.closed||a.endsAt<=now()){await i.editReply({content:'Ce vote est terminé.'});return true;}
    a.yes = a.yes.filter(x => x !== i.user.id); a.no = a.no.filter(x => x !== i.user.id); (choice === 'yes' ? a.yes : a.no).push(i.user.id); save();
    await i.editReply({ content: `Vote enregistré : **${choice === 'yes' ? 'Libérer' : 'Maintenir la condamnation'}**.` }); return true;
  }
  if (action === 'adminselect') {
    if (i.user.id !== EPSYS_ID) { await i.reply({ content: 'Réservé à Epsys.', ephemeral: true }); return true; }
    const uid = i.values[0], person = state().damned[uid];
    if (!person?.active) { await i.reply({ content: 'Cette peine est déjà terminée.', ephemeral: true }); return true; }
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`purg:adminrelease:${uid}`).setLabel('Programmer son retour dans 24 h').setEmoji('🕊️').setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId('purg:admincancel').setLabel('Annuler').setStyle(ButtonStyle.Secondary));
    await i.reply({ content: `Confirmer le retour anticipé de <@${uid}> ? La personne restera au purgatoire pendant encore 24 heures.`, components: [row], ephemeral: true }); return true;
  }
  if (action === 'adminrelease') {
    if (i.user.id !== EPSYS_ID) { await i.reply({ content: 'Réservé à Epsys.', ephemeral: true }); return true; }
    const uid = args[0], person = state().damned[uid];
    if (!person?.active) { await i.reply({ content: 'Cette peine est déjà terminée.', ephemeral: true }); return true; }
    await i.deferUpdate();
    if(!person.active||person.releaseAt){await i.followUp({content:'Cette peine est terminée ou un retour a déjà été programmé.',flags:64});return true;}
    person.releaseAt = now() + 24 * 60 * 60 * 1000; save();
    const ch = await fetchChannel(PURGATORY_CHANNEL_ID); await ch?.send({ content: `<@${uid}> — Miracle ! Epsys a décidé de relever ta punition ! Tu reviendras parmi les vivant.es dans 24h.`, allowedMentions: { users: [uid] } });
    await i.editReply({ content: 'Retour anticipé programmé dans 24 heures et annoncé dans le purgatoire.', components: [] }); return true;
  }
  if (action === 'admincancel') { await i.update({ content: 'Action annulée.', components: [] }); return true; }
  return false;
}
async function tick() {
  const s = state(), t = now();
  for (const p of Object.values(s.damned)) {
    if (!p.active) continue;
    if ((p.releaseAt && t >= p.releaseAt) || (!p.releaseAt && t >= p.endsAt)) {
      let m = null;
      try { m = await fetchMember(p.userId); }
      catch (err) { if (err.code !== 10007) { console.error('[PURGATOIRE] Lecture membre échouée, nouvel essai au prochain tick :', p.userId, err); continue; } }
      if (m) {
        try { await m.roles.remove(DAMNED_ROLE_ID, 'Fin de la peine du purgatoire'); }
        catch (err) { console.error('[PURGATOIRE] Rôle non retiré, nouvel essai au prochain tick :', p.userId, err); continue; }
      }
      p.active = false; p.endedAt = t;
      const ch = await fetchChannel(PURGATORY_CHANNEL_ID); await ch?.send(`🔓 <@${p.userId}> a quitté le purgatoire.`, { allowedMentions: { users: [p.userId] } }).catch(() => {}); save(); continue;
    }
    if (t >= p.nextTauntAt) {
      if (isTauntWindow(new Date(t))) {
        const ch = await fetchChannel(PURGATORY_CHANNEL_ID); await ch?.send(`<@${p.userId}> ${randomTaunt()}`, { allowedMentions: { users: [p.userId] } }).catch(() => {});
      }
      p.nextTauntAt = nextDailyAt(); if (p.nextTauntAt <= t) p.nextTauntAt += 24 * 60 * 60 * 1000; save();
    }
  }
  for (const a of Object.values(s.appeals)) {
    if (a.closed) continue;
    if (t >= a.endsAt) {
      a.closed = true; const total = a.yes.length + a.no.length, passed = total > 0 && a.yes.length / total >= .5;
      const p = s.damned[a.personId];
      if (passed && p?.active) p.releaseAt = t + 24 * 60 * 60 * 1000;
      const ch = await fetchChannel(PURGATORY_CHANNEL_ID);
      await ch?.send(passed ? `🕊️ <@${a.personId}> — le vote est en ta faveur (${a.yes.length}/${total}). Tu reviendras parmi les vivant.es dans 24h.` : `⛓️ <@${a.personId}> — l’appel n’a pas atteint 50 % de votes « Libérer » (${a.yes.length}/${total}). La condamnation continue.` , { allowedMentions: { users: [a.personId] } }).catch(() => {});
      for (const mid of a.messages) { const vch = await fetchChannel(ROULETTE_CHANNEL_ID); const m = await vch?.messages.fetch(mid).catch(() => null); if (m) await m.edit({ components: [] }).catch(() => {}); }
      save(); continue;
    }
    if (t >= a.nextRefreshAt) {
      const ch = await fetchChannel(ROULETTE_CHANNEL_ID); if (ch) {
        const prevId = a.messages[a.messages.length-1], prev = await ch.messages.fetch(prevId).catch(() => null);
        if (prev) await prev.edit({ components: [] }).catch(() => {});
        const m = await ch.send({ content: `🔁 Rappel du vote d’appel pour <@${a.personId}>`, embeds: [new EmbedBuilder().setColor(0x8e44ad).setTitle('Vote d’appel toujours ouvert').setDescription(`Clôture <t:${Math.floor(a.endsAt/1000)}:R> · seuil de libération : **50 %** des votes exprimés.`).addFields({ name: 'Résultat actuel', value: `🕊️ ${a.yes.length} · ⛓️ ${a.no.length}` })], components: [voteRow(a.id)], allowedMentions: { users: [a.personId] } });
        a.messages.push(m.id);
      }
      a.nextRefreshAt = t + 60 * 60 * 1000; save();
    }
  }
}
function initPurgatory(bridge) { ctx = bridge; }
function startPurgatory() { setInterval(() => tick().catch(e => console.error('[PURGATOIRE]', e)), 60 * 1000).unref?.(); }
module.exports = { initPurgatory, startPurgatory, appliquerPurgatoire, handleMessage, handleInteraction };

