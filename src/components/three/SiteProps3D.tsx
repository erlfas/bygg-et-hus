import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { liveBuildSync } from './constructionSync';
import { getStepMaterialDepots, MaterialDepotSpec, MaterialPileVisualKind } from '../../data/materialDepots';
import { createProceduralColorTexture } from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import {
  PREVAILING_WIND_YAW_RAD,
  VERTEX_WIND_PRESETS,
  applyVertexWind,
  getVertexWindDepthMaterial,
} from './vertexWind';
import {
  createFlowingConcreteJetMaterial,
  createParabolicConcreteStreamGeometry,
  getStep3PourProgressU,
  getStep3PumpNozzleTarget,
  sampleConcretePourSurfaceY,
  sampleParabolicConcreteJetPoint,
  stepSharedConcretePourClock,
  updateParabolicConcreteStreamGeometry,
} from './concretePourPhysics';

const PROP_GEOMS = {
  scaffPost: new THREE.CylinderGeometry(0.024, 0.024, 6.34, 8),
  scaffPostGable: new THREE.CylinderGeometry(0.024, 0.024, 4.12, 8),
  scaffFoot: new THREE.BoxGeometry(0.16, 0.026, 0.16),
  scaffLadderRung: new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8),
  scaffRailLong: new THREE.CylinderGeometry(0.018, 0.018, 9.2, 8),
  scaffRailGable: new THREE.CylinderGeometry(0.018, 0.018, 9.36, 8),
  scaffRailEnd: new THREE.CylinderGeometry(0.018, 0.018, 0.76, 8),
  lumberBoard: new THREE.BoxGeometry(2.6, 0.055, 0.19),
  // 3D open-ended tapered conical HMS construction windsock (vindpølse) pinned at intake ring x = 0, trailing +0.78 m
  hmsWindsock: (() => {
    const g = new THREE.CylinderGeometry(0.036, 0.086, 0.78, 12, 16, true);
    g.rotateZ(-Math.PI / 2);
    g.translate(0.39, 0, 0);
    return g;
  })(),
  windsockRing: (() => {
    const g = new THREE.TorusGeometry(0.088, 0.009, 8, 18);
    g.rotateY(Math.PI / 2);
    return g;
  })(),
  // Subdivided 4-corner-tied HMS facade scaffolding weather-net banner (2.36 x 0.66 m)
  scaffBanner: new THREE.PlaneGeometry(2.36, 0.66, 18, 6),
};

const WINDSOCK_STRIPE_TEX = createProceduralColorTexture(128, 1, 1, (_u, v) => {
  // 5 alternating high-visibility aviation/HMS orange & white bands along windsock cylinder V axis
  const band = Math.floor(v * 5) % 2;
  return band === 0 ? [249, 108, 22] : [246, 248, 252];
});

const SCAFF_BANNER_TEX = createProceduralColorTexture(256, 1, 1, (u, v) => {
  const border = u < 0.03 || u > 0.97 || v < 0.07 || v > 0.93;
  if (border) return [234, 179, 8];
  const stripe = v > 0.74 ? 1 : 0;
  return stripe ? [2, 132, 199] : [241, 245, 249];
});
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
  laserGreen: new THREE.MeshStandardMaterial({
    color: '#bbf7d0',
    emissive: '#22c55e',
    emissiveIntensity: 3.8,
  }),
  worklightLed: new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde047',
    emissiveIntensity: 4.2,
  }),
  statusRedLed: new THREE.MeshStandardMaterial({
    color: '#fee2e2',
    emissive: '#ef4444',
    emissiveIntensity: 3.6,
  }),
  insulationWrap: new THREE.MeshStandardMaterial({ color: '#e5be43', roughness: 0.72 }),
  hmsWindsockFabric: applyVertexWind(
    applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({
        map: WINDSOCK_STRIPE_TEX,
        roughness: 0.52,
        side: THREE.DoubleSide,
      }),
      { ...SSS_PRESETS.wovenTextile, scatterColor: '#fb923c', translucency: 0.62, thinPass: 0.28 }
    ),
    VERTEX_WIND_PRESETS.hmsWindsock
  ),
  scaffBannerFabric: applyVertexWind(
    applySubsurfaceScattering(
      new THREE.MeshStandardMaterial({
        map: SCAFF_BANNER_TEX,
        roughness: 0.58,
        side: THREE.DoubleSide,
      }),
      { ...SSS_PRESETS.wovenTextile, scatterColor: '#e2e8f0', translucency: 0.42, thinPass: 0.18 }
    ),
    VERTEX_WIND_PRESETS.scaffoldingBanner
  ),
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
 * Complete 4-Facade Norwegian Aluminum Perimeter Scaffolding (Rundtstillas — Byggforsk 520.212 / Arbeidstilsynet § 17-20):
 * - South (+Z = 5.10) & North (-Z = -5.05) 2-tier eaves towers (decks at Y = 2.10 m & Y = 4.00 m, clear outside ±4.645 m gutters)
 * - East (+X = 5.48) & West (-X = -5.48) 1-tier gable runs (deck at Y = 2.10 m, posts topping out at Y = 3.22 m well below Y = 4.22 m roof eaves)
 * Guarantees every elevated roofer/carpenter AND every elevated material pallet (`s9-scaff-*`, `s10-scaff-*`) rests on solid grounded scaffolding!
 */
