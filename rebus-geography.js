'use strict';
const pool = [
  [
    "🗼🥐🇫🇷",
    "paris"
  ],
  [
    "🗼🍣🇯🇵",
    "tokyo"
  ],
  [
    "🗽🍎🚕",
    "new york",
    "nyc",
    "new york city"
  ],
  [
    "🎡🕰️🇬🇧",
    "londres",
    "london"
  ],
  [
    "🏛️🍕🇮🇹",
    "rome",
    "roma"
  ],
  [
    "🚲🌷🇳🇱",
    "amsterdam"
  ],
  [
    "🧱🐻🇩🇪",
    "berlin"
  ],
  [
    "🐻⚽🇪🇸",
    "madrid"
  ],
  [
    "⛪⚽🇪🇸",
    "barcelone",
    "barcelona"
  ],
  [
    "🌉🚋🇵🇹",
    "lisbonne",
    "lisbon",
    "lisboa"
  ],
  [
    "🏛️🦉🇬🇷",
    "athenes",
    "athens"
  ],
  [
    "🕌🌉🇹🇷",
    "istanbul",
    "constantinople"
  ],
  [
    "🔺🐫🇪🇬",
    "le caire",
    "caire",
    "cairo"
  ],
  [
    "🕌🟥🇲🇦",
    "marrakech",
    "marrakesh"
  ],
  [
    "🏙️🏜️🇦🇪",
    "dubai",
    "dubaï"
  ],
  [
    "🧱🐉🇨🇳",
    "pekin",
    "beijing"
  ],
  [
    "🎤📱🇰🇷",
    "seoul"
  ],
  [
    "🏯🛺🇹🇭",
    "bangkok"
  ],
  [
    "🏰🟥🇷🇺",
    "moscou",
    "moscow"
  ],
  [
    "⚛️🍟🇧🇪",
    "bruxelles",
    "brussels"
  ],
  [
    "🚤🎭🇮🇹",
    "venise",
    "venice"
  ],
  [
    "🏖️☀️🇫🇷",
    "nice"
  ],
  [
    "⚓🧼🇫🇷",
    "marseille"
  ],
  [
    "🦁🍴🇫🇷",
    "lyon"
  ],
  [
    "🍷🍇🇫🇷",
    "bordeaux"
  ],
  [
    "🧱🩷🇫🇷",
    "toulouse"
  ],
  [
    "🏰🥨🇫🇷",
    "strasbourg"
  ],
  [
    "🍺🍟🇫🇷",
    "lille"
  ],
  [
    "🌉🌁🇺🇸",
    "san francisco",
    "sf"
  ],
  [
    "🎬🌴🇺🇸",
    "los angeles",
    "la"
  ],
  [
    "🎰🏜️🇺🇸",
    "las vegas",
    "vegas"
  ],
  [
    "🏛️🏠🇺🇸",
    "washington dc",
    "washington"
  ],
  [
    "🏖️🌴🇺🇸",
    "miami"
  ],
  [
    "🍁🥯🇨🇦",
    "montreal"
  ],
  [
    "🗿🎉🇧🇷",
    "rio de janeiro",
    "rio"
  ],
  [
    "🎭⛵🇦🇺",
    "sydney"
  ],
  [
    "🥐🧀🗼",
    "france"
  ],
  [
    "🍕🍝🏛️",
    "italie",
    "italy"
  ],
  [
    "🥨🍺🏰",
    "allemagne",
    "germany"
  ],
  [
    "💃🥘🐂",
    "espagne",
    "spain"
  ],
  [
    "🌊🐟🍷",
    "portugal"
  ],
  [
    "🍫🧇🍟",
    "belgique",
    "belgium"
  ],
  [
    "🌷🚲🧀",
    "pays bas",
    "netherlands",
    "hollande"
  ],
  [
    "⌚🧀🏔️",
    "suisse",
    "switzerland"
  ],
  [
    "🎻🏔️🎼",
    "autriche",
    "austria"
  ],
  [
    "🍀🌈🍺",
    "irlande",
    "ireland"
  ],
  [
    "🏰☕👑",
    "royaume uni",
    "uk",
    "united kingdom"
  ],
  [
    "🏛️🫒🌊",
    "grece",
    "greece"
  ],
  [
    "🕌🧿🥙",
    "turquie",
    "turkey"
  ],
  [
    "🌋❄️♨️",
    "islande",
    "iceland"
  ],
  [
    "🌲🏔️🛶",
    "norvege",
    "norway"
  ],
  [
    "🫎🏒🛋️",
    "suede",
    "sweden"
  ],
  [
    "🧱🚲🧜‍♀️",
    "danemark",
    "denmark"
  ],
  [
    "🧖❄️🦌",
    "finlande",
    "finland"
  ],
  [
    "🐻❄️🪆",
    "russie",
    "russia"
  ],
  [
    "🐉🥟🏯",
    "chine",
    "china"
  ],
  [
    "🍣🗻🌸",
    "japon",
    "japan"
  ],
  [
    "🎤🥬📱",
    "coree du sud",
    "south korea",
    "coree"
  ],
  [
    "🛕🐘🍛",
    "inde",
    "india"
  ],
  [
    "🛕🍜🐘",
    "thailande",
    "thailand"
  ],
  [
    "🛵🍜🌾",
    "vietnam"
  ],
  [
    "🏺🐫🔺",
    "egypte",
    "egypt"
  ],
  [
    "🕌🍵🏜️",
    "maroc",
    "morocco"
  ],
  [
    "🦁🌍🏉",
    "afrique du sud",
    "south africa"
  ],
  [
    "🍁🏒🦫",
    "canada"
  ],
  [
    "🗽🍔🏈",
    "etats unis",
    "usa",
    "united states",
    "etatsunis"
  ],
  [
    "🌮🌵🎺",
    "mexique",
    "mexico"
  ],
  [
    "🚬🎵🏝️",
    "cuba"
  ],
  [
    "☕⚽🌴",
    "bresil",
    "brazil"
  ],
  [
    "🧉⚽🥩",
    "argentine",
    "argentina"
  ],
  [
    "🦙🏔️🏺",
    "perou",
    "peru"
  ],
  [
    "🦘🐨🏄",
    "australie",
    "australia"
  ],
  [
    "🥝🐑🏔️",
    "nouvelle zelande",
    "new zealand",
    "nz"
  ],
  [
    "🏎️💎🇲🇨",
    "monaco"
  ],
  [
    "🎵🏃🇯🇲",
    "jamaique",
    "jamaica"
  ],
  [
    "🚀🧱🇰🇵",
    "coree du nord",
    "north korea"
  ],
  [
    "🟡🥫🇫🇷",
    "dijon"
  ],
  [
    "🌶️🏔️🇨🇱",
    "chili",
    "chile"
  ],
  [
    "🥟🦅🇵🇱",
    "pologne",
    "poland"
  ],
  [
    "🏰🍺🇨🇿",
    "tchequie",
    "republique tcheque",
    "czechia"
  ],
  [
    "♨️🌶️🇭🇺",
    "hongrie",
    "hungary"
  ],
  [
    "🧛🏰🇷🇴",
    "roumanie",
    "romania"
  ],
  [
    "☕💃🇨🇴",
    "colombie",
    "colombia"
  ],
  [
    "⚽🦁🇸🇳",
    "senegal"
  ],
  [
    "🏛️🏖️🇹🇳",
    "tunisie",
    "tunisia"
  ],
  [
    "🏜️🌙🇩🇿",
    "algerie",
    "algeria"
  ],
  [
    "🛢️🏙️🇦🇪",
    "emirats arabes unis",
    "eau",
    "uae",
    "emirats"
  ]
];
const metadata = {
  "paris": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "La Seine traverse cette capitale."
  },
  "tokyo": {
    "type": "Ville",
    "region": "Japon, Asie",
    "clue": "Le célèbre passage piéton de Shibuya s'y trouve."
  },
  "new york": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "On la surnomme la Grosse Pomme."
  },
  "londres": {
    "type": "Ville",
    "region": "Royaume-Uni, Europe",
    "clue": "Big Ben domine le quartier de Westminster."
  },
  "rome": {
    "type": "Ville",
    "region": "Italie, Europe",
    "clue": "Le Colisée est son monument le plus connu."
  },
  "amsterdam": {
    "type": "Ville",
    "region": "Pays-Bas, Europe",
    "clue": "Les canaux et les vélos font partie de son paysage."
  },
  "berlin": {
    "type": "Ville",
    "region": "Allemagne, Europe",
    "clue": "Un mur a séparé cette ville jusqu'en 1989."
  },
  "madrid": {
    "type": "Ville",
    "region": "Espagne, Europe",
    "clue": "Le stade Santiago-Bernabéu s'y trouve."
  },
  "barcelone": {
    "type": "Ville",
    "region": "Espagne, Europe",
    "clue": "La Sagrada Família y est en construction."
  },
  "lisbonne": {
    "type": "Ville",
    "region": "Portugal, Europe",
    "clue": "Son tramway jaune numéro 28 est emblématique."
  },
  "athenes": {
    "type": "Ville",
    "region": "Grèce, Europe",
    "clue": "Le Parthénon domine cette capitale."
  },
  "istanbul": {
    "type": "Ville",
    "region": "Turquie, Europe et Asie",
    "clue": "Le Bosphore sépare ses deux rives."
  },
  "le caire": {
    "type": "Ville",
    "region": "Égypte, Afrique",
    "clue": "Les pyramides de Gizeh se trouvent tout près."
  },
  "marrakech": {
    "type": "Ville",
    "region": "Maroc, Afrique",
    "clue": "On la surnomme la ville rouge."
  },
  "dubai": {
    "type": "Ville",
    "region": "Émirats arabes unis, Asie",
    "clue": "Le Burj Khalifa s'y trouve."
  },
  "pekin": {
    "type": "Ville",
    "region": "Chine, Asie",
    "clue": "La Cité interdite est au cœur de cette capitale."
  },
  "seoul": {
    "type": "Ville",
    "region": "Corée du Sud, Asie",
    "clue": "Le quartier de Gangnam s'y trouve."
  },
  "bangkok": {
    "type": "Ville",
    "region": "Thaïlande, Asie",
    "clue": "Le Grand Palais et les tuk-tuks y sont emblématiques."
  },
  "moscou": {
    "type": "Ville",
    "region": "Russie, Europe",
    "clue": "Le Kremlin et la place Rouge s'y trouvent."
  },
  "bruxelles": {
    "type": "Ville",
    "region": "Belgique, Europe",
    "clue": "L'Atomium et le Manneken-Pis s'y trouvent."
  },
  "venise": {
    "type": "Ville",
    "region": "Italie, Europe",
    "clue": "Ses gondoles circulent sur des canaux."
  },
  "nice": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "La promenade des Anglais longe son bord de mer."
  },
  "marseille": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Le Vieux-Port et la Bonne Mère s'y trouvent."
  },
  "lyon": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "La Saône et le Rhône s'y rejoignent."
  },
  "bordeaux": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Le miroir d'eau se trouve face à la place de la Bourse."
  },
  "toulouse": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "On la surnomme la Ville rose."
  },
  "strasbourg": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Le Parlement européen et la Petite France s'y trouvent."
  },
  "lille": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Sa grande braderie a lieu chaque année."
  },
  "san francisco": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Le Golden Gate relie la ville à l'autre rive."
  },
  "los angeles": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Hollywood est l'un de ses quartiers."
  },
  "las vegas": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Ses casinos se concentrent le long du Strip."
  },
  "washington dc": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "La Maison-Blanche et le Capitole s'y trouvent."
  },
  "miami": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Elle se trouve dans le sud de la Floride."
  },
  "montreal": {
    "type": "Ville",
    "region": "Canada, Amérique du Nord",
    "clue": "Le mont Royal domine cette métropole francophone."
  },
  "rio de janeiro": {
    "type": "Ville",
    "region": "Brésil, Amérique du Sud",
    "clue": "Le Christ Rédempteur domine la ville."
  },
  "sydney": {
    "type": "Ville",
    "region": "Australie, Océanie",
    "clue": "Son opéra rappelle des voiles de bateau."
  },
  "france": {
    "type": "Pays",
    "region": "Europe",
    "clue": "La Loire est son plus long fleuve."
  },
  "italie": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Sa péninsule a la forme d'une botte."
  },
  "allemagne": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Sa capitale a été divisée par un mur."
  },
  "espagne": {
    "type": "Pays",
    "region": "Europe",
    "clue": "La paella est originaire de ce pays."
  },
  "portugal": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Sa capitale se trouve à l'embouchure du Tage."
  },
  "belgique": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Sa capitale accueille plusieurs institutions de l'Union européenne."
  },
  "pays bas": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Une partie de son territoire se situe sous le niveau de la mer."
  },
  "suisse": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Quatre langues nationales et une tradition d'horlogerie."
  },
  "autriche": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Mozart est né dans ce pays."
  },
  "irlande": {
    "type": "Pays",
    "region": "Europe",
    "clue": "La Saint-Patrick est sa fête nationale."
  },
  "royaume uni": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Il regroupe quatre nations constitutives."
  },
  "grece": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Les premiers Jeux olympiques antiques s'y tenaient."
  },
  "turquie": {
    "type": "Pays",
    "region": "Europe et Asie",
    "clue": "Ankara en est la capitale."
  },
  "islande": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Cette île possède des glaciers et des geysers."
  },
  "norvege": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Elle est connue pour ses fjords et ses aurores boréales."
  },
  "suede": {
    "type": "Pays",
    "region": "Europe",
    "clue": "IKEA et ABBA y sont nés."
  },
  "danemark": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Les briques LEGO viennent de ce pays."
  },
  "finlande": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Le sauna est au cœur de sa culture."
  },
  "russie": {
    "type": "Pays",
    "region": "Europe et Asie",
    "clue": "C'est le plus grand pays du monde en superficie."
  },
  "chine": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Une immense muraille traverse une partie de son territoire."
  },
  "japon": {
    "type": "Pays",
    "region": "Asie",
    "clue": "On le surnomme le pays du Soleil-Levant."
  },
  "coree du sud": {
    "type": "Pays",
    "region": "Asie",
    "clue": "La K-pop et le kimchi sont emblématiques."
  },
  "inde": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Le Taj Mahal est l'un de ses monuments."
  },
  "thailande": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Bangkok en est la capitale."
  },
  "vietnam": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Le phở est une spécialité de ce pays."
  },
  "egypte": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Le Nil traverse ce pays."
  },
  "maroc": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Rabat en est la capitale."
  },
  "afrique du sud": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Nelson Mandela en a été le président."
  },
  "canada": {
    "type": "Pays",
    "region": "Amérique du Nord",
    "clue": "La feuille d'érable est son symbole national."
  },
  "etats unis": {
    "type": "Pays",
    "region": "Amérique du Nord",
    "clue": "Il comprend cinquante États."
  },
  "mexique": {
    "type": "Pays",
    "region": "Amérique du Nord",
    "clue": "Les mariachis et le Día de Muertos font partie de sa culture."
  },
  "cuba": {
    "type": "Pays",
    "region": "Caraïbes",
    "clue": "La Havane en est la capitale."
  },
  "bresil": {
    "type": "Pays",
    "region": "Amérique du Sud",
    "clue": "Le portugais est sa langue officielle."
  },
  "argentine": {
    "type": "Pays",
    "region": "Amérique du Sud",
    "clue": "Buenos Aires en est la capitale."
  },
  "perou": {
    "type": "Pays",
    "region": "Amérique du Sud",
    "clue": "Le Machu Picchu se trouve dans ce pays."
  },
  "australie": {
    "type": "Pays",
    "region": "Océanie",
    "clue": "Canberra en est la capitale."
  },
  "nouvelle zelande": {
    "type": "Pays",
    "region": "Océanie",
    "clue": "Les paysages de la Terre du Milieu y ont été filmés."
  },
  "monaco": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Un Grand Prix de Formule 1 traverse ses rues."
  },
  "jamaique": {
    "type": "Pays",
    "region": "Caraïbes",
    "clue": "Bob Marley et Usain Bolt en sont originaires."
  },
  "coree du nord": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Pyongyang en est la capitale."
  },
  "dijon": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Cette ville est connue pour sa moutarde."
  },
  "chili": {
    "type": "Pays",
    "region": "Amérique du Sud",
    "clue": "Ce pays très allongé borde l'océan Pacifique."
  },
  "pologne": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Varsovie en est la capitale."
  },
  "tchequie": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Prague en est la capitale."
  },
  "hongrie": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Budapest en est la capitale."
  },
  "roumanie": {
    "type": "Pays",
    "region": "Europe",
    "clue": "La Transylvanie est une région de ce pays."
  },
  "colombie": {
    "type": "Pays",
    "region": "Amérique du Sud",
    "clue": "Bogotá en est la capitale."
  },
  "senegal": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Dakar en est la capitale."
  },
  "tunisie": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Les vestiges de Carthage se trouvent dans ce pays."
  },
  "algerie": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Le plus grand pays d'Afrique en superficie."
  },
  "emirats arabes unis": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Abou Dabi en est la capitale."
  }
};
module.exports={pool,metadata};
