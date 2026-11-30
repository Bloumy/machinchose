import Phaser from "phaser";
import { heroById, type HeroId, type ModeId } from "./gameLogic";

const WIDTH = 800;
const HEIGHT = 450;
const INK = 0x111522;
const CREAM = "#f7f1df";
const MUTED = "#b0b3c5";

type FinishHandler = (score: number) => void;
type MemoryCard = { back: Phaser.GameObjects.Rectangle; face: Phaser.GameObjects.Text; value: string; matched: boolean };

export class ArcadeScene extends Phaser.Scene {
  private readonly onFinish: FinishHandler;
  private mode: ModeId = "runner";
  private heroId: HeroId = "luna";
  private score = 0;
  private scoreText!: Phaser.GameObjects.Text;
  private player!: Phaser.GameObjects.Shape;
  private objects: Phaser.GameObjects.Shape[] = [];
  private falling: { body: Phaser.GameObjects.Shape; kind: "star" | "rock"; speed: number }[] = [];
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

  create() {
    this.cameras.main.setBackgroundColor(INK);
    this.cursors = this.input.keyboard!.createCursorKeys();
    this.keys = this.input.keyboard!.addKeys("SPACE,W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (!this.running) return;
      if (this.mode === "runner") this.jump();
      if (this.mode === "catcher") this.player.x = Phaser.Math.Clamp(pointer.x, 35, WIDTH - 35);
    });
    this.paintBackdrop();
    this.showIdle();
  }

  update(_time: number, delta: number) {
    if (!this.running) return;
    const dt = Math.min(delta, 40);
    this.elapsed += dt;
    if (this.mode === "runner") this.updateRunner(dt);
    if (this.mode === "catcher") this.updateCatcher(dt);
    if (this.mode === "memory") this.updateMemory();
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
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
    this.falling = [];
    this.cards = [];
    this.children.removeAll(true);
    this.paintBackdrop();
    this.scoreText = this.add.text(28, 22, "SCORE  0", { fontFamily: "Arial", fontSize: "20px", color: CREAM, fontStyle: "bold" });
    this.timerText = this.add.text(WIDTH - 28, 24, "", { fontFamily: "Arial", fontSize: "16px", color: MUTED }).setOrigin(1, 0);
    this.add.text(WIDTH / 2, 24, heroById(hero).name.toUpperCase(), { fontFamily: "Arial", fontSize: "13px", color: heroById(hero).color, fontStyle: "bold" }).setOrigin(0.5, 0);

    if (mode === "runner") this.setupRunner();
    else if (mode === "catcher") this.setupCatcher();
    else this.setupMemory();
  }

  private paintBackdrop() {
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, INK);
    for (let i = 0; i < 38; i += 1) {
      const x = (i * 193 + 37) % WIDTH;
      const y = (i * 79 + 21) % 310;
      this.add.circle(x, y, i % 5 === 0 ? 2 : 1, 0x636b8d, 0.55);
    }
  }

  private showIdle() {
    this.add.text(WIDTH / 2, HEIGHT / 2 - 22, "Pret·e a jouer ?", { fontFamily: "Arial", fontSize: "34px", color: CREAM, fontStyle: "bold" }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2 + 28, "Choisis un mini-jeu dans le menu pour commencer", { fontFamily: "Arial", fontSize: "17px", color: MUTED }).setOrigin(0.5);
  }

  private setupRunner() {
    this.add.rectangle(WIDTH / 2, 378, WIDTH, 5, 0x766aa8);
    this.player = this.add.circle(115, 350, 20, Number.parseInt(heroById(this.heroId).color.slice(1), 16));
    this.add.text(28, HEIGHT - 42, "ESPACE / clic pour sauter", { fontFamily: "Arial", fontSize: "14px", color: MUTED });
    this.add.text(625, HEIGHT - 42, "Evite les blocs !", { fontFamily: "Arial", fontSize: "14px", color: MUTED });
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
      const obstacle = this.add.rectangle(WIDTH + 25, 350, 24, 42 + Math.random() * 18, 0xff7c79);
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
    this.add.rectangle(WIDTH / 2, 394, WIDTH, 3, 0x4c5878);
    this.player = this.add.triangle(WIDTH / 2, 366, 0, 30, 25, -20, 50, 30, Number.parseInt(heroById(this.heroId).color.slice(1), 16));
    this.add.text(28, HEIGHT - 32, "← → ou A / D  •  souris / tactile pour bouger", { fontFamily: "Arial", fontSize: "14px", color: MUTED });
    this.timerText.setText("VIES  ♥ ♥ ♥" + (this.heroId === "bulle" ? " ♥" : ""));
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
      const body = isStar ? this.add.star(x, -25, 5, 8, 17, 0xffdf77) : this.add.triangle(x, -25, 0, 0, 24, 38, 48, 0, 0xff777f);
      this.falling.push({ body, kind: isStar ? "star" : "rock", speed: Phaser.Math.Between(160, 260) });
    }
    const radius = this.heroId === "moss" ? 53 : 36;
    this.falling = this.falling.filter((item) => {
      item.body.y += item.speed * dt / 1000;
      if (Phaser.Math.Distance.Between(item.body.x, item.body.y, this.player.x, this.player.y) < radius) {
        if (item.kind === "star") this.score += 10;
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
    const symbols = ["✦", "☾", "❀", "◆", "☀", "♫", "♥", "✿"];
    const deck = Phaser.Utils.Array.Shuffle([...symbols, ...symbols]);
    const width = 74;
    const gap = 14;
    const startX = (WIDTH - (width * 4 + gap * 3)) / 2;
    const startY = 90;
    this.add.text(WIDTH / 2, HEIGHT - 24, "Trouve les 8 paires avant la fin du temps !", { fontFamily: "Arial", fontSize: "14px", color: MUTED }).setOrigin(0.5);
    this.timerText.setText("TEMPS  45");
    this.cards = deck.map((value, index) => {
      const col = index % 4;
      const row = Math.floor(index / 4);
      const x = startX + col * (width + gap);
      const y = startY + row * (width + gap);
      const back = this.add.rectangle(x + width / 2, y + width / 2, width, width, 0x34304f).setStrokeStyle(2, 0x8474ba).setInteractive({ useHandCursor: true });
      const face = this.add.text(x + width / 2, y + width / 2, value, { fontFamily: "Arial", fontSize: "31px", color: CREAM }).setOrigin(0.5).setVisible(false);
      back.on("pointerdown", () => this.flipCard(index));
      return { back, face, value, matched: false };
    });
  }

  private flipCard(index: number) {
    const card = this.cards[index];
    if (!this.running || this.locked || card.matched || index === this.firstCard) return;
    card.back.setFillStyle(0x7569a6);
    card.face.setVisible(true);
    if (this.firstCard === -1) {
      this.firstCard = index;
      return;
    }
    const first = this.cards[this.firstCard];
    if (first.value === card.value) {
      first.matched = true;
      card.matched = true;
      this.matches += 1;
      this.score += this.heroId === "pixel" ? 30 : 20;
      this.updateScore();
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
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, INK, 0.84);
    this.add.text(WIDTH / 2, HEIGHT / 2 - 24, "Bien joue !", { fontFamily: "Arial", fontSize: "36px", color: CREAM, fontStyle: "bold" }).setOrigin(0.5);
    this.add.text(WIDTH / 2, HEIGHT / 2 + 24, `${this.score} points  •  des etoiles pour ta prochaine invocation`, { fontFamily: "Arial", fontSize: "16px", color: MUTED }).setOrigin(0.5);
  }
}
