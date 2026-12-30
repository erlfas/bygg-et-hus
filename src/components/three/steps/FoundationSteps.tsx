import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';
import { liveBuildSync } from '../constructionSync';

// Shared GPU geometries for repeated foundation blocks, boards, strips, rebar mesh, spacer chairs, Ø8 stirrups & batter boards
const SHARED_FOUNDATION_GEOMS = {
  // Step 1: Salingsbukker, fiberduk strips, drainage elbows, pukk strips
  batterPost: new THREE.BoxGeometry(0.05, 0.84, 0.05),
  batterBoardX: new THREE.BoxGeometry(0.7, 0.09, 0.025),
  batterBoardZ: new THREE.BoxGeometry(0.025, 0.09, 0.7),
  geoStrip: new THREE.PlaneGeometry(2.96, 9.4),
  geoUpstandFB: new THREE.PlaneGeometry(2.96, 0.22),
  geoUpstandEW: new THREE.PlaneGeometry(9.4, 0.22),
  drainCornerElbow: new THREE.SphereGeometry(0.068, 10, 10),
  riserCap: new THREE.CylinderGeometry(0.058, 0.058, 0.024, 12),
  pukkStrip: new THREE.BoxGeometry(1.8, 0.2, 9.0),
  // Step 2: 28 L-element ringmur blocks, 12 EPS boards, 12 XPS frost boards, 3 radon strips + tapes + collars
  ringmurBlockFB: new THREE.BoxGeometry(1.227, 0.45, 0.14),
  ringmurBlockEW: new THREE.BoxGeometry(0.14, 0.45, 1.275),
  epsBoard: new THREE.BoxGeometry(2.2775, 0.24, 2.3733),
  frostWingFB: new THREE.BoxGeometry(4.94, 0.06, 0.72),
  frostWingEW: new THREE.BoxGeometry(0.72, 0.06, 3.98),
  frostCornerPad: new THREE.BoxGeometry(1.08, 0.095, 1.08),
  radonStrip: new THREE.PlaneGeometry(3.32, 7.64),
  radonUpstandFB: new THREE.PlaneGeometry(3.32, 0.13),
  radonUpstandEW: new THREE.PlaneGeometry(7.68, 0.13),
  radonTape: new THREE.BoxGeometry(0.07, 0.004, 7.22),
  radonCollar: new THREE.CylinderGeometry(0.12, 0.145, 0.016, 14),
  // Step 3: Perimeter rebar stirrups, point-footing bars, K131 mesh mats, chairs, PEX runs, B30 pour strips
  k131MatX: new THREE.BoxGeometry(0.01, 0.01, 3.7),
  k131MatZ: new THREE.BoxGeometry(3.2, 0.01, 0.01),
  rebarChair: new THREE.CylinderGeometry(0.018, 0.032, 0.065, 8),
  stirrupV: new THREE.BoxGeometry(0.01, 0.17, 0.01),
  stirrupH: new THREE.BoxGeometry(0.01, 0.01, 0.16),
  footingBarX: new THREE.CylinderGeometry(0.012, 0.012, 0.86, 8),
  footingBarZ: new THREE.CylinderGeometry(0.012, 0.012, 0.86, 8),
  pexRunLong: new THREE.BoxGeometry(0.024, 0.024, 6.2),
  pexRunShort: new THREE.BoxGeometry(0.024, 0.024, 5.4),
  pexTurnLong: new THREE.BoxGeometry(0.444, 0.024, 0.024),
  pexTurnShort: new THREE.BoxGeometry(0.504, 0.024, 0.024),
  slabPourStrip: new THREE.BoxGeometry(9.64, 0.1, 1.29),
  slabKantisolasjonEW: new THREE.BoxGeometry(0.012, 0.115, 1.28),
  edgeBeamEW: new THREE.BoxGeometry(0.34, 0.25, 1.175),
};

// Precomputed 28 individual ~1.20 m L-element masonry blocks (8 front + 6 east + 8 back + 6 west) with 8 mm vertical joints
const RINGMUR_BLOCKS: { pos: [number, number, number]; isEW: boolean }[] = [
  // 8 along Front (Z = 3.92, West -> East)
  ...Array.from({ length: 8 }, (_, i) => ({
    pos: [Number((-4.94 + (i + 0.5) * 1.235).toFixed(4)), -0.225, 3.92] as [number, number, number],
    isEW: false,
  })),
  // 6 along East (X = 4.87, Front -> Back)
  ...Array.from({ length: 6 }, (_, i) => ({
    pos: [4.87, -0.225, Number((3.85 - (i + 0.5) * (7.7 / 6)).toFixed(4))] as [number, number, number],
    isEW: true,
  })),
  // 8 along Back (Z = -3.92, East -> West)
  ...Array.from({ length: 8 }, (_, i) => ({
    pos: [Number((4.94 - (i + 0.5) * 1.235).toFixed(4)), -0.225, -3.92] as [number, number, number],
    isEW: false,
  })),
  // 6 along West (X = -4.87, Back -> Front)
  ...Array.from({ length: 6 }, (_, i) => ({
    pos: [-4.87, -0.225, Number((-3.85 + (i + 0.5) * (7.7 / 6)).toFixed(4))] as [number, number, number],
    isEW: true,
  })),
];

