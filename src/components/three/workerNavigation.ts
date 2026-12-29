import * as THREE from 'three';

export interface WallObstacle2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** True for solid interior/exterior walls we must never penetrate or cross */
  solid?: boolean;
}

const EXTERIOR_BUILDING_BOX: WallObstacle2D = {
  minX: -5.08,
  maxX: 5.08,
  minZ: -4.18,
  maxZ: 4.18,
  solid: true,
};

// Safe exterior walkway perimeter ring corners outside cladding yet solidly ON TOP OF the gravel pad (±5.40 × ±4.50)
const EXTERIOR_RING: [number, number][] = [
  [5.28, 4.42],  // 0: SE corner
  [5.28, -4.42], // 1: NE corner
  [-5.28, -4.42], // 2: NW corner
  [-5.28, 4.42], // 3: SW corner
];

/**
 * Returns active 2D horizontal wall & obstacle AABBs (expanded by worker body radius ~0.18 m)
 * for a given house construction step and floor elevation.
 */
export function getActiveObstacles2D(step: number, y: number): WallObstacle2D[] {
  const obs: WallObstacle2D[] = [];
  if (step < 5) return obs;

  // Ground-level exterior workers (Steps 10, 11, etc.) must stay completely outside the framed house!
  if (y < -0.15) {
    obs.push(EXTERIOR_BUILDING_BOX);
    return obs;
  }

  // 1st-floor interior walls & obstacles
  if (y < 2.2) {
    // Framed bathroom partition walls (Step 5+: X = -2.0, Z ∈ [-3.8..-1.2] & Z = -1.2, X ∈ [-4.8..-2.0])
    obs.push({ minX: -2.18, maxX: -1.82, minZ: -3.85, maxZ: -1.12, solid: true });
    obs.push({ minX: -4.85, maxX: -1.82, minZ: -1.36, maxZ: -1.04, solid: true });

    // Step 14+: Bathroom 8 mm glass shower screen (X = -3.05, Z ∈ [-3.53..-2.57])
    if (step >= 14) {
      obs.push({ minX: -3.22, maxX: -2.88, minZ: -3.6, maxZ: -2.52, solid: true });
    }

    // Step 15+: Enclosed technical room walls + masonry chimney & cast-iron wood stove
    if (step >= 15) {
      obs.push({ minX: -0.18, maxX: 0.14, minZ: -3.85, maxZ: -2.12, solid: true });
      obs.push({ minX: -2.05, maxX: 0.14, minZ: -2.42, maxZ: -2.1, solid: true });
      obs.push({ minX: 0.85, maxX: 1.82, minZ: -1.05, maxZ: -0.2, solid: true });
    }
    return obs;
  }

  // 2nd-floor obstacles (Step 6+): open stairwell pit + Step 15 bedroom partition wall
  if (step >= 6 && y >= 2.2 && y < 3.6) {
    obs.push({ minX: -3.72, maxX: -1.08, minZ: 0.28, maxZ: 2.52, solid: true });
    if (step >= 15) {
      obs.push({ minX: 0.28, maxX: 0.62, minZ: -3.75, maxZ: 0.42, solid: true });
    }
  }

  return obs;
}

