import * as THREE from 'three';

/**
 * Physical Bingham-Plastic Viscous B30 Concrete Pour & Outward Creep Engine (Step 3: 0.78 .. 1.00)
 *
 * Models fresh structural B30 S4/S5 slab concrete (`synkmål ~180 mm`) pumped from the articulated
 * 3-stage concrete pump truck boom (`concrete_pump_truck.glb`) into the 9.59 m × 7.69 m foundation basin:
 *   - Perimeter 250 mm thickened edge-beam trench (`kantbjelke`, Y = -0.35 m .. 0.00 m)
 *   - Center HEB-200 column point footing (`vot` at [-0.20, 0.00], Y = -0.25 m .. 0.00 m)
 *   - Main 100 mm ground slab over white 250 mm EPS + K131 rebar + Ø16 PEX floor heating (Y = -0.10 m .. 0.00 m)
 *
 * Rather than scaling a rigid box geometry, concrete is deposited continuously along the live 4-bay
 * serpentine pump-hose trajectory as 72 Lagrangian viscous parcels whose slump radii R(Δu) expand
 * slowly outward over time under gravity + hydrostatic damming against the 4 L-element ringmur walls,
 * forming a rounded Bingham yield-stress snout (`flytefront`) that progressively engulfs the rebar
 * chairs, K131 mesh, and red PEX loops before relaxing to a laser-leveled Y = 0.000 m steel-troweled slab.
 */

export const STEP3_POUR_START = 0.78;
export const STEP3_POUR_END = 1.0;
/** Normalized pour progress u ∈ [0, 1] at which active concrete jetting ends and final leveling completes */
export const STEP3_ACTIVE_JET_END_U = 0.935;

/** Outer half-extents of the poured B30 slab (flush inside 8 mm kantisolasjon & L-element ringmur) */
export const CONCRETE_SLAB_HALF_X = 4.792;
export const CONCRETE_SLAB_HALF_Z = 3.842;

/** High-resolution deformable heightfield mesh subdivisions (~11.9 cm × 12.0 cm cells, 5,265 vertices) */
export const CONCRETE_GRID_SEGMENTS_X = 80;
export const CONCRETE_GRID_SEGMENTS_Z = 64;

const NUM_POUR_PARCELS = 72;
const INITIAL_SLUMP_RADIUS_M = 0.46;
const MAX_CREEP_EXPANSION_M = 2.24;
const MAX_SLUMP_RADIUS_M = INITIAL_SLUMP_RADIUS_M + MAX_CREEP_EXPANSION_M;
const VISCOUS_CREEP_TAU = 0.175;
const PARCEL_ASYMPTOTIC_AMP = 0.255;
const PARCEL_SLUMP_DECAY_GAMMA = 0.54;

/**
 * 12 serpentine pump-hose waypoints [u, worldX, worldZ] across u ∈ [0.000, 0.935].
 * Sweeps methodically across 4 bays from North-West -> North-East -> Upper-Mid/Vot -> Lower-Mid -> South-Front.
 */
const POUR_WAYPOINTS: readonly [number, number, number][] = [
  [0.0, -3.96, -3.12], // 0: NW corner & back kantbjelke start
  [0.095, -0.35, -3.16], // 1: Back-North bay center
  [0.195, 3.96, -3.08], // 2: NE corner & east-north kantbjelke
  [0.265, 3.92, -1.16], // 3: Step forward along East kantbjelke into Bay 2
  [0.375, -0.2, -1.04], // 4: Upper-mid bay & thickened center column vot (-0.20, 0.00)
  [0.485, -3.96, -1.08], // 5: West-mid kantbjelke
  [0.555, -3.92, 1.02], // 6: Step forward along West kantbjelke into Bay 3
  [0.66, 0.15, 1.04], // 7: Lower-mid bay center
  [0.755, 3.96, 1.12], // 8: East-south kantbjelke
  [0.815, 3.9, 3.04], // 9: SE corner & front-east kantbjelke
  [0.878, 0.1, 3.12], // 10: Front-South bay center
  [STEP3_ACTIVE_JET_END_U, -3.94, 3.06], // 11: SW front corner completion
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
 * Evaluates smooth C1 Catmull-Rom nozzle coordinates along the 4-bay serpentine pour path.
 */
function sampleNozzleTrajectoryAtU(uClamped: number): { x: number; z: number; vx: number; vz: number } {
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

  // Centripetal-style damped tangents so turns near ringmur walls never overshoot outside the basin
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
    x: clamp(rawX, -4.18, 4.18),
    z: clamp(rawZ, -3.28, 3.24),
    vx: (dh00 * p1[1] + dh10 * m1x + dh01 * p2[1] + dh11 * m2x) / segSpan,
    vz: (dh00 * p1[2] + dh10 * m1z + dh01 * p2[2] + dh11 * m2z) / segSpan,
  };
}