const FacadeScaffolding: React.FC = () => {
  const postXs = [-4.4, -2.0, 0.4, 2.8, 4.6];
  const gablePostZs = [-4.5, -2.25, 0.0, 2.25, 4.5];
  // World deck elevations: -0.45 + 2.55 = 2.10 m (top = 2.13 m) & -0.45 + 4.45 = 4.00 m (top = 4.03 m)
  const decksY = [2.55, 4.45];

  return (
    <group name="perimeter-facade-scaffolding">
      {/* 1. SOUTH (+Z = 5.10) & NORTH (-Z = -5.05) 2-TIER EAVES SCAFFOLDING RUNS */}
      {(
        [
          { zCenter: 5.1, outSign: 1, tag: 'south' },
          { zCenter: -5.05, outSign: -1, tag: 'north' },
        ] as const
      ).map(({ zCenter, outSign, tag }) => (
        <group key={`scaff-${tag}`} name={`facade-scaffolding-${tag}`} position={[0, -0.45, zCenter]}>
          {postXs.map((x) => (
            <group key={`sp-${tag}-${x}`} position={[x, 0, 0]}>
              <mesh position={[0, 2.73, -0.38]} geometry={PROP_GEOMS.scaffPost} material={PROP_MATS.alu} castShadow />
              <mesh position={[0, 2.73, 0.38]} geometry={PROP_GEOMS.scaffPost} material={PROP_MATS.alu} castShadow />
              <mesh position={[0, -0.43, -0.38]} geometry={PROP_GEOMS.scaffFoot} material={PROP_MATS.steel} />
              <mesh position={[0, -0.43, 0.38]} geometry={PROP_GEOMS.scaffFoot} material={PROP_MATS.steel} />
            </group>
          ))}
          {[-3.2, 3.7].map((bx, bi) => (
            <React.Fragment key={`diag-${tag}-${bi}`}>
              <mesh position={[bx, 1.35, outSign * 0.38]} rotation={[0, 0, bi === 0 ? -0.78 : 0.72]} material={PROP_MATS.alu}>
                <cylinderGeometry args={[0.016, 0.016, 2.95, 8]} />
              </mesh>
              <mesh position={[bx, 3.5, outSign * 0.38]} rotation={[0, 0, bi === 0 ? 0.78 : -0.72]} material={PROP_MATS.alu}>
                <cylinderGeometry args={[0.016, 0.016, 2.75, 8]} />
              </mesh>
            </React.Fragment>
          ))}
          {[-4.4, 0.4, 4.6].map((ax, ai) => (
            <mesh key={`stie-${tag}-${ai}`} position={[ax, 2.68, -outSign * 0.77]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.steel}>
              <cylinderGeometry args={[0.02, 0.02, 0.8, 8]} />
            </mesh>
          ))}
          {outSign === 1 && (
            <>
              <mesh position={[4.15, 1.85, 0.45]} material={PROP_MATS.greenBody}>
                <boxGeometry args={[0.14, 0.24, 0.014]} />
              </mesh>
              <mesh
                position={[0.1, decksY[0] + 0.66, 0.405]}
                geometry={PROP_GEOMS.scaffBanner}
                material={PROP_MATS.scaffBannerFabric}
                customDepthMaterial={getVertexWindDepthMaterial(PROP_MATS.scaffBannerFabric) ?? undefined}
                castShadow
                receiveShadow
              />
            </>
          )}
          <group name={`scaffolding-access-ladder-${tag}`} position={[4.15, 0, outSign * 0.42]}>
            {[-0.18, 0.18].map((rx, ri) => (
              <mesh key={`lr-${tag}-${ri}`} position={[rx, 2.15, 0]} material={PROP_MATS.alu}>
                <cylinderGeometry args={[0.016, 0.016, 5.15, 8]} />
              </mesh>
            ))}
            {SCAFF_LADDER_RUNGS.map((i) => (
              <mesh
                key={`srg-${tag}-${i}`}
                position={[0, -0.15 + i * 0.34, 0]}
                rotation={[0, 0, Math.PI / 2]}
                geometry={PROP_GEOMS.scaffLadderRung}
                material={PROP_MATS.alu}
              />
            ))}
          </group>
          {decksY.map((dy) => (
            <group key={`sd-${tag}-${dy}`} position={[0.1, dy, 0]}>
              <mesh material={PROP_MATS.deck} castShadow receiveShadow>
                <boxGeometry args={[9.2, 0.06, 0.78]} />
              </mesh>
              <mesh position={[0, 0.1, outSign * 0.37]} material={PROP_MATS.yellow}>
                <boxGeometry args={[9.2, 0.14, 0.025]} />
              </mesh>
              <mesh position={[0, 0.55, outSign * 0.38]} rotation={[0, 0, Math.PI / 2]} geometry={PROP_GEOMS.scaffRailLong} material={PROP_MATS.alu} />
              <mesh position={[0, 1.02, outSign * 0.38]} rotation={[0, 0, Math.PI / 2]} geometry={PROP_GEOMS.scaffRailLong} material={PROP_MATS.alu} />
              {[-4.58, 4.58].map((ex, ei) => (
                <group key={`endrail-${tag}-${dy}-${ei}`} position={[ex, 0, 0]}>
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
      ))}

      {/* 2. EAST (+X = 5.48) & WEST (-X = -5.48) 1-TIER GABLE SCAFFOLDING RUNS (deck top Y = 2.13 m, stays > 1.0 m below gable roof overhang!) */}
      {(
        [
          { xCenter: 5.48, outSign: 1, tag: 'east' },
          { xCenter: -5.48, outSign: -1, tag: 'west' },
        ] as const
      ).map(({ xCenter, outSign, tag }) => (
        <group key={`scaff-${tag}`} name={`facade-scaffolding-${tag}`} position={[xCenter, -0.45, 0.02]}>
          {gablePostZs.map((z) => (
            <group key={`gp-${tag}-${z}`} position={[0, 0, z]}>
              <mesh position={[-0.38, 1.62, 0]} geometry={PROP_GEOMS.scaffPostGable} material={PROP_MATS.alu} castShadow />
              <mesh position={[0.38, 1.62, 0]} geometry={PROP_GEOMS.scaffPostGable} material={PROP_MATS.alu} castShadow />
              <mesh position={[-0.38, -0.43, 0]} geometry={PROP_GEOMS.scaffFoot} material={PROP_MATS.steel} />
              <mesh position={[0.38, -0.43, 0]} geometry={PROP_GEOMS.scaffFoot} material={PROP_MATS.steel} />
            </group>
          ))}
          {[-2.25, 2.25].map((az, ai) => (
            <mesh key={`gtie-${tag}-${ai}`} position={[-outSign * 0.62, 2.48, az]} rotation={[0, 0, Math.PI / 2]} material={PROP_MATS.steel}>
              <cylinderGeometry args={[0.02, 0.02, 0.56, 8]} />
            </mesh>
          ))}
          <group position={[0, 2.55, 0]}>
            <mesh material={PROP_MATS.deck} castShadow receiveShadow>
              <boxGeometry args={[0.78, 0.06, 9.36]} />
            </mesh>
            <mesh position={[outSign * 0.37, 0.1, 0]} material={PROP_MATS.yellow}>
              <boxGeometry args={[0.025, 0.14, 9.36]} />
            </mesh>
            <mesh position={[outSign * 0.38, 0.55, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={PROP_GEOMS.scaffRailGable} material={PROP_MATS.alu} />
            <mesh position={[outSign * 0.38, 1.02, 0]} rotation={[Math.PI / 2, 0, 0]} geometry={PROP_GEOMS.scaffRailGable} material={PROP_MATS.alu} />
          </group>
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
    {/* HDR Emissive 400V Power & RCD Status Indicator LEDs on Byggestrømskap Door */}
    <mesh position={[-0.12, 1.24, 0.158]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.laserGreen}>
      <cylinderGeometry args={[0.016, 0.016, 0.014, 12]} />
    </mesh>
    <mesh position={[-0.06, 1.24, 0.158]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.statusRedLed}>
      <cylinderGeometry args={[0.016, 0.016, 0.014, 12]} />
    </mesh>

    {/* Telescopic Yellow Tripod 50W LED Site Worklight (Arbeidslampe) aimed toward the building slab */}
    <group position={[-0.52, 0, 0.06]} rotation={[0, -0.58, 0]}>
      {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang, li) => (
        <mesh
          key={`wl-leg-${li}`}
          position={[Math.cos(ang) * 0.14, 0.28, Math.sin(ang) * 0.14]}
          rotation={[Math.sin(ang) * 0.28, 0, -Math.cos(ang) * 0.28]}
          material={PROP_MATS.yellow}
          castShadow
        >
          <cylinderGeometry args={[0.011, 0.013, 0.62, 8]} />
        </mesh>
      ))}
      <mesh position={[0, 0.96, 0]} material={PROP_MATS.yellow} castShadow>
        <cylinderGeometry args={[0.014, 0.018, 1.28, 10]} />
      </mesh>
      {/* Die-cast floodlight housing + HDR emissive LED COB array */}
      <group position={[0, 1.62, 0]} rotation={[0.24, 0, 0]}>
        <mesh material={PROP_MATS.deepSlate} castShadow>
          <boxGeometry args={[0.26, 0.19, 0.055]} />
        </mesh>
        <mesh position={[0, 0, 0.029]} material={PROP_MATS.worklightLed}>
          <planeGeometry args={[0.21, 0.14]} />
        </mesh>
      </group>
    </group>
    {/* Red CEE power sockets */}
    {[-0.1, 0.1].map((sx, i) => (
      <mesh key={i} position={[sx, 0.72, 0.12]} rotation={[Math.PI / 2, 0, 0]} material={PROP_MATS.red}>
        <cylinderGeometry args={[0.032, 0.032, 0.06, 10]} />
      </mesh>
    ))}

    {/* Norwegian HMS Mandatory PPE Signboard (Verneutstyr påbudt) + Mast-Top HMS Windsock (Vindpølse) */}
    <group position={[0.9, 0, 0.15]}>
      <mesh position={[0, 1.24, 0]} material={PROP_MATS.alu} castShadow>
        <cylinderGeometry args={[0.022, 0.022, 2.48, 8]} />
      </mesh>
      {/* Swivel intake hoop + 3D striped orange/white HMS windsock undulating in prevailing Nordic wind */}
      <group position={[0, 2.42, 0]} rotation={[0, PREVAILING_WIND_YAW_RAD, 0]}>
        <mesh position={[0.03, 0, 0]} geometry={PROP_GEOMS.windsockRing} material={PROP_MATS.steel} castShadow />
        <mesh
          position={[0.035, 0, 0]}
          geometry={PROP_GEOMS.hmsWindsock}
          material={PROP_MATS.hmsWindsockFabric}
          customDepthMaterial={getVertexWindDepthMaterial(PROP_MATS.hmsWindsockFabric) ?? undefined}
          castShadow
        />
      </group>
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
  wetConcreteGlob: new THREE.MeshStandardMaterial({ color: '#abb4c2', roughness: 0.2, metalness: 0.06 }),
  wetConcreteSplash: new THREE.MeshStandardMaterial({ color: '#c4ccd8', roughness: 0.18, metalness: 0.05 }),
  splashRingA: new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.2,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  }),
  splashRingB: new THREE.MeshStandardMaterial({
    color: '#94a3b8',
    roughness: 0.22,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  }),
};
const POUR_DROP_GEOM = new THREE.SphereGeometry(0.044, 8, 8);
const POUR_SPLASH_RING_GEOM = new THREE.RingGeometry(0.18, 0.34, 24);
const POUR_STREAM_GLOB_COUNT = 16;
const POUR_SPLASH_DROP_COUNT = 12;
const POUR_TOTAL_DROP_INDICES = Array.from(
  { length: POUR_STREAM_GLOB_COUNT + POUR_SPLASH_DROP_COUNT },
  (_, i) => i
);

const PUMP_TRUCK_POS: [number, number, number] = [7.6, -0.89, 6.2];
const PUMP_TRUCK_ROT_Y = -2.35;
const PUMP_BASE_ARM_LENS = [4.632494, 3.705401, 2.54951] as const;
const PUMP_IK_ARM_LENS = [5.85, 5.05, 3.85] as const;
const PUMP_PIPE_OFF_X = [0.221, 0.1885, 0.156] as const;
const PUMP_HOSE_BASE_LEN = 3.1;
const DOWN_AXIS_LOCAL = new THREE.Vector3(0, -1, 0);

/**
 * Complete Blender-Built 4-Axle Norwegian Concrete Pump Truck (Betongpumpebil) with Active Spreading Z-Boom IK
 * & Visible Parabolic Pressurized B30 Concrete Spray Stream!
 * - Articulates `PumpBoomTurret`, `BoomArm_0..2`, `DeliveryPipe_0..2`, `BoomJoint_0..2`, `PumpLiftCyl/Rod`,
 *   `HoseCoupling`, and angled flexible `PouringHose` so the crane boom visibly sweeps around in spreading arcs
 *   (`spredebevegelse`) distributing concrete across all 4 bays of the 9.58 × 7.68 m foundation basin.
 * - Shoots a scrolling, pulsating 16-ring parabolic 3D B30 concrete jet (~1.3 m drop + 0.35–0.65 m spray throw)
 *   coaxially out of the tilted rubber hose mouth, accompanied by 28 flying concrete globs/droplets and
 *   expanding aerated cement-slurry splash rings right on top of the rising 3D concrete mound!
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

  const parabolicStreamGeom = useMemo(() => createParabolicConcreteStreamGeometry(), []);
  const jetFlowBundle = useMemo(() => createFlowingConcreteJetMaterial(), []);

  useEffect(() => {
    return () => {
      parabolicStreamGeom.dispose();
      jetFlowBundle.material.dispose();
      jetFlowBundle.texture.dispose();
    };
  }, [parabolicStreamGeom, jetFlowBundle]);

  const rigRefs = useRef<{
    turret: THREE.Object3D | null;
    arms: (THREE.Object3D | null)[];
    pipes: (THREE.Object3D | null)[];
    joints: (THREE.Object3D | null)[];
    coupling: THREE.Object3D | null;
    hose: THREE.Object3D | null;
    liftCyl: THREE.Object3D | null;
    liftRod: THREE.Object3D | null;
    ready: boolean;
  }>({
    turret: null,
    arms: [null, null, null],
    pipes: [null, null, null],
    joints: [null, null, null],
    coupling: null,
    hose: null,
    liftCyl: null,
    liftRod: null,
    ready: false,
  });

  const smoothStateRef = useRef({
    initialized: false,
    hoseTopX: -3.5,
    hoseTopY: 3.9,
    hoseTopZ: -2.8,
    mouthX: -3.9,
    mouthY: 1.28,
    mouthZ: -3.1,
    impactX: -4.0,
    impactZ: -3.18,
  });

  const worldStreamGroupRef = useRef<THREE.Group | null>(null);
  const splashRingARef = useRef<THREE.Mesh | null>(null);
  const splashRingBRef = useRef<THREE.Mesh | null>(null);
  const dropsRef = useRef<(THREE.Mesh | null)[]>([]);

  const hoseVecLocal = useMemo(() => new THREE.Vector3(), []);
  const hoseDirLocal = useMemo(() => new THREE.Vector3(), []);
  const hoseQuatLocal = useMemo(() => new THREE.Quaternion(), []);
  const jetSampleVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, rawDelta) => {
    const rig = rigRefs.current;
    if (!rig.ready) {
      rig.turret = cloned.getObjectByName('PumpBoomTurret') ?? null;
      rig.arms = [
        cloned.getObjectByName('BoomArm_0') ?? null,
        cloned.getObjectByName('BoomArm_1') ?? null,
        cloned.getObjectByName('BoomArm_2') ?? null,
      ];
      rig.pipes = [
        cloned.getObjectByName('DeliveryPipe_0') ?? null,
        cloned.getObjectByName('DeliveryPipe_1') ?? null,
        cloned.getObjectByName('DeliveryPipe_2') ?? null,
      ];
      rig.joints = [
        cloned.getObjectByName('BoomJoint_0') ?? null,
        cloned.getObjectByName('BoomJoint_1') ?? null,
        cloned.getObjectByName('BoomJoint_2') ?? null,
      ];
      rig.coupling = cloned.getObjectByName('HoseCoupling') ?? null;
      rig.hose = cloned.getObjectByName('PouringHose') ?? null;
      rig.liftCyl = cloned.getObjectByName('PumpLiftCyl') ?? null;
      rig.liftRod = cloned.getObjectByName('PumpLiftRod') ?? null;
      rig.ready = Boolean(rig.turret);
    }

    const turret = rig.turret;
    if (!turret) return;

    const dt = Math.min(rawDelta, 0.05);
    const pourAnimSec = stepSharedConcretePourClock(state.clock.elapsedTime, dt, liveBuildSync.playing);
    const pourU = getStep3PourProgressU(liveBuildSync.stepProgress);
    const target = getStep3PumpNozzleTarget(pourU, pourAnimSec);

    // Smooth hydraulic damping so rapid spreading reversals feel weighty and fluid
    const sm = smoothStateRef.current;
    const alpha = !sm.initialized || !liveBuildSync.playing ? 1.0 : 1 - Math.exp(-9.5 * dt);
    sm.hoseTopX = THREE.MathUtils.lerp(sm.hoseTopX, target.hoseTopX, alpha);
    sm.hoseTopY = THREE.MathUtils.lerp(sm.hoseTopY, target.hoseTopY, alpha);
    sm.hoseTopZ = THREE.MathUtils.lerp(sm.hoseTopZ, target.hoseTopZ, alpha);
    sm.mouthX = THREE.MathUtils.lerp(sm.mouthX, target.mouthX, alpha);
    sm.mouthY = THREE.MathUtils.lerp(sm.mouthY, target.mouthY, alpha);
    sm.mouthZ = THREE.MathUtils.lerp(sm.mouthZ, target.mouthZ, alpha);
    sm.impactX = THREE.MathUtils.lerp(sm.impactX, target.x, alpha);
    sm.impactZ = THREE.MathUtils.lerp(sm.impactZ, target.z, alpha);
    sm.initialized = true;

    // Transform desired world-space hose coupling (sm.hoseTopX, sm.hoseTopY, sm.hoseTopZ) into PumpBoomTurret plane
    const cosInv = Math.cos(-PUMP_TRUCK_ROT_Y);
    const sinInv = Math.sin(-PUMP_TRUCK_ROT_Y);
    const dxTop = sm.hoseTopX - PUMP_TRUCK_POS[0];
    const dzTop = sm.hoseTopZ - PUMP_TRUCK_POS[2];
    const topTruckX = dxTop * cosInv + dzTop * sinInv;
    const topTruckZ = -dxTop * sinInv + dzTop * cosInv;
    const relTopX = topTruckX;
    const relTopZ = topTruckZ - 0.85; // PumpBoomTurret sits at truck-local (0, 1.12, 0.85)

    const turretYaw = Math.atan2(relTopX, relTopZ);
    const p3Z = THREE.MathUtils.clamp(Math.hypot(relTopX, relTopZ), 3.25, 14.3);
    const turretWorldY = PUMP_TRUCK_POS[1] + 1.12; // +0.23 m
    const couplingLocalY = sm.hoseTopY - turretWorldY;
    const p3Y = couplingLocalY + 0.08;

    turret.rotation.y = turretYaw;

    // 3-link analytical Z-boom IK in PumpBoomTurret's vertical (Y, Z) plane
    const [L0, L1, L2] = PUMP_IK_ARM_LENS;
    const p0Y = 1.45;
    const p0Z = 0.0;

    const reachFrac = THREE.MathUtils.clamp((p3Z - 3.8) / (14.0 - 3.8), 0, 1);
    const jibDownAngle = THREE.MathUtils.lerp(0.68, 0.23, reachFrac);
    const p2Y = p3Y + L2 * Math.sin(jibDownAngle);
    const p2Z = p3Z - L2 * Math.cos(jibDownAngle);

    const d20Y = p2Y - p0Y;
    const d20Z = p2Z - p0Z;
    const dist20 = Math.max(0.85, Math.min(L0 + L1 - 0.04, Math.hypot(d20Z, d20Y)));
    const cosBeta = THREE.MathUtils.clamp(
      (L0 * L0 + dist20 * dist20 - L1 * L1) / (2 * L0 * dist20),
      -0.999,
      0.999
    );
    const theta0 = Math.atan2(d20Y, d20Z) + Math.acos(cosBeta);
    const p1Y = p0Y + L0 * Math.sin(theta0);
    const p1Z = p0Z + L0 * Math.cos(theta0);

    const ptsY = [p0Y, p1Y, p2Y, p3Y];
    const ptsZ = [p0Z, p1Z, p2Z, p3Z];

    for (let i = 0; i < 3; i++) {
      const yA = ptsY[i];
      const zA = ptsZ[i];
      const yB = ptsY[i + 1];
      const zB = ptsZ[i + 1];
      const segDY = yB - yA;
      const segDZ = zB - zA;
      const segLen = Math.max(0.2, Math.hypot(segDZ, segDY));
      const pitch = Math.atan2(segDY, segDZ);
      const midY = (yA + yB) * 0.5;
      const midZ = (zA + zB) * 0.5;
      const lenScale = segLen / PUMP_BASE_ARM_LENS[i];

      const arm = rig.arms[i];
      if (arm) {
        arm.position.set(0, midY, midZ);
        arm.rotation.set(-pitch, 0, 0);
        arm.scale.set(1, 1, lenScale);
      }
      const pipe = rig.pipes[i];
      if (pipe) {
        pipe.position.set(PUMP_PIPE_OFF_X[i], midY - 0.04, midZ);
        pipe.rotation.set(Math.PI / 2 - pitch, 0, 0);
        pipe.scale.set(1, lenScale, 1);
      }
      const joint = rig.joints[i];
      if (joint) {
        joint.position.set(0, yB, zB);
      }
    }

    if (rig.liftCyl && rig.liftRod) {
      const cylBaseY = 1.55;
      const cylBaseZ = 0.32;
      const attY = p0Y + (p1Y - p0Y) * 0.42 - 0.14;
      const attZ = p0Z + (p1Z - p0Z) * 0.42;
      const cylPitch = Math.atan2(attY - cylBaseY, attZ - cylBaseZ);
      rig.liftCyl.position.set(
        0,
        THREE.MathUtils.lerp(cylBaseY, attY, 0.38),
        THREE.MathUtils.lerp(cylBaseZ, attZ, 0.38)
      );
      rig.liftCyl.rotation.set(Math.PI / 2 - cylPitch, 0, 0);
      rig.liftRod.position.set(
        0,
        THREE.MathUtils.lerp(cylBaseY, attY, 0.72),
        THREE.MathUtils.lerp(cylBaseZ, attZ, 0.72)
      );
      rig.liftRod.rotation.set(Math.PI / 2 - cylPitch, 0, 0);
    }

    if (rig.coupling) {
      rig.coupling.position.set(0, couplingLocalY, p3Z);
    }

    // Transform world-space hose mouth (sm.mouthX, sm.mouthY, sm.mouthZ) into PumpBoomTurret local space
    // so PouringHose flexes & angles coaxially from HoseCoupling (0, couplingLocalY, p3Z) to the spraying mouth!
    const dxMouth = sm.mouthX - PUMP_TRUCK_POS[0];
    const dzMouth = sm.mouthZ - PUMP_TRUCK_POS[2];
    const mouthTruckX = dxMouth * cosInv + dzMouth * sinInv;
    const mouthTruckZ = -dxMouth * sinInv + dzMouth * cosInv;
    const relMouthX = mouthTruckX;
    const relMouthZ = mouthTruckZ - 0.85;
    const cosTurretInv = Math.cos(-turretYaw);
    const sinTurretInv = Math.sin(-turretYaw);
    const mouthLocalX = relMouthX * cosTurretInv + relMouthZ * sinTurretInv;
    const mouthLocalZ = -relMouthX * sinTurretInv + relMouthZ * cosTurretInv;
    const mouthLocalY = sm.mouthY - turretWorldY;

    if (rig.hose) {
      hoseVecLocal.set(mouthLocalX - 0, mouthLocalY - couplingLocalY, mouthLocalZ - p3Z);
      const hoseLen = Math.max(0.5, hoseVecLocal.length());
      hoseDirLocal.copy(hoseVecLocal).divideScalar(hoseLen);
      hoseQuatLocal.setFromUnitVectors(DOWN_AXIS_LOCAL, hoseDirLocal);

      rig.hose.position.set(mouthLocalX * 0.5, (couplingLocalY + mouthLocalY) * 0.5, (p3Z + mouthLocalZ) * 0.5);
      rig.hose.quaternion.copy(hoseQuatLocal);
      rig.hose.scale.set(1, hoseLen / PUMP_HOSE_BASE_LEN, 1);
    }

    // Update live 3D parabolic concrete spray jet, 28 gush/splash globs & expanding slurry splash rings!
    if (worldStreamGroupRef.current) {
      const showStream = target.isJetting && target.jetStrength > 0.01;
      worldStreamGroupRef.current.visible = showStream;
      if (showStream) {
        const flowPhaseSec = pourAnimSec + pourU * 38.0;
        const surfaceY = sampleConcretePourSurfaceY(sm.impactX, sm.impactZ, pourU, pourAnimSec);

        const smoothedNozzle = {
          ...target,
          x: sm.impactX,
          z: sm.impactZ,
          mouthX: sm.mouthX,
          mouthY: sm.mouthY,
          mouthZ: sm.mouthZ,
          nozzleY: sm.mouthY,
        };

        updateParabolicConcreteStreamGeometry(parabolicStreamGeom, smoothedNozzle, surfaceY, flowPhaseSec);
        jetFlowBundle.texture.offset.y = -flowPhaseSec * 3.4;

        // Two staggered expanding aerated cement-paste wave rings churning right where the parabolic jet impacts!
        if (splashRingARef.current) {
          const pA = (flowPhaseSec * 1.65) % 1;
          const sA = 0.45 + pA * 1.55;
          splashRingARef.current.position.set(sm.impactX, surfaceY + 0.016, sm.impactZ);
          splashRingARef.current.scale.set(sA, sA, 1);
          POUR_MATS.splashRingA.opacity = (1 - pA) * 0.68 * target.jetStrength;
        }
        if (splashRingBRef.current) {
          const pB = (flowPhaseSec * 1.65 + 0.5) % 1;
          const sB = 0.45 + pB * 1.55;
          splashRingBRef.current.position.set(sm.impactX, surfaceY + 0.014, sm.impactZ);
          splashRingBRef.current.scale.set(sB, sB, 1);
          POUR_MATS.splashRingB.opacity = (1 - pB) * 0.6 * target.jetStrength;
        }

        // 16 concrete gush globs shooting down along the outer sheath of the parabolic jet
        for (let i = 0; i < POUR_STREAM_GLOB_COUNT; i++) {
          const m = dropsRef.current[i];
          if (!m) continue;
          const s = (flowPhaseSec * 2.55 + i / POUR_STREAM_GLOB_COUNT) % 1;
          sampleParabolicConcreteJetPoint(smoothedNozzle, surfaceY, s, jetSampleVec);
          const ang = i * 2.39996 + flowPhaseSec * 3.2;
          const radialSheath = (0.045 + 0.13 * s * s) * (0.75 + 0.25 * Math.sin(i * 1.7));
          m.position.set(
            jetSampleVec.x + Math.cos(ang) * radialSheath,
            Math.max(surfaceY + 0.02, jetSampleVec.y),
            jetSampleVec.z + Math.sin(ang) * radialSheath
          );
          const scale = target.jetStrength * (0.85 + 0.55 * Math.sin(s * Math.PI));
          m.scale.setScalar(Math.max(0.18, scale));
        }

        // 12 low-arcing splash droplets erupting radially outward where the concrete stream slams into the wet mound
        for (let j = 0; j < POUR_SPLASH_DROP_COUNT; j++) {
          const m = dropsRef.current[POUR_STREAM_GLOB_COUNT + j];
          if (!m) continue;
          const phase = (flowPhaseSec * 2.15 + j / POUR_SPLASH_DROP_COUNT) % 1;
          const ang = j * 2.39996 + Math.floor(flowPhaseSec * 2.15 + j / POUR_SPLASH_DROP_COUNT) * 0.85;
          const radius = 0.1 + phase * 0.62;
          const arcY = Math.sin(phase * Math.PI) * (0.11 + (j % 3) * 0.04);
          m.position.set(
            sm.impactX + Math.cos(ang) * radius,
            surfaceY + 0.02 + arcY,
            sm.impactZ + Math.sin(ang) * radius
          );
          const scale = target.jetStrength * (1.05 - phase * 0.72);
          m.scale.setScalar(Math.max(0.14, scale));
        }
      }
    }
  });

  return (
    <group name="concrete-pump-truck-system">
      <group name="concrete-pump-truck" position={PUMP_TRUCK_POS} rotation={[0, PUMP_TRUCK_ROT_Y, 0]}>
        <primitive object={cloned} />
      </group>
      {/* World-space 3D parabolic concrete spray stream, 28 flying globs/droplets & aerated impact splash rings */}
      <group ref={worldStreamGroupRef} name="concrete-pour-stream" visible={false}>
        <mesh geometry={parabolicStreamGeom} material={jetFlowBundle.material} castShadow />
        <mesh
          ref={splashRingARef}
          geometry={POUR_SPLASH_RING_GEOM}
          material={POUR_MATS.splashRingA}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        <mesh
          ref={splashRingBRef}
          geometry={POUR_SPLASH_RING_GEOM}
          material={POUR_MATS.splashRingB}
          rotation={[-Math.PI / 2, 0, 0]}
        />
        {POUR_TOTAL_DROP_INDICES.map((i) => (
          <mesh
            key={`pdrop-${i}`}
            ref={(el) => {
              dropsRef.current[i] = el;
            }}
            geometry={POUR_DROP_GEOM}
            material={i < POUR_STREAM_GLOB_COUNT ? POUR_MATS.wetConcreteGlob : POUR_MATS.wetConcreteSplash}
            castShadow={i < POUR_STREAM_GLOB_COUNT}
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
 * Temporary Wooden Site Entrance Gangway Ramp ("Byggeplass-landgang", Steps 4–15)
 * Connects the 1st-floor doorway threshold [-1.2, 0.0, 3.98] cleanly down to the outdoor gravel yard [-1.2, -0.89, 5.58]
 * so workers walk smoothly up and down on real planks with anti-slip cleats!
 */
const RAMP_CLEAT_OFFSETS = [-0.68, -0.34, 0, 0.34, 0.68];
const TemporarySiteEntranceRamp: React.FC = React.memo(() => (
  <group name="temporary-site-entrance-ramp" position={[-1.2, -0.445, 4.78]} rotation={[0.507, 0, 0]}>
    {/* 5 Heavy 48×223 Spruce Gangway Planks (1.18 m wide two-way HMS site gangway so oncoming workers pass comfortably!) */}
    {[-0.47, -0.235, 0, 0.235, 0.47].map((px, i) => (
      <mesh key={`rp-${i}`} position={[px, 0, 0]} material={i % 2 === 1 ? PROP_MATS.woodB : PROP_MATS.woodA} castShadow receiveShadow>
        <boxGeometry args={[0.225, 0.048, 1.86]} />
      </mesh>
    ))}
    {/* Transverse Anti-Slip Foot Cleats (Trinnlekter) + Underside Cross-Batten */}
    {RAMP_CLEAT_OFFSETS.map((cz, ci) => (
      <mesh key={`rc-${ci}`} position={[0, 0.032, cz]} material={PROP_MATS.woodB} castShadow>
        <boxGeometry args={[1.16, 0.022, 0.042]} />
      </mesh>
    ))}
    <mesh position={[0, -0.045, 0]} material={PROP_MATS.woodB}>
      <boxGeometry args={[1.18, 0.048, 0.095]} />
    </mesh>
  </group>
));

const DEPOT_MATS = {
  epsWhite: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 }),
  concreteGrey: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.86 }),
  impregnatedGreen: new THREE.MeshStandardMaterial({ color: '#849b69', roughness: 0.8 }),
  oakWarm: new THREE.MeshStandardMaterial({ color: '#c48f52', roughness: 0.48 }),
  guxDark: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.84 }),
  wetroomGreen: new THREE.MeshStandardMaterial({ color: '#86efac', roughness: 0.82 }),
  birchBark: new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.82 }),
  strapBlack: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 }),
  glass: new THREE.MeshPhysicalMaterial({ color: '#bae6fd', transparent: true, opacity: 0.45, roughness: 0.08 }),
};

