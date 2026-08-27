import Phaser from 'phaser';
import { AvatarState, DevSnapshot } from '@mario-office/shared';

const STATE_EMOJI: Record<AvatarState, string> = {
  away: '💤',
  idle: '☕',
  focused: '👀',
  thinking: '🤔',
  editing: '🔨',
  testing: '🧪',
  blocked: '⛔',
  celebrating: '🎉',
};

// classic SMB1 palette
const BRICK = 0xc84c0c;
const BRICK_DARK = 0x883000;
const FLOOR = 0xe8d0a0;
const FLOOR_DARK = 0xd8b878;
const PIPE = 0x00a800;
const PIPE_LIGHT = 0x80d010;
const QBLOCK = 0xfac000;
const QBLOCK_DARK = 0xe45c10;
const SKIN = 0xffccc5;
const OVERALLS = 0x0038f8;

const DEV_COLORS = [0x00a800, 0xf83800, 0xf878f8, 0x00b8f8, 0xfac000, 0x8c30f8];

export const VIEW_W = 960;
export const VIEW_H = 540;

// one fixed room — walls all around, camera never moves
const WALL = 32;
const INNER = { left: WALL + 16, right: VIEW_W - WALL - 16, top: WALL + 28, bottom: VIEW_H - WALL - 16 };

const PIXEL_FONT = '"Press Start 2P", monospace';

interface Entry {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  emoji: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  bubble: Phaser.GameObjects.Container;
  bubbleText: Phaser.GameObjects.Text;
  bubbleBg: Phaser.GameObjects.Graphics;
  bubbleTimer?: Phaser.Time.TimerEvent;
  seat: { x: number; y: number };
  target: { x: number; y: number };
  frames: [string, string];
  lastFeed: string;
  snapshot: DevSnapshot;
}

export class OfficeScene extends Phaser.Scene {
  private entries = new Map<string, Entry>();
  private latest: DevSnapshot[] = [];
  private ready = false;

  private player!: Phaser.Physics.Arcade.Sprite;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<string, Phaser.Input.Keyboard.Key>;
  private blocks: { img: Phaser.GameObjects.Image; used: boolean }[] = [];
  private coins = 0;
  private hud!: Phaser.GameObjects.Text;
  private walkClock = 0;
  private walkFrame = 0;

  constructor() {
    super({ key: 'office' });
  }

  setDevs(devs: DevSnapshot[]) {
    this.latest = devs;
  }

  create() {
    this.makeTextures();

    // player first — room walls and desks attach colliders to it
    const playerName =
      new URLSearchParams(location.search).get('player')?.toUpperCase() ?? 'YOU';
    this.player = this.physics.add.sprite(VIEW_W / 2, INNER.bottom - 30, 'player-0').setScale(2);
    this.player.body!.setSize(12, 12).setOffset(2, 4);
    this.physics.world.setBounds(
      INNER.left - 10,
      INNER.top - 10,
      INNER.right - INNER.left + 20,
      INNER.bottom - INNER.top + 20,
    );
    this.player.setCollideWorldBounds(true);

    this.buildRoom();
    const tag = this.add
      .text(0, 0, playerName, { fontSize: '8px', fontFamily: PIXEL_FONT, color: '#ffffff' })
      .setOrigin(0.5)
      .setShadow(1, 1, '#000000', 0)
      .setDepth(10_000);
    this.events.on('postupdate', () => {
      tag.setPosition(this.player.x, this.player.y - 28);
      this.player.setDepth(this.player.y);
    });

    this.spawnCoins();

    this.cursors = this.input.keyboard!.createCursorKeys();
    this.wasd = this.input.keyboard!.addKeys('W,A,S,D') as any;

    this.hud = this.add
      .text(12, 9, '', { fontSize: '10px', fontFamily: PIXEL_FONT, color: '#ffffff' })
      .setShadow(2, 2, '#000000', 0)
      .setDepth(10_001);
    this.add.image(216, 15, 'coin').setScale(1.4).setDepth(10_001);
    this.updateHud();
    this.add
      .text(12, VIEW_H - 22, '↑↓←→ MOVE   SPACE BONK', {
        fontSize: '8px',
        fontFamily: PIXEL_FONT,
        color: '#ffffff',
      })
      .setAlpha(0.8)
      .setDepth(10_001);

    this.ready = true;
  }

