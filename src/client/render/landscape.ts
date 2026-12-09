// A continuous tile floor, with independent water, bridges and buildings. The map's coordinates
// are the shared collision/save coordinates, not pixels in a background collage.
import type Phaser from 'phaser';
import type { Rect } from '../../shared/map';
import { scenery } from '../../shared/scenery';
import { villageMap } from '../../shared/village';
import { BRIDGE_LANDING } from '../../shared/walkable';

const TILE = 192;
const GROUND = -9999;
const DENSITY = 2;
export const MEADOW_TEXTURE = 'meadow-tile';

const ROOFS = {
  original: ['#65746b', '#4d5d58'],
  coral: ['#a77761', '#816054'],
  mint: ['#748a71', '#58705e'],
  blue: ['#637989', '#4d5e6c'],
  plum: ['#877486', '#6d5d70'],
} as const;
type Roof = keyof typeof ROOFS;
const roofing = (slot: number) => (['original', 'mint', 'coral', 'blue', 'blue'] as const)[slot] ?? 'original';
const roofKey = (slot: number, roof: Roof) => `building-${slot}-${roof}`;

function random(seed: number): number {
  const n = Math.sin(seed * 78.233 + 3.17) * 42523.71;
  return n - Math.floor(n);
}

function turfNoise(x: number, y: number, div: number, seed: number): number {
  const u = (x * div) / TILE;
  const v = (y * div) / TILE;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const sx = smooth(u - i);
  const sy = smooth(v - j);
  const sample = (a: number, b: number) => random(seed + (a % div) + (b % div) * div);
  const top = sample(i, j) * (1 - sx) + sample(i + 1, j) * sx;
  const bottom = sample(i, j + 1) * (1 - sx) + sample(i + 1, j + 1) * sx;
  return top * (1 - sy) + bottom * sy - 0.5;
}

function ell(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, ink: string | CanvasGradient) {
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function poly(g: CanvasRenderingContext2D, fill: string | CanvasGradient, p: readonly (readonly [number, number])[]) {
  g.fillStyle = fill;
  g.beginPath();
  for (const [i, [x, y]] of p.entries())
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  g.closePath();
  g.fill();
}

function softContact(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = '4d') {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gradient = g.createRadialGradient(0, 0, rx * 0.24, 0, 0, rx);
  gradient.addColorStop(0, `#384638${alpha}`);
  gradient.addColorStop(1, '#38463800');
  ell(g, 0, 0, rx, rx, gradient);
  g.restore();
}

interface Stamp extends Rect {
  key: string;
  depth: number;
}

/** Shared surface across all world positions, including negative x in the orchard. */
function meadow(textures: Phaser.Textures.TextureManager): HTMLCanvasElement {
  const texture = textures.createCanvas(MEADOW_TEXTURE, TILE, TILE)!;
  const g = texture.getContext();
  const field = g.createImageData(TILE, TILE);
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++) {
      const i = (y * TILE + x) * 4;
      const texture = turfNoise(x, y, 4, 83) * 2.1 + turfNoise(x, y, 15, 17) * 1.7;
      const grain = (random(i) - 0.5) * 4;
      field.data.set([164 + texture + grain, 181 + texture + grain, 125 + texture + grain * 0.8, 255], i);
    }
  g.putImageData(field, 0, 0);
  texture.refresh();
  return texture.canvas;
}

const riverLeft = Math.floor(Math.min(...villageMap.river.map(({ x }) => x)) - 17);
const riverRight = Math.ceil(Math.max(...villageMap.river.map(({ x }) => x)) + 17);
const riverBox = { x: riverLeft, y: 0, w: riverRight - riverLeft, h: villageMap.height };

function lineRiver(g: CanvasRenderingContext2D): void {
  const vertices = villageMap.river;
  g.beginPath();
  for (const [i, a] of vertices.entries()) {
    const before = vertices[(i - 1 + vertices.length) % vertices.length]!;
    const after = vertices[(i + 1) % vertices.length]!;
    const bend = a.y <= 0 || a.y >= villageMap.height ? 0 : 0.39;
    const x = a.x - riverLeft;
    const enterX = x + (before.x - a.x) * bend;
    const enterY = a.y + (before.y - a.y) * bend;
    if (!i) g.moveTo(enterX, enterY);
    else g.lineTo(enterX, enterY);
    g.quadraticCurveTo(x, a.y, x + (after.x - a.x) * bend, a.y + (after.y - a.y) * bend);
  }
  g.closePath();
}

