const {serverAvatarURL,fetchServerAvatarURL}=require('./avatars.js');
const {closeButton: qolCloseButton,closeRow: qolCloseRow,closePersonalMenu,sendPersonalMenu}=require('./qol.js');
/**
 * Module Battle Pass pour Cacabot (Regaïa)
 * Commandes : !bp, !pass, !battlepass et leurs équivalents Slash
 */

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    StringSelectMenuBuilder,
    ButtonStyle
} = require('discord.js');

const XP_PAR_NIVEAU = 500;
const NIVEAU_MAX = 25;
const REGADEX_PALIERS=require('./regadex315.js').BP;

let bpBridge = {
    client: null,
    getBattlePassData: () => ({}),
    demanderSauvegarde: () => {},
    crediterInventaireRoulette: () => {},
    crediterRegaDex: () => 0,
    declencherHappyHourRoulette: () => {},
    rouletteBouclierActif: null,
    rouletteRedirectCharges: null,
    EPSYS_ID: '436218312574107658'
};

function initBattlePassState(bridge) {
    bpBridge = { ...bpBridge, ...bridge };
}

// ==========================================
//  DÉFINITION DES QUÊTES
// ==========================================

const QUETES_QUOTIDIENNES_POOL = [
    // ==========================================
    //  TIER 1 : FACILES (50 XP)
    // ==========================================
    { id: 'petit_coucou', tier: 'facile', xp: 50, desc: 'Envoyer au moins 10 messages naturels sur le serveur', objectif: 10, type: 'message' },
    { id: 'lancer_des', tier: 'facile', xp: 50, desc: 'Faire son 1er tirage de roulette de la journée (!rlt go)', objectif: 1, type: 'roulette_roll' },
    { id: 'double_jet', tier: 'facile', xp: 50, desc: 'Effectuer 2 tirages de roulette dans la journée', objectif: 2, type: 'roulette_roll' },
    { id: 'papotage_rapide', tier: 'facile', xp: 50, desc: 'Discuter au moins 5 minutes en salon vocal avec du monde', objectif: 5, type: 'vocal_min' },
    { id: 'citoyen_engage', tier: 'facile', xp: 50, desc: 'Voter sur une suggestion active dans #suggestions', objectif: 1, type: 'sugg_vote' },
    { id: 'noctambule_matinal', tier: 'facile', xp: 50, desc: 'Poster un message entre 00h et 08h du matin', objectif: 1, type: 'message_nuit' },
    { id: 'pause_midi', tier: 'facile', xp: 50, desc: 'Envoyer au moins 3 messages entre 12h et 14h', objectif: 3, type: 'message_midi' },
    { id: 'curieux_stats', tier: 'facile', xp: 50, desc: 'Consulter son état ou ses malus roulette (!rlt state)', objectif: 1, type: 'rlt_state' },
    { id: 'tour_salons', tier: 'facile', xp: 50, desc: 'Parler dans au moins 2 salons textuels différents', objectif: 2, type: 'salons_diff' },
    { id: 'assiduite_soir', tier: 'facile', xp: 50, desc: 'Participer à une discussion après 19h', objectif: 3, type: 'message_soir' },
    { id: 'client_casino', tier: 'facile', xp: 50, desc: 'Faire un tirage de roulette sans aucun bonus ni malus actif', objectif: 1, type: 'roulette_neutre' },
    { id: 'garder_rythme', tier: 'facile', xp: 50, desc: 'Envoyer des messages à au moins 2 heures d\'intervalle', objectif: 2, type: 'heures_diff' },
    { id: 'decouverte_inventaire', tier: 'facile', xp: 50, desc: 'Consulter son inventaire de récompenses (!rlt claim)', objectif: 1, type: 'rlt_claim_check' },
    { id: 'tirage_matinal', tier: 'facile', xp: 50, desc: 'Faire un tirage de roulette avant midi', objectif: 1, type: 'roulette_matin' },
    { id: 'debut_soiree', tier: 'facile', xp: 50, desc: 'Envoyer au moins 5 messages entre 18h et 20h', objectif: 5, type: 'message_soir_debut' },
    { id: 'reaction_commu', tier: 'facile', xp: 50, desc: 'Réagir avec un emoji sous les messages de 3 membres', objectif: 3, type: 'reaction_add' },
    { id: 'coup_essai_motus', tier: 'facile', xp: 50, desc: 'Proposer 1 mot au Motus du matin (10h) ou du soir (19h)', objectif: 1, type: 'minijeu_essai' },
    { id: 'premiere_lettre', tier: 'facile', xp: 50, desc: 'Proposer au moins une lettre lors d\'une session de Pendu (21h)', objectif: 1, type: 'pendu_essai' },
    { id: 'pendu_express', tier: 'facile', xp: 50, desc: 'Être le premier joueur à proposer une lettre après le lancement de 21h00', objectif: 1, type: 'pendu_premier' },
    { id: 'tcg_booster_daily', tier: 'facile', xp: 50, desc: 'Ouvrir 1 booster RegaDex', objectif: 1, type: 'tcg_booster' },
    { id: 'tcg_flex_daily', tier: 'facile', xp: 50, desc: 'Flexer sa carte préférée avec !tcg flex / !regadex flex', objectif: 1, type: 'tcg_flex' },

    // ==========================================
    //  TIER 2 : MOYENNES (100 XP)
    // ==========================================
    { id: 'tcg_doublon_daily', tier: 'moyen', xp: 100, desc: 'Obtenir 1 carte RegaDex en doublon', objectif: 1, type: 'tcg_doublon' },
    { id: 'habitue_comptoir', tier: 'moyen', xp: 100, desc: 'Envoyer au moins 35 messages sur le serveur dans la journée', objectif: 35, type: 'message' },
    { id: 'soiree_posee_vocal', tier: 'moyen', xp: 100, desc: 'Passer au moins 20 minutes cumulées en salon vocal avec du monde', objectif: 20, type: 'vocal_min' },
    { id: 'heure_de_pointe', tier: 'moyen', xp: 100, desc: 'Faire au moins 1 tirage pendant l\'Happy Hour (20h - 21h)', objectif: 1, type: 'happy_hour_roll' },
    { id: 'double_happy_hour', tier: 'moyen', xp: 100, desc: 'Faire 2 tirages de roulette pendant l\'Happy Hour (20h - 21h)', objectif: 2, type: 'happy_hour_roll' },
    { id: 'remue_meninges', tier: 'moyen', xp: 100, desc: 'Proposer au moins 2 essais valides au Motus (10h ou 19h)', objectif: 2, type: 'minijeu_essai' },
    { id: 'rdv_rebus', tier: 'moyen', xp: 100, desc: 'Participer au Rébus Regaïen de 15h00 (au moins 1 tentative)', objectif: 1, type: 'rebus_part' },
    { id: 'conso_inventaire', tier: 'moyen', xp: 100, desc: 'Activer un objet depuis son inventaire de roulette (!rlt claim)', objectif: 1, type: 'item_consomme' },
    { id: 'chasseur_bonus', tier: 'moyen', xp: 100, desc: 'Décrocher un bonus à la roulette (hors résultat nul ou malus)', objectif: 1, type: 'bonus_gagne' },
    { id: 'perseverance_casino', tier: 'moyen', xp: 100, desc: 'Effectuer au moins 4 tirages de roulette dans la journée', objectif: 4, type: 'roulette_roll' },
    { id: 'bouclier_pret', tier: 'moyen', xp: 100, desc: 'Posséder au moins 1 charge de bouclier active dans son état', objectif: 1, type: 'bouclier_actif' },
    { id: 'discussion_active', tier: 'moyen', xp: 100, desc: 'Envoyer au moins 15 messages dans un même salon textuel', objectif: 15, type: 'message_salon_unique' },
    { id: 'fidele_poste', tier: 'moyen', xp: 100, desc: 'Continuer à discuter alors qu\'on a un cooldown roulette actif', objectif: 5, type: 'msg_sous_cooldown' },
    { id: 'noctambule_vocal', tier: 'moyen', xp: 100, desc: 'Passer au moins 15 minutes en salon vocal après 22h', objectif: 15, type: 'vocal_nuit' },
    { id: 'vocal_bande', tier: 'moyen', xp: 100, desc: 'Être en salon vocal avec au moins 3 personnes réunies', objectif: 10, type: 'vocal_groupe' },
    { id: 'double_service_motus', tier: 'moyen', xp: 100, desc: 'Participer à la fois au Motus de 10h et à celui de 19h', objectif: 2, type: 'motus_double_session' },
    { id: 'devoir_civique', tier: 'moyen', xp: 100, desc: 'Participer à un Vote Public sur la roulette (voter ✅ ou ❌)', objectif: 1, type: 'vote_public_part' },
    { id: 'defenseur_pare', tier: 'moyen', xp: 100, desc: 'Bloquer un malus de roulette grâce à un bouclier actif', objectif: 1, type: 'malus_pare' },
    { id: 'mot_mystere', tier: 'moyen', xp: 100, desc: 'Proposer au moins 3 lettres ou mots au cours d\'une session de Pendu', objectif: 3, type: 'pendu_essai' },

    // ==========================================
    //  TIER 3 : DÉFIS & TROLLS (150 XP)
    // ==========================================
    { id: 'guerrier_loose', tier: 'defi', xp: 150, desc: 'Subir un malus de texte et envoyer au moins 3 messages sous son effet', objectif: 3, type: 'malus_msg' },
    { id: 'victime_exemplaire', tier: 'defi', xp: 150, desc: 'Subir un mute roulette et revenir discuter dès la fin du mute', objectif: 1, type: 'mute_survecu' },
    { id: 'survivant_malus', tier: 'defi', xp: 150, desc: 'Envoyer au moins 10 messages tout en ayant un malus roulette actif', objectif: 10, type: 'malus_msg' },
    { id: 'cerveau_or_motus', tier: 'defi', xp: 150, desc: 'Être le/la premier.e à trouver le mot du jour au Motus', objectif: 1, type: 'motus_win' },
    { id: 'dechiffreur_rebus', tier: 'defi', xp: 150, desc: 'Trouver la solution d\'une manche au Rébus Regaïen de 15h', objectif: 1, type: 'rebus_win' },
    { id: 'plein_happy_hour', tier: 'defi', xp: 150, desc: 'Faire au moins 3 tirages pendant l\'Happy Hour (20h - 21h)', objectif: 3, type: 'happy_hour_roll' },
    { id: 'pity_activee', tier: 'defi', xp: 150, desc: 'Décrocher un bonus garanti grâce au système de Pity', objectif: 1, type: 'pity_win' },
    { id: 'chimiste_herbe', tier: 'defi', xp: 150, desc: 'Annuler un malus actif via la mécanique de contre-poison', objectif: 1, type: 'contre_poison' },
    { id: 'marathonien_vocal', tier: 'defi', xp: 150, desc: 'Passer au moins 45 minutes cumulées en salon vocal dans la journée', objectif: 45, type: 'vocal_min' },
    { id: 'grand_bavard', tier: 'defi', xp: 150, desc: 'Dépasser les 75 messages envoyés sur le serveur en une seule journée', objectif: 75, type: 'message' },
    { id: 'couronne_tete', tier: 'defi', xp: 150, desc: 'Décrocher le bonus de la Couronne ou parler sous son effet', objectif: 5, type: 'couronne_msg' },
    { id: 'jackpot_en_vue', tier: 'defi', xp: 150, desc: 'Monter son boost Jackpot roulette accumulé à +20% ou plus', objectif: 1, type: 'jackpot_haut' },
    { id: 'haute_tension', tier: 'defi', xp: 150, desc: 'Lancer un tirage de roulette en ayant déjà 2 malus cumulés', objectif: 1, type: 'roll_sous_malus_cumules' },
    { id: 'coup_de_genie', tier: 'defi', xp: 150, desc: 'Obtenir un bonus très rare (probabilité ≤ 1%) à la roulette', objectif: 1, type: 'bonus_rare' },
    { id: 'sauve_par_gong', tier: 'defi', xp: 150, desc: 'Utiliser une Éponge à malus ou un Ticket Coupe-File de son inventaire', objectif: 1, type: 'skip_ou_eponge' },
    { id: 'session_casino_totale', tier: 'defi', xp: 150, desc: 'Effectuer au moins 6 tirages de roulette sur l\'ensemble de la journée', objectif: 6, type: 'roulette_roll' },
    { id: 'vise_juste', tier: 'defi', xp: 150, desc: 'Trouver au moins 2 bonnes lettres différentes au cours d\'une session de Pendu', objectif: 2, type: 'pendu_bonne_lettre' }
];

