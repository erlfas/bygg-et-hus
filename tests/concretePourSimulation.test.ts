import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CONCRETE_SLAB_HALF_X,
  CONCRETE_SLAB_HALF_Z,
  PARABOLIC_JET_RINGS,
  PARABOLIC_JET_SIDES,
  STEP3_ACTIVE_JET_END_U,
  STEP3_POUR_END,
  STEP3_POUR_START,
  createDeformableConcreteSlabGeometry,
  createFlowingConcreteJetMaterial,
  createParabolicConcreteStreamGeometry,
  createWetPourConcreteMaterial,
  getFoundationBasinFloorY,
  getStep3PourProgressU,
  getStep3PumpNozzleTarget,
  sampleConcretePourCell,
  sampleConcretePourSurfaceY,
  sampleParabolicConcreteJetPoint,
  updateDeformableConcreteSlabGeometry,
  updateParabolicConcreteStreamGeometry,
} from '../src/components/three/concretePourPhysics';
import { applyWorldProceduralNoise } from '../src/components/three/proceduralNoise';
import { getHouseWorkerBuildTrack } from '../src/data/workerBuildTracks';
import { getSegmentRealDurationSec } from '../src/components/three/stepPacingEngine';

describe('Step 3 Bingham-Plastic Viscous Concrete Pour & Outward Creep Simulation', () => {
  it('starts dry at p <= 0.78 and fills monotonically outward to 100% kote Y = 0.000 m at p = 1.00', () => {
    assert.equal(getStep3PourProgressU(0.0), 0);
    assert.equal(getStep3PourProgressU(STEP3_POUR_START), 0);
    assert.equal(getStep3PourProgressU(STEP3_POUR_END), 1);

    const geom = createDeformableConcreteSlabGeometry(40, 32);
    const pos = geom.attributes.position as THREE.BufferAttribute;
    const norm = geom.attributes.normal as THREE.BufferAttribute;

    // 1. At pourU = 0 (before pour begins), 0% of vertices are above the dry basin floor
    updateDeformableConcreteSlabGeometry(geom, 0, 0);
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const floorY = getFoundationBasinFloorY(vx, vz);
      assert.ok(
        pos.getY(i) < floorY - 0.01,
        `Vertex (${vx.toFixed(2)}, ${vz.toFixed(2)}) must remain tucked below basin floor before pour starts`
      );
    }

    // 2. Across progressive pour stages, both wetted coverage area and total poured concrete volume
    // grow monotonically outward from 0% to 100%!
    const stages = [0.0, 0.08, 0.18, 0.3, 0.44, 0.58, 0.72, 0.85, 0.93, 1.0];
    let prevFilledCount = -1;
    let prevFillSum = -1;

    for (const u of stages) {
      let filledCount = 0;
      let fillSum = 0;
      for (let i = 0; i < pos.count; i++) {
        const cell = sampleConcretePourCell(pos.getX(i), pos.getZ(i), u, u * 60);
        if (cell.filled) filledCount++;
        fillSum += cell.fillFraction;
      }
      if (u === 0) {
        assert.equal(filledCount, 0, 'Expected 0 filled vertices at pourU = 0');
        assert.equal(fillSum, 0, 'Expected 0 poured concrete volume at pourU = 0');
      } else {
        assert.ok(
          filledCount >= prevFilledCount && (prevFilledCount === pos.count || filledCount > prevFilledCount),
          `Concrete wetted area must grow monotonically outward: u=${u} had ${filledCount} vs prev ${prevFilledCount}`
        );
        assert.ok(
          fillSum > prevFillSum,
          `Total concrete fill volume must increase strictly monotonically: u=${u} had ${fillSum.toFixed(2)} <= prev ${prevFillSum.toFixed(2)}`
        );
      }
      prevFilledCount = filledCount;
      prevFillSum = fillSum;
    }
    assert.equal(prevFilledCount, pos.count, '100% of slab vertices must be filled at pourU = 1.00');

    // 3. At pourU = 1.00, 100% of the slab (including all 4 corners, 250 mm kantbjelke trenches & center vot)
    // settles flush to laser-leveled Y = 0.000 m with upward +Y normals
    updateDeformableConcreteSlabGeometry(geom, 1.0, 85);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      assert.ok(Math.abs(y) < 1e-4, `Expected Y = 0.000 m at pour completion, got ${y} at vertex ${i}`);
      assert.ok(norm.getY(i) > 0.999, `Expected upward +Y normal on leveled concrete slab, got ${norm.getY(i)}`);
    }

    for (const [cx, cz] of [
      [-CONCRETE_SLAB_HALF_X, -CONCRETE_SLAB_HALF_Z],
      [CONCRETE_SLAB_HALF_X, -CONCRETE_SLAB_HALF_Z],
      [CONCRETE_SLAB_HALF_X, CONCRETE_SLAB_HALF_Z],
      [-CONCRETE_SLAB_HALF_X, CONCRETE_SLAB_HALF_Z],
      [-0.2, 0.0],
    ]) {
      const corner = sampleConcretePourCell(cx, cz, 1.0, 85);
      assert.ok(corner.filled && Math.abs(corner.surfaceY) < 1e-4, `Corner/vot (${cx}, ${cz}) must fill to Y=0.000`);
    }

    geom.dispose();
  });

  it('models genuine outward viscous creep over time and 1:1 coupling with the live pump-hose nozzle', () => {
    // At u = 0.10 (pouring North bay Z ≈ -3.15), a point 1.25 m south at (0.0, -1.90) is still dry or barely touched;
    // as concrete ages (u = 0.16 -> 0.24) even before Bay 2 reaches x = 0, the North-bay deposit creeps southward!
    const earlyAtMargin = sampleConcretePourCell(-0.35, -1.95, 0.1, 8);
    const agedAtMargin = sampleConcretePourCell(-0.35, -1.95, 0.21, 18);
    assert.ok(
      agedAtMargin.surfaceY > earlyAtMargin.surfaceY + 0.015,
      `Concrete deposit must slowly slide/creep outward over time: earlyY=${earlyAtMargin.surfaceY}, agedY=${agedAtMargin.surfaceY}`
    );

    // At 84% stepProgress (the exact progress from the user's inspection!), the pump nozzle must sit directly over
    // active wet concrete (NEVER over dry exposed EPS disconnected from the advancing slab!)
    const u84 = getStep3PourProgressU(0.84);
    const nozzle84 = getStep3PumpNozzleTarget(u84, 24);
    assert.ok(nozzle84.isJetting && nozzle84.jetStrength > 0.8);
    const underNozzle84 = sampleConcretePourCell(nozzle84.x, nozzle84.z, u84, 24);
    assert.ok(
      underNozzle84.filled && underNozzle84.fillFraction > 0.55,
      `Pump hose nozzle at 84% (${nozzle84.x.toFixed(2)}, ${nozzle84.z.toFixed(2)}) must pour directly onto active wet concrete`
    );
    assert.ok(
      underNozzle84.wetness > 0.5,
      `Freshly poured concrete directly under hose nozzle must exhibit high wet cement-paste sheen (${underNozzle84.wetness})`
    );

    // Verify 1:1 coupling across the entire active jetting sweep u ∈ [0.03, 0.91]
    for (let u = 0.03; u <= STEP3_ACTIVE_JET_END_U - 0.025; u += 0.08) {
      const noz = getStep3PumpNozzleTarget(u, u * 75);
      const surfY = sampleConcretePourSurfaceY(noz.x, noz.z, u, u * 75);
      const floorY = getFoundationBasinFloorY(noz.x, noz.z);
      assert.ok(
        surfY > floorY + 0.04,
        `Active concrete mound must rise beneath pump nozzle at u=${u.toFixed(2)} (surfY=${surfY}, floorY=${floorY})`
      );
    }
  });

  it('preserves chained procedural-noise onBeforeCompile hooks on createWetPourConcreteMaterial()', () => {
    const baseConcrete = applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ roughness: 0.88 }), {
      scale: 0.68,
      seed: 31.7,
    });
    const baseKey = baseConcrete.customProgramCacheKey();
    assert.ok(baseKey.length > 0, 'Expected non-empty procedural-noise program cache key');
    const wetPourMat = createWetPourConcreteMaterial(baseConcrete);
    assert.equal(wetPourMat.vertexColors, true);
    assert.equal(wetPourMat.transparent, false);
    assert.ok(wetPourMat.customProgramCacheKey().includes(baseKey));
    assert.ok(wetPourMat.customProgramCacheKey().includes('tek17-wet-concrete-pour-v1'));

    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    wetPourMat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    assert.ok(shader.vertexShader.includes('aConcreteWetness'));
    assert.ok(shader.fragmentShader.includes('vTek17ConcreteWetness'));
    assert.ok(
      shader.fragmentShader.includes('tek17Pn_fbm3') && shader.fragmentShader.includes('uTek17NoiseScale'),
      'Must retain chained 3D world procedural noise in fragment shader'
    );

    wetPourMat.dispose();
    baseConcrete.dispose();
  });

  it('keeps all Step 3 workers strictly outside the wet slab during 0.78..1.00 with unhurried real-time pour pacing', () => {
    for (const workerIdx of [0, 1]) {
      const track = getHouseWorkerBuildTrack(3, workerIdx);
      const pourSegs = track.filter((s) => s.end > STEP3_POUR_START + 1e-5);
      assert.ok(pourSegs.length >= 8, `Worker ${workerIdx} should have active multi-stop pour choreography`);
      for (const seg of pourSegs) {
        const [sx, , sz] = seg.standPos;
        const outsideRingmur = Math.abs(sx) >= 5.2 || Math.abs(sz) >= 4.3;
        assert.ok(
          outsideRingmur,
          `Worker ${workerIdx} standPos (${sx}, ${sz}) in '${seg.label}' must stay strictly outside wet concrete slab!`
        );
      }
    }

    const pourDurationSec = getSegmentRealDurationSec(3, STEP3_POUR_START, STEP3_POUR_END);
    assert.ok(
      pourDurationSec >= 65 && pourDurationSec <= 220,
      `Expected unhurried, realistic Step 3 concrete pour duration (65–220 s at 1x), got ${pourDurationSec.toFixed(1)} s`
    );
  });

  it('actively sweeps the pump boom around to spread concrete while shooting a visible parabolic 3D concrete jet', () => {
    // 1. Over a 6-second playback window around 84% progress, the boom & hose must actively sweep around (> 1.8 m path)
    // with real lateral spreading reversals and >= 1.15 m vertical air gap so the spraying concrete stream is clearly visible!
    let pathLen = 0;
    let prev = getStep3PumpNozzleTarget(getStep3PourProgressU(0.84), 20.0);
    const dxSigns = new Set<number>();

    for (let step = 1; step <= 24; step++) {
      const dt = step * 0.25; // 0.25 s increments across 6.0 s
      const p = 0.84 + dt * 0.0022;
      const u = getStep3PourProgressU(p);
      const cur = getStep3PumpNozzleTarget(u, 20.0 + dt);
      const stepDx = cur.x - prev.x;
      const stepDz = cur.z - prev.z;
      pathLen += Math.hypot(stepDx, stepDz);
      if (Math.abs(stepDx) > 0.015) {
        dxSigns.add(Math.sign(stepDx));
      }

      const surfY = sampleConcretePourSurfaceY(cur.x, cur.z, u, 20.0 + dt);
      assert.ok(
        cur.mouthY - surfY >= 1.15,
        `Hose mouth must stay >= 1.15 m above slab so pouring concrete jet is clearly visible (gap=${(cur.mouthY - surfY).toFixed(2)} m)`
      );
      const horizThrow = Math.hypot(cur.x - cur.mouthX, cur.z - cur.mouthZ);
      assert.ok(
        horizThrow >= 0.14 && horizThrow <= 0.95,
        `Angled rubber hose must throw concrete along a visible parabolic arc (throw=${horizThrow.toFixed(2)} m)`
      );
      assert.ok(
        Math.abs(cur.x) <= CONCRETE_SLAB_HALF_X - 0.35 && Math.abs(cur.z) <= CONCRETE_SLAB_HALF_Z - 0.35,
        `Sprayed concrete impact (${cur.x.toFixed(2)}, ${cur.z.toFixed(2)}) must stay strictly inside foundation ringmur!`
      );
      prev = cur;
    }

    assert.ok(pathLen >= 1.8, `Pump boom must actively move around to spread concrete (6s path=${pathLen.toFixed(2)} m)`);
    assert.equal(dxSigns.size, 2, 'Pump boom must exhibit genuine back-and-forth lateral spreading sweeps');

    // 2. Verify 3D parabolic concrete stream mesh geometry connects coaxially from hose mouth -> gravity arc -> slab impact
    const noz = getStep3PumpNozzleTarget(0.32, 14.5);
    const impactY = sampleConcretePourSurfaceY(noz.x, noz.z, 0.32, 14.5);
    const pStart = sampleParabolicConcreteJetPoint(noz, impactY, 0, new THREE.Vector3());
    const pMid = sampleParabolicConcreteJetPoint(noz, impactY, 0.5, new THREE.Vector3());
    const pEnd = sampleParabolicConcreteJetPoint(noz, impactY, 1, new THREE.Vector3());

    assert.ok(Math.hypot(pStart.x - noz.mouthX, pStart.y - noz.mouthY, pStart.z - noz.mouthZ) < 1e-6);
    assert.ok(Math.hypot(pEnd.x - noz.x, pEnd.y - impactY, pEnd.z - noz.z) < 1e-6);
    // Downward gravity acceleration means midpoint Y sits ABOVE the straight-line chord between mouth and impact!
    assert.ok(
      pMid.y > 0.5 * (pStart.y + pEnd.y) + 0.08,
      `Concrete spray jet must follow a downward-accelerating gravity parabola (midY=${pMid.y}, chordMid=${0.5 * (pStart.y + pEnd.y)})`
    );

    const jetGeom = createParabolicConcreteStreamGeometry();
    updateParabolicConcreteStreamGeometry(jetGeom, noz, impactY, 14.5);
    const jetPos = jetGeom.attributes.position as THREE.BufferAttribute;
    assert.equal(jetPos.count, (PARABOLIC_JET_RINGS + 1) * (PARABOLIC_JET_SIDES + 1));
    for (let i = 0; i < jetPos.count; i++) {
      assert.ok(
        Number.isFinite(jetPos.getX(i)) && Number.isFinite(jetPos.getY(i)) && Number.isFinite(jetPos.getZ(i)),
        `Non-finite vertex ${i} in parabolic concrete stream geometry`
      );
    }

    const jetMat = createFlowingConcreteJetMaterial();
    assert.ok(jetMat.material.map === jetMat.texture);
    jetMat.material.dispose();
    jetMat.texture.dispose();
    jetGeom.dispose();
  });
});
