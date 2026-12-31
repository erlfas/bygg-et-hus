import React, { Suspense, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  applyWorldProceduralNoise,
  clamp01,
  createProceduralColorTexture,
  createProceduralNormalTexture,
  createProceduralRoughnessTexture,
  createSculptedNoiseSphereGeometry,
  getNordicPondMetric,
  getNordicTerrainDeltaY,
  NORDIC_POND_CENTER_X,
  NORDIC_POND_CENTER_Z,
  periodicFbm2D,
  periodicPerlin2D,
  periodicRidgedFbm2D,
  periodicWarpedFbm2D,
  periodicWorley2D,
  smoothstep,
} from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import { NordicMeadowInstancedGrass } from './InstancedGrass3D';
import { NordicGardenPond3D } from './NordicGardenPond3D';
import { GpuInsects3D } from './GpuInsects3D';
import {
  PREVAILING_WIND_YAW_RAD,
  VERTEX_WIND_PRESETS,
  applyVertexWind,
  getVertexWindDepthMaterial,
} from './vertexWind';

/**
 * Builds the 168×168 m subdivided Nordic meadow ground geometry with 3D fBm rolling moraine relief
 * outside the flat construction lot & driveway grading envelope, plus an adaptive high-resolution
 * cutout around the West garden pond (`pm < 1.06`) so coarse meadow triangles never bridge over the water!
 */
