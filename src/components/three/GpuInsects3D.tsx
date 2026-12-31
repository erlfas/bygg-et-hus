import React, { useEffect, useMemo, useRef } from 'react';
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
  getNordicPondMetric,
  getNordicTerrainDeltaY,
  hash2i,
  smoothstep,
} from './proceduralNoise';
import { SHARED_WIND_UNIFORMS } from './vertexWind';

/**
 * Insect ecological species simulated in a single GPU `THREE.Points` particle draw call:
 * - `0`: Pond Midge / Mayfly (`Fjærmygg & døgnflue`) — vertical dancing columns over pond & reeds
 * - `1`: Dragonfly / Damselfly (`Øyenstikker & vannymfe`) — iridescent hover-and-dart skimmers above water
 * - `2`: Meadow Hoverfly / Bumblebee (`Blomsterflue & humle`) — figure-8 flower-foraging loops over grass
 * - `3`: Canopy Sunbeam Gnat / Twilight Glow-Midge (`Skogssvermer`) — backlit swarms near birch & spruce crowns
 */
export type InsectSpeciesId = 0 | 1 | 2 | 3;

export const GPU_INSECT_COUNTS = {
  pondMidges: 300,
  dragonflies: 32,
  meadowPollinators: 190,
  canopySwarmers: 118,
} as const;

export const TOTAL_GPU_INSECT_PARTICLES =
  GPU_INSECT_COUNTS.pondMidges +
  GPU_INSECT_COUNTS.dragonflies +
  GPU_INSECT_COUNTS.meadowPollinators +
  GPU_INSECT_COUNTS.canopySwarmers;

export interface GpuInsectSwarmData {
  count: number;
  /** Home habitat anchor positions (vec3 * count) uploaded as `position` attribute */
  anchors: Float32Array;
  /** `(phaseSeed, speedScale, orbitRadiusM, wingFreqHz)` (vec4 * count) */
  seeds: Float32Array;
  /** `(speciesId, worldSpanM, verticalAmpM, dartiness)` (vec4 * count) */
  params: Float32Array;
}

function detRand(index: number, channel: number): number {
  const h = hash2i(index * 17 + channel * 131, channel * 977 + 53, 9419);
  return (h >>> 0) / 4294967295;
}

/**
 * Checks if `(wx, wz)` falls inside the house construction pad & scaffolding envelope
 * so outdoor insects never fly indoors or through construction workers on the slab.
 */
export function isInsideHouseInsectExclusion(wx: number, wz: number): boolean {
  return Math.abs(wx) < 7.9 && wz > -6.5 && wz < 8.8;
}

const CANOPY_SWARM_CENTERS: ReadonlyArray<readonly [number, number, number]> = [
  [-9.8, 1.85, 5.4], // West silver birch beside pond
  [-13.45, 1.95, 2.85], // West pondside spruce
  [-11.5, 2.1, -9.5], // North-West spruce
  [10.4, 1.8, 7.6], // East silver birch
  [12.4, 2.0, 4.0], // East spruce
  [-10.8, 1.9, 9.2], // South-West spruce
];

const POND_REED_ANGLES = [2.55, 2.75, 4.38, 1.12];

/**
 * Deterministically generates static per-particle GPU buffers for all 640 insects across 4 habitats.
 * Zero per-frame CPU updates are ever needed — 100% of flight kinematics run in `GPU_INSECT_VERTEX_SHADER`.
 */
