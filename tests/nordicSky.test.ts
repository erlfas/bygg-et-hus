import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  NORDIC_HORIZON_FOG_HEX,
  NORDIC_SKY_FRAGMENT_SHADER,
  NORDIC_SKY_VERTEX_SHADER,
  NORDIC_SUN_POSITION,
  NORDIC_TWILIGHT_FOG_HEX,
  createNordicSkyMaterial,
} from '../src/components/three/NordicAtmosphericSky';

describe('Nordic Atmospheric Sky, Volumetric Cloudscape & Horizon Fog Alignment', () => {
  it('configures sky dome ShaderMaterial with fog=false, BackSide, depthWrite=false, and unit sun vector', () => {
    const dayMat = createNordicSkyMaterial(true);
    const nightMat = createNordicSkyMaterial(false);

    assert.equal(dayMat.side, THREE.BackSide, 'Sky dome must render on inside of sphere (THREE.BackSide)');
    assert.equal(dayMat.depthWrite, false, 'Sky dome must disable depthWrite so all 3D geometry renders cleanly over it');
    assert.equal(dayMat.depthTest, true);
    assert.equal(dayMat.fog, false, 'Sky dome must set fog=false so scene fog never washes out the upper sky');
    assert.equal(dayMat.toneMapped, true, 'Sky dome must participate in ACESFilmicToneMapping');

    assert.equal(dayMat.uniforms.uDaylight.value, 1.0);
    assert.equal(nightMat.uniforms.uDaylight.value, 0.0);

    const sunDir = dayMat.uniforms.uSunDir.value as THREE.Vector3;
    const expectedSun = new THREE.Vector3(...NORDIC_SUN_POSITION).normalize();
    assert.ok(Math.abs(sunDir.length() - 1.0) < 1e-6, 'uSunDir must be normalized to unit length');
    assert.ok(sunDir.distanceTo(expectedSun) < 1e-6, 'Sky sun direction must match 4K shadow light [-13.5, 14.5, 10.5]');

    const expectedHorizon = new THREE.Color(NORDIC_HORIZON_FOG_HEX);
    const uHorizon = dayMat.uniforms.uHorizonLinear.value as THREE.Vector3;
    assert.ok(Math.abs(uHorizon.x - expectedHorizon.r) < 1e-6);
    assert.ok(Math.abs(uHorizon.y - expectedHorizon.g) < 1e-6);
    assert.ok(Math.abs(uHorizon.z - expectedHorizon.b) < 1e-6);

    const expectedTwilight = new THREE.Color(NORDIC_TWILIGHT_FOG_HEX);
    const uTwilight = dayMat.uniforms.uTwilightHorizonLinear.value as THREE.Vector3;
    assert.ok(Math.abs(uTwilight.x - expectedTwilight.r) < 1e-6);
    assert.ok(Math.abs(uTwilight.y - expectedTwilight.g) < 1e-6);
    assert.ok(Math.abs(uTwilight.z - expectedTwilight.b) < 1e-6);

    dayMat.dispose();
    nightMat.dispose();
  });

  it('retains Rayleigh/Mie scattering, cirrus + Beer-Lambert sunlit cumulus clouds, twilight stars & ACES output chunks', () => {
    assert.ok(NORDIC_SKY_VERTEX_SHADER.includes('varying vec3 vSkyDir;'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('projectToCloudShell'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('cirrusDensityField'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('cumulusDensityField'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('sunOpticalDepth'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('hgPhase'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('starGrid'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('#include <tonemapping_fragment>'));
    assert.ok(NORDIC_SKY_FRAGMENT_SHADER.includes('#include <colorspace_fragment>'));
  });
});
