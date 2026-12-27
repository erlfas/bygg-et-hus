import React, { useMemo } from 'react';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence } from '../BuildSequencePrimitives';

interface Props {
  step: number;
  mats: HouseMaterialBank;
  layers: LayerVisibility;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
}

export const FoundationSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
  const k131X = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.3; x <= 4.35; x += 0.45) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

  const k131Z = useMemo(() => {
    const arr: number[] = [];
    for (let z = -3.4; z <= 3.45; z += 0.45) arr.push(Number(z.toFixed(2)));
    return arr;
  }, []);

  const pexLoops = useMemo(() => {
    const segs: { pos: [number, number, number]; size: [number, number, number] }[] = [];
    for (let x = 0.4; x <= 4.1; x += 0.42) {
      segs.push({ pos: [x, -0.045, 0], size: [0.024, 0.024, 6.2] });
    }
    for (let x = -4.1; x <= -0.4; x += 0.48) {
      segs.push({ pos: [x, -0.045, 0.3], size: [0.024, 0.024, 5.4] });
    }
    return segs;
  }, []);

  const showSlab = step >= 3 && layers.foundation;
  const concreteOpacity = step === 3 ? 0.62 : 1.0;
  const anim1 = workersEnabled && step === 1;
  const anim2 = workersEnabled && step === 2;
  const anim3 = workersEnabled && step === 3;

  return (
    <group name="foundation-phase">
      {/* ================================================================ */}
      {/* STEG 1: Utgraving -> Fiberduk -> Drensrør Ø110 -> 200mm pukk     */}
      {/* ================================================================ */}
      {step >= 1 && layers.terrain && (
        <StepGroup stepId={1} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-1-groundwork">
            {/* 1.1 Excavated site bed */}
            <BuildPhaseWindow start={0.0} end={0.2} active={anim1} style="rise" distance={0.2}>
              <mesh position={[0, -0.78, 0]} material={mats.soil} receiveShadow>
                <boxGeometry args={[14.0, 0.24, 12.2]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 1.2 Geotextile / Fiberduk unrolling */}
            <BuildPhaseWindow start={0.2} end={0.45} active={anim1} style="scaleX">
              <mesh position={[0, -0.655, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.geotextile} receiveShadow>
                <planeGeometry args={[11.2, 9.4]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 1.3 Perimeter Drainage Pipes Ø110 & Utility Conduits */}
            <BuildPhaseWindow start={0.45} end={0.72} active={anim1} style="drop" distance={0.35}>
              <group name="drainage-pipes">
                <mesh position={[0, -0.55, 4.28]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 10.4, 12]} />
                </mesh>
                <mesh position={[0, -0.55, -4.28]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 10.4, 12]} />
                </mesh>
                <mesh position={[5.18, -0.55, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 8.6, 12]} />
                </mesh>
                <mesh position={[-5.18, -0.55, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 8.6, 12]} />
                </mesh>
                <mesh position={[5.18, -0.35, 4.28]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 0.45, 14]} />
                </mesh>
                <mesh position={[-2.2, -0.46, -2.5]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.025, 0.025, 4.0, 8]} />
                </mesh>
                <mesh position={[-2.6, -0.46, -2.5]} rotation={[Math.PI / 2, 0, 0]} material={mats.radonPipe}>
                  <cylinderGeometry args={[0.055, 0.055, 4.0, 10]} />
                </mesh>
              </group>
            </BuildPhaseWindow>

            {/* 1.4 Capillary-breaking 200 mm Pukk 16–22 mm filling up */}
            <BuildPhaseWindow start={0.72} end={1.0} active={anim1} style="rise" distance={0.22}>
              <mesh position={[0, -0.55, 0]} material={mats.gravel} receiveShadow castShadow>
                <boxGeometry args={[10.8, 0.2, 9.0]} />
              </mesh>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================ */}
      {/* STEG 2: L-element ringmur -> 250 mm EPS -> Radonbrønn -> Sperre  */}
      {/* ================================================================ */}
      {step >= 2 && layers.foundation && (
        <StepGroup stepId={2} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-2-ringmur-eps">
            {/* 2.1 Outer L-element Ringmur placed side-by-side */}
            <BuildPieceSequence start={0.0} end={0.3} index={0} total={4} active={anim2} dropY={0.4}>
              <mesh position={[0, -0.225, 3.92]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[9.88, 0.45, 0.14]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.3} index={1} total={4} active={anim2} dropY={0.4}>
              <mesh position={[4.87, -0.225, 0]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[0.14, 0.45, 7.7]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.3} index={2} total={4} active={anim2} dropY={0.4}>
              <mesh position={[0, -0.225, -3.92]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[9.88, 0.45, 0.14]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.3} index={3} total={4} active={anim2} dropY={0.4}>
              <mesh position={[-4.87, -0.225, 0]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[0.14, 0.45, 7.7]} />
              </mesh>
            </BuildPieceSequence>

            {/* 2.2 250 mm EPS Markisolasjon + Frost Protection Wings */}
            <BuildPhaseWindow start={0.3} end={0.58} active={anim2} style="drop" distance={0.35}>
              <mesh position={[0, -0.26, 0]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[9.15, 0.24, 7.15]} />
              </mesh>
              <mesh position={[0, -0.43, 4.35]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[10.9, 0.06, 0.72]} />
              </mesh>
              <mesh position={[0, -0.43, -4.35]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[10.9, 0.06, 0.72]} />
              </mesh>
              <mesh position={[5.3, -0.43, 0]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[0.72, 0.06, 8.0]} />
              </mesh>
              <mesh position={[-5.3, -0.43, 0]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[0.72, 0.06, 8.0]} />
              </mesh>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {step >= 2 && layers.membranes && (
        <StepGroup stepId={2} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-2-radon">
            {/* 2.3 Radonbrønn (sump) + vertical Ø110 exhaust riser */}
            <BuildPhaseWindow start={0.58} end={0.78} active={anim2} style="drop" distance={0.4}>
              <mesh position={[-0.8, -0.35, -1.6]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.22, 0.28, 0.24, 16]} />
              </mesh>
              <mesh position={[-0.8, step >= 8 ? 3.1 : 0.45, -1.6]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.055, 0.055, step >= 8 ? 6.8 : 1.5, 12]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 2.4 Continuous Blue Radon Membrane (0.40 mm) unrolling cleanly */}
            <BuildPhaseWindow start={0.78} end={1.0} active={anim2} style="scaleX">
              <mesh position={[0, -0.132, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.radonMembrane}>
                <planeGeometry args={[9.78, 7.88]} />
              </mesh>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================ */}
      {/* STEG 3: Ø12 Kantbjelke -> K131 nett -> PEX sløyfer -> B30 Støp   */}
      {/* ================================================================ */}
      {step >= 3 && layers.foundation && (
        <StepGroup stepId={3} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-3-rebar-pex-slab">
            {/* 3.1 Perimeter Ringmur Rebar (2×Ø12 mm kamstål) */}
            <BuildPhaseWindow start={0.0} end={0.28} active={anim3} style="drop" distance={0.3}>
              <group name="perimeter-rebar">
                {[-0.08, -0.22].map((ry, idx) => (
                  <React.Fragment key={idx}>
                    <mesh position={[0, ry, 3.68]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 9.3, 8]} />
                    </mesh>
                    <mesh position={[0, ry, -3.68]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 9.3, 8]} />
                    </mesh>
                    <mesh position={[4.62, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 7.4, 8]} />
                    </mesh>
                    <mesh position={[-4.62, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 7.4, 8]} />
                    </mesh>
                  </React.Fragment>
                ))}
              </group>
            </BuildPhaseWindow>

            {/* 3.2 K131 Welded Rebar Mesh Grid */}
            <BuildPhaseWindow start={0.28} end={0.55} active={anim3} style="drop" distance={0.28}>
              {k131X.map((x) => (
                <mesh key={`rx-${x}`} position={[x, -0.06, 0]} material={mats.rebar}>
                  <boxGeometry args={[0.01, 0.01, 7.1]} />
                </mesh>
              ))}
              {k131Z.map((z) => (
                <mesh key={`rz-${z}`} position={[0, -0.056, z]} material={mats.rebar}>
                  <boxGeometry args={[9.0, 0.01, 0.01]} />
                </mesh>
              ))}
            </BuildPhaseWindow>

            {/* 3.3 PEX Hydronic Floor Heating Loops laid strip-by-strip */}
            <group name="pex-floor-heating">
              {pexLoops.map((seg, idx) => (
                <BuildPieceSequence
                  key={idx}
                  start={0.55}
                  end={0.78}
                  index={idx}
                  total={pexLoops.length}
                  active={anim3}
                  dropY={0.18}
                >
                  <mesh position={seg.pos} material={mats.pexRed}>
                    <boxGeometry args={seg.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>

            {/* 3.4 Poured 100 mm Concrete Slab B30 pouring smoothly over rebar & PEX! */}
            {showSlab && (
              <BuildPhaseWindow start={0.78} end={1.0} active={anim3} style="rise" distance={0.12}>
                <group name="concrete-slab">
                  <mesh position={[0, -0.05, 0]} castShadow receiveShadow>
                    <boxGeometry args={[9.64, 0.1, 7.74]} />
                    <meshStandardMaterial
                      map={mats.concrete.map}
                      bumpMap={mats.concrete.bumpMap}
                      bumpScale={0.016}
                      roughness={0.84}
                      transparent={concreteOpacity < 1}
                      opacity={concreteOpacity}
                      clippingPlanes={mats.concrete.clippingPlanes}
                    />
                  </mesh>
                  <mesh position={[0, -0.22, 3.68]} material={mats.concrete} receiveShadow>
                    <boxGeometry args={[9.58, 0.25, 0.34]} />
                  </mesh>
                  <mesh position={[0, -0.22, -3.68]} material={mats.concrete} receiveShadow>
                    <boxGeometry args={[9.58, 0.25, 0.34]} />
                  </mesh>
                  <mesh position={[4.62, -0.22, 0]} material={mats.concrete} receiveShadow>
                    <boxGeometry args={[0.34, 0.25, 7.05]} />
                  </mesh>
                  <mesh position={[-4.62, -0.22, 0]} material={mats.concrete} receiveShadow>
                    <boxGeometry args={[0.34, 0.25, 7.05]} />
                  </mesh>
                </group>
              </BuildPhaseWindow>
            )}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
