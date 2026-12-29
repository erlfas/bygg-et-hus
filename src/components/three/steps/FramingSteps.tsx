import React, { useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence } from '../BuildSequencePrimitives';

// Shared module-level GPU BufferGeometries for repeated fasteners (eliminates ~450 duplicate BufferGeometry allocations!)
const SHARED_FASTENER_GEOMS = {
  boltShaft: new THREE.CylinderGeometry(0.0075, 0.0075, 0.18, 10),
  boltSleeve: new THREE.CylinderGeometry(0.011, 0.012, 0.042, 10),
  boltWasherSq: new THREE.BoxGeometry(0.052, 0.006, 0.052),
  boltWasherLock: new THREE.CylinderGeometry(0.014, 0.014, 0.004, 12),
  boltNut: new THREE.CylinderGeometry(0.014, 0.014, 0.012, 6),
  brVert: new THREE.BoxGeometry(0.008, 0.11, 0.07),
  brHoriz: new THREE.BoxGeometry(0.095, 0.008, 0.07),
  brScrew: new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 6),
  jhBottom: new THREE.BoxGeometry(0.06, 0.008, 0.065),
  jhSide: new THREE.BoxGeometry(0.008, 0.17, 0.065),
  jhFlange: new THREE.BoxGeometry(0.036, 0.16, 0.008),
  // Shared A/W-truss web & factory nail-plate geometries (eliminates ~220 duplicate GPU allocations across 17 trusses!)
  trussCollar: new THREE.BoxGeometry(0.048, 0.148, 4.1),
  trussKingPost: new THREE.BoxGeometry(0.048, 1.28, 0.098),
  trussDiagW: new THREE.BoxGeometry(0.046, 0.095, 1.48),
  trussPlateRidge: new THREE.BoxGeometry(0.06, 0.2, 0.34),
  trussPlateNode: new THREE.BoxGeometry(0.058, 0.16, 0.22),
  trussPlateCenter: new THREE.BoxGeometry(0.058, 0.18, 0.28),
  studFull: new THREE.BoxGeometry(0.048, 2.4, 0.198),
  studFullZ: new THREE.BoxGeometry(0.198, 2.4, 0.048),
  kneeStud: new THREE.BoxGeometry(0.048, 1.32, 0.198),
  trussRafter: new THREE.BoxGeometry(0.048, 0.198, (3.9 + 0.55) / Math.cos((34 * Math.PI) / 180) - 0.34),
  colPlate: new THREE.BoxGeometry(0.22, 0.024, 0.22),
  colBoltM16: new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6),
};

interface Props {
  step: number;
  mats: HouseMaterialBank;
  layers: LayerVisibility;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
}

/**
 * Single M12×180 mm Anchor Bolt Assembly (rod + expansion sleeve + 50×50×4 square washer + lock washer + hex nut)
 */
const AnchorBoltM12: React.FC<{
  position: [number, number, number];
  mats: HouseMaterialBank;
}> = ({ position, mats }) => (
  <group position={position}>
    <mesh position={[0, -0.015, 0]} geometry={SHARED_FASTENER_GEOMS.boltShaft} material={mats.boltSteel} castShadow />
    <mesh position={[0, -0.085, 0]} geometry={SHARED_FASTENER_GEOMS.boltSleeve} material={mats.galvanizedSteel} />
    <mesh position={[0, 0.055, 0]} geometry={SHARED_FASTENER_GEOMS.boltWasherSq} material={mats.galvanizedSteel} castShadow />
    <mesh position={[0, 0.061, 0]} geometry={SHARED_FASTENER_GEOMS.boltWasherLock} material={mats.boltSteel} />
    <mesh position={[0, 0.069, 0]} geometry={SHARED_FASTENER_GEOMS.boltNut} material={mats.boltSteel} castShadow />
  </group>
);

const TrussAngleBracket: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  mats: HouseMaterialBank;
}> = ({ position, rotationY = 0, mats }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0.03, 0.055, 0]} geometry={SHARED_FASTENER_GEOMS.brVert} material={mats.galvanizedSteel} castShadow />
    <mesh position={[0.075, 0.004, 0]} geometry={SHARED_FASTENER_GEOMS.brHoriz} material={mats.galvanizedSteel} castShadow />
    {[-0.02, 0.02].map((dz, i) => (
      <React.Fragment key={i}>
        <mesh position={[0.036, 0.04, dz]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.brScrew} material={mats.boltSteel} />
        <mesh position={[0.036, 0.08, dz]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.brScrew} material={mats.boltSteel} />
        <mesh position={[0.075, 0.01, dz]} geometry={SHARED_FASTENER_GEOMS.brScrew} material={mats.boltSteel} />
      </React.Fragment>
    ))}
  </group>
);