// Precomputed 12 staggered EPS Markisolasjon boards (4 × 3 grid with 10 mm visible joints)
const EPS_BOARDS: [number, number, number][] = (() => {
  const boards: [number, number, number][] = [];
  const pitchX = 9.15 / 4;
  const pitchZ = 7.15 / 3;
  for (let r = 0; r < 3; r++) {
    const z = Number((-7.15 / 2 + (r + 0.5) * pitchZ).toFixed(4));
    for (let c = 0; c < 4; c++) {
      // Serpentine order across rows for natural staggered worker placement
      const col = r % 2 === 0 ? c : 3 - c;
      const x = Number((-9.15 / 2 + (col + 0.5) * pitchX).toFixed(4));
      boards.push([x, -0.26, z]);
    }
  }
  return boards;
})();

// Precomputed 12 XPS frost protection boards (8 perimeter wing boards + 4 double-thickness corner pads)
const FROST_BOARDS: { pos: [number, number, number]; kind: 'fb' | 'ew' | 'corner' }[] = [
  { pos: [-2.48, -0.43, 4.35], kind: 'fb' },
  { pos: [2.48, -0.43, 4.35], kind: 'fb' },
  { pos: [5.3, -0.43, 2.0], kind: 'ew' },
  { pos: [5.3, -0.43, -2.0], kind: 'ew' },
  { pos: [2.48, -0.43, -4.35], kind: 'fb' },
  { pos: [-2.48, -0.43, -4.35], kind: 'fb' },
  { pos: [-5.3, -0.43, -2.0], kind: 'ew' },
  { pos: [-5.3, -0.43, 2.0], kind: 'ew' },
  { pos: [5.35, -0.415, 4.4], kind: 'corner' },
  { pos: [-5.35, -0.415, 4.4], kind: 'corner' },
  { pos: [5.35, -0.415, -4.4], kind: 'corner' },
  { pos: [-5.35, -0.415, -4.4], kind: 'corner' },
];

// Precomputed 6 overlapping K131 welded rebar mesh mats (3 × 2 grid covering 9.0 × 7.1 m)
const K131_MATS: { cx: number; cz: number }[] = [
  { cx: -2.9, cz: -1.7 },
  { cx: 0, cz: -1.7 },
  { cx: 2.9, cz: -1.7 },
  { cx: 2.9, cz: 1.7 },
  { cx: 0, cz: 1.7 },
  { cx: -2.9, cz: 1.7 },
];
const K131_MAT_WIRE_X = [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35];
const K131_MAT_WIRE_Z = [-1.575, -1.125, -0.675, -0.225, 0.225, 0.675, 1.125, 1.575];

const GEO_STRIP_CENTERS = [-4.12, -1.373, 1.373, 4.12];
const PUKK_STRIP_CENTERS = [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5];
const RADON_STRIP_CENTERS = [-3.12, 0, 3.12];

interface Props {
  step: number;
  mats: HouseMaterialBank;
  layers: LayerVisibility;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
}

const WET_SLAB_WAVE_MAT = new THREE.MeshStandardMaterial({
  color: '#646d78',
  roughness: 0.2,
  metalness: 0.1,
  transparent: true,
  opacity: 0.88,
});

/**
 * Continuous Flowing Wet B30 Concrete Pour Front (Back Z=-3.87 -> Front Z=+3.87) synced 1:1 with the Concrete Pump Truck!
 */