const DEPOT_GEOMS = {
  eurPalletTop: new THREE.BoxGeometry(1.24, 0.035, 0.88),
  eurPalletBlock: new THREE.BoxGeometry(1.24, 0.095, 0.14),
  dunnageSkid: new THREE.BoxGeometry(0.09, 0.09, 0.84),
  longTimber: new THREE.BoxGeometry(2.35, 0.052, 0.18),
  medBatten: new THREE.BoxGeometry(2.1, 0.038, 0.06),
  sheetWide: new THREE.BoxGeometry(1.22, 0.042, 0.82),
  epsPack: new THREE.BoxGeometry(1.18, 0.22, 0.78),
  lElemVert: new THREE.BoxGeometry(1.12, 0.22, 0.09),
  lElemBase: new THREE.BoxGeometry(1.12, 0.075, 0.28),
  tilePack: new THREE.BoxGeometry(0.52, 0.2, 0.38),
  rollCyl: new THREE.CylinderGeometry(0.11, 0.11, 1.08, 14),
  pipeLong: new THREE.CylinderGeometry(0.052, 0.052, 2.2, 12),
  birchLog: new THREE.CylinderGeometry(0.055, 0.06, 0.48, 8),
};

const EurPalletBase: React.FC = React.memo(() => (
  <group>
    <mesh position={[0, 0.115, 0]} geometry={DEPOT_GEOMS.eurPalletTop} material={PROP_MATS.woodB} castShadow receiveShadow />
    {[-0.36, 0, 0.36].map((bz, bi) => (
      <mesh key={bi} position={[0, 0.048, bz]} geometry={DEPOT_GEOMS.eurPalletBlock} material={PROP_MATS.woodA} castShadow />
    ))}
  </group>
));

