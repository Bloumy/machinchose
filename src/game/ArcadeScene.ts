import Phaser from "phaser";
import { backdrops, gameIcons, heroArts, memoryIconKeys } from "./assets";
import { heroById, heroEffects, type HeroEffects, type HeroId, type ModeId } from "./gameLogic";

const WIDTH = 800;
const HEIGHT = 450;
const INK = 0x111522;
const CREAM = "#f7f1df";
const MUTED = "#b0b3c5";

type FinishHandler = (score: number) => void;
type MemoryCard = { back: Phaser.GameObjects.Rectangle; face: Phaser.GameObjects.Image; mark: Phaser.GameObjects.Image; value: string; matched: boolean };
type RunnerObject = { body: Phaser.GameObjects.Image; kind: "obstacle" | "star"; collected?: boolean };

export class ArcadeScene extends Phaser.Scene {
  private readonly onFinish: FinishHandler;
  private mode: ModeId = "runner";
  private heroId: HeroId = "luna";
  private score = 0;
  private scoreText!: Phaser.GameObjects.Text;
  private player!: Phaser.GameObjects.Image;
  private playerHalo!: Phaser.GameObjects.Arc;
  private effects!: HeroEffects;
  private objects: RunnerObject[] = [];
  private falling: { body: Phaser.GameObjects.Image; kind: "star" | "rock"; speed: number }[] = [];
  private cards: MemoryCard[] = [];
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private cursorIndex = 0;
  private jumpsRemaining = 0;
  private running = false;
  private reduceMotion = false;
  private elapsed = 0;
  private spawnElapsed = 0;
  private starSpawnElapsed = 0;
  private velocityY = 0;
  private lives = 3;
  private combo = 0;
  private comboElapsed = 0;
  private comboText!: Phaser.GameObjects.Text;
  private matches = 0;
  private firstCard = -1;
  private locked = false;
  private timerText!: Phaser.GameObjects.Text;

  constructor(onFinish: FinishHandler) {
    super("Arcade");
    this.onFinish = onFinish;
  }

  preload() {
    for (const [id, url] of Object.entries(heroArts)) {
      this.load.svg(`hero-${id}`, url, { width: 96, height: 96 });
    }
    for (const [mode, url] of Object.entries(backdrops)) {
      this.load.svg(`backdrop-${mode}`, url, { width: WIDTH, height: HEIGHT });
    }
    for (const [id, url] of Object.entries(gameIcons)) {
      this.load.svg(`icon-${id}`, url, { width: 64, height: 64 });
    }
  }

