import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence } from '../BuildSequencePrimitives';

// Shared GPU BufferGeometries for repeated interior stair treads & balusters (cuts ~91 duplicate allocations!)
const SHARED_INTERIOR_GEOMS = {
  stairTread: new THREE.BoxGeometry(0.26, 0.042, 0.96),
  stairBaluster: new THREE.BoxGeometry(0.022, 0.92, 0.022),
  galleryBaluster: new THREE.BoxGeometry(0.022, 0.94, 0.022),
  birchLog: new THREE.CylinderGeometry(0.068, 0.072, 0.44, 10),
  ledTrim: new THREE.CylinderGeometry(0.052, 0.052, 0.014, 14),
  ledBulb: new THREE.CylinderGeometry(0.036, 0.036, 0.008, 14),
  diningLeg: new THREE.CylinderGeometry(0.022, 0.018, 0.72, 8),
  chairSeat: new THREE.BoxGeometry(0.4, 0.038, 0.4),
  chairBack: new THREE.BoxGeometry(0.4, 0.36, 0.034),
  chairLeg: new THREE.CylinderGeometry(0.014, 0.012, 0.44, 6),
  elkoBox: new THREE.BoxGeometry(0.046, 0.075, 0.075),
};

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

const SpinningBlowerFan: React.FC<{ mats: HouseMaterialBank }> = ({ mats }) => {
  const fanRef = useRef<THREE.Group | null>(null);
  useFrame((_, dt) => {
    if (fanRef.current) {
      fanRef.current.rotation.z -= dt * 14;
    }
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
  const stairSteps = Array.from({ length: 14 }, (_, i) => ({
    i,
    x: -1.35 - i * 0.165,
    y: 0.1 + i * 0.19,
  }));

  const balusters = Array.from({ length: 22 }, (_, i) => {
    const frac = i / 21;
    return {
      i,
      x: -1.3 - frac * 2.25,
      yBase: 0.1 + frac * 2.65,
    };
  });

  const anim12 = workersEnabled && step === 12;
  const anim13 = workersEnabled && step === 13;
  const anim14 = workersEnabled && step === 14;
  const anim15 = workersEnabled && step === 15;
  const anim16 = workersEnabled && step === 16;

  // Exact polygonal 2nd-floor interior gable drywall geometry (follows 34° sloped attic ceiling & frames escape window with zero gaps or roof poke-through!)
  const gableDrywallGeom = useMemo(() => {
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

    return new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: false });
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

  useEffect(() => {
    return () => {
      gableDrywallGeom.dispose();
      partitionWall2Geom.dispose();
    };
  }, [gableDrywallGeom, partitionWall2Geom]);

  return (
    <group name="systems-and-interior-phase">
      {/* ================================================================= */}
      {/* STEG 12: 200+350mm ull -> PE-dampsperre -> 48×48 installasjonssj. */}
      {/* ================================================================= */}
      {step >= 12 && layers.insulation && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-12-insulation">
            {/* 12.1 Main 200 mm Wall Insulation + 350 mm Loft Insulation */}
            <BuildPhaseWindow start={0.0} end={0.42} active={anim12} style="drop" distance={0.25}>
              <mesh position={[-3.25, 1.25, 3.74]} material={mats.insulation}>
                <boxGeometry args={[3.0, 2.38, 0.16]} />
              </mesh>
              <mesh position={[0.1, 1.25, 3.74]} material={mats.insulation}>
                <boxGeometry args={[1.5, 2.38, 0.16]} />
              </mesh>
              <mesh position={[2.5, 1.25, 3.74]} material={mats.insulation}>
                <boxGeometry args={[0.36, 2.38, 0.16]} />
              </mesh>
              <mesh position={[4.4, 1.25, 3.74]} material={mats.insulation}>
                <boxGeometry args={[0.55, 2.38, 0.16]} />
              </mesh>
              <mesh position={[-1.0, 1.25, -3.74]} material={mats.insulation}>
                <boxGeometry args={[3.4, 2.38, 0.16]} />
              </mesh>
              <mesh position={[3.8, 1.25, -3.74]} material={mats.insulation}>
                <boxGeometry args={[1.8, 2.38, 0.16]} />
              </mesh>
              <mesh position={[4.64, 1.25, -2.3]} material={mats.insulation}>
                <boxGeometry args={[0.16, 2.38, 2.9]} />
              </mesh>
              <mesh position={[4.64, 1.25, 2.3]} material={mats.insulation}>
                <boxGeometry args={[0.16, 2.38, 2.9]} />
              </mesh>
              <mesh position={[-4.64, 1.25, 0]} material={mats.insulation}>
                <boxGeometry args={[0.16, 2.38, 7.3]} />
              </mesh>
              <mesh position={[0, 5.62, 0]} material={mats.insulation}>
                <boxGeometry args={[9.2, 0.35, 3.9]} />
              </mesh>
              {/* 2nd-Floor Knee-Wall (200 mm) & 34° Sloped Rafter Mineral Wool Insulation (Skråtakisolasjon, TEK17 § 14-3!) */}
              <mesh position={[0, 3.5, 3.74]} material={mats.insulation}>
                <boxGeometry args={[9.2, 1.32, 0.16]} />
              </mesh>
              <mesh position={[0, 3.5, -3.74]} material={mats.insulation}>
                <boxGeometry args={[9.2, 1.32, 0.16]} />
              </mesh>
              <mesh position={[0, 4.86, -2.76]} rotation={[-0.593, 0, 0]} material={mats.insulation}>
                <boxGeometry args={[9.1, 0.14, 2.02]} />
              </mesh>
              <mesh position={[0, 4.86, 2.76]} rotation={[0.593, 0, 0]} material={mats.insulation}>
                <boxGeometry args={[9.1, 0.14, 2.02]} />
              </mesh>
              {/* Rigid Eaves Wind-Baffle Boards (Vindavleder, Byggforsk 525.106!) preserving 50 mm ventilation gap above sloped insulation! */}
              <mesh position={[0, 4.96, -2.84]} rotation={[-0.593, 0, 0]} material={mats.windBarrier}>
                <boxGeometry args={[9.16, 0.012, 2.25]} />
              </mesh>
              <mesh position={[0, 4.96, 2.84]} rotation={[0.593, 0, 0]} material={mats.windBarrier}>
                <boxGeometry args={[9.16, 0.012, 2.25]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 12.3 48×48 Interior Service Cavity Battens + Cross-Layer 50 mm Mineral Wool (Byggforsk 523.255: 200+50 mm = U ≤ 0,18!) */}
            {[0.6, 1.2, 1.8].map((y, idx) => (
              <BuildPieceSequence
                key={`inst-${y}`}
                start={0.74}
                end={1.0}
                index={idx}
                total={3}
                active={anim12}
                dropY={0.18}
              >
                {/* East wall 48×48 horizontal battens (both sides of East window) */}
                <mesh position={[4.52, y, 2.25]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 0.048, 2.7]} />
                </mesh>
                <mesh position={[4.52, y, -2.25]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 0.048, 2.7]} />
                </mesh>
                {/* West wall 48×48 horizontal battens (living/hallway dry zone, clear of wetroom membrane) */}
                <mesh position={[-4.52, y, 1.25]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 0.048, 4.65]} />
                </mesh>
                {/* Back North wall 48×48 horizontal battens (technical room & kitchen dry zone) */}
                <mesh position={[1.25, y, -3.62]} material={mats.spruceWood}>
                  <boxGeometry args={[6.4, 0.048, 0.048]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 50 mm Cross-Layer Service-Cavity Insulation Strips (Bryter kuldebro fra 48×198 stendere, maks 20 % på varm side av dampsperre!) */}
            <BuildPhaseWindow start={0.86} end={1.0} active={anim12} style="drop" distance={0.14}>
              <mesh position={[4.525, 0.9, -2.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 2.66]} />
              </mesh>
              <mesh position={[4.525, 1.5, -2.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 2.66]} />
              </mesh>
              <mesh position={[-4.525, 0.9, 1.25]} material={mats.insulation}>
                <boxGeometry args={[0.042, 0.54, 4.6]} />
              </mesh>
              <mesh position={[1.25, 0.9, -3.625]} material={mats.insulation}>
                <boxGeometry args={[6.32, 0.54, 0.042]} />
              </mesh>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* 12.2 Continuous 0.15 mm PE Vapor Barrier Foil (OMITTED behind wetroom outer walls per TEK17 § 13-9 / BVN 32.100 — NO double vapor barrier!) */}
      {step >= 12 && layers.membranes && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.42} end={0.64} active={anim12} style="scaleY" origin={[0, 0.05, 0]}>
            <group name="step-12-vapor-barrier-walls">
              <mesh position={[4.56, 1.25, 2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[4.56, 1.25, -2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              {/* West wall PE foil stops cleanly at z = -1.20 (dry zone only — prevents double vapor barrier behind bathroom membrane!) */}
              <mesh position={[-4.56, 1.25, 1.22]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[4.86, 2.4]} />
              </mesh>
              {/* North back wall PE foil covers technical room & kitchen dry zone (x ∈ [-2.00 .. +4.55]), omitted behind wetroom! */}
              <mesh position={[1.28, 1.25, -3.66]} material={mats.vaporBarrier}>
                <planeGeometry args={[6.52, 2.4]} />
              </mesh>
              {/* Floor-Junction Airtight PE Vapor Barrier Strip (Etasjeskiller-dampsperrestrimmel, Byggforsk 522.351) */}
              <mesh position={[4.57, 2.66, 0]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 0.36]} />
              </mesh>
              <mesh position={[-4.57, 2.66, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 0.36]} />
              </mesh>
              {/* Green airtight seam tape strips */}
              <mesh position={[4.555, 1.25, 2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
              <mesh position={[4.555, 1.25, -2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
              <mesh position={[-4.555, 1.25, 1.6]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
              <mesh position={[1.28, 1.25, -3.655]} material={mats.tapeGreen}>
                <boxGeometry args={[0.06, 2.4, 0.006]} />
              </mesh>
            </group>
          </BuildPhaseWindow>
          {/* 2nd-Floor Unbroken PE Vapor Barrier: Collar Ceiling + 34° Sloped Rafters + Knee Walls (Byggforsk 525.101!) */}
          <BuildPhaseWindow start={0.6} end={0.74} active={anim12} style="scaleX" origin={[0, 5.42, 0]}>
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
              {/* Airtight green tape along sloped ceiling / collar-beam junction */}
              <mesh position={[0, 5.39, -1.84]} material={mats.tapeGreen}>
                <boxGeometry args={[9.1, 0.008, 0.06]} />
              </mesh>
              <mesh position={[0, 5.39, 1.84]} material={mats.tapeGreen}>
                <boxGeometry args={[9.1, 0.008, 0.06]} />
              </mesh>
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 13: Aggregat/skap -> Spirokanaler -> PEX, K-rør & Varslere   */}
      {/* ================================================================= */}
      {step >= 13 && layers.mep && (
        <StepGroup stepId={13} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-13-mep-systems">
            {/* 13.1 Core Equipment: Ventilation Unit, Detailed Rør-i-rør Manifold Cabinet & NEK 400 Fuse Box */}
            <BuildPhaseWindow start={0.0} end={0.3} active={anim13} style="drop" distance={0.35}>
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
              </group>
              {/* Rør-i-rør Fordelerskap with true metallic PBR brass manifold bars & red/blue shutoff valves */}
              <group position={[-2.05, 1.3, -2.5]}>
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
              </group>
              {/* NEK 400 Sikringsskap with DIN rails & circuit breaker bank */}
              <group position={[-0.35, 1.45, -3.55]}>
                <mesh material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.52, 0.72, 0.16]} />
                </mesh>
                {[-0.14, 0.06, 0.22].map((dy, di) => (
                  <mesh key={`din-${di}`} position={[0, dy, 0.086]} material={mats.windowFrame}>
                    <boxGeometry args={[0.42, 0.08, 0.025]} />
                  </mesh>
                ))}
                {/* Main RCD / Jordfeilbryter toggle accents */}
                <mesh position={[-0.14, 0.22, 0.102]} material={mats.pexBlue}>
                  <boxGeometry args={[0.04, 0.03, 0.012]} />
                </mesh>
                <mesh position={[0.14, 0.22, 0.102]} material={mats.pexRed}>
                  <boxGeometry args={[0.05, 0.03, 0.012]} />
                </mesh>
              </group>
              {/* 200 L Norwegian Hot-Water Cylinder (Varmtvannsbereder OSO Saga 200L: Ø560 × H1250 mm!) + Safety Relief Valve + Tech-Room Floor Drain */}
              <group name="hot-water-tank-200l" position={[-1.66, 0.0, -3.22]}>
                <mesh position={[0, 0.62, 0]} material={mats.trimWhite} castShadow receiveShadow>
                  <cylinderGeometry args={[0.25, 0.25, 1.22, 20]} />
                </mesh>
                <mesh position={[0, 1.24, 0]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.252, 0.252, 0.036, 20]} />
                </mesh>
                {/* Top brass mixing valve & hot/cold connections (cleanly below HRV unit at Y=1.425!) */}
                <mesh position={[0, 1.31, 0]} material={mats.brass}>
                  <cylinderGeometry args={[0.02, 0.02, 0.12, 10]} />
                </mesh>
                <mesh position={[-0.075, 1.3, 0]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.013, 0.013, 0.1, 8]} />
                </mesh>
                <mesh position={[0.075, 1.3, 0]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.013, 0.013, 0.1, 8]} />
                </mesh>
                {/* Safety relief drip line routed visibly down toward technical-room floor drain */}
                <mesh position={[0.27, 0.48, 0.1]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.01, 0.01, 0.92, 8]} />
                </mesh>
              </group>
              {/* Technical Room Floor Drain Grate (Sluk i teknisk rom, TEK17 § 13-15!) */}
              <mesh position={[-1.05, 0.012, -2.85]} material={mats.boltSteel}>
                <boxGeometry args={[0.16, 0.01, 0.16]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 13.2 Spiro Ventilation Ducts (Supply Blue & Exhaust Amber) */}
            <BuildPhaseWindow start={0.3} end={0.65} active={anim13} style="drop" distance={0.25}>
              <group name="ventilation-ducts">
                <mesh position={[-1.25, 3.25, -3.15]} material={mats.ventSupply} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 1.95, 14]} />
                </mesh>
                <mesh position={[-0.95, 3.25, -3.15]} material={mats.ventExhaust} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 1.95, 14]} />
                </mesh>
                {/* Insulated roof exhaust riser tucked 100% inside cold attic directly beneath rear roof takhette (zero exterior roof poke-through!) */}
                <mesh position={[-1.1, 5.64, -1.65]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.1, 0.1, 0.56, 12]} />
                </mesh>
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
                {/* Condensation-Insulated Fresh-Air Intake Duct (50 mm foil-faced lamellmatte, Byggforsk 552.304!) routed cleanly inside joist cavity (Y = 2.64, above bathroom ceiling!) */}
                <mesh position={[-3.08, 2.64, -3.12]} rotation={[0, 0, Math.PI / 2]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.095, 0.095, 3.45, 14]} />
                </mesh>
                <mesh position={[-1.38, 2.42, -3.12]} material={mats.galvanizedSteel} castShadow>
                  <cylinderGeometry args={[0.095, 0.095, 0.44, 14]} />
                </mesh>
                {/* Foil seam tape bands along condensation-insulated intake duct */}
                {[-4.2, -3.1, -2.0].map((tx, ti) => (
                  <mesh key={`itape-${ti}`} position={[tx, 2.64, -3.12]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.1, 0.1, 0.04, 14]} />
                  </mesh>
                ))}
                {/* Acoustic Duct Silencers (Lydfeller Ø160) & Round Ceiling Diffuser Valves (Ventiler) */}
                <mesh position={[-1.25, 2.7, -3.15]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.12, 0.12, 0.65, 14]} />
                </mesh>
                <mesh position={[-0.95, 2.7, -3.15]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.12, 0.12, 0.65, 14]} />
                </mesh>
                {[
                  [2.8, 2.506, 1.45],
                  [2.8, 2.506, -1.6],
                  [-3.1, 2.506, -2.4],
                ].map(([vx, vy, vz], idx) => (
                  <mesh key={`vdiff-${idx}`} position={[vx, vy, vz]} material={mats.trimWhite}>
                    <cylinderGeometry args={[0.095, 0.075, 0.035, 16]} />
                  </mesh>
                ))}
              </group>
            </BuildPhaseWindow>

            {/* 13.3 Rør-i-rør PEX Pipes, K-rør Conduits & 230V Smoke Detectors */}
            <BuildPhaseWindow start={0.65} end={1.0} active={anim13} style="drop" distance={0.2}>
              <group position={[-2.05, 1.3, -2.5]}>
                {[-0.14, -0.06, 0.02, 0.1].map((dz, idx) => (
                  <mesh
                    key={`pex-drop-${idx}`}
                    position={[0, -0.62, dz]}
                    material={idx % 2 === 0 ? mats.pexRed : mats.pexBlue}
                  >
                    <cylinderGeometry args={[0.014, 0.014, 0.85, 8]} />
                  </mesh>
                ))}
                {/* Horizontal PEX supply lines tucked neatly inside rear 48×48 service cavity (world Z = -3.67, cleanly behind Step 15 drywall!) */}
                <mesh position={[1.8, -0.95, -1.17]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.015, 0.015, 3.6, 8]} />
                </mesh>
                <mesh position={[1.8, -0.99, -1.17]} rotation={[0, 0, Math.PI / 2]} material={mats.pexBlue}>
                  <cylinderGeometry args={[0.015, 0.015, 3.6, 8]} />
                </mesh>
              </group>
              <group position={[-0.35, 1.45, -3.55]}>
                {[-0.14, -0.04, 0.06, 0.16].map((dx, idx) => (
                  <mesh key={`kr-${idx}`} position={[dx, 0.7, 0]} material={mats.electricConduit}>
                    <cylinderGeometry args={[0.01, 0.01, 1.1, 8]} />
                  </mesh>
                ))}
              </group>
              {/* 16 mm Flexible K-rør Conduits & Recessed ELKO Wall Outlet/Switch Boxes inside 48×48 Service Cavity (no vapor-barrier puncture!) */}
              <group name="service-cavity-electrical">
                {[
                  { x: 4.52, z: 2.8, boxY: 0.25 },
                  { x: 4.52, z: 1.5, boxY: 1.05 },
                  { x: -4.52, z: 2.2, boxY: 0.25 },
                  { x: -4.52, z: 0.4, boxY: 1.05 },
                ].map((el, ei) => (
                  <group key={`elko-${ei}`} position={[el.x, 0, el.z]}>
                    <mesh position={[0, (2.48 + el.boxY) / 2, 0]} material={mats.electricConduit}>
                      <cylinderGeometry args={[0.01, 0.01, 2.48 - el.boxY, 8]} />
                    </mesh>
                    {/* Blue ELKO recessed junction box (pooled geometry!) */}
                    <mesh position={[0, el.boxY, 0]} geometry={SHARED_INTERIOR_GEOMS.elkoBox} material={mats.pexBlue} />
                  </group>
                ))}
              </group>
              {/* 230V Interconnected Optical Smoke Detectors (Røykvarslere, TEK17 § 11-12) with Clipped Red Status LED */}
              <group position={[0.2, 2.495, 1.0]}>
                <mesh material={mats.trimWhite}>
                  <cylinderGeometry args={[0.075, 0.075, 0.035, 16]} />
                </mesh>
                <mesh position={[0.03, -0.02, 0.02]} material={mats.redLed}>
                  <sphereGeometry args={[0.008, 8, 8]} />
                </mesh>
              </group>
              <group position={[0.2, 5.34, 0.2]}>
                <mesh material={mats.trimWhite}>
                  <cylinderGeometry args={[0.075, 0.075, 0.035, 16]} />
                </mesh>
                <mesh position={[0.03, -0.02, 0.02]} material={mats.redLed}>
                  <sphereGeometry args={[0.008, 8, 8]} />
                </mesh>
              </group>
              {/* Air-to-Water Heat Pump Outdoor Inverter Unit (Luft-til-vann varmepumpe) on West Tech Wall */}
              <group name="tek17-heat-pump-outdoor" position={[-5.14, 0.68, -2.45]}>
                {/* Vibration-damping galvanized wall console brackets */}
                <mesh position={[0.14, -0.4, -0.32]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.42, 0.04, 0.05]} />
                </mesh>
                <mesh position={[0.14, -0.4, 0.32]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.42, 0.04, 0.05]} />
                </mesh>
                {/* Outdoor unit powder-coated housing */}
                <mesh material={mats.trimWhite} castShadow receiveShadow>
                  <boxGeometry args={[0.4, 0.78, 0.92]} />
                </mesh>
                {/* Dark circular intake grille & spinning inverter fan */}
                <mesh position={[-0.205, 0.0, 0.1]} rotation={[0, 0, Math.PI / 2]} material={mats.stoveIron}>
                  <cylinderGeometry args={[0.29, 0.29, 0.025, 22]} />
                </mesh>
                <SpinningHeatPumpFan mats={mats} />
                {/* Insulated refrigerant pipe bundle entering wall */}
                <mesh position={[0.22, -0.18, -0.38]} rotation={[0, 0, Math.PI / 2]} material={mats.drainPipe}>
                  <cylinderGeometry args={[0.038, 0.038, 0.38, 10]} />
                </mesh>
              </group>
              {/* Modern Norwegian EV Wallbox Charger (Elbillader 22 kW) on West Wall near Driveway */}
              <group name="ev-wallbox-charger" position={[-4.94, 1.32, 2.85]}>
                <mesh material={mats.stoveIron} castShadow>
                  <boxGeometry args={[0.12, 0.34, 0.22]} />
                </mesh>
                {/* Glowing cyan LED readiness bar (100% cutaway-clipped!) */}
                <mesh position={[-0.065, 0.06, 0]} material={mats.cyanLed}>
                  <boxGeometry args={[0.01, 0.02, 0.12]} />
                </mesh>
                {/* Coiled Type-2 charging cable loop */}
                <mesh position={[-0.05, -0.26, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.drainPipe}>
                  <torusGeometry args={[0.14, 0.018, 8, 18]} />
                </mesh>
              </group>
              {/* Twin Brushed-Aluminum Exterior Ventilation Facade Grilles (Inntak & Avkast ≥ 2,0 m apart, TEK17 § 13-2, aligned with joist-cavity duct at Y=2.64!) */}
              {[-3.12, -0.85].map((gz, gi) => (
                <group key={`vent-grille-${gi}`} position={[-4.88, 2.64, gz]}>
                  <mesh material={mats.galvanizedSteel} castShadow>
                    <boxGeometry args={[0.04, 0.22, 0.22]} />
                  </mesh>
                  {[-0.06, -0.02, 0.02, 0.06].map((ly, li) => (
                    <mesh key={li} position={[-0.022, ly, 0]} rotation={[0, 0, -0.35]} material={mats.windowFrame}>
                      <boxGeometry args={[0.015, 0.016, 0.17]} />
                    </mesh>
                  ))}
                </group>
              ))}
              {/* Frost-Free Exterior Brass/Chrome Garden Tap (Frostfri utekran) beside East Terrace */}
              <group name="frostfree-garden-tap" position={[4.93, 0.58, 2.25]}>
                <mesh rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
                  <cylinderGeometry args={[0.016, 0.016, 0.14, 10]} />
                </mesh>
                <mesh position={[0.05, 0.04, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.028, 0.028, 0.018, 10]} />
                </mesh>
              </group>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 14: Våtrom i 100 % BVN-kronologi:                            */}
      {/* 14.1 Våtromsplater, WC-kasse & fallstøp ->                        */}
      {/* 14.2 Slukmansjett, hjørnebånd & 2× smøremembran ->                */}
      {/* 14.3 Vegg-/gulvflis, dusjmosaikk, slukrist & silikon ->           */}
      {/* 14.4 Dusjglass, termostatdusj, servant/speil, WC & håndkletørker  */}
      {/* ================================================================= */}
      {step >= 14 && layers.interior && (
        <StepGroup stepId={14} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-14-wetroom-bathroom">
            {/* 14.1 Green Moisture-Resistant Våtromsgips + WC Cistern Box + Sloped Screed Base & Drain Housing */}
            <BuildPhaseWindow start={0.0} end={0.22} active={anim14} style="drop" distance={0.18}>
              {/* 12,5 mm green moisture-resistant wetroom wall boards (West & North walls) */}
              <mesh position={[-4.49, 1.24, -2.42]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[0.016, 2.44, 2.34]} />
              </mesh>
              <mesh position={[-3.28, 1.24, -3.57]} material={mats.wetroomBoard} receiveShadow>
                <boxGeometry args={[2.44, 2.44, 0.016]} />
              </mesh>
              {/* Boxed-in WC cistern enclosure on West wall (SW bathroom corner) */}
              <mesh position={[-4.36, 0.6, -1.62]} material={mats.wetroomBoard} castShadow receiveShadow>
                <boxGeometry args={[0.24, 1.14, 0.62]} />
              </mesh>
              {/* Fiber-reinforced sloped floor screed (1:50 fall mot sluk) + 25 mm door threshold curb */}
              <mesh position={[-3.28, 0.016, -2.42]} material={mats.concrete} receiveShadow>
                <boxGeometry args={[2.42, 0.024, 2.32]} />
              </mesh>
              <mesh position={[-2.07, 0.032, -2.42]} material={mats.concrete} receiveShadow>
                <boxGeometry args={[0.06, 0.044, 2.32]} />
              </mesh>
              {/* Clamping floor drain housing embedded flush in NW shower corner */}
              <mesh position={[-3.75, 0.026, -2.95]} material={mats.drainPipe}>
                <cylinderGeometry args={[0.095, 0.085, 0.028, 16]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 14.2 FIRST: Slukmansjett, Pipe Collars & Fiber Corner Bands -> THEN 2-Coat Blue Waterproof Membrane! */}
            <BuildPhaseWindow start={0.22} end={0.34} active={anim14} style="drop" distance={0.16}>
              {/* Self-adhesive slukmansjett + stainless clamping ring seated wet-in-wet in shower drain */}
              <group position={[-3.75, 0.036, -2.95]}>
                <mesh material={mats.radonMembrane}>
                  <boxGeometry args={[0.42, 0.005, 0.42]} />
                </mesh>
                <mesh position={[0, 0.006, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <torusGeometry args={[0.082, 0.01, 8, 20]} />
                </mesh>
              </group>
              {/* Reinforced waterproofing fiber corner bands (Hjørnebånd / Fiberremse, BVN 41.201) */}
              <mesh position={[-4.468, 0.075, -2.42]} material={mats.tapeGreen}>
                <boxGeometry args={[0.014, 0.11, 2.32]} />
              </mesh>
              <mesh position={[-3.28, 0.075, -3.548]} material={mats.tapeGreen}>
                <boxGeometry args={[2.42, 0.11, 0.014]} />
              </mesh>
              <mesh position={[-4.468, 1.22, -3.548]} material={mats.tapeGreen}>
                <boxGeometry args={[0.046, 2.36, 0.046]} />
              </mesh>
              {/* Pipe collars (Rørmansjetter) around cc 150 shower boxes & vanity outlets */}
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
            </BuildPhaseWindow>

            <BuildPhaseWindow start={0.34} end={0.48} active={anim14} style="drop" distance={0.14}>
              {/* Continuous 2-coat blue liquid waterproofing membrane (≥ 1,5 kg/m²) across floor, 25 mm curb, wet walls & WC box */}
              <mesh position={[-3.28, 0.034, -2.42]} material={mats.wetroomMembrane}>
                <boxGeometry args={[2.42, 0.01, 2.32]} />
              </mesh>
              <mesh position={[-4.476, 1.24, -2.42]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.012, 2.42, 2.32]} />
              </mesh>
              <mesh position={[-3.28, 1.24, -3.556]} material={mats.wetroomMembrane}>
                <boxGeometry args={[2.42, 2.42, 0.012]} />
              </mesh>
              <mesh position={[-4.354, 0.6, -1.62]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.252, 1.15, 0.632]} />
              </mesh>
              <mesh position={[-2.07, 0.046, -2.42]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.064, 0.032, 2.32]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 14.3 Porcelain 60×60 Floor & Wall Tiles + Shower Mosaic Tray + Stainless Drain Grate + White Silicone Beads */}
            <BuildPhaseWindow start={0.48} end={0.76} active={anim14} style="drop" distance={0.18}>
              {/* Solid 60×60 porcelain floor tiles (opaque so workers stand solidly grounded!) */}
              <mesh position={[-3.28, 0.049, -2.42]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[2.4, 0.02, 2.3]} />
              </mesh>
              {/* Recessed 90×90 cm NW shower zone tile frame + stainless slotted drain grate */}
              <mesh position={[-3.75, 0.06, -2.95]} material={mats.boltSteel} castShadow>
                <boxGeometry args={[0.18, 0.008, 0.18]} />
              </mesh>
              {[-0.05, -0.025, 0, 0.025, 0.05].map((dz, di) => (
                <mesh key={`h-dslot-${di}`} position={[-3.75, 0.065, -2.95 + dz]} material={mats.windowFrame}>
                  <boxGeometry args={[0.135, 0.003, 0.01]} />
                </mesh>
              ))}
              {/* Full-height 60×60 porcelain wall tiles on West & North wetroom walls + tiled WC cistern box */}
              <mesh position={[-4.462, 1.25, -2.42]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[0.016, 2.42, 2.3]} />
              </mesh>
              <mesh position={[-3.28, 1.25, -3.542]} material={mats.wetroomTile} receiveShadow>
                <boxGeometry args={[2.4, 2.42, 0.016]} />
              </mesh>
              <mesh position={[-4.345, 0.61, -1.62]} material={mats.wetroomTile} castShadow receiveShadow>
                <boxGeometry args={[0.268, 1.16, 0.648]} />
              </mesh>
              {/* Mandatory 15 mm bottom cistern leak-indicator slot (BVN 42.105) */}
              <mesh position={[-4.208, 0.078, -1.62]} material={mats.windowFrame}>
                <boxGeometry args={[0.01, 0.02, 0.34]} />
              </mesh>
              {/* Clean mold-resistant white silicone beads in wall/wall & wall/floor corners */}
              <mesh position={[-4.448, 1.24, -3.528]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.009, 0.009, 2.38, 8]} />
              </mesh>
              <mesh position={[-3.28, 0.064, -3.528]} rotation={[0, 0, Math.PI / 2]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.009, 0.009, 2.36, 8]} />
              </mesh>
              <mesh position={[-4.448, 0.064, -2.42]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.009, 0.009, 2.26, 8]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 14.4 Sanitary Fixtures & IP44 Fittings installed strictly AFTER tiling & silicone! */}
            <BuildPhaseWindow start={0.76} end={1.0} active={anim14} style="drop" distance={0.2}>
              {/* 8 mm Tempered Glass Shower Screen separating NW shower cleanly (leaves Ø1500 wheelchair circle 100 % clear!) */}
              <group position={[-3.05, 1.06, -3.05]}>
                <mesh material={mats.windowGlass}>
                  <boxGeometry args={[0.015, 2.0, 0.96]} />
                </mesh>
                {/* Wall chrome U-channel + top horizontal stabilizer bar to West wall */}
                <mesh position={[0, 0, -0.47]} material={mats.windowFrame}>
                  <boxGeometry args={[0.028, 2.02, 0.028]} />
                </mesh>
                <mesh position={[-0.7, 0.94, 0.42]} rotation={[0, 0, Math.PI / 2]} material={mats.windowFrame}>
                  <cylinderGeometry args={[0.009, 0.009, 1.4, 8]} />
                </mesh>
              </group>
              {/* Thermostatic Shower Mixer (cc 150) + Riser + Overhead Rain Shower + Handheld Wand */}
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
              {/* Modern Oak Bathroom Vanity + Ceramic Basin + Faucet + Backlit LED Mirror (NE wall) */}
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
              </group>
              {/* Sculpted Wall-Hung Rimless WC + Dual-Flush Chrome Plate (SW West wall) */}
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
              {/* Chrome Heated Towel Rail (Håndkletørker) on West wall between shower & WC */}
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
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 15: Parkett/gips -> Pipe/ovn -> Trappetrinn -> Spiler ≤100mm */}
      {/* ================================================================= */}
      {step >= 15 && layers.interior && (
        <StepGroup stepId={15} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-15-interior-pipe-stairs">
            {/* 15.1 Oak Parquet, 12.5 mm Drywall, White Baseboards & Modern Norwegian Kitchen Cabinetry */}
            <BuildPhaseWindow start={0.0} end={0.28} active={anim15} style="drop" distance={0.18}>
              <mesh position={[1.35, 0.018, 0]} material={mats.parquet} receiveShadow>
                <boxGeometry args={[6.5, 0.018, 7.2]} />
              </mesh>
              <mesh position={[-3.2, 0.018, 1.3]} material={mats.parquet} receiveShadow>
                <boxGeometry args={[2.6, 0.018, 4.6]} />
              </mesh>
              <mesh position={[-2.0, 1.27, -2.4]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.12, 2.5, 2.4]} />
              </mesh>
              <mesh position={[-3.2, 1.27, -1.2]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.5, 2.5, 0.12]} />
              </mesh>
              {/* Enclosed 1st-Floor Technical Room (Teknisk rom) walls & white compact door with crisp casing trims */}
              <mesh position={[-0.02, 1.27, -2.94]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.1, 2.5, 1.38]} />
              </mesh>
              <mesh position={[-1.01, 1.27, -2.26]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.02, 2.5, 0.1]} />
              </mesh>
              <group position={[-1.05, 1.05, -2.2]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.82, 2.02, 0.045]} />
                </mesh>
                {/* Crisp white door casing trims (gerikter) */}
                <mesh position={[-0.44, 0.02, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0.44, 0.02, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0, 1.045, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.95, 0.068, 0.026]} />
                </mesh>
                <mesh position={[0.3, -0.04, 0.04]} material={mats.boltSteel}>
                  <boxGeometry args={[0.11, 0.02, 0.045]} />
                </mesh>
              </group>
              {/* Mandatory 6 kg ABC Powder Fire Extinguisher (Brannslokkeapparat, TEK17 § 11-16!) mounted cleanly beside Technical Room Door */}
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
              {/* Crisp White Interior Baseboards (Fotlister 12×58 mm) along living/kitchen/technical-room partitions & East/West/rear walls */}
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
              <mesh position={[4.5, 0.055, 0]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 7.2]} />
              </mesh>
              <mesh position={[-4.48, 0.055, 1.22]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 4.84]} />
              </mesh>
              <mesh position={[-0.32, 0.055, -3.6]} material={mats.trimWhite}>
                <boxGeometry args={[2.95, 0.065, 0.016]} />
              </mesh>
              {/* Modern Scandinavian Kitchen along Rear-Right Wall (Høyskap m/stekeovn & kjøl, benk, vask, induksjon & ventilator) */}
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
                {/* Stainless steel sink basin & arched gooseneck kitchen tap beneath kitchen window */}
                <mesh position={[-0.65, 0.916, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.68, 0.012, 0.44]} />
                </mesh>
                <mesh position={[-0.65, 1.05, -0.22]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.014, 0.016, 0.28, 10]} />
                </mesh>
                <mesh position={[-0.65, 1.18, -0.14]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.012, 0.012, 0.17, 10]} />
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
                <mesh position={[1.38, 1.92, -0.1]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.62, 0.72, 0.36]} />
                </mesh>
                {/* Warm Under-Cabinet LED Kitchen Task Light Strip (Benkebelysning, cutaway-clipped!) */}
                <mesh position={[1.38, 1.552, -0.1]} material={mats.warmLed}>
                  <boxGeometry args={[0.54, 0.012, 0.035]} />
                </mesh>
                {/* Ceramic Kitchen Backsplash Tile Strip (Sprutplate / kjøkkenflis) between oak counter & cabinets */}
                <mesh position={[0.72, 1.28, -0.32]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[1.9, 0.72, 0.016]} />
                </mesh>
              </group>
              {/* Finished 1st-Floor Painted White Gypsum Ceiling (12,5 mm gipshimling, Y=2.523 — 18 mm clear below joists for zero Z-fighting!) */}
              <group name="first-floor-finished-ceiling">
                <mesh position={[1.66, 2.523, 0]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[5.68, 0.016, 7.22]} />
                </mesh>
                <mesh position={[-2.86, 2.523, -1.61]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[3.28, 0.016, 3.98]} />
                </mesh>
                <mesh position={[-2.86, 2.523, 3.02]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[3.28, 0.016, 1.2]} />
                </mesh>
                <mesh position={[-4.06, 2.523, 1.4]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[0.9, 0.016, 1.98]} />
                </mesh>
                {/* 6 Recessed Warm LED Ceiling Downlights protruding 8 mm flush beneath ceiling face (100% cutaway-clipped!) */}
                {[
                  [1.8, -2.5],
                  [3.3, -2.5],
                  [3.4, 0.2],
                  [3.4, 1.75],
                  [0.4, 1.75],
                  [-0.2, -1.8],
                ].map(([lx, lz], li) => (
                  <group key={`cspot-${li}`} position={[lx, 2.506, lz]}>
                    <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                    <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                  </group>
                ))}
              </group>
              {/* Solid White Interior Bathroom Door with Brushed Steel Handle & White Door Casing Trims (Gerikter) */}
              <group position={[-2.6, 1.05, -1.14]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.84, 2.02, 0.045]} />
                </mesh>
                <mesh position={[-0.45, 0.02, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0.45, 0.02, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.068, 2.1, 0.026]} />
                </mesh>
                <mesh position={[0, 1.045, 0.015]} material={mats.trimWhite}>
                  <boxGeometry args={[0.97, 0.068, 0.026]} />
                </mesh>
                <mesh position={[0.31, -0.04, 0.04]} material={mats.boltSteel}>
                  <boxGeometry args={[0.11, 0.02, 0.045]} />
                </mesh>
              </group>
              {/* Finished Painted Interior Drywall Linings (12,5 mm gips) rising flush to Y=2.52 ceiling (zero exposed spruce top-plate strip!) */}
              <mesh position={[-0.32, 1.27, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.95, 2.5, 0.025]} />
              </mesh>
              <mesh position={[3.68, 1.27, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.72, 2.5, 0.025]} />
              </mesh>
              <mesh position={[2.0, 0.5, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.64, 1.0, 0.025]} />
              </mesh>
              <mesh position={[2.0, 2.31, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.64, 0.42, 0.025]} />
              </mesh>
              {/* Complete East 1st-floor drywall around East living room window rising flush to ceiling */}
              <mesh position={[4.52, 1.27, 2.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 2.5, 2.86]} />
              </mesh>
              <mesh position={[4.52, 1.27, -2.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 2.5, 2.86]} />
              </mesh>
              <mesh position={[4.52, 0.43, 0]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 0.86, 1.62]} />
              </mesh>
              <mesh position={[4.52, 2.31, 0]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 0.42, 1.62]} />
              </mesh>
              {/* Crisp White Interior Window Casings (Gerikter) & Deep Reveal Linings (Utforinger) for 1st-Floor East & Rear Kitchen Windows! */}
              <group name="first-floor-east-window-trim" position={[4.502, 1.475, 0]}>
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
                <mesh position={[0.12, 0.62, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.24, 0.02, 1.6]} />
                </mesh>
                <mesh position={[0.12, -0.62, 0]} material={mats.trimWhite}>
                  <boxGeometry args={[0.24, 0.02, 1.6]} />
                </mesh>
                <mesh position={[0.12, 0, -0.795]} material={mats.trimWhite}>
                  <boxGeometry args={[0.24, 1.24, 0.02]} />
                </mesh>
                <mesh position={[0.12, 0, 0.795]} material={mats.trimWhite}>
                  <boxGeometry args={[0.24, 1.24, 0.02]} />
                </mesh>
              </group>
              <group name="first-floor-kitchen-window-trim" position={[2.0, 1.55, -3.602]}>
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
                <mesh position={[0, 0.545, -0.12]} material={mats.trimWhite}>
                  <boxGeometry args={[1.6, 0.02, 0.24]} />
                </mesh>
                <mesh position={[0, -0.545, -0.12]} material={mats.trimWhite}>
                  <boxGeometry args={[1.6, 0.02, 0.24]} />
                </mesh>
                <mesh position={[-0.795, 0, -0.12]} material={mats.trimWhite}>
                  <boxGeometry args={[0.02, 1.09, 0.24]} />
                </mesh>
                <mesh position={[0.795, 0, -0.12]} material={mats.trimWhite}>
                  <boxGeometry args={[0.02, 1.09, 0.24]} />
                </mesh>
              </group>
              {/* Complete West 1st-floor painted drywall behind staircase rising flush to ceiling */}
              <mesh position={[-4.5, 1.27, 1.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 2.5, 4.86]} />
              </mesh>
              {/* White ELKO wall socket & switch faceplates aligned over ALL Step 13 recessed cavity boxes */}
              {[
                { x: 4.5, y: 0.25, z: 2.8 },
                { x: 4.5, y: 1.05, z: 1.5 },
                { x: -4.48, y: 0.25, z: 2.2 },
                { x: -4.48, y: 1.05, z: 0.4 },
              ].map((sw, si) => (
                <mesh key={`elko-plate-${si}`} position={[sw.x, sw.y, sw.z]} material={mats.trimWhite}>
                  <boxGeometry args={[0.012, 0.084, 0.084]} />
                </mesh>
              ))}
              {/* 2nd-Floor Complete Finished Oak Parquet (all 4 panels around stairwell!), White Knee-Wall Drywall, Partition & Loft Ceiling */}
              <group name="second-floor-finished-interior">
                <mesh position={[1.76, 2.814, 0]} material={mats.parquet} receiveShadow>
                  <boxGeometry args={[5.82, 0.018, 7.26]} />
                </mesh>
                <mesh position={[-2.86, 2.814, -1.62]} material={mats.parquet} receiveShadow>
                  <boxGeometry args={[3.38, 0.018, 4.02]} />
                </mesh>
                <mesh position={[-2.86, 2.814, 3.04]} material={mats.parquet} receiveShadow>
                  <boxGeometry args={[3.38, 0.018, 1.2]} />
                </mesh>
                <mesh position={[-4.08, 2.814, 1.42]} material={mats.parquet} receiveShadow>
                  <boxGeometry args={[0.92, 0.018, 2.02]} />
                </mesh>
                {/* Painted white knee walls, baseboards (fotlister), sloped 34° attic drywall ceilings (skråhimling) & flat loft ceiling */}
                <mesh position={[0, 3.5, -3.64]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[9.2, 1.38, 0.025]} />
                </mesh>
                <mesh position={[0, 3.5, 3.64]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[9.2, 1.38, 0.025]} />
                </mesh>
                <mesh position={[0, 2.852, -3.62]} material={mats.trimWhite}>
                  <boxGeometry args={[9.0, 0.062, 0.016]} />
                </mesh>
                <mesh position={[0, 2.852, 3.62]} material={mats.trimWhite}>
                  <boxGeometry args={[9.0, 0.062, 0.016]} />
                </mesh>
                <mesh position={[0, 4.72, -2.76]} rotation={[-0.593, 0, 0]} material={mats.drywall}>
                  <boxGeometry args={[9.18, 0.024, 2.12]} />
                </mesh>
                <mesh position={[0, 4.72, 2.76]} rotation={[0.593, 0, 0]} material={mats.drywall}>
                  <boxGeometry args={[9.18, 0.024, 2.12]} />
                </mesh>
                <mesh position={[0, 5.36, 0]} material={mats.drywall}>
                  <boxGeometry args={[9.18, 0.025, 3.88]} />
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
                {/* Insulated Attic Access Hatch (Loftsluke 60×120 cm, U ≤ 0,8 W/m²K) with white casing & latch */}
                <group name="attic-access-hatch" position={[-0.85, 5.343, -0.35]}>
                  <mesh material={mats.trimWhite}>
                    <boxGeometry args={[1.18, 0.016, 0.62]} />
                  </mesh>
                  <mesh position={[0, -0.004, 0]} material={mats.drywall}>
                    <boxGeometry args={[1.08, 0.014, 0.52]} />
                  </mesh>
                  <mesh position={[0.42, -0.012, 0]} material={mats.boltSteel}>
                    <cylinderGeometry args={[0.016, 0.016, 0.008, 10]} />
                  </mesh>
                </group>
                {/* 5 Recessed Warm LED Spots along 2nd-floor Loft Ceiling (cleanly flanking partition wall, 100% cutaway-clipped!) */}
                {[
                  [-2.5, -0.6],
                  [-0.25, -0.6],
                  [1.6, 0.9],
                  [2.6, -0.6],
                  [2.6, 1.0],
                ].map(([lx, lz], li) => (
                  <group key={`l2spot-${li}`} position={[lx, 5.344, lz]}>
                    <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                    <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                  </group>
                ))}
                {/* 2nd-Floor Balanced-Ventilation Supply Ceiling Diffuser Valves (Tilluftsventiler Ø125, TEK17 § 13-2) */}
                {[
                  [-2.4, -1.35],
                  [2.35, -1.25],
                ].map(([vx, vz], vi) => (
                  <mesh key={`v2diff-${vi}`} position={[vx, 5.335, vz]} material={mats.trimWhite}>
                    <cylinderGeometry args={[0.095, 0.075, 0.032, 16]} />
                  </mesh>
                ))}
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
                {/* Enclosed White Gypsum Technical Chase (Teknisk sjakt) trimmed cleanly BELOW 34° rear roof slope (top Y=4.29 < skråhimling 4.31 m!) */}
                <mesh position={[-1.06, 3.55, -3.15]} material={mats.drywall} castShadow receiveShadow>
                  <boxGeometry args={[0.72, 1.48, 0.44]} />
                </mesh>
                {/* Built-in White Knee-Wall Storage Cupboards (Kneveggskap / Kottdører) along North-West Rear Knee Wall */}
                <group name="knevegg-storage-cupboards" position={[-2.35, 2.82, -3.59]}>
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
                {/* 2nd-Floor Nordic Master Bedroom Vignette (shifted cleanly 23 cm East of chimney — zero rug/nightstand overlap & clean wardrobe clearance!) */}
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
                  <group position={[0, 1.08, -1.99]}>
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
              </group>
              {/* Compact Scandinavian Hallway Shoe Bench & Wall Coat Rail along finished West entry wall (clear of stairs & HC circle!) */}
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
                  <mesh position={[0.17, 1.12, 0]} material={mats.stoveIron} castShadow>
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
            </BuildPhaseWindow>

            {/* 15.2 Elementpipe, Roof Chimney Flashing, Cleanout Hatch, Hearth Plate & Wood Stove */}
            <BuildPhaseWindow start={0.28} end={0.55} active={anim15} style="rise" distance={0.45}>
              <group position={[1.2, 0, -0.6]}>
                <mesh position={[0, 3.85, 0]} material={mats.chimney} castShadow receiveShadow>
                  <boxGeometry args={[0.44, 7.7, 0.44]} />
                </mesh>
                {/* Metal Roof Chimney Flashing Collar (Pipebeslag) */}
                <mesh position={[0, 6.42, 0]} rotation={[-0.59, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.62, 0.04, 0.72]} />
                </mesh>
                <mesh position={[0, 7.78, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.56, 0.08, 0.56]} />
                </mesh>
                {/* 100 mm Non-Combustible Fire Wall Backing (Brannmur, TEK17 § 11-8) */}
                <mesh position={[-0.28, 1.25, 0]} material={mats.drywall} castShadow receiveShadow>
                  <boxGeometry args={[0.1, 2.48, 1.28]} />
                </mesh>
                {/* Soot Cleanout Hatch (Feieluke) */}
                <mesh position={[0, 0.35, 0.226]} material={mats.stoveIron}>
                  <boxGeometry args={[0.18, 0.24, 0.02]} />
                </mesh>
                <mesh position={[0.42, 0.55, 0]} material={mats.stoveIron} castShadow>
                  <boxGeometry args={[0.48, 1.05, 0.44]} />
                </mesh>
                {/* Matte-Black Ø150 Steel Flue Pipe (Røykrør), 90° Elbow & Chimney Rosette connecting Stove -> Elementpipe! */}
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
                {/* Galvanized Ø100 External Fresh Combustion Air Duct (Friskluftskanal, TEK17 § 14-4) routed visibly from stove side to floor collar */}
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
                {/* Brushed Steel Stove Door Frame & Handle */}
                <mesh position={[0.662, 0.58, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.014, 0.4, 0.32]} />
                </mesh>
                <mesh position={[0.672, 0.58, 0]} material={mats.fireGlow}>
                  <boxGeometry args={[0.016, 0.32, 0.24]} />
                </mesh>
                <mesh position={[0.682, 0.58, 0.14]} material={mats.boltSteel}>
                  <boxGeometry args={[0.02, 0.14, 0.018]} />
                </mesh>
                {/* Stacked birch firewood logs inside stove base niche */}
                {[-0.08, 0, 0.08].map((lz, li) => (
                  <mesh key={`log-${li}`} position={[0.52, 0.14, lz]} rotation={[0, 0, Math.PI / 2]} material={mats.spruceWood}>
                    <cylinderGeometry args={[0.034, 0.036, 0.28, 8]} />
                  </mesh>
                ))}
                <mesh position={[0.58, 0.015, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.95, 0.012, 0.85]} />
                </mesh>
              </group>
            </BuildPhaseWindow>

            {/* 15.3 Staircase Stringers -> 14 Oak Treads one-by-one! */}
            <group name="tek17-staircase">
              <BuildPhaseWindow start={0.55} end={0.63} active={anim15} style="drop" distance={0.3}>
                <mesh position={[-2.42, 1.38, 0.9]} rotation={[0, 0, -0.84]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[3.5, 0.22, 0.045]} />
                </mesh>
                <mesh position={[-2.42, 1.38, 1.9]} rotation={[0, 0, -0.84]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[3.5, 0.22, 0.045]} />
                </mesh>
              </BuildPhaseWindow>

              {stairSteps.map((s) => (
                <BuildPieceSequence
                  key={`st-${s.i}`}
                  start={0.62}
                  end={0.8}
                  index={s.i}
                  total={stairSteps.length}
                  active={anim15}
                  dropY={0.22}
                >
                  <mesh position={[s.x, s.y, 1.4]} geometry={SHARED_INTERIOR_GEOMS.stairTread} material={mats.oakStair} castShadow receiveShadow />
                </BuildPieceSequence>
              ))}

              {/* 15.4 Child-Safe Balusters (≤ 100 mm) one-by-one + Handrails on BOTH sides! */}
              {balusters.map((b) => (
                <BuildPieceSequence
                  key={`bal-${b.i}`}
                  start={0.8}
                  end={0.95}
                  index={b.i}
                  total={balusters.length}
                  active={anim15}
                  dropY={0.22}
                >
                  <mesh position={[b.x, b.yBase + 0.45, 0.9]} geometry={SHARED_INTERIOR_GEOMS.stairBaluster} material={mats.trimWhite} />
                  <mesh position={[b.x, b.yBase + 0.45, 1.9]} geometry={SHARED_INTERIOR_GEOMS.stairBaluster} material={mats.trimWhite} />
                </BuildPieceSequence>
              ))}
              <BuildPhaseWindow start={0.94} end={1.0} active={anim15} style="drop" distance={0.18}>
                <mesh position={[-2.42, 2.32, 0.9]} rotation={[0, 0, -0.84]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[3.45, 0.055, 0.06]} />
                </mesh>
                <mesh position={[-2.42, 2.32, 1.9]} rotation={[0, 0, -0.84]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[3.45, 0.055, 0.06]} />
                </mesh>
                {/* Solid Oak Bottom Stair Newel Posts (Meglerstolper) anchoring handrails cleanly to 1st-floor parquet */}
                {[0.9, 1.9].map((nz, ni) => (
                  <mesh key={`bnewel-${ni}`} position={[-1.27, 0.56, nz]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.082, 1.06, 0.082]} />
                  </mesh>
                ))}
                {/* 2nd-floor Gallery Guardrail: Oak top handrail, bottom shoe rails, corner newel posts & ≤100mm balusters */}
                <mesh position={[-2.4, 3.78, 0.42]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[2.46, 0.055, 0.068]} />
                </mesh>
                <mesh position={[-1.2, 3.78, 1.4]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[0.068, 0.055, 2.04]} />
                </mesh>
                <mesh position={[-2.4, 2.82, 0.42]} material={mats.oakStair}>
                  <boxGeometry args={[2.44, 0.04, 0.06]} />
                </mesh>
                <mesh position={[-1.2, 2.82, 1.4]} material={mats.oakStair}>
                  <boxGeometry args={[0.06, 0.04, 2.02]} />
                </mesh>
                {[
                  [-3.6, 0.42],
                  [-1.2, 0.42],
                  [-1.2, 2.4],
                ].map(([nx, nz], ni) => (
                  <mesh key={`newel-${ni}`} position={[nx, 3.31, nz]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.082, 1.02, 0.082]} />
                  </mesh>
                ))}
                {Array.from({ length: 18 }, (_, i) => (
                  <mesh key={`ubx-${i}`} position={[-3.52 + i * 0.132, 3.3, 0.42]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                ))}
                {Array.from({ length: 15 }, (_, i) => (
                  <mesh key={`ubz-${i}`} position={[-1.2, 3.3, 0.5 + i * 0.13]} geometry={SHARED_INTERIOR_GEOMS.galleryBaluster} material={mats.trimWhite} />
                ))}
              </BuildPhaseWindow>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 16: Rampe 1:15 -> Blower Door -> Ø 1500 mm snusirkler        */}
      {/* ================================================================= */}
      {step >= 16 && layers.tek17Overlays && (
        <StepGroup stepId={16} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-16-tek17-overlays">
            {/* 16.1 Finished Landscaped Backfill (300 mm plinth reveal) + Grounded 1:15 Ramp & Handrail + East Terrace */}
            <BuildPhaseWindow start={0.0} end={0.4} active={anim16} style="drop" distance={0.28}>
              {/* Backfilled compacted gravel apron & finished perimeter grading (Y = -0.38 m -> crisp 35 cm sokkel, 100% pooled & cutaway-clipped!) */}
              <group name="finished-backfill-grade">
                <mesh position={[0, -0.62, 5.15]} material={mats.backfillGravel} receiveShadow>
                  <boxGeometry args={[12.6, 0.48, 2.5]} />
                </mesh>
                <mesh position={[0, -0.62, -5.05]} material={mats.backfillGrass} receiveShadow>
                  <boxGeometry args={[12.6, 0.48, 2.3]} />
                </mesh>
                <mesh position={[6.15, -0.62, 0]} material={mats.backfillGrass} receiveShadow>
                  <boxGeometry args={[2.5, 0.48, 8.2]} />
                </mesh>
                <mesh position={[-6.15, -0.62, 0]} material={mats.backfillGrass} receiveShadow>
                  <boxGeometry args={[2.5, 0.48, 8.2]} />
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
                {/* Grounded 1:15 concrete ramp sloping smoothly from landing (-0.02) flush to gravel apron (-0.38)! */}
                <mesh position={[0, -0.24, 1.85]} rotation={[0.135, 0, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.38, 0.16, 2.35]} />
                </mesh>
                {/* Solid concrete ramp side foundation apron so ramp NEVER floats! */}
                <mesh position={[0, -0.39, 1.65]} material={mats.concrete} receiveShadow>
                  <boxGeometry args={[1.34, 0.24, 1.95]} />
                </mesh>
                {/* Black steel safety handrail along left edge of ramp (TEK17 § 12-16) */}
                <mesh position={[-0.66, 0.62, 1.85]} rotation={[0.135, 0, 0]} material={mats.windowFrame} castShadow>
                  <boxGeometry args={[0.04, 0.045, 2.25]} />
                </mesh>
                {[0.95, 2.75].map((rz, ri) => (
                  <mesh key={`rhp-${ri}`} position={[-0.66, 0.22 - ri * 0.12, rz]} material={mats.windowFrame} castShadow>
                    <boxGeometry args={[0.04, 0.9, 0.04]} />
                  </mesh>
                ))}
                <mesh position={[0, 2.35, -0.15]} rotation={[0.15, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.85, 0.08, 1.3]} />
                </mesh>
                {/* Warm Recessed LED Downlight under Entrance Canopy (100% cutaway-clipped!) */}
                <mesh position={[0, 2.29, -0.1]} material={mats.warmLed}>
                  <cylinderGeometry args={[0.055, 0.055, 0.014, 14]} />
                </mesh>
                {/* Canopy support posts seated cleanly into landing (-0.01) & tucked flush under sloped canopy underside (2.23) */}
                <mesh position={[-0.82, 1.11, 0.4]} material={mats.windowFrame} castShadow>
                  <boxGeometry args={[0.07, 2.24, 0.07]} />
                </mesh>
                <mesh position={[0.82, 1.11, 0.4]} material={mats.windowFrame} castShadow>
                  <boxGeometry args={[0.07, 2.24, 0.07]} />
                </mesh>
                {/* Crisp Brushed Anthracite House Number Plaque («17») beside entrance */}
                <HouseNumberPlaque position={[0.88, 1.65, -0.76]} mats={mats} />
              </group>
              {/* Sunny East Impregnated Timber Terrace Deck (28×120 mm) + Wooden Railing + Nordic Patio Set */}
              <group name="east-timber-terrace" position={[6.18, -0.08, 0.0]}>
                <mesh material={mats.impregnatedWood} castShadow receiveShadow>
                  <boxGeometry args={[2.5, 0.09, 5.2]} />
                </mesh>
                {[-2.3, 0, 2.3].map((pz, i) => (
                  <mesh key={`tp-${i}`} position={[1.15, -0.22, pz]} material={mats.concrete}>
                    <cylinderGeometry args={[0.085, 0.1, 0.36, 10]} />
                  </mesh>
                ))}
                {/* Terrace perimeter safety railing: full width along North edge (-2.52), partial along South edge (+2.52) leaving clear stair opening! */}
                <group position={[0, 0.46, -2.52]}>
                  <mesh position={[0.05, 0.44, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[2.42, 0.055, 0.09]} />
                  </mesh>
                  <mesh position={[0.05, 0.12, 0]} material={mats.impregnatedWood}>
                    <boxGeometry args={[2.4, 0.035, 0.05]} />
                  </mesh>
                  <mesh position={[1.2, 0.0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                  <mesh position={[-0.05, 0.0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                </group>
                <group position={[0, 0.46, 2.52]}>
                  <mesh position={[-0.72, 0.44, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[1.05, 0.055, 0.09]} />
                  </mesh>
                  <mesh position={[-0.72, 0.12, 0]} material={mats.impregnatedWood}>
                    <boxGeometry args={[1.02, 0.035, 0.05]} />
                  </mesh>
                  <mesh position={[-0.22, 0.0, 0]} material={mats.impregnatedWood} castShadow>
                    <boxGeometry args={[0.08, 0.9, 0.08]} />
                  </mesh>
                </group>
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
                  {/* Side timber stringers reaching cleanly to grade */}
                  {[-0.62, 0.62].map((sx, si) => (
                    <mesh key={`ts-${si}`} position={[sx, -0.11, 0.12]} material={mats.impregnatedWood}>
                      <boxGeometry args={[0.06, 0.26, 0.56]} />
                    </mesh>
                  ))}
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
              </group>
              {/* Concrete Stepping Stone Path (Heller) + Warm LED Nordic Bollard Path Lights (Pullert utelys) */}
              {[
                { z: 7.9, y: -0.39 },
                { z: 8.65, y: -0.52 },
                { z: 9.4, y: -0.68 },
                { z: 10.15, y: -0.83 },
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
              {/* Concrete Downspout Splash Diverter Blocks (Utkasterstein / betongrenne, TEK17 § 13-11) under BOTH downspouts */}
              {[
                { x: 4.92, z: 4.38, rotX: 0.08 },
                { x: -4.92, z: -4.38, rotX: -0.08 },
              ].map((sb, sbi) => (
                <group key={`splash-${sbi}`} position={[sb.x, -0.35, sb.z]} rotation={[sb.rotX, 0, 0]}>
                  <mesh material={mats.concrete} castShadow receiveShadow>
                    <boxGeometry args={[0.24, 0.06, 0.54]} />
                  </mesh>
                  <mesh position={[-0.095, 0.032, 0]} material={mats.concrete}>
                    <boxGeometry args={[0.045, 0.04, 0.54]} />
                  </mesh>
                  <mesh position={[0.095, 0.032, 0]} material={mats.concrete}>
                    <boxGeometry args={[0.045, 0.04, 0.54]} />
                  </mesh>
                </group>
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
              {/* Covered Norwegian Birch Firewood Rack (Vedstabel m/tak) neatly stacked along sheltered West wall */}
              <group name="birch-firewood-rack" position={[-5.35, -0.38, 0.55]}>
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
                {/* Individual Cylindrical Stacked Split Birch Logs (round log ends visible from outside!) */}
                {[0, 1, 2, 3].map((row) =>
                  Array.from({ length: 6 - (row % 2) }, (_, col) => {
                    const count = 6 - (row % 2);
                    const zOff = (col - (count - 1) / 2) * 0.22;
                    return (
                      <mesh
                        key={`blog-${row}-${col}`}
                        position={[0, 0.16 + row * 0.145, zOff]}
                        rotation={[0, 0, Math.PI / 2]}
                        geometry={SHARED_INTERIOR_GEOMS.birchLog}
                        material={(row + col) % 2 === 0 ? mats.spruceWood : mats.oakStair}
                        castShadow
                      />
                    );
                  })
                )}
              </group>
            </BuildPhaseWindow>

            {/* 16.2 Blower Door Pressure Test Unit (50 Pa) with LIVE Spinning Impeller! */}
            <BuildPhaseWindow start={0.4} end={0.72} active={anim16} style="drop" distance={0.22}>
              <group position={[-1.2, 1.06, 3.92]}>
                <mesh material={mats.blowerDoorRed} castShadow>
                  <boxGeometry args={[0.91, 2.02, 0.04]} />
                </mesh>
                <mesh position={[0, -0.35, 0.08]} rotation={[Math.PI / 2, 0, 0]} material={mats.windowFrame} castShadow>
                  <cylinderGeometry args={[0.28, 0.28, 0.18, 24]} />
                </mesh>
                <SpinningBlowerFan mats={mats} />
                <mesh position={[0.26, 0.22, 0.05]} material={mats.windowFrame}>
                  <boxGeometry args={[0.16, 0.22, 0.04]} />
                </mesh>
                {/* Glowing digital manometer screen (50.0 Pa / 0.48 h⁻¹, cutaway-clipped!) */}
                <mesh position={[0.26, 0.25, 0.074]} material={mats.greenLed}>
                  <boxGeometry args={[0.11, 0.075, 0.004]} />
                </mesh>
              </group>
            </BuildPhaseWindow>

            {/* 16.3 Ø 1500 mm Wheelchair Turning Circles (§ 12-2 / § 12-9) */}
            <BuildPhaseWindow start={0.72} end={1.0} active={anim16} style="pop">
              <group position={[-1.2, 0.04, 2.15]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
                  <circleGeometry args={[0.75, 40]} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                  <ringGeometry args={[0.71, 0.76, 40]} />
                  <meshBasicMaterial color="#34d399" side={2} clippingPlanes={mats.tek17Circle.clippingPlanes} />
                </mesh>
              </group>
              <group position={[-3.15, 0.07, -2.2]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
                  <circleGeometry args={[0.75, 40]} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                  <ringGeometry args={[0.71, 0.76, 40]} />
                  <meshBasicMaterial color="#34d399" side={2} clippingPlanes={mats.tek17Circle.clippingPlanes} />
                </mesh>
              </group>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}
    </group>
  );
};
