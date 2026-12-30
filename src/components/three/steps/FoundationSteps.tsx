import React, { useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';

// Shared GPU geometries for repeated foundation rebar mesh, spacer chairs, Ø8 stirrups, point-footing bars & batter boards
const SHARED_FOUNDATION_GEOMS = {
  k131X: new THREE.BoxGeometry(0.01, 0.01, 7.1),
  k131Z: new THREE.BoxGeometry(9.0, 0.01, 0.01),
  rebarChair: new THREE.CylinderGeometry(0.018, 0.032, 0.065, 8),
  stirrupV: new THREE.BoxGeometry(0.01, 0.17, 0.01),
  stirrupH: new THREE.BoxGeometry(0.01, 0.01, 0.16),
  batterPost: new THREE.BoxGeometry(0.05, 0.84, 0.05),
  drainCornerElbow: new THREE.SphereGeometry(0.068, 10, 10),
  radonCollar: new THREE.CylinderGeometry(0.12, 0.145, 0.016, 14),
  riserCap: new THREE.CylinderGeometry(0.058, 0.058, 0.024, 12),
  footingBarX: new THREE.CylinderGeometry(0.012, 0.012, 0.86, 8),
  footingBarZ: new THREE.CylinderGeometry(0.012, 0.012, 0.86, 8),
  pexRunLong: new THREE.BoxGeometry(0.024, 0.024, 6.2),
  pexRunShort: new THREE.BoxGeometry(0.024, 0.024, 5.4),
  pexTurnLong: new THREE.BoxGeometry(0.444, 0.024, 0.024),
  pexTurnShort: new THREE.BoxGeometry(0.504, 0.024, 0.024),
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
    const segs: { pos: [number, number, number]; isLong: boolean; lenZ: number }[] = [];
    for (let x = 0.4; x <= 4.1; x += 0.42) {
      segs.push({ pos: [Number(x.toFixed(2)), -0.045, 0], isLong: true, lenZ: 6.2 });
    }
    for (let x = -4.1; x <= -0.4; x += 0.48) {
      segs.push({ pos: [Number(x.toFixed(2)), -0.045, 0.3], isLong: false, lenZ: 5.4 });
    }
    return segs;
  }, []);

  const showSlab = step >= 3 && layers.foundation;
  const concreteOpacity = step === 3 ? 0.76 : 1.0;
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
                <boxGeometry args={[11.4, 0.24, 9.6]} />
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

            {/* 1.2 Geotextile / Fiberduk (klasse N2/N3) unrolled 1:1 from West -> East + 220 mm perimeter side-wall upstands preventing lateral silt migration into pukk (Byggforsk 514.221!) */}
            <WorkerBuiltElement start={0.2} end={0.45} active={anim1} unrollAxis="x" origin={[-5.6, -0.655, 0]}>
              <mesh position={[0, -0.655, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.geotextile} receiveShadow>
                <planeGeometry args={[11.2, 9.4]} />
              </mesh>
              <mesh position={[0, -0.545, 4.68]} material={mats.geotextile}>
                <planeGeometry args={[11.2, 0.22]} />
              </mesh>
              <mesh position={[0, -0.545, -4.68]} material={mats.geotextile}>
                <planeGeometry args={[11.2, 0.22]} />
              </mesh>
              <mesh position={[5.58, -0.545, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.geotextile}>
                <planeGeometry args={[9.4, 0.22]} />
              </mesh>
              <mesh position={[-5.58, -0.545, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.geotextile}>
                <planeGeometry args={[9.4, 0.22]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 1.3 Perimeter Drainage & Copper Ring Earth (Sindre 0.45..0.72) + Utility/Under-Slab Waste Risers (Jonas 0.45..0.72) */}
            <group name="drainage-pipes">
              <WorkerBuiltElement start={0.45} end={0.72} active={anim1} seatOffset={[0, 0.1, 0]}>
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
                {/* Main Ø400 mm Sandfangkum / Drenskum (Catch Basin & Silt Trap, Byggforsk 514.221 / TEK17 § 13-11!) */}
                <group name="sandfangkum-400" position={[5.58, -0.38, 4.68]}>
                  {/* Corrugated Ø400 mm silt-trap riser barrel */}
                  <mesh material={mats.drainPipe} castShadow>
                    <cylinderGeometry args={[0.2, 0.2, 0.68, 16]} />
                  </mesh>
                  {/* Cast-iron inspection cover ring & lid */}
                  <mesh position={[0, 0.35, 0]} material={mats.stoveIron} castShadow>
                    <cylinderGeometry args={[0.215, 0.22, 0.032, 16]} />
                  </mesh>
                  {/* Inlet connector from SE drainage corner */}
                  <mesh position={[-0.22, -0.17, -0.22]} rotation={[Math.PI / 2, 0, Math.PI / 4]} material={mats.drainPipe}>
                    <cylinderGeometry args={[0.055, 0.055, 0.56, 10]} />
                  </mesh>
                  {/* Outfall storm/drain pipe sloping away from foundation toward municipal line */}
                  <mesh position={[0.45, -0.19, 0.45]} rotation={[Math.PI / 2, 0, Math.PI / 4]} material={mats.radonPipe}>
                    <cylinderGeometry args={[0.055, 0.055, 1.15, 10]} />
                  </mesh>
                </group>
                <group name="nek400-copper-ring-earth">
                  <mesh position={[0, -0.56, 4.02]} material={mats.brass}>
                    <boxGeometry args={[9.92, 0.012, 0.012]} />
                  </mesh>
                  <mesh position={[0, -0.56, -4.02]} material={mats.brass}>
                    <boxGeometry args={[9.92, 0.012, 0.012]} />
                  </mesh>
                  <mesh position={[4.96, -0.56, 0]} material={mats.brass}>
                    <boxGeometry args={[0.012, 0.012, 8.04]} />
                  </mesh>
                  <mesh position={[-4.96, -0.56, 0]} material={mats.brass}>
                    <boxGeometry args={[0.012, 0.012, 8.04]} />
                  </mesh>
                  <mesh position={[-0.35, -0.12, -3.55]} material={mats.brass}>
                    <cylinderGeometry args={[0.008, 0.008, 0.92, 8]} />
                  </mesh>
                </group>
              </WorkerBuiltElement>

              {/* Water Intake Ø32 PEL + NEK 400 Underground Power Intake Ø50 (Rødt trekkerør) & Fiber Duct Ø32 -> Jonas (0.45..0.585) */}
              <WorkerBuiltElement start={0.45} end={0.585} active={anim1} seatOffset={[0, 0.1, 0]}>
                <mesh position={[-2.2, -0.46, -2.5]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.025, 0.025, 4.0, 8]} />
                </mesh>
                {/* NEK 400 Ø50 mm Red Corrugated Underground Power Intake Conduit (Inntakskabel) sweeping up into Teknisk rom fuse box */}
                <mesh position={[-0.35, -0.46, -4.45]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.026, 0.026, 1.85, 8]} />
                </mesh>
                <mesh position={[-0.35, -0.18, -3.53]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.026, 0.026, 0.56, 8]} />
                </mesh>
                {/* Ø32 mm Green Fiber Telecom Conduit alongside power intake into Teknisk rom */}
                <mesh position={[-0.25, -0.46, -4.45]} rotation={[Math.PI / 2, 0, 0]} material={mats.tapeGreen}>
                  <cylinderGeometry args={[0.017, 0.017, 1.85, 8]} />
                </mesh>
                <mesh position={[-0.25, -0.18, -3.53]} material={mats.tapeGreen}>
                  <cylinderGeometry args={[0.017, 0.017, 0.56, 8]} />
                </mesh>
              </WorkerBuiltElement>

              {/* Waste Main Ø110, Under-slab Branch Pipes & Capped Risers -> Jonas (0.585..0.72) */}
              <WorkerBuiltElement start={0.585} end={0.72} active={anim1} seatOffset={[0, 0.1, 0]}>
                <mesh position={[-2.6, -0.46, -2.5]} rotation={[Math.PI / 2, 0, 0]} material={mats.radonPipe}>
                  <cylinderGeometry args={[0.055, 0.055, 4.0, 10]} />
                </mesh>
                <mesh position={[-3.45, -0.48, -2.95]} rotation={[0, 0, Math.PI / 2]} material={mats.radonPipe}>
                  <cylinderGeometry args={[0.038, 0.038, 1.75, 10]} />
                </mesh>
                <mesh position={[-3.45, -0.48, -1.62]} rotation={[0, 0, Math.PI / 2]} material={mats.radonPipe}>
                  <cylinderGeometry args={[0.052, 0.052, 1.75, 10]} />
                </mesh>
                <mesh position={[0.0, -0.48, -3.28]} rotation={[0, 0, Math.PI / 2]} material={mats.radonPipe}>
                  <cylinderGeometry args={[0.038, 0.038, 5.3, 10]} />
                </mesh>
                {step <= 13 &&
                  [
                    { x: -3.75, z: -2.95, r: 0.038 },
                    { x: -4.3, z: -1.62, r: 0.052 },
                    { x: -1.05, z: -2.85, r: 0.038 },
                    { x: 2.65, z: -3.28, r: 0.038 },
                  ].map((up, ui) => (
                    <group key={`oppstikk-${ui}`} position={[up.x, -0.18, up.z]}>
                      <mesh material={mats.radonPipe} castShadow>
                        <cylinderGeometry args={[up.r, up.r, 0.62, 10]} />
                      </mesh>
                      <mesh position={[0, 0.315, 0]} geometry={SHARED_FOUNDATION_GEOMS.riserCap} material={mats.pexRed} />
                    </group>
                  ))}
              </WorkerBuiltElement>
            </group>

            {/* 1.4 Capillary-breaking 200 mm Pukk 16–22 mm spread by Sindre & Jonas */}
            <WorkerBuiltElement start={0.72} end={1.0} active={anim1} seatOffset={[0, -0.1, 0]}>
              <mesh position={[0, -0.55, 0]} material={mats.gravel} receiveShadow castShadow>
                <boxGeometry args={[10.8, 0.2, 9.0]} />
              </mesh>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* ================================================================ */}
      {/* STEG 2: L-element ringmur -> 250 mm EPS -> Radonbrønn -> Sperre  */}
      {/* ================================================================ */}
      {step >= 2 && layers.foundation && (
        <StepGroup stepId={2} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-2-ringmur-eps">
            {/* 2.1 Outer L-element Ringmur placed side-by-side 1:1 with Sindre */}
            <BuildPieceSequence start={0.0} end={0.3} index={0} total={4} active={anim2} dropY={0.14}>
              <mesh position={[0, -0.225, 3.92]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[9.88, 0.45, 0.14]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.3} index={1} total={4} active={anim2} dropY={0.14}>
              <mesh position={[4.87, -0.225, 0]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[0.14, 0.45, 7.7]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.3} index={2} total={4} active={anim2} dropY={0.14}>
              <mesh position={[0, -0.225, -3.92]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[9.88, 0.45, 0.14]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.3} index={3} total={4} active={anim2} dropY={0.14}>
              <mesh position={[-4.87, -0.225, 0]} material={mats.ringmurFront} castShadow receiveShadow>
                <boxGeometry args={[0.14, 0.45, 7.7]} />
              </mesh>
            </BuildPieceSequence>

            {/* 2.2 250 mm EPS Markisolasjon (Sindre 0.30..0.44) + Frost Protection Wings (Sindre 0.44..0.58) */}
            <WorkerBuiltElement start={0.3} end={0.44} active={anim2} seatOffset={[0, 0.1, 0]}>
              <mesh position={[0, -0.26, 0]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[9.15, 0.24, 7.15]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.44} end={0.58} active={anim2} seatOffset={[0, 0.08, 0]}>
              {/* Perimeter Frost Protection Wings (Frostsikringsvinger 60 mm XPS) */}
              <mesh position={[0, -0.43, 4.35]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[9.9, 0.06, 0.72]} />
              </mesh>
              <mesh position={[0, -0.43, -4.35]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[9.9, 0.06, 0.72]} />
              </mesh>
              <mesh position={[5.3, -0.43, 0]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[0.72, 0.06, 7.98]} />
              </mesh>
              <mesh position={[-5.3, -0.43, 0]} material={mats.epsFoam} receiveShadow>
                <boxGeometry args={[0.72, 0.06, 7.98]} />
              </mesh>
              {/* Enlarged Double-Thickness 100 mm Corner Frost-Protection Pads (Hjørneisolasjon ≥ 1,10 m, Byggforsk 521.111!)
                  Counteracts 2D corner heat loss and eliminates cold-corner frost heave! */}
              {[
                [5.35, 4.4],
                [-5.35, 4.4],
                [5.35, -4.4],
                [-5.35, -4.4],
              ].map(([cx, cz], ci) => (
                <mesh key={`frost-corner-${ci}`} position={[cx, -0.415, cz]} material={mats.epsFoam} receiveShadow>
                  <boxGeometry args={[1.08, 0.095, 1.08]} />
                </mesh>
              ))}
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {step >= 2 && layers.membranes && (
        <StepGroup stepId={2} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-2-radon">
            {/* 2.3 Radonbrønn + Ø110 riser installed 1:1 by Håkon (0.58..0.78).
                Byggforsk 520.706 / TEK17 § 13-5: Once roof is built (step >= 9), Ø110 radon exhaust pipe
                MUST pass continuously THROUGH the cold attic wrapped in 50 mm condensation insulation up to the roof cowl — NEVER terminate inside the attic! */}
            <WorkerBuiltElement start={0.58} end={0.78} active={anim2} seatOffset={[0, 0.12, 0]}>
              <mesh position={[-0.85, -0.35, -3.15]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.22, 0.28, 0.24, 16]} />
              </mesh>
              <mesh position={[-0.85, step >= 9 ? 2.24 : step >= 8 ? 1.95 : 0.45, -3.15]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.055, 0.055, step >= 9 ? 5.14 : step >= 8 ? 4.55 : 1.5, 12]} />
              </mesh>
              {/* 50 mm Mineral-Wool Condensation Insulation Sleeve around Radon Exhaust Stack through Cold Loft (Byggforsk 520.706) */}
              {step >= 9 && (
                <mesh position={[-0.85, 4.4, -3.15]} material={mats.insulation}>
                  <cylinderGeometry args={[0.105, 0.105, 0.72, 12]} />
                </mesh>
              )}
            </WorkerBuiltElement>

            {/* 2.4 Blue Radon Membrane unrolled by Sindre (0.58..0.79) + 150 mm Perimeter Upstand inside L-Element Ringmur (Byggforsk 520.706!) + Seam Tape & Pipe Collars (0.79..1.00) */}
            <WorkerBuiltElement start={0.58} end={0.79} active={anim2} unrollAxis="x" origin={[4.59, -0.132, 0]}>
              <mesh position={[0, -0.132, 0]} rotation={[-Math.PI / 2, 0, 0]} material={mats.radonMembrane}>
                <planeGeometry args={[9.56, 7.64]} />
              </mesh>
              {/* Continuous 150 mm vertical radon membrane fold-up sealing slab-to-ringmur shrinkage joint (Byggforsk 520.706 / TEK17 § 13-5!) */}
              <mesh position={[0, -0.067, 3.84]} material={mats.radonMembrane}>
                <planeGeometry args={[9.58, 0.13]} />
              </mesh>
              <mesh position={[0, -0.067, -3.84]} material={mats.radonMembrane}>
                <planeGeometry args={[9.58, 0.13]} />
              </mesh>
              <mesh position={[4.79, -0.067, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.radonMembrane}>
                <planeGeometry args={[7.68, 0.13]} />
              </mesh>
              <mesh position={[-4.79, -0.067, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.radonMembrane}>
                <planeGeometry args={[7.68, 0.13]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.79} end={1.0} active={anim2} seatOffset={[0, 0.04, 0]}>
              {[-2.4, 0, 2.4].map((tx) => (
                <mesh key={`rtape-${tx}`} position={[tx, -0.128, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.07, 0.004, 7.22]} />
                </mesh>
              ))}
              <mesh position={[-0.85, -0.125, -3.15]} material={mats.tapeGreen}>
                <cylinderGeometry args={[0.16, 0.19, 0.018, 16]} />
              </mesh>
              {[
                [-3.75, -2.95],
                [-4.3, -1.62],
                [-1.05, -2.85],
                [2.65, -3.28],
                [-2.2, -2.5],
                [-0.35, -3.53],
                [-0.25, -3.53],
              ].map(([cx, cz], ci) => (
                <mesh
                  key={`rcol-${ci}`}
                  position={[cx, -0.126, cz]}
                  geometry={SHARED_FOUNDATION_GEOMS.radonCollar}
                  material={mats.tapeGreen}
                />
              ))}
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* ================================================================ */}
      {/* STEG 3: Ø12 Kantbjelke -> K131 nett -> PEX sløyfer -> B30 Støp   */}
      {/* ================================================================ */}
      {step >= 3 && layers.foundation && (
        <StepGroup stepId={3} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-3-rebar-pex-slab">
            {/* 3.1 Perimeter Ringmur Rebar tied side-by-side 1:1 with Sindre (0.00..0.28) */}
            <group name="perimeter-rebar">
              <WorkerBuiltElement start={0.0} end={0.095} active={anim3} seatOffset={[0, 0.09, 0]}>
                {[-0.08, -0.22].map((ry, idx) => (
                  <React.Fragment key={`fr-${idx}`}>
                    <mesh position={[0, ry, 3.68]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 9.3, 8]} />
                    </mesh>
                    <mesh position={[0, ry, -3.68]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 9.3, 8]} />
                    </mesh>
                  </React.Fragment>
                ))}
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
              </WorkerBuiltElement>
              <WorkerBuiltElement start={0.095} end={0.19} active={anim3} seatOffset={[0, 0.09, 0]}>
                {[-0.08, -0.22].map((ry, idx) => (
                  <React.Fragment key={`sr-${idx}`}>
                    <mesh position={[4.62, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 7.4, 8]} />
                    </mesh>
                    <mesh position={[-4.62, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.012, 0.012, 7.4, 8]} />
                    </mesh>
                  </React.Fragment>
                ))}
                {/* Ø8 Shear Stirrups along East & West Perimeter Edge Beams (Byggforsk 521.111 / Eurokode 2 — reuses shared GPU geoms!) */}
                {[-3.0, -2.0, -1.0, 0, 1.0, 2.0, 3.0].map((sz) =>
                  [4.62, -4.62].map((sx, si) => (
                    <group key={`stirs-${sz}-${si}`} position={[sx, -0.15, sz]} rotation={[0, Math.PI / 2, 0]}>
                      <mesh position={[0, 0, -0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                      <mesh position={[0, 0, 0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                      <mesh position={[0, 0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                      <mesh position={[0, -0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                    </group>
                  ))
                )}
              </WorkerBuiltElement>
              <WorkerBuiltElement start={0.19} end={0.28} active={anim3} seatOffset={[0, 0.09, 0]}>
                {[
                  [4.62, 3.68, -1, -1],
                  [-4.62, 3.68, 1, -1],
                  [4.62, -3.68, -1, 1],
                  [-4.62, -3.68, 1, 1],
                ].map(([cx, cz, sx, sz], ci) => (
                  <group key={`lbar-${ci}`} position={[cx, -0.1, cz]}>
                    <mesh position={[sx * 0.35, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.014, 0.014, 0.72, 8]} />
                    </mesh>
                    <mesh position={[0, 0, sz * 0.35]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.014, 0.014, 0.72, 8]} />
                    </mesh>
                  </group>
                ))}
              </WorkerBuiltElement>
              {/* Reinforced Center Point Footing Rebar Cage (Punktfundament / Bærende vot under HEB 200 midtsøyle ved X = -0.2, Z = 0 — Byggforsk 521.111 / Eurokode 2!) */}
              <WorkerBuiltElement start={0.19} end={0.28} active={anim3} seatOffset={[0, 0.09, 0]}>
                <group name="center-column-point-footing-rebar" position={[-0.2, -0.19, 0]}>
                  {/* High-density blue XPS 300 load-bearing pad beneath thickened concrete footing */}
                  <mesh position={[0, -0.095, 0]} material={mats.radonMembrane} receiveShadow>
                    <boxGeometry args={[1.08, 0.06, 1.08]} />
                  </mesh>
                  {/* 2×4 Ø12 B500NC bottom crossed reinforcement bars taking concentrated HEB 200 column punching shear */}
                  {[-0.3, -0.1, 0.1, 0.3].map((off, fi) => (
                    <React.Fragment key={`pfr-${fi}`}>
                      <mesh position={[0, -0.035, off]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FOUNDATION_GEOMS.footingBarX} material={mats.rebar} />
                      <mesh position={[off, -0.015, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FOUNDATION_GEOMS.footingBarZ} material={mats.rebar} />
                    </React.Fragment>
                  ))}
                </group>
              </WorkerBuiltElement>
            </group>

            {/* 3.2 K131 Welded Rebar Mesh Grid + Plastic Spacer Chairs laid by Sindre (0.28..0.55) */}
            <WorkerBuiltElement start={0.28} end={0.55} active={anim3} seatOffset={[0, 0.1, 0]}>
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
            </WorkerBuiltElement>

            {/* 3.3 PEX Hydronic Floor Heating Loops laid strip-by-strip with U-turn bends by Håkon (shared GPU geoms!) */}
            <group name="pex-floor-heating">
              {pexLoops.map((seg, idx) => (
                <BuildPieceSequence
                  key={idx}
                  start={0.55}
                  end={0.78}
                  index={idx}
                  total={pexLoops.length}
                  active={anim3}
                  dropY={0.09}
                >
                  <mesh
                    position={seg.pos}
                    geometry={seg.isLong ? SHARED_FOUNDATION_GEOMS.pexRunLong : SHARED_FOUNDATION_GEOMS.pexRunShort}
                    material={mats.pexRed}
                  />
                  {idx < pexLoops.length - 1 &&
                    Math.abs(pexLoops[idx + 1].pos[0] - seg.pos[0]) < 0.6 && (
                      <mesh
                        position={[
                          (seg.pos[0] + pexLoops[idx + 1].pos[0]) / 2,
                          seg.pos[1],
                          seg.pos[2] + (idx % 2 === 0 ? seg.lenZ / 2 : -seg.lenZ / 2),
                        ]}
                        geometry={seg.isLong ? SHARED_FOUNDATION_GEOMS.pexTurnLong : SHARED_FOUNDATION_GEOMS.pexTurnShort}
                        material={mats.pexRed}
                      />
                    )}
                </BuildPieceSequence>
              ))}
              {/* Temporary Hydronic PEX Pressure-Test Manifold & 6-Bar Manometer on Wooden Stake (Step 3 only — TEK17 § 15-5!) */}
              {step === 3 && (
                <BuildPhaseWindow start={0.68} end={0.82} active={anim3} style="rise" distance={0.25}>
                  <group name="pex-pressure-test-rig" position={[-1.95, 0, -2.55]}>
                    {/* Vertical timber test stake */}
                    <mesh position={[0, 0.55, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.07, 1.1, 0.07]} />
                    </mesh>
                    {/* Metallic brass hydronic manifold bar */}
                    <mesh position={[0, 0.88, 0.06]} rotation={[0, 0, Math.PI / 2]} material={mats.brass} castShadow>
                      <cylinderGeometry args={[0.024, 0.024, 0.54, 12]} />
                    </mesh>
                    {/* Rising pressurized red PEX loops & horizontal collector leads connecting directly into slab heating loops */}
                    {[-0.18, -0.06, 0.06, 0.18].map((px, pi) => (
                      <React.Fragment key={`pmr-${pi}`}>
                        <mesh position={[px, 0.42, 0.06]} material={mats.pexRed}>
                          <cylinderGeometry args={[0.012, 0.012, 0.92, 8]} />
                        </mesh>
                        <mesh position={[px, -0.045, 0.11]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexRed}>
                          <cylinderGeometry args={[0.012, 0.012, 0.12, 8]} />
                        </mesh>
                      </React.Fragment>
                    ))}
                    <mesh position={[0, -0.045, 0.16]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
                      <cylinderGeometry args={[0.012, 0.012, 0.44, 8]} />
                    </mesh>
                    {/* 6-Bar Pressure Test Gauge (Manometer) mounted on left end of brass manifold */}
                    <group position={[-0.28, 0.98, 0.06]}>
                      <mesh position={[0, -0.05, 0]} material={mats.brass}>
                        <cylinderGeometry args={[0.01, 0.01, 0.08, 8]} />
                      </mesh>
                      <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel} castShadow>
                        <cylinderGeometry args={[0.052, 0.052, 0.026, 16]} />
                      </mesh>
                      <mesh position={[0, 0, 0.015]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
                        <cylinderGeometry args={[0.044, 0.044, 0.006, 16]} />
                      </mesh>
                      <mesh position={[0.008, 0.008, 0.02]} rotation={[0, 0, -0.75]} material={mats.pexRed}>
                        <boxGeometry args={[0.006, 0.036, 0.004]} />
                      </mesh>
                    </group>
                  </group>
                </BuildPhaseWindow>
              )}
            </group>

            {/* 3.4 Poured 100 mm Concrete Slab B30 + 8 mm Perimeter Foam Expansion Strip (Kantisolasjon, Byggforsk 522.111!) + 250 mm Perimeter Edge Beams + Reinforced Center Column Footing Vot */}
            {showSlab && (
              <BuildPhaseWindow start={0.78} end={1.0} active={anim3} style="rise" distance={0.12}>
                <group name="concrete-slab">
                  {/* Continuous 8 mm compressible perimeter expansion strip (Kantisolasjon) absorbing thermal expansion of heated B30 slab */}
                  <mesh position={[0, -0.04, 3.842]} material={mats.epsFoam}>
                    <boxGeometry args={[9.6, 0.115, 0.012]} />
                  </mesh>
                  <mesh position={[0, -0.04, -3.842]} material={mats.epsFoam}>
                    <boxGeometry args={[9.6, 0.115, 0.012]} />
                  </mesh>
                  <mesh position={[4.792, -0.04, 0]} material={mats.epsFoam}>
                    <boxGeometry args={[0.012, 0.115, 7.68]} />
                  </mesh>
                  <mesh position={[-4.792, -0.04, 0]} material={mats.epsFoam}>
                    <boxGeometry args={[0.012, 0.115, 7.68]} />
                  </mesh>
                  <mesh
                    position={[0, -0.05, 0]}
                    material={concreteOpacity < 1 ? mats.concreteTranslucent : mats.concrete}
                    castShadow
                    receiveShadow
                  >
                    <boxGeometry args={[9.64, 0.1, 7.74]} />
                  </mesh>
                  {/* Thickened 250 mm B30 Concrete Point Footing (Vot) directly beneath HEB 200 center steel column at X = -0.2, Z = 0 */}
                  <mesh
                    position={[-0.2, -0.175, 0]}
                    material={concreteOpacity < 1 ? mats.concreteTranslucent : mats.concrete}
                    receiveShadow
                  >
                    <boxGeometry args={[0.96, 0.15, 0.96]} />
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
