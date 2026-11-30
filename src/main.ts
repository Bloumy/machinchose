import Phaser from "phaser";
import { heroArts, modeIcons } from "./game/assets";
import { AdventureGame } from "./game/AdventureGame";
import { ArcadeScene } from "./game/ArcadeScene";
import {
  HEROES,
  HERO_LEVEL_CAP,
  HERO_UPGRADE_COSTS,
  PULL_COST,
  heroById,
  heroLevelProgress,
  migrateSaveData,
  newSave,
  nextHeroUpgradeBenefit,
  pullHero,
  recordScore,
  upgradeHero,
  type HeroId,
  type ModeId,
  type SaveData,
} from "./game/gameLogic";
import "./style.css";

const STORAGE_KEY = "petite-comete-save-v1";
const ui = document.querySelector<HTMLElement>("#app-ui")!;
const gameHost = document.querySelector<HTMLElement>("#game-host")!;
const modes: { id: ModeId; name: string; description: string; controls: string }[] = [
  { id: "runner", name: "Comete express", description: "Enchaine les sauts, esquive les cometes et cueille les etoiles.", controls: "Espace, ↑ ou touche l'ecran pour sauter" },
  { id: "catcher", name: "Pluie d'etoiles", description: "Attrape les etoiles en serie et esquive les cailloux.", controls: "Fleches / A-D, ou glisse ton doigt pour bouger" },
  { id: "memory", name: "Memoire cosmique", description: "Retrouve les paires avant la fin du chrono.", controls: "Fleches + Entree/Espace, ou touche les cartes" },
  { id: "adventure", name: "Les sentiers stellaires", description: "Explore un monde en 3D qui se renouvelle, rencontre des monstres et combats-les au tour par tour.", controls: "ZQSD / fleches ou boutons tactiles · 1 attaque, 2 sort, 3 potion" },
];

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return newSave();
    const parsed: unknown = JSON.parse(raw);
    const migrated = migrateSaveData(parsed);
    if (!migrated) {
      console.warn("La sauvegarde est invalide; une nouvelle partie est demarree.");
      return newSave();
    }
    return migrated;
  } catch (error) {
    console.warn("La sauvegarde n'a pas pu etre lue; une nouvelle partie est demarree.", error);
    return newSave();
  }
}

let save = loadSave();
let activeMode: ModeId | null = null;
let gameScene: ArcadeScene;
let adventureGame: AdventureGame | null = null;

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch (error) {
    console.error("La sauvegarde locale a echoue.", error);
    showToast("Sauvegarde impossible sur cet appareil.");
  }
}

