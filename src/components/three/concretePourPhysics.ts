import * as THREE from 'three';
import { createProceduralColorTexture, periodicFbm2D, periodicWorley2D } from './proceduralNoise';

/**
 * Physical Bingham-Plastic Viscous B30 Concrete Pour, Active Boom-Spreading & Parabolic Jet Engine (Step 3: 0.78 .. 1.00)
 *
 * Models fresh structural B30 S4/S5 slab concrete (`synkmål ~180 mm`) sprayed and distributed from the
 * articulated 3-stage concrete pump truck boom (`concrete_pump_truck.glb`) into the 9.58 m × 7.68 m foundation basin:
 *   - Perimeter 250 mm thickened edge-beam trench (`kantbjelke`, Y = -0.35 m .. 0.00 m)
 *   - Center HEB-200 column point footing (`vot` at [-0.20, 0.00], Y = -0.25 m .. 0.00 m)
 *   - Main 100 mm ground slab over white 250 mm EPS + K131 rebar + Ø16 PEX floor heating (Y = -0.10 m .. 0.00 m)
 *
 * The pump boom actively swings & sweeps back-and-forth across each bay (`spredebevegelse`) while a pressurized
 * parabolic 3D concrete jet gushes out of the angled black rubber delivery hose (`~1.28 m` above the slab),
 * splashing into a live rising mound that slowly slides and creeps outward (`sakte sklir utover`) over the
 * rebar chairs, K131 mesh, and red PEX pipes before leveling to kote Y = 0.000 m.
 */

export const STEP3_POUR_START = 0.78;
export const STEP3_POUR_END = 1.0;
/** Normalized pour progress u ∈ [0, 1] at which active concrete jetting ends and final leveling completes */
export const STEP3_ACTIVE_JET_END_U = 0.94;

let _sharedPourClockSec = 0;
let _lastClockSampleTime = -1;

/**
 * Advances (at most once per R3F render frame) and returns the shared concrete-pour animation clock
 * so `SiteProps3D` (pump boom & parabolic jet) and `FoundationSteps` (deformable heightfield) stay 100% locked!
 */
export function stepSharedConcretePourClock(elapsedClockSec: number, rawDelta: number, playing: boolean): number {
  if (Math.abs(elapsedClockSec - _lastClockSampleTime) > 1e-6) {
    _lastClockSampleTime = elapsedClockSec;
    if (playing) {
      _sharedPourClockSec += Math.min(Math.max(0, rawDelta), 0.05);
    }
  }
  return _sharedPourClockSec;
}

/** Outer half-extents of the poured B30 slab (flush inside 8 mm kantisolasjon & L-element ringmur) */
export const CONCRETE_SLAB_HALF_X = 4.792;
export const CONCRETE_SLAB_HALF_Z = 3.842;

/** High-resolution deformable heightfield mesh subdivisions (~11.9 cm × 12.0 cm cells, 5,265 vertices) */
export const CONCRETE_GRID_SEGMENTS_X = 80;
export const CONCRETE_GRID_SEGMENTS_Z = 64;

const NUM_POUR_PARCELS = 108;
const INITIAL_SLUMP_RADIUS_M = 0.48;
const MAX_CREEP_EXPANSION_M = 2.28;
const MAX_SLUMP_RADIUS_M = INITIAL_SLUMP_RADIUS_M + MAX_CREEP_EXPANSION_M;
const VISCOUS_CREEP_TAU = 0.17;
const PARCEL_ASYMPTOTIC_AMP = 0.175;
const PARCEL_SLUMP_DECAY_GAMMA = 0.54;

/**Pump truck turret world position used to compute natural outward radial hose-spray bias */
const TURRET_WORLD_X = 6.995;
const TURRET_WORLD_Z = 5.603;

/**
 * 24 active cross-bay spreading waypoints [u, worldX, worldZ] across u ∈ [0.000, 0.940].
 * Instead of crawling along a rigid straight line, the pump operator sweeps diagonally and laterally
 * across each bay to distribute B30 concrete evenly over the perimeter trenches, rebar mats & PEX loops!
 */
const POUR_WAYPOINTS: readonly [number, number, number][] = [
  // Bay 1: Back / North kantbjelke & NW -> NE bay (0.000 .. 0.235)
  [0.0, -4.02, -3.18],
  [0.04, -2.55, -2.52],
  [0.08, -1.1, -3.22],
  [0.12, 0.45, -2.48],
  [0.16, 2.15, -3.2],
  [0.2, 3.98, -3.12],
  [0.235, 3.65, -2.25],

  // Bay 2: Upper-mid bay & reinforced center column vot [-0.20, 0.00] (0.235 .. 0.485)
  [0.275, 3.98, -1.18],
  [0.315, 2.25, -0.62],
  [0.355, 0.55, -1.35],
  [0.395, -0.25, -0.35],
  [0.44, -2.25, -1.28],
  [0.485, -4.0, -0.95],

  // Bay 3: Lower-mid bay West -> East (0.485 .. 0.725)
  [0.525, -3.96, 0.75],
  [0.565, -2.2, 1.38],
  [0.605, -0.45, 0.58],
  [0.645, 1.45, 1.42],
  [0.685, 3.15, 0.72],
  [0.725, 3.98, 1.35],

  // Bay 4: South / Front bay & kantbjelke SE -> SW completion (0.725 .. 0.940)
  [0.77, 3.96, 3.08],
  [0.815, 2.15, 2.48],
  [0.858, 0.35, 3.16],
  [0.9, -1.85, 2.58],
  [STEP3_ACTIVE_JET_END_U, -3.98, 3.08],
];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Converts Step 3 `stepProgress ∈ [0, 1]` into normalized pour progress `pourU ∈ [0, 1]`.
 */
