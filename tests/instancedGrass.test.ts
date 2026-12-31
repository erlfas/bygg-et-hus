import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  createCurvedGrassBladeGeometry,
  createInstancedGrassMaterial,
  generateNordicMeadowGrassData,
  generateStep16GardenGrassData,
  getStep16GardenLawnSurfaceY,
  isExcludedFromNordicMeadowGrass,
} from '../src/components/three/InstancedGrass3D';
import { getNordicTerrainDeltaY } from '../src/components/three/proceduralNoise';

describe('GPU-Instanced 3D Botanical Grass (Blade Geometry, Exclusion Zones, Terrain Seating & Wind-SSS Shader)', () => {
  it('builds a curved, tapered 9-vertex / 7-triangle 3D grass blade with unit midrib normals', () => {
    const geom = createCurvedGrassBladeGeometry(4);
    const pos = geom.attributes.position;
    const norm = geom.attributes.normal;
    const uv = geom.attributes.uv;
    const idx = geom.getIndex();

    assert.equal(pos.count, 9, '4-segment tapered blade must have 2*4 + 1 = 9 vertices');
    assert.ok(idx !== null);
    assert.equal(idx.count, 21, '4-segment tapered blade must have 7 triangles (21 indices)');
    assert.equal(uv.count, 9);

    // Root width = 1.0 (-0.5 .. +0.5) at y = 0; sharp tip width = 0 at y = 1.0 with forward arch z = 0.24
    assert.ok(Math.abs(pos.getX(0) - -0.5) < 1e-6 && Math.abs(pos.getY(0)) < 1e-6);
    assert.ok(Math.abs(pos.getX(1) - 0.5) < 1e-6 && Math.abs(pos.getY(1)) < 1e-6);
    assert.ok(Math.abs(pos.getX(8)) < 1e-6 && Math.abs(pos.getY(8) - 1.0) < 1e-6);
    assert.ok(Math.abs(pos.getZ(8) - 0.24) < 1e-5);

    // Left and right blade edges must have opposing X midrib camber normals and unit length
    assert.ok(norm.getX(0) < -0.2 && norm.getX(1) > 0.2);
    for (let i = 0; i < norm.count; i++) {
      const len = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
      assert.ok(len > 0.99 && len < 1.01, `Blade normal ${i} must be unit length, got ${len}`);
    }
    geom.dispose();
  });

  it('roots 100% of Nordic meadow grass instances onto terrain while strictly excluding gravel pad, driveway, curbs, boulders & trunks', () => {
    const meadow = generateNordicMeadowGrassData(16000);
    assert.ok(meadow.count >= 12000, `Expected dense meadow blade count >= 12000, got ${meadow.count}`);
    assert.equal(meadow.matrices.length, meadow.count * 16);
    assert.equal(meadow.bladeParams.length, meadow.count * 4);
    assert.equal(meadow.positions.length, meadow.count * 3);

    for (let i = 0; i < meadow.count; i++) {
      const wx = meadow.positions[i * 3];
      const wy = meadow.positions[i * 3 + 1];
      const wz = meadow.positions[i * 3 + 2];

      assert.equal(
        isExcludedFromNordicMeadowGrass(wx, wz),
        false,
        `Meadow grass blade ${i} at (${wx.toFixed(2)}, ${wz.toFixed(2)}) encroached on gravel pad, driveway, boulder, or trunk!`
      );

      const expectedY = -0.92 + getNordicTerrainDeltaY(wx, wz) - 0.015;
      assert.ok(
        Math.abs(wy - expectedY) < 1e-4,
        `Meadow blade ${i} Y=${wy} drifted from sculpted terrain height ${expectedY}`
      );
    }

    // Explicitly verify hardscape centers are excluded
    assert.equal(isExcludedFromNordicMeadowGrass(0, 1.2), true, 'Gravel pad center must exclude grass');
    assert.equal(isExcludedFromNordicMeadowGrass(-1.2, 12.5), true, 'Driveway center must exclude grass');
    assert.equal(isExcludedFromNordicMeadowGrass(-3.35, 11.0), true, 'Granite curb must exclude grass');
    assert.equal(isExcludedFromNordicMeadowGrass(-9.6, -2.4), true, 'Granite boulder must exclude grass');
  });

  it('roots 100% of Step 16 garden lawn blades onto sloped backfill slabs while excluding drip gravel, terrace, steps & firewood rack', () => {
    const garden = generateStep16GardenGrassData(8000);
    assert.ok(garden.count >= 6500, `Expected Step 16 garden blade count >= 6500, got ${garden.count}`);

    for (let i = 0; i < garden.count; i++) {
      const wx = garden.positions[i * 3];
      const wy = garden.positions[i * 3 + 1];
      const wz = garden.positions[i * 3 + 2];

      const slabY = getStep16GardenLawnSurfaceY(wx, wz);
      assert.notEqual(
        slabY,
        null,
        `Step 16 blade ${i} at (${wx.toFixed(2)}, ${wz.toFixed(2)}) fell outside garden lawn slabs`
      );
      assert.ok(Math.abs(wy - (slabY! - 0.01)) < 1e-4);
    }

    // Verify excluded zones return null
    assert.equal(getStep16GardenLawnSurfaceY(0, -4.16), null, 'North capillary gravel strip must exclude lawn blades');
    assert.equal(getStep16GardenLawnSurfaceY(6.2, 0.0), null, 'East timber terrace must exclude lawn blades');
    assert.equal(getStep16GardenLawnSurfaceY(6.7, 3.05), null, 'East veranda stair steps must exclude lawn blades');
    assert.equal(getStep16GardenLawnSurfaceY(-5.35, 0.55), null, 'West birch firewood rack must exclude lawn blades');
  });

  it('compiles combined GPU-instanced wind bending, backface-safe upward normal blend & chlorophyll SSS shader', () => {
    const { material, uniforms } = createInstancedGrassMaterial(0.088);

    assert.equal(material.side, THREE.DoubleSide);
    assert.equal(material.customProgramCacheKey(), 'tek17-instanced-grass-v1|tek17-sss-v1');
    assert.equal(uniforms.uGrassWindStrength.value, 0.088);

    const mockShader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };

    material.onBeforeCompile(mockShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

    // Wind & instancing attributes in vertex shader
    assert.ok(mockShader.vertexShader.includes('attribute vec4 aBladeParams;'));
    assert.ok(mockShader.vertexShader.includes('mvPosition.xyz += grassWindOffset;'));
    assert.ok(mockShader.vertexShader.includes('worldPosition.xyz += grassWindOffset;'));

    // Botanical root-to-tip shading, backface-safe normal blend & chlorophyll SSS in fragment shader
    assert.ok(mockShader.fragmentShader.includes('diffuseColor.rgb *= bladeAlbedo * rootAo;'));
    assert.ok(mockShader.fragmentShader.includes('mix( vGrassUpView, normal,'));
    assert.ok(mockShader.fragmentShader.includes('void RE_Direct_Tek17SSS('));
    assert.ok('uGrassTime' in mockShader.uniforms);
    assert.ok('uTek17SssColor' in mockShader.uniforms);

    material.dispose();
  });
});