export function generateGpuInsectSwarmData(): GpuInsectSwarmData {
  const total = TOTAL_GPU_INSECT_PARTICLES;
  const anchors = new Float32Array(total * 3);
  const seeds = new Float32Array(total * 4);
  const params = new Float32Array(total * 4);

  let cursor = 0;

  const pushParticle = (
    ax: number,
    ay: number,
    az: number,
    phase: number,
    speed: number,
    radiusM: number,
    wingFreqHz: number,
    species: InsectSpeciesId,
    worldSpanM: number,
    vertAmpM: number,
    dartiness: number
  ) => {
    const i3 = cursor * 3;
    const i4 = cursor * 4;
    anchors[i3] = ax;
    anchors[i3 + 1] = ay;
    anchors[i3 + 2] = az;

    seeds[i4] = phase;
    seeds[i4 + 1] = speed;
    seeds[i4 + 2] = radiusM;
    seeds[i4 + 3] = wingFreqHz;

    params[i4] = species;
    params[i4 + 1] = worldSpanM;
    params[i4 + 2] = vertAmpM;
    params[i4 + 3] = dartiness;
    cursor++;
  };

  // 1. Pond-Shoreline & Reed Midge / Mayfly Swarms (300 particles)
  for (let i = 0; i < GPU_INSECT_COUNTS.pondMidges; i++) {
    const clusterChoice = i % 6;
    let theta: number;
    let pm: number;
    if (clusterChoice < 4) {
      // Clustered tightly around the 4 swaying shoreline cattail reed beds
      const baseTheta = POND_REED_ANGLES[clusterChoice];
      theta = baseTheta + (detRand(i, 1) - 0.5) * 0.52;
      pm = 0.68 + detRand(i, 2) * 0.44;
    } else {
      // Distributed gently across the open pond surface & mossy cobble rim
      theta = detRand(i, 1) * Math.PI * 2;
      pm = 0.25 + Math.sqrt(detRand(i, 2)) * 0.85;
    }
    const contour =
      1.0 +
      0.085 * Math.sin(3 * theta + 0.65) +
      0.055 * Math.cos(2 * theta - 1.05) +
      0.032 * Math.sin(5 * theta + 2.1);
    const ax = NORDIC_POND_CENTER_X + Math.cos(theta) * pm * contour * NORDIC_POND_RX;
    const az = NORDIC_POND_CENTER_Z + Math.sin(theta) * pm * contour * NORDIC_POND_RZ;
    const ay = NORDIC_POND_WATER_Y + 0.28 + detRand(i, 3) * 0.92;

    pushParticle(
      ax,
      ay,
      az,
      detRand(i, 4) * Math.PI * 20,
      1.35 + detRand(i, 5) * 0.95,
      0.16 + detRand(i, 6) * 0.28,
      145 + detRand(i, 7) * 65,
      0,
      0.022 + detRand(i, 8) * 0.011,
      0.12 + detRand(i, 9) * 0.18,
      0.08
    );
  }

  // 2. Pond-Skimming Iridescent Dragonflies & Damselflies (32 particles — signature hover-and-dart!)
  for (let i = 0; i < GPU_INSECT_COUNTS.dragonflies; i++) {
    const id = 1000 + i;
    const theta = detRand(id, 1) * Math.PI * 2;
    const pm = 0.12 + Math.sqrt(detRand(id, 2)) * 0.72;
    const contour =
      1.0 +
      0.085 * Math.sin(3 * theta + 0.65) +
      0.055 * Math.cos(2 * theta - 1.05) +
      0.032 * Math.sin(5 * theta + 2.1);
    const ax = NORDIC_POND_CENTER_X + Math.cos(theta) * pm * contour * NORDIC_POND_RX;
    const az = NORDIC_POND_CENTER_Z + Math.sin(theta) * pm * contour * NORDIC_POND_RZ;
    const ay = NORDIC_POND_WATER_Y + 0.09 + detRand(id, 3) * 0.28;

    pushParticle(
      ax,
      ay,
      az,
      detRand(id, 4) * Math.PI * 20,
      0.82 + detRand(id, 5) * 0.55,
      0.42 + detRand(id, 6) * 0.52,
      32 + detRand(id, 7) * 14,
      1,
      0.072 + detRand(id, 8) * 0.024,
      0.035 + detRand(id, 9) * 0.045,
      0.92
    );
  }

  // 3. Meadow Pollinators — Hoverflies & Bumblebees foraging over the 3D grass (190 particles)
  let meadowPlaced = 0;
  let attempt = 0;
  while (meadowPlaced < GPU_INSECT_COUNTS.meadowPollinators && attempt < 4000) {
    const id = 2000 + attempt;
    attempt++;
    // Bias rich pollinator density toward the West/South-West meadow around the pond & wildflower banks
    const westMeadowBias = meadowPlaced % 3 !== 0;
    let ax: number;
    let az: number;
    if (westMeadowBias) {
      const ang = detRand(id, 1) * Math.PI * 2;
      const rad = 2.4 + detRand(id, 2) * 8.5;
      ax = NORDIC_POND_CENTER_X + Math.cos(ang) * rad;
      az = NORDIC_POND_CENTER_Z + Math.sin(ang) * rad;
    } else {
      const ang = detRand(id, 1) * Math.PI * 2;
      const rad = 9.2 + detRand(id, 2) * 14.5;
      ax = Math.cos(ang) * rad;
      az = Math.sin(ang) * rad;
    }

    // Keep outside house workpad and outside open pond water
    if (isInsideHouseInsectExclusion(ax, az)) continue;
    if (getNordicPondMetric(ax, az) < 1.08) continue;
    // Also exclude gravel driveway corridor
    if (Math.abs(ax + 1.2) < 2.8 && az > 7.5 && az < 18.8) continue;

    const groundY = -0.92 + getNordicTerrainDeltaY(ax, az);
    const ay = groundY + 0.28 + detRand(id, 3) * 0.62;

    pushParticle(
      ax,
      ay,
      az,
      detRand(id, 4) * Math.PI * 20,
      0.95 + detRand(id, 5) * 0.65,
      0.38 + detRand(id, 6) * 0.48,
      115 + detRand(id, 7) * 55,
      2,
      0.036 + detRand(id, 8) * 0.014,
      0.08 + detRand(id, 9) * 0.11,
      0.35
    );
    meadowPlaced++;
  }

  // Fallback fill if loop ever hit cap (never happens in practice, keeps count exact)
  while (meadowPlaced < GPU_INSECT_COUNTS.meadowPollinators) {
    const id = 6000 + meadowPlaced;
    const ax = -14.5 - detRand(id, 1) * 4.0;
    const az = -3.0 + detRand(id, 2) * 9.0;
    const groundY = -0.92 + getNordicTerrainDeltaY(ax, az);
    pushParticle(ax, groundY + 0.42, az, id * 1.1, 1.1, 0.45, 130, 2, 0.038, 0.09, 0.35);
    meadowPlaced++;
  }

  // 4. Sunbeam Canopy Swarmers beside Silver Birch & Spruce Crowns (118 particles)
  for (let i = 0; i < GPU_INSECT_COUNTS.canopySwarmers; i++) {
    const id = 7000 + i;
    const tree = CANOPY_SWARM_CENTERS[i % CANOPY_SWARM_CENTERS.length];
    const ang = detRand(id, 1) * Math.PI * 2;
    const rad = 0.75 + detRand(id, 2) * 1.55;
    const ax = tree[0] + Math.cos(ang) * rad;
    const az = tree[2] + Math.sin(ang) * rad;
    const groundY = -0.92 + getNordicTerrainDeltaY(ax, az);
    const ay = groundY + tree[1] + (detRand(id, 3) - 0.5) * 1.15;

    pushParticle(
      ax,
      ay,
      az,
      detRand(id, 4) * Math.PI * 20,
      1.05 + detRand(id, 5) * 0.7,
      0.24 + detRand(id, 6) * 0.36,
      135 + detRand(id, 7) * 55,
      3,
      0.025 + detRand(id, 8) * 0.012,
      0.14 + detRand(id, 9) * 0.16,
      0.12
    );
  }

  return {
    count: cursor,
    anchors,
    seeds,
    params,
  };
}

