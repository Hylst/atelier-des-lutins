# Structure de L'Atelier des Lutins

- `index.html` : page unique, métadonnées SEO, Open Graph et Twitter.
- `vite.config.ts` : base `/atelier-des-lutins/`, React, Tailwind, single-file et Terser.
- `src/App.tsx` : monte le moteur dans un repère `<main>` nommé et expose `window.__game` avec `?debug`.
- `src/game/engine.ts` : rendu Three.js isométrique, boucle à pas fixe, caméra, entrées clavier, souris et tactiles, pincement et déplacement.
- `src/game/sim.ts` : simulation déterministe, grille, machines, trieurs, commandes, livraisons et événements.
- `src/game/sim.test.ts` : tests Vitest de la simulation et des constantes.
- `src/game/constants.ts` : grille, coûts, réglages, directions et formatage de l'horloge.
- `src/game/assets.ts`, `environment.ts`, `views.ts`, `fx.ts` : modèles, décor, vues et particules procéduraux.
- `src/game/audio.ts` : synthèse Web Audio et libération du contexte.
- `src/components/Hud.tsx`, `icons.tsx` : interface, dock, commandes, panneaux, aide et crédits.
- `src/index.css` : styles, panneaux et adaptation mobile.
- `e2e/atelier-des-lutins.spec.ts` : tests Playwright, axe-core et mobile.
- `.github/workflows/ci.yml` : typecheck, Vitest, build et Playwright.
