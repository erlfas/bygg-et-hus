import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { TRADE_STYLES, WorkerTrade } from '../../data/workerAssignments';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import type { CarryTransferKinematicsState, Vec3Tuple } from './carryBiomechanics';

export type CustomWorkerManifest = Record<string, string>;

export type GlbCarryAnimMode =
  | 'none'
  | 'heavy'
  | 'shoulder'
  | 'medium'
  | 'light_onehand'
  | 'light_bulk';

let cachedManifestPromise: Promise<CustomWorkerManifest> | null = null;

/**
 * Loads `public/models/manifest.json` once per session (zero 404 console spam!).
 * Supports Blender-exported rigged `.glb` workers (or Tripo3D / Meshy / Mixamo `.glb` characters).
 */
export function loadCustomWorkerManifest(): Promise<CustomWorkerManifest> {
  if (!cachedManifestPromise) {
    cachedManifestPromise = fetch('/models/manifest.json')
      .then((res) => (res.ok ? res.json() : { models: {} }))
      .then((data) => (data && typeof data.models === 'object' ? data.models : {}))
      .catch(() => ({}));
  }
  return cachedManifestPromise;
}

export function resolveCustomModelUrl(
  manifest: CustomWorkerManifest,
  trade: WorkerTrade
): string | null {
  const file = manifest[trade] || manifest.default;
  if (!file) return null;
  return `/models/${file}`;
}

interface GlbRigProps {
  url: string;
  trade?: WorkerTrade;
  isWalking: boolean;
  isKneeling: boolean;
  isCarrying?: boolean;
  carryAnimMode?: GlbCarryAnimMode;
  isPaused?: boolean;
  /** Real-time multiplier so footstep frequency matches actual ground speed m/s (zero boot skating!) */
  walkCadenceRef?: React.MutableRefObject<number>;
  /** 0..1 pickup/putdown knee-bend squat factor when lifting heavy material from a pile */
  crouchRef?: React.MutableRefObject<number>;
  /** 60 FPS three-phase pickup -> shoulder-carry -> put-down kinematics & joint override state */
  carryTransferRef?: React.MutableRefObject<CarryTransferKinematicsState>;
  toolNode?: React.ReactNode;
  carriedNode?: React.ReactNode;
}

const RIG_BONE_NAMES = [
  'Pelvis',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'UpperArm_L',
  'Forearm_L',
  'Hand_L',
  'UpperArm_R',
  'Forearm_R',
  'Hand_R',
  'Thigh_L',
  'Shin_L',
  'Foot_L',
  'Thigh_R',
  'Shin_R',
  'Foot_R',
] as const;

type RigBoneName = (typeof RIG_BONE_NAMES)[number];

const _tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _deltaQuat = new THREE.Quaternion();
const _targetQuat = new THREE.Quaternion();

function applyBoneEulerOverride(
  bone: THREE.Object3D | undefined,
  bindQuat: THREE.Quaternion | undefined,
  rot: Vec3Tuple,
  weight: number
): void {
  if (!bone || !bindQuat || weight <= 1e-4) return;
  _tmpEuler.set(rot[0], rot[1], rot[2], 'XYZ');
  _targetQuat.copy(bindQuat).multiply(_deltaQuat.setFromEuler(_tmpEuler));
  if (weight >= 0.999) {
    bone.quaternion.copy(_targetQuat);
  } else {
    bone.quaternion.slerp(_targetQuat, weight);
  }
}

/**
 * Renders a Blender/glTF skeletal-rigged `.glb` worker:
 * - Uses `SkeletonUtils.clone` so multiple workers animate independently with zero shared-bone conflicts
 * - Auto-normalizes height cleanly to 1.76 m and seats boot soles flush at Y = 0.00
 * - Clones & tints trade-specific materials (`JacketMat`, `PantsMat`, `HelmetMat`, `AccentMat`) cleanly per trade
 * - Smoothly crossfades embedded Blender NLA clips (`CarryHeavy`, `CarryShoulder`, `CarryLight`, `CarryLightBulk`, `Carry`, `Walk`, `Kneel`, `Work`)
 * - Applies continuous 60 FPS skeletal pickup, right-shoulder grip, and put-down kinematics while keeping boots planted flat on the floor!
 */