export function getStep3PourProgressU(stepProgress: number): number {
  if (stepProgress <= STEP3_POUR_START) return 0;
  if (stepProgress >= STEP3_POUR_END) return 1;
  return clamp((stepProgress - STEP3_POUR_START) / (STEP3_POUR_END - STEP3_POUR_START), 0, 1);
}

/**
 * Evaluates smooth C1 Catmull-Rom nozzle coordinates & derivative along the 24-pass spreading path.
 */
function sampleNozzleTrajectoryAtU(uClamped: number): { x: number; z: number; dxDu: number; dzDu: number } {
  const n = POUR_WAYPOINTS.length;
  const u = clamp(uClamped, 0, STEP3_ACTIVE_JET_END_U);

  let segIdx = n - 2;
  for (let i = 0; i < n - 1; i++) {
    if (u <= POUR_WAYPOINTS[i + 1][0]) {
      segIdx = i;
      break;
    }
  }

  const p0 = POUR_WAYPOINTS[Math.max(0, segIdx - 1)];
  const p1 = POUR_WAYPOINTS[segIdx];
  const p2 = POUR_WAYPOINTS[Math.min(n - 1, segIdx + 1)];
  const p3 = POUR_WAYPOINTS[Math.min(n - 1, segIdx + 2)];

  const segSpan = Math.max(1e-5, p2[0] - p1[0]);
  const t = clamp((u - p1[0]) / segSpan, 0, 1);
  const t2 = t * t;
  const t3 = t2 * t;

  const m1x = 0.42 * (p2[1] - p0[1]);
  const m1z = 0.42 * (p2[2] - p0[2]);
  const m2x = 0.42 * (p3[1] - p1[1]);
  const m2z = 0.42 * (p3[2] - p1[2]);

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const rawX = h00 * p1[1] + h10 * m1x + h01 * p2[1] + h11 * m2x;
  const rawZ = h00 * p1[2] + h10 * m1z + h01 * p2[2] + h11 * m2z;

  const dh00 = 6 * t2 - 6 * t;
  const dh10 = 3 * t2 - 4 * t + 1;
  const dh01 = -6 * t2 + 6 * t;
  const dh11 = 3 * t2 - 2 * t;

  return {
    x: clamp(rawX, -4.22, 4.22),
    z: clamp(rawZ, -3.32, 3.3),
    dxDu: (dh00 * p1[1] + dh10 * m1x + dh01 * p2[1] + dh11 * m2x) / segSpan,
    dzDu: (dh00 * p1[2] + dh10 * m1z + dh01 * p2[2] + dh11 * m2z) / segSpan,
  };
}

export interface PumpNozzleTargetState {
  /** World-space X coordinate on the slab where the parabolic concrete jet impacts */
  x: number;
  /** World-space Z coordinate on the slab where the parabolic concrete jet impacts */
  z: number;
  /** World-space X coordinate of the angled black rubber end-hose outlet (`PouringHose` mouth) */
  mouthX: number;
  /** World-space Y coordinate of the angled black rubber end-hose outlet (~1.28 m above slab during pour!) */
  mouthY: number;
  /** World-space Z coordinate of the angled black rubber end-hose outlet (`PouringHose` mouth) */
  mouthZ: number;
  /** Legacy alias equal to `mouthY` */
  nozzleY: number;
  /** World-space X coordinate of the hose coupling at the tip of BoomArm_2 */
  hoseTopX: number;
  /** World-space Y coordinate of the hose coupling at the tip of BoomArm_2 */
  hoseTopY: number;
  /** World-space Z coordinate of the hose coupling at the tip of BoomArm_2 */
  hoseTopZ: number;
  /** True while wet B30 concrete is actively gushing/spraying out of the hose */
  isJetting: boolean;
  /** Normalized jet flow intensity ∈ [0, 1] */
  jetStrength: number;
}

/**
 * Returns the live 3D world-space hose coupling, angled rubber-hose mouth, and parabolic slab impact point
 * of the concrete pump truck at `pourU ∈ [0, 1]` and `animTimeSec`.
 *
 * Combines the 24-pass cross-bay path with a continuous figure-8 boom-spreading sweep (`±0.85 m`) so the
 * crane boom visibly moves around distributing concrete across the rebar/PEX while concrete sprays out!
 */
