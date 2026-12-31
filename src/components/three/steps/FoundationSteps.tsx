import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';
import { liveBuildSync } from '../constructionSync';
import {
  createDeformableConcreteSlabGeometry,
  createWetPourConcreteMaterial,
  getStep3PourProgressU,
  updateDeformableConcreteSlabGeometry,
} from '../concretePourPhysics';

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
  // Step 2: 28 L-element ringmur blocks, 100 mm bunnisolasjon, 2-layer EPS (200 mm + 50 mm), 12 XPS frost boards, 3 radon strips + tapes + collars
  ringmurBlockFB: new THREE.BoxGeometry(1.227, 0.45, 0.14),
  ringmurBlockEW: new THREE.BoxGeometry(0.14, 0.45, 1.275),
  epsBottomBoard: new THREE.BoxGeometry(2.22, 0.1, 2.33),
  epsLayer1Board: new THREE.BoxGeometry(2.22, 0.2, 2.33),
  epsLayer2Board: new THREE.BoxGeometry(2.22, 0.047, 2.33),
  frostWingFB: new THREE.BoxGeometry(4.94, 0.06, 0.72),
  frostWingEW: new THREE.BoxGeometry(0.72, 0.06, 3.98),
  frostCornerPad: new THREE.BoxGeometry(1.08, 0.095, 1.08),
  radonStrip: new THREE.PlaneGeometry(3.32, 7.64),
  radonUpstandFB: new THREE.PlaneGeometry(3.32, 0.14),
  radonUpstandEW: new THREE.PlaneGeometry(7.68, 0.14),
  radonTape: new THREE.BoxGeometry(0.07, 0.004, 7.22),
  radonCollar: new THREE.CylinderGeometry(0.12, 0.145, 0.016, 14),
  // Step 3: Perimeter rebar stirrups, point-footing bars, K131 mesh mats, chairs, PEX runs, B30 pour strips
  k131MatX: new THREE.BoxGeometry(0.01, 0.01, 3.7),
  k131MatZ: new THREE.BoxGeometry(3.2, 0.01, 0.01),
  rebarChair: new THREE.CylinderGeometry(0.018, 0.032, 0.04, 8),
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

// Precomputed 12 staggered EPS Markisolasjon boards (4 × 3 grid inside edge beams, 0 mm air gaps!)
// Layer 0 (100 mm bunnisolasjon, Y = -0.45..-0.35), Layer 1 (200 mm EPS, Y = -0.35..-0.15), Layer 2 (50 mm EPS over radon, Y = -0.147..-0.10)
const buildEpsGrid = (y: number, staggerOffset: boolean): [number, number, number][] => {
  const boards: [number, number, number][] = [];
  const pitchX = 8.92 / 4;
  const pitchZ = 7.02 / 3;
  for (let r = 0; r < 3; r++) {
    const z = Number((-7.02 / 2 + (r + 0.5) * pitchZ).toFixed(4));
    for (let c = 0; c < 4; c++) {
      // Serpentine order across rows; staggerOffset reverses serpentine phase for authentic forband
      const reverse = staggerOffset ? r % 2 === 0 : r % 2 === 1;
      const col = reverse ? 3 - c : c;
      const x = Number((-8.92 / 2 + (col + 0.5) * pitchX).toFixed(4));
      boards.push([x, y, z]);
    }
  }
  return boards;
};
const EPS_BOTTOM_BOARDS = buildEpsGrid(-0.4, false);
const EPS_LAYER1_BOARDS = buildEpsGrid(-0.25, true);
const EPS_LAYER2_BOARDS = buildEpsGrid(-0.1235, false);

// 100 mm Perimeter Bunnisolasjon directly under kantbjelken (8 realistic <= 4.8 m EPS strips resting flush on pukk!)
const EDGE_BEAM_BUNNISOLASJON: { pos: [number, number, number]; size: [number, number, number] }[] = [
  { pos: [-2.4, -0.4, 3.68], size: [4.8, 0.1, 0.34] },
  { pos: [2.4, -0.4, 3.68], size: [4.8, 0.1, 0.34] },
  { pos: [4.62, -0.4, 1.755], size: [0.34, 0.1, 3.51] },
  { pos: [4.62, -0.4, -1.755], size: [0.34, 0.1, 3.51] },
  { pos: [2.4, -0.4, -3.68], size: [4.8, 0.1, 0.34] },
  { pos: [-2.4, -0.4, -3.68], size: [4.8, 0.1, 0.34] },
  { pos: [-4.62, -0.4, -1.755], size: [0.34, 0.1, 3.51] },
  { pos: [-4.62, -0.4, 1.755], size: [0.34, 0.1, 3.51] },
];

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

const CARDBOARD_CORE_MAT = new THREE.MeshStandardMaterial({ color: '#9c7853', roughness: 0.88 });

/**
 * Physically realistic Geotextile / Fiberduk (klasse N2/N3, Byggforsk 514.221) unrolling:
 * 4 overlapping 2.96 m strips unrolled slowly ONE-BY-ONE from North (Z = -4.7) -> South (Z = +4.7),
 * with a live rotating 3D cylindrical fabric roll that physically shrinks in diameter down to its cardboard core
 * as it rolls across the dirt bed, followed by folding up the 220 mm perimeter side-wall upstands!
 */
