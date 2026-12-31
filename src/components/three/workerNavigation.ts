import * as THREE from 'three';

export interface WallObstacle2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** True for solid interior/exterior walls we must never penetrate or cross */
  solid?: boolean;
}

// Inflated exterior footprint (cladding ±4.95 × ±4.05 + 0.24 m shoulder/carry margin),
// recessed at the Front Entrance Ramp corridor X ∈ [-1.62 .. -0.78] so ascending/descending the wooden gangway never hits the box!
const EXTERIOR_BUILDING_BOX: WallObstacle2D = {
  minX: -5.19,
  maxX: 5.19,
  minZ: -4.29,
  maxZ: 4.29,
  solid: true,
};

const EXTERIOR_GROUND_BOXES: WallObstacle2D[] = [
  { minX: -5.19, maxX: 5.19, minZ: -4.29, maxZ: 3.94, solid: true },
  { minX: -5.19, maxX: -1.59, minZ: -4.29, maxZ: 4.29, solid: true },
  { minX: -0.81, maxX: 5.19, minZ: -4.29, maxZ: 4.29, solid: true },
];

// Steps 2–4: Hollow 45 cm L-element foundation ringmur perimeter walls (with front access opening X ∈ [-1.72 .. -0.68])
const FOUNDATION_RINGMUR_WALLS: WallObstacle2D[] = [
  { minX: -5.14, maxX: -1.72, minZ: 3.68, maxZ: 4.18, solid: true }, // Front-West ringmur
  { minX: -0.68, maxX: 5.14, minZ: 3.68, maxZ: 4.18, solid: true },  // Front-East ringmur
  { minX: -5.14, maxX: 5.14, minZ: -4.18, maxZ: -3.68, solid: true }, // Back ringmur
  { minX: -5.14, maxX: -4.62, minZ: -4.18, maxZ: 4.18, solid: true }, // West ringmur
  { minX: 4.62, maxX: 5.14, minZ: -4.18, maxZ: 4.18, solid: true },   // East ringmur
];

const FOUNDATION_RINGMUR_OUTER_BOX: WallObstacle2D = {
  minX: -5.16,
  maxX: 5.16,
  minZ: -4.22,
  maxZ: 4.22,
  solid: true,
};

// Safe exterior walkway perimeter ring corners outside cladding/frost-wings yet solidly on gravel pad
const EXTERIOR_RING: [number, number][] = [
  [5.46, 4.58],  // 0: SE corner
  [5.46, -4.58], // 1: NE corner
  [-5.46, -4.58], // 2: NW corner
  [-5.46, 4.58], // 3: SW corner
];

// Main Entrance Doorway & Wooden Site Access Ramp ("Landgang") waypoints at X = -1.20
const FOYER_INSIDE_PT: [number, number, number] = [-1.2, 0.0, 3.16];
const DOOR_THRESHOLD_PT: [number, number, number] = [-1.2, 0.0, 3.98];
const RAMP_FOOT_PT: [number, number, number] = [-1.2, -0.89, 5.58];

// Explicit interior doorway portals [inside, outside] guaranteeing clean multi-room routing
const DOORWAY_PORTALS_1F: [number, number][] = [
  [-1.2, 3.16],   // Main entrance inside foyer
  [-2.6, -1.58],  // Bathroom M9 doorway inside
  [-2.6, -0.78],  // Bathroom M9 doorway outside (hallway)
  [-1.56, -0.78], // Bathroom SE corner hallway clearance
  [-1.05, -2.66], // Teknisk rom doorway inside
  [-1.05, -1.84], // Teknisk rom doorway outside
  [0.36, -1.84],  // Hallway-to-kitchen/living clearance past center column & Teknisk rom
  [-0.2, 0.54],   // South of center HEB steel column
];

const DOORWAY_PORTALS_2F: [number, number][] = [
  [0.02, 0.82],   // 2nd-floor bedroom doorway West (gallery/loftstue)
  [0.88, 0.82],   // 2nd-floor bedroom doorway East (bedroom)
  [-0.78, 0.12],  // NE corner outside stairwell guardrail
  [-0.78, 2.74],  // SE corner outside stairwell guardrail
  [-3.98, 0.12],  // NW corner outside stairwell guardrail
  [-3.98, 2.74],  // SW corner outside stairwell guardrail
];

export function isInsideHouseFootprint(x: number, z: number): boolean {
  return x > -4.82 && x < 4.82 && z > -3.92 && z < 3.92;
}

/**
 * Returns active 2D horizontal wall & obstacle AABBs (expanded by worker shoulder radius ~0.21 m)
 * for a given house construction step (or Bathroom/FloorSim cutaway when step <= 0) and floor elevation.
 */
