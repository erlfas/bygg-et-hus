import React, { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { getGhostMaterial } from './ghostMaterials';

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
