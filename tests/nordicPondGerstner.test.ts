import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  NORDIC_POND_CENTER_X,
  NORDIC_POND_CENTER_Z,
  NORDIC_POND_RX,
  NORDIC_POND_RZ,
  NORDIC_POND_WATER_Y,
  applyWorldProceduralNoise,
  getNordicPondMetric,
  getNordicTerrainDeltaY,
} from '../src/components/three/proceduralNoise';
import {
  NORDIC_POND_CAMERA_PRESET,
  POND_GERSTNER_WAVES,
  POND_WATER_FRAGMENT_SHADER,
  POND_WATER_VERTEX_SHADER,
  applyPondUnderwaterCaustics,
  computePlanarReflectionMatrices,
  createPondBasinGeometry,
  createPondWaterMaterial,
  createPondWaterSurfaceGeometry,
  evaluatePondCaustics,
  evaluatePondGerstnerWaves,
} from '../src/components/three/NordicGardenPond3D';
import { createNordicMeadowGeometry } from '../src/components/three/NordicSiteEnvironment';
import { SHARED_WIND_UNIFORMS } from '../src/components/three/vertexWind';
import {
  generateNordicMeadowGrassData,
  isExcludedFromNordicMeadowGrass,
} from '../src/components/three/InstancedGrass3D';

