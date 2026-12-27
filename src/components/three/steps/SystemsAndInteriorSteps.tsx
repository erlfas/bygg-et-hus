import React from 'react';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPhaseWindow, BuildPieceSequence } from '../BuildSequencePrimitives';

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

      {/* 12.2 Continuous 0.15 mm PE Vapor Barrier Foil */}
      {step >= 12 && layers.membranes && (
        <StepGroup stepId={12} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.42} end={0.74} active={anim12} style="scaleY">
            <group name="step-12-vapor-barrier">
              <mesh position={[4.56, 1.25, 2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[4.56, 1.25, -2.25]} rotation={[0, -Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[2.8, 2.4]} />
              </mesh>
              <mesh position={[-4.56, 1.25, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[7.3, 2.4]} />
              </mesh>
              <mesh position={[0, 5.42, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.vaporBarrier}>
                <planeGeometry args={[9.2, 3.9]} />
              </mesh>
              <mesh position={[4.555, 1.25, 2.25]} material={mats.tapeGreen}>
                <boxGeometry args={[0.006, 2.4, 0.06]} />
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
            {/* 13.1 Core Equipment: Ventilation Unit, Manifold Cabinet & Fuse Box */}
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
              <mesh position={[-2.05, 1.3, -2.5]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.14, 0.68, 0.56]} />
              </mesh>
              <mesh position={[-0.35, 1.45, -3.55]} material={mats.galvanizedSteel} castShadow>
                <boxGeometry args={[0.52, 0.72, 0.16]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 13.2 Spiro Ventilation Ducts (Supply Blue & Exhaust Amber) */}
            <BuildPhaseWindow start={0.3} end={0.65} active={anim13} style="drop" distance={0.25}>
              <group name="ventilation-ducts">
                <mesh position={[-1.25, 3.6, -3.15]} material={mats.ventSupply} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 2.9, 14]} />
                </mesh>
                <mesh position={[-0.95, 3.6, -3.15]} material={mats.ventExhaust} castShadow>
                  <cylinderGeometry args={[0.08, 0.08, 2.9, 14]} />
                </mesh>
                <mesh position={[-1.1, 5.7, -2.5]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.12, 0.12, 1.3, 12]} />
                </mesh>
                <mesh position={[1.2, 2.62, -1.8]} rotation={[0, 0, Math.PI / 2]} material={mats.ventSupply}>
                  <cylinderGeometry args={[0.075, 0.075, 5.2, 12]} />
                </mesh>
                <mesh position={[2.8, 2.62, 0.6]} rotation={[Math.PI / 2, 0, 0]} material={mats.ventSupply}>
                  <cylinderGeometry args={[0.062, 0.062, 4.8, 12]} />
                </mesh>
                <mesh position={[-2.2, 2.62, -2.6]} rotation={[0, 0, Math.PI / 2]} material={mats.ventExhaust}>
                  <cylinderGeometry args={[0.065, 0.065, 2.4, 12]} />
                </mesh>
                <mesh position={[1.0, 2.62, -3.15]} rotation={[0, 0, Math.PI / 2]} material={mats.ventExhaust}>
                  <cylinderGeometry args={[0.065, 0.065, 3.8, 12]} />
                </mesh>
                <mesh position={[0.4, 5.25, -0.4]} rotation={[0, 0, Math.PI / 2]} material={mats.spiroDuct}>
                  <cylinderGeometry args={[0.07, 0.07, 6.4, 12]} />
                </mesh>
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
                <mesh position={[1.8, -0.95, -0.5]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
                  <cylinderGeometry args={[0.015, 0.015, 3.6, 8]} />
                </mesh>
                <mesh position={[1.8, -0.98, -0.5]} rotation={[0, 0, Math.PI / 2]} material={mats.pexBlue}>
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
              <mesh position={[0.2, 2.48, 1.0]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.075, 0.075, 0.035, 16]} />
              </mesh>
              <mesh position={[0.2, 5.36, 0.2]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.075, 0.075, 0.035, 16]} />
              </mesh>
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

            {/* 14.3 Ceramic Floor Tiles, Glass Shower & Wall-Hung WC */}
            <BuildPhaseWindow start={0.62} end={1.0} active={anim14} style="drop" distance={0.2}>
              <mesh position={[-3.3, 0.048, -2.4]} receiveShadow>
                <boxGeometry args={[2.4, 0.022, 2.3]} />
                <meshStandardMaterial
                  map={mats.wetroomTile.map}
                  bumpMap={mats.wetroomTile.bumpMap}
                  bumpScale={0.015}
                  roughness={0.3}
                  transparent={step === 14}
                  opacity={step === 14 ? 0.58 : 1}
                  clippingPlanes={mats.wetroomTile.clippingPlanes}
                />
              </mesh>
              <mesh position={[-3.2, 1.05, -1.7]} material={mats.windowGlass}>
                <boxGeometry args={[0.95, 2.0, 0.015]} />
              </mesh>
              <mesh position={[-4.2, 0.44, -1.6]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.52, 0.36, 0.38]} />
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
            {/* 15.1 Oak Parquet & 12.5 mm Drywall */}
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
            </BuildPhaseWindow>

            {/* 15.2 Elementpipe, Hearth Plate & Wood Stove */}
            <BuildPhaseWindow start={0.28} end={0.55} active={anim15} style="rise" distance={0.45}>
              <group position={[1.2, 0, -0.6]}>
                <mesh position={[0, 3.85, 0]} material={mats.chimney} castShadow receiveShadow>
                  <boxGeometry args={[0.44, 7.7, 0.44]} />
                </mesh>
                <mesh position={[0, 7.78, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.56, 0.08, 0.56]} />
                </mesh>
                <mesh position={[0.42, 0.55, 0]} material={mats.stoveIron} castShadow>
                  <boxGeometry args={[0.48, 1.05, 0.44]} />
                </mesh>
                <mesh position={[0.665, 0.58, 0]} material={mats.fireGlow}>
                  <boxGeometry args={[0.02, 0.34, 0.26]} />
                </mesh>
                <mesh position={[0.58, 0.015, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.95, 0.012, 0.85]} />
                </mesh>
                <mesh position={[0.22, 0.92, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.stoveIron}>
                  <cylinderGeometry args={[0.075, 0.075, 0.3, 12]} />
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
                  <mesh position={[s.x, s.y, 1.4]} material={mats.oakStair} castShadow receiveShadow>
                    <boxGeometry args={[0.26, 0.042, 0.96]} />
                  </mesh>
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
                  <mesh position={[b.x, b.yBase + 0.45, 0.9]} material={mats.trimWhite}>
                    <boxGeometry args={[0.022, 0.92, 0.022]} />
                  </mesh>
                  <mesh position={[b.x, b.yBase + 0.45, 1.9]} material={mats.trimWhite}>
                    <boxGeometry args={[0.022, 0.92, 0.022]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              <BuildPhaseWindow start={0.94} end={1.0} active={anim15} style="drop" distance={0.18}>
                <mesh position={[-2.42, 2.32, 0.9]} rotation={[0, 0, -0.84]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[3.45, 0.055, 0.06]} />
                </mesh>
                <mesh position={[-2.42, 2.32, 1.9]} rotation={[0, 0, -0.84]} material={mats.oakStair} castShadow>
                  <boxGeometry args={[3.45, 0.055, 0.06]} />
                </mesh>
                <mesh position={[-2.4, 3.78, 0.42]} material={mats.oakStair}>
                  <boxGeometry args={[2.45, 0.05, 0.06]} />
                </mesh>
                <mesh position={[-1.2, 3.78, 1.4]} material={mats.oakStair}>
                  <boxGeometry args={[0.06, 0.05, 2.0]} />
                </mesh>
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
            {/* 16.1 Step-free Entrance Landing + 1:15 Ramp + Canopy */}
            <BuildPhaseWindow start={0.0} end={0.4} active={anim16} style="drop" distance={0.28}>
              <group position={[-1.2, 0, 4.75]}>
                <mesh position={[0, -0.05, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.65, 0.14, 1.55]} />
                </mesh>
                <mesh position={[0, -0.22, 1.75]} rotation={[0.067, 0, 0]} material={mats.concrete} castShadow receiveShadow>
                  <boxGeometry args={[1.35, 0.12, 2.1]} />
                </mesh>
                <mesh position={[0, 2.35, -0.15]} rotation={[0.15, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[1.85, 0.08, 1.3]} />
                </mesh>
                <mesh position={[-0.82, 1.15, 0.4]} material={mats.windowFrame} castShadow>
                  <boxGeometry args={[0.07, 2.35, 0.07]} />
                </mesh>
                <mesh position={[0.82, 1.15, 0.4]} material={mats.windowFrame} castShadow>
                  <boxGeometry args={[0.07, 2.35, 0.07]} />
                </mesh>
              </group>
            </BuildPhaseWindow>

            {/* 16.2 Blower Door Pressure Test Unit (50 Pa) */}
            <BuildPhaseWindow start={0.4} end={0.72} active={anim16} style="drop" distance={0.22}>
              <group position={[-1.2, 1.06, 3.92]}>
                <mesh material={mats.blowerDoorRed} castShadow>
                  <boxGeometry args={[0.91, 2.02, 0.04]} />
                </mesh>
                <mesh position={[0, -0.35, 0.08]} rotation={[Math.PI / 2, 0, 0]} material={mats.windowFrame} castShadow>
                  <cylinderGeometry args={[0.28, 0.28, 0.18, 24]} />
                </mesh>
                <mesh position={[0, -0.35, 0.16]} rotation={[Math.PI / 2, 0, 0]} material={mats.galvanizedSteel}>
                  <cylinderGeometry args={[0.23, 0.23, 0.03, 18]} />
                </mesh>
                <mesh position={[0.26, 0.22, 0.05]} material={mats.windowFrame}>
                  <boxGeometry args={[0.16, 0.22, 0.04]} />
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
