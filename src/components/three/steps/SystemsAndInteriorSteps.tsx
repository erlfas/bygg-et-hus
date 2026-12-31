import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';
import { liveBuildSync } from '../constructionSync';
import { Step16GardenInstancedGrass } from '../InstancedGrass3D';

// Shared GPU BufferGeometries for repeated interior stair treads, balusters, child-safety bars, attic battens & terrace balusters
const SHARED_INTERIOR_GEOMS = {
  // Unit 1×1×1 box for InstancedMesh batt-by-batt mineral wool insulation (Step 12)
  unitBatt: new THREE.BoxGeometry(1, 1, 1),
  stairTread: new THREE.BoxGeometry(0.26, 0.042, 0.96),
  stairChildSafetyBar: new THREE.BoxGeometry(0.022, 0.058, 0.94),
  stairBaluster: new THREE.BoxGeometry(0.022, 0.92, 0.022),
  galleryBaluster: new THREE.BoxGeometry(0.022, 0.94, 0.022),
  terraceBaluster: new THREE.BoxGeometry(0.028, 0.84, 0.045),
  atticCeilingBatten: new THREE.BoxGeometry(0.048, 0.048, 3.68),
  columnShoeBase: new THREE.BoxGeometry(0.11, 0.012, 0.11),
  columnShoeArm: new THREE.BoxGeometry(0.01, 0.1, 0.075),
  birchLog: new THREE.CylinderGeometry(0.068, 0.072, 0.44, 10),
  ledTrim: new THREE.CylinderGeometry(0.052, 0.052, 0.014, 14),
  ledBulb: new THREE.CylinderGeometry(0.036, 0.036, 0.008, 14),
  diningLeg: new THREE.CylinderGeometry(0.022, 0.018, 0.72, 8),
  chairSeat: new THREE.BoxGeometry(0.4, 0.038, 0.4),
  chairBack: new THREE.BoxGeometry(0.4, 0.36, 0.034),
  chairLeg: new THREE.CylinderGeometry(0.014, 0.012, 0.44, 6),
  elkoBox: new THREE.BoxGeometry(0.046, 0.075, 0.075),
  smokeBody: new THREE.CylinderGeometry(0.075, 0.075, 0.035, 16),
  smokeLed: new THREE.SphereGeometry(0.008, 8, 8),
  ventDiffuser: new THREE.CylinderGeometry(0.095, 0.075, 0.035, 16),
  bathFloorTile: new THREE.BoxGeometry(0.585, 0.02, 0.56),
  terraceDeckBoard: new THREE.BoxGeometry(0.118, 0.03, 5.2),
};

// Module-level static baluster, terrace decking, bathroom floor tile & firewood arrays (eliminates per-render array churn!)
const TERRACE_DECK_BOARDS = Array.from({ length: 20 }, (_, i) => Number((-1.1875 + i * 0.125).toFixed(4)));
const BATH_FLOOR_TILES: { x: number; z: number; isDrain: boolean }[] = [];
for (let row = 0; row < 4; row++) {
  for (let col = 0; col < 4; col++) {
    const x = Number((-4.18 + col * 0.6).toFixed(3));
    const z = Number((-3.2825 + row * 0.575).toFixed(4));
    const isDrain = col === 1 && (row === 0 || row === 1);
    BATH_FLOOR_TILES.push({ x, z, isDrain });
  }
}
const GALLERY_X_BALUSTERS = Array.from({ length: 22 }, (_, i) => i);
const GALLERY_Z_BALUSTERS = Array.from({ length: 19 }, (_, i) => i);
const TERRACE_E_BALUSTERS = Array.from({ length: 42 }, (_, i) => i);
const TERRACE_N_BALUSTERS = Array.from({ length: 20 }, (_, i) => i);
const TERRACE_S_BALUSTERS = Array.from({ length: 9 }, (_, i) => i);
const BIRCH_LOGS: { row: number; col: number; y: number; z: number; alt: boolean }[] = [];
for (let row = 0; row < 4; row++) {
  const count = 6 - (row % 2);
  for (let col = 0; col < count; col++) {
    BIRCH_LOGS.push({
      row,
      col,
      y: 0.16 + row * 0.145,
      z: (col - (count - 1) / 2) * 0.22,
      alt: (row + col) % 2 === 0,
    });
  }
}

const HouseNumberPlaque: React.FC<{ position: [number, number, number]; mats: HouseMaterialBank }> = ({ position, mats }) => {
  const numTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 160;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 160, 128);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 148, 116);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('17', 80, 68);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);

  useEffect(() => {
    return () => {
      numTex.dispose();
    };
  }, [numTex]);

  return (
    <mesh position={position} castShadow>
      <boxGeometry args={[0.22, 0.17, 0.016]} />
      <meshStandardMaterial map={numTex} roughness={0.35} metalness={0.3} clippingPlanes={mats.trimWhite.clippingPlanes} />
    </mesh>
  );
};

const SpinningHeatPumpFan: React.FC<{ mats: HouseMaterialBank }> = ({ mats }) => {
  const ref = useRef<THREE.Group | null>(null);
  useFrame((_, dt) => {
    if (ref.current) {
      ref.current.rotation.x += Math.min(dt, 0.05) * 9;
    }
  });
  return (
    <group ref={ref} position={[-0.22, 0.0, 0.1]}>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[(i * Math.PI * 2) / 3, 0, 0]}
          position={[0, Math.cos((i * Math.PI * 2) / 3) * 0.14, Math.sin((i * Math.PI * 2) / 3) * 0.14]}
          material={mats.windowFrame}
        >
          <boxGeometry args={[0.02, 0.22, 0.075]} />
        </mesh>
      ))}
    </group>
  );
};

type CarpenterInsulationGroup = 'lars' | 'eirik' | 'henrik' | 'oskar';

interface InsulationBattSpec {
  pos: [number, number, number];
  size: [number, number, number];
  rot: [number, number, number];
  pushDir: [number, number, number];
  group: CarpenterInsulationGroup;
  order: number;
}

/**
 * Single-draw-call InstancedMesh pressing ~195 individual 565×1200 mm Norwegian Rockwool/Glava mineral wool batts
 * into each cc 600 mm stud & rafter bay ONE-BY-ONE (bottom batt -> upper batt, with realistic friction-fit squeeze!)
 * synced 1:1 with Lars (1.etg East/North), Eirik (1.etg West/Front), Henrik (2.etg East) & Oskar (2.etg West)!
 */
const BattByBattInsulation: React.FC<{
  start: number;
  end: number;
  active: boolean;
  material: THREE.Material;
}> = ({ start, end, active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const { batts, counts } = useMemo(() => {
    const list: InsulationBattSpec[] = [];
    const tally: Record<CarpenterInsulationGroup, number> = {
      lars: 0,
      eirik: 0,
      henrik: 0,
      oskar: 0,
    };

    const add = (
      group: CarpenterInsulationGroup,
      pos: [number, number, number],
      size: [number, number, number],
      pushDir: [number, number, number],
      rot: [number, number, number] = [0, 0, 0]
    ) => {
      const order = tally[group]++;
      list.push({ pos, size, rot, pushDir, group, order });
    };

    // --- LARS (1. etg East Wall + Front Right + Back Right, bottom batt then upper batt per cc 600 bay!) ---
    const eastZs = [3.3, 2.7, 2.1, 1.5, 0.95, -0.95, -1.5, -2.1, -2.7, -3.3];
    for (const z of eastZs) {
      add('lars', [4.66, 0.65, z], [0.198, 1.18, 0.552], [-1, 0, 0]);
      add('lars', [4.66, 1.85, z], [0.198, 1.18, 0.552], [-1, 0, 0]);
    }
    for (const z of [0.38, -0.38]) {
      add('lars', [4.66, 0.44, z], [0.198, 0.76, 0.72], [-1, 0, 0]);
    }
    for (const x of [-0.35, 0.25, 0.72, 2.5, 4.38]) {
      const w = x === 2.5 ? 0.36 : x === 0.72 ? 0.32 : 0.552;
      add('lars', [x, 0.65, 3.76], [w, 1.18, 0.198], [0, 0, -1]);
      add('lars', [x, 1.85, 3.76], [w, 1.18, 0.198], [0, 0, -1]);
    }
    for (const x of [1.25, 1.95, 3.05, 3.75]) {
      add('lars', [x, 0.44, 3.76], [0.66, 0.76, 0.198], [0, 0, -1]);
    }
    for (const x of [-2.35, -1.75, -1.15, -0.55, 0.05, 0.65, 3.15, 3.75, 4.35]) {
      add('lars', [x, 0.65, -3.76], [0.552, 1.18, 0.198], [0, 0, 1]);
      add('lars', [x, 1.85, -3.76], [0.552, 1.18, 0.198], [0, 0, 1]);
    }
    for (const x of [1.6, 2.4]) {
      add('lars', [x, 0.51, -3.76], [0.76, 0.9, 0.198], [0, 0, 1]);
    }

    // --- EIRIK (1. etg West Wall + Front SW, bottom batt then upper batt per cc 600 bay!) ---
    for (let z = 3.3; z >= -3.31; z -= 0.6) {
      add('eirik', [-4.66, 0.65, Number(z.toFixed(2))], [0.198, 1.18, 0.552], [1, 0, 0]);
      add('eirik', [-4.66, 1.85, Number(z.toFixed(2))], [0.198, 1.18, 0.552], [1, 0, 0]);
    }
    for (const x of [-4.38, -3.78, -3.18, -2.58, -2.02]) {
      add('eirik', [x, 0.65, 3.76], [0.552, 1.18, 0.198], [0, 0, -1]);
      add('eirik', [x, 1.85, 3.76], [0.552, 1.18, 0.198], [0, 0, -1]);
    }
    for (const x of [-4.35, -3.85]) {
      add('eirik', [x, 0.65, -3.76], [0.52, 1.18, 0.198], [0, 0, 1]);
      add('eirik', [x, 1.85, -3.76], [0.52, 1.18, 0.198], [0, 0, 1]);
    }
    add('eirik', [-3.1, 0.66, -3.76], [0.76, 1.2, 0.198], [0, 0, 1]);

    // --- HENRIK (2. etg East X >= 0) & OSKAR (2. etg West X < 0): Knee Walls -> 34° Rafters -> 350 mm Loft Batts ---
    const bayXs = Array.from({ length: 15 }, (_, i) => Number((4.2 - i * 0.6).toFixed(2)));
    for (const x of bayXs) {
      const g: CarpenterInsulationGroup = x >= 0 ? 'henrik' : 'oskar';
      add(g, [x, 3.5, -3.74], [0.552, 1.32, 0.198], [0, 0, 1]);
      add(g, [x, 3.5, 3.74], [0.552, 1.32, 0.198], [0, 0, -1]);
    }
    for (const x of bayXs) {
      const g: CarpenterInsulationGroup = x >= 0 ? 'henrik' : 'oskar';
      add(g, [x, 4.9, -2.79], [0.552, 0.25, 2.02], [0, -0.83, 0.56], [-0.593, 0, 0]);
      add(g, [x, 4.9, 2.79], [0.552, 0.25, 2.02], [0, -0.83, -0.56], [0.593, 0, 0]);
    }
    for (const x of bayXs) {
      const g: CarpenterInsulationGroup = x >= 0 ? 'henrik' : 'oskar';
      add(g, [x, 5.545, 0], [0.552, 0.2, 3.88], [0, 1, 0]);
    }
    for (const x of bayXs) {
      const g: CarpenterInsulationGroup = x >= 0 ? 'henrik' : 'oskar';
      add(g, [x, 5.72, 0], [0.59, 0.15, 3.88], [0, 1, 0]);
    }

    return { batts: list, counts: tally };
  }, []);

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    for (let i = 0; i < batts.length; i++) {
      const b = batts[i];
      dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
      dummy.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
      dummy.scale.set(b.size[0], b.size[1], b.size[2]);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    writeAllSeated();
  }, [batts]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const u = THREE.MathUtils.clamp((p - start) / Math.max(0.001, end - start), 0, 1);

    for (let i = 0; i < batts.length; i++) {
      const b = batts[i];
      const totalG = counts[b.group];
      const gStart = b.group === 'henrik' || b.group === 'oskar' ? 0.1 : 0.0;
      // Henrik completes East loft batts by u = 0.875 (p = 0.42) so he builds the Cold-Loft Timber Catwalk in 0.42..0.48!
      const gEnd = b.group === 'henrik' ? 0.875 : 1.0;
      const gU = THREE.MathUtils.clamp((u - gStart) / Math.max(0.01, gEnd - gStart), 0, 1);
      const exact = gU * totalG;
      const activeOrd = Math.floor(exact);

      if (b.order < activeOrd || gU >= 1) {
        dummy.position.set(b.pos[0], b.pos[1], b.pos[2]);
        dummy.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
        dummy.scale.set(b.size[0], b.size[1], b.size[2]);
      } else if (b.order === activeOrd && p > start && gU > 0) {
        const f = exact - activeOrd;
        const ease = 1 - Math.pow(1 - f, 3);
        const dist = (1 - ease) * 0.34;
        const squeeze = 0.93 + ease * 0.07;
        dummy.position.set(
          b.pos[0] + b.pushDir[0] * dist,
          b.pos[1] + b.pushDir[1] * dist,
          b.pos[2] + b.pushDir[2] * dist
        );
        dummy.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
        dummy.scale.set(b.size[0] * squeeze, b.size[1] * squeeze, b.size[2]);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_INTERIOR_GEOMS.unitBatt, material, batts.length]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
};

type ParquetCrewGroup = 'eirik' | 'lars' | 'henrik';

interface ParquetZoneRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  group: ParquetCrewGroup;
  reverseX?: boolean;
}

interface ParquetCutoutRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ParquetPlankInstance {
  pos: [number, number, number];
  size: [number, number, number];
  group: ParquetCrewGroup;
  order: number;
  clickDirX: number;
}

// 1st-floor dry zones (strictly excluding Bathroom X<-2.0,Z<-1.2, Technical Room X∈[-2.0..0.0],Z<-2.20, Brannmur & ≥100mm around Chimney [1.2,-0.6]!)
const PARQUET_1ST_ZONES: ParquetZoneRect[] = [
  { minX: 0.0, maxX: 4.48, minZ: -3.58, maxZ: 3.57, group: 'eirik', reverseX: true },
  { minX: -2.0, maxX: 0.0, minZ: -2.2, maxZ: 3.57, group: 'lars', reverseX: true },
  { minX: -4.48, maxX: -2.0, minZ: -1.14, maxZ: 3.57, group: 'lars', reverseX: true },
];

const PARQUET_1ST_CUTOUTS: ParquetCutoutRect[] = [
  { minX: 0.88, maxX: 1.52, minZ: -0.92, maxZ: -0.28 }, // Elementpipe + 100 mm fire clearance (TEK17 § 11-8)
  { minX: 0.86, maxX: 0.98, minZ: -1.25, maxZ: 0.05 },  // 100 mm concrete Brannmur
  { minX: -0.29, maxX: -0.11, minZ: -0.09, maxZ: 0.09 }, // Center R30 HEB column
  { minX: -4.57, maxX: -4.39, minZ: -0.09, maxZ: 0.09 }, // West R30 HEB column
];

// 2nd-floor dry zones (Bedroom East -> Doorway strip -> Loftstue & Gallery West, excluding Stairwell, Tech Chase & ≥100mm around Chimney!)
const PARQUET_2ND_ZONES: ParquetZoneRect[] = [
  { minX: 0.5, maxX: 4.5, minZ: -3.55, maxZ: 3.55, group: 'henrik', reverseX: true },
  { minX: 0.4, maxX: 0.5, minZ: 0.36, maxZ: 3.55, group: 'henrik', reverseX: true },
  { minX: -4.5, maxX: 0.4, minZ: -3.55, maxZ: 3.55, group: 'henrik', reverseX: true },
];

const PARQUET_2ND_CUTOUTS: ParquetCutoutRect[] = [
  { minX: 0.88, maxX: 1.52, minZ: -0.92, maxZ: -0.28 },  // Elementpipe + 100 mm fire clearance (TEK17 § 11-8)
  { minX: -3.62, maxX: -1.18, minZ: 0.4, maxZ: 2.42 },   // Open Stairwell opening
  { minX: -1.43, maxX: -0.69, minZ: -3.56, maxZ: -2.92 }, // Enclosed Technical Duct Chase
];

/**
 * Single-draw-call InstancedMesh (1 draw call per floor!) laying staggered 195 mm × 1800 mm × 14 mm
 * Norwegian oak parquet planks (Byggforsk 541.413 running bond) plank-by-plank with tongue-and-groove click animation!
 */
const PlankByPlankParquet: React.FC<{
  start: number;
  end: number;
  baseY: number;
  zones: ParquetZoneRect[];
  cutouts: ParquetCutoutRect[];
  active: boolean;
  material: THREE.Material;
}> = ({ start, end, baseY, zones, cutouts, active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const { planks, counts } = useMemo(() => {
    const PLANK_W = 0.195;
    const PLANK_L = 1.8;
    const PLANK_H = 0.014;
    const list: ParquetPlankInstance[] = [];
    const tally: Record<ParquetCrewGroup, number> = { eirik: 0, lars: 0, henrik: 0 };
    let globalCol = 0;

    for (const zone of zones) {
      const spanX = zone.maxX - zone.minX;
      const numCols = Math.max(1, Math.ceil(spanX / PLANK_W - 1e-5));
      for (let ci = 0; ci < numCols; ci++) {
        const colIdx = zone.reverseX ? numCols - 1 - ci : ci;
        const x0 = zone.minX + colIdx * PLANK_W;
        const x1 = Math.min(zone.maxX, x0 + PLANK_W);
        const w = x1 - x0;
        if (w < 0.03) continue;
        const xc = (x0 + x1) * 0.5;

        const rowCutouts = cutouts.filter(
          (c) => c.maxX > x0 + 0.002 && c.minX < x1 - 0.002
        );
        const stagger = ((globalCol * 0.61) % PLANK_L);
        globalCol++;

        let zCursor = zone.minZ - stagger;
        const rowFlip = globalCol % 2 === 0;
        const rowSegments: [number, number][] = [];
        while (zCursor < zone.maxZ - 1e-4) {
          const segA = Math.max(zone.minZ, zCursor);
          const segB = Math.min(zone.maxZ, zCursor + PLANK_L);
          zCursor += PLANK_L;
          if (segB - segA < 0.05) continue;

          let intervals: [number, number][] = [[segA, segB]];
          for (const cut of rowCutouts) {
            const next: [number, number][] = [];
            for (const [ia, ib] of intervals) {
              if (cut.maxZ <= ia + 0.002 || cut.minZ >= ib - 0.002) {
                next.push([ia, ib]);
              } else {
                if (cut.minZ - ia >= 0.05) next.push([ia, cut.minZ]);
                if (ib - cut.maxZ >= 0.05) next.push([cut.maxZ, ib]);
              }
            }
            intervals = next;
          }
          for (const iv of intervals) {
            if (iv[1] - iv[0] >= 0.05) rowSegments.push(iv);
          }
        }

        if (rowFlip) rowSegments.reverse();
        for (const [za, zb] of rowSegments) {
          const len = zb - za;
          list.push({
            pos: [xc, baseY, (za + zb) * 0.5],
            size: [Math.max(0.015, w - 0.0018), PLANK_H, Math.max(0.03, len - 0.0022)],
            group: zone.group,
            order: tally[zone.group]++,
            clickDirX: zone.reverseX ? -1 : 1,
          });
        }
      }
    }

    return { planks: list, counts: tally };
  }, [zones, cutouts, baseY]);

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    for (let i = 0; i < planks.length; i++) {
      const pl = planks[i];
      dummy.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pl.size[0], pl.size[1], pl.size[2]);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    writeAllSeated();
  }, [planks]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const u = THREE.MathUtils.clamp((p - start) / Math.max(0.001, end - start), 0, 1);

    for (let i = 0; i < planks.length; i++) {
      const pl = planks[i];
      const totalG = Math.max(1, counts[pl.group]);
      const exact = u * totalG;
      const activeOrd = Math.floor(exact);

      if (pl.order < activeOrd || u >= 1) {
        dummy.position.set(pl.pos[0], pl.pos[1], pl.pos[2]);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(pl.size[0], pl.size[1], pl.size[2]);
      } else if (pl.order === activeOrd && p > start) {
        const f = exact - activeOrd;
        const ease = 1 - Math.pow(1 - f, 3);
        const liftY = (1 - ease) * 0.048;
        const slideX = (1 - ease) * 0.032 * pl.clickDirX;
        const tiltZ = -(1 - ease) * 0.16 * pl.clickDirX;
        dummy.position.set(pl.pos[0] + slideX, pl.pos[1] + liftY, pl.pos[2]);
        dummy.rotation.set(0, 0, tiltZ);
        dummy.scale.set(pl.size[0], pl.size[1], pl.size[2]);
      } else {
        dummy.position.set(0, -50, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(0, 0, 0);
      }
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_INTERIOR_GEOMS.unitBatt, material, planks.length]}
      receiveShadow
      frustumCulled={false}
    />
  );
};

const SpinningBlowerFan: React.FC<{ mats: HouseMaterialBank; active: boolean }> = ({ mats, active }) => {
  const fanRef = useRef<THREE.Group | null>(null);
  useFrame((_, dt) => {
    if (!fanRef.current) return;
    if (active && (!liveBuildSync.playing || liveBuildSync.stepProgress > 0.72)) return;
    fanRef.current.rotation.z -= Math.min(dt, 0.05) * 14;
  });
  return (
    <group ref={fanRef} position={[0, -0.35, 0.165]}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
        <cylinderGeometry args={[0.055, 0.055, 0.035, 14]} />
      </mesh>
      {[0, 1, 2, 3, 4].map((bi) => (
        <mesh
          key={bi}
          rotation={[0, 0, (bi * Math.PI * 2) / 5]}
          position={[
            Math.cos((bi * Math.PI * 2) / 5) * 0.12,
            Math.sin((bi * Math.PI * 2) / 5) * 0.12,
            0,
          ]}
          material={mats.galvanizedSteel}
        >
          <boxGeometry args={[0.16, 0.048, 0.014]} />
        </mesh>
      ))}
    </group>
  );
};

