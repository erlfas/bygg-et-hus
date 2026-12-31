import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CARRY_PHYSICS,
  PICKUP_HOIST_DURATION_SEC,
  resolveDepotPickupPos,
  resolveDepotStackTargetPos,
} from '../src/data/materialDepots';
import type { CarriedMaterialType } from '../src/data/workerBuildTracks';
import {
  evaluateCarryTransferKinematics,
  evaluateCraftWorkKinematics,
  getShoulderRestSpec,
} from '../src/components/three/carryBiomechanics';
import type { WorkerAction } from '../src/data/workerAssignments';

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

  it('drives active 3D target-aimed skeletal craft kinematics across all 8 WorkerActions and floor/wall/overhead poses', () => {
    const actions: WorkerAction[] = [
      'drill',
      'hammer',
      'trowel',
      'roller',
      'pipe',
      'measure',
      'inspect',
      'pour',
    ];

    for (const action of actions) {
      let minArmR = Infinity;
      let maxArmR = -Infinity;
      let minAux = Infinity;
      let maxAux = -Infinity;

      for (let s = 0; s < 16; s++) {
        const pose = evaluateCraftWorkKinematics({
          action,
          pose: 'stand',
          timeSec: s * 0.22,
          aimElev: 0.05,
          horizDist: 0.52,
        });
        assert.equal(pose.upperBodyWeight, 1.0);
        // Right upper arm must always be raised actively in front of body (< -0.30 rad), never hanging limp at 0!
        assert.ok(
          pose.upperArmRRot[0] < -0.3,
          `Action '${action}' allowed right arm to hang limp: upperArmR.x=${pose.upperArmRRot[0]}`
        );
        // Elbows must always stay naturally bent forward (< -0.12 rad), never hyper-extended backward
        assert.ok(pose.forearmRRot[0] <= -0.12 && pose.forearmLRot[0] <= -0.14);

        minArmR = Math.min(minArmR, pose.upperArmRRot[0]);
        maxArmR = Math.max(maxArmR, pose.upperArmRRot[0]);
        minAux = Math.min(minAux, pose.upperArmRRot[2] + pose.headRot[1]);
        maxAux = Math.max(maxAux, pose.upperArmRRot[2] + pose.headRot[1]);
      }

      const totalMotionSpan = (maxArmR - minArmR) + (maxAux - minAux);
      assert.ok(
        totalMotionSpan > 0.16,
        `Action '${action}' must exhibit visible active craft movement over time, got span=${totalMotionSpan.toFixed(3)} rad`
      );
    }

    // Target-height aiming verification: overhead reach vs chest wall vs kneeling floor joint
    const floorKneel = evaluateCraftWorkKinematics({
      action: 'roller',
      pose: 'kneel',
      timeSec: 0,
      aimElev: -0.85,
      horizDist: 0.48,
      isLowFloorTarget: true,
    });
    const wallStand = evaluateCraftWorkKinematics({
      action: 'roller',
      pose: 'stand',
      timeSec: 0,
      aimElev: 0.0,
      horizDist: 0.5,
    });
    const ceilingReach = evaluateCraftWorkKinematics({
      action: 'drill',
      pose: 'reach',
      timeSec: 0,
      aimElev: 0.85,
      horizDist: 0.45,
    });

    assert.ok(
      ceilingReach.upperArmRRot[0] < wallStand.upperArmRRot[0] - 0.45,
      `Overhead reach (${ceilingReach.upperArmRRot[0]}) must raise arms significantly higher than chest work (${wallStand.upperArmRRot[0]})`
    );
    assert.ok(
      floorKneel.spineRot[0] > wallStand.spineRot[0] + 0.15,
      'Kneeling floor work must lean spine forward toward the slab'
    );
  });

  it('orients hammer thumb-side up with forward striking poll, backward claw, and 3-joint proximal-to-distal wrist snap', () => {
    // Exact Three.js forward-kinematics chain matching worker_rigged.glb Hand_R + GlbWorkerModel portal + HandheldTool('hammer', glbGrip=true):
    // In worker_rigged.glb rest pose (facing +Z, +Y up):
    //   Hand_R local +X = (1, 0, 0), +Y (wrist->knuckles) = (0, -0.9806, +0.1961), +Z (pinky-back) = (0, -0.1961, -0.9806)
    const handBindMat = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, -0.98058, 0.19612),
      new THREE.Vector3(0, -0.19612, -0.98058)
    );
    const portalQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI * 0.52, 0, 0, 'XYZ'));
    const hammerLocalQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.08, 0, 0, 'XYZ'));

    const evalHammerVectors = (timeSec: number, aimElev: number) => {
      const k = evaluateCraftWorkKinematics({
        action: 'hammer',
        pose: 'stand',
        timeSec,
        aimElev,
        horizDist: 0.52,
      });

      // Sagittal pitch chain (+X_world axis across Spine -> Chest -> UpperArm_R -> Forearm_R -> Hand_R)
      const totalChainPitch =
        k.spineRot[0] +
        k.chestRot[0] +
        k.upperArmRRot[0] +
        k.forearmRRot[0] +
        k.handRRot[0];

      const chainQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), totalChainPitch);
      const handWorldQuat = new THREE.Quaternion()
        .setFromRotationMatrix(handBindMat)
        .premultiply(chainQuat)
        .multiply(portalQuat)
        .multiply(hammerLocalQuat);

      // In HandheldTool('hammer'): +Y is grip->head shaft, +Z is head->flat striking poll, -Z is curved V-claw
      const shaftDir = new THREE.Vector3(0, 1, 0).applyQuaternion(handWorldQuat).normalize();
      const strikeFaceDir = new THREE.Vector3(0, 0, 1).applyQuaternion(handWorldQuat).normalize();
      const clawDir = new THREE.Vector3(0, 0, -1).applyQuaternion(handWorldQuat).normalize();

      return { k, shaftDir, strikeFaceDir, clawDir };
    };

    // 1. Mid-pose wall stud check: hammer shaft MUST emerge UPWARD out the thumb side (+Y_world > 0.6), NEVER upside-down out pinky!
    //    And flat striking poll MUST face FORWARD (+Z_world > 0.6) while curved claw faces BACKWARD (-Z_world < -0.6)!
    const wallMid = evalHammerVectors(0.18 / 1.35, 0.05);
    assert.ok(
      wallMid.shaftDir.y > 0.6,
      `Hammer shaft must point UPWARD out thumb side of fist (never upside-down!), got shaftDir.y=${wallMid.shaftDir.y.toFixed(3)}`
    );
    assert.ok(
      wallMid.strikeFaceDir.z > 0.6 && wallMid.clawDir.z < -0.6,
      `Hammer striking poll must face forward (+Z=${wallMid.strikeFaceDir.z.toFixed(3)}) and claw backward (Z=${wallMid.clawDir.z.toFixed(3)})`
    );

    // 2. Low stake-driving check (Sindre Step 1 batter-board stake, aimElev = -0.52):
    //    - Wind-up peak (cyc ≈ 0.586 -> t = 0.586 / 1.35): wrist cocked back (< -0.40 rad), elbow deeply flexed (< -1.10 rad)
    //    - Impact instant (cyc ≈ 0.796 -> t = 0.796 / 1.35, right as the lagging wrist finishes snapping!):
    //      wrist snapped forward (> +0.42 rad), striking poll driving FORWARD & DOWNWARD onto stake top!
    const windup = evalHammerVectors(0.586 / 1.35, -0.52);
    const midWhip = evalHammerVectors(0.68 / 1.35, -0.52);
    const impact = evalHammerVectors(0.796 / 1.35, -0.52);

    assert.ok(windup.k.handRRot[0] < -0.4, `Wrist must cock hammer back during wind-up, got ${windup.k.handRRot[0]}`);
    // Verify proximal-to-distal whip lag: midway downswing (0.68), shoulder has advanced further toward impact than lagging wrist
    const shProgress =
      (windup.k.upperArmRRot[0] - midWhip.k.upperArmRRot[0]) /
      (windup.k.upperArmRRot[0] - impact.k.upperArmRRot[0]);
    const wrProgress =
      (midWhip.k.handRRot[0] - windup.k.handRRot[0]) /
      (impact.k.handRRot[0] - windup.k.handRRot[0]);
    assert.ok(
      shProgress > wrProgress + 0.15,
      `Shoulder (${shProgress.toFixed(2)}) must lead wrist (${wrProgress.toFixed(2)}) during proximal-to-distal whip`
    );
    assert.ok(impact.k.handRRot[0] > 0.42, `Wrist must snap hammer forward through impact, got ${impact.k.handRRot[0]}`);
    assert.ok(
      impact.k.handRRot[0] - windup.k.handRRot[0] > 0.78,
      'Carpenter wrist snap must exceed 45 degrees (0.78 rad) from cocked wind-up to impact'
    );
    assert.ok(
      windup.k.forearmRRot[0] < impact.k.forearmRRot[0] - 0.55,
      'Elbow must flex deeply on wind-up and whip open into impact'
    );
    assert.ok(
      impact.strikeFaceDir.y < -0.35 && impact.strikeFaceDir.z > 0.35,
      `At stake impact, flat striking poll must drive downward & forward onto stake top, got (${impact.strikeFaceDir.y.toFixed(3)}, ${impact.strikeFaceDir.z.toFixed(3)})`
    );
    assert.ok(
      impact.shaftDir.z > 0.5,
      `At stake impact, hammer shaft must swing forward toward stake (never backward), got shaftDir.z=${impact.shaftDir.z.toFixed(3)}`
    );
    // Left arm must stay in a natural low athletic counter-guard (not floating up in front of face!)
    assert.ok(
      impact.k.upperArmLRot[0] > -0.55,
      `Left arm during low standing stake-driving must stay in calm counter-guard, got upperArmL.x=${impact.k.upperArmLRot[0]}`
    );
  });
});
