// The acorn tree climb: a jump map reached by talking to the squirrel at the tree's foot, solo or shared.
// A side view in tile units with y as height above the ground (up is positive). The course is fixed
// and the physics is deterministic, so tests can prove every step of the route can be made.
import type { Rect } from './map';

/** The squirrel who sends the Decko up the tree; the Decko talks to it from this point. */
export const CLIMB_NPC = { x: -1380, y: 486 } as const;
/** World box the tree and squirrel are painted in (foot of the trunk at the bottom). */
export const CLIMB_ART = { x: CLIMB_NPC.x - 96, y: CLIMB_NPC.y - 196, w: 192, h: 206 } as const;
/** The trunk's solid base; the squirrel sits in front of it. */
export const CLIMB_FOOTPRINT: Rect = { x: CLIMB_NPC.x - 52, y: CLIMB_NPC.y - 58, w: 104, h: 40 };

/** Coins for reaching the top; the main prize is Decko experience (growth.ts `climb`). */
export const CLIMB_REWARD = 10;

/** The course is this many tiles wide, between the bark on either side. */
export const CLIMB_WIDTH = 14;
const HALF = 0.34;
const RUN = 5.2;
const GROUND_ACCEL = 46;
const AIR_ACCEL = 24;
const GRAVITY = 36;
export const JUMP_SPEED = 12.4;
const MAX_FALL = 19;
const CLIMB_SPEED = 3.8;
/** A jump pressed just before landing, or just after walking off an edge, still counts. */
const COYOTE = 0.09;
const BUFFER = 0.12;
const STEP = 1 / 120;
/** A cracked shelf gives way this long after the Decko stands on it, and grows back after GONE. */
export const CRUMBLE_DELAY = 0.6;
export const CRUMBLE_GONE = 2.6;

export interface Ledge {
  x: number;
  y: number;
  w: number;
  /** A rest spans the whole tree, so a fall from higher up stops there. */
  rest?: boolean;
  /** A cracked shelf: it gives way shortly after it is stood on, then grows back. */
  crumble?: boolean;
}
export interface Vine {
  x: number;
  from: number;
  to: number;
}

export interface ClimbCourse {
  ledges: Ledge[];
  vines: Vine[];
  /** The golden acorn at the top. */
  goal: { x: number; y: number };
  /** Heights of the rest branches, bottom to top. */
  rests: number[];
  top: number;
}

/** The route, in the order a climber takes it; ledges and vines interleave. */
export type RouteStep = { ledge: number } | { vine: number };

/** Shelves are narrowed around their middle: the course is meant to be hard. */
const NARROW = 0.55;
const L = (x: number, y: number, w: number): Ledge => {
  const narrow = Math.max(0.6, w * NARROW);
  return { x: x + (w - narrow) / 2, y, w: narrow };
};
const C = (x: number, y: number, w: number): Ledge => ({ ...L(x, y, w), crumble: true });
const rest = (y: number): Ledge => ({ x: 0, y, w: CLIMB_WIDTH, rest: true });