function water(g: CanvasRenderingContext2D, w: number, h: number) {
  lineRiver(g);
  g.lineJoin = 'round';
  g.lineWidth = 20;
  g.strokeStyle = '#81906492';
  g.stroke();
  g.lineWidth = 12;
  g.strokeStyle = '#999171';
  g.stroke();
  const stream = g.createLinearGradient(w * 0.25, 0, w * 0.62, h);
  stream.addColorStop(0, '#78a4a8');
  stream.addColorStop(0.5, '#8bb1ac');
  stream.addColorStop(1, '#76a5a3');
  g.fillStyle = stream;
  g.fill();
  g.save();
  g.clip();
  g.lineWidth = 8;
  g.strokeStyle = '#557a7552';
  g.stroke();
  g.lineWidth = 1.3;
  g.lineCap = 'round';
  for (let i = 0; i < 104; i++) {
    const x = random(i * 7 + 2) * w;
    const y = random(i * 7 + 3) * h;
    const length = 7 + random(i * 7 + 4) * 18;
    g.strokeStyle = i % 3 ? '#d0dfd253' : '#546e784c';
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + length * 0.53, y - 2.6, x + length, y - 0.8);
    g.stroke();
  }
  for (const [x, y, r] of [
    [962, 80, 13],
    [889, 168, 15],
    [920, 331, 10],
    [909, 670, 13],
    [944, 817, 16],
  ] as const) {
    const px = x - riverLeft;
    ell(g, px, y + 3, r * 1.45, r * 0.48, '#b6ccc48b');
    poly(g, '#747d79', [
      [px - r, y + 2],
      [px - r * 0.72, y - 8],
      [px, y - 12],
      [px + r * 0.85, y - 5],
      [px + r, y + 2],
      [px, y + 6],
    ]);
    poly(g, '#a9aca2', [
      [px - r * 0.72, y - 8],
      [px, y - 12],
      [px + r * 0.85, y - 5],
      [px + 1, y],
      [px - r, y + 2],
    ]);
  }
  g.restore();
}

function walkway(g: CanvasRenderingContext2D, w: number, h: number) {
  g.fillStyle = '#465b5754';
  g.fillRect(3, 8, w - 4, h - 2);
  g.fillStyle = '#72634f';
  g.fillRect(1, 0, w - 2, h - 4);
  for (let x = 2, n = 0; x < w - 2; x += 14, n++) {
    const d = Math.floor(random(n + 14) * 17);
    g.fillStyle = `rgb(${164 + d},${138 + d},${106 + d})`;
    g.fillRect(x, 1, Math.min(13, w - 2 - x), h - 9);
    g.fillStyle = '#e4ceb647';
    g.fillRect(x + 2, 4, 1, h - 16);
  }
}

function railing(g: CanvasRenderingContext2D, w: number) {
  g.fillStyle = '#685d4d';
  g.fillRect(4, 10, w - 8, 7);
  g.fillStyle = '#a08869';
  g.fillRect(4, 9, w - 8, 3.5);
  for (let x = 4; x < w - 2; x += (w - 11) / 4) {
    g.fillStyle = '#705e4b';
    g.fillRect(x, 6, 6, 18);
    g.fillStyle = '#bdab89';
    g.fillRect(x, 5, 5, 3);
  }
}

