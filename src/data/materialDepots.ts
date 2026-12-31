import * as THREE from 'three';
import type { CarriedMaterialType } from './workerBuildTracks';

export type CarryLoadClass = 'heavy' | 'medium' | 'light';

export interface CarryPhysicsProfile {
  loadClass: CarryLoadClass;
  /** Approximate real-world load mass in kg */
  weightKg: number;
  /** Authentic loaded human walking speed in m/s (empty walk is ~1.42 m/s) */
  walkSpeedMps: number;
  /** Stride length in meters (shorter compressed steps under heavy load, longer relaxed stride when light) */
  strideLenM: number;
  /** True if carried casually in one hand / under right arm while left arm swings freely */
  oneHanded?: boolean;
  /** True if hoisted onto right shoulder (heavy structural beams/joists) */
  shoulderCarry?: boolean;
}

export const EMPTY_WALK_SPEED_MPS = 1.42; // ~5.1 km/h natural site walking speed
export const EMPTY_STRIDE_LEN_M = 0.72;

export const CARRY_PHYSICS: Record<CarriedMaterialType, CarryPhysicsProfile> = {
  none: { loadClass: 'light', weightKg: 0, walkSpeedMps: 1.42, strideLenM: 0.72 },
  // HEAVY LOADS (21–36 kg): slow, deliberate ~0.76–0.86 m/s steps, bent knees, torso counter-lean & weight-shift sway
  window: { loadClass: 'heavy', weightKg: 36, walkSpeedMps: 0.76, strideLenM: 0.46 },
  block: { loadClass: 'heavy', weightKg: 28, walkSpeedMps: 0.78, strideLenM: 0.48 },
  beam: { loadClass: 'heavy', weightKg: 26, walkSpeedMps: 0.82, strideLenM: 0.52, shoulderCarry: true },
  gypsum: { loadClass: 'heavy', weightKg: 25, walkSpeedMps: 0.82, strideLenM: 0.5 },
  board: { loadClass: 'heavy', weightKg: 24, walkSpeedMps: 0.84, strideLenM: 0.52 },
  tile: { loadClass: 'heavy', weightKg: 22, walkSpeedMps: 0.85, strideLenM: 0.52 },
  roofTile: { loadClass: 'heavy', weightKg: 21, walkSpeedMps: 0.86, strideLenM: 0.52 },
  // MEDIUM LOADS (10–15 kg): balanced ~1.04–1.12 m/s carry (elongated framing lumber, cladding & rebar hoisted onto right shoulder!)
  rebar: { loadClass: 'medium', weightKg: 15, walkSpeedMps: 1.04, strideLenM: 0.6, shoulderCarry: true },
  timber: { loadClass: 'medium', weightKg: 13, walkSpeedMps: 1.08, strideLenM: 0.62, shoulderCarry: true },
  tread: { loadClass: 'medium', weightKg: 12, walkSpeedMps: 1.08, strideLenM: 0.62 },
  cladding: { loadClass: 'medium', weightKg: 10, walkSpeedMps: 1.12, strideLenM: 0.64, shoulderCarry: true },
  // LIGHT LOADS (1–5.5 kg): brisk, effortless ~1.25–1.36 m/s stride, upright posture, free left-arm swing for slim shouldered items
  membrane: { loadClass: 'light', weightKg: 5.5, walkSpeedMps: 1.25, strideLenM: 0.68, shoulderCarry: true },
  insulation: { loadClass: 'light', weightKg: 3.5, walkSpeedMps: 1.28, strideLenM: 0.7 },
  pipe: { loadClass: 'light', weightKg: 3.2, walkSpeedMps: 1.3, strideLenM: 0.7, oneHanded: true, shoulderCarry: true },
  batten: { loadClass: 'light', weightKg: 2.8, walkSpeedMps: 1.32, strideLenM: 0.72, oneHanded: true, shoulderCarry: true },
  bolt: { loadClass: 'light', weightKg: 2.5, walkSpeedMps: 1.35, strideLenM: 0.72, oneHanded: true },
  parquet: { loadClass: 'light', weightKg: 2.4, walkSpeedMps: 1.32, strideLenM: 0.72, oneHanded: true, shoulderCarry: true },
  eps: { loadClass: 'light', weightKg: 2.2, walkSpeedMps: 1.32, strideLenM: 0.72 },
  screw: { loadClass: 'light', weightKg: 1.2, walkSpeedMps: 1.36, strideLenM: 0.74, oneHanded: true },
};

