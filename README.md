# Portfolio

Portfolio de Marko Peric, monteur vidéo YouTube : https://manaki11.github.io/Portfolio/

React 19 + Vite + Tailwind CSS v4, avec les composants [UI Stacks](https://uistacks.dev). Hébergé sur GitHub Pages.

## Développer

```bash
npm install
npm run dev      # http://localhost:5173/Portfolio/
npm run build    # génère dist/
npm run preview  # sert dist/ comme en production
```

## Où modifier quoi

- `src/data/videos.ts` : vidéos longues, Shorts et vidéo du premier écran
- `src/data/channels.json` : chaînes ; le nombre d'abonnés est mis à jour chaque jour par `.github/workflows/abonnes.yml`
- `src/components/` : sections du site ; `src/components/ui/` : composants UI Stacks
- `src/components/Footer.tsx` : mentions légales
- `public/` : images, avatars, favicon Apple, `robots.txt`, `sitemap.xml` (copiés tels quels)

Ajouter un composant UI Stacks : `npx shadcn@latest add @uistacks/<nom>`.

## Déploiement

`.github/workflows/deploy.yml` construit et publie le site à chaque push sur `main` et après chaque mise à jour des abonnés.
Dans les réglages du dépôt, Pages > Source doit être réglé sur « GitHub Actions ».