export function createNordicMeadowGeometry(): THREE.BufferGeometry {
  const size = 168;
  const segs = 96;
  const half = size / 2;
  const step = size / segs;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const vertexMap = new Map<string, number>();

  const evalMeadowY = (wx: number, wz: number): number => {
    const pm = getNordicPondMetric(wx, wz);
    const base = getNordicTerrainDeltaY(wx, wz);
    if (pm < 1.26) {
      // Tuck the inner cut edge cleanly underneath POND_GEOMS.basin's grassy bank (pm <= 1.28)
      return base - 0.045 * (1 - smoothstep(1.04, 1.26, pm));
    }
    return base;
  };

  const getOrAddVertex = (wx: number, wz: number): number => {
    const key = `${Math.round(wx * 1000)},${Math.round(wz * 1000)}`;
    const existing = vertexMap.get(key);
    if (existing !== undefined) return existing;
    const idx = positions.length / 3;
    positions.push(wx, evalMeadowY(wx, wz), wz);
    uvs.push((wx + half) / size, 1 - (wz + half) / size);
    vertexMap.set(key, idx);
    return idx;
  };

  const emitQuad = (x0: number, z0: number, x1: number, z1: number, checkPondCutout: boolean) => {
    if (checkPondCutout) {
      const pm00 = getNordicPondMetric(x0, z0);
      const pm10 = getNordicPondMetric(x1, z0);
      const pm01 = getNordicPondMetric(x0, z1);
      const pm11 = getNordicPondMetric(x1, z1);

      // Triangle 1: (x0,z0) -> (x0,z1) -> (x1,z0)
      const c1x = (x0 + x0 + x1) / 3;
      const c1z = (z0 + z1 + z0) / 3;
      const minPm1 = Math.min(pm00, pm01, pm10, getNordicPondMetric(c1x, c1z));
      if (minPm1 >= 1.055) {
        const a = getOrAddVertex(x0, z0);
        const b = getOrAddVertex(x1, z0);
        const c = getOrAddVertex(x0, z1);
        indices.push(a, c, b);
      }

      // Triangle 2: (x1,z0) -> (x0,z1) -> (x1,z1)
      const c2x = (x1 + x0 + x1) / 3;
      const c2z = (z0 + z1 + z1) / 3;
      const minPm2 = Math.min(pm10, pm01, pm11, getNordicPondMetric(c2x, c2z));
      if (minPm2 >= 1.055) {
        const b = getOrAddVertex(x1, z0);
        const c = getOrAddVertex(x0, z1);
        const d = getOrAddVertex(x1, z1);
        indices.push(b, c, d);
      }
      return;
    }

    const a = getOrAddVertex(x0, z0);
    const b = getOrAddVertex(x1, z0);
    const c = getOrAddVertex(x0, z1);
    const d = getOrAddVertex(x1, z1);
    indices.push(a, c, b, b, c, d);
  };

  for (let iz = 0; iz < segs; iz++) {
    const z0 = -half + iz * step;
    const z1 = z0 + step;
    const cellCenterZ = (z0 + z1) * 0.5;
    for (let ix = 0; ix < segs; ix++) {
      const x0 = -half + ix * step;
      const x1 = x0 + step;
      const cellCenterX = (x0 + x1) * 0.5;

      // Subdivide 8×8 (~21.8 cm resolution) around the garden pond so the cutout hugs the bank smoothly
      const nearPond =
        Math.abs(cellCenterX - NORDIC_POND_CENTER_X) < 6.4 &&
        Math.abs(cellCenterZ - NORDIC_POND_CENTER_Z) < 7.2;

      if (nearPond) {
        const sub = 8;
        const subStep = step / sub;
        for (let sz = 0; sz < sub; sz++) {
          const sz0 = z0 + sz * subStep;
          const sz1 = sz0 + subStep;
          for (let sx = 0; sx < sub; sx++) {
            const sx0 = x0 + sx * subStep;
            const sx1 = sx0 + subStep;
            emitQuad(sx0, sz0, sx1, sz1, true);
          }
        }
      } else {
        emitQuad(x0, z0, x1, z1, false);
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

// Shared module-level GPU geometries & materials for Nordic site environment
const ENV_GEOMS = {
  meadow: createNordicMeadowGeometry(),
  spruceTrunk: new THREE.CylinderGeometry(0.1, 0.16, 2.0, 8),
  spruceCone1: new THREE.ConeGeometry(1.35, 2.0, 9),
  spruceCone2: new THREE.ConeGeometry(1.08, 1.8, 9),
  spruceCone3: new THREE.ConeGeometry(0.78, 1.5, 9),
  spruceCone4: new THREE.ConeGeometry(0.45, 1.1, 9),
  birchTrunk: new THREE.CylinderGeometry(0.065, 0.105, 3.3, 8),
  birchBand: new THREE.CylinderGeometry(0.088, 0.092, 0.09, 8),
  birchCrown1: createSculptedNoiseSphereGeometry(1.05, 2, { freq: 1.8, amp: 0.18, ridgeAmp: 0.06, seed: 6101 }),
  birchCrown2: createSculptedNoiseSphereGeometry(0.74, 2, { freq: 2.0, amp: 0.18, ridgeAmp: 0.06, seed: 6151 }),
  boulders: [
    createSculptedNoiseSphereGeometry(1, 3, {
      freq: 1.55,
      amp: 0.24,
      ridgeAmp: 0.14,
      anisotropy: [1.1, 1.45, 1.1],
      seed: 7103,
      flattenBottom: 0.48,
    }),
    createSculptedNoiseSphereGeometry(1, 3, {
      freq: 1.75,
      amp: 0.22,
      ridgeAmp: 0.16,
      anisotropy: [1.25, 1.35, 0.95],
      seed: 7219,
      flattenBottom: 0.48,
    }),
    createSculptedNoiseSphereGeometry(1, 3, {
      freq: 1.45,
      amp: 0.25,
      ridgeAmp: 0.15,
      anisotropy: [0.95, 1.5, 1.2],
      seed: 7331,
      flattenBottom: 0.48,
    }),
  ],
  hill: createSculptedNoiseSphereGeometry(1, 3, {
    freq: 1.35,
    amp: 0.22,
    ridgeAmp: 0.14,
    anisotropy: [1.0, 1.6, 1.0],
    seed: 8419,
    flattenBottom: 0.25,
  }),
  stakePost: new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8),
  stakeBand: new THREE.CylinderGeometry(0.027, 0.027, 0.14, 8),
  stakeRibbon: (() => {
    const g = new THREE.PlaneGeometry(0.42, 0.036, 14, 2);
    g.translate(0.21, 0, 0);
    return g;
  })(),
  curbBlock: new THREE.BoxGeometry(0.14, 0.14, 0.92),
  shrub: createSculptedNoiseSphereGeometry(0.55, 2, {
    freq: 2.1,
    amp: 0.22,
    ridgeAmp: 0.08,
    seed: 6421,
    flattenBottom: 0.45,
  }),
};

const SITE_TEX = {
  grass: createProceduralColorTexture(256, 24, 24, (u, v) => {
    const meadowPatch = periodicWarpedFbm2D(u, v, 4, 4, 4, 0.14, 3907);
    const clover = periodicFbm2D(u, v, 12, 12, 3, 3931);
    const blades = periodicFbm2D(u, v, 32, 40, 3, 3967);
    const g = 104 + meadowPatch * 22 + clover * 10 + blades * 14;
    const warm = periodicPerlin2D(u, v, 5, 5, 3989) * 8;
    return [g * 0.72 + warm, g, g * 0.56 - warm * 0.35];
  }),
  grassNormal: createProceduralNormalTexture(256, 24, 24, 2.8, (u, v) => {
    const turf = periodicWarpedFbm2D(u, v, 6, 6, 3, 0.1, 3907);
    const blades = periodicFbm2D(u, v, 32, 44, 3, 3967);
    return clamp01(0.5 + turf * 0.22 + blades * 0.28);
  }),
  grassRough: createProceduralRoughnessTexture(128, 24, 24, (u, v) => {
    const dew = periodicWarpedFbm2D(u, v, 4, 4, 3, 0.1, 4003);
    return clamp01(0.9 + dew * 0.08);
  }),
  gravel: createProceduralColorTexture(256, 10, 10, (u, v) => {
    const stone = periodicWorley2D(u, v, 22, 22, 5113, 0.9);
    const fine = periodicWorley2D(u, v, 44, 44, 5147, 0.88);
    const dust = periodicWarpedFbm2D(u, v, 5, 5, 3, 0.08, 5171);
    const crevice = 1 - smoothstep(0.0, 0.11, stone.edge);
    const lum =
      132 +
      (stone.cellId - 0.5) * 44 +
      (fine.cellId - 0.5) * 18 +
      dust * 12 -
      crevice * 30;
    return [lum - 2, lum + 1, lum + 5];
  }),
  gravelNormal: createProceduralNormalTexture(256, 10, 10, 3.8, (u, v) => {
    const stone = periodicWorley2D(u, v, 22, 22, 5113, 0.9);
    const fine = periodicWorley2D(u, v, 44, 44, 5147, 0.88);
    const facet = smoothstep(0.0, 0.14, stone.edge) * (1 - stone.f1 * 0.45);
    const fineFacet = smoothstep(0.0, 0.16, fine.edge) * 0.25;
    return clamp01(0.32 + facet * 0.48 + fineFacet);
  }),
  granite: createProceduralColorTexture(256, 3, 3, (u, v) => {
    const crystal = periodicWorley2D(u, v, 24, 24, 8123, 0.92);
    const micro = periodicWorley2D(u, v, 48, 48, 8161, 0.88);
    const vein = periodicRidgedFbm2D(u, v, 6, 6, 4, 8191);
    // Norwegian granite mineral composition: bright quartz, cool feldspar & dark biotite mica
    const mineral =
      crystal.cellId > 0.74
        ? 176
        : crystal.cellId < 0.22
          ? 74
          : 122 + (crystal.cellId - 0.22) * 58;
    const lum = mineral + (micro.cellId - 0.5) * 26 + (vein - 0.5) * 24;
    return [lum - 1, lum + 1, lum + 5];
  }),
  graniteNormal: createProceduralNormalTexture(256, 3, 3, 3.5, (u, v) => {
    const fracture = periodicRidgedFbm2D(u, v, 6, 6, 4, 8191);
    const grain = periodicFbm2D(u, v, 28, 28, 3, 8221);
    const crystal = periodicWorley2D(u, v, 24, 24, 8123, 0.92);
    return clamp01(0.35 + fracture * 0.36 + grain * 0.16 + crystal.edge * 0.14);
  }),
  bark: createProceduralColorTexture(256, 2, 3, (u, v) => {
    const furrow = periodicRidgedFbm2D(u, v, 14, 3, 4, 2399);
    const scale = periodicWarpedFbm2D(u, v, 8, 4, 3, 0.08, 2437);
    const r = 56 + furrow * 34 + scale * 12;
    return [r, r * 0.72, r * 0.5];
  }),
  barkNormal: createProceduralNormalTexture(256, 2, 3, 3.8, (u, v) => {
    const furrow = periodicRidgedFbm2D(u, v, 14, 3, 4, 2399);
    const flake = periodicFbm2D(u, v, 24, 12, 3, 2467);
    return clamp01(0.28 + furrow * 0.56 + flake * 0.14);
  }),
};

const ENV_MATS = {
  grass: applySubsurfaceScattering(
    applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        map: SITE_TEX.grass,
        normalMap: SITE_TEX.grassNormal,
        normalScale: new THREE.Vector2(0.88, 0.88),
        roughnessMap: SITE_TEX.grassRough,
        roughness: 0.96,
      }),
      { scale: 0.22, albedoAmp: 0.22, roughnessAmp: 0.1, microBumpAmp: 0.06, seed: 201.3 }
    ),
    SSS_PRESETS.turfGrass
  ),
  bark: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: SITE_TEX.bark,
      normalMap: SITE_TEX.barkNormal,
      normalScale: new THREE.Vector2(1.18, 1.18),
      roughness: 0.95,
    }),
    { scale: 2.0, albedoAmp: 0.12, roughnessAmp: 0.08, microBumpAmp: 0.05, anisotropy: [2.4, 0.55, 2.4], seed: 205.7 }
  ),
  pine1: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#254233', roughness: 0.9 }),
        { scale: 1.2, albedoAmp: 0.14, roughnessAmp: 0.08, microBumpAmp: 0.06, seed: 211.1 }
      ),
      SSS_PRESETS.coniferNeedles
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  pine2: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#2d4f3d', roughness: 0.88 }),
        { scale: 1.25, albedoAmp: 0.14, roughnessAmp: 0.08, microBumpAmp: 0.06, seed: 215.4 }
      ),
      SSS_PRESETS.coniferNeedles
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  pine3: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#345c47', roughness: 0.86 }),
        { scale: 1.3, albedoAmp: 0.14, roughnessAmp: 0.08, microBumpAmp: 0.06, seed: 219.8 }
      ),
      SSS_PRESETS.coniferNeedles
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  pine4: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#3d6b53', roughness: 0.85 }),
        { scale: 1.35, albedoAmp: 0.14, roughnessAmp: 0.08, microBumpAmp: 0.06, seed: 223.2 }
      ),
      SSS_PRESETS.coniferNeedles
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  birchBark: applySubsurfaceScattering(
    applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        color: '#e7e5e4',
        normalMap: SITE_TEX.barkNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.85,
      }),
      { scale: 2.2, albedoAmp: 0.09, roughnessAmp: 0.08, microBumpAmp: 0.04, anisotropy: [1.2, 2.8, 1.2], seed: 227.6 }
    ),
    { ...SSS_PRESETS.softwoodTimber, scatterColor: '#fef3c7', wrap: 0.28, translucency: 0.22 }
  ),
  birchBand: new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.9 }),
  birchLeaf1: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#5c8a47', roughness: 0.88 }),
        { scale: 1.4, albedoAmp: 0.15, roughnessAmp: 0.08, microBumpAmp: 0.055, seed: 231.9 }
      ),
      SSS_PRESETS.deciduousLeaves
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  birchLeaf2: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#689952', roughness: 0.88 }),
        { scale: 1.45, albedoAmp: 0.15, roughnessAmp: 0.08, microBumpAmp: 0.055, seed: 235.3 }
      ),
      SSS_PRESETS.deciduousLeaves
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  birchLeaf3: applyVertexWind(
    applySubsurfaceScattering(
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({ color: '#4f7a3c', roughness: 0.88 }),
        { scale: 1.5, albedoAmp: 0.15, roughnessAmp: 0.08, microBumpAmp: 0.055, seed: 239.7 }
      ),
      SSS_PRESETS.deciduousLeaves
    ),
    VERTEX_WIND_PRESETS.groundShrub
  ),
  granite: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: SITE_TEX.granite,
      normalMap: SITE_TEX.graniteNormal,
      normalScale: new THREE.Vector2(1.28, 1.28),
      roughness: 0.9,
      metalness: 0.06,
    }),
    { scale: 1.15, albedoAmp: 0.15, roughnessAmp: 0.12, microBumpAmp: 0.085, seed: 243.1 }
  ),
  curbGranite: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: SITE_TEX.granite,
      color: '#cbd5e1',
      normalMap: SITE_TEX.graniteNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.86,
      metalness: 0.08,
    }),
    { scale: 1.85, albedoAmp: 0.13, roughnessAmp: 0.1, microBumpAmp: 0.06, seed: 247.5 }
  ),
  gravelPad: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: SITE_TEX.gravel,
      normalMap: SITE_TEX.gravelNormal,
      normalScale: new THREE.Vector2(1.32, 1.32),
      roughness: 0.95,
    }),
    { scale: 0.55, albedoAmp: 0.14, roughnessAmp: 0.09, microBumpAmp: 0.075, seed: 251.8 }
  ),
  driveway: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: SITE_TEX.gravel,
      color: '#d6dce4',
      normalMap: SITE_TEX.gravelNormal,
      normalScale: new THREE.Vector2(1.12, 1.12),
      roughness: 0.94,
    }),
    { scale: 0.6, albedoAmp: 0.13, roughnessAmp: 0.09, microBumpAmp: 0.07, seed: 255.2 }
  ),
  stakeOrange: applySubsurfaceScattering(
    new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 }),
    { ...SSS_PRESETS.pexPipe, scatterColor: '#fb923c' }
  ),
  stakeRibbon: applyVertexWind(
    applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({
        color: '#ff471a',
        roughness: 0.38,
        side: THREE.DoubleSide,
      }),
      { ...SSS_PRESETS.polymerMembrane, scatterColor: '#fb923c', translucency: 0.72 }
    ),
    VERTEX_WIND_PRESETS.stakeRibbon
  ),
  stakeWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
  hill: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({ color: '#5f7d6e', roughness: 0.97 }),
    { scale: 0.11, albedoAmp: 0.2, roughnessAmp: 0.07, microBumpAmp: 0.045, seed: 259.6 }
  ),
};