/**
 * Physical stationary dwell duration (seconds at 1x speed) for a worker at a material depot
 * to bend down, grasp the material off the pile with both hands, and hoist it onto their shoulder.
 */
export const PICKUP_HOIST_DURATION_SEC = 1.25;

export type MaterialPileVisualKind =
  | 'lumber_heavy'
  | 'lumber_impregnated'
  | 'lumber_battens'
  | 'lumber_cladding'
  | 'l_elements'
  | 'eps_white'
  | 'mineral_wool'
  | 'membranes_rolls'
  | 'pipes_vvs'
  | 'rebar_mesh'
  | 'sheets_subfloor'
  | 'sheets_gypsum'
  | 'sheets_windbarrier'
  | 'roof_tiles'
  | 'windows_aframe'
  | 'parquet_trim'
  | 'oak_joinery'
  | 'ceramic_tiles'
  | 'hardware_crates'
  | 'firewood_birch';

export interface MaterialDepotSpec {
  id: string;
  /** Visual 3D stack center [x, yGround, z] */
  pos: [number, number, number];
  /** Exact spot right in front of the stack where the worker stands & squats to pick up material */
  pickupPos: [number, number, number];
  rotY?: number;
  visual: MaterialPileVisualKind;
  /** Which CarriedMaterialType values fetch from this specific stack */
  serves: CarriedMaterialType[];
  /** Elevation zone: 'ground' (outdoor yard Y=-0.89), 'floor2' (craned pallet Y=2.80), 'scaff' (hoisted roof/scaffolding pack) */
  zone: 'ground' | 'floor2' | 'scaff';
  /** Optional normalized stepProgress (0..1) before which this elevated pallet has not yet been hoisted onto its deck/joists */
  minProgress?: number;
}

/**
 * Single-source-of-truth unloaded material piles for every step (1–16).
 * Rendered in 3D by `SiteProps3D.tsx` AND queried by `ConstructionWorker3D.tsx` so workers
 * ALWAYS walk to a real, neatly stacked material pile and NEVER pull materials from thin air!
 */
