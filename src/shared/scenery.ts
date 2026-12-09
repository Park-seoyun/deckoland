import { type Point, villageMap } from './village';

type XY = readonly [number, number];
/** A cutout in source image coordinates, plus the ground footprint (cx, cy, rx, ry). */
interface PaintedProp {
  name: string;
  outline: readonly XY[];
  foot: readonly [number, number, number, number];
}

const terrain: PaintedProp[] = [
  {
    name: 'plaza-planter-north',
    outline: [
      [1138, 548],
      [1152, 522],
      [1178, 490],
      [1205, 482],
      [1231, 488],
      [1256, 503],
      [1260, 523],
      [1228, 537],
      [1201, 568],
      [1174, 576],
      [1150, 569],
    ],
    foot: [1197, 537, 58, 32],
  },
  {
    name: 'plaza-planter-south',
    outline: [
      [1360, 738],
      [1387, 710],
      [1407, 681],
      [1458, 661],
      [1487, 660],
      [1510, 684],
      [1507, 707],
      [1476, 736],
      [1420, 767],
      [1378, 768],
      [1363, 757],
    ],
    foot: [1436, 727, 70, 32],
  },
  {
    name: 'home-west-shrub',
    outline: [
      [208, 345],
      [218, 320],
      [246, 289],
      [276, 267],
      [305, 262],
      [311, 299],
      [313, 344],
      [279, 363],
      [234, 366],
    ],
    foot: [252, 345, 42, 18],
  },
  {
    name: 'home-east-shrub',
    outline: [
      [493, 296],
      [517, 283],
      [551, 302],
      [568, 324],
      [572, 352],
      [547, 359],
      [514, 355],
      [494, 343],
    ],
    foot: [536, 345, 35, 15],
  },
  {
    name: 'home-step-flowers',
    outline: [
      [277, 398],
      [292, 381],
      [320, 369],
      [339, 389],
      [353, 371],
      [377, 367],
      [394, 370],
      [406, 387],
      [403, 416],
      [379, 427],
      [341, 427],
      [333, 415],
      [302, 417],
      [285, 411],
    ],
    foot: [342, 403, 63, 17],
  },
  {
    name: 'home-right-planter',
    outline: [
      [473, 383],
      [481, 366],
      [507, 358],
      [529, 367],
      [541, 382],
      [541, 405],
      [517, 415],
      [481, 413],
    ],
    foot: [507, 400, 35, 13],
  },

  {
    name: 'village-shrub-path',
    outline: [
      [65, 481],
      [71, 465],
      [91, 448],
      [109, 444],
      [122, 432],
      [150, 431],
      [163, 449],
      [180, 453],
      [192, 468],
      [193, 485],
      [178, 499],
      [86, 502],
      [69, 494],
    ],
    foot: [130, 480, 58, 23],
  },
  {
    name: 'village-shrub-farm',
    outline: [
      [309, 571],
      [315, 550],
      [337, 541],
      [343, 526],
      [368, 523],
      [392, 534],
      [411, 541],
      [430, 557],
      [434, 578],
      [420, 589],
      [408, 589],
      [397, 599],
      [362, 599],
      [354, 584],
      [317, 579],
    ],
    foot: [373, 571, 58, 22],
  },
  {
    name: 'village-shrub-pair',
    outline: [
      [3, 631],
      [13, 610],
      [34, 598],
      [47, 578],
      [69, 579],
      [86, 591],
      [89, 608],
      [101, 618],
      [114, 638],
      [115, 654],
      [94, 664],
      [79, 668],
      [22, 667],
      [4, 657],
    ],
    foot: [57, 641, 55, 24],
  },
  {
    name: 'village-shrub-pair-east',
    outline: [
      [111, 682],
      [117, 665],
      [133, 655],
      [146, 642],
      [172, 644],
      [195, 665],
      [197, 685],
      [187, 695],
      [126, 699],
    ],
    foot: [155, 680, 40, 17],
  },
  {
    name: 'river-east-flowers',
    outline: [
      [1064, 382],
      [1080, 357],
      [1109, 350],
      [1125, 339],
      [1153, 340],
      [1176, 351],
      [1191, 370],
      [1217, 373],
      [1238, 389],
      [1254, 417],
      [1240, 434],
      [1215, 444],
      [1147, 440],
      [1119, 413],
      [1079, 411],
    ],
    foot: [1131, 392, 65, 21],
  },
  {
    name: 'shop-west-shrub',
    outline: [
      [1113, 309],
      [1120, 285],
      [1140, 268],
      [1164, 264],
      [1187, 240],
      [1210, 240],
      [1231, 251],
      [1246, 272],
      [1262, 286],
      [1264, 307],
      [1248, 324],
      [1155, 326],
      [1126, 322],
    ],
    foot: [1190, 306, 72, 21],
  },
  {
    name: 'plaza-east-shrub',
    outline: [
      [1453, 449],
      [1466, 420],
      [1483, 415],
      [1498, 403],
      [1517, 400],
      [1535, 413],
      [1550, 436],
      [1553, 457],
      [1548, 470],
      [1524, 478],
      [1477, 473],
    ],
    foot: [1507, 456, 45, 18],
  },
  {
    name: 'plaza-southwest-shrub',
    outline: [
      [993, 789],
      [997, 774],
      [1014, 764],
      [1026, 751],
      [1048, 752],
      [1060, 767],
      [1073, 770],
      [1084, 789],
      [1079, 802],
      [1060, 811],
      [1005, 808],
    ],
    foot: [1040, 791, 42, 15],
  },
];