/** Low cedar roofs, plaster walls and rectangular doors. No grass baked around their feet. */
function building(g: CanvasRenderingContext2D, w: number, h: number, doorMix: number, roof: Roof, shop: boolean) {
  g.save();
  g.scale(w / 190, h / 150);
  const [tile, shade] = ROOFS[roof];
  const door = Math.max(76, Math.min(140, 190 * doorMix));
  softContact(g, 93, 137, 94, 13, '44');
  poly(g, '#b4ada0', [
    [18, 78],
    [48, 55],
    [64, 80],
    [64, 135],
    [18, 119],
  ]);
  const plaster = g.createLinearGradient(0, 78, 0, 140);
  plaster.addColorStop(0, '#eee7d9');
  plaster.addColorStop(1, '#d6ccb8');
  poly(g, plaster, [
    [64, 76],
    [169, 69],
    [169, 127],
    [64, 135],
  ]);
  poly(g, '#978973', [
    [18, 115],
    [64, 131],
    [169, 123],
    [169, 129],
    [64, 137],
    [18, 121],
  ]);
  // Ridge, near plane, and eaves share vertices so the two roof surfaces read as one object.
  poly(g, '#758374', [
    [11, 72],
    [46, 28],
    [79, 74],
    [70, 82],
  ]);
  const pitch = g.createLinearGradient(0, 31, 0, 75);
  pitch.addColorStop(0, tile);
  pitch.addColorStop(1, shade);
  poly(g, pitch, [
    [46, 28],
    [148, 22],
    [181, 65],
    [79, 74],
  ]);
  poly(g, shade, [
    [11, 72],
    [70, 79],
    [79, 74],
    [181, 65],
    [178, 73],
    [80, 83],
    [70, 87],
    [11, 78],
  ]);
  g.save();
  g.beginPath();
  g.moveTo(46, 28);
  g.lineTo(148, 22);
  g.lineTo(181, 65);
  g.lineTo(79, 74);
  g.closePath();
  g.clip();
  for (const y of [37, 47, 57, 67]) {
    g.strokeStyle = '#16262130';
    g.lineWidth = 1.15;
    g.beginPath();
    g.moveTo(43, y);
    g.lineTo(180, y - 10);
    g.stroke();
  }
  g.restore();
  // The side wall faces the shadow; windows and a door carry the scale of the building.
  poly(g, '#586761', [
    [28, 97],
    [47, 103],
    [47, 117],
    [28, 111],
  ]);
  const win = door < 106 ? 132 : 72;
  g.fillStyle = '#8c7e68';
  g.fillRect(win - 2, 96, 30, 24);
  g.fillStyle = '#708a8a';
  g.fillRect(win, 98, 26, 20);
  g.fillStyle = '#a5bab5';
  g.fillRect(win + 2, 99, 22, 4);
  g.fillStyle = '#d3c7ad';
  g.fillRect(win + 12, 98, 2, 21);
  g.fillStyle = '#a18a70';
  g.fillRect(door - 17, 94, 34, 39);
  g.fillStyle = shop ? '#656e62' : '#8e765e';
  g.fillRect(door - 14, 96, 28, 37);
  if (shop) {
    g.fillStyle = '#d0c5ae';
    g.fillRect(door - 12, 100, 24, 14);
    g.fillStyle = '#6a7770';
    g.fillRect(door - 10, 102, 20, 10);
    g.fillStyle = '#e9e3cf';
    g.fillRect(door - 19, 85, 38, 10);
    g.fillStyle = '#485549';
    g.font = '650 7px system-ui';
    g.textAlign = 'center';
    g.fillText('상점', door, 92);
  }
  ell(g, door + 7, 118, 1.5, 1.5, '#dfc18b');
  poly(g, '#c6bcaa', [
    [door - 20, 132],
    [door + 20, 132],
    [door + 25, 141],
    [door - 25, 141],
  ]);
  g.restore();
}

