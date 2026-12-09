const {serverAvatarURL,fetchServerAvatarURL,canvasDisplayName}=require('./avatars.js');
const {closeButton: qolCloseButton,closeRow: qolCloseRow,closePersonalMenu,sendPersonalMenu}=require('./qol.js');
const { 
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
    StringSelectMenuBuilder, UserSelectMenuBuilder,
    ModalBuilder, TextInputBuilder, TextInputStyle, AttachmentBuilder 
} = require('discord.js');

const {createCanvas}=require('canvas');
const MOTUS_CHANNEL_ID = '1559041936256409650';
const REBUS_CHANNEL_ID = '1556089022718152764';
const EPSYS_ID = '436218312574107658';

let motusTestSessions = new Map(); // channelId -> session
let rebusTestSessions = new Map(); // channelId -> session

// Pont de persistance avec index.js (pour loadAll / saveAll)
let minijeuxBridge = {
    getMotusData: () => ({ dateKey: 0, mot: '', termine: false, vainqueurId: null, tentatives: {}, messageId: null }),
    setMotusData: () => {},
    getMotusStats: () => ({}),
    getPenduData: () => ({}),
    getDailyGamePrefs: () => ({}),
    setMotusStats: () => {},
    getRebusStats: () => ({}),
    setRebusStats: () => {},
    getRebusSession: () => null,
    setRebusSession: () => {},
    saveNow: async () => {},
    getPenduStats: () => ({}),
    setPenduStats: () => {},
    demanderSauvegarde: () => {},
    trackBattlePassProgress: () => {},
    grantTcgPoints: async () => [],
    setMotusEmojiIds: () => {}
};

function initMinijeuxState(bridge) {
    minijeuxBridge = { ...minijeuxBridge, ...bridge };
}

function sauvegarderEtatRebus() {
    const {
        timer,
        limite16hTimer,
        ...etatPersistant
    } = rebusSession;

    const snapshot = {
        ...etatPersistant,

        items: Array.isArray(etatPersistant.items)
            ? etatPersistant.items.map(item =>
                Array.isArray(item) ? [...item] : item
            )
            : [],

        currentItem: Array.isArray(etatPersistant.currentItem)
            ? [...etatPersistant.currentItem]
            : null,

        scores: {
            ...(etatPersistant.scores || {})
        },
        participants: [...(etatPersistant.participants || Object.keys(etatPersistant.scores || {}))],

        sauvegardeAt: Date.now()
    };

    minijeuxBridge.setRebusSession(snapshot);
    minijeuxBridge.demanderSauvegarde();
}

// Alias pour compatibilité
const initMotusState = initMinijeuxState;

// ==========================================
//               PARTIE MOTUS
// ==========================================

const MOTUS_6_LETTRES = [
    "ABIMER", "ABRUTI", "ABSENT", "ABUSER", "ACACIA", "ACCORD", "ACCROC", "ACCUSE", "ACHETE", "ACQUIS",
    "ACTEUR", "ACTIFS", "ACTION", "ADAPTE", "ADEPTE", "ADHERE", "ADIEUX", "ADMIRE", "ADOPTE", "ADOREE",
    "ADULTE", "AFFLUX", "AFFAME", "AFFECT", "AFFILE", "AFFINE", "AFFLUE", "AFFOLE", "AFFRES", "AGACER",
    "AGENDA", "AGENTS", "AGILES", "AGITER", "AGNEAU", "AGRUME", "AIDANT", "AIGLES", "AIMANT", "AJOUTE",
    "AJUSTE", "ALARME", "ALBUMS", "ALCOVE", "ALERTE", "ALEVIN", "ALIGNE", "ALLAIT", "ALLANT", "ALLEGE",
    "ALLIER", "ALLUME", "ALPINS", "ALTERE", "AMANTS", "AMENDE", "AMICAL", "AMIRAL", "AMITIE", "AMORCE",
    "AMOURS", "AMUSER", "ANANAS", "ANCIEN", "ANCRES", "ANEMIE", "ANGINE", "ANGLES", "ANIMER", "ANNEAU",
    "ANNEES", "ANNEXE", "ANNULE", "ANODIN", "ANORAK", "APERCU", "APLOMB", "APOTRE", "APPART", "APPELE",
    "APPELS", "APPORT", "APPUIS", "APPRET", "APNEES", "ARABES", "ARBRES", "ARCEAU", "ARCHER", "ARCHES",
    "ARDENT", "ARDUES", "ARGENT", "ARGILE", "ARMADA", "ARMEES", "ARMURE", "ARRETE", "ARRIVE", "ARROSE",
    "ASPECT", "ASSAUT", "ASSURE", "ASTUCE", "ATAXIE", "ATOUTS", "ATTIRE", "AUDACE", "AUGURE", "AUMONE",
    "AURORE", "AUTEUR", "AVANCE", "AVARIE", "AVENIR", "AVERER", "AVERTI", "AVOINE", "AVOIRS", "AVOUER",
    "BABINE", "BAGAGE", "BAGUES", "BAISER", "BAISSE", "BALADE", "BALAIS", "BALCON", "BALLES", "BALLON",
    "BAMBOU", "BANANE", "BANDES", "BANQUE", "BARBES", "BARONS", "BARQUE", "BARRER", "BASSIN", "BATEAU",
    "BATTRE", "BAVARD", "BEAUTE", "BECANE", "BIAISE", "BISTRO", "BLAGUE", "BLASON", "BLESSE", "BLONDE",
    "BLOQUE", "BONBON", "BORDEL", "BOTTES", "BOUCLE", "BOUGER", "BOUGIE", "BOULES", "BOURSE", "BOUTON",
    "BRAVES", "BRIQUE", "BRISER", "BRONZE", "BRULER", "BRUMES", "BUDGET", "BUFFET", "BUREAU", "CABANE",
    "CADEAU", "CAHIER", "CALCUL", "CAMION", "CANAPE", "CANARD", "CANONS", "CARNET", "CARTON", "CASINO",
    "CASQUE", "CASTEL", "CENTRE", "CERCLE", "CHAINE", "CHAMPS", "CHANCE", "CHAQUE", "CHASSE", "CHAUVE",
    "CHEMIN", "CHEQUE", "CHEVAL", "CHIENS", "CHIMIE", "CHROME", "CHUTES", "CIMENT", "CIRQUE", "CITRON",
    "CLASSE", "CLIENT", "CLIMAT", "CLOWNS", "COFFRE", "COLERE", "COMBAT", "COMETE", "COMPTE", "CORDES",
    "COTONS", "COUCOU", "COUDES", "COUPLE", "COURIR", "COURTE", "COUSIN", "CRAYON", "CREPES", "CRIMES",
    "CRISES", "CROIRE", "CUIVRE", "DANGER", "DANSER", "DEBATS", "DEBOUT", "DEBUTS", "DECHET", "DECIDE",
    "DECLIC", "DEFAUT", "DEFEND", "DELICE", "DEMAIN", "DEPART", "DESSIN", "DESTIN", "DEVANT", "DEVOIR",
    "DIABLE", "DICTEE", "DIRECT", "DISQUE", "DOUBLE", "DOUCHE", "DRAGON", "DRAMES", "DROITE", "ECHECS",
    "ECLAIR", "ECOLES", "ECORCE", "ECRANS", "ECRIRE", "EFFETS", "EFFORT", "EGLISE", "ELANCE", "ENCLOS",
    "ENFANT", "ENIGME", "ENGINS", "ENTREE", "EPAULE", "EPICES", "EPOQUE", "EQUIPE", "ERREUR", "ESPACE",
    "ESPOIR", "ESPRIT", "ESTIME", "ETAPES", "ETOILE", "EVITER", "EXAMEN", "EXPERT", "FACILE", "FARCES",
    "FARINE", "FAUCON", "FAVEUR", "FEMMES", "FENTES", "FIEVRE", "FIGUES", "FIGURE", "FILLES", "FLACON",
    "FLAMME", "FLECHE", "FLEURS", "FLEUVE", "FORCES", "FORMAT", "FOUDRE", "FRANCE", "FRERES", "FROIDE",
    "FUMEES", "FUSEES", "FUSION", "GAGNER", "GARAGE", "GARCON", "GARDES", "GATEAU", "GEANTS", "GENIES",
    "GENOUX", "GESTES", "GIBIER", "GIRAFE", "GLACES", "GLACON", "GLISSE", "GLOBAL", "GOUTER", "GRADES",
    "GRAINE", "GRAINS", "GRANDE", "GRAPHE", "GROTTE", "GROUPE", "HABITS", "HACHIS", "HALLES", "HAMACS",
    "HANGAR", "HASARD", "HAUTES", "HERBES", "HEURES", "HIBOUX", "HOMMES", "HOTELS", "HUILER", "HUMAIN",
    "HUMOUR", "HYMNES", "ICONES", "IDEAUX", "IDIOTS", "IMAGES", "IMPACT", "INDICE", "INVITE", "ISOLER",
    "JAMBES", "JARDIN", "JAUNES", "JETONS", "JOCKEY", "JOUETS", "JOYEUX", "JUGENT", "JUMEAU", "JUNGLE",
    "JUREES", "JUSTES", "LACETS", "LAINES", "LANCER", "LAPINS", "LARGES", "LARMES", "LAVAGE", "LETTRE",
    "LEVEES", "LIBRES", "LIGNES", "LIMBES", "LIVRES", "LOISIR", "LOUVES", "LOYERS", "LUTTES", "MACHIN",
    "MADAME", "MAGIES", "MAIRES", "MAISON", "MALADE", "MANCHE", "MANEGE", "MANGER", "MARAIS", "MARCHE",
    "MARRON", "MASQUE", "MASSES", "MATCHS", "MATINS", "MAUDIT", "MELONS", "MENACE", "MERITE", "MEUBLE",
    "MICROS", "MILIEU", "MINCES", "MINUTE", "MIROIR", "MISERE", "MIXEUR", "MODELE", "MOMENT", "MONDES",
    "MONTRE", "MORDRE", "MOTEUR", "MOTIFS", "MOUCHE", "MOULES", "MOYENS", "MUSEES", "NATION", "NATURE",
    "NAVIRE", "NEIGES", "NOBLES", "NOIRES", "NOTICE", "NOTION", "NUAGES", "NUANCE", "NUMERO", "OBJETS",
    "OBSCUR", "ODEURS", "OEUVRE", "OFFRES", "OIGNON", "OISEAU", "OMBRES", "ONGLES", "ONGLET", "ORAGES",
    "ORANGE", "ORDRES", "ORGANE", "OUVRIR", "PAGNES", "PALAIS", "PANIER", "PANNES", "PAPIER", "PAQUET",
    "PARADE", "PARDON", "PARFUM", "PARLER", "PAROIS", "PARTIR", "PASSER", "PASTEL", "PATRIE", "PATRON",
    "PAUVRE", "PAYSAN", "PECHES", "PELOTE", "PENSEE", "PENTES", "PERLES", "PERMIS", "PETALE", "PHARES",
    "PHOTOS", "PHRASE", "PIGEON", "PILIER", "PILOTE", "PIQUER", "PIRATE", "PISTES", "PLAGES", "PLAINE",
    "PLANTE", "PLAQUE", "PLATRE", "PLEURS", "PLUMES", "POCHES", "POEMES", "POESIE", "POINTS", "POISON",
    "POLICE", "POMMES", "PORTES", "POSTES", "POTION", "POUDRE", "POULES", "POULET", "POUSSE", "PREUVE",
    "PRIERE", "PRINCE", "PRISON", "PRISES", "PROCES", "PROFIL", "PROJET", "PROMET", "PROPRE", "QUATRE",
    "RACINE", "RADARS", "RADIOS", "RAISIN", "RAMPES", "RANGES", "RAPIDE", "RAYONS", "REBORD", "RECITS",
    "RECORD", "REFLET", "REFUGE", "REGARD", "REGLES", "REGRET", "REINES", "RELAIS", "REMEDE", "REMISE",
    "RENARD", "REPOND", "REPLIS", "RESEAU", "RESINE", "RESTES", "RETOUR", "REVUES", "RIDEAU", "RISQUE",
    "RIVAGE", "ROCHER", "ROMANS", "ROSACE", "ROUGES", "ROULES", "ROUTES", "RUBANS", "RUINES", "SABLES",
    "SABRES", "SACHET", "SAISON", "SALADE", "SALLES", "SALONS", "SAPINS", "SAUTER", "SAVANT", "SAVEUR",
    "SAVONS", "SCEAUX", "SCENES", "SEJOUR", "SENTIR", "SIECLE", "SIGNAL", "SIGNES", "SIMPLE", "SINGES",
    "SIRENE", "SOEURS", "SOLDAT", "SOLEIL", "SOMMET", "SONGES", "SORTIE", "SOUCIS", "SOUPES", "SOURCE",
    "SOURIS", "SPORTS", "STAGES", "STATUE", "STATUT", "STRESS", "STYLES", "SUCRES", "SUITES", "TABLES",
    "TACHES", "TAILLE", "TALENT", "TALONS", "TAPAGE", "TARIFS", "TARTES", "TEINTE", "TEMPLE", "TENDRE",
    "TENUES", "TERMES", "TERRES", "TIGRES", "TISSUS", "TITRES", "TOILES", "TOMBES", "TONNER", "TORDRE",
    "TORTUE", "TOUCHE", "TOURNE", "TOURTE", "TRACES", "TRAINS", "TRAITE", "TRAMES", "TRESOR", "TRIBUS",
    "TRICOT", "TRONCS", "TROUPE", "TUBAGE", "TUMEUR", "TUNNEL", "USINES", "VAGUES", "VALEUR", "VALISE",
    "VALLEE", "VAPEUR", "VEINES", "VENINS", "VENTRE", "VERRES", "VERROU", "VERSES", "VERTUS", "VIANDE",
    "VIBRER", "VILLES", "VIOLON", "VIRAGE", "VISAGE", "VISITE", "VIVANT", "VOILES", "VOISIN", "VOLEUR",
    "VOYAGE", "WAGONS", "ZEBRES", "ZIGZAG",

    // Extension du dictionnaire : mots de 6 lettres
    "ABORDE", "ABOUTI", "ABSOLU", "ACCENT", "ACHATS", "ACIDES", "ACIERS", "ACTUEL", "AFFUTE", "AIGUES",
    "AJOURE", "ALLEES", "ALLURE", "AMENES", "ANCRER", "ANGORA", "ARCADE", "ARRETS", "ASPIRE", "ATOMES",
    "BACHES", "BALISE", "BANALS", "BARILS", "BAVOIR", "BEGUES", "BEIGES", "BELLES", "BERGES", "BILANS",
    "BILLET", "BISEAU", "BLANCS", "BLEUES", "BLOUSE", "BOITES", "BONNES", "BORDES", "BORNES", "BOUCHE",
    "BRECHE", "BRISES", "BRODER", "BRUITS", "BULLES", "CABLES", "CACHER", "CADRES", "CALMES", "CANAUX",
    "CANNES", "CAPTER", "CARRES", "CARTES", "CENDRE", "CERISE", "CHAISE", "CHANTS", "CHARGE", "CHARME",
    "CHAUDS", "CHENES", "CHERES", "CHOISI", "CHOQUE", "CHOSES", "CIBLES", "CIERGE", "CINTRE", "CLAIRE",
    "CLARTE", "CLOUER", "COCHER", "COEURS", "COLLES", "COMBLE", "CONCIS", "CONGES", "CONTES", "CORAIL",
    "CORDON", "CORNES", "COULES", "COUPER", "COURBE", "COUVRE", "CRANES", "CREUSE", "CROISE", "CROUTE",
    "CUISES", "CULTES", "DATTES", "DEBILE", "DECALE", "DECORE", "DEFIER", "DEGATS", "DEHORS", "DELAIS",
    "DEMONS", "DENIER", "DEPENS", "DESIRS", "DETOUR", "DEVOUE", "DICTER", "DIGUES", "DINERS", "DIVERS",
    "DOIGTS", "DOLMEN", "DONNER", "DOREES", "DORMIR", "DOSAGE", "DOUCES", "DOUTER", "DOUVES", "DRAPES",
    "DROLES", "ECLATS", "ECOUTE", "ECRITS", "EFFACE", "EGALES", "ELEGIE", "ELEVES", "ELIXIR", "EMPARE",
    "EMPIRE", "EMPLOI", "ENFERS", "ENJEUX", "ENORME", "ENTIER", "ENVOIS", "EPAVES", "EPOUSE", "ERGOTS",
    "ERRANT", "ESSAIS", "ESSORE", "ETALER", "ETOFFE", "ETRIER", "EVASER", "EXCITE", "EXIGER", "FACONS",
    "FAIBLE", "FAITES", "FARDER", "FERMES", "FERREE", "FETARD", "FEUTRE", "FIBRES", "FICHES", "FIERES",
    "FILTRE", "FINALE", "FLANCS", "FLEAUX", "FLOCON", "FLORAL", "FLUTES", "FONDRE", "FORCER", "FORGES",
    "FOUETS", "FOURMI", "FRAISE", "FRAPPE", "FREINS", "FRISER", "FUGUES", "GACHER", "GALETS", "GARDER",
    "GAZONS", "GELULE", "GENTIL", "GERANT", "GIVREE", "GLANER", "GOMMES", "GORGER", "GOUJON", "GOUTTE",
    "GRACES", "GRANDI", "GRAPPE", "GRAVES", "GREVES", "GRILLE", "GRIMPE", "GRISER", "GROGNE", "GROSSE",
    "GUERIR", "GUIDES", "HABILE", "HAINES", "HALTES", "HANTES", "HAREMS", "HIVERS", "HONORE", "HUMBLE",
    "HURLER", "IDEALE", "IGNORE", "IMPOSE", "INCITE", "INERTE", "INFINI", "INJURE", "INNOVE", "INSERE",
    "INTIME", "IRONIE", "ISARDS", "JALOUX", "JANTES", "JURONS", "LACHER", "LAVOIR", "LEGALE", "LENTES",
    "LIBERE", "LIERRE", "LIMITE", "LITRES", "LIVRER", "LOCALE", "LOGEES", "LONGUE", "LOUCHE", "LOYALE",
    "LUMENS", "MACHER", "MAIGRE", "MALINS", "MANUEL", "MARGES", "MARINE", "MEFIER", "MENAGE", "MENTAL",
    "MERLES", "METIER", "MOELLE", "MONTEE", "MOTARD", "MOULER", "NAGENT", "NAITRE", "NAPPER", "NEUTRE",
    "NICHES", "NIVEAU", "NOYAUX", "OCEANS", "OFFERT", "ONDULE", "ORGUES", "OUBLIE", "OUVERT", "PAIRES",
    "PALMES", "PATINS", "PAUMES", "PECHER", "PEIGNE", "PELAGE", "PERDRE", "PERMET", "PETITS", "PIERRE",
    "PINCES", "PLAIRE", "PLEINE", "PLIAGE", "PLUIES", "POIGNE", "POLIES", "PONCER", "POSENT", "POTAGE",
    "POUTRE", "PRENDS", "PRETER", "PRIERA", "PRIMES", "PULPES", "QUARTS", "QUETES", "RACHAT", "RAILLE",
    "RANGER", "RAVIES", "REBOND", "RECUSE", "RENDRE", "RENFLE", "REPOSE", "RETARD", "RETENU", "REVEIL",
    "RIGOLE", "ROBOTS", "RONDES", "ROUVRE", "RUGBYS", "RURALE", "SACRES", "SATINS", "SAUVES", "SECHER",
    "SEMBLE", "SERRES", "SERVIR", "SILICE", "SITUER", "SOIGNE", "SONDES", "SONNER", "SORTIR", "SOURDS",
    "STABLE", "SUIVRE", "TARDER", "TASSER", "TEMOIN", "TESTER", "TETUES", "TOMBER", "USAGES", "VENTES",
    "VERGER", "VERSER", "VESTES", "VIGNES",
].filter(w => w.length === 6);

const MOTUS_7_LETTRES = [
    "ABANDON", "ABATTEZ", "ABATTRE", "ABIMENT", "ABRICOT", "ABSENCE", "ACCEPTE", "ACCORDE", "ACCUEIL", "ACHETEZ",
    "ACTIVEE", "ADAPTEZ", "ADHERER", "ADMIREZ", "ADOPTEZ", "ADRESSE", "AFFAIRE", "AFFICHE", "AFFRONT", "AGACANT",
    "AGRANDI", "ALARMES", "ALIGNER", "ALLIAGE", "ALLUMER", "ALTERER", "AMATEUR", "AMPOULE", "ANALYSE", "ANCIENS",
    "ANIMAUX", "ANNONCE", "APAISEZ", "APPELLE", "APPUIES", "APPORTS", "APPREND", "APPRETE", "ARBITRE", "ARCHERS",
    "ARDOISE", "ARGENTS", "ARRETES", "ARRIVEE", "ARROSEZ", "ARTICLE", "ARTISAN", "ASPECTS", "ASSISTE", "ASSOCIE",
    "ASSUREZ", "ATTAQUE", "ATTEINT", "ATTENTE", "ATTIRER", "ATTRAIT", "AUBERGE", "AVANCES", "AVENIRS", "AVERTIR",
    "BAGARRE", "BATEAUX", "BICYCLE", "BISTROT", "BONHEUR", "BOUCLES", "BUREAUX", "CAPRICE", "CHATEAU", "CHORALE",
    "CLAVIER", "COFFRET", "COPAINS", "COULEUR", "COURAGE", "COUTEAU", "CUISINE", "DANGERS", "DESTINS", "DIAMANT",
    "DIPLOME", "DRAPEAU", "ECLIPSE", "ENFANTS", "ENIGMES", "ETOILES", "FAMILLE", "FANTOME", "FLAMMES", "FLEUVES",
    "FORTUNE", "FOUDRES", "FROMAGE", "GALAXIE", "GATEAUX", "GLACONS", "GUITARE", "HORIZON", "JOURNAL", "JOURNEE",
    "JUNGLES", "LANGAGE", "LEGENDE", "LIVRETS", "LUMIERE", "LUNETTE", "MACHINE", "MAISONS", "MANIERE", "MESSAGE",
    "MINUTES", "MIRACLE", "MONSTRE", "MUSIQUE", "MYSTERE", "NATIONS", "NAVIGUE", "NOUVEAU", "NUMEROS", "OCTOBRE",
    "OISEAUX", "ORANGES", "PANIERS", "PAQUETS", "PARFUMS", "PATRONS", "PENSEES", "PIERRES", "PLANETE", "POISSON",
    "POLICES", "POMPIER", "PORTAIL", "POUVOIR", "PRINCES", "PROPOSE", "RACINES", "RAYURES", "REGARDS", "RESEAUX",
    "RIDEAUX", "RIVAGES", "ROCHERS", "SAISONS", "SALADES", "SECRETS", "SERPENT", "SILENCE", "SOLEILS", "SOMMETS",
    "SOURCES", "TABLEAU", "TALENTS", "TORTUES", "TOURNER", "TRAVAIL", "TRESORS", "TROUPES", "TUNNELS", "VACANCE",
    "VALEURS", "VALISES", "VAPEURS", "VIOLETS", "VILLAGE", "VISAGES", "VOITURE", "VOYAGES", "VOYANTS", "CIRCULE",
    "CONSEIL", "CONTACT", "CORRECT", "COURSES", "CREATIF", "CRISTAL", "CULTURE", "DECIDER", "DEFENSE", "DISCUTE",
    "ECHELLE", "EMOTION", "ENERGIE", "ESPACES", "ESSENCE", "EXEMPLE", "FACTEUR", "FESTIFS", "FIDELES", "FINALES",
    "FLEXION", "FORMULE", "GLISSES", "HABITAT", "HASARDS", "HAUTEUR", "HORREUR", "HURLENT", "INVENTE", "LECTEUR",
    "LOGIQUE", "LUNAIRE", "MEMOIRE", "MEMBRES", "MENSUEL", "NATURES", "OPINION", "ORIGINE", "PARFUME", "PARTAGE",
    "PASSION", "PENSEUR", "PISTONS", "POTAGER", "PORTIER", "POTIONS", "PRESENT", "RAPIDES", "RECOLTE", "REFLETS",
    "REGULER", "RELIURE", "REPOSER", "SECONDE", "SENTIER", "STATION", "TACTILE", "TEMPLES", "TERREAU", "THEATRE",
    "UNIVERS", "VALIDES", "VARIETE",

    // Extension du dictionnaire : mots de 7 lettres
    "ABORDER", "ABSENTS", "ABSOLUE", "ACCENTS", "ACCROCS", "ACHETER", "ACTEURS", "ACTIONS", "ADAPTER", "ADEPTES",
    "ADJOINT", "ADMIRER", "ADOPTER", "AFFINER", "AFFIRME", "AFFOLER", "AGRUMES", "AIGLONS", "AIMERAI", "AJOUTER",
    "ALIGNEE", "ALPINES", "AMENAGE", "AMITIES", "AMORCER", "ANCRAGE", "APPELER", "ARCADES", "ARMURES", "ARRETER",
    "ARROSER", "ASSISES", "ASSUMER", "AVANCER", "AVOCATS", "BAGAGES", "BALADES", "BALCONS", "BANANES", "BARQUES",
    "BAVARDS", "BEIGNET", "BERGERS", "BESOINS", "BILLETS", "BLAGUES", "BLANCHE", "BLESSER", "BLOQUER", "BORDURE",
    "BOUCHEE", "BOUQUET", "BOUTONS", "BRANCHE", "BRILLER", "BRISURE", "BROCHER", "BRONZER", "BRUYERE", "CABANES",
    "CACHETS", "CAHIERS", "CALCULE", "CAMIONS", "CANARDS", "CARAFES", "CARTONS", "CASQUES", "CAVERNE", "CENTRES",
    "CERCLES", "CHAISES", "CHALEUR", "CHAMBRE", "CHANCES", "CHANGER", "CHANSON", "CHARGER", "CHARIOT", "CHARMEZ",
    "CHAUFFE", "CHEMINS", "CHEVEUX", "CHIFFRE", "CHOISIR", "CHOQUER", "CIGALES", "CIMENTS", "CIRQUES", "CITRONS",
    "CLASSES", "CLIENTS", "CLOCHES", "CLOISON", "COLERES", "COLLINE", "COMBATS", "COMETES", "COMIQUE", "COMPTES",
    "CONCERT", "CONTENU", "CORBEAU", "CORDEES", "COSTUME", "COUPLES", "COURANT", "COURBES", "COUSINS", "COUVERT",
    "CRAYONS", "CROCHET", "CROISER", "CURIEUX", "DANSENT", "DEBATTU", "DEBUTER", "DECOUPE", "DEGOUTS", "DELICES",
    "DEMANDE", "DENTIER", "DEPARTS", "DEPISTE", "DESSERT", "DETOURS", "DEVENIR", "DEVOIRS", "DILEMME", "DIRECTS",
    "DISQUES", "DIVERSE", "DOLLARS", "DOUCEUR", "DRAGONS", "ECLAIRS", "ECOUTER", "EFFACER", "EFFORTS", "EGLISES",
    "ELEMENT", "ELIXIRS", "EMPLOIS", "ENFERME", "ENORMES", "ENTENDS", "ENTREES", "ENVIEUX", "EPARGNE", "EPISODE",
    "EPOQUES", "EPUISEE", "EQUIPES", "ERREURS", "ESPOIRS", "ESPRITS", "ESSAYER", "ESTIMER", "EVASION", "EXAMENS",
    "EXPERTS", "FACILES", "FARINES", "FATIGUE", "FAVEURS", "FEMININ", "FENETRE", "FERMETE", "FIGURES", "FLECHES",
    "FONDANT", "FOURMIS", "FRAGILE", "FRAPPER", "FRAUDES", "FUSIONS", "GARDIEN", "GAZELLE", "GEANTES", "GENTILS",
    "GESTION", "GLISSER", "GOUTERS", "GRAINES", "GRAMMES", "GRANDES", "GRAVIER", "GRIFFES", "GRIMPER", "GROTTES",
    "GROUPES", "GUERRES", "HABITER", "HAMEAUX", "HEUREUX", "HUITRES", "HUMAINS", "HUMIDES", "IMAGINE", "IMPACTS",
    "IMPLANT", "IMPORTE", "INCITER", "INCONNU", "INDICES", "INFINIE", "INQUIET", "INSPIRE", "INSTANT", "INTENSE",
    "INTERET", "INVITER", "JAMBONS", "JARDINS", "JAUNIES", "JOUERAI", "JONCHER", "JUSTICE", "LACHERS", "LAMPION",
    "LARGUER", "LIBERTE", "LIMACES", "LISIERE", "MAGIQUE", "MALADIE", "MARCHER", "MARTEAU", "MASQUES", "MATIERE",
    "MAUVAIS", "MELANGE", "MENAGER", "METIERS", "MIROIRS", "MODELES", "MODERNE", "MONTAGE", "MOTEURS", "MOULINS",
    "NAVIRES", "NIVEAUX", "NUANCES", "ORGANES", "OUVRAGE", "OUVRIER", "PAPIERS", "PARADES", "PASSAGE", "PAYSAGE",
    "PERDANT", "PERIODE", "PILOTES", "PLAINES", "PLANTES", "PLAQUES", "PLATEAU", "PLEURER", "PLUMAGE", "POESIES",
    "PREMIER", "PRENDRE", "PRISONS", "PROGRES", "PROJETS", "PROMETS", "PROTEGE", "QUELQUE", "RAISONS", "RAVIVER",
    "RAYONNE", "REJOINS", "REMONTE", "RENARDS", "RENDUES", "RETARDS", "REUNION", "ROULEAU", "ROUTIER", "RYTHMES",
    "SAVOIRS", "SEJOURS", "SEMAINE", "SINCERE", "SOUTIEN", "TARDIVE", "TENSION", "TERRAIN", "TORRENT", "TOUCHER",
    "TRICHER", "TRIPLES", "URGENCE", "VELOURS", "VERGERS", "VERSANT", "VERTIGE", "VESTIGE", "VISITER",
].filter(w => w.length === 7);

