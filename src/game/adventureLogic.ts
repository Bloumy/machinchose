import type { HeroId } from "./gameLogic";

export type TerrainBiome = "meadow" | "dunes" | "crystal";
export type EnemyKind = "slime" | "moth" | "golem";
export type BattleAction = "attack" | "spell" | "potion";

export interface AdventureChunk {
  index: number;
  biome: TerrainBiome;
  encounter: boolean;
  enemyKind: EnemyKind;
  decorationSeed: number;
}

export interface AdventureEnemy {
  kind: EnemyKind;
  name: string;
  hp: number;
  maxHp: number;
  damage: number;
}

export interface AdventureState {
  seed: number;
  hero: HeroId;
  rank: number;
  depth: number;
  score: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  potions: number;
  enemy: AdventureEnemy | null;
  gameOver: boolean;
}

export interface BattleResult {
  state: AdventureState;
  heroDamage: number;
  enemyDamage: number;
  defeated: boolean;
}

const enemyNames: Record<EnemyKind, string> = {
  slime: "Gelatine lunaire",
  moth: "Papillon d'ombre",
  golem: "Golem des sables",
};

function hash(seed: number, index: number, salt: number): number {
  let value = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ salt) | 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}

export function adventureChunk(seed: number, index: number): AdventureChunk {
  const safeIndex = Math.max(0, Math.floor(index));
  const biomeRoll = hash(seed, Math.floor(safeIndex / 3), 0x2c1b3c6d) % 3;
  const encounterRoll = hash(seed, safeIndex, 0x6d2b79f5) % 100;
  const enemyRoll = hash(seed, safeIndex, 0x1b873593) % 3;
  return {
    index: safeIndex,
    biome: (["meadow", "dunes", "crystal"] as const)[biomeRoll],
    encounter: safeIndex > 0 && encounterRoll < 34,
    enemyKind: (["slime", "moth", "golem"] as const)[enemyRoll],
    decorationSeed: hash(seed, safeIndex, 0x85ebca6b),
  };
}

export function startAdventure(seed: number, hero: HeroId, rank: number): AdventureState {
  if (!Number.isFinite(seed)) throw new RangeError("La graine de l'aventure doit etre un nombre fini.");
  const safeRank = Math.max(0, Math.min(3, Math.floor(rank)));
  const maxHp = 100 + safeRank * 5;
  const maxMp = 8 + safeRank;
  return {
    seed: Math.floor(seed) >>> 0,
    hero,
    rank: safeRank,
    depth: 0,
    score: 0,
    hp: maxHp,
    maxHp,
    mp: maxMp,
    maxMp,
    potions: 3,
    enemy: null,
    gameOver: false,
  };
}

export function enterAdventureChunk(state: AdventureState, index: number): AdventureState {
  if (state.gameOver || state.enemy) return state;
  const chunk = adventureChunk(state.seed, index);
  const depth = Math.max(state.depth, chunk.index);
  if (!chunk.encounter) return { ...state, depth, score: state.score + 10 };
  const maxHp = 30 + depth * 5;
  const damage = 7 + Math.floor(depth / 2);
  return {
    ...state,
    depth,
    enemy: {
      kind: chunk.enemyKind,
      name: enemyNames[chunk.enemyKind],
      hp: maxHp,
      maxHp,
      damage,
    },
  };
}

function heroAttackBonus(hero: HeroId) {
  switch (hero) {
    case "pip": return 3;
    case "moss": return 2;
    case "bulle": return 1;
    case "pixel": return 2;
    case "luna": return 0;
  }
}

export function takeBattleTurn(state: AdventureState, action: BattleAction): BattleResult {
  const enemy = state.enemy;
  if (!enemy || state.gameOver) throw new Error("Aucun combat n'est en cours.");
  if (action === "spell" && state.mp < 3) throw new Error("Pas assez de magie.");
  if (action === "potion" && state.potions < 1) throw new Error("Il ne reste plus de potion.");

  let enemyHp = enemy.hp;
  let hp = state.hp;
  let mp = state.mp;
  let potions = state.potions;
  let enemyDamage = 0;

  if (action === "attack") {
    enemyDamage = 16 + state.rank * 3 + heroAttackBonus(state.hero);
    enemyHp = Math.max(0, enemyHp - enemyDamage);
  } else if (action === "spell") {
    enemyDamage = 27 + state.rank * 4 + (state.hero === "luna" ? 5 : 0);
    enemyHp = Math.max(0, enemyHp - enemyDamage);
    mp -= 3;
  } else {
    hp = Math.min(state.maxHp, hp + 38);
    potions -= 1;
  }

  if (enemyHp === 0) {
    return {
      state: {
        ...state,
        hp: Math.min(state.maxHp, hp + 10),
        mp: Math.min(state.maxMp, mp + 2),
        potions,
        enemy: null,
        score: state.score + 60 + state.depth * 15,
      },
      heroDamage: 0,
      enemyDamage,
      defeated: true,
    };
  }

  const heroDamage = Math.max(1, enemy.damage - Math.floor(state.rank / 2));
  hp = Math.max(0, hp - heroDamage);
  return {
    state: {
      ...state,
      hp,
      mp,
      potions,
      enemy: { ...enemy, hp: enemyHp },
      gameOver: hp === 0,
    },
    heroDamage,
    enemyDamage,
    defeated: false,
  };
}
