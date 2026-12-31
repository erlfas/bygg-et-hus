import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getHouseWorkersForStep } from '../src/data/workerAssignments';
import {
  CarriedMaterialType,
  getHouseWorkerBuildTrack,
} from '../src/data/workerBuildTracks';
import {
  CARRY_PHYSICS,
  EMPTY_STRIDE_LEN_M,
  EMPTY_WALK_SPEED_MPS,
  getStepMaterialDepots,
  getTrestleBaseY,
  resolveDepotPickupPos,
  shouldReuseCarriedPack,
} from '../src/data/materialDepots';
import { getSegmentRealDurationSec } from '../src/components/three/stepPacingEngine';

describe('Zero-Shortcut Worker Choreography, Material Depots & Carry Biomechanics', () => {
  it('defines valid, non-overlapping, finite 3D tracks for every crew member across all 16 steps', () => {
    let totalSegments = 0;

    for (let step = 1; step <= 16; step++) {
      const crew = getHouseWorkersForStep(step);
      assert.ok(crew.length >= 2, `Step ${step} must assign at least 2 workers`);
      const leadCount = crew.filter((w) => w.isLead).length;
      assert.equal(leadCount, 1, `Step ${step} must designate exactly 1 lead worker (Plumbob)`);

      for (let wi = 0; wi < crew.length; wi++) {
        const track = getHouseWorkerBuildTrack(step, wi);
        assert.ok(track.length > 0, `Step ${step} worker ${wi} (${crew[wi].name}) must have a non-empty track`);
        totalSegments += track.length;

        assert.ok(track[0].start >= 0, `Step ${step} worker ${wi} first segment start < 0`);
        assert.ok(track[track.length - 1].end <= 1.00001, `Step ${step} worker ${wi} last segment end > 1`);

        for (let i = 0; i < track.length; i++) {
          const seg = track[i];
          assert.ok(
            Number.isFinite(seg.start) && Number.isFinite(seg.end) && seg.end > seg.start,
            `Invalid [start, end] on step ${step} worker ${wi} seg ${i}`
          );
          assert.ok(
            seg.standPos.every(Number.isFinite) && seg.workPos.every(Number.isFinite),
            `Non-finite 3D coordinates on step ${step} worker ${wi} seg ${i}`
          );
          assert.ok(seg.label.trim().length > 3, `Missing Norwegian task label on step ${step} worker ${wi} seg ${i}`);
          assert.ok(seg.carry in CARRY_PHYSICS, `Unknown carry material '${seg.carry}'`);

          if (i > 0) {
            assert.ok(
              seg.start >= track[i - 1].end - 1e-6,
              `Overlapping track segments on step ${step} worker ${wi} at seg ${i}: ${seg.start} < ${track[i - 1].end}`
            );
          }

          // Any elevated interior carpenter height (0.35..1.35 on 1F or 3.15..4.15 on 2F) must map to a grounded trestle!
          const [sx, sy, sz] = seg.standPos;
          const insideFootprint = Math.abs(sx) < 4.9 && Math.abs(sz) < 4.15;
          if (insideFootprint && ((sy > 0.35 && sy < 1.35) || (sy > 3.15 && sy < 4.15))) {
            const base = getTrestleBaseY(seg.standPos);
            assert.ok(
              base === 0.0 || base === 2.8,
              `Interior elevated worker at ${seg.standPos} in step ${step} must stand on a grounded 1F/2F trestle`
            );
          }
        }
      }
    }

    // Cement detailed piece-by-piece granularity (>= 2,200 hand-installed segments across the 16 steps!)
    assert.ok(
      totalSegments >= 2200,
      `Expected >= 2200 hand-installed worker segments (zero shortcuts!), got ${totalSegments}`
    );
  });

  it('cements Step 2 1:1 zero-shortcut foundation sequence (28 L-elements -> 4 knotteplast -> 44 EPS/XPS -> radon -> 8 collars -> 12 top-EPS)', () => {
    const sindre = getHouseWorkerBuildTrack(2, 0);
    const hakon = getHouseWorkerBuildTrack(2, 1);
    const all = [...sindre, ...hakon];

    const blocks = all.filter((s) => s.carry === 'block');
    assert.equal(blocks.length, 28, 'Step 2 must carry & set all 28 L-element ringmur blocks 1-by-1');
    assert.ok(blocks.every((s) => s.end <= 0.2801), 'All 28 L-element blocks must finish by 0.28');

    const knotteplast = all.filter((s) => s.label.toLowerCase().includes('knotteplast'));
    assert.equal(knotteplast.length, 4, 'Step 2 must unroll all 4 exterior knotteplast walls');
    assert.ok(
      knotteplast.every((s) => s.start >= 0.2799 && s.carry === 'membrane'),
      'Knotteplast must be fetched as membrane rolls STRICTLY AFTER the L-element ringmur (>= 0.28)'
    );

    const epsLowerAndFrost = all.filter((s) => s.carry === 'eps' && s.end <= 0.7401);
    assert.equal(
      epsLowerAndFrost.length,
      44,
      'Step 2 must carry & lay all 44 white EPS bunnisolasjon, 200 mm hovedlag & XPS frost boards 1-by-1'
    );

    const radonCollars = all.filter((s) => s.label.toLowerCase().includes('radonmansjett'));
    assert.equal(radonCollars.length, 8, 'Step 2 must fit all 8 pipe penetration radon collars 1-by-1');
    assert.ok(
      radonCollars.every((s) => s.start >= 0.8399),
      'Radon pipe collars must be fitted STRICTLY AFTER the 0.40 mm radon membrane is unrolled (>= 0.84)'
    );

    const topEps = all.filter((s) => s.carry === 'eps' && s.start >= 0.8999);
    assert.equal(topEps.length, 12, 'Step 2 must carry & lay all 12 top 50 mm EPS protection boards 1-by-1');
  });

  it('guarantees every carried material in all 16 steps is fetched from a real, visible 3D material depot (never from thin air)', () => {
    for (let step = 1; step <= 16; step++) {
      const depots = getStepMaterialDepots(step);
      assert.ok(depots.length >= 2, `Step ${step} must place >= 2 unloaded material piles on site`);

      for (const d of depots) {
        if (d.zone === 'ground') {
          assert.equal(d.pos[1], -0.89, `Outdoor depot '${d.id}' must sit flush on gravel yard Y = -0.89`);
          assert.ok(
            Math.abs(d.pos[2]) > 5.0 || Math.abs(d.pos[0]) > 5.6,
            `Outdoor depot '${d.id}' at ${d.pos} must be cleanly outside the house footprint`
          );
        } else if (d.zone === 'floor2') {
          assert.equal(d.pos[1], 2.8, `2nd-floor craned depot '${d.id}' must sit on 2F subfloor Y = 2.80`);
          const inStairwell = d.pos[0] > -3.78 && d.pos[0] < -1.02 && d.pos[2] > 0.22 && d.pos[2] < 2.58;
          assert.equal(inStairwell, false, `2nd-floor depot '${d.id}' must never sit over open stairwell`);
          if (step <= 6) {
            assert.ok(
              (d.minProgress ?? 0) >= 0.75,
              `Elevated 2F depot '${d.id}' in Step ${step} must set minProgress >= 0.75 so it never floats in mid-air before floor joists exist!`
            );
          }
        } else if (d.zone === 'scaff') {
          assert.ok(
            Math.abs(d.pos[1] - 2.13) < 0.02 || Math.abs(d.pos[1] - 4.03) < 0.02,
            `Scaffolding depot '${d.id}' must sit flush on a grounded perimeter scaffolding deck (Y=2.13 or Y=4.03), got ${d.pos[1]}`
          );
          const onSupportedPerimeterRun =
            Math.abs(d.pos[2] - 5.12) < 0.1 ||
            Math.abs(d.pos[2] - -5.05) < 0.1 ||
            Math.abs(Math.abs(d.pos[0]) - 5.48) < 0.1;
          assert.equal(
            onSupportedPerimeterRun,
            true,
            `Scaffolding depot '${d.id}' at ${d.pos} must rest on a grounded South/North/East/West scaffolding deck`
          );
        }
      }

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

          if (seg.carry !== 'none' && !isElevChange && !reusePack) {
            const pickup = resolveDepotPickupPos(step, seg.carry, floorEnd, wi);
            // Must land right in front of one of this step's rendered 3D depots THAT IS ALREADY VISIBLE (seg.start >= minProgress)
            const matched = depots.some(
              (d) =>
                Math.hypot(
                  d.pickupPos[0] - pickup[0],
                  d.pickupPos[1] - pickup[1],
                  d.pickupPos[2] - pickup[2]
                ) <= 0.5 && seg.start >= (d.minProgress ?? 0) - 1e-4
            );
            assert.ok(
              matched,
              `Step ${step} worker ${wi} seg ${i} (start=${seg.start}) carry='${seg.carry}' resolved pickup ${pickup} with no visible supported 3D depot!`
            );
          }
        }
      }
    }
  });

  it('orders heavy, medium, light, and empty-handed biomechanics physically (mass, walk speed, stride, posture)', () => {
    const allTypes = Object.keys(CARRY_PHYSICS) as CarriedMaterialType[];
    const heavy = allTypes.filter((k) => k !== 'none' && CARRY_PHYSICS[k].loadClass === 'heavy');
    const medium = allTypes.filter((k) => CARRY_PHYSICS[k].loadClass === 'medium');
    const light = allTypes.filter((k) => k !== 'none' && CARRY_PHYSICS[k].loadClass === 'light');

    assert.ok(heavy.length >= 6 && medium.length >= 3 && light.length >= 6);

    const maxHeavySpeed = Math.max(...heavy.map((k) => CARRY_PHYSICS[k].walkSpeedMps));
    const minMediumSpeed = Math.min(...medium.map((k) => CARRY_PHYSICS[k].walkSpeedMps));
    const maxMediumSpeed = Math.max(...medium.map((k) => CARRY_PHYSICS[k].walkSpeedMps));
    const minLightSpeed = Math.min(...light.map((k) => CARRY_PHYSICS[k].walkSpeedMps));
    const maxLightSpeed = Math.max(...light.map((k) => CARRY_PHYSICS[k].walkSpeedMps));

    assert.ok(maxHeavySpeed < minMediumSpeed, 'Heavy loads must walk slower than medium loads');
    assert.ok(maxMediumSpeed < minLightSpeed, 'Medium loads must walk slower than light loads');
    assert.ok(maxLightSpeed < EMPTY_WALK_SPEED_MPS, 'Light loads must walk slightly slower than empty-handed');

    for (const k of heavy) {
      assert.ok(CARRY_PHYSICS[k].weightKg >= 20, `Heavy item '${k}' must weigh >= 20 kg`);
      assert.ok(CARRY_PHYSICS[k].strideLenM <= 0.54, `Heavy item '${k}' must compress stride length`);
    }
    for (const k of light) {
      assert.ok(CARRY_PHYSICS[k].weightKg <= 6, `Light item '${k}' must weigh <= 6 kg`);
      assert.ok(CARRY_PHYSICS[k].strideLenM >= 0.66 && CARRY_PHYSICS[k].strideLenM <= EMPTY_STRIDE_LEN_M + 0.03);
    }

    assert.equal(CARRY_PHYSICS.beam.shoulderCarry, true, 'Heavy beams must use shoulder carry');
    assert.equal(CARRY_PHYSICS.eps.loadClass, 'light', 'White EPS boards must be light bulk carry');
    assert.equal(CARRY_PHYSICS.block.loadClass, 'heavy', 'L-element blocks must be heavy carry');
    assert.equal(CARRY_PHYSICS.batten.oneHanded, true, 'Slim battens must use one-handed free-arm swing');
    assert.equal(CARRY_PHYSICS.parquet.oneHanded, true, 'Parquet planks must use one-handed free-arm swing');
  });

  it('prevents idle mannequin workers: caps single-spot empty-handed dwell across all 16 steps and keeps bathroom doorway clear', () => {
    // 1. Step 14 specific guard (user-reported "Den hvite mannen står der og gjør på ingenting!"):
    // Ingrid (flislegger), Håkon (rorlegger), and Lars (tomrer) must all stay busy with multi-stop real tasks!
    const ingrid14 = getHouseWorkerBuildTrack(14, 0);
    const hakon14 = getHouseWorkerBuildTrack(14, 1);
    const lars14 = getHouseWorkerBuildTrack(14, 2);

    assert.ok(ingrid14.length >= 45, `Expected >= 45 active wetroom stops for Ingrid in Step 14, got ${ingrid14.length}`);
    assert.ok(hakon14.length >= 24, `Expected >= 24 active VVS stops for Håkon in Step 14, got ${hakon14.length}`);
    assert.ok(lars14.length >= 34, `Expected >= 34 active carpentry stops for Lars in Step 14, got ${lars14.length}`);

    const ingridEarly = ingrid14.filter((s) => s.end <= 0.1201);
    assert.ok(ingridEarly.length >= 12, 'Ingrid must perform >= 12 real preparation & material-staging tasks during 0.00..0.12');
    assert.ok(
      ingridEarly.filter((s) => s.carry !== 'none').length >= 10,
      'Ingrid must physically fetch & stage wetroom membrane/tiles/tools during 0.00..0.12 instead of standing idle'
    );
    for (const seg of ingridEarly) {
      const blockingDoorway =
        seg.standPos[0] > -3.0 &&
        seg.standPos[0] < -2.15 &&
        seg.standPos[2] > -1.35 &&
        seg.standPos[2] < -0.15;
      assert.equal(
        blockingDoorway,
        false,
        `Ingrid stood idle right outside M9 bathroom doorway at ${seg.standPos} during Lars's wall-boarding phase!`
      );
    }

    // 2. Global 16-step anti-idle guard: NO worker in ANY step may stand stationary in a single carry==='none' segment for > 235s!
    for (let step = 1; step <= 16; step++) {
      const crew = getHouseWorkersForStep(step);
      for (let wi = 0; wi < crew.length; wi++) {
        const track = getHouseWorkerBuildTrack(step, wi);
        for (let si = 0; si < track.length; si++) {
          const seg = track[si];
          if (seg.carry === 'none') {
            const durSec = getSegmentRealDurationSec(step, seg.start, seg.end);
            assert.ok(
              durSec <= 235,
              `Idle worker regression: Step ${step} ${crew[wi].name} (${crew[wi].trade}) seg #${si} [${seg.start.toFixed(3)}..${seg.end.toFixed(3)}] stood in one spot with carry='none' for ${durSec.toFixed(1)}s ("${seg.label}")`
            );
          }
        }
      }
    }
  });
});
