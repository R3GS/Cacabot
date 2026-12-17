# Exploitation avant SQLite

- Configurer CACABOT_STATE_DIR avec un chemin absolu monté sur un volume persistant Coolify. Sans ce volume, Discord reste indispensable pour confirmer une sauvegarde.
- Si le volume est configuré, la copie locale validée est durable ; un export Discord en échec est retenté et signalé dans !perf. Au démarrage, la vérification de fraîcheur Discord reste obligatoire tant que le JSON local n'est pas la source de vérité exclusive.
- Configurer CACABOT_SHARED_LOCK_DIR sur un volume partagé par toutes les instances si plusieurs conteneurs peuvent se chevaucher. Après un SIGKILL, arrêter et vérifier toutes les instances avant de supprimer manuellement le répertoire cacabot-*.lock concerné. Ne jamais le supprimer sur un simple critère d'âge.
- Le pnpm-lock.yaml existant ne couvre pas canvas : régénérer un lockfile complet dans un environnement Node compatible avant de passer à une installation figée. Ne pas activer un lockfile incomplet.
- Les checkpoints Arcade synchrones et la sérialisation JSON complète restent à remplacer par des transactions durables ; ne pas déplacer leur persistance après la confirmation d'une action sans test de restauration.

Les checkpoints Arcade et l'index des archives utilisent désormais une écriture durable avec fichier temporaire unique et fsync. La compression Arcade reste synchrone afin de ne pas rompre les garanties de restauration.

Les caches dérivés TCG et Arcade sont désormais plafonnés en mémoire. Le lockfile pnpm reste incomplet : sa régénération et un véritable build Docker sont encore requis pour garantir des installations reproductibles.
