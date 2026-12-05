'use strict';

// Noms et accords propres au BMC. Les noms officiels restent inchangés.
// m/f/mp/fp : nom commun ; proper : nom propre ; poss : possessif ; quote : citation.
// mass/count/adj : particularités du déterminant. u : accord inconnu, tournure neutre.
const CARD_GRAMMAR = Object.freeze({
    "1-1": ["m","pain d’Epsys","definite"],
    "1-12": ["m","pneu"],
    "1-13": ["f","Monster Blanche"],
    "1-14": ["f","Monster Blanche"], // Holographique : non distribuée en mini-jeu.
    "1-41": ["f","cravate d’Epsys","definite"],
    "1-58": ["m","PC MASTER RACE ULTRA 3000"],
    "1-40": ["m","couteau à caca"],
    "1-43": ["m","autre pneu"],
    "1-53": ["m","Tasty Crousty"],
    "1-60": ["f","Maid Dress"],
    "1-30": ["f","dinde de Thanksgiving"],
    "1-44": ["f","Sainte Monster","definite"],
    "1-52": ["m","Bailey Comté","mass"],
    "1-65": ["mp","meilleurs TCG","adj"],
    "1-17": ["fp","pâtes de la hess"],
    "1-20": ["f","piscine de jus de Feldup","definite"],
    "1-51": ["m","iceberg d’Epsys","definite"],
    "1-66": ["fp","lunettes de Pepys","definite"],
    "2-10": ["proper","Tails Doll","f"],
    "2-127": ["m","RER B"],
    "2-128": ["m","strapontin"],
    "2-129": ["f","lampe","definite"],
    "2-142": ["fp","larmes de fachos"],
    "2-146": ["proper","Jerry","u"],
    "2-158": ["f","eau d’amande","mass"],
    "2-159": ["fp","cloches"],
    "2-167": ["f","veste en cuir"],
    "2-20": ["fp","8 pages de Slender","countDefinite"],
    "2-40": ["m","Lorem Ipsum"],
    "2-6": ["m","faux PNG"],
    "2-61": ["f","raclette","mass"],
    "2-88": ["m","Tupperware dégueulasse"],
    "2-89": ["proper","SCP-035","m"],
    "2-96": ["f","chaussette trouée"],
    "2-100": ["f","pomme dorée"],
    "2-141": ["fp","Doc Martens"],
    "2-156": ["fp","Crocs Cars"],
    "2-115": ["m","plateau du Crous"],
    "2-116": ["proper","Kasane Pearto","f"],
    "2-46": ["m","fursuit"],
    "2-49": ["m","Coca bien frais chacal"],
    "2-66": ["f","chaise bleue"],
    "2-9": ["f","brique"],
    "2-33": ["proper","Boolal","m"],
    "2-8": ["m","Labubu"],
    "2-86": ["m","bob grenouille"],
    "1-10": ["proper","Sylvain Lévy","m"],
    "1-2": ["proper","Ottilie","f"],
    "1-4": ["proper","Raphaël Glucksmann","m"],
    "1-8": ["proper","Baldcron","u"],
    "1-81": ["proper","Epsys","u"],
    "1-24": ["proper","Feldup","m"],
    "1-46": ["proper","Gappy","m"],
    "1-48": ["proper","Jean-Luc Mélenchon","m"],
    "1-74": ["proper","Golden Epsys","u"],
    "1-82": ["proper","Evil Epsys","u"],
    "1-22": ["proper","Bhaltruu","u"],
    "1-29": ["proper","Kylian Gicleux","m"],
    "1-3": ["proper","Shin","u"],
    "1-47": ["proper","Jordan Bardella","m"],
    "1-5": ["proper","Pepys","u"],
    "1-7": ["m","compte abandonné d’Epsys","definite"],
    "1-15": ["proper","Philippe Poutou","m"],
    "1-23": ["proper","Eric Sandoval","m"],
    "1-35": ["proper","Cacabot","m"],
    "1-37": ["proper","KinitoPET","m"],
    "1-50": ["proper","Jérémy","m"],
    "1-75": ["proper","Mossy","u"],
    "1-76": ["proper","BDN","u"],
    "2-104": ["proper","Jean-Marie Bigard","m"],
    "2-106": ["proper","Laughing Jack","m"],
    "2-108": ["proper","Jeff the Killer","m"],
    "2-119": ["proper","Théobabac","u"],
    "2-120": ["proper","SCP-173","m"],
    "2-131": ["proper","Huggy Wuggy","m"],
    "2-138": ["proper","Siphano","m"],
    "2-143": ["proper","Squeezie Prime 2015","m"],
    "2-144": ["m","intruder","definite"],
    "2-157": ["proper","Passe-Partout","m"],
    "2-174": ["proper","Frank Lebœuf","m"],
    "2-22": ["proper","Sayori","f"],
    "2-39": ["proper","Caine","m"],
    "2-43": ["proper","Sirenhead","m"],
    "2-5": ["proper","Foxy","m"],
    "2-50": ["proper","Gabriel Attal","m"],
    "2-52": ["proper","Boomy the Cat","m"],
    "2-53": ["m","JDG","definite"],
    "2-63": ["proper","Slenderman","m"],
    "2-65": ["proper","JP","u"],
    "2-73": ["proper","Hatsune Miku","f"],
    "2-80": ["proper","Notseriou's","u"],
    "2-82": ["proper","Philippe Etchebest","m"],
    "2-83": ["proper","Baldi","m"],
    "2-95": ["proper","Balloon Boy","m"],
    "2-111": ["proper","Circus Baby","f"],
    "2-114": ["proper","Kasane Teto","f"],
    "2-125": ["proper","SCP-049","m"],
    "2-162": ["proper","Herobrine","m"],
    "2-176": ["proper","Golden Freddy","m"],
    "2-19": ["poss","ta mère la pute","f"],
    "2-23": ["proper","Monika","f"],
    "2-31": ["proper","Poppy","f"],
    "2-35": ["proper","Charlie Kirk","m"],
    "2-58": ["proper","Jax (Maid Dress)","m"],
    "2-70": ["proper","Sylvain Durif","m"],
    "2-72": ["proper","Hyaeros","u"],
    "2-78": ["proper","Emmanuel Macron","m"],
    "2-11": ["proper","David Guiraud","m"],
    "2-112": ["proper","Farod","m"],
    "2-113": ["proper","Josh Hutcherson","m"],
    "2-133": ["proper","Eddy Malou","m"],
    "2-140": ["proper","Lacey","f"],
    "2-148": ["proper","Marine Le Pen","f"],
    "2-160": ["proper","PipiBot","m"],
    "2-169": ["proper","Jamy Gourmaud","m"],
    "2-21": ["proper","Yuri","f"],
    "2-3": ["proper","Freddy Fazbear","m"],
    "2-36": ["proper","Pomni","f"],
    "2-37": ["proper","Jax","m"],
    "2-4": ["proper","Chica","f"],
    "2-42": ["proper","Alan Resnick","m"],
    "2-44": ["proper","Montgomery Gator","m"],
    "2-57": ["proper","Bon","m"],
    "2-67": ["proper","Michel Drucker","m"],
    "2-68": ["proper","Uboa","u"],
    "2-7": ["proper","Salad Fingers","m"],
    "2-85": ["proper","Patrick Balkany","m"],
    "2-97": ["proper","Ben Drowned","m"],
    "2-1": ["proper","Bonnie","m"],
    "2-12": ["m","Enderman"],
    "2-123": ["proper","BonziBuddy","m"],
    "2-124": ["proper","Éric Zemmour","m"],
    "2-135": ["proper","Puppet","f"],
    "2-152": ["proper","Shrek","m"],
    "2-154": ["proper","Springtrap","m"],
    "2-16": ["m","Gros JDG","definite"],
    "2-166": ["proper","SCP-096","m"],
    "2-168": ["m","Gigachad","definite"],
    "2-172": ["proper","THÉA","f"],
    "2-173": ["proper","Lockpin","u"],
    "2-175": ["proper","Funtime Foxy","u"],
    "2-25": ["proper","Natsuki","f"],
    "2-29": ["proper","Bendy","m"],
    "2-38": ["proper","Ribbit","u"],
    "2-41": ["proper","Gorefield","m"],
    "2-55": ["proper","Purple Guy","m"],
    "2-59": ["proper","Duolingo","u"],
    "2-69": ["proper","Cthulhu","m"],
    "2-76": ["proper","Sonic.exe","m"],
    "2-99": ["proper","Gaster","m"],
});
const BLANK = '〔…〕';
const warned = new Set();

