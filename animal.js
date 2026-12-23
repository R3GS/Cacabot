const managedMedia=require('./social-media.js');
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

// !chat — idée d'Arlie. GIFs GIPHY sélectionnés par race/robe et couleur d'embed dédiée.
const CHAT_TYPES = [
    { nom: "siamois", color: 0xe2c8a4, gifs: ["sQC0wOu7b2Lrtu0lEz","bZ8o00D6qPpQ5bHBuR","tjl447TLwkc2ZiLrvF","LRMNfBGt6EWRbVInDC","kqVtkQ7MLCaQlR0AVo","4qj93RyxWyZuVl0LeJ","lck0BfsWrHeFUU63u1"] },
    { nom: "maine coon", color: 0x916748, gifs: ["hz2A9dpgDpOtWON4Is","3o7TKLEJwBX4xwdHCE","msHYYtIZOstdkHFYIU","uqtqZ344Ss23sguPIe"] },
    { nom: "sphynx", color: 0xd7a0a9, gifs: ["Gl1oO4P3JiceROYwH7","j4uYdHkbiXWcKWf8Q5","KD3nirngLb9sY","wpPZD8bLFhHWQ1G8iJ","WD590nJdXGQ15yzdyP"] },
    { nom: "ragdoll", color: 0xb7d4ee, gifs: ["UgvqvlxJMY24C8MfxE","Ygljbxtm5wb4eeHE4A","vgIlPyYsxiTcY"] },
    { nom: "british shorthair", color: 0x8996ae, gifs: ["udCvMtHNonr4YGHJik","j0ud6DfYxhXKHbGiuH","1qyJfknU8SP2CL3LIs","8BeXS4iTqJaz1GAcJ8"] },
    { nom: "chat roux", color: 0xe89a43, gifs: ["1YgP4kqids68Bmq5Jo","tqj4m9BRURayxQAIW9","QAviKXlqcDqc3TfV53","DF3lRT4KZ5udNJSnam","uSD8mRdwWHC7MpgxeA","GslAPiptF4I4gBBFnp","tvOLGZFBpMF3ls4vgZ","bOZUXZhW8UN8VuJ09U","kUImS4f4SIjPfkoQeh","tQk24uj0TxK4JQnP1L"] },
    { nom: "chat noir", color: 0x34343e, gifs: ["TJn5RoPddGuDJxmbUS","BJa0a20ni8yYHrQXfl","iMVRL7tE5Esy4steKI","h7pMtrceqHWrUWeJud","hUFVvUdVMNRrbTQ6ZS","8UHRbwN7ZKuvyDXhur","szK7pbZtV1VZyBm0jf","AjBiEfs7ssif9w7gWp"] },
    { nom: "chat blanc", color: 0xf5f2ea, gifs: ["5xYhyHDAMAsKPlLGzS","1yniLHvL3SPTSLuAxd","W2W77mCOdeC0O2hiE6","U8YnZV4sY66iKsx9Kv","ZDOkU46uVAwXiav418","ZEstBAhXtUK7Dw2ZFJ","cNTq0QLFaKuZEIJ0vL","vKR6yM2fqo9s36ZZH0","ibA1xRNO9SEm2u2DjH"] },
    { nom: "chat tigré", color: 0xa58b68, gifs: ["I1nwVpCaB4k36","C9NXANib5dtlbFCJVz","3o85xoi6nNqJQJ95Qc","YRhZGRdL5emK6vrUZj","WQ5EKMLzzmwEnfdUJy","feAn7KnJ73YyJKvKWi","VzBuiFbBN61Mxktt5P"] },
    { nom: "chat calico", color: 0xce8558, gifs: ["lrK0jAUe0m8dsnqCpn","mOh8CddAtS251WbhjS","VThThqyz3g0QTIQkh6","Af7J60LV3SjIqWXzzj","yXGSkJ1m9ntWn66BIp","40CDrke2T9WdvsX0Uw"] },
    { nom: "chat tuxedo", color: 0x656571, gifs: ["JQkKgxVpLBQYqZavkX","hbZyRIeRq28ACkCnjG","65J8Dy5Y41AKvnkEkr","lnlod3CXPcnGJNXqnc","JHHq7oAfSNubjlwFmb","26XzXT01DWjssZqIJn","H4Z0WPaFqdeOvRrJHL","vJXrDJAfnmK0EIXXkb","gtvTBbYg4JwtDqxiro","l3vRfe8UTkNSTP1f2"] }
];
const CHAT_MIAULEMENTS = [
    'meooow~', 'mreow', 'miaouuu~', 'rrraaawwrrr',
    'mweoooooow', 'mweow', 'mrrp ?', 'miiiiaou~',
    'mrrreow~', 'mew mew', 'meowww', 'mraou !', 'miaaaw~',
    'mrrrow :3', 'mweeeow~', 'miiip !'
];

async function envoyerChat(message) {
    const candidates=CHAT_TYPES.flatMap(chat=>managedMedia.active('chat:'+chat.nom,chat.gifs.map(id=>'https://media.giphy.com/media/'+id+'/giphy.gif')).map(url=>({chat,url})));
    const chosen=candidates[Math.floor(Math.random()*candidates.length)];
    const chat=chosen?.chat||CHAT_TYPES[0];
    const cri = freshCommunity315(CHAT_MIAULEMENTS, 'chat:miaulement');
    const url = chosen?.url;if(url)managedMedia.record('chat:'+chat.nom,url);

    // Discord charge directement le GIF dans l'embed : pas de téléchargement
    // bloquant, de clé API, de pièce jointe ni de message supplémentaire.
    await message.reply({
        embeds: [{
            color: chat.color,
            description: 'Tu es un **' + chat.nom + '** ! *' + cri + '*',
            ...(url?{image:{url}}:{})
        }],
        allowedMentions: { parse: [], repliedUser: false }
    });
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