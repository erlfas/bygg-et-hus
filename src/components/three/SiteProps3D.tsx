import React, { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { liveBuildSync } from './constructionSync';

const PROP_GEOMS = {
  scaffPost: new THREE.CylinderGeometry(0.024, 0.024, 6.34, 8),
  scaffFoot: new THREE.BoxGeometry(0.16, 0.026, 0.16),
  scaffLadderRung: new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8),
  scaffRailLong: new THREE.CylinderGeometry(0.018, 0.018, 9.2, 8),
  scaffRailEnd: new THREE.CylinderGeometry(0.018, 0.018, 0.76, 8),
  lumberBoard: new THREE.BoxGeometry(2.6, 0.055, 0.19),
};
const SCAFF_LADDER_RUNGS = Array.from({ length: 14 }, (_, i) => i);

// Pooled module-level materials for Site Props (cuts ~50 shader allocations on step switches!)
const PROP_MATS = {
  alu: new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.82, roughness: 0.28 }),
  deck: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.75 }),
  yellow: new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.35, roughness: 0.42 }),
  yellowBright: new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.4, roughness: 0.36 }),
  darkSlate: new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.42 }),
  deepSlate: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
  midSlate: new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.5, roughness: 0.45 }),
  woodA: new THREE.MeshStandardMaterial({ color: '#d8a665', roughness: 0.78 }),
  woodB: new THREE.MeshStandardMaterial({ color: '#cca05c', roughness: 0.78 }),
  steel: new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.78, roughness: 0.32 }),
  bladeSteel: new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.94, roughness: 0.16 }),
  greenBody: new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.62, metalness: 0.28 }),
  greenDark: new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.55, metalness: 0.35 }),
  greenRib: new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.58, metalness: 0.3 }),
  blue: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.38 }),
  orange: new THREE.MeshStandardMaterial({ color: '#f97316', metalness: 0.35, roughness: 0.45 }),
  amber: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42, metalness: 0.25 }),
  red: new THREE.MeshStandardMaterial({ color: '#dc2626', metalness: 0.45, roughness: 0.4 }),
  rubber: new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.88 }),
  white: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42 }),
  paper: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }),
  slingPurple: new THREE.MeshStandardMaterial({ color: '#9333ea', roughness: 0.65 }),
  laserGreen: new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.6 }),
  insulationWrap: new THREE.MeshStandardMaterial({ color: '#e5be43', roughness: 0.72 }),
};

/**
 * Yellow Aluminum Laser Tripod with Green Cross-Laser Head
 */
const LaserTripod: React.FC<{ position: [number, number, number]; scale?: number }> = ({
  position,
  scale = 1,
}) => (
  <group position={position} scale={[scale, scale, scale]}>
    {/* 3 angled tripod legs */}
    {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang, i) => (
      <mesh
        key={i}
        position={[Math.cos(ang) * 0.16, 0.56, Math.sin(ang) * 0.16]}
        rotation={[Math.sin(ang) * 0.24, 0, -Math.cos(ang) * 0.24]}
        material={PROP_MATS.yellow}
        castShadow
      >
        <cylinderGeometry args={[0.012, 0.015, 1.18, 8]} />
      </mesh>
    ))}
    {/* Tripod head plate */}
    <mesh position={[0, 1.14, 0]} material={PROP_MATS.darkSlate}>
      <cylinderGeometry args={[0.07, 0.075, 0.04, 14]} />
    </mesh>
    {/* Green Cross-Laser Unit */}
    <mesh position={[0, 1.22, 0]} material={PROP_MATS.deepSlate} castShadow>
      <boxGeometry args={[0.11, 0.13, 0.11]} />
    </mesh>
    <mesh position={[0, 1.24, 0]} material={PROP_MATS.laserGreen}>
      <cylinderGeometry args={[0.042, 0.042, 0.05, 14]} />
    </mesh>
  </group>
);

/**
 * Norwegian Sawhorse Workbench + Kapp-/Gjærsag (Miter Saw) + Stacked 48×198 Timber Lumber Pile!
 */
const CarpenterStation: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    {/* Folding Workbench Deck */}
    <mesh position={[0, 0.82, 0]} material={PROP_MATS.midSlate} castShadow receiveShadow>
      <boxGeometry args={[1.65, 0.06, 0.58]} />
    </mesh>
    {/* Four sawhorse legs */}
    {[
      [-0.72, -0.22],
      [0.72, -0.22],
      [-0.72, 0.22],
      [0.72, 0.22],
    ].map(([lx, lz], i) => (
      <mesh key={i} position={[lx, 0.4, lz]} material={PROP_MATS.darkSlate} castShadow>
        <boxGeometry args={[0.045, 0.82, 0.045]} />
      </mesh>
    ))}
    {/* Miter Saw (Kapp-/gjærsag) */}
    <group position={[0, 0.85, 0]}>
      <mesh position={[0, 0.04, 0]} material={PROP_MATS.steel} castShadow>
        <cylinderGeometry args={[0.2, 0.22, 0.06, 16]} />
      </mesh>
      <mesh position={[0, 0.22, -0.06]} rotation={[0.45, 0, 0]} material={PROP_MATS.blue} castShadow>
        <boxGeometry args={[0.14, 0.3, 0.34]} />
      </mesh>
      {/* Circular steel saw blade */}
      <mesh position={[0.08, 0.18, 0.04]} rotation={[0, 0, Math.PI / 2]} material={PROP_MATS.bladeSteel}>
        <cylinderGeometry args={[0.12, 0.12, 0.008, 20]} />
      </mesh>
    </group>

    {/* Stacked 48×198 C24 Timber Lumber Pile elevated cleanly on 73×73 timber dunnage skids (strøbjelker — Byggforsk 571.051 dry storage!) */}
    <group position={[0, 0.0, 0.95]}>
      {[-0.95, 0.95].map((sx, si) => (
        <mesh key={`skid-${si}`} position={[sx, 0.055, 0]} material={PROP_MATS.woodB} castShadow receiveShadow>
          <boxGeometry args={[0.09, 0.11, 0.56]} />
        </mesh>
      ))}
      {[0.14, 0.205, 0.27, 0.335].map((y, row) => (
        <React.Fragment key={row}>
          <mesh position={[0, y, -0.12]} geometry={PROP_GEOMS.lumberBoard} material={row % 2 === 0 ? PROP_MATS.woodA : PROP_MATS.woodB} castShadow receiveShadow />
          <mesh position={[0, y, 0.12]} geometry={PROP_GEOMS.lumberBoard} material={row % 2 === 0 ? PROP_MATS.woodB : PROP_MATS.woodA} castShadow receiveShadow />
        </React.Fragment>
      ))}
    </group>

    {/* Yellow Cordless Tool Case */}
    <mesh position={[-1.2, 0.16, 0.1]} material={PROP_MATS.yellow} castShadow>
      <boxGeometry args={[0.44, 0.3, 0.32]} />
    </mesh>
  </group>
);