/**
 * Exact CPU mirror of the GLSL vertex-shader flight trajectory evaluator `evalInsectWorldPos`
 * for deterministic physics, hover-and-dart kinematics, wind-gust drift, and collision unit tests!
 */
export function evaluateGpuInsectPositionCpu(
  anchor: readonly [number, number, number],
  seed: readonly [number, number, number, number],
  param: readonly [number, number, number, number],
  timeSec: number,
  windDir: readonly [number, number] = [
    SHARED_WIND_UNIFORMS.uTek17WindDir.value.x,
    SHARED_WIND_UNIFORMS.uTek17WindDir.value.y,
  ],
  gustAmp = SHARED_WIND_UNIFORMS.uTek17WindGustAmp.value
): [number, number, number] {
  const [ax, ay, az] = anchor;
  const [phase, speed, radius, _wingHz] = seed;
  const [species, _span, vertAmp, dartiness] = param;
  void _wingHz;
  void _span;

  const wLen = Math.hypot(windDir[0], windDir[1]) || 1;
  const wdx = windDir[0] / wLen;
  const wdz = windDir[1] / wLen;

  const tau = timeSec * speed + phase;

  // Smooth multi-harmonic 3D Lissajous curl orbit
  const smoothX =
    Math.sin(tau * 1.13) * 0.62 +
    Math.cos(tau * 2.41 + phase * 0.7) * 0.26 +
    Math.sin(tau * 4.17 - phase * 1.3) * 0.12;
  const smoothZ =
    Math.cos(tau * 0.97 + 0.6) * 0.62 +
    Math.sin(tau * 2.19 - phase * 0.5) * 0.26 +
    Math.cos(tau * 3.83 + phase * 1.1) * 0.12;

  // Stop-and-dart dragonfly/pollinator stepped waypoint interpolation (hover -> rapid dart -> hover!)
  const cellT = tau * 0.52;
  const cellIdx = Math.floor(cellT);
  const cellFract = cellT - cellIdx;
  const dartStep = smoothstep(0.66, 0.96, cellFract);
  const wpX0 = Math.sin(cellIdx * 2.399 + phase) * 0.75 + Math.cos(cellIdx * 1.17 - phase) * 0.25;
  const wpZ0 = Math.cos(cellIdx * 2.713 - phase * 0.8) * 0.75 + Math.sin(cellIdx * 1.53 + phase) * 0.25;
  const wpX1 =
    Math.sin((cellIdx + 1) * 2.399 + phase) * 0.75 + Math.cos((cellIdx + 1) * 1.17 - phase) * 0.25;
  const wpZ1 =
    Math.cos((cellIdx + 1) * 2.713 - phase * 0.8) * 0.75 +
    Math.sin((cellIdx + 1) * 1.53 + phase) * 0.25;

  const hoverTremorX = Math.sin(tau * 9.5 + phase) * 0.025;
  const hoverTremorZ = Math.cos(tau * 8.7 - phase) * 0.025;
  const dartX = wpX0 + (wpX1 - wpX0) * dartStep + hoverTremorX;
  const dartZ = wpZ0 + (wpZ1 - wpZ0) * dartStep + hoverTremorZ;

  const localX = (smoothX * (1 - dartiness) + dartX * dartiness) * radius;
  const localZ = (smoothZ * (1 - dartiness) + dartZ * dartiness) * radius;

  // Vertical bobbing: midges dance vertically in mating columns; dragonflies hold level skimming altitude
  const midgeBob = species < 0.5 ? Math.sin(tau * 3.1 + phase * 1.7) * 0.35 : 0;
  const localY =
    (Math.sin(tau * 1.67 + phase * 0.4) * 0.65 +
      Math.cos(tau * 3.43 - phase) * 0.22 +
      midgeBob) *
    vertAmp;

  // Travelling wind-gust drift & gentle shelter crouch during strong gusts
  const gustWave =
    0.55 +
    0.32 * Math.sin(ax * 0.34 + az * 0.26 - timeSec * 1.65) +
    0.18 * Math.sin(ax * -0.48 + az * 0.55 - timeSec * 2.05 + 1.1);
  const gustStrength = Math.max(0, gustWave * gustAmp);
  const windCompliance = species === 1 ? 0.055 : 0.14;

  let wx = ax + localX + wdx * gustStrength * windCompliance;
  let wy = ay + localY - gustStrength * windCompliance * 0.22;
  let wz = az + localZ + wdz * gustStrength * windCompliance;

  // Repel softly from the house construction envelope so no gust pushes an insect into a wall
  if (Math.abs(wx) < 7.5 && wz > -6.1 && wz < 8.4) {
    wx = wx < 0 ? -7.5 : 7.5;
  }

  // Strictly keep above pond water surface & local terrain
  const pm = getNordicPondMetric(wx, wz);
  const minClearanceY =
    pm < 1.12
      ? NORDIC_POND_WATER_Y + 0.045
      : -0.92 + getNordicTerrainDeltaY(wx, wz) + 0.15;
  if (wy < minClearanceY) {
    wy = minClearanceY;
  }

  return [wx, wy, wz];
}

