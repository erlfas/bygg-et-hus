import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  DEPTH_OF_FIELD_PRESETS,
  DOF_BOKEH_FRAGMENT_SHADER,
  DepthOfFieldBokehPass,
  computeSmartAutofocusDistance,
  createDepthOfFieldBokehMaterial,
  evaluateThinLensCoCCpu,
  perspectiveDepthToLinearMetersCpu,
} from '../src/components/three/DepthOfFieldPass';
import { NORDIC_POND_CAMERA_PRESET } from '../src/components/three/NordicGardenPond3D';
import {
  NORDIC_POND_CENTER_X,
  NORDIC_POND_CENTER_Z,
  NORDIC_POND_WATER_Y,
} from '../src/components/three/proceduralNoise';

describe('Linear HDR Thin-Lens Vogel-Disk Bokeh Depth-of-Field Pipeline', () => {
  it('linearizes perspective hardware DepthTexture values [0..1] back to exact view-space meters', () => {
    const near = 0.05;
    const far = 260.0;
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, near, far);
    cam.updateProjectionMatrix();

    for (const depthM of [0.05, 0.4, 1.5, 3.1, 5.2, 16.8, 65.0, 260.0]) {
      const clip = new THREE.Vector4(0, 0, -depthM, 1).applyMatrix4(cam.projectionMatrix);
      const zNdc = clip.z / clip.w;
      const fragCoordZ = zNdc * 0.5 + 0.5;
      const recovered = perspectiveDepthToLinearMetersCpu(fragCoordZ, near, far);
      assert.ok(
        Math.abs(recovered - depthM) < 1e-5 * depthM + 1e-6,
        `Depth linearization mismatch at ${depthM} m: recovered ${recovered} m`
      );
    }
  });

  it('keeps whole-house & mid-range worker views tack-sharp with subtle, non-intrusive background & macro bokeh', () => {
    const cfg = DEPTH_OF_FIELD_PRESETS.houseExterior;
    assert.ok(cfg.maxBlurUv <= 0.0035, 'Max blur radius must stay subtle (<= ~3.5 px at 1080p) and never smear the scene');

    // 1. Whole-house construction overview (focus = 16.8 m): entire 10.5..32 m building lot & perimeter trees stay 100% sharp (CoC = 0)
    assert.equal(evaluateThinLensCoCCpu(10.5, 16.8, cfg), 0);
    assert.equal(evaluateThinLensCoCCpu(16.8, 16.8, cfg), 0);
    assert.equal(evaluateThinLensCoCCpu(32.0, 16.8, cfg), 0);
    assert.ok(evaluateThinLensCoCCpu(70.0, 16.8, cfg) > 0.01, 'Far distant mountain ridges behind house soften very gently');
    assert.ok(evaluateThinLensCoCCpu(2.0, 16.8, cfg) < -0.5, 'Extreme close foreground (< 2 m) softens with negative CoC');

    // 2. Mid-range worker inspection (focus = 7.5 m): worker, excavation pit & nearby props (5.5..11.8 m) stay 100% sharp!
    assert.equal(evaluateThinLensCoCCpu(5.5, 7.5, cfg), 0);
    assert.equal(evaluateThinLensCoCCpu(7.5, 7.5, cfg), 0);
    assert.equal(evaluateThinLensCoCCpu(11.8, 7.5, cfg), 0);

    // 3. Pond scenic view (focus = 5.4 m): entire pond basin (4.4..7.2 m) is tack-sharp while extreme near grass & distant hills soften gently
    assert.equal(evaluateThinLensCoCCpu(4.4, 5.4, cfg), 0);
    assert.equal(evaluateThinLensCoCCpu(5.4, 5.4, cfg), 0);
    assert.equal(evaluateThinLensCoCCpu(7.2, 5.4, cfg), 0);
    assert.ok(evaluateThinLensCoCCpu(1.4, 5.4, cfg) < -0.7, 'Very close foreground meadow grass gets subtle foreground bokeh');
    assert.ok(evaluateThinLensCoCCpu(35.0, 5.4, cfg) > 0.7, 'Distant hills behind pond get gentle background bokeh');

    // 4. Hotspot macro zoom (focus = 2.8 m): structural joint stays sharp while distant background separates cleanly
    assert.equal(evaluateThinLensCoCCpu(2.8, 2.8, cfg), 0);
    assert.ok(evaluateThinLensCoCCpu(8.5, 2.8, cfg) > 0.7, 'Background behind zoomed macro hotspot softens cleanly');
  });

  it('tracks OrbitControls target and smoothly biases autofocus onto the pond when viewing from the pond bank', () => {
    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 260);

    // 1. At Pond Camera Preset, autofocus biases closer than raw orbit target toward actual pond center (~5.2 m)
    cam.position.set(...NORDIC_POND_CAMERA_PRESET.pos);
    const pondTarget = new THREE.Vector3(...NORDIC_POND_CAMERA_PRESET.target);
    cam.lookAt(pondTarget);
    cam.updateMatrixWorld();

    const rawOrbitDist = cam.position.distanceTo(pondTarget);
    const actualPondDist = cam.position.distanceTo(
      new THREE.Vector3(NORDIC_POND_CENTER_X, NORDIC_POND_WATER_Y, NORDIC_POND_CENTER_Z)
    );
    const smartPondFocus = computeSmartAutofocusDistance(cam, pondTarget, true);
    assert.ok(
      smartPondFocus < rawOrbitDist - 0.5 && Math.abs(smartPondFocus - actualPondDist) < 1.2,
      `Expected pond-biased autofocus near ${actualPondDist.toFixed(2)} m (raw=${rawOrbitDist.toFixed(2)} m), got ${smartPondFocus.toFixed(2)} m`
    );

    // 2. At standard House Overview camera, autofocus matches exact OrbitControls target distance
    cam.position.set(11.4, 6.8, 11.6);
    const houseTarget = new THREE.Vector3(0.1, -0.35, 1.1);
    cam.lookAt(houseTarget);
    cam.updateMatrixWorld();
    const houseFocus = computeSmartAutofocusDistance(cam, houseTarget, true);
    assert.ok(Math.abs(houseFocus - cam.position.distanceTo(houseTarget)) < 1e-5);
  });

  it('configures 24-tap Golden-Angle Vogel-Disk shader with foreground non-bleed depth rejection', () => {
    const mat = createDepthOfFieldBokehMaterial();
    assert.ok('uColorMap' in mat.uniforms);
    assert.ok('uDepthMap' in mat.uniforms);
    assert.ok('uFocusDistance' in mat.uniforms);
    assert.ok(DOF_BOKEH_FRAGMENT_SHADER.includes('2.39996323'), 'Must sample Golden-Angle Vogel spiral');
    assert.ok(DOF_BOKEH_FRAGMENT_SHADER.includes('fgAllowed'), 'Must reject sharp foreground bleed onto blurred background');
    assert.ok(DOF_BOKEH_FRAGMENT_SHADER.includes('reticleDepth'), 'Must lock focus to 5-tap center-screen hardware depth surface');
    mat.dispose();

    const cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 260);
    const pass = new DepthOfFieldBokehPass(cam, null);
    assert.equal(pass.needsSwap, true);
    pass.setSize(1600, 900);
    assert.ok(Math.abs(pass.material.uniforms.uAspect.value - 16 / 9) < 1e-6);
    pass.updateFocusAndConfig(4.75, DEPTH_OF_FIELD_PRESETS.studioClose);
    assert.equal(pass.material.uniforms.uFocusDistance.value, 4.75);
    assert.equal(pass.material.uniforms.uAperture.value, DEPTH_OF_FIELD_PRESETS.studioClose.aperture);
    pass.dispose();
  });
});
