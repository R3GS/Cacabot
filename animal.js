const {fresh:freshCommunity315,dailyIndex:dailyCommunity315}=require('./community-qol.js');
// =========================
//     LOGIQUE !ANIMAL
// =========================

function getAnimalResponse(message, cibleUser, botUserId) {
    const cible = cibleUser ?? message.mentions.users.first();

    const cibleNom = cible
        ? (message.guild?.members.cache.get(cible.id)?.displayName ?? cible.username)
        : null;

    const base = cible
        ? (cible.id === botUserId
            ? "Mon animal spirituel est..."
            : `Hmmm, l'animal spirituel de **${cibleNom}** est...`)
        : "Hmmm, ton animal spirituel est...";

    const animauxMasc = [
        "Un rat de RER", "Un pigeon", "Un chat errant", "Un renard", "Un dauphin", "Un corbeau", "Un hamster", "Un chien", "Un crapaud", "Un panda",
        "Un hérisson", "Un taureau", "Un papillon", "Un putain de moustique", "Un axolotl", "Un raton laveur", "Un perroquet", "Un singe",
        "Un poisson", "Un lièvre", "Un scarabée", "Un suricate", "Un éléphant", "Un rhinocéros", "Un toucan", "Un capybara", "Un cheval",
        "Un bousier", "Un pingouin", "Un Pikachu", "Un mulot", "Un cochon", "Un lion", "Un moucheron", "Un chevreuil", "Un castor", "Un chacal",
        "Un aigle", "Un dromadaire", "Un gorille", "Un guépard", "Un hibou", "Un hippopotame", "Un jaguar", "Un kangourou", "Un koala",
        "Un léopard", "Un lynx", "Un phoque", "Un serpent", "Un zèbre", "Un âne", "Un canard", "Un cerf", "Un chameau", "Un coq", "Un dindon",
        "Un lapin", "Un loup", "Un mouton", "Un ours", "Un sanglier", "Un tigre", "Un accarien", "Un crocodile", "Un alligator", "Un cochon dinde",
        "Un furet", "Un alpaga", "Un mille-pattes", "Un ver de terre", "Un bandicoot", "Un blaireau", "Un bonobo", "Un morse"
    ];

    const animauxFem = [
        "Une girafe", "Une loutre", "Une mouette", "Une hyène", "Une mouche", "Une fourmi", "Une horrible araignée", "Une mouche à merde", "Une chouette",
        "Une baleine", "Une hirondelle", "Une lionne", "Une louve", "Une jument", "Une chèvre", "Une chauve-souris", "Une gazelle", "Une vache",
        "Une grenouille", "Une biche", "Une guêpe", "Une brebis", "Une marmotte", "Une souris", "Une dinde", "Une oie", "Une poule", "Une taupe",
        "Une musaraigne", "Une abeille", "Une chienne", "Une chatte", "Une truie", "Une larve", "Une tortue", "Une pieuvre", "Une crevette",
        "Une autruche", "Une coccinelle", "Une belette", "Une sardine", "Une otarie", "Une panthère", "Une huître", "Une moule", "Une antilope"
    ];

    const etatsMasc = [
        "recherché pour le meurtre de 6 enfants.", "vétéran de la Seconde Guerre Mondiale.", "dépressif.", "gay.", "complètement con.", "bourré.",
        "perdu dans sa vie.", "plombier, mais aussi docteur, ingénieur, professeur, livreur de pizza, méchanicien, soldat, policier et astronaute.",
    ];

    const etatsFem = [
        "recherchée pour le meurtre de 6 enfants.", "dépressive.", "lesbienne.", "complètement conne.", "bourrée.", "perdue dans sa vie."
    ];

    const etatsNeutres = [
        "en burn-out.", "sous coke.", "qui a la diarrhée.", "alcoolique.", "casse-couilles.", "qui collectionne les bouchons de liège.", "qui fuit l'URSSAF.",
        "asthmatique.", "qui pue du cul.", "de merde.", "transgenre 🏳️‍⚧️", "sataniste.", "fan de Feldup.", "rockstar.", "addict à TikTok.",
        "avec un fort accent belge.", "qui vote RN.", "fan de Norman.", "avec 2 de QI.", "SDF.", "sous kétamine.", "qui s'est chié dessus.",
        "addict à l'Oasis Tropical.", "DJ en Teknival.", "de la mafia italienne.", "adepte du fameux «je ne suis pas raciste, j'ai un ami noir».",
        "coprophage.", "à la recherche du gros JDG.", "qui se lève à 4h du mat pour aller au taf.", "sous traitement hormonal.",
        "en manifestation LGBT.", "qui pleure sur un exercice de maths devant son père qui lui gueule dessus.", "genderfluid.",
        "en 4K Ultra HD IMAX Surround Dolby Digital.", "devant une série Netflix de merde.", "qui utilise la commande !destin.", "trisomique.",
        "qui étale son caca sur les murs.", "nostalgique des années 2000.", "transphobe.", "raciste.", "qui a raté 6 fois son bac.", "qui adore McFly & Calito."
    ];

    const isFem = Math.random() < 0.5;
    const animalList = isFem ? animauxFem : animauxMasc;
    const etatList = isFem ? [...etatsFem, ...etatsNeutres] : [...etatsMasc, ...etatsNeutres];

    const animal = freshCommunity315(animalList,"animal.js:animalList");
    const etat = freshCommunity315(etatList,"animal.js:etatList");

    return `${base}\n**${animal} ${etat}**`;
}