const BlowerDoorRig: React.FC<{ mats: HouseMaterialBank; active: boolean }> = ({ mats, active }) => {
  const rigRef = useRef<THREE.Group | null>(null);
  useFrame(() => {
    const g = rigRef.current;
    if (!g) return;
    g.visible = !active || liveBuildSync.stepProgress <= 0.72;
  });

  return (
    <group ref={rigRef} position={[-1.2, 1.06, 3.92]}>
      <mesh material={mats.blowerDoorRed} castShadow>
        <boxGeometry args={[0.91, 2.02, 0.04]} />
      </mesh>
      <mesh position={[0, -0.35, 0.08]} rotation={[Math.PI / 2, 0, 0]} material={mats.windowFrame} castShadow>
        <cylinderGeometry args={[0.28, 0.28, 0.18, 24]} />
      </mesh>
      <SpinningBlowerFan mats={mats} active={active} />
      <mesh position={[0.26, 0.22, 0.05]} material={mats.windowFrame}>
        <boxGeometry args={[0.16, 0.22, 0.04]} />
      </mesh>
      <mesh position={[0.26, 0.25, 0.074]} material={mats.greenLed}>
        <boxGeometry args={[0.11, 0.075, 0.004]} />
      </mesh>
      {/* Digital Manometer Tripod Stand (Manometerstativ) & Pressure Hose (Trykkslange) for NS-EN ISO 9972 50 Pa test */}
      <group name="blower-door-manometer-stand" position={[0.68, -0.56, 0.42]}>
        <mesh position={[0, 0.06, 0]} material={mats.stoveIron} castShadow>
          <cylinderGeometry args={[0.012, 0.016, 0.94, 8]} />
        </mesh>
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, li) => (
          <mesh
            key={`mtripod-${li}`}
            position={[Math.cos(ang) * 0.11, -0.34, Math.sin(ang) * 0.11]}
            rotation={[Math.sin(ang) * 0.36, 0, -Math.cos(ang) * 0.36]}
            material={mats.stoveIron}
          >
            <cylinderGeometry args={[0.008, 0.008, 0.42, 6]} />
          </mesh>
        ))}
        <mesh position={[0, 0.54, 0]} rotation={[-0.25, -0.25, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[0.14, 0.2, 0.042]} />
        </mesh>
        <mesh position={[0.006, 0.565, 0.022]} rotation={[-0.25, -0.25, 0]} material={mats.greenLed}>
          <boxGeometry args={[0.1, 0.072, 0.005]} />
        </mesh>
      </group>
      {/* Dual-channel pressure-tap tubing (trykkslange) connecting Blower Door fan ring to digital manometer */}
      <mesh position={[0.38, -0.28, 0.22]} rotation={[0.42, -0.35, -1.18]} material={mats.pexBlue}>
        <cylinderGeometry args={[0.006, 0.006, 0.56, 8]} />
      </mesh>
      <mesh position={[0.64, -0.15, 0.38]} rotation={[0.3, 0, -0.22]} material={mats.pexRed}>
        <cylinderGeometry args={[0.006, 0.006, 0.36, 8]} />
      </mesh>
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

export const SystemsAndInteriorSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
  const stairSteps = useMemo(
    () =>
      Array.from({ length: 15 }, (_, i) => ({
        i,
        x: -0.05 - i * 0.255,
        y: 0.186 + i * 0.186,
      })),
    []
  );

  const balusters = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const frac = i / 33;
        return {
          i,
          x: -0.05 - frac * 3.57,
          yBase: 0.186 + frac * 2.604,
        };
      }),
    []
  );

  const atticEastBattenXs = useMemo(() => [4.2, 3.6, 3.0, 2.4, 1.8, 1.2, 0.6, 0.0], []);
  const atticWestBattenXs = useMemo(() => [-0.6, -1.2, -1.8, -2.4, -3.0, -3.6, -4.2], []);

  const anim12 = workersEnabled && step === 12;
  const anim13 = workersEnabled && step === 13;
  const anim14 = workersEnabled && step === 14;
  const anim15 = workersEnabled && step === 15;
  const anim16 = workersEnabled && step === 16;

  // Exact polygonal 2nd-floor interior gable drywall, 200 mm mineral wool & PE vapor barrier geometries (follows 34° sloped attic ceiling & frames escape window — Byggforsk 523.255!)
  const { gableDrywallGeom, gableInsulGeom, gableVaporGeom } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-3.63, 2.81);
    s.lineTo(3.63, 2.81);
    s.lineTo(3.63, 4.14);
    s.lineTo(1.82, 5.36);
    s.lineTo(-1.82, 5.36);
    s.lineTo(-3.63, 4.14);
    s.closePath();

    const winHole = new THREE.Path();
    winHole.moveTo(-0.56, 3.48);
    winHole.lineTo(0.56, 3.48);
    winHole.lineTo(0.56, 4.7);
    winHole.lineTo(-0.56, 4.7);
    winHole.closePath();
    s.holes.push(winHole);

    return {
      gableDrywallGeom: new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false }),
      gableInsulGeom: new THREE.ExtrudeGeometry(s, { depth: 0.198, bevelEnabled: false }),
      gableVaporGeom: new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false }),
    };
  }, []);

  // Exact 34° sloped 2nd-floor interior bedroom partition wall drywall skin (13 mm skin on each face of 48×98 timber stud wall at X = 0.452!)
  const partitionWall2SkinGeom = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-3.63, 2.81);
    s.lineTo(0.35, 2.81);
    s.lineTo(0.35, 5.36);
    s.lineTo(-1.82, 5.36);
    s.lineTo(-3.63, 4.14);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.013, bevelEnabled: false });
  }, []);

  // Exact 1st-floor Front Interior Drywall & Continuous PE Vapor Barrier Geometries (single draw-call ExtrudeGeometry cleanly cut around Entrance Door & both Front Living Windows!)
  const { frontDrywallGeom, frontVaporGeom } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-4.52, 0.02);
    s.lineTo(4.52, 0.02);
    s.lineTo(4.52, 2.52);
    s.lineTo(-4.52, 2.52);
    s.closePath();

    const addHole = (x1: number, x2: number, y1: number, y2: number) => {
      const h = new THREE.Path();
      h.moveTo(x1, y1);
      h.lineTo(x2, y1);
      h.lineTo(x2, y2);
      h.lineTo(x1, y2);
      h.closePath();
      s.holes.push(h);
    };
    addHole(-1.7, -0.7, 0.02, 2.1); // Main entrance door
    addHole(0.9, 2.3, 0.85, 2.1);   // Front living room window #1
    addHole(2.7, 4.1, 0.85, 2.1);   // Front living room window #2

    return {
      frontDrywallGeom: new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false }),
      frontVaporGeom: new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false }),
    };
  }, []);

  // Shared 1st-floor Bathroom North Wall Geometries: full membrane/tile surface + 2 split ~1.22 m wide sheets notched cleanly around 0,80×0,80 m window (X ∈ [-3.50..-2.70], Y ∈ [1.30..2.10])!
  const { bathNorthWallGeom, bathNorthWestSheetGeom, bathNorthEastSheetGeom } = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-4.5, 0.02);
    s.lineTo(-2.06, 0.02);
    s.lineTo(-2.06, 2.46);
    s.lineTo(-4.5, 2.46);
    s.closePath();

    const winHole = new THREE.Path();
    winHole.moveTo(-3.5, 1.3);
    winHole.lineTo(-2.7, 1.3);
    winHole.lineTo(-2.7, 2.1);
    winHole.lineTo(-3.5, 2.1);
    winHole.closePath();
    s.holes.push(winHole);

    const sw = new THREE.Shape();
    sw.moveTo(-4.5, 0.02);
    sw.lineTo(-3.28, 0.02);
    sw.lineTo(-3.28, 1.3);
    sw.lineTo(-3.5, 1.3);
    sw.lineTo(-3.5, 2.1);
    sw.lineTo(-3.28, 2.1);
    sw.lineTo(-3.28, 2.46);
    sw.lineTo(-4.5, 2.46);
    sw.closePath();

    const se = new THREE.Shape();
    se.moveTo(-3.28, 0.02);
    se.lineTo(-2.06, 0.02);
    se.lineTo(-2.06, 2.46);
    se.lineTo(-3.28, 2.46);
    se.lineTo(-3.28, 2.1);
    se.lineTo(-2.7, 2.1);
    se.lineTo(-2.7, 1.3);
    se.lineTo(-3.28, 1.3);
    se.closePath();

    return {
      bathNorthWallGeom: new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false }),
      bathNorthWestSheetGeom: new THREE.ExtrudeGeometry(sw, { depth: 0.014, bevelEnabled: false }),
      bathNorthEastSheetGeom: new THREE.ExtrudeGeometry(se, { depth: 0.014, bevelEnabled: false }),
    };
  }, []);

  useEffect(() => {
    return () => {
      gableDrywallGeom.dispose();
      gableInsulGeom.dispose();
      gableVaporGeom.dispose();
      partitionWall2SkinGeom.dispose();
      frontDrywallGeom.dispose();
      frontVaporGeom.dispose();
      bathNorthWallGeom.dispose();
      bathNorthWestSheetGeom.dispose();
      bathNorthEastSheetGeom.dispose();
    };
  }, [
    gableDrywallGeom,
    gableInsulGeom,
    gableVaporGeom,
    partitionWall2SkinGeom,
    frontDrywallGeom,
    frontVaporGeom,
    bathNorthWallGeom,
    bathNorthWestSheetGeom,
    bathNorthEastSheetGeom,
  ]);

  return (
    <group name="systems-and-interior-phase">
      {/* ================================================================= */}
      {/* STEG 12: 200+350mm ull -> PE-dampsperre -> 48×48 installasjonssj. */}
      {/* ================================================================= */}
      {step >= 12 && layers.insulation && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-12-insulation">
            {/* 12.1 Authentic Batt-by-Batt 565×1200 mm Mineral Wool (Byggforsk 523.255 / 525.106) pressed ONE-BY-ONE into every cc 600 bay (0.00..0.48)! */}
            {([1, -1] as const).map((side, si) => (
              <BuildPieceSequence key={`eaves-baffle-${si}`} start={0.0} end={0.06} index={si} total={2} active={anim12} dropY={0.06}>
                <mesh position={[0, 5.04, side * 2.88]} rotation={[side * 0.593, 0, 0]} material={mats.windBarrier}>
                  <boxGeometry args={[9.16, 0.012, 2.25]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <BattByBattInsulation start={0.0} end={0.48} active={anim12} material={mats.insulation} />
            {/* Complete 198 mm Mineral Wool in East & West 2nd-Floor Gable Walls (cut cleanly around both escape windows) */}
            <BuildPieceSequence start={0.14} end={0.28} index={0} total={2} active={anim12} dropY={0.06}>
              <mesh position={[4.765, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={gableInsulGeom} material={mats.insulation} />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.14} end={0.28} index={1} total={2} active={anim12} dropY={0.06}>
              <mesh position={[-4.765, 0, 0]} rotation={[0, Math.PI / 2, 0]} geometry={gableInsulGeom} material={mats.insulation} />
            </BuildPieceSequence>
            {/* 0.42..0.48: Raised 5-Piece Timber Cold-Loft Inspection Catwalk (2 × 48×48 cross-bearers + 3 spruce catwalk planks, Byggforsk 525.106) -> Henrik on Y=3.58 trestle! */}
            {[
              { pos: [-0.85, 5.78, -0.35] as [number, number, number], size: [0.048, 0.048, 0.52] as [number, number, number] },
              { pos: [0.95, 5.78, -0.35] as [number, number, number], size: [0.048, 0.048, 0.52] as [number, number, number] },
              { pos: [0.05, 5.818, -0.18] as [number, number, number], size: [2.1, 0.032, 0.14] as [number, number, number] },
              { pos: [0.05, 5.818, -0.35] as [number, number, number], size: [2.1, 0.032, 0.14] as [number, number, number] },
              { pos: [0.05, 5.818, -0.52] as [number, number, number], size: [2.1, 0.032, 0.14] as [number, number, number] },
            ].map((cb, cbi) => (
              <BuildPieceSequence key={`loft-catwalk-${cbi}`} start={0.42} end={0.48} index={cbi} total={5} active={anim12} dropY={0.05}>
                <mesh position={cb.pos} material={mats.spruceWood} castShadow receiveShadow>
                  <boxGeometry args={cb.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 100 mm Acoustic Mineral Wool inside 1st/2nd-floor timber joist cavity — 5 sequential batts */}
            {[
              { pos: [-2.95, 2.66, -1.68] as [number, number, number], size: [3.35, 0.1, 4.05] as [number, number, number] },
              { pos: [-0.1, 2.66, 0] as [number, number, number], size: [1.6, 0.1, 7.25] as [number, number, number] },
              { pos: [3.22, 2.66, 0] as [number, number, number], size: [2.8, 0.1, 7.25] as [number, number, number] },
              { pos: [1.25, 2.66, -2.35] as [number, number, number], size: [1.05, 0.1, 2.65] as [number, number, number] },
              { pos: [1.25, 2.66, 1.75] as [number, number, number], size: [1.05, 0.1, 3.8] as [number, number, number] },
            ].map((batt, bi) => (
              <BuildPieceSequence key={`ac-wool-${bi}`} start={0.28} end={0.48} index={bi} total={5} active={anim12} dropY={0.06}>
                <mesh position={batt.pos} material={mats.insulation}>
                  <boxGeometry args={batt.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 12.3A Unbundled 1st-Floor 48×48 Interior Service-Cavity Battens (Påforing ≤ 4.65 m, 0.74..0.94) — cleanly split around Kitchen Window X ∈ [1.20..2.80]! */}
            {/* Lars (0): 13 individual East & North 48×48 battens */}
            {[
              { pos: [4.52, 0.6, 2.25] as [number, number, number], size: [0.048, 0.048, 2.7] as [number, number, number] },
              { pos: [4.52, 0.6, 0] as [number, number, number], size: [0.048, 0.048, 1.56] as [number, number, number] },
              { pos: [4.52, 0.6, -2.25] as [number, number, number], size: [0.048, 0.048, 2.7] as [number, number, number] },
              { pos: [2.85, 0.6, -3.62] as [number, number, number], size: [3.2, 0.048, 0.048] as [number, number, number] },
              { pos: [-0.35, 0.6, -3.62] as [number, number, number], size: [3.2, 0.048, 0.048] as [number, number, number] },
              { pos: [4.52, 1.2, 2.25] as [number, number, number], size: [0.048, 0.048, 2.7] as [number, number, number] },
              { pos: [4.52, 1.2, -2.25] as [number, number, number], size: [0.048, 0.048, 2.7] as [number, number, number] },
              { pos: [3.635, 1.2, -3.62] as [number, number, number], size: [1.63, 0.048, 0.048] as [number, number, number] },
              { pos: [-0.385, 1.2, -3.62] as [number, number, number], size: [3.13, 0.048, 0.048] as [number, number, number] },
              { pos: [4.52, 1.8, 2.25] as [number, number, number], size: [0.048, 0.048, 2.7] as [number, number, number] },
              { pos: [4.52, 1.8, -2.25] as [number, number, number], size: [0.048, 0.048, 2.7] as [number, number, number] },
              { pos: [3.635, 1.8, -3.62] as [number, number, number], size: [1.63, 0.048, 0.048] as [number, number, number] },
              { pos: [-0.385, 1.8, -3.62] as [number, number, number], size: [3.13, 0.048, 0.048] as [number, number, number] },
            ].map((b, bi) => (
              <BuildPieceSequence key={`lars-b48-${bi}`} start={0.74} end={0.94} index={bi} total={13} active={anim12} dropY={0.06}>
                <mesh position={b.pos} material={mats.spruceWood}>
                  <boxGeometry args={b.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* Eirik (1): 14 individual West & Front 48×48 battens (Front y=0.6 split into 2 sticks ≤ 2.6 m!) */}
            {[
              { pos: [-4.52, 0.6, 1.25] as [number, number, number], size: [0.048, 0.048, 4.65] as [number, number, number] },
              { pos: [-3.12, 0.6, 3.62] as [number, number, number], size: [2.72, 0.048, 0.048] as [number, number, number] },
              { pos: [0.6325, 0.6, 3.62] as [number, number, number], size: [2.575, 0.048, 0.048] as [number, number, number] },
              { pos: [3.2075, 0.6, 3.62] as [number, number, number], size: [2.575, 0.048, 0.048] as [number, number, number] },
              { pos: [-4.52, 1.2, 1.25] as [number, number, number], size: [0.048, 0.048, 4.65] as [number, number, number] },
              { pos: [-3.12, 1.2, 3.62] as [number, number, number], size: [2.72, 0.048, 0.048] as [number, number, number] },
              { pos: [0.08, 1.2, 3.62] as [number, number, number], size: [1.48, 0.048, 0.048] as [number, number, number] },
              { pos: [2.5, 1.2, 3.62] as [number, number, number], size: [0.32, 0.048, 0.048] as [number, number, number] },
              { pos: [4.34, 1.2, 3.62] as [number, number, number], size: [0.38, 0.048, 0.048] as [number, number, number] },
              { pos: [-4.52, 1.8, 1.25] as [number, number, number], size: [0.048, 0.048, 4.65] as [number, number, number] },
              { pos: [-3.12, 1.8, 3.62] as [number, number, number], size: [2.72, 0.048, 0.048] as [number, number, number] },
              { pos: [0.08, 1.8, 3.62] as [number, number, number], size: [1.48, 0.048, 0.048] as [number, number, number] },
              { pos: [2.5, 1.8, 3.62] as [number, number, number], size: [0.32, 0.048, 0.048] as [number, number, number] },
              { pos: [4.34, 1.8, 3.62] as [number, number, number], size: [0.38, 0.048, 0.048] as [number, number, number] },
            ].map((b, bi) => (
              <BuildPieceSequence key={`eirik-b48-${bi}`} start={0.74} end={0.94} index={bi} total={14} active={anim12} dropY={0.06}>
                <mesh position={b.pos} material={mats.spruceWood}>
                  <boxGeometry args={b.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 0.94..1.00: 50 mm Cross-Layer Service-Cavity Mineral Wool (cut cleanly around Kitchen Window X ∈ [1.20..2.80]!) */}
            <WorkerBuiltElement start={0.94} end={1.0} active={anim12} seatOffset={[-0.06, 0, 0]}>
              <mesh position={[4.525, 0.9, -2.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 2.66]} />
              </mesh>
              <mesh position={[4.525, 1.5, -2.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 2.66]} />
              </mesh>
              <mesh position={[-0.385, 0.9, -3.625]} material={mats.insulation}>
                <boxGeometry args={[3.1, 0.54, 0.042]} />
              </mesh>
              <mesh position={[3.635, 0.9, -3.625]} material={mats.insulation}>
                <boxGeometry args={[1.6, 0.54, 0.042]} />
              </mesh>
              <mesh position={[2.0, 0.81, -3.625]} material={mats.insulation}>
                <boxGeometry args={[1.56, 0.36, 0.042]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.94} end={1.0} active={anim12} seatOffset={[0.06, 0, 0]}>
              <mesh position={[-4.525, 0.9, 1.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 4.6]} />
              </mesh>
              <mesh position={[-3.12, 0.9, 3.625]} material={mats.insulation}>
                <boxGeometry args={[2.68, 0.54, 0.042]} />
              </mesh>
              <mesh position={[0.08, 0.9, 3.625]} material={mats.insulation}>
                <boxGeometry args={[1.44, 0.54, 0.042]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 12.3B Unbundled 2nd-Floor 48×48 Ceiling, Knee-Wall & Gable Battens (≤ 4.5 m sticks, 0.74..0.94) -> Henrik (East, 17 sticks) & Oskar (West, 16 sticks) */}
            <group name="second-floor-service-cavity-battens">
              {atticEastBattenXs.map((bx, bi) => (
                <BuildPieceSequence key={`acb-e-${bi}`} start={0.74} end={0.94} index={bi} total={17} active={anim12} dropY={0.06}>
                  <mesh position={[bx, 5.392, 0]} geometry={SHARED_INTERIOR_GEOMS.atticCeilingBatten} material={mats.spruceWood} />
                </BuildPieceSequence>
              ))}
              {[
                { pos: [2.25, 3.15, -3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [2.25, 3.75, -3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [2.25, 3.15, 3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [2.25, 3.75, 3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [4.544, 3.15, -1.775] as [number, number, number], size: [0.038, 0.048, 3.55] as [number, number, number] },
                { pos: [4.544, 3.15, 1.775] as [number, number, number], size: [0.038, 0.048, 3.55] as [number, number, number] },
                { pos: [4.544, 3.85, -2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [4.544, 3.85, 2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [4.544, 4.92, 0] as [number, number, number], size: [0.038, 0.048, 4.4] as [number, number, number] },
              ].map((b, bi) => (
                <BuildPieceSequence key={`kwgb-e-${bi}`} start={0.74} end={0.94} index={8 + bi} total={17} active={anim12} dropY={0.05}>
                  <mesh position={b.pos} material={mats.spruceWood}>
                    <boxGeometry args={b.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}

              {atticWestBattenXs.map((bx, bi) => (
                <BuildPieceSequence key={`acb-w-${bi}`} start={0.74} end={0.94} index={bi} total={16} active={anim12} dropY={0.06}>
                  <mesh position={[bx, 5.392, 0]} geometry={SHARED_INTERIOR_GEOMS.atticCeilingBatten} material={mats.spruceWood} />
                </BuildPieceSequence>
              ))}
              {[
                { pos: [-2.25, 3.15, -3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [-2.25, 3.75, -3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [-2.25, 3.15, 3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [-2.25, 3.75, 3.605] as [number, number, number], size: [4.5, 0.048, 0.048] as [number, number, number] },
                { pos: [-4.544, 3.15, -1.775] as [number, number, number], size: [0.038, 0.048, 3.55] as [number, number, number] },
                { pos: [-4.544, 3.15, 1.775] as [number, number, number], size: [0.038, 0.048, 3.55] as [number, number, number] },
                { pos: [-4.544, 3.85, -2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [-4.544, 3.85, 2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [-4.544, 4.92, 0] as [number, number, number], size: [0.038, 0.048, 4.4] as [number, number, number] },
              ].map((b, bi) => (
                <BuildPieceSequence key={`kwgb-w-${bi}`} start={0.74} end={0.94} index={7 + bi} total={16} active={anim12} dropY={0.05}>
                  <mesh position={b.pos} material={mats.spruceWood}>
                    <boxGeometry args={b.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>
          </group>
        </StepGroup>
      )}

      {/* 12.2 Continuous 0.15 mm PE Vapor Barrier Foil (0.48..0.66 on 1.etg + 0.66..0.74 unbundled Klemlister; 0.48..0.74 on 2.etg!) */}
      {step >= 12 && layers.membranes && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-12-vapor-barrier-walls">
            <WorkerBuiltElement start={0.48} end={0.57} active={anim12} unrollAxis="y" origin={[4.56, 0.05, 2.25]}>
              <mesh position={[4.56, 1.25, 2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[4.555, 1.25, 2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.57} end={0.66} active={anim12} unrollAxis="y" origin={[4.56, 0.05, -2.25]}>
              <mesh position={[4.56, 1.25, -2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[1.28, 1.25, -3.66]} material={mats.vaporBarrier}>
                <planeGeometry args={[6.52, 2.4]} />
              </mesh>
              <mesh position={[4.57, 2.66, 0]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 0.36]} />
              </mesh>
              <mesh position={[0, 2.66, -3.67]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.14, 0.36]} />
              </mesh>
              <mesh position={[0, 2.49, -3.665]} material={mats.tapeGreen}>
                <boxGeometry args={[9.1, 0.055, 0.006]} />
              </mesh>
              <mesh position={[4.555, 1.25, -2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
              <mesh position={[1.28, 1.25, -3.655]} material={mats.tapeGreen}>
                <boxGeometry args={[0.06, 2.4, 0.006]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.48} end={0.66} active={anim12} unrollAxis="y" origin={[-4.56, 0.05, 1.22]}>
              <mesh position={[-4.56, 1.25, 1.22]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[4.86, 2.4]} />
              </mesh>
              <mesh position={[0, 0, 3.655]} geometry={frontVaporGeom} material={mats.vaporBarrier} />
              <mesh position={[-3.12, 1.25, 3.65]} material={mats.tapeGreen}>
                <boxGeometry args={[0.06, 2.4, 0.006]} />
              </mesh>
              <mesh position={[0.1, 1.25, 3.65]} material={mats.tapeGreen}>
                <boxGeometry args={[0.06, 2.4, 0.006]} />
              </mesh>
              <mesh position={[-4.57, 2.66, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 0.36]} />
              </mesh>
              <mesh position={[0, 2.66, 3.67]} rotation={[0, Math.PI, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.14, 0.36]} />
              </mesh>
              <mesh position={[0, 2.49, 3.665]} material={mats.tapeGreen}>
                <boxGeometry args={[9.1, 0.055, 0.006]} />
              </mesh>
              <mesh position={[-4.555, 1.25, 1.6]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
            </WorkerBuiltElement>
            {/* 4 Airtight Interior Vapor-Barrier Pipe Collars (Dampsperremansjetter — 0.58..0.66) */}
            <WorkerBuiltElement start={0.58} end={0.66} active={anim12} seatOffset={[0, 0.04, 0]}>
              <group name="vapor-barrier-penetration-collars">
                <group position={[-4.555, 2.64, -3.12]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.008, 0.28, 0.28]} />
                  </mesh>
                  <mesh position={[0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.106, 0.116, 0.026, 16]} />
                  </mesh>
                </group>
                <group position={[-4.555, 0.5, -2.83]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.008, 0.18, 0.18]} />
                  </mesh>
                  <mesh position={[0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.046, 0.056, 0.024, 14]} />
                  </mesh>
                </group>
                <group position={[4.555, 0.58, 2.25]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.008, 0.15, 0.15]} />
                  </mesh>
                  <mesh position={[-0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.028, 0.036, 0.022, 12]} />
                  </mesh>
                </group>
                <group position={[-0.3, 1.18, -3.655]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.18, 0.18, 0.008]} />
                  </mesh>
                  <mesh position={[0, 0, 0.012]} rotation={[Math.PI / 2, 0, 0]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.042, 0.052, 0.024, 14]} />
                  </mesh>
                </group>
              </group>
            </WorkerBuiltElement>

            {/* 0.66..0.74: Unbundled 23×48 Timber Clamping Battens (Klemlister ≤ 3.61 m, North trimmed to X ∈ [-1.95..4.52] clear of bathroom!) */}
            <group name="vapor-barrier-clamping-battens">
              {/* Lars (0): 4 East + North klemlister */}
              {[
                { pos: [4.545, 0.04, 1.805] as [number, number, number], size: [0.023, 0.048, 3.61] as [number, number, number] },
                { pos: [4.545, 0.04, -1.805] as [number, number, number], size: [0.023, 0.048, 3.61] as [number, number, number] },
                { pos: [2.9025, 0.04, -3.645] as [number, number, number], size: [3.235, 0.048, 0.023] as [number, number, number] },
                { pos: [-0.3325, 0.04, -3.645] as [number, number, number], size: [3.235, 0.048, 0.023] as [number, number, number] },
              ].map((kl, ki) => (
                <BuildPieceSequence key={`klem-lars-${ki}`} start={0.66} end={0.74} index={ki} total={4} active={anim12} dropY={0.04}>
                  <mesh position={kl.pos} material={mats.spruceWood}>
                    <boxGeometry args={kl.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* Eirik (1): 5 West + Front klemlister */}
              {[
                { pos: [-4.545, 0.04, 0.005] as [number, number, number], size: [0.023, 0.048, 2.43] as [number, number, number] },
                { pos: [-4.545, 0.04, 2.435] as [number, number, number], size: [0.023, 0.048, 2.43] as [number, number, number] },
                { pos: [-3.12, 0.04, 3.642] as [number, number, number], size: [2.82, 0.048, 0.023] as [number, number, number] },
                { pos: [0.615, 0.04, 3.642] as [number, number, number], size: [2.61, 0.048, 0.023] as [number, number, number] },
                { pos: [3.225, 0.04, 3.642] as [number, number, number], size: [2.61, 0.048, 0.023] as [number, number, number] },
              ].map((kl, ki) => (
                <BuildPieceSequence key={`klem-eirik-${ki}`} start={0.66} end={0.74} index={ki} total={5} active={anim12} dropY={0.04}>
                  <mesh position={kl.pos} material={mats.spruceWood}>
                    <boxGeometry args={kl.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>
          </group>
          {/* 2nd-Floor Unbroken PE Vapor Barrier -> Henrik & Oskar (0.48..0.74) */}
          <WorkerBuiltElement start={0.48} end={0.74} active={anim12} unrollAxis="x" origin={[0, 5.42, 0]}>
            <group name="step-12-vapor-barrier-roof-2nd">
              <mesh position={[0, 5.42, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.2, 3.7]} />
              </mesh>
              <mesh position={[0, 4.78, -2.72]} rotation={[Math.PI / 2 - 0.593, 0, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.1, 2.02]} />
              </mesh>
              <mesh position={[0, 4.78, 2.72]} rotation={[Math.PI / 2 + 0.593, 0, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.1, 2.02]} />
              </mesh>
              <mesh position={[0, 3.5, -3.63]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.1, 1.32]} />
              </mesh>
              <mesh position={[0, 3.5, 3.63]} rotation={[0, Math.PI, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.1, 1.32]} />
              </mesh>
              <mesh position={[4.565, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={gableVaporGeom} material={mats.vaporBarrier} />
              <mesh position={[-4.565, 0, 0]} rotation={[0, Math.PI / 2, 0]} geometry={gableVaporGeom} material={mats.vaporBarrier} />
              <mesh position={[4.558, 3.85, -1.6]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.0, 0.06]} />
              </mesh>
              <mesh position={[-4.558, 3.85, -1.6]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.0, 0.06]} />
              </mesh>
              <mesh position={[0, 5.39, -1.84]} material={mats.tapeGreen}>
                <boxGeometry args={[9.1, 0.008, 0.06]} />
              </mesh>
              <mesh position={[0, 5.39, 1.84]} material={mats.tapeGreen}>
                <boxGeometry args={[9.1, 0.008, 0.06]} />
              </mesh>
            </group>
          </WorkerBuiltElement>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 13: Aggregat/skap -> Spirokanaler -> PEX, K-rør & Varslere   */}
      {/* ================================================================= */}
      {step >= 13 && layers.mep && (
        <StepGroup stepId={13} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-13-mep-systems">
            {/* 13.1 Core Equipment — each unit mounts 1:1 when Håkon or Maja stands right in front of it! */}
            {/* HRV Ventilation Unit -> Håkon (0.00..0.10) */}
            <WorkerBuiltElement start={0.0} end={0.1} active={anim13} seatOffset={[0, 0.08, 0.08]}>
              <group position={[-1.1, 1.85, -3.15]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.78, 0.85, 0.56]} />
                </mesh>
                <mesh position={[0, 0.1, 0.29]} material={mats.windowFrame}>
                  <boxGeometry args={[0.62, 0.45, 0.02]} />
                </mesh>
                <mesh position={[0.2, 0.25, 0.305]} material={mats.tek17Circle}>
                  <boxGeometry args={[0.12, 0.04, 0.01]} />
                </mesh>
                {/* HRV Condensate Drain Line & Dry-Trap leading down to Technical-Room Floor Drain (Kondensavløp m/vannlås, Byggforsk 552.302 / TEK17 § 13-2!) */}
                <mesh position={[0.05, -0.95, 0.18]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.012, 0.012, 1.15, 8]} />
                </mesh>
                <mesh position={[0.05, -0.62, 0.18]} material={mats.trimWhite}>
                  <cylinderGeometry args={[0.024, 0.024, 0.09, 10]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
            {/* 200 L Hot-Water Cylinder + Tech-Room Floor Drain -> Håkon (0.10..0.20) */}
            <WorkerBuiltElement start={0.1} end={0.2} active={anim13} seatOffset={[0, 0.09, 0.08]}>
              <group name="hot-water-tank-200l" position={[-1.66, 0.0, -3.22]}>
                <mesh position={[0, 0.62, 0]} material={mats.trimWhite} castShadow receiveShadow>
                  <cylinderGeometry args={[0.25, 0.25, 1.22, 20]} />
                </mesh>
                <mesh position={[0, 1.24, 0]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.252, 0.252, 0.036, 20]} />
                </mesh>
                <mesh position={[0, 1.31, 0]} material={mats.brass}>
                  <cylinderGeometry args={[0.02, 0.02, 0.12, 10]} />
                </mesh>
                <mesh position={[-0.075, 1.3, 0]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.013, 0.013, 0.1, 8]} />
                </mesh>
                <mesh position={[0.075, 1.3, 0]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.013, 0.013, 0.1, 8]} />
                </mesh>
                <mesh position={[0.27, 0.48, 0.1]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.01, 0.01, 0.92, 8]} />
                </mesh>
                {/* 9-Bar Red Safety Relief Valve & Open Air-Gap Drip Funnel (Sikkerhetsventil m/brutt avløp, TEK17 § 15-5 / Byggforsk 553.151!) */}
                <mesh position={[0.27, 0.94, 0.1]} material={mats.blowerDoorRed}>
                  <cylinderGeometry args={[0.022, 0.022, 0.05, 10]} />
                </mesh>
                <mesh position={[0.27, 0.24, 0.1]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.032, 0.014, 0.065, 10]} />
                </mesh>
              </group>
              <mesh position={[-1.05, 0.032, -2.85]} material={mats.boltSteel}>
                <boxGeometry args={[0.16, 0.01, 0.16]} />
              </mesh>
              {/* Permanent Hydronic Floor-Heating Manifold (Gulvvarmefordeler m/flowmetere, aktuatorer & sirkulasjonspumpe, TEK17 § 14-4 / Byggforsk 553.151!) */}
              <group name="hydronic-floor-heating-manifold" position={[-1.12, 0.86, -3.55]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.48, 0.44, 0.13]} />
                </mesh>
                {/* Brass supply & return distribution bars */}
                <mesh position={[0, 0.09, 0.075]} rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
                  <cylinderGeometry args={[0.017, 0.017, 0.36, 12]} />
                </mesh>
                <mesh position={[0, -0.05, 0.075]} rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
                  <cylinderGeometry args={[0.017, 0.017, 0.36, 12]} />
                </mesh>
                {/* Circulation pump & 4 zone actuators/flowmeters + rising slab PEX loops connecting directly to Step 3 floor heating */}
                <mesh position={[-0.2, 0.02, 0.085]} rotation={[Math.PI / 2, 0, 0]} material={mats.stoveIron}>
                  <cylinderGeometry args={[0.042, 0.042, 0.05, 14]} />
                </mesh>
                {[-0.1, -0.03, 0.04, 0.11].map((mx, mi) => (
                  <React.Fragment key={`hfm-${mi}`}>
                    <mesh position={[mx, 0.14, 0.075]} material={mats.pexRed}>
                      <cylinderGeometry args={[0.013, 0.013, 0.042, 10]} />
                    </mesh>
                    <mesh position={[mx, -0.01, 0.075]} material={mats.pexBlue}>
                      <cylinderGeometry args={[0.013, 0.013, 0.038, 10]} />
                    </mesh>
                    <mesh position={[mx, -0.46, 0.068]} material={mi % 2 === 0 ? mats.pexRed : mats.pexBlue}>
                      <cylinderGeometry args={[0.01, 0.01, 0.78, 8]} />
                    </mesh>
                  </React.Fragment>
                ))}
                {/* 18 L Red Membrane Expansion Vessel (Ekspansjonskar for vannbåren gulvvarme, Byggforsk 553.151) */}
                <group name="hydronic-expansion-vessel" position={[0.38, -0.14, 0.04]}>
                  <mesh material={mats.blowerDoorRed} castShadow>
                    <cylinderGeometry args={[0.115, 0.115, 0.32, 16]} />
                  </mesh>
                  <mesh position={[0, 0.18, 0]} material={mats.brass}>
                    <cylinderGeometry args={[0.014, 0.014, 0.06, 8]} />
                  </mesh>
                </group>
              </group>
            </WorkerBuiltElement>
            {/* Rør-i-rør Manifold Cabinet + Main Stop Valve & Waterguard Solenoid (TEK17 § 15-5!) -> Håkon (0.20..0.30) */}
            <WorkerBuiltElement start={0.2} end={0.3} active={anim13} seatOffset={[0.08, 0.06, 0]}>
              <group position={[-2.05, 1.3, -2.5]}>
                {/* Main Shutoff Valve (Hovedstoppekran) & Waterguard Automatic Leak-Stop Solenoid on Cold Intake */}
                <group name="main-waterguard-valve" position={[0.06, -0.62, 0.24]}>
                  <mesh material={mats.brass} castShadow>
                    <cylinderGeometry args={[0.022, 0.022, 0.12, 10]} />
                  </mesh>
                  <mesh position={[0.04, 0.02, 0]} material={mats.pexBlue}>
                    <boxGeometry args={[0.065, 0.075, 0.055]} />
                  </mesh>
                  <mesh position={[0.03, -0.04, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
                    <boxGeometry args={[0.014, 0.085, 0.02]} />
                  </mesh>
                </group>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.14, 0.68, 0.56]} />
                </mesh>
                <mesh position={[0.075, 0.14, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.brass}>
                  <cylinderGeometry args={[0.018, 0.018, 0.42, 10]} />
                </mesh>
                <mesh position={[0.075, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.brass}>
                  <cylinderGeometry args={[0.018, 0.018, 0.42, 10]} />
                </mesh>
                {[-0.14, -0.04, 0.06, 0.16].map((vz, vi) => (
                  <React.Fragment key={`mv-${vi}`}>
                    <mesh position={[0.088, 0.14, vz]} material={mats.pexRed}>
                      <boxGeometry args={[0.025, 0.032, 0.022]} />
                    </mesh>
                    <mesh position={[0.088, -0.02, vz]} material={mats.pexBlue}>
                      <boxGeometry args={[0.025, 0.032, 0.022]} />
                    </mesh>
                  </React.Fragment>
                ))}
                {/* Watertight Bottom Drip Tray (Bunntrau at world y = 0.96) + Conduit Grommets (Varerørsmuffer) + Visible Ø25 Overflow Drain Pipe down to floor (y = 0.08) toward Tech-Room Drain (TEK17 § 15-5!) */}
                <group name="manifold-overflow-tray">
                  <mesh position={[0.01, -0.34, 0]} material={mats.galvanizedSteel} castShadow>
                    <boxGeometry args={[0.148, 0.032, 0.568]} />
                  </mesh>
                  {[-0.14, -0.06, 0.02, 0.1].map((dz, gi) => (
                    <mesh key={`muffe-${gi}`} position={[0.02, -0.318, dz]} material={mats.windowFrame}>
                      <cylinderGeometry args={[0.02, 0.022, 0.034, 10]} />
                    </mesh>
                  ))}
                  <mesh position={[0.09, -0.78, -0.22]} material={mats.drainPipe} castShadow>
                    <cylinderGeometry args={[0.013, 0.013, 0.88, 10]} />
                  </mesh>
                  <mesh position={[0.18, -1.22, -0.22]} rotation={[0, 0, Math.PI / 2 - 0.12]} material={mats.drainPipe}>
                    <cylinderGeometry args={[0.013, 0.013, 0.22, 10]} />
                  </mesh>
                </group>
              </group>
            </WorkerBuiltElement>
            {/* NEK 400 Fuse Box -> Maja (0.00..0.35) */}
            <WorkerBuiltElement start={0.0} end={0.35} active={anim13} seatOffset={[0, 0.08, 0.08]}>
              <group position={[-0.35, 1.45, -3.55]}>
                <mesh material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.52, 0.72, 0.16]} />
                </mesh>
                {[-0.14, 0.06, 0.22].map((dy, di) => (
                  <mesh key={`din-${di}`} position={[0, dy, 0.086]} material={mats.windowFrame}>
                    <boxGeometry args={[0.42, 0.08, 0.025]} />
                  </mesh>
                ))}
                <mesh position={[-0.14, 0.22, 0.102]} material={mats.pexBlue}>
                  <boxGeometry args={[0.04, 0.03, 0.012]} />
                </mesh>
                <mesh position={[0.14, 0.22, 0.102]} material={mats.pexRed}>
                  <boxGeometry args={[0.05, 0.03, 0.012]} />
                </mesh>
                {/* Mandatory NEK 400-5-51 Circuit Directory & Compliance Documentation Pocket (Kursfortegnelse) beside Fuse Box */}
                <mesh position={[0.38, 0.08, 0.01]} material={mats.trimWhite}>
                  <boxGeometry args={[0.18, 0.25, 0.012]} />
                </mesh>
                {/* NEK 400 § 542 Main Equipotential Grounding Bar (Hovedjordskinne) + Yellow-Green PE Bonding Jumper to Ring Earth & Water Manifold */}
                <group position={[0, -0.52, 0.04]}>
                  <mesh material={mats.brass}>
                    <boxGeometry args={[0.24, 0.032, 0.025]} />
                  </mesh>
                  <mesh position={[-0.08, 0.09, 0]} material={mats.tapeGreen}>
                    <cylinderGeometry args={[0.008, 0.008, 0.18, 8]} />
                  </mesh>
                  <mesh position={[0.08, -0.45, 0]} material={mats.brass}>
                    <cylinderGeometry args={[0.008, 0.008, 0.9, 8]} />
                  </mesh>
                </group>
              </group>
              {/* Mandatory Exterior NEK 399 Utility Connection Cabinet (Utvendig tilknytningsskap / målerskap for strøm & fiber — NEK 399 / Byggforsk 554.101!) */}
              <group name="nek399-exterior-meter-cabinet" position={[-0.3, 1.18, -4.03]}>
                <mesh material={mats.galvanizedSteel} castShadow receiveShadow>
                  <boxGeometry args={[0.42, 0.64, 0.14]} />
                </mesh>
                <mesh position={[0, 0, -0.074]} material={mats.windowFrame}>
                  <boxGeometry args={[0.36, 0.56, 0.01]} />
                </mesh>
                <mesh position={[0.14, 0, -0.082]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.014, 0.014, 0.016, 10]} />
                </mesh>
                {/* Galvanized steel protective conduit sleeve shielding power & fiber risers from grade into NEK 399 cabinet */}
                <mesh position={[0, -0.92, 0.01]} material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.12, 1.24, 0.06]} />
                </mesh>
                {/* NEK 400 § 542 Exterior Copper Earth Test Clamp (Jordingsprøveklemme for måling av overgangsmotstand!) */}
                <mesh position={[-0.085, -0.78, -0.01]} material={mats.brass}>
                  <cylinderGeometry args={[0.008, 0.008, 0.85, 8]} />
                </mesh>
                <mesh position={[-0.085, -0.42, -0.02]} material={mats.brass}>
                  <boxGeometry args={[0.038, 0.055, 0.024]} />
                </mesh>
              </group>
            </WorkerBuiltElement>

            {/* 13.2 Spiro Ventilation Ducts split into 3 exact Håkon segments */}
            <group name="ventilation-ducts">
              {/* Vertical Risers, Acoustic Silencers & 50 mm Condensation-Insulated Cold-Attic Exhaust/Radon Ducts (Byggforsk 552.302 / 520.706!) -> Håkon (0.30..0.417) */}
              <WorkerBuiltElement start={0.3} end={0.417} active={anim13} seatOffset={[0, 0.09, 0]}>
                <mesh position={[-1.25, 3.25, -3.15]} material={mats.ventSupply} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 1.95, 14]} />
                </mesh>
                <mesh position={[-0.95, 3.25, -3.15]} material={mats.ventExhaust} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 1.95, 14]} />
                </mesh>
                {/* 50 mm Foil-Clad Condensation-Insulated Exhaust Duct angled cleanly under 34° North roof slope from technical chase up to roof vent hood at [-1.1, 5.74, -1.65] */}
                <mesh position={[-1.1, 3.4, -3.15]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.105, 0.105, 1.7, 14]} />
                </mesh>
                <mesh position={[-1.1, 4.88, -2.4]} rotation={[0.845, 0, 0]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.105, 0.105, 2.02, 14]} />
                </mesh>
                {[
                  [-2.85, 4.48],
                  [-2.4, 4.88],
                  [-1.95, 5.28],
                ].map(([tz, ty], ti) => (
                  <mesh key={`ex-tape-${ti}`} position={[-1.1, ty, tz]} rotation={[0.845, 0, 0]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.11, 0.11, 0.036, 14]} />
                  </mesh>
                ))}
                <mesh position={[-1.1, 5.74, -1.65]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.105, 0.105, 0.42, 12]} />
                </mesh>
                {/* Condensation-insulated Ø110 Radon Extraction Riser + Cold-Loft Inline Radon Fan (Radonvifte på kaldloft sikrer undertrykk i hele rørstrekket, Byggforsk 520.706 / TEK17 § 13-5!) */}
                <mesh position={[-0.85, 3.4, -3.15]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.088, 0.088, 1.7, 12]} />
                </mesh>
                <mesh position={[-0.85, 4.88, -2.4]} rotation={[0.845, 0, 0]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.088, 0.088, 1.95, 12]} />
                </mesh>
                <group name="cold-loft-radon-fan" position={[-0.85, 5.14, -2.14]} rotation={[0.845, 0, 0]}>
                  <mesh material={mats.stoveIron} castShadow>
                    <cylinderGeometry args={[0.135, 0.135, 0.24, 16]} />
                  </mesh>
                  <mesh position={[0.145, 0, 0]} material={mats.trimWhite}>
                    <boxGeometry args={[0.045, 0.08, 0.065]} />
                  </mesh>
                </group>
                {/* Condensation-insulated Ø110 Soil-Stack Vent Pipe (Avløpslufting over tak, TEK17 § 15-6 / Byggforsk 553.112!) routed inside technical chase & cold attic to secondary roof vent hood at [-2.9, 5.13, 2.55] */}
                <mesh position={[-1.35, 3.4, -3.15]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.052, 0.052, 1.7, 10]} />
                </mesh>
                {/* 3 Airtight PE Vapor-Barrier Pipe Collars (Dampsperremansjetter mot kaldloft, Byggforsk 525.101 / TEK17 § 14-3!) */}
                {[
                  { x: -1.1, z: -2.02, r: 0.145 },
                  { x: -0.85, z: -2.02, r: 0.125 },
                  { x: -1.35, z: -1.85, r: 0.115 },
                ].map((mc, mi) => (
                  <mesh key={`loft-vcollar-${mi}`} position={[mc.x, 5.41, mc.z]} material={mats.tapeGreen}>
                    <cylinderGeometry args={[mc.r, mc.r + 0.025, 0.022, 14]} />
                  </mesh>
                ))}
                <mesh position={[-1.35, 4.9, -2.18]} rotation={[0.98, 0, 0]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 2.34, 12]} />
                </mesh>
                <mesh position={[-2.12, 5.55, -1.2]} rotation={[0, 0, Math.PI / 2]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 1.62, 12]} />
                </mesh>
                <mesh position={[-2.9, 5.55, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 2.48, 12]} />
                </mesh>
                <mesh position={[-2.9, 5.3, 1.88]} rotation={[1.92, 0, 0]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 1.48, 12]} />
                </mesh>
                <mesh position={[-1.25, 2.7, -3.15]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.12, 0.12, 0.65, 14]} />
                </mesh>
                <mesh position={[-0.95, 2.7, -3.15]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.12, 0.12, 0.65, 14]} />
                </mesh>
              </WorkerBuiltElement>
              {/* Condensation-Insulated Fresh-Air Intake Duct + Exterior Facade Grilles -> Håkon (0.417..0.533) */}
              <WorkerBuiltElement start={0.417} end={0.533} active={anim13} seatOffset={[0, 0.08, 0]}>
                <mesh position={[-3.08, 2.64, -3.12]} rotation={[0, 0, Math.PI / 2]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.095, 0.095, 3.45, 14]} />
                </mesh>
                <mesh position={[-1.38, 2.42, -3.12]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.095, 0.095, 0.44, 14]} />
                </mesh>
                {[-4.2, -3.1, -2.0].map((tx, ti) => (
                  <mesh key={`itape-${ti}`} position={[tx, 2.64, -3.12]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.1, 0.1, 0.04, 14]} />
                  </mesh>
                ))}
                <group name="vent-fresh-air-grille" position={[-4.88, 2.64, -3.12]}>
                  <mesh material={mats.galvanizedSteel} castShadow>
                    <boxGeometry args={[0.04, 0.22, 0.22]} />
                  </mesh>
                  {[-0.06, -0.02, 0.02, 0.06].map((ly, li) => (
                    <mesh key={li} position={[-0.022, ly, 0]} rotation={[0, 0, -0.35]} material={mats.windowFrame}>
                      <boxGeometry args={[0.015, 0.016, 0.17]} />
                    </mesh>
                  ))}
                </group>
              </WorkerBuiltElement>
              {/* Horizontal Supply/Exhaust Spiro Ducts -> Håkon (0.533..0.60), followed by 5 Ceiling Diffusers one-by-one (0.58..0.65) */}
              <WorkerBuiltElement start={0.533} end={0.6} active={anim13} seatOffset={[0, 0.08, 0]}>
                <mesh position={[1.2, 2.66, -1.8]} rotation={[0, 0, Math.PI / 2]} material={mats.ventSupply}>
                  <cylinderGeometry args={[0.068, 0.068, 5.2, 12]} />
                </mesh>
                <mesh position={[2.8, 2.66, -0.15]} rotation={[Math.PI / 2, 0, 0]} material={mats.ventSupply}>
                  <cylinderGeometry args={[0.056, 0.056, 3.3, 12]} />
                </mesh>
                <mesh position={[-2.2, 2.66, -2.6]} rotation={[0, 0, Math.PI / 2]} material={mats.ventExhaust}>
                  <cylinderGeometry args={[0.058, 0.058, 2.4, 12]} />
                </mesh>
                <mesh position={[1.0, 2.66, -3.15]} rotation={[0, 0, Math.PI / 2]} material={mats.ventExhaust}>
                  <cylinderGeometry args={[0.058, 0.058, 3.8, 12]} />
                </mesh>
                <mesh position={[0.4, 5.25, -0.4]} rotation={[0, 0, Math.PI / 2]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.07, 0.07, 6.4, 12]} />
                </mesh>
              </WorkerBuiltElement>
              {[
                [2.8, 2.506, 1.45],
                [2.8, 2.506, -1.6],
                [-3.1, 2.506, -2.4],
                [-1.05, 2.506, -2.85],
                [2.2, 2.506, -2.9],
              ].map(([vx, vy, vz], idx) => (
                <BuildPieceSequence key={`vdiff-${idx}`} start={0.58} end={0.65} index={idx} total={5} active={anim13} dropY={0.05}>
                  <mesh position={[vx, vy, vz]} geometry={SHARED_INTERIOR_GEOMS.ventDiffuser} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}
              {/* 3 Balanced-Ventilation 2nd-Floor Supply Diffusers (Tilluftsventiler i 2. etg himling y = 5.34, TEK17 § 13-2) connected directly to 2nd-floor spiro duct at y = 5.25 */}
              {[-2.2, 1.1, 3.0].map((vx, idx) => (
                <BuildPieceSequence key={`vdiff-2nd-${idx}`} start={0.58} end={0.65} index={idx} total={3} active={anim13} dropY={0.05}>
                  <mesh position={[vx, 5.295, -0.4]} material={mats.spiroDuct}>
                    <cylinderGeometry args={[0.06, 0.06, 0.1, 12]} />
                  </mesh>
                  <mesh position={[vx, 5.34, -0.4]} geometry={SHARED_INTERIOR_GEOMS.ventDiffuser} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}
            </group>

            {/* 13.3 Rør-i-rør PEX (Håkon 0.65..0.825), Heat Pump & Tap (Håkon 0.825..1.00), K-rør/ELKO (Maja 0.35..0.72), Smoke Detectors (Maja 0.72..0.86), EV Charger (Maja 0.86..1.00)! */}
            <group position={[-2.05, 1.3, -2.5]}>
              {[-0.14, -0.06, 0.02, 0.1].map((dz, idx) => (
                <BuildPieceSequence key={`pex-drop-${idx}`} start={0.65} end={0.77} index={idx} total={4} active={anim13} dropY={0.05}>
                  <mesh position={[0, -0.62, dz]} material={idx % 2 === 0 ? mats.pexRed : mats.pexBlue}>
                    <cylinderGeometry args={[0.014, 0.014, 0.85, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <WorkerBuiltElement start={0.77} end={0.825} active={anim13} seatOffset={[0, 0.06, 0]}>
                <mesh position={[1.8, -0.95, -1.17]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.015, 0.015, 3.6, 8]} />
                </mesh>
                <mesh position={[1.8, -0.99, -1.17]} rotation={[0, 0, Math.PI / 2]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.015, 0.015, 3.6, 8]} />
                </mesh>
              </WorkerBuiltElement>
            </group>
            <WorkerBuiltElement start={0.825} end={1.0} active={anim13} seatOffset={[-0.08, 0.06, 0]}>
              <group name="tek17-heat-pump-outdoor" position={[-5.14, 0.68, -2.45]}>
                {/* Galvanized steel wall brackets + 4 black rubber vibration dampers (Vibrasjonsdempere, NS 8175 / TEK17 § 13-6!) */}
                <mesh position={[0.14, -0.43, -0.32]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.42, 0.04, 0.05]} />
                </mesh>
                <mesh position={[0.14, -0.43, 0.32]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.42, 0.04, 0.05]} />
                </mesh>
                {[
                  [-0.12, -0.32],
                  [0.12, -0.32],
                  [-0.12, 0.32],
                  [0.12, 0.32],
                ].map(([dx, dz], di) => (
                  <mesh key={`hpvd-${di}`} position={[dx, -0.398, dz]} material={mats.windowFrame}>
                    <cylinderGeometry args={[0.022, 0.024, 0.028, 10]} />
                  </mesh>
                ))}
                {/* Heated Galvanized Condensate Drip Pan (Dryppanne m/varmekabel) & Ø32 Condensate Drain Pipe leading clear into West gravel splash apron (Byggforsk 552.320 / 514.221!) */}
                <mesh position={[0, -0.46, 0]} material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.42, 0.024, 0.94]} />
                </mesh>
                <mesh position={[-0.08, -0.74, -0.36]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.018, 0.018, 0.56, 10]} />
                </mesh>
                <mesh position={[-0.2, -1.01, -0.36]} rotation={[0, 0, Math.PI / 2 - 0.14]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.018, 0.018, 0.28, 10]} />
                </mesh>
                <mesh material={mats.trimWhite} castShadow receiveShadow>
                  <boxGeometry args={[0.4, 0.78, 0.92]} />
                </mesh>
                {/* Sloped Aluminum Snow & Rain Hood over Outdoor Heat-Pump Unit (Varmepumpetak, Byggforsk 552.320 — protects fan from snow & icicles!) */}
                <group name="heat-pump-snow-hood" position={[0.02, 0.56, 0]}>
                  <mesh rotation={[0, 0, 0.22]} material={mats.roofMetal} castShadow>
                    <boxGeometry args={[0.56, 0.028, 1.04]} />
                  </mesh>
                  {[-0.44, 0.44].map((hz, hi) => (
                    <mesh key={`hphb-${hi}`} position={[0.16, -0.09, hz]} material={mats.galvanizedSteel}>
                      <boxGeometry args={[0.28, 0.028, 0.028]} />
                    </mesh>
                  ))}
                </group>
                <mesh position={[-0.205, 0.0, 0.1]} rotation={[0, 0, Math.PI / 2]} material={mats.stoveIron}>
                  <cylinderGeometry args={[0.29, 0.29, 0.025, 22]} />
                </mesh>
                <SpinningHeatPumpFan mats={mats} />
                {/* Weatherproof insulated refrigerant/flow conduit hood sealing West wall entry */}
                <mesh position={[0.22, -0.18, -0.38]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.038, 0.038, 0.38, 10]} />
                </mesh>
                <mesh position={[0.29, -0.18, -0.38]} material={mats.roofMetal}>
                  <boxGeometry args={[0.06, 0.13, 0.13]} />
                </mesh>
              </group>
              <group name="frostfree-garden-tap" position={[4.93, 0.58, 2.25]}>
                {/* Brushed-steel weatherproof wall escutcheon sealing facade penetration (Byggforsk 542.101) */}
                <mesh position={[-0.048, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.048, 0.048, 0.014, 14]} />
                </mesh>
                <mesh rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
                  <cylinderGeometry args={[0.016, 0.016, 0.14, 10]} />
                </mesh>
                <mesh position={[0.05, 0.04, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.028, 0.028, 0.018, 10]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
            <group position={[-0.35, 1.45, -3.55]}>
              {[-0.14, -0.04, 0.06, 0.16].map((dx, idx) => (
                <BuildPieceSequence key={`kr-${idx}`} start={0.35} end={0.5} index={idx} total={4} active={anim13} dropY={0.05}>
                  <mesh position={[dx, 0.7, 0]} material={mats.electricConduit}>
                    <cylinderGeometry args={[0.01, 0.01, 1.1, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>
            <group name="service-cavity-electrical">
              {[
                { x: 4.52, z: 2.8, boxY: 0.25 },
                { x: 4.52, z: 1.5, boxY: 1.05 },
                { x: -4.52, z: 2.2, boxY: 0.25 },
                { x: -4.52, z: 0.4, boxY: 1.05 },
              ].map((el, ei) => (
                <BuildPieceSequence key={`elko-${ei}`} start={0.5} end={0.72} index={ei} total={4} active={anim13} dropY={0.05}>
                  <group position={[el.x, 0, el.z]}>
                    <mesh position={[0, (2.48 + el.boxY) / 2, 0]} material={mats.electricConduit}>
                      <cylinderGeometry args={[0.01, 0.01, 2.48 - el.boxY, 8]} />
                    </mesh>
                    <mesh position={[0, el.boxY, 0]} geometry={SHARED_INTERIOR_GEOMS.elkoBox} material={mats.pexBlue} />
                  </group>
                </BuildPieceSequence>
              ))}
            </group>
            {[
              [0.2, 2.495, 1.0] as [number, number, number],
              [0.2, 5.34, 0.2] as [number, number, number],
              // Interlinked 230V Optical Smoke Detector inside 2nd-Floor Master Bedroom (TEK17 § 11-12: ≥ 60 dB behind closed bedroom door!)
              [2.4, 5.34, -0.8] as [number, number, number],
            ].map((spos, si) => (
              <BuildPieceSequence key={`smoke-${si}`} start={0.72} end={0.86} index={si} total={3} active={anim13} dropY={0.05}>
                <group position={spos}>
                  <mesh geometry={SHARED_INTERIOR_GEOMS.smokeBody} material={mats.trimWhite} />
                  <mesh position={[0.03, -0.02, 0.02]} geometry={SHARED_INTERIOR_GEOMS.smokeLed} material={mats.redLed} />
                </group>
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.86} end={1.0} active={anim13} seatOffset={[-0.08, 0, 0]}>
              <group name="ev-wallbox-charger" position={[-4.94, 1.32, 2.85]}>
                <mesh material={mats.stoveIron} castShadow>
                  <boxGeometry args={[0.12, 0.34, 0.22]} />
                </mesh>
                <mesh position={[-0.065, 0.06, 0]} material={mats.cyanLed}>
                  <boxGeometry args={[0.01, 0.02, 0.12]} />
                </mesh>
                <mesh position={[-0.05, -0.26, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.drainPipe}>
                  <torusGeometry args={[0.14, 0.018, 8, 18]} />
                </mesh>
                {/* Type-2 EV Charging Cable Holster Bracket (Kabelholder) beneath Wallbox */}
                <mesh position={[-0.03, -0.24, 0]} material={mats.boltSteel}>
                  <boxGeometry args={[0.055, 0.07, 0.06]} />
                </mesh>
              </group>
              {/* Weatherproof IP44 Twin Exterior Power Outlet (Utestikk ved hovedinngang, NEK 400) */}
              <mesh position={[-0.55, 0.62, 3.98]} material={mats.windowFrame}>
                <boxGeometry args={[0.085, 0.095, 0.045]} />
              </mesh>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 14: Våtrom i 100 % BVN-kronologi — Lars, Ingrid & Håkon!     */}
      {/* ================================================================= */}
      {step >= 14 && layers.interior && (
        <StepGroup stepId={14} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-14-wetroom-bathroom">
            {/* 14.1A1 9 Individual 15 mm Konstruksjonskryssfiner Backing Sheets (~1.2 m wide, BVN 41.201 spikerslag for vegghengt WC, servant & dusj!) -> Lars (0.00..0.06) */}
            <BuildPieceSequence start={0.0} end={0.06} index={0} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-4.518, 1.24, -3.005]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.015, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={1} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-4.518, 1.24, -1.835]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.015, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={2} total={9} active={anim14} dropY={0.05}>
              <mesh position={[0, 0, -3.612]} geometry={bathNorthWestSheetGeom} material={mats.subfloorWood} receiveShadow />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={3} total={9} active={anim14} dropY={0.05}>
              <mesh position={[0, 0, -3.612]} geometry={bathNorthEastSheetGeom} material={mats.subfloorWood} receiveShadow />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={4} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-2.032, 1.24, -3.005]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.015, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={5} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-2.032, 1.24, -1.835]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.015, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={6} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-3.895, 1.24, -1.228]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[1.19, 2.44, 0.015]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={7} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-3.16, 1.24, -1.228]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.28, 2.44, 0.015]} />
              </mesh>
              <mesh position={[-2.6, 2.26, -1.228]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.88, 0.4, 0.015]} />
              </mesh>
              <mesh position={[-2.12, 1.24, -1.228]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[0.12, 2.44, 0.015]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.0} end={0.06} index={8} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-4.366, 0.595, -1.62]} material={mats.subfloorWood} castShadow receiveShadow>
                <boxGeometry args={[0.225, 1.12, 0.6]} />
              </mesh>
            </BuildPieceSequence>

            {/* 14.1A2 9 Individual Green Våtromsgips Sheets (12,5 mm) screwed sheet-by-sheet over the 15 mm plywood -> Lars (0.06..0.12) */}
            <BuildPieceSequence start={0.06} end={0.12} index={0} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-4.49, 1.24, -3.005]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.016, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={1} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-4.49, 1.24, -1.835]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.016, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={2} total={9} active={anim14} dropY={0.05}>
              <mesh position={[0, 0, -3.584]} geometry={bathNorthWestSheetGeom} material={mats.wetroomBoard} receiveShadow />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={3} total={9} active={anim14} dropY={0.05}>
              <mesh position={[0, 0, -3.584]} geometry={bathNorthEastSheetGeom} material={mats.wetroomBoard} receiveShadow />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={4} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-2.056, 1.24, -3.005]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.0125, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={5} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-2.056, 1.24, -1.835]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.0125, 2.44, 1.17]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={6} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-3.895, 1.24, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[1.19, 2.44, 0.0125]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={7} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-3.16, 1.24, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.28, 2.44, 0.0125]} />
              </mesh>
              <mesh position={[-2.6, 2.26, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.88, 0.4, 0.0125]} />
              </mesh>
              <mesh position={[-2.12, 1.24, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.12, 2.44, 0.0125]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.06} end={0.12} index={8} total={9} active={anim14} dropY={0.05}>
              <mesh position={[-4.36, 0.6, -1.62]} material={mats.wetroomBoard} castShadow receiveShadow>
                <boxGeometry args={[0.24, 1.14, 0.62]} />
              </mesh>
            </BuildPieceSequence>

            {/* 14.1B 1:50 Sloped Screed, HC Waterproof Door Curb (≤ 25 mm) & Drain Housing -> Ingrid (0.12..0.22) */}
            <WorkerBuiltElement start={0.12} end={0.22} active={anim14} seatOffset={[0, -0.05, 0]}>
              <mesh position={[-3.28, 0.016, -2.42]} material={mats.concrete} receiveShadow>
                <boxGeometry args={[2.42, 0.024, 2.32]} />
              </mesh>
              <mesh position={[-2.6, 0.022, -1.2]} material={mats.concrete} receiveShadow>
                <boxGeometry args={[0.88, 0.024, 0.11]} />
              </mesh>
              <mesh position={[-3.75, 0.026, -2.95]} material={mats.drainPipe}>
                <cylinderGeometry args={[0.095, 0.085, 0.028, 16]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 14.2A Slukmansjett & Clamping Ring -> Ingrid (0.22..0.28) */}
            <WorkerBuiltElement start={0.22} end={0.28} active={anim14} seatOffset={[0, 0.05, 0]}>
              <group position={[-3.75, 0.036, -2.95]}>
                <mesh material={mats.radonMembrane}>
                  <boxGeometry args={[0.42, 0.005, 0.42]} />
                </mesh>
                <mesh position={[0, 0.006, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <torusGeometry args={[0.082, 0.01, 8, 20]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
            {/* 14.2B Complete Corner Bands & All 7 Pipe Collars -> Ingrid (0.28..0.34) */}
            <WorkerBuiltElement start={0.28} end={0.34} active={anim14} seatOffset={[0.04, 0.04, 0.04]}>
              <mesh position={[-4.468, 0.075, -2.42]} material={mats.tapeGreen}>
                <boxGeometry args={[0.014, 0.11, 2.32]} />
              </mesh>
              <mesh position={[-3.28, 0.075, -3.548]} material={mats.tapeGreen}>
                <boxGeometry args={[2.42, 0.11, 0.014]} />
              </mesh>
              <mesh position={[-2.068, 0.075, -2.42]} material={mats.tapeGreen}>
                <boxGeometry args={[0.014, 0.11, 2.32]} />
              </mesh>
              <mesh position={[-3.76, 0.075, -1.266]} material={mats.tapeGreen}>
                <boxGeometry args={[1.46, 0.11, 0.014]} />
              </mesh>
              <mesh position={[-2.12, 0.075, -1.266]} material={mats.tapeGreen}>
                <boxGeometry args={[0.12, 0.11, 0.014]} />
              </mesh>
              <mesh position={[-2.6, 0.036, -1.245]} material={mats.tapeGreen}>
                <boxGeometry args={[0.88, 0.024, 0.014]} />
              </mesh>
              <mesh position={[-4.468, 1.22, -3.548]} material={mats.tapeGreen}>
                <boxGeometry args={[0.046, 2.36, 0.046]} />
              </mesh>
              <mesh position={[-2.068, 1.22, -3.548]} material={mats.tapeGreen}>
                <boxGeometry args={[0.046, 2.36, 0.046]} />
              </mesh>
              <mesh position={[-4.468, 1.22, -1.266]} material={mats.tapeGreen}>
                <boxGeometry args={[0.046, 2.36, 0.046]} />
              </mesh>
              <mesh position={[-2.068, 1.22, -1.266]} material={mats.tapeGreen}>
                <boxGeometry args={[0.046, 2.36, 0.046]} />
              </mesh>
              {[-3.825, -3.675].map((px, pi) => (
                <mesh key={`sh-mc-${pi}`} position={[px, 1.12, -3.552]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.11, 0.11, 0.01]} />
                </mesh>
              ))}
              {[-2.55, -2.45].map((px, pi) => (
                <mesh key={`vn-mc-${pi}`} position={[px, 0.56, -3.552]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.095, 0.095, 0.01]} />
                </mesh>
              ))}
              <mesh name="vanity-waste-pipe-collar" position={[-2.5, 0.34, -3.552]} material={mats.radonMembrane}>
                <boxGeometry args={[0.11, 0.11, 0.01]} />
              </mesh>
              <mesh name="wc-waste-pipe-collar" position={[-4.236, 0.24, -1.62]} material={mats.radonMembrane}>
                <boxGeometry args={[0.01, 0.16, 0.16]} />
              </mesh>
              <mesh name="wc-flush-pipe-collar" position={[-4.236, 0.38, -1.62]} material={mats.radonMembrane}>
                <boxGeometry args={[0.01, 0.11, 0.11]} />
              </mesh>
            </WorkerBuiltElement>
            {/* 14.2C 2-Coat Floor Membrane (0.34..0.41) & Wall Membrane (0.41..0.48) -> Ingrid */}
            <WorkerBuiltElement start={0.34} end={0.41} active={anim14} seatOffset={[0, 0.02, 0]}>
              <mesh position={[-3.28, 0.034, -2.42]} material={mats.wetroomMembrane}>
                <boxGeometry args={[2.42, 0.01, 2.32]} />
              </mesh>
              <mesh position={[-2.6, 0.033, -1.2]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.88, 0.016, 0.116]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.41} end={0.48} active={anim14} seatOffset={[0.03, 0, 0.03]}>
              <mesh position={[-4.476, 1.24, -2.42]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.012, 2.42, 2.32]} />
              </mesh>
              <mesh position={[0, 0, -3.568]} geometry={bathNorthWallGeom} material={mats.wetroomMembrane} />
              <mesh position={[-2.064, 1.24, -2.42]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.006, 2.42, 2.32]} />
              </mesh>
              <mesh position={[-3.76, 1.24, -1.262]} material={mats.wetroomMembrane}>
                <boxGeometry args={[1.46, 2.42, 0.006]} />
              </mesh>
              <mesh position={[-2.6, 2.26, -1.262]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.88, 0.4, 0.006]} />
              </mesh>
              <mesh position={[-2.12, 1.24, -1.262]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.12, 2.42, 0.006]} />
              </mesh>
              <mesh position={[-4.354, 0.6, -1.62]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.252, 1.15, 0.632]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 14.3A Wall Tiles -> Ingrid (0.48..0.573) */}
            {[0.34, 0.945, 1.55, 2.155].map((cy, ci) => (
              <BuildPieceSequence key={`bath-wtile-course-${ci}`} start={0.48} end={0.54} index={ci} total={4} active={anim14} dropY={0.04}>
                <mesh position={[-4.462, cy, -2.42]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[0.016, 0.596, 2.3]} />
                </mesh>
                <mesh position={[-2.07, cy, -2.42]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[0.016, 0.596, 2.3]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.54} end={0.573} active={anim14} seatOffset={[0.04, 0, 0.04]}>
              <mesh position={[0, 0, -3.552]} geometry={bathNorthWallGeom} material={mats.wetroomTile} receiveShadow />
              <group name="bath-tiled-window-reveal" position={[-3.1, 1.7, -3.68]}>
                <mesh position={[0, -0.395, 0]} rotation={[0.07, 0, 0]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[0.8, 0.018, 0.28]} />
                </mesh>
                <mesh position={[0, 0.395, 0]} material={mats.wetroomTile}>
                  <boxGeometry args={[0.8, 0.018, 0.28]} />
                </mesh>
                <mesh position={[-0.395, 0, 0]} material={mats.wetroomTile}>
                  <boxGeometry args={[0.018, 0.8, 0.28]} />
                </mesh>
                <mesh position={[0.395, 0, 0]} material={mats.wetroomTile}>
                  <boxGeometry args={[0.018, 0.8, 0.28]} />
                </mesh>
              </group>
              <mesh position={[-3.76, 1.25, -1.268]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[1.46, 2.42, 0.016]} />
              </mesh>
              <mesh position={[-2.6, 2.26, -1.268]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[0.88, 0.4, 0.016]} />
              </mesh>
              <mesh position={[-2.12, 1.25, -1.268]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[0.12, 2.42, 0.016]} />
              </mesh>
              <mesh position={[-4.345, 0.61, -1.62]} material={mats.wetroomTile} castShadow receiveShadow>
                <boxGeometry args={[0.268, 1.16, 0.648]} />
              </mesh>
              <mesh position={[-4.208, 0.078, -1.62]} material={mats.windowFrame}>
                <boxGeometry args={[0.01, 0.02, 0.34]} />
              </mesh>
              <mesh position={[-4.21, 1.192, -1.62]} material={mats.boltSteel}>
                <boxGeometry args={[0.014, 0.014, 0.654]} />
              </mesh>
              <mesh position={[-4.21, 0.61, -1.294]} material={mats.boltSteel}>
                <boxGeometry args={[0.014, 1.168, 0.014]} />
              </mesh>
              <mesh position={[-4.21, 0.61, -1.946]} material={mats.boltSteel}>
                <boxGeometry args={[0.014, 1.168, 0.014]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 14.3B 16 Individual 60×60 cm Floor Tiles (0.573..0.648) & Stainless Shower Drain Grate (0.648..0.66) -> Ingrid */}
            {BATH_FLOOR_TILES.map((tile, i) => (
              <BuildPieceSequence key={`bath-ftile-${i}`} start={0.573} end={0.648} index={i} total={16} active={anim14} dropY={0.05}>
                <mesh
                  position={[tile.x, tile.isDrain ? 0.046 : 0.049, tile.z]}
                  geometry={SHARED_INTERIOR_GEOMS.bathFloorTile}
                  material={mats.wetroomTile}
                  receiveShadow
                />
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.648} end={0.66} active={anim14} seatOffset={[0, 0.04, 0]}>
              <mesh position={[-3.75, 0.06, -2.95]} material={mats.boltSteel} castShadow>
                <boxGeometry args={[0.18, 0.008, 0.18]} />
              </mesh>
              {[-0.05, -0.025, 0, 0.025, 0.05].map((dz, di) => (
                <mesh key={`h-dslot-${di}`} position={[-3.75, 0.065, -2.95 + dz]} material={mats.windowFrame}>
                  <boxGeometry args={[0.135, 0.003, 0.01]} />
                </mesh>
              ))}
            </WorkerBuiltElement>

            {/* 14.3B2 Unbundled Solid Oak HC Bathroom Threshold (0.66..0.69) -> Lars kneeling in hallway [-2.6, 0.02, -0.68]! */}
            <WorkerBuiltElement start={0.66} end={0.69} active={anim14} seatOffset={[0, 0.04, 0]}>
              <mesh position={[-2.6, 0.042, -1.2]} material={mats.oakStair} castShadow receiveShadow>
                <boxGeometry args={[0.9, 0.016, 0.125]} />
              </mesh>
            </WorkerBuiltElement>

            {/* 14.3C Silicone Corner Beads around ALL 4 Bathroom Perimeter Walls -> Ingrid (0.66..0.76) */}
            {[
              { pos: [-4.448, 1.24, -3.528] as [number, number, number], rot: [0, 0, 0] as [number, number, number], len: 2.38 },
              { pos: [-2.082, 1.24, -3.528] as [number, number, number], rot: [0, 0, 0] as [number, number, number], len: 2.38 },
              { pos: [-3.28, 0.064, -3.528] as [number, number, number], rot: [0, 0, Math.PI / 2] as [number, number, number], len: 2.36 },
              { pos: [-4.448, 0.064, -2.42] as [number, number, number], rot: [Math.PI / 2, 0, 0] as [number, number, number], len: 2.26 },
              { pos: [-2.082, 0.064, -2.42] as [number, number, number], rot: [Math.PI / 2, 0, 0] as [number, number, number], len: 2.26 },
              { pos: [-3.76, 0.064, -1.28] as [number, number, number], rot: [0, 0, Math.PI / 2] as [number, number, number], len: 1.44 },
            ].map((bead, bi) => (
              <BuildPieceSequence key={`silicone-${bi}`} start={0.66} end={0.76} index={bi} total={6} active={anim14} dropY={0.03}>
                <mesh position={bead.pos} rotation={bead.rot} material={mats.trimWhite}>
                  <cylinderGeometry args={[0.009, 0.009, bead.len, 8]} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 14.4A Floating Solid Oak Bathroom Vanity Unbundled Piece-by-Piece -> Lars screws carcass (0.76..0.82) & twin oak drawer fronts (0.82..0.88)! */}
            <group position={[-2.5, 0.72, -3.29]}>
              <WorkerBuiltElement start={0.76} end={0.82} active={anim14} seatOffset={[0, 0.06, 0.07]}>
                <mesh position={[0, 0, -0.01]} material={mats.oakStair} castShadow receiveShadow>
                  <boxGeometry args={[0.78, 0.48, 0.42]} />
                </mesh>
              </WorkerBuiltElement>
              {[-0.118, 0.118].map((dy, di) => (
                <BuildPieceSequence key={`oak-vanity-drawer-${di}`} start={0.82} end={0.88} index={di} total={2} active={anim14} dropY={0.04}>
                  <mesh position={[0, dy, 0.211]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[0.774, 0.226, 0.022]} />
                  </mesh>
                  <mesh position={[0, dy + 0.082, 0.229]} material={mats.boltSteel}>
                    <boxGeometry args={[0.24, 0.012, 0.016]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* Porcelain Basin & Backlit LED Mirror -> Ingrid (0.88..1.00) */}
              <WorkerBuiltElement start={0.88} end={1.0} active={anim14} seatOffset={[0, 0.06, 0.06]}>
                <mesh position={[0, 0.26, 0]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.8, 0.055, 0.46]} />
                </mesh>
                <mesh position={[0, 0.85, -0.22]} material={mats.mirrorGlass}>
                  <boxGeometry args={[0.74, 0.68, 0.02]} />
                </mesh>
                <mesh position={[0, 0.85, -0.232]} material={mats.warmLed}>
                  <boxGeometry args={[0.78, 0.72, 0.01]} />
                </mesh>
              </WorkerBuiltElement>
              {/* Vanity Mixer Tap & Chrome P-Trap -> Håkon (0.88..1.00) */}
              <WorkerBuiltElement start={0.88} end={1.0} active={anim14} seatOffset={[0, 0.05, 0.05]}>
                <mesh position={[0, 0.34, -0.14]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.016, 0.02, 0.14, 10]} />
                </mesh>
                <mesh position={[0, -0.32, -0.08]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.018, 0.018, 0.16, 10]} />
                </mesh>
                <mesh position={[0, -0.38, -0.15]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.018, 0.018, 0.16, 10]} />
                </mesh>
              </WorkerBuiltElement>
            </group>

            {/* 14.4B Wall-Hung WC -> Håkon (0.76..0.88) & Shower Glass/Thermostatic Rain Shower/Towel Rail -> Håkon (0.88..1.00) */}
            <WorkerBuiltElement start={0.76} end={0.88} active={anim14} seatOffset={[0.07, 0.04, 0]}>
              <group position={[-4.02, 0.44, -1.62]}>
                <mesh position={[-0.08, 0, 0]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.3, 0.3, 0.34]} />
                </mesh>
                <mesh position={[0.09, -0.01, 0]} material={mats.trimWhite} castShadow>
                  <cylinderGeometry args={[0.165, 0.13, 0.29, 16]} />
                </mesh>
              </group>
              <mesh position={[-4.205, 1.04, -1.62]} material={mats.boltSteel}>
                <boxGeometry args={[0.014, 0.14, 0.22]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.88} end={1.0} active={anim14} seatOffset={[0, 0.07, 0.07]}>
              <group position={[-3.05, 1.06, -3.05]}>
                <mesh material={mats.windowGlass}>
                  <boxGeometry args={[0.015, 2.0, 0.96]} />
                </mesh>
                <mesh position={[0, 0, -0.47]} material={mats.windowFrame}>
                  <boxGeometry args={[0.028, 2.02, 0.028]} />
                </mesh>
                <mesh position={[0, -0.992, 0]} material={mats.boltSteel}>
                  <boxGeometry args={[0.026, 0.024, 0.96]} />
                </mesh>
                <mesh position={[-0.7, 0.94, 0.42]} rotation={[0, 0, Math.PI / 2]} material={mats.windowFrame}>
                  <cylinderGeometry args={[0.009, 0.009, 1.4, 8]} />
                </mesh>
              </group>
              <group position={[-3.75, 1.12, -3.49]}>
                <mesh rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel} castShadow>
                  <cylinderGeometry args={[0.024, 0.024, 0.24, 12]} />
                </mesh>
                <mesh position={[0, 0.48, 0.03]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.012, 0.012, 0.98, 10]} />
                </mesh>
                <mesh position={[0, 0.96, 0.24]} material={mats.boltSteel} castShadow>
                  <cylinderGeometry args={[0.13, 0.13, 0.016, 18]} />
                </mesh>
                <mesh position={[0.08, 0.26, 0.05]} rotation={[0.25, 0, -0.15]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.014, 0.009, 0.18, 8]} />
                </mesh>
              </group>
              <group position={[-4.41, 1.38, -2.18]}>
                {[-0.18, 0.18].map((tz, ti) => (
                  <mesh key={`htrv-${ti}`} position={[0, 0, tz]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.01, 0.01, 0.76, 8]} />
                  </mesh>
                ))}
                {[-0.26, -0.1, 0.06, 0.22].map((ty, ti) => (
                  <mesh key={`htrh-${ti}`} position={[0, ty, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.008, 0.008, 0.38, 8]} />
                  </mesh>
                ))}
              </group>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 15: Stenderverk/Gips -> Parkett -> Dører/List -> Kjøkken/Trapp*/}
      {/* ================================================================= */}
      {step >= 15 && layers.interior && (
        <StepGroup stepId={15} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-15-interior-pipe-stairs">
            {/* ============================================================= */}
            {/* 15.1A (0.00..0.14): 2nd-Floor 48×98 Partition Framing (0.00..0.06) + 1st & 2nd Floor Drywall Sheets (NO wood doors/trims/baseboards before parquet!) */}
            {/* ============================================================= */}
            <group name="second-floor-partition-wood-framing">
              {[
                { pos: [0.452, 2.834, -1.615] as [number, number, number], size: [0.092, 0.048, 3.93] as [number, number, number] },
                { pos: [0.452, 3.52, -3.5] as [number, number, number], size: [0.092, 1.32, 0.048] as [number, number, number] },
                { pos: [0.452, 3.74, -2.85] as [number, number, number], size: [0.092, 1.76, 0.048] as [number, number, number] },
                { pos: [0.452, 3.96, -2.2] as [number, number, number], size: [0.092, 2.2, 0.048] as [number, number, number] },
                { pos: [0.452, 4.084, -1.55] as [number, number, number], size: [0.092, 2.45, 0.048] as [number, number, number] },
                { pos: [0.452, 4.084, -0.9] as [number, number, number], size: [0.092, 2.45, 0.048] as [number, number, number] },
                { pos: [0.452, 4.084, 0.326] as [number, number, number], size: [0.092, 2.45, 0.048] as [number, number, number] },
                { pos: [0.452, 4.084, 1.3] as [number, number, number], size: [0.092, 2.45, 0.048] as [number, number, number] },
                { pos: [0.452, 4.92, 0.815] as [number, number, number], size: [0.092, 0.098, 0.96] as [number, number, number] },
              ].map((st, si) => (
                <BuildPieceSequence key={`p2-stud-${si}`} start={0.0} end={0.06} index={si} total={10} active={anim15} dropY={0.06}>
                  <mesh position={st.pos} material={mats.spruceWood} castShadow>
                    <boxGeometry args={st.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <BuildPieceSequence start={0.0} end={0.06} index={9} total={10} active={anim15} dropY={0.06}>
                <mesh position={[0.452, 5.335, -0.25]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.092, 0.048, 3.14]} />
                </mesh>
                <mesh position={[0.452, 4.73, -2.71]} rotation={[-0.593, 0, 0]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.092, 0.048, 2.16]} />
                </mesh>
              </BuildPieceSequence>
            </group>

            {/* 1st-Floor Ceiling Drywall (7 sequential panels 0.00..0.10) + 6 Recessed LED Downlights (0.10..0.14) */}
            <group name="first-floor-finished-ceiling">
              {[
                { pos: [-0.17, 2.523, 0] as [number, number, number], size: [2.1, 0.016, 7.22] as [number, number, number] },
                { pos: [3.01, 2.523, 0] as [number, number, number], size: [2.98, 0.016, 7.22] as [number, number, number] },
                { pos: [1.2, 2.523, -2.265] as [number, number, number], size: [0.64, 0.016, 2.69] as [number, number, number] },
                { pos: [1.2, 2.523, 1.665] as [number, number, number], size: [0.64, 0.016, 3.89] as [number, number, number] },
                { pos: [-2.86, 2.523, -1.61] as [number, number, number], size: [3.28, 0.016, 3.98] as [number, number, number] },
                { pos: [-2.86, 2.523, 3.02] as [number, number, number], size: [3.28, 0.016, 1.2] as [number, number, number] },
                { pos: [-4.06, 2.523, 1.4] as [number, number, number], size: [0.9, 0.016, 1.98] as [number, number, number] },
              ].map((panel, pi) => (
                <BuildPieceSequence key={`c1-drywall-${pi}`} start={0.0} end={0.1} index={pi} total={7} active={anim15} dropY={0.04}>
                  <mesh position={panel.pos} material={mats.drywall} receiveShadow>
                    <boxGeometry args={panel.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[
                [1.8, -2.5],
                [3.3, -2.5],
                [3.4, 0.2],
                [3.4, 1.75],
                [0.4, 1.75],
                [-0.2, -1.8],
              ].map(([lx, lz], li) => (
                <BuildPieceSequence key={`cspot-${li}`} start={0.1} end={0.14} index={li} total={6} active={anim15} dropY={0.04}>
                  <group position={[lx, 2.506, lz]}>
                    <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                    <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                  </group>
                </BuildPieceSequence>
              ))}
            </group>

            {/* 1st-Floor Wall Drywall Sheets (Sheet-by-Sheet 0.02..0.11, cleanly framed around Bathroom & Teknisk rom doorways!) + R30 Column Gypsum */}
            {[
              { pos: [4.484, 1.27, 2.22] as [number, number, number], size: [0.024, 2.5, 2.86] as [number, number, number] },
              { pos: [4.484, 1.27, -2.22] as [number, number, number], size: [0.024, 2.5, 2.86] as [number, number, number] },
              { pos: [4.484, 0.43, 0] as [number, number, number], size: [0.024, 0.86, 1.62] as [number, number, number] },
              { pos: [4.484, 2.31, 0] as [number, number, number], size: [0.024, 0.42, 1.62] as [number, number, number] },
              { pos: [3.68, 1.27, -3.584] as [number, number, number], size: [1.72, 2.5, 0.024] as [number, number, number] },
              { pos: [2.0, 0.5, -3.584] as [number, number, number], size: [1.64, 1.0, 0.024] as [number, number, number] },
              { pos: [2.0, 2.31, -3.584] as [number, number, number], size: [1.64, 0.42, 0.024] as [number, number, number] },
              { pos: [-0.43, 1.27, -3.584] as [number, number, number], size: [3.17, 2.5, 0.024] as [number, number, number] },
            ].map((dw, di) => (
              <BuildPieceSequence key={`w1e-dw-${di}`} start={0.02} end={0.11} index={di} total={8} active={anim15} dropY={0.04}>
                <mesh position={dw.pos} material={mats.drywall} receiveShadow>
                  <boxGeometry args={dw.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {[
              { pos: [-1.948, 1.27, -2.36] as [number, number, number], size: [0.016, 2.5, 2.44] as [number, number, number] },
              { pos: [-3.745, 1.27, -1.148] as [number, number, number], size: [1.45, 2.5, 0.016] as [number, number, number] },
              { pos: [-2.6, 2.295, -1.148] as [number, number, number], size: [0.84, 0.45, 0.016] as [number, number, number] },
              { pos: [-2.06, 1.27, -1.148] as [number, number, number], size: [0.24, 2.5, 0.016] as [number, number, number] },
              { pos: [-0.02, 1.27, -2.94] as [number, number, number], size: [0.1, 2.5, 1.38] as [number, number, number] },
              { pos: [-1.7, 1.27, -2.26] as [number, number, number], size: [0.48, 2.5, 0.1] as [number, number, number] },
              { pos: [-1.05, 2.295, -2.26] as [number, number, number], size: [0.82, 0.45, 0.1] as [number, number, number] },
              { pos: [-0.305, 1.27, -2.26] as [number, number, number], size: [0.67, 2.5, 0.1] as [number, number, number] },
              { pos: [-4.484, 1.27, 1.22] as [number, number, number], size: [0.024, 2.5, 4.86] as [number, number, number] },
            ].map((dw, di) => (
              <BuildPieceSequence key={`w1w-dw-${di}`} start={0.02} end={0.11} index={di} total={9} active={anim15} dropY={0.04}>
                <mesh position={dw.pos} material={mats.drywall} receiveShadow>
                  <boxGeometry args={dw.size} />
                </mesh>
              </BuildPieceSequence>
            ))}

            <WorkerBuiltElement start={0.06} end={0.11} active={anim15} seatOffset={[0, 0.05, 0]}>
              <mesh position={[0, 0, 3.572]} geometry={frontDrywallGeom} material={mats.drywall} receiveShadow />
              {/* R 30 Fire-Protected 15 mm Branngips enclosing ALL THREE load-bearing HEB 200 steel columns (baseboard collars installed post-parquet!) */}
              {[
                { x: -0.2, w: 0.16, d: 0.16 },
                { x: -4.48, w: 0.16, d: 0.16 },
                { x: 4.62, w: 0.15, d: 0.14 },
              ].map((col, ci) => (
                <mesh key={`r30-col-dw-${ci}`} position={[col.x, 1.27, 0]} material={mats.drywall} castShadow receiveShadow>
                  <boxGeometry args={[col.w, 2.5, col.d]} />
                </mesh>
              ))}
            </WorkerBuiltElement>

            {/* 4 ELKO Faceplates, HRV/Thermostat Wall Controllers & Teknisk Rom Tiled Wet-Zone Floor (0.105..0.14) */}
            {[
              { x: 4.468, y: 0.25, z: 2.8 },
              { x: 4.468, y: 1.05, z: 1.5 },
              { x: -4.468, y: 0.25, z: 2.2 },
              { x: -4.468, y: 1.05, z: 0.4 },
            ].map((sw, si) => (
              <BuildPieceSequence key={`elko-plate-${si}`} start={0.105} end={0.14} index={si} total={4} active={anim15} dropY={0.03}>
                <mesh position={[sw.x, sw.y, sw.z]} material={mats.trimWhite}>
                  <boxGeometry args={[0.012, 0.084, 0.084]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.105} end={0.14} active={anim15} seatOffset={[0, 0.04, 0]}>
              <mesh position={[-1.01, 0.02, -2.94]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[1.92, 0.022, 1.28]} />
              </mesh>
              <mesh position={[-1.05, 0.036, -2.28]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.88, 0.035, 0.045]} />
              </mesh>
              <group position={[-0.45, 1.48, -2.2]}>
                <mesh material={mats.trimWhite}>
                  <boxGeometry args={[0.11, 0.085, 0.018]} />
                </mesh>
                <mesh position={[0, 0.006, 0.011]} material={mats.cyanLed}>
                  <boxGeometry args={[0.072, 0.042, 0.004]} />
                </mesh>
              </group>
              <group position={[-2.05, 1.42, -1.13]}>
                <mesh material={mats.trimWhite}>
                  <boxGeometry args={[0.082, 0.082, 0.018]} />
                </mesh>
                <mesh position={[0, 0.006, 0.011]} material={mats.warmLed}>
                  <boxGeometry args={[0.048, 0.032, 0.004]} />
                </mesh>
              </group>
            </WorkerBuiltElement>

            {/* 2nd-Floor Ceiling, Knee-Wall, Gable & Partition Drywall Skins + 5 Loft LED Downlights -> Henrik (0.06..0.14) */}
            {[
              { pos: [0, 3.5, -3.568] as [number, number, number], rot: [0, 0, 0] as [number, number, number], size: [9.2, 1.38, 0.024] as [number, number, number] },
              { pos: [0, 3.5, 3.568] as [number, number, number], rot: [0, 0, 0] as [number, number, number], size: [9.2, 1.38, 0.024] as [number, number, number] },
              { pos: [0, 4.72, -2.76] as [number, number, number], rot: [-0.593, 0, 0] as [number, number, number], size: [9.18, 0.024, 2.12] as [number, number, number] },
              { pos: [0, 4.72, 2.76] as [number, number, number], rot: [0.593, 0, 0] as [number, number, number], size: [9.18, 0.024, 2.12] as [number, number, number] },
              { pos: [0, 5.36, 0] as [number, number, number], rot: [0, 0, 0] as [number, number, number], size: [9.18, 0.025, 3.88] as [number, number, number] },
            ].map((sheet, si) => (
              <BuildPieceSequence key={`c2-drywall-${si}`} start={0.06} end={0.1} index={si} total={5} active={anim15} dropY={0.04}>
                <mesh position={sheet.pos} rotation={sheet.rot} material={mats.drywall} receiveShadow>
                  <boxGeometry args={sheet.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.09} end={0.125} active={anim15} seatOffset={[0, 0.05, 0]}>
              <mesh position={[4.525, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={gableDrywallGeom} material={mats.drywall} receiveShadow />
              <mesh position={[-4.525, 0, 0]} rotation={[0, Math.PI / 2, 0]} geometry={gableDrywallGeom} material={mats.drywall} receiveShadow />
              {/* Dual 13 mm Drywall Skins cladding both sides of the 48×98 timber partition studs + Over-Door Header */}
              <mesh position={[0.415, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={partitionWall2SkinGeom} material={mats.drywall} castShadow receiveShadow />
              <mesh position={[0.502, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={partitionWall2SkinGeom} material={mats.drywall} castShadow receiveShadow />
              <mesh position={[0.452, 5.13, 0.815]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.1, 0.45, 0.98]} />
              </mesh>
              <mesh position={[-1.06, 3.55, -3.15]} material={mats.drywall} castShadow receiveShadow>
                <boxGeometry args={[0.72, 1.48, 0.44]} />
              </mesh>
              {[
                { x: 0.395, y: 3.82, z: 0.18 },
                { x: 0.509, y: 3.82, z: 0.18 },
              ].map((sw2, s2i) => (
                <mesh key={`elko2-${s2i}`} position={[sw2.x, sw2.y, sw2.z]} material={mats.trimWhite}>
                  <boxGeometry args={[0.012, 0.084, 0.084]} />
                </mesh>
              ))}
            </WorkerBuiltElement>
            {[
              [-2.5, -0.6],
              [-0.25, -0.6],
              [1.6, 0.9],
              [2.6, -0.6],
              [2.6, 1.0],
            ].map(([lx, lz], li) => (
              <BuildPieceSequence key={`l2spot-${li}`} start={0.12} end={0.14} index={li} total={5} active={anim15} dropY={0.04}>
                <group position={[lx, 5.344, lz]}>
                  <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                  <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                </group>
              </BuildPieceSequence>
            ))}

            {/* ============================================================= */}
            {/* 15.1B (0.14..0.28): 1st & 2nd Floor Ullpapp Underlayment (0.14..0.16) + PlankByPlankParquet (195×1800×14 mm InstancedMesh, 0.16..0.28)! */}
            {/* ============================================================= */}
            <WorkerBuiltElement start={0.14} end={0.16} active={anim15} seatOffset={[0, 0.025, 0]}>
              {/* 1st-Floor Acoustic Wool Felt Underlayment (Ullpapp, trimmed clear of Bathroom, Tech Room & ≥100 mm around Chimney) */}
              <mesh position={[3.0, 0.007, -0.01]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[2.96, 0.004, 7.14]} />
              </mesh>
              <mesh position={[0.42, 0.007, -0.01]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[0.84, 0.004, 7.14]} />
              </mesh>
              <mesh position={[1.19, 0.007, -2.42]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[0.64, 0.004, 2.3]} />
              </mesh>
              <mesh position={[1.19, 0.007, 1.8]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[0.64, 0.004, 3.5]} />
              </mesh>
              <mesh position={[-1.0, 0.007, 0.68]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[1.98, 0.004, 5.76]} />
              </mesh>
              <mesh position={[-3.24, 0.007, 1.21]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[2.46, 0.004, 4.7]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.14} end={0.16} active={anim15} seatOffset={[0, 0.025, 0]}>
              {/* 2nd-Floor Acoustic Wool Felt Underlayment (Ullpapp, trimmed clear of Stairwell, Tech Chase & ≥100 mm around Chimney) */}
              <mesh position={[-0.135, 2.804, 0]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[2.0, 0.004, 7.08]} />
              </mesh>
              <mesh position={[3.01, 2.804, 0]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[2.98, 0.004, 7.08]} />
              </mesh>
              <mesh position={[1.2, 2.804, -2.24]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[0.64, 0.004, 2.6]} />
              </mesh>
              <mesh position={[1.2, 2.804, 1.64]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[0.64, 0.004, 3.82]} />
              </mesh>
              <mesh position={[-2.95, 2.804, -1.58]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[3.1, 0.004, 3.92]} />
              </mesh>
              <mesh position={[-2.86, 2.804, 2.98]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[3.28, 0.004, 1.12]} />
              </mesh>
              <mesh position={[-4.06, 2.804, 1.41]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[0.88, 0.004, 2.02]} />
              </mesh>
            </WorkerBuiltElement>

            {/* Single-Draw-Call Staggered 195×1800×14 mm Oak Parquet on 1st Floor & 2nd Floor! */}
            <PlankByPlankParquet
              start={0.16}
              end={0.28}
              baseY={0.018}
              zones={PARQUET_1ST_ZONES}
              cutouts={PARQUET_1ST_CUTOUTS}
              active={anim15}
              material={mats.parquet}
            />
            <PlankByPlankParquet
              start={0.16}
              end={0.28}
              baseY={2.815}
              zones={PARQUET_2ND_ZONES}
              cutouts={PARQUET_2ND_CUTOUTS}
              active={anim15}
              material={mats.parquet}
            />

            {/* ============================================================= */}
            {/* 15.1C (0.28..0.42): Strict Post-Parquet Doors, Thresholds, Window Utforinger, Gerikter & Fixed Fotlister (≤ 4.5 m, ZERO Doorway-Blocking Baseboards!) */}
            {/* ============================================================= */}
            {/* EIRIK (0): 14 Post-Parquet East Window Trims, Split ≤ 4.4 m Baseboards & East Column Baseboard Collar */}
            <group name="eirik-post-parquet-trims">
              {/* 0..1: East Window Utforinger -> Gerikter */}
              <BuildPieceSequence start={0.28} end={0.42} index={0} total={14} active={anim15} dropY={0.04}>
                <group position={[4.468, 1.475, 0]}>
                  <mesh position={[0.14, 0.62, 0]} material={mats.trimWhite}><boxGeometry args={[0.28, 0.02, 1.6]} /></mesh>
                  <mesh position={[0.14, -0.62, 0]} material={mats.trimWhite}><boxGeometry args={[0.28, 0.02, 1.6]} /></mesh>
                  <mesh position={[0.14, 0, -0.795]} material={mats.trimWhite}><boxGeometry args={[0.28, 1.24, 0.02]} /></mesh>
                  <mesh position={[0.14, 0, 0.795]} material={mats.trimWhite}><boxGeometry args={[0.28, 1.24, 0.02]} /></mesh>
                </group>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={1} total={14} active={anim15} dropY={0.04}>
                <group position={[4.468, 1.475, 0]}>
                  <mesh position={[0, 0.655, 0]} material={mats.trimWhite}><boxGeometry args={[0.022, 0.075, 1.74]} /></mesh>
                  <mesh position={[0, -0.655, 0]} material={mats.trimWhite}><boxGeometry args={[0.022, 0.075, 1.74]} /></mesh>
                  <mesh position={[0, 0, -0.835]} material={mats.trimWhite}><boxGeometry args={[0.022, 1.38, 0.075]} /></mesh>
                  <mesh position={[0, 0, 0.835]} material={mats.trimWhite}><boxGeometry args={[0.022, 1.38, 0.075]} /></mesh>
                </group>
              </BuildPieceSequence>
              {/* 2..3: Kitchen Window Utforinger -> Gerikter */}
              <BuildPieceSequence start={0.28} end={0.42} index={2} total={14} active={anim15} dropY={0.04}>
                <group position={[2.0, 1.55, -3.568]}>
                  <mesh position={[0, 0.545, -0.14]} material={mats.trimWhite}><boxGeometry args={[1.6, 0.02, 0.28]} /></mesh>
                  <mesh position={[0, -0.545, -0.14]} material={mats.trimWhite}><boxGeometry args={[1.6, 0.02, 0.28]} /></mesh>
                  <mesh position={[-0.795, 0, -0.14]} material={mats.trimWhite}><boxGeometry args={[0.02, 1.09, 0.28]} /></mesh>
                  <mesh position={[0.795, 0, -0.14]} material={mats.trimWhite}><boxGeometry args={[0.02, 1.09, 0.28]} /></mesh>
                </group>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={3} total={14} active={anim15} dropY={0.04}>
                <group position={[2.0, 1.55, -3.568]}>
                  <mesh position={[0, 0.58, 0]} material={mats.trimWhite}><boxGeometry args={[1.74, 0.075, 0.022]} /></mesh>
                  <mesh position={[0, -0.58, 0]} material={mats.trimWhite}><boxGeometry args={[1.74, 0.075, 0.022]} /></mesh>
                  <mesh position={[-0.835, 0, 0]} material={mats.trimWhite}><boxGeometry args={[0.075, 1.22, 0.022]} /></mesh>
                  <mesh position={[0.835, 0, 0]} material={mats.trimWhite}><boxGeometry args={[0.075, 1.22, 0.022]} /></mesh>
                </group>
              </BuildPieceSequence>
              {/* 4..7: Front Living Room Windows #1 & #2 Utforinger -> Gerikter */}
              {[1.6, 3.4].map((wx, wi) => (
                <React.Fragment key={`fwin-seq-${wi}`}>
                  <BuildPieceSequence start={0.28} end={0.42} index={4 + wi * 2} total={14} active={anim15} dropY={0.04}>
                    <group position={[wx, 1.475, 3.568]}>
                      <mesh position={[0, 0.62, 0.13]} material={mats.trimWhite}><boxGeometry args={[1.4, 0.02, 0.24]} /></mesh>
                      <mesh position={[0, -0.62, 0.13]} material={mats.trimWhite}><boxGeometry args={[1.4, 0.02, 0.24]} /></mesh>
                      <mesh position={[-0.695, 0, 0.13]} material={mats.trimWhite}><boxGeometry args={[0.02, 1.24, 0.24]} /></mesh>
                      <mesh position={[0.695, 0, 0.13]} material={mats.trimWhite}><boxGeometry args={[0.02, 1.24, 0.24]} /></mesh>
                    </group>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.28} end={0.42} index={5 + wi * 2} total={14} active={anim15} dropY={0.04}>
                    <group position={[wx, 1.475, 3.568]}>
                      <mesh position={[0, 0.655, 0]} material={mats.trimWhite}><boxGeometry args={[1.54, 0.075, 0.022]} /></mesh>
                      <mesh position={[0, -0.655, 0]} material={mats.trimWhite}><boxGeometry args={[1.54, 0.075, 0.022]} /></mesh>
                      <mesh position={[-0.735, 0, 0]} material={mats.trimWhite}><boxGeometry args={[0.075, 1.38, 0.022]} /></mesh>
                      <mesh position={[0.735, 0, 0]} material={mats.trimWhite}><boxGeometry args={[0.075, 1.38, 0.022]} /></mesh>
                    </group>
                  </BuildPieceSequence>
                </React.Fragment>
              ))}
              {/* 8..12: Split ≤ 4.40 m East, North & Front-East Baseboards + 13: East R30 Column Baseboard Collar */}
              {[
                { pos: [2.25, 0.055, -3.568] as [number, number, number], size: [4.4, 0.065, 0.016] as [number, number, number] },
                { pos: [4.468, 0.055, -1.79] as [number, number, number], size: [0.016, 0.065, 3.58] as [number, number, number] },
                { pos: [4.468, 0.055, 1.79] as [number, number, number], size: [0.016, 0.065, 3.58] as [number, number, number] },
                { pos: [0.625, 0.055, 3.562] as [number, number, number], size: [2.59, 0.065, 0.016] as [number, number, number] },
                { pos: [3.215, 0.055, 3.562] as [number, number, number], size: [2.59, 0.065, 0.016] as [number, number, number] },
                { pos: [4.62, 0.055, 0] as [number, number, number], size: [0.166, 0.065, 0.156] as [number, number, number] },
              ].map((bb, bi) => (
                <BuildPieceSequence key={`eirik-bb-${bi}`} start={0.28} end={0.42} index={8 + bi} total={14} active={anim15} dropY={0.03}>
                  <mesh position={bb.pos} material={mats.trimWhite}>
                    <boxGeometry args={bb.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>

            {/* LARS (3): 20 Post-Parquet Doors (Teknisk rom + Bathroom M9), Entrance Casing, Doorway-Split Baseboards & Center/West Column Collars */}
            <group name="lars-post-parquet-doors-and-baseboards">
              {/* 0..4: Teknisk rom Oak Threshold + Door Leaf + 3 Gerikter */}
              <BuildPieceSequence start={0.28} end={0.42} index={0} total={20} active={anim15} dropY={0.03}>
                <mesh position={[-1.05, 0.058, -2.24]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[0.88, 0.018, 0.115]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={1} total={20} active={anim15} dropY={0.05}>
                {/* Teknisk rom door swung 75° outward on West hinge so workers pass cleanly through open doorway! */}
                <group position={[-1.46, 1.078, -2.18]} rotation={[0, -1.28, 0]}>
                  <mesh position={[0.41, 0, 0]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[0.82, 1.97, 0.045]} />
                  </mesh>
                  <mesh position={[0.71, -0.06, 0.04]} material={mats.boltSteel}>
                    <boxGeometry args={[0.11, 0.02, 0.045]} />
                  </mesh>
                  <mesh position={[0.71, -0.06, -0.04]} material={mats.boltSteel}>
                    <boxGeometry args={[0.11, 0.02, 0.045]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={2} total={20} active={anim15} dropY={0.04}>
                <mesh position={[-1.49, 1.07, -2.185]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={3} total={20} active={anim15} dropY={0.04}>
                <mesh position={[-0.61, 1.07, -2.185]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={4} total={20} active={anim15} dropY={0.04}>
                <mesh position={[-1.05, 2.095, -2.185]} material={mats.trimWhite}>
                  <boxGeometry args={[0.95, 0.068, 0.026]} />
                </mesh>
              </BuildPieceSequence>

              {/* 5..8: Bathroom M9 Door Leaf (swung 78° open outward per BVN emergency egress so workers never clip through closed door!) + 3 Gerikter */}
              <BuildPieceSequence start={0.28} end={0.42} index={5} total={20} active={anim15} dropY={0.05}>
                <group position={[-3.02, 1.078, -1.12]} rotation={[0, -1.34, 0]}>
                  <mesh position={[0.42, 0, 0]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[0.84, 1.97, 0.045]} />
                  </mesh>
                  <mesh position={[0.73, -0.06, 0.04]} material={mats.boltSteel}>
                    <boxGeometry args={[0.11, 0.02, 0.045]} />
                  </mesh>
                  <mesh position={[0.73, -0.06, -0.04]} material={mats.boltSteel}>
                    <boxGeometry args={[0.11, 0.02, 0.045]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={6} total={20} active={anim15} dropY={0.04}>
                <mesh position={[-3.05, 1.07, -1.125]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={7} total={20} active={anim15} dropY={0.04}>
                <mesh position={[-2.15, 1.07, -1.125]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.28} end={0.42} index={8} total={20} active={anim15} dropY={0.04}>
                <mesh position={[-2.6, 2.095, -1.125]} material={mats.trimWhite}>
                  <boxGeometry args={[0.97, 0.068, 0.026]} />
                </mesh>
              </BuildPieceSequence>

              {/* 9: Entrance Door Interior Gerikter */}
              <BuildPieceSequence start={0.28} end={0.42} index={9} total={20} active={anim15} dropY={0.04}>
                <group position={[-1.2, 1.06, 3.568]}>
                  <mesh position={[0, 1.07, 0]} material={mats.trimWhite}><boxGeometry args={[1.14, 0.075, 0.022]} /></mesh>
                  <mesh position={[-0.535, 0.02, 0]} material={mats.trimWhite}><boxGeometry args={[0.075, 2.1, 0.022]} /></mesh>
                  <mesh position={[0.535, 0.02, 0]} material={mats.trimWhite}><boxGeometry args={[0.075, 2.1, 0.022]} /></mesh>
                </group>
              </BuildPieceSequence>

              {/* 10..18: Fixed Doorway-Split Baseboards (ZERO doorway blockage at Teknisk rom X∈[-1.53..-0.57] & Bathroom X∈[-3.09..-2.11], all ≤ 2.76 m!) */}
              {[
                { pos: [-1.735, 0.055, -2.2] as [number, number, number], size: [0.41, 0.065, 0.016] as [number, number, number] },
                { pos: [-0.265, 0.055, -2.2] as [number, number, number], size: [0.61, 0.065, 0.016] as [number, number, number] },
                { pos: [0.04, 0.055, -2.94] as [number, number, number], size: [0.016, 0.065, 1.38] as [number, number, number] },
                { pos: [-1.93, 0.055, -1.67] as [number, number, number], size: [0.016, 0.065, 1.08] as [number, number, number] },
                { pos: [-3.775, 0.055, -1.13] as [number, number, number], size: [1.37, 0.065, 0.016] as [number, number, number] },
                { pos: [-2.02, 0.055, -1.13] as [number, number, number], size: [0.18, 0.065, 0.016] as [number, number, number] },
                { pos: [-4.468, 0.055, 0.04] as [number, number, number], size: [0.016, 0.065, 2.36] as [number, number, number] },
                { pos: [-4.468, 0.055, 2.4] as [number, number, number], size: [0.016, 0.065, 2.36] as [number, number, number] },
                { pos: [-3.12, 0.055, 3.562] as [number, number, number], size: [2.76, 0.065, 0.016] as [number, number, number] },
              ].map((bb, bi) => (
                <BuildPieceSequence key={`lars-bb-${bi}`} start={0.28} end={0.42} index={10 + bi} total={20} active={anim15} dropY={0.03}>
                  <mesh position={bb.pos} material={mats.trimWhite}>
                    <boxGeometry args={bb.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* 19: Center & West R30 Steel Column Baseboard Collars */}
              <BuildPieceSequence start={0.28} end={0.42} index={19} total={20} active={anim15} dropY={0.03}>
                <mesh position={[-0.2, 0.055, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.176, 0.065, 0.176]} />
                </mesh>
                <mesh position={[-4.48, 0.055, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.176, 0.065, 0.176]} />
                </mesh>
              </BuildPieceSequence>
            </group>

            {/* HENRIK (2): 16 Post-Parquet 2nd-Floor Bedroom Door, Escape-Window Utforinger & Gerikter, and Split ≤ 4.5 m Baseboards */}
            <group name="henrik-post-parquet-doors-and-trims">
              {/* 0: Bedroom Door Jamb (North + South + Top Jamb) */}
              <BuildPieceSequence start={0.28} end={0.42} index={0} total={16} active={anim15} dropY={0.04}>
                <mesh position={[0.452, 3.86, 0.365]} material={mats.trimWhite}><boxGeometry args={[0.115, 2.08, 0.036]} /></mesh>
                <mesh position={[0.452, 3.86, 1.275]} material={mats.trimWhite}><boxGeometry args={[0.115, 2.08, 0.036]} /></mesh>
                <mesh position={[0.452, 4.885, 0.82]} material={mats.trimWhite}><boxGeometry args={[0.115, 0.036, 0.946]} /></mesh>
              </BuildPieceSequence>
              {/* 1: Solid Oak Bedroom Threshold */}
              <BuildPieceSequence start={0.28} end={0.42} index={1} total={16} active={anim15} dropY={0.03}>
                <mesh position={[0.452, 2.826, 0.82]} material={mats.oakStair}>
                  <boxGeometry args={[0.11, 0.014, 0.92]} />
                </mesh>
              </BuildPieceSequence>
              {/* 2: 70°-Open White Bedroom Door Leaf + Brushed-Steel Handles */}
              <BuildPieceSequence start={0.28} end={0.42} index={2} total={16} active={anim15} dropY={0.05}>
                <group position={[0.48, 3.84, 0.39]} rotation={[0, -0.35, 0]}>
                  <mesh position={[0.41, 0, 0]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[0.82, 2.0, 0.042]} />
                  </mesh>
                  <mesh position={[0.72, -0.04, 0.036]} material={mats.boltSteel}>
                    <boxGeometry args={[0.1, 0.018, 0.04]} />
                  </mesh>
                  <mesh position={[0.72, -0.04, -0.036]} material={mats.boltSteel}>
                    <boxGeometry args={[0.1, 0.018, 0.04]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
              {/* 3: Bedroom Doorway Gerikter (West & East faces) */}
              <BuildPieceSequence start={0.28} end={0.42} index={3} total={16} active={anim15} dropY={0.04}>
                {[0.394, 0.51].map((gx, gi) => (
                  <group key={`b2-ger-${gi}`} position={[gx, 3.86, 0.82]}>
                    <mesh position={[0, 0, -0.475]} material={mats.trimWhite}><boxGeometry args={[0.018, 2.12, 0.065]} /></mesh>
                    <mesh position={[0, 0, 0.475]} material={mats.trimWhite}><boxGeometry args={[0.018, 2.12, 0.065]} /></mesh>
                    <mesh position={[0, 1.045, 0]} material={mats.trimWhite}><boxGeometry args={[0.018, 0.065, 1.015]} /></mesh>
                  </group>
                ))}
              </BuildPieceSequence>

              {/* 4..7: 2nd-Floor East & West Escape-Window Reveal Boards (Utforinger) + Casings (Gerikter) */}
              {[4.495, -4.495].map((gx, gi) => {
                const outward = gi === 0 ? 1 : -1;
                return (
                  <React.Fragment key={`g2win-seq-${gi}`}>
                    <BuildPieceSequence start={0.28} end={0.42} index={4 + gi * 2} total={16} active={anim15} dropY={0.04}>
                      <group position={[gx + outward * 0.13, 4.09, 0]}>
                        <mesh position={[0, 0.61, 0]} material={mats.trimWhite}><boxGeometry args={[0.26, 0.02, 1.12]} /></mesh>
                        <mesh position={[0, -0.61, 0]} material={mats.trimWhite}><boxGeometry args={[0.26, 0.02, 1.12]} /></mesh>
                        <mesh position={[0, 0, -0.555]} material={mats.trimWhite}><boxGeometry args={[0.26, 1.22, 0.02]} /></mesh>
                        <mesh position={[0, 0, 0.555]} material={mats.trimWhite}><boxGeometry args={[0.26, 1.22, 0.02]} /></mesh>
                      </group>
                    </BuildPieceSequence>
                    <BuildPieceSequence start={0.28} end={0.42} index={5 + gi * 2} total={16} active={anim15} dropY={0.04}>
                      <group>
                        <mesh position={[gx, 4.74, 0]} material={mats.trimWhite}><boxGeometry args={[0.022, 0.075, 1.28]} /></mesh>
                        <mesh position={[gx, 3.44, 0]} material={mats.trimWhite}><boxGeometry args={[0.022, 0.075, 1.28]} /></mesh>
                        <mesh position={[gx, 4.09, -0.6]} material={mats.trimWhite}><boxGeometry args={[0.022, 1.3, 0.075]} /></mesh>
                        <mesh position={[gx, 4.09, 0.6]} material={mats.trimWhite}><boxGeometry args={[0.022, 1.3, 0.075]} /></mesh>
                      </group>
                    </BuildPieceSequence>
                  </React.Fragment>
                );
              })}

              {/* 8..13: Split ≤ 4.50 m Knee-Wall & Partition Baseboards */}
              {[
                { pos: [2.25, 2.852, -3.55] as [number, number, number], size: [4.5, 0.062, 0.016] as [number, number, number] },
                { pos: [-2.25, 2.852, -3.55] as [number, number, number], size: [4.5, 0.062, 0.016] as [number, number, number] },
                { pos: [2.25, 2.852, 3.55] as [number, number, number], size: [4.5, 0.062, 0.016] as [number, number, number] },
                { pos: [-2.25, 2.852, 3.55] as [number, number, number], size: [4.5, 0.062, 0.016] as [number, number, number] },
                { pos: [0.508, 2.852, -1.64] as [number, number, number], size: [0.014, 0.062, 3.96] as [number, number, number] },
                { pos: [0.398, 2.852, -1.64] as [number, number, number], size: [0.014, 0.062, 3.96] as [number, number, number] },
              ].map((bb, bi) => (
                <BuildPieceSequence key={`henrik-bb-${bi}`} start={0.28} end={0.42} index={8 + bi} total={16} active={anim15} dropY={0.03}>
                  <mesh position={bb.pos} material={mats.trimWhite}>
                    <boxGeometry args={bb.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}

              {/* 14..15: East & West Gable Split ≤ 3.55 m Baseboards + 800W Panel Heaters */}
              {[4.495, -4.495].map((gx, gi) => {
                const inward = gi === 0 ? -1 : 1;
                return (
                  <BuildPieceSequence key={`henrik-gbb-${gi}`} start={0.28} end={0.42} index={14 + gi} total={16} active={anim15} dropY={0.03}>
                    <mesh position={[gx, 2.852, -1.77]} material={mats.trimWhite}><boxGeometry args={[0.016, 0.062, 3.52]} /></mesh>
                    <mesh position={[gx, 2.852, 1.77]} material={mats.trimWhite}><boxGeometry args={[0.016, 0.062, 3.52]} /></mesh>
                    <group position={[gx + inward * 0.045, 3.12, 0]}>
                      <mesh material={mats.trimWhite} castShadow><boxGeometry args={[0.055, 0.34, 0.88]} /></mesh>
                      <mesh position={[inward * 0.028, 0.12, 0.34]} material={mats.windowFrame}><boxGeometry args={[0.008, 0.04, 0.08]} /></mesh>
                    </group>
                  </BuildPieceSequence>
                );
              })}
            </group>

            {/* ============================================================= */}
            {/* 15.1D (0.42..0.56): 10-Piece Scandinavian Kitchen -> Eirik (0): Tall Tower -> 5× 0.67m Lower Carcasses -> 40mm Oak Counter -> Upper -> Sink -> Hood */}
            {/* ============================================================= */}
            <group name="norwegian-kitchen" position={[2.65, 0, -3.28]}>
              {/* 0: Tall Integrated Fridge & Wall Oven Tower */}
              <BuildPieceSequence start={0.42} end={0.56} index={0} total={10} active={anim15} dropY={0.06}>
                <group name="kitchen-tall-tower" position={[-2.12, 1.15, 0]}>
                  <mesh material={mats.windowFrame} castShadow receiveShadow>
                    <boxGeometry args={[0.86, 2.28, 0.62]} />
                  </mesh>
                  <mesh position={[-0.02, 0, 0.312]} material={mats.stoveIron}>
                    <boxGeometry args={[0.01, 2.22, 0.008]} />
                  </mesh>
                  <mesh position={[-0.08, 0.25, 0.324]} material={mats.boltSteel}>
                    <boxGeometry args={[0.016, 0.38, 0.018]} />
                  </mesh>
                  <mesh position={[-0.08, -0.45, 0.324]} material={mats.boltSteel}>
                    <boxGeometry args={[0.016, 0.32, 0.018]} />
                  </mesh>
                  <group position={[0.2, 0.06, 0.312]}>
                    <mesh material={mats.stoveIron}><boxGeometry args={[0.38, 0.44, 0.014]} /></mesh>
                    <mesh position={[0, 0.16, 0.01]} material={mats.galvanizedSteel}><boxGeometry args={[0.34, 0.055, 0.008]} /></mesh>
                    <mesh position={[0, 0.16, 0.016]} material={mats.cyanLed}><boxGeometry args={[0.07, 0.016, 0.004]} /></mesh>
                    <mesh position={[0, 0.09, 0.024]} material={mats.boltSteel}><boxGeometry args={[0.3, 0.016, 0.022]} /></mesh>
                  </group>
                </group>
              </BuildPieceSequence>

              {/* 1..5: 5 Individual 0.67 m Wooden Base Cabinet Carcasses (World X = 1.31, 1.98, 2.65, 3.32, 3.99) */}
              {[-1.34, -0.67, 0.0, 0.67, 1.34].map((cx, ci) => (
                <BuildPieceSequence key={`k-carcass-${ci}`} start={0.42} end={0.56} index={1 + ci} total={10} active={anim15} dropY={0.05}>
                  <group position={[cx, 0, 0]}>
                    <mesh position={[0, 0.44, 0]} material={mats.windowFrame} castShadow receiveShadow>
                      <boxGeometry args={[0.664, 0.86, 0.62]} />
                    </mesh>
                    <mesh position={[0, 0.72, 0.318]} material={mats.boltSteel}>
                      <boxGeometry args={[0.26, 0.014, 0.018]} />
                    </mesh>
                    <mesh position={[0, 0.42, 0.318]} material={mats.boltSteel}>
                      <boxGeometry args={[0.26, 0.014, 0.018]} />
                    </mesh>
                    {ci === 1 && (
                      <mesh position={[0, 0.036, 0.314]} material={mats.tek17Circle}>
                        <boxGeometry args={[0.62, 0.012, 0.012]} />
                      </mesh>
                    )}
                    {ci === 2 && (
                      <mesh name="kitchen-leak-drip-tray" position={[0.12, 0.012, 0.04]} material={mats.trimWhite}>
                        <boxGeometry args={[0.64, 0.014, 0.58]} />
                      </mesh>
                    )}
                  </group>
                </BuildPieceSequence>
              ))}

              {/* 6: Solid 40 mm Oak Countertop */}
              <BuildPieceSequence start={0.42} end={0.56} index={6} total={10} active={anim15} dropY={0.05}>
                <mesh position={[0, 0.89, 0.01]} material={mats.oakStair} castShadow receiveShadow>
                  <boxGeometry args={[3.4, 0.042, 0.65]} />
                </mesh>
              </BuildPieceSequence>

              {/* 7: Upper Wall Cabinet & Warm LED Task Strip */}
              <BuildPieceSequence start={0.42} end={0.56} index={7} total={10} active={anim15} dropY={0.05}>
                <mesh position={[1.38, 1.92, -0.1]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.62, 0.72, 0.36]} />
                </mesh>
                <mesh position={[1.38, 1.552, -0.1]} material={mats.warmLed}>
                  <boxGeometry args={[0.54, 0.012, 0.035]} />
                </mesh>
              </BuildPieceSequence>

              {/* 8: Backsplash Tile, Stainless Sink, Gooseneck Tap, Waterguard Switch & Espresso Machine */}
              <BuildPieceSequence start={0.42} end={0.56} index={8} total={10} active={anim15} dropY={0.04}>
                <mesh position={[0.72, 1.28, -0.282]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[1.9, 0.72, 0.016]} />
                </mesh>
                <mesh position={[-0.65, 0.916, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.68, 0.012, 0.44]} />
                </mesh>
                <mesh position={[-0.65, 1.05, -0.22]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.014, 0.016, 0.28, 10]} />
                </mesh>
                <mesh position={[-0.65, 1.18, -0.14]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.012, 0.012, 0.17, 10]} />
                </mesh>
                <mesh position={[-0.46, 0.945, -0.21]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.014, 0.016, 0.055, 10]} />
                </mesh>
                <group position={[-0.08, 1.18, -0.28]}>
                  <mesh material={mats.trimWhite}><boxGeometry args={[0.065, 0.065, 0.016]} /></mesh>
                  <mesh position={[0, 0.008, 0.01]} material={mats.cyanLed}><boxGeometry args={[0.018, 0.012, 0.004]} /></mesh>
                </group>
                <group position={[-1.35, 0.91, -0.06]}>
                  <mesh position={[0, 0.15, 0]} material={mats.stoveIron} castShadow><boxGeometry args={[0.22, 0.3, 0.24]} /></mesh>
                  <mesh position={[0, 0.22, 0.125]} material={mats.galvanizedSteel}><boxGeometry args={[0.16, 0.06, 0.014]} /></mesh>
                  <mesh position={[0, 0.045, 0.1]} material={mats.trimWhite}><cylinderGeometry args={[0.032, 0.028, 0.07, 10]} /></mesh>
                </group>
              </BuildPieceSequence>

              {/* 9: 60 cm Induction Cooktop, Extractor Hood, Komfyrvakt, EI30 Grease Duct & Fire Blanket */}
              <BuildPieceSequence start={0.42} end={0.56} index={9} total={10} active={anim15} dropY={0.05}>
                <mesh position={[0.72, 0.916, 0]} material={mats.stoveIron}>
                  <boxGeometry args={[0.64, 0.01, 0.52]} />
                </mesh>
                {[
                  [0.57, -0.11],
                  [0.87, -0.11],
                  [0.57, 0.11],
                  [0.87, 0.11],
                ].map(([cx, cz], ci) => (
                  <mesh key={`cz-${ci}`} position={[cx, 0.923, cz]} rotation={[-Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
                    <ringGeometry args={[0.068, 0.078, 18]} />
                  </mesh>
                ))}
                <mesh position={[0.72, 1.78, -0.04]} material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.68, 0.22, 0.48]} />
                </mesh>
                <group position={[0.72, 1.655, 0.14]}>
                  <mesh material={mats.trimWhite}><boxGeometry args={[0.095, 0.026, 0.05]} /></mesh>
                  <mesh position={[0, -0.015, 0.01]} material={mats.greenLed}><boxGeometry args={[0.028, 0.008, 0.018]} /></mesh>
                </group>
                <mesh position={[0.72, 2.18, -0.14]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.24, 0.62, 0.24]} />
                </mesh>
                <mesh position={[0.72, 2.32, -0.44]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.075, 0.075, 0.56, 12]} />
                </mesh>
                <group name="kitchen-exterior-grease-grille" position={[0.72, 2.32, -0.705]}>
                  <mesh material={mats.galvanizedSteel} castShadow><boxGeometry args={[0.22, 0.22, 0.036]} /></mesh>
                  {[-0.055, -0.018, 0.018, 0.055].map((ly, li) => (
                    <mesh key={`kgg-${li}`} position={[0, ly, -0.02]} rotation={[0.35, 0, 0]} material={mats.windowFrame}>
                      <boxGeometry args={[0.16, 0.014, 0.014]} />
                    </mesh>
                  ))}
                </group>
                <group name="tek17-kitchen-fire-blanket" position={[1.805, 1.44, 0.83]} rotation={[0, -Math.PI / 2, 0]}>
                  <mesh material={mats.blowerDoorRed} castShadow><boxGeometry args={[0.18, 0.26, 0.038]} /></mesh>
                  <mesh position={[-0.03, -0.15, 0]} material={mats.trimWhite}><boxGeometry args={[0.014, 0.06, 0.008]} /></mesh>
                  <mesh position={[0.03, -0.15, 0]} material={mats.trimWhite}><boxGeometry args={[0.014, 0.06, 0.008]} /></mesh>
                </group>
              </BuildPieceSequence>
            </group>

            {/* ============================================================= */}
            {/* 15.1E (0.42..0.54): 10-Piece 1st-Floor Oak Joinery & Furniture -> Lars (3) */}
            {/* ============================================================= */}
            <group name="first-floor-oak-joinery-furniture">
              {/* 0: Oak Hallway Bench + 1: Wall-Mounted Oak Coat Rail */}
              <group name="scandi-hallway-bench" position={[-4.24, 0.03, 2.85]}>
                <BuildPieceSequence start={0.42} end={0.54} index={0} total={10} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.44, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[0.38, 0.038, 1.05]} />
                  </mesh>
                  <mesh position={[0, 0.16, 0]} material={mats.galvanizedSteel}>
                    <boxGeometry args={[0.32, 0.02, 0.96]} />
                  </mesh>
                  {[
                    [-0.15, -0.46],
                    [0.15, -0.46],
                    [-0.15, 0.46],
                    [0.15, 0.46],
                  ].map(([bx, bz], bi) => (
                    <mesh key={`hbl-${bi}`} position={[bx, 0.22, bz]} geometry={SHARED_INTERIOR_GEOMS.chairLeg} material={mats.windowFrame} />
                  ))}
                </BuildPieceSequence>
                <BuildPieceSequence start={0.42} end={0.54} index={1} total={10} active={anim15} dropY={0.04}>
                  <mesh position={[-0.22, 1.58, 0]} material={mats.oakStair}>
                    <boxGeometry args={[0.024, 0.08, 0.92]} />
                  </mesh>
                  {[-0.32, -0.11, 0.11, 0.32].map((pz, pi) => (
                    <mesh key={`peg-${pi}`} position={[-0.18, 1.58, pz]} rotation={[0, 0, Math.PI / 2]} material={mats.windowFrame}>
                      <cylinderGeometry args={[0.012, 0.012, 0.055, 8]} />
                    </mesh>
                  ))}
                </BuildPieceSequence>
              </group>

              {/* 2: Solid Oak Dining Table & Pendant + 3..6: 4 Individual Oak Dining Chairs */}
              <group name="scandi-dining-vignette" position={[3.18, 0.03, -1.68]}>
                <BuildPieceSequence start={0.42} end={0.54} index={2} total={10} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.74, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[1.24, 0.04, 0.76]} />
                  </mesh>
                  {[
                    [-0.54, -0.31],
                    [0.54, -0.31],
                    [-0.54, 0.31],
                    [0.54, 0.31],
                  ].map(([dx, dz], di) => (
                    <mesh key={`dtl-${di}`} position={[dx, 0.36, dz]} geometry={SHARED_INTERIOR_GEOMS.diningLeg} material={mats.oakStair} castShadow />
                  ))}
                  <group position={[0, 2.02, 0]}>
                    <mesh position={[0, 0.24, 0]} material={mats.stoveIron}><cylinderGeometry args={[0.006, 0.006, 0.48, 6]} /></mesh>
                    <mesh material={mats.stoveIron} castShadow><coneGeometry args={[0.2, 0.14, 16, 1, true]} /></mesh>
                    <mesh position={[0, -0.035, 0]} material={mats.warmLed}><sphereGeometry args={[0.045, 10, 10]} /></mesh>
                  </group>
                </BuildPieceSequence>
                {[
                  { x: -0.32, z: -0.44, rotY: 0 },
                  { x: 0.32, z: -0.44, rotY: 0 },
                  { x: -0.32, z: 0.44, rotY: Math.PI },
                  { x: 0.32, z: 0.44, rotY: Math.PI },
                ].map((ch, ci) => (
                  <BuildPieceSequence key={`dch-${ci}`} start={0.42} end={0.54} index={3 + ci} total={10} active={anim15} dropY={0.05}>
                    <group position={[ch.x, 0, ch.z]} rotation={[0, ch.rotY, 0]}>
                      <mesh position={[0, 0.45, 0]} geometry={SHARED_INTERIOR_GEOMS.chairSeat} material={mats.oakStair} castShadow />
                      <mesh position={[0, 0.65, -0.18]} geometry={SHARED_INTERIOR_GEOMS.chairBack} material={mats.sofaFabric} castShadow />
                      {[
                        [-0.16, -0.16],
                        [0.16, -0.16],
                        [-0.16, 0.16],
                        [0.16, 0.16],
                      ].map(([lx, lz], li) => (
                        <mesh key={li} position={[lx, 0.22, lz]} geometry={SHARED_INTERIOR_GEOMS.chairLeg} material={mats.oakStair} />
                      ))}
                    </group>
                  </BuildPieceSequence>
                ))}
              </group>

              {/* 7: Oak Coffee Table & Rug -> 8: 3-Seater Nordic Sofa -> 9: Oak Media Console, 55" TV, Plant & Fire Extinguisher */}
              <group name="scandi-living-vignette" position={[2.45, 0.03, 1.25]}>
                <BuildPieceSequence start={0.42} end={0.54} index={7} total={10} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.005, 0]} material={mats.rugFabric} receiveShadow>
                    <boxGeometry args={[2.3, 0.012, 1.7]} />
                  </mesh>
                  <group position={[-0.3, 0.22, -0.25]}>
                    <mesh position={[0, 0.2, 0]} material={mats.oakStair} castShadow receiveShadow>
                      <boxGeometry args={[1.05, 0.038, 0.62]} />
                    </mesh>
                    <mesh position={[-0.18, 0.235, 0.04]} rotation={[0, 0.18, 0]} material={mats.trimWhite}>
                      <boxGeometry args={[0.26, 0.03, 0.19]} />
                    </mesh>
                    <mesh position={[0.22, 0.255, -0.06]} material={mats.trimWhite}>
                      <cylinderGeometry args={[0.042, 0.042, 0.075, 10]} />
                    </mesh>
                    <mesh position={[0.22, 0.3, -0.06]} material={mats.warmLed}>
                      <sphereGeometry args={[0.018, 8, 8]} />
                    </mesh>
                    {[
                      [-0.44, -0.24],
                      [0.44, -0.24],
                      [-0.44, 0.24],
                      [0.44, 0.24],
                    ].map(([lx, lz], li) => (
                      <mesh key={`ctl-${li}`} position={[lx, 0.0, lz]} material={mats.oakStair} castShadow>
                        <cylinderGeometry args={[0.02, 0.016, 0.4, 8]} />
                      </mesh>
                    ))}
                  </group>
                  <group position={[-0.3, 2.12, -0.25]}>
                    <mesh position={[0, 0.22, 0]} material={mats.stoveIron}><cylinderGeometry args={[0.006, 0.006, 0.46, 6]} /></mesh>
                    <mesh material={mats.stoveIron} castShadow><coneGeometry args={[0.24, 0.16, 18, 1, true]} /></mesh>
                    <mesh position={[0, -0.04, 0]} material={mats.warmLed}><sphereGeometry args={[0.055, 10, 10]} /></mesh>
                  </group>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.42} end={0.54} index={8} total={10} active={anim15} dropY={0.05}>
                  <group position={[0.45, 0.02, 0.32]} rotation={[0, -0.45, 0]}>
                    <mesh position={[0, 0.24, 0]} material={mats.sofaFabric} castShadow receiveShadow><boxGeometry args={[1.85, 0.34, 0.78]} /></mesh>
                    <mesh position={[0, 0.56, 0.28]} material={mats.sofaFabric} castShadow><boxGeometry args={[1.85, 0.42, 0.2]} /></mesh>
                    <mesh position={[-0.86, 0.42, 0]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.14, 0.32, 0.78]} /></mesh>
                    <mesh position={[0.86, 0.42, 0]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.14, 0.32, 0.78]} /></mesh>
                    <mesh position={[-0.58, 0.5, 0.1]} rotation={[-0.22, 0.15, 0.08]} material={mats.rugFabric} castShadow><boxGeometry args={[0.34, 0.28, 0.11]} /></mesh>
                    <mesh position={[0.56, 0.5, 0.1]} rotation={[-0.22, -0.18, -0.08]} material={mats.plantLeaf} castShadow><boxGeometry args={[0.34, 0.28, 0.11]} /></mesh>
                  </group>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.42} end={0.54} index={9} total={10} active={anim15} dropY={0.05}>
                  <group position={[1.85, 0.0, 0.55]}>
                    <mesh position={[0, 0.22, 0]} material={mats.oakStair} castShadow receiveShadow>
                      <boxGeometry args={[0.38, 0.42, 1.32]} />
                    </mesh>
                    <mesh position={[0.154, 1.12, 0]} material={mats.stoveIron} castShadow>
                      <boxGeometry args={[0.032, 0.68, 1.2]} />
                    </mesh>
                    <group position={[-0.08, 0.0, -0.98]}>
                      <mesh position={[0, 0.16, 0]} material={mats.trimWhite} castShadow><cylinderGeometry args={[0.14, 0.11, 0.32, 14]} /></mesh>
                      <mesh position={[0, 0.48, 0]} material={mats.plantLeaf} castShadow><dodecahedronGeometry args={[0.24, 1]} /></mesh>
                      <mesh position={[0.1, 0.64, -0.06]} material={mats.plantLeaf}><dodecahedronGeometry args={[0.16, 1]} /></mesh>
                    </group>
                  </group>
                  <group name="tek17-fire-extinguisher" position={[-2.69, -0.01, -3.33]}>
                    <mesh position={[0, 0.28, 0]} material={mats.blowerDoorRed} castShadow><cylinderGeometry args={[0.082, 0.082, 0.44, 14]} /></mesh>
                    <mesh position={[0, 0.52, 0]} material={mats.blowerDoorRed}><sphereGeometry args={[0.082, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
                    <mesh position={[0, 0.61, 0]} material={mats.stoveIron}><boxGeometry args={[0.095, 0.05, 0.04]} /></mesh>
                    <mesh position={[0.075, 0.36, 0.02]} material={mats.stoveIron}><cylinderGeometry args={[0.012, 0.012, 0.38, 8]} /></mesh>
                  </group>
                </BuildPieceSequence>
              </group>
            </group>

            {/* ============================================================= */}
            {/* 15.1F (0.42..0.98): 2nd-Floor Built-Ins, Oak Furniture & 6-Piece Insulated Attic Hatch -> Henrik (2) */}
            {/* ============================================================= */}
            <group name="second-floor-finished-interior">
              {/* 0.42..0.68: 9-Piece Bedroom Wardrobe (Carcass -> Left Door -> Right Door), Oak Bed, Headboard, 2 Nightstands & Oak Desk */}
              <group position={[2.58, 2.824, -1.62]}>
                <group position={[1.64, 0.92, 0.0]}>
                  <BuildPieceSequence start={0.42} end={0.68} index={0} total={9} active={anim15} dropY={0.06}>
                    <mesh position={[0.012, 0, 0]} material={mats.trimWhite} castShadow>
                      <boxGeometry args={[0.496, 1.84, 1.3]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.42} end={0.68} index={1} total={9} active={anim15} dropY={0.05}>
                    <mesh position={[-0.248, 0, -0.324]} material={mats.trimWhite} castShadow>
                      <boxGeometry args={[0.022, 1.82, 0.642]} />
                    </mesh>
                    <mesh position={[-0.268, 0.04, -0.07]} material={mats.boltSteel}>
                      <boxGeometry args={[0.016, 0.26, 0.016]} />
                    </mesh>
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.42} end={0.68} index={2} total={9} active={anim15} dropY={0.05}>
                    <mesh position={[-0.248, 0, 0.324]} material={mats.trimWhite} castShadow>
                      <boxGeometry args={[0.022, 1.82, 0.642]} />
                    </mesh>
                    <mesh position={[-0.268, 0.04, 0.07]} material={mats.boltSteel}>
                      <boxGeometry args={[0.016, 0.26, 0.016]} />
                    </mesh>
                  </BuildPieceSequence>
                </group>

                <BuildPieceSequence start={0.42} end={0.68} index={3} total={9} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.005, 0.12]} material={mats.rugFabric} receiveShadow>
                    <boxGeometry args={[2.22, 0.012, 2.28]} />
                  </mesh>
                  <mesh position={[0, 0.16, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[1.68, 0.24, 2.06]} />
                  </mesh>
                </BuildPieceSequence>

                <BuildPieceSequence start={0.42} end={0.68} index={4} total={9} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.56, -0.98]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[1.72, 0.72, 0.08]} />
                  </mesh>
                  <group position={[0, 1.08, -1.92]}>
                    <mesh material={mats.windowFrame}><boxGeometry args={[0.78, 0.52, 0.024]} /></mesh>
                    <mesh position={[0, 0, 0.014]} material={mats.trimWhite}><boxGeometry args={[0.7, 0.44, 0.008]} /></mesh>
                    <mesh position={[-0.1, -0.04, 0.02]} material={mats.plantLeaf}><boxGeometry args={[0.36, 0.22, 0.004]} /></mesh>
                    <mesh position={[0.14, 0.06, 0.022]} material={mats.sofaFabric}><circleGeometry args={[0.09, 18]} /></mesh>
                  </group>
                </BuildPieceSequence>

                <BuildPieceSequence start={0.42} end={0.68} index={5} total={9} active={anim15} dropY={0.05}>
                  <group position={[-1.1, 0, -0.74]}>
                    <mesh position={[0, 0.26, 0]} material={mats.oakStair} castShadow><boxGeometry args={[0.4, 0.5, 0.38]} /></mesh>
                    <mesh position={[0, 0.65, 0]} material={mats.warmLed}><cylinderGeometry args={[0.09, 0.12, 0.2, 12]} /></mesh>
                  </group>
                  <mesh position={[0, 0.34, 0.12]} material={mats.trimWhite} castShadow><boxGeometry args={[1.6, 0.18, 1.68]} /></mesh>
                  <mesh position={[0, 0.355, 0.72]} material={mats.sofaFabric}><boxGeometry args={[1.64, 0.17, 0.44]} /></mesh>
                  <mesh position={[-0.38, 0.42, -0.76]} material={mats.windowFrame}><boxGeometry args={[0.6, 0.14, 0.34]} /></mesh>
                  <mesh position={[0.38, 0.42, -0.76]} material={mats.windowFrame}><boxGeometry args={[0.6, 0.14, 0.34]} /></mesh>
                </BuildPieceSequence>

                <BuildPieceSequence start={0.42} end={0.68} index={6} total={9} active={anim15} dropY={0.05}>
                  <group position={[1.1, 0, -0.74]}>
                    <mesh position={[0, 0.26, 0]} material={mats.oakStair} castShadow><boxGeometry args={[0.4, 0.5, 0.38]} /></mesh>
                    <mesh position={[0, 0.65, 0]} material={mats.warmLed}><cylinderGeometry args={[0.09, 0.12, 0.2, 12]} /></mesh>
                  </group>
                </BuildPieceSequence>
              </group>

              <group position={[3.85, 2.82, 0.95]}>
                <BuildPieceSequence start={0.42} end={0.68} index={7} total={9} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.72, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[0.64, 0.036, 1.18]} />
                  </mesh>
                  {[
                    [-0.26, -0.52],
                    [0.26, -0.52],
                    [-0.26, 0.52],
                    [0.26, 0.52],
                  ].map(([dx, dz], di) => (
                    <mesh key={`dl-${di}`} position={[dx, 0.36, dz]} material={mats.windowFrame}>
                      <boxGeometry args={[0.032, 0.72, 0.032]} />
                    </mesh>
                  ))}
                </BuildPieceSequence>
                <BuildPieceSequence start={0.42} end={0.68} index={8} total={9} active={anim15} dropY={0.05}>
                  <mesh position={[0.02, 0.75, 0]} material={mats.galvanizedSteel}><boxGeometry args={[0.24, 0.015, 0.34]} /></mesh>
                  <mesh position={[0.13, 0.85, 0]} rotation={[0, 0, -0.18]} material={mats.windowFrame}><boxGeometry args={[0.012, 0.21, 0.34]} /></mesh>
                  <mesh position={[-0.08, 0.78, 0.34]} material={mats.trimWhite}><cylinderGeometry args={[0.035, 0.032, 0.085, 10]} /></mesh>
                  <group position={[0.12, 0.74, -0.4]}>
                    <mesh position={[0, 0.055, 0]} material={mats.trimWhite}><cylinderGeometry args={[0.055, 0.044, 0.11, 10]} /></mesh>
                    <mesh position={[0, 0.145, 0]} material={mats.plantLeaf}><dodecahedronGeometry args={[0.075, 1]} /></mesh>
                  </group>
                  <group position={[-0.45, 0, 0]}>
                    <mesh position={[0, 0.44, 0]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.42, 0.05, 0.42]} /></mesh>
                    <mesh position={[-0.19, 0.66, 0]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.05, 0.4, 0.42]} /></mesh>
                    <mesh position={[0, 0.22, 0]} material={mats.windowFrame}><cylinderGeometry args={[0.028, 0.028, 0.42, 10]} /></mesh>
                    <mesh position={[0, 0.02, 0]} material={mats.windowFrame}><cylinderGeometry args={[0.2, 0.2, 0.025, 12]} /></mesh>
                  </group>
                </BuildPieceSequence>
              </group>

              {/* 0.68..0.86: 7-Piece 3 Knee-Wall Kottdører, Low Oak Bookcase, Loftstue Sofa/Rug, Round Oak Table & Hallway Oak Credenza */}
              <group name="knevegg-storage-cupboards" position={[-2.35, 2.82, -3.545]}>
                {[-0.56, 0, 0.56].map((cx, ci) => (
                  <BuildPieceSequence key={`kott-${ci}`} start={0.68} end={0.86} index={ci} total={7} active={anim15} dropY={0.04}>
                    <group position={[cx, 0.58, 0]}>
                      <mesh material={mats.trimWhite} receiveShadow>
                        <boxGeometry args={[0.52, 1.06, 0.032]} />
                      </mesh>
                      <mesh position={[0.19, 0.02, 0.024]} material={mats.boltSteel}>
                        <sphereGeometry args={[0.016, 8, 8]} />
                      </mesh>
                    </group>
                  </BuildPieceSequence>
                ))}
              </group>

              <group name="second-floor-loftstue" position={[-2.85, 2.82, -1.55]}>
                <BuildPieceSequence start={0.68} end={0.86} index={3} total={7} active={anim15} dropY={0.05}>
                  <group position={[-0.98, 0, -1.78]}>
                    <mesh position={[0, 0.48, 0]} material={mats.oakStair} castShadow receiveShadow>
                      <boxGeometry args={[0.96, 0.96, 0.3]} />
                    </mesh>
                    {[-0.3, -0.1, 0.12, 0.3].map((bx, bi) => (
                      <mesh
                        key={`bk-${bi}`}
                        position={[bx, 0.72, 0.04]}
                        material={bi % 3 === 0 ? mats.pexBlue : bi % 3 === 1 ? mats.plantLeaf : mats.pexRed}
                      >
                        <boxGeometry args={[0.12, 0.22, 0.2]} />
                      </mesh>
                    ))}
                  </group>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.68} end={0.86} index={4} total={7} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.005, 0]} material={mats.rugFabric} receiveShadow>
                    <boxGeometry args={[2.05, 0.012, 1.82]} />
                  </mesh>
                  <group position={[-0.62, 0.02, -0.1]}>
                    <mesh position={[0, 0.22, 0]} material={mats.sofaFabric} castShadow receiveShadow><boxGeometry args={[0.72, 0.3, 1.36]} /></mesh>
                    <mesh position={[-0.27, 0.52, 0]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.18, 0.38, 1.36]} /></mesh>
                    <mesh position={[0, 0.38, -0.62]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.72, 0.28, 0.12]} /></mesh>
                    <mesh position={[0, 0.38, 0.62]} material={mats.sofaFabric} castShadow><boxGeometry args={[0.72, 0.28, 0.12]} /></mesh>
                  </group>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.68} end={0.86} index={5} total={7} active={anim15} dropY={0.05}>
                  <group position={[0.25, 0, -0.1]}>
                    <mesh position={[0, 0.44, 0]} material={mats.oakStair} castShadow receiveShadow><cylinderGeometry args={[0.35, 0.35, 0.034, 18]} /></mesh>
                    <mesh position={[0, 0.22, 0]} material={mats.windowFrame}><cylinderGeometry args={[0.035, 0.045, 0.42, 10]} /></mesh>
                    <mesh position={[0, 0.018, 0]} material={mats.windowFrame}><cylinderGeometry args={[0.18, 0.18, 0.022, 14]} /></mesh>
                    <mesh position={[0.06, 0.55, -0.05]} material={mats.warmLed}><cylinderGeometry args={[0.07, 0.095, 0.17, 12]} /></mesh>
                  </group>
                </BuildPieceSequence>
              </group>

              <BuildPieceSequence start={0.68} end={0.86} index={6} total={7} active={anim15} dropY={0.05}>
                <group position={[0.2, 2.824, -1.65]}>
                  <mesh position={[0, 0.34, 0]} material={mats.oakStair} castShadow receiveShadow><boxGeometry args={[0.36, 0.64, 1.12]} /></mesh>
                  <mesh position={[-0.184, 0.34, 0]} material={mats.windowFrame}><boxGeometry args={[0.008, 0.56, 0.01]} /></mesh>
                  <mesh position={[0, 0.74, -0.32]} material={mats.trimWhite}><cylinderGeometry args={[0.075, 0.06, 0.16, 12]} /></mesh>
                  <mesh position={[0, 0.88, -0.32]} material={mats.plantLeaf}><dodecahedronGeometry args={[0.11, 1]} /></mesh>
                  <mesh position={[0.02, 0.76, 0.25]} material={mats.warmLed}><cylinderGeometry args={[0.065, 0.085, 0.16, 12]} /></mesh>
                </group>
              </BuildPieceSequence>

              {/* 0.86..0.98: Unbundled 6-Piece Insulated Attic Access Hatch (4 Spruce Collar Boards -> Folded 3-Section Oak Ladder -> Insulated Lid/EPDM Seal/Trim) */}
              <group name="attic-access-hatch" position={[-0.85, 5.343, -0.35]}>
                <BuildPieceSequence start={0.86} end={0.98} index={0} total={6} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.2, 0.29]} material={mats.spruceWood}>
                    <boxGeometry args={[1.16, 0.38, 0.028]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.86} end={0.98} index={1} total={6} active={anim15} dropY={0.05}>
                  <mesh position={[0, 0.2, -0.29]} material={mats.spruceWood}>
                    <boxGeometry args={[1.16, 0.38, 0.028]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.86} end={0.98} index={2} total={6} active={anim15} dropY={0.05}>
                  <mesh position={[-0.566, 0.2, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.028, 0.38, 0.56]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.86} end={0.98} index={3} total={6} active={anim15} dropY={0.05}>
                  <mesh position={[0.566, 0.2, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.028, 0.38, 0.56]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.86} end={0.98} index={4} total={6} active={anim15} dropY={0.05}>
                  {[0.092, 0.142, 0.192].map((ly, li) => (
                    <mesh key={`lad-sec-${li}`} position={[0, ly, 0]} material={mats.oakStair} castShadow>
                      <boxGeometry args={[0.92 - li * 0.03, 0.044, 0.38]} />
                    </mesh>
                  ))}
                </BuildPieceSequence>
                <BuildPieceSequence start={0.86} end={0.98} index={5} total={6} active={anim15} dropY={0.04}>
                  <mesh material={mats.trimWhite}>
                    <boxGeometry args={[1.18, 0.016, 0.62]} />
                  </mesh>
                  <mesh position={[0, -0.002, 0]} material={mats.svillMembran}>
                    <boxGeometry args={[1.11, 0.016, 0.55]} />
                  </mesh>
                  <mesh position={[0, -0.005, 0]} material={mats.drywall}>
                    <boxGeometry args={[1.07, 0.014, 0.51]} />
                  </mesh>
                  <mesh position={[0.42, -0.014, 0]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.016, 0.016, 0.01, 10]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            </group>

            {/* ============================================================= */}
            {/* 15.2 Brannmur (0.00..0.28), 10-Segment Elementpipe (0.28..0.48), Stove (0.48..0.54) -> Ingrid; 3 Spruce Logs (0.54..0.56) -> Lars! */}
            {/* ============================================================= */}
            <group position={[1.2, 0, -0.6]}>
              <WorkerBuiltElement start={0.0} end={0.28} active={anim15} seatOffset={[0, 0.08, 0]}>
                <mesh position={[-0.28, 1.25, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[0.1, 2.48, 1.28]} />
                </mesh>
              </WorkerBuiltElement>
              {Array.from({ length: 10 }, (_, segIdx) => (
                <BuildPieceSequence
                  key={`chim-seg-${segIdx}`}
                  start={0.28}
                  end={0.48}
                  index={segIdx}
                  total={10}
                  active={anim15}
                  dropY={0.12}
                >
                  <mesh position={[0, 0.385 + segIdx * 0.77, 0]} material={mats.chimney} castShadow receiveShadow>
                    <boxGeometry args={[0.44, 0.768, 0.44]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <WorkerBuiltElement start={0.48} end={0.54} active={anim15} seatOffset={[0, 0.1, 0]}>
                <mesh position={[0, 2.665, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.64, 0.28, 0.64]} />
                </mesh>
                <mesh position={[0, 2.82, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.68, 0.012, 0.68]} />
                </mesh>
                <mesh position={[0, 2.51, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.68, 0.012, 0.68]} />
                </mesh>
                <mesh position={[0, 5.46, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.64, 0.22, 0.64]} />
                </mesh>
                <mesh position={[0, 6.42, 0]} rotation={[-0.59, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.62, 0.04, 0.72]} />
                </mesh>
                <mesh position={[0, 7.78, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.56, 0.08, 0.56]} />
                </mesh>
                <group name="chimney-rain-cap" position={[0, 7.82, 0]}>
                  {[
                    [-0.2, -0.2],
                    [0.2, -0.2],
                    [-0.2, 0.2],
                    [0.2, 0.2],
                  ].map(([cx, cz], ci) => (
                    <mesh key={`crc-leg-${ci}`} position={[cx, 0.09, cz]} material={mats.roofMetal}>
                      <boxGeometry args={[0.024, 0.18, 0.024]} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.195, 0]} material={mats.roofMetal} castShadow>
                    <boxGeometry args={[0.64, 0.032, 0.64]} />
                  </mesh>
                </group>
                <mesh position={[0, 0.35, 0.226]} material={mats.stoveIron}>
                  <boxGeometry args={[0.18, 0.24, 0.02]} />
                </mesh>
                <mesh position={[0, 3.22, 0.226]} material={mats.stoveIron}>
                  <boxGeometry args={[0.18, 0.24, 0.02]} />
                </mesh>
                <mesh position={[0, 2.826, 0.36]} material={mats.roofMetal}>
                  <boxGeometry args={[0.4, 0.008, 0.36]} />
                </mesh>
                <mesh position={[0.42, 0.55, 0]} material={mats.stoveIron} castShadow>
                  <boxGeometry args={[0.48, 1.05, 0.44]} />
                </mesh>
                <mesh position={[0.42, 1.28, 0]} material={mats.stoveIron} castShadow>
                  <cylinderGeometry args={[0.074, 0.074, 0.44, 14]} />
                </mesh>
                <mesh position={[0.42, 1.49, 0]} material={mats.stoveIron}>
                  <sphereGeometry args={[0.076, 12, 12]} />
                </mesh>
                <mesh position={[0.31, 1.49, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.stoveIron} castShadow>
                  <cylinderGeometry args={[0.074, 0.074, 0.24, 14]} />
                </mesh>
                <mesh position={[0.226, 1.49, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.105, 0.105, 0.018, 16]} />
                </mesh>
                <group name="stove-fresh-air-duct">
                  <mesh position={[0.3, 0.16, 0.24]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
                    <cylinderGeometry args={[0.042, 0.042, 0.16, 12]} />
                  </mesh>
                  <mesh position={[0.3, 0.16, 0.32]} material={mats.galvanizedSteel}>
                    <sphereGeometry args={[0.044, 10, 10]} />
                  </mesh>
                  <mesh position={[0.3, 0.08, 0.32]} material={mats.galvanizedSteel}>
                    <cylinderGeometry args={[0.042, 0.042, 0.16, 12]} />
                  </mesh>
                  <mesh position={[0.3, 0.022, 0.32]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.068, 0.068, 0.014, 14]} />
                  </mesh>
                </group>
                <mesh position={[0.662, 0.58, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.014, 0.4, 0.32]} />
                </mesh>
                <mesh position={[0.672, 0.58, 0]} material={mats.fireGlow}>
                  <boxGeometry args={[0.016, 0.32, 0.24]} />
                </mesh>
                <mesh position={[0.682, 0.58, 0.14]} material={mats.boltSteel}>
                  <boxGeometry args={[0.02, 0.14, 0.018]} />
                </mesh>
                <mesh position={[0.45, 0.028, 0.08]} material={mats.roofMetal}>
                  <boxGeometry args={[1.22, 0.012, 1.04]} />
                </mesh>
              </WorkerBuiltElement>
              {/* 0.54..0.56: 3 Spruce Firewood Logs placed sequentially under the finished wood stove by Lars (3)! */}
              {[-0.08, 0, 0.08].map((lz, li) => (
                <BuildPieceSequence key={`stove-log-${li}`} start={0.54} end={0.56} index={li} total={3} active={anim15} dropY={0.04}>
                  <mesh position={[0.52, 0.14, lz]} rotation={[0, 0, Math.PI / 2]} material={mats.spruceWood}>
                    <cylinderGeometry args={[0.034, 0.036, 0.28, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>

            {/* ============================================================= */}
            {/* 15.3 (0.56..1.00): 100% Hand-Built Solid Oak Staircase & 2nd-Floor Gallery (Eirik 0 + Lars 3)! */}
            {/* ============================================================= */}
            <group name="tek17-staircase">
              {/* 1. 0.56..0.60: 2 Solid Oak Stringers Unbundled (North Z=0.9 -> Lars, South Z=1.9 -> Eirik) */}
              <WorkerBuiltElement start={0.56} end={0.6} active={anim15} seatOffset={[0, 0.09, -0.04]}>
                <mesh position={[-1.835, 1.44, 0.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.55, 0.22, 0.045]} />
                </mesh>
              </WorkerBuiltElement>
              <WorkerBuiltElement start={0.56} end={0.6} active={anim15} seatOffset={[0, 0.09, 0.04]}>
                <mesh position={[-1.835, 1.44, 1.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.55, 0.22, 0.045]} />
                </mesh>
              </WorkerBuiltElement>

              {/* 2. 0.60..0.74: 15 Solid Oak Treads (Eirik, 0.60..0.735) + 15 Wooden Child-Safety Bars (Lars, 0.605..0.74) Unbundled! */}
              {stairSteps.map((s) => (
                <React.Fragment key={`st-pair-${s.i}`}>
                  <BuildPieceSequence
                    start={0.6}
                    end={0.735}
                    index={s.i}
                    total={stairSteps.length}
                    active={anim15}
                    dropY={0.07}
                  >
                    <mesh position={[s.x, s.y, 1.4]} geometry={SHARED_INTERIOR_GEOMS.stairTread} material={mats.oakStair} castShadow receiveShadow />
                    {(s.i === 0 || s.i === stairSteps.length - 1) && (
                      <mesh position={[s.x + 0.108, s.y + 0.022, 1.4]} material={mats.stoveIron}>
                        <boxGeometry args={[0.036, 0.004, 0.94]} />
                      </mesh>
                    )}
                  </BuildPieceSequence>
                  <BuildPieceSequence
                    start={0.605}
                    end={0.74}
                    index={s.i}
                    total={stairSteps.length}
                    active={anim15}
                    dropY={0.05}
                  >
                    <mesh position={[s.x - 0.105, s.y - 0.052, 1.4]} geometry={SHARED_INTERIOR_GEOMS.stairChildSafetyBar} material={mats.trimWhite} />
                  </BuildPieceSequence>
                </React.Fragment>
              ))}

              {/* 3. 0.74..0.86: 68 Stair Balusters Unpaired! (34 North Z=0.9 -> Lars, 34 South Z=1.9 -> Eirik) */}
              {balusters.map((b) => (
                <React.Fragment key={`bal-unpaired-${b.i}`}>
                  <BuildPieceSequence
                    start={0.74}
                    end={0.86}
                    index={b.i}
                    total={balusters.length}
                    active={anim15}
                    dropY={0.07}
                  >
                    <mesh position={[b.x, b.yBase + 0.45, 0.9]} geometry={SHARED_INTERIOR_GEOMS.stairBaluster} material={mats.trimWhite} />
                  </BuildPieceSequence>
                  <BuildPieceSequence
                    start={0.74}
                    end={0.86}
                    index={b.i}
                    total={balusters.length}
                    active={anim15}
                    dropY={0.07}
                  >
                    <mesh position={[b.x, b.yBase + 0.45, 1.9]} geometry={SHARED_INTERIOR_GEOMS.stairBaluster} material={mats.trimWhite} />
                  </BuildPieceSequence>
                </React.Fragment>
              ))}

              {/* 4A. 0.86..0.89: 6 Solid Oak Newel Posts (3 Lars: N bottom + NW/NE gallery; 3 Eirik: S bottom + SW/SE gallery) */}
              {[
                { pos: [0.06, 0.56, 0.9] as [number, number, number], h: 1.06 },
                { pos: [-3.6, 3.31, 0.42] as [number, number, number], h: 1.02 },
                { pos: [-1.2, 3.31, 0.42] as [number, number, number], h: 1.02 },
              ].map((nw, ni) => (
                <BuildPieceSequence key={`newel-lars-${ni}`} start={0.86} end={0.89} index={ni} total={3} active={anim15} dropY={0.06}>
                  <mesh position={nw.pos} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.082, nw.h, 0.082]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[
                { pos: [0.06, 0.56, 1.9] as [number, number, number], h: 1.06 },
                { pos: [-3.6, 3.31, 2.4] as [number, number, number], h: 1.02 },
                { pos: [-1.2, 3.31, 2.4] as [number, number, number], h: 1.02 },
              ].map((nw, ni) => (
                <BuildPieceSequence key={`newel-eirik-${ni}`} start={0.86} end={0.89} index={ni} total={3} active={anim15} dropY={0.06}>
                  <mesh position={nw.pos} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.082, nw.h, 0.082]} />
                  </mesh>
                </BuildPieceSequence>
              ))}

              {/* 4B. 0.89..0.91: 3 Solid Oak Gallery Bottom Shoe Rails (North + East -> Lars; South -> Eirik) */}
              {[
                { pos: [-2.4, 2.82, 0.42] as [number, number, number], size: [2.44, 0.04, 0.06] as [number, number, number] },
                { pos: [-1.2, 2.82, 1.4] as [number, number, number], size: [0.06, 0.04, 2.02] as [number, number, number] },
              ].map((sr, si) => (
                <BuildPieceSequence key={`shoe-lars-${si}`} start={0.89} end={0.91} index={si} total={2} active={anim15} dropY={0.04}>
                  <mesh position={sr.pos} material={mats.oakStair}>
                    <boxGeometry args={sr.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <WorkerBuiltElement start={0.89} end={0.91} active={anim15} seatOffset={[0, 0.04, 0]}>
                <mesh position={[-2.4, 2.82, 2.4]} material={mats.oakStair}>
                  <boxGeometry args={[2.44, 0.04, 0.06]} />
                </mesh>
              </WorkerBuiltElement>

              {/* 4C. 0.91..0.97: 63 Gallery Balusters One-by-One (Lars: 22 North + 10 East = 32; Eirik: 22 South + 9 East = 31) */}
              {GALLERY_X_BALUSTERS.map((i) => (
                <React.Fragment key={`gbal-ns-${i}`}>
                  <BuildPieceSequence start={0.91} end={0.97} index={i} total={32} active={anim15} dropY={0.05}>
                    <mesh position={[-3.52 + i * 0.108, 3.3, 0.42]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                  </BuildPieceSequence>
                  <BuildPieceSequence start={0.91} end={0.97} index={i} total={31} active={anim15} dropY={0.05}>
                    <mesh position={[-3.52 + i * 0.108, 3.3, 2.4]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                  </BuildPieceSequence>
                </React.Fragment>
              ))}
              {GALLERY_Z_BALUSTERS.slice(0, 10).map((i, idx) => (
                <BuildPieceSequence key={`gbal-en-${i}`} start={0.91} end={0.97} index={22 + idx} total={32} active={anim15} dropY={0.05}>
                  <mesh position={[-1.2, 3.3, 0.49 + i * 0.103]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}
              {GALLERY_Z_BALUSTERS.slice(10).map((i, idx) => (
                <BuildPieceSequence key={`gbal-es-${i}`} start={0.91} end={0.97} index={22 + idx} total={31} active={anim15} dropY={0.05}>
                  <mesh position={[-1.2, 3.3, 0.49 + i * 0.103]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}

              {/* 4D. 0.97..1.00: 5 Solid Oak Top Handrails Installed Strictly LAST! (3 Lars: N gallery, E gallery, N stair; 2 Eirik: S gallery, S stair) */}
              <BuildPieceSequence start={0.97} end={1.0} index={0} total={3} active={anim15} dropY={0.05}>
                <mesh position={[-2.4, 3.78, 0.42]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[2.46, 0.055, 0.068]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.97} end={1.0} index={1} total={3} active={anim15} dropY={0.05}>
                <mesh position={[-1.2, 3.78, 1.4]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[0.068, 0.055, 2.04]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.97} end={1.0} index={2} total={3} active={anim15} dropY={0.06}>
                <mesh position={[-1.835, 2.38, 0.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.52, 0.055, 0.06]} />
                </mesh>
              </BuildPieceSequence>

              <BuildPieceSequence start={0.97} end={1.0} index={0} total={2} active={anim15} dropY={0.05}>
                <mesh position={[-2.4, 3.78, 2.4]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[2.46, 0.055, 0.068]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.97} end={1.0} index={1} total={2} active={anim15} dropY={0.06}>
                <mesh position={[-1.835, 2.38, 1.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.52, 0.055, 0.06]} />
                </mesh>
              </BuildPieceSequence>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 16: Rampe 1:15, 48×148 Terrasse, Spilet Skur & Blower Door   */}
      {/* ================================================================= */}
      {step >= 16 && layers.tek17Overlays && (
        <StepGroup stepId={16} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-16-tek17-overlays">
            {/* 16.1A Landscaped Backfill, 1:15 HC Ramp, Canopy Roof & Stepping Stones -> Kari (0.00..0.40) */}
            <WorkerBuiltElement start={0.0} end={0.4} active={anim16} seatOffset={[0, 0.08, 0]}>
              <group name="finished-backfill-grade">
                <mesh position={[0, -0.66, 5.15]} rotation={[0.035, 0, 0]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[12.6, 0.54, 2.5]} />
                </mesh>
                <mesh position={[0, -0.66, -5.05]} rotation={[-0.035, 0, 0]} material={mats.backfillGrass} receiveShadow>
                  <boxGeometry args={[12.6, 0.54, 2.3]} />
                </mesh>
                <mesh position={[6.15, -0.66, 0]} rotation={[0, 0, -0.035]} material={mats.backfillGrass} receiveShadow>
                  <boxGeometry args={[2.5, 0.54, 8.2]} />
                </mesh>
                <mesh position={[-6.15, -0.66, 0]} rotation={[0, 0, 0.035]} material={mats.backfillGrass} receiveShadow>
                  <boxGeometry args={[2.5, 0.54, 8.2]} />
                </mesh>
                <mesh position={[0, -0.352, -4.16]} rotation={[-0.035, 0, 0]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[10.5, 0.032, 0.48]} />
                </mesh>
                <mesh position={[5.12, -0.352, 0]} rotation={[0, 0, -0.035]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[0.48, 0.032, 8.2]} />
                </mesh>
                <mesh position={[-5.12, -0.352, 0]} rotation={[0, 0, 0.035]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[0.48, 0.032, 8.2]} />
                </mesh>
                {/* 15,000 GPU-Instanced Manicured 3D Garden Lawn Blades (Ferdigplen) rooted flush on North, East & West lawn slabs */}
                <Step16GardenInstancedGrass />
              </group>
              <group position={[-1.2, 0, 4.75]}>
                <mesh position={[0, -0.22, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.65, 0.44, 1.55]} />
                </mesh>
                <group position={[0, 0.004, -0.64]}>
                  <mesh material={mats.galvanizedSteel} receiveShadow>
                    <boxGeometry args={[1.08, 0.012, 0.14]} />
                  </mesh>
                  {[-0.44, -0.33, -0.22, -0.11, 0, 0.11, 0.22, 0.33, 0.44].map((gx, gi) => (
                    <mesh key={`dslot-${gi}`} position={[gx, 0.007, 0]} material={mats.windowFrame}>
                      <boxGeometry args={[0.045, 0.003, 0.11]} />
                    </mesh>
                  ))}
                </group>
                <mesh position={[0, -0.207, 2.375]} rotation={[0.067, 0, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.38, 0.16, 3.2]} />
                </mesh>
                <mesh position={[0, -0.39, 2.3]} material={mats.concrete} receiveShadow>
                  <boxGeometry args={[1.34, 0.32, 3.05]} />
                </mesh>
                {[-0.66, 0.66].map((rx, sideIdx) => (
                  <group key={`ramp-rail-${sideIdx}`}>
                    <mesh position={[rx, 0.77, 2.375]} rotation={[0.067, 0, 0]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.04, 0.045, 3.2]} />
                    </mesh>
                    <mesh position={[rx, 0.57, 2.375]} rotation={[0.067, 0, 0]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.032, 0.032, 3.2]} />
                    </mesh>
                    <mesh position={[rx, 0.877, 0.625]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.04, 0.045, 0.3]} />
                    </mesh>
                    <mesh position={[rx, 0.677, 0.625]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.032, 0.032, 0.3]} />
                    </mesh>
                    <mesh position={[rx, 0.663, 4.125]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.04, 0.045, 0.3]} />
                    </mesh>
                    <mesh position={[rx, 0.463, 4.125]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.032, 0.032, 0.3]} />
                    </mesh>
                    <mesh position={[rx, -0.085, 2.375]} rotation={[0.067, 0, 0]} material={mats.galvanizedSteel} castShadow>
                      <boxGeometry args={[0.045, 0.085, 3.2]} />
                    </mesh>
                    {[
                      { rz: 0.78, py: 0.43 },
                      { rz: 2.38, py: 0.32 },
                      { rz: 3.98, py: 0.21 },
                    ].map((post, ri) => (
                      <mesh key={`rhp-${sideIdx}-${ri}`} position={[rx, post.py, post.rz]} material={mats.windowFrame} castShadow>
                        <boxGeometry args={[0.04, 0.9, 0.04]} />
                      </mesh>
                    ))}
                  </group>
                ))}
                <mesh position={[0, 2.35, -0.15]} rotation={[0.15, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.85, 0.08, 1.3]} />
                </mesh>
                <mesh position={[0, 2.24, 0.52]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.038, 0.038, 1.9, 10, 1, false, 0, Math.PI]} />
                </mesh>
                <mesh position={[-0.96, 2.16, 0.52]} rotation={[0, 0, 0.32]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.024, 0.024, 0.18, 8]} />
                </mesh>
                <mesh position={[0, 2.48, -0.77]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.88, 0.14, 0.025]} />
                </mesh>
                <mesh position={[0, 2.29, -0.1]} material={mats.warmLed}>
                  <cylinderGeometry args={[0.055, 0.055, 0.014, 14]} />
                </mesh>
                <HouseNumberPlaque position={[0.88, 1.65, -0.76]} mats={mats} />
                <group name="entrance-wind-doorstop" position={[0.56, 0.032, -0.48]}>
                  <mesh material={mats.boltSteel} castShadow>
                    <cylinderGeometry args={[0.024, 0.028, 0.064, 12]} />
                  </mesh>
                  <mesh position={[0, 0.015, 0]} material={mats.windowFrame}>
                    <cylinderGeometry args={[0.029, 0.029, 0.024, 12]} />
                  </mesh>
                </group>
              </group>
              {/* Stepping Stone Path & Warm Bollards */}
              {[
                { z: 9.0, y: -0.32 },
                { z: 9.65, y: -0.46 },
                { z: 10.3, y: -0.62 },
                { z: 10.95, y: -0.78 },
              ].map((s, i) => (
                <React.Fragment key={`stepstone-${i}`}>
                  <mesh position={[-1.2, s.y, s.z]} material={mats.concrete} receiveShadow>
                    <boxGeometry args={[1.05, 0.08, 0.58]} />
                  </mesh>
                  {i % 2 === 0 && (
                    <group position={[-0.42, s.y + 0.04, s.z]}>
                      <mesh position={[0, 0.24, 0]} material={mats.stoveIron} castShadow>
                        <cylinderGeometry args={[0.042, 0.048, 0.48, 12]} />
                      </mesh>
                      <mesh position={[0, 0.49, 0]} material={mats.warmLed}>
                        <cylinderGeometry args={[0.04, 0.04, 0.06, 12]} />
                      </mesh>
                      <mesh position={[0, 0.54, 0]} material={mats.stoveIron}>
                        <cylinderGeometry args={[0.052, 0.052, 0.03, 12]} />
                      </mesh>
                    </group>
                  )}
                </React.Fragment>
              ))}
            </WorkerBuiltElement>

            {/* 16.1B East Impregnated Timber Terrace, Railing & Veranda Stair -> Lars (workerIdx === 2, 0.00..0.42) */}
            <group name="east-timber-terrace" position={[6.18, -0.08, 0.0]}>
              {/* 1. 0.00..0.02: 3 Concrete Piers & Galvanized Steel Post Shoes (Søylesko) */}
              {[-2.3, 0, 2.3].map((pz, i) => (
                <BuildPieceSequence key={`tp-${i}`} start={0.0} end={0.02} index={i} total={3} active={anim16} dropY={0.05}>
                  <group position={[1.15, -0.22, pz]}>
                    <mesh material={mats.concrete}>
                      <cylinderGeometry args={[0.085, 0.1, 0.34, 10]} />
                    </mesh>
                    <mesh position={[0, 0.175, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeBase} material={mats.galvanizedSteel} />
                    <mesh position={[-0.042, 0.225, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                    <mesh position={[0.042, 0.225, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                  </group>
                </BuildPieceSequence>
              ))}

              {/* 2. 0.02..0.10: Real 12-Piece 48×148 Joist Sub-Frame (Ledger X=4.97 + Flashing -> Carrier Beam Drager X=7.33 -> 9 Joists cc 600 -> Outer Rim Joist!) */}
              <BuildPieceSequence start={0.02} end={0.1} index={0} total={12} active={anim16} dropY={0.05}>
                <mesh position={[-1.21, -0.045, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                  <boxGeometry args={[0.048, 0.12, 5.16]} />
                </mesh>
                <mesh position={[-1.235, 0.058, 0]} rotation={[0, 0, -0.25]} material={mats.roofMetal}>
                  <boxGeometry args={[0.075, 0.014, 5.22]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.02} end={0.1} index={1} total={12} active={anim16} dropY={0.05}>
                <mesh position={[1.15, -0.14, 0]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[0.075, 0.13, 5.12]} />
                </mesh>
              </BuildPieceSequence>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((ji) => (
                <BuildPieceSequence key={`tjoist-${ji}`} start={0.02} end={0.1} index={2 + ji} total={12} active={anim16} dropY={0.05}>
                  <mesh position={[0.0, -0.045, -2.4 + ji * 0.6]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[2.42, 0.12, 0.048]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <BuildPieceSequence start={0.02} end={0.1} index={11} total={12} active={anim16} dropY={0.05}>
                <mesh position={[1.22, -0.045, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                  <boxGeometry args={[0.048, 0.12, 5.16]} />
                </mesh>
              </BuildPieceSequence>

              {/* 3. 0.10..0.22: 20 Individual 28×120 Impregnated Decking Boards (Lars kneels ON TOP of the laid deck at Y = -0.035!) */}
              {TERRACE_DECK_BOARDS.map((bx, bi) => (
                <BuildPieceSequence
                  key={`tdb-${bi}`}
                  start={0.1}
                  end={0.22}
                  index={bi}
                  total={TERRACE_DECK_BOARDS.length}
                  active={anim16}
                  dropY={0.04}
                >
                  <mesh
                    position={[bx, 0.03, 0]}
                    geometry={SHARED_INTERIOR_GEOMS.terraceDeckBoard}
                    material={mats.impregnatedWood}
                    castShadow
                    receiveShadow
                  />
                </BuildPieceSequence>
              ))}

              {/* 4. 0.22..0.34: Terrace Perimeter Safety Railing in True Structural Order: 6 Posts -> 3 Bottom Rails -> 71 Balusters -> 3 Top Handrails! */}
              {[
                [-0.05, 0.46, -2.52],
                [1.2, 0.46, -2.52],
                [1.2, 0.46, -0.84],
                [1.2, 0.46, 0.84],
                [1.2, 0.46, 2.52],
                [-0.22, 0.46, 2.52],
              ].map(([px, py, pz], pi) => (
                <BuildPieceSequence key={`tr-post-${pi}`} start={0.22} end={0.24} index={pi} total={6} active={anim16} dropY={0.06}>
                  <mesh position={[px, py, pz]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[
                { pos: [0.05, 0.08, -2.52] as [number, number, number], size: [2.4, 0.038, 0.05] as [number, number, number] },
                { pos: [1.2, 0.08, 0] as [number, number, number], size: [0.05, 0.038, 5.04] as [number, number, number] },
                { pos: [-0.72, 0.08, 2.52] as [number, number, number], size: [1.02, 0.038, 0.05] as [number, number, number] },
              ].map((br, bi) => (
                <BuildPieceSequence key={`tr-brail-${bi}`} start={0.24} end={0.255} index={bi} total={3} active={anim16} dropY={0.04}>
                  <mesh position={br.pos} material={mats.impregnatedWood}>
                    <boxGeometry args={br.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {TERRACE_E_BALUSTERS.map((bi) => (
                <BuildPieceSequence key={`teb-${bi}`} start={0.255} end={0.32} index={bi} total={71} active={anim16} dropY={0.04}>
                  <mesh
                    position={[1.2, 0.49, -2.41 + bi * 0.117]}
                    rotation={[0, Math.PI / 2, 0]}
                    geometry={SHARED_INTERIOR_GEOMS.terraceBaluster}
                    material={mats.impregnatedWood}
                    castShadow
                  />
                </BuildPieceSequence>
              ))}
              {TERRACE_N_BALUSTERS.map((k) => {
                const bi = 19 - k;
                return (
                  <BuildPieceSequence key={`tnb-${bi}`} start={0.255} end={0.32} index={42 + k} total={71} active={anim16} dropY={0.04}>
                    <mesh
                      position={[-1.08 + bi * 0.115, 0.49, -2.52]}
                      geometry={SHARED_INTERIOR_GEOMS.terraceBaluster}
                      material={mats.impregnatedWood}
                      castShadow
                    />
                  </BuildPieceSequence>
                );
              })}
              {TERRACE_S_BALUSTERS.map((k) => {
                const bi = 8 - k;
                return (
                  <BuildPieceSequence key={`tsb-${bi}`} start={0.255} end={0.32} index={62 + k} total={71} active={anim16} dropY={0.04}>
                    <mesh
                      position={[-1.18 + bi * 0.112, 0.49, 2.52]}
                      geometry={SHARED_INTERIOR_GEOMS.terraceBaluster}
                      material={mats.impregnatedWood}
                      castShadow
                    />
                  </BuildPieceSequence>
                );
              })}
              {[
                { pos: [1.2, 0.9, 0] as [number, number, number], size: [0.09, 0.055, 5.12] as [number, number, number] },
                { pos: [0.05, 0.9, -2.52] as [number, number, number], size: [2.42, 0.055, 0.09] as [number, number, number] },
                { pos: [-0.72, 0.9, 2.52] as [number, number, number], size: [1.05, 0.055, 0.09] as [number, number, number] },
              ].map((tr, ti) => (
                <BuildPieceSequence key={`tr-trail-${ti}`} start={0.32} end={0.34} index={ti} total={3} active={anim16} dropY={0.05}>
                  <mesh position={tr.pos} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={tr.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}

              {/* 5. 0.34..0.38: Unbundled 6-Piece Veranda Stair (L stringer -> R stringer -> lower tread -> upper tread -> post -> sloped handrail) */}
              <group name="terrace-garden-steps" position={[0.52, -0.14, 2.78]}>
                <BuildPieceSequence start={0.34} end={0.38} index={0} total={6} active={anim16} dropY={0.05}>
                  <mesh position={[-0.62, -0.11, 0.12]} material={mats.impregnatedWood}>
                    <boxGeometry args={[0.06, 0.26, 0.56]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.34} end={0.38} index={1} total={6} active={anim16} dropY={0.05}>
                  <mesh position={[0.62, -0.11, 0.12]} material={mats.impregnatedWood}>
                    <boxGeometry args={[0.06, 0.26, 0.56]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.34} end={0.38} index={2} total={6} active={anim16} dropY={0.05}>
                  <mesh position={[0, -0.13, 0.3]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[1.35, 0.06, 0.32]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.34} end={0.38} index={3} total={6} active={anim16} dropY={0.05}>
                  <mesh position={[0, 0.0, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[1.35, 0.06, 0.32]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.34} end={0.38} index={4} total={6} active={anim16} dropY={0.06}>
                  <mesh position={[0.64, 0.34, 0.38]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.07, 0.94, 0.07]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.34} end={0.38} index={5} total={6} active={anim16} dropY={0.05}>
                  <mesh position={[0.64, 0.88, 0.06]} rotation={[0.42, 0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.055, 0.74]} />
                  </mesh>
                </BuildPieceSequence>
              </group>

              {/* 6. 0.38..0.40: Unbundled 4-Board Wooden Planter Box (Blomsterkasse) at world [6.63, 0.16, -2.05] */}
              <group position={[0.45, 0.24, -2.05]}>
                <BuildPieceSequence start={0.38} end={0.4} index={0} total={4} active={anim16} dropY={0.04}>
                  <mesh position={[0, 0, 0.176]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[0.92, 0.38, 0.028]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.38} end={0.4} index={1} total={4} active={anim16} dropY={0.04}>
                  <mesh position={[0, 0, -0.176]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[0.92, 0.38, 0.028]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.38} end={0.4} index={2} total={4} active={anim16} dropY={0.04}>
                  <mesh position={[-0.446, 0, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[0.028, 0.38, 0.324]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.38} end={0.4} index={3} total={4} active={anim16} dropY={0.04}>
                  <mesh position={[0.446, 0, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[0.028, 0.38, 0.324]} />
                  </mesh>
                  <mesh position={[0, 0.15, 0]} material={mats.soil}>
                    <boxGeometry args={[0.86, 0.08, 0.324]} />
                  </mesh>
                  {[-0.26, 0.0, 0.26].map((px, pi) => (
                    <mesh key={`tpb-${pi}`} position={[px, 0.33 + (pi % 2) * 0.04, 0]} material={mats.plantLeaf} castShadow>
                      <dodecahedronGeometry args={[0.16, 1]} />
                    </mesh>
                  ))}
                </BuildPieceSequence>
              </group>

              {/* 7. 0.40..0.42: Unbundled 5-Piece Solid Oak Bistro Set + East Wall Sconce & Fold-Out Fire Escape Ladder */}
              <group position={[0.1, 0.05, -0.35]}>
                <BuildPieceSequence start={0.4} end={0.42} index={0} total={5} active={anim16} dropY={0.05}>
                  <mesh position={[0, 0.36, 0]} material={mats.windowFrame}>
                    <cylinderGeometry args={[0.04, 0.05, 0.72, 10]} />
                  </mesh>
                  <mesh position={[0, 0.015, 0]} material={mats.windowFrame}>
                    <cylinderGeometry args={[0.2, 0.22, 0.025, 14]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.4} end={0.42} index={1} total={5} active={anim16} dropY={0.05}>
                  <mesh position={[0, 0.72, 0]} material={mats.oakStair} castShadow>
                    <cylinderGeometry args={[0.42, 0.42, 0.04, 16]} />
                  </mesh>
                </BuildPieceSequence>
                {[-0.65, 0.65].map((cz, ci) => (
                  <BuildPieceSequence key={`pch-${ci}`} start={0.4} end={0.42} index={2 + ci} total={5} active={anim16} dropY={0.05}>
                    <group position={[0, 0, cz]}>
                      <mesh position={[0, 0.44, 0]} material={mats.oakStair} castShadow>
                        <boxGeometry args={[0.42, 0.04, 0.42]} />
                      </mesh>
                      <mesh position={[0, 0.68, ci === 0 ? -0.19 : 0.19]} material={mats.oakStair} castShadow>
                        <boxGeometry args={[0.42, 0.46, 0.04]} />
                      </mesh>
                      <mesh position={[0, 0.22, 0]} material={mats.windowFrame}>
                        <boxGeometry args={[0.36, 0.42, 0.04]} />
                      </mesh>
                    </group>
                  </BuildPieceSequence>
                ))}
              </group>
              <BuildPieceSequence start={0.4} end={0.42} index={4} total={5} active={anim16} dropY={0.05}>
                <group position={[-1.28, 1.98, 1.35]}>
                  <mesh material={mats.roofMetal} castShadow>
                    <boxGeometry args={[0.095, 0.2, 0.095]} />
                  </mesh>
                  <mesh position={[0.05, 0, 0]} material={mats.warmLed}>
                    <boxGeometry args={[0.012, 0.13, 0.068]} />
                  </mesh>
                </group>
                <mesh position={[-1.29, 0.62, 1.35]} material={mats.windowFrame}>
                  <boxGeometry args={[0.045, 0.095, 0.075]} />
                </mesh>
                <group name="east-fire-escape-ladder" position={[-1.265, 2.32, -0.96]}>
                  <mesh material={mats.galvanizedSteel} castShadow>
                    <boxGeometry args={[0.052, 3.62, 0.058]} />
                  </mesh>
                  {[-1.55, -0.52, 0.52, 1.55].map((by, bi) => (
                    <mesh key={`felb-${bi}`} position={[-0.032, by, 0]} material={mats.boltSteel}>
                      <boxGeometry args={[0.032, 0.048, 0.088]} />
                    </mesh>
                  ))}
                  <mesh position={[0.032, 1.52, 0.04]} material={mats.blowerDoorRed} castShadow>
                    <boxGeometry args={[0.028, 0.085, 0.045]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
            </group>

            {/* 16.1C Exterior Joinery -> Eirik (workerIdx === 3, 0.00..0.52):
                1. 0.00..0.05: 2 × 70×70 Entrance Canopy Support Posts & Galvanized Søylesko
                2. 0.05..0.07: Impregnated Mailbox Timber Post & Anthracite Mailbox
                3. 0.07..0.22: 23-Piece Slatted Søppelskur (4 × 73×73 Posts + 18 × 21×95 Horizontal Slats + Roof)
                4. 0.22..0.30: 14-Piece West Firewood Rack (3 Deck Boards + 4 Corner Posts + 6 Side Slats + Roof)
                5. 0.30..0.44: 22 Split Birch Logs Stacked One-by-One! */}
            {[-2.02, -0.38].map((wx, pi) => (
              <BuildPieceSequence key={`canopy-post-${pi}`} start={0.0} end={0.05} index={pi} total={2} active={anim16} dropY={0.08}>
                <group position={[wx, 0, 5.15]}>
                  <mesh position={[0, 1.13, 0]} material={mats.windowFrame} castShadow>
                    <boxGeometry args={[0.07, 2.2, 0.07]} />
                  </mesh>
                  <mesh position={[0, 0.008, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeBase} material={mats.galvanizedSteel} />
                  <mesh position={[-0.04, 0.055, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                  <mesh position={[0.04, 0.055, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                </group>
              </BuildPieceSequence>
            ))}

            <group position={[-2.95, -0.86, 8.1]}>
              <BuildPieceSequence start={0.05} end={0.07} index={0} total={2} active={anim16} dropY={0.08}>
                <mesh position={[0, 0.62, 0]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[0.09, 1.24, 0.09]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.05} end={0.07} index={1} total={2} active={anim16} dropY={0.05}>
                <mesh position={[0, 1.28, 0.06]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.36, 0.2]} />
                </mesh>
              </BuildPieceSequence>
            </group>

            <group name="waste-bin-shelter" position={[-4.95, -0.86, 7.6]} rotation={[0, 0.12, 0]}>
              {[
                [-0.78, 0.62, 0.42],
                [-0.78, 0.62, -0.42],
                [0.78, 0.62, -0.42],
                [0.78, 0.62, 0.42],
              ].map(([px, py, pz], pi) => (
                <BuildPieceSequence key={`wbs-post-${pi}`} start={0.07} end={0.22} index={pi} total={23} active={anim16} dropY={0.07}>
                  <mesh position={[px, py, pz]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.073, 1.24, 0.073]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[0, 1, 2, 3, 4, 5].map((si) => (
                <BuildPieceSequence key={`wbs-slat-l-${si}`} start={0.07} end={0.22} index={4 + si} total={23} active={anim16} dropY={0.04}>
                  <mesh position={[-0.81, 0.18 + si * 0.19, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.021, 0.095, 0.92]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[0, 1, 2, 3, 4, 5].map((si) => (
                <BuildPieceSequence key={`wbs-slat-b-${si}`} start={0.07} end={0.22} index={10 + si} total={23} active={anim16} dropY={0.04}>
                  <mesh position={[0, 0.18 + si * 0.19, -0.45]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[1.64, 0.095, 0.021]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[0, 1, 2, 3, 4, 5].map((si) => (
                <BuildPieceSequence key={`wbs-slat-r-${si}`} start={0.07} end={0.22} index={16 + si} total={23} active={anim16} dropY={0.04}>
                  <mesh position={[0.81, 0.18 + si * 0.19, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.021, 0.095, 0.92]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <BuildPieceSequence start={0.07} end={0.22} index={22} total={23} active={anim16} dropY={0.06}>
                <mesh position={[0, 1.28, 0.04]} rotation={[0.14, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.78, 0.05, 1.08]} />
                </mesh>
                <group position={[-0.36, 0.48, 0.04]}>
                  <mesh material={mats.windowFrame} castShadow>
                    <boxGeometry args={[0.52, 0.92, 0.56]} />
                  </mesh>
                  <mesh position={[0, 0.48, 0]} material={mats.roofMetal}>
                    <boxGeometry args={[0.56, 0.06, 0.6]} />
                  </mesh>
                </group>
                <group position={[0.36, 0.48, 0.04]}>
                  <mesh material={mats.windowFrame} castShadow>
                    <boxGeometry args={[0.52, 0.92, 0.56]} />
                  </mesh>
                  <mesh position={[0, 0.48, 0]} material={mats.pexBlue}>
                    <boxGeometry args={[0.56, 0.06, 0.6]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
            </group>

            {/* Covered Norwegian Birch Firewood Rack (14 unbundled structural pieces 0.22..0.30 + 22 hand-stacked birch logs 0.30..0.44!) */}
            <group name="birch-firewood-rack" position={[-5.35, -0.38, 0.55]}>
              {[-0.17, 0.0, 0.17].map((bx, bi) => (
                <BuildPieceSequence key={`fwr-deck-${bi}`} start={0.22} end={0.3} index={bi} total={14} active={anim16} dropY={0.04}>
                  <mesh position={[bx, 0.05, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.145, 0.036, 1.66]} />
                  </mesh>
                  {bi === 0 && (
                    <>
                      <mesh position={[0.17, 0.018, -0.72]} material={mats.impregnatedWood}>
                        <boxGeometry args={[0.5, 0.036, 0.048]} />
                      </mesh>
                      <mesh position={[0.17, 0.018, 0.72]} material={mats.impregnatedWood}>
                        <boxGeometry args={[0.5, 0.036, 0.048]} />
                      </mesh>
                    </>
                  )}
                </BuildPieceSequence>
              ))}
              {[
                { pos: [-0.22, 0.655, 0.78] as [number, number, number], h: 1.25 },
                { pos: [0.22, 0.695, 0.78] as [number, number, number], h: 1.33 },
                { pos: [-0.22, 0.655, -0.78] as [number, number, number], h: 1.25 },
                { pos: [0.22, 0.695, -0.78] as [number, number, number], h: 1.33 },
              ].map((p, pi) => (
                <BuildPieceSequence key={`fwr-post-${pi}`} start={0.22} end={0.3} index={3 + pi} total={14} active={anim16} dropY={0.06}>
                  <mesh position={p.pos} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.058, p.h, 0.058]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[0.32, 0.68, 1.04].map((sy, si) => (
                <BuildPieceSequence key={`fwr-slat-s-${si}`} start={0.22} end={0.3} index={7 + si} total={14} active={anim16} dropY={0.04}>
                  <mesh position={[0, sy, 0.81]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.5, 0.075, 0.021]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {[0.32, 0.68, 1.04].map((sy, si) => (
                <BuildPieceSequence key={`fwr-slat-n-${si}`} start={0.22} end={0.3} index={10 + si} total={14} active={anim16} dropY={0.04}>
                  <mesh position={[0, sy, -0.81]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.5, 0.075, 0.021]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <BuildPieceSequence start={0.22} end={0.3} index={13} total={14} active={anim16} dropY={0.06}>
                <mesh position={[0, 1.35, 0]} rotation={[0, 0, 0.18]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.68, 0.04, 1.8]} />
                </mesh>
              </BuildPieceSequence>

              {BIRCH_LOGS.map((log, li) => (
                <BuildPieceSequence
                  key={`blog-${log.row}-${log.col}`}
                  start={0.3}
                  end={0.44}
                  index={li}
                  total={BIRCH_LOGS.length}
                  active={anim16}
                  dropY={0.05}
                >
                  <mesh
                    position={[0, log.y, log.z]}
                    rotation={[0, 0, Math.PI / 2]}
                    geometry={SHARED_INTERIOR_GEOMS.birchLog}
                    material={log.alt ? mats.spruceWood : mats.oakStair}
                    castShadow
                  />
                </BuildPieceSequence>
              ))}
            </group>

            {/* West Fold-Out Aluminum Fire Escape Ladder -> Eirik (0.44..0.52) */}
            <WorkerBuiltElement start={0.44} end={0.52} active={anim16} seatOffset={[-0.06, 0.05, 0]}>
              <group name="west-fire-escape-ladder" position={[-4.915, 2.16, -0.96]}>
                <mesh material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.052, 4.15, 0.058]} />
                </mesh>
                {[-1.75, -0.6, 0.55, 1.65].map((by, bi) => (
                  <mesh key={`wfelb-${bi}`} position={[0.032, by, 0]} material={mats.boltSteel}>
                    <boxGeometry args={[0.032, 0.048, 0.088]} />
                  </mesh>
                ))}
                <mesh position={[-0.032, 1.6, 0.04]} material={mats.blowerDoorRed} castShadow>
                  <boxGeometry args={[0.028, 0.085, 0.045]} />
                </mesh>
              </group>
            </WorkerBuiltElement>

            {/* 16.2 Blower Door Pressure Test Unit (50 Pa) -> Kari (0.40..0.72) */}
            <WorkerBuiltElement start={0.4} end={0.72} active={anim16} seatOffset={[0, 0.05, 0.08]}>
              <BlowerDoorRig mats={mats} active={anim16} />
            </WorkerBuiltElement>

            {/* 16.3 Ø 1500 mm Wheelchair Turning Circles -> Sindre (0.72..1.00) */}
            <WorkerBuiltElement start={0.72} end={1.0} active={anim16} seatOffset={[0, 0.02, 0]}>
              <group position={[-1.2, 0.04, 2.15]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
                  <circleGeometry args={[0.75, 40]} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} material={mats.tek17CircleRing}>
                  <ringGeometry args={[0.71, 0.76, 40]} />
                </mesh>
              </group>
              <group position={[-2.95, 0.07, -2.2]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
                  <circleGeometry args={[0.75, 40]} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} material={mats.tek17CircleRing}>
                  <ringGeometry args={[0.71, 0.76, 40]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}
    </group>
  );
};