  update(_time: number, delta: number) {
    if (!this.ready) return;
    this.walkClock += delta;
    if (this.walkClock > 140) {
      this.walkClock = 0;
      this.walkFrame = 1 - this.walkFrame;
    }
    this.controlPlayer();
    this.sync();
    for (const e of this.entries.values()) this.moveDev(e, delta);
  }

  // ---------- the room ----------

  private buildRoom() {
    this.add.tileSprite(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 'floor');

    // brick wall band, with static bodies so the player can't leave
    const walls = [
      this.add.tileSprite(VIEW_W / 2, WALL / 2, VIEW_W, WALL, 'brick'),
      this.add.tileSprite(VIEW_W / 2, VIEW_H - WALL / 2, VIEW_W, WALL, 'brick'),
      this.add.tileSprite(WALL / 2, VIEW_H / 2, WALL, VIEW_H, 'brick'),
      this.add.tileSprite(VIEW_W - WALL / 2, VIEW_H / 2, WALL, VIEW_H, 'brick'),
    ];
    for (const w of walls) {
      this.physics.add.existing(w, true);
      this.physics.add.collider(this.player, w);
    }

    // rug in the middle of the room
    const rug = this.add.graphics().setDepth(1);
    rug.fillStyle(0xb03030, 0.9);
    rug.fillRoundedRect(VIEW_W / 2 - 110, VIEW_H / 2 - 60, 220, 120, 10);
    rug.fillStyle(0xd05050, 0.9);
    rug.fillRoundedRect(VIEW_W / 2 - 90, VIEW_H / 2 - 44, 180, 88, 8);

    // corner pipe-plants + a cloud "painting" on the wall
    this.add.image(WALL + 26, WALL + 30, 'pipe').setScale(1.4).setDepth(WALL + 30);
    this.add.image(VIEW_W - WALL - 26, WALL + 30, 'pipe').setScale(1.4).setDepth(WALL + 30);
    this.add.image(VIEW_W / 2, WALL / 2 + 2, 'cloud').setScale(1.2).setDepth(2);

    // wall-mounted ? blocks — SPACE near one to bonk it
    for (const x of [200, 480, 760]) {
      const img = this.add.image(x, WALL + 14, 'qblock').setScale(2).setDepth(WALL + 14);
      this.blocks.push({ img, used: false });
    }
  }

  private deskSlot(i: number) {
    const cols = 4;
    const col = i % cols;
    const row = Math.floor(i / cols) % 3;
    return { x: 168 + col * 208, y: 140 + row * 150 };
  }

  // ---------- player ----------

  private controlPlayer() {
    const left = this.cursors.left.isDown || this.wasd.A?.isDown;
    const right = this.cursors.right.isDown || this.wasd.D?.isDown;
    const up = this.cursors.up.isDown || this.wasd.W?.isDown;
    const down = this.cursors.down.isDown || this.wasd.S?.isDown;

    const speed = 190;
    const vx = (right ? speed : 0) - (left ? speed : 0);
    const vy = (down ? speed : 0) - (up ? speed : 0);
    this.player.setVelocity(vx, vy);
    if (vx !== 0) this.player.setFlipX(vx < 0);
    this.player.setTexture(vx || vy ? `player-${this.walkFrame}` : 'player-0');

    if (Phaser.Input.Keyboard.JustDown(this.cursors.space)) this.tryBonk();
  }

