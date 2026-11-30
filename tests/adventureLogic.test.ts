import { describe, expect, it } from "vitest";
import {
  adventureChunk,
  enterAdventureChunk,
  startAdventure,
  takeBattleTurn,
} from "../src/game/adventureLogic";

describe("procedural RPG adventure", () => {
  it("generates the same terrain and encounters from the same seed", () => {
    const firstRun = Array.from({ length: 20 }, (_, index) => adventureChunk(314159, index));
    const secondRun = Array.from({ length: 20 }, (_, index) => adventureChunk(314159, index));

    expect(firstRun).toEqual(secondRun);
    expect(new Set(firstRun.map((chunk) => chunk.biome)).size).toBeGreaterThan(1);
  });

  it("starts a ranked hero with bounded health, magic, and potions", () => {
    expect(startAdventure(12, "luna", 99)).toMatchObject({
      rank: 3,
      hp: 115,
      maxHp: 115,
      mp: 11,
      maxMp: 11,
      potions: 3,
      depth: 0,
    });
  });

  it("resolves a turn-based encounter and rewards a defeated monster", () => {
    const seed = 42;
    const encounterIndex = Array.from({ length: 40 }, (_, index) => index)
      .find((index) => adventureChunk(seed, index).encounter);
    expect(encounterIndex).toBeDefined();
    const encounter = enterAdventureChunk(startAdventure(seed, "luna", 0), encounterIndex!);
    expect(encounter.enemy).not.toBeNull();

    const defeated = takeBattleTurn({ ...encounter, enemy: { ...encounter.enemy!, hp: 1 } }, "attack");

    expect(defeated.defeated).toBe(true);
    expect(defeated.state.enemy).toBeNull();
    expect(defeated.state.score).toBeGreaterThan(encounter.score);
    expect(defeated.state.hp).toBe(encounter.maxHp);
  });

  it("uses a potion before the enemy counterattacks and ends when health reaches zero", () => {
    const seed = 42;
    const encounterIndex = Array.from({ length: 40 }, (_, index) => index)
      .find((index) => adventureChunk(seed, index).encounter)!;
    const encounter = enterAdventureChunk(startAdventure(seed, "moss", 0), encounterIndex);
    const injured = { ...encounter, hp: 30, potions: 1 };
    const potionTurn = takeBattleTurn(injured, "potion");

    expect(potionTurn.state.hp).toBe(68 - potionTurn.heroDamage);
    expect(potionTurn.state.potions).toBe(0);
    expect(potionTurn.heroDamage).toBe(encounter.enemy!.damage);

    const fatalTurn = takeBattleTurn({ ...encounter, hp: 1 }, "attack");
    expect(fatalTurn.state.hp).toBe(0);
    expect(fatalTurn.state.gameOver).toBe(true);
  });

  it("rejects unavailable magic and potions", () => {
    const seed = 42;
    const encounterIndex = Array.from({ length: 40 }, (_, index) => index)
      .find((index) => adventureChunk(seed, index).encounter)!;
    const encounter = enterAdventureChunk(startAdventure(seed, "pip", 0), encounterIndex);

    expect(() => takeBattleTurn({ ...encounter, mp: 0 }, "spell")).toThrow(/magie/);
    expect(() => takeBattleTurn({ ...encounter, potions: 0 }, "potion")).toThrow(/potion/);
  });
});
