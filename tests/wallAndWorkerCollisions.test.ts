import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { getHouseWorkersForStep } from '../src/data/workerAssignments';
import { getHouseWorkerBuildTrack } from '../src/data/workerBuildTracks';
import {
  CARRY_PHYSICS,
  EMPTY_WALK_SPEED_MPS,
  getTrestleBaseY,
  resolveDepotPickupPos,
  shouldReuseCarriedPack,
} from '../src/data/materialDepots';
import {
  advanceAndResolveWorkerCollisions,
  clampOutOfWalls,
  computePolylineLength3D,
  computeWallSafePath,
  getActiveObstacles2D,
  pointInsideBox,
  preventWallTunneling,
  samplePolyline3D,
  segmentIntersectsBox,
  WORKER_MIN_SEPARATION,
  WorkerCollisionBody,
} from '../src/components/three/workerNavigation';
import {
  getInstantaneousStepRateSec,
  getSegmentRealDurationSec,
} from '../src/components/three/stepPacingEngine';

function assertPathWallFree(path: [number, number, number][], step: number, context: string) {
  assert.ok(path.length >= 2, `Path must have >= 2 points (${context})`);
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const midY = (a[1] + b[1]) * 0.5;
    const obstacles = getActiveObstacles2D(step, midY);
    for (const box of obstacles) {
      assert.equal(
        segmentIntersectsBox(a[0], a[2], b[0], b[2], box),
        false,
        `Wall hit (${context}): (${a[0].toFixed(2)},${a[1].toFixed(2)},${a[2].toFixed(2)})->(${b[0].toFixed(2)},${b[1].toFixed(2)},${b[2].toFixed(2)}) vs [${box.minX},${box.maxX}]×[${box.minZ},${box.maxZ}]`
      );
    }
  }
}

function steadyWalkEase(u: number): number {
  const x = Math.max(0, Math.min(1, u));
  const r = 0.08;
  const vMax = 1 / (1 - r);
  if (x < r) return 0.5 * (vMax / r) * x * x;
  if (x > 1 - r) {
    const d = 1 - x;
    return 1 - 0.5 * (vMax / r) * d * d;
  }
  return 0.5 * vMax * r + vMax * (x - r);
}

