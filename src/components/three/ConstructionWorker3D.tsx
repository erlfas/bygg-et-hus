import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import {
  TRADE_STYLES,
  WorkerAction,
  WorkerAssignment,
} from '../../data/workerAssignments';
import {
  CustomWorkerManifest,
  GlbWorkerModel,
  loadCustomWorkerManifest,
  resolveCustomModelUrl,
} from './GlbWorkerModel';
import { liveBuildSync } from './constructionSync';
import { HOUSE_STEP_MICRO_PHASES } from '../../data/stepMicroPhases';
import {
  CarriedMaterialType,
  DynamicWorkerPose,
  getHouseWorkerBuildTrack,
} from '../../data/workerBuildTracks';
import {
  clampOutOfWalls,
  computeWallSafePath,
  getActiveObstacles2D,
  samplePolyline3D,
  segmentIntersectsBox,
} from './workerNavigation';

// Shared module-level materials for carried 3D props & tools (zero material recompiles on tool/carry switch!)
const CARRY_MATS = {
  timber: new THREE.MeshStandardMaterial({ color: '#d8a665', roughness: 0.78 }),
  beam: new THREE.MeshStandardMaterial({ color: '#c99552', roughness: 0.76 }),
  batten: new THREE.MeshStandardMaterial({ color: '#dfb072', roughness: 0.76 }),
  metal: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 }),
  bolt: new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.94, roughness: 0.18 }),
  pipe: new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
  rebar: new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.32 }),
  insulation: new THREE.MeshStandardMaterial({ color: '#e5be43', roughness: 0.95 }),
  board: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78 }),
  oak: new THREE.MeshStandardMaterial({ color: '#c29156', roughness: 0.5 }),
  frame: new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.35, metalness: 0.4 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#bae6fd', transparent: true, opacity: 0.45, roughness: 0.08 }),
  tile: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.32 }),
  concreteBlock: new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.88 }),
  eps: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.92 }),
  roofTile: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 }),
  cladding: new THREE.MeshStandardMaterial({ color: '#c88e52', roughness: 0.78 }),
  gypsum: new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.88 }),
  membrane: new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.42 }),
  parquet: new THREE.MeshStandardMaterial({ color: '#c89658', roughness: 0.45 }),
  screwBox: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65 }),
};

// Pooled materials for HandheldTool, WorkTrestle & Active Joint Contact Pulse Ring (zero shader churn!)
const TOOL_MATS = {
  drillYellow: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.32, metalness: 0.12 }),
  darkBody: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55 }),
  gripSlate: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 }),
  chrome: new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.18 }),
  hammerWood: new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 }),
  steelHead: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }),
  pipeRed: new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.45, roughness: 0.35 }),
  wrenchSteel: new THREE.MeshStandardMaterial({ color: '#d1d5db', metalness: 0.9, roughness: 0.22 }),
  rollerBlue: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.45 }),
  measureYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.38 }),
  screenCyan: new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#0ea5e9', emissiveIntensity: 0.85 }),
  tabletGlow: new THREE.MeshStandardMaterial({ color: '#bae6fd', emissive: '#38bdf8', emissiveIntensity: 0.65 }),
  liquid: new THREE.MeshPhysicalMaterial({ color: '#38bdf8', transparent: true, opacity: 0.78, roughness: 0.08 }),
  trestleDeck: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.35 }),
  trestleStripe: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 }),
  trestleLeg: new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.82, roughness: 0.28 }),
  contactRing: new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
  plumbob: new THREE.MeshPhysicalMaterial({
    color: '#22c55e',
    emissive: '#16a34a',
    emissiveIntensity: 0.9,
    roughness: 0.1,
    metalness: 0.12,
    transparent: true,
    opacity: 0.9,
  }),
};
const SHARED_CONTACT_RING_GEOM = new THREE.RingGeometry(0.065, 0.115, 24);
const SHARED_PLUMBOB_GEOM = new THREE.OctahedronGeometry(1, 0);

/**
 * Real 3D construction material visibly carried in BOTH hands while the worker walks to the next piece!
 */
const CarriedMaterialProp: React.FC<{ type: CarriedMaterialType }> = ({ type }) => {
  switch (type) {
    case 'timber':
      return (
        <group position={[0, 0.14, 0.28]} rotation={[0.18, 0, 0.25]}>
          <mesh material={CARRY_MATS.timber} castShadow>
            <boxGeometry args={[0.055, 1.35, 0.14]} />
          </mesh>
        </group>
      );
    case 'beam':
      return (
        <group position={[0, 0.16, 0.26]} rotation={[0.08, 0.12, Math.PI / 2 - 0.18]}>
          <mesh material={CARRY_MATS.beam} castShadow>
            <boxGeometry args={[0.07, 1.65, 0.16]} />
          </mesh>
        </group>
      );
    case 'batten':
      return (
        <group position={[0, 0.14, 0.26]} rotation={[0.12, 0.1, Math.PI / 2 - 0.14]}>
          <mesh material={CARRY_MATS.batten} castShadow>
            <boxGeometry args={[0.036, 1.35, 0.048]} />
          </mesh>
        </group>
      );
    case 'bolt':
      return (
        <group position={[0.12, 0.12, 0.26]}>
          <mesh material={CARRY_MATS.metal} castShadow>
            <boxGeometry args={[0.14, 0.08, 0.12]} />
          </mesh>
          <mesh position={[0, 0.06, 0]} material={CARRY_MATS.bolt}>
            <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
          </mesh>
        </group>
      );
    case 'pipe':
      return (
        <group position={[0, 0.16, 0.26]} rotation={[0, 0, Math.PI / 2 - 0.12]}>
          <mesh material={CARRY_MATS.pipe} castShadow>
            <cylinderGeometry args={[0.028, 0.028, 1.35, 10]} />
          </mesh>
        </group>
      );
    case 'rebar':
      return (
        <group position={[0, 0.16, 0.26]} rotation={[0, 0, Math.PI / 2 - 0.1]}>
          <mesh material={CARRY_MATS.rebar} castShadow>
            <cylinderGeometry args={[0.014, 0.014, 1.5, 8]} />
          </mesh>
        </group>
      );
    case 'insulation':
      return (
        <group position={[0, 0.18, 0.3]}>
          <mesh material={CARRY_MATS.insulation} castShadow>
            <boxGeometry args={[0.56, 0.42, 0.18]} />
          </mesh>
        </group>
      );
    case 'board':
      return (
        <group position={[0, 0.18, 0.3]}>
          <mesh material={CARRY_MATS.board} castShadow>
            <boxGeometry args={[0.64, 0.46, 0.03]} />
          </mesh>
        </group>
      );
    case 'tread':
      return (
        <group position={[0, 0.14, 0.28]}>
          <mesh material={CARRY_MATS.oak} castShadow>
            <boxGeometry args={[0.68, 0.042, 0.24]} />
          </mesh>
        </group>
      );
    case 'window':
      return (
        <group position={[0, 0.24, 0.32]}>
          <mesh material={CARRY_MATS.frame} castShadow>
            <boxGeometry args={[0.62, 0.56, 0.07]} />
          </mesh>
          <mesh material={CARRY_MATS.glass}>
            <boxGeometry args={[0.52, 0.46, 0.076]} />
          </mesh>
        </group>
      );
    case 'tile':
      return (
        <group position={[0, 0.14, 0.28]}>
          <mesh material={CARRY_MATS.tile} castShadow>
            <boxGeometry args={[0.4, 0.025, 0.4]} />
          </mesh>
        </group>
      );
    case 'block':
      return (
        <group position={[0, 0.18, 0.32]}>
          <mesh position={[0, 0, 0.03]} material={CARRY_MATS.concreteBlock} castShadow>
            <boxGeometry args={[0.52, 0.32, 0.1]} />
          </mesh>
          <mesh position={[0, 0, -0.05]} material={CARRY_MATS.eps} castShadow>
            <boxGeometry args={[0.52, 0.32, 0.06]} />
          </mesh>
        </group>
      );
    case 'roofTile':
      return (
        <group position={[0, 0.14, 0.28]}>
          <mesh material={CARRY_MATS.roofTile} castShadow>
            <boxGeometry args={[0.36, 0.04, 0.42]} />
          </mesh>
        </group>
      );
    case 'cladding':
      return (
        <group position={[0, 0.14, 0.28]} rotation={[0.14, 0, 0.18]}>
          <mesh material={CARRY_MATS.cladding} castShadow>
            <boxGeometry args={[0.14, 1.35, 0.024]} />
          </mesh>
        </group>
      );
    case 'gypsum':
      return (
        <group position={[0, 0.18, 0.3]}>
          <mesh material={CARRY_MATS.gypsum} castShadow>
            <boxGeometry args={[0.68, 0.52, 0.018]} />
          </mesh>
        </group>
      );
    case 'membrane':
      return (
        <group position={[0, 0.16, 0.28]} rotation={[0, 0, Math.PI / 2 - 0.12]}>
          <mesh material={CARRY_MATS.membrane} castShadow>
            <cylinderGeometry args={[0.08, 0.08, 0.85, 14]} />
          </mesh>
        </group>
      );
    case 'parquet':
      return (
        <group position={[0, 0.14, 0.28]} rotation={[0.1, 0.2, 0]}>
          <mesh material={CARRY_MATS.parquet} castShadow>
            <boxGeometry args={[0.18, 0.022, 1.15]} />
          </mesh>
        </group>
      );
    case 'screw':
      return (
        <group position={[0.12, 0.12, 0.26]}>
          <mesh material={CARRY_MATS.screwBox} castShadow>
            <boxGeometry args={[0.12, 0.07, 0.1]} />
          </mesh>
          <mesh position={[0, 0.065, 0]} material={CARRY_MATS.bolt}>
            <cylinderGeometry args={[0.008, 0.006, 0.11, 8]} />
          </mesh>
          <mesh position={[0, 0.122, 0]} material={CARRY_MATS.bolt}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 8]} />
          </mesh>
        </group>
      );
    default:
      return null;
  }
};