export function getStep3PumpNozzleTarget(pourU: number, animTimeSec = 0): PumpNozzleTargetState {
  const HOSE_VERTICAL_SPAN = 2.62;
  if (pourU <= 0) {
    const x0 = POUR_WAYPOINTS[0][1];
    const z0 = POUR_WAYPOINTS[0][2];
    return {
      x: x0,
      z: z0,
      mouthX: x0,
      mouthY: 1.55,
      mouthZ: z0,
      nozzleY: 1.55,
      hoseTopX: x0,
      hoseTopY: 1.55 + HOSE_VERTICAL_SPAN,
      hoseTopZ: z0,
      isJetting: false,
      jetStrength: 0,
    };
  }

  const base = sampleNozzleTrajectoryAtU(Math.min(pourU, STEP3_ACTIVE_JET_END_U));
  const isJetting = pourU > 0.001 && pourU < STEP3_ACTIVE_JET_END_U;
  const rampIn = smoothstep(0.0, 0.018, pourU);
  const rampOut = 1 - smoothstep(STEP3_ACTIVE_JET_END_U - 0.025, STEP3_ACTIVE_JET_END_U, pourU);
  const jetStrength = isJetting ? rampIn * rampOut : 0;

  // Coupled progress + real-time phase so BOTH 1x playback AND manual timeline scrubbing sweep the boom around!
  const phase = animTimeSec * 1.55 + pourU * 34.0;
  const spreadAmp = 0.78 * jetStrength;

  // Continuous figure-8 / rotary spreading sweep (`spredebevegelse`) around the advancing pour zone
  const spreadX = spreadAmp * (0.76 * Math.sin(phase) + 0.28 * Math.sin(2.15 * phase + 0.6));
  const spreadZ = spreadAmp * (0.58 * Math.cos(0.82 * phase - 0.35) + 0.24 * Math.sin(1.75 * phase));

  // Instantaneous horizontal sweep velocity vector (drives dynamic hose bend & parabolic concrete spray throw!)
  const velX =
    base.dxDu * 0.011 +
    spreadAmp * 1.55 * (0.76 * Math.cos(phase) + 0.28 * 2.15 * Math.cos(2.15 * phase + 0.6));
  const velZ =
    base.dzDu * 0.011 +
    spreadAmp * 1.55 * (-0.58 * 0.82 * Math.sin(0.82 * phase - 0.35) + 0.24 * 1.75 * Math.cos(1.75 * phase));

  // Outward radial unit vector from the pump truck turret so the angled hose naturally sprays away from the boom
  const rdx = base.x - TURRET_WORLD_X;
  const rdz = base.z - TURRET_WORLD_Z;
  const rLen = Math.max(0.5, Math.hypot(rdx, rdz));
  const radialOutX = rdx / rLen;
  const radialOutZ = rdz / rLen;

  // Parabolic horizontal spray throw from rubber hose mouth -> slab impact point (guaranteed >= 0.24 m visible arc!)
  let rawThrowX = radialOutX * 0.32 + velX * 0.24;
  let rawThrowZ = radialOutZ * 0.32 + velZ * 0.24;
  const rawMag = Math.hypot(rawThrowX, rawThrowZ);
  if (rawMag < 0.26) {
    const dirX = rawMag > 0.03 ? rawThrowX / rawMag : radialOutX;
    const dirZ = rawMag > 0.03 ? rawThrowZ / rawMag : radialOutZ;
    rawThrowX = dirX * 0.26;
    rawThrowZ = dirZ * 0.26;
  } else if (rawMag > 0.72) {
    rawThrowX = (rawThrowX / rawMag) * 0.72;
    rawThrowZ = (rawThrowZ / rawMag) * 0.72;
  }
  const throwX = rawThrowX * jetStrength;
  const throwZ = rawThrowZ * jetStrength;

  // After active jetting ends (0.940..1.000), boom lifts hose cleanly out of the troweling zone toward SE park
  const retractT = smoothstep(STEP3_ACTIVE_JET_END_U, 1.0, pourU);
  const impactX = clamp(THREE.MathUtils.lerp(base.x + spreadX, 1.8, retractT * 0.65), -4.28, 4.28);
  const impactZ = clamp(THREE.MathUtils.lerp(base.z + spreadZ, 2.6, retractT * 0.65), -3.36, 3.34);

  // Keep hose mouth ~1.28 m above the slab (with subtle hydraulic boom bob) so the entire spraying jet is in clear view!
  const activeMouthY = 1.28 + 0.05 * Math.sin(phase * 1.3);
  const mouthY = THREE.MathUtils.lerp(activeMouthY, 2.35, retractT);
  const mouthX = impactX - throwX;
  const mouthZ = impactZ - throwZ;

  // Flexible 2.65 m rubber hose tilts along the spray direction so the concrete jet shoots coaxially out of the hose!
  const hoseTiltX = throwX * 0.78;
  const hoseTiltZ = throwZ * 0.78;
  const hoseTopX = mouthX - hoseTiltX;
  const hoseTopZ = mouthZ - hoseTiltZ;
  const hoseTopY = mouthY + Math.sqrt(Math.max(2.1, HOSE_VERTICAL_SPAN * HOSE_VERTICAL_SPAN - hoseTiltX * hoseTiltX - hoseTiltZ * hoseTiltZ));

  return {
    x: impactX,
    z: impactZ,
    mouthX,
    mouthY,
    mouthZ,
    nozzleY: mouthY,
    hoseTopX,
    hoseTopY,
    hoseTopZ,
    isJetting,
    jetStrength,
  };
}

