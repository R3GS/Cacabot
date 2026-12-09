'use strict';
// Accessible geography riddles; exactly three visible emoji each.
const pool = [
  [
    "🗼🥐🇫🇷",
    "paris"
  ],
  [
    "🗼🗾🍣",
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
    "🎻🏰🇦🇹",
    "vienne",
    "vienna",
    "wien"
  ],
  [
    "🏰🕰️🇨🇿",
    "prague",
    "praha"
  ],
  [
    "🌉♨️🇭🇺",
    "budapest"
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
    "🏯🐉🇨🇳",
    "pekin",
    "beijing"
  ],
  [
    "🏙️🗼🇨🇳",
    "shanghai"
  ],
  [
    "🏙️🚢🇭🇰",
    "hong kong"
  ],
  [
    "🏯🎎🇯🇵",
    "kyoto"
  ],
  [
    "🐙🏯🇯🇵",
    "osaka"
  ],
  [
    "🏙️🎤🇰🇷",
    "seoul"
  ],
  [
    "🏯🛺🇹🇭",
    "bangkok"
  ],
  [
    "🗼🗼🇲🇾",
    "kuala lumpur",
    "kl"
  ],
  [
    "🏯🍜🇻🇳",
    "hanoi"
  ],
  [
    "🏛️🛺🇮🇳",
    "new delhi",
    "delhi"
  ],
  [
    "🎬🏙️🇮🇳",
    "mumbai",
    "bombay"
  ],
  [
    "🏰🟥🇷🇺",
    "moscou",
    "moscow"
  ],
  [
    "🧜‍♀️🚲🇩🇰",
    "copenhague",
    "copenhagen"
  ],
  [
    "🌋♨️🇮🇸",
    "reykjavik"
  ],
  [
    "⛷️🛥️🇳🇴",
    "oslo"
  ],
  [
    "🏝️👑🇸🇪",
    "stockholm"
  ],
  [
    "🧖❄️🇫🇮",
    "helsinki"
  ],
  [
    "🏰🍀🇮🇪",
    "dublin"
  ],
  [
    "🎸⚽🇬🇧",
    "liverpool"
  ],
  [
    "🐝⚽🇬🇧",
    "manchester"
  ],
  [
    "⚛️🍟🇧🇪",
    "bruxelles",
    "brussels"
  ],
  [
    "🚤🍫🇧🇪",
    "bruges"
  ],
  [
    "⛲⌚🇨🇭",
    "geneve",
    "geneva"
  ],
  [
    "🏦🚋🇨🇭",
    "zurich"
  ],
  [
    "🐻🏰🇨🇭",
    "berne",
    "bern"
  ],
  [
    "🧜‍♀️🏰🇵🇱",
    "varsovie",
    "warsaw"
  ],
  [
    "🏰🐉🇵🇱",
    "cracovie",
    "krakow"
  ],
  [
    "🎨🏛️🇮🇹",
    "florence",
    "firenze"
  ],
  [
    "🚤🎭🇮🇹",
    "venise",
    "venice"
  ],
  [
    "💃🏰🇪🇸",
    "seville",
    "sevilla"
  ],
  [
    "🍷🌉🇵🇹",
    "porto"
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
    "🍷🌉🇫🇷",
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
    "🐘🏰🇫🇷",
    "nantes"
  ],
  [
    "🧱🍺🇫🇷",
    "lille"
  ],
  [
    "🏔️⛷️🇫🇷",
    "chamonix"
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
    "🏙️💨🇺🇸",
    "chicago"
  ],
  [
    "🏛️🏠🇺🇸",
    "washington dc",
    "washington"
  ],
  [
    "🎷🎭🇺🇸",
    "nouvelle orleans",
    "new orleans"
  ],
  [
    "🏖️🌴🇺🇸",
    "miami"
  ],
  [
    "☕🌧️🇺🇸",
    "seattle"
  ],
  [
    "🏫🫖🇺🇸",
    "boston"
  ],
  [
    "🍁🗼🇨🇦",
    "toronto"
  ],
  [
    "🍁🥯🇨🇦",
    "montreal"
  ],
  [
    "🍁🏰🇨🇦",
    "quebec ville",
    "quebec"
  ],
  [
    "🏔️🌊🇨🇦",
    "vancouver"
  ],
  [
    "🌮🏙️🇲🇽",
    "mexico",
    "mexico city"
  ],
  [
    "🚗🎵🇨🇺",
    "la havane",
    "havane",
    "havana"
  ],
  [
    "🗿🏖️🇧🇷",
    "rio de janeiro",
    "rio"
  ],
  [
    "🕺🥩🇦🇷",
    "buenos aires"
  ],
  [
    "🏔️🌆🇨🇱",
    "santiago du chili",
    "santiago"
  ],
  [
    "⛰️🌊🇿🇦",
    "le cap",
    "cape town"
  ],
  [
    "🏙️🦁🇰🇪",
    "nairobi"
  ],
  [
    "🏙️🌊🇸🇳",
    "dakar"
  ],
  [
    "🏠⚪🇲🇦",
    "casablanca"
  ],
  [
    "🎭⛵🇦🇺",
    "sydney"
  ],
  [
    "☕🎨🇦🇺",
    "melbourne"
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
    "🦒🦓🏃‍♂️",
    "kenya"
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
    "🧊🐧❄️",
    "antarctique",
    "antarctica"
  ],
  [
    "🗿🌊🏝️",
    "ile de paques",
    "easter island",
    "rapa nui"
  ],
  [
    "🌋🏝️🇮🇹",
    "etna"
  ],
  [
    "🗻🌸🇯🇵",
    "mont fuji",
    "fuji"
  ],
  [
    "🏔️🎿🇦🇩",
    "andorre",
    "andorra"
  ],
  [
    "🏎️💎🇲🇨",
    "monaco"
  ],
  [
    "🏛️⛪🇻🇦",
    "vatican"
  ],
  [
    "🦎🐒🇲🇬",
    "madagascar"
  ],
  [
    "🏝️🐠🇲🇻",
    "maldives"
  ],
  [
    "🎵🏃🇯🇲",
    "jamaique",
    "jamaica"
  ],
  [
    "🌋🍌🇲🇶",
    "martinique"
  ],
  [
    "🦋🌋🇬🇵",
    "guadeloupe"
  ],
  [
    "🌋🏝️🇷🇪",
    "la reunion",
    "reunion"
  ],
  [
    "🚀🌳🇬🇫",
    "guyane francaise",
    "guyane"
  ],
  [
    "🌺🏝️🇵🇫",
    "polynesie francaise",
    "polynesie"
  ],
  [
    "🧊🏔️🇬🇱",
    "groenland",
    "greenland"
  ],
  [
    "💻🏝️🇹🇼",
    "taiwan"
  ],
  [
    "🏝️🍵🇱🇰",
    "sri lanka"
  ],
  [
    "🏜️🏛️🇯🇴",
    "jordanie",
    "jordan"
  ],
  [
    "⚽🏜️🇶🇦",
    "qatar"
  ],
  [
    "🏇⛺🇲🇳",
    "mongolie",
    "mongolia"
  ],
  [
    "🏛️🦁🇮🇷",
    "iran"
  ],
  [
    "☕🏃🇪🇹",
    "ethiopie",
    "ethiopia"
  ],
  [
    "🍫🐘🇨🇮",
    "cote d ivoire",
    "ivory coast"
  ],
  [
    "🚢🌊🇵🇦",
    "panama"
  ],
  [
    "🦥🌋🇨🇷",
    "costa rica"
  ],
  [
    "🛕🌅🇰🇭",
    "cambodge",
    "cambodia"
  ],
  [
    "🚀🧱🇰🇵",
    "coree du nord",
    "north korea"
  ],
  [
    "🥫🎬🇫🇷",
    "cannes"
  ],
  [
    "🌭🍯🇫🇷",
    "dijon"
  ],
  [
    "🍾⛪🇫🇷",
    "reims"
  ],
  [
    "🌋🛞🇫🇷",
    "clermont ferrand"
  ],
  [
    "🏔️🚡🇫🇷",
    "grenoble"
  ],
  [
    "☀️🎓🇫🇷",
    "montpellier"
  ],
  [
    "🗼↘️🇮🇹",
    "pise",
    "pisa"
  ],
  [
    "🌋🏛️🇮🇹",
    "pompei",
    "pompeii"
  ],
  [
    "🎧🪩🇪🇸",
    "ibiza"
  ],
  [
    "🏰🎭🇬🇧",
    "edinbourg",
    "edimbourg",
    "edinburgh"
  ],
  [
    "🏰🎢🇺🇸",
    "orlando"
  ],
  [
    "🦁🌊🇸🇬",
    "singapour",
    "singapore"
  ],
  [
    "🏔️🧗🇳🇵",
    "nepal"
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
    "🏰🎻🐉",
    "ecosse",
    "scotland"
  ],
  [
    "☕💃🇨🇴",
    "colombie",
    "colombia"
  ],
  [
    "🦁🏔️🇹🇿",
    "tanzanie",
    "tanzania"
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
  "vienne": {
    "type": "Ville",
    "region": "Autriche, Europe",
    "clue": "Capitale associée aux valses et à la musique classique."
  },
  "prague": {
    "type": "Ville",
    "region": "Tchéquie, Europe",
    "clue": "Une horloge astronomique orne sa vieille ville."
  },
  "budapest": {
    "type": "Ville",
    "region": "Hongrie, Europe",
    "clue": "Elle est connue pour ses bains thermaux et le Danube."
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
  "shanghai": {
    "type": "Ville",
    "region": "Chine, Asie",
    "clue": "La tour de la Perle de l'Orient domine le quartier de Pudong."
  },
  "hong kong": {
    "type": "Ville",
    "region": "Chine, Asie",
    "clue": "Son port Victoria est bordé de gratte-ciel."
  },
  "kyoto": {
    "type": "Ville",
    "region": "Japon, Asie",
    "clue": "Le quartier de Gion est connu pour ses geishas."
  },
  "osaka": {
    "type": "Ville",
    "region": "Japon, Asie",
    "clue": "Les takoyaki y sont une spécialité."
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
  "kuala lumpur": {
    "type": "Ville",
    "region": "Malaisie, Asie",
    "clue": "Les tours jumelles Petronas s'y trouvent."
  },
  "hanoi": {
    "type": "Ville",
    "region": "Vietnam, Asie",
    "clue": "Cette capitale se situe au nord du pays."
  },
  "new delhi": {
    "type": "Ville",
    "region": "Inde, Asie",
    "clue": "La Porte de l'Inde est l'un de ses monuments."
  },
  "mumbai": {
    "type": "Ville",
    "region": "Inde, Asie",
    "clue": "Bollywood y est installé."
  },
  "moscou": {
    "type": "Ville",
    "region": "Russie, Europe",
    "clue": "Le Kremlin et la place Rouge s'y trouvent."
  },
  "copenhague": {
    "type": "Ville",
    "region": "Danemark, Europe",
    "clue": "La statue de la Petite Sirène se trouve dans son port."
  },
  "reykjavik": {
    "type": "Ville",
    "region": "Islande, Europe",
    "clue": "La capitale est proche de sources géothermales."
  },
  "oslo": {
    "type": "Ville",
    "region": "Norvège, Europe",
    "clue": "Cette capitale se situe au fond d'un fjord."
  },
  "stockholm": {
    "type": "Ville",
    "region": "Suède, Europe",
    "clue": "Cette capitale s'étend sur plusieurs îles."
  },
  "helsinki": {
    "type": "Ville",
    "region": "Finlande, Europe",
    "clue": "La cathédrale blanche de la place du Sénat s'y trouve."
  },
  "dublin": {
    "type": "Ville",
    "region": "Irlande, Europe",
    "clue": "Le quartier de Temple Bar est connu pour ses pubs."
  },
  "liverpool": {
    "type": "Ville",
    "region": "Royaume-Uni, Europe",
    "clue": "Les Beatles sont originaires de cette ville."
  },
  "manchester": {
    "type": "Ville",
    "region": "Royaume-Uni, Europe",
    "clue": "Les clubs United et City y sont rivaux."
  },
  "bruxelles": {
    "type": "Ville",
    "region": "Belgique, Europe",
    "clue": "L'Atomium et le Manneken-Pis s'y trouvent."
  },
  "bruges": {
    "type": "Ville",
    "region": "Belgique, Europe",
    "clue": "Ses canaux lui valent le surnom de Venise du Nord."
  },
  "geneve": {
    "type": "Ville",
    "region": "Suisse, Europe",
    "clue": "Son grand jet d'eau se trouve sur le lac Léman."
  },
  "zurich": {
    "type": "Ville",
    "region": "Suisse, Europe",
    "clue": "C'est la ville la plus peuplée du pays."
  },
  "berne": {
    "type": "Ville",
    "region": "Suisse, Europe",
    "clue": "Le siège du gouvernement fédéral se trouve ici."
  },
  "varsovie": {
    "type": "Ville",
    "region": "Pologne, Europe",
    "clue": "Une sirène armée d'un bouclier figure sur ses armoiries."
  },
  "cracovie": {
    "type": "Ville",
    "region": "Pologne, Europe",
    "clue": "La légende du dragon du Wawel y est célèbre."
  },
  "florence": {
    "type": "Ville",
    "region": "Italie, Europe",
    "clue": "La galerie des Offices expose des chefs-d'œuvre de la Renaissance."
  },
  "venise": {
    "type": "Ville",
    "region": "Italie, Europe",
    "clue": "Ses gondoles circulent sur des canaux."
  },
  "seville": {
    "type": "Ville",
    "region": "Espagne, Europe",
    "clue": "Capitale de l'Andalousie, connue pour le flamenco."
  },
  "porto": {
    "type": "Ville",
    "region": "Portugal, Europe",
    "clue": "Un célèbre vin fortifié porte son nom."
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
  "nantes": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Un éléphant mécanique géant se promène sur son île."
  },
  "lille": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Sa grande braderie a lieu chaque année."
  },
  "chamonix": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Cette station se trouve au pied du mont Blanc."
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
  "chicago": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "On la surnomme la Windy City."
  },
  "washington dc": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "La Maison-Blanche et le Capitole s'y trouvent."
  },
  "nouvelle orleans": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Le quartier français et le jazz font sa renommée."
  },
  "miami": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Elle se trouve dans le sud de la Floride."
  },
  "seattle": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "La Space Needle domine son horizon."
  },
  "boston": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "Une célèbre révolte liée au thé a eu lieu dans son port."
  },
  "toronto": {
    "type": "Ville",
    "region": "Canada, Amérique du Nord",
    "clue": "La tour CN domine cette grande ville."
  },
  "montreal": {
    "type": "Ville",
    "region": "Canada, Amérique du Nord",
    "clue": "Le mont Royal domine cette métropole francophone."
  },
  "quebec ville": {
    "type": "Ville",
    "region": "Canada, Amérique du Nord",
    "clue": "Le château Frontenac domine le Saint-Laurent."
  },
  "vancouver": {
    "type": "Ville",
    "region": "Canada, Amérique du Nord",
    "clue": "Cette ville se trouve en Colombie-Britannique, entre mer et montagnes."
  },
  "mexico": {
    "type": "Ville",
    "region": "Mexique, Amérique du Nord",
    "clue": "Cette capitale a été construite sur l'ancienne Tenochtitlan."
  },
  "la havane": {
    "type": "Ville",
    "region": "Cuba, Caraïbes",
    "clue": "Les vieilles voitures américaines circulent le long du Malecón."
  },
  "rio de janeiro": {
    "type": "Ville",
    "region": "Brésil, Amérique du Sud",
    "clue": "Le Christ Rédempteur domine la ville."
  },
  "buenos aires": {
    "type": "Ville",
    "region": "Argentine, Amérique du Sud",
    "clue": "Le quartier de La Boca est lié à l'histoire du tango."
  },
  "santiago du chili": {
    "type": "Ville",
    "region": "Chili, Amérique du Sud",
    "clue": "Cette capitale est située près de la cordillère des Andes."
  },
  "le cap": {
    "type": "Ville",
    "region": "Afrique du Sud, Afrique",
    "clue": "La montagne de la Table domine cette ville."
  },
  "nairobi": {
    "type": "Ville",
    "region": "Kenya, Afrique",
    "clue": "Un parc national avec des lions est situé aux portes de la capitale."
  },
  "dakar": {
    "type": "Ville",
    "region": "Sénégal, Afrique",
    "clue": "La capitale se trouve sur la presqu'île du Cap-Vert."
  },
  "casablanca": {
    "type": "Ville",
    "region": "Maroc, Afrique",
    "clue": "Son nom signifie maison blanche en espagnol."
  },
  "sydney": {
    "type": "Ville",
    "region": "Australie, Océanie",
    "clue": "Son opéra rappelle des voiles de bateau."
  },
  "melbourne": {
    "type": "Ville",
    "region": "Australie, Océanie",
    "clue": "Le célèbre tournoi de tennis de l'Open d'Australie s'y déroule."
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
  "kenya": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Nairobi en est la capitale."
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
  "antarctique": {
    "type": "Continent",
    "region": "Pôle Sud",
    "clue": "Ce continent n'a pas de population permanente."
  },
  "ile de paques": {
    "type": "Île",
    "region": "Océan Pacifique",
    "clue": "Ses statues géantes sont appelées moaï."
  },
  "etna": {
    "type": "Volcan",
    "region": "Sicile, Europe",
    "clue": "Il domine la côte orientale de la Sicile."
  },
  "mont fuji": {
    "type": "Montagne",
    "region": "Japon, Asie",
    "clue": "C'est le plus haut sommet du pays."
  },
  "andorre": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Petit pays situé entre la France et l'Espagne."
  },
  "monaco": {
    "type": "Pays",
    "region": "Europe",
    "clue": "Un Grand Prix de Formule 1 traverse ses rues."
  },
  "vatican": {
    "type": "Pays",
    "region": "Europe",
    "clue": "La basilique Saint-Pierre s'y trouve."
  },
  "madagascar": {
    "type": "Île et pays",
    "region": "Océan Indien, Afrique",
    "clue": "Les lémuriens sont emblématiques de cette île."
  },
  "maldives": {
    "type": "Pays",
    "region": "Océan Indien, Asie",
    "clue": "Ce pays est connu pour ses atolls et ses bungalows sur l'eau."
  },
  "jamaique": {
    "type": "Pays",
    "region": "Caraïbes",
    "clue": "Bob Marley et Usain Bolt en sont originaires."
  },
  "martinique": {
    "type": "Île",
    "region": "Caraïbes",
    "clue": "Fort-de-France est sa préfecture."
  },
  "guadeloupe": {
    "type": "Archipel",
    "region": "Caraïbes",
    "clue": "Ses deux îles principales rappellent la forme d'un papillon."
  },
  "la reunion": {
    "type": "Île",
    "region": "Océan Indien",
    "clue": "Le piton de la Fournaise est son volcan actif."
  },
  "guyane francaise": {
    "type": "Territoire",
    "region": "Amérique du Sud",
    "clue": "Le centre spatial de Kourou s'y trouve."
  },
  "polynesie francaise": {
    "type": "Archipel",
    "region": "Océan Pacifique",
    "clue": "Tahiti est son île la plus peuplée."
  },
  "groenland": {
    "type": "Île",
    "region": "Arctique",
    "clue": "Cette immense île est principalement recouverte de glace."
  },
  "taiwan": {
    "type": "Île",
    "region": "Asie",
    "clue": "Elle est connue pour sa production de semi-conducteurs."
  },
  "sri lanka": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Autrefois appelé Ceylan, ce pays est connu pour son thé."
  },
  "jordanie": {
    "type": "Pays",
    "region": "Asie",
    "clue": "La cité antique de Pétra s'y trouve."
  },
  "qatar": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Il a accueilli la Coupe du monde de football en 2022."
  },
  "mongolie": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Gengis Khan est originaire de cette région."
  },
  "iran": {
    "type": "Pays",
    "region": "Asie",
    "clue": "La Perse est son ancien nom."
  },
  "ethiopie": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Addis-Abeba en est la capitale."
  },
  "cote d ivoire": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "C'est un grand producteur de cacao."
  },
  "panama": {
    "type": "Pays",
    "region": "Amérique centrale",
    "clue": "Un célèbre canal relie deux océans."
  },
  "costa rica": {
    "type": "Pays",
    "region": "Amérique centrale",
    "clue": "Ce pays est célèbre pour sa biodiversité et ses parcs nationaux."
  },
  "cambodge": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Le temple d'Angkor Wat s'y trouve."
  },
  "coree du nord": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Pyongyang en est la capitale."
  },
  "cannes": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Un festival international de cinéma s'y tient chaque année."
  },
  "dijon": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Cette ville est connue pour sa moutarde."
  },
  "reims": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "De nombreux rois de France ont été sacrés dans sa cathédrale."
  },
  "clermont ferrand": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Le siège historique de Michelin se trouve près des volcans d'Auvergne."
  },
  "grenoble": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "Son téléphérique à bulles monte vers la Bastille."
  },
  "montpellier": {
    "type": "Ville",
    "region": "France, Europe",
    "clue": "La place de la Comédie est au cœur de cette ville."
  },
  "pise": {
    "type": "Ville",
    "region": "Italie, Europe",
    "clue": "Une tour penchée fait sa renommée."
  },
  "pompei": {
    "type": "Ville antique",
    "region": "Italie, Europe",
    "clue": "Elle a été ensevelie lors d'une éruption du Vésuve."
  },
  "ibiza": {
    "type": "Île",
    "region": "Espagne, Europe",
    "clue": "Ses clubs de musique électronique attirent les vacanciers."
  },
  "edinbourg": {
    "type": "Ville",
    "region": "Royaume-Uni, Europe",
    "clue": "Cette capitale écossaise accueille un grand festival culturel."
  },
  "orlando": {
    "type": "Ville",
    "region": "États-Unis, Amérique du Nord",
    "clue": "De grands parcs Disney et Universal se trouvent dans cette région."
  },
  "singapour": {
    "type": "Ville-État",
    "region": "Asie",
    "clue": "Le Merlion et les jardins de la baie en sont les symboles."
  },
  "nepal": {
    "type": "Pays",
    "region": "Asie",
    "clue": "Une partie du mont Everest se situe dans ce pays."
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
  "ecosse": {
    "type": "Nation",
    "region": "Royaume-Uni, Europe",
    "clue": "Le monstre du Loch Ness y est légendaire."
  },
  "colombie": {
    "type": "Pays",
    "region": "Amérique du Sud",
    "clue": "Bogotá en est la capitale."
  },
  "tanzanie": {
    "type": "Pays",
    "region": "Afrique",
    "clue": "Le Kilimandjaro s'y trouve."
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
