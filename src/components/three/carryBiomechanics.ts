import { CARRY_PHYSICS } from '../../data/materialDepots';
import type { CarriedMaterialType } from '../../data/workerBuildTracks';

export type CarryTransferPhase = 'none' | 'pickup' | 'carryWalk' | 'putdown';

export type Vec3Tuple = [number, number, number];

export interface CarryJointPose {
  /** 0..1 blend weight for full-body lower-limb + pelvis squat override (1 during pickup/putdown, 0 during walk) */
  lowerBodyWeight: number;
  /** 0..1 blend weight for upper-body spine/head/arms carry & grip override (1 whenever carrying/picking up/putting down) */
  upperBodyWeight: number;
  /** Pelvis local translation delta [dx, dy, dz] in meters (boots stay planted flat at Y = 0!) */
  pelvisOffset: Vec3Tuple;
  pelvisRot: Vec3Tuple;
  spineRot: Vec3Tuple;
  chestRot: Vec3Tuple;
  headRot: Vec3Tuple;
  upperArmLRot: Vec3Tuple;
  forearmLRot: Vec3Tuple;
  handLRot: Vec3Tuple;
  upperArmRRot: Vec3Tuple;
  forearmRRot: Vec3Tuple;
  handRRot: Vec3Tuple;
  thighLRot: Vec3Tuple;
  shinLRot: Vec3Tuple;
  footLRot: Vec3Tuple;
  thighRRot: Vec3Tuple;
  shinRRot: Vec3Tuple;
  footRRot: Vec3Tuple;
}

export interface CarryTransferKinematicsState {
  phase: CarryTransferPhase;
  carry: CarriedMaterialType;
  /** True only once the worker's gloved hands touch the stack during pickup, through carryWalk, until release at putdown end */
  propVisible: boolean;
  /** Canonical material prop 3D position in worker-root local space (Y=0 at boot soles, +Z forward, +X right shoulder) */
  propPos: Vec3Tuple;
  /** Canonical material prop 3D Euler XYZ rotation in worker-root local space (radians) */
  propRot: Vec3Tuple;
  /** Approximate 3D palm positions in worker-root space (used for biomechanical tests & grip verification) */
  handRApproxPos: Vec3Tuple;
  handLApproxPos: Vec3Tuple;
  /** Synchronized skeletal joint angles matching worker_rigged.glb (+X sagittal pitch frame) & procedural fallback */
  joints: CarryJointPose;
}