const DunnageSkidsBase: React.FC<{ spanX?: number }> = React.memo(({ spanX = 0.88 }) => (
  <group>
    {[-spanX, 0, spanX].map((sx, si) => (
      <mesh key={si} position={[sx, 0.045, 0]} geometry={DEPOT_GEOMS.dunnageSkid} material={PROP_MATS.woodB} castShadow receiveShadow />
    ))}
  </group>
));

/**
 * Renders one neatly stacked, unloaded 3D building-material pile in the outdoor yard (or craned deck pallet),
 * progressively depleting its upper tiers as `liveBuildSync.stepProgress` advances from 0% -> 100%!
 */
const UnloadedMaterialPile: React.FC<{ depot: MaterialDepotSpec }> = ({ depot }) => {
  const rootGroupRef = useRef<THREE.Group | null>(null);
  const hoistSlingsRef = useRef<THREE.Group | null>(null);
  const tier0Ref = useRef<THREE.Group | null>(null);
  const tier1Ref = useRef<THREE.Group | null>(null);
  const tier2Ref = useRef<THREE.Group | null>(null);
  const lastPRef = useRef(-1);

  useFrame(() => {
    const p = liveBuildSync.stepProgress;
    if (p === lastPRef.current) return;
    lastPRef.current = p;

    const minP = depot.minProgress ?? 0;
    if (rootGroupRef.current) {
      if (minP > 0 && p < minP) {
        // NEVER float an elevated 2nd-floor pallet in mid-air before its supporting floor joists exist!
        rootGroupRef.current.visible = false;
        return;
      }
      rootGroupRef.current.visible = true;

      if (minP > 0) {
        // Smooth crane-hoisted landing onto completed floor joists [minP .. minP + 0.02], sitting flush on joists (Y=2.772)
        // until underlying subfloor panels finish (p -> 0.90 => Y=2.80)
        const landRaw = THREE.MathUtils.clamp((p - minP) / 0.02, 0, 1);
        const landEase = 1 - Math.pow(1 - landRaw, 3);
        const subfloorSeat = THREE.MathUtils.clamp((p - 0.86) / 0.06, 0, 1);
        const restedY = depot.pos[1] - 0.028 * (1 - subfloorSeat);
        rootGroupRef.current.position.y = restedY + (1 - landEase) * 0.45;
        if (hoistSlingsRef.current) {
          hoistSlingsRef.current.visible = landRaw < 0.98;
        }
      }
    }

    const activeP = minP > 0 ? THREE.MathUtils.clamp((p - (minP + 0.02)) / Math.max(0.05, 1 - (minP + 0.02)), 0, 1) : p;

    // Top tier consumed over 0..38%, middle tier over 38..74%, bottom tier over 74..100% (keeping realistic site surplus >= 0.25)
    if (tier2Ref.current) {
      const f2 = THREE.MathUtils.clamp(1 - activeP / 0.38, 0, 1);
      tier2Ref.current.visible = f2 > 0.04;
      tier2Ref.current.scale.y = Math.max(0.1, f2);
    }
    if (tier1Ref.current) {
      const f1 = THREE.MathUtils.clamp(1 - Math.max(0, activeP - 0.36) / 0.38, 0, 1);
      tier1Ref.current.visible = f1 > 0.04;
      tier1Ref.current.scale.y = Math.max(0.1, f1);
    }
    if (tier0Ref.current) {
      const f0 = THREE.MathUtils.clamp(1 - Math.max(0, activeP - 0.72) / 0.38, 0.28, 1);
      tier0Ref.current.visible = true;
      tier0Ref.current.scale.y = f0;
    }
  });

  const renderTierContent = (kind: MaterialPileVisualKind, tierIdx: number) => {
    switch (kind) {
      case 'l_elements':
        return (
          <group>
            {[-0.22, 0.22].map((zOff, i) => (
              <group key={i} position={[0, 0, zOff]}>
                <mesh position={[0, 0.11, -0.09]} geometry={DEPOT_GEOMS.lElemVert} material={DEPOT_MATS.concreteGrey} castShadow receiveShadow />
                <mesh position={[0, 0.038, 0.04]} geometry={DEPOT_GEOMS.lElemBase} material={DEPOT_MATS.epsWhite} castShadow receiveShadow />
              </group>
            ))}
          </group>
        );
      case 'eps_white':
        return (
          <group>
            <mesh position={[0, 0.11, 0]} geometry={DEPOT_GEOMS.epsPack} material={DEPOT_MATS.epsWhite} castShadow receiveShadow />
            {/* Blue/orange factory shrink-wrap pack stripe */}
            <mesh position={[0, 0.11, 0]} material={tierIdx % 2 === 0 ? PROP_MATS.blue : PROP_MATS.orange}>
              <boxGeometry args={[1.19, 0.045, 0.79]} />
            </mesh>
          </group>
        );
      case 'mineral_wool':
        return (
          <group>
            {[-0.29, 0.29].map((bx, i) => (
              <mesh key={i} position={[bx, 0.13, 0]} material={PROP_MATS.insulationWrap} castShadow receiveShadow>
                <boxGeometry args={[0.54, 0.25, 0.78]} />
              </mesh>
            ))}
          </group>
        );
      case 'lumber_heavy':
      case 'lumber_impregnated':
      case 'lumber_cladding': {
        const matA =
          kind === 'lumber_impregnated'
            ? DEPOT_MATS.impregnatedGreen
            : kind === 'lumber_cladding'
              ? PROP_MATS.woodB
              : PROP_MATS.woodA;
        const matB = kind === 'lumber_cladding' ? DEPOT_MATS.epsWhite : matA;
        return (
          <group>
            {[-0.26, -0.08, 0.1, 0.28].map((zOff, i) => (
              <mesh
                key={i}
                position={[0, 0.03, zOff]}
                geometry={DEPOT_GEOMS.longTimber}
                material={i === 3 ? matB : matA}
                castShadow
                receiveShadow
              />
            ))}
          </group>
        );
      }
      case 'lumber_battens':
        return (
          <group>
            {[-0.27, -0.13, 0.01, 0.15, 0.29].map((zOff, i) => (
              <mesh key={i} position={[0, 0.025, zOff]} geometry={DEPOT_GEOMS.medBatten} material={i % 2 === 0 ? PROP_MATS.woodA : PROP_MATS.woodB} castShadow />
            ))}
          </group>
        );
      case 'membranes_rolls':
        return (
          <group>
            {[-0.24, 0.02, 0.26].map((zOff, i) => (
              <mesh
                key={i}
                position={[0, 0.11, zOff]}
                rotation={[0, 0, Math.PI / 2]}
                geometry={DEPOT_GEOMS.rollCyl}
                material={i === 0 ? PROP_MATS.blue : i === 1 ? PROP_MATS.darkSlate : DEPOT_MATS.epsWhite}
                castShadow
              />
            ))}
          </group>
        );
      case 'pipes_vvs':
        return (
          <group>
            {[-0.24, 0, 0.24].map((zOff, i) => (
              <mesh
                key={i}
                position={[0, 0.06, zOff]}
                rotation={[0, 0, Math.PI / 2]}
                geometry={DEPOT_GEOMS.pipeLong}
                material={i === 0 ? PROP_MATS.orange : i === 1 ? PROP_MATS.red : PROP_MATS.blue}
                castShadow
              />
            ))}
          </group>
        );
      case 'rebar_mesh':
        return (
          <group>
            {/* Welded K131 steel mesh sheet + Ø12 rebar bundle */}
            <mesh position={[0, 0.02, -0.08]} material={PROP_MATS.steel} castShadow>
              <boxGeometry args={[2.1, 0.022, 0.56]} />
            </mesh>
            {[-0.26, 0.28, 0.34].map((zOff, i) => (
              <mesh key={i} position={[0, 0.03, zOff]} rotation={[0, 0, Math.PI / 2]} material={PROP_MATS.darkSlate} castShadow>
                <cylinderGeometry args={[0.022, 0.022, 2.25, 8]} />
              </mesh>
            ))}
          </group>
        );
      case 'sheets_subfloor':
      case 'sheets_gypsum':
      case 'sheets_windbarrier': {
        const sMat =
          kind === 'sheets_subfloor'
            ? PROP_MATS.woodB
            : kind === 'sheets_windbarrier'
              ? DEPOT_MATS.guxDark
              : tierIdx === 1
                ? DEPOT_MATS.wetroomGreen
                : PROP_MATS.paper;
        return (
          <group>
            <mesh position={[0, 0.025, 0]} geometry={DEPOT_GEOMS.sheetWide} material={sMat} castShadow receiveShadow />
            <mesh position={[0, 0.072, 0]} geometry={DEPOT_GEOMS.sheetWide} material={sMat} castShadow receiveShadow />
          </group>
        );
      }
      case 'roof_tiles':
        return (
          <group>
            {[-0.28, 0.28].map((tx, i) => (
              <group key={i} position={[tx, 0.1, 0]}>
                <mesh geometry={DEPOT_GEOMS.tilePack} material={PROP_MATS.darkSlate} castShadow receiveShadow />
                <mesh material={PROP_MATS.white}>
                  <boxGeometry args={[0.04, 0.205, 0.39]} />
                </mesh>
              </group>
            ))}
          </group>
        );
      case 'windows_aframe':
        return (
          <group>
            {tierIdx === 0 && (
              <>
                <mesh position={[0, 0.48, 0]} rotation={[0.14, 0, 0]} material={PROP_MATS.woodA} castShadow>
                  <boxGeometry args={[1.1, 0.92, 0.08]} />
                </mesh>
                <mesh position={[0, 0.48, 0.11]} rotation={[-0.14, 0, 0]} material={PROP_MATS.deepSlate} castShadow>
                  <boxGeometry args={[0.98, 0.86, 0.065]} />
                </mesh>
                <mesh position={[0, 0.48, 0.12]} rotation={[-0.14, 0, 0]} material={DEPOT_MATS.glass}>
                  <boxGeometry args={[0.82, 0.7, 0.07]} />
                </mesh>
              </>
            )}
            {tierIdx > 0 && (
              <mesh position={[0, 0.46, -0.14 - tierIdx * 0.08]} rotation={[0.14, 0, 0]} material={PROP_MATS.deepSlate} castShadow>
                <boxGeometry args={[0.92, 0.82, 0.06]} />
              </mesh>
            )}
          </group>
        );
      case 'parquet_trim':
      case 'oak_joinery':
        return (
          <group>
            {[-0.2, 0.2].map((zOff, i) => (
              <mesh
                key={i}
                position={[0, 0.055, zOff]}
                material={kind === 'oak_joinery' ? DEPOT_MATS.oakWarm : i === 0 ? DEPOT_MATS.oakWarm : DEPOT_MATS.epsWhite}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[1.38, 0.095, 0.32]} />
              </mesh>
            ))}
          </group>
        );
      case 'ceramic_tiles':
      case 'hardware_crates':
        return (
          <group>
            {[-0.3, 0.3].map((bx, i) => (
              <mesh
                key={i}
                position={[bx, 0.11, 0]}
                material={kind === 'ceramic_tiles' ? (i === 0 ? PROP_MATS.paper : PROP_MATS.blue) : PROP_MATS.midSlate}
                castShadow
              >
                <boxGeometry args={[0.48, 0.21, 0.62]} />
              </mesh>
            ))}
          </group>
        );
      case 'firewood_birch':
        return (
          <group>
            {[-0.34, -0.17, 0, 0.17, 0.34].map((lx, i) => (
              <mesh
                key={i}
                position={[lx, 0.06, 0]}
                rotation={[Math.PI / 2, 0, 0]}
                geometry={DEPOT_GEOMS.birchLog}
                material={i % 2 === 0 ? DEPOT_MATS.birchBark : PROP_MATS.woodA}
                castShadow
              />
            ))}
          </group>
        );
    }
  };

  const usesLongSkids =
    depot.visual === 'lumber_heavy' ||
    depot.visual === 'lumber_impregnated' ||
    depot.visual === 'lumber_battens' ||
    depot.visual === 'lumber_cladding' ||
    depot.visual === 'pipes_vvs' ||
    depot.visual === 'rebar_mesh';

  const baseH = usesLongSkids ? 0.09 : 0.132;
  const tierH =
    depot.visual === 'eps_white' || depot.visual === 'l_elements'
      ? 0.225
      : depot.visual === 'mineral_wool'
        ? 0.255
        : depot.visual === 'roof_tiles' || depot.visual === 'ceramic_tiles' || depot.visual === 'hardware_crates'
          ? 0.21
          : depot.visual === 'membranes_rolls'
            ? 0.21
            : depot.visual === 'windows_aframe'
              ? 0.02
              : 0.11;

  const isCompactDeckPack = depot.zone === 'scaff';

  return (
    <group
      ref={rootGroupRef}
      name={`material-depot-${depot.id}`}
      position={depot.pos}
      rotation={[0, depot.rotY ?? 0, 0]}
      scale={isCompactDeckPack ? [0.68, 0.72, 0.68] : [1, 1, 1]}
      visible={(depot.minProgress ?? 0) <= 0}
    >
      {depot.minProgress && depot.minProgress > 0 && (
        <group ref={hoistSlingsRef} visible={false}>
          {[-0.42, 0.42].map((sx, si) => (
            <mesh key={si} position={[sx, 1.35, 0]} material={PROP_MATS.slingPurple}>
              <cylinderGeometry args={[0.016, 0.016, 2.5, 8]} />
            </mesh>
          ))}
        </group>
      )}
      {usesLongSkids ? <DunnageSkidsBase /> : <EurPalletBase />}
      <group ref={tier0Ref} position={[0, baseH, 0]}>
        {renderTierContent(depot.visual, 0)}
      </group>
      <group ref={tier1Ref} position={[0, baseH + tierH, 0]}>
        {renderTierContent(depot.visual, 1)}
      </group>
      <group ref={tier2Ref} position={[0, baseH + tierH * 2, 0]}>
        {renderTierContent(depot.visual, 2)}
      </group>
    </group>
  );
};

const SiteMaterialYard: React.FC<{ step: number }> = React.memo(({ step }) => {
  const depots = useMemo(() => getStepMaterialDepots(step), [step]);
  return (
    <group name="site-material-yard">
      {depots.map((d) => (
        <UnloadedMaterialPile key={d.id} depot={d} />
      ))}
    </group>
  );
});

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
    {/*Organized Unloaded Material Storage Yard ("Materialplass") for ALL 16 steps + Temporary Wooden Entrance Ramp (Steps 4–15) */}
    <SiteMaterialYard step={step} />
    {step >= 2 && step <= 15 && <TemporarySiteEntranceRamp />}
    {/* Steps 9–11: Full Aluminum HMS Facade Scaffolding! */}
    {step >= 9 && step <= 11 && <FacadeScaffolding />}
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