/** Two long stretches between the ground, a single rest branch halfway and the crown. */
function buildCourse(): { course: ClimbCourse; route: RouteStep[] } {
  const ledges: Ledge[] = [];
  const vines: Vine[] = [];
  const route: RouteStep[] = [];
  const ledge = (l: Ledge) => {
    ledges.push(l);
    route.push({ ledge: ledges.length - 1 });
  };
  const vine = (v: Vine) => {
    vines.push(v);
    route.push({ vine: vines.length - 1 });
  };
  ledges.push({ x: 0, y: 0, w: CLIMB_WIDTH, rest: true });
  route.push({ ledge: 0 });

  // Stretch 1: wide mushroom shelves, one vine.
  ledge(L(1.6, 1.6, 2.6));
  ledge(L(5.4, 3.1, 2.2));
  ledge(L(9, 4.5, 2));
  ledge(L(11.9, 6.1, 2.1));
  vine({ x: 12.9, from: 6.1, to: 10.6 });
  ledge(L(11.6, 10.6, 2.4));
  ledge(L(8.3, 11.9, 1.7));
  ledge(L(5.2, 13.3, 1.5));
  ledge(L(2, 14.8, 1.7));
  ledge(L(0, 16.4, 1.5));
  vine({ x: 3.2, from: 15.6, to: 20.4 });
  ledge(L(2.3, 20.4, 1.9));
  ledge(L(5.9, 21.6, 1.6));
  ledge(L(9.4, 22.9, 1.6));
  ledge(L(11.2, 24.6, 1.2));

  // Stretch 2: narrower shelves and a vine-to-vine swing.
  ledge(L(11.6, 26.2, 1.6));
  ledge(C(8.6, 27.8, 1.3));
  ledge(L(5.8, 29.4, 1.2));
  ledge(C(2.6, 30.9, 1.3));
  ledge(L(0, 32.6, 1.3));
  vine({ x: 2.9, from: 32.2, to: 36 });
  vine({ x: 5.8, from: 35.4, to: 39.4 });
  ledge(L(5, 39.4, 1.6));
  ledge(rest(40.6));
  ledge(L(11.7, 42, 1.2));
  ledge(C(12.9, 43.7, 1.1));
  ledge(C(10, 45.2, 1.1));
  ledge(L(6.9, 46.6, 1.1));
  vine({ x: 4.6, from: 46, to: 50.4 });
  ledge(L(3.9, 50.4, 1.4));
  ledge(C(2.2, 52.1, 1.1));

  // Stretch 3: thin twigs, two vines in a row and a last long reach to the crown.
  ledge(L(0.6, 53.7, 1.1));
  ledge(C(3.6, 55.3, 1));
  ledge(L(6.6, 56.8, 1));
  vine({ x: 9.4, from: 56.4, to: 60.2 });
  vine({ x: 12.3, from: 59.6, to: 63.6 });
  ledge(L(11.4, 63.6, 1.4));
  ledge(C(8.5, 65.1, 1));
  ledge(C(5.6, 66.6, 0.9));
  ledge(C(2.6, 68.1, 0.9));
  ledge(L(0, 69.7, 1));
  vine({ x: 2.8, from: 69.2, to: 73.4 });
  ledge(L(3.6, 74.6, 1));
  ledge(C(6.4, 76, 1));
  ledge(L(9.2, 77.5, 1.4));
  ledge({ x: 5.4, y: 79.2, w: 3.2 });

  const crown = ledges[ledges.length - 1]!;
  return {
    course: {
      ledges,
      vines,
      goal: { x: crown.x + crown.w / 2, y: crown.y },
      rests: ledges.filter((l) => l.rest && l.y > 0).map((l) => l.y),
      top: crown.y,
    },
    route,
  };
}

const built = buildCourse();
export const CLIMB_COURSE: ClimbCourse = built.course;
export const CLIMB_ROUTE: readonly RouteStep[] = built.route;

export interface ClimbInput {
  x: number;
  /** -1 down, 1 up: grabs and climbs vines; a fresh up press away from any vine jumps. */
  y: number;
  jump: boolean;
}

export interface ClimbRun {
  course: ClimbCourse;
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: 1 | -1;
  /** Index of the ledge underfoot, or -1 in the air or on a vine. */
  ground: number;
  vine: number;
  /** Seconds since last standing, for the coyote jump. */
  air: number;
  /** Seconds left on a buffered jump press. */
  buffered: number;
  wasJump: boolean;
  wasUp: boolean;
  /** A fresh up press waiting to become a jump if no vine takes it. */
  upTap: boolean;
  /** The highest rest reached so far (0 is the ground). */
  rest: number;
  best: number;
  /** Seconds since the last landing after a real drop, for the squash. */
  landed: number;
  fell: number;
  elapsed: number;
  /** Per ledge: the run time a cracked shelf was first stood on (NaN while it is whole). */
  cracked: number[];
  status: 'play' | 'done';
  /** Leftover time below one physics step. */
  carry: number;
}

export function createClimbRun(course: ClimbCourse = CLIMB_COURSE): ClimbRun {
  return {
    course,
    x: 0.9,
    y: 0,
    vx: 0,
    vy: 0,
    face: 1,
    ground: 0,
    vine: -1,
    air: 0,
    buffered: 0,
    wasJump: false,
    wasUp: false,
    upTap: false,
    rest: 0,
    best: 0,
    landed: 9,
    fell: 0,
    elapsed: 0,
    cracked: course.ledges.map(() => Number.NaN),
    status: 'play',
    carry: 0,
  };
}

const over = (l: Ledge, x: number) => x + HALF > l.x && x - HALF < l.x + l.w;

/** 0 while a cracked shelf is whole or regrown, rising to 1 as it gives way; -1 while it is gone. */
export function crumbleState(run: ClimbRun, i: number): number {
  const since = run.elapsed - run.cracked[i]!;
  if (!(since >= 0)) return 0;
  if (since < CRUMBLE_DELAY) return since / CRUMBLE_DELAY;
  return -1;
}

