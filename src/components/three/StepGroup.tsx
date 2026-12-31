import React, { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { getGhostMaterial } from './ghostMaterials';

/**
 * Traverses a 3D subtree and enables crisp architectural `castShadow` & `receiveShadow`
 * on all solid 3D meshes (including `InstancedMesh` and `SkinnedMesh`), while letting
 * sunlight stream cleanly through window glass, water, ghosted steps, and unlit callouts!
 */
export function applyArchitecturalShadows(root: THREE.Object3D, isGhost = false): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const rawMat = (obj.userData.__origMaterial ?? obj.material) as
      | THREE.Material
      | THREE.Material[]
      | undefined;
    const primaryMat = Array.isArray(rawMat) ? rawMat[0] : rawMat;
    if (!primaryMat) return;

    const isBasicOrShadow =
      primaryMat instanceof THREE.MeshBasicMaterial ||
      primaryMat instanceof THREE.ShadowMaterial;
    const isTranslucent =
      primaryMat.transparent && typeof primaryMat.opacity === 'number' && primaryMat.opacity < 0.72;
    const isThin2DPlane =
      obj.geometry instanceof THREE.PlaneGeometry ||
      obj.geometry instanceof THREE.RingGeometry ||
      obj.geometry instanceof THREE.CircleGeometry;
    const isNoCast = Boolean(obj.userData?.noCastShadow);

    obj.receiveShadow = !isBasicOrShadow;
    obj.castShadow = !isGhost && !isBasicOrShadow && !isTranslucent && !isThin2DPlane && !isNoCast;
  });
}

/**
 * Lightweight wrapper enabling architectural cast/receive shadows on non-step 3D subtrees
 * (site props, unloaded material depots, scaffolding, Floor-Pour simulator, and Macro cutaways).
 */
export const ShadowGroup: React.FC<{
  watchKey?: string | number;
  children: React.ReactNode;
}> = ({ watchKey, children }) => {
  const ref = useRef<THREE.Group | null>(null);
  useLayoutEffect(() => {
    if (ref.current) {
      applyArchitecturalShadows(ref.current, false);
    }
  }, [watchKey]);
  return <group ref={ref}>{children}</group>;
};

interface StepGroupProps {
  stepId: number;
  currentStep: number;
  highlightNewOnly: boolean;
  children: React.ReactNode;
}

/**
 * Wraps a single construction step's 3D meshes.
 * - Automatically enables `castShadow` & `receiveShadow` across all opaque building elements.
 * - When `highlightNewOnly` is active, previous steps (`stepId < currentStep`)
 *   become translucent architectural ghosts (which do not block sunlight on the active step!).
 */
export const StepGroup: React.FC<StepGroupProps> = ({
  stepId,
  currentStep,
  highlightNewOnly,
  children,
}) => {
  const groupRef = useRef<THREE.Group | null>(null);
  const isGhost = highlightNewOnly && stepId < currentStep;

  useLayoutEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;

    grp.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!obj.userData.__origMaterial) {
        obj.userData.__origMaterial = obj.material;
      }
      const orig = obj.userData.__origMaterial as THREE.Material | THREE.Material[];
      if (!Array.isArray(orig)) {
        obj.material = isGhost ? getGhostMaterial(orig) : orig;
      }
    });

    applyArchitecturalShadows(grp, isGhost);
  }, [isGhost, currentStep, highlightNewOnly]);

  return <group ref={groupRef}>{children}</group>;
};