const QUETES_HEBDOMADAIRES_POOL = [
    // ==========================================
    //  1. ACTIVITÉ & PRÉSENCE TEXTUELLE
    // ==========================================
    { id: 'pilier_salon', xp: 350, desc: 'Envoyer au moins 200 messages sur le serveur au cours de la semaine', objectif: 200, type: 'message' },
    { id: 'grand_bavard_hebdo', xp: 450, desc: 'Dépasser les 350 messages textuels sur l\'ensemble de la semaine', objectif: 350, type: 'message' },
    { id: 'fidelite_poste', xp: 400, desc: 'Envoyer des messages au moins 5 jours distincts dans la semaine', objectif: 5, type: 'message_jours' },
    { id: 'semaine_complete', xp: 500, desc: 'Être actif.ve et présent.e dans les salons 6 jours différents sur 7', objectif: 6, type: 'message_jours' },
    { id: 'regularite_exemplaire', xp: 350, desc: 'Poster au moins 15 messages par jour sur 4 jours différents', objectif: 4, type: 'message_regulier' },
    { id: 'habitue_soirees', xp: 400, desc: 'Envoyer au moins 60 messages en soirée (après 20h) sur la semaine', objectif: 60, type: 'message_soir' },
    { id: 'esprit_groupe', xp: 350, desc: 'Participer à des discussions dans au moins 4 salons textuels différents', objectif: 4, type: 'salons_diff_hebdo' },
    { id: 'weekend_anime', xp: 350, desc: 'Envoyer au moins 50 messages cumulés entre le samedi et le dimanche', objectif: 50, type: 'message_weekend' },
    { id: 'leve_tot_assidu', xp: 350, desc: 'Participer au chat matinal (avant 10h) sur au moins 3 jours différents', objectif: 3, type: 'message_matin_jours' },
    { id: 'debatteur_regulier', xp: 400, desc: 'Envoyer au moins 25 messages dans un même salon sur 3 jours distincts', objectif: 3, type: 'debatteur_jours' },
    { id: 'garde_nuit', xp: 350, desc: 'Participer aux discussions nocturnes (après minuit) sur 3 nuits différentes', objectif: 3, type: 'message_nuit_jours' },

    // ==========================================
    //  2. ENDURANCE VOCALE & SALONS VOCAUX
    // ==========================================
    { id: 'habitue_micro', xp: 350, desc: 'Passer au moins 60 minutes cumulées en salon vocal sur la semaine', objectif: 60, type: 'vocal_min' },
    { id: 'resident_vocal', xp: 450, desc: 'Cumuler au moins 120 minutes (2 heures) en salon vocal sur la semaine', objectif: 120, type: 'vocal_min' },
    { id: 'marathonien_vocal_hebdo', xp: 500, desc: 'Cumuler au moins 180 minutes (3 heures) en salon vocal avec du monde', objectif: 180, type: 'vocal_min' },
    { id: 'regulier_vocal', xp: 400, desc: 'Discuter en salon vocal sur au moins 3 jours différents de la semaine', objectif: 3, type: 'vocal_jours' },
    { id: 'assidu_voix', xp: 450, desc: 'Passer au moins 20 minutes en vocal sur 4 jours distincts', objectif: 4, type: 'vocal_jours_20' },
    { id: 'session_long_cours', xp: 350, desc: 'Participer à une session vocale d\'au moins 45 minutes d\'affilée', objectif: 1, type: 'vocal_session_longue' },
    { id: 'noctambule_vocal_hebdo', xp: 400, desc: 'Passer au moins 40 minutes cumulées en vocal après 22h dans la semaine', objectif: 40, type: 'vocal_nuit' },
    { id: 'bande_complet', xp: 400, desc: 'Participer à un vocal réunissant au moins 3 membres sur 2 sessions', objectif: 2, type: 'vocal_groupe' },
    { id: 'weekend_vocal', xp: 350, desc: 'Passer au moins 60 minutes en salon vocal entre samedi et dimanche', objectif: 60, type: 'vocal_weekend' },
    { id: 'vocal_aprem', xp: 300, desc: 'Passer au moins 30 minutes en vocal entre 14h et 18h sur la semaine', objectif: 30, type: 'vocal_aprem' },

    // ==========================================
    //  3. ASSIDUITÉ DU BATTLE PASS & STREAKS
    // ==========================================
    { id: 'travailleur_acharne', xp: 350, desc: 'Valider au moins 10 quêtes quotidiennes au cours de la semaine', objectif: 10, type: 'quetes_daily_validees' },
    { id: 'chasseur_quetes', xp: 450, desc: 'Valider au moins 16 quêtes quotidiennes au cours de la semaine', objectif: 16, type: 'quetes_daily_validees' },
    { id: 'double_grand_chelem', xp: 400, desc: 'Compléter l\'intégralité de ses 4 quotidiennes au moins 2 jours différents', objectif: 2, type: 'full_daily' },
    { id: 'semaine_studieuse', xp: 500, desc: 'Réaliser le Grand Chelem (4/4 quotidiennes) sur au moins 3 jours différents', objectif: 3, type: 'full_daily' },
    { id: 'infaillible', xp: 500, desc: 'Maintenir sa série quotidienne (streak) active pendant les 7 jours de la semaine', objectif: 7, type: 'streak_hebdo' },
    { id: 'objectif_constance', xp: 350, desc: 'Valider au moins 1 quête quotidienne chaque jour pendant 5 jours consécutifs', objectif: 5, type: 'streak_hebdo_5' },

    // ==========================================
    //  4. CASINO, ROULETTE & HAPPY HOUR
    // ==========================================
    { id: 'client_fidele', xp: 350, desc: 'Effectuer au moins 25 tirages de roulette sur l\'ensemble de la semaine', objectif: 25, type: 'roulette_roll' },
    { id: 'accro_roulette', xp: 450, desc: 'Effectuer au moins 40 tirages de roulette dans la semaine', objectif: 40, type: 'roulette_roll' },
    { id: 'casino_maison', xp: 500, desc: 'Atteindre un total de 60 tirages de roulette sur la semaine', objectif: 60, type: 'roulette_roll' },
    { id: 'rdv_20h', xp: 400, desc: 'Participer à l\'Happy Hour (20h - 21h) sur au moins 3 soirs distincts', objectif: 3, type: 'hh_jours' },
    { id: 'inconditionnel_hh', xp: 500, desc: 'Participer à l\'Happy Hour sur au moins 4 soirs distincts', objectif: 4, type: 'hh_jours' },
    { id: 'specialiste_5min', xp: 400, desc: 'Réaliser au moins 8 tirages cumulés pendant les Happy Hours de la semaine', objectif: 8, type: 'happy_hour_roll' },
    { id: 'pare_toute_epreuve', xp: 400, desc: 'Bloquer au moins 5 malus grâce à des boucliers au cours de la semaine', objectif: 5, type: 'malus_pare' },
    { id: 'muraille_impenetrable', xp: 500, desc: 'Bloquer au moins 8 malus grâce à des boucliers dans la semaine', objectif: 8, type: 'malus_pare' },
    { id: 'grand_survivant_hebdo', xp: 400, desc: 'Subir au moins 3 malus textuels différents sur la semaine', objectif: 3, type: 'malus_diff' },
    { id: 'victime_heroique', xp: 450, desc: 'Subir au moins 6 malus de roulette au cours de la semaine', objectif: 6, type: 'malus_subis' },
    { id: 'chance_tourne', xp: 400, desc: 'Déclencher le bonus garanti de la Pity au moins 2 fois dans la semaine', objectif: 2, type: 'pity_win' },
    { id: 'gestionnaire_inventaire', xp: 350, desc: 'Utiliser au moins 3 objets de son inventaire roulette (!rlt claim)', objectif: 3, type: 'item_consomme' },
    { id: 'collectionneur_bonus', xp: 400, desc: 'Décrocher au moins 4 bonus différents à la roulette dans la semaine', objectif: 4, type: 'bonus_diff' },
    { id: 'voie_royale', xp: 400, desc: 'Participer à au moins 2 votes publics déclenchés sur la roulette dans la semaine', objectif: 2, type: 'vote_public_part' },

    // ==========================================
    //  5. MINI-JEUX : MOTUS & RÉBUS REGAÏEN
    // ==========================================
    { id: 'assidu_dictionnaire', xp: 350, desc: 'Proposer au moins 10 essais valides au Motus au cours de la semaine', objectif: 10, type: 'minijeu_essai' },
    { id: 'expert_lettres', xp: 450, desc: 'Proposer au moins 20 essais valides au Motus dans la semaine', objectif: 20, type: 'minijeu_essai' },
    { id: 'presence_deux_services', xp: 400, desc: 'Participer aux deux sessions Motus (10h et 19h) sur 3 jours différents', objectif: 3, type: 'motus_double_session' },
    { id: 'vainqueur_motus', xp: 450, desc: 'Être le/la premier.e à trouver le mot du jour au moins 1 fois dans la semaine', objectif: 1, type: 'motus_win' },
    { id: 'maitre_mots', xp: 500, desc: 'Remporter au moins 2 victoires au Motus dans la semaine', objectif: 2, type: 'motus_win' },
    { id: 'fidele_15h', xp: 350, desc: 'Participer au Rébus Regaïen de 15h sur au moins 3 jours différents', objectif: 3, type: 'rebus_jours' },
    { id: 'dechiffreur_regulier', xp: 450, desc: 'Remporter au moins 2 manches de Rébus Regaïen dans la semaine', objectif: 2, type: 'rebus_win' },
    { id: 'chasseur_gloire_hebdo', xp: 500, desc: 'Remporter au moins 3 victoires cumulées (Motus ou manches de Rébus)', objectif: 3, type: 'minijeu_win' },
    { id: 'omnipresent_enigmes', xp: 450, desc: 'Participer au Motus ET au Rébus sur au moins 3 jours distincts de la semaine', objectif: 3, type: 'minijeu_part_jours' },
    { id: 'fidele_potence', xp: 400, desc: 'Participer à au moins 4 sessions de Pendu différentes dans la semaine', objectif: 4, type: 'pendu_jours' },
    { id: 'bourreau_dejoue', xp: 450, desc: 'Remporter au moins 1 victoire au Pendu en découvrant le mot complet de 7 lettres', objectif: 1, type: 'pendu_win' },
    { id: 'alphabet_regaïen', xp: 400, desc: 'Découvrir un total cumulé de 10 bonnes lettres au Pendu sur la semaine', objectif: 10, type: 'pendu_bonne_lettre' },
    { id: 'esprit_equipe', xp: 350, desc: 'Participer à au moins 2 sessions où le mot du Pendu est trouvé collectivement', objectif: 2, type: 'pendu_victoire_collective' },
    { id: 'grand_chelem_minijeux', xp: 450, desc: 'Participer au Motus, au Rébus ET au Pendu le même jour sur 2 jours de la semaine', objectif: 2, type: 'grand_chelem_minijeux' },
    { id: 'tete_epaules', xp: 350, desc: 'Proposer au moins 15 lettres ou mots cumulés au Pendu sur la semaine', objectif: 15, type: 'pendu_essai' },

    // ==========================================
    //  6. REGADEX (TCG)
    // ==========================================
    { id: 'tcg_booster_hebdo', xp: 350, desc: 'Ouvrir 5 boosters RegaDex au cours de la semaine', objectif: 5, type: 'tcg_booster' },
    { id: 'tcg_doublon_hebdo', xp: 400, desc: 'Obtenir 15 cartes RegaDex en doublon dans la semaine', objectif: 15, type: 'tcg_doublon' },
    { id: 'tcg_store_hebdo', xp: 350, desc: 'Acheter un bonus dans le RegaDex Store', objectif: 1, type: 'tcg_store_buy' },
    { id: 'tcg_trade_hebdo', xp: 400, desc: 'Participer à un échange de cartes RegaDex', objectif: 1, type: 'tcg_trade' }
];

// Récompenses des 25 paliers
const RECOMPENSES_PALIERS = {
    1: { nom: '🎟️ Ticket Coupe-File (Skip Cooldown)', item: 'ticketSkip' },
    2: { nom: '🛡️ 1 Charge de Bouclier', item: 'bouclier_1' },
    3: { nom: '🍀 Trèfle de Chance (+20% Jackpot)', item: 'trefle20' },
    4: { nom: '🧹 Éponge à Malus (Annule un malus de texte)', item: 'eponge' },
    5: { nom: '🔰 PACK DÉFENSE (5 Boucliers)', item: 'bouclier_5', majeur: true },
    6: { nom: '🎟️ Ticket Coupe-File', item: 'ticketSkip' },
    7: { nom: '⚡ Pass Mini Happy-Hour (2 rolls à 5 min)', item: 'miniHH' },
    8: { nom: '🛡️ 1 Charge de Bouclier', item: 'bouclier_1' },
    9: { nom: '📈 Coup de pouce Pity (+1 malus/nul)', item: 'pityBoost' },
    10: { nom: '🎰 COUP TRIPLE (3 tirages gratuits)', item: 'coupTriple', majeur: true },
    11: { nom: '🎟️ Ticket Coupe-File', item: 'ticketSkip' },
    12: { nom: '🍀 Trèfle de Chance (+20% Jackpot)', item: 'trefle20' },
    13: { nom: '🛡️ 1 Charge de Bouclier', item: 'bouclier_1' },
    14: { nom: '🧹 Éponge à Malus', item: 'eponge' },
    15: { nom: '🎯 LE SNIPER (1 Redirection de malus au choix)', item: 'redirectChoix', majeur: true },
    16: { nom: '🎟️ Ticket Coupe-File', item: 'ticketSkip' },
    17: { nom: '⚡ Pass Mini Happy-Hour', item: 'miniHH' },
    18: { nom: '🛡️ 1 Charge de Bouclier', item: 'bouclier_1' },
    19: { nom: '📈 Coup de pouce Pity (+1)', item: 'pityBoost' },
    20: { nom: '✍️ GRAVÉ DANS LA ROCHE (Pseudo verrouillé 1 sem. au choix)', item: 'pseudoLockSemaine', majeur: true },
    21: { nom: '🎟️ Ticket Coupe-File', item: 'ticketSkip' },
    22: { nom: '🍀 Trèfle de Chance (+20% Jackpot)', item: 'trefle20' },
    23: { nom: '🛡️ 1 Charge de Bouclier', item: 'bouclier_1' },
    24: { nom: '🧹 Éponge à Malus', item: 'eponge' },
    25: { nom: '🏆 PALIER ULTIME SAISON 1 (Rôle + 1min Free Roll + Épingle + 3 Redirections)', item: 'palierUltime', majeur: true }
};

for(const [level,reward] of Object.entries(REGADEX_PALIERS)) {
    const bonus=reward[1]==='booster'?' + 1 booster':reward[1]==='fiveCardBooster'?' + 1 booster 5 cartes':reward[1]==='luckyBooster'?' + 1 booster chanceux':'';
    RECOMPENSES_PALIERS[level].nom += ' • RegaDex : '+reward[0]+' pts'+bonus+' (Collectionneur.euse)';
}

