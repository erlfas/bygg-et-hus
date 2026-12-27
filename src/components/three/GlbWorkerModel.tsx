import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useAnimations, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { WorkerTrade } from '../../data/workerAssignments';

export type CustomWorkerManifest = Record<string, string>;

let cachedManifestPromise: Promise<CustomWorkerManifest> | null = null;

/**
 * Loads `public/models/manifest.json` once per session (zero 404 console spam!).
 * Users can drop Tripo3D / Meshy / Mixamo `.glb` characters in `public/models/` and register them there.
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
  isWalking: boolean;
  isKneeling: boolean;
}

/**
 * Auto-normalizes ANY Tripo3D / Meshy / Mixamo `.glb` character:
 * - Scales bounding box height cleanly to 1.76 m (realistic adult height)
 * - Shifts feet flush to Y = 0.00 so boots never sink or float
 * - Enables crisp castShadow / receiveShadow & balanced PBR reflections
 * - Smoothly crossfades Walk / Kneel / Work / Idle clips if present,
 *   OR applies subtle organic procedural bob/lean if the `.glb` is a static mesh!
 */
const GlbRigInner: React.FC<GlbRigProps> = ({ url, isWalking, isKneeling }) => {
  const group = useRef<THREE.Group | null>(null);
  const { scene, animations } = useGLTF(url);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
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

    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material && !Array.isArray(child.material) && 'envMapIntensity' in child.material) {
          (child.material as THREE.MeshStandardMaterial).envMapIntensity = 1.15;
        }
      }
    });

    return clone;
  }, [scene]);

  const { actions } = useAnimations(animations, group);
  const hasClips = animations && animations.length > 0;

  useEffect(() => {
    const names = Object.keys(actions);
    if (names.length === 0) return;

    const pick = (patterns: string[]) =>
      names.find((n) => patterns.some((p) => n.toLowerCase().includes(p)));

    const targetName = isWalking
      ? pick(['walk', 'run', 'move', 'stride']) ?? names[0]
      : isKneeling
      ? pick(['kneel', 'crouch', 'squat', 'work', 'hammer', 'drill']) ?? names[0]
      : pick(['work', 'hammer', 'drill', 'type', 'idle']) ?? names[0];

    Object.entries(actions).forEach(([name, act]) => {
      if (!act) return;
      if (name === targetName) {
        act.reset().fadeIn(0.25).play();
      } else {
        act.fadeOut(0.2);
      }
    });
  }, [actions, isWalking, isKneeling]);

  // If the user's Tripo3D model has no embedded skeleton clips yet, give it a gentle crouch/lean!
  const staticTilt = !hasClips && isKneeling ? 0.28 : 0;
  const staticDrop = !hasClips && isKneeling ? -0.18 : 0;

  return (
    <group ref={group} position={[0, staticDrop, 0]} rotation={[staticTilt, 0, 0]}>
      <primitive object={normalized} />
    </group>
  );
};

export const GlbWorkerModel: React.FC<GlbRigProps & { fallback: React.ReactNode }> = ({
  url,
  isWalking,
  isKneeling,
  fallback,
}) => (
  <Suspense fallback={fallback}>
    <GlbRigInner url={url} isWalking={isWalking} isKneeling={isKneeling} />
  </Suspense>
);
