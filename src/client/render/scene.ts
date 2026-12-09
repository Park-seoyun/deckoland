// The Phaser scene: painted terrain, depth-sorted actors, the zoom into the home cutaway,
// and the per-frame simulation step (movement, camera, effects). HUD lives in the DOM.
import Phaser from 'phaser';
import { ORCHARD_SOURCE, scenery } from '../../shared/scenery';
import { type Point, villageMap } from '../../shared/village';
import type { Game } from '../app';
import type { Input } from '../ui/input';
import { isWater } from '../world';
import { type ActorView, actorTexture, buildActorArt, facingFor } from './actor-art';
import { DESK_FRAME, frameFor, IMAGES, type ImageKey, SPRITES } from './atlas';
import { GardenPainter } from './garden';
import type { PropsPainter } from './props';
import type { Atmosphere, Sky } from './weather';

export interface Client {
  game: Game;
  painter: PropsPainter;
  atmosphere: Atmosphere;
  input: Input;
  /** Throttled DOM refresh; also runs the periodic server sync. */
  refreshHud(now: number, sky: Sky): void;
}

interface Actor {
  shadow: Phaser.GameObjects.Image;
  image: Phaser.GameObjects.Image;
  hat: Phaser.GameObjects.Image;
  view: ActorView;
  left: boolean;
  stride: number;
  turn: string;
  turnDistance: number;
}

type SourceImage = HTMLImageElement | HTMLCanvasElement | ImageBitmap;

const SPEED = 184;
const FOCUS_DEPTH = 6000;

export class VillageScene extends Phaser.Scene {
  private readonly client: Client;
  private vw = 1;
  private vh = 1;
  /** Current camera zoom: the base fit, pushed toward the home cutaway while focusing. */
  zoom = 1;
  focusMix = 0;
  private cam: Point = { x: 0, y: 0 };
  private images: Partial<Record<ImageKey, SourceImage>> = {};
  private actors = new Map<string, Actor>();
  private roomLayers: Phaser.GameObjects.Image[][] = [];
  private last = performance.now();
  private hudAt = 0;
  private starting = true;
  private travel: Point = { x: 0, y: 0 };
  private hover: { screen: Point; at: number } | null = null;
  private snapView = false;
  private density = 1;
  private garden!: GardenPainter;
  private decorations: Phaser.GameObjects.Image[] = [];

  constructor(client: Client) {
    super({ key: 'village' });
    this.client = client;
  }

  get view() {
    return {
      vw: this.vw,
      vh: this.vh,
      scale: this.zoom,
      cam: this.cam,
      focusMix: this.focusMix,
      quiet: this.quiet(),
    };
  }

  private get app(): Game {
    return this.client.game;
  }

