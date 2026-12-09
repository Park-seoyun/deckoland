import type Phaser from 'phaser';

// Painted-looking vector stamps: all art is drawn on a supersampled alpha canvas and keyed to a grid foot point.
const W = 128;
export const STAMP_FOOT = 104 / W;

function ellipse(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  fill: string | CanvasGradient,
): void {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function shape(g: CanvasRenderingContext2D, color: string, ...points: [number, number][]): void {
  g.fillStyle = color;
  g.beginPath();
  points.forEach(([x, y], i) => {
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  g.closePath();
  g.fill();
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.save();
  g.translate(x, y);
  g.scale(1, h / w);
  const soft = g.createRadialGradient(0, 0, 0, 0, 0, w);
  soft.addColorStop(0, '#52632f64');
  soft.addColorStop(0.6, '#6b763c42');
  soft.addColorStop(1, '#6b763c00');
  ellipse(g, 0, 0, w, w, soft);
  g.restore();
}

function tree(g: CanvasRenderingContext2D, kind: string, ready: boolean): void {
  const apple = kind === 'apple';
  shadow(g, 67, 103, 32, 9);
  const bark = g.createLinearGradient(48, 93, 76, 93);
  bark.addColorStop(0, '#bd8243');
  bark.addColorStop(1, '#885837');
  g.fillStyle = bark;
  g.beginPath();
  g.moveTo(50, 104);
  g.quadraticCurveTo(58, 98, 58, 84);
  g.quadraticCurveTo(53, 76, 47, 67);
  g.lineTo(54, 65);
  g.lineTo(63, 77);
  g.quadraticCurveTo(70, 75, 75, 65);
  g.lineTo(80, 70);
  g.quadraticCurveTo(69, 82, 70, 91);
  g.quadraticCurveTo(69, 101, 76, 104);
  g.quadraticCurveTo(66, 107, 61, 104);
  g.quadraticCurveTo(53, 108, 50, 104);
  g.fill();
  const leaf = (x: number, y: number, rx: number, ry: number, light: string, shade: string) => {
    const gradient = g.createLinearGradient(x - rx * 0.55, y - ry, x + rx * 0.3, y + ry);
    gradient.addColorStop(0, light);
    gradient.addColorStop(1, shade);
    ellipse(g, x, y, rx, ry, gradient);
  };
  const green = apple ? '#8bb13b' : '#9db743';
  const dark = apple ? '#547f33' : '#688e36';
  leaf(63, 57, 40, 27, green, '#4d7935');
  leaf(39, 56, 23, 21, '#8dad3d', dark);
  leaf(85, 53, 24, 23, green, dark);
  leaf(62, 38, 28, 29, '#a6bb49', dark);
  leaf(49, 48, 24, 23, apple ? '#9bb942' : '#a4bb4b', '#6c943a');
  leaf(80, 31, 18, 19, '#9eb344', '#799c37');
  leaf(65, 64, 23, 19, '#86a940', dark);
  leaf(84, 56, 20, 18, '#90ab41', dark);
  leaf(41, 43, 11, 10, '#abbf50', '#93aa42');
  leaf(61, 23, 12, 9, '#b0c45c', '#a5b949');
  if (!ready) return;
  for (const [x, y, r] of [
    [42, 55, 8],
    [66, 36, 7],
    [87, 58, 7.5],
  ] as const) {
    ellipse(g, x + 1, y + 3, r + 1, r, '#47662d55');
    const pigment = g.createLinearGradient(x - r, y - r, x + r, y + r);
    pigment.addColorStop(0, apple ? '#f68759' : '#ffcb4d');
    pigment.addColorStop(1, apple ? '#ce4930' : '#ed8734');
    ellipse(g, x, y, r, r * 0.93, pigment);
    ellipse(g, x - r * 0.26, y - r * 0.25, 2.1, 1.7, '#ffcf7caa');
    leaf(x + 2, y - r, 3.9, 2.3, '#6e9f35', '#3f7130');
  }
}

function smallTree(g: CanvasRenderingContext2D): void {
  shadow(g, 65, 103, 13, 4.5);
  g.lineWidth = 2.8;
  g.lineCap = 'round';
  g.strokeStyle = '#7d6738';
  g.beginPath();
  g.moveTo(64, 103);
  g.quadraticCurveTo(64, 93, 65, 80);
  g.stroke();
  ellipse(g, 58, 88, 8, 4.6, '#719635');
  ellipse(g, 71, 82, 8.2, 5.2, '#92ad42');
  ellipse(g, 64, 75, 6.3, 5.3, '#a0b74b');
}

function bench(g: CanvasRenderingContext2D): void {
  shadow(g, 65, 104, 28, 6.3);
  shape(g, '#85562f', [44, 89], [49, 90], [49, 101], [44, 100]);
  shape(g, '#8e5e34', [77, 94], [82, 94], [82, 105], [77, 106]);
  shape(g, '#a56b39', [82, 94], [85, 92], [85, 102], [82, 105]);
  shape(g, '#a56b39', [51, 76], [54, 70], [54, 92], [50, 96]);
  shape(g, '#845632', [84, 81], [88, 78], [85, 98], [81, 102]);
  shape(g, '#c68850', [50, 78], [86, 83], [84, 92], [48, 87]);
  shape(g, '#dda76a', [51, 72], [87, 77], [86, 84], [50, 79]);
  shape(g, '#c89153', [43, 93], [80, 98], [80, 101], [43, 96]);
  shape(g, '#e8b776', [51, 85], [86, 90], [80, 98], [43, 93]);
  g.strokeStyle = '#ac773f77';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(47, 89.5);
  g.lineTo(84, 94.5);
  g.stroke();
}

function mat(g: CanvasRenderingContext2D): void {
  shadow(g, 64, 104, 25, 5.8);
  g.save();
  g.translate(49, 93);
  g.transform(1, 0.13, -0.37, 0.68, 0, 0);
  g.beginPath();
  g.roundRect(0, 0, 39, 28, 2);
  g.clip();
  g.fillStyle = '#ffdfaf';
  g.fillRect(0, 0, 39, 28);
  for (let i = 0; i < 40; i += 10) {
    g.fillStyle = '#b86446a8';
    g.fillRect(i, 0, 5, 28);
  }
  for (let i = 0; i < 30; i += 10) g.fillRect(0, i, 39, 5);
  g.strokeStyle = '#a05f42';
  g.lineWidth = 1.6;
  g.stroke();
  g.restore();
}

export function buildGridArt(textures: Phaser.Textures.TextureManager): void {
  for (const name of ['apple', 'apple-bare', 'orange', 'orange-bare', 'sapling', 'bench', 'mat']) {
    const t = textures.createCanvas(`grid-${name}`, W * 2, W * 2)!;
    const g = t.getContext();
    g.scale(2, 2);
    if (name === 'bench') bench(g);
    else if (name === 'mat') mat(g);
    else if (name === 'sapling') smallTree(g);
    else tree(g, name.split('-')[0]!, !name.endsWith('-bare'));
    t.refresh();
  }
}
