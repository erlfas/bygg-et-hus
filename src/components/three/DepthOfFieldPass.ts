import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import {
  NORDIC_POND_CENTER_X,
  NORDIC_POND_CENTER_Z,
  NORDIC_POND_WATER_Y,
  smoothstep,
} from './proceduralNoise';

export interface DepthOfFieldConfig {
  /** Effective physical lens aperture factor controlling thin-lens defocus slope (default 0.0135 — subtle f/5.6 architectural DoF). */
  aperture: number;
  /** In-focus hyperfocal comfort deadband around the focal plane where CoC stays exact 0.0 (default 0.0021). */
  inFocusDeadband: number;
  /** Maximum bokeh disc radius in normalized UV height units (0.0030 ≈ gentle ~3.2 px max radius at 1080p, never heavy). */
  maxBlurUv: number;
  /** Exponential follow-focus smoothing rate (1/sec) for silky rack-focus transitions (default 9.0). */
  focusLerpRate: number;
}

export const DEPTH_OF_FIELD_PRESETS: Readonly<{
  houseExterior: DepthOfFieldConfig;
  studioClose: DepthOfFieldConfig;
}> = {
  houseExterior: {
    aperture: 0.0126,
    inFocusDeadband: 0.00208,
    maxBlurUv: 0.0028,
    focusLerpRate: 9.0,
  },
  studioClose: {
    aperture: 0.01,
    inFocusDeadband: 0.0024,
    maxBlurUv: 0.0024,
    focusLerpRate: 10.0,
  },
};

/**
 * Converts a WebGL window-space depth buffer sample `fragCoordZ` in `[0, 1]` back into positive
 * linear view-space depth in meters (`[near .. far]`), matching `DOF_BOKEH_FRAGMENT_SHADER` 1:1.
 */
export function perspectiveDepthToLinearMetersCpu(
  fragCoordZ: number,
  near: number,
  far: number
): number {
  const clampedZ = Math.min(Math.max(fragCoordZ, 0), 1);
  const zNdc = clampedZ * 2.0 - 1.0;
  const denom = Math.max(far + near - zNdc * (far - near), 1e-6);
  return (2.0 * near * far) / denom;
}

/**
 * Evaluates normalized signed Thin-Lens Circle of Confusion (`CoC` in `[-1, +1]`):
 * - `< 0`: near-field foreground out-of-focus blur (closer than focal plane)
 * - `0`: tack-sharp focal zone (zero blur)
 * - `> 0`: far-field background out-of-focus bokeh (behind focal plane)
 */
export function evaluateThinLensCoCCpu(
  viewDepthM: number,
  focusDistanceM: number,
  config: DepthOfFieldConfig = DEPTH_OF_FIELD_PRESETS.houseExterior
): number {
  const z = Math.max(viewDepthM, 0.1);
  const fDist = Math.max(focusDistanceM, 0.35);

  const rawDefocus =
    (config.aperture * (z - fDist)) / (z * (0.45 + 0.24 * fDist));

  const absRaw = Math.abs(rawDefocus);
  if (absRaw <= config.inFocusDeadband) {
    return 0;
  }

  const sign = rawDefocus < 0 ? -1 : 1;
  const excess = absRaw - config.inFocusDeadband;
  const normalized = Math.min(excess / Math.max(config.maxBlurUv, 1e-5), 1.0);
  return sign * normalized;
}

const _pondCenter = new THREE.Vector3(
  NORDIC_POND_CENTER_X,
  NORDIC_POND_WATER_Y,
  NORDIC_POND_CENTER_Z
);
const _camForward = new THREE.Vector3();
const _toPond = new THREE.Vector3();

/**
 * Computes smart autofocus target distance (in meters) from `camera` and `orbitTarget`:
 * - Tracks `camera.position.distanceTo(orbitTarget)` across all construction steps, hotspots, bathroom & macro modes
 * - Smoothly biases focus onto the garden pond water & lanterns when standing near the pond bank looking across the water!
 */
export function computeSmartAutofocusDistance(
  camera: THREE.Camera,
  orbitTarget: THREE.Vector3 | null | undefined,
  enablePondBias = true
): number {
  const baseDist = orbitTarget
    ? camera.position.distanceTo(orbitTarget)
    : camera.position.length();
  let focusDist = Math.min(Math.max(baseDist, 0.45), 65.0);

  if (enablePondBias) {
    _toPond.subVectors(_pondCenter, camera.position);
    const pondDist = _toPond.length();
    if (pondDist > 0.6 && pondDist < 8.5) {
      camera.getWorldDirection(_camForward);
      const lookAlign = _camForward.dot(_toPond) / pondDist;
      const proximityWeight = 1 - smoothstep(4.5, 8.5, pondDist);
      const alignWeight = smoothstep(0.68, 0.9, lookAlign);
      const pondWeight = proximityWeight * alignWeight;
      focusDist = focusDist * (1 - pondWeight) + pondDist * pondWeight;
    }
  }

  return focusDist;
}

