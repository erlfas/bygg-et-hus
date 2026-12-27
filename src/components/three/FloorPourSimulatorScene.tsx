import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { createHouseMaterials } from './materials';

const DRAIN_X = -0.65;
const DRAIN_Z = -0.65;

/**
 * Exact mathematical floor elevation profile h(x, z) in meters:
 * - Inside 80 cm shower radius: 1:50 slope (20 mm/m -> +16 mm at 80 cm)
 * - Outside 80 cm: 1:100 slope (10 mm/m -> +28–32 mm at walls & door threshold!)
 * - Optional `simulateDefect`: adds a realistic screed hollow (motfall) at (0.25, 0.20)
 *   where water droplets physically pool instead of reaching the drain!
 */
export function getFloorSlopeY(
  x: number,
  z: number,
  visualScale: number,
  simulateDefect: boolean
): number {
  const r = Math.hypot(x - DRAIN_X, z - DRAIN_Z);
  let realH = 0;
  if (r <= 0.8) {
    realH = r * 0.02; // 1:50 slope
  } else {
    realH = 0.016 + (r - 0.8) * 0.01; // 1:100 slope
  }

  if (simulateDefect) {
    const dPool = Math.hypot(x - 0.25, z - 0.2);
    // Gaussian depression creating real motfall / puddle trap!
    realH -= 0.019 * Math.exp(-(dPool * dPool) / (2 * 0.26 * 0.26));
  }

  return realH * visualScale;
}

/**
 * Creates a true geometrically sloped 3D PlaneGeometry (48×48 grid) matching h(x, z).
 */
function useSlopedFloorGeometry(
  size: number,
  visualScale: number,
  simulateDefect: boolean
): THREE.BufferGeometry {
  return useMemo(() => {
    const geom = new THREE.PlaneGeometry(size, size, 48, 48);
    geom.rotateX(-Math.PI / 2);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = getFloorSlopeY(vx, vz, visualScale, simulateDefect);
      pos.setY(i, vy);
    }
    geom.computeVertexNormals();
    return geom;
  }, [size, visualScale, simulateDefect]);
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
      <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshPhysicalMaterial
          color="#38bdf8"
          emissive="#0284c7"
          emissiveIntensity={0.45}
          roughness={0.08}
          metalness={0.1}
          transparent
          opacity={0.9}
        />
      </instancedMesh>

      {/* Visual trapped puddle warning indicator when Motfall defect is toggled ON! */}
      {simulateDefect && (
        <group position={[0.25, baseY + getFloorSlopeY(0.25, 0.2, visualScale, true) + 0.016, 0.2]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.32, 32]} />
            <meshBasicMaterial color="#0ea5e9" transparent opacity={0.48} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]}>
            <ringGeometry args={[0.31, 0.35, 32]} />
            <meshBasicMaterial color="#f43f5e" />
          </mesh>
          <Html position={[0, 0.14, 0]} center zIndexRange={[25, 0]}>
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