/** Advances the run with fixed physics steps so the result does not depend on the frame rate. */
export function stepClimb(run: ClimbRun, input: ClimbInput, dt: number): void {
  if (run.status !== 'play') return;
  run.carry = Math.min(0.25, run.carry + Math.max(0, dt));
  const pressed = input.jump && !run.wasJump;
  run.wasJump = input.jump;
  if (pressed) run.buffered = BUFFER;
  const up = input.y > 0.3;
  if (up && !run.wasUp) run.upTap = true;
  run.wasUp = up;
  while (run.carry >= STEP) {
    run.carry -= STEP;
    tick(run, input);
    if (run.status !== 'play') break;
  }
}

function tick(run: ClimbRun, input: ClimbInput): void {
  const { course } = run;
  run.elapsed += STEP;
  run.landed += STEP;
  // Cracked shelves grow back after a while.
  for (let i = 0; i < run.cracked.length; i++)
    if (run.elapsed - run.cracked[i]! >= CRUMBLE_DELAY + CRUMBLE_GONE) run.cracked[i] = Number.NaN;
  run.buffered = Math.max(0, run.buffered - STEP);
  const dir = Math.abs(input.x) > 0.3 ? Math.sign(input.x) : 0;
  const climb = Math.abs(input.y) > 0.3 ? Math.sign(input.y) : 0;
  if (dir) run.face = dir as 1 | -1;

  if (run.vine < 0 && climb !== 0) {
    // Up grabs a vine the Decko touches; down grabs one hanging just below the ledge underfoot.
    const at = course.vines.findIndex(
      (v) =>
        Math.abs(v.x - run.x) < 0.5 &&
        run.y + 0.5 >= v.from &&
        (climb > 0 ? run.y < v.to : run.y <= v.to + 0.05 && run.ground >= 0 && run.y > v.from),
    );
    if (at >= 0 && !(climb > 0 && run.ground >= 0 && run.y >= course.vines[at]!.to - 0.05)) {
      run.vine = at;
      run.ground = -1;
      run.vx = run.vy = 0;
      run.x = course.vines[at]!.x;
    }
  }

  // Up jumps like the jump key, unless it just took hold of a vine.
  if (run.upTap) {
    run.upTap = false;
    if (run.vine < 0) run.buffered = BUFFER;
  }

  if (run.vine >= 0) {
    const v = course.vines[run.vine]!;
    if (run.buffered > 0) {
      // Leap off sideways; with no direction it is a small hop straight off.
      run.buffered = 0;
      run.vine = -1;
      run.vx = dir * RUN * 0.9;
      run.vy = dir ? JUMP_SPEED * 0.8 : JUMP_SPEED * 0.45;
      run.air = COYOTE;
      return;
    }
    run.y += climb * CLIMB_SPEED * STEP;
    if (run.y >= v.to) {
      run.y = v.to;
      // The vine ends at a ledge: step off onto it.
      const top = course.ledges.findIndex((l) => Math.abs(l.y - v.to) < 0.01 && over(l, run.x));
      if (top >= 0) {
        run.vine = -1;
        land(run, top);
      }
    }
    if (run.y < v.from - 0.5) run.vine = -1;
    return;
  }

  // Walking and air control.
  const accel = run.ground >= 0 ? GROUND_ACCEL : AIR_ACCEL;
  const want = dir * RUN;
  const dv = want - run.vx;
  run.vx += Math.sign(dv) * Math.min(Math.abs(dv), accel * STEP);
  if (run.ground >= 0) {
    run.air = 0;
    const under = course.ledges[run.ground]!;
    if (under.crumble && Number.isNaN(run.cracked[run.ground]!)) run.cracked[run.ground] = run.elapsed;
    if (crumbleState(run, run.ground) < 0 || !over(under, run.x)) {
      run.ground = -1;
      run.fell = run.y;
    }
  } else run.air += STEP;
  if (run.buffered > 0 && (run.ground >= 0 || run.air < COYOTE)) {
    run.buffered = 0;
    run.vy = JUMP_SPEED;
    run.ground = -1;
    run.air = COYOTE;
    run.fell = run.y;
  }
  if (run.ground < 0) run.vy = Math.max(-MAX_FALL, run.vy - GRAVITY * STEP);

  run.x += run.vx * STEP;
  if (run.x < HALF) {
    run.x = HALF;
    run.vx = 0;
  } else if (run.x > CLIMB_WIDTH - HALF) {
    run.x = CLIMB_WIDTH - HALF;
    run.vx = 0;
  }
  if (run.ground >= 0) return;
  const before = run.y;
  run.y += run.vy * STEP;
  run.fell = Math.max(run.fell, run.y);
  if (run.vy <= 0) {
    // One-way ledges: only a falling Decko whose feet cross the top lands.
    let hit = -1;
    course.ledges.forEach((l, i) => {
      if (
        before >= l.y - 0.001 &&
        run.y <= l.y &&
        over(l, run.x) &&
        crumbleState(run, i) >= 0 &&
        (hit < 0 || l.y > course.ledges[hit]!.y)
      )
        hit = i;
    });
    if (hit >= 0) land(run, hit);
  }
}