export const DOF_BOKEH_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

/**
 * 24-Tap Golden-Angle Vogel-Disk Linear HDR Bokeh Depth-of-Field Fragment Shader:
 * - Zero extra scene renders: reads hardware-resolved 32-bit `uDepthMap` directly
 * - Signed Thin-Lens Circle of Confusion (`coc in [-1..+1]`) with in-focus deadband for razor-sharp CAD edges
 * - Foreground non-bleed depth rejection prevents sharp foreground studs/workers from ghosting onto blurred backgrounds
 * - Pre-tonemap linear HDR bokeh preservation turns out-of-focus lanterns, fireflies & wave sparkles into luminous discs!
 */
export const DOF_BOKEH_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uColorMap;
uniform sampler2D uDepthMap;
uniform float uFocusDistance;
uniform float uAperture;
uniform float uInFocusDeadband;
uniform float uMaxBlurUv;
uniform float uNear;
uniform float uFar;
uniform float uAspect;
uniform vec2 uResolution;

varying vec2 vUv;

float dofLinearDepth( vec2 uv ) {
  float fragZ = texture2D( uDepthMap, uv ).x;
  float zNdc = fragZ * 2.0 - 1.0;
  return ( 2.0 * uNear * uFar ) / max( uFar + uNear - zNdc * ( uFar - uNear ), 1e-5 );
}

float dofEvalSignedCocAtFocus( float z, float fDist ) {
  float safeZ = max( z, 0.1 );
  float safeF = max( fDist, 0.35 );
  float rawDefocus = ( uAperture * ( safeZ - safeF ) ) / ( safeZ * ( 0.45 + 0.24 * safeF ) );
  float absRaw = abs( rawDefocus );
  if ( absRaw <= uInFocusDeadband ) return 0.0;
  float s = ( rawDefocus < 0.0 ) ? -1.0 : 1.0;
  return s * min( ( absRaw - uInFocusDeadband ) / max( uMaxBlurUv, 1e-5 ), 1.0 );
}

