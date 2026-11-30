import { describe, expect, it } from "vitest";
import { DUPLICATE_REWARD, PULL_COST, newSave, pullHero, recordScore } from "../src/game/gameLogic";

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
});