/**
 * Concrete Wheelbarrow (Trillebår)
 */
const Wheelbarrow: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position} rotation={[0, 0.45, 0]}>
    <mesh position={[0, 0.48, 0]} material={PROP_MATS.orange} castShadow>
      <boxGeometry args={[0.82, 0.32, 0.56]} />
    </mesh>
    {/* Rubber front tire */}
    <mesh position={[0.46, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.rubber} castShadow>
      <cylinderGeometry args={[0.18, 0.18, 0.09, 16]} />
    </mesh>
    {/* Handles & support legs */}
    {[-0.22, 0.22].map((z, i) => (
      <React.Fragment key={i}>
        <mesh position={[-0.35, 0.42, z]} rotation={[0, 0, 0.15]} material={PROP_MATS.steel}>
          <cylinderGeometry args={[0.016, 0.016, 1.05, 8]} />
        </mesh>
        <mesh position={[-0.22, 0.22, z]} material={PROP_MATS.steel}>
          <boxGeometry args={[0.03, 0.4, 0.03]} />
        </mesh>
      </React.Fragment>
    ))}
  </group>
);

/**
 * Norwegian Aluminum Facade Scaffolding (Fasadestillas) along Front (+Z) Wall!
 * Gives carpenters & roofers real HMS work platforms at Y = 2.2 m and Y = 4.4 m with 1.0 m guardrails!
 */
