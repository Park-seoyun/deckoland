// Walking rules for the village: what is solid, and how to walk around it.
// Pure functions over the compiled Tiled map, so they run in tests without a renderer.
import { inRect } from '../shared/map';
import { type Point, villageMap } from '../shared/village';

/** Pathfinding grid cell size in world pixels. */
export const GRID = 12;

// Body margins: feet stay this far from the world edge, walls, tree roots and water.
const EDGE = { left: 23, top: 23, right: 23, bottom: 24 };
const BLOCK_PAD = { left: 8, right: 8, top: 5, bottom: 6 };
const RIVER_PAD = { left: 5, right: 6 };
const OUT_OF_RIVER: [number, number] = [785, 977];

const X_MIN = villageMap.bounds.x;
const WIDTH = villageMap.width;
const HEIGHT = villageMap.height;
const RIVER = villageMap.river;

/** Left and right water edge at a given height, interpolated between the polygon's vertices. */
export function riverBounds(y: number): [number, number] {
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < RIVER.length; i++) {
    const a = RIVER[i]!;
    const b = RIVER[(i + 1) % RIVER.length]!;
    if (!((a.y <= y && y < b.y) || (b.y <= y && y < a.y))) continue;
    const [low, high] = a.y < b.y ? [a, b] : [b, a];
    const x = low.x + (high.x - low.x) * ((y - low.y) / (high.y - low.y));
    if (x < left) left = x;
    if (x > right) right = x;
  }
  return Number.isFinite(left) ? [left, right] : OUT_OF_RIVER;
}

export function isWater(x: number, y: number): boolean {
  const [left, right] = riverBounds(y);
  return x > left - RIVER_PAD.left && x < right + RIVER_PAD.right && !inRect(villageMap.bridge, x, y);
}

/** True when a foot position is on walkable ground. */
export function clear(x: number, y: number): boolean {
  if (x < X_MIN + EDGE.left || y < EDGE.top || x > WIDTH - EDGE.right || y > HEIGHT - EDGE.bottom || isWater(x, y))
    return false;
  const blocked = villageMap.blocks.some(
    (r) =>
      x > r.x - BLOCK_PAD.left &&
      x < r.x + r.w + BLOCK_PAD.right &&
      y > r.y - BLOCK_PAD.top &&
      y < r.y + r.h + BLOCK_PAD.bottom,
  );
  const rooted = villageMap.roots.some((c) => Math.hypot(x - c.x, y - c.y) < c.r);
  return !blocked && !rooted;
}

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** True when the straight segment between two points stays on walkable ground. */
export function visibleLine(a: Point, b: Point): boolean {
  const n = Math.max(1, Math.ceil(distance(a, b) / 4));
  for (let i = 1; i <= n; i++) if (!clear(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n)) return false;
  return true;
}

/** Grid BFS from the nearest walkable cell to `origin`, then a line-of-sight smoothing pass. */
export function plan(origin: Point, goal: Point): Point[] {
  const nx = Math.floor((WIDTH - X_MIN) / GRID);
  const ny = Math.floor(HEIGHT / GRID);
  const n = nx * ny;
  const cell = (i: number): Point => ({ x: X_MIN + ((i % nx) + 0.5) * GRID, y: (Math.floor(i / nx) + 0.5) * GRID });
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < nx && y < ny;
  const closest = (g: Point): number => {
    let best = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i++) {
      const q = cell(i);
      const l = distance(g, q);
      if (l < bestDistance && clear(q.x, q.y)) {
        best = i;
        bestDistance = l;
      }
    }
    return best;
  };

  const start = closest(origin);
  const end = closest(goal);
  if (start < 0 || end < 0) return [];

  const prev = new Int32Array(n).fill(-1);
  const queue = [start];
  prev[start] = start;
  const dirs: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ];
  for (let k = 0; k < queue.length && prev[end]! < 0; k++) {
    const u = queue[k]!;
    const x = u % nx;
    const y = Math.floor(u / nx);
    for (const [dx, dy] of dirs) {
      if (!inside(x + dx, y + dy)) continue;
      const v = u + dx + dy * nx;
      const q = cell(v);
      if (prev[v]! >= 0 || !clear(q.x, q.y)) continue;
      // Diagonal steps may not cut a corner between two blocked cells.
      if (dx !== 0 && dy !== 0) {
        const sideX = cell(u + dx);
        const sideY = cell(u + dy * nx);
        if (!clear(sideX.x, sideX.y) || !clear(sideY.x, sideY.y)) continue;
      }
      prev[v] = u;
      queue.push(v);
    }
  }
  if (prev[end]! < 0) return [];

  const line: Point[] = [];
  for (let i = end; i !== start; i = prev[i]!) line.push(cell(i));
  line.reverse();
  line.unshift(cell(start));
  if (clear(goal.x, goal.y) && visibleLine(line.at(-1)!, goal)) line.push(goal);

  const smooth: Point[] = [];
  let cursor = origin;
  for (let i = 0; i < line.length; ) {
    let j = line.length - 1;
    while (j > i && !visibleLine(cursor, line[j]!)) j--;
    const next = line[j]!;
    smooth.push(next);
    cursor = next;
    i = j + 1;
  }
  return smooth;
}
