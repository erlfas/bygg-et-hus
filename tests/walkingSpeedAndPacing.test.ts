import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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
  computePolylineLength3D,
  computeWallSafePath,
} from '../src/components/three/workerNavigation';
import {
  getInstantaneousStepRateSec,
  getIntegratedStepDurationSec,
  getSegmentRealDurationSec,
} from '../src/components/three/stepPacingEngine';
import {
  getStepDurationSec,
  liveBuildSync,
  resetLiveBuildSync,
} from '../src/components/three/constructionSync';

describe('Normal Human Walking Speed & Physics-Calibrated Clock Engine', () => {
  it('paces every single fetch & carry trip across all 16 steps at realistic human walking speeds (never sprinting!)', () => {
    const emptySpeeds: number[] = [];
    const heavySpeeds: number[] = [];
    const mediumSpeeds: number[] = [];
    const lightSpeeds: number[] = [];

    for (let step = 1; step <= 16; step++) {
      const totalSec = getIntegratedStepDurationSec(step);
      assert.ok(totalSec >= 180 && totalSec <= 4500, `Step ${step} 1x duration ${totalSec}s out of realistic range`);

      const midRate = getInstantaneousStepRateSec(step, 0.5);
      assert.ok(Number.isFinite(midRate) && midRate >= 35);

      const crew = getHouseWorkersForStep(step);
      for (let wi = 0; wi < crew.length; wi++) {
        const track = getHouseWorkerBuildTrack(step, wi);
        for (let i = 0; i < track.length; i++) {
          const seg = track[i];
          const prevSeg = i > 0 ? track[i - 1] : seg;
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
          const isElevChange = Math.abs(floorEnd[1] - floorStart[1]) > 0.65;
          const reusePack = shouldReuseCarriedPack(seg.carry, prevSeg.carry, travelDist, i);
          const segDurSec = getSegmentRealDurationSec(step, seg.start, seg.end);

          if (seg.carry !== 'none' && !isElevChange && !reusePack) {
            const pickup = resolveDepotPickupPos(step, seg.carry, floorEnd, wi);
            const prof = CARRY_PHYSICS[seg.carry];
            const distFetch = computePolylineLength3D(computeWallSafePath(floorStart, pickup, step));
            const distCarry = computePolylineLength3D(computeWallSafePath(pickup, floorEnd, step));
            const skipBeat0 = distFetch <= 0.35;
            const tFetchSec = skipBeat0 ? 0 : distFetch / EMPTY_WALK_SPEED_MPS;
            const tCarrySec = distCarry / prof.walkSpeedMps;
            const tTotalWalkSec = tFetchSec + tCarrySec;

            const walkEnd = 0.44;
            const walkSpan = Math.min(walkEnd, Math.max(0.06, tTotalWalkSec / segDurSec));
            const fetchSpan =
              skipBeat0 || tTotalWalkSec < 0.01 ? 0 : walkSpan * (tFetchSec / tTotalWalkSec);
            const carrySpan = Math.max(0.006, walkSpan - fetchSpan);

            if (!skipBeat0 && distFetch > 0.5) {
              const vEmpty = distFetch / (fetchSpan * segDurSec);
              emptySpeeds.push(vEmpty);
              assert.ok(
                vEmpty <= 1.55,
                `Worker sprinting empty-handed at ${vEmpty.toFixed(2)} m/s in step ${step} w=${wi} seg=${i} (${seg.label})`
              );
            }
            if (distCarry > 0.5) {
              const vCarry = distCarry / (carrySpan * segDurSec);
              if (prof.loadClass === 'heavy') heavySpeeds.push(vCarry);
              else if (prof.loadClass === 'medium') mediumSpeeds.push(vCarry);
              else lightSpeeds.push(vCarry);

              assert.ok(
                vCarry <= prof.walkSpeedMps * 1.1,
                `Worker carrying '${seg.carry}' too fast at ${vCarry.toFixed(2)} m/s (max ${(prof.walkSpeedMps * 1.1).toFixed(2)}) in step ${step} w=${wi} seg=${i}`
              );
            }
          }
        }
      }
    }

    const mean = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
    assert.ok(mean(emptySpeeds) >= 1.32 && mean(emptySpeeds) <= 1.44, `Mean empty speed=${mean(emptySpeeds)}`);
    assert.ok(mean(heavySpeeds) >= 0.75 && mean(heavySpeeds) <= 0.88, `Mean heavy speed=${mean(heavySpeeds)}`);
    assert.ok(mean(mediumSpeeds) >= 1.0 && mean(mediumSpeeds) <= 1.14, `Mean medium speed=${mean(mediumSpeeds)}`);
    assert.ok(mean(lightSpeeds) >= 1.22 && mean(lightSpeeds) <= 1.37, `Mean light speed=${mean(lightSpeeds)}`);
  });

  it('resets and synchronizes liveBuildSync cleanly across step switches', () => {
    resetLiveBuildSync(0.25, 2);
    assert.equal(liveBuildSync.stepProgress, 0.25);
    assert.equal(liveBuildSync.playing, true);
    assert.equal(liveBuildSync.stepDurationSec, getStepDurationSec(2));
    assert.ok(liveBuildSync.stepDurationSec >= 300);
    resetLiveBuildSync(0, 1);
  });
});
