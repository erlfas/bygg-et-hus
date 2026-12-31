import type {
  PieceChoreographySegment,
  CarriedMaterialType,
  DynamicWorkerPose,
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

/**
 * Generates evenly spaced 1:1 piece choreography segments across [start..end].
 */
function buildSeries(
  start: number,
  end: number,
  items: RawStopItem[]
): PieceChoreographySegment[] {
  const n = Math.max(1, items.length);
  const span = (end - start) / n;
  return items.map((it, i) => ({
    ...it,
    start: start + i * span,
    end: start + (i + 1) * span,
  }));
}

// Shared exact module grid coordinates matching FoundationSteps & FramingSteps
const STUD_XS: number[] = [];
for (let x = -4.7; x <= 4.71; x += 0.6) STUD_XS.push(Number(x.toFixed(2)));
if (STUD_XS[STUD_XS.length - 1] < 4.69) STUD_XS.push(4.7);

const STUD_ZS: number[] = [];
for (let z = -3.6; z <= 3.61; z += 0.6) STUD_ZS.push(Number(z.toFixed(2)));

const TRUSS_XS: number[] = [];
for (let x = -4.8; x <= 4.81; x += 0.6) TRUSS_XS.push(Number(x.toFixed(2)));

// Exact 43 M12×180 anchor bolt coordinates in installation order (matching FramingSteps.tsx)
const FRONT_EAST_BOLT_COUNT = 21;
const ANCHOR_BOLTS: [number, number, number][] = (() => {
  const pts: [number, number, number][] = [];
  const frontXs = [4.55, 3.95, 3.05, 2.15, 1.25, 0.35, -0.55, -1.85, -2.8, -3.7, -4.55];
  frontXs.forEach((x) => pts.push([x, 0.06, 3.8]));
  const sideZs = [3.65, 2.65, 1.75, 0.85, 0.15, -0.15, -0.95, -1.85, -2.75, -3.65];
  sideZs.forEach((z) => pts.push([4.7, 0.06, z]));
  const backXs = [4.55, 3.55, 2.65, 1.75, 0.85, 0.15, -0.15, -0.95, -1.85, -2.75, -3.65, -4.55];
  backXs.forEach((x) => pts.push([x, 0.06, -3.8]));
  sideZs
    .slice()
    .reverse()
    .forEach((z) => pts.push([-4.7, 0.06, z]));
  return pts;
})();

function standOffsetForPerimeter(
  pos: [number, number, number],
  floorY: number
): [number, number, number] {
  const [x, , z] = pos;
  const sx = Math.abs(x) > 4.2 ? x - Math.sign(x) * 0.54 : x;
  const sz = Math.abs(z) > 3.3 ? z - Math.sign(z) * 0.54 : z;
  return [sx, floorY, sz];
}

// Pre-filtered Step 5 full-height exterior stud arrays (1:1 synced with FramingSteps.tsx!)
const FRONT_FULL_STUDS = STUD_XS.filter(
  (x) =>
    Math.abs(x) < 4.65 &&
    !(x > -1.68 && x < -0.72) &&
    !(x > 0.92 && x < 2.28) &&
    !(x > 2.72 && x < 4.08)
);
const EAST_FULL_STUDS = STUD_ZS.filter((z) => !(z > -0.78 && z < 0.78));
const BACK_FULL_STUDS = STUD_XS.filter(
  (x) =>
    Math.abs(x) < 4.65 &&
    !(x > 1.22 && x < 2.78) &&
    !(x > -3.48 && x < -2.72)
);
const WEST_FULL_STUDS = STUD_ZS.slice();

const PITCH_RAD = (34 * Math.PI) / 180;
const HALF_SPAN = 3.9;
const OVERHANG_Z = 0.55;
const TOTAL_RUN = HALF_SPAN + OVERHANG_Z;
const EAVES_Y = 4.22;
const RIDGE_Y = EAVES_Y + HALF_SPAN * Math.tan(PITCH_RAD);
const RAFTER_CENTER_Z = TOTAL_RUN / 2 - 0.04;
const RAFTER_CENTER_Y = RIDGE_Y - RAFTER_CENTER_Z * Math.tan(PITCH_RAD) - 0.02;

function buildBatterCornerStops(
  bx: number,
  bz: number,
  sx: number,
  sz: number,
  cornerLabel: string
): RawStopItem[] {
  return [
    {
      standPos: [bx + sx * 0.37, -0.655, bz - sz * 0.37],
      workPos: [bx, 0.16, bz],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Slår ned hjørnepæl #1 salingsbukk (${cornerLabel})`,
      doneBadge: '+1 Pæl ✓',
    },
    {
      standPos: [bx - sx * 0.55, -0.655, bz - sz * 0.44],
      workPos: [bx - sx * 0.55, 0.16, bz],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Slår ned sidepæl #2 salingsbukk (${cornerLabel})`,
      doneBadge: '+1 Pæl ✓',
    },
    {
      standPos: [bx + sx * 0.44, -0.655, bz - sz * 0.55],
      workPos: [bx, 0.16, bz - sz * 0.55],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Slår ned sidepæl #3 salingsbukk (${cornerLabel})`,
      doneBadge: '+1 Pæl ✓',
    },
    {
      standPos: [bx - sx * 0.28, -0.655, bz - sz * 0.44],
      workPos: [bx - sx * 0.28, 0.06, bz],
      action: 'hammer',
      pose: 'stand',
      carry: 'batten',
      label: `Spikrer vannrett salingsbord X (${cornerLabel})`,
      doneBadge: '+1 Salingsbord ✓',
    },
    {
      standPos: [bx + sx * 0.44, -0.655, bz - sz * 0.28],
      workPos: [bx, 0.06, bz - sz * 0.28],
      action: 'hammer',
      pose: 'stand',
      carry: 'batten',
      label: `Spikrer vannrett salingsbord Z (${cornerLabel})`,
      doneBadge: `Salingsbukk ${cornerLabel} ✓`,
    },
  ];
}

function buildLCorner1stFloorStops(
  cx: number,
  cz: number,
  ix: number,
  iz: number,
  sx: number,
  sz: number,
  cornerLabel: string
): RawStopItem[] {
  return [
    {
      standPos: [cx + sx * 0.52, 0.0, cz + sz * 0.52],
      workPos: [cx, 1.15, cz],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Reiser 48×198 ytterhjørnestender (${cornerLabel})`,
      doneBadge: '+1 Hjørnestender ✓',
    },
    {
      standPos: [ix + sx * 0.46, 0.0, iz + sz * 0.46],
      workPos: [ix, 1.15, iz],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Skrur 48×98 kuldebrofri L-spikerstender (${cornerLabel})`,
      doneBadge: '+1 L-hjørne ✓',
    },
    {
      standPos: [cx + sx * 0.85, 0.0, cz + sz * 0.56],
      workPos: [cx + sx * 0.72, 0.92, cz + sz * 0.14],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Spikrer skråstøtte i lodd X-retning (${cornerLabel})`,
      doneBadge: '+1 Skråstøtte ✓',
    },
    {
      standPos: [cx + sx * 0.56, 0.0, cz + sz * 0.85],
      workPos: [cx + sx * 0.14, 0.92, cz + sz * 0.72],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Spikrer skråstøtte i lodd Z-retning (${cornerLabel})`,
      doneBadge: `${cornerLabel} i lodd ✓`,
    },
  ];
}

function buildFrontWindowOpeningStops(
  cx: number,
  cripXs: number[],
  winLabel: string
): RawStopItem[] {
  return [
    {
      standPos: [cx - 0.72, 0.0, 3.32],
      workPos: [cx - 0.724, 1.15, 3.8],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Spikrer venstre bærestender (${winLabel})`,
      doneBadge: '+1 Bærestender ✓',
    },
    {
      standPos: [cx + 0.72, 0.0, 3.32],
      workPos: [cx + 0.724, 1.15, 3.8],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Spikrer høyre bærestender (${winLabel})`,
      doneBadge: '+1 Bærestender ✓',
    },
    {
      standPos: [cx - 0.66, 0.0, 3.32],
      workPos: [cx - 0.676, 1.06, 3.8],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Fester venstre opplagsstender (${winLabel})`,
      doneBadge: '+1 Opplagsstender ✓',
    },
    {
      standPos: [cx + 0.66, 0.0, 3.32],
      workPos: [cx + 0.676, 1.06, 3.8],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Fester høyre opplagsstender (${winLabel})`,
      doneBadge: '+1 Opplagsstender ✓',
    },
    {
      standPos: [cx, 0.78, 3.32],
      workPos: [cx, 2.18, 3.875],
      action: 'hammer',
      pose: 'reach',
      carry: 'beam',
      label: `Legger ytre 48×198 overdekning (${winLabel})`,
      doneBadge: '+1 Overdekning ✓',
    },
    {
      standPos: [cx, 0.78, 3.32],
      workPos: [cx, 2.18, 3.8],
      action: 'trowel',
      pose: 'reach',
      carry: 'insulation',
      label: `Fyller 102 mm mineralull i overdekning (${winLabel})`,
      doneBadge: '+1 Kuldebrofri ✓',
    },
    {
      standPos: [cx, 0.78, 3.32],
      workPos: [cx, 2.18, 3.725],
      action: 'hammer',
      pose: 'reach',
      carry: 'beam',
      label: `Spikrer indre 48×198 overdekning (${winLabel})`,
      doneBadge: '+1 Overdekning ✓',
    },
    {
      standPos: [cx, 0.0, 3.32],
      workPos: [cx, 0.83, 3.8],
      action: 'hammer',
      pose: 'stand',
      carry: 'beam',
      label: `Spikrer losholt / bunnkarmstøtte (${winLabel})`,
      doneBadge: '+1 Losholt ✓',
    },
    ...cripXs.map((x, i) => ({
      standPos: [x, 0.0, 3.32] as [number, number, number],
      workPos: [x, 0.44, 3.8] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: 'kneel' as DynamicWorkerPose,
      carry: 'timber' as CarriedMaterialType,
      label: `Spikrer brystningsstender #${i + 1} (${winLabel})`,
      doneBadge: '+1 Brystning ✓',
    })),
    ...cripXs.map((x, i) => ({
      standPos: [x, 0.78, 3.32] as [number, number, number],
      workPos: [x, 2.34, 3.8] as [number, number, number],
      action: 'hammer' as WorkerAction,
      pose: 'reach' as DynamicWorkerPose,
      carry: 'timber' as CarriedMaterialType,
      label: `Spikrer overstump #${i + 1} (${winLabel})`,
      doneBadge: '+1 Overstump ✓',
    })),
  ];
}

function buildKneeCornerStops(
  ox: number,
  oz: number,
  cx: number,
  cz: number,
  sx: number,
  sz: number,
  cornerLabel: string
): RawStopItem[] {
  return [
    {
      standPos: [ox + sx * 0.5, 2.8, oz + sz * 0.5],
      workPos: [ox, 3.5, oz],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Reiser knevegg hjørnestender (${cornerLabel})`,
      doneBadge: '+1 Knevegg-hjørne ✓',
    },
    {
      standPos: [cx + sx * 0.45, 2.8, cz + sz * 0.45],
      workPos: [cx, 3.5, cz],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Skrur 48×98 L-spikerstender 2. etg (${cornerLabel})`,
      doneBadge: '+1 L-hjørne ✓',
    },
    {
      standPos: [cx + sx * 0.68, 2.8, cz + sz * 0.45],
      workPos: [cx + sx * 0.42, 3.35, cz + sz * 0.08],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Spikrer skråstøtte X på knevegg (${cornerLabel})`,
      doneBadge: '+1 Skråstøtte ✓',
    },
    {
      standPos: [cx + sx * 0.45, 2.8, cz + sz * 0.68],
      workPos: [cx + sx * 0.08, 3.35, cz + sz * 0.42],
      action: 'hammer',
      pose: 'stand',
      carry: 'timber',
      label: `Spikrer skråstøtte Z på knevegg (${cornerLabel})`,
      doneBadge: `${cornerLabel} i lodd ✓`,
    },
  ];
}

function buildGableOutriggerStops(
  standX: number,
  outX: number,
  flyX: number,
  side: 1 | -1,
  cornerLabel: string
): RawStopItem[] {
  const ds = [0.8, 2.0, 3.2, 4.15];
  return [
    ...ds.map((d, di) => {
      const oz = side * d * Math.cos(PITCH_RAD);
      const oy = RIDGE_Y - d * Math.sin(PITCH_RAD) - 0.04;
      const clampedZ = side === 1 ? Math.min(3.35, Math.max(0.6, oz)) : Math.max(-3.35, Math.min(-0.6, oz));
      return {
        standPos: [standX, 3.76, clampedZ] as [number, number, number],
        workPos: [outX, oy, oz] as [number, number, number],
        action: 'hammer' as WorkerAction,
        pose: 'reach' as DynamicWorkerPose,
        carry: 'timber' as CarriedMaterialType,
        label: `Spikrer 48×148 stikkbjelke #${di + 1}/4 gavlutstikk (${cornerLabel})`,
        doneBadge: '+1 Stikkbjelke ✓',
      };
    }),
    {
      standPos: [standX, 3.76, side * 2.2],
      workPos: [flyX, RAFTER_CENTER_Y, side * RAFTER_CENTER_Z],
      action: 'hammer',
      pose: 'reach',
      carry: 'beam',
      label: `Spikrer 48×198 flysperre på gavlutstikk (${cornerLabel})`,
      doneBadge: `+1 Flysperre ${cornerLabel} ✓`,
    },
  ];
}

/**
 * Zero-shortcut 1:1 piece-by-piece woodwork choreography for Steps 1, 3, 4, 5, 6, 7, 8!
 * Returns raw chronological segments across [0..1]; `workerBuildTracks.ts` runs `fillMaterialDeliveryStack` automatically.
 */
