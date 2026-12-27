import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { createHouseMaterials } from './materials';
import { StepGroup } from './StepGroup';
import { DetailHotspot } from '../../types/tek17';

/**
 * Individual 10×10 shower mosaic tiles snapping into place row-by-row when Workers Mode is ON!
 */
const AnimatedShowerMosaic: React.FC<{ liveBitByBit: boolean }> = ({ liveBitByBit }) => {
  const ROWS = 6;
  const COLS = 6;
  const COUNT = ROWS * COLS;
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    const inst = meshRef.current;
    if (!inst) return;
    const cycle = (state.clock.elapsedTime * 3.8) % (COUNT + 8);
    let idx = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tx = -1.0 + c * 0.15;
        const tz = -1.0 + r * 0.15;
        // Skip center drain square
        const isDrain = Math.abs(tx + 0.65) < 0.09 && Math.abs(tz + 0.65) < 0.09;
        if (isDrain) {
          dummy.scale.set(0, 0, 0);
        } else if (!liveBitByBit) {
          dummy.position.set(tx, 0.079, tz);
          dummy.scale.set(0.136, 0.009, 0.136);
        } else {
          const local = cycle - idx;
          if (local < 0) {
            dummy.scale.set(0, 0, 0);
          } else if (local < 0.8) {
            const t = local / 0.8;
            dummy.position.set(tx, 0.079 + (1 - t) * 0.08, tz);
            dummy.scale.set(0.136, 0.009, 0.136);
          } else {
            dummy.position.set(tx, 0.079, tz);
            dummy.scale.set(0.136, 0.009, 0.136);
          }
        }
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, COUNT]} receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#cbd5e1" roughness={0.28} metalness={0.08} />
    </instancedMesh>
  );
};

export interface BathroomOverlays {
  wetZones: boolean;
  elecZones: boolean;
  slopeAndCircle: boolean;
}

interface BathroomGuideSceneProps {
  currentStep: number;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
  overlays: BathroomOverlays;
  showHotspots: boolean;
  hotspots: DetailHotspot[];
  activeHotspot: DetailHotspot | null;
  onSelectHotspot: (hs: DetailHotspot) => void;
}

const HOTSPOT_COLORS: Record<DetailHotspot['category'], string> = {
  bolt: 'border-amber-400 bg-amber-500/90 text-slate-950',
  membrane: 'border-sky-400 bg-sky-500/90 text-slate-950',
  structure: 'border-yellow-300 bg-yellow-400/90 text-slate-950',
  mep: 'border-purple-400 bg-purple-500/90 text-white',
  tek17: 'border-emerald-400 bg-emerald-500/90 text-slate-950',
};