// ==========================================
//  HELPERS DE TEMPS & PROFIL
// ==========================================

function getTodayKey() {
    const d = new Date();
    const paris = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return `${paris.getFullYear()}-${String(paris.getMonth() + 1).padStart(2, '0')}-${String(paris.getDate()).padStart(2, '0')}`;
}

function getWeekKey() {
    const d = new Date();
    const paris = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const onejan = new Date(paris.getFullYear(), 0, 1);
    const week = Math.ceil((((paris.getTime() - onejan.getTime()) / 86400000) + onejan.getDay() + 1) / 7);
    return `${paris.getFullYear()}-W${week}`;
}

function getMonthKey() {
    const d = new Date();
    const paris = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    return `${paris.getFullYear()}-${String(paris.getMonth() + 1).padStart(2, '0')}`;
}

function tirerQuetesDuJour(seedStr) {
    const faciles = [...QUETES_QUOTIDIENNES_POOL.filter(q => q.tier === 'facile')].sort(() => Math.random() - 0.5);
    const moyens = [...QUETES_QUOTIDIENNES_POOL.filter(q => q.tier === 'moyen')].sort(() => Math.random() - 0.5);
    const defis = [...QUETES_QUOTIDIENNES_POOL.filter(q => q.tier === 'defi')].sort(() => Math.random() - 0.5);

    return [
        { ...faciles[0], progression: 0, terminee: false, reclamee: false },
        { ...faciles[1], progression: 0, terminee: false, reclamee: false },
        { ...moyens[0], progression: 0, terminee: false, reclamee: false },
        { ...defis[0], progression: 0, terminee: false, reclamee: false }
    ];
}

function tirerQuetesHebdo() {
    const hebdos = [...QUETES_HEBDOMADAIRES_POOL].sort(() => Math.random() - 0.5);
    return [
        { ...hebdos[0], progression: 0, terminee: false, reclamee: false },
        { ...hebdos[1], progression: 0, terminee: false, reclamee: false },
        { ...hebdos[2], progression: 0, terminee: false, reclamee: false }
    ];
}

function aJoueALaRoulette(userId) {
    if (!bpBridge.rouletteStats) return false;
    const stats = bpBridge.rouletteStats.get(userId);
    return stats && stats.tirages > 0;
}

function getYesterdayKey() {
    const d = new Date();
    const paris = new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    paris.setDate(paris.getDate() - 1);
    return `${paris.getFullYear()}-${String(paris.getMonth() + 1).padStart(2, '0')}-${String(paris.getDate()).padStart(2, '0')}`;
}

function getOuCreerProfilBP(userId, autoActif = false) {
    const bpData = bpBridge.getBattlePassData();
    const currentMonth = getMonthKey();
    const today = getTodayKey();
    const week = getWeekKey();

    if (!bpData.saison || bpData.mois !== currentMonth) {
        bpData.saison = bpData.saison ? bpData.saison + 1 : 1;
        bpData.mois = currentMonth;
        bpData.joueurs = {};
    }

    if (!bpData.joueurs) bpData.joueurs = {};

    let p = bpData.joueurs[userId];
    if (!p) {
        // Actif par défaut pour tout participant du serveur pour ne jamais perdre de progression
        p = {
            actif: true,
            niveau: 1,
            xp: 0,
            paliersReclames: [],
            paliersIgnoresAdmin: [],
            streak: 0,
            dernierJourStreak: null,
            dernierJourDate: null,
            semaineActuelle: null,
            quetesDuJour: [],
            quetesHebdo: [],
            notifs: 'desactive', // 0 MP intrusif par défaut
            mpBloques: false
        };
        bpData.joueurs[userId] = p;
    }

    p.actif = true;

    // Reset Quotidien fiable avec heure de Paris
    if (p.dernierJourDate !== today) {
        if (p.dernierJourDate) {
            const hierKey = getYesterdayKey();
            if (p.dernierJourStreak !== hierKey && p.dernierJourStreak !== today) {
                p.streak = 0; // Série brisée seulement si hier n'a pas été validé
            }
        }
        p.dernierJourDate = today;
        p.quetesDuJour = tirerQuetesDuJour(today);
        p.dailySalons = [];
        p.dailyHours = [];
        p.dailySalonCounts = {};
        p.dailyMotusSessions = [];
        p.dailyMessageCount = 0;
        p.dailyVocalMinutes = 0;
        p.dailyReactedMembers = [];
        p.dailyMinigames = [];
    }

    // Reset Hebdo
    if (p.semaineActuelle !== week) {
        p.semaineActuelle = week;
        p.quetesHebdo = tirerQuetesHebdo();
        p.weeklySalons = [];
        p.weeklyDays = [];
        p.weeklyDailyCount = 0;
        p.weeklyHH = [];
        p.weeklyVocalDays = [];
        p.weeklyVocal20Days = [];
        p.weeklyVocalGroupeDays = [];
        p.weeklyRebusDays = [];
        p.weeklyPenduDays = [];
        p.weeklyMatinDays = [];
        p.weeklyNuitDays = [];
        p.weeklyDays15Msgs = [];
        p.weeklyDebatteurDays = [];
        p.weeklyDoubleMotusDays = [];
        p.weeklyBonuses = [];
        p.weeklyMalusSubis = [];
        p.weeklyMotusAndRebusDays = [];
        p.weeklyGrandChelemMinijeuxDays = [];
    }

    // Rattrapage automatique de tous les paliers déjà atteints mais non reçus
    if (p.actif) {
        if (!p.paliersReclames) p.paliersReclames = [];
        for (let niv = 1; niv <= p.niveau; niv++) {
            if (!p.paliersReclames.includes(niv)&&!p.paliersIgnoresAdmin?.includes(niv)) {
                p.paliersReclames.push(niv);
                const reco = RECOMPENSES_PALIERS[niv];
                if (reco) {
                    attribuerRecompenseInventaire(userId, reco.item);
                }
            }
        }
    }

    synchroniserQuetesProgression(userId, p);
    return p;
}

function synchroniserQuetesProgression(userId, p) {
    if (!p) return;
    const today = getTodayKey();
    let modifie = false;

    const actualiserUneQuete = (q, isDaily) => {
        if (q.terminee) return;
        const ancienneProg = q.progression || 0;

        if (q.type === 'salons_diff') {
            q.progression = Math.min(q.objectif, (p.dailySalons || []).length);
        } else if (q.type === 'salons_diff_hebdo') {
            q.progression = Math.min(q.objectif, (p.weeklySalons || []).length);
        } else if (q.type === 'heures_diff') {
            const h = p.dailyHours || [];
            if (h.length >= 2 && (Math.max(...h) - Math.min(...h) >= 2)) q.progression = 2;
            else if (h.length >= 1) q.progression = 1;
            else q.progression = 0;
        } else if (q.type === 'message_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyDays || []).length);
        } else if (q.type === 'message_matin_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyMatinDays || []).length);
        } else if (q.type === 'message_nuit_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyNuitDays || []).length);
        } else if (q.type === 'message_regulier') {
            q.progression = Math.min(q.objectif, (p.weeklyDays15Msgs || []).length);
        } else if (q.type === 'debatteur_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyDebatteurDays || []).length);
        } else if (q.type === 'hh_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyHH || []).length);
        } else if (q.type === 'vocal_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyVocalDays || []).length);
        } else if (q.type === 'vocal_jours_20') {
            q.progression = Math.min(q.objectif, (p.weeklyVocal20Days || []).length);
        } else if (q.type === 'vocal_groupe' && q.id === 'bande_complet') {
            q.progression = Math.min(q.objectif, (p.weeklyVocalGroupeDays || []).length);
        } else if (q.type === 'rebus_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyRebusDays || []).length);
        } else if (q.type === 'pendu_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyPenduDays || []).length);
        } else if (q.type === 'motus_double_session') {
            if (q.id === 'presence_deux_services') q.progression = Math.min(q.objectif, (p.weeklyDoubleMotusDays || []).length);
            else q.progression = Math.min(q.objectif, (p.dailyMotusSessions || []).length);
        } else if (q.type === 'minijeu_part_jours') {
            q.progression = Math.min(q.objectif, (p.weeklyMotusAndRebusDays || []).length);
        } else if (q.type === 'grand_chelem_minijeux') {
            q.progression = Math.min(q.objectif, (p.weeklyGrandChelemMinijeuxDays || []).length);
        } else if (q.type === 'bonus_diff') {
            q.progression = Math.min(q.objectif, (p.weeklyBonuses || []).length);
        } else if (q.type === 'malus_diff') {
            q.progression = Math.min(q.objectif, (p.weeklyMalusSubis || []).length);
        } else if (q.type === 'reaction_add') {
            q.progression = Math.min(q.objectif, (p.dailyReactedMembers || []).length);
        } else if (q.type === 'streak_hebdo' || q.type === 'streak_hebdo_5') {
            q.progression = Math.min(q.objectif, p.streak || 0);
        } else if (q.type === 'bouclier_actif') {
            const rawB = bpBridge.rouletteBouclierActif?.get(userId);
            const nbB = typeof rawB === 'number' ? rawB : (rawB ? 1 : 0);
            if (nbB > 0) q.progression = 1;
        } else if (q.type === 'message_salon_unique') {
            const maxDansUnSalon = Math.max(...Object.values(p.dailySalonCounts || {}), 0);
            q.progression = Math.min(q.objectif, maxDansUnSalon);
        } else if (q.type === 'quetes_daily_validees') {
            q.progression = Math.min(q.objectif, p.weeklyDailyCount || 0);
        }

        if (q.progression !== ancienneProg) modifie = true;

        // Auto-validation immédiate si l'objectif est atteint
        if (q.progression >= q.objectif && !q.terminee) {
            q.terminee = true;
            q.reclamee = true;
            modifie = true;
            if (isDaily && p.dernierJourStreak !== today) {
                p.streak = (p.streak || 0) + 1;
                p.dernierJourStreak = today;
                checkStreakRewards(userId, p.streak);
            }
            ajouterXpEtMonteeDeNiveau(userId, p, q.xp, q.desc);

            if (isDaily) {
                p.weeklyDailyCount = (p.weeklyDailyCount || 0) + 1;
                for (const hq of (p.quetesHebdo || [])) {
                    if (!hq.terminee && hq.type === 'quetes_daily_validees') {
                        hq.progression = Math.min(hq.objectif, p.weeklyDailyCount);
                        if (hq.progression >= hq.objectif) {
                            hq.terminee = true;
                            hq.reclamee = true;
                            ajouterXpEtMonteeDeNiveau(userId, p, hq.xp, hq.desc);
                        }
                    }
                }
            }
        }
    };

    for (const q of (p.quetesDuJour || [])) actualiserUneQuete(q, true);
    for (const q of (p.quetesHebdo || [])) actualiserUneQuete(q, false);

    if (modifie) bpBridge.demanderSauvegarde();
}

function getMultiplicateurStreak(streak) {
    if (streak >= 14) return 1.25;
    if (streak >= 7) return 1.15;
    if (streak >= 3) return 1.10;
    return 1.0;
}

// ==========================================
//  SYSTÈME DE NOTIFICATIONS PRIVÉES (MP)
// ==========================================

async function envoyerNotificationMP(userId, titre, description, forceTest = false) {
    const p = getOuCreerProfilBP(userId);
    if (!forceTest && p.notifs === 'desactive') return false;

    const client = bpBridge.client;
    if (!client) return false;

    try {
        const user = await client.users.fetch(userId).catch(() => null);
        if (!user) return false;

        const embed = new EmbedBuilder()
            .setColor(0xffd20a)
            .setTitle(titre)
            .setDescription(description)
            .addFields(
                { name: '⚙️ Tes notifications actuelles', value: getLibelleNotif(p.notifs), inline: false },
                { name: 'Conseil', value: '-# *Tu peux modifier tes alertes avec le menu déroulant ci-dessous à tout moment.*' }
            )
            .setFooter({ text: 'Battle Pass Regaïa • Cacabot' })
            .setTimestamp();

        const row = buildNotifSettingsRow(p.notifs);
        await user.send({ embeds: [embed], components: [row] });
        
        p.mpBloques = false; // Les MP passent bien !
        bpBridge.demanderSauvegarde();
        return true;
    } catch (err) {
        // Erreur 50007 : l'utilisateur a bloqué ses MP
        if (err.code === 50007) {
            p.mpBloques = true;
            bpBridge.demanderSauvegarde();
        }
        return false;
    }
}

function getLibelleNotif(val) {
    switch (val) {
        case 'quetes': return '🔔 À chaque quête terminée';
        case 'niveaux': return '⭐ À chaque niveau passé (Niv. 1 à 25)';
        case 'paliers': return '🏆 Uniquement aux Paliers Majeurs (Niv. 5, 10, 15, 20, 25)';
        case 'desactive': return '🔕 Désactivées';
        default: return '🏆 Paliers majeurs uniquement';
    }
}

function buildNotifSettingsRow(valeurActuelle) {
    const menu = new StringSelectMenuBuilder()
        .setCustomId('bp_notifs_select')
        .setPlaceholder('Modifier mes alertes MP...')
        .addOptions([
            { label: '📜 Toutes les quêtes', description: 'Reçois un MP dès qu\'une quête est validée', value: 'quetes', default: valeurActuelle === 'quetes' },
            { label: '⭐ Tous les niveaux', description: 'Reçois un MP à chaque niveau gagné', value: 'niveaux', default: valeurActuelle === 'niveaux' },
            { label: '🏆 Paliers majeurs', description: 'Reçois un MP aux niveaux 5, 10, 15, 20, 25', value: 'paliers', default: valeurActuelle === 'paliers' },
            { label: '🔕 Désactiver', description: 'Ne recevoir aucun MP', value: 'desactive', default: valeurActuelle === 'desactive' }
        ]);

    return new ActionRowBuilder().addComponents(menu);
}