export function getStepMaterialDepots(step: number): MaterialDepotSpec[] {
  switch (step) {
    case 1:
      return [
        {
          id: 's1-wood',
          pos: [-4.1, -0.89, 6.45],
          pickupPos: [-4.1, -0.89, 5.78],
          visual: 'lumber_battens',
          serves: ['timber', 'batten', 'beam'],
          zone: 'ground',
        },
        {
          id: 's1-geo',
          pos: [-2.3, -0.89, 6.45],
          pickupPos: [-2.3, -0.89, 5.78],
          visual: 'membranes_rolls',
          serves: ['membrane'],
          zone: 'ground',
        },
        {
          id: 's1-pipes',
          pos: [3.1, -0.89, 6.45],
          pickupPos: [3.1, -0.89, 5.78],
          visual: 'pipes_vvs',
          serves: ['pipe', 'bolt'],
          zone: 'ground',
        },
      ];

    case 2:
      return [
        {
          id: 's2-lelem-w',
          pos: [-4.2, -0.89, 6.45],
          pickupPos: [-4.2, -0.89, 5.75],
          visual: 'l_elements',
          serves: ['block'],
          zone: 'ground',
        },
        {
          id: 's2-lelem-e',
          pos: [-2.55, -0.89, 6.45],
          pickupPos: [-2.55, -0.89, 5.75],
          visual: 'l_elements',
          serves: ['block'],
          zone: 'ground',
        },
        {
          id: 's2-eps-a',
          pos: [2.35, -0.89, 6.45],
          pickupPos: [2.35, -0.89, 5.72],
          visual: 'eps_white',
          serves: ['eps', 'insulation'],
          zone: 'ground',
        },
        {
          id: 's2-eps-b',
          pos: [3.95, -0.89, 6.45],
          pickupPos: [3.95, -0.89, 5.72],
          visual: 'eps_white',
          serves: ['eps', 'insulation'],
          zone: 'ground',
        },
        {
          id: 's2-radon',
          pos: [5.45, -0.89, 6.45],
          pickupPos: [5.45, -0.89, 5.75],
          visual: 'membranes_rolls',
          serves: ['membrane', 'pipe'],
          zone: 'ground',
        },
      ];

    case 3:
      return [
        {
          id: 's3-rebar',
          pos: [-4.1, -0.89, 6.45],
          pickupPos: [-4.1, -0.89, 5.75],
          visual: 'rebar_mesh',
          serves: ['rebar', 'timber'],
          zone: 'ground',
        },
        {
          id: 's3-pex',
          pos: [2.7, -0.89, 6.45],
          pickupPos: [2.7, -0.89, 5.75],
          visual: 'pipes_vvs',
          serves: ['pipe', 'eps', 'insulation', 'bolt'],
          zone: 'ground',
        },
      ];

    case 4:
      return [
        {
          id: 's4-epdm-bolts',
          pos: [-3.3, -0.89, 6.45],
          pickupPos: [-3.3, -0.89, 5.78],
          visual: 'hardware_crates',
          serves: ['membrane', 'bolt', 'screw'],
          zone: 'ground',
        },
        {
          id: 's4-sills',
          pos: [3.3, -0.89, 6.45],
          pickupPos: [3.3, -0.89, 5.75],
          visual: 'lumber_impregnated',
          serves: ['beam', 'timber', 'batten'],
          zone: 'ground',
        },
      ];

    case 5:
      return [
        {
          id: 's5-studs-w',
          pos: [-3.7, -0.89, 6.55],
          pickupPos: [-3.7, -0.89, 5.82],
          visual: 'lumber_heavy',
          serves: ['timber', 'beam'],
          zone: 'ground',
        },
        {
          id: 's5-studs-e',
          pos: [3.35, -0.89, 6.55],
          pickupPos: [3.35, -0.89, 5.82],
          visual: 'lumber_heavy',
          serves: ['timber', 'beam', 'batten'],
          zone: 'ground',
        },
        {
          id: 's5-wool-hw',
          pos: [5.25, -0.89, 6.55],
          pickupPos: [5.25, -0.89, 5.82],
          visual: 'mineral_wool',
          serves: ['insulation', 'membrane', 'bolt', 'screw'],
          zone: 'ground',
        },
      ];

    case 6:
      return [
        {
          id: 's6-joists',
          pos: [-3.7, -0.89, 6.55],
          pickupPos: [-3.7, -0.89, 5.82],
          visual: 'lumber_heavy',
          serves: ['beam', 'timber', 'batten'],
          zone: 'ground',
        },
        {
          id: 's6-subfloor-gnd',
          pos: [3.35, -0.89, 6.55],
          pickupPos: [3.35, -0.89, 5.82],
          visual: 'sheets_subfloor',
          serves: ['board', 'bolt', 'screw'],
          zone: 'ground',
        },
        // Hoisted 2nd-floor subfloor & HMS guardrail stack safely East of stairwell (hoisted ONLY at p >= 0.76 AFTER floor joists exist!)
        {
          id: 's6-floor2-sheets',
          pos: [0.85, 2.8, 1.85],
          pickupPos: [0.85, 2.8, 1.18],
          visual: 'sheets_subfloor',
          serves: ['board', 'timber', 'batten', 'bolt', 'screw'],
          zone: 'floor2',
          minProgress: 0.76,
        },
      ];

    case 7:
      return [
        {
          id: 's7-yard-timber',
          pos: [3.35, -0.89, 6.55],
          pickupPos: [3.35, -0.89, 5.82],
          visual: 'lumber_heavy',
          serves: ['beam', 'timber', 'batten'],
          zone: 'ground',
        },
        // Craned 2nd-floor C24 framing bundle on subfloor deck
        {
          id: 's7-floor2-timber',
          pos: [0.85, 2.8, 1.85],
          pickupPos: [0.85, 2.8, 1.15],
          visual: 'lumber_heavy',
          serves: ['beam', 'timber', 'batten', 'bolt', 'screw'],
          zone: 'floor2',
        },
      ];

    case 8:
      return [
        {
          id: 's8-yard-bracing',
          pos: [3.6, -0.89, 6.55],
          pickupPos: [3.6, -0.89, 5.82],
          visual: 'lumber_battens',
          serves: ['beam', 'timber', 'batten', 'bolt'],
          zone: 'ground',
        },
        // Craned 2nd-floor bracing lumber & CSA bracket crate
        {
          id: 's8-floor2-bracing',
          pos: [0.85, 2.8, 1.85],
          pickupPos: [0.85, 2.8, 1.18],
          visual: 'lumber_battens',
          serves: ['beam', 'timber', 'batten', 'bolt', 'screw'],
          zone: 'floor2',
        },
      ];

    case 9:
      return [
        {
          id: 's9-yard-battens',
          pos: [-3.7, -0.89, 6.75],
          pickupPos: [-3.7, -0.89, 6.02],
          visual: 'lumber_battens',
          serves: ['batten', 'beam', 'board'],
          zone: 'ground',
        },
        {
          id: 's9-yard-tiles-a',
          pos: [2.25, -0.89, 6.75],
          pickupPos: [2.25, -0.89, 6.02],
          visual: 'roof_tiles',
          serves: ['roofTile'],
          zone: 'ground',
        },
        {
          id: 's9-yard-tiles-b',
          pos: [3.85, -0.89, 6.75],
          pickupPos: [3.85, -0.89, 6.02],
          visual: 'roof_tiles',
          serves: ['roofTile'],
          zone: 'ground',
        },
        {
          id: 's9-yard-mem-metal',
          pos: [5.4, -0.89, 6.75],
          pickupPos: [5.4, -0.89, 6.02],
          visual: 'membranes_rolls',
          serves: ['membrane', 'pipe', 'bolt', 'screw'],
          zone: 'ground',
        },
        // Hoisted roof-edge batten & tile packs on South & North upper work levels so roofers pick up from real packs!
        {
          id: 's9-scaff-south-w',
          pos: [-4.15, 4.03, 5.12],
          pickupPos: [-3.55, 4.03, 5.1],
          visual: 'roof_tiles',
          serves: ['roofTile', 'batten', 'beam', 'board', 'membrane', 'pipe', 'bolt'],
          zone: 'scaff',
        },
        {
          id: 's9-scaff-south-e',
          pos: [4.25, 4.03, 5.12],
          pickupPos: [3.65, 4.03, 5.1],
          visual: 'lumber_battens',
          serves: ['batten', 'roofTile', 'beam', 'board', 'membrane', 'pipe', 'bolt'],
          zone: 'scaff',
        },
        {
          id: 's9-scaff-north',
          pos: [3.85, 4.03, -5.05],
          pickupPos: [3.25, 4.03, -5.05],
          visual: 'roof_tiles',
          serves: ['roofTile', 'batten', 'beam', 'board', 'membrane', 'pipe', 'bolt'],
          zone: 'scaff',
        },
      ];

    case 10:
      return [
        {
          id: 's10-gux',
          pos: [-3.95, -0.89, 6.75],
          pickupPos: [-3.95, -0.89, 5.98],
          visual: 'sheets_windbarrier',
          serves: ['board', 'membrane'],
          zone: 'ground',
        },
        {
          id: 's10-battens',
          pos: [-2.15, -0.89, 6.75],
          pickupPos: [-2.15, -0.89, 5.98],
          visual: 'lumber_battens',
          serves: ['batten', 'bolt', 'screw', 'pipe'],
          zone: 'ground',
        },
        {
          id: 's10-cladding',
          pos: [3.25, -0.89, 6.75],
          pickupPos: [3.25, -0.89, 5.98],
          visual: 'lumber_cladding',
          serves: ['cladding', 'timber', 'beam'],
          zone: 'ground',
        },
        // Hoisted upper-scaffolding supply bundles on South, East & West facade decks so 2nd-level workers never leave their deck!
        {
          id: 's10-scaff-mid',
          pos: [-4.15, 2.13, 5.12],
          pickupPos: [-3.55, 2.13, 5.1],
          visual: 'lumber_cladding',
          serves: ['board', 'batten', 'cladding', 'pipe', 'bolt', 'membrane', 'screw'],
          zone: 'scaff',
        },
        {
          id: 's10-scaff-east',
          pos: [5.48, 2.13, 3.55],
          pickupPos: [5.45, 2.13, 2.95],
          rotY: Math.PI / 2,
          visual: 'lumber_cladding',
          serves: ['board', 'batten', 'cladding', 'pipe', 'bolt', 'membrane', 'screw'],
          zone: 'scaff',
        },
        {
          id: 's10-scaff-west',
          pos: [-5.48, 2.13, 3.55],
          pickupPos: [-5.45, 2.13, 2.95],
          rotY: Math.PI / 2,
          visual: 'lumber_cladding',
          serves: ['board', 'batten', 'cladding', 'pipe', 'bolt', 'membrane', 'screw'],
          zone: 'scaff',
        },
      ];

    case 11:
      return [
        {
          id: 's11-windows',
          pos: [-3.55, -0.89, 6.75],
          pickupPos: [-3.55, -0.89, 5.95],
          visual: 'windows_aframe',
          serves: ['window'],
          zone: 'ground',
        },
        {
          id: 's11-trim-seal',
          pos: [2.95, -0.89, 6.75],
          pickupPos: [2.95, -0.89, 5.98],
          visual: 'parquet_trim',
          serves: ['batten', 'board', 'timber', 'insulation', 'membrane', 'screw', 'bolt'],
          zone: 'ground',
        },
        {
          id: 's11-floor2-win',
          pos: [0.85, 2.8, 1.85],
          pickupPos: [0.85, 2.8, 1.18],
          visual: 'windows_aframe',
          serves: ['window', 'batten', 'board', 'insulation', 'membrane', 'screw', 'bolt'],
          zone: 'floor2',
        },
      ];

    case 12:
      return [
        {
          id: 's12-wool-a',
          pos: [-3.85, -0.89, 6.45],
          pickupPos: [-3.85, -0.89, 5.75],
          visual: 'mineral_wool',
          serves: ['insulation', 'eps'],
          zone: 'ground',
        },
        {
          id: 's12-wool-b',
          pos: [-2.25, -0.89, 6.45],
          pickupPos: [-2.25, -0.89, 5.75],
          visual: 'mineral_wool',
          serves: ['insulation', 'eps'],
          zone: 'ground',
        },
        {
          id: 's12-pe-battens',
          pos: [3.15, -0.89, 6.45],
          pickupPos: [3.15, -0.89, 5.75],
          visual: 'lumber_battens',
          serves: ['batten', 'board', 'timber', 'membrane', 'screw'],
          zone: 'ground',
        },
        {
          id: 's12-floor2-wool',
          pos: [0.85, 2.8, 1.85],
          pickupPos: [0.85, 2.8, 1.18],
          visual: 'mineral_wool',
          serves: ['insulation', 'batten', 'board', 'timber', 'membrane', 'screw'],
          zone: 'floor2',
        },
      ];

    case 13:
      return [
        {
          id: 's13-hvac',
          pos: [-3.45, -0.89, 6.45],
          pickupPos: [-3.45, -0.89, 5.75],
          visual: 'hardware_crates',
          serves: ['board', 'insulation', 'bolt'],
          zone: 'ground',
        },
        {
          id: 's13-pipes-el',
          pos: [2.85, -0.89, 6.45],
          pickupPos: [2.85, -0.89, 5.75],
          visual: 'pipes_vvs',
          serves: ['pipe', 'screw'],
          zone: 'ground',
        },
        {
          id: 's13-floor2-vent',
          pos: [0.85, 2.8, 1.85],
          pickupPos: [0.85, 2.8, 1.18],
          visual: 'pipes_vvs',
          serves: ['pipe', 'board', 'insulation'],
          zone: 'floor2',
        },
      ];

    case 14:
      return [
        {
          id: 's14-boards',
          pos: [-3.65, -0.89, 6.45],
          pickupPos: [-3.65, -0.89, 5.75],
          visual: 'sheets_gypsum',
          serves: ['board', 'gypsum', 'batten'],
          zone: 'ground',
        },
        {
          id: 's14-tiles-vvs',
          pos: [2.85, -0.89, 6.45],
          pickupPos: [2.85, -0.89, 5.75],
          visual: 'ceramic_tiles',
          serves: ['tile', 'membrane', 'pipe', 'bolt', 'screw'],
          zone: 'ground',
        },
      ];

    case 15:
      return [
        {
          id: 's15-gypsum',
          pos: [-4.15, -0.89, 6.45],
          pickupPos: [-4.15, -0.89, 5.75],
          visual: 'sheets_gypsum',
          serves: ['gypsum', 'block', 'tile'],
          zone: 'ground',
        },
        {
          id: 's15-parquet-trim',
          pos: [-2.35, -0.89, 6.45],
          pickupPos: [-2.35, -0.89, 5.75],
          visual: 'parquet_trim',
          serves: ['parquet', 'batten', 'membrane'],
          zone: 'ground',
        },
        {
          id: 's15-oak-stair-kitchen',
          pos: [3.25, -0.89, 6.45],
          pickupPos: [3.25, -0.89, 5.75],
          visual: 'oak_joinery',
          serves: ['beam', 'tread', 'board', 'timber', 'bolt', 'screw'],
          zone: 'ground',
        },
        {
          id: 's15-floor2-finish',
          pos: [0.95, 2.8, 1.95],
          pickupPos: [0.95, 2.8, 1.25],
          visual: 'parquet_trim',
          serves: ['parquet', 'gypsum', 'batten', 'board', 'beam', 'timber', 'membrane', 'screw'],
          zone: 'floor2',
        },
      ];

    default:
      // Step 16: Impregnated terrace lumber stack on SE gravel apron + split birch firewood pallet on West side
      return [
        {
          id: 's16-terrace-lumber',
          pos: [3.65, -0.89, 5.85],
          pickupPos: [3.65, -0.89, 5.15],
          visual: 'lumber_impregnated',
          serves: ['beam', 'board', 'batten', 'timber', 'tread', 'bolt', 'screw'],
          zone: 'ground',
        },
        {
          id: 's16-west-birch-lumber',
          pos: [-6.45, -0.89, 3.1],
          pickupPos: [-5.85, -0.89, 3.1],
          rotY: Math.PI / 2,
          visual: 'firewood_birch',
          serves: ['timber', 'batten', 'board', 'beam'],
          zone: 'ground',
        },
      ];
  }
}