const FacadeScaffolding: React.FC = () => {
  const postXs = [-4.4, -2.0, 0.4, 2.8, 4.6];
  // World deck elevations: -0.45 + 2.55 = 2.10 m (32 cm headroom over ground workers!) & -0.45 + 4.45 = 4.00 m
  // Positioned at Z = 5.10 so inner posts sit at Z = 4.72 m — cleanly outside the front roof eaves & gutter (Z = 4.645 m)!
  const decksY = [2.55, 4.45];
  return (
    <group name="facade-scaffolding" position={[0, -0.45, 5.1]}>
      {/* Vertical Aluminum Frames with Galvanized Base-Jack Footplates (Stillasføtter) grounded cleanly down to gravel pad (Y = -0.89 world) */}
      {postXs.map((x) => (
        <group key={`sp-${x}`} position={[x, 0, 0]}>
          <mesh position={[0, 2.73, -0.38]} geometry={PROP_GEOMS.scaffPost} material={PROP_MATS.alu} castShadow />
          <mesh position={[0, 2.73, 0.38]} geometry={PROP_GEOMS.scaffPost} material={PROP_MATS.alu} castShadow />
          <mesh position={[0, -0.43, -0.38]} geometry={PROP_GEOMS.scaffFoot} material={PROP_MATS.steel} />
          <mesh position={[0, -0.43, 0.38]} geometry={PROP_GEOMS.scaffFoot} material={PROP_MATS.steel} />
        </group>
      ))}
      {/* Diagonal HMS Aluminum Sway-Braces (Diagonalstag) stiffening end bays */}
      {[-3.2, 3.7].map((bx, bi) => (
        <React.Fragment key={`diag-${bi}`}>
          <mesh position={[bx, 1.35, 0.38]} rotation={[0, 0, bi === 0 ? -0.78 : 0.72]} material={PROP_MATS.alu}>
            <cylinderGeometry args={[0.016, 0.016, 2.95, 8]} />
          </mesh>
          <mesh position={[bx, 3.5, 0.38]} rotation={[0, 0, bi === 0 ? 0.78 : -0.72]} material={PROP_MATS.alu}>
            <cylinderGeometry args={[0.016, 0.016, 2.75, 8]} />
          </mesh>
        </React.Fragment>
      ))}
      {/* Mandatory HMS Wall-Tie Scaffolding Anchors (Stillasforankring mot fasade below eaves soffit, Arbeidstilsynet § 17-20 / Byggforsk 520.212!) */}
      {[-4.4, 0.4, 4.6].map((ax, ai) => (
        <mesh key={`stie-${ai}`} position={[ax, 2.68, -0.77]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.steel}>
          <cylinderGeometry args={[0.02, 0.02, 0.8, 8]} />
        </mesh>
      ))}
      {/* Green Approved HMS Scaffolding Inspection Card (Stillaskort — Godkjent) mounted at access ladder */}
      <mesh position={[4.15, 1.85, 0.45]} material={PROP_MATS.greenBody}>
        <boxGeometry args={[0.14, 0.24, 0.014]} />
      </mesh>
      {/* Integrated Aluminum Scaffolding Access Ladder (Stillasstige) on far-right bay */}
      <group name="scaffolding-access-ladder" position={[4.15, 0, 0.42]}>
        {[-0.18, 0.18].map((rx, ri) => (
          <mesh key={`lr-${ri}`} position={[rx, 2.15, 0]} material={PROP_MATS.alu}>
            <cylinderGeometry args={[0.016, 0.016, 5.15, 8]} />
          </mesh>
        ))}
        {SCAFF_LADDER_RUNGS.map((i) => (
          <mesh
            key={`srg-${i}`}
            position={[0, -0.15 + i * 0.34, 0]}
            rotation={[0, 0, Math.PI / 2]}
            geometry={PROP_GEOMS.scaffLadderRung}
            material={PROP_MATS.alu}
          />
        ))}
      </group>

      {/* Wooden / Anti-Slip Work Decks + Full 3-Sided HMS Safety Guardrails (1.0 m) + Yellow Toe-Boards (Arbeidstilsynet § 17-20!) */}
      {decksY.map((dy) => (
        <group key={`sd-${dy}`} position={[0.1, dy, 0]}>
          <mesh material={PROP_MATS.deck} castShadow receiveShadow>
            <boxGeometry args={[9.2, 0.06, 0.78]} />
          </mesh>
          {/* Yellow HMS Front Toe-board (fotlist) */}
          <mesh position={[0, 0.1, 0.37]} material={PROP_MATS.yellow}>
            <boxGeometry args={[9.2, 0.14, 0.025]} />
          </mesh>
          {/* Front Mid & Top Safety Guardrails */}
          <mesh position={[0, 0.55, 0.38]} rotation={[0, 0, Math.PI / 2]} geometry={PROP_GEOMS.scaffRailLong} material={PROP_MATS.alu} />
          <mesh position={[0, 1.02, 0.38]} rotation={[0, 0, Math.PI / 2]} geometry={PROP_GEOMS.scaffRailLong} material={PROP_MATS.alu} />
          {/* Left & Right End-Guardrails + End Toe-Boards (Enderekkverk på kortsider — Arbeidstilsynet § 17-20!) */}
          {[-4.58, 4.58].map((ex, ei) => (
            <group key={`endrail-${dy}-${ei}`} position={[ex, 0, 0]}>
              <mesh position={[0, 0.1, 0]} material={PROP_MATS.yellow}>
                <boxGeometry args={[0.025, 0.14, 0.76]} />
              </mesh>
              <mesh position={[0, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={PROP_GEOMS.scaffRailEnd} material={PROP_MATS.alu} />
              <mesh position={[0, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={PROP_GEOMS.scaffRailEnd} material={PROP_MATS.alu} />
            </group>
          ))}
        </group>
      ))}
    </group>
  );
};

/**
 * Membrane Buckets, Tile Adhesive Bag & Manual Tile Cutter (for Wetroom / Bathroom!)
 */
const TilerBuckets: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    {/* 15 kg Blue Waterproof Membrane Bucket */}
    <mesh position={[0, 0.16, 0]} material={PROP_MATS.blue} castShadow>
      <cylinderGeometry args={[0.14, 0.12, 0.32, 16]} />
    </mesh>
    <mesh position={[0, 0.325, 0]} material={PROP_MATS.white}>
      <cylinderGeometry args={[0.145, 0.145, 0.025, 16]} />
    </mesh>
    {/* C2TE S1 Flexible Tile Adhesive Bag */}
    <mesh position={[0.36, 0.07, 0.05]} rotation={[0, 0.25, 0]} material={PROP_MATS.paper} castShadow>
      <boxGeometry args={[0.34, 0.13, 0.46]} />
    </mesh>
    {/* Manual Tile Cutter (Fliskutter) */}
    <group position={[-0.42, 0.04, 0.12]} rotation={[0, -0.35, 0]}>
      <mesh material={PROP_MATS.red} castShadow>
        <boxGeometry args={[0.2, 0.04, 0.68]} />
      </mesh>
      <mesh position={[0, 0.06, 0]} material={PROP_MATS.bladeSteel}>
        <boxGeometry args={[0.02, 0.02, 0.62]} />
      </mesh>
    </group>
  </group>
);

/**
 * Norwegian Site Power Cabinet (Byggestrømskap 400V) + HMS Safety Signboard
 */
const SitePowerAndHmsSign: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    {/* Galvanized stand & yellow/blue 400V Byggestrømskap */}
    <mesh position={[-0.2, 0.45, 0]} material={PROP_MATS.alu} castShadow>
      <boxGeometry args={[0.04, 0.9, 0.04]} />
    </mesh>
    <mesh position={[0.2, 0.45, 0]} material={PROP_MATS.alu} castShadow>
      <boxGeometry args={[0.04, 0.9, 0.04]} />
    </mesh>
    <mesh position={[0, 1.05, 0]} material={PROP_MATS.amber} castShadow>
      <boxGeometry args={[0.52, 0.68, 0.28]} />
    </mesh>
    <mesh position={[0, 1.05, 0.145]} material={PROP_MATS.blue}>
      <boxGeometry args={[0.42, 0.56, 0.015]} />
    </mesh>
    {/* Red CEE power sockets */}
    {[-0.1, 0.1].map((sx, i) => (
      <mesh key={i} position={[sx, 0.72, 0.12]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.red}>
        <cylinderGeometry args={[0.032, 0.032, 0.06, 10]} />
      </mesh>
    ))}

    {/* Norwegian HMS Mandatory PPE Signboard (Verneutstyr påbudt) */}
    <group position={[0.9, 0, 0.15]}>
      <mesh position={[0, 0.85, 0]} material={PROP_MATS.alu} castShadow>
        <cylinderGeometry args={[0.022, 0.022, 1.7, 8]} />
      </mesh>
      <mesh position={[0, 1.55, 0.02]} material={PROP_MATS.white} castShadow>
        <boxGeometry args={[0.62, 0.46, 0.025]} />
      </mesh>
      <mesh position={[0, 1.66, 0.036]} material={PROP_MATS.blue}>
        <boxGeometry args={[0.56, 0.12, 0.008]} />
      </mesh>
      {[-0.16, 0, 0.16].map((cx, i) => (
        <mesh key={i} position={[cx, 1.47, 0.036]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.blue}>
          <cylinderGeometry args={[0.055, 0.055, 0.008, 14]} />
        </mesh>
      ))}
    </group>
  </group>
);

/**
 * Green Norwegian Construction Waste Sorting Container (Avfallscontainer — Treverk / Rest)
 */
const WasteContainer: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position} rotation={[0, -0.35, 0]}>
    <mesh position={[0, 0.62, 0]} material={PROP_MATS.greenBody} castShadow receiveShadow>
      <boxGeometry args={[2.6, 1.24, 1.55]} />
    </mesh>
    {/* Top steel rim & vertical stiffening ribs */}
    <mesh position={[0, 1.25, 0]} material={PROP_MATS.greenDark}>
      <boxGeometry args={[2.68, 0.07, 1.62]} />
    </mesh>
    {[-0.9, -0.3, 0.3, 0.9].map((rx, i) => (
      <mesh key={i} position={[rx, 0.62, 0.79]} material={PROP_MATS.greenRib}>
        <boxGeometry args={[0.07, 1.15, 0.04]} />
      </mesh>
    ))}
    {/* Sorted scrap timber pieces peeking inside */}
    <mesh position={[-0.35, 1.22, 0.1]} rotation={[0.1, 0.3, 0.15]} material={PROP_MATS.woodA}>
      <boxGeometry args={[1.4, 0.08, 0.16]} />
    </mesh>
    <mesh position={[0.45, 1.2, -0.15]} rotation={[-0.12, -0.4, -0.1]} material={PROP_MATS.woodB}>
      <boxGeometry args={[1.1, 0.07, 0.14]} />
    </mesh>
  </group>
);

