import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { TRADE_STYLES, WorkerTrade } from '../../data/workerAssignments';

export type CustomWorkerManifest = Record<string, string>;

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
  isPaused?: boolean;
  toolNode?: React.ReactNode;
  carriedNode?: React.ReactNode;
}

/**
 * Renders a Blender/glTF skeletal-rigged `.glb` worker:
 * - Uses `SkeletonUtils.clone` so multiple workers animate independently with zero shared-bone conflicts
 * - Auto-normalizes height cleanly to 1.76 m and seats boot soles flush at Y = 0.00
 * - Clones & tints trade-specific materials (`JacketMat`, `PantsMat`, `HelmetMat`, `AccentMat`) cleanly per trade
 * - Smoothly crossfades embedded Blender NLA clips (`Carry`, `Walk`, `Kneel`, `Work`)
 * - Portals live Three.js `<HandheldTool>` directly onto the `Hand_R` bone & `<CarriedMaterialProp>` onto `Chest`!
 */
const GlbRigInner: React.FC<GlbRigProps> = ({
  url,
  trade,
  isWalking,
  isKneeling,
  isCarrying = false,
  isPaused = false,
  toolNode,
  carriedNode,
}) => {
  const group = useRef<THREE.Group | null>(null);
  const { scene, animations } = useGLTF(url);

  const { normalized, clonedMats, handRBone, chestBone } = useMemo(() => {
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

    const handR = clone.getObjectByName('Hand_R') ?? null;
    const chest = clone.getObjectByName('Chest') ?? null;

    return {
      normalized: clone,
      clonedMats: Array.from(matCache.values()),
      handRBone: handR,
      chestBone: chest,
    };
  }, [scene, trade]);

  useEffect(() => {
    return () => {
      clonedMats.forEach((m) => m.dispose());
    };
  }, [clonedMats]);

  // Bind THREE.AnimationMixer directly to the cloned SkeletonUtils rig (100% deterministic, zero ref-timing race!)
  const { mixer, actions } = useMemo(() => {
    const m = new THREE.AnimationMixer(normalized);
    const map: Record<string, THREE.AnimationAction> = {};
    animations.forEach((clip) => {
      map[clip.name] = m.clipAction(clip);
    });
    return { mixer: m, actions: map };
  }, [normalized, animations]);

  useEffect(() => {
    activeClipRef.current = null;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(normalized);
    };
  }, [mixer, normalized]);

  useFrame((_, rawDelta) => {
    mixer.update(Math.min(rawDelta, 0.05));
  });

  const hasClips = animations && animations.length > 0;
  const activeClipRef = useRef<string | null>(null);

  useEffect(() => {
    const names = Object.keys(actions);
    if (names.length === 0) return;

    // Search patterns in strict priority order (e.g. 'kneel' MUST beat fallback 'work'!)
    const pick = (patterns: string[]) => {
      for (const p of patterns) {
        const hit = names.find((n) => n.toLowerCase().includes(p));
        if (hit) return hit;
      }
      return undefined;
    };

    const targetName =
      isCarrying && isWalking
        ? pick(['carry', 'hold', 'walk']) ?? names[0]
        : isWalking
        ? pick(['walk', 'run', 'move', 'stride']) ?? names[0]
        : isKneeling
        ? pick(['kneel', 'crouch', 'squat', 'work']) ?? names[0]
        : pick(['work', 'hammer', 'drill', 'type', 'idle']) ?? names[0];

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
          act.fadeOut(0.14);
        }
      });

      nextAct.stopFading();
      nextAct.enabled = true;
      nextAct.reset();
      nextAct.setEffectiveWeight(1);
      if (!isPaused && prevName) {
        nextAct.fadeIn(0.14);
      }
      nextAct.play();
      activeClipRef.current = targetName;
    }

    nextAct.timeScale = isPaused ? 0 : 1;
    // Force immediate skeletal evaluation even on paused/scrubbed frames
    mixer.update(0.016);
  }, [mixer, actions, isWalking, isKneeling, isCarrying, isPaused]);

  // Fallback gentle tilt if a custom static `.glb` has no embedded armature clips
  const staticTilt = !hasClips && isKneeling ? 0.28 : 0;
  const staticDrop = !hasClips && isKneeling ? -0.18 : 0;

  return (
    <group ref={group} position={[0, staticDrop, 0]} rotation={[staticTilt, 0, 0]}>
      <primitive object={normalized} />
      {toolNode &&
        handRBone &&
        createPortal(
          <group position={[0, 0.055, 0.015]} rotation={[Math.PI * 0.45, 0, 0]}>
            {toolNode}
          </group>,
          handRBone
        )}
      {carriedNode &&
        chestBone &&
        createPortal(
          <group position={[0, -0.1, 0.08]}>{carriedNode}</group>,
          chestBone
        )}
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
  isPaused,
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
      isPaused={isPaused}
      toolNode={toolNode}
      carriedNode={carriedNode}
    />
  </Suspense>
);