describe('Wall Impenetrability, Doorway Routing & Coupled Worker-to-Worker Collision Avoidance', () => {
  it('routes multi-room interior and outdoor trips strictly through open doorways and ramps (never through walls!)', () => {
    // 1. Bathroom interior <-> Outdoor material yard (Step 14 & Step 15): must pass Bathroom M9 Door (X ≈ -2.6, Z ≈ -1.2) AND Main Entrance (X ≈ -1.2, Z ≈ 3.98)
    const bathToYard = computeWallSafePath([-3.6, 0.0, -2.6], [2.85, -0.89, 5.75], 14);
    assertPathWallFree(bathToYard, 14, 'Bathroom -> Outdoor Yard Step 14');
    assert.ok(
      bathToYard.some((p) => Math.abs(p[0] - -2.6) < 0.35 && p[2] > -1.7 && p[2] < -0.6),
      'Bathroom route must pass cleanly through M9 Bathroom Doorway at X = -2.60'
    );
    assert.ok(
      bathToYard.some((p) => Math.abs(p[0] - -1.2) < 0.35 && Math.abs(p[2] - 3.98) < 0.25),
      '1st-floor outdoor route must pass cleanly through Main Entrance Doorway threshold at X = -1.20'
    );

    // 2. Step 15 Technical Room interior <-> Kitchen / Outdoor Yard: must pass Teknisk rom Doorway (X ≈ -1.05, Z ≈ -2.26)
    const techToKitchen = computeWallSafePath([-1.1, 0.0, -3.1], [2.6, 0.0, -1.8], 15);
    assertPathWallFree(techToKitchen, 15, 'Teknisk rom -> Kitchen Step 15');
    assert.ok(
      techToKitchen.some((p) => Math.abs(p[0] - -1.05) < 0.35 && p[2] > -2.75 && p[2] < -1.75),
      'Teknisk rom route must pass cleanly through Teknisk rom Doorway at X = -1.05'
    );

    // 3. Step 15 2nd-Floor Bedroom <-> West Gallery (around open Stairwell & through Bedroom Doorway Z ≈ 0.82)
    const bedToGallery = computeWallSafePath([2.4, 2.8, -2.1], [-4.0, 2.8, 1.4], 15);
    assertPathWallFree(bedToGallery, 15, '2nd-Floor Bedroom -> West Gallery Step 15');
    assert.ok(
      bedToGallery.some((p) => p[0] > -0.1 && p[0] < 1.0 && Math.abs(p[2] - 0.82) < 0.35),
      '2nd-floor cross-partition route must pass through Bedroom Doorway at Z = 0.82'
    );

    // 4. Step 2 exterior knotteplast behind Back ringmur -> Front material yard: must walk AROUND ringmur perimeter
    const backRingmurToYard = computeWallSafePath([0.0, -0.45, -4.45], [3.95, -0.89, 5.72], 2);
    assertPathWallFree(backRingmurToYard, 2, 'Step 2 Back Knotteplast -> Front Yard');

    // 5. Step 10 East elevated scaffolding -> East scaffolding pack: stays strictly outside house walls
    const eastScaff = computeWallSafePath([5.45, 2.13, -3.1], [5.45, 2.13, 2.95], 10);
    assertPathWallFree(eastScaff, 10, 'Step 10 East Scaffolding');
  });

  it('guarantees ZERO wall hits across 100% of generated fetch, carry, and direct paths in all 16 steps', () => {
    for (let step = 1; step <= 16; step++) {
      const crew = getHouseWorkersForStep(step);
      for (let wi = 0; wi < crew.length; wi++) {
        const track = getHouseWorkerBuildTrack(step, wi);
        for (let si = 0; si < track.length; si++) {
          const seg = track[si];
          const prevSeg = si > 0 ? track[si - 1] : seg;
          const tBase = getTrestleBaseY(seg.standPos);
          const prevTBase = getTrestleBaseY(prevSeg.standPos);
          const floorStart: [number, number, number] =
            prevTBase !== null ? [prevSeg.standPos[0], prevTBase, prevSeg.standPos[2]] : prevSeg.standPos;
          const floorEnd: [number, number, number] =
            tBase !== null ? [seg.standPos[0], tBase, seg.standPos[2]] : seg.standPos;
          const travelDist = Math.hypot(
            floorEnd[0] - floorStart[0],
            floorEnd[1] - floorStart[1],
            floorEnd[2] - floorStart[2]
          );
          const isElev = Math.abs(floorEnd[1] - floorStart[1]) > 0.65;
          const reuse = shouldReuseCarriedPack(seg.carry, prevSeg.carry, travelDist, si);

          if (seg.carry !== 'none' && !isElev && !reuse) {
            const pickup = resolveDepotPickupPos(step, seg.carry, floorEnd, wi);
            assertPathWallFree(
              computeWallSafePath(floorStart, pickup, step),
              step,
              `step=${step} w=${wi} seg=${si} fetch`
            );
            assertPathWallFree(
              computeWallSafePath(pickup, floorEnd, step),
              step,
              `step=${step} w=${wi} seg=${si} carry`
            );
          } else if (!isElev && travelDist > 0.12) {
            assertPathWallFree(
              computeWallSafePath(floorStart, floorEnd, step),
              step,
              `step=${step} w=${wi} seg=${si} direct`
            );
          }
        }
      }
    }
  });

  it('prevents head-on and 4-worker bottleneck overlaps on the narrow entrance doorway & ramp while blocking wall tunneling', () => {
    // Head-on encounter along exact centerline X = -1.20 through the 1st-floor Entrance Doorway (Z: 2.2 <-> 5.4)
    const workerOut: WorkerCollisionBody = {
      key: 'out-0',
      indexOffset: 0,
      step: 12,
      desiredPos: new THREE.Vector3(-1.2, 0, 2.2),
      pos: new THREE.Vector3(-1.2, 0, 2.2),
      prevSafePos: new THREE.Vector3(-1.2, 0, 2.2),
      fwdX: 0,
      fwdZ: 1,
      dodgeX: 0,
      dodgeZ: 0,
      isWalking: true,
    };
    const workerIn: WorkerCollisionBody = {
      key: 'in-1',
      indexOffset: 1,
      step: 12,
      desiredPos: new THREE.Vector3(-1.2, 0, 5.4),
      pos: new THREE.Vector3(-1.2, 0, 5.4),
      prevSafePos: new THREE.Vector3(-1.2, 0, 5.4),
      fwdX: 0,
      fwdZ: -1,
      dodgeX: 0,
      dodgeZ: 0,
      isWalking: true,
    };
    const pair = [workerOut, workerIn];
    const dt = 0.04;

    for (let tick = 0; tick <= 120; tick++) {
      const u = tick / 120;
      workerOut.desiredPos.set(-1.2, 0, 2.2 + u * 3.2);
      workerIn.desiredPos.set(-1.2, 0, 5.4 - u * 3.2);

      const prevA = workerOut.pos.clone();
      const prevB = workerIn.pos.clone();
      advanceAndResolveWorkerCollisions(workerOut, pair, dt);
      advanceAndResolveWorkerCollisions(workerIn, pair, dt);

      const dist = Math.hypot(workerOut.pos.x - workerIn.pos.x, workerOut.pos.z - workerIn.pos.z);
      assert.ok(
        dist >= WORKER_MIN_SEPARATION - 0.01,
        `Head-on workers overlapped on doorway/ramp at tick ${tick}: dist=${dist.toFixed(3)}m`
      );

      for (const [b, prev] of [
        [workerOut, prevA],
        [workerIn, prevB],
      ] as const) {
        const obs = getActiveObstacles2D(12, b.pos.y);
        for (const box of obs) {
          assert.equal(pointInsideBox(b.pos.x, b.pos.z, box, 0.001), false, 'Worker pushed into doorway wall');
          assert.equal(
            segmentIntersectsBox(prev.x, prev.z, b.pos.x, b.pos.z, box),
            false,
            'Worker tunneled across doorway wall'
          );
        }
      }
    }

    // Direct CCD tunneling unit check against 20 cm bathroom partition wall (X = -2.0)
    const prevSafe = new THREE.Vector3(-1.55, 0, -2.5);
    const attemptedTunnel = new THREE.Vector3(-2.45, 0, -2.5);
    preventWallTunneling(prevSafe, attemptedTunnel, 14);
    assert.ok(
      attemptedTunnel.x > -1.78,
      `CCD wall guard must block tunneling across X=-2.0 partition wall, got x=${attemptedTunnel.x}`
    );
  });

  it('simulates all 16 construction steps end-to-end (0% -> 100%) with ZERO wall penetrations, ZERO wall tunnelings, and ZERO worker overlaps', () => {
    // Standard `npm test` runs a crisp ~65,000-frame sweep in <0.7s; `npm run test:deep` runs 327,000+ frames at dt=0.08s!
    const isDeep = process.env.TEK17_DEEP_COLLISIONS === '1';
    const dt = isDeep ? 0.08 : 0.4;
    const _vTarget = new THREE.Vector3();

    for (let step = 1; step <= 16; step++) {
      const workers = getHouseWorkersForStep(step);
      const tracks = workers.map((_, wi) => getHouseWorkerBuildTrack(step, wi));
      const bodies: WorkerCollisionBody[] = workers.map((w, wi) => {
        const start = tracks[wi][0]?.standPos ?? w.waypoints[0] ?? [0, 0, 0];
        const p0 = new THREE.Vector3(...start);
        clampOutOfWalls(p0, step);
        return {
          key: `${w.id}-${wi}`,
          indexOffset: wi,
          step,
          desiredPos: p0.clone(),
          pos: p0.clone(),
          prevSafePos: p0.clone(),
          fwdX: 0,
          fwdZ: 1,
          dodgeX: 0,
          dodgeZ: 0,
          isWalking: false,
        };
      });
      const prevRenderPos = bodies.map((b) => b.pos.clone());

      let progress = 0;
      while (progress < 1.0) {
        for (let wi = 0; wi < workers.length; wi++) {
          const tr = tracks[wi];
          let segIdx = tr.findIndex((s) => progress >= s.start && progress < s.end);
          if (segIdx < 0) segIdx = progress < tr[0].start ? 0 : tr.length - 1;
          const seg = tr[segIdx];
          const prevSeg = segIdx > 0 ? tr[segIdx - 1] : seg;
          const segDur = Math.max(0.002, seg.end - seg.start);
          const localT = Math.max(0, Math.min(1, (progress - seg.start) / segDur));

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
          const isElev = Math.abs(floorEndPos[1] - floorStartPos[1]) > 0.65;
          const segDurSec = getSegmentRealDurationSec(step, seg.start, seg.end);
          const reusePack = shouldReuseCarriedPack(seg.carry, prevSeg.carry, travelDist, segIdx);

          let isWalking = false;
          let targetYaw = 0;

          if (seg.carry !== 'none' && !isElev && !reusePack) {
            const pickupPos = resolveDepotPickupPos(step, seg.carry, floorEndPos, wi);
            const carryProf = CARRY_PHYSICS[seg.carry];
            const fetchPath = computeWallSafePath(floorStartPos, pickupPos, step);
            const carryPath = computeWallSafePath(pickupPos, floorEndPos, step);
            const distFetch = computePolylineLength3D(fetchPath);
            const distCarry = computePolylineLength3D(carryPath);
            const skipBeat0 = distFetch <= 0.35;
            const tFetchSec = skipBeat0 ? 0 : distFetch / EMPTY_WALK_SPEED_MPS;
            const tCarrySec = distCarry / carryProf.walkSpeedMps;
            const tTotalWalkSec = tFetchSec + tCarrySec;
            const walkEnd = 0.44;
            const walkSpan = Math.min(walkEnd, Math.max(0.06, tTotalWalkSec / segDurSec));
            const walkStart = Math.max(0, walkEnd - walkSpan);
            const fetchSpan =
              skipBeat0 || tTotalWalkSec < 0.01 ? 0 : walkSpan * (tFetchSec / tTotalWalkSec);
            const fetchEnd = walkStart + fetchSpan;

            if (localT < walkStart) {
              _vTarget.set(...prevSeg.standPos);
            } else if (!skipBeat0 && localT < fetchEnd) {
              isWalking = true;
              const walkFrac = Math.min(1, (localT - walkStart) / Math.max(0.005, fetchSpan));
              const y = samplePolyline3D(fetchPath, steadyWalkEase(walkFrac), _vTarget);
              if (y !== null) targetYaw = y;
            } else if (localT < walkEnd) {
              isWalking = true;
              const carrySpan = Math.max(0.006, walkEnd - fetchEnd);
              const walkFrac = Math.min(1, Math.max(0, (localT - fetchEnd) / carrySpan));
              const y = samplePolyline3D(carryPath, steadyWalkEase(walkFrac), _vTarget);
              if (y !== null) targetYaw = y;
            } else {
              _vTarget.set(...seg.standPos);
            }
          } else {
            const safeDirectPath =
              !isElev && travelDist > 0.12
                ? computeWallSafePath(floorStartPos, floorEndPos, step)
                : [floorStartPos, floorEndPos];
            const directLen = computePolylineLength3D(safeDirectPath);
            const directMoveEnd = Math.min(0.36, Math.max(0.05, directLen / EMPTY_WALK_SPEED_MPS / segDurSec));
            if (!isElev && localT < directMoveEnd && directLen > 0.12) {
              isWalking = true;
              const walkFrac = Math.min(1, localT / directMoveEnd);
              const y = samplePolyline3D(safeDirectPath, steadyWalkEase(walkFrac), _vTarget);
              if (y !== null) targetYaw = y;
            } else {
              _vTarget.set(...seg.standPos);
            }
          }

          const body = bodies[wi];
          body.desiredPos.copy(_vTarget);
          body.isWalking = isWalking;
          body.fwdX = Math.sin(targetYaw);
          body.fwdZ = Math.cos(targetYaw);
          advanceAndResolveWorkerCollisions(body, bodies, dt);
        }

        for (let wi = 0; wi < bodies.length; wi++) {
          const p = bodies[wi].pos;
          const prev = prevRenderPos[wi];
          const obs = getActiveObstacles2D(step, p.y);
          for (const box of obs) {
            assert.equal(
              pointInsideBox(p.x, p.z, box, 0.001),
              false,
              `Wall penetration in step ${step} w=${wi} prog=${progress.toFixed(4)} pos=(${p.x.toFixed(2)},${p.y.toFixed(2)},${p.z.toFixed(2)})`
            );
            if (
              Math.abs(p.y - prev.y) < 0.4 &&
              Math.hypot(p.x - prev.x, p.z - prev.z) < 3.0 &&
              !pointInsideBox(prev.x, prev.z, box, 0.0)
            ) {
              assert.equal(
                segmentIntersectsBox(prev.x, prev.z, p.x, p.z, box),
                false,
                `Wall tunneling in step ${step} w=${wi} prog=${progress.toFixed(4)} (${prev.x.toFixed(2)},${prev.z.toFixed(2)})->(${p.x.toFixed(2)},${p.z.toFixed(2)})`
              );
            }
          }
          prev.copy(p);
        }

        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            if (Math.abs(bodies[i].pos.y - bodies[j].pos.y) > 1.25) continue;
            const d = Math.hypot(
              bodies[i].pos.x - bodies[j].pos.x,
              bodies[i].pos.z - bodies[j].pos.z
            );
            assert.ok(
              d >= WORKER_MIN_SEPARATION - 0.015,
              `Worker overlap in step ${step} pair=(${i},${j}) prog=${progress.toFixed(4)} dist=${d.toFixed(3)}m`
            );
          }
        }

        const rate = getInstantaneousStepRateSec(step, progress);
        progress += dt / rate;
      }
    }
  });
});
