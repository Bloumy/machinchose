---
name: arcade-game-development
description: Build and maintain Petite Comete's browser arcade, Phaser mini-games, and gacha collection.
---

# Arcade game development

- Keep all game modes playable with keyboard and touch; ensure touch targets remain comfortable on phones.
- Reuse the shared Phaser scene and its existing resize-friendly 800x450 playfield.
- Keep game rules and progression deterministic and testable outside Phaser.
- Game rewards and pulls must remain local, free, and use earned in-game stars only.
- Explain controls in the game selection screen and retain a way back to the arcade.
- Bundle visual assets locally from permissively licensed libraries and include their attribution/license.
- Do not require runtime asset hosts, external accounts, or network access to play.
- Honor reduced-motion preferences when adding screen or game transitions.
- Run `npm test` and `npm run build` after changing gameplay, state, or UI integration.
