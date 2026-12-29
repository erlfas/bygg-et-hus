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

export const HouseModel: React.FC<HouseModelProps> = React.memo(({
  currentStep,
  layers,
  cutaway,
  highlightNewOnly,
  workersEnabled,
}) => {
  const mats = useMemo(() => createHouseMaterials(), []);
  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100), []);

  // Dynamically update the Three.js local clipping plane across ALL house materials
  useEffect(() => {
    if (cutaway.enabled) {
      if (cutaway.axis === 'x') {
        // Slice X from -5.4 to +5.4
        const pos = -5.4 + cutaway.value * 10.8;
        clipPlane.set(new THREE.Vector3(-1, 0, 0), pos);
      } else if (cutaway.axis === 'y') {
        // Slice Y (floor plan cutaway!) from -0.6 to +7.6
        const pos = -0.6 + cutaway.value * 8.2;
        clipPlane.set(new THREE.Vector3(0, -1, 0), pos);
      } else {
        // Slice Z from -4.6 to +4.6
        const pos = -4.6 + cutaway.value * 9.2;
        clipPlane.set(new THREE.Vector3(0, 0, -1), pos);
      }
      mats.all.forEach((m) => {
        const prevCount = m.clippingPlanes?.length ?? 0;
        if (prevCount !== 1 || m.clippingPlanes?.[0] !== clipPlane) {
          m.clippingPlanes = [clipPlane];
          if (prevCount !== 1) m.needsUpdate = true;
        }
        syncGhostClippingPlanes(m, [clipPlane]);
      });
    } else {
      mats.all.forEach((m) => {
        const prevCount = m.clippingPlanes?.length ?? 0;
        if (prevCount !== 0) {
          m.clippingPlanes = [];
          m.needsUpdate = true;
        }
        syncGhostClippingPlanes(m, []);
      });
    }
  }, [cutaway.enabled, cutaway.axis, cutaway.value, clipPlane, mats]);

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
