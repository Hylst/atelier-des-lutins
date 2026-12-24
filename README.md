# L'Atelier des Lutins

**La logistique de Noël : montez une chaîne de jouets, peignez, emballez et catapultez les cadeaux dans la hotte avant l'aube.**

Joue sur : [games.hylst.fr/atelier-des-lutins/](https://games.hylst.fr/atelier-des-lutins/)

Il fait nuit au Pôle Nord. L'atelier tourne déjà avec un distributeur de bois, un établi et une catapulte, mais il manque la peinture et l'emballage. Construisez tapis, machines et trieurs pour honorer les lettres des enfants avant que le jour ne se lève.

## Comment jouer

- Choisissez une difficulté (Apprenti, Lutin ou Grand Faiseur) puis une nuit de la campagne : La Veille (30 cadeaux en 12:00), Le Réveillon (36 cadeaux en 12:00) ou Le Grand Départ (42 cadeaux en 11:00). Chaque nuit terminée débloque la suivante.
- Choisissez un bâtiment dans le dock (touches 1 à 8 ou boutons tactiles), puis cliquez ou touchez une case de l'atelier.
- La difficulté ajuste la caisse de départ, la durée des commandes, la fréquence des surchauffes et la pénalité d'expiration.
- Le bouton Réglages (menu ou aide en jeu) règle les volumes Musique et Effets séparément et la qualité graphique Auto, Basse ou Haute ; tout est conservé dans `atelier-des-lutins-v1`.
- Le tapis roulant se trace au clic-glisser ou au glissement du doigt. La touche R ou le bouton Orient. pivote de 90 degrés.
- Le distributeur produit de la matière brute (bois, tissu ou électronique). L'établi la transforme en jouet, la cabine la peint, l'emballeuse la met en boîte et la catapulte l'envoie dans la hotte si elle vise l'est.
- Un trieur répartit les objets en alternance ou selon un filtre (couleur, matière, jouet, emballage).
- Les machines surchauffent après un certain nombre d'opérations : cliquez trois fois ou utilisez le bouton Réparer.
- Trois commandes réussies d'affilée déclenchent la Frénésie de Noël : lutins plus rapides et or majoré.
- La nuit en cours est sauvegardée automatiquement : au rechargement, « Reprendre la nuit » restaure l'or, le temps, les constructions et les commandes. La sauvegarde versionnée `atelier-des-lutins-v1` conserve aussi la difficulté, la sourdine, les nuits terminées et les records par difficulté.
- Sur mobile, touchez pour construire, glissez pour tracer un tapis, pincez pour zoomer et glissez le décor pour déplacer la caméra.

## Contrôles

| Action | Clavier et souris | Tactile |
| --- | --- | --- |
| Campagne et difficulté | Menu au clic | Boutons du menu |
| Reprendre une nuit sauvegardée | Menu : Reprendre la nuit | Bouton du menu |
| Choisir un bâtiment | 1 à 8 ou dock | Boutons du dock |
| Placer ou tracer | Clic, clic-glisser | Toucher, glisser |
| Pivoter | R ou clic droit | Bouton Orient. |
| Démolir | X, Suppr ou bouton 8 | Bouton Démolir |
| Pause | Espace ou bouton Pause | Bouton Pause |
| Vitesse | Boutons 1x, 2x, 3x | Boutons 1x, 2x, 3x |
| Zoom et caméra | Molette, clic molette, flèches | Pincer, glisser le décor |
| Aide et son | Boutons dédiés | Boutons dédiés |

## Structure

```
atelier-des-lutins-game-development/
├── index.html               # Page unique et SEO complet
├── package.json
├── vite.config.ts           # base /atelier-des-lutins/, single-file et Terser
├── playwright.config.ts
├── vitest.config.mts
├── public/
│   ├── favicon.png
│   ├── apple-touch-icon.png
│   ├── icon.webp
│   └── og-image.png
├── src/
│   ├── App.tsx
│   ├── main.tsx
│   ├── index.css
│   ├── components/
│   │   ├── Hud.tsx
│   │   └── icons.tsx
│   └── game/
│       ├── engine.ts        # rendu Three.js, caméra, entrées clavier, souris et tactiles
│       ├── sim.ts           # simulation déterministe, machines, trieurs, commandes, instantané
│       ├── sim.test.ts      # tests Vitest
│       ├── storage.ts       # sauvegarde versionnée, campagne, records, reprise
│       ├── storage.test.ts  # tests Vitest de la sauvegarde
│       ├── constants.ts
│       ├── assets.ts
│       ├── environment.ts
│       ├── views.ts
│       ├── fx.ts
│       └── audio.ts
├── e2e/                     # tests Playwright, axe-core et mobile
└── .github/workflows/ci.yml
```

## PWA et hors ligne

- `public/manifest.webmanifest` : nom, icones 192, 512 et maskable, mode autonome.
- `scripts/build-sw.mjs` : genere `dist/sw.js` apres le build avec un cache versionne par hash du contenu.
- Le service worker precache le jeu complet ; apres une premiere visite en ligne, le jeu se relance hors ligne.
- `src/pwa.ts` enregistre le service worker en production, sans bloquer le demarrage.

## Développement

```bash
npm ci
npm run dev        # serveur Vite local
npm run typecheck
npm test           # Vitest
npm run build      # build single-file dans dist/
npx playwright test  # nécessite Chromium (npx playwright install chromium)
```