export interface PumpNozzleTargetState {
  /** World-space X coordinate of the end-hose nozzle */
  x: number;
  /** World-space Z coordinate of the end-hose nozzle */
  z: number;
  /** World-space Y coordinate of the rubber end-hose outlet (~0.58 m during active pour, lifting after 0.935) */
  nozzleY: number;
  /** True while wet B30 concrete is actively streaming out of the hose */
  isJetting: boolean;
  /** Normalized jet flow intensity ∈ [0, 1] (ramps up smoothly at start and tapers off cleanly at 0.935) */
  jetStrength: number;
}

/**
 * Returns the live 3D world-space target of the concrete pump truck's rubber delivery hose at `pourU ∈ [0, 1]`,
 * including subtle dynamic hose-operator guiding oscillation while pouring.
 */
export function getStep3PumpNozzleTarget(pourU: number, animTimeSec = 0): PumpNozzleTargetState {
  if (pourU <= 0) {
    return {
      x: POUR_WAYPOINTS[0][1],
      z: POUR_WAYPOINTS[0][2],
      nozzleY: 1.35,
      isJetting: false,
      jetStrength: 0,
    };
  }

  const base = sampleNozzleTrajectoryAtU(Math.min(pourU, STEP3_ACTIVE_JET_END_U));
  const isJetting = pourU > 0.001 && pourU < STEP3_ACTIVE_JET_END_U;
  const rampIn = smoothstep(0.0, 0.022, pourU);
  const rampOut = 1 - smoothstep(STEP3_ACTIVE_JET_END_U - 0.028, STEP3_ACTIVE_JET_END_U, pourU);
  const jetStrength = isJetting ? rampIn * rampOut : 0;

  // Gentle ±8 cm operator hose-swing wiggle perpendicular to travel while pouring
  const wiggleAmp = 0.075 * jetStrength;
  const wx = Math.sin(animTimeSec * 2.15) * wiggleAmp;
  const wz = Math.cos(animTimeSec * 1.75) * wiggleAmp;

  // After active jetting ends (0.935..1.000), boom lifts hose cleanly out of the troweling zone toward SE park
  const retractT = smoothstep(STEP3_ACTIVE_JET_END_U, 1.0, pourU);
  const parkX = THREE.MathUtils.lerp(base.x + wx, 1.8, retractT * 0.65);
  const parkZ = THREE.MathUtils.lerp(base.z + wz, 2.6, retractT * 0.65);
  const nozzleY = THREE.MathUtils.lerp(0.58, 2.15, retractT);

  return {
    x: clamp(parkX, -4.22, 4.22),
    z: clamp(parkZ, -3.32, 3.32),
    nozzleY,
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

  // Smooth 4 cm shoulder into perimeter 250 mm kantbjelke trench (X = ±4.46, Z = ±3.51)
  const trenchT = Math.max(smoothstep(4.43, 4.48, ax), smoothstep(3.48, 3.53, az));

  // Smooth 6 cm shoulder into center column point-footing vot ([-0.20, 0.00], 0.96 × 0.96 m)
  const votDx = Math.abs(x - -0.2);
  const votDz = Math.abs(z);
  const votT = (1 - smoothstep(0.44, 0.51, votDx)) * (1 - smoothstep(0.44, 0.51, votDz));

  let floorY = -0.1 - 0.15 * votT;
  floorY = THREE.MathUtils.lerp(floorY, -0.35, trenchT);
  return floorY;
}

// Precomputed fixed spatial centers of the 72 concrete deposition parcels along the serpentine path
const PARCEL_BASE_X = new Float32Array(NUM_POUR_PARCELS);
const PARCEL_BASE_Z = new Float32Array(NUM_POUR_PARCELS);
const PARCEL_START_U = new Float32Array(NUM_POUR_PARCELS);
const PARCEL_SPAN_U = STEP3_ACTIVE_JET_END_U / NUM_POUR_PARCELS;

for (let k = 0; k < NUM_POUR_PARCELS; k++) {
  const uStart = k * PARCEL_SPAN_U;
  const uMid = (k + 0.45) * PARCEL_SPAN_U;
  const pt = sampleNozzleTrajectoryAtU(uMid);
  PARCEL_BASE_X[k] = pt.x;
  PARCEL_BASE_Z[k] = pt.z;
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

  // Accelerated final vibration & bull-float relaxation after jetting finishes at 0.935
  const postJetCreepBoost = pourU > STEP3_ACTIVE_JET_END_U ? (pourU - STEP3_ACTIVE_JET_END_U) * 2.4 : 0;
  const finishLevelBlend = smoothstep(0.955, 1.0, pourU);

  let count = 0;
  for (let k = 0; k < NUM_POUR_PARCELS; k++) {
    const uOn = PARCEL_START_U[k];
    if (pourU <= uOn) break;

    const batchMass = clamp((pourU - uOn) / PARCEL_SPAN_U, 0, 1);
    const ageU = Math.max(0, pourU - uOn) + postJetCreepBoost;

    // Gravity-driven Bingham slump radius expansion: starts compact (0.56 m) under hose and slowly creeps outward!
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

/**
 * Smooth spatial multi-frequency lobe perturbation ∈ [0.89, 1.11] producing natural rounded
 * concrete slump tongues (`flytunger`) across the rebar chairs and PEX loops instead of rigid circles.
 */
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
  /** Surface wetness / fresh cement-paste sheen ∈ [0, 1] (high near nozzle & slump edge, lower once troweled) */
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

  // Closest ringmur walls in X (±4.792) and Z (±3.842) for 1st-order mirror-image wall damming!
  // When concrete creeps into a perimeter wall or corner, the formwork wall redirects mass along the wall.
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

    // Direct parcel spread
    const u2Direct = (dx * dx + dz * dz) * lobeScale2 * invR2;
    if (u2Direct < 1) {
      const oneMinus = 1 - u2Direct;
      const w = amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }

    // Wall-damming reflection across nearest X ringmur wall
    const mdx = mirrorX - px;
    const u2WallX = (mdx * mdx + dz * dz) * lobeScale2 * invR2;
    if (u2WallX < 1) {
      const oneMinus = 1 - u2WallX;
      const w = 0.72 * amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }

    // Wall-damming reflection across nearest Z ringmur wall
    const mdz = mirrorZ - pz;
    const u2WallZ = (dx * dx + mdz * mdz) * lobeScale2 * invR2;
    if (u2WallZ < 1) {
      const oneMinus = 1 - u2WallZ;
      const w = 0.72 * amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }

    // Corner damming reflection (ensures NW, NE, SE, SW corners fill flush to kote 0.000!)
    const u2Corner = (mdx * mdx + mdz * mdz) * lobeScale2 * invR2;
    if (u2Corner < 1) {
      const oneMinus = 1 - u2Corner;
      const w = 0.55 * amp * oneMinus * Math.sqrt(oneMinus);
      accumFill += w;
      weightedFresh += w * fresh;
    }
  }

  // Deeper 250 mm perimeter kantbjelke trench & center vot absorb slightly more volume before topping out at Y=0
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

  // Bingham-plastic yield-stress snout profile: steep, rounded convex leading nose (`flytekant`)
  // that rises rapidly over the first 20–30 cm to roll naturally over rebar chairs, K131 mesh & red PEX loops!
  const normS = clamp((rawRatio - DRY_THRESHOLD) / (1 - DRY_THRESHOLD), 0, 1);
  const binghamProfile = Math.pow(normS, 0.5) * (1 - 0.16 * normS * (1 - normS));
  const fillFraction = THREE.MathUtils.lerp(binghamProfile, 1.0, prep.finishLevelBlend);

  // Smooth emergence from tucked sub-floor (-2.4 cm) across the leading 6% of the contact snout
  const emergeT = smoothstep(0.0, 0.065, fillFraction);
  const baseFloorWithTuck = THREE.MathUtils.lerp(floorY - 0.024, floorY, emergeT);
  let surfaceY = baseFloorWithTuck + fillFraction * (0.0 - baseFloorWithTuck);

  // Subtle viscous surface undulation on freshly poured concrete (damps out as concrete is vibrated & bull-floated)
  const avgFresh = accumFill > 1e-5 ? clamp(weightedFresh / accumFill, 0, 1) : 0;
  const undulation =
    (0.0045 * Math.sin(3.4 * x - 2.8 * z) + 0.0032 * Math.cos(4.8 * z + 2.3 * x)) *
    avgFresh *
    fillFraction *
    (1 - prep.finishLevelBlend);
  surfaceY += undulation;

  // Live impact mound (`støpehaug`) & outward-propagating concentric viscous slump ripples right under active hose!
  let nozzleWetBoost = 0;
  if (prep.nozzle.jetStrength > 0.001 && fillFraction > 0.08) {
    const ndx = x - prep.nozzle.x;
    const ndz = z - prep.nozzle.z;
    const distNozzle = Math.hypot(ndx, ndz);
    if (distNozzle < 1.65) {
      const moundEnv = Math.exp(-(distNozzle * distNozzle) / (0.64 * 0.64));
      const rippleEnv = Math.exp(-(distNozzle * distNozzle) / (1.12 * 1.12)) * smoothstep(0.06, 0.24, distNozzle);
      const outwardWave = Math.sin(11.5 * distNozzle - 6.2 * animTimeSec);
      const moundHeight =
        prep.nozzle.jetStrength *
        (0.032 * moundEnv + 0.0065 * rippleEnv * outwardWave) *
        smoothstep(0.08, 0.45, fillFraction);
      surfaceY += moundHeight;
      nozzleWetBoost = Math.exp(-(distNozzle * distNozzle) / (1.25 * 1.25)) * prep.nozzle.jetStrength;
    }
  }

  // Final steel-troweling lock: at pourU = 1.000, 100% of the slab settles to exact kote Y = 0.000 m
  surfaceY = THREE.MathUtils.lerp(surfaceY, 0.0, prep.finishLevelBlend);

  // Leading slump edge & fresh impact zone glisten with dark wet cement paste; wake matures to satin troweled B30
  const slumpEdgeWetness = fillFraction > 0.01 && fillFraction < 0.96 ? Math.sin(Math.PI * Math.pow(fillFraction, 0.7)) * 0.65 : 0;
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

/**
 * Samples the exact 3D concrete surface state at any world `(x, z)` and normalized `pourU ∈ [0, 1]`.
 */
export function sampleConcretePourCell(
  x: number,
  z: number,
  pourU: number,
  animTimeSec = 0
): ConcreteCellSample {
  const prep = prepareActiveParcels(pourU, animTimeSec);
  return evaluateCellWithPreparedParcels(x, z, pourU, animTimeSec, prep);
}

/**
 * Convenience helper returning the live concrete top-surface world Y coordinate at `(x, z)`
 * (clamped >= basin floor so the pump-truck concrete stream terminates cleanly on the rising mound).
 */
export function sampleConcretePourSurfaceY(x: number, z: number, pourU: number, animTimeSec = 0): number {
  const cell = sampleConcretePourCell(x, z, pourU, animTimeSec);
  return Math.max(cell.floorY, cell.surfaceY);
}

/**
 * Creates the subdivided 3D deformable heightfield `BufferGeometry` (`81 × 65 = 5,265` vertices)
 * with world-scaled tiled UVs, vertex RGB color (`color`), and per-vertex wetness (`aConcreteWetness`).
 */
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

    // World-space UV tiling matching static 9.64 × 7.74 m concrete slab scale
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

/**
 * Updates all vertex elevations, vertex colors (wet dark cement slurry -> troweled satin B30 grey),
 * `aConcreteWetness` attribute, and smooth 3D vertex normals in-place with zero heap allocations.
 */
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

    // Fresh wet concrete slurry is darker, cooler slate-grey (liquid pore water reduces diffuse albedo),
    // with a rich cement-milk laitance rim at the creeping snout, lightening smoothly to cured/troweled B30!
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

/**
 * Creates a PBR wet-to-troweled B30 concrete `MeshStandardMaterial` derived from `baseConcreteMat`
 * (preserving its curated photo aggregate map, tangent-space normalMap, roughnessMap, and chained
 * `applyWorldProceduralNoise` `onBeforeCompile` hook!) while dynamically modulating per-pixel roughness
 * from glistening wet cement paste (`roughness ≈ 0.23` at the hose & creeping slump front) to satin
 * steel-troweled B30 concrete (`roughness ≈ 0.84` in the bull-floated wake).
 */
export function createWetPourConcreteMaterial(baseConcreteMat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const mat = baseConcreteMat.clone();
  mat.vertexColors = true;
  mat.transparent = false;
  mat.opacity = 1.0;
  mat.envMapIntensity = 1.38;

  // Preserve chained onBeforeCompile hooks (e.g. applyWorldProceduralNoise) per Architectural Invariant #1!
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
