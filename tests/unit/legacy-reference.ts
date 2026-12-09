// Frozen copy of the prototype's hand-written collision data and functions (game.js on main, commit a39a94c).
// Kept only as a reference oracle for tests of the Tiled-map implementation; the game itself never imports this.
// Only the tuple type annotations were added; the numbers and formulas are unchanged.
export const banks: [number, number, number][] = [
  [0, 931, 1106],
  [100, 906, 1080],
  [165, 820, 1022],
  [216, 862, 986],
  [276, 894, 1040],
  [336, 850, 1025],
  [404, 798, 950],
  [462, 816, 981],
  [502, 812, 1048],
  [542, 810, 1048],
  [575, 842, 1008],
  [627, 816, 985],
  [686, 771, 992],
  [740, 762, 991],
  [789, 794, 971],
  [840, 834, 1009],
  [891, 824, 1005],
  [941, 785, 977],
];
export const rects: [number, number, number, number][] = [
  [313, 312, 173, 104],
  [-1070, 304, 168, 94],
  [-689, 699, 90, 33],
  [1256, 76, 94, 61],
  [1281, 263, 192, 100],
  [1452, 834, 148, 76],
  [339, 635, 18, 157],
  [621, 636, 19, 159],
  [343, 774, 288, 30],
  [349, 618, 97, 25],
  [502, 618, 129, 25],
  [1400, 534, 81, 28],
];
export const roots: [number, number, number][] = [
  [-1132, 88, 47],
  [-1005, 148, 25],
  [-534, 145, 29],
  [-309, 174, 27],
  [-298, 407, 26],
  [-722, 693, 25],
  [-1098, 727, 27],
  [-1162, 519, 29],
  [30, 119, 29],
  [196, 60, 30],
  [253, 229, 31],
  [132, 328, 27],
  [391, 87, 24],
  [498, 93, 24],
  [625, 93, 26],
  [1067, 211, 24],
  [1549, 298, 26],
  [1640, 172, 23],
  [1330, 615, 61],
  [59, 875, 33],
  [1650, 465, 25],
];

export const XMIN = -1254;
export const W = 1672;
export const H = 941;

export function riverBounds(y: number): [number, number] {
  for (let i = 1; i < banks.length; i++) {
    if (y <= banks[i]![0]) {
      const [a, l, r] = banks[i - 1]!;
      const [b, L, R] = banks[i]!;
      const k = (y - a) / (b - a);
      return [l + (L - l) * k, r + (R - r) * k];
    }
  }
  return [785, 977];
}

export function isWater(x: number, y: number): boolean {
  const [l, r] = riverBounds(y);
  return x > l - 5 && x < r + 6 && !(y >= 493 && y <= 534 && x >= 804 && x <= 1051);
}

export function clear(x: number, y: number): boolean {
  if (x < XMIN + 23 || y < 23 || x > W - 23 || y > H - 24 || isWater(x, y)) return false;
  return (
    !rects.some(([a, b, w, h]) => x > a - 8 && x < a + w + 8 && y > b - 5 && y < b + h + 6) &&
    !roots.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)
  );
}