export function getFramingStepTrack(
  step: 1 | 3 | 4 | 5 | 6 | 7 | 8,
  workerIdx: number
): PieceChoreographySegment[] {
  switch (step) {
    // =========================================================================
    // STEG 1: 20 enkeltdeler salingsbukker (0.00..0.11) -> 4 snorer (0.11..0.14)
    //         -> Fiberduk (0.14..0.54) -> Drens/vannrør (0.54..0.76) -> Pukk (0.76..1.00)
    // =========================================================================
    case 1: {
      const geoStrips = [-4.12, -1.38, 1.38, 4.12];
      const buildGeotextileWalk = (sideOffset: number, fetchRoll: boolean): RawStopItem[] =>
        geoStrips.flatMap((gx, si) => [
          {
            standPos: [gx + sideOffset, -0.655, -4.3],
            workPos: [gx + sideOffset, -0.58, -3.5],
            action: 'trowel',
            pose: 'kneel',
            carry: fetchRoll ? 'membrane' : 'none',
            label: `Bærer inn & starter fiberduk-rull bane #${si + 1}/4 (${si > 0 ? '30 cm omlegg' : 'vestkant'})`,
          },
          {
            standPos: [gx + sideOffset, -0.655, 0.0],
            workPos: [gx + sideOffset, -0.58, 0.8],
            action: 'trowel',
            pose: 'stand',
            carry: 'none',
            label: `Ruller ut fiberduk klasse N3 bane #${si + 1}/4`,
          },
          {
            standPos: [gx + sideOffset, -0.655, 4.1],
            workPos: [gx + sideOffset, -0.58, 4.65],
            action: 'trowel',
            pose: 'kneel',
            carry: 'none',
            label: `Bretter opp 22 cm sidekant bane #${si + 1}/4`,
            doneBadge: `Bane ${si + 1} ✓`,
          },
        ]);

      if (workerIdx === 0) {
        // Sindre (betong): SW corner (5 pieces) + SE corner (5 pieces) -> South & East strings -> Geotextile -> Drainage -> Pukk
        return [
          ...buildSeries(0.0, 0.11, [
            ...buildBatterCornerStops(-5.75, 4.75, 1, 1, 'SV'),
            ...buildBatterCornerStops(5.75, 4.75, -1, 1, 'SØ'),
          ]),
          ...buildSeries(0.11, 0.14, [
            {
              standPos: [4.85, -0.655, 3.45],
              workPos: [4.87, 0.06, 3.92],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Spenner opp murersnor sørfasade på salingsbukk',
              doneBadge: '+1 Snor sør ✓',
            },
            {
              standPos: [4.4, -0.655, -3.45],
              workPos: [4.87, 0.06, -3.92],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Spenner opp murersnor østgavl & sjekker diagonal',
              doneBadge: '+1 Snor øst ✓',
            },
          ]),
          ...buildSeries(0.14, 0.54, buildGeotextileWalk(-1.15, true)),
          ...buildSeries(0.54, 0.76, [
            { standPos: [0.0, -0.655, 3.75], workPos: [0.0, -0.55, 4.28], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø110 drensrør sørside (fall ≥ 1:100)', doneBadge: '+1 Drensrør ✓' },
            { standPos: [4.62, -0.655, 0.0], workPos: [5.18, -0.55, 0.0], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø110 drensrør østside & hjørnebend', doneBadge: '+1 Drensrør ✓' },
            { standPos: [0.0, -0.655, -3.75], workPos: [0.0, -0.55, -4.28], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø110 drensrør nordside', doneBadge: '+1 Drensrør ✓' },
            { standPos: [-4.62, -0.655, 0.0], workPos: [-5.18, -0.55, 0.0], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø110 drensrør vestside & SV-bend', doneBadge: '+1 Drensrør ✓' },
            { standPos: [4.65, -0.655, 3.8], workPos: [5.18, -0.34, 4.28], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Monterer spylekum #1 (SØ hjørne)', doneBadge: '+1 Spylekum ✓' },
            { standPos: [-4.65, -0.655, -3.8], workPos: [-5.18, -0.34, -4.28], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Monterer spylekum #2 (NV hjørne)', doneBadge: '+1 Spylekum ✓' },
            { standPos: [5.05, -0.655, 4.25], workPos: [5.58, -0.38, 4.68], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Setter Ø400 sandfangkum m/støpejernslokk', doneBadge: '+1 Sandfangkum ✓' },
            { standPos: [-0.35, -0.655, -3.1], workPos: [-0.35, -0.56, -3.55], action: 'hammer', pose: 'kneel', carry: 'pipe', label: 'Legger 25 mm² Cu ringjord (NEK 400)', doneBadge: '+1 Ringjord ✓' },
          ]),
          ...buildSeries(
            0.76,
            1.0,
            [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5].map((px, pi) => ({
              standPos: [px, -0.45, 2.2] as [number, number, number],
              workPos: [px, -0.45, 1.4] as [number, number, number],
              action: (pi % 2 === 0 ? 'trowel' : 'measure') as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'none' as CarriedMaterialType,
              label: `Avretter & laser-sjekker 200 mm pukk felt #${pi + 1}/6`,
              doneBadge: pi === 5 ? '+1 Pukklag OK ✓' : undefined,
            }))
          ),
        ];
      }

      // Jonas (rorlegger): NW corner (5 pieces) + NE corner (5 pieces) -> North & West strings -> Geotextile -> Water/Waste -> Pukk
      return [
        ...buildSeries(0.0, 0.11, [
          ...buildBatterCornerStops(-5.75, -4.75, 1, -1, 'NV'),
          ...buildBatterCornerStops(5.75, -4.75, -1, -1, 'NØ'),
        ]),
        ...buildSeries(0.11, 0.14, [
          {
            standPos: [-4.85, -0.655, -3.45],
            workPos: [-4.87, 0.06, -3.92],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Spenner opp murersnor nordfasade på salingsbukk',
            doneBadge: '+1 Snor nord ✓',
          },
          {
            standPos: [-4.4, -0.655, 3.45],
            workPos: [-4.87, 0.06, 3.92],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Spenner opp murersnor vestgavl i kryssmål',
            doneBadge: '+1 Snor vest ✓',
          },
        ]),
        ...buildSeries(0.14, 0.54, buildGeotextileWalk(1.15, false)),
        ...buildSeries(0.54, 0.76, [
          { standPos: [-2.1, -0.655, -1.9], workPos: [-2.2, -0.46, -2.5], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø32 PEL vanninntak i rørgrøft', doneBadge: '+1 Vanninntak ✓' },
          { standPos: [-2.2, -0.655, -3.9], workPos: [-2.2, -0.44, -4.45], action: 'pipe', pose: 'kneel', carry: 'bolt', label: 'Monterer utvendig bakkekran m/støpejernslokk', doneBadge: '+1 Bakkekran ✓' },
          { standPos: [-0.3, -0.655, -3.8], workPos: [-0.3, -0.46, -4.45], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Trekker Ø50 rødt trekkerør strøm & Ø32 fiber', doneBadge: '+1 Trekkerør ✓' },
          { standPos: [-2.7, -0.655, -1.9], workPos: [-2.6, -0.46, -2.5], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø110 hovedavløp (fall 1:60)', doneBadge: '+1 Hovedavløp ✓' },
          { standPos: [-3.5, -0.655, -2.3], workPos: [-3.75, -0.35, -2.95], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Setter oppstikk sluk & WC på bad', doneBadge: '+2 Oppstikk ✓' },
          { standPos: [2.1, -0.655, -2.7], workPos: [2.65, -0.35, -3.28], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Setter oppstikk kjøkken & teknisk rom m/lokk', doneBadge: '+2 Oppstikk ✓' },
        ]),
        ...buildSeries(
          0.76,
          1.0,
          [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5].map((px, pi) => ({
            standPos: [px, -0.45, -2.2] as [number, number, number],
            workPos: [px, -0.45, -1.4] as [number, number, number],
            action: 'trowel' as WorkerAction,
            pose: 'stand' as DynamicWorkerPose,
            carry: 'none' as CarriedMaterialType,
            label: `Komprimerer pukk 16–22 mm rundt rør felt #${pi + 1}/6`,
          }))
        ),
      ];
    }

    // =========================================================================
    // STEG 3: Ø12 armering -> K131 nett -> PEX sløyfer -> Trestolpe (0.74..0.76)
    //         & 6 bar fordelerstokk/manometer (0.76..0.78) -> B30 Betongstøp
    // =========================================================================
    case 3: {
      if (workerIdx === 0) {
        return [
          ...buildSeries(0.0, 0.2, [
            {
              standPos: [2.5, -0.12, 3.1],
              workPos: [2.5, -0.1, 3.68],
              action: 'pipe',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Binder 2×Ø12 kamstål front',
            },
            {
              standPos: [4.05, -0.12, 0.0],
              workPos: [4.62, -0.1, 0.0],
              action: 'pipe',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Binder Ø12 kamstål øst',
            },
            {
              standPos: [-2.2, -0.12, 3.1],
              workPos: [-2.2, -0.1, 3.68],
              action: 'pipe',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Låser L-hjørnejern i kantbjelke',
              doneBadge: '+1 Armering ✓',
            },
          ]),
          ...buildSeries(0.2, 0.4, [
            {
              standPos: [2.8, -0.08, 1.6],
              workPos: [2.8, -0.06, 0.9],
              action: 'hammer',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Legger K131-matte #1 på 35 mm stoler',
              doneBadge: '+1 K131-matte ✓',
            },
            {
              standPos: [0.0, -0.08, 1.6],
              workPos: [0.0, -0.06, 0.9],
              action: 'hammer',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Legger K131-matte #2 (overlapp 2 ruter)',
              doneBadge: '+1 K131-matte ✓',
            },
            {
              standPos: [-2.8, -0.08, 1.6],
              workPos: [-2.8, -0.06, 0.9],
              action: 'hammer',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Legger K131-matte #3 vestre sone',
              doneBadge: '+1 K131-matte ✓',
            },
            {
              standPos: [1.8, -0.08, -1.4],
              workPos: [1.8, -0.06, -2.0],
              action: 'hammer',
              pose: 'kneel',
              carry: 'rebar',
              label: 'Binder K131-matte #4 nordre sone',
              doneBadge: '+1 K131-matte ✓',
            },
          ]),
          ...buildSeries(0.4, 0.78, [
            { standPos: [5.42, -0.44, 2.8], workPos: [4.86, -0.04, 2.8], action: 'trowel', pose: 'kneel', carry: 'eps', label: 'Fester 8 mm PE kantisolasjon mot ringmur øst-sør', doneBadge: '+1 Kantlist ✓' },
            { standPos: [5.42, -0.44, 0.0], workPos: [4.86, -0.04, 0.0], action: 'trowel', pose: 'kneel', carry: 'eps', label: 'Fester 8 mm ekspansjonslist langs ringmur øst-midt' },
            { standPos: [5.42, -0.44, -2.8], workPos: [4.86, -0.04, -2.8], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fester 8 mm kantisolasjon mot ringmur nord-øst', doneBadge: '+1 Kantlist Ø ✓' },
            { standPos: [2.6, -0.44, -4.48], workPos: [2.6, -0.04, -3.9], action: 'trowel', pose: 'kneel', carry: 'eps', label: 'Fester 8 mm kantisolasjon langs bakre ringmur Ø' },
            { standPos: [-0.6, -0.44, -4.48], workPos: [-0.6, -0.04, -3.9], action: 'measure', pose: 'kneel', carry: 'none', label: 'Setter laserhøydemerke for 100 mm B30-plate på bakmur' },
            { standPos: [-3.4, -0.44, -4.48], workPos: [-3.4, -0.04, -3.9], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fester 8 mm kantisolasjon langs bakre ringmur V', doneBadge: '+1 Kantlist N ✓' },
            { standPos: [-5.42, -0.44, -2.2], workPos: [-4.86, -0.04, -2.2], action: 'trowel', pose: 'kneel', carry: 'eps', label: 'Fester 8 mm kantisolasjon mot vestre ringmur N' },
            { standPos: [-5.42, -0.44, 1.8], workPos: [-4.86, -0.04, 1.8], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fester 8 mm kantisolasjon mot vestre ringmur S', doneBadge: '+1 Kantlist V ✓' },
            { standPos: [-3.2, -0.44, 4.48], workPos: [-3.2, -0.04, 3.9], action: 'trowel', pose: 'kneel', carry: 'eps', label: 'Fester 8 mm kantisolasjon langs søndre ringmur V' },
            { standPos: [1.8, -0.44, 4.48], workPos: [1.8, -0.04, 3.9], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fester 8 mm kantisolasjon langs søndre ringmur Ø', doneBadge: '+4 Vegger kantlist ✓' },
            { standPos: [4.2, -0.44, 4.48], workPos: [4.0, -0.05, 3.6], action: 'measure', pose: 'kneel', carry: 'bolt', label: 'Kontrollerer ≥ 35 mm armeringsoverdekning & avstandsstoler' },
            { standPos: [5.42, -0.44, 1.6], workPos: [4.86, 0.05, 1.6], action: 'pipe', pose: 'stand', carry: 'bolt', label: 'Klargjør slangefeste & stavvibrator før B30 betongstøp', doneBadge: '+1 Klar til støp ✓' },
          ]),
          // 0.78..1.00: 16 methodical exterior concrete-pour, vibration, laser-check, bull-float & troweling stops
          // strictly outside the ringmur (North, East & South perimeter) synced 1:1 with the 4-bay serpentine hose sweep!
          ...buildSeries(0.78, 1.0, [
            {
              standPos: [-2.6, -0.44, -4.52],
              workPos: [-3.8, -0.04, -3.12],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Styrer pumpebil-slange i NV-hjørne & fyller bakre kantbjelke',
            },
            {
              standPos: [-0.2, -0.44, -4.52],
              workPos: [-0.35, -0.04, -3.15],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Følger utglidende B30 betong langs bakre kantbjelke',
            },
            {
              standPos: [2.8, -0.44, -4.52],
              workPos: [3.2, -0.04, -3.1],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Fyller NØ-hjørne mens betongen sklir rolig sørover over K131-nettet',
            },
            {
              standPos: [4.2, -0.44, -4.52],
              workPos: [3.85, -0.03, -3.08],
              action: 'drill',
              pose: 'stand',
              carry: 'none',
              label: 'Stavvibrerer bakre kantbjelke & NØ-hjørne fri for luftlommer',
              doneBadge: '+1 Bakre felt støpt ✓',
            },
            {
              standPos: [5.42, -0.44, -1.6],
              workPos: [3.9, -0.02, -1.16],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Leder betongslangen frem i øvre midtfelt & østre kantbjelke',
            },
            {
              standPos: [5.42, -0.44, -0.7],
              workPos: [0.4, -0.02, -1.04],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Fyller 250 mm forsterket midtvot (-0,20, 0,00) & øvre midtfelt',
            },
            {
              standPos: [1.2, -0.44, -4.52],
              workPos: [0.8, 0.0, -2.9],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Kontrollerer støpehøyde kote 0,000 (±2 mm) med rotasjonslaser',
            },
            {
              standPos: [3.4, -0.44, -4.52],
              workPos: [3.1, 0.0, -2.85],
              action: 'trowel',
              pose: 'stand',
              carry: 'none',
              label: 'Slodder (disser) ferdigfylt bakre sone med lang slodde fra ringmur',
              doneBadge: '+1 Øvre midtfelt ✓',
            },
            {
              standPos: [5.42, -0.44, 0.4],
              workPos: [2.2, -0.02, 0.95],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Observerer viskøs flytefront skli over rød Ø16 PEX i nedre midtfelt',
            },
            {
              standPos: [5.42, -0.44, 1.3],
              workPos: [3.9, -0.02, 1.12],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Fyller østre kantbjelke i sone 3 opp til overkant ringmur',
            },
            {
              standPos: [5.42, -0.44, 1.9],
              workPos: [3.8, -0.01, 1.25],
              action: 'drill',
              pose: 'stand',
              carry: 'none',
              label: 'Stavvibrerer fersk B30 rundt kamstål & PEX-sløyfer i øst',
              doneBadge: '+1 Nedre midtfelt ✓',
            },
            {
              standPos: [5.42, -0.44, 0.0],
              workPos: [3.5, 0.0, 0.0],
              action: 'trowel',
              pose: 'stand',
              carry: 'none',
              label: 'Jevner ut støpebølger i midtfeltet med bull-float fra utsiden',
            },
            {
              standPos: [3.9, -0.44, 4.52],
              workPos: [3.85, -0.02, 3.04],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Støper SØ-hjørne & søndre kantbjelke mot 8 mm kantisolasjon',
            },
            {
              standPos: [0.8, -0.44, 4.52],
              workPos: [0.2, -0.01, 3.1],
              action: 'pour',
              pose: 'stand',
              carry: 'none',
              label: 'Fyller siste frontfelt mens betongen sklir jevnt ut i SV-hjørnet',
            },
            {
              standPos: [-1.8, -0.44, 4.52],
              workPos: [-2.1, -0.01, 3.05],
              action: 'drill',
              pose: 'stand',
              carry: 'none',
              label: 'Vibrerer frontkant & sikrer full omstøping av armering (≥35 mm)',
              doneBadge: '+1 Frontfelt støpt ✓',
            },
            {
              standPos: [1.6, -0.44, 4.52],
              workPos: [1.6, 0.0, 2.95],
              action: 'trowel',
              pose: 'stand',
              carry: 'none',
              label: 'Slodder & stålglatter 100 mm B30 betongplate til plan kote 0,000',
              doneBadge: '+1 B30 plate støpt ✓',
            },
          ]),
        ];
      }

      const pexXs = [0.4, 1.24, 2.08, 2.92, 3.76, -3.62, -2.66, -1.7, -0.74];
      const pexWalkStops: RawStopItem[] = pexXs.flatMap((px, i) => {
        const zA = i % 2 === 0 ? -2.2 : 2.2;
        const zB = i % 2 === 0 ? 2.2 : -2.2;
        return [
          {
            standPos: [px, -0.05, zA],
            workPos: [px, -0.045, zA * 0.7],
            action: 'pipe',
            pose: 'kneel',
            carry: 'pipe',
            label: `Ruller ut Ø16 PEX sløyfe #${i + 1} (cc 200)`,
          },
          {
            standPos: [px, -0.05, zB],
            workPos: [px, -0.045, zB * 0.85],
            action: 'pipe',
            pose: 'kneel',
            carry: 'none',
            label: `Stripser PEX sløyfe #${i + 1} & legger U-sving`,
            doneBadge: `+1 PEX #${i + 1} ✓`,
          },
        ];
      });

      return [
        ...buildSeries(0.0, 0.4, [
          { standPos: [-2.4, -0.12, -2.5], workPos: [-2.05, 0.2, -2.9], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Bærer inn Ø16 PEX-kveiler & monterer avhaspler i teknisk sone', doneBadge: '+1 PEX-avhaspler ✓' },
          { standPos: [-1.6, -0.12, -2.6], workPos: [-1.95, 0.15, -2.95], action: 'pipe', pose: 'kneel', carry: 'bolt', label: 'Trer korrugerte varerør & bøyestøtter for oppstikk til stokk', doneBadge: '+9 Bøyestøtter ✓' },
          { standPos: [-3.4, -0.12, -2.4], workPos: [-3.75, -0.08, -2.95], action: 'measure', pose: 'kneel', carry: 'none', label: 'Merker ut cc 150 mm våtromssone rundt sluk på bad' },
          { standPos: [-3.4, -0.12, -1.2], workPos: [-3.8, -0.08, -1.2], action: 'measure', pose: 'kneel', carry: 'bolt', label: 'Legger ut strips- og klipsbaner for vestre gulvvarmekurs' },
          { standPos: [-1.4, -0.12, -2.2], workPos: [-1.4, -0.08, -2.8], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Bærer inn tur/retur samlerør & kuplinger til fordelerstokk', doneBadge: '+1 Samlerør ✓' },
          { standPos: [-2.2, -0.12, -2.2], workPos: [-1.95, 0.22, -2.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer kurslengder (≤ 90 m per kurs) på kurskart' },
        ]),
        ...buildSeries(0.4, 0.74, pexWalkStops),
        // 0.74..0.76: Håkon first carries & hammers the temporary wooden post into place
        ...buildSeries(0.74, 0.76, [
          {
            standPos: [-1.45, -0.05, -2.2],
            workPos: [-1.95, 0.55, -2.55],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Slår ned midlertidig trestolpe for fordelerstokk',
            doneBadge: '+1 Trestolpe ✓',
          },
        ]),
        // 0.76..0.78: Håkon mounts & pressurizes the brass manifold + 6 bar manometer
        ...buildSeries(0.76, 0.78, [
          {
            standPos: [-1.45, -0.05, -2.2],
            workPos: [-1.95, 0.88, -2.55],
            action: 'pipe',
            pose: 'stand',
            carry: 'pipe',
            label: 'Monterer fordelerstokk & trykktester 6 bar (§ 15-5)',
            doneBadge: '6 bar OK ✓',
          },
        ]),
        // 0.78..1.00: Håkon stays strictly outside on the West perimeter (X = -5.42), monitoring 6-bar PEX pressure
        // and verifying Ø110 drain/WC risers remain plumb as the viscous B30 concrete front creeps across the west bays!
        ...buildSeries(0.78, 1.0, [
          {
            standPos: [-5.42, -0.44, -2.6],
            workPos: [-1.95, 0.88, -2.55],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Overvåker 6,0 bar manometertrykk ved støpestart i NV-sone',
          },
          {
            standPos: [-5.42, -0.44, -3.1],
            workPos: [-3.75, 0.15, -2.95],
            action: 'inspect',
            pose: 'stand',
            carry: 'none',
            label: 'Kontrollerer at Ø110 sluk- & WC-oppstikk står i lodd når betongen sklir inn',
          },
          {
            standPos: [-5.42, -0.44, -1.6],
            workPos: [-4.3, 0.12, -1.62],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Sjekker varerør & rørmansjetter ved vestre ringmur under utglidning',
          },
          {
            standPos: [-5.42, -0.44, -2.4],
            workPos: [-1.95, 0.88, -2.55],
            action: 'inspect',
            pose: 'stand',
            carry: 'none',
            label: 'Avleser 6,0 bar trykkstabilitet på fordelerstokk (TEK17 § 15-5)',
            doneBadge: '6,0 bar stabilt ✓',
          },
          {
            standPos: [-5.42, -0.44, -0.4],
            workPos: [-3.8, -0.02, -0.6],
            action: 'inspect',
            pose: 'stand',
            carry: 'none',
            label: 'Kontrollerer at PEX-sløyfer i badsone ligger faststripset under støpefronten',
          },
          {
            standPos: [-5.42, -0.44, 1.1],
            workPos: [-3.85, -0.02, 1.05],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Måler overdekning over gulvvarmerør (≥ 35 mm B30) i vestre felt',
          },
          {
            standPos: [-5.42, -0.44, 2.5],
            workPos: [-3.85, -0.01, 2.75],
            action: 'inspect',
            pose: 'stand',
            carry: 'none',
            label: 'Følger betongens utglidning inn i SV-hjørnet utenfor ringmur',
          },
          {
            standPos: [-5.42, -0.44, -2.2],
            workPos: [-1.95, 0.88, -2.55],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Signerer sluttkontroll 6,0 bar trykktest etter ferdig B30 betongstøp',
            doneBadge: 'Trykktest godkjent ✓',
          },
        ]),
      ];
    }

    // =========================================================================
    // STEG 4: EPDM svillmembran (0.00..0.24) -> 9 bunnsvill-planker ≤4,80 m (0.24..0.48)
    //         -> 43 M12×180 ankerbolter 1-for-1 (0.48..1.00)
    // =========================================================================
    case 4: {
      if (workerIdx === 0) {
        const frontEastBolts = ANCHOR_BOLTS.slice(0, FRONT_EAST_BOLT_COUNT);
        return [
          ...buildSeries(0.0, 0.24, [
            {
              standPos: [3.2, 0.0, 3.25],
              workPos: [3.2, 0.01, 3.8],
              action: 'trowel',
              pose: 'kneel',
              carry: 'membrane',
              label: 'Legger EPDM svillmembran & skumlist front',
            },
            {
              standPos: [4.15, 0.0, 1.5],
              workPos: [4.7, 0.01, 1.5],
              action: 'trowel',
              pose: 'kneel',
              carry: 'membrane',
              label: 'Legger EPDM svillmembran østvegg',
              doneBadge: '+1 Membran ✓',
            },
          ]),
          // 5 realistic sill planks ≤ 3.70 m (front-east split at X = 1.70 into 2.40 m + 3.10 m)
          ...buildSeries(0.24, 0.48, [
            {
              standPos: [-3.25, 0.0, 3.25],
              workPos: [-3.25, 0.03, 3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Legger bunnsvill 48×198 front vest (3,10 m #1/5)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [0.5, 0.0, 3.25],
              workPos: [0.5, 0.03, 3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Legger bunnsvill 48×198 front midt (2,40 m #2/5)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [3.25, 0.0, 3.25],
              workPos: [3.25, 0.03, 3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Legger bunnsvill 48×198 front øst (3,10 m #3/5)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [4.15, 0.0, 1.85],
              workPos: [4.7, 0.03, 1.85],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Legger bunnsvill 48×198 øst sør (3,70 m #4/5)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [4.15, 0.0, -1.85],
              workPos: [4.7, 0.03, -1.85],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Legger bunnsvill 48×198 øst nord (3,70 m #5/5)',
              doneBadge: '+1 Bunnsvill ✓',
            },
          ]),
          ...buildSeries(
            0.48,
            1.0,
            frontEastBolts.map((b, i) => ({
              standPos: standOffsetForPerimeter(b, 0.0),
              workPos: b,
              action: 'drill',
              pose: 'kneel',
              carry: 'bolt',
              label: `Borer & drar til M12 bolt #${i + 1} (45 Nm)`,
              doneBadge: '+1 M12 Bolt ✓',
            }))
          ),
        ];
      }

      const backWestBolts = ANCHOR_BOLTS.slice(FRONT_EAST_BOLT_COUNT);
      return [
        ...buildSeries(0.0, 0.24, [
          {
            standPos: [0.0, 0.0, -3.25],
            workPos: [0.0, 0.01, -3.8],
            action: 'trowel',
            pose: 'kneel',
            carry: 'membrane',
            label: 'Legger EPDM svillmembran bakvegg',
          },
          {
            standPos: [-4.15, 0.0, 0.0],
            workPos: [-4.7, 0.01, 0.0],
            action: 'trowel',
            pose: 'kneel',
            carry: 'membrane',
            label: 'Legger EPDM svillmembran vestvegg',
          },
        ]),
        ...buildSeries(0.24, 0.48, [
          {
            standPos: [2.4, 0.0, -3.25],
            workPos: [2.4, 0.03, -3.8],
            action: 'hammer',
            pose: 'kneel',
            carry: 'beam',
            label: 'Legger bunnsvill 48×198 bak øst (4,80 m #1/4)',
            doneBadge: '+1 Bunnsvill ✓',
          },
          {
            standPos: [-2.4, 0.0, -3.25],
            workPos: [-2.4, 0.03, -3.8],
            action: 'hammer',
            pose: 'kneel',
            carry: 'beam',
            label: 'Legger bunnsvill 48×198 bak vest (4,80 m #2/4)',
            doneBadge: '+1 Bunnsvill ✓',
          },
          {
            standPos: [-4.15, 0.0, -1.85],
            workPos: [-4.7, 0.03, -1.85],
            action: 'hammer',
            pose: 'kneel',
            carry: 'beam',
            label: 'Legger bunnsvill 48×198 vest nord (3,70 m #3/4)',
            doneBadge: '+1 Bunnsvill ✓',
          },
          {
            standPos: [-4.15, 0.0, 1.85],
            workPos: [-4.7, 0.03, 1.85],
            action: 'hammer',
            pose: 'kneel',
            carry: 'beam',
            label: 'Legger bunnsvill 48×198 vest sør (3,70 m #4/4)',
            doneBadge: '+1 Bunnsvill ✓',
          },
        ]),
        ...buildSeries(
          0.48,
          1.0,
          backWestBolts.map((b, i) => ({
            standPos: standOffsetForPerimeter(b, 0.0),
            workPos: b,
            action: 'drill',
            pose: 'kneel',
            carry: 'bolt',
            label: `Drar til M12 bolt #${FRONT_EAST_BOLT_COUNT + 1 + i} (50×50 skive)`,
            doneBadge: '+1 M12 Bolt ✓',
          }))
        ),
      ];
    }

    // =========================================================================
    // STEG 5: 100% Håndlagt Bindingsverk 1. Etasje (4 Tømrere, 0 Snarveier!)
    // =========================================================================
    case 5: {
      if (workerIdx === 0) {
        // Lars (0): SW L-corner (4) -> Front 1st top plate (2) -> 10 Front full studs -> Win #1 & #2 (24) -> Front 2nd top plate (2) -> East partition wall (9)
        return [
          ...buildSeries(
            0.0,
            0.14,
            buildLCorner1stFloorStops(-4.7, 3.8, -4.576, 3.65, 1, -1, 'SV')
          ),
          ...buildSeries(0.14, 0.22, [
            {
              standPos: [-2.65, 0.92, 3.36],
              workPos: [-2.65, 2.48, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill 48×198 front vest (4,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
            {
              standPos: [2.15, 0.92, 3.36],
              workPos: [2.15, 2.48, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill 48×198 front øst (5,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
          ]),
          ...buildSeries(
            0.22,
            0.52,
            FRONT_FULL_STUDS.map((x, i) => ({
              standPos: [x, 0.0, 3.36],
              workPos: [x, 1.15, 3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer fullstender front #${i + 1}/${FRONT_FULL_STUDS.length} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.52, 0.74, [
            ...buildFrontWindowOpeningStops(1.6, [1.3, 1.9], 'stuevindu #1'),
            ...buildFrontWindowOpeningStops(3.4, [3.1, 3.7], 'stuevindu #2'),
          ]),
          ...buildSeries(0.74, 0.82, [
            {
              standPos: [-1.95, 0.92, 3.36],
              workPos: [-1.95, 2.52, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill front vest (5,30 m — 1,2 m omlegg)',
              doneBadge: '+1 2. toppsvill ✓',
            },
            {
              standPos: [2.65, 0.92, 3.36],
              workPos: [2.65, 2.52, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill front øst (3,90 m) + hjørnebeslag',
              doneBadge: '+1 2. toppsvill ✓',
            },
          ]),
          ...buildSeries(0.82, 1.0, [
            {
              standPos: [-1.52, 0.0, -2.45],
              workPos: [-2.0, 0.01, -2.45],
              action: 'trowel',
              pose: 'kneel',
              carry: 'membrane',
              label: 'Legger EPDM lyd-/fuktpakning øst-skillevegg',
              doneBadge: '+1 Pakning ✓',
            },
            {
              standPos: [-1.52, 0.0, -2.45],
              workPos: [-2.0, 0.03, -2.45],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer 48×98 bunnsvill øst-skillevegg',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [-1.52, 0.0, -3.35],
              workPos: [-2.0, 1.25, -3.7],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer T-spikerslag mot nordre yttervegg',
              doneBadge: '+1 T-spikerslag ✓',
            },
            {
              standPos: [-1.52, 0.92, -2.45],
              workPos: [-2.0, 2.47, -2.45],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 48×98 toppsvill øst-skillevegg',
              doneBadge: '+1 Toppsvill ✓',
            },
            ...[-3.4, -2.8, -2.2, -1.6].map((z, si) => ({
              standPos: [-1.52, 0.0, z] as [number, number, number],
              workPos: [-2.0, 1.15, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer 48×98 innervegg-stender øst #${si + 1}/4`,
              doneBadge: '+1 Stender ✓',
            })),
            {
              standPos: [-1.52, 0.0, -0.85],
              workPos: [-2.0, 1.15, -1.2],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer 98×98 hjørnestender baderomsvegg',
              doneBadge: '+1 Innervegg ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 1) {
        // Eirik (1): SE L-corner (4) -> East 1st top plate (2) -> 10 East full studs -> East Window (14) -> East 2nd top plate (2) -> Front & East wind braces (2)
        const eastCripZs = [-0.6, 0.0, 0.6];
        return [
          ...buildSeries(
            0.0,
            0.14,
            buildLCorner1stFloorStops(4.7, 3.8, 4.576, 3.65, -1, -1, 'SØ')
          ),
          ...buildSeries(0.14, 0.22, [
            {
              standPos: [4.26, 0.92, -2.45],
              workPos: [4.7, 2.48, -2.45],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill 48×198 øst nord (2,50 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
            {
              standPos: [4.26, 0.92, 1.25],
              workPos: [4.7, 2.48, 1.25],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill 48×198 øst sør (4,90 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
          ]),
          ...buildSeries(
            0.22,
            0.52,
            EAST_FULL_STUDS.map((z, i) => ({
              standPos: [4.26, 0.0, z],
              workPos: [4.7, 1.15, z],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer fullstender øst #${i + 1}/${EAST_FULL_STUDS.length} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.52, 0.74, [
            {
              standPos: [4.26, 0.0, -0.82],
              workPos: [4.7, 1.15, -0.824],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer nordre bærestender (østvindu)',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [4.26, 0.0, 0.82],
              workPos: [4.7, 1.15, 0.824],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer søndre bærestender (østvindu)',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [4.26, 0.0, -0.76],
              workPos: [4.7, 1.06, -0.776],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester nordre opplagsstender (østvindu)',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [4.26, 0.0, 0.76],
              workPos: [4.7, 1.06, 0.776],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester søndre opplagsstender (østvindu)',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [4.26, 0.78, 0.0],
              workPos: [4.775, 2.18, 0.0],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Legger ytre 48×198 overdekning (østvindu)',
              doneBadge: '+1 Overdekning ✓',
            },
            {
              standPos: [4.26, 0.78, 0.0],
              workPos: [4.7, 2.18, 0.0],
              action: 'trowel',
              pose: 'reach',
              carry: 'insulation',
              label: 'Fyller 102 mm mineralull i overdekning (østvindu)',
              doneBadge: '+1 Kuldebrofri ✓',
            },
            {
              standPos: [4.26, 0.78, 0.0],
              workPos: [4.625, 2.18, 0.0],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer indre 48×198 overdekning (østvindu)',
              doneBadge: '+1 Overdekning ✓',
            },
            {
              standPos: [4.26, 0.0, 0.0],
              workPos: [4.7, 0.83, 0.0],
              action: 'hammer',
              pose: 'stand',
              carry: 'beam',
              label: 'Spikrer losholt 48×198 (østvindu)',
              doneBadge: '+1 Losholt ✓',
            },
            ...eastCripZs.map((z, i) => ({
              standPos: [4.26, 0.0, z] as [number, number, number],
              workPos: [4.7, 0.44, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer brystningsstender #${i + 1}/3 (østvindu)`,
              doneBadge: '+1 Brystning ✓',
            })),
            ...eastCripZs.map((z, i) => ({
              standPos: [4.26, 0.78, z] as [number, number, number],
              workPos: [4.7, 2.34, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer overstump #${i + 1}/3 (østvindu)`,
              doneBadge: '+1 Overstump ✓',
            })),
          ]),
          ...buildSeries(0.74, 0.82, [
            {
              standPos: [4.26, 0.92, -1.35],
              workPos: [4.7, 2.52, -1.35],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill øst nord (5,10 m — hjørneomlegg)',
              doneBadge: '+1 2. toppsvill ✓',
            },
            {
              standPos: [4.26, 0.92, 2.55],
              workPos: [4.7, 2.52, 2.55],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill øst sør (2,70 m — forskutt skjøt)',
              doneBadge: '+1 2. toppsvill ✓',
            },
          ]),
          ...buildSeries(0.82, 1.0, [
            {
              standPos: [-3.2, 0.0, 3.22],
              workPos: [-3.2, 1.25, 3.68],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer midlertidig skråband frontvegg (23×98)',
              doneBadge: '+1 Skråband ✓',
            },
            {
              standPos: [4.12, 0.0, 2.1],
              workPos: [4.58, 1.25, 2.1],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer midlertidig skråband østvegg (23×98)',
              doneBadge: '+1 Avstivet ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 2) {
        // Henrik (2): NE L-corner (4) -> Back 1st top plate (2) -> 11 Back full studs -> Kitchen window (14) -> Back 2nd top plate (2) -> South partition wall (12)
        const kCripXs = [1.3, 1.9, 2.5];
        return [
          ...buildSeries(
            0.0,
            0.14,
            buildLCorner1stFloorStops(4.7, -3.8, 4.576, -3.65, -1, 1, 'NØ')
          ),
          ...buildSeries(0.14, 0.22, [
            {
              standPos: [2.15, 0.92, -3.36],
              workPos: [2.15, 2.48, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill 48×198 bak øst (5,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
            {
              standPos: [-2.65, 0.92, -3.36],
              workPos: [-2.65, 2.48, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill 48×198 bak vest (4,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
          ]),
          ...buildSeries(
            0.22,
            0.52,
            BACK_FULL_STUDS.map((x, i) => ({
              standPos: [x, 0.0, -3.36],
              workPos: [x, 1.15, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer fullstender bakvegg #${i + 1}/${BACK_FULL_STUDS.length} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.52, 0.74, [
            {
              standPos: [1.18, 0.0, -3.32],
              workPos: [1.176, 1.15, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer venstre bærestender (kjøkkenvindu)',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [2.82, 0.0, -3.32],
              workPos: [2.824, 1.15, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer høyre bærestender (kjøkkenvindu)',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [1.24, 0.0, -3.32],
              workPos: [1.224, 1.06, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester venstre opplagsstender (kjøkkenvindu)',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [2.76, 0.0, -3.32],
              workPos: [2.776, 1.06, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester høyre opplagsstender (kjøkkenvindu)',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [2.0, 0.78, -3.32],
              workPos: [2.0, 2.18, -3.875],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Legger ytre 48×198 overdekning (kjøkkenvindu)',
              doneBadge: '+1 Overdekning ✓',
            },
            {
              standPos: [2.0, 0.78, -3.32],
              workPos: [2.0, 2.18, -3.8],
              action: 'trowel',
              pose: 'reach',
              carry: 'insulation',
              label: 'Fyller 102 mm mineralull i overdekning (kjøkkenvindu)',
              doneBadge: '+1 Kuldebrofri ✓',
            },
            {
              standPos: [2.0, 0.78, -3.32],
              workPos: [2.0, 2.18, -3.725],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer indre 48×198 overdekning (kjøkkenvindu)',
              doneBadge: '+1 Overdekning ✓',
            },
            {
              standPos: [2.0, 0.0, -3.32],
              workPos: [2.0, 0.98, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'beam',
              label: 'Spikrer losholt 48×198 (kjøkkenvindu)',
              doneBadge: '+1 Losholt ✓',
            },
            ...kCripXs.map((x, i) => ({
              standPos: [x, 0.0, -3.32] as [number, number, number],
              workPos: [x, 0.51, -3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer brystningsstender #${i + 1}/3 (kjøkkenvindu)`,
              doneBadge: '+1 Brystning ✓',
            })),
            ...kCripXs.map((x, i) => ({
              standPos: [x, 0.78, -3.32] as [number, number, number],
              workPos: [x, 2.34, -3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer overstump #${i + 1}/3 (kjøkkenvindu)`,
              doneBadge: '+1 Overstump ✓',
            })),
          ]),
          ...buildSeries(0.74, 0.82, [
            {
              standPos: [2.65, 0.92, -3.36],
              workPos: [2.65, 2.52, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill bak øst (3,90 m) + hjørnebeslag',
              doneBadge: '+1 2. toppsvill ✓',
            },
            {
              standPos: [-1.95, 0.92, -3.36],
              workPos: [-1.95, 2.52, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill bak vest (5,30 m — 1,2 m omlegg)',
              doneBadge: '+1 2. toppsvill ✓',
            },
          ]),
          ...buildSeries(0.82, 1.0, [
            {
              standPos: [-3.975, 0.0, -0.72],
              workPos: [-3.975, 0.01, -1.2],
              action: 'trowel',
              pose: 'kneel',
              carry: 'membrane',
              label: 'Legger EPDM fuktpakning sør-skillevegg (vest)',
              doneBadge: '+1 Pakning ✓',
            },
            {
              standPos: [-3.975, 0.0, -0.72],
              workPos: [-3.975, 0.03, -1.2],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer 48×98 bunnsvill sør-skillevegg (vest)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [-2.25, 0.0, -0.72],
              workPos: [-2.225, 0.01, -1.2],
              action: 'trowel',
              pose: 'kneel',
              carry: 'membrane',
              label: 'Legger EPDM fuktpakning sør-skillevegg (øst)',
              doneBadge: '+1 Pakning ✓',
            },
            {
              standPos: [-2.25, 0.0, -0.72],
              workPos: [-2.225, 0.03, -1.2],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer 48×98 bunnsvill sør-skillevegg (øst)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [-4.22, 0.0, -0.72],
              workPos: [-4.6, 1.25, -1.2],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Spikrer T-spikerslag mot vestre yttervegg',
              doneBadge: '+1 T-spikerslag ✓',
            },
            {
              standPos: [-3.3, 0.92, -0.72],
              workPos: [-3.3, 2.47, -1.2],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 48×98 toppsvill baderomsvegg',
              doneBadge: '+1 Toppsvill ✓',
            },
            ...[-4.2, -3.6, -3.35, -2.45].map((x, si) => ({
              standPos: [x, 0.0, -0.72] as [number, number, number],
              workPos: [x, 1.15, -1.2] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer 48×98 innervegg-stender sør #${si + 1}/4`,
              doneBadge: '+1 Stender ✓',
            })),
            {
              standPos: [-2.9, 0.78, -0.72],
              workPos: [-2.9, 2.13, -1.2],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 48×98 døroverdekning baderomsdør',
              doneBadge: '+1 Overdekning ✓',
            },
            {
              standPos: [-2.9, 0.78, -0.72],
              workPos: [-2.9, 2.31, -1.2],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Spikrer overstump over baderomsdør',
              doneBadge: '+1 Dørutveksling ✓',
            },
          ]),
        ];
      }

      // Oskar (3): NW L-corner (4) -> West 1st top plate (2) -> West full studs -> Entrance Door (8) + Bath Window (10) -> West 2nd top plate (2) -> West wind brace + 3 bath spikerslag (4)
      return [
        ...buildSeries(
          0.0,
          0.14,
          buildLCorner1stFloorStops(-4.7, -3.8, -4.576, -3.65, 1, 1, 'NV')
        ),
        ...buildSeries(0.14, 0.22, [
          {
            standPos: [-4.26, 0.92, -2.15],
            workPos: [-4.7, 2.48, -2.15],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 1. toppsvill 48×198 vest nord (3,10 m)',
            doneBadge: '+1 Toppsvill ✓',
          },
          {
            standPos: [-4.26, 0.92, 1.55],
            workPos: [-4.7, 2.48, 1.55],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 1. toppsvill 48×198 vest sør (4,30 m)',
            doneBadge: '+1 Toppsvill ✓',
          },
        ]),
        ...buildSeries(
          0.22,
          0.52,
          WEST_FULL_STUDS.map((z, i) => ({
            standPos: [-4.26, 0.0, z],
            workPos: [-4.7, 1.15, z],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: `Spikrer fullstender vest #${i + 1}/${WEST_FULL_STUDS.length} (cc 600)`,
            doneBadge: '+1 Stender ✓',
          }))
        ),
        ...buildSeries(0.52, 0.74, [
          // Front Entrance Door (8 pieces)
          {
            standPos: [-1.72, 0.0, 3.32],
            workPos: [-1.724, 1.15, 3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Spikrer venstre bærestender (ytterdør)',
            doneBadge: '+1 Bærestender ✓',
          },
          {
            standPos: [-0.68, 0.0, 3.32],
            workPos: [-0.676, 1.15, 3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Spikrer høyre bærestender (ytterdør)',
            doneBadge: '+1 Bærestender ✓',
          },
          {
            standPos: [-1.66, 0.0, 3.32],
            workPos: [-1.676, 1.06, 3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester venstre opplagsstender (ytterdør)',
            doneBadge: '+1 Opplagsstender ✓',
          },
          {
            standPos: [-0.74, 0.0, 3.32],
            workPos: [-0.724, 1.06, 3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester høyre opplagsstender (ytterdør)',
            doneBadge: '+1 Opplagsstender ✓',
          },
          {
            standPos: [-1.2, 0.78, 3.32],
            workPos: [-1.2, 2.18, 3.875],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Legger ytre 48×198 døroverdekning',
            doneBadge: '+1 Overdekning ✓',
          },
          {
            standPos: [-1.2, 0.78, 3.32],
            workPos: [-1.2, 2.18, 3.8],
            action: 'trowel',
            pose: 'reach',
            carry: 'insulation',
            label: 'Fyller 102 mm mineralull i døroverdekning',
            doneBadge: '+1 Kuldebrofri ✓',
          },
          {
            standPos: [-1.2, 0.78, 3.32],
            workPos: [-1.2, 2.18, 3.725],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer indre 48×198 døroverdekning',
            doneBadge: '+1 Overdekning ✓',
          },
          {
            standPos: [-1.1, 0.78, 3.32],
            workPos: [-1.1, 2.34, 3.8],
            action: 'hammer',
            pose: 'reach',
            carry: 'timber',
            label: 'Spikrer overstump over ytterdør (X = -1,1)',
            doneBadge: '+1 Overstump ✓',
          },
          // Back Bathroom Window (10 pieces)
          {
            standPos: [-3.52, 0.0, -3.32],
            workPos: [-3.524, 1.15, -3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Spikrer venstre bærestender (badvindu)',
            doneBadge: '+1 Bærestender ✓',
          },
          {
            standPos: [-2.68, 0.0, -3.32],
            workPos: [-2.676, 1.15, -3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Spikrer høyre bærestender (badvindu)',
            doneBadge: '+1 Bærestender ✓',
          },
          {
            standPos: [-3.46, 0.0, -3.32],
            workPos: [-3.476, 1.06, -3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester venstre opplagsstender (badvindu)',
            doneBadge: '+1 Opplagsstender ✓',
          },
          {
            standPos: [-2.74, 0.0, -3.32],
            workPos: [-2.724, 1.06, -3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester høyre opplagsstender (badvindu)',
            doneBadge: '+1 Opplagsstender ✓',
          },
          {
            standPos: [-3.1, 0.78, -3.32],
            workPos: [-3.1, 2.18, -3.875],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Legger ytre 48×198 overdekning (badvindu)',
            doneBadge: '+1 Overdekning ✓',
          },
          {
            standPos: [-3.1, 0.78, -3.32],
            workPos: [-3.1, 2.18, -3.8],
            action: 'trowel',
            pose: 'reach',
            carry: 'insulation',
            label: 'Fyller 102 mm mineralull i overdekning (badvindu)',
            doneBadge: '+1 Kuldebrofri ✓',
          },
          {
            standPos: [-3.1, 0.78, -3.32],
            workPos: [-3.1, 2.18, -3.725],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer indre 48×198 overdekning (badvindu)',
            doneBadge: '+1 Overdekning ✓',
          },
          {
            standPos: [-3.1, 0.0, -3.32],
            workPos: [-3.1, 1.28, -3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'beam',
            label: 'Spikrer losholt 48×198 (badvindu)',
            doneBadge: '+1 Losholt ✓',
          },
          {
            standPos: [-2.9, 0.0, -3.32],
            workPos: [-2.9, 0.66, -3.8],
            action: 'hammer',
            pose: 'kneel',
            carry: 'timber',
            label: 'Spikrer brystningsstender (badvindu)',
            doneBadge: '+1 Brystning ✓',
          },
          {
            standPos: [-2.9, 0.78, -3.32],
            workPos: [-2.9, 2.34, -3.8],
            action: 'hammer',
            pose: 'reach',
            carry: 'timber',
            label: 'Spikrer overstump (badvindu)',
            doneBadge: '+1 Overstump ✓',
          },
        ]),
        ...buildSeries(0.74, 0.82, [
          {
            standPos: [-4.26, 0.92, -1.65],
            workPos: [-4.7, 2.52, -1.65],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 2. toppsvill vest nord (4,50 m) + hjørnebeslag',
            doneBadge: '+1 2. toppsvill ✓',
          },
          {
            standPos: [-4.26, 0.92, 2.25],
            workPos: [-4.7, 2.52, 2.25],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 2. toppsvill vest sør (3,30 m — 1,2 m omlegg)',
            doneBadge: '+1 2. toppsvill ✓',
          },
        ]),
        ...buildSeries(0.82, 1.0, [
          {
            standPos: [-4.12, 0.0, 1.6],
            workPos: [-4.58, 1.25, 1.6],
            action: 'hammer',
            pose: 'stand',
            carry: 'batten',
            label: 'Spikrer midlertidig skråband vestvegg (23×98)',
            doneBadge: '+1 Skråband ✓',
          },
          {
            standPos: [-4.15, 0.0, -2.18],
            workPos: [-4.63, 1.38, -2.18],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester 36×148 spikerslag for håndkle/tilbehør bad',
            doneBadge: '+1 Spikerslag ✓',
          },
          {
            standPos: [-3.75, 0.0, -3.25],
            workPos: [-3.75, 1.12, -3.73],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester 36×148 spikerslag for dusjbatteri (BVN 41.201)',
            doneBadge: '+1 Spikerslag ✓',
          },
          {
            standPos: [-2.55, 0.0, -3.25],
            workPos: [-2.5, 0.86, -3.73],
            action: 'hammer',
            pose: 'kneel',
            carry: 'timber',
            label: 'Fester 36×148 spikerslag for vegghengt servant',
            doneBadge: '+3 Spikerslag ✓',
          },
        ]),
      ];
    }

    // =========================================================================
    // STEG 6: 4-Tømrers Bjelkelag, 28 Kubbinger, 26 Gulvspon & 16-dels HMS Rekkverk
    // =========================================================================
    case 6: {
      if (workerIdx === 0) {
        // Lars (0): Center column -> HEB 200 -> SE web ledger -> 3 M12 bolts -> 7 SE joists -> 13 SE rim/trimmers/kubbinger -> hangers -> 6 SE gulvspon -> 4 South HMS guardrail
        const seJoistXs = [1.3, 1.9, 2.5, 3.1, 3.7, 4.3, 4.7];
        const seKubXs = [-0.8, -0.2, 0.4, 1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.5];
        return [
          ...buildSeries(0.0, 0.0333, [
            {
              standPos: [-0.2, 0.0, 0.48],
              workPos: [-0.2, 0.05, 0.0],
              action: 'measure',
              pose: 'kneel',
              carry: 'none',
              label: 'Kontrollerer vot & ankerbolter for midtsøyle',
            },
          ]),
          ...buildSeries(0.0333, 0.1, [
            {
              standPos: [-0.2, 0.0, 0.48],
              workPos: [-0.2, 0.05, 0.0],
              action: 'drill',
              pose: 'kneel',
              carry: 'bolt',
              label: 'Bolter midtre HUP 100×100 stålsøyle m/4×M16',
              doneBadge: '+1 Stålsøyle ✓',
            },
          ]),
          ...buildSeries(0.1, 0.13, [
            {
              standPos: [1.5, 0.96, 0.48],
              workPos: [1.5, 2.655, 0.0],
              action: 'drill',
              pose: 'reach',
              carry: 'none',
              label: 'Bolter HEB 200 hovedbærebjelke til topplater',
              doneBadge: '+1 HEB 200 ✓',
            },
          ]),
          ...buildSeries(0.13, 0.18, [
            {
              standPos: [2.34, 0.96, 0.48],
              workPos: [2.34, 2.655, 0.06],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Tilpasser 4,68 m treinnlegg i HEB 200 (sør-øst)',
              doneBadge: '+1 Treinnlegg ✓',
            },
          ]),
          ...buildSeries(
            0.18,
            0.22,
            [0.45, 1.35, 2.25].map((bx, bi) => ({
              standPos: [bx, 0.96, 0.48],
              workPos: [bx, 2.655, 0.0],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: `Gjennombolter M12 stegbolt #${bi + 6}/10 i HEB 200`,
              doneBadge: '+1 M12 Stegbolt ✓',
            }))
          ),
          ...buildSeries(
            0.22,
            0.52,
            seJoistXs.map((x, i) => ({
              standPos: [Math.min(4.28, x), 0.96, 3.28],
              workPos: [x, 2.66, 3.74],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: `Legger 48×223 gulvbjelke sør-øst #${i + 1}/7`,
              doneBadge: '+1 Gulvbjelke ✓',
            }))
          ),
          ...buildSeries(0.52, 0.74, [
            {
              standPos: [-0.85, 0.96, 1.95],
              workPos: [-1.224, 2.66, 1.973],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Legger 1. vekselbjelke 48×223 øst for trappehull',
              doneBadge: '+1 Vekselbjelke ✓',
            },
            {
              standPos: [-0.85, 0.96, 1.95],
              workPos: [-1.176, 2.66, 1.973],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Laminerer 2. vekselbjelke 48×223 øst for trappehull',
              doneBadge: '+1 Dobbel veksel ✓',
            },
            {
              standPos: [2.45, 0.96, 3.32],
              workPos: [2.45, 2.66, 3.87],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 48×223 kantbjelke sør-øst (4,70 m)',
              doneBadge: '+1 Kantbjelke ✓',
            },
            ...seKubXs.map((cx, ki) => ({
              standPos: [Math.min(4.25, cx), 0.96, 1.45] as [number, number, number],
              workPos: [cx, 2.66, 1.9] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer kortling / kubbing sør #${ki + 1}/10`,
              doneBadge: '+1 Kubbing ✓',
            })),
          ]),
          ...buildSeries(0.74, 0.78, [
            {
              standPos: [1.9, 0.96, 0.48],
              workPos: [1.9, 2.66, 0.1],
              action: 'hammer',
              pose: 'reach',
              carry: 'bolt',
              label: 'Fullspikrer bjelkesko langs HEB 200 sør-øst',
              doneBadge: '+1 Bjelkesko ✓',
            },
            {
              standPos: [3.6, 0.96, 3.32],
              workPos: [4.4, 2.64, 3.88],
              action: 'hammer',
              pose: 'reach',
              carry: 'bolt',
              label: 'Fester 40×2 mm hullbånd forankring etasjeskiller',
              doneBadge: '+1 Hullbånd ✓',
            },
          ]),
          ...buildSeries(0.78, 0.94, [
            {
              standPos: [0.44, 2.8, 0.35],
              workPos: [0.442, 2.79, 0.75],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur 22 mm gulvspon SØ #1/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [1.24, 2.8, 0.35],
              workPos: [1.238, 2.79, 0.75],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Tilpasser gulvspon rundt pipe SØ #2/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [2.4, 2.8, 0.35],
              workPos: [2.4, 2.79, 0.75],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur 22 mm gulvspon SØ #3/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [3.8, 2.8, 0.35],
              workPos: [4.0, 2.79, 0.75],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Skrur 22 mm gulvspon mot østgavl #4/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [2.4, 2.8, 2.45],
              workPos: [2.4, 2.79, 2.85],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur 22 mm gulvspon front SØ #5/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [3.8, 2.8, 2.45],
              workPos: [4.0, 2.79, 2.85],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Ferdigstiller 22 mm gulvspon SØ #6/6 (cc 150)',
              doneBadge: '+1 Gulvspon ✓',
            },
          ]),
          ...buildSeries(0.94, 1.0, [
            {
              standPos: [-1.2, 2.8, 2.88],
              workPos: [-1.2, 3.32, 2.4],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester HMS rekkverksstolpe SØ ved trappehull',
              doneBadge: '+1 Stolpe ✓',
            },
            {
              standPos: [-2.4, 2.8, 2.88],
              workPos: [-2.4, 2.88, 2.4],
              action: 'hammer',
              pose: 'kneel',
              carry: 'batten',
              label: 'Spikrer 150 mm gul HMS fotlist sør',
              doneBadge: '+1 Fotlist ✓',
            },
            {
              standPos: [-2.4, 2.8, 2.88],
              workPos: [-2.4, 3.3, 2.4],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer HMS knelist sør ved trappehull',
              doneBadge: '+1 Knelist ✓',
            },
            {
              standPos: [-2.4, 2.8, 2.88],
              workPos: [-2.4, 3.8, 2.4],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer 1,0 m HMS håndlist sør (§ 17-10)',
              doneBadge: 'HMS Sør ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 1) {
        // Eirik (1): East column -> HEB 200 -> NE web ledger -> 2 M12 bolts -> 8 NE joists -> 15 NE rim/chimney trimmers+tails/kubbinger -> hangers -> 7 NE gulvspon -> 4 East HMS guardrail
        const neJoistXs = [0.1, 0.7, 1.9, 2.5, 3.1, 3.7, 4.3, 4.7];
        const neKubXs = [0.4, 1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.5];
        return [
          ...buildSeries(0.0, 0.0667, [
            {
              standPos: [4.05, 0.0, -0.48],
              workPos: [4.64, 0.05, 0.0],
              action: 'measure',
              pose: 'kneel',
              carry: 'none',
              label: 'Måler inn fotplate for østre stålsøyle',
            },
          ]),
          ...buildSeries(0.0667, 0.1, [
            {
              standPos: [4.05, 0.0, -0.48],
              workPos: [4.64, 0.05, 0.0],
              action: 'drill',
              pose: 'kneel',
              carry: 'bolt',
              label: 'Bolter østre HUP 100×100 stålsøyle til kantbjelke',
              doneBadge: '+1 Stålsøyle ✓',
            },
          ]),
          ...buildSeries(0.1, 0.13, [
            {
              standPos: [1.5, 0.96, -0.48],
              workPos: [1.5, 2.655, 0.0],
              action: 'drill',
              pose: 'reach',
              carry: 'none',
              label: 'Retter inn & låser HEB 200 på østsøyle',
            },
          ]),
          ...buildSeries(0.13, 0.18, [
            {
              standPos: [2.34, 0.96, -0.48],
              workPos: [2.34, 2.655, -0.06],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Tilpasser 4,68 m treinnlegg i HEB 200 (nord-øst)',
              doneBadge: '+1 Treinnlegg ✓',
            },
          ]),
          ...buildSeries(
            0.18,
            0.22,
            [3.15, 4.05].map((bx, bi) => ({
              standPos: [bx, 0.96, -0.48],
              workPos: [bx, 2.655, 0.0],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: `Gjennombolter M12 stegbolt #${bi + 9}/10 i HEB 200`,
              doneBadge: '+1 M12 Stegbolt ✓',
            }))
          ),
          ...buildSeries(
            0.22,
            0.52,
            neJoistXs.map((x, i) => ({
              standPos: [Math.min(4.28, x), 0.96, -3.28],
              workPos: [x, 2.66, -3.74],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: `Legger 48×223 gulvbjelke nord-øst #${i + 1}/8`,
              doneBadge: '+1 Gulvbjelke ✓',
            }))
          ),
          ...buildSeries(0.52, 0.74, [
            {
              standPos: [2.45, 0.96, -3.32],
              workPos: [2.45, 2.66, -3.87],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 48×223 kantbjelke nord-øst (4,70 m)',
              doneBadge: '+1 Kantbjelke ✓',
            },
            {
              standPos: [1.3, 0.96, -1.42],
              workPos: [1.3, 2.66, -0.964],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. pipeveksel 48×223 nord (§ 11-8)',
              doneBadge: '+1 Pipeveksel ✓',
            },
            {
              standPos: [1.3, 0.96, -1.42],
              workPos: [1.3, 2.66, -0.916],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Laminerer 2. pipeveksel 48×223 nord (≥100 mm klaring)',
              doneBadge: '+1 Dobbel veksel ✓',
            },
            {
              standPos: [1.3, 0.96, -0.68],
              workPos: [1.3, 2.66, -0.284],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. pipeveksel 48×223 sør',
              doneBadge: '+1 Pipeveksel ✓',
            },
            {
              standPos: [1.3, 0.96, -0.68],
              workPos: [1.3, 2.66, -0.236],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Laminerer 2. pipeveksel 48×223 sør',
              doneBadge: '+1 Dobbel veksel ✓',
            },
            {
              standPos: [1.3, 0.96, -2.4],
              workPos: [1.3, 2.66, -2.393],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Fester nordre stikkbjelke mot pipeutveksling',
              doneBadge: '+1 Stikkbjelke ✓',
            },
            {
              standPos: [1.3, 0.96, -0.52],
              workPos: [1.3, 2.66, -0.18],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Fester kort stikkbjelke mellom pipeveksel & HEB 200',
              doneBadge: '+1 Stikkbjelke ✓',
            },
            ...neKubXs.map((cx, ki) => ({
              standPos: [Math.min(4.25, cx), 0.96, -1.45] as [number, number, number],
              workPos: [cx, 2.66, -1.9] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer kortling / kubbing nord-øst #${ki + 1}/8`,
              doneBadge: '+1 Kubbing ✓',
            })),
          ]),
          ...buildSeries(0.74, 0.78, [
            {
              standPos: [1.3, 0.96, -1.35],
              workPos: [1.3, 2.66, -0.99],
              action: 'hammer',
              pose: 'reach',
              carry: 'bolt',
              label: 'Fullspikrer bjelkesko rundt pipeutveksling',
              doneBadge: '+1 Bjelkesko ✓',
            },
            {
              standPos: [2.5, 0.96, -0.48],
              workPos: [2.5, 2.66, -0.1],
              action: 'hammer',
              pose: 'reach',
              carry: 'bolt',
              label: 'Fullspikrer bjelkesko & spikerbånd HEB 200 NØ',
              doneBadge: '+1 HEB-sko ✓',
            },
          ]),
          ...buildSeries(0.78, 0.94, [
            {
              standPos: [0.8, 2.8, -2.55],
              workPos: [0.8, 2.79, -2.975],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur 22 mm gulvspon NØ #1/7',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [2.4, 2.8, -2.55],
              workPos: [2.4, 2.79, -2.975],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur 22 mm gulvspon NØ #2/7',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [3.8, 2.8, -2.55],
              workPos: [4.0, 2.79, -2.975],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Skrur 22 mm gulvspon NØ mot gavl #3/7',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [0.44, 2.8, -0.85],
              workPos: [0.442, 2.79, -1.225],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur gulvspon rad 2 NØ #4/7',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [1.24, 2.8, -1.95],
              workPos: [1.238, 2.79, -1.508],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Tilpasser gulvspon nord for pipe #5/7 (§ 11-8)',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [2.4, 2.8, -0.85],
              workPos: [2.4, 2.79, -1.225],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur gulvspon rad 2 NØ #6/7',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [3.8, 2.8, -0.85],
              workPos: [4.0, 2.79, -1.225],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Ferdigstiller gulvspon NØ #7/7 (cc 150)',
              doneBadge: '+1 Gulvspon ✓',
            },
          ]),
          ...buildSeries(0.94, 1.0, [
            {
              standPos: [-0.72, 2.8, 0.42],
              workPos: [-1.2, 3.32, 0.42],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester HMS rekkverksstolpe NØ ved trappehull',
              doneBadge: '+1 Stolpe ✓',
            },
            {
              standPos: [-0.72, 2.8, 1.41],
              workPos: [-1.2, 2.88, 1.41],
              action: 'hammer',
              pose: 'kneel',
              carry: 'batten',
              label: 'Spikrer 150 mm gul HMS fotlist øst',
              doneBadge: '+1 Fotlist ✓',
            },
            {
              standPos: [-0.72, 2.8, 1.41],
              workPos: [-1.2, 3.3, 1.41],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer HMS knelist øst ved trappehull',
              doneBadge: '+1 Knelist ✓',
            },
            {
              standPos: [-0.72, 2.8, 1.41],
              workPos: [-1.2, 3.8, 1.41],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer 1,0 m HMS håndlist øst (§ 17-10)',
              doneBadge: 'HMS Øst ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 2) {
        // Henrik (2): Laser level -> HEB 200 -> SW web ledger -> 3 M12 bolts -> 6 SW joists -> 16 stairwell trimmers/headers/tail joists -> hangers -> 6 SW gulvspon -> 4 West HMS guardrail
        const swJoistXs = [-4.7, -4.1, -1.1, -0.5, 0.1, 0.7];
        const stairTailXs = [-3.5, -2.9, -2.3, -1.7];
        return [
          ...buildSeries(0.0, 0.1, [
            {
              standPos: [-2.2, 0.0, 0.55],
              workPos: [-0.2, 1.25, 0.0],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Sjekker lodd & laserhøyde på stålsøyler',
            },
          ]),
          ...buildSeries(0.1, 0.13, [
            {
              standPos: [-1.8, 0.96, 0.48],
              workPos: [-1.8, 2.655, 0.0],
              action: 'drill',
              pose: 'reach',
              carry: 'none',
              label: 'Styrer & bolter HEB 200 vestre spenn',
            },
          ]),
          ...buildSeries(0.13, 0.18, [
            {
              standPos: [-2.34, 0.96, 0.48],
              workPos: [-2.34, 2.655, 0.06],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Tilpasser 4,68 m treinnlegg i HEB 200 (sør-vest)',
              doneBadge: '+1 Treinnlegg ✓',
            },
          ]),
          ...buildSeries(
            0.18,
            0.22,
            [-2.25, -1.35, -0.45].map((bx, bi) => ({
              standPos: [bx, 0.96, 0.48],
              workPos: [bx, 2.655, 0.0],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: `Gjennombolter M12 stegbolt #${bi + 3}/10 i HEB 200`,
              doneBadge: '+1 M12 Stegbolt ✓',
            }))
          ),
          ...buildSeries(
            0.22,
            0.52,
            swJoistXs.map((x, i) => ({
              standPos: [Math.max(-4.28, x), 0.96, 3.28],
              workPos: [x, 2.66, 3.74],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: `Legger 48×223 gulvbjelke sør-vest #${i + 1}/6`,
              doneBadge: '+1 Gulvbjelke ✓',
            }))
          ),
          ...buildSeries(0.52, 0.74, [
            {
              standPos: [-2.35, 0.96, 3.32],
              workPos: [-2.35, 2.66, 3.87],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 48×223 kantbjelke sør-vest (4,90 m)',
              doneBadge: '+1 Kantbjelke ✓',
            },
            {
              standPos: [-3.95, 0.96, 1.95],
              workPos: [-3.624, 2.66, 1.973],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Legger 1. vekselbjelke 48×223 vest for trappehull',
              doneBadge: '+1 Vekselbjelke ✓',
            },
            {
              standPos: [-3.95, 0.96, 1.95],
              workPos: [-3.576, 2.66, 1.973],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Laminerer 2. vekselbjelke 48×223 vest for trappehull',
              doneBadge: '+1 Dobbel veksel ✓',
            },
            {
              standPos: [-2.4, 0.96, 0.85],
              workPos: [-2.4, 2.66, 0.376],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. tverrveksel 48×223 nord i trappehull',
              doneBadge: '+1 Tverrveksel ✓',
            },
            {
              standPos: [-2.4, 0.96, 0.85],
              workPos: [-2.4, 2.66, 0.424],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Laminerer 2. tverrveksel 48×223 nord i trappehull',
              doneBadge: '+1 Dobbel veksel ✓',
            },
            {
              standPos: [-2.4, 0.96, 1.95],
              workPos: [-2.4, 2.66, 2.376],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. tverrveksel 48×223 sør i trappehull',
              doneBadge: '+1 Tverrveksel ✓',
            },
            {
              standPos: [-2.4, 0.96, 1.95],
              workPos: [-2.4, 2.66, 2.424],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Laminerer 2. tverrveksel 48×223 sør i trappehull',
              doneBadge: '+1 Dobbel veksel ✓',
            },
            ...stairTailXs.map((x, ti) => ({
              standPos: [x, 0.96, 0.68] as [number, number, number],
              workPos: [x, 2.66, 0.225] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Fester nordre stikkbjelke #${ti + 1}/4 ved trappehull`,
              doneBadge: '+1 Stikkbjelke ✓',
            })),
            ...stairTailXs.map((x, ti) => ({
              standPos: [x, 0.96, 2.75] as [number, number, number],
              workPos: [x, 2.66, 3.148] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'beam' as CarriedMaterialType,
              label: `Fester søndre stikkbjelke #${ti + 1}/4 ved trappehull`,
              doneBadge: '+1 Stikkbjelke ✓',
            })),
            {
              standPos: [-3.8, 0.96, 1.45],
              workPos: [-3.8, 2.66, 1.9],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Spikrer kortling / kubbing vest for trappehull',
              doneBadge: '+1 Kubbing ✓',
            },
          ]),
          ...buildSeries(0.74, 0.78, [
            {
              standPos: [-2.4, 0.96, 0.85],
              workPos: [-2.4, 2.66, 0.35],
              action: 'hammer',
              pose: 'reach',
              carry: 'bolt',
              label: 'Fullspikrer bjelkesko langs nordre trappeveksel',
              doneBadge: '+1 Bjelkesko ✓',
            },
            {
              standPos: [-2.4, 0.96, 1.98],
              workPos: [-2.4, 2.66, 2.45],
              action: 'hammer',
              pose: 'reach',
              carry: 'bolt',
              label: 'Fullspikrer bjelkesko langs søndre trappeveksel',
              doneBadge: '+1 Bjelkesko ✓',
            },
          ]),
          ...buildSeries(0.78, 0.94, [
            {
              standPos: [-4.12, 2.8, 0.7],
              workPos: [-4.2, 2.79, 1.1],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur gulvspon vest for trappehull #1/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [-4.12, 2.8, 2.8],
              workPos: [-4.2, 2.79, 3.2],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Skrur gulvspon SV hjørne #2/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [-2.4, 2.8, 2.92],
              workPos: [-2.4, 2.79, 3.35],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur gulvspon sør for trappehull #3/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [-0.62, 2.8, 0.7],
              workPos: [-0.6, 2.79, 1.1],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Limer & skrur gulvspon øst for trappehull #4/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [-0.62, 2.8, 2.8],
              workPos: [-0.6, 2.79, 3.2],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Skrur gulvspon front-midt #5/6',
              doneBadge: '+1 Gulvspon ✓',
            },
            {
              standPos: [0.8, 2.8, 2.45],
              workPos: [0.8, 2.79, 2.85],
              action: 'drill',
              pose: 'kneel',
              carry: 'board',
              label: 'Ferdigstiller gulvspon front-midt #6/6 (cc 150)',
              doneBadge: '+1 Gulvspon ✓',
            },
          ]),
          ...buildSeries(0.94, 1.0, [
            {
              standPos: [-4.08, 2.8, 2.4],
              workPos: [-3.6, 3.32, 2.4],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester HMS rekkverksstolpe SV ved trappehull',
              doneBadge: '+1 Stolpe ✓',
            },
            {
              standPos: [-4.08, 2.8, 1.41],
              workPos: [-3.6, 2.88, 1.41],
              action: 'hammer',
              pose: 'kneel',
              carry: 'batten',
              label: 'Spikrer 150 mm gul HMS fotlist vest',
              doneBadge: '+1 Fotlist ✓',
            },
            {
              standPos: [-4.08, 2.8, 1.41],
              workPos: [-3.6, 3.3, 1.41],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer HMS knelist vest ved trappehull',
              doneBadge: '+1 Knelist ✓',
            },
            {
              standPos: [-4.08, 2.8, 1.41],
              workPos: [-3.6, 3.8, 1.41],
              action: 'hammer',
              pose: 'stand',
              carry: 'batten',
              label: 'Spikrer 1,0 m HMS håndlist vest (§ 17-10)',
              doneBadge: 'HMS Vest ✓',
            },
          ]),
        ];
      }

      // Oskar (3): West column -> HEB 200 -> NW web ledger -> 2 M12 bolts -> 8 NW joists -> 14 NW rim/trimmers/kubbinger -> hangers -> 7 NW gulvspon -> 4 North HMS guardrail
      const nwJoistXs = [-4.7, -4.1, -3.5, -2.9, -2.3, -1.7, -1.1, -0.5];
      const nwKubXs = [-4.4, -3.8, -3.2, -2.6, -2.0, -1.4, -0.8, -0.2];
      return [
        ...buildSeries(0.0, 0.0333, [
          {
            standPos: [-4.05, 0.0, -0.48],
            workPos: [-4.5, 0.05, 0.0],
            action: 'drill',
            pose: 'kneel',
            carry: 'bolt',
            label: 'Bolter vestre HUP 100×100 stålsøyle m/4×M16',
            doneBadge: '+1 Stålsøyle ✓',
          },
        ]),
        ...buildSeries(0.0333, 0.1, [
          {
            standPos: [-4.05, 0.0, -0.48],
            workPos: [-4.5, 1.25, 0.0],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Kontrollerer lodd på vestre stålsøyle',
          },
        ]),
        ...buildSeries(0.1, 0.13, [
          {
            standPos: [-1.8, 0.96, -0.48],
            workPos: [-1.8, 2.655, 0.0],
            action: 'drill',
            pose: 'reach',
            carry: 'none',
            label: 'Låser HEB 200 mot topplate vestsøyle',
          },
        ]),
        ...buildSeries(0.13, 0.18, [
          {
            standPos: [-2.34, 0.96, -0.48],
            workPos: [-2.34, 2.655, -0.06],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Tilpasser 4,68 m treinnlegg i HEB 200 (nord-vest)',
            doneBadge: '+1 Treinnlegg ✓',
          },
        ]),
        ...buildSeries(
          0.18,
          0.22,
          [-4.05, -3.15].map((bx, bi) => ({
            standPos: [bx, 0.96, -0.48],
            workPos: [bx, 2.655, 0.0],
            action: 'drill',
            pose: 'reach',
            carry: 'bolt',
            label: `Gjennombolter M12 stegbolt #${bi + 1}/10 i HEB 200`,
            doneBadge: '+1 M12 Stegbolt ✓',
          }))
        ),
        ...buildSeries(
          0.22,
          0.52,
          nwJoistXs.map((x, i) => ({
            standPos: [Math.max(-4.28, x), 0.96, -0.54],
            workPos: [x, 2.66, -0.14],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: `Legger 48×223 gulvbjelke nord-vest #${i + 1}/8`,
            doneBadge: '+1 Gulvbjelke ✓',
          }))
        ),
        ...buildSeries(0.52, 0.74, [
          {
            standPos: [-2.35, 0.96, -0.54],
            workPos: [-2.35, 2.66, -3.87],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 48×223 kantbjelke nord-vest (4,90 m)',
            doneBadge: '+1 Kantbjelke ✓',
          },
          {
            standPos: [-3.6, 0.96, -0.54],
            workPos: [-3.624, 2.66, -0.15],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Legger 1. nordre forsterkningsbjelke 48×223 (X=-3,6)',
            doneBadge: '+1 Bjelke ✓',
          },
          {
            standPos: [-3.6, 0.96, -0.54],
            workPos: [-3.576, 2.66, -0.15],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Laminerer 2. nordre forsterkningsbjelke (X=-3,6)',
            doneBadge: '+1 Dobbel bjelke ✓',
          },
          {
            standPos: [-1.2, 0.96, -0.54],
            workPos: [-1.224, 2.66, -0.15],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Legger 1. nordre forsterkningsbjelke 48×223 (X=-1,2)',
            doneBadge: '+1 Bjelke ✓',
          },
          {
            standPos: [-1.2, 0.96, -0.54],
            workPos: [-1.176, 2.66, -0.15],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Laminerer 2. nordre forsterkningsbjelke (X=-1,2)',
            doneBadge: '+1 Dobbel bjelke ✓',
          },
          ...nwKubXs.map((cx, ki) => ({
            standPos: (cx < -2.3
              ? [Math.max(-4.22, cx), 0.96, -2.25]
              : [Math.max(-1.52, cx), 0.96, -1.9]) as [number, number, number],
            workPos: [cx, 2.66, -1.9] as [number, number, number],
            action: 'hammer' as WorkerAction,
            pose: 'reach' as DynamicWorkerPose,
            carry: 'timber' as CarriedMaterialType,
            label: `Spikrer kortling / kubbing nord-vest #${ki + 1}/8`,
            doneBadge: '+1 Kubbing ✓',
          })),
          {
            standPos: [-4.22, 0.96, 1.45],
            workPos: [-4.4, 2.66, 1.9],
            action: 'hammer',
            pose: 'reach',
            carry: 'timber',
            label: 'Spikrer kortling ytterfag vest (sør)',
            doneBadge: '+1 Kubbing ✓',
          },
        ]),
        ...buildSeries(0.74, 0.78, [
          {
            standPos: [-2.9, 0.96, -0.54],
            workPos: [-2.9, 2.66, -0.1],
            action: 'hammer',
            pose: 'reach',
            carry: 'bolt',
            label: 'Fullspikrer bjelkesko langs HEB 200 nord-vest',
            doneBadge: '+1 HEB-sko ✓',
          },
          {
            standPos: [-4.22, 0.96, 0.0],
            workPos: [-4.79, 2.64, 0.0],
            action: 'hammer',
            pose: 'reach',
            carry: 'bolt',
            label: 'Fester 40×2 mm hullbånd forankring vestgavl',
            doneBadge: '+1 Hullbånd ✓',
          },
        ]),
        ...buildSeries(0.78, 0.94, [
          {
            standPos: [-3.8, 2.8, -2.55],
            workPos: [-4.0, 2.79, -2.975],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Limer & skrur 22 mm gulvspon NV #1/7',
            doneBadge: '+1 Gulvspon ✓',
          },
          {
            standPos: [-2.4, 2.8, -2.55],
            workPos: [-2.4, 2.79, -2.975],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Limer & skrur 22 mm gulvspon NV #2/7',
            doneBadge: '+1 Gulvspon ✓',
          },
          {
            standPos: [-0.8, 2.8, -2.55],
            workPos: [-0.8, 2.79, -2.975],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Limer & skrur 22 mm gulvspon NV #3/7',
            doneBadge: '+1 Gulvspon ✓',
          },
          {
            standPos: [-3.8, 2.8, -0.85],
            workPos: [-4.0, 2.79, -1.225],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Skrur 22 mm gulvspon rad 2 NV #4/7',
            doneBadge: '+1 Gulvspon ✓',
          },
          {
            standPos: [-2.4, 2.8, -0.85],
            workPos: [-2.4, 2.79, -1.225],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Skrur 22 mm gulvspon rad 2 NV #5/7',
            doneBadge: '+1 Gulvspon ✓',
          },
          {
            standPos: [-0.8, 2.8, -0.85],
            workPos: [-0.8, 2.79, -1.225],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Skrur 22 mm gulvspon rad 2 midt #6/7',
            doneBadge: '+1 Gulvspon ✓',
          },
          {
            standPos: [-2.4, 2.8, -0.15],
            workPos: [-2.4, 2.79, 0.15],
            action: 'drill',
            pose: 'kneel',
            carry: 'board',
            label: 'Tilpasser gulvspon nord for trappehull #7/7',
            doneBadge: '+1 Gulvspon ✓',
          },
        ]),
        ...buildSeries(0.94, 1.0, [
          {
            standPos: [-3.6, 2.8, -0.05],
            workPos: [-3.6, 3.32, 0.42],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester HMS rekkverksstolpe NV ved trappehull',
            doneBadge: '+1 Stolpe ✓',
          },
          {
            standPos: [-2.4, 2.8, -0.05],
            workPos: [-2.4, 2.88, 0.42],
            action: 'hammer',
            pose: 'kneel',
            carry: 'batten',
            label: 'Spikrer 150 mm gul HMS fotlist nord',
            doneBadge: '+1 Fotlist ✓',
          },
          {
            standPos: [-2.4, 2.8, -0.05],
            workPos: [-2.4, 3.3, 0.42],
            action: 'hammer',
            pose: 'stand',
            carry: 'batten',
            label: 'Spikrer HMS knelist nord ved trappehull',
            doneBadge: '+1 Knelist ✓',
          },
          {
            standPos: [-2.4, 2.8, -0.05],
            workPos: [-2.4, 3.8, 0.42],
            action: 'hammer',
            pose: 'stand',
            carry: 'batten',
            label: 'Spikrer 1,0 m HMS håndlist nord (§ 17-10)',
            doneBadge: 'HMS Nord ✓',
          },
        ]),
      ];
    }

    // =========================================================================
    // STEG 7: 4-Tømrers Knevegger & 34° Gavler i 2. Etasje (100% Håndlagt!)
    // =========================================================================
    case 7: {
      const insetTop = 0.055;
      const insetEave = 0.2;
      const gableRun = HALF_SPAN - insetTop - insetEave;
      const midZAbs = insetTop + gableRun / 2;
      const midY = RIDGE_Y - midZAbs * Math.tan(PITCH_RAD) - 0.065;
      const southGableZs = [1.2, 1.8, 2.4, 3.0, 3.6];
      const northGableZs = [-3.6, -3.0, -2.4, -1.8, -1.2];
      const fwKneeXs = [-4.1, -3.5, -2.9, -2.3, -1.7, -1.1, -0.5];
      const feKneeXs = [0.1, 0.7, 1.3, 1.9, 2.5, 3.1, 3.7, 4.3];

      if (workerIdx === 0) {
        // Lars (0): 2 Front bottom plates -> SW knee L-corner (4) -> Front-E 1st top plate -> 8 Front-E knee studs -> Front-E 2nd top plate -> East Gable South half
        return [
          ...buildSeries(0.0, 0.14, [
            {
              standPos: [-2.4, 2.8, 3.26],
              workPos: [-2.4, 2.83, 3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer bunnsvill 2. etg front vest (4,80 m)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [2.4, 2.8, 3.26],
              workPos: [2.4, 2.83, 3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer bunnsvill 2. etg front øst (4,80 m)',
              doneBadge: '+1 Bunnsvill ✓',
            },
          ]),
          ...buildSeries(
            0.14,
            0.24,
            buildKneeCornerStops(-4.7, 3.8, -4.576, 3.65, 1, -1, 'SV')
          ),
          ...buildSeries(0.24, 0.3, [
            {
              standPos: [2.15, 2.8, 3.32],
              workPos: [2.15, 4.16, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill knevegg front øst (5,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
          ]),
          ...buildSeries(
            0.3,
            0.52,
            feKneeXs.map((x, i) => ({
              standPos: [x, 2.8, 3.36],
              workPos: [x, 3.5, 3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer knevegg-stender front øst #${i + 1}/8`,
              doneBadge: '+1 Knevegg ✓',
            }))
          ),
          ...buildSeries(0.52, 0.58, [
            {
              standPos: [2.45, 2.8, 3.32],
              workPos: [2.45, 4.21, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill knevegg front øst (4,70 m)',
              doneBadge: '+1 2. toppsvill ✓',
            },
          ]),
          ...buildSeries(0.58, 0.66, [
            {
              standPos: [4.22, 2.8, 0.62],
              workPos: [4.7, 3.85, 0.624],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Reiser søndre gavl-bærestender østgavl',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [4.22, 3.76, 1.85],
              workPos: [4.7, midY, midZAbs],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 34° skrå gavlrem øst sør (4,40 m på bukk)',
              doneBadge: '+1 Gavlrem ✓',
            },
          ]),
          ...buildSeries(
            0.66,
            0.86,
            southGableZs.map((z, i) => ({
              standPos: [4.22, 2.8, z],
              workPos: [4.7, 3.85, z],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer skråkappet gavlstender øst sør #${i + 1}/5`,
              doneBadge: '+1 Gavlstender ✓',
            }))
          ),
          ...buildSeries(0.86, 0.95, [
            {
              standPos: [4.22, 2.8, 0.55],
              workPos: [4.7, 3.75, 0.576],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester søndre opplagsstender rømningsvindu øst',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [4.22, 3.76, 0.35],
              workPos: [4.7, 4.72, 0],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer overdekning rømningsvindu øst (§ 11-13)',
              doneBadge: '+1 Overdekning ✓',
            },
          ]),
          ...buildSeries(0.95, 1.0, [
            {
              standPos: [4.22, 3.76, 0.35],
              workPos: [4.7, 5.55, 0],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Spikrer mønestump over rømningsvindu øst (på bukk)',
              doneBadge: 'Østgavl OK ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 1) {
        // Eirik (1): 2 East bottom plates -> SE knee L-corner (4) -> Back-W 1st top plate -> 7 Back-W knee studs -> Back-W 2nd top plate -> East Gable North half
        return [
          ...buildSeries(0.0, 0.14, [
            {
              standPos: [4.22, 2.8, 1.85],
              workPos: [4.7, 2.83, 1.85],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer bunnsvill 2. etg øst sør (3,70 m)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [4.22, 2.8, -1.85],
              workPos: [4.7, 2.83, -1.85],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer bunnsvill 2. etg øst nord (3,70 m)',
              doneBadge: '+1 Bunnsvill ✓',
            },
          ]),
          ...buildSeries(
            0.14,
            0.24,
            buildKneeCornerStops(4.7, 3.8, 4.576, 3.65, -1, -1, 'SØ')
          ),
          ...buildSeries(0.24, 0.3, [
            {
              standPos: [-2.65, 2.8, -3.32],
              workPos: [-2.65, 4.16, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill knevegg bak vest (4,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
          ]),
          ...buildSeries(
            0.3,
            0.52,
            fwKneeXs.map((x, i) => ({
              standPos: [x, 2.8, -3.36],
              workPos: [x, 3.5, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer knevegg-stender bak vest #${i + 1}/7`,
              doneBadge: '+1 Knevegg ✓',
            }))
          ),
          ...buildSeries(0.52, 0.58, [
            {
              standPos: [-2.35, 2.8, -3.32],
              workPos: [-2.35, 4.21, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill knevegg bak vest (4,90 m)',
              doneBadge: '+1 2. toppsvill ✓',
            },
          ]),
          ...buildSeries(0.58, 0.66, [
            {
              standPos: [4.22, 2.8, -0.62],
              workPos: [4.7, 3.85, -0.624],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Reiser nordre gavl-bærestender østgavl',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [4.22, 3.76, -1.85],
              workPos: [4.7, midY, -midZAbs],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 34° skrå gavlrem øst nord (4,40 m på bukk)',
              doneBadge: '+1 Gavlrem ✓',
            },
          ]),
          ...buildSeries(
            0.66,
            0.86,
            northGableZs.map((z, i) => ({
              standPos: [4.22, 2.8, z],
              workPos: [4.7, 3.85, z],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer skråkappet gavlstender øst nord #${i + 1}/5`,
              doneBadge: '+1 Gavlstender ✓',
            }))
          ),
          ...buildSeries(0.86, 0.95, [
            {
              standPos: [4.22, 2.8, -0.55],
              workPos: [4.7, 3.75, -0.576],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester nordre opplagsstender rømningsvindu øst',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [4.22, 2.8, -0.35],
              workPos: [4.7, 3.48, 0],
              action: 'hammer',
              pose: 'stand',
              carry: 'beam',
              label: 'Spikrer losholt rømningsvindu øst',
              doneBadge: '+1 Losholt ✓',
            },
          ]),
          ...buildSeries(0.95, 1.0, [
            {
              standPos: [4.22, 2.8, -0.35],
              workPos: [4.7, 3.15, 0],
              action: 'hammer',
              pose: 'kneel',
              carry: 'timber',
              label: 'Spikrer brystningsstender under rømningsvindu øst',
              doneBadge: '+1 Brystning ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 2) {
        // Henrik (2): 2 Back bottom plates -> NE knee L-corner (4) -> Back-E 1st top plate -> 8 Back-E knee studs -> Back-E 2nd top plate -> West Gable North half
        return [
          ...buildSeries(0.0, 0.14, [
            {
              standPos: [2.4, 2.8, -3.26],
              workPos: [2.4, 2.83, -3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer bunnsvill 2. etg bak øst (4,80 m)',
              doneBadge: '+1 Bunnsvill ✓',
            },
            {
              standPos: [-2.4, 2.8, -3.26],
              workPos: [-2.4, 2.83, -3.8],
              action: 'hammer',
              pose: 'kneel',
              carry: 'beam',
              label: 'Spikrer bunnsvill 2. etg bak vest (4,80 m)',
              doneBadge: '+1 Bunnsvill ✓',
            },
          ]),
          ...buildSeries(
            0.14,
            0.24,
            buildKneeCornerStops(4.7, -3.8, 4.576, -3.65, -1, 1, 'NØ')
          ),
          ...buildSeries(0.24, 0.3, [
            {
              standPos: [2.15, 2.8, -3.32],
              workPos: [2.15, 4.16, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 1. toppsvill knevegg bak øst (5,30 m)',
              doneBadge: '+1 Toppsvill ✓',
            },
          ]),
          ...buildSeries(
            0.3,
            0.52,
            feKneeXs.map((x, i) => ({
              standPos: [x, 2.8, -3.36],
              workPos: [x, 3.5, -3.8],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer knevegg-stender bak øst #${i + 1}/8`,
              doneBadge: '+1 Knevegg ✓',
            }))
          ),
          ...buildSeries(0.52, 0.58, [
            {
              standPos: [2.45, 2.8, -3.32],
              workPos: [2.45, 4.21, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 2. toppsvill knevegg bak øst (4,70 m)',
              doneBadge: '+1 2. toppsvill ✓',
            },
          ]),
          ...buildSeries(0.58, 0.66, [
            {
              standPos: [-4.22, 2.8, -0.62],
              workPos: [-4.7, 3.85, -0.624],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Reiser nordre gavl-bærestender vestgavl',
              doneBadge: '+1 Bærestender ✓',
            },
            {
              standPos: [-4.22, 3.76, -1.85],
              workPos: [-4.7, midY, -midZAbs],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer 34° skrå gavlrem vest nord (4,40 m på bukk)',
              doneBadge: '+1 Gavlrem ✓',
            },
          ]),
          ...buildSeries(
            0.66,
            0.86,
            northGableZs.map((z, i) => ({
              standPos: [-4.22, 2.8, z],
              workPos: [-4.7, 3.85, z],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: `Spikrer skråkappet gavlstender vest nord #${i + 1}/5`,
              doneBadge: '+1 Gavlstender ✓',
            }))
          ),
          ...buildSeries(0.86, 0.95, [
            {
              standPos: [-4.22, 2.8, -0.55],
              workPos: [-4.7, 3.75, -0.576],
              action: 'hammer',
              pose: 'stand',
              carry: 'timber',
              label: 'Fester nordre opplagsstender rømningsvindu vest',
              doneBadge: '+1 Opplagsstender ✓',
            },
            {
              standPos: [-4.22, 2.8, -0.35],
              workPos: [-4.7, 3.48, 0],
              action: 'hammer',
              pose: 'stand',
              carry: 'beam',
              label: 'Spikrer losholt rømningsvindu vest',
              doneBadge: '+1 Losholt ✓',
            },
          ]),
          ...buildSeries(0.95, 1.0, [
            {
              standPos: [-4.22, 2.8, -0.35],
              workPos: [-4.7, 3.15, 0],
              action: 'hammer',
              pose: 'kneel',
              carry: 'timber',
              label: 'Spikrer brystningsstender under rømningsvindu vest',
              doneBadge: '+1 Brystning ✓',
            },
          ]),
        ];
      }

      // Oskar (3): 2 West bottom plates -> NW knee L-corner (4) -> Front-W 1st top plate -> 7 Front-W knee studs -> Front-W 2nd top plate -> West Gable South half
      return [
        ...buildSeries(0.0, 0.14, [
          {
            standPos: [-4.22, 2.8, -1.85],
            workPos: [-4.7, 2.83, -1.85],
            action: 'hammer',
            pose: 'kneel',
            carry: 'beam',
            label: 'Spikrer bunnsvill 2. etg vest nord (3,70 m)',
            doneBadge: '+1 Bunnsvill ✓',
          },
          {
            standPos: [-4.22, 2.8, 1.85],
            workPos: [-4.7, 2.83, 1.85],
            action: 'hammer',
            pose: 'kneel',
            carry: 'beam',
            label: 'Spikrer bunnsvill 2. etg vest sør (3,70 m)',
            doneBadge: '+1 Bunnsvill ✓',
          },
        ]),
        ...buildSeries(
          0.14,
          0.24,
          buildKneeCornerStops(-4.7, -3.8, -4.576, -3.65, 1, 1, 'NV')
        ),
        ...buildSeries(0.24, 0.3, [
          {
            standPos: [-2.65, 2.8, 3.32],
            workPos: [-2.65, 4.16, 3.8],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 1. toppsvill knevegg front vest (4,30 m)',
            doneBadge: '+1 Toppsvill ✓',
          },
        ]),
        ...buildSeries(
          0.3,
          0.52,
          fwKneeXs.map((x, i) => ({
            standPos: [x, 2.8, 3.36],
            workPos: [x, 3.5, 3.8],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: `Spikrer knevegg-stender front vest #${i + 1}/7`,
            doneBadge: '+1 Knevegg ✓',
          }))
        ),
        ...buildSeries(0.52, 0.58, [
          {
            standPos: [-2.35, 2.8, 3.32],
            workPos: [-2.35, 4.21, 3.8],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 2. toppsvill knevegg front vest (4,90 m)',
            doneBadge: '+1 2. toppsvill ✓',
          },
        ]),
        ...buildSeries(0.58, 0.66, [
          {
            standPos: [-4.22, 2.8, 0.62],
            workPos: [-4.7, 3.85, 0.624],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Reiser søndre gavl-bærestender vestgavl',
            doneBadge: '+1 Bærestender ✓',
          },
          {
            standPos: [-4.22, 3.76, 1.85],
            workPos: [-4.7, midY, midZAbs],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer 34° skrå gavlrem vest sør (4,40 m på bukk)',
            doneBadge: '+1 Gavlrem ✓',
          },
        ]),
        ...buildSeries(
          0.66,
          0.86,
          southGableZs.map((z, i) => ({
            standPos: [-4.22, 2.8, z],
            workPos: [-4.7, 3.85, z],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: `Spikrer skråkappet gavlstender vest sør #${i + 1}/5`,
            doneBadge: '+1 Gavlstender ✓',
          }))
        ),
        ...buildSeries(0.86, 0.95, [
          {
            standPos: [-4.22, 2.8, 0.55],
            workPos: [-4.7, 3.75, 0.576],
            action: 'hammer',
            pose: 'stand',
            carry: 'timber',
            label: 'Fester søndre opplagsstender rømningsvindu vest',
            doneBadge: '+1 Opplagsstender ✓',
          },
          {
            standPos: [-4.22, 3.76, 0.35],
            workPos: [-4.7, 4.72, 0],
            action: 'hammer',
            pose: 'reach',
            carry: 'beam',
            label: 'Spikrer overdekning rømningsvindu vest (§ 11-13)',
            doneBadge: '+1 Overdekning ✓',
          },
        ]),
        ...buildSeries(0.95, 1.0, [
          {
            standPos: [-4.22, 3.76, 0.35],
            workPos: [-4.7, 5.55, 0],
            action: 'hammer',
            pose: 'reach',
            carry: 'timber',
            label: 'Spikrer mønestump over rømningsvindu vest (på bukk)',
            doneBadge: 'Vestgavl OK ✓',
          },
        ]),
      ];
    }

    // =========================================================================
    // STEG 8: 17 W-takstoler m/kran (0.00..0.68) -> 34 vinkelbeslag (0.68..0.80)
    //         -> Pipeutveksling, 3 hanebjelke-løpere & 20 gavlutstikk-deler (0.80..0.94)
    //         -> 4×5,10 m lengdeavstivning & 4 vindbånd (0.94..1.00)
    // =========================================================================
    case 8: {
      const westTrussXs = TRUSS_XS.slice(0, 9); // 9 trusses: -4.8..0.0 (0.00..0.36)
      const eastTrussXs = TRUSS_XS.slice(9); // 8 trusses: 0.6..4.8 (0.36..0.68)

      if (workerIdx === 0) {
        // Lars (0): Layout East (0..0.36) -> Receive 8 East trusses South (0.36..0.68) -> 8 SE angle brackets (0.68..0.80) -> 5 East-South outriggers/fly-rafter (0.80..0.94) -> SE wind board + strap (0.94..1.00)
        return [
          ...buildSeries(0.0, 0.36, [
            {
              standPos: [1.2, 2.8, 3.36],
              workPos: [1.2, 4.22, 3.8],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Merker cc 600 takstol-opplegg & pipeklaring sør-øst',
            },
            {
              standPos: [3.0, 2.8, 3.36],
              workPos: [3.0, 4.22, 3.8],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Klargjør vinkelbeslag & mottak på søndre rem',
            },
          ]),
          ...buildSeries(
            0.36,
            0.68,
            eastTrussXs.map((tx, i) => ({
              standPos: [Math.min(4.35, tx), 2.8, 3.36],
              workPos: [tx, 4.25, 3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'none',
              label: `Tar imot & spikrer W-takstol #${10 + i}/17 sør`,
              doneBadge: `+1 Takstol #${10 + i} ✓`,
            }))
          ),
          ...buildSeries(
            0.68,
            0.8,
            eastTrussXs.map((tx, i) => ({
              standPos: [Math.min(4.35, tx), 2.8, 3.36],
              workPos: [tx, 4.24, 3.8],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: `Skrur 90×90 vinkelbeslag SØ #${i + 1}/8 (ankerskruer)`,
              doneBadge: '+1 Beslag ✓',
            }))
          ),
          ...buildSeries(
            0.8,
            0.94,
            buildGableOutriggerStops(4.22, 4.74, 5.26, 1, 'øst-sør')
          ),
          ...buildSeries(0.94, 1.0, [
            {
              standPos: [2.25, 3.76, 1.2],
              workPos: [2.25, 5.9, 1.2],
              action: 'hammer',
              pose: 'reach',
              carry: 'batten',
              label: 'Spikrer 25×110 lengdeavstivning sør-øst (5,10 m)',
              doneBadge: '+1 Lengdeavstivning ✓',
            },
            {
              standPos: [2.4, 3.76, 1.8],
              workPos: [2.4, 5.5, 1.8],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: 'Strammer & skrur diagonalt stålvindbånd SØ',
              doneBadge: 'Tak SØ avstivet ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 1) {
        // Eirik (1): Layout NE (0..0.36) -> Receive 8 East trusses North (0.36..0.68) -> 8 NE angle brackets (0.68..0.80) -> 5 Chimney roof utveksling pieces (0.80..0.86) -> 5 East-North outriggers/fly-rafter (0.86..0.94) -> NE wind board + strap (0.94..1.00)
        return [
          ...buildSeries(0.0, 0.36, [
            {
              standPos: [1.2, 2.8, -3.36],
              workPos: [1.2, 4.22, -3.8],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Merker cc 600 takstol-opplegg nord-øst',
            },
            {
              standPos: [3.0, 2.8, -3.36],
              workPos: [3.0, 4.22, -3.8],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Klargjør mottak på nordre toppsvill',
            },
          ]),
          ...buildSeries(
            0.36,
            0.68,
            eastTrussXs.map((tx, i) => ({
              standPos: [Math.min(4.35, tx), 2.8, -3.36],
              workPos: [tx, 4.25, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'none',
              label: `Retter inn & fester W-takstol #${10 + i}/17 nord`,
            }))
          ),
          ...buildSeries(
            0.68,
            0.8,
            eastTrussXs.map((tx, i) => ({
              standPos: [Math.min(4.35, tx), 2.8, -3.36],
              workPos: [tx, 4.24, -3.8],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: `Skrur 90×90 vinkelbeslag NØ #${i + 1}/8`,
              doneBadge: '+1 Beslag ✓',
            }))
          ),
          ...buildSeries(0.8, 0.86, [
            {
              standPos: [1.2, 3.76, -0.95],
              workPos: [1.2, 5.47, -0.96],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer nedre hanebjelke-veksel ved pipe (§ 11-8)',
              doneBadge: '+1 Pipeveksel ✓',
            },
            {
              standPos: [1.2, 3.76, -0.65],
              workPos: [1.2, 5.47, -0.24],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer øvre hanebjelke-veksel ved pipe',
              doneBadge: '+1 Pipeveksel ✓',
            },
            {
              standPos: [1.2, 3.76, -0.95],
              workPos: [1.2, RIDGE_Y - 0.96 * Math.tan(PITCH_RAD) - 0.02, -0.96],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer nedre taksperre-veksel rundt pipe',
              doneBadge: '+1 Takveksel ✓',
            },
            {
              standPos: [1.2, 3.76, -0.65],
              workPos: [1.2, RIDGE_Y - 0.24 * Math.tan(PITCH_RAD) - 0.02, -0.24],
              action: 'hammer',
              pose: 'reach',
              carry: 'beam',
              label: 'Spikrer øvre taksperre-veksel rundt pipe',
              doneBadge: '+1 Takveksel ✓',
            },
            {
              standPos: [1.2, 3.76, -1.35],
              workPos: [1.2, 5.47, -1.52],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Fester kort hanebjelke mot pipeutveksling',
              doneBadge: 'Pipeutveksling ✓',
            },
          ]),
          ...buildSeries(
            0.86,
            0.94,
            buildGableOutriggerStops(4.22, 4.74, 5.26, -1, 'øst-nord')
          ),
          ...buildSeries(0.94, 1.0, [
            {
              standPos: [2.25, 3.76, -1.2],
              workPos: [2.25, 5.9, -1.2],
              action: 'hammer',
              pose: 'reach',
              carry: 'batten',
              label: 'Spikrer 25×110 lengdeavstivning nord-øst (5,10 m)',
              doneBadge: '+1 Lengdeavstivning ✓',
            },
            {
              standPos: [2.4, 3.76, -1.8],
              workPos: [2.4, 5.5, -1.8],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: 'Strammer & skrur diagonalt stålvindbånd NØ',
              doneBadge: 'Tak NØ avstivet ✓',
            },
          ]),
        ];
      }

      if (workerIdx === 2) {
        // Henrik (2): Receive 9 West trusses North (0..0.36) -> Plumb check NW (0.36..0.68) -> 9 NW angle brackets (0.68..0.80) -> 3 collar-beam buckling runners (0.80..0.86) -> 5 West-North outriggers/fly-rafter (0.86..0.94) -> NW wind board + strap (0.94..1.00)
        return [
          ...buildSeries(
            0.0,
            0.36,
            westTrussXs.map((tx, i) => ({
              standPos: [Math.max(-4.35, tx), 2.8, -3.36],
              workPos: [tx, 4.25, -3.8],
              action: 'hammer',
              pose: 'reach',
              carry: 'none',
              label: `Retter inn & spikrer W-takstol #${i + 1}/17 nord`,
            }))
          ),
          ...buildSeries(0.36, 0.68, [
            {
              standPos: [-3.6, 2.8, -3.36],
              workPos: [-3.6, 4.25, -3.8],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Kontrollerer lodd & cc 600 avstand på vestre takstoler',
            },
            {
              standPos: [-1.2, 2.8, -3.36],
              workPos: [-1.2, 4.25, -3.8],
              action: 'measure',
              pose: 'stand',
              carry: 'none',
              label: 'Sikrer midlertidig lekting på vestre takstoler',
            },
          ]),
          ...buildSeries(
            0.68,
            0.8,
            westTrussXs.map((tx, i) => ({
              standPos: [Math.max(-4.35, tx), 2.8, -3.36],
              workPos: [tx, 4.24, -3.8],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: `Skrur 90×90 vinkelbeslag NV #${i + 1}/9`,
              doneBadge: '+1 Beslag ✓',
            }))
          ),
          ...buildSeries(0.8, 0.86, [
            {
              standPos: [-3.3, 3.76, -0.35],
              workPos: [-3.3, 5.565, 0],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Spikrer 48×98 hanebjelkeavstivning vest (3,00 m)',
              doneBadge: '+1 Hanebjelkeløper ✓',
            },
            {
              standPos: [-0.45, 3.76, -0.35],
              workPos: [-0.45, 5.565, 0],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Spikrer 48×98 hanebjelkeavstivning midt (2,70 m)',
              doneBadge: '+1 Hanebjelkeløper ✓',
            },
            {
              standPos: [3.2, 3.76, -0.35],
              workPos: [3.2, 5.565, 0],
              action: 'hammer',
              pose: 'reach',
              carry: 'timber',
              label: 'Spikrer 48×98 hanebjelkeavstivning øst (3,20 m)',
              doneBadge: '+1 Hanebjelkeløper ✓',
            },
          ]),
          ...buildSeries(
            0.86,
            0.94,
            buildGableOutriggerStops(-4.22, -4.74, -5.26, -1, 'vest-nord')
          ),
          ...buildSeries(0.94, 1.0, [
            {
              standPos: [-2.25, 3.76, -1.2],
              workPos: [-2.25, 5.9, -1.2],
              action: 'hammer',
              pose: 'reach',
              carry: 'batten',
              label: 'Spikrer 25×110 lengdeavstivning nord-vest (5,10 m)',
              doneBadge: '+1 Lengdeavstivning ✓',
            },
            {
              standPos: [-2.4, 3.76, -1.8],
              workPos: [-2.4, 5.5, -1.8],
              action: 'drill',
              pose: 'reach',
              carry: 'bolt',
              label: 'Strammer & skrur diagonalt stålvindbånd NV',
              doneBadge: 'Tak NV avstivet ✓',
            },
          ]),
        ];
      }

      // Oskar (3): Receive 9 West trusses South (0..0.36) -> Plumb check SW (0.36..0.68) -> 9 SW angle brackets (0.68..0.80) -> 5 West-South outriggers/fly-rafter (0.80..0.94) -> SW wind board + strap (0.94..1.00)
      return [
        ...buildSeries(
          0.0,
          0.36,
          westTrussXs.map((tx, i) => ({
            standPos: [Math.max(-4.35, tx), 2.8, 3.36],
            workPos: [tx, 4.25, 3.8],
            action: 'hammer',
            pose: 'reach',
            carry: 'none',
            label: `Tar imot & spikrer W-takstol #${i + 1}/17 sør`,
            doneBadge: `+1 Takstol #${i + 1} ✓`,
          }))
        ),
        ...buildSeries(0.36, 0.68, [
          {
            standPos: [-3.6, 2.8, 3.36],
            workPos: [-3.6, 4.25, 3.8],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Sjekker takfot-linje & lodd på vestre takstoler',
          },
          {
            standPos: [-1.2, 2.8, 3.36],
            workPos: [-1.2, 4.25, 3.8],
            action: 'measure',
            pose: 'stand',
            carry: 'none',
            label: 'Klargjør 90×90 vinkelbeslag langs søndre rem',
          },
        ]),
        ...buildSeries(
          0.68,
          0.8,
          westTrussXs.map((tx, i) => ({
            standPos: [Math.max(-4.35, tx), 2.8, 3.36],
            workPos: [tx, 4.24, 3.8],
            action: 'drill',
            pose: 'reach',
            carry: 'bolt',
            label: `Skrur 90×90 vinkelbeslag SV #${i + 1}/9 (ankerskruer)`,
            doneBadge: '+1 Beslag ✓',
          }))
        ),
        ...buildSeries(
          0.8,
          0.94,
          buildGableOutriggerStops(-4.22, -4.74, -5.26, 1, 'vest-sør')
        ),
        ...buildSeries(0.94, 1.0, [
          {
            standPos: [-2.25, 3.76, 2.75],
            workPos: [-2.25, 5.9, 1.2],
            action: 'hammer',
            pose: 'reach',
            carry: 'batten',
            label: 'Spikrer 25×110 lengdeavstivning sør-vest (5,10 m)',
            doneBadge: '+1 Lengdeavstivning ✓',
          },
          {
            standPos: [-2.4, 3.76, 2.75],
            workPos: [-2.4, 5.5, 1.8],
            action: 'drill',
            pose: 'reach',
            carry: 'bolt',
            label: 'Strammer & skrur diagonalt stålvindbånd SV',
            doneBadge: 'Tak SV avstivet ✓',
          },
        ]),
      ];
    }
  }
}
