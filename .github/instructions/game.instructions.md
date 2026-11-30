---
applyTo: "src/**/*.ts,tests/**/*.ts"
---

- Keep currency and collection rules in `src/game/gameLogic.ts` so they can be unit tested without Phaser.
- Keep mini-game input, timers, and drawing in Phaser; avoid putting progression rules in scenes.
- Any gameplay or economy change must add or update focused tests in `tests/`.
- Validate gameplay changes with `npm test` and `npm run build`; preserve save compatibility and browser playability.
- Do not add paid currency, real-money purchases, external account requirements, or randomized tests.
