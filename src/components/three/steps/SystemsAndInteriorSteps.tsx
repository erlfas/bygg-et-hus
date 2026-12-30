import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';
import { liveBuildSync } from '../constructionSync';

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

interface InsulationBattSpec {
  pos: [number, number, number];
  size: [number, number, number];
  rot: [number, number, number];
  pushDir: [number, number, number];
  group: 'lars' | 'eirik' | 'henrik';
  order: number;
}

/**
 * Single-draw-call InstancedMesh pressing ~195 individual 565×1200 mm Norwegian Rockwool/Glava mineral wool batts
 * into each cc 600 mm stud & rafter bay ONE-BY-ONE (bottom batt -> upper batt, with realistic friction-fit squeeze!)
 * synced 1:1 with Lars (1.etg East/Front/Back), Eirik (1.etg West/SW) & Henrik (2.etg Knee/Rafters/350mm Loft)!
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
    let larsN = 0;
    let eirikN = 0;
    let henrikN = 0;

    const add = (
      group: 'lars' | 'eirik' | 'henrik',
      pos: [number, number, number],
      size: [number, number, number],
      pushDir: [number, number, number],
      rot: [number, number, number] = [0, 0, 0]
    ) => {
      const order = group === 'lars' ? larsN++ : group === 'eirik' ? eirikN++ : henrikN++;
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

    // --- HENRIK (2. etg Knee Walls -> 34° Sloped Rafters -> 350 mm Staggered Loft Batts!) ---
    const bayXs = Array.from({ length: 15 }, (_, i) => Number((4.2 - i * 0.6).toFixed(2)));
    for (const x of bayXs) {
      add('henrik', [x, 3.5, -3.74], [0.552, 1.32, 0.198], [0, 0, 1]);
      add('henrik', [x, 3.5, 3.74], [0.552, 1.32, 0.198], [0, 0, -1]);
    }
    for (const x of bayXs) {
      add('henrik', [x, 4.9, -2.79], [0.552, 0.25, 2.02], [0, -0.83, 0.56], [-0.593, 0, 0]);
      add('henrik', [x, 4.9, 2.79], [0.552, 0.25, 2.02], [0, -0.83, -0.56], [0.593, 0, 0]);
    }
    for (const x of bayXs) {
      add('henrik', [x, 5.545, 0], [0.552, 0.2, 3.88], [0, 1, 0]);
    }
    for (const x of bayXs) {
      add('henrik', [x, 5.72, 0], [0.59, 0.15, 3.88], [0, 1, 0]);
    }

    return { batts: list, counts: { lars: larsN, eirik: eirikN, henrik: henrikN } };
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
      const gStart = b.group === 'henrik' ? 0.1 : 0.0;
      const gU = THREE.MathUtils.clamp((u - gStart) / Math.max(0.01, 1 - gStart), 0, 1);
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

  const atticBattenXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.2; x <= 4.21; x += 0.6) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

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

  // Exact 34° sloped 2nd-floor interior bedroom partition wall (separates Loftstue/Hallway from Master Bedroom at X = 0.45, leaving open doorway Z > 0.35!)
  const partitionWall2Geom = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-3.63, 2.81);
    s.lineTo(0.35, 2.81);
    s.lineTo(0.35, 5.36);
    s.lineTo(-1.82, 5.36);
    s.lineTo(-3.63, 4.14);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.095, bevelEnabled: false });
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

  // Shared 1st-floor Bathroom North Wall Geometry with exact 0,80×0,80 m window cutout (X ∈ [-3.50..-2.70], Y ∈ [1.30..2.10], BVN 41.201 / Byggforsk 543.505!)
  const bathNorthWallGeom = useMemo(() => {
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

    return new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: false });
  }, []);

  useEffect(() => {
    return () => {
      gableDrywallGeom.dispose();
      gableInsulGeom.dispose();
      gableVaporGeom.dispose();
      partitionWall2Geom.dispose();
      frontDrywallGeom.dispose();
      frontVaporGeom.dispose();
      bathNorthWallGeom.dispose();
    };
  }, [gableDrywallGeom, gableInsulGeom, gableVaporGeom, partitionWall2Geom, frontDrywallGeom, frontVaporGeom, bathNorthWallGeom]);

  return (
    <group name="systems-and-interior-phase">
      {/* ================================================================= */}
      {/* STEG 12: 200+350mm ull -> PE-dampsperre -> 48×48 installasjonssj. */}
      {/* ================================================================= */}
      {step >= 12 && layers.insulation && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-12-insulation">
            {/* 12.1 Authentic Batt-by-Batt 565×1200 mm Mineral Wool (Byggforsk 523.255 / 525.106) pressed ONE-BY-ONE into every cc 600 bay (0.00..0.48)! */}
            {/* First (0.00..0.06): Rigid Eaves Wind Baffles (Vindavledere) so roof ventilation slot stays 100% open BEFORE any roof wool is pressed in! */}
            {([1, -1] as const).map((side, si) => (
              <BuildPieceSequence key={`eaves-baffle-${si}`} start={0.0} end={0.06} index={si} total={2} active={anim12} dropY={0.06}>
                <mesh position={[0, 5.04, side * 2.88]} rotation={[side * 0.593, 0, 0]} material={mats.windBarrier}>
                  <boxGeometry args={[9.16, 0.012, 2.25]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* ~195 Individual 565×1200 mm Rockwool/Glava Batts pressed bay-by-bay with elastic friction-fit (0.00..0.48) */}
            <BattByBattInsulation start={0.0} end={0.48} active={anim12} material={mats.insulation} />
            {/* Complete 198 mm Mineral Wool in East & West 2nd-Floor Gable Walls (cut cleanly around both escape windows) */}
            <BuildPieceSequence start={0.14} end={0.28} index={0} total={2} active={anim12} dropY={0.06}>
              <mesh position={[4.765, 0, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={gableInsulGeom} material={mats.insulation} />
            </BuildPieceSequence>
            <BuildPieceSequence start={0.14} end={0.28} index={1} total={2} active={anim12} dropY={0.06}>
              <mesh position={[-4.765, 0, 0]} rotation={[0, Math.PI / 2, 0]} geometry={gableInsulGeom} material={mats.insulation} />
            </BuildPieceSequence>
            {/* Raised Timber Cold-Loft Inspection Catwalk (Gangbro over 350 mm isolasjon, Byggforsk 525.106) from Attic Hatch to Chimney & Ducts! */}
            {[
              { pos: [0.05, 5.81, -0.18] as [number, number, number], size: [2.1, 0.032, 0.14] as [number, number, number] },
              { pos: [0.05, 5.81, -0.35] as [number, number, number], size: [2.1, 0.032, 0.14] as [number, number, number] },
              { pos: [0.05, 5.81, -0.52] as [number, number, number], size: [2.1, 0.032, 0.14] as [number, number, number] },
            ].map((cb, cbi) => (
              <BuildPieceSequence key={`loft-catwalk-${cbi}`} start={0.42} end={0.48} index={cbi} total={3} active={anim12} dropY={0.05}>
                <mesh position={cb.pos} material={mats.spruceWood} castShadow receiveShadow>
                  <boxGeometry args={cb.size} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 100 mm Acoustic Mineral Wool inside 1st/2nd-floor timber joist cavity — 5 sequential batts (trimmed clear of stairwell & ≥100 mm clear of Elementpipe at X=1.2, Z=-0.6!) */}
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

            {/* 12.3 48×48 Interior Service Cavity Battens + Cross-Layer 50 mm Mineral Wool (East/North=Lars, West=Eirik) */}
            {[0.6, 1.2, 1.8].map((y, idx) => (
              <React.Fragment key={`inst-${y}`}>
                <BuildPieceSequence start={0.74} end={1.0} index={idx} total={3} active={anim12} dropY={0.08}>
                  <mesh position={[4.52, y, 2.25]} material={mats.spruceWood}>
                    <boxGeometry args={[0.048, 0.048, 2.7]} />
                  </mesh>
                  <mesh position={[4.52, y, -2.25]} material={mats.spruceWood}>
                    <boxGeometry args={[0.048, 0.048, 2.7]} />
                  </mesh>
                  <mesh position={[1.25, y, -3.62]} material={mats.spruceWood}>
                    <boxGeometry args={[6.4, 0.048, 0.048]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.74} end={1.0} index={idx} total={3} active={anim12} dropY={0.08}>
                  <mesh position={[-4.52, y, 1.25]} material={mats.spruceWood}>
                    <boxGeometry args={[0.048, 0.048, 4.65]} />
                  </mesh>
                  {/* Front wall 48×48 interior service cavity battens (cut cleanly around entrance door & living room windows, Byggforsk 523.255!) */}
                  <mesh position={[-3.12, y, 3.62]} material={mats.spruceWood}>
                    <boxGeometry args={[2.72, 0.048, 0.048]} />
                  </mesh>
                  {y < 0.8 ? (
                    <mesh position={[1.92, y, 3.62]} material={mats.spruceWood}>
                      <boxGeometry args={[5.15, 0.048, 0.048]} />
                    </mesh>
                  ) : (
                    <>
                      <mesh position={[0.08, y, 3.62]} material={mats.spruceWood}>
                        <boxGeometry args={[1.48, 0.048, 0.048]} />
                      </mesh>
                      <mesh position={[2.5, y, 3.62]} material={mats.spruceWood}>
                        <boxGeometry args={[0.32, 0.048, 0.048]} />
                      </mesh>
                      <mesh position={[4.34, y, 3.62]} material={mats.spruceWood}>
                        <boxGeometry args={[0.38, 0.048, 0.048]} />
                      </mesh>
                    </>
                  )}
                </BuildPieceSequence>
              </React.Fragment>
            ))}
            <WorkerBuiltElement start={0.86} end={1.0} active={anim12} seatOffset={[-0.06, 0, 0]}>
              <mesh position={[4.525, 0.9, -2.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 2.66]} />
              </mesh>
              <mesh position={[4.525, 1.5, -2.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 2.66]} />
              </mesh>
              <mesh position={[1.25, 0.9, -3.625]} material={mats.insulation}>
                <boxGeometry args={[6.32, 0.54, 0.042]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.86} end={1.0} active={anim12} seatOffset={[0.06, 0, 0]}>
              <mesh position={[-4.525, 0.9, 1.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 4.6]} />
              </mesh>
              {/* Front wall 50 mm cross-layer service-cavity mineral wool */}
              <mesh position={[-3.12, 0.9, 3.625]} material={mats.insulation}>
                <boxGeometry args={[2.68, 0.54, 0.042]} />
              </mesh>
              <mesh position={[0.08, 0.9, 3.625]} material={mats.insulation}>
                <boxGeometry args={[1.44, 0.54, 0.042]} />
              </mesh>
            </WorkerBuiltElement>
            {/* 12.3B 2nd-Floor 48×48 Downlight Ceiling Service Battens (cc 600 mm, 0.74..0.92) & Knee-Wall/Gable Service Battens (0.92..1.00) -> Henrik
                Required by Byggforsk 525.101 / 523.255 so 2nd-floor LED downlights & electrical conduits NEVER puncture the PE vapor barrier! */}
            <group name="second-floor-service-cavity-battens">
              {atticBattenXs.map((bx, bi) => (
                <BuildPieceSequence
                  key={`acb-${bi}`}
                  start={0.74}
                  end={0.92}
                  index={bi}
                  total={atticBattenXs.length}
                  active={anim12}
                  dropY={0.06}
                >
                  <mesh
                    position={[bx, 5.392, 0]}
                    geometry={SHARED_INTERIOR_GEOMS.atticCeilingBatten}
                    material={mats.spruceWood}
                  />
                </BuildPieceSequence>
              ))}
              {/* Knee-Wall & 2nd-Floor East/West Gable 48×48 Interior Service-Cavity Battens installed sequentially (0.92..1.00) */}
              {[
                { pos: [0, 3.15, -3.605] as [number, number, number], size: [9.0, 0.048, 0.048] as [number, number, number] },
                { pos: [0, 3.15, 3.605] as [number, number, number], size: [9.0, 0.048, 0.048] as [number, number, number] },
                { pos: [0, 3.75, -3.605] as [number, number, number], size: [9.0, 0.048, 0.048] as [number, number, number] },
                { pos: [0, 3.75, 3.605] as [number, number, number], size: [9.0, 0.048, 0.048] as [number, number, number] },
                { pos: [4.544, 3.15, 0] as [number, number, number], size: [0.038, 0.048, 7.1] as [number, number, number] },
                { pos: [-4.544, 3.15, 0] as [number, number, number], size: [0.038, 0.048, 7.1] as [number, number, number] },
                { pos: [4.544, 3.85, -2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [-4.544, 3.85, -2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [4.544, 3.85, 2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [-4.544, 3.85, 2.1] as [number, number, number], size: [0.038, 0.048, 2.95] as [number, number, number] },
                { pos: [4.544, 4.92, 0] as [number, number, number], size: [0.038, 0.048, 4.4] as [number, number, number] },
                { pos: [-4.544, 4.92, 0] as [number, number, number], size: [0.038, 0.048, 4.4] as [number, number, number] },
              ].map((b, bi) => (
                <BuildPieceSequence key={`kwgb-${bi}`} start={0.92} end={1.0} index={bi} total={12} active={anim12} dropY={0.05}>
                  <mesh position={b.pos} material={mats.spruceWood}>
                    <boxGeometry args={b.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>
          </group>
        </StepGroup>
      )}

      {/* 12.2 Continuous 0.15 mm PE Vapor Barrier Foil (0.48..0.74: East/North=Lars, West dry=Eirik, 2nd floor=Henrik!) */}
      {step >= 12 && layers.membranes && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-12-vapor-barrier-walls">
            <WorkerBuiltElement start={0.48} end={0.61} active={anim12} unrollAxis="y" origin={[4.56, 0.05, 2.25]}>
              <mesh position={[4.56, 1.25, 2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[4.555, 1.25, 2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.61} end={0.74} active={anim12} unrollAxis="y" origin={[4.56, 0.05, -2.25]}>
              <mesh position={[4.56, 1.25, -2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[1.28, 1.25, -3.66]} material={mats.vaporBarrier}>
                <planeGeometry args={[6.52, 2.4]} />
              </mesh>
              <mesh position={[4.57, 2.66, 0]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 0.36]} />
              </mesh>
              {/* Continuous 360° Floor-Junction PE Vapor-Barrier Ribbon + Green Tape on North Rim Joist (Byggforsk 522.351 / TEK17 § 14-3!) */}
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
            <WorkerBuiltElement start={0.42} end={0.74} active={anim12} unrollAxis="y" origin={[-4.56, 0.05, 1.22]}>
              <mesh position={[-4.56, 1.25, 1.22]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[4.86, 2.4]} />
              </mesh>
              {/* Continuous 0,15 mm PE Vapor Barrier Foil (single ExtrudeGeometry with exact door/window cutouts!) & Green Tape on Front Warm Wall (Byggforsk 523.255!) */}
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
              {/* Continuous 360° Floor-Junction PE Vapor-Barrier Ribbon + Green Tape on Front/South Rim Joist (Byggforsk 522.351 / TEK17 § 14-3!) */}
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
            {/* 23×48 Timber Clamping Battens (Klemlister) along Bottom Wall Plates (y = 0.04) + 4 Airtight Interior Vapor-Barrier Pipe Collars (Dampsperremansjetter — Byggforsk 523.255 / TEK17 § 14-3!) */}
            <WorkerBuiltElement start={0.58} end={0.74} active={anim12} seatOffset={[0, 0.04, 0]}>
              <group name="vapor-barrier-clamping-battens">
                <mesh position={[4.545, 0.04, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[0.023, 0.048, 7.22]} />
                </mesh>
                <mesh position={[0, 0.04, -3.645]} material={mats.spruceWood}>
                  <boxGeometry args={[9.06, 0.048, 0.023]} />
                </mesh>
                <mesh position={[-4.545, 0.04, 1.22]} material={mats.spruceWood}>
                  <boxGeometry args={[0.023, 0.048, 4.86]} />
                </mesh>
                <mesh position={[-3.12, 0.04, 3.642]} material={mats.spruceWood}>
                  <boxGeometry args={[2.82, 0.048, 0.023]} />
                </mesh>
                <mesh position={[1.92, 0.04, 3.642]} material={mats.spruceWood}>
                  <boxGeometry args={[5.22, 0.048, 0.023]} />
                </mesh>
              </group>
              <group name="vapor-barrier-penetration-collars">
                {/* 1. Fresh-air intake duct collar (West wall, z = -3.12) */}
                <group position={[-4.555, 2.64, -3.12]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.008, 0.28, 0.28]} />
                  </mesh>
                  <mesh position={[0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.106, 0.116, 0.026, 16]} />
                  </mesh>
                </group>
                {/* 2. Heat-pump refrigerant conduit collar (West wall, z = -2.83) */}
                <group position={[-4.555, 0.5, -2.83]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.008, 0.18, 0.18]} />
                  </mesh>
                  <mesh position={[0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.046, 0.056, 0.024, 14]} />
                  </mesh>
                </group>
                {/* 3. Frost-free garden tap collar (East wall, z = 2.25) */}
                <group position={[4.555, 0.58, 2.25]}>
                  <mesh material={mats.tapeGreen}>
                    <boxGeometry args={[0.008, 0.15, 0.15]} />
                  </mesh>
                  <mesh position={[-0.012, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.radonMembrane}>
                    <cylinderGeometry args={[0.028, 0.036, 0.022, 12]} />
                  </mesh>
                </group>
                {/* 4. NEK 399 electrical & fiber intake collar (North wall, x = -0.30) */}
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
          </group>
          {/* 2nd-Floor Unbroken PE Vapor Barrier -> Henrik (0.42..0.74) */}
          <WorkerBuiltElement start={0.42} end={0.74} active={anim12} unrollAxis="x" origin={[0, 5.42, 0]}>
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
              {/* Continuous 0,15 mm PE Vapor Barrier Foil & Green Seam Tape on BOTH 2nd-Floor East & West Gable Walls (Byggforsk 523.255 / TEK17 § 14-3!) */}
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
      {/* STEG 14: Våtrom i 100 % BVN-kronologi — 1:1 med Ingrid & Håkon!   */}
      {/* ================================================================= */}
      {step >= 14 && layers.interior && (
        <StepGroup stepId={14} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-14-wetroom-bathroom">
            {/* 14.1A Green Våtromsgips (12,5 mm) on ALL 4 Bathroom Walls & WC Cistern Box (North wall cut cleanly around 0,80×0,80 bathroom window!) -> Ingrid (0.00..0.11) */}
            <WorkerBuiltElement start={0.0} end={0.11} active={anim14} seatOffset={[0.06, 0.06, 0]}>
              <mesh position={[-4.49, 1.24, -2.42]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.016, 2.44, 2.34]} />
              </mesh>
              <mesh position={[0, 0, -3.584]} geometry={bathNorthWallGeom} material={mats.wetroomBoard} receiveShadow />
              {/* 12,5 mm våtromsplate on bathroom side of East wall (x = -2.056) & South wall around bathroom doorway (z = -1.254) — BVN 41.201 */}
              <mesh position={[-2.056, 1.24, -2.42]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.0125, 2.44, 2.34]} />
              </mesh>
              <mesh position={[-3.76, 1.24, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[1.46, 2.44, 0.0125]} />
              </mesh>
              <mesh position={[-2.6, 2.26, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.88, 0.4, 0.0125]} />
              </mesh>
              <mesh position={[-2.12, 1.24, -1.254]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.12, 2.44, 0.0125]} />
              </mesh>
              <mesh position={[-4.36, 0.6, -1.62]} material={mats.wetroomBoard} castShadow receiveShadow>
                <boxGeometry args={[0.24, 1.14, 0.62]} />
              </mesh>
            </WorkerBuiltElement>
            {/* 14.1B 1:50 Sloped Screed, HC Waterproof Door Curb (≤ 25 mm) at South Bathroom Doorway (X ∈ [-3.02..-2.18], Z = -1.20) & Drain Housing -> Ingrid & Håkon (0.11..0.22) */}
            <WorkerBuiltElement start={0.11} end={0.22} active={anim14} seatOffset={[0, -0.05, 0]}>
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
            {/* 14.2B Complete Corner Bands (ALL 4 Floor/Wall Junctions, ALL 4 Vertical Corners & Door Threshold Upstand) + All Pipe Collars (Shower, Vanity Supply, WC Waste/Flush & Ø40 Vanity Waste) -> Ingrid (0.28..0.34) */}
            <WorkerBuiltElement start={0.28} end={0.34} active={anim14} seatOffset={[0.04, 0.04, 0.04]}>
              {/* Floor/Wall Corner Bands along ALL 4 Perimeter Walls */}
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
              {/* Door Threshold Upstand Corner Band (Dørterskel-oppkant, BVN 41.201) */}
              <mesh position={[-2.6, 0.036, -1.245]} material={mats.tapeGreen}>
                <boxGeometry args={[0.88, 0.024, 0.014]} />
              </mesh>
              {/* Vertical Corner Bands in ALL 4 Bathroom Corners (NW, NE, SW, SE) */}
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
              {/* Pipe Collars: Shower supply (2×), Vanity supply (2×), Ø40 Vanity waste (1×), WC Ø110 waste & flush pipe (2×) */}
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
            {/* 14.2C 2-Coat Floor Membrane + HC Waterproof Membrane Upstand across South Bathroom Doorway (TEK17 § 13-15 / BVN 41.201!) -> Ingrid (0.34..0.41) & Wall Membrane -> Ingrid (0.41..0.48) */}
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
              {/* Blue waterproof membrane on East & South interior bathroom walls (all 4 bathroom walls membrane-coated before tiling, BVN 41.201!) */}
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

            {/* 14.3A Wall Tiles (4 horizontal courses on West & East walls 0.48..0.54, then North wall + tiled window reveal + South wall + WC cistern 0.54..0.573) -> Ingrid */}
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
              {/* Deep tiled bathroom window reveal (X ∈ [-3.50..-2.70], Y ∈ [1.30..2.10]) with 4° inward-sloped sill shedding splash water back into bathroom */}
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
              {/* South Bathroom Interior Wetroom Wall Tiles (cleanly cut around bathroom door X ∈ [-3.02..-2.18]!) & WC Cistern */}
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
              {/* Brushed-Steel Tile Edge Trim Profiles (Flislister på ytterhjørner av WC-sisternekasse, BVN 41.201 / Byggforsk 543.505!) */}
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
            {/* 14.3B 16 Individual 60×60 cm Floor Tiles (4×4 grid, tile-by-tile 0.573..0.655), then Oak Wetroom Threshold & Stainless Drain Grate (0.655..0.667) -> Ingrid */}
            {BATH_FLOOR_TILES.map((tile, i) => (
              <BuildPieceSequence key={`bath-ftile-${i}`} start={0.573} end={0.655} index={i} total={16} active={anim14} dropY={0.05}>
                <mesh
                  position={[tile.x, tile.isDrain ? 0.046 : 0.049, tile.z]}
                  geometry={SHARED_INTERIOR_GEOMS.bathFloorTile}
                  material={mats.wetroomTile}
                  receiveShadow
                />
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.655} end={0.667} active={anim14} seatOffset={[0, 0.04, 0]}>
              {/* HC-Compliant Oak Bathroom Threshold: top y = 0.050 (23 mm above 0.027 hallway parquet ≤ 25 mm — TEK17 § 12-13!) */}
              <mesh position={[-2.6, 0.042, -1.2]} material={mats.oakStair} castShadow receiveShadow>
                <boxGeometry args={[0.9, 0.016, 0.125]} />
              </mesh>
              <mesh position={[-3.75, 0.06, -2.95]} material={mats.boltSteel} castShadow>
                <boxGeometry args={[0.18, 0.008, 0.18]} />
              </mesh>
              {[-0.05, -0.025, 0, 0.025, 0.05].map((dz, di) => (
                <mesh key={`h-dslot-${di}`} position={[-3.75, 0.065, -2.95 + dz]} material={mats.windowFrame}>
                  <boxGeometry args={[0.135, 0.003, 0.01]} />
                </mesh>
              ))}
            </WorkerBuiltElement>
            {/* 14.3C Silicone Corner Beads around ALL 4 Bathroom Perimeter Walls — strip-by-strip -> Ingrid (0.667..0.76) */}
            {[
              { pos: [-4.448, 1.24, -3.528] as [number, number, number], rot: [0, 0, 0] as [number, number, number], len: 2.38 },
              { pos: [-2.082, 1.24, -3.528] as [number, number, number], rot: [0, 0, 0] as [number, number, number], len: 2.38 },
              { pos: [-3.28, 0.064, -3.528] as [number, number, number], rot: [0, 0, Math.PI / 2] as [number, number, number], len: 2.36 },
              { pos: [-4.448, 0.064, -2.42] as [number, number, number], rot: [Math.PI / 2, 0, 0] as [number, number, number], len: 2.26 },
              { pos: [-2.082, 0.064, -2.42] as [number, number, number], rot: [Math.PI / 2, 0, 0] as [number, number, number], len: 2.26 },
              { pos: [-3.76, 0.064, -1.28] as [number, number, number], rot: [0, 0, Math.PI / 2] as [number, number, number], len: 1.44 },
            ].map((bead, bi) => (
              <BuildPieceSequence key={`silicone-${bi}`} start={0.667} end={0.76} index={bi} total={6} active={anim14} dropY={0.03}>
                <mesh position={bead.pos} rotation={bead.rot} material={mats.trimWhite}>
                  <cylinderGeometry args={[0.009, 0.009, bead.len, 8]} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 14.4A Wall-Hung WC -> Håkon (0.76..0.88), Shower Glass/Mixer/Towel Rail -> Håkon (0.88..1.00), Oak Vanity & LED Mirror -> Ingrid (0.76..1.00)! */}
            <WorkerBuiltElement start={0.88} end={1.0} active={anim14} seatOffset={[0, 0.07, 0.07]}>
              <group position={[-3.05, 1.06, -3.05]}>
                <mesh material={mats.windowGlass}>
                  <boxGeometry args={[0.015, 2.0, 0.96]} />
                </mesh>
                <mesh position={[0, 0, -0.47]} material={mats.windowFrame}>
                  <boxGeometry args={[0.028, 2.02, 0.028]} />
                </mesh>
                {/* Glued Brushed-Steel Floor U-Channel & Silicone Sweep Seal (BVN 41.201 — NEVER screw shower glass brackets through wetroom floor membrane!) */}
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
            <WorkerBuiltElement start={0.76} end={1.0} active={anim14} seatOffset={[0, 0.07, 0.07]}>
              <group position={[-2.5, 0.72, -3.29]}>
                <mesh material={mats.oakStair} castShadow receiveShadow>
                  <boxGeometry args={[0.78, 0.48, 0.44]} />
                </mesh>
                <mesh position={[0, 0.26, 0]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.8, 0.055, 0.46]} />
                </mesh>
                <mesh position={[0, 0.34, -0.14]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.016, 0.02, 0.14, 10]} />
                </mesh>
                <mesh position={[0, 0.85, -0.22]} material={mats.mirrorGlass}>
                  <boxGeometry args={[0.74, 0.68, 0.02]} />
                </mesh>
                <mesh position={[0, 0.85, -0.232]} material={mats.warmLed}>
                  <boxGeometry args={[0.78, 0.72, 0.01]} />
                </mesh>
                {/* Brushed-Chrome P-Trap & Ø40 Wall Waste Pipe beneath Floating Vanity (Vannlås, BVN 41.201) */}
                <mesh position={[0, -0.32, -0.08]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.018, 0.018, 0.16, 10]} />
                </mesh>
                <mesh position={[0, -0.38, -0.15]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.018, 0.018, 0.16, 10]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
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
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 15: Vegggips -> Ullpapp/parkett -> Kjøkken -> Pipe -> Trapp  */}
      {/* ================================================================= */}
      {step >= 15 && layers.interior && (
        <StepGroup stepId={15} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-15-interior-pipe-stairs">
            {/* 15.1A 1st-Floor Interior Partition Drywall, R30 Steel Column Cladding & Tech-Room Door -> Eirik (0.00..0.16) */}
            <WorkerBuiltElement start={0.0} end={0.16} active={anim15} seatOffset={[0, 0.06, 0]}>
              <mesh position={[-2.0, 1.27, -2.4]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.12, 2.5, 2.4]} />
              </mesh>
              <mesh position={[-3.2, 1.27, -1.2]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.5, 2.5, 0.12]} />
              </mesh>
              <mesh position={[-0.02, 1.27, -2.94]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.1, 2.5, 1.38]} />
              </mesh>
              <mesh position={[-1.01, 1.27, -2.26]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.02, 2.5, 0.1]} />
              </mesh>
              {/* Teknisk rom door with 15 mm balanced-ventilation transfer undercut above oak threshold (TEK17 § 13-2) */}
              <group position={[-1.05, 1.078, -2.2]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.82, 1.97, 0.045]} />
                </mesh>
                <mesh position={[-0.44, -0.008, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0.44, -0.008, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0, 1.017, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.95, 0.068, 0.026]} />
                </mesh>
                <mesh position={[0.3, -0.06, 0.04]} material={mats.boltSteel}>
                  <boxGeometry args={[0.11, 0.02, 0.045]} />
                </mesh>
              </group>
              {/* R 30 Fire-Protected Gypsum Cladding (15 mm branngips + fotlist) enclosing ALL THREE load-bearing HEB 200 steel columns (center, West & East, TEK17 § 11-4 / Byggforsk 520.321!) */}
              {[
                { x: -0.2, w: 0.16, d: 0.16 },
                { x: -4.48, w: 0.16, d: 0.16 },
                { x: 4.62, w: 0.15, d: 0.14 },
              ].map((col, ci) => (
                <group key={`r30-col-${ci}`} name={`r30-column-fire-cladding-${ci}`} position={[col.x, 0, 0]}>
                  <mesh position={[0, 1.27, 0]} material={mats.drywall} castShadow receiveShadow>
                    <boxGeometry args={[col.w, 2.5, col.d]} />
                  </mesh>
                  <mesh position={[0, 0.055, 0]} material={mats.trimWhite}>
                    <boxGeometry args={[col.w + 0.016, 0.065, col.d + 0.016]} />
                  </mesh>
                </group>
              ))}
            </WorkerBuiltElement>
            {/* 15.1B Acoustic Wool Felt Underlayment (Ullpapp, 0.16..0.21) + Oak Parquet, Technical-Room Wet-Zone, Baseboards & Fire Extinguisher (0.16..0.28) -> Eirik */}
            <WorkerBuiltElement start={0.16} end={0.21} active={anim15} seatOffset={[0, 0.03, 0]}>
              {/* Continuous Grey Wool Felt Underlayment (Ullpapp / Trinnlydsduk) strictly beneath 1st-floor oak parquet in dry rooms */}
              <mesh position={[2.24, 0.007, -0.01]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[4.46, 0.004, 7.16]} />
              </mesh>
              <mesh position={[-1.0, 0.007, 0.66]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[1.98, 0.004, 5.82]} />
              </mesh>
              <mesh position={[-3.24, 0.007, 1.19]} material={mats.geotextile} receiveShadow>
                <boxGeometry args={[2.46, 0.004, 4.76]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.16} end={0.28} active={anim15} seatOffset={[0, 0.06, 0]}>
              {/* Oak Parquet strictly in DRY rooms — NEVER under Technical Room hot-water cylinder/drain (TEK17 § 13-15)! */}
              <mesh position={[2.24, 0.018, -0.01]} material={mats.parquet} receiveShadow>
                <boxGeometry args={[4.48, 0.018, 7.18]} />
              </mesh>
              <mesh position={[-1.0, 0.018, 0.66]} material={mats.parquet} receiveShadow>
                <boxGeometry args={[2.0, 0.018, 5.84]} />
              </mesh>
              <mesh position={[-3.24, 0.018, 1.19]} material={mats.parquet} receiveShadow>
                <boxGeometry args={[2.48, 0.018, 4.78]} />
              </mesh>
              {/* Waterproof Tiled Wet-Zone Floor + 25 mm Waterproof Threshold Upstand inside Technical Room (TEK17 § 13-15 / BVN 41.201!) */}
              <mesh position={[-1.01, 0.02, -2.94]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[1.92, 0.022, 1.28]} />
              </mesh>
              <mesh position={[-1.05, 0.036, -2.28]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.88, 0.035, 0.045]} />
              </mesh>
              {/* Stepped oak wetroom threshold over Teknisk rom 25 mm membrane upstand (TEK17 § 13-15) */}
              <mesh position={[-1.05, 0.058, -2.24]} material={mats.oakStair} castShadow>
                <boxGeometry args={[0.88, 0.018, 0.115]} />
              </mesh>
              <group name="tek17-fire-extinguisher" position={[-0.24, 0.02, -2.08]}>
                <mesh position={[0, 0.28, 0]} material={mats.blowerDoorRed} castShadow>
                  <cylinderGeometry args={[0.082, 0.082, 0.44, 14]} />
                </mesh>
                <mesh position={[0, 0.52, 0]} material={mats.blowerDoorRed}>
                  <sphereGeometry args={[0.082, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
                </mesh>
                <mesh position={[0, 0.61, 0]} material={mats.stoveIron}>
                  <boxGeometry args={[0.095, 0.05, 0.04]} />
                </mesh>
                <mesh position={[0.075, 0.36, 0.02]} material={mats.stoveIron}>
                  <cylinderGeometry args={[0.012, 0.012, 0.38, 8]} />
                </mesh>
              </group>
              <mesh position={[-1.93, 0.055, -2.4]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 2.4]} />
              </mesh>
              <mesh position={[-1.01, 0.055, -2.2]} material={mats.trimWhite}>
                <boxGeometry args={[2.02, 0.065, 0.016]} />
              </mesh>
              <mesh position={[0.04, 0.055, -2.94]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 1.38]} />
              </mesh>
              <mesh position={[-3.2, 0.055, -1.13]} material={mats.trimWhite}>
                <boxGeometry args={[2.5, 0.065, 0.016]} />
              </mesh>
              <mesh position={[4.468, 0.055, 0]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 7.16]} />
              </mesh>
              <mesh position={[-4.468, 0.055, 1.22]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 4.84]} />
              </mesh>
              <mesh position={[-0.43, 0.055, -3.568]} material={mats.trimWhite}>
                <boxGeometry args={[3.17, 0.065, 0.016]} />
              </mesh>
            </WorkerBuiltElement>
            {/* 15.1C Modern Scandinavian Kitchen + Wall-Mounted Kitchen Fire Blanket (clear of tall tower!) -> Eirik (0.28..0.42) */}
            <WorkerBuiltElement start={0.28} end={0.42} active={anim15} seatOffset={[0, 0.07, 0.08]}>
              <group name="tek17-kitchen-fire-blanket" position={[4.455, 1.44, -2.45]} rotation={[0, -Math.PI / 2, 0]}>
                <mesh material={mats.blowerDoorRed} castShadow>
                  <boxGeometry args={[0.18, 0.26, 0.038]} />
                </mesh>
                <mesh position={[-0.03, -0.15, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.014, 0.06, 0.008]} />
                </mesh>
                <mesh position={[0.03, -0.15, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.014, 0.06, 0.008]} />
                </mesh>
              </group>
              <group name="norwegian-kitchen" position={[2.65, 0, -3.28]}>
                {/* Tall Integrated Fridge & Built-In Wall Oven Column (Høyskap) filling left nook cleanly beside Teknisk rom! */}
                <group name="kitchen-tall-tower" position={[-2.12, 1.15, 0]}>
                  <mesh material={mats.windowFrame} castShadow receiveShadow>
                    <boxGeometry args={[0.86, 2.28, 0.62]} />
                  </mesh>
                  {/* Integrated fridge/freezer vertical seam & brushed-steel handles on left half */}
                  <mesh position={[-0.02, 0, 0.312]} material={mats.stoveIron}>
                    <boxGeometry args={[0.01, 2.22, 0.008]} />
                  </mesh>
                  <mesh position={[-0.08, 0.25, 0.324]} material={mats.boltSteel}>
                    <boxGeometry args={[0.016, 0.38, 0.018]} />
                  </mesh>
                  <mesh position={[-0.08, -0.45, 0.324]} material={mats.boltSteel}>
                    <boxGeometry args={[0.016, 0.32, 0.018]} />
                  </mesh>
                  {/* Built-in black-glass wall oven (Stekeovn) with brushed-steel handle & glowing clock bar on right half */}
                  <group position={[0.2, 0.06, 0.312]}>
                    <mesh material={mats.stoveIron}>
                      <boxGeometry args={[0.38, 0.44, 0.014]} />
                    </mesh>
                    <mesh position={[0, 0.16, 0.01]} material={mats.galvanizedSteel}>
                      <boxGeometry args={[0.34, 0.055, 0.008]} />
                    </mesh>
                    <mesh position={[0, 0.16, 0.016]} material={mats.cyanLed}>
                      <boxGeometry args={[0.07, 0.016, 0.004]} />
                    </mesh>
                    <mesh position={[0, 0.09, 0.024]} material={mats.boltSteel}>
                      <boxGeometry args={[0.3, 0.016, 0.022]} />
                    </mesh>
                  </group>
                </group>
                {/* Lower base cabinets (matte dark Nordic slate) with horizontal brushed-steel drawer pulls */}
                <mesh position={[0, 0.44, 0]} material={mats.windowFrame} castShadow receiveShadow>
                  <boxGeometry args={[3.35, 0.86, 0.62]} />
                </mesh>
                {[-1.25, -0.65, 0.0, 0.72, 1.35].map((dx, di) => (
                  <React.Fragment key={`kdr-${di}`}>
                    <mesh position={[dx, 0.72, 0.318]} material={mats.boltSteel}>
                      <boxGeometry args={[0.26, 0.014, 0.018]} />
                    </mesh>
                    <mesh position={[dx, 0.42, 0.318]} material={mats.boltSteel}>
                      <boxGeometry args={[0.26, 0.014, 0.018]} />
                    </mesh>
                  </React.Fragment>
                ))}
                {/* Warm solid oak countertop (Benkeplate 40 mm eik) */}
                <mesh position={[0, 0.89, 0.01]} material={mats.oakStair} castShadow receiveShadow>
                  <boxGeometry args={[3.4, 0.042, 0.65]} />
                </mesh>
                {/* Compact Matte-Black Espresso Machine (Kaffemaskin) & White Mug on left oak counter */}
                <group position={[-1.35, 0.91, -0.06]}>
                  <mesh position={[0, 0.15, 0]} material={mats.stoveIron} castShadow>
                    <boxGeometry args={[0.22, 0.3, 0.24]} />
                  </mesh>
                  <mesh position={[0, 0.22, 0.125]} material={mats.galvanizedSteel}>
                    <boxGeometry args={[0.16, 0.06, 0.014]} />
                  </mesh>
                  <mesh position={[0, 0.045, 0.1]} material={mats.trimWhite}>
                    <cylinderGeometry args={[0.032, 0.028, 0.07, 10]} />
                  </mesh>
                </group>
                {/* Stainless steel sink basin, arched gooseneck kitchen tap & TEK17 § 15-5 dishwasher shutoff valve (avstengningskran) beneath kitchen window */}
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
                {/* Under-sink Waterguard moisture sensor strip at kitchen toe-kick (TEK17 § 15-5 / Byggforsk 553.112!) */}
                <mesh position={[-0.65, 0.036, 0.314]} material={mats.tek17Circle}>
                  <boxGeometry args={[0.62, 0.012, 0.012]} />
                </mesh>
                {/* Black glass induction cooktop (Induksjonstopp 60 cm) with 4 subtle cooking-zone rings */}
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
                {/* Brushed steel extractor hood (Kjøkkenventilator), NEK 400 Komfyrvakt sensor, upper cabinet & warm LED task strip */}
                <mesh position={[0.72, 1.78, -0.04]} material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.68, 0.22, 0.48]} />
                </mesh>
                {/* Mandatory NEK 400 § 823 Induction Stove Guard (Komfyrvakt) mounted cleanly under hood */}
                <group position={[0.72, 1.655, 0.14]}>
                  <mesh material={mats.trimWhite}>
                    <boxGeometry args={[0.095, 0.026, 0.05]} />
                  </mesh>
                  <mesh position={[0, -0.015, 0.01]} material={mats.greenLed}>
                    <boxGeometry args={[0.028, 0.008, 0.018]} />
                  </mesh>
                </group>
                <mesh position={[0.72, 2.18, -0.14]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.24, 0.62, 0.24]} />
                </mesh>
                {/* Dedicated EI 30 Fire-Insulated Kitchen Grease Exhaust Duct exiting through North Exterior Wall + Stainless Backdraft Louver Grille (Byggforsk 552.302 / TEK17 § 13-2 — strictly separate from HRV!) */}
                <mesh position={[0.72, 2.32, -0.44]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.075, 0.075, 0.56, 12]} />
                </mesh>
                <group name="kitchen-exterior-grease-grille" position={[0.72, 2.32, -0.705]}>
                  <mesh material={mats.galvanizedSteel} castShadow>
                    <boxGeometry args={[0.22, 0.22, 0.036]} />
                  </mesh>
                  {[-0.055, -0.018, 0.018, 0.055].map((ly, li) => (
                    <mesh key={`kgg-${li}`} position={[0, ly, -0.02]} rotation={[0.35, 0, 0]} material={mats.windowFrame}>
                      <boxGeometry args={[0.16, 0.014, 0.014]} />
                    </mesh>
                  ))}
                </group>
                <mesh position={[1.38, 1.92, -0.1]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.62, 0.72, 0.36]} />
                </mesh>
                {/* Warm Under-Cabinet LED Kitchen Task Light Strip (Benkebelysning, cutaway-clipped!) */}
                <mesh position={[1.38, 1.552, -0.1]} material={mats.warmLed}>
                  <boxGeometry args={[0.54, 0.012, 0.035]} />
                </mesh>
                {/* Mandatory TEK17 § 15-5 Kitchen Automatic Water-Stop Control Switch (Waterguard trådløs bryter) + Waterproof Under-Sink/Dishwasher Drip Tray (Lekkasjebakke, Byggforsk 541.805)! */}
                <group position={[-0.08, 1.18, -0.28]}>
                  <mesh material={mats.trimWhite}>
                    <boxGeometry args={[0.065, 0.065, 0.016]} />
                  </mesh>
                  <mesh position={[0, 0.008, 0.01]} material={mats.cyanLed}>
                    <boxGeometry args={[0.018, 0.012, 0.004]} />
                  </mesh>
                </group>
                <mesh name="kitchen-leak-drip-tray" position={[0.12, 0.012, 0.04]} material={mats.trimWhite}>
                  <boxGeometry args={[0.64, 0.014, 0.58]} />
                </mesh>
                <mesh position={[0.72, 1.28, -0.282]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[1.9, 0.72, 0.016]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
            {/* 1st-Floor Finished Ceiling (7 sequential drywall panels 0.00..0.11 + 6 sequential LED downlights 0.11..0.16), Wall Drywall, Window Trims & 4 sequential ELKO Faceplates -> Eirik (0.00..0.16) */}
            <group name="first-floor-finished-ceiling">
              {/* 1st-Floor Ceiling Drywall cleanly trimmed ≥ 100 mm around Elementpipe at (1.2, -0.6) (TEK17 § 11-8 / Byggforsk 552.135!) */}
              {[
                { pos: [-0.17, 2.523, 0] as [number, number, number], size: [2.1, 0.016, 7.22] as [number, number, number] },
                { pos: [3.01, 2.523, 0] as [number, number, number], size: [2.98, 0.016, 7.22] as [number, number, number] },
                { pos: [1.2, 2.523, -2.265] as [number, number, number], size: [0.64, 0.016, 2.69] as [number, number, number] },
                { pos: [1.2, 2.523, 1.665] as [number, number, number], size: [0.64, 0.016, 3.89] as [number, number, number] },
                { pos: [-2.86, 2.523, -1.61] as [number, number, number], size: [3.28, 0.016, 3.98] as [number, number, number] },
                { pos: [-2.86, 2.523, 3.02] as [number, number, number], size: [3.28, 0.016, 1.2] as [number, number, number] },
                { pos: [-4.06, 2.523, 1.4] as [number, number, number], size: [0.9, 0.016, 1.98] as [number, number, number] },
              ].map((panel, pi) => (
                <BuildPieceSequence key={`c1-drywall-${pi}`} start={0.0} end={0.11} index={pi} total={7} active={anim15} dropY={0.04}>
                  <mesh position={panel.pos} material={mats.drywall} receiveShadow>
                    <boxGeometry args={panel.size} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* 6 Recessed Warm LED Ceiling Downlights protruding 8 mm flush beneath ceiling face — installed one-by-one! */}
              {[
                [1.8, -2.5],
                [3.3, -2.5],
                [3.4, 0.2],
                [3.4, 1.75],
                [0.4, 1.75],
                [-0.2, -1.8],
              ].map(([lx, lz], li) => (
                <BuildPieceSequence key={`cspot-${li}`} start={0.11} end={0.16} index={li} total={6} active={anim15} dropY={0.04}>
                  <group position={[lx, 2.506, lz]}>
                    <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                    <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                  </group>
                </BuildPieceSequence>
              ))}
            </group>
            <WorkerBuiltElement start={0.0} end={0.16} active={anim15} seatOffset={[0, 0.06, 0]}>
              {/* Solid White Interior Bathroom Door (M9, ≥ 800 mm clear width) with 15 mm ventilation air-transfer undercut above oak wetroom threshold (TEK17 § 13-2 / § 12-9!) */}
              <group position={[-2.6, 1.078, -1.14]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.84, 1.97, 0.045]} />
                </mesh>
                <mesh position={[-0.45, -0.008, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0.45, -0.008, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0, 1.017, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.97, 0.068, 0.026]} />
                </mesh>
                <mesh position={[0.31, -0.06, 0.04]} material={mats.boltSteel}>
                  <boxGeometry args={[0.11, 0.02, 0.045]} />
                </mesh>
              </group>
              {/* Finished Painted Interior Drywall Linings (12,5 mm gips) flush INSIDE 48×48 service battens (ZERO yellow wool bleed-through!) */}
              <mesh position={[-0.43, 1.27, -3.584]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[3.17, 2.5, 0.024]} />
              </mesh>
              <mesh position={[3.68, 1.27, -3.584]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.72, 2.5, 0.024]} />
              </mesh>
              <mesh position={[2.0, 0.5, -3.584]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.64, 1.0, 0.024]} />
              </mesh>
              <mesh position={[2.0, 2.31, -3.584]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.64, 0.42, 0.024]} />
              </mesh>
              {/* Complete East 1st-floor drywall flush INSIDE 48×48 battens (X = 4.484 — ZERO mineral wool bleed!) */}
              <mesh position={[4.484, 1.27, 2.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.024, 2.5, 2.86]} />
              </mesh>
              <mesh position={[4.484, 1.27, -2.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.024, 2.5, 2.86]} />
              </mesh>
              <mesh position={[4.484, 0.43, 0]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.024, 0.86, 1.62]} />
              </mesh>
              <mesh position={[4.484, 2.31, 0]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.024, 0.42, 1.62]} />
              </mesh>
              {/* Crisp White Interior Window Casings (Gerikter) & Deep Reveal Linings (Utforinger) for 1st-Floor East & Rear Kitchen Windows! */}
              <group name="first-floor-east-window-trim" position={[4.468, 1.475, 0]}>
                <mesh position={[0, 0.655, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.022, 0.075, 1.74]} />
                </mesh>
                <mesh position={[0, -0.655, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.022, 0.075, 1.74]} />
                </mesh>
                <mesh position={[0, 0, -0.835]} material={mats.trimWhite}>
                  <boxGeometry args={[0.022, 1.38, 0.075]} />
                </mesh>
                <mesh position={[0, 0, 0.835]} material={mats.trimWhite}>
                  <boxGeometry args={[0.022, 1.38, 0.075]} />
                </mesh>
                {/* White reveal lining boxes (utforinger) concealing wall framing depth */}
                <mesh position={[0.14, 0.62, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.28, 0.02, 1.6]} />
                </mesh>
                <mesh position={[0.14, -0.62, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.28, 0.02, 1.6]} />
                </mesh>
                <mesh position={[0.14, 0, -0.795]} material={mats.trimWhite}>
                  <boxGeometry args={[0.28, 1.24, 0.02]} />
                </mesh>
                <mesh position={[0.14, 0, 0.795]} material={mats.trimWhite}>
                  <boxGeometry args={[0.28, 1.24, 0.02]} />
                </mesh>
              </group>
              <group name="first-floor-kitchen-window-trim" position={[2.0, 1.55, -3.568]}>
                <mesh position={[0, 0.58, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[1.74, 0.075, 0.022]} />
                </mesh>
                <mesh position={[0, -0.58, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[1.74, 0.075, 0.022]} />
                </mesh>
                <mesh position={[-0.835, 0, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.075, 1.22, 0.022]} />
                </mesh>
                <mesh position={[0.835, 0, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.075, 1.22, 0.022]} />
                </mesh>
                <mesh position={[0, 0.545, -0.14]} material={mats.trimWhite}>
                  <boxGeometry args={[1.6, 0.02, 0.28]} />
                </mesh>
                <mesh position={[0, -0.545, -0.14]} material={mats.trimWhite}>
                  <boxGeometry args={[1.6, 0.02, 0.28]} />
                </mesh>
                <mesh position={[-0.795, 0, -0.14]} material={mats.trimWhite}>
                  <boxGeometry args={[0.02, 1.09, 0.28]} />
                </mesh>
                <mesh position={[0.795, 0, -0.14]} material={mats.trimWhite}>
                  <boxGeometry args={[0.02, 1.09, 0.28]} />
                </mesh>
              </group>
              {/* Complete West 1st-floor painted drywall flush INSIDE 48×48 battens (X = -4.484 — ZERO batten/wool bleed!) */}
              <mesh position={[-4.484, 1.27, 1.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.024, 2.5, 4.86]} />
              </mesh>
              {/* Complete Front 1st-floor painted drywall (single ExtrudeGeometry!), interior window/door casings, reveals & baseboards (100 % cutaway-clipped!) */}
              <mesh position={[0, 0, 3.572]} geometry={frontDrywallGeom} material={mats.drywall} receiveShadow />
              <mesh position={[-3.12, 0.055, 3.562]} material={mats.trimWhite}>
                <boxGeometry args={[2.76, 0.065, 0.016]} />
              </mesh>
              <mesh position={[1.92, 0.055, 3.562]} material={mats.trimWhite}>
                <boxGeometry args={[5.18, 0.065, 0.016]} />
              </mesh>
              {/* Interior White Casings (Gerikter) & Reveals (Utforinger) around Both Front Living Room Windows */}
              {[1.6, 3.4].map((wx, wi) => (
                <group key={`front-win-itrim-${wi}`} position={[wx, 1.475, 3.568]}>
                  <mesh position={[0, 0.655, 0]} material={mats.trimWhite}>
                    <boxGeometry args={[1.54, 0.075, 0.022]} />
                  </mesh>
                  <mesh position={[0, -0.655, 0]} material={mats.trimWhite}>
                    <boxGeometry args={[1.54, 0.075, 0.022]} />
                  </mesh>
                  <mesh position={[-0.735, 0, 0]} material={mats.trimWhite}>
                    <boxGeometry args={[0.075, 1.38, 0.022]} />
                  </mesh>
                  <mesh position={[0.735, 0, 0]} material={mats.trimWhite}>
                    <boxGeometry args={[0.075, 1.38, 0.022]} />
                  </mesh>
                  <mesh position={[0, 0.62, 0.13]} material={mats.trimWhite}>
                    <boxGeometry args={[1.4, 0.02, 0.24]} />
                  </mesh>
                  <mesh position={[0, -0.62, 0.13]} material={mats.trimWhite}>
                    <boxGeometry args={[1.4, 0.02, 0.24]} />
                  </mesh>
                  <mesh position={[-0.695, 0, 0.13]} material={mats.trimWhite}>
                    <boxGeometry args={[0.02, 1.24, 0.24]} />
                  </mesh>
                  <mesh position={[0.695, 0, 0.13]} material={mats.trimWhite}>
                    <boxGeometry args={[0.02, 1.24, 0.24]} />
                  </mesh>
                </group>
              ))}
              {/* Interior White Casing around Main Entrance Door */}
              <group position={[-1.2, 1.06, 3.568]}>
                <mesh position={[0, 1.07, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[1.14, 0.075, 0.022]} />
                </mesh>
                <mesh position={[-0.535, 0.02, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.075, 2.1, 0.022]} />
                </mesh>
                <mesh position={[0.535, 0.02, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.075, 2.1, 0.022]} />
                </mesh>
              </group>
              {/* Wall-Mounted Balanced-Ventilation Control Panel (Ventilasjonsstyring, TEK17 § 13-2) & Hydronic Room Thermostat outside Teknisk rom */}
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
            {/* 4 White ELKO wall socket & switch faceplates aligned flush on finished interior drywall — installed one-by-one! */}
            {[
              { x: 4.468, y: 0.25, z: 2.8 },
              { x: 4.468, y: 1.05, z: 1.5 },
              { x: -4.468, y: 0.25, z: 2.2 },
              { x: -4.468, y: 1.05, z: 0.4 },
            ].map((sw, si) => (
              <BuildPieceSequence key={`elko-plate-${si}`} start={0.11} end={0.16} index={si} total={4} active={anim15} dropY={0.03}>
                <mesh position={[sw.x, sw.y, sw.z]} material={mats.trimWhite}>
                  <boxGeometry args={[0.012, 0.084, 0.084]} />
                </mesh>
              </BuildPieceSequence>
            ))}
              {/* 2nd-Floor Complete Finished Interior — built step-by-step by Henrik (worker 2): Drywall & Partition (0.00..0.16) -> Parquet (0.16..0.28) -> Bedroom/Desk (0.28..0.72) -> Loftstue/Hatch (0.72..1.00)! */}
              <group name="second-floor-finished-interior">
                {/* 2nd-Floor Oak Parquet (7 sequential sections) trimmed cleanly ≥ 100 mm around Masonry Elementpipe (TEK17 § 11-8 / Byggforsk 552.135!) */}
                {[
                  { pos: [-0.135, 2.814, 0] as [number, number, number], size: [2.03, 0.018, 7.26] as [number, number, number] },
                  { pos: [3.095, 2.814, 0] as [number, number, number], size: [3.15, 0.018, 7.26] as [number, number, number] },
                  { pos: [1.2, 2.814, -2.275] as [number, number, number], size: [0.64, 0.018, 2.71] as [number, number, number] },
                  { pos: [1.2, 2.814, 1.675] as [number, number, number], size: [0.64, 0.018, 3.91] as [number, number, number] },
                  { pos: [-2.86, 2.814, -1.62] as [number, number, number], size: [3.38, 0.018, 4.02] as [number, number, number] },
                  { pos: [-2.86, 2.814, 3.04] as [number, number, number], size: [3.38, 0.018, 1.2] as [number, number, number] },
                  { pos: [-4.08, 2.814, 1.42] as [number, number, number], size: [0.92, 0.018, 2.02] as [number, number, number] },
                ].map((sec, si) => (
                  <BuildPieceSequence key={`p2-sec-${si}`} start={0.16} end={0.28} index={si} total={7} active={anim15} dropY={0.04}>
                    <mesh position={sec.pos} material={mats.parquet} receiveShadow>
                      <boxGeometry args={sec.size} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
                {/* 2nd-Floor Ceiling & Knee-Wall Drywall Sheets installed panel-by-panel (0.00..0.12) */}
                {[
                  { pos: [0, 3.5, -3.568] as [number, number, number], rot: [0, 0, 0] as [number, number, number], size: [9.2, 1.38, 0.024] as [number, number, number] },
                  { pos: [0, 3.5, 3.568] as [number, number, number], rot: [0, 0, 0] as [number, number, number], size: [9.2, 1.38, 0.024] as [number, number, number] },
                  { pos: [0, 4.72, -2.76] as [number, number, number], rot: [-0.593, 0, 0] as [number, number, number], size: [9.18, 0.024, 2.12] as [number, number, number] },
                  { pos: [0, 4.72, 2.76] as [number, number, number], rot: [0.593, 0, 0] as [number, number, number], size: [9.18, 0.024, 2.12] as [number, number, number] },
                  { pos: [0, 5.36, 0] as [number, number, number], rot: [0, 0, 0] as [number, number, number], size: [9.18, 0.025, 3.88] as [number, number, number] },
                ].map((sheet, si) => (
                  <BuildPieceSequence key={`c2-drywall-${si}`} start={0.0} end={0.12} index={si} total={5} active={anim15} dropY={0.04}>
                    <mesh position={sheet.pos} rotation={sheet.rot} material={mats.drywall} receiveShadow>
                      <boxGeometry args={sheet.size} />
                    </mesh>
                  </BuildPieceSequence>
                ))}
                <WorkerBuiltElement start={0.04} end={0.16} active={anim15} seatOffset={[0, 0.06, 0]}>
                <mesh position={[0, 2.852, -3.55]} material={mats.trimWhite}>
                  <boxGeometry args={[9.0, 0.062, 0.016]} />
                </mesh>
                <mesh position={[0, 2.852, 3.55]} material={mats.trimWhite}>
                  <boxGeometry args={[9.0, 0.062, 0.016]} />
                </mesh>
                {/* Exact 34° Sloped 2nd-Floor Interior Partition Wall separating Loftstue/Gallery (West) from Master Bedroom (East) + Doorway Trim */}
                <group name="second-floor-bedroom-partition">
                  <mesh
                    position={[0.5, 0, 0]}
                    rotation={[0, -Math.PI / 2, 0]}
                    geometry={partitionWall2Geom}
                    material={mats.drywall}
                    castShadow
                    receiveShadow
                  />
                  {/* White baseboards along both faces of partition wall */}
                  <mesh position={[0.398, 2.852, -1.64]} material={mats.trimWhite}>
                    <boxGeometry args={[0.014, 0.062, 3.96]} />
                  </mesh>
                  <mesh position={[0.508, 2.852, -1.64]} material={mats.trimWhite}>
                    <boxGeometry args={[0.014, 0.062, 3.96]} />
                  </mesh>
                  {/* Crisp white interior doorway casing jamb, oak threshold strip & half-open white bedroom door (8×21) */}
                  <mesh position={[0.452, 3.86, 0.365]} material={mats.trimWhite}>
                    <boxGeometry args={[0.125, 2.08, 0.045]} />
                  </mesh>
                  <mesh position={[0.452, 2.826, 0.82]} material={mats.oakStair}>
                    <boxGeometry args={[0.11, 0.014, 0.92]} />
                  </mesh>
                  {/* Inviting 70°-open white compact bedroom door swung neatly inward into Master Bedroom (clear of chimney, bed & desk!) */}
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
                  {/* White ELKO light switches (H = 1,00 m) flanking bedroom doorway + bedside outlets */}
                  {[
                    { x: 0.392, y: 3.82, z: 0.18 },
                    { x: 0.512, y: 3.82, z: 0.18 },
                  ].map((sw2, s2i) => (
                    <mesh key={`elko2-${s2i}`} position={[sw2.x, sw2.y, sw2.z]} material={mats.trimWhite}>
                      <boxGeometry args={[0.012, 0.084, 0.084]} />
                    </mesh>
                  ))}
                  {/* Sleek Low Oak Hallway Credenza & Potted Plant along West Face of Partition Wall (visible centerpiece of 2nd-floor loft!) */}
                  <group position={[0.2, 2.824, -1.65]}>
                    <mesh position={[0, 0.34, 0]} material={mats.oakStair} castShadow receiveShadow>
                      <boxGeometry args={[0.36, 0.64, 1.12]} />
                    </mesh>
                    <mesh position={[-0.184, 0.34, 0]} material={mats.windowFrame}>
                      <boxGeometry args={[0.008, 0.56, 0.01]} />
                    </mesh>
                    <mesh position={[0, 0.74, -0.32]} material={mats.trimWhite}>
                      <cylinderGeometry args={[0.075, 0.06, 0.16, 12]} />
                    </mesh>
                    <mesh position={[0, 0.88, -0.32]} material={mats.plantLeaf}>
                      <dodecahedronGeometry args={[0.11, 1]} />
                    </mesh>
                    <mesh position={[0.02, 0.76, 0.25]} material={mats.warmLed}>
                      <cylinderGeometry args={[0.065, 0.085, 0.16, 12]} />
                    </mesh>
                  </group>
                </group>
                {/* Insulated Attic Access Hatch (Loftsluke 60×120 cm) -> Henrik (0.72..1.00) */}
                </WorkerBuiltElement>
                <WorkerBuiltElement start={0.72} end={1.0} active={anim15} seatOffset={[0, 0.05, 0]}>
                <group name="attic-access-hatch" position={[-0.85, 5.343, -0.35]}>
                  <mesh material={mats.trimWhite}>
                    <boxGeometry args={[1.18, 0.016, 0.62]} />
                  </mesh>
                  {/* Continuous airtight black EPDM perimeter sealing gasket (Tetningslist i loftsluke — Byggforsk 525.101 / TEK17 § 14-3!) */}
                  <mesh position={[0, -0.002, 0]} material={mats.svillMembran}>
                    <boxGeometry args={[1.11, 0.016, 0.55]} />
                  </mesh>
                  <mesh position={[0, -0.005, 0]} material={mats.drywall}>
                    <boxGeometry args={[1.07, 0.014, 0.51]} />
                  </mesh>
                  <mesh position={[0.42, -0.014, 0]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.016, 0.016, 0.01, 10]} />
                  </mesh>
                  {/* 350 mm High Insulated Attic-Hatch Collar Frame Box & Folded Timber Loft Ladder (Loftslukekarm gjennom 350 mm isolasjon, Byggforsk 525.101!) */}
                  <mesh position={[0, 0.2, 0.29]} material={mats.spruceWood}>
                    <boxGeometry args={[1.16, 0.38, 0.028]} />
                  </mesh>
                  <mesh position={[0, 0.2, -0.29]} material={mats.spruceWood}>
                    <boxGeometry args={[1.16, 0.38, 0.028]} />
                  </mesh>
                  <mesh position={[-0.566, 0.2, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.028, 0.38, 0.56]} />
                  </mesh>
                  <mesh position={[0.566, 0.2, 0]} material={mats.spruceWood}>
                    <boxGeometry args={[0.028, 0.38, 0.56]} />
                  </mesh>
                  {/* Folded 3-section timber attic ladder resting neatly on top of insulated hatch lid */}
                  <mesh position={[0, 0.14, 0]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.92, 0.14, 0.38]} />
                  </mesh>
                </group>
                </WorkerBuiltElement>
                {/* 5 Recessed Warm LED Spots along 2nd-floor Loft Ceiling — installed one-by-one! */}
                {[
                  [-2.5, -0.6],
                  [-0.25, -0.6],
                  [1.6, 0.9],
                  [2.6, -0.6],
                  [2.6, 1.0],
                ].map(([lx, lz], li) => (
                  <BuildPieceSequence key={`l2spot-${li}`} start={0.1} end={0.16} index={li} total={5} active={anim15} dropY={0.04}>
                    <group position={[lx, 5.344, lz]}>
                      <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                      <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                    </group>
                  </BuildPieceSequence>
                ))}
                <WorkerBuiltElement start={0.0} end={0.16} active={anim15} seatOffset={[0, 0.06, 0]}>
                {/* Exact polygonal 2nd-floor West & East interior gable drywall (flush along 34° skråhimling & escape windows — zero gaps or roof poke-through!) */}
                <mesh
                  position={[4.525, 0, 0]}
                  rotation={[0, -Math.PI / 2, 0]}
                  geometry={gableDrywallGeom}
                  material={mats.drywall}
                  receiveShadow
                />
                <mesh
                  position={[-4.525, 0, 0]}
                  rotation={[0, Math.PI / 2, 0]}
                  geometry={gableDrywallGeom}
                  material={mats.drywall}
                  receiveShadow
                />
                {/* Crisp Interior White Window Casings (Gerikter) & Slim White Norwegian Panel Heaters (Panelovner 800W) under BOTH 2nd-Floor Escape Windows! */}
                {[-4.495, 4.495].map((gx, gi) => {
                  const inward = gi === 0 ? 1 : -1;
                  return (
                    <group key={`g2win-trim-${gi}`}>
                      {/* Top, bottom & side white interior window casing trims */}
                      <mesh position={[gx, 4.74, 0]} material={mats.trimWhite}>
                        <boxGeometry args={[0.022, 0.075, 1.28]} />
                      </mesh>
                      <mesh position={[gx, 3.44, 0]} material={mats.trimWhite}>
                        <boxGeometry args={[0.022, 0.075, 1.28]} />
                      </mesh>
                      <mesh position={[gx, 4.09, -0.6]} material={mats.trimWhite}>
                        <boxGeometry args={[0.022, 1.3, 0.075]} />
                      </mesh>
                      <mesh position={[gx, 4.09, 0.6]} material={mats.trimWhite}>
                        <boxGeometry args={[0.022, 1.3, 0.075]} />
                      </mesh>
                      {/* Slim wall-mounted white Norwegian electric panel heater (Panelovn) preventing cold downdraft below escape window */}
                      <group position={[gx + inward * 0.045, 3.12, 0]}>
                        <mesh material={mats.trimWhite} castShadow>
                          <boxGeometry args={[0.055, 0.34, 0.88]} />
                        </mesh>
                        <mesh position={[inward * 0.028, 0.12, 0.34]} material={mats.windowFrame}>
                          <boxGeometry args={[0.008, 0.04, 0.08]} />
                        </mesh>
                      </group>
                    </group>
                  );
                })}
                {/* Enclosed White Gypsum Technical Chase */}
                <mesh position={[-1.06, 3.55, -3.15]} material={mats.drywall} castShadow receiveShadow>
                  <boxGeometry args={[0.72, 1.48, 0.44]} />
                </mesh>
                </WorkerBuiltElement>
                {/* Built-in White Knee-Wall Storage Cupboards & Cozy Loftstue -> Henrik (0.72..1.00) */}
                <WorkerBuiltElement start={0.72} end={1.0} active={anim15} seatOffset={[0, 0.06, 0]}>
                <group name="knevegg-storage-cupboards" position={[-2.35, 2.82, -3.545]}>
                  {[-0.56, 0, 0.56].map((cx, ci) => (
                    <group key={`kott-${ci}`} position={[cx, 0.58, 0]}>
                      <mesh material={mats.trimWhite} receiveShadow>
                        <boxGeometry args={[0.52, 1.06, 0.032]} />
                      </mesh>
                      <mesh position={[0.19, 0.02, 0.024]} material={mats.boltSteel}>
                        <sphereGeometry args={[0.016, 8, 8]} />
                      </mesh>
                    </group>
                  ))}
                </group>
                {/* 2nd-Floor Cozy Norwegian Loftstue (Woven Rug, 2-Seater Lounge Sofa, Round Oak Table + Warm Lamp & Low Bookcase!) */}
                <group name="second-floor-loftstue" position={[-2.85, 2.82, -1.55]}>
                  {/* Soft wool area rug */}
                  <mesh position={[0, 0.005, 0]} material={mats.rugFabric} receiveShadow>
                    <boxGeometry args={[2.05, 0.012, 1.82]} />
                  </mesh>
                  {/* Compact Scandinavian 2-seater lounge sofa facing East (+X) */}
                  <group position={[-0.62, 0.02, -0.1]}>
                    <mesh position={[0, 0.22, 0]} material={mats.sofaFabric} castShadow receiveShadow>
                      <boxGeometry args={[0.72, 0.3, 1.36]} />
                    </mesh>
                    <mesh position={[-0.27, 0.52, 0]} material={mats.sofaFabric} castShadow>
                      <boxGeometry args={[0.18, 0.38, 1.36]} />
                    </mesh>
                    <mesh position={[0, 0.38, -0.62]} material={mats.sofaFabric} castShadow>
                      <boxGeometry args={[0.72, 0.28, 0.12]} />
                    </mesh>
                    <mesh position={[0, 0.38, 0.62]} material={mats.sofaFabric} castShadow>
                      <boxGeometry args={[0.72, 0.28, 0.12]} />
                    </mesh>
                  </group>
                  {/* Round Scandinavian oak lounge table + glowing warm ceramic lamp */}
                  <group position={[0.25, 0, -0.1]}>
                    <mesh position={[0, 0.44, 0]} material={mats.oakStair} castShadow receiveShadow>
                      <cylinderGeometry args={[0.35, 0.35, 0.034, 18]} />
                    </mesh>
                    <mesh position={[0, 0.22, 0]} material={mats.windowFrame}>
                      <cylinderGeometry args={[0.035, 0.045, 0.42, 10]} />
                    </mesh>
                    <mesh position={[0, 0.018, 0]} material={mats.windowFrame}>
                      <cylinderGeometry args={[0.18, 0.18, 0.022, 14]} />
                    </mesh>
                    <mesh position={[0.06, 0.55, -0.05]} material={mats.warmLed}>
                      <cylinderGeometry args={[0.07, 0.095, 0.17, 12]} />
                    </mesh>
                  </group>
                  {/* Low oak bookcase tucked cleanly under North-West knee wall with colorful books */}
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
                </group>
                </WorkerBuiltElement>
                {/* 2nd-Floor Master Bedroom, Wardrobe & Home-Office Desk -> Henrik (0.28..0.72) */}
                <WorkerBuiltElement start={0.28} end={0.72} active={anim15} seatOffset={[0, 0.07, 0]}>
                <group position={[2.58, 2.824, -1.62]}>
                  {/* Soft wool bedroom area rug under bed (left edge X=1.46 > chimney right face X=1.42!) */}
                  <mesh position={[0, 0.005, 0.12]} material={mats.rugFabric} receiveShadow>
                    <boxGeometry args={[2.22, 0.012, 2.28]} />
                  </mesh>
                  {/* Oak bed frame */}
                  <mesh position={[0, 0.16, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[1.68, 0.24, 2.06]} />
                  </mesh>
                  {/* Headboard */}
                  <mesh position={[0, 0.56, -0.98]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[1.72, 0.72, 0.08]} />
                  </mesh>
                  {/* White Nordic duvet, folded slate throw blanket (pledd) & slate pillows */}
                  <mesh position={[0, 0.34, 0.12]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[1.6, 0.18, 1.68]} />
                  </mesh>
                  <mesh position={[0, 0.355, 0.72]} material={mats.sofaFabric}>
                    <boxGeometry args={[1.64, 0.17, 0.44]} />
                  </mesh>
                  <mesh position={[-0.38, 0.42, -0.76]} material={mats.windowFrame}>
                    <boxGeometry args={[0.6, 0.14, 0.34]} />
                  </mesh>
                  <mesh position={[0.38, 0.42, -0.76]} material={mats.windowFrame}>
                    <boxGeometry args={[0.6, 0.14, 0.34]} />
                  </mesh>
                  {/* Twin matching oak nightstands & glowing warm bedside lamps cleanly flanking bed */}
                  {[-1.1, 1.1].map((nx, ni) => (
                    <group key={`ns-${ni}`} position={[nx, 0, -0.74]}>
                      <mesh position={[0, 0.26, 0]} material={mats.oakStair} castShadow>
                        <boxGeometry args={[0.4, 0.5, 0.38]} />
                      </mesh>
                      <mesh position={[0, 0.65, 0]} material={mats.warmLed}>
                        <cylinderGeometry args={[0.09, 0.12, 0.2, 12]} />
                      </mesh>
                    </group>
                  ))}
                  {/* 2-Door White Scandinavian Wardrobe (Garderobeskap) flush on East wall, 39 cm BELOW 34° sloped ceiling & 35 cm clear of East window! */}
                  <group position={[1.64, 0.92, 0.0]}>
                    <mesh material={mats.trimWhite} castShadow>
                      <boxGeometry args={[0.52, 1.84, 1.3]} />
                    </mesh>
                    {/* Recessed center door seam & twin brushed-steel vertical handles */}
                    <mesh position={[-0.263, 0, 0]} material={mats.windowFrame}>
                      <boxGeometry args={[0.008, 1.78, 0.012]} />
                    </mesh>
                    <mesh position={[-0.275, 0.04, -0.07]} material={mats.boltSteel}>
                      <boxGeometry args={[0.016, 0.26, 0.016]} />
                    </mesh>
                    <mesh position={[-0.275, 0.04, 0.07]} material={mats.boltSteel}>
                      <boxGeometry args={[0.016, 0.26, 0.016]} />
                    </mesh>
                  </group>
                  {/* Minimalist Framed Nordic Artwork centered above Oak Headboard on rear knee wall */}
                  <group position={[0, 1.08, -1.92]}>
                    <mesh material={mats.windowFrame}>
                      <boxGeometry args={[0.78, 0.52, 0.024]} />
                    </mesh>
                    <mesh position={[0, 0, 0.014]} material={mats.trimWhite}>
                      <boxGeometry args={[0.7, 0.44, 0.008]} />
                    </mesh>
                    <mesh position={[-0.1, -0.04, 0.02]} material={mats.plantLeaf}>
                      <boxGeometry args={[0.36, 0.22, 0.004]} />
                    </mesh>
                    <mesh position={[0.14, 0.06, 0.022]} material={mats.sofaFabric}>
                      <circleGeometry args={[0.09, 18]} />
                    </mesh>
                  </group>
                </group>
                {/* 2nd-Floor Compact Nordic Home-Office Desk & Chair by East Gable Window */}
                <group position={[3.85, 2.82, 0.95]}>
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
                  {/* Slim silver laptop, white ceramic mug & mini potted succulent on desk */}
                  <mesh position={[0.02, 0.75, 0]} material={mats.galvanizedSteel}>
                    <boxGeometry args={[0.24, 0.015, 0.34]} />
                  </mesh>
                  <mesh position={[0.13, 0.85, 0]} rotation={[0, 0, -0.18]} material={mats.windowFrame}>
                    <boxGeometry args={[0.012, 0.21, 0.34]} />
                  </mesh>
                  <mesh position={[-0.08, 0.78, 0.34]} material={mats.trimWhite}>
                    <cylinderGeometry args={[0.035, 0.032, 0.085, 10]} />
                  </mesh>
                  <group position={[0.12, 0.74, -0.4]}>
                    <mesh position={[0, 0.055, 0]} material={mats.trimWhite}>
                      <cylinderGeometry args={[0.055, 0.044, 0.11, 10]} />
                    </mesh>
                    <mesh position={[0, 0.145, 0]} material={mats.plantLeaf}>
                      <dodecahedronGeometry args={[0.075, 1]} />
                    </mesh>
                  </group>
                  {/* Oak office chair */}
                  <group position={[-0.45, 0, 0]}>
                    <mesh position={[0, 0.44, 0]} material={mats.sofaFabric} castShadow>
                      <boxGeometry args={[0.42, 0.05, 0.42]} />
                    </mesh>
                    <mesh position={[-0.19, 0.66, 0]} material={mats.sofaFabric} castShadow>
                      <boxGeometry args={[0.05, 0.4, 0.42]} />
                    </mesh>
                    <mesh position={[0, 0.22, 0]} material={mats.windowFrame}>
                      <cylinderGeometry args={[0.028, 0.028, 0.42, 10]} />
                    </mesh>
                    <mesh position={[0, 0.02, 0]} material={mats.windowFrame}>
                      <cylinderGeometry args={[0.2, 0.2, 0.025, 12]} />
                    </mesh>
                  </group>
                </group>
                </WorkerBuiltElement>
              </group>
              {/* 1st-Floor Hallway Bench, Dining & Living Room Vignettes -> Eirik (0.28..0.42) */}
              <WorkerBuiltElement start={0.28} end={0.42} active={anim15} seatOffset={[0, 0.06, 0]}>
              <group name="scandi-hallway-bench" position={[-4.24, 0.03, 2.85]}>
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
                {/* Oak wall coat rail + 4 matte-black pegs */}
                <mesh position={[-0.22, 1.58, 0]} material={mats.oakStair}>
                  <boxGeometry args={[0.024, 0.08, 0.92]} />
                </mesh>
                {[-0.32, -0.11, 0.11, 0.32].map((pz, pi) => (
                  <mesh key={`peg-${pi}`} position={[-0.18, 1.58, pz]} rotation={[0, 0, Math.PI / 2]} material={mats.windowFrame}>
                    <cylinderGeometry args={[0.012, 0.012, 0.055, 8]} />
                  </mesh>
                ))}
              </group>
              {/* Scandinavian Oak Dining Area (Spisebord m/4 stoler & pendellampe) cleanly situated between kitchen & living zone */}
              <group name="scandi-dining-vignette" position={[3.18, 0.03, -1.68]}>
                {/* Solid oak dining tabletop */}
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
                {/* 4 Scandinavian dining chairs tucked cleanly on North & South sides */}
                {[
                  { x: -0.32, z: -0.44, rotY: 0 },
                  { x: 0.32, z: -0.44, rotY: 0 },
                  { x: -0.32, z: 0.44, rotY: Math.PI },
                  { x: 0.32, z: 0.44, rotY: Math.PI },
                ].map((ch, ci) => (
                  <group key={`dch-${ci}`} position={[ch.x, 0, ch.z]} rotation={[0, ch.rotY, 0]}>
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
                ))}
                {/* Matte-black dining pendant lamp hanging from 1st-floor gypsum ceiling (cutaway-clipped!) */}
                <group position={[0, 2.02, 0]}>
                  <mesh position={[0, 0.24, 0]} material={mats.stoveIron}>
                    <cylinderGeometry args={[0.006, 0.006, 0.48, 6]} />
                  </mesh>
                  <mesh material={mats.stoveIron} castShadow>
                    <coneGeometry args={[0.2, 0.14, 16, 1, true]} />
                  </mesh>
                  <mesh position={[0, -0.035, 0]} material={mats.warmLed}>
                    <sphereGeometry args={[0.045, 10, 10]} />
                  </mesh>
                </group>
              </group>
              {/* Scandinavian Living Room Vignette: Woven Wool Rug, Nordic Sofa & Oak Coffee Table (uses shared clipped mats!) */}
              <group name="scandi-living-vignette" position={[2.45, 0.03, 1.25]}>
                {/* Soft light-grey wool rug */}
                <mesh position={[0, 0.005, 0]} material={mats.rugFabric} receiveShadow>
                  <boxGeometry args={[2.3, 0.012, 1.7]} />
                </mesh>
                {/* Oak Scandinavian coffee table with decorative book stack & ceramic candle */}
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
                {/* Modern 3-seater Nordic fabric sofa with soft accent cushions */}
                <group position={[0.45, 0.02, 0.32]} rotation={[0, -0.45, 0]}>
                  <mesh position={[0, 0.24, 0]} material={mats.sofaFabric} castShadow receiveShadow>
                    <boxGeometry args={[1.85, 0.34, 0.78]} />
                  </mesh>
                  <mesh position={[0, 0.56, 0.28]} material={mats.sofaFabric} castShadow>
                    <boxGeometry args={[1.85, 0.42, 0.2]} />
                  </mesh>
                  <mesh position={[-0.86, 0.42, 0]} material={mats.sofaFabric} castShadow>
                    <boxGeometry args={[0.14, 0.32, 0.78]} />
                  </mesh>
                  <mesh position={[0.86, 0.42, 0]} material={mats.sofaFabric} castShadow>
                    <boxGeometry args={[0.14, 0.32, 0.78]} />
                  </mesh>
                  {/* Soft Scandinavian accent throw pillows */}
                  <mesh position={[-0.58, 0.5, 0.1]} rotation={[-0.22, 0.15, 0.08]} material={mats.rugFabric} castShadow>
                    <boxGeometry args={[0.34, 0.28, 0.11]} />
                  </mesh>
                  <mesh position={[0.56, 0.5, 0.1]} rotation={[-0.22, -0.18, -0.08]} material={mats.plantLeaf} castShadow>
                    <boxGeometry args={[0.34, 0.28, 0.11]} />
                  </mesh>
                </group>
                {/* Nordic Matte-Black Dome Pendant Lamp hanging over Living Room Coffee Table */}
                <group position={[-0.3, 2.12, -0.25]}>
                  <mesh position={[0, 0.22, 0]} material={mats.stoveIron}>
                    <cylinderGeometry args={[0.006, 0.006, 0.46, 6]} />
                  </mesh>
                  <mesh material={mats.stoveIron} castShadow>
                    <coneGeometry args={[0.24, 0.16, 18, 1, true]} />
                  </mesh>
                  <mesh position={[0, -0.04, 0]} material={mats.warmLed}>
                    <sphereGeometry args={[0.055, 10, 10]} />
                  </mesh>
                </group>
                {/* Low Oak Media Console, 55" Wall-Mounted TV & Potted Nordic Plant clearly visible inside default 78% cutaway! */}
                <group position={[1.85, 0.0, 0.55]}>
                  <mesh position={[0, 0.22, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[0.38, 0.42, 1.32]} />
                  </mesh>
                  <mesh position={[0.154, 1.12, 0]} material={mats.stoveIron} castShadow>
                    <boxGeometry args={[0.032, 0.68, 1.2]} />
                  </mesh>
                  {/* Potted green Monstera/Ficus tucked on North side of console (world Z=0.82 -> always visible inside 78% Z-cutaway!) */}
                  <group position={[-0.08, 0.0, -0.98]}>
                    <mesh position={[0, 0.16, 0]} material={mats.trimWhite} castShadow>
                      <cylinderGeometry args={[0.14, 0.11, 0.32, 14]} />
                    </mesh>
                    <mesh position={[0, 0.48, 0]} material={mats.plantLeaf} castShadow>
                      <dodecahedronGeometry args={[0.24, 1]} />
                    </mesh>
                    <mesh position={[0.1, 0.64, -0.06]} material={mats.plantLeaf}>
                      <dodecahedronGeometry args={[0.16, 1]} />
                    </mesh>
                  </group>
                </group>
              </group>
            </WorkerBuiltElement>

            {/* 15.2A 100 mm Non-Combustible Fire Wall (Brannmur, mats.concrete) -> Ingrid (0.00..0.28) & 15.2B 10-Segment Elementpipe (BuildPieceSequence 0.28..0.48), Flashing, Wood Stove & Extended Hearth Plate -> Ingrid (0.44..0.55) */}
            <group position={[1.2, 0, -0.6]}>
              <WorkerBuiltElement start={0.0} end={0.28} active={anim15} seatOffset={[0, 0.08, 0]}>
                <mesh position={[-0.28, 1.25, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[0.1, 2.48, 1.28]} />
                </mesh>
              </WorkerBuiltElement>
              {/* Elementpipe stacked bottom-up in 10 modular Leca/Schiedel segments (0.28..0.48) */}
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
              <WorkerBuiltElement start={0.44} end={0.55} active={anim15} seatOffset={[0, 0.1, 0]}>
                {/* Non-Combustible A1 Rockwool Fire-Stop Collars + Brushed Steel Fire-Stop Trim Plates (Brannkrage 100 mm, TEK17 § 11-8 / Byggforsk 552.135) at 2nd-floor joist & loft ceiling pass-throughs! */}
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
                {/* Raised Chimney Rain Cap / Pipehatt on 4 Corner Standoffs (Byggforsk 552.135 — prevents rain & frost spalling inside flue!) */}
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
                {/* 1st-Floor & 2nd-Floor Chimney Sweep/Inspection Hatches (Feieluke / Sotluke, Byggforsk 552.135) + Non-Combustible 2nd-Floor Hearth Guard Plate! */}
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
                {[-0.08, 0, 0.08].map((lz, li) => (
                  <mesh key={`log-${li}`} position={[0.52, 0.14, lz]} rotation={[0, 0, Math.PI / 2]} material={mats.spruceWood}>
                    <cylinderGeometry args={[0.034, 0.036, 0.28, 8]} />
                  </mesh>
                ))}
                {/* Extended Non-Combustible Hearth Plate (Gnistplate) covering ≥ 300 mm in front of lower sweep hatch (z = +0.226 -> z_max = +0.60, 374 mm!) & wood stove door (TEK17 § 11-8) */}
                <mesh position={[0.45, 0.028, 0.08]} material={mats.roofMetal}>
                  <boxGeometry args={[1.22, 0.012, 1.04]} />
                </mesh>
              </WorkerBuiltElement>
            </group>

            {/* 15.3 Legal TEK17 § 12-14 Staircase: Stringers -> 15 Even Oak Treads (dy=186mm, dx=255mm) -> 34 Balusters (≤100mm) -> Handrails (Eirik 0.55..1.00) */}
            <group name="tek17-staircase">
              <WorkerBuiltElement start={0.55} end={0.63} active={anim15} seatOffset={[0, 0.09, 0]}>
                <mesh position={[-1.835, 1.44, 0.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.55, 0.22, 0.045]} />
                </mesh>
                <mesh position={[-1.835, 1.44, 1.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.55, 0.22, 0.045]} />
                </mesh>
              </WorkerBuiltElement>

              {stairSteps.map((s) => (
                <BuildPieceSequence
                  key={`st-${s.i}`}
                  start={0.62}
                  end={0.8}
                  index={s.i}
                  total={stairSteps.length}
                  active={anim15}
                  dropY={0.08}
                >
                  <mesh position={[s.x, s.y, 1.4]} geometry={SHARED_INTERIOR_GEOMS.stairTread} material={mats.oakStair} castShadow receiveShadow />
                  {/* TEK17 § 12-14 Contrast Anti-Slip Stair Nosing Strip on First & Top Treads (Kontrastmarkert sklisikker trappenese!) */}
                  {(s.i === 0 || s.i === stairSteps.length - 1) && (
                    <mesh position={[s.x + 0.108, s.y + 0.022, 1.4]} material={mats.stoveIron}>
                      <boxGeometry args={[0.036, 0.004, 0.94]} />
                    </mesh>
                  )}
                  {/* TEK17 § 12-14 (4) / Byggforsk 532.222 Child-Safety Riser Bar (Barnesikringslist) reducing clear riser gap from 148 mm to ≤ 90 mm! */}
                  <mesh position={[s.x - 0.105, s.y - 0.052, 1.4]} geometry={SHARED_INTERIOR_GEOMS.stairChildSafetyBar} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}

              {balusters.map((b) => (
                <BuildPieceSequence
                  key={`bal-${b.i}`}
                  start={0.8}
                  end={0.95}
                  index={b.i}
                  total={balusters.length}
                  active={anim15}
                  dropY={0.08}
                >
                  <mesh position={[b.x, b.yBase + 0.45, 0.9]} geometry={SHARED_INTERIOR_GEOMS.stairBaluster} material={mats.trimWhite} />
                  <mesh position={[b.x, b.yBase + 0.45, 1.9]} geometry={SHARED_INTERIOR_GEOMS.stairBaluster} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}
              <WorkerBuiltElement start={0.9} end={1.0} active={anim15} seatOffset={[0, 0.08, 0]}>
                <mesh position={[-1.835, 2.38, 0.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.52, 0.055, 0.06]} />
                </mesh>
                <mesh position={[-1.835, 2.38, 1.9]} rotation={[0, 0, -Math.atan2(0.186, 0.255)]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[4.52, 0.055, 0.06]} />
                </mesh>
                {/* Solid Oak Bottom Stair Newel Posts (Meglerstolper) anchoring handrails cleanly to 1st-floor parquet */}
                {[0.9, 1.9].map((nz, ni) => (
                  <mesh key={`bnewel-${ni}`} position={[0.06, 0.56, nz]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.082, 1.06, 0.082]} />
                  </mesh>
                ))}
                {/* 2nd-floor Gallery Guardrail (3-sided perimeter around stairwell: North Z=0.42, East X=-1.20 & South Z=2.40! TEK17 § 12-15 / Byggforsk 532.222) */}
                <mesh position={[-2.4, 3.78, 0.42]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[2.46, 0.055, 0.068]} />
                </mesh>
                <mesh position={[-2.4, 3.78, 2.4]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[2.46, 0.055, 0.068]} />
                </mesh>
                <mesh position={[-1.2, 3.78, 1.4]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[0.068, 0.055, 2.04]} />
                </mesh>
                <mesh position={[-2.4, 2.82, 0.42]} material={mats.oakStair}>
                  <boxGeometry args={[2.44, 0.04, 0.06]} />
                </mesh>
                <mesh position={[-2.4, 2.82, 2.4]} material={mats.oakStair}>
                  <boxGeometry args={[2.44, 0.04, 0.06]} />
                </mesh>
                <mesh position={[-1.2, 2.82, 1.4]} material={mats.oakStair}>
                  <boxGeometry args={[0.06, 0.04, 2.02]} />
                </mesh>
                {[
                  [-3.6, 0.42],
                  [-1.2, 0.42],
                  [-1.2, 2.4],
                  [-3.6, 2.4],
                ].map(([nx, nz], ni) => (
                  <mesh key={`newel-${ni}`} position={[nx, 3.31, nz]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.082, 1.02, 0.082]} />
                  </mesh>
                ))}
                {/* TEK17 § 12-15 / Byggforsk 532.222 Gallery Balusters: clear spacing 88 mm (North & South) & 83 mm (East) — strictly ≤ 100 mm! */}
                {GALLERY_X_BALUSTERS.map((i) => (
                  <React.Fragment key={`ubx-${i}`}>
                    <mesh position={[-3.52 + i * 0.108, 3.3, 0.42]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                    <mesh position={[-3.52 + i * 0.108, 3.3, 2.4]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                  </React.Fragment>
                ))}
                {GALLERY_Z_BALUSTERS.map((i) => (
                  <mesh key={`ubz-${i}`} position={[-1.2, 3.3, 0.49 + i * 0.103]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                ))}
              </WorkerBuiltElement>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 16: Rampe 1:15 & Terrasse -> Blower Door -> Ø 1500 snusirkler */}
      {/* ================================================================= */}
      {step >= 16 && layers.tek17Overlays && (
        <StepGroup stepId={16} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-16-tek17-overlays">
            {/* 16.1A Landscaped Backfill, 1:15 HC Ramp, Entrance Canopy, Stepping Stones & Utilities -> Kari (0.00..0.40) */}
            <WorkerBuiltElement start={0.0} end={0.4} active={anim16} seatOffset={[0, 0.08, 0]}>
              {/* Backfilled Perimeter Grading Sloped ≥ 1:30 AWAY from Foundation (TEK17 § 13-11 / Byggforsk 514.221!) + 450 mm Draining Gravel Splash Aprons along Grass Sides */}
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
                {/* 450 mm Draining Gravel Splash Aprons (Singelsone langs grunnmur, Byggforsk 514.221) keeping turf & soil splash clear of ringmur & cladding */}
                <mesh position={[0, -0.352, -4.16]} rotation={[-0.035, 0, 0]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[10.5, 0.032, 0.48]} />
                </mesh>
                <mesh position={[5.12, -0.352, 0]} rotation={[0, 0, -0.035]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[0.48, 0.032, 8.2]} />
                </mesh>
                <mesh position={[-5.12, -0.352, 0]} rotation={[0, 0, 0.035]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[0.48, 0.032, 8.2]} />
                </mesh>
              </group>
              <group position={[-1.2, 0, 4.75]}>
                {/* Solid grounded concrete entrance landing plinth reaching cleanly down into grade */}
                <mesh position={[0, -0.22, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.65, 0.44, 1.55]} />
                </mesh>
                {/* Flush Galvanized Linear Drain Grate (Avløpsrist foran trinnfri HC-terskel, TEK17 § 12-4!) */}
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
                {/* Legal 1:15 HC Concrete Ramp (rotation={[0.067, 0, 0]}, length 3.20 m) sloping smoothly from landing (-0.02) to lower approach (-0.234) — TEK17 § 12-16! */}
                <mesh position={[0, -0.207, 2.375]} rotation={[0.067, 0, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.38, 0.16, 3.2]} />
                </mesh>
                {/* Solid concrete ramp side foundation apron so ramp NEVER floats! */}
                <mesh position={[0, -0.39, 2.3]} material={mats.concrete} receiveShadow>
                  <boxGeometry args={[1.34, 0.32, 3.05]} />
                </mesh>
                {/* Dual-Side Two-Height Black Steel Safety Handrails (0,90 m + 0,70 m) with 0,30 m Horizontal Top & Bottom Extensions + 75 mm Wheel-Stop Curbs (Avviserkant) — TEK17 § 12-16 / Byggforsk 324.301! */}
                {[-0.66, 0.66].map((rx, sideIdx) => (
                  <group key={`ramp-rail-${sideIdx}`}>
                    {/* Upper sloped handrail (0,90 m) */}
                    <mesh position={[rx, 0.77, 2.375]} rotation={[0.067, 0, 0]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.04, 0.045, 3.2]} />
                    </mesh>
                    {/* Lower secondary sloped handrail (0,70 m for wheelchair & child accessibility) */}
                    <mesh position={[rx, 0.57, 2.375]} rotation={[0.067, 0, 0]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.032, 0.032, 3.2]} />
                    </mesh>
                    {/* Mandatory 0,30 m Horizontal Top Handrail Extensions (upper + lower, TEK17 § 12-16) */}
                    <mesh position={[rx, 0.877, 0.625]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.04, 0.045, 0.3]} />
                    </mesh>
                    <mesh position={[rx, 0.677, 0.625]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.032, 0.032, 0.3]} />
                    </mesh>
                    {/* Mandatory 0,30 m Horizontal Bottom Handrail Extensions (upper + lower, TEK17 § 12-16) */}
                    <mesh position={[rx, 0.663, 4.125]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.04, 0.045, 0.3]} />
                    </mesh>
                    <mesh position={[rx, 0.463, 4.125]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.032, 0.032, 0.3]} />
                    </mesh>
                    {/* Continuous 75 mm high wheel-stop curb (avviserkant) preventing wheelchair casters or cane slipping off ramp edge */}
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
                {/* Entrance Canopy Front Mini-Gutter & Side Spout (Forkantrenne på inngangsoverbygg, Byggforsk 544.106 — keeps rainwater & ice off HC ramp!) */}
                <mesh position={[0, 2.24, 0.52]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.038, 0.038, 1.9, 10, 1, false, 0, Math.PI]} />
                </mesh>
                <mesh position={[-0.96, 2.16, 0.52]} rotation={[0, 0, 0.32]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.024, 0.024, 0.18, 8]} />
                </mesh>
                {/* Aluminum Wall-to-Canopy Transition Flashing (Overgangsbeslag mot yttervegg, Byggforsk 544.106!) */}
                <mesh position={[0, 2.48, -0.77]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.88, 0.14, 0.025]} />
                </mesh>
                {/* Warm Recessed LED Downlight under Entrance Canopy (100% cutaway-clipped!) */}
                <mesh position={[0, 2.29, -0.1]} material={mats.warmLed}>
                  <cylinderGeometry args={[0.055, 0.055, 0.014, 14]} />
                </mesh>
                {/* Canopy support posts seated on galvanized steel post shoes (Søylesko, Byggforsk 521.411) & tucked flush under sloped canopy underside */}
                {[-0.82, 0.82].map((px, pi) => (
                  <group key={`cpost-${pi}`} position={[px, 0, 0.4]}>
                    <mesh position={[0, 1.13, 0]} material={mats.windowFrame} castShadow>
                      <boxGeometry args={[0.07, 2.2, 0.07]} />
                    </mesh>
                    <mesh position={[0, 0.008, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeBase} material={mats.galvanizedSteel} />
                    <mesh position={[-0.04, 0.055, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                    <mesh position={[0.04, 0.055, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                  </group>
                ))}
                {/* Crisp Brushed Anthracite House Number Plaque («17») beside entrance + Ground-Mounted Rubber Wind Doorstop (Byggforsk 523.721) */}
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
            </WorkerBuiltElement>
            {/* 16.1B Sunny East Timber Terrace (Sub-frame -> 20 Decking Boards -> Railing & Balusters -> Patio Set & Veranda Steps) -> Lars (0.00..0.22)! */}
            <group name="east-timber-terrace" position={[6.18, -0.08, 0.0]}>
              <WorkerBuiltElement start={0.0} end={0.05} active={anim16} seatOffset={[0, 0.06, 0]}>
                {/* Sub-joist framing beneath 28×120 terrace decking */}
                <mesh position={[0, -0.015, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                  <boxGeometry args={[2.46, 0.06, 5.16]} />
                </mesh>
                {/* Galvanized Steel Post Shoes (Søylesko, Byggforsk 521.411) & 48×148 Impregnated Carrier Beam lifting timber clear of concrete piers! */}
                {[-2.3, 0, 2.3].map((pz, i) => (
                  <group key={`tp-${i}`} position={[1.15, -0.22, pz]}>
                    <mesh material={mats.concrete}>
                      <cylinderGeometry args={[0.085, 0.1, 0.34, 10]} />
                    </mesh>
                    <mesh position={[0, 0.175, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeBase} material={mats.galvanizedSteel} />
                    <mesh position={[-0.042, 0.225, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                    <mesh position={[0.042, 0.225, 0]} geometry={SHARED_INTERIOR_GEOMS.columnShoeArm} material={mats.galvanizedSteel} />
                  </group>
                ))}
                <mesh position={[1.15, -0.1, 0]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[0.075, 0.13, 5.1]} />
                </mesh>
                {/* Aluminum Wall-Ledger Drip Flashing (Veggbeslag mellom terrasse og kledning, Byggforsk 536.112!) */}
                <mesh position={[-1.255, 0.058, 0]} rotation={[0, 0, -0.25]} material={mats.roofMetal}>
                  <boxGeometry args={[0.075, 0.014, 5.22]} />
                </mesh>
              </WorkerBuiltElement>
              {/* 20 Individual 28×120 Impregnated Terrace Decking Boards laid board-by-board! */}
              {TERRACE_DECK_BOARDS.map((bx, bi) => (
                <BuildPieceSequence
                  key={`tdb-${bi}`}
                  start={0.04}
                  end={0.12}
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
              {/* Terrace Perimeter Safety Railing — Non-Climbable Vertical 28×45 Balusters with ≤ 90 mm Clear Spacing (TEK17 § 12-15 / Byggforsk 536.112!) */}
              {/* East full-length perimeter railing (Z ∈ [-2.52 .. +2.52]) closing outer drop cleanly while leaving South veranda stair opening clear! */}
              <group position={[1.2, 0.46, 0]}>
                <WorkerBuiltElement start={0.11} end={0.14} active={anim16} seatOffset={[0, 0.05, 0]}>
                  <mesh position={[0, 0.44, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.09, 0.055, 5.12]} />
                  </mesh>
                  <mesh position={[0, -0.38, 0]} material={mats.impregnatedWood}>
                    <boxGeometry args={[0.05, 0.038, 5.04]} />
                  </mesh>
                  {[-0.84, 0.84, 2.52].map((pz, pi) => (
                    <mesh key={`tep-${pi}`} position={[0, 0.0, pz]} material={mats.impregnatedWood} castShadow>
                      <boxGeometry args={[0.08, 0.9, 0.08]} />
                    </mesh>
                  ))}
                </WorkerBuiltElement>
                {TERRACE_E_BALUSTERS.map((bi) => (
                  <BuildPieceSequence
                    key={`teb-${bi}`}
                    start={0.12}
                    end={0.18}
                    index={bi}
                    total={TERRACE_E_BALUSTERS.length}
                    active={anim16}
                    dropY={0.04}
                  >
                    <mesh
                      position={[0, 0.03, -2.41 + bi * 0.117]}
                      rotation={[0, Math.PI / 2, 0]}
                      geometry={SHARED_INTERIOR_GEOMS.terraceBaluster}
                      material={mats.impregnatedWood}
                      castShadow
                    />
                  </BuildPieceSequence>
                ))}
              </group>
              <group position={[0, 0.46, -2.52]}>
                <WorkerBuiltElement start={0.12} end={0.15} active={anim16} seatOffset={[0, 0.05, 0]}>
                  <mesh position={[0.05, 0.44, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[2.42, 0.055, 0.09]} />
                  </mesh>
                  <mesh position={[0.05, -0.38, 0]} material={mats.impregnatedWood}>
                    <boxGeometry args={[2.4, 0.038, 0.05]} />
                  </mesh>
                  <mesh position={[1.2, 0.0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                  <mesh position={[-0.05, 0.0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                </WorkerBuiltElement>
                {TERRACE_N_BALUSTERS.map((bi) => (
                  <BuildPieceSequence
                    key={`tnb-${bi}`}
                    start={0.14}
                    end={0.19}
                    index={bi}
                    total={TERRACE_N_BALUSTERS.length}
                    active={anim16}
                    dropY={0.04}
                  >
                    <mesh
                      position={[-1.08 + bi * 0.115, 0.03, 0]}
                      geometry={SHARED_INTERIOR_GEOMS.terraceBaluster}
                      material={mats.impregnatedWood}
                      castShadow
                    />
                  </BuildPieceSequence>
                ))}
              </group>
              <group position={[0, 0.46, 2.52]}>
                <WorkerBuiltElement start={0.14} end={0.17} active={anim16} seatOffset={[0, 0.05, 0]}>
                  <mesh position={[-0.72, 0.44, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[1.05, 0.055, 0.09]} />
                  </mesh>
                  <mesh position={[-0.72, -0.38, 0]} material={mats.impregnatedWood}>
                    <boxGeometry args={[1.02, 0.038, 0.05]} />
                  </mesh>
                  <mesh position={[-0.22, 0.0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                </WorkerBuiltElement>
                {TERRACE_S_BALUSTERS.map((bi) => (
                  <BuildPieceSequence
                    key={`tsb-${bi}`}
                    start={0.16}
                    end={0.2}
                    index={bi}
                    total={TERRACE_S_BALUSTERS.length}
                    active={anim16}
                    dropY={0.04}
                  >
                    <mesh
                      position={[-1.18 + bi * 0.112, 0.03, 0]}
                      geometry={SHARED_INTERIOR_GEOMS.terraceBaluster}
                      material={mats.impregnatedWood}
                      castShadow
                    />
                  </BuildPieceSequence>
                ))}
              </group>
              <WorkerBuiltElement start={0.16} end={0.22} active={anim16} seatOffset={[0, 0.06, 0]}>
                {/* Patio bistro table & 2 wooden chairs */}
                <group position={[0.1, 0.05, -0.35]}>
                  <mesh position={[0, 0.72, 0]} material={mats.oakStair} castShadow>
                    <cylinderGeometry args={[0.42, 0.42, 0.04, 16]} />
                  </mesh>
                  <mesh position={[0, 0.36, 0]} material={mats.windowFrame}>
                    <cylinderGeometry args={[0.04, 0.05, 0.72, 10]} />
                  </mesh>
                  {[-0.65, 0.65].map((cz, ci) => (
                    <group key={`pch-${ci}`} position={[0, 0, cz]}>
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
                  ))}
                </group>
                {/* 2-Step Impregnated Timber Veranda Stair (Terrassetrapp) aligned with clear South railing opening (-0.15..+1.20)! */}
                <group name="terrace-garden-steps" position={[0.52, -0.14, 2.78]}>
                  <mesh position={[0, 0.0, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[1.35, 0.06, 0.32]} />
                  </mesh>
                  <mesh position={[0, -0.13, 0.3]} material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[1.35, 0.06, 0.32]} />
                  </mesh>
                  {/* Side timber stringers reaching cleanly to grade + Right-side Safety Handrail (Byggforsk 536.112) */}
                  {[-0.62, 0.62].map((sx, si) => (
                    <mesh key={`ts-${si}`} position={[sx, -0.11, 0.12]} material={mats.impregnatedWood}>
                      <boxGeometry args={[0.06, 0.26, 0.56]} />
                    </mesh>
                  ))}
                  <mesh position={[0.64, 0.34, 0.38]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.07, 0.94, 0.07]} />
                  </mesh>
                  <mesh position={[0.64, 0.88, 0.06]} rotation={[0.42, 0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.055, 0.74]} />
                  </mesh>
                </group>
                {/* Modern Nordic Terrace Wall Sconce Lamp & IP44 Outdoor Power Outlet (Utestikk) on East Wall */}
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
                {/* Wall-Mounted Fold-Out Aluminum Fire Escape Ladder (Utfellbar brannstige, TEK17 § 11-13 / Byggforsk 520.388!) beside 2nd-floor East Master Bedroom escape window */}
                <group name="east-fire-escape-ladder" position={[-1.265, 2.32, -0.96]}>
                  {/* Slim folded anodized-aluminum ladder spine running from terrace deck to 2nd-floor escape window */}
                  <mesh material={mats.galvanizedSteel} castShadow>
                    <boxGeometry args={[0.052, 3.62, 0.058]} />
                  </mesh>
                  {/* 4 galvanized wall-anchoring standoff brackets */}
                  {[-1.55, -0.52, 0.52, 1.55].map((by, bi) => (
                    <mesh key={`felb-${bi}`} position={[-0.032, by, 0]} material={mats.boltSteel}>
                      <boxGeometry args={[0.032, 0.048, 0.088]} />
                    </mesh>
                  ))}
                  {/* High-visibility red quick-release pull pin (utløsersplint) at arm's reach beside 2nd-floor escape window */}
                  <mesh position={[0.032, 1.52, 0.04]} material={mats.blowerDoorRed} castShadow>
                    <boxGeometry args={[0.028, 0.085, 0.045]} />
                  </mesh>
                </group>
                {/* Matching Fold-Out Aluminum Fire Escape Ladder on WEST Gable (TEK17 § 11-13 / Byggforsk 520.388) beside 2nd-floor West Loftstue escape window (clear of heat pump & firewood rack!) */}
                <group name="west-fire-escape-ladder" position={[-11.095, 2.24, -0.96]}>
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
                {/* Impregnated Timber Terrace Planter Box (Blomsterkasse) with Lush Nordic Shrubs tucked cleanly at North-East terrace corner */}
                <group position={[0.45, 0.24, -2.05]}>
                  <mesh material={mats.impregnatedWood} castShadow receiveShadow>
                    <boxGeometry args={[0.92, 0.38, 0.38]} />
                  </mesh>
                  <mesh position={[0, 0.16, 0]} material={mats.soil}>
                    <boxGeometry args={[0.84, 0.08, 0.3]} />
                  </mesh>
                  {[-0.26, 0.0, 0.26].map((px, pi) => (
                    <mesh key={`tpb-${pi}`} position={[px, 0.34 + (pi % 2) * 0.04, 0]} material={mats.plantLeaf} castShadow>
                      <dodecahedronGeometry args={[0.16, 1]} />
                    </mesh>
                  ))}
                </group>
              </WorkerBuiltElement>
            </group>
            {/* 16.1C Stepping Stone Path, Bollards, Splash Blocks, Mailbox, Waste-Bin Shelter & Firewood Rack -> Lars (0.20..0.40) */}
            <WorkerBuiltElement start={0.2} end={0.4} active={anim16} seatOffset={[0, 0.08, 0]}>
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
              {/* Norwegian Anthracite Mailbox (Postkasse) & Covered Timber Waste-Bin Shelter (Søppelskur) by Driveway */}
              <group position={[-2.95, -0.86, 8.1]}>
                <mesh position={[0, 0.62, 0]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[0.09, 1.24, 0.09]} />
                </mesh>
                <mesh position={[0, 1.28, 0.06]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.36, 0.2]} />
                </mesh>
              </group>
              <group name="waste-bin-shelter" position={[-4.95, -0.86, 7.6]} rotation={[0, 0.12, 0]}>
                {/* Impregnated slatted side walls, back & sloped metal roof */}
                {[-0.78, 0.78].map((wx, wi) => (
                  <mesh key={`wsw-${wi}`} position={[wx, 0.62, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.06, 1.24, 0.88]} />
                  </mesh>
                ))}
                <mesh position={[0, 0.62, -0.42]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[1.6, 1.24, 0.06]} />
                </mesh>
                <mesh position={[0, 1.28, 0.04]} rotation={[0.14, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.76, 0.05, 1.06]} />
                </mesh>
                {/* 2 Norwegian Recycling Bins (Anthracite Restavfall + Blue Papir) */}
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
              </group>
            </WorkerBuiltElement>
            {/* Covered Norwegian Birch Firewood Rack (Vedstabel m/tak) neatly stacked along sheltered West wall — logs stack progressively! */}
            <group name="birch-firewood-rack" position={[-5.35, -0.38, 0.55]}>
              <WorkerBuiltElement start={0.22} end={0.29} active={anim16} seatOffset={[0, 0.06, 0]}>
                {/* Impregnated timber rack frame & sloped roof overhang */}
                <mesh position={[0, 0.05, 0]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[0.54, 0.06, 1.65]} />
                </mesh>
                {[-0.78, 0.78].map((rz, ri) => (
                  <mesh key={`fwp-${ri}`} position={[0, 0.68, rz]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.5, 1.28, 0.06]} />
                  </mesh>
                ))}
                <mesh position={[0, 1.35, 0]} rotation={[0, 0, 0.18]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.68, 0.04, 1.8]} />
                </mesh>
              </WorkerBuiltElement>
              {/* Individual Cylindrical Stacked Split Birch Logs stacked progressively via BuildPieceSequence! */}
              {BIRCH_LOGS.map((log, li) => (
                <BuildPieceSequence
                  key={`blog-${log.row}-${log.col}`}
                  start={0.28}
                  end={0.4}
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

            {/* 16.2 Blower Door Pressure Test Unit (50 Pa) + Manometer Tripod Stand & Pressure Hose (auto-hides when stepProgress > 0.72) -> Kari (0.40..0.72) */}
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