/**
 * Detects whether `pos` is a carpenter standing on a portable 1st-floor or 2nd-floor work trestle (`arbeidsbukk`).
 * Returns the underlying floor Y (`0.0` on 1st floor, `2.80` on 2nd floor) so the carpenter steps down onto the floor
 * to walk to the material stack and never glides around riding the trestle!
 */
export function getTrestleBaseY(pos: [number, number, number]): number | null {
  const [x, y, z] = pos;
  const insideFootprint = Math.abs(x) < 4.9 && Math.abs(z) < 4.15;
  if (insideFootprint && y > 0.35 && y < 1.35) return 0.0;
  if (insideFootprint && y > 3.15 && y < 4.15) return 2.8;
  return null;
}

/**
 * Determines whether a worker already holds the next adjacent small item from a hardware box (`bolt` / `screw`)
 * or a light 4-piece armful of slim strips/planks (`batten` / `parquet`) without walking back out to the yard.
 * Every full-size building component (L-element, EPS board, stud, beam, subfloor/gypsum sheet, membrane roll, window, tile, etc.)
 * returns `false` and is ALWAYS fetched 1-by-1 from its unloaded material pile!
 */
export function shouldReuseCarriedPack(
  carry: CarriedMaterialType,
  prevCarry: CarriedMaterialType,
  travelDist: number,
  segIdx: number
): boolean {
  if (segIdx <= 0 || carry !== prevCarry) return false;
  if ((carry === 'bolt' || carry === 'screw') && travelDist < 2.4) return true;
  if ((carry === 'batten' || carry === 'parquet') && travelDist < 1.35 && segIdx % 4 !== 0) {
    return true;
  }
  return false;
}

