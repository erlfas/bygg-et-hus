import React from 'react';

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
        castShadow
      >
        <cylinderGeometry args={[0.012, 0.015, 1.18, 8]} />
        <meshStandardMaterial color="#eab308" metalness={0.5} roughness={0.35} />
      </mesh>
    ))}
    {/* Tripod head plate */}
    <mesh position={[0, 1.14, 0]}>
      <cylinderGeometry args={[0.07, 0.075, 0.04, 14]} />
      <meshStandardMaterial color="#1e293b" roughness={0.5} />
    </mesh>
    {/* Green Cross-Laser Unit */}
    <mesh position={[0, 1.22, 0]} castShadow>
      <boxGeometry args={[0.11, 0.13, 0.11]} />
      <meshStandardMaterial color="#0f172a" roughness={0.4} />
    </mesh>
    <mesh position={[0, 1.24, 0]}>
      <cylinderGeometry args={[0.042, 0.042, 0.05, 14]} />
      <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.6} />
    </mesh>
  </group>
);

/**
 * Norwegian Sawhorse Workbench + Kapp-/Gjærsag (Miter Saw) + Stacked 48×198 Timber Lumber Pile!
 */
const CarpenterStation: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    {/* Folding Workbench Deck */}
    <mesh position={[0, 0.82, 0]} castShadow receiveShadow>
      <boxGeometry args={[1.65, 0.06, 0.58]} />
      <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.45} />
    </mesh>
    {/* Four sawhorse legs */}
    {[
      [-0.72, -0.22],
      [0.72, -0.22],
      [-0.72, 0.22],
      [0.72, 0.22],
    ].map(([lx, lz], i) => (
      <mesh key={i} position={[lx, 0.4, lz]} castShadow>
        <boxGeometry args={[0.045, 0.82, 0.045]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
      </mesh>
    ))}
    {/* Miter Saw (Kapp-/gjærsag) */}
    <group position={[0, 0.85, 0]}>
      <mesh position={[0, 0.04, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.22, 0.06, 16]} />
        <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.22, -0.06]} rotation={[0.45, 0, 0]} castShadow>
        <boxGeometry args={[0.14, 0.3, 0.34]} />
        <meshStandardMaterial color="#0284c7" roughness={0.38} />
      </mesh>
      {/* Circular steel saw blade */}
      <mesh position={[0.08, 0.18, 0.04]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.12, 0.12, 0.008, 20]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.95} roughness={0.15} />
      </mesh>
    </group>

    {/* Stacked 48×198 C24 Timber Lumber Pile beside sawhorse */}
    <group position={[0, 0.14, 0.95]}>
      {[0, 0.065, 0.13, 0.195].map((y, row) => (
        <React.Fragment key={row}>
          <mesh position={[0, y, -0.12]} castShadow receiveShadow>
            <boxGeometry args={[2.6, 0.055, 0.19]} />
            <meshStandardMaterial color={row % 2 === 0 ? '#d8a665' : '#cca05c'} roughness={0.78} />
          </mesh>
          <mesh position={[0, y, 0.12]} castShadow receiveShadow>
            <boxGeometry args={[2.6, 0.055, 0.19]} />
            <meshStandardMaterial color={row % 2 === 0 ? '#cca05c' : '#d8a665'} roughness={0.78} />
          </mesh>
        </React.Fragment>
      ))}
    </group>

    {/* Yellow Cordless Tool Case */}
    <mesh position={[-1.2, 0.16, 0.1]} castShadow>
      <boxGeometry args={[0.44, 0.3, 0.32]} />
      <meshStandardMaterial color="#eab308" roughness={0.42} />
    </mesh>
  </group>
);

/**
 * Concrete Wheelbarrow (Trillebår)
 */
