export const PULL_COST = 100;
export const DUPLICATE_REWARD = 40;
export const PITY_LIMIT = 10;
export const HERO_LEVEL_CAP = 10;
export const HERO_UPGRADE_COSTS = [80, 140, 220] as const;

export const HEROES = [
  { id: "luna", name: "Luna", title: "Gardienne des etoiles", color: "#b69bff", perk: "Amplifie les recompenses de chaque aventure." },
  { id: "pip", name: "Pip", title: "Lapin supersonique", color: "#ff9f70", perk: "Double saut et points bonus en course." },
  { id: "moss", name: "Moss", title: "Champignon zen", color: "#8fe0aa", perk: "Aimante les etoiles et prolonge les combos." },
  { id: "bulle", name: "Bulle", title: "Sirene des nuages", color: "#78d8ee", perk: "Une vie bonus en Pluie d'etoiles." },
  { id: "pixel", name: "Pixel", title: "Petit genie du puzzle", color: "#ffe27a", perk: "Gagne du temps et des points au memory." },
] as const;

export type HeroId = (typeof HEROES)[number]["id"];
export type ModeId = "runner" | "catcher" | "memory" | "adventure";

export interface HeroProgress {
  xp: number;
  rank: number;
}

export type HeroProgressMap = Record<HeroId, HeroProgress>;

export interface SaveData {
  stars: number;
  owned: HeroId[];
  selected: HeroId;
  misses: number;
  best: Record<ModeId, number>;
  heroProgress: HeroProgressMap;
}

export interface HeroEffects {
  scoreMultiplier: number;
  runnerJumps: number;
  runnerObstacleScore: number;
  runnerStarScore: number;
  catcherLives: number;
  catcherMagnetRadius: number;
  catcherComboWindowMs: number;
  memorySeconds: number;
  memoryMatchScore: number;
}

export interface HeroLevelProgress {
  level: number;
  xpIntoLevel: number;
  xpToNextLevel: number;
  maxed: boolean;
}

export interface PullResult {
  save: SaveData;
  hero: HeroId;
  isNew: boolean;
}

const emptyHeroProgress = (): HeroProgressMap => ({
  luna: { xp: 0, rank: 0 },
  pip: { xp: 0, rank: 0 },
  moss: { xp: 0, rank: 0 },
  bulle: { xp: 0, rank: 0 },
  pixel: { xp: 0, rank: 0 },
});

export const newSave = (): SaveData => ({
  stars: 300,
  owned: ["luna"],
  selected: "luna",
  misses: 0,
  best: { runner: 0, catcher: 0, memory: 0, adventure: 0 },
  heroProgress: emptyHeroProgress(),
});

function isHeroId(value: unknown): value is HeroId {
  return HEROES.some((hero) => hero.id === value);
}

export function migrateSaveData(value: unknown): SaveData | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const data = value as Record<string, unknown>;
  if (!Number.isFinite(data.stars) || (data.stars as number) < 0) return undefined;
  if (!Array.isArray(data.owned) || !data.owned.every(isHeroId)) return undefined;
  if (!Number.isInteger(data.misses) || (data.misses as number) < 0) return undefined;
  if (typeof data.best !== "object" || data.best === null) return undefined;

  const bestData = data.best as Record<string, unknown>;
  if (!["runner", "catcher", "memory"].every((mode) => Number.isFinite(bestData[mode]))) {
    return undefined;
  }
  if (bestData.adventure !== undefined && !Number.isFinite(bestData.adventure)) return undefined;

  const owned = [...new Set(data.owned.filter(isHeroId))];
  if (owned.length === 0) return undefined;
  const selected = isHeroId(data.selected) && owned.includes(data.selected) ? data.selected : owned[0];
  const heroProgress = emptyHeroProgress();
  if (typeof data.heroProgress === "object" && data.heroProgress !== null) {
    const savedProgress = data.heroProgress as Record<string, unknown>;
    for (const hero of HEROES) {
      const progress = savedProgress[hero.id];
      if (typeof progress !== "object" || progress === null) continue;
      const candidate = progress as Record<string, unknown>;
      if (
        Number.isFinite(candidate.xp) && (candidate.xp as number) >= 0 &&
        Number.isInteger(candidate.rank) && (candidate.rank as number) >= 0 &&
        (candidate.rank as number) <= HERO_UPGRADE_COSTS.length
      ) {
        heroProgress[hero.id] = {
          xp: Math.min(candidate.xp as number, HERO_XP_CAP),
          rank: candidate.rank as number,
        };
      }
    }
  }

  const best: Record<ModeId, number> = { runner: 0, catcher: 0, memory: 0, adventure: 0 };
  for (const mode of ["runner", "catcher", "memory", "adventure"] as const) {
    if (bestData[mode] === undefined) continue;
    best[mode] = Math.max(0, Math.floor(bestData[mode] as number));
  }

  return {
    stars: Math.floor(data.stars as number),
    owned,
    selected,
    misses: data.misses as number,
    best,
    heroProgress,
  };
}

