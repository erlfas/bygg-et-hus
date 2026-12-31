import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { fbm3D, getNordicPondMetric, getNordicTerrainDeltaY, smoothstep } from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import { SHARED_WIND_UNIFORMS } from './vertexWind';

/**
 * Deterministic fast PRNG (Mulberry32) so grass clump layouts are 100% reproducible across sessions & tests.
 */
function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a lightweight 3D multi-segment curved & tapered botanical grass blade (`height = 1.0`,
 * base width `1.0` in `[-0.5, +0.5]`, `2 * segments + 1` vertices, `2 * segments - 1` triangles).
 * Features parabolic forward arch (`z = 0.24 * t^2`) and V-shaped central midrib camber normals
 * so blades catch crisp directional sun glints from all 360-degree camera angles!
 */
export function createCurvedGrassBladeGeometry(segments = 4): THREE.BufferGeometry {
  const segs = Math.max(2, Math.round(segments));
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const archAt = (t: number) => 0.24 * t * t;

  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const halfWidth = 0.5 * (1.0 - Math.pow(t, 1.45) * 0.88);
    const z = archAt(t);
    // Tangent along arch: (0, 1, 0.48 * t) -> perpendicular forward normal: (0, -0.48 * t, 1)
    const dzdt = 0.48 * t;

    for (const side of [-1, 1]) {
      const x = side * halfWidth;
      // Add subtle central midrib V-fold depth along edges
      const zFold = z - Math.abs(side) * halfWidth * 0.14;
      positions.push(x, t, zFold);

      // Tilted midrib normal gives realistic 3D cylindrical/V-crease shading across each narrow blade
      const nx = side * 0.42;
      const ny = -dzdt * 0.65 + 0.22;
      const nz = 0.88;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      normals.push(nx * invLen, ny * invLen, nz * invLen);

      uvs.push(side < 0 ? 0 : 1, t);
    }
  }

  // Sharp single-vertex botanical blade tip at t = 1.0
  const tipZ = archAt(1.0);
  positions.push(0, 1.0, tipZ);
  const tipNy = -0.48 * 0.5 + 0.28;
  const tipNz = 0.92;
  const tipInv = 1.0 / Math.hypot(tipNy, tipNz);
  normals.push(0, tipNy * tipInv, tipNz * tipInv);
  uvs.push(0.5, 1.0);

  for (let i = 0; i < segs - 1; i++) {
    const bl = i * 2;
    const br = i * 2 + 1;
    const tl = (i + 1) * 2;
    const tr = (i + 1) * 2 + 1;
    indices.push(bl, br, tl);
    indices.push(br, tr, tl);
  }

  const lastLeft = (segs - 1) * 2;
  const lastRight = (segs - 1) * 2 + 1;
  const tipIdx = segs * 2;
  indices.push(lastLeft, lastRight, tipIdx);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeBoundingSphere();
  return geom;
}

const GRASS_PROGRAM_CACHE_KEY = 'tek17-instanced-grass-v1';

export interface GrassUniformMap {
  uGrassTime: THREE.IUniform<number>;
  uGrassWindStrength: THREE.IUniform<number>;
}

/**
 * Patches Three.js `ShaderLib.standard` with GPU-instanced world-space travelling wind gusts,
 * arc-length-preserving cantilever bending, root-to-tip chlorophyll & straw botanical color gradients,
 * root sheath ambient occlusion, waxy cuticle sheen, and backface-safe upward normal blending!
 */
