import * as THREE from 'three';

export type VertexWindMode = 'tree' | 'shrub' | 'ribbon' | 'banner';

export interface VertexWindOptions {
  /** Physical deformation archetype: hierarchical tree, low shrub, pinned ribbon/pennant, or 4-edge-tied banner. */
  mode: VertexWindMode;
  /** Reference vertical height (for tree/shrub) or horizontal span length (for ribbon/banner) in local meters. */
  refSize?: number;
  /** Local Y (or X for ribbon) coordinate where the mesh is pinned/rooted (displacement === 0). Default: 0 */
  pinOffset?: number;
  /** Primary cantilever trunk/cushion/flag-wave amplitude in meters. Default: 0.14 */
  swayAmp?: number;
  /** Secondary branch-bobbing or cross-harmonic amplitude in meters. Default: 0.045 */
  branchAmp?: number;
  /** High-frequency 3D leaf/needle/fabric micro-flutter amplitude in meters. Default: 0.025 */
  flutterAmp?: number;
  /** Oscillation speed multiplier. Default: 1.0 */
  speed?: number;
  /** If true, attenuates outdoor wind to 0 inside the enclosed house footprint (|wx| < 4.72, |wz| < 3.62). */
  shelterIndoors?: boolean;
  /** Half-height along Y for 4-edge-tied `'banner'` mode. Default: 0.34 */
  bannerHalfHeight?: number;
}

const PREVAILING_DIR = new THREE.Vector2(0.84, 0.54).normalize();

/**
 * Shared global wind uniforms updated once per frame in `SceneCanvas` so all 75,000 grass blades,
 * 14 spruce & birch trees, shrubs, surveyor ribbons, windsocks, and banners react in phase to the
 * exact same travelling wind-gust wavefronts across the site!
 */
export const SHARED_WIND_UNIFORMS = {
  uTek17WindTime: { value: 0 },
  uTek17WindDir: { value: PREVAILING_DIR.clone() },
  uTek17WindGustAmp: { value: 1.0 },
};

/**
 * Downwind Y-rotation angle (radians) that aligns a local +X ribbon/windsock tail with `PREVAILING_DIR`.
 * In Three.js right-handed coordinates, rotating +X around +Y by `rotY` yields `(cos(rotY), 0, -sin(rotY))`.
 */
export const PREVAILING_WIND_YAW_RAD = Math.atan2(-PREVAILING_DIR.y, PREVAILING_DIR.x);

export function advanceSharedVertexWindClock(rawDeltaSec: number): void {
  const dt = Math.max(0, Math.min(rawDeltaSec, 0.05));
  SHARED_WIND_UNIFORMS.uTek17WindTime.value += dt;
}

/**
 * Curated physical vertex-wind presets for Scandinavian trees, shrubs, surveyor streamers & HMS banners.
 */
export const VERTEX_WIND_PRESETS: Record<
  | 'spruceTrunk'
  | 'spruceNeedles'
  | 'birchTrunk'
  | 'birchLeaves'
  | 'groundShrub'
  | 'terracePlanter'
  | 'stakeRibbon'
  | 'hmsWindsock'
  | 'scaffoldingBanner'
  | 'blowerDoorShroud',
  VertexWindOptions
