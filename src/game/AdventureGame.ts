import * as THREE from "three";
import type { HeroId } from "./gameLogic";
import {
  adventureChunk,
  enterAdventureChunk,
  startAdventure,
  takeBattleTurn,
  type AdventureChunk,
  type AdventureState,
  type BattleAction,
  type EnemyKind,
  type TerrainBiome,
} from "./adventureLogic";

const CHUNK_LENGTH = 32;
const HERO_COLORS: Record<HeroId, number> = {
  luna: 0xb69bff,
  pip: 0xff9f70,
  moss: 0x8fe0aa,
  bulle: 0x78d8ee,
  pixel: 0xffe27a,
};
const BIOME_COLORS: Record<TerrainBiome, { ground: number; accent: number }> = {
  meadow: { ground: 0x294a3e, accent: 0x82c99a },
  dunes: { ground: 0x73583c, accent: 0xe7bd7a },
  crystal: { ground: 0x343a69, accent: 0xa2c8ff },
};

function randomFor(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMaterial(color: number, roughness = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });
}

export class AdventureGame {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(54, 1, 0.1, 180);
  private readonly host: HTMLElement;
  private readonly hero: THREE.Group;
  private state: AdventureState;
  private readonly chunks = new Map<number, THREE.Group>();
  private readonly heldDirections = new Set<string>();
  private readonly clock = new THREE.Clock();
  private readonly resizeObserver: ResizeObserver;
  private readonly onFinish: (score: number) => void;
  private readonly reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private currentChunk = 0;
  private monster: THREE.Group | null = null;
  private disposed = false;
  private finished = false;

  constructor(host: HTMLElement, heroId: HeroId, rank: number, onFinish: (score: number) => void) {
    this.host = host;
    this.onFinish = onFinish;
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    this.state = startAdventure(seed, heroId, rank);
    this.host.innerHTML = `
      <div class="adventure-hud">
        <div><strong id="adventure-depth">ETAPE 0</strong><span id="adventure-biome">Prairie lumineuse</span></div>
        <div class="adventure-vitals"><span id="adventure-hp-label"></span><span class="adventure-bar"><i id="adventure-hp"></i></span><span id="adventure-mp-label"></span></div>
      </div>
      <div class="adventure-notice" id="adventure-notice" aria-live="polite"></div>
      <div class="adventure-controls" aria-label="Commandes de déplacement">
        <button type="button" data-direction="forward" aria-label="Avancer">▲</button>
        <button type="button" data-direction="left" aria-label="Aller à gauche">◀</button>
        <button type="button" data-direction="back" aria-label="Reculer">▼</button>
        <button type="button" data-direction="right" aria-label="Aller à droite">▶</button>
      </div>
      <div class="adventure-battle" id="adventure-battle" hidden>
        <div class="adventure-enemy-status" id="adventure-enemy-status"></div>
        <div class="adventure-battle-actions">
          <button type="button" data-battle="attack">Attaquer <small>1</small></button>
          <button type="button" data-battle="spell">Sort <small>2 · 3 PM</small></button>
          <button type="button" data-battle="potion">Potion <small>3 · <span id="adventure-potions">3</span></small></button>
        </div>
      </div>
      <div class="adventure-result" id="adventure-result" hidden>
        <strong>L'aventure s'arrête ici</strong>
        <span id="adventure-final-score"></span>
        <button type="button" data-action="back">Retour à l'arcade</button>
      </div>`;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.domElement.className = "adventure-canvas";
    host.prepend(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x151c35);
    this.scene.fog = new THREE.Fog(0x151c35, 28, 95);
    this.scene.add(new THREE.HemisphereLight(0xb9d7ff, 0x273128, 2.15));
    const sun = new THREE.DirectionalLight(0xffe2b1, 2.3);
    sun.position.set(-7, 14, 8);
    this.scene.add(sun);
    this.camera.position.set(0, 8, 13);

    this.hero = this.createHero(HERO_COLORS[heroId]);
    this.hero.position.set(0, 0, 16);
    this.scene.add(this.hero);
    this.ensureChunks(0);
    this.updateHud();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    host.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", this.onPointerUp);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    host.addEventListener("click", this.onClick);
    this.animate();
  }