function foliage(g: CanvasRenderingContext2D, w: number, h: number, tree: boolean, seed: number) {
  const cx = w / 2;
  const foot = h * 0.84;
  softContact(g, cx + w * 0.04, foot, w * 0.49, h * (tree ? 0.1 : 0.18), '4e');
  if (tree) {
    poly(g, '#776b55', [
      [cx - w * 0.1, foot],
      [cx - w * 0.046, foot - h * 0.29],
      [cx + w * 0.06, foot - h * 0.29],
      [cx + w * 0.11, foot],
      [cx + w * 0.045, foot + 2],
    ]);
    poly(g, '#9b896f', [
      [cx - w * 0.1, foot],
      [cx - w * 0.046, foot - h * 0.29],
      [cx, foot - h * 0.26],
      [cx - w * 0.024, foot],
    ]);
  }
  const count = tree ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const x = cx + (random(i * 7 + seed) - 0.5) * w * 0.43;
    const y = (tree ? 0.27 : 0.54) * h + (random(i * 7 + seed + 3) - 0.24) * h * (tree ? 0.25 : 0.13);
    const rx = w * (0.22 + random(i + seed + 31) * 0.05);
    const ry = h * (tree ? 0.23 : 0.29);
    const tone = g.createLinearGradient(x - rx, y - ry, x + rx, y + ry);
    tone.addColorStop(0, i % 2 ? '#849872' : '#8d9c73');
    tone.addColorStop(1, i % 2 ? '#597651' : '#68815b');
    const points = Array.from({ length: 15 }, (_, j) => {
      const a = (j * Math.PI * 2) / 15;
      const n = 0.91 + random(seed + j * 11 + i * 2) * 0.14;
      return [x + Math.cos(a) * rx * n, y + Math.sin(a) * ry * n] as const;
    });
    g.fillStyle = tone;
    g.beginPath();
    for (const [j, p] of points.entries()) {
      const last = points[(j + 14) % 15]!;
      const after = points[(j + 1) % 15]!;
      if (!j) g.moveTo((last[0] + p[0]) / 2, (last[1] + p[1]) / 2);
      g.quadraticCurveTo(p[0], p[1], (p[0] + after[0]) / 2, (p[1] + after[1]) / 2);
    }
    g.fill();
  }
}

function fountain(g: CanvasRenderingContext2D, w: number, h: number) {
  const x = w / 2;
  const y = h * 0.64;
  softContact(g, x + 4, y + 22, x - 2, 18);
  ell(g, x, y + 7, 54, 28, '#989687');
  ell(g, x, y, 54, 28, '#c8c3af');
  ell(g, x, y, 45, 21, '#779f9d');
  ell(g, x, y - 1, 31, 13, '#9fbab0');
  ell(g, x, y + 1, 8, 5, '#c6c4ad');
  g.fillStyle = '#b3b3a3';
  g.fillRect(x - 5, y - 19, 10, 19);
  ell(g, x, y - 20, 9, 3, '#c6c4ae');
  g.strokeStyle = '#a6c1bb';
  g.lineWidth = 2.2;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(x, y - 20);
    g.quadraticCurveTo(x + 13 * side, y - 42, x + 19 * side, y - 14);
    g.stroke();
  }
}

export class Landscape {
  private readonly floor: HTMLCanvasElement;
  private readonly drawn: Stamp[] = [];
  private readonly houses: Phaser.GameObjects.Image[] = [];