export function patchStandardShaderForInstancedGrass(
  shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string },
  uniforms: GrassUniformMap
): void {
  Object.assign(shader.uniforms, uniforms);

  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
attribute vec4 aBladeParams;
varying vec4 vBladeParams;
varying float vGrassHeightFrac;
varying float vGrassSideCoord;
varying vec3 vGrassUpView;
uniform float uGrassTime;
uniform float uGrassWindStrength;`
    )
    .replace(
      '#include <beginnormal_vertex>',
      `#include <beginnormal_vertex>
vBladeParams = aBladeParams;
vGrassHeightFrac = clamp( position.y, 0.0, 1.0 );
vGrassSideCoord = uv.x;
vGrassUpView = normalize( normalMatrix * vec3( 0.0, 1.0, 0.0 ) );`
    )
    .replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif

vec3 grassRootObj = vec3( 0.0 );
#ifdef USE_INSTANCING
  grassRootObj = instanceMatrix[ 3 ].xyz;
#endif
vec3 grassRootWorld = ( modelMatrix * vec4( grassRootObj, 1.0 ) ).xyz;
float grassBend2 = vGrassHeightFrac * vGrassHeightFrac;
float gustMain = sin( dot( grassRootWorld.xz, vec2( 0.38, 0.24 ) ) - uGrassTime * 1.75 );
float gustDetail = sin( dot( grassRootWorld.xz, vec2( -0.62, 0.71 ) ) - uGrassTime * 2.45 + vBladeParams.z );
float flutter = sin( uGrassTime * 4.8 + vBladeParams.z * 2.3 ) * 0.15;
float windForce = ( 0.44 + 0.36 * gustMain + 0.22 * gustDetail + flutter ) * uGrassWindStrength * vBladeParams.y;
vec2 grassWindXZ = vec2( 0.84, 0.54 ) * ( windForce * grassBend2 );
vec3 grassWindOffset = vec3( grassWindXZ.x, -0.38 * dot( grassWindXZ, grassWindXZ ), grassWindXZ.y );

mvPosition.xyz += grassWindOffset;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`
    )
    .replace(
      '#include <worldpos_vertex>',
      `#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    worldPosition = batchingMatrix * worldPosition;
  #endif
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition.xyz += grassWindOffset;
  worldPosition = modelMatrix * worldPosition;
#endif`
    );

  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
varying vec4 vBladeParams;
varying float vGrassHeightFrac;
varying float vGrassSideCoord;
varying vec3 vGrassUpView;`
    )
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
float gh = clamp( vGrassHeightFrac, 0.0, 1.0 );
float hueShift = vBladeParams.x;
float lushness = vBladeParams.w;

// Linear RGB Nordic botanical palette (earthy root -> rich fescue mid -> warm chlorophyll tip)
vec3 rootGreen = vec3( 0.024, 0.058, 0.018 );
vec3 midEmerald = mix( vec3( 0.068, 0.175, 0.042 ), vec3( 0.045, 0.155, 0.052 ), lushness );
vec3 tipSunlit = mix( vec3( 0.205, 0.340, 0.072 ), vec3( 0.145, 0.295, 0.062 ), lushness );

// Occasional sun-cured golden-straw meadow blades (hueShift > 0.58) & cool clover shoots (hueShift < -0.45)
float dryGold = smoothstep( 0.55, 0.98, hueShift );
midEmerald = mix( midEmerald, vec3( 0.195, 0.185, 0.055 ), dryGold * 0.65 );
tipSunlit = mix( tipSunlit, vec3( 0.365, 0.315, 0.105 ), dryGold * 0.78 );
midEmerald *= 1.0 + hueShift * 0.14;

vec3 bladeAlbedo = mix( rootGreen, midEmerald, smoothstep( 0.0, 0.46, gh ) );
bladeAlbedo = mix( bladeAlbedo, tipSunlit, smoothstep( 0.38, 1.0, gh ) );

// Subtle central vascular midrib highlight + dense root-crown self-occlusion AO
float midrib = 1.0 - abs( vGrassSideCoord * 2.0 - 1.0 );
bladeAlbedo *= 0.94 + 0.11 * smoothstep( 0.55, 1.0, midrib );
float rootAo = mix( 0.40, 1.0, pow( gh, 0.62 ) );
diffuseColor.rgb *= bladeAlbedo * rootAo;`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
// Matte earthy root sheath -> silky waxy cuticle sheen toward upper sunlit blade
roughnessFactor = clamp( mix( 0.92, 0.46, smoothstep( 0.12, 0.92, vGrassHeightFrac ) ), 0.08, 1.0 );`
    )
    .replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
// Blend post-faceDirection blade normal toward terrain UP so backfaces NEVER point underground
// and roots blend seamlessly into the underlying meadow surface lighting!
normal = normalize( mix( vGrassUpView, normal, 0.32 + 0.48 * vGrassHeightFrac ) );`
    );
}

/**
 * Creates a PBR `MeshStandardMaterial` configured for GPU-instanced 3D grass blades with
 * wind sway, root-to-tip botanical shading, and real-time chlorophyll Subsurface Scattering!
 */
