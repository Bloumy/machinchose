import Phaser from "phaser";
import { heroIcons, modeIcons } from "./game/assets";
import { ArcadeScene } from "./game/ArcadeScene";
import { HEROES, PULL_COST, heroById, newSave, pullHero, recordScore, type HeroId, type ModeId, type SaveData } from "./game/gameLogic";
import "./style.css";

const STORAGE_KEY = "petite-comete-save-v1";
const ui = document.querySelector<HTMLElement>("#app-ui")!;
const gameHost = document.querySelector<HTMLElement>("#game-host")!;
const modes: { id: ModeId; name: string; description: string; controls: string }[] = [
  { id: "runner", name: "Comete express", description: "Saute les obstacles dans cette course sans fin.", controls: "Espace ou touche l'ecran pour sauter" },
  { id: "catcher", name: "Pluie d'etoiles", description: "Attrape les etoiles et esquive les cailloux.", controls: "Fleches, A / D ou glisse ton doigt pour bouger" },
  { id: "memory", name: "Memoire cosmique", description: "Retrouve les paires avant la fin du chrono.", controls: "Touche deux cartes pour les retourner" },
];

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return newSave();
    const parsed: unknown = JSON.parse(raw);
    if (!isSaveData(parsed)) return newSave();
    return parsed;
  } catch (error) {
    console.warn("La sauvegarde n'a pas pu etre lue; une nouvelle partie est demarree.", error);
    return newSave();
  }
}

function isSaveData(value: unknown): value is SaveData {
  if (typeof value !== "object" || value === null) return false;
  const save = value as Partial<SaveData>;
  return Number.isFinite(save.stars) &&
    Array.isArray(save.owned) && save.owned.every((id) => HEROES.some((hero) => hero.id === id)) &&
    HEROES.some((hero) => hero.id === save.selected) &&
    Number.isInteger(save.misses) && save.misses! >= 0 &&
    typeof save.best === "object" && save.best !== null &&
    ["runner", "catcher", "memory"].every((mode) => Number.isFinite(save.best![mode as ModeId]));
}

let save = loadSave();
let activeMode: ModeId | null = null;
let gameScene: ArcadeScene;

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
  ui.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#" aria-label="Petite Comete - accueil"><span class="brand-mark">✦</span><span>PETITE<br>COMETE</span></a>
      <div class="wallet"><span class="wallet-icon">✧</span><strong>${save.stars}</strong><span>etoiles</span></div>
    </header>
    <section class="hero-banner">
      <div class="hero-copy"><p class="eyebrow">MINI-ARCADE COSMIQUE</p><h1>Un petit jeu,<br><em>une grande aventure.</em></h1>
      <p class="intro">Collectionne des heros, puis emmene-les dans trois mini-jeux tout doux.</p>
      <a class="scroll-link" href="#arcade">↓ Explorer l'arcade</a></div>
      <div class="orbit-art" aria-hidden="true"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="planet">✦</div><div class="moon">☾</div><span class="spark spark-a">✧</span><span class="spark spark-b">✦</span><span class="spark spark-c">✧</span></div>
      <div class="banner-note"><span>✦</span> Un univers a toi, sans achats reels</div>
    </section>
    <section class="section collection" id="collection">
      <div class="section-heading"><div><p class="eyebrow">TON PETIT COMPAGNON</p><h2>Equipe</h2></div><span class="pill">${save.owned.length} / ${HEROES.length} heros</span></div>
      <div class="featured-hero">
        <div class="hero-avatar" style="--hero-color:${selected.color};--hero-icon:url('${heroIcons[selected.id]}')"><span class="hero-avatar-art" aria-hidden="true"></span><i></i><b>✦</b></div>
        <div class="hero-info"><span class="eyebrow">HERO SELECTIONNE</span><h3>${selected.name}</h3><p>${selected.title}</p><small>${selected.perk}</small></div>
        <label class="select-label" for="hero-select">Changer de heros</label>
        <select id="hero-select" aria-label="Choisir un heros">${save.owned.map((id) => `<option value="${id}" ${id === save.selected ? "selected" : ""}>${heroById(id).name}</option>`).join("")}</select>
      </div>
      <div class="summon-card"><div class="summon-copy"><span class="eyebrow">PORTAIL DES ETOILES</span><h3>Un nouvel ami ?</h3><p>Chaque invocation revele un heros. Les doublons rapportent 40 etoiles. 10 tirages sans nouveaute garantissent un heros inedit.</p><span class="rate-note">5 heros a decouvrir · garantie tous les 10 echecs</span></div>
        <button class="summon-button" data-action="summon" ${save.stars < PULL_COST ? "disabled" : ""}><span class="summon-spark">✦</span><strong>Invoquer</strong><small>✧ ${PULL_COST} etoiles</small></button></div>
      <div id="roster" class="roster">${HEROES.map((hero) => `<div class="roster-chip ${save.owned.includes(hero.id) ? "unlocked" : ""}" style="--hero-color:${hero.color};--hero-icon:url('${heroIcons[hero.id]}')"><span>${save.owned.includes(hero.id) ? '<i class="roster-icon" aria-hidden="true"></i>' : "?"}</span><small>${save.owned.includes(hero.id) ? hero.name : "???"}</small></div>`).join("")}</div>
    </section>
    <section class="section arcade" id="arcade">
      <div class="section-heading"><div><p class="eyebrow">TROIS FACONS DE JOUER</p><h2>Choisis ton aventure</h2></div><span class="section-aside">Meilleurs scores sauvegardes</span></div>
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
  ui.innerHTML = `<header class="topbar compact"><button class="back-button" data-action="back">← Retour a l'arcade</button><div class="wallet"><span class="wallet-icon">✧</span><strong id="current-stars">${save.stars}</strong><span>etoiles</span></div></header>
    <section class="game-screen"><div class="game-heading"><div><p class="eyebrow">MINI-JEU · ${heroById(save.selected).name.toUpperCase()}</p><h1>${details.name}</h1><p>${details.description}</p></div><span class="control-pill">${details.controls}</span></div><div class="canvas-frame"><div class="canvas-top"><span><i></i> ARCADE EN COURS</span><span class="canvas-hero"><img src="${heroIcons[save.selected]}" alt=""> ${heroById(save.selected).name}</span></div></div><p class="game-tip">Termine une partie pour gagner des etoiles. Chaque tranche de 10 points rapporte 1 etoile.</p></section><div id="toast" class="toast" role="status" aria-live="polite"></div>`;
  gameHost.hidden = false;
  document.querySelector(".canvas-frame")?.append(gameHost);
  // Phaser booted while this host was hidden; Safari may not emit a resize when it becomes visible.
  game.scale.getParentBounds();
  game.scale.refresh();
  gameScene.begin(mode, save.selected);
}

ui.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const action = target.closest<HTMLElement>("[data-action]")?.dataset.action;
  if (action === "back") {
    gameScene.leave();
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

gameScene = new ArcadeScene((score) => {
  if (!activeMode) return;
  save = recordScore(save, activeMode, score);
  persist();
  const stars = document.querySelector("#current-stars");
  if (stars) stars.textContent = String(save.stars);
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
