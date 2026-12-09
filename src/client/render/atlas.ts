// Asset metadata: which image each sprite frame is cropped from.

import redUrl from '../assets/decko.webp';
import castUrl from '../assets/friends.webp';
import cutawayUrl from '../assets/home-cutaway.webp';
import westUrl from '../assets/orchard-west.webp';
import terrainUrl from '../assets/river-village.webp';

/** Texture keys for `scene.load.image`. Bun inlines these as data URLs in the single-file build. */
export const IMAGES = {
  terrain: terrainUrl,
  cast: castUrl,
  red: redUrl,
  cutaway: cutawayUrl,
  west: westUrl,
} as const;

export type ImageKey = keyof typeof IMAGES;

export interface SpriteFrame {
  image: ImageKey;
  /** Crop rectangle inside the source image. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** On-screen width in world pixels. */
  width: number;
  /** Plant point as fractions of the crop, aligned with the actual toes. */
  foot: number;
  sole: number;
  /** Two eye rectangles (left, top, right, bottom) in normalized crop coordinates. */
  eyes: [EyeBox, EyeBox];
}

type EyeBox = [number, number, number, number];

export const SPRITES: Record<string, SpriteFrame> = {
  red: {
    image: 'red',
    x: 98,
    y: 188,
    w: 1115,
    h: 815,
    width: 65,
    foot: 0.49,
    sole: 0.99,
    eyes: [
      [0.259, 0.324, 0.354, 0.562],
      [0.625, 0.324, 0.721, 0.562],
    ],
  },
  yellow: {
    image: 'cast',
    x: 630,
    y: 227,
    w: 415,
    h: 332,
    width: 57,
    foot: 0.46,
    sole: 0.984,
    eyes: [
      [0.229, 0.343, 0.414, 0.497],
      [0.492, 0.256, 0.675, 0.407],
    ],
  },
  blue: {
    image: 'cast',
    x: 1153,
    y: 186,
    w: 397,
    h: 373,
    width: 55,
    foot: 0.48,
    sole: 0.986,
    eyes: [
      [0.28, 0.383, 0.385, 0.574],
      [0.593, 0.225, 0.695, 0.415],
    ],
  },
  green: {
    image: 'cast',
    x: 1634,
    y: 274,
    w: 479,
    h: 284,
    width: 63,
    foot: 0.53,
    sole: 0.976,
    eyes: [
      [0.455, 0.391, 0.589, 0.58],
      [0.72, 0.391, 0.87, 0.581],
    ],
  },
};

export function frameFor(kind: string): string {
  return SPRITES[kind] ? kind : 'red';
}

/** Crop of the desk inside the cutaway painting (x, y, w, h in source pixels). */
export const DESK_FRAME = [333, 811, 560, 231] as const;

export const ROOF_COLORS: Record<string, string> = {
  coral: '#df744d',
  mint: '#69a28a',
  blue: '#5e73ab',
  plum: '#9a6d9b',
};

/** Fixed spots in the painting that effects anchor to: the bench and the fountain's upper basin. */
export const SCENE_SPOTS = {
  benchNpc: { x: 1458, y: 642 },
  fountainMist: { x: 1327, y: 629 },
} as const;