const NordicSpruceFallback: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.0, 0]} geometry={ENV_GEOMS.spruceTrunk} material={ENV_MATS.bark} castShadow />
    <mesh position={[0, 2.2, 0]} geometry={ENV_GEOMS.spruceCone1} material={ENV_MATS.pine1} castShadow receiveShadow />
    <mesh position={[0, 3.3, 0]} geometry={ENV_GEOMS.spruceCone2} material={ENV_MATS.pine2} castShadow />
    <mesh position={[0, 4.3, 0]} geometry={ENV_GEOMS.spruceCone3} material={ENV_MATS.pine3} castShadow />
    <mesh position={[0, 5.15, 0]} geometry={ENV_GEOMS.spruceCone4} material={ENV_MATS.pine4} castShadow />
  </group>
);

const NordicBirchFallback: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    <mesh position={[0, 1.65, 0]} geometry={ENV_GEOMS.birchTrunk} material={ENV_MATS.birchBark} castShadow />
    {[0.6, 1.3, 2.1, 2.7].map((by, i) => (
      <mesh key={i} position={[0, by, 0]} geometry={ENV_GEOMS.birchBand} material={ENV_MATS.birchBand} />
    ))}
    <mesh position={[0, 3.55, 0]} geometry={ENV_GEOMS.birchCrown1} material={ENV_MATS.birchLeaf1} castShadow />
    <mesh position={[0.55, 3.15, 0.35]} geometry={ENV_GEOMS.birchCrown2} material={ENV_MATS.birchLeaf2} castShadow />
    <mesh position={[-0.5, 3.25, -0.3]} geometry={ENV_GEOMS.birchCrown2} material={ENV_MATS.birchLeaf3} castShadow />
  </group>
);