/**
 * Resolves the exact 3D pickup coordinate in front of a real, visible material pile for `(step, carry, standPos)`.
 * Spreads co-workers (`workerIdx`) into side-by-side pickup slots along the front of shared 1.2–2.4 m pallets/skids!
 */
export function resolveDepotPickupPos(
  step: number,
  carry: CarriedMaterialType,
  standPos: [number, number, number],
  workerIdx = 0
): [number, number, number] {
  const [sx, sy, sz] = standPos;
  const depots = getStepMaterialDepots(step);
  const slotShift = ((workerIdx % 4) - 1.5) * 0.28;

  const applySlotOffset = (d: MaterialDepotSpec): [number, number, number] => {
    const [px, py, pz] = d.pickupPos;
    if (d.rotY && Math.abs(Math.abs(d.rotY) - Math.PI / 2) < 0.2) {
      return [px, py, Number((pz + slotShift).toFixed(3))];
    }
    return [Number((px + slotShift).toFixed(3)), py, pz];
  };

  // 1. Scaffolding / Roof elevation (outside facade |z| > 4.4 or |x| > 5.0 at y > 1.8, or roof level y > 4.15): match nearest scaffolding pack
  const isScaffOrRoof =
    (sy > 1.8 && (Math.abs(sz) > 4.4 || Math.abs(sx) > 5.0)) || sy > 4.15;
  if (isScaffOrRoof) {
    const scaffDepots = depots.filter((d) => d.zone === 'scaff');
    if (scaffDepots.length > 0) {
      let best = scaffDepots[0];
      let bestScore = Infinity;
      for (const d of scaffDepots) {
        const dist2D = Math.hypot(d.pickupPos[0] - sx, d.pickupPos[2] - sz);
        const dy = Math.abs(d.pickupPos[1] - sy) * 4;
        const score = dist2D + dy;
        if (score < bestScore) {
          bestScore = score;
          best = d;
        }
      }
      return applySlotOffset(best);
    }
    return [THREE.MathUtils.clamp(sx, -5.45, 5.45), sy, THREE.MathUtils.clamp(sz - 0.8, -5.05, 5.1)];
  }

  // 2. 2nd-floor interior / loft trestle elevation (sy > 2.2)
  if (sy > 2.2) {
    const f2 = depots.find((d) => d.zone === 'floor2' && d.serves.includes(carry)) ?? depots.find((d) => d.zone === 'floor2');
    if (f2) return applySlotOffset(f2);
  }

  // 3. All ground & 1st-floor workers (Steps 1–16): walk OUTSIDE to the exact matching outdoor material pile!
  const groundMatches = depots.filter((d) => d.zone === 'ground' && d.serves.includes(carry));
  const pool = groundMatches.length > 0 ? groundMatches : depots.filter((d) => d.zone === 'ground');
  if (pool.length > 0) {
    let best = pool[0];
    let bestDist = Infinity;
    for (const d of pool) {
      const dist = Math.hypot(d.pickupPos[0] - sx, d.pickupPos[2] - sz);
      if (dist < bestDist) {
        bestDist = dist;
        best = d;
      }
    }
    return applySlotOffset(best);
  }

  return [-3.5 + slotShift, -0.89, 5.85];
}

