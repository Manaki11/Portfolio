# Portfolio

Portfolio de Marko Peric, monteur vidéo YouTube : https://manaki11.github.io/Portfolio/

React 19 + Vite + Tailwind CSS v4 + three.js, avec les composants [UI Stacks](https://uistacks.dev). Hébergé sur GitHub Pages.

Le site est une traversée spatiale en noir et blanc : chaque élément se forme à partir d'étoiles quand on arrive dessus, puis se dissipe.

## Développer

```bash
npm install
npm run dev      # http://localhost:5173/Portfolio/
npm run build    # génère dist/
npm run preview  # sert dist/ comme en production
```

## Où modifier quoi

- `src/data/videos.ts` : vidéos longues et Shorts
- `src/data/channels.json` : chaînes ; le nombre d'abonnés est mis à jour chaque jour par `.github/workflows/abonnes.yml`
- `src/data/site.ts` : liens Twitter (X) et Instagram
- `src/App.tsx` : textes et contenu des chapitres
- `src/space/timeline.ts` : place de chaque élément dans l'espace et moment où il se forme au scroll
- `src/space/engine.ts` : étoiles, lueur, vent de la souris et formation des éléments (WebGL)
- `src/components/Legal.tsx` : mentions légales
- `public/characters/` : personnages détourés (niveaux de gris, fond transparent)
- `public/` : avatars, favicon Apple, image de partage, `robots.txt`, `sitemap.xml` (copiés tels quels)

Ajouter un composant UI Stacks : `npx shadcn@latest add @uistacks/<nom>`.

## Déploiement

`.github/workflows/deploy.yml` construit et publie le site à chaque push sur `main` et après chaque mise à jour des abonnés.
Dans les réglages du dépôt, Pages > Source doit être réglé sur « GitHub Actions ».