// Pooled wet B30 concrete slurry materials & geometries for Step 3 live pouring simulation
const POUR_MATS = {
  wetConcrete: new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.24, metalness: 0.08 }),
  wetConcreteDark: new THREE.MeshStandardMaterial({ color: '#525964', roughness: 0.2, metalness: 0.1 }),
  splashRing: new THREE.MeshStandardMaterial({ color: '#78808c', roughness: 0.22, transparent: true, opacity: 0.82 }),
};
const POUR_DROP_GEOM = new THREE.SphereGeometry(0.042, 8, 8);
const POUR_DROP_INDICES = Array.from({ length: 10 }, (_, i) => i);

/**
 * Complete Blender-Built 4-Axle Norwegian Concrete Pump Truck (Betongpumpebil) synced to Step 3.4 B30 Pour!
 * Displays the entire grounded truck, 4 deployed outriggers, rear hopper, articulated Z-boom,
 * flexible pouring hose, AND a live animated pouring concrete stream + falling droplets + spreading wet puddle!
 */
const ConcretePumpTruckInner: React.FC = () => {
  const { scene } = useGLTF('/models/concrete_pump_truck.glb');
  const cloned = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);

  const turretRef = useRef<THREE.Object3D | null>(null);
  const streamGroupRef = useRef<THREE.Group | null>(null);
  const mainJetRef = useRef<THREE.Mesh | null>(null);
  const puddleRef = useRef<THREE.Mesh | null>(null);
  const rippleRef = useRef<THREE.Mesh | null>(null);
  const dropsRef = useRef<(THREE.Mesh | null)[]>([]);

  const pourTimeRef = useRef(0);

  useFrame((_, rawDelta) => {
    if (!turretRef.current) {
      turretRef.current = cloned.getObjectByName('PumpBoomTurret') ?? null;
    }
    const turret = turretRef.current;
    const dt = Math.min(rawDelta, 0.05);
    const p = liveBuildSync.stepProgress;
    const isPouring = p >= 0.78 && p < 0.992;
    const pourFrac = THREE.MathUtils.clamp((p - 0.78) / 0.21, 0, 1);
    if (liveBuildSync.playing) {
      pourTimeRef.current += dt;
    }
    const t = pourTimeRef.current;

    if (turret) {
      // Sweep systematically from back/North (+0.34 rad) forward toward front/South (-0.26 rad) with pump zig-zag!
      const sweepYaw = isPouring
        ? 0.32 - pourFrac * 0.56 + Math.sin(t * 2.4) * 0.14
        : p < 0.78
        ? 0.36
        : -0.22;
      turret.rotation.y = THREE.MathUtils.lerp(turret.rotation.y, sweepYaw, 1 - Math.exp(-5 * dt));

      // Position live wet concrete stream directly beneath the exact PouringHose nozzle!
      if (streamGroupRef.current) {
        streamGroupRef.current.visible = isPouring;
        if (isPouring) {
          const yaw = turret.rotation.y;
          const tipX = Math.sin(yaw) * 8.5;
          const tipZ = 0.85 + Math.cos(yaw) * 8.5;
          streamGroupRef.current.position.set(tipX, 0.87, tipZ);

          // Piston-pump pulsating concrete jet
          if (mainJetRef.current) {
            const pulse = 1.0 + Math.sin(t * 14.0) * 0.18;
            mainJetRef.current.scale.set(pulse, 1, pulse);
          }
          // Spreading wet B30 puddle + expanding surface ripple where concrete impacts the slab
          if (puddleRef.current) {
            const ps = 0.88 + Math.sin(t * 6.0) * 0.12;
            puddleRef.current.scale.set(ps, 1, ps);
          }
          if (rippleRef.current) {
            const rPhase = (t * 1.8) % 1;
            const rs = 0.5 + rPhase * 1.45;
            rippleRef.current.scale.set(rs, 1, rs);
            (rippleRef.current.material as THREE.MeshStandardMaterial).opacity = (1 - rPhase) * 0.75;
          }
          // Gravity-accelerated falling concrete globs & splash droplets
          for (let i = 0; i < POUR_DROP_INDICES.length; i++) {
            const m = dropsRef.current[i];
            if (!m) continue;
            const phase = (t * 2.6 + i * 0.1) % 1;
            const fallY = 1.18 * (1 - phase * phase);
            const spread = phase > 0.82 ? (phase - 0.82) * 2.4 : phase * 0.08;
            const ang = i * 2.39996 + t * 2.0;
            m.position.set(Math.cos(ang) * spread, Math.max(0.03, fallY), Math.sin(ang) * spread);
            const s = phase > 0.82 ? 1.25 - (phase - 0.82) * 3.5 : 0.75 + phase * 0.45;
            m.scale.setScalar(Math.max(0.15, s));
          }
        }
      }
    }
  });

  return (
    <group name="concrete-pump-truck" position={[7.6, -0.89, 6.2]} rotation={[0, -2.35, 0]}>
      <primitive object={cloned} />
      {/* Live Wet B30 Concrete Pouring Stream, Falling Globs & Spreading Impact Puddle */}
      <group ref={streamGroupRef} visible={false}>
        <mesh ref={mainJetRef} position={[0, 0.62, 0]} material={POUR_MATS.wetConcrete} castShadow>
          <cylinderGeometry args={[0.056, 0.074, 1.24, 12]} />
        </mesh>
        <mesh ref={puddleRef} position={[0, 0.035, 0]} material={POUR_MATS.wetConcreteDark} receiveShadow>
          <cylinderGeometry args={[0.42, 0.56, 0.07, 16]} />
        </mesh>
        <mesh ref={rippleRef} position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} material={POUR_MATS.splashRing}>
          <ringGeometry args={[0.38, 0.52, 20]} />
        </mesh>
        {POUR_DROP_INDICES.map((i) => (
          <mesh
            key={`pdrop-${i}`}
            ref={(el) => {
              dropsRef.current[i] = el;
            }}
            geometry={POUR_DROP_GEOM}
            material={POUR_MATS.wetConcreteDark}
          />
        ))}
      </group>
    </group>
  );
};