> = {
  // 6.2 m Norwegian Spruce trunk & branches — zero flutter so bark stays solid, exact trunk+branch lock with needles
  spruceTrunk: {
    mode: 'tree',
    refSize: 6.2,
    pinOffset: 0.0,
    swayAmp: 0.14,
    branchAmp: 0.038,
    flutterAmp: 0.0,
    speed: 0.92,
  },
  // 6.2 m Norwegian Spruce needle whorls — identical trunk+branch parameters + crisp conifer needle rustle
  spruceNeedles: {
    mode: 'tree',
    refSize: 6.2,
    pinOffset: 0.0,
    swayAmp: 0.14,
    branchAmp: 0.038,
    flutterAmp: 0.022,
    speed: 0.92,
  },
  // 5.6 m Norwegian Silver Birch trunk & dark bark bands — graceful flexible sway, zero bark flutter
  birchTrunk: {
    mode: 'tree',
    refSize: 5.6,
    pinOffset: 0.0,
    swayAmp: 0.19,
    branchAmp: 0.052,
    flutterAmp: 0.0,
    speed: 1.05,
  },
  // 5.6 m Silver Birch airy leaf canopy — identical trunk+branch sway + signature trembling birch leaf flutter!
  birchLeaves: {
    mode: 'tree',
    refSize: 5.6,
    pinOffset: 0.0,
    swayAmp: 0.19,
    branchAmp: 0.052,
    flutterAmp: 0.044,
    speed: 1.05,
  },
  // Low juniper & bilberry shrubs nestled around boulders (local Y from -0.26 to +0.55)
  groundShrub: {
    mode: 'shrub',
    refSize: 0.82,
    pinOffset: -0.26,
    swayAmp: 0.048,
    branchAmp: 0.018,
    flutterAmp: 0.016,
    speed: 1.2,
    shelterIndoors: false,
  },
  // Potted & planter foliage: sways outdoors on Step 16 East Terrace while automatically sheltered indoors!
  terracePlanter: {
    mode: 'shrub',
    refSize: 0.36,
    pinOffset: -0.16,
    swayAmp: 0.028,
    branchAmp: 0.01,
    flutterAmp: 0.012,
    speed: 1.35,
    shelterIndoors: true,
  },
  // High-vis orange/red surveyor flagging-tape ribbon (`merkebånd`) tied to corner boundary stakes
  stakeRibbon: {
    mode: 'ribbon',
    refSize: 0.42,
    pinOffset: 0.0,
    swayAmp: 0.068,
    branchAmp: 0.026,
    flutterAmp: 0.012,
    speed: 1.55,
  },
  // Striped orange/white HMS site windsock / safety pennant atop TKS mast
  hmsWindsock: {
    mode: 'ribbon',
    refSize: 0.78,
    pinOffset: 0.0,
    swayAmp: 0.105,
    branchAmp: 0.038,
    flutterAmp: 0.016,
    speed: 1.35,
  },
  // 4-edge-tied HMS facade scaffolding weather-net banner billowing in gusts
  scaffoldingBanner: {
    mode: 'banner',
    refSize: 1.18,
    pinOffset: 0.0,
    swayAmp: 0.065,
    branchAmp: 0.02,
    flutterAmp: 0.008,
    speed: 1.15,
    bannerHalfHeight: 0.33,
  },
  // Pressurized 50 Pa red nylon blower-door shroud subtle aerodynamic fan ripple
  blowerDoorShroud: {
    mode: 'banner',
    refSize: 0.48,
    pinOffset: 0.0,
    swayAmp: 0.012,
    branchAmp: 0.005,
    flutterAmp: 0.004,
    speed: 2.4,
    bannerHalfHeight: 1.02,
  },
};

const WIND_MODE_ID: Record<VertexWindMode, number> = {
  tree: 0,
  shrub: 1,
  ribbon: 2,
  banner: 3,
};

const VERTEX_WIND_CACHE_KEY = 'tek17-vertex-wind-v1';

export interface PerMaterialWindUniforms {
  uTek17WindTime: THREE.IUniform<number>;
  uTek17WindDir: THREE.IUniform<THREE.Vector2>;
  uTek17WindGustAmp: THREE.IUniform<number>;
  uTek17WindMode: THREE.IUniform<number>;
  uTek17WindRefSize: THREE.IUniform<number>;
  uTek17WindPinOffset: THREE.IUniform<number>;
  uTek17WindSwayAmp: THREE.IUniform<number>;
  uTek17WindBranchAmp: THREE.IUniform<number>;
  uTek17WindFlutterAmp: THREE.IUniform<number>;
  uTek17WindSpeed: THREE.IUniform<number>;
  uTek17WindShelterIndoors: THREE.IUniform<number>;
  uTek17WindBannerHalfH: THREE.IUniform<number>;
}

