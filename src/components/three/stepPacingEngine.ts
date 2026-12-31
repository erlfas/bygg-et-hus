import { getHouseWorkersForStep } from '../../data/workerAssignments';
import { getHouseWorkerBuildTrack } from '../../data/workerBuildTracks';
import {
  CARRY_PHYSICS,
  EMPTY_WALK_SPEED_MPS,
  PICKUP_HOIST_DURATION_SEC,
  getTrestleBaseY,
  resolveDepotPickupPos,
  shouldReuseCarriedPack,
} from '../../data/materialDepots';
import { computePolylineLength3D, computeWallSafePath } from './workerNavigation';

const NUM_BINS = 1000;

interface StepPacingTable {
  /** Instantaneous dt/dp (real seconds per 1.0 stepProgress at 1x speed) across 1000 uniform bins */
  binRates: Float32Array;
  /** Exact integrated total step duration in real seconds at 1x speed */
  totalDurationSec: number;
}

const PACING_CACHE = new Map<number, StepPacingTable>();

function buildStepPacingTable(step: number): StepPacingTable {
  const cached = PACING_CACHE.get(step);
  if (cached) return cached;

  const workers = getHouseWorkersForStep(step);
  const tracks = workers.map((_, wi) => getHouseWorkerBuildTrack(step, wi));

  // Precompute exact physical seconds (fetch at 1.42 m/s + carry at load-class m/s + hands-on placement/tool work)
  // for every segment of every worker in this step.
  const segRealSecs: number[][] = tracks.map((track, wi) =>
    track.map((seg, i) => {
      const prevSeg = i > 0 ? track[i - 1] : seg;
      const tBase = getTrestleBaseY(seg.standPos);
      const prevTBase = getTrestleBaseY(prevSeg.standPos);
      const floorStartPos: [number, number, number] =
        prevTBase !== null ? [prevSeg.standPos[0], prevTBase, prevSeg.standPos[2]] : prevSeg.standPos;
      const floorEndPos: [number, number, number] =
        tBase !== null ? [seg.standPos[0], tBase, seg.standPos[2]] : seg.standPos;
      const travelDist = Math.hypot(
        floorEndPos[0] - floorStartPos[0],
        floorEndPos[1] - floorStartPos[1],
        floorEndPos[2] - floorStartPos[2]
      );
      const isElevationChange = Math.abs(floorEndPos[1] - floorStartPos[1]) > 0.65;
      const reusePack = shouldReuseCarriedPack(seg.carry, prevSeg.carry, travelDist, i);

      if (seg.carry !== 'none' && !isElevationChange && !reusePack) {
        const pickupPos = resolveDepotPickupPos(step, seg.carry, floorEndPos, wi);
        const carryProf = CARRY_PHYSICS[seg.carry];
        const fetchPath = computeWallSafePath(floorStartPos, pickupPos, step);
        const carryPath = computeWallSafePath(pickupPos, floorEndPos, step);
        const distFetch = computePolylineLength3D(fetchPath);
        const distCarry = computePolylineLength3D(carryPath);
        const skipBeat0 = distFetch <= 0.35;
        const tFetchSec = skipBeat0 ? 0 : distFetch / EMPTY_WALK_SPEED_MPS;
        const tCarrySec = distCarry / carryProf.walkSpeedMps;
        const tPreArrival = tFetchSec + PICKUP_HOIST_DURATION_SEC + tCarrySec;
        // Pre-arrival occupies [walkStart .. 0.44] (empty walk + 1.25 s stationary stack pickup/hoist + loaded carry walk),
        // leaving 56% of segment for unshoulder & put-down (0.44..0.56) and tool fastening (0.56..1.00)
        return Math.max(tPreArrival / 0.44, tPreArrival + 3.6);
      }

      const safeDirectPath =
        !isElevationChange && travelDist > 0.12
          ? computeWallSafePath(floorStartPos, floorEndPos, step)
          : [floorStartPos, floorEndPos];
      const directLen = computePolylineLength3D(safeDirectPath);
      const tWalk = !isElevationChange && directLen > 0.12 ? directLen / EMPTY_WALK_SPEED_MPS : 0;
      return Math.max(tWalk / 0.36, tWalk + 2.8);
    })
  );

  // Overlap-based bin accumulation: every segment overlapping [binLo, binHi] enforces its required rate
  // so even sub-0.003 segments (e.g. 71 balusters or 90 roof battens) NEVER get missed or rushed!
  const rawBins = new Float32Array(NUM_BINS);
  rawBins.fill(45);
  for (let wi = 0; wi < tracks.length; wi++) {
    const tr = tracks[wi];
    for (let si = 0; si < tr.length; si++) {
      const s = tr[si];
      const sDur = Math.max(0.0005, s.end - s.start);
      const rate = segRealSecs[wi][si] / sDur;
      const b0 = Math.max(0, Math.min(NUM_BINS - 1, Math.floor(s.start * NUM_BINS)));
      const b1 = Math.max(b0, Math.min(NUM_BINS - 1, Math.floor((s.end - 1e-7) * NUM_BINS)));
      for (let b = b0; b <= b1; b++) {
        if (rate > rawBins[b]) {
          rawBins[b] = rate;
        }
      }
    }
  }

  // Gentle 3-tap upper-envelope smoothing so micro-phase transitions feel fluid while never rushing any walk!
  const binRates = new Float32Array(NUM_BINS);
  let totalDurationSec = 0;
  for (let b = 0; b < NUM_BINS; b++) {
    const prev = rawBins[Math.max(0, b - 1)];
    const curr = rawBins[b];
    const next = rawBins[Math.min(NUM_BINS - 1, b + 1)];
    const avg = 0.2 * prev + 0.6 * curr + 0.2 * next;
    const rate = Math.max(curr, avg);
    binRates[b] = rate;
    totalDurationSec += rate / NUM_BINS;
  }

  const table: StepPacingTable = { binRates, totalDurationSec };
  PACING_CACHE.set(step, table);
  return table;
}

