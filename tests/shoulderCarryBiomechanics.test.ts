import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CARRY_PHYSICS,
  PICKUP_HOIST_DURATION_SEC,
  resolveDepotPickupPos,
  resolveDepotStackTargetPos,
} from '../src/data/materialDepots';
import type { CarriedMaterialType } from '../src/data/workerBuildTracks';
import {
  evaluateCarryTransferKinematics,
  getShoulderRestSpec,
} from '../src/components/three/carryBiomechanics';

describe('Three-Phase Pickup -> Right-Shoulder Carry -> Put-Down Biomechanics', () => {
  it('assigns shoulderCarry to all elongated linear building materials with wide hard-hat clearance', () => {
    const elongatedShoulderTypes: CarriedMaterialType[] = [
      'beam',
      'timber',
      'cladding',
      'batten',
      'rebar',
      'pipe',
      'parquet',
      'membrane',
    ];

    for (const mat of elongatedShoulderTypes) {
      assert.equal(
        CARRY_PHYSICS[mat].shoulderCarry,
        true,
        `Elongated material '${mat}' must use realistic right-shoulder carry`
      );
      const spec = getShoulderRestSpec(mat);
      const innerEdgeX = spec.pos[0] - spec.halfWidthX;
      assert.ok(
        innerEdgeX >= 0.185,
        `Shoulder-carried '${mat}' inner edge x=${innerEdgeX.toFixed(3)} m must clear hard-hat & earmuff (x <= 0.145 m)`
      );
      const bottomEdgeY = spec.pos[1] - spec.halfHeightY;
      assert.ok(
        bottomEdgeY >= 1.395 && bottomEdgeY <= 1.425,
        `Shoulder-carried '${mat}' underside y=${bottomEdgeY.toFixed(3)} m must rest flush on shoulder pad (~1.405 m)`
      );
    }

    assert.ok(PICKUP_HOIST_DURATION_SEC >= 1.0 && PICKUP_HOIST_DURATION_SEC <= 1.8);
  });

  it('animates continuous squat-lift & shoulder hoist from material pile height up onto the right shoulder', () => {
    const stackTarget = resolveDepotStackTargetPos(7, 'beam', resolveDepotPickupPos(7, 'beam', [0, 2.8, 0], 0));
    assert.ok(stackTarget.every(Number.isFinite));

    // 1. Before hands reach stack (u = 0.08): empty hands bending down, prop not yet detached from stack
    const reachDown = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'pickup',
      phaseProgress: 0.08,
      gaitPhase: 0,
      isWalking: false,
      stackRelY: 0.32,
    });
    assert.equal(reachDown.propVisible, false);

    // 2. Grasp on stack (u = 0.20): deep closed-chain knee squat + spine forward hinge, prop grasped low at stack height
    const grasp = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'pickup',
      phaseProgress: 0.2,
      gaitPhase: 0,
      isWalking: false,
      stackRelY: 0.32,
    });
    assert.equal(grasp.propVisible, true);
    assert.ok(grasp.propPos[1] < 0.42, `Material must start low on the stack, got y=${grasp.propPos[1]}`);
    assert.ok(grasp.joints.pelvisOffset[1] < -0.18, 'Worker must visibly squat down to grasp from stack');
    // Closed-chain flat-boot check: pelvisRot + thighLRot + shinLRot + footLRot == 0 so boot soles stay flat!
    const bootPitchSum =
      grasp.joints.pelvisRot[0] +
      grasp.joints.thighLRot[0] +
      grasp.joints.shinLRot[0] +
      grasp.joints.footLRot[0];
    assert.ok(
      Math.abs(bootPitchSum - 0.12 * Math.abs(grasp.joints.pelvisOffset[1] / 0.285)) < 0.05,
      `Boots must remain nearly level with floor during squat, pitchSum=${bootPitchSum}`
    );

    // 3. Mid-lift at chest (u = 0.52) -> Hoist crest over shoulder (u = 0.80) -> Seated on right shoulder (u = 1.0)
    const chest = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'pickup',
      phaseProgress: 0.52,
      gaitPhase: 0,
      isWalking: false,
      stackRelY: 0.32,
    });
    const crest = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'pickup',
      phaseProgress: 0.8,
      gaitPhase: 0,
      isWalking: false,
      stackRelY: 0.32,
    });
    const seated = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'pickup',
      phaseProgress: 1.0,
      gaitPhase: 0,
      isWalking: false,
      stackRelY: 0.32,
    });

    assert.ok(
      grasp.propPos[1] < chest.propPos[1] && chest.propPos[1] < crest.propPos[1],
      `Plank must lift monotonically from stack (${grasp.propPos[1]}) -> chest (${chest.propPos[1]}) -> shoulder crest (${crest.propPos[1]})`
    );
    assert.ok(crest.propPos[1] > seated.propPos[1], 'Hoist arc must clear top of shoulder before settling onto pad');
    assert.ok(Math.abs(seated.propPos[0] - 0.252) < 1e-4);
  });

  it('keeps raised right-hand shoulder grip active during carryWalk even when paused, and lowers smoothly on putdown', () => {
    const walkState = evaluateCarryTransferKinematics({
      carry: 'timber',
      phase: 'carryWalk',
      phaseProgress: 0.5,
      gaitPhase: 1.1,
      isWalking: true,
    });
    const pausedState = evaluateCarryTransferKinematics({
      carry: 'timber',
      phase: 'carryWalk',
      phaseProgress: 0.5,
      gaitPhase: 1.1,
      isWalking: false,
    });

    // Right arm must remain raised forward & upward gripping the shouldered plank whether walking or paused!
    for (const st of [walkState, pausedState]) {
      assert.equal(st.propVisible, true);
      assert.equal(st.joints.upperBodyWeight, 1.0);
      assert.ok(st.joints.upperArmRRot[0] < -0.95, `Right upper arm must stay raised forward (${st.joints.upperArmRRot[0]})`);
      assert.ok(st.joints.forearmRRot[0] < -1.2, `Right elbow must stay flexed upward onto plank (${st.joints.forearmRRot[0]})`);
      assert.ok(
        Math.hypot(st.handRApproxPos[0] - st.propPos[0], st.handRApproxPos[1] - st.propPos[1]) < 0.08,
        'Right gloved hand must remain locked onto the shouldered plank'
      );
    }

    // Put-down Case A: low floor sill / joist (targetRelY = 0.08 m) -> unshoulders & squats all the way down to floor
    const floorStart = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'putdown',
      phaseProgress: 0.0,
      gaitPhase: 0,
      isWalking: false,
      targetRelY: 0.08,
    });
    const floorEnd = evaluateCarryTransferKinematics({
      carry: 'beam',
      phase: 'putdown',
      phaseProgress: 0.92,
      gaitPhase: 0,
      isWalking: false,
      targetRelY: 0.08,
    });
    assert.ok(floorStart.propPos[1] > 1.45);
    assert.ok(floorEnd.propPos[1] < 0.3, `Floor sill putdown must lower beam near floor, got y=${floorEnd.propPos[1]}`);
    assert.ok(floorEnd.joints.pelvisOffset[1] < -0.2, 'Worker must squat deeply when setting down a floor sill/joist');

    // Put-down Case B: vertical wall stud (targetRelY = 1.15 m) -> unshoulders & tilts stud upright (rx -> pi/2)
    const studEnd = evaluateCarryTransferKinematics({
      carry: 'timber',
      phase: 'putdown',
      phaseProgress: 0.93,
      gaitPhase: 0,
      isWalking: false,
      targetRelY: 1.15,
    });
    assert.ok(
      Math.abs(studEnd.propRot[0] - Math.PI * 0.5) < 0.04,
      `Wall stud putdown must tilt timber upright to ~90 deg, got rx=${studEnd.propRot[0]}`
    );
  });
});
