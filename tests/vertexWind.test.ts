import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  PREVAILING_WIND_YAW_RAD,
  SHARED_WIND_UNIFORMS,
  VERTEX_WIND_PRESETS,
  advanceSharedVertexWindClock,
  applyVertexWind,
  getVertexWindDepthMaterial,
} from '../src/components/three/vertexWind';
import { applyWorldProceduralNoise } from '../src/components/three/proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from '../src/components/three/subsurfaceScattering';
import { createInstancedGrassMaterial } from '../src/components/three/InstancedGrass3D';

describe('GPU Vertex Wind Engine, Live Shadow Depth Sync & Triple-Shader Composition', () => {
  it('locks trunk and foliage sway parameters 1:1 on spruce & birch presets while sheltering indoor plants', () => {
    // Spruce bark and needles must share identical trunk+branch sway so needles never detach from boughs
    assert.equal(VERTEX_WIND_PRESETS.spruceTrunk.refSize, VERTEX_WIND_PRESETS.spruceNeedles.refSize);
    assert.equal(VERTEX_WIND_PRESETS.spruceTrunk.swayAmp, VERTEX_WIND_PRESETS.spruceNeedles.swayAmp);
    assert.equal(VERTEX_WIND_PRESETS.spruceTrunk.branchAmp, VERTEX_WIND_PRESETS.spruceNeedles.branchAmp);
    assert.equal(VERTEX_WIND_PRESETS.spruceTrunk.speed, VERTEX_WIND_PRESETS.spruceNeedles.speed);
    assert.equal(VERTEX_WIND_PRESETS.spruceTrunk.flutterAmp, 0);
    assert.ok((VERTEX_WIND_PRESETS.spruceNeedles.flutterAmp ?? 0) > 0);

    // Birch white/dark bark and birch leaf canopy must share identical trunk+branch sway so bark bands never split
    assert.equal(VERTEX_WIND_PRESETS.birchTrunk.refSize, VERTEX_WIND_PRESETS.birchLeaves.refSize);
    assert.equal(VERTEX_WIND_PRESETS.birchTrunk.swayAmp, VERTEX_WIND_PRESETS.birchLeaves.swayAmp);
    assert.equal(VERTEX_WIND_PRESETS.birchTrunk.branchAmp, VERTEX_WIND_PRESETS.birchLeaves.branchAmp);
    assert.equal(VERTEX_WIND_PRESETS.birchTrunk.flutterAmp, 0);
    assert.ok((VERTEX_WIND_PRESETS.birchLeaves.flutterAmp ?? 0) > (VERTEX_WIND_PRESETS.spruceNeedles.flutterAmp ?? 0));

    // Planter foliage must shelter indoor living-room plants while letting outdoor East Terrace plants sway
    assert.equal(VERTEX_WIND_PRESETS.terracePlanter.shelterIndoors, true);
    assert.ok(Number.isFinite(PREVAILING_WIND_YAW_RAD));
  });

  it('synchronizes the global wind clock uniform across InstancedGrass3D and all vertex-wind materials', () => {
    const t0 = SHARED_WIND_UNIFORMS.uTek17WindTime.value;
    const { material: grassMat, uniforms: grassUniforms } = createInstancedGrassMaterial(0.088);
    assert.equal(
      grassUniforms.uGrassTime,
      SHARED_WIND_UNIFORMS.uTek17WindTime,
      'InstancedGrass3D must bind directly to SHARED_WIND_UNIFORMS.uTek17WindTime for coherent gust wavefronts'
    );

    // Advance clock and verify spike clamping at 0.05 s
    advanceSharedVertexWindClock(0.016);
    assert.ok(Math.abs(SHARED_WIND_UNIFORMS.uTek17WindTime.value - (t0 + 0.016)) < 1e-6);
    advanceSharedVertexWindClock(0.5);
    assert.ok(Math.abs(SHARED_WIND_UNIFORMS.uTek17WindTime.value - (t0 + 0.066)) < 1e-6);

    grassMat.dispose();
  });

  it('composes ProceduralNoise + SubsurfaceScattering + VertexWind and generates synced MeshDepthMaterial for live 4K shadows', () => {
    const birchMat = applyVertexWind(
      applySubsurfaceScattering(
        applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ color: '#4f7a3c', roughness: 0.85 }), {
          scale: 1.5,
          albedoAmp: 0.16,
          seed: 309.7,
        }),
        SSS_PRESETS.deciduousLeaves
      ),
      VERTEX_WIND_PRESETS.birchLeaves
    );

    assert.equal(
      birchMat.customProgramCacheKey(),
      'tek17-world-proc-noise-v1|tek17-sss-v1|tek17-vertex-wind-v1'
    );

    const stdShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    birchMat.onBeforeCompile(
      stdShader as unknown as THREE.WebGLProgramParametersWithUniforms,
      {} as THREE.WebGLRenderer
    );

    // Verify all 3 systems coexist cleanly in vertex & fragment shaders
    assert.ok(stdShader.vertexShader.includes('vec3 tek17Wind_computeLocalDisplacement('));
    assert.ok(stdShader.vertexShader.includes('transformed += tek17Wind_computeLocalDisplacement('));
    assert.ok(stdShader.vertexShader.includes('varying vec3 vTek17WorldPos;'));
    assert.ok(stdShader.fragmentShader.includes('float tek17Pn_fbm3( vec3 p )'));
    assert.ok(stdShader.fragmentShader.includes('void RE_Direct_Tek17SSS('));
    assert.equal(stdShader.uniforms.uTek17WindTime, SHARED_WIND_UNIFORMS.uTek17WindTime);

    // Verify matching MeshDepthMaterial compiles cleanly against ShaderLib.depth for swaying 4K cast shadows
    const depthMat = getVertexWindDepthMaterial(birchMat);
    assert.ok(depthMat instanceof THREE.MeshDepthMaterial);
    assert.equal(depthMat.depthPacking, THREE.RGBADepthPacking);
    assert.equal(getVertexWindDepthMaterial(birchMat), depthMat, 'Depth material must be WeakMap-cached');

    const depthShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.depth.uniforms),
      vertexShader: THREE.ShaderLib.depth.vertexShader,
      fragmentShader: THREE.ShaderLib.depth.fragmentShader,
    };
    depthMat.onBeforeCompile(
      depthShader as unknown as THREE.WebGLProgramParametersWithUniforms,
      {} as THREE.WebGLRenderer
    );
    assert.ok(depthShader.vertexShader.includes('transformed += tek17Wind_computeLocalDisplacement('));
    assert.equal(depthShader.uniforms.uTek17WindTime, SHARED_WIND_UNIFORMS.uTek17WindTime);
    assert.equal(depthShader.uniforms.uTek17WindSwayAmp.value, VERTEX_WIND_PRESETS.birchLeaves.swayAmp);

    depthMat.dispose();
    birchMat.dispose();
  });
});
