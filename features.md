# Fonctionnalités de L'Atelier des Lutins

## Version 1.4.1

- ✅ Boutons du HUD (vitesse, pause, son, aide, fermeture) à 44 px minimum sur mobile et pointeur grossier
- ✅ Pincement sur les zones d'interface neutralisé par `touch-action: pan-x pan-y`, sans bloquer le défilement ni le pincement caméra du canvas
- ✅ 32 tests Vitest et 11 E2E Playwright (HUD 44 px et `visualViewport.scale` stable pendant le pincement)

## Version 1.4.0

- ✅ PWA installable : manifeste, icones 192/512/maskable, service worker avec precache du jeu et hors ligne apres la premiere visite
- ✅ Cache versionne par hash du contenu et purge des anciens caches a l'activation, sans rechargement force
- ✅ Zones sures et unites dynamiques sur dock, bouton Orienter, barre d'ordres et HUD, `pointercancel` libere les commandes tactiles
- ✅ 32 tests Vitest et 11 E2E Playwright (hors ligne, matrice mobile et paysage, bureau 1920 x 1080)

- **Chaîne de production** : tapis roulants, distributeurs de bois, tissu ou électronique, établis, cabines de peinture rouge, bleue ou verte, emballeuses et catapultes.
- **Trieurs intelligents** : alternance gauche/droite, trois sorties ou filtre par couleur, matière, jouet, emballage ou état.
- **Commandes** : lettres d'enfants avec jouet, couleur et emballage, récompense en or, pénalité en cas d'expiration.
- **Événements** : surchauffes et réparations, bourrages d'emballeuse, courant d'air glacial, Frénésie de Noël après trois commandes réussies.
- **Campagne de Noël** : trois nuits (La Veille, Le Réveillon, Le Grand Départ) à 30, 36 puis 42 cadeaux, déblocage séquentiel, étoiles et records par nuit.
- **Difficultés** : Apprenti, Lutin et Grand Faiseur au menu (boutons de 44 px, `aria-pressed`), caisse de départ, durée des commandes, fréquence des surchauffes et pénalité d'expiration ajustées.
- **Sauvegarde versionnée** : clé `atelier-des-lutins-v1` avec difficulté, sourdine, nuits terminées, records par difficulté et instantané complet de la nuit en cours ; reprise exacte (or, temps, constructions, objets, commandes, générateur) depuis le menu ; stockage abîmé toléré.
- **Progression** : 30 à 42 cadeaux selon la nuit, vitesse 1x, 2x ou 3x, pause et construction pendant la pause.
- **Décor 3D procédural** : atelier en rondins, quai du traîneau, rennes, neige, guirlandes et particules.
- **Audio Web Audio** : ambiance, mélodie d'hiver et grelots sur le bus Musique, cloches, machines, catapulte, livraisons et fanfare sur le bus Effets ; volumes Musique et Effets séparés et persistés.
- **Qualité graphique** : Auto, Basse ou Haute persistée (pixel ratio plafonné, ombres), panneau Réglages nommé au menu et depuis l'aide, fermable avec Échap.
- **Tactile** : dock en grille de 44 px minimum, panneaux compacts, pincement pour zoomer, glissement du décor pour déplacer la caméra, vérifiés par E2E et `check-touch`.
- **Accessibilité** : boutons nommés, aide lisible, crédits, mouvement réduit (attribut `data-reduced-motion`, animations non essentielles des rennes, du traîneau, du feu et des guirlandes coupées).