export function createInstancedGrassMaterial(windStrength = 0.085): {
  material: THREE.MeshStandardMaterial;
  uniforms: GrassUniformMap;
} {
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });

  const uniforms: GrassUniformMap = {
    uGrassTime: SHARED_WIND_UNIFORMS.uTek17WindTime,
    uGrassWindStrength: { value: windStrength },
  };

  mat.customProgramCacheKey = () => GRASS_PROGRAM_CACHE_KEY;
  mat.onBeforeCompile = (shader) => {
    patchStandardShaderForInstancedGrass(shader, uniforms);
  };

  // Chain real-time backlit chlorophyll Subsurface Scattering on top of the grass wind shader!
  applySubsurfaceScattering(mat, {
    ...SSS_PRESETS.turfGrass,
    scatterColor: '#a3e635',
    wrap: 0.48,
    strength: 0.56,
    translucency: 0.78,
    thinPass: 0.38,
  });

  return { material: mat, uniforms };
}

export interface InstancedGrassBufferData {
  count: number;
  /** Flat 16-float column-major instance matrices (length = count * 16). */
  matrices: Float32Array;
  /** Per-instance vec4(hueShift, bendAmp, windPhase, lushness) (length = count * 4). */
  bladeParams: Float32Array;
  /** Sampled root world positions [x, y, z] for fast automated geometric exclusion-zone verification. */
  positions: Float32Array;
}

const MEADOW_BOULDERS: ReadonlyArray<{ x: number; z: number; rx: number; rz: number }> = [
  { x: -9.6, z: -2.4, rx: 1.48, rz: 1.18 },
  { x: 9.4, z: 5.4, rx: 1.24, rz: 1.0 },
  { x: 7.8, z: -8.2, rx: 1.88, rz: 1.34 },
];

const MEADOW_TREES: ReadonlyArray<readonly [number, number]> = [
  [-11.5, -9.5],
  [-8.2, -11.2],
  [-13.2, -4.5],
  [-13.45, 2.85],
  [-10.8, 9.2],
  [11.2, -10.0],
  [13.0, -5.2],
  [12.4, 4.0],
  [9.5, -12.4],
  [2.5, -13.0],
  [-3.2, -12.6],
  [-9.8, 5.4],
  [10.4, 7.6],
  [12.8, -4.8],
];

/**
 * Returns true if world coordinate `(wx, wz)` falls inside any non-grass hardscape or solid obstacle
 * on the Nordic building lot (compacted gravel pad, driveway + granite curbs, granite boulders, or tree trunks).
 */
export function isExcludedFromNordicMeadowGrass(wx: number, wz: number): boolean {
  // 1. Compacted Crushed-Gravel Construction Pad [0, -0.89, 1.2], size 15.5 x 14.5 -> [-7.75..7.75] x [-6.05..8.45]
  if (Math.abs(wx) < 7.82 && wz > -6.12 && wz < 8.52) return true;

  // 2. Gravel Driveway [-1.2, -0.885, 12.5], size 4.2 x 11.0 + Granite Curbs at x = -3.35 & 0.95 (z in 7.0..18.15)
  if (wx > -3.52 && wx < 1.12 && wz > 6.95 && wz < 18.15) return true;

  // 3. Granite Bedrock Boulders
  for (const b of MEADOW_BOULDERS) {
    const nx = (wx - b.x) / b.rx;
    const nz = (wz - b.z) / b.rz;
    if (nx * nx + nz * nz < 1.0) return true;
  }

  // 4. Solid Tree Trunk Cores
  for (const [tx, tz] of MEADOW_TREES) {
    if ((wx - tx) * (wx - tx) + (wz - tz) * (wz - tz) < 0.26 * 0.26) return true;
  }

  // 5. Exterior Garden/Forest Pond open water & wet stone beach (metric < 1.035)
  if (getNordicPondMetric(wx, wz) < 1.035) return true;

  return false;
}

/**
 * Generates GPU-instanced 3D meadow grass tussocks surrounding the building lot (`~60,000` curved blades
 * rendered in a single WebGL draw call!), concentrated densely in the visible foreground/midground
 * (`7.8 m .. 35 m`) and rooted flush onto the 3D fBm-sculpted Nordic meadow terrain.
 */
