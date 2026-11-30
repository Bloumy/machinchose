export const PULL_COST = 100;
export const DUPLICATE_REWARD = 40;
export const PITY_LIMIT = 10;

export const HEROES = [
  { id: "luna", name: "Luna", title: "Gardienne des etoiles", color: "#b69bff", perk: "Un petit coup de pouce partout." },
  { id: "pip", name: "Pip", title: "Lapin supersonique", color: "#ff9f70", perk: "Dash : bonus de score en course." },
  { id: "moss", name: "Moss", title: "Champignon zen", color: "#8fe0aa", perk: "Aimante les etoiles plus loin." },
  { id: "bulle", name: "Bulle", title: "Sirene des nuages", color: "#78d8ee", perk: "Une vie supplementaire en esquive." },
  { id: "pixel", name: "Pixel", title: "Petit genie du puzzle", color: "#ffe27a", perk: "Bonus de score au memory." },
] as const;

export type HeroId = (typeof HEROES)[number]["id"];
export type ModeId = "runner" | "catcher" | "memory";

export interface SaveData {
  stars: number;
  owned: HeroId[];
  selected: HeroId;
  misses: number;
  best: Record<ModeId, number>;
}

export interface PullResult {
  save: SaveData;
  hero: HeroId;
  isNew: boolean;
}

export const newSave = (): SaveData => ({
  stars: 300,
  owned: ["luna"],
  selected: "luna",
  misses: 0,
  best: { runner: 0, catcher: 0, memory: 0 },
});

export function pullHero(save: SaveData, random: () => number = Math.random): PullResult {
  if (save.stars < PULL_COST) {
    throw new Error("Pas assez d'etoiles pour invoquer un heros.");
  }

  const available = HEROES.filter((hero) => !save.owned.includes(hero.id));
  const guaranteedNew = save.misses >= PITY_LIMIT - 1 && available.length > 0;
  const pool = guaranteedNew ? available : HEROES;
  const roll = random();
  if (!Number.isFinite(roll) || roll < 0 || roll >= 1) {
    throw new RangeError("Le tirage aleatoire doit etre compris entre 0 inclus et 1 exclu.");
  }
  const hero = pool[Math.floor(roll * pool.length)];
  const isNew = !save.owned.includes(hero.id);

  return {
    hero: hero.id,
    isNew,
    save: {
      ...save,
      stars: save.stars - PULL_COST + (isNew ? 0 : DUPLICATE_REWARD),
      owned: isNew ? [...save.owned, hero.id] : save.owned,
      misses: isNew ? 0 : save.misses + 1,
    },
  };
}

export function recordScore(save: SaveData, mode: ModeId, score: number): SaveData {
  const safeScore = Math.max(0, Math.floor(score));
  const reward = Math.floor(safeScore / 10);
  return {
    ...save,
    stars: save.stars + reward,
    best: { ...save.best, [mode]: Math.max(save.best[mode], safeScore) },
  };
}

export function heroById(id: HeroId) {
  return HEROES.find((hero) => hero.id === id) ?? HEROES[0];
}