/**
 * Returns a realistic material staging/stack/pallet pickup position on the same floor/elevation as `standPos`.
 */
function getMaterialPickupPos(
  step: number,
  _carry: CarriedMaterialType,
  standPos: [number, number, number]
): [number, number, number] {
  const [sx, sy, sz] = standPos;
  if (sy > 3.6) {
    // Roof / scaffolding: local staging bundle on the same deck/elevation
    return [THREE.MathUtils.clamp(sx - 1.2, -4.6, 4.6), sy, sz];
  }
  if (sy > 2.2) {
    // 2nd floor: central material stack
    return [THREE.MathUtils.clamp(-0.4, -3.6, 3.6), sy, THREE.MathUtils.clamp(1.2, -2.4, 2.4)];
  }
  // Ground / 1st floor (sy <= 2.2)
  if (step >= 12) {
    // Indoor finishing: indoor staging stack so workers don't walk through closed exterior walls
    return [0.6, sy, 2.2];
  }
  if (sx < 0) {
    return [-5.6, Math.max(-0.45, sy), 4.7];
  }
  return [5.4, Math.max(-0.45, sy), 4.7];
}

/**
 * High-detail handheld 3D tool attached to the worker's right wrist (with spinning drill chuck!)
 */
const HandheldTool: React.FC<{ action: WorkerAction; activeSpin?: boolean }> = ({
  action,
  activeSpin = false,
}) => {
  const bitRef = useRef<THREE.Mesh | null>(null);
  useFrame((_, dt) => {
    if (bitRef.current && activeSpin) {
      bitRef.current.rotation.y += Math.min(dt, 0.05) * 32;
    }
  });

  switch (action) {
    case 'drill':
      return (
        <group position={[0, -0.02, 0.09]} rotation={[0.15, 0, 0]}>
          <mesh position={[0, 0.04, 0.03]} material={TOOL_MATS.drillYellow} castShadow>
            <boxGeometry args={[0.055, 0.068, 0.16]} />
          </mesh>
          <mesh position={[0, 0.04, -0.04]} material={TOOL_MATS.darkBody}>
            <boxGeometry args={[0.058, 0.072, 0.03]} />
          </mesh>
          <mesh position={[0, -0.04, 0]} material={TOOL_MATS.gripSlate}>
            <boxGeometry args={[0.04, 0.11, 0.044]} />
          </mesh>
          <mesh position={[0, -0.1, 0.015]} material={TOOL_MATS.darkBody}>
            <boxGeometry args={[0.068, 0.044, 0.098]} />
          </mesh>
          <mesh ref={bitRef} position={[0, 0.04, 0.15]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.chrome}>
            <cylinderGeometry args={[0.011, 0.014, 0.11, 6]} />
          </mesh>
        </group>
      );
    case 'hammer':
      return (
        <group position={[0, 0.02, 0.11]} rotation={[0.28, 0, 0]}>
          <mesh position={[0, 0.1, 0]} material={TOOL_MATS.hammerWood}>
            <cylinderGeometry args={[0.014, 0.016, 0.34, 8]} />
          </mesh>
          <mesh position={[0, -0.02, 0]} material={TOOL_MATS.gripSlate}>
            <cylinderGeometry args={[0.018, 0.018, 0.13, 8]} />
          </mesh>
          <mesh position={[0, 0.26, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.steelHead}>
            <cylinderGeometry args={[0.022, 0.022, 0.14, 10]} />
          </mesh>
        </group>
      );
    case 'pipe':
      return (
        <group position={[0, 0, 0.11]} rotation={[0.28, 0, 0]}>
          <mesh position={[0, 0.04, 0.08]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.pipeRed}>
            <boxGeometry args={[0.028, 0.34, 0.04]} />
          </mesh>
          <mesh position={[0, 0.05, 0.25]} material={TOOL_MATS.wrenchSteel}>
            <boxGeometry args={[0.038, 0.095, 0.062]} />
          </mesh>
        </group>
      );
    case 'trowel':
      return (
        <group position={[0, -0.02, 0.13]}>
          <mesh position={[0, 0.03, 0]} material={TOOL_MATS.gripSlate}>
            <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
          </mesh>
          <mesh position={[0, -0.01, 0.1]} material={TOOL_MATS.chrome}>
            <boxGeometry args={[0.135, 0.008, 0.24]} />
          </mesh>
        </group>
      );
    case 'roller':
      return (
        <group position={[0, -0.02, 0.1]} rotation={[0.18, 0, 0]}>
          {/* Compact handheld paint/membrane roller grip & short wire shank (never a 65 cm broom!) */}
          <mesh position={[0, 0, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.gripSlate}>
            <cylinderGeometry args={[0.015, 0.015, 0.11, 8]} />
          </mesh>
          <mesh position={[0, 0, 0.14]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.steelHead}>
            <cylinderGeometry args={[0.008, 0.008, 0.16, 8]} />
          </mesh>
          <mesh position={[0, 0, 0.23]} rotation={[0, 0, Math.PI / 2]} material={TOOL_MATS.rollerBlue}>
            <cylinderGeometry args={[0.032, 0.032, 0.18, 14]} />
          </mesh>
        </group>
      );
    case 'measure':
      return (
        <group position={[0, 0, 0.11]} rotation={[-0.35, 0, 0]}>
          <mesh material={TOOL_MATS.measureYellow}>
            <boxGeometry args={[0.092, 0.155, 0.036]} />
          </mesh>
          <mesh position={[0, 0.03, 0.02]} material={TOOL_MATS.screenCyan}>
            <boxGeometry args={[0.07, 0.054, 0.006]} />
          </mesh>
        </group>
      );
    case 'pour':
      return (
        // Cumulative forearm pitch is ~-1.28 rad; +3.28 rad tips bucket mouth cleanly to +115° (forward & downward!)
        <group position={[0, -0.1, 0.14]} rotation={[3.28, 0, 0]}>
          <mesh material={TOOL_MATS.rollerBlue} castShadow>
            <cylinderGeometry args={[0.105, 0.082, 0.21, 16]} />
          </mesh>
          {/* White rim & curved steel wire handle */}
          <mesh position={[0, 0.102, 0]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.chrome}>
            <torusGeometry args={[0.106, 0.008, 8, 18]} />
          </mesh>
          {/* Shimmering water meniscus inside bucket mouth */}
          <mesh position={[0, 0.075, 0.015]} material={TOOL_MATS.liquid}>
            <cylinderGeometry args={[0.095, 0.09, 0.02, 14]} />
          </mesh>
          {/* Pouring water stream flowing cleanly DOWNWARD onto the floor tiles (world angle ~167°) */}
          <mesh position={[0, 0.24, 0.16]} rotation={[0.92, 0, 0]} material={TOOL_MATS.liquid}>
            <cylinderGeometry args={[0.028, 0.014, 0.34, 10]} />
          </mesh>
        </group>
      );
    default:
      return (
        <group position={[0, 0.02, 0.13]} rotation={[-0.5, 0, 0]}>
          <mesh material={TOOL_MATS.gripSlate}>
            <boxGeometry args={[0.18, 0.24, 0.018]} />
          </mesh>
          <mesh position={[0, 0, 0.012]} material={TOOL_MATS.tabletGlow}>
            <boxGeometry args={[0.15, 0.2, 0.005]} />
          </mesh>
        </group>
      );
  }
};

/**
 * Multi-Particle 3D Physics Burst (metal sparks, sawdust chips, membrane/water splashes!)
 * Emits directly at the exact workpiece contact point (never floating in empty air!).
 */
const WorkParticles3D: React.FC<{
  action: WorkerAction;
  active: boolean;
  pose: DynamicWorkerPose;
  contactLocalRef: React.MutableRefObject<THREE.Vector3>;
}> = ({ action, active, pose, contactLocalRef }) => {
  const COUNT = 12;
  const instRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, i) => ({
        vx: (((i * 37) % 100) / 100 - 0.5) * 0.85,
        vy: 0.45 + (((i * 53) % 100) / 100) * 0.75,
        vz: 0.18 + (((i * 71) % 100) / 100) * 0.55,
        phase: (i / COUNT) * 0.8,
      })),
    []
  );

  const color =
    action === 'drill'
      ? '#fde047'
      : action === 'hammer'
      ? '#e6b87c'
      : action === 'roller' || action === 'pour'
      ? '#38bdf8'
      : '#cbd5e1';

  const shouldEmit =
    active &&
    (action === 'drill' ||
      action === 'hammer' ||
      action === 'trowel' ||
      action === 'roller' ||
      action === 'pour');

  useFrame((state) => {
    const inst = instRef.current;
    if (!inst) return;
    if (!shouldEmit) {
      if (inst.visible) inst.visible = false;
      return;
    }
    if (!inst.visible) inst.visible = true;
    const tBase = state.clock.elapsedTime;
    const cp = contactLocalRef.current;
    const hasContact = cp.lengthSq() > 0.001;
    const originX = hasContact ? cp.x : 0.08;
    const originY = hasContact ? cp.y : pose === 'kneel' ? 0.24 : pose === 'reach' ? 1.72 : 1.05;
    const originZ = hasContact ? cp.z : 0.46;

    for (let i = 0; i < COUNT; i++) {
      const s = seeds[i];
      const age = (tBase * 1.45 + s.phase) % 0.8;
      const px = originX + s.vx * age * 0.65;
      const py = originY + s.vy * age * 0.7 - 1.9 * age * age;
      const pz = originZ + s.vz * age * 0.5;
      const fade = Math.max(0, 1 - age / 0.8);
      dummy.position.set(px, Math.max(0.03, py), pz);
      dummy.scale.setScalar(0.022 * fade);
      dummy.rotation.set(age * 6, age * 8, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instRef} args={[undefined, undefined, COUNT]}>
      <dodecahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} />
    </instancedMesh>
  );
};

