import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
import {
  DEPTH_OF_FIELD_PRESETS,
  DepthOfFieldBokehPass,
  computeSmartAutofocusDistance,
} from './DepthOfFieldPass';

export interface EmissiveBloomConfig {
  /** Linear HDR max-channel threshold above which emissive & specular highlights bloom (default 1.48). */
  threshold: number;
  /** Smooth quadratic soft-knee transition width around `threshold` (default 0.34). */
  knee: number;
  /** Additive multi-mip bloom composite intensity (default 0.48 in daylight, 0.62 in evening/studio). */
  strength: number;
  /** Mip spread radius in [0, 1] across the 5 Gaussian blur octaves (default 0.42). */
  radius: number;
  /** Anti-firefly HDR clamp preventing sub-pixel specular spikes from blowing out the frame (default 18.0). */
  maxHdrClamp: number;
}

export const EMISSIVE_BLOOM_PRESETS: Readonly<{
  daylight: EmissiveBloomConfig;
  studioOrTwilight: EmissiveBloomConfig;
}> = {
  daylight: {
    threshold: 1.48,
    knee: 0.34,
    strength: 0.48,
    radius: 0.42,
    maxHdrClamp: 18.0,
  },
  studioOrTwilight: {
    threshold: 1.38,
    knee: 0.34,
    strength: 0.62,
    radius: 0.46,
    maxHdrClamp: 18.0,
  },
};

/**
 * Deterministic CPU mirror of our Jiminez Max-Channel Soft-Knee HDR Bloom Extraction shader:
 * - Uses `br = max(r, g, b)` instead of Rec.709 luminance so saturated red, amber, green & cyan LEDs bloom equally
 * - Guarantees 0.000 bloom on sunlit diffuse white surfaces (`br <= threshold - knee = 1.14`, e.g. white EPS & clouds)
 * - Subtracts threshold smoothly via a C1 quadratic knee so moving insects & wave glints never flicker!
 */
export function evaluateSoftKneeBloomExtractionCpu(
  rgb: readonly [number, number, number],
  threshold = EMISSIVE_BLOOM_PRESETS.daylight.threshold,
  knee = EMISSIVE_BLOOM_PRESETS.daylight.knee,
  maxHdrClamp = EMISSIVE_BLOOM_PRESETS.daylight.maxHdrClamp
): [number, number, number] {
  const r = Math.min(Math.max(0, rgb[0]), maxHdrClamp);
  const g = Math.min(Math.max(0, rgb[1]), maxHdrClamp);
  const b = Math.min(Math.max(0, rgb[2]), maxHdrClamp);

  const br = Math.max(r, g, b);
  if (br <= 1e-6) return [0, 0, 0];

  const k = Math.max(knee, 1e-4);
  const softRaw = Math.min(Math.max(br - threshold + k, 0), 2 * k);
  const soft = (softRaw * softRaw) / (4 * k);
  const contribution = Math.max(soft, br - threshold) / br;

  if (contribution <= 0) return [0, 0, 0];
  return [r * contribution, g * contribution, b * contribution];
}

export const SOFT_KNEE_BLOOM_HIGHPASS_VERTEX_SHADER = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;

export const SOFT_KNEE_BLOOM_HIGHPASS_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
uniform float uMaxHdrClamp;

varying vec2 vUv;

