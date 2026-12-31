import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import { MacroDetailId } from '../../types/tek17';
import { createHouseMaterials, disposeHouseMaterials } from './materials';
import { applyWorldProceduralNoise } from './proceduralNoise';

// Shared GPU geometries & callout material for Macro 1:1 exploded scenes (eliminates ~80 duplicate allocations!)
const SHARED_MACRO_GEOMS = {
  calloutDot: new THREE.SphereGeometry(0.032, 10, 10),
  boltThread: new THREE.TorusGeometry(0.068, 0.011, 8, 20),
  nailHead: new THREE.CylinderGeometry(0.02, 0.02, 0.04, 8),
  subfloorScrew: new THREE.CylinderGeometry(0.022, 0.018, 0.014, 6),
  meshBarH: new THREE.BoxGeometry(0.76, 0.012, 0.012),
  meshBarZ: new THREE.BoxGeometry(0.012, 0.012, 0.76),
  meshBarV: new THREE.BoxGeometry(0.012, 0.24, 0.012),
};
const SHARED_CALLOUT_MAT = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
const BOLT_THREAD_YS = Array.from({ length: 24 }, (_, i) => -0.15 + i * 0.045);

interface Props {
  macroId: MacroDetailId;
  explode: number; // 0..1
  showLabels: boolean;
  wallInsulationMm: number; // Live-synced with TEK17 energy calculator!
}

/**
 * Crisp 3D Leader Callout: draws an anchor dot on the exact component + angled 3D leader line
 * out to a clean, non-overlapping perimeter badge!
 */
const LeaderCallout: React.FC<{
  anchor: [number, number, number];
  labelPos: [number, number, number];
  code: string;
  label: string;
  show: boolean;
}> = ({ anchor, labelPos, code, label, show }) => {
  if (!show) return null;
  return (
    <group>
      <mesh position={anchor} geometry={SHARED_MACRO_GEOMS.calloutDot} material={SHARED_CALLOUT_MAT} />
      <Line points={[anchor, labelPos]} color="#38bdf8" lineWidth={1.35} transparent opacity={0.85} />
      <Html position={labelPos} center zIndexRange={[12, 0]}>
        <div className="pointer-events-none flex items-center gap-1.5 whitespace-nowrap rounded-md border border-sky-400/75 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-100 shadow-lg">
          <span className="rounded bg-sky-500/30 px-1 font-mono text-[10px] font-bold text-sky-300">{code}</span>
          <span>{label}</span>
        </div>
      </Html>
    </group>
  );
};

