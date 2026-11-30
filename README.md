# Petite Comète

Une mini-arcade gacha gratuite : collectionne des héros et emmène-les dans trois jeux jouables dans ton navigateur.

## Jouer

**[Lancer Petite Comète sur GitHub Pages](https://bloumy.github.io/machinchose/)**

Les étoiles se gagnent en jouant; il n'y a ni achat réel ni compte requis. La progression est sauvegardée localement dans le navigateur.

Chaque push sur `main` relance les tests et publie le jeu. [Suivre les déploiements](https://github.com/Bloumy/machinchose/actions/workflows/deploy-pages.yml).

## Mini-jeux

- **Comète express** — saute les obstacles avec Espace ou un clic.
- **Pluie d'étoiles** — attrape les étoiles et évite les rochers avec les flèches, A/D, la souris ou l'écran tactile.
- **Mémoire cosmique** — retrouve les paires avant la fin du chrono.

## Développement

```sh
npm ci
npm run dev
```

Les tests de progression et de gacha s'exécutent avec `npm test`; `npm run build` valide les types et produit le site dans `dist/`.
Les commits sur `main` déclenchent les tests, le build et le déploiement GitHub Pages.
