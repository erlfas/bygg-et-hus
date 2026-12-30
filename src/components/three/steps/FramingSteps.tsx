import React, { useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';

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
  jackStud: new THREE.BoxGeometry(0.048, 2.03, 0.198),
  jackStudZ: new THREE.BoxGeometry(0.198, 2.03, 0.048),
  cornerStudInner: new THREE.BoxGeometry(0.048, 2.4, 0.098),
  kneeStud: new THREE.BoxGeometry(0.048, 1.32, 0.198),
  kneeCornerInner: new THREE.BoxGeometry(0.048, 1.32, 0.098),
  gableJackStud: new THREE.BoxGeometry(0.198, 1.81, 0.048),
  joistHalf: new THREE.BoxGeometry(0.048, 0.223, 3.7),
  hebTieStrap: new THREE.BoxGeometry(0.04, 0.006, 0.52),
  hebInfillBolt: new THREE.CylinderGeometry(0.008, 0.008, 0.17, 8),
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
    // Byggforsk 523.251 / 522.351: always close the cc 600 module grid with the East corner stud & East rim floor joist at X = +4.7
    if (arr[arr.length - 1] < 4.69) arr.push(4.7);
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
          <group name="step-4-svillmembran">
            {/* 4.1 EPDM Sill Membranes + Twin Compressible PE Foam Air-Seal Strips (Byggforsk 523.251 / TEK17 § 14-3!) unrolled 1:1 by Lars & Eirik */}
            <WorkerBuiltElement start={0.0} end={0.12} active={anim4} unrollAxis="x" origin={[4.82, 0.003, 3.8]}>
              <mesh position={[0, 0.003, 3.8]} material={mats.svillMembran}>
                <boxGeometry args={[9.64, 0.005, 0.25]} />
              </mesh>
              <mesh position={[0, 0.007, 3.885]} material={mats.epsFoam}>
                <boxGeometry args={[9.6, 0.006, 0.028]} />
              </mesh>
              <mesh position={[0, 0.007, 3.715]} material={mats.epsFoam}>
                <boxGeometry args={[9.6, 0.006, 0.028]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.0} end={0.12} active={anim4} unrollAxis="x" origin={[0, 0.003, -3.8]}>
              <mesh position={[0, 0.003, -3.8]} material={mats.svillMembran}>
                <boxGeometry args={[9.64, 0.005, 0.25]} />
              </mesh>
              <mesh position={[0, 0.007, -3.885]} material={mats.epsFoam}>
                <boxGeometry args={[9.6, 0.006, 0.028]} />
              </mesh>
              <mesh position={[0, 0.007, -3.715]} material={mats.epsFoam}>
                <boxGeometry args={[9.6, 0.006, 0.028]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.12} end={0.24} active={anim4} unrollAxis="z" origin={[4.7, 0.003, 3.68]}>
              <mesh position={[4.7, 0.003, 0]} material={mats.svillMembran}>
                <boxGeometry args={[0.25, 0.005, 7.36]} />
              </mesh>
              <mesh position={[4.785, 0.007, 0]} material={mats.epsFoam}>
                <boxGeometry args={[0.028, 0.006, 7.32]} />
              </mesh>
              <mesh position={[4.615, 0.007, 0]} material={mats.epsFoam}>
                <boxGeometry args={[0.028, 0.006, 7.32]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.12} end={0.24} active={anim4} unrollAxis="z" origin={[-4.7, 0.003, 0]}>
              <mesh position={[-4.7, 0.003, 0]} material={mats.svillMembran}>
                <boxGeometry args={[0.25, 0.005, 7.36]} />
              </mesh>
              <mesh position={[-4.785, 0.007, 0]} material={mats.epsFoam}>
                <boxGeometry args={[0.028, 0.006, 7.32]} />
              </mesh>
              <mesh position={[-4.615, 0.007, 0]} material={mats.epsFoam}>
                <boxGeometry args={[0.028, 0.006, 7.32]} />
              </mesh>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {step >= 4 && layers.framing && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-bunnsvill">
            {/* 4.2 Impregnated 48×198 Sill Plates split into 8 realistic 3.1–5.5 m timber sections (2 per wall with clean butt joints) installed piece-by-piece by Lars (Front/East) & Eirik (Back/West)! */}
            {(
              [
                { pos: [-3.25, 0.028, 3.8] as [number, number, number], size: [3.1, 0.048, 0.198] as [number, number, number] },
                { pos: [2.05, 0.028, 3.8] as [number, number, number], size: [5.5, 0.048, 0.198] as [number, number, number] },
                { pos: [4.7, 0.028, 1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number] },
                { pos: [4.7, 0.028, -1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number] },
              ]
            ).map((sec, idx) => (
              <BuildPieceSequence
                key={`sill-lars-${idx}`}
                start={0.24}
                end={0.48}
                index={idx}
                total={4}
                active={anim4}
                dropY={0.08}
              >
                <mesh position={sec.pos} material={mats.impregnatedWood} castShadow receiveShadow>
                  <boxGeometry args={sec.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {(
              [
                { pos: [2.4, 0.028, -3.8] as [number, number, number], size: [4.8, 0.048, 0.198] as [number, number, number] },
                { pos: [-2.4, 0.028, -3.8] as [number, number, number], size: [4.8, 0.048, 0.198] as [number, number, number] },
                { pos: [-4.7, 0.028, -1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number] },
                { pos: [-4.7, 0.028, 1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number] },
              ]
            ).map((sec, idx) => (
              <BuildPieceSequence
                key={`sill-eirik-${idx}`}
                start={0.24}
                end={0.48}
                index={idx}
                total={4}
                active={anim4}
                dropY={0.08}
              >
                <mesh position={sec.pos} material={mats.impregnatedWood} castShadow receiveShadow>
                  <boxGeometry args={sec.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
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
                dropY={0.1}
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
                dropY={0.1}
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
            {/* 5.1 Front (Lars), Back (Henrik), East (Eirik) & West (Oskar) Studs raised 1:1 stud-by-stud with zero ghost drops! */}
            {studXs.map((x, idx) => {
              const inDoor = x > -1.68 && x < -0.72;
              const inWin1 = x > 0.92 && x < 2.28;
              const inWin2 = x > 2.72 && x < 4.08;
              const inKWin = x > 1.22 && x < 2.78;
              const inBWin = x > -3.48 && x < -2.72;
              return (
                <React.Fragment key={`stx-${x}`}>
                  {/* Front stud -> built 1:1 by Lars (worker 0) */}
                  <BuildPieceSequence start={0.0} end={0.48} index={idx} total={studXs.length} active={anim5} dropY={0.14}>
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
                  </BuildPieceSequence>

                  {/* Back stud -> built 1:1 by Henrik (worker 2) */}
                  <BuildPieceSequence start={0.0} end={0.48} index={idx} total={studXs.length} active={anim5} dropY={0.14}>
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
                </React.Fragment>
              );
            })}

            {studZs.map((z, idx) => {
              const inEastWin = z > -0.78 && z < 0.78;
              return (
                <React.Fragment key={`stz-${z}`}>
                  {/* East stud -> built 1:1 by Eirik (worker 1) */}
                  <BuildPieceSequence start={0.0} end={0.48} index={idx} total={studZs.length} active={anim5} dropY={0.14}>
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
                  </BuildPieceSequence>
                  {/* West stud -> built 1:1 by Oskar (worker 3) */}
                  <BuildPieceSequence start={0.0} end={0.48} index={idx} total={studZs.length} active={anim5} dropY={0.14}>
                    <mesh position={[-4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                  </BuildPieceSequence>
                </React.Fragment>
              );
            })}
            {/* 5.1B Thermal-Bridge-Free Norwegian L-Corner Interior Nailer Studs (48×98 spikerstender, Byggforsk 523.251!) */}
            <WorkerBuiltElement start={0.38} end={0.48} active={anim5} seatOffset={[0, 0.1, 0]}>
              {[
                [4.576, 3.65],
                [-4.576, 3.65],
                [4.576, -3.65],
                [-4.576, -3.65],
              ].map(([cx, cz], ci) => (
                <mesh
                  key={`lcorner-${ci}`}
                  position={[cx, 1.25, cz]}
                  geometry={SHARED_FASTENER_GEOMS.cornerStudInner}
                  material={mats.spruceWood}
                  castShadow
                />
              ))}
            </WorkerBuiltElement>

            {/* 5.2 Window/Door King Studs, Shortened Load-Bearing Jack Studs (Opplagsstendere stopping cleanly under header, Byggforsk 523.251!), Sills & 2×48×198 Headers! */}
            {/* Front Door header, king studs & jack studs -> Lars (0.48..0.56) */}
            <WorkerBuiltElement start={0.48} end={0.56} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[-1.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-1.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[-0.676, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-0.724, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[-1.2, 2.18, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.0, 0.198, 0.198]} />
              </mesh>
            </WorkerBuiltElement>
            {/* Front Living Room Window #1 -> Lars (0.56..0.64) & Window #2 -> Lars (0.64..0.72) */}
            {[
              { cx: 1.6, start: 0.56, end: 0.64 },
              { cx: 3.4, start: 0.64, end: 0.72 },
            ].map(({ cx, start, end }) => (
              <WorkerBuiltElement key={`fw-${cx}`} start={start} end={end} active={anim5} seatOffset={[0, 0.12, 0]}>
                <mesh position={[cx - 0.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                <mesh position={[cx - 0.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                <mesh position={[cx + 0.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                <mesh position={[cx + 0.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                <mesh position={[cx, 2.18, 3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.4, 0.198, 0.198]} />
                </mesh>
                <mesh position={[cx, 0.83, 3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.31, 0.048, 0.198]} />
                </mesh>
              </WorkerBuiltElement>
            ))}
            {/* Kitchen back window (X = 2.0) -> Henrik (0.48..0.60) */}
            <WorkerBuiltElement start={0.48} end={0.6} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[1.176, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[1.224, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[2.824, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[2.776, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[2.0, 2.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.6, 0.198, 0.198]} />
              </mesh>
              <mesh position={[2.0, 0.98, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.51, 0.048, 0.198]} />
              </mesh>
            </WorkerBuiltElement>
            {/* Bathroom back window (X = -3.1) -> Henrik (0.60..0.72) */}
            <WorkerBuiltElement start={0.6} end={0.72} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[-3.524, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-3.476, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[-2.676, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-2.724, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[-3.1, 2.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.8, 0.198, 0.198]} />
              </mesh>
              <mesh position={[-3.1, 1.28, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.71, 0.048, 0.198]} />
              </mesh>
            </WorkerBuiltElement>
            {/* East window header, king studs & shortened jack studs -> Eirik (0.48..0.72) */}
            <WorkerBuiltElement start={0.48} end={0.72} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[4.7, 1.25, -0.824]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 1.065, -0.776]} geometry={SHARED_FASTENER_GEOMS.jackStudZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 1.25, 0.824]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 1.065, 0.776]} geometry={SHARED_FASTENER_GEOMS.jackStudZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 2.18, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.198, 1.6]} />
              </mesh>
              <mesh position={[4.7, 0.83, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 1.51]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 5.3 Double Top Plate (each wall nailed 1:1 by its own carpenter on trestle: Front=Lars, East=Eirik, Back=Henrik, West=Oskar!) */}
            <WorkerBuiltElement start={0.72} end={0.8} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[-2.4, 2.5, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[4.8, 0.096, 0.198]} />
              </mesh>
              <mesh position={[-4.7, 2.552, 3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.8} end={0.88} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[2.4, 2.5, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[4.8, 0.096, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.552, 3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.72} end={0.88} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[0, 2.5, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.552, -3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.72} end={0.88} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[4.7, 2.5, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.096, 7.4]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.72} end={0.88} active={anim5} seatOffset={[0, 0.12, 0]}>
              <mesh position={[-4.7, 2.5, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.096, 7.4]} />
              </mesh>
              <mesh position={[-4.7, 2.552, -3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 5.4 Interior Partition Walls & Temporary Diagonal Bracing — stud-by-stud & plate-by-plate (0.88..1.00)!
                Order: bottom plates -> 8 individual partition studs -> door header & cripple -> top plates -> diagonal bracing */}
            {/* Bottom plates (indices 0..2) with acoustic & capillary-breaking EPDM sill gasket (Lyd- og fuktpakning, Byggforsk 524.215 / NS 8175!) */}
            <BuildPieceSequence start={0.88} end={1.0} index={0} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-2.0, 0.0025, -2.45]} material={mats.svillMembran}>
                <boxGeometry args={[0.106, 0.005, 2.5]} />
              </mesh>
              <mesh position={[-2.0, 0.029, -2.45]} material={mats.spruceWood}>
                <boxGeometry args={[0.098, 0.048, 2.5]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.88} end={1.0} index={1} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-3.975, 0.0025, -1.2]} material={mats.svillMembran}>
                <boxGeometry args={[1.25, 0.005, 0.106]} />
              </mesh>
              <mesh position={[-3.975, 0.029, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[1.25, 0.048, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.88} end={1.0} index={2} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-2.225, 0.0025, -1.2]} material={mats.svillMembran}>
                <boxGeometry args={[0.45, 0.005, 0.106]} />
              </mesh>
              <mesh position={[-2.225, 0.029, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[0.45, 0.048, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            {/* 4 East partition studs (indices 3..6) */}
            {[-3.4, -2.8, -2.2, -1.6].map((z, si) => (
              <BuildPieceSequence key={`iw-x-${z}`} start={0.88} end={1.0} index={3 + si} total={17} active={anim5} dropY={0.1}>
                <mesh position={[-2.0, 1.25, z]} material={mats.spruceWood}>
                  <boxGeometry args={[0.098, 2.4, 0.048]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 4 South partition studs including door jamb studs at X = -3.35 & X = -2.45 (indices 7..10) */}
            {[-4.2, -3.6, -3.35, -2.45].map((x, si) => (
              <BuildPieceSequence key={`iw-z-${x}`} start={0.88} end={1.0} index={7 + si} total={17} active={anim5} dropY={0.1}>
                <mesh position={[x, 1.25, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 2.4, 0.098]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 48×98 door header (overdekning) & short cripple stud above bathroom doorway (indices 11..12) */}
            <BuildPieceSequence start={0.88} end={1.0} index={11} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-2.9, 2.13, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[0.92, 0.098, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.88} end={1.0} index={12} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-2.9, 2.31, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[0.048, 0.27, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            {/* Top plates (indices 13..14) */}
            <BuildPieceSequence start={0.88} end={1.0} index={13} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-2.0, 2.47, -2.45]} material={mats.spruceWood}>
                <boxGeometry args={[0.098, 0.048, 2.5]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.88} end={1.0} index={14} total={17} active={anim5} dropY={0.1}>
              <mesh position={[-3.3, 2.47, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[2.6, 0.048, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            {/* Front & West temporary diagonal bracing (indices 15..16) */}
            {step < 10 && (
              <>
                <BuildPieceSequence start={0.88} end={1.0} index={15} total={17} active={anim5} dropY={0.1}>
                  <mesh position={[-3.2, 1.25, 3.68]} rotation={[0, 0, 0.72]} material={mats.spruceWood}>
                    <boxGeometry args={[2.85, 0.098, 0.023]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.88} end={1.0} index={16} total={17} active={anim5} dropY={0.1}>
                  <mesh position={[-4.58, 1.25, 1.6]} rotation={[0.72, 0, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.023, 0.098, 2.85]} />
                  </mesh>
                </BuildPieceSequence>
              </>
            )}
            {/* 5.4B Bathroom Horizontal Timber Backing / Spikerslag (36×148) for Wall-Hung Vanity, Shower Mixer & Towel Rail (Byggforsk 524.215 / BVN 41.201!) */}
            {[
              { pos: [-2.5, 0.86, -3.73] as [number, number, number], size: [1.15, 0.148, 0.036] as [number, number, number] },
              { pos: [-3.75, 1.12, -3.73] as [number, number, number], size: [0.65, 0.148, 0.036] as [number, number, number] },
              { pos: [-4.63, 1.38, -2.18] as [number, number, number], size: [0.036, 0.148, 0.85] as [number, number, number] },
            ].map((spk, si) => (
              <BuildPieceSequence key={`bath-spk-${si}`} start={0.9} end={1.0} index={si} total={3} active={anim5} dropY={0.08}>
                <mesh position={spk.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={spk.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 6: Stålbjelke -> Gulvbjelker -> Bjelkesko -> 22 mm Gulvspon  */}
      {/* ================================================================= */}
      {step >= 6 && layers.framing && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-6-floor-joists">
            {/* 6.1 Steel Columns (3 HUP 100×100 installed sequentially 0.00..0.12) -> HEB 200 Main Beam + Timber Infill Ledgers (0.12..0.17) -> 10 M12 Through-Bolts (0.17..0.24) */}
            <group name="heb200-steel-beam">
              {[-4.5, -0.2, 4.64].map((cx, ci) => (
                <BuildPieceSequence
                  key={`col-${cx}`}
                  start={0.0}
                  end={0.12}
                  index={ci}
                  total={3}
                  active={anim6}
                  dropY={0.12}
                >
                  {/* HUP 100×100 Steel Column (East column at X = 4.64 aligned flush behind East window center mullion!) */}
                  <group position={[cx, 0, 0]}>
                    <mesh position={[0, 1.28, 0]} material={mats.steelBeam} castShadow>
                      <boxGeometry args={[0.1, 2.54, 0.1]} />
                    </mesh>
                    <mesh position={[0, 0.012, 0]} geometry={SHARED_FASTENER_GEOMS.colPlate} material={mats.galvanizedSteel} />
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
                </BuildPieceSequence>
              ))}
              {/* HEB 200 steel beam -> South & North 48×170 timber web infill ledgers (Treinnlegg i HEB 200-steg, Byggforsk 522.351!) */}
              <BuildPieceSequence start={0.12} end={0.17} index={0} total={3} active={anim6} dropY={0.14}>
                <mesh position={[0, 2.75, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.56, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.655, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.17, 0.02]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.12} end={0.17} index={1} total={3} active={anim6} dropY={0.08}>
                <mesh position={[0, 2.655, 0.056]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[9.36, 0.168, 0.088]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.12} end={0.17} index={2} total={3} active={anim6} dropY={0.08}>
                <mesh position={[0, 2.655, -0.056]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[9.36, 0.168, 0.088]} />
                </mesh>
              </BuildPieceSequence>
              {/* Through-bolted M12 web fasteners cc 900 mm installed bolt-by-bolt with spinY (0.17..0.24) */}
              {[-4.05, -3.15, -2.25, -1.35, -0.45, 0.45, 1.35, 2.25, 3.15, 4.05].map((bx, bi) => (
                <BuildPieceSequence
                  key={`hebb-${bi}`}
                  start={0.17}
                  end={0.24}
                  index={bi}
                  total={10}
                  active={anim6}
                  dropY={0.04}
                  spinY
                  pivot={[bx, 2.655, 0]}
                >
                  <mesh
                    position={[bx, 2.655, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    geometry={SHARED_FASTENER_GEOMS.hebInfillBolt}
                    material={mats.boltSteel}
                  />
                </BuildPieceSequence>
              ))}
            </group>

            {/* 6.2 Floor Joists 48×223 flush-framed into BOTH sides of HEB 200 steel beam (Z = ±0.10, Byggforsk 522.351 — ZERO phasing through steel!)
                Also trims joist x = 1.3 cleanly around the masonry Elementpipe at (1.2, -0.6) with >= 100 mm fire clearance (TEK17 § 11-8 / Byggforsk 552.135)! */}
            {studXs.map((x, idx) => {
              const inStairX = x > -3.55 && x < -1.25;
              const inChimneyX = Math.abs(x - 1.3) < 0.05;
              return (
                <BuildPieceSequence
                  key={`fj-${x}`}
                  start={0.24}
                  end={0.62}
                  index={idx}
                  total={studXs.length}
                  active={anim6}
                  dropY={0.14}
                >
                  {inStairX ? (
                    <>
                      {/* North of HEB 200 (Z ∈ [-3.80 .. -0.10]) */}
                      <mesh position={[x, 2.66, -1.95]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                      {/* Short bay between HEB 200 (+0.10) & North stairwell trimmer (+0.35) */}
                      <mesh position={[x, 2.66, 0.225]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 0.25]} />
                      </mesh>
                      {/* South of stairwell trimmer (+2.45 .. +3.80) */}
                      <mesh position={[x, 2.66, 3.125]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 1.35]} />
                      </mesh>
                    </>
                  ) : inChimneyX ? (
                    <>
                      {/* Trimmed North of chimney (Z ∈ [-3.80 .. -0.94]) & South of HEB 200 (Z ∈ [+0.10 .. +3.80]) */}
                      <mesh position={[x, 2.66, -2.37]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 2.86]} />
                      </mesh>
                      <mesh position={[x, 2.66, -0.18]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 0.16]} />
                      </mesh>
                      <mesh position={[x, 2.66, 1.95]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                    </>
                  ) : (
                    <>
                      {/* Flush-framed North & South joist halves meeting HEB 200 steel beam cleanly at Z = ±0.10 */}
                      <mesh position={[x, 2.66, -1.95]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                      <mesh position={[x, 2.66, 1.95]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                    </>
                  )}
                </BuildPieceSequence>
              );
            })}

            {/* 6.3 Stairwell Trimmers (Lars 0.62..0.73 & 0.73..0.84) + Chimney Trimmers, Rim Joists & Mid-Span Blocking (Eirik 0.62..0.84) — beam-by-beam! */}
            {(
              [
                { pos: [-3.6, 2.66, -1.95] as [number, number, number], size: [0.096, 0.223, 3.7] as [number, number, number] },
                { pos: [-3.6, 2.66, 1.95] as [number, number, number], size: [0.096, 0.223, 3.7] as [number, number, number] },
                { pos: [-2.4, 2.66, 0.4] as [number, number, number], size: [2.31, 0.223, 0.096] as [number, number, number] },
              ]
            ).map((beam, bi) => (
              <BuildPieceSequence key={`trm-n-${bi}`} start={0.62} end={0.73} index={bi} total={3} active={anim6} dropY={0.1}>
                <mesh position={beam.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={beam.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {(
              [
                { pos: [-1.2, 2.66, -1.95] as [number, number, number], size: [0.096, 0.223, 3.7] as [number, number, number] },
                { pos: [-1.2, 2.66, 1.95] as [number, number, number], size: [0.096, 0.223, 3.7] as [number, number, number] },
                { pos: [-2.4, 2.66, 2.4] as [number, number, number], size: [2.31, 0.223, 0.096] as [number, number, number] },
              ]
            ).map((beam, bi) => (
              <BuildPieceSequence key={`trm-s-${bi}`} start={0.73} end={0.84} index={bi} total={3} active={anim6} dropY={0.1}>
                <mesh position={beam.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={beam.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* Chimney floor-joist double trimmer headers (≥100 mm fire clearance, TEK17 § 11-8!), rim joists & mid-span blocking (Byggforsk 522.351) */}
            {(
              [
                { pos: [1.3, 2.66, -0.94] as [number, number, number], size: [1.15, 0.223, 0.096] as [number, number, number], shadow: true },
                { pos: [1.3, 2.66, -0.26] as [number, number, number], size: [1.15, 0.223, 0.096] as [number, number, number], shadow: true },
                { pos: [0, 2.66, 3.87] as [number, number, number], size: [9.6, 0.223, 0.048] as [number, number, number], shadow: true },
                { pos: [0, 2.66, -3.87] as [number, number, number], size: [9.6, 0.223, 0.048] as [number, number, number], shadow: true },
                { pos: [1.9, 2.66, 1.9] as [number, number, number], size: [5.5, 0.19, 0.045] as [number, number, number], shadow: false },
                { pos: [1.9, 2.66, -1.9] as [number, number, number], size: [5.5, 0.19, 0.045] as [number, number, number], shadow: false },
                { pos: [-2.9, 2.66, -1.9] as [number, number, number], size: [3.35, 0.19, 0.045] as [number, number, number], shadow: false },
                { pos: [-4.15, 2.66, 1.9] as [number, number, number], size: [1.05, 0.19, 0.045] as [number, number, number], shadow: false },
              ]
            ).map((beam, bi) => (
              <BuildPieceSequence key={`trm-e-${bi}`} start={0.62} end={0.84} index={bi} total={8} active={anim6} dropY={0.1}>
                <mesh position={beam.pos} material={mats.spruceWood} castShadow={beam.shadow}>
                  <boxGeometry args={beam.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 6.4 22 mm Gulvspon Subfloor */}
            {step === 6 ? (
              <group name="subfloor-sponplater-step6-cutaway">
                {/* Back North row laid sheet-by-sheet right before workers kneel on it! */}
                {[-4.0, -2.4, -0.8, 0.8, 2.4, 4.0].map((px, pi) => (
                  <BuildPieceSequence
                    key={`sf6-back-${pi}`}
                    start={0.78}
                    end={0.84}
                    index={pi}
                    total={6}
                    active={anim6}
                    dropY={0.1}
                  >
                    <mesh position={[px, 2.785, -2.975]} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={[1.592, 0.022, 1.742]} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
                {/* Mid-North row laid sheet-by-sheet (0.84..0.98) right in front of kneeling workers Lars & Eirik! */}
                {[-4.0, -2.4, -0.8, 0.8, 2.4, 4.0].map((px, pi) => (
                  <BuildPieceSequence
                    key={`sf6-mid-${pi}`}
                    start={0.84}
                    end={0.98}
                    index={pi}
                    total={6}
                    active={anim6}
                    dropY={0.1}
                  >
                    <mesh position={[px, 2.785, -1.225]} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={[1.592, 0.022, 1.742]} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
              </group>
            ) : (
              <group name="subfloor-sponplater">
                {/* 22 mm Gulvspon Subfloor cleanly trimmed around Stairwell AND ≥ 100 mm clear of Masonry Elementpipe at (1.2, -0.6) (TEK17 § 11-8 / Byggforsk 552.135!) */}
                {(
                  [
                    { pos: [-0.16, 2.785, 0] as [number, number, number], size: [2.08, 0.022, 7.7] as [number, number, number] },
                    { pos: [3.16, 2.785, 0] as [number, number, number], size: [3.28, 0.022, 7.7] as [number, number, number] },
                    { pos: [1.2, 2.785, -2.385] as [number, number, number], size: [0.64, 0.022, 2.93] as [number, number, number] },
                    { pos: [1.2, 2.785, 1.785] as [number, number, number], size: [0.64, 0.022, 4.13] as [number, number, number] },
                    { pos: [-3.0, 2.785, -1.725] as [number, number, number], size: [3.6, 0.022, 4.25] as [number, number, number] },
                    { pos: [-3.0, 2.785, 3.125] as [number, number, number], size: [3.6, 0.022, 1.45] as [number, number, number] },
                    { pos: [-4.2, 2.785, 1.4] as [number, number, number], size: [1.2, 0.022, 2.0] as [number, number, number] },
                  ]
                ).map((panel, pi) => (
                  <mesh key={`sf-${pi}`} position={panel.pos} material={mats.subfloorWood} receiveShadow>
                    <boxGeometry args={panel.size} />
                  </mesh>
                ))}
                {/* Mandatory Temporary HMS Stairwell Fall-Protection Guardrail (Midlertidig trappehullsikring 1,0 m m/fotlist, Arbeidstilsynet § 17-10 / Byggforsk 520.212 — active Steps 7–14 until permanent Stair/Gallery Guardrail in Step 15!) */}
                {step >= 7 && step <= 14 && (
                  <group name="temp-hms-stairwell-guardrail" position={[0, 2.796, 0]}>
                    {[
                      [-3.6, 0.42],
                      [-1.2, 0.42],
                      [-1.2, 2.4],
                      [-3.6, 2.4],
                    ].map(([px, pz], pi) => (
                      <mesh key={`hms-p-${pi}`} position={[px, 0.52, pz]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.065, 1.04, 0.065]} />
                      </mesh>
                    ))}
                    {[0.5, 1.0].map((ry, ri) => (
                      <React.Fragment key={`hms-r-${ri}`}>
                        <mesh position={[-2.4, ry, 0.42]} material={mats.spruceWood}>
                          <boxGeometry args={[2.46, 0.08, 0.03]} />
                        </mesh>
                        <mesh position={[-2.4, ry, 2.4]} material={mats.spruceWood}>
                          <boxGeometry args={[2.46, 0.08, 0.03]} />
                        </mesh>
                        <mesh position={[-1.2, ry, 1.41]} material={mats.spruceWood}>
                          <boxGeometry args={[0.03, 0.08, 2.04]} />
                        </mesh>
                        <mesh position={[-3.6, ry, 1.41]} material={mats.spruceWood}>
                          <boxGeometry args={[0.03, 0.08, 2.04]} />
                        </mesh>
                      </React.Fragment>
                    ))}
                    {/* High-visibility yellow HMS toe-boards (Fotlist 150 mm) preventing tools dropping into 1st floor */}
                    <mesh position={[-2.4, 0.08, 0.42]} material={mats.insulation}>
                      <boxGeometry args={[2.44, 0.14, 0.028]} />
                    </mesh>
                    <mesh position={[-2.4, 0.08, 2.4]} material={mats.insulation}>
                      <boxGeometry args={[2.44, 0.14, 0.028]} />
                    </mesh>
                    <mesh position={[-1.2, 0.08, 1.41]} material={mats.insulation}>
                      <boxGeometry args={[0.028, 0.14, 2.02]} />
                    </mesh>
                    <mesh position={[-3.6, 0.08, 1.41]} material={mats.insulation}>
                      <boxGeometry args={[0.028, 0.14, 2.02]} />
                    </mesh>
                  </group>
                )}
              </group>
            )}
          </group>
        </StepGroup>
      )}

      {step >= 6 && layers.fasteners && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-6-joist-hangers">
            {/* Galvanized Joist Hangers & Top-Flange Tension Tie Straps (Bjelkesko + spikerbånd) along BOTH sides of HEB 200 nailed strictly one-by-one (0.56..0.78, Byggforsk 522.351!) */}
            {(() => {
              const hebFasteners: React.ReactNode[] = [];
              studXs
                .filter((x) => x > -4.6 && x < 4.6)
                .forEach((x) => {
                  hebFasteners.push(
                    <JoistHanger key={`heb-jhs-${x}`} position={[x, 2.66, 0.1]} rotationY={0} mats={mats} />,
                    <JoistHanger key={`heb-jhn-${x}`} position={[x, 2.66, -0.1]} rotationY={Math.PI} mats={mats} />,
                    <mesh key={`heb-ts-${x}`} position={[x, 2.774, 0]} geometry={SHARED_FASTENER_GEOMS.hebTieStrap} material={mats.galvanizedSteel} />
                  );
                });
              [-3.6, -1.2].forEach((tx) => {
                hebFasteners.push(
                  <JoistHanger key={`heb-trs-${tx}`} position={[tx, 2.66, 0.1]} rotationY={0} scaleX={1.65} mats={mats} />,
                  <JoistHanger key={`heb-trn-${tx}`} position={[tx, 2.66, -0.1]} rotationY={Math.PI} scaleX={1.65} mats={mats} />
                );
              });
              return hebFasteners.map((el, fi) => (
                <BuildPieceSequence
                  key={`heb-f-${fi}`}
                  start={0.56}
                  end={0.78}
                  index={fi}
                  total={hebFasteners.length}
                  active={anim6}
                  dropY={0.06}
                >
                  {el}
                </BuildPieceSequence>
              ));
            })()}
            {/* North stairwell joist hangers nailed strictly one-by-one by Lars (0.62..0.73) */}
            {(() => {
              const northHangers: React.ReactNode[] = [
                ...studXs
                  .filter((x) => x > -3.55 && x < -1.25)
                  .map((x) => <JoistHanger key={`jhn-${x}`} position={[x, 2.66, 0.35]} rotationY={Math.PI} mats={mats} />),
                <JoistHanger key="jhn-e" position={[-1.248, 2.66, 0.4]} rotationY={-Math.PI / 2} scaleX={1.85} mats={mats} />,
                <JoistHanger key="jhn-w" position={[-3.552, 2.66, 0.4]} rotationY={Math.PI / 2} scaleX={1.85} mats={mats} />,
              ];
              return northHangers.map((el, fi) => (
                <BuildPieceSequence
                  key={`jhn-seq-${fi}`}
                  start={0.62}
                  end={0.73}
                  index={fi}
                  total={northHangers.length}
                  active={anim6}
                  dropY={0.06}
                >
                  {el}
                </BuildPieceSequence>
              ));
            })()}
            {/* South stairwell + chimney trimmer joist hangers nailed strictly one-by-one (0.73..0.84, Byggforsk 552.135) */}
            {(() => {
              const southChimneyHangers: React.ReactNode[] = [
                ...studXs
                  .filter((x) => x > -3.55 && x < -1.25)
                  .map((x) => <JoistHanger key={`jhs-${x}`} position={[x, 2.66, 2.45]} rotationY={0} mats={mats} />),
                <JoistHanger key="jhs-e" position={[-1.248, 2.66, 2.4]} rotationY={-Math.PI / 2} scaleX={1.85} mats={mats} />,
                <JoistHanger key="jhs-w" position={[-3.552, 2.66, 2.4]} rotationY={Math.PI / 2} scaleX={1.85} mats={mats} />,
                <JoistHanger key="jhc-n" position={[1.3, 2.66, -0.99]} rotationY={Math.PI} mats={mats} />,
                <JoistHanger key="jhc-s" position={[1.3, 2.66, -0.21]} rotationY={0} mats={mats} />,
                <JoistHanger key="jhc-w" position={[0.748, 2.66, -0.94]} rotationY={Math.PI / 2} scaleX={1.5} mats={mats} />,
                <JoistHanger key="jhc-e" position={[1.852, 2.66, -0.94]} rotationY={-Math.PI / 2} scaleX={1.5} mats={mats} />,
              ];
              return southChimneyHangers.map((el, fi) => (
                <BuildPieceSequence
                  key={`jhsc-seq-${fi}`}
                  start={0.73}
                  end={0.84}
                  index={fi}
                  total={southChimneyHangers.length}
                  active={anim6}
                  dropY={0.06}
                >
                  {el}
                </BuildPieceSequence>
              ));
            })()}
            {/* 8 Galvanized Steel Inter-Story Wind-Uplift Tie Straps (Hullbånd 40×2 mm forankring av etasjeskiller, Byggforsk 522.351 / Eurokode 5!) */}
            {(
              [
                { pos: [-4.4, 2.64, 3.898] as [number, number, number], size: [0.045, 0.58, 0.008] as [number, number, number] },
                { pos: [0.0, 2.64, 3.898] as [number, number, number], size: [0.045, 0.58, 0.008] as [number, number, number] },
                { pos: [4.4, 2.64, 3.898] as [number, number, number], size: [0.045, 0.58, 0.008] as [number, number, number] },
                { pos: [4.798, 2.64, 0.0] as [number, number, number], size: [0.008, 0.58, 0.045] as [number, number, number] },
                { pos: [4.4, 2.64, -3.898] as [number, number, number], size: [0.045, 0.58, 0.008] as [number, number, number] },
                { pos: [0.0, 2.64, -3.898] as [number, number, number], size: [0.045, 0.58, 0.008] as [number, number, number] },
                { pos: [-4.4, 2.64, -3.898] as [number, number, number], size: [0.045, 0.58, 0.008] as [number, number, number] },
                { pos: [-4.798, 2.64, 0.0] as [number, number, number], size: [0.008, 0.58, 0.045] as [number, number, number] },
              ]
            ).map((strap, si) => (
              <BuildPieceSequence key={`ist-${si}`} start={0.8} end={0.88} index={si} total={8} active={anim6} dropY={0.05}>
                <mesh position={strap.pos} material={mats.galvanizedSteel}>
                  <boxGeometry args={strap.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 7: Bunnsvill 2.etg -> Knevegger 1,40 m -> Gavltrekant 34°    */}
      {/* ================================================================= */}
      {step >= 7 && layers.framing && (
        <StepGroup stepId={7} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-7-second-floor-framing">
            {/* 7.1 Bottom plates 2nd floor: 4 individual wall plates installed piece-by-piece (0.00..0.20) */}
            {(
              [
                { pos: [0, 2.82, 3.8] as [number, number, number], size: [9.6, 0.048, 0.198] as [number, number, number], shadow: true },
                { pos: [4.7, 2.82, 0] as [number, number, number], size: [0.198, 0.048, 7.4] as [number, number, number], shadow: false },
                { pos: [0, 2.82, -3.8] as [number, number, number], size: [9.6, 0.048, 0.198] as [number, number, number], shadow: true },
                { pos: [-4.7, 2.82, 0] as [number, number, number], size: [0.198, 0.048, 7.4] as [number, number, number], shadow: false },
              ]
            ).map((plate, pi) => (
              <BuildPieceSequence key={`bp2-${pi}`} start={0.0} end={0.2} index={pi} total={4} active={anim7} dropY={0.08}>
                <mesh position={plate.pos} material={mats.spruceWood} castShadow={plate.shadow}>
                  <boxGeometry args={plate.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 7.2 Knee wall studs (Front=Lars, Back=Eirik) + 4 L-corner nailers & 2 top plates (6 sequential pieces, 0.50..0.58) */}
            {studXs.map((x, idx) => (
              <BuildPieceSequence
                key={`kws-${x}`}
                start={0.2}
                end={0.5}
                index={idx}
                total={studXs.length}
                active={anim7}
                dropY={0.14}
              >
                <mesh position={[x, 3.5, 3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
                <mesh position={[x, 3.5, -3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* 2nd-Floor Thermal-Bridge-Free L-Corner Interior Nailer Studs (48×98, Byggforsk 523.251!) (indices 0..3) */}
            {[
              [4.576, 3.65],
              [-4.576, 3.65],
              [4.576, -3.65],
              [-4.576, -3.65],
            ].map(([cx, cz], ci) => (
              <BuildPieceSequence key={`klc-${ci}`} start={0.5} end={0.58} index={ci} total={6} active={anim7} dropY={0.1}>
                <mesh
                  position={[cx, 3.5, cz]}
                  geometry={SHARED_FASTENER_GEOMS.kneeCornerInner}
                  material={mats.spruceWood}
                  castShadow
                />
              </BuildPieceSequence>
            ))}
            {/* Front & Back knee-wall double top plates (indices 4..5) */}
            <BuildPieceSequence start={0.5} end={0.58} index={4} total={6} active={anim7} dropY={0.1}>
              <mesh position={[0, 4.18, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.5} end={0.58} index={5} total={6} active={anim7} dropY={0.1}>
              <mesh position={[0, 4.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
            </BuildPieceSequence>

            {/* 7.3 Gable Wall Studs rising in 34° pitch (East=Lars, West=Eirik) + Escape Window Framing */}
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
                  dropY={0.14}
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
            {/* East & West Escape Window King/Jack Studs, Sills, Headers & Sloped Gable Top Plates installed piece-by-piece (0.92..1.00)! */}
            {[4.7, -4.7].map((gx) => {
              const jambTopY = ridgeY - 0.624 * Math.tan(pitchRad) - 0.05;
              const jambH = Math.max(1.8, jambTopY - 2.84);
              const insetTop = 0.055;
              const insetEave = 0.2;
              const gableRun = halfSpan - insetTop - insetEave;
              const gableLen = gableRun / Math.cos(pitchRad);
              const midZAbs = insetTop + gableRun / 2;
              const midY = ridgeY - midZAbs * Math.tan(pitchRad) - 0.065;
              const gablePieces: React.ReactNode[] = [
                <mesh key={`gk-n-${gx}`} position={[gx, 2.84 + jambH / 2, -0.624]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, jambH, 0.048]} />
                </mesh>,
                <mesh key={`gj-n-${gx}`} position={[gx, 3.745, -0.576]} geometry={SHARED_FASTENER_GEOMS.gableJackStud} material={mats.spruceWood} castShadow />,
                <mesh key={`gk-s-${gx}`} position={[gx, 2.84 + jambH / 2, 0.624]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, jambH, 0.048]} />
                </mesh>,
                <mesh key={`gj-s-${gx}`} position={[gx, 3.745, 0.576]} geometry={SHARED_FASTENER_GEOMS.gableJackStud} material={mats.spruceWood} castShadow />,
                <mesh key={`gsill-${gx}`} position={[gx, 3.48, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.048, 1.12]} />
                </mesh>,
                <mesh key={`ghdr-${gx}`} position={[gx, 4.72, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.148, 1.2]} />
                </mesh>,
                <mesh key={`gtp-s-${gx}`} position={[gx, midY, midZAbs]} rotation={[pitchRad, 0, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.092, gableLen]} />
                </mesh>,
                <mesh key={`gtp-n-${gx}`} position={[gx, midY, -midZAbs]} rotation={[-pitchRad, 0, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.092, gableLen]} />
                </mesh>,
              ];
              return (
                <React.Fragment key={`gw-${gx}`}>
                  {gablePieces.map((piece, pi) => (
                    <BuildPieceSequence
                      key={`gw-${gx}-${pi}`}
                      start={0.92}
                      end={1.0}
                      index={pi}
                      total={gablePieces.length}
                      active={anim7}
                      dropY={0.08}
                    >
                      {piece}
                    </BuildPieceSequence>
                  ))}
                </React.Fragment>
              );
            })}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 8: 17 W-takstoler (m/spikerplater) -> Beslag -> Vindavstivn. */}
      {/* ================================================================= */}
      {step >= 8 && layers.framing && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-roof-trusses">
            {/* 8.1 Each W-truss lowers WITH its factory-pressed gusset nail plates attached!
                At tx = 1.2 (where Elementpipe rises at X=1.2, Z=-0.6), replace the colliding center truss with authentic
                Byggforsk 552.135 / TEK17 § 11-8 Chimney Roof-Truss Trimming (flanking trimmer box at X=0.86 & X=1.54 keeping >= 100 mm fire clearance)! */}
            {trussXs.map((tx, idx) => {
              const isChimneyTruss = Math.abs(tx - 1.2) < 0.05;
              return (
                <BuildPieceSequence
                  key={`truss-${tx}`}
                  start={0.0}
                  end={0.68}
                  index={idx}
                  total={trussXs.length}
                  active={anim8}
                  dropY={0.38}
                >
                  {isChimneyTruss ? (
                    <group position={[tx, 0, 0]}>
                      {/* South rafter runs uninterrupted (Z > 0 clear of chimney!) */}
                      <mesh
                        position={[0, rafterCenterY, rafterCenterZ]}
                        rotation={[pitchRad, 0, 0]}
                        geometry={SHARED_FASTENER_GEOMS.trussRafter}
                        material={mats.trussWood}
                        castShadow
                      />
                      {/* Trimmed North rafter stops cleanly 100 mm clear of chimney (Z < -0.96 -> outer eaves half!) */}
                      <mesh
                        position={[0, ridgeY - 2.72 * Math.tan(pitchRad) - 0.02, -2.72]}
                        rotation={[-pitchRad, 0, 0]}
                        material={mats.trussWood}
                        castShadow
                      >
                        <boxGeometry args={[0.048, 0.198, 4.15]} />
                      </mesh>
                      {/* Transverse chimney roof trimmer headers (utveksling i tak & hanebjelke) spanning cleanly between X=0.6 & X=1.8! */}
                      <mesh position={[0, 5.47, -0.96]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[1.18, 0.148, 0.096]} />
                      </mesh>
                      <mesh position={[0, 5.47, -0.24]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[1.18, 0.148, 0.096]} />
                      </mesh>
                      <mesh position={[0, ridgeY - 0.96 * Math.tan(pitchRad) - 0.02, -0.96]} rotation={[-pitchRad, 0, 0]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[1.18, 0.198, 0.096]} />
                      </mesh>
                      <mesh position={[0, ridgeY - 0.24 * Math.tan(pitchRad) - 0.02, -0.24]} rotation={[-pitchRad, 0, 0]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[1.18, 0.198, 0.096]} />
                      </mesh>
                      {/* Trimmed collar beam sections stopping cleanly at chimney trimmers */}
                      <mesh position={[0, 5.47, 0.9]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[0.048, 0.148, 2.28]} />
                      </mesh>
                      <mesh position={[0, 5.47, -1.52]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[0.048, 0.148, 1.06]} />
                      </mesh>
                    </group>
                  ) : (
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
                      {layers.fasteners && (
                        <>
                          <mesh position={[0, ridgeY - 0.16, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateRidge} material={mats.galvanizedSteel} />
                          <mesh position={[0, 5.47, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateCenter} material={mats.galvanizedSteel} />
                          <mesh position={[0, 5.47, 1.82]} rotation={[pitchRad * 0.45, 0, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateNode} material={mats.galvanizedSteel} />
                          <mesh position={[0, 5.47, -1.82]} rotation={[-pitchRad * 0.45, 0, 0]} geometry={SHARED_FASTENER_GEOMS.trussPlateNode} material={mats.galvanizedSteel} />
                        </>
                      )}
                    </group>
                  )}
                </BuildPieceSequence>
              );
            })}

            {/* 8.3 Structural Gable Overhang Ladder Outriggers (16× 48×148), 4 Fly-Rafters, 2 Longitudinal Bracing Boards & 4 Steel X-Straps — piece-by-piece (0.88..1.00, Byggforsk 525.106!) */}
            {(() => {
              const bracingPieces: React.ReactNode[] = [];
              // West & East Gable Overhang Ladder Outriggers (8 per gable) + 2 Fly-Rafters per gable
              ([
                { outX: -4.74, flyX: -5.26, tag: 'w' },
                { outX: 4.74, flyX: 5.26, tag: 'e' },
              ] as const).forEach(({ outX, flyX, tag }) => {
                ([1, -1] as const).forEach((side) => {
                  [0.8, 2.0, 3.2, 4.15].forEach((d, di) => {
                    const oz = side * d * Math.cos(pitchRad);
                    const oy = ridgeY - d * Math.sin(pitchRad) - 0.04;
                    bracingPieces.push(
                      <mesh
                        key={`o-${tag}-${side}-${di}`}
                        position={[outX, oy, oz]}
                        rotation={[side * pitchRad, 0, 0]}
                        material={mats.trussWood}
                        castShadow
                      >
                        <boxGeometry args={[1.08, 0.148, 0.048]} />
                      </mesh>
                    );
                  });
                  bracingPieces.push(
                    <mesh
                      key={`fly-${tag}-${side}`}
                      position={[flyX, rafterCenterY, side * rafterCenterZ]}
                      rotation={[side * pitchRad, 0, 0]}
                      geometry={SHARED_FASTENER_GEOMS.trussRafter}
                      material={mats.trussWood}
                      castShadow
                    />
                  );
                });
              });
              // 2 Longitudinal wind bracing boards
              bracingPieces.push(
                <mesh key="lbr-s" position={[0, 5.9, 1.2]} rotation={[pitchRad, 0, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[9.6, 0.025, 0.11]} />
                </mesh>,
                <mesh key="lbr-n" position={[0, 5.9, -1.2]} rotation={[-pitchRad, 0, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[9.6, 0.025, 0.11]} />
                </mesh>
              );
              // 4 Steel X-straps
              bracingPieces.push(
                <mesh key="xs-sw" position={[-2.4, 5.5, 1.8]} rotation={[pitchRad, 0.55, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[4.4, 0.006, 0.045]} />
                </mesh>,
                <mesh key="xs-se" position={[2.4, 5.5, 1.8]} rotation={[pitchRad, -0.55, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[4.4, 0.006, 0.045]} />
                </mesh>,
                <mesh key="xs-nw" position={[-2.4, 5.5, -1.8]} rotation={[-pitchRad, -0.55, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[4.4, 0.006, 0.045]} />
                </mesh>,
                <mesh key="xs-ne" position={[2.4, 5.5, -1.8]} rotation={[-pitchRad, 0.55, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[4.4, 0.006, 0.045]} />
                </mesh>,
                // Longitudinal 48×98 Collar-Beam Buckling Bracing Runner (Hanebjelkeavstivning over alle 17 W-takstoler, Byggforsk 525.106 / Eurokode 5!)
                <mesh key="cb-br-w" position={[-1.95, 5.565, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[5.7, 0.048, 0.098]} />
                </mesh>,
                <mesh key="cb-br-e" position={[3.2, 5.565, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[3.2, 0.048, 0.098]} />
                </mesh>
              );
              return bracingPieces.map((piece, bi) => (
                <BuildPieceSequence
                  key={`br8-${bi}`}
                  start={0.88}
                  end={1.0}
                  index={bi}
                  total={bracingPieces.length}
                  active={anim8}
                  dropY={0.08}
                >
                  {piece}
                </BuildPieceSequence>
              ));
            })()}
          </group>
        </StepGroup>
      )}

      {/* 8.2 Galvanized 90×90×65 Angle Brackets locked onto top plates AFTER trusses land (front & back staggered cleanly one-by-one)! */}
      {step >= 8 && layers.fasteners && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-truss-fasteners">
            {trussXs.map((tx, idx) => (
              <React.Fragment key={`tf-${tx}`}>
                <BuildPieceSequence
                  start={0.68}
                  end={0.86}
                  index={idx}
                  total={trussXs.length}
                  active={anim8}
                  dropY={0.1}
                >
                  <TrussAngleBracket position={[tx, 4.22, 3.8]} rotationY={0} mats={mats} />
                </BuildPieceSequence>
                <BuildPieceSequence
                  start={0.7}
                  end={0.88}
                  index={idx}
                  total={trussXs.length}
                  active={anim8}
                  dropY={0.1}
                >
                  <TrussAngleBracket position={[tx, 4.22, -3.8]} rotationY={Math.PI} mats={mats} />
                </BuildPieceSequence>
              </React.Fragment>
            ))}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
