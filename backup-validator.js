'use strict';

const crypto = require('node:crypto');

// Validation sans mutation : refuser les sauvegardes tronquées plutôt
// que démarrer avec des inventaires ou des statistiques vides.
const isRecord = value =>
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value);

function computeBackupChecksum(payload) {
    const clone = { ...payload };
    delete clone.integrity;
    return crypto.createHash('sha256')
        .update(JSON.stringify(clone))
        .digest('hex');
}

function validateBackup(payload) {
    if (!isRecord(payload)) return { valid: false, reason: 'racine invalide' };

    if ('snapshotSequence315' in payload && (!Number.isSafeInteger(payload.snapshotSequence315) || payload.snapshotSequence315 < 1)) {
        return {valid:false,reason:'séquence de sauvegarde invalide'};
    }

    // Compatibilité : les anciennes sauvegardes n'ont pas d'empreinte.
    // Toute sauvegarde qui en fournit une doit impérativement la valider.
    if ('integrity' in payload) {
        if (
            !isRecord(payload.integrity) ||
            payload.integrity.algorithm !== 'sha256' ||
            !/^[a-f0-9]{64}$/.test(payload.integrity.value || '') ||
            computeBackupChecksum(payload) !== payload.integrity.value
        ) {
            return { valid: false, reason: 'empreinte de sauvegarde invalide' };
        }
    }

    // Une sauvegarde historique peut précéder l'ajout de certaines
    // fonctionnalités. Ne jamais exiger une section qui n'existait
    // pas encore dans les anciens formats.
    // Ne pas traiter une version explicitement inconnue comme un
    // ancien format : cela permettrait de contourner les sections v3.
    if (
        'versionMajor' in payload &&
        (!Number.isInteger(payload.versionMajor) || payload.versionMajor < 1 || payload.versionMajor > 3)
    ) {
        return { valid: false, reason: 'version de sauvegarde inconnue' };
    }

    const version3 = payload.versionMajor === 3;
    const required = [
        ['messages', payload.messages],
        ['tcgData', payload.tcgData],
        ['tcgData.users', payload.tcgData?.users],
        ...(version3 ? [
            ['battlePassData', payload.battlePassData],
            ['motusStats', payload.motusStats],
            ['penduStats', payload.penduStats],
            ['roulette', payload.roulette]
        ] : [])
    ];

    // Même pour les sauvegardes historiques, une section présente
    // mais corrompue doit provoquer un refus, jamais une conversion
    // silencieuse en données vides.
    for (const name of ['battlePassData', 'motusStats', 'penduStats', 'roulette']) {
        if (name in payload && !isRecord(payload[name])) {
            return { valid: false, reason: 'section invalide : ' + name };
        }
    }

    for (const [name, value] of required) {
        if (!isRecord(value)) {
            return { valid: false, reason: 'section absente ou invalide : ' + name };
        }
    }

    // Une sauvegarde partielle ne doit jamais écraser un état complet.
    // Les sauvegardes historiques légitimes sont essayées dans l'ordre.
    const optionalRecords = [
        'birthdays', 'birthdayChannels', 'birthdayLastAnnouncements',
        'daily', 'weekly', 'monthly', 'youtubeWatch',
        'reactionRoles', 'motusData', 'rebusStats', 'penduData',
        'welcomeData', 'warns', 'destitutionVotes', 'suggestions',
        'avertissementsRedemarrageMinijeux'
    ];
    for (const name of optionalRecords) {
        if (name in payload && !isRecord(payload[name])) {
            return { valid: false, reason: 'section invalide : ' + name };
        }
    }

    // Les tableaux/états présents doivent conserver leur type,
    // sinon les valeurs par défaut du chargement masqueraient
    // une corruption de données.
    for (const name of ['quotes', 'bugs']) {
        if (name in payload && !Array.isArray(payload[name])) {
            return { valid: false, reason: 'section invalide : ' + name };
        }
    }
    for (const name of ['penduPublicationPending', 'rebusSessionData']) {
        if (name in payload && payload[name] !== null && !isRecord(payload[name])) {
            return { valid: false, reason: 'section invalide : ' + name };
        }
    }
    if (
        'numeroBuild' in payload &&
        (!Number.isInteger(payload.numeroBuild) || payload.numeroBuild < -1)
    ) {
        return { valid: false, reason: 'numéro de build invalide' };
    }

    for (const [id, user] of Object.entries(payload.tcgData.users)) {
        if (!isRecord(user)) {
            return { valid: false, reason: 'inventaire RegaDex invalide : ' + id };
        }
        // Older backups may omit fields, but a present balance or quantity
        // must never be silently converted to zero on restoration.
        for (const field of ['points', 'gems', 'freeBoosters']) {
            if (field in user && (!Number.isFinite(user[field]) || user[field] < 0 || user[field] > Number.MAX_SAFE_INTEGER)) {
                return { valid: false, reason: 'solde RegaDex invalide : ' + id + '/' + field };
            }
        }
        for (const field of ['cards', 'inventory']) {
            if (!(field in user)) continue;
            if (!isRecord(user[field]) || Object.values(user[field]).some(n => !Number.isSafeInteger(n) || n < 0)) {
                return { valid: false, reason: 'quantité RegaDex invalide : ' + id + '/' + field };
            }
        }
    }

    // Recent modules are optional for historical exports, but malformed
    // records must not silently disappear during hydration.
    const id = value => typeof value === 'string' && /^\d{17,20}$/.test(value);
    if ('security315' in payload) {
        const s = payload.security315;
        if (!isRecord(s)) return {valid:false,reason:'sécurité invalide'};
        for (const key of ['tribunalRoles','tribunals','locks']) {
            if (!(key in s)) continue;
            if (!isRecord(s[key])) return {valid:false,reason:'sécurité invalide : '+key};
            for (const [k,v] of Object.entries(s[key])) {
                const permission=x=>[true,false,null].includes(x);
                const ok=key==='tribunalRoles'?Array.isArray(v)&&v.every(id):
                    key==='tribunals'?isRecord(v)&&id(v.channelId):
                    permission(v)||(isRecord(v)&&permission(v.everyone)&&permission(v.staff));
                if (!id(k)||!ok) return {valid:false,reason:'sécurité invalide : '+key+'/'+k};
            }
        }
    }
    if ('ama315' in payload) {
        const a=payload.ama315;
        if (!isRecord(a)) return {valid:false,reason:'AMA invalide'};
        for (const [key,v] of Object.entries(a)) {
            if (!isRecord(v)||v.id!==key||!id(v.guild)||typeof v.title!=='string'||typeof v.text!=='string'||typeof v.label!=='string'||!Number.isInteger(v.color)||v.color<0||v.color>0xffffff||!Array.isArray(v.answers))
                return {valid:false,reason:'AMA invalide : '+key};
            const seen=new Set();
            for(const r of v.answers){
                if(!isRecord(r)||!id(r.id)||seen.has(r.id)||typeof r.key!=='string'||!Number.isFinite(r.at)||typeof r.text!=='string'||!(r.user===null||id(r.user))||(v.anon&&r.user!==null))
                    return {valid:false,reason:'réponse AMA invalide : '+key};
                seen.add(r.id);
            }
        }
    }
    return { valid: true };
}

module.exports = { validateBackup, computeBackupChecksum };
