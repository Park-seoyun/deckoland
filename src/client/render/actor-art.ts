import type Phaser from 'phaser';
import { type ImageKey, SPRITES, type SpriteFrame } from './atlas';

export const VIEWS = ['front', 'front-quarter', 'side', 'back-quarter', 'back'] as const;
export type ActorView = (typeof VIEWS)[number];

export function facingFor(dx: number, dy: number): { view: ActorView; left: boolean } {
  const sector = Math.round(Math.atan2(Math.abs(dx), dy) / (Math.PI / 4));
  const view = VIEWS[sector] ?? 'front';
  return { view, left: dx < 0 && view !== 'back' && view !== 'front' };
}

export function actorTexture(kind: string, view: ActorView, step = 0): string {
  return `actor-${kind}-${view}-${step}`;
}

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const ctx = el.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

/** Area-filter the original painting before it goes to the GPU. Linear filtering alone skips pixels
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

// Right-facing views. The far eye compresses toward the turn, disappears in profile, and
// the far side of the head narrows. Mirroring supplies the left-facing views.
const POSES = {
  'front-quarter': {
    squeeze: 0.93,
    shear: 0.037,
    eyes: [
      [0.55, 0.58, -0.013],
      [0.82, 0.92, 0.021],
    ],
  },
  side: { squeeze: 0.84, shear: 0.055, eyes: [[0.74, 0.88, -0.055], null] },
  'back-quarter': { squeeze: 0.91, shear: 0.04, eyes: [[0.83, 0.24, -0.115], null] },
  back: { squeeze: 0.96, shear: 0, eyes: [null, null] },
} as const;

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
  // Pack directions into padded cells: no neighbouring alpha can bleed through the mips.
  const w = 192;
  const cell = 224;
  const inset = 16;
  for (const [kind, s] of Object.entries(SPRITES)) {
    const h = Math.round((w * s.h) / s.w);
    const body = sample(images[s.image]!, s, w, h);
    const atlas = textures.createCanvas(`actor-${kind}`, 1024, 1024)!;
    const g = atlas.getContext();
    g.imageSmoothingQuality = 'high';
    function saveView(view: ActorView, source: HTMLCanvasElement) {
      const first = VIEWS.indexOf(view) * 3;
      for (let step = 0; step < 3; step++) {
        const i = first + step;
        const x = inset + (i % 4) * cell;
        const y = inset + Math.floor(i / 4) * cell;
        g.drawImage(step ? walkingFrame(source, step === 1) : source, x, y);
        atlas.add(actorTexture(kind, view, step), 0, x, y, w, h);
      }
    }
    saveView('front', body.canvas);
    const eyes = separateEyes(body, s);
    for (const view of VIEWS) {
      if (view === 'front') continue;
      const pose = POSES[view];
      const turned = canvas(w, h);
      turned.transform(pose.squeeze, 0, -pose.shear, 1, w * s.foot * (1 - pose.squeeze) + h * pose.shear, 0);
      turned.drawImage(body.canvas, 0, 0);
      turned.resetTransform();
      turned.globalCompositeOperation = 'source-atop';
      for (const [n, placement] of pose.eyes.entries()) {
        if (!placement) continue;
        const [center, scale, lift] = placement;
        const eye = eyes[n]!;
        const dw = eye.width * scale;
        turned.drawImage(eye, w * center - dw / 2, (s.eyes[n]![1] + lift) * h, dw, eye.height);
      }
      const roundness = turned.createLinearGradient(w * 0.08, h * 0.34, w * 0.82, h * 0.69);
      roundness.addColorStop(0, 'rgba(91, 45, 25, 0.14)');
      roundness.addColorStop(0.56, 'rgba(113, 58, 31, 0.025)');
      roundness.addColorStop(1, 'rgba(255, 224, 163, 0.035)');
      turned.fillStyle = roundness;
      turned.fillRect(0, 0, w, h);
      saveView(view, turned.canvas);
    }
    atlas.refresh();
  }
}
