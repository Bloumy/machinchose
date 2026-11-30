import { describe, expect, it } from "vitest";
import {
  DUPLICATE_REWARD,
  HERO_LEVEL_CAP,
  HERO_UPGRADE_COSTS,
  HERO_XP_CAP,
  PULL_COST,
  heroEffects,
  heroLevelProgress,
  migrateSaveData,
  newSave,
  pullHero,
  recordScore,
  upgradeHero,
} from "../src/game/gameLogic";

describe("gacha progression", () => {
  it("charges for a pull and adds a newly discovered hero", () => {
    const result = pullHero(newSave(), () => 0.99);

    expect(result.hero).toBe("pixel");
    expect(result.isNew).toBe(true);
    expect(result.save.stars).toBe(300 - PULL_COST);
    expect(result.save.owned).toContain("pixel");
    expect(result.save.misses).toBe(0);
  });

  it("compensates duplicates and guarantees an undiscovered hero after ten misses", () => {
    const save = { ...newSave(), misses: 9 };
    const result = pullHero(save, () => 0);

    expect(result.isNew).toBe(true);
    expect(result.hero).not.toBe("luna");
    expect(result.save.stars).toBe(300 - PULL_COST);
    expect(result.save.misses).toBe(0);
  });

  it("rewards duplicate heroes and tracks the best score", () => {
    const first = pullHero(newSave(), () => 0.21);
    const duplicate = pullHero(first.save, () => 0);

    expect(duplicate.isNew).toBe(false);
    expect(duplicate.save.stars).toBe(300 - PULL_COST * 2 + DUPLICATE_REWARD);
    const scored = recordScore(duplicate.save, "runner", 127);
    expect(scored.stars).toBe(duplicate.save.stars + 12);
    expect(scored.best.runner).toBe(127);
    expect(recordScore(scored, "runner", 20).best.runner).toBe(127);
  });

  it("rejects a pull when the player cannot afford it", () => {
    expect(() => pullHero({ ...newSave(), stars: PULL_COST - 1 }, () => 0)).toThrow(/Pas assez/);
  });

  it("rejects invalid random values rather than corrupting the draw", () => {
    expect(() => pullHero(newSave(), () => 1)).toThrow(RangeError);
  });

  it("migrates existing saves without losing currency, heroes, or records", () => {
    const oldSave = {
      stars: 187,
      owned: ["luna", "pip"],
      selected: "pip",
      misses: 2,
      best: { runner: 75, catcher: 20, memory: 10 },
    };

    const migrated = migrateSaveData(oldSave);
    expect(migrated?.stars).toBe(187);
    expect(migrated?.owned).toEqual(["luna", "pip"]);
    expect(migrated?.selected).toBe("pip");
    expect(migrated?.best.runner).toBe(75);
    expect(migrated?.best.adventure).toBe(0);
    expect(migrated?.heroProgress.pip).toEqual({ xp: 0, rank: 0 });
    expect(migrateSaveData({ ...oldSave, stars: -1 })).toBeUndefined();
  });

  it("preserves adventure records in newer saves", () => {
    const save = newSave();
    const scored = recordScore(save, "adventure", 245);

    expect(scored.best.adventure).toBe(245);
    expect(migrateSaveData({ ...scored, best: { ...scored.best } })?.best.adventure).toBe(245);
  });

  it("earns mastery XP for the selected hero and respects the level cap", () => {
    const save = newSave();
    save.heroProgress.luna.xp = 49;
    const leveled = recordScore(save, "runner", 25);

    expect(leveled.heroProgress.luna.xp).toBe(54);
    expect(heroLevelProgress(leveled.heroProgress.luna.xp)).toEqual({
      level: 2,
      xpIntoLevel: 4,
      xpToNextLevel: 75,
      maxed: false,
    });

    const cappedSave = newSave();
    cappedSave.heroProgress.luna.xp = HERO_XP_CAP;
    const capped = recordScore(cappedSave, "runner", 100);
    expect(capped.heroProgress.luna.xp).toBe(cappedSave.heroProgress.luna.xp);
    expect(heroLevelProgress(capped.heroProgress.luna.xp).level).toBe(HERO_LEVEL_CAP);
    expect(heroLevelProgress(capped.heroProgress.luna.xp).maxed).toBe(true);
    expect(recordScore(save, "runner", 0).heroProgress.luna.xp).toBe(49);
  });

  it("spends earned stars on bounded hero skill upgrades", () => {
    const fullyFunded = { ...newSave(), stars: 500 };
    const rankOne = upgradeHero(fullyFunded);
    const rankTwo = upgradeHero(rankOne);
    const rankThree = upgradeHero(rankTwo);

    expect(rankOne.stars).toBe(500 - HERO_UPGRADE_COSTS[0]);
    expect(rankThree.heroProgress.luna.rank).toBe(3);
    expect(rankThree.stars).toBe(60);
    expect(() => upgradeHero({ ...newSave(), stars: 79 })).toThrow(/Pas assez/);
    expect(() => upgradeHero(newSave(), "pip")).toThrow(/equipe/);
    expect(() => upgradeHero(rankThree)).toThrow(/maximum/);
  });

  it("gives each hero distinct, rank-scaled gameplay effects", () => {
    expect(heroEffects("pip", 0).runnerJumps).toBe(2);
    expect(heroEffects("pip", 2).runnerJumps).toBe(3);
    expect(heroEffects("moss", 1).catcherMagnetRadius).toBeGreaterThan(heroEffects("moss", 0).catcherMagnetRadius);
    expect(heroEffects("bulle", 2).catcherLives).toBe(6);
    expect(heroEffects("pixel", 3).memorySeconds).toBe(69);
    expect(heroEffects("luna", 2).scoreMultiplier).toBeCloseTo(1.2);
  });
});