/**
 * Returns the instantaneous physical dt/dp rate (seconds per 1.0 stepProgress at 1x speed) at `progress` in `step`.
 */
export function getInstantaneousStepRateSec(step: number, progress: number): number {
  const { binRates } = buildStepPacingTable(step);
  const clamped = Math.max(0, Math.min(0.999999, progress));
  const idx = Math.min(NUM_BINS - 1, Math.floor(clamped * NUM_BINS));
  return binRates[idx];
}

/**
 * Integrates the exact real-time duration (in seconds at 1x speed) that `BuildSequenceClock` spends inside `[start, end]`.
 * Ensures `ConstructionWorker3D`'s walking window matches the live simulation clock to the millisecond!
 */
export function getSegmentRealDurationSec(step: number, start: number, end: number): number {
  const { binRates } = buildStepPacingTable(step);
  const a = Math.max(0, Math.min(1, start));
  const b = Math.max(a + 0.0005, Math.min(1, end));
  const binWidth = 1 / NUM_BINS;
  const firstBin = Math.min(NUM_BINS - 1, Math.floor(a * NUM_BINS));
  const lastBin = Math.min(NUM_BINS - 1, Math.floor((b - 1e-7) * NUM_BINS));

  let sumSec = 0;
  for (let i = firstBin; i <= lastBin; i++) {
    const binLo = i * binWidth;
    const binHi = binLo + binWidth;
    const overlap = Math.max(0, Math.min(b, binHi) - Math.max(a, binLo));
    sumSec += binRates[i] * overlap;
  }
  return Math.max(0.5, sumSec);
}

export function getIntegratedStepDurationSec(step: number): number {
  return buildStepPacingTable(step).totalDurationSec;
}
