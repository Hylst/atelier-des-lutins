## Correctif tactile 1.4.1 (24/12/2026)

- [x] Boutons `.st-speed`, `.st-x`, `.st-seg` du HUD portés à 44 px minimum.
- [x] `main { touch-action: pan-x pan-y }` : le zoom de page ne part plus d'un pincement sur les zones d'interface.
- [x] Test E2E mobile des cibles du HUD et de `visualViewport.scale` stable.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

## PWA et confort mobile 1.4.0 (24/12/2026)

- [x] Manifeste PWA, icones 192/512/maskable et metadonnees iOS/Android.
- [x] Service worker genere au build, precache du jeu, cache versionne et purge des anciens caches.
- [x] Test Playwright du rechargement hors ligne et matrice mobile, paysage et bureau.
- [x] Zones sures et unites dynamiques sur dock, bouton Orienter, barre d'ordres et HUD, liberation sur `pointercancel`.
- [ ] Validation sur smartphone Android reel (installation PWA, mode avion, rotation, tactile).

# Suivi de L'Atelier des Lutins

## Fait le 23/12/2026

- Intake de l'archive `sleigh-tycoon--la-logistique-de-latelier.zip`, déplacée dans `_archives/zip/done/`.
- Renommage complet sous L'Atelier des Lutins, base `/atelier-des-lutins/`, SEO, crédits et boutons nommés.
- Adaptation tactile : dock en grille, panneaux compacts, pincement, déplacement du décor et placement au doigt.
- 9 tests Vitest et 4 tests E2E Playwright avec axe-core.
- Version 1.2.0 : campagne de trois nuits, difficultés Apprenti, Lutin et Grand Faiseur, sauvegarde versionnée `atelier-des-lutins-v1` avec reprise exacte de la nuit en cours, pannes couvertes en E2E (bourrage et surchauffe réparée aux clics), 22 tests Vitest et 7 E2E Playwright.
- Version 1.3.0 : volumes Musique et Effets séparés persistés, mélodie d'hiver et grelots sur le bus Musique, qualité graphique Auto/Basse/Haute persistée, panneau Réglages nommé au menu et depuis l'aide, 28 tests Vitest et 8 E2E Playwright.

## Reste éventuel

- Vérification sur appareil tactile réel, hors navigateur simulé.