  create() {
    this.cameras.main.setBackgroundColor(INK);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys("SPACE,ENTER,W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>;
    this.reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.prepareTintableTextures();
    this.game.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (!this.running) return;
      if (this.mode === "runner") this.jump();
      if (this.mode === "catcher") this.player.x = Phaser.Math.Clamp(pointer.x, 35, WIDTH - 35);
    });
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (this.running && this.mode === "catcher" && pointer.isDown) {
        this.player.x = Phaser.Math.Clamp(pointer.x, 35, WIDTH - 35);
      }
    });
    this.paintBackdrop("runner");
    this.showIdle();
  }

  update(_time: number, delta: number) {
    if (!this.running) return;
    const dt = Math.min(delta, 40);
    this.elapsed += dt;
    if (this.mode === "runner") this.updateRunner(dt);
    if (this.mode === "catcher") this.updateCatcher(dt);
    if (this.mode === "memory") this.updateMemory();
    if (this.playerHalo) {
      this.playerHalo.setPosition(this.player.x, this.player.y);
    }
  }

  leave() {
    this.running = false;
    this.tweens.pauseAll();
    this.time.removeAllEvents();
  }

  begin(mode: ModeId, hero: HeroId, rank = 0) {
    this.mode = mode;
    this.heroId = hero;
    this.score = 0;
    this.elapsed = 0;
    this.spawnElapsed = 0;
    this.starSpawnElapsed = 0;
    this.velocityY = 0;
    this.effects = heroEffects(hero, rank);
    this.lives = this.effects.catcherLives;
    this.combo = 0;
    this.comboElapsed = 0;
    this.jumpsRemaining = this.effects.runnerJumps;
    this.matches = 0;
    this.firstCard = -1;
    this.locked = false;
    this.running = true;
    this.objects = [];
    this.falling = [];
    this.cards = [];
    this.time.removeAllEvents();
    this.tweens.killAll();
    this.children.removeAll(true);
    this.paintBackdrop(mode);
    this.scoreText = this.add.text(28, 22, "SCORE  0", { fontFamily: "Arial", fontSize: "20px", color: CREAM, fontStyle: "bold" });
    this.timerText = this.add.text(WIDTH - 28, 24, "", { fontFamily: "Arial", fontSize: "16px", color: CREAM, fontStyle: "bold" }).setOrigin(1, 0);
    this.add.text(WIDTH / 2, 24, heroById(hero).name.toUpperCase(), { fontFamily: "Arial", fontSize: "13px", color: heroById(hero).color, fontStyle: "bold" }).setOrigin(0.5, 0);
    if (!this.reduceMotion) this.cameras.main.fadeIn(420, 17, 21, 34);

    if (mode === "runner") this.setupRunner();
    else if (mode === "catcher") this.setupCatcher();
    else this.setupMemory();
  }

  private paintBackdrop(mode: ModeId) {
    this.add.image(WIDTH / 2, HEIGHT / 2, `backdrop-${mode}`).setDisplaySize(WIDTH, HEIGHT);
    const glow = mode === "runner" ? 0xffdca0 : mode === "catcher" ? 0xaaf4ed : 0xffc7db;
    for (let index = 0; index < 11; index += 1) {
      const x = (index * 193 + 37) % WIDTH;
      const y = (index * 79 + 21) % 280;
      const star = this.add.image(x, y, this.spriteKey("icon-star"))
        .setDisplaySize(index % 4 === 0 ? 9 : 5, index % 4 === 0 ? 9 : 5)
        .setTint(glow)
        .setAlpha(index % 3 === 0 ? 0.7 : 0.35);
      if (!this.reduceMotion && index % 3 === 0) {
        this.tweens.add({ targets: star, alpha: 0.16, duration: 1100 + index * 80, yoyo: true, repeat: -1 });
      }
    }
  }

  private showIdle() {
    this.add.image(WIDTH / 2, HEIGHT / 2 - 65, this.spriteKey("icon-stars")).setDisplaySize(44, 44).setTint(0xffdf8e);
    this.add.text(WIDTH / 2, HEIGHT / 2 - 16, "Pret·e a jouer ?", { fontFamily: "Arial", fontSize: "34px", color: CREAM, fontStyle: "bold" }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2 + 34, "Choisis un mini-jeu dans le menu pour commencer", { fontFamily: "Arial", fontSize: "17px", color: MUTED }).setOrigin(0.5);
  }

  private setupRunner() {
    this.playerHalo = this.add.circle(115, 350, 31, Number.parseInt(heroById(this.heroId).color.slice(1), 16), 0.27);
    this.player = this.add.image(115, 350, `hero-${this.heroId}`).setDisplaySize(52, 52);
    this.add.text(28, HEIGHT - 28, "ESPACE / TOUCHE POUR SAUTER", { fontFamily: "Arial", fontSize: "12px", color: MUTED, fontStyle: "bold" });
    this.add.text(617, HEIGHT - 28, "SAISIS LES ETOILES", { fontFamily: "Arial", fontSize: "12px", color: MUTED, fontStyle: "bold" });
    this.velocityY = 0;
    this.jumpsRemaining = this.effects.runnerJumps;
    this.spawnElapsed = 700;
    this.starSpawnElapsed = 1500;
  }

  private jump() {
    if (this.mode !== "runner") return;
    if (this.player.y >= 349) this.jumpsRemaining = this.effects.runnerJumps;
    if (this.jumpsRemaining > 0) {
      this.velocityY = -540;
      this.jumpsRemaining -= 1;
    }
  }

  private updateRunner(dt: number) {
    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || Phaser.Input.Keyboard.JustDown(this.cursors.up)) this.jump();
    this.velocityY += 1350 * dt / 1000;
    this.player.y += this.velocityY * dt / 1000;
    if (this.player.y > 350) {
      this.player.y = 350;
      this.velocityY = 0;
      this.jumpsRemaining = this.effects.runnerJumps;
    }
    this.spawnElapsed += dt;
    if (this.spawnElapsed > 1200) {
      this.spawnElapsed = 0;
      const obstacle = this.add.image(WIDTH + 25, 345, this.spriteKey("icon-gem")).setDisplaySize(33, 40 + Math.random() * 12).setTint(0xff7c79);
      this.objects.push({ body: obstacle, kind: "obstacle" });
    }
    this.starSpawnElapsed += dt;
    if (this.starSpawnElapsed > 1900) {
      this.starSpawnElapsed = 0;
      const y = Phaser.Math.Between(250, 320);
      const star = this.add.image(WIDTH + 24, y, this.spriteKey("icon-star")).setDisplaySize(23, 23).setTint(0xffe083);
      this.objects.push({ body: star, kind: "star" });
    }
    const speed = 260 + Math.min(this.elapsed / 35, 300);
    for (const object of this.objects) {
      object.body.x -= speed * dt / 1000;
      const caught = object.kind === "star" &&
        Phaser.Math.Distance.Between(this.player.x, this.player.y, object.body.x, object.body.y) < 34;
      if (caught) {
        this.awardScore(this.effects.runnerStarScore);
        this.popStars(object.body.x, object.body.y);
        object.collected = true;
        object.body.destroy();
      } else if (object.kind === "obstacle" &&
        Phaser.Geom.Intersects.RectangleToRectangle(this.player.getBounds(), object.body.getBounds())) {
        this.finish();
        return;
      }
    }
    this.objects = this.objects.filter((object) => {
      if (object.body.x < -40 || object.collected) {
        if (object.kind === "obstacle" && object.body.x < -40) this.awardScore(this.effects.runnerObstacleScore);
        object.body.destroy();
        return false;
      }
      return true;
    });
  }

  private setupCatcher() {
    this.add.rectangle(WIDTH / 2, 394, WIDTH, 2, 0x8be4e6, 0.52);
    this.playerHalo = this.add.circle(WIDTH / 2, 366, 31, Number.parseInt(heroById(this.heroId).color.slice(1), 16), 0.24);
    this.player = this.add.image(WIDTH / 2, 363, `hero-${this.heroId}`).setDisplaySize(51, 51);
    this.add.text(28, HEIGHT - 24, "GLISSE TON DOIGT POUR BOUGER", { fontFamily: "Arial", fontSize: "12px", color: MUTED, fontStyle: "bold" });
    this.comboText = this.add.text(WIDTH / 2, 54, "", { fontFamily: "Arial", fontSize: "13px", color: "#ffe38a", fontStyle: "bold" }).setOrigin(0.5, 0);
    this.timerText.setText(`VIES  ${"♥ ".repeat(this.lives)}`);
  }

  private updateCatcher(dt: number) {
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    this.player.x = Phaser.Math.Clamp(this.player.x + ((right ? 1 : 0) - (left ? 1 : 0)) * 360 * dt / 1000, 35, WIDTH - 35);
    this.comboElapsed += dt;
    if (this.comboElapsed > this.effects.catcherComboWindowMs && this.combo > 0) {
      this.combo = 0;
      this.comboText.setText("");
    }
    this.spawnElapsed += dt;
    if (this.spawnElapsed > 520) {
      this.spawnElapsed = 0;
      const isStar = Math.random() > 0.28;
      const x = Phaser.Math.Between(30, WIDTH - 30);
      const body = isStar
        ? this.add.image(x, -25, this.spriteKey("icon-star")).setDisplaySize(27, 27).setTint(0xffdf77)
        : this.add.image(x, -25, this.spriteKey("icon-gem")).setDisplaySize(30, 34).setTint(0xff777f);
      this.falling.push({ body, kind: isStar ? "star" : "rock", speed: Phaser.Math.Between(160, 260) });
    }
    this.falling = this.falling.filter((item) => {
      if (!this.running) {
        item.body.destroy();
        return false;
      }
      item.body.y += item.speed * dt / 1000;
      const catchRadius = item.kind === "star" ? this.effects.catcherMagnetRadius : 36;
      if (Phaser.Math.Distance.Between(item.body.x, item.body.y, this.player.x, this.player.y) < catchRadius) {
        if (item.kind === "star") {
          this.combo = this.comboElapsed <= this.effects.catcherComboWindowMs ? this.combo + 1 : 1;
          this.comboElapsed = 0;
          const comboBonus = Math.min(Math.max(0, this.combo - 1), 5) * 2;
          this.awardScore(10 + comboBonus);
          this.comboText.setText(this.combo > 1 ? `SERIE  x${this.combo}` : "");
          this.popStars(item.body.x, item.body.y);
        } else {
          this.lives -= 1;
          this.combo = 0;
          this.comboText.setText("");
        }
        item.body.destroy();
        this.timerText.setText(`VIES  ${"♥ ".repeat(Math.max(0, this.lives))}`);
        if (this.lives <= 0) this.finish();
        return false;
      }
      if (item.body.y > HEIGHT + 30) {
        item.body.destroy();
        return false;
      }
      return true;
    });
  }

  private setupMemory() {
    const deck = Phaser.Utils.Array.Shuffle([...memoryIconKeys, ...memoryIconKeys]);
    const width = 100;
    const height = 70;
    const gap = 12;
    const rowGap = 12;
    const startX = (WIDTH - (width * 4 + gap * 3)) / 2;
    const startY = 64;
    this.add.text(WIDTH / 2, HEIGHT - 18, "FLECHES POUR BOUGER · ENTREE / ESPACE POUR RETOURNER", { fontFamily: "Arial", fontSize: "10px", color: MUTED, fontStyle: "bold" }).setOrigin(0.5);
    this.timerText.setText(`TEMPS  ${this.effects.memorySeconds}`);
    this.cards = deck.map((value, index) => {
      const col = index % 4;
      const row = Math.floor(index / 4);
      const x = startX + col * (width + gap);
      const y = startY + row * (height + rowGap);
      const back = this.add.rectangle(x + width / 2, y + height / 2, width, height, 0x39314f).setStrokeStyle(2, 0x9981c7, 0.8).setInteractive({ useHandCursor: true });
      const mark = this.add.image(x + width / 2, y + height / 2, this.spriteKey("icon-stars")).setDisplaySize(23, 23).setTint(0xc8b6ff).setAlpha(0.8);
      const face = this.add.image(x + width / 2, y + height / 2, this.spriteKey(`icon-${value}`)).setDisplaySize(32, 32).setTint(0xffe6aa).setVisible(false);
      if (!this.reduceMotion) {
        this.tweens.add({ targets: back, alpha: { from: 0.82, to: 1 }, duration: 1200 + (index % 4) * 180, yoyo: true, repeat: -1 });
      }
      back.on("pointerdown", () => {
        this.cursorIndex = index;
        this.updateMemoryCursor();
        this.flipCard(index);
      });
      return { back, face, mark, value, matched: false };
    });
    this.cursorIndex = 0;
    this.updateMemoryCursor();
  }

  private flipCard(index: number) {
    const card = this.cards[index];
    if (!this.running || this.locked || !card || card.matched || index === this.firstCard) return;
    card.back.setFillStyle(0x7569a6);
    card.mark.setVisible(false);
    card.face.setVisible(true);
    if (!this.reduceMotion) {
      this.tweens.add({ targets: card.face, scale: { from: 0.65, to: 1 }, duration: 160, ease: "Back.Out" });
    }
    if (this.firstCard === -1) {
      this.firstCard = index;
      return;
    }
    const first = this.cards[this.firstCard];
    if (first.value === card.value) {
      first.matched = true;
      card.matched = true;
      first.back.setFillStyle(0x37534f);
      card.back.setFillStyle(0x37534f);
      this.matches += 1;
      this.awardScore(this.effects.memoryMatchScore);
      this.popStars(card.back.x, card.back.y);
      this.firstCard = -1;
      if (this.matches === 8) {
        this.awardScore(100);
        this.finish();
      }
      return;
    }
    this.locked = true;
    this.time.delayedCall(750, () => {
      first.back.setFillStyle(0x34304f);
      card.back.setFillStyle(0x34304f);
      first.face.setVisible(false);
      card.face.setVisible(false);
      first.mark.setVisible(true);
      card.mark.setVisible(true);
      this.firstCard = -1;
      this.locked = false;
    });
  }

  private updateMemory() {
    const left = Phaser.Input.Keyboard.JustDown(this.cursors.left) || Phaser.Input.Keyboard.JustDown(this.keys.A);
    const right = Phaser.Input.Keyboard.JustDown(this.cursors.right) || Phaser.Input.Keyboard.JustDown(this.keys.D);
    const up = Phaser.Input.Keyboard.JustDown(this.cursors.up) || Phaser.Input.Keyboard.JustDown(this.keys.W);
    const down = Phaser.Input.Keyboard.JustDown(this.cursors.down) || Phaser.Input.Keyboard.JustDown(this.keys.S);
    if (left || right || up || down) {
      const col = this.cursorIndex % 4;
      const row = Math.floor(this.cursorIndex / 4);
      const nextCol = Phaser.Math.Clamp(col + (right ? 1 : 0) - (left ? 1 : 0), 0, 3);
      const nextRow = Phaser.Math.Clamp(row + (down ? 1 : 0) - (up ? 1 : 0), 0, 3);
      this.cursorIndex = nextRow * 4 + nextCol;
      this.updateMemoryCursor();
    }
    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || Phaser.Input.Keyboard.JustDown(this.keys.ENTER)) {
      this.flipCard(this.cursorIndex);
    }
    const seconds = Math.max(0, this.effects.memorySeconds - Math.floor(this.elapsed / 1000));
    this.timerText.setText(`TEMPS  ${seconds}`);
    if (seconds === 0) this.finish();
  }

  private updateMemoryCursor() {
    this.cards.forEach((card, index) => {
      const selected = index === this.cursorIndex;
      card.back.setStrokeStyle(selected ? 3 : 2, selected ? 0xffe6a3 : 0x9981c7, selected ? 1 : 0.8);
    });
  }

  private awardScore(amount: number) {
    this.score += Math.max(0, Math.round(amount * this.effects.scoreMultiplier));
    this.updateScore();
  }

  private updateScore() {
    this.scoreText.setText(`SCORE  ${this.score}`);
  }

  private finish() {
    if (!this.running) return;
    this.running = false;
    this.onFinish(this.score);
    if (!this.reduceMotion) this.cameras.main.shake(170, 0.004);
    const veil = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x111522, 0.9).setAlpha(0);
    const badge = this.add.circle(WIDTH / 2, HEIGHT / 2 - 55, 37, 0x544574).setStrokeStyle(1, 0xd5c2ff).setAlpha(0);
    const reward = this.add.image(WIDTH / 2, HEIGHT / 2 - 55, this.spriteKey("icon-stars")).setDisplaySize(33, 33).setTint(0xffdf8e).setAlpha(0);
    const title = this.add.text(WIDTH / 2, HEIGHT / 2 + 4, "Bien joue !", { fontFamily: "Arial", fontSize: "36px", color: CREAM, fontStyle: "bold" }).setOrigin(0.5).setAlpha(0);
    const score = this.add.text(WIDTH / 2, HEIGHT / 2 + 47, `${this.score} points · reviens a l'arcade pour ameliorer ton heros`, { fontFamily: "Arial", fontSize: "15px", color: MUTED }).setOrigin(0.5).setAlpha(0);
    if (this.reduceMotion) {
      [veil, badge, reward, title, score].forEach((item) => item.setAlpha(1));
    } else {
      this.tweens.add({ targets: [veil, badge, reward, title, score], alpha: 1, duration: 360, ease: "Cubic.Out" });
      this.tweens.add({ targets: [badge, reward], y: "-=7", duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }
  }

  private popStars(x: number, y: number) {
    if (this.reduceMotion) return;
    for (let index = 0; index < 5; index += 1) {
      const star = this.add.image(x, y, this.spriteKey("icon-star")).setDisplaySize(9, 9).setTint(0xffe493);
      this.tweens.add({
        targets: star,
        x: x + Phaser.Math.Between(-34, 34),
        y: y + Phaser.Math.Between(-36, 22),
        alpha: 0,
        scale: 0.25,
        duration: 360 + index * 35,
        onComplete: () => star.destroy(),
      });
    }
  }

  private spriteKey(key: string) {
    return `tintable-${key}`;
  }

  private prepareTintableTextures() {
    const keys = Object.keys(gameIcons).map((id) => `icon-${id}`);
    for (const key of keys) {
      const source = this.textures.get(key).getSourceImage();
      if (!(source instanceof HTMLImageElement) && !(source instanceof HTMLCanvasElement)) {
        throw new Error(`Le sprite "${key}" n'a pas ete charge comme une image.`);
      }
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 64;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Impossible de preparer les sprites de l'arcade.");
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = "source-in";
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      this.textures.addCanvas(this.spriteKey(key), canvas);
    }
  }
}
