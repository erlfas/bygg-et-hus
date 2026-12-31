import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  applyWorldProceduralNoise,
  clamp01,
  createProceduralColorTexture,
  createProceduralNormalTexture,
  createProceduralRoughnessTexture,
  createSculptedNoiseSphereGeometry,
  fbm3D,
  getNordicTerrainDeltaY,
  periodicFbm2D,
  periodicPerlin2D,
  periodicRidgedFbm2D,
  periodicWarpedFbm2D,
  periodicWorley2D,
} from '../src/components/three/proceduralNoise';

describe('Procedural Noise Engine (Periodic 2D, 3D Sculpting, PBR DataTextures & GLSL Shader Patching)', () => {
  it('guarantees bit-exact periodic tile continuity and non-degenerate variance across all 2D noise families', () => {
    const samplesPerlin: number[] = [];
    const samplesFbm: number[] = [];
    const samplesRidged: number[] = [];
    const samplesWarped: number[] = [];
    const worleyCellIds = new Set<number>();

    for (let i = 0; i < 32; i++) {
      const t = (i + 0.37) / 32;

      // Exact seam equality at u=0 vs u=1 and v=0 vs v=1
      assert.ok(Math.abs(periodicPerlin2D(0, t, 6, 6, 101) - periodicPerlin2D(1, t, 6, 6, 101)) < 1e-12);
      assert.ok(Math.abs(periodicPerlin2D(t, 0, 6, 6, 101) - periodicPerlin2D(t, 1, 6, 6, 101)) < 1e-12);

      assert.ok(Math.abs(periodicFbm2D(0, t, 4, 4, 4, 202) - periodicFbm2D(1, t, 4, 4, 4, 202)) < 1e-12);
      assert.ok(Math.abs(periodicFbm2D(t, 0, 4, 4, 4, 202) - periodicFbm2D(t, 1, 4, 4, 4, 202)) < 1e-12);

      assert.ok(Math.abs(periodicRidgedFbm2D(0, t, 5, 5, 4, 303) - periodicRidgedFbm2D(1, t, 5, 5, 4, 303)) < 1e-12);
      assert.ok(Math.abs(periodicRidgedFbm2D(t, 0, 5, 5, 4, 303) - periodicRidgedFbm2D(t, 1, 5, 5, 4, 303)) < 1e-12);

      assert.ok(
        Math.abs(periodicWarpedFbm2D(0, t, 4, 4, 4, 0.1, 404) - periodicWarpedFbm2D(1, t, 4, 4, 4, 0.1, 404)) < 1e-12
      );
      assert.ok(
        Math.abs(periodicWarpedFbm2D(t, 0, 4, 4, 4, 0.1, 404) - periodicWarpedFbm2D(t, 1, 4, 4, 4, 0.1, 404)) < 1e-12
      );

      const w0 = periodicWorley2D(0, t, 12, 12, 505);
      const w1 = periodicWorley2D(1, t, 12, 12, 505);
      assert.ok(Math.abs(w0.f1 - w1.f1) < 1e-12 && Math.abs(w0.edge - w1.edge) < 1e-12);
      assert.equal(w0.cellId, w1.cellId);

      for (let j = 0; j < 8; j++) {
        const s = (j + 0.61) / 8;
        const p = periodicPerlin2D(t, s, 6, 6, 101);
        const f = periodicFbm2D(t, s, 4, 4, 4, 202);
        const r = periodicRidgedFbm2D(t, s, 5, 5, 4, 303);
        const w = periodicWarpedFbm2D(t, s, 4, 4, 4, 0.1, 404);
        const cell = periodicWorley2D(t, s, 12, 12, 505);

        assert.ok(p >= -1 && p <= 1);
        assert.ok(f >= -1 && f <= 1);
        assert.ok(r >= 0 && r <= 1);
        assert.ok(w >= -1 && w <= 1);
        assert.ok(cell.f1 >= 0 && cell.f1 <= 1);
        assert.ok(cell.f2 >= cell.f1);
        assert.ok(cell.edge >= 0 && cell.edge <= 1);
        assert.ok(cell.cellId >= 0 && cell.cellId < 1);

        samplesPerlin.push(p);
        samplesFbm.push(f);
        samplesRidged.push(r);
        samplesWarped.push(w);
        worleyCellIds.add(Math.round(cell.cellId * 10000));
      }
    }

    const spread = (arr: number[]) => Math.max(...arr) - Math.min(...arr);
    assert.ok(spread(samplesPerlin) > 0.8, 'Periodic Perlin noise must span a rich dynamic range');
    assert.ok(spread(samplesFbm) > 0.5, 'Periodic fBm noise must exhibit strong multi-octave variation');
    assert.ok(spread(samplesRidged) > 0.35, 'Periodic ridged multifractal noise must exhibit distinct ridges');
    assert.ok(spread(samplesWarped) > 0.45, 'Domain-warped fBm noise must exhibit strong organic variation');
    assert.ok(worleyCellIds.size >= 25, 'Periodic Worley noise must distinguish many individual Voronoi cells');
  });

  it('synthesizes unit-normalized linear tangent-space normal maps and sRGB/linear PBR DataTextures', () => {
    const colorTex = createProceduralColorTexture(64, 4, 4, (u, v) => {
      const n = periodicWarpedFbm2D(u, v, 4, 4, 3, 0.08, 701);
      const lum = 128 + n * 45;
      return [lum, lum * 0.9, lum * 0.8];
    });
    assert.equal(colorTex.colorSpace, THREE.SRGBColorSpace);
    assert.equal(colorTex.wrapS, THREE.RepeatWrapping);
    assert.equal(colorTex.generateMipmaps, true);

    const roughTex = createProceduralRoughnessTexture(64, 4, 4, (u, v) =>
      clamp01(0.75 + periodicFbm2D(u, v, 4, 4, 3, 709) * 0.15)
    );
    assert.equal(roughTex.colorSpace, THREE.NoColorSpace);

    const normTex = createProceduralNormalTexture(64, 4, 4, 3.0, (u, v) =>
      clamp01(0.5 + periodicWarpedFbm2D(u, v, 4, 4, 4, 0.1, 719) * 0.35)
    );
    assert.equal(normTex.colorSpace, THREE.NoColorSpace);
    const bytes = normTex.image.data as Uint8Array;
    assert.equal(bytes.length, 64 * 64 * 4);

    let nonFlatCount = 0;
    for (let i = 0; i < bytes.length; i += 4) {
      const nx = (bytes[i] / 255) * 2 - 1;
      const ny = (bytes[i + 1] / 255) * 2 - 1;
      const nz = (bytes[i + 2] / 255) * 2 - 1;
      const len = Math.hypot(nx, ny, nz);
      assert.ok(len > 0.96 && len < 1.04, `Normal vector must be unit length, got ${len}`);
      assert.ok(nz > 0.0, `Tangent-space normal Z must point outward (+Z), got ${nz}`);
      if (Math.hypot(nx, ny) > 0.08) nonFlatCount++;
    }
    assert.ok(nonFlatCount > 64 * 64 * 0.4, 'Normal map must contain rich non-flat surface gradients');
  });

  it('keeps the entire construction pad & driveway flat (0.000 m) while sculpting outer meadow & 3D rock meshes', () => {
    // Building pad, material depots, crane & pump zones must remain 100% flat
    for (const [wx, wz] of [
      [0, 0],
      [-4.8, -3.6],
      [4.8, 3.6],
      [-8.5, 6.2],
      [8.5, -5.5],
      [-1.2, 12.5],
      [-3.1, 17.5],
      [1.8, 9.0],
    ]) {
      assert.equal(
        getNordicTerrainDeltaY(wx, wz),
        0,
        `Construction/driveway coordinate (${wx}, ${wz}) must have 0.000 m terrain displacement`
      );
    }

    // Outer meadow perimeter must exhibit smooth 3D fBm rolling terrain relief
    const outerHeights = [
      getNordicTerrainDeltaY(-22, -18),
      getNordicTerrainDeltaY(24, -20),
      getNordicTerrainDeltaY(-26, 16),
      getNordicTerrainDeltaY(25, 22),
      fbm3D(1.3, 2.7, -0.9, 4, 317),
    ];
    assert.ok(outerHeights.every(Number.isFinite));
    assert.ok(
      outerHeights.slice(0, 4).some((h) => Math.abs(h) > 0.12),
      'Outer Nordic meadow must exhibit non-zero 3D fBm elevation relief'
    );

    const boulderGeom = createSculptedNoiseSphereGeometry(1.0, 2, {
      freq: 1.6,
      amp: 0.24,
      ridgeAmp: 0.14,
      seed: 7103,
      flattenBottom: 0.48,
    });
    const pos = boulderGeom.attributes.position;
    const norm = boulderGeom.attributes.normal;
    let radiiMin = Infinity;
    let radiiMax = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i), pos.getZ(i));
      radiiMin = Math.min(radiiMin, r);
      radiiMax = Math.max(radiiMax, r);
      const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(nLen > 0.98 && nLen < 1.02, 'Sculpted geometry normals must be unit length');
    }
    assert.ok(radiiMax - radiiMin > 0.15, '3D noise-sculpted boulder must deviate organically from a sphere');
    boulderGeom.dispose();
  });

  it('patches Three.js MeshStandardMaterial GLSL shaders cleanly with world-space 3D procedural noise', () => {
    const mat = applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }), {
      scale: 0.68,
      albedoAmp: 0.12,
      roughnessAmp: 0.14,
      microBumpAmp: 0.06,
      anisotropy: [2.5, 0.65, 2.5],
      seed: 31.7,
    });

    assert.equal(mat.customProgramCacheKey(), 'tek17-world-proc-noise-v1');
    assert.equal(typeof mat.onBeforeCompile, 'function');

    const mockShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };

    mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

    // Uniform bindings
    assert.equal(mockShader.uniforms.uTek17NoiseScale.value, 0.68);
    assert.equal(mockShader.uniforms.uTek17AlbedoAmp.value, 0.12);
    assert.equal(mockShader.uniforms.uTek17RoughAmp.value, 0.14);
    assert.equal(mockShader.uniforms.uTek17MicroBumpAmp.value, 0.06);
    assert.equal(mockShader.uniforms.uTek17NoiseSeed.value, 31.7);

    // Vertex world-position varying supporting instancing & batching
    assert.ok(mockShader.vertexShader.includes('varying vec3 vTek17WorldPos;'));
    assert.ok(mockShader.vertexShader.includes('USE_INSTANCING'));
    assert.ok(mockShader.vertexShader.includes('vTek17WorldPos = tek17Wp.xyz;'));

    // Fragment 3D fBm anti-tiling albedo, roughness & Nyquist-filtered micro-bump hooks
    assert.ok(mockShader.fragmentShader.includes('float tek17Pn_fbm3( vec3 p )'));
    assert.ok(mockShader.fragmentShader.includes('diffuseColor.rgb *= tek17Tone * tek17WarmShift;'));
    assert.ok(mockShader.fragmentShader.includes('roughnessFactor = clamp( roughnessFactor + tek17RoughDelta'));
    assert.ok(mockShader.fragmentShader.includes('tek17Fade = 1.0 - smoothstep( 0.24, 0.78, tek17Fw )'));

    mat.dispose();
  });
});
