import * as THREE from 'three';
import {
  NORDIC_POND_WATER_Y,
  getNordicTerrainDeltaY,
} from './proceduralNoise';

export interface KeyboardWalkInput {
  /** +1 = walk forward (ArrowUp), -1 = walk backward (ArrowDown), 0 = idle */
  forward: number;
  /** +1 = turn left (ArrowLeft), -1 = turn right (ArrowRight), 0 = idle */
  turn: number;
  /** Hold Shift for brisk jog speed */
  sprint?: boolean;
}

export interface KeyboardWalkVelocityState {
  forwardVel: number;
  turnVel: number;
}

export const KEYBOARD_WALK_SPEED_MPS = 4.4;
export const KEYBOARD_SPRINT_SPEED_MPS = 8.2;
export const KEYBOARD_TURN_SPEED_RAD = 1.6;
export const KEYBOARD_WORLD_MAX_RADIUS = 62.0;
export const KEYBOARD_MIN_EYE_CLEARANCE_M = 0.48;

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _lookOffset = new THREE.Vector3();
const _horizForward = new THREE.Vector3();

/**
 * Evaluates the walkable ground/water surface Y coordinate at `(wx, wz)` in House Mode
 * so the keyboard walking camera follows rolling hills and never clips underground or underwater.
 */
export function getNordicWalkSurfaceY(wx: number, wz: number): number {
  const terrainY = -0.92 + getNordicTerrainDeltaY(wx, wz);
  return Math.max(terrainY, NORDIC_POND_WATER_Y);
}

/**
 * Advances the 3D camera & OrbitControls target by `dt` seconds in response to keyboard arrow-key walking:
 * - `ArrowUp` / `ArrowDown` (`forward`): walks horizontally along current gaze direction, tracking rolling terrain elevation
 * - `ArrowLeft` / `ArrowRight` (`turn`): turns gaze smoothly left / right in place around the viewer's current eye position
 * - Returns `true` when camera/target moved this frame (including smooth damping coast-down), `false` when completely at rest.
 */
export function stepKeyboardWalkCamera(
  camPos: THREE.Vector3,
  targetPos: THREE.Vector3,
  input: KeyboardWalkInput,
  velState: KeyboardWalkVelocityState,
  rawDt: number,
  options: { trackTerrain?: boolean } = {}
): boolean {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return false;

  const trackTerrain = options.trackTerrain ?? true;
  const maxWalkSpeed = input.sprint ? KEYBOARD_SPRINT_SPEED_MPS : KEYBOARD_WALK_SPEED_MPS;
  const goalForwardVel = Math.max(-1, Math.min(1, input.forward)) * maxWalkSpeed;
  const goalTurnVel = Math.max(-1, Math.min(1, input.turn)) * KEYBOARD_TURN_SPEED_RAD;

  const smoothing = 1 - Math.exp(-14.0 * dt);
  velState.forwardVel += (goalForwardVel - velState.forwardVel) * smoothing;
  velState.turnVel += (goalTurnVel - velState.turnVel) * smoothing;

  if (
    input.forward === 0 &&
    input.turn === 0 &&
    Math.abs(velState.forwardVel) < 0.008 &&
    Math.abs(velState.turnVel) < 0.003
  ) {
    velState.forwardVel = 0;
    velState.turnVel = 0;
    return false;
  }

  _lookOffset.subVectors(targetPos, camPos);
  if (_lookOffset.lengthSq() < 1e-4) {
    _lookOffset.set(0, 0, -4);
  }

  // 1. In-place horizontal yaw rotation around the viewer's own eye position
  const yawDelta = velState.turnVel * dt;
  if (Math.abs(yawDelta) > 1e-7) {
    _lookOffset.applyAxisAngle(WORLD_UP, yawDelta);
  }

  // If walking/turning from an overhead bird's-eye angle, gently relax extreme downward pitch toward natural walking gaze
  const horizDist = Math.hypot(_lookOffset.x, _lookOffset.z);
  if (horizDist > 1e-4) {
    const maxSteepDownY = -horizDist * 0.52; // ~-27.5° comfortable downward gaze
    if (_lookOffset.y < maxSteepDownY) {
      const relax = 1 - Math.exp(-3.2 * dt);
      _lookOffset.y += (maxSteepDownY - _lookOffset.y) * relax;
    }
  }

  // 2. Horizontal forward / backward walking translation
  _horizForward.set(_lookOffset.x, 0, _lookOffset.z);
  if (_horizForward.lengthSq() < 1e-6) {
    _horizForward.set(0, 0, -1);
  } else {
    _horizForward.normalize();
  }

  const forwardStep = velState.forwardVel * dt;
  let nextX = camPos.x + _horizForward.x * forwardStep;
  let nextZ = camPos.z + _horizForward.z * forwardStep;

  // Keep viewer comfortably inside the 168×168 m scenic meadow world
  const radialDist = Math.hypot(nextX, nextZ);
  if (radialDist > KEYBOARD_WORLD_MAX_RADIUS) {
    const clampScale = KEYBOARD_WORLD_MAX_RADIUS / radialDist;
    nextX *= clampScale;
    nextZ *= clampScale;
  }

  let deltaY = 0;
  if (trackTerrain) {
    const oldSurfaceY = getNordicWalkSurfaceY(camPos.x, camPos.z);
    const newSurfaceY = getNordicWalkSurfaceY(nextX, nextZ);
    const heightAboveGround = camPos.y - oldSurfaceY;
    // Track rolling hill relief when walking near pedestrian / low-scenic elevation
    if (heightAboveGround < 5.2) {
      deltaY = newSurfaceY - oldSurfaceY;
    }
    const minEyeY = newSurfaceY + KEYBOARD_MIN_EYE_CLEARANCE_M;
    if (camPos.y + deltaY < minEyeY) {
      deltaY = minEyeY - camPos.y;
    }
  }

  camPos.set(nextX, camPos.y + deltaY, nextZ);
  targetPos.copy(camPos).add(_lookOffset);
  return true;
}
