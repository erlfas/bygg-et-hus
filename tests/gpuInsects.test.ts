import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  GPU_INSECT_COUNTS,
  GPU_INSECT_FRAGMENT_SHADER,
  GPU_INSECT_VERTEX_SHADER,
  TOTAL_GPU_INSECT_PARTICLES,
  createGpuInsectGeometry,
  createGpuInsectMaterial,
  evaluateGpuInsectPositionCpu,
  generateGpuInsectSwarmData,
  isInsideHouseInsectExclusion,
} from '../src/components/three/GpuInsects3D';
import {
  NORDIC_POND_WATER_Y,
  getNordicPondMetric,
  getNordicTerrainDeltaY,
} from '../src/components/three/proceduralNoise';
import { SHARED_WIND_UNIFORMS } from '../src/components/three/vertexWind';

describe('GPU Particle Insect Simulation (Dragonflies, Pond Midges, Pollinators & Canopy Swarms)', () => {
  it('generates 640 deterministic single-draw-call GPU insect particles across all 4 ecological habitats', () => {
    const data = generateGpuInsectSwarmData();
    assert.equal(data.count, TOTAL_GPU_INSECT_PARTICLES);
    assert.equal(data.count, 640);
    assert.equal(data.anchors.length, data.count * 3);
    assert.equal(data.seeds.length, data.count * 4);
    assert.equal(data.params.length, data.count * 4);

    const speciesCounts = [0, 0, 0, 0];
    for (let i = 0; i < data.count; i++) {
      const ax = data.anchors[i * 3];
      const ay = data.anchors[i * 3 + 1];
      const az = data.anchors[i * 3 + 2];
      assert.ok(Number.isFinite(ax) && Number.isFinite(ay) && Number.isFinite(az));
      assert.equal(
        isInsideHouseInsectExclusion(ax, az),
        false,
        `Insect anchor ${i} spawned inside house construction zone at (${ax}, ${az})`
      );

      const sp = Math.round(data.params[i * 4]);
      assert.ok(sp >= 0 && sp <= 3);
      speciesCounts[sp]++;
    }

    assert.equal(speciesCounts[0], GPU_INSECT_COUNTS.pondMidges);
    assert.equal(speciesCounts[1], GPU_INSECT_COUNTS.dragonflies);
    assert.equal(speciesCounts[2], GPU_INSECT_COUNTS.meadowPollinators);
    assert.equal(speciesCounts[3], GPU_INSECT_COUNTS.canopySwarmers);

    const geom = createGpuInsectGeometry(data);
    assert.equal(geom.getAttribute('position').count, TOTAL_GPU_INSECT_PARTICLES);
    assert.equal(geom.getAttribute('aInsectSeed').itemSize, 4);
    assert.equal(geom.getAttribute('aInsectParams').itemSize, 4);
    assert.ok(geom.boundingSphere && geom.boundingSphere.radius >= 35);
    geom.dispose();
  });

  it('keeps 100% of insects above pond water, above meadow ground, and outside house walls across time & wind gusts', () => {
    const data = generateGpuInsectSwarmData();
    const testTimes = [0.0, 1.35, 3.7, 8.25];

    for (const t of testTimes) {
      for (let i = 0; i < data.count; i++) {
        const anchor: [number, number, number] = [
          data.anchors[i * 3],
          data.anchors[i * 3 + 1],
          data.anchors[i * 3 + 2],
        ];
        const seed: [number, number, number, number] = [
          data.seeds[i * 4],
          data.seeds[i * 4 + 1],
          data.seeds[i * 4 + 2],
          data.seeds[i * 4 + 3],
        ];
        const param: [number, number, number, number] = [
          data.params[i * 4],
          data.params[i * 4 + 1],
          data.params[i * 4 + 2],
          data.params[i * 4 + 3],
        ];

        const [wx, wy, wz] = evaluateGpuInsectPositionCpu(anchor, seed, param, t, [0.84, 0.54], 1.45);
        assert.ok(Number.isFinite(wx) && Number.isFinite(wy) && Number.isFinite(wz));

        // Never enter the indoor house footprint
        assert.equal(
          Math.abs(wx) < 7.45 && wz > -6.1 && wz < 8.4,
          false,
          `Insect ${i} flew inside house envelope at (${wx.toFixed(2)}, ${wz.toFixed(2)})`
        );

        const pm = getNordicPondMetric(wx, wz);
        if (pm < 1.12) {
          assert.ok(
            wy >= NORDIC_POND_WATER_Y + 0.044,
            `Pond insect ${i} dipped into pond water: wy=${wy} vs water=${NORDIC_POND_WATER_Y}`
          );
        } else {
          const groundY = -0.92 + getNordicTerrainDeltaY(wx, wz);
          assert.ok(
            wy >= groundY + 0.14,
            `Meadow insect ${i} clipped below terrain: wy=${wy} vs ground=${groundY}`
          );
        }
      }
    }
  });

  it('produces hover-and-dart dragonfly velocity bursts and downwind swarm drift during gusts', () => {
    const data = generateGpuInsectSwarmData();
    // Pick the first dragonfly (index = GPU_INSECT_COUNTS.pondMidges)
    const dfIdx = GPU_INSECT_COUNTS.pondMidges;
    const anchor: [number, number, number] = [
      data.anchors[dfIdx * 3],
      data.anchors[dfIdx * 3 + 1],
      data.anchors[dfIdx * 3 + 2],
    ];
    const seed: [number, number, number, number] = [
      data.seeds[dfIdx * 4],
      data.seeds[dfIdx * 4 + 1],
      data.seeds[dfIdx * 4 + 2],
      data.seeds[dfIdx * 4 + 3],
    ];
    const param: [number, number, number, number] = [
      data.params[dfIdx * 4],
      data.params[dfIdx * 4 + 1],
      data.params[dfIdx * 4 + 2],
      data.params[dfIdx * 4 + 3],
    ];
    assert.equal(param[0], 1, 'Expected dragonfly speciesId = 1');

    let minSpeed = Infinity;
    let maxSpeed = 0;
    const dt = 0.02;
    for (let s = 0; s < 160; s++) {
      const t = s * 0.035;
      const p0 = evaluateGpuInsectPositionCpu(anchor, seed, param, t, [1, 0], 0.5);
      const p1 = evaluateGpuInsectPositionCpu(anchor, seed, param, t + dt, [1, 0], 0.5);
      const speed = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) / dt;
      minSpeed = Math.min(minSpeed, speed);
      maxSpeed = Math.max(maxSpeed, speed);
    }

    assert.ok(maxSpeed > 0.35, `Dragonfly dart burst must move briskly, got maxSpeed=${maxSpeed}`);
    assert.ok(
      maxSpeed > minSpeed * 3.5,
      `Dragonfly flight must alternate slow hovering (${minSpeed.toFixed(3)}) with fast darts (${maxSpeed.toFixed(3)})`
    );

    // Verify wind-gust downwind drift on a pond midge (index 0)
    const midgeAnchor: [number, number, number] = [data.anchors[0], data.anchors[1], data.anchors[2]];
    const midgeSeed: [number, number, number, number] = [data.seeds[0], data.seeds[1], data.seeds[2], data.seeds[3]];
    const midgeParam: [number, number, number, number] = [
      data.params[0],
      data.params[1],
      data.params[2],
      data.params[3],
    ];

    const calmPos = evaluateGpuInsectPositionCpu(midgeAnchor, midgeSeed, midgeParam, 2.0, [1, 0], 0.0);
    const gustPos = evaluateGpuInsectPositionCpu(midgeAnchor, midgeSeed, midgeParam, 2.0, [1, 0], 1.8);
    assert.ok(gustPos[0] > calmPos[0] + 0.05, '+X wind gust must drift midge swarm downwind (+X)');
  });

  it('binds GPU insect ShaderMaterial to SHARED_WIND_UNIFORMS with velocity-aligned gl_PointCoord wing shaders', () => {
    const mat = createGpuInsectMaterial(true);
    assert.equal(mat.uniforms.uTek17WindTime, SHARED_WIND_UNIFORMS.uTek17WindTime);
    assert.equal(mat.uniforms.uTek17WindDir, SHARED_WIND_UNIFORMS.uTek17WindDir);
    assert.equal(mat.uniforms.uTek17WindGustAmp, SHARED_WIND_UNIFORMS.uTek17WindGustAmp);
    assert.equal(mat.transparent, true);
    assert.equal(mat.depthWrite, false);

    assert.ok(GPU_INSECT_VERTEX_SHADER.includes('gl_PointSize = clamp('));
    assert.ok(GPU_INSECT_VERTEX_SHADER.includes('vHeading2D'));
    assert.ok(GPU_INSECT_FRAGMENT_SHADER.includes('gl_PointCoord'));
    assert.ok(GPU_INSECT_FRAGMENT_SHADER.includes('sdSegment2D'));
    mat.dispose();
  });
});