const glbBotanicalMaterialCache = new WeakMap<THREE.Material, THREE.Material>();

function upgradeGlbBotanicalMaterial(orig: THREE.Material): THREE.Material {
  const cached = glbBotanicalMaterialCache.get(orig);
  if (cached) return cached;

  if (!(orig instanceof THREE.MeshStandardMaterial)) {
    return orig;
  }

  const mat = orig.clone();
  const name = mat.name || '';
  if (name.includes('SpruceNeedle')) {
    applyWorldProceduralNoise(mat, { scale: 1.3, albedoAmp: 0.14, roughnessAmp: 0.08, microBumpAmp: 0.05, seed: 301.4 });
    applySubsurfaceScattering(mat, SSS_PRESETS.coniferNeedles);
    applyVertexWind(mat, VERTEX_WIND_PRESETS.spruceNeedles);
  } else if (name.includes('BirchLeaf')) {
    applyWorldProceduralNoise(mat, { scale: 1.5, albedoAmp: 0.16, roughnessAmp: 0.08, microBumpAmp: 0.05, seed: 309.7 });
    applySubsurfaceScattering(mat, SSS_PRESETS.deciduousLeaves);
    applyVertexWind(mat, VERTEX_WIND_PRESETS.birchLeaves);
  } else if (name.includes('BirchBarkWhite')) {
    mat.normalMap = SITE_TEX.barkNormal;
    mat.normalScale = new THREE.Vector2(0.45, 0.45);
    applyWorldProceduralNoise(mat, { scale: 2.2, albedoAmp: 0.09, roughnessAmp: 0.08, microBumpAmp: 0.04, seed: 317.2 });
    applySubsurfaceScattering(mat, {
      ...SSS_PRESETS.softwoodTimber,
      scatterColor: '#fef3c7',
      wrap: 0.28,
      translucency: 0.24,
    });
    applyVertexWind(mat, VERTEX_WIND_PRESETS.birchTrunk);
  } else if (name.includes('BirchBark')) {
    mat.normalMap = SITE_TEX.barkNormal;
    mat.normalScale = new THREE.Vector2(0.85, 0.85);
    applyWorldProceduralNoise(mat, { scale: 2.0, albedoAmp: 0.12, roughnessAmp: 0.08, microBumpAmp: 0.05, seed: 323.5 });
    applyVertexWind(mat, VERTEX_WIND_PRESETS.birchTrunk);
  } else if (name.includes('Bark')) {
    mat.normalMap = SITE_TEX.barkNormal;
    mat.normalScale = new THREE.Vector2(0.95, 0.95);
    applyWorldProceduralNoise(mat, { scale: 2.0, albedoAmp: 0.12, roughnessAmp: 0.08, microBumpAmp: 0.05, seed: 323.5 });
    applyVertexWind(mat, VERTEX_WIND_PRESETS.spruceTrunk);
  }

  glbBotanicalMaterialCache.set(orig, mat);
  return mat;
}

