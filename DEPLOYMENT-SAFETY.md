# Déploiement sécurisé

- Maintenir une seule réplique de Cacabot et éviter les déploiements avec chevauchement.
- Pour un hébergement à plusieurs conteneurs, monter le même volume partagé (mkdir atomique) dans chaque réplique, puis définir CACABOT_SHARED_LOCK_DIR avec le chemin absolu du montage. Un montage local différent par conteneur ne protège pas les répliques entre elles.
- Le verrou partagé refuse le démarrage si le dossier est inaccessible ou déjà verrouillé. Après un arrêt brutal, vérifier impérativement que l'ancienne instance est arrêtée avant de supprimer manuellement le répertoire cacabot-*.lock. Ne jamais le supprimer sur un simple délai.
- Sans cette variable, seul le verrou réseau local est actif.
- Les sauvegardes Discord sont des snapshots, pas une base transactionnelle. Pour une garantie ACID face à un crash brutal, une base transactionnelle persistante et une migration validée restent nécessaires.
- npm test exécute les tests hors ligne ; les résultats GitHub Actions doivent être contrôlés avant déploiement.

## Snapshot durable optionnel

Définir CACABOT_STATE_DIR vers un dossier persistant existant, accessible uniquement au bot, sur un système de fichiers supportant fsync et rename atomique. Une copie locale vérifiée est alors écrite avant chaque publication Discord ; au redémarrage, la séquence la plus récente l'emporte. Utiliser le même volume pour le verrou partagé si plusieurs conteneurs sont possibles. Ne pas monter un dossier public. Ce mécanisme réduit la fenêtre de perte mais ne remplace pas une transaction ACID ni une sauvegarde externe.

Les demandes de sauvegarde simultanées sont regroupées par lots. Chaque appel attend toujours une publication Discord réussie d'un snapshot créé après sa demande ; une demande arrivée pendant un envoi attend le lot suivant. Aucun acquittement économique anticipé sur la seule copie locale.

## Étapes avant une migration transactionnelle

- Vérifier le volume persistant Coolify, l'espace disponible et les permissions, sur une instance de test isolée.
- Exporter et valider un JSON complet ; conserver l'empreinte et la séquence de référence hors du volume.
- Importer dans une base de test, comparer les soldes, quantités, inventaires, échanges actifs et registres de récompenses, puis tester un arrêt brutal.
- Conserver les exports JSON Discord et le format de restauration historique. Ne pas basculer le stockage avant validation et prévoir un retour arrière sans perdre de transactions.
- Mesurer les acquittements, le temps de rendu et les durées des sauvegardes avant/après ; ne pas assimiler un acquittement rapide à une transaction déjà durable.
