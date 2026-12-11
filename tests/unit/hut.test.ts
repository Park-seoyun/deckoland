import { expect, test } from 'bun:test';
import { award, newGrowth } from '../../src/shared/growth';
import {
  ambushTarget,
  cellPoint,
  createHutRun,
  distances,
  HUT_ACORNS,
  HUT_REWARD,
  HUT_SENSE,
  HUT_SNAKE_SPEED,
  HUT_SNAKE_WAIT,
  type HutRun,
  MAZE_COLS,
  MAZE_ROWS,
  moverPoint,
  PROWL_ACORN_GAP,
  prowlSpot,
  stepHut,
  towards,
} from '../../src/shared/hut';

const seeds = Array.from({ length: 40 }, (_, i) => (i * 2654435761 + 7).toString(16).padStart(32, '0').slice(-32));
const idle = { x: 0, y: 0 };

function corridor(): HutRun {
  const run = createHutRun(seeds[0]!);
  run.maze = { cols: 7, rows: 1, open: Uint8Array.of(2, 10, 10, 10, 10, 10, 8) };
  run.dens = [0, 6];
  run.start = 0;
  run.acorns = [];
  run.time = HUT_SNAKE_WAIT;
  run.player = { from: 6, to: 6, t: 0, face: { x: 1, y: 0 } };
  return run;
}