  private quiet(): boolean {
    return this.app.state.lowMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  preload(): void {
    for (const [key, url] of Object.entries(IMAGES)) this.load.image(key, url);
  }

  /** Which renderer is active (the visible world currently uses Canvas). */
  rendererName(): 'webgl' | 'canvas' | 'other' {
    const type = this.game.config.renderType;
    return type === Phaser.WEBGL ? 'webgl' : type === Phaser.CANVAS ? 'canvas' : 'other';
  }

  /** Source sizes of the loaded images, for checks that every asset really loaded. */
  imageSizes(): Record<string, { w: number; h: number }> {
    const out: Record<string, { w: number; h: number }> = {};
    for (const key of Object.keys(IMAGES) as ImageKey[]) {
      const source = this.textures.get(key).getSourceImage() as SourceImage;
      out[key] = { w: source.width, h: source.height };
    }
    return out;
  }

  create(): void {
    const game = this.app;
    const xMin = villageMap.bounds.x;
    const height = villageMap.height;
    for (const key of Object.keys(IMAGES) as ImageKey[])
      this.images[key] = this.textures.get(key).getSourceImage() as SourceImage;
    this.client.painter.setImages(this.images as Record<string, SourceImage>);
    buildActorArt(this.textures, this.images);
    this.buildStamps();

    this.add.image(villageMap.images.terrain.x, villageMap.images.terrain.y, 'terrain').setOrigin(0).setDepth(-9999);

    // The orchard strip west of the village: stretched to the world height and faded into the terrain on its right edge.
    const fade = villageMap.images.west.fade;
    const westWidth = -xMin + fade;
    const westTile = this.textures.createCanvas('west-tile', westWidth, height)!;
    const g = westTile.getContext();
    const west = this.images.west!;
    const edge = west.width * ORCHARD_SOURCE.seam;
    const stretched = -xMin * ORCHARD_SOURCE.seam;
    g.imageSmoothingQuality = 'high';
    g.drawImage(west, 0, 0, edge, west.height, 0, 0, stretched, height);
    g.drawImage(west, edge, 0, west.width - edge, west.height, stretched, 0, westWidth - stretched, height);
    const blend = g.createLinearGradient(-xMin, 0, westWidth, 0);
    blend.addColorStop(0, '#ffffffff');
    blend.addColorStop(1, '#ffffff00');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = blend;
    g.fillRect(0, 0, westWidth, height);
    westTile.refresh();
    this.add.image(xMin, villageMap.images.west.y, 'west-tile').setOrigin(0).setDepth(-9997);

    // Porches, bridge rails and other scenery that actors can walk behind.
    for (const [i, front] of villageMap.fronts.entries())
      this.paintFace(front.polygon, front.depth, `front-${i}`, this.images.terrain!, villageMap.images.terrain);
    for (const prop of scenery) {
      const west = prop.image === 'west-tile';
      this.paintFace(
        prop.polygon,
        prop.depth,
        prop.name,
        west ? westTile.canvas : this.images.terrain!,
        west ? villageMap.images.west : villageMap.images.terrain,
      );
    }

    this.garden = new GardenPainter(this);
    this.game.canvas.tabIndex = 0;
    this.game.canvas.setAttribute('aria-label', '덱코랜드. 방향키로 걷고 E 키로 행동합니다.');
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if ((pointer.event && (pointer.event as MouseEvent).button > 0) || pointer.rightButtonDown()) return;
      this.game.canvas.focus({ preventScroll: true });
      this.tap({
        x: this.cam.x + pointer.x / (this.zoom * this.density),
        y: this.cam.y + pointer.y / (this.zoom * this.density),
      });
    });
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (pointer.wasTouch) return;
      this.hover = { screen: { x: pointer.x, y: pointer.y }, at: this.app.t };
    });
    this.textures.get('cutaway').add('desk', 0, ...DESK_FRAME);
    this.buildRooms();
    this.resize();
    const observer = new ResizeObserver(this.resize);
    observer.observe(document.getElementById('stage')!);
    window.addEventListener('resize', this.resize);
    this.events.once('shutdown', () => {
      observer.disconnect();
      window.removeEventListener('resize', this.resize);
    });
    document.getElementById('loading')!.hidden = true;
    game.notice('풀을 눌러 뽑고, 괭이로 빈 땅을 일궈 봐.');
  }

  enter(): void {
    this.snapView = true;
    if (!this.quiet()) this.cameras.main.fadeIn(420, 45, 62, 35);
    this.game.canvas.focus({ preventScroll: true });
  }

  /** A tap on the ground: refuse other homes, water and locked spots, or walk there. */
  private tap(g: Point): void {
    const game = this.app;
    if (game.modal || game.state.start || game.arriving) return;
    if (game.tapLand(g)) return;
    for (const [i, h] of villageMap.homes.entries()) {
      if (i !== game.slot && Math.hypot(h.door.x - g.x, h.door.y - g.y) < 27) {
        game.notice('다른 덱코의 집에는 들어갈 수 없어.');
        return;
      }
    }
    const spot = Object.keys(game.places)
      .filter((k) => k !== 'pot' || (game.state.bought && !game.state.potted))
      .find((k) => Math.hypot(game.places[k]!.x - g.x, game.places[k]!.y - g.y) < 26);
    if (!spot && isWater(g.x, g.y)) {
      game.notice('다리를 건너가면 돼.');
      return;
    }
    game.go(spot ? game.places[spot]! : g);
  }

  /** Copies a polygon of the painting into its own texture so it can sit in front of actors. */
  private paintFace(polygon: Point[], depth: number, key: string, source: CanvasImageSource, offset: Point): void {
    const xs = polygon.map((p) => p.x);
    const ys = polygon.map((p) => p.y);
    const minX = Math.floor(Math.min(...xs));
    const minY = Math.floor(Math.min(...ys));
    const maxX = Math.ceil(Math.max(...xs));
    const maxY = Math.ceil(Math.max(...ys));
    const texture = this.textures.createCanvas(key, maxX - minX, maxY - minY)!;
    const g = texture.getContext();
    g.beginPath();
    polygon.forEach(({ x, y }, i) => {
      if (i) g.lineTo(x - minX, y - minY);
      else g.moveTo(x - minX, y - minY);
    });
    g.closePath();
    g.clip();
    g.drawImage(source, offset.x - minX, offset.y - minY);
    texture.refresh();
    this.add.image(minX, minY, key).setOrigin(0).setDepth(depth);
  }

  private buildRooms(): void {
    const src = this.images.cutaway;
    if (!src?.width) return;
    const margin = 11;
    for (const room of villageMap.rooms) {
      const r = room.rect;
      const w = r.w + margin * 2;
      const h = r.h + margin * 2;
      const groundTexture = this.textures.createCanvas(`house-ground-${room.slot}`, w, h)!;
      const g = groundTexture.getContext();
      g.save();
      g.beginPath();
      room.wall.forEach(({ x, y }, j) => {
        if (j) g.lineTo(x - r.x + margin, y - r.y + margin);
        else g.moveTo(x - r.x + margin, y - r.y + margin);
      });
      g.closePath();
      g.shadowColor = '#b2ce66';
      g.shadowBlur = 10;
      g.fillStyle = '#b4cf65';
      g.fill();
      g.clip();
      g.shadowBlur = 0;
      const grass = g.createLinearGradient(0, 0, w, h);
      grass.addColorStop(0, '#a9ca60');
      grass.addColorStop(1, '#b9d46d');
      g.fillStyle = grass;
      g.fillRect(0, 0, w, h);
      g.restore();
      groundTexture.refresh();

      const ground = this.add
        .image(r.x - margin, r.y - margin, `house-ground-${room.slot}`)
        .setOrigin(0)
        .setDepth(FOCUS_DEPTH)
        .setVisible(false);
      const homeW = r.w + 16;
      const homeH = r.h + 18;
      const home = this.add
        .image(r.x - 8, r.y - 8, 'cutaway', '__BASE')
        .setOrigin(0)
        .setDisplaySize(homeW, homeH)
        .setDepth(FOCUS_DEPTH + 1)
        .setVisible(false);
      const desk = this.add
        .image(r.x, r.y, 'cutaway', 'desk')
        .setOrigin(0)
        .setDisplaySize((homeW * DESK_FRAME[2]) / src.width, (homeH * DESK_FRAME[3]) / src.height)
        .setPosition(r.x - 8 + (homeW * DESK_FRAME[0]) / src.width, r.y - 8 + (homeH * DESK_FRAME[1]) / src.height)
        .setDepth(FOCUS_DEPTH + 3)
        .setVisible(false);
      this.roomLayers.push([ground, home, desk]);
    }
  }

  private baseZoom(): number {
    return Math.max(
      this.vh / villageMap.height,
      this.vw / villageMap.width,
      Math.min(1.22, Math.max(0.77, this.vw / 1410)),
    );
  }

  resize = (): void => {
    const stage = document.getElementById('stage')!;
    const density = Math.max(1, Math.min(Math.round(devicePixelRatio || 1), 2));
    if (stage.clientWidth === this.vw && stage.clientHeight === this.vh && density === this.density) return;
    this.vw = stage.clientWidth;
    this.vh = stage.clientHeight;
    this.zoom = this.baseZoom();
    this.density = density;
    this.scale.resize(this.vw * density, this.vh * density);
    const world = this.game.canvas.getContext('2d');
    if (world) world.imageSmoothingQuality = 'high';
    const overlay = document.getElementById('props') as HTMLCanvasElement;
    overlay.width = this.vw * density;
    overlay.height = this.vh * density;
    const context = overlay.getContext('2d')!;
    context.setTransform(density, 0, 0, density, 0, 0);
    this.client.painter.setContext(context);
  };

  private buildStamps(): void {
    const texture = this.textures.createCanvas('contact-shadow', 64, 32)!;
    const g = texture.getContext();
    g.save();
    g.translate(32, 16);
    g.scale(1, 0.5);
    const ink = g.createRadialGradient(0, 0, 3, 0, 0, 32);
    ink.addColorStop(0, '#42442d78');
    ink.addColorStop(0.48, '#45503350');
    ink.addColorStop(1, '#45503300');
    g.fillStyle = ink;
    g.fillRect(-32, -32, 64, 64);
    g.restore();
    texture.refresh();
    for (const key of ['seed', 'ripe', 'weed', 'planter', 'lamp', 'leaf', 'flower', 'glasses']) {
      const stamp = this.textures.createCanvas(`stamp-${key}`, 128, 128)!;
      const ctx = stamp.getContext();
      ctx.scale(2, 2);
      this.client.painter.stamp(ctx, key, 32, ['leaf', 'flower', 'glasses'].includes(key) ? 32 : 48);
      stamp.refresh();
    }
    this.decorations = villageMap.homes.map(({ decor: { x, y } }) =>
      this.add.image(x, y, 'stamp-planter').setOrigin(0.5, 0.75).setDisplaySize(64, 64).setDepth(y),
    );
  }

  private actor(id: string): Actor {
    let a = this.actors.get(id);
    if (!a) {
      const shadow = this.add.image(0, 0, 'contact-shadow');
      const image = this.add.image(0, 0, 'actor-red', actorTexture('red', 'front'));
      const hat = this.add.image(0, 0, 'stamp-leaf').setDisplaySize(64, 64);
      a = { shadow, image, hat, view: 'front', left: false, stride: 0, turn: '', turnDistance: 0 };
      this.actors.set(id, a);
    }
    return a;
  }

  private showActor(id: string, x: number, y: number, kind: string, step: Point, accessory = 'none', rest = 0): void {
    const a = this.actor(id);
    const key = frameFor(kind);
    const s = SPRITES[key]!;
    const distance = Math.hypot(step.x, step.y);
    // Use travel, not input: when sliding along a wall, face the direction the feet can actually go.
    if (distance > 0.08) {
      const face = facingFor(step.x, step.y);
      const key = `${face.view}:${face.left}`;
      a.turnDistance = a.turn === key ? a.turnDistance + distance : distance;
      a.turn = key;
      if (a.turnDistance >= 4.5) {
        a.view = face.view;
        a.left = face.left;
      }
      a.stride += distance * 0.165;
    } else a.turnDistance = 0;
    const moving = this.quiet() ? 0 : Math.min(1, distance / 2);
    const sway = Math.sin(a.stride) * moving;
    const stepFrame = sway > 0.32 ? 1 : sway < -0.32 ? 2 : 0;
    const squash = Math.cos(a.stride * 2) * moving * 0.029 - rest * 0.045;
    const h = ((s.width * s.h) / s.w) * (1 + squash);
    a.shadow
      .setPosition(x, y - 2.2)
      .setDepth(y - 0.1)
      .setDisplaySize(s.width * 0.82, 15)
      .setVisible(true);
    a.image
      .setTexture(`actor-${key}`, actorTexture(key, a.view, stepFrame))
      .setOrigin(a.left ? 1 - s.foot : s.foot, s.sole)
      .setPosition(x, y)
      .setDepth(y)
      .setDisplaySize(s.width * (1 - squash), h)
      .setFlipX(a.left)
      .setRotation(sway * 0.023)
      .setVisible(true);
    const glasses = accessory === 'glasses';
    const hidden = glasses && (a.view === 'back' || a.view === 'back-quarter');
    const hatTexture = `stamp-${accessory}`;
    a.hat.setVisible(!hidden && accessory !== 'none' && this.textures.exists(hatTexture));
    if (a.hat.visible) {
      const turned = a.view === 'front' || a.view === 'back' ? 0 : a.left ? -1 : 1;
      const lift = glasses ? 0.69 : 0.93;
      a.hat
        .setTexture(hatTexture)
        .setPosition(x + h * (turned * (glasses ? 0.18 : 0.09) + sway * 0.02), y - h * lift)
        .setDisplaySize(glasses && a.view === 'side' ? 36 : 64, 64)
        .setDepth(y + 0.01)
        .setRotation(sway * 0.023);
    }
  }

  inspectPlayer() {
    const a = this.actors.get('player');
    if (!a) return null;
    return {
      view: a.view,
      left: a.left,
      y: a.image.y,
      shadowY: a.shadow.y,
      depth: a.image.depth,
      frame: a.image.frame.name,
    };
  }

  private hideActor(id: string): void {
    const a = this.actors.get(id);
    if (!a) return;
    a.shadow.setVisible(false);
    a.image.setVisible(false);
    a.hat.setVisible(false);
  }

  private move(dx: number, dy: number): void {
    const p = this.app.p;
    if (this.app.isClear(p.x + dx, p.y + dy)) {
      p.x += dx;
      p.y += dy;
    } else {
      if (this.app.isClear(p.x + dx, p.y)) p.x += dx;
      if (this.app.isClear(p.x, p.y + dy)) p.y += dy;
    }
  }

  override update(ms: number): void {
    const game = this.app;
    const input = this.client.input;
    if (game.modal || game.arriving) {
      input.keys.clear();
      game.route = [];
      game.target = null;
    }
    if (this.starting) {
      this.last = ms;
      this.starting = false;
    }
    const dt = Math.min(0.04, Math.max(0, (ms - this.last) / 1000));
    this.last = ms;
    game.t += dt;
    const before = { ...game.p };
    input.poll();

    for (const f of game.fx) f.life += dt;
    game.fx = game.fx.filter((f) => f.life < f.duration);

    if (!game.state.start && !game.arriving) {
      const right = +(input.keys.has('d') || input.keys.has('arrowright'));
      const left = +(input.keys.has('a') || input.keys.has('arrowleft'));
      const down = +(input.keys.has('s') || input.keys.has('arrowdown'));
      const up = +(input.keys.has('w') || input.keys.has('arrowup'));
      const ix = right - left;
      const iy = down - up;
      const axis = input.movePad ?? input.gamePad;
      const x = axis?.x ?? ix;
      const y = axis?.y ?? iy;
      let dx = x;
      let dy = y;
      const next = game.route[0];
      // Following a planned route: steer toward the next waypoint, stepping onto it when close.
      if (!x && !y && next) {
        dx = next.x - game.p.x;
        dy = next.y - game.p.y;
        if (Math.hypot(dx, dy) < SPEED * dt + 1.6) {
          if (game.isClear(next.x, next.y)) game.p = { ...next };
          game.route.shift();
          if (!game.route.length) {
            const done = game.target?.action ?? null;
            game.target = null;
            done?.();
          }
          dx = dy = 0;
          game.vx = game.vy = 0;
        }
      }
      const length = Math.hypot(dx, dy);
      if (length && next) {
        game.vx = (dx / length) * SPEED;
        game.vy = (dy / length) * SPEED;
      } else {
        const ease = Math.min(1, dt * (length ? 26 : 35));
        const throttle = axis ? Math.min(1, length) : 1;
        game.vx += ((length ? (dx / length) * SPEED * throttle : 0) - game.vx) * ease;
        game.vy += ((length ? (dy / length) * SPEED * throttle : 0) - game.vy) * ease;
      }
      if (!length && Math.hypot(game.vx, game.vy) < 9) game.vx = game.vy = 0;
      this.move(game.vx * dt, game.vy * dt);
    } else game.vx = game.vy = 0;

    this.travel = game.state.start ? { x: 0, y: 0 } : { x: game.p.x - before.x, y: game.p.y - before.y };
    game.walked = Math.hypot(this.travel.x, this.travel.y) > 0.4;
    if (game.walked) {
      const angle = Math.round(Math.atan2(this.travel.y, this.travel.x) / (Math.PI / 4)) * (Math.PI / 4);
      game.heading = { x: Math.cos(angle), y: Math.sin(angle) };
    }
    if (game.walked && game.t - game.lastStep > 0.23) {
      game.lastStep = game.t;
      game.sound.beep(125, 0.04);
    }

    // Camera: zoom into the home cutaway while focusing, otherwise follow the player.
    const quiet = this.quiet();
    const ease = quiet ? 1 : Math.min(1, dt * 5.6);
    const room = villageMap.rooms[game.slot] ?? villageMap.rooms[0]!;
    const focusing = Number(!!game.state.start);
    this.focusMix += (focusing - this.focusMix) * ease;
    if (Math.abs(focusing - this.focusMix) < 0.002) this.focusMix = focusing;
    const rest = this.baseZoom();
    const close = Math.min(
      3.1,
      Math.max(rest * 1.65, Math.min(this.vw / (room.rect.w * 1.45), this.vh / (room.rect.h * 1.53))),
    );
    this.zoom = rest + (close - rest) * this.focusMix;
    const centerX = game.p.x + (room.cx - game.p.x) * this.focusMix;
    const centerY = game.p.y + (room.cy - game.p.y) * this.focusMix;
    const { x: xMin } = villageMap.bounds;
    const width = villageMap.width;
    const height = villageMap.height;
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const aimX = clamp(centerX - (this.vw / this.zoom) * 0.5, xMin, Math.max(xMin, width - this.vw / this.zoom));
    const aimY = clamp(
      centerY - (this.vh / this.zoom) * (0.57 - 0.08 * this.focusMix),
      0,
      Math.max(0, height - this.vh / this.zoom),
    );
    const follow = quiet || this.snapView ? 1 : Math.min(1, dt * 8);
    this.snapView = false;
    this.cam.x += (aimX - this.cam.x) * follow;
    this.cam.y += (aimY - this.cam.y) * follow;
    this.cam.x = clamp(this.cam.x, xMin, Math.max(xMin, width - this.vw / this.zoom));
    this.cam.y = clamp(this.cam.y, 0, Math.max(0, height - this.vh / this.zoom));
    if (this.vw / this.zoom > width - xMin) this.cam.x = (width + xMin - this.vw / this.zoom) / 2;
    game.publish();

    const sky = this.client.atmosphere.tick(ms, {
      time: game.state.time,
      weather: game.state.weather,
      reducedMotion: quiet,
    });
    if (this.focusMix > 0.24) this.shieldRoom(room.rect.x, room.rect.y, room.rect.w, room.rect.h);

    if (ms - this.hudAt > 95) {
      this.hudAt = ms;
      game.sync();
      this.client.refreshHud(ms, sky);
    }
    this.paint(dt);
  }

  /** Cuts a soft hole in the weather overlay so rain and snow do not fall inside the focused room. */
  private shieldRoom(x: number, y: number, w: number, h: number): void {
    const canvas = document.getElementById('weather') as HTMLCanvasElement;
    const g = canvas.getContext('2d');
    if (!g) return;
    const d = canvas.width / Math.max(1, this.vw);
    g.save();
    g.setTransform(d, 0, 0, d, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    g.translate((x - this.cam.x + w * 0.51) * this.zoom, (y - this.cam.y + h * 0.59) * this.zoom);
    g.scale(w * 0.38 * this.zoom, h * 0.36 * this.zoom);
    const shield = g.createRadialGradient(0, 0, 0.28, 0, 0, 1);
    shield.addColorStop(0, '#ffffffea');
    shield.addColorStop(1, '#ffffff00');
    g.fillStyle = shield;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }

  private paint(dt: number): void {
    const game = this.app;
    this.cameras.main
      .setZoom(this.zoom * this.density)
      .centerOn(this.cam.x + this.vw / (2 * this.zoom), this.cam.y + this.vh / (2 * this.zoom));

    for (const [i, layers] of this.roomLayers.entries()) {
      const visible = this.focusMix > 0.12 && i === game.slot;
      for (const layer of layers)
        layer.setVisible(visible).setAlpha(layer === layers[0] ? 1 : Math.min(1, (this.focusMix - 0.12) * 5));
    }

    const hover = this.hover && !game.walked && game.t - this.hover.at < 2 ? this.hover.screen : null;
    this.garden.paint(
      game,
      hover
        ? {
            x: this.cam.x + hover.x / (this.zoom * this.density),
            y: this.cam.y + hover.y / (this.zoom * this.density),
          }
        : null,
    );
    for (const [i, decor] of this.decorations.entries()) {
      const mine = i === game.slot;
      const home = mine ? (game.draft ?? game.state) : game.worldState?.homes.find((h) => h.slot === i);
      const planter = home?.decor === 'planter' || (home && 'potted' in home && home.potted);
      decor.setVisible(!!(planter || home?.decor === 'lamp')).setTexture(planter ? 'stamp-planter' : 'stamp-lamp');
    }

    const kind = game.draft?.kind ?? game.state.kind;
    if (game.state.start) {
      this.hideActor('player');
      const room = villageMap.rooms[game.slot] ?? villageMap.rooms[0]!;
      const s = SPRITES[frameFor(kind)]!;
      const a = this.actor('working');
      const w = room.rect.w * 0.216;
      a.shadow.setVisible(false);
      a.hat.setVisible(false);
      a.image
        .setTexture(`actor-${frameFor(kind)}`, actorTexture(frameFor(kind), 'front'))
        .setOrigin(s.foot, s.sole)
        .setDepth(FOCUS_DEPTH + 2)
        .setPosition(room.rect.x + room.rect.w * 0.595, room.rect.y + room.rect.h * 0.71)
        .setDisplaySize(w, (w * s.h) / s.w)
        .setFlipX(false)
        .setRotation(0)
        .setVisible(this.focusMix > 0.19)
        .setAlpha(Math.min(1, Math.max(0, (this.focusMix - 0.19) * 5)));
    } else {
      this.hideActor('working');
      const rest = this.quiet() ? 0 : Math.max(0, 1 - (game.t - game.restAt) * 5);
      this.showActor(
        'player',
        game.p.x,
        game.p.y,
        kind,
        this.travel,
        game.draft?.accessory ?? game.state.accessory,
        rest,
      );
    }

    for (const npc of villageMap.npcs) {
      const x = npc.x + Math.sin(game.t * npc.speed * 1.8) * npc.amplitude;
      const before = npc.x + Math.sin((game.t - dt) * npc.speed * 1.8) * npc.amplitude;
      this.showActor(npc.name, x, npc.y, npc.kind, { x: x - before, y: 0 });
    }
    for (const id of this.actors.keys()) if (id.startsWith('peer:') && !game.peers.has(id.slice(5))) this.hideActor(id);
    for (const m of game.peers.values()) {
      if (m.busy || !Number.isFinite(m.x) || !Number.isFinite(m.y)) {
        this.hideActor(`peer:${m.id}`);
        continue;
      }
      const mx = m.x!;
      const my = m.y!;
      const a = m.drawX ?? mx;
      const b = m.drawY ?? my;
      const ease = 1 - Math.exp(-dt * 17);
      m.drawX = a + (mx - a) * ease;
      m.drawY = b + (my - b) * ease;
      this.showActor(`peer:${m.id}`, m.drawX, m.drawY, m.kind, { x: m.drawX - a, y: m.drawY - b }, m.accessory);
    }
    this.client.painter.paint(game, this.view);
  }
}