// ==========================================
//  TRACKER CENTRAL D'ACTIVITÉ & AUTO-CLAIM
// ==========================================

function ajouterXpEtMonteeDeNiveau(userId, p, xpBrut, titreQuete) {
    const mult = getMultiplicateurStreak(p.streak);
    const xpGagne = Math.round(xpBrut * mult);
    p.xp += xpGagne;

    const niveauAvant = p.niveau;
    const ultimeDejaRecu=(p.paliersReclames||[]).includes(NIVEAU_MAX)||Boolean(p.paliersIgnoresAdmin?.includes(NIVEAU_MAX));
    const paliersDebloques = [];
    while (p.xp >= XP_PAR_NIVEAU && p.niveau < NIVEAU_MAX) {
        p.xp -= XP_PAR_NIVEAU;
        p.niveau++;
        if(p.paliersReclames.includes(p.niveau)||p.paliersIgnoresAdmin?.includes(p.niveau))continue;
        p.paliersReclames.push(p.niveau);
        bpBridge.crediterRegaDex(userId,getMonthKey(),p.niveau);
        const reco = RECOMPENSES_PALIERS[p.niveau];
        if (reco) {
            paliersDebloques.push(`**Niveau ${p.niveau}** : ${reco.nom}`);
            attribuerRecompenseInventaire(userId, reco.item);

            const doitEnvoyerMP = (p.notifs === 'niveaux') || (p.notifs === 'paliers' && reco.majeur);
            if (doitEnvoyerMP) {
                envoyerNotificationMP(
                    userId,
                    `🎉 NOUVEAU NIVEAU DÉVERROUILLÉ : NIVEAU ${p.niveau} !`,
                    `Félicitations ! Tu as franchi un palier du Pass de Combat !\n\n🎁 **Récompense :** ${reco.nom}\n*Déposée directement dans ton inventaire (\`!rlt claim\`) !*`
                );
            }
        }
    }

    if (p.niveau >= NIVEAU_MAX) {
        p.xp = XP_PAR_NIVEAU;
        if (niveauAvant < NIVEAU_MAX && !ultimeDejaRecu) {
            bpBridge.declencherHappyHourRoulette?.(30, `<@${userId}> vient d'atteindre le **Niveau ${NIVEAU_MAX} (Palier Ultime)** du Battle Pass !`);
        }
    }

    // Persistance immédiate des gains
    bpBridge.demanderSauvegarde();

    if (p.notifs === 'quetes') {
        let msg = `Tu as validé la quête : **${titreQuete}** (+${xpGagne} XP) !`;
        if (paliersDebloques.length > 0) {
            msg += `\n\n🏆 **Paliers débloqués :**\n${paliersDebloques.join('\n')}\n*Récompense(s) dans ton inventaire (\`!rlt claim\`) !*`;
        }
        envoyerNotificationMP(userId, '✅ QUÊTE VALIDÉE & XP CRÉDITÉ !', msg);
    }
}

function trackBattlePassProgress(userId, type, amount = 1, meta = {}) {
    const options = meta && typeof meta === 'object' ? meta : {};
    const eventKey = typeof options.eventKey === 'string'
        ? options.eventKey
        : null;

    const bpData = bpBridge.getBattlePassData();

    if (
        !bpData.eventLedger ||
        typeof bpData.eventLedger !== 'object' ||
        Array.isArray(bpData.eventLedger)
    ) {
        bpData.eventLedger = {};
    }

    const operationId = eventKey
        ? JSON.stringify([eventKey, userId, type])
        : null;

    if (
        operationId &&
        Object.prototype.hasOwnProperty.call(
            bpData.eventLedger,
            operationId
        )
    ) {
        return false;
    }

    const p = getOuCreerProfilBP(userId);
    if (!p.actif) return false;

    // Les modifications de progression sont synchrones.
    // Le registre et la progression seront inclus dans la même
    // photographie JSON lors de la prochaine sauvegarde.
    if (operationId) {
        bpData.eventLedger[operationId] = Date.now();
        bpBridge.demanderSauvegarde();
    }

    let modifie = false;

    const nowParis = meta.fakeDate || new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
    const heure = meta.fakeHour !== undefined ? meta.fakeHour : nowParis.getHours();
    const dayOfWeek = meta.fakeDay !== undefined ? meta.fakeDay : nowParis.getDay(); // 0 = Dimanche, 6 = Samedi
    const today = meta.fakeToday || getTodayKey();

    // Initialisation sécurisée des structures quotidiennes
    if (!p.dailySalons) p.dailySalons = [];
    if (!p.dailyHours) p.dailyHours = [];
    if (!p.dailySalonCounts) p.dailySalonCounts = {};
    if (!p.dailyMotusSessions) p.dailyMotusSessions = [];
    if (!p.dailyReactedMembers) p.dailyReactedMembers = [];
    if (!p.dailyMinigames) p.dailyMinigames = [];

    // Initialisation sécurisée des structures hebdomadaires
    if (!p.weeklySalons) p.weeklySalons = [];
    if (!p.weeklyDays) p.weeklyDays = [];
    if (!p.weeklyHH) p.weeklyHH = [];
    if (!p.weeklyVocalDays) p.weeklyVocalDays = [];
    if (!p.weeklyVocal20Days) p.weeklyVocal20Days = [];
    if (!p.weeklyVocalGroupeDays) p.weeklyVocalGroupeDays = [];
    if (!p.weeklyRebusDays) p.weeklyRebusDays = [];
    if (!p.weeklyPenduDays) p.weeklyPenduDays = [];
    if (!p.weeklyMatinDays) p.weeklyMatinDays = [];
    if (!p.weeklyNuitDays) p.weeklyNuitDays = [];
    if (!p.weeklyDays15Msgs) p.weeklyDays15Msgs = [];
    if (!p.weeklyDebatteurDays) p.weeklyDebatteurDays = [];
    if (!p.weeklyDoubleMotusDays) p.weeklyDoubleMotusDays = [];
    if (!p.weeklyBonuses) p.weeklyBonuses = [];
    if (!p.weeklyMalusSubis) p.weeklyMalusSubis = [];
    if (!p.weeklyMotusAndRebusDays) p.weeklyMotusAndRebusDays = [];
    if (!p.weeklyGrandChelemMinijeuxDays) p.weeklyGrandChelemMinijeuxDays = [];

    const typesActifs = new Set([type]);

    // 1. Déclencheurs contextuels de messages
    if (type === 'message') {
        p.dailyMessageCount = (p.dailyMessageCount || 0) + 1;

        if (heure >= 0 && heure < 8) {
            typesActifs.add('message_nuit');
            if (!p.weeklyNuitDays.includes(today)) p.weeklyNuitDays.push(today);
            typesActifs.add('message_nuit_jours');
        }
        if (heure >= 12 && heure < 14) typesActifs.add('message_midi');
        if (heure >= 18 && heure < 20) typesActifs.add('message_soir_debut');
        if (heure >= 19) typesActifs.add('message_soir');
        if (dayOfWeek === 0 || dayOfWeek === 6) typesActifs.add('message_weekend');

        if (heure < 10) {
            if (!p.weeklyMatinDays.includes(today)) p.weeklyMatinDays.push(today);
            typesActifs.add('message_matin_jours');
        }

        if (p.dailyMessageCount >= 15) {
            if (!p.weeklyDays15Msgs.includes(today)) p.weeklyDays15Msgs.push(today);
        }
        typesActifs.add('message_regulier');

        if (meta.hasCooldown) typesActifs.add('msg_sous_cooldown');
        if (meta.hasCouronne) typesActifs.add('couronne_msg');
        if (meta.muteSurvecu) typesActifs.add('mute_survecu');

        // Suivi des heures distinctes (toujours actif pour afficher 1/2 puis 2/2)
        if (!p.dailyHours.includes(heure)) {
            p.dailyHours.push(heure);
        }
        typesActifs.add('heures_diff');

        // Suivi des salons distincts (résolution flexible)
        const channelId = meta.channelId || meta.channel?.id || (typeof meta === 'string' ? meta : null);
        if (channelId) {
            if (!p.dailySalons.includes(channelId)) p.dailySalons.push(channelId);
            if (!p.weeklySalons.includes(channelId)) p.weeklySalons.push(channelId);

            p.dailySalonCounts[channelId] = (p.dailySalonCounts[channelId] || 0) + 1;
            if (p.dailySalonCounts[channelId] >= 25 && !p.weeklyDebatteurDays.includes(today)) {
                p.weeklyDebatteurDays.push(today);
            }
        }
        typesActifs.add('salons_diff');
        typesActifs.add('salons_diff_hebdo');
        typesActifs.add('message_salon_unique');
        typesActifs.add('debatteur_jours');

        // Suivi des jours actifs
        if (!p.weeklyDays.includes(today)) p.weeklyDays.push(today);
        typesActifs.add('message_jours');
    }

    // 2. Déclencheurs Roulette & Pity
    if (type === 'roulette_roll') {
        if (heure < 12) typesActifs.add('roulette_matin');
        if (meta.sansEffetActif) typesActifs.add('roulette_neutre');
        if (meta.malusCumules >= 2) typesActifs.add('roll_sous_malus_cumules');

        if (meta.isHappyHour) {
            typesActifs.add('happy_hour_roll');
            if (!p.weeklyHH.includes(today)) p.weeklyHH.push(today);
        }
        typesActifs.add('hh_jours');
    }

    if (type === 'bonus_diff') {
        const bId = meta.bonusId || meta.outcomeId || ('bonus_' + Date.now());
        if (!p.weeklyBonuses.includes(bId)) p.weeklyBonuses.push(bId);
        typesActifs.add('bonus_diff');
    }

    if (type === 'malus_diff') {
        const mId = meta.malusId || meta.outcomeId || ('malus_' + Date.now());
        if (!p.weeklyMalusSubis.includes(mId)) p.weeklyMalusSubis.push(mId);
        typesActifs.add('malus_diff');
    }

    // 3. Déclencheurs Vocal & Endurance
    if (type === 'vocal_min') {
        p.dailyVocalMinutes = (p.dailyVocalMinutes || 0) + amount;
        p.vocalCurrentSessionMinutes = (p.vocalCurrentSessionMinutes || 0) + amount;
        if (p.vocalCurrentSessionMinutes >= 45 || meta.sessionDuration >= 45) {
            typesActifs.add('vocal_session_longue');
        }

        if (heure >= 22) typesActifs.add('vocal_nuit');
        if (heure >= 14 && heure < 18) typesActifs.add('vocal_aprem');
        if (dayOfWeek === 0 || dayOfWeek === 6) typesActifs.add('vocal_weekend');

        const nbPersonnes = meta.groupeCount || (typeof meta === 'number' ? meta : 0);
        if (nbPersonnes >= 3) {
            typesActifs.add('vocal_groupe');
            if (!p.weeklyVocalGroupeDays.includes(today)) {
                p.weeklyVocalGroupeDays.push(today);
            }
        }

        if (!p.weeklyVocalDays.includes(today)) p.weeklyVocalDays.push(today);
        typesActifs.add('vocal_jours');

        if (p.dailyVocalMinutes >= 20 && !p.weeklyVocal20Days.includes(today)) {
            p.weeklyVocal20Days.push(today);
        }
        typesActifs.add('vocal_jours_20');
    }

    // 4. Déclencheurs Mini-Jeux combinés
    if (type === 'minijeu_essai') {
        if (!p.dailyMinigames.includes('motus')) p.dailyMinigames.push('motus');
        const sessionCourante = heure >= 18 ? '19h' : '10h';
        if (!p.dailyMotusSessions.includes(sessionCourante)) {
            p.dailyMotusSessions.push(sessionCourante);
            if (p.dailyMotusSessions.length >= 2 && !p.weeklyDoubleMotusDays.includes(today)) {
                p.weeklyDoubleMotusDays.push(today);
            }
        }
        typesActifs.add('motus_double_session');
    }

    if (type === 'rebus_part') {
        if (!p.dailyMinigames.includes('rebus')) p.dailyMinigames.push('rebus');
        if (!p.weeklyRebusDays.includes(today)) p.weeklyRebusDays.push(today);
        typesActifs.add('rebus_jours');
    }

    if (type === 'pendu_essai') {
        if (!p.dailyMinigames.includes('pendu')) p.dailyMinigames.push('pendu');
    }

    if (type === 'pendu_jours') {
        if (!p.weeklyPenduDays.includes(today)) p.weeklyPenduDays.push(today);
        typesActifs.add('pendu_jours');
    }

    // Combinaisons mini-jeux hebdos
    if (p.dailyMinigames.includes('motus') && p.dailyMinigames.includes('rebus')) {
        if (!p.weeklyMotusAndRebusDays.includes(today)) p.weeklyMotusAndRebusDays.push(today);
        typesActifs.add('minijeu_part_jours');
    }

    if (p.dailyMinigames.includes('motus') && p.dailyMinigames.includes('rebus') && p.dailyMinigames.includes('pendu')) {
        if (!p.weeklyGrandChelemMinijeuxDays.includes(today)) p.weeklyGrandChelemMinijeuxDays.push(today);
        typesActifs.add('grand_chelem_minijeux');
    }

    // 5. Réactions
    if (type === 'reaction_add') {
        const target = meta.targetAuthorId || ('target_' + Math.random());
        if (target !== userId && !p.dailyReactedMembers.includes(target)) {
            p.dailyReactedMembers.push(target);
        }
        typesActifs.add('reaction_add');
    }

    // 6. Streaks Hebdos & Boucliers
    typesActifs.add('streak_hebdo');
    typesActifs.add('streak_hebdo_5');
    typesActifs.add('bouclier_actif');

    const validerQuete = (q, amt, isDaily = false) => {
        // Pour les quêtes de comptage d'ensembles uniques (salons, jours, streaks, etc.)
        if (q.type === 'salons_diff') {
            q.progression = Math.min(q.objectif, p.dailySalons.length);
        } else if (q.type === 'salons_diff_hebdo') {
            q.progression = Math.min(q.objectif, p.weeklySalons.length);
        } else if (q.type === 'heures_diff') {
            q.progression = Math.min(q.objectif, p.dailyHours.length);
        } else if (q.type === 'message_jours') {
            q.progression = Math.min(q.objectif, p.weeklyDays.length);
        } else if (q.type === 'message_matin_jours') {
            q.progression = Math.min(q.objectif, p.weeklyMatinDays.length);
        } else if (q.type === 'message_nuit_jours') {
            q.progression = Math.min(q.objectif, p.weeklyNuitDays.length);
        } else if (q.type === 'message_regulier') {
            q.progression = Math.min(q.objectif, p.weeklyDays15Msgs.length);
        } else if (q.type === 'debatteur_jours') {
            q.progression = Math.min(q.objectif, p.weeklyDebatteurDays.length);
        } else if (q.type === 'hh_jours') {
            q.progression = Math.min(q.objectif, p.weeklyHH.length);
        } else if (q.type === 'vocal_jours') {
            q.progression = Math.min(q.objectif, p.weeklyVocalDays.length);
        } else if (q.type === 'vocal_jours_20') {
            q.progression = Math.min(q.objectif, p.weeklyVocal20Days.length);
        } else if (q.type === 'vocal_groupe') {
            if (q.id === 'bande_complet') q.progression = Math.min(q.objectif, p.weeklyVocalGroupeDays.length);
            else q.progression = Math.min(q.objectif, q.progression + amt);
        } else if (q.type === 'rebus_jours') {
            q.progression = Math.min(q.objectif, p.weeklyRebusDays.length);
        } else if (q.type === 'pendu_jours') {
            q.progression = Math.min(q.objectif, p.weeklyPenduDays.length);
        } else if (q.type === 'motus_double_session') {
            if (q.id === 'presence_deux_services') q.progression = Math.min(q.objectif, p.weeklyDoubleMotusDays.length);
            else q.progression = Math.min(q.objectif, p.dailyMotusSessions.length);
        } else if (q.type === 'minijeu_part_jours') {
            q.progression = Math.min(q.objectif, p.weeklyMotusAndRebusDays.length);
        } else if (q.type === 'grand_chelem_minijeux') {
            q.progression = Math.min(q.objectif, p.weeklyGrandChelemMinijeuxDays.length);
        } else if (q.type === 'bonus_diff') {
            q.progression = Math.min(q.objectif, p.weeklyBonuses.length);
        } else if (q.type === 'malus_diff') {
            q.progression = Math.min(q.objectif, p.weeklyMalusSubis.length);
        } else if (q.type === 'reaction_add') {
            q.progression = Math.min(q.objectif, p.dailyReactedMembers.length);
        } else if (q.type === 'streak_hebdo' || q.type === 'streak_hebdo_5') {
            q.progression = Math.min(q.objectif, p.streak || 0);
        } else if (q.type === 'message_salon_unique') {
            const maxDansUnSalon = Math.max(...Object.values(p.dailySalonCounts), 0);
            q.progression = Math.min(q.objectif, maxDansUnSalon);
        } else {
            q.progression = Math.min(q.objectif, q.progression + amt);
        }

        if (q.progression >= q.objectif && !q.terminee) {
            q.terminee = true;
            q.reclamee = true;
            if (isDaily && p.dernierJourStreak !== today) {
                p.streak = (p.streak || 0) + 1;
                p.dernierJourStreak = today;
                checkStreakRewards(userId, p.streak);
            }
            ajouterXpEtMonteeDeNiveau(userId, p, q.xp, q.desc);

            if (isDaily) {
                // Méta-quêtes hebdos : nombre de quotidiennes validées
                p.weeklyDailyCount = (p.weeklyDailyCount || 0) + 1;
                for (const hq of p.quetesHebdo) {
                    if (!hq.terminee && hq.type === 'quetes_daily_validees') {
                        hq.progression = Math.min(hq.objectif, p.weeklyDailyCount);
                        if (hq.progression >= hq.objectif) {
                            hq.terminee = true;
                            hq.reclamee = true;
                            ajouterXpEtMonteeDeNiveau(userId, p, hq.xp, hq.desc);
                        }
                    }
                }

                // Méta-quête Grand Chelem (4/4 quotidiennes)
                const toutesTerminees = p.quetesDuJour.length > 0 && p.quetesDuJour.every(dq => dq.terminee);
                if (toutesTerminees && p.dernierGrandChelem !== today) {
                    p.dernierGrandChelem = today;
                    for (const hq of p.quetesHebdo) {
                        if (!hq.terminee && hq.type === 'full_daily') {
                            hq.progression = Math.min(hq.objectif, hq.progression + 1);
                            if (hq.progression >= hq.objectif) {
                                hq.terminee = true;
                                hq.reclamee = true;
                                ajouterXpEtMonteeDeNiveau(userId, p, hq.xp, hq.desc);
                            }
                        }
                    }
                }
            }
        }
    };

    // Application Quotidiennes
    for (const q of p.quetesDuJour) {
        if (q.terminee) continue;
        if (typesActifs.has(q.type)) {
            validerQuete(q, amount, true);
            modifie = true;
        }
    }

    // Application Hebdomadaires
    for (const q of p.quetesHebdo) {
        if (q.terminee) continue;
        if (typesActifs.has(q.type)) {
            validerQuete(q, amount, false);
            modifie = true;
        }
    }

    if (modifie) bpBridge.demanderSauvegarde();
}