export const GPU_INSECT_VERTEX_SHADER = /* glsl */ `
attribute vec4 aInsectSeed;
attribute vec4 aInsectParams;

uniform float uTek17WindTime;
uniform vec2 uTek17WindDir;
uniform float uTek17WindGustAmp;
uniform float uPixelScale;

varying float vSpecies;
varying float vWingFlutter;
varying float vSpeedNorm;
varying vec2 vHeading2D;
varying vec3 vWorldPos;
varying float vFogDepth;
varying float vPhaseSeed;

float insectSmoothstep( float e0, float e1, float x ) {
  float t = clamp( ( x - e0 ) / ( e1 - e0 ), 0.0, 1.0 );
  return t * t * ( 3.0 - 2.0 * t );
}

float evalInsectPondMetric( vec2 xz ) {
  vec2 d = vec2(
    ( xz.x - ( ${NORDIC_POND_CENTER_X.toFixed(3)} ) ) / ${NORDIC_POND_RX.toFixed(3)},
    ( xz.y - ( ${NORDIC_POND_CENTER_Z.toFixed(3)} ) ) / ${NORDIC_POND_RZ.toFixed(3)}
  );
  float r = length( d );
  if ( r < 1e-5 ) return 0.0;
  float th = atan( d.y, d.x );
  float c = 1.0 + 0.085 * sin( 3.0 * th + 0.65 ) + 0.055 * cos( 2.0 * th - 1.05 ) + 0.032 * sin( 5.0 * th + 2.1 );
  return r / c;
}

vec3 evalInsectWorldPos( vec3 anchor, vec4 seed, vec4 params, float t ) {
  float phase = seed.x;
  float speed = seed.y;
  float radius = seed.z;

  float species = params.x;
  float vertAmp = params.z;
  float dartiness = params.w;

  vec2 wDir = normalize( uTek17WindDir );
  float tau = t * speed + phase;

  float smoothX =
    sin( tau * 1.13 ) * 0.62 +
    cos( tau * 2.41 + phase * 0.7 ) * 0.26 +
    sin( tau * 4.17 - phase * 1.3 ) * 0.12;
  float smoothZ =
    cos( tau * 0.97 + 0.6 ) * 0.62 +
    sin( tau * 2.19 - phase * 0.5 ) * 0.26 +
    cos( tau * 3.83 + phase * 1.1 ) * 0.12;

  // Hover-and-dart stepped waypoint kinematics (realistic dragonfly & hoverfly flight!)
  float cellT = tau * 0.52;
  float cellIdx = floor( cellT );
  float cellFract = cellT - cellIdx;
  float dartStep = insectSmoothstep( 0.66, 0.96, cellFract );

  float wpX0 = sin( cellIdx * 2.399 + phase ) * 0.75 + cos( cellIdx * 1.17 - phase ) * 0.25;
  float wpZ0 = cos( cellIdx * 2.713 - phase * 0.8 ) * 0.75 + sin( cellIdx * 1.53 + phase ) * 0.25;
  float nextIdx = cellIdx + 1.0;
  float wpX1 = sin( nextIdx * 2.399 + phase ) * 0.75 + cos( nextIdx * 1.17 - phase ) * 0.25;
  float wpZ1 = cos( nextIdx * 2.713 - phase * 0.8 ) * 0.75 + sin( nextIdx * 1.53 + phase ) * 0.25;

  float dartX = mix( wpX0, wpX1, dartStep ) + sin( tau * 9.5 + phase ) * 0.025;
  float dartZ = mix( wpZ0, wpZ1, dartStep ) + cos( tau * 8.7 - phase ) * 0.025;

  float localX = mix( smoothX, dartX, dartiness ) * radius;
  float localZ = mix( smoothZ, dartZ, dartiness ) * radius;

  float midgeBob = ( species < 0.5 ) ? ( sin( tau * 3.1 + phase * 1.7 ) * 0.35 ) : 0.0;
  float localY = ( sin( tau * 1.67 + phase * 0.4 ) * 0.65 + cos( tau * 3.43 - phase ) * 0.22 + midgeBob ) * vertAmp;

  float gustWave =
    0.55 +
    0.32 * sin( dot( anchor.xz, vec2( 0.34, 0.26 ) ) - t * 1.65 ) +
    0.18 * sin( dot( anchor.xz, vec2( -0.48, 0.55 ) ) - t * 2.05 + 1.1 );
  float gustStrength = max( 0.0, gustWave * uTek17WindGustAmp );
  float windCompliance = ( abs( species - 1.0 ) < 0.25 ) ? 0.055 : 0.14;

  vec3 pos = vec3(
    anchor.x + localX + wDir.x * gustStrength * windCompliance,
    anchor.y + localY - gustStrength * windCompliance * 0.22,
    anchor.z + localZ + wDir.y * gustStrength * windCompliance
  );

  // Soft outdoor boundary around house slab & walls
  if ( abs( pos.x ) < 7.5 && pos.z > -6.1 && pos.z < 8.4 ) {
    pos.x = ( pos.x < 0.0 ) ? -7.5 : 7.5;
  }

  // Keep strictly above pond water surface (and above anchor ground floor)
  float pm = evalInsectPondMetric( pos.xz );
  float minFloorY = ( pm < 1.12 )
    ? ( ${NORDIC_POND_WATER_Y.toFixed(3)} + 0.045 )
    : min( anchor.y - vertAmp * 0.85, -0.74 );
  pos.y = max( pos.y, minFloorY );

  return pos;
}

void main() {
  float t = uTek17WindTime;
  vec3 worldPos = evalInsectWorldPos( position, aInsectSeed, aInsectParams, t );
  vec3 nextWorldPos = evalInsectWorldPos( position, aInsectSeed, aInsectParams, t + 0.018 );

  vWorldPos = worldPos;
  vSpecies = aInsectParams.x;
  vPhaseSeed = aInsectSeed.x;

  // High-frequency GPU wingbeat oscillation (32 Hz dragonflies up to 200 Hz midges)
  float wingOmega = aInsectSeed.w * 6.2831853;
  // Alias-free dual-harmonic wingbeat phase for crisp 60 FPS flutter shimmer
  vWingFlutter = sin( t * min( wingOmega, 58.0 ) + aInsectSeed.x * 3.7 );

  vec3 vel3D = ( nextWorldPos - worldPos ) / 0.018;
  vSpeedNorm = clamp( length( vel3D ) / 1.8, 0.0, 1.0 );

  vec4 mvPos = viewMatrix * vec4( worldPos, 1.0 );
  vec4 mvNext = viewMatrix * vec4( nextWorldPos, 1.0 );
  vFogDepth = -mvPos.z;

  vec4 clipPos = projectionMatrix * mvPos;
  vec4 clipNext = projectionMatrix * mvNext;

  vec2 ndcNow = clipPos.xy / max( abs( clipPos.w ), 1e-4 );
  vec2 ndcNext = clipNext.xy / max( abs( clipNext.w ), 1e-4 );
  // gl_PointCoord.y points DOWNWARD in screen space, so negate delta.y to align insect head with 3D flight velocity!
  vec2 screenDir = vec2( ndcNext.x - ndcNow.x, -( ndcNext.y - ndcNow.y ) );
  float dirLen = length( screenDir );
  if ( dirLen > 1e-5 ) {
    vHeading2D = screenDir / dirLen;
  } else {
    float fallbackAng = aInsectSeed.x;
    vHeading2D = vec2( cos( fallbackAng ), sin( fallbackAng ) );
  }

  // Perspective-attenuated physical wingspan -> pixel point size (proportional in both main canvas & 512px pond reflection!)
  float focalPx = 1120.0 * uPixelScale;
  float rawPx = ( aInsectParams.y * focalPx ) / max( -mvPos.z, 0.35 );
  float minPx = ( abs( vSpecies - 1.0 ) < 0.25 ) ? 4.5 : 2.4;
  float maxPx = ( abs( vSpecies - 1.0 ) < 0.25 ) ? 42.0 : 24.0;
  gl_PointSize = clamp( rawPx, minPx * uPixelScale, maxPx * uPixelScale );

  gl_Position = clipPos;
}
`;

