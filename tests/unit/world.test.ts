// The Tiled-map walking rules must match the prototype's hand-written collision exactly.
import { describe, expect, test } from 'bun:test';
import { clear, isWater, plan, riverBounds, visibleLine } from '../../src/client/world';
import { villageMap } from '../../src/shared/village';
import * as legacy from './legacy-reference';

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe('walking rules over the Tiled map', () => {
  const { x: xmin, w: boundsWidth, h: boundsHeight } = villageMap.bounds;

  test('map bounds are the prototype world', () => {
    expect(xmin).toBe(legacy.XMIN);
    expect(villageMap.width).toBe(legacy.W);
    expect(villageMap.height).toBe(legacy.H);
    expect(boundsWidth).toBe(legacy.W - legacy.XMIN);
    expect(boundsHeight).toBe(legacy.H);
  });

  test('river edges interpolate identically to the sampled banks', () => {
    // 0..H is the whole walkable range; the prototype extrapolates below y = 0, which `clear` never reaches.
    for (let y = 0; y <= legacy.H; y += 0.25) {
      const [l, r] = riverBounds(y);
      const [L, R] = legacy.riverBounds(y);
      expect(Math.abs(l - L)).toBeLessThan(1e-9);
      expect(Math.abs(r - R)).toBeLessThan(1e-9);
    }
  });

  test('water and walkable ground agree with the prototype on the path grid and random points', () => {
    const random = seeded(7);
    const samples: [number, number][] = [];
    for (let x = xmin + 6; x < legacy.W; x += 6) for (let y = 6; y < legacy.H; y += 6) samples.push([x, y]);
    for (let i = 0; i < 20000; i++) samples.push([xmin + random() * boundsWidth, random() * legacy.H]);
    let walkable = 0;
    for (const [x, y] of samples) {
      expect(isWater(x, y)).toBe(legacy.isWater(x, y));
      const ok = clear(x, y);
      expect(ok).toBe(legacy.clear(x, y));
      if (ok) walkable++;
    }
    expect(walkable).toBeGreaterThan(samples.length * 0.6);
  });

  test('the bridge deck spans the whole river at its height', () => {
    const { bridge } = villageMap;
    const midY = bridge.y + bridge.h / 2;
    const [left, right] = riverBounds(midY);
    expect(left).toBeGreaterThanOrEqual(bridge.x);
    expect(right).toBeLessThanOrEqual(bridge.x + bridge.w);
    expect(clear(bridge.x + bridge.w / 2, midY)).toBe(true);
    // Just upstream of the bridge the same river is water again.
    const upstream = bridge.y - 12;
    const [l2, r2] = riverBounds(upstream);
    expect(isWater(l2 + 3, upstream)).toBe(true);
    expect(clear(l2 + 3, upstream)).toBe(false);
    expect(isWater(r2 - 3, upstream)).toBe(true);
  });

  test('plans a walkable route from home to the farm and to the far orchard', () => {
    for (const goal of [villageMap.places.farm!, villageMap.places.picnic!, villageMap.places.fount!]) {
      const route = plan(villageMap.homes[0]!.door, goal);
      expect(route.length).toBeGreaterThan(0);
      for (let i = 1; i < route.length; i++) expect(visibleLine(route[i - 1]!, route[i]!)).toBe(true);
      const last = route.at(-1)!;
      expect(Math.hypot(last.x - goal.x, last.y - goal.y)).toBeLessThan(8);
    }
  });

  test('an unreachable goal still routes to the nearest open ground', () => {
    const block = villageMap.blocks[0]!;
    const route = plan(villageMap.homes[0]!.door, { x: block.x + block.w / 2, y: block.y + block.h / 2 });
    expect(route.length).toBeGreaterThan(0);
    const last = route.at(-1)!;
    expect(clear(last.x, last.y)).toBe(true);
    expect(Math.hypot(last.x - block.x - block.w / 2, last.y - block.y - block.h / 2)).toBeLessThan(
      (block.w + block.h) / 2,
    );
  });
});