function getMotusDateKey() {
    const now = new Date();
    const paris = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return paris.getFullYear() * 10000 + (paris.getMonth() + 1) * 100 + paris.getDate();
}

function getMotDuJour(dateKey, longueur = 6) {
    const dico = longueur === 7 ? MOTUS_7_LETTRES : MOTUS_6_LETTRES;
    const seedOffset = longueur === 7 ? 777 : 42;
    let x = Math.sin(dateKey + seedOffset) * 10000;
    const rnd = x - Math.floor(x);
    return dico[Math.floor(rnd * dico.length)];
}

let motusEmojiIds={},motusEmojiTask=null,motusEmojiRetryAt=0;
async function prepareMotusEmojis(client){
    if(motusEmojiTask)return motusEmojiTask;
    if(Object.keys(motusEmojiIds).length===78||Date.now()<motusEmojiRetryAt)return;
    motusEmojiTask=(async()=>{
        try{
            const manager=client.application?.emojis;
            if(!manager?.fetch||!manager?.create)throw Error('Gestionnaire d’emojis d’application indisponible.');
            const existing=await manager.fetch();
            for(const color of ['v','j','n'])for(const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'){
                const name='motus_'+color+'_'+letter.toLowerCase();
                const known=existing.find(e=>e.name===name);
                if(known){motusEmojiIds[name]=known.id;continue;}
                const canvas=createCanvas(128,128),ctx=canvas.getContext('2d');
                ctx.fillStyle=color==='v'?'#6aab59':color==='j'?'#e7b647':'#42454f';
                ctx.fillRect(0,0,128,128);
                ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 90px Sans';
                ctx.fillText(letter,64,69,116);
                const png=canvas.toBuffer('image/png');canvas.width=canvas.height=0;
                const emoji=await manager.create({name,attachment:png});
                motusEmojiIds[name]=emoji.id;
            }
        }catch(error){motusEmojiRetryAt=Date.now()+1800000;console.warn('[MOTUS] Emojis personnalisés :',error?.message||error);}
        finally{minijeuxBridge.setMotusEmojiIds({...motusEmojiIds});minijeuxBridge.demanderSauvegarde();motusEmojiTask=null;}
    })();
    return motusEmojiTask;
}
function formatMotusGuess(guess,grid){
    const marks=Array.from(grid);
    return Array.from(guess).map((letter,i)=>{
        const mark=marks[i]||'⬛',color=mark==='🟩'?'v':mark==='🟨'?'j':'n',name='motus_'+color+'_'+letter.toLowerCase(),id=motusEmojiIds[name];
        return id?'<:'+name+':'+id+'>':'**'+letter+'**'+mark;
    }).join(' ');
}
// Affichage partagé entre le Motus public et le mode test.
function buildMotusGuessContent(session, guess, attempt, test = false) {
    const grid = evaluerMotus(guess, session.mot, session.longueur || session.mot.length);
    const letters = formatMotusGuess(guess, grid);
    const tried = new Set(Object.values(session.tentatives || {}).flatMap(words => words.flatMap(word => Array.from(word))));
    const absent = [...tried].filter(letter => !session.mot.includes(letter)).sort().join(' ');
    const retained = [...tried].filter(letter => session.mot.includes(letter)).sort().join(' ');
    const remaining = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].filter(letter => !tried.has(letter)).join(' ');
    const status = guess === session.mot ? 'Mot trouvé !' : attempt >= 3
        ? 'Tu as épuisé tes 3 essais pour cette session !'
        : 'Il te reste ' + (3 - attempt) + ' essai' + (attempt === 1 ? 's' : '') + ' !';
    return [
        letters + ' *(Essai ' + attempt + '/3' + (test ? ' en test' : '') + ')*',
        '> ❌ **Lettres absentes :** ' + (absent ? '\x60' + absent + '\x60' : '*Aucune*'),
        '> ✅ **Lettres retenues :** ' + (retained ? '\x60' + retained + '\x60' : '*Aucune*'),
        '-# *Lettres restantes : ' + (remaining || 'Aucune') + '*',
        '-# *' + status + '*'
    ].join('\n');
}
function buildMotusOriginalRow(session, test = false) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(test ? 'motus_show_test_original_' + session.id : 'motus_show_original_' + session.dateKey)
            .setLabel("📜 Voir l'énoncé de la session")
            .setStyle(ButtonStyle.Secondary)
    );
}
async function rewardMotusParticipation(data,winner,key){
    const participants=Object.keys(data.tentatives||{}).filter(id=>id!==winner&&(data.tentatives[id]||[]).length>0);
    if(!participants.length)return [];
    return await minijeuxBridge.grantTcgPoints?.(participants,3,key)||[];
}
// L'attribution RegaDex filtre déjà le rôle Collectionneur et les récompenses déjà versées.
// Ne jamais annoncer une récompense à partir de la seule liste des personnes ayant joué.
async function rewardExpiredMotus315(data){
    if(!data?.dateKey||!data.mot||!data.expireAt||data.expireAt>Date.now()||data.vainqueurId||data.enAttenteManche2)return [];
    return rewardMotusParticipation(data,null,'motus:'+data.dateKey+':'+data.heureSession+':'+(data.manche||1));
}
function formatMotusParticipation(rewarded){
    const ids=[...new Set(Array.isArray(rewarded)?rewarded:[])];
    if(!ids.length)return '';
    return '\n───────────────────────────────\n🎮 **Participation RegaDex : +3 points chacun.e** — '+ids.map(id=>'<@'+id+'>').join(', ');
}
function evaluerMotus(guess, solution, longueur = 6) {
    const res = Array(longueur).fill('⬛');
    const solLettres = solution.split('');
    const guessLettres = guess.split('');
    const restantes = {};

    for (const l of solLettres) restantes[l] = (restantes[l] || 0) + 1;

    for (let i = 0; i < longueur; i++) {
        if (guessLettres[i] === solLettres[i]) {
            res[i] = '🟩';
            restantes[guessLettres[i]]--;
        }
    }

    for (let i = 0; i < longueur; i++) {
        if (res[i] === '🟩') continue;
        const l = guessLettres[i];
        if (restantes[l] > 0) {
            res[i] = '🟨';
            restantes[l]--;
        }
    }

    return res.join('');
}

function motusLaunchContent315(hour,length,total){return hour===19?'# 🟥 LE MOTUS DU SOIR ('+length+' LETTRES - MANCHE 1/'+total+') EST LANCÉ !':'# 🟩 LE MOTUS DU MATIN ('+length+' LETTRES - MANCHE 1/'+total+') EST LANCÉ !';}
function rebusCorrectContent315(uid,item){return '✅ **Bravo <@'+uid+'> !** C’était bien **'+item[1].charAt(0).toUpperCase()+item[1].slice(1)+'** ! (+1 point)';}
function rebusExpiredContent315(round,item){return '⏰ **Temps écoulé !** Personne n’a trouvé la manche '+round+'/'+totalManchesRebus()+', c’était **'+item[1].charAt(0).toUpperCase()+item[1].slice(1)+'** !';}
function buildMotusEmbed(mot, dateKey, longueur = 6, manche = 1, totalManches = 3) {
    const premiereLettre = mot.charAt(0);
    const masque = `${premiereLettre} ` + '_ '.repeat(longueur - 1).trim();

    let diffStr = "moyen";
    let couleur = 0x00b0f4;
    if (longueur <= 4) {
        diffStr = "facile";
        couleur = 0x2ecc71;
    } else if (longueur >= 7) {
        diffStr = "difficile";
        couleur = 0xe74c3c;
    }

    const titre = totalManches > 1
        ? `🟩 MOTUS REGAÏEN — MANCHE ${manche}/${totalManches}`
        : `🟩 MOTUS REGAÏEN`;

    return new EmbedBuilder()
        .setColor(couleur)
        .setTitle(titre)
        .setDescription(
            `Le Motus est ouvert pendant **1 heure pile** !\n\n` +
            `🔤 **Mot à trouver :** \`${masque}\` (${longueur} lettres - Difficulté : **${diffStr}**)\n` +
            `🎯 **Règle :** Tu as **3 essais individuels** pour trouver le mot de cette manche !\n` +
            `⏳ **Temps limite :** 1 heure de session\n\n` +
            `🟩 **Vert** : Lettre bien placée\n` +
            `🟨 **Jaune** : Lettre présente mais mal placée\n` +
            `⬛ **Noir** : Lettre absente\n\n` +
            `*Écris simplement un mot de ${longueur} lettres commençant par **${premiereLettre}** dans ce salon !*`
        )
        .setFooter({ text: `Manche ${manche}/${totalManches} • Difficulté : ${diffStr} • !motus pour le statut • !jeux pour les horaires, stats et notifications` });
}

function getMinijeuxWeekKey() {
    const d = new Date();
    const paris = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const onejan = new Date(paris.getFullYear(), 0, 1);
    const week = Math.ceil((((paris.getTime() - onejan.getTime()) / 86400000) + onejan.getDay() + 1) / 7);
    return `${paris.getFullYear()}-W${week}`;
}

function buildMotusStatsEmbed(cible, interactionUser) {
    const motusStats = minijeuxBridge.getMotusStats();
    const s = motusStats[cible.id] ?? { victoires: 0, parties: 0 };
    const pct = s.parties > 0 ? Math.round((s.victoires / s.parties) * 100) : 0;
    return new EmbedBuilder()
        .setColor(0x00b0f4)
        .setTitle(`📊 Statistiques Motus de ${cible.displayName}`)
        .addFields(
            { name: '🏆 Victoires', value: `**${s.victoires}**`, inline: true },
            { name: '🎮 Parties jouées', value: `**${s.parties}**`, inline: true },
            { name: '📈 Taux de réussite', value: `**${pct}%**`, inline: true }
        )
        .setFooter({ text: 'Motus 10h & 19h • Regaïa' });
}

function buildMotusGuideEmbed() {
    return new EmbedBuilder()
        .setColor(0x00b0f4)
        .setTitle('📘 Guide du Motus Regaïen')
        .setDescription(
            `Le Motus se joue tous les jours dans <#${MOTUS_CHANNEL_ID}> pendant **1 heure** par session :\n\n` +
            `• **10h00 :** Mot de **6 lettres** *(normal)*\n` +
            `• **19h00 :** Mot de **7 lettres** *(difficile)*\n\n` +
            `### 🎯 Règles du jeu\n` +
            `• Chaque session comporte **3 manches** *(la suivante démarre 15s après chaque victoire)*.\n` +
            `• Tu as **3 essais individuels** par manche. Écris simplement un mot de la bonne longueur commençant par la **1ère lettre** affichée.\n` +
            `• 🟩 **Vert :** Lettre bien placée • 🟨 **Jaune :** Présente mais mal placée • ⬛ **Noir :** Absente.\n\n` +
            `### 🏆 Récompenses\n` +
            `• **+3 points** par manche au classement hebdomadaire (\`!pendutop\`).\n` +
            `• **+10 points RegaDex et 3 gemmes** par manche gagnée, **+3 points RegaDex** pour les autres participant.e.s *(rôle Collectionneur.euse requis)*.`
        )
        .setFooter({ text: 'Tape !motus pour voir le statut ou remettre l\'énoncé en bas du salon' });
}

function buildMotusActionRow() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('motus_view_stats')
            .setLabel('Mes stats')
            .setEmoji('📊')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('motus_view_guide')
            .setLabel('Guide')
            .setEmoji('📘')
            .setStyle(ButtonStyle.Secondary),
        buildDailyGameNotificationButton()
    );
}

function buildMiniJeuxHomeEmbed(game) {
    const isMotus = game === 'motus';
    return new EmbedBuilder()
        .setColor(isMotus ? 0x00b0f4 : 0xf39c12)
        .setTitle(isMotus ? '🟩 Menu Motus' : '🧩 Menu Rébus')
        .setDescription('Choisis une option ci-dessous pour continuer.');
}

function buildMiniJeuxHomeRow(game, userId) {
    const prefix = game === 'motus' ? 'motus' : 'rebus';
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`${prefix}_view_stats_${userId}`)
            .setLabel('Mes stats')
            .setEmoji('📊')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId(`${prefix}_view_guide_${userId}`)
            .setLabel('Guide')
            .setEmoji('📘')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`minijeux:close:${game}:${userId}`)
            .setLabel('Fermer')
            .setEmoji('🗑️')
            .setStyle(ButtonStyle.Danger)
    );
}

function buildMiniJeuxNavigationRow(game, userId) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId(`minijeux:home:${game}:${userId}`)
            .setLabel('Retour')
            .setEmoji('↩️')
            .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
            .setCustomId(`minijeux:close:${game}:${userId}`)
            .setLabel('Fermer')
            .setEmoji('🗑️')
            .setStyle(ButtonStyle.Danger)
    );
}

function buildMiniJeuxOwnerMismatchMessage(interaction, ownerId) {
    const member = interaction.guild?.members?.cache?.get(ownerId);
    const name = member?.displayName || member?.user?.username;
    const safeName = name ? `**${name.replace(/@/g, '@\u200b')}**` : 'un autre membre';
    const command = interaction.customId.includes(':motus:') ? '!motus' : '!rebus';
    return `Ce menu appartient à ${safeName}. Ouvre ton propre menu avec ${command}.`;
}

async function disableMinijeuxButtonsOnMessage(msg) {
    if (!msg || !Array.isArray(msg.components) || msg.components.length === 0) return;
    const disabledRows = msg.components.map(row => {
        const newRow = new ActionRowBuilder();
        for (const comp of row.components) {
            const json = comp.toJSON();
            if (json.type === 2) {
                if(json.custom_id!=='dailygames:open-notifications')json.disabled = true;
                newRow.addComponents(ButtonBuilder.from(json));
            }
        }
        return newRow;
    }).filter(r => r.components.length > 0);
    if (disabledRows.length > 0) {
        await msg.edit({ components: disabledRows }).catch(() => {});
    }
}

function buildMotusTopEmbed(guild) {
    const motusStats = minijeuxBridge.getMotusStats();
    const medailles = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
    const top = Object.entries(motusStats)
        .filter(([, s]) => (s?.victoires || 0) > 0)
        .sort((a, b) => (b[1].victoires - a[1].victoires) || ((a[1].parties || 0) - (b[1].parties || 0)))
        .slice(0, 10);

    const lignes = top.map(([uid, s], i) => {
        const nom = guild?.members.cache.get(uid)?.displayName ?? `<@${uid}>`;
        const pct = s.parties > 0 ? Math.round((s.victoires / s.parties) * 100) : 0;
        return `${medailles[i]} **${nom}** — **${s.victoires}** victoire${s.victoires > 1 ? 's' : ''} *(${s.parties} parties • ${pct}%)*`;
    });

    return new EmbedBuilder()
        .setColor(0x00b0f4)
        .setTitle('🏆 CLASSEMENT MOTUS — TOP 10')
        .setDescription(lignes.length > 0 ? lignes.join('\n') : '*Aucune victoire enregistrée pour le moment.*')
        .setFooter({ text: 'Motus 10h & 19h • !pendutop pour le classement combiné' });
}

async function envoyerMotusQuotidien(guild, heureSession = 10, force = false) {
    const channel = guild.channels.cache.get(MOTUS_CHANNEL_ID);
    if (!channel) return;

    const dateKey = getMotusDateKey();
    const sessionKey = `${dateKey}_${heureSession}h`;
    const motusData = minijeuxBridge.getMotusData() || {};
    void prepareMotusEmojis(guild.client);
    await rewardExpiredMotus315(motusData);

    let mot;
    let longueur;
    if (motusData.prochainMotForce) {
        mot = motusData.prochainMotForce;
        longueur = mot.length;
        delete motusData.prochainMotForce;
    } else {
        longueur = heureSession === 19 ? 7 : 6;
        mot = getMotDuJour(dateKey + (heureSession === 19 ? 999 : 0), longueur);
    }
    const expireAt = Date.now() + 60 * 60 * 1000;

    const nouvelleData = {
        dateKey: sessionKey,
        mot: mot,
        longueur: longueur,
        expireAt: expireAt,
        heureSession: heureSession,
        termine: false,
        manche: 1,
        totalManches: 3,
        motsDeSession: [mot],
        enAttenteManche2: false,
        vainqueurId: null,
        vainqueurs: [],
        tentatives: {},
        messageId: null
    };

    minijeuxBridge.setMotusData(nouvelleData);

    const embed = buildMotusEmbed(mot, dateKey, longueur, 1, nouvelleData.totalManches);
    const ping=dailyGameLaunchPing(guild,heureSession===19?'motus-pm':'motus-am',channel,!force);

    const texteAnnonce = motusLaunchContent315(heureSession,longueur,nouvelleData.totalManches);

    const sent = await channel.send({ 
        content: ping.prefix+texteAnnonce,
        allowedMentions: ping.allowedMentions,
        embeds: [embed],
        components: [buildMotusActionRow()]
    });
    nouvelleData.messageId = sent.id;
    minijeuxBridge.setMotusData(nouvelleData);
    minijeuxBridge.demanderSauvegarde();
    void sendDailyGameNotificationOverflow(channel,ping).catch(console.error);
}

function tempsAvantProchainMotus() {
    const now = new Date();
    const parisNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const h = parisNow.getHours();

    let cible = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    let sessionNom = "10h00 (6 lettres)";
    let jourStr = "aujourd'hui";

    if (h < 10) {
        cible.setHours(10, 0, 0, 0);
        sessionNom = "10h00 (6 lettres)";
    } else if (h < 19) {
        cible.setHours(19, 0, 0, 0);
        sessionNom = "19h00 (7 lettres - Difficile)";
    } else {
        cible.setDate(cible.getDate() + 1);
        cible.setHours(10, 0, 0, 0);
        sessionNom = "10h00 (6 lettres)";
        jourStr = "demain";
    }

    const diff = cible - parisNow;
    const heures = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    return { jourStr, heures, minutes, sessionNom, timestamp: Math.floor((Date.now() + diff) / 1000) };
}

async function envoyerSolutionPrivee(message, titre, description, couleur) {
    if (message.author.id !== EPSYS_ID) return true;
    try {
        await message.author.send({
            embeds: [new EmbedBuilder().setColor(couleur).setTitle(titre)
                .setDescription(description).setFooter({ text: 'Epsys-only • Consultation sans modification de la partie' })],
            allowedMentions: { parse: [] }
        });
    } catch {
        if (message.guild) await message.reply({ content: '🔒 Impossible de t’envoyer la solution en MP. Vérifie tes paramètres de confidentialité.', allowedMentions: { repliedUser: false } }).catch(() => {});
    }
    return true;
}

const DAILY_GAMES_QOL=[['motus-am','🟩 Motus du matin','10h00',MOTUS_CHANNEL_ID],['rebus','🧩 Rébus','15h00',REBUS_CHANNEL_ID],['motus-pm','🟥 Motus du soir','19h00',MOTUS_CHANNEL_ID],['pendu','🪢 Pendu','21h00','1559041872868024370']];
// Bouton public : chacun ouvre ses propres préférences, sans toucher à l'annonce.
function buildDailyGameNotificationButton(){
    return new ButtonBuilder().setCustomId('dailygames:open-notifications').setLabel('Notifications').setEmoji('🔔').setStyle(ButtonStyle.Secondary);
}
function buildDailyGameNotificationRow(){
    return new ActionRowBuilder().addComponents(buildDailyGameNotificationButton());
}
const DAILY_GAME_COLORS315=['#56D99B','#F5B65D','#FF777F','#B29BFF'];
const DAILY_GAME_MODES315=new Set(['home','stats','notifications','ranking','global']);
const dailyGameNumber315=v=>Number.isFinite(Number(v))&&Number(v)>=0?Number(v):0;
const dailyGameFormat315=v=>dailyGameNumber315(v).toLocaleString('fr-FR');

function dailyGameStatus315(key,uid,motus,pendu,rebus){
    const now=Date.now(),active=s=>s?.mot&&!s.termine&&s.expireAt>now;
    if(key==='rebus'){
        if(!rebus?.active)return ['EN ATTENTE','Session quotidienne à 15h00',false];
        return [rebus.enPause?'EN PAUSE':'EN COURS','Manche '+rebus.manche+'/'+(rebus.items?.length||7)+' • '+dailyGameFormat315(rebus.scores?.[uid])+' pt(s)',true];
    }
    const s=key==='pendu'?pendu:motus;
    const matches=key==='pendu'||s?.heureSession===(key==='motus-am'?10:19);
    if(matches&&active(s)){
        const used=key==='pendu'?dailyGameNumber315(s.tentativesJoueurs?.[uid]):(s.tentatives?.[uid]?.length||0);
        return ['EN COURS','Manche '+(s.manche||1)+'/'+(s.totalManches||(key==='pendu'?2:3))+' • '+Math.max(0,3-used)+' essai(s) restant(s)',true];
    }
    if(matches&&s?.nextRoundAt>now)return ['ENTRE DEUX MANCHES','La prochaine manche arrive',true];
    return ['EN ATTENTE','Session quotidienne à '+DAILY_GAMES_QOL.find(g=>g[0]===key)[2],false];
}

// Même clé ISO et même barème que le classement hebdomadaire existant.
function dailyGameRankingWeek315(){
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get=type=>Number(parts.find(p=>p.type===type)?.value);
    const date=new Date(Date.UTC(get('year'),get('month')-1,get('day')));
    date.setUTCDate(date.getUTCDate()+4-(date.getUTCDay()||7));
    const year=date.getUTCFullYear(),first=new Date(Date.UTC(year,0,1));
    return year+'-W'+Math.ceil(((date-first)/86400000+1)/7);
}

function dailyGameRanking315(m,r,p,weekly,weekKey){
    const ids=new Set([...Object.keys(p),...Object.keys(m),...Object.keys(r)]);
    return [...ids].map(uid=>{
        const motus=dailyGameNumber315(weekly?m[uid]?.hebdo?.[weekKey]:m[uid]?.victoires)*3;
        const rebus=dailyGameNumber315(weekly?r[uid]?.hebdo?.[weekKey]:r[uid]?.points);
        const pendu=dailyGameNumber315(weekly?p[uid]?.hebdo?.[weekKey]:p[uid]?.points);
        return {uid,motus,rebus,pendu,total:motus+rebus+pendu};
    }).filter(row=>row.total>0).sort((a,b)=>b.total-a.total);
}

// Filtrage des pseudos affichés avec LEMONMILK, comme sur les canvas Arcade.
function cleanDailyGameName315(value){
    return String(value??'').normalize('NFC')
        .replace(/<a?:\w+:\d+>/g,'')
        .replace(/[\p{Extended_Pictographic}\uFE00-\uFE0F\u200D\u20E3]/gu,'')
        .replace(/\s+/g,' ')
        .replace(/[^\x20-\x7E\u00A0-\u017F\u2013-\u2026\u20AC]/g,'')
        .replace(/\s+/g,' ').trim();
}

function dailyGameCanvasStyle315(W,H,title,subtitle,resultStyle=false){
    const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
    const gold='#FFD700',white='#FFF8E9',muted='#C3BAD7';
    const bg=ctx.createLinearGradient(0,0,W,H);
    if(resultStyle){
        bg.addColorStop(0,'#0C183B');bg.addColorStop(.33,'#31569B');bg.addColorStop(.66,'#403477');bg.addColorStop(1,'#17132F');
    }else{bg.addColorStop(0,'#100E25');bg.addColorStop(.52,'#25173E');bg.addColorStop(1,'#0A1025');}
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    const halo=ctx.createRadialGradient(W*.8,H*.2,0,W*.8,H*.2,W*.7);
    halo.addColorStop(0,'rgba(70,84,170,.20)');halo.addColorStop(1,'rgba(70,84,170,0)');
    ctx.fillStyle=halo;ctx.fillRect(0,0,W,H);
    if(resultStyle){
        const light=ctx.createRadialGradient(W*.28,H*.28,0,W*.28,H*.28,W*.69);
        light.addColorStop(0,'rgba(70,132,236,.30)');light.addColorStop(1,'rgba(70,132,236,0)');
        ctx.fillStyle=light;ctx.fillRect(0,0,W,H);
        const vignette=ctx.createRadialGradient(W*.5,H*.48,Math.min(W,H)*.24,W*.5,H*.48,Math.hypot(W,H)*.53);
        vignette.addColorStop(0,'rgba(0,0,0,0)');vignette.addColorStop(.65,'rgba(0,0,0,.10)');vignette.addColorStop(1,'rgba(0,0,0,.35)');
        ctx.fillStyle=vignette;ctx.fillRect(0,0,W,H);
    }
    function round(x,y,w,h,r,fill,stroke,width=2){
        r=Math.min(r,w/2,h/2);ctx.beginPath();ctx.moveTo(x+r,y);
        ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
        ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();
        if(fill){ctx.fillStyle=fill;ctx.fill();}
        if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    }
    function txt(value,x,y,size,color=white,maxW=W-100,align='center'){
        ctx.save();ctx.textBaseline='middle';ctx.textAlign=align;
        ctx.font='bold '+size+'px "LemonMilk", "Sans"';ctx.fillStyle=color;
        if(color===gold){ctx.shadowColor='rgba(255,196,45,.85)';ctx.shadowBlur=18;}
        ctx.fillText(String(value),x,y,maxW);ctx.restore();
    }
    round(18,18,W-36,H-36,resultStyle?22:25,resultStyle?null:'rgba(8,10,26,.36)',resultStyle?null:gold,2.5);
    if(resultStyle){
        ctx.save();ctx.shadowColor='#FFD34E';ctx.shadowBlur=19;round(18,18,W-36,H-36,22,null,'#FFD34E',2.4);ctx.restore();
    }
    txt('✦',64,58,27,gold,45);txt('✦',W-64,58,27,gold,45);
    txt(title,W/2,58,35,gold,W-160);
    txt(subtitle,W/2,103,17,muted,W-110);
    ctx.save();if(resultStyle){ctx.shadowColor='#FFD34E';ctx.shadowBlur=5;}round(45,133,W-90,2,1,'rgba(255,215,0,.65)');ctx.restore();
    return {canvas,round,txt,gold,white,muted};
}


