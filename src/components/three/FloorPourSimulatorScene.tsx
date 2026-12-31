import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { createHouseMaterials, disposeHouseMaterials } from './materials';
import { applyWorldProceduralNoise } from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import { DRAIN_X, DRAIN_Z, getFloorSlopeY } from './floorSlopeMath';

// Shared GPU geometries & pooled materials for Floor-Pour Simulator (eliminates inline material churn!)
const SHARED_SIM_GEOMS = {
  meshX: new THREE.BoxGeometry(0.006, 0.006, 2.15),
  meshZ: new THREE.BoxGeometry(2.15, 0.006, 0.006),
  joist: new THREE.BoxGeometry(0.048, 0.2, 2.4),
  clampingScrew: new THREE.CylinderGeometry(0.006, 0.006, 0.012, 6),
  tileSpacerArm: new THREE.BoxGeometry(0.034, 0.004, 0.006),
  unitPin: new THREE.CylinderGeometry(0.01, 0.01, 1.0, 8),
  pinDot: new THREE.SphereGeometry(0.018, 10, 10),
  waterDropSphere: new THREE.SphereGeometry(1, 10, 10),
};

const SIM_JOIST_XS = [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2];
const SIM_MESH_COORDS = Array.from({ length: 12 }, (_, i) => Number((-1.05 + i * 0.19).toFixed(2)));

const SIM_MATS = {
  yellowCase: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.4 }),
  yellowMetal: new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.5, roughness: 0.35 }),
  darkHousing: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
  greenLcd: new THREE.MeshStandardMaterial({ color: '#4ade80', emissive: '#22c55e', emissiveIntensity: 1.6, toneMapped: false }),
  laserGreen: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 2.2, toneMapped: false }),
  pinYellow: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 }),
  pinDotGreen: new THREE.MeshBasicMaterial({ color: '#4ade80' }),
  rollerBlue: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.55 }),
  wetroomBoard: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({ color: '#86a889', roughness: 0.88 }),
    { scale: 1.5, albedoAmp: 0.07, roughnessAmp: 0.09, microBumpAmp: 0.045, seed: 99.4 }
  ),
  primerCoat: new THREE.MeshStandardMaterial({ color: '#93c5fd', transparent: true, opacity: 0.22, roughness: 0.2 }),
  safetyRing: new THREE.MeshBasicMaterial({ color: '#f43f5e', side: THREE.DoubleSide }),
  laserPlane: new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }),
  vialGreen: new THREE.MeshStandardMaterial({ color: '#a3e635', emissive: '#84cc16', emissiveIntensity: 0.8 }),
  waterStream: new THREE.MeshPhysicalMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.35, transparent: true, opacity: 0.78, roughness: 0.1 }),
  waterDrop: new THREE.MeshPhysicalMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.45, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.9 }),
  puddleFill: new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.48 }),
  puddleRing: new THREE.MeshBasicMaterial({ color: '#f43f5e' }),
  peBondGreen: applySubsurfaceScattering(
    new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.45 }),
    { ...SSS_PRESETS.epsFoam, scatterColor: '#bef264' }
  ),
};

/**
 * Creates a true geometrically sloped 3D PlaneGeometry (48×48 grid) matching h(x, z),
 * optionally centered at (centerX, centerZ) for the 10×10 cm shower mosaic dish (BVN 41.201).
 */
function useSlopedFloorGeometry(
  size: number,
  visualScale: number,
  simulateDefect: boolean,
  centerX = 0,
  centerZ = 0,
  segments = 48
): THREE.BufferGeometry {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(size, size, segments, segments);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i) + centerX;
      const vz = pos.getZ(i) + centerZ;
      const vy = getFloorSlopeY(vx, vz, visualScale, simulateDefect);
      pos.setY(i, vy);
    }
    g.computeVertexNormals();
    return g;
  }, [size, visualScale, simulateDefect, centerX, centerZ, segments]);

  useEffect(() => {
    return () => {
      geom.dispose();
    };
  }, [geom]);

  return geom;
}

/**
 * Live 3D Water Droplet Physics flowing down the sloped mesh into the drain!
 */