const ConcretePumpBoom: React.FC = () => (
  <Suspense fallback={null}>
    <ConcretePumpTruckInner />
  </Suspense>
);

// Shared truss geometry & materials for live crane-suspended W-truss and ground delivery bundle (Step 8)
const CRANE_PITCH_RAD = (34 * Math.PI) / 180;
const CRANE_HALF_SPAN = 3.9;
const CRANE_OVERHANG_Z = 0.55;
const CRANE_TOTAL_RUN = CRANE_HALF_SPAN + CRANE_OVERHANG_Z;
const CRANE_EAVES_Y = 4.22;
const CRANE_RIDGE_Y = CRANE_EAVES_Y + CRANE_HALF_SPAN * Math.tan(CRANE_PITCH_RAD);
const CRANE_RAFTER_Z = CRANE_TOTAL_RUN / 2 - 0.04;
const CRANE_RAFTER_Y = CRANE_RIDGE_Y - CRANE_RAFTER_Z * Math.tan(CRANE_PITCH_RAD) - 0.02;
const CRANE_TRUSS_XS = Array.from({ length: 17 }, (_, i) => Number((-4.8 + i * 0.6).toFixed(2)));
const CRANE_STACK_POS: [number, number, number] = [-1.4, -0.89, 8.85];

const CRANE_HOIST_GEOMS = {
  rafter: new THREE.BoxGeometry(0.048, 0.198, CRANE_TOTAL_RUN / Math.cos(CRANE_PITCH_RAD) - 0.34),
  collar: new THREE.BoxGeometry(0.048, 0.148, 4.1),
  kingPost: new THREE.BoxGeometry(0.048, 1.28, 0.098),
  diagW: new THREE.BoxGeometry(0.046, 0.095, 1.48),
  plateRidge: new THREE.BoxGeometry(0.06, 0.2, 0.34),
  plateNode: new THREE.BoxGeometry(0.058, 0.16, 0.22),
  wire: new THREE.CylinderGeometry(0.015, 0.015, 1, 8),
  sling: new THREE.CylinderGeometry(0.02, 0.02, 1.77, 8),
  spreader: new THREE.BoxGeometry(0.11, 0.13, 3.6),
};

const CRANE_HOIST_MATS = {
  trussWood: new THREE.MeshStandardMaterial({ color: '#d7a86e', roughness: 0.84 }),
  steelPlate: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.32, metalness: 0.82 }),
  wireSteel: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.35, metalness: 0.85 }),
  hookYellow: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.34, metalness: 0.24 }),
  hookBlack: new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.5, metalness: 0.6 }),
  slingPurple: new THREE.MeshStandardMaterial({ color: '#9333ea', roughness: 0.65, metalness: 0.04 }),
  spreaderYellow: new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.36, metalness: 0.45 }),
};

/**
 * Reusable single W-truss mesh centered in world roof coordinates (so Y = 0 sits at roof eavesY = 4.22, ridgeY = 6.85).
 * Shifting its group down by `-CRANE_EAVES_Y` seats its eaves cleanly at local Y = 0!
 */
const HoistedWTrussMesh: React.FC = React.memo(() => (
  <group position={[0, -CRANE_EAVES_Y, 0]}>
    <mesh position={[0, CRANE_RAFTER_Y, CRANE_RAFTER_Z]} rotation={[CRANE_PITCH_RAD, 0, 0]} geometry={CRANE_HOIST_GEOMS.rafter} material={CRANE_HOIST_MATS.trussWood} castShadow />
    <mesh position={[0, CRANE_RAFTER_Y, -CRANE_RAFTER_Z]} rotation={[-CRANE_PITCH_RAD, 0, 0]} geometry={CRANE_HOIST_GEOMS.rafter} material={CRANE_HOIST_MATS.trussWood} castShadow />
    <mesh position={[0, 5.47, 0]} geometry={CRANE_HOIST_GEOMS.collar} material={CRANE_HOIST_MATS.trussWood} castShadow />
    <mesh position={[0, 6.1, 0]} geometry={CRANE_HOIST_GEOMS.kingPost} material={CRANE_HOIST_MATS.trussWood} />
    <mesh position={[0, 5.82, 0.62]} rotation={[-0.64, 0, 0]} geometry={CRANE_HOIST_GEOMS.diagW} material={CRANE_HOIST_MATS.trussWood} />
    <mesh position={[0, 5.82, -0.62]} rotation={[0.64, 0, 0]} geometry={CRANE_HOIST_GEOMS.diagW} material={CRANE_HOIST_MATS.trussWood} />
    <mesh position={[0, CRANE_RIDGE_Y - 0.16, 0]} geometry={CRANE_HOIST_GEOMS.plateRidge} material={CRANE_HOIST_MATS.steelPlate} />
    <mesh position={[0, 5.47, 0]} geometry={CRANE_HOIST_GEOMS.plateNode} material={CRANE_HOIST_MATS.steelPlate} />
    <mesh position={[0, 5.47, 1.82]} rotation={[CRANE_PITCH_RAD * 0.45, 0, 0]} geometry={CRANE_HOIST_GEOMS.plateNode} material={CRANE_HOIST_MATS.steelPlate} />
    <mesh position={[0, 5.47, -1.82]} rotation={[-CRANE_PITCH_RAD * 0.45, 0, 0]} geometry={CRANE_HOIST_GEOMS.plateNode} material={CRANE_HOIST_MATS.steelPlate} />
  </group>
));

/**
 * Complete Blender-Built 4-Axle Norwegian Mobile Crane (Mobilkran) with LIVE Inverse Kinematics & 4-Phase Truss Hoist!
 * - Slews turret & luffs/telescopes boom so BoomTipHead stays directly vertically above the load at every frame.
 * - Picks up each of the 17 prefabricated W-trusses from the ground delivery bundle, lifts & rotates it over the roof,
 *   lowers it smoothly onto the double top plates (exact handoff at u = 0.58), and retracts hook for the next truss!
 */