export function generateNordicMeadowGrassData(maxBlades = 60000): InstancedGrassBufferData {
  const rand = createMulberry32(20261231);
  const matrices = new Float32Array(maxBlades * 16);
  const bladeParams = new Float32Array(maxBlades * 4);
  const positions = new Float32Array(maxBlades * 3);

  const dummy = new THREE.Object3D();
  let count = 0;

  // Annular tussock distribution: highest density right outside the gravel pad & driveway (r = 7.2..35 m)
  const bladesPerClump = 4;
  const maxAttempts = Math.ceil((maxBlades / bladesPerClump) * 2.4);

  for (let a = 0; a < maxAttempts && count + bladesPerClump <= maxBlades; a++) {
    // Power-law radial bias concentrates ~72% of tussocks in the crisp foreground/midground (7.4..21 m)
    const uR = Math.pow(rand(), 1.38);
    const radius = 6.2 + uR * 29.5;
    const theta = rand() * Math.PI * 2;
    const cx = Math.cos(theta) * radius;
    const cz = 1.2 + Math.sin(theta) * radius;

    if (isExcludedFromNordicMeadowGrass(cx, cz)) continue;

    // Distance outside gravel pad & driveway edges for natural border feathering
    const padEdgeDist = Math.max(Math.abs(cx) - 7.82, Math.max(-6.12 - cz, cz - 8.52));
    const driveEdgeDist =
      cz > 6.95 && cz < 18.15 ? Math.max(-3.52 - cx, cx - 1.12) : 99;
    const borderDist = Math.max(0, Math.min(padEdgeDist > 0 ? padEdgeDist : 99, driveEdgeDist > 0 ? driveEdgeDist : 99));
    const borderScale = 0.48 + 0.52 * smoothstep(0.0, 0.75, borderDist);

    // Smooth far-field LOD taper so distant 3D blades merge seamlessly into the meadow terrain at 27..36 m
    const farFade = 1.0 - smoothstep(26.5, 35.8, radius);
    if (farFade < 0.12) continue;

    // Sample macro botanical fertility / moisture field via 3D fBm + lush shoreline moisture boost around the pond!
    const pondBankBoost = (1 - smoothstep(1.04, 1.38, getNordicPondMetric(cx, cz))) * 0.36;
    const fertility = clamp01Local(0.52 + fbm3D(cx * 0.14, 0.2, cz * 0.14, 3, 911) * 0.65 + pondBankBoost);

    for (let b = 0; b < bladesPerClump && count < maxBlades; b++) {
      const clumpAng = (b / bladesPerClump) * Math.PI * 2 + rand() * 0.85;
      const clumpRad = 0.03 + rand() * 0.14;
      const wx = cx + Math.cos(clumpAng) * clumpRad;
      const wz = cz + Math.sin(clumpAng) * clumpRad;

      if (isExcludedFromNordicMeadowGrass(wx, wz)) continue;

      // Embed blade root 1.5 cm into meadow soil (-0.92 + terrainDeltaY - 0.015) so tilted bases never float
      const wy = -0.92 + getNordicTerrainDeltaY(wx, wz) - 0.015;

      const heightM =
        (0.115 + fertility * 0.115 + rand() * 0.065) * borderScale * (0.45 + 0.55 * farFade);
      const widthM = 0.023 + rand() * 0.014 + (1 - farFade) * 0.008;

      // Fan blades outward slightly from tussock center + random 360° yaw
      const yaw = clumpAng + (rand() - 0.5) * 1.1;
      const leanPitch = 0.12 + rand() * 0.26;
      const leanRoll = (rand() - 0.5) * 0.18;

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(leanPitch, yaw, leanRoll, 'YXZ');
      dummy.scale.set(widthM, heightM, heightM);
      dummy.updateMatrix();
      dummy.matrix.toArray(matrices, count * 16);

      const pIdx = count * 4;
      bladeParams[pIdx] = (rand() - 0.5) * 2.0; // hueShift in [-1, 1]
      bladeParams[pIdx + 1] = 0.65 + rand() * 0.75; // bendAmp
      bladeParams[pIdx + 2] = rand() * Math.PI * 2; // windPhase
      bladeParams[pIdx + 3] = fertility; // lushness

      const posIdx = count * 3;
      positions[posIdx] = wx;
      positions[posIdx + 1] = wy;
      positions[posIdx + 2] = wz;
      count++;
    }
  }

  return {
    count,
    matrices: matrices.subarray(0, count * 16),
    bladeParams: bladeParams.subarray(0, count * 4),
    positions: positions.subarray(0, count * 3),
  };
}

