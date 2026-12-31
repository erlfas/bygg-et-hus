import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SSS_PRESETS, applySubsurfaceScattering } from '../src/components/three/subsurfaceScattering';
import { applyWorldProceduralNoise } from '../src/components/three/proceduralNoise';

describe('Subsurface Scattering PBR Shader Engine, Presets & Procedural Noise Composition', () => {
  it('defines physically bounded optical presets across skin, foliage, EPS, mineral wool, membranes, and timber', () => {
    const presetNames = Object.keys(SSS_PRESETS) as (keyof typeof SSS_PRESETS)[];
    assert.equal(presetNames.length, 12);

    for (const key of presetNames) {
      const p = SSS_PRESETS[key];
      assert.ok(p.scatterColor.startsWith('#') && p.scatterColor.length === 7, `Invalid hex color on preset ${key}`);
      assert.ok(p.wrap > 0 && p.wrap <= 0.85, `Invalid wrap on preset ${key}`);
      assert.ok(p.strength > 0 && p.strength <= 1.5, `Invalid strength on preset ${key}`);
      assert.ok(p.translucency >= 0 && p.translucency <= 1.8, `Invalid translucency on preset ${key}`);
      assert.ok(p.distortion >= 0 && p.distortion <= 1.0, `Invalid distortion on preset ${key}`);
      assert.ok(p.power >= 1.0 && p.power <= 12.0, `Invalid power on preset ${key}`);
      assert.ok(p.ambientScatter >= 0 && p.ambientScatter <= 0.6, `Invalid ambientScatter on preset ${key}`);
      assert.ok(p.thinPass >= 0 && p.thinPass <= 1.0, `Invalid thinPass on preset ${key}`);
    }

    // Physical ordering invariants
    assert.ok(
      SSS_PRESETS.deciduousLeaves.translucency > SSS_PRESETS.softwoodTimber.translucency,
      'Translucent birch/plant leaves must transmit more forward light than solid planed timber'
    );
    assert.ok(
      SSS_PRESETS.epsFoam.wrap > SSS_PRESETS.porcelainGlaze.wrap,
      'Closed-cell EPS foam must have wider terminator wrap than dense porcelain glaze'
    );
    assert.ok(
      SSS_PRESETS.skin.strength > SSS_PRESETS.softwoodTimber.strength,
      'Human dermis must exhibit stronger terminator scatter than timber'
    );
  });

  it('patches MeshStandardMaterial cleanly with RE_Direct_Tek17SSS, RE_IndirectDiffuse_Tek17SSS & thin rim pass', () => {
    const mat = applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#e6b28a', roughness: 0.6 }), {
      ...SSS_PRESETS.skin,
    });

    // Idempotent if called twice on same material
    applySubsurfaceScattering(mat, SSS_PRESETS.epsFoam);
    assert.equal(mat.customProgramCacheKey(), 'tek17-sss-v1');

    const mockShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };

    mat.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

    assert.ok(mockShader.uniforms.uTek17SssColor.value instanceof THREE.Color);
    assert.equal(mockShader.uniforms.uTek17SssWrap.value, SSS_PRESETS.skin.wrap);
    assert.equal(mockShader.uniforms.uTek17SssStrength.value, SSS_PRESETS.skin.strength);
    assert.equal(mockShader.uniforms.uTek17SssTranslucency.value, SSS_PRESETS.skin.translucency);
    assert.equal(mockShader.uniforms.uTek17SssThinPass.value, SSS_PRESETS.skin.thinPass);

    assert.ok(mockShader.fragmentShader.includes('void RE_Direct_Tek17SSS('));
    assert.ok(mockShader.fragmentShader.includes('void RE_IndirectDiffuse_Tek17SSS('));
    assert.ok(mockShader.fragmentShader.includes('#define RE_Direct RE_Direct_Tek17SSS'));
    assert.ok(mockShader.fragmentShader.includes('#define RE_IndirectDiffuse RE_IndirectDiffuse_Tek17SSS'));
    assert.ok(mockShader.fragmentShader.includes('uTek17SssThinPass > 0.001'));

    mat.dispose();
  });

  it('composes seamlessly with applyWorldProceduralNoise in either application order without overwriting hooks', () => {
    const matA = applySubsurfaceScattering(
      applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ color: '#f2f5f9', roughness: 0.88 }), {
        scale: 1.35,
        albedoAmp: 0.05,
        seed: 15.2,
      }),
      SSS_PRESETS.epsFoam
    );
    assert.equal(matA.customProgramCacheKey(), 'tek17-world-proc-noise-v1|tek17-sss-v1');

    const matB = applyWorldProceduralNoise(
      applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#3f704d', roughness: 0.82 }), SSS_PRESETS.deciduousLeaves),
      { scale: 3.5, albedoAmp: 0.12, seed: 139.7 }
    );
    assert.equal(matB.customProgramCacheKey(), 'tek17-sss-v1|tek17-world-proc-noise-v1');

    for (const mat of [matA, matB]) {
      const shader = {
        uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader,
      };
      mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

      // Both world-space 3D procedural noise AND subsurface scattering must coexist in the compiled shader!
      assert.ok(shader.vertexShader.includes('varying vec3 vTek17WorldPos;'));
      assert.ok(shader.fragmentShader.includes('float tek17Pn_fbm3( vec3 p )'));
      assert.ok(shader.fragmentShader.includes('void RE_Direct_Tek17SSS('));
      assert.ok('uTek17NoiseScale' in shader.uniforms);
      assert.ok('uTek17SssColor' in shader.uniforms);
      mat.dispose();
    }
  });
});