// Un seul rendu pour les résultats réels et les aperçus Epsys-only.
function dailyResultNext315(game,hour,round,total){
    if(round&&total&&round<total)return 'PROCHAINE MANCHE DANS 15 SECONDES';
    if(game==='motus')return Number(hour)===10?'PROCHAIN MOTUS : CE SOIR À 19H00':'PROCHAIN MOTUS : DEMAIN À 10H00';
    return game==='rebus'?'PROCHAIN RÉBUS : DEMAIN À 15H00':'PROCHAIN PENDU : DEMAIN À 21H00';
}
function rebusRewardGroups315(scores,participants){
    const ordered=Object.entries(scores||{}).filter(([,n])=>Number(n)>0).sort((a,b)=>b[1]-a[1]);
    const groups=[{points:10,gems:3,ids:[]},{points:8,gems:1,ids:[]},{points:5,gems:0,ids:[]},{points:3,gems:0,ids:[]}];
    let rank=0,last=null;ordered.forEach(([id,score],i)=>{if(score!==last)rank=i+1;last=score;groups[Math.min(rank,4)-1].ids.push(id);});
    const scored=new Set(ordered.map(([id])=>id));
    groups[3].ids.push(...[...new Set(participants||[])].filter(id=>!scored.has(id)));
    return groups;
}
async function dailyResultPayload315(guild,opts){
    const game=opts.game, title={motus:'MOTUS REGAÏEN',rebus:'RÉBUS REGAÏEN',pendu:'PENDU REGAÏEN'}[game];
    const accent=game==='motus'?'#56D99B':game==='rebus'?'#F5B65D':'#B29BFF';
    const winners=new Set(opts.winners||[]), rewarded=new Set(opts.rewarded||[]), participation=new Set(opts.participation||[]);
    const credits=opts.credits||{},scores=opts.scores||{};
    const ids=[...new Set([...Object.keys(scores),...(opts.participants||[]),...winners,...rewarded,...participation,...Object.keys(credits)])];
    const sorted=ids.map(id=>({id,score:Number(scores[id])||0})).sort((a,b)=>b.score-a.score);
    let rank=0,last=null;for(let i=0;i<sorted.length;i++){if(sorted[i].score!==last)rank=i+1;sorted[i].rank=rank;last=sorted[i].score;}
    const podium=sorted.filter(p=>p.score>0&&p.rank<=3);
    const others=sorted.filter(p=>!podium.includes(p));
    const next=dailyResultNext315(game,opts.hour,opts.round,opts.total);
    const embed=new EmbedBuilder().setColor(parseInt(accent.slice(1),16))
        .setTitle(title+' — '+(winners.size?'Résultats':'Manche terminée'))
        .setDescription([winners.size?'Félicitations à '+[...winners].slice(0,12).map(id=>'<@'+id+'>').join(', ')+(winners.size>12?' et les autres ex æquo':'')+' !':'Aucun.e gagnant.e pour cette session.',opts.solution?'Mot : **'+opts.solution+'**':null].filter(Boolean).join('\n'))
        .setFooter({text:'!jeux • Horaires, statistiques et notifications'});
    const fallback=()=>embed.setDescription([embed.data.description,...sorted.map(p=>'<@'+p.id+'> — '+p.score+' '+(opts.unit||'pts')), ...ids.filter(id=>rewarded.has(id)||participation.has(id)||credits[id]).map(id=>{const c=credits[id]||{points:rewarded.has(id)?10:3,gems:rewarded.has(id)?3:0};return '<@'+id+'> : +'+c.points+' pts RegaDex / +'+c.gems+' gemmes';}),next].join('\n').slice(0,3900));
    try{
        const {loadImage}=require('canvas');
        const profiles=new Map();
        // Résolution par petits lots, sans charger tous les avatars en parallèle.
        for(let i=0;i<ids.length;i+=8)await Promise.all(ids.slice(i,i+8).map(async id=>{
            const member=guild?.members?.cache?.get(id)||await guild?.members?.fetch(id).catch(()=>null);
            const name=cleanDailyGameName315(canvasDisplayName(member||{id},'Membre',guild))||'Membre';
            let image=null;try{const url=serverAvatarURL(member,{extension:'png',size:128},guild);if(url)image=await loadImage(url);}catch{}
            profiles.set(id,{name,image});
        }));
        const W=1100,podiumRows=Math.max(1,Math.ceil(podium.length/3));
        const otherRows=Math.ceil(others.length/9);
        const H=150+podiumRows*312+(others.length?76+otherRows*65:0)+82;
        const {canvas,round,txt,gold,white,muted}=dailyGameCanvasStyle315(W,H,title,opts.subtitle||(opts.round&&opts.total?'MANCHE '+opts.round+'/'+opts.total:'PODIUM FINAL'),true);
        const ctx=canvas.getContext('2d');
        const colors={1:'#FFD34E',2:'#C4D8F4',3:'#EAA16B'};
        const fills={1:'rgba(37,40,58,.90)',2:'rgba(28,41,63,.90)',3:'rgba(45,39,53,.90)'};
        function plain(value,x,y,size,color=white,maxW=1000){
            ctx.save();ctx.shadowBlur=0;ctx.fillStyle=color;ctx.font='bold '+size+'px "LemonMilk", "Sans"';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(value),x,y,maxW);ctx.restore();
        }
        // Distribution organique et déterministe ; les panneaux opaques masquent les confettis derrière eux.
        if(podium.length){
            let seed=315;
            const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
            for(let i=0;i<340;i++){
                const x=35+rand()*(W-70),y=144+rand()*(podiumRows*312-9);
                ctx.save();ctx.translate(x,y);ctx.rotate(rand()*Math.PI*2);ctx.globalAlpha=.45+rand()*.45;
                ctx.fillStyle=['#FFD34E','#FF729A','#63E6BE','#70B8FF','#FF9D59','#B99AFF','#F5F7FF','#F5E477'][i%8];
                if(i%4===0){ctx.beginPath();ctx.arc(0,0,1.5+rand()*2,0,Math.PI*2);ctx.fill();}
                else ctx.fillRect(-2,-3,3+rand()*4,5+rand()*6);
                ctx.restore();
            }
        }
        function avatar(id,x,y,r,color){
            const profile=profiles.get(id)||{name:'Membre'};
            ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();ctx.fillStyle='#31354C';ctx.fillRect(x-r,y-r,r*2,r*2);
            if(profile.image)ctx.drawImage(profile.image,x-r,y-r,r*2,r*2);else plain(profile.name.slice(0,1),x,y,r,white,r*2);
            ctx.restore();
            // Halo court et intense, peint uniquement autour de l'avatar.
            ctx.save();
            const edge=r+1,spread=r>=35?10:8;
            const ring=ctx.createRadialGradient(x,y,edge,x,y,edge+spread);
            ring.addColorStop(0,color+'B3');ring.addColorStop(.22,color+'99');ring.addColorStop(.60,color+'38');ring.addColorStop(1,color+'00');
            ctx.beginPath();ctx.arc(x,y,edge+spread,0,Math.PI*2);ctx.arc(x,y,edge,0,Math.PI*2,true);ctx.fillStyle=ring;ctx.fill();
            ctx.beginPath();ctx.arc(x,y,edge,0,Math.PI*2);ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();ctx.restore();
        }
        function medal(x,y,rank,color){
            ctx.save();ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x-12,y-19);ctx.lineTo(x-2,y-19);ctx.lineTo(x+6,y-3);ctx.lineTo(x-5,y+1);ctx.closePath();ctx.fill();
            ctx.beginPath();ctx.moveTo(x+12,y-19);ctx.lineTo(x+2,y-19);ctx.lineTo(x-6,y-3);ctx.lineTo(x+5,y+1);ctx.closePath();ctx.fill();
            ctx.beginPath();ctx.arc(x,y+5,13,0,Math.PI*2);ctx.fill();ctx.restore();plain(rank,x,y+5,14,'#151C30',20);
        }
        function crown(x,y){
            ctx.save();ctx.fillStyle='#FFD34E';ctx.beginPath();ctx.moveTo(x-23,y-13);ctx.lineTo(x-12,y-5);ctx.lineTo(x,y-20);ctx.lineTo(x+12,y-5);ctx.lineTo(x+23,y-13);ctx.lineTo(x+18,y+8);ctx.lineTo(x-18,y+8);ctx.closePath();ctx.fill();ctx.fillRect(x-18,y+12,36,3);ctx.restore();
        }
        function gain(id){return credits[id]||{points:rewarded.has(id)?10:participation.has(id)?3:0,gems:rewarded.has(id)?3:0};}
        function gainText(id){const c=gain(id),parts=[];if(c.points)parts.push('+'+c.points+' PTS REGADEX');if(c.gems)parts.push('+'+c.gems+' '+(c.gems===1?'GEMME':'GEMMES'));return parts.join(' • ');}
        function scoreText(p){const unit=opts.unit||'PTS';return p.score+' '+(p.score===1?(unit==='PTS'?'PT':unit==='LETTRES'?'LETTRE':unit):unit);}
        if(!podium.length){plain('AUCUN PODIUM',550,260,32,muted);plain('Aucun score positif enregistré',550,300,19,muted);}
        for(let i=0;i<podium.length;i+=3){
            let batch=podium.slice(i,i+3);if(batch.length===3&&batch[0].rank===1&&batch[1].rank>1)batch=[batch[1],batch[0],batch[2]];
            const widths=batch.map(p=>p.rank===1?334:290),gap=22;let x=(W-widths.reduce((a,b)=>a+b,0)-(batch.length-1)*gap)/2;
            batch.forEach((p,j)=>{
                const w=widths[j],first=p.rank===1,color=colors[p.rank],center=x+w/2,base=150+Math.floor(i/3)*312;
                const y=base+(first?0:p.rank===2?24:38),bottom=base+294,h=bottom-y;
                round(x,y,w,h,22,fills[p.rank]);
                ctx.save();ctx.shadowColor=color;ctx.shadowBlur=first?21:15;round(x,y,w,h,22,null,color,first?2.5:1.6);ctx.restore();
                if(first)crown(center,y+29);else medal(center,y+29,p.rank,color);
                const radius=first?49:38,cy=y+(first?107:94);
                avatar(p.id,center,cy,radius,color);
                // Fixed text baselines on every rank, independent of avatar size.
                plain(profiles.get(p.id)?.name||'Membre',center,bottom-98,first?24:20,white,w-26);
                plain(scoreText(p),center,bottom-65,first?32:26,color,w-24);
                ctx.save();ctx.shadowColor=color;ctx.shadowBlur=4;round(x+26,bottom-43,w-52,1,0.5,color+'88');ctx.restore();
                const g=gainText(p.id);if(g)plain(g,center,bottom-23,16,white,w-24);
                x+=w+gap;
            });
        }
        let y=150+podiumRows*312;
        if(others.length){
            const panelY=y+2,panelH=66+otherRows*65;
            round(46,panelY,W-92,panelH,22,'#14223A','#56627B',1.4);
            plain('AUTRES PARTICIPANT.ES',550,panelY+17,18,gold);
            y=panelY+30;
            for(let i=0;i<others.length;i+=9){
                const batch=others.slice(i,i+9),step=112,start=(W-(batch.length-1)*step)/2;
                batch.forEach((p,j)=>{
                    const xx=start+j*step,cy=y+28;
                    avatar(p.id,xx,cy,19,gain(p.id).points?accent:'#74758D');
                    plain(profiles.get(p.id)?.name||'Membre',xx,cy+29,11,white,105);
                });y+=65;
            }
            const paid=others.filter(p=>gain(p.id).points||gain(p.id).gems);
            if(paid.length){
                const same=paid.every(p=>gain(p.id).points===gain(paid[0].id).points&&gain(p.id).gems===gain(paid[0].id).gems);
                if(same)plain(gainText(paid[0].id)+' PAR MEMBRE ÉLIGIBLE',550,panelY+panelH-16,16,accent,W-130);
                else {const pts=paid.reduce((n,p)=>n+gain(p.id).points,0),gems=paid.reduce((n,p)=>n+gain(p.id).gems,0);plain('PARTICIPATION : +'+pts+' PTS REGADEX'+(gems?' • +'+gems+' GEMME'+(gems>1?'S':''):'')+' DISTRIBUÉS',550,panelY+panelH-16,16,accent,W-130);}
            }else plain('AUCUNE RÉCOMPENSE REGADEX ATTRIBUÉE',550,panelY+panelH-16,15,muted,W-130);
        }
        plain('RÉCOMPENSES REGADEX RÉSERVÉES AUX MEMBRES ÉLIGIBLES • RÔLE COLLECTIONNEUR.EUSE REQUIS',550,H-64,14,muted,W-90);
        const fy=H-35;
        ctx.save();ctx.font='bold 18px "LemonMilk", "Sans"';const tw=Math.min(W-150,ctx.measureText(next).width);ctx.restore();
        const clockX=(W-tw-32)/2+10;
        ctx.save();ctx.strokeStyle=gold;ctx.lineWidth=2;ctx.beginPath();ctx.arc(clockX,fy,10,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.moveTo(clockX,fy-6);ctx.lineTo(clockX,fy);ctx.lineTo(clockX+4,fy+3);ctx.stroke();ctx.restore();
        plain(next,550+16,fy,18,gold,W-150);
        const file=new AttachmentBuilder(canvas.toBuffer('image/png'),{name:'resultat-jeu.png'});
        embed.setImage('attachment://resultat-jeu.png');
        return {embeds:[embed],files:[file],allowedMentions:{parse:[]}};
    }catch(error){console.warn('[JEUX] Canvas résultat :',error?.message||error);return {embeds:[fallback()],allowedMentions:{parse:[]}};}
}
function motusResultOptions315(s,roundOnly=false){
    const rows=roundOnly?(s.bilanManches||[]).filter(r=>r.manche===s.manche):(s.bilanManches||[]);
    const scores={},credits={},participants=new Set(),winners=new Set();
    for(const row of rows){
        for(const id of row.participants||[])participants.add(id);
        if(row.winner){scores[row.winner]=(scores[row.winner]||0)+1;winners.add(row.winner);participants.add(row.winner);}
        for(const [id,p,g] of [...(row.rewarded||[]).map(id=>[id,10,3]),...(row.participation||[]).map(id=>[id,3,0])]){const c=credits[id]||={points:0,gems:0};c.points+=p;c.gems+=g;}
    }
    const max=Math.max(0,...Object.values(scores));
    return {game:'motus',hour:s.heureSession,round:s.manche,total:s.totalManches,subtitle:roundOnly?'MANCHE '+s.manche+'/'+s.totalManches:'PODIUM FINAL',scores,winners:[...winners].filter(id=>scores[id]===max),participants:[...participants],credits,unit:'VICT.',solution:roundOnly?s.mot:null};
}
async function dailyCanvasPreview315(guild,uid,key='rebus',variant='podium'){
    const members=[uid,...(guild?.members?.cache?.filter(m=>!m.user.bot&&m.id!==uid).keys()||[])].slice(0,7);
    const n=variant==='solo'?1:Math.min(members.length,7),ids=members.slice(0,n),scores={};
    ids.forEach((id,i)=>scores[id]=variant==='empty'?0:i===0?4:i===1&&variant==='tie'?4:i===1?2:i===2?1:0);
    if(key!=='pendu'&&variant==='danger')variant='active';
    if(key!=='motus-am'&&key!=='motus-pm'&&variant==='guess')variant='active';
    if(key!=='rebus'&&variant==='correct')variant='active';
    const game=key.startsWith('motus')?'motus':key,winners=variant==='empty'?[]:ids.filter(id=>scores[id]===4);
    const credits=game==='rebus'?Object.fromEntries(rebusRewardGroups315(scores,ids).flatMap(g=>g.ids.map(id=>[id,{points:g.points,gems:g.gems}]))):{};
    let publicRows=[],payload;
    const hour=key==='motus-am'?10:19,word=hour===10?'SOLEIL':'COULEUR';
    if(game==='motus'&&['active','guess'].includes(variant)){
        const sample={mot:word,longueur:word.length,dateKey:'preview',tentatives:{[uid]:[hour===10?'SAVOIR':'COURAGE']}};
        payload=variant==='guess'?{content:buildMotusGuessContent(sample,sample.tentatives[uid][0],1),embeds:[],files:[]}:{content:motusLaunchContent315(hour,word.length,3),embeds:[buildMotusEmbed(word,'preview',word.length,1,3)],files:[]};
        publicRows=variant==='guess'?[buildMotusOriginalRow(sample)]:[buildMotusActionRow()];
    }else if(game==='rebus'&&['active','correct','expired'].includes(variant)){
        const item=getRebusThemeDuJour(getMotusDateKey()).pool[0];
        payload=variant==='active'?{embeds:[buildRebusEmbed(1,item,Date.now()+300000)],files:[]}:{content:variant==='correct'?rebusCorrectContent315(uid,item):rebusExpiredContent315(1,item),embeds:[],files:[]};
        publicRows=variant==='correct'?[]:[buildDailyGameNotificationRow()];
    }else if(game==='motus'&&variant==='expired'){
        payload=await dailyResultPayload315(guild,{game,hour,scores:{},participants:ids,participation:ids,round:1,total:3,solution:word,unit:'VICT.'});publicRows=[buildMotusActionRow()];
    }else payload=game==='pendu'?await require('./pendu.js').penduCanvasPayload315(guild,(()=>{
        const active=variant==='active'||variant==='danger',lost=variant==='empty'||variant==='expired';
        const players=ids.slice(0,variant==='solo'?1:Math.min(5,ids.length));
        const points=Object.fromEntries(players.map((id,i)=>[id,variant==='tie'&&i<2?2:i===0?3:i===1?2:i===2?1:0]));
        const victors=players.filter(id=>points[id]===Math.max(...Object.values(points)));
        return {dateKey:'preview',mot:'COULEUR',manche:2,totalManches:2,termine:!active,expireAt:Date.now()+(variant==='expired'?-60000:2400000),erreursCollectives:variant==='empty'?6:variant==='danger'?5:4,lettresTrouvees:active||lost?['O','U','E']:['C','O','U','L','E','R'],lettresFausses:variant==='empty'?['B','A','I']:variant==='danger'?['B','A']:['B'],motsTentes:['CARTELS','GRATUIT','STUPEUR'],tentativesJoueurs:Object.fromEntries(players.map(id=>[id,3])),bonnesLettresParJoueur:points,dernierCoup:{userId:players[0],proposition:active||lost?'B':'COULEUR',statut:active||lost?'Lettre refusée':'Mot exact trouvé !'},recompensesVainqueurs:lost?[]:victors,recompensesCredites315:lost?[]:victors,participationCreditee315:players.filter(id=>lost||!victors.includes(id)),recompensesRevelationTraitees:!active&&!lost,recompensesParticipationTraitees:!active};
    })(),true):await dailyResultPayload315(guild,{game,hour,scores:game==='motus'?Object.fromEntries(ids.map((id,i)=>[id,variant==='empty'?0:variant==='solo'?3:variant==='tie'?(i<3?1:0):i===0?2:i===1?1:0])):scores,winners:game==='motus'&&variant==='tie'?ids.slice(0,3):winners,participants:ids,rewarded:winners,participation:ids.filter(id=>!winners.includes(id)),credits,unit:game==='motus'?'VICT.':'PTS'});
    if(game==='pendu'){
        const active=variant==='active'||variant==='danger';
        const pendu=require('./pendu.js');
        payload.content=pendu.penduLaunchContent315(2);
        publicRows=pendu.buildPenduRow({termine:!active,expireAt:Date.now()+2400000,erreursCollectives:variant==='danger'?5:4,votesPacte:[]});
    }else if(!publicRows.length&&!['correct'].includes(variant))publicRows=[game==='motus'?buildMotusActionRow():buildRebusActionRow()];
    // Les boutons publics sont reproduits mais inactifs dans la galerie : aucun effet sur la vraie partie.
    publicRows=publicRows.map(row=>new ActionRowBuilder().addComponents(row.components.map(c=>ButtonBuilder.from(c).setDisabled(true))));
    payload.content=payload.content||'';
    const menu=new StringSelectMenuBuilder().setCustomId('dailygames:canvasgame:'+uid+':'+variant).setPlaceholder('Mini-jeu').addOptions(DAILY_GAMES_QOL.map(([k,label])=>({label:label.replace(/^\S+ /,''),value:k,default:k===key})));
    const variants=new StringSelectMenuBuilder().setCustomId('dailygames:canvasvariant:'+uid+':'+key).setPlaceholder('Variante').addOptions([{label:'Podium complet',value:'podium'},{label:'Victoire solo',value:'solo'},{label:'Égalité',value:'tie'},{label:game==='pendu'?'Défaite collective':'Aucun gagnant',value:'empty'},{label:'Manche en cours',value:'active'},...(game==='pendu'?[{label:'Dernière vie',value:'danger'}]:game==='motus'?[{label:'Exemple de proposition',value:'guess'}]:[{label:'Bonne réponse',value:'correct'}]),{label:'Temps écoulé',value:'expired'}].map(o=>({...o,default:o.value===variant})));
    return {...payload,components:[...publicRows,new ActionRowBuilder().addComponents(menu),new ActionRowBuilder().addComponents(variants),new ActionRowBuilder().addComponents(qolCloseButton('dailygames:close:'+uid))]};
}

async function dailyGameHub(uid,guild,mode='home',ownerName=''){
    if(!DAILY_GAME_MODES315.has(mode))mode='home';
    const motus=minijeuxBridge.getMotusData(),pendu=minijeuxBridge.getPenduData(),rebus=rebusSession;
    const m=minijeuxBridge.getMotusStats()||{},r=minijeuxBridge.getRebusStats()||{},p=minijeuxBridge.getPenduStats()||{};
    const owner=guild?.members?.cache.get(uid);
    const name=cleanDailyGameName315(canvasDisplayName(owner||{id:uid,displayName:ownerName},ownerName||'Membre',guild))||cleanDailyGameName315(owner?.user?.username)||'Membre';
    const rawPrefs=minijeuxBridge.getDailyGamePrefs()[uid],prefs=Array.isArray(rawPrefs)?rawPrefs:[];
    const button=(action,label,emoji,style=ButtonStyle.Secondary)=>new ButtonBuilder().setCustomId('dailygames:'+action+':'+uid).setLabel(label).setEmoji(emoji).setStyle(style);
    const ranking=mode==='ranking'||mode==='global',weekly=mode==='ranking';
    const weekKey=dailyGameRankingWeek315();
    const ranks=ranking?dailyGameRanking315(m,r,p,weekly,weekKey):[];
    const shown=ranks.slice(0,weekly?7:10);
    const myRank=ranks.findIndex(row=>row.uid===uid);
    const title={home:'MINI-JEUX DE REGAÏA',stats:'MES STATISTIQUES',notifications:'MES NOTIFICATIONS',ranking:'CLASSEMENT HEBDOMADAIRE',global:'CLASSEMENT GLOBAL'}[mode];
    const subtitle=(weekly?weekKey+'  •  ':'')+name;
    const page=new EmbedBuilder().setColor(0xD4AF37);
    // Navigation permanente : mêmes deux rangées sur toutes les pages.
    const tabStyle=active=>active?ButtonStyle.Primary:ButtonStyle.Secondary;
    let fallback='';
    const components=[
        new ActionRowBuilder().addComponents(
            button('home','Accueil','🏠',tabStyle(mode==='home')),
            button('stats','Stats','📊',tabStyle(mode==='stats')),
            button('ranking','Classement','🏆',tabStyle(ranking))
        ),
        new ActionRowBuilder().addComponents(
            button('notifications','Notifications','🔔',tabStyle(mode==='notifications')),
            qolCloseButton('dailygames:close:'+uid)
        )
    ];
    // Seules les commandes propres à la page occupent une rangée supplémentaire.
    if(mode==='notifications'){
        components.push(new ActionRowBuilder().addComponents(...DAILY_GAMES_QOL.map(([key,label])=>button('toggle-'+key,label.replace(/^\S+ /,''),prefs.includes(key)?'✅':'🔕',prefs.includes(key)?ButtonStyle.Success:ButtonStyle.Secondary))));
    }else if(ranking){
        components.push(new ActionRowBuilder().addComponents(
            button('ranking-weekly','Hebdomadaire','🏆',tabStyle(weekly)).setDisabled(weekly),
            button('global','Global','👑',tabStyle(!weekly)).setDisabled(!weekly)
        ));
    }
    const W=1100,H=ranking?Math.max(460,282+shown.length*60):mode==='stats'?650:640;
    let canvas;
    try{
        const art=dailyGameCanvasStyle315(W,H,title,subtitle);
        canvas=art.canvas;
        const {round,txt,gold,white,muted}=art;
        if(mode==='home'||mode==='notifications'){
            DAILY_GAMES_QOL.forEach(([key,label,time],i)=>{
                const enabled=prefs.includes(key),dim=mode==='notifications'&&!enabled;
                const color=dim?'#777783':DAILY_GAME_COLORS315[i],y=157+i*101;
                const rowMuted=dim?'#858591':muted;
                round(46,y,W-92,88,25,dim?'#1B1B26':'rgba(17,21,45,.90)',color,1.7);
                round(62,y+16,118,56,17,dim?'#15151E':'rgba(7,10,25,.75)',color,1);
                txt(time,121,y+44,24,color,104);
                txt(label.replace(/^\S+ /,''),205,y+26,25,dim?'#A5A5AF':white,540,'left');
                if(mode==='home'){
                    const [status,detail,isActive]=dailyGameStatus315(key,uid,motus,pendu,rebus);
                    txt(detail,205,y+61,17,muted,580,'left');
                    txt(status,875,y+43,19,isActive?'#56D99B':muted,235);
                    // Cloche vectorielle : indépendante de la police LemonMilk.
                    const ctx=canvas.getContext('2d');
                    ctx.save();ctx.translate(1023,y+44);
                    ctx.strokeStyle=enabled?'#56D99B':'#858591';ctx.lineWidth=2.5;ctx.lineCap='round';ctx.lineJoin='round';
                    ctx.beginPath();ctx.moveTo(-13,8);ctx.quadraticCurveTo(-9,4,-9,-5);ctx.bezierCurveTo(-9,-17,9,-17,9,-5);ctx.quadraticCurveTo(9,4,13,8);ctx.closePath();ctx.stroke();
                    ctx.beginPath();ctx.moveTo(-4,12);ctx.quadraticCurveTo(0,18,4,12);ctx.stroke();
                    if(!enabled){ctx.beginPath();ctx.moveTo(-16,-17);ctx.lineTo(16,16);ctx.stroke();}
                    ctx.restore();
                    fallback+=label+' • '+time+' — '+status+' / '+detail+'\n';
                }else{
                    const ink=enabled?'#56D99B':'#858591';
                    txt('Mention dans le salon au lancement',205,y+61,17,rowMuted,580,'left');
                    round(796,y+17,238,54,23,enabled?'#183D33':'#27272F',ink,1.5);
                    txt(enabled?'ACTIVÉES':'DÉSACTIVÉES',915,y+44,19,ink,214);
                    fallback+=label+' • '+time+' — '+(enabled?'Activées':'Désactivées')+'\n';
                }
            });
            txt(mode==='home'?'RÉCOMPENSES REGADEX RÉSERVÉES AUX COLLECTIONNEUR.EUSES':'CHOISIS TES SESSIONS • AUCUNE MENTION SANS ACTIVATION',W/2,590,17,gold,W-100);
        }else if(mode==='stats'){
            const data=[['MOTUS',m[uid]||{},DAILY_GAME_COLORS315[0]],['RÉBUS',r[uid]||{},DAILY_GAME_COLORS315[1]],['PENDU',p[uid]||{},DAILY_GAME_COLORS315[3]]];
            const total=dailyGameNumber315(m[uid]?.victoires)*3+dailyGameNumber315(r[uid]?.points)+dailyGameNumber315(p[uid]?.points);
            data.forEach(([label,stat,color],i)=>{
                const x=46+i*341,w=326;
                round(x,157,w,304,25,'rgba(17,21,45,.90)',color,1.7);
                txt(label,x+w/2,193,25,color,w-24);
                round(x+22,221,w-44,1,1,'rgba(195,186,215,.3)');
                txt(dailyGameFormat315(stat.victoires),x+w/2,259,42,gold,w-24);txt('VICTOIRES',x+w/2,296,15,muted,w-24);
                txt(dailyGameFormat315(stat.parties),x+w/2,332,31,white,w-24);txt(i===1?'SESSIONS JOUÉES':'PARTIES JOUÉES',x+w/2,362,14,muted,w-24);
                const val=i===0?dailyGameNumber315(stat.victoires)*3:dailyGameNumber315(stat.points);
                txt(dailyGameFormat315(val),x+w/2,403,28,color,w-24);txt('POINTS DE CLASSEMENT',x+w/2,434,13,muted,w-24);
                fallback+=label+' — '+dailyGameFormat315(stat.victoires)+' victoires • '+dailyGameFormat315(stat.parties)+' parties • '+dailyGameFormat315(val)+' points\n';
            });
            round(46,484,W-92,102,25,'rgba(17,21,45,.94)',gold,2);
            txt('SCORE GLOBAL COMBINÉ',310,535,25,white,450);
            txt(dailyGameFormat315(total)+' PTS',820,535,43,gold,380);
            txt('3 PTS / VICTOIRE MOTUS • POINTS DE CLASSEMENT RÉBUS ET PENDU',W/2,610,15,muted,W-100);
            fallback+='Score global : '+dailyGameFormat315(total)+' points';
        }else{
            const labels=await Promise.all(shown.map(async row=>{
                const member=guild?.members?.cache.get(row.uid)||(guild?await guild.members.fetch(row.uid).catch(()=>null):null);
                return cleanDailyGameName315(canvasDisplayName(member||{id:row.uid},row.uid===uid?name:'Membre '+row.uid.slice(-6),guild))||cleanDailyGameName315(member?.user?.username)||(row.uid===uid?name:'Membre '+row.uid.slice(-6));
            }));
            txt('RANG',94,164,15,muted,85);txt('MEMBRE',188,164,15,muted,300,'left');
            txt('MOTUS',610,164,15,DAILY_GAME_COLORS315[0],110);txt('RÉBUS',737,164,15,DAILY_GAME_COLORS315[1],110);
            txt('PENDU',854,164,15,DAILY_GAME_COLORS315[3],110);txt('TOTAL',994,164,15,gold,110);
            shown.forEach((entry,i)=>{
                const y=188+i*60,accent=[gold,'#CDD4E3','#D9A079'][i]||'#7B7496';
                round(46,y,W-92,52,19,entry.uid===uid?'#29354B':'#16172F',entry.uid===uid?'#85B8FF':accent,1.4);
                txt('#'+(i+1),94,y+26,22,accent,85);txt(labels[i],150,y+26,20,white,370,'left');
                txt(dailyGameFormat315(entry.motus),610,y+26,20,white,106);
                txt(dailyGameFormat315(entry.rebus),737,y+26,20,white,106);
                txt(dailyGameFormat315(entry.pendu),854,y+26,20,white,106);
                txt(dailyGameFormat315(entry.total),994,y+26,25,gold,112);
                fallback+='#'+(i+1)+' <@'+entry.uid+'> — '+dailyGameFormat315(entry.total)+' pts\n';
            });
            if(!shown.length){txt('AUCUN POINT ENREGISTRÉ',W/2,265,24,muted,W-100);fallback='Aucun point enregistré.';}
            const personal=myRank<0?'TU N’ES PAS ENCORE CLASSÉ.E':'TA POSITION : #'+(myRank+1)+' • '+dailyGameFormat315(ranks[myRank].total)+' PTS';
            round(46,H-79,W-92,44,19,'#17192F',gold,1.3);
            txt(personal,W/2,H-57,19,gold,W-120);fallback+='\n'+personal;
        }
        const file=new AttachmentBuilder(canvas.toBuffer('image/png'),{name:'jeux-'+mode+'.png'});
        page.setImage('attachment://'+file.name);
        return {embeds:[page],components,files:[file],allowedMentions:{parse:[]}};
    }catch(error){
        console.warn('[JEUX] Canvas indisponible :',error?.message||error);
        page.setTitle(title).setDescription(fallback||'Affichage temporairement indisponible. Actualise le menu.');
        return {embeds:[page],components,files:[],allowedMentions:{parse:[]}};
    }finally{if(canvas)canvas.width=canvas.height=0;}
}
// Les préférences existantes deviennent des mentions publiques, jamais des MP.
function dailyGameLaunchPing(guild,key,channel,enabled=true){
    const game=DAILY_GAMES_QOL.find(g=>g[0]===key);
    const ids=enabled&&guild&&game?Object.entries(minijeuxBridge.getDailyGamePrefs()||{}).filter(([uid,prefs])=>{
        if(!/^\d{17,20}$/.test(uid)||!Array.isArray(prefs)||!prefs.includes(key))return false;
        const member=guild.members.cache.get(uid);
        // Les membres non en cache ne sont pas exclus arbitrairement.
        if(member?.user?.bot)return false;
        if(member&&channel?.permissionsFor(member)?.has('ViewChannel')===false)return false;
        return true;
    }).map(([uid])=>uid):[];
    const first=ids.slice(0,60);
    return {
        label:game?.[1]||'Mini-jeu',
        prefix:first.length?'🔔 '+first.map(uid=>'<@'+uid+'>').join(' ')+'\n':'',
        allowedMentions:{parse:[],users:first,repliedUser:false},
        remaining:ids.slice(60)
    };
}
async function sendDailyGameNotificationOverflow(channel,plan){
    for(let i=0;i<plan.remaining.length;i+=60){
        const users=plan.remaining.slice(i,i+60);
        await channel.send({
            content:'🔔 **'+plan.label+' commence !**\n'+users.map(uid=>'<@'+uid+'>').join(' '),
            allowedMentions:{parse:[],users,repliedUser:false}
        }).catch(error=>console.warn('[JEUX] Mentions de lancement :',error?.message||error));
    }
}
async function handleDailyGameHub(interaction){
    const [,action,uid,extra]=interaction.customId.split(':');
    if(action==='canvasgame'||action==='canvasvariant'){
        if(interaction.user.id!==EPSYS_ID||uid!==EPSYS_ID||!interaction.isStringSelectMenu())return interaction.reply({content:'Accès réservé à Epsys.',flags:64}),true;
        const key=action==='canvasgame'?interaction.values[0]:extra,variant=action==='canvasvariant'?interaction.values[0]:extra;
        if(!DAILY_GAMES_QOL.some(([k])=>k===key)||!['podium','solo','tie','empty','active','danger','expired','guess','correct'].includes(variant)){await interaction.reply({content:'Ce choix a expiré. Relance !jeucanvas.',flags:64});return true;}
        await interaction.deferUpdate();
        await interaction.editReply({attachments:[],...await dailyCanvasPreview315(interaction.guild,uid,key,variant)});return true;
    }
    if(action==='open-notifications'){
        await interaction.deferReply({flags:64});
        const payload=await dailyGameHub(interaction.user.id,interaction.guild,'notifications',interaction.member?.displayName||interaction.user.username);
        await interaction.editReply(payload);return true;
    }
    if(uid!==interaction.user.id){await interaction.reply({content:'Ce menu ne t’appartient pas.',flags:64});return true;}
    if(action==='close')return closePersonalMenu(interaction);
    let mode=action==='ranking-weekly'?'ranking':action.startsWith('refresh-')?action.slice(8):action==='refresh'?'home':action;
    await interaction.deferUpdate();
    if(action.startsWith('toggle-')){
        const key=action.slice(7);if(!DAILY_GAMES_QOL.some(g=>g[0]===key))return true;
        const all=minijeuxBridge.getDailyGamePrefs(),prefs=new Set(all[uid]||[]);
        if(prefs.has(key))prefs.delete(key);else prefs.add(key);
        all[uid]=[...prefs];minijeuxBridge.demanderSauvegarde();mode='notifications';
    }
    const payload=await dailyGameHub(uid,interaction.guild,mode,interaction.member?.displayName||interaction.user.username);
    await interaction.editReply({...payload,attachments:[]});return true;
}

