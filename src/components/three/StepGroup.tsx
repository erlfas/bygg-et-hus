import React, { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';

const ghostMaterialCache = new WeakMap<THREE.Material, THREE.Material>();

export function syncGhostClippingPlanes(orig: THREE.Material, planes: THREE.Plane[]) {
  const cached = ghostMaterialCache.get(orig);
  if (cached) {
    const prevCount = cached.clippingPlanes?.length ?? 0;
    cached.clippingPlanes = planes;
    if (prevCount !== planes.length) {
      cached.needsUpdate = true;
    }
  }
}

function getGhostMaterial(orig: THREE.Material): THREE.Material {
  let cached = ghostMaterialCache.get(orig);
  if (!cached) {
    const clone = orig.clone();
    clone.transparent = true;
    clone.opacity = 0.14;
    clone.depthWrite = false;
    if ('color' in clone && clone.color instanceof THREE.Color) {
      clone.color = clone.color.clone().lerp(new THREE.Color('#94a3b8'), 0.6);
    }
    ghostMaterialCache.set(orig, clone);
    cached = clone;
  }
  // Keep clipping planes synchronized with zero unnecessary shader recompiles!
  const prevCount = cached.clippingPlanes?.length ?? 0;
  const nextPlanes = orig.clippingPlanes ?? [];
  cached.clippingPlanes = nextPlanes;
  if (prevCount !== nextPlanes.length) {
    cached.needsUpdate = true;
  }
  return cached;
}

interface StepGroupProps {
  stepId: number;
  currentStep: number;
  highlightNewOnly: boolean;
  children: React.ReactNode;
}

/**
 * Wraps a single construction step's 3D meshes.
 * When `highlightNewOnly` is active, previous steps (`stepId < currentStep`)
 * automatically become translucent architectural ghosts so newly added elements pop!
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
      if (Array.isArray(orig)) return;

      if (isGhost) {
        obj.material = getGhostMaterial(orig);
      } else {
        obj.material = orig;
      }
    });
  }, [isGhost, currentStep, highlightNewOnly]);

  return <group ref={groupRef}>{children}</group>;
};