/**
 * Returns the dry foundation basin floor elevation Y(x, z) before concrete is poured:
 *   - Main 50 mm top-EPS floor (`|x| <= 4.46, |z| <= 3.51`): Y = -0.100 m
 *   - Center HEB-200 column point footing (`vot` around [-0.20, 0.00]): Y = -0.250 m
 *   - Perimeter 250 mm thickened edge-beam trench (`kantbjelke`): Y = -0.350 m
 */
export function getFoundationBasinFloorY(x: number, z: number): number {
  const ax = Math.abs(x);
  const az = Math.abs(z);

  const trenchT = Math.max(smoothstep(4.43, 4.48, ax), smoothstep(3.48, 3.53, az));
  const votDx = Math.abs(x - -0.2);
  const votDz = Math.abs(z);
  const votT = (1 - smoothstep(0.44, 0.51, votDx)) * (1 - smoothstep(0.44, 0.51, votDz));

  let floorY = -0.1 - 0.15 * votT;
  floorY = THREE.MathUtils.lerp(floorY, -0.35, trenchT);
  return floorY;
}

// Precomputed spatial centers of the 108 concrete deposition parcels along the 24-pass spreading trajectory
const PARCEL_BASE_X = new Float32Array(NUM_POUR_PARCELS);
const PARCEL_BASE_Z = new Float32Array(NUM_POUR_PARCELS);
const PARCEL_START_U = new Float32Array(NUM_POUR_PARCELS);
const PARCEL_SPAN_U = STEP3_ACTIVE_JET_END_U / NUM_POUR_PARCELS;

for (let k = 0; k < NUM_POUR_PARCELS; k++) {
  const uStart = k * PARCEL_SPAN_U;
  const uMid = (k + 0.45) * PARCEL_SPAN_U;
  const pt = sampleNozzleTrajectoryAtU(uMid);
  // Bake deterministic cross-bay spreading offset into parcel centers so sprayed concrete distributes broadly
  const pPhase = uMid * 34.0;
  PARCEL_BASE_X[k] = clamp(pt.x + 0.36 * Math.sin(pPhase), -4.25, 4.25);
  PARCEL_BASE_Z[k] = clamp(pt.z + 0.28 * Math.cos(0.82 * pPhase - 0.35), -3.34, 3.32);
  PARCEL_START_U[k] = uStart;
}

// Reusable scratch buffers for zero-GC-allocation per-frame heightfield evaluation
const ACTIVE_X = new Float32Array(NUM_POUR_PARCELS);
const ACTIVE_Z = new Float32Array(NUM_POUR_PARCELS);
const ACTIVE_R = new Float32Array(NUM_POUR_PARCELS);
const ACTIVE_INV_R2 = new Float32Array(NUM_POUR_PARCELS);
const ACTIVE_AMP = new Float32Array(NUM_POUR_PARCELS);
const ACTIVE_FRESH = new Float32Array(NUM_POUR_PARCELS);

interface PreparedParcelSet {
  count: number;
  nozzle: PumpNozzleTargetState;
  finishLevelBlend: number;
}

function prepareActiveParcels(pourU: number, animTimeSec: number): PreparedParcelSet {
  const nozzle = getStep3PumpNozzleTarget(pourU, animTimeSec);
  if (pourU <= 0) {
    return { count: 0, nozzle, finishLevelBlend: 0 };
  }

  const postJetCreepBoost = pourU > STEP3_ACTIVE_JET_END_U ? (pourU - STEP3_ACTIVE_JET_END_U) * 2.6 : 0;
  const finishLevelBlend = smoothstep(0.958, 1.0, pourU);

  let count = 0;
  for (let k = 0; k < NUM_POUR_PARCELS; k++) {
    const uOn = PARCEL_START_U[k];
    if (pourU <= uOn) break;

    const batchMass = clamp((pourU - uOn) / PARCEL_SPAN_U, 0, 1);
    const ageU = Math.max(0, pourU - uOn) + postJetCreepBoost;

    // Gravity-driven Bingham slump radius expansion: starts compact under sprayed jet and slowly slides outward!
    const creepFrac = Math.pow(1 - Math.exp(-ageU / VISCOUS_CREEP_TAU), 0.74);
    const radius = INITIAL_SLUMP_RADIUS_M + MAX_CREEP_EXPANSION_M * creepFrac;
    const amp =
      batchMass *
      PARCEL_ASYMPTOTIC_AMP *
      Math.pow(MAX_SLUMP_RADIUS_M / radius, PARCEL_SLUMP_DECAY_GAMMA);

    ACTIVE_X[count] = PARCEL_BASE_X[k];
    ACTIVE_Z[count] = PARCEL_BASE_Z[k];
    ACTIVE_R[count] = radius;
    ACTIVE_INV_R2[count] = 1 / (radius * radius);
    ACTIVE_AMP[count] = amp;
    ACTIVE_FRESH[count] = Math.exp(-ageU / 0.14);
    count++;
  }

  return { count, nozzle, finishLevelBlend };
}

