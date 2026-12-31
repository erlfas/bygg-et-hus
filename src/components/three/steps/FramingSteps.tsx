import React, { useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';

// Shared module-level GPU BufferGeometries for repeated fasteners & structural timber (zero per-frame allocations!)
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
  cornerPropX1: new THREE.BoxGeometry(0.036, 2.2, 0.072),
  cornerPropZ1: new THREE.BoxGeometry(0.072, 2.2, 0.036),
  crippleTopX: new THREE.BoxGeometry(0.048, 0.22, 0.198),
  crippleTopZ: new THREE.BoxGeometry(0.198, 0.22, 0.048),
  crippleBotWinFront: new THREE.BoxGeometry(0.048, 0.78, 0.198),
  crippleBotWinEast: new THREE.BoxGeometry(0.198, 0.78, 0.048),
  crippleBotWinKitchen: new THREE.BoxGeometry(0.048, 0.92, 0.198),
  kneeStud: new THREE.BoxGeometry(0.048, 1.32, 0.198),
  kneeCornerInner: new THREE.BoxGeometry(0.048, 1.32, 0.098),
  kneePropX: new THREE.BoxGeometry(0.036, 1.35, 0.072),
  kneePropZ: new THREE.BoxGeometry(0.072, 1.35, 0.036),
  gableJackStud: new THREE.BoxGeometry(0.198, 1.81, 0.048),
  joistHalf: new THREE.BoxGeometry(0.048, 0.223, 3.746),
  hebWebLedgerHalf: new THREE.BoxGeometry(4.68, 0.168, 0.088),
  stairHeaderPlank: new THREE.BoxGeometry(2.31, 0.223, 0.048),
  chimneyHeaderPlank: new THREE.BoxGeometry(1.15, 0.223, 0.048),
  stairTailShort: new THREE.BoxGeometry(0.048, 0.223, 0.25),
  stairTailSouth: new THREE.BoxGeometry(0.048, 0.223, 1.396),
  blockingStd: new THREE.BoxGeometry(0.552, 0.19, 0.045),
  blockingEnd: new THREE.BoxGeometry(0.352, 0.19, 0.045),
  hmsPost: new THREE.BoxGeometry(0.065, 1.04, 0.065),
  hmsRailEW: new THREE.BoxGeometry(2.46, 0.08, 0.03),
  hmsRailNS: new THREE.BoxGeometry(0.03, 0.08, 2.04),
  hmsToeEW: new THREE.BoxGeometry(2.44, 0.14, 0.028),
  hmsToeNS: new THREE.BoxGeometry(0.028, 0.14, 2.02),
  hebTieStrap: new THREE.BoxGeometry(0.04, 0.006, 0.52),
  hebInfillBolt: new THREE.CylinderGeometry(0.008, 0.008, 0.17, 8),
  trussRafter: new THREE.BoxGeometry(0.048, 0.198, (3.9 + 0.55) / Math.cos((34 * Math.PI) / 180) - 0.34),
  outriggerPlank: new THREE.BoxGeometry(1.08, 0.148, 0.048),
  windBracePlank: new THREE.BoxGeometry(5.1, 0.025, 0.11),
  windStrapX: new THREE.BoxGeometry(4.4, 0.006, 0.045),
  colPlate: new THREE.BoxGeometry(0.22, 0.024, 0.22),
  colBoltM16: new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6),
  nailHead: new THREE.CylinderGeometry(0.008, 0.008, 0.004, 8),
  toeNailShaft: new THREE.CylinderGeometry(0.0032, 0.0032, 0.042, 6),
  screwHead: new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 6),
  cornerTiePlate: new THREE.BoxGeometry(0.22, 0.008, 0.22),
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

/**
 * Visible Byggforsk 523.251 stud-to-plate fasteners:
 * - Bottom: 3× 3,1×90 mm kamspiker toe-nailed (45°) into bunnsvill (2 on one side, 1 on opposite)
 * - Top: 2× 3,1×90 mm end-nails driven down through 1st top plate into stud end
 */
