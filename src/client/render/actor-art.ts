import type Phaser from 'phaser';
import { type ImageKey, SPRITES, type SpriteFrame } from './atlas';

export function actorTexture(kind: string, step = 0): string {
  return `actor-${kind}-quarter-${step}`;
}

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const ctx = el.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

/** Area-filter the original painting before drawing it in the scene. Linear filtering alone skips pixels
 * when a 1,115px source is drawn only ~60px wide, especially along the feet and silhouette. */
function sample(source: CanvasImageSource, s: SpriteFrame, w: number, h: number): CanvasRenderingContext2D {
  let step = canvas(s.w, s.h);
  step.drawImage(source, s.x, s.y, s.w, s.h, 0, 0, s.w, s.h);
  while (step.canvas.width > 2 * w) {
    const half = canvas(Math.ceil(step.canvas.width / 2), Math.ceil(step.canvas.height / 2));
    half.drawImage(step.canvas, 0, 0, half.canvas.width, half.canvas.height);
    step = half;
  }
  const out = canvas(w, h);
  out.drawImage(step.canvas, 0, 0, w, h);
  const { data } = out.getImageData(0, 0, w, h);
  // Strip low-alpha matte noise left by the source cutout, without hard-thresholding the edge.
  for (let i = 3; i < data.length; i += 4) data[i] = Math.max(0, (data[i]! - 12) * (255 / 243));
  out.putImageData(new ImageData(data, w, h), 0, 0);
  return out;
}

/** Split eyes from the painted body. Only dark ink is replaced; the body shading underneath
 * is interpolated using clean samples above/below the eye and keeps the source palette. */
function separateEyes(body: CanvasRenderingContext2D, sprite: SpriteFrame): HTMLCanvasElement[] {
  const { width: w, height: h } = body.canvas;
  const base = body.getImageData(0, 0, w, h);
  return sprite.eyes.map(([x0, y0, x1, y1]) => {
    const l = Math.floor(x0 * w);
    const t = Math.floor(y0 * h);
    const r = Math.ceil(x1 * w);
    const b = Math.ceil(y1 * h);
    const eye = canvas(r - l, b - t);
    const ink = eye.createImageData(r - l, b - t);
    for (let y = t; y < b; y++)
      for (let x = l; x < r; x++) {
        const i = (y * w + x) * 4;
        const above = ((t - 1) * w + x) * 4;
        const below = (b * w + x) * 4;
        const mix = (y - t + 1) / (b - t + 1);
        const skin = [0, 1, 2].map((c) => base.data[above + c]! * (1 - mix) + base.data[below + c]! * mix);
        const channel = skin.indexOf(Math.max(...skin));
        const loss = skin[channel]! - base.data[i + channel]!;
        if (loss < 12) continue;
        const j = ((y - t) * (r - l) + x - l) * 4;
        ink.data.set([49, 26, 13, (loss * 255) / Math.max(1, skin[channel]! - [49, 26, 13][channel]!)], j);
        base.data.set(skin, i);
      }
    body.putImageData(base, 0, 0);
    eye.putImageData(ink, 0, 0);
    return eye.canvas;
  });
}

// A small three-quarter turn, never full profile. Mirroring gives the other pose.
const EYES = [
  [0.43, 0.78, -0.008],
  [0.755, 0.95, 0.014],
] as const;

function walkingFrame(source: HTMLCanvasElement, liftLeft: boolean): HTMLCanvasElement {
  const { width: w, height: h } = source;
  const out = canvas(w, h);
  const baseline = Math.round(h * 0.77);
  out.drawImage(source, 0, 0);
  out.clearRect(0, baseline, w, h - baseline);
  for (let x = 0; x < w; x++) {
    const side = liftLeft ? 1 - x / w : x / w;
    const lift = Math.round(Math.max(0, Math.min(1, (side - 0.5) * 5)) * w * 0.047);
    out.drawImage(source, x, baseline, 1, h - baseline, x, baseline, 1, h - baseline - lift);
  }
  return out.canvas;
}

export function buildActorArt(
  textures: Phaser.Textures.TextureManager,
  images: Partial<Record<ImageKey, CanvasImageSource>>,
): void {
  const w = 192;
  const cell = 224;
  const inset = 16;
  for (const [kind, s] of Object.entries(SPRITES)) {
    const h = Math.round((w * s.h) / s.w);
    const body = sample(images[s.image]!, s, w, h);
    const eyes = separateEyes(body, s);
    const turned = canvas(w, h);
    const squeeze = 0.962;
    const shear = 0.027;
    turned.transform(squeeze, 0, -shear, 1, w * s.foot * (1 - squeeze) + h * shear, 0);
    turned.drawImage(body.canvas, 0, 0);
    turned.resetTransform();
    turned.globalCompositeOperation = 'source-atop';
    for (const [n, [center, scale, lift]] of EYES.entries()) {
      const eye = eyes[n]!;
      const dw = eye.width * scale;
      turned.drawImage(eye, w * center - dw / 2, (s.eyes[n]![1] + lift) * h, dw, eye.height);
    }
    const shade = turned.createLinearGradient(0, h * 0.35, w * 0.82, h * 0.66);
    shade.addColorStop(0, '#622a211f');
    shade.addColorStop(0.68, '#57332103');
    shade.addColorStop(1, '#ffe0a30a');
    turned.fillStyle = shade;
    turned.fillRect(0, 0, w, h);
    const atlas = textures.createCanvas(`actor-${kind}`, cell * 3, cell)!;
    const g = atlas.getContext();
    for (let step = 0; step < 3; step++) {
      const x = inset + step * cell;
      g.drawImage(step ? walkingFrame(turned.canvas, step === 1) : turned.canvas, x, inset);
      atlas.add(actorTexture(kind, step), 0, x, inset, w, h);
    }
    atlas.refresh();
  }
}