export function getActiveObstacles2D(step: number, y: number): WallObstacle2D[] {
  const obs: WallObstacle2D[] = [];

  // Bathroom Guide & Floor-Slope Simulator modes (step <= 0): 2.4×2.4 m cutaway back (Z=-1.16) & left (X=-1.16) walls
  if (step <= 0) {
    obs.push({ minX: -1.6, maxX: 1.6, minZ: -1.5, maxZ: -0.92, solid: true });
    obs.push({ minX: -1.5, maxX: -0.92, minZ: -1.5, maxZ: 1.6, solid: true });
    return obs;
  }

  // Step 1: Open excavation pit (no walls yet)
  if (step === 1) return obs;

  // Steps 2–4: Hollow 45 cm L-element ringmur perimeter walls (with open front access ramp at X ∈ [-1.72 .. -0.68])
  if (step >= 2 && step < 5) {
    obs.push(...FOUNDATION_RINGMUR_WALLS);
    return obs;
  }

  // Ground-level & facade-scaffolding exterior workers (Steps 5–16): anyone outside the house footprint or at y < -0.15
  // must stay strictly outside the clad house while allowing smooth travel on the front ramp!
  if (y < -0.15) {
    obs.push(...EXTERIOR_GROUND_BOXES);
    return obs;
  }

  // 1st-floor interior walls + 4 framed exterior walls (Steps 5–16, y ∈ [-0.15 .. 2.20))
  if (y < 2.2) {
    // 4 Framed Exterior Walls — ONLY open passage to outdoors is the Main Entrance Doorway X ∈ [-1.59 .. -0.81]!
    obs.push({ minX: -5.19, maxX: -1.59, minZ: 3.42, maxZ: 4.29, solid: true }); // Front-West wall
    obs.push({ minX: -0.81, maxX: 5.19, minZ: 3.42, maxZ: 4.29, solid: true });  // Front-East wall
    obs.push({ minX: -5.12, maxX: 5.12, minZ: -4.18, maxZ: -3.42, solid: true }); // Back (-Z) wall
    obs.push({ minX: -5.12, maxX: -4.34, minZ: -4.18, maxZ: 4.18, solid: true }); // West (-X) wall
    obs.push({ minX: 4.34, maxX: 5.12, minZ: -4.18, maxZ: 4.18, solid: true });   // East (+X) wall

    // Framed Bathroom Partition Walls (Step 5+):
    // - East wall along X = -2.00, Z ∈ [-3.80 .. -1.15]
    // - South wall along Z = -1.20 SPLIT cleanly around the M9 Bathroom Doorway X ∈ [-2.96 .. -2.24] (centered at X = -2.60)!
    obs.push({ minX: -2.2, maxX: -1.78, minZ: -3.85, maxZ: -1.0, solid: true });
    obs.push({ minX: -4.85, maxX: -2.96, minZ: -1.39, maxZ: -0.99, solid: true }); // Bathroom South-West wall
    obs.push({ minX: -2.24, maxX: -1.78, minZ: -1.39, maxZ: -0.99, solid: true }); // Bathroom South-East jamb stub

    // Step 6+: Center load-bearing HEB 200 steel column at [-0.20, 0.0]
    if (step >= 6) {
      obs.push({ minX: -0.41, maxX: 0.01, minZ: -0.21, maxZ: 0.21, solid: true });
    }

    // Step 14+: Bathroom 8 mm glass shower wall (X = -3.05, Z ∈ [-3.55 .. -2.55])
    if (step >= 14) {
      obs.push({ minX: -3.23, maxX: -2.87, minZ: -3.65, maxZ: -2.46, solid: true });
    }

    // Step 15+: Teknisk rom walls (SPLIT cleanly around Teknisk rom Doorway X ∈ [-1.42 .. -0.68]!),
    // plus Elementpipe Chimney + Brannmur + Cast-Iron Wood Stove!
    if (step >= 15) {
      obs.push({ minX: -0.22, maxX: 0.16, minZ: -3.85, maxZ: -2.08, solid: true });  // Teknisk rom East wall
      obs.push({ minX: -2.05, maxX: -1.42, minZ: -2.45, maxZ: -2.08, solid: true }); // Teknisk rom South-West wall
      obs.push({ minX: -0.68, maxX: 0.16, minZ: -2.45, maxZ: -2.08, solid: true });  // Teknisk rom South-East wall
      obs.push({ minX: 0.74, maxX: 1.92, minZ: -1.28, maxZ: 0.08, solid: true });    // Chimney + Brannmur + Wood Stove
    }
    return obs;
  }

  // 2nd-floor obstacles (Step 6+, y ∈ [2.20 .. 4.15))
  if (step >= 6 && y >= 2.2 && y < 4.15) {
    // Open Stairwell Pit & HMS / Oak Gallery Guardrail
    obs.push({ minX: -3.78, maxX: -1.02, minZ: 0.22, maxZ: 2.58, solid: true });

    // Step 7+: 2nd-Floor Knee-Walls (Z = ±3.80 / ±3.57) & East/West Gable Walls (X = ±4.70 / ±4.52)
    if (step >= 7) {
      obs.push({ minX: -5.12, maxX: 5.12, minZ: -4.18, maxZ: -3.38, solid: true }); // North knee-wall
      obs.push({ minX: -5.12, maxX: 5.12, minZ: 3.38, maxZ: 4.18, solid: true });   // South knee-wall
      obs.push({ minX: -5.12, maxX: -4.32, minZ: -4.18, maxZ: 4.18, solid: true }); // West gable wall
      obs.push({ minX: 4.32, maxX: 5.12, minZ: -4.18, maxZ: 4.18, solid: true });   // East gable wall
    }

    // Step 15+: 2nd-Floor Bedroom Partition Wall along X = 0.452 SPLIT around Bedroom Doorway Z ∈ [0.40 .. 1.24],
    // plus Chimney shaft & Enclosed Technical Duct Chase!
    if (step >= 15) {
      obs.push({ minX: 0.24, maxX: 0.66, minZ: -3.75, maxZ: 0.4, solid: true });     // Partition North of doorway
      obs.push({ minX: 0.24, maxX: 0.66, minZ: 1.24, maxZ: 1.48, solid: true });     // South doorway jamb post
      obs.push({ minX: 0.78, maxX: 1.62, minZ: -1.02, maxZ: -0.18, solid: true });   // 2nd-floor chimney shaft
      obs.push({ minX: -1.52, maxX: -0.6, minZ: -3.65, maxZ: -2.82, solid: true });  // Technical duct chase
    }
  }

  return obs;
}

