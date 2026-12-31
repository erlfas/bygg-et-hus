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
  GlbCarryAnimMode,
  GlbWorkerModel,
  loadCustomWorkerManifest,
  resolveCustomModelUrl,
} from './GlbWorkerModel';
import { liveBuildSync } from './constructionSync';
import { HOUSE_STEP_MICRO_PHASES } from '../../data/stepMicroPhases';
import {
  CARRY_PHYSICS,
  EMPTY_STRIDE_LEN_M,
  EMPTY_WALK_SPEED_MPS,
  PICKUP_HOIST_DURATION_SEC,
  getTrestleBaseY,
  resolveDepotPickupPos,
  resolveDepotStackTargetPos,
  shouldReuseCarriedPack,
} from '../../data/materialDepots';
import {
  CarryTransferKinematicsState,
  CarryTransferPhase,
  createNeutralCarryTransferState,
  evaluateCarryTransferKinematics,
  evaluateCraftWorkKinematics,
} from './carryBiomechanics';
import { getSegmentRealDurationSec } from './stepPacingEngine';
import {
  CarriedMaterialType,
  DynamicWorkerPose,
  getHouseWorkerBuildTrack,
} from '../../data/workerBuildTracks';
import {
  advanceAndResolveWorkerCollisions,
  clampOutOfWalls,
  computePolylineLength3D,
  computeWallSafePath,
  samplePolyline3D,
  WorkerCollisionBody,
} from './workerNavigation';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';

// Shared module-level materials for carried 3D props & tools (zero material recompiles on tool/carry switch!)
const CARRY_MATS = {
  timber: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#d8a665', roughness: 0.78 }), SSS_PRESETS.softwoodTimber),
  beam: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#c99552', roughness: 0.76 }), SSS_PRESETS.softwoodTimber),
  batten: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#dfb072', roughness: 0.76 }), SSS_PRESETS.softwoodTimber),
  metal: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 }),
  bolt: new THREE.MeshStandardMaterial({ color: '#eef2f6', metalness: 0.94, roughness: 0.18 }),
  pipe: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }), SSS_PRESETS.pexPipe),
  rebar: new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.85, roughness: 0.32 }),
  insulation: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#e5be43', roughness: 0.95 }), SSS_PRESETS.mineralWool),
  board: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78 }),
  oak: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#c29156', roughness: 0.5 }), SSS_PRESETS.softwoodTimber),
  frame: new THREE.MeshStandardMaterial({ color: '#1e2530', roughness: 0.35, metalness: 0.4 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#bae6fd', transparent: true, opacity: 0.45, roughness: 0.08 }),
  tile: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.32 }), SSS_PRESETS.porcelainGlaze),
  concreteBlock: new THREE.MeshStandardMaterial({ color: '#9ca3af', roughness: 0.88 }),
  eps: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.92 }), SSS_PRESETS.epsFoam),
  roofTile: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 }),
  cladding: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#c88e52', roughness: 0.78 }), SSS_PRESETS.softwoodTimber),
  gypsum: new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.88 }),
  membrane: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.42 }), SSS_PRESETS.polymerMembrane),
  parquet: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: '#c89658', roughness: 0.45 }), SSS_PRESETS.softwoodTimber),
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
 * Canonical origin-centered 3D construction material prop (elongated items aligned along local Z)
 * positioned & rotated in worker-root space at 60 FPS by `evaluateCarryTransferKinematics`.
 */
