import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  NORDIC_HORIZON_FOG_HEX,
  NORDIC_SUN_POSITION,
  NORDIC_TWILIGHT_FOG_HEX,
} from './NordicAtmosphericSky';
import {
  NORDIC_POND_CENTER_X,
  NORDIC_POND_CENTER_Z,
  NORDIC_POND_RX,
  NORDIC_POND_RZ,
  NORDIC_POND_WATER_Y,
  applyWorldProceduralNoise,
  clamp01,
  createProceduralColorTexture,
  createProceduralNormalTexture,
  createSculptedNoiseSphereGeometry,
  getNordicPondMetric,
  getNordicTerrainDeltaY,
  hash2i,
  periodicFbm2D,
  periodicWarpedFbm2D,
  periodicWorley2D,
  smoothstep,
} from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import {
  SHARED_WIND_UNIFORMS,
  applyVertexWind,
  getVertexWindDepthMaterial,
} from './vertexWind';

export interface GerstnerWaveComponentSpec {
  /** Angle offset (radians) relative to the prevailing scene wind vector `uTek17WindDir`. */
  angleOffsetRad: number;
  /** Small pond wavelet wavelength (meters), e.g. 0.10 .. 0.62 m. */
  wavelengthM: number;
  /** Base vertical wavelet amplitude (meters), e.g. 0.0012 .. 0.0072 m. */
  amplitudeM: number;
  /** Trochoidal crest-steepness factor Q_i in [0, 1] (sum(Q_i * k_i * A_i) < 0.75 guarantees loop-free crests). */
  steepness: number;
}

/**
 * Postcard eye-level camera preset on the South-West grassy bank looking across the open garden pond
 * toward the house construction site so live planar reflections, Gerstner ripples, reeds & cobbles are front-and-center.
 */
export const NORDIC_POND_CAMERA_PRESET: {
  readonly pos: [number, number, number];
  readonly target: [number, number, number];
} = {
  pos: [-13.75, 1.62, 5.55],
  target: [-7.95, -0.38, 0.9],
};

export interface PlanarReflectionMatricesResult {
  virtualCamera: THREE.PerspectiveCamera;
  textureMatrix: THREE.Matrix4;
  clipPlaneCameraSpace: THREE.Vector4;
  isAboveWater: boolean;
}

const _reflWorldPos = new THREE.Vector3();
const _camWorldPos = new THREE.Vector3();
const _rotMat = new THREE.Matrix4();
const _lookAtPos = new THREE.Vector3();
const _viewVec = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _waterNormal = new THREE.Vector3(0, 1, 0);
const _reflectorPlane = new THREE.Plane();
const _clipPlane = new THREE.Plane();
const _qVec = new THREE.Vector4();

/**
 * Mirrors `mainCamera` across the horizontal pond water plane `y = waterY`, builds the world-space
 * projective reflection `textureMatrix`, and applies Eric Lengyel's oblique view-frustum near clip plane
 * so submerged stones and the underwater pond bed (`y < waterY`) are hardware-clipped out of the reflection!
 */
export function computePlanarReflectionMatrices(
  mainCamera: THREE.PerspectiveCamera,
  waterY = NORDIC_POND_WATER_Y,
  clipBias = 0.0018,
  outVirtualCamera = new THREE.PerspectiveCamera(),
  outTextureMatrix = new THREE.Matrix4()
): PlanarReflectionMatricesResult {
  mainCamera.updateMatrixWorld();
  _reflWorldPos.set(NORDIC_POND_CENTER_X, waterY, NORDIC_POND_CENTER_Z);
  _camWorldPos.setFromMatrixPosition(mainCamera.matrixWorld);

  _viewVec.subVectors(_reflWorldPos, _camWorldPos);
  // When mainCamera is below or within 1 cm of the water surface, skip planar reflection
  if (_viewVec.dot(_waterNormal) > -0.01) {
    return {
      virtualCamera: outVirtualCamera,
      textureMatrix: outTextureMatrix.identity(),
      clipPlaneCameraSpace: new THREE.Vector4(0, 1, 0, -waterY),
      isAboveWater: false,
    };
  }

  _viewVec.reflect(_waterNormal).negate();
  _viewVec.add(_reflWorldPos);

  _rotMat.extractRotation(mainCamera.matrixWorld);
  _lookAtPos.set(0, 0, -1).applyMatrix4(_rotMat).add(_camWorldPos);

  _targetVec.subVectors(_reflWorldPos, _lookAtPos);
  _targetVec.reflect(_waterNormal).negate();
  _targetVec.add(_reflWorldPos);

  outVirtualCamera.position.copy(_viewVec);
  outVirtualCamera.up.set(0, 1, 0).applyMatrix4(_rotMat).reflect(_waterNormal);
  outVirtualCamera.lookAt(_targetVec);

  outVirtualCamera.near = mainCamera.near;
  outVirtualCamera.far = mainCamera.far;
  outVirtualCamera.fov = mainCamera.fov;
  outVirtualCamera.aspect = mainCamera.aspect;
  outVirtualCamera.updateMatrixWorld();
  outVirtualCamera.projectionMatrix.copy(mainCamera.projectionMatrix);

  // Projective world-space -> [0..1] reflection UV matrix (computed BEFORE oblique near-plane z-row modification)
  outTextureMatrix.set(
    0.5, 0.0, 0.0, 0.5,
    0.0, 0.5, 0.0, 0.5,
    0.0, 0.0, 0.5, 0.5,
    0.0, 0.0, 0.0, 1.0
  );
  outTextureMatrix.multiply(outVirtualCamera.projectionMatrix);
  outTextureMatrix.multiply(outVirtualCamera.matrixWorldInverse);

  // Lengyel Oblique View-Frustum Near-Plane Clipping along y = waterY (clips all underwater geometry y < waterY)
  _reflectorPlane.setFromNormalAndCoplanarPoint(_waterNormal, _reflWorldPos);
  _clipPlane.copy(_reflectorPlane).applyMatrix4(outVirtualCamera.matrixWorldInverse);

  const clipVec = new THREE.Vector4(
    _clipPlane.normal.x,
    _clipPlane.normal.y,
    _clipPlane.normal.z,
    _clipPlane.constant
  );

  const proj = outVirtualCamera.projectionMatrix;
  const elems = proj.elements;
  _qVec.x = (Math.sign(clipVec.x) + elems[8]) / elems[0];
  _qVec.y = (Math.sign(clipVec.y) + elems[9]) / elems[5];
  _qVec.z = -1.0;
  _qVec.w = (1.0 + elems[10]) / elems[14];

  const denom = clipVec.dot(_qVec);
  if (Math.abs(denom) > 1e-6) {
    clipVec.multiplyScalar(2.0 / denom);
    elems[2] = clipVec.x;
    elems[6] = clipVec.y;
    elems[10] = clipVec.z + 1.0 - clipBias;
    elems[14] = clipVec.w;
  }
  outVirtualCamera.projectionMatrixInverse.copy(proj).invert();

  return {
    virtualCamera: outVirtualCamera,
    textureMatrix: outTextureMatrix,
    clipPlaneCameraSpace: clipVec,
    isAboveWater: true,
  };
}

/**
 * 6 small gravity-capillary Gerstner wavelets fanned realistically around the prevailing wind direction
 * (`±38°` wind-wave directional spreading spectrum + subtle bank-reflected cross-wavelet).
 */
export const POND_GERSTNER_WAVES: ReadonlyArray<GerstnerWaveComponentSpec> = [
  { angleOffsetRad: 0.0, wavelengthM: 0.58, amplitudeM: 0.009, steepness: 0.36 },
  { angleOffsetRad: 0.24, wavelengthM: 0.42, amplitudeM: 0.007, steepness: 0.34 },
  { angleOffsetRad: -0.29, wavelengthM: 0.31, amplitudeM: 0.0052, steepness: 0.32 },
  { angleOffsetRad: 0.48, wavelengthM: 0.22, amplitudeM: 0.0037, steepness: 0.29 },
  { angleOffsetRad: -0.56, wavelengthM: 0.155, amplitudeM: 0.0026, steepness: 0.26 },
  { angleOffsetRad: 0.12, wavelengthM: 0.108, amplitudeM: 0.0018, steepness: 0.23 },
];

export interface GerstnerEvalResult {
  /** 3D trochoidal Gerstner displacement [dx, dy, dz] in meters. */
  displacement: [number, number, number];
  /** Analytical unit surface normal [nx, ny, nz] computed from partial derivatives B x T. */
  normal: [number, number, number];
  /** Effective wind-gust & shoreline modulation factor at (wx, wz, time). */
  effectiveGain: number;
}

/**
 * Evaluates the exact same wind-coupled 6-component small Gerstner wave field on the CPU
 * as in the GPU water shader — used for deterministic physics & shoreline unit verification!
 */