async function handleMotusMessage(message, response, client, helpers) {
    const motusData = minijeuxBridge.getMotusData();
    const motusStats = minijeuxBridge.getMotusStats();
    const rawContent = message.content.trim();
    const args = rawContent.split(/\s+/);
    const cmd = args[0]?.toLowerCase();

    if(cmd==='!jeucanvas'){if(message.author.id===EPSYS_ID)await sendPersonalMenu(message,'dailygames',await dailyCanvasPreview315(message.guild,message.author.id));return true;}
    if(cmd==='!jeux'){await sendPersonalMenu(message,'dailygames',await dailyGameHub(message.author.id,message.guild,'home',message.member?.displayName||message.author.username));return true;}
    if (cmd === '!motussolve') {
        if (message.author.id !== EPSYS_ID) return true;
        const test = args[1]?.toLowerCase() === 'test';
        const session = test ? motusTestSessions.get(message.channel.id) : motusData;
        const active = session?.mot && !session.termine && Number.isFinite(session.expireAt) && Date.now() < session.expireAt;
        const description = active
            ? '🔤 **Réponse :** ' + session.mot + '\n' +
              (test ? '🧪 Partie de test' : '🎯 **Manche :** ' + (session.manche || 1) + '/' + (session.totalManches || 2)) +
              '\n⏳ **Fin :** <t:' + Math.floor(session.expireAt / 1000) + ':R>'
            : 'Aucune manche de Motus ' + (test ? 'test dans ce salon' : 'officielle') + ' n’est actuellement active.';
        return envoyerSolutionPrivee(message, '🔐 Solution du Motus', description, 0x2ecc71);
    }

    // Commande Epsys pour décider manuellement du mot de la prochaine session
    if (cmd === '!motus' && (args[1]?.toLowerCase() === 'set' || args[1]?.toLowerCase() === 'force')) {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        const motChoisi = args[2]?.toUpperCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^A-Z]/g, "");

        if (!motChoisi || motChoisi.length < 3) {
            await message.reply("Usage : `!motus set [mot]` (ex : `!motus set crocodile`). Minimum 3 lettres.");
            return true;
        }

        motusData.prochainMotForce = motChoisi;
        minijeuxBridge.demanderSauvegarde();

        let diffStr = "moyen";
        if (motChoisi.length <= 4) diffStr = "facile";
        else if (motChoisi.length >= 7) diffStr = "difficile";

        await message.reply(`✅ Le mot de la prochaine session de Motus sera **${motChoisi}** (${motChoisi.length} lettres - difficulté **${diffStr}**) ! L'embed classique sera utilisé.`);
        return true;
    }

    // Commande Panneau de Gestion des Scores (Epsys-only)
    if (cmd === '!jeupts' || cmd === '!points') {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        let cible = message.mentions.members.first();
        if (!cible) {
            const query = rawContent.split(/\s+/).slice(1).join(" ");
            if (query && helpers?.findMemberByName) cible = helpers.findMemberByName(message.guild, query).found;
        }
        const targetId = cible ? cible.id : message.author.id;

        const embed = buildJeuPtsEmbed(message.guild, targetId, 'motus_victoires');
        const rows = buildJeuPtsComponents(targetId, 'motus_victoires');
        await message.reply({ embeds: [embed], components: rows });
        return true;
    }

    // Commande de test Motus (Epsys-only)
    if (cmd === '!motustest') {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande de test est réservée à Epsys.");
            return true;
        }

        const args = rawContent.split(/\s+/);
        const longueur = args[1] === '7' ? 7 : 6;
        const mot = getMotDuJour(Date.now() + Math.floor(Math.random() * 10000), longueur);
        const expireAt = Date.now() + 60 * 60 * 1000;

        motusTestSessions.set(message.channel.id, {
            id: message.id,
            mot,
            longueur,
            expireAt,
            termine: false,
            tentatives: {}
        });

        const embed = buildMotusEmbed(mot, getMotusDateKey(), longueur, 1, 3);
        const rowStop = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`stop_test_motus_${message.channel.id}`)
                .setLabel('🛑 Stopper le mini-jeu')
                .setStyle(ButtonStyle.Danger)
        );

        await message.reply({
            content: motusLaunchContent315(longueur===7?19:10,longueur,3),
            embeds: [embed],
            components: [rowStop]
        });
        return true;
    }

    // Gestion des réponses dans un salon de test Motus
    if (motusTestSessions.has(message.channel.id) && !message.content.startsWith('!')) {
        const sessionTest = motusTestSessions.get(message.channel.id);
        if (sessionTest && !sessionTest.termine && Date.now() < sessionTest.expireAt) {
            const motsMessage = message.content.trim().split(/\s+/);
            if (motsMessage.length !== 1) return false;

            const rawGuess = message.content.trim().toUpperCase()
                .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
                .replace(/[^A-Z]/g, "");

            const premiereLettre = (sessionTest.mot || '').charAt(0).toUpperCase();
            if (rawGuess.length === sessionTest.longueur && rawGuess.startsWith(premiereLettre)) {
                if (!sessionTest.tentatives[message.author.id]) sessionTest.tentatives[message.author.id] = [];
                const userTries = sessionTest.tentatives[message.author.id];
                if (userTries.length >= 3) {
                    await message.reply("❌ Tu as déjà utilisé tes 3 essais pour cette session test !");
                    return true;
                }

                userTries.push(rawGuess);
                const essaiNum = userTries.length;
                const success = rawGuess === sessionTest.mot;
                if (success) sessionTest.termine = true;
                const content = buildMotusGuessContent(sessionTest, rawGuess, essaiNum);
                await message.reply({
                    content,
                    components: [buildMotusOriginalRow(sessionTest, true)],
                    allowedMentions: { repliedUser: false }
                });
                if(success)await message.channel.send({...await dailyResultPayload315(message.guild,{game:'motus',hour:sessionTest.longueur===7?19:10,round:1,total:3,scores:{[message.author.id]:1},winners:[message.author.id],participants:Object.keys(sessionTest.tentatives),rewarded:[message.author.id],participation:Object.keys(sessionTest.tentatives).filter(id=>id!==message.author.id),solution:sessionTest.mot,unit:'VICT.'}),components:[buildMotusActionRow()]});
                return true;
            }
        }
    }

    // Les propositions Motus sont réservées au salon Motus.
    // Le salon Rébus possède son propre traitement des réponses.
    const estSalonMotus = message.channel.id === MOTUS_CHANNEL_ID;

    if (estSalonMotus && !message.content.startsWith('!')) {
        const now = Date.now();
        
        // Si aucune partie n'est chargée ou expirée
        if (!motusData.mot) return false;
        if (motusData.termine) return false;
        if (motusData.expireAt && now >= motusData.expireAt) {
            await verifierSuiteMotus315(message.guild);
            return false;
        }

        // Ignore les phrases ou messages à plusieurs mots
        const motsMessage = message.content.trim().split(/\s+/);
        if (motsMessage.length !== 1) return false;

        const rawGuess = message.content.trim().toUpperCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^A-Z]/g, "");

        const longueurAttendue = motusData.longueur || (motusData.mot ? motusData.mot.length : 6);
        const premiereLettre = (motusData.mot || '').charAt(0).toUpperCase();

        // N'accepte le mot QUE s'il commence par la première lettre officielle du Motus
        if (rawGuess.length === longueurAttendue && rawGuess.startsWith(premiereLettre)) {
            const motDuJour = motusData.mot;
            if (!motusData.tentatives[message.author.id]) {
                motusData.tentatives[message.author.id] = [];
            }

            const userTries = motusData.tentatives[message.author.id];
            if (userTries.length >= 3) {
                await message.reply(`❌ <@${message.author.id}>, tu as déjà utilisé tes **3 essais** pour cette session ! Laisse les autres membres tenter leur chance.`);
                return true;
            }

            userTries.push(rawGuess);
            const essaiNum = userTries.length;
            minijeuxBridge.trackBattlePassProgress?.(message.author.id, 'minijeu_essai', 1);

            if (!motusStats[message.author.id]) motusStats[message.author.id] = { victoires: 0, parties: 0 };
            if (essaiNum === 1) motusStats[message.author.id].parties++;

            const guessContent = buildMotusGuessContent(motusData, rawGuess, essaiNum);
            const rowOriginal = buildMotusOriginalRow(motusData);

            const { MessageFlags } = require('discord.js');
            if (rawGuess === motDuJour) {
                // Réserver la victoire avant toute attente Discord : deux réponses
                // simultanées ne peuvent plus clôturer la même manche.
                if (motusData.termine) return true;
                motusData.termine = true;
                motusData.vainqueurId = message.author.id;
                minijeuxBridge.demanderSauvegarde();
                const weekKey = getMinijeuxWeekKey();
                motusStats[message.author.id].victoires++;
                if (!motusStats[message.author.id].hebdo) motusStats[message.author.id].hebdo = {};
                motusStats[message.author.id].hebdo[weekKey] = (motusStats[message.author.id].hebdo[weekKey] || 0) + 1;
                minijeuxBridge.trackBattlePassProgress?.(message.author.id, 'motus_win', 1);
                minijeuxBridge.trackBattlePassProgress?.(message.author.id, 'minijeu_win', 1);

                await message.reply({
                    content: guessContent,
                    components: [rowOriginal],
                    flags: [MessageFlags.SuppressNotifications],
                    allowedMentions: { repliedUser: false }
                }).catch(error=>console.warn('[MOTUS] Réponse de victoire :',error?.message||error));

                const mancheActuelle = motusData.manche || 1;
                const totalManches = motusData.totalManches || 2;

                const rowStats = buildMotusActionRow();

                if (mancheActuelle < totalManches) {
                    // Préparation de la manche suivante dans 15 secondes
                    const prochaineManche = mancheActuelle + 1;
                    motusData.termine = true;
                    motusData.vainqueurId = message.author.id;
                    motusData.nextRoundAt = 0;
                    motusData.enAttenteManche2 = true;
                    minijeuxBridge.demanderSauvegarde();

                    const rewardKeyM1 = `motus:${motusData.dateKey}:${motusData.heureSession}:${mancheActuelle}`;
                    const tcgRewardM1 = await minijeuxBridge.grantTcgPoints?.(
                        [message.author.id],
                        10,
                        rewardKeyM1,
                        3
                    ) || [];
                    const participationM1 = await rewardMotusParticipation(motusData,message.author.id,rewardKeyM1);
                    enregistrerBilanMotus315(motusData,message.author.id,tcgRewardM1,participationM1);
                    const soldeTcgM1 = tcgRewardM1.balances?.[message.author.id];

                    const ligneTcgM1 = tcgRewardM1.includes(message.author.id)
                        ? `\n🃏 **Bonus RegaDex :** **+10 points RegaDex et 3 gemmes** pour <@${message.author.id}> !` +
                          (Number.isFinite(soldeTcgM1) ? ` *(Solde : ${soldeTcgM1})*` : '')
                        : '';

                    const embedManche1 = new EmbedBuilder()
                        .setColor(0x2ecc71)
                        .setTitle(`🎉 MANCHE ${mancheActuelle}/${totalManches} REMPORTÉE !`)
                        .setDescription(
                            `Félicitations à <@${message.author.id}> qui trouve le mot en **${essaiNum} essai${essaiNum > 1 ? 's' : ''}** !\n\n` +
                            `🔤 **Le mot était :** \`${motDuJour}\`\n` +
                            ligneTcgM1.trimEnd() + formatMotusParticipation(participationM1) + `\n\n` +
                            `⏳ **La manche ${prochaineManche} commence dans 15 secondes !** Vos 3 essais seront réinitialisés pour le prochain mot !`
                        )
                        .setFooter({ text: `Manche ${prochaineManche} dans 15 secondes chrono ! • !jeux pour les horaires, stats et notifications` });

                    try {
                        await message.channel.send({...await dailyResultPayload315(message.guild,motusResultOptions315(motusData,true)),components:[rowStats]});
                    } finally {
                        motusData.nextRoundAt = Date.now()+15000;
                        minijeuxBridge.demanderSauvegarde();
                        programmerSuiteMotus315(message.guild,motusData);
                    }
                    return true;
                }

                // Fin définitive de la session après la dernière manche
                motusData.termine = true;
                motusData.vainqueurId = message.author.id;
                minijeuxBridge.demanderSauvegarde();

                const rewardKeyM2 = `motus:${motusData.dateKey}:${motusData.heureSession}:${motusData.manche || 1}`;
                const tcgRewardM2 = await minijeuxBridge.grantTcgPoints?.(
                    [message.author.id],
                    10,
                    rewardKeyM2,
                    3
                ) || [];
                const participationM2 = await rewardMotusParticipation(motusData,message.author.id,rewardKeyM2);
                enregistrerBilanMotus315(motusData,message.author.id,tcgRewardM2,participationM2);
                const soldeTcgM2 = tcgRewardM2.balances?.[message.author.id];

                const ligneTcgM2 = tcgRewardM2.includes(message.author.id)
                    ? `\n🃏 **Bonus RegaDex :** **+10 points RegaDex et 3 gemmes** pour <@${message.author.id}> !` +
                      (Number.isFinite(soldeTcgM2) ? ` *(Solde : ${soldeTcgM2})*` : '')
                    : '';

                const prochainRdv = motusData.heureSession === 10 
                    ? 'Rendez-vous ce soir à 19h00 pour le Motus difficile (7 lettres) !' 
                    : 'Rendez-vous demain à 10h00 pour le prochain Motus !';

                const embedVictoire = new EmbedBuilder()
                    .setColor(0x2ecc71)
                    .setTitle('🏆 MOTUS TERMINÉ ! VICTOIRE DE LA SESSION !')
                    .setDescription(
                        `Félicitations à <@${message.author.id}> qui a trouvé le mot de la manche ${mancheActuelle} en **${essaiNum} essai${essaiNum > 1 ? 's' : ''}** !\n\n` +
                        `🔤 **Le mot était :** \`${motDuJour}\` (${longueurAttendue} lettres)\n` +
                        `🏆 **Total de victoires de ${message.member?.displayName ?? message.author.username} :** **${motusStats[message.author.id].victoires}**` +
                        ligneTcgM2 + formatMotusParticipation(participationM2) + texteBilanMotus315(motusData)
                    )
                    .setFooter({ text: prochainRdv+' • !jeux pour les horaires, stats et notifications' });

                await minijeuxBridge.saveNow();
                await message.channel.send({...await dailyResultPayload315(message.guild,motusResultOptions315(motusData)),components:[rowStats]});
                return true;
            } else {
                minijeuxBridge.demanderSauvegarde();
                await message.reply({
                    content: guessContent,
                    components: [rowOriginal],
                    flags: [MessageFlags.SuppressNotifications],
                    allowedMentions: { repliedUser: false }
                });
                return true;
            }
        }
    }

    // Commande de redémarrage d'urgence / forçage Motus (Epsys-only) : !motusforce ou !motus restart
    if (cmd === '!motusforce' || (cmd === '!motus' && (rawContent.split(/\s+/)[1]?.toLowerCase() === 'restart' || rawContent.split(/\s+/)[1]?.toLowerCase() === 'relancer'))) {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        const nowParis = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
        const heureActuelle = nowParis.getHours();
        const heureSession = (heureActuelle >= 19) ? 19 : 10;

        // Annulation et fermeture de l'ancienne session
        motusData.termine = true;
        minijeuxBridge.demanderSauvegarde();

        await message.reply(`♻️ **Session Motus précédente fermée !** Lancement immédiat d'une toute nouvelle session (${heureSession === 19 ? '7 lettres' : '6 lettres'})...`);
        if (message.guild) {
            await envoyerMotusQuotidien(message.guild, heureSession, true);
        }
        return true;
    }

    if (cmd === '!motus' || response?.needsMotus) {
        const { jourStr, heures, minutes, sessionNom, timestamp } = tempsAvantProchainMotus();
        const now = Date.now();
        const enCours = motusData.mot && !motusData.termine && motusData.expireAt && now < motusData.expireAt;

        if (enCours && message.channel.id === MOTUS_CHANNEL_ID) {
            if (motusData.messageId) {
                const ancienMsg = await message.channel.messages.fetch(motusData.messageId).catch(() => null);
                if (ancienMsg) await disableMinijeuxButtonsOnMessage(ancienMsg);
            }

            await message.delete().catch(() => {});

            const embedOriginal = buildMotusEmbed(
                motusData.mot,
                getMotusDateKey(),
                motusData.longueur || 6,
                motusData.manche || 1,
                motusData.totalManches || 2
            );
            const sent = await message.channel.send({
                content: '🟩 **Partie de Motus en cours (remise en bas du salon) :**',
                embeds: [embedOriginal],
                components: [buildMotusActionRow()]
            });
            motusData.messageId = sent.id;
            minijeuxBridge.demanderSauvegarde();
            return true;
        }

        let desc = `Le prochain Motus aura lieu **${jourStr} à ${sessionNom}** (dans **${heures}h ${minutes}min**, <t:${timestamp}:R>) !\n\n` +
                   `📍 **Salon officiel :** <#${MOTUS_CHANNEL_ID}>\n` +
                   `-# *Sessions tous les jours : 10h00 (6 lettres) et 19h00 (7 lettres - Difficile).*`;

        if (enCours) {
            const expireTimestamp = Math.floor(motusData.expireAt / 1000);
            const titreType = motusData.longueur === 7 ? '🟥 Motus du soir (7 lettres - Difficile)' : '🟩 Motus du matin (6 lettres)';
            desc = `🎮 **${titreType} est EN COURS !**\n\n` +
                   `📍 **Joue directement dans :** <#${MOTUS_CHANNEL_ID}>\n` +
                   `Tu as **3 essais individuels** pour deviner le mot.\n` +
                   `⏳ **Fin de la session :** <t:${expireTimestamp}:R> (fermeture à <t:${expireTimestamp}:t>) !\n\n` +
                   `Prochaine session : **${jourStr} à ${sessionNom}** (<t:${timestamp}:R>).`;
        }

        const embed = new EmbedBuilder()
            .setColor(enCours && motusData.longueur === 7 ? 0xe74c3c : 0x00b0f4)
            .setTitle(enCours ? '🟩 MOTUS EN COURS !' : '🟩 Motus Quotidien de Regaïa')
            .setDescription(desc);

        await message.reply({ embeds: [embed], components: [buildMotusActionRow()] });
        return true;
    }

    if (cmd === '!motustop') {
        await message.reply({ embeds: [buildMotusTopEmbed(message.guild)] });
        return true;
    }

    if (response?.needsMotusStats) {
        let cible = message.mentions.members.first();
        if (!cible) {
            const query = message.content.trim().split(/\s+/).slice(1).join(" ");
            if (query && helpers?.findMemberByName) cible = helpers.findMemberByName(message.guild, query).found;
        }
        if (!cible) cible = message.member;

        const embed = buildMotusStatsEmbed(cible, message.author);
        await message.reply({ embeds: [embed] });
        return true;
    }

    return false;
}

    async function handleMotusButton(interaction) {
    // Interceptions du panneau interactif !jeupts (Epsys-only)
    if (interaction.customId && interaction.customId.startsWith('jeupts')) {
        return await handleJeuPtsInteraction(interaction);
    }

    if(interaction.customId?.startsWith('dailygames:')&&(interaction.isButton()||interaction.isStringSelectMenu()))return handleDailyGameHub(interaction);

    if (!interaction.isButton()) return false;
    const motusHomeMatch = interaction.customId.match(/^minijeux:(home|close):motus:(\d{17,20})$/);
    if (motusHomeMatch) {
        const [, action, ownerId] = motusHomeMatch;
        if (interaction.user.id !== ownerId) {
            await interaction.reply({ content: buildMiniJeuxOwnerMismatchMessage(interaction, ownerId), flags: 64 });
            return true;
        }
        if (action === 'home') {
            await interaction.update({
                embeds: [buildMiniJeuxHomeEmbed('motus')],
                components: [buildMiniJeuxHomeRow('motus', ownerId)]
            });
        } else {
            await closePersonalMenu(interaction);
        }
        return true;
    }

    if (interaction.customId.startsWith('stop_test_motus_')) {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: "Seule Epsys peut arrêter ce test.", flags: 64 });
            return true;
        }
        const chId = interaction.customId.replace('stop_test_motus_', '');
        const session = motusTestSessions.get(chId);
        const motSecret = session ? session.mot : 'inconnu';
        motusTestSessions.delete(chId);
        await interaction.update({ components: [] });
        await interaction.channel.send(`🛑 **Test Motus arrêté !** Le mot était : **${motSecret}**.`);
        return true;
    }

    if (interaction.customId.startsWith('motus_show_test_original_')) {
        const session = motusTestSessions.get(interaction.channelId);
        if (!session || session.id !== interaction.customId.slice('motus_show_test_original_'.length) || Date.now() >= session.expireAt) {
            await interaction.reply({ content: 'Cet énoncé de test a expiré.', flags: 64 });
            return true;
        }
        await interaction.reply({ embeds: [buildMotusEmbed(session.mot, getMotusDateKey(), session.longueur, 1, 1)], flags: 64 });
        return true;
    }

    if (interaction.customId.startsWith('motus_show_original_')) {
        const motusData = minijeuxBridge.getMotusData();
        const dateKey = getMotusDateKey();
        const longueur = motusData.longueur || 6;
        const mot = motusData.mot || getMotDuJour(dateKey, longueur);
        const embed = buildMotusEmbed(mot, dateKey, longueur, motusData.manche || 1, motusData.totalManches || 2);
        embed.addFields({name:'🎯 Tes essais restants',value:String(Math.max(0,3-(motusData.tentatives?.[interaction.user.id]?.length||0)))+'/3'});
        await interaction.reply({ embeds: [embed], components:[qolCloseRow('minijeux:close:motus:'+interaction.user.id)], flags: 64 });
        return true;
    }

    if (interaction.customId === 'motus_view_stats' || interaction.customId.startsWith('motus_view_stats_')) {
        const member = interaction.member;
        const embed = buildMotusStatsEmbed(member, interaction.user);
        await interaction.reply({ embeds: [embed], components: [buildMiniJeuxNavigationRow('motus', interaction.user.id)], flags: 64 });
        return true;
    }

    if (interaction.customId === 'motus_view_guide' || interaction.customId.startsWith('motus_view_guide_')) {
        await interaction.reply({ embeds: [buildMotusGuideEmbed()], components: [buildMiniJeuxNavigationRow('motus', interaction.user.id)], flags: 64 });
        return true;
    }

    return false;
}