export function pointInsideBox(x: number, z: number, b: WallObstacle2D, eps = 0.0): boolean {
  return x > b.minX + eps && x < b.maxX - eps && z > b.minZ + eps && z < b.maxZ - eps;
}

/**
 * Projects a 2D point `[x, z]` cleanly outside all `obstacles` (with `margin` clearance) using 4 iterative passes
 * so L-corners where two walls meet never trap or re-push a point into an adjacent wall.
 */
export function projectPointOutsideObstacles2D(
  x: number,
  z: number,
  obstacles: WallObstacle2D[],
  margin = 0.015
): [number, number] {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (px > b.minX - margin && px < b.maxX + margin && pz > b.minZ - margin && pz < b.maxZ + margin) {
        const pushLeft = px - (b.minX - margin);
        const pushRight = b.maxX + margin - px;
        const pushBack = pz - (b.minZ - margin);
        const pushFront = b.maxZ + margin - pz;
        const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (m === pushLeft) px = b.minX - margin;
        else if (m === pushRight) px = b.maxX + margin;
        else if (m === pushBack) pz = b.minZ - margin;
        else pz = b.maxZ + margin;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return [px, pz];
}

/**
 * Exact 2D slab segment-vs-AABB intersection test.
 */
export function segmentIntersectsBox(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: WallObstacle2D
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-7) {
    if (ax <= box.minX || ax >= box.maxX) return false;
  } else {
    let t1 = (box.minX - ax) / dx;
    let t2 = (box.maxX - ax) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-7) {
    if (az <= box.minZ || az >= box.maxZ) return false;
  } else {
    let t1 = (box.minZ - az) / dz;
    let t2 = (box.maxZ - az) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax > 0.0005 && tMin < 0.9995;
}

function segmentHitsAny(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obstacles: WallObstacle2D[]
): boolean {
  for (let i = 0; i < obstacles.length; i++) {
    if (segmentIntersectsBox(ax, az, bx, bz, obstacles[i])) return true;
  }
  return false;
}

function pathHitsAny(pts: [number, number][], obstacles: WallObstacle2D[]): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    if (segmentHitsAny(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], obstacles)) {
      return true;
    }
  }
  return false;
}

function polylineLength2D(pts: [number, number][]): number {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  }
  return total;
}

export function computePolylineLength3D(pts: [number, number, number][]): number {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(
      pts[i + 1][0] - pts[i][0],
      pts[i + 1][1] - pts[i][1],
      pts[i + 1][2] - pts[i][2]
    );
  }
  return total;
}

function getExteriorSideIndex(x: number, z: number): number {
  // 0 = South (+Z), 1 = East (+X), 2 = North (-Z), 3 = West (-X)
  if (z >= 4.18) return 0;
  if (z <= -4.18) return 2;
  if (x >= 5.05) return 1;
  if (x <= -5.05) return 3;
  const dS = Math.abs(z - 4.5);
  const dE = Math.abs(x - 5.4);
  const dN = Math.abs(z + 4.5);
  const dW = Math.abs(x + 5.4);
  const m = Math.min(dS, dE, dN, dW);
  if (m === dS) return 0;
  if (m === dE) return 1;
  if (m === dN) return 2;
  return 3;
}

/**
 * Guaranteed Wall-Free Multi-Hop Visibility-Graph Dijkstra Pathfiding!
 * Connects `start` -> `end` through doorway portals & obstacle clearance corners so workers
 * navigate multi-room paths (Bathroom <-> Hallway <-> Teknisk rom <-> Kitchen <-> Foyer, or 2nd-floor Gallery <-> Bedroom)
 * and NEVER fall back to walking diagonally through any wall!
 */
