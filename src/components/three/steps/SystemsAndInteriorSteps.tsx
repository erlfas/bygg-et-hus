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
};

const HouseNumberPlaque: React.FC<{ position: [number, number, number] }> = ({ position }) => {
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
      <meshStandardMaterial map={numTex} roughness={0.35} metalness={0.3} />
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
            </BuildPhaseWindow>

            {/* 12.3 48×48 Interior Service Cavity Battens (installed AFTER vapor barrier!) */}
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
                <mesh position={[4.52, y, 2.25]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 0.048, 2.7]} />
                </mesh>
                <mesh position={[-4.52, y, 0]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 0.048, 7.1]} />
                </mesh>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* 12.2 Continuous 0.15 mm PE Vapor Barrier Foil (unrolling cleanly from floor & ceiling planes) */}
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
              <mesh position={[-4.56, 1.25, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 2.4]} />
              </mesh>
              {/* Green airtight seam tape strips */}
              <mesh position={[4.555, 1.25, 2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
              <mesh position={[-4.555, 1.25, -1.2]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
              <mesh position={[-4.555, 1.25, 1.6]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
              </mesh>
            </group>
          </BuildPhaseWindow>
          <BuildPhaseWindow start={0.6} end={0.74} active={anim12} style="scaleX" origin={[0, 5.42, 0]}>
            <mesh position={[0, 5.42, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.vaporBarrier}>
              <planeGeometry args={[9.2, 3.9]} />
            </mesh>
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
            </BuildPhaseWindow>

            {/* 13.2 Spiro Ventilation Ducts (Supply Blue & Exhaust Amber) */}
            <BuildPhaseWindow start={0.3} end={0.65} active={anim13} style="drop" distance={0.25}>
              <group name="ventilation-ducts">
                <mesh position={[-1.25, 3.25, -3.15]} material={mats.ventSupply} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 2.2, 14]} />
                </mesh>
                <mesh position={[-0.95, 3.25, -3.15]} material={mats.ventExhaust} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 2.2, 14]} />
                </mesh>
                <mesh position={[-1.1, 4.95, -2.1]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.11, 0.11, 1.15, 12]} />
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
                {/* Acoustic Duct Silencers (Lydfeller Ø160) & Round Ceiling Diffuser Valves (Ventiler) */}
                <mesh position={[-1.25, 2.7, -3.15]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.12, 0.12, 0.65, 14]} />
                </mesh>
                <mesh position={[-0.95, 2.7, -3.15]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.12, 0.12, 0.65, 14]} />
                </mesh>
                {[
                  [2.8, 2.518, 1.45],
                  [2.8, 2.518, -1.6],
                  [-3.1, 2.518, -2.4],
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
                    {/* Blue ELKO recessed junction box */}
                    <mesh position={[0, el.boxY, 0]} material={mats.pexBlue}>
                      <boxGeometry args={[0.046, 0.075, 0.075]} />
                    </mesh>
                  </group>
                ))}
              </group>
              {/* 230V Interconnected Optical Smoke Detectors (Røykvarslere, TEK17 § 11-12) with Clipped Red Status LED */}
              <group position={[0.2, 2.505, 1.0]}>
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
              {/* Twin Brushed-Aluminum Exterior Ventilation Facade Grilles (Inntak & Avkast ≥ 2,0 m apart, TEK17 § 13-2) */}
              {[-3.1, -0.85].map((gz, gi) => (
                <group key={`vent-grille-${gi}`} position={[-4.88, 2.25, gz]}>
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
      {/* STEG 14: Våtrom — Membran/oppkant -> Slukmansjett -> Flis & WC    */}
      {/* ================================================================= */}
      {step >= 14 && layers.interior && (
        <StepGroup stepId={14} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-14-wetroom-bathroom">
            {/* 14.1 Waterproof Blue Membrane + 25 mm Threshold Curb */}
            <BuildPhaseWindow start={0.0} end={0.38} active={anim14} style="drop" distance={0.18}>
              <mesh position={[-3.3, 0.025, -2.4]} material={mats.wetroomMembrane}>
                <boxGeometry args={[2.45, 0.02, 2.35]} />
              </mesh>
              <mesh position={[-4.48, 1.15, -2.4]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.02, 2.25, 2.35]} />
              </mesh>
              <mesh position={[-3.3, 1.15, -3.56]} material={mats.wetroomMembrane}>
                <boxGeometry args={[2.45, 2.25, 0.02]} />
              </mesh>
              <mesh position={[-2.06, 0.035, -2.4]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.06, 0.045, 2.35]} />
              </mesh>
              {/* Reinforced Waterproofing Fiber Corner Sealing Bands (Hjørnebånd / Fiberremse, BVN 41.201) */}
              <mesh position={[-4.46, 0.08, -2.4]} material={mats.tapeGreen}>
                <boxGeometry args={[0.012, 0.12, 2.34]} />
              </mesh>
              <mesh position={[-3.3, 0.08, -3.54]} material={mats.tapeGreen}>
                <boxGeometry args={[2.44, 0.12, 0.012]} />
              </mesh>
              <mesh position={[-4.46, 1.15, -3.54]} material={mats.tapeGreen}>
                <boxGeometry args={[0.05, 2.24, 0.05]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 14.2 Clamping Floor Drain & Slukmansjett */}
            <BuildPhaseWindow start={0.38} end={0.62} active={anim14} style="drop" distance={0.22}>
              <group position={[-3.2, 0.062, -2.4]}>
                <mesh material={mats.wetroomMembrane}>
                  <boxGeometry args={[0.42, 0.005, 0.42]} />
                </mesh>
                <mesh position={[0, 0.005, 0]} material={mats.boltSteel}>
                  <boxGeometry args={[0.16, 0.012, 0.16]} />
                </mesh>
              </group>
            </BuildPhaseWindow>

            {/* 14.3 Ceramic Floor Tiles, Glass Shower + Rain Head, Vanity + LED Mirror & Wall-Hung WC */}
            <BuildPhaseWindow start={0.62} end={1.0} active={anim14} style="drop" distance={0.2}>
              {step === 14 ? (
                <mesh position={[-3.3, 0.048, -2.4]} receiveShadow>
                  <boxGeometry args={[2.4, 0.022, 2.3]} />
                  <meshStandardMaterial
                    map={mats.wetroomTile.map}
                    bumpMap={mats.wetroomTile.bumpMap}
                    bumpScale={0.015}
                    roughness={0.3}
                    transparent
                    opacity={0.58}
                    clippingPlanes={mats.wetroomTile.clippingPlanes}
                  />
                </mesh>
              ) : (
                <mesh position={[-3.3, 0.048, -2.4]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[2.4, 0.022, 2.3]} />
                </mesh>
              )}
              {/* Tempered Glass Shower Wall + Chrome U-channel + Rain Shower Assembly */}
              <mesh position={[-3.2, 1.05, -1.7]} material={mats.windowGlass}>
                <boxGeometry args={[0.95, 2.0, 0.015]} />
              </mesh>
              <mesh position={[-3.68, 1.05, -1.7]} material={mats.boltSteel}>
                <boxGeometry args={[0.028, 2.02, 0.028]} />
              </mesh>
              {/* Thermostatic Shower Mixer (cc 150) & Overhead Rain Shower */}
              <group position={[-3.2, 1.12, -3.5]}>
                <mesh rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.022, 0.022, 0.22, 12]} />
                </mesh>
                <mesh position={[0, 0.48, 0.02]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.012, 0.012, 0.96, 10]} />
                </mesh>
                <mesh position={[0, 0.94, 0.24]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.13, 0.13, 0.016, 18]} />
                </mesh>
              </group>
              {/* Bathroom Vanity Cabinet + Porcelain Sink + LED-Backlit Mirror */}
              <group position={[-2.55, 0.72, -3.3]}>
                <mesh material={mats.oakStair} castShadow>
                  <boxGeometry args={[0.82, 0.48, 0.44]} />
                </mesh>
                <mesh position={[0, 0.26, 0]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.84, 0.06, 0.46]} />
                </mesh>
                <mesh position={[0, 0.34, -0.14]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.016, 0.02, 0.14, 10]} />
                </mesh>
                <mesh position={[0, 0.85, -0.22]} material={mats.mirrorGlass}>
                  <boxGeometry args={[0.78, 0.68, 0.02]} />
                </mesh>
                <mesh position={[0, 0.85, -0.232]} material={mats.warmLed}>
                  <boxGeometry args={[0.82, 0.72, 0.01]} />
                </mesh>
              </group>
              {/* Wall-Hung WC + Chrome Dual Flush Plate (Trykkplate) */}
              <mesh position={[-4.2, 0.44, -1.6]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.52, 0.36, 0.38]} />
              </mesh>
              <mesh position={[-4.45, 1.05, -1.6]} material={mats.boltSteel}>
                <boxGeometry args={[0.015, 0.14, 0.22]} />
              </mesh>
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
              <mesh position={[-2.0, 1.25, -2.4]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.12, 2.4, 2.4]} />
              </mesh>
              <mesh position={[-3.2, 1.25, -1.2]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.5, 2.4, 0.12]} />
              </mesh>
              {/* Crisp White Interior Baseboards (Fotlister 12×58 mm) along living/kitchen partitions */}
              <mesh position={[-1.93, 0.055, -2.4]} material={mats.trimWhite}>
                <boxGeometry args={[0.016, 0.065, 2.4]} />
              </mesh>
              <mesh position={[-3.2, 0.055, -1.13]} material={mats.trimWhite}>
                <boxGeometry args={[2.5, 0.065, 0.016]} />
              </mesh>
              {/* Modern Scandinavian Kitchen along Rear-Right Wall (Kjøkkenbenk, vask, induksjon & ventilator) */}
              <group name="norwegian-kitchen" position={[2.65, 0, -3.28]}>
                {/* Lower base cabinets (matte dark Nordic slate) */}
                <mesh position={[0, 0.44, 0]} material={mats.windowFrame} castShadow receiveShadow>
                  <boxGeometry args={[3.35, 0.86, 0.62]} />
                </mesh>
                {/* Warm solid oak countertop (Benkeplate 40 mm eik) */}
                <mesh position={[0, 0.89, 0.01]} material={mats.oakStair} castShadow receiveShadow>
                  <boxGeometry args={[3.4, 0.042, 0.65]} />
                </mesh>
                {/* Stainless steel sink basin & gooseneck tap beneath kitchen window */}
                <mesh position={[-0.65, 0.916, 0]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[0.68, 0.012, 0.44]} />
                </mesh>
                <mesh position={[-0.65, 1.05, -0.22]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.014, 0.016, 0.28, 10]} />
                </mesh>
                {/* Black glass induction cooktop (Induksjonstopp 60 cm) */}
                <mesh position={[0.72, 0.916, 0]} material={mats.stoveIron}>
                  <boxGeometry args={[0.64, 0.01, 0.52]} />
                </mesh>
                {/* Brushed steel extractor hood (Kjøkkenventilator), NEK 400 Komfyrvakt sensor & upper wall cabinets */}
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
                {/* Ceramic Kitchen Backsplash Tile Strip (Sprutplate / kjøkkenflis) between oak counter & cabinets */}
                <mesh position={[0.72, 1.28, -0.32]} material={mats.wetroomTile} receiveShadow>
                  <boxGeometry args={[1.9, 0.72, 0.016]} />
                </mesh>
              </group>
              {/* Finished 1st-Floor Painted White Gypsum Ceiling (12,5 mm gipshimling, Y=2.535) cleanly concealing floor joists & spiro ducts! */}
              <group name="first-floor-finished-ceiling">
                <mesh position={[1.66, 2.535, 0]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[5.68, 0.016, 7.22]} />
                </mesh>
                <mesh position={[-2.86, 2.535, -1.61]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[3.28, 0.016, 3.98]} />
                </mesh>
                <mesh position={[-2.86, 2.535, 3.02]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[3.28, 0.016, 1.2]} />
                </mesh>
                <mesh position={[-4.06, 2.535, 1.4]} material={mats.drywall} receiveShadow>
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
                  <group key={`cspot-${li}`} position={[lx, 2.518, lz]}>
                    <mesh geometry={SHARED_INTERIOR_GEOMS.ledTrim} material={mats.trimWhite} />
                    <mesh position={[0, -0.006, 0]} geometry={SHARED_INTERIOR_GEOMS.ledBulb} material={mats.warmLed} />
                  </group>
                ))}
              </group>
              {/* Solid White Interior Bathroom Door with Brushed Steel Handle (Innvendig kompakt dør 8×21) */}
              <group position={[-2.6, 1.05, -1.14]}>
                <mesh material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.84, 2.02, 0.045]} />
                </mesh>
                <mesh position={[0.31, -0.04, 0.04]} material={mats.boltSteel}>
                  <boxGeometry args={[0.11, 0.02, 0.045]} />
                </mesh>
              </group>
              {/* Finished Painted Interior Drywall Linings (12,5 mm gips) cleanly cut around rear kitchen & East living windows! */}
              <mesh position={[-0.32, 1.25, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[2.95, 2.4, 0.025]} />
              </mesh>
              <mesh position={[3.68, 1.25, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.72, 2.4, 0.025]} />
              </mesh>
              <mesh position={[2.0, 0.48, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.64, 0.96, 0.025]} />
              </mesh>
              <mesh position={[2.0, 2.28, -3.62]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[1.64, 0.34, 0.025]} />
              </mesh>
              {/* Complete East 1st-floor drywall around East living room window (no exposed insulation!) */}
              <mesh position={[4.52, 1.25, 2.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 2.4, 2.86]} />
              </mesh>
              <mesh position={[4.52, 1.25, -2.22]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 2.4, 2.86]} />
              </mesh>
              <mesh position={[4.52, 0.42, 0]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 0.84, 1.62]} />
              </mesh>
              <mesh position={[4.52, 2.28, 0]} material={mats.drywall} receiveShadow>
                <boxGeometry args={[0.025, 0.34, 1.62]} />
              </mesh>
              {/* White ELKO wall socket & switch faceplates aligned over the Step 13 recessed cavity boxes */}
              {[
                { x: 4.5, y: 0.25, z: 2.8 },
                { x: 4.5, y: 1.05, z: 1.5 },
              ].map((sw, si) => (
                <mesh key={`elko-plate-${si}`} position={[sw.x, sw.y, sw.z]} material={mats.trimWhite}>
                  <boxGeometry args={[0.012, 0.084, 0.084]} />
                </mesh>
              ))}
              {/* 2nd-Floor Finished Oak Parquet, White Knee-Wall Drywall & Loft Ceiling (eliminates raw framing through gable windows!) */}
              <group name="second-floor-finished-interior">
                <mesh position={[1.8, 2.81, 0]} material={mats.parquet} receiveShadow>
                  <boxGeometry args={[5.9, 0.018, 7.3]} />
                </mesh>
                <mesh position={[-3.0, 2.81, -1.72]} material={mats.parquet} receiveShadow>
                  <boxGeometry args={[3.4, 0.018, 4.1]} />
                </mesh>
                {/* Painted white knee walls, sloped 34° attic drywall ceilings (skråhimling) & flat loft ceiling */}
                <mesh position={[0, 3.5, -3.64]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[9.2, 1.38, 0.025]} />
                </mesh>
                <mesh position={[0, 3.5, 3.64]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[9.2, 1.38, 0.025]} />
                </mesh>
                <mesh position={[0, 4.78, -2.8]} rotation={[-0.593, 0, 0]} material={mats.drywall}>
                  <boxGeometry args={[9.2, 0.025, 2.15]} />
                </mesh>
                <mesh position={[0, 4.78, 2.8]} rotation={[0.593, 0, 0]} material={mats.drywall}>
                  <boxGeometry args={[9.2, 0.025, 2.15]} />
                </mesh>
                <mesh position={[0, 5.36, 0]} material={mats.drywall}>
                  <boxGeometry args={[9.2, 0.025, 3.9]} />
                </mesh>
                {/* Finished white interior West & East 2nd-floor gable drywall stepped cleanly BELOW the 34° roof slope (zero roof poke-through!) */}
                {[-4.52, 4.52].map((gx) => (
                  <React.Fragment key={`g2dw-${gx}`}>
                    {/* Lower knee-height strips (top 4.18 m < roof underside 4.45 m at z=±3.55!) */}
                    <mesh position={[gx, 3.5, -2.1]} material={mats.drywall} receiveShadow>
                      <boxGeometry args={[0.025, 1.36, 2.9]} />
                    </mesh>
                    <mesh position={[gx, 3.5, 2.1]} material={mats.drywall} receiveShadow>
                      <boxGeometry args={[0.025, 1.36, 2.9]} />
                    </mesh>
                    {/* Upper inner gable strips flanking escape window (top 5.23 m < roof underside 5.69 m at z=±1.72!) */}
                    <mesh position={[gx, 4.68, -1.15]} material={mats.drywall} receiveShadow>
                      <boxGeometry args={[0.025, 1.1, 1.14]} />
                    </mesh>
                    <mesh position={[gx, 4.68, 1.15]} material={mats.drywall} receiveShadow>
                      <boxGeometry args={[0.025, 1.1, 1.14]} />
                    </mesh>
                  </React.Fragment>
                ))}
                <mesh position={[4.52, 3.14, 0]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[0.025, 0.68, 1.32]} />
                </mesh>
                <mesh position={[4.52, 5.02, 0]} material={mats.drywall} receiveShadow>
                  <boxGeometry args={[0.025, 0.62, 1.32]} />
                </mesh>
                {/* Enclosed White Gypsum Ventilation Chase (Ventilasjonssjakt) boxing in 2nd-floor vertical spiro ducts! */}
                <mesh position={[-1.1, 3.72, -3.15]} material={mats.drywall} castShadow receiveShadow>
                  <boxGeometry args={[0.56, 1.88, 0.44]} />
                </mesh>
                {/* 2nd-Floor Nordic Master Bedroom Vignette (Oak Bed, Crisp Duvet, Nightstand + Warm Lamp & Wardrobe) */}
                <group position={[2.35, 2.82, -1.55]}>
                  {/* Oak bed frame */}
                  <mesh position={[0, 0.16, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[1.72, 0.24, 2.1]} />
                  </mesh>
                  {/* Headboard */}
                  <mesh position={[0, 0.56, -1.0]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[1.76, 0.72, 0.08]} />
                  </mesh>
                  {/* White Nordic duvet & slate pillows */}
                  <mesh position={[0, 0.34, 0.12]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[1.64, 0.18, 1.72]} />
                  </mesh>
                  <mesh position={[-0.4, 0.42, -0.78]} material={mats.windowFrame}>
                    <boxGeometry args={[0.62, 0.14, 0.34]} />
                  </mesh>
                  <mesh position={[0.4, 0.42, -0.78]} material={mats.windowFrame}>
                    <boxGeometry args={[0.62, 0.14, 0.34]} />
                  </mesh>
                  {/* Oak nightstand & glowing warm bedside lamp */}
                  <mesh position={[-1.16, 0.26, -0.75]} material={mats.oakStair} castShadow>
                    <boxGeometry args={[0.44, 0.5, 0.4]} />
                  </mesh>
                  <mesh position={[-1.16, 0.65, -0.75]} material={mats.warmLed}>
                    <cylinderGeometry args={[0.09, 0.12, 0.2, 12]} />
                  </mesh>
                  {/* White Scandinavian wardrobe (Garderobeskap) */}
                  <mesh position={[1.45, 1.0, -0.45]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[0.56, 2.0, 1.55]} />
                  </mesh>
                </group>
              </group>
              {/* Scandinavian Living Room Vignette: Woven Wool Rug, Nordic Sofa & Oak Coffee Table (uses shared clipped mats!) */}
              <group name="scandi-living-vignette" position={[2.45, 0.03, 1.25]}>
                {/* Soft light-grey wool rug */}
                <mesh position={[0, 0.005, 0]} material={mats.rugFabric} receiveShadow>
                  <boxGeometry args={[2.3, 0.012, 1.7]} />
                </mesh>
                {/* Oak Scandinavian coffee table */}
                <group position={[-0.3, 0.22, -0.25]}>
                  <mesh position={[0, 0.2, 0]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[1.05, 0.038, 0.62]} />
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
                {/* Modern 3-seater Nordic fabric sofa */}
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
                {/* Insulated Flue Pipe + Chimney Collar Ring */}
                <mesh position={[0.22, 0.92, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.stoveIron}>
                  <cylinderGeometry args={[0.075, 0.075, 0.3, 12]} />
                </mesh>
                <mesh position={[0.22, 0.92, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.095, 0.095, 0.024, 14]} />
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
              {/* Backfilled compacted gravel apron & finished perimeter grading (Y = -0.38 m -> crisp 35 cm sokkel!) */}
              <group name="finished-backfill-grade">
                <mesh position={[0, -0.62, 5.15]} receiveShadow>
                  <boxGeometry args={[12.6, 0.48, 2.5]} />
                  <meshStandardMaterial color="#878d96" roughness={0.94} />
                </mesh>
                <mesh position={[0, -0.62, -5.05]} receiveShadow>
                  <boxGeometry args={[12.6, 0.48, 2.3]} />
                  <meshStandardMaterial color="#58744e" roughness={0.95} />
                </mesh>
                <mesh position={[6.15, -0.62, 0]} receiveShadow>
                  <boxGeometry args={[2.5, 0.48, 8.2]} />
                  <meshStandardMaterial color="#58744e" roughness={0.95} />
                </mesh>
                <mesh position={[-6.15, -0.62, 0]} receiveShadow>
                  <boxGeometry args={[2.5, 0.48, 8.2]} />
                  <meshStandardMaterial color="#58744e" roughness={0.95} />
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
                <HouseNumberPlaque position={[0.88, 1.65, -0.76]} />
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
              {/* Norwegian Anthracite Mailbox (Postkasse) by the driveway */}
              <group position={[-2.95, -0.86, 8.1]}>
                <mesh position={[0, 0.62, 0]} material={mats.impregnatedWood} castShadow>
                  <boxGeometry args={[0.09, 1.24, 0.09]} />
                </mesh>
                <mesh position={[0, 1.28, 0.06]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.36, 0.2]} />
                </mesh>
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
                {/* Glowing digital manometer screen (50.0 Pa / 0.48 h⁻¹) */}
                <mesh position={[0.26, 0.25, 0.074]}>
                  <boxGeometry args={[0.11, 0.075, 0.004]} />
                  <meshStandardMaterial color="#34d399" emissive="#10b981" emissiveIntensity={1.6} />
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
                  <meshBasicMaterial color="#34d399" side={2} />
                </mesh>
              </group>
              <group position={[-3.15, 0.07, -2.2]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
                  <circleGeometry args={[0.75, 40]} />
                </mesh>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
                  <ringGeometry args={[0.71, 0.76, 40]} />
                  <meshBasicMaterial color="#34d399" side={2} />
                </mesh>
              </group>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}
    </group>
  );
};