export function evaluatePondGerstnerWaves(
  wx: number,
  wz: number,
  timeSec: number,
  windDir: readonly [number, number] = [
    SHARED_WIND_UNIFORMS.uTek17WindDir.value.x,
    SHARED_WIND_UNIFORMS.uTek17WindDir.value.y,
  ],
  gustAmp = SHARED_WIND_UNIFORMS.uTek17WindGustAmp.value
): GerstnerEvalResult {
  const pm = getNordicPondMetric(wx, wz);
  const shoreDamp = 1 - smoothstep(0.68, 1.0, pm);

  const gustPhase = wx * 0.38 + wz * 0.24 - timeSec * 1.75;
  const gustMain = Math.sin(gustPhase);
  const gustCross = Math.sin(wx * -0.52 + wz * 0.61 - timeSec * 2.15 + 1.3);
  const gustEnvelope = Math.max(0.12, (0.58 + 0.34 * gustMain + 0.18 * gustCross) * gustAmp);

  const wLen = Math.hypot(windDir[0], windDir[1]) || 1;
  const wdx = windDir[0] / wLen;
  const wdz = windDir[1] / wLen;
  const fetchCoord =
    ((wx - NORDIC_POND_CENTER_X) * wdx + (wz - NORDIC_POND_CENTER_Z) * wdz) /
    Math.max(NORDIC_POND_RX, NORDIC_POND_RZ);
  const fetchFactor = 0.78 + 0.34 * smoothstep(-0.9, 0.9, fetchCoord);

  const effectiveGain = shoreDamp * gustEnvelope * fetchFactor;

  let dx = 0;
  let dy = 0;
  let dz = 0;

  let dDxDx = 0;
  let dDyDx = 0;
  let dDzDx = 0;
  let dDxDz = 0;
  let dDyDz = 0;
  let dDzDz = 0;

  for (const w of POND_GERSTNER_WAVES) {
    const ca = Math.cos(w.angleOffsetRad);
    const sa = Math.sin(w.angleOffsetRad);
    const dirX = wdx * ca - wdz * sa;
    const dirZ = wdx * sa + wdz * ca;

    const k = (Math.PI * 2) / w.wavelengthM;
    const omega = Math.sqrt(9.81 * k + 0.000074 * k * k * k);
    const amp = w.amplitudeM * effectiveGain;
    const q = w.steepness;

    const phase = k * (dirX * wx + dirZ * wz) - omega * timeSec;
    const c = Math.cos(phase);
    const s = Math.sin(phase);

    dx += q * amp * dirX * c;
    dy += amp * s;
    dz += q * amp * dirZ * c;

    const ka = k * amp;
    const qka = q * ka;
    dDxDx -= qka * dirX * dirX * s;
    dDyDx += ka * dirX * c;
    dDzDx -= qka * dirZ * dirX * s;

    dDxDz -= qka * dirX * dirZ * s;
    dDyDz += ka * dirZ * c;
    dDzDz -= qka * dirZ * dirZ * s;
  }

  const tx = 1 + dDxDx;
  const ty = dDyDx;
  const tz = dDzDx;

  const bx = dDxDz;
  const by = dDyDz;
  const bz = 1 + dDzDz;

  let nx = by * tz - bz * ty;
  let ny = bz * tx - bx * tz;
  let nz = bx * ty - by * tx;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen;
  ny /= nLen;
  nz /= nLen;

  return {
    displacement: [dx, dy, dz],
    normal: [nx, ny, nz],
    effectiveGain,
  };
}

/**
 * Continuous 2D Voronoi cellular caustic ridge evaluator (cusp filaments along cell borders + triple junctions).
 */
function evalVoronoiCausticRidgeCpu(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  let d1 = 1e9;
  let d2 = 1e9;

  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const h = hash2i(ix + dx, iz + dz, seed);
      const jx = 0.5 + (((h & 0xffff) / 65535) - 0.5) * 0.84;
      const jz = 0.5 + ((((h >>> 16) & 0xffff) / 65535) - 0.5) * 0.84;
      const px = ix + dx + jx - x;
      const pz = iz + dz + jz - z;
      const distSq = px * px + pz * pz;
      if (distSq < d1) {
        d2 = d1;
        d1 = distSq;
      } else if (distSq < d2) {
        d2 = distSq;
      }
    }
  }

  const f1 = Math.sqrt(d1);
  const f2 = Math.sqrt(d2);
  const edge = Math.max(0, f2 - f1);
  // Crisp bright cusp filament along cell edges + bright triple-junction focal nodes
  const borderFilament = Math.exp(-edge * 7.2);
  const tripleNode = Math.pow(clamp01(f1 * 1.28), 3.0) * 0.55;
  return borderFilament + tripleNode;
}

export interface PondCausticSample {
  /** Linear HDR RGB caustic light contribution [r, g, b] with prism chromatic dispersion. */
  rgb: [number, number, number];
  /** Scalar luminance intensity of the caustic pattern at (wx, wy, wz). */
  intensity: number;
}

/**
 * Evaluates physically inspired 3D Snell-refracted underwater pond caustics on the CPU (matching
 * the GLSL shader on `POND_MATS.basin` & `POND_MATS.wetCobble`):
 * - Projects sun ray via Snell's Law (IOR 1.0 -> 1.333) from 3D floor/rock point `(wx, wy, wz)` up to water surface
 * - Modulates focal intensity by Gerstner wave-crest convex lens curvature + wind gusts
 * - Combines dual wind-advected Voronoi cellular cusp networks with RGB prism chromatic dispersion!
 */
export function evaluatePondCaustics(
  wx: number,
  wy: number,
  wz: number,
  timeSec: number,
  windDir: readonly [number, number] = [
    SHARED_WIND_UNIFORMS.uTek17WindDir.value.x,
    SHARED_WIND_UNIFORMS.uTek17WindDir.value.y,
  ],
  gustAmp = SHARED_WIND_UNIFORMS.uTek17WindGustAmp.value
): PondCausticSample {
  const submergeDepth = NORDIC_POND_WATER_Y - wy;
  if (submergeDepth <= 0.002) {
    return { rgb: [0, 0, 0], intensity: 0 };
  }

  // Strictly confine underwater caustics inside the open pond basin (never bleed onto shoreline or dry land)
  const pmWorld = getNordicPondMetric(wx, wz);
  if (pmWorld >= 0.9) {
    return { rgb: [0, 0, 0], intensity: 0 };
  }

  // Snell's Law refraction of incoming sun ray (-sunDir) entering horizontal water (eta = 1.0 / 1.3333 = 0.75)
  const sLen = Math.hypot(NORDIC_SUN_POSITION[0], NORDIC_SUN_POSITION[1], NORDIC_SUN_POSITION[2]);
  const incX = -NORDIC_SUN_POSITION[0] / sLen;
  const incY = -NORDIC_SUN_POSITION[1] / sLen;
  const incZ = -NORDIC_SUN_POSITION[2] / sLen;
  const eta = 0.75;
  const dotNI = incY;
  const refrExactY = eta * incY - (eta * dotNI + Math.sqrt(Math.max(0, 1 - eta * eta * (1 - dotNI * dotNI))));
  const refrX = eta * incX;
  const refrZ = eta * incZ;

  // Entry coordinate on water plane y = NORDIC_POND_WATER_Y for the ray hitting (wx, wy, wz)
  const rayTanScale = submergeDepth / Math.max(-refrExactY, 0.2);
  const surfX = wx - refrX * rayTanScale;
  const surfZ = wz - refrZ * rayTanScale;

  const pmSurf = getNordicPondMetric(surfX, surfZ);
  const radialMask = 1 - smoothstep(0.72, 0.9, Math.max(pmWorld, pmSurf));
  if (radialMask <= 1e-4) {
    return { rgb: [0, 0, 0], intensity: 0 };
  }

  const wLen = Math.hypot(windDir[0], windDir[1]) || 1;
  const wdx = windDir[0] / wLen;
  const wdz = windDir[1] / wLen;

  const gustPhase = surfX * 0.38 + surfZ * 0.24 - timeSec * 1.75;
  const gustWave = Math.max(
    0.24,
    0.58 + 0.34 * Math.sin(gustPhase) + 0.18 * Math.sin(surfX * -0.52 + surfZ * 0.61 - timeSec * 2.15 + 1.3)
  );
  const gustEnv = gustWave * gustAmp;

  // Gerstner convex wave-crest lens focusing factor (wave crests converge parallel sun rays onto bed!)
  let crestConvergence = 0;
  for (let i = 0; i < 3; i++) {
    const w = POND_GERSTNER_WAVES[i];
    const ca = Math.cos(w.angleOffsetRad);
    const sa = Math.sin(w.angleOffsetRad);
    const dx = wdx * ca - wdz * sa;
    const dz = wdx * sa + wdz * ca;
    const k = (Math.PI * 2) / w.wavelengthM;
    const omega = Math.sqrt(9.81 * k + 0.000074 * k * k * k);
    const ph = k * (dx * surfX + dz * surfZ) - omega * timeSec;
    crestConvergence += Math.sin(ph) * (k * k * w.amplitudeM) * 0.55;
  }
  const baseLens = Math.max(0.18, Math.min(1.35, 0.68 + crestConvergence * (0.35 + submergeDepth * 1.8)));
  const lensGain = baseLens * (0.55 + 0.58 * gustEnv);

  // Optical depth envelope: rays converge smoothly across the 1.05 m deep sandy U-bowl bed, zero harsh shallow flashes at shoreline
  const focusEnvelope = smoothstep(0.035, 0.16, submergeDepth) * Math.exp(-submergeDepth * 0.48) * radialMask;

  const evalMono = (ox: number, oz: number) => {
    const sx = surfX + ox;
    const sz = surfZ + oz;
    // Layer A: primary wind-advected Voronoi filament grid (~24 cm cells)
    const uA = sx * 4.1 - wdx * timeSec * 0.68;
    const vA = sz * 4.1 - wdz * timeSec * 0.68;
    const rA = evalVoronoiCausticRidgeCpu(uA, vA, 8101);

    // Layer B: rotated cross-rippled Voronoi filament grid (~16 cm cells)
    const rx = sx * 0.7986 - sz * 0.6018;
    const rz = sx * 0.6018 + sz * 0.7986;
    const uB = rx * 5.8 - wdx * timeSec * 0.52 + 3.7;
    const vB = rz * 5.8 + wdz * timeSec * 0.44 - 2.1;
    const rB = evalVoronoiCausticRidgeCpu(uB, vB, 8293);

    const combined = (rA * 0.56 + rB * 0.54) * (0.72 + 0.55 * lensGain);
    return Math.pow(Math.max(0, combined), 2.35) * 2.45;
  };

  // Water prism chromatic dispersion: blue refracts slightly further along sun azimuth than red
  const dispScale = 0.014 + submergeDepth * 0.042;
  const dispX = refrX * dispScale;
  const dispZ = refrZ * dispScale;

  const cR = evalMono(-dispX, -dispZ) * focusEnvelope * 1.08;
  const cG = evalMono(0, 0) * focusEnvelope * 1.04;
  const cB = evalMono(dispX, dispZ) * focusEnvelope * 0.96;
  const intensity = 0.299 * cR + 0.587 * cG + 0.114 * cB;

  return {
    rgb: [cR, cG, cB],
    intensity,
  };
}

