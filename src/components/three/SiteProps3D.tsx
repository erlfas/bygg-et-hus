import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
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

/**
 * Overhead Concrete Pump Boom & Flexible Hose (Betongpumpe-slange) synced to Step 3.4 B30 Pour!
 */
const ConcretePumpBoom: React.FC = () => {
  const boomRef = useRef<THREE.Group | null>(null);
  const streamRef = useRef<THREE.Mesh | null>(null);

  useFrame((state) => {
    const p = liveBuildSync.stepProgress;
    const isPouring = p >= 0.76 && p < 0.995;
    if (boomRef.current) {
      const targetX = isPouring ? 5.6 + Math.sin(state.clock.elapsedTime * 1.4) * 1.8 : 6.4;
      const targetZ = isPouring ? 5.2 + Math.cos(state.clock.elapsedTime * 0.9) * 1.1 : 5.8;
      boomRef.current.position.x = THREE.MathUtils.lerp(boomRef.current.position.x, targetX, 0.08);
      boomRef.current.position.z = THREE.MathUtils.lerp(boomRef.current.position.z, targetZ, 0.08);
    }
    if (streamRef.current) {
      streamRef.current.visible = isPouring;
    }
  });

  return (
    <group ref={boomRef} name="concrete-pump-boom" position={[5.6, 0, 5.2]}>
      {/* Angled steel boom arm entering from site road */}
      <mesh position={[-1.4, 3.6, -1.6]} rotation={[0.45, 0.65, 0.42]} material={PROP_MATS.yellow} castShadow>
        <boxGeometry args={[0.24, 0.24, 5.4]} />
      </mesh>
      {/* Black flexible rubber pouring hose descending over the slab */}
      <mesh position={[-3.0, 1.85, -3.1]} rotation={[0.12, 0, -0.08]} material={PROP_MATS.rubber} castShadow>
        <cylinderGeometry args={[0.068, 0.068, 3.4, 12]} />
      </mesh>
      {/* Active pouring concrete stream tip (visible only during Phase 3.4 B30 pour!) */}
      <mesh ref={streamRef} position={[-3.14, 0.12, -3.28]} material={PROP_MATS.deck}>
        <cylinderGeometry args={[0.052, 0.11, 0.3, 12]} />
      </mesh>
    </group>
  );
};

/**
 * Overhead Mobile Crane Jib & Yellow Hoist Hook with Slings (Mobilkran løfteåk) synced to Step 8.1 W-Trusses!
 */
const CraneTrussHoist: React.FC = () => {
  const hoistRef = useRef<THREE.Group | null>(null);

  useFrame(() => {
    if (!hoistRef.current) return;
    const p = liveBuildSync.stepProgress;
    // Track across the 17 trusses (-4.8 -> +4.8) during Phase 8.1 (0..0.68), then retract cleanly upward!
    const trussFrac = Math.min(1, p / 0.68);
    const targetX = -4.6 + trussFrac * 9.2;
    const dipping = p < 0.68 ? Math.sin(trussFrac * 17 * Math.PI) * -0.45 : 0;
    const targetY = p < 0.68 ? 8.6 + dipping : 10.2;
    hoistRef.current.position.x = THREE.MathUtils.lerp(hoistRef.current.position.x, targetX, 0.12);
    hoistRef.current.position.y = THREE.MathUtils.lerp(hoistRef.current.position.y, targetY, 0.08);
  });

  return (
    <group ref={hoistRef} name="crane-truss-hoist" position={[0.2, 8.8, 0.4]}>
      {/* Crane boom tip */}
      <mesh position={[2.8, 1.4, 2.2]} rotation={[0.32, 0.72, -0.25]} material={PROP_MATS.yellowBright} castShadow>
        <boxGeometry args={[0.36, 0.36, 7.6]} />
      </mesh>
      {/* Wire rope cables */}
      <mesh position={[0, -0.75, 0]} material={PROP_MATS.steel}>
        <cylinderGeometry args={[0.014, 0.014, 1.5, 8]} />
      </mesh>
      {/* Yellow/Black Striped Hook Block */}
      <mesh position={[0, -1.55, 0]} material={PROP_MATS.yellow} castShadow>
        <boxGeometry args={[0.22, 0.34, 0.16]} />
      </mesh>
      {/* Purple textile lifting slings (løftestropp 2T) */}
      <mesh position={[0, -2.05, 0.48]} rotation={[0.46, 0, 0]} material={PROP_MATS.slingPurple}>
        <cylinderGeometry args={[0.016, 0.016, 1.12, 8]} />
      </mesh>
      <mesh position={[0, -2.05, -0.48]} rotation={[-0.46, 0, 0]} material={PROP_MATS.slingPurple}>
        <cylinderGeometry args={[0.016, 0.016, 1.12, 8]} />
      </mesh>
    </group>
  );
};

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
    {/* Steps 4–8: Carpentry Sawhorse, Miter Saw & Lumber Stack + Step 8 Crane Hoist */}
    {step >= 4 && step <= 8 && (
      <>
        <CarpenterStation position={[0.6, -0.89, 5.9]} />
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