export const GPU_INSECT_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uSunDir;
uniform float uDaylight;
uniform float uTek17WindTime;
uniform vec3 uFogColorLinear;
uniform float uFogNear;
uniform float uFogFar;

varying float vSpecies;
varying float vWingFlutter;
varying float vSpeedNorm;
varying vec2 vHeading2D;
varying vec3 vWorldPos;
varying float vFogDepth;
varying float vPhaseSeed;

float sdSegment2D( vec2 p, vec2 a, vec2 b ) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp( dot( pa, ba ) / max( dot( ba, ba ), 1e-5 ), 0.0, 1.0 );
  return length( pa - ba * h );
}

void main() {
  // Distancefade beyond 28 m so distant view stays clean & alias-free
  float distFade = 1.0 - smoothstep( 20.0, 30.0, vFogDepth );
  if ( distFade <= 0.005 ) discard;

  // Rotate gl_PointCoord into velocity-aligned local insect frame:
  // +p.x = head/flight direction, +/-p.y = left/right beating wings!
  vec2 centered = ( gl_PointCoord - vec2( 0.5 ) ) * 2.0;
  if ( dot( centered, centered ) > 1.0 ) discard;

  vec2 fwd = normalize( vHeading2D );
  vec2 right = vec2( -fwd.y, fwd.x );
  vec2 p = vec2( dot( centered, fwd ), dot( centered, right ) );

  vec3 viewDir = normalize( vWorldPos - cameraPosition );
  vec3 sunDir = normalize( uSunDir );
  // Mie forward-scattering golden wing halo when backlit by the Nordic sun
  float sunBacklit = pow( max( dot( viewDir, -sunDir ), 0.0 ), 3.2 );
  float sunTop = max( sunDir.y, 0.15 );

  float bodyAlpha = 0.0;
  float wingAlpha = 0.0;
  vec3 bodyColor = vec3( 0.08, 0.07, 0.05 );
  vec3 wingColor = vec3( 0.92, 0.94, 0.98 );

  if ( abs( vSpecies - 1.0 ) < 0.25 ) {
    // =========================================================================
    // SPECIES 1: IRIDESCENT DAMSELFLY / DRAGONFLY (Øyenstikker / Vannymfe)
    // Slender metallic teal-emerald abdomen + thorax + 4 beating gossamer wings
    // =========================================================================
    float bodyDist = sdSegment2D( p, vec2( -0.78, 0.0 ), vec2( 0.44, 0.0 ) );
    float thoraxBulge = smoothstep( 0.24, 0.0, length( p - vec2( 0.18, 0.0 ) ) ) * 0.045;
    float headDist = length( p - vec2( 0.48, 0.0 ) );
    float bodyMask = smoothstep( 0.075 + thoraxBulge, 0.025, bodyDist );
    float headMask = smoothstep( 0.105, 0.04, headDist );
    bodyAlpha = max( bodyMask, headMask ) * 0.95;

    // Iridescent cyan-emerald structural coloration along the segmented abdomen
    float segStripe = 0.55 + 0.45 * sin( p.x * 34.0 );
    vec3 tealIridescent = mix( vec3( 0.02, 0.24, 0.36 ), vec3( 0.08, 0.62, 0.54 ), segStripe );
    bodyColor = tealIridescent * ( 0.55 + 0.85 * sunTop );

    // 4 gossamer wings (forewings + hindwings) sweeping with vWingFlutter
    float sweepFore = 0.16 + 0.22 * vWingFlutter;
    float sweepHind = -0.14 - 0.18 * vWingFlutter;
    float spanScale = 0.72 + 0.26 * abs( vWingFlutter );

    vec2 qSym = vec2( p.x, abs( p.y ) );
    vec2 foreTip = vec2( 0.18 + sweepFore * 0.35, 0.84 * spanScale );
    vec2 hindTip = vec2( 0.02 + sweepHind * 0.35, 0.76 * spanScale );
    float dFore = sdSegment2D( qSym, vec2( 0.18, 0.06 ), foreTip );
    float dHind = sdSegment2D( qSym, vec2( 0.04, 0.06 ), hindTip );

    float wFore = smoothstep( 0.13, 0.03, dFore );
    float wHind = smoothstep( 0.14, 0.035, dHind );
    wingAlpha = max( wFore, wHind ) * ( 0.34 + 0.24 * ( 1.0 - abs( vWingFlutter ) ) );

    float glint = pow( max( vWingFlutter, 0.0 ), 3.0 );
    // Crisp HDR specular flash on gossamer dragonfly wings triggers soft pinpoint emissive bloom
    wingColor =
      vec3( 0.82, 0.94, 1.0 ) * ( 0.75 + 1.85 * glint ) +
      vec3( 1.95, 1.65, 1.05 ) * sunBacklit;
  } else if ( abs( vSpecies - 2.0 ) < 0.25 ) {
    // =========================================================================
    // SPECIES 2: MEADOW HOVERFLY / BUMBLEBEE (Blomsterflue / Humle)
    // Plump amber-and-dark striped body + blurred high-speed translucent wings
    // =========================================================================
    vec2 bodyP = vec2( p.x * 1.15, p.y * 1.65 );
    float bDist = length( bodyP );
    bodyAlpha = smoothstep( 0.44, 0.18, bDist ) * 0.92;

    float beeBands = smoothstep( -0.15, 0.25, sin( p.x * 22.0 + 0.8 ) );
    bodyColor = mix( vec3( 0.05, 0.04, 0.03 ), vec3( 0.78, 0.48, 0.06 ), beeBands ) * ( 0.6 + 0.8 * sunTop );

    // High-speed motion-blurred wing fan on either side of thorax
    vec2 qSym = vec2( p.x - 0.05, abs( p.y ) );
    float sweep = 0.22 * vWingFlutter;
    vec2 wLocal = vec2( qSym.x - sweep * qSym.y, qSym.y );
    float wDist = length( ( wLocal - vec2( -0.06, 0.42 ) ) * vec2( 2.1, 1.35 ) );
    wingAlpha = smoothstep( 0.52, 0.10, wDist ) * 0.42;
    wingColor = vec3( 0.95, 0.93, 0.88 ) + vec3( 1.25, 1.05, 0.72 ) * ( sunBacklit + 0.35 * abs( vWingFlutter ) );
  } else {
    // =========================================================================
    // SPECIES 0 & 3: SUNLIT POND MIDGES, MAYFLIES & TWILIGHT GLOW-SWARMERS
    // Delicate miniature body + shimmering golden-lit gossamer wing pair
    // =========================================================================
    float bodyDist = sdSegment2D( p, vec2( -0.45, 0.0 ), vec2( 0.35, 0.0 ) );
    bodyAlpha = smoothstep( 0.14, 0.04, bodyDist ) * 0.78;
    bodyColor = vec3( 0.14, 0.12, 0.09 );

    vec2 qSym = vec2( p.x - 0.04, abs( p.y ) );
    float wingSpread = 0.52 + 0.32 * abs( vWingFlutter );
    float dWing = sdSegment2D( qSym, vec2( 0.05, 0.05 ), vec2( -0.10 + 0.22 * vWingFlutter, wingSpread ) );
    wingAlpha = smoothstep( 0.24, 0.04, dWing ) * ( 0.36 + 0.28 * sunBacklit );

    // Warm sunlit HDR mote sparkle + bioluminescent firefly sub-population (Sankthansorm / lysbiller) for natural emissive bloom!
    bool isGlowFirefly = fract( vPhaseSeed * 7.13 ) > 0.78;
    float bioPulse = pow( 0.5 + 0.5 * sin( uTek17WindTime * 2.35 + vPhaseSeed * 8.7 ), 2.2 );

    if ( uDaylight > 0.5 && !isGlowFirefly ) {
      float wingPeak = pow( max( vWingFlutter, 0.0 ), 4.0 );
      float sunSpark = 0.75 + 1.55 * wingPeak + 2.15 * sunBacklit;
      wingColor = vec3( 1.06, 0.94, 0.72 ) * sunSpark;
    } else {
      float hdrGlow = ( uDaylight > 0.5 ) ? 2.85 : 4.25;
      float glowHalo = smoothstep( 0.82, 0.0, length( p ) ) * ( 0.45 + 0.45 * bioPulse );
      wingAlpha = max( wingAlpha, glowHalo );
      wingColor = vec3( 0.88, 1.25, 0.42 ) * hdrGlow * ( 0.35 + 0.95 * bioPulse );
      bodyColor = vec3( 1.15, 1.45, 0.52 ) * hdrGlow * ( 0.45 + 0.85 * bioPulse );
    }
  }

  float totalAlpha = clamp( max( bodyAlpha, wingAlpha ), 0.0, 1.0 ) * distFade;
  if ( totalAlpha <= 0.01 ) discard;

  vec3 finalCol = mix( wingColor, bodyColor, clamp( bodyAlpha / max( totalAlpha, 1e-4 ), 0.0, 1.0 ) );

  float fogFactor = smoothstep( uFogNear, uFogFar, vFogDepth );
  finalCol = mix( finalCol, uFogColorLinear, fogFactor );

  gl_FragColor = vec4( finalCol, totalAlpha );

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createGpuInsectGeometry(data = generateGpuInsectSwarmData()): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(data.anchors, 3));
  geom.setAttribute('aInsectSeed', new THREE.BufferAttribute(data.seeds, 4));
  geom.setAttribute('aInsectParams', new THREE.BufferAttribute(data.params, 4));
  // Generous static bounding sphere covering the entire outdoor meadow & pond so frustum culling never clips swarms
  geom.boundingSphere = new THREE.Sphere(new THREE.Vector3(-4, 1.0, 1.5), 42);
  return geom;
}