const SUN_NORM = new THREE.Vector3(...NORDIC_SUN_POSITION).normalize();
const POND_CAUSTICS_CACHE_KEY = 'tek17-pond-caustics-v1';

const GLSL_POND_CAUSTICS_COMMON = /* glsl */ `
varying vec3 vTek17CausticWorldPos;
uniform float uTek17WindTime;
uniform vec2 uTek17WindDir;
uniform float uTek17WindGustAmp;
uniform float uTek17PondWaterY;

vec2 tek17Caust_hash22( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.xx + p3.yz ) * p3.zy );
}

// Crisp cellular Voronoi cusp-ridge filament + triple-junction focal node evaluator
float tek17Caust_voronoiRidge( vec2 x ) {
  vec2 n = floor( x );
  vec2 f = fract( x );
  float d1 = 8.0;
  float d2 = 8.0;
  for ( int j = -1; j <= 1; j ++ ) {
    for ( int i = -1; i <= 1; i ++ ) {
      vec2 g = vec2( float( i ), float( j ) );
      vec2 o = 0.5 + ( tek17Caust_hash22( n + g ) - 0.5 ) * 0.84;
      vec2 r = g + o - f;
      float d = dot( r, r );
      if ( d < d1 ) {
        d2 = d1;
        d1 = d;
      } else if ( d < d2 ) {
        d2 = d;
      }
    }
  }
  float f1 = sqrt( d1 );
  float f2 = sqrt( d2 );
  float edge = max( 0.0, f2 - f1 );
  return exp( -edge * 7.2 ) + pow( clamp( f1 * 1.28, 0.0, 1.0 ), 3.0 ) * 0.55;
}

float tek17Caust_evalMono( vec2 surfXZ, vec2 wDir, float t, float lensGain ) {
  vec2 uA = surfXZ * 4.1 - wDir * ( t * 0.68 );
  float rA = tek17Caust_voronoiRidge( uA );

  const mat2 rot37 = mat2( 0.7986, 0.6018, -0.6018, 0.7986 );
  vec2 uB = ( rot37 * surfXZ ) * 5.8 + vec2( -wDir.x * 0.52, wDir.y * 0.44 ) * t + vec2( 3.7, -2.1 );
  float rB = tek17Caust_voronoiRidge( uB );

  float comb = ( rA * 0.56 + rB * 0.54 ) * ( 0.72 + 0.55 * lensGain );
  return pow( max( comb, 0.0 ), 2.35 ) * 2.45;
}

vec3 tek17Caust_evalDispersedRgb( vec3 worldPos ) {
  float subDepth = uTek17PondWaterY - worldPos.y;
  if ( subDepth <= 0.035 ) return vec3( 0.0 );

  // Evaluate scalloped pond radial metric so caustics NEVER bleed near or outside the shoreline
  vec2 dWorld = vec2(
    ( worldPos.x - ( ${NORDIC_POND_CENTER_X.toFixed(3)} ) ) / ${NORDIC_POND_RX.toFixed(3)},
    ( worldPos.z - ( ${NORDIC_POND_CENTER_Z.toFixed(3)} ) ) / ${NORDIC_POND_RZ.toFixed(3)}
  );
  float rWorld = length( dWorld );
  float thWorld = atan( dWorld.y, max( abs( dWorld.x ), 1e-5 ) * ( dWorld.x < 0.0 ? -1.0 : 1.0 ) );
  if ( rWorld > 1e-5 ) thWorld = atan( dWorld.y, dWorld.x );
  float cWorld = 1.0 + 0.085 * sin( 3.0 * thWorld + 0.65 ) + 0.055 * cos( 2.0 * thWorld - 1.05 ) + 0.032 * sin( 5.0 * thWorld + 2.1 );
  float pmWorld = rWorld / cWorld;
  if ( pmWorld >= 0.90 ) return vec3( 0.0 );

  // Exact Snell refraction (air -> water, eta = 0.75) projecting 3D bed point up to water plane!
  const vec3 sunNorm = vec3( ${SUN_NORM.x.toFixed(5)}, ${SUN_NORM.y.toFixed(5)}, ${SUN_NORM.z.toFixed(5)} );
  vec3 refrSun = refract( -sunNorm, vec3( 0.0, 1.0, 0.0 ), 0.75 );
  vec2 surfXZ = worldPos.xz - refrSun.xz * ( subDepth / max( -refrSun.y, 0.2 ) );

  vec2 dSurf = vec2(
    ( surfXZ.x - ( ${NORDIC_POND_CENTER_X.toFixed(3)} ) ) / ${NORDIC_POND_RX.toFixed(3)},
    ( surfXZ.y - ( ${NORDIC_POND_CENTER_Z.toFixed(3)} ) ) / ${NORDIC_POND_RZ.toFixed(3)}
  );
  float rSurf = length( dSurf );
  float thSurf = ( rSurf > 1e-5 ) ? atan( dSurf.y, dSurf.x ) : 0.0;
  float cSurf = 1.0 + 0.085 * sin( 3.0 * thSurf + 0.65 ) + 0.055 * cos( 2.0 * thSurf - 1.05 ) + 0.032 * sin( 5.0 * thSurf + 2.1 );
  float pmSurf = rSurf / cSurf;
  float radialMask = 1.0 - smoothstep( 0.72, 0.90, max( pmWorld, pmSurf ) );
  if ( radialMask <= 0.0001 ) return vec3( 0.0 );

  vec2 wDir = normalize( uTek17WindDir );
  float t = uTek17WindTime;
  float gustPhase = dot( surfXZ, vec2( 0.38, 0.24 ) ) - t * 1.75;
  float gustWave = max(
    0.24,
    0.58 + 0.34 * sin( gustPhase ) + 0.18 * sin( dot( surfXZ, vec2( -0.52, 0.61 ) ) - t * 2.15 + 1.3 )
  );
  float gustEnv = gustWave * uTek17WindGustAmp;

  // Gerstner wave-crest convex curvature focusing
  float k0 = 10.833;
  float k1 = 14.960;
  float k2 = 20.268;
  vec2 d1 = vec2( wDir.x * 0.971 - wDir.y * 0.238, wDir.x * 0.238 + wDir.y * 0.971 );
  vec2 d2 = vec2( wDir.x * 0.958 + wDir.y * 0.286, -wDir.x * 0.286 + wDir.y * 0.958 );
  float conv =
    sin( k0 * dot( wDir, surfXZ ) - 10.74 * t ) * 0.44 +
    sin( k1 * dot( d1, surfXZ ) - 13.09 * t ) * 0.64 +
    sin( k2 * dot( d2, surfXZ ) - 16.05 * t ) * 0.88;
  float baseLens = clamp( 0.68 + conv * ( 0.35 + subDepth * 1.8 ), 0.18, 1.35 );
  float lensGain = baseLens * ( 0.55 + 0.58 * gustEnv );

  float focusEnv = smoothstep( 0.035, 0.16, subDepth ) * exp( -subDepth * 0.48 ) * radialMask;

  // Water prism chromatic RGB dispersion along refracted solar ray
  vec2 disp = refrSun.xz * ( 0.014 + subDepth * 0.042 );
  float cR = tek17Caust_evalMono( surfXZ - disp, wDir, t, lensGain ) * focusEnv * 1.08;
  float cG = tek17Caust_evalMono( surfXZ,        wDir, t, lensGain ) * focusEnv * 1.04;
  float cB = tek17Caust_evalMono( surfXZ + disp, wDir, t, lensGain ) * focusEnv * 0.96;
  return vec3( cR, cG, cB );
}
`;

const GLSL_POND_CAUSTICS_RE_DIRECT = /* glsl */ `
void RE_Direct_Tek17PondCaustics(
  const in IncidentLight directLight,
  const in vec3 geometryPosition,
  const in vec3 geometryNormal,
  const in vec3 geometryViewDir,
  const in vec3 geometryClearcoatNormal,
  const in PhysicalMaterial material,
  inout ReflectedLight reflectedLight
) {
  RE_Direct_Physical(
    directLight,
    geometryPosition,
    geometryNormal,
    geometryViewDir,
    geometryClearcoatNormal,
    material,
    reflectedLight
  );

  float subDepth = uTek17PondWaterY - vTek17CausticWorldPos.y;
  if ( subDepth > 0.002 ) {
    // Project 3D caustics scaled by directLight.color (automatically masked by 4K tree/rock shadows!)
    float sunFacing = smoothstep( -0.25, 0.45, dot( geometryNormal, directLight.direction ) );
    vec3 caustRgb = tek17Caust_evalDispersedRgb( vTek17CausticWorldPos );
    reflectedLight.directDiffuse +=
      directLight.color *
      caustRgb *
      ( 0.28 + 0.72 * material.diffuseColor ) *
      sunFacing *
      0.48;
  }
}

#undef RE_Direct
#define RE_Direct RE_Direct_Tek17PondCaustics
`;

