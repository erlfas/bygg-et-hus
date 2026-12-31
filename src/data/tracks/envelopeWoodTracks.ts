import type {
  CarriedMaterialType,
  DynamicWorkerPose,
  PieceChoreographySegment,
} from '../workerBuildTracks';
import type { WorkerAction } from '../workerAssignments';

interface RawStopItem {
  standPos: [number, number, number];
  workPos: [number, number, number];
  action: WorkerAction;
  pose: DynamicWorkerPose;
  carry: CarriedMaterialType;
  label: string;
  doneBadge?: string;
}

function buildSeries(start: number, end: number, items: RawStopItem[]): PieceChoreographySegment[] {
  const n = Math.max(1, items.length);
  const span = (end - start) / n;
  return items.map((it, i) => ({
    ...it,
    start: start + i * span,
    end: start + (i + 1) * span,
  }));
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

// ============================================================================
// SHARED STEP 9 ROOF WOODWORK GEOMETRY & SEQUENCE DATA (1:1 LOCKED TO 3D MESH)
// ============================================================================
export const STEP9_ROOF_CONSTS = (() => {
  const halfSpan = 3.9;
  const overhangZ = 0.58;
  const totalRun = halfSpan + overhangZ;
  const pitchRad = (34 * Math.PI) / 180;
  const eavesY = 4.22;
  const ridgeY = eavesY + halfSpan * Math.tan(pitchRad);
  const rafterLen = totalRun / Math.cos(pitchRad);
  const roofLengthX = 10.6;
  const eavesTipY = ridgeY - totalRun * Math.tan(pitchRad);

  const counterBattenXs: number[] = [];
  for (let x = -4.8; x <= 4.81; x += 0.6) {
    counterBattenXs.push(Number(x.toFixed(2)));
  }

  const battenOffsets: number[] = [];
  const rows = 15;
  const startD = rafterLen - 0.21;
  const endD = 0.21;
  for (let i = 0; i < rows; i++) {
    battenOffsets.push(startD - (i / (rows - 1)) * (startD - endD));
  }

  return {
    halfSpan,
    overhangZ,
    totalRun,
    pitchRad,
    eavesY,
    ridgeY,
    rafterLen,
    roofLengthX,
    eavesTipY,
    counterBattenXs,
    battenOffsets,
  };
})();

export interface RoofCounterBattenPiece {
  side: 1 | -1;
  /** Sequential 0..33 order on this slope */
  ord: number;
  rx: number;
  midD: number;
  len: number;
  half: 0 | 1;
  ri: number;
}

/**
 * 68 individual 36×48 mm sløyfer: 17 W-truss rafters × 2 lengths (lower 2.58 m + upper 2.58 m) × 2 slopes.
 */
export const STEP9_COUNTER_BATTENS: RoofCounterBattenPiece[] = (() => {
  const { rafterLen, counterBattenXs } = STEP9_ROOF_CONSTS;
  const lowerMidD = rafterLen / 2 + 1.3;
  const upperMidD = rafterLen / 2 - 1.3;
  const out: RoofCounterBattenPiece[] = [];

  for (const side of [1, -1] as const) {
    let ord = 0;
    counterBattenXs.forEach((rx, ri) => {
      out.push({ side, ord: ord++, rx, midD: lowerMidD, len: 2.58, half: 0, ri });
      out.push({ side, ord: ord++, rx, midD: upperMidD, len: 2.58, half: 1, ri });
    });
  }
  return out;
})();

export interface RoofTaklektPiece {
  side: 1 | -1;
  /** Sequential 0..44 order on this slope */
  ord: number;
  row: number;
  dist: number;
  cx: number;
  len: number;
}

/**
 * 90 individual 36×48 mm horizontal taklekter (15 courses × 3 staggered boards × 2 slopes),
 * spliced directly over cc 600 W-trusses in staggered bond (forbandt over takstol, Byggforsk 544.101):
 *  - Even rows: splices at x = -1.8 & x = +1.8 -> [-5.26..-1.802] (3.458 m), [-1.798..+1.798] (3.596 m), [+1.802..+5.26] (3.458 m)
 *  - Odd rows:  splices at x = -1.2 & x = +2.4 -> [-5.26..-1.202] (4.058 m), [-1.198..+2.398] (3.596 m), [+2.402..+5.26] (2.858 m)
 */
export const STEP9_TAKLEKTER: RoofTaklektPiece[] = (() => {
  const { battenOffsets } = STEP9_ROOF_CONSTS;
  const evenBoards: [number, number][] = [
    [-3.531, 3.458],
    [0.0, 3.596],
    [3.531, 3.458],
  ];
  const oddBoards: [number, number][] = [
    [-3.231, 4.058],
    [0.6, 3.596],
    [3.831, 2.858],
  ];

  const out: RoofTaklektPiece[] = [];
  for (const side of [1, -1] as const) {
    let ord = 0;
    for (let r = 0; r < battenOffsets.length; r++) {
      const dist = battenOffsets[r];
      const base = r % 2 === 0 ? evenBoards : oddBoards;
      // Serpentine climb so South roofer (starting near +4.5 SE hopper) and North roofer (starting near -4.5 NW hopper)
      // step cleanly up 355 mm at each gable without teleporting 8 m across the roof!
      const reverse = side === 1 ? r % 2 === 0 : r % 2 === 1;
      const ordered = reverse ? [base[2], base[1], base[0]] : base;
      for (const [cx, len] of ordered) {
        out.push({ side, ord: ord++, row: r, dist, cx, len });
      }
    }
  }
  return out;
})();

export interface RoofMonelektPiece {
  ord: number;
  cx: number;
  len: number;
}

/** 3 × ~3.53 m 48×55 mm ridge batten boards spliced over W-trusses at x = -1.8 and x = +1.8 */
export const STEP9_MONELEKTER: RoofMonelektPiece[] = [
  { ord: 0, cx: -3.551, len: 3.498 },
  { ord: 1, cx: 0.0, len: 3.596 },
  { ord: 2, cx: 3.551, len: 3.498 },
];

// ============================================================================
// SHARED STEP 10 WALL BATTEN GEOMETRY & SEQUENCE DATA (1:1 LOCKED TO 3D MESH)
// ============================================================================
export type FacadeWallId = 'front' | 'east' | 'back' | 'west';

export interface WallBattenPiece {
  wall: FacadeWallId;
  ord: number;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  floor: 1 | 2;
}

/**
 * 52 individual vertical 23×48 mm air-gap sløyfer split into 1st-floor (2.44 m, Y=0.04..2.48)
 * and 2nd-floor (1.69 m, Y=2.50..4.19) boards across 4 independent wall sequences.
 */
export const STEP10_VERTICAL_SLOYFER: Record<FacadeWallId, WallBattenPiece[]> = (() => {
  const frontXs = [-4.6, -3.4, -2.2, -0.4, 0.6, 2.5, 4.6];
  const backXs = [-4.6, -3.65, -2.55, -1.2, 0.2, 3.05, 4.6];
  const sideZs = [-3.4, -2.2, -1.0, 1.0, 2.2, 3.4];

  const makeZWall = (wall: 'front' | 'back', xs: number[], zPos: number): WallBattenPiece[] => {
    const list: WallBattenPiece[] = [];
    let ord = 0;
    // 1st floor left -> right
    for (const x of xs) {
      list.push({ wall, ord: ord++, x, y: 1.26, z: zPos, sx: 0.048, sy: 2.44, sz: 0.023, floor: 1 });
    }
    // 2nd floor right -> left on scaffolding
    for (let i = xs.length - 1; i >= 0; i--) {
      list.push({ wall, ord: ord++, x: xs[i], y: 3.345, z: zPos, sx: 0.048, sy: 1.69, sz: 0.023, floor: 2 });
    }
    return list;
  };

  const makeXWall = (wall: 'east' | 'west', zs: number[], xPos: number): WallBattenPiece[] => {
    const list: WallBattenPiece[] = [];
    let ord = 0;
    // 1st floor -Z -> +Z
    for (const z of zs) {
      list.push({ wall, ord: ord++, x: xPos, y: 1.26, z, sx: 0.023, sy: 2.44, sz: 0.048, floor: 1 });
    }
    // 2nd floor +Z -> -Z on scaffolding
    for (let i = zs.length - 1; i >= 0; i--) {
      list.push({ wall, ord: ord++, x: xPos, y: 3.345, z: zs[i], sx: 0.023, sy: 1.69, sz: 0.048, floor: 2 });
    }
    return list;
  };

  return {
    front: makeZWall('front', frontXs, 3.924),
    east: makeXWall('east', sideZs, 4.814),
    back: makeZWall('back', backXs, -3.934),
    west: makeXWall('west', sideZs, -4.834),
  };
})();

/**
 * 70 individual horizontal 23×48 mm spikerlekter cc 600 mm across 4 independent wall sequences —
 * every single plank split to realistic carpentry lengths ≤ 3.84 m and trimmed around all openings!
 */
export const STEP10_HORIZ_SPIKERLEKTER: Record<FacadeWallId, WallBattenPiece[]> = (() => {
  const pitchRad = STEP9_ROOF_CONSTS.pitchRad;
  const h445HalfZ = Math.max(0.4, (6.72 - 4.45) / Math.tan(pitchRad) - 0.14);
  const h445Len = Number(Math.max(0.3, h445HalfZ - 0.62).toFixed(3));
  const h445Mid = Number((0.62 + h445Len / 2).toFixed(3));
  const h515HalfZ = Math.max(0.4, (6.72 - 5.15) / Math.tan(pitchRad) - 0.14);
  const h515Len = Number((h515HalfZ - 0.002).toFixed(3));
  const h515Mid = Number((h515HalfZ / 2 + 0.001).toFixed(3));

  const buildZRows = (
    wall: 'front' | 'back',
    zPos: number,
    rows: { y: number; floor: 1 | 2; segs: [number, number][] }[]
  ): WallBattenPiece[] => {
    const out: WallBattenPiece[] = [];
    let ord = 0;
    for (const r of rows) {
      for (const [cx, len] of r.segs) {
        out.push({ wall, ord: ord++, x: cx, y: r.y, z: zPos, sx: len, sy: 0.048, sz: 0.018, floor: r.floor });
      }
    }
    return out;
  };

  const buildXRows = (
    wall: 'east' | 'west',
    xPos: number,
    rows: { y: number; floor: 1 | 2; segs: [number, number][] }[]
  ): WallBattenPiece[] => {
    const out: WallBattenPiece[] = [];
    let ord = 0;
    for (const r of rows) {
      for (const [cz, len] of r.segs) {
        out.push({ wall, ord: ord++, x: xPos, y: r.y, z: cz, sx: 0.016, sy: 0.048, sz: len, floor: r.floor });
      }
    }
    return out;
  };

  const front = buildZRows('front', 3.936, [
    { y: 0.38, floor: 1, segs: [[-3.25, 3.0], [0.662, 2.673], [3.339, 2.673]] },
    { y: 1.05, floor: 1, segs: [[4.45, 0.62], [2.5, 0.32], [0.08, 1.48], [-3.25, 3.0]] },
    { y: 1.72, floor: 1, segs: [[-3.25, 3.0], [0.08, 1.48], [2.5, 0.32], [4.45, 0.62]] },
    { y: 2.38, floor: 2, segs: [[3.176, 3.168], [0.0, 3.176], [-3.176, 3.168]] },
    { y: 3.05, floor: 2, segs: [[-2.981, 3.558], [0.4, 3.196], [3.381, 2.758]] },
    { y: 3.72, floor: 2, segs: [[3.176, 3.168], [0.0, 3.176], [-3.176, 3.168]] },
  ]);

  const back = buildZRows('back', -3.946, [
    { y: 0.38, floor: 1, segs: [[-3.176, 3.168], [0.0, 3.176], [3.176, 3.168]] },
    { y: 1.05, floor: 1, segs: [[3.8, 1.9], [-0.344, 2.948], [-3.296, 2.948]] },
    { y: 1.72, floor: 1, segs: [[-4.16, 1.22], [-0.75, 3.8], [3.8, 1.9]] },
    { y: 2.38, floor: 2, segs: [[3.176, 3.168], [0.0, 3.176], [-3.176, 3.168]] },
    { y: 3.05, floor: 2, segs: [[-2.981, 3.558], [0.4, 3.196], [3.381, 2.758]] },
    { y: 3.72, floor: 2, segs: [[3.176, 3.168], [0.0, 3.176], [-3.176, 3.168]] },
  ]);

  const east = buildXRows('east', 4.832, [
    { y: 0.38, floor: 1, segs: [[-1.911, 3.818], [1.911, 3.818]] },
    { y: 1.05, floor: 1, segs: [[2.32, 2.94], [-2.32, 2.94]] },
    { y: 1.72, floor: 1, segs: [[-2.32, 2.94], [2.32, 2.94]] },
    { y: 2.38, floor: 2, segs: [[1.911, 3.818], [-1.911, 3.818]] },
    { y: 3.05, floor: 2, segs: [[-1.9, 3.838], [1.922, 3.796]] },
    { y: 3.72, floor: 2, segs: [[2.2, 3.1], [-2.2, 3.1]] },
    { y: 4.45, floor: 2, segs: [[-h445Mid, h445Len], [h445Mid, h445Len]] },
    { y: 5.15, floor: 2, segs: [[h515Mid, h515Len], [-h515Mid, h515Len]] },
  ]);

  const west = buildXRows('west', -4.852, [
    { y: 0.38, floor: 1, segs: [[-1.911, 3.818], [1.911, 3.818]] },
    { y: 1.05, floor: 1, segs: [[1.922, 3.796], [-1.9, 3.838]] },
    { y: 1.72, floor: 1, segs: [[-1.911, 3.818], [1.911, 3.818]] },
    { y: 2.38, floor: 2, segs: [[1.911, 3.818], [-1.911, 3.818]] },
    { y: 3.05, floor: 2, segs: [[-1.9, 3.838], [1.922, 3.796]] },
    { y: 3.72, floor: 2, segs: [[2.2, 3.1], [-2.2, 3.1]] },
    { y: 4.45, floor: 2, segs: [[-h445Mid, h445Len], [h445Mid, h445Len]] },
    { y: 5.15, floor: 2, segs: [[h515Mid, h515Len], [-h515Mid, h515Len]] },
  ]);

  return { front, east, back, west };
})();

// ============================================================================
// STEP 9, 10, 11 CARPENTER CHOREOGRAPHY BUILDER
// ============================================================================
export function getEnvelopeStepTrack(
  step: 9 | 10 | 11,
  workerIdx: number
): PieceChoreographySegment[] {
  if (step === 9) {
    return buildStep9Track(workerIdx);
  }
  if (step === 10) {
    return buildStep10Track(workerIdx);
  }
  return buildStep11Track(workerIdx);
}

// ----------------------------------------------------------------------------
// STEP 9: Undertak -> 68 Sløyfer -> Takfotkasse -> Renner -> 90 Taklekter +
//         Lektemål + 3 Mønelekter -> 600 Takstein -> Møne/Pipe -> 32 Vindskibord -> Snøfanger/Takstige
// ----------------------------------------------------------------------------
function buildStep9Track(workerIdx: number): PieceChoreographySegment[] {
  const {
    halfSpan,
    totalRun,
    pitchRad,
    ridgeY,
    rafterLen,
    eavesTipY,
    battenOffsets,
  } = STEP9_ROOF_CONSTS;

  const slopePoint = (side: 1 | -1, d: number, nOff: number): [number, number] => {
    const y = ridgeY - d * Math.sin(pitchRad) + Math.cos(pitchRad) * nOff;
    const z = side * (d * Math.cos(pitchRad) + Math.sin(pitchRad) * nOff);
    return [Number(y.toFixed(3)), Number(z.toFixed(3))];
  };

  const slopePos3D = (x: number, side: 1 | -1, d: number, nOff: number): [number, number, number] => {
    const [y, z] = slopePoint(side, d, nOff);
    return [x, y, z];
  };

  const side: 1 | -1 = workerIdx === 0 ? 1 : -1;
  const sideLabel = side === 1 ? 'sør' : 'nord';
  const scaffZ = side * 5.1;

  // 1) 0.00..0.08: 3 overlapping underlayment strips unrolling left -> right + 0.08..0.10: 2 green seam tapes
  const underlayStops: RawStopItem[] = [
    { standPos: [-3.9, 4.03, scaffZ], workPos: [-3.9, 4.28, side * 3.95], action: 'trowel', pose: 'stand', carry: 'membrane', label: `Ruller ut undertak ${sideLabel} (rad 1/3 V)` },
    { standPos: [3.8, 4.03, scaffZ], workPos: [3.8, 4.28, side * 3.95], action: 'trowel', pose: 'stand', carry: 'membrane', label: `Fester undertak langs takfot ${sideLabel} (rad 1/3 H)`, doneBadge: '+1 Rad 1 ✓' },
    { standPos: [-3.6, 4.03, scaffZ], workPos: [-3.6, 4.95, side * 2.85], action: 'trowel', pose: 'reach', carry: 'membrane', label: `Ruller midtre undertak ${sideLabel} (rad 2/3 V)` },
    { standPos: [3.6, 4.03, scaffZ], workPos: [3.6, 4.95, side * 2.85], action: 'trowel', pose: 'reach', carry: 'membrane', label: `Strammer midtre undertak ${sideLabel} (rad 2/3 H)`, doneBadge: '+1 Rad 2 ✓' },
    { standPos: [-3.4, 4.03, scaffZ], workPos: [-3.4, 5.45, side * 2.15], action: 'trowel', pose: 'reach', carry: 'membrane', label: `Ruller øvre undertak mot møne ${sideLabel} (rad 3/3 V)` },
    { standPos: [3.4, 4.03, scaffZ], workPos: [3.4, 5.45, side * 2.15], action: 'trowel', pose: 'reach', carry: 'membrane', label: `Ferdigstiller undertak ${sideLabel} (rad 3/3 H)`, doneBadge: `+1 Undertak ${sideLabel} ✓` },
  ];

  const tapeStops: RawStopItem[] = [
    { standPos: [-2.8, 4.03, scaffZ], workPos: [-2.8, 4.82, side * 2.95], action: 'trowel', pose: 'stand', carry: 'none', label: `Klemteiper nedre undertak-skjøt (${sideLabel})` },
    { standPos: [2.8, 4.03, scaffZ], workPos: [2.8, 5.42, side * 2.15], action: 'trowel', pose: 'reach', carry: 'none', label: `Klemteiper øvre undertak-skjøt (${sideLabel})`, doneBadge: '+2 Skjøter teipet ✓' },
  ];

  // 2) 0.10..0.17: 34 individual 36×48 sløyfer on this slope (17 rafters × lower 2.58 m + upper 2.58 m)
  const slopeSloyfer = STEP9_COUNTER_BATTENS.filter((p) => p.side === side);
  const sloyfeStops: RawStopItem[] = slopeSloyfer.map((p) => {
    const sx = clamp(p.rx, -4.45, 4.45);
    if (p.half === 0) {
      const [wy, wz] = slopePoint(side, 4.55, 0.14);
      return {
        standPos: [sx, 4.03, side * 5.02],
        workPos: [p.rx, wy, wz],
        action: 'hammer',
        pose: 'kneel',
        carry: 'batten',
        label: `Spikrer nedre 36×48 sløyfe (2,58 m) takstol #${p.ri + 1}/17`,
      };
    }
    const [wy, wz] = slopePoint(side, 2.55, 0.14);
    return {
      standPos: [sx, 4.21, side * 4.18],
      workPos: [p.rx, wy, wz],
      action: 'hammer',
      pose: 'reach',
      carry: 'batten',
      label: `Spikrer øvre 36×48 sløyfe (2,58 m) takstol #${p.ri + 1}/17`,
      doneBadge: p.ri % 2 === 0 || p.ri === 16 ? `Sløyfe #${p.ri + 1} ✓` : undefined,
    };
  });

  // 3) 0.17..0.23: Spalteventilert takfotkasse & forkantbord (4 layers × 3 sections = 12 stops per slope!)
  const eavesSecXs = [-3.54, 0, 3.54];
  const eavesLayerSpecs: {
    name: string;
    wy: number;
    wz: number;
    carry: CarriedMaterialType;
    action: WorkerAction;
    badge: string;
  }[] = [
    { name: 'indre underkledning & insektnett', wy: Number((eavesTipY - 0.15).toFixed(3)), wz: Number((side * (halfSpan + 0.18)).toFixed(3)), carry: 'board', action: 'hammer', badge: '+1 Underkledning ✓' },
    { name: 'ytre takfotbord (luftespalte)', wy: Number((eavesTipY - 0.15).toFixed(3)), wz: Number((side * (halfSpan + 0.48)).toFixed(3)), carry: 'board', action: 'hammer', badge: '+1 Takfotkasse ✓' },
    { name: 'hvitmalt forkantbord (3,55 m)', wy: Number((eavesTipY - 0.01).toFixed(3)), wz: Number((side * (totalRun + 0.03)).toFixed(3)), carry: 'batten', action: 'hammer', badge: '+1 Forkantbord ✓' },
    { name: 'takfotbeslag & ventilert fuglebånd', wy: Number((eavesTipY + 0.13).toFixed(3)), wz: Number((side * (totalRun + 0.04)).toFixed(3)), carry: 'batten', action: 'drill', badge: '+1 Takfotbeslag ✓' },
  ];

  const eavesStops: RawStopItem[] = [];
  eavesLayerSpecs.forEach((layer) => {
    eavesSecXs.forEach((sx, si) => {
      eavesStops.push({
        standPos: [clamp(sx, -4.4, 4.4), 4.03, scaffZ],
        workPos: [sx, layer.wy, layer.wz],
        action: layer.action,
        pose: 'kneel',
        carry: layer.carry,
        label: `Monterer ${layer.name} (${si + 1}/3 ${sideLabel})`,
        doneBadge: si === 2 ? layer.badge : undefined,
      });
    });
  });

  // 4) 0.23..0.26: 9 Takrennekroker + 3 Takrenne-lengder (3,57 m) + 1 Utløpstrakt (13 stops per slope!)
  const hookXs = [-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8];
  const gutterSecXs = side === 1 ? [-3.57, 0, 3.57] : [3.57, 0, -3.57];
  const hopperX = side === 1 ? 4.92 : -4.92;
  const gutterStops: RawStopItem[] = [
    ...hookXs.map((hx, hi) => ({
      standPos: [clamp(hx, -4.45, 4.45), 4.03, scaffZ] as [number, number, number],
      workPos: [hx, Number((eavesTipY + 0.03).toFixed(3)), Number((side * (totalRun + 0.095)).toFixed(3))] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose: 'kneel' as DynamicWorkerPose,
      carry: 'bolt' as CarriedMaterialType,
      label: `Skrur takrennekrok #${hi + 1}/9 (3 mm/m fall ${sideLabel})`,
      doneBadge: hi === 8 ? '+9 Rennekroker ✓' : undefined,
    })),
    ...gutterSecXs.map((gx, gi) => ({
      standPos: [clamp(gx, -4.4, 4.4), 4.03, scaffZ] as [number, number, number],
      workPos: [gx, Number((eavesTipY + 0.02).toFixed(3)), Number((side * (totalRun + 0.1)).toFixed(3))] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose: 'kneel' as DynamicWorkerPose,
      carry: 'pipe' as CarriedMaterialType,
      label: `Klikker inn takrenne-lengde ${gi + 1}/3 (3,57 m ${sideLabel})`,
      doneBadge: gi === 2 ? '+1 Takrenne ✓' : undefined,
    })),
    {
      standPos: [clamp(hopperX, -4.5, 4.5), 4.03, scaffZ],
      workPos: [hopperX, Number((eavesTipY - 0.03).toFixed(3)), Number((side * (totalRun + 0.1)).toFixed(3))],
      action: 'drill',
      pose: 'kneel',
      carry: 'pipe',
      label: `Monterer utløpstrakt ${side === 1 ? 'SØ' : 'NV'} før taklekter`,
      doneBadge: '+1 Utløpstrakt ✓',
    },
  ];

  // 5) 0.26..0.385: 45 individual 36×48 taklekter per slope (15 courses × 3 staggered boards) + 355 mm lektemål
  const slopeTaklekter = STEP9_TAKLEKTER.filter((p) => p.side === side);
  const taklektStops: RawStopItem[] = slopeTaklekter.map((p, idx) => {
    const [wy, wz] = slopePoint(side, p.dist, 0.18);
    let standPos: [number, number, number];
    if (p.row === 0) {
      standPos = [clamp(p.cx, -4.45, 4.45), 4.03, side * 5.05];
    } else {
      const standD = battenOffsets[p.row - 1];
      const [sy, sz] = slopePoint(side, standD, 0.19);
      standPos = [clamp(p.cx, -4.5, 4.5), sy, sz];
    }
    const boardInRow = (idx % 3) + 1;
    return {
      standPos,
      workPos: [p.cx, wy, wz],
      action: 'hammer',
      pose: 'kneel',
      carry: 'batten',
      label: `Spikrer 36×48 taklekt rad ${p.row + 1}/15 (${boardInRow}/3 · lektemål 355 mm)`,
      doneBadge: boardInRow === 3 ? `Lekt-rad ${p.row + 1} ✓` : undefined,
    };
  });

  // 5b) 0.385..0.40: 3 × 3.53 m 48×55 mønelekt boards along the ridge
  const [ridgeStandY, ridgeStandZ] = slopePoint(side, 0.48, 0.19);
  const monelektStops: RawStopItem[] = STEP9_MONELEKTER.map((m, mi) => ({
    standPos: [clamp(m.cx, -4.4, 4.4), ridgeStandY, ridgeStandZ],
    workPos: [m.cx, Number((ridgeY + 0.18).toFixed(3)), 0],
    action: 'hammer',
    pose: 'kneel',
    carry: 'batten',
    label:
      side === 1
        ? `Spikrer 48×55 mønelekt #${mi + 1}/3 (${m.len.toFixed(2)} m)`
        : `Retter inn & fester 48×55 mønelekt #${mi + 1}/3 i mønebrakett`,
    doneBadge: mi === 2 ? '+3 Mønelekter ✓' : undefined,
  }));

  // 6) 0.40..0.78: 45 tile-laying stops per slope (15 rows × 3 stops right-to-left)
  const tileStops: RawStopItem[] = [];
  for (let r = 0; r < battenOffsets.length; r++) {
    const dist = battenOffsets[r];
    const standD = Math.min(rafterLen - 0.3, dist + 0.16);
    const [standY, standZ] = slopePoint(side, standD, 0.19);
    const [workY, workZ] = slopePoint(side, dist, 0.22);
    const rowXs = [4.4, 0.0, -4.4];
    rowXs.forEach((tx, ci) => {
      tileStops.push({
        standPos: [Math.max(-4.65, tx - 0.45), standY, standZ],
        workPos: [tx, workY, workZ],
        action: 'hammer',
        pose: 'kneel',
        carry: 'roofTile',
        label: `Legger takstein rad ${r + 1}/15 (${ci === 0 ? 'høyre' : ci === 1 ? 'midt' : 'venstre'} ${sideLabel})`,
        doneBadge: ci === 2 ? `Rad ${r + 1} ✓` : undefined,
      });
    });
  }

  // 7) 0.78..0.84: Ridge roll (0.78..0.795), 26 ridge cap tiles (0.795..0.83), cowls & chimney flashing (0.82..0.84)
  const ridgeAndCowlSegments: PieceChoreographySegment[] =
    workerIdx === 0
      ? [
          ...buildSeries(0.78, 0.795, [
            { standPos: [-3.2, ridgeStandY, ridgeStandZ], workPos: [-3.2, Number((ridgeY + 0.215).toFixed(3)), 0], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Ruller ut ventilert mønebånd (vest -> midt)' },
            { standPos: [3.2, ridgeStandY, ridgeStandZ], workPos: [3.2, Number((ridgeY + 0.215).toFixed(3)), 0], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Fester ventilert mønebånd langs hele mønet', doneBadge: '+1 Mønebånd ✓' },
          ]),
          ...buildSeries(0.795, 0.83, [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5].map((rx, idx) => ({
            standPos: [rx, ridgeStandY, ridgeStandZ] as [number, number, number],
            workPos: [rx, Number((ridgeY + 0.2).toFixed(3)), 0] as [number, number, number],
            action: 'hammer' as WorkerAction,
            pose: 'kneel' as DynamicWorkerPose,
            carry: 'roofTile' as CarriedMaterialType,
            label: `Skrur mønepanner m/møneklammer (${idx + 1}/6)`,
            doneBadge: idx === 5 ? '+26 Mønepanner ✓' : undefined,
          }))),
          ...buildSeries(0.83, 0.84, [
            { standPos: [4.6, ridgeStandY, ridgeStandZ], workPos: [5.3, Number((ridgeY + 0.24).toFixed(3)), 0], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Skrur møneendelokk øst & vest', doneBadge: '+2 Endelokk ✓' },
            { standPos: slopePos3D(-2.9, 1, 3.45, 0.22), workPos: [-2.9, Number((ridgeY - 2.55 * Math.tan(pitchRad) + 0.35).toFixed(3)), 2.55], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Monterer luftehatt avløp & snøbryter sør', doneBadge: '+1 Luftehatt ✓' },
          ]),
        ]
      : [
          ...buildSeries(0.78, 0.815, [
            { standPos: slopePos3D(-1.1, -1, 2.45, 0.22), workPos: [-1.1, Number((ridgeY - 1.65 * Math.tan(pitchRad) + 0.35).toFixed(3)), -1.65], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Monterer isolert avtrekkshatt nordside', doneBadge: '+1 Takhatt ✓' },
            { standPos: slopePos3D(-0.85, -1, 4.15, 0.22), workPos: [-0.85, Number((ridgeY - 3.15 * Math.tan(pitchRad) + 0.32).toFixed(3)), -3.15], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Monterer isolert Ø110 radonhatt m/snøbryter', doneBadge: '+1 Radonhatt ✓' },
          ]),
          ...buildSeries(0.815, 0.84, [
            { standPos: slopePos3D(1.2, -1, 1.38, 0.22), workPos: [1.2, Number((ridgeY - 0.6 * Math.tan(pitchRad) + 0.25).toFixed(3)), -0.6], action: 'hammer', pose: 'kneel', carry: 'bolt', label: 'Tilpasser undertak & skjørt rundt pipe' },
            { standPos: slopePos3D(1.2, -1, 1.32, 0.22), workPos: [1.2, Number((ridgeY - 0.6 * Math.tan(pitchRad) + 0.42).toFixed(3)), -0.6], action: 'hammer', pose: 'kneel', carry: 'bolt', label: 'Fester 4-sidig pipebeslag & snøbryter over pipe', doneBadge: '+1 Pipebeslag ✓' },
          ]),
        ];

  // 8) 0.84..0.92: 16 individual ~2.75 m bargeboard pieces per gable!
  //    Lars builds West gable (vx = -5.3), Eirik builds East gable (vx = +5.3) in parallel!
  //    Order per gable: South rake (side = +1) -> North rake (side = -1):
  //      0: underkledning (lower -> upper)
  //      1: indre vindski (lower -> upper)
  //      2: dekkbord / ytre vindski (lower -> upper)
  //      3: vindskibeslag (lower -> upper)
  const vx = workerIdx === 0 ? -5.3 : 5.3;
  const gSign = Math.sign(vx);
  const gName = workerIdx === 0 ? 'vestgavl' : 'østgavl';
  const bargeLayers: {
    name: string;
    nOff: number;
    xOff: number;
    len: number;
    carry: CarriedMaterialType;
    action: WorkerAction;
    badge: string;
  }[] = [
    { name: 'gavl-underkledning', nOff: -0.132, xOff: -gSign * 0.23, len: rafterLen + 0.08, carry: 'board', action: 'hammer', badge: '+2 Underkledning ✓' },
    { name: 'indre vindski', nOff: 0.085, xOff: 0, len: rafterLen + 0.12, carry: 'beam', action: 'hammer', badge: '+2 Indre vindski ✓' },
    { name: 'ytre dekkbord', nOff: 0.145, xOff: gSign * 0.032, len: rafterLen + 0.13, carry: 'batten', action: 'hammer', badge: '+2 Dekkbord ✓' },
    { name: 'vindskibeslag', nOff: 0.275, xOff: gSign * 0.015, len: rafterLen + 0.15, carry: 'batten', action: 'drill', badge: '+2 Vindskibeslag ✓' },
  ];

  const bargeStops: RawStopItem[] = [];
  for (const rakeSide of [1, -1] as const) {
    const rakeLabel = rakeSide === 1 ? 'sør' : 'nord';
    for (const bl of bargeLayers) {
      for (const half of [0, 1] as const) {
        const dCenter = rafterLen / 2 + (half === 0 ? bl.len / 4 : -bl.len / 4);
        const [wy, wz] = slopePoint(rakeSide, dCenter, bl.nOff);
        const standD = half === 0 ? 3.85 : 1.48;
        const [sy, sz] = slopePoint(rakeSide, standD, 0.23);
        bargeStops.push({
          standPos: [gSign * 4.62, sy, sz],
          workPos: [Number((vx + bl.xOff).toFixed(3)), wy, wz],
          action: bl.action,
          pose: 'kneel',
          carry: bl.carry,
          label: `Spikrer ${half === 0 ? 'nedre' : 'øvre'} ${bl.name} (2,76 m ${gName} ${rakeLabel})`,
          doneBadge: half === 1 ? bl.badge : undefined,
        });
      }
    }
  }

  // 9) 0.92..0.96: Snow guards (Lars South 7 brackets + 2 rails; Eirik North 4 brackets + 2 rails)
  //    0.96..1.00: Roof ladder, 12 rungs & sweep platform at x = 1.85 (Lars South; Eirik North safety check)
  const snowAndLadderSegments: PieceChoreographySegment[] =
    workerIdx === 0
      ? [
          ...buildSeries(0.92, 0.946, [-3.9, -2.7, -1.5, -0.3, 0.9, 2.1, 3.3].map((bx, bi) => ({
            standPos: [clamp(bx, -4.4, 4.4), 4.03, 5.1] as [number, number, number],
            workPos: [bx, Number((eavesTipY + 0.62).toFixed(3)), Number((totalRun - 0.56).toFixed(3))] as [number, number, number],
            action: 'drill' as WorkerAction,
            pose: 'stand' as DynamicWorkerPose,
            carry: 'bolt' as CarriedMaterialType,
            label: `Bolter snøfangerkonsoll #${bi + 1}/7 i takstol sør`,
            doneBadge: bi === 6 ? '+7 Konsoller ✓' : undefined,
          }))),
          ...buildSeries(0.946, 0.96, [
            { standPos: [-1.8, 4.03, 5.1], workPos: [-1.8, Number((eavesTipY + 0.63).toFixed(3)), Number((totalRun - 0.55).toFixed(3))], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Trer nedre snøfangerrør sør (§ 10-3)' },
            { standPos: [1.6, 4.03, 5.1], workPos: [1.6, Number((eavesTipY + 0.72).toFixed(3)), Number((totalRun - 0.55).toFixed(3))], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Låser øvre snøfangerrør sør', doneBadge: '+1 Snøfanger sør ✓' },
          ]),
          ...buildSeries(0.96, 1.0, [
            { standPos: slopePos3D(1.38, 1, 4.5, 0.23), workPos: slopePos3D(1.85, 1, 4.1, 0.28), action: 'drill', pose: 'kneel', carry: 'batten', label: 'Fester vanger for takstige (§ 12-18)', doneBadge: '+2 Stigevanger ✓' },
            { standPos: slopePos3D(1.38, 1, 3.6, 0.23), workPos: slopePos3D(1.85, 1, 3.3, 0.28), action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Skrur stigetrinn #1–4 på takstige' },
            { standPos: slopePos3D(1.38, 1, 2.5, 0.23), workPos: slopePos3D(1.85, 1, 2.1, 0.28), action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Skrur stigetrinn #5–8 på takstige' },
            { standPos: slopePos3D(1.38, 1, 1.35, 0.23), workPos: slopePos3D(1.85, 1, 0.96, 0.28), action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Skrur stigetrinn #9–12 opp til møne', doneBadge: '+12 Stigetrinn ✓' },
            { standPos: slopePos3D(1.15, 1, 0.85, 0.23), workPos: [1.5, Number((ridgeY - 0.52 * Math.sin(pitchRad) + 0.35).toFixed(3)), Number((0.52 * Math.cos(pitchRad) + 0.24).toFixed(3))], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter feieplattform, rekkverk & EN 795 sikringsøyer', doneBadge: '+1 Feieplattform ✓' },
          ]),
        ]
      : [
          ...buildSeries(0.92, 0.946, [-1.2, 0.2, 1.6, 3.0].map((bx, bi) => ({
            standPos: [bx, 4.03, -5.1] as [number, number, number],
            workPos: [bx, Number((eavesTipY + 0.62).toFixed(3)), Number(-(totalRun - 0.56).toFixed(3))] as [number, number, number],
            action: 'drill' as WorkerAction,
            pose: 'stand' as DynamicWorkerPose,
            carry: 'bolt' as CarriedMaterialType,
            label: `Bolter snøfangerkonsoll #${bi + 1}/4 i takstol nord`,
            doneBadge: bi === 3 ? '+4 Konsoller ✓' : undefined,
          }))),
          ...buildSeries(0.946, 0.96, [
            { standPos: [0.2, 4.03, -5.1], workPos: [0.2, Number((eavesTipY + 0.63).toFixed(3)), Number(-(totalRun - 0.55).toFixed(3))], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Monterer nedre snøfangerrør nord' },
            { standPos: [1.8, 4.03, -5.1], workPos: [1.8, Number((eavesTipY + 0.72).toFixed(3)), Number(-(totalRun - 0.55).toFixed(3))], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Låser øvre snøfangerrør nord', doneBadge: '+1 Snøfanger nord ✓' },
          ]),
          ...buildSeries(0.96, 1.0, [
            { standPos: slopePos3D(1.85, -1, 0.65, 0.23), workPos: [1.85, Number((ridgeY + 0.25).toFixed(3)), 0.05], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter mønebøyle for takstige over mønekam', doneBadge: '+1 Mønebøyle ✓' },
            { standPos: slopePos3D(-1.5, -1, 0.65, 0.23), workPos: [-1.55, Number((ridgeY + 0.24).toFixed(3)), 0.16], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer EN 795 fallsikringsøyer & taktetting', doneBadge: '+1 Tak godkjent ✓' },
          ]),
        ];

  return [
    ...buildSeries(0.0, 0.08, underlayStops),
    ...buildSeries(0.08, 0.1, tapeStops),
    ...buildSeries(0.1, 0.17, sloyfeStops),
    ...buildSeries(0.17, 0.23, eavesStops),
    ...buildSeries(0.23, 0.26, gutterStops),
    ...buildSeries(0.26, 0.385, taklektStops),
    ...buildSeries(0.385, 0.4, monelektStops),
    ...buildSeries(0.4, 0.78, tileStops),
    ...ridgeAndCowlSegments,
    ...buildSeries(0.84, 0.92, bargeStops),
    ...snowAndLadderSegments,
  ];
}

// ----------------------------------------------------------------------------
// STEP 10: Vindsperre -> Tape -> Musebånd -> Delt 23×48 Sløyfer (1. + 2. etg) ->
//          Delt 23×48 Spikerlekter (≤ 3,84 m) -> 16-Stopps Kledning ->
//          16-Bords 19×148 Hjørnekasser & Delt Gavl-Vannbord
// ----------------------------------------------------------------------------
function buildStep10Track(workerIdx: number): PieceChoreographySegment[] {
  const longPlateXs = Array.from({ length: 8 }, (_, i) => Number((-4.82 + (i + 0.5) * (9.64 / 8)).toFixed(2)));
  const gablePlateZs = Array.from({ length: 6 }, (_, i) => Number((-3.92 + (i + 0.5) * (7.84 / 6)).toFixed(2)));

  // Helper: 16 progressive cladding stops along exact BoardByBoardCladding sweep (-span/2 -> +span/2)
  const buildCladding16Stops = (wall: FacadeWallId): RawStopItem[] => {
    const isZWall = wall === 'front' || wall === 'back';
    const span = isZWall ? 9.64 : 7.84;
    const wallName =
      wall === 'front' ? 'front' : wall === 'east' ? 'østgavl' : wall === 'back' ? 'bakvegg' : 'vestgavl';

    return Array.from({ length: 16 }, (_, s) => {
      const u = Number((-span / 2 + ((s + 0.5) / 16) * span).toFixed(2));
      // Step in 4-board blocks between ground (1. etg nailing) and scaffolding (2. etg nailing)
      // while ALWAYS tracking the exact horizontal board position `u` being nailed in BoardByBoardCladding!
      const onScaff = (s >= 4 && s < 8) || s >= 12;
      const workY = onScaff ? 3.35 : 1.42;

      let standPos: [number, number, number];
      let workPos: [number, number, number];
      if (wall === 'front') {
        standPos = onScaff ? [clamp(u, -4.4, 4.4), 2.13, 5.1] : [u, -0.45, 4.38];
        workPos = [u, workY, 3.96];
      } else if (wall === 'back') {
        standPos = onScaff ? [clamp(u, -4.4, 4.4), 2.13, -4.95] : [u, -0.45, -4.38];
        workPos = [u, workY, -3.96];
      } else if (wall === 'east') {
        standPos = onScaff ? [5.45, 2.13, clamp(u, -3.55, 3.55)] : [5.22, -0.45, u];
        workPos = [4.86, workY, u];
      } else {
        standPos = onScaff ? [-5.45, 2.13, clamp(u, -3.55, 3.55)] : [-5.22, -0.45, u];
        workPos = [-4.88, workY, u];
      }

      return {
        standPos,
        workPos,
        action: 'hammer',
        pose: 'stand',
        carry: 'cladding',
        label: `Spikrer 19×148 stående kledning ${wallName} (${s + 1}/16)`,
        doneBadge: (s + 1) % 4 === 0 ? `Kledning ${s + 1}/16 ✓` : undefined,
      };
    });
  };

  // Worker 0: EIRIK — Front (+Z) wall + SW 2-board L-corner (1. etg + 2. etg)
  if (workerIdx === 0) {
    const sloyfer = STEP10_VERTICAL_SLOYFER.front;
    const spiker = STEP10_HORIZ_SPIKERLEKTER.front;
    return [
      ...buildSeries(
        0.0,
        0.22,
        longPlateXs.map((px, i) => ({
          standPos: [px, -0.45, 4.38],
          workPos: [px, 1.3, 3.91],
          action: 'drill',
          pose: 'stand',
          carry: 'board',
          label: `Skrur 9 mm GU-X plate front 1. etg #${i + 1}/8`,
          doneBadge: '+1 GU-X ✓',
        }))
      ),
      ...buildSeries(
        0.22,
        0.36,
        longPlateXs.map((px, i) => ({
          standPos: [clamp(px, -4.4, 4.4), 2.13, 5.1],
          workPos: [px, 3.35, 3.91],
          action: 'drill',
          pose: 'stand',
          carry: 'board',
          label: `Skrur 9 mm GU-X plate front 2. etg #${i + 1}/8`,
          doneBadge: '+1 GU-X 2. etg ✓',
        }))
      ),
      ...buildSeries(0.36, 0.46, [
        { standPos: [-2.4, 2.13, 5.1], workPos: [-2.4, 2.54, 3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper etasjeskille & vertikale skjøter front' },
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 1.48, 3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindusåpning #1 vindtett' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.48, 3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindusåpning #2 & hjørner vindtett', doneBadge: '+1 Teipet ✓' },
      ]),
      ...buildSeries(0.46, 0.56, [
        { standPos: [-3.6, -0.45, 4.38], workPos: [-3.6, 0.05, 3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur perforert musebånd front venstre', doneBadge: '+1 Musebånd ✓' },
        { standPos: [0.4, -0.45, 4.38], workPos: [0.4, 0.05, 3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur perforert musebånd front midt' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 0.05, 3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur perforert musebånd front høyre', doneBadge: '+1 Musebånd ✓' },
      ]),
      // 0.56..0.64: 14 vertical 23×48 sløyfer on Front (7 × 1. etg 2,44 m + 7 × 2. etg 1,69 m)
      ...buildSeries(
        0.56,
        0.64,
        sloyfer.map((b, idx) => ({
          standPos:
            b.floor === 1
              ? ([b.x, -0.45, 4.38] as [number, number, number])
              : ([clamp(b.x, -4.4, 4.4), 2.13, 5.1] as [number, number, number]),
          workPos: [b.x, b.y, 3.93] as [number, number, number],
          action: 'hammer' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Spikrer vertikal 23×48 sløyfe ${b.floor}. etg (${b.sy.toFixed(2)} m) #${idx + 1}/${sloyfer.length}`,
          doneBadge: idx === 6 || idx === 13 ? `+7 Sløyfer ${b.floor}.etg ✓` : undefined,
        }))
      ),
      // 0.64..0.72: 20 split horizontal 23×48 spikerlekter (≤ 3.56 m) + 3 front sokkelbeslag
      ...buildSeries(
        0.64,
        0.708,
        spiker.map((b, idx) => ({
          standPos:
            b.floor === 1
              ? ([b.x, -0.45, 4.38] as [number, number, number])
              : ([clamp(b.x, -4.4, 4.4), 2.13, 5.1] as [number, number, number]),
          workPos: [b.x, b.y, 3.94] as [number, number, number],
          action: 'hammer' as WorkerAction,
          pose: b.y < 0.6 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
          carry: 'batten' as CarriedMaterialType,
          label: `Spikrer 23×48 spikerlekt (${b.sx.toFixed(2)} m) Y=${b.y.toFixed(2)} m`,
          doneBadge: idx % 5 === 4 || idx === spiker.length - 1 ? '+1 Spikerlekt ✓' : undefined,
        }))
      ),
      ...buildSeries(0.708, 0.72, [-3.26, 0, 3.26].map((sx, si) => ({
        standPos: [sx, -0.45, 4.38] as [number, number, number],
        workPos: [sx, 0.02, 3.975] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'kneel' as DynamicWorkerPose,
        carry: 'batten' as CarriedMaterialType,
        label: `Fester sokkelbeslag front (${si + 1}/3 · 3,26 m)`,
        doneBadge: si === 2 ? '+3 Sokkelbeslag ✓' : undefined,
      }))),
      // 0.72..0.92: 16 progressive stops following BoardByBoardCladding 1:1
      ...buildSeries(0.72, 0.92, buildCladding16Stops('front')),
      // 0.92..1.00: SW corner 4 individual 19×148 painted white corner boards (1. etg 2,48 m + 2. etg 1,76 m)
      ...buildSeries(0.92, 1.0, [
        { standPos: [-4.45, 2.13, 5.1], workPos: [-4.83, 3.36, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SV 19×148 hjørnebord sør 2. etg (1,76 m)', doneBadge: '+1 Hjørnebord ✓' },
        { standPos: [-4.45, 2.13, 5.1], workPos: [-4.9, 3.36, 3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SV 19×148 hjørnebord vest 2. etg (1,76 m)', doneBadge: '+1 Hjørne 2.etg ✓' },
        { standPos: [-4.72, -0.45, 4.42], workPos: [-4.83, 1.24, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SV 19×148 hjørnebord sør 1. etg (2,48 m)', doneBadge: '+1 Hjørnebord ✓' },
        { standPos: [-5.26, -0.45, 3.88], workPos: [-4.9, 1.24, 3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SV 19×148 hjørnebord vest 1. etg (2,48 m)', doneBadge: '+1 SV Hjørnekasse ✓' },
      ]),
    ];
  }

  // Worker 1: LARS — East (+X) gable + split East vannbord (2 × 3,91 m) + SE 4-board corner + SE downspout
  if (workerIdx === 1) {
    const sloyfer = STEP10_VERTICAL_SLOYFER.east;
    const spiker = STEP10_HORIZ_SPIKERLEKTER.east;
    return [
      ...buildSeries(
        0.0,
        0.22,
        gablePlateZs.map((pz, i) => ({
          standPos: [5.22, -0.45, pz],
          workPos: [4.82, 1.3, pz],
          action: 'drill',
          pose: 'stand',
          carry: 'board',
          label: `Skrur GU-X plate østgavl 1. etg #${i + 1}/6`,
          doneBadge: '+1 GU-X ✓',
        }))
      ),
      ...buildSeries(
        0.22,
        0.36,
        gablePlateZs.map((pz, i) => ({
          standPos: [5.45, 2.13, clamp(pz, -3.55, 3.55)],
          workPos: [4.82, 3.4, pz],
          action: 'drill',
          pose: 'stand',
          carry: 'board',
          label: `Skrur GU-X plate østgavl 2. etg #${i + 1}/6`,
          doneBadge: '+1 GU-X 2. etg ✓',
        }))
      ),
      ...buildSeries(0.36, 0.46, [
        { standPos: [5.45, 2.13, -1.2], workPos: [4.82, 2.54, -1.2], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper etasjeskille & skrå gavlskjøter øst' },
        { standPos: [5.45, 2.13, 0.0], workPos: [4.82, 4.09, 0.0], action: 'trowel', pose: 'reach', carry: 'none', label: 'Teiper rømningsvindu-åpning østgavl 2. etg' },
        { standPos: [5.22, -0.45, 0.0], workPos: [4.82, 1.48, 0.0], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindusåpning & hjørner øst 1. etg', doneBadge: '+1 Teipet ✓' },
      ]),
      ...buildSeries(0.46, 0.56, [
        { standPos: [5.22, -0.45, -2.2], workPos: [4.83, 0.05, -2.2], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd østgavl nord' },
        { standPos: [5.22, -0.45, 2.2], workPos: [4.83, 0.05, 2.2], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd østgavl sør', doneBadge: '+1 Musebånd ✓' },
      ]),
      // 0.56..0.64: 12 vertical 23×48 sløyfer on East (6 × 1. etg + 6 × 2. etg)
      ...buildSeries(
        0.56,
        0.64,
        sloyfer.map((b, idx) => ({
          standPos:
            b.floor === 1
              ? ([5.22, -0.45, b.z] as [number, number, number])
              : ([5.45, 2.13, clamp(b.z, -3.55, 3.55)] as [number, number, number]),
          workPos: [4.82, b.y, b.z] as [number, number, number],
          action: 'hammer' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Spikrer vertikal 23×48 sløyfe øst ${b.floor}. etg (${b.sy.toFixed(2)} m) #${idx + 1}/${sloyfer.length}`,
          doneBadge: idx === 5 || idx === 11 ? `+6 Sløyfer ${b.floor}.etg ✓` : undefined,
        }))
      ),
      // 0.64..0.72: 16 split horizontal 23×48 spikerlekter on East (≤ 3.84 m) + 2 East sokkelbeslag
      ...buildSeries(
        0.64,
        0.71,
        spiker.map((b, idx) => ({
          standPos:
            b.floor === 1
              ? ([5.22, -0.45, b.z] as [number, number, number])
              : ([5.45, 2.13, clamp(b.z, -3.55, 3.55)] as [number, number, number]),
          workPos: [4.84, b.y, b.z] as [number, number, number],
          action: 'hammer' as WorkerAction,
          pose: b.y > 4.2 ? ('reach' as DynamicWorkerPose) : b.y < 0.6 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
          carry: 'batten' as CarriedMaterialType,
          label: `Spikrer 23×48 spikerlekt øst (${b.sz.toFixed(2)} m) Y=${b.y.toFixed(2)} m`,
          doneBadge: idx % 4 === 3 ? '+1 Spikerlekt ✓' : undefined,
        }))
      ),
      ...buildSeries(0.71, 0.72, [-1.99, 1.99].map((sz, si) => ({
        standPos: [5.22, -0.45, sz] as [number, number, number],
        workPos: [4.875, 0.02, sz] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'kneel' as DynamicWorkerPose,
        carry: 'batten' as CarriedMaterialType,
        label: `Fester sokkelbeslag østgavl (${si + 1}/2)`,
        doneBadge: si === 1 ? '+2 Sokkelbeslag ✓' : undefined,
      }))),
      // 0.72..0.92: 16 progressive stops following East BoardByBoardCladding (-Z -> +Z)
      ...buildSeries(0.72, 0.92, buildCladding16Stops('east')),
      // 0.92..1.00: East split vannbord (2 × 3,91 m wood + 2 metal flashings) + East gable vent + SE 4-board corner + SE downspout
      ...buildSeries(0.92, 1.0, [
        { standPos: [5.45, 2.13, -1.95], workPos: [4.885, 2.82, -1.956], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer vannbord østgavl nord (3,91 m)' },
        { standPos: [5.45, 2.13, 1.95], workPos: [4.885, 2.82, 1.956], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer vannbord østgavl sør (3,91 m)', doneBadge: '+2 Vannbord ✓' },
        { standPos: [5.45, 2.13, -1.95], workPos: [4.902, 2.88, -1.96], action: 'drill', pose: 'stand', carry: 'batten', label: 'Fester vannbordbeslag øst nord (3,92 m)' },
        { standPos: [5.45, 2.13, 1.95], workPos: [4.902, 2.88, 1.96], action: 'drill', pose: 'stand', carry: 'batten', label: 'Fester vannbordbeslag øst sør (3,92 m)', doneBadge: '+2 Vannbordbeslag ✓' },
        { standPos: [5.45, 2.13, 0.0], workPos: [4.88, 5.2, 0.0], action: 'drill', pose: 'reach', carry: 'bolt', label: 'Monterer gavlventil øst m/lameller', doneBadge: '+1 Gavlventil ✓' },
        { standPos: [5.45, 2.13, 3.55], workPos: [4.88, 3.36, 3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SØ 19×148 hjørnebord øst 2. etg (1,76 m)' },
        { standPos: [5.45, 2.13, 3.55], workPos: [4.81, 3.36, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SØ 19×148 hjørnebord sør 2. etg (1,76 m)', doneBadge: '+1 SØ 2.etg ✓' },
        { standPos: [5.26, -0.45, 3.86], workPos: [4.88, 1.24, 3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SØ 19×148 hjørnebord øst 1. etg (2,48 m)' },
        { standPos: [4.76, -0.45, 4.42], workPos: [4.81, 1.24, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer SØ 19×148 hjørnebord sør 1. etg (2,48 m)', doneBadge: '+1 SØ Hjørnekasse ✓' },
        { standPos: [4.88, -0.45, 4.48], workPos: [4.92, 2.0, 3.99], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Skrur 3 nedløpsklammer i SØ hjørnebord' },
        { standPos: [4.92, -0.45, 4.55], workPos: [4.92, 1.4, 4.02], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Monterer Ø90 nedløp, løvutskiller & takvannsrenne SØ', doneBadge: '+1 Nedløp SØ ✓' },
      ]),
    ];
  }

  // Worker 2: HENRIK — Back (-Z) wall + NE 4-board corner + NW downspout (strictly after NW corner boards!)
  if (workerIdx === 2) {
    const sloyfer = STEP10_VERTICAL_SLOYFER.back;
    const spiker = STEP10_HORIZ_SPIKERLEKTER.back;
    return [
      ...buildSeries(
        0.0,
        0.22,
        longPlateXs.map((px, i) => ({
          standPos: [px, -0.45, -4.38],
          workPos: [px, 1.3, -3.91],
          action: 'drill',
          pose: 'stand',
          carry: 'board',
          label: `Skrur GU-X plate bakvegg 1. etg #${i + 1}/8`,
          doneBadge: '+1 GU-X ✓',
        }))
      ),
      ...buildSeries(
        0.22,
        0.36,
        longPlateXs.map((px, i) => ({
          standPos: [clamp(px, -4.4, 4.4), 2.13, -4.95],
          workPos: [px, 3.35, -3.91],
          action: 'drill',
          pose: 'stand',
          carry: 'board',
          label: `Skrur GU-X plate bakvegg 2. etg #${i + 1}/8`,
          doneBadge: '+1 GU-X 2. etg ✓',
        }))
      ),
      ...buildSeries(0.36, 0.46, [
        { standPos: [0.0, 2.13, -4.95], workPos: [0.0, 2.54, -3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper etasjeskille & vertikale skjøter bakvegg' },
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.55, -3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper kjøkkenvindu-åpning vindtett' },
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.7, -3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper baderomsvindu & hjørner bakvegg', doneBadge: '+1 Teipet ✓' },
      ]),
      ...buildSeries(0.46, 0.56, [
        { standPos: [3.2, -0.45, -4.38], workPos: [3.2, 0.05, -3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd bakvegg øst' },
        { standPos: [0.0, -0.45, -4.38], workPos: [0.0, 0.05, -3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd bakvegg midt' },
        { standPos: [-3.2, -0.45, -4.38], workPos: [-3.2, 0.05, -3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd bakvegg vest', doneBadge: '+1 Musebånd ✓' },
      ]),
      // 0.56..0.64: 14 vertical 23×48 sløyfer on Back (7 × 1. etg + 7 × 2. etg)
      ...buildSeries(
        0.56,
        0.64,
        sloyfer.map((b, idx) => ({
          standPos:
            b.floor === 1
              ? ([b.x, -0.45, -4.38] as [number, number, number])
              : ([clamp(b.x, -4.4, 4.4), 2.13, -4.95] as [number, number, number]),
          workPos: [b.x, b.y, -3.94] as [number, number, number],
          action: 'hammer' as WorkerAction,
          pose: 'stand' as DynamicWorkerPose,
          carry: 'batten' as CarriedMaterialType,
          label: `Spikrer vertikal 23×48 sløyfe bak ${b.floor}. etg (${b.sy.toFixed(2)} m) #${idx + 1}/${sloyfer.length}`,
          doneBadge: idx === 6 || idx === 13 ? `+7 Sløyfer ${b.floor}.etg ✓` : undefined,
        }))
      ),
      // 0.64..0.72: 18 split horizontal 23×48 spikerlekter on Back (≤ 3.80 m) + 3 Back sokkelbeslag
      ...buildSeries(
        0.64,
        0.708,
        spiker.map((b, idx) => ({
          standPos:
            b.floor === 1
              ? ([b.x, -0.45, -4.38] as [number, number, number])
              : ([clamp(b.x, -4.4, 4.4), 2.13, -4.95] as [number, number, number]),
          workPos: [b.x, b.y, -3.95] as [number, number, number],
          action: 'hammer' as WorkerAction,
          pose: b.y < 0.6 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
          carry: 'batten' as CarriedMaterialType,
          label: `Spikrer 23×48 spikerlekt bak (${b.sx.toFixed(2)} m) Y=${b.y.toFixed(2)} m`,
          doneBadge: idx % 5 === 4 || idx === spiker.length - 1 ? '+1 Spikerlekt ✓' : undefined,
        }))
      ),
      ...buildSeries(0.708, 0.72, [-3.26, 0, 3.26].map((sx, si) => ({
        standPos: [sx, -0.45, -4.38] as [number, number, number],
        workPos: [sx, 0.02, -3.975] as [number, number, number],
        action: 'drill' as WorkerAction,
        pose: 'kneel' as DynamicWorkerPose,
        carry: 'batten' as CarriedMaterialType,
        label: `Fester sokkelbeslag bakvegg (${si + 1}/3 · 3,26 m)`,
        doneBadge: si === 2 ? '+3 Sokkelbeslag ✓' : undefined,
      }))),
      // 0.72..0.92: 16 progressive stops following Back BoardByBoardCladding (-X -> +X)
      ...buildSeries(0.72, 0.92, buildCladding16Stops('back')),
      // 0.92..0.975: NE 4-board L-corner (1. etg + 2. etg), THEN 0.975..1.00: NW downspout clamps, pipe & splash channel!
      ...buildSeries(0.92, 0.975, [
        { standPos: [4.45, 2.13, -4.95], workPos: [4.81, 3.36, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NØ 19×148 hjørnebord nord 2. etg (1,76 m)' },
        { standPos: [4.45, 2.13, -4.95], workPos: [4.88, 3.36, -3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NØ 19×148 hjørnebord øst 2. etg (1,76 m)', doneBadge: '+1 NØ 2.etg ✓' },
        { standPos: [4.72, -0.45, -4.42], workPos: [4.81, 1.24, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NØ 19×148 hjørnebord nord 1. etg (2,48 m)' },
        { standPos: [5.26, -0.45, -3.86], workPos: [4.88, 1.24, -3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NØ 19×148 hjørnebord øst 1. etg (2,48 m)', doneBadge: '+1 NØ Hjørnekasse ✓' },
      ]),
      ...buildSeries(0.975, 1.0, [
        { standPos: [-4.88, -0.45, -4.48], workPos: [-4.92, 2.0, -3.99], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Skrur 3 nedløpsklammer i NV hjørnebord' },
        { standPos: [-4.92, -0.45, -4.55], workPos: [-4.92, 1.4, -4.02], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Monterer Ø90 nedløp, løvutskiller & takvannsrenne NV', doneBadge: '+1 Nedløp NV ✓' },
      ]),
    ];
  }

  // Worker 3: OSKAR — West (-X) gable + split West vannbord (2 × 3,91 m) + NW 4-board corner
  const sloyfer = STEP10_VERTICAL_SLOYFER.west;
  const spiker = STEP10_HORIZ_SPIKERLEKTER.west;
  return [
    ...buildSeries(
      0.0,
      0.22,
      gablePlateZs.map((pz, i) => ({
        standPos: [-5.22, -0.45, pz],
        workPos: [-4.82, 1.3, pz],
        action: 'drill',
        pose: 'stand',
        carry: 'board',
        label: `Skrur GU-X plate vestgavl 1. etg #${i + 1}/6`,
        doneBadge: '+1 GU-X ✓',
      }))
    ),
    ...buildSeries(
      0.22,
      0.36,
      gablePlateZs.map((pz, i) => ({
        standPos: [-5.45, 2.13, clamp(pz, -3.55, 3.55)],
        workPos: [-4.82, 3.4, pz],
        action: 'drill',
        pose: 'stand',
        carry: 'board',
        label: `Skrur GU-X plate vestgavl 2. etg #${i + 1}/6`,
        doneBadge: '+1 GU-X 2. etg ✓',
      }))
    ),
    ...buildSeries(0.36, 0.46, [
      { standPos: [-5.45, 2.13, -1.2], workPos: [-4.83, 2.54, -1.2], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper etasjeskille & skrå gavlskjøter vest' },
      { standPos: [-5.45, 2.13, 0.0], workPos: [-4.83, 4.09, 0.0], action: 'trowel', pose: 'reach', carry: 'none', label: 'Teiper rømningsvindu-åpning & hjørner vestgavl', doneBadge: '+1 Teipet ✓' },
    ]),
    ...buildSeries(0.46, 0.56, [
      { standPos: [-5.22, -0.45, -2.2], workPos: [-4.83, 0.05, -2.2], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd vestgavl nord' },
      { standPos: [-5.22, -0.45, 2.2], workPos: [-4.83, 0.05, 2.2], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd vestgavl sør', doneBadge: '+1 Musebånd ✓' },
    ]),
    // 0.56..0.64: 12 vertical 23×48 sløyfer on West (6 × 1. etg + 6 × 2. etg)
    ...buildSeries(
      0.56,
      0.64,
      sloyfer.map((b, idx) => ({
        standPos:
          b.floor === 1
            ? ([-5.22, -0.45, b.z] as [number, number, number])
            : ([-5.45, 2.13, clamp(b.z, -3.55, 3.55)] as [number, number, number]),
        workPos: [-4.84, b.y, b.z] as [number, number, number],
        action: 'hammer' as WorkerAction,
        pose: 'stand' as DynamicWorkerPose,
        carry: 'batten' as CarriedMaterialType,
        label: `Spikrer vertikal 23×48 sløyfe vest ${b.floor}. etg (${b.sy.toFixed(2)} m) #${idx + 1}/${sloyfer.length}`,
        doneBadge: idx === 5 || idx === 11 ? `+6 Sløyfer ${b.floor}.etg ✓` : undefined,
      }))
    ),
    // 0.64..0.72: 16 split horizontal 23×48 spikerlekter on West (≤ 3.84 m) + 2 West sokkelbeslag
    ...buildSeries(
      0.64,
      0.71,
      spiker.map((b, idx) => ({
        standPos:
          b.floor === 1
            ? ([-5.22, -0.45, b.z] as [number, number, number])
            : ([-5.45, 2.13, clamp(b.z, -3.55, 3.55)] as [number, number, number]),
        workPos: [-4.85, b.y, b.z] as [number, number, number],
        action: 'hammer' as WorkerAction,
        pose: b.y > 4.2 ? ('reach' as DynamicWorkerPose) : b.y < 0.6 ? ('kneel' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
        carry: 'batten' as CarriedMaterialType,
        label: `Spikrer 23×48 spikerlekt vest (${b.sz.toFixed(2)} m) Y=${b.y.toFixed(2)} m`,
        doneBadge: idx % 4 === 3 ? '+1 Spikerlekt ✓' : undefined,
      }))
    ),
    ...buildSeries(0.71, 0.72, [-1.99, 1.99].map((sz, si) => ({
      standPos: [-5.22, -0.45, sz] as [number, number, number],
      workPos: [-4.875, 0.02, sz] as [number, number, number],
      action: 'drill' as WorkerAction,
      pose: 'kneel' as DynamicWorkerPose,
      carry: 'batten' as CarriedMaterialType,
      label: `Fester sokkelbeslag vestgavl (${si + 1}/2)`,
      doneBadge: si === 1 ? '+2 Sokkelbeslag ✓' : undefined,
    }))),
    // 0.72..0.92: 16 progressive stops following West BoardByBoardCladding (-Z -> +Z)
    ...buildSeries(0.72, 0.92, buildCladding16Stops('west')),
    // 0.92..0.975: West split vannbord (2 × 3,91 m wood + 2 metal flashings) + West gable vent + NW 4-board corner
    ...buildSeries(0.92, 0.975, [
      { standPos: [-5.45, 2.13, 1.95], workPos: [-4.885, 2.82, 1.956], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer vannbord vestgavl sør (3,91 m)' },
      { standPos: [-5.45, 2.13, -1.95], workPos: [-4.885, 2.82, -1.956], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer vannbord vestgavl nord (3,91 m)', doneBadge: '+2 Vannbord ✓' },
      { standPos: [-5.45, 2.13, 1.95], workPos: [-4.902, 2.88, 1.96], action: 'drill', pose: 'stand', carry: 'batten', label: 'Fester vannbordbeslag vest sør (3,92 m)' },
      { standPos: [-5.45, 2.13, -1.95], workPos: [-4.902, 2.88, -1.96], action: 'drill', pose: 'stand', carry: 'batten', label: 'Fester vannbordbeslag vest nord (3,92 m)', doneBadge: '+2 Vannbordbeslag ✓' },
      { standPos: [-5.45, 2.13, 0.0], workPos: [-4.88, 5.2, 0.0], action: 'drill', pose: 'reach', carry: 'bolt', label: 'Monterer gavlventil vest m/lameller', doneBadge: '+1 Gavlventil ✓' },
      { standPos: [-5.45, 2.13, -3.55], workPos: [-4.9, 3.36, -3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NV 19×148 hjørnebord vest 2. etg (1,76 m)' },
      { standPos: [-5.45, 2.13, -3.55], workPos: [-4.83, 3.36, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NV 19×148 hjørnebord nord 2. etg (1,76 m)', doneBadge: '+1 NV 2.etg ✓' },
      { standPos: [-5.26, -0.45, -3.86], workPos: [-4.9, 1.24, -3.89], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NV 19×148 hjørnebord vest 1. etg (2,48 m)' },
      { standPos: [-4.72, -0.45, -4.42], workPos: [-4.83, 1.24, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer NV 19×148 hjørnebord nord 1. etg (2,48 m)', doneBadge: '+1 NV Hjørnekasse ✓' },
    ]),
    ...buildSeries(0.975, 1.0, [
      { standPos: [-5.25, -0.45, 0.0], workPos: [-4.88, 1.5, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer luftespalte & hjørnefuge vestgavl', doneBadge: '+1 Vestgavl OK ✓' },
    ]),
  ];
}

// ----------------------------------------------------------------------------
// STEP 11: Vinduer (Byggforsk 523.701) -> 3-Trinns Fuge -> Ytterdør (HC) ->
//          Vannbrett & Hvit Omramming Bord-for-Bord på ALLE 7 Vinduer + Ytterdør!
// ----------------------------------------------------------------------------
function buildStep11Track(workerIdx: number): PieceChoreographySegment[] {
  // Worker 0: EIRIK — Living Window #1, Living Window #2, East 1. etg Window (+ Entrance Door Seal assist)
  if (workerIdx === 0) {
    return [
      ...buildSeries(0.0, 0.147, [
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 0.9, 3.88], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser & sjekker vater (stuevindu #1)' },
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 1.45, 3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Løfter & vipper inn stuevindu #1 (bunnkant først)' },
        { standPos: [1.6, -0.45, 4.38], workPos: [1.2, 1.75, 3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (#1)' },
        { standPos: [1.15, -0.45, 4.38], workPos: [0.95, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre 7,5×112 karmskruer (#1)' },
        { standPos: [2.05, -0.45, 4.38], workPos: [2.25, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler (#1)', doneBadge: '+1 Vindu i lodd ✓' },
      ]),
      ...buildSeries(0.147, 0.293, [
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 0.9, 3.88], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser & sjekker vater (stuevindu #2)' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.45, 3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Løfter & vipper inn stuevindu #2 (bunnkant først)' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.0, 1.75, 3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (#2)' },
        { standPos: [2.95, -0.45, 4.38], workPos: [2.75, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre 7,5×112 karmskruer (#2)' },
        { standPos: [3.85, -0.45, 4.38], workPos: [4.05, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler (#2)', doneBadge: '+1 Vindu i lodd ✓' },
      ]),
      ...buildSeries(0.293, 0.44, [
        { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 0.9, 0.0], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser på losholt (østvindu)' },
        { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 1.45, 0.0], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn østvindu 1. etg på klossene' },
        { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 1.75, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Lodder østvindu i vater & kiler hjørner' },
        { standPos: [5.22, -0.45, 0.45], workPos: [4.78, 1.45, 0.75], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur karmskruer østvindu venstre' },
        { standPos: [5.22, -0.45, -0.45], workPos: [4.78, 1.45, -0.75], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur karmskruer østvindu høyre & tar kiler', doneBadge: '+1 Vindu i lodd ✓' },
      ]),
      // 0.44..0.64: Sequential 3-stage seals on Living #1 (0.44..0.507), Living #2 (0.507..0.573), East 1. etg (0.573..0.64)
      ...buildSeries(0.44, 0.507, [
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 1.45, 3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt stuevindu #1' },
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 1.45, 3.95], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper vindsperre- & dampsperretape (#1)', doneBadge: '+1 3-trinns #1 ✓' },
      ]),
      ...buildSeries(0.507, 0.573, [
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.45, 3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt stuevindu #2' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.45, 3.95], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper vindsperre- & dampsperretape (#2)', doneBadge: '+1 3-trinns #2 ✓' },
      ]),
      ...buildSeries(0.573, 0.64, [
        { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 1.45, 0.0], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt østvindu 1. etg' },
        { standPos: [5.22, -0.45, 0.0], workPos: [4.84, 1.45, 0.0], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper 3-trinns karmfuge østvindu', doneBadge: '+1 3-trinns øst ✓' },
      ]),
      // 0.64..0.80: Eirik assists on right side of Entrance Door (x = -0.58) with 3-stage door seal & alu threshold flashing
      ...buildSeries(0.64, 0.8, [
        { standPos: [-0.55, -0.45, 4.38], workPos: [-0.72, 1.05, 3.89], action: 'measure', pose: 'stand', carry: 'none', label: 'Støtter ytterdør-karm under innlodding' },
        { standPos: [-0.55, -0.45, 4.38], workPos: [-0.68, 1.1, 3.92], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter ull & teiper 3-trinns fuge ytterdør', doneBadge: '+1 Dørfuge ✓' },
        { standPos: [-0.55, -0.45, 4.38], workPos: [-0.85, 0.04, 4.01], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Fester 15° alu terskelbeslag m/endeoppbrett', doneBadge: '+1 Terskelbeslag ✓' },
      ]),
      // 0.80..0.867: Living Window #1 — 5 individual trim pieces (sill flashing, left casing, right casing, top casing + overbeslag, sill board)
      ...buildSeries(0.8, 0.867, [
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 0.83, 3.99], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 15° vannbrettbeslag stuevindu #1' },
        { standPos: [1.05, -0.45, 4.38], workPos: [0.85, 1.48, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord (#1)' },
        { standPos: [2.15, -0.45, 4.38], workPos: [2.35, 1.48, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord (#1)' },
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 2.15, 3.99], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag stuevindu #1' },
        { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 0.86, 3.88], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett (#1)', doneBadge: '+1 Omramming #1 ✓' },
      ]),
      // 0.867..0.934: Living Window #2 — 5 individual trim pieces
      ...buildSeries(0.867, 0.934, [
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 0.83, 3.99], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 15° vannbrettbeslag stuevindu #2' },
        { standPos: [2.85, -0.45, 4.38], workPos: [2.65, 1.48, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord (#2)' },
        { standPos: [3.95, -0.45, 4.38], workPos: [4.15, 1.48, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord (#2)' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 2.15, 3.99], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag stuevindu #2' },
        { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 0.86, 3.88], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett (#2)', doneBadge: '+1 Omramming #2 ✓' },
      ]),
      // 0.934..1.00: East 1. etg Window — 5 individual trim pieces (rotY = +PI/2: local -X -> +Z, local +X -> -Z)
      ...buildSeries(0.934, 1.0, [
        { standPos: [5.22, -0.45, 0.0], workPos: [4.89, 0.83, 0.0], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 15° vannbrettbeslag østvindu 1. etg' },
        { standPos: [5.22, -0.45, 0.65], workPos: [4.88, 1.48, 0.85], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord øst' },
        { standPos: [5.22, -0.45, -0.65], workPos: [4.88, 1.48, -0.85], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord øst' },
        { standPos: [5.22, -0.45, 0.0], workPos: [4.89, 2.15, 0.0], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag østvindu' },
        { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 0.86, 0.0], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett østvindu', doneBadge: '+1 Omramming øst ✓' },
      ]),
    ];
  }

  // Worker 1: LARS — Kitchen Window, Bathroom Window, Main Entrance Door + ALL 3 Trims (Bathroom, Kitchen, Entrance Door!)
  if (workerIdx === 1) {
    return [
      ...buildSeries(0.0, 0.22, [
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.0, -3.88], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser & vater (kjøkkenvindu)' },
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.55, -3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Løfter & vipper inn kjøkkenvindu på klossene' },
        { standPos: [2.0, -0.45, -4.38], workPos: [1.6, 1.75, -3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder kjøkkenvindu i vater' },
        { standPos: [2.55, -0.45, -4.38], workPos: [2.75, 1.55, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer kjøkkenvindu' },
        { standPos: [1.45, -0.45, -4.38], workPos: [1.25, 1.55, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Kjøkkenvindu ✓' },
      ]),
      ...buildSeries(0.22, 0.44, [
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.3, -3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Legger 2 bæreklosser & vater (baderomsvindu)' },
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.7, -3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn baderomsvindu (bunnkant først)' },
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.85, -3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder baderomsvindu i vater' },
        { standPos: [-2.82, -0.45, -4.38], workPos: [-2.72, 1.7, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer baderomsvindu' },
        { standPos: [-3.38, -0.45, -4.38], workPos: [-3.48, 1.7, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Badvindu ✓' },
      ]),
      // 0.44..0.54: Bathroom Window 3-stage seal (Lars is already right at -3.1!)
      ...buildSeries(0.44, 0.54, [
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.7, -3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt baderomsvindu' },
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.7, -3.95], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper vindsperre- & dampsperretape badvindu', doneBadge: '+1 3-trinns bad ✓' },
      ]),
      // 0.54..0.64: Kitchen Window 3-stage seal
      ...buildSeries(0.54, 0.64, [
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.55, -3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt kjøkkenvindu' },
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.55, -3.95], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper vindsperre- & dampsperretape kjøkken', doneBadge: '+1 3-trinns kjøkken ✓' },
      ]),
      // 0.64..0.80: Main Entrance Door installation (at x = -1.45 so >0.85 m clear of Eirik at x = -0.55)
      ...buildSeries(0.64, 0.8, [
        { standPos: [-1.42, -0.45, 4.38], workPos: [-1.2, 0.06, 3.89], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger EPDM terskelmembran & bæreklosser (HC ≤ 25 mm)' },
        { standPos: [-1.42, -0.45, 4.38], workPos: [-1.2, 1.15, 3.89], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn ytterdør-karm & lodder med vater' },
        { standPos: [-1.52, -0.45, 4.38], workPos: [-1.68, 1.15, 3.89], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur 6× 7,5×112 karmskruer i hengselside & låsside', doneBadge: '+6 Karmskruer ✓' },
        { standPos: [-1.42, -0.45, 4.38], workPos: [-1.05, 1.05, 3.94], action: 'drill', pose: 'stand', carry: 'none', label: 'Henger dørblad på 3 sikkerhetshengsler & lukker', doneBadge: '+1 Ytterdør ✓' },
      ]),
      // 0.80..0.867: Bathroom Window [-3.1, 1.7, -3.88] — 5 explicit stops (rotY = PI: local -X -> -2.65, local +X -> -3.55)
      ...buildSeries(0.8, 0.867, [
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.28, -3.99], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 15° vannbrettbeslag baderomsvindu' },
        { standPos: [-2.68, -0.45, -4.38], workPos: [-2.65, 1.7, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord badvindu' },
        { standPos: [-3.52, -0.45, -4.38], workPos: [-3.55, 1.7, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord badvindu' },
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 2.16, -3.99], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag baderomsvindu' },
        { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.31, -3.88], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett badvindu', doneBadge: '+1 Omramming bad ✓' },
      ]),
      // 0.867..0.934: Kitchen Window [2.0, 1.55, -3.88] — 5 explicit stops (rotY = PI: local -X -> +2.85, local +X -> +1.15)
      ...buildSeries(0.867, 0.934, [
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 0.98, -3.99], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 15° vannbrettbeslag kjøkkenvindu' },
        { standPos: [2.72, -0.45, -4.38], workPos: [2.85, 1.55, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord kjøkken' },
        { standPos: [1.28, -0.45, -4.38], workPos: [1.15, 1.55, -3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord kjøkken' },
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 2.16, -3.99], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag kjøkkenvindu' },
        { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.01, -3.88], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett kjøkken', doneBadge: '+1 Omramming kjøkken ✓' },
      ]),
      // 0.934..1.00: Main Entrance Door [-1.2, 1.06, 3.89] — 4 explicit casing & head-flashing stops!
      ...buildSeries(0.934, 1.0, [
        { standPos: [-1.72, -0.45, 4.38], workPos: [-1.745, 1.08, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 døromramming (2,16 m)' },
        { standPos: [-0.68, -0.45, 4.38], workPos: [-0.655, 1.08, 3.98], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 døromramming (2,16 m)' },
        { standPos: [-1.2, -0.45, 4.38], workPos: [-1.2, 2.18, 3.99], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer øvre døromramming & alu overbeslag (§ 13-9)', doneBadge: '+1 Døromramming ✓' },
        { standPos: [-1.78, -0.45, 4.38], workPos: [-1.85, 1.21, 3.99], action: 'drill', pose: 'stand', carry: 'screw', label: 'Monterer ringeknapp ved hovedinngang', doneBadge: '+1 Hovedinngang OK ✓' },
      ]),
    ];
  }

  // Worker 2: HENRIK — 2nd-floor East & West Escape Windows (standing solidly on 2nd-floor subfloor Y = 2.8)
  return [
    ...buildSeries(0.0, 0.22, [
      { standPos: [4.22, 2.8, 0.0], workPos: [4.78, 3.48, 0.0], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger bæreklosser & vater (rømningsvindu øst)' },
      { standPos: [4.22, 2.8, 0.0], workPos: [4.78, 4.09, 0.0], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn 2. etg rømningsvindu øst (§ 11-13)' },
      { standPos: [4.22, 2.8, 0.0], workPos: [4.78, 4.3, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (øst)' },
      { standPos: [4.22, 2.8, 0.35], workPos: [4.78, 4.09, 0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer rømningsvindu øst' },
      { standPos: [4.22, 2.8, -0.35], workPos: [4.78, 4.09, -0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Rømningsvindu øst ✓' },
    ]),
    ...buildSeries(0.22, 0.44, [
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.78, 3.48, 0.0], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger bæreklosser & vater (rømningsvindu vest)' },
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.78, 4.09, 0.0], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn 2. etg rømningsvindu vest (§ 11-13)' },
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.78, 4.3, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (vest)' },
      { standPos: [-4.22, 2.8, -0.35], workPos: [-4.78, 4.09, -0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer rømningsvindu vest' },
      { standPos: [-4.22, 2.8, 0.35], workPos: [-4.78, 4.09, 0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Rømningsvindu vest ✓' },
    ]),
    ...buildSeries(0.44, 0.62, [
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.72, 4.09, 0.0], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt vestvindu 2. etg' },
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.7, 4.09, 0.0], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper vindsperre- & dampsperretape vest 2. etg', doneBadge: '+1 3-trinns vest ✓' },
    ]),
    ...buildSeries(0.62, 0.8, [
      { standPos: [4.22, 2.8, 0.0], workPos: [4.72, 4.09, 0.0], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull rundt østvindu 2. etg' },
      { standPos: [4.22, 2.8, 0.0], workPos: [4.7, 4.09, 0.0], action: 'roller', pose: 'stand', carry: 'none', label: 'Teiper vindsperre- & dampsperretape øst 2. etg', doneBadge: '+1 3-trinns øst ✓' },
    ]),
    // 0.80..0.90: East 2. etg Escape Window [4.78, 4.09, 0] — 5 board-by-board stops
    ...buildSeries(0.8, 0.9, [
      { standPos: [4.22, 2.8, 0.0], workPos: [4.86, 3.46, 0.0], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 15° vannbrettbeslag øst 2. etg' },
      { standPos: [4.22, 2.8, 0.45], workPos: [4.86, 4.09, 0.61], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord øst 2. etg' },
      { standPos: [4.22, 2.8, -0.45], workPos: [4.86, 4.09, -0.61], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord øst 2. etg' },
      { standPos: [4.22, 2.8, 0.0], workPos: [4.86, 4.75, 0.0], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag øst 2. etg' },
      { standPos: [4.22, 2.8, 0.0], workPos: [4.72, 3.49, 0.0], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett øst 2. etg', doneBadge: '+1 Omramming øst 2.etg ✓' },
    ]),
    // 0.90..1.00: West 2. etg Escape Window [-4.78, 4.09, 0] — 5 board-by-board stops
    ...buildSeries(0.9, 1.0, [
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.86, 3.46, 0.0], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 15° vannbrettbeslag vest 2. etg' },
      { standPos: [-4.22, 2.8, -0.45], workPos: [-4.86, 4.09, -0.61], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer venstre 19×95 omrammingsbord vest 2. etg' },
      { standPos: [-4.22, 2.8, 0.45], workPos: [-4.86, 4.09, 0.61], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer høyre 19×95 omrammingsbord vest 2. etg' },
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.86, 4.75, 0.0], action: 'hammer', pose: 'reach', carry: 'batten', label: 'Spikrer toppbord & overbeslag vest 2. etg' },
      { standPos: [-4.22, 2.8, 0.0], workPos: [-4.72, 3.49, 0.0], action: 'hammer', pose: 'stand', carry: 'board', label: 'Monterer utforing & vindusbrett vest 2. etg', doneBadge: '+1 Omramming vest 2.etg ✓' },
    ]),
  ];
}