function snakeSeparation(run: HutRun): number {
  const a = moverPoint(run.maze, run.snakes[0]!);
  const b = moverPoint(run.maze, run.snakes[1]!);
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Walks the Decko to a cell with held directions, a frame at a time. */
function walkTo(run: HutRun, target: number, limit = 40): void {
  for (let f = 0; f < limit * 60 && run.status === 'play'; f++) {
    const here = run.player.t < 0.5 ? run.player.from : run.player.to;
    if (here === target && run.player.from === run.player.to) return;
    const moving = run.player.from !== run.player.to;
    const d = towards(run.maze, moving ? run.player.to : run.player.from, target);
    stepHut(run, d ?? (moving ? run.player.face : { x: 0, y: 0 }), 1 / 60);
  }
}

test('every hut maze connects the door, both dens and three spread-out acorns', () => {
  for (const seed of seeds) {
    const run = createHutRun(seed);
    expect(run.maze.open).toHaveLength(MAZE_COLS * MAZE_ROWS);
    const dist = distances(run.maze, run.start);
    expect([...dist].every((d) => d >= 0)).toBe(true);
    expect(run.acorns).toHaveLength(HUT_ACORNS);
    for (const i of run.acorns) expect(dist[i]).toBeGreaterThanOrEqual(8);
    for (const den of run.dens) expect(dist[den]).toBeGreaterThan(0);
    for (const den of run.dens) {
      const fromDen = distances(run.maze, den);
      for (const i of run.acorns) expect(fromDen[i]).toBeGreaterThanOrEqual(5);
    }
    // Extra openings: a perfect maze would have exactly cells - 1 passages.
    let passages = 0;
    for (const bits of run.maze.open) passages += [1, 2, 4, 8].filter((b) => bits & b).length;
    expect(passages / 2).toBeGreaterThan(MAZE_COLS * MAZE_ROWS - 1);
  }
});

test('the same seed builds the same hut', () => {
  const a = createHutRun(seeds[0]!);
  const b = createHutRun(seeds[0]!);
  expect([...a.maze.open]).toEqual([...b.maze.open]);
  expect(a.acorns).toEqual(b.acorns);
  expect(createHutRun(seeds[1]!).maze.open).not.toEqual(a.maze.open);
});

test('walls stop the Decko, and the snakes wait in their dens before chasing', () => {
  const run = createHutRun(seeds[2]!);
  // The door is on the bottom row: walking down goes nowhere.
  stepHut(run, { x: 0, y: 1 }, 0.05);
  expect(run.player.from).toBe(run.start);
  expect(run.player.t).toBe(0);
  for (let t = 0; t < HUT_SNAKE_WAIT - 0.2; t += 0.1) stepHut(run, { x: 0, y: 0 }, 0.1);
  expect(run.snakes.map((s) => s.from)).toEqual(run.dens);
  for (let t = 0; t < 0.6; t += 0.1) stepHut(run, { x: 0, y: 0 }, 0.1);
  expect(run.snakes.some((s) => s.from !== s.to || !run.dens.includes(s.from))).toBe(true);
});

test('a Decko standing within smelling range of a den is caught, and nothing moves after that', () => {
  for (const seed of seeds.slice(0, 8)) {
    const run = createHutRun(seed);
    const fromDen = distances(run.maze, run.dens[0]!);
    const spot = fromDen.indexOf(HUT_SENSE - 1);
    run.player = { from: spot, to: spot, t: 0, face: { x: 0, y: 1 } };
    for (let t = 0; t < 10 && run.status === 'play'; t += 1 / 30) stepHut(run, { x: 0, y: 0 }, 1 / 30);
    expect(run.snakes.some((s) => s.hunting)).toBe(true);
    expect(run.status).toBe('caught');
    const frozen = moverPoint(run.maze, run.snakes[0]!);
    stepHut(run, { x: 1, y: 0 }, 1);
    expect(moverPoint(run.maze, run.snakes[0]!)).toEqual(frozen);
  }
});

test('collecting every acorn and coming back to the door escapes; the door stays shut before that', () => {
  const run = createHutRun(seeds[3]!);
  run.snakes = [];
  const first = run.acorns[0]!;
  walkTo(run, first);
  expect(run.acorns).not.toContain(first);
  walkTo(run, run.start);
  expect(run.status).toBe('play');
  for (const acorn of [...run.acorns]) walkTo(run, acorn);
  expect(run.acorns).toEqual([]);
  walkTo(run, run.start);
  expect(run.status).toBe('escaped');
});

test('the ambusher aims ahead of the Decko along open passages', () => {
  const run = createHutRun(seeds[4]!);
  const { maze, player } = run;
  const here = cellPoint(maze, player.from);
  const target = cellPoint(maze, ambushTarget(maze, player));
  // Facing up from the door: the target is the same column, at most three rows up.
  expect(target.x).toBe(here.x);
  expect(here.y - target.y).toBeLessThanOrEqual(3);
  expect(here.y - target.y).toBeGreaterThanOrEqual(0);
});

test('out of smelling range the snakes prowl instead of homing in', () => {
  const run = createHutRun(seeds[5]!);
  run.acorns = [run.acorns[0]!];
  for (let t = 0; t < HUT_SNAKE_WAIT + 2; t += 1 / 30) stepHut(run, { x: 0, y: 0 }, 1 / 30);
  const fromDecko = distances(run.maze, run.start);
  for (const snake of run.snakes) {
    if (fromDecko[snake.from]! > HUT_SENSE) expect(snake.hunting).toBe(false);
  }
});

test('a tall screen stands the same kind of maze on end', () => {
  const run = createHutRun(seeds[6]!, true);
  expect(run.maze.cols).toBe(MAZE_ROWS);
  expect(run.maze.rows).toBe(MAZE_COLS);
  expect(cellPoint(run.maze, run.start)).toEqual({ x: Math.floor(MAZE_ROWS / 2), y: MAZE_COLS - 1 });
  expect([...distances(run.maze, run.start)].every((d) => d >= 0)).toBe(true);
  expect(run.acorns).toHaveLength(HUT_ACORNS);
});

test('escaping the hut is worth far more experience than a single catch, and fills no hunger', () => {
  const g = newGrowth();
  const before = g.hunger;
  const gain = award(g, 'hut', 1_000);
  const fish = award(newGrowth(), 'fish', 1_000);
  expect(gain.xp).toBeGreaterThan(fish.xp * 3);
  expect(g.hunger).toBe(before);
  expect(HUT_REWARD).toBe(10);
});

test('prowling snakes keep to their own half and never pick a spot next to an acorn', () => {
  for (const seed of seeds.slice(0, 12)) {
    const run = createHutRun(seed);
    const near = run.acorns.map((i) => distances(run.maze, i));
    for (let luck = 1; luck < 400; luck += 37)
      for (const n of [0, 1]) {
        const spot = prowlSpot(run, n, luck);
        const x = spot % run.maze.cols;
        expect(n === 0 ? x < run.maze.cols / 2 : x >= run.maze.cols / 2).toBe(true);
        expect(near.every((d) => d[spot]! > PROWL_ACORN_GAP)).toBe(true);
      }
  }
});

test('the second hunter goes around its partner instead of trailing it', () => {
  // A ring corridor: the Decko on one side, both snakes together on the other.
  const run = createHutRun(seeds[7]!);
  const { maze } = run;
  maze.open.fill(0);
  const ring = [
    0,
    1,
    2,
    3,
    4,
    4 + maze.cols,
    4 + 2 * maze.cols,
    3 + 2 * maze.cols,
    2 + 2 * maze.cols,
    1 + 2 * maze.cols,
    2 * maze.cols,
    maze.cols,
  ];
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length]!;
    const dir = b - a === 1 ? [2, 8] : b - a === -1 ? [8, 2] : b - a === maze.cols ? [4, 1] : [1, 4];
    maze.open[a]! |= dir[0]!;
    maze.open[b]! |= dir[1]!;
  });
  run.acorns = [];
  run.start = 999; // keep the door out of the way
  run.time = 10;
  // Ring: (0,0)…(4,0) along the top, down the right side, back along the bottom and up the left.
  // The Decko is at the bottom-right corner, the chaser two cells away along the top, the ambusher right behind it.
  run.player = { from: 4 + 2 * maze.cols, to: 4 + 2 * maze.cols, t: 0, face: { x: 0, y: 1 } };
  run.snakes[0] = { ...run.snakes[0]!, from: 2, to: 2, t: 0, face: { x: 1, y: 0 } };
  run.snakes[1] = { ...run.snakes[1]!, from: 1, to: 1, t: 0, face: { x: 1, y: 0 } };
  stepHut(run, { x: 0, y: 0 }, 0.05);
  expect(run.snakes.every((s) => s.hunting)).toBe(true);
  // The chaser heads right, the short way. Trailing it would also be the ambusher's short way,
  // but it goes left around the ring to come at the Decko from the other side.
  expect(run.snakes[0]!.to).toBe(3);
  expect(run.snakes[1]!.to).toBe(0);
});

