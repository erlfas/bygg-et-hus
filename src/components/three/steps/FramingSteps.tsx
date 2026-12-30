import React, { useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';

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
  joistHalf: new THREE.BoxGeometry(0.048, 0.223, 3.746),
  blockingStd: new THREE.BoxGeometry(0.552, 0.19, 0.045),
  hebTieStrap: new THREE.BoxGeometry(0.04, 0.006, 0.52),
  hebInfillBolt: new THREE.CylinderGeometry(0.008, 0.008, 0.17, 8),
  trussRafter: new THREE.BoxGeometry(0.048, 0.198, (3.9 + 0.55) / Math.cos((34 * Math.PI) / 180) - 0.34),
  colPlate: new THREE.BoxGeometry(0.22, 0.024, 0.22),
  colBoltM16: new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6),
  // Step 5 framing fastener geometries (3.1×90 toe-nails, 5×90 & 6×120 structural screws)
  nailHead: new THREE.CylinderGeometry(0.008, 0.008, 0.004, 8),
  toeNailShaft: new THREE.CylinderGeometry(0.0032, 0.0032, 0.042, 6),
  screwHead: new THREE.CylinderGeometry(0.0085, 0.0085, 0.005, 6),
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
    {/* 2 toe-nails on -X side of stud foot into bottom plate */}
    {[-0.048, 0.048].map((dz, i) => (
      <group key={`tn-l-${i}`} position={[x - 0.032, 0.068, z + dz]} rotation={[0, 0, -0.78]}>
        <mesh geometry={SHARED_FASTENER_GEOMS.toeNailShaft} material={mats.boltSteel} />
        <mesh position={[0, 0.021, 0]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
      </group>
    ))}
    {/* 1 toe-nail on +X side of stud foot */}
    <group position={[x + 0.032, 0.068, z]} rotation={[0, 0, 0.78]}>
      <mesh geometry={SHARED_FASTENER_GEOMS.toeNailShaft} material={mats.boltSteel} />
      <mesh position={[0, 0.021, 0]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
    </group>
    {/* 2 end-nail heads driven down through 1st top plate (Y = 2.502) */}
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

/**
 * Thermal-bridge-free insulated header (Kuldebrofri overdekning: 2× 48×198 planks + 102 mm mineral wool core, Byggforsk 523.251!)
 */
const InsulatedHeader: React.FC<{
  position: [number, number, number];
  span: number;
  axis: 'x' | 'z';
  mats: HouseMaterialBank;
}> = ({ position: [x, y, z], span, axis, mats }) =>
  axis === 'x' ? (
    <group position={[x, y, z]}>
      <mesh position={[0, 0, 0.075]} material={mats.spruceWood} castShadow>
        <boxGeometry args={[span, 0.198, 0.048]} />
      </mesh>
      <mesh position={[0, 0, -0.075]} material={mats.spruceWood} castShadow>
        <boxGeometry args={[span, 0.198, 0.048]} />
      </mesh>
      <mesh position={[0, 0, 0]} material={mats.insulation}>
        <boxGeometry args={[span, 0.198, 0.102]} />
      </mesh>
    </group>
  ) : (
    <group position={[x, y, z]}>
      <mesh position={[0.075, 0, 0]} material={mats.spruceWood} castShadow>
        <boxGeometry args={[0.048, 0.198, span]} />
      </mesh>
      <mesh position={[-0.075, 0, 0]} material={mats.spruceWood} castShadow>
        <boxGeometry args={[0.048, 0.198, span]} />
      </mesh>
      <mesh position={[0, 0, 0]} material={mats.insulation}>
        <boxGeometry args={[0.102, 0.198, span]} />
      </mesh>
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
    // Byggforsk 523.251: bolt pairs at ±0.15 m flanking every sill-plate butt joint (at X=0 on back, Z=0 on east/west)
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

      {/* Every single M12×180 Anchor Bolt installs in exact 1:1 lockstep with Lead Lars (0..20) & Helper Eirik (21..42) — ZERO drilling in empty air! */}
      {step >= 4 && layers.fasteners && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-anchor-bolts">
            {anchorBolts.slice(0, 21).map((pos, i) => (
              <BuildPieceSequence
                key={`fb-${i}`}
                start={0.48}
                end={0.99}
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
                end={0.99}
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
      {/* STEG 5: Ekte Byggforsk 523.251-rekkefølge:                        */}
      {/*   5.1 L-hjørner m/skråstøtter -> 5.2 1. toppsvill & fullstendere  */}
      {/*   -> 5.3 Utvekslinger, overstumper & 2. toppsvill -> 5.4 Innerv.  */}
      {/* ================================================================= */}
      {step >= 5 && layers.framing && (
        <StepGroup stepId={5} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-5-first-floor-framing">
            {/* 5.1 FIRST: 4 Thermal-Bridge-Free L-Corners (hjørnestender + 48×98 spikerstender) + Temporary Diagonal Plumb Props (skråstøtter, removed at Step 10!) — NO unsupported floating studs! */}
            {(
              [
                { cx: 4.7, cz: 3.8, ix: 4.576, iz: 3.65, sx: -1, sz: -1 },
                { cx: -4.7, cz: 3.8, ix: -4.576, iz: 3.65, sx: 1, sz: -1 },
                { cx: 4.7, cz: -3.8, ix: 4.576, iz: -3.65, sx: -1, sz: 1 },
                { cx: -4.7, cz: -3.8, ix: -4.576, iz: -3.65, sx: 1, sz: 1 },
              ] as const
            ).map((c, ci) => (
              <BuildPieceSequence key={`lcorner-brace-${ci}`} start={0.0} end={0.14} index={ci} total={4} active={anim5} dropY={0.1}>
                {/* Outer corner stud + inner L-corner nailer stud (Byggforsk 523.251!) */}
                <mesh position={[c.cx, 1.25, c.cz]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                <mesh position={[c.ix, 1.25, c.iz]} geometry={SHARED_FASTENER_GEOMS.cornerStudInner} material={mats.spruceWood} castShadow />
                {/* Visible 5×90 mm screws cc 400 mm fastening inner L-corner nailer stud to outer corner stud + base toe-nails */}
                {layers.fasteners && (
                  <>
                    {[0.3, 0.78, 1.25, 1.72, 2.2].map((sy, si) => (
                      <mesh
                        key={`lc-sc-${si}`}
                        position={[c.ix + c.sx * 0.026, sy, c.iz]}
                        rotation={[0, 0, Math.PI / 2]}
                        geometry={SHARED_FASTENER_GEOMS.screwHead}
                        material={mats.boltSteel}
                      />
                    ))}
                    <StudFastenersX x={c.cx} z={c.cz} mats={mats} showTop={false} />
                  </>
                )}
                {/* Temporary diagonal corner plumb props anchoring each L-corner solidly to the slab before wall framing begins (Steps 5–9) */}
                {step < 10 && (
                  <>
                    <mesh
                      position={[c.cx + c.sx * 0.72, 0.92, c.cz + c.sz * 0.14]}
                      rotation={[0, 0, c.sx * 0.62]}
                      material={mats.spruceWood}
                    >
                      <boxGeometry args={[0.036, 2.2, 0.072]} />
                    </mesh>
                    <mesh
                      position={[c.cx + c.sx * 0.14, 0.92, c.cz + c.sz * 0.72]}
                      rotation={[-c.sz * 0.62, 0, 0]}
                      material={mats.spruceWood}
                    >
                      <boxGeometry args={[0.072, 2.2, 0.036]} />
                    </mesh>
                  </>
                )}
              </BuildPieceSequence>
            ))}

            {/* 5.2A First Top Plate (1. toppsvill 48×198 at Y = 2.476) spanning across the braced L-corners so studs nail into a true frame! */}
            {(
              [
                { pos: [0, 2.476, 3.8] as [number, number, number], size: [9.6, 0.048, 0.198] as [number, number, number] },
                { pos: [0, 2.476, -3.8] as [number, number, number], size: [9.6, 0.048, 0.198] as [number, number, number] },
                { pos: [4.7, 2.476, 0] as [number, number, number], size: [0.198, 0.048, 7.4] as [number, number, number] },
                { pos: [-4.7, 2.476, 0] as [number, number, number], size: [0.198, 0.048, 7.4] as [number, number, number] },
              ]
            ).map((tp1, ti) => (
              <BuildPieceSequence key={`tp1-${ti}`} start={0.14} end={0.22} index={ti} total={4} active={anim5} dropY={0.1}>
                <mesh position={tp1.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={tp1.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 5.2B Full-Height Exterior Studs cc 600 nailed between bottom plate & 1st top plate (0.22..0.54) — NO floating window cripples! */}
            {studXs.map((x, idx) => {
              const isCorner = Math.abs(x) >= 4.65;
              const inDoor = x > -1.68 && x < -0.72;
              const inWin1 = x > 0.92 && x < 2.28;
              const inWin2 = x > 2.72 && x < 4.08;
              const inKWin = x > 1.22 && x < 2.78;
              const inBWin = x > -3.48 && x < -2.72;
              return (
                <React.Fragment key={`stx-${x}`}>
                  {/* Front full stud (0.22..0.58) OR window/door cripple AFTER headers (0.68..0.72) */}
                  {!isCorner && !inDoor && !inWin1 && !inWin2 && (
                    <BuildPieceSequence start={0.22} end={0.58} index={idx} total={studXs.length} active={anim5} dropY={0.1}>
                      <mesh position={[x, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                      {layers.fasteners && <StudFastenersX x={x} z={3.8} mats={mats} />}
                    </BuildPieceSequence>
                  )}
                  {(inDoor || inWin1 || inWin2) && (
                    <BuildPieceSequence start={0.68} end={0.72} index={idx} total={studXs.length} active={anim5} dropY={0.06}>
                      {inDoor ? (
                        <mesh position={[x, 2.34, 3.8]} material={mats.spruceWood} castShadow>
                          <boxGeometry args={[0.048, 0.22, 0.198]} />
                        </mesh>
                      ) : (
                        <>
                          <mesh position={[x, 0.44, 3.8]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.048, 0.78, 0.198]} />
                          </mesh>
                          <mesh position={[x, 2.34, 3.8]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.048, 0.22, 0.198]} />
                          </mesh>
                        </>
                      )}
                    </BuildPieceSequence>
                  )}

                  {/* Back full stud (0.22..0.58) OR window cripples AFTER headers (0.68..0.72) */}
                  {!isCorner && !inKWin && !inBWin && (
                    <BuildPieceSequence start={0.22} end={0.58} index={idx} total={studXs.length} active={anim5} dropY={0.1}>
                      <mesh position={[x, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                      {layers.fasteners && <StudFastenersX x={x} z={-3.8} mats={mats} />}
                    </BuildPieceSequence>
                  )}
                  {(inKWin || inBWin) && (
                    <BuildPieceSequence start={0.68} end={0.72} index={idx} total={studXs.length} active={anim5} dropY={0.06}>
                      {inKWin ? (
                        <>
                          <mesh position={[x, 0.51, -3.8]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.048, 0.92, 0.198]} />
                          </mesh>
                          <mesh position={[x, 2.34, -3.8]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.048, 0.22, 0.198]} />
                          </mesh>
                        </>
                      ) : (
                        <>
                          <mesh position={[x, 0.66, -3.8]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.048, 1.22, 0.198]} />
                          </mesh>
                          <mesh position={[x, 2.34, -3.8]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.048, 0.22, 0.198]} />
                          </mesh>
                        </>
                      )}
                    </BuildPieceSequence>
                  )}
                </React.Fragment>
              );
            })}

            {studZs.map((z, idx) => {
              const inEastWin = z > -0.78 && z < 0.78;
              return (
                <React.Fragment key={`stz-${z}`}>
                  {!inEastWin ? (
                    <BuildPieceSequence start={0.22} end={0.58} index={idx} total={studZs.length} active={anim5} dropY={0.1}>
                      <mesh position={[4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                      {layers.fasteners && <StudFastenersZ x={4.7} z={z} mats={mats} />}
                    </BuildPieceSequence>
                  ) : (
                    <BuildPieceSequence start={0.68} end={0.72} index={idx} total={studZs.length} active={anim5} dropY={0.06}>
                      <mesh position={[4.7, 0.44, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, 0.78, 0.048]} />
                      </mesh>
                      <mesh position={[4.7, 2.34, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, 0.22, 0.048]} />
                      </mesh>
                    </BuildPieceSequence>
                  )}
                  <BuildPieceSequence start={0.22} end={0.58} index={idx} total={studZs.length} active={anim5} dropY={0.1}>
                    <mesh position={[-4.7, 1.25, z]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
                    {layers.fasteners && <StudFastenersZ x={-4.7} z={z} mats={mats} />}
                  </BuildPieceSequence>
                </React.Fragment>
              );
            })}

            {/* 5.3A Window/Door King Studs, Shortened Load-Bearing Jack Studs (Opplagsstendere), Sills & Thermal-Bridge-Free 2×48×198 Insulated Headers (0.58..0.68 — BEFORE cripples!) */}
            <WorkerBuiltElement start={0.58} end={0.63} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[-1.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-1.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[-0.676, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-0.724, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <InsulatedHeader position={[-1.2, 2.18, 3.8]} span={1.0} axis="x" mats={mats} />
              {/* Visible 5×90 jack-to-king screws (cc 400) + 6×120 header lamination screws */}
              {layers.fasteners && (
                <>
                  {[0.4, 0.9, 1.4, 1.9].map((sy, si) => (
                    <React.Fragment key={`door-js-${si}`}>
                      <mesh position={[-1.65, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      <mesh position={[-0.75, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                    </React.Fragment>
                  ))}
                  {[-1.5, -1.2, -0.9].map((hx, hi) => (
                    <React.Fragment key={`door-hs-${hi}`}>
                      <mesh position={[hx, 2.22, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      <mesh position={[hx, 2.13, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                    </React.Fragment>
                  ))}
                </>
              )}
            </WorkerBuiltElement>
            {[
              { cx: 1.6, start: 0.61, end: 0.65 },
              { cx: 3.4, start: 0.64, end: 0.68 },
            ].map(({ cx, start, end }) => (
              <WorkerBuiltElement key={`fw-${cx}`} start={start} end={end} active={anim5} seatOffset={[0, 0.1, 0]}>
                <mesh position={[cx - 0.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                <mesh position={[cx - 0.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                <mesh position={[cx + 0.724, 1.25, 3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
                <mesh position={[cx + 0.676, 1.065, 3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
                <InsulatedHeader position={[cx, 2.18, 3.8]} span={1.4} axis="x" mats={mats} />
                <mesh position={[cx, 0.83, 3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[1.31, 0.048, 0.198]} />
                </mesh>
                {layers.fasteners && (
                  <>
                    {[0.4, 0.9, 1.4, 1.9].map((sy, si) => (
                      <React.Fragment key={`fw-js-${si}`}>
                        <mesh position={[cx - 0.65, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                        <mesh position={[cx + 0.65, sy, 3.8]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      </React.Fragment>
                    ))}
                    {[-0.45, 0, 0.45].map((dx, hi) => (
                      <React.Fragment key={`fw-hs-${hi}`}>
                        <mesh position={[cx + dx, 2.22, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                        <mesh position={[cx + dx, 2.13, 3.902]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FASTENER_GEOMS.screwHead} material={mats.boltSteel} />
                      </React.Fragment>
                    ))}
                  </>
                )}
              </WorkerBuiltElement>
            ))}
            <WorkerBuiltElement start={0.58} end={0.64} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[1.176, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[1.224, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[2.824, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[2.776, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <InsulatedHeader position={[2.0, 2.18, -3.8]} span={1.6} axis="x" mats={mats} />
              <mesh position={[2.0, 0.98, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.51, 0.048, 0.198]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.64} end={0.68} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[-3.524, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-3.476, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <mesh position={[-2.676, 1.25, -3.8]} geometry={SHARED_FASTENER_GEOMS.studFull} material={mats.spruceWood} castShadow />
              <mesh position={[-2.724, 1.065, -3.8]} geometry={SHARED_FASTENER_GEOMS.jackStud} material={mats.spruceWood} castShadow />
              <InsulatedHeader position={[-3.1, 2.18, -3.8]} span={0.8} axis="x" mats={mats} />
              <mesh position={[-3.1, 1.28, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.71, 0.048, 0.198]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.58} end={0.68} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[4.7, 1.25, -0.824]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 1.065, -0.776]} geometry={SHARED_FASTENER_GEOMS.jackStudZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 1.25, 0.824]} geometry={SHARED_FASTENER_GEOMS.studFullZ} material={mats.spruceWood} castShadow />
              <mesh position={[4.7, 1.065, 0.776]} geometry={SHARED_FASTENER_GEOMS.jackStudZ} material={mats.spruceWood} castShadow />
              <InsulatedHeader position={[4.7, 2.18, 0]} span={1.6} axis="z" mats={mats} />
              <mesh position={[4.7, 0.83, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 1.51]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 5.3B Second Top Plate (2. toppsvill 48×198 at Y = 2.524 with true corner lap joints: E/W 7.8 m out to corners, F/B 9.2 m between side walls, Byggforsk 523.251!) */}
            <WorkerBuiltElement start={0.72} end={0.77} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[-2.3, 2.524, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[4.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[-4.7, 2.552, 3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
              {layers.fasteners &&
                [-4.2, -3.6, -3.0, -2.4, -1.8, -1.2, -0.6].map((nx, ni) => (
                  <React.Fragment key={`tp2-fl-${ni}`}>
                    <mesh position={[nx, 2.55, 3.75]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                    <mesh position={[nx, 2.55, 3.85]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                  </React.Fragment>
                ))}
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.77} end={0.82} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[2.3, 2.524, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[4.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.552, 3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
              {layers.fasteners &&
                [0.6, 1.2, 1.8, 2.4, 3.0, 3.6, 4.2].map((nx, ni) => (
                  <React.Fragment key={`tp2-fr-${ni}`}>
                    <mesh position={[nx, 2.55, 3.75]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                    <mesh position={[nx, 2.55, 3.85]} geometry={SHARED_FASTENER_GEOMS.nailHead} material={mats.galvanizedSteel} />
                  </React.Fragment>
                ))}
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.72} end={0.82} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[0, 2.524, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.2, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.552, -3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.72} end={0.82} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[4.7, 2.524, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 7.8]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.72} end={0.82} active={anim5} seatOffset={[0, 0.1, 0]}>
              <mesh position={[-4.7, 2.524, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 7.8]} />
              </mesh>
              <mesh position={[-4.7, 2.552, -3.8]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.22, 0.008, 0.22]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 5.4 Interior Partition Walls & Temporary Diagonal Bracing — stud-by-stud & plate-by-plate (0.82..1.00)!
                Order: bottom plates -> 8 individual partition studs -> corner stud + 2 T-spikerslag -> door header & cripple -> top plates -> diagonal bracing */}
            {/* Bottom plates (indices 0..2) with acoustic & capillary-breaking EPDM sill gasket (Lyd- og fuktpakning, Byggforsk 524.215 / NS 8175!) */}
            <BuildPieceSequence start={0.82} end={1.0} index={0} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.0, 0.0025, -2.45]} material={mats.svillMembran}>
                <boxGeometry args={[0.106, 0.005, 2.5]} />
              </mesh>
              <mesh position={[-2.0, 0.029, -2.45]} material={mats.spruceWood}>
                <boxGeometry args={[0.098, 0.048, 2.5]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={1.0} index={1} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-3.975, 0.0025, -1.2]} material={mats.svillMembran}>
                <boxGeometry args={[1.25, 0.005, 0.106]} />
              </mesh>
              <mesh position={[-3.975, 0.029, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[1.25, 0.048, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={1.0} index={2} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.225, 0.0025, -1.2]} material={mats.svillMembran}>
                <boxGeometry args={[0.45, 0.005, 0.106]} />
              </mesh>
              <mesh position={[-2.225, 0.029, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[0.45, 0.048, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            {/* 4 East partition studs (indices 3..6) */}
            {[-3.4, -2.8, -2.2, -1.6].map((z, si) => (
              <BuildPieceSequence key={`iw-x-${z}`} start={0.82} end={1.0} index={3 + si} total={20} active={anim5} dropY={0.1}>
                <mesh position={[-2.0, 1.25, z]} material={mats.spruceWood}>
                  <boxGeometry args={[0.098, 2.4, 0.048]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 4 South partition studs including door jamb studs at X = -3.35 & X = -2.45 (indices 7..10) */}
            {[-4.2, -3.6, -3.35, -2.45].map((x, si) => (
              <BuildPieceSequence key={`iw-z-${x}`} start={0.82} end={1.0} index={7 + si} total={20} active={anim5} dropY={0.1}>
                <mesh position={[x, 1.25, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 2.4, 0.098]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* Interior corner stud at partition intersection [-2.0, 1.25, -1.2] + T-spikerslag at back wall & west wall (indices 11..13) */}
            <BuildPieceSequence start={0.82} end={1.0} index={11} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.0, 1.25, -1.2]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.098, 2.4, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={1.0} index={12} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.0, 1.25, -3.7]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 2.4, 0.048]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={1.0} index={13} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-4.6, 1.25, -1.2]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.048, 2.4, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            {/* 48×98 door header (overdekning) & short cripple stud above bathroom doorway (indices 14..15) */}
            <BuildPieceSequence start={0.82} end={1.0} index={14} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.9, 2.13, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[0.92, 0.098, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={1.0} index={15} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.9, 2.31, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[0.048, 0.27, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            {/* Top plates (indices 16..17) */}
            <BuildPieceSequence start={0.82} end={1.0} index={16} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-2.0, 2.47, -2.45]} material={mats.spruceWood}>
                <boxGeometry args={[0.098, 0.048, 2.5]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.82} end={1.0} index={17} total={20} active={anim5} dropY={0.1}>
              <mesh position={[-3.3, 2.47, -1.2]} material={mats.spruceWood}>
                <boxGeometry args={[2.6, 0.048, 0.098]} />
              </mesh>
            </BuildPieceSequence>
            {/* Front & West temporary diagonal bracing (indices 18..19) */}
            {step < 10 && (
              <>
                <BuildPieceSequence start={0.82} end={1.0} index={18} total={20} active={anim5} dropY={0.1}>
                  <mesh position={[-3.2, 1.25, 3.68]} rotation={[0, 0, 0.72]} material={mats.spruceWood}>
                    <boxGeometry args={[2.85, 0.098, 0.023]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.82} end={1.0} index={19} total={20} active={anim5} dropY={0.1}>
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
              <BuildPieceSequence key={`bath-spk-${si}`} start={0.88} end={1.0} index={si} total={3} active={anim5} dropY={0.08}>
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

            {/* 6.2 Full-Span Floor Joists 48×223 ONLY (0.24..0.60) — EVERY joist has solid bearing at BOTH ends (outer wall <-> HEB 200)!
                Trimmed stairwell & chimney tail joists (stikkbjelker) are installed STRICTLY AFTER the transverse headers at 0.72..0.80 (Byggforsk 522.351)! */}
            {studXs.map((x, idx) => {
              const inStairX = x > -3.55 && x < -1.25;
              const inChimneyX = Math.abs(x - 1.3) < 0.05;
              return (
                <React.Fragment key={`fj-${x}`}>
                  <BuildPieceSequence
                    start={0.24}
                    end={0.6}
                    index={idx}
                    total={studXs.length}
                    active={anim6}
                    dropY={0.14}
                  >
                    {inStairX ? (
                      /* North full-span joist ONLY (solid bearing on North wall + HEB 200!) */
                      <mesh position={[x, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                    ) : inChimneyX ? (
                      /* South full-span joist ONLY (solid bearing on South wall + HEB 200!) */
                      <mesh position={[x, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                    ) : (
                      <>
                        {/* Flush-framed North & South full-span joist halves meeting HEB 200 (Z = ±0.10) and rim joists (Z = ±3.846) cleanly */}
                        <mesh position={[x, 2.66, -1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                        <mesh position={[x, 2.66, 1.973]} geometry={SHARED_FASTENER_GEOMS.joistHalf} material={mats.spruceWood} castShadow />
                      </>
                    )}
                  </BuildPieceSequence>

                  {/* 6.3B Trimmed Tail Joists (Stikkbjelker) hung into transverse stairwell & chimney headers STRICTLY AFTER headers are mounted (0.72..0.80)! */}
                  {inStairX && (
                    <BuildPieceSequence start={0.72} end={0.8} index={idx} total={studXs.length} active={anim6} dropY={0.08}>
                      <mesh position={[x, 2.66, 0.225]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 0.25]} />
                      </mesh>
                      <mesh position={[x, 2.66, 3.148]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 1.396]} />
                      </mesh>
                    </BuildPieceSequence>
                  )}
                  {inChimneyX && (
                    <BuildPieceSequence start={0.72} end={0.8} index={0} total={1} active={anim6} dropY={0.08}>
                      <mesh position={[x, 2.66, -2.393]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 2.906]} />
                      </mesh>
                      <mesh position={[x, 2.66, -0.18]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 0.16]} />
                      </mesh>
                    </BuildPieceSequence>
                  )}
                </React.Fragment>
              );
            })}

            {/* 6.3A Flanking Double Trimmer Joists & Transverse Stairwell Headers (0.60..0.72 — BEFORE tail joists!) */}
            {(
              [
                { pos: [-3.6, 2.66, -1.973] as [number, number, number], size: [0.096, 0.223, 3.746] as [number, number, number] },
                { pos: [-3.6, 2.66, 1.973] as [number, number, number], size: [0.096, 0.223, 3.746] as [number, number, number] },
                { pos: [-2.4, 2.66, 0.4] as [number, number, number], size: [2.31, 0.223, 0.096] as [number, number, number] },
              ]
            ).map((beam, bi) => (
              <BuildPieceSequence key={`trm-n-${bi}`} start={0.6} end={0.68} index={bi} total={3} active={anim6} dropY={0.1}>
                <mesh position={beam.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={beam.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {(
              [
                { pos: [-1.2, 2.66, -1.973] as [number, number, number], size: [0.096, 0.223, 3.746] as [number, number, number] },
                { pos: [-1.2, 2.66, 1.973] as [number, number, number], size: [0.096, 0.223, 3.746] as [number, number, number] },
                { pos: [-2.4, 2.66, 2.4] as [number, number, number], size: [2.31, 0.223, 0.096] as [number, number, number] },
              ]
            ).map((beam, bi) => (
              <BuildPieceSequence key={`trm-s-${bi}`} start={0.64} end={0.72} index={bi} total={3} active={anim6} dropY={0.1}>
                <mesh position={beam.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={beam.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* Chimney floor-joist double trimmer headers (≥100 mm fire clearance, TEK17 § 11-8!) & Rim Joists (Kantbjelker) */}
            {(
              [
                { pos: [1.3, 2.66, -0.94] as [number, number, number], size: [1.15, 0.223, 0.096] as [number, number, number] },
                { pos: [1.3, 2.66, -0.26] as [number, number, number], size: [1.15, 0.223, 0.096] as [number, number, number] },
                { pos: [0, 2.66, 3.87] as [number, number, number], size: [9.6, 0.223, 0.048] as [number, number, number] },
                { pos: [0, 2.66, -3.87] as [number, number, number], size: [9.6, 0.223, 0.048] as [number, number, number] },
              ]
            ).map((beam, bi) => (
              <BuildPieceSequence key={`trm-e-${bi}`} start={0.62} end={0.74} index={bi} total={4} active={anim6} dropY={0.1}>
                <mesh position={beam.pos} material={mats.spruceWood} castShadow>
                  <boxGeometry args={beam.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* Short 0.552 m Mid-Span Blocking (Kubbinger) individually fitted between joist bays (Byggforsk 522.351!) */}
            {(() => {
              const blocks: { cx: number; cz: number; len: number }[] = [];
              for (let i = 0; i < studXs.length - 1; i++) {
                const x1 = studXs[i];
                const x2 = studXs[i + 1];
                const cx = Number(((x1 + x2) / 2).toFixed(3));
                const len = Number((x2 - x1 - 0.048).toFixed(3));
                if (len < 0.05) continue;
                // North mid-span row (Z = -1.9)
                blocks.push({ cx, cz: -1.9, len });
                // South mid-span row (Z = +1.9), skipping stairwell opening (X ∈ [-3.6, -1.2])
                if (!(cx > -3.6 && cx < -1.2)) {
                  blocks.push({ cx, cz: 1.9, len });
                }
              }
              return blocks.map((b, bi) => (
                <BuildPieceSequence key={`kub-${bi}`} start={0.74} end={0.84} index={bi} total={blocks.length} active={anim6} dropY={0.08}>
                  {Math.abs(b.len - 0.552) < 0.005 ? (
                    <mesh position={[b.cx, 2.66, b.cz]} geometry={SHARED_FASTENER_GEOMS.blockingStd} material={mats.spruceWood} />
                  ) : (
                    <mesh position={[b.cx, 2.66, b.cz]} material={mats.spruceWood}>
                      <boxGeometry args={[b.len, 0.19, 0.045]} />
                    </mesh>
                  )}
                </BuildPieceSequence>
              ));
            })()}

            {/* 6.4 22 mm Gulvspon Subfloor — full 2nd-floor deck laid in 4 rows in Step 6, trimmed around stairwell & chimney! */}
            {step === 6 ? (
              <group name="subfloor-sponplater-step6-full">
                {/* Row 1: Back North row (Z ∈ [-3.846..-2.104], 0.80..0.85 — STRICTLY synced with Lars & Eirik on 2nd-floor deck!) */}
                {[-4.0, -2.4, -0.8, 0.8, 2.4, 4.0].map((px, pi) => (
                  <BuildPieceSequence
                    key={`sf6-back-${pi}`}
                    start={0.8}
                    end={0.85}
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
                {/* Row 2: Mid-North row (Z ∈ [-2.096..-0.354], 0.85..0.90, trimmed around chimney at X∈[0.88,1.52], Z∈[-0.92,-0.28]) */}
                {(
                  [
                    { pos: [-4.0, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                    { pos: [-2.4, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                    { pos: [-0.8, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                    { pos: [0.442, 2.785, -1.225] as [number, number, number], size: [0.876, 0.022, 1.742] as [number, number, number] },
                    { pos: [1.238, 2.785, -1.508] as [number, number, number], size: [0.716, 0.022, 1.176] as [number, number, number] },
                    { pos: [2.4, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                    { pos: [4.0, 2.785, -1.225] as [number, number, number], size: [1.592, 0.022, 1.742] as [number, number, number] },
                  ]
                ).map((sh, pi, arr) => (
                  <BuildPieceSequence
                    key={`sf6-midn-${pi}`}
                    start={0.85}
                    end={0.9}
                    index={pi}
                    total={arr.length}
                    active={anim6}
                    dropY={0.1}
                  >
                    <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={sh.size} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
                {/* Row 3: Mid-South row (Z ∈ [-0.346..+1.746], 0.90..0.95, trimmed around stairwell & chimney) */}
                {(
                  [
                    { pos: [-4.198, 2.785, 0.7] as [number, number, number], size: [1.196, 0.022, 2.092] as [number, number, number] },
                    { pos: [-2.4, 2.785, 0.027] as [number, number, number], size: [2.392, 0.022, 0.746] as [number, number, number] },
                    { pos: [-0.6, 2.785, 0.7] as [number, number, number], size: [1.192, 0.022, 2.092] as [number, number, number] },
                    { pos: [0.442, 2.785, 0.7] as [number, number, number], size: [0.876, 0.022, 2.092] as [number, number, number] },
                    { pos: [1.238, 2.785, 0.733] as [number, number, number], size: [0.716, 0.022, 2.026] as [number, number, number] },
                    { pos: [2.4, 2.785, 0.7] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                    { pos: [4.0, 2.785, 0.7] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                  ]
                ).map((sh, pi, arr) => (
                  <BuildPieceSequence
                    key={`sf6-mids-${pi}`}
                    start={0.9}
                    end={0.95}
                    index={pi}
                    total={arr.length}
                    active={anim6}
                    dropY={0.1}
                  >
                    <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={sh.size} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
                {/* Row 4: Front South row (Z ∈ [+1.754..+3.846], 0.95..0.99, trimmed around stairwell) */}
                {(
                  [
                    { pos: [-4.198, 2.785, 2.8] as [number, number, number], size: [1.196, 0.022, 2.092] as [number, number, number] },
                    { pos: [-2.4, 2.785, 3.123] as [number, number, number], size: [2.392, 0.022, 1.446] as [number, number, number] },
                    { pos: [-0.6, 2.785, 2.8] as [number, number, number], size: [1.192, 0.022, 2.092] as [number, number, number] },
                    { pos: [0.8, 2.785, 2.8] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                    { pos: [2.4, 2.785, 2.8] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                    { pos: [4.0, 2.785, 2.8] as [number, number, number], size: [1.592, 0.022, 2.092] as [number, number, number] },
                  ]
                ).map((sh, pi, arr) => (
                  <BuildPieceSequence
                    key={`sf6-front-${pi}`}
                    start={0.95}
                    end={0.99}
                    index={pi}
                    total={arr.length}
                    active={anim6}
                    dropY={0.1}
                  >
                    <mesh position={sh.pos} material={mats.subfloorWood} castShadow receiveShadow>
                      <boxGeometry args={sh.size} />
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
            {/* 7.1 Bottom plates 2nd floor: 4 individual wall plates installed piece-by-piece (0.00..0.16) */}
            {(
              [
                { pos: [0, 2.82, 3.8] as [number, number, number], size: [9.6, 0.048, 0.198] as [number, number, number], shadow: true },
                { pos: [4.7, 2.82, 0] as [number, number, number], size: [0.198, 0.048, 7.4] as [number, number, number], shadow: false },
                { pos: [0, 2.82, -3.8] as [number, number, number], size: [9.6, 0.048, 0.198] as [number, number, number], shadow: true },
                { pos: [-4.7, 2.82, 0] as [number, number, number], size: [0.198, 0.048, 7.4] as [number, number, number], shadow: false },
              ]
            ).map((plate, pi) => (
              <BuildPieceSequence key={`bp2-${pi}`} start={0.0} end={0.16} index={pi} total={4} active={anim7} dropY={0.08}>
                <mesh position={plate.pos} material={mats.spruceWood} castShadow={plate.shadow}>
                  <boxGeometry args={plate.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 7.2A FIRST (0.16..0.24): 4 Thermal-Bridge-Free L-Corners (outer corner stud + 48×98 inner nailer) + Temporary Diagonal Plumb Props (Byggforsk 523.251!) */}
            {(
              [
                { ox: 4.7, oz: 3.8, cx: 4.576, cz: 3.65, sx: -1, sz: -1 },
                { ox: -4.7, oz: 3.8, cx: -4.576, cz: 3.65, sx: 1, sz: -1 },
                { ox: 4.7, oz: -3.8, cx: 4.576, cz: -3.65, sx: -1, sz: 1 },
                { ox: -4.7, oz: -3.8, cx: -4.576, cz: -3.65, sx: 1, sz: 1 },
              ] as const
            ).map((c, ci) => (
              <BuildPieceSequence key={`klc-${ci}`} start={0.16} end={0.24} index={ci} total={4} active={anim7} dropY={0.1}>
                <mesh position={[c.ox, 3.5, c.oz]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
                <mesh position={[c.cx, 3.5, c.cz]} geometry={SHARED_FASTENER_GEOMS.kneeCornerInner} material={mats.spruceWood} castShadow />
                {step < 10 && (
                  <>
                    <mesh
                      position={[c.cx + c.sx * 0.42, 3.35, c.cz + c.sz * 0.08]}
                      rotation={[0, 0, c.sx * 0.68]}
                      material={mats.spruceWood}
                    >
                      <boxGeometry args={[0.036, 1.35, 0.072]} />
                    </mesh>
                    <mesh
                      position={[c.cx + c.sx * 0.08, 3.35, c.cz + c.sz * 0.42]}
                      rotation={[-c.sz * 0.68, 0, 0]}
                      material={mats.spruceWood}
                    >
                      <boxGeometry args={[0.072, 1.35, 0.036]} />
                    </mesh>
                  </>
                )}
              </BuildPieceSequence>
            ))}

            {/* 7.2B SECOND (0.24..0.30): 1st Knee-Wall Top Plate (48×198 at Y = 4.156) spanning across braced L-corners so studs nail into a true frame! */}
            <BuildPieceSequence start={0.24} end={0.3} index={0} total={2} active={anim7} dropY={0.1}>
              <mesh position={[0, 4.156, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.3} index={1} total={2} active={anim7} dropY={0.1}>
              <mesh position={[0, 4.156, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>

            {/* 7.2C THIRD (0.30..0.52): Interior Knee-Wall Studs cc 600 nailed between bottom plate & 1st top plate — ZERO unsupported floating studs! */}
            {studXs
              .filter((x) => Math.abs(x) < 4.65)
              .map((x, idx, arr) => (
                <BuildPieceSequence
                  key={`kws-${x}`}
                  start={0.3}
                  end={0.52}
                  index={idx}
                  total={arr.length}
                  active={anim7}
                  dropY={0.12}
                >
                  <mesh position={[x, 3.5, 3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
                  <mesh position={[x, 3.5, -3.8]} geometry={SHARED_FASTENER_GEOMS.kneeStud} material={mats.spruceWood} castShadow />
                </BuildPieceSequence>
              ))}

            {/* 7.2D FOURTH (0.52..0.58): 2nd Knee-Wall Top Plate (48×198 at Y = 4.204) locking the 2nd-floor knee walls */}
            <BuildPieceSequence start={0.52} end={0.58} index={0} total={2} active={anim7} dropY={0.1}>
              <mesh position={[0, 4.204, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.52} end={0.58} index={1} total={2} active={anim7} dropY={0.1}>
              <mesh position={[0, 4.204, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>

            {/* 7.3A FIRST (0.58..0.66): Gable A-Frame — King Studs + 34° Sloped Gable Top Plates (gavlrem) + Temporary Ridge Plumb Brace (Byggforsk 523.251 — ZERO freestanding gable studs!) */}
            {[4.7, -4.7].map((gx) => {
              const jambTopY = ridgeY - 0.624 * Math.tan(pitchRad) - 0.05;
              const jambH = Math.max(1.8, jambTopY - 2.84);
              const insetTop = 0.055;
              const insetEave = 0.2;
              const gableRun = halfSpan - insetTop - insetEave;
              const gableLen = gableRun / Math.cos(pitchRad);
              const midZAbs = insetTop + gableRun / 2;
              const midY = ridgeY - midZAbs * Math.tan(pitchRad) - 0.065;
              const framePieces: React.ReactNode[] = [
                <mesh key={`gk-n-${gx}`} position={[gx, 2.84 + jambH / 2, -0.624]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, jambH, 0.048]} />
                </mesh>,
                <mesh key={`gk-s-${gx}`} position={[gx, 2.84 + jambH / 2, 0.624]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, jambH, 0.048]} />
                </mesh>,
                <mesh key={`gtp-s-${gx}`} position={[gx, midY, midZAbs]} rotation={[pitchRad, 0, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.092, gableLen]} />
                </mesh>,
                <mesh key={`gtp-n-${gx}`} position={[gx, midY, -midZAbs]} rotation={[-pitchRad, 0, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.092, gableLen]} />
                </mesh>,
              ];
              const windowPieces: React.ReactNode[] = [
                <mesh key={`gj-n-${gx}`} position={[gx, 3.745, -0.576]} geometry={SHARED_FASTENER_GEOMS.gableJackStud} material={mats.spruceWood} castShadow />,
                <mesh key={`gj-s-${gx}`} position={[gx, 3.745, 0.576]} geometry={SHARED_FASTENER_GEOMS.gableJackStud} material={mats.spruceWood} castShadow />,
                <mesh key={`gsill-${gx}`} position={[gx, 3.48, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.048, 1.12]} />
                </mesh>,
                <mesh key={`ghdr-${gx}`} position={[gx, 4.72, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.198, 0.148, 1.2]} />
                </mesh>,
              ];
              return (
                <React.Fragment key={`gw-${gx}`}>
                  {framePieces.map((piece, pi) => (
                    <BuildPieceSequence
                      key={`gwf-${gx}-${pi}`}
                      start={0.58}
                      end={0.66}
                      index={pi}
                      total={framePieces.length}
                      active={anim7}
                      dropY={0.1}
                    >
                      {piece}
                    </BuildPieceSequence>
                  ))}
                  {/* 7.3C Escape Window Jack Studs, Sill & Header (0.88..0.95) */}
                  {windowPieces.map((piece, pi) => (
                    <BuildPieceSequence
                      key={`gww-${gx}-${pi}`}
                      start={0.88}
                      end={0.95}
                      index={pi}
                      total={windowPieces.length}
                      active={anim7}
                      dropY={0.08}
                    >
                      {piece}
                    </BuildPieceSequence>
                  ))}
                </React.Fragment>
              );
            })}

            {/* 7.3B SECOND (0.66..0.88): Sloped Gable Studs nailed into the CLOSED 34° A-frame — ZERO freestanding studs!
                7.3D FOURTH (0.95..1.00): Escape-window cripples AFTER sill & header! */}
            {studZs.map((z, idx) => {
              const topY = ridgeY - Math.abs(z) * Math.tan(pitchRad) - 0.05;
              const inEscapeWin = Math.abs(z) < 0.56;
              if (inEscapeWin) {
                const upperH = Math.max(0.2, topY - 4.794);
                return (
                  <BuildPieceSequence
                    key={`gs-crip-${z}`}
                    start={0.95}
                    end={1.0}
                    index={idx}
                    total={studZs.length}
                    active={anim7}
                    dropY={0.08}
                  >
                    {[4.7, -4.7].map((gx) => (
                      <React.Fragment key={`gs-${gx}-${z}`}>
                        <mesh position={[gx, 3.15, z]} material={mats.spruceWood} castShadow>
                          <boxGeometry args={[0.198, 0.62, 0.048]} />
                        </mesh>
                        <mesh position={[gx, 4.794 + upperH / 2, z]} material={mats.spruceWood} castShadow>
                          <boxGeometry args={[0.198, upperH, 0.048]} />
                        </mesh>
                      </React.Fragment>
                    ))}
                  </BuildPieceSequence>
                );
              }
              const h = Math.max(0.4, topY - 2.84);
              return (
                <BuildPieceSequence
                  key={`gs-${z}`}
                  start={0.66}
                  end={0.88}
                  index={idx}
                  total={studZs.length}
                  active={anim7}
                  dropY={0.12}
                >
                  {[4.7, -4.7].map((gx) => (
                    <mesh key={`gs-${gx}-${z}`} position={[gx, 2.84 + h / 2, z]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, h, 0.048]} />
                    </mesh>
                  ))}
                </BuildPieceSequence>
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
              // Exact seamless handoff with MobileCraneInner: truss appears at the exact millimeter the crane seats it (u = 0.57..0.58 of its slice)!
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
                </BuildPhaseWindow>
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