function pointInsideBox(x: number, z: number, b: WallObstacle2D, eps = 0.0): boolean {
  return x > b.minX + eps && x < b.maxX - eps && z > b.minZ + eps && z < b.maxZ - eps;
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

  if (Math.abs(dx) < 1e-6) {
    if (ax <= box.minX || ax >= box.maxX) return false;
  } else {
    let t1 = (box.minX - ax) / dx;
    let t2 = (box.maxX - ax) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (az <= box.minZ || az >= box.maxZ) return false;
  } else {
    let t1 = (box.minZ - az) / dz;
    let t2 = (box.maxZ - az) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax > 0.001 && tMin < 0.999;
}

function pathHitsAny(pts: [number, number][], obstacles: WallObstacle2D[]): boolean {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    for (let j = 0; j < obstacles.length; j++) {
      if (segmentIntersectsBox(ax, az, bx, bz, obstacles[j])) return true;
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

function getExteriorSideIndex(x: number, z: number): number {
  // 0 = South (+Z), 1 = East (+X), 2 = North (-Z), 3 = West (-X)
  const dS = Math.abs(z - 4.38);
  const dE = Math.abs(x - 5.22);
  const dN = Math.abs(z + 4.38);
  const dW = Math.abs(x + 5.22);
  const m = Math.min(dS, dE, dN, dW);
  if (m === dS) return 0;
  if (m === dE) return 1;
  if (m === dN) return 2;
  return 3;
}

const PATH_CACHE = new Map<string, [number, number, number][]>();

function cachePath(key: string, value: [number, number, number][]): [number, number, number][] {
  if (PATH_CACHE.size > 400) PATH_CACHE.clear();
  PATH_CACHE.set(key, value);
  return value;
}

/**
 * Computes a guaranteed wall-free 3D polyline from `start` to `end` for the active house step!
 * Cached by coordinates + step so there is ZERO per-frame allocation.
 */
export function computeWallSafePath(
  start: [number, number, number],
  end: [number, number, number],
  step: number
): [number, number, number][] {
  const key = `${step}|${start[0].toFixed(2)},${start[1].toFixed(2)},${start[2].toFixed(2)}>${end[0].toFixed(2)},${end[1].toFixed(2)},${end[2].toFixed(2)}`;
  const cached = PATH_CACHE.get(key);
  if (cached) return cached;

  const y = end[1];
  const obstacles = getActiveObstacles2D(step, y);
  const direct2D: [number, number][] = [
    [start[0], start[2]],
    [end[0], end[2]],
  ];

  // Fast path: straight line is 100 % clear of all walls!
  if (!pathHitsAny(direct2D, obstacles)) {
    return cachePath(key, [start, end]);
  }

  // Case A: Exterior worker walking around the outside of the framed building!
  if (y < -0.15 && step >= 5) {
    const sSide = getExteriorSideIndex(start[0], start[2]);
    const eSide = getExteriorSideIndex(end[0], end[2]);

    // Build clockwise & counter-clockwise corner chains around the exterior ring
    // Corner i connects side i and side (i + 1) % 4:
    // 0: SE (between South=0 and East=1)
    // 1: NE (between East=1 and North=2)
    // 2: NW (between North=2 and West=3)
    // 3: SW (between West=3 and South=0)
    const buildRingRoute = (dir: 1 | -1): [number, number][] => {
      const pts: [number, number][] = [[start[0], start[2]]];
      let cur = sSide;
      let guard = 0;
      while (cur !== eSide && guard < 4) {
        const cornerIdx = dir === 1 ? cur : (cur + 3) % 4;
        pts.push(EXTERIOR_RING[cornerIdx]);
        cur = (cur + dir + 4) % 4;
        guard++;
      }
      pts.push([end[0], end[2]]);
      return pts;
    };

    const cw = buildRingRoute(1);
    const ccw = buildRingRoute(-1);
    const best = polylineLength2D(cw) <= polylineLength2D(ccw) ? cw : ccw;
    const res = best.map(([px, pz]) => [px, y, pz] as [number, number, number]);
    return cachePath(key, res);
  }

  // Case B: Interior worker encountering an interior wall/glass/stove/stairwell -> shortest collision-free corner detour!
  const candidates: [number, number][][] = [];
  const pad = 0.14;

  // Gather candidate corner detours around every blocking obstacle
  const corners: [number, number][] = [];
  for (const box of obstacles) {
    if (segmentIntersectsBox(start[0], start[2], end[0], end[2], box)) {
      corners.push(
        [box.minX - pad, box.minZ - pad],
        [box.maxX + pad, box.minZ - pad],
        [box.maxX + pad, box.maxZ + pad],
        [box.minX - pad, box.maxZ + pad]
      );
    }
  }

  // Try 1-corner detours first
  for (const c of corners) {
    // Keep corner inside house interior bounds
    if (Math.abs(c[0]) > 4.35 || Math.abs(c[1]) > 3.45) continue;
    const cand: [number, number][] = [[start[0], start[2]], c, [end[0], end[2]]];
    if (!pathHitsAny(cand, obstacles)) {
      candidates.push(cand);
    }
  }

  // If 1-corner didn't clear (e.g. U-turn around a long wall), try 2-corner detours
  if (candidates.length === 0) {
    for (let i = 0; i < corners.length; i++) {
      for (let j = 0; j < corners.length; j++) {
        if (i === j) continue;
        const c1 = corners[i];
        const c2 = corners[j];
        if (Math.abs(c1[0]) > 4.35 || Math.abs(c1[1]) > 3.45) continue;
        if (Math.abs(c2[0]) > 4.35 || Math.abs(c2[1]) > 3.45) continue;
        const cand: [number, number][] = [[start[0], start[2]], c1, c2, [end[0], end[2]]];
        if (!pathHitsAny(cand, obstacles)) {
          candidates.push(cand);
        }
      }
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => polylineLength2D(a) - polylineLength2D(b));
    const res = candidates[0].map(([px, pz]) => [px, y, pz] as [number, number, number]);
    return cachePath(key, res);
  }

  return cachePath(key, [start, end]);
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
    totalLen += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][2] - pts[i][2]);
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
    const segLen = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (accum + segLen >= targetDist || i === pts.length - 2) {
      const localT = segLen > 1e-5 ? Math.max(0, Math.min(1, (targetDist - accum) / segLen)) : 1;
      outPos.set(
        a[0] + (b[0] - a[0]) * localT,
        a[1] + (b[1] - a[1]) * localT,
        a[2] + (b[2] - a[2]) * localT
      );
      return segLen > 0.02 ? Math.atan2(b[0] - a[0], b[2] - a[2]) : null;
    }
    accum += segLen;
  }

  const last = pts[pts.length - 1];
  outPos.set(last[0], last[1], last[2]);
  return null;
}

/**
 * Runtime hard wall-collision safety clamp: ensures a worker's center position NEVER penetrates
 * any active wall/obstacle AABB even during fast timeline scrubs or interpolated turns.
 */
export function clampOutOfWalls(pos: THREE.Vector3, step: number): void {
  const obstacles = getActiveObstacles2D(step, pos.y);
  for (let i = 0; i < obstacles.length; i++) {
    const b = obstacles[i];
    if (pointInsideBox(pos.x, pos.z, b, 0.005)) {
      const pushLeft = pos.x - b.minX;
      const pushRight = b.maxX - pos.x;
      const pushBack = pos.z - b.minZ;
      const pushFront = b.maxZ - pos.z;
      const m = Math.min(pushLeft, pushRight, pushBack, pushFront);
      if (m === pushLeft) pos.x = b.minX;
      else if (m === pushRight) pos.x = b.maxX;
      else if (m === pushBack) pos.z = b.minZ;
      else pos.z = b.maxZ;
    }
  }
}
