---
applyTo: "src/**/*.ts,tests/**/*.ts"
---

- Keep currency and collection rules in `src/game/gameLogic.ts` so they can be unit tested without Phaser.
- Keep hero XP, levels, talent ranks, and gameplay effects deterministic in `gameLogic.ts`; migrate older local saves rather than discarding collection progress.
- Keep mini-game input, timers, and drawing in Phaser; avoid putting progression rules in scenes.
- Any gameplay or economy change must add or update focused tests in `tests/`.
- Validate gameplay changes with `npm test` and `npm run build`; preserve save compatibility and browser playability.
- Do not add paid currency, real-money purchases, external account requirements, or randomized tests.
- Keep games usable with touch on narrow screens, and respect reduced-motion preferences.
- Bundle permissively licensed art locally and retain its attribution; gameplay must not depend on third-party asset servers.