const GLSL_VERTEX_WIND_PARS = /* glsl */ `
uniform float uTek17WindTime;
uniform vec2 uTek17WindDir;
uniform float uTek17WindGustAmp;
uniform float uTek17WindMode;
uniform float uTek17WindRefSize;
uniform float uTek17WindPinOffset;
uniform float uTek17WindSwayAmp;
uniform float uTek17WindBranchAmp;
uniform float uTek17WindFlutterAmp;
uniform float uTek17WindSpeed;
uniform float uTek17WindShelterIndoors;
uniform float uTek17WindBannerHalfH;

// Maps a world-space displacement vector back into local mesh space for any 3D rotation & non-uniform scale!
vec3 tek17Wind_worldVecToLocal( mat3 m, vec3 worldVec ) {
  float sx2 = max( dot( m[ 0 ], m[ 0 ] ), 1e-6 );
  float sy2 = max( dot( m[ 1 ], m[ 1 ] ), 1e-6 );
  float sz2 = max( dot( m[ 2 ], m[ 2 ] ), 1e-6 );
  return vec3(
    dot( m[ 0 ], worldVec ) / sx2,
    dot( m[ 1 ], worldVec ) / sy2,
    dot( m[ 2 ], worldVec ) / sz2
  );
}

vec3 tek17Wind_computeLocalDisplacement( vec3 localPos, mat4 worldMat ) {
  vec3 worldOrigin = ( worldMat * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec3 worldVert = ( worldMat * vec4( localPos, 1.0 ) ).xyz;

  // Optional architectural wind-shelter mask inside the enclosed house walls (|wx| < 4.72, |wz| < 3.62)
  float shelter = 1.0;
  if ( uTek17WindShelterIndoors > 0.5 ) {
    float wallSignedDist = max( abs( worldVert.x ) - 4.72, abs( worldVert.z ) - 3.62 );
    shelter = smoothstep( -0.10, 0.38, wallSignedDist );
  }
  if ( shelter < 0.001 ) {
    return vec3( 0.0 );
  }

  float t = uTek17WindTime * uTek17WindSpeed;
  // Exact same travelling gust wave vector vec2(0.38, 0.24) as InstancedGrass3D so gusts sweep coherently!
  float gustPhase = dot( worldOrigin.xz, vec2( 0.38, 0.24 ) ) - uTek17WindTime * 1.75;
  float gustMain = sin( gustPhase );
  float gustCross = sin( dot( worldOrigin.xz, vec2( -0.52, 0.61 ) ) - t * 2.15 + 1.3 );
  float gustEnvelope = ( 0.55 + 0.35 * gustMain + 0.20 * gustCross ) * uTek17WindGustAmp * shelter;

  vec3 windDir3 = vec3( uTek17WindDir.x, 0.0, uTek17WindDir.y );
  vec3 crossDir3 = vec3( -uTek17WindDir.y, 0.0, uTek17WindDir.x );
  vec3 worldDisp = vec3( 0.0 );

  if ( uTek17WindMode < 0.5 ) {
    // -------------------------------------------------------------------------
    // MODE 0: HIERARCHICAL BOTANICAL TREE (Trunk Cantilever + Branch Whip + Leaf Rustle)
    // -------------------------------------------------------------------------
    float hNorm = clamp( ( localPos.y - uTek17WindPinOffset ) / max( uTek17WindRefSize, 0.1 ), 0.0, 1.3 );
    float trunkWeight = pow( hNorm, 1.85 );

    float swayAlong = ( 0.42 + 0.58 * sin( t * 1.45 - worldOrigin.x * 0.28 - worldOrigin.z * 0.19 ) ) * gustEnvelope;
    float swayOrtho = sin( t * 1.12 + worldOrigin.z * 0.37 + 0.9 ) * 0.34 * gustEnvelope;
    vec3 trunkShift = ( windDir3 * swayAlong + crossDir3 * swayOrtho ) * ( uTek17WindSwayAmp * trunkWeight );
    // Preserve trunk arc-length vertically so tall spires never stretch
    trunkShift.y -= 0.35 * dot( trunkShift.xz, trunkShift.xz );
    worldDisp += trunkShift;

    // Secondary out-of-phase branch bobbing proportional to radial distance from trunk center
    float branchRad = clamp( length( localPos.xz ) / 1.55, 0.0, 1.25 );
    float branchMask = branchRad * smoothstep( 0.10, 0.42, hNorm );
    float branchAzimuth = dot( localPos.xz, vec2( 2.7, -3.1 ) );
    float branchWave = sin( t * 2.85 + branchAzimuth + gustPhase * 0.5 );
    worldDisp.y += branchWave * uTek17WindBranchAmp * branchMask * ( 0.6 + 0.4 * abs( gustEnvelope ) );
    worldDisp += windDir3 * ( cos( t * 2.4 + branchAzimuth ) * uTek17WindBranchAmp * 0.55 * branchMask );

    // Tertiary high-frequency 3D leaf & conifer-needle rustle
    if ( uTek17WindFlutterAmp > 0.0001 ) {
      float spatialSeed = dot( localPos, vec3( 13.7, 17.3, 11.9 ) );
      float rustleA = sin( t * 6.8 + spatialSeed );
      float rustleB = cos( t * 5.4 - spatialSeed * 0.83 );
      float rustleMask = smoothstep( 0.12, 0.55, hNorm ) * ( 0.35 + 0.65 * branchRad );
      float flutterScale = uTek17WindFlutterAmp * rustleMask * ( 0.45 + 0.75 * abs( gustEnvelope ) );
      worldDisp += ( windDir3 * rustleA + crossDir3 * rustleB + vec3( 0.0, rustleA * rustleB * 0.6, 0.0 ) ) * flutterScale;
    }
  } else if ( uTek17WindMode < 1.5 ) {
    // -------------------------------------------------------------------------
    // MODE 1: LOW SHRUB & PLANTER FOLIAGE CUSHION SWAY + LEAF RUSTLE
    // -------------------------------------------------------------------------
    float hNorm = clamp( ( localPos.y - uTek17WindPinOffset ) / max( uTek17WindRefSize, 0.08 ), 0.0, 1.3 );
    float cushionWeight = pow( hNorm, 1.45 );
    float sway = ( 0.4 + 0.6 * sin( t * 2.15 + worldOrigin.x * 0.7 ) ) * gustEnvelope;
    float crossSway = cos( t * 1.75 + worldOrigin.z * 0.8 ) * 0.35 * gustEnvelope;
    worldDisp += ( windDir3 * sway + crossDir3 * crossSway ) * ( uTek17WindSwayAmp * cushionWeight );

    if ( uTek17WindFlutterAmp > 0.0001 ) {
      float leafPhase = dot( localPos, vec3( 21.3, 25.1, 19.7 ) );
      float flutter = sin( t * 7.4 + leafPhase ) * uTek17WindFlutterAmp * cushionWeight * ( 0.5 + 0.6 * abs( gustEnvelope ) );
      worldDisp += ( windDir3 + vec3( 0.0, 0.45, 0.0 ) ) * flutter;
    }
  } else if ( uTek17WindMode < 2.5 ) {
    // -------------------------------------------------------------------------
    // MODE 2: PINNED SURVEYOR RIBBON / HMS WINDSOCK PENNANT (Pinned at local X = pinOffset)
    // -------------------------------------------------------------------------
    float spanFrac = clamp( ( localPos.x - uTek17WindPinOffset ) / max( uTek17WindRefSize, 0.05 ), 0.0, 1.2 );
    float tailGrow = pow( spanFrac, 1.32 );
    // Travelling aerodynamic flag waves propagating down the ribbon tail (+X)
    float wave1 = sin( spanFrac * 8.5 - t * 6.4 + worldOrigin.z * 0.8 );
    float wave2 = sin( spanFrac * 15.0 - t * 9.8 + localPos.y * 12.0 ) * 0.35;
    float lift = ( 0.25 * gustEnvelope - 0.12 ) * spanFrac;

    // Displace directly in local space (+Z lateral flap, +Y aerodynamic lift & ripple) so rotated ribbons stay clean!
    vec3 localRibbonDisp = vec3(
      -0.12 * tailGrow * abs( wave1 ) * uTek17WindSwayAmp,
      ( lift + ( wave1 * 0.45 + wave2 ) * uTek17WindBranchAmp ) * tailGrow,
      ( wave1 + wave2 ) * uTek17WindSwayAmp * tailGrow * ( 0.65 + 0.55 * abs( gustEnvelope ) )
    );
    return localRibbonDisp * shelter;
  } else {
    // -------------------------------------------------------------------------
    // MODE 3: 4-EDGE-TIED SCAFFOLDING BANNER / TARP / SHROUD BILLOW
    // -------------------------------------------------------------------------
    float nx = clamp( abs( localPos.x - uTek17WindPinOffset ) / max( uTek17WindRefSize, 0.05 ), 0.0, 1.0 );
    float ny = clamp( abs( localPos.y ) / max( uTek17WindBannerHalfH, 0.05 ), 0.0, 1.0 );
    // Smooth pillow envelope pinned to 0 along left/right & top/bottom tied borders
    float centerMask = ( 1.0 - nx * nx ) * ( 1.0 - 0.72 * ny * ny );
    float ripple = sin( localPos.x * 5.2 - t * 4.6 ) * 0.6 + cos( localPos.y * 7.5 - t * 5.8 ) * 0.4;
    float billowZ = ( ( 0.55 + 0.45 * gustMain ) * uTek17WindSwayAmp + ripple * uTek17WindBranchAmp ) * centerMask;
    return vec3( 0.0, ripple * uTek17WindFlutterAmp * centerMask, billowZ ) * shelter;
  }

  return tek17Wind_worldVecToLocal( mat3( worldMat ), worldDisp );
}
`;

