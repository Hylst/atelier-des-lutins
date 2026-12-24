# À propos de L'Atelier des Lutins

L'Atelier des Lutins est un jeu de gestion et de logistique de Noël en 3D isométrique. Au Pôle Nord, la campagne de Noël comporte trois nuits : La Veille (trente cadeaux en douze minutes), Le Réveillon (trente-six cadeaux) et Le Grand Départ (quarante-deux cadeaux en onze minutes). Chaque nuit terminée débloque la suivante. Trois difficultés (Apprenti, Lutin, Grand Faiseur) ajustent la caisse de départ, la durée des commandes, la fréquence des surchauffes et la pénalité d'expiration. Le joueur construit une chaîne de production sur une grille : distributeurs de matière brute, tapis roulants, établis de façonnage, cabines de peinture, emballeuses, trieurs intelligents et catapultes à cadeaux.

Les commandes arrivent sous forme de lettres d'enfants, avec un jouet, une couleur et un emballage à respecter. Les machines peuvent surchauffer et tomber en panne ; une emballeuse qui reçoit un jouet non peint se bouche quatre secondes ; un courant d'air glacial ralentit périodiquement les tapis exposés ; trois livraisons correctes d'affilée déclenchent la Frénésie de Noël.

La simulation est déterministe et testée indépendamment du rendu. La sauvegarde locale versionnée `atelier-des-lutins-v1` conserve la difficulté, la sourdine, les nuits terminées, les records par difficulté et l'instantané de la nuit en cours pour la reprise exacte au rechargement. Un stockage abîmé retombe sur les valeurs par défaut. Le décor, les machines, les particules et l'audio sont procéduraux, sans aucune ressource externe. Les commandes sont adaptées au tactile avec zoom par pincement, déplacement du décor et boutons de 44 pixels minimum.

Jeu imaginé et dirigé par Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA, sons synthétisés en Web Audio.

Le panneau Réglages (menu ou aide) règle les volumes Musique et Effets séparément et la qualité graphique Auto, Basse ou Haute ; ces réglages, la difficulté, la campagne et la nuit en cours sont conservés dans `atelier-des-lutins-v1`.

Le jeu est installable comme PWA et se relance hors ligne apres une premiere visite.
