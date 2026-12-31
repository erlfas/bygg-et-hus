import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  KEYBOARD_MIN_EYE_CLEARANCE_M,
  KEYBOARD_WORLD_MAX_RADIUS,
  KeyboardWalkVelocityState,
  getNordicWalkSurfaceY,
  stepKeyboardWalkCamera,
} from '../src/components/three/keyboardWalkNavigation';
import { NORDIC_POND_CAMERA_PRESET } from '../src/components/three/NordicGardenPond3D';
import {
  NORDIC_POND_CENTER_X,
  NORDIC_POND_CENTER_Z,
  NORDIC_POND_WATER_Y,
} from '../src/components/three/proceduralNoise';

describe('Keyboard Arrow-Key 3D Scenery Walking Navigation', () => {
  it('walks forward and backward along horizontal gaze direction with ArrowUp / ArrowDown', () => {
    const camPos = new THREE.Vector3(...NORDIC_POND_CAMERA_PRESET.pos);
    const targetPos = new THREE.Vector3(...NORDIC_POND_CAMERA_PRESET.target);
    const vel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };

    const startPos = camPos.clone();
    const initialHorizDir = new THREE.Vector2(targetPos.x - camPos.x, targetPos.z - camPos.z).normalize();

    for (let i = 0; i < 20; i++) {
      const moved = stepKeyboardWalkCamera(camPos, targetPos, { forward: 1, turn: 0 }, vel, 1 / 60);
      assert.equal(moved, true);
    }

    const deltaXZ = new THREE.Vector2(camPos.x - startPos.x, camPos.z - startPos.z);
    assert.ok(deltaXZ.length() > 0.8, `Expected meaningful forward walk distance, got ${deltaXZ.length()}`);
    const alignDot = deltaXZ.clone().normalize().dot(initialHorizDir);
    assert.ok(alignDot > 0.999, `Forward walk must follow horizontal gaze direction, dot=${alignDot}`);

    // Walk backward with ArrowDown
    const midPos = camPos.clone();
    const backVel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };
    for (let i = 0; i < 20; i++) {
      stepKeyboardWalkCamera(camPos, targetPos, { forward: -1, turn: 0 }, backVel, 1 / 60);
    }
    const backDelta = new THREE.Vector2(camPos.x - midPos.x, camPos.z - midPos.z);
    assert.ok(backDelta.dot(initialHorizDir) < -0.8, 'ArrowDown must walk backward opposite gaze direction');
  });

  it('turns gaze smoothly left and right in place with ArrowLeft / ArrowRight and sprints faster with Shift', () => {
    const camPos = new THREE.Vector3(0, 1.2, 8);
    const targetPos = new THREE.Vector3(0, 1.0, 2); // Looking straight -Z (North)
    const vel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };

    // Turn left (ArrowLeft -> turn = +1 -> gaze turns toward -X / West)
    for (let i = 0; i < 18; i++) {
      stepKeyboardWalkCamera(camPos, targetPos, { forward: 0, turn: 1 }, vel, 1 / 60, { trackTerrain: false });
    }
    assert.equal(camPos.x, 0, 'Turning in place must not swing the viewer position');
    assert.equal(camPos.z, 8);
    assert.ok(targetPos.x < -1.0, `ArrowLeft must turn gaze left (-X), got targetPos.x=${targetPos.x}`);

    // Turn right (ArrowRight -> turn = -1 -> gaze turns toward +X / East)
    const camRight = new THREE.Vector3(0, 1.2, 8);
    const targetRight = new THREE.Vector3(0, 1.0, 2);
    const velRight: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };
    for (let i = 0; i < 18; i++) {
      stepKeyboardWalkCamera(camRight, targetRight, { forward: 0, turn: -1 }, velRight, 1 / 60, {
        trackTerrain: false,
      });
    }
    assert.ok(targetRight.x > 1.0, `ArrowRight must turn gaze right (+X), got targetRight.x=${targetRight.x}`);

    // Shift sprint comparison
    const walkCam = new THREE.Vector3(0, 1.2, 8);
    const walkTarget = new THREE.Vector3(0, 1.0, 2);
    const walkVel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };

    const sprintCam = new THREE.Vector3(0, 1.2, 8);
    const sprintTarget = new THREE.Vector3(0, 1.0, 2);
    const sprintVel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };

    for (let i = 0; i < 24; i++) {
      stepKeyboardWalkCamera(walkCam, walkTarget, { forward: 1, turn: 0, sprint: false }, walkVel, 1 / 60);
      stepKeyboardWalkCamera(sprintCam, sprintTarget, { forward: 1, turn: 0, sprint: true }, sprintVel, 1 / 60);
    }
    assert.ok(
      8 - sprintCam.z > (8 - walkCam.z) * 1.65,
      'Holding Shift must noticeably increase walking speed across the scenery'
    );
  });

  it('tracks rolling terrain elevation, stays above pond water, and clamps to scenic world boundary', () => {
    // Walking across the pond keeps eye height strictly above NORDIC_POND_WATER_Y + clearance
    const pondCam = new THREE.Vector3(NORDIC_POND_CENTER_X, NORDIC_POND_WATER_Y + 0.1, NORDIC_POND_CENTER_Z + 1.5);
    const pondTarget = new THREE.Vector3(NORDIC_POND_CENTER_X, NORDIC_POND_WATER_Y, NORDIC_POND_CENTER_Z - 2.0);
    const vel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };

    for (let i = 0; i < 30; i++) {
      stepKeyboardWalkCamera(pondCam, pondTarget, { forward: 1, turn: 0 }, vel, 1 / 60, { trackTerrain: true });
      const surfaceY = getNordicWalkSurfaceY(pondCam.x, pondCam.z);
      assert.ok(surfaceY >= NORDIC_POND_WATER_Y);
      assert.ok(
        pondCam.y >= surfaceY + KEYBOARD_MIN_EYE_CLEARANCE_M - 1e-6,
        `Camera Y=${pondCam.y} dipped below safe eye clearance ${surfaceY + KEYBOARD_MIN_EYE_CLEARANCE_M}`
      );
    }

    // World boundary clamp check
    const edgeCam = new THREE.Vector3(0, 1.5, -KEYBOARD_WORLD_MAX_RADIUS + 0.2);
    const edgeTarget = new THREE.Vector3(0, 1.5, -KEYBOARD_WORLD_MAX_RADIUS - 5.0);
    const edgeVel: KeyboardWalkVelocityState = { forwardVel: 0, turnVel: 0 };
    for (let i = 0; i < 30; i++) {
      stepKeyboardWalkCamera(edgeCam, edgeTarget, { forward: 1, turn: 0, sprint: true }, edgeVel, 1 / 60);
    }
    assert.ok(
      Math.hypot(edgeCam.x, edgeCam.z) <= KEYBOARD_WORLD_MAX_RADIUS + 1e-5,
      'Walking must stay clamped within the scenic meadow radius'
    );
  });
});