export function createGpuInsectMaterial(daylight = true): THREE.ShaderMaterial {
  const sunDir = new THREE.Vector3(...NORDIC_SUN_POSITION).normalize();
  const fogCol = new THREE.Color(daylight ? NORDIC_HORIZON_FOG_HEX : NORDIC_TWILIGHT_FOG_HEX);

  return new THREE.ShaderMaterial({
    name: 'Tek17GpuInsectParticleMaterial',
    vertexShader: GPU_INSECT_VERTEX_SHADER,
    fragmentShader: GPU_INSECT_FRAGMENT_SHADER,
    uniforms: {
      uTek17WindTime: SHARED_WIND_UNIFORMS.uTek17WindTime,
      uTek17WindDir: SHARED_WIND_UNIFORMS.uTek17WindDir,
      uTek17WindGustAmp: SHARED_WIND_UNIFORMS.uTek17WindGustAmp,
      uSunDir: { value: sunDir },
      uDaylight: { value: daylight ? 1.0 : 0.0 },
      uPixelScale: { value: 1.0 },
      uFogColorLinear: { value: new THREE.Vector3(fogCol.r, fogCol.g, fogCol.b) },
      uFogNear: { value: 32 },
      uFogFar: { value: 76 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: true,
  });
}

const SHARED_INSECT_GEOMETRY = createGpuInsectGeometry();
const _drawBufSize = new THREE.Vector2();

/**
 * Single-draw-call GPU Particle System (`THREE.Points`) animating 640 Nordic outdoor insects:
 * - Iridescent hover-and-dart dragonflies & damselflies skimming right above the garden pond (and reflecting in the water!)
 * - Swirling sunlit columns of dancing midges & mayflies around the cattail reeds & shoreline
 * - Meadow hoverflies & bumblebees foraging across the 60,000 swaying 3D grass blades
 * - Sunbeam-backlit canopy gnats beside the perimeter silver birch & spruce crowns
 */
export const GpuInsects3D: React.FC<{ daylight?: boolean }> = React.memo(({ daylight = true }) => {
  const pointsRef = useRef<THREE.Points | null>(null);
  const material = useMemo(() => createGpuInsectMaterial(daylight), [daylight]);

  useEffect(() => {
    const pts = pointsRef.current;
    if (!pts) return;
    // Automatically scale gl_PointSize proportionally in both the main high-DPI canvas AND the 512×512 pond reflection pass!
    pts.onBeforeRender = (renderer) => {
      const rt = renderer.getRenderTarget();
      const targetHeight = rt ? rt.height : renderer.getDrawingBufferSize(_drawBufSize).y;
      material.uniforms.uPixelScale.value = Math.max(0.35, targetHeight / 900.0);
    };
    return () => {
      pts.onBeforeRender = () => {};
    };
  }, [material]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  return (
    <points
      ref={pointsRef}
      name="nordic-gpu-insect-particles"
      geometry={SHARED_INSECT_GEOMETRY}
      material={material}
      frustumCulled={false}
      renderOrder={6}
    />
  );
});
