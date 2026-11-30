# Petite Comète

Une mini-arcade gratuite : collectionne cinq héros illustrés, fais grandir leurs talents et emmène-les dans trois jeux jouables dans ton navigateur.

## Jouer

**[Lancer Petite Comète sur GitHub Pages](https://bloumy.github.io/machinchose/)**

Les étoiles se gagnent en jouant; il n'y a ni achat réel ni compte requis. La progression est sauvegardée localement dans le navigateur.

Chaque push sur `main` relance les tests et publie le jeu. [Suivre les déploiements](https://github.com/Bloumy/machinchose/actions/workflows/deploy-pages.yml).

## Mini-jeux

- **Comète express** — enchaîne les sauts, esquive les comètes et attrape les étoiles avec Espace, ↑ ou une touche de l'écran.
- **Pluie d'étoiles** — attrape les étoiles en série, construis un combo et évite les rochers avec les flèches, A/D ou en glissant le doigt.
- **Mémoire cosmique** — retrouve les paires avant le chrono avec les flèches et Entrée/Espace, ou touche les cartes.

Les héros ont chacun un pouvoir propre, trois rangs de talent à débloquer avec les étoiles gagnées en jeu et une maîtrise qui progresse à chaque partie. Les sauvegardes existantes sont conservées et migrées automatiquement.
Les contrôles tactiles sont adaptés aux petits écrans. Les transitions respectent le réglage de réduction des animations de l'appareil. Les portraits et paysages sont des illustrations vectorielles originales embarquées localement; les icônes d'interface proviennent de [Bootstrap Icons](https://icons.getbootstrap.com/) (licence MIT). Voir [ASSET-LICENSES.md](./ASSET-LICENSES.md).

## Développement

```sh
npm ci
npm run dev
```

Les tests de progression et de gacha s'exécutent avec `npm test`; `npm run build` valide les types et produit le site dans `dist/`.
Les commits sur `main` déclenchent les tests, le build et le déploiement GitHub Pages.