const GLSL_VERTEX_WIND_BEGIN = /* glsl */ `
#include <begin_vertex>
mat4 tek17WindMat = modelMatrix;
#ifdef USE_BATCHING
  tek17WindMat = tek17WindMat * batchingMatrix;
#endif
#ifdef USE_INSTANCING
  tek17WindMat = tek17WindMat * instanceMatrix;
#endif
transformed += tek17Wind_computeLocalDisplacement( transformed, tek17WindMat );
`;

export function createPerMaterialWindUniforms(options: VertexWindOptions): PerMaterialWindUniforms {
  const {
    mode,
    refSize = 1.0,
    pinOffset = 0.0,
    swayAmp = 0.14,
    branchAmp = 0.045,
    flutterAmp = 0.025,
    speed = 1.0,
    shelterIndoors = false,
    bannerHalfHeight = 0.34,
  } = options;

  return {
    uTek17WindTime: SHARED_WIND_UNIFORMS.uTek17WindTime,
    uTek17WindDir: SHARED_WIND_UNIFORMS.uTek17WindDir,
    uTek17WindGustAmp: SHARED_WIND_UNIFORMS.uTek17WindGustAmp,
    uTek17WindMode: { value: WIND_MODE_ID[mode] },
    uTek17WindRefSize: { value: refSize },
    uTek17WindPinOffset: { value: pinOffset },
    uTek17WindSwayAmp: { value: swayAmp },
    uTek17WindBranchAmp: { value: branchAmp },
    uTek17WindFlutterAmp: { value: flutterAmp },
    uTek17WindSpeed: { value: speed },
    uTek17WindShelterIndoors: { value: shelterIndoors ? 1.0 : 0.0 },
    uTek17WindBannerHalfH: { value: bannerHalfHeight },
  };
}