function evaluateOrganicLobeFactor(x: number, z: number): number {
  return (
    1.0 +
    0.052 * Math.sin(1.85 * x + 1.35 * z) +
    0.04 * Math.cos(2.65 * z - 1.5 * x) +
    0.024 * Math.sin(4.15 * x + 3.55 * z)
  );
}

export interface ConcreteCellSample {
  /** World-space Y coordinate of the concrete mesh vertex (tucked below basin floor when dry) */
  surfaceY: number;
  /** Basin floor elevation Y(x, z) ∈ [-0.35, -0.10] */
  floorY: number;
  /** True once the advancing concrete slump front has reached (x, z) */
  filled: boolean;
  /** Normalized depth fill fraction ∈ [0, 1] from basin floor to Y = 0.000 m */
  fillFraction: number;
  /** Surface wetness / fresh cement-paste sheen ∈ [0, 1] */
  wetness: number;
}

function evaluateCellWithPreparedParcels(
  x: number,
  z: number,
  pourU: number,
  animTimeSec: number,
  prep: PreparedParcelSet
): ConcreteCellSample {
  const floorY = getFoundationBasinFloorY(x, z);
  if (pourU <= 0 || prep.count === 0) {
    return {
      surfaceY: floorY - 0.024,
      floorY,
      filled: false,
      fillFraction: 0,
      wetness: 0,
    };
  }

  const lobeScale = evaluateOrganicLobeFactor(x, z);
  const lobeScale2 = lobeScale * lobeScale;

  const wallX = x >= 0 ? CONCRETE_SLAB_HALF_X : -CONCRETE_SLAB_HALF_X;
  const wallZ = z >= 0 ? CONCRETE_SLAB_HALF_Z : -CONCRETE_SLAB_HALF_Z;
  const mirrorX = 2 * wallX - x;
  const mirrorZ = 2 * wallZ - z;

  let accumFill = 0;
  let weightedFresh = 0;

  for (let i = 0; i < prep.count; i++) {
    const px = ACTIVE_X[i];
    const pz = ACTIVE_Z[i];
    const rad = ACTIVE_R[i] * 1.14;

    const dx = x - px;
    const dz = z - pz;
    if (Math.abs(dx) > rad && Math.abs(mirrorX - px) > rad) continue;
    if (Math.abs(dz) > rad && Math.abs(mirrorZ - pz) > rad) continue;

    const invR2 = ACTIVE_INV_R2[i];
    const amp = ACTIVE_AMP[i];
    const fresh = ACTIVE_FRESH[i];

    const u2Direct = (dx * dx + dz * dz) * lobeScale2 * invR2;
    if (u2Direct < 1) {
      const oneMinus = 1 - u2Direct;
      const w = amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }

    const mdx = mirrorX - px;
    const u2WallX = (mdx * mdx + dz * dz) * lobeScale2 * invR2;
    if (u2WallX < 1) {
      const oneMinus = 1 - u2WallX;
      const w = 0.72 * amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }

    const mdz = mirrorZ - pz;
    const u2WallZ = (dx * dx + mdz * mdz) * lobeScale2 * invR2;
    if (u2WallZ < 1) {
      const oneMinus = 1 - u2WallZ;
      const w = 0.72 * amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }

    const u2Corner = (mdx * mdx + mdz * mdz) * lobeScale2 * invR2;
    if (u2Corner < 1) {
      const oneMinus = 1 - u2Corner;
      const w = 0.55 * amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }
  }

  // Live instantaneous splash-deposit around the active moving spray impact point (nozzle.x, nozzle.z)
  // so wherever the swinging hose sprays concrete right now immediately shows a fresh wet splash mound!
  let distNozzle = 99;
  if (prep.nozzle.jetStrength > 0.001) {
    distNozzle = Math.hypot(x - prep.nozzle.x, z - prep.nozzle.z);
    if (distNozzle < 1.35) {
      const liveKernel = 1 - (distNozzle / 1.35) * (distNozzle / 1.35);
      const liveW = 0.46 * prep.nozzle.jetStrength * liveKernel * liveKernel;
      accumFill += liveW;
      weightedFresh += liveW;
    }
  }

  const depthMeters = Math.max(0.1, -floorY);
  const capacityFactor = 1 + (depthMeters - 0.1) * 0.95;
  const rawRatio = accumFill / capacityFactor;

  const DRY_THRESHOLD = 0.018;
  if (rawRatio <= DRY_THRESHOLD && prep.finishLevelBlend <= 0) {
    return {
      surfaceY: floorY - 0.024,
      floorY,
      filled: false,
      fillFraction: 0,
      wetness: 0,
    };
  }

  const normS = clamp((rawRatio - DRY_THRESHOLD) / (1 - DRY_THRESHOLD), 0, 1);
  const binghamProfile = Math.pow(normS, 0.5) * (1 - 0.16 * normS * (1 - normS));
  const fillFraction = THREE.MathUtils.lerp(binghamProfile, 1.0, prep.finishLevelBlend);

  const emergeT = smoothstep(0.0, 0.065, fillFraction);
  const baseFloorWithTuck = THREE.MathUtils.lerp(floorY - 0.024, floorY, emergeT);
  let surfaceY = baseFloorWithTuck + fillFraction * (0.0 - baseFloorWithTuck);

  const avgFresh = accumFill > 1e-5 ? clamp(weightedFresh / accumFill, 0, 1) : 0;
  const undulation =
    (0.0045 * Math.sin(3.4 * x - 2.8 * z) + 0.0032 * Math.cos(4.8 * z + 2.3 * x)) *
    avgFresh *
    fillFraction *
    (1 - prep.finishLevelBlend);
  surfaceY += undulation;

  // Live impact mound (`støpehaug`) & outward-propagating concentric viscous slump ripples right where the parabolic jet lands!
  let nozzleWetBoost = 0;
  if (prep.nozzle.jetStrength > 0.001 && distNozzle < 1.7 && fillFraction > 0.06) {
    const moundEnv = Math.exp(-(distNozzle * distNozzle) / (0.62 * 0.62));
    const rippleEnv = Math.exp(-(distNozzle * distNozzle) / (1.18 * 1.18)) * smoothstep(0.05, 0.22, distNozzle);
    const wavePhase = animTimeSec * 7.2 + pourU * 48.0;
    const outwardWave = Math.sin(12.0 * distNozzle - wavePhase);
    const moundHeight =
      prep.nozzle.jetStrength *
      (0.036 * moundEnv + 0.0075 * rippleEnv * outwardWave) *
      smoothstep(0.06, 0.4, fillFraction);
    surfaceY += moundHeight;
    nozzleWetBoost = Math.exp(-(distNozzle * distNozzle) / (1.28 * 1.28)) * prep.nozzle.jetStrength;
  }

  surfaceY = THREE.MathUtils.lerp(surfaceY, 0.0, prep.finishLevelBlend);

  const slumpEdgeWetness =
    fillFraction > 0.01 && fillFraction < 0.96 ? Math.sin(Math.PI * Math.pow(fillFraction, 0.7)) * 0.65 : 0;
  const rawWetness = clamp(0.14 + avgFresh * 0.62 + slumpEdgeWetness + nozzleWetBoost * 0.55, 0, 1);
  const wetness = THREE.MathUtils.lerp(rawWetness, 0.1, prep.finishLevelBlend);

  return {
    surfaceY,
    floorY,
    filled: fillFraction > 0.02,
    fillFraction,
    wetness,
  };
}