const CarriedMaterialProp: React.FC<{ type: CarriedMaterialType }> = ({ type }) => {
  switch (type) {
    case 'timber':
      return (
        <mesh material={CARRY_MATS.timber} castShadow>
          <boxGeometry args={[0.052, 0.128, 1.44]} />
        </mesh>
      );
    case 'beam':
      return (
        <mesh material={CARRY_MATS.beam} castShadow>
          <boxGeometry args={[0.068, 0.165, 1.68]} />
        </mesh>
      );
    case 'batten':
      return (
        <group>
          <mesh position={[-0.02, -0.012, 0]} material={CARRY_MATS.batten} castShadow>
            <boxGeometry args={[0.032, 0.044, 1.38]} />
          </mesh>
          <mesh position={[0.016, -0.008, 0]} material={CARRY_MATS.timber} castShadow>
            <boxGeometry args={[0.032, 0.044, 1.38]} />
          </mesh>
          <mesh position={[0, 0.018, 0]} material={CARRY_MATS.batten} castShadow>
            <boxGeometry args={[0.032, 0.044, 1.38]} />
          </mesh>
        </group>
      );
    case 'bolt':
      return (
        <group>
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
        <mesh rotation={[Math.PI / 2, 0, 0]} material={CARRY_MATS.pipe} castShadow>
          <cylinderGeometry args={[0.028, 0.028, 1.35, 10]} />
        </mesh>
      );
    case 'rebar':
      return (
        <group>
          <mesh position={[-0.012, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={CARRY_MATS.rebar} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 1.48, 8]} />
          </mesh>
          <mesh position={[0.012, 0, 0]} rotation={[Math.PI / 2, 0, 0]} material={CARRY_MATS.rebar} castShadow>
            <cylinderGeometry args={[0.012, 0.012, 1.48, 8]} />
          </mesh>
        </group>
      );
    case 'insulation':
      return (
        <mesh material={CARRY_MATS.insulation} castShadow>
          <boxGeometry args={[0.56, 0.42, 0.18]} />
        </mesh>
      );
    case 'board':
      return (
        <mesh material={CARRY_MATS.board} castShadow>
          <boxGeometry args={[0.64, 0.46, 0.03]} />
        </mesh>
      );
    case 'tread':
      return (
        <mesh material={CARRY_MATS.oak} castShadow>
          <boxGeometry args={[0.68, 0.042, 0.24]} />
        </mesh>
      );
    case 'window':
      return (
        <group>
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
        <mesh material={CARRY_MATS.tile} castShadow>
          <boxGeometry args={[0.4, 0.025, 0.4]} />
        </mesh>
      );
    case 'block':
      return (
        <group>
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
        <mesh material={CARRY_MATS.roofTile} castShadow>
          <boxGeometry args={[0.36, 0.04, 0.42]} />
        </mesh>
      );
    case 'cladding':
      return (
        <group>
          <mesh position={[0, -0.011, 0]} material={CARRY_MATS.cladding} castShadow>
            <boxGeometry args={[0.135, 0.022, 1.42]} />
          </mesh>
          <mesh position={[0, 0.011, 0]} material={CARRY_MATS.cladding} castShadow>
            <boxGeometry args={[0.135, 0.022, 1.42]} />
          </mesh>
        </group>
      );
    case 'gypsum':
      return (
        <mesh material={CARRY_MATS.gypsum} castShadow>
          <boxGeometry args={[0.68, 0.52, 0.018]} />
        </mesh>
      );
    case 'membrane':
      return (
        <mesh rotation={[Math.PI / 2, 0, 0]} material={CARRY_MATS.membrane} castShadow>
          <cylinderGeometry args={[0.078, 0.078, 0.9, 14]} />
        </mesh>
      );
    case 'parquet':
      return (
        <group>
          <mesh position={[0, -0.017, 0]} material={CARRY_MATS.parquet} castShadow>
            <boxGeometry args={[0.145, 0.015, 1.16]} />
          </mesh>
          <mesh position={[0, 0, 0]} material={CARRY_MATS.oak} castShadow>
            <boxGeometry args={[0.145, 0.015, 1.16]} />
          </mesh>
          <mesh position={[0, 0.017, 0]} material={CARRY_MATS.parquet} castShadow>
            <boxGeometry args={[0.145, 0.015, 1.16]} />
          </mesh>
        </group>
      );
    case 'eps':
      return (
        <mesh material={CARRY_MATS.eps} castShadow>
          <boxGeometry args={[0.76, 0.56, 0.1]} />
        </mesh>
      );
    case 'screw':
      return (
        <group>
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

function getGlbCarryAnimMode(carry: CarriedMaterialType): GlbCarryAnimMode {
  if (carry === 'none') return 'none';
  const prof = CARRY_PHYSICS[carry];
  if (prof.shoulderCarry) return 'shoulder';
  if (prof.loadClass === 'heavy') return 'heavy';
  if (prof.loadClass === 'medium') return 'medium';
  if (prof.oneHanded) return 'light_onehand';
  return 'light_bulk';
}

/**
 * Gentle 8% trapezoid ramp-in/out progression (peak derivative = 1.09 instead of smoothstep's 1.50!)
 * so workers walk at a steady, natural human pace without surging in the middle of the path.
 */
function steadyWalkEase(u: number): number {
  const x = Math.max(0, Math.min(1, u));
  const r = 0.08;
  const vMax = 1 / (1 - r);
  if (x < r) return 0.5 * (vMax / r) * x * x;
  if (x > 1 - r) {
    const d = 1 - x;
    return 1 - 0.5 * (vMax / r) * d * d;
  }
  return 0.5 * vMax * r + vMax * (x - r);
}

/**
 * High-detail handheld 3D tool attached to the worker's right hand (with spinning drill chuck!).
 * When `glbGrip` is true, `(0, 0, 0)` is the exact closed palm center of `Glove_R` on `worker_rigged.glb`
 * with `+Y` emerging out the thumb top of the fist and `+Z` pointing forward out the knuckles.
 */
const HandheldTool: React.FC<{ action: WorkerAction; activeSpin?: boolean; glbGrip?: boolean }> = ({
  action,
  activeSpin = false,
  glbGrip = false,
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
        <group
          position={glbGrip ? [0, 0, 0.01] : [0, -0.02, 0.09]}
          rotation={[glbGrip ? 0.06 : 0.15, 0, 0]}
        >
          <mesh position={[0, 0.072, 0.03]} material={TOOL_MATS.drillYellow} castShadow>
            <boxGeometry args={[0.054, 0.066, 0.16]} />
          </mesh>
          <mesh position={[0, 0.072, -0.04]} material={TOOL_MATS.darkBody}>
            <boxGeometry args={[0.057, 0.07, 0.03]} />
          </mesh>
          <mesh position={[0, 0.0, 0]} material={TOOL_MATS.gripSlate}>
            <boxGeometry args={[0.038, 0.11, 0.042]} />
          </mesh>
          <mesh position={[0, -0.068, 0.015]} material={TOOL_MATS.darkBody}>
            <boxGeometry args={[0.066, 0.042, 0.096]} />
          </mesh>
          <mesh ref={bitRef} position={[0, 0.072, 0.15]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.chrome}>
            <cylinderGeometry args={[0.011, 0.014, 0.11, 6]} />
          </mesh>
        </group>
      );
    case 'hammer':
      return (
        <group
          position={glbGrip ? [0, 0, 0] : [0, 0.02, 0.11]}
          rotation={[glbGrip ? 0.08 : 0.28, 0, 0]}
        >
          {/* Ergonomic vulcanized rubber grip centered dead-on inside the closed gloved fist (y = 0) + flared anti-slip pommel */}
          <mesh position={[0, -0.004, 0]} material={TOOL_MATS.gripSlate} castShadow>
            <cylinderGeometry args={[0.0155, 0.0175, 0.136, 10]} />
          </mesh>
          <mesh position={[0, -0.072, 0]} material={TOOL_MATS.darkBody}>
            <cylinderGeometry args={[0.019, 0.021, 0.016, 10]} />
          </mesh>
          {/* Tapered hickory/ash shaft rising out the THUMB TOP (+Y) of the fist for full leverage */}
          <mesh position={[0, 0.165, 0]} material={TOOL_MATS.hammerWood} castShadow>
            <cylinderGeometry args={[0.0125, 0.015, 0.22, 10]} />
          </mesh>
          {/* Forged steel eye block, FORWARD (+Z) octagonal striking neck & flat poll, and BACKWARD (-Z) curved split V-claw! */}
          <mesh position={[0, 0.276, 0]} material={TOOL_MATS.steelHead} castShadow>
            <boxGeometry args={[0.026, 0.036, 0.046]} />
          </mesh>
          <mesh position={[0, 0.276, 0.036]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.steelHead} castShadow>
            <cylinderGeometry args={[0.0135, 0.017, 0.032, 10]} />
          </mesh>
          <mesh position={[0, 0.276, 0.058]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.steelHead} castShadow>
            <cylinderGeometry args={[0.021, 0.019, 0.022, 12]} />
          </mesh>
          <mesh position={[0, 0.276, -0.035]} rotation={[-0.24, 0, 0]} material={TOOL_MATS.steelHead} castShadow>
            <boxGeometry args={[0.025, 0.015, 0.036]} />
          </mesh>
          <mesh position={[-0.007, 0.264, -0.063]} rotation={[-0.64, 0, 0]} material={TOOL_MATS.steelHead} castShadow>
            <boxGeometry args={[0.0085, 0.009, 0.038]} />
          </mesh>
          <mesh position={[0.007, 0.264, -0.063]} rotation={[-0.64, 0, 0]} material={TOOL_MATS.steelHead} castShadow>
            <boxGeometry args={[0.0085, 0.009, 0.038]} />
          </mesh>
        </group>
      );
    case 'pipe':
      return (
        <group
          position={glbGrip ? [0, 0, 0.005] : [0, 0, 0.11]}
          rotation={[glbGrip ? 0.16 : 0.28, 0, 0]}
        >
          <mesh
            position={glbGrip ? [0, 0.09, 0] : [0, 0.04, 0.08]}
            rotation={glbGrip ? [0, 0, 0] : [Math.PI / 2, 0, 0]}
            material={TOOL_MATS.pipeRed}
          >
            <boxGeometry args={[0.026, 0.3, 0.038]} />
          </mesh>
          <mesh position={glbGrip ? [0, 0.23, 0.028] : [0, 0.05, 0.25]} material={TOOL_MATS.wrenchSteel}>
            <boxGeometry args={[0.038, 0.085, 0.065]} />
          </mesh>
        </group>
      );
    case 'trowel':
      return (
        <group position={glbGrip ? [0, 0, 0.01] : [0, -0.02, 0.13]}>
          <mesh
            position={glbGrip ? [0, 0, 0.02] : [0, 0.03, 0]}
            rotation={glbGrip ? [Math.PI / 2, 0, 0] : [0, 0, 0]}
            material={TOOL_MATS.gripSlate}
          >
            <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
          </mesh>
          <mesh position={glbGrip ? [0, -0.022, 0.05] : [0, 0.01, 0.05]} material={TOOL_MATS.steelHead}>
            <cylinderGeometry args={[0.006, 0.006, 0.045, 8]} />
          </mesh>
          <mesh position={glbGrip ? [0, -0.044, 0.08] : [0, -0.01, 0.1]} material={TOOL_MATS.chrome}>
            <boxGeometry args={[0.13, 0.007, 0.24]} />
          </mesh>
        </group>
      );
    case 'roller':
      return (
        <group
          position={glbGrip ? [0, 0, 0.01] : [0, -0.02, 0.1]}
          rotation={[glbGrip ? 0.06 : 0.18, 0, 0]}
        >
          {/* Compact handheld paint/membrane roller grip centered inside palm & short wire shank */}
          <mesh position={[0, 0, 0.01]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.gripSlate}>
            <cylinderGeometry args={[0.015, 0.015, 0.115, 8]} />
          </mesh>
          <mesh position={[0, 0, 0.125]} rotation={[Math.PI / 2, 0, 0]} material={TOOL_MATS.steelHead}>
            <cylinderGeometry args={[0.0075, 0.0075, 0.15, 8]} />
          </mesh>
          <mesh position={[0, 0, 0.21]} rotation={[0, 0, Math.PI / 2]} material={TOOL_MATS.rollerBlue}>
            <cylinderGeometry args={[0.032, 0.032, 0.18, 14]} />
          </mesh>
        </group>
      );
    case 'measure':
      return (
        <group
          position={glbGrip ? [0, 0.02, 0.02] : [0, 0, 0.11]}
          rotation={[glbGrip ? -0.22 : -0.35, 0, 0]}
        >
          <mesh material={TOOL_MATS.measureYellow}>
            <boxGeometry args={[0.088, 0.148, 0.036]} />
          </mesh>
          <mesh position={[0, 0.03, glbGrip ? -0.02 : 0.02]} material={TOOL_MATS.screenCyan}>
            <boxGeometry args={[0.066, 0.052, 0.006]} />
          </mesh>
        </group>
      );
    case 'pour':
      return (
        <group
          position={glbGrip ? [0, -0.06, 0.05] : [0, -0.1, 0.14]}
          rotation={[glbGrip ? 2.25 : 3.28, 0, 0]}
        >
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
          {/* Pouring water stream flowing cleanly DOWNWARD onto the floor tiles */}
          <mesh position={[0, 0.24, 0.16]} rotation={[0.92, 0, 0]} material={TOOL_MATS.liquid}>
            <cylinderGeometry args={[0.028, 0.014, 0.34, 10]} />
          </mesh>
        </group>
      );
    default:
      return (
        <group
          position={glbGrip ? [0, 0.03, 0.025] : [0, 0.02, 0.13]}
          rotation={[-0.45, 0, 0]}
        >
          <mesh material={TOOL_MATS.gripSlate}>
            <boxGeometry args={[0.18, 0.24, 0.018]} />
          </mesh>
          <mesh position={[0, 0, glbGrip ? -0.012 : 0.012]} material={TOOL_MATS.tabletGlow}>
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

// Subtle soft radial boot-sole contact ambient-occlusion texture (keeps workers grounded even inside roof/wall shade!)
const BOOT_AO_GEOM = new THREE.PlaneGeometry(0.64, 0.64);
const BOOT_AO_MAT = (() => {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x - half) / half, (y - half) / half);
      const a = r >= 1 ? 0 : Math.round(Math.pow(1 - r * r, 2.2) * 84);
      const idx = (y * size + x) * 4;
      data[idx] = 6;
      data[idx + 1] = 10;
      data[idx + 2] = 18;
      data[idx + 3] = a;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
})();

// Zero-GC pre-allocated scratch vectors reused across 60 FPS useFrame loops!
const _vPrev = new THREE.Vector3();
const _vNext = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vGoal = new THREE.Vector3();
const _vDelta = new THREE.Vector3();

// Global live coupled collision bodies so NO two workers EVER walk through each other or any wall!
const LIVE_WORKER_BODIES = new Map<string, WorkerCollisionBody>();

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
  const walkCadenceRef = useRef<number>(1);
  const crouchRef = useRef<number>(0);
  const craftClockRef = useRef<number>(indexOffset * 1.7);
  const carryTransferRef = useRef<CarryTransferKinematicsState>(createNeutralCarryTransferState());
  const proceduralCarryHolderRef = useRef<THREE.Group | null>(null);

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
    prevFramePos: new THREE.Vector3(
      ...(houseTrack[0]?.standPos ?? assignment.waypoints[0] ?? [0, 0, 0])
    ),
    gaitPhase: indexOffset * 1.4,
    yaw: 0,
    lastProgressUi: 0,
    popTimer: 0,
  });

  const workerRegistryKey = `${assignment.id}-${indexOffset}`;
  const collisionBodyRef = useRef<WorkerCollisionBody | null>(null);
  if (!collisionBodyRef.current) {
    const initPos = new THREE.Vector3(
      ...(houseTrack[0]?.standPos ?? assignment.waypoints[0] ?? [0, 0, 0])
    );
    clampOutOfWalls(initPos, houseStep ?? 0);
    collisionBodyRef.current = {
      key: workerRegistryKey,
      indexOffset,
      step: houseStep ?? 0,
      desiredPos: initPos.clone(),
      pos: initPos.clone(),
      prevSafePos: initPos.clone(),
      fwdX: 0,
      fwdZ: 1,
      dodgeX: 0,
      dodgeZ: 0,
      isWalking: false,
      onSyncVisualPos: (resolved) => {
        wpState.current.pos.copy(resolved);
        if (rootRef.current) {
          rootRef.current.position.copy(resolved);
        }
      },
    };
  }

  useEffect(() => {
    const body = collisionBodyRef.current!;
    body.key = workerRegistryKey;
    body.indexOffset = indexOffset;
    body.step = houseStep ?? 0;
    body.onSyncVisualPos = (resolved) => {
      wpState.current.pos.copy(resolved);
      if (rootRef.current) {
        rootRef.current.position.copy(resolved);
      }
    };
    LIVE_WORKER_BODIES.set(workerRegistryKey, body);
    return () => {
      LIVE_WORKER_BODIES.delete(workerRegistryKey);
    };
  }, [workerRegistryKey, indexOffset, houseStep]);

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
      prevFramePos: new THREE.Vector3(...start),
      gaitPhase: indexOffset * 1.4,
      yaw: 0,
      lastProgressUi: 0,
      popTimer: 0,
    };
    if (assignment.isLead) {
      liveBuildSync.installedCount = 0;
      liveBuildSync.activePieceProgress = 0;
    }
    const body = collisionBodyRef.current;
    if (body) {
      body.step = houseStep ?? 0;
      body.desiredPos.copy(wpState.current.pos);
      clampOutOfWalls(body.desiredPos, body.step);
      body.pos.copy(body.desiredPos);
      body.prevSafePos.copy(body.desiredPos);
      body.dodgeX = 0;
      body.dodgeZ = 0;
      wpState.current.pos.copy(body.pos);
      wpState.current.prevFramePos.copy(body.pos);
    }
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

      let targetYaw = st.yaw;
      let isFetching = false;
      let isPickingUp = false;
      let targetCrouch = 0;
      let transferPhase: CarryTransferPhase = 'none';
      let transferProgress = 0;
      let stackRelY = 0.34;
      let putdownTargetRelY = 0.24;

      // Never fly diagonally through mid-air when changing floors, trestles, or scaffolding decks,
      // and NEVER cut straight through interior or exterior walls!
      const activeStep = houseStep ?? 1;
      const trestleBaseY = getTrestleBaseY(seg.standPos);
      const prevTrestleBaseY = getTrestleBaseY(prevSeg.standPos);
      const isTrestleSeg = trestleBaseY !== null;
      const prevIsTrestle = prevTrestleBaseY !== null;
      const floorStartPos: [number, number, number] =
        prevTrestleBaseY !== null
          ? [prevSeg.standPos[0], prevTrestleBaseY, prevSeg.standPos[2]]
          : prevSeg.standPos;
      const floorEndPos: [number, number, number] =
        trestleBaseY !== null
          ? [seg.standPos[0], trestleBaseY, seg.standPos[2]]
          : seg.standPos;
      const travelDist = Math.hypot(
        floorEndPos[0] - floorStartPos[0],
        floorEndPos[1] - floorStartPos[1],
        floorEndPos[2] - floorStartPos[2]
      );
      // Compare true floor levels (so stepping onto a 1st- or 2nd-floor trestle STILL fetches from the material pile!)
      const isElevationChange = Math.abs(floorEndPos[1] - floorStartPos[1]) > 0.65;
      const segDurSec = getSegmentRealDurationSec(activeStep, seg.start, seg.end);
      const reusePack = shouldReuseCarriedPack(seg.carry, prevSeg.carry, travelDist, segIdx);
      let activeTrestleSeg = seg;
      let activeTrestleBaseY = trestleBaseY;

      if (seg.carry !== 'none' && !isElevationChange && !reusePack) {
        const pickupPos = resolveDepotPickupPos(activeStep, seg.carry, floorEndPos, indexOffset);
        const depotStackPos = resolveDepotStackTargetPos(activeStep, seg.carry, pickupPos);
        stackRelY = THREE.MathUtils.clamp((depotStackPos[1] - pickupPos[1]) / scale, 0.24, 0.56);
        const carryProf = CARRY_PHYSICS[seg.carry];
        const fetchPath = computeWallSafePath(floorStartPos, pickupPos, activeStep);
        const carryPath = computeWallSafePath(pickupPos, floorEndPos, activeStep);
        const distFetch = computePolylineLength3D(fetchPath);
        const distCarry = computePolylineLength3D(carryPath);
        const skipBeat0 = distFetch <= 0.35;

        const tFetchSec = skipBeat0 ? 0 : distFetch / EMPTY_WALK_SPEED_MPS;
        const tPickupSec = PICKUP_HOIST_DURATION_SEC;
        const tCarrySec = distCarry / carryProf.walkSpeedMps;
        const tTotalPreArrivalSec = tFetchSec + tPickupSec + tCarrySec;
        const walkEnd = 0.44;
        const preArrivalSpan = Math.min(walkEnd, Math.max(0.08, tTotalPreArrivalSec / segDurSec));
        const walkStart = Math.max(0, walkEnd - preArrivalSpan);
        const fetchSpan =
          skipBeat0 || tTotalPreArrivalSec < 0.01 ? 0 : preArrivalSpan * (tFetchSec / tTotalPreArrivalSec);
        const pickupSpan =
          tTotalPreArrivalSec < 0.01 ? 0.04 : preArrivalSpan * (tPickupSec / tTotalPreArrivalSec);
        const fetchEnd = walkStart + fetchSpan;
        const pickupEnd = Math.min(walkEnd - 0.015, fetchEnd + pickupSpan);
        const putdownEnd = 0.56;
        const placeEnd = 0.58;

        if (!isStepFinished && localT < walkStart) {
          // Co-worker has a longer walk on this slice: finish checking/fastening previous joint until walkStart!
          isWalking = false;
          _vTarget.copy(_vPrev);
          activeTrestleSeg = prevSeg;
          activeTrestleBaseY = prevTrestleBaseY;
          const refWork = segIdx > 0 ? prevSeg.workPos : seg.workPos;
          const lookDx = refWork[0] - _vPrev.x;
          const lookDz = refWork[2] - _vPrev.z;
          if (Math.hypot(lookDx, lookDz) > 0.03) {
            targetYaw = Math.atan2(lookDx, lookDz);
          }
          currentPose = segIdx > 0 ? prevSeg.pose : 'stand';
          currentAction = segIdx > 0 ? prevSeg.action : 'measure';
          currentCarry = 'none';
        } else if (!isStepFinished && !skipBeat0 && localT < fetchEnd) {
          // Beat 0: walk empty-handed at ~1.42 m/s out through doorway & down site ramp to the unloaded material pile!
          isWalking = true;
          isFetching = true;
          const walkFrac = Math.min(1, (localT - walkStart) / Math.max(0.005, fetchSpan));
          const pathYaw = samplePolyline3D(fetchPath, steadyWalkEase(walkFrac), _vTarget);
          if (prevIsTrestle && prevTrestleBaseY !== null && walkFrac < 0.14) {
            const stepDown = walkFrac / 0.14;
            _vTarget.y = prevTrestleBaseY + (prevSeg.standPos[1] - prevTrestleBaseY) * (1 - stepDown);
            activeTrestleSeg = prevSeg;
            activeTrestleBaseY = prevTrestleBaseY;
          }
          if (pathYaw !== null) {
            targetYaw = pathYaw;
          }
          currentPose = 'stand';
          currentAction = seg.action;
          currentCarry = 'none';
        } else if (!isStepFinished && localT < pickupEnd) {
          // Beat 1A: stand stationary facing the 3D material pile, bend knees & spine, grasp material with both hands,
          // lift smoothly through chest height, and hoist/seat onto the right shoulder!
          isWalking = false;
          isPickingUp = true;
          _vTarget.set(pickupPos[0], pickupPos[1], pickupPos[2]);
          const lookDx = depotStackPos[0] - pickupPos[0];
          const lookDz = depotStackPos[2] - pickupPos[2];
          if (Math.hypot(lookDx, lookDz) > 0.03) {
            targetYaw = Math.atan2(lookDx, lookDz);
          }
          transferPhase = 'pickup';
          transferProgress = THREE.MathUtils.clamp(
            (localT - fetchEnd) / Math.max(0.004, pickupEnd - fetchEnd),
            0,
            1
          );
          targetCrouch = Math.sin(Math.min(1, transferProgress / 0.56) * Math.PI) * 0.85;
          currentPose = 'stand';
          currentAction = seg.action;
          currentCarry = seg.carry;
        } else if (!isStepFinished && localT < walkEnd) {
          // Beat 1B: walk along carryPath at load-specific speed with plank held solidly on right shoulder (or 2-hand cradle)!
          isWalking = true;
          const carrySpan = Math.max(0.006, walkEnd - pickupEnd);
          const walkFrac = Math.min(1, Math.max(0, (localT - pickupEnd) / carrySpan));
          const pathYaw = samplePolyline3D(carryPath, steadyWalkEase(walkFrac), _vTarget);
          if (isTrestleSeg && trestleBaseY !== null) {
            _vTarget.y =
              walkFrac > 0.86
                ? trestleBaseY + (seg.standPos[1] - trestleBaseY) * ((walkFrac - 0.86) / 0.14)
                : _vTarget.y;
          }
          if (pathYaw !== null) {
            targetYaw = pathYaw;
          }
          transferPhase = 'carryWalk';
          transferProgress = walkFrac;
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
          if (!isStepFinished && localT < putdownEnd) {
            // Beat 2: bring both hands onto shouldered plank, lift off right shoulder, and squat/lower into exact target slot!
            isPlacing = true;
            currentCarry = seg.carry;
            transferPhase = 'putdown';
            transferProgress = THREE.MathUtils.clamp(
              (localT - walkEnd) / Math.max(0.005, putdownEnd - walkEnd),
              0,
              1
            );
            putdownTargetRelY = THREE.MathUtils.clamp((seg.workPos[1] - _vNext.y) / scale, 0.04, 1.65);
            targetCrouch = putdownTargetRelY < 0.55 ? Math.sin(transferProgress * Math.PI) * 0.8 : 0.15;
          } else if (!isStepFinished && localT < placeEnd) {
            isPlacing = true;
            currentCarry = 'none';
          } else {
            isPlacing = false;
            currentCarry = 'none';
          }
        }
      } else {
        const safeDirectPath = !isElevationChange && travelDist > 0.12
          ? computeWallSafePath(floorStartPos, floorEndPos, activeStep)
          : [floorStartPos, floorEndPos];
        const directLen = computePolylineLength3D(safeDirectPath);
        const directMoveEnd = Math.min(0.36, Math.max(0.05, directLen / EMPTY_WALK_SPEED_MPS / segDurSec));
        if (!isStepFinished && !isElevationChange && localT < directMoveEnd && directLen > 0.12) {
          isWalking = true;
          const walkFrac = Math.min(1, localT / directMoveEnd);
          const pathYaw = samplePolyline3D(safeDirectPath, steadyWalkEase(walkFrac), _vTarget);
          if (isTrestleSeg && trestleBaseY !== null) {
            _vTarget.y =
              walkFrac > 0.84
                ? trestleBaseY + (seg.standPos[1] - trestleBaseY) * ((walkFrac - 0.84) / 0.16)
                : trestleBaseY;
          }
          if (pathYaw !== null) {
            targetYaw = pathYaw;
          }
          currentPose = 'stand';
          currentAction = seg.action;
          currentCarry = reusePack ? seg.carry : 'none';
          if (reusePack && seg.carry !== 'none') {
            transferPhase = 'carryWalk';
            transferProgress = walkFrac;
          }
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
          if (seg.carry !== 'none' && !isStepFinished && localT < 0.55) {
            isPlacing = true;
            currentCarry = seg.carry;
            transferPhase = 'putdown';
            transferProgress = THREE.MathUtils.clamp(
              (localT - directMoveEnd) / Math.max(0.04, 0.55 - directMoveEnd),
              0,
              1
            );
            putdownTargetRelY = THREE.MathUtils.clamp((seg.workPos[1] - _vNext.y) / scale, 0.04, 1.65);
          } else {
            isPlacing = false;
            currentCarry = 'none';
          }
        }
      }
      crouchRef.current = targetCrouch;
      carryTransferRef.current = evaluateCarryTransferKinematics({
        carry: currentCarry,
        phase: transferPhase,
        phaseProgress: transferProgress,
        gaitPhase: st.gaitPhase,
        isWalking: isWalking && !isPaused,
        stackRelY,
        targetRelY: putdownTargetRelY,
      });

      // Park the aluminum carpenter work trestle STATIONARY on the floor (Y = 0 or Y = 2.80) at activeTrestleSeg.standPos!
      const showTrestle = activeTrestleBaseY !== null;
      if (trestleRef.current) {
        trestleRef.current.visible = showTrestle;
        if (showTrestle && activeTrestleBaseY !== null) {
          trestleRef.current.position.set(
            activeTrestleSeg.standPos[0],
            activeTrestleBaseY,
            activeTrestleSeg.standPos[2]
          );
          const tdx = activeTrestleSeg.workPos[0] - activeTrestleSeg.standPos[0];
          const tdz = activeTrestleSeg.workPos[2] - activeTrestleSeg.standPos[2];
          trestleRef.current.rotation.y = Math.hypot(tdx, tdz) > 0.03 ? Math.atan2(tdx, tdz) : 0;
        }
      }

      // Feed desired wall-safe target & travel heading into the coupled multi-worker + wall PBD solver!
      const body = collisionBodyRef.current!;
      body.step = activeStep;
      body.desiredPos.copy(_vTarget);
      body.isWalking = isWalking && !isIdle;
      body.fwdX = Math.sin(targetYaw);
      body.fwdZ = Math.cos(targetYaw);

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

      const carryInfo = CARRY_PHYSICS[currentCarry];
      const carryMsgPrefix = carryInfo.shoulderCarry
        ? carryInfo.loadClass === 'heavy'
          ? `Bærer på skulderen (${carryInfo.weightKg} kg)`
          : `Bærer på skulderen`
        : carryInfo.loadClass === 'heavy'
          ? `Bærer tungt (${carryInfo.weightKg} kg)`
          : carryInfo.loadClass === 'medium'
            ? `Bærer inn (${carryInfo.weightKg} kg)`
            : 'Bærer lett';

      const overrideMsg = isStepFinished
        ? '✓ Steg ferdig — klar for kontroll'
        : isPaused
        ? `⏸ Pauset · ${activePhase?.label ?? seg.label}`
        : isFetching
        ? `Henter fra materialhaug → ${seg.label}`
        : isPickingUp
        ? `${carryInfo.shoulderCarry ? 'Løfter opp på skulderen' : 'Løfter fra materialhaug'} → ${seg.label}`
        : isWalking && currentCarry !== 'none'
        ? `${carryMsgPrefix} → ${seg.label}`
        : isPlacing
        ? `${carryInfo.shoulderCarry ? 'Tar ned fra skulderen' : 'Setter på plass'} → ${seg.label}`
        : seg.label;
      const pct = isStepFinished ? 100 : Math.round(localT * 100);

      const trestleH =
        activeTrestleBaseY !== null
          ? Number((activeTrestleSeg.standPos[1] - activeTrestleBaseY).toFixed(2))
          : 0;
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
      carryTransferRef.current = createNeutralCarryTransferState();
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

    const body = collisionBodyRef.current!;
    if (!isHouseSynced) {
      body.step = houseStep ?? 0;
      body.desiredPos.copy(st.pos);
      body.isWalking = isWalking && !isIdle;
      body.fwdX = Math.sin(st.yaw);
      body.fwdZ = Math.cos(st.yaw);
    }

    // Solve coupled predictive keep-right steering + 8-pass PBD worker separation + CCD wall clamping across ALL workers!
    advanceAndResolveWorkerCollisions(body, LIVE_WORKER_BODIES.values(), dt);

    // Compute exact frame ground travel distance -> drives distance-locked leg cadence (zero foot-skating!)
    const moveDx = st.pos.x - st.prevFramePos.x;
    const moveDz = st.pos.z - st.prevFramePos.z;
    const frameDist = Math.hypot(moveDx, moveDz);
    st.prevFramePos.copy(st.pos);

    // Turn torso smoothly into lateral sidestep heading whenever dodging around a colleague!
    if (isWalking && !isIdle && frameDist > 0.004 && Math.hypot(body.dodgeX, body.dodgeZ) > 0.05) {
      const actualMoveYaw = Math.atan2(moveDx, moveDz);
      let mDiff = actualMoveYaw - st.yaw;
      while (mDiff > Math.PI) mDiff -= Math.PI * 2;
      while (mDiff < -Math.PI) mDiff += Math.PI * 2;
      st.yaw += mDiff * Math.min(1, dt * 9);
    }
    const activeCarryProf = CARRY_PHYSICS[currentCarry];
    const activeStrideLen = currentCarry !== 'none' ? activeCarryProf.strideLenM : EMPTY_STRIDE_LEN_M;
    if (isWalking && !isIdle && dt > 1e-4) {
      const worldVelocity = frameDist / dt;
      // 1 full 2-step clip cycle (~1.04 s) covers 2 * activeStrideLen meters
      walkCadenceRef.current = THREE.MathUtils.clamp(
        (worldVelocity * 1.04) / (2 * activeStrideLen),
        0.45,
        2.8
      );
      st.gaitPhase += (frameDist / activeStrideLen) * Math.PI;
    } else {
      walkCadenceRef.current = 1.0;
    }
    const gPhase = st.gaitPhase;
    const isHeavyCarry = isWalking && activeCarryProf.loadClass === 'heavy';
    const isLightOneHand = isWalking && currentCarry !== 'none' && Boolean(activeCarryProf.oneHanded);

    rootRef.current.position.copy(st.pos);
    rootRef.current.rotation.y = st.yaw;

    const isKneeling = !isIdle && !isWalking && currentPose === 'kneel';
    const isReaching = !isIdle && !isWalking && currentPose === 'reach';
    const isCarrying = !isIdle && currentCarry !== 'none';

    if (!isHouseSynced) {
      carryTransferRef.current = createNeutralCarryTransferState();
    } else if (carryTransferRef.current.phase === 'carryWalk' && carryTransferRef.current.carry !== 'none') {
      carryTransferRef.current = evaluateCarryTransferKinematics({
        carry: carryTransferRef.current.carry,
        phase: 'carryWalk',
        phaseProgress: 0.5,
        gaitPhase: gPhase,
        isWalking: isWalking && !isPaused,
      });
    }

    if (proceduralCarryHolderRef.current) {
      const ct = carryTransferRef.current;
      if (ct.propVisible && ct.carry !== 'none') {
        proceduralCarryHolderRef.current.visible = true;
        proceduralCarryHolderRef.current.position.set(ct.propPos[0], ct.propPos[1], ct.propPos[2]);
        proceduralCarryHolderRef.current.rotation.set(ct.propRot[0], ct.propRot[1], ct.propRot[2]);
      } else {
        proceduralCarryHolderRef.current.visible = false;
      }
    }
    if (!isIdle) {
      craftClockRef.current += dt;
    }

    let aimElev = 0; // + = up, - = down
    let horizDist = 0.45;
    let isLowFloorTarget = false;
    if (activeWorkTarget && !isWalking && !isStepFinished) {
      const dx = activeWorkTarget[0] - st.pos.x;
      const dz = activeWorkTarget[2] - st.pos.z;
      horizDist = Math.hypot(dx, dz);
      const targetRelY = (activeWorkTarget[1] - st.pos.y) / scale;
      const poseKneel = currentPose === 'kneel';
      isLowFloorTarget = poseKneel && targetRelY < 0.32;
      const shoulderY = st.pos.y + (isLowFloorTarget ? 0.68 : poseKneel ? 0.84 : 1.24) * scale;
      const dy = activeWorkTarget[1] - shoulderY;
      aimElev = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(0.18, horizDist)), -1.32, 1.15);

      if (!isIdle) {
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
    } else {
      contactLocalRef.current.set(0, 0, 0);
    }

    if (
      !isStepFinished &&
      !isWalking &&
      carryTransferRef.current.phase === 'none' &&
      carryTransferRef.current.carry === 'none'
    ) {
      const neutral = createNeutralCarryTransferState();
      neutral.joints = evaluateCraftWorkKinematics({
        action: currentAction,
        pose: currentPose,
        timeSec: craftClockRef.current,
        aimElev,
        horizDist,
        isLowFloorTarget,
      });
      carryTransferRef.current = neutral;
    }

    if (pelvisRef.current) {
      const crouchDrop = crouchRef.current * 0.2;
      const targetY = isLowFloorTarget
        ? 0.38
        : isKneeling
        ? 0.46
        : isHeavyCarry
        ? 0.735 - Math.abs(Math.sin(gPhase)) * 0.042 - crouchDrop
        : (0.84 + (isWalking ? Math.abs(Math.sin(gPhase)) * 0.036 : Math.sin(t * 2.2) * 0.008)) - crouchDrop;
      pelvisRef.current.position.y = THREE.MathUtils.lerp(pelvisRef.current.position.y, targetY, dt * 10);
    }

    if (torsoRef.current) {
      // Lean torso backward to counter-balance heavy front loads, or forward for low floor work!
      const leanFromAim =
        isLowFloorTarget
          ? 0.76
          : !isIdle && !isWalking && activeWorkTarget
          ? THREE.MathUtils.clamp(-aimElev * 0.32 + Math.max(0, horizDist - 0.4) * 0.35, -0.18, 0.56)
          : isKneeling
          ? 0.42
          : isReaching
          ? -0.14
          : isHeavyCarry
          ? -0.15 + crouchRef.current * 0.32
          : isWalking
          ? 0.06
          : 0.12;
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, leanFromAim, dt * 10);
      torsoRef.current.rotation.y = isWalking
        ? Math.sin(gPhase) * (isHeavyCarry ? 0.09 : 0.05)
        : !isPlacing && (currentAction === 'trowel' || currentAction === 'roller')
        ? Math.sin(t * 4.2) * 0.14
        : 0;
      torsoRef.current.rotation.z = isHeavyCarry ? Math.sin(gPhase) * 0.085 : 0;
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
        const s = Math.sin(gPhase);
        const strideAmp = isHeavyCarry ? 0.36 : 0.5;
        const kneeBase = isHeavyCarry ? 0.28 : 0.08;
        leftHipRef.current.rotation.x = s * strideAmp - (isHeavyCarry ? 0.14 : 0);
        leftKneeRef.current.rotation.x = Math.max(0, -s) * (isHeavyCarry ? 0.52 : 0.74) + kneeBase;
        rightHipRef.current.rotation.x = -s * strideAmp - (isHeavyCarry ? 0.14 : 0);
        rightKneeRef.current.rotation.x = Math.max(0, s) * (isHeavyCarry ? 0.52 : 0.74) + kneeBase;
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
      if (carryTransferRef.current.phase !== 'none' && carryTransferRef.current.carry !== 'none') {
        const j = carryTransferRef.current.joints;
        leftShoulderRef.current.rotation.set(j.upperArmLRot[0], j.upperArmLRot[1], j.upperArmLRot[2]);
        leftElbowRef.current.rotation.set(j.forearmLRot[0], j.forearmLRot[1], j.forearmLRot[2]);
        rightShoulderRef.current.rotation.set(j.upperArmRRot[0], j.upperArmRRot[1], j.upperArmRRot[2]);
        rightElbowRef.current.rotation.set(j.forearmRRot[0], j.forearmRRot[1], j.forearmRRot[2]);
      } else if (isIdle) {
        leftShoulderRef.current.rotation.x = THREE.MathUtils.lerp(leftShoulderRef.current.rotation.x, -0.1, dt * 8);
        leftElbowRef.current.rotation.x = THREE.MathUtils.lerp(leftElbowRef.current.rotation.x, -0.22, dt * 8);
        rightShoulderRef.current.rotation.x = THREE.MathUtils.lerp(rightShoulderRef.current.rotation.x, -0.15, dt * 8);
        rightShoulderRef.current.rotation.z = THREE.MathUtils.lerp(rightShoulderRef.current.rotation.z, -0.04, dt * 8);
        rightElbowRef.current.rotation.x = THREE.MathUtils.lerp(rightElbowRef.current.rotation.x, -0.25, dt * 8);
      } else if (isCarrying || isPlacing) {
        // Heavy vs Light carry arm posture: one-handed light carry swings left arm freely; heavy carry scoops low!
        const bob = isWalking ? Math.sin(gPhase) * 0.05 : 0;
        const aimShoulder =
          isPlacing && activeWorkTarget
            ? THREE.MathUtils.clamp(-1.15 - aimElev * 0.65, -2.15, -0.38)
            : isHeavyCarry
            ? -0.96
            : -0.76;
        if (isLightOneHand && !isPlacing) {
          const swing = Math.sin(gPhase) * 0.42;
          leftShoulderRef.current.rotation.x = THREE.MathUtils.lerp(leftShoulderRef.current.rotation.x, -swing, dt * 12);
          leftElbowRef.current.rotation.x = THREE.MathUtils.lerp(leftElbowRef.current.rotation.x, -0.32, dt * 12);
        } else {
          leftShoulderRef.current.rotation.x = THREE.MathUtils.lerp(leftShoulderRef.current.rotation.x, aimShoulder + bob, dt * 12);
          leftElbowRef.current.rotation.x = THREE.MathUtils.lerp(leftElbowRef.current.rotation.x, isPlacing ? -0.52 : isHeavyCarry ? -1.08 : -0.82, dt * 12);
        }
        rightShoulderRef.current.rotation.x = THREE.MathUtils.lerp(rightShoulderRef.current.rotation.x, (activeCarryProf.shoulderCarry && !isPlacing ? -1.35 : aimShoulder) - bob, dt * 12);
        rightShoulderRef.current.rotation.z = 0.05;
        rightElbowRef.current.rotation.x = THREE.MathUtils.lerp(rightElbowRef.current.rotation.x, isPlacing ? -0.52 : isHeavyCarry ? -1.08 : -0.82, dt * 12);
      } else if (isWalking) {
        const swing = Math.sin(gPhase) * 0.42;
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
      pants: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: style.pantsColor, roughness: 0.8 }), {
        ...SSS_PRESETS.wovenTextile,
        scatterColor: style.pantsColor,
        strength: 0.25,
        translucency: 0.16,
        thinPass: 0.05,
      }),
      jacket: applySubsurfaceScattering(new THREE.MeshStandardMaterial({ color: style.jacketColor, roughness: 0.62 }), {
        ...SSS_PRESETS.wovenTextile,
        scatterColor: style.jacketColor,
        strength: 0.28,
        translucency: 0.2,
        thinPass: 0.06,
      }),
      helmet: applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({ color: style.helmetColor, roughness: 0.26, metalness: 0.1 }),
        { ...SSS_PRESETS.hdpePlastic, scatterColor: style.helmetColor }
      ),
      skin: applySubsurfaceScattering(
        new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.66 }),
        SSS_PRESETS.skin
      ),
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
      {/* Soft boot-sole contact AO shadow anchoring feet to slab/gravel/subfloor even in indoor shade */}
      <mesh
        position={[0, 0.004, 0.02]}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={BOOT_AO_GEOM}
        material={BOOT_AO_MAT}
      />
      {customGlbUrl ? (
        <GlbWorkerModel
          url={customGlbUrl}
          trade={assignment.trade}
          isWalking={hudState.walking}
          isKneeling={!hudState.walking && hudState.activePose === 'kneel'}
          isCarrying={hudState.carrying !== 'none'}
          carryAnimMode={getGlbCarryAnimMode(hudState.carrying)}
          isPaused={hudState.pausedOrDone}
          walkCadenceRef={walkCadenceRef}
          crouchRef={crouchRef}
          carryTransferRef={carryTransferRef}
          toolNode={
            hudState.carrying === 'none' && !hudState.placing ? (
              <HandheldTool action={hudState.activeAction} activeSpin={!hudState.walking && !hudState.pausedOrDone} glbGrip />
            ) : null
          }
          carriedNode={
            hudState.carrying !== 'none' ? <CarriedMaterialProp type={hudState.carrying} /> : null
          }
          fallback={
            <>
              {proceduralBody}
              <group ref={proceduralCarryHolderRef} visible={false}>
                {hudState.carrying !== 'none' && <CarriedMaterialProp type={hudState.carrying} />}
              </group>
            </>
          }
        />
      ) : (
        <>
          {proceduralBody}
          <group ref={proceduralCarryHolderRef} visible={false}>
            {hudState.carrying !== 'none' && <CarriedMaterialProp type={hudState.carrying} />}
          </group>
        </>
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
