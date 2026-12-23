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