export function sampleConcretePourCell(
  x: number,
  z: number,
  pourU: number,
  animTimeSec = 0
): ConcreteCellSample {
  const prep = prepareActiveParcels(pourU, animTimeSec);
  return evaluateCellWithPreparedParcels(x, z, pourU, animTimeSec, prep);
}

export function sampleConcretePourSurfaceY(x: number, z: number, pourU: number, animTimeSec = 0): number {
  const cell = sampleConcretePourCell(x, z, pourU, animTimeSec);
  return Math.max(cell.floorY, cell.surfaceY);
}

/**
 * Evaluates a point `s ∈ [0, 1]` along the 3D gravity-accelerated parabolic concrete jet
 * shooting out of the angled rubber hose `(mouthX, mouthY, mouthZ)` onto `(impactX, impactY, impactZ)`.
 */
export function sampleParabolicConcreteJetPoint(
  nozzle: PumpNozzleTargetState,
  impactY: number,
  s: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const u = clamp(s, 0, 1);
  const dx = nozzle.x - nozzle.mouthX;
  const dz = nozzle.z - nozzle.mouthZ;
  const totalDropY = impactY - nozzle.mouthY; // negative (~ -1.28 m)
  // Exit velocity along tilted hose has initial downward slope ~42% of total drop, accelerating quadratically under gravity!
  const initialVy = totalDropY * 0.44;
  const gravityHalfAy = totalDropY - initialVy; // negative -> d²Y/ds² = 2 * gravityHalfAy < 0!

  out.set(
    nozzle.mouthX + dx * u,
    nozzle.mouthY + initialVy * u + gravityHalfAy * u * u,
    nozzle.mouthZ + dz * u
  );
  return out;
}