async function handleMotusSlash(interaction) {
    const commandName = interaction.commandName;

    if (commandName === 'motus') {
        const motusData = minijeuxBridge.getMotusData();
        const { jourStr, heures, minutes, sessionNom, timestamp } = tempsAvantProchainMotus();
        const now = Date.now();
        const enCours = motusData.mot && !motusData.termine && motusData.expireAt && now < motusData.expireAt;

        let desc = `Le prochain Motus aura lieu **${jourStr} à ${sessionNom}** (dans **${heures}h ${minutes}min**, <t:${timestamp}:R>) dans le salon <#1559041936256409650> !\n\n-# *Sessions tous les jours : 10h00 (6 lettres) et 19h00 (7 lettres - Difficile).*`;

        if (enCours) {
            const expireTimestamp = Math.floor(motusData.expireAt / 1000);
            const titreType = motusData.longueur === 7 ? '🟥 Motus du soir (7 lettres - Difficile)' : '🟩 Motus du matin (6 lettres)';
            desc = `🎮 **${titreType} est EN COURS dans <#${MOTUS_CHANNEL_ID}> !**\n\n` +
                   `Tu as **3 essais individuels** pour deviner le mot.\n` +
                   `⏳ **Fin de la session :** <t:${expireTimestamp}:R> (fermeture à <t:${expireTimestamp}:t>) !\n\n` +
                   `Prochaine session : **${jourStr} à ${sessionNom}** (<t:${timestamp}:R>).`;
        }

        const embed = new EmbedBuilder()
            .setColor(enCours && motusData.longueur === 7 ? 0xe74c3c : 0x00b0f4)
            .setTitle(enCours ? '🟩 MOTUS EN COURS !' : '🟩 Motus Quotidien de Regaïa')
            .setDescription(desc)
            .setFooter({ text: 'Salon dédié : #motus • 3 essais individuels • 1 heure de jeu par session' });

        return interaction.reply({ embeds: [embed], components: [buildMotusActionRow()] });
    }

    if (commandName === 'motustats') {
        const cible = interaction.options.getUser('membre') ?? interaction.user;
        const member = interaction.guild?.members.cache.get(cible.id) ?? interaction.member;
        return interaction.reply({ embeds: [buildMotusStatsEmbed(member, interaction.user)] });
    }

    if (commandName === 'motustop') {
        return interaction.reply({ embeds: [buildMotusTopEmbed(interaction.guild)] });
    }

    return false;
}

// ==========================================
//               PARTIE RÉBUS
// ==========================================

const REBUS_FILMS = [
    ["👨‍🍳🐀🥖", "ratatouille"], ["🚢🧊💔", "titanic"], ["🦁👑🌅", "le roi lion", "roi lion"], ["🦖🏞️🚙", "jurassic park"], ["⚡🧙‍♂️👓", "harry potter"],
    ["🌌⚔️🪐", "star wars", "la guerre des etoiles"], ["🕶️💊🟢", "matrix"], ["🌀💤⏳", "inception"], ["🚗⚡🕒", "retour vers le futur"], ["⚔️🏛️🛡️", "gladiator"],
    ["💍🌋🧝‍♂️", "le seigneur des anneaux", "seigneur des anneaux"], ["🕷️🕸️🏙️", "spider-man", "spiderman"], ["🦇🃏🌃", "batman"], ["🤡🃏🩸", "joker"], ["🧅💚🫏", "shrek"],
    ["🤠🧸🚀", "toy story"], ["🐑🤫🍷", "le silence des agneaux", "silence des agneaux"], ["🏴‍☠️🧭🦜", "pirates des caraibes"], ["🏃‍♂️🍫🦐", "forrest gump"], ["🥊🧼💥", "fight club"],
    ["🍔💃🕺", "pulp fiction"], ["🪓🏨🚪", "shining"], ["🤠🐍💎", "indiana jones"], ["👽🚀🥚", "alien"], ["🤖🕶️🏍️", "terminator"],
    ["👉🚲🌕", "et l extraterrestre", "et"], ["🎹💃🌆", "la la land"], ["🚀⏳🕳️", "interstellar"], ["💣🎩⚛️", "oppenheimer"], ["💖👠🎀", "barbie"],
    ["🎸💀🌺", "coco"], ["🌊⛵🌀", "vaiana", "moana"], ["🎈🏠👴", "la haut", "up"], ["🚪👧👁️", "monstres et cie", "monstres et compagnie"], ["🐠🌊🔍", "le monde de nemo", "nemo"],
    ["🦸‍♂️👨‍👩‍👧‍👦💥", "les indestructibles", "indestructibles"], ["🏎️🏁⚡", "cars"], ["🦎💇‍♀️🏰", "raiponce"], ["❄️👭⛄", "la reine des neiges", "reine des neiges"], ["🦊🐰🚔", "zootopie"],
    ["🧠😢😡", "vice-versa", "vice versa"], ["🐼🔴👧", "alerte rouge"], ["🌱🤖🚀", "wall-e", "walle"], ["🤠⛓️🩸", "django unchained", "django"], ["🟡🗡️🥋", "kill bill"],
    ["🚕💨🚓", "taxi"], ["🧑‍🦽🤝🧑🏿", "intouchables"], ["🥄☕🥖", "le fabuleux destin d amelie poulain", "amelie poulain"], ["🔥🏙️💥", "la haine"], ["🏺👃👑", "asterix et obelix mission cleopatre", "mission cleopatre"],
    ["🕵️‍♂️🇪🇬🐫", "oss 117"], ["🍟🍺🌧️", "bienvenue chez les ch tis", "bienvenue chez les chtis"], ["🦆🥪🍷", "le diner de cons", "diner de cons"], ["🏰⚔️🧙‍♂️", "les visiteurs"], ["👑🍷🥩", "kaamelott"],
    ["👻🚫🔫", "ghostbusters", "sos fantomes"], ["🎲🦏🌿", "jumanji"], ["🕶️👽👔", "men in black", "mib"], ["🏹🔥🕊️", "hunger games"], ["🧛‍♂️🍎🐺", "twilight"],
    ["🏃‍♂️🧱🌿", "le labyrinthe", "labyrinthe"], ["🚕👩‍🦰💥", "le cinquieme element", "cinquieme element"], ["🪴🥛🔫", "leon"], ["💊🧠🧬", "lucy"], ["🍊🍝🔫", "le parrain", "parrain"],
    ["🏔️❄️🩸", "scarface"], ["💵🎰🔫", "casino"], ["🚗👴🔫", "gran torino"], ["🥊👩🩸", "million dollar baby"], ["🪓🪪🩸", "american psycho"], ["✂️👐🌳", "edward aux mains d argent", "edward"],
    ["🪲🧃👻", "beetlejuice"], ["👰💀💍", "les noces funebres", "noces funebres"], ["🎃👑🐕", "l etrange noel de monsieur jack"], ["🍫🎩🏭", "charlie et la chocolaterie"], ["🐇🫖🎩", "alice au pays des merveilles"],
    ["🎩🕊️⚡", "le prestige", "prestige"], ["⏳🔁🔄", "tenet"], ["🏖️🪖💥", "dunkerque"], ["🏝️🧠🏨", "shutter island"], ["📈🍾🐒", "le loup de wall street", "loup de wall street"],
    ["🍸🎷🥂", "gatsby le magnifique", "gatsby"], ["📺⛵🚪", "the truman show", "truman show"], ["🎭🟢🟨", "the mask", "the mask"], ["🙏⚡🌍", "bruce tout-puissant", "bruce tout puissant"], ["🤪🚗🏨", "dumb and dumber"],
    ["🤫📞🔪", "scream"], ["🔪🎃🩸", "halloween"], ["🏒🏕️🔪", "vendredi 13"], ["😴🧤🔪", "freddy les griffes de la nuit", "freddy"], ["🪚🩸🧩", "saw"],
    ["👻🏚️📹", "conjuring"], ["👧👗🩸", "annabelle"], ["🎈🤡🌧️", "ca", "it"], ["📹👻🛋️", "paranormal activity"], ["☕🥄🌀", "get out"],
    ["✂️🔴🧑‍🤝‍🧑", "us"], ["🤫👣👂", "sans un bruit"], ["🙈🐦🛶", "bird box"], ["🧟‍♂️☣️🏙️", "je suis une legende"], ["🧟‍♂️✈️🧱", "world war z"],
    ["🧟‍♂️🏏🍻", "shaun of the dead"], ["🧟‍♂️🎢🤡", "zombieland", "bienvenue a zombieland"], ["🏺📜🧟‍♂️", "la momie", "momie"], ["🦍🏙️✈️", "king kong"], ["🦎☢️🌊", "godzilla"],
    ["🚗🤖💥", "transformers"], ["🤖🌊👾", "pacific rim"], ["🏎️💨👨‍👩‍👧‍👦", "fast and furious"], ["🚗🎧🕶️", "baby driver"], ["🚗🔨🦂", "drive"],
    ["🐶🔫🕶️", "john wick"], ["📞🥋🔫", "taken"], ["⚖️🔫🔨", "equalizer"], ["☂️🥃👔", "kingsman"], ["💣👓🏃‍♂️", "mission impossible"],
    ["🍸🔫🤵", "james bond", "007"], ["🏢🦹‍♂️🦶", "die hard", "piege de cristal"], ["✈️🕶️🏍️", "top gun"], ["☄️👨‍🚀💥", "armageddon"], ["🌊❄️🗽", "le jour d apres"],
    ["🌋🏢💥", "2012"], ["🚀👩‍🚀🌍", "gravity"], ["🥔👨‍🚀🌱", "seul sur mars"], ["🛸👽🔤", "premier contact"], ["🦐👽🏙️", "district 9"],
    ["🤖🦿🩸", "robocop"], ["🏜️🛢️🎸", "mad max", "mad max fury road"], ["🚂❄️🥩", "snowpiercer"], ["📱❤️🤖", "her"], ["🤖💃🧬", "ex machina"],
    ["🏜️🪱👁️", "dune"], ["🦸‍♂️🔨⚡", "thor"], ["🦸‍♂️🛡️🇺🇸", "captain america"], ["🦸‍♂️🤖❤️", "iron man"], ["🦹‍♂️🧤💎", "avengers", "avengers infinity war"],
    ["🦝🌳🎧", "les gardiens de la galaxie", "gardiens de la galaxie"], ["🧙‍♂️👁️🌀", "doctor strange"], ["🗡️🔴🤪", "deadpool"], ["🐺🦾🩸", "wolverine", "logan"], ["🦸‍♂️🦽👨‍🦲", "x-men", "xmen"],
    ["🔱🌊🦈", "aquaman"], ["⚔️🛡️👩", "wonder woman"], ["🦸‍♂️🔴🟦", "superman"], ["⚡🏃‍♂️⚡", "flash"], ["⚡🧒🦸‍♂️", "shazam"],
    ["🦹‍♀️🏏💥", "suicide squad"], ["🎮🕹️👾", "pixels"], ["🕶️🕹️🏎️", "ready player one"], ["💾🏍️🔵", "tron"], ["⚔️🧙‍♂️🐺", "warcraft"],
    ["⚡🐭🔍", "detective pikachu"], ["🦔💨💍", "sonic"], ["🍄👨🏻🔧", "super mario bros", "mario"], ["🐻🍕🎤", "five nights at freddys", "fnaf"], ["🏴‍☠️🗺️🧭", "uncharted"],
    ["🏹🏺🧗‍♀️", "tomb raider"], ["🧟‍♀️🔫🏢", "resident evil"], ["🌫️📻🪓", "silent hill"], ["🗡️🦅🥷", "assassins creed"], ["🦖🏹🍖", "monster hunter"],
    ["🏎️🎮🏁", "gran turismo"], ["🗡️⏳👑", "prince of persia"], ["🥋🐉💥", "mortal kombat"], ["🚀🌕👨‍🚀", "apollo 13"], ["🐁⚡🪑", "la ligne verte", "ligne verte"],
    ["🔨⛏️🌧️", "les evades"], ["🎹🎼🏚️", "le pianiste"], ["📋🕯️🚂", "la liste de schindler", "schindler"], ["🏖️🪖🎖️", "il faut sauver le soldat ryan", "soldat ryan"], ["🪖🏃‍♂️✉️", "1917"],
    ["🔥🚁📻", "apocalypse now"], ["🪖🍩🪞", "full metal jacket"], ["🚂🔥💣", "le pont de la riviere kwai"], ["🔥👧🍬", "le tombeau des lucioles"], ["🐉🏯🏮", "le voyage de chihiro"],
    ["🐺🏹🌲", "princesse mononoke"], ["🏰💨🔥", "le chateau ambulant"], ["🐱🚌☂️", "mon voisin totoro", "totoro"], ["☄️👧👦", "your name"], ["🦈🩸🏖️", "les dents de la mer", "jaws"],
    ["🚿🔪😱", "psycho", "psychose"], ["🪟📸👀", "fenetre sur cour"], ["🐦🕊️👀", "les oiseaux"], ["🌂👜✨", "mary poppins"], ["🌈👠🌪️", "le magicien d oz"],
    ["🐎🏟️🏛️", "ben-hur", "ben hur"], ["⚔️🏴󠁧󠁢󠁳󠁣󠁴󠁿🛡️", "braveheart"], ["🗡️🌸🇯🇵", "le dernier samourai"], ["🐎🏛️🏹", "troie"], ["🛡️🩸⚔️", "300"],
    ["🏰⚔️🕌", "kingdom of heaven"], ["🏹🌲👑", "robin des bois"], ["🗡️🪨👑", "arthur", "excalibur"], ["🛸🌾🌽", "signes"], ["👽🚲☎️", "e.t."]
];

const REBUS_JEUX = [
    ["🧱⛏️🧟", "minecraft"], ["🚗💰🔫", "gta", "grand theft auto"], ["🪂🔫🕺", "fortnite"], ["⚔️🧙‍♀️🛡️", "league of legends", "lol"], ["🎯🔫💣", "valorant"],
    ["🤖🛡️🔫", "overwatch"], ["💣📦🎯", "counter strike", "csgo", "cs2"], ["🪖🔫🛩️", "call of duty", "cod"], ["🚁💥🪖", "battlefield"], ["🧱🔫🛡️", "rainbow six siege", "r6"],
    ["🏃‍♂️💨🔫", "apex legends", "apex"], ["🍳🪂🔫", "pubg"], ["🚗⚽🚀", "rocket league"], ["⚽👟🎮", "fifa", "ea fc"], ["🏀👟⛹️", "nba 2k", "2k"],
    ["🗡️🦅🦹🥷", "assassins creed"], ["🐺⚔️🧙‍♂️", "the witcher", "witcher"], ["🦾🌆🚗", "cyberpunk 2077", "cyberpunk"], ["🐲⚔️📜", "skyrim", "the elder scrolls"], ["☢️🥤🤠", "fallout"],
    ["🔥💀⚔️", "dark souls"], ["🩸🌕🐺", "bloodborne"], ["💍🌳⚔️", "elden ring"], ["🗡️🌸🥷", "sekiro"], ["🛡️🏰👹", "demon souls", "demons souls"],
    ["🗡️🛡️🧝", "zelda", "breath of the wild", "tears of the kingdom"], ["🍄👨🏻🧢", "mario", "super mario", "super mario odyssey"], ["🏎️🍌🍄", "mario kart"], ["🥊🍄⚔️", "super smash bros", "smash bros"], ["⚡🐭🔴", "pokemon"],
    ["🏝️🦝🔔", "animal crossing"], ["🦑🔫🎨", "splatoon"], ["🚀👩‍🚀👾", "metroid"], ["🌸⭐🍭", "kirby"], ["🦍🍌🌴", "donkey kong"],
    ["🦔💨💍", "sonic"], ["🧱🧩⬇️", "tetris"], ["🟡👻🍒", "pac-man", "pacman"], ["👾🚀🔫", "space invaders"], ["🥋🥊🔥", "street fighter"],
    ["🥊🥋⚡", "tekken"], ["🩸🥋💀", "mortal kombat"], ["🐉⚡🥋", "dragon ball fighterz", "dbfz"], ["🪓🩸🏛️", "god of war"], ["🍄🧟‍♂️👧", "the last of us", "tlou"],
    ["🏴‍☠️🧭🧗", "uncharted"], ["🕷️🕸️🏙️", "spider-man", "spiderman"], ["🏹🤖🦕", "horizon", "horizon zero dawn"], ["🗡️🌸🎭", "ghost of tsushima"], ["📦👶🌧️", "death stranding"],
    ["📦🐍🔫", "metal gear solid", "mgs"], ["🧟‍♂️🌿🔫", "resident evil"], ["🌫️📻🪓", "silent hill"], ["🚀👨‍🚀🧟", "dead space"], ["📹😱🏃", "outlast"],
    ["🏰🕯️😱", "amnesia"], ["🐻🍕🎤", "five nights at freddys", "fnaf"], ["🧸🏭😱", "poppy playtime"], ["🖋️😈📜", "bendy", "bendy and the ink machine"], ["🏡🕵️‍♂️🔑", "hello neighbor"],
    ["🌲📄😱", "slender", "slenderman"], ["👻📻🔦", "phasmophobia"], ["🔩🏭👹", "lethal company"], ["🚀🔪🕵️", "among us"], ["🏃‍♂️👑🤹", "fall guys"],
    ["🧱🎮🌍", "roblox"], ["🔧🛠️🔫", "garrys mod", "gmod"], ["🔵🟠🔫", "portal"], ["🔬👨‍🔬👽", "half-life", "half life"], ["🧟‍♂️💊🏃", "left 4 dead", "l4d"],
    ["🎩🔫💼", "team fortress 2", "tf2"], ["🌊🏙️💉", "bioshock"], ["🗡️🐀🎭", "dishonored"], ["☕👽🌀", "prey"], ["🪓🔥👹", "doom"],
    ["🪖🔫🏰", "wolfenstein"], ["🚀🔫👽", "halo"], ["🌌🔫👑", "destiny"], ["⚙️🪖🩸", "gears of war"], ["🏴‍☠️⛵💀", "sea of thieves"],
    ["🏎️🇲🇽🏖️", "forza", "forza horizon"], ["🏎️🚓💨", "need for speed", "nfs"], ["🏎️🏁🏆", "gran turismo"], ["🏎️💥🔥", "burnout"], ["🏎️✈️🚤", "the crew"],
    ["🏎️🏁🏎️", "f1", "formula 1"], ["🤠🐎💰", "red dead redemption", "rdr2"], ["🏫🎒🥊", "bully", "canis canem edit"], ["💊🔫❄️", "max payne"], ["🕵️‍♂️💼🔍", "la noire"],
    ["🎩🔫🚗", "mafia"], ["🥋🍜🔫", "sleeping dogs"], ["📱💻🦹", "watch dogs"], ["🌴🚜💣", "far cry"], ["❄️🏙️🎒", "the division"],
    ["🕶️🤫🔫", "splinter cell"], ["🕴️💼🔫", "hitman"], ["🏹🏺🧗", "tomb raider"], ["🦾🕶️🧬", "deus ex"], ["🚀👽🌌", "mass effect"],
    ["🐉⚔️🏰", "dragon age"], ["🎲⚔️🧙", "baldurs gate", "baldurs gate 3"], ["👿🔥🗡️", "diablo"], ["⚔️🛡️🏰", "world of warcraft", "wow"], ["🚀🐜🤖", "starcraft"],
    ["🃏🧝‍♂️✨", "hearthstone"], ["🗡️🧝‍♀️✨", "final fantasy"], ["🗝️🏰👑", "kingdom hearts"], ["🦖🏹🍖", "monster hunter"], ["🎭🏫🐱", "persona"],
    ["🐉🥊🥋", "yakuza", "like a dragon"], ["🤖👗🗡️", "nier automata", "nier"], ["✨🧚‍♀️⚔️", "genshin impact", "genshin"], ["🚂✨🌌", "honkai star rail"], ["🏰⚔️🛡️", "clash of clans"],
    ["👑🏰🃏", "clash royale"], ["🌵🔫⭐", "brawl stars"], ["🏃‍♂️🚇🛹", "subway surfers"], ["🏃‍♂️🐒💎", "temple run"], ["🍬🍭🔨", "candy crush"],
    ["🐦🟩🚀", "flappy bird"], ["🐦🐷💥", "angry birds"], ["🌻🧟‍♂️🧠", "plants vs zombies"], ["🍉🍌🗡️", "fruit ninja"], ["🟨🎶🔺", "geometry dash"],
    ["❤️💀🦴", "undertale"], ["👑🐐🗡️", "deltarune"], ["🪲⚔️🕸️", "hollow knight"], ["🍓🧗‍♀️🏔️", "celeste"], ["☕🎲😈", "cuphead"],
    ["🗡️🩸🚪", "dead cells"], ["🔥🏛️🗡️", "hades"], ["🃏🧗‍♂️🗼", "slay the spire"], ["👶😢💩", "the binding of isaac", "isaac"], ["🔫🏰🗝️", "enter the gungeon"],
    ["🌳⛏️🏰", "terraria"], ["🌾🚜🐔", "stardew valley"], ["🌲🔥🥩", "dont starve", "don't starve"], ["🌊🦈🚀", "subnautica"], ["🪵🌊🦈", "raft"],
    ["🌲🪓🧟", "the forest"], ["🪨☢️🏠", "rust"], ["🦕🦖🍖", "ark", "ark survival evolved"], ["🧟‍♂️🥫🎒", "dayz"], ["🔪🩸🔦", "dead by daylight", "dbd"],
    ["🎭💰🏦", "payday"], ["🤖🥷🚀", "warframe"], ["🚀🌌🪐", "no mans sky", "no man's sky"], ["🚀🐸💥", "kerbal space program"], ["🏙️🛣️🏗️", "cities skylines"],
    ["👨‍👩‍👧‍👦🏠💚", "les sims", "sims"], ["🎢🎡🎪", "rollercoaster tycoon"], ["🏛️👑🗺️", "civilization", "civ"], ["🏰⚔️🌾", "age of empires"], ["⚔️🏰🗺️", "total war"],
    ["👑🏰🩸", "crusader kings"], ["⚙️🏭🚂", "factorio"], ["☕🏭📦", "satisfactory"], ["🏢👮‍♂️🔑", "prison architect"], ["🍳🔥🍽️", "overcooked"],
    ["👫🧩🔨", "it takes two"], ["🏃‍♂️🔗🏃‍♂️", "a way out"], ["💣⏰🗣️", "keep talking and nobody explodes"], ["📦🛋️✨", "unpacking"], ["🐱🎒🤖", "stray"],
    ["🐐🤪💥", "goat simulator"], ["🍞🔥🍞", "i am bread"], ["🐙👔👨", "octodad"], ["👨‍⚕️🔪🫀", "surgeon simulator"], ["🪿🔔🧲", "untitled goose game", "goose game"],
    ["🪓🏺🧗", "getting over it"], ["👑🧗‍♂️🏰", "jump king"], ["📦🧗‍♂️☁️", "only up"], ["👧🧥🏮", "little nightmares"], ["🕷️🌲💀", "limbo"],
    ["🐷🧒🔴", "inside"], ["🥋👴👊", "sifu"], ["🐑👑🩸", "cult of the lamb"], ["🍣🤿🐟", "dave the diver"], ["🃏🤡♠️", "balatro"],
    ["🔫🦙🏰", "palworld"], ["🪖🤖🐛", "helldivers", "helldivers 2"], ["🐒👑🥋", "black myth wukong", "wukong"], ["⚔️🏺🏛️", "titan quest"], ["🚗⚽🔥", "supersonic acrobatic rocket-powered battle-cars"]
];

const REBUS_SERIES = [
    ["🧪⚗️🚐", "breaking bad"], ["⚖️👨‍💼📱", "better call saul"], ["👑🐉❄️", "game of thrones", "got"], ["🐉🏰👸", "house of the dragon"], ["🚲🧇🔦", "stranger things"],
    ["🧟‍♂️🏕️🏹", "the walking dead", "twd"], ["🍄👧🎒", "the last of us", "tlou"], ["🥃🚬🎩", "peaky blinders"], ["🦑👧🔴", "squid game"], ["🎭🏦💰", "la casa de papel", "casa de papel"],
    ["😈🍷🎹", "lucifer"], ["🕵️‍♂️🎻🇬🇧", "sherlock"], ["⏳🟦🚪", "doctor who"], ["📱👁️🪞", "black mirror"], ["⏳🌧️☢️", "dark"],
    ["☕🛋️👫", "friends"], ["☂️💛🍺", "how i met your mother", "himym"], ["⚛️🛋️🤓", "the big bang theory", "tbbt"], ["👮‍♂️🍩🏢", "brooklyn nine-nine", "b99"], ["📄🏢☕", "the office"],
    ["🌳🏞️🧇", "parks and recreation"], ["🧒📺🎳", "malcolm"], ["👨‍👩‍👧‍👦🏠🧢", "ma famille d abord"], ["🧒🏾🏫😭", "tout le monde deteste chris"], ["👑🍷🥩", "kaamelott"],
    ["☕🏢📹", "camera cafe"], ["👴👵🛋️", "scenes de menages"], ["🏥👨‍⚕️🤣", "h", "hopital", "la serie h", "serie h", "l hopital", "l'hopital"], ["⏱️🗣️💨", "bref"], ["🎭💼💯", "dix pour cent"],
    ["🎩💎🗼", "lupin"], ["🕵️‍♂️🕶️🏢", "le bureau des legendes"], ["🗳️🏛️🇫🇷", "baron noir"], ["👮‍♀️⚖️🏢", "engrenages"], ["☀️🏢🌊", "plus belle la vie"],
    ["👫🛋️🍷", "un gars une fille"], ["⛓️🗺️🏃‍♂️", "prison break"], ["✈️🏝️💨", "lost"], ["🧬🦸‍♂️🌍", "heroes"], ["⏰💣🔫", "24 heures chrono", "24"],
    ["🩸🔪💉", "dexter"], ["🕵️‍♀️🇺🇸💣", "homeland"], ["🍎🏘️👩", "desperate housewives"], ["👨‍⚕️👩‍⚕️🏥", "greys anatomy", "grey's anatomy"], ["👨‍⚕️💊🦯", "dr house", "house"],
    ["👨‍⚕️🩺🧩", "good doctor"], ["👨‍⚕️🏥🎵", "scrubs"], ["🚑🏥🩸", "urgences", "er"], ["🪓⛵🛡️", "vikings"], ["👑🇬🇧🏰", "the crown"],
    ["🏰🎩☕", "downton abbey"], ["💌👒🐝", "la chronique des bridgerton", "bridgerton"], ["⏳🏴󠁧󠁢󠁳󠁣󠁴󠁿❤️", "outlander"], ["🕊️🔫🦸", "peacemaker"], ["🦸‍♂️🩸😈", "the boys"],
    ["🦸‍♂️🩸🧒", "gen v"], ["🦯🔴🥋", "daredevil"], ["🥃📸👊", "jessica jones"], ["💀🔫🩸", "the punisher"], ["📺🪄❤️", "wandavision"],
    ["⏳🟢🐊", "loki"], ["🤠👶🚀", "the mandalorian", "mandalorian"], ["🚀🪖⚙️", "andor"], ["⚔️🏜️🧙‍♂️", "obi-wan kenobi", "obi wan"], ["🐺⚔️🧙‍♂️", "the witcher"],
    ["👧🖤✋", "mercredi", "wednesday"], ["🥋🐍🏆", "cobra kai"], ["🏫🍆🚲", "sex education"], ["💊✨😢", "euphoria"], ["💊🇬🇧🎉", "skins"],
    ["🧢🥤🕵️", "riverdale"], ["💋👠🍸", "gossip girl"], ["🤫📱✉️", "pretty little liars"], ["🏫🍾🩸", "elite"], ["🎧📼💔", "13 reasons why"],
    ["🧢📖🔪", "you"], ["🧡⛓️👩", "orange is the new black"], ["🌿💰🔫", "narcos"], ["💵🛶💼", "ozark"], ["🧠🔍🕵️", "mindhunter"],
    ["❄️🩸🕵️", "fargo"], ["🏍️💀🔫", "sons of anarchy"], ["📻📦👮", "the wire"], ["🍝🔫🕶️", "les soprano", "the sopranos"], ["🚬🍸🏢", "mad men"],
    ["💼🚁👴", "succession"], ["🏨🪷🍸", "the white lotus", "white lotus"], ["☢️🏭📉", "chernobyl"], ["🪖🎖️🌍", "band of brothers", "freres d armes"], ["🤠🤖🏜️", "westworld"],
    ["🔴👗🤰", "the handmaids tale", "la servante ecarlate"], ["👻🚗🗡️", "supernatural"], ["🧛‍♂️🩸🐺", "the vampire diaries"], ["🧛‍♂️⚜️👑", "the originals"], ["🐺🏈🌕", "teen wolf"],
    ["🏹🟢🦹", "arrow"], ["⚡🏃‍♂️🔴", "the flash", "flash"], ["🌾🦸‍♂️🚜", "smallville"], ["✨🧙‍♀️📖", "charmed"], ["🧛‍♀️🗡️⚰️", "buffy contre les vampires", "buffy"]
];