  private tryBonk() {
    for (const b of this.blocks) {
      if (b.used) continue;
      const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, b.img.x, b.img.y);
      if (dist > 90) continue;
      b.used = true;
      b.img.setTexture('qblock-used');
      this.coins++;
      this.updateHud();
      const coin = this.add.image(b.img.x, b.img.y - 14, 'coin').setScale(2).setDepth(9000);
      this.tweens.add({
        targets: coin,
        y: b.img.y - 54,
        alpha: 0,
        duration: 450,
        onComplete: () => coin.destroy(),
      });
      this.tweens.add({ targets: b.img, y: b.img.y - 5, duration: 70, yoyo: true });
      // the block refills after a while so the demo never runs dry
      this.time.delayedCall(15_000, () => {
        b.used = false;
        b.img.setTexture('qblock');
      });
      return;
    }
  }

  private spawnCoins() {
    const group = this.physics.add.staticGroup();
    for (let i = 0; i < 5; i++) {
      const { x, y } = this.randomFloorSpot();
      group.create(x, y, 'coin').setScale(1.6).setDepth(2).refreshBody();
    }
    this.physics.add.overlap(this.player, group, (_p, c) => {
      const coin = c as Phaser.Physics.Arcade.Image;
      if (!coin.active) return;
      coin.disableBody(true, true);
      this.coins++;
      this.updateHud();
      this.time.delayedCall(10_000, () => {
        const { x, y } = this.randomFloorSpot();
        coin.enableBody(true, x, y, true, true);
        coin.refreshBody();
      });
    });
  }

  private randomFloorSpot() {
    return {
      x: Phaser.Math.Between(INNER.left + 30, INNER.right - 30),
      y: Phaser.Math.Between(INNER.top + 40, INNER.bottom - 30),
    };
  }

  private updateHud() {
    this.hud.setText(`MARIO OFFICE      ×${String(this.coins).padStart(2, '0')}`);
  }

  // ---------- live devs ----------

  private sync() {
    this.latest.forEach((snap, i) => {
      let e = this.entries.get(snap.dev);
      if (!e) e = this.spawn(snap, i);
      e.snapshot = snap;

      e.emoji.setText(STATE_EMOJI[snap.state] ?? '☕');
      e.root.setAlpha(snap.state === 'away' ? 0.4 : 1);
      // demo avatars carry no dollar figure — they only act, never spend
      e.name.setText(snap.demo ? snap.dev : `${snap.dev} $${snap.today.cost.toFixed(2)}`);

      const feed = snap.feed[snap.feed.length - 1] ?? '';
      if (feed && feed !== e.lastFeed) {
        e.lastFeed = feed;
        this.showBubble(e, feed.replace(/^\[\d\d:\d\d\]\s*/, ''));
      }
    });
  }

  private spawn(snap: DevSnapshot, i: number): Entry {
    const slot = this.deskSlot(i);
    this.drawDesk(slot.x, slot.y);
    const seat = { x: slot.x, y: slot.y + 40 };

    const key = `dev${i % DEV_COLORS.length}`;
    if (!this.textures.exists(`${key}-0`)) {
      this.makePlumber(`${key}-0`, DEV_COLORS[i % DEV_COLORS.length], 0);
      this.makePlumber(`${key}-1`, DEV_COLORS[i % DEV_COLORS.length], 1);
    }

    const body = this.add.image(0, 0, `${key}-0`).setScale(2);
    const emoji = this.add.text(0, -34, '☕', { fontSize: '16px' }).setOrigin(0.5);
    const name = this.add
      .text(0, 26, snap.dev, { fontSize: '8px', fontFamily: PIXEL_FONT, color: '#ffffff' })
      .setOrigin(0.5)
      .setShadow(1, 1, '#000000', 0);

    const bubbleBg = this.add.graphics();
    const bubbleText = this.add
      .text(0, 0, '', {
        fontSize: '8px',
        fontFamily: PIXEL_FONT,
        color: '#0f172a',
        wordWrap: { width: 150 },
        lineSpacing: 3,
      })
      .setOrigin(0.5);
    const bubble = this.add.container(0, -70, [bubbleBg, bubbleText]).setVisible(false);

    const root = this.add.container(seat.x, seat.y, [body, emoji, name, bubble]);

    const e: Entry = {
      root,
      body,
      emoji,
      name,
      bubble,
      bubbleText,
      bubbleBg,
      seat,
      target: { ...seat },
      frames: [`${key}-0`, `${key}-1`],
      lastFeed: '',
      snapshot: snap,
    };
    this.entries.set(snap.dev, e);
    return e;
  }

  private moveDev(e: Entry, delta: number) {
    const s = e.snapshot;
    const active = s.state !== 'away' && s.state !== 'idle' && s.state !== 'blocked';
    if (!active) e.target = { ...e.seat };

    const dx = e.target.x - e.root.x;
    const dy = e.target.y - e.root.y;
    const dist = Math.hypot(dx, dy);
    e.root.setDepth(e.root.y);

    if (dist < 4) {
      if (active) {
        // wander around the desk; busier devs pace further and faster
        const r = 45 + Math.min(55, s.intensity * 30);
        e.target = {
          x: Phaser.Math.Clamp(e.seat.x + (Math.random() * 2 - 1) * r, INNER.left + 20, INNER.right - 20),
          y: Phaser.Math.Clamp(e.seat.y + (Math.random() * 2 - 1) * r * 0.7, INNER.top + 30, INNER.bottom - 20),
        };
      }
      e.body.setTexture(e.frames[0]);
      return;
    }
    const speed = 30 + Math.min(120, s.intensity * 60);
    const step = Math.min((speed * delta) / 1000, dist);
    e.root.x += (dx / dist) * step;
    e.root.y += (dy / dist) * step;
    e.body.setFlipX(dx < 0);
    e.body.setTexture(e.frames[this.walkFrame]);
  }

  private showBubble(e: Entry, text: string) {
    e.bubbleText.setText(text.slice(0, 80));
    const b = e.bubbleText.getBounds();
    const w = Math.min(170, b.width + 14);
    const h = b.height + 12;
    e.bubbleBg.clear();
    e.bubbleBg.fillStyle(0xffffff);
    e.bubbleBg.fillRoundedRect(-w / 2, -h / 2, w, h, 4);
    e.bubbleBg.fillTriangle(-5, h / 2, 5, h / 2, 0, h / 2 + 7);
    e.bubble.setVisible(true);
    e.bubbleTimer?.remove();
    e.bubbleTimer = this.time.delayedCall(4000, () => e.bubble.setVisible(false));
  }

  private drawDesk(x: number, y: number) {
    // top-down desk with a monitor, solid so the player walks around it
    const desk = this.add.image(x, y, 'desk').setScale(2).setDepth(y);
    this.physics.add.existing(desk, true);
    (desk.body as Phaser.Physics.Arcade.StaticBody).setSize(88, 40);
    this.physics.add.collider(this.player, desk);
  }

  // ---------- textures ----------

  private g() {
    return this.add.graphics();
  }

  private makeTextures() {
    this.makeFloor();
    this.makeBrick();
    this.makeDesk();
    this.makeQBlock();
    this.makeUsedBlock();
    this.makePipePlant();
    this.makeCloud();
    this.makeCoin();
    this.makePlumber('player-0', 0xf83800, 0);
    this.makePlumber('player-1', 0xf83800, 1);
  }

  private makeFloor() {
    const g = this.g();
    g.fillStyle(FLOOR);
    g.fillRect(0, 0, 32, 32);
    g.fillStyle(FLOOR_DARK);
    g.fillRect(0, 0, 16, 16);
    g.fillRect(16, 16, 16, 16);
    g.generateTexture('floor', 32, 32);
    g.destroy();
  }

  private makeBrick() {
    const g = this.g();
    g.fillStyle(BRICK);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(BRICK_DARK);
    g.fillRect(0, 7, 16, 1);
    g.fillRect(0, 15, 16, 1);
    g.fillRect(7, 0, 1, 7);
    g.fillRect(3, 8, 1, 7);
    g.fillRect(11, 8, 1, 7);
    g.generateTexture('brick', 16, 16);
    g.destroy();
  }

  private makeDesk() {
    const g = this.g();
    g.fillStyle(0x6d4c41);
    g.fillRect(0, 4, 44, 20); // desktop
    g.fillStyle(0x4e342e);
    g.fillRect(0, 22, 44, 2); // front edge
    g.fillStyle(0x263238);
    g.fillRect(15, 0, 14, 10); // monitor
    g.fillStyle(0x80deea);
    g.fillRect(16, 1, 12, 7); // screen
    g.generateTexture('desk', 44, 24);
    g.destroy();
  }

  private makeQBlock() {
    const g = this.g();
    g.fillStyle(QBLOCK);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(QBLOCK_DARK);
    g.fillRect(0, 0, 16, 1);
    g.fillRect(0, 15, 16, 1);
    g.fillRect(0, 0, 1, 16);
    g.fillRect(15, 0, 1, 16);
    g.fillRect(1, 1, 2, 2);
    g.fillRect(13, 1, 2, 2);
    g.fillRect(1, 13, 2, 2);
    g.fillRect(13, 13, 2, 2);
    g.fillStyle(0xffffff);
    g.fillRect(5, 3, 6, 2);
    g.fillRect(9, 5, 2, 2);
    g.fillRect(7, 7, 3, 2);
    g.fillRect(7, 12, 2, 2);
    g.generateTexture('qblock', 16, 16);
    g.destroy();
  }

  private makeUsedBlock() {
    const g = this.g();
    g.fillStyle(0x885818);
    g.fillRect(0, 0, 16, 16);
    g.fillStyle(0x5c3c10);
    g.fillRect(1, 1, 2, 2);
    g.fillRect(13, 1, 2, 2);
    g.fillRect(1, 13, 2, 2);
    g.fillRect(13, 13, 2, 2);
    g.generateTexture('qblock-used', 16, 16);
    g.destroy();
  }

  // short pipe with a leafy plant — office decor, Mushroom Kingdom style
  private makePipePlant() {
    const g = this.g();
    g.fillStyle(0x00d800);
    g.fillCircle(10, 6, 6);
    g.fillCircle(22, 6, 6);
    g.fillCircle(16, 4, 6);
    g.fillStyle(PIPE);
    g.fillRect(2, 12, 28, 8);
    g.fillRect(5, 20, 22, 16);
    g.fillStyle(PIPE_LIGHT);
    g.fillRect(4, 13, 4, 6);
    g.fillRect(8, 21, 4, 14);
    g.generateTexture('pipe', 32, 36);
    g.destroy();
  }

  private makeCloud() {
    const g = this.g();
    g.fillStyle(0xffffff);
    g.fillCircle(12, 14, 9);
    g.fillCircle(24, 10, 11);
    g.fillCircle(37, 14, 9);
    g.fillRect(10, 14, 30, 8);
    g.generateTexture('cloud', 48, 24);
    g.destroy();
  }

  private makeCoin() {
    const g = this.g();
    g.fillStyle(QBLOCK);
    g.fillEllipse(6, 8, 10, 14);
    g.fillStyle(QBLOCK_DARK);
    g.fillEllipse(6, 8, 4, 9);
    g.generateTexture('coin', 12, 16);
    g.destroy();
  }

  // 16x16 SMB-style plumber, cap/shirt in `color`; frame 1 = legs apart
  private makePlumber(key: string, color: number, frame: 0 | 1) {
    const g = this.g();
    const hair = 0x503000;
    const shoes = 0x883000;
    g.fillStyle(color);
    g.fillRect(4, 0, 8, 2);
    g.fillRect(3, 2, 11, 1);
    g.fillStyle(SKIN);
    g.fillRect(4, 3, 8, 4);
    g.fillStyle(hair);
    g.fillRect(3, 3, 1, 3);
    g.fillRect(5, 6, 6, 1);
    g.fillStyle(color);
    g.fillRect(3, 7, 10, 3);
    g.fillStyle(SKIN);
    g.fillRect(1, 8, 2, 3);
    g.fillRect(13, 8, 2, 3);
    g.fillStyle(OVERALLS);
    g.fillRect(4, 10, 8, 3);
    g.fillRect(5, 8, 1, 2);
    g.fillRect(10, 8, 1, 2);
    g.fillStyle(QBLOCK);
    g.fillRect(5, 10, 1, 1);
    g.fillRect(10, 10, 1, 1);
    if (frame === 0) {
      g.fillStyle(OVERALLS);
      g.fillRect(5, 13, 2, 2);
      g.fillRect(9, 13, 2, 2);
      g.fillStyle(shoes);
      g.fillRect(4, 15, 3, 1);
      g.fillRect(9, 15, 3, 1);
    } else {
      g.fillStyle(OVERALLS);
      g.fillRect(3, 13, 2, 2);
      g.fillRect(11, 13, 2, 2);
      g.fillStyle(shoes);
      g.fillRect(2, 15, 3, 1);
      g.fillRect(11, 15, 3, 1);
    }
    g.generateTexture(key, 16, 16);
    g.destroy();
  }
}
