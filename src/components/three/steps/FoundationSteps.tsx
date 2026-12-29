import React, { useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence } from '../BuildSequencePrimitives';

// Shared GPU geometries for repeated foundation rebar mesh, spacer chairs, Ø8 stirrups & batter boards
const SHARED_FOUNDATION_GEOMS = {
  k131X: new THREE.BoxGeometry(0.01, 0.01, 7.1),
  k131Z: new THREE.BoxGeometry(9.0, 0.01, 0.01),
  rebarChair: new THREE.CylinderGeometry(0.018, 0.032, 0.065, 8),
  stirrupV: new THREE.BoxGeometry(0.01, 0.17, 0.01),
  stirrupH: new THREE.BoxGeometry(0.01, 0.01, 0.16),
  batterPost: new THREE.BoxGeometry(0.05, 0.84, 0.05),
  drainCornerElbow: new THREE.SphereGeometry(0.068, 10, 10),
};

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
            {/* 1.1 Excavated site bed + Norwegian Salingsbukker (Batter Boards & Orange String Lines) */}
            <BuildPhaseWindow start={0.0} end={0.2} active={anim1} style="rise" distance={0.2}>
              <mesh position={[0, -0.78, 0]} material={mats.soil} receiveShadow>
                <boxGeometry args={[14.0, 0.24, 12.2]} />
              </mesh>
              {step <= 3 && (
                <group name="salingsbukker-batter-boards">
                  {[
                    [-5.75, 4.75, 1, 1],
                    [5.75, 4.75, -1, 1],
                    [-5.75, -4.75, 1, -1],
                    [5.75, -4.75, -1, -1],
                  ].map(([bx, bz, sx, sz], i) => (
                    <group key={`sb-${i}`} position={[bx, -0.66, bz]}>
                      <mesh position={[0, 0.42, 0]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />
                      <mesh position={[sx * -0.55, 0.42, 0]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />
                      <mesh position={[0, 0.42, sz * -0.55]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />
                      <mesh position={[sx * -0.28, 0.72, 0]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.7, 0.09, 0.025]} />
                      </mesh>
                      <mesh position={[0, 0.72, sz * -0.28]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.025, 0.09, 0.7]} />
                      </mesh>
                    </group>
                  ))}
                  {/* Taut orange mason's string lines showing exact ringmur footprint */}
                  <mesh position={[0, 0.06, 3.92]} material={mats.radonPipe}>
                    <boxGeometry args={[11.5, 0.008, 0.008]} />
                  </mesh>
                  <mesh position={[0, 0.06, -3.92]} material={mats.radonPipe}>
                    <boxGeometry args={[11.5, 0.008, 0.008]} />
                  </mesh>
                  <mesh position={[4.87, 0.06, 0]} material={mats.radonPipe}>
                    <boxGeometry args={[0.008, 0.008, 9.5]} />
                  </mesh>
                  <mesh position={[-4.87, 0.06, 0]} material={mats.radonPipe}>
                    <boxGeometry args={[0.008, 0.008, 9.5]} />
                  </mesh>
                </group>
              )}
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
                {/* 90° Drainage Corner Elbows (Drensbend Ø110) sealing the two opposite corners without flush wells */}
                {[
                  [-5.18, 4.28],
                  [5.18, -4.28],
                ].map(([ex, ez], idx) => (
                  <mesh
                    key={`drain-elbow-${idx}`}
                    position={[ex, -0.55, ez]}
                    geometry={SHARED_FOUNDATION_GEOMS.drainCornerElbow}
                    material={mats.drainPipe}
                    castShadow
                  />
                ))}
                {/* Diagonal Ø200 Inspection & Flush Wells (Spylekummer) with Green Lids */}
                {[
                  [5.18, 4.28],
                  [-5.18, -4.28],
                ].map(([wx, wz], idx) => (
                  <group key={`spylekum-${idx}`} position={[wx, -0.34, wz]}>
                    <mesh material={mats.drainPipe} castShadow>
                      <cylinderGeometry args={[0.1, 0.1, 0.48, 14]} />
                    </mesh>
                    <mesh position={[0, 0.25, 0]} material={mats.tapeGreen} castShadow>
                      <cylinderGeometry args={[0.112, 0.112, 0.028, 14]} />
                    </mesh>
                  </group>
                ))}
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
              <mesh position={[-0.8, step >= 8 ? 2.65 : 0.45, -1.6]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.055, 0.055, step >= 8 ? 5.6 : 1.5, 12]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 2.4 Continuous Blue Radon Membrane (0.40 mm) + Taped Overlap Seams & Pipe Collar */}
            <BuildPhaseWindow start={0.78} end={1.0} active={anim2} style="scaleX">
              <mesh position={[0, -0.132, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.radonMembrane}>
                <planeGeometry args={[9.78, 7.88]} />
              </mesh>
              {/* Sealed overlap seam tape strips (Skjøtetape for radonsperre) */}
              {[-2.4, 0, 2.4].map((tx) => (
                <mesh key={`rtape-${tx}`} position={[tx, -0.129, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.07, 0.004, 7.84]} />
                </mesh>
              ))}
              {/* Airtight Radon Pipe Collar (Rørmansjett) sealed around exhaust riser */}
              <mesh position={[-0.8, -0.125, -1.6]} material={mats.tapeGreen}>
                <cylinderGeometry args={[0.16, 0.19, 0.018, 16]} />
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
                {/* Ø8 mm Steel Rebar Stirrups (Bøyler) binding top & bottom Ø12 ringmur bars (Eurokode 2) */}
                {[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((sx) =>
                  [3.68, -3.68].map((sz, si) => (
                    <group key={`stir-${sx}-${si}`} position={[sx, -0.15, sz]}>
                      <mesh position={[0, 0, -0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                      <mesh position={[0, 0, 0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                      <mesh position={[0, 0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                      <mesh position={[0, -0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                    </group>
                  ))
                )}
              </group>
            </BuildPhaseWindow>

            {/* 3.2 K131 Welded Rebar Mesh Grid + Plastic Spacer Chairs (Armeringsstoler 35 mm) */}
            <BuildPhaseWindow start={0.28} end={0.55} active={anim3} style="drop" distance={0.28}>
              {k131X.map((x) => (
                <mesh key={`rx-${x}`} position={[x, -0.06, 0]} geometry={SHARED_FOUNDATION_GEOMS.k131X} material={mats.rebar} />
              ))}
              {k131Z.map((z) => (
                <mesh key={`rz-${z}`} position={[0, -0.056, z]} geometry={SHARED_FOUNDATION_GEOMS.k131Z} material={mats.rebar} />
              ))}
              {[-3.4, -1.7, 0, 1.7, 3.4].map((cx) =>
                [-2.4, 0, 2.4].map((cz) => (
                  <mesh key={`chair-${cx}-${cz}`} position={[cx, -0.095, cz]} geometry={SHARED_FOUNDATION_GEOMS.rebarChair} material={mats.drainPipe} />
                ))
              )}
            </BuildPhaseWindow>

            {/* 3.3 PEX Hydronic Floor Heating Loops laid strip-by-strip with U-turn bends */}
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
                  {idx < pexLoops.length - 1 &&
                    Math.abs(pexLoops[idx + 1].pos[0] - seg.pos[0]) < 0.6 && (
                      <mesh
                        position={[
                          (seg.pos[0] + pexLoops[idx + 1].pos[0]) / 2,
                          seg.pos[1],
                          seg.pos[2] + (idx % 2 === 0 ? seg.size[2] / 2 : -seg.size[2] / 2),
                        ]}
                        material={mats.pexRed}
                      >
                        <boxGeometry
                          args={[Math.abs(pexLoops[idx + 1].pos[0] - seg.pos[0]) + 0.024, 0.024, 0.024]}
                        />
                      </mesh>
                    )}
                </BuildPieceSequence>
              ))}
            </group>

            {/* 3.4 Poured 100 mm Concrete Slab B30 pouring smoothly over rebar & PEX! */}
            {showSlab && (
              <BuildPhaseWindow start={0.78} end={1.0} active={anim3} style="rise" distance={0.12}>
                <group name="concrete-slab">
                  {concreteOpacity < 1 ? (
                    <mesh position={[0, -0.05, 0]} castShadow receiveShadow>
                      <boxGeometry args={[9.64, 0.1, 7.74]} />
                      <meshStandardMaterial
                        map={mats.concrete.map}
                        bumpMap={mats.concrete.bumpMap}
                        bumpScale={0.016}
                        roughness={0.84}
                        transparent
                        opacity={concreteOpacity}
                        clippingPlanes={mats.concrete.clippingPlanes}
                      />
                    </mesh>
                  ) : (
                    <mesh position={[0, -0.05, 0]} material={mats.concrete} castShadow receiveShadow>
                      <boxGeometry args={[9.64, 0.1, 7.74]} />
                    </mesh>
                  )}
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