/**
 * Patches either `ShaderLib.standard` OR `ShaderLib.depth` vertex shader in-place with GPU vertex wind!
 * Exported separately so unit tests can inspect both standard and shadow-depth compiled GLSL in Node.js.
 */
export function patchShaderWithVertexWind(
  shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string },
  uniforms: PerMaterialWindUniforms
): void {
  Object.assign(shader.uniforms, uniforms);

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${GLSL_VERTEX_WIND_PARS}`)
    .replace('#include <begin_vertex>', GLSL_VERTEX_WIND_BEGIN);
}

const depthMaterialCache = new WeakMap<THREE.Material, THREE.MeshDepthMaterial>();

/**
 * Attaches real-time GPU Vertex Wind deformation to a `THREE.MeshStandardMaterial`,
 * chaining seamlessly with `applyWorldProceduralNoise` and `applySubsurfaceScattering` (in any order!)
 * and storing the wind uniform pack so `getVertexWindDepthMaterial()` can animate 4K cast shadows in 1:1 sync!
 */
export function applyVertexWind<T extends THREE.MeshStandardMaterial>(
  material: T,
  options: VertexWindOptions
): T {
  if (material.userData?.vertexWindUniforms) {
    return material;
  }

  const uniforms = createPerMaterialWindUniforms(options);
  material.userData.vertexWind = { ...options };
  material.userData.vertexWindUniforms = uniforms;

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
    return base ? `${base}|${VERTEX_WIND_CACHE_KEY}` : VERTEX_WIND_CACHE_KEY;
  };

  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) {
      prevOnBeforeCompile(shader, renderer);
    }
    patchShaderWithVertexWind(shader, uniforms);
  };

  material.needsUpdate = true;
  return material;
}

/**
 * Returns a cached `THREE.MeshDepthMaterial` (`RGBADepthPacking`) sharing the exact same vertex-wind
 * uniforms and vertex deformation as `material`, so wind-swaying trees, shrubs, ribbons & banners cast
 * real-time swaying 4096×4096 directional shadows onto the grass, gravel pad, and building!
 */
export function getVertexWindDepthMaterial(material: THREE.Material): THREE.MeshDepthMaterial | null {
  const uniforms = material.userData?.vertexWindUniforms as PerMaterialWindUniforms | undefined;
  if (!uniforms) return null;

  const cached = depthMaterialCache.get(material);
  if (cached) return cached;

  const depthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    side: material.side,
  });
  depthMat.customProgramCacheKey = () => `${VERTEX_WIND_CACHE_KEY}-depth`;
  depthMat.onBeforeCompile = (shader) => {
    patchShaderWithVertexWind(shader, uniforms);
  };
  depthMat.needsUpdate = true;

  depthMaterialCache.set(material, depthMat);
  return depthMat;
}
