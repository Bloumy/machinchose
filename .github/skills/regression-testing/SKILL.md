---
name: regression-testing
description: Protect Petite Comete's gameplay, gacha economy, persistence, and browser build from regressions.
---

# Regression testing

- Add focused Vitest cases for changed deterministic game rules, including relevant boundaries.
- Inject randomness into gacha logic; never write flaky tests that depend on `Math.random()`.
- Verify earned currency, pull costs, pity, duplicate compensation, and saved progress when those rules change.
- Run `npm test` and `npm run build` before considering a gameplay change complete.
- Keep Phaser rendering and timing out of unit tests; test those manually in a browser when available.
- Do not weaken or delete an existing assertion just to make a change pass.