  constructor(private readonly scene: Phaser.Scene) {
    this.floor = meadow(scene.textures);
    const { x, y, w, h } = villageMap.bounds;
    scene.add.tileSprite(x, y, w, h, MEADOW_TEXTURE).setOrigin(0).setDepth(GROUND);
    const variation = this.scene.textures.createCanvas('turf-tone', 128, 128)!;
    const turf = variation.getContext();
    const shade = turf.createRadialGradient(64, 64, 10, 64, 64, 64);
    shade.addColorStop(0, '#697d4d24');
    shade.addColorStop(1, '#697d4d00');
    turf.fillStyle = shade;
    turf.fillRect(0, 0, 128, 128);
    variation.refresh();
    for (const [x, y, w, h] of [
      [-940, 328, 530, 270],
      [-516, 695, 410, 210],
      [-206, 224, 500, 230],
      [36, 712, 405, 215],
      [279, 232, 420, 268],
      [520, 740, 510, 240],
      [1177, 310, 390, 205],
      [1450, 810, 430, 205],
    ] as const) {
      scene.add
        .image(x, y, variation.key)
        .setOrigin(0.5)
        .setDepth(GROUND + 0.5)
        .setDisplaySize(w, h);
      this.drawn.push({ key: variation.key, x: x - w / 2, y: y - h / 2, w, h, depth: GROUND + 0.5 });
    }
    this.add('stream', riverBox, GROUND + 1, water, 1);
    const deck = BRIDGE_LANDING;
    this.add('bridge-deck', { ...deck, h: deck.h + 12 }, GROUND + 2, walkway);
    this.add('bridge-north', { x: deck.x, y: deck.y - 15, w: deck.w, h: 29 }, deck.y, railing);
    this.add('bridge-south', { x: deck.x, y: deck.y + deck.h - 1, w: deck.w, h: 29 }, deck.y + deck.h + 10, railing);

    const { x: fx, y: fy } = villageMap.places.fount!;
    this.add('stone-fountain', { x: fx - 67, y: fy - 134, w: 134, h: 112 }, fy - 27, fountain);
    for (const [i, { x: tx, y: ty, r }] of villageMap.roots.entries()) {
      // The fountain uses the same root/footprint layer as the trees.
      if (r > 58) continue;
      const w = r * 3.6;
      const h = r * 4.3;
      this.add(
        `birch-${i}`,
        { x: tx - w / 2, y: ty + r * 0.33 - h * 0.84, w: Math.round(w), h: Math.round(h) },
        ty + r * 0.5,
        (g, sw, sh) => foliage(g, sw, sh, true, 29 + i * 2),
      );
    }
    for (const [i, shrub] of scenery.entries()) {
      const w = Math.round(shrub.rx * 2.32);
      const h = Math.round(shrub.ry * 3.34);
      this.add(
        shrub.name,
        { x: shrub.x - w / 2, y: shrub.y - h * 0.69, w, h },
        shrub.y + shrub.ry * 0.62,
        (g, sw, sh) => foliage(g, sw, sh, false, 73 + i * 2),
      );
    }

    // The first, second, third and fifth original buildings are home collision footprints.
    for (const [slot, index] of [0, 1, 2, 4, 3].entries()) {
      const footprint = villageMap.blocks[index]!;
      const shop = slot === 4;
      const door = shop ? villageMap.places.shop! : villageMap.homes[slot]!.door;
      const w = Math.round(footprint.w * 1.15);
      const h = Math.round(footprint.h * 1.62);
      const box = { x: footprint.x - (w - footprint.w) / 2, y: footprint.y + footprint.h - h + 6, w, h };
      const initial = roofing(slot);
      if (!shop)
        for (const roof of Object.keys(ROOFS) as Roof[]) {
          if (roof !== initial)
            this.texture(roofKey(slot, roof), box, (g) => building(g, w, h, (door.x - box.x) / w, roof, false));
        }
      const image = this.add(roofKey(slot, initial), box, footprint.y + footprint.h + 1, (g) =>
        building(g, w, h, (door.x - box.x) / w, initial, shop),
      );
      if (!shop) this.houses.push(image);
    }
  }

  setHouse(slot: number, selection: string | undefined, alpha: number): void {
    const roof =
      selection && selection !== 'original' && Object.hasOwn(ROOFS, selection) ? (selection as Roof) : roofing(slot);
    const image = this.houses[slot];
    const key = roofKey(slot, roof);
    if (image && image.texture.key !== key) image.setTexture(key);
    image?.setAlpha(alpha);
  }

  private texture(
    key: string,
    box: Rect,
    draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
    scale = DENSITY,
  ) {
    const t = this.scene.textures.createCanvas(key, box.w * scale, box.h * scale)!;
    const g = t.getContext();
    g.scale(scale, scale);
    draw(g, box.w, box.h);
    t.refresh();
  }

  private add(
    key: string,
    box: Rect,
    depth: number,
    draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
    scale = DENSITY,
  ) {
    this.texture(key, box, draw, scale);
    this.drawn.push({ key, ...box, depth });
    return this.scene.add.image(box.x, box.y, key).setOrigin(0).setDepth(depth).setDisplaySize(box.w, box.h);
  }

  /** Same landscape textures as the game, framed as a small map for the first entry screen. */
  preview(canvas: HTMLCanvasElement): void {
    const g = canvas.getContext('2d')!;
    g.save();
    g.scale(canvas.width / 756, canvas.height / 835);
    g.translate(-340, 0);
    g.fillStyle = g.createPattern(this.floor, 'repeat')!;
    g.fillRect(340, 0, 756, 835);
    for (const { key, x, y, w, h } of [...this.drawn].sort((a, b) => a.depth - b.depth)) {
      const source = this.scene.textures.get(key).getSourceImage() as CanvasImageSource;
      g.drawImage(source, x, y, w, h);
    }
    g.restore();
  }
}