const GlbRigInner: React.FC<GlbRigProps> = ({
  url,
  trade,
  isWalking,
  isKneeling,
  isCarrying = false,
  carryAnimMode = 'none',
  isPaused = false,
  walkCadenceRef,
  carryTransferRef,
  toolNode,
  carriedNode,
}) => {
  const group = useRef<THREE.Group | null>(null);
  const carriedHolderRef = useRef<THREE.Group | null>(null);
  const { scene, animations } = useGLTF(url);

  const { normalized, clonedMats, handRBone, rigBones, bindQuats, pelvisBindPos } = useMemo(() => {
    const clone = cloneSkinned(scene) as THREE.Group;
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const targetHeight = 1.76;
    const scaleFactor = size.y > 0.001 ? targetHeight / size.y : 1;

    clone.scale.setScalar(scaleFactor);
    clone.position.set(
      -center.x * scaleFactor,
      -box.min.y * scaleFactor,
      -center.z * scaleFactor
    );

    const style = trade ? TRADE_STYLES[trade] : null;
    const matCache = new Map<THREE.Material, THREE.Material>();

    const tintMaterial = (orig: THREE.Material): THREE.Material => {
      const existing = matCache.get(orig);
      if (existing) return existing;
      const m = orig.clone();
      if (m instanceof THREE.MeshStandardMaterial) {
        m.envMapIntensity = 1.15;
        if (style) {
          if (m.name === 'JacketMat') m.color.set(style.jacketColor);
          else if (m.name === 'PantsMat') m.color.set(style.pantsColor);
          else if (m.name === 'HelmetMat') m.color.set(style.helmetColor);
          else if (m.name === 'AccentMat') m.color.set(style.accentColor);
        }
        if (m.name === 'SkinMat') {
          applySubsurfaceScattering(m, SSS_PRESETS.skin);
        } else if (m.name === 'HelmetMat') {
          applySubsurfaceScattering(m, {
            ...SSS_PRESETS.hdpePlastic,
            scatterColor: style ? style.helmetColor : '#fef3c7',
          });
        } else if (m.name === 'JacketMat' || m.name === 'PantsMat') {
          applySubsurfaceScattering(m, {
            ...SSS_PRESETS.wovenTextile,
            scatterColor: m.color.clone(),
            strength: 0.28,
            translucency: 0.2,
            thinPass: 0.06,
          });
        }
      }
      matCache.set(orig, m);
      return m;
    };

    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.frustumCulled = false;
        if (Array.isArray(child.material)) {
          child.material = child.material.map(tintMaterial);
        } else if (child.material) {
          child.material = tintMaterial(child.material);
        }
      }
    });

    const bones: Partial<Record<RigBoneName, THREE.Object3D>> = {};
    const bQuats: Partial<Record<RigBoneName, THREE.Quaternion>> = {};
    for (const bName of RIG_BONE_NAMES) {
      const obj = clone.getObjectByName(bName);
      if (obj) {
        bones[bName] = obj;
        bQuats[bName] = obj.quaternion.clone();
      }
    }
    const pBindPos = bones.Pelvis ? bones.Pelvis.position.clone() : new THREE.Vector3(0, 0.89, 0);

    return {
      normalized: clone,
      clonedMats: Array.from(matCache.values()),
      handRBone: bones.Hand_R ?? null,
      rigBones: bones,
      bindQuats: bQuats,
      pelvisBindPos: pBindPos,
    };
  }, [scene, trade]);

  useEffect(() => {
    return () => {
      clonedMats.forEach((m) => m.dispose());
    };
  }, [clonedMats]);

  const { mixer, actions } = useMemo(() => {
    const m = new THREE.AnimationMixer(normalized);
    const map: Record<string, THREE.AnimationAction> = {};
    animations.forEach((clip) => {
      map[clip.name] = m.clipAction(clip);
    });
    return { mixer: m, actions: map };
  }, [normalized, animations]);

  const activeClipRef = useRef<string | null>(null);

  useEffect(() => {
    activeClipRef.current = null;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(normalized);
    };
  }, [mixer, normalized]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const cadence = isPaused ? 0 : isWalking ? (walkCadenceRef ? walkCadenceRef.current : 1) : isCarrying ? 0 : 1;
    mixer.update(dt * cadence);

    const ct = carryTransferRef?.current;
    if (ct && (ct.joints.lowerBodyWeight > 1e-4 || ct.joints.upperBodyWeight > 1e-4)) {
      const j = ct.joints;
      const lbW = j.lowerBodyWeight;
      const ubW = j.upperBodyWeight;

      if (lbW > 1e-4 && rigBones.Pelvis) {
        rigBones.Pelvis.position.set(
          THREE.MathUtils.lerp(rigBones.Pelvis.position.x, pelvisBindPos.x + j.pelvisOffset[0], lbW),
          THREE.MathUtils.lerp(rigBones.Pelvis.position.y, pelvisBindPos.y + j.pelvisOffset[1], lbW),
          THREE.MathUtils.lerp(rigBones.Pelvis.position.z, pelvisBindPos.z + j.pelvisOffset[2], lbW)
        );
        applyBoneEulerOverride(rigBones.Pelvis, bindQuats.Pelvis, j.pelvisRot, lbW);
        applyBoneEulerOverride(rigBones.Thigh_L, bindQuats.Thigh_L, j.thighLRot, lbW);
        applyBoneEulerOverride(rigBones.Shin_L, bindQuats.Shin_L, j.shinLRot, lbW);
        applyBoneEulerOverride(rigBones.Foot_L, bindQuats.Foot_L, j.footLRot, lbW);
        applyBoneEulerOverride(rigBones.Thigh_R, bindQuats.Thigh_R, j.thighRRot, lbW);
        applyBoneEulerOverride(rigBones.Shin_R, bindQuats.Shin_R, j.shinRRot, lbW);
        applyBoneEulerOverride(rigBones.Foot_R, bindQuats.Foot_R, j.footRRot, lbW);
      }

      if (ubW > 1e-4) {
        applyBoneEulerOverride(rigBones.Spine, bindQuats.Spine, j.spineRot, ubW);
        applyBoneEulerOverride(rigBones.Chest, bindQuats.Chest, j.chestRot, ubW);
        applyBoneEulerOverride(rigBones.Head, bindQuats.Head, j.headRot, ubW);
        applyBoneEulerOverride(rigBones.UpperArm_L, bindQuats.UpperArm_L, j.upperArmLRot, ubW);
        applyBoneEulerOverride(rigBones.Forearm_L, bindQuats.Forearm_L, j.forearmLRot, ubW);
        applyBoneEulerOverride(rigBones.Hand_L, bindQuats.Hand_L, j.handLRot, ubW);
        applyBoneEulerOverride(rigBones.UpperArm_R, bindQuats.UpperArm_R, j.upperArmRRot, ubW);
        applyBoneEulerOverride(rigBones.Forearm_R, bindQuats.Forearm_R, j.forearmRRot, ubW);
        applyBoneEulerOverride(rigBones.Hand_R, bindQuats.Hand_R, j.handRRot, ubW);
      }
    }

    if (carriedHolderRef.current) {
      if (ct && ct.propVisible && ct.carry !== 'none') {
        carriedHolderRef.current.visible = true;
        carriedHolderRef.current.position.set(ct.propPos[0], ct.propPos[1], ct.propPos[2]);
        carriedHolderRef.current.rotation.set(ct.propRot[0], ct.propRot[1], ct.propRot[2]);
      } else {
        carriedHolderRef.current.visible = false;
      }
    }
  });

  const hasClips = animations && animations.length > 0;

  useEffect(() => {
    const names = Object.keys(actions);
    if (names.length === 0) return;

    const exactOrSub = (exactList: string[], subPatterns: string[]) => {
      for (const ex of exactList) {
        const hit = names.find((n) => n.toLowerCase() === ex.toLowerCase());
        if (hit) return hit;
      }
      for (const p of subPatterns) {
        const hit = names.find((n) => n.toLowerCase().includes(p));
        if (hit) return hit;
      }
      return undefined;
    };

    let targetName: string;
    if (isCarrying) {
      if (carryAnimMode === 'heavy') {
        targetName = exactOrSub(['CarryHeavy'], ['carryheavy', 'carry', 'walk']) ?? names[0];
      } else if (carryAnimMode === 'shoulder') {
        targetName = exactOrSub(['CarryShoulder'], ['carryshoulder', 'carryheavy', 'carry']) ?? names[0];
      } else if (carryAnimMode === 'light_onehand') {
        targetName = exactOrSub(['CarryLight'], ['carrylight', 'walk']) ?? names[0];
      } else if (carryAnimMode === 'light_bulk') {
        targetName = exactOrSub(['CarryLightBulk'], ['carrylightbulk', 'carry', 'walk']) ?? names[0];
      } else {
        targetName = exactOrSub(['Carry'], ['carry', 'hold', 'walk']) ?? names[0];
      }
    } else if (isWalking) {
      targetName = exactOrSub(['Walk'], ['walk', 'run', 'move', 'stride']) ?? names[0];
    } else if (isKneeling) {
      targetName = exactOrSub(['Kneel'], ['kneel', 'crouch', 'squat', 'work']) ?? names[0];
    } else {
      targetName = exactOrSub(['Work'], ['work', 'hammer', 'drill', 'type', 'idle']) ?? names[0];
    }

    const prevName = activeClipRef.current;
    const nextAct = actions[targetName];
    if (!nextAct) return;

    if (prevName !== targetName) {
      Object.entries(actions).forEach(([name, act]) => {
        if (!act || name === targetName) return;
        act.stopFading();
        if (isPaused) {
          act.stop();
        } else if (act.isRunning()) {
          act.fadeOut(0.16);
        }
      });

      nextAct.stopFading();
      nextAct.enabled = true;
      nextAct.reset();
      nextAct.setEffectiveWeight(1);
      if (!isPaused && prevName) {
        nextAct.fadeIn(0.16);
      }
      nextAct.play();
      activeClipRef.current = targetName;
    }

    nextAct.timeScale = isPaused || (isCarrying && !isWalking) ? 0 : 1;
    mixer.update(0.016);
  }, [mixer, actions, isWalking, isKneeling, isCarrying, carryAnimMode, isPaused]);

  const staticTilt = !hasClips && isKneeling ? 0.28 : 0;
  const staticDrop = !hasClips && isKneeling ? -0.18 : 0;

  return (
    <group ref={group} position={[0, staticDrop, 0]} rotation={[staticTilt, 0, 0]}>
      <primitive object={normalized} />
      {toolNode &&
        handRBone &&
        createPortal(
          <group position={[0.007, 0.044, -0.008]} rotation={[-Math.PI * 0.52, 0, 0]}>
            {toolNode}
          </group>,
          handRBone
        )}
      <group ref={carriedHolderRef} visible={false}>
        {carriedNode}
      </group>
    </group>
  );
};

useGLTF.preload('/models/worker_rigged.glb');

export const GlbWorkerModel: React.FC<GlbRigProps & { fallback: React.ReactNode }> = ({
  url,
  trade,
  isWalking,
  isKneeling,
  isCarrying,
  carryAnimMode,
  isPaused,
  walkCadenceRef,
  crouchRef,
  carryTransferRef,
  toolNode,
  carriedNode,
  fallback,
}) => (
  <Suspense fallback={fallback}>
    <GlbRigInner
      url={url}
      trade={trade}
      isWalking={isWalking}
      isKneeling={isKneeling}
      isCarrying={isCarrying}
      carryAnimMode={carryAnimMode}
      isPaused={isPaused}
      walkCadenceRef={walkCadenceRef}
      crouchRef={crouchRef}
      carryTransferRef={carryTransferRef}
      toolNode={toolNode}
      carriedNode={carriedNode}
    />
  </Suspense>
);