function showToast(message: string) {
  const toast = document.querySelector<HTMLElement>("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("visible");
  window.setTimeout(() => toast.classList.remove("visible"), 2600);
}

function renderLobby() {
  activeMode = null;
  gameHost.hidden = true;
  const selected = heroById(save.selected);
  const progress = save.heroProgress[selected.id];
  const mastery = heroLevelProgress(progress.xp);
  const upgradeCost = HERO_UPGRADE_COSTS[progress.rank];
  const masteryPercent = mastery.maxed ? 100 : Math.round(mastery.xpIntoLevel / mastery.xpToNextLevel * 100);
  const nextBenefit = upgradeCost === undefined ? "Talent complet : toutes ses forces sont eveillees." : nextHeroUpgradeBenefit(selected.id, progress.rank + 1);
  ui.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#" aria-label="Petite Comete - accueil"><span class="brand-mark">✦</span><span>PETITE<br>COMETE</span></a>
      <div class="wallet"><span class="wallet-icon">✧</span><strong>${save.stars}</strong><span>etoiles</span></div>
    </header>
    <section class="hero-banner">
      <div class="hero-copy"><p class="eyebrow">MINI-ARCADE COSMIQUE</p><h1>Un petit jeu,<br><em>une grande aventure.</em></h1>
      <p class="intro">Rencontre cinq heros, fais grandir leurs talents et traverse trois paysages stellaires.</p>
      <a class="scroll-link" href="#arcade">↓ Explorer l'arcade</a></div>
      <div class="orbit-art" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="planet">✦</div><div class="moon">☾</div><span class="spark spark-a">✧</span><span class="spark spark-b">✦</span><span class="spark spark-c">✧</span></div>
      <div class="banner-note"><span>✦</span> Un univers a toi, sans achats reels</div>
    </section>
    <section class="section collection" id="collection">
      <div class="section-heading"><div><p class="eyebrow">TON PETIT COMPAGNON</p><h2>Equipe</h2></div><span class="pill">${save.owned.length} / ${HEROES.length} heros</span></div>
      <div class="featured-hero">
        <div class="hero-avatar" style="--hero-color:${selected.color}"><img class="hero-portrait" src="${heroArts[selected.id]}" alt="${selected.name}, ${selected.title}"><i></i><b>✦</b></div>
        <div class="hero-info"><span class="eyebrow">HERO SELECTIONNE</span><h3>${selected.name}</h3><p>${selected.title}</p><small>${selected.perk}</small>
          <div class="mastery-panel">
            <div class="mastery-heading"><strong>NIVEAU ${mastery.level} / ${HERO_LEVEL_CAP}</strong><span>RANG DU TALENT ${progress.rank} / ${HERO_UPGRADE_COSTS.length}</span></div>
            <div class="mastery-track" role="progressbar" aria-label="Experience de ${selected.name}" aria-valuenow="${mastery.xpIntoLevel}" aria-valuemin="0" aria-valuemax="${mastery.xpToNextLevel || 1}"><i style="width:${masteryPercent}%"></i></div>
            <div class="mastery-foot"><span>${mastery.maxed ? "Maitrise accomplie" : `${mastery.xpIntoLevel} / ${mastery.xpToNextLevel} XP`}</span><span>${upgradeCost === undefined ? "Talent au maximum" : `Prochaine amelioration : ${upgradeCost} ✧`}</span></div>
            <p class="next-talent">${nextBenefit}</p>
          </div>
        </div>
        <div class="hero-actions">
          <label class="select-label" for="hero-select">Changer de heros</label>
          <select id="hero-select" aria-label="Choisir un heros">${save.owned.map((id) => `<option value="${id}" ${id === save.selected ? "selected" : ""}>${heroById(id).name}</option>`).join("")}</select>
          <button class="upgrade-button" data-action="upgrade" ${upgradeCost === undefined || save.stars < upgradeCost ? "disabled" : ""}>
            <span>Ameliorer son talent</span><strong>${upgradeCost === undefined ? "RANG MAX" : `✧ ${upgradeCost}`}</strong>
          </button>
        </div>
      </div>
      <div class="summon-card"><div class="summon-copy"><span class="eyebrow">PORTAIL DES ETOILES</span><h3>Un nouvel ami ?</h3><p>Chaque invocation revele un heros. Les doublons rapportent 40 etoiles. 10 tirages sans nouveaute garantissent un heros inedit. Tes etoiles servent aussi a ameliorer le talent de ton heros actif.</p><span class="rate-note">5 heros a decouvrir · garantie tous les 10 echecs · aucun achat reel</span></div>
        <button class="summon-button" data-action="summon" ${save.stars < PULL_COST ? "disabled" : ""}><span class="summon-spark">✦</span><strong>Invoquer</strong><small>✧ ${PULL_COST} etoiles</small></button></div>
      <div id="roster" class="roster">${HEROES.map((hero) => {
        const owned = save.owned.includes(hero.id);
        const heroLevel = heroLevelProgress(save.heroProgress[hero.id].xp).level;
        return `<div class="roster-chip ${owned ? "unlocked" : "locked"}" style="--hero-color:${hero.color}"><span>${owned ? `<img src="${heroArts[hero.id]}" alt="">` : "?"}</span><small>${owned ? hero.name : "???"}${owned ? `<b>Niv. ${heroLevel}</b>` : ""}</small></div>`;
      }).join("")}</div>
    </section>
    <section class="section arcade" id="arcade">
      <div class="section-heading"><div><p class="eyebrow">QUATRE FACONS DE JOUER</p><h2>Choisis ton aventure</h2></div><span class="section-aside">Meilleurs scores sauvegardes</span></div>
      <div class="mode-grid">${modes.map((mode, index) => `<article class="mode-card mode-${mode.id}"><div class="mode-art art-${mode.id}" aria-hidden="true"><span class="mode-art-icon" style="--mode-icon:url('${modeIcons[mode.id]}')"></span><i class="art-spark art-spark-one">✦</i><i class="art-spark art-spark-two">✧</i><b class="art-planet"></b><span class="art-horizon"></span></div><div class="mode-body"><span class="mode-index">0${index + 1} / MINI-JEU</span><h3>${mode.name}</h3><p>${mode.description}</p><div class="mode-footer"><span>Record <strong>${save.best[mode.id]}</strong></span><button data-mode="${mode.id}" class="play-button">Jouer <span>↗</span></button></div></div></article>`).join("")}</div>
    </section>
    <footer><span>✦ Petite Comete</span><span>Une arcade miniature pour les grandes pauses.</span></footer>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>`;
  ui.classList.remove("screen-arrival");
  requestAnimationFrame(() => ui.classList.add("screen-arrival"));
}

function startMode(mode: ModeId) {
  const details = modes.find((item) => item.id === mode);
  if (!details) return;
  activeMode = mode;
  const isAdventure = mode === "adventure";
  ui.innerHTML = `<header class="topbar compact"><button class="back-button" data-action="back">← Retour a l'arcade</button><div class="wallet"><span class="wallet-icon">✧</span><strong id="current-stars">${save.stars}</strong><span>etoiles</span></div></header>
    <section class="game-screen"><div class="game-heading"><div><p class="eyebrow">${isAdventure ? "AVENTURE RPG EN 3D" : `MINI-JEU · ${heroById(save.selected).name.toUpperCase()}`}</p><h1>${details.name}</h1><p>${details.description}</p></div><span class="control-pill">${details.controls}</span></div><div class="canvas-frame">${isAdventure ? '<div class="adventure-host" id="adventure-host"></div>' : '<div class="canvas-top"><span><i></i> ARCADE EN COURS</span><span class="canvas-hero"><img src="' + heroArts[save.selected] + '" alt=""> ' + heroById(save.selected).name + '</span></div>'}</div><p class="game-tip">${isAdventure ? "Avance pour découvrir de nouveaux paysages. Les rencontres sont générées par la graine de cette aventure ; combats, sorts et potions fonctionnent au tour par tour." : "Chaque partie fait progresser ton heros. Les etoiles gagnees servent a ameliorer son talent ou invoquer de nouveaux compagnons."}</p></section><div id="toast" class="toast" role="status" aria-live="polite"></div>`;
  gameHost.hidden = isAdventure;
  if (isAdventure) {
    const host = document.querySelector<HTMLElement>("#adventure-host");
    if (!host) throw new Error("Impossible de préparer le monde de l'aventure.");
    adventureGame = new AdventureGame(host, save.selected, save.heroProgress[save.selected].rank, (score) => {
      recordGameScore("adventure", score);
    });
  } else {
    document.querySelector(".canvas-frame")?.append(gameHost);
    // Phaser booted while this host was hidden; Safari may not emit a resize when it becomes visible.
    game.scale.getParentBounds();
    game.scale.refresh();
    gameScene.begin(mode, save.selected, save.heroProgress[save.selected].rank);
  }
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

ui.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
  if (action === "back") {
    gameScene.leave();
    adventureGame?.destroy();
    adventureGame = null;
    renderLobby();
    document.querySelector("#arcade")?.scrollIntoView({ behavior: "smooth" });
  }
  if (action === "summon") {
    try {
      const result = pullHero(save);
      save = result.save;
      persist();
      renderLobby();
      showToast(result.isNew ? `✨ ${heroById(result.hero).name} rejoint ton equipe !` : `Doublon de ${heroById(result.hero).name} : +${40} etoiles`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Invocation impossible.");
    }
  }
  if (action === "upgrade") {
    try {
      save = upgradeHero(save);
      persist();
      renderLobby();
      showToast(`${heroById(save.selected).name} a ameliore son talent !`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Amelioration impossible.");
    }
  }
  const mode = target.closest<HTMLElement>("[data-mode]")?.dataset.mode as ModeId | undefined;
  if (mode) startMode(mode);
});

ui.addEventListener("change", (event) => {
  const target = event.target;
  if (target instanceof HTMLSelectElement && target.id === "hero-select") {
    save.selected = target.value as HeroId;
    persist();
    renderLobby();
  }
});

function recordGameScore(mode: ModeId, score: number) {
  const hero = save.selected;
  const oldLevel = heroLevelProgress(save.heroProgress[hero].xp).level;
  save = recordScore(save, mode, score);
  persist();
  const stars = document.querySelector("#current-stars");
  if (stars) stars.textContent = String(save.stars);
  const newLevel = heroLevelProgress(save.heroProgress[hero].xp).level;
  if (newLevel > oldLevel) showToast(`${heroById(hero).name} passe au niveau ${newLevel} !`);
}

gameScene = new ArcadeScene((score) => {
  if (!activeMode) return;
  recordGameScore(activeMode, score);
});

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: 800,
  height: 450,
  parent: gameHost,
  backgroundColor: "#111522",
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  render: { antialias: true, pixelArt: false },
  scene: [],
});
game.scene.add("Arcade", gameScene, true);
renderLobby();