const ContinuousConcreteSlabPour: React.FC<{
  active: boolean;
  slabMat: THREE.Material;
  mats: HouseMaterialBank;
}> = ({ active, slabMat, mats }) => {
  const slabGroupRef = useRef<THREE.Group | null>(null);
  const waveRef = useRef<THREE.Mesh | null>(null);

  useFrame(() => {
    const g = slabGroupRef.current;
    if (!g) return;
    if (!active) {
      g.visible = true;
      g.scale.set(1, 1, 1);
      if (waveRef.current) waveRef.current.visible = false;
      return;
    }
    const p = liveBuildSync.stepProgress;
    if (p <= 0.78) {
      g.visible = false;
      if (waveRef.current) waveRef.current.visible = false;
      return;
    }
    g.visible = true;
    const t = Math.min(1, (p - 0.78) / 0.21);
    const smooth = t * t * (3 - 2 * t);
    g.scale.set(1, 1, Math.max(0.015, smooth));
    if (waveRef.current) {
      waveRef.current.visible = t < 0.985;
      waveRef.current.position.z = -3.87 + smooth * 7.74;
    }
  });

  return (
    <group name="concrete-slab">
      {/* Unrolls continuously from North/Back edge (Z = -3.87) toward South/Front edge (Z = +3.87) */}
      <group ref={slabGroupRef} position={[0, 0, -3.87]}>
        <group position={[0, 0, 3.87]}>
          <mesh position={[0, -0.05, 0]} material={slabMat} castShadow receiveShadow>
            <boxGeometry args={[9.64, 0.1, 7.74]} />
          </mesh>
          {/* Continuous 8 mm compressible perimeter expansion strip (Kantisolasjon, Byggforsk 522.111!) */}
          <mesh position={[0, -0.04, -3.842]} material={mats.epsFoam}>
            <boxGeometry args={[9.6, 0.115, 0.012]} />
          </mesh>
          <mesh position={[0, -0.04, 3.842]} material={mats.epsFoam}>
            <boxGeometry args={[9.6, 0.115, 0.012]} />
          </mesh>
          <mesh position={[4.792, -0.04, 0]} material={mats.epsFoam}>
            <boxGeometry args={[0.012, 0.115, 7.68]} />
          </mesh>
          <mesh position={[-4.792, -0.04, 0]} material={mats.epsFoam}>
            <boxGeometry args={[0.012, 0.115, 7.68]} />
          </mesh>
          {/* 250 mm Perimeter Edge Beams */}
          <mesh position={[0, -0.22, -3.68]} material={mats.concrete} receiveShadow>
            <boxGeometry args={[9.58, 0.25, 0.34]} />
          </mesh>
          <mesh position={[0, -0.22, 3.68]} material={mats.concrete} receiveShadow>
            <boxGeometry args={[9.58, 0.25, 0.34]} />
          </mesh>
          <mesh position={[4.62, -0.22, 0]} material={mats.concrete} receiveShadow>
            <boxGeometry args={[0.34, 0.25, 7.05]} />
          </mesh>
          <mesh position={[-4.62, -0.22, 0]} material={mats.concrete} receiveShadow>
            <boxGeometry args={[0.34, 0.25, 7.05]} />
          </mesh>
          {/* Thickened 250 mm B30 Concrete Point Footing (Vot) directly beneath HEB 200 center steel column */}
          <mesh position={[-0.2, -0.175, 0]} material={slabMat} receiveShadow>
            <boxGeometry args={[0.96, 0.15, 0.96]} />
          </mesh>
        </group>
      </group>
      {/* Glossy wet advancing concrete wave front rolling over rebar & PEX pipes during active pour */}
      <mesh ref={waveRef} position={[0, -0.025, -3.87]} rotation={[0, 0, Math.PI / 2]} material={WET_SLAB_WAVE_MAT} visible={false}>
        <cylinderGeometry args={[0.055, 0.055, 9.56, 12]} />
      </mesh>
    </group>
  );
};

