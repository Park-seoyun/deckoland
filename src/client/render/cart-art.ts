// One drawing for the acorn pedal cart, shared by the shop shelf and the world sprite so both read as the same object.
// It moves because the rider pedals: the crank on the big front wheel turns with the wheels.

const SHELL = '#a8743f';
const SHELL_DARK = '#83552b';
const SCALE = '#c99a5b';
const INSIDE = '#5c3b21';
const STEM = '#6b4a2c';
const TIRE = '#3d3a2c';
const RIM = '#efe4c8';
const PEDAL = '#d7b26a';

/** `back` sits behind a rider (cup interior), `front` in front of them (cup wall, wheels, crank, tiller). */
export type CartPart = 'all' | 'back' | 'front';

type Point = { x: number; y: number };

interface Shape {
  u: number;
  rear: Point;
  front: Point;
  rearR: number;
  frontR: number;
  cup: { x: number; rimY: number; rx: number; depth: number };
  tiller: Point;
}

function shape(x: number, groundY: number, size: number): Shape {
  const u = size / 94;
  const frontR = 13 * u;
  const rearR = 9.5 * u;
  return {
    u,
    rear: { x: x - 25 * u, y: groundY - rearR - 1 * u },
    front: { x: x + 22 * u, y: groundY - frontR - 1 * u },
    rearR,
    frontR,
    cup: { x: x - 2 * u, rimY: groundY - 31 * u, rx: 30 * u, depth: 24 * u },
    tiller: { x: x + 29 * u, y: groundY - 47 * u },
  };
}

/**
 * Draws the cart facing right with its wheels touching `groundY`.
 * `size` is roughly its overall width in pixels; `spin` turns the wheels and the pedal crank (radians).
 */
export function paintCart(
  g: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  size: number,
  spin = 0,
  part: CartPart = 'all',
): void {
  const s = shape(x, groundY, size);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (part !== 'front') paintBack(g, s);
  if (part !== 'back') paintFront(g, s, spin);
  g.restore();
}

function paintBack(g: CanvasRenderingContext2D, { u, cup }: Shape): void {
  // The open top of the cup, seen slightly from above; the rider sits in here.
  g.fillStyle = SHELL_DARK;
  g.beginPath();
  g.ellipse(cup.x, cup.rimY, cup.rx, 6.5 * u, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = INSIDE;
  g.beginPath();
  g.ellipse(cup.x, cup.rimY + 0.6 * u, cup.rx - 3 * u, 4.6 * u, 0, 0, Math.PI * 2);
  g.fill();
  // Acorn stem at the back of the cup.
  g.strokeStyle = STEM;
  g.lineWidth = 3 * u;
  g.beginPath();
  g.moveTo(cup.x - cup.rx + 2 * u, cup.rimY - 1 * u);
  g.quadraticCurveTo(cup.x - cup.rx - 4 * u, cup.rimY - 7 * u, cup.x - cup.rx - 1 * u, cup.rimY - 11 * u);
  g.stroke();
}

function paintFront(g: CanvasRenderingContext2D, s: Shape, spin: number): void {
  const { u, cup } = s;
  // Tiller: a twig from the front rim to a little handle the rider holds.
  g.strokeStyle = STEM;
  g.lineWidth = 2.6 * u;
  g.beginPath();
  g.moveTo(cup.x + cup.rx - 5 * u, cup.rimY + 2 * u);
  g.lineTo(s.tiller.x, s.tiller.y);
  g.lineTo(s.tiller.x + 6 * u, s.tiller.y - 1.5 * u);
  g.stroke();

  // The cup wall: the lower half of an acorn cap with its scaly texture.
  g.save();
  g.beginPath();
  g.ellipse(cup.x, cup.rimY, cup.rx, cup.depth, 0, 0, Math.PI);
  g.closePath();
  g.fillStyle = SHELL;
  g.fill();
  g.clip();
  g.strokeStyle = SCALE;
  g.lineWidth = 1.4 * u;
  for (let row = 0; row < 4; row++) {
    const y = cup.rimY + (row + 0.6) * 6 * u;
    const offset = row % 2 ? 4 * u : 0;
    for (let cx = cup.x - cup.rx + offset; cx < cup.x + cup.rx; cx += 8 * u) {
      g.beginPath();
      g.arc(cx, y, 3.6 * u, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
  }
  g.restore();
  // Rim band where the nut once sat.
  g.strokeStyle = SHELL_DARK;
  g.lineWidth = 3.2 * u;
  g.beginPath();
  g.ellipse(cup.x, cup.rimY, cup.rx, 6.5 * u, 0, 0, Math.PI);
  g.stroke();

  wheel(g, s.rear, s.rearR, u, spin * (s.frontR / s.rearR));
  wheel(g, s.front, s.frontR, u, spin);
  // Pedal crank on the front wheel: it turns with the wheel, so the cart moves only when pedalled.
  const arm = 8 * u;
  for (const side of [0, Math.PI]) {
    const a = spin + side;
    const px = s.front.x + Math.cos(a) * arm;
    const py = s.front.y + Math.sin(a) * arm;
    g.strokeStyle = STEM;
    g.lineWidth = 2.2 * u;
    g.beginPath();
    g.moveTo(s.front.x, s.front.y);
    g.lineTo(px, py);
    g.stroke();
    g.fillStyle = PEDAL;
    g.fillRect(px - 3 * u, py - 1.2 * u, 6 * u, 2.4 * u);
  }
  g.fillStyle = STEM;
  g.beginPath();
  g.arc(s.front.x, s.front.y, 2.2 * u, 0, Math.PI * 2);
  g.fill();
}

function wheel(g: CanvasRenderingContext2D, hub: Point, r: number, u: number, spin: number): void {
  g.fillStyle = '#e7d3a7';
  g.beginPath();
  g.arc(hub.x, hub.y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = TIRE;
  g.lineWidth = 3.4 * u;
  g.stroke();
  g.strokeStyle = RIM;
  g.lineWidth = 1 * u;
  g.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI) / 3;
    const dx = Math.cos(a) * (r - 2 * u);
    const dy = Math.sin(a) * (r - 2 * u);
    g.moveTo(hub.x - dx, hub.y - dy);
    g.lineTo(hub.x + dx, hub.y + dy);
  }
  g.strokeStyle = '#9c7a48';
  g.stroke();
}

/** Where a rider sits in the cup and where the tiller handle is, relative to the cart's centre on the ground line. */
export function cartAnchors(size: number): { seat: Point; grip: Point } {
  const s = shape(0, 0, size);
  return {
    seat: { x: s.cup.x - 2 * s.u, y: s.cup.rimY + 13 * s.u },
    grip: { x: s.tiller.x, y: s.tiller.y },
  };
}

/** Shop shelf preview on the 128×84 item canvas. */
export function cartPreview(canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  paintCart(g, canvas.width / 2, canvas.height - 3, canvas.width * 0.8);
}
