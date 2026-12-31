import { WorkerAction } from './workerAssignments';
import { getFramingStepTrack } from './tracks/framingWoodTracks';
import { getEnvelopeStepTrack } from './tracks/envelopeWoodTracks';
import { getInteriorStepTrack } from './tracks/interiorWoodTracks';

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
  | 'eps'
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

const TRACK_CACHE = new Map<string, PieceChoreographySegment[]>();

/**
 * Returns the exact 1:1 piece-by-piece world-space choreography track for a House Mode worker across all 16 steps!
 * Every single piece of timber, batten, board, parquet plank, roof tile, stud, joist, and stair component
 * is carried in from the site stack and placed/fastened by hand with zero shortcuts.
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
    case 1:
    case 3:
    case 4:
    case 5:
    case 6:
    case 7:
    case 8:
      track = getFramingStepTrack(step, workerIdx);
      break;

    // =========================================================================
    // STEG 2: 28 L-element ringmur (tung bæring!) -> Knotteplast ->
    //         44 EPS/XPS plater (lett bæring!) -> Radonbrønn -> Radonsperre & 12 topp-EPS
    // =========================================================================
    case 2: {
      const ringmurBlocks: [number, number, number][] = [
        ...Array.from({ length: 8 }, (_, i) => [Number((-4.94 + (i + 0.5) * 1.235).toFixed(2)), -0.225, 3.92] as [number, number, number]),
        ...Array.from({ length: 6 }, (_, i) => [4.87, -0.225, Number((3.85 - (i + 0.5) * (7.7 / 6)).toFixed(2))] as [number, number, number]),
        ...Array.from({ length: 8 }, (_, i) => [Number((4.94 - (i + 0.5) * 1.235).toFixed(2)), -0.225, -3.92] as [number, number, number]),
        ...Array.from({ length: 6 }, (_, i) => [-4.87, -0.225, Number((-3.85 + (i + 0.5) * (7.7 / 6)).toFixed(2))] as [number, number, number]),
      ];
      const buildEpsGrid = (y: number, staggerOffset: boolean): [number, number, number][] => {
        const boards: [number, number, number][] = [];
        const pitchX = 8.92 / 4;
        const pitchZ = 7.02 / 3;
        for (let r = 0; r < 3; r++) {
          const z = Number((-7.02 / 2 + (r + 0.5) * pitchZ).toFixed(2));
          for (let c = 0; c < 4; c++) {
            const reverse = staggerOffset ? r % 2 === 0 : r % 2 === 1;
            const col = reverse ? 3 - c : c;
            const x = Number((-8.92 / 2 + (col + 0.5) * pitchX).toFixed(2));
            boards.push([x, y, z]);
          }
        }
        return boards;
      };
      const edgeEps: [number, number, number][] = [
        [-2.4, -0.4, 3.68],
        [2.4, -0.4, 3.68],
        [4.62, -0.4, 1.76],
        [4.62, -0.4, -1.76],
        [2.4, -0.4, -3.68],
        [-2.4, -0.4, -3.68],
        [-4.62, -0.4, -1.76],
        [-4.62, -0.4, 1.76],
      ];
      const epsBot = buildEpsGrid(-0.4, false);
      const epsL1 = buildEpsGrid(-0.25, true);
      const epsL2 = buildEpsGrid(-0.12, false);
      const frostPos: [number, number, number][] = [
        [-2.48, -0.43, 4.35],
        [2.48, -0.43, 4.35],
        [5.3, -0.43, 2.0],
        [5.3, -0.43, -2.0],
        [2.48, -0.43, -4.35],
        [-2.48, -0.43, -4.35],
        [-5.3, -0.43, -2.0],
        [-5.3, -0.43, 2.0],
        [5.35, -0.415, 4.4],
        [-5.35, -0.415, 4.4],
        [5.35, -0.415, -4.4],
        [-5.35, -0.415, -4.4],
      ];

      const standNearBlock = (p: [number, number, number]): [number, number, number] => [
        Math.abs(p[0]) > 4.2 ? p[0] - Math.sign(p[0]) * 0.58 : p[0],
        -0.44,
        Math.abs(p[2]) > 3.3 ? p[2] - Math.sign(p[2]) * 0.58 : p[2],
      ];

      if (workerIdx === 0) {
        // Sindre: 14 heavy South+East L-elements -> 2 knotteplast walls -> 22 feather-light white EPS/XPS boards -> radon rolls & tapes -> 6 top EPS boards!
        track = [
          ...buildSeries(
            0.0,
            0.28,
            ringmurBlocks.slice(0, 14).map((p, i) => ({
              standPos: standNearBlock(p),
              workPos: p,
              action: 'hammer' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'block' as CarriedMaterialType,
              label: `Setter L-element #${i + 1}/28 (${i < 8 ? 'sør' : 'øst'})`,
              doneBadge: `+1 L-element #${i + 1} ✓`,
            }))
          ),
          ...buildSeries(0.28, 0.34, [
            { standPos: [0.0, -0.45, 4.45], workPos: [0.0, -0.22, 4.0], action: 'hammer', pose: 'kneel', carry: 'membrane', label: 'Ruller ut knotteplast & fester topplist sør', doneBadge: '+1 Knotteplast ✓' },
            { standPos: [5.38, -0.45, 0.0], workPos: [4.95, -0.22, 0.0], action: 'hammer', pose: 'kneel', carry: 'membrane', label: 'Ruller ut knotteplast & fester topplist øst', doneBadge: '+1 Knotteplast ✓' },
          ]),
          ...buildSeries(
            0.34,
            0.41,
            edgeEps.slice(0, 4).map((p, i) => ({
              standPos: [p[0] * 0.86, -0.44, p[2] * 0.84] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 100 mm EPS kant-bunnisolasjon #${i + 1}/8`,
              doneBadge: '+1 EPS kant ✓',
            }))
          ),
          ...buildSeries(
            0.41,
            0.52,
            epsBot.slice(0, 6).map((p, i) => ({
              standPos: [p[0], -0.4, p[2] + 0.42] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 100 mm hvit EPS bunnplate #${i + 1}/12`,
              doneBadge: '+1 EPS 100 ✓',
            }))
          ),
          ...buildSeries(
            0.52,
            0.63,
            epsL1.slice(0, 6).map((p, i) => ({
              standPos: [p[0], -0.25, p[2] + 0.42] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 200 mm EPS i forband #${i + 1}/12`,
              doneBadge: '+1 EPS 200 ✓',
            }))
          ),
          ...buildSeries(
            0.63,
            0.74,
            frostPos.slice(0, 6).map((p, i) => ({
              standPos: [p[0] * 1.03, -0.45, p[2] * 1.03] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger XPS frostsikringsplate #${i + 1}/12`,
              doneBadge: '+1 XPS frost ✓',
            }))
          ),
          ...buildSeries(0.74, 0.78, [
            { standPos: [-1.5, -0.15, -2.5], workPos: [-0.85, -0.25, -3.15], action: 'measure', pose: 'kneel', carry: 'none', label: 'Kontrollerer EPS-utsparing ved radonbrønn' },
          ]),
          ...buildSeries(0.78, 0.84, [
            { standPos: [-3.12, -0.15, -2.4], workPos: [-3.12, -0.15, -1.6], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Ruller ut 0,40 mm blå radonsperre bane #1/3', doneBadge: '+1 Radonduk ✓' },
            { standPos: [0.0, -0.15, 0.4], workPos: [0.0, -0.15, 1.2], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Ruller ut 0,40 mm blå radonsperre bane #2/3', doneBadge: '+1 Radonduk ✓' },
            { standPos: [3.12, -0.15, 2.2], workPos: [3.12, -0.15, 3.0], action: 'trowel', pose: 'kneel', carry: 'membrane', label: 'Ruller ut radonsperre bane #3/3 & oppbrett', doneBadge: '+1 Radonduk ✓' },
          ]),
          ...buildSeries(0.84, 0.9, [
            { standPos: [-2.4, -0.145, 0.5], workPos: [-2.4, -0.147, 0.0], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Klemteiper radonskjøt #1/3 gasstett', doneBadge: '+1 Skjøt ✓' },
            { standPos: [0.0, -0.145, 0.5], workPos: [0.0, -0.147, 0.0], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Klemteiper radonskjøt #2/3 gasstett', doneBadge: '+1 Skjøt ✓' },
            { standPos: [2.4, -0.145, 0.5], workPos: [2.4, -0.147, 0.0], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Klemteiper radonskjøt #3/3 gasstett', doneBadge: '+1 Skjøt ✓' },
          ]),
          ...buildSeries(
            0.9,
            1.0,
            epsL2.slice(0, 6).map((p, i) => ({
              standPos: [p[0], -0.12, p[2] + 0.42] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 50 mm beskyttende topp-EPS #${i + 1}/12`,
              doneBadge: '+1 Topp-EPS ✓',
            }))
          ),
        ];
      } else {
        // Håkon: 14 heavy Back+West L-elements -> 2 knotteplast walls -> 22 light EPS/XPS boards -> Radonbrønn -> 8 pipe collars -> 6 top EPS boards!
        const collarPts: [number, number][] = [
          [-0.85, -3.15],
          [-3.75, -2.95],
          [-4.3, -1.62],
          [-1.05, -2.85],
          [2.65, -3.28],
          [-2.2, -2.5],
          [-0.35, -3.53],
          [-0.25, -3.53],
        ];
        track = [
          ...buildSeries(
            0.0,
            0.28,
            ringmurBlocks.slice(14, 28).map((p, i) => ({
              standPos: standNearBlock(p),
              workPos: p,
              action: 'hammer' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'block' as CarriedMaterialType,
              label: `Setter L-element #${i + 15}/28 (${i < 8 ? 'nord' : 'vest'})`,
              doneBadge: `+1 L-element #${i + 15} ✓`,
            }))
          ),
          ...buildSeries(0.28, 0.34, [
            { standPos: [0.0, -0.45, -4.45], workPos: [0.0, -0.22, -4.0], action: 'hammer', pose: 'kneel', carry: 'membrane', label: 'Ruller ut knotteplast & fester topplist nord', doneBadge: '+1 Knotteplast ✓' },
            { standPos: [-5.38, -0.45, 0.0], workPos: [-4.95, -0.22, 0.0], action: 'hammer', pose: 'kneel', carry: 'membrane', label: 'Ruller ut knotteplast & fester topplist vest', doneBadge: '+1 Knotteplast ✓' },
          ]),
          ...buildSeries(
            0.34,
            0.41,
            edgeEps.slice(4, 8).map((p, i) => ({
              standPos: [p[0] * 0.86, -0.44, p[2] * 0.84] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 100 mm EPS kant-bunnisolasjon #${i + 5}/8`,
              doneBadge: '+1 EPS kant ✓',
            }))
          ),
          ...buildSeries(
            0.41,
            0.52,
            epsBot.slice(6, 12).map((p, i) => ({
              standPos: [p[0], -0.4, p[2] - 0.42] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 100 mm hvit EPS bunnplate #${i + 7}/12`,
              doneBadge: '+1 EPS 100 ✓',
            }))
          ),
          ...buildSeries(
            0.52,
            0.63,
            epsL1.slice(6, 12).map((p, i) => ({
              standPos: [p[0], -0.25, p[2] - 0.42] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 200 mm EPS i forband #${i + 7}/12`,
              doneBadge: '+1 EPS 200 ✓',
            }))
          ),
          ...buildSeries(
            0.63,
            0.74,
            frostPos.slice(6, 12).map((p, i) => ({
              standPos: [p[0] * 1.03, -0.45, p[2] * 1.03] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger XPS frostsikringsplate #${i + 7}/12`,
              doneBadge: '+1 XPS frost ✓',
            }))
          ),
          ...buildSeries(0.74, 0.78, [
            { standPos: [-0.35, -0.15, -2.65], workPos: [-0.85, -0.35, -3.15], action: 'pipe', pose: 'kneel', carry: 'pipe', label: 'Monterer radonbrønn & Ø110 avtrekksrør', doneBadge: '+1 Radonbrønn ✓' },
          ]),
          ...buildSeries(0.78, 0.84, [
            { standPos: [-1.8, -0.15, -2.2], workPos: [-1.8, -0.15, -1.5], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Tilpasser radonsperre rundt rørgjennomføringer' },
            { standPos: [1.6, -0.15, 1.4], workPos: [1.6, -0.15, 2.0], action: 'trowel', pose: 'kneel', carry: 'none', label: 'Bretter opp 140 mm radonsperre mot ringmur' },
          ]),
          ...buildSeries(
            0.84,
            0.9,
            collarPts.map(([cx, cz], ci) => ({
              standPos: [cx + 0.42, -0.145, cz + 0.42] as [number, number, number],
              workPos: [cx, -0.145, cz] as [number, number, number],
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: (ci === 0 ? 'membrane' : 'none') as CarriedMaterialType,
              label: `Forsegler radonmansjett #${ci + 1}/8 rundt oppstikk`,
              doneBadge: '+1 Mansjett ✓',
            }))
          ),
          ...buildSeries(
            0.9,
            1.0,
            epsL2.slice(6, 12).map((p, i) => ({
              standPos: [p[0], -0.12, p[2] - 0.42] as [number, number, number],
              workPos: p,
              action: 'trowel' as WorkerAction,
              pose: 'kneel' as DynamicWorkerPose,
              carry: 'eps' as CarriedMaterialType,
              label: `Legger 50 mm beskyttende topp-EPS #${i + 7}/12`,
              doneBadge: '+1 Topp-EPS ✓',
            }))
          ),
        ];
      }
      break;
    }

    case 9:
    case 10:
    case 11:
      track = getEnvelopeStepTrack(step, workerIdx);
      break;

    case 12:
    case 14:
    case 15:
      track = getInteriorStepTrack(step, workerIdx);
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
            { standPos: [-0.3, -0.45, -4.58], workPos: [-0.3, 1.18, -4.03], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer utvendig NEK 399 tilknytningsskap & målersløyfe', doneBadge: '+1 NEK 399 skap ✓' },
            { standPos: [-0.35, 0.0, -2.9], workPos: [-0.35, 1.45, -3.55], action: 'drill', pose: 'stand', carry: 'board', label: 'Skrur innvendig NEK 400 sikringsskap i 48 mm sjikt', doneBadge: '+1 Sikringsskap ✓' },
            { standPos: [-0.35, 0.0, -2.9], workPos: [-0.35, 0.93, -3.51], action: 'drill', pose: 'kneel', carry: 'bolt', label: 'Kobler hovedjordskinne til 25 mm² Cu ringjord (§ 542)', doneBadge: '+1 Hovedjord ✓' },
            { standPos: [-0.35, 0.0, -2.9], workPos: [-0.35, 1.55, -3.48], action: 'drill', pose: 'stand', carry: 'screw', label: 'Klikker inn jordfeilautomater, overspenningsvern & kursliste', doneBadge: '+1 Vern OK ✓' },
          ]),
          ...buildSeries(0.35, 0.5, [
            { standPos: [-0.45, 0.0, -2.9], workPos: [-0.45, 2.05, -3.55], action: 'pipe', pose: 'reach', carry: 'pipe', label: 'Trekker Ø16 K-rør stammer #1–2 ut fra sikringsskap', doneBadge: '+2 K-rør ✓' },
            { standPos: [-0.25, 0.0, -2.9], workPos: [-0.25, 2.05, -3.55], action: 'pipe', pose: 'reach', carry: 'pipe', label: 'Trekker Ø16 K-rør stammer #3–4 uten å bryte PE-folie', doneBadge: '+2 K-rør ✓' },
          ]),
          ...buildSeries(0.5, 0.72, [
            { standPos: [3.95, 0.0, 2.8], workPos: [4.52, 0.25, 2.8], action: 'drill', pose: 'kneel', carry: 'screw', label: 'Fester dobbel ELKO veggboks & K-rør øst stue (y=0,25 m)', doneBadge: '+1 ELKO-boks ✓' },
            { standPos: [3.95, 0.0, 1.5], workPos: [4.52, 1.05, 1.5], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Fester ELKO bryterboks & trekker PN-ledere øst (y=1,05 m)', doneBadge: '+1 ELKO-boks ✓' },
            { standPos: [-3.95, 0.0, 2.2], workPos: [-4.52, 0.25, 2.2], action: 'drill', pose: 'kneel', carry: 'screw', label: 'Fester ELKO stikkboks i 48 mm påforing vest S (y=0,25 m)', doneBadge: '+1 ELKO-boks ✓' },
            { standPos: [-3.95, 0.0, 0.4], workPos: [-4.52, 1.05, 0.4], action: 'drill', pose: 'stand', carry: 'pipe', label: 'Fester ELKO dimmeboks i 48 mm påforing vest midt (y=1,05 m)', doneBadge: '+4 ELKO-bokser ✓' },
          ]),
          ...buildSeries(0.72, 0.86, [
            { standPos: [0.2, 0.0, 1.0], workPos: [0.2, 2.495, 1.0], action: 'drill', pose: 'reach', carry: 'screw', label: 'Monterer 230V seriekoblet optisk røykvarsler 1. etg (§ 11-12)', doneBadge: '+1 Røykvarsler ✓' },
            { standPos: [0.2, 0.0, 0.4], workPos: [0.2, 2.48, 0.4], action: 'measure', pose: 'reach', carry: 'none', label: 'Megger kurser & tester seriekobling mot 2. etg varslere', doneBadge: '+3 Varslere OK ✓' },
          ]),
          ...buildSeries(0.86, 1.0, [
            { standPos: [-5.45, -0.45, 2.85], workPos: [-4.94, 1.32, 2.85], action: 'drill', pose: 'stand', carry: 'board', label: 'Monterer 22 kW Type-2 elbillader m/kabelholder på vestvegg', doneBadge: '+1 Elbillader ✓' },
            { standPos: [-1.2, 0.0, 4.45], workPos: [-0.55, 0.62, 3.98], action: 'drill', pose: 'kneel', carry: 'screw', label: 'Monterer IP44 dobbel utestikkontakt ved hovedinngang', doneBadge: '+1 IP44 Utestikk ✓' },
          ]),
        ];
      }
      break;

    default:
      track = getInteriorStepTrack(16, workerIdx);
      break;
  }

  TRACK_CACHE.set(key, track);
  return track;
}