export const FoundationSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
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
            {/* 1.1 Excavated site bed (visible from 0.0) + Norwegian Salingsbukker & Orange String Lines built one-by-one */}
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
                  <BuildPieceSequence key={`sb-${i}`} start={0.0} end={0.14} index={i} total={4} active={anim1} dropY={0.12}>
                    <group position={[bx, -0.66, bz]}>
                      <mesh position={[0, 0.42, 0]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />
                      <mesh position={[sx * -0.55, 0.42, 0]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />
                      <mesh position={[0, 0.42, sz * -0.55]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />
                      <mesh position={[sx * -0.28, 0.72, 0]} geometry={SHARED_FOUNDATION_GEOMS.batterBoardX} material={mats.spruceWood} castShadow />
                      <mesh position={[0, 0.72, sz * -0.28]} geometry={SHARED_FOUNDATION_GEOMS.batterBoardZ} material={mats.spruceWood} castShadow />
                    </group>
                  </BuildPieceSequence>
                ))}
                {/* Taut orange mason's string lines showing exact ringmur footprint — stretched one-by-one */}
                <BuildPieceSequence start={0.14} end={0.2} index={0} total={4} active={anim1} dropY={0.05}>
                  <mesh position={[0, 0.06, 3.92]} material={mats.radonPipe}>
                    <boxGeometry args={[11.5, 0.008, 0.008]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.14} end={0.2} index={1} total={4} active={anim1} dropY={0.05}>
                  <mesh position={[0, 0.06, -3.92]} material={mats.radonPipe}>
                    <boxGeometry args={[11.5, 0.008, 0.008]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.14} end={0.2} index={2} total={4} active={anim1} dropY={0.05}>
                  <mesh position={[4.87, 0.06, 0]} material={mats.radonPipe}>
                    <boxGeometry args={[0.008, 0.008, 9.5]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.14} end={0.2} index={3} total={4} active={anim1} dropY={0.05}>
                  <mesh position={[-4.87, 0.06, 0]} material={mats.radonPipe}>
                    <boxGeometry args={[0.008, 0.008, 9.5]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            )}

            {/* 1.2 Geotextile / Fiberduk (klasse N2/N3) laid in 4 overlapping strips West -> East + 220 mm perimeter side-wall upstands (Byggforsk 514.221!) */}
            {GEO_STRIP_CENTERS.map((gx, i) => (
              <BuildPieceSequence key={`geo-strip-${i}`} start={0.2} end={0.45} index={i} total={4} active={anim1} dropY={0.04}>
                <mesh
                  position={[gx, -0.655 + i * 0.0015, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  geometry={SHARED_FOUNDATION_GEOMS.geoStrip}
                  material={mats.geotextile}
                  receiveShadow
                />
                <mesh position={[gx, -0.545, 4.68]} geometry={SHARED_FOUNDATION_GEOMS.geoUpstandFB} material={mats.geotextile} />
                <mesh position={[gx, -0.545, -4.68]} geometry={SHARED_FOUNDATION_GEOMS.geoUpstandFB} material={mats.geotextile} />
                {i === 0 && (
                  <mesh
                    position={[-5.58, -0.545, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_FOUNDATION_GEOMS.geoUpstandEW}
                    material={mats.geotextile}
                  />
                )}
                {i === 3 && (
                  <mesh
                    position={[5.58, -0.545, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_FOUNDATION_GEOMS.geoUpstandEW}
                    material={mats.geotextile}
                  />
                )}
              </BuildPieceSequence>
            ))}

            {/* 1.3 Perimeter Drainage & Copper Ring Earth in 8 sequential pieces (Sindre 0.45..0.72) + Utility/Under-Slab Waste Risers (Jonas 0.45..0.72) */}
            <group name="drainage-pipes">
              {/* Piece 0: Front Ø110 drainage pipe */}
              <BuildPieceSequence start={0.45} end={0.72} index={0} total={8} active={anim1} dropY={0.08}>
                <mesh position={[0, -0.55, 4.28]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 10.4, 12]} />
                </mesh>
              </BuildPieceSequence>
              {/* Piece 1: East Ø110 drainage pipe + NE corner elbow */}
              <BuildPieceSequence start={0.45} end={0.72} index={1} total={8} active={anim1} dropY={0.08}>
                <mesh position={[5.18, -0.55, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 8.6, 12]} />
                </mesh>
                <mesh
                  position={[5.18, -0.55, -4.28]}
                  geometry={SHARED_FOUNDATION_GEOMS.drainCornerElbow}
                  material={mats.drainPipe}
                  castShadow
                />
              </BuildPieceSequence>
              {/* Piece 2: Back Ø110 drainage pipe */}
              <BuildPieceSequence start={0.45} end={0.72} index={2} total={8} active={anim1} dropY={0.08}>
                <mesh position={[0, -0.55, -4.28]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 10.4, 12]} />
                </mesh>
              </BuildPieceSequence>
              {/* Piece 3: West Ø110 drainage pipe + SW corner elbow */}
              <BuildPieceSequence start={0.45} end={0.72} index={3} total={8} active={anim1} dropY={0.08}>
                <mesh position={[-5.18, -0.55, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 8.6, 12]} />
                </mesh>
                <mesh
                  position={[-5.18, -0.55, 4.28]}
                  geometry={SHARED_FOUNDATION_GEOMS.drainCornerElbow}
                  material={mats.drainPipe}
                  castShadow
                />
              </BuildPieceSequence>
              {/* Piece 4: Spylekum #1 (SE) */}
              <BuildPieceSequence start={0.45} end={0.72} index={4} total={8} active={anim1} dropY={0.08}>
                <group position={[5.18, -0.34, 4.28]}>
                  <mesh material={mats.drainPipe} castShadow>
                    <cylinderGeometry args={[0.1, 0.1, 0.48, 14]} />
                  </mesh>
                  <mesh position={[0, 0.25, 0]} material={mats.tapeGreen} castShadow>
                    <cylinderGeometry args={[0.112, 0.112, 0.028, 14]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
              {/* Piece 5: Spylekum #2 (NW) */}
              <BuildPieceSequence start={0.45} end={0.72} index={5} total={8} active={anim1} dropY={0.08}>
                <group position={[-5.18, -0.34, -4.28]}>
                  <mesh material={mats.drainPipe} castShadow>
                    <cylinderGeometry args={[0.1, 0.1, 0.48, 14]} />
                  </mesh>
                  <mesh position={[0, 0.25, 0]} material={mats.tapeGreen} castShadow>
                    <cylinderGeometry args={[0.112, 0.112, 0.028, 14]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
              {/* Piece 6: Main Ø400 mm Sandfangkum / Drenskum (Catch Basin & Silt Trap, Byggforsk 514.221 / TEK17 § 13-11!) */}
              <BuildPieceSequence start={0.45} end={0.72} index={6} total={8} active={anim1} dropY={0.08}>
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
              </BuildPieceSequence>
              {/* Piece 7: NEK 400 Copper Ring Earth */}
              <BuildPieceSequence start={0.45} end={0.72} index={7} total={8} active={anim1} dropY={0.08}>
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
              </BuildPieceSequence>

              {/* Water Intake Ø32 PEL + Exterior Main Stop-Valve Spindle (Bakkekran m/støpejernslokk, Byggforsk 514.221!) + NEK 400 Underground Power Intake Ø50 & Fiber Duct Ø32 -> Jonas (0.45..0.585) */}
              <WorkerBuiltElement start={0.45} end={0.585} active={anim1} seatOffset={[0, 0.1, 0]}>
                <mesh position={[-2.2, -0.46, -2.5]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.025, 0.025, 4.0, 8]} />
                </mesh>
                {/* Exterior municipal water shutoff valve spindle & cast-iron surface box (Bakkekran) */}
                <group name="exterior-water-bakkekran" position={[-2.2, -0.44, -4.45]}>
                  <mesh position={[0, 0.02, 0]} material={mats.pexBlue}>
                    <cylinderGeometry args={[0.042, 0.048, 0.24, 10]} />
                  </mesh>
                  <mesh position={[0, 0.145, 0]} material={mats.stoveIron} castShadow>
                    <cylinderGeometry args={[0.072, 0.078, 0.028, 12]} />
                  </mesh>
                </group>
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

            {/* 1.4 Capillary-breaking 200 mm Pukk 16–22 mm spread & leveled in 6 sequential strips along X */}
            {PUKK_STRIP_CENTERS.map((px, i) => (
              <BuildPieceSequence key={`pukk-strip-${i}`} start={0.72} end={1.0} index={i} total={6} active={anim1} dropY={0.06}>
                <mesh
                  position={[px, -0.55, 0]}
                  geometry={SHARED_FOUNDATION_GEOMS.pukkStrip}
                  material={mats.gravel}
                  receiveShadow
                  castShadow
                />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================ */}
      {/* STEG 2: L-element ringmur -> 250 mm EPS -> Radonbrønn -> Sperre  */}
      {/* ================================================================ */}
      {step >= 2 && layers.foundation && (
        <StepGroup stepId={2} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-2-ringmur-eps">
            {/* 2.1 Outer L-element Ringmur placed block-by-block (28 ~1.20 m blocks with 8 mm visible joints) */}
            {RINGMUR_BLOCKS.map((blk, i) => (
              <BuildPieceSequence key={`rm-blk-${i}`} start={0.0} end={0.3} index={i} total={28} active={anim2} dropY={0.1}>
                <mesh
                  position={blk.pos}
                  geometry={blk.isEW ? SHARED_FOUNDATION_GEOMS.ringmurBlockEW : SHARED_FOUNDATION_GEOMS.ringmurBlockFB}
                  material={mats.ringmurFront}
                  castShadow
                  receiveShadow
                />
              </BuildPieceSequence>
            ))}

            {/* 2.2 250 mm EPS Markisolasjon laid board-by-board (12 staggered boards, 4×3 grid with 10 mm joints) */}
            {EPS_BOARDS.map((pos, i) => (
              <BuildPieceSequence key={`eps-brd-${i}`} start={0.3} end={0.44} index={i} total={12} active={anim2} dropY={0.08}>
                <mesh position={pos} geometry={SHARED_FOUNDATION_GEOMS.epsBoard} material={mats.epsFoam} receiveShadow />
              </BuildPieceSequence>
            ))}

            {/* Perimeter Frost Protection Wings (60 mm XPS) & Enlarged Double-Thickness 100 mm Corner Pads (Byggforsk 521.111!) — 12 individual XPS boards */}
            {FROST_BOARDS.map((fb, i) => (
              <BuildPieceSequence key={`frost-brd-${i}`} start={0.44} end={0.58} index={i} total={12} active={anim2} dropY={0.06}>
                <mesh
                  position={fb.pos}
                  geometry={
                    fb.kind === 'corner'
                      ? SHARED_FOUNDATION_GEOMS.frostCornerPad
                      : fb.kind === 'ew'
                        ? SHARED_FOUNDATION_GEOMS.frostWingEW
                        : SHARED_FOUNDATION_GEOMS.frostWingFB
                  }
                  material={mats.epsFoam}
                  receiveShadow
                />
              </BuildPieceSequence>
            ))}

            {/* 2.2B Exterior HDPE Dimpled Foundation Membrane (Knotteplast / Grunnmursplate) & Sloped Top Cap Strip (Topplist) around Ringmur (Byggforsk 514.221 / 521.111!) */}
            {(
              [
                { pos: [0, -0.235, 3.998] as [number, number, number], size: [9.92, 0.42, 0.014] as [number, number, number], capPos: [0, -0.02, 4.006] as [number, number, number], capSize: [9.94, 0.022, 0.028] as [number, number, number] },
                { pos: [4.948, -0.235, 0] as [number, number, number], size: [0.014, 0.42, 7.98] as [number, number, number], capPos: [4.956, -0.02, 0] as [number, number, number], capSize: [0.028, 0.022, 8.0] as [number, number, number] },
                { pos: [0, -0.235, -3.998] as [number, number, number], size: [9.92, 0.42, 0.014] as [number, number, number], capPos: [0, -0.02, -4.006] as [number, number, number], capSize: [9.94, 0.022, 0.028] as [number, number, number] },
                { pos: [-4.948, -0.235, 0] as [number, number, number], size: [0.014, 0.42, 7.98] as [number, number, number], capPos: [-4.956, -0.02, 0] as [number, number, number], capSize: [0.028, 0.022, 8.0] as [number, number, number] },
              ]
            ).map((kp, ki) => (
              <BuildPieceSequence key={`knotteplast-${ki}`} start={0.28} end={0.38} index={ki} total={4} active={anim2} dropY={0.05}>
                <mesh position={kp.pos} material={mats.drainPipe} receiveShadow>
                  <boxGeometry args={kp.size} />
                </mesh>
                <mesh position={kp.capPos} material={mats.roofMetal}>
                  <boxGeometry args={kp.capSize} />
                </mesh>
              </BuildPieceSequence>
            ))}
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

            {/* 2.4 Blue Radon Membrane laid in 3 overlapping strips along X + 150 mm Perimeter Upstand (Byggforsk 520.706 / TEK17 § 13-5!) */}
            {RADON_STRIP_CENTERS.map((rx, i) => (
              <BuildPieceSequence key={`radon-strip-${i}`} start={0.58} end={0.79} index={i} total={3} active={anim2} dropY={0.03}>
                <mesh
                  position={[rx, -0.132 + i * 0.0012, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  geometry={SHARED_FOUNDATION_GEOMS.radonStrip}
                  material={mats.radonMembrane}
                />
                {/* Continuous 150 mm vertical radon membrane fold-up sealing slab-to-ringmur shrinkage joint */}
                <mesh position={[rx, -0.067, 3.84]} geometry={SHARED_FOUNDATION_GEOMS.radonUpstandFB} material={mats.radonMembrane} />
                <mesh position={[rx, -0.067, -3.84]} geometry={SHARED_FOUNDATION_GEOMS.radonUpstandFB} material={mats.radonMembrane} />
                {i === 0 && (
                  <mesh
                    position={[-4.79, -0.067, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_FOUNDATION_GEOMS.radonUpstandEW}
                    material={mats.radonMembrane}
                  />
                )}
                {i === 2 && (
                  <mesh
                    position={[4.79, -0.067, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_FOUNDATION_GEOMS.radonUpstandEW}
                    material={mats.radonMembrane}
                  />
                )}
              </BuildPieceSequence>
            ))}

            {/* 3 Green Seam Tapes + 8 Pipe Collars installed individually (11 sequential pieces, 0.79..1.00) */}
            {[-2.4, 0, 2.4].map((tx, ti) => (
              <BuildPieceSequence key={`rtape-${ti}`} start={0.79} end={1.0} index={ti} total={11} active={anim2} dropY={0.04}>
                <mesh position={[tx, -0.128, 0]} geometry={SHARED_FOUNDATION_GEOMS.radonTape} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.79} end={1.0} index={3} total={11} active={anim2} dropY={0.04}>
              <mesh position={[-0.85, -0.125, -3.15]} material={mats.tapeGreen}>
                <cylinderGeometry args={[0.16, 0.19, 0.018, 16]} />
              </mesh>
            </BuildPieceSequence>
            {[
              [-3.75, -2.95],
              [-4.3, -1.62],
              [-1.05, -2.85],
              [2.65, -3.28],
              [-2.2, -2.5],
              [-0.35, -3.53],
              [-0.25, -3.53],
            ].map(([cx, cz], ci) => (
              <BuildPieceSequence key={`rcol-${ci}`} start={0.79} end={1.0} index={4 + ci} total={11} active={anim2} dropY={0.04}>
                <mesh position={[cx, -0.126, cz]} geometry={SHARED_FOUNDATION_GEOMS.radonCollar} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================ */}
      {/* STEG 3: Ø12 Kantbjelke -> K131 nett -> PEX sløyfer -> B30 Støp   */}
      {/* ================================================================ */}
      {step >= 3 && layers.foundation && (
        <StepGroup stepId={3} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-3-rebar-pex-slab">
            {/* 3.1 Perimeter Ringmur Rebar, Stirrups, L-Corner Bars & Center Point Footing in 8 sequential segments (0.00..0.28) */}
            <group name="perimeter-rebar">
              {/* Segment 0: Front Ø12 edge bars + Ø8 stirrups */}
              <BuildPieceSequence start={0.0} end={0.28} index={0} total={8} active={anim3} dropY={0.08}>
                {[-0.08, -0.22].map((ry, idx) => (
                  <mesh key={`fr-f-${idx}`} position={[0, ry, 3.68]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                    <cylinderGeometry args={[0.012, 0.012, 9.3, 8]} />
                  </mesh>
                ))}
                {[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((sx) => (
                  <group key={`stir-f-${sx}`} position={[sx, -0.15, 3.68]}>
                    <mesh position={[0, 0, -0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0, 0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                    <mesh position={[0, -0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                  </group>
                ))}
              </BuildPieceSequence>
              {/* Segment 1: East Ø12 edge bars + Ø8 stirrups */}
              <BuildPieceSequence start={0.0} end={0.28} index={1} total={8} active={anim3} dropY={0.08}>
                {[-0.08, -0.22].map((ry, idx) => (
                  <mesh key={`sr-e-${idx}`} position={[4.62, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                    <cylinderGeometry args={[0.012, 0.012, 7.4, 8]} />
                  </mesh>
                ))}
                {[-3.0, -2.0, -1.0, 0, 1.0, 2.0, 3.0].map((sz) => (
                  <group key={`stirs-e-${sz}`} position={[4.62, -0.15, sz]} rotation={[0, Math.PI / 2, 0]}>
                    <mesh position={[0, 0, -0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0, 0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                    <mesh position={[0, -0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                  </group>
                ))}
              </BuildPieceSequence>
              {/* Segment 2: Back Ø12 edge bars + Ø8 stirrups */}
              <BuildPieceSequence start={0.0} end={0.28} index={2} total={8} active={anim3} dropY={0.08}>
                {[-0.08, -0.22].map((ry, idx) => (
                  <mesh key={`fr-b-${idx}`} position={[0, ry, -3.68]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                    <cylinderGeometry args={[0.012, 0.012, 9.3, 8]} />
                  </mesh>
                ))}
                {[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map((sx) => (
                  <group key={`stir-b-${sx}`} position={[sx, -0.15, -3.68]}>
                    <mesh position={[0, 0, -0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0, 0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                    <mesh position={[0, -0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                  </group>
                ))}
              </BuildPieceSequence>
              {/* Segment 3: West Ø12 edge bars + Ø8 stirrups */}
              <BuildPieceSequence start={0.0} end={0.28} index={3} total={8} active={anim3} dropY={0.08}>
                {[-0.08, -0.22].map((ry, idx) => (
                  <mesh key={`sr-w-${idx}`} position={[-4.62, ry, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                    <cylinderGeometry args={[0.012, 0.012, 7.4, 8]} />
                  </mesh>
                ))}
                {[-3.0, -2.0, -1.0, 0, 1.0, 2.0, 3.0].map((sz) => (
                  <group key={`stirs-w-${sz}`} position={[-4.62, -0.15, sz]} rotation={[0, Math.PI / 2, 0]}>
                    <mesh position={[0, 0, -0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0, 0.075]} geometry={SHARED_FOUNDATION_GEOMS.stirrupV} material={mats.rebar} />
                    <mesh position={[0, 0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                    <mesh position={[0, -0.08, 0]} geometry={SHARED_FOUNDATION_GEOMS.stirrupH} material={mats.rebar} />
                  </group>
                ))}
              </BuildPieceSequence>
              {/* Segment 4: Front L-corner bars (SE & SW) */}
              <BuildPieceSequence start={0.0} end={0.28} index={4} total={8} active={anim3} dropY={0.08}>
                {[
                  [4.62, 3.68, -1, -1],
                  [-4.62, 3.68, 1, -1],
                ].map(([cx, cz, sx, sz], ci) => (
                  <group key={`lbar-f-${ci}`} position={[cx, -0.1, cz]}>
                    <mesh position={[sx * 0.35, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.014, 0.014, 0.72, 8]} />
                    </mesh>
                    <mesh position={[0, 0, sz * 0.35]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.014, 0.014, 0.72, 8]} />
                    </mesh>
                  </group>
                ))}
              </BuildPieceSequence>
              {/* Segment 5: Back L-corner bars (NE & NW) */}
              <BuildPieceSequence start={0.0} end={0.28} index={5} total={8} active={anim3} dropY={0.08}>
                {[
                  [4.62, -3.68, -1, 1],
                  [-4.62, -3.68, 1, 1],
                ].map(([cx, cz, sx, sz], ci) => (
                  <group key={`lbar-b-${ci}`} position={[cx, -0.1, cz]}>
                    <mesh position={[sx * 0.35, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
                      <cylinderGeometry args={[0.014, 0.014, 0.72, 8]} />
                    </mesh>
                    <mesh position={[0, 0, sz * 0.35]} rotation={[Math.PI / 2, 0, 0]} material={mats.rebar}>
                      <cylinderGeometry args={[0.014, 0.014, 0.72, 8]} />
                    </mesh>
                  </group>
                ))}
              </BuildPieceSequence>
              {/* Segment 6: High-density blue XPS 300 load-bearing pad beneath center column footing (X = -0.2, Z = 0) */}
              <BuildPieceSequence start={0.0} end={0.28} index={6} total={8} active={anim3} dropY={0.08}>
                <mesh position={[-0.2, -0.285, 0]} material={mats.radonMembrane} receiveShadow>
                  <boxGeometry args={[1.08, 0.06, 1.08]} />
                </mesh>
              </BuildPieceSequence>
              {/* Segment 7: Reinforced Center Point Footing Rebar Cage (2×4 Ø12 B500NC under HEB 200 midtsøyle — Byggforsk 521.111 / Eurokode 2!) */}
              <BuildPieceSequence start={0.0} end={0.28} index={7} total={8} active={anim3} dropY={0.08}>
                <group name="center-column-point-footing-rebar" position={[-0.2, -0.19, 0]}>
                  {[-0.3, -0.1, 0.1, 0.3].map((off, fi) => (
                    <React.Fragment key={`pfr-${fi}`}>
                      <mesh position={[0, -0.035, off]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_FOUNDATION_GEOMS.footingBarX} material={mats.rebar} />
                      <mesh position={[off, -0.015, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_FOUNDATION_GEOMS.footingBarZ} material={mats.rebar} />
                    </React.Fragment>
                  ))}
                </group>
              </BuildPieceSequence>
            </group>

            {/* 3.2 K131 Welded Rebar Mesh Grid laid mat-by-mat (6 overlapping mats, 3×2 grid, each with spacer chairs underneath) */}
            {K131_MATS.map((mat, mi) => (
              <BuildPieceSequence key={`k131-mat-${mi}`} start={0.28} end={0.55} index={mi} total={6} active={anim3} dropY={0.08}>
                <group position={[mat.cx, mi * 0.001, mat.cz]}>
                  {K131_MAT_WIRE_X.map((wx) => (
                    <mesh key={`mwx-${wx}`} position={[wx, -0.06, 0]} geometry={SHARED_FOUNDATION_GEOMS.k131MatX} material={mats.rebar} />
                  ))}
                  {K131_MAT_WIRE_Z.map((wz) => (
                    <mesh key={`mwz-${wz}`} position={[0, -0.056, wz]} geometry={SHARED_FOUNDATION_GEOMS.k131MatZ} material={mats.rebar} />
                  ))}
                  {[-1.0, 1.0].map((cx) =>
                    [-1.1, 1.1].map((cz) => (
                      <mesh key={`chair-${cx}-${cz}`} position={[cx, -0.095, cz]} geometry={SHARED_FOUNDATION_GEOMS.rebarChair} material={mats.drainPipe} />
                    ))
                  )}
                </group>
              </BuildPieceSequence>
            ))}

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
                <WorkerBuiltElement start={0.72} end={0.78} active={anim3}>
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
                </WorkerBuiltElement>
              )}
            </group>

            {/* 3.4 Poured 100 mm Concrete Slab B30 flowing continuously from Back (Z=-3.87) to Front (Z=+3.87) synced with Concrete Pump Truck! */}
            {showSlab && (
              <ContinuousConcreteSlabPour
                active={anim3}
                slabMat={concreteOpacity < 1 ? mats.concreteTranslucent : mats.concrete}
                mats={mats}
              />
            )}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
