import heroBulle from "../assets/heroes/bulle.svg?url";
import heroLuna from "../assets/heroes/luna.svg?url";
import heroMoss from "../assets/heroes/moss.svg?url";
import heroPip from "../assets/heroes/pip.svg?url";
import heroPixel from "../assets/heroes/pixel.svg?url";
import backdropCatcher from "../assets/backgrounds/catcher.svg?url";
import backdropMemory from "../assets/backgrounds/memory.svg?url";
import backdropRunner from "../assets/backgrounds/runner.svg?url";

import iconBulle from "bootstrap-icons/icons/heart-fill.svg?url";
import iconCatcher from "bootstrap-icons/icons/star-fill.svg?url";
import iconCloud from "bootstrap-icons/icons/cloud-fill.svg?url";
import iconFlower from "bootstrap-icons/icons/flower1.svg?url";
import iconGem from "bootstrap-icons/icons/gem.svg?url";
import iconLuna from "bootstrap-icons/icons/moon-stars-fill.svg?url";
import iconMemory from "bootstrap-icons/icons/stars.svg?url";
import iconMusic from "bootstrap-icons/icons/music-note-beamed.svg?url";
import iconRunner from "bootstrap-icons/icons/rocket-takeoff-fill.svg?url";
import iconStar from "bootstrap-icons/icons/star-fill.svg?url";
import iconSun from "bootstrap-icons/icons/sun-fill.svg?url";

import type { HeroId, ModeId } from "./gameLogic";

export const heroArts: Record<HeroId, string> = {
  luna: heroLuna,
  pip: heroPip,
  moss: heroMoss,
  bulle: heroBulle,
  pixel: heroPixel,
};

export const backdrops: Record<ModeId, string> = {
  runner: backdropRunner,
  catcher: backdropCatcher,
  memory: backdropMemory,
  adventure: backdropRunner,
};

export const modeIcons: Record<ModeId, string> = {
  runner: iconRunner,
  catcher: iconCatcher,
  memory: iconMemory,
  adventure: iconSun,
};

export const gameIcons = {
  cloud: iconCloud,
  flower: iconFlower,
  gem: iconGem,
  heart: iconBulle,
  memoryCloud: iconCloud,
  memoryFlower: iconFlower,
  memoryGem: iconGem,
  memoryHeart: iconBulle,
  memoryMoon: iconLuna,
  memoryMusic: iconMusic,
  memoryStar: iconStar,
  memorySun: iconSun,
  memoryStars: iconMemory,
  rocket: iconRunner,
  star: iconStar,
};

export const memoryIconKeys = [
  "memoryMoon",
  "memoryStar",
  "memoryFlower",
  "memoryGem",
  "memorySun",
  "memoryMusic",
  "memoryHeart",
  "memoryCloud",
] as const;
