import { WorkerAction } from './workerAssignments';

export type CarriedMaterialType =
  | 'none'
  | 'timber'
  | 'beam'
  | 'bolt'
  | 'pipe'
  | 'insulation'
  | 'board'
  | 'batten'
  | 'tread'
  | 'window'
  | 'tile'
  | 'rebar'
  | 'block'
  | 'roofTile'
  | 'cladding'
  | 'gypsum'
  | 'membrane'
  | 'parquet'
  | 'screw';

export type DynamicWorkerPose = 'stand' | 'kneel' | 'reach';

export interface PieceChoreographySegment {
  /** Start of this exact piece's build window [0..1] */
  start: number;
  /** End of this exact piece's build window [0..1] */
  end: number;
  /** Exact standing spot (feet on floor/deck/scaffolding) 0.45–0.55 m from the joint */
  standPos: [number, number, number];
  /** Exact 3D world contact point on the beam/bolt/stud/truss where tool & particles strike! */
  workPos: [number, number, number];
  /** Action performed once the worker arrives and sets the piece in place */
  action: WorkerAction;
  /** Physical body pose matching the joint height */
  pose: DynamicWorkerPose;
  /** 3D construction material visibly carried in hands while walking to this piece */
  carry: CarriedMaterialType;
  /** Short Norwegian task label shown in the Sims bubble during this exact piece */
  label: string;
  /** Badge popped on completion (e.g. "+1 Stender ✓", "+1 M12 Bolt ✓") */
  doneBadge?: string;
}

/**
 * Helper: generates evenly spaced piece segments across [start..end] from an array of pieces.
 */
function buildSeries(
  start: number,
  end: number,
  items: {
    standPos: [number, number, number];
    workPos: [number, number, number];
    action: WorkerAction;
    pose: DynamicWorkerPose;
    carry: CarriedMaterialType;
    label: string;
    doneBadge?: string;
  }[]
): PieceChoreographySegment[] {
  const n = Math.max(1, items.length);
  const span = (end - start) / n;
  return items.map((it, i) => ({
    ...it,
    start: start + i * span,
    end: start + (i + 1) * span,
  }));
}

// Shared exact coordinates matching FoundationSteps, FramingSteps, EnvelopeSteps & SystemsAndInteriorSteps
const STUD_XS: number[] = [];
for (let x = -4.7; x <= 4.71; x += 0.6) STUD_XS.push(Number(x.toFixed(2)));
if (STUD_XS[STUD_XS.length - 1] < 4.69) STUD_XS.push(4.7);

const STUD_ZS: number[] = [];
for (let z = -3.6; z <= 3.61; z += 0.6) STUD_ZS.push(Number(z.toFixed(2)));

const TRUSS_XS: number[] = [];
for (let x = -4.8; x <= 4.81; x += 0.6) TRUSS_XS.push(Number(x.toFixed(2)));

// Exact 43 M12×180 anchor bolt coordinates in installation order (matching FramingSteps.tsx, incl. ±0.15 m bolt pairs across sill butt joints!)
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

function standOffsetForPerimeter(pos: [number, number, number], floorY: number): [number, number, number] {
  const [x, , z] = pos;
  // Stand 0.54 m inside the perimeter wall so kneeling front boot clears the sill plate while leaning drill lands dead-center on the M12 bolt!
  const sx = Math.abs(x) > 4.2 ? x - Math.sign(x) * 0.54 : x;
  const sz = Math.abs(z) > 3.3 ? z - Math.sign(z) * 0.54 : z;
  return [sx, floorY, sz];
}

const TRACK_CACHE = new Map<string, PieceChoreographySegment[]>();

/**
 * Returns the exact 1:1 piece-by-piece world-space choreography track for a House Mode worker!
 * `workerIdx` = 0 (Lead worker) or 1 (Helper worker).
 */