const RealisticGeotextileUnroll: React.FC<{
  start: number;
  end: number;
  active: boolean;
  mats: HouseMaterialBank;
}> = ({ start, end, active, mats }) => {
  const sheetRefs = useRef<(THREE.Mesh | null)[]>([]);
  const upstandRefs = useRef<(THREE.Group | null)[]>([]);
  const rollGroupRef = useRef<THREE.Group | null>(null);
  const rollFabricRef = useRef<THREE.Mesh | null>(null);
  const rollCoreRef = useRef<THREE.Mesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);

  const stripLen = 9.4;
  const startZ = -stripLen / 2;

  useFrame(() => {
    if (!active) {
      if (wasActiveRef.current) {
        GEO_STRIP_CENTERS.forEach((gx, i) => {
          const sh = sheetRefs.current[i];
          if (sh) {
            sh.visible = true;
            sh.position.set(gx, -0.655 + i * 0.0015, 0);
            sh.scale.set(1, 1, 1);
          }
          const up = upstandRefs.current[i];
          if (up) up.visible = true;
        });
        if (rollGroupRef.current) rollGroupRef.current.visible = false;
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const span = Math.max(0.01, end - start);
    const perStrip = span / GEO_STRIP_CENTERS.length;
    let activeRollShown = false;

    for (let i = 0; i < GEO_STRIP_CENTERS.length; i++) {
      const gx = GEO_STRIP_CENTERS[i];
      const sStart = start + i * perStrip;
      const f = THREE.MathUtils.clamp((p - sStart) / perStrip, 0, 1);
      const sh = sheetRefs.current[i];
      const up = upstandRefs.current[i];

      if (sh) {
        if (f <= 0.002) {
          sh.visible = false;
        } else {
          sh.visible = true;
          const lenNow = Math.max(0.02, f * stripLen);
          sh.position.set(gx, -0.655 + i * 0.0015, startZ + lenNow / 2);
          // PlaneGeometry(2.96, 9.4) rotated -PI/2 around X -> local Y maps to world -Z!
          sh.scale.set(1, Math.max(0.002, f), 1);
        }
      }
      if (up) {
        up.visible = f >= 0.96;
      }

      if (f > 0.005 && f < 0.992 && rollGroupRef.current && rollFabricRef.current && rollCoreRef.current) {
        activeRollShown = true;
        const radius = 0.045 + (1 - f) * 0.115; // Shrinks from Ø 32 cm full roll -> Ø 9 cm core!
        const rollZ = startZ + f * stripLen;
        const spinAngle = (f * stripLen) / 0.11;
        rollGroupRef.current.visible = true;
        rollGroupRef.current.position.set(gx, -0.655 + i * 0.0015 + radius, rollZ);
        rollGroupRef.current.rotation.set(spinAngle, 0, 0);
        const fabricScale = radius / 0.16;
        rollFabricRef.current.scale.set(fabricScale, 1, fabricScale);
      }
    }

    if (!activeRollShown && rollGroupRef.current) {
      rollGroupRef.current.visible = false;
    }
  });

  return (
    <group name="realistic-geotextile-unroll">
      {GEO_STRIP_CENTERS.map((gx, i) => (
        <React.Fragment key={`geo-strip-${i}`}>
          <mesh
            ref={(el) => {
              sheetRefs.current[i] = el;
            }}
            position={[gx, -0.655 + i * 0.0015, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            geometry={SHARED_FOUNDATION_GEOMS.geoStrip}
            material={mats.geotextile}
            visible={!active}
            receiveShadow
          />
          <group
            ref={(el) => {
              upstandRefs.current[i] = el;
            }}
            visible={!active}
          >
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
          </group>
        </React.Fragment>
      ))}
      {/* Live Rotating & Shrinking 3D Geotextile Cylinder Roll + Cardboard Core */}
      <group ref={rollGroupRef} visible={false}>
        <mesh ref={rollFabricRef} rotation={[0, 0, Math.PI / 2]} material={mats.geotextile} castShadow>
          <cylinderGeometry args={[0.16, 0.16, 2.96, 18]} />
        </mesh>
        <mesh ref={rollCoreRef} rotation={[0, 0, Math.PI / 2]} material={CARDBOARD_CORE_MAT}>
          <cylinderGeometry args={[0.042, 0.042, 3.08, 12]} />
        </mesh>
      </group>
    </group>
  );
};

const PEX_TIE_MAT = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65 });
const PEX_TIE_GEOM = new THREE.BoxGeometry(0.044, 0.03, 0.016);

/**
 * Physically realistic hydronic PEX-a floor heating uncoiling (Byggforsk 552.104 / TEK17 § 14-4):
 * - Slowly uncoils each serpentine PEX run continuously along Z (alternating North->South & South->North!)
 * - Clicks black plastic cable ties (plaststrips) onto the K131 mesh every ~0.9 m as the pipe advances
 * - Displays a live rotating red PEX coil on a decoiler stand (avhaspler) right beside the plumber while laying!
 */
const RealisticPexLoopInstaller: React.FC<{
  pexLoops: { pos: [number, number, number]; lenZ: number; isLong: boolean }[];
  start: number;
  end: number;
  active: boolean;
  mats: HouseMaterialBank;
}> = ({ pexLoops, start, end, active, mats }) => {
  const runRefs = useRef<(THREE.Mesh | null)[]>([]);
  const turnRefs = useRef<(THREE.Mesh | null)[]>([]);
  const tiesRef = useRef<THREE.InstancedMesh | null>(null);
  const decoilerRef = useRef<THREE.Group | null>(null);
  const coilRef = useRef<THREE.Mesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const tiesPerRun = 6;
  const totalTies = pexLoops.length * tiesPerRun;

  useFrame(() => {
    const tiesInst = tiesRef.current;
    if (!active) {
      if (wasActiveRef.current) {
        pexLoops.forEach((seg, idx) => {
          const r = runRefs.current[idx];
          if (r) {
            r.visible = true;
            r.position.set(seg.pos[0], seg.pos[1], seg.pos[2]);
            r.scale.set(1, 1, 1);
          }
          const tr = turnRefs.current[idx];
          if (tr) tr.visible = true;
        });
        if (tiesInst) {
          let tid = 0;
          pexLoops.forEach((seg, idx) => {
            const dir = idx % 2 === 0 ? 1 : -1;
            const zStart = seg.pos[2] - (dir * seg.lenZ) / 2;
            for (let k = 0; k < tiesPerRun; k++) {
              const frac = (k + 0.5) / tiesPerRun;
              dummy.position.set(seg.pos[0], seg.pos[1], zStart + dir * frac * seg.lenZ);
              dummy.rotation.set(0, 0, 0);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              tiesInst.setMatrixAt(tid++, dummy.matrix);
            }
          });
          tiesInst.instanceMatrix.needsUpdate = true;
        }
        if (decoilerRef.current) decoilerRef.current.visible = false;
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const span = Math.max(0.01, end - start);
    const perRun = span / Math.max(1, pexLoops.length);
    const isLaying = p > start && p < end;

    if (decoilerRef.current) {
      decoilerRef.current.visible = isLaying;
      if (isLaying && coilRef.current) {
        coilRef.current.rotation.y = ((p - start) / span) * Math.PI * 24;
      }
    }

    let tid = 0;
    for (let idx = 0; idx < pexLoops.length; idx++) {
      const seg = pexLoops[idx];
      const rStart = start + idx * perRun;
      const f = THREE.MathUtils.clamp((p - rStart) / perRun, 0, 1);
      const dir = idx % 2 === 0 ? 1 : -1; // Alternating serpentine direction!
      const zOrigin = seg.pos[2] - (dir * seg.lenZ) / 2;
      const r = runRefs.current[idx];
      const tr = turnRefs.current[idx];

      if (r) {
        if (f <= 0.002) {
          r.visible = false;
        } else {
          r.visible = true;
          const runFrac = Math.min(1, f / 0.88);
          const curLen = Math.max(0.02, runFrac * seg.lenZ);
          r.position.set(seg.pos[0], seg.pos[1], zOrigin + (dir * curLen) / 2);
          r.scale.set(1, 1, Math.max(0.003, runFrac));
        }
      }
      if (tr) {
        tr.visible = f >= 0.88;
      }

      if (tiesInst) {
        const runFrac = Math.min(1, f / 0.88);
        for (let k = 0; k < tiesPerRun; k++) {
          const tieFrac = (k + 0.5) / tiesPerRun;
          if (f > 0.002 && runFrac >= tieFrac) {
            dummy.position.set(seg.pos[0], seg.pos[1], zOrigin + dir * tieFrac * seg.lenZ);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
          } else {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0, 0, 0);
          }
          dummy.updateMatrix();
          tiesInst.setMatrixAt(tid++, dummy.matrix);
        }
      }
    }
    if (tiesInst) tiesInst.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="realistic-pex-loops">
      {pexLoops.map((seg, idx) => (
        <React.Fragment key={`pex-${idx}`}>
          <mesh
            ref={(el) => {
              runRefs.current[idx] = el;
            }}
            position={seg.pos}
            geometry={seg.isLong ? SHARED_FOUNDATION_GEOMS.pexRunLong : SHARED_FOUNDATION_GEOMS.pexRunShort}
            material={mats.pexRed}
            visible={!active}
          />
          {idx < pexLoops.length - 1 && Math.abs(pexLoops[idx + 1].pos[0] - seg.pos[0]) < 0.6 && (
            <mesh
              ref={(el) => {
                turnRefs.current[idx] = el;
              }}
              position={[
                (seg.pos[0] + pexLoops[idx + 1].pos[0]) / 2,
                seg.pos[1],
                seg.pos[2] + (idx % 2 === 0 ? seg.lenZ / 2 : -seg.lenZ / 2),
              ]}
              geometry={seg.isLong ? SHARED_FOUNDATION_GEOMS.pexTurnLong : SHARED_FOUNDATION_GEOMS.pexTurnShort}
              material={mats.pexRed}
              visible={!active}
            />
          )}
        </React.Fragment>
      ))}
      {/* Black plastic cable ties (plaststrips) fastening Ø16/20 PEX to K131 mesh */}
      <instancedMesh ref={tiesRef} args={[PEX_TIE_GEOM, PEX_TIE_MAT, totalTies]} frustumCulled={false} />
      {/* Live Rotating PEX Pipe Decoiler Stand (Avhaspler med rød PEX-rørkveile) */}
      <group ref={decoilerRef} position={[-1.4, -0.04, -2.5]} visible={false}>
        <mesh position={[0, 0.04, 0]} material={mats.boltSteel}>
          <boxGeometry args={[0.72, 0.04, 0.06]} />
        </mesh>
        <mesh position={[0, 0.04, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.boltSteel}>
          <boxGeometry args={[0.72, 0.04, 0.06]} />
        </mesh>
        <mesh position={[0, 0.42, 0]} material={mats.boltSteel}>
          <cylinderGeometry args={[0.022, 0.022, 0.76, 10]} />
        </mesh>
        <mesh ref={coilRef} position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexRed} castShadow>
          <torusGeometry args={[0.32, 0.075, 10, 22]} />
        </mesh>
      </group>
    </group>
  );
};

interface Props {
  step: number;
  mats: HouseMaterialBank;
  layers: LayerVisibility;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
}

/**
 * Viscous Bingham-Plastic B30 Concrete Pour & Outward Creep Simulation (Step 3: 0.78 .. 1.00)
 * - During active worker simulation (`active === true`), renders an 81×65 deformable 3D concrete heightfield
 *   that fills directly beneath the concrete pump truck's rubber hose and slowly slides/slumps outward
 *   (`sakte sklir utover`) across the 250 mm perimeter edge-beam trenches, center vot, rebar chairs,
 *   K131 steel mesh, and red Ø16 PEX floor-heating loops before leveling at kote Y = 0.000 m.
 * - In completed / static steps (`active === false`), renders the lightweight static B30 slab & edge beams.
 */
const ContinuousConcreteSlabPour: React.FC<{
  active: boolean;
  slabMat: THREE.Material;
  mats: HouseMaterialBank;
}> = ({ active, slabMat, mats }) => {
  const deformableMeshRef = useRef<THREE.Mesh | null>(null);
  const lastPourURef = useRef<number>(-1);
  const pourTimeRef = useRef<number>(0);

  const deformableGeom = useMemo(() => (active ? createDeformableConcreteSlabGeometry() : null), [active]);
  const wetPourMat = useMemo(
    () => (active ? createWetPourConcreteMaterial(mats.concrete as THREE.MeshStandardMaterial) : null),
    [active, mats.concrete]
  );

  useEffect(() => {
    return () => {
      deformableGeom?.dispose();
      wetPourMat?.dispose();
    };
  }, [deformableGeom, wetPourMat]);

  useFrame((_, rawDelta) => {
    if (!active || !deformableGeom) return;
    const mesh = deformableMeshRef.current;
    if (!mesh) return;

    const pourU = getStep3PourProgressU(liveBuildSync.stepProgress);
    if (pourU <= 0) {
      mesh.visible = false;
      lastPourURef.current = 0;
      return;
    }

    mesh.visible = true;
    const dt = Math.min(rawDelta, 0.05);
    if (liveBuildSync.playing) {
      pourTimeRef.current += dt;
    }

    const uChanged = Math.abs(pourU - lastPourURef.current) > 1e-5;
    const ripplesActive = liveBuildSync.playing && pourU < 0.965;
    if (uChanged || ripplesActive || lastPourURef.current < 0) {
      updateDeformableConcreteSlabGeometry(deformableGeom, pourU, pourTimeRef.current);
      lastPourURef.current = pourU;
    }
  });

  if (active && deformableGeom && wetPourMat) {
    return (
      <group name="concrete-slab">
        <mesh
          ref={deformableMeshRef}
          geometry={deformableGeom}
          material={wetPourMat}
          castShadow
          receiveShadow
          visible={false}
        />
      </group>
    );
  }

  return (
    <group name="concrete-slab">
      <mesh position={[0, -0.05, 0]} material={slabMat} castShadow receiveShadow>
        <boxGeometry args={[9.64, 0.1, 7.74]} />
      </mesh>
      {/* 250 mm Perimeter Edge Beams (Y = -0.35..-0.10, resting directly on 100 mm bunnisolasjon!) */}
      <mesh position={[0, -0.225, -3.68]} material={mats.concrete} receiveShadow>
        <boxGeometry args={[9.58, 0.25, 0.34]} />
      </mesh>
      <mesh position={[0, -0.225, 3.68]} material={mats.concrete} receiveShadow>
        <boxGeometry args={[9.58, 0.25, 0.34]} />
      </mesh>
      <mesh position={[4.62, -0.225, 0]} material={mats.concrete} receiveShadow>
        <boxGeometry args={[0.34, 0.25, 7.02]} />
      </mesh>
      <mesh position={[-4.62, -0.225, 0]} material={mats.concrete} receiveShadow>
        <boxGeometry args={[0.34, 0.25, 7.02]} />
      </mesh>
      {/* Thickened 250 mm B30 Concrete Point Footing (Vot) directly beneath HEB 200 center steel column */}
      <mesh position={[-0.2, -0.175, 0]} material={slabMat} receiveShadow>
        <boxGeometry args={[0.96, 0.15, 0.96]} />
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
                {/* Sindre (workerIdx 0): SW corner (5 pieces) -> SE corner (5 pieces) = 10 individual wooden pieces (0.00..0.11) */}
                {(
                  [
                    [-5.75, 4.75, 1, 1],
                    [5.75, 4.75, -1, 1],
                  ] as const
                ).map(([bx, bz, sx, sz], ci) => {
                  const base = ci * 5;
                  const pieces: React.ReactNode[] = [
                    <mesh key="p0" position={[bx, -0.24, bz]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />,
                    <mesh key="p1" position={[bx + sx * -0.55, -0.24, bz]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />,
                    <mesh key="p2" position={[bx, -0.24, bz + sz * -0.55]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />,
                    <mesh key="bx" position={[bx + sx * -0.28, 0.06, bz]} geometry={SHARED_FOUNDATION_GEOMS.batterBoardX} material={mats.spruceWood} castShadow />,
                    <mesh key="bz" position={[bx, 0.06, bz + sz * -0.28]} geometry={SHARED_FOUNDATION_GEOMS.batterBoardZ} material={mats.spruceWood} castShadow />,
                  ];
                  return pieces.map((piece, pi) => (
                    <BuildPieceSequence
                      key={`sb-sindre-${base + pi}`}
                      start={0.0}
                      end={0.11}
                      index={base + pi}
                      total={10}
                      active={anim1}
                      dropY={0.12}
                    >
                      {piece}
                    </BuildPieceSequence>
                  ));
                })}
                {/* Jonas (workerIdx 1): NW corner (5 pieces) -> NE corner (5 pieces) = 10 individual wooden pieces in parallel (0.00..0.11) */}
                {(
                  [
                    [-5.75, -4.75, 1, -1],
                    [5.75, -4.75, -1, -1],
                  ] as const
                ).map(([bx, bz, sx, sz], ci) => {
                  const base = ci * 5;
                  const pieces: React.ReactNode[] = [
                    <mesh key="p0" position={[bx, -0.24, bz]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />,
                    <mesh key="p1" position={[bx + sx * -0.55, -0.24, bz]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />,
                    <mesh key="p2" position={[bx, -0.24, bz + sz * -0.55]} geometry={SHARED_FOUNDATION_GEOMS.batterPost} material={mats.spruceWood} castShadow />,
                    <mesh key="bx" position={[bx + sx * -0.28, 0.06, bz]} geometry={SHARED_FOUNDATION_GEOMS.batterBoardX} material={mats.spruceWood} castShadow />,
                    <mesh key="bz" position={[bx, 0.06, bz + sz * -0.28]} geometry={SHARED_FOUNDATION_GEOMS.batterBoardZ} material={mats.spruceWood} castShadow />,
                  ];
                  return pieces.map((piece, pi) => (
                    <BuildPieceSequence
                      key={`sb-jonas-${base + pi}`}
                      start={0.0}
                      end={0.11}
                      index={base + pi}
                      total={10}
                      active={anim1}
                      dropY={0.12}
                    >
                      {piece}
                    </BuildPieceSequence>
                  ));
                })}
                {/* Taut orange mason's string lines stretched AFTER all 20 batter-board pieces are nailed (0.11..0.14):
                    Sindre stretches South & East strings; Jonas stretches North & West strings in parallel */}
                <BuildPieceSequence start={0.11} end={0.14} index={0} total={2} active={anim1} dropY={0.05}>
                  <mesh position={[0, 0.06, 3.92]} material={mats.radonPipe}>
                    <boxGeometry args={[11.5, 0.008, 0.008]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.11} end={0.14} index={1} total={2} active={anim1} dropY={0.05}>
                  <mesh position={[4.87, 0.06, 0]} material={mats.radonPipe}>
                    <boxGeometry args={[0.008, 0.008, 9.5]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.11} end={0.14} index={0} total={2} active={anim1} dropY={0.05}>
                  <mesh position={[0, 0.06, -3.92]} material={mats.radonPipe}>
                    <boxGeometry args={[11.5, 0.008, 0.008]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.11} end={0.14} index={1} total={2} active={anim1} dropY={0.05}>
                  <mesh position={[-4.87, 0.06, 0]} material={mats.radonPipe}>
                    <boxGeometry args={[0.008, 0.008, 9.5]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            )}

            {/* 1.2 Geotextile / Fiberduk (klasse N2/N3) unrolled SLOWLY strip-by-strip (0.14..0.54) with a live rotating 3D roll (Byggforsk 514.221!) */}
            <RealisticGeotextileUnroll start={0.14} end={0.54} active={anim1} mats={mats} />

            {/* 1.3 Perimeter Drainage & Copper Ring Earth in 8 sequential pieces (Sindre 0.54..0.76) + Utility/Under-Slab Waste Risers (Jonas 0.54..0.76) */}
            <group name="drainage-pipes">
              {/* Piece 0: Front Ø110 drainage pipe */}
              <BuildPieceSequence start={0.54} end={0.76} index={0} total={8} active={anim1} dropY={0.08}>
                <mesh position={[0, -0.55, 4.28]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 10.4, 12]} />
                </mesh>
              </BuildPieceSequence>
              {/* Piece 1: East Ø110 drainage pipe + NE corner elbow */}
              <BuildPieceSequence start={0.54} end={0.76} index={1} total={8} active={anim1} dropY={0.08}>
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
              <BuildPieceSequence start={0.54} end={0.76} index={2} total={8} active={anim1} dropY={0.08}>
                <mesh position={[0, -0.55, -4.28]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 10.4, 12]} />
                </mesh>
              </BuildPieceSequence>
              {/* Piece 3: West Ø110 drainage pipe + SW corner elbow */}
              <BuildPieceSequence start={0.54} end={0.76} index={3} total={8} active={anim1} dropY={0.08}>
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
              <BuildPieceSequence start={0.54} end={0.76} index={4} total={8} active={anim1} dropY={0.08}>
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
              <BuildPieceSequence start={0.54} end={0.76} index={5} total={8} active={anim1} dropY={0.08}>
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
              <BuildPieceSequence start={0.54} end={0.76} index={6} total={8} active={anim1} dropY={0.08}>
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
              <BuildPieceSequence start={0.54} end={0.76} index={7} total={8} active={anim1} dropY={0.08}>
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

              {/* Water Intake Ø32 PEL + Exterior Main Stop-Valve Spindle (Bakkekran m/støpejernslokk, Byggforsk 514.221!) + NEK 400 Underground Power Intake Ø50 & Fiber Duct Ø32 -> Jonas (0.54..0.65) */}
              <WorkerBuiltElement start={0.54} end={0.65} active={anim1} seatOffset={[0, 0.1, 0]}>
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

              {/* Waste Main Ø110, Under-slab Branch Pipes & Capped Risers -> Jonas (0.65..0.76) */}
              <WorkerBuiltElement start={0.65} end={0.76} active={anim1} seatOffset={[0, 0.1, 0]}>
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
              <BuildPieceSequence key={`pukk-strip-${i}`} start={0.76} end={1.0} index={i} total={6} active={anim1} dropY={0.06}>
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
            {/* 2.1 Outer L-element Ringmur placed 1-by-1 across 2 parallel 14-block streams (Sindre 0..13 South+East, Håkon 14..27 Back+West — 0.00..0.28) */}
            {RINGMUR_BLOCKS.map((blk, i) => (
              <BuildPieceSequence
                key={`rm-blk-${i}`}
                start={0.0}
                end={0.28}
                index={i < 14 ? i : i - 14}
                total={14}
                active={anim2}
                dropY={0.1}
              >
                <mesh
                  position={blk.pos}
                  geometry={blk.isEW ? SHARED_FOUNDATION_GEOMS.ringmurBlockEW : SHARED_FOUNDATION_GEOMS.ringmurBlockFB}
                  material={mats.ringmurFront}
                  castShadow
                  receiveShadow
                />
              </BuildPieceSequence>
            ))}

            {/* 2.1B Exterior HDPE Dimpled Foundation Membrane (Knotteplast) & Topplist unrolled STRICTLY AFTER Ringmur (0.28..0.34) */}
            {(
              [
                { pos: [0, -0.235, 3.998] as [number, number, number], size: [9.92, 0.42, 0.014] as [number, number, number], capPos: [0, -0.02, 4.006] as [number, number, number], capSize: [9.94, 0.022, 0.028] as [number, number, number], axis: 'x' as const, origin: [-4.96, -0.235, 4.0] as [number, number, number], start: 0.28, end: 0.31 },
                { pos: [4.948, -0.235, 0] as [number, number, number], size: [0.014, 0.42, 7.98] as [number, number, number], capPos: [4.956, -0.02, 0] as [number, number, number], capSize: [0.028, 0.022, 8.0] as [number, number, number], axis: 'z' as const, origin: [4.95, -0.235, 3.99] as [number, number, number], start: 0.31, end: 0.34 },
                { pos: [0, -0.235, -3.998] as [number, number, number], size: [9.92, 0.42, 0.014] as [number, number, number], capPos: [0, -0.02, -4.006] as [number, number, number], capSize: [9.94, 0.022, 0.028] as [number, number, number], axis: 'x' as const, origin: [4.96, -0.235, -4.0] as [number, number, number], start: 0.28, end: 0.31 },
                { pos: [-4.948, -0.235, 0] as [number, number, number], size: [0.014, 0.42, 7.98] as [number, number, number], capPos: [-4.956, -0.02, 0] as [number, number, number], capSize: [0.028, 0.022, 8.0] as [number, number, number], axis: 'z' as const, origin: [-4.95, -0.235, -3.99] as [number, number, number], start: 0.31, end: 0.34 },
              ]
            ).map((kp, ki) => (
              <WorkerBuiltElement
                key={`knotteplast-${ki}`}
                start={kp.start}
                end={kp.end}
                active={anim2}
                unrollAxis={kp.axis}
                origin={kp.origin}
              >
                <mesh position={kp.pos} material={mats.drainPipe} receiveShadow>
                  <boxGeometry args={kp.size} />
                </mesh>
                <mesh position={kp.capPos} material={mats.roofMetal}>
                  <boxGeometry args={kp.capSize} />
                </mesh>
              </WorkerBuiltElement>
            ))}

            {/* 2.2A 100 mm Bunnisolasjon under kantbjelken (8 boards: 4 Sindre + 4 Håkon, 0.34..0.41) & gulv (12 boards: 6 Sindre + 6 Håkon, 0.41..0.52) */}
            {EDGE_BEAM_BUNNISOLASJON.map((eb, i) => (
              <BuildPieceSequence
                key={`eps-edge-${i}`}
                start={0.34}
                end={0.41}
                index={i < 4 ? i : i - 4}
                total={4}
                active={anim2}
                dropY={0.08}
              >
                <mesh position={eb.pos} material={mats.epsFoam} receiveShadow>
                  <boxGeometry args={eb.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {EPS_BOTTOM_BOARDS.map((pos, i) => (
              <BuildPieceSequence
                key={`eps-bot-${i}`}
                start={0.41}
                end={0.52}
                index={i < 6 ? i : i - 6}
                total={6}
                active={anim2}
                dropY={0.08}
              >
                <mesh position={pos} geometry={SHARED_FOUNDATION_GEOMS.epsBottomBoard} material={mats.epsFoam} receiveShadow />
              </BuildPieceSequence>
            ))}

            {/* 2.2B 1. lag EPS Markisolasjon (200 mm i forband, 12 boards: 6 Sindre + 6 Håkon, 0.52..0.63) */}
            {EPS_LAYER1_BOARDS.map((pos, i) => (
              <BuildPieceSequence
                key={`eps-l1-${i}`}
                start={0.52}
                end={0.63}
                index={i < 6 ? i : i - 6}
                total={6}
                active={anim2}
                dropY={0.08}
              >
                <mesh position={pos} geometry={SHARED_FOUNDATION_GEOMS.epsLayer1Board} material={mats.epsFoam} receiveShadow />
              </BuildPieceSequence>
            ))}

            {/* 2.2C Perimeter Frost Protection Wings (60/100 mm XPS, 12 boards: 6 Sindre + 6 Håkon, 0.63..0.74) */}
            {FROST_BOARDS.map((fb, i) => (
              <BuildPieceSequence
                key={`frost-brd-${i}`}
                start={0.63}
                end={0.74}
                index={i < 6 ? i : i - 6}
                total={6}
                active={anim2}
                dropY={0.06}
              >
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

            {/* 2.4C 2. lag EPS Beskyttelseslag (50 mm i forband OVER radonsperren, 12 boards: 6 Sindre + 6 Håkon, 0.90..1.00) */}
            {EPS_LAYER2_BOARDS.map((pos, i) => (
              <BuildPieceSequence
                key={`eps-l2-${i}`}
                start={0.9}
                end={1.0}
                index={i < 6 ? i : i - 6}
                total={6}
                active={anim2}
                dropY={0.06}
              >
                <mesh position={pos} geometry={SHARED_FOUNDATION_GEOMS.epsLayer2Board} material={mats.epsFoam} receiveShadow />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {step >= 2 && layers.membranes && (
        <StepGroup stepId={2} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-2-radon">
            {/* 2.3 Radonbrønn + Ø110 riser installed 1:1 by Håkon (0.74..0.78). */}
            <WorkerBuiltElement start={0.74} end={0.78} active={anim2} seatOffset={[0, 0.12, 0]}>
              <mesh position={[-0.85, -0.35, -3.15]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.22, 0.28, 0.24, 16]} />
              </mesh>
              <mesh position={[-0.85, step >= 9 ? 2.24 : step >= 8 ? 1.95 : 0.45, -3.15]} material={mats.radonPipe} castShadow>
                <cylinderGeometry args={[0.055, 0.055, step >= 9 ? 5.14 : step >= 8 ? 4.55 : 1.5, 12]} />
              </mesh>
              {step >= 9 && (
                <mesh position={[-0.85, 4.4, -3.15]} material={mats.insulation}>
                  <cylinderGeometry args={[0.105, 0.105, 0.72, 12]} />
                </mesh>
              )}
            </WorkerBuiltElement>

            {/* 2.4A Blue Radon Membrane unrolled smoothly strip-by-strip North -> South (0.78..0.84)! */}
            {RADON_STRIP_CENTERS.map((rx, i) => (
              <WorkerBuiltElement
                key={`radon-strip-${i}`}
                start={0.78 + i * 0.02}
                end={0.78 + (i + 1) * 0.02}
                active={anim2}
                unrollAxis="z"
                origin={[rx, -0.1495, -3.84]}
              >
                <mesh
                  position={[rx, -0.1495 + i * 0.0005, 0]}
                  rotation={[-Math.PI / 2, 0, 0]}
                  geometry={SHARED_FOUNDATION_GEOMS.radonStrip}
                  material={mats.radonMembrane}
                />
                <mesh position={[rx, -0.08, 3.84]} geometry={SHARED_FOUNDATION_GEOMS.radonUpstandFB} material={mats.radonMembrane} />
                <mesh position={[rx, -0.08, -3.84]} geometry={SHARED_FOUNDATION_GEOMS.radonUpstandFB} material={mats.radonMembrane} />
                {i === 0 && (
                  <mesh
                    position={[-4.79, -0.08, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_FOUNDATION_GEOMS.radonUpstandEW}
                    material={mats.radonMembrane}
                  />
                )}
                {i === 2 && (
                  <mesh
                    position={[4.79, -0.08, 0]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_FOUNDATION_GEOMS.radonUpstandEW}
                    material={mats.radonMembrane}
                  />
                )}
              </WorkerBuiltElement>
            ))}

            {/* 2.4B 3 Green Seam Tapes (Sindre, 0.84..0.90) + 8 Pipe Collars (Håkon, 0.84..0.90) STRICTLY AFTER radon membrane! */}
            {[-2.4, 0, 2.4].map((tx, ti) => (
              <WorkerBuiltElement
                key={`rtape-${ti}`}
                start={0.84 + ti * 0.02}
                end={0.84 + (ti + 1) * 0.02}
                active={anim2}
                unrollAxis="z"
                origin={[tx, -0.1475, -3.61]}
              >
                <mesh position={[tx, -0.1475, 0]} geometry={SHARED_FOUNDATION_GEOMS.radonTape} material={mats.tapeGreen} />
              </WorkerBuiltElement>
            ))}
            <BuildPieceSequence start={0.84} end={0.9} index={0} total={8} active={anim2} dropY={0.04}>
              <mesh position={[-0.85, -0.144, -3.15]} material={mats.tapeGreen}>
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
              <BuildPieceSequence key={`rcol-${ci}`} start={0.84} end={0.9} index={1 + ci} total={8} active={anim2} dropY={0.04}>
                <mesh position={[cx, -0.145, cz]} geometry={SHARED_FOUNDATION_GEOMS.radonCollar} material={mats.tapeGreen} />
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
            {/* 3.1 Perimeter Ringmur Rebar, Stirrups, L-Corner Bars & Center Point Footing in 8 sequential segments (0.00..0.20) */}
            <group name="perimeter-rebar">
              {/* Segment 0: Front Ø12 edge bars + Ø8 stirrups */}
              <BuildPieceSequence start={0.0} end={0.2} index={0} total={8} active={anim3} dropY={0.08}>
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
              <BuildPieceSequence start={0.0} end={0.2} index={1} total={8} active={anim3} dropY={0.08}>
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
              <BuildPieceSequence start={0.0} end={0.2} index={2} total={8} active={anim3} dropY={0.08}>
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
              <BuildPieceSequence start={0.0} end={0.2} index={3} total={8} active={anim3} dropY={0.08}>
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
              <BuildPieceSequence start={0.0} end={0.2} index={4} total={8} active={anim3} dropY={0.08}>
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
              <BuildPieceSequence start={0.0} end={0.2} index={5} total={8} active={anim3} dropY={0.08}>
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
              <BuildPieceSequence start={0.0} end={0.2} index={6} total={8} active={anim3} dropY={0.08}>
                <mesh position={[-0.2, -0.28, 0]} material={mats.radonMembrane} receiveShadow>
                  <boxGeometry args={[1.08, 0.06, 1.08]} />
                </mesh>
              </BuildPieceSequence>
              {/* Segment 7: Reinforced Center Point Footing Rebar Cage (2×4 Ø12 B500NC under HEB 200 midtsøyle — Byggforsk 521.111 / Eurokode 2!) */}
              <BuildPieceSequence start={0.0} end={0.2} index={7} total={8} active={anim3} dropY={0.08}>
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

            {/* 3.2 K131 Welded Rebar Mesh Grid laid mat-by-mat (6 overlapping mats, 3×2 grid, each with spacer chairs underneath, 0.20..0.40) */}
            {K131_MATS.map((mat, mi) => (
              <BuildPieceSequence key={`k131-mat-${mi}`} start={0.2} end={0.4} index={mi} total={6} active={anim3} dropY={0.08}>
                <group position={[mat.cx, mi * 0.001, mat.cz]}>
                  {K131_MAT_WIRE_X.map((wx) => (
                    <mesh key={`mwx-${wx}`} position={[wx, -0.06, 0]} geometry={SHARED_FOUNDATION_GEOMS.k131MatX} material={mats.rebar} />
                  ))}
                  {K131_MAT_WIRE_Z.map((wz) => (
                    <mesh key={`mwz-${wz}`} position={[0, -0.056, wz]} geometry={SHARED_FOUNDATION_GEOMS.k131MatZ} material={mats.rebar} />
                  ))}
                  {[-1.0, 1.0].map((cx) =>
                    [-1.1, 1.1].map((cz) => (
                      <mesh key={`chair-${cx}-${cz}`} position={[cx, -0.08, cz]} geometry={SHARED_FOUNDATION_GEOMS.rebarChair} material={mats.drainPipe} />
                    ))
                  )}
                </group>
              </BuildPieceSequence>
            ))}

            {/* 3.3 PEX Hydronic Floor Heating Loops uncoiled SLOWLY & CONTINUOUSLY from decoiler + cable-tied onto K131 mesh (0.40..0.74)! */}
            <group name="pex-floor-heating">
              <RealisticPexLoopInstaller pexLoops={pexLoops} start={0.4} end={0.74} active={anim3} mats={mats} />
              {/* Temporary Hydronic PEX Pressure-Test Manifold & 6-Bar Manometer on Wooden Stake (Step 3 only — TEK17 § 15-5!):
                  Unbundled so Håkon FIRST drives the wooden post (0.74..0.76), THEN mounts & pressurizes the brass manifold + 6-bar gauge (0.76..0.78)! */}
              {step === 3 && (
                <group name="pex-pressure-test-rig">
                  <WorkerBuiltElement start={0.74} end={0.76} active={anim3}>
                    <mesh position={[-1.95, 0.55, -2.55]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.07, 1.1, 0.07]} />
                    </mesh>
                  </WorkerBuiltElement>
                  <WorkerBuiltElement start={0.76} end={0.78} active={anim3}>
                    <group position={[-1.95, 0, -2.55]}>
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
                </group>
              )}
            </group>

            {/* 3.3B Continuous 8 mm compressible perimeter expansion strip (Kantisolasjon, Byggforsk 522.111!) placed BEFORE concrete pour (0.72..0.78) */}
            {(
              [
                { pos: [0, -0.04, -3.842] as [number, number, number], size: [9.6, 0.115, 0.012] as [number, number, number] },
                { pos: [4.792, -0.04, 0] as [number, number, number], size: [0.012, 0.115, 7.68] as [number, number, number] },
                { pos: [0, -0.04, 3.842] as [number, number, number], size: [9.6, 0.115, 0.012] as [number, number, number] },
                { pos: [-4.792, -0.04, 0] as [number, number, number], size: [0.012, 0.115, 7.68] as [number, number, number] },
              ]
            ).map((ki, idx) => (
              <BuildPieceSequence key={`kantisolasjon-${idx}`} start={0.72} end={0.78} index={idx} total={4} active={anim3} dropY={0.06}>
                <mesh position={ki.pos} material={mats.epsFoam}>
                  <boxGeometry args={ki.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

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