const REBUS_ANIMES = [
    ["📓🍎✍️", "death note"], ["🧱👹⚔️", "l attaque des titans", "snk", "attack on titan", "shingeki no kyojin"], ["⚔️👹🎋", "demon slayer", "kimetsu no yaiba"], ["🤞👁️👹", "jujutsu kaisen", "jjk"], ["🦸‍♂️🥦💥", "my hero academia", "mha"],
    ["🍥🦊🍜", "naruto", "naruto shippuden"], ["🐉⚡🥋", "dragon ball", "dragon ball z", "dbz"], ["🏴‍☠️👒🍖", "one piece"], ["🎣⚡🐜", "hunter x hunter", "hxh"], ["🗡️👻👘", "bleach"],
    ["🦾🤖⚗️", "fullmetal alchemist", "fma", "brotherhood"], ["☕👁️🩸", "tokyo ghoul"], ["⚔️🎮🏰", "sword art online", "sao"], ["🪚😈🩸", "chainsaw man"], ["🕵️‍♂️👧🥜", "spy x family"],
    ["🛵⏳👊", "tokyo revengers"], ["🤖🩸👼", "evangelion", "neon genesis evangelion"], ["🤠🎷🚀", "cowboy bebop"], ["👁️👑♟️", "code geass"], ["🔬🍌⏱️", "steins gate", "steins;gate"],
    ["🥦👦👻", "mob psycho 100", "mob psycho", "mob"], ["🥊👨‍🦲💥", "one punch man"], ["🪓⛵⚔️", "vinland saga"], ["⭐👊🧛‍♂️", "jojo", "jojos bizarre adventure", "jojo bizarre adventure"], ["🍸♟️💀", "death parade"],
    ["🦠✋🩸", "parasyte"], ["🔫🧠🏢", "psycho-pass"], ["👨‍⚕️🇩🇪💉", "monster"], ["🏐🐦💥", "haikyuu", "haikyu"], ["🏀🔴⚡", "kuroko no basket", "kuroko"],
    ["⚽⛓️🔥", "blue lock"], ["🏀⛹️‍♂️💥", "slam dunk"], ["🏎️⛰️💨", "initial d"], ["👓💊🕵️", "detective conan"], ["⚡🐭🔴", "pokemon"],
    ["🃏👁️🐉", "yu-gi-oh", "yugioh"], ["🌀🦁⚡", "beyblade"], ["🦖🦕🥚", "digimon"], ["🌙🎀🐱", "sailor moon"], ["🌸👧🗝️", "cardcaptor sakura", "sakura"],
    ["🧙‍♂️🗝️🔥", "fairy tail"], ["🍺🐷⚔️", "seven deadly sins", "nanatsu no taizai"], ["🍀🗡️😈", "black clover"], ["🧪🗿⚡", "dr stone"], ["🚒🔥🧑‍🚒", "fire force"],
    ["💀🧙‍♀️🗡️", "soul eater"], ["🐙🏫🎯", "assassination classroom"], ["⚔️🪙👘", "noragami"], ["🗡️🔥✝️", "blue exorcist", "ao no exorcist"], ["🗡️🩸🦾", "berserk"],
    ["🩸🧛‍♂️🔫", "hellsing"], ["🏍️💊💥", "akira"], ["🤖🧠⚙️", "ghost in the shell"], ["🏹🌸🐕", "inuyasha"], ["🥋🐼♨️", "ranma 1/2", "ranma"],
    ["⚽🥅🏃", "olive et tom", "captain tsubasa"], ["🐎🏛️✨", "les chevaliers du zodiaque", "saint seiya"], ["👊💥💀", "ken le survivant", "hokuto no ken"], ["🔫🐦🏙️", "nicky larson", "city hunter"], ["🦾🔫🚬", "cobra"],
    ["🤖🛸🪐", "goldorak"], ["🚬🏍️👨‍🏫", "gto", "great teacher onizuka"], ["🐯🏫❤️", "toradora"], ["🎹🎻😭", "your lie in april"], ["🍞👨‍👩‍👧😭", "clannad"],
    ["🌸👻😭", "anohana"], ["✉️🦾😭", "violet evergarden"], ["❤️🧠🔫", "kaguya-sama", "love is war"], ["⭐🎤🩸", "oshi no ko"], ["🧝‍♀️🪄⏳", "frieren"],
    ["🏡👧👦", "the promised neverland"], ["🕳️🎈🤖", "made in abyss"], ["🔁🩸🍎", "re:zero", "rezero"], ["💥🐸🧙‍♀️", "konosuba"], ["💀👑🏰", "overlord"],
    ["🎲👑👧", "no game no life"], ["🧙‍♂️🦯👶", "mushoku tensei"], ["🟦🗡️👑", "moi quand je me reincarne en slime", "slime"], ["🗡️🕶️📱", "solo leveling"], ["⏳🧒🩸", "erased"],
    ["🐟🗽🔫", "banana fish"], ["🗡️🦿👹", "dororo"], ["🥊🔥🏆", "hajime no ippo"], ["🧑‍🍳🔥🍲", "food wars", "shokugeki no soma"], ["🦾🌆🔫", "cyberpunk edgerunners", "edgerunners"],
    ["🧁🥊🔧", "arcane"], ["🧛‍♂️🩸🏛️", "castlevania"], ["📚✍️🕵️", "bungo stray dogs"], ["🍵👔😈", "black butler"], ["🐻🔪🏫", "danganronpa"],
    ["✂️🧵🩸", "kill la kill"], ["🤖🌀🔩", "gurren lagann"], ["🎸🛵🛸", "flcl"], ["🚀🌌🕺", "space dandy"], ["🌻⚔️🎧", "samurai champloo"],
    ["🕶️🗡️🎤", "afro samurai"], ["🤠🔴🔫", "trigun"], ["😈🩸🏃", "devilman crybaby"], ["🍡🍶🗡️", "gintama"], ["🏹👘🏯", "kiznaiver"]
];

let rebusSession = {
    active: false,
    enPause: false,
    aEuActiviteManche: false,
    manche: 0,
    themeNom: '',
    themeCouleur: 0xf39c12,
    items: [],
    currentItem: null,
    expireAt: 0,
    timer: null,
    limite16hTimer: null,
    limite16hTimestamp: 0,
    scores: {},
    compteurMessages: 0
};

const REBUS_GENRES_PAR_THEME = {
    animes: {
        'un shōnen d\'action / aventure culte': [
            'naruto', 'naruto shippuden', 'one piece', 'dragon ball', 'dragon ball z', 'dbz', 'bleach',
            'hunter x hunter', 'hxh', 'jujutsu kaisen', 'jjk', 'demon slayer', 'kimetsu no yaiba',
            'my hero academia', 'mha', 'attack on titan', 'l attaque des titans', 'snk',
            'chainsaw man', 'black clover', 'fairy tail', 'seven deadly sins', 'fire force',
            'dr stone', 'soul eater', 'blue exorcist', 'noragami', 'fullmetal alchemist', 'fma'
        ],
        'un animé de sport': [
            'haikyuu', 'haikyu', 'blue lock', 'kuroko no basket', 'kuroko', 'slam dunk', 'initial d',
            'captain tsubasa', 'olive et tom', 'hajime no ippo'
        ],
        'un animé psychologique, thriller ou policier': [
            'death note', 'tokyo ghoul', 'monster', 'psycho-pass', 'code geass', 'steins gate',
            'erased', 'detective conan', 'death parade', 'banana fish', 'parasyte', 'danganronpa'
        ],
        'un animé tranche de vie, romance ou drame émouvant': [
            'your lie in april', 'clannad', 'anohana', 'violet evergarden', 'toradora', 'kaguya-sama',
            'love is war', 'oshi no ko', 'the promised neverland'
        ],
        'un animé fantasy, isekai ou aventure fantastique': [
            'sword art online', 'sao', 'frieren', 're:zero', 'rezero', 'konosuba', 'overlord',
            'no game no life', 'mushoku tensei', 'moi quand je me reincarne en slime', 'slime',
            'solo leveling', 'made in abyss', 'vinland saga', 'berserk', 'dororo'
        ],
        'un animé classique / mecha / rétro': [
            'evangelion', 'neon genesis evangelion', 'cowboy bebop', 'akira', 'ghost in the shell',
            'goldorak', 'saint seiya', 'les chevaliers du zodiaque', 'hokuto no ken', 'ken le survivant',
            'city hunter', 'nicky larson', 'gto', 'great teacher onizuka', 'gurren lagann'
        ]
    },
    series: {
        'une sitcom / comédie': [
            'friends', 'how i met your mother', 'himym', 'the big bang theory', 'tbbt',
            'brooklyn nine-nine', 'b99', 'the office', 'parks and recreation', 'malcolm',
            'ma famille d abord', 'tout le monde deteste chris', 'kaamelott', 'h', 'camera cafe',
            'scenes de menages', 'bref', 'dix pour cent', 'un gars une fille', 'sex education'
        ],
        'une série dramatique ou thriller culte': [
            'breaking bad', 'better call saul', 'peaky blinders', 'squid game', 'la casa de papel',
            'dexter', 'prison break', 'sherlock', 'black mirror', 'dark', 'stranger things',
            'ozark', 'mindhunter', 'fargo', 'the wire', 'the sopranos', 'les soprano', 'mad men',
            'succession', 'chernobyl', 'you', 'narcos'
        ],
        'une série médicale': [
            'dr house', 'house', 'greys anatomy', 'good doctor', 'urgences', 'er', 'scrubs', 'h'
        ],
        'une série fantastique, super-héros ou médiévale': [
            'game of thrones', 'got', 'house of the dragon', 'the witcher', 'vikings', 'the boys',
            'gen v', 'the last of us', 'tlou', 'the walking dead', 'twd', 'lucifer', 'stranger things',
            'daredevil', 'the mandalorian', 'loki', 'wandavision', 'mercredi', 'wednesday',
            'supernatural', 'the vampire diaries', 'teen wolf', 'buffy'
        ],
        'une série française ou policière': [
            'lupin', 'le bureau des legendes', 'baron noir', 'engrenages', 'plus belle la vie', '24'
        ]
    },
    jeux: {
        'un FPS / jeu de tir tactique': [
            'valorant', 'counter strike', 'csgo', 'cs2', 'call of duty', 'cod', 'battlefield',
            'overwatch', 'apex legends', 'apex', 'rainbow six siege', 'r6', 'doom', 'halo',
            'team fortress 2', 'tf2', 'pubg', 'helldivers', 'helldivers 2'
        ],
        'une franchise ou grand classique Nintendo': [
            'mario', 'super mario', 'mario kart', 'super smash bros', 'smash bros', 'zelda',
            'breath of the wild', 'tears of the kingdom', 'pokemon', 'animal crossing',
            'splatoon', 'kirby', 'donkey kong', 'metroid'
        ],
        'un Souls-like ou action-RPG exigeant': [
            'dark souls', 'bloodborne', 'elden ring', 'sekiro', 'demon souls', 'hades',
            'monster hunter', 'black myth wukong', 'wukong'
        ],
        'un jeu de survie / craft / sandbox': [
            'minecraft', 'terraria', 'rust', 'the forest', 'ark', 'subnautica', 'raft',
            'dont starve', 'palworld', 'lethal company'
        ],
        'un jeu de combat': [
            'street fighter', 'tekken', 'mortal kombat', 'dragon ball fighterz', 'dbfz', 'sifu'
        ],
        'un jeu de course': [
            'mario kart', 'rocket league', 'forza', 'forza horizon', 'need for speed', 'nfs',
            'gran turismo', 'f1', 'the crew'
        ],
        'un grand jeu d\'action / aventure culte': [
            'gta', 'grand theft auto', 'red dead redemption', 'rdr2', 'the witcher', 'witcher',
            'cyberpunk 2077', 'cyberpunk', 'skyrim', 'god of war', 'the last of us', 'tlou',
            'uncharted', 'spider-man', 'horizon', 'ghost of tsushima', 'portal', 'half-life', 'bioshock'
        ],
        'un jeu d\'horreur ou angoissant': [
            'five nights at freddys', 'fnaf', 'poppy playtime', 'phasmophobia', 'slender',
            'resident evil', 'silent hill', 'outlast', 'dead space', 'dead by daylight', 'dbd',
            'amnesia', 'little nightmares', 'limbo', 'inside'
        ]
    },
    films: {
        'un film d\'animation / Disney / Pixar': [
            'ratatouille', 'le roi lion', 'roi lion', 'toy story', 'shrek', 'coco', 'vaiana', 'moana',
            'la haut', 'up', 'monstres et cie', 'le monde de nemo', 'nemo', 'cars', 'raiponce',
            'la reine des neiges', 'reine des neiges', 'zootopie', 'vice-versa', 'vice versa',
            'alerte rouge', 'wall-e', 'walle', 'les indestructibles'
        ],
        'un film ou univers de super-héros': [
            'spider-man', 'spiderman', 'batman', 'joker', 'avengers', 'iron man', 'thor',
            'captain america', 'deadpool', 'wolverine', 'logan', 'x-men', 'superman', 'aquaman',
            'wonder woman', 'flash', 'shazam', 'suicide squad'
        ],
        'un film de science-fiction culte': [
            'star wars', 'la guerre des etoiles', 'matrix', 'inception', 'interstellar', 'alien',
            'terminator', 'dune', 'retour vers le futur', 'premier contact', 'gravity',
            'jurassic park', 'oppenheimer', 'tenet', 'ready player one'
        ],
        'un film d\'action / braquage': [
            'fast and furious', 'john wick', 'mission impossible', 'james bond', '007',
            'die hard', 'piege de cristal', 'top gun', 'taxi', 'drive', 'taken', 'kingsman',
            'fight club', 'kill bill', 'pulp fiction', 'gladiator'
        ],
        'un chef-d\'œuvre du Studio Ghibli ou animation japonaise': [
            'le voyage de chihiro', 'princesse mononoke', 'mon voisin totoro', 'totoro',
            'le chateau ambulant', 'le tombeau des lucioles', 'your name'
        ],
        'un film d\'horreur ou épouvante': [
            'shining', 'saw', 'conjuring', 'annabelle', 'scream', 'halloween', 'ca', 'it',
            'sans un bruit', 'get out', 'us', 'vendredi 13', 'freddy', 'paranormal activity',
            'psychose', 'psycho', 'les dents de la mer', 'jaws'
        ]
    }
};

function determinerThemeItem(item) {
    const itemStr = item[0];
    if (REBUS_ANIMES.some(i => i[0] === itemStr)) return 'animes';
    if (REBUS_SERIES.some(i => i[0] === itemStr)) return 'series';
    if (REBUS_JEUX.some(i => i[0] === itemStr)) return 'jeux';
    if (REBUS_FILMS.some(i => i[0] === itemStr)) return 'films';
    return null;
}

function genererIndiceRebus(item) {
    if (!item) return "Aucun rébus en cours.";
    const reponses = item.slice(1);
    const titrePrincipal = item[1];
    const themeKey = determinerThemeItem(item);

    // 1. Recherche UNIQUEMENT dans le thème approprié (comparaison stricte, zéro faux positif !)
    if (themeKey && REBUS_GENRES_PAR_THEME[themeKey]) {
        for (const [genreLabel, titresDuGenre] of Object.entries(REBUS_GENRES_PAR_THEME[themeKey])) {
            const match = reponses.some(rep => {
                const normRep = normaliserRebus(rep);
                return titresDuGenre.some(t => normRep === normaliserRebus(t));
            });
            if (match) {
                return `💡 **Indice :** C'est **${genreLabel}** !`;
            }
        }
    }

    // 2. Si aucun sous-genre spécifique : masque des initiales de chaque mot
    const masque = titrePrincipal.split(' ').map(mot => {
        if (mot.length <= 2) return mot;
        return mot[0].toUpperCase() + ' ' + '_ '.repeat(mot.length - 1).trim();
    }).join('   ');

    return `💡 **Indice :** Le titre ressemble à :\n# \`${masque}\``;
}

function normaliserRebus(str) {
    if (!str) return '';
    return str.toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        .replace(/^(le|la|les|un|une|des|the|a|an|l)\s+|^l['’]\s*/i, '')
        .replace(/[^a-z0-9]/g, "");
}

function getRebusThemeDuJour(dateKey) {
    const themes = [
        { id: 'films', nom: '🎬 Films', pool: REBUS_FILMS, couleur: 0xe67e22 },
        { id: 'jeux', nom: '🎮 Jeux Vidéo', pool: REBUS_JEUX, couleur: 0x2ecc71 },
        { id: 'series', nom: '📺 Séries TV', pool: REBUS_SERIES, couleur: 0x3498db },
        { id: 'animes', nom: '⛩️ Animés & Mangas', pool: REBUS_ANIMES, couleur: 0xe91e63 }
    ];
    return themes[dateKey % themes.length];
}

function tempsAvantProchainRebus() {
    const now = new Date();
    const parisNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const cible15h = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    cible15h.setHours(15, 0, 0, 0);

    let jourStr = "aujourd'hui";
    if (cible15h <= parisNow) {
        cible15h.setDate(cible15h.getDate() + 1);
        jourStr = "demain";
    }

    const diff = cible15h - parisNow;
    const h = Math.floor(diff / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    return { jourStr, h, m, timestamp: Math.floor((Date.now() + diff) / 1000) };
}

function buildRebusGuideEmbed() {
    return new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('📘 Guide du Rébus Regaïen')
        .setDescription(
            `Le Rébus Regaïen se joue tous les jours à **15h00** dans <#${REBUS_CHANNEL_ID}> (jusqu'à **16h00** max) :\n\n` +
            `• **7 manches** de **5 minutes** chacune.\n` +
            `• Un thème différent chaque jour : 🎬 Films, 🎮 Jeux Vidéo, 📺 Séries TV ou ⛩️ Animés & Mangas.\n\n` +
            `### 🎯 Règles du jeu\n` +
            `• Déchiffre les emojis et écris directement le titre dans le salon *(les petites fautes de frappe déclenchent une réaction 🔥)*.\n` +
            `• Un **indice automatique** est révélé après **2 min 30** si la manche n'est pas terminée.\n` +
            `• Si personne ne joue sur une manche, la partie se met en **pause** pour ne pas tourner dans le vide.\n\n` +
            `### 🏆 Récompenses\n` +
            `• **+1 point** par manche remportée au classement (\`!rebustop\` & \`!pendutop\`).\n` +
            `• Récompenses RegaDex : **1re place : +10 pts et 3 gemmes • 2e : +8 pts et 1 gemme • 3e : +5 pts • autres : +3 pts** *(rôle Collectionneur.euse requis ; ex æquo au même rang)*.`
        )
        .setFooter({ text: 'Tape !rebus pour connaître l\'heure de la prochaine session' });
}

function buildRebusActionRow() {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('rebus_view_stats')
            .setLabel('Mes stats')
            .setEmoji('📊')
            .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
            .setCustomId('rebus_view_guide')
            .setLabel('Guide')
            .setEmoji('📘')
            .setStyle(ButtonStyle.Secondary),
        buildDailyGameNotificationButton()
    );
}

function buildRebusStatsEmbed(cible) {
    const rebusStats = minijeuxBridge.getRebusStats();
    const s = rebusStats[cible.id] ?? { victoires: 0, points: 0, parties: 0 };
    return new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle(`🧩 Stats Rébus Regaïen de ${cible.displayName}`)
        .addFields(
            { name: '🏆 Victoires de session', value: `**${s.victoires}**`, inline: true },
            { name: '⭐ Points totaux', value: `**${s.points}**`, inline: true },
            { name: '🎮 Sessions jouées', value: `**${s.parties}**`, inline: true }
        )
        .setFooter({ text: 'Rébus Regaïen tous les jours à 15h00 !' });
}

function buildRebusTopEmbed(guild) {
    const rebusStats = minijeuxBridge.getRebusStats();
    const medailles = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
    const top = Object.entries(rebusStats)
        .filter(([, s]) => (s?.points || 0) > 0)
        .sort((a, b) => (b[1].points - a[1].points) || ((b[1].victoires || 0) - (a[1].victoires || 0)))
        .slice(0, 10);

    const lignes = top.map(([uid, s], i) => {
        const nom = guild?.members.cache.get(uid)?.displayName ?? `<@${uid}>`;
        return `${medailles[i]} **${nom}** — **${s.points} pt${s.points > 1 ? 's' : ''}** *(${s.victoires} victoire${s.victoires > 1 ? 's' : ''} • ${s.parties} sessions)*`;
    });

    return new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle('🏆 CLASSEMENT RÉBUS REGAÏEN — TOP 10')
        .setDescription(lignes.length > 0 ? lignes.join('\n') : '*Aucun point enregistré pour le moment.*')
        .setFooter({ text: 'Rébus tous les jours à 15h00 • !pendutop pour le classement combiné' });
}

// Fonction pour calculer la distance d'édition (tolérance 1 faute de frappe)
function distanceLevenshtein(a, b) {
    if (!a || !b) return (a || '').length + (b || '').length;
    const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cout = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cout);
        }
    }
    return dp[a.length][b.length];
}

function totalManchesRebus() { return rebusSession.items?.length || 7; }

function buildRebusEmbed(manche, item, expireAt) {
    return new EmbedBuilder()
        .setColor(0xf39c12)
        .setTitle(`🧩 Manche ${manche}/${totalManchesRebus()}`)
        .setDescription(
            `Devine ce que représentent ces emojis :\n\n` +
            `# ${item[0]}\n\n` +
            `⏳ **Temps limite :** 5 minutes (<t:${Math.floor(expireAt / 1000)}:R>) !\n` +
            `💬 *Tape directement le titre dans ce salon !*`
        )
        .setFooter({ text: `Manche ${manche}/${totalManchesRebus()} • Le/la premier.e qui trouve marque 1 point • !jeux pour les horaires, stats et notifications` });
}

let lancementRebusEnCours = false;

async function lancerSessionRebus(guild, force = false) {
    const channel = guild.channels.cache.get(REBUS_CHANNEL_ID);
    if (!channel) return false;

    if (lancementRebusEnCours) {
        console.log('[RÉBUS] Lancement déjà en cours.');
        return false;
    }

    const dateKey = getMotusDateKey();

    if (
        !force &&
        rebusSession.active &&
        rebusSession.dateKey === dateKey
    ) {
        console.log(
            `[RÉBUS] Session ${dateKey} déjà active : lancement ignoré.`
        );
        return false;
    }

    lancementRebusEnCours = true;

    try {
        return await executerLancementRebus(guild, channel, dateKey, force);
    } finally {
        lancementRebusEnCours = false;
    }
}

async function executerLancementRebus(guild, channel, dateKey, force = false) {
    const theme = getRebusThemeDuJour(dateKey);

    const shuffled = [...theme.pool].sort(() => 0.5 - Math.random());
    const itemsSession = shuffled.slice(0, 7);

    // Injection du rébus forcé par Epsys si configuré
    const motusDataRef = minijeuxBridge.getMotusData() || {};
    if (motusDataRef.prochainRebusForce) {
        const force = motusDataRef.prochainRebusForce;
        const autres = shuffled.filter(item => item[0] !== force[0]);
        itemsSession.splice(0, itemsSession.length, force, ...autres.slice(0, 6));
        delete motusDataRef.prochainRebusForce;
    }

    if (rebusSession.timer) clearTimeout(rebusSession.timer);
    if (rebusSession.limite16hTimer) clearTimeout(rebusSession.limite16hTimer);

    // Calcul de la fin de session à 16h00 (heure de Paris)
    const now = new Date();
    const parisNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const cible16h = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    cible16h.setHours(16, 0, 0, 0);
    let msAvant16h = cible16h.getTime() - parisNow.getTime();
    if (msAvant16h <= 0) msAvant16h = 60 * 60 * 1000;

    rebusSession = {
        dateKey,
        active: true,
        enPause: false,
        aEuActiviteManche: false,
        manche: 0,
        themeNom: theme.nom,
        themeCouleur: theme.couleur,
        items: itemsSession,
        currentItem: null,
        expireAt: 0,
        timer: null,
        limite16hTimestamp: Date.now() + msAvant16h,
        limite16hTimer: setTimeout(() => verifierFin16hRebus(guild), msAvant16h),
        scores: {},
        participants: [],
        compteurMessages: 0,
        transition: 'lancement_en_attente',
        prochaineTransitionAt: Date.now() + 4000
    };

    // Enregistrer les sept énigmes et l'heure exacte
    // du lancement de la première manche.
    sauvegarderEtatRebus();

    const embedAnnonceRebus = new EmbedBuilder()
        .setColor(theme.couleur || 0xf39c12)
        .setTitle('🧩 LE RÉBUS REGAÏEN DU JOUR EST LANCÉ !')
        .setDescription(
            `🎭 **Thème du jour :** ${theme.nom}\n` +
            `🎯 **7 manches au programme** • **5 minutes** par manche !\n` +
            `⏳ **Session ouverte jusqu'à 16h00 pile !**\n\n` +
            `*La première manche commence dans quelques secondes...*`
        )
        .setFooter({ text: 'Rébus Regaïen tous les jours à 15h00 • Clôture à 16h00 • !jeux pour les horaires, stats et notifications' });

    const ping=dailyGameLaunchPing(guild,'rebus',channel,!force);
    await channel.send({
        content: ping.prefix+'📢 **Le Rébus Regaïen de 15h00 commence !**',
        allowedMentions: ping.allowedMentions,
        embeds: [embedAnnonceRebus],
        components: [buildDailyGameNotificationRow()]
    });

    void sendDailyGameNotificationOverflow(channel,ping).catch(console.error);
    const sessionLancee = rebusSession;

    setTimeout(() => {
        if (
            rebusSession === sessionLancee &&
            rebusSession.active &&
            rebusSession.manche === 0
        ) {
            passerMancheSuivanteRebus(guild).catch(console.error);
        }
    }, 4000);

    return true;
}

function mettreEnPauseSessionRebus(channel, guild, mancheTerminee) {
    if (!rebusSession.active) return;
    rebusSession.enPause = true;
    rebusSession.currentItem = null;
    rebusSession.expireAt = 0;
    rebusSession.transition = 'pause';
    rebusSession.prochaineTransitionAt = 0;

    // Conserver explicitement la pause et supprimer
    // les anciennes échéances de manche.
    sauvegarderEtatRebus();

    const rowPause = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('rebus_reprendre')
            .setLabel('▶️ Reprendre le Rébus')
            .setStyle(ButtonStyle.Success)
    );

    const embedPause = new EmbedBuilder()
        .setColor(0xe67e22)
        .setTitle('⏸️ SESSION RÉBUS EN PAUSE (Inactivité)')
        .setDescription(
            `Aucun membre n'a participé à la manche ${mancheTerminee}/${totalManchesRebus()}.\n\n` +
            `Pour ne pas dérouler la session dans le vide, **le Rébus est mis en pause** !\n\n` +
            `👉 Cliquez sur **« Reprendre le Rébus »** (ou écrivez un message ici) pour lancer la manche suivante.\n` +
            `⏳ *Si la session n'est pas reprise avant **16h00**, elle sera automatiquement annulée.*`
        )
        .setFooter({ text: 'Régulation anti-ghosting • Annulation automatique à 16h00 • !jeux pour les horaires, stats et notifications' });

    channel.send({ embeds: [embedPause], components: [rowPause.addComponents(buildDailyGameNotificationButton())] }).catch(() => {});
}