const MobileCraneInner: React.FC = () => {
  const { scene } = useGLTF('/models/mobile_crane.glb');
  const { cloned, baseStage3, baseTip, baseSheave } = useMemo(() => {
    const c = scene.clone(true);
    const hideStaticHoist = new Set([
      'HoistWire1',
      'HoistWire2',
      'HookBlock',
      'HookStripe',
      'HookShank',
      'Sling_A',
      'Sling_B',
    ]);
    c.traverse((obj) => {
      if (hideStaticHoist.has(obj.name)) {
        obj.visible = false;
      }
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const s3 = c.getObjectByName('BoomStage3');
    const tip = c.getObjectByName('BoomTipHead');
    const shv = c.getObjectByName('BoomSheave');
    return {
      cloned: c,
      baseStage3: s3 ? s3.position.clone() : new THREE.Vector3(),
      baseTip: tip ? tip.position.clone() : new THREE.Vector3(),
      baseSheave: shv ? shv.position.clone() : new THREE.Vector3(),
    };
  }, [scene]);

  const turretRef = useRef<THREE.Object3D | null>(null);
  const pivotRef = useRef<THREE.Object3D | null>(null);
  const stage3Ref = useRef<THREE.Object3D | null>(null);
  const tipRef = useRef<THREE.Object3D | null>(null);
  const sheaveRef = useRef<THREE.Object3D | null>(null);
  const extCurrRef = useRef(0);

  // Live world-space hoist assembly (wire, hook block, spreader beam, purple slings & suspended W-truss)
  const wireGroupRef = useRef<THREE.Group | null>(null);
  const hookGroupRef = useRef<THREE.Group | null>(null);
  const suspendedTrussRef = useRef<THREE.Group | null>(null);
  const stackItemsRef = useRef<(THREE.Group | null)[]>([]);
  const tipWorldVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!turretRef.current) {
      turretRef.current = cloned.getObjectByName('CraneTurret') ?? null;
      pivotRef.current = cloned.getObjectByName('CraneBoomPivot') ?? null;
      stage3Ref.current = cloned.getObjectByName('BoomStage3') ?? null;
      tipRef.current = cloned.getObjectByName('BoomTipHead') ?? null;
      sheaveRef.current = cloned.getObjectByName('BoomSheave') ?? null;
    }
    const turret = turretRef.current;
    const pivot = pivotRef.current;
    const tipObj = tipRef.current;
    if (!turret || !pivot || !tipObj) return;

    const p = liveBuildSync.stepProgress;
    const totalTrusses = CRANE_TRUSS_XS.length;
    const slice = 0.68 / totalTrusses;
    const isHoistingPhase = p < 0.68;
    const rawIdx = Math.min(totalTrusses - 1, Math.max(0, Math.floor(p / slice)));
    const u = isHoistingPhase ? THREE.MathUtils.clamp((p - rawIdx * slice) / slice, 0, 1) : 1;
    const tx = CRANE_TRUSS_XS[rawIdx];
    const t = state.clock.elapsedTime;

    // Update ground delivery bundle visibility (trusses shrink one-by-one as lifted!)
    const liftedCount = isHoistingPhase ? rawIdx + (u >= 0.06 ? 1 : 0) : totalTrusses;
    for (let i = 0; i < totalTrusses; i++) {
      const m = stackItemsRef.current[i];
      if (m) m.visible = i >= liftedCount;
    }

    // 4-phase realistic crane lift trajectory for truss #rawIdx:
    //   0.00..0.16: Hook & lift vertically off ground delivery bundle
    //   0.16..0.40: Slew & telescope smoothly across to roof slot (tx, 0) while rotating truss 90° -> 0°
    //   0.40..0.58: Precision lower straight down onto double top plates (eavesY = 4.22)
    //   0.58..1.00: Release truss (seamless handoff to FramingSteps!), raise empty hook & slew back to stack
    let targetX = CRANE_STACK_POS[0];
    let targetZ = CRANE_STACK_POS[2];
    let trussEavesY = CRANE_STACK_POS[1] + 0.16;
    let trussRotY = Math.PI / 2;
    let carryingTruss = false;
    let hookOffsetAboveEaves = 3.85; // Hook block height above truss eaves (truss ridge is +2.63 m, slings + spreader = +1.22 m)

    const smooth = (v: number) => v * v * (3 - 2 * v);

    if (!isHoistingPhase) {
      // Parked neatly after all 17 trusses are installed
      targetX = 2.8;
      targetZ = 3.8;
      trussEavesY = 6.2;
      carryingTruss = false;
    } else if (u < 0.16) {
      // Phase 1: Lift off ground stack
      const k = smooth(u / 0.16);
      targetX = CRANE_STACK_POS[0];
      targetZ = CRANE_STACK_POS[2];
      trussEavesY = THREE.MathUtils.lerp(CRANE_STACK_POS[1] + 0.16, CRANE_EAVES_Y + 1.45, k);
      trussRotY = Math.PI / 2;
      carryingTruss = u >= 0.04;
    } else if (u < 0.4) {
      // Phase 2: Slew & rotate in mid-air above roof
      const k = smooth((u - 0.16) / 0.24);
      targetX = THREE.MathUtils.lerp(CRANE_STACK_POS[0], tx, k);
      targetZ = THREE.MathUtils.lerp(CRANE_STACK_POS[2], 0, k);
      trussEavesY = CRANE_EAVES_Y + 1.45 + Math.sin(k * Math.PI) * 0.45;
      trussRotY = THREE.MathUtils.lerp(Math.PI / 2, 0, k);
      carryingTruss = true;
    } else if (u < 0.58) {
      // Phase 3: Lower gently onto double top plates (exact seat at eavesY = 4.22!)
      const k = smooth((u - 0.4) / 0.18);
      targetX = tx;
      targetZ = 0;
      trussEavesY = THREE.MathUtils.lerp(CRANE_EAVES_Y + 1.45, CRANE_EAVES_Y, k);
      trussRotY = 0;
      carryingTruss = true;
    } else if (u < 0.72) {
      // Phase 4a: Unhook & lift empty spreader clear of ridge
      const k = smooth((u - 0.58) / 0.14);
      targetX = tx;
      targetZ = 0;
      trussEavesY = THREE.MathUtils.lerp(CRANE_EAVES_Y + 0.35, CRANE_EAVES_Y + 1.8, k);
      trussRotY = 0;
      carryingTruss = false;
    } else {
      // Phase 4b: Slew empty hook back toward ground stack for next truss
      const k = smooth((u - 0.72) / 0.28);
      const nextStackX = CRANE_STACK_POS[0];
      const nextStackZ = CRANE_STACK_POS[2];
      targetX = THREE.MathUtils.lerp(tx, nextStackX, k);
      targetZ = THREE.MathUtils.lerp(0, nextStackZ, k);
      trussEavesY = THREE.MathUtils.lerp(CRANE_EAVES_Y + 1.8, CRANE_STACK_POS[1] + 0.35, k);
      trussRotY = THREE.MathUtils.lerp(0, Math.PI / 2, k);
      carryingTruss = false;
    }

    // Analytical Inverse Kinematics for CraneTurret (yaw), CraneBoomPivot (luff pitch) & BoomStage3 (telescope):
    const dx0 = targetX - 7.8;
    const dz0 = targetZ - 6.4;
    const cosInv = Math.cos(2.35);
    const sinInv = Math.sin(2.35);
    const localX = dx0 * cosInv + dz0 * sinInv;
    const localZ = -dx0 * sinInv + dz0 * cosInv;
    const relX = localX;
    const relZ = localZ + 0.55; // relative to CraneTurret local (0, -0.55)
    const desiredYaw = Math.atan2(relX, relZ);
    turret.rotation.y = THREE.MathUtils.lerp(turret.rotation.y, desiredYaw, 0.22);

    const horizFromPivot = Math.hypot(relX, relZ) + 1.15;
    const desiredTipWorldY = 11.4;
    const dyFromPivot = desiredTipWorldY - 1.64;
    const neededLen = Math.hypot(horizFromPivot, dyFromPivot);
    const neededAlpha = Math.atan2(dyFromPivot, horizFromPivot);
    const bakedAlpha = (47 * Math.PI) / 180;
    pivot.rotation.x = THREE.MathUtils.lerp(pivot.rotation.x, bakedAlpha - neededAlpha, 0.22);

    const desiredExt = THREE.MathUtils.clamp(neededLen - 13.65, -2.0, 4.8);
    extCurrRef.current = THREE.MathUtils.lerp(extCurrRef.current, desiredExt, 0.22);
    const ext = extCurrRef.current;
    const dirY = Math.sin(bakedAlpha);
    const dirZ = Math.cos(bakedAlpha);

    if (stage3Ref.current) {
      stage3Ref.current.position.set(baseStage3.x, baseStage3.y + dirY * ext, baseStage3.z + dirZ * ext);
    }
    tipObj.position.set(baseTip.x, baseTip.y + dirY * ext, baseTip.z + dirZ * ext);
    if (sheaveRef.current) {
      sheaveRef.current.position.set(baseSheave.x, baseSheave.y + dirY * ext, baseSheave.z + dirZ * ext);
    }

    // Read exact world-space BoomTipHead position so hoist cable connects 100% flush with zero gap!
    tipObj.updateWorldMatrix(true, false);
    tipObj.getWorldPosition(tipWorldVec);

    const hookY = Math.min(tipWorldVec.y - 0.65, trussEavesY + hookOffsetAboveEaves);
    const wireLen = Math.max(0.45, tipWorldVec.y - hookY);

    if (wireGroupRef.current) {
      wireGroupRef.current.position.set(tipWorldVec.x, hookY + wireLen / 2, tipWorldVec.z);
      wireGroupRef.current.scale.set(1, wireLen, 1);
    }
    if (hookGroupRef.current) {
      // Subtle damped pendulum sway while slewing in mid-air
      const sway = carryingTruss && u > 0.16 && u < 0.44 ? Math.sin(t * 4.5) * 0.022 : 0;
      hookGroupRef.current.position.set(tipWorldVec.x, hookY, tipWorldVec.z);
      hookGroupRef.current.rotation.set(sway, trussRotY, sway * 0.6);
    }
    if (suspendedTrussRef.current) {
      suspendedTrussRef.current.visible = carryingTruss;
    }
  });

  return (
    <group name="mobile-crane-system">
      {/* Grounded 4-Axle Mobile Crane Truck */}
      <group name="mobile-crane-complete" position={[7.8, -0.89, 6.4]} rotation={[0, -2.35, 0]}>
        <primitive object={cloned} />
      </group>

      {/* Ground Prefabricated W-Truss Delivery Bundle (shrinks 1-by-1 as crane lifts each truss!) */}
      <group name="ground-truss-bundle" position={CRANE_STACK_POS} rotation={[0, Math.PI / 2, 0]}>
        {/* Timber cribbing sleepers (strø) keeping truss bundle off gravel */}
        {[-2.4, 2.4].map((sz, si) => (
          <mesh key={`crib-${si}`} position={[0, 0.06, sz]} material={PROP_MATS.woodB} castShadow>
            <boxGeometry args={[1.45, 0.12, 0.14]} />
          </mesh>
        ))}
        {CRANE_TRUSS_XS.map((_, i) => (
          <group
            key={`stack-truss-${i}`}
            ref={(el) => {
              stackItemsRef.current[i] = el;
            }}
            position={[(i - 8) * 0.075, 0.12, 0]}
          >
            <HoistedWTrussMesh />
          </group>
        ))}
      </group>

      {/* Live Vertical Twin Steel Hoist Cables */}
      <group ref={wireGroupRef}>
        <mesh position={[-0.06, 0, 0]} geometry={CRANE_HOIST_GEOMS.wire} material={CRANE_HOIST_MATS.wireSteel} />
        <mesh position={[0.06, 0, 0]} geometry={CRANE_HOIST_GEOMS.wire} material={CRANE_HOIST_MATS.wireSteel} />
      </group>

      {/* Live Hook Block, Spreader Beam (Løfteåk), Downward Purple Slings & Suspended W-Truss! */}
      <group ref={hookGroupRef}>
        {/* Yellow/Black Hook Block */}
        <mesh position={[0, -0.18, 0]} material={CRANE_HOIST_MATS.hookYellow} castShadow>
          <boxGeometry args={[0.28, 0.42, 0.22]} />
        </mesh>
        <mesh position={[0, -0.18, 0]} material={CRANE_HOIST_MATS.hookBlack}>
          <boxGeometry args={[0.3, 0.12, 0.24]} />
        </mesh>
        <mesh position={[0, -0.46, 0]} material={CRANE_HOIST_MATS.hookBlack}>
          <cylinderGeometry args={[0.036, 0.036, 0.22, 10]} />
        </mesh>

        {/* Upper bridle slings connecting exact hook shank (0, -0.57, 0) to spreader beam shackles (0, -1.42, ±1.55) */}
        <mesh position={[0, -0.995, -0.775]} rotation={[-1.07, 0, 0]} geometry={CRANE_HOIST_GEOMS.sling} material={CRANE_HOIST_MATS.slingPurple} />
        <mesh position={[0, -0.995, 0.775]} rotation={[1.07, 0, 0]} geometry={CRANE_HOIST_GEOMS.sling} material={CRANE_HOIST_MATS.slingPurple} />
        <mesh position={[0, -1.42, 0]} geometry={CRANE_HOIST_GEOMS.spreader} material={CRANE_HOIST_MATS.spreaderYellow} castShadow />

        {/* Lower vertical lifting straps gripping both rafters of the W-truss cleanly at Y = -2.27 */}
        {[-1.55, 1.55].map((sz, si) => (
          <mesh key={`drop-sling-${si}`} position={[0, -1.87, sz]} material={CRANE_HOIST_MATS.slingPurple}>
            <cylinderGeometry args={[0.02, 0.02, 0.9, 8]} />
          </mesh>
        ))}

        {/* The Actual Suspended W-Truss hanging cleanly below the spreader beam! */}
        <group ref={suspendedTrussRef} position={[0, -3.85, 0]}>
          <HoistedWTrussMesh />
        </group>
      </group>
    </group>
  );
};