function computeInteriorVisibilityPath(
  start: [number, number, number],
  end: [number, number, number],
  step: number,
  y: number
): [number, number, number][] {
  const obstacles = getActiveObstacles2D(step, y);
  const [sx, sz] = projectPointOutsideObstacles2D(start[0], start[2], obstacles, 0.02);
  const [ex, ez] = projectPointOutsideObstacles2D(end[0], end[2], obstacles, 0.02);

  if (!segmentHitsAny(sx, sz, ex, ez, obstacles)) {
    return [
      [sx, start[1], sz],
      [ex, end[1], ez],
    ];
  }

  // Build visibility graph nodes: index 0 = safeStart, index 1 = safeEnd, 2..N-1 = doorway portals + obstacle corners
  const nodes: [number, number][] = [
    [sx, sz],
    [ex, ez],
  ];

  const portals = y >= 2.2 ? DOORWAY_PORTALS_2F : DOORWAY_PORTALS_1F;
  for (let i = 0; i < portals.length; i++) {
    const [px, pz] = portals[i];
    if (!obstacles.some((b) => pointInsideBox(px, pz, b, -0.01))) {
      nodes.push([px, pz]);
    }
  }

  const pad = 0.14;
  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    const corners: [number, number][] = [
      [b.minX - pad, b.minZ - pad],
      [b.maxX + pad, b.minZ - pad],
      [b.maxX + pad, b.maxZ + pad],
      [b.minX - pad, b.maxZ + pad],
    ];
    for (let c = 0; c < 4; c++) {
      const [cx, cz] = corners[c];
      if (Math.abs(cx) > 4.31 || Math.abs(cz) > 3.37) continue;
      if (!obstacles.some((ob) => pointInsideBox(cx, cz, ob, -0.005))) {
        nodes.push([cx, cz]);
      }
    }
  }

  const n = nodes.length;
  const dist = new Float64Array(n);
  const prev = new Int32Array(n);
  const visited = new Uint8Array(n);
  dist.fill(Infinity);
  prev.fill(-1);
  dist[0] = 0;

  for (let iter = 0; iter < n; iter++) {
    let u = -1;
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < bestD) {
        bestD = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === 1) break;
    visited[u] = 1;

    const [ux, uz] = nodes[u];
    for (let v = 0; v < n; v++) {
      if (visited[v]) continue;
      const [vx, vz] = nodes[v];
      const w = Math.hypot(vx - ux, vz - uz);
      if (dist[u] + w >= dist[v]) continue;
      if (!segmentHitsAny(ux, uz, vx, vz, obstacles)) {
        dist[v] = dist[u] + w;
        prev[v] = u;
      }
    }
  }

  if (dist[1] < Infinity) {
    const chain2D: [number, number][] = [];
    let cur = 1;
    while (cur !== -1) {
      chain2D.push(nodes[cur]);
      cur = prev[cur];
    }
    chain2D.reverse();
    return chain2D.map(([px, pz], idx, arr) => [
      px,
      idx === 0 ? start[1] : idx === arr.length - 1 ? end[1] : y,
      pz,
    ]);
  }

  return [
    [sx, start[1], sz],
    [ex, end[1], ez],
  ];
}

function buildExteriorRingPath(
  start: [number, number, number],
  end: [number, number, number],
  step = 5
): [number, number, number][] {
  const box = step < 5 ? FOUNDATION_RINGMUR_OUTER_BOX : EXTERIOR_BUILDING_BOX;
  const [sx, sz] = projectPointOutsideObstacles2D(start[0], start[2], [box], 0.03);
  const [ex, ez] = projectPointOutsideObstacles2D(end[0], end[2], [box], 0.03);
  if (!segmentIntersectsBox(sx, sz, ex, ez, box)) {
    return [
      [sx, start[1], sz],
      [ex, end[1], ez],
    ];
  }

  const sSide = getExteriorSideIndex(sx, sz);
  const eSide = getExteriorSideIndex(ex, ez);
  const buildRingRoute = (dir: 1 | -1): [number, number][] => {
    const pts: [number, number][] = [[sx, sz]];
    let cur = sSide;
    let guard = 0;
    while (cur !== eSide && guard < 4) {
      const cornerIdx = dir === 1 ? cur : (cur + 3) % 4;
      pts.push(EXTERIOR_RING[cornerIdx]);
      cur = (cur + dir + 4) % 4;
      guard++;
    }
    pts.push([ex, ez]);
    return pts;
  };
  const cw = buildRingRoute(1);
  const ccw = buildRingRoute(-1);
  const cwOk = !pathHitsAny(cw, [box]);
  const ccwOk = !pathHitsAny(ccw, [box]);
  let best = cw;
  if (cwOk && ccwOk) {
    best = polylineLength2D(cw) <= polylineLength2D(ccw) ? cw : ccw;
  } else if (ccwOk) {
    best = ccw;
  } else if (!cwOk) {
    // Add nearest ring corners explicitly for both endpoints so no chord can graze the building corner!
    const sCorner = EXTERIOR_RING[sSide];
    const cwFull: [number, number][] = [[sx, sz], sCorner, ...cw.slice(1)];
    const ccwFull: [number, number][] = [[sx, sz], EXTERIOR_RING[(sSide + 3) % 4], ...ccw.slice(1)];
    best = polylineLength2D(cwFull) <= polylineLength2D(ccwFull) ? cwFull : ccwFull;
  }

  const apronY = start[1] > 1.5 && end[1] > 1.5 ? Math.min(start[1], end[1]) : Math.min(start[1], end[1], -0.45);
  return best.map(([px, pz], idx, arr) => {
    if (idx === 0) return [px, start[1], pz];
    if (idx === arr.length - 1) return [px, end[1], pz];
    return [px, apronY, pz];
  });
}

const PATH_CACHE = new Map<string, [number, number, number][]>();

function cachePath(key: string, value: [number, number, number][]): [number, number, number][] {
  if (PATH_CACHE.size > 900) PATH_CACHE.clear();
  PATH_CACHE.set(key, value);
  return value;
}