export const MacroDetailScene: React.FC<Props> = ({
  macroId,
  explode,
  showLabels,
  wallInsulationMm,
}) => {
  const mats = useMemo(() => {
    const bank = createHouseMaterials();
    // Macro cutaways use standard BoxGeometry ([0..1] UVs) instead of world-meter ExtrudeGeometry,
    // so override cladding map repeat cleanly for razor-sharp 1:1 vertical board detail!
    if (bank.cladding.map) {
      const mTex = bank.cladding.map.clone();
      mTex.repeat.set(1.5, 1.5);
      mTex.needsUpdate = true;
      bank.cladding.map = mTex;
    }
    if (bank.cladding.normalMap) {
      // Clone shared cached tangent-space normalMap so Macro 1:1 repeat NEVER mutates the 3D House texture bank!
      // disposeHouseMaterials() automatically disposes clones not present in photoTextureCache.
      const mNorm = bank.cladding.normalMap.clone();
      mNorm.repeat.set(1.5, 1.5);
      mNorm.needsUpdate = true;
      bank.cladding.normalMap = mNorm;
    }
    return bank;
  }, []);
  const concreteCutawayMat = useMemo(
    () =>
      applyWorldProceduralNoise(
        new THREE.MeshStandardMaterial({
          map: mats.concrete.map,
          normalMap: mats.concrete.normalMap,
          normalScale: new THREE.Vector2(0.85, 0.85),
          roughnessMap: mats.concrete.roughnessMap,
          roughness: 0.88,
          transparent: true,
          opacity: 0.78,
        }),
        { scale: 1.15, albedoAmp: 0.11, roughnessAmp: 0.12, microBumpAmp: 0.05, seed: 31.7 }
      ),
    [mats]
  );
  // True geometrically sloped 1:50 conical/bowl screed, conforming membrane & sloped tiles for Macro #4 (BVN 41.201)
  const { macroSlopedScreedGeom, macroSlopedMembraneGeom, macroSlopedTileGeom } = useMemo(() => {
    const slopeOffset = (vx: number, vz: number) => Math.min(Math.hypot(vx, vz), 1.35) * 0.14;

    const screed = new THREE.BoxGeometry(2.4, 0.25, 2.4, 24, 1, 24);
    const sPos = screed.attributes.position;
    for (let i = 0; i < sPos.count; i++) {
      if (sPos.getY(i) > 0) {
        sPos.setY(i, 0.08 + slopeOffset(sPos.getX(i), sPos.getZ(i)));
      }
    }
    screed.computeVertexNormals();

    const buildConformingSheet = (size: number, thickness: number, holeHalf: number) => {
      const g = new THREE.BoxGeometry(size, thickness, size, 24, 1, 24);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const vy = pos.getY(i);
        const slopeY = slopeOffset(vx, vz);
        // Depress drain-grate zone slightly for clean seating around drain collar
        const inDrain = Math.abs(vx) < holeHalf && Math.abs(vz) < holeHalf;
        pos.setY(i, vy + slopeY - (inDrain ? 0.015 : 0));
      }
      g.computeVertexNormals();
      return g;
    };

    const membrane = buildConformingSheet(2.42, 0.032, 0.22);
    const tile = buildConformingSheet(2.38, 0.05, 0.28);

    return {
      macroSlopedScreedGeom: screed,
      macroSlopedMembraneGeom: membrane,
      macroSlopedTileGeom: tile,
    };
  }, []);
  useEffect(() => {
    return () => {
      macroSlopedScreedGeom.dispose();
      macroSlopedMembraneGeom.dispose();
      macroSlopedTileGeom.dispose();
      concreteCutawayMat.dispose();
      disposeHouseMaterials(mats);
    };
  }, [mats, concreteCutawayMat, macroSlopedScreedGeom, macroSlopedMembraneGeom, macroSlopedTileGeom]);
  const e = explode;

  // =========================================================================
  // 1. BOLT JOINT: Svillforankring & Ekspansjonsbolt M12×180
  // =========================================================================
  if (macroId === 'bolt_joint') {
    return (
      <group position={[0, -0.25, 0]}>
        {/* Cutaway Concrete Foundation Block + Sub-Slab 250 mm EPS + Authentic Under-Slab Radon Membrane (Byggforsk 520.706!) */}
        <group position={[0, -0.85 - e * 0.35, 0]}>
          {/* 250 mm EPS Markisolasjon directly beneath B30 concrete slab & under-slab radon membrane */}
          <mesh position={[0, -0.78 - e * 0.2, -0.15]} material={mats.epsFoam} receiveShadow>
            <boxGeometry args={[2.5, 0.34, 1.1]} />
          </mesh>
          {/* Authentic 0,40 mm Blue Radon Membrane (Byggforsk 520.706 / TEK17 § 13-5): laid UNDER concrete slab & folded up inside L-element ringmur! */}
          <group position={[0, -0.6 - e * 0.1, -0.15]}>
            <mesh material={mats.radonMembrane}>
              <boxGeometry args={[2.52, 0.025, 1.12]} />
            </mesh>
            {/* Vertical radon upstand sealed cleanly up inside outer L-element EPS */}
            <mesh position={[0, 0.56, 0.54]} material={mats.radonMembrane}>
              <boxGeometry args={[2.52, 1.12, 0.025]} />
            </mesh>
            <LeaderCallout
              anchor={[1.1, 0.25, 0.54]}
              labelPos={[2.15, 0.45, 0.35]}
              code="2"
              label="0,40 mm Radonsperre under støp (§ 13-5)"
              show={showLabels}
            />
          </group>
          <mesh position={[0, 0, -0.15]} material={concreteCutawayMat} castShadow receiveShadow>
            <boxGeometry args={[2.5, 1.25, 1.1]} />
          </mesh>
          <mesh position={[0, -0.05, 0.58 + e * 0.45]} material={mats.epsFoam} castShadow>
            <boxGeometry args={[2.5, 1.15, 0.36]} />
          </mesh>
          <mesh position={[0, -0.05, 0.78 + e * 0.52]} material={mats.ringmurFront} castShadow>
            <boxGeometry args={[2.5, 1.15, 0.05]} />
          </mesh>
          {/* Rebar Ø12 + stirrup */}
          <mesh position={[0, 0.24, 0.05]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
            <cylinderGeometry args={[0.045, 0.045, 2.6, 12]} />
          </mesh>
          <mesh position={[0, -0.24, 0.05]} rotation={[0, 0, Math.PI / 2]} material={mats.rebar}>
            <cylinderGeometry args={[0.045, 0.045, 2.6, 12]} />
          </mesh>
          <mesh position={[-0.75, 0, 0.05]} material={mats.rebar}>
            <boxGeometry args={[0.03, 0.62, 0.52]} />
          </mesh>
          {/* Drilled Ø12×110 mm anchor borehole wall inside concrete foundation */}
          <mesh position={[0, 0.15, 0]} material={mats.windowFrame}>
            <cylinderGeometry args={[0.105, 0.105, 0.96, 16, 1, true]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.95, -0.15, 0.35]}
            labelPos={[-2.05, -0.45, 0.5]}
            code="1"
            label="B30 Betong + 2×Ø12 kamstål"
            show={showLabels}
          />
        </group>

        {/* EPDM Svillmembran + Twin Closed-Cell Foam Air-Seal Strips (Byggforsk 521.111) */}
        <group position={[0, -0.15 + e * 0.35, 0]}>
          <mesh material={mats.svillMembran}>
            <boxGeometry args={[2.52, 0.03, 1.15]} />
          </mesh>
          <mesh position={[0, 0.028, 0.32]} material={mats.epsFoam}>
            <boxGeometry args={[2.5, 0.032, 0.14]} />
          </mesh>
          <mesh position={[0, 0.028, -0.32]} material={mats.epsFoam}>
            <boxGeometry args={[2.5, 0.032, 0.14]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.15, 0.02, 0.32]}
            labelPos={[-2.15, 0.18, 0.45]}
            code="3"
            label="EPDM Svillmembran + lufttett skumlist"
            show={showLabels}
          />
        </group>

        {/* Impregnated 48×198 mm Bunnsvill */}
        <group position={[0, 0.08 + e * 0.72, 0]}>
          <mesh material={mats.impregnatedWood} castShadow receiveShadow>
            <boxGeometry args={[2.5, 0.34, 1.05]} />
          </mesh>
          <LeaderCallout
            anchor={[1.1, 0.06, -0.1]}
            labelPos={[2.15, 0.28, -0.1]}
            code="4"
            label="Impregnert bunnsvill 48×198 (AB)"
            show={showLabels}
          />
        </group>

        {/* M12×180 EXPANSION BOLT ASSEMBLY */}
        <group>
          <mesh position={[0, 0.1 + e * 0.7, 0]} material={mats.boltSteel} castShadow>
            <cylinderGeometry args={[0.065, 0.065, 1.9, 20]} />
          </mesh>
          {BOLT_THREAD_YS.map((ty, idx) => (
            <mesh key={idx} position={[0, ty + e * 0.7, 0]} geometry={SHARED_MACRO_GEOMS.boltThread} material={mats.galvanizedSteel} />
          ))}
          <group position={[0, -0.72 + e * 0.45, 0]}>
            <mesh position={[0, -0.1, 0]} material={mats.boltSteel}>
              <cylinderGeometry args={[0.065, 0.095, 0.16, 16]} />
            </mesh>
            <mesh position={[0, 0.08, 0]} material={mats.galvanizedSteel}>
              <cylinderGeometry args={[0.092, 0.096, 0.28, 16]} />
            </mesh>
          </group>
          {/* 50×50×4 mm Square Washer */}
          <mesh position={[0, 0.28 + e * 1.12, 0]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.42, 0.042, 0.42]} />
          </mesh>
          {/* Spring Lock Washer */}
          <mesh position={[0, 0.33 + e * 1.32, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
            <torusGeometry args={[0.1, 0.022, 10, 20, Math.PI * 1.82]} />
          </mesh>
          {/* M12 Hex Nut */}
          <mesh position={[0, 0.42 + e * 1.52, 0]} material={mats.boltSteel} castShadow>
            <cylinderGeometry args={[0.13, 0.13, 0.11, 6]} />
          </mesh>
          <LeaderCallout
            anchor={[0.14, 0.42 + e * 1.52, 0]}
            labelPos={[1.75, 1.05 + e * 1.3, 0]}
            code="5"
            label="M12×180 Bolt + 50×50 skive (45 Nm)"
            show={showLabels}
          />
        </group>

        {/* Bottom end of Vertical 48×198 Stud */}
        <group position={[-0.78, 0.92 + e * 1.1, 0]}>
          <mesh material={mats.spruceWood} castShadow>
            <boxGeometry args={[0.32, 1.32, 1.05]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.16, 0.4, 0]}
            labelPos={[-1.55, 0.65, 0]}
            code="S"
            label="Stender 48×198 C24 (cc 600)"
            show={showLabels}
          />
        </group>

        {/* Perforated Steel Mouse Guard (Musebånd) + Sloped Aluminum Base Drip Flashing (Sokkelbeslag, Byggforsk 542.101!) */}
        <group position={[0, 0.18 + e * 0.72, 0.62 + e * 0.65]}>
          <mesh position={[0, 0.15, -0.06]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[2.5, 0.32, 0.025]} />
          </mesh>
          <mesh position={[0, 0, 0.08]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[2.5, 0.025, 0.3]} />
          </mesh>
          {/* Sloped dark aluminum Z-drip flashing shedding facade runoff clear of ringmur top edge */}
          <mesh position={[0, -0.16, 0.16]} rotation={[0.28, 0, 0]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[2.52, 0.025, 0.36]} />
          </mesh>
          <mesh position={[0, -0.24, 0.33]} material={mats.roofMetal}>
            <boxGeometry args={[2.52, 0.08, 0.022]} />
          </mesh>
          {[-1.0, -0.6, -0.2, 0.2, 0.6, 1.0].map((mx) => (
            <mesh key={mx} position={[mx, 0.015, 0.1]} material={mats.windowFrame}>
              <boxGeometry args={[0.16, 0.01, 0.08]} />
            </mesh>
          ))}
          <LeaderCallout
            anchor={[0.9, 0.05, 0.22]}
            labelPos={[2.1, -0.1, 0.85]}
            code="6"
            label="Musebånd (≤ 5 mm) + sokkelbeslag"
            show={showLabels}
          />
        </group>
      </group>
    );
  }

  // =========================================================================
  // 2. WALL SECTION: 8-Sjikts TEK17 Yttervegg (Live thickness from Calculator!)
  // =========================================================================
  if (macroId === 'wall_section') {
    // Live scaling of main insulation depth from TEK17 calculator (default 250 mm => main 200 mm)
    const mainMm = Math.max(100, wallInsulationMm - 50);
    const mainDepth = 0.72 * (mainMm / 200);
    const shift = (mainDepth - 0.72) / 2;

    return (
      <group position={[0, 0, 0]}>
        {/* Layer 1 (+Z Outer): Stående dobbeltfals kledning */}
        <group position={[0, 0, 0.95 + shift + e * 1.35]}>
          {[-0.86, -0.43, 0, 0.43, 0.86].map((x) => (
            <mesh key={x} position={[x, 0, 0]} material={mats.cladding} castShadow>
              <boxGeometry args={[0.4, 2.25, 0.09]} />
            </mesh>
          ))}
          <LeaderCallout
            anchor={[1.05, 0.85, 0.04]}
            labelPos={[2.25, 1.25, 0.2]}
            code="1"
            label="19×148 Stående kledning"
            show={showLabels}
          />
        </group>

        {/* Layer 2: 23×48 Luftespalte + Bottom Perforated Steel Mouse Guard (Musebånd, Byggforsk 542.101!) */}
        <group position={[0, 0, 0.72 + shift + e * 0.96]}>
          {[-0.82, 0, 0.82].map((x) => (
            <mesh key={`vb-${x}`} position={[x, 0, -0.05]} material={mats.spruceWood} castShadow>
              <boxGeometry args={[0.15, 2.25, 0.09]} />
            </mesh>
          ))}
          {[-0.72, 0, 0.72].map((y) => (
            <mesh key={`hb-${y}`} position={[0, y, 0.05]} material={mats.spruceWood} castShadow>
              <boxGeometry args={[2.1, 0.15, 0.09]} />
            </mesh>
          ))}
          {/* Bottom galvanized mouse-guard mesh strip closing ventilated cavity against rodents (≤ 5 mm openings) */}
          <mesh position={[0, -1.11, 0]} material={mats.galvanizedSteel}>
            <boxGeometry args={[2.12, 0.03, 0.19]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.02, 0.78, 0.04]}
            labelPos={[-1.95, 1.18, 0.25]}
            code="2"
            label="23×48 Luftespalte + musebånd"
            show={showLabels}
          />
        </group>

        {/* Layer 3: 9 mm Vindsperre + Akryltape */}
        <group position={[0, 0, 0.52 + shift + e * 0.6]}>
          <mesh material={mats.windBarrier} castShadow>
            <boxGeometry args={[2.15, 2.25, 0.045]} />
          </mesh>
          <mesh position={[0, 0, 0.026]} material={mats.tapeGreen}>
            <boxGeometry args={[0.16, 2.25, 0.01]} />
          </mesh>
          <LeaderCallout
            anchor={[1.06, 0.22, 0.02]}
            labelPos={[2.3, 0.45, 0.15]}
            code="3"
            label="9 mm Vindsperre + akryltape"
            show={showLabels}
          />
        </group>

        {/* Layer 4: Bindingsverk + Main Mineral Wool (Dynamic thickness!) */}
        <group position={[0, 0, 0.05 + e * 0.1]}>
          {[-0.92, 0.0, 0.92].map((x) => (
            <mesh key={`st-${x}`} position={[x, 0, 0]} material={mats.spruceWood} castShadow>
              <boxGeometry args={[0.15, 2.25, mainDepth]} />
            </mesh>
          ))}
          <mesh position={[-0.46, 0, 0]} material={mats.insulation}>
            <boxGeometry args={[0.75, 2.2, mainDepth - 0.02]} />
          </mesh>
          <mesh position={[0.46, 0, 0]} material={mats.insulation}>
            <boxGeometry args={[0.75, 2.2, mainDepth - 0.02]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.0, 0.08, 0]}
            labelPos={[-2.35, 0.35, -0.05]}
            code="4"
            label={`Bindingsverk + ${mainMm} mm mineralull`}
            show={showLabels}
          />
        </group>

        {/* Layer 5: 0,15 mm PE Dampsperre */}
        <group position={[0, 0, -0.38 - shift - e * 0.38]}>
          <mesh material={mats.vaporBarrier}>
            <boxGeometry args={[2.15, 2.25, 0.02]} />
          </mesh>
          <mesh position={[0.15, 0, -0.015]} material={mats.tapeGreen}>
            <boxGeometry args={[0.14, 2.25, 0.008]} />
          </mesh>
          <LeaderCallout
            anchor={[1.06, -0.35, -0.01]}
            labelPos={[2.3, -0.32, -0.15]}
            code="5"
            label="0,15 mm PE-dampsperre (≤ 1/3-regelen!)"
            show={showLabels}
          />
        </group>

        {/* Layer 6: 48×48 Installasjonssjikt + 50 mm ull + K-rør & El-boks */}
        <group position={[0, 0, -0.62 - shift - e * 0.8]}>
          {[-0.82, 0, 0.82].map((y) => (
            <mesh key={`il-${y}`} position={[0, y, 0]} material={mats.spruceWood} castShadow>
              <boxGeometry args={[2.15, 0.15, 0.18]} />
            </mesh>
          ))}
          <mesh position={[0, -0.41, 0]} material={mats.insulation}>
            <boxGeometry args={[2.1, 0.65, 0.16]} />
          </mesh>
          <mesh position={[0, 0.41, 0]} material={mats.insulation}>
            <boxGeometry args={[2.1, 0.65, 0.16]} />
          </mesh>
          <mesh position={[0.32, 0.45, -0.05]} material={mats.electricConduit}>
            <cylinderGeometry args={[0.032, 0.032, 1.5, 12]} />
          </mesh>
          <mesh position={[0.32, -0.32, -0.04]} material={mats.pexBlue}>
            <boxGeometry args={[0.24, 0.24, 0.16]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.06, -0.58, -0.04]}
            labelPos={[-2.35, -0.68, -0.2]}
            code="6"
            label="48×48 Installasjonssjikt + 50 mm + el-boks"
            show={showLabels}
          />
        </group>

        {/* Layer 7 (-Z Inner): 12,5 mm Gipsplate */}
        <group position={[0, 0, -0.84 - shift - e * 1.25]}>
          <mesh material={mats.drywall} castShadow>
            <boxGeometry args={[2.15, 2.25, 0.05]} />
          </mesh>
          <LeaderCallout
            anchor={[1.06, -0.92, -0.02]}
            labelPos={[2.25, -1.12, -0.25]}
            code="7"
            label={`12,5 mm Gips (totalt ${wallInsulationMm} mm ull)`}
            show={showLabels}
          />
        </group>
      </group>
    );
  }

  // =========================================================================
  // 3. ROOF TRUSS JOINT: Takstol-knutepunkt, Spikerplate & Forankringsjern
  // =========================================================================
  if (macroId === 'roof_truss') {
    const pitch = (34 * Math.PI) / 180;
    return (
      <group position={[0, -0.35, 0]}>
        <group position={[0, -0.35 - e * 0.35, 0]}>
          <mesh position={[0, 0, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[1.6, 0.16, 0.68]} />
          </mesh>
          <mesh position={[0, 0.165, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[1.6, 0.16, 0.68]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.75, 0.05, 0.3]}
            labelPos={[-2.0, -0.35, 0.45]}
            code="1"
            label="Dobbel toppsvill 2×48×198"
            show={showLabels}
          />
        </group>

        <group position={[0, 0.25 + e * 0.2, 0]}>
          <mesh position={[0, 0, -0.85]} material={mats.trussWood} castShadow>
            <boxGeometry args={[0.18, 0.42, 2.3]} />
          </mesh>
          <mesh position={[0, 0.48, -0.15]} rotation={[pitch, 0, 0]} material={mats.trussWood} castShadow>
            <boxGeometry args={[0.18, 0.48, 3.2]} />
          </mesh>
          <LeaderCallout
            anchor={[0.09, 0.9, -0.85]}
            labelPos={[-1.65, 1.35, -0.85]}
            code="2"
            label="W-takstol 34° (C24)"
            show={showLabels}
          />
        </group>

        <group position={[0, 0.32 + e * 0.2, 0.05]}>
          <mesh position={[0.11 + e * 0.4, 0, 0]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.025, 0.42, 0.72]} />
          </mesh>
          <mesh position={[-0.11 - e * 0.4, 0, 0]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.025, 0.42, 0.72]} />
          </mesh>
          {/* Punched nail-plate grip slots / teeth rows (stansede tenner på spikerplate) */}
          {[-0.24, -0.08, 0.08, 0.24].map((tz, ti) =>
            [-0.1, 0.1].map((ty, yi) => (
              <mesh key={`np-${ti}-${yi}`} position={[0.125 + e * 0.4, ty, tz]} material={mats.windowFrame}>
                <boxGeometry args={[0.008, 0.055, 0.022]} />
              </mesh>
            ))
          )}
          <LeaderCallout
            anchor={[0.14 + e * 0.4, 0.15, 0.25]}
            labelPos={[1.85, 0.65, 0.35]}
            code="3"
            label="Stanset spikerplate 1,5 mm"
            show={showLabels}
          />
        </group>

        <group position={[0.12 + e * 0.55, -0.08 + e * 0.12, 0.15]}>
          <mesh position={[0.015, 0.22, 0]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.03, 0.44, 0.28]} />
          </mesh>
          <mesh position={[0.19, 0.015, 0]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.38, 0.03, 0.28]} />
          </mesh>
          <mesh position={[0.11, 0.11, 0]} rotation={[0, 0, -Math.PI / 4]} material={mats.galvanizedSteel}>
            <boxGeometry args={[0.24, 0.03, 0.04]} />
          </mesh>
          {[-0.08, 0.08].map((dz, i) => (
            <React.Fragment key={i}>
              <mesh position={[0.045, 0.16, dz]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.018, 0.018, 0.04, 6]} />
              </mesh>
              <mesh position={[0.045, 0.32, dz]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.018, 0.018, 0.04, 6]} />
              </mesh>
              <mesh position={[0.22, 0.045, dz]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.018, 0.018, 0.04, 6]} />
              </mesh>
            </React.Fragment>
          ))}
          <LeaderCallout
            anchor={[0.34, 0.05, 0.12]}
            labelPos={[1.95, -0.25, 0.35]}
            code="4"
            label="Vinkelbeslag 90×90×65 + 8× ankerskrue"
            show={showLabels}
          />
        </group>

        {/* Continuous 0,15 mm PE Vapor Barrier + 48×48 Interior Ceiling Service Battens below Truss Bottom Chord (Byggforsk 525.101!) */}
        <group position={[0, -0.02 - e * 0.14, -1.15]}>
          <mesh material={mats.vaporBarrier}>
            <boxGeometry args={[1.64, 0.018, 2.05]} />
          </mesh>
          <mesh position={[0, -0.09, -0.55]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[1.64, 0.14, 0.14]} />
          </mesh>
          <mesh position={[0, -0.09, 0.25]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[1.64, 0.14, 0.14]} />
          </mesh>
        </group>

        {/* Rigid Eaves Wind Baffle (Vindavleder) creating 50 mm Ventilated Cold-Attic Air Gap + 350 mm Loft Insulation (Byggforsk 525.106!) */}
        <group position={[0, 0.55 + e * 0.55, -1.25]}>
          <mesh material={mats.insulation}>
            <boxGeometry args={[1.4, 0.72, 1.25]} />
          </mesh>
          {/* Rigid angled wind-baffle board shielding eaves insulation from cold wind wash while preserving 50 mm airflow slot */}
          <mesh position={[0, 0.42, 0.72]} rotation={[pitch, 0, 0]} material={mats.windBarrier} castShadow>
            <boxGeometry args={[1.56, 0.032, 1.35]} />
          </mesh>
          {/* Vertical wind-stop toe cleat sealing wind-baffle cleanly down onto outer top plate */}
          <mesh position={[0, -0.17, 1.26]} material={mats.windBarrier}>
            <boxGeometry args={[1.56, 0.42, 0.032]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.74, 0.46, 0.65]}
            labelPos={[-2.05, 0.72, 0.15]}
            code="5"
            label="Vindavleder (50 mm spalte) + 350 mm ull"
            show={showLabels}
          />
        </group>

        <group position={[0, 0.85 + e * 0.95, 0.05]} rotation={[pitch, 0, 0]}>
          {/* Breathable roof underlayment + green overlap tape */}
          <mesh position={[0, 0.0, 0]} material={mats.underlayment}>
            <boxGeometry args={[1.65, 0.02, 2.8]} />
          </mesh>
          <mesh position={[0, 0.014, -0.35]} material={mats.tapeGreen}>
            <boxGeometry args={[1.65, 0.008, 0.12]} />
          </mesh>
          {/* 36×48 Counter-batten (sløyfe) creating 36 mm ventilated air gap */}
          <mesh position={[0, 0.08 + e * 0.15, 0]} material={mats.spruceWood}>
            <boxGeometry args={[0.16, 0.12, 2.8]} />
          </mesh>
          {/* Aluminum eaves drip flashing (takfotbeslag) & ventilated bird-comb strip (fuglebånd) */}
          <mesh position={[0, 0.09 + e * 0.22, 1.38]} rotation={[0.25, 0, 0]} material={mats.roofMetal}>
            <boxGeometry args={[1.66, 0.028, 0.22]} />
          </mesh>
          <mesh position={[0, 0.17 + e * 0.26, 1.24]} material={mats.windowFrame}>
            <boxGeometry args={[1.65, 0.09, 0.035]} />
          </mesh>
          {/* Horizontal 36×48 Roof Battens (taklekter cc 355 mm) */}
          {[-0.8, 0, 0.8].map((bz) => (
            <mesh key={bz} position={[0, 0.2 + e * 0.32, bz]} material={mats.spruceWood}>
              <boxGeometry args={[1.65, 0.12, 0.16]} />
            </mesh>
          ))}
          {/* 3 Stepped Overlapping Concrete Roof Tile Courses + Stainless Storm Clips (stormklips)! */}
          {[-0.82, 0.0, 0.82].map((tz, ti) => (
            <group key={`mtc-${ti}`} position={[0, 0.34 + e * 0.52, tz]} rotation={[-0.08, 0, 0]}>
              <mesh material={mats.roofTile} castShadow>
                <boxGeometry args={[1.65, 0.095, 0.94]} />
              </mesh>
              {/* Stainless steel storm clip locking concrete tile interlock to batten */}
              <mesh position={[0.42, 0.045, -0.32]} material={mats.boltSteel}>
                <boxGeometry args={[0.045, 0.045, 0.14]} />
              </mesh>
            </group>
          ))}
          <LeaderCallout
            anchor={[0.78, 0.38 + e * 0.5, 0.2]}
            labelPos={[1.85, 0.85 + e * 0.55, 0.2]}
            code="6"
            label="Undertak → sløyfe → lekt → takstein + stormklips"
            show={showLabels}
          />
        </group>
      </group>
    );
  }

  // =========================================================================
  // 4. WETROOM DRAIN: Våtromsgulv, Klemringssluk & Membran (TEK17 § 13-15)
  // =========================================================================
  if (macroId === 'wetroom_drain') {
    return (
      <group position={[0, -0.25, 0]}>
        <group position={[0, -0.65 - e * 0.35, 0]}>
          <mesh material={mats.concrete} castShadow receiveShadow>
            <boxGeometry args={[2.4, 0.4, 2.4]} />
          </mesh>
          <mesh position={[0.55, -0.35, 0]} rotation={[0, 0, Math.PI / 2 - 0.08]} material={mats.drainPipe}>
            <cylinderGeometry args={[0.12, 0.12, 1.5, 16]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.15, -0.1, 0.8]}
            labelPos={[-2.15, -0.4, 0.9]}
            code="1"
            label="Stivt gulv + Ø75 avløp"
            show={showLabels}
          />
        </group>

        {/* True 1:50 Conically Sloped Screed (Skålfall mot sluk, BVN 41.201) + Embedded Electric Heating Cable (≥ 50 mm clear of drain!) */}
        <group position={[0, -0.25 + e * 0.05, 0]}>
          <mesh geometry={macroSlopedScreedGeom} material={mats.ringmurFront} receiveShadow />
          {[-0.85, -0.52, 0.52, 0.85].map((z) => (
            <mesh key={z} position={[0, 0.005, z]} material={mats.pexRed}>
              <boxGeometry args={[2.1, 0.024, 0.024]} />
            </mesh>
          ))}
          <LeaderCallout
            anchor={[1.15, 0.18, 0.85]}
            labelPos={[2.25, -0.25, 0.95]}
            code="2"
            label="Avretting ekte 1:50 skålfall + varmekabel"
            show={showLabels}
          />
        </group>

        {/* Drain Housing (Slukhus) seated flush at low point BEFORE membrane! */}
        <group position={[0, -0.22 + e * 0.34, 0]}>
          <mesh material={mats.drainPipe} castShadow>
            <cylinderGeometry args={[0.32, 0.26, 0.32, 24]} />
          </mesh>
          <LeaderCallout
            anchor={[0.28, 0.08, 0]}
            labelPos={[2.15, 0.24, 0.15]}
            code="3"
            label="Slukhus (fastskrudd i vater)"
            show={showLabels}
          />
        </group>

        {/* True 1:50 Conforming Waterproof Membrane + Slukmansjett + Fiber Corner Band + Stainless Clamping Ring ON TOP of Slukmansjett (BVN 41.201!) */}
        <group position={[0, -0.14 + e * 0.72, 0]}>
          <mesh geometry={macroSlopedMembraneGeom} material={mats.wetroomMembrane} />
          {/* Slukmansjett bedded wet-in-wet down into drain bowl */}
          <mesh position={[0, 0.032, 0]} material={mats.radonMembrane}>
            <boxGeometry args={[0.88, 0.018, 0.88]} />
          </mesh>
          {/* Stainless Clamping Ring + 6 Stainless Fasteners clamped ON TOP OF slukmansjett (BVN 41.201!) */}
          <mesh position={[0, 0.062 + e * 0.18, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
            <torusGeometry args={[0.25, 0.025, 10, 24]} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((si) => {
            const ang = (si * Math.PI * 2) / 6;
            return (
              <mesh
                key={`cs-${si}`}
                position={[Math.cos(ang) * 0.25, 0.086 + e * 0.18, Math.sin(ang) * 0.25]}
                material={mats.galvanizedSteel}
              >
                <cylinderGeometry args={[0.016, 0.016, 0.02, 6]} />
              </mesh>
            );
          })}
          {/* Reinforced green fiber corner band (Hjørnebånd) seated flush at sloped perimeter wall/floor junction */}
          <mesh position={[0, 0.24, -1.16]} material={mats.tapeGreen}>
            <boxGeometry args={[2.4, 0.12, 0.055]} />
          </mesh>
          <mesh position={[0, 0.27, 1.16]} material={mats.wetroomMembrane} castShadow>
            <boxGeometry args={[2.42, 0.2, 0.1]} />
          </mesh>
          <mesh position={[0, 0.84, -1.19]} material={mats.wetroomMembrane}>
            <boxGeometry args={[2.42, 1.35, 0.035]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.15, 0.32, 1.15]}
            labelPos={[-2.25, 0.52, 1.2]}
            code="4"
            label="Membran (1:50) + slukmansjett m/klemring"
            show={showLabels}
          />
        </group>

        {/* True 1:50 Conforming Porcelain Floor Tiles + Mold-Resistant Silicone + Slotted Stainless Drain Grate */}
        <group position={[0, -0.07 + e * 1.18, 0]}>
          <mesh geometry={macroSlopedTileGeom} material={mats.wetroomTile} castShadow receiveShadow />
          {/* Mold-resistant white elastic wetroom silicone bead at sloped floor/wall junction */}
          <mesh position={[0, 0.23, -1.155]} rotation={[0, 0, Math.PI / 2]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.022, 0.022, 2.36, 10]} />
          </mesh>
          {/* Stainless Steel Slotted Square Drain Grate seated flush -1,5 mm at bowl low point */}
          <group position={[0, 0.022, 0]}>
            <mesh material={mats.boltSteel} castShadow>
              <boxGeometry args={[0.56, 0.04, 0.56]} />
            </mesh>
            {[-0.18, -0.09, 0, 0.09, 0.18].map((sz, gi) => (
              <mesh key={`mgs-${gi}`} position={[0, 0.022, sz]} material={mats.windowFrame}>
                <boxGeometry args={[0.42, 0.006, 0.036]} />
              </mesh>
            ))}
          </group>
          <LeaderCallout
            anchor={[0.85, 0.18, -0.3]}
            labelPos={[2.1, 0.28, -0.3]}
            code="5"
            label="C2TE S1 flislim + porcellanato + rist"
            show={showLabels}
          />
        </group>
      </group>
    );
  }

  // =========================================================================
  // 5. NEW: WINDOW SEAL — 3-trinns Vindusfuge, Karmskrue & Vannbrettbeslag
  // =========================================================================
  if (macroId === 'window_seal') {
    return (
      <group position={[0, -0.15, 0]}>
        {/* Timber Window Sill & Jamb Framing (48×198) + GU-X Wind Barrier + 23×48 Air-Gap Battens + Cladding + Interior Drywall */}
        <group position={[0, -0.7 - e * 0.3, 0]}>
          <mesh position={[0, 0, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[2.5, 0.32, 1.1]} />
          </mesh>
          <mesh position={[-1.12, 1.05, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[0.26, 2.0, 1.1]} />
          </mesh>
          {/* 9 mm GU-X Wind Barrier Plate & 23×48 Ventilated Air-Gap Battens (Luftespalte) behind exterior cladding! */}
          <mesh position={[0, -0.32, 0.575]} material={mats.windBarrier}>
            <boxGeometry args={[2.5, 0.96, 0.045]} />
          </mesh>
          <mesh position={[-1.12, 1.05, 0.575]} material={mats.windBarrier}>
            <boxGeometry args={[0.26, 2.0, 0.045]} />
          </mesh>
          {[-0.82, 0.0, 0.82].map((bx, bi) => (
            <mesh key={`ws-bat-${bi}`} position={[bx, -0.34, 0.64]} material={mats.spruceWood}>
              <boxGeometry args={[0.14, 0.92, 0.085]} />
            </mesh>
          ))}
          {/* Exterior cladding under window (backed by real 23 mm air gap!) */}
          <mesh position={[0, -0.34, 0.73]} material={mats.cladding} castShadow>
            <boxGeometry args={[2.5, 0.92, 0.095]} />
          </mesh>
          {/* Interior 12,5 mm painted drywall & white sill reveal ledge (Utforing / vindusbrett) on warm side (-Z) */}
          <mesh position={[0, -0.34, -0.585]} material={mats.drywall}>
            <boxGeometry args={[2.5, 0.92, 0.06]} />
          </mesh>
          <mesh position={[0.08, 0.24, -0.52]} material={mats.trimWhite} castShadow>
            <boxGeometry args={[2.1, 0.08, 0.42]} />
          </mesh>
          {/* Bottom load-bearing support shims + leveling wedges (Bæreklosser & kiler) */}
          <mesh position={[-0.78, 0.2, 0.05]} material={mats.windowFrame}>
            <boxGeometry args={[0.22, 0.08, 0.55]} />
          </mesh>
          <mesh position={[0.78, 0.2, 0.05]} material={mats.windowFrame}>
            <boxGeometry args={[0.22, 0.08, 0.55]} />
          </mesh>
          {/* Exterior white vertical side casing (Omramming) stopping 8 mm CLEAR above sill flashing end-upstand! */}
          <mesh position={[-1.12, 1.12, 0.73]} material={mats.trimWhite} castShadow>
            <boxGeometry args={[0.28, 1.66, 0.1]} />
          </mesh>
          <LeaderCallout
            anchor={[1.22, -0.44, 0.61]}
            labelPos={[1.82, -0.62, 0.64]}
            code="7"
            label="GU-X vindsperre + 23 mm luftespalte"
            show={showLabels}
          />
        </group>

        {/* 3-Lag Energy Window Frame & Triple Glass Pane */}
        <group position={[0.12, 0.38 + e * 0.45, 0.05]}>
          {/* Bottom & left anthracite frame */}
          <mesh position={[0, -0.78, 0]} material={mats.windowFrame} castShadow>
            <boxGeometry args={[1.95, 0.24, 0.52]} />
          </mesh>
          <mesh position={[-0.86, 0.05, 0]} material={mats.windowFrame} castShadow>
            <boxGeometry args={[0.24, 1.65, 0.52]} />
          </mesh>
          {/* 3-pane glass stack + dark warm-edge argon-chamber spacer bars (avstandslister) */}
          {[-0.1, 0, 0.1].map((gz, i) => (
            <mesh key={i} position={[0.08, 0.08, gz]} material={mats.windowGlass}>
              <boxGeometry args={[1.65, 1.45, 0.025]} />
            </mesh>
          ))}
          {[-0.05, 0.05].map((sz, si) => (
            <React.Fragment key={`sp-${si}`}>
              <mesh position={[0.08, -0.63, sz]} material={mats.windowFrame}>
                <boxGeometry args={[1.65, 0.045, 0.072]} />
              </mesh>
              <mesh position={[-0.72, 0.08, sz]} material={mats.windowFrame}>
                <boxGeometry args={[0.045, 1.45, 0.072]} />
              </mesh>
            </React.Fragment>
          ))}
          <LeaderCallout
            anchor={[0.6, 0.55, 0.1]}
            labelPos={[1.55, 0.85, 0.15]}
            code="1"
            label="3-lags energivindu (U ≤ 0,80)"
            show={showLabels}
          />
        </group>

        {/* Adjustable Frame Screw 7,5×112 mm (Karmskrue m/hylse, torx-hode & skruespiss) */}
        <group position={[-0.95 - e * 0.35, 0.52 + e * 0.45, 0.05]}>
          <mesh rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel} castShadow>
            <cylinderGeometry args={[0.036, 0.036, 0.72, 12]} />
          </mesh>
          {/* Tapered wood-screw tip anchored into timber stud on left (-X) */}
          <mesh position={[-0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
            <coneGeometry args={[0.036, 0.09, 12]} />
          </mesh>
          {/* Threaded sleeve in window jamb */}
          <mesh position={[0.21, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.galvanizedSteel}>
            <cylinderGeometry args={[0.066, 0.066, 0.22, 12]} />
          </mesh>
          {/* Flanged hex/torx driving head flush on right jamb entry face */}
          <mesh position={[0.36, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
            <cylinderGeometry args={[0.072, 0.062, 0.042, 6]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.25, 0, 0]}
            labelPos={[-1.45, 0.75, 0.1]}
            code="2"
            label="Karmskrue 7,5×112 mm m/hylse"
            show={showLabels}
          />
        </group>

        {/* STAGE 1: Interior Vapor Barrier Tape + Compressible PE Foam Backer Rod (-Z, Byggforsk 523.701) */}
        <group position={[0.1, -0.46 + e * 0.1, -0.32 - e * 0.65]}>
          <mesh material={mats.radonMembrane}>
            <boxGeometry args={[2.0, 0.22, 0.035]} />
          </mesh>
          {/* Compressible closed-cell PE foam backer rod (Bunnfyllingslist) backing airtight joint */}
          <mesh position={[0, 0, 0.06]} rotation={[0, 0, Math.PI / 2]} material={mats.epsFoam}>
            <cylinderGeometry args={[0.042, 0.042, 1.92, 12]} />
          </mesh>
          <LeaderCallout
            anchor={[0.9, 0, -0.02]}
            labelPos={[1.55, 0.02, -0.3]}
            code="3"
            label="Trinn 1: Dampsperretape + bunnfyllingslist"
            show={showLabels}
          />
        </group>

        {/* STAGE 2: Insulating Mineral Wool / Foam Core */}
        <group position={[0.1, -0.46 + e * 0.15, 0.05]}>
          <mesh material={mats.insulation}>
            <boxGeometry args={[1.9, 0.14, 0.44]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.95, 0, 0]}
            labelPos={[-1.58, 0.08, 0.05]}
            code="4"
            label="Trinn 2: Dytteull / isolasjonsfuge"
            show={showLabels}
          />
        </group>

        {/* STAGE 3: Exterior Wind Barrier Tape (+Z) */}
        <group position={[0.1, -0.46 + e * 0.1, 0.42 + e * 0.55]}>
          <mesh material={mats.tapeGreen}>
            <boxGeometry args={[2.0, 0.22, 0.035]} />
          </mesh>
          <LeaderCallout
            anchor={[-0.85, 0.05, 0.02]}
            labelPos={[-1.55, -0.38, 0.42]}
            code="5"
            label="Trinn 3: Utvendig vindsperretape"
            show={showLabels}
          />
        </group>

        {/* Aluminum Water Drip Flashing (Vannbrettbeslag 15° + End Upstands!) */}
        <group position={[0.12, -0.5 + e * 0.15, 0.62 + e * 1.05]}>
          {/* Main 15° sloped drip flashing */}
          <mesh rotation={[0.26, 0, 0]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[2.08, 0.035, 0.72]} />
          </mesh>
          {/* Back upstand inserted into frame groove */}
          <mesh position={[0, 0.14, -0.32]} material={mats.roofMetal}>
            <boxGeometry args={[2.08, 0.14, 0.03]} />
          </mesh>
          {/* End upstands (endeoppbrett) blocking wind-driven rain! */}
          <mesh position={[-1.02, 0.08, 0]} rotation={[0.26, 0, 0]} material={mats.roofMetal}>
            <boxGeometry args={[0.035, 0.14, 0.72]} />
          </mesh>
          <mesh position={[1.02, 0.08, 0]} rotation={[0.26, 0, 0]} material={mats.roofMetal}>
            <boxGeometry args={[0.035, 0.14, 0.72]} />
          </mesh>
          {/* Front drip lip */}
          <mesh position={[0, -0.15, 0.35]} material={mats.roofMetal}>
            <boxGeometry args={[2.08, 0.12, 0.03]} />
          </mesh>
          <LeaderCallout
            anchor={[0.85, -0.06, 0.25]}
            labelPos={[1.52, -0.18, 0.45]}
            code="6"
            label="Alu vannbrettbeslag (15° + endeoppbrett)"
            show={showLabels}
          />
        </group>
      </group>
    );
  }

  // =========================================================================
  // 6. NEW: FLOOR JUNCTION — Etasjeskiller mot yttervegg (Bjelkesko & Tetting)
  // =========================================================================
  if (macroId === 'floor_junction') {
    return (
      <group position={[0, -0.2, 0]}>
        {/* 1st Floor Studs & Double Top Plate */}
        <group position={[0, -0.82 - e * 0.38, 0.62]}>
          <mesh position={[-0.75, -0.3, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[0.2, 0.9, 0.68]} />
          </mesh>
          <mesh position={[0.75, -0.3, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[0.2, 0.9, 0.68]} />
          </mesh>
          <mesh position={[0, 0.22, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[2.3, 0.18, 0.68]} />
          </mesh>
          <mesh position={[0, 0.41, 0]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[2.3, 0.18, 0.68]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.05, 0.35, 0.2]}
            labelPos={[-1.58, 0.12, 0.35]}
            code="1"
            label="Dobbel toppsvill 1. etg (2×48×198)"
            show={showLabels}
          />
        </group>

        {/* Floor Joists (48×223) + Rim Joist (Kantbjelke) + 200mm Rim Insulation */}
        <group position={[0, 0.02 + e * 0.05, 0]}>
          {/* Rim joist along exterior */}
          <mesh position={[0, 0, 0.88 + e * 0.45]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[2.3, 0.72, 0.18]} />
          </mesh>
          {/* Two floor joists running inward (-Z) with continuous polyurethane subfloor adhesive beads on top (Byggforsk 522.861!) */}
          <mesh position={[-0.65, 0, -0.2]} material={mats.trussWood} castShadow>
            <boxGeometry args={[0.18, 0.72, 2.0]} />
          </mesh>
          <mesh position={[0.65, 0, -0.2]} material={mats.trussWood} castShadow>
            <boxGeometry args={[0.18, 0.72, 2.0]} />
          </mesh>
          <mesh position={[-0.65, 0.37, -0.2]} material={mats.insulation}>
            <boxGeometry args={[0.04, 0.022, 1.92]} />
          </mesh>
          <mesh position={[0.65, 0.37, -0.2]} material={mats.insulation}>
            <boxGeometry args={[0.04, 0.022, 1.92]} />
          </mesh>
          {/* 200 mm Exterior Rim Insulation + 100 mm Acoustic Floor-Joist Mineral Wool (Lydisolasjon, Byggforsk 522.351 / NS 8175!) */}
          <mesh position={[0, 0, 0.32]} material={mats.insulation}>
            <boxGeometry args={[1.08, 0.68, 0.85]} />
          </mesh>
          <mesh position={[0, -0.14, -0.62]} material={mats.insulation}>
            <boxGeometry args={[1.08, 0.32, 0.96]} />
          </mesh>
          {/* 1st-Floor Suspended Ceiling 23×48 Acoustic Battens & 12,5 mm Ceiling Drywall beneath Floor Joists (Byggforsk 522.511!) */}
          <group position={[0, -0.44 - e * 0.25, -0.45]}>
            {[-0.45, 0.15].map((cz, ci) => (
              <mesh key={`fj-cb-${ci}`} position={[0, 0.04, cz]} material={mats.spruceWood}>
                <boxGeometry args={[2.24, 0.08, 0.14]} />
              </mesh>
            ))}
            <mesh position={[0, -0.025, -0.15]} material={mats.drywall} receiveShadow>
              <boxGeometry args={[2.26, 0.05, 1.38]} />
            </mesh>
          </group>
          {/* Continuous Exterior 9 mm GU-X Wind Barrier + Green Wind-Tight Acrylic Tape over Rim Joist (Byggforsk 522.351!) */}
          <group position={[0, 0.04, 1.06 + e * 0.85]}>
            <mesh material={mats.windBarrier} castShadow>
              <boxGeometry args={[2.32, 1.65, 0.04]} />
            </mesh>
            <mesh position={[0, 0.02, 0.024]} material={mats.tapeGreen}>
              <boxGeometry args={[2.32, 0.14, 0.008]} />
            </mesh>
            <LeaderCallout
              anchor={[-0.95, -0.45, 0.02]}
              labelPos={[-1.78, -0.48, 0.55]}
              code="6"
              label="Ubrutt GU-X vindsperre + tape over kantbjelke"
              show={showLabels}
            />
          </group>
          <LeaderCallout
            anchor={[0.65, 0.2, -0.8]}
            labelPos={[1.55, 0.2, -0.55]}
            code="2"
            label="Gulvbjelker 48×223 + kantbjelke"
            show={showLabels}
          />
        </group>

        {/* Galvanized Joist Hanger (Bjelkesko 48×160 + Anchor Nails!) */}
        <group position={[0.65, 0.02 + e * 0.05, 0.74 + e * 0.65]}>
          <mesh position={[0, -0.35, -0.14]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.24, 0.03, 0.28]} />
          </mesh>
          <mesh position={[-0.11, -0.08, -0.14]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.03, 0.56, 0.28]} />
          </mesh>
          <mesh position={[0.11, -0.08, -0.14]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[0.03, 0.56, 0.28]} />
          </mesh>
          {/* Flanges with 4,0×40 anchor nail heads */}
          <mesh position={[-0.2, -0.08, 0]} material={mats.galvanizedSteel}>
            <boxGeometry args={[0.16, 0.54, 0.03]} />
          </mesh>
          <mesh position={[0.2, -0.08, 0]} material={mats.galvanizedSteel}>
            <boxGeometry args={[0.16, 0.54, 0.03]} />
          </mesh>
          {[-0.2, -0.06, 0.08].map((ny, i) => (
            <React.Fragment key={i}>
              <mesh position={[-0.2, ny, -0.02]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_MACRO_GEOMS.nailHead} material={mats.boltSteel} />
              <mesh position={[0.2, ny, -0.02]} rotation={[Math.PI / 2, 0, 0]} geometry={SHARED_MACRO_GEOMS.nailHead} material={mats.boltSteel} />
            </React.Fragment>
          ))}
          <LeaderCallout
            anchor={[0.22, -0.15, 0.04]}
            labelPos={[1.48, -0.18, 0.35]}
            code="3"
            label="Bjelkesko 48×160 + 4,0×40 ankerspikre"
            show={showLabels}
          />
        </group>

        {/* Continuous Folded PE Vapor Barrier Strip (Dampsperrestrimmel — Blower Door key!) */}
        <group position={[0, 0.05 + e * 0.25, 0.36 - e * 0.25]}>
          {/* Wraps cleanly around top/bottom of joist line on warm inner face! */}
          <mesh position={[0, 0, -0.1]} material={mats.radonMembrane}>
            <boxGeometry args={[2.34, 1.38, 0.025]} />
          </mesh>
          <mesh position={[0, 0.68, -0.1]} material={mats.tapeGreen}>
            <boxGeometry args={[2.34, 0.1, 0.035]} />
          </mesh>
          <mesh position={[0, -0.68, -0.1]} material={mats.tapeGreen}>
            <boxGeometry args={[2.34, 0.1, 0.035]} />
          </mesh>
          <LeaderCallout
            anchor={[-1.12, 0.25, -0.1]}
            labelPos={[-1.62, 0.48, -0.15]}
            code="4"
            label="PE-dampsperrestrimmel (lufttett)"
            show={showLabels}
          />
        </group>

        {/* 22 mm Tongue-and-Groove Subfloor (Gulvspon P6) + Glue Bead + Countersunk Screws + 2nd Floor Bottom Plate */}
        <group position={[0, 0.46 + e * 0.82, 0]}>
          <mesh material={mats.subfloorWood} castShadow>
            <boxGeometry args={[2.34, 0.1, 2.05]} />
          </mesh>
          {/* Countersunk 4,2×55 subfloor screws (gulvsponskruer cc 150 mm) aligned along joists */}
          {[-0.65, 0.65].map((sx) =>
            [-0.75, -0.35, 0.05].map((sz, si) => (
              <mesh
                key={`sfs-${sx}-${si}`}
                position={[sx, 0.055, sz]}
                geometry={SHARED_MACRO_GEOMS.subfloorScrew}
                material={mats.boltSteel}
              />
            ))
          )}
          <mesh position={[0, 0.14, 0.62]} material={mats.spruceWood} castShadow>
            <boxGeometry args={[2.34, 0.18, 0.68]} />
          </mesh>
          <LeaderCallout
            anchor={[0.9, 0.1, 0.4]}
            labelPos={[1.52, 0.42, 0.3]}
            code="5"
            label="22 mm gulvspon (limt + skrudd cc 150)"
            show={showLabels}
          />
        </group>
      </group>
    );
  }

  // =========================================================================
  // 7. NEW: CHIMNEY ROOF — Pipegjennomføring i tak & brannskille (§ 11-8)
  // =========================================================================
  if (macroId === 'chimney_roof') {
    const pitch = (28 * Math.PI) / 180;
    return (
      <group position={[0, -0.2, 0]}>
        {/* Element Chimney Core, Mineral Wool Sleeve & Inner Ceramic Flue Pipe */}
        <group>
          <mesh position={[0, 0.1, 0]} material={mats.chimney} castShadow>
            <boxGeometry args={[0.88, 2.9, 0.88]} />
          </mesh>
          {/* Insulated mineral wool ring surrounding inner flue */}
          <mesh position={[0, 1.54, 0]} material={mats.insulation}>
            <cylinderGeometry args={[0.32, 0.32, 0.14, 20]} />
          </mesh>
          {/* Inner fireclay ceramic flue pipe (Ø150 mm) */}
          <mesh position={[0, 1.6, 0]} material={mats.radonPipe}>
            <cylinderGeometry args={[0.22, 0.22, 0.24, 20]} />
          </mesh>
          <mesh position={[0, 1.63, 0]} material={mats.windowFrame}>
            <cylinderGeometry args={[0.17, 0.17, 0.2, 18]} />
          </mesh>
          <LeaderCallout
            anchor={[0.44, 1.2, 0.2]}
            labelPos={[1.95, 1.45, 0.25]}
            code="1"
            label="Elementpipe Ø150 (≥ 800 mm over møne)"
            show={showLabels}
          />
        </group>

        {/* Non-combustible Rockwool Fire-Stop Collar (100 mm clearance!) */}
        <group position={[0, -0.22 - e * 0.25, 0]}>
          <mesh material={mats.insulation}>
            <boxGeometry args={[1.34, 0.62, 1.34]} />
          </mesh>
          <LeaderCallout
            anchor={[0.66, -0.22, -0.35]}
            labelPos={[2.12, -0.18, -0.35]}
            code="2"
            label="Brannsikker 100 mm klaring + steinull A1"
            show={showLabels}
          />
        </group>

        {/* Trimmed Roof Rafters keeping safe ≥ 100 mm fire distance */}
        <group position={[0, -0.12 - e * 0.5, 0]} rotation={[pitch, 0, 0]}>
          <mesh position={[-0.78, 0, 0]} material={mats.trussWood} castShadow>
            <boxGeometry args={[0.16, 0.42, 2.7]} />
          </mesh>
          <mesh position={[0.78, 0, 0]} material={mats.trussWood} castShadow>
            <boxGeometry args={[0.16, 0.42, 2.7]} />
          </mesh>
          <mesh position={[0, 0, -0.78]} material={mats.trussWood} castShadow>
            <boxGeometry args={[1.7, 0.42, 0.16]} />
          </mesh>
          <mesh position={[0, 0, 0.78]} material={mats.trussWood} castShadow>
            <boxGeometry args={[1.7, 0.42, 0.16]} />
          </mesh>
          <LeaderCallout
            anchor={[0.82, -0.05, 0.75]}
            labelPos={[2.15, -0.65, 0.6]}
            code="3"
            label="Utvekslede sperrer (≥ 100 mm fra pipe)"
            show={showLabels}
          />
        </group>

        {/* Watertight EPDM Underlayment Collar (Undertakskrage) + Mandatory Angled Uphill Rain-Diverter Channel (Avrenningsrenne, Byggforsk 544.106 / 525.866!) */}
        <group position={[0, 0.28 + e * 0.28, 0]} rotation={[pitch, 0, 0]}>
          <mesh material={mats.radonMembrane}>
            <boxGeometry args={[2.1, 0.03, 2.4]} />
          </mesh>
          <mesh position={[0, 0.14, 0]} material={mats.tapeGreen}>
            <boxGeometry args={[0.96, 0.26, 0.96]} />
          </mesh>
          {/* Angled galvanized underlayment water-diverter gutter uphill (-Z) steering meltwater/condensation cleanly around chimney! */}
          <group position={[0, 0.055, -0.78]} rotation={[0, 0.22, 0]}>
            <mesh material={mats.galvanizedSteel} castShadow>
              <boxGeometry args={[1.45, 0.025, 0.12]} />
            </mesh>
            <mesh position={[0, 0.038, 0.052]} material={mats.galvanizedSteel}>
              <boxGeometry args={[1.45, 0.075, 0.02]} />
            </mesh>
          </group>
          <LeaderCallout
            anchor={[-0.62, 0.08, -0.78]}
            labelPos={[-2.2, 0.45, -0.35]}
            code="4"
            label="Undertakskrage + avrenningsrenne (544.106)"
            show={showLabels}
          />
        </group>

        {/* Stepped Black Aluminum Chimney Flashing (Pipebeslag) + Roof Tiles + Rain Cap */}
        <group position={[0, 0.56 + e * 0.78, 0]} rotation={[pitch, 0, 0]}>
          {/* Surrounding roof tiles */}
          <mesh position={[-0.88, 0, 0]} material={mats.roofTile} castShadow>
            <boxGeometry args={[0.68, 0.1, 2.5]} />
          </mesh>
          <mesh position={[0.88, 0, 0]} material={mats.roofTile} castShadow>
            <boxGeometry args={[0.68, 0.1, 2.5]} />
          </mesh>
          {/* Flashing apron, vertical collar & counter-flashing reglet clamping bar (Klemlist m/elastisk fuge, Byggforsk 544.106!) */}
          <mesh position={[0, 0.08, 0.25]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[1.25, 0.05, 1.65]} />
          </mesh>
          <mesh position={[0, 0.24, 0]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[0.98, 0.34, 0.98]} />
          </mesh>
          <mesh position={[0, 0.43, 0]} material={mats.galvanizedSteel} castShadow>
            <boxGeometry args={[1.01, 0.048, 1.01]} />
          </mesh>
          <mesh position={[0, 0.465, 0]} material={mats.windowFrame}>
            <boxGeometry args={[0.96, 0.02, 0.96]} />
          </mesh>
          <LeaderCallout
            anchor={[0.52, 0.43, 0.35]}
            labelPos={[2.1, 0.52, 0.45]}
            code="5"
            label="Pipebeslag m/klemlist + pipehatt"
            show={showLabels}
          />
        </group>

        {/* Top Rain Cap supported on 4 Stainless Steel Corner Legs + Open Wire-Mesh Bird/Spark Arrestor Guard */}
        <group position={[0, 1.88 + e * 0.55, 0]}>
          <mesh material={mats.roofMetal} castShadow>
            <boxGeometry args={[1.08, 0.075, 1.08]} />
          </mesh>
          {/* Sloped cap crown bevel */}
          <mesh position={[0, 0.055, 0]} material={mats.roofMetal}>
            <boxGeometry args={[0.92, 0.04, 0.92]} />
          </mesh>
          {/* Open galvanized wire-mesh spark/bird arrestor grille (keeps inner terracotta flue clearly visible at 0% explode!) */}
          {[-0.25, -0.17, -0.09].map((my, mi) => (
            <React.Fragment key={`mring-${mi}`}>
              <mesh position={[0, my, 0.37]} geometry={SHARED_MACRO_GEOMS.meshBarH} material={mats.galvanizedSteel} />
              <mesh position={[0, my, -0.37]} geometry={SHARED_MACRO_GEOMS.meshBarH} material={mats.galvanizedSteel} />
              <mesh position={[0.37, my, 0]} geometry={SHARED_MACRO_GEOMS.meshBarZ} material={mats.galvanizedSteel} />
              <mesh position={[-0.37, my, 0]} geometry={SHARED_MACRO_GEOMS.meshBarZ} material={mats.galvanizedSteel} />
            </React.Fragment>
          ))}
          {[-0.22, -0.07, 0.07, 0.22].map((mp, pi) => (
            <React.Fragment key={`mvert-${pi}`}>
              <mesh position={[mp, -0.17, 0.37]} geometry={SHARED_MACRO_GEOMS.meshBarV} material={mats.galvanizedSteel} />
              <mesh position={[mp, -0.17, -0.37]} geometry={SHARED_MACRO_GEOMS.meshBarV} material={mats.galvanizedSteel} />
              <mesh position={[0.37, -0.17, mp]} geometry={SHARED_MACRO_GEOMS.meshBarV} material={mats.galvanizedSteel} />
              <mesh position={[-0.37, -0.17, mp]} geometry={SHARED_MACRO_GEOMS.meshBarV} material={mats.galvanizedSteel} />
            </React.Fragment>
          ))}
          {[
            [-0.38, -0.38],
            [0.38, -0.38],
            [-0.38, 0.38],
            [0.38, 0.38],
          ].map(([lx, lz], li) => (
            <mesh key={`cl-${li}`} position={[lx, -0.18, lz]} material={mats.boltSteel}>
              <boxGeometry args={[0.04, 0.34, 0.04]} />
            </mesh>
          ))}
        </group>
      </group>
    );
  }

  // =========================================================================
  // 8. NEW: MANIFOLD CABINET — Vanntett Rør-i-rør Fordelerskap (§ 15-5)
  // =========================================================================
  return (
    <group position={[0, -0.1, 0]}>
      {/* Recessed Watertight Powder-Coated Steel Cabinet */}
      <group position={[0, 0, -0.18 - e * 0.35]}>
        {/* Back & sides */}
        <mesh position={[0, 0, -0.25]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[2.1, 2.1, 0.06]} />
        </mesh>
        <mesh position={[-1.02, 0, 0]} material={mats.trimWhite}>
          <boxGeometry args={[0.06, 2.1, 0.52]} />
        </mesh>
        <mesh position={[1.02, 0, 0]} material={mats.trimWhite}>
          <boxGeometry args={[0.06, 2.1, 0.52]} />
        </mesh>
        <mesh position={[0, 1.02, 0]} material={mats.trimWhite}>
          <boxGeometry args={[2.1, 0.06, 0.52]} />
        </mesh>
        {/* Sloped watertight drain pan bottom */}
        <mesh position={[0, -0.98, 0]} material={mats.galvanizedSteel}>
          <boxGeometry args={[2.04, 0.1, 0.52]} />
        </mesh>
        <LeaderCallout
          anchor={[-1.02, 0.72, 0.1]}
          labelPos={[-2.2, 0.95, 0.15]}
          code="1"
          label="Vanntett sprutsikkert fordelerskap"
          show={showLabels}
        />
      </group>

      {/* Metallic PBR Brass Hot & Cold Distribution Manifolds with Compression Nuts & Pressure Gauge */}
      <group position={[0, 0.32, 0.05 + e * 0.35]}>
        {/* Hot brass manifold bar */}
        <mesh position={[0, 0.25, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.brass} castShadow>
          <cylinderGeometry args={[0.085, 0.085, 1.55, 16]} />
        </mesh>
        {/* Cold brass manifold bar */}
        <mesh position={[0, -0.25, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.brass} castShadow>
          <cylinderGeometry args={[0.085, 0.085, 1.55, 16]} />
        </mesh>
        {/* Brass Pressure Gauge (Manometer) & Mandatory Red Main Manual Shutoff Ball Valve (Hovedstoppekran, TEK17 § 15-5!) on Cold Main Intake */}
        <group position={[-0.78, -0.05, 0.08]}>
          <mesh material={mats.brass}>
            <cylinderGeometry args={[0.025, 0.025, 0.22, 10]} />
          </mesh>
          {/* Main Manual Ball Valve Body & Bright Red Lever Handle (Hovedstoppekran) */}
          <mesh position={[0, -0.14, 0]} material={mats.brass} castShadow>
            <cylinderGeometry args={[0.055, 0.055, 0.1, 12]} />
          </mesh>
          <mesh position={[0.075, -0.14, 0.055]} rotation={[0, 0, 0.18]} material={mats.blowerDoorRed} castShadow>
            <boxGeometry args={[0.18, 0.032, 0.026]} />
          </mesh>
          <mesh position={[0, 0.14, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
            <cylinderGeometry args={[0.095, 0.095, 0.045, 18]} />
          </mesh>
          <mesh position={[0, 0.14, 0.046]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
            <cylinderGeometry args={[0.08, 0.08, 0.01, 18]} />
          </mesh>
          {/* Red pressure gauge needle reading ~4 bar */}
          <mesh position={[0.012, 0.155, 0.054]} rotation={[0, 0, -0.55]} material={mats.pexRed}>
            <boxGeometry args={[0.01, 0.062, 0.004]} />
          </mesh>
        </group>
        {/* Red/Blue valve handles + hexagonal brass PEX compression nuts */}
        {[-0.5, -0.18, 0.14, 0.46].map((vx, i) => (
          <React.Fragment key={i}>
            <mesh position={[vx, 0.36, 0.08]} material={mats.pexRed}>
              <boxGeometry args={[0.1, 0.08, 0.08]} />
            </mesh>
            <mesh position={[vx, 0.12, 0]} material={mats.brass}>
              <cylinderGeometry args={[0.052, 0.052, 0.09, 6]} />
            </mesh>
            <mesh position={[vx, -0.14, 0.08]} material={mats.pexBlue}>
              <boxGeometry args={[0.1, 0.08, 0.08]} />
            </mesh>
            <mesh position={[vx, -0.38, 0]} material={mats.brass}>
              <cylinderGeometry args={[0.052, 0.052, 0.09, 6]} />
            </mesh>
          </React.Fragment>
        ))}
        <LeaderCallout
          anchor={[0.78, 0.25, 0.05]}
          labelPos={[2.15, 0.65, 0.2]}
          code="2"
          label="Samlestokk m/stengeventiler (messing)"
          show={showLabels}
        />
      </group>

      {/* Rør-i-rør PEX in Conduit (Varerør) exiting bottom through watertight grommets */}
      <group position={[0, -0.45, 0.05 + e * 0.68]}>
        {[-0.5, -0.18, 0.14, 0.46].map((px, i) => (
          <group key={i} position={[px, 0, 0]}>
            {/* Outer corrugated conduit (varerør) */}
            <mesh position={[0, -0.3, 0]} material={i % 2 === 0 ? mats.pexRed : mats.pexBlue} castShadow>
              <cylinderGeometry args={[0.058, 0.058, 1.25, 14]} />
            </mesh>
            {/* Inner 15mm PEX pipe peeking out at top */}
            <mesh position={[0, 0.42, 0]} material={mats.trimWhite}>
              <cylinderGeometry args={[0.032, 0.032, 0.4, 12]} />
            </mesh>
            {/* Rubber sealing grommet at cabinet bottom */}
            <mesh position={[0, -0.52, 0]} material={mats.windowFrame}>
              <cylinderGeometry args={[0.08, 0.08, 0.08, 14]} />
            </mesh>
          </group>
        ))}
        <LeaderCallout
          anchor={[-0.5, -0.65, 0.05]}
          labelPos={[-2.2, -0.45, 0.35]}
          code="3"
          label="Rør-i-rør (15 mm PEX i 25 mm varerør)"
          show={showLabels}
        />
      </group>

      {/* Ø25 mm Overflow Drain Pipe leading to Floor-Drain Room */}
      <group position={[0.72, -1.25 - e * 0.35, 0.05]}>
        <mesh material={mats.radonMembrane} castShadow>
          <cylinderGeometry args={[0.065, 0.065, 0.85, 14]} />
        </mesh>
        <LeaderCallout
          anchor={[0.06, 0.05, 0]}
          labelPos={[1.18, 0.72, 0.15]}
          code="4"
          label="Overløp Ø25 mm til rom med sluk (§ 15-5)"
          show={showLabels}
        />
      </group>

      {/* Motorized Water-Stop Valve (Automatisk Lekkasjestopper) + Sensor Wire & Bottom Drip-Pan Moisture Puck */}
      <group position={[-0.78, -0.55, 0.12 + e * 0.95]}>
        <mesh material={mats.tek17Circle} castShadow>
          <boxGeometry args={[0.32, 0.26, 0.24]} />
        </mesh>
        <mesh position={[0, -0.32, 0]} material={mats.boltSteel}>
          <cylinderGeometry args={[0.045, 0.045, 0.5, 12]} />
        </mesh>
        {/* Moisture sensor lead wire dropping cleanly onto open left drip-pan floor (clear of red pipe at X=-0.50!) */}
        <mesh position={[0.08, -0.24, -0.02]} rotation={[0, 0, 0.12]} material={mats.windowFrame}>
          <cylinderGeometry args={[0.008, 0.008, 0.28, 8]} />
        </mesh>
        <mesh position={[0.08, -0.365, -0.02]} material={mats.trimWhite} castShadow>
          <cylinderGeometry args={[0.058, 0.065, 0.032, 16]} />
        </mesh>
        <mesh position={[0.08, -0.346, -0.02]} material={mats.tek17Circle}>
          <cylinderGeometry args={[0.018, 0.018, 0.01, 10]} />
        </mesh>
        <LeaderCallout
          anchor={[-0.16, 0, 0.12]}
          labelPos={[-1.55, 0.12, 0.25]}
          code="5"
          label="Automatisk vannstoppventil + fuktsensor"
          show={showLabels}
        />
      </group>
    </group>
  );
};