function checkStreakRewards(userId, streak) {
    if (streak === 7) {
        bpBridge.crediterInventaireRoulette(userId, 'ticketSkip', 1);
        envoyerNotificationMP(userId, '🔥 1 SEMAINE DE STREAK !', 'Félicitations pour tes 7 jours consécutifs ! Tu reçois **1 Ticket Skip-Cooldown** offert dans ton inventaire !');
    } else if (streak === 14) {
        bpBridge.crediterInventaireRoulette(userId, 'superBouclier', 2);
        envoyerNotificationMP(userId, '🔥 2 SEMAINES DE STREAK !', 'Incroyable, 14 jours de suite ! Tu reçois **2 Super Boucliers** dans ton inventaire !');
    } else if (streak === 21) {
        bpBridge.crediterInventaireRoulette(userId, 'redirectChoix5', 5);
        envoyerNotificationMP(userId, '🔥 3 SEMAINES DE STREAK !', '21 jours d\'affilée ! Tu remportes **5 Redirections de malus au choix** (limité à 1 par jour) !');
    }
}

// ==========================================
//  VUES DISCORD (EMBEDS & MENUS)
// ==========================================

function buildBPHomeEmbed(membre) {
    const p = getOuCreerProfilBP(membre.id);
    const mult = getMultiplicateurStreak(p.streak);
    const multStr = mult > 1 ? ` *(+${Math.round((mult - 1) * 100)}% d'XP)*` : '';

    const pct = Math.min(100, Math.round((p.xp / XP_PAR_NIVEAU) * 100));
    const nbVert = Math.round((pct / 100) * 10);
    const barre = '🟩'.repeat(nbVert) + '⬜'.repeat(10 - nbVert);

    let desc = `### 🌟 Bienvenue dans le Pass de Combat de Regaïa !\n` +
               `Accomplis tes quêtes, maintiens ta série quotidienne et gravis les **25 paliers** du mois pour remporter des récompenses exclusives !\n\n` +
               `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
               `👤 **Membre :** <@${membre.id}>\n\n` +
               `⭐ **Niveau actuel :** **Niveau ${p.niveau}/${NIVEAU_MAX}**\n\n` +
               `📈 **Progression XP :** \`${barre}\` **${p.xp}/${XP_PAR_NIVEAU} XP**\n\n` +
               `🔥 **Série quotidienne :** **${p.streak} jour${p.streak > 1 ? 's' : ''} consécutif${p.streak > 1 ? 's' : ''}**${multStr}\n\n` +
               `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n`;

    if (p.notifs !== 'desactive' && p.mpBloques) {
        desc += `⚠️ **Attention : Tes MP Discord sont fermés !**\n*Active l'option "Autoriser les messages privés" sur ce serveur pour recevoir tes alertes privées.*\n\n` +
                `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n`;
    }

    const embed = new EmbedBuilder()
        .setColor(0xffd20a)
        .setTitle(`🎫 BATTLE PASS — SAISON ${bpBridge.getBattlePassData().saison || 1}`)
        .setDescription(desc)
        .addFields(
            { 
                name: '🎯 Prochain Palier Majeur', 
                value: `> ${getProchainPalierMajeurText(p.niveau)}\n\u200b`, 
                inline: false 
            },
            { 
                name: '🔔 Notifications privées (MP)', 
                value: `> Statut actuel : **${getLibelleNotif(p.notifs)}**\n> *(Modifiable avec le bouton ci-dessous)*`, 
                inline: false 
            }
        )
        .setFooter({ text: 'Fair-play exigé : le spam et le grind artificiel sont sanctionnés par le staff • Reset à 00h00' })
        .setThumbnail(serverAvatarURL(membre,{ dynamic: true, size: 256 }));

    return embed;
}

function getProchainPalierMajeurText(niveau) {
    const majeurs = [5, 10, 15, 20, 25];
    const next = majeurs.find(n => n > niveau);
    if (!next) return '👑 **Palier Ultime atteint !** Tu as conquis la saison !';
    return `**Niveau ${next} :** ${RECOMPENSES_PALIERS[next].nom}`;
}

function buildBPQuestsEmbed(membre) {
    const p = getOuCreerProfilBP(membre.id);
    synchroniserQuetesProgression(membre.id, p);

    const quotidiennesLignes = p.quetesDuJour.map(q => {
        const icon = q.terminee ? '✅' : '⏳';
        return `${icon} **[${q.xp} XP] ${q.desc}**\n> Progression : \`${q.progression}/${q.objectif}\``;
    }).join('\n\n');

    const hebdosLignes = p.quetesHebdo.map(q => {
        const icon = q.terminee ? '✅' : '⏳';
        return `${icon} **[${q.xp} XP] ${q.desc}**\n> Progression : \`${q.progression}/${q.objectif}\``;
    }).join('\n\n');

    const desc = `# ☀️ QUÊTES QUOTIDIENNES\n` +
                 `*Réinitialisées chaque nuit à 00h00*\n\n` +
                 (quotidiennesLignes || '*Aucune quête active.*') +
                 `\n\n▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
                 `# 📅 QUÊTES HEBDOMADAIRES\n` +
                 `*Réinitialisées chaque lundi*\n\n` +
                 (hebdosLignes || '*Aucune quête active.*');

    return new EmbedBuilder()
        .setColor(0x3498db)
        .setTitle(`📋 QUÊTES DU PASS — ${membre.displayName}`)
        .setDescription(desc)
        .setFooter({ text: 'L\'XP est crédité automatiquement dès la validation d\'une quête !' });
}

function buildBPLadderPayload315(member,authorId,targetId,requested){
    const p=getOuCreerProfilBP(targetId),pages=Math.ceil(NIVEAU_MAX/5);
    const page=Math.min(pages-1,Math.max(0,Number.isInteger(requested)?requested:Math.floor((Math.max(1,p.niveau)-1)/5)));
    const rows=[],tiers=[];
    for(let n=page*5+1;n<=Math.min(NIVEAU_MAX,page*5+5);n++){
        const r=RECOMPENSES_PALIERS[n],claimed=(p.paliersReclames||[]).includes(n),reached=n<=p.niveau;
        rows.push({label:'Niveau '+n+(r.majeur?' • Majeur':'')+(n===p.niveau?' • Actuel':''),value:(claimed?'Obtenu • ':reached?'Atteint • ':'À débloquer • ')+r.nom});
        tiers.push({n,claimed,reached,major:!!r.majeur,current:n===p.niveau,reward:r.nom});
    }
    const embed=new EmbedBuilder().setColor(0x9b59b6).setTitle('Échelle du Battle Pass').setDescription(rows.map(r=>'**'+r.label+'** — '+r.value).join('\n')).setFooter({text:'Page '+(page+1)+'/'+pages+' • Niveau '+p.niveau+'/'+NIVEAU_MAX});
    const components=buildBPButtons(authorId,targetId);
    for(const row of components)for(const button of row.components){const id=button.data?.custom_id;if(id?.startsWith('bp_quests_'))button.setStyle(ButtonStyle.Secondary);if(id?.startsWith('bp_ladder_'))button.setStyle(ButtonStyle.Primary);}
    components.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('bp_ladder_'+authorId+'_'+targetId+'_'+(page-1)).setLabel('Précédent').setStyle(ButtonStyle.Secondary).setDisabled(page===0),new ButtonBuilder().setCustomId('bp_ladder_'+authorId+'_'+targetId+'_'+(page+1)).setLabel('Suivant').setStyle(ButtonStyle.Secondary).setDisabled(page===pages-1)));
    try{const file=require('./community-visuals.js').ladder({level:p.niveau,max:NIVEAU_MAX,page,pages,tiers});const visualEmbed=new EmbedBuilder().setColor(0x9b59b6).setTitle('Échelle du Battle Pass').setImage('attachment://'+file.name);return {embeds:[visualEmbed],components,files:[file],attachments:[]};}catch(error){console.warn('[BP] Canvas paliers :',error.message);return {embeds:[embed],components,attachments:[]};}
}
function buildBPLadderEmbed(membre) {
    const p = getOuCreerProfilBP(membre.id);
    const lignes = [];

    lignes.push('### 🪜 ÉCHELLE DES RÉCOMPENSES — SAISON 1\n');

    for (let niv = NIVEAU_MAX; niv >= 1; niv--) {
        const reco = RECOMPENSES_PALIERS[niv];
        const isMajeur = reco.majeur;
        const estActuel = niv === p.niveau;
        const estPasse = niv < p.niveau;

        const check = estPasse ? '`[ ✓ ]`' : estActuel ? '`[ ▶ ]`' : '`[   ]`';

        if (isMajeur) {
            // Mise en valeur plus imposante pour les Paliers Majeurs
            const cadreActuel = estActuel ? ' 👉 **[TU ES ICI]**' : '';
            lignes.push(
                `\n⭐ **─── PALIER MAJEUR : NIVEAU ${niv} ───**${cadreActuel}\n` +
                `${check} **${reco.nom.toUpperCase()}**\n`
            );
        } else {
            if (estActuel) {
                lignes.push(`👉 🎯 **[NIV. ${String(niv).padStart(2, '0')}]** (${p.xp}/${XP_PAR_NIVEAU} XP) — ${reco.nom}`);
            } else {
                lignes.push(`${check} 🪜 **Niv. ${String(niv).padStart(2, '0')}** — ${reco.nom}`);
            }
        }
    }

    return new EmbedBuilder()
        .setColor(0x9b59b6)
        .setTitle(`🪜 Échelle de Progression — ${membre.displayName}`)
        .setDescription(lignes.join('\n'))
        .setFooter({ text: '⭐ = Palier majeur (tous les 5 niveaux) • 500 XP par niveau' });
}