const BlenderTreeMesh: React.FC<{
  url: string;
  position: [number, number, number];
  scale?: number;
  rotY?: number;
}> = ({ url, position, scale = 1, rotY = 0 }) => {
  const { scene } = useGLTF(url);
  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (Array.isArray(child.material)) {
          child.material = child.material.map(upgradeGlbBotanicalMaterial);
        } else if (child.material) {
          child.material = upgradeGlbBotanicalMaterial(child.material);
        }
        const primary = Array.isArray(child.material) ? child.material[0] : child.material;
        const windDepth = primary ? getVertexWindDepthMaterial(primary) : null;
        if (windDepth) {
          child.customDepthMaterial = windDepth;
        }
      }
    });
    return c;
  }, [scene]);

  return (
    <group position={position} rotation={[0, rotY, 0]} scale={[scale, scale, scale]}>
      <primitive object={cloned} />
    </group>
  );
};

if (typeof window !== 'undefined') {
  useGLTF.preload('/models/nordic_spruce.glb');
  useGLTF.preload('/models/nordic_birch.glb');
}

const NordicSpruceTree: React.FC<{ position: [number, number, number]; scale?: number; rotY?: number }> = ({
  position,
  scale = 1,
  rotY = 0,
}) => (
  <Suspense fallback={<NordicSpruceFallback position={position} scale={scale} />}>
    <BlenderTreeMesh url="/models/nordic_spruce.glb" position={position} scale={scale} rotY={rotY} />
  </Suspense>
);