function xpToNextLevel(level: number) {
  return 50 + (level - 1) * 25;
}

function totalXpForLevel(level: number) {
  let total = 0;
  for (let current = 1; current < level; current += 1) total += xpToNextLevel(current);
  return total;
}

export const HERO_XP_CAP = totalXpForLevel(HERO_LEVEL_CAP);

export function heroLevelProgress(xp: number): HeroLevelProgress {
  let remaining = Math.max(0, Math.floor(xp));
  let level = 1;
  while (level < HERO_LEVEL_CAP) {
    const needed = xpToNextLevel(level);
    if (remaining < needed) {
      return { level, xpIntoLevel: remaining, xpToNextLevel: needed, maxed: false };
    }
    remaining -= needed;
    level += 1;
  }
  return { level, xpIntoLevel: 0, xpToNextLevel: 0, maxed: true };
}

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
  const hero = save.selected;
  const progress = save.heroProgress[hero];
  const xpGain = safeScore > 0 ? Math.max(5, Math.floor(safeScore / 5)) : 0;
  return {
    ...save,
    stars: save.stars + reward,
    best: { ...save.best, [mode]: Math.max(save.best[mode], safeScore) },
    heroProgress: {
      ...save.heroProgress,
      [hero]: {
        ...progress,
        xp: Math.min(progress.xp + xpGain, HERO_XP_CAP),
      },
    },
  };
}

export function upgradeHero(save: SaveData, heroId: HeroId = save.selected): SaveData {
  if (!save.owned.includes(heroId)) {
    throw new Error("Ce heros ne fait pas encore partie de ton equipe.");
  }
  const progress = save.heroProgress[heroId];
  const cost = HERO_UPGRADE_COSTS[progress.rank];
  if (cost === undefined) {
    throw new Error("Ce heros a atteint le rang maximum.");
  }
  if (save.stars < cost) {
    throw new Error("Pas assez d'etoiles pour ameliorer ce heros.");
  }
  return {
    ...save,
    stars: save.stars - cost,
    heroProgress: {
      ...save.heroProgress,
      [heroId]: { ...progress, rank: progress.rank + 1 },
    },
  };
}

export function heroEffects(heroId: HeroId, rank: number): HeroEffects {
  const safeRank = Math.max(0, Math.min(HERO_UPGRADE_COSTS.length, Math.floor(rank)));
  const effects: HeroEffects = {
    scoreMultiplier: 1,
    runnerJumps: 1,
    runnerObstacleScore: 10,
    runnerStarScore: 5,
    catcherLives: 3,
    catcherMagnetRadius: 36,
    catcherComboWindowMs: 1400,
    memorySeconds: 45,
    memoryMatchScore: 20,
  };

  switch (heroId) {
    case "luna":
      effects.scoreMultiplier = 1.1 + safeRank * 0.05;
      break;
    case "pip":
      effects.runnerJumps = 2 + (safeRank >= 2 ? 1 : 0);
      effects.runnerObstacleScore = 15 + safeRank * 5;
      effects.runnerStarScore = 8 + safeRank * 2;
      break;
    case "moss":
      effects.catcherMagnetRadius = 53 + safeRank * 15;
      effects.catcherComboWindowMs = 1800 + safeRank * 250;
      break;
    case "bulle":
      effects.catcherLives = 4 + safeRank;
      break;
    case "pixel":
      effects.memorySeconds = 45 + safeRank * 8;
      effects.memoryMatchScore = 30 + safeRank * 6;
      break;
  }
  return effects;
}

export function nextHeroUpgradeBenefit(heroId: HeroId, nextRank: number): string {
  switch (heroId) {
    case "luna":
      return "Bonus de score +5% dans tous les jeux.";
    case "pip":
      return nextRank === 2 ? "Debloque un troisieme saut en plein vol." : "Les obstacles rapportent 5 points de plus.";
    case "moss":
      return "Aimant +15 px et combo plus facile a garder.";
    case "bulle":
      return "Pluie d'etoiles : +1 vie au depart.";
    case "pixel":
      return "Memory : +8 secondes et +6 points par paire.";
  }
}

export function heroById(id: HeroId) {
  return HEROES.find((hero) => hero.id === id) ?? HEROES[0];
}