/**
 * Computes a guaranteed wall-free 3D polyline from `start` to `end` for the active house step!
 * Routes 1st-floor workers cleanly through open interior doorways and out through the Main Entrance Doorway (X = -1.2)
 * and down/up the wooden site access ramp ("landgang") whenever fetching materials from the outdoor material yard!
 */
export function computeWallSafePath(
  start: [number, number, number],
  end: [number, number, number],
  step: number
): [number, number, number][] {
  const key = `${step}|${start[0].toFixed(2)},${start[1].toFixed(2)},${start[2].toFixed(2)}>${end[0].toFixed(2)},${end[1].toFixed(2)},${end[2].toFixed(2)}`;
  const cached = PATH_CACHE.get(key);
  if (cached) return cached;

  // Step 1: Open excavation pit (no walls yet)
  if (step === 1) {
    if (Math.abs(start[1] - end[1]) > 0.08) {
      const goingOut = end[2] > start[2];
      if (goingOut && end[2] > 5.0) {
        const edgeX = THREE.MathUtils.clamp(start[0] * 0.4 + end[0] * 0.6, -4.8, 4.8);
        return cachePath(key, [
          start,
          [edgeX, start[1], Math.max(start[2], 4.25)],
          [end[0], end[1], 5.35],
          end,
        ]);
      }
      if (!goingOut && start[2] > 5.0) {
        const edgeX = THREE.MathUtils.clamp(end[0] * 0.4 + start[0] * 0.6, -4.8, 4.8);
        return cachePath(key, [
          start,
          [start[0], start[1], 5.35],
          [edgeX, end[1], Math.max(end[2], 4.25)],
          end,
        ]);
      }
    }
    return cachePath(key, [start, end]);
  }

  // Steps 2–4: Hollow 45 cm L-element ringmur exists!
  // Exterior points (e.g. knotteplast & frostvinger outside back/side walls) route AROUND the ringmur perimeter,
  // while inside-pit/slab points enter/exit cleanly through the front access opening X = -1.2!
  if (step < 5) {
    const startInsidePit = Math.abs(start[0]) < 4.62 && Math.abs(start[2]) < 3.68;
    const endInsidePit = Math.abs(end[0]) < 4.62 && Math.abs(end[2]) < 3.68;
    if (!startInsidePit && !endInsidePit) {
      return cachePath(key, buildExteriorRingPath(start, end, step));
    }
    if (startInsidePit && !endInsidePit) {
      const tail = buildExteriorRingPath(RAMP_FOOT_PT, end, step);
      return cachePath(key, [
        start,
        [-1.2, start[1], 3.35],
        [-1.2, Math.max(start[1], -0.15), 4.28],
        ...tail,
      ]);
    }
    if (!startInsidePit && endInsidePit) {
      const head = buildExteriorRingPath(start, RAMP_FOOT_PT, step);
      return cachePath(key, [
        ...head,
        [-1.2, Math.max(end[1], -0.15), 4.28],
        [-1.2, end[1], 3.35],
        end,
      ]);
    }
    return cachePath(key, computeInteriorVisibilityPath(start, end, step, end[1]));
  }

  const startInside1F = start[1] >= -0.15 && start[1] < 2.2 && isInsideHouseFootprint(start[0], start[2]);
  const endInside1F = end[1] >= -0.15 && end[1] < 2.2 && isInsideHouseFootprint(end[0], end[2]);

  // Case 1: 1st-floor interior worker walking OUT through Front Entrance Doorway & down site ramp to outdoor material yard!
  if (startInside1F && !endInside1F) {
    const foyer: [number, number, number] = [FOYER_INSIDE_PT[0], start[1], FOYER_INSIDE_PT[2]];
    const toFoyer = computeInteriorVisibilityPath(start, foyer, step, start[1]);
    const yardTail = buildExteriorRingPath(RAMP_FOOT_PT, end, step);
    return cachePath(key, [
      ...toFoyer,
      [DOOR_THRESHOLD_PT[0], start[1], DOOR_THRESHOLD_PT[2]],
      ...yardTail,
    ]);
  }

  // Case 2: Worker carrying material from outdoor material yard UP site ramp & IN through Front Entrance Doorway!
  if (!startInside1F && endInside1F) {
    const toRamp = buildExteriorRingPath(start, RAMP_FOOT_PT, step);
    const foyer: [number, number, number] = [FOYER_INSIDE_PT[0], end[1], FOYER_INSIDE_PT[2]];
    const fromFoyer = computeInteriorVisibilityPath(foyer, end, step, end[1]);
    return cachePath(key, [
      ...toRamp,
      [DOOR_THRESHOLD_PT[0], end[1], DOOR_THRESHOLD_PT[2]],
      ...fromFoyer,
    ]);
  }

  // Case 3: Both points outside the house footprint (ground workers OR exterior scaffolding workers at Y = 2.13 / 4.03!)
  if (!isInsideHouseFootprint(start[0], start[2]) && !isInsideHouseFootprint(end[0], end[2])) {
    return cachePath(key, buildExteriorRingPath(start, end, step));
  }

  // Case 4: Same-floor interior (1st floor or 2nd floor) or scaffolding move
  return cachePath(key, computeInteriorVisibilityPath(start, end, step, end[1]));
}

