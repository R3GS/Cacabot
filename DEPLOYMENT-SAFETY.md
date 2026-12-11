# Déploiement sécurisé

- Maintenir une seule réplique de Cacabot et éviter les déploiements avec chevauchement.
- Pour un hébergement à plusieurs conteneurs, monter le même volume partagé (mkdir atomique) dans chaque réplique, puis définir CACABOT_SHARED_LOCK_DIR avec le chemin absolu du montage. Un montage local différent par conteneur ne protège pas les répliques entre elles.
- Le verrou partagé refuse le démarrage si le dossier est inaccessible ou déjà verrouillé. Après un arrêt brutal, vérifier impérativement que l'ancienne instance est arrêtée avant de supprimer manuellement le répertoire cacabot-*.lock. Ne jamais le supprimer sur un simple délai.
- Sans cette variable, seul le verrou réseau local est actif.
- Les sauvegardes Discord sont des snapshots, pas une base transactionnelle. Pour une garantie ACID face à un crash brutal, une base transactionnelle persistante et une migration validée restent nécessaires.
- npm test exécute les tests hors ligne ; les résultats GitHub Actions doivent être contrôlés avant déploiement.