test('no-overlap-72: both snakes keep moving without overlapping in the generated hut', () => {
  const run = createHutRun('no-overlap-72');
  let minimumGap = Infinity;
  const lateCells = run.snakes.map(() => new Set<number>());
  for (let frame = 0; frame < 1500 && run.status === 'play'; frame++) {
    stepHut(run, idle, 1 / 60);
    minimumGap = Math.min(minimumGap, snakeSeparation(run));
    const a = run.snakes[0]!;
    const b = run.snakes[1]!;
    expect([a.from, a.to].some((cell) => cell === b.from || cell === b.to)).toBe(false);
    if (frame > 439) {
      lateCells[0]!.add(a.from);
      lateCells[1]!.add(b.from);
    }
  }
  expect(minimumGap).toBeGreaterThanOrEqual(1 - 1e-9);
  expect(run.status).toBe('caught');
  expect(lateCells.every((cells) => cells.size > 4)).toBe(true);
});

test('in a straight tunnel the second hunter holds, then takes cleared ground without passing', () => {
  const run = corridor();
  const chaser = run.snakes[0]!;
  const ambusher = run.snakes[1]!;
  Object.assign(chaser, { from: 2, to: 2, t: 0, face: { x: 1, y: 0 } });
  Object.assign(ambusher, { from: 1, to: 1, t: 0, face: { x: 1, y: 0 } });
  let previousX = 1;
  for (let frame = 0; frame < 90 && run.status === 'play'; frame++) {
    stepHut(run, idle, 1 / 60);
    const x = moverPoint(run.maze, ambusher).x;
    expect(moverPoint(run.maze, chaser).x - x).toBeGreaterThanOrEqual(1 - 1e-9);
    expect(Math.abs(x - previousX)).toBeLessThanOrEqual(HUT_SNAKE_SPEED / 60 + 1e-9);
    if (frame < 24) expect(x).toBe(1);
    previousX = x;
  }
  expect(run.snakes.every((s) => s.hunting)).toBe(true);
  expect(run.status).toBe('caught');
  expect(previousX).toBeGreaterThan(1);
});

test.each([
  { from: 2, to: 1, dx: -1 },
  { from: 1, to: 2, dx: 1 },
])('a prowler yields to a hunter committed to $from→$to and moves when the edge clears', ({ from, to, dx }) => {
  const run = corridor();
  const prowler = run.snakes[0]!;
  const hunter = run.snakes[1]!;
  Object.assign(prowler, { from: 0, to: 0, t: 0, prowl: 2 });
  Object.assign(hunter, { from, to, t: 0.5, face: { x: dx, y: 0 } });
  stepHut(run, idle, 1 / 60);
  expect(prowler.hunting).toBe(false);
  expect(hunter.hunting).toBe(true);
  expect(moverPoint(run.maze, prowler).x).toBe(0);
  expect(moverPoint(run.maze, hunter).x).toBeCloseTo(1.5 + (dx * HUT_SNAKE_SPEED) / 60);
  for (let frame = 0; frame < 90 && run.status === 'play'; frame++) {
    stepHut(run, idle, 1 / 60);
    expect(snakeSeparation(run)).toBeGreaterThanOrEqual(1 - 1e-9);
  }
  expect(run.status).toBe('caught');
  expect(moverPoint(run.maze, prowler).x).toBeGreaterThan(0.5);
});
