import Phaser from "phaser";
import { gameIcons, heroIcons, memoryIconKeys } from "./assets";
import { heroById, type HeroId, type ModeId } from "./gameLogic";

const WIDTH = 800;
const HEIGHT = 450;
const INK = 0x111522;
const CREAM = "#f7f1df";
const MUTED = "#b0b3c5";

type FinishHandler = (score: number) => void;
type MemoryCard = { back: Phaser.GameObjects.Rectangle; face: Phaser.GameObjects.Image; mark: Phaser.GameObjects.Image; value: string; matched: boolean };

export class ArcadeScene extends Phaser.Scene {
  private readonly onFinish: FinishHandler;
  private mode: ModeId = "runner";
  private heroId: HeroId = "luna";
  private score = 0;
  private scoreText!: Phaser.GameObjects.Text;
  private player!: Phaser.GameObjects.Image;
  private playerHalo!: Phaser.GameObjects.Arc;
  private objects: (Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image)[] = [];
  private falling: { body: Phaser.GameObjects.Image; kind: "star" | "rock"; speed: number }[] = [];
  private cards: MemoryCard[] = [];
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private running = false;
  private elapsed = 0;
  private spawnElapsed = 0;
  private velocityY = 0;
  private lives = 3;
  private matches = 0;
  private firstCard = -1;
  private locked = false;
  private timerText!: Phaser.GameObjects.Text;

  constructor(onFinish: FinishHandler) {
    super("Arcade");
    this.onFinish = onFinish;
  }

  preload() {
    for (const [id, url] of Object.entries(heroIcons)) {
      this.load.svg(`hero-${id}`, url, { width: 64, height: 64 });
    }
    for (const [id, url] of Object.entries(gameIcons)) {
      this.load.svg(`icon-${id}`, url, { width: 64, height: 64 });
    }
  }