export const PARABOLIC_JET_RINGS = 16;
export const PARABOLIC_JET_SIDES = 12;

/**
 * Creates a deformable 16-ring × 12-side tubular `BufferGeometry` for the pressurized parabolic
 * B30 concrete stream shooting out of `PouringHose`, with axial UV `v ∈ [0, 1]` for scrolling slurry flow.
 */
export function createParabolicConcreteStreamGeometry(
  rings = PARABOLIC_JET_RINGS,
  sides = PARABOLIC_JET_SIDES
): THREE.BufferGeometry {
  const vertCount = (rings + 1) * (sides + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    for (let c = 0; c <= sides; c++) {
      const u = c / sides;
      const idx = r * (sides + 1) + c;
      const ang = u * Math.PI * 2;
      positions[idx * 3] = Math.cos(ang) * 0.07;
      positions[idx * 3 + 1] = -v;
      positions[idx * 3 + 2] = Math.sin(ang) * 0.07;
      normals[idx * 3] = Math.cos(ang);
      normals[idx * 3 + 1] = 0;
      normals[idx * 3 + 2] = Math.sin(ang);
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v * 2.6;
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let c = 0; c < sides; c++) {
      const a = r * (sides + 1) + c;
      const b = a + 1;
      const d = (r + 1) * (sides + 1) + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  return geom;
}

const _jetPtPrev = new THREE.Vector3();
const _jetPtCurr = new THREE.Vector3();
const _jetPtNext = new THREE.Vector3();
const _jetTangent = new THREE.Vector3();
const _jetRight = new THREE.Vector3();
const _jetBinorm = new THREE.Vector3();
const _worldRefAxis = new THREE.Vector3();

/**
 * Updates the 3D parabolic concrete stream mesh in-place from `(mouthX, mouthY, mouthZ)` down to
 * `(nozzle.x, impactY, nozzle.z)` with travelling twin-piston concrete-pump pressure gushes!
 */
export function updateParabolicConcreteStreamGeometry(
  geom: THREE.BufferGeometry,
  nozzle: PumpNozzleTargetState,
  impactY: number,
  flowTimeSec: number,
  rings = PARABOLIC_JET_RINGS,
  sides = PARABOLIC_JET_SIDES
): void {
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const norm = geom.attributes.normal as THREE.BufferAttribute;
  const endY = impactY - 0.015;

  for (let r = 0; r <= rings; r++) {
    const s = r / rings;
    sampleParabolicConcreteJetPoint(nozzle, endY, s, _jetPtCurr);
    sampleParabolicConcreteJetPoint(nozzle, endY, Math.max(0, s - 0.04), _jetPtPrev);
    sampleParabolicConcreteJetPoint(nozzle, endY, Math.min(1, s + 0.04), _jetPtNext);

    _jetTangent.subVectors(_jetPtNext, _jetPtPrev);
    if (_jetTangent.lengthSq() < 1e-8) {
      _jetTangent.set(0, -1, 0);
    } else {
      _jetTangent.normalize();
    }

    if (Math.abs(_jetTangent.x) < 0.85) {
      _worldRefAxis.set(1, 0, 0);
    } else {
      _worldRefAxis.set(0, 0, 1);
    }
    _jetRight.crossVectors(_jetTangent, _worldRefAxis).normalize();
    _jetBinorm.crossVectors(_jetRight, _jetTangent).normalize();

    // Flaring concrete jet (Ø13 cm at hose mouth -> Ø27 cm splashing onto slab) + downward pump-piston gushes!
    const baseRadius = THREE.MathUtils.lerp(0.066, 0.136, Math.pow(s, 0.82));
    const pistonSurge =
      1.0 +
      0.22 * Math.sin(13.0 * s - 15.0 * flowTimeSec) +
      0.1 * Math.sin(24.0 * s - 27.0 * flowTimeSec);
    const rad = baseRadius * pistonSurge * (0.78 + 0.22 * nozzle.jetStrength);

    for (let c = 0; c <= sides; c++) {
      const idx = r * (sides + 1) + c;
      const ang = (c / sides) * Math.PI * 2;
      // Subtle organic stream lobing so the pressurized concrete looks chunky & fluid rather than machined
      const lobe = 1.0 + 0.09 * Math.sin(3 * ang + 9.0 * s - 11.0 * flowTimeSec);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const nx = _jetRight.x * ca + _jetBinorm.x * sa;
      const ny = _jetRight.y * ca + _jetBinorm.y * sa;
      const nz = _jetRight.z * ca + _jetBinorm.z * sa;
      const rr = rad * lobe;

      pos.setXYZ(idx, _jetPtCurr.x + nx * rr, _jetPtCurr.y + ny * rr, _jetPtCurr.z + nz * rr);
      norm.setXYZ(idx, nx, ny, nz);
    }
  }

  pos.needsUpdate = true;
  norm.needsUpdate = true;
  geom.computeBoundingSphere();
}

/**
 * Creates a high-visibility scrolling wet B30 concrete slurry & aggregate material for the pouring jet
 * (aerated light-catching cement paste streaks + coarse gravel aggregate speckles so the stream stands out
 * clearly against both the black rubber hose and the darker wet concrete slab beneath!).
 */
export function createFlowingConcreteJetMaterial(): {
  material: THREE.MeshStandardMaterial;
  texture: THREE.DataTexture;
} {
  const texture = createProceduralColorTexture(128, 1, 1, (u, v) => {
    const streak = periodicFbm2D(u, v, 10, 4, 3, 9127);
    const gravel = periodicWorley2D(u, v, 14, 10, 9161, 0.9);
    const isStone = gravel.f1 < 0.26 ? 1 : 0;
    // Light aerated cement-slurry streaks (162..205) with darker crushed-stone aggregate flecks
    const base = 172 + streak * 32 - isStone * 34;
    return [base - 4, base, Math.min(255, base + 7)];
  });

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color: '#d8dee6',
    roughness: 0.2,
    metalness: 0.06,
    envMapIntensity: 1.45,
  });

  return { material, texture };
}