function land(run: ClimbRun, i: number): void {
  const l = run.course.ledges[i]!;
  if (run.fell - l.y > 1.2) run.landed = 0;
  run.y = l.y;
  run.vy = 0;
  run.ground = i;
  run.fell = l.y;
  run.best = Math.max(run.best, l.y);
  if (l.rest) run.rest = Math.max(run.rest, run.course.rests.indexOf(l.y) + 1);
  const goal = run.course.goal;
  if (l.y === run.course.top && Math.abs(run.x - goal.x) < l.w / 2 + 0.1) run.status = 'done';
}

/** Puts the Decko on a ledge, for tests and for checking the route. */
export function placeClimber(run: ClimbRun, ledge: number, x?: number): void {
  const l = run.course.ledges[ledge]!;
  run.x = x ?? l.x + l.w / 2;
  run.vx = run.vy = 0;
  run.vine = -1;
  run.ground = ledge;
  run.y = l.y;
  run.fell = l.y;
  run.buffered = 0;
  run.wasJump = false;
  run.wasUp = false;
  run.upTap = false;
  run.carry = 0;
}

// ---- Shared villages: the server follows each climber's reported spot and pays only for a
// believable climb. The physics runs on the client, so the checks are loose but cheap to keep.

/** No route up can be done faster than this (about 55 jumps and climbs). */
export const CLIMB_MIN_SECONDS = 25;
/** How close to the squirrel a Decko must stand to be let up the tree. */
export const CLIMB_REACH = 140;
/** Upward reach between two reports: one jump's height plus a jump's top speed for the gap. */
const RISE_SLACK = 2.5;
const RISE_PER_SECOND = 6;

export interface ClimbTrack {
  x: number;
  y: number;
  startedAt: number;
  lastAt: number;
  best: number;
  /** Set once a report rose faster than any jump could; the run can no longer be paid. */
  tainted?: true;
}

export function startClimbTrack(now: number): ClimbTrack {
  return { x: 0.9, y: 0, startedAt: now, lastAt: now, best: 0 };
}

/** A spot on the tree is inside the bark and below the sky above the crown. */
export function validClimbSpot(x: unknown, y: unknown, course: ClimbCourse = CLIMB_COURSE): boolean {
  return (
    typeof x === 'number' &&
    typeof y === 'number' &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= 0 &&
    x <= CLIMB_WIDTH &&
    y >= -0.5 &&
    y <= course.top + 3
  );
}

/** Takes a reported spot; a rise faster than the physics allows taints the run. */
export function followClimb(track: ClimbTrack, x: number, y: number, now: number): void {
  const dt = Math.min(2, Math.max(0, (now - track.lastAt) / 1000));
  if (y - track.y > RISE_SLACK + RISE_PER_SECOND * dt) track.tainted = true;
  track.x = x;
  track.y = y;
  track.lastAt = now;
  if (!track.tainted) track.best = Math.max(track.best, y);
}

/** Why a finished climb is not paid, or null when it is. */
export function climbRefusal(track: ClimbTrack | undefined, now: number, course = CLIMB_COURSE): string | null {
  if (!track) return '다람이에게 말을 걸고 올라가 주세요.';
  if (track.tainted) return '나무를 너무 빨리 올라왔어요. 다시 처음부터 올라가 볼래요?';
  if (track.best < course.top - 0.05 || track.y < course.top - 0.05) return '아직 꼭대기에 닿지 않았어요.';
  if (now - track.startedAt < CLIMB_MIN_SECONDS * 1000)
    return '나무를 너무 빨리 올라왔어요. 다시 처음부터 올라가 볼래요?';
  return null;
}