/**
 * Patches a `ShaderLib.standard` shader in-place with 3D shadow-masked refractive underwater pond caustics,
 * capillary shoreline stone wetting, and Beer-Lambert underwater depth tint!
 */
export function patchStandardShaderWithPondCaustics(
  shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }
): void {
  shader.uniforms.uTek17WindTime = SHARED_WIND_UNIFORMS.uTek17WindTime;
  shader.uniforms.uTek17WindDir = SHARED_WIND_UNIFORMS.uTek17WindDir;
  shader.uniforms.uTek17WindGustAmp = SHARED_WIND_UNIFORMS.uTek17WindGustAmp;
  shader.uniforms.uTek17PondWaterY = { value: NORDIC_POND_WATER_Y };

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vTek17CausticWorldPos;`)
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
vec4 tek17CaustWp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  tek17CaustWp = batchingMatrix * tek17CaustWp;
#endif
#ifdef USE_INSTANCING
  tek17CaustWp = instanceMatrix * tek17CaustWp;
#endif
vTek17CausticWorldPos = ( modelMatrix * tek17CaustWp ).xyz;`
    );

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${GLSL_POND_CAUSTICS_COMMON}`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
float tek17WetSub = uTek17PondWaterY - vTek17CausticWorldPos.y;
// Gentle capillary wet sheen + pure Nordic water red-selective Beer-Lambert blue tint down to 1.05 m bottom!
float tek17WetMask = smoothstep( -0.026, 0.015, tek17WetSub );
diffuseColor.rgb *= mix( 1.0, 0.86, tek17WetMask );
if ( tek17WetSub > 0.0 ) {
  diffuseColor.rgb *= exp( -tek17WetSub * vec3( 0.96, 0.38, 0.11 ) );
}`
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
float tek17WetSheen = smoothstep( -0.026, 0.012, uTek17PondWaterY - vTek17CausticWorldPos.y );
roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.24 ), tek17WetSheen * 0.75 );`
    )
    .replace(
      '#include <lights_physical_pars_fragment>',
      `#include <lights_physical_pars_fragment>\n${GLSL_POND_CAUSTICS_RE_DIRECT}`
    );
}

/**
 * Attaches real-time 3D shadow-masked refractive underwater pond caustics & capillary wetting
 * to submerged/shoreline `MeshStandardMaterial`s (`POND_MATS.basin` & `POND_MATS.wetCobble`).
 */
export function applyPondUnderwaterCaustics<T extends THREE.MeshStandardMaterial>(material: T): T {
  if (material.userData?.pondCaustics) return material;
  material.userData.pondCaustics = true;

  const defaultCacheKey = THREE.Material.prototype.customProgramCacheKey;
  const prevCacheKey =
    material.customProgramCacheKey && material.customProgramCacheKey !== defaultCacheKey
      ? material.customProgramCacheKey.bind(material)
      : null;

  const defaultOnBeforeCompile = THREE.Material.prototype.onBeforeCompile;
  const prevOnBeforeCompile =
    material.onBeforeCompile && material.onBeforeCompile !== defaultOnBeforeCompile
      ? material.onBeforeCompile.bind(material)
      : null;

  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? prevCacheKey() : '';
    return base ? `${base}|${POND_CAUSTICS_CACHE_KEY}` : POND_CAUSTICS_CACHE_KEY;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }
    patchStandardShaderWithPondCaustics(shader);
  };

  material.needsUpdate = true;
  return material;
}

export const POND_WATER_VERTEX_SHADER = /* glsl */ `
uniform float uTek17WindTime;
uniform vec2 uTek17WindDir;
uniform float uTek17WindGustAmp;

varying vec3 vPondWorldPos;
varying vec2 vPondBaseXZ;
varying float vPondMetric;
varying float vPondBedY;
varying float vFogDepth;

float pondSmoothstep( float e0, float e1, float x ) {
  float t = clamp( ( x - e0 ) / ( e1 - e0 ), 0.0, 1.0 );
  return t * t * ( 3.0 - 2.0 * t );
}

float evalPondMetricGlsl( vec2 xz ) {
  vec2 d = vec2(
    ( xz.x - ( ${NORDIC_POND_CENTER_X.toFixed(3)} ) ) / ${NORDIC_POND_RX.toFixed(3)},
    ( xz.y - ( ${NORDIC_POND_CENTER_Z.toFixed(3)} ) ) / ${NORDIC_POND_RZ.toFixed(3)}
  );
  float rRaw = length( d );
  if ( rRaw < 1e-5 ) return 0.0;
  float theta = atan( d.y, d.x );
  float contour =
    1.0 +
    0.085 * sin( 3.0 * theta + 0.65 ) +
    0.055 * cos( 2.0 * theta - 1.05 ) +
    0.032 * sin( 5.0 * theta + 2.1 );
  return rRaw / contour;
}

vec2 rot2d( vec2 v, float a ) {
  float c = cos( a );
  float s = sin( a );
  return vec2( v.x * c - v.y * s, v.x * s + v.y * c );
}

void main() {
  vec4 baseWorld = modelMatrix * vec4( position, 1.0 );
  vec2 xz = baseWorld.xz;
  vPondBaseXZ = xz;

  float pm = evalPondMetricGlsl( xz );
  vPondMetric = pm;

  float tIn = pondSmoothstep( 0.0, 1.0, clamp( pm, 0.0, 1.0 ) );
  float uBowl = pow( max( tIn, 0.0 ), 1.65 );
  vPondBedY = -0.92 + ( -1.016 * ( 1.0 - uBowl ) + 0.034 * uBowl );

  float shoreDamp = 1.0 - pondSmoothstep( 0.68, 1.0, pm );
  float gustPhase = dot( xz, vec2( 0.38, 0.24 ) ) - uTek17WindTime * 1.75;
  float gustMain = sin( gustPhase );
  float gustCross = sin( dot( xz, vec2( -0.52, 0.61 ) ) - uTek17WindTime * 2.15 + 1.3 );
  float gustEnv = max( 0.12, ( 0.58 + 0.34 * gustMain + 0.18 * gustCross ) * uTek17WindGustAmp );

  vec2 wDir = normalize( uTek17WindDir );
  float fetchCoord = dot( xz - vec2( ${NORDIC_POND_CENTER_X.toFixed(3)}, ${NORDIC_POND_CENTER_Z.toFixed(3)} ), wDir ) / ${NORDIC_POND_RZ.toFixed(3)};
  float fetchFactor = 0.78 + 0.34 * pondSmoothstep( -0.9, 0.9, fetchCoord );
  float gain = shoreDamp * gustEnv * fetchFactor;

  const float angles[ 6 ] = float[ 6 ]( 0.0, 0.24, -0.29, 0.48, -0.56, 0.12 );
  const float wavelengths[ 6 ] = float[ 6 ]( 0.58, 0.42, 0.31, 0.22, 0.155, 0.108 );
  const float amps[ 6 ] = float[ 6 ]( 0.0090, 0.0070, 0.0052, 0.0037, 0.0026, 0.0018 );
  const float steeps[ 6 ] = float[ 6 ]( 0.36, 0.34, 0.32, 0.29, 0.26, 0.23 );

  vec3 disp = vec3( 0.0 );
  for ( int i = 0; i < 6; i ++ ) {
    vec2 d = rot2d( wDir, angles[ i ] );
    float k = 6.2831853 / wavelengths[ i ];
    float omega = sqrt( 9.81 * k + 0.000074 * k * k * k );
    float a = amps[ i ] * gain;
    float ph = k * dot( d, xz ) - omega * uTek17WindTime;
    disp.x += steeps[ i ] * a * d.x * cos( ph );
    disp.y += a * sin( ph );
    disp.z += steeps[ i ] * a * d.y * cos( ph );
  }

  vec3 displacedWorld = baseWorld.xyz + disp;
  vPondWorldPos = displacedWorld;

  vec4 mvPos = viewMatrix * vec4( displacedWorld, 1.0 );
  vFogDepth = -mvPos.z;
  gl_Position = projectionMatrix * mvPos;
}
`;