function cardGrammar(card) {
    const name = String(card?.baseName || card?.name || '').replace(/\s+(?:Full Art|Holographique|Négative)$/iu, '').trim();
    const meta = CARD_GRAMMAR[String(card?.id)];
    if (meta) return { type: meta[0], noun: meta[1], gender: ['proper','poss','quote'].includes(meta[0]) ? (meta[2] || 'u') : meta[0], special: meta[2] || '', known: true };
    const key = String(card?.id || name);
    if (!warned.has(key)) {
        warned.add(key);
        console.warn('[BMC] Carte sans métadonnées grammaticales : ' + key + ' (' + name + ')');
    }
    return { type: 'proper', noun: name, gender: 'u', special: '', known: false };
}

const plural = g => g.gender === 'mp' || g.gender === 'fp';
const feminine = g => g.gender === 'f' || g.gender === 'fp';
const vowel = s => /^[aeiouyàâäéèêëîïôöùûüÿœæ]/iu.test(s) || /^(?:heure|histoire|homme|hôpital|hôtel|honneur|hiver|huile|humeur|hérit|héroïne)/iu.test(s);
function upperFirst(s) { return s.replace(/^\p{L}/u, c => c.toLocaleUpperCase('fr')); }
function article(g, mode) {
    const n = g.noun, pl = plural(g), f = feminine(g);
    // Ces cartes désignent un objet précis : article défini par défaut.
    if (g.special === 'definite' && mode === 'ind') mode = 'def';
    if (mode === 'raw') return n;
    if (g.type === 'quote') {
        const q = '« ' + n + ' »';
        return mode === 'a' ? 'à ' + q : mode === 'de' ? 'de ' + q : q;
    }
    if (g.type === 'proper' || g.type === 'poss') {
        return mode === 'a' ? 'à ' + n : mode === 'de' ? (vowel(n) ? 'd’' : 'de ') + n : n;
    }
    if (g.special === 'count' || g.special === 'countDefinite') {
        if (mode === 'ind' || mode === 'part') return g.special === 'countDefinite' ? 'les ' + n : n;
        if (mode === 'a') return 'aux ' + n;
        if (mode === 'de') return 'des ' + n;
        return 'les ' + n;
    }
    const v = vowel(n);
    if (mode === 'def') return pl ? 'les ' + n : v ? 'l’' + n : (f ? 'la ' : 'le ') + n;
    if (mode === 'a') return pl ? 'aux ' + n : v ? 'à l’' + n : (f ? 'à la ' : 'au ') + n;
    if (mode === 'de' || mode === 'part' || (mode === 'ind' && g.special === 'mass')) {
        if (pl) return mode === 'part' && g.special === 'adj' ? 'de ' + n : 'des ' + n;
        return v ? 'de l’' + n : (f ? 'de la ' : 'du ') + n;
    }
    if (pl) return (g.special === 'adj' ? 'de ' : 'des ') + n;
    return (f ? 'une ' : 'un ') + n;
}