const CraneTrussHoist: React.FC = () => (
  <Suspense fallback={null}>
    <MobileCraneInner />
  </Suspense>
);

useGLTF.preload('/models/concrete_pump_truck.glb');
useGLTF.preload('/models/mobile_crane.glb');

/**
 * Norwegian EUR-Pallet stacked with Mineral Wool Insulation Bales / Building Supplies (Steps 8–12)
 */
const MaterialSupplyPallet: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position} rotation={[0, 0.2, 0]}>
    {/* Wooden EUR-pallet base */}
    <mesh position={[0, 0.07, 0]} material={PROP_MATS.woodB} castShadow receiveShadow>
      <boxGeometry args={[1.2, 0.14, 0.85]} />
    </mesh>
    {/* Stacked shrink-wrapped yellow mineral wool bales */}
    {[0.32, 0.68].map((by, bi) => (
      <React.Fragment key={`bale-${bi}`}>
        <mesh position={[-0.28, by, 0]} material={PROP_MATS.insulationWrap} castShadow>
          <boxGeometry args={[0.52, 0.32, 0.76]} />
        </mesh>
        <mesh position={[0.28, by, 0]} material={PROP_MATS.insulationWrap} castShadow>
          <boxGeometry args={[0.52, 0.32, 0.76]} />
        </mesh>
      </React.Fragment>
    ))}
    {/* Blue protective tarpaulin cap strapped on top */}
    <mesh position={[0, 0.86, 0]} material={PROP_MATS.blue} castShadow>
      <boxGeometry args={[1.14, 0.04, 0.82]} />
    </mesh>
  </group>
);