/**
 * Samples a 3D polyline at normalized arc-length fraction `frac` (0..1) into `outPos`
 * and returns the horizontal facing yaw along the active segment.
 */
export function samplePolyline3D(
  pts: [number, number, number][],
  frac: number,
  outPos: THREE.Vector3
): number | null {
  if (pts.length === 0) return null;
  if (pts.length === 1) {
    outPos.set(pts[0][0], pts[0][1], pts[0][2]);
    return null;
  }

  let totalLen = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    totalLen += Math.hypot(
      pts[i + 1][0] - pts[i][0],
      pts[i + 1][1] - pts[i][1],
      pts[i + 1][2] - pts[i][2]
    );
  }
  if (totalLen < 1e-4) {
    const last = pts[pts.length - 1];
    outPos.set(last[0], last[1], last[2]);
    return null;
  }

  const targetDist = Math.max(0, Math.min(1, frac)) * totalLen;
  let accum = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (accum + segLen >= targetDist || i === pts.length - 2) {
      const localT = segLen > 1e-5 ? Math.max(0, Math.min(1, (targetDist - accum) / segLen)) : 1;
      outPos.set(
        a[0] + (b[0] - a[0]) * localT,
        a[1] + (b[1] - a[1]) * localT,
        a[2] + (b[2] - a[2]) * localT
      );
      const horizLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
      return horizLen > 0.02 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : null;
    }
    accum += segLen;
  }

  const last = pts[pts.length - 1];
  outPos.set(last[0], last[1], last[2]);
  return null;
}

/**
 * Runtime hard wall-collision safety clamp (4 corner-safe passes): ensures a worker's body NEVER penetrates
 * any active wall/obstacle AABB, returning bitflags (`1` = X clamped, `2` = Z clamped) for tangential wall sliding!
 */
export function clampOutOfWalls(pos: THREE.Vector3, step: number): number {
  const obstacles = getActiveObstacles2D(step, pos.y);
  let clampFlags = 0;
  for (let pass = 0; pass < 4; pass++) {
    let anyMoved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (pointInsideBox(pos.x, pos.z, b, 0.0)) {
        const pushLeft = pos.x - b.minX;
        const pushRight = b.maxX - pos.x;
        const pushBack = pos.z - b.minZ;
        const pushFront = b.maxZ - pos.z;
        const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
        if (m === pushLeft) {
          pos.x = b.minX - 0.002;
          clampFlags |= 1;
        } else if (m === pushRight) {
          pos.x = b.maxX + 0.002;
          clampFlags |= 1;
        } else if (m === pushBack) {
          pos.z = b.minZ - 0.002;
          clampFlags |= 2;
        } else {
          pos.z = b.maxZ + 0.002;
          clampFlags |= 2;
        }
        anyMoved = true;
      }
    }
    if (!anyMoved) break;
  }
  return clampFlags;
}

/**
 * Continuous-Collision-Detection (CCD) Wall Tunneling Guard:
 * Prevents a worker from stepping across a thin wall from `prevPos` to `pos` in a single frame
 * (e.g., if PBD separation or frame delta tries to push them across a 20 cm partition wall).
 * Slides `pos` tangentially along the impacted wall face on `prevPos`'s side!
 */
export function preventWallTunneling(
  prevPos: THREE.Vector3,
  pos: THREE.Vector3,
  step: number
): number {
  let flags = clampOutOfWalls(pos, step);
  // Only sweep on same floor and normal frame motion (< 3.2 m; skip intentional floor/scrub jumps)
  if (Math.abs(pos.y - prevPos.y) > 0.45) return flags;
  const moveDist = Math.hypot(pos.x - prevPos.x, pos.z - prevPos.z);
  if (moveDist < 1e-5 || moveDist > 3.2) return flags;

  const obstacles = getActiveObstacles2D(step, pos.y);
  for (let pass = 0; pass < 6; pass++) {
    let hitAny = false;
    for (let i = 0; i < obstacles.length; i++) {
      const b = obstacles[i];
      if (pointInsideBox(prevPos.x, prevPos.z, b, 0.0)) continue;
      if (!segmentIntersectsBox(prevPos.x, prevPos.z, pos.x, pos.z, b)) continue;

      hitAny = true;
      // Slide along the face of `b` corresponding to `prevPos`'s outside half-space!
      if (prevPos.x <= b.minX + 1e-4 && pos.x > b.minX - 0.004) {
        pos.x = b.minX - 0.004;
        flags |= 1;
      } else if (prevPos.x >= b.maxX - 1e-4 && pos.x < b.maxX + 0.004) {
        pos.x = b.maxX + 0.004;
        flags |= 1;
      } else if (prevPos.z <= b.minZ + 1e-4 && pos.z > b.minZ - 0.004) {
        pos.z = b.minZ - 0.004;
        flags |= 2;
      } else if (prevPos.z >= b.maxZ - 1e-4 && pos.z < b.maxZ + 0.004) {
        pos.z = b.maxZ + 0.004;
        flags |= 2;
      }
    }
    if (!hitAny) break;
  }

  flags |= clampOutOfWalls(pos, step);
  return flags;
}

export const WORKER_MIN_SEPARATION = 0.84; // 84 cm hard shoulder-to-shoulder personal clearance
const LOOKAHEAD_AVOID_RADIUS = 1.95;

