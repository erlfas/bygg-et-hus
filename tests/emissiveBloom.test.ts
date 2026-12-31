import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  EMISSIVE_BLOOM_PRESETS,
  SOFT_KNEE_BLOOM_HIGHPASS_FRAGMENT_SHADER,
  createSoftKneeHighPassMaterial,
  evaluateSoftKneeBloomExtractionCpu,
} from '../src/components/three/EmissiveBloomPostProcessing';

describe('16-bit HalfFloat Linear HDR Soft-Knee Emissive Bloom Pipeline', () => {
  it('excludes sunlit diffuse white surfaces (EPS boards, white trim & clouds) from blooming', () => {
    const { threshold, knee } = EMISSIVE_BLOOM_PRESETS.daylight;
    // Sunlit white EPS / white window trim / bright cumulus clouds sit around linear HDR ~0.95..1.12
    for (const lum of [0.0, 0.5, 0.92, 1.05, 1.12]) {
      const out = evaluateSoftKneeBloomExtractionCpu([lum, lum, lum], threshold, knee);
      assert.deepEqual(
        out,
        [0, 0, 0],
        `Non-emissive diffuse white surface at linear HDR ${lum} must produce zero bloom washout`
      );
    }
  });

  it('extracts balanced HDR bloom across saturated red, emerald, cyan, and warm 2700K amber emissives', () => {
    const redBloom = evaluateSoftKneeBloomExtractionCpu([3.8, 0.22, 0.22]);
    const greenBloom = evaluateSoftKneeBloomExtractionCpu([0.25, 3.8, 0.45]);
    const cyanBloom = evaluateSoftKneeBloomExtractionCpu([0.2, 2.1, 3.5]);
    const amberLanternBloom = evaluateSoftKneeBloomExtractionCpu([4.4, 2.8, 0.85]);

    assert.ok(redBloom[0] > 2.2, `Red HDR LED must bloom strongly via max-channel extraction, got ${redBloom[0]}`);
    assert.ok(Math.abs(redBloom[0] - greenBloom[1]) < 1e-6, 'Equal-intensity red and green LEDs must extract equally');
    assert.ok(cyanBloom[2] > 1.9, `Cyan HDR LED must bloom strongly, got ${cyanBloom[2]}`);
    assert.ok(
      amberLanternBloom[0] > 2.8 && amberLanternBloom[1] > 1.7,
      'Warm 2700K pond bollard lantern must extract rich golden-amber bloom'
    );
  });

  it('transitions smoothly across the quadratic soft knee and clamps extreme sub-pixel specular fireflies', () => {
    const { threshold, knee, maxHdrClamp } = EMISSIVE_BLOOM_PRESETS.daylight;
    let prev = 0;
    for (let s = 0; s <= 40; s++) {
      const v = threshold - knee + (s / 40) * (knee * 3.0);
      const [er] = evaluateSoftKneeBloomExtractionCpu([v, v * 0.8, v * 0.4], threshold, knee, maxHdrClamp);
      assert.ok(er >= prev - 1e-7, `Soft-knee extraction must be monotonically non-decreasing (${er} < ${prev})`);
      prev = er;
    }
    assert.ok(prev > 0.65, 'Above threshold + knee, extracted HDR excess must ramp smoothly upward');

    // Extreme specular firefly clamp
    const clampedA = evaluateSoftKneeBloomExtractionCpu([180, 180, 180], threshold, knee, maxHdrClamp);
    const clampedB = evaluateSoftKneeBloomExtractionCpu([900, 900, 900], threshold, knee, maxHdrClamp);
    assert.deepEqual(clampedA, clampedB, 'Sub-pixel HDR spikes above maxHdrClamp must clamp identically');
    assert.ok(clampedA[0] <= maxHdrClamp, `Extracted bloom ${clampedA[0]} must never exceed maxHdrClamp=${maxHdrClamp}`);
  });

  it('binds UnrealBloomPass-compatible high-pass uniforms and configures HDR emissive scene materials > threshold', () => {
    const mat = createSoftKneeHighPassMaterial();
    assert.ok('tDiffuse' in mat.uniforms, 'Must expose tDiffuse for UnrealBloomPass.render()');
    assert.equal(mat.uniforms.luminosityThreshold.value, EMISSIVE_BLOOM_PRESETS.daylight.threshold);
    assert.equal(mat.uniforms.smoothWidth.value, EMISSIVE_BLOOM_PRESETS.daylight.knee);
    assert.equal(mat.uniforms.uMaxHdrClamp.value, EMISSIVE_BLOOM_PRESETS.daylight.maxHdrClamp);
    assert.ok(SOFT_KNEE_BLOOM_HIGHPASS_FRAGMENT_SHADER.includes('max( hdr.r, max( hdr.g, hdr.b ) )'));
    mat.dispose();

    // Verify HDR emissive intensities in materials.ts, NordicGardenPond3D.tsx & SiteProps3D.tsx exceed bloom threshold
    const candidateRoot = process.cwd();
    const materialsSrc = fs.readFileSync(path.join(candidateRoot, 'src/components/three/materials.ts'), 'utf8');
    const pondSrc = fs.readFileSync(path.join(candidateRoot, 'src/components/three/NordicGardenPond3D.tsx'), 'utf8');
    const sceneSrc = fs.readFileSync(path.join(candidateRoot, 'src/components/three/SceneCanvas.tsx'), 'utf8');

    assert.ok(materialsSrc.includes('emissiveIntensity: 3.8'), 'warmLed / redLed must use HDR emissiveIntensity > threshold');
    assert.ok(materialsSrc.includes('emissiveIntensity: 4.0'), 'fireGlow must use HDR emissiveIntensity > threshold');
    assert.ok(pondSrc.includes('lanternFilament'), 'Pond bollard lanterns must provide HDR emissive filament');
    assert.ok(sceneSrc.includes('<EmissiveBloomPostProcessing'), 'SceneCanvas must mount EmissiveBloomPostProcessing');
  });
});