void main() {
  vec4 centerSample = texture2D( uColorMap, vUv );
  float centerDepth = dofLinearDepth( vUv );

  // 5-tap center-reticle depth autofocus lock: anchors focal plane onto the real 3D geometry in the center of the view
  // so zooming or arrow-key walking (when OrbitControls.target floats in mid-air) NEVER blurs the subject being inspected!
  float dC = dofLinearDepth( vec2( 0.5, 0.5 ) );
  float dL = dofLinearDepth( vec2( 0.44, 0.5 ) );
  float dR = dofLinearDepth( vec2( 0.56, 0.5 ) );
  float dU = dofLinearDepth( vec2( 0.5, 0.56 ) );
  float dD = dofLinearDepth( vec2( 0.5, 0.44 ) );
  float reticleDepth = min( dC, min( min( dL, dR ), min( dU, dD ) ) );
  float reticleValid = 1.0 - smoothstep( 34.0, 52.0, reticleDepth );
  float effectiveFocus = mix( uFocusDistance, clamp( reticleDepth, 0.55, 38.0 ), reticleValid * 0.82 );

  float centerCoc = dofEvalSignedCocAtFocus( centerDepth, effectiveFocus );

  // 4-tap cardinal neighborhood probe so blurred near-field foreground blades smoothly overlap sharp background edges
  vec2 aspectScale = vec2( 1.0 / max( uAspect, 0.1 ), 1.0 );
  vec2 probeStep = aspectScale * ( uMaxBlurUv * 0.55 );
  float cN = dofEvalSignedCocAtFocus( dofLinearDepth( clamp( vUv + vec2( 0.0, probeStep.y ), vec2( 0.001 ), vec2( 0.999 ) ) ), effectiveFocus );
  float cS = dofEvalSignedCocAtFocus( dofLinearDepth( clamp( vUv - vec2( 0.0, probeStep.y ), vec2( 0.001 ), vec2( 0.999 ) ) ), effectiveFocus );
  float cE = dofEvalSignedCocAtFocus( dofLinearDepth( clamp( vUv + vec2( probeStep.x, 0.0 ), vec2( 0.001 ), vec2( 0.999 ) ) ), effectiveFocus );
  float cW = dofEvalSignedCocAtFocus( dofLinearDepth( clamp( vUv - vec2( probeStep.x, 0.0 ), vec2( 0.001 ), vec2( 0.999 ) ) ), effectiveFocus );
  float nearBleedCoc = max( 0.0, -min( min( cN, cS ), min( cE, cW ) ) ) * 0.72;

  float gatherNorm = max( abs( centerCoc ), nearBleedCoc );
  float gatherRadiusUv = gatherNorm * uMaxBlurUv;

  // Fast early-out on tack-sharp focal plane pixels (preserves 100% native sharpness & cuts fragment cost!)
  if ( gatherRadiusUv * uResolution.y < 0.45 ) {
    gl_FragColor = centerSample;
    return;
  }

  vec3 accumHdr = centerSample.rgb;
  float totalWeight = 1.0;

  // 24-tap Golden-Angle Spiral (Vogel Disk, golden angle = 2.39996323 rad) for uniform circular aperture bokeh
  const int NUM_TAPS = 24;
  for ( int i = 0; i < NUM_TAPS; i ++ ) {
    float fi = float( i );
    float rNorm = sqrt( ( fi + 0.5 ) / float( NUM_TAPS ) );
    float theta = fi * 2.39996323;
    vec2 diskDir = vec2( cos( theta ), sin( theta ) );

    vec2 tapOffsetUv = diskDir * ( rNorm * gatherRadiusUv ) * aspectScale;
    vec2 tapUv = clamp( vUv + tapOffsetUv, vec2( 0.001 ), vec2( 0.999 ) );

    vec3 tapHdr = min( texture2D( uColorMap, tapUv ).rgb, vec3( 20.0 ) );
    float tapDepth = dofLinearDepth( tapUv );
    float tapCoc = dofEvalSignedCocAtFocus( tapDepth, effectiveFocus );
    float tapAbsCoc = abs( tapCoc );

    // Reject sharp closer foreground pixels so in-focus studs/workers never bleed halos onto blurred backgrounds!
    float reqNorm = rNorm * gatherNorm;
    float fgAllowed = smoothstep( reqNorm - 0.16, reqNorm + 0.12, tapAbsCoc );
    float isCloser = smoothstep( 0.04, 0.24, centerDepth - tapDepth );
    float depthWeight = mix( 1.0, fgAllowed, isCloser );

    // Smooth circular aperture edge & subtle HDR bokeh highlight energy boost
    float bokehBoost = 1.0 + 0.22 * clamp( max( tapHdr.r, max( tapHdr.g, tapHdr.b ) ) - 1.2, 0.0, 4.0 ) * tapAbsCoc;
    float w = depthWeight * bokehBoost;

    accumHdr += tapHdr * w;
    totalWeight += w;
  }

  gl_FragColor = vec4( accumHdr / max( totalWeight, 1e-4 ), centerSample.a );
}
`;

export function createDepthOfFieldBokehMaterial(
  config: DepthOfFieldConfig = DEPTH_OF_FIELD_PRESETS.houseExterior
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'Tek17HdrVogelBokehDoFMaterial',
    uniforms: {
      uColorMap: { value: null },
      uDepthMap: { value: null },
      uFocusDistance: { value: 6.0 },
      uAperture: { value: config.aperture },
      uInFocusDeadband: { value: config.inFocusDeadband },
      uMaxBlurUv: { value: config.maxBlurUv },
      uNear: { value: 0.05 },
      uFar: { value: 260.0 },
      uAspect: { value: 16 / 9 },
      uResolution: { value: new THREE.Vector2(1920, 1080) },
    },
    vertexShader: DOF_BOKEH_VERTEX_SHADER,
    fragmentShader: DOF_BOKEH_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  });
}

/**
 * Custom Three.js `EffectComposer` Pass executing Linear HDR Golden-Angle Vogel-Disk Bokeh Depth-of-Field
 * using the hardware-resolved `DepthTexture` from the primary 4× MSAA HDR scene render target!
 */
export class DepthOfFieldBokehPass extends Pass {
  public material: THREE.ShaderMaterial;
  public depthTexture: THREE.DepthTexture | null;
  public camera: THREE.Camera;
  private fsQuad: FullScreenQuad;

  constructor(
    camera: THREE.Camera,
    depthTexture: THREE.DepthTexture | null,
    config: DepthOfFieldConfig = DEPTH_OF_FIELD_PRESETS.houseExterior
  ) {
    super();
    this.camera = camera;
    this.depthTexture = depthTexture;
    this.material = createDepthOfFieldBokehMaterial(config);
    this.fsQuad = new FullScreenQuad(this.material);
    this.needsSwap = true;
  }

  public updateFocusAndConfig(focusDistanceM: number, config: DepthOfFieldConfig): void {
    this.material.uniforms.uFocusDistance.value = focusDistanceM;
    this.material.uniforms.uAperture.value = config.aperture;
    this.material.uniforms.uInFocusDeadband.value = config.inFocusDeadband;
    this.material.uniforms.uMaxBlurUv.value = config.maxBlurUv;
  }

  public override setSize(width: number, height: number): void {
    const safeH = Math.max(1, height);
    this.material.uniforms.uResolution.value.set(Math.max(1, width), safeH);
    this.material.uniforms.uAspect.value = Math.max(1, width) / safeH;
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    this.material.uniforms.uColorMap.value = readBuffer.texture;
    this.material.uniforms.uDepthMap.value = this.depthTexture;

    if (this.camera instanceof THREE.PerspectiveCamera) {
      this.material.uniforms.uNear.value = this.camera.near;
      this.material.uniforms.uFar.value = this.camera.far;
    }

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
      this.fsQuad.render(renderer);
    }
  }

  public dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}