const Wheelbarrow: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position} rotation={[0, 0.45, 0]}>
    <mesh position={[0, 0.48, 0]} castShadow>
      <boxGeometry args={[0.82, 0.32, 0.56]} />
      <meshStandardMaterial color="#f97316" metalness={0.35} roughness={0.45} />
    </mesh>
    {/* Rubber front tire */}
    <mesh position={[0.46, 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.18, 0.18, 0.09, 16]} />
      <meshStandardMaterial color="#18181b" roughness={0.9} />
    </mesh>
    {/* Handles & support legs */}
    {[-0.22, 0.22].map((z, i) => (
      <React.Fragment key={i}>
        <mesh position={[-0.35, 0.42, z]} rotation={[0, 0, 0.15]}>
          <cylinderGeometry args={[0.016, 0.016, 1.05, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.7} />
        </mesh>
        <mesh position={[-0.22, 0.22, z]}>
          <boxGeometry args={[0.03, 0.4, 0.03]} />
          <meshStandardMaterial color="#475569" metalness={0.7} />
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
  const decksY = [2.2, 4.4];
  return (
    <group name="facade-scaffolding" position={[0, -0.45, 4.65]}>
      {/* Vertical Aluminum Frames */}
      {postXs.map((x) => (
        <group key={`sp-${x}`} position={[x, 0, 0]}>
          <mesh position={[0, 2.95, -0.38]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 5.9, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
          </mesh>
          <mesh position={[0, 2.95, 0.38]} castShadow>
            <cylinderGeometry args={[0.024, 0.024, 5.9, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.82} roughness={0.28} />
          </mesh>
        </group>
      ))}

      {/* Wooden / Anti-Slip Work Decks + HMS Safety Guardrails (1.0 m) + Toe-Boards */}
      {decksY.map((dy) => (
        <group key={`sd-${dy}`} position={[0.1, dy, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[9.2, 0.06, 0.78]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.75} />
          </mesh>
          {/* Yellow HMS Toe-board (fotlist) */}
          <mesh position={[0, 0.1, 0.37]}>
            <boxGeometry args={[9.2, 0.14, 0.025]} />
            <meshStandardMaterial color="#eab308" roughness={0.5} />
          </mesh>
          {/* Mid & Top Safety Guardrails */}
          <mesh position={[0, 0.55, 0.38]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 9.2, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.28} />
          </mesh>
          <mesh position={[0, 1.02, 0.38]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.018, 0.018, 9.2, 8]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.8} roughness={0.28} />
          </mesh>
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
    <mesh position={[0, 0.16, 0]} castShadow>
      <cylinderGeometry args={[0.14, 0.12, 0.32, 16]} />
      <meshStandardMaterial color="#0284c7" roughness={0.38} />
    </mesh>
    <mesh position={[0, 0.325, 0]}>
      <cylinderGeometry args={[0.145, 0.145, 0.025, 16]} />
      <meshStandardMaterial color="#f8fafc" roughness={0.45} />
    </mesh>
    {/* C2TE S1 Flexible Tile Adhesive Bag */}
    <mesh position={[0.36, 0.07, 0.05]} rotation={[0, 0.25, 0]} castShadow>
      <boxGeometry args={[0.34, 0.13, 0.46]} />
      <meshStandardMaterial color="#e2e8f0" roughness={0.85} />
    </mesh>
    {/* Manual Tile Cutter (Fliskutter) */}
    <group position={[-0.42, 0.04, 0.12]} rotation={[0, -0.35, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.2, 0.04, 0.68]} />
        <meshStandardMaterial color="#dc2626" metalness={0.45} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[0.02, 0.02, 0.62]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.9} roughness={0.2} />
      </mesh>
    </group>
  </group>
);

export const HouseSiteProps3D: React.FC<{ step: number }> = ({ step }) => (
  <group name="house-site-props">
    {/* Steps 1–3: Groundwork & Concrete Props */}
    {step <= 3 && (
      <>
        <LaserTripod position={[6.1, -0.65, 4.6]} />
        <Wheelbarrow position={[6.1, -0.65, 2.2]} />
      </>
    )}
    {/* Steps 4–8: Carpentry Sawhorse, Miter Saw & Lumber Stack */}
    {step >= 4 && step <= 8 && (
      <>
        <CarpenterStation position={[0.6, -0.45, 5.9]} />
        <LaserTripod position={[5.9, -0.45, 4.5]} />
      </>
    )}
    {/* Steps 9–11: Full Aluminum HMS Facade Scaffolding! */}
    {step >= 9 && step <= 11 && <FacadeScaffolding />}
    {/* Steps 12–15: Interior / Wetroom Buckets & Tools */}
    {step >= 12 && step <= 15 && <TilerBuckets position={[5.6, -0.45, 3.6]} />}
  </group>
);

export const BathroomSiteProps3D: React.FC<{ step: number }> = ({ step }) => (
  <group name="bathroom-site-props" position={[0, -0.45, 0]}>
    {step <= 6 && <LaserTripod position={[1.48, -0.02, 1.35]} scale={0.78} />}
    {step >= 5 && step <= 9 && <TilerBuckets position={[1.55, -0.02, 0.25]} />}
  </group>
);