void main() {
  vec4 texel = texture2D( tDiffuse, vUv );
  vec3 hdr = clamp( texel.rgb, vec3( 0.0 ), vec3( uMaxHdrClamp ) );
  float br = max( hdr.r, max( hdr.g, hdr.b ) );

  float k = max( smoothWidth, 0.0001 );
  float soft = clamp( br - luminosityThreshold + k, 0.0, 2.0 * k );
  soft = ( soft * soft ) / ( 4.0 * k );

  float contrib = max( soft, br - luminosityThreshold ) / max( br, 0.0001 );
  contrib = max( contrib, 0.0 );

  gl_FragColor = vec4( hdr * contrib, 1.0 );
}
`;

export function createSoftKneeHighPassMaterial(
  threshold = EMISSIVE_BLOOM_PRESETS.daylight.threshold,
  knee = EMISSIVE_BLOOM_PRESETS.daylight.knee,
  maxHdrClamp = EMISSIVE_BLOOM_PRESETS.daylight.maxHdrClamp
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'Tek17SoftKneeEmissiveBloomHighPass',
    uniforms: {
      tDiffuse: { value: null },
      luminosityThreshold: { value: threshold },
      smoothWidth: { value: knee },
      uMaxHdrClamp: { value: maxHdrClamp },
    },
    vertexShader: SOFT_KNEE_BLOOM_HIGHPASS_VERTEX_SHADER,
    fragmentShader: SOFT_KNEE_BLOOM_HIGHPASS_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  });
}

/**
 * Renders `(scene, camera)` into a dedicated 4× MSAA `HalfFloatType` FBO with hardware-resolved
 * `DepthTexture` (`THREE.FloatType`), then seeds `EffectComposer`'s single-sample `readBuffer` with
 * the resolved linear HDR color so neither `UnrealBloomPass` nor `DepthOfFieldBokehPass` ever mutates
 * or invalidates the multisampled scene/depth target!
 */
class MsaaSceneWithDepthCapturePass extends Pass {
  public scene: THREE.Scene;
  public camera: THREE.Camera;
  public msaaTarget: THREE.WebGLRenderTarget;
  private copyMaterial: THREE.ShaderMaterial;
  private fsQuad: FullScreenQuad;

  constructor(scene: THREE.Scene, camera: THREE.Camera, msaaTarget: THREE.WebGLRenderTarget) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.msaaTarget = msaaTarget;
    this.needsSwap = false;

    this.copyMaterial = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms),
      vertexShader: CopyShader.vertexShader,
      fragmentShader: CopyShader.fragmentShader,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.fsQuad = new FullScreenQuad(this.copyMaterial);
  }

  public override setSize(width: number, height: number): void {
    this.msaaTarget.setSize(Math.max(2, width), Math.max(2, height));
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    const oldAutoClear = renderer.autoClear;
    renderer.autoClear = false;

    // 1. Render 3D scene into 4× MSAA HalfFloat target (hardware-resolves both HDR color & 32-bit float DepthTexture!)
    renderer.setRenderTarget(this.msaaTarget);
    renderer.clear(true, true, false);
    renderer.render(this.scene, this.camera);

    // 2. Copy resolved linear HDR color into single-sample composer readBuffer for fast 2D post-processing
    this.copyMaterial.uniforms.tDiffuse.value = this.msaaTarget.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clear(true, false, false);
    this.fsQuad.render(renderer);

    renderer.autoClear = oldAutoClear;
  }

  public dispose(): void {
    this.copyMaterial.dispose();
    this.fsQuad.dispose();
    if (this.msaaTarget.depthTexture) {
      this.msaaTarget.depthTexture.dispose();
    }
    this.msaaTarget.dispose();
  }
}

export interface EmissiveBloomPostProcessingProps {
  daylight?: boolean;
  mode?: 'house' | 'bathroom' | 'floorsim' | 'macro';
}

/**
 * Unified 16-bit HalfFloat Linear HDR + 4× WebGL2 MSAA Post-Processing Pipeline:
 * 1. `MsaaSceneWithDepthCapturePass` (4× MSAA Linear HDR color + hardware-resolved 32-bit `DepthTexture`)
 * 2. `UnrealBloomPass` (Jiminez Max-Channel Soft-Knee HDR Emissive Bloom)
 * 3. `DepthOfFieldBokehPass` (24-Tap Golden-Angle Vogel-Disk Linear HDR Thin-Lens Bokeh with Smart Autofocus)
 * 4. `OutputPass` (`ACESFilmicToneMapping` + `sRGB`)
 */
export const EmissiveBloomPostProcessing: React.FC<EmissiveBloomPostProcessingProps> = React.memo(
  ({ daylight = true, mode = 'house' }) => {
    const { gl, scene, camera, size } = useThree();
    const bloomPreset =
      daylight && mode === 'house'
        ? EMISSIVE_BLOOM_PRESETS.daylight
        : EMISSIVE_BLOOM_PRESETS.studioOrTwilight;
    const dofPreset =
      mode === 'house' ? DEPTH_OF_FIELD_PRESETS.houseExterior : DEPTH_OF_FIELD_PRESETS.studioClose;

    const smoothedFocusRef = useRef<number | null>(null);

    const pipeline = useMemo(() => {
      const pixelRatio = gl.getPixelRatio();
      const width = Math.max(2, Math.floor(size.width * pixelRatio));
      const height = Math.max(2, Math.floor(size.height * pixelRatio));
      const samples = gl.capabilities.isWebGL2 ? Math.min(4, gl.capabilities.maxSamples) : 0;

      const depthTexture = new THREE.DepthTexture(width, height, THREE.FloatType);
      depthTexture.minFilter = THREE.NearestFilter;
      depthTexture.magFilter = THREE.NearestFilter;
      depthTexture.name = 'Tek17SceneHardwareDepthTexture';

      const msaaSceneTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        colorSpace: THREE.LinearSRGBColorSpace,
        depthBuffer: true,
        stencilBuffer: false,
        depthTexture,
        samples,
      });
      msaaSceneTarget.resolveDepthBuffer = true;
      msaaSceneTarget.texture.name = 'Tek17MsaaSceneHdrColor';

      // Lightweight single-sample HalfFloat ping-pong targets for 2D post-processing passes
      const postPingPongTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        colorSpace: THREE.LinearSRGBColorSpace,
        depthBuffer: false,
        stencilBuffer: false,
        samples: 0,
      });

      const composer = new EffectComposer(gl, postPingPongTarget);
      const sceneCapturePass = new MsaaSceneWithDepthCapturePass(scene, camera, msaaSceneTarget);

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(2, size.width), Math.max(2, size.height)),
        bloomPreset.strength,
        bloomPreset.radius,
        bloomPreset.threshold
      );

      const softKneeMat = createSoftKneeHighPassMaterial(
        bloomPreset.threshold,
        bloomPreset.knee,
        bloomPreset.maxHdrClamp
      );
      bloomPass.materialHighPassFilter.dispose();
      bloomPass.materialHighPassFilter = softKneeMat;
      bloomPass.highPassUniforms = softKneeMat.uniforms;

      const dofPass = new DepthOfFieldBokehPass(camera, depthTexture, dofPreset);
      const outputPass = new OutputPass();

      composer.addPass(sceneCapturePass);
      composer.addPass(bloomPass);
      composer.addPass(dofPass);
      composer.addPass(outputPass);

      return {
        composer,
        sceneCapturePass,
        bloomPass,
        softKneeMat,
        dofPass,
        outputPass,
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gl]);

    useEffect(() => {
      const { bloomPass, softKneeMat } = pipeline;
      bloomPass.threshold = bloomPreset.threshold;
      bloomPass.strength = bloomPreset.strength;
      bloomPass.radius = bloomPreset.radius;
      softKneeMat.uniforms.luminosityThreshold.value = bloomPreset.threshold;
      softKneeMat.uniforms.smoothWidth.value = bloomPreset.knee;
      softKneeMat.uniforms.uMaxHdrClamp.value = bloomPreset.maxHdrClamp;
    }, [pipeline, bloomPreset]);

    useEffect(() => {
      const dpr = gl.getPixelRatio();
      pipeline.composer.setPixelRatio(dpr);
      pipeline.composer.setSize(Math.max(2, size.width), Math.max(2, size.height));
    }, [gl, pipeline, size.width, size.height]);

    useEffect(() => {
      return () => {
        pipeline.sceneCapturePass.dispose();
        pipeline.bloomPass.dispose();
        pipeline.dofPass.dispose();
        pipeline.outputPass.dispose();
        pipeline.composer.dispose();
      };
    }, [pipeline]);

    // Priority 1 runs after all scene, wind, sky, pond planar reflection & Html overlay hooks
    useFrame((state, rawDelta) => {
      const dt = Math.min(Math.max(rawDelta, 0), 0.1);
      const controls = state.controls as { target?: THREE.Vector3 } | null;
      const goalFocus = computeSmartAutofocusDistance(
        camera,
        controls?.target ?? null,
        mode === 'house' && daylight
      );

      if (smoothedFocusRef.current === null) {
        smoothedFocusRef.current = goalFocus;
      } else {
        const alpha = 1 - Math.exp(-dofPreset.focusLerpRate * dt);
        smoothedFocusRef.current += (goalFocus - smoothedFocusRef.current) * alpha;
      }

      pipeline.sceneCapturePass.scene = scene;
      pipeline.sceneCapturePass.camera = camera;
      pipeline.dofPass.camera = camera;
      pipeline.dofPass.updateFocusAndConfig(smoothedFocusRef.current, dofPreset);
      pipeline.composer.render(dt);
    }, 1);

    return null;
  }
);