const StudFastenersX: React.FC<{
  x: number;
  z: number;
  mats: HouseMaterialBank;
  showTop?: boolean;
}> = ({ x, z, mats, showTop = true }) => (
  <group>
    {[-0.048, 0.048].map((dz, i) => (
      <group key={`tn-l-${i}`} position={[x - 0.032, 0.068, z + dz]} rotation={[0, 0, -0.78]}>
        <mesh geometry={SHARED_FASTENER_GEOMS.toeNailShaft} material={mats.boltSteel} />
        <mesh position={[0, 0.021, 0]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
      </group>
    ))}
    <group position={[x + 0.032, 0.068, z]} rotation={[0, 0, 0.78]}>
      <mesh geometry={SHARED_FASTENER_GEOMS.toeNailShaft} material={mats.boltSteel} />
      <mesh position={[0, 0.021, 0]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
    </group>
    {showTop &&
      [-0.048, 0.048].map((dz, i) => (
        <mesh key={`tn-t-${i}`} position={[x, 2.502, z + dz]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
      ))}
  </group>
);

const StudFastenersZ: React.FC<{
  x: number;
  z: number;
  mats: HouseMaterialBank;
  showTop?: boolean;
}> = ({ x, z, mats, showTop = true }) => (
  <group>
    {[-0.048, 0.048].map((dx, i) => (
      <group key={`tnz-l-${i}`} position={[x + dx, 0.068, z - 0.032]} rotation={[0.78, 0, 0]}>
        <mesh geometry={SHARED_FASTENER_GEOMS.toeNailShaft} material={mats.boltSteel} />
        <mesh position={[0, 0.021, 0]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
      </group>
    ))}
    <group position={[x, 0.068, z + 0.032]} rotation={[-0.78, 0, 0]}>
      <mesh geometry={SHARED_FASTENER_GEOMS.toeNailShaft} material={mats.boltSteel} />
      <mesh position={[0, 0.021, 0]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
    </group>
    {showTop &&
      [-0.048, 0.048].map((dx, i) => (
        <mesh key={`tnz-t-${i}`} position={[x + dx, 2.502, z]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
      ))}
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
    const frontXs = [4.55, 3.95, 3.05, 2.15, 1.25, 0.35, -0.55, -1.85, -2.8, -3.7, -4.55];
    frontXs.forEach((x) => pts.push([x, 0, 3.8]));
    const sideZs = [3.65, 2.65, 1.75, 0.85, 0.15, -0.15, -0.95, -1.85, -2.75, -3.65];
    sideZs.forEach((z) => pts.push([4.7, 0, z]));
    const backXs = [4.55, 3.55, 2.65, 1.75, 0.85, 0.15, -0.15, -0.95, -1.85, -2.75, -3.65, -4.55];
    backXs.forEach((x) => pts.push([x, 0, -3.8]));
    sideZs.slice().reverse().forEach((z) => pts.push([-4.7, 0, z]));
    return pts;
  }, []);

  const studXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.7; x <= 4.71; x += 0.6) arr.push(Number(x.toFixed(2)));
    if (arr[arr.length - 1] < 4.69) arr.push(4.7);
    return arr;
  }, []);

  const studZs = useMemo(() => {
    const arr: number[] = [];
    for (let z = -3.6; z <= 3.61; z += 0.6) arr.push(Number(z.toFixed(2)));
    return arr;
  }, []);

  // Pre-filtered Step 5 full-height exterior stud arrays (1:1 synced with framingWoodTracks.ts!)
  const frontFullStuds = useMemo(
    () =>
      studXs.filter(
        (x) =>
          Math.abs(x) < 4.65 &&
          !(x > -1.68 && x < -0.72) &&
          !(x > 0.92 && x < 2.28) &&
          !(x > 2.72 && x < 4.08)
      ),
    [studXs]
  );
  const eastFullStuds = useMemo(
    () => studZs.filter((z) => !(z > -0.78 && z < 0.78)),
    [studZs]
  );
  const backFullStuds = useMemo(
    () =>
      studXs.filter(
        (x) =>
          Math.abs(x) < 4.65 &&
          !(x > 1.22 && x < 2.78) &&
          !(x > -3.48 && x < -2.72)
      ),
    [studXs]
  );
  const westFullStuds = useMemo(() => studZs.slice(), [studZs]);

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
      {/* STEG 4: Svillmembran -> 9 Bunnsvill-planker (≤4,80 m) -> 43 Bolter */}
      {/* ================================================================= */}
      {step >= 4 && layers.membranes && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-svillmembran">
            {/* 4.1 EPDM Sill Membranes + Twin Compressible PE Foam Air-Seal Strips (Byggforsk 523.251 / TEK17 § 14-3!) */}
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
            {/* 4.2 Impregnated 48×198 Sill Plates split into 9 realistic planks ≤ 4.80 m (front-east split at X = 1.70 into 2.40 m + 3.10 m) */}
            {(
              [
                { pos: [-3.25, 0.028, 3.8] as [number, number, number], size: [3.1, 0.048, 0.198] as [number, number, number] },
                { pos: [0.5, 0.028, 3.8] as [number, number, number], size: [2.4, 0.048, 0.198] as [number, number, number] },
                { pos: [3.25, 0.028, 3.8] as [number, number, number], size: [3.1, 0.048, 0.198] as [number, number, number] },
                { pos: [4.7, 0.028, 1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number] },
                { pos: [4.7, 0.028, -1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number] },
              ]
            ).map((sec, idx) => (
              <BuildPieceSequence
                key={`sill-lars-${idx}`}
                start={0.24}
                end={0.48}
                index={idx}
                total={5}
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

      {step >= 4 && layers.fasteners && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-anchor-bolts">
            {anchorBolts.slice(0, 21).map((pos, i) => (
              <BuildPieceSequence
                key={`fb-${i}`}
                start={0.48}
                end={1.0}
                index={i}
                total={21}
                active={anim4}
                dropY={0.1}
                spinY
                pivot={pos}
              >
                <AnchorBoltM12 position={pos} mats={mats} />
              </BuildPieceSequence>
            ))}
            {anchorBolts.slice(21).map((pos, i) => (
              <BuildPieceSequence
                key={`bb-${i}`}
                start={0.48}
                end={1.0}
                index={i}
                total={anchorBolts.length - 21}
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
      {/* STEG 5: 100% Håndlagt Bindingsverk 1. Etasje (Byggforsk 523.251): */}
      {/*   0.00..0.14: 16 L-hjørne & skråstøtte-deler                      */}
      {/*   0.14..0.22: 8 skjøtte 1. toppsvill-planker (≤5,30 m)            */}
      {/*   0.22..0.52: 44 fullhøyde yttervegg-stendere cc 600              */}
      {/*   0.52..0.74: 6 dør/vindusåpninger (70 enkeltdeler inkl. 23 stmp) */}
      {/*   0.74..0.82: 8 forskutte 2. toppsvill-planker (≥1,20 m omlegg)   */}
      {/*   0.82..1.00: Innervegger, skråband & 3 stk 36×148 spikerslag     */}
      {/* ================================================================= */}
      {step >= 5 && layers.framing && (
        <StepGroup stepId={5} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-5-first-floor-framing">
            {/* 5.1 0.00..0.14: 4 Thermal-Bridge-Free L-Corners + 8 Temporary Plumb Props = 16 individual pieces across 4 carpenters!
                Order: Lars (SW), Eirik (SE), Henrik (NE), Oskar (NW) */}
            {(
              [
                { tag: 'sw', cx: -4.7, cz: 3.8, ix: -4.576, iz: 3.65, sx: 1, sz: -1 },
                { tag: 'se', cx: 4.7, cz: 3.8, ix: 4.576, iz: 3.65, sx: -1, sz: -1 },
                { tag: 'ne', cx: 4.7, cz: -3.8, ix: 4.576, iz: -3.65, sx: -1, sz: 1 },
                { tag: 'nw', cx: -4.7, cz: -3.8, ix: -4.576, iz: -3.65, sx: 1, sz: 1 },
              ] as const
            ).map((c) => (
              <React.Fragment key={`lc-${c.tag}`}>
                {/* Piece 0: Outer 48×198 corner stud */}
                <BuildPieceSequence start={0.0} end={0.14} index={0} total={4} active={anim5} dropY={0.1}>
                  <mesh position={[c.cx, 1.25, c.cz]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                  {layers.fasteners && <StudFastenersX x={c.cx} z={c.cz} mats={mats} showTop={false} />}
                </BuildPieceSequence>
                {/* Piece 1: Inner 48×98 L-corner nailer stud */}
                <BuildPieceSequence start={0.0} end={0.14} index={1} total={4} active={anim5} dropY={0.1}>
                  <mesh position={[c.ix, 1.25, c.iz]} geometry={SHARED_FASTENER_GEOMS.cornerStudInner} material={mats.spruceWood} castShadow />
                  {layers.fasteners &&
                    [0.3, 0.78, 1.25, 1.72, 2.2].map((sy, si) => (
                      <mesh
                        key={`lc-sc-${si}`}
                        position={[c.ix + c.sx * 0.026, sy, c.iz]}
                        rotation={[0, 0, Math.PI / 2]}
                        geometry={SHARED_FASTENER_GEOMS.screwHead}
                        material={mats.boltSteel}
                      />
                    ))}
                </BuildPieceSequence>
                {/* Piece 2: Temporary diagonal X-axis plumb prop (removed at Step 10) */}
                {step < 10 && (
                  <BuildPieceSequence start={0.0} end={0.14} index={2} total={4} active={anim5} dropY={0.1}>
                    <mesh
                      position={[c.cx + c.sx * 0.72, 0.92, c.cz + c.sz * 0.14]}
                      rotation={[0, 0, c.sx * 0.62]}
                      geometry={SHARED_FASTENER_GEOMS.cornerPropX1}
                      material={mats.spruceWood}
                    />
                  </BuildPieceSequence>
                )}
                {/* Piece 3: Temporary diagonal Z-axis plumb prop (removed at Step 10) */}
                {step < 10 && (
                  <BuildPieceSequence start={0.0} end={0.14} index={3} total={4} active={anim5} dropY={0.1}>
                    <mesh
                      position={[c.cx + c.sx * 0.14, 0.92, c.cz + c.sz * 0.72]}
                      rotation={[-c.sz * 0.62, 0, 0]}
                      geometry={SHARED_FASTENER_GEOMS.cornerPropZ1}
                      material={mats.spruceWood}
                    />
                  </BuildPieceSequence>
                )}
              </React.Fragment>
            ))}

            {/* 5.2A 0.14..0.22: 1st Top Plate split into 8 planks ≤ 5.30 m spliced directly over stud centers */}
            {/* Front (Lars): spliced at X = -0.5 -> 4.30 m + 5.30 m */}
            {(
              [
                { pos: [-2.65, 2.476, 3.8] as [number, number, number], size: [4.3, 0.048, 0.198] as [number, number, number] },
                { pos: [2.15, 2.476, 3.8] as [number, number, number], size: [5.3, 0.048, 0.198] as [number, number, number] },
              ]
            ).map((p, i) => (
              <BuildPieceSequence key={`tp1-f-${i}`} start={0.14} end={0.22} index={i} total={2} active={anim5} dropY={0.1}>
                <mesh position={p.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={p.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* East (Eirik): spliced at Z = -1.2 -> 2.50 m + 4.90 m */}
            {(
              [
                { pos: [4.7, 2.476, -2.45] as [number, number, number], size: [0.198, 0.048, 2.5] as [number, number, number] },
                { pos: [4.7, 2.476, 1.25] as [number, number, number], size: [0.198, 0.048, 4.9] as [number, number, number] },
              ]
            ).map((p, i) => (
              <BuildPieceSequence key={`tp1-e-${i}`} start={0.14} end={0.22} index={i} total={2} active={anim5} dropY={0.1}>
                <mesh position={p.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={p.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* Back (Henrik): spliced at X = -0.5 -> 5.30 m (East) + 4.30 m (West) */}
            {(
              [
                { pos: [2.15, 2.476, -3.8] as [number, number, number], size: [5.3, 0.048, 0.198] as [number, number, number] },
                { pos: [-2.65, 2.476, -3.8] as [number, number, number], size: [4.3, 0.048, 0.198] as [number, number, number] },
              ]
            ).map((p, i) => (
              <BuildPieceSequence key={`tp1-b-${i}`} start={0.14} end={0.22} index={i} total={2} active={anim5} dropY={0.1}>
                <mesh position={p.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={p.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* West (Oskar): spliced at Z = -0.6 -> 3.10 m + 4.30 m */}
            {(
              [
                { pos: [-4.7, 2.476, -2.15] as [number, number, number], size: [0.198, 0.048, 3.1] as [number, number, number] },
                { pos: [-4.7, 2.476, 1.55] as [number, number, number], size: [0.198, 0.048, 4.3] as [number, number, number] },
              ]
            ).map((p, i) => (
              <BuildPieceSequence key={`tp1-w-${i}`} start={0.14} end={0.22} index={i} total={2} active={anim5} dropY={0.1}>
                <mesh position={p.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={p.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 5.2B 0.22..0.52: Pre-Filtered Full-Height Exterior Studs (exact 1:1 index & total match with 4 carpenters!) */}
            {frontFullStuds.map((x, idx) => (
              <BuildPieceSequence key={`fs-f-${x}`} start={0.22} end={0.52} index={idx} total={frontFullStuds.length} active={anim5} dropY={0.1}>
                <mesh position={[x, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                {layers.fasteners && <StudFastenersX x={x} z={3.8} mats={mats} />}
              </BuildPieceSequence>
            ))}
            {eastFullStuds.map((z, idx) => (
              <BuildPieceSequence key={`fs-e-${z}`} start={0.22} end={0.52} index={idx} total={eastFullStuds.length} active={anim5} dropY={0.1}>
                <mesh position={[4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                {layers.fasteners && <StudFastenersZ x={4.7} z={z} mats={mats} />}
              </BuildPieceSequence>
            ))}
            {backFullStuds.map((x, idx) => (
              <BuildPieceSequence key={`fs-b-${x}`} start={0.22} end={0.52} index={idx} total={backFullStuds.length} active={anim5} dropY={0.1}>
                <mesh position={[x, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                {layers.fasteners && <StudFastenersX x={x} z={-3.8} mats={mats} />}
              </BuildPieceSequence>
            ))}
            {westFullStuds.map((z, idx) => (
              <BuildPieceSequence key={`fs-w-${z}`} start={0.22} end={0.52} index={idx} total={westFullStuds.length} active={anim5} dropY={0.1}>
                <mesh position={[-4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                {layers.fasteners && <StudFastenersZ x={-4.7} z={z} mats={mats} />}
              </BuildPieceSequence>
            ))}

            {/* 5.3A 0.52..0.74: All 6 Window/Door Openings Unbundled 100% Piece-by-Piece + All 23 Individual Cripple Studs! */}
            {/* STREAM 0 (Lars — 24 pieces): Front Living Window #1 (X=1.6, 12 pieces) + Front Living Window #2 (X=3.4, 12 pieces) */}
            {(() => {
              const larsPieces: React.ReactNode[] = [];
              [
                { cx: 1.6, cripXs: [1.3, 1.9] },
                { cx: 3.4, cripXs: [3.1, 3.7] },
              ].forEach(({ cx, cripXs }) => {
                larsPieces.push(
                  // 0: King Stud W
                  <mesh key={`kw-${cx}`} position={[cx - 0.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                  // 1: King Stud E
                  <mesh key={`ke-${cx}`} position={[cx + 0.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                  // 2: Jack Stud W + 5×90 screws
                  <group key={`jw-${cx}`}>
                    <mesh position={[cx - 0.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                    {layers.fasteners &&
                      [0.4, 0.9, 1.4, 1.9].map((sy, si) => (
                        <mesh key={si} position={[cx - 0.65, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      ))}
                  </group>,
                  // 3: Jack Stud E + 5×90 screws
                  <group key={`je-${cx}`}>
                    <mesh position={[cx + 0.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                    {layers.fasteners &&
                      [0.4, 0.9, 1.4, 1.9].map((sy, si) => (
                        <mesh key={si} position={[cx + 0.65, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      ))}
                  </group>,
                  // 4: Outer 48×198 Header Plank + lamination screws
                  <group key={`ho-${cx}`}>
                    <mesh position={[cx, 2.18, 3.875]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[1.4, 0.198, 0.048]} />
                    </mesh>
                    {layers.fasteners &&
                      [-0.45, 0, 0.45].map((dx, hi) => (
                        <React.Fragment key={hi}>
                          <mesh position={[cx + dx, 2.22, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                          <mesh position={[cx + dx, 2.13, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                        </React.Fragment>
                      ))}
                  </group>,
                  // 5: Header 102 mm Mineral Wool Core
                  <mesh key={`hw-${cx}`} position={[cx, 2.18, 3.8]} material={mats.insulation}>
                    <boxGeometry args={[1.4, 0.198, 0.102]} />
                  </mesh>,
                  // 6: Inner 48×198 Header Plank
                  <mesh key={`hi-${cx}`} position={[cx, 2.18, 3.725]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.4, 0.198, 0.048]} />
                  </mesh>,
                  // 7: Window Sill (Losholt)
                  <mesh key={`sl-${cx}`} position={[cx, 0.83, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.31, 0.048, 0.198]} />
                  </mesh>,
                  // 8..9: Individual Bottom Cripples (brystningsstendere)
                  ...cripXs.map((x) => (
                    <mesh key={`cb-${cx}-${x}`} position={[x, 0.44, 3.8]} geometry={SHARED_FASTENER_GEOMS.crippleBotWinFront} material={mats.spruceWood} castShadow />
                  )),
                  // 10..11: Individual Top Cripples (overstumper)
                  ...cripXs.map((x) => (
                    <mesh key={`ct-${cx}-${x}`} position={[x, 2.34, 3.8]} geometry={SHARED_FASTENER_GEOMS.crippleTopX} material={mats.spruceWood} castShadow />
                  ))
                );
              });
              return larsPieces.map((el, i) => (
                <BuildPieceSequence key={`op-lars-${i}`} start={0.52} end={0.74} index={i} total={larsPieces.length} active={anim5} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 1 (Eirik — 14 pieces): East Window (Z=0, 8 frame pieces + 3 bottom cripples + 3 top cripples) */}
            {(() => {
              const eastCripZs = [-0.6, 0.0, 0.6];
              const eirikPieces: React.ReactNode[] = [
                <mesh key="ew-kn" position={[4.7, 1.25, -0.824]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />,
                <mesh key="ew-ks" position={[4.7, 1.25, 0.824]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />,
                <mesh key="ew-jn" position={[4.7, 1.065, -0.776]} geometry={SHARED_FASTENER_GEOMS.jackStudZ} material={mats.spruceWood} castShadow />,
                <mesh key="ew-js" position={[4.7, 1.065, 0.776]} geometry={SHARED_FASTENER_GEOMS.jackStudZ} material={mats.spruceWood} castShadow />,
                <mesh key="ew-ho" position={[4.775, 2.18, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 0.198, 1.6]} />
                </mesh>,
                <mesh key="ew-hw" position={[4.7, 2.18, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.102, 0.198, 1.6]} />
                </mesh>,
                <mesh key="ew-hi" position={[4.625, 2.18, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 0.198, 1.6]} />
                </mesh>,
                <mesh key="ew-sl" position={[4.7, 0.83, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.048, 1.51]} />
                </mesh>,
                ...eastCripZs.map((z) => (
                  <mesh key={`ew-cb-${z}`} position={[4.7, 0.44, z]} geometry={SHARED_FASTENER_GEOMS.crippleBotWinEast} material={mats.spruceWood} castShadow />
                )),
                ...eastCripZs.map((z) => (
                  <mesh key={`ew-ct-${z}`} position={[4.7, 2.34, z]} geometry={SHARED_FASTENER_GEOMS.crippleTopZ} material={mats.spruceWood} castShadow />
                )),
              ];
              return eirikPieces.map((el, i) => (
                <BuildPieceSequence key={`op-eirik-${i}`} start={0.52} end={0.74} index={i} total={eirikPieces.length} active={anim5} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 2 (Henrik — 14 pieces): Back Kitchen Window (X=2.0, 8 frame pieces + 3 bottom cripples + 3 top cripples) */}
            {(() => {
              const kCripXs = [1.3, 1.9, 2.5];
              const henrikPieces: React.ReactNode[] = [
                <mesh key="kw-kw" position={[1.176, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                <mesh key="kw-ke" position={[2.824, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                <mesh key="kw-jw" position={[1.224, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />,
                <mesh key="kw-je" position={[2.776, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />,
                <mesh key="kw-ho" position={[2.0, 2.18, -3.875]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.6, 0.198, 0.048]} />
                </mesh>,
                <mesh key="kw-hw" position={[2.0, 2.18, -3.8]} material={mats.insulation}>
                  <boxGeometry args={[1.6, 0.198, 0.102]} />
                </mesh>,
                <mesh key="kw-hi" position={[2.0, 2.18, -3.725]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.6, 0.198, 0.048]} />
                </mesh>,
                <mesh key="kw-sl" position={[2.0, 0.98, -3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.51, 0.048, 0.198]} />
                </mesh>,
                ...kCripXs.map((x) => (
                  <mesh key={`kw-cb-${x}`} position={[x, 0.51, -3.8]} geometry={SHARED_FASTENER_GEOMS.crippleBotWinKitchen} material={mats.spruceWood} castShadow />
                )),
                ...kCripXs.map((x) => (
                  <mesh key={`kw-ct-${x}`} position={[x, 2.34, -3.8]} geometry={SHARED_FASTENER_GEOMS.crippleTopX} material={mats.spruceWood} castShadow />
                )),
              ];
              return henrikPieces.map((el, i) => (
                <BuildPieceSequence key={`op-henrik-${i}`} start={0.52} end={0.74} index={i} total={henrikPieces.length} active={anim5} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 3 (Oskar — 18 pieces): Front Entrance Door (X=-1.2, 8 pieces incl. top cripple X=-1.1) + Back Bathroom Window (X=-3.1, 10 pieces incl. 2 cripples X=-2.9) */}
            {(() => {
              const oskarPieces: React.ReactNode[] = [
                // Front Entrance Door (0..7)
                <mesh key="dr-kw" position={[-1.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                <mesh key="dr-ke" position={[-0.676, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                <group key="dr-jw">
                  <mesh position={[-1.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                  {layers.fasteners &&
                    [0.4, 0.9, 1.4, 1.9].map((sy, si) => (
                      <mesh key={si} position={[-1.65, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                    ))}
                </group>,
                <group key="dr-je">
                  <mesh position={[-0.724, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                  {layers.fasteners &&
                    [0.4, 0.9, 1.4, 1.9].map((sy, si) => (
                      <mesh key={si} position={[-0.75, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                    ))}
                </group>,
                <group key="dr-ho">
                  <mesh position={[-1.2, 2.18, 3.875]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.0, 0.198, 0.048]} />
                  </mesh>
                  {layers.fasteners &&
                    [-1.5, -1.2, -0.9].map((hx, hi) => (
                      <React.Fragment key={hi}>
                        <mesh position={[hx, 2.22, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                        <mesh position={[hx, 2.13, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      </React.Fragment>
                    ))}
                </group>,
                <mesh key="dr-hw" position={[-1.2, 2.18, 3.8]} material={mats.insulation}>
                  <boxGeometry args={[1.0, 0.198, 0.102]} />
                </mesh>,
                <mesh key="dr-hi" position={[-1.2, 2.18, 3.725]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.0, 0.198, 0.048]} />
                </mesh>,
                <mesh key="dr-ct" position={[-1.1, 2.34, 3.8]} geometry={SHARED_FASTENER_GEOMS.crippleTopX} material={mats.spruceWood} castShadow />,
                // Back Bathroom Window (8..17)
                <mesh key="bw-kw" position={[-3.524, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                <mesh key="bw-ke" position={[-2.676, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />,
                <mesh key="bw-jw" position={[-3.476, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />,
                <mesh key="bw-je" position={[-2.724, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />,
                <mesh key="bw-ho" position={[-3.1, 2.18, -3.875]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.8, 0.198, 0.048]} />
                </mesh>,
                <mesh key="bw-hw" position={[-3.1, 2.18, -3.8]} material={mats.insulation}>
                  <boxGeometry args={[0.8, 0.198, 0.102]} />
                </mesh>,
                <mesh key="bw-hi" position={[-3.1, 2.18, -3.725]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.8, 0.198, 0.048]} />
                </mesh>,
                <mesh key="bw-sl" position={[-3.1, 1.28, -3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.71, 0.048, 0.198]} />
                </mesh>,
                <mesh key="bw-cb" position={[-2.9, 0.66, -3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 1.22, 0.198]} />
                </mesh>,
                <mesh key="bw-ct" position={[-2.9, 2.34, -3.8]} geometry={SHARED_FASTENER_GEOMS.crippleTopX} material={mats.spruceWood} castShadow />,
              ];
              return oskarPieces.map((el, i) => (
                <BuildPieceSequence key={`op-oskar-${i}`} start={0.52} end={0.74} index={i} total={oskarPieces.length} active={anim5} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* 5.3B 0.74..0.82: 2nd Top Plate split into 8 staggered planks ≤ 5.30 m (≥ 1.20 m stagger from 1st top plate!) */}
            {/* Front (Lars): spliced at X = +0.7 -> 5.30 m + 3.90 m */}
            <BuildPieceSequence start={0.74} end={0.82} index={0} total={2} active={anim5} dropY={0.1}>
              <mesh position={[-1.95, 2.524, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[5.3, 0.048, 0.198]} />
              </mesh>
              <mesh position={[-4.7, 2.552, 3.8]} geometry={SHARED_FASTENER_GEOMS.cornerTiePlate} material={mats.galvanizedSteel} />
              {layers.fasteners &&
                [-4.2, -3.6, -3.0, -2.4, -1.8, -1.2, -0.6, 0.0, 0.5].map((nx, ni) => (
                  <React.Fragment key={`tp2-fl-${ni}`}>
                    <mesh position={[nx, 2.55, 3.75]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                    <mesh position={[nx, 2.55, 3.85]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                  </React.Fragment>
                ))}
            </BuildPieceSequence>
            <BuildPieceSequence start={0.74} end={0.82} index={1} total={2} active={anim5} dropY={0.1}>
              <mesh position={[2.65, 2.524, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[3.9, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.552, 3.8]} geometry={SHARED_FASTENER_GEOMS.cornerTiePlate} material={mats.galvanizedSteel} />
              {layers.fasteners &&
                [0.9, 1.8, 2.4, 3.0, 3.6, 4.2].map((nx, ni) => (
                  <React.Fragment key={`tp2-fr-${ni}`}>
                    <mesh position={[nx, 2.55, 3.75]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                    <mesh position={[nx, 2.55, 3.85]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                  </React.Fragment>
                ))}
            </BuildPieceSequence>
            {/* East (Eirik): spliced at Z = +1.2 -> 5.10 m + 2.70 m */}
            <BuildPieceSequence start={0.74} end={0.82} index={0} total={2} active={anim5} dropY={0.1}>
              <mesh position={[4.7, 2.524, -1.35]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 5.1]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.74} end={0.82} index={1} total={2} active={anim5} dropY={0.1}>
              <mesh position={[4.7, 2.524, 2.55]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 2.7]} />
              </mesh>
            </BuildPieceSequence>
            {/* Back (Henrik): spliced at X = +0.7 -> 3.90 m (East) + 5.30 m (West) */}
            <BuildPieceSequence start={0.74} end={0.82} index={0} total={2} active={anim5} dropY={0.1}>
              <mesh position={[2.65, 2.524, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[3.9, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.552, -3.8]} geometry={SHARED_FASTENER_GEOMS.cornerTiePlate} material={mats.galvanizedSteel} />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.74} end={0.82} index={1} total={2} active={anim5} dropY={0.1}>
              <mesh position={[-1.95, 2.524, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[5.3, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            {/* West (Oskar): spliced at Z = +0.6 -> 4.50 m + 3.30 m */}
            <BuildPieceSequence start={0.74} end={0.82} index={0} total={2} active={anim5} dropY={0.1}>
              <mesh position={[-4.7, 2.524, -1.65]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 4.5]} />
              </mesh>
              <mesh position={[-4.7, 2.552, -3.8]} geometry={SHARED_FASTENER_GEOMS.cornerTiePlate} material={mats.galvanizedSteel} />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.74} end={0.82} index={1} total={2} active={anim5} dropY={0.1}>
              <mesh position={[-4.7, 2.524, 2.25]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 3.3]} />
              </mesh>
            </BuildPieceSequence>

            {/* 5.4 0.82..1.00: Partition Walls (gaskets unbundled from plates!), 3 Diagonal Wind Braces & 3 Bathroom 36×148 Spikerslag across 4 streams */}
            {/* STREAM 0 (Lars — 9 pieces): East partition gasket, bottom plate, Back T-spikerslag, East top plate, 4 East studs, corner stud */}
            {(() => {
              const larsInner: React.ReactNode[] = [
                <mesh key="ep-g" position={[-2.0, 0.0025, -2.45]} material={mats.svillMembran}>
                  <boxGeometry args={[0.106, 0.005, 2.5]} />
                </mesh>,
                <mesh key="ep-bp" position={[-2.0, 0.029, -2.45]} material={mats.spruceWood}>
                  <boxGeometry args={[0.098, 0.048, 2.5]} />
                </mesh>,
                <mesh key="ep-tsp" position={[-2.0, 1.25, -3.7]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 2.4, 0.048]} />
                </mesh>,
                <mesh key="ep-tp" position={[-2.0, 2.47, -2.45]} material={mats.spruceWood}>
                  <boxGeometry args={[0.098, 0.048, 2.5]} />
                </mesh>,
                ...[-3.4, -2.8, -2.2, -1.6].map((z) => (
                  <mesh key={`ep-st-${z}`} position={[-2.0, 1.25, z]} material={mats.spruceWood}>
                    <boxGeometry args={[0.098, 2.4, 0.048]} />
                  </mesh>
                )),
                <mesh key="ep-crn" position={[-2.0, 1.25, -1.2]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.098, 2.4, 0.098]} />
                </mesh>,
              ];
              return larsInner.map((el, i) => (
                <BuildPieceSequence key={`iw-lars-${i}`} start={0.82} end={1.0} index={i} total={larsInner.length} active={anim5} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 1 (Eirik — 2 pieces): Front diagonal wind brace + East wall temporary diagonal wind brace */}
            {step < 10 && (
              <>
                <BuildPieceSequence start={0.82} end={1.0} index={0} total={2} active={anim5} dropY={0.08}>
                  <mesh position={[-3.2, 1.25, 3.68]} rotation={[0, 0, 0.72]} material={mats.spruceWood}>
                    <boxGeometry args={[2.85, 0.098, 0.023]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.82} end={1.0} index={1} total={2} active={anim5} dropY={0.08}>
                  <mesh position={[4.58, 1.25, 2.1]} rotation={[-0.72, 0, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.023, 0.098, 2.85]} />
                  </mesh>
                </BuildPieceSequence>
              </>
            )}

            {/* STREAM 2 (Henrik — 12 pieces): South W & E gaskets + bottom plates, West T-spikerslag, South top plate, 4 South studs, door header, door cripple (aligned 1:1 with M9 doorway X ∈ [-3.05..-2.15]!) */}
            {(() => {
              const henrikInner: React.ReactNode[] = [
                <mesh key="sp-gw" position={[-3.825, 0.0025, -1.2]} material={mats.svillMembran}>
                  <boxGeometry args={[1.55, 0.005, 0.106]} />
                </mesh>,
                <mesh key="sp-bpw" position={[-3.825, 0.029, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[1.55, 0.048, 0.098]} />
                </mesh>,
                <mesh key="sp-ge" position={[-2.075, 0.0025, -1.2]} material={mats.svillMembran}>
                  <boxGeometry args={[0.15, 0.005, 0.106]} />
                </mesh>,
                <mesh key="sp-bpe" position={[-2.075, 0.029, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.15, 0.048, 0.098]} />
                </mesh>,
                <mesh key="sp-tsp" position={[-4.6, 1.25, -1.2]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 2.4, 0.198]} />
                </mesh>,
                <mesh key="sp-tp" position={[-3.3, 2.47, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[2.6, 0.048, 0.098]} />
                </mesh>,
                ...[-4.2, -3.6, -3.05, -2.15].map((x) => (
                  <mesh key={`sp-st-${x}`} position={[x, 1.25, -1.2]} material={mats.spruceWood}>
                    <boxGeometry args={[0.048, 2.4, 0.098]} />
                  </mesh>
                )),
                <mesh key="sp-hdr" position={[-2.6, 2.13, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.92, 0.098, 0.098]} />
                </mesh>,
                <mesh key="sp-crp" position={[-2.6, 2.31, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 0.27, 0.098]} />
                </mesh>,
              ];
              return henrikInner.map((el, i) => (
                <BuildPieceSequence key={`iw-henrik-${i}`} start={0.82} end={1.0} index={i} total={henrikInner.length} active={anim5} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 3 (Oskar — 4 pieces): West diagonal wind brace + all 3 bathroom 36×148 horizontal spikerslag */}
            {step < 10 && (
              <BuildPieceSequence start={0.82} end={1.0} index={0} total={4} active={anim5} dropY={0.08}>
                <mesh position={[-4.58, 1.25, 1.6]} rotation={[0.72, 0, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[0.023, 0.098, 2.85]} />
                </mesh>
              </BuildPieceSequence>
            )}
            {(
              [
                { pos: [-4.63, 1.38, -2.18] as [number, number, number], size: [0.036, 0.148, 0.85] as [number, number, number] },
                { pos: [-3.75, 1.12, -3.73] as [number, number, number], size: [0.65, 0.148, 0.036] as [number, number, number] },
                { pos: [-2.5, 0.86, -3.73] as [number, number, number], size: [1.15, 0.148, 0.036] as [number, number, number] },
              ]
            ).map((spk, si) => (
              <BuildPieceSequence key={`bath-spk-${si}`} start={0.82} end={1.0} index={1 + si} total={4} active={anim5} dropY={0.08}>
                <mesh position={spk.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={spk.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 6: 4-Tømrers Bjelkelag & Dekke (Byggforsk 522.351):          */}
      {/*   0.00..0.22: 3 stålsøyler -> HEB 200 -> 4 treinnlegg -> 10 M12   */}
      {/*   0.22..0.52: 29 enkeltvise 48×223 fullspenn gulvbjelker          */}
      {/*   0.52..0.78: 4 kantbjelker, 16 veksler, 10 stikkbj., 28 kubbing  */}
      {/*   0.78..0.94: 26 stk 22 mm gulvspon-plater (beholdes i step >= 6) */}
      {/*   0.94..1.00: 16 enkeltdeler midlertidig HMS trappehullsikring    */}
      {/* ================================================================= */}
      {step >= 6 && layers.framing && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-6-floor-joists">
            {/* 6.1 Steel Columns (0.00..0.10) -> HEB 200 Beam (0.10..0.13) -> 4 Split 4.68 m Web Ledgers (0.13..0.18) -> 10 M12 Web Bolts (0.18..0.22) */}
            <group name="heb200-steel-beam">
              {[-4.5, -0.2, 4.64].map((cx, ci) => (
                <BuildPieceSequence key={`col-${cx}`} start={0.0} end={0.1} index={ci} total={3} active={anim6} dropY={0.12}>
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
              {/* HEB 200 Main Steel Beam (0.10..0.13) */}
              <WorkerBuiltElement start={0.1} end={0.13} active={anim6} seatOffset={[0, 0.14, 0]}>
                <mesh position={[0, 2.75, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.56, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.655, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.17, 0.02]} />
                </mesh>
              </WorkerBuiltElement>
              {/* 4 Split 4.68 m HEB 200 Timber Web Ledgers installed in parallel by the 4 carpenters on trestles (0.13..0.18) */}
              {(
                [
                  [2.34, 2.655, 0.056],
                  [2.34, 2.655, -0.056],
                  [-2.34, 2.655, 0.056],
                  [-2.34, 2.655, -0.056],
                ] as const
              ).map(([lx, ly, lz], li) => (
                <BuildPieceSequence key={`heb-wl-${li}`} start={0.13} end={0.18} index={0} total={1} active={anim6} dropY={0.08}>
                  <mesh position={[lx, ly, lz]} geometry={SHARED_FASTENER_GEOMS.hebWebLedgerHalf} material={mats.spruceWood} castShadow />
                </BuildPieceSequence>
              ))}
              {/* 10 M12 Through-Bolted Web Fasteners split across the 4 carpenters (0.18..0.22) */}
              {(
                [
                  [-4.05, -3.15], // Oskar (2)
                  [-2.25, -1.35, -0.45], // Henrik (3)
                  [0.45, 1.35, 2.25], // Lars (3)
                  [3.15, 4.05], // Eirik (2)
                ] as const
              ).map((groupXs, gi) =>
                groupXs.map((bx, bi) => (
                  <BuildPieceSequence
                    key={`hebb-${gi}-${bi}`}
                    start={0.18}
                    end={0.22}
                    index={bi}
                    total={groupXs.length}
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
                ))
              )}
            </group>

            {/* 6.2 0.22..0.52: 29 Individual 48×223 Full-Span Floor Joists (NEVER paired North+South!) */}
            {/* Oskar (3): 8 North-West full-span joists */}
            {[-4.7, -4.1, -3.5, -2.9, -2.3, -1.7, -1.1, -0.5].map((x, i, arr) => (
              <BuildPieceSequence key={`fj-nw-${x}`} start={0.22} end={0.52} index={i} total={arr.length} active={anim6} dropY={0.14}>
                <mesh position={[x, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* Eirik (1): 8 North-East full-span joists (skipping chimney x = 1.3) */}
            {[0.1, 0.7, 1.9, 2.5, 3.1, 3.7, 4.3, 4.7].map((x, i, arr) => (
              <BuildPieceSequence key={`fj-ne-${x}`} start={0.22} end={0.52} index={i} total={arr.length} active={anim6} dropY={0.14}>
                <mesh position={[x, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* Henrik (2): 6 South-West full-span joists outside stairwell */}
            {[-4.7, -4.1, -1.1, -0.5, 0.1, 0.7].map((x, i, arr) => (
              <BuildPieceSequence key={`fj-sw-${x}`} start={0.22} end={0.52} index={i} total={arr.length} active={anim6} dropY={0.14}>
                <mesh position={[x, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* Lars (0): 7 South-East full-span joists */}
            {[1.3, 1.9, 2.5, 3.1, 3.7, 4.3, 4.7].map((x, i, arr) => (
              <BuildPieceSequence key={`fj-se-${x}`} start={0.22} end={0.52} index={i} total={arr.length} active={anim6} dropY={0.14}>
                <mesh position={[x, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}

            {/* 6.3 0.52..0.74: All 58 Individual Framing Pieces (4 split rim joists ≤4.90 m, 16 single 48×223 trimmers/headers, 10 tail joists, 28 kubbinger) */}
            {/* STREAM 3 (Oskar — 14 pieces): NW rim joist (4.9m), 4 stairwell N trimmer planks, 8 NW kubbinger, 1 far-SW kubbing */}
            {(() => {
              const nwKubXs = [-4.4, -3.8, -3.2, -2.6, -2.0, -1.4, -0.8, -0.2];
              const oskar63: React.ReactNode[] = [
                <mesh key="rim-nw" position={[-2.35, 2.66, -3.87]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[4.9, 0.223, 0.048]} />
                </mesh>,
                <mesh key="stn-w1" position={[-3.624, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="stn-w2" position={[-3.576, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="stn-e1" position={[-1.224, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="stn-e2" position={[-1.176, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                ...nwKubXs.map((cx) => (
                  <mesh key={`kub-nw-${cx}`} position={[cx, 2.66, -1.9]} geometry={SHARED_FASTENER_GEOMS.blockingStd} material={mats.spruceWood} />
                )),
                <mesh key="kub-sw--4.4" position={[-4.4, 2.66, 1.9]} geometry={SHARED_FASTENER_GEOMS.blockingStd} material={mats.spruceWood} />,
              ];
              return oskar63.map((el, i) => (
                <BuildPieceSequence key={`s63-oskar-${i}`} start={0.52} end={0.74} index={i} total={oskar63.length} active={anim6} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 1 (Eirik — 15 pieces): NE rim joist (4.7m), 4 single chimney trimmer planks, 2 chimney tail joists, 8 NE kubbinger */}
            {(() => {
              const neKubXs = [0.4, 1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.5];
              const eirik63: React.ReactNode[] = [
                <mesh key="rim-ne" position={[2.45, 2.66, -3.87]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[4.7, 0.223, 0.048]} />
                </mesh>,
                <mesh key="ch-n1" position={[1.3, 2.66, -0.964]} geometry={SHARED_FASTENER_GEOMS.chimneyHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="ch-n2" position={[1.3, 2.66, -0.916]} geometry={SHARED_FASTENER_GEOMS.chimneyHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="ch-s1" position={[1.3, 2.66, -0.284]} geometry={SHARED_FASTENER_GEOMS.chimneyHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="ch-s2" position={[1.3, 2.66, -0.236]} geometry={SHARED_FASTENER_GEOMS.chimneyHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="ch-tn" position={[1.3, 2.66, -2.393]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 0.223, 2.906]} />
                </mesh>,
                <mesh key="ch-ts" position={[1.3, 2.66, -0.18]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 0.223, 0.16]} />
                </mesh>,
                ...neKubXs.map((cx) => (
                  <mesh
                    key={`kub-ne-${cx}`}
                    position={[cx, 2.66, -1.9]}
                    geometry={cx > 4.4 ? SHARED_FASTENER_GEOMS.blockingEnd : SHARED_FASTENER_GEOMS.blockingStd}
                    material={mats.spruceWood}
                  />
                )),
              ];
              return eirik63.map((el, i) => (
                <BuildPieceSequence key={`s63-eirik-${i}`} start={0.52} end={0.74} index={i} total={eirik63.length} active={anim6} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 2 (Henrik — 16 pieces): SW rim joist (4.9m), 2 W stairwell S trimmers, 4 single stairwell transverse headers, 8 individual stairwell tail joists, 1 SW kubbing */}
            {(() => {
              const stairTailXs = [-3.5, -2.9, -2.3, -1.7];
              const henrik63: React.ReactNode[] = [
                <mesh key="rim-sw" position={[-2.35, 2.66, 3.87]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[4.9, 0.223, 0.048]} />
                </mesh>,
                <mesh key="sts-w1" position={[-3.624, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="sts-w2" position={[-3.576, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="sth-n1" position={[-2.4, 2.66, 0.376]} geometry={SHARED_FASTENER_GEOMS.stairHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="sth-n2" position={[-2.4, 2.66, 0.424]} geometry={SHARED_FASTENER_GEOMS.stairHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="sth-s1" position={[-2.4, 2.66, 2.376]} geometry={SHARED_FASTENER_GEOMS.stairHeaderPlank} material={mats.spruceWood} castShadow />,
                <mesh key="sth-s2" position={[-2.4, 2.66, 2.424]} geometry={SHARED_FASTENER_GEOMS.stairHeaderPlank} material={mats.spruceWood} castShadow />,
                ...stairTailXs.map((x) => (
                  <mesh key={`stt-n-${x}`} position={[x, 2.66, 0.225]} geometry={SHARED_FASTENER_GEOMS.stairTailShort} material={mats.spruceWood} castShadow />
                )),
                ...stairTailXs.map((x) => (
                  <mesh key={`stt-s-${x}`} position={[x, 2.66, 3.148]} geometry={SHARED_FASTENER_GEOMS.stairTailSouth} material={mats.spruceWood} castShadow />
                )),
                <mesh key="kub-sw--3.8" position={[-3.8, 2.66, 1.9]} geometry={SHARED_FASTENER_GEOMS.blockingStd} material={mats.spruceWood} />,
              ];
              return henrik63.map((el, i) => (
                <BuildPieceSequence key={`s63-henrik-${i}`} start={0.52} end={0.74} index={i} total={henrik63.length} active={anim6} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* STREAM 0 (Lars — 13 pieces): 2 E stairwell S trimmers (placed FIRST before Henrik's headers!), SE rim joist (4.7m), 10 South kubbinger */}
            {(() => {
              const seKubXs = [-0.8, -0.2, 0.4, 1.0, 1.6, 2.2, 2.8, 3.4, 4.0, 4.5];
              const lars63: React.ReactNode[] = [
                <mesh key="sts-e1" position={[-1.224, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="sts-e2" position={[-1.176, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />,
                <mesh key="rim-se" position={[2.45, 2.66, 3.87]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[4.7, 0.223, 0.048]} />
                </mesh>,
                ...seKubXs.map((cx) => (
                  <mesh
                    key={`kub-se-${cx}`}
                    position={[cx, 2.66, 1.9]}
                    geometry={cx > 4.4 ? SHARED_FASTENER_GEOMS.blockingEnd : SHARED_FASTENER_GEOMS.blockingStd}
                    material={mats.spruceWood}
                  />
                )),
              ];
              return lars63.map((el, i) => (
                <BuildPieceSequence key={`s63-lars-${i}`} start={0.52} end={0.74} index={i} total={lars63.length} active={anim6} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })()}

            {/* 6.4 0.78..0.94: All 26 22 mm Gulvspon Panels kept permanently for ALL step >= 6 (trimmed around stairwell & ≥100 mm clear of chimney!) */}
            <group name="subfloor-sponplater-26-panels">
              {/* Oskar (3): 7 NW Gulvspon panels */}
              {(
                [
                  { pos: [-4.0, 2.785, -2.975] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [-2.4, 2.785, -2.975] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [-0.8, 2.785, -2.975] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [-4.0, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [-2.4, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [-0.8, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [-2.4, 2.785, 0.027] as [number, number, number], size: [2.392, 0.022, 0.746] as [number, number, number] },
                ]
              ).map((sh, pi, arr) => (
                <BuildPieceSequence key={`sf-oskar-${pi}`} start={0.78} end={0.94} index={pi} total={arr.length} active={anim6} dropY={0.1}>
                  <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                    <boxGeometry args={sh.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* Eirik (1): 7 NE Gulvspon panels */}
              {(
                [
                  { pos: [0.8, 2.785, -2.975] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [2.4, 2.785, -2.975] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [4.0, 2.785, -2.975] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [0.442, 2.785, -1.225] as [number, number, number], size: [0.876, 0.022, 1.742] as [number, number, number] },
                  { pos: [1.238, 2.785, -1.508] as [number, number, number], size: [0.716, 0.022, 1.176] as [number, number, number] },
                  { pos: [2.4, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  { pos: [4.0, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                ]
              ).map((sh, pi, arr) => (
                <BuildPieceSequence key={`sf-eirik-${pi}`} start={0.78} end={0.94} index={pi} total={arr.length} active={anim6} dropY={0.1}>
                  <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                    <boxGeometry args={sh.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* Henrik (2): 6 SW Gulvspon panels around stairwell */}
              {(
                [
                  { pos: [-4.198, 2.785, 0.7] as [number, number, number], size: [1.196, 0.022, 2.092] as [number, number, number] },
                  { pos: [-4.198, 2.785, 2.8] as [number, number, number], size: [1.196, 0.022, 2.092] as [number, number, number] },
                  { pos: [-2.4, 2.785, 3.123] as [number, number, number], size: [2.392, 0.022, 1.446] as [number, number, number] },
                  { pos: [-0.6, 2.785, 0.7] as [number, number, number], size: [1.192, 0.022, 2.092] as [number, number, number] },
                  { pos: [-0.6, 2.785, 2.8] as [number, number, number], size: [1.192, 0.022, 2.092] as [number, number, number] },
                  { pos: [0.8, 2.785, 2.8] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                ]
              ).map((sh, pi, arr) => (
                <BuildPieceSequence key={`sf-henrik-${pi}`} start={0.78} end={0.94} index={pi} total={arr.length} active={anim6} dropY={0.1}>
                  <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                    <boxGeometry args={sh.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* Lars (0): 6 SE Gulvspon panels */}
              {(
                [
                  { pos: [0.442, 2.785, 0.7] as [number, number, number], size: [0.876, 0.022, 2.092] as [number, number, number] },
                  { pos: [1.238, 2.785, 0.733] as [number, number, number], size: [0.716, 0.022, 2.026] as [number, number, number] },
                  { pos: [2.4, 2.785, 0.7] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                  { pos: [4.0, 2.785, 0.7] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                  { pos: [2.4, 2.785, 2.8] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                  { pos: [4.0, 2.785, 2.8] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                ]
              ).map((sh, pi, arr) => (
                <BuildPieceSequence key={`sf-lars-${pi}`} start={0.78} end={0.94} index={pi} total={arr.length} active={anim6} dropY={0.1}>
                  <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                    <boxGeometry args={sh.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>

            {/* 6.5 0.94..1.00: All 16 Wooden Pieces of the Temporary HMS Stairwell Fall-Protection Guardrail built 1:1 (active Steps 6–14!) */}
            {step >= 6 && step <= 14 && (
              <group name="temp-hms-stairwell-guardrail" position={[0, 2.796, 0]}>
                {/* Lars (0): South guardrail side (SE post -> S toe-board -> S mid-rail -> S top-rail) */}
                {[
                  <mesh key="p" position={[-1.2, 0.52, 2.4]} geometry={SHARED_FASTENER_GEOMS.hmsPost} material={mats.spruceWood} castShadow />,
                  <mesh key="t" position={[-2.4, 0.08, 2.4]} geometry={SHARED_FASTENER_GEOMS.hmsToeEW} material={mats.insulation} />,
                  <mesh key="m" position={[-2.4, 0.5, 2.4]} geometry={SHARED_FASTENER_GEOMS.hmsRailEW} material={mats.spruceWood} />,
                  <mesh key="r" position={[-2.4, 1.0, 2.4]} geometry={SHARED_FASTENER_GEOMS.hmsRailEW} material={mats.spruceWood} />,
                ].map((el, i) => (
                  <BuildPieceSequence key={`hms-s-${i}`} start={0.94} end={1.0} index={i} total={4} active={anim6} dropY={0.08}>
                    {el}
                  </BuildPieceSequence>
                ))}
                {/* Eirik (1): East guardrail side (NE post -> E toe-board -> E mid-rail -> E top-rail) */}
                {[
                  <mesh key="p" position={[-1.2, 0.52, 0.42]} geometry={SHARED_FASTENER_GEOMS.hmsPost} material={mats.spruceWood} castShadow />,
                  <mesh key="t" position={[-1.2, 0.08, 1.41]} geometry={SHARED_FASTENER_GEOMS.hmsToeNS} material={mats.insulation} />,
                  <mesh key="m" position={[-1.2, 0.5, 1.41]} geometry={SHARED_FASTENER_GEOMS.hmsRailNS} material={mats.spruceWood} />,
                  <mesh key="r" position={[-1.2, 1.0, 1.41]} geometry={SHARED_FASTENER_GEOMS.hmsRailNS} material={mats.spruceWood} />,
                ].map((el, i) => (
                  <BuildPieceSequence key={`hms-e-${i}`} start={0.94} end={1.0} index={i} total={4} active={anim6} dropY={0.08}>
                    {el}
                  </BuildPieceSequence>
                ))}
                {/* Henrik (2): West guardrail side (SW post -> W toe-board -> W mid-rail -> W top-rail) */}
                {[
                  <mesh key="p" position={[-3.6, 0.52, 2.4]} geometry={SHARED_FASTENER_GEOMS.hmsPost} material={mats.spruceWood} castShadow />,
                  <mesh key="t" position={[-3.6, 0.08, 1.41]} geometry={SHARED_FASTENER_GEOMS.hmsToeNS} material={mats.insulation} />,
                  <mesh key="m" position={[-3.6, 0.5, 1.41]} geometry={SHARED_FASTENER_GEOMS.hmsRailNS} material={mats.spruceWood} />,
                  <mesh key="r" position={[-3.6, 1.0, 1.41]} geometry={SHARED_FASTENER_GEOMS.hmsRailNS} material={mats.spruceWood} />,
                ].map((el, i) => (
                  <BuildPieceSequence key={`hms-w-${i}`} start={0.94} end={1.0} index={i} total={4} active={anim6} dropY={0.08}>
                    {el}
                  </BuildPieceSequence>
                ))}
                {/* Oskar (3): North guardrail side (NW post -> N toe-board -> N mid-rail -> N top-rail) */}
                {[
                  <mesh key="p" position={[-3.6, 0.52, 0.42]} geometry={SHARED_FASTENER_GEOMS.hmsPost} material={mats.spruceWood} castShadow />,
                  <mesh key="t" position={[-2.4, 0.08, 0.42]} geometry={SHARED_FASTENER_GEOMS.hmsToeEW} material={mats.insulation} />,
                  <mesh key="m" position={[-2.4, 0.5, 0.42]} geometry={SHARED_FASTENER_GEOMS.hmsRailEW} material={mats.spruceWood} />,
                  <mesh key="r" position={[-2.4, 1.0, 0.42]} geometry={SHARED_FASTENER_GEOMS.hmsRailEW} material={mats.spruceWood} />,
                ].map((el, i) => (
                  <BuildPieceSequence key={`hms-n-${i}`} start={0.94} end={1.0} index={i} total={4} active={anim6} dropY={0.08}>
                    {el}
                  </BuildPieceSequence>
                ))}
              </group>
            )}
          </group>
        </StepGroup>
      )}

      {step >= 6 && layers.fasteners && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-6-joist-hangers">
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
                  start={0.52}
                  end={0.76}
                  index={fi}
                  total={hebFasteners.length}
                  active={anim6}
                  dropY={0.06}
                >
                  {el}
                </BuildPieceSequence>
              ));
            })()}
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
                  start={0.68}
                  end={0.77}
                  index={fi}
                  total={northHangers.length}
                  active={anim6}
                  dropY={0.06}
                >
                  {el}
                </BuildPieceSequence>
              ));
            })()}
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
                  start={0.7}
                  end={0.78}
                  index={fi}
                  total={southChimneyHangers.length}
                  active={anim6}
                  dropY={0.06}
                >
                  {el}
                </BuildPieceSequence>
              ));
            })()}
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
              <BuildPieceSequence key={`ist-${si}`} start={0.74} end={0.78} index={si} total={8} active={anim6} dropY={0.05}>
                <mesh position={strap.pos} material={mats.galvanizedSteel}>
                  <boxGeometry args={strap.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 7: 4-Tømrers Knevegger & 34° Gavler i 2. Etasje:             */}
      {/*   0.00..0.14: 8 skjøtte bunnsviller (≤4,80 m)                     */}
      {/*   0.14..0.24: 16 L-hjørne & skråstøtte-deler                      */}
      {/*   0.24..0.30: 4 stk 1. toppsvill knevegg (≤5,30 m)                */}
      {/*   0.30..0.52: 30 enkeltvise knevegg-stendere                      */}
      {/*   0.52..0.58: 4 stk forskutt 2. toppsvill knevegg (≤4,90 m)       */}
      {/*   0.58..1.00: Øst- og vestgavl bit-for-bit (A-ramme -> 20 stendere*/}
      {/*               -> rømningsvindu-utveksling -> 4 stumper)           */}
      {/* ================================================================= */}
      {step >= 7 && layers.framing && (
        <StepGroup stepId={7} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-7-second-floor-framing">
            {/* 7.1 0.00..0.14: 8 Split 2nd-Floor Bottom Plates ≤ 4.80 m (2 per wall across 4 carpenters) */}
            {(
              [
                // Lars (Front)
                [
                  { pos: [-2.4, 2.82, 3.8] as [number, number, number], size: [4.8, 0.048, 0.198] as [number, number, number], shadow: true },
                  { pos: [2.4, 2.82, 3.8] as [number, number, number], size: [4.8, 0.048, 0.198] as [number, number, number], shadow: true },
                ],
                // Eirik (East)
                [
                  { pos: [4.7, 2.82, 1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number], shadow: false },
                  { pos: [4.7, 2.82, -1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number], shadow: false },
                ],
                // Henrik (Back)
                [
                  { pos: [2.4, 2.82, -3.8] as [number, number, number], size: [4.8, 0.048, 0.198] as [number, number, number], shadow: true },
                  { pos: [-2.4, 2.82, -3.8] as [number, number, number], size: [4.8, 0.048, 0.198] as [number, number, number], shadow: true },
                ],
                // Oskar (West)
                [
                  { pos: [-4.7, 2.82, -1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number], shadow: false },
                  { pos: [-4.7, 2.82, 1.85] as [number, number, number], size: [0.198, 0.048, 3.7] as [number, number, number], shadow: false },
                ],
              ]
            ).map((wallPlates, wi) =>
              wallPlates.map((plate, pi) => (
                <BuildPieceSequence key={`bp2-${wi}-${pi}`} start={0.0} end={0.14} index={pi} total={2} active={anim7} dropY={0.08}>
                  <mesh position={plate.pos} material={mats.spruceWood} castShadow={plate.shadow}>
                    <boxGeometry args={plate.size} />
                  </mesh>
                </BuildPieceSequence>
              ))
            )}

            {/* 7.2A 0.14..0.24: 4 Knee-Wall L-Corners + 8 Plumb Props = 16 individual pieces! */}
            {(
              [
                { tag: 'sw', ox: -4.7, oz: 3.8, cx: -4.576, cz: 3.65, sx: 1, sz: -1 },
                { tag: 'se', ox: 4.7, oz: 3.8, cx: 4.576, cz: 3.65, sx: -1, sz: -1 },
                { tag: 'ne', ox: 4.7, oz: -3.8, cx: 4.576, cz: -3.65, sx: -1, sz: 1 },
                { tag: 'nw', ox: -4.7, oz: -3.8, cx: -4.576, cz: -3.65, sx: 1, sz: 1 },
              ] as const
            ).map((c) => (
              <React.Fragment key={`klc-${c.tag}`}>
                <BuildPieceSequence start={0.14} end={0.24} index={0} total={4} active={anim7} dropY={0.1}>
                  <mesh position={[c.ox, 3.5, c.oz]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
                </BuildPieceSequence>
                <BuildPieceSequence start={0.14} end={0.24} index={1} total={4} active={anim7} dropY={0.1}>
                  <mesh position={[c.cx, 3.5, c.cz]} geometry={SHARED_FASTENER_GEOMS.kneeCornerInner} material={mats.spruceWood} castShadow />
                </BuildPieceSequence>
                {step < 10 && (
                  <BuildPieceSequence start={0.14} end={0.24} index={2} total={4} active={anim7} dropY={0.1}>
                    <mesh
                      position={[c.cx + c.sx * 0.42, 3.35, c.cz + c.sz * 0.08]}
                      rotation={[0, 0, c.sx * 0.68]}
                      geometry={SHARED_FASTENER_GEOMS.kneePropX}
                      material={mats.spruceWood}
                    />
                  </BuildPieceSequence>
                )}
                {step < 10 && (
                  <BuildPieceSequence start={0.14} end={0.24} index={3} total={4} active={anim7} dropY={0.1}>
                    <mesh
                      position={[c.cx + c.sx * 0.08, 3.35, c.cz + c.sz * 0.42]}
                      rotation={[-c.sz * 0.68, 0, 0]}
                      geometry={SHARED_FASTENER_GEOMS.kneePropZ}
                      material={mats.spruceWood}
                    />
                  </BuildPieceSequence>
                )}
              </React.Fragment>
            ))}

            {/* 7.2B 0.24..0.30: 1st Knee-Wall Top Plate split into 4 planks ≤ 5.30 m (spliced at X = -0.5) */}
            {(
              [
                { pos: [-2.65, 4.156, 3.8] as [number, number, number], size: [4.3, 0.048, 0.198] as [number, number, number] },
                { pos: [2.15, 4.156, 3.8] as [number, number, number], size: [5.3, 0.048, 0.198] as [number, number, number] },
                { pos: [-2.65, 4.156, -3.8] as [number, number, number], size: [4.3, 0.048, 0.198] as [number, number, number] },
                { pos: [2.15, 4.156, -3.8] as [number, number, number], size: [5.3, 0.048, 0.198] as [number, number, number] },
              ]
            ).map((tp, ti) => (
              <BuildPieceSequence key={`ktp1-${ti}`} start={0.24} end={0.3} index={0} total={1} active={anim7} dropY={0.1}>
                <mesh position={tp.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={tp.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 7.2C 0.30..0.52: 30 Individual Interior Knee-Wall Studs (NEVER paired Front+Back!) */}
            {/* Oskar (Front-West, 7 studs) */}
            {[-4.1, -3.5, -2.9, -2.3, -1.7, -1.1, -0.5].map((x, idx, arr) => (
              <BuildPieceSequence key={`kws-fw-${x}`} start={0.3} end={0.52} index={idx} total={arr.length} active={anim7} dropY={0.12}>
                <mesh position={[x, 3.5, 3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* Lars (Front-East, 8 studs) */}
            {[0.1, 0.7, 1.3, 1.9, 2.5, 3.1, 3.7, 4.3].map((x, idx, arr) => (
              <BuildPieceSequence key={`kws-fe-${x}`} start={0.3} end={0.52} index={idx} total={arr.length} active={anim7} dropY={0.12}>
                <mesh position={[x, 3.5, 3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* Eirik (Back-West, 7 studs) */}
            {[-4.1, -3.5, -2.9, -2.3, -1.7, -1.1, -0.5].map((x, idx, arr) => (
              <BuildPieceSequence key={`kws-bw-${x}`} start={0.3} end={0.52} index={idx} total={arr.length} active={anim7} dropY={0.12}>
                <mesh position={[x, 3.5, -3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}
            {/* Henrik (Back-East, 8 studs) */}
            {[0.1, 0.7, 1.3, 1.9, 2.5, 3.1, 3.7, 4.3].map((x, idx, arr) => (
              <BuildPieceSequence key={`kws-be-${x}`} start={0.3} end={0.52} index={idx} total={arr.length} active={anim7} dropY={0.12}>
                <mesh position={[x, 3.5, -3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
              </BuildPieceSequence>
            ))}

            {/* 7.2D 0.52..0.58: 2nd Knee-Wall Top Plate split into 4 staggered planks ≤ 4.90 m (spliced at X = +0.1) */}
            {(
              [
                { pos: [-2.35, 4.204, 3.8] as [number, number, number], size: [4.9, 0.048, 0.198] as [number, number, number] },
                { pos: [2.45, 4.204, 3.8] as [number, number, number], size: [4.7, 0.048, 0.198] as [number, number, number] },
                { pos: [-2.35, 4.204, -3.8] as [number, number, number], size: [4.9, 0.048, 0.198] as [number, number, number] },
                { pos: [2.45, 4.204, -3.8] as [number, number, number], size: [4.7, 0.048, 0.198] as [number, number, number] },
              ]
            ).map((tp, ti) => (
              <BuildPieceSequence key={`ktp2-${ti}`} start={0.52} end={0.58} index={0} total={1} active={anim7} dropY={0.1}>
                <mesh position={tp.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={tp.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 7.3 0.58..1.00: East Gable (X=+4.7: Lars South + Eirik North) & West Gable (X=-4.7: Oskar South + Henrik North) 100% Piece-by-Piece */}
            {[4.7, -4.7].map((gx) => {
              const jambTopY = ridgeY - 0.624 * Math.tan(pitchRad) - 0.05;
              const jambH = Math.max(1.8, jambTopY - 2.84);
              const insetTop = 0.055;
              const insetEave = 0.2;
              const gableRun = halfSpan - insetTop - insetEave;
              const gableLen = gableRun / Math.cos(pitchRad);
              const midZAbs = insetTop + gableRun / 2;
              const midY = ridgeY - midZAbs * Math.tan(pitchRad) - 0.065;
              const southStudZs = [1.2, 1.8, 2.4, 3.0, 3.6];
              const northStudZs = [-3.6, -3.0, -2.4, -1.8, -1.2];
              const upperRidgeH = Math.max(0.2, ridgeY - 0.05 - 4.794);

              return (
                <React.Fragment key={`gable-${gx}`}>
                  {/* 0.58..0.66: Gable A-Frame — South half (King S -> Sloped Top Plate S) & North half (King N -> Sloped Top Plate N) */}
                  <BuildPieceSequence start={0.58} end={0.66} index={0} total={2} active={anim7} dropY={0.1}>
                    <mesh position={[gx, 2.84 + jambH / 2, 0.624]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, jambH, 0.048]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.58} end={0.66} index={1} total={2} active={anim7} dropY={0.1}>
                    <mesh position={[gx, midY, midZAbs]} rotation={[pitchRad, 0, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, 0.092, gableLen]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.58} end={0.66} index={0} total={2} active={anim7} dropY={0.1}>
                    <mesh position={[gx, 2.84 + jambH / 2, -0.624]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, jambH, 0.048]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.58} end={0.66} index={1} total={2} active={anim7} dropY={0.1}>
                    <mesh position={[gx, midY, -midZAbs]} rotation={[-pitchRad, 0, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, 0.092, gableLen]} />
                    </mesh>
                  </BuildPieceSequence>

                  {/* 0.66..0.86: 10 Outer Sloped Gable Studs per Gable (|z| >= 0.65 -> ZERO collision with escape-window jambs!) */}
                  {southStudZs.map((z, si) => {
                    const topY = ridgeY - Math.abs(z) * Math.tan(pitchRad) - 0.05;
                    const h = Math.max(0.4, topY - 2.84);
                    return (
                      <BuildPieceSequence key={`gs-s-${gx}-${z}`} start={0.66} end={0.86} index={si} total={5} active={anim7} dropY={0.1}>
                        <mesh position={[gx, 2.84 + h / 2, z]} material={mats.spruceWood} castShadow>
                          <boxGeometry args={[0.198, h, 0.048]} />
                        </mesh>
                      </BuildPieceSequence>
                    );
                  })}
                  {northStudZs.map((z, ni) => {
                    const topY = ridgeY - Math.abs(z) * Math.tan(pitchRad) - 0.05;
                    const h = Math.max(0.4, topY - 2.84);
                    return (
                      <BuildPieceSequence key={`gs-n-${gx}-${z}`} start={0.66} end={0.86} index={ni} total={5} active={anim7} dropY={0.1}>
                        <mesh position={[gx, 2.84 + h / 2, z]} material={mats.spruceWood} castShadow>
                          <boxGeometry args={[0.198, h, 0.048]} />
                        </mesh>
                      </BuildPieceSequence>
                    );
                  })}

                  {/* 0.86..0.95: Escape-Window Framing — North worker (Jack N -> Sill) & South worker (Jack S -> Header) */}
                  <BuildPieceSequence start={0.86} end={0.95} index={0} total={2} active={anim7} dropY={0.08}>
                    <mesh position={[gx, 3.745, -0.576]} geometry={SHARED_FASTENER_GEOMS.gableJackStud} material={mats.spruceWood} castShadow />
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.86} end={0.95} index={1} total={2} active={anim7} dropY={0.08}>
                    <mesh position={[gx, 3.48, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, 0.048, 1.12]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.86} end={0.95} index={0} total={2} active={anim7} dropY={0.08}>
                    <mesh position={[gx, 3.745, 0.576]} geometry={SHARED_FASTENER_GEOMS.gableJackStud} material={mats.spruceWood} castShadow />
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.86} end={0.95} index={1} total={2} active={anim7} dropY={0.08}>
                    <mesh position={[gx, 4.72, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, 0.148, 1.2]} />
                    </mesh>
                  </BuildPieceSequence>

                  {/* 0.95..1.00: Escape-Window Cripples — North worker (Bottom cripple) & South worker (Top ridge cripple) */}
                  <BuildPieceSequence start={0.95} end={1.0} index={0} total={1} active={anim7} dropY={0.08}>
                    <mesh position={[gx, 3.15, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, 0.62, 0.048]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.95} end={1.0} index={0} total={1} active={anim7} dropY={0.08}>
                    <mesh position={[gx, 4.794 + upperRidgeH / 2, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, upperRidgeH, 0.048]} />
                    </mesh>
                  </BuildPieceSequence>
                </React.Fragment>
              );
            })}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 8: 17 Kranløftede W-takstoler -> 34 Beslag -> Tak-utveksling */}
      {/*         & 20 Gavlutstikk-stikkbjelker/flysperrer -> Vindavstivning */}
      {/* ================================================================= */}
      {step >= 8 && layers.framing && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-roof-trusses">
            {/* 8.1 0.00..0.68: 17 Crane-Hoisted W-Trusses (100% synced with MobileCraneInner in SiteProps3D.tsx!).
                At tx = 1.2 (idx = 10), ONLY seat the crane-lifted South truss half + outer North eaves rafter stub;
                the 5 site-framed chimney roof utveksling pieces are framed by Eirik at 0.80..0.86 AFTER truss tx = 1.8 is seated! */}
            {trussXs.map((tx, idx) => {
              const isChimneyTruss = Math.abs(tx - 1.2) < 0.05;
              const slice = 0.68 / trussXs.length;
              const seatAt = idx * slice + slice * 0.57;
              return (
                <BuildPhaseWindow
                  key={`truss-${tx}`}
                  start={seatAt}
                  end={seatAt + 0.004}
                  active={anim8}
                  style="drop"
                  distance={0.015}
                >
                  {isChimneyTruss ? (
                    <group position={[tx, 0, 0]}>
                      {/* Crane-lifted South rafter + South trimmed collar beam + outer North eaves rafter stub */}
                      <mesh
                        position={[0, rafterCenterY, rafterCenterZ]}
                        rotation={[pitchRad, 0, 0]}
                        geometry={SHARED_FASTENER_GEOMS.trussRafter}
                        material={mats.trussWood}
                        castShadow
                      />
                      <mesh position={[0, 5.47, 0.9]} material={mats.trussWood} castShadow>
                        <boxGeometry args={[0.048, 0.148, 2.28]} />
                      </mesh>
                      <mesh
                        position={[0, ridgeY - 2.72 * Math.tan(pitchRad) - 0.02, -2.72]}
                        rotation={[-pitchRad, 0, 0]}
                        material={mats.trussWood}
                        castShadow
                      >
                        <boxGeometry args={[0.048, 0.198, 4.15]} />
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
                </BuildPhaseWindow>
              );
            })}

            {/* 8.3A 0.80..0.86: Eirik frames all 5 site-built Chimney Roof Utveksling pieces between trusses tx=0.6 & tx=1.8! */}
            {[
              <mesh key="ch-c1" position={[1.2, 5.47, -0.96]} material={mats.trussWood} castShadow>
                <boxGeometry args={[1.18, 0.148, 0.096]} />
              </mesh>,
              <mesh key="ch-c2" position={[1.2, 5.47, -0.24]} material={mats.trussWood} castShadow>
                <boxGeometry args={[1.18, 0.148, 0.096]} />
              </mesh>,
              <mesh key="ch-r1" position={[1.2, ridgeY - 0.96 * Math.tan(pitchRad) - 0.02, -0.96]} rotation={[-pitchRad, 0, 0]} material={mats.trussWood} castShadow>
                <boxGeometry args={[1.18, 0.198, 0.096]} />
              </mesh>,
              <mesh key="ch-r2" position={[1.2, ridgeY - 0.24 * Math.tan(pitchRad) - 0.02, -0.24]} rotation={[-pitchRad, 0, 0]} material={mats.trussWood} castShadow>
                <boxGeometry args={[1.18, 0.198, 0.096]} />
              </mesh>,
              <mesh key="ch-cs" position={[1.2, 5.47, -1.52]} material={mats.trussWood} castShadow>
                <boxGeometry args={[0.048, 0.148, 1.06]} />
              </mesh>,
            ].map((el, i) => (
              <BuildPieceSequence key={`ch8-${i}`} start={0.8} end={0.86} index={i} total={5} active={anim8} dropY={0.08}>
                {el}
              </BuildPieceSequence>
            ))}

            {/* 8.3B 0.80..0.86: Henrik nails the 3 split 48×98 Collar-Beam Buckling Runners (all ≤ 3.20 m!) */}
            {(
              [
                { pos: [-3.3, 5.565, 0] as [number, number, number], len: 3.0 },
                { pos: [-0.45, 5.565, 0] as [number, number, number], len: 2.7 },
                { pos: [3.2, 5.565, 0] as [number, number, number], len: 3.2 },
              ]
            ).map((cb, i) => (
              <BuildPieceSequence key={`cb8-${i}`} start={0.8} end={0.86} index={i} total={3} active={anim8} dropY={0.08}>
                <mesh position={cb.pos} material={mats.spruceWood}>
                  <boxGeometry args={[cb.len, 0.048, 0.098]} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 8.3C 16 Gable Overhang Outriggers (48×148) + 4 Fly-Rafters (48×198) = 20 pieces built 1:1 across 4 corners!
                South corners (Lars ES, Oskar WS): 0.80..0.94; North corners (Eirik EN, Henrik WN): 0.86..0.94 */}
            {(
              [
                { outX: 4.74, flyX: 5.26, side: 1 as const, start: 0.8, end: 0.94, tag: 'es' },
                { outX: -4.74, flyX: -5.26, side: 1 as const, start: 0.8, end: 0.94, tag: 'ws' },
                { outX: 4.74, flyX: 5.26, side: -1 as const, start: 0.86, end: 0.94, tag: 'en' },
                { outX: -4.74, flyX: -5.26, side: -1 as const, start: 0.86, end: 0.94, tag: 'wn' },
              ]
            ).map(({ outX, flyX, side, start, end, tag }) => {
              const cornerPieces: React.ReactNode[] = [
                ...[0.8, 2.0, 3.2, 4.15].map((d, di) => {
                  const oz = side * d * Math.cos(pitchRad);
                  const oy = ridgeY - d * Math.sin(pitchRad) - 0.04;
                  return (
                    <mesh
                      key={`out-${di}`}
                      position={[outX, oy, oz]}
                      rotation={[side * pitchRad, 0, 0]}
                      geometry={SHARED_FASTENER_GEOMS.outriggerPlank}
                      material={mats.trussWood}
                      castShadow
                    />
                  );
                }),
                <mesh
                  key="fly"
                  position={[flyX, rafterCenterY, side * rafterCenterZ]}
                  rotation={[side * pitchRad, 0, 0]}
                  geometry={SHARED_FASTENER_GEOMS.trussRafter}
                  material={mats.trussWood}
                  castShadow
                />,
              ];
              return cornerPieces.map((el, pi) => (
                <BuildPieceSequence key={`go-${tag}-${pi}`} start={start} end={end} index={pi} total={5} active={anim8} dropY={0.08}>
                  {el}
                </BuildPieceSequence>
              ));
            })}

            {/* 8.3D 0.94..1.00: 4 × 5.10 m Overlapped Longitudinal Wind-Bracing Boards (25×110) + 4 Galvanized Steel X-Straps */}
            {(
              [
                // Oskar (SW)
                {
                  tag: 'sw',
                  boardPos: [-2.25, 5.9, 1.2] as [number, number, number],
                  boardRot: [pitchRad, 0, 0] as [number, number, number],
                  strapPos: [-2.4, 5.5, 1.8] as [number, number, number],
                  strapRot: [pitchRad, 0.55, 0] as [number, number, number],
                },
                // Lars (SE)
                {
                  tag: 'se',
                  boardPos: [2.25, 5.903, 1.202] as [number, number, number],
                  boardRot: [pitchRad, 0, 0] as [number, number, number],
                  strapPos: [2.4, 5.5, 1.8] as [number, number, number],
                  strapRot: [pitchRad, -0.55, 0] as [number, number, number],
                },
                // Henrik (NW)
                {
                  tag: 'nw',
                  boardPos: [-2.25, 5.9, -1.2] as [number, number, number],
                  boardRot: [-pitchRad, 0, 0] as [number, number, number],
                  strapPos: [-2.4, 5.5, -1.8] as [number, number, number],
                  strapRot: [-pitchRad, -0.55, 0] as [number, number, number],
                },
                // Eirik (NE)
                {
                  tag: 'ne',
                  boardPos: [2.25, 5.903, -1.202] as [number, number, number],
                  boardRot: [-pitchRad, 0, 0] as [number, number, number],
                  strapPos: [2.4, 5.5, -1.8] as [number, number, number],
                  strapRot: [-pitchRad, 0.55, 0] as [number, number, number],
                },
              ]
            ).map((q) => (
              <React.Fragment key={`wbr-${q.tag}`}>
                <BuildPieceSequence start={0.94} end={1.0} index={0} total={2} active={anim8} dropY={0.08}>
                  <mesh position={q.boardPos} rotation={q.boardRot} geometry={SHARED_FASTENER_GEOMS.windBracePlank} material={mats.spruceWood} />
                </BuildPieceSequence>
                <BuildPieceSequence start={0.94} end={1.0} index={1} total={2} active={anim8} dropY={0.08}>
                  <mesh position={q.strapPos} rotation={q.strapRot} geometry={SHARED_FASTENER_GEOMS.windStrapX} material={mats.galvanizedSteel} />
                </BuildPieceSequence>
              </React.Fragment>
            ))}
          </group>
        </StepGroup>
      )}

      {/* 8.2 0.68..0.80: All 34 Galvanized 90×90×65 Truss Angle Brackets aligned to 0.68..0.80 across 4 carpenters! */}
      {step >= 8 && layers.fasteners && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-truss-fasteners">
            {/* Oskar (Front-West, 9 brackets) */}
            {trussXs.slice(0, 9).map((tx, idx) => (
              <BuildPieceSequence key={`tf-fw-${tx}`} start={0.68} end={0.8} index={idx} total={9} active={anim8} dropY={0.1}>
                <TrussAngleBracket position={[tx, 4.22, 3.8]} rotationY={0} mats={mats} />
              </BuildPieceSequence>
            ))}
            {/* Lars (Front-East, 8 brackets) */}
            {trussXs.slice(9).map((tx, idx) => (
              <BuildPieceSequence key={`tf-fe-${tx}`} start={0.68} end={0.8} index={idx} total={8} active={anim8} dropY={0.1}>
                <TrussAngleBracket position={[tx, 4.22, 3.8]} rotationY={0} mats={mats} />
              </BuildPieceSequence>
            ))}
            {/* Henrik (Back-West, 9 brackets) */}
            {trussXs.slice(0, 9).map((tx, idx) => (
              <BuildPieceSequence key={`tf-bw-${tx}`} start={0.68} end={0.8} index={idx} total={9} active={anim8} dropY={0.1}>
                <TrussAngleBracket position={[tx, 4.22, -3.8]} rotationY={Math.PI} mats={mats} />
              </BuildPieceSequence>
            ))}
            {/* Eirik (Back-East, 8 brackets) */}
            {trussXs.slice(9).map((tx, idx) => (
              <BuildPieceSequence key={`tf-be-${tx}`} start={0.68} end={0.8} index={idx} total={8} active={anim8} dropY={0.1}>
                <TrussAngleBracket position={[tx, 4.22, -3.8]} rotationY={Math.PI} mats={mats} />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