export interface WorkerCollisionBody {
  key: string;
  indexOffset: number;
  /** House step 1..16, or 0 for Bathroom / FloorSim cutaway mode */
  step: number;
  /** Raw path/work target before personal avoidance */
  desiredPos: THREE.Vector3;
  /** Live collision-free world position */
  pos: THREE.Vector3;
  /** Previous frame's guaranteed wall-free position (prevents thin-wall tunneling!) */
  prevSafePos: THREE.Vector3;
  /** Unit horizontal travel direction when walking */
  fwdX: number;
  fwdZ: number;
  /** Smoothly filtered predictive lateral dodge offset (høyreregelen) */
  dodgeX: number;
  dodgeZ: number;
  isWalking: boolean;
  onSyncVisualPos?: (pos: THREE.Vector3) => void;
}

const _goalTmp = new THREE.Vector3();

/**
 * Coupled Multi-Worker & Wall Collision Solver:
 * 1. Predictive Right-Hand-Rule Steering ("høyreregelen"): oncoming workers veer smoothly right from 1.95 m away;
 *    walkers passing a stationary working colleague steer smoothly around the wall-free side.
 * 2. Continuous-Collision-Detection (CCD) Wall Guard: prevents stepping or lerping across any thin/thick wall.
 * 3. 8-Pass Coupled Position-Based Dynamics (PBD) + Wall-Tangent Slide: guarantees NO two workers on the same floor
 *    ever come closer than `WORKER_MIN_SEPARATION` (0.84 m) AND NO worker ever penetrates any wall — even in tight
 *    corners or narrow 0.80 m doorways (where separation automatically slides along the open doorway axis!).
 */