const west: PaintedProp[] = [
  {
    name: 'orchard-picnic-shrub',
    outline: [
      [447, 837],
      [451, 820],
      [467, 804],
      [480, 803],
      [493, 787],
      [522, 785],
      [538, 800],
      [547, 818],
      [562, 822],
      [563, 839],
      [550, 849],
      [477, 855],
      [452, 849],
    ],
    foot: [508, 837, 50, 16],
  },
  {
    name: 'orchard-north-shrub',
    outline: [
      [835, 266],
      [850, 242],
      [878, 231],
      [898, 212],
      [924, 204],
      [949, 208],
      [975, 230],
      [992, 241],
      [1002, 267],
      [993, 294],
      [954, 298],
      [869, 294],
      [843, 284],
    ],
    foot: [918, 273, 78, 24],
  },
  {
    name: 'orchard-south-shrub',
    outline: [
      [925, 953],
      [934, 924],
      [966, 906],
      [989, 880],
      [1022, 880],
      [1048, 902],
      [1076, 909],
      [1118, 932],
      [1140, 962],
      [1142, 990],
      [1119, 1004],
      [1044, 1008],
      [998, 999],
      [991, 977],
      [948, 973],
    ],
    foot: [1030, 956, 93, 35],
  },
];

export const ORCHARD_SOURCE = { w: 1448, h: 1086, seam: 0.89 } as const;

/** Same projection used to stretch and fade the orchard into the primary village painting. */
export function orchardPoint(x: number, y: number): Point {
  const { x: left, fade } = villageMap.images.west;
  const { w, h, seam } = ORCHARD_SOURCE;
  const u = x / w;
  const edge = -left * seam;
  return {
    x: left + (u <= seam ? -left * u : edge + ((-left + fade - edge) * (u - seam)) / (1 - seam)),
    y: villageMap.images.west.y + (y * villageMap.height) / h,
  };
}

function compile(props: PaintedProp[], image: 'terrain' | 'west-tile', project: (x: number, y: number) => Point) {
  return props.map(({ name, outline, foot: [x, y, rx, ry] }) => {
    const center = project(x, y);
    const edge = project(x + rx, y + ry);
    return {
      name,
      image,
      polygon: outline.map(([px, py]) => project(px, py)),
      depth: edge.y,
      x: center.x,
      y: center.y,
      rx: edge.x - center.x,
      ry: edge.y - center.y,
    };
  });
}

export const scenery = [
  ...compile(terrain, 'terrain', (x, y) => ({
    x: x + villageMap.images.terrain.x,
    y: y + villageMap.images.terrain.y,
  })),
  ...compile(west, 'west-tile', orchardPoint),
];

export function sceneryBlocked(x: number, y: number): boolean {
  return scenery.some((s) => ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2 < 1);
}