const WaterTestSimulation: React.FC<{
  baseY: number;
  visualScale: number;
  simulateDefect: boolean;
}> = ({ baseY, visualScale, simulateDefect }) => {
  const COUNT = 56;
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  // Initialize droplet states (x, z, vx, vz, life)
  const drops = useRef(
    Array.from({ length: COUNT }, (_, i) => {
      const seed1 = ((i * 73) % 100) / 100;
      const seed2 = ((i * 137) % 100) / 100;
      return {
        x: -1.0 + seed1 * 1.95,
        z: -1.0 + seed2 * 1.95,
        vx: 0,
        vz: 0,
        age: (i / COUNT) * 4,
      };
    })
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const inst = meshRef.current;
    if (!inst) return;

    const eps = 0.03;
    const gFactor = 9.5; // physics responsiveness

    drops.current.forEach((d, idx) => {
      d.age += dt;

      // Compute exact numerical gradient of the floor height field
      const hx1 = getFloorSlopeY(d.x + eps, d.z, 1, simulateDefect);
      const hx0 = getFloorSlopeY(d.x - eps, d.z, 1, simulateDefect);
      const hz1 = getFloorSlopeY(d.x, d.z + eps, 1, simulateDefect);
      const hz0 = getFloorSlopeY(d.x, d.z - eps, 1, simulateDefect);
      const gx = (hx1 - hx0) / (2 * eps);
      const gz = (hz1 - hz0) / (2 * eps);

      // Accelerate downhill (-gradient) with viscous damping
      d.vx = d.vx * 0.9 + -gx * gFactor * dt * 8;
      d.vz = d.vz * 0.9 + -gz * gFactor * dt * 8;
      d.x += d.vx * dt;
      d.z += d.vz * dt;

      // Keep inside room bounds
      d.x = Math.max(-1.02, Math.min(1.02, d.x));
      d.z = Math.max(-1.02, Math.min(1.02, d.z));

      const distToDrain = Math.hypot(d.x - DRAIN_X, d.z - DRAIN_Z);
      const speed = Math.hypot(d.vx, d.vz);

      // Respawn once droplet reaches drain OR after aging out in a trapped defect puddle
      if (distToDrain < 0.09 || d.age > 7.5) {
        const s1 = ((idx * 59 + Math.floor(d.age * 37)) % 100) / 100;
        const s2 = ((idx * 97 + Math.floor(d.age * 23)) % 100) / 100;
        d.x = -0.98 + s1 * 1.92;
        d.z = -0.98 + s2 * 1.92;
        d.vx = 0;
        d.vz = 0;
        d.age = 0;
      }

      const y = baseY + getFloorSlopeY(d.x, d.z, visualScale, simulateDefect) + 0.015;
      dummy.position.set(d.x, y, d.z);
      const stretch = 1 + Math.min(speed * 1.8, 0.9);
      dummy.scale.set(0.024 * stretch, 0.013, 0.024);
      dummy.rotation.set(0, Math.atan2(-d.vz, d.vx), 0);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });

    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="water-test-physics">
      <instancedMesh ref={meshRef} args={[SHARED_SIM_GEOMS.waterDropSphere, SIM_MATS.waterDrop, COUNT]} />

      {/* Visual trapped puddle warning indicator when Motfall defect is toggled ON! */}
      {simulateDefect && (
        <group position={[0.25, baseY + getFloorSlopeY(0.25, 0.2, visualScale, true) + 0.016, 0.2]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} material={SIM_MATS.puddleFill}>
            <circleGeometry args={[0.32, 32]} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} material={SIM_MATS.puddleRing}>
            <ringGeometry args={[0.31, 0.35, 32]} />
          </mesh>
          <Html position={[0, 0.14, 0]} center zIndexRange={[13, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded-md border border-rose-400 bg-rose-950/95 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-200 shadow-lg">
              ⚠️ MOTFALL: Vann samler seg i dam! (Ikke godkjent)
            </div>
          </Html>
        </group>
      )}
    </group>
  );
};

interface FloorPourSimulatorSceneProps {
  stage: number; // 1..12
  stageProgress: number; // 0..1 within active stage
  exaggeratedSlope: boolean;
  simulateDefect: boolean;
  showCallouts: boolean;
}

export const FloorPourSimulatorScene: React.FC<FloorPourSimulatorSceneProps> = React.memo(({
  stage,
  stageProgress,
  exaggeratedSlope,
  simulateDefect,
  showCallouts,
}) => {
  const mats = useMemo(() => createHouseMaterials(), []);
  // Pooled dynamic opacity materials (eliminates 60 FPS shader recompilation & material churn during Stages 7, 10 & 11!)
  const dynamicMats = useMemo(
    () => ({
      screed: new THREE.MeshStandardMaterial({
        color: '#7b8494',
        roughness: 0.86,
        transparent: true,
        opacity: 1,
      }),
      membrane: new THREE.MeshStandardMaterial({
        color: '#0284c7',
        roughness: 0.35,
        transparent: true,
        opacity: 0.98,
      }),
      tile: new THREE.MeshStandardMaterial({
        map: mats.wetroomTile.map,
        bumpMap: mats.wetroomTile.bumpMap,
        bumpScale: 0.016,
        roughness: 0.26,
        metalness: 0.06,
        transparent: true,
        opacity: 1,
      }),
      mosaic: (() => {
        const mMap = mats.wetroomTile.map ? mats.wetroomTile.map.clone() : null;
        if (mMap) {
          mMap.repeat.set(2.25, 2.25);
          mMap.needsUpdate = true;
        }
        const mBump = mats.wetroomTile.bumpMap ? mats.wetroomTile.bumpMap.clone() : null;
        if (mBump) {
          mBump.repeat.set(2.25, 2.25);
          mBump.needsUpdate = true;
        }
        return new THREE.MeshStandardMaterial({
          color: '#cbd5e1',
          map: mMap,
          bumpMap: mBump,
          bumpScale: 0.02,
          roughness: 0.24,
          metalness: 0.08,
          transparent: true,
          opacity: 1,
        });
      })(),
    }),
    [mats]
  );
  useEffect(
    () => () => {
      dynamicMats.screed.dispose();
      dynamicMats.membrane.dispose();
      dynamicMats.tile.dispose();
      dynamicMats.mosaic.map?.dispose();
      dynamicMats.mosaic.bumpMap?.dispose();
      dynamicMats.mosaic.dispose();
      disposeHouseMaterials(mats);
    },
    [mats, dynamicMats]
  );
  const visualScale = exaggeratedSlope ? 3.2 : 1.0;

  // True sloped 3D meshes for screed, membrane, finished large tiles & 90×90 cm 10×10 cm shower mosaic dish (BVN 41.201!)
  const slopedScreedGeom = useSlopedFloorGeometry(2.3, visualScale, simulateDefect);
  const slopedMembraneGeom = useSlopedFloorGeometry(2.32, visualScale, simulateDefect);
  const slopedTileGeom = useSlopedFloorGeometry(2.28, visualScale, simulateDefect);
  const slopedMosaicGeom = useSlopedFloorGeometry(0.92, visualScale, simulateDefect, DRAIN_X, DRAIN_Z, 24);

  // Continuous serpentine electric heating cable path (cc 100 mm, keeping >= 50 mm clear of drain!)
  const heatingCablePoints = useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = [];
    // Starts at thermostat wall conduit (0.95, 0.85, -1.08) -> drops to floor -> snakes across entire bathroom
    pts.push([0.92, 0.72, -1.06]);
    pts.push([0.92, 0.025, -1.02]);
    const rowsZ = [-0.96, -0.82, -0.68, -0.54, -0.4, -0.26, -0.12, 0.02, 0.16, 0.3, 0.44, 0.58, 0.72, 0.86, 0.98];
    rowsZ.forEach((z, idx) => {
      // Keep safe >= 16 cm radial clearance around drain (-0.65, -0.65)
      const nearDrainZ = z >= -0.85 && z <= -0.45;
      const minX = nearDrainZ ? -0.35 : -0.96;
      const maxX = 0.94;
      if (idx % 2 === 0) {
        pts.push([maxX, 0.022, z]);
        pts.push([minX, 0.022, z]);
      } else {
        pts.push([minX, 0.022, z]);
        pts.push([maxX, 0.022, z]);
      }
    });
    return pts;
  }, []);

  // How many segments of the heating cable are drawn so far during Stage 4 animation
  const cableDrawCount =
    stage > 4
      ? heatingCablePoints.length
      : stage === 4
      ? Math.max(2, Math.floor(2 + stageProgress * (heatingCablePoints.length - 2)))
      : 0;
  const coldLeadPoints = useMemo(() => heatingCablePoints.slice(0, 2), [heatingCablePoints]);
  // Memoized slice on integer cableDrawCount (~9× fewer Drei <Line> GPU geometry rebuilds during Stage 4!)
  const activeCablePoints = useMemo(
    () => (cableDrawCount >= 2 ? heatingCablePoints.slice(1, cableDrawCount) : []),
    [heatingCablePoints, cableDrawCount]
  );

  // Height gauge pins (Nivåpinner) placed at exact key positions with real millimeter heights
  const levelPins = useMemo(
    () => [
      { x: -0.65, z: -0.65, mm: 0, tag: 'Sluk: ±0 mm' },
      { x: 0.15, z: -0.65, mm: 16, tag: '+16 mm (1:50)' },
      { x: -0.65, z: 0.15, mm: 16, tag: '+16 mm (1:50)' },
      { x: 0.15, z: 0.15, mm: 19, tag: '+19 mm' },
      { x: 0.95, z: -0.65, mm: 24, tag: '+24 mm (1:100)' },
      { x: 0.25, z: 1.0, mm: 28, tag: 'Dør: +28 mm (≥25)' },
    ],
    []
  );

  // Stage animation helpers
  const p = (targetStage: number) =>
    stage > targetStage ? 1 : stage === targetStage ? stageProgress : 0;

  // Screed & membrane vertical lift / progress
  const screedP = p(7);
  const drainCollarP = p(9);
  const membraneCoatP = p(10);
  const tileP = p(11);
  // Quantize Stage 5 sensor-conduit extension to 24 steps (~10x fewer Drei <Line> GPU rebuilds!)
  const sensorStep = Math.round(p(5) * 24) / 24;
  const sensorConduitPoints = useMemo<[number, number, number][]>(
    () => [
      [0.84, 0.72, -1.06],
      [0.84, 0.025, -1.0],
      [0.52, 0.025, -0.75 + (1 - sensorStep) * 0.45],
      [0.52, 0.025, -0.05 - (1 - sensorStep) * 0.7],
    ],
    [sensorStep]
  );

  // Mutate pooled material uniforms smoothly (zero GLSL recompiles!)
  dynamicMats.screed.opacity = stage === 7 ? 0.55 + screedP * 0.45 : 1;
  dynamicMats.membrane.color.set(membraneCoatP < 0.5 && stage === 10 ? '#38bdf8' : '#0284c7');
  dynamicMats.membrane.opacity = stage === 10 ? 0.4 + membraneCoatP * 0.58 : 0.98;
  dynamicMats.tile.opacity = stage === 11 ? 0.35 + tileP * 0.65 : 1;
  dynamicMats.mosaic.opacity = stage === 11 ? 0.35 + tileP * 0.65 : 1;

  // Base Y of screed top surface at drain
  const screedBaseY = 0.048;
  const membraneBaseY = screedBaseY + 0.008;
  const tileBaseY = membraneBaseY + 0.012;

  // Animated rettholt sweep angle during Stage 7
  const rettholtAngle = -0.2 + screedP * Math.PI * 0.72;
  // Animated paint roller position during Stage 10
  const rollerX = -0.85 + Math.sin(membraneCoatP * Math.PI * 4) * 0.85;
  const rollerZ = -0.85 + membraneCoatP * 1.75;

  return (
    <group name="floor-pour-simulator-3d" position={[0, -0.35, 0]}>
      {/* ================================================================= */}
      {/* STRUCTURAL BASE: cc 300 Joists (trimmed cleanly around drain!), Kubbing, Gulvspon, Partial Back & Left Wall */}
      {/* ================================================================= */}
      <group name="room-shell">
        {SIM_JOIST_XS.map((x) =>
          Math.abs(x + 0.6) < 0.02 ? (
            <React.Fragment key={`j-${x}`}>
              <mesh position={[x, -0.14, -1.05]} material={mats.spruceWood}>
                <boxGeometry args={[0.048, 0.2, 0.3]} />
              </mesh>
              <mesh position={[x, -0.14, 0.4]} material={mats.spruceWood}>
                <boxGeometry args={[0.048, 0.2, 1.6]} />
              </mesh>
            </React.Fragment>
          ) : (
            <mesh key={`j-${x}`} position={[x, -0.14, 0]} geometry={SHARED_SIM_GEOMS.joist} material={mats.spruceWood} />
          )
        )}
        {/* Solid Drain Kubbing Headers & Recessed 22 mm Slukplate framing Slukhus at Z = -0.42 & Z = -0.88 (BVN 31.201 / Byggforsk 541.805!) */}
        {stage === 1 && (
          <group name="sim-stage1-acoustic-wool">
            <mesh position={[-0.15, -0.16, -0.62]} material={mats.insulation}>
              <boxGeometry args={[0.24, 0.1, 1.05]} />
            </mesh>
            {[0.15, 0.45, 0.75].map((wx, wi) => (
              <mesh key={`saw-${wi}`} position={[wx, -0.16, 0.35]} material={mats.insulation}>
                <boxGeometry args={[0.24, 0.1, 1.6]} />
              </mesh>
            ))}
          </group>
        )}
        <mesh position={[-0.6, -0.12, -0.42]} material={mats.trussWood}>
          <boxGeometry args={[0.58, 0.16, 0.048]} />
        </mesh>
        <mesh position={[-0.6, -0.12, -0.88]} material={mats.trussWood}>
          <boxGeometry args={[0.58, 0.16, 0.048]} />
        </mesh>
        <mesh position={[-0.62, -0.055, -0.65]} material={mats.subfloorWood} receiveShadow>
          <boxGeometry args={[0.52, 0.02, 0.44]} />
        </mesh>
        {/* 22 mm P6 Gulvspon: on Stage 1 leave NW drain quadrant open so trimmed joist, kubbing, recessed slukplate & 1:60 drain pipe are 100 % visible! */}
        {stage === 1 ? (
          <group name="sim-stage1-cutaway-gulvspon">
            <mesh position={[0.58, -0.02, 0]} material={mats.subfloorWood} receiveShadow>
              <boxGeometry args={[1.26, 0.024, 2.42]} />
            </mesh>
            <mesh position={[-0.62, -0.02, 0.66]} material={mats.subfloorWood} receiveShadow>
              <boxGeometry args={[1.18, 0.024, 1.1]} />
            </mesh>
          </group>
        ) : (
          <mesh position={[0, -0.02, 0]} material={mats.subfloorWood} receiveShadow>
            <boxGeometry args={[2.42, 0.024, 2.42]} />
          </mesh>
        )}
        {/* Low cutaway walls (Back Z=-1.18, Left X=-1.18) with shower & vanity pipe stubs */}
        <mesh position={[0, 0.68, -1.18]} material={SIM_MATS.wetroomBoard} receiveShadow>
          <boxGeometry args={[2.42, 1.4, 0.06]} />
        </mesh>
        <mesh position={[-1.18, 0.68, 0]} material={SIM_MATS.wetroomBoard} receiveShadow>
          <boxGeometry args={[0.06, 1.4, 2.38]} />
        </mesh>
        {/* Shower veggbokser (cc 150) mounted on galvanized bracket + thermostat conduit box on back wall */}
        <mesh position={[-0.65, 0.95, -1.148]} material={mats.galvanizedSteel}>
          <boxGeometry args={[0.24, 0.07, 0.012]} />
        </mesh>
        <mesh position={[-0.725, 0.95, -1.125]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexRed}>
          <cylinderGeometry args={[0.024, 0.024, 0.055, 12]} />
        </mesh>
        <mesh position={[-0.575, 0.95, -1.125]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexBlue}>
          <cylinderGeometry args={[0.024, 0.024, 0.055, 12]} />
        </mesh>
        <mesh position={[0.92, 0.85, -1.14]} material={mats.windowFrame}>
          <boxGeometry args={[0.1, 0.1, 0.04]} />
        </mesh>
      </group>

      {/* ================================================================= */}
      {/* STAGE 1 (Rørlegger): Slukhus i 100 % vater & Ø75 avløp (1:60)     */}
      {/* ================================================================= */}
      <group
        position={[DRAIN_X, -0.065 + (1 - p(1)) * 0.32, DRAIN_Z]}
        name="sim-stage-1-drain"
      >
        <mesh material={mats.drainPipe} castShadow>
          <cylinderGeometry args={[0.105, 0.088, 0.14, 24]} />
        </mesh>
        {/* Inner water-trap flange flush at subfloor surface */}
        <mesh position={[0, 0.072, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
          <torusGeometry args={[0.095, 0.01, 10, 24]} />
        </mesh>
        {/* Ø75 drain pipe exiting cleanly beneath floor inside joist cavity at 1:60 fall */}
        <mesh position={[0.68, -0.065, 0]} rotation={[0, 0, Math.PI / 2 - 0.025]} material={mats.drainPipe}>
          <cylinderGeometry args={[0.036, 0.036, 1.4, 14]} />
        </mesh>
        {/* Spirit-level check beam during Stage 1 */}
        {stage === 1 && (
          <Line points={[[-0.35, 0.095, 0], [0.35, 0.095, 0]]} color="#22c55e" lineWidth={2.5} />
        )}
      </group>

      {/* ================================================================= */}
      {/* STAGE 2 (Murer): Heftprimer & 8 mm Kantbånd langs alle vegger     */}
      {/* ================================================================= */}
      {stage >= 2 && (
        <group name="sim-stage-2-primer-edge">
          {/* Slight glossy primer layer over gulvspon (scaled statically — zero per-frame BufferGeometry churn!) */}
          <mesh
            position={[0, -0.005, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[Math.max(0.001, p(2)), Math.max(0.001, p(2)), 1]}
            material={SIM_MATS.primerCoat}
          >
            <planeGeometry args={[2.32, 2.32]} />
          </mesh>
          {/* 8 mm white/blue expansion foam edge band along walls */}
          <mesh position={[0, 0.04, -1.14]} scale={[Math.max(0.001, p(2)), 1, 1]} material={mats.epsFoam}>
            <boxGeometry args={[2.32, 0.1, 0.015]} />
          </mesh>
          <mesh position={[-1.14, 0.04, 0]} scale={[1, 1, Math.max(0.001, p(2))]} material={mats.epsFoam}>
            <boxGeometry args={[0.015, 0.1, 2.32]} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 3 (Murer): 3 mm Armeringsnett (stålnett 100×100 mm)         */}
      {/* ================================================================= */}
      {stage >= 3 && stage <= 7 && (
        <group position={[0, (1 - p(3)) * 0.3, 0]} name="sim-stage-3-mesh">
          {SIM_MESH_COORDS.map((pos) => (
            <React.Fragment key={`m-${pos}`}>
              <mesh position={[pos, 0.006, 0]} geometry={SHARED_SIM_GEOMS.meshX} material={mats.rebar} />
              <mesh position={[0, 0.008, pos]} geometry={SHARED_SIM_GEOMS.meshZ} material={mats.rebar} />
            </React.Fragment>
          ))}
          {/* NEK 400-7-701.415.2 Brass Equipotential Bonding Clamp + 4 mm² Yellow-Green PE Earth Lead on 3 mm Rebar Mesh! */}
          <mesh position={[0.85, 0.014, -0.86]} material={mats.brass}>
            <boxGeometry args={[0.032, 0.022, 0.032]} />
          </mesh>
          <mesh position={[0.88, 0.016, -0.98]} rotation={[Math.PI / 2, 0, -0.22]} material={SIM_MATS.peBondGreen}>
            <cylinderGeometry args={[0.006, 0.006, 0.24, 8]} />
          </mesh>
          <mesh position={[0.9, 0.44, -1.11]} material={SIM_MATS.peBondGreen}>
            <cylinderGeometry args={[0.006, 0.006, 0.85, 8]} />
          </mesh>
        </group>
      )}
      {/* ================================================================= */}
      {/* STAGE 4 (Elektriker): Varmekabel 100 W/m² + gulvføler i K-rør     */}
      {/* ================================================================= */}
      {stage >= 4 && stage <= 7 && cableDrawCount >= 2 && (
        <group name="sim-stage-4-heating-cable">
          {/* Black cold-lead from wall to splice */}
          <Line points={coldLeadPoints} color="#1e293b" lineWidth={4} />
          {/* Splice sleeve (skjøtemuffe — MUST lie inside screed!) */}
          <mesh position={[0.92, 0.024, -1.0]} material={mats.windowFrame}>
            <cylinderGeometry args={[0.014, 0.014, 0.06, 10]} />
          </mesh>
          {/* Red electric heating cable snaking progressively across floor */}
          <Line points={activeCablePoints} color="#ef4444" lineWidth={3.6} />
          {/* Safety clearance ring around floor drain (≥ 50 mm!) */}
          {stage === 4 && (
            <mesh position={[DRAIN_X, 0.025, DRAIN_Z]} rotation={[-Math.PI / 2, 0, 0]} material={SIM_MATS.safetyRing}>
              <ringGeometry args={[0.16, 0.18, 28]} />
            </mesh>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 5 (Elektriker): 16 mm K-rør gulvføler & Megging #1          */}
      {/* ================================================================= */}
      {stage >= 5 && stage <= 7 && (
        <group name="sim-stage-5-sensor-megger">
          <Line
            points={sensorConduitPoints}
            color="#a855f7"
            lineWidth={4.5}
          />
          {/* Watertight black rubber end-plug sealing K-rør tip against screed ingress */}
          <mesh
            position={[0.52, 0.025, -0.05 - (1 - sensorStep) * 0.7]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.windowFrame}
          >
            <cylinderGeometry args={[0.013, 0.013, 0.026, 10]} />
          </mesh>
          {/* Physical Digital Insulation Tester (Megger 500V DC) & Red/Black Test Leads on Stage 5! */}
          {stage === 5 && (
            <group name="digital-megger-tester">
              <group position={[0.76, 0.036, -0.52]} rotation={[0, -0.35, 0]}>
                {/* Yellow ruggedized rubber instrument casing */}
                <mesh material={SIM_MATS.yellowCase} castShadow>
                  <boxGeometry args={[0.14, 0.048, 0.22]} />
                </mesh>
                {/* Dark bezel & glowing green LCD (> 500 MΩ PASS) */}
                <mesh position={[0, 0.026, -0.035]} material={mats.windowFrame}>
                  <boxGeometry args={[0.105, 0.008, 0.095]} />
                </mesh>
                <mesh position={[0, 0.031, -0.035]} material={SIM_MATS.greenLcd}>
                  <boxGeometry args={[0.088, 0.004, 0.072]} />
                </mesh>
                {/* Rotary 500V DC selector dial */}
                <mesh position={[0, 0.029, 0.045]} material={mats.windowFrame}>
                  <cylinderGeometry args={[0.028, 0.03, 0.012, 14]} />
                </mesh>
              </group>
              {/* Clearly separated Bright Red (+) and Black (PE) test leads clipped to heating cable cold-lead */}
              <Line
                points={[
                  [0.69, 0.055, -0.59],
                  [0.64, 0.14, -0.84],
                  [0.88, 0.72, -1.05],
                ]}
                color="#f43f5e"
                lineWidth={3.5}
              />
              <Line
                points={[
                  [0.82, 0.055, -0.61],
                  [0.94, 0.11, -0.82],
                  [0.95, 0.7, -1.05],
                ]}
                color="#0f172a"
                lineWidth={3.0}
              />
            </group>
          )}
          {stage === 5 && showCallouts && (
            <Html position={[0.14, 0.18, 0.22]} center zIndexRange={[12, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded-md border border-purple-400 bg-slate-950/95 px-2 py-0.5 font-mono text-[10px] font-bold text-purple-200 shadow-lg">
                16 mm K-rør (tett ende) · Megger: &gt; 500 MΩ OK!
              </div>
            </Html>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 6 (Murer): 360° Grønn Krysslaser & Nivåpinner (1:50 / 1:100)*/}
      {/* ================================================================= */}
      {stage === 6 && (
        <group name="sim-stage-6-laser-pins">
          {/* Physical 360° Green Cross-Laser Unit on Mini Floor Tripod at unobstructed right-rear corner (+0.92, -0.88) */}
          <group position={[0.92, 0, -0.88]}>
            {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang, li) => (
              <mesh
                key={li}
                position={[Math.cos(ang) * 0.055, 0.1, Math.sin(ang) * 0.055]}
                rotation={[Math.sin(ang) * 0.28, 0, -Math.cos(ang) * 0.28]}
                material={SIM_MATS.yellowMetal}
              >
                <cylinderGeometry args={[0.008, 0.01, 0.22, 8]} />
              </mesh>
            ))}
            <mesh position={[0, 0.21, 0]} material={SIM_MATS.darkHousing} castShadow>
              <boxGeometry args={[0.09, 0.1, 0.09]} />
            </mesh>
            <mesh position={[0, 0.24, 0]} material={SIM_MATS.laserGreen}>
              <cylinderGeometry args={[0.036, 0.036, 0.04, 14]} />
            </mesh>
          </group>
          {/* Glowing 360° Green Cross-Laser Horizontal Reference Plane */}
          <mesh position={[0, 0.24, 0]} rotation={[-Math.PI / 2, 0, 0]} material={SIM_MATS.laserPlane}>
            <planeGeometry args={[2.4, 2.4]} />
          </mesh>
          <Line points={[[-1.15, 0.24, -1.14], [1.15, 0.24, -1.14]]} color="#4ade80" lineWidth={2.5} />
          <Line points={[[-1.14, 0.24, -1.15], [-1.14, 0.24, 1.15]]} color="#4ade80" lineWidth={2.5} />

          {/* Clipped Level Gauge Pins (Nivåpinner) with exact millimeter elevations (pooled geometry, zero per-frame alloc!) */}
          {levelPins.map((pin, i) => {
            const pinH = screedBaseY + (pin.mm / 1000) * visualScale;
            const curH = Math.max(0.01, pinH * p(6));
            return (
              <group key={i} position={[pin.x, 0, pin.z]}>
                <mesh
                  position={[0, curH / 2, 0]}
                  scale={[1, curH, 1]}
                  geometry={SHARED_SIM_GEOMS.unitPin}
                  material={SIM_MATS.pinYellow}
                />
                {/* Green dot where laser hits pin */}
                <mesh position={[0, curH, 0]} geometry={SHARED_SIM_GEOMS.pinDot} material={SIM_MATS.pinDotGreen} />
                {showCallouts && p(6) > 0.4 && (
                  <Html position={[0, pinH + 0.08, 0]} center zIndexRange={[12, 0]}>
                    <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-400 bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200 shadow-lg">
                      {pin.tag}
                    </div>
                  </Html>
                )}
              </group>
            );
          })}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 7 (Murer): Ekte 3D Skålfall-støp + Animert Rettholt         */}
      {/* ================================================================= */}
      {stage >= 7 && (
        <group name="sim-stage-7-sloped-screed">
          {/* True Geometrically Deformed 3D Sloped Screed Surface (pooled material — zero shader recompilation!) */}
          <mesh
            position={[0, screedBaseY * screedP, 0]}
            geometry={slopedScreedGeom}
            material={dynamicMats.screed}
            receiveShadow
          />
          {/* Solid perimeter skirt under sloped screed (static geometry scaled cleanly — zero per-frame realloc!) */}
          <mesh
            position={[0, screedBaseY * screedP * 0.5, 1.14]}
            scale={[1, Math.max(0.01, screedBaseY * screedP), 1]}
            material={mats.ringmurFront}
          >
            <boxGeometry args={[2.3, 1.0, 0.04]} />
          </mesh>
          <mesh
            position={[1.14, screedBaseY * screedP * 0.5, 0]}
            scale={[1, Math.max(0.01, screedBaseY * screedP), 1]}
            material={mats.ringmurFront}
          >
            <boxGeometry args={[0.04, 1.0, 2.3]} />
          </mesh>

          {/* Animated Aluminum Rettholt (Screed Bar) with Spirit Level Vial + Fresh Mortar Wave! */}
          {stage === 7 && (
            <group position={[DRAIN_X, screedBaseY + 0.035, DRAIN_Z]} rotation={[0, rettholtAngle, 0]}>
              <mesh position={[0.48, 0.025, 0]} rotation={[0, 0, 0.02 * visualScale]} material={mats.galvanizedSteel} castShadow>
                <boxGeometry args={[0.98, 0.075, 0.025]} />
              </mesh>
              {/* Fresh wet screed mortar ridge pitched to match rettholt slope */}
              <mesh
                position={[0.48, -0.008, -0.032]}
                rotation={[0, 0, Math.PI / 2 + 0.02 * visualScale]}
                material={mats.ringmurFront}
              >
                <cylinderGeometry args={[0.022, 0.026, 0.92, 10]} />
              </mesh>
              {/* Green spirit-level vial (vaterlibelle) on top edge of rettholt */}
              <mesh position={[0.48, 0.072, 0]} rotation={[0, 0, Math.PI / 2]} material={SIM_MATS.vialGreen}>
                <cylinderGeometry args={[0.01, 0.01, 0.075, 10]} />
              </mesh>
              {showCallouts && (
                <Html position={[0.6, 0.14, 0]} center zIndexRange={[12, 0]}>
                  <div className="pointer-events-none whitespace-nowrap rounded border border-amber-400 bg-slate-950/95 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 shadow">
                    Rettholt trekker 1:50 skålfall → sluk
                  </div>
                </Html>
              )}
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 8 (Flislegger): Hjørnebånd & 25 mm vanntett terskeloppkant  */}
      {/* ================================================================= */}
      {stage >= 8 && (
        <group name="sim-stage-8-bands-curb">
          {/* Bright Cyan Elastomer Corner Bands along wall/floor & corner (concealed behind Stage 11–12 tiles & white silicone!) */}
          {stage <= 10 && (
            <>
              <mesh position={[-1.13, 0.65, -1.13]} scale={[1, Math.max(0.001, p(8)), 1]} material={mats.radonMembrane}>
                <boxGeometry args={[0.055, 1.3, 0.055]} />
              </mesh>
              <mesh position={[0, screedBaseY + 0.08, -1.13]} scale={[Math.max(0.001, p(8)), 1, 1]} material={mats.radonMembrane}>
                <boxGeometry args={[2.3, 0.06, 0.05]} />
              </mesh>
              <mesh position={[-1.13, screedBaseY + 0.08, 0]} scale={[1, 1, Math.max(0.001, p(8))]} material={mats.radonMembrane}>
                <boxGeometry args={[0.05, 0.06, 2.3]} />
              </mesh>
              {/* Elastomer waterproofing band folded cleanly over the 25 mm door threshold curb (TEK17 § 13-15 / BVN 41.201!) */}
              <mesh position={[0.25, screedBaseY + 0.135, 1.11]} scale={[Math.max(0.001, p(8)), 1, 1]} material={mats.radonMembrane}>
                <boxGeometry args={[1.08, 0.05, 0.095]} />
              </mesh>
            </>
          )}

          {/* 25 mm Waterproof Threshold Curb at Doorway (+Z) */}
          <mesh
            position={[0.25, screedBaseY + 0.08 + 0.035 * p(8), 1.13]}
            scale={[1, Math.max(0.01, p(8)), 1]}
            material={mats.wetroomMembrane}
            castShadow
          >
            <boxGeometry args={[1.05, 0.075, 0.07]} />
          </mesh>
          {stage === 8 && showCallouts && (
            <Html position={[0.25, screedBaseY + 0.24, 1.13]} center zIndexRange={[12, 0]}>
              <div className="pointer-events-none whitespace-nowrap rounded border border-cyan-400 bg-slate-950/95 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300 shadow">
                25 mm vanntett oppkant ved dør (§ 13-15)
              </div>
            </Html>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 9 (Flislegger): Slukmansjett, klemring & rørmansjetter      */}
      {/* ================================================================= */}
      {stage >= 9 && (
        <group name="sim-stage-9-slukmansjett">
          {/* 400×400 Self-adhesive Slukmansjett bedded cleanly onto screed BEFORE Stage 10 liquid membrane (zero z-fight!) */}
          <mesh
            position={[DRAIN_X, screedBaseY + 0.005 + (1 - Math.min(drainCollarP * 2, 1)) * 0.28, DRAIN_Z]}
            material={mats.radonMembrane}
          >
            <boxGeometry args={[0.42, 0.006, 0.42]} />
          </mesh>
          {/* Stainless Steel Clamping Ring + 6 Stainless Fasteners clamping ON TOP of slukmansjett & membrane (concealed cleanly beneath Stage 11–12 tile grate, BVN 41.201!) */}
          <group
            position={[
              DRAIN_X,
              membraneBaseY + 0.002 + (1 - Math.max(0, (drainCollarP - 0.45) / 0.55)) * 0.34,
              DRAIN_Z,
            ]}
          >
            <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel} castShadow>
              <torusGeometry args={[0.095, 0.009, 12, 28]} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((si) => {
              const ang = (si * Math.PI * 2) / 6;
              return (
                <mesh
                  key={`scs-${si}`}
                  position={[Math.cos(ang) * 0.095, 0.006, Math.sin(ang) * 0.095]}
                  geometry={SHARED_SIM_GEOMS.clampingScrew}
                  material={mats.galvanizedSteel}
                />
              );
            })}
          </group>
          {/* Pipe Collars (Rørmansjetter) snapping onto shower wall boxes */}
          <mesh position={[-0.725, 0.95, -1.14 + (1 - drainCollarP) * 0.15]} material={mats.radonMembrane}>
            <boxGeometry args={[0.13, 0.13, 0.014]} />
          </mesh>
          <mesh position={[-0.575, 0.95, -1.14 + (1 - drainCollarP) * 0.15]} material={mats.radonMembrane}>
            <boxGeometry args={[0.13, 0.13, 0.014]} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 10 (Flislegger): 2–3 Strøk Smøremembran + Animert Malerull  */}
      {/* ================================================================= */}
      {stage >= 10 && (
        <group name="sim-stage-10-liquid-membrane">
          {/* Continuous Blue Sloped Waterproof Membrane (pooled material!) */}
          <mesh position={[0, membraneBaseY, 0]} geometry={slopedMembraneGeom} material={dynamicMats.membrane} />
          {/* Wall wet-zone membrane */}
          <mesh position={[0, 0.68, -1.142]} material={mats.wetroomMembrane}>
            <boxGeometry args={[2.32, 1.32, 0.008]} />
          </mesh>
          <mesh position={[-1.142, 0.68, 0]} material={mats.wetroomMembrane}>
            <boxGeometry args={[0.008, 1.32, 2.32]} />
          </mesh>

          {/* Animated 3D Paint Roller + Blue 15 kg Waterproof Membrane Bucket during Stage 10 */}
          {stage === 10 && (
            <>
              <group
                position={[
                  rollerX,
                  membraneBaseY + getFloorSlopeY(rollerX, rollerZ, visualScale, simulateDefect) + 0.055,
                  rollerZ,
                ]}
              >
                <mesh rotation={[0, 0, Math.PI / 2]} material={SIM_MATS.rollerBlue} castShadow>
                  <cylinderGeometry args={[0.038, 0.038, 0.24, 16]} />
                </mesh>
                <mesh position={[0, 0.22, 0.18]} rotation={[0.6, 0, 0]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.01, 0.01, 0.55, 8]} />
                </mesh>
              </group>
              {/* Blue 15 kg Liquid Membrane Bucket sitting cleanly at unobstructed rear-right corner (well above bottom scrubber!) */}
              <group position={[0.82, membraneBaseY + getFloorSlopeY(0.82, -0.75, visualScale, simulateDefect) + 0.13, -0.75]}>
                <mesh material={SIM_MATS.rollerBlue} castShadow>
                  <cylinderGeometry args={[0.12, 0.1, 0.26, 16]} />
                </mesh>
                <mesh position={[0, 0.132, 0]} material={mats.trimWhite}>
                  <cylinderGeometry args={[0.124, 0.124, 0.018, 16]} />
                </mesh>
              </group>
            </>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 11 (Flislegger): Sloped Tiles, 10×10 Mosaikk, Rist & Silikon*/}
      {/* ================================================================= */}
      {stage >= 11 && (
        <group name="sim-stage-11-tiles-silicone">
          {/* Sloped Porcelain Floor Tiles conforming to exact 1:50 & 1:100 floor with PBR bump grout lines (pooled material!) */}
          <mesh position={[0, tileBaseY, 0]} geometry={slopedTileGeom} material={dynamicMats.tile} receiveShadow />
          {/* Authentic 90×90 cm 10×10 cm Shower Mosaic Zone conforming to 1:50 conical dish around drain (BVN 41.201!) */}
          <mesh position={[DRAIN_X, tileBaseY + 0.0022, DRAIN_Z]} geometry={slopedMosaicGeom} material={dynamicMats.mosaic} receiveShadow />
          {/* Slotted Stainless Drain Grate flush -1.5 mm at drain low point */}
          <group position={[DRAIN_X, tileBaseY + 0.004, DRAIN_Z]}>
            <mesh material={mats.boltSteel} castShadow>
              <boxGeometry args={[0.19, 0.012, 0.19]} />
            </mesh>
            {[-0.06, -0.03, 0, 0.03, 0.06].map((sz, i) => (
              <mesh key={`sslot-${i}`} position={[0, 0.0068, sz]} material={mats.windowFrame}>
                <boxGeometry args={[0.145, 0.003, 0.012]} />
              </mesh>
            ))}
          </group>
          {/* Notched Steel Tile Trowel (8 mm Tannsparkel) & 2 mm White Tile Spacer Crosses (Fliskryss) during Stage 11! */}
          {stage === 11 && (
            <group name="stage-11-tiling-tools">
              <group
                position={[0.55, tileBaseY + getFloorSlopeY(0.55, 0.45, visualScale, simulateDefect) + 0.016, 0.45]}
                rotation={[0, -0.45, 0]}
              >
                <mesh material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.28, 0.008, 0.13]} />
                </mesh>
                <mesh position={[0, 0.048, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.windowFrame} castShadow>
                  <cylinderGeometry args={[0.016, 0.016, 0.16, 10]} />
                </mesh>
              </group>
              {[
                [-0.25, -0.25],
                [0.25, -0.25],
                [-0.25, 0.25],
                [0.25, 0.25],
              ].map(([sx, sz], si) => (
                <group
                  key={`spacer-${si}`}
                  position={[sx, tileBaseY + getFloorSlopeY(sx, sz, visualScale, simulateDefect) + 0.008, sz]}
                >
                  <mesh geometry={SHARED_SIM_GEOMS.tileSpacerArm} material={mats.trimWhite} />
                  <mesh rotation={[0, Math.PI / 2, 0]} geometry={SHARED_SIM_GEOMS.tileSpacerArm} material={mats.trimWhite} />
                </group>
              ))}
            </group>
          )}
          {/* Wall tiles + Crisp White Elastic Wetroom Silicone Beads in Inner Corner & Floor/Wall Perimeter! */}
          <mesh position={[0, 0.68, -1.125]} material={mats.wetroomTile} receiveShadow>
            <boxGeometry args={[2.3, 1.32, 0.016]} />
          </mesh>
          <mesh position={[-1.125, 0.68, 0]} material={mats.wetroomTile} receiveShadow>
            <boxGeometry args={[0.016, 1.32, 2.3]} />
          </mesh>
          <mesh position={[-1.112, 0.68, -1.112]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.01, 0.01, 1.32, 8]} />
          </mesh>
          <mesh position={[0, tileBaseY + getFloorSlopeY(0, -1.11, visualScale, simulateDefect) + 0.01, -1.112]} rotation={[0, 0, Math.PI / 2]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.01, 0.01, 2.24, 8]} />
          </mesh>
          <mesh position={[-1.112, tileBaseY + getFloorSlopeY(-1.11, 0, visualScale, simulateDefect) + 0.01, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.01, 0.01, 2.24, 8]} />
          </mesh>
          {/* Stepped Oak Wetroom Door Threshold (Våtromsterskel i eik over 25 mm vanntett oppkant, TEK17 § 13-15 / BVN 41.201!) */}
          <mesh position={[0.25, screedBaseY + 0.156, 1.13]} material={mats.oakStair} castShadow>
            <boxGeometry args={[1.08, 0.022, 0.095]} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 12: LIVE 3D 5-LITER WATER TEST DROPLET PHYSICS & BUCKET!    */}
      {/* ================================================================= */}
      {stage >= 12 && (
        <group name="stage-12-water-test-kit">
          {/* Upright 5-Liter Graduated Water-Test Supply Bucket parked cleanly at rear-right corner (zero collision with Stage 12 inspector!) */}
          <group
            position={[0.88, tileBaseY + getFloorSlopeY(0.88, -0.84, visualScale, simulateDefect) + 0.11, -0.84]}
          >
            <mesh material={SIM_MATS.rollerBlue} castShadow>
              <cylinderGeometry args={[0.115, 0.092, 0.22, 16]} />
            </mesh>
            <mesh position={[0, 0.106, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
              <torusGeometry args={[0.116, 0.007, 8, 18]} />
            </mesh>
            <mesh position={[0, 0.085, 0]} material={SIM_MATS.waterStream}>
              <cylinderGeometry args={[0.104, 0.1, 0.025, 14]} />
            </mesh>
          </group>
          <WaterTestSimulation
            baseY={tileBaseY}
            visualScale={visualScale}
            simulateDefect={simulateDefect}
          />
        </group>
      )}
    </group>
  );
});