export function createDeformableConcreteSlabGeometry(
  segX = CONCRETE_GRID_SEGMENTS_X,
  segZ = CONCRETE_GRID_SEGMENTS_Z
): THREE.BufferGeometry {
  const width = CONCRETE_SLAB_HALF_X * 2;
  const depth = CONCRETE_SLAB_HALF_Z * 2;
  const geom = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geom.rotateX(-Math.PI / 2);

  const count = geom.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const wetnessAttr = new Float32Array(count);
  const uvs = geom.attributes.uv;
  const pos = geom.attributes.position;

  for (let i = 0; i < count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const floorY = getFoundationBasinFloorY(vx, vz);
    pos.setY(i, floorY - 0.024);
    uvs.setXY(i, (vx + CONCRETE_SLAB_HALF_X) / width, (vz + CONCRETE_SLAB_HALF_Z) / depth);

    colors[i * 3] = 0.96;
    colors[i * 3 + 1] = 0.97;
    colors[i * 3 + 2] = 0.98;
    wetnessAttr[i] = 0;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('aConcreteWetness', new THREE.BufferAttribute(wetnessAttr, 1));
  geom.computeVertexNormals();
  return geom;
}

export function updateDeformableConcreteSlabGeometry(
  geom: THREE.BufferGeometry,
  pourU: number,
  animTimeSec = 0
): void {
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colorAttr = geom.attributes.color as THREE.BufferAttribute;
  const wetAttr = geom.attributes.aConcreteWetness as THREE.BufferAttribute | undefined;

  const prep = prepareActiveParcels(pourU, animTimeSec);
  const count = pos.count;

  for (let i = 0; i < count; i++) {
    const vx = pos.getX(i);
    const vz = pos.getZ(i);
    const sample = evaluateCellWithPreparedParcels(vx, vz, pourU, animTimeSec, prep);

    pos.setY(i, sample.surfaceY);

    const w = sample.wetness;
    const snoutRim =
      sample.fillFraction > 0.02 && sample.fillFraction < 0.48
        ? Math.sin((sample.fillFraction / 0.48) * Math.PI) * 0.1
        : 0;
    const r = THREE.MathUtils.lerp(0.98, 0.63, w) - snoutRim * 0.07;
    const g = THREE.MathUtils.lerp(0.985, 0.665, w) - snoutRim * 0.05;
    const b = THREE.MathUtils.lerp(0.99, 0.715, w) - snoutRim * 0.03;

    colorAttr.setXYZ(i, r, g, b);
    if (wetAttr) {
      wetAttr.setX(i, w);
    }
  }

  pos.needsUpdate = true;
  colorAttr.needsUpdate = true;
  if (wetAttr) {
    wetAttr.needsUpdate = true;
  }
  geom.computeVertexNormals();
}

export function createWetPourConcreteMaterial(baseConcreteMat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const mat = baseConcreteMat.clone();
  mat.vertexColors = true;
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.envMapIntensity = 1.38;

  const prevOnBeforeCompile = baseConcreteMat.onBeforeCompile;
  const prevCacheKey = baseConcreteMat.customProgramCacheKey?.bind(baseConcreteMat);

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }

    if (!shader.vertexShader.includes('aConcreteWetness')) {
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
attribute float aConcreteWetness;
varying float vTek17ConcreteWetness;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
vTek17ConcreteWetness = aConcreteWetness;`
        );
    }

    if (!shader.fragmentShader.includes('vTek17ConcreteWetness')) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
varying float vTek17ConcreteWetness;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.22, clamp(vTek17ConcreteWetness * 0.92, 0.0, 0.88));`
        );
    }
  };

  mat.customProgramCacheKey = () => {
    const baseKey = prevCacheKey ? prevCacheKey() : 'std';
    return `${baseKey}|tek17-wet-concrete-pour-v1`;
  };

  mat.needsUpdate = true;
  return mat;
}