/**
 * Returns the exact top-surface Y coordinate on Step 16's 1:28 sloped finished garden lawn slabs
 * (`backfillGrass` on North, West, and East sides of the house), or `null` if `(wx, wz)` is outside
 * the lawn or inside an excluded structure (gravel capillary strip, East terrace & steps, or West firewood rack).
 */
export function getStep16GardenLawnSurfaceY(wx: number, wz: number): number | null {
  const cosSlope = Math.cos(0.035);
  const sinSlope = Math.sin(0.035);

  // 1. North Garden Lawn Slab: position=[0, -0.66, -5.05], rotX=-0.035, size=[12.6, 0.54, 2.3]
  // Strictly north of the 0.48 m gravel drip border (which spans z in [-4.40..-3.92])
  if (wx >= -6.2 && wx <= 6.2 && wz >= -6.12 && wz <= -4.44) {
    return -0.66 + 0.27 * cosSlope + (wz + 5.05) * sinSlope;
  }

  // 2. West Garden Lawn Slab: position=[-6.15, -0.66, 0], rotZ=+0.035, size=[2.5, 0.54, 8.2]
  // Strictly west of gravel strip (x < -5.40) and outside Birch Firewood Rack [-5.72..-5.05] x [-0.36..1.46]
  if (wx >= -7.32 && wx <= -5.4 && wz >= -4.02 && wz <= 4.02) {
    if (wx > -5.74 && wz > -0.38 && wz < 1.48) return null;
    return -0.66 + 0.27 * cosSlope + (wx + 6.15) * sinSlope;
  }

  // 3. East Garden Lawn Slab: position=[6.15, -0.66, 0], rotZ=-0.035, size=[2.5, 0.54, 8.2]
  // Strictly east of gravel strip (x > 5.40) and outside East Timber Terrace & Veranda Steps (z in [-2.64..3.34])
  if (wx >= 5.4 && wx <= 7.32 && wz >= -4.02 && wz <= 4.02) {
    if (wz > -2.64 && wz < 3.34) return null;
    return -0.66 + 0.27 * cosSlope - (wx - 6.15) * sinSlope;
  }

  return null;
}

/**
 * Generates GPU-instanced manicured garden lawn blades (`~15,000` blades in 1 draw call!)
 * on Step 16's finished sloped backfill lawn right outside the North, East, and West house walls.
 */
