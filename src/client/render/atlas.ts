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
  /** Horizontal origin as a fraction of the crop, aligned with the feet. */
  foot: number;
}

export const SPRITES: Record<string, SpriteFrame> = {
  red: { image: 'red', x: 98, y: 188, w: 1115, h: 815, width: 70, foot: 0.49 },
  yellow: { image: 'cast', x: 630, y: 227, w: 415, h: 332, width: 57, foot: 0.46 },
  blue: { image: 'cast', x: 1153, y: 186, w: 397, h: 373, width: 55, foot: 0.48 },
  green: { image: 'cast', x: 1634, y: 274, w: 479, h: 284, width: 63, foot: 0.53 },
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

/**
 * Fixed spots in the painting that effects anchor to: the yellow NPC's bench (NPC positions
 * themselves come from the map's `npcs` layer), the fountain's upper basin and the tangerine tree.
 */
export const SCENE_SPOTS = {
  benchNpc: { x: 1458, y: 642 },
  fountainMist: { x: 1327, y: 629 },
  fruitTree: { x: -1003, y: 141 },
} as const;