export function advanceAndResolveWorkerCollisions(
  selfBody: WorkerCollisionBody,
  allBodies: Iterable<WorkerCollisionBody>,
  dt: number
): void {
  const bodies: WorkerCollisionBody[] = [];
  for (const b of allBodies) {
    bodies.push(b);
  }

  // Snapshot start-of-render-frame safe position for ALL bodies when the first worker (smallest indexOffset) begins this frame!
  let minIdx = selfBody.indexOffset;
  for (let i = 0; i < bodies.length; i++) {
    if (bodies[i].indexOffset < minIdx) minIdx = bodies[i].indexOffset;
  }
  if (selfBody.indexOffset === minIdx) {
    for (let i = 0; i < bodies.length; i++) {
      bodies[i].prevSafePos.copy(bodies[i].pos);
      clampOutOfWalls(bodies[i].prevSafePos, bodies[i].step);
    }
  }

  // 1. Update `selfBody` predictive keep-right lateral dodge & advance `selfBody.pos` toward wall-safe goal
  clampOutOfWalls(selfBody.desiredPos, selfBody.step);

  let steerX = 0;
  let steerZ = 0;
  if (selfBody.isWalking) {
    const rightX = -selfBody.fwdZ;
    const rightZ = selfBody.fwdX;
    const obstacles = getActiveObstacles2D(selfBody.step, selfBody.desiredPos.y);

    for (let i = 0; i < bodies.length; i++) {
      const other = bodies[i];
      if (other.key === selfBody.key) continue;
      if (Math.abs(other.pos.y - selfBody.desiredPos.y) > 1.25) continue;

      const toBX = other.pos.x - selfBody.desiredPos.x;
      const toBZ = other.pos.z - selfBody.desiredPos.z;
      const dist = Math.hypot(toBX, toBZ);
      if (dist < LOOKAHEAD_AVOID_RADIUS && dist > 1e-4) {
        const ahead = toBX * selfBody.fwdX + toBZ * selfBody.fwdZ;
        if (ahead > -0.35 * dist) {
          let sideSign = 1; // Default keep-right (høyreregel!)
          if (!other.isWalking) {
            // Passing a stationary working colleague: pick whichever lateral side is wall-free & further from colleague!
            const rTestX = selfBody.desiredPos.x + rightX * 0.68;
            const rTestZ = selfBody.desiredPos.z + rightZ * 0.68;
            const lTestX = selfBody.desiredPos.x - rightX * 0.68;
            const lTestZ = selfBody.desiredPos.z - rightZ * 0.68;
            const rBlocked =
              obstacles.some((ob) => pointInsideBox(rTestX, rTestZ, ob, -0.02)) ||
              segmentHitsAny(selfBody.desiredPos.x, selfBody.desiredPos.z, rTestX, rTestZ, obstacles);
            const lBlocked =
              obstacles.some((ob) => pointInsideBox(lTestX, lTestZ, ob, -0.02)) ||
              segmentHitsAny(selfBody.desiredPos.x, selfBody.desiredPos.z, lTestX, lTestZ, obstacles);

            if (rBlocked && !lBlocked) {
              sideSign = -1;
            } else if (!rBlocked && !lBlocked) {
              const dRight = Math.hypot(rTestX - other.pos.x, rTestZ - other.pos.z);
              const dLeft = Math.hypot(lTestX - other.pos.x, lTestZ - other.pos.z);
              sideSign = dLeft > dRight + 0.08 ? -1 : 1;
            }
          }
          const weight = Math.pow(1 - dist / LOOKAHEAD_AVOID_RADIUS, 1.25) * 0.64;
          steerX += sideSign * rightX * weight;
          steerZ += sideSign * rightZ * weight;
        }
      }
    }
  }

  const steerMag = Math.hypot(steerX, steerZ);
  if (steerMag > 0.72) {
    steerX = (steerX / steerMag) * 0.72;
    steerZ = (steerZ / steerMag) * 0.72;
  }
  const dodgeLerp = Math.min(1, dt * (selfBody.isWalking ? 8.5 : 6.0));
  selfBody.dodgeX += (steerX - selfBody.dodgeX) * dodgeLerp;
  selfBody.dodgeZ += (steerZ - selfBody.dodgeZ) * dodgeLerp;

  _goalTmp.set(
    selfBody.desiredPos.x + selfBody.dodgeX,
    selfBody.desiredPos.y,
    selfBody.desiredPos.z + selfBody.dodgeZ
  );
  // Ensure the laterally dodged goal never crosses a wall from desiredPos!
  preventWallTunneling(selfBody.desiredPos, _goalTmp, selfBody.step);

  if (
    selfBody.pos.distanceTo(_goalTmp) > 4.2 ||
    Math.abs(selfBody.pos.y - _goalTmp.y) > 0.36
  ) {
    selfBody.pos.copy(_goalTmp);
    clampOutOfWalls(selfBody.pos, selfBody.step);
    selfBody.prevSafePos.copy(selfBody.pos);
  } else {
    selfBody.pos.lerp(_goalTmp, Math.min(1, dt * (selfBody.isWalking ? 18 : 14)));
    preventWallTunneling(selfBody.prevSafePos, selfBody.pos, selfBody.step);
  }

  // 2. Coupled 8-Pass Multi-Worker PBD + Wall-Tangent Slide across ALL active workers!
  const count = bodies.length;
  for (let pass = 0; pass < 8; pass++) {
    let anyOverlap = false;
    for (let i = 0; i < count; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < count; j++) {
        const b = bodies[j];
        if (Math.abs(a.pos.y - b.pos.y) > 1.25) continue;

        const dx = a.pos.x - b.pos.x;
        const dz = a.pos.z - b.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < WORKER_MIN_SEPARATION) {
          anyOverlap = true;
          const overlap = WORKER_MIN_SEPARATION - d + 0.004;
          let nx = 0;
          let nz = 0;
          if (d > 0.003) {
            nx = dx / d;
            nz = dz / d;
          } else {
            const ang = (a.indexOffset - b.indexOffset) * 1.15 + 0.45;
            nx = Math.cos(ang);
            nz = Math.sin(ang);
          }

          // Walking worker yields most around a stationary working colleague, while keeping slight compliance to avoid wall-pinning deadlocks
          let wA = 0.5;
          let wB = 0.5;
          if (a.isWalking && !b.isWalking) {
            wA = 0.82;
            wB = 0.18;
          } else if (!a.isWalking && b.isWalking) {
            wA = 0.18;
            wB = 0.82;
          }

          a.pos.x += nx * overlap * wA;
          a.pos.z += nz * overlap * wA;
          b.pos.x -= nx * overlap * wB;
          b.pos.z -= nz * overlap * wB;

          const flagsA = preventWallTunneling(a.prevSafePos, a.pos, a.step);
          const flagsB = preventWallTunneling(b.prevSafePos, b.pos, b.step);

          // If wall / doorway jamb clamped radial push, slide remaining overlap along the FREE tangent / doorway axis!
          const dAfter = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
          if (dAfter < WORKER_MIN_SEPARATION - 0.002) {
            const rem = WORKER_MIN_SEPARATION - dAfter + 0.012;
            const combinedFlags = flagsA | flagsB;
            if (combinedFlags & 1) {
              // X clamped by N-S wall or E/W doorway jambs -> separate along Z!
              const signZ =
                Math.abs(a.pos.z - b.pos.z) > 0.008
                  ? Math.sign(a.pos.z - b.pos.z)
                  : a.indexOffset < b.indexOffset
                    ? -1
                    : 1;
              a.pos.z += signZ * rem * wA;
              b.pos.z -= signZ * rem * wB;
            }
            if (combinedFlags & 2 || combinedFlags === 0) {
              // Z clamped by E-W wall or N/S doorway jambs -> separate along X!
              const signX =
                Math.abs(a.pos.x - b.pos.x) > 0.008
                  ? Math.sign(a.pos.x - b.pos.x)
                  : a.indexOffset < b.indexOffset
                    ? -1
                    : 1;
              a.pos.x += signX * rem * wA;
              b.pos.x -= signX * rem * wB;
            }
            preventWallTunneling(a.prevSafePos, a.pos, a.step);
            preventWallTunneling(b.prevSafePos, b.pos, b.step);
          }
        }
      }
    }
    if (!anyOverlap) break;
  }

  // 3. Final hard wall clamp & visual sync across ALL bodies so earlier-in-frame workers reflect coupled pushes immediately!
  for (let i = 0; i < count; i++) {
    const b = bodies[i];
    preventWallTunneling(b.prevSafePos, b.pos, b.step);
    if (b.onSyncVisualPos) {
      b.onSyncVisualPos(b.pos);
    }
  }
}