const JoistHanger: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  scaleX?: number;
  mats: HouseMaterialBank;
}> = ({ position, rotationY = 0, scaleX = 1, mats }) => (
  <group position={position} rotation={[0, rotationY, 0]} scale={[scaleX, 1, 1]}>
    <mesh position={[0, -0.105, 0.03]} geometry={SHARED_FASTENER_GEOMS.jhBottom} material={mats.galvanizedSteel} />
    <mesh position={[-0.028, -0.02, 0.03]} geometry={SHARED_FASTENER_GEOMS.jhSide} material={mats.galvanizedSteel} />
    <mesh position={[0.028, -0.02, 0.03]} geometry={SHARED_FASTENER_GEOMS.jhSide} material={mats.galvanizedSteel} />
    <mesh position={[-0.048, -0.015, 0]} geometry={SHARED_FASTENER_GEOMS.jhFlange} material={mats.galvanizedSteel} />
    <mesh position={[0.048, -0.015, 0]} geometry={SHARED_FASTENER_GEOMS.jhFlange} material={mats.galvanizedSteel} />
  </group>
);

export const FramingSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
  const anchorBolts = useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = [];
    // Ordered right-to-left along front sill, then around East -> Back -> West
    const frontXs = [4.55, 3.95, 3.05, 2.15, 1.25, 0.35, -0.55, -1.85, -2.8, -3.7, -4.55];
    frontXs.forEach((x) => pts.push([x, 0, 3.8]));
    const sideZs = [3.65, 2.65, 1.75, 0.85, -0.05, -0.95, -1.85, -2.75, -3.65];
    sideZs.forEach((z) => pts.push([4.7, 0, z]));
    const backXs = [4.55, 3.55, 2.65, 1.75, 0.85, -0.05, -0.95, -1.85, -2.75, -3.65, -4.55];
    backXs.forEach((x) => pts.push([x, 0, -3.8]));
    sideZs.slice().reverse().forEach((z) => pts.push([-4.7, 0, z]));
    return pts;
  }, []);

  const studXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.7; x <= 4.71; x += 0.6) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

  const studZs = useMemo(() => {
    const arr: number[] = [];
    for (let z = -3.6; z <= 3.61; z += 0.6) arr.push(Number(z.toFixed(2)));
    return arr;
  }, []);

  const trussXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.8; x <= 4.81; x += 0.6) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

  const halfSpan = 3.9;
  const overhangZ = 0.55;
  const totalRun = halfSpan + overhangZ;
  const pitchRad = (34 * Math.PI) / 180;
  const ridgeRise = halfSpan * Math.tan(pitchRad);
  const eavesY = 4.22;
  const ridgeY = eavesY + ridgeRise;
  const rafterCenterZ = totalRun / 2 - 0.04;
  const rafterCenterY = ridgeY - rafterCenterZ * Math.tan(pitchRad) - 0.02;

  const anim4 = workersEnabled && step === 4;
  const anim5 = workersEnabled && step === 5;
  const anim6 = workersEnabled && step === 6;
  const anim7 = workersEnabled && step === 7;
  const anim8 = workersEnabled && step === 8;

  return (
    <group name="framing-phase">
      {/* ================================================================= */}
      {/* STEG 4: Svillmembran -> Bunnsvill 48×198 -> M12×180 Bolter        */}
      {/* ================================================================= */}
      {step >= 4 && layers.membranes && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.0} end={0.24} active={anim4} style="scaleX">
            <group name="step-4-svillmembran">
              <mesh position={[0, 0.003, 3.8]} material={mats.svillMembran}>
                <boxGeometry args={[9.64, 0.005, 0.25]} />
              </mesh>
              <mesh position={[0, 0.003, -3.8]} material={mats.svillMembran}>
                <boxGeometry args={[9.64, 0.005, 0.25]} />
              </mesh>
              <mesh position={[4.7, 0.003, 0]} material={mats.svillMembran}>
                <boxGeometry args={[0.25, 0.005, 7.36]} />
              </mesh>
              <mesh position={[-4.7, 0.003, 0]} material={mats.svillMembran}>
                <boxGeometry args={[0.25, 0.005, 7.36]} />
              </mesh>
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {step >= 4 && layers.framing && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-bunnsvill">
            <BuildPieceSequence start={0.24} end={0.48} index={0} total={4} active={anim4} dropY={0.25}>
              <mesh position={[-3.25, 0.028, 3.8]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[3.1, 0.048, 0.198]} />
              </mesh>
              <mesh position={[2.05, 0.028, 3.8]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[5.5, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.48} index={1} total={4} active={anim4} dropY={0.25}>
              <mesh position={[4.7, 0.028, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.48} index={2} total={4} active={anim4} dropY={0.25}>
              <mesh position={[0, 0.028, -3.8]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.48} index={3} total={4} active={anim4} dropY={0.25}>
              <mesh position={[-4.7, 0.028, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
            </BuildPieceSequence>
          </group>
        </StepGroup>
      )}

      {/* Every single M12×180 Anchor Bolt installs in exact 1:1 lockstep with Lead Lars (0..19) & Helper Eirik (20..37) — ZERO drilling in empty air! */}
      {step >= 4 && layers.fasteners && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-anchor-bolts">
            {anchorBolts.slice(0, 20).map((pos, i) => (
              <BuildPieceSequence
                key={`fb-${i}`}
                start={0.48}
                end={0.99}
                index={i}
                total={20}
                active={anim4}
                dropY={0.18}
                spinY
                pivot={pos}
              >
                <AnchorBoltM12 position={pos} mats={mats} />
              </BuildPieceSequence>
            ))}
            {anchorBolts.slice(20).map((pos, i) => (
              <BuildPieceSequence
                key={`bb-${i}`}
                start={0.48}
                end={0.99}
                index={i}
                total={anchorBolts.length - 20}
                active={anim4}
                dropY={0.18}
                spinY
                pivot={pos}
              >
                <AnchorBoltM12 position={pos} mats={mats} />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 5: Stendere cc 600 -> Overdekninger -> Toppsvill -> Innerv.  */}
      {/* ================================================================= */}
      {step >= 5 && layers.framing && (
        <StepGroup stepId={5} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-5-first-floor-framing">
            {/* 5.1 Front, Back, East & West Studs standing up sequentially! */}
            {studXs.map((x, idx) => {
              const inDoor = x > -1.68 && x < -0.72;
              const inWin1 = x > 0.92 && x < 2.28;
              const inWin2 = x > 2.72 && x < 4.08;
              const inKWin = x > 1.22 && x < 2.78;
              const inBWin = x > -3.48 && x < -2.72;
              return (
                <BuildPieceSequence
                  key={`stx-${x}`}
                  start={0.0}
                  end={0.48}
                  index={idx}
                  total={studXs.length}
                  active={anim5}
                  dropY={0.65}
                >
                  {/* Front stud */}
                  {inDoor ? (
                    <mesh position={[x, 2.34, 3.8]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.048, 0.22, 0.198]} />
                    </mesh>
                  ) : inWin1 || inWin2 ? (
                    <>
                      <mesh position={[x, 0.44, 3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.78, 0.198]} />
                      </mesh>
                      <mesh position={[x, 2.34, 3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.22, 0.198]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[x, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                  )}

                  {/* Back stud */}
                  {inKWin ? (
                    <>
                      <mesh position={[x, 0.51, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.92, 0.198]} />
                      </mesh>
                      <mesh position={[x, 2.34, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.22, 0.198]} />
                      </mesh>
                    </>
                  ) : inBWin ? (
                    <>
                      <mesh position={[x, 0.66, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 1.22, 0.198]} />
                      </mesh>
                      <mesh position={[x, 2.34, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.22, 0.198]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[x, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                  )}
                </BuildPieceSequence>
              );
            })}

            {studZs.map((z, idx) => {
              const inEastWin = z > -0.78 && z < 0.78;
              return (
                <BuildPieceSequence
                  key={`stz-${z}`}
                  start={0.08}
                  end={0.48}
                  index={idx}
                  total={studZs.length}
                  active={anim5}
                  dropY={0.65}
                >
                  {inEastWin ? (
                    <>
                      <mesh position={[4.7, 0.44, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, 0.78, 0.048]} />
                      </mesh>
                      <mesh position={[4.7, 2.34, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, 0.22, 0.048]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                  )}
                  <mesh position={[-4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                </BuildPieceSequence>
              );
            })}

            {/* 5.2 Window/Door Jambs, Sills (Losholter) & 2×48×198 Headers (Overdekninger) */}
            <BuildPhaseWindow start={0.48} end={0.72} active={anim5} style="drop" distance={0.4}>
              <mesh position={[-1.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[-0.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[-1.2, 2.18, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.1, 0.198, 0.198]} />
              </mesh>
              {[1.6, 3.4].map((cx) => (
                <group key={`fw-${cx}`}>
                  <mesh position={[cx - 0.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.096, 2.4, 0.198]} />
                  </mesh>
                  <mesh position={[cx + 0.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.096, 2.4, 0.198]} />
                  </mesh>
                  <mesh position={[cx, 2.18, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.5, 0.198, 0.198]} />
                  </mesh>
                  <mesh position={[cx, 0.83, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.4, 0.048, 0.198]} />
                  </mesh>
                </group>
              ))}
              {/* Kitchen back window (X = 2.0): header, sill & load-bearing double jamb/jack studs (Byggforsk 523.251!) */}
              <mesh position={[1.2, 1.25, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[2.8, 1.25, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[2.0, 2.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.7, 0.198, 0.198]} />
              </mesh>
              <mesh position={[2.0, 0.98, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.6, 0.048, 0.198]} />
              </mesh>
              {/* Bathroom back window (X = -3.1): header, sill & load-bearing double jamb/jack studs (Byggforsk 523.251!) */}
              <mesh position={[-3.5, 1.25, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[-2.7, 1.25, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[-3.1, 2.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.9, 0.198, 0.198]} />
              </mesh>
              <mesh position={[-3.1, 1.28, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.8, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 1.25, -0.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 2.4, 0.096]} />
              </mesh>
              <mesh position={[4.7, 1.25, 0.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 2.4, 0.096]} />
              </mesh>
              <mesh position={[4.7, 2.18, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.198, 1.7]} />
              </mesh>
              <mesh position={[4.7, 0.83, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 1.6]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 5.3 Double Top Plate (lands ONLY AFTER all studs are upright!) */}
            <BuildPhaseWindow start={0.72} end={0.88} active={anim5} style="drop" distance={0.45}>
              <mesh position={[0, 2.5, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[0, 2.5, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.5, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.096, 7.4]} />
              </mesh>
              <mesh position={[-4.7, 2.5, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.096, 7.4]} />
              </mesh>
              {/* Galvanized Steel Corner Tie Plates (Hullplater 40×160 mm) locking double top-plate corners */}
              {[
                [4.7, 3.8],
                [-4.7, 3.8],
                [4.7, -3.8],
                [-4.7, -3.8],
              ].map(([cx, cz], ci) => (
                <mesh key={`tp-plate-${ci}`} position={[cx, 2.552, cz]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.22, 0.008, 0.22]} />
                </mesh>
              ))}
            </BuildPhaseWindow>

            {/* 5.4 Interior Partition Walls + Temporary Diagonal Bracing (steps 5-9) */}
            <BuildPhaseWindow start={0.88} end={1.0} active={anim5} style="drop" distance={0.35}>
              {[-3.4, -2.8, -2.2, -1.6].map((z) => (
                <mesh key={`iw-x-${z}`} position={[-2.0, 1.25, z]} material={mats.spruceWood}>
                  <boxGeometry args={[0.098, 2.4, 0.048]} />
                </mesh>
              ))}
              {[-4.2, -3.6, -3.0, -2.4].map((x) => (
                <mesh key={`iw-z-${x}`} position={[x, 1.25, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 2.4, 0.098]} />
                </mesh>
              ))}
              {/* Partition top & bottom plates */}
              <mesh position={[-2.0, 0.025, -2.45]} material={mats.spruceWood}>
                <boxGeometry args={[0.098, 0.048, 2.5]} />
              </mesh>
              <mesh position={[-2.0, 2.47, -2.45]} material={mats.spruceWood}>
                <boxGeometry args={[0.098, 0.048, 2.5]} />
              </mesh>
              <mesh position={[-3.3, 0.025, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[2.6, 0.048, 0.098]} />
              </mesh>
              <mesh position={[-3.3, 2.47, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[2.6, 0.048, 0.098]} />
              </mesh>
              {/* Temporary carpenter diagonal wind bracing boards (removed once wind barrier is installed in Step 10) */}
              {step < 10 && (
                <>
                  <mesh position={[-3.2, 1.25, 3.68]} rotation={[0, 0, 0.72]} material={mats.spruceWood}>
                    <boxGeometry args={[2.85, 0.098, 0.023]} />
                  </mesh>
                  <mesh position={[-4.58, 1.25, 1.6]} rotation={[0.72, 0, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.023, 0.098, 2.85]} />
                  </mesh>
                </>
              )}
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 6: Stålbjelke -> Gulvbjelker -> Bjelkesko -> 22 mm Gulvspon  */}
      {/* ================================================================= */}
      {step >= 6 && layers.framing && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-6-floor-joists">
            {/* 6.1 Steel Columns & HEB 200 Main Beam */}
            <BuildPhaseWindow start={0.0} end={0.24} active={anim6} style="drop" distance={0.55}>
              <group name="heb200-steel-beam">
                <mesh position={[0, 2.75, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.56, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.655, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.17, 0.02]} />
                </mesh>
                {[-4.5, -0.2, 4.5].map((cx) => (
                  <group key={`col-${cx}`} position={[cx, 0, 0]}>
                    <mesh position={[0, 1.28, 0]} material={mats.steelBeam} castShadow>
                      <boxGeometry args={[0.1, 2.54, 0.1]} />
                    </mesh>
                    {/* Heavy 220×220×15 mm steel baseplate + 4×M16 anchor bolts (Eurokode 3) */}
                    <mesh position={[0, 0.012, 0]} geometry={SHARED_FASTENER_GEOMS.colPlate} material={mats.galvanizedSteel} />
                    {/* Matching steel top cap-plate + 4×M16 bolts locking column cleanly to HEB 200 bottom flange! */}
                    <mesh position={[0, 2.548, 0]} geometry={SHARED_FASTENER_GEOMS.colPlate} material={mats.galvanizedSteel} />
                    {[
                      [-0.075, -0.075],
                      [0.075, -0.075],
                      [-0.075, 0.075],
                      [0.075, 0.075],
                    ].map(([bx, bz], bi) => (
                      <React.Fragment key={bi}>
                        <mesh position={[bx, 0.03, bz]} geometry={SHARED_FASTENER_GEOMS.colBoltM16} material={mats.boltSteel} />
                        <mesh position={[bx, 2.532, bz]} geometry={SHARED_FASTENER_GEOMS.colBoltM16} material={mats.boltSteel} />
                      </React.Fragment>
                    ))}
                  </group>
                ))}
              </group>
            </BuildPhaseWindow>

            {/* 6.2 Floor Joists 48×223 laid joist-by-joist! */}
            {studXs.map((x, idx) => {
              const inStairX = x > -3.55 && x < -1.25;
              return (
                <BuildPieceSequence
                  key={`fj-${x}`}
                  start={0.24}
                  end={0.62}
                  index={idx}
                  total={studXs.length}
                  active={anim6}
                  dropY={0.45}
                >
                  {inStairX ? (
                    <>
                      <mesh position={[x, 2.66, -1.7]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 4.2]} />
                      </mesh>
                      <mesh position={[x, 2.66, 3.1]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 1.4]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[x, 2.66, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.048, 0.223, 7.6]} />
                    </mesh>
                  )}
                </BuildPieceSequence>
              );
            })}

            {/* 6.3 Trimmers, Side Double-Trimmers, Rim Joists & Mid-Span Joist Blocking (Kubbing / Kortlinger) */}
            <BuildPhaseWindow start={0.62} end={0.82} active={anim6} style="drop" distance={0.3}>
              {/* Double full-length side trimmer joists flanking stair opening (x = -3.6 & x = -1.2) */}
              <mesh position={[-3.6, 2.66, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 0.223, 7.6]} />
              </mesh>
              <mesh position={[-1.2, 2.66, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 0.223, 7.6]} />
              </mesh>
              {/* Transverse double trimmer beams spanning EXACTLY between x = -3.6 and x = -1.2 (zero overhang!) */}
              <mesh position={[-2.4, 2.66, 0.4]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[2.31, 0.223, 0.096]} />
              </mesh>
              <mesh position={[-2.4, 2.66, 2.4]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[2.31, 0.223, 0.096]} />
              </mesh>
              <mesh position={[0, 2.66, 3.87]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.223, 0.048]} />
              </mesh>
              <mesh position={[0, 2.66, -3.87]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.223, 0.048]} />
              </mesh>
              {/* Mid-span solid blocking (kortlinger) stabilizing 48×223 joists against torsion */}
              <mesh position={[1.9, 2.66, 1.9]} material={mats.spruceWood}>
                <boxGeometry args={[5.5, 0.19, 0.045]} />
              </mesh>
              <mesh position={[1.9, 2.66, -1.9]} material={mats.spruceWood}>
                <boxGeometry args={[5.5, 0.19, 0.045]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 6.4 22 mm Gulvspon Subfloor:
                On Step 6, render 12 SOLID OPAQUE 22 mm tongue-and-groove gulvspon sheets across the North working half
                (z ∈ [-3.85 .. -0.35]) so workers ALWAYS stand on solid opaque wood decking — while leaving the South
                foreground (HEB 200 steel beam at z = 0, front joists & all bjelkesko joist hangers) 100% open & visible!
                On Step >= 7, render the complete full-floor opaque subfloor around the stairwell opening. */}
            {step === 6 ? (
              <group name="subfloor-sponplater-step6-cutaway">
                {/* Back North row (z ∈ [-3.85 .. -2.10]) laid FIRST (0.78..0.84) so workers stand on 100% seated opaque boards! */}
                {[-4.0, -2.4, -0.8, 0.8, 2.4, 4.0].map((px, pi) => (
                  <BuildPieceSequence
                    key={`sf6-back-${pi}`}
                    start={0.78}
                    end={0.84}
                    index={pi}
                    total={6}
                    active={anim6}
                    dropY={0.28}
                  >
                    <mesh position={[px, 2.785, -2.975]} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={[1.592, 0.022, 1.742]} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
                {/* Mid-North row (z ∈ [-2.10 .. -0.35]) laid sheet-by-sheet (0.84..0.98) right in front of kneeling workers, stopping 25 cm North of HEB 200! */}
                {[-4.0, -2.4, -0.8, 0.8, 2.4, 4.0].map((px, pi) => (
                  <BuildPieceSequence
                    key={`sf6-mid-${pi}`}
                    start={0.84}
                    end={0.98}
                    index={pi}
                    total={6}
                    active={anim6}
                    dropY={0.28}
                  >
                    <mesh position={[px, 2.785, -1.225]} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={[1.592, 0.022, 1.742]} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
              </group>
            ) : (
              <group name="subfloor-sponplater">
                {(
                  [
                    { pos: [1.8, 2.785, 0] as [number, number, number], size: [6.0, 0.022, 7.7] as [number, number, number] },
                    { pos: [-3.0, 2.785, -1.725] as [number, number, number], size: [3.6, 0.022, 4.25] as [number, number, number] },
                    { pos: [-3.0, 2.785, 3.125] as [number, number, number], size: [3.6, 0.022, 1.45] as [number, number, number] },
                    { pos: [-4.2, 2.785, 1.4] as [number, number, number], size: [1.2, 0.022, 2.0] as [number, number, number] },
                  ]
                ).map((panel, pi) => (
                  <mesh key={`sf-${pi}`} position={panel.pos} material={mats.subfloorWood} receiveShadow>
                    <boxGeometry args={panel.size} />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        </StepGroup>
      )}

      {step >= 6 && layers.fasteners && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.62} end={0.82} active={anim6} style="drop" distance={0.2}>
            <group name="step-6-joist-hangers">
              {/* Joist hangers cradling every cut stair joist (x = -3.5, -2.9, -2.3, -1.7) onto transverse trimmers */}
              {studXs
                .filter((x) => x > -3.55 && x < -1.25)
                .map((x) => (
                  <React.Fragment key={`jh-${x}`}>
                    <JoistHanger position={[x, 2.66, 0.35]} rotationY={Math.PI} mats={mats} />
                    <JoistHanger position={[x, 2.66, 2.45]} rotationY={0} mats={mats} />
                  </React.Fragment>
                ))}
              {/* Heavy double-width end-hangers carrying both 2×48 transverse trimmers onto double side trimmer joists (x = -3.6 & -1.2) */}
              <JoistHanger position={[-1.248, 2.66, 0.4]} rotationY={-Math.PI / 2} scaleX={1.85} mats={mats} />
              <JoistHanger position={[-1.248, 2.66, 2.4]} rotationY={-Math.PI / 2} scaleX={1.85} mats={mats} />
              <JoistHanger position={[-3.552, 2.66, 0.4]} rotationY={Math.PI / 2} scaleX={1.85} mats={mats} />
              <JoistHanger position={[-3.552, 2.66, 2.4]} rotationY={Math.PI / 2} scaleX={1.85} mats={mats} />
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 7: Bunnsvill 2.etg -> Knevegger 1,40 m -> Gavltrekant 34°    */}
      {/* ================================================================= */}
      {step >= 7 && layers.framing && (
        <StepGroup stepId={7} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-7-second-floor-framing">
            {/* 7.1 Bottom plates 2nd floor */}
            <BuildPhaseWindow start={0.0} end={0.2} active={anim7} style="drop" distance={0.25}>
              <mesh position={[0, 2.82, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[0, 2.82, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.82, 0]} material={mats.spruceWood}>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
              <mesh position={[-4.7, 2.82, 0]} material={mats.spruceWood}>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 7.2 Knee wall studs + top plate */}
            {studXs.map((x, idx) => (
              <BuildPieceSequence
                key={`kws-${x}`}
                start={0.2}
                end={0.5}
                index={idx}
                total={studXs.length}
                active={anim7}
                dropY={0.45}
              >
                <mesh position={[x, 3.5, 3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
                <mesh position={[x, 3.5, -3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            <BuildPhaseWindow start={0.48} end={0.58} active={anim7} style="drop" distance={0.3}>
              <mesh position={[0, 4.18, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[0, 4.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 7.3 Gable Wall Studs rising in 34° pitch + Escape Window Framing */}
            {studZs.map((z, idx) => {
              const topY = ridgeY - Math.abs(z) * Math.tan(pitchRad) - 0.05;
              const inEscapeWin = Math.abs(z) < 0.56;
              return (
                <BuildPieceSequence
                  key={`gs-${z}`}
                  start={0.58}
                  end={0.94}
                  index={idx}
                  total={studZs.length}
                  active={anim7}
                  dropY={0.55}
                >
                  {[4.7, -4.7].map((gx) => {
                    if (inEscapeWin) {
                      const upperH = Math.max(0.2, topY - 4.75);
                      return (
                        <React.Fragment key={`gs-${gx}-${z}`}>
                          <mesh position={[gx, 3.16, z]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.198, 0.65, 0.048]} />
                          </mesh>
                          <mesh position={[gx, 4.75 + upperH / 2, z]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.198, upperH, 0.048]} />
                          </mesh>
                        </React.Fragment>
                      );
                    }
                    const h = Math.max(0.4, topY - 2.84);
                    return (
                      <mesh key={`gs-${gx}-${z}`} position={[gx, 2.84 + h / 2, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, h, 0.048]} />
                      </mesh>
                    );
                  })}
                </BuildPieceSequence>
              );
            })}
            <BuildPhaseWindow start={0.9} end={1.0} active={anim7} style="drop" distance={0.3}>
              {[4.7, -4.7].map((gx) => (
                <React.Fragment key={`gw-${gx}`}>
                  {/* Escape window header, sill & full-height double jamb studs (karmstendere) */}
                  <mesh position={[gx, 4.72, 0]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.198, 0.148, 1.24]} />
                  </mesh>
                  <mesh position={[gx, 3.48, 0]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.198, 0.048, 1.2]} />
                  </mesh>
                  {[-0.58, 0.58].map((jz, ji) => {
                    const jambTopY = ridgeY - Math.abs(jz) * Math.tan(pitchRad) - 0.05;
                    const jambH = Math.max(1.8, jambTopY - 2.84);
                    return (
                      <mesh key={`gj-${gx}-${ji}`} position={[gx, 2.84 + jambH / 2, jz]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, jambH, 0.096]} />
                      </mesh>
                    );
                  })}
                  {/* Sloped 34° Gable Top Plates (Skrå toppsvill) trimmed cleanly at ridge & inner edge of knee-wall top plate (zero wedge/Z-fighting!) */}
                  {([1, -1] as const).map((side) => {
                    const insetTop = 0.055;
                    const insetEave = 0.2;
                    const gableRun = halfSpan - insetTop - insetEave;
                    const gableLen = gableRun / Math.cos(pitchRad);
                    const midZ = side * (insetTop + gableRun / 2);
                    const midY = ridgeY - (insetTop + gableRun / 2) * Math.tan(pitchRad) - 0.065;
                    return (
                      <mesh
                        key={`gtp-${gx}-${side}`}
                        position={[gx, midY, midZ]}
                        rotation={[side * pitchRad, 0, 0]}
                        material={mats.spruceWood}
                        castShadow
                      >
                        <boxGeometry args={[0.198, 0.092, gableLen]} />
                      </mesh>
                    );
                  })}
                </React.Fragment>
              ))}
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 8: 17 W-takstoler (m/spikerplater) -> Beslag -> Vindavstivn. */}
      {/* ================================================================= */}
      {step >= 8 && layers.framing && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-roof-trusses">
            {/* 8.1 Each W-truss lowers WITH its factory-pressed gusset nail plates attached! */}
            {trussXs.map((tx, idx) => (
              <BuildPieceSequence
                key={`truss-${tx}`}
                start={0.0}
                end={0.68}
                index={idx}
                total={trussXs.length}
                active={anim8}
                dropY={1.15}
              >
                <group position={[tx, 0, 0]}>
                  <mesh
                    position={[0, rafterCenterY, rafterCenterZ]}
                    rotation={[pitchRad, 0, 0]}
                    geometry={SHARED_FASTENER_GEOMS.trussRafter}
                    material={mats.trussWood}
                    castShadow
                  />
                  <mesh
                    position={[0, rafterCenterY, -rafterCenterZ]}
                    rotation={[-pitchRad, 0, 0]}
                    geometry={SHARED_FASTENER_GEOMS.trussRafter}
                    material={mats.trussWood}
                    castShadow
                  />
                  <mesh position={[0, 5.47, 0]} geometry={SHARED_FASTENER_GEOMS.trussCollar} material={mats.trussWood} castShadow />
                  <mesh position={[0, 6.1, 0]} geometry={SHARED_FASTENER_GEOMS.trussKingPost} material={mats.trussWood} />
                  {/* Authentic Angled Diagonal "W" Web Struts (Diagonalstaver) inside cold attic above collar beam */}
                  <mesh
                    position={[0, 5.82, 0.62]}
                    rotation={[-0.64, 0, 0]}
                    geometry={SHARED_FASTENER_GEOMS.trussDiagW}
                    material={mats.trussWood}
                  />
                  <mesh
                    position={[0, 5.82, -0.62]}
                    rotation={[0.64, 0, 0]}
                    geometry={SHARED_FASTENER_GEOMS.trussDiagW}
                    material={mats.trussWood}
                  />
                  {/* Factory-pressed spikerplater seated flush inside all truss nodes (cleanly above 2nd-floor loft ceiling!) */}
                  {layers.fasteners && (
                    <>
                      <mesh position={[0, ridgeY - 0.16, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateRidge} material={mats.galvanizedSteel} />
                      <mesh position={[0, 5.47, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateCenter} material={mats.galvanizedSteel} />
                      <mesh position={[0, 5.47, 1.82]} rotation={[pitchRad * 0.45, 0, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateNode} material={mats.galvanizedSteel} />
                      <mesh position={[0, 5.47, -1.82]} rotation={[-pitchRad * 0.45, 0, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateNode} material={mats.galvanizedSteel} />
                    </>
                  )}
                </group>
              </BuildPieceSequence>
            ))}

            {/* 8.3 Longitudinal Wind Bracing Strips + Galvanized Steel Diagonal Wind Straps (Vindbånd) */}
            <BuildPhaseWindow start={0.88} end={1.0} active={anim8} style="scaleX">
              <mesh position={[0, 5.9, 1.2]} rotation={[pitchRad, 0, 0]} material={mats.spruceWood}>
                <boxGeometry args={[9.6, 0.025, 0.11]} />
              </mesh>
              <mesh position={[0, 5.9, -1.2]} rotation={[-pitchRad, 0, 0]} material={mats.spruceWood}>
                <boxGeometry args={[9.6, 0.025, 0.11]} />
              </mesh>
              {/* Diagonal perforated steel wind-bracing X-straps across rafters */}
              <mesh position={[-2.4, 5.5, 1.8]} rotation={[pitchRad, 0.55, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.4, 0.006, 0.045]} />
              </mesh>
              <mesh position={[2.4, 5.5, 1.8]} rotation={[pitchRad, -0.55, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.4, 0.006, 0.045]} />
              </mesh>
              <mesh position={[-2.4, 5.5, -1.8]} rotation={[-pitchRad, -0.55, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.4, 0.006, 0.045]} />
              </mesh>
              <mesh position={[2.4, 5.5, -1.8]} rotation={[-pitchRad, 0.55, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.4, 0.006, 0.045]} />
              </mesh>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* 8.2 Galvanized 90×90×65 Angle Brackets locked onto top plates AFTER trusses land! */}
      {step >= 8 && layers.fasteners && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-truss-fasteners">
            {trussXs.map((tx, idx) => (
              <BuildPieceSequence
                key={`tf-${tx}`}
                start={0.68}
                end={0.88}
                index={idx}
                total={trussXs.length}
                active={anim8}
                dropY={0.18}
              >
                <TrussAngleBracket position={[tx, 4.22, 3.8]} rotationY={0} mats={mats} />
                <TrussAngleBracket position={[tx, 4.22, -3.8]} rotationY={Math.PI} mats={mats} />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
