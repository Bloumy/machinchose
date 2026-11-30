import iconBulle from "bootstrap-icons/icons/heart-fill.svg?url";
import iconCatcher from "bootstrap-icons/icons/star-fill.svg?url";
import iconCloud from "bootstrap-icons/icons/cloud-fill.svg?url";
import iconFlower from "bootstrap-icons/icons/flower1.svg?url";
import iconGem from "bootstrap-icons/icons/gem.svg?url";
import iconLuna from "bootstrap-icons/icons/moon-stars-fill.svg?url";
import iconMemory from "bootstrap-icons/icons/stars.svg?url";
import iconMusic from "bootstrap-icons/icons/music-note-beamed.svg?url";
import iconPip from "bootstrap-icons/icons/rocket-takeoff-fill.svg?url";
import iconPixel from "bootstrap-icons/icons/stars.svg?url";
import iconRunner from "bootstrap-icons/icons/rocket-takeoff-fill.svg?url";
import iconStar from "bootstrap-icons/icons/star-fill.svg?url";
import iconSun from "bootstrap-icons/icons/sun-fill.svg?url";
import iconMoss from "bootstrap-icons/icons/flower1.svg?url";

import type { HeroId, ModeId } from "./gameLogic";

export const heroIcons: Record<HeroId, string> = {
  luna: iconLuna,
  pip: iconPip,
  moss: iconMoss,
  bulle: iconBulle,
  pixel: iconPixel,
};

export const modeIcons: Record<ModeId, string> = {
  runner: iconRunner,
  catcher: iconCatcher,
  memory: iconMemory,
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