function verifierFin16hRebus(guild) {
    if (!rebusSession.active) return;
    const channel = guild.channels.cache.get(REBUS_CHANNEL_ID);
    if (!channel) return;

    if (rebusSession.timer) clearTimeout(rebusSession.timer);
    if (rebusSession.limite16hTimer) clearTimeout(rebusSession.limite16hTimer);

    if (rebusSession.clotureEnCours) return;

    const scoresList = Object.entries(rebusSession.scores);
    if (scoresList.length > 0 || rebusSession.participants?.length) {
        channel.send(
            "⏰ **Il est 16h00 !** Clôture officielle de la session du Rébus Regaïen :"
        ).catch(console.error);

        terminerSessionRebus(channel).catch(console.error);
    } else {
        rebusSession.active = false;
        rebusSession.enPause = false;
        rebusSession.currentItem = null;
        rebusSession.expireAt = 0;
        rebusSession.transition = 'annulee';
        rebusSession.prochaineTransitionAt = 0;

        sauvegarderEtatRebus();

        const embedAnnulation = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('⏰ 16h00 — Session Rébus annulée')
            .setDescription(
                `Il est 16h00 et la session n'a pas été terminée !\n\n` +
                `La session du jour est annulée. Rendez-vous demain à **15h00** pour une nouvelle session !`
            )
            .setFooter({ text: 'Rébus Regaïen tous les jours à 15h00 • !jeux pour les horaires, stats et notifications' });

        channel.send({ embeds: [embedAnnulation], components: [buildDailyGameNotificationRow()] }).catch(() => {});
    }
}

async function passerMancheSuivanteRebus(guild) {
    const channel = guild.channels.cache.get(REBUS_CHANNEL_ID);
    if (!channel) return;

    if (Date.now() >= rebusSession.limite16hTimestamp) {
        return verifierFin16hRebus(guild);
    }

    rebusSession.manche++;

    if (rebusSession.manche > totalManchesRebus()) {
        return terminerSessionRebus(channel);
    }

    const item = rebusSession.items[rebusSession.manche - 1];
    rebusSession.currentItem = item;
    rebusSession.expireAt = Date.now() + 5 * 60 * 1000;
    rebusSession.compteurMessages = 0;
    rebusSession.aEuActiviteManche = false;
    rebusSession.indiceAffiche = false;
    rebusSession.enPause = false;
    rebusSession.transition = 'manche_active';
    rebusSession.prochaineTransitionAt = 0;

    // Conserver la manche, son énigme et son échéance,
    // sans garder une ancienne transition en attente.
    sauvegarderEtatRebus();

    const { MessageFlags } = require('discord.js');
    const embed = buildRebusEmbed(rebusSession.manche, item, rebusSession.expireAt);
    await channel.send({ embeds: [embed], components: [buildDailyGameNotificationRow()], flags: [MessageFlags.SuppressNotifications] });

    // Indice automatique à 2 min 30 (mi-temps).
    // Un indice ne doit jamais être envoyé pour une manche
    // qui a été résolue, remplacée ou mise en pause.
    const mancheEnCours = rebusSession.manche;
    const expireAtManche = rebusSession.expireAt;

    setTimeout(async () => {
        if (
            !rebusSession.active ||
            rebusSession.enPause ||
            !rebusSession.currentItem ||
            rebusSession.manche !== mancheEnCours ||
            rebusSession.expireAt !== expireAtManche ||
            rebusSession.indiceAffiche ||
            Date.now() >= expireAtManche
        ) {
            return;
        }

        rebusSession.indiceAffiche = true;

        // Conserver l'information pour qu'un redémarrage
        // ne provoque pas l'envoi d'un second indice.
        sauvegarderEtatRebus();

        const indice = genererIndiceRebus(item);

        await channel.send(indice).catch(error => {
            console.error(
                `[RÉBUS] Impossible d'envoyer l'indice de la manche ${mancheEnCours} :`,
                error
            );
        });
    }, 150 * 1000);

    const sessionMinuterie = rebusSession;

    rebusSession.timer = setTimeout(async () => {
        if (
            rebusSession !== sessionMinuterie ||
            !rebusSession.active ||
            rebusSession.enPause ||
            !rebusSession.currentItem ||
            rebusSession.manche !== mancheEnCours ||
            rebusSession.expireAt !== expireAtManche
        ) {
            return;
        }

        const titreReponse =
            item[1].charAt(0).toUpperCase() + item[1].slice(1);

        rebusSession.timer = null;
        rebusSession.currentItem = null;
        rebusSession.expireAt = 0;

        const transitionAt = Date.now() + 4000;

        rebusSession.transition = 'manche_expiree';
        rebusSession.prochaineTransitionAt = transitionAt;

        sauvegarderEtatRebus();

        await channel.send({
            content: rebusExpiredContent315(mancheEnCours,item),
            components: [buildDailyGameNotificationRow()]
        }).catch(console.error);

        if (mancheEnCours >= totalManchesRebus()) {
            setTimeout(() => {
                if (
                    rebusSession === sessionMinuterie &&
                    rebusSession.active &&
                    rebusSession.manche === mancheEnCours &&
                    rebusSession.transition === 'manche_expiree'
                ) {
                    terminerSessionRebus(channel).catch(console.error);
                }
            }, Math.max(0, transitionAt - Date.now()));
            return;
        }

        if (rebusSession.aEuActiviteManche) {
            setTimeout(() => {
                if (
                    rebusSession === sessionMinuterie &&
                    rebusSession.active &&
                    rebusSession.manche === mancheEnCours &&
                    rebusSession.transition === 'manche_expiree'
                ) {
                    passerMancheSuivanteRebus(guild).catch(console.error);
                }
            }, Math.max(0, transitionAt - Date.now()));
        } else {
            mettreEnPauseSessionRebus(channel, guild, mancheEnCours);
        }
    }, Math.max(0, expireAtManche - Date.now()));
}

async function verifierReponseRebus(message) {
    if (
        !rebusSession.active ||
        rebusSession.enPause ||
        !rebusSession.currentItem ||
        !Number.isFinite(rebusSession.expireAt) ||
        Date.now() >= rebusSession.expireAt ||
        Date.now() >= rebusSession.limite16hTimestamp
    ) {
        return false;
    }

    const raw = message.content.trim().toLowerCase();
    const guessNorm = normaliserRebus(raw);
    if (!guessNorm || guessNorm.length < 1) return false;

    rebusSession.aEuActiviteManche = true;
    if (!Array.isArray(rebusSession.participants)) rebusSession.participants = Object.keys(rebusSession.scores || {});
    if (!message.author.bot && !rebusSession.participants.includes(message.author.id)) {
        rebusSession.participants.push(message.author.id);
        sauvegarderEtatRebus();
    }
    minijeuxBridge.trackBattlePassProgress?.(message.author.id, 'rebus_part', 1);

    const item = rebusSession.currentItem;
    const reponsesValides = item.slice(1).map(r => normaliserRebus(r));

    // Prise en charge spéciale pour "H"
    const isHSpecial = reponsesValides.includes('h') && (
        guessNorm === 'h' || raw === 'h' || raw === 'la série h' || raw === 'la serie h' || raw === 'série h' || raw === 'serie h'
    );

    // Détection "Tu brûles !" / tolérance d'une petite faute d'orthographe (distance de Levenshtein <= 1 pour les mots de 5+ lettres)
    if (!reponsesValides.includes(guessNorm) && !isHSpecial && guessNorm.length >= 5) {
        const estTresProche = reponsesValides.some(rep => {
            if (Math.abs(rep.length - guessNorm.length) > 1) return false;
            return distanceLevenshtein(rep, guessNorm) === 1;
        });
        if (estTresProche) {
            await message.react('🔥').catch(() => {});
        }
    }

    if (reponsesValides.includes(guessNorm) || isHSpecial) {
        clearTimeout(rebusSession.timer);
        rebusSession.timer = null;
        rebusSession.currentItem = null;
        rebusSession.expireAt = 0;

        const uid = message.author.id;

        rebusSession.scores[uid] =
            (rebusSession.scores[uid] || 0) + 1;

        // La manche n'est plus jouable.
        // La prochaine manche sera lancée après le délai prévu.
        rebusSession.transition = 'manche_resolue';
        rebusSession.prochaineTransitionAt = Date.now() + 4000;

        sauvegarderEtatRebus();

        minijeuxBridge.trackBattlePassProgress?.(uid, 'rebus_win', 1);
        minijeuxBridge.trackBattlePassProgress?.(uid, 'minijeu_win', 1);

        const { MessageFlags } = require('discord.js');
        const titreReponse = item[1].charAt(0).toUpperCase() + item[1].slice(1);
        await message.reply({ 
            content: rebusCorrectContent315(uid,item),
            flags: [MessageFlags.SuppressNotifications],
            allowedMentions: { repliedUser: false }
        });

        const sessionResolue = rebusSession;
        const mancheResolue = rebusSession.manche;
        const transitionAt = rebusSession.prochaineTransitionAt;

        setTimeout(() => {
            if (
                rebusSession !== sessionResolue ||
                !rebusSession.active ||
                rebusSession.manche !== mancheResolue ||
                rebusSession.transition !== 'manche_resolue'
            ) {
                return;
            }

            passerMancheSuivanteRebus(message.guild).catch(console.error);
        }, Math.max(0, transitionAt - Date.now()));

        return true;
    }
    return false;
}

async function terminerSessionRebus(channel) {
    // Empêcher deux clôtures simultanées dans le même processus.
    if (rebusSession.clotureEnCours) return;

    if (
        !rebusSession.active &&
        rebusSession.transition === 'terminee'
    ) {
        return;
    }

    rebusSession.clotureEnCours = true;

    clearTimeout(rebusSession.timer);
    clearTimeout(rebusSession.limite16hTimer);

    rebusSession.timer = null;
    rebusSession.limite16hTimer = null;

    rebusSession.active = false;
    rebusSession.enPause = false;
    rebusSession.currentItem = null;
    rebusSession.expireAt = 0;
    rebusSession.prochaineTransitionAt = 0;

    // Les récompenses ne sont pas encore attribuées.
    // Cet état devra être traité par la restauration.
    rebusSession.transition = 'cloture_en_cours';

    sauvegarderEtatRebus();

    const scoresList = Object.entries(rebusSession.scores)
        .sort((a, b) => b[1] - a[1]);

    const rebusStats = minijeuxBridge.getRebusStats();

    if (scoresList.length === 0) {
        const participation = await minijeuxBridge.grantTcgPoints?.(rebusSession.participants || [], 3, `rebus:${rebusSession.dateKey}`, 0) || [];
        await minijeuxBridge.saveNow();
        const embedNul = new EmbedBuilder()
            .setColor(0xe74c3c)
            .setTitle('🏁 Fin du Rébus Regaïen')
            .setDescription(`Aucun point n'a été marqué aujourd'hui !\nRendez-vous demain à **15h00** pour une nouvelle session !` + formatMotusParticipation(participation))
            .setFooter({text:'!jeux pour les horaires, stats et notifications'});
        rebusSession.transition = 'terminee';
        rebusSession.clotureEnCours = false;
        sauvegarderEtatRebus();

        await channel.send({...await dailyResultPayload315(channel.guild,{game:'rebus',scores:{},participants:rebusSession.participants||[],participation}),components:[buildRebusActionRow()]}).catch(console.error);
        return;
    }

    const maxScore = scoresList[0][1];
    const weekKey = getMinijeuxWeekKey();
    const sessionKey = String(rebusSession.dateKey);

    for (const [uid, pts] of scoresList) {
        if (!rebusStats[uid]) {
            rebusStats[uid] = {
                victoires: 0,
                points: 0,
                parties: 0,
                hebdo: {}
            };
        }

        const stats = rebusStats[uid];

        if (!stats.sessionsComptabilisees) {
            stats.sessionsComptabilisees = {};
        }

        if (stats.sessionsComptabilisees[sessionKey]) {
            continue;
        }

        stats.points += pts;
        stats.parties++;

        if (!stats.hebdo) stats.hebdo = {};

        stats.hebdo[weekKey] =
            (stats.hebdo[weekKey] || 0) + pts;

        if (pts === maxScore) {
            stats.victoires++;
        }

        stats.sessionsComptabilisees[sessionKey] = true;
    }

    minijeuxBridge.demanderSauvegarde();

    // Gestion propre des médailles avec ex-æquo (tous les premiers ont 🥇)
    let rangActuel = 1;
    const lignesPodium = scoresList.map(([uid, pts], i) => {
        if (i > 0 && pts < scoresList[i - 1][1]) rangActuel = i + 1;
        const med = rangActuel === 1 ? '🥇' : rangActuel === 2 ? '🥈' : rangActuel === 3 ? '🥉' : `**${rangActuel}.**`;
        return `${med} <@${uid}> — **${pts} point${pts > 1 ? 's' : ''}**`;
    }).join('\n');

    const vainqueursIds = scoresList.filter(s => s[1] === maxScore).map(s => s[0]);

    const rewardKey = `rebus:${rebusSession.dateKey}`;

    // Une seule clé par session et membre, y compris les ex æquo.
    const credits={};
    for(const group of rebusRewardGroups315(Object.fromEntries(scoresList),rebusSession.participants||[])){
        if(!group.ids.length)continue;
        const awarded=await minijeuxBridge.grantTcgPoints?.(group.ids,group.points,rewardKey,group.gems)||[];
        for(const id of awarded)credits[id]={points:group.points,gems:group.gems};
    }
    await minijeuxBridge.saveNow();

    const rowStats = buildRebusActionRow();

    const { MessageFlags } = require('discord.js');
    await channel.send({
        ...await dailyResultPayload315(channel.guild,{game:'rebus',scores:Object.fromEntries(scoresList),winners:vainqueursIds,participants:rebusSession.participants||[],credits}),
        components: [rowStats],
        flags: [MessageFlags.SuppressNotifications]
    });

    rebusSession.transition = 'terminee';
    rebusSession.clotureEnCours = false;

    sauvegarderEtatRebus();
}

async function handleRebusMessage(message, response, client, helpers) {
    const rawContent = message.content.trim();
    const args = rawContent.split(/\s+/);
    const cmd = args[0]?.toLowerCase();

    if (cmd === '!rebussolve') {
        if (message.author.id !== EPSYS_ID) return true;
        const test = args[1]?.toLowerCase() === 'test';
        if (test) {
            const sessionTest = rebusTestSessions.get(message.channel.id);
            const item = sessionTest?.item;
            const active = Array.isArray(item) && item.length > 1 && Date.now() < sessionTest.expireAt;
            return envoyerSolutionPrivee(message, '🔐 Solution du Rébus · Test',
                active ? item[0] + '\n**Réponse :** ' + item.slice(1).map(String).join(' / ') : 'Aucun Rébus test actif dans ce salon.', 0xf39c12);
        }
        const items = rebusSession.items;
        if (!rebusSession.active || !Array.isArray(items) || !items.length || (rebusSession.limite16hTimestamp && Date.now() >= rebusSession.limite16hTimestamp)) {
            return envoyerSolutionPrivee(message, '🔐 Solutions du Rébus', 'Aucune session officielle de Rébus n’est actuellement active.', 0xf39c12);
        }
        const manche = Number(rebusSession.manche) || 0;
        const current = Boolean(rebusSession.currentItem && !rebusSession.enPause && Date.now() < rebusSession.expireAt);
        const lines = items.map((item, index) => {
            const n = index + 1;
            const status = n > manche ? '⏳ À venir' : n === manche && current ? '🟢 En cours' : '✅ Passée';
            const answer = Array.isArray(item) ? item.slice(1).map(String).join(' / ') : '';
            return '**Manche ' + n + '/' + items.length + ' — ' + status + '**\n' +
                (Array.isArray(item) ? String(item[0]) + '\n' : '') + '**Réponse :** ' + (answer || 'Indisponible');
        });
        return envoyerSolutionPrivee(message, '🔐 Solutions du Rébus', '🎭 **Thème :** ' + (rebusSession.themeNom || 'Inconnu') +
            (rebusSession.enPause ? '\n⏸️ Session en pause' : '') + '\n\n' + lines.join('\n\n'), rebusSession.themeCouleur || 0xf39c12);
    }

    // Commande Epsys pour donner un indice immédiatement
    if (cmd === '!rebus' && args[1]?.toLowerCase() === 'indice') {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }
        if (!rebusSession.active || !rebusSession.currentItem) {
            await message.reply("Aucune manche de Rébus n'est en cours actuellement.");
            return true;
        }
        const indice = genererIndiceRebus(rebusSession.currentItem);
        await message.channel.send(indice);
        return true;
    }

    // Commande Epsys pour décider manuellement du rébus de la prochaine session
    if (cmd === '!rebus' && (args[1]?.toLowerCase() === 'set' || args[1]?.toLowerCase() === 'force')) {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        const query = args.slice(2).join(" ").trim();
        if (!query) {
            await message.reply(
                "Usage :\n" +
                "• Choisir un titre existant : `!rebus force titanic`\n" +
                "• Définir un rébus complet : `!rebus force 🚢🧊💔 Titanic`"
            );
            return true;
        }

        // Cas 1 : Rébus complet avec emojis en premier argument
        let itemChoisi = null;
        if (/\p{Extended_Pictographic}/u.test(args[2]) && args[3]) {
            const emojis = args[2];
            const reponse = args.slice(3).join(" ").trim().toLowerCase();
            itemChoisi = [emojis, reponse];
        } else {
            // Cas 2 : Recherche dans tous les pools existants
            const queryNorm = normaliserRebus(query);
            const tousLesPools = [...REBUS_FILMS, ...REBUS_JEUX, ...REBUS_SERIES, ...REBUS_ANIMES];
            itemChoisi = tousLesPools.find(item => item.slice(1).some(rep => normaliserRebus(rep) === queryNorm || rep.toLowerCase().includes(query.toLowerCase())));
        }

        if (!itemChoisi) {
            await message.reply(`❌ Aucun rébus trouvé pour **« ${query} »**. Tu peux aussi définir les emojis directement : \`!rebus force 🚢🧊💔 Titanic\``);
            return true;
        }

        const motusDataRef = minijeuxBridge.getMotusData() || {};
        motusDataRef.prochainRebusForce = itemChoisi;
        minijeuxBridge.demanderSauvegarde();

        const titreAffiche = itemChoisi[1].charAt(0).toUpperCase() + itemChoisi[1].slice(1);
        await message.reply(`✅ Le prochain Rébus de la manche 1 sera : **${itemChoisi[0]}** (*${titreAffiche}*) !`);
        return true;
    }

    // Commande de test Rébus (Epsys-only)
    if (cmd === '!rebustest') {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande de test est réservée à Epsys.");
            return true;
        }

        const dateKey = getMotusDateKey();
        const theme = getRebusThemeDuJour(dateKey);
        const itemAlea = theme.pool[Math.floor(Math.random() * theme.pool.length)];
        const expireAt = Date.now() + 5 * 60 * 1000;

        rebusTestSessions.set(message.channel.id, {
            item: itemAlea,
            expireAt,
            themeNom: theme.nom
        });

        const embedTest = buildRebusEmbed(1,itemAlea,expireAt);

        const rowStop = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`stop_test_rebus_${message.channel.id}`)
                .setLabel('🛑 Stopper le mini-jeu')
                .setStyle(ButtonStyle.Danger)
        );

        await message.reply({
            content: `🧪 **[MODE TEST] Rébus solo lancé !**`,
            embeds: [embedTest],
            components: [rowStop]
        });
        return true;
    }

    // Gestion des réponses dans un salon de test Rébus
    if (rebusTestSessions.has(message.channel.id) && !message.content.startsWith('!')) {
        const sTest = rebusTestSessions.get(message.channel.id);
        if (sTest && Date.now() < sTest.expireAt) {
            const guessNorm = normaliserRebus(message.content);
            const reponsesValides = sTest.item.slice(1).map(r => normaliserRebus(r));

            if (reponsesValides.includes(guessNorm)) {
                rebusTestSessions.delete(message.channel.id);
                const titreReponse = sTest.item[1].charAt(0).toUpperCase() + sTest.item[1].slice(1);
                await message.reply({content:rebusCorrectContent315(message.author.id,sTest.item),allowedMentions:{parse:[],repliedUser:false}});
                await message.channel.send({...await dailyResultPayload315(message.guild,{game:'rebus',scores:{[message.author.id]:1},winners:[message.author.id],participants:[message.author.id],credits:{[message.author.id]:{points:10,gems:3}}}),components:[buildRebusActionRow()]});
                return true;
            }
        }
    }

    // 1. Détection si la session était en pause pour inactivité et qu'un membre écrit dans le salon
    if (message.channel.id === REBUS_CHANNEL_ID && rebusSession.active && rebusSession.enPause && !message.content.startsWith('!')) {
        if (Date.now() >= rebusSession.limite16hTimestamp) {
            verifierFin16hRebus(message.guild);
            return false;
        }

        rebusSession.enPause = false;
        rebusSession.transition = 'reprise_en_attente';
        rebusSession.prochaineTransitionAt = Date.now() + 4000;

        sauvegarderEtatRebus();

        const sessionReprise = rebusSession;
        const manchePrecedente = rebusSession.manche;
        const transitionAt = rebusSession.prochaineTransitionAt;

        await message.channel.send(
            `▶️ Un membre est présent ! <@${message.author.id}> relance la partie. La manche **${manchePrecedente + 1}/${totalManchesRebus()}** commence dans 4 secondes...`
        ).catch(console.error);

        setTimeout(() => {
            if (
                rebusSession !== sessionReprise ||
                !rebusSession.active ||
                rebusSession.enPause ||
                rebusSession.manche !== manchePrecedente ||
                rebusSession.transition !== 'reprise_en_attente'
            ) {
                return;
            }

            rebusSession.transition = 'transition_en_cours';
            rebusSession.prochaineTransitionAt = 0;
            sauvegarderEtatRebus();

            passerMancheSuivanteRebus(message.guild).catch(console.error);
        }, Math.max(0, transitionAt - Date.now()));

        return false;
    }

    // 2. Détection des réponses en cours dans le salon Rébus
    if (
        message.channel.id === REBUS_CHANNEL_ID &&
        rebusSession.active &&
        !rebusSession.enPause &&
        rebusSession.currentItem &&
        !message.content.startsWith('!')
    ) {
        const sessionCourante = rebusSession;
        const mancheCourante = rebusSession.manche;
        const expireAt = rebusSession.expireAt;

        if (
            Date.now() >= expireAt ||
            Date.now() >= rebusSession.limite16hTimestamp
        ) {
            return false;
        }

        if (!rebusSession.aEuActiviteManche) {
            rebusSession.aEuActiviteManche = true;
            sauvegarderEtatRebus();
        }

        if (await verifierReponseRebus(message)) return true;

        // La réponse peut avoir été résolue ou la manche terminée
        // pendant une opération Discord asynchrone.
        if (
            rebusSession !== sessionCourante ||
            !rebusSession.active ||
            rebusSession.enPause ||
            !rebusSession.currentItem ||
            rebusSession.manche !== mancheCourante ||
            rebusSession.expireAt !== expireAt ||
            Date.now() >= expireAt
        ) {
            return false;
        }

        rebusSession.compteurMessages =
            (rebusSession.compteurMessages || 0) + 1;

        if (rebusSession.compteurMessages >= 15) {
            rebusSession.compteurMessages = 0;

            const embedRappel = buildRebusEmbed(
                rebusSession.manche,
                rebusSession.currentItem,
                rebusSession.expireAt
            );

            await message.channel.send({
                content: '🔔 **Rappel du rébus à deviner :**',
                embeds: [embedRappel]
            }).catch(console.error);
        }

        return false;
    }

    // Commande de redémarrage d'urgence / forçage Rébus (Epsys-only) : !rebusforce ou !rebus restart
    if (cmd === '!rebusforce' || (cmd === '!rebus' && (rawContent.split(/\s+/)[1]?.toLowerCase() === 'restart' || rawContent.split(/\s+/)[1]?.toLowerCase() === 'relancer'))) {
        if (message.author.id !== EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        // Annulation et nettoyage complet de l'ancienne session
        if (rebusSession.timer) clearTimeout(rebusSession.timer);
        if (rebusSession.limite16hTimer) clearTimeout(rebusSession.limite16hTimer);
        rebusSession.active = false;
        rebusSession.enPause = false;
        rebusSession.currentItem = null;

        await message.reply("♻️ **Session Rébus précédente fermée !** Lancement immédiat d'une toute nouvelle session (7 manches de 5 min)...");
        if (message.guild) {
            await lancerSessionRebus(message.guild, true);
        }
        return true;
    }

    // 3. Commande !rebus
    if (cmd === '!rebus' || cmd === '!decodeur' || cmd === '!emojis' || response?.needsRebus) {
        const { jourStr, h, m, timestamp } = tempsAvantProchainRebus();
        let desc = `Le prochain Rébus Regaïen aura lieu **${jourStr} à 15h00** (dans **${h}h ${m}min**, <t:${timestamp}:R>) !\n\n` +
                   `📍 **Salon officiel :** <#${REBUS_CHANNEL_ID}>\n` +
                   `-# *Thème mystère révélé au début de la partie.*`;

        if (rebusSession.active && rebusSession.enPause) {
            desc = `⏸️ **Le Rébus Regaïen est EN PAUSE pour inactivité !**\n\n` +
                   `📍 **Salon officiel :** <#${REBUS_CHANNEL_ID}>\n` +
                   `📍 **Prochaine manche :** ${rebusSession.manche + 1}/${totalManchesRebus()}\n` +
                   `👉 Rendez-vous dans le salon et écrivez un message (ou cliquez sur le bouton) pour relancer la partie avant **16h00** !`;
        } else if (rebusSession.active && rebusSession.currentItem) {
            const expireTimestamp = Math.floor(rebusSession.expireAt / 1000);
            desc = `🎮 **Le Rébus Regaïen est EN COURS !**\n\n` +
                   `📍 **Joue directement dans :** <#${REBUS_CHANNEL_ID}>\n` +
                   `📍 **Manche en cours :** ${rebusSession.manche}/${totalManchesRebus()}\n` +
                   `⏳ **Fin de la manche :** <t:${expireTimestamp}:R> !\n\n` +
                   `Prochaine session complète : **${jourStr} à 15h00** (<t:${timestamp}:R>).`;
        }

        const embed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle(rebusSession.active ? '🧩 RÉBUS REGAÏEN EN COURS !' : '🧩 Rébus Regaïen Quotidien (15h00)')
            .setDescription(desc);

        await message.reply({ embeds: [embed], components: [buildRebusActionRow()] });
        return true;
    }

    if (cmd === '!rebustop') {
        await message.reply({ embeds: [buildRebusTopEmbed(message.guild)] });
        return true;
    }

    // 3. Commande !rebusstats
    if (cmd === '!rebusstats' || cmd === '!rebusstat' || response?.needsRebusStats) {
        let cible = message.mentions.members.first();
        if (!cible) {
            const query = message.content.trim().split(/\s+/).slice(1).join(" ");
            if (query && helpers?.findMemberByName) cible = helpers.findMemberByName(message.guild, query).found;
        }
        if (!cible) cible = message.member;

        const embed = buildRebusStatsEmbed(cible);
        await message.reply({ embeds: [embed] });
        return true;
    }

    return false;
}