describe('Exterior Garden Pond Basin, Small Wind-Coupled Gerstner Waves & Shoreline Grass Exclusion', () => {
  it('carves a full-volume 1.05 m deep U-bowl pond bed with a 360-degree leveled shoreline berm clear of the gravel pad', () => {
    assert.equal(getNordicPondMetric(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z), 0);
    const centerGroundY = -0.92 + getNordicTerrainDeltaY(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z);
    assert.ok(
      Math.abs(centerGroundY - -1.936) < 1e-4,
      `Pond center bed should be -1.936 m (1.05 m deep beneath brimming -0.886 m waterline), got ${centerGroundY}`
    );
    assert.ok(
      Math.abs((NORDIC_POND_WATER_Y - centerGroundY) - 1.05) < 1e-4,
      `Expected 1.05 m deep water column at pond center, got ${NORDIC_POND_WATER_Y - centerGroundY}`
    );

    // Verify U-bowl holds deep water volume halfway out toward the bank (pm = 0.5 -> > 70 cm deep)
    const midX = NORDIC_POND_CENTER_X + 0.5 * NORDIC_POND_RX * (1 + 0.085 * Math.sin(0.65) + 0.055 * Math.cos(-1.05) + 0.032 * Math.sin(2.1));
    const midDepth = NORDIC_POND_WATER_Y - (-0.92 + getNordicTerrainDeltaY(midX, NORDIC_POND_CENTER_Z));
    assert.ok(midDepth > 0.7, `Expected full U-bowl mid-radius water depth > 0.70 m, got ${midDepth}`);

    // Verify all 36 azimuth directions around the organic scalloped contour
    for (let i = 0; i < 36; i++) {
      const theta = (i / 36) * Math.PI * 2;
      const contour =
        1.0 +
        0.085 * Math.sin(3 * theta + 0.65) +
        0.055 * Math.cos(2 * theta - 1.05) +
        0.032 * Math.sin(5 * theta + 2.1);

      // Exact waterline (pm = 1.0)
      const shoreX = NORDIC_POND_CENTER_X + Math.cos(theta) * contour * NORDIC_POND_RX;
      const shoreZ = NORDIC_POND_CENTER_Z + Math.sin(theta) * contour * NORDIC_POND_RZ;
      assert.ok(Math.abs(getNordicPondMetric(shoreX, shoreZ) - 1.0) < 1e-5);
      const shoreY = -0.92 + getNordicTerrainDeltaY(shoreX, shoreZ);
      assert.ok(
        Math.abs(shoreY - NORDIC_POND_WATER_Y) < 1e-3,
        `Shoreline at azimuth ${i} must meet water plane ${NORDIC_POND_WATER_Y}, got ${shoreY}`
      );
      assert.ok(shoreX < -8.5, `Pond shoreline X=${shoreX} must remain well clear of the -7.75 m gravel pad`);

      // Leveled dry bank berm (pm = 1.14) must sit > 2.8 cm above water all 360° around so water never overflows
      const bermX = NORDIC_POND_CENTER_X + Math.cos(theta) * (1.14 * contour) * NORDIC_POND_RX;
      const bermZ = NORDIC_POND_CENTER_Z + Math.sin(theta) * (1.14 * contour) * NORDIC_POND_RZ;
      const bermY = -0.92 + getNordicTerrainDeltaY(bermX, bermZ);
      assert.ok(
        bermY > NORDIC_POND_WATER_Y + 0.028,
        `Pond bank berm at azimuth ${i} (${bermY}) must sit cleanly above water level ${NORDIC_POND_WATER_Y}`
      );
    }
  });

  it('simulates loop-free small trochoidal Gerstner waves coupled to wind direction, gusts, fetch & shoreline shoaling', () => {
    // 1. Loop-free Jacobian condition: sum(Q_i * k_i * A_i) < 1.0
    let steepnessSum = 0;
    for (const w of POND_GERSTNER_WAVES) {
      const k = (Math.PI * 2) / w.wavelengthM;
      steepnessSum += w.steepness * k * w.amplitudeM;
      assert.ok(w.wavelengthM >= 0.08 && w.wavelengthM <= 0.75, 'Pond wavelengths must remain small ripples');
      assert.ok(w.amplitudeM > 0 && w.amplitudeM <= 0.01, 'Pond wave amplitudes must remain small (< 1 cm per mode)');
    }
    assert.ok(steepnessSum < 0.35, `Trochoidal steepness sum ${steepnessSum} must remain strictly loop-free (< 1.0)`);

    // 2. Dynamic unsteady small ripples at pond center with upward unit normals
    const elevations: number[] = [];
    for (let s = 0; s < 20; s++) {
      const res = evaluatePondGerstnerWaves(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z, s * 0.13, [0.84, 0.54], 1.0);
      const [dx, dy, dz] = res.displacement;
      const [nx, ny, nz] = res.normal;
      assert.ok(Math.abs(dy) < 0.03, `Combined small Gerstner wave height ${dy} m must stay below 3 cm`);
      assert.ok(Math.hypot(dx, dz) < 0.015, 'Horizontal trochoidal pinch must remain subtle');
      assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1.0) < 1e-6, 'Analytical Gerstner normal must be unit length');
      assert.ok(ny > 0.88, `Small pond wave normal Y=${ny} must point upward without overturning`);
      elevations.push(dy);
    }
    assert.ok(Math.max(...elevations) - Math.min(...elevations) > 0.004, 'Gerstner waves must oscillate dynamically over time');

    // 3. Wind-gust coupling: stronger wind gust increases effectiveGain and wave amplitude
    const lull = evaluatePondGerstnerWaves(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z, 1.25, [0.84, 0.54], 0.4);
    const gust = evaluatePondGerstnerWaves(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z, 1.25, [0.84, 0.54], 1.6);
    assert.ok(gust.effectiveGain > lull.effectiveGain * 2.5, 'Gerstner wave gain must scale up during wind gusts');
    assert.ok(Math.abs(gust.displacement[1]) > Math.abs(lull.displacement[1]) * 2.5);

    // 4. Wind-direction alignment: pure +X wind vs pure +Z wind rotates horizontal trochoid & normal tilt
    const eastWind = evaluatePondGerstnerWaves(NORDIC_POND_CENTER_X + 0.11, NORDIC_POND_CENTER_Z, 0.7, [1, 0], 1.0);
    const southWind = evaluatePondGerstnerWaves(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z + 0.11, 0.7, [0, 1], 1.0);
    assert.ok(Math.abs(eastWind.normal[0]) > Math.abs(eastWind.normal[2]), '+X wind must tilt wave normals predominantly along X');
    assert.ok(Math.abs(southWind.normal[2]) > Math.abs(southWind.normal[0]), '+Z wind must tilt wave normals predominantly along Z');

    // 5. Shoreline shoaling damping: displacement -> 0 right at pm >= 1.0
    const atShore = evaluatePondGerstnerWaves(NORDIC_POND_CENTER_X + NORDIC_POND_RX * 1.18, NORDIC_POND_CENTER_Z, 1.5);
    assert.equal(atShore.effectiveGain, 0);
    assert.deepEqual(atShore.displacement, [0, 0, 0]);
    assert.deepEqual(atShore.normal, [0, 1, 0]);
  });

  it('binds PondWaterMaterial directly to SHARED_WIND_UNIFORMS and excludes 100% of meadow grass from open water', () => {
    const mat = createPondWaterMaterial(true);
    assert.equal(mat.uniforms.uTek17WindTime, SHARED_WIND_UNIFORMS.uTek17WindTime);
    assert.equal(mat.uniforms.uTek17WindDir, SHARED_WIND_UNIFORMS.uTek17WindDir);
    assert.equal(mat.uniforms.uTek17WindGustAmp, SHARED_WIND_UNIFORMS.uTek17WindGustAmp);

    assert.ok(POND_WATER_VERTEX_SHADER.includes('disp.x += steeps[ i ] * a * d.x * cos( ph );'));
    assert.ok(POND_WATER_FRAGMENT_SHADER.includes('vec3 N = normalize( cross( dPdz, dPdx ) );'));
    assert.ok(POND_WATER_FRAGMENT_SHADER.includes('fresnel = 0.02 + 0.98 * pow( 1.0 - cosTheta, 5.0 )'));
    assert.ok(
      POND_WATER_FRAGMENT_SHADER.includes('waterTransmittance = exp( -waterDepth * 0.46 )') &&
        POND_WATER_FRAGMENT_SHADER.includes('bottomVisibility = ( 1.0 - mirrorFresnel ) * waterTransmittance') &&
        POND_WATER_FRAGMENT_SHADER.includes('texture2D( uReflectionMap') &&
        POND_WATER_FRAGMENT_SHADER.includes('shallowBlue') &&
        POND_WATER_FRAGMENT_SHADER.includes('deepSapphire') &&
        POND_WATER_FRAGMENT_SHADER.includes('catPawPatch') &&
        POND_WATER_FRAGMENT_SHADER.includes('streakRipple') &&
        POND_WATER_FRAGMENT_SHADER.includes('windCrestSheen'),
      'Water shader must combine sapphire-blue Beer-Lambert transparency to 1.05 m bottom, travelling wind-gust ripples & planar reflection'
    );
    assert.equal(mat.transparent, true);
    assert.equal(mat.depthWrite, false, 'Water surface must use depthWrite=false so 3D bed & stone caustics render cleanly beneath');
    mat.dispose();

    // Grass exclusion check
    assert.equal(isExcludedFromNordicMeadowGrass(NORDIC_POND_CENTER_X, NORDIC_POND_CENTER_Z), true);
    const meadow = generateNordicMeadowGrassData(12000);
    for (let i = 0; i < meadow.count; i++) {
      const wx = meadow.positions[i * 3];
      const wz = meadow.positions[i * 3 + 2];
      assert.ok(
        getNordicPondMetric(wx, wz) >= 1.035,
        `Grass blade ${i} sprouted inside pond water at (${wx.toFixed(2)}, ${wz.toFixed(2)})`
      );
    }
  });

  it('projects crisp Snell-refracted, prism-dispersed, wind-coupled underwater caustics onto 3D pond bed & stones', () => {
    // 1. Dry surfaces above waterline or outside shoreline (pm >= 0.90) must receive zero underwater caustics
    const drySample = evaluatePondCaustics(NORDIC_POND_CENTER_X, NORDIC_POND_WATER_Y + 0.05, NORDIC_POND_CENTER_Z, 1.0);
    assert.equal(drySample.intensity, 0);
    assert.deepEqual(drySample.rgb, [0, 0, 0]);

    const outsideShoreBelowWaterLevel = evaluatePondCaustics(
      NORDIC_POND_CENTER_X + NORDIC_POND_RX * 1.04,
      NORDIC_POND_WATER_Y - 0.08,
      NORDIC_POND_CENTER_Z,
      1.0
    );
    assert.equal(
      outsideShoreBelowWaterLevel.intensity,
      0,
      'Shoreline/landward stones outside pm >= 0.90 must receive zero water caustics even below waterline Y'
    );

    // 2. Submerged pond bed (depth ~22 cm) must show crisp filament-vs-cell dynamic contrast & RGB prism dispersion
    const bedY = NORDIC_POND_WATER_Y - 0.22;
    let minInt = Infinity;
    let maxInt = -Infinity;
    let maxChromaticSplit = 0;

    for (let ix = 0; ix < 12; ix++) {
      for (let iz = 0; iz < 12; iz++) {
        const sx = NORDIC_POND_CENTER_X - 0.5 + ix * 0.09;
        const sz = NORDIC_POND_CENTER_Z - 0.5 + iz * 0.09;
        const c = evaluatePondCaustics(sx, bedY, sz, 1.4, [0.84, 0.54], 1.0);
        assert.ok(c.rgb.every((ch) => Number.isFinite(ch) && ch >= 0));
        minInt = Math.min(minInt, c.intensity);
        maxInt = Math.max(maxInt, c.intensity);
        maxChromaticSplit = Math.max(maxChromaticSplit, Math.abs(c.rgb[0] - c.rgb[2]));
      }
    }

    assert.ok(maxInt > 0.35, `Expected bright sunlit caustic filament peaks > 0.35, got ${maxInt}`);
    assert.ok(maxInt > minInt * 4.5, `Caustic network must have sharp filament-to-cell contrast (${maxInt} vs ${minInt})`);
    assert.ok(maxChromaticSplit > 0.02, 'Caustic filaments must exhibit subtle RGB water-prism chromatic dispersion');

    // 3. Wind-gust coupling: stronger wind gust amplifies caustic focal intensity
    const calmC = evaluatePondCaustics(NORDIC_POND_CENTER_X + 0.14, bedY, NORDIC_POND_CENTER_Z - 0.08, 1.25, [0.84, 0.54], 0.35);
    const gustC = evaluatePondCaustics(NORDIC_POND_CENTER_X + 0.14, bedY, NORDIC_POND_CENTER_Z - 0.08, 1.25, [0.84, 0.54], 1.65);
    assert.ok(gustC.intensity > calmC.intensity, 'Wind gusts must intensify underwater refractive caustics');

    // 4. Shader composition: applyPondUnderwaterCaustics chains cleanly with applyWorldProceduralNoise on MeshStandardMaterial
    const cobbleMat = applyPondUnderwaterCaustics(
      applyWorldProceduralNoise(new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.6 }), {
        scale: 2.0,
        albedoAmp: 0.12,
        seed: 409.3,
      })
    );
    assert.equal(cobbleMat.customProgramCacheKey(), 'tek17-world-proc-noise-v1|tek17-pond-caustics-v1');

    const shader = {
      uniforms: THREE.UniformsUtils.clone(THREE.ShaderLib.standard.uniforms),
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      fragmentShader: THREE.ShaderLib.standard.fragmentShader,
    };
    cobbleMat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);

    assert.ok(shader.vertexShader.includes('varying vec3 vTek17CausticWorldPos;'));
    assert.ok(shader.vertexShader.includes('varying vec3 vTek17WorldPos;'));
    assert.ok(shader.fragmentShader.includes('float tek17Caust_voronoiRidge( vec2 x )'));
    assert.ok(shader.fragmentShader.includes('refract( -sunNorm, vec3( 0.0, 1.0, 0.0 ), 0.75 )'));
    assert.ok(shader.fragmentShader.includes('void RE_Direct_Tek17PondCaustics('));
    assert.equal(shader.uniforms.uTek17WindTime, SHARED_WIND_UNIFORMS.uTek17WindTime);
    assert.equal(shader.uniforms.uTek17PondWaterY.value, NORDIC_POND_WATER_Y);

    cobbleMat.dispose();
  });

  it('cuts an unobstructed high-resolution pond opening in NordicMeadowGeometry so grass triangles never cover the water', () => {
    const meadowGeom = createNordicMeadowGeometry();
    const pos = meadowGeom.getAttribute('position');
    const idx = meadowGeom.getIndex();
    assert.ok(pos && idx, 'Meadow geometry must have indexed positions');

    for (let i = 0; i < idx.count; i += 3) {
      const ia = idx.getX(i);
      const ib = idx.getX(i + 1);
      const ic = idx.getX(i + 2);

      const ax = pos.getX(ia);
      const az = pos.getZ(ia);
      const bx = pos.getX(ib);
      const bz = pos.getZ(ib);
      const cx = pos.getX(ic);
      const cz = pos.getZ(ic);

      const pmA = getNordicPondMetric(ax, az);
      const pmB = getNordicPondMetric(bx, bz);
      const pmC = getNordicPondMetric(cx, cz);
      const pmCentroid = getNordicPondMetric((ax + bx + cx) / 3, (az + bz + cz) / 3);
      const minPm = Math.min(pmA, pmB, pmC, pmCentroid);

      assert.ok(
        minPm >= 1.05,
        `Meadow triangle (${i / 3}) encroached over open pond water with minPm=${minPm.toFixed(3)}`
      );
    }
    meadowGeom.dispose();
  });

  it('winds 100% of non-degenerate PondWaterSurface and PondBasin triangles strictly upward (+Y CCW) so FrontSide never backface-culls', () => {
    const geoms: [string, THREE.BufferGeometry][] = [
      ['PondWaterSurface', createPondWaterSurfaceGeometry()],
      ['PondBasin', createPondBasinGeometry()],
    ];

    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const pC = new THREE.Vector3();
    const ab = new THREE.Vector3();
    const ac = new THREE.Vector3();
    const cross = new THREE.Vector3();

    for (const [label, geom] of geoms) {
      const pos = geom.getAttribute('position');
      const norm = geom.getAttribute('normal');
      const idx = geom.getIndex();
      assert.ok(pos && norm && idx, `${label} must have position, normal, and index attributes`);

      let nonDegenerateTris = 0;
      let maxPm = 0;

      for (let i = 0; i < idx.count; i += 3) {
        pA.fromBufferAttribute(pos, idx.getX(i));
        pB.fromBufferAttribute(pos, idx.getX(i + 1));
        pC.fromBufferAttribute(pos, idx.getX(i + 2));

        maxPm = Math.max(
          maxPm,
          getNordicPondMetric(pA.x, pA.z),
          getNordicPondMetric(pB.x, pB.z),
          getNordicPondMetric(pC.x, pC.z)
        );

        ab.subVectors(pB, pA);
        ac.subVectors(pC, pA);
        cross.crossVectors(ab, ac);
        const area2 = cross.length();
        assert.ok(area2 > 1e-8, `${label} triangle ${i / 3} is degenerate (zero area)`);
        nonDegenerateTris++;
        assert.ok(
          cross.y > 0,
          `${label} triangle ${i / 3} faces downward (cross.y=${cross.y.toExponential(3)}) and would be FrontSide backface-culled!`
        );
      }

      assert.ok(nonDegenerateTris > 7000, `${label} expected > 7000 upward triangles, got ${nonDegenerateTris}`);

      for (let v = 0; v < norm.count; v++) {
        const ny = norm.getY(v);
        assert.ok(ny > 0.35, `${label} vertex ${v} normal Y=${ny} must point upward (+Y)`);
      }

      if (label === 'PondBasin') {
        assert.ok(
          maxPm >= 1.33,
          `PondBasin outer rim maxPm=${maxPm.toFixed(3)} must overlap seamlessly beneath the minPm >= 1.055 meadow cutout`
        );
      }

      geom.dispose();
    }
  });

  it('computes exact planar reflection virtual camera mirroring, projective UV mapping & oblique underwater clipping', () => {
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 260);
    cam.position.set(...NORDIC_POND_CAMERA_PRESET.pos);
    cam.lookAt(...NORDIC_POND_CAMERA_PRESET.target);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();

    const clipBias = 0.0018;
    const { virtualCamera, textureMatrix, isAboveWater } = computePlanarReflectionMatrices(
      cam,
      NORDIC_POND_WATER_Y,
      clipBias
    );

    assert.equal(isAboveWater, true);
    assert.ok(Math.abs(virtualCamera.position.x - cam.position.x) < 1e-6);
    assert.ok(Math.abs(virtualCamera.position.z - cam.position.z) < 1e-6);
    assert.ok(
      Math.abs(virtualCamera.position.y - (2 * NORDIC_POND_WATER_Y - cam.position.y)) < 1e-5,
      'Virtual reflection camera Y must be mirrored across NORDIC_POND_WATER_Y'
    );
    assert.ok(
      Math.abs(virtualCamera.matrixWorld.determinant() - 1.0) < 1e-5,
      'Mirrored virtualCamera must preserve proper right-handed winding (det = +1) for CCW front-face culling'
    );

    // Ray from virtualCamera through a point on the water plane hits an above-water point H:
    // Both H in virtualCamera NDC->UV and W via textureMatrix must land on the exact same reflection UV!
    const waterPoint = new THREE.Vector3(NORDIC_POND_CENTER_X + 0.35, NORDIC_POND_WATER_Y, NORDIC_POND_CENTER_Z - 0.25);
    const rayDir = waterPoint.clone().sub(virtualCamera.position).normalize();
    const abovePoint = waterPoint.clone().addScaledVector(rayDir, 6.0);
    assert.ok(abovePoint.y > NORDIC_POND_WATER_Y + 1.0, 'Reflected ray must point upward above water');

    const aboveClip = new THREE.Vector4(abovePoint.x, abovePoint.y, abovePoint.z, 1.0)
      .applyMatrix4(virtualCamera.matrixWorldInverse)
      .applyMatrix4(virtualCamera.projectionMatrix);
    const uAbove = (aboveClip.x / aboveClip.w) * 0.5 + 0.5;
    const vAbove = (aboveClip.y / aboveClip.w) * 0.5 + 0.5;

    const waterProj = new THREE.Vector4(waterPoint.x, waterPoint.y, waterPoint.z, 1.0).applyMatrix4(textureMatrix);
    const uWater = waterProj.x / waterProj.w;
    const vWater = waterProj.y / waterProj.w;

    assert.ok(Math.abs(uAbove - uWater) < 1e-5, `Projective u mismatch: ${uAbove} vs ${uWater}`);
    assert.ok(Math.abs(vAbove - vWater) < 1e-5, `Projective v mismatch: ${vAbove} vs ${vWater}`);

    // Lengyel Oblique Near-Plane Clipping verification:
    // 1. Water surface point lies right at near clip plane z_ndc ≈ -(1 - clipBias)
    const waterClip = new THREE.Vector4(waterPoint.x, waterPoint.y, waterPoint.z, 1.0)
      .applyMatrix4(virtualCamera.matrixWorldInverse)
      .applyMatrix4(virtualCamera.projectionMatrix);
    const zNdcWater = waterClip.z / waterClip.w;
    assert.ok(
      Math.abs(zNdcWater - -(1 - clipBias)) < 1e-4,
      `Water surface must lie on oblique near plane -(1 - clipBias), got z_ndc=${zNdcWater}`
    );

    // 2. Above-water point lies strictly inside visible frustum (-1 < z_ndc < 1)
    const zNdcAbove = aboveClip.z / aboveClip.w;
    assert.ok(zNdcAbove > -1.0 && zNdcAbove < 1.0, `Above-water geometry must remain visible, got z_ndc=${zNdcAbove}`);

    // 3. Submerged underwater stone point (22 cm below water) falls strictly outside near plane (z_ndc < -1) -> clipped!
    const submergedClip = new THREE.Vector4(
      NORDIC_POND_CENTER_X,
      NORDIC_POND_WATER_Y - 0.22,
      NORDIC_POND_CENTER_Z,
      1.0
    )
      .applyMatrix4(virtualCamera.matrixWorldInverse)
      .applyMatrix4(virtualCamera.projectionMatrix);
    const zNdcSubmerged = submergedClip.z / submergedClip.w;
    assert.ok(
      zNdcSubmerged < -1.0,
      `Submerged geometry below water must be hardware-clipped (z_ndc < -1), got ${zNdcSubmerged}`
    );

    // 4. Camera below water skips planar reflection
    cam.position.set(NORDIC_POND_CENTER_X, NORDIC_POND_WATER_Y - 0.2, NORDIC_POND_CENTER_Z + 2);
    cam.updateMatrixWorld();
    const submergedCamRes = computePlanarReflectionMatrices(cam, NORDIC_POND_WATER_Y);
    assert.equal(submergedCamRes.isAboveWater, false);

    // 5. Shader & material uniform bindings
    const mat = createPondWaterMaterial(true);
    assert.ok('uReflectionMap' in mat.uniforms);
    assert.ok(mat.uniforms.uReflectionMatrix.value instanceof THREE.Matrix4);
    assert.equal(mat.uniforms.uHasPlanarReflection.value, 0.0);
    assert.ok(POND_WATER_FRAGMENT_SHADER.includes('uniform sampler2D uReflectionMap;'));
    assert.ok(POND_WATER_FRAGMENT_SHADER.includes('uReflectionMatrix * vec4('));
    mat.dispose();
  });
});