interface WorkerProps {
  assignment: WorkerAssignment;
  showBubbles: boolean;
  indexOffset?: number;
  houseStep?: number;
}

const FEMALE_NAMES = new Set(['Maja', 'Ingrid', 'Kari']);

// Zero-GC pre-allocated scratch vectors reused across 60 FPS useFrame loops!
const _vPrev = new THREE.Vector3();
const _vNext = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vGoal = new THREE.Vector3();
const _vDelta = new THREE.Vector3();

// Global live worker registry so NO two workers can EVER clip or walk through each other in ANY step!
const LIVE_WORKER_POSITIONS = new Map<string, THREE.Vector3>();
const WORKER_MIN_SEPARATION = 0.78; // 78 cm shoulder-to-shoulder personal space

export const ConstructionWorker3D: React.FC<WorkerProps> = React.memo(({
  assignment,
  showBubbles,
  indexOffset = 0,
  houseStep,
}) => {
  const style = TRADE_STYLES[assignment.trade];
  const scale = assignment.scale ?? 1.0;
  const isFemale = FEMALE_NAMES.has(assignment.name);

  const [manifest, setManifest] = useState<CustomWorkerManifest>({});
  useEffect(() => {
    loadCustomWorkerManifest().then(setManifest);
  }, []);
  const customGlbUrl = resolveCustomModelUrl(manifest, assignment.trade);

  // 2-Segment Articulated Joint Refs
  const rootRef = useRef<THREE.Group | null>(null);
  const pelvisRef = useRef<THREE.Group | null>(null);
  const torsoRef = useRef<THREE.Group | null>(null);
  const headRef = useRef<THREE.Group | null>(null);
  const leftShoulderRef = useRef<THREE.Group | null>(null);
  const leftElbowRef = useRef<THREE.Group | null>(null);
  const rightShoulderRef = useRef<THREE.Group | null>(null);
  const rightElbowRef = useRef<THREE.Group | null>(null);
  const wristToolRef = useRef<THREE.Group | null>(null);
  const leftHipRef = useRef<THREE.Group | null>(null);
  const leftKneeRef = useRef<THREE.Group | null>(null);
  const rightHipRef = useRef<THREE.Group | null>(null);
  const rightKneeRef = useRef<THREE.Group | null>(null);
  const plumbobRef = useRef<THREE.Mesh | null>(null);
  const contactRingRef = useRef<THREE.Mesh | null>(null);
  const trestleRef = useRef<THREE.Group | null>(null);
  const contactLocalRef = useRef<THREE.Vector3>(new THREE.Vector3());

  const houseTrack = useMemo(
    () => (typeof houseStep === 'number' ? getHouseWorkerBuildTrack(houseStep, indexOffset) : []),
    [houseStep, indexOffset]
  );

  const wpState = useRef({
    wpIdx: 0,
    lastTrackSegIdx: -1,
    completedCount: 0,
    phase: 'work' as 'work' | 'walk',
    timer: indexOffset * 0.9,
    pos: new THREE.Vector3(
      ...(houseTrack[0]?.standPos ?? assignment.waypoints[0] ?? [0, 0, 0])
    ),
    yaw: 0,
    lastProgressUi: 0,
    popTimer: 0,
  });

  const workerRegistryKey = `${assignment.id}-${indexOffset}`;
  useEffect(() => {
    const pos = wpState.current.pos.clone();
    LIVE_WORKER_POSITIONS.set(workerRegistryKey, pos);
    return () => {
      LIVE_WORKER_POSITIONS.delete(workerRegistryKey);
    };
  }, [workerRegistryKey]);

  const [hudState, setHudState] = useState({
    taskIdx: 0,
    pct: 15,
    walking: false,
    placing: false,
    popText: '' as string,
    liveTaskOverride: '' as string,
    pausedOrDone: false,
    activeAction: assignment.action as WorkerAction,
    activePose: assignment.pose as DynamicWorkerPose,
    carrying: 'none' as CarriedMaterialType,
    trestleHeight: 0,
  });
  // Synchronous ref mirror prevents stale React closure comparisons inside 60 FPS useFrame!
  const hudRef = useRef(hudState);
  hudRef.current = hudState;

  const prevKeyRef = useRef(`${assignment.id}-${houseStep ?? 'none'}`);
  if (prevKeyRef.current !== `${assignment.id}-${houseStep ?? 'none'}`) {
    prevKeyRef.current = `${assignment.id}-${houseStep ?? 'none'}`;
    const start = houseTrack[0]?.standPos ?? assignment.waypoints[0] ?? [0, 0, 0];
    wpState.current = {
      wpIdx: 0,
      lastTrackSegIdx: -1,
      completedCount: 0,
      phase: 'work',
      timer: indexOffset * 0.5,
      pos: new THREE.Vector3(...start),
      yaw: 0,
      lastProgressUi: 0,
      popTimer: 0,
    };
    if (assignment.isLead) {
      liveBuildSync.installedCount = 0;
      liveBuildSync.activePieceProgress = 0;
    }
    LIVE_WORKER_POSITIONS.get(workerRegistryKey)?.copy(wpState.current.pos);
  }

  const workDuration = 2.6; // snappy, realistic Sims pacing per piece!
  const walkSpeed = 1.45;

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.06);
    const t = state.clock.elapsedTime + indexOffset * 1.7;
    const st = wpState.current;
    const wps = assignment.waypoints;
    if (!rootRef.current || wps.length === 0) return;

    const currentWp = wps[st.wpIdx % wps.length];
    const nextWpIdx = (st.wpIdx + 1) % wps.length;
    const nextWp = wps[nextWpIdx];

    const isHouseSynced = typeof houseStep === 'number' && houseTrack.length > 0;
    const phases = typeof houseStep === 'number' ? HOUSE_STEP_MICRO_PHASES[houseStep] ?? [] : [];
    const buildProgress = typeof houseStep === 'number' ? liveBuildSync.stepProgress : 0.5;
    const isStepFinished = typeof houseStep === 'number' && buildProgress >= 0.998;
    const isPaused = typeof houseStep === 'number' && !liveBuildSync.playing && !isStepFinished;
    const activePhase =
      phases.find((ph) => buildProgress >= ph.start && buildProgress < ph.end) ??
      phases[phases.length - 1];

    if (st.popTimer > 0) {
      st.popTimer -= dt;
      if (st.popTimer <= 0) {
        setHudState((prev) => ({ ...prev, popText: '' }));
      }
    }

    let isWalking = false;
    let isPlacing = false;
    let currentPose: DynamicWorkerPose = assignment.pose;
    let currentAction: WorkerAction = assignment.action;
    let currentCarry: CarriedMaterialType = 'none';
    let activeWorkTarget: [number, number, number] | null = assignment.lookAt ?? null;
    const isIdle = isStepFinished || isPaused;

    if (isHouseSynced) {
      // =========================================================================
      // 4-BEAT MATERIAL-FETCH & PIECE-LOCKED CHOREOGRAPHY ENGINE:
      // When seg.carry !== 'none' && !isElevationChange:
      //   Beat 0 (0..18%): Worker walks EMPTY-HANDED from prevSeg.standPos to pickupPos (skipped if <= 0.4 m)
      //   Beat 1 (18..44%): Worker picks up 3D material and visibly CARRIES it along wall-safe path to seg.standPos
      //   Beat 2 (44..58%): Worker arrives, faces seg.workPos, and places/steadies piece into its exact slot
      //   Beat 3 (58..100%): Piece is 100% seated -> worker drills/hammers/trowels/rolls directly at seg.workPos!
      // When seg.carry === 'none': direct wall-safe walk (0..32%) -> work (32..100%).
      // =========================================================================
      let segIdx = houseTrack.findIndex(
        (s) => buildProgress >= s.start && buildProgress < s.end
      );
      if (segIdx < 0) {
        segIdx = buildProgress < houseTrack[0].start ? 0 : houseTrack.length - 1;
      }
      const seg = houseTrack[segIdx];
      const prevSeg = segIdx > 0 ? houseTrack[segIdx - 1] : seg;
      activeWorkTarget = seg.workPos;

      const segDur = Math.max(0.002, seg.end - seg.start);
      const localT = Math.max(0, Math.min(1, (buildProgress - seg.start) / segDur));

      _vPrev.set(prevSeg.standPos[0], prevSeg.standPos[1], prevSeg.standPos[2]);
      _vNext.set(seg.standPos[0], seg.standPos[1], seg.standPos[2]);
      const travelDist = _vPrev.distanceTo(_vNext);
      const isElevationChange = Math.abs(_vNext.y - _vPrev.y) > 0.25;

      let targetYaw = st.yaw;
      let isFetching = false;

      // Never fly diagonally through mid-air when changing floors, trestles, or scaffolding decks,
      // and NEVER cut straight through interior or exterior walls!
      const activeStep = houseStep ?? 1;
      const isTrestleSeg = seg.standPos[1] > 0.35 && seg.standPos[1] < 1.35;
      const prevIsTrestle = prevSeg.standPos[1] > 0.35 && prevSeg.standPos[1] < 1.35;
      const floorStartPos: [number, number, number] = prevIsTrestle
        ? [prevSeg.standPos[0], 0.0, prevSeg.standPos[2]]
        : prevSeg.standPos;
      const floorEndPos: [number, number, number] = isTrestleSeg
        ? [seg.standPos[0], 0.0, seg.standPos[2]]
        : seg.standPos;

      if (seg.carry !== 'none' && !isElevationChange) {
        const rawPickup = getMaterialPickupPos(activeStep, seg.carry, floorEndPos);
        const pickupPos: [number, number, number] = isTrestleSeg
          ? [rawPickup[0], 0.0, rawPickup[2]]
          : rawPickup;
        const distPrevToPickup = Math.hypot(
          floorStartPos[0] - pickupPos[0],
          floorStartPos[2] - pickupPos[2]
        );
        const skipBeat0 = distPrevToPickup <= 0.4;
        const fetchEnd = skipBeat0 ? 0 : 0.18;
        const carryEnd = 0.44;
        const placeEnd = 0.58;

        if (!isIdle && !skipBeat0 && localT < fetchEnd) {
          // Beat 0 (0..18%): step DOWN off trestle onto floor (Y = 0) & walk empty-handed to material stack!
          isWalking = true;
          isFetching = true;
          const walkFrac = Math.min(1, localT / fetchEnd);
          const smoothWalk = walkFrac * walkFrac * (3 - 2 * walkFrac);
          const safePath = computeWallSafePath(floorStartPos, pickupPos, activeStep);
          const pathYaw = samplePolyline3D(safePath, smoothWalk, _vTarget);
          if (prevIsTrestle && walkFrac < 0.18) {
            const stepDown = walkFrac / 0.18;
            _vTarget.y = prevSeg.standPos[1] * (1 - stepDown);
          }
          if (pathYaw !== null) {
            targetYaw = pathYaw;
          }
          currentPose = 'stand';
          currentAction = seg.action;
          currentCarry = 'none';
        } else if (!isIdle && localT < carryEnd) {
          // Beat 1 (18..44%): carry 3D material ON THE FLOOR (Y = 0) from stack to base of stationary trestle, then step UP!
          isWalking = true;
          const carrySpan = Math.max(0.01, carryEnd - fetchEnd);
          const walkFrac = Math.min(1, Math.max(0, (localT - fetchEnd) / carrySpan));
          const smoothWalk = walkFrac * walkFrac * (3 - 2 * walkFrac);
          const safePath = computeWallSafePath(pickupPos, floorEndPos, activeStep);
          const pathYaw = samplePolyline3D(safePath, smoothWalk, _vTarget);
          if (isTrestleSeg) {
            _vTarget.y = walkFrac > 0.84 ? seg.standPos[1] * ((walkFrac - 0.84) / 0.16) : 0.0;
          }
          if (pathYaw !== null) {
            targetYaw = pathYaw;
          }
          currentPose = 'stand';
          currentAction = seg.action;
          currentCarry = seg.carry;
        } else {
          isWalking = false;
          _vTarget.copy(_vNext);
          const lookDx = seg.workPos[0] - _vNext.x;
          const lookDz = seg.workPos[2] - _vNext.z;
          if (Math.hypot(lookDx, lookDz) > 0.03) {
            targetYaw = Math.atan2(lookDx, lookDz);
          }
          currentPose = isStepFinished ? 'stand' : seg.pose;
          currentAction = seg.action;
          if (!isIdle && localT < placeEnd) {
            isPlacing = true;
            currentCarry = localT < 0.49 ? seg.carry : 'none';
          } else {
            isPlacing = false;
            currentCarry = 'none';
          }
        }
      } else {
        const directMoveEnd = 0.32;
        if (!isIdle && !isElevationChange && localT < directMoveEnd && travelDist > 0.12) {
          isWalking = true;
          const walkFrac = Math.min(1, localT / directMoveEnd);
          const smoothWalk = walkFrac * walkFrac * (3 - 2 * walkFrac);
          const safePath = computeWallSafePath(floorStartPos, floorEndPos, activeStep);
          const pathYaw = samplePolyline3D(safePath, smoothWalk, _vTarget);
          if (isTrestleSeg) {
            _vTarget.y = walkFrac > 0.84 ? seg.standPos[1] * ((walkFrac - 0.84) / 0.16) : 0.0;
          }
          if (pathYaw !== null) {
            targetYaw = pathYaw;
          }
          currentPose = 'stand';
          currentAction = seg.action;
          currentCarry = 'none';
        } else {
          isWalking = false;
          _vTarget.copy(_vNext);
          const lookDx = seg.workPos[0] - _vNext.x;
          const lookDz = seg.workPos[2] - _vNext.z;
          if (Math.hypot(lookDx, lookDz) > 0.03) {
            targetYaw = Math.atan2(lookDx, lookDz);
          }
          currentPose = isStepFinished ? 'stand' : seg.pose;
          currentAction = seg.action;
          if (seg.carry !== 'none' && !isIdle && localT < 0.58) {
            isPlacing = true;
            currentCarry = localT < 0.49 ? seg.carry : 'none';
          } else {
            isPlacing = false;
            currentCarry = 'none';
          }
        }
      }

      // Park the aluminum carpenter work trestle STATIONARY on the floor (Y = 0) at seg.standPos (NEVER moving with the worker!)
      if (trestleRef.current) {
        trestleRef.current.visible = isTrestleSeg;
        if (isTrestleSeg) {
          trestleRef.current.position.set(seg.standPos[0], 0, seg.standPos[2]);
          const tdx = seg.workPos[0] - seg.standPos[0];
          const tdz = seg.workPos[2] - seg.standPos[2];
          trestleRef.current.rotation.y = Math.hypot(tdx, tdz) > 0.03 ? Math.atan2(tdx, tdz) : 0;
        }
      }

      // Smoothly follow wall-safe path; snap immediately on vertical floor changes, scrubs, or if a lerp would cross a wall!
      const lerpCrossesWall = getActiveObstacles2D(activeStep, _vTarget.y).some((box) =>
        segmentIntersectsBox(st.pos.x, st.pos.z, _vTarget.x, _vTarget.z, box)
      );
      if (
        st.pos.distanceTo(_vTarget) > 4.0 ||
        Math.abs(st.pos.y - _vTarget.y) > 0.25 ||
        lerpCrossesWall
      ) {
        st.pos.copy(_vTarget);
      } else {
        st.pos.lerp(_vTarget, Math.min(1, dt * (isWalking ? 22 : 14)));
      }
      // Hard runtime collision safety clamp: guarantees worker body NEVER penetrates any active wall!
      clampOutOfWalls(st.pos, activeStep);
      let yawDiff = targetYaw - st.yaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      st.yaw += yawDiff * Math.min(1, dt * 12);

      // Fire crisp "+1 Stender ✓" / "+1 M12 Bolt ✓" popup whenever a piece finishes!
      let newPopText = '';
      if (st.lastTrackSegIdx >= 0 && segIdx > st.lastTrackSegIdx && !isIdle) {
        const finished = houseTrack[st.lastTrackSegIdx];
        if (finished?.doneBadge) {
          newPopText = finished.doneBadge;
          st.popTimer = 1.05;
        }
      }
      st.lastTrackSegIdx = segIdx;

      if (assignment.isLead) {
        liveBuildSync.installedCount = segIdx;
        liveBuildSync.activePieceProgress = localT;
        liveBuildSync.activeTargetPos = seg.workPos;
      }

      // Position & pulse the world-space active fastener contact ring ONLY during Beat 3 (piece 100% seated!)
      if (contactRingRef.current) {
        const showRing = !isIdle && !isWalking && !isPlacing && currentCarry === 'none';
        contactRingRef.current.visible = showRing;
        if (showRing) {
          contactRingRef.current.position.set(seg.workPos[0], seg.workPos[1], seg.workPos[2]);
          contactRingRef.current.lookAt(state.camera.position);
          const pulse = 0.85 + Math.sin(t * 7.5) * 0.28;
          contactRingRef.current.scale.setScalar(pulse);
        }
      }

      const overrideMsg = isStepFinished
        ? '✓ Steg ferdig — klar for kontroll'
        : isPaused
        ? `⏸ Pauset · ${activePhase?.label ?? seg.label}`
        : isFetching
        ? `Henter materiale → ${seg.label}`
        : isWalking && currentCarry !== 'none'
        ? `Bærer inn → ${seg.label}`
        : isPlacing
        ? `Plasserer → ${seg.label}`
        : seg.label;
      const pct = isStepFinished ? 100 : Math.round(localT * 100);

      const trestleH = isTrestleSeg ? Number(seg.standPos[1].toFixed(2)) : 0;
      const curHud = hudRef.current;

      if (
        newPopText ||
        Math.abs(pct - st.lastProgressUi) >= 10 ||
        curHud.liveTaskOverride !== overrideMsg ||
        curHud.walking !== isWalking ||
        curHud.placing !== isPlacing ||
        curHud.pausedOrDone !== isIdle ||
        curHud.carrying !== currentCarry ||
        curHud.activeAction !== currentAction ||
        curHud.activePose !== currentPose ||
        curHud.trestleHeight !== trestleH
      ) {
        st.lastProgressUi = pct;
        setHudState((prev) => ({
          ...prev,
          pct,
          walking: isWalking,
          placing: isPlacing,
          pausedOrDone: isIdle,
          liveTaskOverride: overrideMsg,
          activeAction: currentAction,
          activePose: currentPose,
          carrying: currentCarry,
          trestleHeight: trestleH,
          popText: newPopText || prev.popText,
        }));
      }
    } else if (isStepFinished || isPaused) {
      if (trestleRef.current) trestleRef.current.visible = false;
      const overrideMsg = isStepFinished
        ? '✓ Steg ferdig — klar for kontroll'
        : `⏸ Pauset · ${activePhase?.label ?? ''}`;
      if (contactRingRef.current) {
        contactRingRef.current.visible = false;
      }
      if (!hudRef.current.pausedOrDone || hudRef.current.liveTaskOverride !== overrideMsg) {
        setHudState((prev) => ({
          ...prev,
          walking: false,
          pct: isStepFinished ? 100 : Math.round(buildProgress * 100),
          liveTaskOverride: overrideMsg,
          pausedOrDone: true,
          carrying: 'none',
        }));
      }
    } else if (st.phase === 'work') {
      st.timer += dt;
      st.pos.set(currentWp[0], currentWp[1], currentWp[2]);

      const lookTarget = assignment.lookAt ?? [currentWp[0], currentWp[1], currentWp[2] + 0.5];
      const dx = lookTarget[0] - st.pos.x;
      const dz = lookTarget[2] - st.pos.z;
      if (Math.hypot(dx, dz) > 0.05) {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - st.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        st.yaw += diff * Math.min(1, dt * 8);
      }

      const frac = Math.min(1, st.timer / workDuration);
      const pct = Math.round(frac * 100);
      if (Math.abs(pct - st.lastProgressUi) >= 8 || hudRef.current.pausedOrDone) {
        st.lastProgressUi = pct;
        setHudState((prev) => ({
          ...prev,
          taskIdx: st.wpIdx % Math.max(1, assignment.tasks.length),
          pct,
          walking: false,
          pausedOrDone: false,
          carrying: 'none',
        }));
      }

      if (st.timer >= workDuration) {
        st.timer = 0;
        st.completedCount += 1;
        st.popTimer = 1.25;
        const doneBadge =
          assignment.action === 'drill'
            ? '+1 Festet ✓'
            : assignment.action === 'hammer'
            ? '+1 Montert ✓'
            : assignment.action === 'trowel'
            ? '+1 Lagt ✓'
            : assignment.action === 'roller'
            ? '+1 Strøk ✓'
            : '+1 Kontrollert ✓';

        if (wps.length > 1) {
          st.phase = 'walk';
          setHudState((prev) => ({ ...prev, walking: true, pct: 0, popText: doneBadge }));
        } else {
          st.wpIdx = (st.wpIdx + 1) % Math.max(1, assignment.tasks.length);
          setHudState((prev) => ({ ...prev, taskIdx: st.wpIdx, pct: 0, walking: false, popText: doneBadge }));
        }
      }
    } else {
      isWalking = true;
      _vGoal.set(nextWp[0], nextWp[1], nextWp[2]);
      _vDelta.copy(_vGoal).sub(st.pos);
      const dist = _vDelta.length();
      if (dist < 0.06) {
        st.pos.copy(_vGoal);
        st.wpIdx = nextWpIdx;
        st.phase = 'work';
        st.timer = 0;
        st.lastProgressUi = 0;
        setHudState((prev) => ({
          ...prev,
          taskIdx: st.wpIdx % Math.max(1, assignment.tasks.length),
          pct: 0,
          walking: false,
          pausedOrDone: false,
        }));
      } else {
        _vDelta.normalize();
        st.pos.addScaledVector(_vDelta, Math.min(dist, walkSpeed * dt));
        const walkYaw = Math.atan2(_vDelta.x, _vDelta.z);
        let diff = walkYaw - st.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        st.yaw += diff * Math.min(1, dt * 10);
      }
    }

    // Global worker-to-worker collision avoidance: smoothly sidestep if within 0.78 m of any other worker on the same floor!
    let sepX = 0;
    let sepZ = 0;
    LIVE_WORKER_POSITIONS.forEach((otherPos, otherKey) => {
      if (otherKey === workerRegistryKey) return;
      if (Math.abs(otherPos.y - st.pos.y) > 1.25) return;
      const dx = st.pos.x - otherPos.x;
      const dz = st.pos.z - otherPos.z;
      const d = Math.hypot(dx, dz);
      if (d < WORKER_MIN_SEPARATION) {
        const overlap = WORKER_MIN_SEPARATION - d;
        if (d > 0.005) {
          sepX += (dx / d) * overlap * 0.65;
          sepZ += (dz / d) * overlap * 0.65;
        } else {
          // Deterministic tie-breaker if two workers overlap identically
          const ang = indexOffset * 2.094 + 0.4;
          sepX += Math.cos(ang) * overlap * 0.65;
          sepZ += Math.sin(ang) * overlap * 0.65;
        }
      }
    });
    if (sepX !== 0 || sepZ !== 0) {
      st.pos.x += sepX;
      st.pos.z += sepZ;
      // Re-clamp against active walls so worker-to-worker separation can NEVER push a worker into a wall!
      if (typeof houseStep === 'number') {
        clampOutOfWalls(st.pos, houseStep);
      }
    }
    const regPos = LIVE_WORKER_POSITIONS.get(workerRegistryKey);
    if (regPos) regPos.copy(st.pos);

    rootRef.current.position.copy(st.pos);
    rootRef.current.rotation.y = st.yaw;

    const isKneeling = !isIdle && !isWalking && currentPose === 'kneel';
    const isReaching = !isIdle && !isWalking && currentPose === 'reach';
    const isCarrying = !isIdle && currentCarry !== 'none';

    // Compute exact 3D analytical aim vector from worker's shoulder to activeWorkTarget (so tool NEVER strikes empty air!)
    let aimElev = 0; // + = up, - = down
    let horizDist = 0.45;
    let isLowFloorTarget = false;
    if (activeWorkTarget && !isWalking && !isIdle) {
      const dx = activeWorkTarget[0] - st.pos.x;
      const dz = activeWorkTarget[2] - st.pos.z;
      horizDist = Math.hypot(dx, dz);
      const targetRelY = (activeWorkTarget[1] - st.pos.y) / scale;
      isLowFloorTarget = isKneeling && targetRelY < 0.32;
      const shoulderY = st.pos.y + (isLowFloorTarget ? 0.68 : isKneeling ? 0.84 : 1.24) * scale;
      const dy = activeWorkTarget[1] - shoulderY;
      aimElev = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(0.18, horizDist)), -1.32, 1.15);

      // Transform world contact point into worker-local space so WorkParticles3D erupts RIGHT ON THE JOINT!
      const cosY = Math.cos(-st.yaw);
      const sinY = Math.sin(-st.yaw);
      const lx = (dx * cosY - dz * sinY) / scale;
      const lz = (dx * sinY + dz * cosY) / scale;
      contactLocalRef.current.set(
        THREE.MathUtils.clamp(lx, -0.45, 0.45),
        THREE.MathUtils.clamp(targetRelY, 0.04, 2.25),
        THREE.MathUtils.clamp(lz, 0.16, 0.78)
      );
    } else {
      contactLocalRef.current.set(0, 0, 0);
    }

    if (pelvisRef.current) {
      const targetY = isLowFloorTarget
        ? 0.38
        : isKneeling
        ? 0.46
        : 0.84 + (isWalking ? Math.abs(Math.sin(t * 8.5)) * 0.04 : Math.sin(t * 2.2) * 0.008);
      pelvisRef.current.position.y = THREE.MathUtils.lerp(pelvisRef.current.position.y, targetY, dt * 10);
    }

    if (torsoRef.current) {
      // Lean torso deeply forward for low floor bolts/sills or upright/back for overhead trusses!
      const leanFromAim =
        isLowFloorTarget
          ? 0.76
          : !isIdle && !isWalking && activeWorkTarget
          ? THREE.MathUtils.clamp(-aimElev * 0.32 + Math.max(0, horizDist - 0.4) * 0.35, -0.18, 0.56)
          : isKneeling
          ? 0.42
          : isReaching
          ? -0.14
          : isWalking
          ? 0.08
          : 0.12;
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, leanFromAim, dt * 10);
      torsoRef.current.rotation.y = isWalking
        ? Math.sin(t * 8.5) * 0.06
        : !isPlacing && (currentAction === 'trowel' || currentAction === 'roller')
        ? Math.sin(t * 4.2) * 0.14
        : 0;
    }

    if (headRef.current) {
      const targetHeadX =
        !isIdle && !isWalking && activeWorkTarget
          ? THREE.MathUtils.clamp(-aimElev * 0.55, -0.52, 0.55)
          : isKneeling
          ? 0.28
          : isReaching
          ? -0.35
          : 0.08 + Math.sin(t * 1.8) * 0.05;
      const targetHeadY = isWalking ? 0 : Math.sin(t * 1.4) * 0.08;
      headRef.current.rotation.x = THREE.MathUtils.lerp(headRef.current.rotation.x, targetHeadX, dt * 8);
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, targetHeadY, dt * 8);
    }

    if (leftHipRef.current && leftKneeRef.current && rightHipRef.current && rightKneeRef.current) {
      if (isWalking) {
        const s = Math.sin(t * 8.5);
        leftHipRef.current.rotation.x = s * 0.52;
        leftKneeRef.current.rotation.x = Math.max(0, -s) * 0.78 + 0.08;
        rightHipRef.current.rotation.x = -s * 0.52;
        rightKneeRef.current.rotation.x = Math.max(0, s) * 0.78 + 0.08;
      } else if (isKneeling) {
        leftHipRef.current.rotation.x = THREE.MathUtils.lerp(leftHipRef.current.rotation.x, -1.42, dt * 10);
        leftKneeRef.current.rotation.x = THREE.MathUtils.lerp(leftKneeRef.current.rotation.x, 1.48, dt * 10);
        rightHipRef.current.rotation.x = THREE.MathUtils.lerp(rightHipRef.current.rotation.x, 0.12, dt * 10);
        rightKneeRef.current.rotation.x = THREE.MathUtils.lerp(rightKneeRef.current.rotation.x, 1.52, dt * 10);
      } else {
        leftHipRef.current.rotation.x = THREE.MathUtils.lerp(leftHipRef.current.rotation.x, -0.04, dt * 8);
        leftKneeRef.current.rotation.x = THREE.MathUtils.lerp(leftKneeRef.current.rotation.x, 0.06, dt * 8);
        rightHipRef.current.rotation.x = THREE.MathUtils.lerp(rightHipRef.current.rotation.x, 0.04, dt * 8);
        rightKneeRef.current.rotation.x = THREE.MathUtils.lerp(rightKneeRef.current.rotation.x, 0.06, dt * 8);
      }
    }

    if (
      leftShoulderRef.current &&
      leftElbowRef.current &&
      rightShoulderRef.current &&
      rightElbowRef.current
    ) {
      if (isIdle) {
        leftShoulderRef.current.rotation.x = THREE.MathUtils.lerp(leftShoulderRef.current.rotation.x, -0.1, dt * 8);
        leftElbowRef.current.rotation.x = THREE.MathUtils.lerp(leftElbowRef.current.rotation.x, -0.22, dt * 8);
        rightShoulderRef.current.rotation.x = THREE.MathUtils.lerp(rightShoulderRef.current.rotation.x, -0.15, dt * 8);
        rightShoulderRef.current.rotation.z = THREE.MathUtils.lerp(rightShoulderRef.current.rotation.z, -0.04, dt * 8);
        rightElbowRef.current.rotation.x = THREE.MathUtils.lerp(rightElbowRef.current.rotation.x, -0.25, dt * 8);
      } else if (isCarrying || isPlacing) {
        // Two-handed carry & precision placement stance: steadies beam/stud/bolt cleanly into its slot (NEVER swings hammer in air!)
        const bob = isWalking ? Math.sin(t * 8.5) * 0.05 : 0;
        const aimShoulder = isPlacing && activeWorkTarget ? THREE.MathUtils.clamp(-1.15 - aimElev * 0.65, -2.15, -0.38) : -0.78;
        leftShoulderRef.current.rotation.x = THREE.MathUtils.lerp(leftShoulderRef.current.rotation.x, aimShoulder + bob, dt * 12);
        leftElbowRef.current.rotation.x = THREE.MathUtils.lerp(leftElbowRef.current.rotation.x, isPlacing ? -0.52 : -0.82, dt * 12);
        rightShoulderRef.current.rotation.x = THREE.MathUtils.lerp(rightShoulderRef.current.rotation.x, aimShoulder - bob, dt * 12);
        rightShoulderRef.current.rotation.z = 0.05;
        rightElbowRef.current.rotation.x = THREE.MathUtils.lerp(rightElbowRef.current.rotation.x, isPlacing ? -0.52 : -0.82, dt * 12);
      } else if (isWalking) {
        const swing = Math.sin(t * 8.5) * 0.42;
        leftShoulderRef.current.rotation.x = -swing;
        leftElbowRef.current.rotation.x = -0.35;
        rightShoulderRef.current.rotation.x = swing;
        rightShoulderRef.current.rotation.z = -0.08;
        rightElbowRef.current.rotation.x = -0.35;
      } else if (currentAction === 'hammer') {
        // True 3D IK aim directly onto seg.workPos! Left hand braces the wood/joint while right wrist drives nails precisely onto contact point!
        const aimShoulder = THREE.MathUtils.clamp(-1.28 - aimElev * 0.85, -2.28, -0.35);
        const reachExt = THREE.MathUtils.clamp(0.45 - Math.max(0, horizDist - 0.35) * 0.55, 0.12, 0.55);
        const strike = Math.sin(t * 10.5);
        rightShoulderRef.current.rotation.x = aimShoulder + strike * 0.34;
        rightElbowRef.current.rotation.x = -reachExt + Math.sin(t * 10.5 - 0.25) * 0.42;
        leftShoulderRef.current.rotation.x = THREE.MathUtils.clamp(aimShoulder + 0.14, -2.1, -0.3);
        leftElbowRef.current.rotation.x = -reachExt * 0.9;
      } else if (currentAction === 'drill') {
        if (isLowFloorTarget) {
          // Deep forward-down reach over M12 anchor bolt: brings wrist & spinning drill chuck directly down onto Y=0.06 bolt head!
          rightShoulderRef.current.rotation.x = -1.12 + Math.sin(t * 26) * 0.02;
          rightElbowRef.current.rotation.x = -0.62 + Math.sin(t * 26) * 0.025;
          leftShoulderRef.current.rotation.x = -1.02;
          leftElbowRef.current.rotation.x = -0.58;
        } else {
          const aimShoulder = THREE.MathUtils.clamp(-1.32 - aimElev * 0.88, -2.25, -0.45);
          const reachExt = THREE.MathUtils.clamp(0.42 - Math.max(0, horizDist - 0.35) * 0.55, 0.1, 0.5);
          rightShoulderRef.current.rotation.x = aimShoulder + Math.sin(t * 26) * 0.025;
          rightElbowRef.current.rotation.x = -reachExt + Math.sin(t * 26) * 0.03;
          leftShoulderRef.current.rotation.x = THREE.MathUtils.clamp(aimShoulder + 0.12, -2.1, -0.35);
          leftElbowRef.current.rotation.x = -reachExt * 1.05;
        }
      } else if (currentAction === 'trowel' || currentAction === 'roller') {
        const aimShoulder = THREE.MathUtils.clamp(-1.18 - aimElev * 0.78, -2.05, -0.32);
        rightShoulderRef.current.rotation.x = aimShoulder + Math.sin(t * 4.5) * 0.22;
        rightShoulderRef.current.rotation.z = -0.08 + Math.cos(t * 4.5) * 0.22;
        rightElbowRef.current.rotation.x = -0.38 - Math.sin(t * 4.5) * 0.18;
        leftShoulderRef.current.rotation.x = THREE.MathUtils.clamp(aimShoulder + 0.35, -1.8, -0.25);
        leftElbowRef.current.rotation.x = -0.48;
      } else if (currentAction === 'pipe') {
        const aimShoulder = THREE.MathUtils.clamp(-1.26 - aimElev * 0.82, -2.18, -0.34);
        rightShoulderRef.current.rotation.x = aimShoulder + Math.sin(t * 6) * 0.2;
        rightElbowRef.current.rotation.x = -0.42 + Math.sin(t * 6) * 0.22;
        leftShoulderRef.current.rotation.x = THREE.MathUtils.clamp(aimShoulder + 0.14, -2.0, -0.3);
        leftElbowRef.current.rotation.x = -0.48;
      } else {
        rightShoulderRef.current.rotation.x = -0.58 + Math.sin(t * 2.4) * 0.06;
        rightElbowRef.current.rotation.x = -0.82;
        leftShoulderRef.current.rotation.x = -0.52;
        leftElbowRef.current.rotation.x = -0.75;
      }
    }

    // Analytical wrist-pitch compensation: aligns drill chuck / wrench / laser meter directly along aimElev onto activeWorkTarget!
    if (wristToolRef.current && torsoRef.current && rightShoulderRef.current && rightElbowRef.current) {
      if (
        !isIdle &&
        !isWalking &&
        !isPlacing &&
        activeWorkTarget &&
        (currentAction === 'drill' || currentAction === 'pipe' || currentAction === 'measure')
      ) {
        const forearmWorldX =
          torsoRef.current.rotation.x +
          rightShoulderRef.current.rotation.x +
          rightElbowRef.current.rotation.x;
        // Tool's +Z axis world elevation equals forearmWorldX + wristX, so wristX = -aimElev - forearmWorldX?
        // Wait: in Three.js X-rotation, rotating +Z by angle θ sends +Z -> (0, -sin θ, cos θ)!
        // So for downward aim (aimElev < 0, desired world Y < 0), we want +sin(θ) > 0 => θ = -aimElev!
        const desiredToolWorldX = isLowFloorTarget ? 1.38 : THREE.MathUtils.clamp(-aimElev, -0.95, 1.35);
        const targetWristX = THREE.MathUtils.clamp(desiredToolWorldX - forearmWorldX, -1.65, 2.35);
        wristToolRef.current.rotation.x = THREE.MathUtils.lerp(wristToolRef.current.rotation.x, targetWristX, dt * 14);
      } else {
        wristToolRef.current.rotation.x = THREE.MathUtils.lerp(wristToolRef.current.rotation.x, 0, dt * 10);
      }
    }

    if (plumbobRef.current) {
      plumbobRef.current.rotation.y = t * 2.1;
      plumbobRef.current.position.y = (isKneeling ? 1.56 : 1.98) + Math.sin(t * 3.4) * 0.055;
    }
  });

  const skinColor = useMemo(() => {
    const tones = ['#f1c29b', '#e6b28a', '#d9a077', '#f5cba7'];
    return tones[(assignment.name.charCodeAt(0) + indexOffset) % tones.length];
  }, [assignment.name, indexOffset]);

  const hairColor = useMemo(() => {
    const colors = ['#4a3222', '#261b14', '#8c6239', '#6e4b2a'];
    return colors[(assignment.name.charCodeAt(0) * 3) % colors.length];
  }, [assignment.name]);

  // Pooled PBR materials for worker body (replaces 36 inline JSX materials -> cuts shader recompiles on step switches!)
  const workerMats = useMemo(
    () => ({
      pants: new THREE.MeshStandardMaterial({ color: style.pantsColor, roughness: 0.8 }),
      jacket: new THREE.MeshStandardMaterial({ color: style.jacketColor, roughness: 0.62 }),
      helmet: new THREE.MeshStandardMaterial({ color: style.helmetColor, roughness: 0.26, metalness: 0.1 }),
      skin: new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.66 }),
      hair: new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.82 }),
      belt: new THREE.MeshStandardMaterial({ color: '#3b2618', roughness: 0.75 }),
      pouch: new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.82 }),
      darkTrim: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.75 }),
      gloves: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }),
      boots: new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 }),
      reflective: new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#94a3b8',
        emissiveIntensity: 0.4,
        roughness: 0.22,
        metalness: 0.3,
      }),
      earCup: new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.45 }),
      earAccent: new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.35 }),
      glasses: new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.45,
        roughness: 0.08,
        metalness: 0.1,
      }),
    }),
    [style.pantsColor, style.jacketColor, style.helmetColor, skinColor, hairColor]
  );

  useEffect(() => {
    return () => {
      Object.values(workerMats).forEach((m) => m.dispose());
    };
  }, [workerMats]);

  const proceduralBody = (
    <group ref={pelvisRef} position={[0, 0.84, 0]}>
      <mesh position={[0, 0, 0]} material={workerMats.pants} castShadow>
        <boxGeometry args={[0.35, 0.12, 0.21]} />
      </mesh>
      <mesh position={[0, 0.05, 0]} material={workerMats.belt}>
        <boxGeometry args={[0.38, 0.06, 0.23]} />
      </mesh>
      <mesh position={[-0.21, 0.0, 0.04]} material={workerMats.pouch}>
        <boxGeometry args={[0.072, 0.13, 0.11]} />
      </mesh>
      <mesh position={[0.21, 0.0, 0.04]} material={workerMats.pouch}>
        <boxGeometry args={[0.072, 0.13, 0.11]} />
      </mesh>

      <group ref={torsoRef} position={[0, 0.06, 0]}>
        <mesh position={[0, 0.24, 0]} material={workerMats.jacket} castShadow>
          <boxGeometry args={[0.36, 0.46, 0.21]} />
        </mesh>
        <mesh position={[0, 0.24, 0.108]} material={workerMats.darkTrim}>
          <boxGeometry args={[0.022, 0.45, 0.008]} />
        </mesh>
        <mesh position={[0, 0.13, 0]} material={workerMats.reflective}>
          <boxGeometry args={[0.372, 0.036, 0.222]} />
        </mesh>
        <mesh position={[0, 0.24, 0]} material={workerMats.reflective}>
          <boxGeometry args={[0.372, 0.034, 0.222]} />
        </mesh>

        {/* Real 3D Construction Beam / Stud / Board / Pipe visibly carried while walking to next joint! */}
        {hudState.carrying !== 'none' && <CarriedMaterialProp type={hudState.carrying} />}

        <group ref={headRef} position={[0, 0.51, 0]}>
          <mesh position={[0, -0.02, 0]} material={workerMats.skin}>
            <cylinderGeometry args={[0.052, 0.06, 0.08, 12]} />
          </mesh>
          <mesh position={[0, 0.1, 0]} material={workerMats.skin} castShadow>
            <sphereGeometry args={[0.122, 18, 18]} />
          </mesh>
          <mesh position={[0, 0.092, 0.122]} material={workerMats.skin}>
            <sphereGeometry args={[0.018, 8, 8]} />
          </mesh>
          <mesh position={[-0.04, 0.112, 0.11]} material={workerMats.darkTrim}>
            <sphereGeometry args={[0.014, 8, 8]} />
          </mesh>
          <mesh position={[0.04, 0.112, 0.11]} material={workerMats.darkTrim}>
            <sphereGeometry args={[0.014, 8, 8]} />
          </mesh>
          <mesh position={[0, 0.112, 0.118]} material={workerMats.glasses}>
            <boxGeometry args={[0.165, 0.044, 0.025]} />
          </mesh>
          {isFemale ? (
            <mesh position={[0, 0.06, -0.125]} rotation={[0.4, 0, 0]} material={workerMats.hair}>
              <capsuleGeometry args={[0.042, 0.12, 6, 10]} />
            </mesh>
          ) : (
            <mesh position={[0, 0.04, 0.075]} material={workerMats.hair}>
              <sphereGeometry args={[0.072, 10, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.45]} />
            </mesh>
          )}
          <mesh position={[-0.132, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} material={workerMats.earCup}>
            <cylinderGeometry args={[0.044, 0.044, 0.036, 14]} />
          </mesh>
          <mesh position={[-0.148, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} material={workerMats.earAccent}>
            <cylinderGeometry args={[0.036, 0.036, 0.012, 14]} />
          </mesh>
          <mesh position={[0.132, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} material={workerMats.earCup}>
            <cylinderGeometry args={[0.044, 0.044, 0.036, 14]} />
          </mesh>
          <mesh position={[0.148, 0.095, 0]} rotation={[0, 0, Math.PI / 2]} material={workerMats.earAccent}>
            <cylinderGeometry args={[0.036, 0.036, 0.012, 14]} />
          </mesh>
          <mesh position={[0, 0.15, 0]} material={workerMats.helmet} castShadow>
            <sphereGeometry args={[0.142, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56]} />
          </mesh>
          <mesh position={[0, 0.146, 0.042]} material={workerMats.helmet}>
            <cylinderGeometry args={[0.156, 0.156, 0.018, 18]} />
          </mesh>
        </group>

        <group ref={leftShoulderRef} position={[-0.23, 0.4, 0]}>
          <mesh position={[0, -0.11, 0]} material={workerMats.jacket} castShadow>
            <capsuleGeometry args={[0.052, 0.16, 6, 10]} />
          </mesh>
          <group ref={leftElbowRef} position={[0, -0.22, 0]}>
            <mesh position={[0, -0.1, 0]} material={workerMats.jacket} castShadow>
              <capsuleGeometry args={[0.046, 0.15, 6, 10]} />
            </mesh>
            <mesh position={[0, -0.22, 0.02]} material={workerMats.gloves}>
              <sphereGeometry args={[0.048, 10, 10]} />
            </mesh>
          </group>
        </group>

        <group ref={rightShoulderRef} position={[0.23, 0.4, 0]}>
          <mesh position={[0, -0.11, 0]} material={workerMats.jacket} castShadow>
            <capsuleGeometry args={[0.052, 0.16, 6, 10]} />
          </mesh>
          <group ref={rightElbowRef} position={[0, -0.22, 0]}>
            <mesh position={[0, -0.1, 0]} material={workerMats.jacket} castShadow>
              <capsuleGeometry args={[0.046, 0.15, 6, 10]} />
            </mesh>
            <mesh position={[0, -0.22, 0.02]} material={workerMats.gloves}>
              <sphereGeometry args={[0.048, 10, 10]} />
            </mesh>
            {hudState.carrying === 'none' && !hudState.placing && (
              <group ref={wristToolRef} position={[0, -0.23, 0.03]}>
                <HandheldTool action={hudState.activeAction} activeSpin={!hudState.walking && !hudState.pausedOrDone} />
              </group>
            )}
          </group>
        </group>
      </group>

      <group ref={leftHipRef} position={[-0.1, -0.05, 0]}>
        <mesh position={[0, -0.18, 0]} material={workerMats.pants} castShadow>
          <capsuleGeometry args={[0.068, 0.28, 6, 10]} />
        </mesh>
        <group ref={leftKneeRef} position={[0, -0.37, 0]}>
          <mesh position={[0, -0.01, 0.058]} material={workerMats.darkTrim}>
            <boxGeometry args={[0.095, 0.125, 0.03]} />
          </mesh>
          <mesh position={[0, -0.18, 0]} material={workerMats.pants} castShadow>
            <capsuleGeometry args={[0.06, 0.27, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.37, 0.045]} material={workerMats.boots} castShadow>
            <boxGeometry args={[0.11, 0.095, 0.22]} />
          </mesh>
        </group>
      </group>

      <group ref={rightHipRef} position={[0.1, -0.05, 0]}>
        <mesh position={[0, -0.18, 0]} material={workerMats.pants} castShadow>
          <capsuleGeometry args={[0.068, 0.28, 6, 10]} />
        </mesh>
        <group ref={rightKneeRef} position={[0, -0.37, 0]}>
          <mesh position={[0, -0.01, 0.058]} material={workerMats.darkTrim}>
            <boxGeometry args={[0.095, 0.125, 0.03]} />
          </mesh>
          <mesh position={[0, -0.18, 0]} material={workerMats.pants} castShadow>
            <capsuleGeometry args={[0.06, 0.27, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.37, 0.045]} material={workerMats.boots} castShadow>
            <boxGeometry args={[0.11, 0.095, 0.22]} />
          </mesh>
        </group>
      </group>
    </group>
  );

  return (
    <>
      {/* World-space subtle pulsing target ring directly on the active fastener/beam contact point! */}
      <mesh
        ref={contactRingRef}
        geometry={SHARED_CONTACT_RING_GEOM}
        material={TOOL_MATS.contactRing}
        visible={false}
      />
      <group ref={rootRef} scale={[scale, scale, scale]} name={`worker-${assignment.id}`}>
      {customGlbUrl ? (
        <GlbWorkerModel
          url={customGlbUrl}
          trade={assignment.trade}
          isWalking={hudState.walking}
          isKneeling={!hudState.walking && hudState.activePose === 'kneel'}
          isCarrying={hudState.carrying !== 'none'}
          isPaused={hudState.pausedOrDone}
          toolNode={
            hudState.carrying === 'none' && !hudState.placing ? (
              <HandheldTool action={hudState.activeAction} activeSpin={!hudState.walking && !hudState.pausedOrDone} />
            ) : null
          }
          carriedNode={
            hudState.carrying !== 'none' ? <CarriedMaterialProp type={hudState.carrying} /> : null
          }
          fallback={proceduralBody}
        />
      ) : (
        proceduralBody
      )}

      {/* Multi-Particle 3D Physics Work Sparks / Sawdust / Droplets (ONLY emits at exact joint contact point during Beat 3!) */}
      <WorkParticles3D
        action={hudState.activeAction}
        active={!hudState.walking && !hudState.placing && !hudState.pausedOrDone && hudState.carrying === 'none'}
        pose={hudState.activePose}
        contactLocalRef={contactLocalRef}
      />

      {/* Iconic Spinning Translucent Sims Plumbob above the Lead Worker! (pooled geometry + material!) */}
      {assignment.isLead && (
        <mesh
          ref={plumbobRef}
          position={[0, 1.98, 0]}
          scale={[0.11, 0.22, 0.11]}
          geometry={SHARED_PLUMBOB_GEOM}
          material={TOOL_MATS.plumbob}
        />
      )}

      {/* Sims-Style Floating "+1 ✓" Completion Pop Badge */}
      {showBubbles && hudState.popText && (
        <Html position={[0, 2.65, 0]} center zIndexRange={[11, 0]}>
          <div className="pointer-events-none animate-bounce whitespace-nowrap rounded-full border border-emerald-400 bg-emerald-500 px-2 py-0.5 font-mono text-[10px] font-extrabold text-slate-950 shadow-lg">
            {hudState.popText}
          </div>
        </Html>
      )}

      {/* Sims-Style Floating Activity & Live Progress Bubble (zIndex below top UI toolbar!) */}
      {showBubbles && (
        <Html position={[0, assignment.isLead ? 2.48 : 2.04, 0]} center zIndexRange={[9, 0]}>
          <div className="pointer-events-none flex min-w-[175px] max-w-[248px] flex-col gap-1 rounded-xl border border-slate-600/80 bg-slate-950/92 px-2.5 py-1.5 shadow-xl backdrop-blur">
            <div className="flex items-center justify-between gap-2">
              <span className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase ${style.badgeBg}`}>
                {style.label}
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-300">
                {assignment.name}
              </span>
            </div>
            <div className="truncate text-[10px] font-medium text-slate-100">
              {hudState.pausedOrDone
                ? hudState.liveTaskOverride
                : hudState.liveTaskOverride ||
                  (hudState.walking
                    ? 'Går til neste punkt...'
                    : assignment.tasks[hudState.taskIdx] || assignment.tasks[0])}
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${hudState.walking ? 100 : Math.max(8, hudState.pct)}%`,
                  backgroundColor: hudState.walking ? '#38bdf8' : style.accentColor,
                }}
              />
            </div>
          </div>
        </Html>
      )}
      </group>

      {/* Stationary World-Space Aluminum Carpenter Work Trestle (Arbeidsbukk) parked solidly on floor at seg.standPos — NEVER rides around with the worker! */}
      <group ref={trestleRef} name="carpenter-work-trestle" visible={false}>
        {hudState.trestleHeight > 0.3 && (
          <>
            <mesh position={[0, hudState.trestleHeight - 0.025, 0]} material={TOOL_MATS.trestleDeck} castShadow receiveShadow>
              <boxGeometry args={[0.92, 0.05, 0.44]} />
            </mesh>
            <mesh position={[0, hudState.trestleHeight - 0.025, 0.224]} material={TOOL_MATS.trestleStripe}>
              <boxGeometry args={[0.92, 0.036, 0.01]} />
            </mesh>
            {[
              [-0.42, -0.18],
              [0.42, -0.18],
              [-0.42, 0.18],
              [0.42, 0.18],
            ].map(([lx, lz], i) => (
              <mesh key={i} position={[lx, hudState.trestleHeight / 2 - 0.02, lz]} material={TOOL_MATS.trestleLeg} castShadow>
                <boxGeometry args={[0.035, hudState.trestleHeight, 0.035]} />
              </mesh>
            ))}
          </>
        )}
      </group>
    </>
  );
});