export function getHouseWorkerBuildTrack(
  step: number,
  workerIdx: number
): PieceChoreographySegment[] {
  const key = `${step}-${workerIdx}`;
  const cached = TRACK_CACHE.get(key);
  if (cached) return cached;

  let track: PieceChoreographySegment[] = [];

  switch (step) {
    // =========================================================================
    // STEG 1: Utgraving -> Fiberduk -> Drensrør Ø110 -> 200 mm pukk
    // =========================================================================
    case 1: {
      const geoStrips = [-4.12, -1.38, 1.38, 4.12];
      const buildGeotextileWalk = (sideOffset: number) =>
        geoStrips.flatMap((gx, si) => [
          {
            standPos: [gx + sideOffset, -0.655, -4.3] as [number, number, number],
            workPos: [gx + sideOffset, -0.58, -3.5] as [number, number, number],
            action: 'trowel' as WorkerAction,
            pose: 'kneel' as DynamicWorkerPose,
            carry: 'none' as CarriedMaterialType,
            label: `Starter fiberduk-rull bane #${si + 1}/4 (${si > 0 ? '30 cm omlegg' : 'vestkant'})`,
          },
          {
            standPos: [gx + sideOffset, -0.655, 0.0] as [number, number, number],
            workPos: [gx + sideOffset, -0.58, 0.8] as [number, number, number],
            action: 'trowel' as WorkerAction,
            pose: 'stand' as DynamicWorkerPose,
            carry: 'none' as CarriedMaterialType,
            label: `Ruller ut fiberduk klasse N3 bane #${si + 1}/4`,
          },
          {
            standPos: [gx + sideOffset, -0.655, 4.1] as [number, number, number],
            workPos: [gx + sideOffset, -0.58, 4.65] as [number, number, number],
            action: 'trowel' as WorkerAction,
            pose: 'kneel' as DynamicWorkerPose,
            carry: 'none' as CarriedMaterialType,
            label: `Bretter opp 22 cm sidekant bane #${si + 1}/4`,
            doneBadge: `Bane ${si + 1} ✓`,
          },
        ]);

      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.14, [
            { standPos: [4.6, -0.655, 3.5], workPos: [5.5, -0.35, 4.4], action: 'measure', pose: 'stand', carry: 'timber', label: 'Setter salingsbukker & hjørnesnor' },
            { standPos: [-4.4, -0.655, 3.5], workPos: [-5.5, -0.35, 4.4], action: 'measure', pose: 'stand', carry: 'timber', label: 'Kontrollerer diagonalmål på tomt' },
          ]),
          // Sindre guides the LEFT end of each rolling 3 m geotextile cylinder from North -> South!
          ...buildSeries(0.14, 0.54, buildGeotextileWalk(-1.15)),
          ...buildSeries(0.54, 0.76, [
            { standPos: [4.4, -0.655, 3.7], workPos: [5.15, -0.55, 4.2], action: 'measure', pose: 'kneel', carry: 'pipe', label: 'Sjekker 1:100 fall mot spylekum' },
            { standPos: [4.4, -0.655, 0.0], workPos: [5.15, -0.55, 0.0], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø110 drensrør østside' },
          ]),
          ...buildSeries(0.76, 1.0, [
            { standPos: [3.2, -0.45, 2.8], workPos: [2.5, -0.45, 2.2], action: 'trowel', pose: 'stand', carry: 'none', label: 'Avretter 200 mm pukk 16–22 mm' },
            { standPos: [0.0, -0.45, 2.8], workPos: [0.0, -0.45, 2.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Laser-sjekker kapillærbrytende lag', doneBadge: '+1 Lag OK ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(0.0, 0.14, [
            { standPos: [-2.2, -0.655, -1.6], workPos: [-2.4, -0.6, -2.5], action: 'measure', pose: 'kneel', carry: 'none', label: 'Måler dybde for vann/avløpsgrøft' },
          ]),
          // Jonas guides the RIGHT end of each rolling 3 m geotextile cylinder in lockstep with Sindre!
          ...buildSeries(0.14, 0.54, buildGeotextileWalk(1.15)),
          ...buildSeries(0.54, 0.76, [
            { standPos: [-2.1, -0.655, -1.6], workPos: [-2.2, -0.46, -2.5], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Legger Ø32 PEL vanninntak', doneBadge: '+1 Inntak ✓' },
            { standPos: [-2.7, -0.655, -1.6], workPos: [-2.6, -0.46, -2.5], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Kobler Ø110 avløp m/fall 1:60', doneBadge: '+1 Avløp ✓' },
          ]),
          ...buildSeries(0.76, 1.0, [
            { standPos: [-3.2, -0.45, -2.2], workPos: [-2.6, -0.45, -2.5], action: 'trowel', pose: 'stand', carry: 'none', label: 'Beskytter rør med finpukk' },
          ]),
        ];
      }
      break;
    }

    // =========================================================================
    // STEG 2: L-element ringmur -> 250 mm EPS -> Radonbrønn -> Radonsperre
    // =========================================================================
    case 2:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.22, [
            { standPos: [-3.6, -0.44, 3.3], workPos: [-3.6, -0.22, 3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #1 (front SV)', doneBadge: '+1 L-element ✓' },
            { standPos: [-1.2, -0.44, 3.3], workPos: [-1.2, -0.22, 3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #2 (front)', doneBadge: '+1 L-element ✓' },
            { standPos: [1.2, -0.44, 3.3], workPos: [1.2, -0.22, 3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #3 (front)', doneBadge: '+1 L-element ✓' },
            { standPos: [3.6, -0.44, 3.3], workPos: [3.6, -0.22, 3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #4 (front SØ)', doneBadge: '+1 L-element ✓' },
            { standPos: [4.25, -0.44, 2.4], workPos: [4.87, -0.22, 2.4], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #5 (øst S)', doneBadge: '+1 L-element ✓' },
            { standPos: [4.25, -0.44, 0.0], workPos: [4.87, -0.22, 0.0], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #6 (øst midt)', doneBadge: '+1 L-element ✓' },
            { standPos: [4.25, -0.44, -2.4], workPos: [4.87, -0.22, -2.4], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #7 (øst N)', doneBadge: '+1 L-element ✓' },
            { standPos: [3.6, -0.44, -3.3], workPos: [3.6, -0.22, -3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #8 (bak NØ)', doneBadge: '+1 L-element ✓' },
            { standPos: [1.2, -0.44, -3.3], workPos: [1.2, -0.22, -3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #9 (bak)', doneBadge: '+1 L-element ✓' },
            { standPos: [-1.2, -0.44, -3.3], workPos: [-1.2, -0.22, -3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #10 (bak)', doneBadge: '+1 L-element ✓' },
            { standPos: [-3.6, -0.44, -3.3], workPos: [-3.6, -0.22, -3.92], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #11 (bak NV)', doneBadge: '+1 L-element ✓' },
            { standPos: [-4.25, -0.44, -2.4], workPos: [-4.87, -0.22, -2.4], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #12 (vest N)', doneBadge: '+1 L-element ✓' },
            { standPos: [-4.25, -0.44, 0.0], workPos: [-4.87, -0.22, 0.0], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #13 (vest midt)', doneBadge: '+1 L-element ✓' },
            { standPos: [-4.25, -0.44, 2.4], workPos: [-4.87, -0.22, 2.4], action: 'hammer', pose: 'kneel', carry: 'block', label: 'Murer L-element #14 (vest S)', doneBadge: '+1 L-element ✓' },
          ]),
          // Sindre lays EPS markisolasjon (S80/S100) calmly board-by-board (100 mm bunnlag -> 200 mm forband -> XPS frostvinger)!
          ...buildSeries(0.22, 0.41, [
            { standPos: [-3.2, -0.4, -2.0], workPos: [-3.3, -0.4, -2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 100 mm EPS bunnisolasjon (rad 1 NV)', doneBadge: '+1 EPS ✓' },
            { standPos: [0.0, -0.4, -2.0], workPos: [0.0, -0.4, -2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 100 mm EPS bunnisolasjon (rad 1 N)', doneBadge: '+1 EPS ✓' },
            { standPos: [3.2, -0.4, -2.0], workPos: [3.3, -0.4, -2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 100 mm EPS bunnisolasjon (rad 1 NØ)', doneBadge: '+1 EPS ✓' },
            { standPos: [2.8, -0.4, 0.2], workPos: [2.8, -0.4, 0.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 100 mm EPS bunnisolasjon (rad 2 midt)', doneBadge: '+1 EPS ✓' },
            { standPos: [-2.8, -0.4, 0.2], workPos: [-2.8, -0.4, 0.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 100 mm EPS bunnisolasjon (rad 2 V)', doneBadge: '+1 EPS ✓' },
            { standPos: [0.0, -0.4, 2.2], workPos: [0.0, -0.4, 2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 100 mm EPS bunnisolasjon (rad 3 S)', doneBadge: '+1 EPS ✓' },
          ]),
          ...buildSeries(0.41, 0.56, [
            { standPos: [-3.0, -0.25, -2.0], workPos: [-3.0, -0.25, -2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 200 mm EPS markisolasjon i forband #1', doneBadge: '+1 EPS 200 ✓' },
            { standPos: [0.6, -0.25, -2.0], workPos: [0.6, -0.25, -2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 200 mm EPS markisolasjon i forband #2', doneBadge: '+1 EPS 200 ✓' },
            { standPos: [3.0, -0.25, 0.2], workPos: [3.0, -0.25, 0.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 200 mm EPS markisolasjon i forband #3', doneBadge: '+1 EPS 200 ✓' },
            { standPos: [-2.8, -0.25, 0.2], workPos: [-2.8, -0.25, 0.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 200 mm EPS markisolasjon i forband #4', doneBadge: '+1 EPS 200 ✓' },
            { standPos: [-2.4, -0.25, 2.2], workPos: [-2.4, -0.25, 2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 200 mm EPS markisolasjon i forband #5', doneBadge: '+1 EPS 200 ✓' },
            { standPos: [2.4, -0.25, 2.2], workPos: [2.4, -0.25, 2.3], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 200 mm EPS markisolasjon i forband #6', doneBadge: '+1 EPS 200 ✓' },
          ]),
          ...buildSeries(0.56, 0.68, [
            { standPos: [-2.4, -0.45, 4.5], workPos: [-2.4, -0.42, 4.35], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger 60/100 mm XPS frostsikringsvinger front', doneBadge: '+1 Frostvinge ✓' },
            { standPos: [5.4, -0.45, 0.0], workPos: [5.25, -0.42, 0.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Legger XPS frostsikring & hjørneforsterkning', doneBadge: '+1 Frostvinge ✓' },
          ]),
          ...buildSeries(0.68, 1.0, [
            { standPos: [2.4, -0.14, 2.2], workPos: [2.4, -0.15, 1.6], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Ruller ut 0,40 mm radonsperre mellom EPS-lag' },
            { standPos: [0.0, -0.14, 2.2], workPos: [0.0, -0.15, 1.6], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Teiper radonskjøter & legger 50 mm topp-EPS', doneBadge: '+1 Tett skjøt ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(0.0, 0.22, [
            { standPos: [-1.4, -0.45, -2.65], workPos: [-0.85, -0.35, -3.15], action: 'measure', pose: 'kneel', carry: 'none', label: 'Måler plassering for radonbrønn på pukk' },
          ]),
          ...buildSeries(0.22, 0.68, [
            { standPos: [-1.4, -0.24, -2.65], workPos: [-0.85, -0.25, -3.15], action: 'measure', pose: 'kneel', carry: 'none', label: 'Tilpasser EPS-utsparing rundt radonbrønn & rør' },
          ]),
          ...buildSeries(0.68, 0.78, [
            { standPos: [-0.35, -0.14, -2.65], workPos: [-0.85, -0.25, -3.15], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Monterer radonbrønn & Ø110 avtrekksrør', doneBadge: '+1 Radonbrønn ✓' },
          ]),
          ...buildSeries(0.78, 1.0, [
            { standPos: [-0.35, -0.13, -2.65], workPos: [-0.85, -0.12, -3.15], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Forsegler rørmansjett & sjekker radonsperre', doneBadge: '+1 Mansjett ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 3: Ø12 armering -> K131 nett -> PEX sløyfer (17 stk) -> B30 Støp
    // =========================================================================
    case 3:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.2, [
            { standPos: [2.5, -0.12, 3.1], workPos: [2.5, -0.1, 3.68], action: 'pipe', pose: 'kneel', carry: 'rebar', label: 'Binder 2×Ø12 kamstål front' },
            { standPos: [4.05, -0.12, 0.0], workPos: [4.62, -0.1, 0.0], action: 'pipe', pose: 'kneel', carry: 'rebar', label: 'Binder Ø12 kamstål øst' },
            { standPos: [-2.2, -0.12, 3.1], workPos: [-2.2, -0.1, 3.68], action: 'pipe', pose: 'kneel', carry: 'rebar', label: 'Låser L-hjørnejern i kantbjelke', doneBadge: '+1 Armering ✓' },
          ]),
          ...buildSeries(0.2, 0.4, [
            { standPos: [2.8, -0.08, 1.6], workPos: [2.8, -0.06, 0.9], action: 'hammer', pose: 'kneel', carry: 'rebar', label: 'Legger K131-matte #1 på 35 mm stoler', doneBadge: '+1 K131-matte ✓' },
            { standPos: [0.0, -0.08, 1.6], workPos: [0.0, -0.06, 0.9], action: 'hammer', pose: 'kneel', carry: 'rebar', label: 'Legger K131-matte #2 (overlapp 2 ruter)', doneBadge: '+1 K131-matte ✓' },
            { standPos: [-2.8, -0.08, 1.6], workPos: [-2.8, -0.06, 0.9], action: 'hammer', pose: 'kneel', carry: 'rebar', label: 'Legger K131-matte #3 vestre sone', doneBadge: '+1 K131-matte ✓' },
            { standPos: [1.8, -0.08, -1.4], workPos: [1.8, -0.06, -2.0], action: 'hammer', pose: 'kneel', carry: 'rebar', label: 'Binder K131-matte #4 nordre sone', doneBadge: '+1 K131-matte ✓' },
          ]),
          ...buildSeries(0.4, 0.78, [
            { standPos: [5.35, -0.44, 3.2], workPos: [4.8, -0.05, 2.2], action: 'measure', pose: 'stand', carry: 'none', label: 'Monterer 8 mm kantisolasjon & klargjør betongpumpe' },
          ]),
          // Phase 3.4 B30 Concrete Pour: Sindre stays safely OUTSIDE the wet concrete pour zone, backing along the East & Front perimeter while guiding the pump hose & screeding!
          ...buildSeries(0.78, 1.0, [
            { standPos: [5.35, -0.44, -1.6], workPos: [3.2, -0.02, -2.2], action: 'trowel', pose: 'stand', carry: 'none', label: 'Styrer betongslange (bakre felt — utenfor støp)' },
            { standPos: [5.35, -0.44, 1.8], workPos: [3.2, -0.02, 0.8], action: 'trowel', pose: 'stand', carry: 'none', label: 'Støper & vibrerer B30 betong (midtfelt)' },
            { standPos: [2.2, -0.44, 4.45], workPos: [1.8, 0.0, 3.1], action: 'trowel', pose: 'stand', carry: 'none', label: 'Avretter & stålglatter fra utsiden av ringmur' },
            { standPos: [-1.2, -0.44, 4.45], workPos: [-1.2, 0.0, 3.1], action: 'trowel', pose: 'stand', carry: 'none', label: 'Ferdigglatter 100 mm B30 betongplate', doneBadge: '+1 Støpt ✓' },
          ]),
        ];
      } else {
        // Håkon walks & kneels smoothly along EVERY serpentine PEX-a loop (0.40..0.74) fastening cable ties, then pressurizes 6 bar manifold (0.74..0.78)!
        const pexXs = [0.4, 1.24, 2.08, 2.92, 3.76, -3.62, -2.66, -1.7, -0.74];
        const pexWalkStops = pexXs.flatMap((px, i) => {
          const zA = i % 2 === 0 ? -2.2 : 2.2;
          const zB = i % 2 === 0 ? 2.2 : -2.2;
          return [
            {
              standPos: [px, -0.05, zA] as [number, number, number],
              workPos: [px, -0.045, zA * 0.7] as [number, number, number],
              action: 'pipe' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'pipe' as CarriedMaterialType,
              label: `Ruller ut Ø16 PEX sløyfe #${i + 1} (cc 200)`,
            },
            {
              standPos: [px, -0.05, zB] as [number, number, number],
              workPos: [px, -0.045, zB * 0.85] as [number, number, number],
              action: 'pipe' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'none' as CarriedMaterialType,
              label: `Stripser PEX sløyfe #${i + 1} & legger U-sving`,
              doneBadge: `+1 PEX #${i + 1} ✓`,
            },
          ];
        });
        track = [
          ...buildSeries(0.0, 0.4, [
            { standPos: [-2.4, -0.12, -2.0], workPos: [-2.05, 0.2, -2.5], action: 'measure', pose: 'stand', carry: 'pipe', label: 'Setter opp PEX-avhaspler & måler soner' },
          ]),
          ...buildSeries(0.4, 0.74, pexWalkStops),
          ...buildSeries(0.74, 0.78, [
            { standPos: [-1.45, -0.05, -2.2], workPos: [-1.95, 0.88, -2.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Trykktester gulvvarme til 6 bar (TEK17 § 15-5)', doneBadge: '6 bar OK ✓' },
          ]),
          // Håkon clears completely OFF the slab to the West gravel apron during the concrete pour so he never stands in wet concrete!
          ...buildSeries(0.78, 1.0, [
            { standPos: [-5.35, -0.44, -2.2], workPos: [-1.95, 0.88, -2.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Overvåker 6 bar trykk utenfor støpefeltet' },
            { standPos: [-5.35, -0.44, 0.6], workPos: [-1.95, 0.88, -2.55], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer trykkfall under B30 støp' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 4: Svillmembran -> 8 Bunnsvill-deler -> 43 M12×180 Bolter (1 etter 1!)
    // =========================================================================
    case 4:
      if (workerIdx === 0) {
        // Lead carpenter Lars: Front & East svillmembran -> 4 Front/East bunnsvill sections -> Bolts 0..20!
        const frontEastBolts = ANCHOR_BOLTS.slice(0, FRONT_EAST_BOLT_COUNT);
        track = [
          ...buildSeries(0.0, 0.24, [
            { standPos: [3.2, 0.0, 3.25], workPos: [3.2, 0.01, 3.8], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger EPDM svillmembran & tetting front' },
            { standPos: [4.15, 0.0, 1.5], workPos: [4.7, 0.01, 1.5], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger EPDM svillmembran østvegg', doneBadge: '+1 Membran ✓' },
          ]),
          ...buildSeries(0.24, 0.48, [
            { standPos: [-3.25, 0.0, 3.25], workPos: [-3.25, 0.03, 3.8], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 front vest (#1/4)', doneBadge: '+1 Bunnsvill ✓' },
            { standPos: [2.05, 0.0, 3.25], workPos: [2.05, 0.03, 3.8], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 front øst (#2/4)', doneBadge: '+1 Bunnsvill ✓' },
            { standPos: [4.15, 0.0, 1.85], workPos: [4.7, 0.03, 1.85], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 øst sør (#3/4)', doneBadge: '+1 Bunnsvill ✓' },
            { standPos: [4.15, 0.0, -1.85], workPos: [4.7, 0.03, -1.85], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 øst nord (#4/4)', doneBadge: '+1 Bunnsvill ✓' },
          ]),
          ...buildSeries(
            0.48,
            0.99,
            frontEastBolts.map((b, i) => ({
              standPos: standOffsetForPerimeter(b, 0.0),
              workPos: b,
              action: 'drill' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'bolt' as CarriedMaterialType,
              label: `Borer & drar til M12 bolt #${i + 1} (45 Nm)`,
              doneBadge: '+1 M12 Bolt ✓',
            }))
          ),
        ];
      } else {
        // Helper carpenter Eirik: Back & West svillmembran -> 4 Back/West bunnsvill sections -> Bolts 21..42!
        const backWestBolts = ANCHOR_BOLTS.slice(FRONT_EAST_BOLT_COUNT);
        track = [
          ...buildSeries(0.0, 0.24, [
            { standPos: [0.0, 0.0, -3.25], workPos: [0.0, 0.01, -3.8], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger EPDM svillmembran bak' },
            { standPos: [-4.15, 0.0, 0.0], workPos: [-4.7, 0.01, 0.0], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger EPDM svillmembran vestvegg' },
          ]),
          ...buildSeries(0.24, 0.48, [
            { standPos: [2.4, 0.0, -3.25], workPos: [2.4, 0.03, -3.8], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 bak øst (#1/4)', doneBadge: '+1 Bunnsvill ✓' },
            { standPos: [-2.4, 0.0, -3.25], workPos: [-2.4, 0.03, -3.8], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 bak vest (#2/4)', doneBadge: '+1 Bunnsvill ✓' },
            { standPos: [-4.15, 0.0, -1.85], workPos: [-4.7, 0.03, -1.85], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 vest nord (#3/4)', doneBadge: '+1 Bunnsvill ✓' },
            { standPos: [-4.15, 0.0, 1.85], workPos: [-4.7, 0.03, 1.85], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Legger bunnsvill 48×198 vest sør (#4/4)', doneBadge: '+1 Bunnsvill ✓' },
          ]),
          ...buildSeries(
            0.48,
            0.99,
            backWestBolts.map((b, i) => ({
              standPos: standOffsetForPerimeter(b, 0.0),
              workPos: b,
              action: 'drill' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'bolt' as CarriedMaterialType,
              label: `Drar til M12 bolt #${FRONT_EAST_BOLT_COUNT + 1 + i} (50×50 skive)`,
              doneBadge: '+1 M12 Bolt ✓',
            }))
          ),
        ];
      }
      break;

    // =========================================================================
    // STEG 5: Ekte Byggforsk 523.251-rekkefølge:
    //   1. L-hjørner & skråstøtter (0.00..0.14)
    //   2. 1. toppsvill (0.14..0.22) & fullhøyde stendere cc 600 (0.22..0.58)
    //   3. Utvekslinger, overstumper (0.58..0.72) & 2. toppsvill (0.72..0.82)
    //   4. Innervegger & spikerslag (0.82..1.00)
    // =========================================================================
    case 5: {
      const frontFullStuds = STUD_XS.filter(
        (x) => Math.abs(x) < 4.65 && !(x > -1.68 && x < -0.72) && !(x > 0.92 && x < 2.28) && !(x > 2.72 && x < 4.08)
      );
      const backFullStuds = STUD_XS.filter(
        (x) => Math.abs(x) < 4.65 && !(x > 1.22 && x < 2.78) && !(x > -3.48 && x < -2.72)
      );
      const eastFullStuds = STUD_ZS.filter((z) => !(z > -0.78 && z < 0.78));

      if (workerIdx === 0) {
        // Lars: Sør-Vest L-hjørne + skråstøtter -> 1. toppsvill front -> fullhøyde frontstendere -> dør/vindusutvekslinger -> 2. toppsvill -> innervegg bad
        track = [
          ...buildSeries(0.0, 0.14, [
            { standPos: [-4.15, 0.0, 3.3], workPos: [-4.7, 1.25, 3.8], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Reiser SV L-hjørne & skråstøtter i lodd', doneBadge: '+1 L-hjørne ✓' },
          ]),
          ...buildSeries(0.14, 0.22, [
            { standPos: [0.0, 0.92, 3.36], workPos: [0.0, 2.48, 3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Legger 1. toppsvill 48×198 front', doneBadge: '+1 Toppsvill ✓' },
          ]),
          ...buildSeries(
            0.22,
            0.58,
            frontFullStuds.map((x, i) => ({
              standPos: [x, 0.0, 3.36] as [number, number, number],
              workPos: [x, 1.15, 3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer fullstender front #${i + 1} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.58, 0.72, [
            { standPos: [-1.2, 0.78, 3.36], workPos: [-1.2, 2.18, 3.8], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer opplagsstendere & 2×48×198 døroverdekning', doneBadge: '+1 Overdekning ✓' },
            { standPos: [1.6, 0.78, 3.36], workPos: [1.6, 2.18, 3.8], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer vindusramme, losholt & overstumper #1', doneBadge: '+1 Vindu-ramme ✓' },
            { standPos: [3.4, 0.78, 3.36], workPos: [3.4, 2.18, 3.8], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer vindusramme, losholt & overstumper #2', doneBadge: '+1 Vindu-ramme ✓' },
          ]),
          ...buildSeries(0.72, 0.82, [
            { standPos: [-2.4, 0.92, 3.36], workPos: [-2.4, 2.52, 3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 2. toppsvill m/hjørneoverlapp' },
            { standPos: [2.4, 0.92, 3.36], workPos: [2.4, 2.52, 3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 2. toppsvill høyre + spikerplate', doneBadge: '+1 2. toppsvill ✓' },
          ]),
          ...buildSeries(0.82, 1.0, [
            { standPos: [-1.56, 0.0, -2.4], workPos: [-2.0, 1.25, -2.4], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Reiser innervegg bad/teknisk m/EPDM-pakning', doneBadge: '+1 Innervegg ✓' },
          ]),
        ];
      } else if (workerIdx === 1) {
        // Eirik: Sør-Øst L-hjørne + skråstøtter -> 1. toppsvill øst -> fullhøyde øststendere -> østvindu utveksling -> 2. toppsvill -> midl. skråavstivning
        track = [
          ...buildSeries(0.0, 0.14, [
            { standPos: [4.15, 0.0, 3.3], workPos: [4.7, 1.25, 3.8], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Reiser SØ L-hjørne & skråstøtter i lodd', doneBadge: '+1 L-hjørne ✓' },
          ]),
          ...buildSeries(0.14, 0.22, [
            { standPos: [4.26, 0.92, 0.0], workPos: [4.7, 2.48, 0.0], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Legger 1. toppsvill 48×198 østvegg', doneBadge: '+1 Toppsvill ✓' },
          ]),
          ...buildSeries(
            0.22,
            0.58,
            eastFullStuds.map((z, i) => ({
              standPos: [4.26, 0.0, z] as [number, number, number],
              workPos: [4.7, 1.15, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer fullstender øst #${i + 1} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.58, 0.72, [
            { standPos: [4.26, 0.78, 0.0], workPos: [4.7, 2.18, 0.0], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer østvindu-overdekning, losholt & stumper', doneBadge: '+1 Vindu-ramme ✓' },
          ]),
          ...buildSeries(0.72, 0.82, [
            { standPos: [4.26, 0.92, 1.2], workPos: [4.7, 2.52, 1.2], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 2. toppsvill østvegg (hjørneoverlapp)', doneBadge: '+1 2. toppsvill ✓' },
          ]),
          ...buildSeries(0.82, 1.0, [
            { standPos: [-3.2, 0.0, 3.24], workPos: [-3.2, 1.35, 3.68], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer midlertidig skråavstivning front', doneBadge: '+1 Avstivet ✓' },
          ]),
        ];
      } else if (workerIdx === 2) {
        // Henrik: Nord-Øst L-hjørne + skråstøtter -> 1. toppsvill bak -> fullhøyde bakstendere -> kjøkken/badvindu -> 2. toppsvill -> baderomsvegg + spikerslag
        track = [
          ...buildSeries(0.0, 0.14, [
            { standPos: [4.15, 0.0, -3.3], workPos: [4.7, 1.25, -3.8], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Reiser NØ L-hjørne & skråstøtter i lodd', doneBadge: '+1 L-hjørne ✓' },
          ]),
          ...buildSeries(0.14, 0.22, [
            { standPos: [0.0, 0.92, -3.36], workPos: [0.0, 2.48, -3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Legger 1. toppsvill 48×198 bakvegg', doneBadge: '+1 Toppsvill ✓' },
          ]),
          ...buildSeries(
            0.22,
            0.58,
            backFullStuds.map((x, i) => ({
              standPos: [x, 0.0, -3.36] as [number, number, number],
              workPos: [x, 1.15, -3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer fullstender bakvegg #${i + 1} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.58, 0.72, [
            { standPos: [2.0, 0.78, -3.36], workPos: [2.0, 2.18, -3.8], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer kjøkkenvindu-overdekning & stumper', doneBadge: '+1 Kjøkkenvindu ✓' },
            { standPos: [-3.1, 0.78, -3.36], workPos: [-3.1, 2.18, -3.8], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer badvindu-overdekning & stumper', doneBadge: '+1 Badvindu ✓' },
          ]),
          ...buildSeries(0.72, 0.82, [
            { standPos: [0.0, 0.92, -3.36], workPos: [0.0, 2.52, -3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 2. toppsvill bakvegg + spikerplate', doneBadge: '+1 2. toppsvill ✓' },
          ]),
          ...buildSeries(0.82, 1.0, [
            { standPos: [-3.3, 0.0, -0.75], workPos: [-3.3, 1.25, -1.2], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Reiser baderomsvegg & 36×148 spikerslag', doneBadge: '+1 Innervegg ✓' },
          ]),
        ];
      } else {
        // Oskar: Nord-Vest L-hjørne + skråstøtter -> 1. toppsvill vest -> fullhøyde veststendere -> loddekontroll -> 2. toppsvill -> skråavstivning vest
        track = [
          ...buildSeries(0.0, 0.14, [
            { standPos: [-4.15, 0.0, -3.3], workPos: [-4.7, 1.25, -3.8], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Reiser NV L-hjørne & skråstøtter i lodd', doneBadge: '+1 L-hjørne ✓' },
          ]),
          ...buildSeries(0.14, 0.22, [
            { standPos: [-4.26, 0.92, 0.0], workPos: [-4.7, 2.48, 0.0], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Legger 1. toppsvill 48×198 vestvegg', doneBadge: '+1 Toppsvill ✓' },
          ]),
          ...buildSeries(
            0.22,
            0.58,
            STUD_ZS.map((z, i) => ({
              standPos: [-4.26, 0.0, z] as [number, number, number],
              workPos: [-4.7, 1.15, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer fullstender vest #${i + 1} (cc 600)`,
              doneBadge: '+1 Stender ✓',
            }))
          ),
          ...buildSeries(0.58, 0.72, [
            { standPos: [-4.26, 0.0, 0.0], workPos: [-4.7, 1.25, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer lodd, retthet & kuldebrofrie hjørner' },
          ]),
          ...buildSeries(0.72, 0.82, [
            { standPos: [-4.26, 0.92, 0.0], workPos: [-4.7, 2.52, 0.0], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 2. toppsvill vestvegg + spikerplate', doneBadge: '+1 2. toppsvill ✓' },
          ]),
          ...buildSeries(0.82, 1.0, [
            { standPos: [-4.12, 0.0, 1.6], workPos: [-4.58, 1.25, 1.6], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Spikrer skråavstivning vestvegg', doneBadge: '+1 Avstivet ✓' },
          ]),
        ];
      }
      break;
    }

    // =========================================================================
    // STEG 6: HEB 200 stålbjelke -> 17 Gulvbjelker (1 etter 1 på bukk!) -> Bjelkesko -> Gulvspon
    // =========================================================================
    case 6:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.24, [
            { standPos: [-4.05, 0.0, 0.48], workPos: [-4.5, 0.05, 0.0], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter vestre stålsøyle m/4×M16 fotplate', doneBadge: '+1 Stålsøyle ✓' },
            { standPos: [-0.2, 0.0, 0.48], workPos: [-0.2, 0.05, 0.0], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter midtre stålsøyle m/4×M16 fotplate', doneBadge: '+1 Stålsøyle ✓' },
            { standPos: [1.5, 0.96, 0.48], workPos: [1.5, 2.65, 0.0], action: 'drill', pose: 'reach', carry: 'none', label: 'Fester HEB 200 stålbjelke & treinnlegg', doneBadge: '+1 HEB 200 ✓' },
          ]),
          // Stands on 0.96 m mobile aluminum work trestle (arbeidsbukk) so hammer/hands directly touch Y = 2.66 m joists!
          ...buildSeries(
            0.24,
            0.6,
            STUD_XS.map((x, i) => ({
              standPos: [x, 0.96, 3.28] as [number, number, number],
              workPos: [x, 2.66, 3.74] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'beam' as CarriedMaterialType,
              label: `Legger 48×223 gulvbjelke #${i + 1}`,
              doneBadge: '+1 Gulvbjelke ✓',
            }))
          ),
          ...buildSeries(0.6, 0.8, [
            { standPos: [-2.9, 0.96, 0.85], workPos: [-2.9, 2.66, 0.4], action: 'hammer', pose: 'reach', carry: 'bolt', label: 'Fullspikrer bjelkesko v/trappehull', doneBadge: '+1 Bjelkesko ✓' },
            { standPos: [0.6, 0.96, 0.48], workPos: [0.6, 2.66, 0.1], action: 'hammer', pose: 'reach', carry: 'bolt', label: 'Spikrer bjelkesko langs HEB 200 (sørside)', doneBadge: '+1 HEB-sko ✓' },
            { standPos: [-1.7, 0.96, 1.95], workPos: [-1.7, 2.66, 2.4], action: 'hammer', pose: 'reach', carry: 'bolt', label: 'Fester vekselbjelke & stikkbjelker', doneBadge: '+1 Utveksling ✓' },
          ]),
          // Lars climbs onto 2nd-floor deck right at 0.80 and lays & screws Rows 1->4 (East half) in exact lockstep with every plate!
          ...buildSeries(0.8, 0.85, [
            { standPos: [1.6, 2.8, -3.1], workPos: [1.6, 2.79, -2.95], action: 'drill', pose: 'kneel', carry: 'board', label: 'Limer & skrur gulvspon rad 1 (nord øst)', doneBadge: '+1 Gulvspon ✓' },
            { standPos: [3.6, 2.8, -3.1], workPos: [3.8, 2.79, -2.95], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur gulvspon rad 1 mot østgavl', doneBadge: '+1 Rad 1 ✓' },
          ]),
          ...buildSeries(0.85, 0.9, [
            { standPos: [2.4, 2.8, -2.35], workPos: [2.4, 2.79, -1.45], action: 'drill', pose: 'kneel', carry: 'board', label: 'Limer & skrur gulvspon rad 2 (midt-nord)', doneBadge: '+1 Gulvspon ✓' },
          ]),
          ...buildSeries(0.9, 0.95, [
            { standPos: [2.4, 2.8, -0.55], workPos: [2.4, 2.79, 0.55], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur gulvspon rad 3 (midt-sør cc 150)', doneBadge: '+1 Gulvspon ✓' },
          ]),
          ...buildSeries(0.95, 1.0, [
            { standPos: [2.2, 2.8, 1.45], workPos: [2.2, 2.79, 2.65], action: 'drill', pose: 'kneel', carry: 'board', label: 'Ferdigstiller gulvspon rad 4 mot front', doneBadge: '+1 Dekke OK ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(0.0, 0.24, [
            { standPos: [4.05, 0.0, 0.48], workPos: [4.64, 0.05, 0.0], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Bolter øst stålsøyle til betong', doneBadge: '+1 Stålsøyle ✓' },
            { standPos: [-2.2, 0.96, -0.48], workPos: [-2.2, 2.65, 0.0], action: 'drill', pose: 'reach', carry: 'bolt', label: 'Gjennombolter M12 treinnlegg i HEB 200', doneBadge: '+1 M12-bolter ✓' },
          ]),
          // Walks in LOCKSTEP left-to-right with Lars on the back-wall 0.96 m trestle guiding the SAME joist #i!
          ...buildSeries(
            0.24,
            0.6,
            STUD_XS.map((x, i) => ({
              standPos: [x, 0.96, -3.28] as [number, number, number],
              workPos: [x, 2.66, -3.74] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'beam' as CarriedMaterialType,
              label: `Styrer gulvbjelke #${i + 1} på bakre opplegg`,
            }))
          ),
          ...buildSeries(0.6, 0.8, [
            { standPos: [-2.2, 0.96, -0.48], workPos: [-2.2, 2.66, -0.1], action: 'hammer', pose: 'reach', carry: 'bolt', label: 'Spikrer bjelkesko langs HEB 200 (nordside)', doneBadge: '+1 HEB-sko ✓' },
            { standPos: [1.9, 0.96, 1.45], workPos: [1.9, 2.66, 1.9], action: 'hammer', pose: 'reach', carry: 'timber', label: 'Spikrer kortlinger / kubbing i spenn', doneBadge: '+1 Kubbing ✓' },
          ]),
          // Eirik climbs onto 2nd-floor deck right at 0.80 and lays & screws Rows 1->4 (West half) in exact lockstep!
          ...buildSeries(0.8, 0.85, [
            { standPos: [-3.4, 2.8, -3.1], workPos: [-3.6, 2.79, -2.95], action: 'drill', pose: 'kneel', carry: 'board', label: 'Limer & skrur gulvspon rad 1 (nord vest)', doneBadge: '+1 Gulvspon ✓' },
            { standPos: [-1.4, 2.8, -3.1], workPos: [-1.2, 2.79, -2.95], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur gulvspon rad 1 midt', doneBadge: '+1 Rad 1 ✓' },
          ]),
          ...buildSeries(0.85, 0.9, [
            { standPos: [-2.4, 2.8, -2.35], workPos: [-2.4, 2.79, -1.45], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur 22 mm gulvspon rad 2 (vest)', doneBadge: '+1 Gulvspon ✓' },
          ]),
          ...buildSeries(0.9, 0.95, [
            { standPos: [-0.4, 2.8, -0.55], workPos: [-0.4, 2.79, 0.55], action: 'drill', pose: 'kneel', carry: 'board', label: 'Skrur gulvspon rad 3 langs trappehull', doneBadge: '+1 Gulvspon ✓' },
          ]),
          ...buildSeries(0.95, 1.0, [
            { standPos: [-0.4, 2.8, 1.45], workPos: [-0.6, 2.79, 2.65], action: 'drill', pose: 'kneel', carry: 'board', label: 'Fester gulvspon rad 4 vest (cc 150)', doneBadge: '+1 Gulvspon ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 7: Bunnsvill 2.etg -> Knevegger (1 etter 1) -> Gavltrekant 34° -> Utveksling & Skrå toppsvill
    // =========================================================================
    case 7:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.2, [
            { standPos: [0.0, 2.8, 3.25], workPos: [0.0, 2.83, 3.8], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Spikrer bunnsvill 2. etg front', doneBadge: '+1 Bunnsvill ✓' },
          ]),
          ...buildSeries(
            0.2,
            0.5,
            STUD_XS.map((x, i) => ({
              standPos: [x, 2.8, 3.36] as [number, number, number],
              workPos: [x, 3.5, 3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Reiser knevegg-stender #${i + 1} (1,40 m)`,
              doneBadge: '+1 Knevegg ✓',
            }))
          ),
          ...buildSeries(0.5, 0.58, [
            { standPos: [0.0, 2.8, 3.36], workPos: [0.0, 4.18, 3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer dobbel toppsvill knevegg front', doneBadge: '+1 Toppsvill ✓' },
          ]),
          ...buildSeries(
            0.58,
            0.9,
            STUD_ZS.map((z, i) => ({
              standPos: [4.26, 2.8, z] as [number, number, number],
              workPos: [4.7, 3.85, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Bygger 34° gavl-stender øst #${i + 1}`,
              doneBadge: '+1 Gavlstender ✓',
            }))
          ),
          ...buildSeries(0.9, 1.0, [
            { standPos: [4.26, 2.8, 0.0], workPos: [4.7, 4.1, 0.0], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer vindusutveksling rømningsvindu øst', doneBadge: '+1 Utveksling ✓' },
            { standPos: [4.26, 2.8, 1.4], workPos: [4.7, 4.95, 1.4], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 34° skrå gavltoppsvill øst', doneBadge: '+1 Gavltoppsvill ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(0.0, 0.2, [
            { standPos: [0.0, 2.8, -3.36], workPos: [0.0, 2.83, -3.8], action: 'hammer', pose: 'kneel', carry: 'beam', label: 'Spikrer bunnsvill 2. etg bak' },
          ]),
          ...buildSeries(
            0.2,
            0.5,
            STUD_XS.map((x, i) => ({
              standPos: [x, 2.8, -3.36] as [number, number, number],
              workPos: [x, 3.5, -3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Spikrer bakre knevegg-stender #${i + 1}`,
            }))
          ),
          ...buildSeries(0.5, 0.58, [
            { standPos: [0.0, 2.8, -3.36], workPos: [0.0, 4.18, -3.8], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer dobbel toppsvill knevegg bak' },
          ]),
          ...buildSeries(
            0.58,
            0.9,
            STUD_ZS.map((z, i) => ({
              standPos: [-4.26, 2.8, z] as [number, number, number],
              workPos: [-4.7, 3.85, z] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'timber' as CarriedMaterialType,
              label: `Bygger 34° gavl-stender vest #${i + 1}`,
            }))
          ),
          ...buildSeries(0.9, 1.0, [
            { standPos: [-4.26, 2.8, 0.0], workPos: [-4.7, 4.1, 0.0], action: 'hammer', pose: 'stand', carry: 'beam', label: 'Monterer vindusutveksling rømningsvindu vest', doneBadge: '+1 Utveksling ✓' },
            { standPos: [-4.26, 2.8, -1.4], workPos: [-4.7, 4.95, -1.4], action: 'hammer', pose: 'reach', carry: 'beam', label: 'Spikrer 34° skrå gavltoppsvill vest', doneBadge: '+1 Gavltoppsvill ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 8: 17 W-takstoler (1 etter 1 med kran!) -> 90×90 Beslag -> Vindbånd
    // =========================================================================
    case 8:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(
            0.0,
            0.68,
            TRUSS_XS.map((tx, i) => ({
              standPos: [tx, 2.8, 3.36] as [number, number, number],
              workPos: [tx, 4.25, 3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'none' as CarriedMaterialType,
              label: `Tar imot & fester W-takstol #${i + 1}/17`,
              doneBadge: `+1 Takstol #${i + 1} ✓`,
            }))
          ),
          ...buildSeries(
            0.68,
            0.88,
            TRUSS_XS.map((tx, i) => ({
              standPos: [tx, 2.8, 3.36] as [number, number, number],
              workPos: [tx, 4.24, 3.8] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'bolt' as CarriedMaterialType,
              label: `Skrur 90×90 vinkelbeslag #${i + 1} (CSA)`,
              doneBadge: '+1 Beslag ✓',
            }))
          ),
          ...buildSeries(0.88, 1.0, [
            { standPos: [-2.0, 2.8, 2.75], workPos: [-2.0, 4.45, 3.15], action: 'drill', pose: 'reach', carry: 'batten', label: 'Strammer stål vindavstivningsbånd', doneBadge: '+1 Vindbånd ✓' },
            { standPos: [2.0, 2.8, 2.75], workPos: [2.0, 4.45, 3.15], action: 'drill', pose: 'reach', carry: 'batten', label: 'Fester lengdeavstivning takstoler', doneBadge: '+1 Avstivet ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(
            0.0,
            0.68,
            TRUSS_XS.map((tx, i) => ({
              standPos: [tx, 2.8, -3.36] as [number, number, number],
              workPos: [tx, 4.25, -3.8] as [number, number, number],
              action: 'hammer' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'none' as CarriedMaterialType,
              label: `Retter inn W-takstol #${i + 1} bakvegg`,
            }))
          ),
          ...buildSeries(
            0.68,
            0.88,
            TRUSS_XS.map((tx, i) => ({
              standPos: [tx, 2.8, -3.36] as [number, number, number],
              workPos: [tx, 4.24, -3.8] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'bolt' as CarriedMaterialType,
              label: `Skrur bakre vinkelbeslag #${i + 1}`,
            }))
          ),
          ...buildSeries(0.88, 1.0, [
            { standPos: [0.0, 2.8, -2.75], workPos: [0.0, 4.45, -3.15], action: 'drill', pose: 'reach', carry: 'batten', label: 'Fester bakre kryssende vindbånd' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 9: Undertak -> Sløyfer & Lekter -> Takstein ÉN ETTER ÉN -> Snøfangere
    // =========================================================================
    case 9: {
      const pitchRad = (34 * Math.PI) / 180;
      const halfSpan = 3.9;
      const totalRun = halfSpan + 0.55;
      const ridgeY = 4.22 + halfSpan * Math.tan(pitchRad);
      const rafterLen = totalRun / Math.cos(pitchRad);
      const rows = 15;
      const startD = rafterLen - 0.21;
      const endD = 0.21;

      const buildTileLayingStops = (side: 1 | -1) => {
        const stops: {
          standPos: [number, number, number];
          workPos: [number, number, number];
          action: WorkerAction;
          pose: DynamicWorkerPose;
          carry: CarriedMaterialType;
          label: string;
          doneBadge?: string;
        }[] = [];
        for (let r = 0; r < rows; r++) {
          const dist = startD - (r / (rows - 1)) * (startD - endD);
          // Roofer stands solidly on the 36×48 roof battens right beside the course being laid (eaves -> ridge, right -> left!)
          const standD = Math.min(rafterLen - 0.3, dist + 0.14);
          const standY = ridgeY - standD * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.19;
          const standZ = side * (standD * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.19);
          const workY = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.22;
          const workZ = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.22);
          // Walk right-to-left along each row (Norwegian interlocking roof tile sequence!)
          const rowXs = [4.4, 0.0, -4.4];
          rowXs.forEach((tx, ci) => {
            stops.push({
              standPos: [Math.max(-4.65, tx - 0.45), standY, standZ],
              workPos: [tx, workY, workZ],
              action: 'hammer',
              pose: 'kneel',
              carry: 'roofTile',
              label: `Legger takstein rad ${r + 1}/15 (${ci === 0 ? 'høyre' : ci === 1 ? 'midt' : 'venstre'})`,
              doneBadge: ci === 2 ? `Rad ${r + 1} ✓` : undefined,
            });
          });
        }
        return stops;
      };

      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.1, [
            { standPos: [-4.2, 4.03, 5.1], workPos: [-4.2, 4.35, 3.85], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Ruller ut diffusjonsåpent undertak (rad 1/3)' },
            { standPos: [0.0, 4.03, 5.1], workPos: [0.0, 4.35, 3.85], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Ruller ut undertak langs takfot (rad 1/3)' },
            { standPos: [4.2, 4.03, 5.1], workPos: [4.2, 4.35, 3.85], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Fester & strammer undertak (rad 1/3)', doneBadge: '+1 Rad 1 ✓' },
            { standPos: [-3.5, 4.03, 5.1], workPos: [-3.5, 5.15, 2.4], action: 'trowel', pose: 'reach', carry: 'membrane', label: 'Ruller midtre undertaksremse (rad 2/3)' },
            { standPos: [3.5, 4.03, 5.1], workPos: [3.5, 5.15, 2.4], action: 'trowel', pose: 'reach', carry: 'membrane', label: 'Ruller øvre undertaksremse til møne (rad 3/3)', doneBadge: '+1 Undertak ✓' },
          ]),
          ...buildSeries(0.1, 0.14, [
            { standPos: [-3.0, 4.03, 5.1], workPos: [-3.0, 4.75, 2.9], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper undertak-skjøter vindtett (sør)' },
            { standPos: [3.0, 4.03, 5.1], workPos: [3.0, 5.65, 1.4], action: 'trowel', pose: 'reach', carry: 'none', label: 'Klemteiper øvre skjøt langs møne', doneBadge: '+1 Teipet ✓' },
          ]),
          ...buildSeries(0.14, 0.36, [
            { standPos: [-3.6, 4.03, 5.1], workPos: [-3.6, 4.3, 4.0], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer 36×48 sløyfer & takfotbeslag', doneBadge: '+1 Sløyfe ✓' },
            { standPos: [-1.2, 4.03, 5.1], workPos: [-1.2, 4.45, 3.8], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Fester fuglebånd & lekter cc 355 mm', doneBadge: '+1 Taklekt ✓' },
            { standPos: [2.4, 4.03, 5.1], workPos: [2.4, 4.55, 3.7], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer øvre taklekter & mønelekt', doneBadge: '+1 Mønelekt ✓' },
          ]),
          // Lars climbs the South roof slope row-by-row, laying individual roof tiles right-to-left!
          ...buildSeries(0.36, 0.78, buildTileLayingStops(1)),
          ...buildSeries(0.78, 0.88, [
            { standPos: [-3.2, ridgeY - 0.1, 0.45], workPos: [-3.2, ridgeY + 0.2, 0.0], action: 'hammer', pose: 'kneel', carry: 'roofTile', label: 'Monterer ventilert mønebånd & mønepanner', doneBadge: '+1 Møne ✓' },
            { standPos: [3.2, ridgeY - 0.1, 0.45], workPos: [3.2, ridgeY + 0.2, 0.0], action: 'hammer', pose: 'kneel', carry: 'roofTile', label: 'Ferdigstiller mønepanner & vindskibeslag', doneBadge: '+1 Møne ✓' },
          ]),
          ...buildSeries(0.88, 1.0, [
            { standPos: [-2.2, 4.03, 5.1], workPos: [-2.2, 4.5, 3.9], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Bolter snøfangere ned i takstol', doneBadge: '+1 Snøfanger ✓' },
            { standPos: [1.85, 4.03, 5.1], workPos: [1.85, 4.6, 3.8], action: 'drill', pose: 'stand', carry: 'bolt', label: 'Fester takstige & feieplattform (§ 12-18)', doneBadge: '+1 Takstige ✓' },
          ]),
        ];
      } else {
        track = [
          // Eirik unrolls & tapes the North slope breathable underlayment in parallel with Lars (0.00..0.14)!
          ...buildSeries(0.0, 0.1, [
            { standPos: [-4.2, 4.03, -5.1], workPos: [-4.2, 4.35, -3.85], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Ruller ut undertak nordside (rad 1/3)' },
            { standPos: [0.0, 4.03, -5.1], workPos: [0.0, 4.35, -3.85], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Strammer undertak langs takfot nord' },
            { standPos: [4.2, 4.03, -5.1], workPos: [4.2, 4.35, -3.85], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Ruller øvre undertaksremser nordside', doneBadge: '+1 Undertak nord ✓' },
          ]),
          ...buildSeries(0.1, 0.14, [
            { standPos: [0.0, 4.03, -5.1], workPos: [0.0, 4.9, -2.6], action: 'trowel', pose: 'reach', carry: 'none', label: 'Teiper skjøter på undertak nordside', doneBadge: '+1 Teipet ✓' },
          ]),
          ...buildSeries(0.14, 0.24, [
            { standPos: [3.6, 2.13, 5.1], workPos: [3.6, 3.9, 4.48], action: 'measure', pose: 'reach', carry: 'batten', label: 'Monterer forkantbord & kapper lekter' },
          ]),
          // Byggforsk 544.101: Takrennekroker & takrenner monteres FØR taksteinleggingen starter ved 0.36!
          ...buildSeries(0.24, 0.36, [
            { standPos: [3.9, 2.13, 5.1], workPos: [4.2, 3.85, 4.55], action: 'drill', pose: 'reach', carry: 'bolt', label: 'Fester takrennekroker & takrenner før stein', doneBadge: '+1 Rennekroker ✓' },
            { standPos: [-2.4, 2.13, 5.1], workPos: [-2.4, 3.85, 4.55], action: 'drill', pose: 'reach', carry: 'pipe', label: 'Monterer takrenner & utløpstrakt (3 mm/m)', doneBadge: '+1 Takrenne ✓' },
          ]),
          // Eirik climbs the North roof slope in parallel, laying individual concrete roof tiles row-by-row!
          ...buildSeries(0.36, 0.78, buildTileLayingStops(-1)),
          ...buildSeries(0.78, 1.0, [
            { standPos: [1.2, ridgeY - 1.15 * Math.tan(pitchRad) + 0.18, -1.15], workPos: [1.2, ridgeY - 0.6 * Math.tan(pitchRad) + 0.25, -0.6], action: 'hammer', pose: 'kneel', carry: 'bolt', label: 'Monterer pipebeslag & tett krage rundt pipe', doneBadge: '+1 Pipebeslag ✓' },
            { standPos: [-2.4, 2.13, 5.1], workPos: [-2.4, 3.85, 4.55], action: 'measure', pose: 'reach', carry: 'none', label: 'Kontrollerer rennefall (3 mm/m) & takfotbeslag', doneBadge: '+1 Rennefall OK ✓' },
          ]),
        ];
      }
      break;
    }

    // =========================================================================
    // STEG 10: Vindsperre PLATE FOR PLATE (1. etg -> 2. etg -> Tape) -> Musebånd -> Lekter -> Kledning
    // =========================================================================
    case 10: {
      const longPlateXs = Array.from({ length: 8 }, (_, i) => Number((-4.82 + (i + 0.5) * (9.64 / 8)).toFixed(2)));
      const gablePlateZs = Array.from({ length: 6 }, (_, i) => Number((-3.92 + (i + 0.5) * (7.84 / 6)).toFixed(2)));

      if (workerIdx === 0) {
        track = [
          // 1. etg front: 8 individual 1200 mm GU-X plates screwed plate-by-plate from left to right!
          ...buildSeries(
            0.0,
            0.22,
            longPlateXs.map((px, i) => ({
              standPos: [px, -0.45, 4.38] as [number, number, number],
              workPos: [px, 1.3, 3.91] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur 9 mm GU-X plate 1. etg #${i + 1}/8`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          // 2. etg front: Lars climbs onto 2nd-floor scaffolding deck and screws 8 upper GU-X plates!
          ...buildSeries(
            0.22,
            0.36,
            longPlateXs.map((px, i) => ({
              standPos: [px, 2.13, 5.1] as [number, number, number],
              workPos: [px, 3.35, 3.91] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur 9 mm GU-X plate 2. etg #${i + 1}/8`,
              doneBadge: '+1 GU-X 2. etg ✓',
            }))
          ),
          // Acrylic wind-barrier tape along floor-junction, vertical cc 1200 seams & window openings!
          ...buildSeries(0.36, 0.46, [
            { standPos: [-2.4, 2.13, 5.1], workPos: [-2.4, 2.54, 3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper etasjeskille & vertikale skjøter' },
            { standPos: [2.4, -0.45, 4.38], workPos: [2.4, 1.5, 3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindusåpninger & hjørner vindtett', doneBadge: '+1 Teipet ✓' },
          ]),
          ...buildSeries(0.46, 0.56, [
            { standPos: [-3.2, -0.45, 4.38], workPos: [-3.2, 0.05, 3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur perforert musebånd venstre', doneBadge: '+1 Musebånd ✓' },
            { standPos: [2.8, -0.45, 4.38], workPos: [2.8, 0.05, 3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur perforert musebånd høyre', doneBadge: '+1 Musebånd ✓' },
          ]),
          ...buildSeries(0.56, 0.72, [
            { standPos: [-3.4, -0.45, 4.38], workPos: [-3.4, 1.5, 3.93], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer 23×48 luftelekter front', doneBadge: '+1 Lekt ✓' },
            { standPos: [2.5, 2.13, 5.1], workPos: [2.5, 3.2, 3.93], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Sikrer 23 mm ventilert luftespalte 2. etg', doneBadge: '+1 Lekt ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [-3.6, -0.45, 4.38], workPos: [-3.6, 1.4, 3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer 19×148 stående kledning front 1. etg (V)', doneBadge: '+1 Kledning ✓' },
            { standPos: [0.4, -0.45, 4.38], workPos: [0.4, 1.4, 3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning front 1. etg (midt)', doneBadge: '+1 Kledning ✓' },
            { standPos: [-2.6, 2.13, 5.1], workPos: [-2.6, 3.3, 3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning front 2. etg (stillas V)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [2.4, 2.13, 5.1], workPos: [2.4, 3.3, 3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning front 2. etg (stillas H)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [4.2, -0.45, 4.38], workPos: [4.92, 1.4, 4.02], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Monterer hjørnekasser & Ø90 nedløp', doneBadge: '+1 Nedløp ✓' },
          ]),
        ];
      } else if (workerIdx === 1) {
        track = [
          ...buildSeries(
            0.0,
            0.22,
            gablePlateZs.map((pz, i) => ({
              standPos: [5.22, -0.45, pz] as [number, number, number],
              workPos: [4.82, 1.3, pz] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur GU-X plate østgavl 1. etg #${i + 1}/6`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          ...buildSeries(
            0.22,
            0.36,
            gablePlateZs.map((pz, i) => ({
              standPos: [5.22, -0.45, pz] as [number, number, number],
              workPos: [4.82, 3.4, pz] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur GU-X plate østgavl 2. etg #${i + 1}/6`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          ...buildSeries(0.36, 0.46, [
            { standPos: [5.22, -0.45, 0.0], workPos: [4.82, 2.2, 0.0], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindsperre-skjøter østgavl', doneBadge: '+1 Teipet ✓' },
          ]),
          ...buildSeries(0.46, 0.56, [
            { standPos: [5.22, -0.45, -1.5], workPos: [4.82, 0.05, -1.5], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd langs østgavl', doneBadge: '+1 Musebånd ✓' },
          ]),
          ...buildSeries(0.56, 0.72, [
            { standPos: [5.22, -0.45, 1.5], workPos: [4.84, 1.6, 1.5], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer 23×48 luftelekter østgavl', doneBadge: '+1 Lekt ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [5.22, -0.45, 2.2], workPos: [4.86, 1.4, 2.2], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning østgavl 1. etg (S)', doneBadge: '+1 Kledning ✓' },
            { standPos: [5.22, -0.45, -2.0], workPos: [4.86, 1.4, -2.0], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning østgavl 1. etg (N)', doneBadge: '+1 Kledning ✓' },
            { standPos: [5.45, 2.13, 1.6], workPos: [4.86, 3.5, 1.6], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer østgavl 2. etg fra stillas (S)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [5.45, 2.13, -1.6], workPos: [4.86, 3.5, -1.6], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer østgavl 2. etg fra stillas (N)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [5.45, 2.13, 0.0], workPos: [4.86, 4.1, 0.0], action: 'hammer', pose: 'reach', carry: 'cladding', label: 'Kler østgavl topp + vannbord & gavlventil', doneBadge: '+1 Østgavl ✓' },
          ]),
        ];
      } else if (workerIdx === 2) {
        track = [
          ...buildSeries(
            0.0,
            0.22,
            longPlateXs.map((px, i) => ({
              standPos: [px, -0.45, -4.38] as [number, number, number],
              workPos: [px, 1.3, -3.91] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur GU-X plate bakvegg 1. etg #${i + 1}/8`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          ...buildSeries(
            0.22,
            0.36,
            longPlateXs.map((px, i) => ({
              standPos: [px, -0.45, -4.38] as [number, number, number],
              workPos: [px, 3.2, -3.91] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur GU-X plate bakvegg 2. etg #${i + 1}/8`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          ...buildSeries(0.36, 0.46, [
            { standPos: [0.0, -0.45, -4.38], workPos: [0.0, 2.2, -3.92], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindsperre-skjøter bakvegg', doneBadge: '+1 Teipet ✓' },
          ]),
          ...buildSeries(0.46, 0.56, [
            { standPos: [-1.5, -0.45, -4.38], workPos: [-1.5, 0.05, -3.93], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd langs bakvegg', doneBadge: '+1 Musebånd ✓' },
          ]),
          ...buildSeries(0.56, 0.72, [
            { standPos: [1.0, -0.45, -4.38], workPos: [1.0, 1.6, -3.93], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer 23×48 luftelekter bakvegg', doneBadge: '+1 Lekt ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [-3.0, -0.45, -4.38], workPos: [-3.0, 1.4, -3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning bakvegg 1. etg (V)', doneBadge: '+1 Kledning ✓' },
            { standPos: [2.6, -0.45, -4.38], workPos: [2.6, 1.4, -3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning bakvegg 1. etg (Ø)', doneBadge: '+1 Kledning ✓' },
            { standPos: [-2.4, 2.13, -4.95], workPos: [-2.4, 3.3, -3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer bakvegg 2. etg fra stillas (V)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [2.4, 2.13, -4.95], workPos: [2.4, 3.3, -3.96], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer bakvegg 2. etg & nedløp (stillas Ø)', doneBadge: '+1 Bakvegg ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(
            0.0,
            0.22,
            gablePlateZs.map((pz, i) => ({
              standPos: [-5.22, -0.45, pz] as [number, number, number],
              workPos: [-4.82, 1.3, pz] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'stand' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur GU-X plate vestgavl 1. etg #${i + 1}/6`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          ...buildSeries(
            0.22,
            0.36,
            gablePlateZs.map((pz, i) => ({
              standPos: [-5.22, -0.45, pz] as [number, number, number],
              workPos: [-4.82, 3.4, pz] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: 'reach' as DynamicWorkerPose,
              carry: 'board' as CarriedMaterialType,
              label: `Skrur GU-X plate vestgavl 2. etg #${i + 1}/6`,
              doneBadge: '+1 GU-X ✓',
            }))
          ),
          ...buildSeries(0.36, 0.46, [
            { standPos: [-5.22, -0.45, 0.0], workPos: [-4.82, 2.2, 0.0], action: 'trowel', pose: 'stand', carry: 'none', label: 'Teiper vindsperre-skjøter vestgavl', doneBadge: '+1 Teipet ✓' },
          ]),
          ...buildSeries(0.46, 0.56, [
            { standPos: [-5.22, -0.45, -1.5], workPos: [-4.82, 0.05, -1.5], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur musebånd langs vestgavl', doneBadge: '+1 Musebånd ✓' },
          ]),
          ...buildSeries(0.56, 0.72, [
            { standPos: [-5.22, -0.45, 1.2], workPos: [-4.84, 1.6, 1.2], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Spikrer 23×48 luftelekter vestgavl', doneBadge: '+1 Lekt ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [-5.22, -0.45, 2.2], workPos: [-4.86, 1.4, 2.2], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning vestgavl 1. etg (S)', doneBadge: '+1 Kledning ✓' },
            { standPos: [-5.22, -0.45, -2.0], workPos: [-4.86, 1.4, -2.0], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer stående kledning vestgavl 1. etg (N)', doneBadge: '+1 Kledning ✓' },
            { standPos: [-5.45, 2.13, 1.6], workPos: [-4.86, 3.5, 1.6], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer vestgavl 2. etg fra stillas (S)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [-5.45, 2.13, -1.6], workPos: [-4.86, 3.5, -1.6], action: 'hammer', pose: 'stand', carry: 'cladding', label: 'Spikrer vestgavl 2. etg fra stillas (N)', doneBadge: '+1 Kledning 2.etg ✓' },
            { standPos: [-5.45, 2.13, 0.0], workPos: [-4.86, 4.1, 0.0], action: 'hammer', pose: 'reach', carry: 'cladding', label: 'Kler vestgavl topp + vannbord & gavlventil', doneBadge: '+1 Vestgavl ✓' },
          ]),
        ];
      }
      break;
    }

    // =========================================================================
    // STEG 11: Eksakt norsk vindusmontering (Byggforsk 523.701):
    // 11.1 Klossing, 3-lags vindu & 7,5×112 karmskruer ->
    // 11.2 3-trinns fuge (dytteull + vindsperre-/dampsperretape) ->
    // 11.3 Trinnfri ytterdør (HC) ->
    // 11.4 15° alu vannbrett m/endeoppbrett, hvit omramming & overbeslag
    // =========================================================================
    case 11:
      if (workerIdx === 0) {
        // Detailed 5-beat Byggforsk 523.701 mounting choreography for each window (shims -> tilt-in -> wedges/level -> left screws -> right screws & remove wedges)!
        track = [
          ...buildSeries(0.0, 0.147, [
            { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 0.9, 3.88], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser & sjekker vater (vindu #1)' },
            { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 1.45, 3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Løfter & vipper inn stuevindu #1 (bunnkant først)' },
            { standPos: [1.6, -0.45, 4.38], workPos: [1.2, 1.75, 3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (#1)' },
            { standPos: [1.15, -0.45, 4.38], workPos: [0.95, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre 7,5×112 karmskruer (#1)' },
            { standPos: [2.05, -0.45, 4.38], workPos: [2.25, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler (#1)', doneBadge: '+1 Vindu i lodd ✓' },
          ]),
          ...buildSeries(0.147, 0.293, [
            { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 0.9, 3.88], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser & sjekker vater (vindu #2)' },
            { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.45, 3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Løfter & vipper inn stuevindu #2 (bunnkant først)' },
            { standPos: [3.4, -0.45, 4.38], workPos: [3.0, 1.75, 3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (#2)' },
            { standPos: [2.95, -0.45, 4.38], workPos: [2.75, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre 7,5×112 karmskruer (#2)' },
            { standPos: [3.85, -0.45, 4.38], workPos: [4.05, 1.45, 3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler (#2)', doneBadge: '+1 Vindu i lodd ✓' },
          ]),
          ...buildSeries(0.293, 0.44, [
            { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 0.9, 0.0], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser på losholt (østvindu)' },
            { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 1.45, 0.0], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn østvindu 1. etg på klossene' },
            { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 1.75, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Lodder østvindu i vater & kiler hjørner' },
            { standPos: [5.22, -0.45, -0.45], workPos: [4.78, 1.45, -0.75], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur karmskruer østvindu venstre' },
            { standPos: [5.22, -0.45, 0.45], workPos: [4.78, 1.45, 0.75], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur karmskruer østvindu høyre & tar kiler', doneBadge: '+1 Vindu i lodd ✓' },
          ]),
          ...buildSeries(0.44, 0.64, [
            { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 1.45, 3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Utfører 3-trinns fuge stuevindu #1', doneBadge: '+1 Tett fuge ✓' },
            { standPos: [5.22, -0.45, 0.0], workPos: [4.78, 1.45, 0.0], action: 'roller', pose: 'stand', carry: 'insulation', label: 'Utfører 3-trinns fuge østvindu 1. etg', doneBadge: '+1 Tett fuge ✓' },
          ]),
          ...buildSeries(0.64, 0.8, [
            { standPos: [-1.2, -0.45, 4.38], workPos: [-1.2, 0.08, 3.89], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Legger EPDM terskelmembran & bæreklosser (HC)' },
            { standPos: [-1.2, -0.45, 4.38], workPos: [-1.2, 1.15, 3.89], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn ytterdør-karm & lodder med vater' },
            { standPos: [-1.45, -0.45, 4.38], workPos: [-1.68, 1.15, 3.89], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur 6× 7,5×112 karmskruer i hengselside & låsside', doneBadge: '+6 Karmskruer ✓' },
            { standPos: [-1.2, -0.45, 4.38], workPos: [-1.2, 0.95, 3.89], action: 'drill', pose: 'stand', carry: 'none', label: 'Henger opp dørblad & tetter bunnfuge (≤ 25 mm)', doneBadge: '+1 Ytterdør ✓' },
          ]),
          ...buildSeries(0.8, 1.0, [
            { standPos: [1.6, -0.45, 4.38], workPos: [1.6, 0.85, 3.98], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur 15° alu vannbrett & omramming #1', doneBadge: '+1 Vannbrett ✓' },
            { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 0.85, 3.98], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur 15° vannbrett & overbeslag #2', doneBadge: '+1 Beslag ✓' },
            { standPos: [5.22, -0.45, 0.0], workPos: [4.86, 0.85, 0.0], action: 'drill', pose: 'stand', carry: 'screw', label: 'Monterer vannbrett & omramming østvindu', doneBadge: '+1 Beslag ✓' },
          ]),
        ];
      } else if (workerIdx === 1) {
        track = [
          ...buildSeries(0.0, 0.22, [
            { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.05, -3.88], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger 2 bæreklosser & vater (kjøkkenvindu)' },
            { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.55, -3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Løfter & vipper inn kjøkkenvindu på klossene' },
            { standPos: [2.0, -0.45, -4.38], workPos: [1.6, 1.75, -3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder kjøkkenvindu i vater' },
            { standPos: [1.45, -0.45, -4.38], workPos: [1.25, 1.55, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer kjøkkenvindu' },
            { standPos: [2.55, -0.45, -4.38], workPos: [2.75, 1.55, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Vindu i lodd ✓' },
          ]),
          ...buildSeries(0.22, 0.44, [
            { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.32, -3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Legger 2 bæreklosser & vater (badvindu)' },
            { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.7, -3.88], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn baderomsvindu (bunnkant først)' },
            { standPos: [-3.1, -0.45, -4.38], workPos: [-3.1, 1.85, -3.88], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder baderomsvindu i vater' },
            { standPos: [-3.35, -0.45, -4.38], workPos: [-3.45, 1.7, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer badvindu' },
            { standPos: [-2.85, -0.45, -4.38], workPos: [-2.75, 1.7, -3.88], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Vindu i lodd ✓' },
          ]),
          ...buildSeries(0.44, 0.64, [
            { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.55, -3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Utfører 3-trinns fuge på bakvinduer', doneBadge: '+1 3-trinns ✓' },
            { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.45, 3.9], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Dytter mineralull & teiper stuevindu #2', doneBadge: '+1 3-trinns ✓' },
          ]),
          ...buildSeries(0.64, 0.8, [
            { standPos: [-0.7, -0.45, 4.38], workPos: [-1.2, 1.1, 3.9], action: 'roller', pose: 'stand', carry: 'insulation', label: 'Tetter karmfuge rundt ytterdør lufttett' },
          ]),
          ...buildSeries(0.8, 1.0, [
            { standPos: [2.0, -0.45, -4.38], workPos: [2.0, 1.0, -3.98], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Monterer vannbrett & omramming bakvegg', doneBadge: '+1 Omramming ✓' },
            { standPos: [3.4, -0.45, 4.38], workPos: [3.4, 1.65, 3.98], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Ferdigstiller hvit omramming front', doneBadge: '+1 Ferdig ✓' },
          ]),
        ];
      } else {
        // Henrik works solidly on 2nd-floor subfloor installing BOTH 2nd-floor gable escape windows!
        track = [
          ...buildSeries(0.0, 0.22, [
            { standPos: [4.22, 2.8, 0.0], workPos: [4.78, 3.55, 0.0], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger bæreklosser & vater (rømningsvindu øst)' },
            { standPos: [4.22, 2.8, 0.0], workPos: [4.78, 4.09, 0.0], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn 2. etg rømningsvindu øst (§ 11-13)' },
            { standPos: [4.22, 2.8, 0.0], workPos: [4.78, 4.3, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (øst)' },
            { standPos: [4.22, 2.8, -0.35], workPos: [4.78, 4.09, -0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer rømningsvindu øst' },
            { standPos: [4.22, 2.8, 0.35], workPos: [4.78, 4.09, 0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Rømningsvindu ✓' },
          ]),
          ...buildSeries(0.22, 0.44, [
            { standPos: [-4.22, 2.8, 0.0], workPos: [-4.78, 3.55, 0.0], action: 'measure', pose: 'kneel', carry: 'none', label: 'Legger bæreklosser & vater (rømningsvindu vest)' },
            { standPos: [-4.22, 2.8, 0.0], workPos: [-4.78, 4.09, 0.0], action: 'measure', pose: 'stand', carry: 'window', label: 'Vipper inn 2. etg rømningsvindu vest (§ 11-13)' },
            { standPos: [-4.22, 2.8, 0.0], workPos: [-4.78, 4.3, 0.0], action: 'measure', pose: 'stand', carry: 'none', label: 'Kiler opp & lodder karm med vater (vest)' },
            { standPos: [-4.22, 2.8, -0.35], workPos: [-4.78, 4.09, -0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur venstre karmskruer rømningsvindu vest' },
            { standPos: [-4.22, 2.8, 0.35], workPos: [-4.78, 4.09, 0.5], action: 'drill', pose: 'stand', carry: 'screw', label: 'Skrur høyre karmskruer & fjerner kiler', doneBadge: '+1 Rømningsvindu ✓' },
          ]),
          ...buildSeries(0.44, 0.8, [
            { standPos: [-4.22, 2.8, 0.0], workPos: [-4.72, 4.09, 0.0], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Utfører 3-trinns fuge på vestvindu 2. etg', doneBadge: '+1 Tett fuge ✓' },
            { standPos: [4.22, 2.8, 0.0], workPos: [4.72, 4.09, 0.0], action: 'roller', pose: 'stand', carry: 'insulation', label: 'Dytter & teiper rundt østvindu 2. etg', doneBadge: '+1 Tett fuge ✓' },
          ]),
          ...buildSeries(0.8, 1.0, [
            { standPos: [4.22, 2.8, 0.0], workPos: [4.75, 3.55, 0.0], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Monterer vannbrett & foring øst 2. etg', doneBadge: '+1 Beslag ✓' },
            { standPos: [-4.22, 2.8, 0.0], workPos: [-4.75, 3.55, 0.0], action: 'hammer', pose: 'stand', carry: 'batten', label: 'Monterer vannbrett & foring vest 2. etg', doneBadge: '+1 Beslag ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 12: 200+350mm ull -> PE-dampsperre -> 48×48 installasjonssjikt
    // =========================================================================
    case 12:
      if (workerIdx === 0) {
        // Lars presses 565×1200 mm Rockwool batts bay-by-bay (bottom batt kneeling -> upper batt standing) along East, Front Right & Back Right!
        track = [
          ...buildSeries(0.0, 0.48, [
            { standPos: [4.05, 0.0, 3.0], workPos: [4.66, 0.65, 3.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre 565×1200 ullmatte øst #1' },
            { standPos: [4.05, 0.0, 2.1], workPos: [4.66, 1.85, 2.1], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre 565×1200 ullmatte øst #2', doneBadge: '+1 Ullmatte ✓' },
            { standPos: [4.05, 0.0, -1.5], workPos: [4.66, 0.65, -1.5], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre 200 mm ullmatte øst-nord' },
            { standPos: [4.05, 0.0, -2.7], workPos: [4.66, 1.85, -2.7], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre 200 mm ullmatte øst-nord', doneBadge: '+1 Ullmatte ✓' },
            { standPos: [0.25, 0.0, 3.15], workPos: [0.25, 1.25, 3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Tilpasser 200 mm ullmatte front cc 600', doneBadge: '+1 Ullmatte ✓' },
            { standPos: [2.5, 0.0, 3.15], workPos: [2.5, 1.25, 3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser ullmatte mellom stuevinduene' },
            { standPos: [0.0, 0.0, -3.15], workPos: [0.0, 0.65, -3.76], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre ullmatte nordvegg cc 600' },
            { standPos: [3.4, 0.0, -3.15], workPos: [3.4, 1.85, -3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre ullmatte nordvegg (friksjonspassning)', doneBadge: '+1 Ullmatte ✓' },
          ]),
          ...buildSeries(0.48, 0.74, [
            { standPos: [4.0, 0.0, 2.2], workPos: [4.56, 1.35, 2.2], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Stifter & teiper 0,15 mm PE-folie + klemlist', doneBadge: '+1 Dampsperre ✓' },
            { standPos: [4.0, 0.0, -2.0], workPos: [4.56, 1.35, -2.0], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Monterer dampsperre-mansjetter & klemmer skjøt' },
          ]),
          ...buildSeries(0.74, 1.0, [
            { standPos: [3.95, 0.0, 2.2], workPos: [4.52, 0.6, 2.2], action: 'drill', pose: 'kneel', carry: 'batten', label: 'Skrur 48×48 utlekting rad 1', doneBadge: '+1 Sjikt ✓' },
            { standPos: [3.95, 0.0, 2.2], workPos: [4.52, 1.2, 2.2], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur 48×48 utlekting rad 2', doneBadge: '+1 Sjikt ✓' },
            { standPos: [3.95, 0.0, 2.2], workPos: [4.52, 1.8, 2.2], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 utlekting rad 3 + 50 mm kryssull', doneBadge: '+1 Sjikt ✓' },
          ]),
        ];
      } else if (workerIdx === 1) {
        // Eirik works bay-by-bay in West dry living/hallway zone (z > -1.0, never crossing solid bathroom wall at z = -1.2!)
        track = [
          ...buildSeries(0.0, 0.48, [
            { standPos: [-4.0, 0.0, 3.0], workPos: [-4.66, 0.65, 3.0], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre 565×1200 ullmatte vest #1' },
            { standPos: [-4.0, 0.0, 2.1], workPos: [-4.66, 1.85, 2.1], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre 565×1200 ullmatte vest #2', doneBadge: '+1 Ullmatte ✓' },
            { standPos: [-4.0, 0.0, 0.9], workPos: [-4.66, 0.65, 0.9], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre ullmatte vest #3 (cc 600)' },
            { standPos: [-4.0, 0.0, -0.3], workPos: [-4.66, 1.85, -0.3], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre ullmatte vest #4', doneBadge: '+1 Ullmatte ✓' },
            { standPos: [-3.8, 0.0, 3.15], workPos: [-3.8, 0.65, 3.76], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser nedre ullmatte sør-vest front' },
            { standPos: [-2.6, 0.0, 3.15], workPos: [-2.6, 1.85, 3.76], action: 'trowel', pose: 'stand', carry: 'insulation', label: 'Presser øvre ullmatte sør-vest (kuldebrofri)', doneBadge: '+1 Ullmatte ✓' },
          ]),
          ...buildSeries(0.48, 0.74, [
            { standPos: [-3.95, 0.0, 1.2], workPos: [-4.56, 1.35, 1.2], action: 'trowel', pose: 'stand', carry: 'membrane', label: 'Teiper PE-dampsperre vest (sløyfes i bad!)' },
          ]),
          ...buildSeries(0.74, 1.0, [
            { standPos: [-3.95, 0.0, 1.0], workPos: [-4.52, 1.2, 1.0], action: 'drill', pose: 'stand', carry: 'batten', label: 'Monterer 48×48 sjikt + 50 mm kryssull' },
          ]),
        ];
      } else {
        // Henrik stays 100% on SOLID 2nd-floor subfloor (X >= 0.0 or Z <= -1.2 — NEVER over stairwell opening X∈[-4.4..-1.1], Z∈[0.35..2.55]!)
        track = [
          ...buildSeries(0.0, 0.48, [
            { standPos: [2.4, 2.8, -2.85], workPos: [2.4, 4.9, -2.9], action: 'hammer', pose: 'reach', carry: 'board', label: 'Monterer stive vindavledere ved takfot (luftespalte)', doneBadge: '+1 Vindavleder ✓' },
            { standPos: [3.2, 2.8, -2.95], workPos: [3.2, 3.5, -3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg nord øst' },
            { standPos: [-1.8, 2.8, -2.95], workPos: [-1.8, 3.5, -3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg nord vest', doneBadge: '+1 Knevegg ✓' },
            { standPos: [2.6, 2.8, 2.95], workPos: [2.6, 3.5, 3.74], action: 'trowel', pose: 'kneel', carry: 'insulation', label: 'Presser 200 mm ullmatter knevegg sør' },
            { standPos: [2.2, 2.8, -2.4], workPos: [2.2, 4.85, -2.8], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Presser 250 mm ull fag for fag i 34° skråtak nord', doneBadge: '+1 Skråtak ✓' },
            { standPos: [2.2, 2.8, 2.4], workPos: [2.2, 4.85, 2.8], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Presser 250 mm ull fag for fag i 34° skråtak sør' },
            { standPos: [1.4, 2.8, -1.6], workPos: [1.4, 5.6, 0.0], action: 'trowel', pose: 'reach', carry: 'insulation', label: 'Legger 350 mm loftull i 2 forbandte lag + gangbro', doneBadge: '+1 350 mm Loft ✓' },
          ]),
          ...buildSeries(0.48, 0.74, [
            { standPos: [0.4, 2.8, -2.5], workPos: [0.4, 4.8, -2.7], action: 'trowel', pose: 'reach', carry: 'membrane', label: 'Stifter & teiper 2. etg PE-dampsperre', doneBadge: '+1 Dampsperre ✓' },
          ]),
          ...buildSeries(0.74, 1.0, [
            { standPos: [1.8, 2.8, -2.6], workPos: [1.8, 5.39, 0.0], action: 'drill', pose: 'reach', carry: 'batten', label: 'Skrur 48×48 himlingslekter cc 600 (2. etg)', doneBadge: '+1 Sjikt ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 13: Aggregat/skap -> Spirokanaler -> PEX, K-rør & Røykvarslere
    // =========================================================================
    case 13:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.3, [
            { standPos: [-1.1, 0.0, -2.4], workPos: [-1.1, 1.85, -3.15], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer balansert ventilasjonsaggregat', doneBadge: '+1 Aggregat ✓' },
            { standPos: [-1.45, 0.0, -2.6], workPos: [-1.66, 0.8, -3.22], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Monterer 200 L varmtvannsbereder & sluk', doneBadge: '+1 Bereder ✓' },
            { standPos: [-1.45, 0.0, -2.5], workPos: [-2.05, 1.3, -2.5], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Kobler rør-i-rør fordelerskap', doneBadge: '+1 Fordeler ✓' },
            { standPos: [-1.45, 0.0, -2.5], workPos: [-2.05, 0.35, -2.5], action: 'measure', pose: 'kneel', carry: 'pipe', label: 'Monterer & kontrollerer fordelerskap-overløp til sluk', doneBadge: '+1 Overløp ✓' },
          ]),
          ...buildSeries(0.3, 0.65, [
            { standPos: [-1.1, 0.0, -2.4], workPos: [-1.1, 2.65, -3.15], action: 'pipe', pose: 'reach', carry: 'pipe', label: 'Monterer lydfeller & hovedkanaler' },
            { standPos: [-1.45, 0.0, -2.45], workPos: [-1.6, 2.64, -3.12], action: 'pipe', pose: 'reach', carry: 'insulation', label: 'Isolerer friskluftinntak (50 mm kondens)', doneBadge: '+1 Inntak ✓' },
            { standPos: [2.2, 0.0, -1.6], workPos: [2.2, 2.6, -1.8], action: 'pipe', pose: 'reach', carry: 'pipe', label: 'Henger opp Ø160 spiro tilluft & ventiler', doneBadge: '+1 Spiro ✓' },
            { standPos: [2.2, 2.8, -0.6], workPos: [2.2, 5.25, -0.4], action: 'pipe', pose: 'reach', carry: 'pipe', label: 'Monterer 2. etg tilluftsventiler i soverom & loftstue', doneBadge: '+1 2.etg Ventiler ✓' },
          ]),
          ...buildSeries(0.65, 1.0, [
            { standPos: [-1.45, 0.0, -2.5], workPos: [-2.05, 0.9, -2.5], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Trekker & trykktester PEX rør-i-rør (10 bar)', doneBadge: '+1 Trykk OK ✓' },
            { standPos: [-5.45, -0.45, -2.2], workPos: [-5.14, 0.68, -2.45], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Monterer luft-til-vann varmepumpe & utekran', doneBadge: '+1 Varmepumpe ✓' },
          ]),
        ];
      } else {
        track = [
          ...buildSeries(0.0, 0.35, [
            { standPos: [-0.35, 0.0, -2.9], workPos: [-0.35, 1.45, -3.55], action: 'drill', pose: 'stand', carry: 'board', label: 'Kobler NEK 400 sikringsskap' },
          ]),
          ...buildSeries(0.35, 0.72, [
            { standPos: [-0.35, 0.0, -2.9], workPos: [-0.35, 2.05, -3.55], action: 'pipe', pose: 'reach', carry: 'pipe', label: 'Trekker K-rør & ELKO-bokser i 48 mm sjikt', doneBadge: '+1 K-rør ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [0.2, 0.0, 1.0], workPos: [0.2, 2.48, 1.0], action: 'measure', pose: 'reach', carry: 'none', label: 'Kobler 230V seriekoblet røykvarsler', doneBadge: '+1 Varsler ✓' },
            { standPos: [-5.35, -0.45, 2.85], workPos: [-4.94, 1.32, 2.85], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer 22 kW elbillader på vestvegg', doneBadge: '+1 Elbillader ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 14: Våtrom i eksakt BVN-kronologi:
    // 14.1 Våtromsplater & 1:50 fallstøp ->
    // 14.2 Slukmansjett, hjørnebånd & 2× smøremembran ->
    // 14.3 Gulv-/veggflis, slukrist & våtromssilikon ->
    // 14.4 Dusjglass, termostatdusj, servant & vegghengt WC
    // =========================================================================
    case 14:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.22, [
            { standPos: [-3.9, 0.02, -2.2], workPos: [-4.48, 1.2, -2.2], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur 12,5 mm grønn våtromsgips', doneBadge: '+1 Våtromsplate ✓' },
            { standPos: [-3.25, 0.02, -2.45], workPos: [-3.75, 0.03, -2.95], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Trekker 1:50 fallsparkel mot sluk', doneBadge: '+1 Fall 1:50 ✓' },
          ]),
          ...buildSeries(0.22, 0.34, [
            { standPos: [-3.25, 0.03, -2.45], workPos: [-3.75, 0.04, -2.95], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Klemmer slukmansjett m/klemring', doneBadge: '+1 Mansjett ✓' },
            { standPos: [-3.9, 0.03, -2.95], workPos: [-4.46, 0.08, -3.54], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Bakter hjørnebånd & rørmansjetter', doneBadge: '+1 Hjørnebånd ✓' },
          ]),
          ...buildSeries(0.34, 0.48, [
            { standPos: [-3.0, 0.04, -2.1], workPos: [-3.3, 0.04, -2.5], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Ruller 2 strøk smøremembran gulv' },
            { standPos: [-3.85, 0.04, -2.45], workPos: [-4.47, 1.2, -2.45], action: 'roller', pose: 'stand', carry: 'membrane', label: 'Forsegler våtsone-vegger (≥1,5 kg/m²)', doneBadge: '+1 Membran ✓' },
          ]),
          ...buildSeries(0.48, 0.667, [
            { standPos: [-3.85, 0.06, -2.7], workPos: [-4.46, 0.8, -2.7], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Legger 60×60 veggflis vest (nedre)', doneBadge: '+1 Flis ✓' },
            { standPos: [-3.85, 0.06, -2.0], workPos: [-4.46, 1.8, -2.0], action: 'trowel', pose: 'reach', carry: 'tile', label: 'Legger 60×60 veggflis vest (øvre)', doneBadge: '+1 Flis ✓' },
            { standPos: [-3.1, 0.06, -2.95], workPos: [-3.1, 1.5, -3.55], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Flislegger nordvegg & vindussmyg', doneBadge: '+1 Flis ✓' },
            { standPos: [-2.65, 0.06, -2.4], workPos: [-2.07, 1.2, -2.4], action: 'trowel', pose: 'stand', carry: 'tile', label: 'Legger 60×60 veggflis østvegg', doneBadge: '+1 Flis ✓' },
            { standPos: [-3.6, 0.06, -2.65], workPos: [-4.18, 0.05, -3.28], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger 60×60 gulvflis rad 1 (NV)', doneBadge: '+1 Flis ✓' },
            { standPos: [-2.8, 0.06, -2.65], workPos: [-2.68, 0.05, -3.28], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger 60×60 gulvflis rad 2 (NØ)', doneBadge: '+1 Flis ✓' },
            { standPos: [-3.2, 0.06, -2.0], workPos: [-3.58, 0.05, -2.7], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Tilpasser gulvflis rundt sluk (1:50)', doneBadge: '+1 Flis ✓' },
            { standPos: [-2.65, 0.06, -2.1], workPos: [-2.38, 0.05, -1.56], action: 'trowel', pose: 'kneel', carry: 'tile', label: 'Legger gulvflis mot terskel & slukrist', doneBadge: '+1 Flis ✓' },
          ]),
          ...buildSeries(0.667, 0.76, [
            { standPos: [-3.85, 0.06, -2.95], workPos: [-4.45, 0.07, -3.53], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Fuger hjørner med våtromssilikon', doneBadge: '+1 Silikon ✓' },
          ]),
          ...buildSeries(0.76, 1.0, [
            { standPos: [-2.6, 0.06, -2.55], workPos: [-2.5, 0.85, -3.28], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer eik baderomsmøbel & LED-speil', doneBadge: '+1 Innredning ✓' },
          ]),
        ];
      } else {
        // Rørlegger Håkon stages in the hallway / technical room while tiler works inside the small bathroom (0.00..0.76),
        // then enters cleanly at 0.76..1.00 on the West side (>1.3 m clear of Marius at the East vanity) — ZERO doorway collisions!
        track = [
          ...buildSeries(0.0, 0.22, [
            { standPos: [-2.85, 0.02, -0.45], workPos: [-3.75, 0.03, -2.95], action: 'measure', pose: 'stand', carry: 'none', label: 'Kontrollerer sluk i vater & 25 mm oppkant fra dør' },
          ]),
          ...buildSeries(0.22, 0.48, [
            { standPos: [-1.45, 0.02, -1.75], workPos: [-2.05, 1.3, -2.5], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Trykktester rør-i-rør & fordelerskap i teknisk rom' },
          ]),
          ...buildSeries(0.48, 0.76, [
            { standPos: [-2.55, 0.02, -0.45], workPos: [-2.9, 0.85, -1.2], action: 'measure', pose: 'stand', carry: 'pipe', label: 'Klargjør dusjarmatur & vegghengt WC i gang' },
          ]),
          ...buildSeries(0.76, 1.0, [
            { standPos: [-3.65, 0.06, -1.75], workPos: [-4.15, 0.46, -1.62], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Monterer vegghengt WC & trykkplate', doneBadge: '+1 WC ✓' },
            { standPos: [-3.75, 0.06, -2.75], workPos: [-3.75, 1.12, -3.48], action: 'pipe', pose: 'stand', carry: 'pipe', label: 'Monterer termostatdusj & 8 mm dusjglass', doneBadge: '+1 Dusj ✓' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 15: Gips (0.00..0.16) -> Ullpapp & Parkett (0.16..0.28) -> Kjøkken (0.28..0.42)
    //          -> Pipe/ovn (0.42..0.55) -> Trappevanger (0.55..0.63) -> 15 Eiketrinn (0.63..0.80) -> Spiler/håndløpere (0.80..1.00)
    // =========================================================================
    case 15:
      if (workerIdx === 0) {
        const treadSamples = [0, 2, 4, 6, 8, 10, 12, 14];
        track = [
          ...buildSeries(0.0, 0.16, [
            { standPos: [3.2, 0.02, 1.2], workPos: [4.48, 1.35, 1.2], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur 12,5 mm gipsplater på vegg & himling', doneBadge: '+1 Gips ✓' },
            { standPos: [1.6, 0.02, -2.2], workPos: [1.6, 2.52, -2.2], action: 'drill', pose: 'reach', carry: 'gypsum', label: 'Monterer himlingsgips & LED-downlights', doneBadge: '+1 Himling ✓' },
          ]),
          ...buildSeries(0.16, 0.28, [
            { standPos: [1.2, 0.02, 1.6], workPos: [1.2, 0.02, 1.0], action: 'roller', pose: 'kneel', carry: 'membrane', label: 'Ruller ut ullpapp / trinnlydmatte' },
            { standPos: [0.8, 0.02, 1.4], workPos: [0.8, 0.02, 0.8], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Klikker 14 mm eikeparkett & fotlist', doneBadge: '+1 Parkett ✓' },
          ]),
          ...buildSeries(0.28, 0.42, [
            { standPos: [2.2, 0.02, -2.5], workPos: [2.65, 0.85, -3.28], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer skandinavisk kjøkkenbenk & høyskap', doneBadge: '+1 Kjøkken ✓' },
            { standPos: [3.1, 0.02, -2.5], workPos: [3.37, 1.65, -3.28], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer ventilator, komfyrvakt & benkeplate', doneBadge: '+1 Komfyrvakt ✓' },
          ]),
          ...buildSeries(0.42, 0.55, [
            { standPos: [-1.1, 0.02, 1.4], workPos: [-1.8, 0.8, 1.4], action: 'measure', pose: 'stand', carry: 'none', label: 'Måler opp trappeløp (§ 12-14)' },
          ]),
          ...buildSeries(0.55, 0.63, [
            { standPos: [-1.4, 0.02, 2.38], workPos: [-2.0, 1.1, 1.9], action: 'drill', pose: 'stand', carry: 'beam', label: 'Bolter eik trappevanger til dekke', doneBadge: '+1 Vange ✓' },
          ]),
          ...buildSeries(
            0.63,
            0.8,
            treadSamples.map((ti) => ({
              // Lower treads from 1st-floor parquet, middle treads from fixed 0.78 m carpenter trestle, top treads from 2nd-floor landing!
              standPos:
                ti >= 12
                  ? ([-3.85, 2.81, 1.4] as [number, number, number])
                  : ([-1.35 - ti * 0.155, ti >= 6 ? 0.78 : 0.02, 2.38] as [number, number, number]),
              workPos: [-1.35 - ti * 0.155, 0.1 + ti * 0.18, 1.4] as [number, number, number],
              action: 'drill' as WorkerAction,
              pose: ti >= 6 && ti < 12 ? ('reach' as DynamicWorkerPose) : ('stand' as DynamicWorkerPose),
              carry: 'tread' as CarriedMaterialType,
              label: `Monterer eik trappetrinn #${ti + 1}/15`,
              doneBadge: `+1 Trinn #${ti + 1} ✓`,
            }))
          ),
          ...buildSeries(0.8, 1.0, [
            { standPos: [-1.6, 0.02, 2.38], workPos: [-1.6, 1.1, 1.9], action: 'drill', pose: 'stand', carry: 'batten', label: 'Skrur barnesikrede spiler ≤ 100 mm', doneBadge: '+1 Spiler ✓' },
            { standPos: [-2.4, 2.81, -0.05], workPos: [-2.4, 3.78, 0.42], action: 'drill', pose: 'stand', carry: 'beam', label: 'Fester gallerirekkverk & håndløper 2. etg', doneBadge: '+1 Rekkverk ✓' },
          ]),
        ];
      } else if (workerIdx === 1) {
        track = [
          ...buildSeries(0.0, 0.16, [
            { standPos: [1.9, 0.02, -1.2], workPos: [1.2, 1.2, -0.6], action: 'trowel', pose: 'stand', carry: 'gypsum', label: 'Murer 100 mm brannmur & R30 branngips (§ 11-8)' },
          ]),
          ...buildSeries(0.16, 0.42, [
            { standPos: [1.9, 0.02, -1.2], workPos: [1.2, 1.5, -0.6], action: 'measure', pose: 'stand', carry: 'none', label: 'Klargjør brannmur, friskluftkanal & pipegjennomføring' },
          ]),
          ...buildSeries(0.42, 0.55, [
            { standPos: [1.9, 0.02, -1.2], workPos: [1.5, 0.55, -0.6], action: 'trowel', pose: 'kneel', carry: 'board', label: 'Setter elementpipe, vedovn & gnistplate', doneBadge: '+1 Ildsted ✓' },
          ]),
          ...buildSeries(0.55, 1.0, [
            { standPos: [1.9, 0.02, -1.2], workPos: [1.65, 0.58, -0.6], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer ≥300 mm gnistplate & tilluft' },
          ]),
        ];
      } else {
        // Henrik works solidly in 2nd floor installing sloped drywall (0.00..0.16), ullpapp & parquet (0.16..0.28), bedroom furnishings!
        track = [
          ...buildSeries(0.0, 0.16, [
            { standPos: [-1.8, 2.81, -1.2], workPos: [-1.8, 4.4, -2.5], action: 'drill', pose: 'stand', carry: 'gypsum', label: 'Skrur 34° skrågips & skillevegg 2. etg', doneBadge: '+1 Gips 2.etg ✓' },
          ]),
          ...buildSeries(0.16, 0.28, [
            { standPos: [1.6, 2.81, -0.8], workPos: [1.6, 2.82, -1.4], action: 'hammer', pose: 'kneel', carry: 'parquet', label: 'Legger ullpapp & 14 mm eikeparkett 2. etg', doneBadge: '+1 Parkett 2.etg ✓' },
          ]),
          ...buildSeries(0.28, 0.72, [
            { standPos: [1.6, 2.81, 0.6], workPos: [2.5, 3.2, -1.4], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer garderobeskap & soverom 2. etg', doneBadge: '+1 Soverom ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [-2.0, 2.81, -0.8], workPos: [-2.8, 3.2, -1.5], action: 'measure', pose: 'stand', carry: 'none', label: 'Ferdigstiller loftstue & loftsluke' },
          ]),
        ];
      }
      break;

    // =========================================================================
    // STEG 16: Rampe 1:15 & Terrasse -> Blower Door -> Ø1500 snusirkler & FDV
    // =========================================================================
    default:
      if (workerIdx === 0) {
        track = [
          ...buildSeries(0.0, 0.4, [
            { standPos: [-1.2, -0.38, 6.2], workPos: [-1.2, -0.15, 5.4], action: 'trowel', pose: 'stand', carry: 'none', label: 'Støper 1:15 HC-rampe, heller & inngangsparti', doneBadge: '+1 HC-Rampe ✓' },
          ]),
          ...buildSeries(0.4, 0.72, [
            { standPos: [-1.2, 0.0, 4.72], workPos: [-1.2, 0.9, 3.92], action: 'inspect', pose: 'stand', carry: 'none', label: 'Kjører Blower Door trykktest (50 Pa)', doneBadge: '0,48 h⁻¹ OK ✓' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [-0.72, 0.0, 4.82], workPos: [-1.2, 1.05, 3.92], action: 'inspect', pose: 'stand', carry: 'none', label: 'Signerer uavhengig kontroll & FDV', doneBadge: 'FERDIGATTEST ✓' },
          ]),
        ];
      } else if (workerIdx === 1) {
        track = [
          ...buildSeries(0.0, 0.72, [
            { standPos: [-0.3, 0.03, 2.15], workPos: [-1.2, 0.04, 2.15], action: 'measure', pose: 'stand', carry: 'none', label: 'Måler Ø 1500 mm snusirkel gang (§ 12-2)' },
          ]),
          ...buildSeries(0.72, 1.0, [
            { standPos: [-1.8, 0.03, 2.15], workPos: [-1.2, 0.04, 2.15], action: 'inspect', pose: 'stand', carry: 'none', label: 'Verifiserer tilgjengelig boenhet OK!' },
          ]),
        ];
      } else {
        // Lars builds the East impregnated timber terrace, railing, planter & exterior carpentry!
        track = [
          ...buildSeries(0.0, 0.4, [
            { standPos: [5.4, -0.38, 1.8], workPos: [6.18, -0.08, 0.6], action: 'drill', pose: 'stand', carry: 'timber', label: 'Bygger øst-terrasse (28×120) & rekkverk', doneBadge: '+1 Terrasse ✓' },
            { standPos: [5.4, -0.38, -1.6], workPos: [6.18, 0.3, -2.0], action: 'hammer', pose: 'stand', carry: 'timber', label: 'Ferdigstiller terrassetrapp & utomhus', doneBadge: '+1 Utomhus ✓' },
          ]),
          ...buildSeries(0.4, 1.0, [
            { standPos: [5.65, -0.04, 1.4], workPos: [6.18, 0.2, 0.0], action: 'inspect', pose: 'stand', carry: 'none', label: 'Sjekker overleveringsklar terrasse & vedstabel' },
          ]),
        ];
      }
      break;
  }

  TRACK_CACHE.set(key, track);
  return track;
}