function buildBPLeaderboardEmbed(guild, authorId) {
    const bpData = bpBridge.getBattlePassData();
    const joueurs = Object.entries(bpData.joueurs || {})
        .filter(([, p]) => p && (p.niveau > 1 || p.xp > 0 || p.actif))
        .map(([uid, p]) => ({
            uid,
            niveau: p.niveau || 1,
            xp: p.xp || 0,
            streak: p.streak || 0,
            scoreTotal: ((p.niveau || 1) * 10000) + (p.xp || 0)
        }))
        .sort((a, b) => b.scoreTotal - a.scoreTotal);

    const medailles = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
    const lignes = joueurs.slice(0, 10).map((j, i) => {
        const m = guild?.members?.cache?.get(j.uid);
        const nom = m?.displayName || `<@${j.uid}>`;
        const streakStr = j.streak > 0 ? ` • 🔥 \`${j.streak}j\`` : '';
        return `${medailles[i]} **${nom}** — **Niveau ${j.niveau}** (${j.xp}/500 XP)${streakStr}`;
    });

    const userRank = joueurs.findIndex(j => j.uid === authorId);
    let footerTxt = "Valide tes quêtes quotidiennes et hebdos pour grimper au classement !";
    if (userRank !== -1) {
        footerTxt = `Ta position : #${userRank + 1} sur ${joueurs.length} membres actifs !`;
    }

    return new EmbedBuilder()
        .setColor(0xf1c40f)
        .setTitle(`🏆 CLASSEMENT DE LA SAISON ${bpData.saison || 1} (BATTLE PASS)`)
        .setDescription(
            `Voici les membres les plus avancés dans le Pass de Combat ce mois-ci !\n\n` +
            (lignes.length > 0 ? lignes.join('\n\n') : '*Aucun membre n\'a encore progressé cette saison.*')
        )
        .setFooter({ text: footerTxt });
}

function buildBPRulesEmbed() {
    return new EmbedBuilder()
        .setColor(0xffd20a)
        .setTitle('📜 RÈGLES & FONCTIONNEMENT DU BATTLE PASS')
        .setDescription(
            `### 1. 🪜 Structure & Progression\n` +
            `• **Durée de saison :** 1 mois calendaire (reset complet des quêtes et des paliers le 1er de chaque mois à 00h00).\n` +
            `• **Progression linéaire :** 25 niveaux au total, coût fixe de **500 XP par niveau** (pas de courbe exponentielle).\n` +
            `• **Paliers Majeurs :** Niveaux **5, 10, 15, 20 et 25** débloquant des récompenses premium (Pack 5 Boucliers, Coup Triple, Sniper, Pseudo Verrouillé, Palier Ultime).\n\n` +
            `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
            `### 2. ☀️ Quêtes Quotidiennes (4 par jour)\n` +
            `• **Reset chaque nuit à 00h00 pile** (heure de Paris). Les quêtes non terminées expirent et ne se reportent pas.\n` +
            `• **Tirage équilibré :**\n` +
            `  - 🟢 **2 Faciles (50 XP)** : 10 messages, 1 roulette, 1 interaction bienveillante...\n` +
            `  - 🟡 **1 Moyenne (100 XP)** : 35 messages, 15 min en vocal, 2 essais mini-jeux...\n` +
            `  - 🔴 **1 Défi / Troll (150 XP)** : parler sous un malus, parer un Feur, résoudre une énigme...\n` +
            `• **Gain de base journalier :** **350 XP** (hors bonus de série).\n\n` +
            `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
            `### 3. 📅 Quêtes Hebdomadaires (3 par semaine)\n` +
            `• **Reset chaque lundi à 00h00.**\n` +
            `• **Objectifs d'endurance :** Rapportent entre **300 et 500 XP** chacune (200 messages, 60 min vocal, 30 tirages roulette, 2 victoires mini-jeux...).\n\n` +
            `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
            `### 4. 🔥 Séries Quotidiennes (Streaks) & Multiplicateurs\n` +
            `• **Maintien du Streak :** Valider au moins **1 quête quotidienne** dans la journée.\n` +
            `• **Pénalité :** Si un jour est sauté, la série retombe immédiatement à **0**.\n` +
            `• **Multiplicateurs d'XP passifs sur toutes les quêtes :**\n` +
            `  - 3 jours consécutifs : **+10% d'XP** (x1.10)\n` +
            `  - 7 jours consécutifs : **+15% d'XP** (x1.15)\n` +
            `  - 14 jours consécutifs : **+25% d'XP** (x1.25)\n` +
            `• **Bonus de palier de série offerts dans l'inventaire :**\n` +
            `  - **7 jours** : 1 Ticket Coupe-File (Skip Cooldown)\n` +
            `  - **14 jours** : 2 Super Boucliers\n` +
            `  - **21 jours** : 5 Redirections de malus au choix\n\n` +
            `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
            `### 5. ⚡ XP Automatique & Inventaire\n` +
            `• L'XP est injecté **automatiquement** dès qu'une quête est complétée.\n` +
            `• Le bonus de streak s'applique en temps réel, les niveaux se franchissent et les objets sont instantanément déposés dans l'inventaire Roulette (\`!rlt claim\`).\n\n` +
            `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
            `### 6. 🔕 Politique Anti-Spam (100% MP)\n` +
            `• Le bot n'envoie **JAMAIS** de notification de quête ou de niveau sur les salons publics.\n` +
            `• 4 réglages au choix via le bouton **🔔 Notifications MP** : Toutes les quêtes, Tous les niveaux, Paliers majeurs uniquement (défaut) ou Désactivé.\n` +
            `• Si tes MP sont fermés, l'erreur est absorbée silencieusement sans polluer les salons.\n\n` +
            `▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬\n\n` +
            `### 🚨 7. FAIR-PLAY & ESPRIT DU SERVEUR (STRICT) 🚨\n` +
            `⚠️ **Le Pass de Combat récompense l'activité naturelle, vivante et chaleureuse sur Regaïa.**\n` +
            `**Le flood artificiel, le monologue, le spam de commandes ou le grind forcé pour monter le pass sont STRICTEMENT INTERDITS et sanctionnables par le staff (réinitialisation du pass, mutes, voire exclusions).**`
        )
        .setFooter({ text: 'Règlement Officiel • Battle Pass Regaïa' });
}

function buildBPButtons(authorId, targetId = null) {
    const tid = targetId || authorId;
    const estSoiMeme = authorId === tid;
    const estAdminInspect = !estSoiMeme && authorId === bpBridge.EPSYS_ID;

    if (estAdminInspect) {
        // Vue modération Epsys sur un autre membre
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`bp_home_${authorId}_${tid}`).setLabel('🏠 Accueil').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`bp_quests_${authorId}_${tid}`).setLabel('📋 Ses Quêtes').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`bp_ladder_${authorId}_${tid}`).setLabel('🪜 Paliers').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`bp_addxp_${authorId}_${tid}`).setLabel('⚡ Ajouter XP').setStyle(ButtonStyle.Success)
        );
        row.addComponents(qolCloseButton('bp_close_'+authorId));
        return [row];
    }

    // Vue standard du membre sur son propre profil
    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`bp_home_${authorId}_${tid}`).setLabel('🏠 Accueil').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`bp_quests_${authorId}_${tid}`).setLabel('📋 Mes Quêtes').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`bp_ladder_${authorId}_${tid}`).setLabel('🪜 Paliers').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`bp_leaderboard_${authorId}_${tid}`).setLabel('🏆 Podium Saison').setStyle(ButtonStyle.Secondary)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`bp_claim_all_${authorId}`).setLabel('🎁 Tout récupérer').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`bp_rules_${authorId}_${tid}`).setLabel('📜 Règles').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`bp_notifs_${authorId}`).setLabel('🔔 Notifications MP').setStyle(ButtonStyle.Secondary)
    );

    row2.addComponents(qolCloseButton('bp_close_'+authorId));
    return [row1, row2];
}

// ==========================================
//  LOGIQUE DE RÉCUPÉRATION (CLAIM)
// ==========================================

function reclamerRecompensesEtXP(membre) {
    const p = getOuCreerProfilBP(membre.id);
    const mult = getMultiplicateurStreak(p.streak);
    let xpGagne = 0;
    const quetesValidees = [];

    // 1. Claim Quotidiennes
    for (const q of p.quetesDuJour) {
        if (q.terminee && !q.reclamee) {
            q.reclamee = true;
            const xpReel = Math.round(q.xp * mult);
            xpGagne += xpReel;
            quetesValidees.push(`${q.desc} (+${xpReel} XP)`);
        }
    }

    // 2. Claim Hebdos
    for (const q of p.quetesHebdo) {
        if (q.terminee && !q.reclamee) {
            q.reclamee = true;
            const xpReel = Math.round(q.xp * mult);
            xpGagne += xpReel;
            quetesValidees.push(`${q.desc} (+${xpReel} XP)`);
        }
    }

    const niveauAvant = p.niveau;
    const ultimeDejaRecu=(p.paliersReclames||[]).includes(NIVEAU_MAX)||Boolean(p.paliersIgnoresAdmin?.includes(NIVEAU_MAX));
    p.xp += xpGagne;
    const paliersDebloques = [];

    // Montée de niveau
    while (p.xp >= XP_PAR_NIVEAU && p.niveau < NIVEAU_MAX) {
        p.xp -= XP_PAR_NIVEAU;
        p.niveau++;
        if(p.paliersReclames.includes(p.niveau)||p.paliersIgnoresAdmin?.includes(p.niveau))continue;
        p.paliersReclames.push(p.niveau);
        bpBridge.crediterRegaDex(membre.id,getMonthKey(),p.niveau);
        const reco = RECOMPENSES_PALIERS[p.niveau];
        if (reco) {
            paliersDebloques.push(`**Niveau ${p.niveau}** : ${reco.nom}`);
            attribuerRecompenseInventaire(membre.id, reco.item);

            // Notification MP si configurée
            const doitEnvoyerMP = (p.notifs === 'niveaux') || (p.notifs === 'paliers' && reco.majeur);
            if (doitEnvoyerMP) {
                envoyerNotificationMP(
                    membre.id,
                    `🎉 NOUVEAU NIVEAU DÉVERROUILLÉ : NIVEAU ${p.niveau} !`,
                    `Félicitations ! Tu as franchi un palier du Pass de Combat !\n\n🎁 **Récompense :** ${reco.nom}\n*Déposée directement dans ton inventaire (\`!rlt claim\`) !*`
                );
            }
        }
    }

    if (p.niveau >= NIVEAU_MAX) {
        p.xp = XP_PAR_NIVEAU; // Cap max
        if (niveauAvant < NIVEAU_MAX && !ultimeDejaRecu) {
            bpBridge.declencherHappyHourRoulette?.(30, `<@${membre.id}> vient d'atteindre le **Niveau ${NIVEAU_MAX} (Palier Ultime)** du Battle Pass !`);
        }
    }

    bpBridge.demanderSauvegarde();
    return { xpGagne, quetesValidees, paliersDebloques };
}

function attribuerRecompenseInventaire(userId, itemKey) {
    if (itemKey === 'palierUltime') {
        bpBridge.crediterInventaireRoulette(userId, 'freeRoll1Min', 1);
        bpBridge.crediterInventaireRoulette(userId, 'epingleSalon', 1);
        const total = (bpBridge.rouletteRedirectCharges.get(userId) || 0) + 3;
        bpBridge.rouletteRedirectCharges.set(userId, total);
    } else {
        // Tous les objets (tickets, boucliers, trèfles, éponges, redirectChoix, pseudoLockSemaine...) vont directement dans !rlt claim !
        bpBridge.crediterInventaireRoulette(userId, itemKey, 1);
    }
}

// =========================
//  HANDLERS MESSAGES & SLASH
// =========================