async function handleRebusButton(interaction) {
    if (!interaction.isButton()) return false;

    const rebusHomeMatch = interaction.customId.match(/^minijeux:(home|close):rebus:(\d{17,20})$/);
    if (rebusHomeMatch) {
        const [, action, ownerId] = rebusHomeMatch;
        if (interaction.user.id !== ownerId) {
            await interaction.reply({ content: buildMiniJeuxOwnerMismatchMessage(interaction, ownerId), flags: 64 });
            return true;
        }
        if (action === 'home') {
            await interaction.update({
                embeds: [buildMiniJeuxHomeEmbed('rebus')],
                components: [buildMiniJeuxHomeRow('rebus', ownerId)]
            });
        } else {
            await closePersonalMenu(interaction);
        }
        return true;
    }

    if (interaction.customId.startsWith('stop_test_rebus_')) {
        if (interaction.user.id !== EPSYS_ID) {
            await interaction.reply({ content: "Seule Epsys peut arrêter ce test.", flags: 64 });
            return true;
        }
        const chId = interaction.customId.replace('stop_test_rebus_', '');
        const session = rebusTestSessions.get(chId);
        const reponse = session?.item ? session.item[1] : 'inconnue';
        rebusTestSessions.delete(chId);
        await interaction.update({ components: [] });
        await interaction.channel.send(`🛑 **Test Rébus arrêté !** La réponse était : **${reponse}**.`);
        return true;
    }

    if (interaction.customId === 'rebus_view_stats' || interaction.customId.startsWith('rebus_view_stats_')) {
        const member = interaction.member;
        const embed = buildRebusStatsEmbed(member);
        await interaction.reply({ embeds: [embed], components: [buildMiniJeuxNavigationRow('rebus', interaction.user.id)], flags: 64 });
        return true;
    }

    if (interaction.customId === 'rebus_view_guide' || interaction.customId.startsWith('rebus_view_guide_')) {
        await interaction.reply({ embeds: [buildRebusGuideEmbed()], components: [buildMiniJeuxNavigationRow('rebus', interaction.user.id)], flags: 64 });
        return true;
    }

    // Bouton de reprise de session mise en pause pour inactivité
    if (interaction.customId === 'rebus_reprendre') {
        if (!rebusSession.active || !rebusSession.enPause) {
            return interaction.reply({ content: "La session n'est pas en pause actuellement.", flags: 64 });
        }
        if (Date.now() >= rebusSession.limite16hTimestamp) {
            await interaction.reply({ content: "⏰ Il est 16h00 passé, la session de rébus d'aujourd'hui est terminée !", flags: 64 });
            verifierFin16hRebus(interaction.guild);
            return true;
        }

        rebusSession.enPause = false;
        rebusSession.transition = 'reprise_en_attente';
        rebusSession.prochaineTransitionAt = Date.now() + 4000;

        sauvegarderEtatRebus();

        const sessionReprise = rebusSession;
        const manchePrecedente = rebusSession.manche;
        const transitionAt = rebusSession.prochaineTransitionAt;

        await interaction.reply({
            content: `▶️ <@${interaction.user.id}> relance le Rébus ! La manche **${manchePrecedente + 1}/${totalManchesRebus()}** commence dans 4 secondes...`
        });

        setTimeout(() => {
            if (
                rebusSession !== sessionReprise ||
                !rebusSession.active ||
                rebusSession.enPause ||
                rebusSession.manche !== manchePrecedente ||
                rebusSession.transition !== 'reprise_en_attente'
            ) {
                return;
            }

            passerMancheSuivanteRebus(interaction.guild).catch(console.error);
        }, Math.max(0, transitionAt - Date.now()));

        return true;
    }

    // Neutraliser les anciens boutons d'indice encore présents sur Discord.
    if (interaction.customId.startsWith('rebus_demander_indice_')) {
        await interaction.reply({
            content: "💡 Le bouton d'indice manuel a été supprimé. L'indice arrive automatiquement à mi-temps.",
            flags: 64
        });
        return true;
    }

    return false;
}

async function handleRebusSlash(interaction) {
    const commandName = interaction.commandName;

    if (commandName === 'rebus' || commandName === 'decodeur') {
        const { jourStr, h, m, timestamp } = tempsAvantProchainRebus();
        let desc = `Le prochain Rébus Regaïen aura lieu **${jourStr} à 15h00** (dans **${h}h ${m}min**, <t:${timestamp}:R>) !\n-# *Thème mystère révélé au début de la partie.*`;

        if (rebusSession.active && rebusSession.currentItem) {
            const expireTimestamp = Math.floor(rebusSession.expireAt / 1000);
            desc = `🎮 **Le Rébus Regaïen est EN COURS dans <#${REBUS_CHANNEL_ID}> !**\n\n` +
                   `📍 **Manche en cours :** ${rebusSession.manche}/${totalManchesRebus()}\n` +
                   `⏳ **Fin de la manche :** <t:${expireTimestamp}:R> !\n\n` +
                   `Prochaine session complète : **${jourStr} à 15h00** (<t:${timestamp}:R>).`;
        }

        const embed = new EmbedBuilder()
            .setColor(0xf39c12)
            .setTitle(rebusSession.active ? '🧩 RÉBUS REGAÏEN EN COURS !' : '🧩 Rébus Regaïen Quotidien (15h00)')
            .setDescription(desc)
            .setFooter({ text: 'Salon dédié : #rébus • 7 manches de 5 minutes chaque jour à 15h00' });

        return interaction.reply({ embeds: [embed], components: [buildRebusActionRow()] });
    }

    if (commandName === 'rebusstats') {
        const cible = interaction.options.getUser('membre') ?? interaction.user;
        const member = interaction.guild?.members.cache.get(cible.id) ?? interaction.member;
        return interaction.reply({ embeds: [buildRebusStatsEmbed(member)] });
    }

    if (commandName === 'rebustop') {
        return interaction.reply({ embeds: [buildRebusTopEmbed(interaction.guild)] });
    }

    return false;
}

// ==========================================
//   LOGIQUE DU PANNEAU !JEUPTS (EPSYS-ONLY)
// ==========================================

const JEUPTS_LABELS = {
    'motus_victoires': '🟩 Motus — Victoires',
    'motus_parties': '🟩 Motus — Parties jouées',
    'rebus_points': '🧩 Rébus — Points totaux',
    'rebus_victoires': '🧩 Rébus — Victoires de session',
    'rebus_parties': '🧩 Rébus — Parties jouées',
    'pendu_points': '🪢 Pendu — Points totaux',
    'pendu_victoires': '🪢 Pendu — Victoires',
    'pendu_parties': '🪢 Pendu — Parties jouées'
};

function buildJeuPtsEmbed(guild, targetUserId, selectedStat = 'motus_victoires', feedback = null) {
    const member = guild?.members.cache.get(targetUserId);
    const nom = member?.displayName || `<@${targetUserId}>`;
    const avatar = serverAvatarURL(member,{ dynamic: true, size: 256 }) || null;

    const motusStats = minijeuxBridge.getMotusStats();
    const rebusStats = minijeuxBridge.getRebusStats();
    const penduStats = minijeuxBridge.getPenduStats ? minijeuxBridge.getPenduStats() : {};

    const m = motusStats[targetUserId] ?? { victoires: 0, parties: 0 };
    const r = rebusStats[targetUserId] ?? { points: 0, victoires: 0, parties: 0 };
    const p = penduStats[targetUserId] ?? { points: 0, victoires: 0, parties: 0 };

    const scoreGlobal = (m.victoires * 3) + r.points + p.points;

    let desc = `Panneau d'administration des scores de **${nom}**.\n\n`;
    if (feedback) {
        desc += `🔔 **Dernière action :** ${feedback}\n\n`;
    }
    desc += `👉 **Statistique actuellement ciblée :** **${JEUPTS_LABELS[selectedStat] || 'Non définie'}**\n` +
            `-# *Utilise les boutons ci-dessous pour modifier cette statistique spécifique.*`;

    const embed = new EmbedBuilder()
        .setColor(0xd4af37)
        .setTitle(`🎮 Gestionnaire des Scores — ${nom}`)
        .setDescription(desc)
        .addFields(
            {
                name: '🟩 MOTUS',
                value: `• **Victoires :** \`${m.victoires}\`\n• **Parties :** \`${m.parties}\``,
                inline: true
            },
            {
                name: '🧩 RÉBUS REGAÏEN',
                value: `• **Points :** \`${r.points}\`\n• **Victoires :** \`${r.victoires}\`\n• **Parties :** \`${r.parties}\``,
                inline: true
            },
            {
                name: '🪢 PENDU QUOTIDIEN',
                value: `• **Points :** \`${p.points}\`\n• **Victoires :** \`${p.victoires}\`\n• **Parties :** \`${p.parties}\``,
                inline: true
            },
            {
                name: '🏆 SCORE GLOBAL COMBINÉ',
                value: `🌟 **${scoreGlobal} points cumulés**\n-# *(3 pts / vic. Motus • 1 pt / manche Rébus • 3 pts / vic. Pendu)*`,
                inline: false
            }
        )
        .setFooter({ text: 'Commande Epsys-Only • Sauvegarde automatique' })
        .setTimestamp();

    if (avatar) embed.setThumbnail(avatar);
    return embed;
}

function buildJeuPtsComponents(targetUserId, selectedStat = 'motus_victoires') {
    const motusStats = minijeuxBridge.getMotusStats();
    const rebusStats = minijeuxBridge.getRebusStats();
    const penduStats = minijeuxBridge.getPenduStats ? minijeuxBridge.getPenduStats() : {};

    const m = motusStats[targetUserId] ?? { victoires: 0, parties: 0 };
    const r = rebusStats[targetUserId] ?? { points: 0, victoires: 0, parties: 0 };
    const p = penduStats[targetUserId] ?? { points: 0, victoires: 0, parties: 0 };

    const rowUser = new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
            .setCustomId(`jeupts:user:${selectedStat}`)
            .setPlaceholder('👤 Choisir un autre membre...')
    );

    const rowStat = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId(`jeupts:stat:${targetUserId}`)
            .setPlaceholder('🎯 Choisir la statistique à modifier...')
            .addOptions([
                { label: `🟩 Motus : Victoires (Actuel : ${m.victoires})`, value: 'motus_victoires', default: selectedStat === 'motus_victoires' },
                { label: `🟩 Motus : Parties jouées (Actuel : ${m.parties})`, value: 'motus_parties', default: selectedStat === 'motus_parties' },
                { label: `🧩 Rébus : Points totaux (Actuel : ${r.points} pts)`, value: 'rebus_points', default: selectedStat === 'rebus_points' },
                { label: `🧩 Rébus : Victoires (Actuel : ${r.victoires})`, value: 'rebus_victoires', default: selectedStat === 'rebus_victoires' },
                { label: `🧩 Rébus : Parties jouées (Actuel : ${r.parties})`, value: 'rebus_parties', default: selectedStat === 'rebus_parties' },
                { label: `🪢 Pendu : Points totaux (Actuel : ${p.points} pts)`, value: 'pendu_points', default: selectedStat === 'pendu_points' },
                { label: `🪢 Pendu : Victoires (Actuel : ${p.victoires})`, value: 'pendu_victoires', default: selectedStat === 'pendu_victoires' },
                { label: `🪢 Pendu : Parties jouées (Actuel : ${p.parties})`, value: 'pendu_parties', default: selectedStat === 'pendu_parties' }
            ])
    );

    const rowButtons = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`jeupts:act:${targetUserId}:${selectedStat}:add1`).setLabel('➕ +1').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`jeupts:act:${targetUserId}:${selectedStat}:add5`).setLabel('➕ +5').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`jeupts:act:${targetUserId}:${selectedStat}:sub1`).setLabel('➖ -1').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`jeupts:openmodal:${targetUserId}:${selectedStat}`).setLabel('✏️ Définir...').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`jeupts:act:${targetUserId}:${selectedStat}:reset`).setLabel('🗑️ Remise à 0').setStyle(ButtonStyle.Danger)
    );

    return [rowUser, rowStat, rowButtons];
}

function modifierStatMiniJeu(targetUserId, statKey, action, valeurDirecte = null) {
    const motusStats = minijeuxBridge.getMotusStats();
    const rebusStats = minijeuxBridge.getRebusStats();
    const penduStats = minijeuxBridge.getPenduStats ? minijeuxBridge.getPenduStats() : {};

    if (!motusStats[targetUserId]) motusStats[targetUserId] = { victoires: 0, parties: 0 };
    if (!rebusStats[targetUserId]) rebusStats[targetUserId] = { points: 0, victoires: 0, parties: 0 };
    if (!penduStats[targetUserId]) penduStats[targetUserId] = { points: 0, victoires: 0, parties: 0, hebdo: {} };

    let ref = null;
    let prop = null;

    if (statKey === 'motus_victoires') { ref = motusStats[targetUserId]; prop = 'victoires'; }
    else if (statKey === 'motus_parties') { ref = motusStats[targetUserId]; prop = 'parties'; }
    else if (statKey === 'rebus_points') { ref = rebusStats[targetUserId]; prop = 'points'; }
    else if (statKey === 'rebus_victoires') { ref = rebusStats[targetUserId]; prop = 'victoires'; }
    else if (statKey === 'rebus_parties') { ref = rebusStats[targetUserId]; prop = 'parties'; }
    else if (statKey === 'pendu_points') { ref = penduStats[targetUserId]; prop = 'points'; }
    else if (statKey === 'pendu_victoires') { ref = penduStats[targetUserId]; prop = 'victoires'; }
    else if (statKey === 'pendu_parties') { ref = penduStats[targetUserId]; prop = 'parties'; }

    if (!ref || !prop) return 0;

    if (action === 'add1') ref[prop] = (ref[prop] || 0) + 1;
    else if (action === 'add5') ref[prop] = (ref[prop] || 0) + 5;
    else if (action === 'sub1') ref[prop] = Math.max(0, (ref[prop] || 0) - 1);
    else if (action === 'reset') ref[prop] = 0;
    else if (action === 'set' && valeurDirecte !== null) ref[prop] = Math.max(0, valeurDirecte);

    minijeuxBridge.demanderSauvegarde();
    return ref[prop];
}

async function handleJeuPtsInteraction(interaction) {
    if (interaction.user.id !== EPSYS_ID) {
        return interaction.reply({ content: "Ce panneau est réservé à Epsys 😌", flags: 64 });
    }

    const id = interaction.customId;

    // 1. Changement de membre (UserSelectMenu)
    if (id.startsWith('jeupts:user:')) {
        const selectedStat = id.replace('jeupts:user:', '');
        const targetUserId = interaction.values[0];
        const embed = buildJeuPtsEmbed(interaction.guild, targetUserId, selectedStat);
        const components = buildJeuPtsComponents(targetUserId, selectedStat);
        await interaction.update({ embeds: [embed], components });
        return true;
    }

    // 2. Changement de stat ciblée (StringSelectMenu)
    if (id.startsWith('jeupts:stat:')) {
        const targetUserId = id.replace('jeupts:stat:', '');
        const selectedStat = interaction.values[0];
        const embed = buildJeuPtsEmbed(interaction.guild, targetUserId, selectedStat);
        const components = buildJeuPtsComponents(targetUserId, selectedStat);
        await interaction.update({ embeds: [embed], components });
        return true;
    }

    // 3. Actions rapides par boutons (+1, +5, -1, reset)
    if (id.startsWith('jeupts:act:')) {
        const [, , targetUserId, selectedStat, action] = id.split(':');
        const nouveauScore = modifierStatMiniJeu(targetUserId, selectedStat, action);

        const actionsTexte = {
            'add1': `✅ **+1** ajouté ! *(Nouveau score : **${nouveauScore}**)*`,
            'add5': `✅ **+5** ajoutés ! *(Nouveau score : **${nouveauScore}**)*`,
            'sub1': `➖ **-1** retiré ! *(Nouveau score : **${nouveauScore}**)*`,
            'reset': `🗑️ Statistique remise à **0** !`
        };

        const feedback = actionsTexte[action] || `Stat mise à jour : **${nouveauScore}**`;
        const embed = buildJeuPtsEmbed(interaction.guild, targetUserId, selectedStat, feedback);
        const components = buildJeuPtsComponents(targetUserId, selectedStat);
        await interaction.update({ embeds: [embed], components });
        return true;
    }

    // 4. Ouverture de la Modal de saisie directe
    if (id.startsWith('jeupts:openmodal:')) {
        const [, , targetUserId, selectedStat] = id.split(':');
        const modal = new ModalBuilder()
            .setCustomId(`jeupts:submodal:${targetUserId}:${selectedStat}`)
            .setTitle('Définir le score manuellement');

        const input = new TextInputBuilder()
            .setCustomId('jeupts_input_val')
            .setLabel(`Valeur pour ${JEUPTS_LABELS[selectedStat] || 'la stat'}`)
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Entre un nombre entier (ex: 12)')
            .setRequired(true);

        modal.addComponents(new ActionRowBuilder().addComponents(input));
        await interaction.showModal(modal);
        return true;
    }

    // 5. Validation de la Modal
    if (interaction.isModalSubmit() && id.startsWith('jeupts:submodal:')) {
        const [, , targetUserId, selectedStat] = id.split(':');
        const valStr = interaction.fields.getTextInputValue('jeupts_input_val').trim();
        const num = parseInt(valStr, 10);

        if (isNaN(num) || num < 0) {
            return interaction.reply({ content: "❌ Nombre invalide ! Entre un nombre entier positif.", flags: 64 });
        }

        const nouveauScore = modifierStatMiniJeu(targetUserId, selectedStat, 'set', num);
        const feedback = `✏️ Défini manuellement à **${nouveauScore}** !`;
        const embed = buildJeuPtsEmbed(interaction.guild, targetUserId, selectedStat, feedback);
        const components = buildJeuPtsComponents(targetUserId, selectedStat);
        await interaction.update({ embeds: [embed], components });
        return true;
    }

    return false;
}

async function restaurerSessionRebus(guild) {
    const etat = minijeuxBridge.getRebusSession?.();

    if (!etat || typeof etat !== 'object') {
        return false;
    }

    if (!etat.active && etat.transition !== 'cloture_en_cours') {
        return false;
    }

    if (
        !Array.isArray(etat.items) ||
        ![5, 7].includes(etat.items.length) ||
        !Number.isFinite(etat.limite16hTimestamp)
    ) {
        console.error('[RÉBUS] Sauvegarde de session invalide.');
        return false;
    }

    const channel = guild.channels.cache.get(REBUS_CHANNEL_ID)
        || await guild.channels.fetch(REBUS_CHANNEL_ID).catch(() => null);

    if (!channel) return false;

    if (rebusSession.timer) clearTimeout(rebusSession.timer);
    if (rebusSession.limite16hTimer) clearTimeout(rebusSession.limite16hTimer);

    rebusSession = {
        ...etat,
        items: etat.items.map(item => [...item]),
        currentItem: Array.isArray(etat.currentItem)
            ? [...etat.currentItem]
            : null,
        scores: { ...(etat.scores || {}) },
        timer: null,
        limite16hTimer: null,
        clotureEnCours: false
    };

    const sessionRestauree = rebusSession;

    if (rebusSession.transition === 'cloture_en_cours') {
        console.log('[RÉBUS] Reprise d’une clôture interrompue.');

        await terminerSessionRebus(channel);
        return true;
    }

    const executerTransition = async () => {
        const transitionsAutorisees = new Set([
            'lancement_en_attente',
            'manche_resolue',
            'manche_expiree',
            'reprise_en_attente'
        ]);

        if (
            rebusSession !== sessionRestauree ||
            !rebusSession.active ||
            rebusSession.enPause ||
            !transitionsAutorisees.has(rebusSession.transition) ||
            (
                Number(rebusSession.prochaineTransitionAt) > 0 &&
                Date.now() < rebusSession.prochaineTransitionAt
            )
        ) {
            return;
        }

        if (Date.now() >= rebusSession.limite16hTimestamp) {
            return verifierFin16hRebus(guild);
        }

        rebusSession.transition = 'transition_en_cours';
        rebusSession.prochaineTransitionAt = 0;
        sauvegarderEtatRebus();

        if (rebusSession.manche >= totalManchesRebus()) {
            return terminerSessionRebus(channel);
        }

        return passerMancheSuivanteRebus(guild);
    };

    const programmerTransition = () => {
        const attente = Math.max(
            0,
            (Number(rebusSession.prochaineTransitionAt) || Date.now()) - Date.now()
        );

        setTimeout(() => {
            executerTransition().catch(console.error);
        }, attente);
    };

    const tempsRestant16h = rebusSession.limite16hTimestamp - Date.now();

    if (tempsRestant16h <= 0) {
        verifierFin16hRebus(guild);
        return true;
    }

    rebusSession.limite16hTimer = setTimeout(
        () => verifierFin16hRebus(guild),
        tempsRestant16h
    );

    if (rebusSession.enPause) {
        console.log('[RÉBUS] Session restaurée en pause.');
        return true;
    }

    if (rebusSession.currentItem && rebusSession.expireAt > 0) {
        const manche = rebusSession.manche;
        const expireAt = rebusSession.expireAt;
        const item = rebusSession.currentItem;

        if (!rebusSession.indiceAffiche) {
            const debutManche = expireAt - 5 * 60 * 1000;
            const indiceAt = debutManche + 150 * 1000;

            setTimeout(async () => {
                if (
                    rebusSession !== sessionRestauree ||
                    !rebusSession.active ||
                    rebusSession.enPause ||
                    !rebusSession.currentItem ||
                    rebusSession.manche !== manche ||
                    rebusSession.expireAt !== expireAt ||
                    rebusSession.indiceAffiche ||
                    Date.now() >= expireAt
                ) {
                    return;
                }

                rebusSession.indiceAffiche = true;
                sauvegarderEtatRebus();

                await channel.send(genererIndiceRebus(item)).catch(console.error);
            }, Math.max(0, indiceAt - Date.now()));
        }

        rebusSession.timer = setTimeout(async () => {
            if (
                rebusSession !== sessionRestauree ||
                !rebusSession.active ||
                rebusSession.enPause ||
                !rebusSession.currentItem ||
                rebusSession.manche !== manche ||
                rebusSession.expireAt !== expireAt
            ) {
                return;
            }

            rebusSession.timer = null;
            rebusSession.currentItem = null;
            rebusSession.expireAt = 0;
            rebusSession.transition = 'manche_expiree';
            rebusSession.prochaineTransitionAt = Date.now() + 4000;

            sauvegarderEtatRebus();

            const titre = item[1].charAt(0).toUpperCase() + item[1].slice(1);

            await channel.send({
                content: `⏰ **Temps écoulé !** Personne n'a trouvé la manche ${manche}/${totalManchesRebus()}, c'était **${titre}** !`,
                components: [buildDailyGameNotificationRow()]
            }).catch(console.error);

            if (manche >= totalManchesRebus() || rebusSession.aEuActiviteManche) {
                programmerTransition();
            } else {
                rebusSession.prochaineTransitionAt = 0;
                mettreEnPauseSessionRebus(channel, guild, manche);
            }
        }, Math.max(0, expireAt - Date.now()));

        console.log(`[RÉBUS] Manche ${manche}/${totalManchesRebus()} restaurée.`);
        return true;
    }

    if (
        rebusSession.manche === 0 ||
        [
            'manche_resolue',
            'manche_expiree',
            'reprise_en_attente',
            'transition_en_cours'
        ].includes(rebusSession.transition)
    ) {
        if (rebusSession.transition === 'transition_en_cours') {
            rebusSession.transition = 'reprise_en_attente';
        }

        programmerTransition();
        console.log('[RÉBUS] Transition restaurée.');
        return true;
    }

    console.warn('[RÉBUS] État restauré sans minuterie identifiable.');
    return true;
}

const motusTransitions315=new WeakSet();
function enregistrerBilanMotus315(s,winner,winners=[],participants=[]){
    s.bilanManches||=[];
    const row={manche:s.manche||1,winner:winner||null,mot:s.mot,points:winners.length*10+participants.length*3,gems:winners.length*3,rewarded:[...winners],participation:[...participants],participants:Object.keys(s.tentatives||{})};
    if(!s.bilanManches.some(x=>x.manche===row.manche))s.bilanManches.push(row);
    minijeuxBridge.demanderSauvegarde();
}
function texteBilanMotus315(s){
    const rows=s.bilanManches||[];
    return rows.length?'\n\n**🏁 Bilan de la session**\n'+rows.map(x=>'Manche '+x.manche+' — '+(x.winner?'<@'+x.winner+'>':'aucun.e gagnant.e')+' • '+x.mot+' • '+x.points+' pts / '+x.gems+' 💎 distribués').join('\n'):'';
}
function programmerSuiteMotus315(guild,s){
    if(!guild||!s.nextRoundAt)return;
    const timer=setTimeout(()=>verifierSuiteMotus315(guild).catch(console.error),Math.max(0,s.nextRoundAt-Date.now()));
    timer.unref?.();
}
async function verifierSuiteMotus315(guild){
    const s=minijeuxBridge.getMotusData();
    if(!guild||!s?.mot||motusTransitions315.has(s))return false;
    const channel=guild.channels.cache.get(MOTUS_CHANNEL_ID);
    if(!channel)return false;
    motusTransitions315.add(s);
    try{
        const manche=s.manche||1,total=s.totalManches||2;
        if(!s.termine&&s.expireAt&&Date.now()>=s.expireAt){
            s.termine=true;s.vainqueurId=null;
            if(manche<total){s.nextRoundAt=Date.now()+15000;s.enAttenteManche2=true;}
            const key='motus:'+s.dateKey+':'+s.heureSession+':'+manche;
            const participants=await rewardMotusParticipation(s,null,key);
            enregistrerBilanMotus315(s,null,[],participants);
            await minijeuxBridge.saveNow();
            await channel.send({embeds:[new EmbedBuilder().setColor(0xe74c3c).setTitle('⏰ Temps écoulé — Manche '+manche+'/'+total).setDescription('Le mot était **'+s.mot+'** !'+formatMotusParticipation(participants)+(manche<total?'\n\nLa manche suivante commence dans 15 secondes !':texteBilanMotus315(s))).setFooter({text:'!jeux pour les horaires, stats et notifications'})],components:[buildDailyGameNotificationRow()]}).catch(console.error);
            programmerSuiteMotus315(guild,s);
            return true;
        }
        if(!s.termine||!s.nextRoundAt||Date.now()<s.nextRoundAt||manche>=total)return false;
        const key='motus:'+s.dateKey+':'+s.heureSession+':'+manche;
        const winner=s.vainqueurId;
        if(!s.bilanManches?.some(x=>x.manche===manche)){
            const winners=winner?await minijeuxBridge.grantTcgPoints([winner],10,key,3):[];
            const participants=await rewardMotusParticipation(s,winner,key);
            enregistrerBilanMotus315(s,winner,winners,participants);
        }
        const longueur=s.longueur||(s.heureSession===19?7:6),next=manche+1;
        const words=s.motsDeSession||[s.mot],dico=longueur===7?MOTUS_7_LETTRES:MOTUS_6_LETTRES;
        let mot=getMotDuJour(Number(String(s.dateKey).split('_')[0])+5555*manche,longueur);
        if(words.includes(mot)||!mot)mot=dico.find(w=>!words.includes(w));
        const sent=await channel.send({content:'📢 **C’EST PARTI POUR LA MANCHE '+next+'/'+total+' !**',embeds:[buildMotusEmbed(mot,s.dateKey,longueur,next,total)],components:[buildMotusActionRow()]});
        if(minijeuxBridge.getMotusData()!==s){await sent.delete().catch(()=>{});return false;}
        Object.assign(s,{mot,longueur,manche:next,motsDeSession:[...words,mot],termine:false,vainqueurId:null,tentatives:{},expireAt:Date.now()+3600000,messageId:sent.id,nextRoundAt:0,enAttenteManche2:false});
        await minijeuxBridge.saveNow();return true;
    }finally{motusTransitions315.delete(s);}
}
function isRebusSessionActive() {
    return Boolean(rebusSession.active);
}

module.exports = {
    prepareMotusEmojis, rewardExpiredMotus315, formatMotusParticipation, dailyGameLaunchPing, sendDailyGameNotificationOverflow, verifierSuiteMotus315,
    buildDailyGameNotificationButton, buildDailyGameNotificationRow, dailyResultPayload315, dailyGameCanvasStyle315, cleanDailyGameName315,
    buildJeuPtsEmbed, buildJeuPtsComponents,
    MOTUS_CHANNEL_ID,
    REBUS_CHANNEL_ID,
    isRebusSessionActive,
    initMinijeuxState,
    initMotusState,
    getMotusDateKey,
    getMotDuJour,
    evaluerMotus,
    buildMotusEmbed,
    buildMotusStatsEmbed,
    envoyerMotusQuotidien,
    tempsAvantProchainMotus,
    handleMotusMessage,
    handleMotusButton,
    handleMotusSlash,
    lancerSessionRebus,
    restaurerSessionRebus,
    handleRebusMessage,
    handleRebusButton,
    handleRebusSlash
};