const NordicBirchTree: React.FC<{ position: [number, number, number]; scale?: number; rotY?: number }> = ({
  position,
  scale = 1,
  rotY = 0,
}) => (
  <Suspense fallback={<NordicBirchFallback position={position} scale={scale} />}>
    <BlenderTreeMesh url="/models/nordic_birch.glb" position={position} scale={scale} rotY={rotY} />
  </Suspense>
);

const GraniteBoulder: React.FC<{
  position: [number, number, number];
  scale: [number, number, number];
  rotY?: number;
  variant?: number;
}> = ({ position, scale, rotY = 0, variant = 0 }) => (
  <mesh
    position={position}
    scale={scale}
    rotation={[0.06, rotY, -0.04]}
    geometry={ENV_GEOMS.boulders[variant % ENV_GEOMS.boulders.length]}
    material={ENV_MATS.granite}
    castShadow
    receiveShadow
  />
);

function rootedPos(x: number, baseY: number, z: number): [number, number, number] {
  return [x, baseY + getNordicTerrainDeltaY(x, z), z];
}

export const NordicSiteEnvironment: React.FC<{ daylight: boolean }> = React.memo(({ daylight }) => {
  const trees = useMemo(
    () =>
      [
        { pos: rootedPos(-11.5, -0.84, -9.5), s: 1.15 },
        { pos: rootedPos(-8.2, -0.84, -11.2), s: 0.92 },
        { pos: rootedPos(-13.2, -0.84, -4.5), s: 1.05 },
        { pos: rootedPos(-13.45, -0.84, 2.85), s: 0.92 },
        { pos: rootedPos(-10.8, -0.84, 9.2), s: 1.1 },
        { pos: rootedPos(11.2, -0.84, -10.0), s: 1.2 },
        { pos: rootedPos(13.0, -0.84, -5.2), s: 0.95 },
        { pos: rootedPos(12.4, -0.84, 4.0), s: 1.02 },
        { pos: rootedPos(9.5, -0.84, -12.4), s: 0.85 },
        { pos: rootedPos(2.5, -0.84, -13.0), s: 1.08 },
        { pos: rootedPos(-3.2, -0.84, -12.6), s: 0.96 },
      ] as { pos: [number, number, number]; s: number }[],
    []
  );

  if (!daylight) return null;

  return (
    <group name="nordic-building-lot">
      {/* Lush 3D fBm-Undulating Nordic Meadow Ground + 60,000 GPU-Instanced Swaying 3D Grass Blades + Gerstner-Rippled Garden Pond */}
      <mesh position={[0, -0.92, 0]} geometry={ENV_GEOMS.meadow} material={ENV_MATS.grass} receiveShadow />
      <NordicGardenPond3D daylight={daylight} />
      <NordicMeadowInstancedGrass />
      <GpuInsects3D daylight={daylight} />

      {/* Compacted Crushed-Gravel Construction Pad & Driveway + Granite Edge Curbs (Kantstein) */}
      <mesh position={[0, -0.89, 1.2]} rotation={[-Math.PI / 2, 0, 0]} material={ENV_MATS.gravelPad} receiveShadow>
        <planeGeometry args={[15.5, 14.5]} />
      </mesh>
      <mesh position={[-1.2, -0.885, 12.5]} rotation={[-Math.PI / 2, 0, 0]} material={ENV_MATS.driveway} receiveShadow>
        <planeGeometry args={[4.2, 11.0]} />
      </mesh>
      {/* Segmented Granite Driveway Edge Curb Blocks (Granitt kantstein med stein-skjøter) */}
      {[-3.35, 0.95].map((cx, sideIdx) =>
        Array.from({ length: 10 }, (_, bi) => (
          <mesh
            key={`curb-${sideIdx}-${bi}`}
            position={[cx, -0.83, 8.6 + bi * 0.96]}
            geometry={ENV_GEOMS.curbBlock}
            material={ENV_MATS.curbGranite}
            castShadow
            receiveShadow
          />
        ))
      )}

      {/* Orange/White Construction Site Boundary Stakes (Tomtegrense) with Fluttering Surveyor Merkebånd Ribbons */}
      {[
        [-7.4, -5.8],
        [7.4, -5.8],
        [-7.4, 8.1],
        [7.4, 8.1],
      ].map(([sx, sz], idx) => (
        <group key={idx} position={[sx, -0.5, sz]}>
          <mesh geometry={ENV_GEOMS.stakePost} material={ENV_MATS.stakeOrange} castShadow />
          <mesh position={[0, 0.35, 0]} geometry={ENV_GEOMS.stakeBand} material={ENV_MATS.stakeWhite} />
          <mesh
            position={[0, 0.39, 0]}
            rotation={[0, PREVAILING_WIND_YAW_RAD + (idx - 1.5) * 0.06, 0]}
            geometry={ENV_GEOMS.stakeRibbon}
            material={ENV_MATS.stakeRibbon}
            customDepthMaterial={getVertexWindDepthMaterial(ENV_MATS.stakeRibbon) ?? undefined}
            castShadow
          />
        </group>
      ))}

      {/* Perimeter Blender-sculpted Nordic Spruce & Silver Birch Trees + 3D Noise-Sculpted Granite Outcrops */}
      {trees.map((tr, idx) => (
        <NordicSpruceTree key={idx} position={tr.pos} scale={tr.s} rotY={idx * 1.37} />
      ))}
      <NordicBirchTree position={rootedPos(-9.8, -0.86, 5.4)} scale={1.08} rotY={0.4} />
      <NordicBirchTree position={rootedPos(10.4, -0.86, 7.6)} scale={0.96} rotY={2.1} />
      <NordicBirchTree position={rootedPos(12.8, -0.86, -4.8)} scale={1.12} rotY={4.2} />
      <GraniteBoulder position={rootedPos(-9.6, -0.78, -2.4)} scale={[1.4, 0.68, 1.1]} rotY={0.4} variant={0} />
      <GraniteBoulder position={rootedPos(9.4, -0.8, 5.4)} scale={[1.15, 0.52, 0.92]} rotY={1.2} variant={1} />
      <GraniteBoulder position={rootedPos(7.8, -0.8, -8.2)} scale={[1.8, 0.75, 1.25]} rotY={2.1} variant={2} />

      {/* Low Nordic Juniper & Bilberry Groundcover Shrubs (Einer & lyngbusker) nestled around boulders & trees */}
      {[
        { pos: rootedPos(-8.4, -0.78, -1.8), s: [1.1, 0.52, 0.95] as [number, number, number], mat: ENV_MATS.pine2 },
        { pos: rootedPos(-10.4, -0.78, 4.85), s: [0.95, 0.48, 1.05] as [number, number, number], mat: ENV_MATS.birchLeaf3 },
        { pos: rootedPos(8.8, -0.78, 4.5), s: [1.2, 0.5, 0.9] as [number, number, number], mat: ENV_MATS.pine3 },
        { pos: rootedPos(9.8, -0.78, 6.6), s: [0.9, 0.45, 0.95] as [number, number, number], mat: ENV_MATS.birchLeaf1 },
        { pos: rootedPos(6.8, -0.78, -7.6), s: [1.15, 0.55, 1.0] as [number, number, number], mat: ENV_MATS.pine2 },
        { pos: rootedPos(-8.6, -0.78, 8.6), s: [1.05, 0.46, 0.9] as [number, number, number], mat: ENV_MATS.pine4 },
      ].map((sh, si) => (
        <mesh
          key={`shrub-${si}`}
          position={sh.pos}
          scale={sh.s}
          geometry={ENV_GEOMS.shrub}
          material={sh.mat}
          customDepthMaterial={getVertexWindDepthMaterial(sh.mat) ?? undefined}
          castShadow
          receiveShadow
        />
      ))}

      {/* Layered Rolling Norwegian Forested Hills & Distant Mountain Ridges (Åskam) melting into atmospheric sky mist */}
      <group name="distant-nordic-hills">
        {[
          { pos: [-28, -1.2, -36], scale: [18, 5.8, 10] },
          { pos: [2, -1.2, -40], scale: [24, 7.6, 12] },
          { pos: [32, -1.2, -34], scale: [20, 6.2, 11] },
          { pos: [-40, -1.2, -4], scale: [12, 5.2, 22] },
          { pos: [40, -1.2, -6], scale: [12, 5.6, 22] },
          { pos: [-44, -1.3, -52], scale: [28, 9.5, 16] },
          { pos: [16, -1.3, -58], scale: [34, 11.0, 17] },
          { pos: [48, -1.3, -46], scale: [26, 8.8, 15] },
          { pos: [-54, -1.3, 24], scale: [16, 6.8, 28] },
          { pos: [54, -1.3, 26], scale: [16, 7.2, 28] },
          { pos: [0, -1.4, 58], scale: [36, 7.8, 15] },
        ].map((h, i) => (
          <mesh
            key={`hill-${i}`}
            position={h.pos as [number, number, number]}
            scale={h.scale as [number, number, number]}
            rotation={[0, i * 0.85, 0]}
            geometry={ENV_GEOMS.hill}
            material={ENV_MATS.hill}
          />
        ))}
      </group>
    </group>
  );
});