export const BathroomGuideScene: React.FC<BathroomGuideSceneProps> = ({
  currentStep,
  highlightNewOnly,
  workersEnabled = false,
  overlays,
  showHotspots,
  hotspots,
  activeHotspot,
  onSelectHotspot,
}) => {
  const mats = useMemo(() => createHouseMaterials(), []);

  // cc 300 mm floor joists across X ∈ [-1.2, 1.2]
  const joistXs = [-1.2, -0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9, 1.2];
  // cc 400 mm wall studs across [-1.15, 1.15]
  const studCoords = [-1.15, -0.75, -0.35, 0.05, 0.45, 0.85, 1.15];
  // Electric heating cable loops (skipping shower drain safety zone around X=-0.65, Z=-0.65!)
  const heatLoopsZ = [-0.95, -0.75, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8, 0.98];

  return (
    <group name="tek17-bathroom-subguide" position={[0, -0.45, 0]}>
      {/* ================================================================= */}
      {/* STEG 1: Bjelkelag cc 300, kubbing, klemringssluk & Ø75/Ø110 avløp */}
      {/* ================================================================= */}
      {currentStep >= 1 && (
        <StepGroup stepId={1} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-1-joists-drains">
            {/* 48×223 mm Floor Joists spaced cc 300 mm (L/600 stiffness!) */}
            {joistXs.map((x) => (
              <mesh key={`bj-${x}`} position={[x, -0.15, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.048, 0.22, 2.44]} />
              </mesh>
            ))}
            {/* Rim beams */}
            <mesh position={[0, -0.15, -1.2]} material={mats.spruceWood}>
              <boxGeometry args={[2.45, 0.22, 0.048]} />
            </mesh>
            <mesh position={[0, -0.15, 1.2]} material={mats.spruceWood}>
              <boxGeometry args={[2.45, 0.22, 0.048]} />
            </mesh>

            {/* Extra solid kubbing & slukplate supporting the Floor Drain at (-0.65, -0.65) */}
            <mesh position={[-0.65, -0.12, -0.42]} material={mats.trussWood}>
              <boxGeometry args={[0.58, 0.16, 0.048]} />
            </mesh>
            <mesh position={[-0.65, -0.12, -0.88]} material={mats.trussWood}>
              <boxGeometry args={[0.58, 0.16, 0.048]} />
            </mesh>
            <mesh position={[-0.65, -0.055, -0.65]} material={mats.subfloorWood}>
              <boxGeometry args={[0.52, 0.02, 0.52]} />
            </mesh>

            {/* Clamping Floor Drain Housing (Slukhus Ø75 mm) */}
            <mesh position={[-0.65, -0.07, -0.65]} material={mats.drainPipe} castShadow>
              <cylinderGeometry args={[0.11, 0.09, 0.14, 20]} />
            </mesh>
            {/* Ø75 mm Drain Pipe exiting sluk with 1:60 fall */}
            <mesh
              position={[0.05, -0.15, -0.65]}
              rotation={[0, 0, Math.PI / 2 - 0.025]}
              material={mats.drainPipe}
            >
              <cylinderGeometry args={[0.038, 0.038, 1.5, 14]} />
            </mesh>
            {/* Ø110 mm WC Drain Pipe from left wall cistern */}
            <mesh
              position={[-0.35, -0.17, 0.45]}
              rotation={[0, 0, Math.PI / 2 - 0.025]}
              material={mats.drainPipe}
            >
              <cylinderGeometry args={[0.055, 0.055, 1.55, 14]} />
            </mesh>
            <mesh position={[-1.02, -0.02, 0.45]} material={mats.drainPipe}>
              <cylinderGeometry args={[0.055, 0.055, 0.34, 14]} />
            </mesh>
            {/* Ø50 mm Vanity Drain Pipe */}
            <mesh position={[0.42, 0.15, -1.04]} material={mats.drainPipe}>
              <cylinderGeometry args={[0.025, 0.025, 0.65, 12]} />
            </mesh>

            {/* 22 mm P6 Moisture-Resistant Gulvspon (semi-transparent on Step 1 so joists & pipes shine!) */}
            <mesh position={[0, -0.025, 0]} receiveShadow>
              <boxGeometry args={[2.42, 0.024, 2.42]} />
              <meshStandardMaterial
                color="#bfa071"
                roughness={0.8}
                transparent={currentStep === 1}
                opacity={currentStep === 1 ? 0.42 : 1}
              />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 2: Stenderverk cc 400, spikerslag & innebygd WC-sisterne     */}
      {/* ================================================================= */}
      {currentStep >= 2 && (
        <StepGroup stepId={2} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-2-studs-cistern">
            {/* Back Wall (Z = -1.16) bottom/top plates & cc 400 studs */}
            <mesh position={[0, 0.015, -1.16]} material={mats.spruceWood}>
              <boxGeometry args={[2.42, 0.048, 0.098]} />
            </mesh>
            <mesh position={[0, 2.38, -1.16]} material={mats.spruceWood}>
              <boxGeometry args={[2.42, 0.048, 0.098]} />
            </mesh>
            {studCoords.map((x) => (
              <mesh key={`bs-${x}`} position={[x, 1.2, -1.16]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.048, 2.34, 0.098]} />
              </mesh>
            ))}

            {/* Left Wall (X = -1.16) bottom/top plates & cc 400 studs */}
            <mesh position={[-1.16, 0.015, 0]} material={mats.spruceWood}>
              <boxGeometry args={[0.098, 0.048, 2.32]} />
            </mesh>
            <mesh position={[-1.16, 2.38, 0]} material={mats.spruceWood}>
              <boxGeometry args={[0.098, 0.048, 2.32]} />
            </mesh>
            {studCoords.map((z) => (
              <mesh key={`ls-${z}`} position={[-1.16, 1.2, z]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.098, 2.34, 0.048]} />
              </mesh>
            ))}

            {/* Horizontal Solid Spikerslag (48×148 mm) at exact Norwegian standard heights! */}
            {/* Shower mixer H=1100 & vanity H=820 / H=550 on Back Wall */}
            <mesh position={[-0.65, 1.1, -1.16]} material={mats.trussWood}>
              <boxGeometry args={[0.85, 0.148, 0.048]} />
            </mesh>
            <mesh position={[0.42, 0.82, -1.16]} material={mats.trussWood}>
              <boxGeometry args={[0.92, 0.148, 0.048]} />
            </mesh>
            <mesh position={[0.42, 0.55, -1.16]} material={mats.trussWood}>
              <boxGeometry args={[0.8, 0.12, 0.048]} />
            </mesh>
            {/* Grab-bar & shower screen spikerslag on Left Wall */}
            <mesh position={[-1.16, 0.85, -0.55]} material={mats.trussWood}>
              <boxGeometry args={[0.048, 0.148, 1.0]} />
            </mesh>
            <mesh position={[-1.16, 0.85, 0.45]} material={mats.trussWood}>
              <boxGeometry args={[0.048, 0.148, 0.8]} />
            </mesh>

            {/* Wall-Hung Built-in WC Cistern Frame (Geberit Duofix style) on Left Wall Z=0.45 */}
            <group position={[-0.98, 0.58, 0.45]}>
              {/* Blue powder-coated steel frame legs & crossbars */}
              <mesh position={[0, 0, -0.24]} material={mats.pexBlue} castShadow>
                <boxGeometry args={[0.05, 1.14, 0.05]} />
              </mesh>
              <mesh position={[0, 0, 0.24]} material={mats.pexBlue} castShadow>
                <boxGeometry args={[0.05, 1.14, 0.05]} />
              </mesh>
              <mesh position={[0, 0.55, 0]} material={mats.pexBlue}>
                <boxGeometry args={[0.05, 0.05, 0.52]} />
              </mesh>
              <mesh position={[0, -0.24, 0]} material={mats.pexBlue}>
                <boxGeometry args={[0.05, 0.05, 0.52]} />
              </mesh>
              {/* Insulated Cistern Tank */}
              <mesh position={[-0.02, 0.22, 0]} material={mats.epsFoam} castShadow>
                <boxGeometry args={[0.11, 0.56, 0.42]} />
              </mesh>
              {/* Two M12 threaded mounting rods for wall-hung WC */}
              <mesh position={[0.12, -0.24, -0.09]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.008, 0.008, 0.24, 10]} />
              </mesh>
              <mesh position={[0.12, -0.24, 0.09]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.008, 0.008, 0.24, 10]} />
              </mesh>
              {/* Waterproof bottom leak tray (lekkasjekasse) */}
              <mesh position={[0.02, -0.55, 0]} material={mats.wetroomMembrane}>
                <boxGeometry args={[0.24, 0.02, 0.56]} />
              </mesh>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 3: Rør-i-rør fordelerskap, PEX i varerør & veggbokser        */}
      {/* ================================================================= */}
      {currentStep >= 3 && (
        <StepGroup stepId={3} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-3-piping">
            {/* Recessed Watertight Rør-i-rør Manifold Cabinet at X=0.82, Y=1.35, Z=-1.14 */}
            <group position={[0.82, 1.35, -1.12]}>
              <mesh material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.48, 0.54, 0.11]} />
              </mesh>
              {/* Brass manifolds inside */}
              <mesh position={[0, 0.09, 0.03]} rotation={[0, 0, Math.PI / 2]} material={mats.trussWood}>
                <cylinderGeometry args={[0.02, 0.02, 0.36, 12]} />
              </mesh>
              <mesh position={[0, -0.04, 0.03]} rotation={[0, 0, Math.PI / 2]} material={mats.trussWood}>
                <cylinderGeometry args={[0.02, 0.02, 0.36, 12]} />
              </mesh>
              {/* Ø25 mm Blue Overflow Pipe dropping visibly to bathroom floor! */}
              <mesh position={[0.16, -0.78, 0.02]} material={mats.radonMembrane}>
                <cylinderGeometry args={[0.015, 0.015, 1.05, 10]} />
              </mesh>
            </group>

            {/* Shower Veggbokser (cc 150 mm, H=1100 mm — Red LEFT, Blue RIGHT!) */}
            <group position={[-0.65, 1.1, -1.11]}>
              <mesh position={[-0.075, 0, 0]} material={mats.pexRed} castShadow>
                <cylinderGeometry args={[0.032, 0.032, 0.08, 12]} />
              </mesh>
              <mesh position={[0.075, 0, 0]} material={mats.pexBlue} castShadow>
                <cylinderGeometry args={[0.032, 0.032, 0.08, 12]} />
              </mesh>
              {/* Steel cc 150 mounting bracket */}
              <mesh position={[0, 0, -0.02]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.24, 0.06, 0.01]} />
              </mesh>
            </group>

            {/* Vanity Veggbokser (cc 100 mm, H=550 mm) */}
            <group position={[0.42, 0.55, -1.11]}>
              <mesh position={[-0.05, 0, 0]} material={mats.pexRed}>
                <cylinderGeometry args={[0.028, 0.028, 0.08, 12]} />
              </mesh>
              <mesh position={[0.05, 0, 0]} material={mats.pexBlue}>
                <cylinderGeometry args={[0.028, 0.028, 0.08, 12]} />
              </mesh>
            </group>

            {/* Red & Blue 25 mm Varerør (PEX-in-conduit) routing cleanly inside wall */}
            {/* From cabinet to shower boxes */}
            <mesh position={[0.05, 0.88, -1.13]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
              <cylinderGeometry args={[0.014, 0.014, 1.56, 10]} />
            </mesh>
            <mesh position={[0.12, 0.82, -1.13]} rotation={[0, 0, Math.PI / 2]} material={mats.pexBlue}>
              <cylinderGeometry args={[0.014, 0.014, 1.42, 10]} />
            </mesh>
            <mesh position={[-0.725, 0.99, -1.13]} material={mats.pexRed}>
              <cylinderGeometry args={[0.014, 0.014, 0.24, 10]} />
            </mesh>
            <mesh position={[-0.575, 0.96, -1.13]} material={mats.pexBlue}>
              <cylinderGeometry args={[0.014, 0.014, 0.3, 10]} />
            </mesh>
            {/* Drops to vanity boxes */}
            <mesh position={[0.37, 0.72, -1.13]} material={mats.pexRed}>
              <cylinderGeometry args={[0.014, 0.014, 0.36, 10]} />
            </mesh>
            <mesh position={[0.47, 0.69, -1.13]} material={mats.pexBlue}>
              <cylinderGeometry args={[0.014, 0.014, 0.32, 10]} />
            </mesh>
            {/* Cold line along left wall to WC cistern */}
            <mesh position={[-1.13, 0.82, -0.35]} rotation={[Math.PI / 2, 0, 0]} material={mats.pexBlue}>
              <cylinderGeometry args={[0.014, 0.014, 1.62, 10]} />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 4: 15 mm Konstruksjonskryssfiner + 12,5 mm Våtromsgips       */}
      {/* ================================================================= */}
      {currentStep >= 4 && (
        <StepGroup stepId={4} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-4-wall-boards">
            {/* Layer 1: 15 mm Plywood (Kryssfiner) — cutaway peek on right edge so BOTH layers are visible! */}
            <mesh position={[-0.02, 1.21, -1.1]} material={mats.subfloorWood}>
              <boxGeometry args={[2.32, 2.34, 0.016]} />
            </mesh>
            <mesh position={[-1.1, 1.21, 0]} material={mats.subfloorWood}>
              <boxGeometry args={[0.016, 2.34, 2.28]} />
            </mesh>

            {/* Layer 2: 12,5 mm Green Moisture-Resistant Våtromsgips (10 mm clear of floor!) */}
            <mesh position={[-0.08, 1.21, -1.08]} receiveShadow>
              <boxGeometry args={[2.16, 2.32, 0.014]} />
              <meshStandardMaterial color="#86a889" roughness={0.88} />
            </mesh>
            <mesh position={[-1.08, 1.21, -0.04]} receiveShadow>
              <boxGeometry args={[0.014, 2.32, 2.18]} />
              <meshStandardMaterial color="#86a889" roughness={0.88} />
            </mesh>

            {/* Boxed-in WC Cistern Enclosure (leaving bottom 15 mm leak indicator slot open!) */}
            <mesh position={[-0.96, 0.62, 0.45]} castShadow receiveShadow>
              <boxGeometry args={[0.24, 1.12, 0.62]} />
              <meshStandardMaterial color="#86a889" roughness={0.88} />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 5: Varmekabel (NEK 400), K-rør føler & støpt fall 1:50/1:100 */}
      {/* ================================================================= */}
      {currentStep >= 5 && (
        <StepGroup stepId={5} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-5-heating-screed">
            {/* Red Electric Heating Cable Loops (cc 100 mm, keeping clear of drain at -0.65,-0.65!) */}
            {heatLoopsZ.map((z, idx) => (
              <mesh key={`hc-${idx}`} position={[z < -0.35 ? 0.35 : 0.05, 0.005, z]} material={mats.pexRed}>
                <boxGeometry args={[z < -0.35 ? 1.45 : 2.05, 0.012, 0.012]} />
              </mesh>
            ))}
            {/* Purple 16 mm K-rør floor thermostat sensor conduit */}
            <mesh position={[0.55, 0.006, -0.15]} rotation={[Math.PI / 2, 0, 0]} material={mats.electricConduit}>
              <cylinderGeometry args={[0.01, 0.01, 1.85, 10]} />
            </mesh>

            {/* Fiber-Reinforced Sloped Screed (semi-transparent on Step 5 so cables shine through!) */}
            <mesh position={[0, 0.022, 0]} receiveShadow>
              <boxGeometry args={[2.32, 0.036, 2.32]} />
              <meshStandardMaterial
                color="#7c8594"
                roughness={0.86}
                transparent={currentStep === 5}
                opacity={currentStep === 5 ? 0.48 : 1}
              />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 6: Membran, slukmansjett, rørmansjetter & 25 mm oppkant      */}
      {/* ================================================================= */}
      {currentStep >= 6 && (
        <StepGroup stepId={6} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-6-membrane">
            {/* Continuous Blue Waterproof Membrane across ENTIRE Floor */}
            <mesh position={[0, 0.044, 0]} material={mats.wetroomMembrane}>
              <boxGeometry args={[2.34, 0.008, 2.34]} />
            </mesh>
            {/* Membrane on Back & Left Wet-Zone Walls */}
            <mesh position={[-0.08, 1.18, -1.068]} material={mats.wetroomMembrane}>
              <boxGeometry args={[2.16, 2.28, 0.008]} />
            </mesh>
            <mesh position={[-1.068, 1.18, -0.04]} material={mats.wetroomMembrane}>
              <boxGeometry args={[0.008, 2.28, 2.18]} />
            </mesh>
            {/* Cistern boxing membrane */}
            <mesh position={[-0.955, 0.62, 0.45]} material={mats.wetroomMembrane}>
              <boxGeometry args={[0.252, 1.13, 0.63]} />
            </mesh>

            {/* Bright Cyan Reinforcing Corner Bands (Hjørnebånd i gulv/vegg & hjørne) */}
            <mesh position={[-1.05, 1.18, -1.05]} material={mats.radonMembrane}>
              <boxGeometry args={[0.045, 2.28, 0.045]} />
            </mesh>
            <mesh position={[-0.05, 0.06, -1.05]} material={mats.radonMembrane}>
              <boxGeometry args={[2.2, 0.045, 0.045]} />
            </mesh>
            <mesh position={[-1.05, 0.06, 0]} material={mats.radonMembrane}>
              <boxGeometry args={[0.045, 0.045, 2.2]} />
            </mesh>

            {/* Self-Adhesive Slukmansjett + Stainless Clamping Ring at (-0.65, -0.65) */}
            <group position={[-0.65, 0.052, -0.65]}>
              <mesh material={mats.radonMembrane}>
                <boxGeometry args={[0.42, 0.006, 0.42]} />
              </mesh>
              <mesh position={[0, 0.008, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <torusGeometry args={[0.095, 0.012, 10, 24]} />
              </mesh>
            </group>

            {/* Self-Adhesive Pipe Collars (Rørmansjetter) around Shower & Vanity Veggbokser */}
            <mesh position={[-0.725, 1.1, -1.06]} material={mats.radonMembrane}>
              <boxGeometry args={[0.13, 0.13, 0.012]} />
            </mesh>
            <mesh position={[-0.575, 1.1, -1.06]} material={mats.radonMembrane}>
              <boxGeometry args={[0.13, 0.13, 0.012]} />
            </mesh>
            <mesh position={[0.37, 0.55, -1.06]} material={mats.radonMembrane}>
              <boxGeometry args={[0.11, 0.11, 0.012]} />
            </mesh>
            <mesh position={[0.47, 0.55, -1.06]} material={mats.radonMembrane}>
              <boxGeometry args={[0.11, 0.11, 0.012]} />
            </mesh>

            {/* 25 mm Waterproof Threshold Curb (Oppkant ved dør — TEK17 § 13-15!) */}
            <mesh position={[0.25, 0.075, 1.14]} material={mats.wetroomMembrane} castShadow>
              <boxGeometry args={[1.05, 0.065, 0.075]} />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 7: Flislegging gulv & vegg (60×60 + 10×10 dusjmosaikk)       */}
      {/* ================================================================= */}
      {currentStep >= 7 && (
        <StepGroup stepId={7} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-7-tiling">
            {/* Main Floor Porcelain Tiles (R10) */}
            <mesh position={[0, 0.064, 0]} material={mats.wetroomTile} receiveShadow>
              <boxGeometry args={[2.28, 0.02, 2.28]} />
            </mesh>
            {/* Distinct 90×90 cm Shower Zone Mosaic (individual tiles snap in bit-by-bit on Trinn 7 when Workers are ON!) */}
            <mesh position={[-0.62, 0.073, -0.62]} receiveShadow>
              <boxGeometry args={[0.92, 0.005, 0.92]} />
              <meshStandardMaterial color="#64748b" roughness={0.65} />
            </mesh>
            <AnimatedShowerMosaic liveBitByBit={workersEnabled && currentStep === 7} />

            {/* Large-format 60×60 Wall Tiles on Back & Left Walls */}
            <mesh position={[-0.08, 1.2, -1.052]} material={mats.wetroomTile} receiveShadow>
              <boxGeometry args={[2.14, 2.26, 0.018]} />
            </mesh>
            <mesh position={[-1.052, 1.2, -0.04]} material={mats.wetroomTile} receiveShadow>
              <boxGeometry args={[0.018, 2.26, 2.16]} />
            </mesh>
            {/* Tiled WC Cistern Box */}
            <mesh position={[-0.95, 0.62, 0.45]} material={mats.wetroomTile} castShadow receiveShadow>
              <boxGeometry args={[0.27, 1.15, 0.65]} />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 8: Elastisk våtromssilikon, slukrist, himling & avtrekksventil*/}
      {/* ================================================================= */}
      {currentStep >= 8 && (
        <StepGroup stepId={8} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-8-silicone-ceiling">
            {/* Clean Mold-Resistant Silicone Beads in Wall/Wall & Wall/Floor Corners */}
            <mesh position={[-1.038, 1.2, -1.038]} material={mats.trimWhite}>
              <cylinderGeometry args={[0.01, 0.01, 2.26, 8]} />
            </mesh>
            <mesh position={[-0.05, 0.08, -1.038]} rotation={[0, 0, Math.PI / 2]} material={mats.trimWhite}>
              <cylinderGeometry args={[0.01, 0.01, 2.12, 8]} />
            </mesh>
            <mesh position={[-1.038, 0.08, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
              <cylinderGeometry args={[0.01, 0.01, 2.14, 8]} />
            </mesh>

            {/* Stainless Steel Square Drain Grate (Syrefast slukrist) */}
            <mesh position={[-0.65, 0.082, -0.65]} material={mats.boltSteel} castShadow>
              <boxGeometry args={[0.18, 0.01, 0.18]} />
            </mesh>

            {/* Partial Painted Moisture-Resistant Ceiling Strip + Ø125 mm Exhaust Vent */}
            <mesh position={[-0.1, 2.34, -0.52]} material={mats.drywall}>
              <boxGeometry args={[2.25, 0.025, 1.15]} />
            </mesh>
            <group position={[0.0, 2.31, -0.35]}>
              <mesh material={mats.trimWhite} castShadow>
                <cylinderGeometry args={[0.095, 0.075, 0.04, 20]} />
              </mesh>
              <mesh position={[0, -0.025, 0]} material={mats.galvanizedSteel}>
                <cylinderGeometry args={[0.065, 0.065, 0.015, 20]} />
              </mesh>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 9: Dusj, 8 mm glassvegg, vegghengt WC, servant & IP44 elektro*/}
      {/* ================================================================= */}
      {currentStep >= 9 && (
        <StepGroup stepId={9} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-9-fixtures">
            {/* Thermostatic Shower Mixer (cc 150) + Riser + Rain Shower Head */}
            <group position={[-0.65, 1.1, -1.0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel} castShadow>
                <cylinderGeometry args={[0.026, 0.026, 0.28, 16]} />
              </mesh>
              {/* Riser pipe */}
              <mesh position={[0, 0.52, 0.04]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.012, 0.012, 1.05, 12]} />
              </mesh>
              {/* Horizontal arm + Rain shower head */}
              <mesh position={[0, 1.02, 0.22]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.012, 0.012, 0.36, 12]} />
              </mesh>
              <mesh position={[0, 0.99, 0.36]} material={mats.boltSteel} castShadow>
                <cylinderGeometry args={[0.14, 0.14, 0.016, 24]} />
              </mesh>
            </group>

            {/* 8 mm Tempered Safety Glass Shower Screen (90×200 cm) */}
            <group position={[-0.14, 1.08, -0.62]}>
              <mesh material={mats.windowGlass}>
                <boxGeometry args={[0.014, 2.0, 0.88]} />
              </mesh>
              {/* Wall aluminum mounting profile (silicone-sealed!) */}
              <mesh position={[0, 0, -0.43]} material={mats.windowFrame}>
                <boxGeometry args={[0.032, 2.0, 0.032]} />
              </mesh>
            </group>

            {/* Wall-Hung Rimless Porcelain WC + Chrome Flush Plate on Left Wall */}
            <group position={[-0.62, 0.42, 0.45]}>
              <mesh material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.52, 0.32, 0.36]} />
              </mesh>
              {/* WC seat lid */}
              <mesh position={[0.02, 0.175, 0]} material={mats.drywall}>
                <boxGeometry args={[0.46, 0.03, 0.35]} />
              </mesh>
            </group>
            {/* Flush plate on cistern box */}
            <mesh position={[-0.81, 1.02, 0.45]} material={mats.boltSteel}>
              <boxGeometry args={[0.015, 0.14, 0.22]} />
            </mesh>

            {/* Modern Oak Vanity Cabinet + Ceramic Basin + Faucet + Backlit IP44 LED Mirror */}
            <group position={[0.42, 0.62, -0.8]}>
              {/* Oak cabinet */}
              <mesh material={mats.oakStair} castShadow receiveShadow>
                <boxGeometry args={[0.84, 0.52, 0.46]} />
              </mesh>
              {/* White ceramic basin top */}
              <mesh position={[0, 0.28, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.86, 0.05, 0.48]} />
              </mesh>
              {/* Basin faucet */}
              <mesh position={[0, 0.38, -0.16]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.02, 0.022, 0.16, 14]} />
              </mesh>
              <mesh position={[0, 0.44, -0.1]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.014, 0.014, 0.12, 12]} />
              </mesh>
            </group>

            {/* IP44 Backlit LED Mirror */}
            <group position={[0.42, 1.5, -1.02]}>
              <mesh material={mats.windowGlass}>
                <boxGeometry args={[0.78, 0.85, 0.025]} />
              </mesh>
              <mesh position={[0, 0, -0.014]}>
                <boxGeometry args={[0.82, 0.89, 0.008]} />
                <meshStandardMaterial color="#e0f2fe" emissive="#38bdf8" emissiveIntensity={1.1} />
              </mesh>
            </group>

            {/* IP44 Electrical Outlet + Floor Thermostat safely outside NEK 400 Zone 2! */}
            <mesh position={[0.96, 1.15, -1.03]} material={mats.trimWhite}>
              <boxGeometry args={[0.085, 0.085, 0.03]} />
            </mesh>
            <mesh position={[0.96, 1.48, -1.03]} material={mats.windowFrame}>
              <boxGeometry args={[0.085, 0.085, 0.025]} />
            </mesh>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 10 & OVERLAYS: Våtsoner, NEK 400 El-soner, Fall & Snusirkel  */}
      {/* ================================================================= */}

      {/* Overlay 1: BVN Våtsone (Blue translucent zone across floor + shower + splash zones) */}
      {overlays.wetZones && (
        <group name="overlay-wet-zones">
          {/* Shower full wet walls + 100 cm extension */}
          <mesh position={[-0.6, 1.15, -1.02]}>
            <planeGeometry args={[1.15, 2.2]} />
            <meshBasicMaterial color="#0ea5e9" transparent opacity={0.22} side={2} depthWrite={false} />
          </mesh>
          <mesh position={[-1.02, 1.15, -0.58]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.15, 2.2]} />
            <meshBasicMaterial color="#0ea5e9" transparent opacity={0.22} side={2} depthWrite={false} />
          </mesh>
          <Html position={[-0.62, 1.95, -1.0]} center zIndexRange={[15, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-400 bg-sky-950/90 px-2 py-0.5 text-[10px] font-bold text-sky-200 shadow">
              BVN VÅTSONE (membran + 100 % lim)
            </div>
          </Html>
        </group>
      )}

      {/* Overlay 2: NEK 400 Electrical Safety Zones (Zone 1 Red in shower, Zone 2 Amber 60 cm outside) */}
      {overlays.elecZones && (
        <group name="overlay-nek400-elec-zones">
          {/* Zone 1: Shower volume (90×90×225 cm) */}
          <mesh position={[-0.62, 1.15, -0.62]}>
            <boxGeometry args={[0.94, 2.15, 0.94]} />
            <meshBasicMaterial color="#ef4444" transparent opacity={0.14} depthWrite={false} />
          </mesh>
          <Html position={[-0.62, 2.18, -0.62]} center zIndexRange={[15, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-rose-400 bg-rose-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-200 shadow">
              SONE 1 (NEK 400): Maks 12V / IPX4
            </div>
          </Html>

          {/* Zone 2: 60 cm safety buffer outside shower */}
          <mesh position={[-0.32, 1.15, -0.32]}>
            <boxGeometry args={[1.54, 2.15, 1.54]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.09} depthWrite={false} />
          </mesh>
          <Html position={[0.18, 1.85, 0.25]} center zIndexRange={[15, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-amber-400 bg-amber-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 shadow">
              SONE 2 (+60 cm): IP44 · Ingen 230V stikk!
            </div>
          </Html>
        </group>
      )}

      {/* Overlay 3: Fall 1:50 / 1:100 Arrows + Ø 1500 mm Wheelchair Turning Circle (§ 12-9) */}
      {(overlays.slopeAndCircle || currentStep === 10) && (
        <group name="overlay-slope-circle">
          {/* Slope arrows pointing cleanly into floor drain (-0.65, -0.65) */}
          <Line points={[[-0.15, 0.1, -0.15], [-0.55, 0.1, -0.55]]} color="#38bdf8" lineWidth={2.5} />
          <Line points={[[-0.15, 0.1, -0.65], [-0.52, 0.1, -0.65]]} color="#38bdf8" lineWidth={2.5} />
          <Line points={[[-0.65, 0.1, -0.15], [-0.65, 0.1, -0.52]]} color="#38bdf8" lineWidth={2.5} />
          <Html position={[-0.28, 0.14, -0.28]} center zIndexRange={[15, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-400 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
              Fall 1:50 → sluk
            </div>
          </Html>

          {/* Ø 1500 mm Wheelchair Turning Circle (TEK17 § 12-9) */}
          <group position={[0.3, 0.1, 0.3]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
              <circleGeometry args={[0.75, 40]} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
              <ringGeometry args={[0.71, 0.76, 40]} />
              <meshBasicMaterial color="#34d399" side={2} />
            </mesh>
          </group>
        </group>
      )}

      {/* Interactive 3D Hotspots for active bathroom step */}
      {showHotspots &&
        hotspots.map((hs) => {
          const isSelected = activeHotspot?.id === hs.id;
          return (
            <Html key={hs.id} position={hs.position} center zIndexRange={[30, 0]}>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectHotspot(hs);
                }}
                title={hs.label}
                className={`group flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold shadow-xl transition-all duration-200 ${
                  isSelected
                    ? 'border-white bg-sky-400/90 text-slate-950 ring-2 ring-sky-400/40'
                    : `${HOTSPOT_COLORS[hs.category]} hotspot-pulse hover:scale-105`
                }`}
              >
                <span className="font-mono text-[10px]">{hs.shortCode}</span>
                {!isSelected && (
                  <span className="max-w-[140px] truncate whitespace-nowrap">{hs.label}</span>
                )}
              </button>
            </Html>
          );
        })}
    </group>
  );
};