// Dictionnaire des identifiants simplifiés pour !bpgive
const BP_GIVE_ITEMS = {
    ticket: { id: 'ticketSkip', nom: '🎟️ Ticket Coupe-File (Skip Cooldown)' },
    ticketskip: { id: 'ticketSkip', nom: '🎟️ Ticket Coupe-File (Skip Cooldown)' },
    bouclier: { id: 'bouclier_1', nom: '🛡️ 1 Charge de Bouclier' },
    bouclier1: { id: 'bouclier_1', nom: '🛡️ 1 Charge de Bouclier' },
    bouclier5: { id: 'bouclier_5', nom: '🔰 Pack Défense (5 Boucliers)' },
    packdefense: { id: 'bouclier_5', nom: '🔰 Pack Défense (5 Boucliers)' },
    superbouclier: { id: 'superBouclier', nom: '🔰 Super Bouclier (3 Boucliers)' },
    trefle: { id: 'trefle20', nom: '🍀 Trèfle de Chance (+20% Jackpot)' },
    trefle20: { id: 'trefle20', nom: '🍀 Trèfle de Chance (+20% Jackpot)' },
    eponge: { id: 'eponge', nom: '🧹 Éponge à Malus' },
    minihh: { id: 'miniHH', nom: '⚡ Pass Mini Happy-Hour (2 tirages 5min)' },
    pity: { id: 'pityBoost', nom: '📈 Coup de Pouce Pity (+1 malus/nul)' },
    pityboost: { id: 'pityBoost', nom: '📈 Coup de Pouce Pity (+1 malus/nul)' },
    triple: { id: 'coupTriple', nom: '🎰 Coup Triple (3 tirages gratuits)' },
    couptriple: { id: 'coupTriple', nom: '🎰 Coup Triple (3 tirages gratuits)' },
    sniper: { id: 'redirectChoix', nom: '🎯 Le Sniper (1 Redirection au choix)' },
    redirectchoix: { id: 'redirectChoix', nom: '🎯 Le Sniper (1 Redirection au choix)' },
    redirect5: { id: 'redirectChoix5', nom: '🎯 5 Redirections au choix' },
    pseudo: { id: 'pseudoLockSemaine', nom: '✍️ Gravé dans la roche (Pseudo 1 sem.)' },
    pseudolock: { id: 'pseudoLockSemaine', nom: '✍️ Gravé dans la roche (Pseudo 1 sem.)' },
    freeroll: { id: 'freeRoll1Min', nom: '🎰 Tirage à volonté (1 min)' },
    epingle: { id: 'epingleSalon', nom: '📌 Épingle Salon' },
    ultime: { id: 'palierUltime', nom: '🏆 Pack Palier Ultime' }
};

function buildBPGiveIdEmbed() {
    return new EmbedBuilder()
        .setColor(0xffd20a)
        .setTitle('📋 Identifiants des Récompenses Battle Pass (!bpgiveid)')
        .setDescription(
            `Voici les identifiants pour donner des récompenses avec la commande :\n` +
            `👉 \`!bpgive [membre] [id] [quantité optionnelle]\`\n\n` +
            `• \`ticket\` — 🎟️ Ticket Coupe-File (Skip Cooldown)\n` +
            `• \`bouclier\` — 🛡️ 1 Charge de Bouclier\n` +
            `• \`bouclier5\` — 🔰 Pack Défense (5 Boucliers)\n` +
            `• \`superbouclier\` — 🔰 Super Bouclier (3 Boucliers)\n` +
            `• \`trefle\` — 🍀 Trèfle de Chance (+20% Jackpot)\n` +
            `• \`eponge\` — 🧹 Éponge à Malus\n` +
            `• \`minihh\` — ⚡ Pass Mini Happy-Hour (2 tirages à 5min)\n` +
            `• \`pity\` — 📈 Coup de Pouce Pity (+1 malus / +1 nul)\n` +
            `• \`triple\` — 🎰 Coup Triple (3 tirages gratuits)\n` +
            `• \`sniper\` — 🎯 Le Sniper (1 Redirection au choix)\n` +
            `• \`redirect5\` — 🎯 5 Redirections au choix\n` +
            `• \`pseudo\` — ✍️ Gravé dans la roche (Pseudo verrouillé 1 sem.)\n` +
            `• \`freeroll\` — 🎰 Tirage à volonté (1 min sans cooldown)\n` +
            `• \`epingle\` — 📌 Épingle Salon\n` +
            `• \`ultime\` — 🏆 Pack Palier Ultime (Free roll + Épingle + 3 Redirections)`
        )
        .setFooter({ text: 'Exemple : !bpgive @Epsys ticket 2' });
}

async function handleBattlePassMessage(message, helpers = {}) {
    const raw = message.content.trim();
    const audit=require('./admin-audit.js'),reasonInput=audit.commandReason(raw);
    const parts = (/^!bpgive(?:\s|$)/i.test(raw)?reasonInput.command:raw).split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const sub = parts[1]?.toLowerCase();

    // Commande !bpgiveid (Epsys-only)
    if (cmd === '!bpgiveid') {
        if (message.author.id !== bpBridge.EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }
        await message.reply({ embeds: [buildBPGiveIdEmbed()] });
        return true;
    }

    // Commande !bpgive (Epsys-only)
    if (cmd === '!bpgive') {
        if (message.author.id !== bpBridge.EPSYS_ID) {
            await message.reply("Cette commande est réservée à Epsys.");
            return true;
        }

        if(!reasonInput.reason){await message.reply('Motif obligatoire : !bpgive membre bonus [quantité] | motif');return true;}
        if (parts.length < 3) {
            const embedAide = new EmbedBuilder()
                .setColor(0xe67e22)
                .setTitle('⚠️ Commande incomplète')
                .setDescription(
                    `Il faut préciser le/la membre et l'identifiant du bonus à lui donner !\n\n` +
                    `👉 **Syntaxe :** \`!bpgive [membre] [id du bonus] [quantité optionnelle]\`\n` +
                    `👉 **Exemples :**\n` +
                    `• \`!bpgive @Epsys ticket\`\n` +
                    `• \`!bpgive @Epsys bouclier5 2\`\n` +
                    `• \`!bpgive @Epsys trefle\`\n\n` +
                    `📋 Tape **\`!bpgiveid\`** pour voir la liste complète de tous les identifiants disponibles !`
                );
            await message.reply({ embeds: [embedAide] });
            return true;
        }

        const queryMembre = parts[1];
        let cible = message.mentions.members.first();
        if (!cible && helpers.findMemberByName) {
            cible = helpers.findMemberByName(message.guild, queryMembre).found;
        }

        if (!cible) {
            await message.reply("❌ Membre introuvable. Mentionne-le ou écris son pseudo exact.");
            return true;
        }

        const slug = parts[2].toLowerCase();
        const itemInfo = BP_GIVE_ITEMS[slug];

        if (!itemInfo) {
            await message.reply(`❌ Identifiant de bonus inconnu : \`${slug}\`.\nTape **\`!bpgiveid\`** pour voir la liste des bonus valides !`);
            return true;
        }

        const quantite = Math.max(1, parseInt(parts[3], 10) || 1);

        for (let i = 0; i < quantite; i++) {
            attribuerRecompenseInventaire(cible.id, itemInfo.id);
        }
        bpBridge.demanderSauvegarde();
        audit.commandEvent(message,reasonInput.reason,cible.id,'Battle Pass · attribution bonus','',`${itemInfo.id} × ${quantite}`);

        const embedSucces = new EmbedBuilder()
            .setColor(0x2ecc71)
            .setTitle('🎁 Récompense Battle Pass attribuée !')
            .setDescription(
                `**${quantite > 1 ? `x${quantite} ` : ''}${itemInfo.nom}** ${quantite > 1 ? 'ont été déposés' : 'a été déposé'} avec succès dans l'inventaire de <@${cible.id}> !\n\n` +
                `*Le membre peut ${quantite > 1 ? 'les' : 'l\''}activer à tout moment avec \`!rlt claim\`.*`
            )
            .setFooter({ text: 'Cacabot Battle Pass • Commande Epsys' });

        await message.reply({ embeds: [embedSucces] });
        return true;
    }

    if (['!bp', '!pass', '!battlepass'].includes(cmd)) {
        // Commande d'administration Epsys : !bp questforce [membre]
        if (sub === 'questforce') {
            if (message.author.id !== bpBridge.EPSYS_ID) {
                await message.reply("Cette commande est réservée à Epsys.");
                return true;
            }

            const query = parts.slice(2).join(" ");
            let cible = message.mentions.members.first();
            if (!cible) {
                if (!query) cible = message.member;
                else if (helpers.findMemberByName) {
                    const result = helpers.findMemberByName(message.guild, query);
                    if (result.multiple && helpers.askDisambiguation) {
                        return helpers.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                            const mb = message.guild.members.cache.get(user.id);
                            if (mb) afficherMenuQuestforce(message, mb);
                        });
                    }
                    cible = result.found;
                }
            }

            if (!cible) {
                await message.reply("Membre introuvable. Usage : `!bp questforce [pseudo/mention]`");
                return true;
            }

            return await afficherMenuQuestforce(message, cible);
        }

        // Commande de prévisualisation de l'embed d'onboarding : !bp embedtest
        if (sub === 'embedtest') {
            if (message.author.id !== bpBridge.EPSYS_ID) {
                await message.reply("Cette commande est réservée à Epsys.");
                return true;
            }
            const embedTest = buildBPOnboardingEmbed(message.member);
            const rowTest = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`bp_test_btn_actif`).setLabel('Activer le battle pass ! ✅').setStyle(ButtonStyle.Success).setDisabled(true),
                new ButtonBuilder().setCustomId(`bp_test_btn_refus`).setLabel('Annuler ❌').setStyle(ButtonStyle.Danger).setDisabled(true)
            );
            await message.reply({ content: "🔍 **Prévisualisation de l'embed d'activation (Boutons désactivés en mode test) :**", embeds: [embedTest], components: [rowTest] });
            return true;
        }

        // Inspection d'un autre membre : !bp [membre] ou !pass [membre]
        const queryMembre = parts.slice(1).join(" ");
        let cible = message.member;

        if (queryMembre) {
            const mention = message.mentions.members.first();
            if (mention) {
                cible = mention;
            } else if (helpers.findMemberByName) {
                const result = helpers.findMemberByName(message.guild, queryMembre);
                if (result.multiple && helpers.askDisambiguation) {
                    return helpers.askDisambiguation(message, message.guild, result.candidates, async (user) => {
                        const mb = message.guild.members.cache.get(user.id);
                        if (mb) {
                            const embed = buildBPHomeEmbed(mb);
                            const rows = buildBPButtons(message.author.id, mb.id);
                            sendPersonalMenu(message,'battlepass',{ embeds: [embed], components: rows });
                        }
                    });
                }
                if (result.found) cible = result.found;
                else {
                    await message.reply("Membre introuvable sur le serveur.");
                    return true;
                }
            }
        }

        // Si le membre inspecté (ou soi-même) n'a jamais activé le pass et n'a jamais joué à la roulette
        const pCible = getOuCreerProfilBP(cible.id);
        if (!pCible.actif && cible.id === message.author.id) {
            const embedOnboarding = buildBPOnboardingEmbed(message.member);
            const rowOnboarding = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`bp_activer_${message.author.id}`).setLabel('Activer le battle pass ! ✅').setStyle(ButtonStyle.Success),
                new ButtonBuilder().setCustomId(`bp_refuser_${message.author.id}`).setLabel('Annuler ❌').setStyle(ButtonStyle.Danger)
            );
            await message.reply({ embeds: [embedOnboarding], components: [rowOnboarding] });
            return true;
        }

        const { MessageFlags } = require('discord.js');
        const embed = buildBPHomeEmbed(cible);
        const rows = buildBPButtons(message.author.id, cible.id);
        await message.reply({ 
            embeds: [embed], 
            components: rows,
            flags: [MessageFlags.SuppressNotifications],
            allowedMentions: { repliedUser: false }
        });
        return true;
    }
    return false;
}

function buildBPOnboardingEmbed(membre) {
    return new EmbedBuilder()
        .setColor(0xffd20a)
        .setTitle('🎫 DÉCOUVRE LE BATTLE PASS DE LA ROULETTE !')
        .setDescription(
            `Bienvenue <@${membre.id}> ! Tu n'as pas encore rejoint le **Battle Pass mensuel de Regaïa**.\n\n` +
            `### 🎯 C'est quoi le Battle Pass ?\n` +
            `Chaque mois, monte à travers **25 niveaux** pour débloquer des récompenses gratuites pour la roulette regaïenne :\n` +
            `• 🛡️ Boucliers de protection contre les malus\n` +
            `• 🎟️ Tickets pour passer les cooldowns de roulette\n` +
            `• 🎰 Coups triples, redirections de malus et pouvoirs exclusifs\n\n` +
            `### ☀️ Comment monter en niveau ?\n` +
            `Accomplis 4 quêtes quotidiennes et 3 quêtes hebdos simples en participant au serveur (messages, vocaux, mini-jeux, interactions).\n\n` +
            `> 🔕 **Tranquillité garantie :** Toutes les alertes en message privé (MP) sont **désactivées par défaut**. Tu ne recevras aucun MP sans l'avoir choisi.\n\n` +
            `*Veux-tu activer ton Battle Pass pour la saison en cours ?*`
        )
        .setFooter({ text: 'Clique sur un bouton ci-dessous pour confirmer ton choix' })
        .setThumbnail(serverAvatarURL(membre,{ dynamic: true, size: 256 }));
}

async function afficherMenuQuestforce(message, cible) {
    const p = getOuCreerProfilBP(cible.id);
    const embed = buildBPQuestsEmbed(cible);
    embed.setTitle(`🛠️ [ADMIN] Quêtes de ${cible.displayName} — Force Completion`);

    const options = [];
    p.quetesDuJour.forEach((q, idx) => {
        if (!q.terminee) {
            options.push({
                label: `☀️ [Q${idx + 1}] (+${q.xp} XP) ${q.desc}`.slice(0, 100),
                description: `Progression : ${q.progression}/${q.objectif} (Quotidienne)`.slice(0, 100),
                value: `daily::${q.id}`
            });
        }
    });

    p.quetesHebdo.forEach((q, idx) => {
        if (!q.terminee) {
            options.push({
                label: `📅 [H${idx + 1}] (+${q.xp} XP) ${q.desc}`.slice(0, 100),
                description: `Progression : ${q.progression}/${q.objectif} (Hebdomadaire)`.slice(0, 100),
                value: `weekly::${q.id}`
            });
        }
    });

    if (options.length === 0) {
        embed.setDescription("Toutes les quêtes de ce membre sont déjà terminées !");
        await message.reply({ embeds: [embed] });
        return true;
    }

    const menu = new StringSelectMenuBuilder()
        .setCustomId(`bp_questforce_select_${cible.id}`)
        .setPlaceholder('Sélectionne une quête à compléter de force...')
        .addOptions(options.slice(0, 25));

    const row = new ActionRowBuilder().addComponents(menu);
    await message.reply({ embeds: [embed], components: [row] });
    return true;
}