export const POND_WATER_FRAGMENT_SHADER = /* glsl */ `
uniform float uTek17WindTime;
uniform vec2 uTek17WindDir;
uniform float uTek17WindGustAmp;
uniform vec3 uSunDir;
uniform float uDaylight;
uniform vec3 uFogColorLinear;
uniform float uFogNear;
uniform float uFogFar;
uniform sampler2D uReflectionMap;
uniform mat4 uReflectionMatrix;
uniform float uHasPlanarReflection;

varying vec3 vPondWorldPos;
varying vec2 vPondBaseXZ;
varying float vPondMetric;
varying float vPondBedY;
varying float vFogDepth;

vec2 pondHash22( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.xx + p3.yz ) * p3.zy );
}

float pondHash21( vec2 p ) {
  vec3 p3 = fract( vec3( p.xyx ) * vec3( 0.1031, 0.1030, 0.0973 ) );
  p3 += dot( p3, p3.yzx + 33.33 );
  return fract( ( p3.x + p3.y ) * p3.z );
}

float pondNoise2( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( pondHash21( i ), pondHash21( i + vec2( 1.0, 0.0 ) ), u.x ),
    mix( pondHash21( i + vec2( 0.0, 1.0 ) ), pondHash21( i + vec2( 1.0, 1.0 ) ), u.x ),
    u.y
  );
}

float pondVoronoiCaustic( vec2 x ) {
  vec2 n = floor( x );
  vec2 f = fract( x );
  float d1 = 8.0;
  float d2 = 8.0;
  for ( int j = -1; j <= 1; j ++ ) {
    for ( int i = -1; i <= 1; i ++ ) {
      vec2 g = vec2( float( i ), float( j ) );
      vec2 o = 0.5 + ( pondHash22( n + g ) - 0.5 ) * 0.84;
      vec2 r = g + o - f;
      float d = dot( r, r );
      if ( d < d1 ) {
        d2 = d1;
        d1 = d;
      } else if ( d < d2 ) {
        d2 = d;
      }
    }
  }
  float edge = max( 0.0, sqrt( d2 ) - sqrt( d1 ) );
  return exp( -edge * 7.2 );
}

vec2 rot2dFrag( vec2 v, float a ) {
  float c = cos( a );
  float s = sin( a );
  return vec2( v.x * c - v.y * s, v.x * s + v.y * c );
}

void main() {
  if ( vPondMetric > 1.015 ) discard;

  vec2 xz = vPondBaseXZ;
  vec2 wDir = normalize( uTek17WindDir );

  float shoreDamp = 1.0 - smoothstep( 0.68, 1.0, vPondMetric );
  float gustPhase = dot( xz, vec2( 0.38, 0.24 ) ) - uTek17WindTime * 1.75;
  float gustMain = sin( gustPhase );
  float gustCross = sin( dot( xz, vec2( -0.52, 0.61 ) ) - uTek17WindTime * 2.15 + 1.3 );
  float gustEnv = max( 0.12, ( 0.58 + 0.34 * gustMain + 0.18 * gustCross ) * uTek17WindGustAmp );

  float fetchCoord = dot( xz - vec2( ${NORDIC_POND_CENTER_X.toFixed(3)}, ${NORDIC_POND_CENTER_Z.toFixed(3)} ), wDir ) / ${NORDIC_POND_RZ.toFixed(3)};
  float fetchFactor = 0.78 + 0.34 * smoothstep( -0.9, 0.9, fetchCoord );
  float gain = shoreDamp * gustEnv * fetchFactor;

  // Travelling downwind "cat's-paw" wind-gust patches sweeping visibly across the pond surface in the wind direction!
  vec2 wOrtho = vec2( -wDir.y, wDir.x );
  vec2 windFlowUv = vec2( dot( xz, wDir ) * 1.15 - uTek17WindTime * 1.55, dot( xz, wOrtho ) * 1.85 );
  float catPawNoise =
    pondNoise2( windFlowUv ) * 0.62 +
    pondNoise2( windFlowUv * 2.35 - vec2( uTek17WindTime * 0.85, 0.0 ) ) * 0.38;
  float catPawPatch = smoothstep( 0.36, 0.78, catPawNoise ) * shoreDamp;

  // Per-pixel analytical Gerstner partial derivatives + wind-gust-amplified directional capillary ripple trains
  const float angles[ 9 ] = float[ 9 ]( 0.0, 0.24, -0.29, 0.48, -0.56, 0.12, 0.08, -0.18, 0.29 );
  const float wavelengths[ 9 ] = float[ 9 ]( 0.58, 0.42, 0.31, 0.22, 0.155, 0.108, 0.082, 0.058, 0.041 );
  const float amps[ 9 ] = float[ 9 ]( 0.0090, 0.0070, 0.0052, 0.0037, 0.0026, 0.0018, 0.00125, 0.00088, 0.00058 );
  const float steeps[ 9 ] = float[ 9 ]( 0.36, 0.34, 0.32, 0.29, 0.26, 0.23, 0.24, 0.20, 0.16 );

  vec3 dPdx = vec3( 1.0, 0.0, 0.0 );
  vec3 dPdz = vec3( 0.0, 0.0, 1.0 );

  for ( int i = 0; i < 9; i ++ ) {
    vec2 d = rot2dFrag( wDir, angles[ i ] );
    float k = 6.2831853 / wavelengths[ i ];
    float omega = sqrt( 9.81 * k + 0.000074 * k * k * k );
    float capBoost = ( i >= 6 ) ? ( ( 0.65 + 1.15 * gustEnv ) * ( 0.45 + 1.35 * catPawPatch ) ) : ( 0.88 + 0.38 * catPawPatch );
    float a = amps[ i ] * gain * capBoost;
    float ph = k * dot( d, xz ) - omega * uTek17WindTime;
    float s = sin( ph );
    float c = cos( ph );
    float ka = k * a;
    float qka = steeps[ i ] * ka;

    dPdx.x -= qka * d.x * d.x * s;
    dPdx.y += ka * d.x * c;
    dPdx.z -= qka * d.y * d.x * s;

    dPdz.x -= qka * d.x * d.y * s;
    dPdz.y += ka * d.y * c;
    dPdz.z -= qka * d.y * d.y * s;
  }

  // Fine downwind micro-capillary wind-streak texture inside passing wind gusts
  vec2 streakUv = vec2( dot( xz, wDir ) * 14.5 - uTek17WindTime * 6.4, dot( xz, wOrtho ) * 26.0 );
  float streakRipple = ( pondNoise2( streakUv ) - 0.5 ) * 0.095 * catPawPatch * clamp( gustEnv, 0.25, 1.8 );
  dPdx.y += streakRipple * wDir.x;
  dPdz.y += streakRipple * wDir.y;

  vec3 N = normalize( cross( dPdz, dPdx ) );
  vec3 V = normalize( cameraPosition - vPondWorldPos );
  vec3 sunDir = normalize( uSunDir );

  float waterDepth = max( 0.008, vPondWorldPos.y - vPondBedY );
  float depthNorm = smoothstep( 0.08, 1.02, waterDepth );

  // ---------------------------------------------------------------------------
  // 1. CLEAR NORDIC SAPPHIRE-CERULEAN WATER COLUMN & VOLUMETRIC CAUSTIC SHAFTS
  // (Crystal aqua-blue at the shallow rim grading into rich deep Nordic sapphire blue over the 1.05 m center!)
  // ---------------------------------------------------------------------------
  vec3 shallowBlue = vec3( 0.042, 0.245, 0.485 );
  vec3 deepSapphire = vec3( 0.012, 0.105, 0.345 );
  vec3 deepBodyCol = ( uDaylight > 0.5 )
    ? mix( shallowBlue, deepSapphire, depthNorm )
    : vec3( 0.006, 0.024, 0.068 );

  // Subtle suspended-particle volumetric caustic shafts inside the 1.05 m blue water column
  vec2 volUv = ( xz - N.xz * 0.24 ) * 4.1 - wDir * ( uTek17WindTime * 0.68 );
  float volCaust = pow( pondVoronoiCaustic( volUv ), 2.2 ) * smoothstep( 0.05, 0.35, waterDepth ) * uDaylight;
  deepBodyCol += vec3( 0.10, 0.26, 0.36 ) * volCaust * ( 0.45 + 0.55 * gustEnv );

  // ---------------------------------------------------------------------------
  // 2. FRESNEL REFLECTION OF NORDIC COBALT SKY, CLOUDS & PLANAR SCENE MIRROR
  // ---------------------------------------------------------------------------
  vec3 R = reflect( -V, N );
  R.y = max( R.y, 0.005 );
  float rElev = clamp( R.y, 0.0, 1.0 );

  vec3 skyRefl;
  if ( uDaylight > 0.5 ) {
    vec3 zenithCol = vec3( 0.018, 0.115, 0.465 );
    vec3 midSkyCol = vec3( 0.058, 0.265, 0.715 );
    vec3 horizonCol = mix( uFogColorLinear, vec3( 0.16, 0.42, 0.78 ), 0.52 );
    skyRefl = mix( horizonCol, midSkyCol, smoothstep( 0.01, 0.26, rElev ) );
    skyRefl = mix( skyRefl, zenithCol, pow( smoothstep( 0.18, 0.90, rElev ), 0.72 ) );

    vec2 reflCloudUv = ( R.xz / ( rElev + 0.14 ) ) * 0.35 + vec2( uTek17WindTime * 0.0085, uTek17WindTime * 0.0032 );
    float cField = pondNoise2( reflCloudUv ) * 0.65 + pondNoise2( reflCloudUv * 2.3 ) * 0.35;
    float cloudAmt = smoothstep( 0.54, 0.80, cField ) * smoothstep( 0.05, 0.24, rElev );
    skyRefl = mix( skyRefl, vec3( 0.86, 0.91, 0.96 ), cloudAmt * 0.62 );
  } else {
    skyRefl = mix( uFogColorLinear, vec3( 0.008, 0.022, 0.068 ), smoothstep( 0.0, 0.6, rElev ) );
  }

  // Exact water Schlick Fresnel (IOR 1.333 -> F0 = 0.02) + wind-riffled wavelet slope response
  float cosTheta = clamp( dot( N, V ), 0.0, 1.0 );
  float fresnel = 0.02 + 0.98 * pow( 1.0 - cosTheta, 5.0 );
  float waveSlopeMag = length( N.xz );
  float waveSlopeTilt = clamp( waveSlopeMag * 3.8, 0.0, 0.34 );
  float mirrorFresnel = clamp( 0.13 + 0.74 * pow( 1.0 - cosTheta, 2.85 ) + waveSlopeTilt * 0.42, 0.13, 0.86 );

  // Real-time offscreen Planar Mirror Reflection perturbed by Gerstner + wind-gust capillary normals,
  // harmonized with Nordic sky blue so the pond always retains realistic blue sky-water coloration!
  vec3 reflColor = skyRefl;
  if ( uHasPlanarReflection > 0.5 ) {
    float distortMeters = mix( 0.85, 1.85, fresnel ) * ( 0.32 + 0.68 * shoreDamp );
    vec4 reflProj = uReflectionMatrix * vec4(
      vPondWorldPos.x + N.x * distortMeters,
      ${NORDIC_POND_WATER_Y.toFixed(3)},
      vPondWorldPos.z + N.z * distortMeters,
      1.0
    );
    if ( reflProj.w > 0.001 ) {
      vec2 reflUv = reflProj.xy / reflProj.w;
      vec2 borderDist = min( reflUv, vec2( 1.0 ) - reflUv );
      float inBounds = smoothstep( 0.0, 0.04, min( borderDist.x, borderDist.y ) );
      vec3 planarSample = texture2D( uReflectionMap, clamp( reflUv, vec2( 0.003 ), vec2( 0.997 ) ) ).rgb;
      vec3 blueHarmonizedPlanar = mix( planarSample, skyRefl, 0.34 );
      reflColor = mix( skyRefl, blueHarmonizedPlanar, inBounds );
    }
  }

  // ---------------------------------------------------------------------------
  // 3. GGX SOLAR SPARKLE & TRAVELLING WIND-RIPPLE CREST GLINTS
  // ---------------------------------------------------------------------------
  vec3 H = normalize( sunDir + V );
  float dotNH = max( dot( N, H ), 0.0 );
  float dotNL = max( dot( N, sunDir ), 0.0 );
  float alpha = 0.030 + 0.022 * gustEnv + 0.014 * catPawPatch;
  float a2 = alpha * alpha;
  float denom = dotNH * dotNH * ( a2 - 1.0 ) + 1.0;
  float D = a2 / ( 3.14159265 * denom * denom );
  vec3 sunRadiance = ( uDaylight > 0.5 ) ? vec3( 3.2, 2.85, 2.35 ) : vec3( 0.16, 0.22, 0.36 );
  vec3 specCol = sunRadiance * D * fresnel * dotNL * 0.22;

  // Small silver-blue wind-crest highlights where passing wind gusts riffle the wavelet crests
  float upwindTilt = max( 0.0, -dot( N.xz, wDir ) );
  vec3 windCrestSheen =
    vec3( 0.24, 0.44, 0.72 ) *
    smoothstep( 0.035, 0.19, upwindTilt ) *
    ( 0.45 + 0.85 * catPawPatch ) *
    shoreDamp *
    uDaylight;

  // Radiative-Transfer Partial Transparency + Rich Blue Depth + Un-Dimmed Reflections:
  // Transparent straight down to the 1.05 m sandy bed & submerged stones while visibly blue and wind-rippled!
  float waterTransmittance = exp( -waterDepth * 0.46 );
  float bottomVisibility = ( 1.0 - mirrorFresnel ) * waterTransmittance;
  float shoreMeniscus = smoothstep( 0.935, 0.992, vPondMetric ) * ( 1.0 - smoothstep( 0.992, 1.014, vPondMetric ) );

  vec3 inWaterScatter = ( 1.0 - mirrorFresnel ) * ( 1.0 - waterTransmittance ) * deepBodyCol;
  vec3 surfaceRefl = mirrorFresnel * reflColor * 1.12 + windCrestSheen * 0.55 + skyRefl * shoreMeniscus * 0.18;
  float specAlpha = clamp( length( specCol ) * 0.26 + length( windCrestSheen ) * 0.18, 0.0, 0.38 );
  float surfaceOpacity = clamp( ( 1.0 - bottomVisibility ) + specAlpha + shoreMeniscus * 0.14, 0.20, 0.85 );
  vec3 waterCol = ( inWaterScatter + surfaceRefl + specCol ) / max( surfaceOpacity, 0.06 );

  float edgeAlpha = 1.0 - smoothstep( 0.976, 1.014, vPondMetric );
  float fogFactor = smoothstep( uFogNear, uFogFar, vFogDepth );
  waterCol = mix( waterCol, uFogColorLinear, fogFactor );

  gl_FragColor = vec4( waterCol, surfaceOpacity * edgeAlpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createPondWaterMaterial(daylight = true): THREE.ShaderMaterial {
  const sunDir = new THREE.Vector3(...NORDIC_SUN_POSITION).normalize();
  const fogCol = new THREE.Color(daylight ? NORDIC_HORIZON_FOG_HEX : NORDIC_TWILIGHT_FOG_HEX);

  return new THREE.ShaderMaterial({
    name: 'NordicPondGerstnerWaterMaterial',
    vertexShader: POND_WATER_VERTEX_SHADER,
    fragmentShader: POND_WATER_FRAGMENT_SHADER,
    uniforms: {
      uTek17WindTime: SHARED_WIND_UNIFORMS.uTek17WindTime,
      uTek17WindDir: SHARED_WIND_UNIFORMS.uTek17WindDir,
      uTek17WindGustAmp: SHARED_WIND_UNIFORMS.uTek17WindGustAmp,
      uSunDir: { value: sunDir },
      uDaylight: { value: daylight ? 1.0 : 0.0 },
      uFogColorLinear: { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) },
      uFogNear: { value: 32 },
      uFogFar: { value: 76 },
      uReflectionMap: { value: null },
      uReflectionMatrix: { value: new THREE.Matrix4() },
      uHasPlanarReflection: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: true,
  });
}

export function createPondWaterSurfaceGeometry(): THREE.BufferGeometry {
  const radialSegs = 44;
  const thetaSegs = 88;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= radialSegs; r++) {
    const pm = (r / radialSegs) * 1.015;
    for (let t = 0; t <= thetaSegs; t++) {
      const theta = (t / thetaSegs) * Math.PI * 2;
      const contour =
        1.0 +
        0.085 * Math.sin(3 * theta + 0.65) +
        0.055 * Math.cos(2 * theta - 1.05) +
        0.032 * Math.sin(5 * theta + 2.1);
      const rActual = pm * contour;
      const wx = NORDIC_POND_CENTER_X + Math.cos(theta) * rActual * NORDIC_POND_RX;
      const wz = NORDIC_POND_CENTER_Z + Math.sin(theta) * rActual * NORDIC_POND_RZ;
      positions.push(wx, NORDIC_POND_WATER_Y, wz);
      uvs.push(t / thetaSegs, r / radialSegs);
    }
  }

  const stride = thetaSegs + 1;
  for (let r = 0; r < radialSegs; r++) {
    for (let t = 0; t < thetaSegs; t++) {
      const a = r * stride + t;
      const b = a + 1;
      const c = (r + 1) * stride + t;
      const d = c + 1;
      // Strict CCW upward (+Y) winding: (dP/dtheta) x (dP/dr) = (0, +r*Rx*Rz, 0) > 0!
      // At r === 0, pos(a) === pos(b) is the center pole, so omit the zero-area (a, b, d) cap triangle.
      if (r > 0) {
        indices.push(a, b, d);
      }
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  const waterNorm = geom.getAttribute('normal');
  for (let t = 0; t <= thetaSegs; t++) {
    waterNorm.setXYZ(t, 0, 1, 0);
  }
  geom.computeBoundingSphere();
  return geom;
}

export function createPondBasinGeometry(): THREE.BufferGeometry {
  const radialSegs = 44;
  const thetaSegs = 88;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r <= radialSegs; r++) {
    const pm = (r / radialSegs) * 1.34;
    for (let t = 0; t <= thetaSegs; t++) {
      const theta = (t / thetaSegs) * Math.PI * 2;
      const contour =
        1.0 +
        0.085 * Math.sin(3 * theta + 0.65) +
        0.055 * Math.cos(2 * theta - 1.05) +
        0.032 * Math.sin(5 * theta + 2.1);
      const rActual = pm * contour;
      const wx = NORDIC_POND_CENTER_X + Math.cos(theta) * rActual * NORDIC_POND_RX;
      const wz = NORDIC_POND_CENTER_Z + Math.sin(theta) * rActual * NORDIC_POND_RZ;
      // Tuck outer rim (-2 mm) cleanly beneath overlapping meadow turf triangles at pm > 1.18 with zero Z-fighting
      const outerTuck = smoothstep(1.16, 1.34, pm) * -0.004;
      const wy = -0.92 + getNordicTerrainDeltaY(wx, wz) + outerTuck;
      positions.push(wx, wy, wz);
      uvs.push(wx * 0.45, wz * 0.45);

      // Bright glacial river-sand & quartz-pebble pond floor -> wet stone rim -> lush meadow grass bank matching SITE_TEX.grass!
      const shorePebble = smoothstep(0.88, 1.0, pm) * (1 - smoothstep(1.01, 1.08, pm));
      const grassBank = smoothstep(1.01, 1.12, pm);
      const centerDepthTone = 0.86 + 0.14 * smoothstep(0.0, 0.82, pm);
      let cr = 0.64 * centerDepthTone;
      let cg = 0.59 * centerDepthTone;
      let cb = 0.5 * centerDepthTone;
      cr = cr * (1 - shorePebble * 0.28) * (1 - grassBank) + 0.29 * grassBank;
      cg = cg * (1 - shorePebble * 0.24) * (1 - grassBank) + 0.42 * grassBank;
      cb = cb * (1 - shorePebble * 0.2) * (1 - grassBank) + 0.21 * grassBank;
      colors.push(cr, cg, cb);
    }
  }

  const stride = thetaSegs + 1;
  for (let r = 0; r < radialSegs; r++) {
    for (let t = 0; t < thetaSegs; t++) {
      const a = r * stride + t;
      const b = a + 1;
      const c = (r + 1) * stride + t;
      const d = c + 1;
      // Strict CCW upward (+Y) winding so FrontSide never backface-culls the pond basin!
      if (r > 0) {
        indices.push(a, b, d);
      }
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  // Smooth C1 pole normal at the horizontal uBowl = r^1.65 pond floor center (eliminates 88-spoke pole star & seam 0-normal)
  const basinNorm = geom.getAttribute('normal');
  for (let t = 0; t <= thetaSegs; t++) {
    basinNorm.setXYZ(t, 0, 1, 0);
  }
  return geom;
}

const POND_GEOMS = {
  water: createPondWaterSurfaceGeometry(),
  basin: createPondBasinGeometry(),
  cobbles: [
    createSculptedNoiseSphereGeometry(1, 2, { freq: 1.8, amp: 0.22, ridgeAmp: 0.1, seed: 4513, flattenBottom: 0.45 }),
    createSculptedNoiseSphereGeometry(1, 2, { freq: 2.1, amp: 0.2, ridgeAmp: 0.12, seed: 4637, flattenBottom: 0.45 }),
  ],
  reedStem: (() => {
    const g = new THREE.CylinderGeometry(0.006, 0.011, 0.78, 6, 6);
    g.translate(0, 0.39, 0);
    return g;
  })(),
  cattailHead: (() => {
    const g = new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8, 2);
    g.translate(0, 0.62, 0);
    return g;
  })(),
  lanternPost: (() => {
    const g = new THREE.CylinderGeometry(0.028, 0.032, 0.24, 14);
    g.translate(0, 0.12, 0);
    return g;
  })(),
  lanternGlass: (() => {
    const g = new THREE.CylinderGeometry(0.026, 0.026, 0.095, 14);
    g.translate(0, 0.285, 0);
    return g;
  })(),
  lanternCore: (() => {
    const g = new THREE.CylinderGeometry(0.011, 0.011, 0.068, 10);
    g.translate(0, 0.285, 0);
    return g;
  })(),
  lanternCap: (() => {
    const g = new THREE.CylinderGeometry(0.042, 0.046, 0.022, 14);
    g.translate(0, 0.342, 0);
    return g;
  })(),
};

const POND_BASIN_NORMAL = createProceduralNormalTexture(256, 3, 3, 3.4, (u, v) => {
  const stone = periodicWorley2D(u, v, 18, 18, 6311, 0.9);
  const sand = periodicFbm2D(u, v, 32, 32, 3, 6343);
  return clamp01(0.35 + smoothstep(0.0, 0.15, stone.edge) * (1 - stone.f1 * 0.4) * 0.48 + sand * 0.14);
});

const POND_COBBLE_COLOR = createProceduralColorTexture(128, 2, 2, (u, v) => {
  const w = periodicWorley2D(u, v, 16, 16, 6421, 0.9);
  const moss = periodicWarpedFbm2D(u, v, 4, 4, 3, 0.12, 6451);
  const lum = 104 + (w.cellId - 0.5) * 42;
  const mossMix = smoothstep(0.18, 0.55, moss) * 0.42;
  return [
    lum * (1 - mossMix) + 64 * mossMix,
    lum * (1 - mossMix) + 96 * mossMix,
    (lum + 4) * (1 - mossMix) + 52 * mossMix,
  ];
});

const POND_REED_WIND = {
  mode: 'tree' as const,
  refSize: 0.78,
  pinOffset: 0.0,
  swayAmp: 0.085,
  branchAmp: 0.015,
  flutterAmp: 0.008,
  speed: 1.45,
};

const POND_MATS = {
  basin: applyPondUnderwaterCaustics(
    applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        normalMap: POND_BASIN_NORMAL,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughness: 0.76,
      }),
      { scale: 1.4, albedoAmp: 0.12, roughnessAmp: 0.14, microBumpAmp: 0.06, seed: 401.7 }
    )
  ),
  shoreCobble: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: POND_COBBLE_COLOR,
      normalMap: POND_BASIN_NORMAL,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.78,
      metalness: 0.04,
    }),
    { scale: 2.2, albedoAmp: 0.14, roughnessAmp: 0.14, microBumpAmp: 0.07, seed: 409.3 }
  ),
  submergedStone: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      map: POND_COBBLE_COLOR,
      color: '#a8cbe4',
      normalMap: POND_BASIN_NORMAL,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.48,
      metalness: 0.04,
    }),
    { scale: 2.4, albedoAmp: 0.12, roughnessAmp: 0.12, microBumpAmp: 0.05, seed: 417.9 }
  ),
  reedStem: applyVertexWind(
    applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({ color: '#4d7c32', roughness: 0.68 }),
      SSS_PRESETS.turfGrass
    ),
    POND_REED_WIND
  ),
  cattailBrown: applyVertexWind(
    applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.92 }),
      { ...SSS_PRESETS.wovenTextile, scatterColor: '#78350f', translucency: 0.2 }
    ),
    POND_REED_WIND
  ),
  lanternSlate: new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.68,
    roughness: 0.36,
  }),
  lanternGlass: new THREE.MeshPhysicalMaterial({
    color: '#fffbeb',
    transparent: true,
    opacity: 0.32,
    roughness: 0.18,
    metalness: 0.05,
  }),
  lanternFilament: new THREE.MeshStandardMaterial({
    color: '#fff7ed',
    emissive: '#ffa938',
    emissiveIntensity: 4.4,
  }),
};

function pondFloorCoord(theta: number, pm: number): [number, number, number] {
  const contour =
    1.0 +
    0.085 * Math.sin(3 * theta + 0.65) +
    0.055 * Math.cos(2 * theta - 1.05) +
    0.032 * Math.sin(5 * theta + 2.1);
  const rActual = pm * contour;
  const wx = NORDIC_POND_CENTER_X + Math.cos(theta) * rActual * NORDIC_POND_RX;
  const wz = NORDIC_POND_CENTER_Z + Math.sin(theta) * rActual * NORDIC_POND_RZ;
  const wy = -0.92 + getNordicTerrainDeltaY(wx, wz);
  return [wx, wy, wz];
}

const SHORELINE_COBBLES = [
  { theta: 0.15, pm: 1.05, s: [0.34, 0.17, 0.26] as [number, number, number], rotY: 0.4 },
  { theta: 0.34, pm: 1.03, s: [0.22, 0.12, 0.19] as [number, number, number], rotY: 1.7 },
  { theta: 0.85, pm: 1.06, s: [0.42, 0.19, 0.3] as [number, number, number], rotY: 2.3 },
  { theta: 1.42, pm: 1.04, s: [0.28, 0.14, 0.24] as [number, number, number], rotY: 0.9 },
  { theta: 1.62, pm: 1.03, s: [0.2, 0.11, 0.18] as [number, number, number], rotY: 3.1 },
  { theta: 2.18, pm: 1.06, s: [0.46, 0.2, 0.34] as [number, number, number], rotY: 1.2 },
  { theta: 2.38, pm: 1.04, s: [0.26, 0.13, 0.22] as [number, number, number], rotY: 4.0 },
  { theta: 2.95, pm: 1.05, s: [0.36, 0.17, 0.28] as [number, number, number], rotY: 2.8 },
  { theta: 3.55, pm: 1.06, s: [0.38, 0.18, 0.29] as [number, number, number], rotY: 0.6 },
  { theta: 4.15, pm: 1.04, s: [0.25, 0.13, 0.21] as [number, number, number], rotY: 3.7 },
  { theta: 4.72, pm: 1.06, s: [0.44, 0.19, 0.32] as [number, number, number], rotY: 1.9 },
  { theta: 4.92, pm: 1.03, s: [0.24, 0.12, 0.2] as [number, number, number], rotY: 5.1 },
  { theta: 5.48, pm: 1.05, s: [0.32, 0.15, 0.25] as [number, number, number], rotY: 2.5 },
  { theta: 5.95, pm: 1.04, s: [0.27, 0.13, 0.22] as [number, number, number], rotY: 4.4 },
].map((c, idx) => ({
  ...c,
  pos: pondFloorCoord(c.theta, c.pm),
  variant: idx % 2,
}));

/**
 * 9 Deeply Submerged 3D River Stones resting well below the waterline (`pm = 0.18 .. 0.56`,
 * submerged 15–30 cm beneath `NORDIC_POND_WATER_Y`) with clean wet-stone shading (no animated blotches).
 */
const SUBMERGED_RIVER_STONES = [
  { theta: 0.45, pm: 0.48, s: [0.29, 0.085, 0.22] as [number, number, number], rotY: 0.8 },
  { theta: 1.18, pm: 0.36, s: [0.35, 0.095, 0.26] as [number, number, number], rotY: 2.1 },
  { theta: 1.95, pm: 0.54, s: [0.25, 0.08, 0.2] as [number, number, number], rotY: 3.4 },
  { theta: 2.65, pm: 0.28, s: [0.4, 0.105, 0.29] as [number, number, number], rotY: 1.3 },
  { theta: 3.35, pm: 0.52, s: [0.27, 0.085, 0.21] as [number, number, number], rotY: 4.6 },
  { theta: 4.05, pm: 0.42, s: [0.33, 0.095, 0.25] as [number, number, number], rotY: 2.9 },
  { theta: 4.85, pm: 0.56, s: [0.23, 0.08, 0.19] as [number, number, number], rotY: 0.3 },
  { theta: 5.52, pm: 0.34, s: [0.34, 0.095, 0.26] as [number, number, number], rotY: 3.9 },
  { theta: 0.9, pm: 0.16, s: [0.3, 0.09, 0.23] as [number, number, number], rotY: 5.2 },
  // Shallow-shelf river stones (pm = 0.66..0.76, ~18-26 cm underwater) creating unmistakable multi-depth parallax!
  { theta: 0.22, pm: 0.72, s: [0.22, 0.075, 0.17] as [number, number, number], rotY: 1.1 },
  { theta: 1.56, pm: 0.68, s: [0.24, 0.08, 0.18] as [number, number, number], rotY: 2.7 },
  { theta: 2.98, pm: 0.74, s: [0.21, 0.07, 0.16] as [number, number, number], rotY: 0.5 },
  { theta: 3.78, pm: 0.69, s: [0.25, 0.08, 0.19] as [number, number, number], rotY: 4.1 },
  { theta: 5.15, pm: 0.71, s: [0.23, 0.075, 0.18] as [number, number, number], rotY: 1.9 },
  { theta: 4.42, pm: 0.22, s: [0.32, 0.09, 0.24] as [number, number, number], rotY: 3.2 },
].map((c, idx) => ({
  ...c,
  pos: pondFloorCoord(c.theta, c.pm),
  variant: (idx + 1) % 2,
}));

const SHORELINE_REED_CLUSTERS = [
  { theta: 2.55, pm: 1.01 },
  { theta: 2.75, pm: 0.99 },
  { theta: 4.38, pm: 1.0 },
  { theta: 1.12, pm: 1.01 },
].flatMap((cl, ci) => {
  const [cx, cy, cz] = pondFloorCoord(cl.theta, cl.pm);
  return [0, 1, 2, 3, 4].map((bi) => {
    const ang = ci * 1.7 + bi * 1.25;
    const rad = 0.04 + (bi % 3) * 0.055;
    return {
      pos: [cx + Math.cos(ang) * rad, cy - 0.02, cz + Math.sin(ang) * rad] as [number, number, number],
      scale: 0.78 + ((ci + bi) % 3) * 0.15,
      tiltX: (bi % 2 === 0 ? 1 : -1) * 0.06,
      tiltZ: ((ci + bi) % 2 === 0 ? 1 : -1) * 0.05,
      hasHead: bi < 3,
    };
  });
});

/**
 * Natural Scandinavian Garden / Forest Pond (`Skogsdam`) outside the West side of the house:
 * - Carved 40 cm depressed stone-and-sand basin + 9 submerged 3D river rocks receiving live 4K-shadow-masked,
 *   Snell-refracted, prism-dispersed Gerstner-Voronoi underwater caustics (`applyPondUnderwaterCaustics`)
 * - 6 small wind-coupled 3D Gerstner wavelets + 3 per-pixel capillary wind-gust ripples synced to `SHARED_WIND_UNIFORMS`
 * - Fresnel-transmissive water window, GGX solar sparkle, wet shoreline granite cobbles & swaying cattail reeds
 */
const SHORELINE_LANTERNS = [
  { theta: 0.68, pm: 1.13 },
  { theta: 2.34, pm: 1.13 },
  { theta: 4.66, pm: 1.13 },
].map((l) => ({
  ...l,
  pos: pondFloorCoord(l.theta, l.pm),
}));

export const NordicGardenPond3D: React.FC<{ daylight?: boolean }> = React.memo(({ daylight = true }) => {
  const waterMeshRef = useRef<THREE.Mesh | null>(null);
  const submergedStonesRef = useRef<THREE.Group | null>(null);
  const skyDomeCacheRef = useRef<THREE.Object3D | null>(null);
  const savedSkyPosRef = useRef(new THREE.Vector3());
  const virtualCameraRef = useRef(new THREE.PerspectiveCamera());

  const reflectionTarget = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(512, 512, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
    });
    rt.texture.name = 'NordicPondPlanarReflectionRT';
    return rt;
  }, []);

  const waterMat = useMemo(() => {
    const m = createPondWaterMaterial(daylight);
    m.uniforms.uReflectionMap.value = reflectionTarget.texture;
    return m;
  }, [daylight, reflectionTarget]);

  useEffect(() => {
    return () => {
      waterMat.dispose();
    };
  }, [waterMat]);

  useEffect(() => {
    return () => {
      reflectionTarget.dispose();
    };
  }, [reflectionTarget]);

  useFrame(({ gl, scene, camera }) => {
    const waterMesh = waterMeshRef.current;
    if (!waterMesh || !(camera instanceof THREE.PerspectiveCamera)) {
      waterMat.uniforms.uHasPlanarReflection.value = 0.0;
      return;
    }

    const reflMatUniform = waterMat.uniforms.uReflectionMatrix.value as THREE.Matrix4;
    const { virtualCamera, isAboveWater } = computePlanarReflectionMatrices(
      camera,
      NORDIC_POND_WATER_Y,
      0.0018,
      virtualCameraRef.current,
      reflMatUniform
    );

    if (!isAboveWater) {
      waterMat.uniforms.uHasPlanarReflection.value = 0.0;
      return;
    }

    // Center the panoramic Nordic sky dome onto the mirrored virtual camera so cloud reflections have zero parallax
    let skyDome = skyDomeCacheRef.current;
    if (!skyDome || skyDome.parent === null) {
      skyDome = scene.getObjectByName('nordic-atmospheric-sky-dome') ?? null;
      skyDomeCacheRef.current = skyDome;
    }
    if (skyDome) {
      savedSkyPosRef.current.copy(skyDome.position);
      skyDome.position.copy(virtualCamera.position);
      skyDome.updateMatrixWorld();
    }

    waterMesh.visible = false;
    if (submergedStonesRef.current) submergedStonesRef.current.visible = false;

    const prevRenderTarget = gl.getRenderTarget();
    const prevXrEnabled = gl.xr.enabled;
    const prevShadowAutoUpdate = gl.shadowMap.autoUpdate;

    gl.xr.enabled = false;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(reflectionTarget);
    gl.state.buffers.depth.setMask(true);
    gl.clear(true, true, false);
    gl.render(scene, virtualCamera);

    gl.xr.enabled = prevXrEnabled;
    gl.shadowMap.autoUpdate = prevShadowAutoUpdate;
    gl.setRenderTarget(prevRenderTarget);

    waterMesh.visible = true;
    if (submergedStonesRef.current) submergedStonesRef.current.visible = true;

    if (skyDome) {
      skyDome.position.copy(savedSkyPosRef.current);
      skyDome.updateMatrixWorld();
    }

    waterMat.uniforms.uReflectionMap.value = reflectionTarget.texture;
    waterMat.uniforms.uHasPlanarReflection.value = 1.0;
  });

  const reedDepthMat = getVertexWindDepthMaterial(POND_MATS.reedStem) ?? undefined;

  return (
    <group name="nordic-garden-pond">
      {/* High-resolution Pebbly Pond Basin receiving live 4K-shadow-aware 3D underwater caustics */}
      <mesh geometry={POND_GEOMS.basin} material={POND_MATS.basin} receiveShadow />

      {/* 9 Deeply Submerged 3D River Stones resting on the deeper pond bed */}
      <group ref={submergedStonesRef} name="nordic-pond-submerged-stones">
        {SUBMERGED_RIVER_STONES.map((st, idx) => (
          <mesh
            key={`pond-sub-stone-${idx}`}
            position={[st.pos[0], st.pos[1] + 0.015, st.pos[2]]}
            scale={st.s}
            rotation={[0.04, st.rotY, -0.03]}
            geometry={POND_GEOMS.cobbles[st.variant]}
            material={POND_MATS.submergedStone}
            receiveShadow
          />
        ))}
      </group>

      {/* Mossy Granite Shoreline Cobbles resting naturally along the bank rim */}
      {SHORELINE_COBBLES.map((c, idx) => (
        <mesh
          key={`pond-cobble-${idx}`}
          position={[c.pos[0], c.pos[1] + 0.015, c.pos[2]]}
          scale={c.s}
          rotation={[0.05, c.rotY, -0.04]}
          geometry={POND_GEOMS.cobbles[c.variant]}
          material={POND_MATS.shoreCobble}
          castShadow
          receiveShadow
        />
      ))}

      {/* Wind-Swaying Shoreline Cattails & Reeds (Dunkjevle & siv) */}
      {SHORELINE_REED_CLUSTERS.map((r, ri) => (
        <group
          key={`pond-reed-${ri}`}
          position={r.pos}
          rotation={[r.tiltX, ri * 0.9, r.tiltZ]}
          scale={[r.scale, r.scale, r.scale]}
        >
          <mesh
            geometry={POND_GEOMS.reedStem}
            material={POND_MATS.reedStem}
            customDepthMaterial={reedDepthMat}
            castShadow
          />
          {r.hasHead && (
            <mesh
              geometry={POND_GEOMS.cattailHead}
              material={POND_MATS.cattailBrown}
              customDepthMaterial={reedDepthMat}
              castShadow
            />
          )}
        </group>
      ))}

      {/* Scandinavian Low Architectural Solar Bollard Pond Lanterns (warm 2700K HDR emissive filament + planar pond reflection!) */}
      {SHORELINE_LANTERNS.map((ln, li) => (
        <group key={`pond-lantern-${li}`} position={[ln.pos[0], ln.pos[1] - 0.01, ln.pos[2]]}>
          <mesh geometry={POND_GEOMS.lanternPost} material={POND_MATS.lanternSlate} castShadow receiveShadow />
          <mesh geometry={POND_GEOMS.lanternCore} material={POND_MATS.lanternFilament} />
          <mesh geometry={POND_GEOMS.lanternGlass} material={POND_MATS.lanternGlass} />
          <mesh geometry={POND_GEOMS.lanternCap} material={POND_MATS.lanternSlate} castShadow />
        </group>
      ))}

      {/* Real-Time Planar-Reflective & Fresnel-Transmissive Wind-Coupled 3D Gerstner Wave Water Surface */}
      <mesh
        ref={waterMeshRef}
        name="nordic-pond-gerstner-water"
        geometry={POND_GEOMS.water}
        material={waterMat}
        renderOrder={5}
      />
    </group>
  );
});