export interface EvaluateCarryTransferInput {
  carry: CarriedMaterialType;
  phase: CarryTransferPhase;
  /** Normalized 0..1 progress within active phase ('pickup', 'carryWalk', or 'putdown') */
  phaseProgress: number;
  /** Continuous distance-locked stride phase (radians) */
  gaitPhase: number;
  /** True while actively stepping across the ground (false when paused or standing at stack/slot) */
  isWalking: boolean;
  /** Height of material stack pickup point relative to worker boot soles (meters, typically ~0.30..0.46 m) */
  stackRelY?: number;
  /** Height of target installation workPos relative to worker boot soles (meters, e.g. 0.05 m floor sill .. 1.35 m stud) */
  targetRelY?: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth01(u: number): number {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
}

function subWindow(u: number, a: number, b: number): number {
  if (b <= a) return u >= b ? 1 : 0;
  return smooth01((u - a) / (b - a));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerp3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Returns the exact right-shoulder rest coordinates [x, y, z] and half-width in worker-root local space
 * so the underside of every shoulder-carried plank/beam/roll sits flush on the right shoulder pad (Y ≈ 1.405 m)
 * while maintaining >= 4.5 cm lateral clearance from the EN 397 hard hat and Peltor earmuff (x <= 0.145 m).
 */
export function getShoulderRestSpec(carry: CarriedMaterialType): {
  pos: Vec3Tuple;
  halfWidthX: number;
  halfHeightY: number;
  twoHandSteadyOnWalk: boolean;
} {
  switch (carry) {
    case 'beam':
      return { pos: [0.252, 1.486, 0.06], halfWidthX: 0.034, halfHeightY: 0.0825, twoHandSteadyOnWalk: true };
    case 'rebar':
      return { pos: [0.246, 1.434, 0.06], halfWidthX: 0.026, halfHeightY: 0.024, twoHandSteadyOnWalk: true };
    case 'timber':
      return { pos: [0.248, 1.468, 0.06], halfWidthX: 0.026, halfHeightY: 0.064, twoHandSteadyOnWalk: false };
    case 'membrane':
      return { pos: [0.268, 1.482, 0.05], halfWidthX: 0.078, halfHeightY: 0.078, twoHandSteadyOnWalk: false };
    case 'cladding':
      return { pos: [0.262, 1.434, 0.06], halfWidthX: 0.0675, halfHeightY: 0.024, twoHandSteadyOnWalk: false };
    case 'parquet':
      return { pos: [0.262, 1.435, 0.06], halfWidthX: 0.0725, halfHeightY: 0.026, twoHandSteadyOnWalk: false };
    case 'batten':
      return { pos: [0.248, 1.442, 0.06], halfWidthX: 0.038, halfHeightY: 0.034, twoHandSteadyOnWalk: false };
    case 'pipe':
      return { pos: [0.246, 1.436, 0.06], halfWidthX: 0.028, halfHeightY: 0.028, twoHandSteadyOnWalk: false };
    default:
      return { pos: [0.25, 1.465, 0.06], halfWidthX: 0.035, halfHeightY: 0.06, twoHandSteadyOnWalk: false };
  }
}

const ZERO_VEC: Vec3Tuple = [0, 0, 0];

export function createNeutralCarryTransferState(): CarryTransferKinematicsState {
  return {
    phase: 'none',
    carry: 'none',
    propVisible: false,
    propPos: [0, 0, 0],
    propRot: [0, 0, 0],
    handRApproxPos: [0.23, 0.82, 0.04],
    handLApproxPos: [-0.23, 0.82, 0.04],
    joints: {
      lowerBodyWeight: 0,
      upperBodyWeight: 0,
      pelvisOffset: ZERO_VEC,
      pelvisRot: ZERO_VEC,
      spineRot: ZERO_VEC,
      chestRot: ZERO_VEC,
      headRot: ZERO_VEC,
      upperArmLRot: ZERO_VEC,
      forearmLRot: ZERO_VEC,
      handLRot: ZERO_VEC,
      upperArmRRot: ZERO_VEC,
      forearmRRot: ZERO_VEC,
      handRRot: ZERO_VEC,
      thighLRot: ZERO_VEC,
      shinLRot: ZERO_VEC,
      footLRot: ZERO_VEC,
      thighRRot: ZERO_VEC,
      shinRRot: ZERO_VEC,
      footRRot: ZERO_VEC,
    },
  };
}

/**
 * Closed-chain lower-body squat + hip-hinge generator that drops the pelvis up to -0.29 m
 * while flexing hips, knees, and ankles in exact proportion so BOTH S3 work boots remain planted
 * flat on the ground at Y = 0.00 m (never sinking boots underground!).
 */
function buildSquatLowerBody(squat: number, lowerBodyWeight: number) {
  const sq = clamp(squat, 0, 1);
  return {
    lowerBodyWeight: clamp(lowerBodyWeight, 0, 1),
    pelvisOffset: [0, -0.285 * sq, -0.105 * sq] as Vec3Tuple,
    pelvisRot: [0.12 * sq, 0, 0] as Vec3Tuple,
    thighLRot: [-0.96 * sq, 0, -0.05 * sq] as Vec3Tuple,
    shinLRot: [1.48 * sq, 0, 0] as Vec3Tuple,
    footLRot: [-0.52 * sq, 0, 0] as Vec3Tuple,
    thighRRot: [-0.92 * sq, 0, 0.05 * sq] as Vec3Tuple,
    shinRRot: [1.44 * sq, 0, 0] as Vec3Tuple,
    footRRot: [-0.52 * sq, 0, 0] as Vec3Tuple,
  };
}

/**
 * Evaluates full 3-phase continuous 3D pickup -> shoulder-carry -> unshoulder & put-down kinematics
 * for every construction material in TEK17 Husguide 3D.
 */
export function evaluateCarryTransferKinematics(
  input: EvaluateCarryTransferInput
): CarryTransferKinematicsState {
  const { carry, phase, gaitPhase, isWalking } = input;
  if (carry === 'none' || phase === 'none') {
    return createNeutralCarryTransferState();
  }

  const u = clamp(input.phaseProgress, 0, 1);
  const prof = CARRY_PHYSICS[carry];
  const isShoulder = Boolean(prof.shoulderCarry);
  const stackGraspY = clamp(input.stackRelY ?? 0.34, 0.24, 0.58);
  const targetRelY = clamp(input.targetRelY ?? 0.24, 0.04, 1.65);

  const s = isWalking ? Math.sin(gaitPhase) : 0;
  const absS = isWalking ? Math.abs(s) : 0;

  if (isShoulder) {
    const sh = getShoulderRestSpec(carry);
    const shPos = sh.pos;

    // Canonical shouldered rest pose (used at end of pickup, throughout carryWalk, and start of putdown)
    const shoulderArmR_U: Vec3Tuple = [-1.06 + s * 0.025, -0.14, -0.04];
    const shoulderArmR_F: Vec3Tuple = [-1.34 - s * 0.025, 0.0, 0.0];
    const shoulderHandR: Vec3Tuple = [-0.22, 0.0, 0.0];

    const shoulderArmL_U: Vec3Tuple = sh.twoHandSteadyOnWalk
      ? [-0.94 + s * 0.025, -0.36, -0.28]
      : [s * 0.28 - 0.18, 0.0, 0.12];
    const shoulderArmL_F: Vec3Tuple = sh.twoHandSteadyOnWalk ? [-0.96, 0.0, 0.0] : [-0.46, 0.0, 0.0];
    const shoulderHandL: Vec3Tuple = [0.0, 0.0, 0.0];

    const shoulderSpine: Vec3Tuple = [-0.03, 0.03, 0.04 + s * 0.03];
    const shoulderChest: Vec3Tuple = [-0.02, 0.03, 0.04];
    const shoulderHead: Vec3Tuple = [0.05, 0.08, -0.06];

    // Deep stack-reach arm & torso pose (hands grasping horizontal plank on stack at [±0.20, stackGraspY, 0.46])
    const stackSquat = clamp((0.78 - stackGraspY) / 0.48, 0.35, 1.0);
    const stackSpine: Vec3Tuple = [0.34 * stackSquat, 0, 0];
    const stackChest: Vec3Tuple = [0.22 * stackSquat, 0, 0];
    const stackHead: Vec3Tuple = [-0.26 * stackSquat, 0, 0];
    const stackArmL_U: Vec3Tuple = [-1.04 * stackSquat - 0.24 * (1 - stackSquat), 0.08, -0.08];
    const stackArmL_F: Vec3Tuple = [-0.36, 0, 0];
    const stackArmR_U: Vec3Tuple = [-1.04 * stackSquat - 0.24 * (1 - stackSquat), -0.08, 0.08];
    const stackArmR_F: Vec3Tuple = [-0.36, 0, 0];

    // Mid-chest two-handed lift & pivot pose
    const chestPos: Vec3Tuple = [0.1, 1.08, 0.4];
    const chestRot: Vec3Tuple = [-0.12, Math.PI * 0.26, -0.06];
    const chestSpine: Vec3Tuple = [0.06, -0.05, 0];
    const chestChest: Vec3Tuple = [0.04, -0.06, 0];
    const chestHead: Vec3Tuple = [0.08, -0.04, 0];
    const chestArmL_U: Vec3Tuple = [-0.76, -0.24, -0.18];
    const chestArmL_F: Vec3Tuple = [-1.02, 0, 0];
    const chestArmR_U: Vec3Tuple = [-0.82, -0.1, -0.06];
    const chestArmR_F: Vec3Tuple = [-1.08, 0, 0];

    // High shoulder-crest hoist pose (clears top of +X shoulder cleanly with both hands)
    const crestPos: Vec3Tuple = [shPos[0] - 0.018, shPos[1] + 0.062, 0.2];
    const crestRot: Vec3Tuple = [0.03, 0.08, -0.03];
    const crestSpine: Vec3Tuple = [-0.04, 0.02, 0.03];
    const crestChest: Vec3Tuple = [-0.04, 0.02, 0.03];
    const crestHead: Vec3Tuple = [0.04, 0.09, -0.08];
    const crestArmL_U: Vec3Tuple = [-1.14, -0.38, -0.32];
    const crestArmL_F: Vec3Tuple = [-0.94, 0, 0];
    const crestArmR_U: Vec3Tuple = [-1.26, -0.15, -0.06];
    const crestArmR_F: Vec3Tuple = [-1.24, 0, 0];

    if (phase === 'pickup') {
      const stackPos: Vec3Tuple = [0.0, stackGraspY, 0.46];
      const stackRot: Vec3Tuple = [0.0, Math.PI * 0.5, 0.0];

      if (u < 0.18) {
        // Phase P0 (0..0.18): Worker bends knees & spine deeply down toward the material pile, reaching empty hands to stack
        const tDown = subWindow(u, 0.0, 0.18);
        const sq = stackSquat * tDown;
        const lower = buildSquatLowerBody(sq, 1.0);
        return {
          phase,
          carry,
          propVisible: u >= 0.16,
          propPos: stackPos,
          propRot: stackRot,
          handRApproxPos: [lerp(0.23, 0.2, tDown), lerp(0.84, stackGraspY, tDown), lerp(0.08, 0.45, tDown)],
          handLApproxPos: [lerp(-0.23, -0.2, tDown), lerp(0.84, stackGraspY, tDown), lerp(0.08, 0.45, tDown)],
          joints: {
            ...lower,
            upperBodyWeight: 1.0,
            spineRot: lerp3([0.04, 0, 0], stackSpine, tDown),
            chestRot: lerp3([0.02, 0, 0], stackChest, tDown),
            headRot: lerp3([0.06, 0, 0], stackHead, tDown),
            upperArmLRot: lerp3([-0.14, 0, 0.06], stackArmL_U, tDown),
            forearmLRot: lerp3([-0.26, 0, 0], stackArmL_F, tDown),
            handLRot: [-0.1 * tDown, 0, 0],
            upperArmRRot: lerp3([-0.14, 0, -0.06], stackArmR_U, tDown),
            forearmRRot: lerp3([-0.26, 0, 0], stackArmR_F, tDown),
            handRRot: [-0.1 * tDown, 0, 0],
          },
        };
      }

      if (u < 0.56) {
        // Phase P1 (0.18..0.56): Both gloved hands grasp the plank at stack height and lift it through waist/chest while legs extend
        const tLift = subWindow(u, 0.18, 0.56);
        const sq = lerp(stackSquat, 0.14, tLift);
        const lower = buildSquatLowerBody(sq, 1.0);
        const pPos = lerp3(stackPos, chestPos, tLift);
        return {
          phase,
          carry,
          propVisible: true,
          propPos: pPos,
          propRot: lerp3(stackRot, chestRot, tLift),
          handRApproxPos: [lerp(0.2, 0.22, tLift), pPos[1], lerp(0.45, 0.39, tLift)],
          handLApproxPos: [lerp(-0.2, -0.04, tLift), pPos[1], lerp(0.45, 0.41, tLift)],
          joints: {
            ...lower,
            upperBodyWeight: 1.0,
            spineRot: lerp3(stackSpine, chestSpine, tLift),
            chestRot: lerp3(stackChest, chestChest, tLift),
            headRot: lerp3(stackHead, chestHead, tLift),
            upperArmLRot: lerp3(stackArmL_U, chestArmL_U, tLift),
            forearmLRot: lerp3(stackArmL_F, chestArmL_F, tLift),
            handLRot: [-0.1, 0, 0],
            upperArmRRot: lerp3(stackArmR_U, chestArmR_U, tLift),
            forearmRRot: lerp3(stackArmR_F, chestArmR_F, tLift),
            handRRot: [-0.14, 0, 0],
          },
        };
      }

      if (u < 0.82) {
        // Phase P2 (0.56..0.82): Hoist & swing plank up over the right (+X) shoulder crest with both hands
        const tHoist = subWindow(u, 0.56, 0.82);
        const sq = lerp(0.14, 0.04, tHoist);
        const lower = buildSquatLowerBody(sq, 1.0);
        const pPos = lerp3(chestPos, crestPos, tHoist);
        return {
          phase,
          carry,
          propVisible: true,
          propPos: pPos,
          propRot: lerp3(chestRot, crestRot, tHoist),
          handRApproxPos: [lerp(0.22, shPos[0], tHoist), lerp(1.08, shPos[1] + 0.02, tHoist), lerp(0.39, 0.35, tHoist)],
          handLApproxPos: [lerp(-0.04, 0.14, tHoist), lerp(1.08, 1.38, tHoist), lerp(0.41, 0.36, tHoist)],
          joints: {
            ...lower,
            upperBodyWeight: 1.0,
            spineRot: lerp3(chestSpine, crestSpine, tHoist),
            chestRot: lerp3(chestChest, crestChest, tHoist),
            headRot: lerp3(chestHead, crestHead, tHoist),
            upperArmLRot: lerp3(chestArmL_U, crestArmL_U, tHoist),
            forearmLRot: lerp3(chestArmL_F, crestArmL_F, tHoist),
            handLRot: [-0.1, 0, 0],
            upperArmRRot: lerp3(chestArmR_U, crestArmR_U, tHoist),
            forearmRRot: lerp3(chestArmR_F, crestArmR_F, tHoist),
            handRRot: [-0.18, 0, 0],
          },
        };
      }

      // Phase P3 (0.82..1.00): Settle plank solidly onto right shoulder pad with right gloved hand gripping front underside
      const tSeat = subWindow(u, 0.82, 1.0);
      const lower = buildSquatLowerBody(lerp(0.04, 0.02, tSeat), 1 - tSeat * 0.85);
      const restRot: Vec3Tuple = [0.09, 0.02, 0.0];
      return {
        phase,
        carry,
        propVisible: true,
        propPos: lerp3(crestPos, shPos, tSeat),
        propRot: lerp3(crestRot, restRot, tSeat),
        handRApproxPos: [shPos[0], shPos[1] - 0.02, 0.35],
        handLApproxPos: sh.twoHandSteadyOnWalk
          ? [0.16, 1.35, 0.37]
          : [lerp(0.14, -0.22, tSeat), lerp(1.38, 0.96, tSeat), lerp(0.36, 0.14, tSeat)],
        joints: {
          ...lower,
          upperBodyWeight: 1.0,
          spineRot: lerp3(crestSpine, shoulderSpine, tSeat),
          chestRot: lerp3(crestChest, shoulderChest, tSeat),
          headRot: lerp3(crestHead, shoulderHead, tSeat),
          upperArmLRot: lerp3(crestArmL_U, shoulderArmL_U, tSeat),
          forearmLRot: lerp3(crestArmL_F, shoulderArmL_F, tSeat),
          handLRot: shoulderHandL,
          upperArmRRot: lerp3(crestArmR_U, shoulderArmR_U, tSeat),
          forearmRRot: lerp3(crestArmR_F, shoulderArmR_F, tSeat),
          handRRot: shoulderHandR,
        },
      };
    }

    if (phase === 'carryWalk') {
      // Locked in phase with skeletal CarryShoulder / Walk pelvis bounce so plank never separates from shoulder!
      const stepBob = -absS * (prof.loadClass === 'heavy' ? 0.026 : 0.018);
      const stepPitch = (isWalking ? Math.sin(gaitPhase * 2) : 0) * 0.016;
      return {
        phase,
        carry,
        propVisible: true,
        propPos: [shPos[0], shPos[1] + stepBob, shPos[2]],
        propRot: [0.09 + stepPitch, 0.02, 0.0],
        handRApproxPos: [shPos[0], shPos[1] - 0.02 + stepBob, 0.35],
        handLApproxPos: sh.twoHandSteadyOnWalk ? [0.16, 1.35 + stepBob, 0.37] : [-0.23, 0.92, 0.12 - s * 0.18],
        joints: {
          lowerBodyWeight: 0,
          upperBodyWeight: 1.0,
          pelvisOffset: ZERO_VEC,
          pelvisRot: ZERO_VEC,
          spineRot: shoulderSpine,
          chestRot: shoulderChest,
          headRot: shoulderHead,
          upperArmLRot: shoulderArmL_U,
          forearmLRot: shoulderArmL_F,
          handLRot: shoulderHandL,
          upperArmRRot: shoulderArmR_U,
          forearmRRot: shoulderArmR_F,
          handRRot: shoulderHandR,
          thighLRot: ZERO_VEC,
          shinLRot: ZERO_VEC,
          footLRot: ZERO_VEC,
          thighRRot: ZERO_VEC,
          shinRRot: ZERO_VEC,
          footRRot: ZERO_VEC,
        },
      };
    }

    // phase === 'putdown': Worker stands facing seg.workPos, brings both hands onto shouldered plank,
    // lifts it off right shoulder, and either tilts upright (vertical wall stud/cladding) or squats to lower horizontally!
    const restRot: Vec3Tuple = [0.09, 0.02, 0.0];
    const isUprightStudPlace =
      (carry === 'timber' || carry === 'cladding') && targetRelY >= 0.72 && targetRelY <= 1.52;

    if (u < 0.24) {
      // Phase D0 (0..0.24): Left hand rises across chest to join right hand & lift plank clear over right shoulder
      const tUnsh = subWindow(u, 0.0, 0.24);
      const lower = buildSquatLowerBody(0.05 * tUnsh, tUnsh);
      return {
        phase,
        carry,
        propVisible: true,
        propPos: lerp3(shPos, crestPos, tUnsh),
        propRot: lerp3(restRot, crestRot, tUnsh),
        handRApproxPos: [lerp(shPos[0], shPos[0] - 0.02, tUnsh), lerp(shPos[1] - 0.02, shPos[1] + 0.02, tUnsh), 0.35],
        handLApproxPos: [lerp(sh.twoHandSteadyOnWalk ? 0.16 : -0.22, 0.14, tUnsh), lerp(1.0, 1.38, tUnsh), lerp(0.18, 0.36, tUnsh)],
        joints: {
          ...lower,
          upperBodyWeight: 1.0,
          spineRot: lerp3(shoulderSpine, crestSpine, tUnsh),
          chestRot: lerp3(shoulderChest, crestChest, tUnsh),
          headRot: lerp3(shoulderHead, crestHead, tUnsh),
          upperArmLRot: lerp3(shoulderArmL_U, crestArmL_U, tUnsh),
          forearmLRot: lerp3(shoulderArmL_F, crestArmL_F, tUnsh),
          handLRot: [-0.08 * tUnsh, 0, 0],
          upperArmRRot: lerp3(shoulderArmR_U, crestArmR_U, tUnsh),
          forearmRRot: lerp3(shoulderArmR_F, crestArmR_F, tUnsh),
          handRRot: [-0.18, 0, 0],
        },
      };
    }

    if (u < 0.5) {
      // Phase D1 (0.24..0.50): Slide & bring plank down in front of chest in both hands
      const tFront = subWindow(u, 0.24, 0.5);
      const midPos: Vec3Tuple = isUprightStudPlace ? [0.06, 1.18, 0.39] : chestPos;
      const midRot: Vec3Tuple = isUprightStudPlace ? [0.68, 0.04, 0.0] : chestRot;
      const lower = buildSquatLowerBody(lerp(0.05, 0.14, tFront), 1.0);
      return {
        phase,
        carry,
        propVisible: true,
        propPos: lerp3(crestPos, midPos, tFront),
        propRot: lerp3(crestRot, midRot, tFront),
        handRApproxPos: [lerp(shPos[0] - 0.02, 0.2, tFront), midPos[1], 0.39],
        handLApproxPos: [lerp(0.14, -0.12, tFront), midPos[1], 0.39],
        joints: {
          ...lower,
          upperBodyWeight: 1.0,
          spineRot: lerp3(crestSpine, chestSpine, tFront),
          chestRot: lerp3(crestChest, chestChest, tFront),
          headRot: lerp3(crestHead, chestHead, tFront),
          upperArmLRot: lerp3(crestArmL_U, chestArmL_U, tFront),
          forearmLRot: lerp3(crestArmL_F, chestArmL_F, tFront),
          handLRot: [-0.1, 0, 0],
          upperArmRRot: lerp3(crestArmR_U, chestArmR_U, tFront),
          forearmRRot: lerp3(crestArmR_F, chestArmR_F, tFront),
          handRRot: [-0.14, 0, 0],
        },
      };
    }

    // Phase D2 (0.50..1.00): Lower plank smoothly in both hands down to targetRelY (or tilt vertical into wall frame!)
    const tPlace = subWindow(u, 0.5, 0.94);
    const propVisible = u <= 0.95;

    if (isUprightStudPlace) {
      const endY = clamp(targetRelY, 0.85, 1.28);
      const endPos: Vec3Tuple = [0.0, endY, 0.47];
      const endRot: Vec3Tuple = [Math.PI * 0.5, 0.0, 0.0];
      const lower = buildSquatLowerBody(lerp(0.14, 0.08, tPlace), 1.0);
      const studArmL_U: Vec3Tuple = [-1.08, -0.12, -0.1];
      const studArmL_F: Vec3Tuple = [-0.54, 0, 0];
      const studArmR_U: Vec3Tuple = [-1.22, 0.1, 0.08];
      const studArmR_F: Vec3Tuple = [-0.5, 0, 0];
      const pPos = lerp3([0.06, 1.18, 0.39], endPos, tPlace);
      return {
        phase,
        carry,
        propVisible,
        propPos: pPos,
        propRot: lerp3([0.68, 0.04, 0.0], endRot, tPlace),
        handRApproxPos: [0.12, pPos[1] + 0.1, pPos[2] - 0.03],
        handLApproxPos: [-0.12, pPos[1] - 0.08, pPos[2] - 0.03],
        joints: {
          ...lower,
          upperBodyWeight: 1.0,
          spineRot: lerp3(chestSpine, [0.08, 0, 0], tPlace),
          chestRot: lerp3(chestChest, [0.06, 0, 0], tPlace),
          headRot: lerp3(chestHead, [0.04, 0, 0], tPlace),
          upperArmLRot: lerp3(chestArmL_U, studArmL_U, tPlace),
          forearmLRot: lerp3(chestArmL_F, studArmL_F, tPlace),
          handLRot: [-0.08, 0, 0],
          upperArmRRot: lerp3(chestArmR_U, studArmR_U, tPlace),
          forearmRRot: lerp3(chestArmR_F, studArmR_F, tPlace),
          handRRot: [-0.08, 0, 0],
        },
      };
    }

    // Horizontal set-down at targetRelY (deep squat for floor sills/joists/decking; standing reach for elevated headers)
    const endY = clamp(targetRelY + 0.13, 0.22, 1.46);
    const placeSquat = clamp((0.88 - endY) / 0.62, 0.06, 1.0);
    const sq = lerp(0.14, placeSquat, tPlace);
    const lower = buildSquatLowerBody(sq, 1.0);
    const endPos: Vec3Tuple = [0.0, endY, 0.48];
    const endRot: Vec3Tuple = [0.0, Math.PI * 0.5, 0.0];

    const reachArmPitch = lerp(-1.26, -1.04, placeSquat);
    const placeArmL_U: Vec3Tuple = [reachArmPitch, 0.08, -0.08];
    const placeArmL_F: Vec3Tuple = [lerp(-0.48, -0.34, placeSquat), 0, 0];
    const placeArmR_U: Vec3Tuple = [reachArmPitch, -0.08, 0.08];
    const placeArmR_F: Vec3Tuple = [lerp(-0.48, -0.34, placeSquat), 0, 0];
    const pPos = lerp3(chestPos, endPos, tPlace);

    return {
      phase,
      carry,
      propVisible,
      propPos: pPos,
      propRot: lerp3(chestRot, endRot, tPlace),
      handRApproxPos: [0.2, pPos[1], pPos[2] - 0.02],
      handLApproxPos: [-0.2, pPos[1], pPos[2] - 0.02],
      joints: {
        ...lower,
        upperBodyWeight: 1.0,
        spineRot: lerp3(chestSpine, [0.35 * placeSquat + 0.06, 0, 0], tPlace),
        chestRot: lerp3(chestChest, [0.22 * placeSquat + 0.04, 0, 0], tPlace),
        headRot: lerp3(chestHead, [-0.24 * placeSquat + 0.08, 0, 0], tPlace),
        upperArmLRot: lerp3(chestArmL_U, placeArmL_U, tPlace),
        forearmLRot: lerp3(chestArmL_F, placeArmL_F, tPlace),
        handLRot: [-0.1, 0, 0],
        upperArmRRot: lerp3(chestArmR_U, placeArmR_U, tPlace),
        forearmRRot: lerp3(chestArmR_F, placeArmR_F, tPlace),
        handRRot: [-0.1, 0, 0],
      },
    };
  }

  // ===========================================================================
  // NON-SHOULDER TWO-HANDED PANELS / BLOCKS / SHEETS & ONE-HANDED HARDWARE BOXES
  // (window, block, gypsum, board, tile, roofTile, tread, eps, insulation, bolt, screw)
  // ===========================================================================
  const isOneHandBox = Boolean(prof.oneHanded);
  const carryHoldPos: Vec3Tuple = isOneHandBox
    ? [0.21, 0.96, 0.28]
    : prof.loadClass === 'heavy'
    ? [0.0, 0.96, 0.36]
    : prof.loadClass === 'medium'
    ? [0.0, 1.02, 0.35]
    : [0.0, 1.1, 0.37];
  const carryHoldRot: Vec3Tuple = isOneHandBox
    ? [0, 0, 0]
    : prof.loadClass === 'heavy'
    ? [-0.08, 0, 0]
    : [0, 0, 0];

  const holdSpine: Vec3Tuple =
    prof.loadClass === 'heavy' ? [-0.12, 0, s * 0.05] : [0.02, 0, -s * 0.03];
  const holdChest: Vec3Tuple =
    prof.loadClass === 'heavy' ? [-0.08, 0, s * 0.05] : [0.02, 0, -s * 0.03];
  const holdHead: Vec3Tuple = prof.loadClass === 'heavy' ? [0.18, 0, 0] : [0.02, 0, 0];
  const holdArmL_U: Vec3Tuple = isOneHandBox
    ? [s * 0.36, 0, 0.08]
    : prof.loadClass === 'heavy'
    ? [-0.58, 0, 0.14]
    : [-0.62, 0, 0.14];
  const holdArmL_F: Vec3Tuple = isOneHandBox
    ? [-0.26, 0, 0]
    : prof.loadClass === 'heavy'
    ? [-1.08, 0, -0.14]
    : [-0.88, 0, -0.1];
  const holdArmR_U: Vec3Tuple = isOneHandBox
    ? [-0.42, 0, -0.1]
    : prof.loadClass === 'heavy'
    ? [-0.58, 0, -0.14]
    : [-0.62, 0, -0.14];
  const holdArmR_F: Vec3Tuple = isOneHandBox
    ? [-0.94, 0, 0.06]
    : prof.loadClass === 'heavy'
    ? [-1.08, 0, 0.14]
    : [-0.88, 0, 0.1];

  const stackSquat = clamp((0.78 - stackGraspY) / 0.48, 0.35, 1.0);
  const stackPos: Vec3Tuple = [isOneHandBox ? 0.14 : 0.0, stackGraspY, 0.45];
  const stackRot: Vec3Tuple = [-0.22, 0, 0];

  if (phase === 'pickup') {
    if (u < 0.2) {
      const tDown = subWindow(u, 0.0, 0.2);
      const sq = stackSquat * tDown;
      const lower = buildSquatLowerBody(sq, 1.0);
      return {
        phase,
        carry,
        propVisible: u >= 0.17,
        propPos: stackPos,
        propRot: stackRot,
        handRApproxPos: [0.2, lerp(0.84, stackGraspY, tDown), lerp(0.08, 0.44, tDown)],
        handLApproxPos: [-0.2, lerp(0.84, stackGraspY, tDown), lerp(0.08, 0.44, tDown)],
        joints: {
          ...lower,
          upperBodyWeight: 1.0,
          spineRot: [0.34 * sq, 0, 0],
          chestRot: [0.22 * sq, 0, 0],
          headRot: [-0.24 * sq, 0, 0],
          upperArmLRot: [lerp(-0.14, -1.02 * stackSquat, tDown), 0.06, -0.06],
          forearmLRot: [lerp(-0.26, -0.38, tDown), 0, 0],
          handLRot: ZERO_VEC,
          upperArmRRot: [lerp(-0.14, -1.02 * stackSquat, tDown), -0.06, 0.06],
          forearmRRot: [lerp(-0.26, -0.38, tDown), 0, 0],
          handRRot: ZERO_VEC,
        },
      };
    }

    const tLift = subWindow(u, 0.2, 1.0);
    const sq = lerp(stackSquat, prof.loadClass === 'heavy' ? 0.12 : 0.02, tLift);
    const lower = buildSquatLowerBody(sq, 1 - tLift * 0.7);
    const pPos = lerp3(stackPos, carryHoldPos, tLift);
    return {
      phase,
      carry,
      propVisible: true,
      propPos: pPos,
      propRot: lerp3(stackRot, carryHoldRot, tLift),
      handRApproxPos: [0.22, pPos[1] - 0.04, pPos[2]],
      handLApproxPos: [isOneHandBox ? -0.23 : -0.22, isOneHandBox ? 0.88 : pPos[1] - 0.04, isOneHandBox ? 0.12 : pPos[2]],
      joints: {
        ...lower,
        upperBodyWeight: 1.0,
        spineRot: lerp3([0.34 * stackSquat, 0, 0], holdSpine, tLift),
        chestRot: lerp3([0.22 * stackSquat, 0, 0], holdChest, tLift),
        headRot: lerp3([-0.24 * stackSquat, 0, 0], holdHead, tLift),
        upperArmLRot: lerp3([-1.02 * stackSquat, 0.06, -0.06], holdArmL_U, tLift),
        forearmLRot: lerp3([-0.38, 0, 0], holdArmL_F, tLift),
        handLRot: ZERO_VEC,
        upperArmRRot: lerp3([-1.02 * stackSquat, -0.06, 0.06], holdArmR_U, tLift),
        forearmRRot: lerp3([-0.38, 0, 0], holdArmR_F, tLift),
        handRRot: ZERO_VEC,
      },
    };
  }

  if (phase === 'carryWalk') {
    const stepBob = -absS * (prof.loadClass === 'heavy' ? 0.032 : 0.018);
    return {
      phase,
      carry,
      propVisible: true,
      propPos: [carryHoldPos[0], carryHoldPos[1] + stepBob, carryHoldPos[2]],
      propRot: [carryHoldRot[0], carryHoldRot[1], s * (prof.loadClass === 'heavy' ? 0.04 : 0.015)],
      handRApproxPos: [0.22, carryHoldPos[1] - 0.04 + stepBob, carryHoldPos[2]],
      handLApproxPos: isOneHandBox
        ? [-0.23, 0.88, 0.1 - s * 0.18]
        : [-0.22, carryHoldPos[1] - 0.04 + stepBob, carryHoldPos[2]],
      joints: {
        lowerBodyWeight: 0,
        upperBodyWeight: 1.0,
        pelvisOffset: ZERO_VEC,
        pelvisRot: ZERO_VEC,
        spineRot: holdSpine,
        chestRot: holdChest,
        headRot: holdHead,
        upperArmLRot: holdArmL_U,
        forearmLRot: holdArmL_F,
        handLRot: ZERO_VEC,
        upperArmRRot: holdArmR_U,
        forearmRRot: holdArmR_F,
        handRRot: ZERO_VEC,
        thighLRot: ZERO_VEC,
        shinLRot: ZERO_VEC,
        footLRot: ZERO_VEC,
        thighRRot: ZERO_VEC,
        shinRRot: ZERO_VEC,
        footRRot: ZERO_VEC,
      },
    };
  }

  // phase === 'putdown' for two-handed / crate items: squat & lower smoothly right down to targetRelY
  const tPlace = subWindow(u, 0.0, 0.94);
  const endY = clamp(targetRelY + 0.14, 0.22, 1.44);
  const placeSquat = clamp((0.88 - endY) / 0.62, 0.06, 1.0);
  const sq = lerp(prof.loadClass === 'heavy' ? 0.12 : 0.02, placeSquat, tPlace);
  const lower = buildSquatLowerBody(sq, 1.0);
  const endPos: Vec3Tuple = [isOneHandBox ? 0.12 : 0.0, endY, 0.46];
  const endRot: Vec3Tuple = [carry === 'window' || carry === 'gypsum' ? 0 : -0.18, 0, 0];
  const pPos = lerp3(carryHoldPos, endPos, tPlace);
  const reachPitch = lerp(-1.22, -1.02, placeSquat);

  return {
    phase,
    carry,
    propVisible: u <= 0.95,
    propPos: pPos,
    propRot: lerp3(carryHoldRot, endRot, tPlace),
    handRApproxPos: [0.22, pPos[1] - 0.02, pPos[2] - 0.02],
    handLApproxPos: [-0.22, pPos[1] - 0.02, pPos[2] - 0.02],
    joints: {
      ...lower,
      upperBodyWeight: 1.0,
      spineRot: lerp3(holdSpine, [0.34 * placeSquat + 0.06, 0, 0], tPlace),
      chestRot: lerp3(holdChest, [0.22 * placeSquat + 0.04, 0, 0], tPlace),
      headRot: lerp3(holdHead, [-0.22 * placeSquat + 0.08, 0, 0], tPlace),
      upperArmLRot: lerp3(holdArmL_U, [reachPitch, 0.06, -0.06], tPlace),
      forearmLRot: lerp3(holdArmL_F, [-0.38, 0, 0], tPlace),
      handLRot: ZERO_VEC,
      upperArmRRot: lerp3(holdArmR_U, [reachPitch, -0.06, 0.06], tPlace),
      forearmRRot: lerp3(holdArmR_F, [-0.38, 0, 0], tPlace),
      handRRot: ZERO_VEC,
    },
  };
}