async function handleBattlePassSlash(interaction) {
    if (['bp', 'pass', 'battlepass'].includes(interaction.commandName)) {
        const embed = buildBPHomeEmbed(interaction.member);
        const rows = buildBPButtons(interaction.user.id);
        await interaction.reply({ embeds: [embed], components: rows });
        return true;
    }
    return false;
}

async function handleBattlePassInteraction(interaction) {
    const id=interaction.customId||'';
    if(interaction.user.id===bpBridge.EPSYS_ID&&(id.startsWith('bp_questforce_select_')||id.startsWith('bp_modal_addxp_'))){
        return require('./admin-audit.js').confirm(interaction,i=>{
            const quest=i.customId.startsWith('bp_questforce_select_'),target=i.customId.replace(quest?'bp_questforce_select_':'bp_modal_addxp_',''),p=bpBridge.getBattlePassData()?.joueurs?.[target],choice=i.values?.[0];
            const q=choice?([...p?.quetesDuJour||[],...p?.quetesHebdo||[]].find(q=>q.id===choice.split('::')[1])):null;
            return {target,field:quest?'Battle Pass · quête forcée':'Battle Pass · XP',value:{niveau:p?.niveau||0,xp:p?.xp||0,quete:q?{id:q.id,progression:q.progression,terminee:q.terminee}:null},selection:choice||null};
        },handleBattlePassInteractionUnchecked);
    }
    return handleBattlePassInteractionUnchecked(interaction);
}
async function handleBattlePassInteractionUnchecked(interaction) {
    // 1. Soumission de la modale "Ajouter XP" par Epsys
    if (interaction.isModalSubmit() && interaction.customId.startsWith('bp_modal_addxp_')) {
        if (interaction.user.id !== bpBridge.EPSYS_ID) {
            return interaction.reply({ content: "Action réservée à Epsys.", flags: 64 });
        }

        const cibleId = interaction.customId.replace('bp_modal_addxp_', '');
        const xpValeurStr = interaction.fields.getTextInputValue('xp_amount').trim();
        const xpAmount = parseInt(xpValeurStr, 10);

        if (isNaN(xpAmount) || xpAmount <= 0) {
            return interaction.reply({ content: "❌ Montant d'XP invalide. Saisis un nombre entier positif.", flags: 64 });
        }

        await interaction.deferReply({flags:64});
        const p = getOuCreerProfilBP(cibleId);
        ajouterXpEtMonteeDeNiveau(cibleId, p, xpAmount, `[AJOUT ADMIN EPSYS]`);
        bpBridge.demanderSauvegarde();

        const cibleMembre = interaction.guild?.members.cache.get(cibleId);
        const embedMaj = buildBPHomeEmbed(cibleMembre || { displayName: `ID ${cibleId}` });

        if (interaction.message?.editable) {
            await interaction.message.edit({ embeds: [embedMaj], components: buildBPButtons(interaction.user.id, cibleId) }).catch(() => {});
        }

        await interaction.editReply({
            content: `⚡ **+${xpAmount} XP ajoutés avec succès à <@${cibleId}> !**\nNiveau actuel : **Niv. ${p.niveau}** (${p.xp}/${XP_PAR_NIVEAU} XP).`
        });
        return true;
    }

    const id = interaction.customId;
    if (!id) return false;

    // Action Admin Epsys : Bouton "Ajouter XP" -> ouverture de la modale
    if (id.startsWith('bp_addxp_')) {
        const parts = id.split('_');
        const authorId = parts[2];
        const targetId = parts[3];

        if (interaction.user.id !== bpBridge.EPSYS_ID) {
            return interaction.reply({ content: "Ce bouton est réservé à Epsys.", flags: 64 });
        }

        const { ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
        const modal = new ModalBuilder()
            .setCustomId(`bp_modal_addxp_${targetId}`)
            .setTitle(`⚡ Ajouter de l'XP Battle Pass`);

        const xpInput = new TextInputBuilder()
            .setCustomId('xp_amount')
            .setLabel("Montant d'XP à ajouter (ex : 50, 100, 500)")
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('50')
            .setMinLength(1)
            .setMaxLength(5)
            .setRequired(true);

        const firstActionRow = new ActionRowBuilder().addComponents(xpInput);
        modal.addComponents(firstActionRow);

        await interaction.showModal(require('./admin-audit.js').addReason(modal));
        return true;
    }

    // Action Admin Epsys : Forcer la complétion d'une quête
    if (id.startsWith('bp_questforce_select_')) {
        if (interaction.user.id !== bpBridge.EPSYS_ID) {
            return interaction.reply({ content: "Cette action est réservée à Epsys.", flags: 64 });
        }

        const cibleId = id.replace('bp_questforce_select_', '');
        const valChoisie = interaction.values[0];
        const [categorie, queteId] = valChoisie.split('::');
        const p = getOuCreerProfilBP(cibleId);

        let queteTrouvee = null;
        if (categorie === 'daily') {
            queteTrouvee = p.quetesDuJour.find(q => q.id === queteId);
        } else {
            queteTrouvee = p.quetesHebdo.find(q => q.id === queteId);
        }

        if (!queteTrouvee || queteTrouvee.terminee) {
            return interaction.reply({ content: "Cette quête a déjà été terminée ou n'existe plus.", flags: 64 });
        }

        // Complétion immédiate
        queteTrouvee.progression = queteTrouvee.objectif;
        queteTrouvee.terminee = true;
        queteTrouvee.reclamee = true;

        if (categorie === 'daily') {
            const today = getTodayKey();
            if (p.dernierJourStreak !== today) {
                p.streak = (p.streak || 0) + 1;
                p.dernierJourStreak = today;
                checkStreakRewards(cibleId, p.streak);
            }
        }

        ajouterXpEtMonteeDeNiveau(cibleId, p, queteTrouvee.xp, `[FORCÉ PAR ADMIN] ${queteTrouvee.desc}`);
        bpBridge.demanderSauvegarde();

        const cibleMembre = interaction.guild.members.cache.get(cibleId);
        const embedMaj = buildBPQuestsEmbed(cibleMembre || { displayName: `ID ${cibleId}` });
        embedMaj.setTitle(`✅ Quête complétée de force pour ${cibleMembre?.displayName ?? cibleId} !`);

        await interaction.update({ embeds: [embedMaj], components: [] });
        await interaction.followUp({
            content: `⚡ **Succès !** La quête **${queteTrouvee.desc}** (+${queteTrouvee.xp} XP) a été validée pour <@${cibleId}> !\nNiveau actuel : **Niv. ${p.niveau}** (${p.xp}/${XP_PAR_NIVEAU} XP).`,
            flags: 64
        });
        return true;
    }

    // 1. Menu déroulant des notifications (en MP ou sur le serveur)
    if (id === 'bp_notifs_select') {
        const p = getOuCreerProfilBP(interaction.user.id);
        const choix = interaction.values[0];
        p.notifs = choix;
        bpBridge.demanderSauvegarde();

        if (choix === 'desactive') {
            await interaction.reply({ content: '🔕 **Notifications MP désactivées !** Tu ne recevras plus de message privé de Cacabot.', flags: 64 });
            return true;
        }

        // Test d'envoi immédiat pour vérifier que les MPs ne sont pas fermés
        const testOk = await envoyerNotificationMP(
            interaction.user.id,
            '🔔 TEST DE NOTIFICATION BATTLE PASS',
            `Tes préférences ont été mises à jour sur : **${getLibelleNotif(choix)}** !\nCe message confirme que tes MP Discord sont bien ouverts.`,
            true
        );

        if (!testOk) {
            await interaction.reply({
                content: `⚠️ **T'as fermé tes MP de la part des membres du serveur, je peux rien t'envoyer !**\nOuvre d'abord tes messages privés dans tes paramètres Discord si tu veux recevoir tes alertes 😉`,
                flags: 64
            });
        } else {
            await interaction.reply({
                content: `✅ **Préférences enregistrées !** Je viens de t'envoyer un message privé de test pour confirmer.`,
                flags: 64
            });
        }
        return true;
    }

    if (!id.startsWith('bp_')) return false;

    const parts = id.split('_');
    const isClaimAll = parts[1] === 'claim' && parts[2] === 'all';

    const action = isClaimAll ? 'claim' : parts[1];
    const authorId = isClaimAll ? parts[3] : parts[2];
    const targetId = isClaimAll ? authorId : (parts[3] || authorId);

    if (interaction.user.id !== authorId) {
        return interaction.reply({ content: "Ce n'est pas ton menu 😌", flags: 64 });
    }

    if(action==='close'&&interaction.isButton())return closePersonalMenu(interaction);
    // Clic sur "🎁 Tout récupérer"
    if (action === 'claim' && parts[2] === 'all') {
        await interaction.deferUpdate();
        const claimResult = reclamerRecompensesEtXP(interaction.member);

        let descFeedback = '';
        if (claimResult.xpGagne > 0 || claimResult.paliersDebloques.length > 0) {
            descFeedback = `🎉 **Tout a été récupéré avec succès !**\n\n`;
            if (claimResult.quetesValidees.length > 0) {
                descFeedback += `• **Quêtes validées :** +${claimResult.xpGagne} XP\n> ${claimResult.quetesValidees.join('\n> ')}\n\n`;
            }
            if (claimResult.paliersDebloques.length > 0) {
                descFeedback += `• **Paliers débloqués :**\n> ${claimResult.paliersDebloques.join('\n> ')}\n\n` +
                                `-# 🎒 *Tes récompenses ont été déposées dans ton inventaire (\`!rlt claim\`) !*`;
            }
        } else {
            descFeedback = `✅ **Tout est déjà à jour !**\nToutes tes quêtes terminées et tes récompenses de palier atteintes ont déjà été collectées dans ton inventaire (\`!rlt claim\`).`;
        }

        const embedMaj = buildBPHomeEmbed(interaction.member);
        await interaction.editReply({ embeds: [embedMaj], components: buildBPButtons(authorId) });
        await interaction.followUp({ content: descFeedback, flags: 64 });
        return true;
    }

    // Clic sur "Activer le battle pass ! ✅"
    if (action === 'activer') {
        const p = getOuCreerProfilBP(authorId, true);
        p.actif = true;
        bpBridge.demanderSauvegarde();

        const embedHome = buildBPHomeEmbed(interaction.member);
        const rowsHome = buildBPButtons(authorId);
        await interaction.update({ embeds: [embedHome], components: rowsHome });
        return true;
    }

    // Clic sur "Annuler ❌"
    if (action === 'refuser') {
        await interaction.update({
            content: "❌ **Battle Pass annulé !**\n*Tu pourras l'activer à tout moment en tapant `!bp` ou en faisant un tirage à la roulette.*",
            embeds: [],
            components: []
        });
        return true;
    }

    const cibleMembre = interaction.guild?.members.cache.get(targetId) || interaction.member;

    if (action === 'home') {
        await interaction.update({ attachments:[], embeds: [buildBPHomeEmbed(cibleMembre)], components: buildBPButtons(authorId, targetId) });
        return true;
    }

    if (action === 'quests') {
        await interaction.update({ attachments:[], embeds: [buildBPQuestsEmbed(cibleMembre)], components: buildBPButtons(authorId, targetId) });
        return true;
    }

    if (action === 'ladder') {
        if(targetId!==authorId&&authorId!==bpBridge.EPSYS_ID){await interaction.reply({content:'Accès réservé.',flags:64});return true;}
        await interaction.update(buildBPLadderPayload315(cibleMembre,authorId,targetId,parts[4]===undefined?undefined:Number(parts[4])));
        return true;
    }

    if (action === 'leaderboard') {
        await interaction.update({ attachments:[], embeds: [buildBPLeaderboardEmbed(interaction.guild, authorId)], components: buildBPButtons(authorId, targetId) });
        return true;
    }

    if (action === 'rules') {
        await interaction.update({ attachments:[], embeds: [buildBPRulesEmbed()], components: buildBPButtons(authorId, targetId) });
        return true;
    }

    if (action === 'notifs') {
        const p = getOuCreerProfilBP(interaction.user.id);
        const embed = new EmbedBuilder()
            .setColor(0x5865f2)
            .setTitle('⚙️ Paramètres des Notifications Privées (MP)')
            .setDescription(
                `Choisis quand tu souhaites que Cacabot t'envoie un message privé pour ton Battle Pass !\n\n` +
                `• **Statut actuel :** **${getLibelleNotif(p.notifs)}**\n` +
                (p.mpBloques ? `\n⚠️ *Tes MP Discord semblent fermés aux membres du serveur.*` : '')
            )
            .setFooter({ text: 'Sélectionne une option dans le menu ci-dessous' });

        const rowMenu = buildNotifSettingsRow(p.notifs);
        await interaction.reply({ embeds: [embed], components: [rowMenu,qolCloseRow('bp_close_'+interaction.user.id)], flags: 64 });
        return true;
    }

    return false;
}

module.exports = {
    initBattlePassState,
    trackBattlePassProgress,
    handleBattlePassMessage,
    handleBattlePassSlash,
    handleBattlePassInteraction
};