  destroy() {
    this.disposed = true;
    this.resizeObserver.disconnect();
    this.host.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    window.removeEventListener("pointercancel", this.onPointerUp);
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    this.host.removeEventListener("click", this.onClick);
    this.chunks.forEach((chunk) => this.disposeObject(chunk));
    this.disposeObject(this.hero);
    if (this.monster) this.disposeObject(this.monster);
    this.scene.traverse((object) => {
      if (object instanceof THREE.Light) return;
      const mesh = object as THREE.Mesh;
      mesh.geometry?.dispose();
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => material?.dispose());
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.host.replaceChildren();
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-direction]");
    if (!button || this.state.enemy || this.finished) return;
    event.preventDefault();
    this.heldDirections.add(button.dataset.direction ?? "");
    button.setPointerCapture(event.pointerId);
  };

  private readonly onPointerUp = (event: PointerEvent) => {
    const button = event.target instanceof HTMLElement
      ? event.target.closest<HTMLButtonElement>("[data-direction]")
      : null;
    if (button) this.heldDirections.delete(button.dataset.direction ?? "");
    this.heldDirections.clear();
  };

  private readonly onKeyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    const direction = key === "w" || key === "arrowup" ? "forward"
      : key === "s" || key === "arrowdown" ? "back"
      : key === "a" || key === "arrowleft" ? "left"
      : key === "d" || key === "arrowright" ? "right"
      : null;
    if (direction && !this.state.enemy && !this.finished) {
      event.preventDefault();
      this.heldDirections.add(direction);
    }
    if (this.state.enemy && ["1", "2", "3"].includes(key)) {
      event.preventDefault();
      this.takeTurn(key === "1" ? "attack" : key === "2" ? "spell" : "potion");
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      this.heldDirections.clear();
    }
  };

  private readonly onClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    const action = target.closest<HTMLButtonElement>("[data-battle]")?.dataset.battle as BattleAction | undefined;
    if (action) this.takeTurn(action);
  };

  private animate = () => {
    if (this.disposed) return;
    const delta = Math.min(this.clock.getDelta(), 0.05);
    this.moveHero(delta);
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.animate);
  };

  private resize() {
    const width = Math.max(1, this.host.clientWidth);
    const height = Math.max(1, this.host.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private moveHero(delta: number) {
    if (this.state.enemy || this.finished || this.heldDirections.size === 0) return;
    const speed = 8 * delta;
    if (this.heldDirections.has("forward")) this.hero.position.z -= speed;
    if (this.heldDirections.has("back")) this.hero.position.z += speed;
    if (this.heldDirections.has("left")) this.hero.position.x -= speed;
    if (this.heldDirections.has("right")) this.hero.position.x += speed;
    this.hero.position.x = THREE.MathUtils.clamp(this.hero.position.x, -13, 13);
    this.hero.position.z = Math.min(
      this.hero.position.z,
      this.currentChunk === 0 ? CHUNK_LENGTH : 2 * CHUNK_LENGTH - this.currentChunk * CHUNK_LENGTH,
    );

    const nextChunk = Math.floor((16 - this.hero.position.z) / CHUNK_LENGTH);
    while (nextChunk > this.currentChunk && !this.state.enemy) {
      this.currentChunk += 1;
      this.state = enterAdventureChunk(this.state, this.currentChunk);
      this.ensureChunks(this.currentChunk);
      if (this.state.enemy) this.beginBattle();
      else this.showNotice("Le sentier continue…");
      this.updateHud();
    }
  }

  private ensureChunks(center: number) {
    for (let index = Math.max(0, center - 1); index <= center + 3; index += 1) {
      if (!this.chunks.has(index)) this.chunks.set(index, this.createChunk(adventureChunk(this.state.seed, index)));
    }
    for (const [index, chunk] of this.chunks) {
      if (index < center - 1 || index > center + 3) {
        this.disposeObject(chunk);
        this.scene.remove(chunk);
        this.chunks.delete(index);
      }
    }
  }

  private createChunk(data: AdventureChunk) {
    const random = randomFor(data.decorationSeed);
    const group = new THREE.Group();
    const { ground, accent } = BIOME_COLORS[data.biome];
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(32, 0.7, CHUNK_LENGTH),
      makeMaterial(ground),
    );
    floor.position.set(0, -0.5, 16 - data.index * CHUNK_LENGTH);
    group.add(floor);

    const path = new THREE.Mesh(
      new THREE.BoxGeometry(5, 0.08, CHUNK_LENGTH),
      makeMaterial(data.biome === "dunes" ? 0xb38a5b : data.biome === "crystal" ? 0x515e9b : 0x496b4f),
    );
    path.position.set(0, -0.08, 16 - data.index * CHUNK_LENGTH);
    group.add(path);

    for (let item = 0; item < 17; item += 1) {
      let x = random() * 27 - 13.5;
      if (Math.abs(x) < 3.2) x += x < 0 ? -4 : 4;
      const z = 16 - data.index * CHUNK_LENGTH + random() * 28 - 14;
      const height = 0.6 + random() * 1.9;
      const geometry = data.biome === "crystal"
        ? new THREE.OctahedronGeometry(height * 0.7, 0)
        : data.biome === "dunes"
          ? new THREE.DodecahedronGeometry(height * 0.63, 0)
          : new THREE.ConeGeometry(height * 0.44, height, 5);
      const prop = new THREE.Mesh(
        geometry,
        makeMaterial(item % 3 === 0 ? accent : this.shade(ground, 0.72 + random() * 0.5)),
      );
      prop.position.set(x, height / 2 - 0.08, z);
      prop.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.25);
      group.add(prop);
    }

    const edgeGlow = new THREE.PointLight(accent, 7, 15, 2);
    edgeGlow.position.set(-9 + random() * 18, 3, 16 - data.index * CHUNK_LENGTH);
    group.add(edgeGlow);
    this.scene.add(group);
    return group;
  }

  private createHero(color: number) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 0.65, 3, 7), makeMaterial(color, 0.48));
    body.position.y = 1.05;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.43, 12, 9), makeMaterial(0xffe1c4, 0.55));
    head.position.y = 2.02;
    group.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.47, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), makeMaterial(color));
    hair.position.y = 2.16;
    group.add(hair);
    const eyeMaterial = makeMaterial(0x302440, 0.4);
    for (const x of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMaterial);
      eye.position.set(x, 2.02, -0.4);
      group.add(eye);
    }
    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 0), makeMaterial(0xffdf77, 0.35));
    charm.position.set(0.61, 1.15, 0);
    group.add(charm);
    return group;
  }

  private createMonster(kind: EnemyKind) {
    const group = new THREE.Group();
    const color = kind === "slime" ? 0x78e0bf : kind === "moth" ? 0xb59af4 : 0xd19569;
    const material = makeMaterial(color, 0.5);
    if (kind === "golem") {
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 0), material);
      body.position.y = 1.2;
      group.add(body);
      for (const x of [-0.7, 0.7]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.1, 0.5), material);
        arm.position.set(x, 0.9, 0);
        group.add(arm);
      }
    } else {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), material);
      body.scale.set(1.1, kind === "slime" ? 0.78 : 1, 0.8);
      body.position.y = 0.9;
      group.add(body);
      if (kind === "moth") {
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), makeMaterial(0xf0c7ff, 0.65));
          wing.scale.set(1.2, 0.24, 0.6);
          wing.position.set(side * 0.9, 1.35, 0);
          group.add(wing);
        }
      }
    }
    const eyeMaterial = makeMaterial(0x241d37, 0.3);
    for (const x of [-0.22, 0.22]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), eyeMaterial);
      eye.position.set(x, 1.2, 0.72);
      group.add(eye);
    }
    group.position.set(0, 0, this.hero.position.z - 7);
    return group;
  }

  private beginBattle() {
    if (!this.state.enemy) return;
    this.heldDirections.clear();
    this.monster = this.createMonster(this.state.enemy.kind);
    this.scene.add(this.monster);
    const battle = this.host.querySelector<HTMLElement>("#adventure-battle");
    if (battle) battle.hidden = false;
    this.host.classList.add("in-battle");
    this.updateEnemyHud();
    this.showNotice(`${this.state.enemy.name} surgit du sentier ! Choisis ton action.`);
  }

  private takeTurn(action: BattleAction) {
    if (!this.state.enemy || this.finished) return;
    try {
      const enemyName = this.state.enemy.name;
      const result = takeBattleTurn(this.state, action);
      this.state = result.state;
      if (result.defeated) {
        if (this.monster) {
          this.disposeObject(this.monster);
          this.scene.remove(this.monster);
          this.monster = null;
        }
        const battle = this.host.querySelector<HTMLElement>("#adventure-battle");
        if (battle) battle.hidden = true;
        this.host.classList.remove("in-battle");
        this.showNotice(`${enemyName} vaincu ! Le chemin est libre.`);
      } else if (result.state.gameOver) {
        this.finish();
      } else {
        const actionText = action === "attack" ? "Tu frappes" : action === "spell" ? "Tu lances un sort" : "Tu bois une potion";
        this.showNotice(`${actionText} · ${result.enemyDamage} degats${result.heroDamage ? ` · ${result.heroDamage} degats subis` : ""}`);
      }
      this.updateHud();
      this.updateEnemyHud();
    } catch (error) {
      this.showNotice(error instanceof Error ? error.message : "Action impossible.");
    }
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.heldDirections.clear();
    this.onFinish(this.state.score);
    const battle = this.host.querySelector<HTMLElement>("#adventure-battle");
    if (battle) battle.hidden = true;
    const result = this.host.querySelector<HTMLElement>("#adventure-result");
    if (result) result.hidden = false;
    const score = this.host.querySelector<HTMLElement>("#adventure-final-score");
    if (score) score.textContent = `Exploration : ${this.state.depth} étapes · ${this.state.score} points`;
  }

  private updateHud() {
    const depth = this.host.querySelector<HTMLElement>("#adventure-depth");
    if (depth) depth.textContent = `ETAPE ${this.state.depth}`;
    const biome = adventureChunk(this.state.seed, this.currentChunk).biome;
    const biomeNames: Record<TerrainBiome, string> = {
      meadow: "Prairie lumineuse",
      dunes: "Dunes dorées",
      crystal: "Forêt de cristal",
    };
    const biomeLabel = this.host.querySelector<HTMLElement>("#adventure-biome");
    if (biomeLabel) biomeLabel.textContent = biomeNames[biome];
    const hp = this.host.querySelector<HTMLElement>("#adventure-hp");
    if (hp) hp.style.width = `${this.state.hp / this.state.maxHp * 100}%`;
    const hpLabel = this.host.querySelector<HTMLElement>("#adventure-hp-label");
    if (hpLabel) hpLabel.textContent = `PV ${this.state.hp}/${this.state.maxHp}`;
    const mpLabel = this.host.querySelector<HTMLElement>("#adventure-mp-label");
    if (mpLabel) mpLabel.textContent = `PM ${this.state.mp}/${this.state.maxMp}`;
    const potions = this.host.querySelector<HTMLElement>("#adventure-potions");
    if (potions) potions.textContent = String(this.state.potions);
    this.updateEnemyHud();
  }

  private updateEnemyHud() {
    const enemy = this.state.enemy;
    const status = this.host.querySelector<HTMLElement>("#adventure-enemy-status");
    if (status && enemy) {
      status.textContent = `${enemy.name} · PV ${enemy.hp}/${enemy.maxHp}`;
    }
  }

  private updateCamera() {
    const target = new THREE.Vector3(this.hero.position.x, 1.1, this.hero.position.z);
    this.camera.position.lerp(new THREE.Vector3(target.x, 8, target.z + 13), this.reduceMotion ? 1 : 0.08);
    this.camera.lookAt(target.x * 0.35, 0.9, target.z - (this.state.enemy ? 4 : 0));
  }

  private showNotice(message: string) {
    const notice = this.host.querySelector<HTMLElement>("#adventure-notice");
    if (notice) notice.textContent = message;
  }

  private shade(color: number, factor: number) {
    return new THREE.Color(color).multiplyScalar(factor).getHex();
  }

  private disposeObject(root: THREE.Object3D) {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach((material) => material.dispose());
    });
  }
}