  create() {
    this.cameras.main.setBackgroundColor(INK);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys("SPACE,W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>;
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

  begin(mode: ModeId, hero: HeroId) {
    this.mode = mode;
    this.heroId = hero;
    this.score = 0;
    this.elapsed = 0;
    this.spawnElapsed = 0;
    this.velocityY = 0;
    this.lives = hero === "bulle" ? 4 : 3;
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
    this.cameras.main.fadeIn(420, 17, 21, 34);

    if (mode === "runner") this.setupRunner();
    else if (mode === "catcher") this.setupCatcher();
    else this.setupMemory();
  }

  private paintBackdrop(mode: ModeId) {
    const palette = mode === "runner"
      ? { sky: 0x24213d, far: 0x393052, near: 0x51436c, ground: 0x28253d, light: 0xc3a8ff }
      : mode === "catcher"
        ? { sky: 0x172b42, far: 0x1e3e55, near: 0x27546a, ground: 0x172d40, light: 0x8be4e6 }
        : { sky: 0x28213d, far: 0x44304e, near: 0x61405d, ground: 0x30243e, light: 0xf0b6d6 };
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, palette.sky);
    this.add.ellipse(620, 150, 360, 240, palette.light, 0.055);
    this.add.circle(647, 143, 57, palette.light, 0.13);
    this.add.circle(647, 143, 38, palette.light, 0.35);

    for (let i = 0; i < 42; i += 1) {
      const x = (i * 193 + 37) % WIDTH;
      const y = (i * 79 + 21) % 300;
      const star = this.add.image(x, y, this.spriteKey("icon-star")).setDisplaySize(i % 7 === 0 ? 10 : 5, i % 7 === 0 ? 10 : 5).setTint(0xffe6aa).setAlpha(i % 3 === 0 ? 0.8 : 0.4);
      if (i % 5 === 0) this.tweens.add({ targets: star, alpha: 0.18, duration: 800 + i * 75, yoyo: true, repeat: -1 });
    }

    this.add.triangle(110, 347, -80, 80, 110, -82, 300, 80, palette.far, 0.8);
    this.add.triangle(400, 355, -160, 95, 0, -88, 160, 95, palette.far, 0.72);
    this.add.triangle(700, 350, -150, 85, 0, -72, 150, 85, palette.near, 0.9);
    this.add.rectangle(WIDTH / 2, 407, WIDTH, 86, palette.ground);
    this.add.rectangle(WIDTH / 2, 365, WIDTH, 2, palette.light, 0.58);
    this.add.rectangle(WIDTH / 2, 375, WIDTH, 1, 0xffffff, 0.18);
    for (let i = 0; i < 24; i += 1) {
      const x = i * 37;
      this.add.rectangle(x, 401 + (i % 3) * 13, 17 + (i % 4) * 7, 2, palette.light, 0.12);
    }
  }

  private showIdle() {
    this.add.image(WIDTH / 2, HEIGHT / 2 - 65, this.spriteKey("icon-stars")).setDisplaySize(44, 44).setTint(0xffdf8e);
    this.add.text(WIDTH / 2, HEIGHT / 2 - 16, "Pret·e a jouer ?", { fontFamily: "Arial", fontSize: "34px", color: CREAM, fontStyle: "bold" }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2 + 34, "Choisis un mini-jeu dans le menu pour commencer", { fontFamily: "Arial", fontSize: "17px", color: MUTED }).setOrigin(0.5);
  }

  private setupRunner() {
    this.playerHalo = this.add.circle(115, 350, 26, Number.parseInt(heroById(this.heroId).color.slice(1), 16), 0.3);
    this.player = this.add.image(115, 350, this.spriteKey(`hero-${this.heroId}`)).setDisplaySize(40, 40).setTint(Number.parseInt(heroById(this.heroId).color.slice(1), 16));
    this.add.text(28, HEIGHT - 28, "ESPACE / TOUCHE POUR SAUTER", { fontFamily: "Arial", fontSize: "12px", color: MUTED, fontStyle: "bold" });
    this.add.text(617, HEIGHT - 28, "EVITE LES COMETES", { fontFamily: "Arial", fontSize: "12px", color: MUTED, fontStyle: "bold" });
    this.velocityY = 0;
    this.spawnElapsed = 700;
  }

  private jump() {
    if (this.mode === "runner" && this.player.y >= 349) this.velocityY = -540;
  }

  private updateRunner(dt: number) {
    if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE) || Phaser.Input.Keyboard.JustDown(this.cursors.up)) this.jump();
    this.velocityY += 1350 * dt / 1000;
    this.player.y += this.velocityY * dt / 1000;
    if (this.player.y > 350) {
      this.player.y = 350;
      this.velocityY = 0;
    }
    this.spawnElapsed += dt;
    if (this.spawnElapsed > 1200) {
      this.spawnElapsed = 0;
      const obstacle = this.add.image(WIDTH + 25, 345, this.spriteKey("icon-gem")).setDisplaySize(33, 40 + Math.random() * 12).setTint(0xff7c79);
      this.objects.push(obstacle);
    }
    const speed = 260 + Math.min(this.elapsed / 35, 300);
    for (const object of this.objects) {
      object.x -= speed * dt / 1000;
      if (Phaser.Geom.Intersects.RectangleToRectangle(this.player.getBounds(), object.getBounds())) {
        this.finish();
        return;
      }
    }
    this.objects = this.objects.filter((object) => {
      if (object.x < -40) {
        object.destroy();
        this.score += this.heroId === "pip" ? 15 : 10;
        this.updateScore();
        return false;
      }
      return true;
    });
  }

  private setupCatcher() {
    this.add.rectangle(WIDTH / 2, 394, WIDTH, 2, 0x8be4e6, 0.52);
    this.playerHalo = this.add.circle(WIDTH / 2, 366, 31, Number.parseInt(heroById(this.heroId).color.slice(1), 16), 0.24);
    this.player = this.add.image(WIDTH / 2, 363, this.spriteKey("icon-rocket")).setDisplaySize(47, 47).setTint(Number.parseInt(heroById(this.heroId).color.slice(1), 16));
    this.add.text(28, HEIGHT - 24, "GLISSE TON DOIGT POUR BOUGER", { fontFamily: "Arial", fontSize: "12px", color: MUTED, fontStyle: "bold" });
    this.timerText.setText(`VIES  ${"♥ ".repeat(this.lives)}`);
  }

  private updateCatcher(dt: number) {
    const left = this.cursors.left.isDown || this.keys.A.isDown;
    const right = this.cursors.right.isDown || this.keys.D.isDown;
    this.player.x = Phaser.Math.Clamp(this.player.x + ((right ? 1 : 0) - (left ? 1 : 0)) * 360 * dt / 1000, 35, WIDTH - 35);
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
    const radius = this.heroId === "moss" ? 53 : 36;
    this.falling = this.falling.filter((item) => {
      item.body.y += item.speed * dt / 1000;
      if (Phaser.Math.Distance.Between(item.body.x, item.body.y, this.player.x, this.player.y) < radius) {
        if (item.kind === "star") {
          this.score += 10;
          this.popStars(item.body.x, item.body.y);
        }
        else this.lives -= 1;
        item.body.destroy();
        this.updateScore();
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
    this.add.text(WIDTH / 2, HEIGHT - 18, "RETROUVE LES 8 PAIRES AVANT LA FIN DU TEMPS", { fontFamily: "Arial", fontSize: "11px", color: MUTED, fontStyle: "bold" }).setOrigin(0.5);
    this.timerText.setText("TEMPS  45");
    this.cards = deck.map((value, index) => {
      const col = index % 4;
      const row = Math.floor(index / 4);
      const x = startX + col * (width + gap);
      const y = startY + row * (height + rowGap);
      const back = this.add.rectangle(x + width / 2, y + height / 2, width, height, 0x39314f).setStrokeStyle(2, 0x9981c7, 0.8).setInteractive({ useHandCursor: true });
      const mark = this.add.image(x + width / 2, y + height / 2, this.spriteKey("icon-stars")).setDisplaySize(23, 23).setTint(0xc8b6ff).setAlpha(0.8);
      const face = this.add.image(x + width / 2, y + height / 2, this.spriteKey(`icon-${value}`)).setDisplaySize(32, 32).setTint(0xffe6aa).setVisible(false);
      this.tweens.add({ targets: back, alpha: { from: 0.75, to: 1 }, duration: 1000 + (index % 4) * 180, yoyo: true, repeat: -1 });
      back.on("pointerdown", () => this.flipCard(index));
      return { back, face, mark, value, matched: false };
    });
  }

  private flipCard(index: number) {
    const card = this.cards[index];
    if (!this.running || this.locked || card.matched || index === this.firstCard) return;
    card.back.setFillStyle(0x7569a6);
    card.mark.setVisible(false);
    card.face.setVisible(true);
    this.tweens.add({ targets: card.face, scale: { from: 0.65, to: 1 }, duration: 160, ease: "Back.Out" });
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
      this.score += this.heroId === "pixel" ? 30 : 20;
      this.updateScore();
      this.popStars(card.back.x, card.back.y);
      this.firstCard = -1;
      if (this.matches === 8) {
        this.score += 100;
        this.updateScore();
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
    const seconds = Math.max(0, 45 - Math.floor(this.elapsed / 1000));
    this.timerText.setText(`TEMPS  ${seconds}`);
    if (seconds === 0) this.finish();
  }

  private updateScore() {
    this.scoreText.setText(`SCORE  ${this.score}`);
  }

  private finish() {
    if (!this.running) return;
    this.running = false;
    this.onFinish(this.score);
    this.cameras.main.shake(170, 0.004);
    const veil = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x111522, 0.9).setAlpha(0);
    const badge = this.add.circle(WIDTH / 2, HEIGHT / 2 - 55, 37, 0x544574).setStrokeStyle(1, 0xd5c2ff).setAlpha(0);
    const reward = this.add.image(WIDTH / 2, HEIGHT / 2 - 55, this.spriteKey("icon-stars")).setDisplaySize(33, 33).setTint(0xffdf8e).setAlpha(0);
    const title = this.add.text(WIDTH / 2, HEIGHT / 2 + 4, "Bien joue !", { fontFamily: "Arial", fontSize: "36px", color: CREAM, fontStyle: "bold" }).setOrigin(0.5).setAlpha(0);
    const score = this.add.text(WIDTH / 2, HEIGHT / 2 + 47, `${this.score} points  •  des etoiles pour ta prochaine invocation`, { fontFamily: "Arial", fontSize: "15px", color: MUTED }).setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: [veil, badge, reward, title, score], alpha: 1, duration: 360, ease: "Cubic.Out" });
    this.tweens.add({ targets: [badge, reward], y: "-=7", duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  }

  private popStars(x: number, y: number) {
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
    const keys = [
      ...Object.keys(heroIcons).map((id) => `hero-${id}`),
      ...Object.keys(gameIcons).map((id) => `icon-${id}`),
    ];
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