// !chat — idée d'Arlie. Chaque GIF est associé à sa race ou sa robe.
const CHAT_TYPES = [
    { nom: 'siamois', gifs: ['sQC0wOu7b2Lrtu0lEz', 'bZ8o00D6qPpQ5bHBuR'] },
    { nom: 'maine coon', gifs: ['hz2A9dpgDpOtWON4Is', '3o7TKLEJwBX4xwdHCE'] },
    { nom: 'sphynx', gifs: ['Gl1oO4P3JiceROYwH7', 'j4uYdHkbiXWcKWf8Q5'] },
    { nom: 'ragdoll', gifs: ['UgvqvlxJMY24C8MfxE', 'Ygljbxtm5wb4eeHE4A'] },
    { nom: 'british shorthair', gifs: ['udCvMtHNonr4YGHJik', '2ZlaaGXilTugQ0SAUG'] },
    { nom: 'chat roux', gifs: ['1YgP4kqids68Bmq5Jo', 'tqj4m9BRURayxQAIW9'] },
    { nom: 'chat noir', gifs: ['TJn5RoPddGuDJxmbUS', 'eiAGZVfhXgCO2opL8H'] },
    { nom: 'chat blanc', gifs: ['l3vRbIXOu8QplSxck', 'iiE4JfK3mVdATsb2fx'] },
    { nom: 'chat tigré', gifs: ['I1nwVpCaB4k36', 'C9NXANib5dtlbFCJVz'] },
    { nom: 'chat calico', gifs: ['lrK0jAUe0m8dsnqCpn', 'mOh8CddAtS251WbhjS'] },
    { nom: 'chat tuxedo', gifs: ['JQkKgxVpLBQYqZavkX', 'hbZyRIeRq28ACkCnjG'] }
];
const CHAT_MIAULEMENTS = [
    'meooow~', 'mreow', 'miaouuu~', 'rrraaawwrrr',
    'mweoooooow', 'mweow', 'mrrp ?', 'miiiiaou~',
    'mrrreow~', 'mew mew', 'meowww', 'mraou !', 'miaaaw~',
    'mrrrow :3', 'mweeeow~', 'miiip !'
];

async function envoyerChat(message) {
    const chat = freshCommunity315(CHAT_TYPES, 'chat:type', x => x.nom);
    const gifId = freshCommunity315(chat.gifs, 'chat:gif:' + chat.nom);
    const cri = freshCommunity315(CHAT_MIAULEMENTS, 'chat:miaulement');
    const base = 'https://media.giphy.com/media/' + gifId + '/';
    const content = 'Tu es un **' + chat.nom + '** ! *' + cri + '*';
    const allowedMentions = { parse: [], repliedUser: false };
    let gif = null;
    // Pièce jointe légère ; délai et taille bornés pour éviter les lenteurs.
    try {
        const response = await fetch(base + '200w.gif', { signal: AbortSignal.timeout(2500) });
        const max = 1024 * 1024;
        if (response.ok && response.body && Number(response.headers.get('content-length') || 0) <= max) {
            const reader = response.body.getReader();
            const morceaux = [];
            let taille = 0;
            while (true) {
                const { done, value } = await reader.read();
                if (done) {
                    const buffer = Buffer.concat(morceaux, taille);
                    if (/^GIF8[79]a$/.test(buffer.subarray(0, 6).toString('ascii'))) gif = buffer;
                    break;
                }
                taille += value.byteLength;
                if (taille > max) { await reader.cancel(); break; }
                morceaux.push(Buffer.from(value));
            }
        } else if (response.body) {
            await response.body.cancel();
        }
    } catch { /* En cas de problème réseau, utiliser le lien du même GIF. */ }
    if (gif) {
        try {
            await message.reply({ content, files: [{ attachment: gif, name: 'chat.gif' }], allowedMentions });
            return;
        } catch { /* Par exemple si les pièces jointes sont interdites. */ }
    }
    await message.reply({ content: content + '\n' + base + 'giphy.gif', allowedMentions });
}

async function handleAnimalMessage(message, response, client, helpers) {
    if (message.content.trim().toLowerCase() === '!chat') {
        await envoyerChat(message);
        return true;
    }
    if (!response?.needsMention) return false;

    const args = message.content.trim().split(/\s+/).slice(1).join(" ");
    if (!message.mentions.users.first() && args.length > 0 && helpers?.findMemberByName) {
        const result = helpers.findMemberByName(message.guild, args);
        if (result.multiple && helpers?.askDisambiguation) {
            helpers.askDisambiguation(message, message.guild, result.candidates, (user) => {
                message.reply(getAnimalResponse(message, user, client.user.id));
            });
            return true;
        }
        if (result.found) {
            await message.reply(getAnimalResponse(message, result.found.user, client.user.id));
            return true;
        }
    }
    await message.reply(getAnimalResponse(message, null, client.user.id));
    return true;
}

async function handleAnimalSlash(interaction, client) {
    if (interaction.commandName !== 'animal') return false;
    const cibleUser = interaction.options.getUser('membre') ?? interaction.user;
    await interaction.reply(getAnimalResponse(interaction, cibleUser, client?.user?.id));
    return true;
}

module.exports = {
    getAnimalResponse,
    handleAnimalMessage,
    handleAnimalSlash
};