export const FloorPourSimulatorScene: React.FC<FloorPourSimulatorSceneProps> = ({
  stage,
  stageProgress,
  exaggeratedSlope,
  simulateDefect,
  showCallouts,
}) => {
  const mats = useMemo(() => createHouseMaterials(), []);
  const visualScale = exaggeratedSlope ? 3.2 : 1.0;

  // True sloped 3D meshes for screed, membrane, and finished tiles
  const slopedScreedGeom = useSlopedFloorGeometry(2.3, visualScale, simulateDefect);
  const slopedMembraneGeom = useSlopedFloorGeometry(2.32, visualScale, simulateDefect);
  const slopedTileGeom = useSlopedFloorGeometry(2.28, visualScale, simulateDefect);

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

  // Base Y of screed top surface at drain
  const screedBaseY = 0.048;
  const membraneBaseY = screedBaseY + 0.008;
  const tileBaseY = membraneBaseY + 0.012;

  // Animated rettholt sweep angle during Stage 7
  const rettholtAngle = -0.2 + screedP * Math.PI * 0.72;
  // Animated paint roller position during Stage 10
  const rollerX = -0.85 + Math.sin(membraneCoatP * Math.PI * 4) * 0.85;
  const rollerZ = -0.85 + membraneCoatP * 1.75;

  const joistXs = [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2];

  return (
    <group name="floor-pour-simulator-3d" position={[0, -0.35, 0]}>
      {/* ================================================================= */}
      {/* STRUCTURAL BASE: cc 300 Joists, Gulvspon, Partial Back & Left Wall*/}
      {/* ================================================================= */}
      <group name="room-shell">
        {joistXs.map((x) => (
          <mesh key={`j-${x}`} position={[x, -0.14, 0]} material={mats.spruceWood}>
            <boxGeometry args={[0.048, 0.2, 2.4]} />
          </mesh>
        ))}
        {/* 22 mm P6 Gulvspon */}
        <mesh position={[0, -0.02, 0]} material={mats.subfloorWood} receiveShadow>
          <boxGeometry args={[2.42, 0.024, 2.42]} />
        </mesh>
        {/* Low cutaway walls (Back Z=-1.18, Left X=-1.18) with shower & vanity pipe stubs */}
        <mesh position={[0, 0.68, -1.18]} receiveShadow>
          <boxGeometry args={[2.42, 1.4, 0.06]} />
          <meshStandardMaterial color="#86a889" roughness={0.88} />
        </mesh>
        <mesh position={[-1.18, 0.68, 0]} receiveShadow>
          <boxGeometry args={[0.06, 1.4, 2.38]} />
          <meshStandardMaterial color="#86a889" roughness={0.88} />
        </mesh>
        {/* Shower veggbokser (cc 150) & thermostat conduit on back wall */}
        <mesh position={[-0.725, 0.95, -1.13]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexRed}>
          <cylinderGeometry args={[0.026, 0.026, 0.08, 12]} />
        </mesh>
        <mesh position={[-0.575, 0.95, -1.13]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexBlue}>
          <cylinderGeometry args={[0.026, 0.026, 0.08, 12]} />
        </mesh>
        <mesh position={[0.92, 0.85, -1.14]} material={mats.windowFrame}>
          <boxGeometry args={[0.1, 0.1, 0.04]} />
        </mesh>
      </group>

      {/* ================================================================= */}
      {/* STAGE 1 (Rørlegger): Slukhus i 100 % vater & Ø75 avløp (1:60)     */}
      {/* ================================================================= */}
      <group
        position={[DRAIN_X, -0.04 + (1 - p(1)) * 0.35, DRAIN_Z]}
        name="sim-stage-1-drain"
      >
        <mesh material={mats.drainPipe} castShadow>
          <cylinderGeometry args={[0.105, 0.088, 0.14, 24]} />
        </mesh>
        {/* Inner water-trap flange */}
        <mesh position={[0, 0.072, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
          <torusGeometry args={[0.095, 0.01, 10, 24]} />
        </mesh>
        {/* Ø75 drain pipe exiting beneath floor at 1:60 */}
        <mesh position={[0.68, -0.1, 0]} rotation={[0, 0, Math.PI / 2 - 0.025]} material={mats.drainPipe}>
          <cylinderGeometry args={[0.036, 0.036, 1.4, 14]} />
        </mesh>
        {/* Spirit-level check beam during Stage 1 */}
        {stage === 1 && (
          <Line points={[[-0.35, 0.09, 0], [0.35, 0.09, 0]]} color="#22c55e" lineWidth={2.5} />
        )}
      </group>

      {/* ================================================================= */}
      {/* STAGE 2 (Murer): Heftprimer & 8 mm Kantbånd langs alle vegger     */}
      {/* ================================================================= */}
      {stage >= 2 && (
        <group name="sim-stage-2-primer-edge">
          {/* Slight glossy primer layer over gulvspon */}
          <mesh position={[0, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.32 * p(2), 2.32 * p(2)]} />
            <meshStandardMaterial color="#93c5fd" transparent opacity={0.22} roughness={0.2} />
          </mesh>
          {/* 8 mm white/blue expansion foam edge band along walls */}
          <mesh position={[0, 0.04, -1.14]} material={mats.epsFoam}>
            <boxGeometry args={[2.32 * p(2), 0.1, 0.015]} />
          </mesh>
          <mesh position={[-1.14, 0.04, 0]} material={mats.epsFoam}>
            <boxGeometry args={[0.015, 0.1, 2.32 * p(2)]} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 3 (Murer): 3 mm Armeringsnett (stålnett 100×100 mm)         */}
      {/* ================================================================= */}
      {stage >= 3 && stage <= 7 && (
        <group position={[0, (1 - p(3)) * 0.3, 0]} name="sim-stage-3-mesh">
          {Array.from({ length: 12 }, (_, i) => -1.05 + i * 0.19).map((pos) => (
            <React.Fragment key={`m-${pos}`}>
              <mesh position={[pos, 0.006, 0]} material={mats.rebar}>
                <boxGeometry args={[0.006, 0.006, 2.15]} />
              </mesh>
              <mesh position={[0, 0.008, pos]} material={mats.rebar}>
                <boxGeometry args={[2.15, 0.006, 0.006]} />
              </mesh>
            </React.Fragment>
          ))}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 4 (Elektriker): Animert Varmekabel (cc 100 mm, fri ved sluk)*/}
      {/* ================================================================= */}
      {stage >= 4 && stage <= 7 && cableDrawCount >= 2 && (
        <group name="sim-stage-4-heating-cable">
          {/* Black cold-lead from wall to splice */}
          <Line points={heatingCablePoints.slice(0, 2)} color="#1e293b" lineWidth={4} />
          {/* Splice sleeve (skjøtemuffe — MUST lie inside screed!) */}
          <mesh position={[0.92, 0.024, -1.0]} material={mats.windowFrame}>
            <cylinderGeometry args={[0.014, 0.014, 0.06, 10]} />
          </mesh>
          {/* Red electric heating cable snaking progressively across floor */}
          <Line
            points={heatingCablePoints.slice(1, cableDrawCount)}
            color="#ef4444"
            lineWidth={3.6}
          />
          {/* Safety clearance ring around floor drain (≥ 50 mm!) */}
          {stage === 4 && (
            <mesh position={[DRAIN_X, 0.025, DRAIN_Z]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.16, 0.18, 28]} />
              <meshBasicMaterial color="#f43f5e" side={2} />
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
            points={[
              [0.84, 0.72, -1.06],
              [0.84, 0.025, -1.0],
              [0.52, 0.025, -0.75 + (1 - p(5)) * 0.45],
              [0.52, 0.025, -0.05 - (1 - p(5)) * 0.7],
            ]}
            color="#a855f7"
            lineWidth={4.5}
          />
          {stage === 5 && showCallouts && (
            <Html position={[0.52, 0.16, -0.15]} center zIndexRange={[20, 0]}>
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
          {/* Glowing 360° Green Cross-Laser Horizontal Reference Plane */}
          <mesh position={[0, 0.24, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.4, 2.4]} />
            <meshBasicMaterial color="#22c55e" transparent opacity={0.1} side={2} depthWrite={false} />
          </mesh>
          <Line points={[[-1.15, 0.24, -1.14], [1.15, 0.24, -1.14]]} color="#4ade80" lineWidth={2.5} />
          <Line points={[[-1.14, 0.24, -1.15], [-1.14, 0.24, 1.15]]} color="#4ade80" lineWidth={2.5} />

          {/* Clipped Level Gauge Pins (Nivåpinner) with exact millimeter elevations! */}
          {levelPins.map((pin, i) => {
            const pinH = screedBaseY + (pin.mm / 1000) * visualScale;
            return (
              <group key={i} position={[pin.x, 0, pin.z]}>
                <mesh position={[0, (pinH * p(6)) / 2, 0]}>
                  <cylinderGeometry args={[0.01, 0.01, Math.max(0.01, pinH * p(6)), 8]} />
                  <meshStandardMaterial color="#facc15" />
                </mesh>
                {/* Green dot where laser hits pin */}
                <mesh position={[0, pinH * p(6), 0]}>
                  <sphereGeometry args={[0.018, 10, 10]} />
                  <meshBasicMaterial color="#4ade80" />
                </mesh>
                {showCallouts && p(6) > 0.4 && (
                  <Html position={[0, pinH + 0.08, 0]} center zIndexRange={[20, 0]}>
                    <div className="pointer-events-none whitespace-nowrap rounded border border-emerald-400/70 bg-slate-950/92 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 shadow">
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
          {/* True Geometrically Deformed 3D Sloped Screed Surface! */}
          <mesh
            position={[0, screedBaseY * screedP, 0]}
            geometry={slopedScreedGeom}
            receiveShadow
          >
            <meshStandardMaterial
              color="#7b8494"
              roughness={0.86}
              transparent={stage === 7 && screedP < 0.9}
              opacity={stage === 7 ? 0.55 + screedP * 0.42 : 1}
            />
          </mesh>
          {/* Solid perimeter skirt under sloped screed */}
          <mesh position={[0, screedBaseY * screedP * 0.5, 1.14]} material={mats.ringmurFront}>
            <boxGeometry args={[2.3, Math.max(0.01, screedBaseY * screedP), 0.04]} />
          </mesh>
          <mesh position={[1.14, screedBaseY * screedP * 0.5, 0]} material={mats.ringmurFront}>
            <boxGeometry args={[0.04, Math.max(0.01, screedBaseY * screedP), 2.3]} />
          </mesh>

          {/* Animated Aluminum Rettholt (Screed Bar) pivoting radially around Drain! */}
          {stage === 7 && (
            <group position={[DRAIN_X, screedBaseY + 0.035, DRAIN_Z]} rotation={[0, rettholtAngle, 0]}>
              <mesh position={[0.48, 0.025, 0]} rotation={[0, 0, 0.02 * visualScale]} material={mats.galvanizedSteel} castShadow>
                <boxGeometry args={[0.98, 0.075, 0.025]} />
              </mesh>
              {showCallouts && (
                <Html position={[0.6, 0.14, 0]} center zIndexRange={[20, 0]}>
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
          {/* Bright Cyan Elastomer Corner Bands along wall/floor & corner */}
          <mesh position={[-1.13, 0.65, -1.13]} material={mats.radonMembrane}>
            <boxGeometry args={[0.055, 1.3 * p(8), 0.055]} />
          </mesh>
          <mesh position={[0, screedBaseY + 0.08, -1.13]} material={mats.radonMembrane}>
            <boxGeometry args={[2.3 * p(8), 0.06, 0.05]} />
          </mesh>
          <mesh position={[-1.13, screedBaseY + 0.08, 0]} material={mats.radonMembrane}>
            <boxGeometry args={[0.05, 0.06, 2.3 * p(8)]} />
          </mesh>

          {/* 25 mm Waterproof Threshold Curb at Doorway (+Z) */}
          <mesh position={[0.25, screedBaseY + 0.08 + 0.035 * p(8), 1.13]} material={mats.wetroomMembrane} castShadow>
            <boxGeometry args={[1.05, 0.075 * p(8), 0.07]} />
          </mesh>
          {stage === 8 && showCallouts && (
            <Html position={[0.25, screedBaseY + 0.24, 1.13]} center zIndexRange={[20, 0]}>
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
          {/* 400×400 Self-adhesive Slukmansjett lowering smoothly into drain */}
          <mesh
            position={[DRAIN_X, screedBaseY + 0.012 + (1 - Math.min(drainCollarP * 2, 1)) * 0.28, DRAIN_Z]}
            material={mats.radonMembrane}
          >
            <boxGeometry args={[0.42, 0.008, 0.42]} />
          </mesh>
          {/* Stainless Steel Clamping Ring descending AFTER mansjett lands! */}
          <mesh
            position={[
              DRAIN_X,
              screedBaseY + 0.02 + (1 - Math.max(0, (drainCollarP - 0.45) / 0.55)) * 0.34,
              DRAIN_Z,
            ]}
            rotation={[Math.PI / 2, 0, 0]}
            material={mats.boltSteel}
            castShadow
          >
            <torusGeometry args={[0.095, 0.014, 12, 28]} />
          </mesh>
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
          {/* Continuous Blue Sloped Waterproof Membrane */}
          <mesh position={[0, membraneBaseY, 0]} geometry={slopedMembraneGeom}>
            <meshStandardMaterial
              color={membraneCoatP < 0.5 && stage === 10 ? '#38bdf8' : '#0284c7'}
              roughness={0.35}
              transparent
              opacity={stage === 10 ? 0.4 + membraneCoatP * 0.58 : 0.98}
            />
          </mesh>
          {/* Wall wet-zone membrane */}
          <mesh position={[0, 0.68, -1.142]} material={mats.wetroomMembrane}>
            <boxGeometry args={[2.32, 1.32, 0.008]} />
          </mesh>
          <mesh position={[-1.142, 0.68, 0]} material={mats.wetroomMembrane}>
            <boxGeometry args={[0.008, 1.32, 2.32]} />
          </mesh>

          {/* Animated 3D Paint Roller applying crossing coats during Stage 10 */}
          {stage === 10 && (
            <group
              position={[
                rollerX,
                membraneBaseY + getFloorSlopeY(rollerX, rollerZ, visualScale, simulateDefect) + 0.055,
                rollerZ,
              ]}
            >
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.038, 0.038, 0.24, 16]} />
                <meshStandardMaterial color="#0284c7" roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.22, 0.18]} rotation={[0.6, 0, 0]} material={mats.galvanizedSteel}>
                <cylinderGeometry args={[0.01, 0.01, 0.55, 8]} />
              </mesh>
            </group>
          )}
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 11 (Flislegger): Sloped Tiles, 10×10 Mosaikk, Rist & Silikon*/}
      {/* ================================================================= */}
      {stage >= 11 && (
        <group name="sim-stage-11-tiles-silicone">
          {/* Sloped Porcelain Floor Tiles conforming to exact 1:50 & 1:100 floor! */}
          <mesh position={[0, tileBaseY, 0]} geometry={slopedTileGeom} receiveShadow>
            <meshStandardMaterial
              map={mats.wetroomTile.map}
              roughness={0.35}
              transparent={stage === 11 && tileP < 0.95}
              opacity={stage === 11 ? 0.35 + tileP * 0.65 : 1}
            />
          </mesh>
          {/* Stainless Drain Grate flush -1.5 mm at drain low point */}
          <mesh position={[DRAIN_X, tileBaseY + 0.004, DRAIN_Z]} material={mats.boltSteel} castShadow>
            <boxGeometry args={[0.18, 0.012, 0.18]} />
          </mesh>
          {/* Wall tiles */}
          <mesh position={[0, 0.68, -1.125]} material={mats.wetroomTile} receiveShadow>
            <boxGeometry args={[2.3, 1.32, 0.016]} />
          </mesh>
          <mesh position={[-1.125, 0.68, 0]} material={mats.wetroomTile} receiveShadow>
            <boxGeometry args={[0.016, 1.32, 2.3]} />
          </mesh>
          {/* Elastic Mold-Resistant Silicone Beads along corners */}
          <mesh position={[-1.11, 0.68, -1.11]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.01, 0.01, 1.32 * tileP, 8]} />
          </mesh>
          <mesh position={[0, tileBaseY + 0.085, -1.11]} rotation={[0, 0, Math.PI / 2]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.01, 0.01, 2.24 * tileP, 8]} />
          </mesh>
          <mesh position={[-1.11, tileBaseY + 0.085, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.01, 0.01, 2.24 * tileP, 8]} />
          </mesh>
        </group>
      )}

      {/* ================================================================= */}
      {/* STAGE 12: LIVE 3D 5-LITER WATER TEST DROPLET PHYSICS!             */}
      {/* ================================================================= */}
      {stage >= 12 && (
        <WaterTestSimulation
          baseY={tileBaseY}
          visualScale={visualScale}
          simulateDefect={simulateDefect}
        />
      )}
    </group>
  );
};