/**
 * Resolves the 3D center & top-surface elevation of the material pile matching `pickupPos`
 * so the worker turns to face the actual stack and reaches down to true stack height when lifting.
 */
export function resolveDepotStackTargetPos(
  step: number,
  carry: CarriedMaterialType,
  pickupPos: [number, number, number]
): [number, number, number] {
  const depots = getStepMaterialDepots(step);
  let best: MaterialDepotSpec | null = null;
  let bestDist = Infinity;

  for (const d of depots) {
    const dist = Math.hypot(
      d.pickupPos[0] - pickupPos[0],
      (d.pickupPos[1] - pickupPos[1]) * 2.5,
      d.pickupPos[2] - pickupPos[2]
    );
    const serveBonus = d.serves.includes(carry) ? 0 : 0.45;
    if (dist + serveBonus < bestDist) {
      bestDist = dist + serveBonus;
      best = d;
    }
  }

  if (best) {
    const stackHeight =
      best.visual === 'windows_aframe'
        ? 0.46
        : best.visual === 'eps_white' || best.visual === 'mineral_wool' || best.visual === 'l_elements'
        ? 0.38
        : 0.32;
    return [best.pos[0], Number((best.pos[1] + stackHeight).toFixed(3)), best.pos[2]];
  }

  return [pickupPos[0], Number((pickupPos[1] + 0.32).toFixed(3)), pickupPos[2] + 0.68];
}
