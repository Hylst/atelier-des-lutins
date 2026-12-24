# Version 1.4.1 (24/12/2026)

- HUD tactile : boutons de vitesse 1x/2x/3x, pause, son, aide et fermeture des panneaux portés à 44 px minimum en largeur et en hauteur sur pointeur grossier et mobile.
- Zoom de page neutralisé sur les zones d'interface (`touch-action: pan-x pan-y` sur le conteneur principal) : le pincement à deux doigts reste réservé à la caméra du canvas et le défilement des panneaux reste possible.
- Test E2E mobile étendu aux boutons `.st-speed` du HUD et à l'absence de zoom de page pendant le pincement.

# Version 1.4.0 (24/12/2026)

- PWA installable et hors ligne : manifeste, icones 192, 512 et maskable, service worker genere au build qui precache le HTML, les icones, les polices et les ressources locales du jeu ; cache versionne par hash et purge des anciens caches a l'activation.
- Zones sures `env(safe-area-inset-*)` et unites dynamiques sur dock, bouton Orienter, barre d'ordres et HUD, liberation des entrees tactiles sur `pointercancel`.
- Tests : 32 tests Vitest dont 4 sur le manifeste et le service worker, 11 E2E Playwright dont un rechargement hors ligne et une matrice responsive ; build environ 944 Ko (250 Ko gzip).

# Version 1.3.0 (23/12/2026)

- Volumes Musique et Effets séparés et persistés dans `atelier-des-lutins-v1`, sourdine conservée ; bus Musique (ambiance, mélodie) et Effets dédiés.
- Audio enrichi : mélodie d'hiver à la boîte à musique et grelots lointains planifiés sur le bus Musique en plus de l'ambiance mécanique et du feu.
- Qualité graphique Auto, Basse ou Haute persistée et appliquée aussitôt (pixel ratio plafonné, ombres) ; Auto choisit Basse en économie de données ou sur appareil modeste.
- Panneau Réglages nommé au menu et depuis l'aide en jeu, curseurs et boutons de 44 px, boutons qualité `aria-pressed`, fermable avec Échap ; 28 tests Vitest et 8 parcours Playwright avec axe-core.

# Version 1.2.0 (23/12/2026)

- Campagne de Noël en trois nuits : La Veille (30 cadeaux, 12:00), Le Réveillon (36 cadeaux, 12:00) et Le Grand Départ (42 cadeaux, 11:00), avec déblocage séquentiel, étoiles et records.
- Trois difficultés (Apprenti, Lutin, Grand Faiseur) au menu, boutons de 44 px avec `aria-pressed` : caisse de départ, durée des commandes, fréquence des surchauffes et pénalité d'expiration ajustées.
- Sauvegarde locale versionnée `atelier-des-lutins-v1` : difficulté, sourdine, nuits terminées, records par difficulté et instantané sérialisable de la nuit en cours (générateur déterministe inclus) ; reprise exacte depuis le menu et sauvegarde automatique toutes les deux secondes et sur les actions.
- Écran de fin adapté : difficulté, étoiles, bouton Nuit suivante, Rejouer une nuit et Retour au menu.
- E2E de la campagne, de la difficulté et de la reprise après rechargement ; E2E des pannes avec bourrage d'emballeuse et surchauffe réparée aux clics.
- 22 tests Vitest et 7 parcours Playwright avec axe-core.

# Version 1.1.0 (23/12/2026)

- Mouvement réduit : attribut `data-reduced-motion` sur le conteneur, animations non essentielles des rennes, du traîneau, du feu et des guirlandes coupées ; le pincement et le glissement du décor restent disponibles.
- Test E2E mobile 390 x 844 étendu au pincement à deux doigts et au glissement du décor ; test E2E du mouvement réduit (5 parcours Playwright avec axe-core, 9 tests Vitest).

# Version 1.0.0 (23/12/2026)

- Première intégration à Hylst Games sous le nom L'Atelier des Lutins : base `/atelier-des-lutins/`, SEO complet, crédits visibles.
- Chaîne de production 3D : distributeurs, tapis, établis, cabines de peinture, emballeuses, trieurs et catapultes.
- Commandes d'enfants, surchauffes, bourrages, courant d'air glacial et Frénésie de Noël.
- Simulation déterministe testée par Vitest, 9 tests.
- Interface tactile adaptée : dock en grille, panneaux compacts, zoom par pincement et déplacement du décor au doigt.
- Boutons nommés, aide accessible, fermeture du contexte audio et mouvement réduit respecté.
- 4 tests E2E Playwright avec axe-core sur bureau, 390 x 844 et 320 x 568.