export function generateStep16GardenGrassData(maxBlades = 15000): InstancedGrassBufferData {
  const rand = createMulberry32(16162026);
  const matrices = new Float32Array(maxBlades * 16);
  const bladeParams = new Float32Array(maxBlades * 4);
  const positions = new Float32Array(maxBlades * 3);

  const strips: ReadonlyArray<{ minX: number; maxX: number; minZ: number; maxZ: number; weight: number }> = [
    { minX: -6.18, maxX: 6.18, minZ: -6.1, maxZ: -4.45, weight: 0.54 }, // North lawn (~20.4 m^2)
    { minX: -7.3, maxX: -5.42, minZ: -4.0, maxZ: 4.0, weight: 0.34 },   // West lawn (~13.8 m^2)
    { minX: 5.42, maxX: 7.3, minZ: -4.0, maxZ: -2.66, weight: 0.07 },   // East-North lawn (~2.5 m^2)
    { minX: 5.42, maxX: 7.3, minZ: 3.36, maxZ: 4.0, weight: 0.05 },     // East-South lawn (~1.2 m^2)
  ];

  const dummy = new THREE.Object3D();
  let count = 0;

  for (const strip of strips) {
    const targetForStrip = Math.floor(maxBlades * strip.weight);
    let stripAdded = 0;
    const attempts = targetForStrip * 3;

    for (let a = 0; a < attempts && stripAdded < targetForStrip && count < maxBlades; a++) {
      const wx = strip.minX + rand() * (strip.maxX - strip.minX);
      const wz = strip.minZ + rand() * (strip.maxZ - strip.minZ);
      const surfY = getStep16GardenLawnSurfaceY(wx, wz);
      if (surfY === null) continue;

      const wy = surfY - 0.01;
      const lush = clamp01Local(0.65 + fbm3D(wx * 0.35, 0.5, wz * 0.35, 3, 1607) * 0.35);
      // Neat newly rolled Norwegian ferdigplen height (6.5 cm .. 11.5 cm)
      const heightM = 0.065 + lush * 0.03 + rand() * 0.025;
      const widthM = 0.019 + rand() * 0.01;

      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0.08 + rand() * 0.18, rand() * Math.PI * 2, (rand() - 0.5) * 0.14, 'YXZ');
      dummy.scale.set(widthM, heightM, heightM);
      dummy.updateMatrix();
      dummy.matrix.toArray(matrices, count * 16);

      const pIdx = count * 4;
      bladeParams[pIdx] = (rand() - 0.5) * 1.1 - 0.15; // lush fresh green bias (minimal dry straw on new sod!)
      bladeParams[pIdx + 1] = 0.55 + rand() * 0.55;
      bladeParams[pIdx + 2] = rand() * Math.PI * 2;
      bladeParams[pIdx + 3] = lush;

      const posIdx = count * 3;
      positions[posIdx] = wx;
      positions[posIdx + 1] = wy;
      positions[posIdx + 2] = wz;

      count++;
      stripAdded++;
    }
  }

  return {
    count,
    matrices: matrices.subarray(0, count * 16),
    bladeParams: bladeParams.subarray(0, count * 4),
    positions: positions.subarray(0, count * 3),
  };
}

function clamp01Local(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

const SHARED_BLADE_TEMPLATE_GEOM = createCurvedGrassBladeGeometry(4);

const InstancedGrassField: React.FC<{
  data: InstancedGrassBufferData;
  windStrength: number;
  name: string;
}> = React.memo(({ data, windStrength, name }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  const geometry = useMemo(() => {
    const g = SHARED_BLADE_TEMPLATE_GEOM.clone();
    g.setAttribute('aBladeParams', new THREE.InstancedBufferAttribute(data.bladeParams, 4));
    return g;
  }, [data]);

  const { material } = useMemo(() => createInstancedGrassMaterial(windStrength), [windStrength]);

  useLayoutEffect(() => {
    const inst = meshRef.current;
    if (!inst) return;
    inst.instanceMatrix.array.set(data.matrices);
    inst.instanceMatrix.needsUpdate = true;
    inst.userData.noCastShadow = true;
    inst.computeBoundingSphere();
    if (inst.boundingSphere) {
      inst.boundingSphere.radius += 0.6;
    }
  }, [data]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  if (data.count === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      name={name}
      args={[geometry, material, data.count]}
      receiveShadow
      castShadow={false}
    />
  );
});

let cachedMeadowData: InstancedGrassBufferData | null = null;
function getSharedMeadowGrassData(): InstancedGrassBufferData {
  if (!cachedMeadowData) {
    cachedMeadowData = generateNordicMeadowGrassData(60000);
  }
  return cachedMeadowData;
}

let cachedGardenData: InstancedGrassBufferData | null = null;
function getSharedStep16GardenGrassData(): InstancedGrassBufferData {
  if (!cachedGardenData) {
    cachedGardenData = generateStep16GardenGrassData(15000);
  }
  return cachedGardenData;
}

/**
 * 60,000 GPU-instanced 3D curved Nordic meadow grass blades rendered in 1 draw call outside the building lot.
 */
export const NordicMeadowInstancedGrass: React.FC = React.memo(() => {
  const data = useMemo(() => getSharedMeadowGrassData(), []);
  return <InstancedGrassField data={data} windStrength={0.088} name="nordic-meadow-instanced-grass" />;
});

/**
 * 15,000 GPU-instanced 3D manicured ferdigplen garden blades rendered in 1 draw call around the Step 16 house.
 */
export const Step16GardenInstancedGrass: React.FC = React.memo(() => {
  const data = useMemo(() => getSharedStep16GardenGrassData(), []);
  return <InstancedGrassField data={data} windStrength={0.052} name="step16-garden-instanced-grass" />;
});
