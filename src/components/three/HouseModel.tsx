import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { createHouseMaterials, disposeHouseMaterials } from './materials';
import { FoundationSteps } from './steps/FoundationSteps';
import { FramingSteps } from './steps/FramingSteps';
import { EnvelopeSteps } from './steps/EnvelopeSteps';
import { SystemsAndInteriorSteps } from './steps/SystemsAndInteriorSteps';
import { CutawayState, LayerVisibility } from '../../types/tek17';
import { syncGhostClippingPlanes } from './ghostMaterials';

interface HouseModelProps {
  currentStep: number;
  layers: LayerVisibility;
  cutaway: CutawayState;
  highlightNewOnly: boolean;
  workersEnabled: boolean;
}

const EMPTY_CLIP_PLANES: THREE.Plane[] = [];

export const HouseModel: React.FC<HouseModelProps> = React.memo(({
  currentStep,
  layers,
  cutaway,
  highlightNewOnly,
  workersEnabled,
}) => {
  const mats = useMemo(() => createHouseMaterials(), []);
  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100), []);
  const clipNormal = useMemo(() => new THREE.Vector3(), []);
  const clipPlanesArr = useMemo(() => [clipPlane], [clipPlane]);

  // Dynamically update the Three.js local clipping plane across ALL house materials (zero per-drag allocations!)
  useEffect(() => {
    if (cutaway.enabled) {
      if (cutaway.axis === 'x') {
        const pos = -5.4 + cutaway.value * 10.8;
        clipNormal.set(-1, 0, 0);
        clipPlane.set(clipNormal, pos);
      } else if (cutaway.axis === 'y') {
        const pos = -0.6 + cutaway.value * 8.2;
        clipNormal.set(0, -1, 0);
        clipPlane.set(clipNormal, pos);
      } else {
        const pos = -4.6 + cutaway.value * 9.2;
        clipNormal.set(0, 0, -1);
        clipPlane.set(clipNormal, pos);
      }
      mats.all.forEach((m) => {
        const prevCount = m.clippingPlanes?.length ?? 0;
        if (prevCount !== 1 || m.clippingPlanes?.[0] !== clipPlane) {
          m.clippingPlanes = clipPlanesArr;
          if (prevCount !== 1) m.needsUpdate = true;
        }
        syncGhostClippingPlanes(m, clipPlanesArr);
      });
    } else {
      mats.all.forEach((m) => {
        const prevCount = m.clippingPlanes?.length ?? 0;
        if (prevCount !== 0) {
          m.clippingPlanes = EMPTY_CLIP_PLANES;
          m.needsUpdate = true;
        }
        syncGhostClippingPlanes(m, EMPTY_CLIP_PLANES);
      });
    }
  }, [cutaway.enabled, cutaway.axis, cutaway.value, clipPlane, clipNormal, clipPlanesArr, mats]);

  // Dispose materials & procedural textures cleanly on unmount
  useEffect(() => {
    return () => {
      disposeHouseMaterials(mats);
    };
  }, [mats]);

  return (
    <group name="tek17-norwegian-enebolig">
      <FoundationSteps
        step={currentStep}
        mats={mats}
        layers={layers}
        highlightNewOnly={highlightNewOnly}
        workersEnabled={workersEnabled}
      />
      <FramingSteps
        step={currentStep}
        mats={mats}
        layers={layers}
        highlightNewOnly={highlightNewOnly}
        workersEnabled={workersEnabled}
      />
      <EnvelopeSteps
        step={currentStep}
        mats={mats}
        layers={layers}
        highlightNewOnly={highlightNewOnly}
        workersEnabled={workersEnabled}
      />
      <SystemsAndInteriorSteps
        step={currentStep}
        mats={mats}
        layers={layers}
        highlightNewOnly={highlightNewOnly}
        workersEnabled={workersEnabled}
      />
    </group>
  );
});