function completePhrase(phrase, cards, definition, withSegments = false) {
    const parts = String(phrase || '').split(BLANK);
    const grammars = Array.from({ length: Math.max(0, parts.length - 1) }, (_, i) => cards?.[i] ? cardGrammar(cards[i]) : null);
    const modes = definition?.slots || [];
    if (definition?.vote && grammars[0] && grammars[0].type !== 'proper') parts[0] = parts[0].replace(/voté $/u, 'voté pour ');
    const first = grammars[0];
    if (first && definition?.agreement === 'modo') {
        const ending = feminine(first) ? 'e' : '';
        parts[1] = parts[1].replace(/^ est devenu modo/u, first.gender === 'u' ? ' a rejoint la modération' : plural(first) ? ' sont devenu' + ending + 's modos' : ' est devenu' + ending + ' modo');
    }
    if (first && definition?.agreement === 'president') {
        const f = feminine(first);
        const replacement = first.gender === 'u' ? ' ferait très bonne figure à la présidence' :
            plural(first) ? ' feraient d’excellent' + (f ? 'es présidentes' : 's présidents') : f ? ' ferait une excellente présidente' : ' ferait un excellent président';
        parts[1] = parts[1].replace(/^ ferait un\.e excellent\.e président\.e/u, replacement);
    }
    if (first && definition?.agreement === 'programme') {
        parts[1] = parts[1].replace(/^ obligatoire/u, ' obligatoire' + (plural(first) ? 's' : ''));
    }
    let out = parts[0] || '';
    const spans = [];
    for (let i = 0; i < grammars.length; i++) {
        const g = grammars[i], mode = modes[i] || 'ind';
        if (!g) { out += BLANK + (parts[i+1] || ''); continue; }
        if (mode === 'a') out = out.replace(/(^|\s)à\s+$/iu, '$1');
        if (mode === 'de') out = out.replace(/\bde\s+$/iu, '');
        if (mode === 'part') out = out.replace(/\bdu\s+$/iu, '');
        let value = article(g, mode);
        if (plural(g) && mode !== 'raw') {
            out = out.replace(/\bce serait\s+$/iu, 'ce seraient ').replace(/\bc[’']est\s+$/iu, m => /^C/u.test(m) ? 'Ce sont ' : 'ce sont ');
        }
        if (vowel(value)) out = out.replace(/\bque\s+$/iu, m => /^Q/u.test(m) ? 'Qu’' : 'qu’');
        if (!out.trim() || /[.!?]\s+$/u.test(out)) value = upperFirst(value);
        if (withSegments && g.noun) {
            const at = value.toLocaleLowerCase('fr').lastIndexOf(g.noun.toLocaleLowerCase('fr'));
            if (at >= 0) spans.push({ start: out.length + at, end: out.length + at + g.noun.length, cardIndex: i });
        }
        out += value + (parts[i+1] || '');
    }
    if (!withSegments) return out;
    const segments = [];
    let cursor = 0;
    for (const span of spans) {
        if (span.start > cursor) segments.push({ text: out.slice(cursor, span.start) });
        segments.push({ text: out.slice(span.start, span.end), cardIndex: span.cardIndex });
        cursor = span.end;
    }
    if (cursor < out.length) segments.push({ text: out.slice(cursor) });
    return segments;
}

module.exports = { completePhrase, cardGrammar, CARD_GRAMMAR };