export const HouseSiteProps3D: React.FC<{ step: number }> = React.memo(({ step }) => (
  <group name="house-site-props">
    {/* Active Norwegian site infrastructure (steps 1–15, cleared for final Step 16 handover!) */}
    {step <= 15 && (
      <>
        <SitePowerAndHmsSign position={[-6.4, -0.89, 5.9]} />
        <WasteContainer position={[7.4, -0.89, -2.6]} />
      </>
    )}
    {/* Steps 1–3: Groundwork & Concrete Props + Step 3 Concrete Pump Boom */}
    {step <= 3 && (
      <>
        <LaserTripod position={[6.1, -0.89, 4.6]} />
        <Wheelbarrow position={[6.1, -0.89, 2.2]} />
      </>
    )}
    {step === 3 && <ConcretePumpBoom />}
    {/* Steps 4–8: Carpentry Sawhorse, Miter Saw & Lumber Stack + Yellow HMS Power Cable from TKS Cabinet + Step 8 Crane Hoist */}
    {step >= 4 && step <= 8 && (
      <>
        <CarpenterStation position={[0.6, -0.89, 5.9]} />
        <mesh position={[-2.9, -0.875, 5.9]} rotation={[0, 0, Math.PI / 2]} material={PROP_MATS.yellowBright}>
          <cylinderGeometry args={[0.014, 0.014, 6.8, 8]} />
        </mesh>
        <LaserTripod position={[5.9, -0.89, 4.5]} />
      </>
    )}
    {step === 8 && <CraneTrussHoist />}
    {/* Steps 9–11: Full Aluminum HMS Facade Scaffolding! */}
    {step >= 9 && step <= 11 && <FacadeScaffolding />}
    {/* Steps 8–12: EUR-Pallet with Shrink-Wrapped Mineral Wool & Supplies beside Gravel Pad */}
    {step >= 8 && step <= 12 && <MaterialSupplyPallet position={[6.55, -0.89, 4.15]} />}
    {/* Steps 12–15: Interior / Wetroom Buckets & Tools grounded flush on gravel pad */}
    {step >= 12 && step <= 15 && <TilerBuckets position={[6.05, -0.89, 2.95]} />}
  </group>
));

export const BathroomSiteProps3D: React.FC<{ step: number }> = React.memo(({ step }) => (
  <group name="bathroom-site-props" position={[0, -0.45, 0]}>
    {step <= 6 && <LaserTripod position={[1.48, -0.02, 1.35]} scale={0.78} />}
    {step >= 5 && step <= 9 && <TilerBuckets position={[1.55, -0.02, 0.25]} />}
  </group>
));
