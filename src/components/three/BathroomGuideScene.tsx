import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { createHouseMaterials, disposeHouseMaterials } from './materials';
import { applyWorldProceduralNoise } from './proceduralNoise';
import { SSS_PRESETS, applySubsurfaceScattering } from './subsurfaceScattering';
import { StepGroup } from './StepGroup';
import { DetailHotspot } from '../../types/tek17';
import { getFloorSlopeY } from './floorSlopeMath';

// Shared GPU geometries & static layouts for repeated bathroom joists, studs & 3 mm rebar mesh
const SHARED_BATH_GEOMS = {
  joist: new THREE.BoxGeometry(0.048, 0.22, 2.44),
  backStud: new THREE.BoxGeometry(0.048, 2.34, 0.098),
  leftStud: new THREE.BoxGeometry(0.098, 2.34, 0.048),
  meshX: new THREE.BoxGeometry(0.005, 0.004, 2.08),
  meshZ: new THREE.BoxGeometry(2.08, 0.004, 0.005),
  unitBox: new THREE.BoxGeometry(1, 1, 1),
  levelPin: new THREE.CylinderGeometry(0.009, 0.009, 0.055, 8),
  slopeArrowCone: new THREE.ConeGeometry(0.032, 0.085, 8),
};

const BATH_JOIST_XS = [-1.2, -0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9, 1.2];
const BATH_STUD_COORDS = [-1.15, -0.75, -0.35, 0.05, 0.45, 0.85, 1.15];
const BATH_HEAT_LOOPS_Z = [-0.95, -0.75, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8, 0.98];
const BATH_MESH_COORDS = Array.from({ length: 10 }, (_, i) => Number((-0.95 + i * 0.21).toFixed(2)));

// Pooled materials for BathroomGuideScene (eliminates per-render inline material churn!)
const BATH_MATS = {
  mosaicTile: applySubsurfaceScattering(
    applyWorldProceduralNoise(
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.08 }),
      { scale: 3.4, albedoAmp: 0.075, roughnessAmp: 0.08, microBumpAmp: 0.03, seed: 161.4 }
    ),
    SSS_PRESETS.porcelainGlaze
  ),
  screedTranslucent: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      color: '#7c8594',
      roughness: 0.86,
      transparent: true,
      opacity: 0.66,
      side: THREE.DoubleSide,
    }),
    { scale: 1.85, albedoAmp: 0.11, roughnessAmp: 0.12, microBumpAmp: 0.06, seed: 165.8 }
  ),
  screedSolid: applyWorldProceduralNoise(
    new THREE.MeshStandardMaterial({
      color: '#7c8594',
      roughness: 0.88,
      side: THREE.DoubleSide,
    }),
    { scale: 1.85, albedoAmp: 0.12, roughnessAmp: 0.12, microBumpAmp: 0.07, seed: 165.8 }
  ),
  primerCoat: new THREE.MeshStandardMaterial({
    color: '#93c5fd',
    transparent: true,
    opacity: 0.2,
    roughness: 0.22,
  }),
  levelPin: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 }),
  peBondGreen: applySubsurfaceScattering(
    new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.45 }),
    { ...SSS_PRESETS.epsFoam, scatterColor: '#bef264' }
  ),
  overlayWet: new THREE.MeshBasicMaterial({ color: '#0ea5e9', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  overlayZone0: new THREE.MeshBasicMaterial({ color: '#be123c', transparent: true, opacity: 0.34, depthWrite: false }),
  overlayZone1: new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.14, depthWrite: false }),
  overlayZone2: new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.09, depthWrite: false }),
  slopeArrow: new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  ringGreen: new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide }),
};

/**
 * Individual 10×10 shower mosaic tiles snapping into place row-by-row when Workers Mode is ON!
 */
const AnimatedShowerMosaic: React.FC<{ liveBitByBit: boolean }> = ({ liveBitByBit }) => {
  const ROWS = 6;
  const COLS = 6;
  const COUNT = ROWS * COLS;
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const staticAppliedRef = useRef(false);

  useEffect(() => {
    staticAppliedRef.current = false;
  }, [liveBitByBit]);

  useFrame((state) => {
    const inst = meshRef.current;
    if (!inst) return;
    if (!liveBitByBit && staticAppliedRef.current) return;
    const cycle = (state.clock.elapsedTime * 3.8) % (COUNT + 8);
    let idx = 0;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const tx = -1.0 + c * 0.15;
        const tz = -1.0 + r * 0.15;
        const tileY = 0.044 + getFloorSlopeY(tx, tz, 1.35, false);
        // Skip center drain square
        const isDrain = Math.abs(tx + 0.65) < 0.09 && Math.abs(tz + 0.65) < 0.09;
        if (isDrain) {
          dummy.scale.set(0, 0, 0);
        } else if (!liveBitByBit) {
          dummy.position.set(tx, tileY, tz);
          dummy.scale.set(0.136, 0.009, 0.136);
        } else {
          const local = cycle - idx;
          if (local < 0) {
            dummy.scale.set(0, 0, 0);
          } else if (local < 0.8) {
            const t = local / 0.8;
            dummy.position.set(tx, tileY + (1 - t) * 0.08, tz);
            dummy.scale.set(0.136, 0.009, 0.136);
          } else {
            dummy.position.set(tx, tileY, tz);
            dummy.scale.set(0.136, 0.009, 0.136);
          }
        }
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
        idx++;
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (!liveBitByBit) staticAppliedRef.current = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_BATH_GEOMS.unitBox, BATH_MATS.mosaicTile, COUNT]}
      receiveShadow
    />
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

export const BathroomGuideScene: React.FC<BathroomGuideSceneProps> = React.memo(({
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
  useEffect(() => () => disposeHouseMaterials(mats), [mats]);

  // True geometrically sloped 1:50/1:100 screed surface (reusing exact BVN bowl math!)
  const slopedScreedGeom = useMemo(() => {
    const g = new THREE.PlaneGeometry(2.32, 2.32, 32, 32);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      pos.setY(i, getFloorSlopeY(vx, vz, 1.35, false));
    }
    g.computeVertexNormals();
    return g;
  }, []);
  useEffect(() => () => slopedScreedGeom.dispose(), [slopedScreedGeom]);

  return (
    <group name="tek17-bathroom-subguide" position={[0, -0.45, 0]}>
      {/* ================================================================= */}
      {/* STEG 1: Bjelkelag cc 300, kubbing, klemringssluk & Ø75/Ø110 avløp */}
      {/* ================================================================= */}
      {currentStep >= 1 && (
        <StepGroup stepId={1} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-1-joists-drains">
            {/* 48×223 mm Floor Joists spaced cc 300 mm (L/600 stiffness!) — joist X = -0.6 trimmed cleanly around drain bay Z ∈ [-0.90 .. -0.40] (BVN 31.201 / Byggforsk 541.805!) */}
            {BATH_JOIST_XS.map((x) =>
              Math.abs(x + 0.6) < 0.02 ? (
                <React.Fragment key={`bj-${x}`}>
                  <mesh position={[x, -0.15, -1.05]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.048, 0.22, 0.3]} />
                  </mesh>
                  <mesh position={[x, -0.15, 0.4]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.048, 0.22, 1.6]} />
                  </mesh>
                </React.Fragment>
              ) : (
                <mesh key={`bj-${x}`} position={[x, -0.15, 0]} geometry={SHARED_BATH_GEOMS.joist} material={mats.spruceWood} castShadow />
              )
            )}
            {/* Rim beams */}
            <mesh position={[0, -0.15, -1.2]} material={mats.spruceWood}>
              <boxGeometry args={[2.45, 0.22, 0.048]} />
            </mesh>
            <mesh position={[0, -0.15, 1.2]} material={mats.spruceWood}>
              <boxGeometry args={[2.45, 0.22, 0.048]} />
            </mesh>

            {/* 100 mm Acoustic Mineral Wool (Lydisolasjon, Byggforsk 522.511 / BVN 31.201) visible in joist cavities clear of drain kubbing! */}
            {currentStep === 1 && (
              <group name="bath-step1-acoustic-wool">
                <mesh position={[-0.15, -0.17, -0.62]} material={mats.insulation}>
                  <boxGeometry args={[0.24, 0.1, 1.05]} />
                </mesh>
                <mesh position={[0.15, -0.17, 0.35]} material={mats.insulation}>
                  <boxGeometry args={[0.24, 0.1, 1.65]} />
                </mesh>
                <mesh position={[0.45, -0.17, 0.35]} material={mats.insulation}>
                  <boxGeometry args={[0.24, 0.1, 1.65]} />
                </mesh>
                <mesh position={[0.75, -0.17, 0.35]} material={mats.insulation}>
                  <boxGeometry args={[0.24, 0.1, 1.65]} />
                </mesh>
              </group>
            )}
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
            {/* Ø50 mm Vanity Drain Pipe aligned cleanly on vanity centerline X = 0.34 */}
            <mesh position={[0.34, 0.15, -1.04]} material={mats.drainPipe}>
              <cylinderGeometry args={[0.025, 0.025, 0.65, 12]} />
            </mesh>

            {/* 22 mm P6 Moisture-Resistant Gulvspon:
                On Step 1, render 100% SOLID OPAQUE boards under the working area (East & South bays) so workers NEVER float,
                while leaving the NW drain quadrant open so cc 300 joists, kubbing & 1:60 drain pipes remain crystal clear! */}
            {currentStep === 1 ? (
              <group name="bath-step1-solid-cutaway-gulvspon">
                <mesh position={[0.61, -0.025, 0]} material={mats.subfloorWood} receiveShadow>
                  <boxGeometry args={[1.2, 0.024, 2.42]} />
                </mesh>
                <mesh position={[-0.6, -0.025, 0.68]} material={mats.subfloorWood} receiveShadow>
                  <boxGeometry args={[1.22, 0.024, 1.06]} />
                </mesh>
              </group>
            ) : (
              <mesh position={[0, -0.025, 0]} material={mats.subfloorWood} receiveShadow>
                <boxGeometry args={[2.42, 0.024, 2.42]} />
              </mesh>
            )}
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
            {BATH_STUD_COORDS.map((x) => (
              <mesh key={`bs-${x}`} position={[x, 1.2, -1.16]} geometry={SHARED_BATH_GEOMS.backStud} material={mats.spruceWood} castShadow />
            ))}

            {/* Left Wall (X = -1.16) bottom/top plates & cc 400 studs */}
            <mesh position={[-1.16, 0.015, 0]} material={mats.spruceWood}>
              <boxGeometry args={[0.098, 0.048, 2.32]} />
            </mesh>
            <mesh position={[-1.16, 2.38, 0]} material={mats.spruceWood}>
              <boxGeometry args={[0.098, 0.048, 2.32]} />
            </mesh>
            {BATH_STUD_COORDS.map((z) => (
              <mesh key={`ls-${z}`} position={[-1.16, 1.2, z]} geometry={SHARED_BATH_GEOMS.leftStud} material={mats.spruceWood} castShadow />
            ))}

            {/* Horizontal Solid Spikerslag (48×148 mm) at exact Norwegian standard heights! */}
            {/* Shower mixer H=1100 & vanity H=820 / H=550 on Back Wall */}
            <mesh position={[-0.65, 1.1, -1.16]} material={mats.trussWood}>
              <boxGeometry args={[0.85, 0.148, 0.048]} />
            </mesh>
            <mesh position={[0.34, 0.82, -1.16]} material={mats.trussWood}>
              <boxGeometry args={[0.84, 0.148, 0.048]} />
            </mesh>
            <mesh position={[0.34, 0.55, -1.16]} material={mats.trussWood}>
              <boxGeometry args={[0.76, 0.12, 0.048]} />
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
            {/* Open-Front Recessed Watertight Rør-i-rør Manifold Cabinet cleanly positioned at far-right bay [0.94, 1.84]
                (100 % clear of LED mirror & inside tiled wall so inspection hatch stays legally accessible in Steps 4–10!) */}
            <group position={[0.94, 1.84, -1.12]}>
              {/* Cabinet back plate & 4 perimeter frame walls (open front so brass manifolds & Waterguard shine!) */}
              <mesh position={[0, 0, -0.042]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.28, 0.46, 0.016]} />
              </mesh>
              <mesh position={[-0.132, 0, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.016, 0.46, 0.1]} />
              </mesh>
              <mesh position={[0.132, 0, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.016, 0.46, 0.1]} />
              </mesh>
              <mesh position={[0, 0.222, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.28, 0.016, 0.1]} />
              </mesh>
              <mesh position={[0, -0.222, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.28, 0.016, 0.1]} />
              </mesh>
              {/* True metallic PBR brass manifolds + shutoff valves + automatic Waterguard leak-stopper (§ 15-5) */}
              <mesh position={[0, 0.09, 0.012]} rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
                <cylinderGeometry args={[0.015, 0.015, 0.23, 12]} />
              </mesh>
              <mesh position={[0, -0.02, 0.012]} rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
                <cylinderGeometry args={[0.015, 0.015, 0.23, 12]} />
              </mesh>
              {[-0.08, -0.027, 0.027, 0.08].map((vx, vi) => (
                <React.Fragment key={`bmv-${vi}`}>
                  <mesh position={[vx, 0.115, 0.022]} material={mats.pexRed}>
                    <boxGeometry args={[0.016, 0.024, 0.016]} />
                  </mesh>
                  <mesh position={[vx, 0.005, 0.022]} material={mats.pexBlue}>
                    <boxGeometry args={[0.016, 0.024, 0.016]} />
                  </mesh>
                </React.Fragment>
              ))}
              {/* Automatic Waterguard solenoid valve & pressure gauge clearly visible inside open cabinet */}
              <mesh position={[-0.06, -0.125, 0.016]} material={mats.windowFrame}>
                <boxGeometry args={[0.062, 0.084, 0.04]} />
              </mesh>
              <mesh position={[-0.06, -0.105, 0.038]} material={mats.tek17Circle}>
                <cylinderGeometry args={[0.012, 0.012, 0.008, 12]} />
              </mesh>
              <mesh position={[0.04, -0.125, 0.02]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.022, 0.022, 0.018, 14]} />
              </mesh>
              {/* Ø25 mm Blue Overflow Pipe dropping inside wall down to visible wall leak spout (sikringsstuss) above floor! */}
              <mesh position={[0.07, -0.96, -0.01]} material={mats.radonMembrane}>
                <cylinderGeometry args={[0.014, 0.014, 1.48, 10]} />
              </mesh>
              {/* Vertical red & blue varerør drops from manifold bottom into horizontal wall lines */}
              <mesh position={[-0.06, -0.6, -0.01]} material={mats.pexRed}>
                <cylinderGeometry args={[0.014, 0.014, 0.74, 10]} />
              </mesh>
              <mesh position={[0.01, -0.63, -0.01]} material={mats.pexBlue}>
                <cylinderGeometry args={[0.014, 0.014, 0.8, 10]} />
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

            {/* Vanity Veggbokser (cc 100 mm, H=550 mm, aligned with shifted vanity at X = 0.34!) */}
            <group position={[0.34, 0.55, -1.11]}>
              <mesh position={[-0.05, 0, 0]} material={mats.pexRed}>
                <cylinderGeometry args={[0.028, 0.028, 0.08, 12]} />
              </mesh>
              <mesh position={[0.05, 0, 0]} material={mats.pexBlue}>
                <cylinderGeometry args={[0.028, 0.028, 0.08, 12]} />
              </mesh>
            </group>

            {/* Red & Blue 25 mm Varerør (PEX-in-conduit) routing cleanly inside wall from right manifold bay */}
            <mesh position={[0.09, 0.88, -1.13]} rotation={[0, 0, Math.PI / 2]} material={mats.pexRed}>
              <cylinderGeometry args={[0.014, 0.014, 1.64, 10]} />
            </mesh>
            <mesh position={[0.2, 0.82, -1.13]} rotation={[0, 0, Math.PI / 2]} material={mats.pexBlue}>
              <cylinderGeometry args={[0.014, 0.014, 1.56, 10]} />
            </mesh>
            <mesh position={[-0.725, 0.99, -1.13]} material={mats.pexRed}>
              <cylinderGeometry args={[0.014, 0.014, 0.24, 10]} />
            </mesh>
            <mesh position={[-0.575, 0.96, -1.13]} material={mats.pexBlue}>
              <cylinderGeometry args={[0.014, 0.014, 0.3, 10]} />
            </mesh>
            {/* Drops to vanity boxes */}
            <mesh position={[0.29, 0.72, -1.13]} material={mats.pexRed}>
              <cylinderGeometry args={[0.014, 0.014, 0.36, 10]} />
            </mesh>
            <mesh position={[0.39, 0.69, -1.13]} material={mats.pexBlue}>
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

            {/* Layer 2: 12,5 mm Green Moisture-Resistant Våtromsgips (10 mm clear of floor, leaving crisp right cutaway peek!) */}
            <mesh position={[-0.02, 1.21, -1.08]} material={mats.wetroomBoard} receiveShadow>
              <boxGeometry args={[2.28, 2.32, 0.014]} />
            </mesh>
            <mesh position={[-1.08, 1.21, -0.04]} material={mats.wetroomBoard} receiveShadow>
              <boxGeometry args={[0.014, 2.32, 2.18]} />
            </mesh>

            {/* Boxed-in WC Cistern Enclosure (leaving bottom 15 mm leak indicator slot open!) */}
            <mesh position={[-0.96, 0.62, 0.45]} material={mats.wetroomBoard} castShadow receiveShadow>
              <boxGeometry args={[0.24, 1.12, 0.62]} />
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
            {/* Buried under-screed layer (3 mm steel mesh, heating cable, K-rør sensor, NEK 400 PE bonding, blue primer & gauge pins) — rendered only during Step 5 translucent pour so Steps 6–10 avoid ~45 occluded draw calls */}
            {currentStep === 5 && (
              <group name="bath-step-5-embedded-under-screed">
                {/* 3 mm Welded Steel Mesh (Armeringsnett 100×100 mm) supporting heating cable */}
                {BATH_MESH_COORDS.map((pos) => (
                  <React.Fragment key={`bm-${pos}`}>
                    <mesh position={[pos, -0.002, 0]} geometry={SHARED_BATH_GEOMS.meshX} material={mats.rebar} />
                    <mesh position={[0, -0.001, pos]} geometry={SHARED_BATH_GEOMS.meshZ} material={mats.rebar} />
                  </React.Fragment>
                ))}
                {/* Continuous Serpentine Red Electric Heating Cable (cc 100 mm, keeping clear of drain!) */}
                {BATH_HEAT_LOOPS_Z.map((z, idx) => {
                  const nearDrain = z < -0.35;
                  const len = nearDrain ? 1.45 : 2.05;
                  const cx = nearDrain ? 0.35 : 0.05;
                  const nextZ = BATH_HEAT_LOOPS_Z[idx + 1];
                  const turnX = idx % 2 === 0 ? cx + len / 2 : cx - len / 2;
                  return (
                    <React.Fragment key={`hc-${idx}`}>
                      <mesh position={[cx, 0.006, z]} material={mats.pexRed}>
                        <boxGeometry args={[len, 0.011, 0.011]} />
                      </mesh>
                      {nextZ !== undefined && (
                        <mesh position={[turnX, 0.006, (z + nextZ) / 2]} material={mats.pexRed}>
                          <boxGeometry args={[0.011, 0.011, Math.abs(nextZ - z) + 0.011]} />
                        </mesh>
                      )}
                    </React.Fragment>
                  );
                })}
                {/* Cold-lead splice sleeve (skjøtemuffe inside screed!) */}
                <mesh position={[0.96, 0.008, -0.98]} material={mats.windowFrame}>
                  <cylinderGeometry args={[0.012, 0.012, 0.055, 10]} />
                </mesh>
                {/* Purple 16 mm K-rør floor thermostat sensor conduit + sealed yellow end-plug preventing screed ingress (NEK 400!) */}
                <mesh position={[0.55, 0.007, -0.15]} rotation={[Math.PI / 2, 0, 0]} material={mats.electricConduit}>
                  <cylinderGeometry args={[0.01, 0.01, 1.85, 10]} />
                </mesh>
                <mesh position={[0.55, 0.007, 0.785]} rotation={[Math.PI / 2, 0, 0]} material={mats.tapeGreen}>
                  <cylinderGeometry args={[0.013, 0.012, 0.028, 10]} />
                </mesh>
                {/* NEK 400-7-701.415.2 Equipotential Bonding Clamp (Jordingsklemme) + 4 mm² Yellow-Green PE Lead bonded to 3 mm Rebar Mesh */}
                <group name="nek400-pe-equipotential-bonding">
                  <mesh position={[0.73, 0.006, -0.88]} material={mats.brass}>
                    <boxGeometry args={[0.032, 0.022, 0.032]} />
                  </mesh>
                  <mesh position={[0.84, 0.008, -0.96]} rotation={[0, -0.65, Math.PI / 2]} material={BATH_MATS.peBondGreen}>
                    <cylinderGeometry args={[0.006, 0.006, 0.26, 8]} />
                  </mesh>
                  <mesh position={[0.94, 0.68, -1.072]} material={BATH_MATS.peBondGreen}>
                    <cylinderGeometry args={[0.006, 0.006, 1.35, 8]} />
                  </mesh>
                </group>
                {/* Step 5: Blue Primer Coat */}
                <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} material={BATH_MATS.primerCoat}>
                  <planeGeometry args={[2.3, 2.3]} />
                </mesh>
              </group>
            )}
            <mesh position={[0, 0.025, -1.068]} material={mats.epsFoam}>
              <boxGeometry args={[2.22, 0.06, 0.01]} />
            </mesh>
            <mesh position={[-1.068, 0.025, 0]} material={mats.epsFoam}>
              <boxGeometry args={[0.01, 0.06, 2.22]} />
            </mesh>

            {/* Yellow Laser-Calibrated Height Gauge Pins (Nivåpinner) visible during Step 5 screed pour */}
            {currentStep === 5 &&
              [
                [-0.65, -0.65],
                [0.15, -0.65],
                [-0.65, 0.15],
                [0.25, 0.95],
              ].map(([px, pz], pi) => (
                <mesh
                  key={`bpin-${pi}`}
                  position={[px, 0.024, pz]}
                  geometry={SHARED_BATH_GEOMS.levelPin}
                  material={BATH_MATS.levelPin}
                />
              ))}

            {/* True Geometrically Sloped 1:50/1:100 Fiber-Reinforced Screed (pooled material, semi-translucent on Step 5!) */}
            <mesh
              position={[0, 0.012, 0]}
              geometry={slopedScreedGeom}
              material={currentStep === 5 ? BATH_MATS.screedTranslucent : BATH_MATS.screedSolid}
              receiveShadow
            />
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 6: Membran, slukmansjett, rørmansjetter & 25 mm oppkant      */}
      {/* ================================================================= */}
      {currentStep >= 6 && (
        <StepGroup stepId={6} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-6-membrane">
            {/* Continuous Blue Waterproof Membrane conforming to TRUE 1:50/1:100 sloped screed (ZERO screed-through-membrane clipping, BVN 41.201!) */}
            <mesh position={[0, 0.022, 0]} geometry={slopedScreedGeom} material={mats.wetroomMembrane} />
            {/* Membrane on Back & Left Wet-Zone Walls */}
            <mesh position={[-0.02, 1.18, -1.068]} material={mats.wetroomMembrane}>
              <boxGeometry args={[2.26, 2.26, 0.008]} />
            </mesh>
            <mesh position={[-1.068, 1.18, -0.04]} material={mats.wetroomMembrane}>
              <boxGeometry args={[0.008, 2.26, 2.14]} />
            </mesh>
            {/* Cistern boxing membrane */}
            <mesh position={[-0.955, 0.62, 0.45]} material={mats.wetroomMembrane}>
              <boxGeometry args={[0.252, 1.13, 0.63]} />
            </mesh>

            {/* Corner Bands, Slukmansjett, Clamping Ring & Pipe Collars — rendered during Step 6 membrane phase so Steps 7–10 avoid occluded draw calls & z-fighting behind tiles */}
            {currentStep === 6 && (
              <group name="bath-step-6-collars-and-bands">
                {/* Bright Cyan Reinforcing Corner Bands */}
                <mesh position={[-1.062, 1.18, -1.062]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.022, 2.24, 0.022]} />
                </mesh>
                <mesh position={[-0.08, 0.052, -1.062]} material={mats.radonMembrane}>
                  <boxGeometry args={[2.1, 0.022, 0.022]} />
                </mesh>
                <mesh position={[-1.062, 0.052, -0.04]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.022, 0.022, 2.12]} />
                </mesh>

                {/* Self-Adhesive Slukmansjett + Stainless Clamping Ring seated flush at 1:50 drain low point (-0.65, -0.65) */}
                <group position={[-0.65, 0.026, -0.65]}>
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
                <mesh position={[0.29, 0.55, -1.06]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.11, 0.11, 0.012]} />
                </mesh>
                <mesh position={[0.39, 0.55, -1.06]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.11, 0.11, 0.012]} />
                </mesh>
              </group>
            )}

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
            {/* Main Floor Porcelain Tiles (R10) conforming to TRUE 1:50/1:100 sloped membrane + perimeter edge skirt */}
            <mesh position={[0, 0.036, 0]} geometry={slopedScreedGeom} material={mats.wetroomTile} receiveShadow />
            <mesh position={[0, 0.044, 1.15]} material={mats.wetroomTile}>
              <boxGeometry args={[2.32, 0.034, 0.024]} />
            </mesh>
            <mesh position={[1.15, 0.044, 0]} material={mats.wetroomTile}>
              <boxGeometry args={[0.024, 0.034, 2.32]} />
            </mesh>
            {/* Distinct 90×90 cm Shower Zone Mosaic conforming to 1:50 bowl slope (individual tiles snap in bit-by-bit on Trinn 7 when Workers are ON!) */}
            <AnimatedShowerMosaic liveBitByBit={workersEnabled && currentStep === 7} />

            {/* Large-format 60×60 Wall Tiles on Back & Left Walls (cleanly backing manifold hatch & thermostat!) */}
            <mesh position={[-0.02, 1.2, -1.052]} material={mats.wetroomTile} receiveShadow>
              <boxGeometry args={[2.26, 2.26, 0.018]} />
            </mesh>
            <mesh position={[-1.052, 1.2, -0.04]} material={mats.wetroomTile} receiveShadow>
              <boxGeometry args={[0.018, 2.26, 2.16]} />
            </mesh>
            {/* Tiled WC Cistern Box with mandatory 15 mm bottom leak-indicator drain slot (BVN 42.105!) */}
            <mesh position={[-0.95, 0.62, 0.45]} material={mats.wetroomTile} castShadow receiveShadow>
              <boxGeometry args={[0.27, 1.15, 0.65]} />
            </mesh>
            <mesh position={[-0.812, 0.088, 0.45]} material={mats.windowFrame}>
              <boxGeometry args={[0.012, 0.022, 0.36]} />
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

            {/* Stainless Steel Slotted Square Drain Grate (Syrefast slukrist med dreneringsslisser seated flush at true 1:50 drain low point!) */}
            <group position={[-0.65, 0.044, -0.65]}>
              <mesh material={mats.boltSteel} castShadow>
                <boxGeometry args={[0.19, 0.01, 0.19]} />
              </mesh>
              {[-0.06, -0.03, 0, 0.03, 0.06].map((sz, i) => (
                <mesh key={`slot-${i}`} position={[0, 0.0055, sz]} material={mats.windowFrame}>
                  <boxGeometry args={[0.145, 0.003, 0.012]} />
                </mesh>
              ))}
            </group>

            {/* Oak Stepped Wetroom Door Threshold (Terskel over 25 mm oppkant) */}
            <mesh position={[0.25, 0.112, 1.14]} material={mats.oakStair} castShadow>
              <boxGeometry args={[1.06, 0.022, 0.095]} />
            </mesh>

            {/* Partial Painted Moisture-Resistant Ceiling Strip + Ø125 mm Exhaust Vent + IP44 LED Downlights */}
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
            {[
              [-0.65, -0.65],
              [0.34, -0.65],
            ].map(([sx, sz], i) => (
              <group key={`spot-${i}`} position={[sx, 2.322, sz]}>
                <mesh material={mats.trimWhite}>
                  <cylinderGeometry args={[0.048, 0.048, 0.014, 16]} />
                </mesh>
                <mesh position={[0, -0.008, 0]} material={mats.warmLed}>
                  <cylinderGeometry args={[0.034, 0.034, 0.006, 16]} />
                </mesh>
              </group>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 9: Dusj, 8 mm glassvegg, vegghengt WC, servant & IP44 elektro*/}
      {/* ================================================================= */}
      {currentStep >= 9 && (
        <StepGroup stepId={9} currentStep={currentStep} highlightNewOnly={highlightNewOnly}>
          <group name="bath-step-9-fixtures">
            {/* Thermostatic Shower Mixer (cc 150) + Riser + Rain Shower Head + Handheld Wand */}
            <group position={[-0.65, 1.1, -1.0]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel} castShadow>
                <cylinderGeometry args={[0.026, 0.026, 0.28, 16]} />
              </mesh>
              {/* Rosettes against wall tile */}
              <mesh position={[-0.075, 0, -0.032]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.034, 0.034, 0.018, 14]} />
              </mesh>
              <mesh position={[0.075, 0, -0.032]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.034, 0.034, 0.018, 14]} />
              </mesh>
              {/* Riser pipe */}
              <mesh position={[0, 0.52, 0.04]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.012, 0.012, 1.05, 12]} />
              </mesh>
              {/* Handheld shower wand & flexible chrome hose */}
              <mesh position={[0.08, 0.28, 0.06]} rotation={[0.25, 0, -0.18]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.016, 0.01, 0.2, 10]} />
              </mesh>
              <mesh position={[0.05, -0.14, 0.06]} material={mats.galvanizedSteel}>
                <cylinderGeometry args={[0.007, 0.007, 0.56, 8]} />
              </mesh>
              {/* Horizontal arm + Rain shower head */}
              <mesh position={[0, 1.02, 0.22]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.012, 0.012, 0.36, 12]} />
              </mesh>
              <mesh position={[0, 0.99, 0.36]} material={mats.boltSteel} castShadow>
                <cylinderGeometry args={[0.14, 0.14, 0.016, 24]} />
              </mesh>
            </group>

            {/* Recessed Tiled Shower Niche (Innbygget dusjnisje m/alulist & flasker) on Left Shower Wall */}
            <group position={[-1.032, 1.32, -0.65]}>
              <mesh material={mats.windowFrame}>
                <boxGeometry args={[0.036, 0.34, 0.44]} />
              </mesh>
              <mesh position={[0.012, 0, 0]} material={mats.wetroomTile}>
                <boxGeometry args={[0.02, 0.28, 0.38]} />
              </mesh>
              {/* Shampoo & soap bottles sitting cleanly on tiled niche shelf */}
              <mesh position={[0.028, -0.06, -0.08]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.024, 0.026, 0.15, 10]} />
              </mesh>
              <mesh position={[0.028, -0.075, 0.04]} material={mats.pexBlue}>
                <cylinderGeometry args={[0.022, 0.024, 0.12, 10]} />
              </mesh>
            </group>

            {/* 8 mm Tempered Safety Glass Shower Screen (90×200 cm) + Stabilizer Arm + Silicone Sweep */}
            <group position={[-0.14, 1.08, -0.62]}>
              <mesh material={mats.windowGlass}>
                <boxGeometry args={[0.014, 2.0, 0.88]} />
              </mesh>
              {/* Wall aluminum mounting profile (silicone-sealed!) */}
              <mesh position={[0, 0, -0.43]} material={mats.windowFrame}>
                <boxGeometry args={[0.032, 2.0, 0.032]} />
              </mesh>
              {/* Top stabilizer rod (støttestag) firmly anchored with matte-black wall rosette & glass clamp! */}
              <mesh position={[-0.452, 0.94, 0.38]} rotation={[0, 0, Math.PI / 2]} material={mats.windowFrame}>
                <cylinderGeometry args={[0.01, 0.01, 0.905, 10]} />
              </mesh>
              <mesh position={[-0.903, 0.94, 0.38]} material={mats.windowFrame}>
                <boxGeometry args={[0.014, 0.056, 0.056]} />
              </mesh>
              <mesh position={[0, 0.94, 0.38]} material={mats.windowFrame}>
                <boxGeometry args={[0.032, 0.046, 0.046]} />
              </mesh>
              {/* Translucent bottom silicone water sweep strip (slepelist) */}
              <mesh position={[0, -0.995, 0]} material={mats.trimWhite}>
                <boxGeometry args={[0.018, 0.022, 0.86]} />
              </mesh>
            </group>

            {/* Sculpted Wall-Hung Rimless Porcelain WC + Dual-Flush Chrome Plate on Left Wall */}
            <group position={[-0.62, 0.42, 0.45]}>
              {/* Rear ceramic shroud */}
              <mesh position={[-0.08, 0, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.34, 0.31, 0.35]} />
              </mesh>
              {/* Rounded sculpted porcelain front bowl */}
              <mesh position={[0.1, -0.01, 0]} material={mats.trimWhite} castShadow>
                <cylinderGeometry args={[0.175, 0.135, 0.3, 20]} />
              </mesh>
              {/* Soft-close WC seat & lid */}
              <mesh position={[0.02, 0.165, 0]} material={mats.drywall}>
                <boxGeometry args={[0.32, 0.028, 0.35]} />
              </mesh>
              <mesh position={[0.11, 0.165, 0]} material={mats.drywall}>
                <cylinderGeometry args={[0.172, 0.172, 0.028, 20]} />
              </mesh>
            </group>
            {/* Dual-Flush Chrome Plate (Trykkplate stor/liten spyling) */}
            <group position={[-0.81, 1.02, 0.45]}>
              <mesh material={mats.boltSteel}>
                <boxGeometry args={[0.015, 0.14, 0.22]} />
              </mesh>
              <mesh position={[0.009, 0, -0.04]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.008, 0.08, 0.075]} />
              </mesh>
              <mesh position={[0.009, 0, 0.05]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.008, 0.08, 0.048]} />
              </mesh>
            </group>

            {/* Matte-Black Toilet Paper Holder & White Paper Roll beside WC */}
            <group position={[-0.98, 0.66, 0.88]}>
              <mesh position={[0, 0, 0]} material={mats.windowFrame}>
                <boxGeometry args={[0.08, 0.025, 0.025]} />
              </mesh>
              <mesh position={[0.06, 0, 0.06]} rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite} castShadow>
                <cylinderGeometry args={[0.052, 0.052, 0.11, 14]} />
              </mesh>
            </group>

            {/* Chrome Heated Towel Rail (Håndkletørker) with Folded Scandinavian Cotton Bath Towel on Left Wall */}
            <group position={[-1.0, 1.38, -0.06]}>
              {[-0.2, 0.2].map((dz, i) => (
                <mesh key={`trv-${i}`} position={[0.04, 0, dz]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.012, 0.012, 0.86, 10]} />
                </mesh>
              ))}
              {[-0.32, -0.16, 0, 0.16, 0.32].map((dy, i) => (
                <mesh key={`trh-${i}`} position={[0.04, dy, 0]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.009, 0.009, 0.42, 10]} />
                </mesh>
              ))}
              {/* Draped Nordic waffle-cotton bath towel */}
              <mesh position={[0.055, 0.04, 0.02]} material={mats.rugFabric} castShadow>
                <boxGeometry args={[0.036, 0.42, 0.28]} />
              </mesh>
            </group>

            {/* Flush Watertight Rør-i-rør Manifold Inspection Hatch + Visible Ø25 Wall Leak Spout (Sikringsstuss, TEK17 § 15-5!) */}
            <group position={[0.94, 1.84, -1.036]}>
              <mesh material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.3, 0.48, 0.014]} />
              </mesh>
              <mesh position={[0, 0, 0.009]} material={mats.drywall}>
                <boxGeometry args={[0.26, 0.44, 0.004]} />
              </mesh>
              <mesh position={[0.095, 0, 0.014]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.01, 0.01, 0.008, 10]} />
              </mesh>
            </group>
            <group position={[1.01, 0.18, -1.034]}>
              <mesh rotation={[Math.PI / 2, 0, 0]} material={mats.trimWhite}>
                <cylinderGeometry args={[0.024, 0.024, 0.014, 12]} />
              </mesh>
              <mesh position={[0, 0, 0.014]} rotation={[Math.PI / 2, 0, 0]} material={mats.radonMembrane}>
                <cylinderGeometry args={[0.014, 0.014, 0.024, 10]} />
              </mesh>
            </group>

            {/* Modern Oak Vanity Cabinet (2 Drawers + Handles) + Ceramic Basin + Faucet (cleanly centered at X = 0.34!) */}
            <group position={[0.34, 0.62, -0.8]}>
              {/* Oak cabinet body */}
              <mesh material={mats.oakStair} castShadow receiveShadow>
                <boxGeometry args={[0.74, 0.52, 0.46]} />
              </mesh>
              {/* Recessed horizontal drawer gap & brushed steel handles */}
              <mesh position={[0, 0, 0.232]} material={mats.windowFrame}>
                <boxGeometry args={[0.72, 0.012, 0.008]} />
              </mesh>
              <mesh position={[0, 0.14, 0.24]} material={mats.boltSteel}>
                <boxGeometry args={[0.22, 0.016, 0.022]} />
              </mesh>
              <mesh position={[0, -0.12, 0.24]} material={mats.boltSteel}>
                <boxGeometry args={[0.22, 0.016, 0.022]} />
              </mesh>
              {/* White ceramic basin top + recessed bowl rim + chrome pop-up waste */}
              <mesh position={[0, 0.28, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.76, 0.05, 0.48]} />
              </mesh>
              <mesh position={[0, 0.308, 0.02]} material={mats.drywall}>
                <boxGeometry args={[0.5, 0.008, 0.3]} />
              </mesh>
              <mesh position={[0, 0.312, 0.02]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.028, 0.028, 0.008, 14]} />
              </mesh>
              {/* Basin faucet */}
              <mesh position={[0, 0.38, -0.16]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.02, 0.022, 0.16, 14]} />
              </mesh>
              <mesh position={[0, 0.44, -0.1]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                <cylinderGeometry args={[0.014, 0.014, 0.12, 12]} />
              </mesh>
              {/* Ceramic liquid soap dispenser & dark stoneware toothbrush tumbler on vanity top */}
              <group position={[0.27, 0.355, -0.12]}>
                <mesh material={mats.windowFrame} castShadow>
                  <cylinderGeometry args={[0.032, 0.036, 0.11, 12]} />
                </mesh>
                <mesh position={[0, 0.068, 0]} material={mats.boltSteel}>
                  <cylinderGeometry args={[0.01, 0.01, 0.032, 8]} />
                </mesh>
              </group>
              <mesh position={[-0.27, 0.345, -0.13]} material={mats.rugFabric} castShadow>
                <cylinderGeometry args={[0.032, 0.028, 0.095, 12]} />
              </mesh>
            </group>

            {/* IP44 Reflective Mirror with Soft Warm Perimeter Backlit LED Halo (100 % clear of manifold cabinet!) */}
            <group position={[0.34, 1.5, -1.02]}>
              <mesh material={mats.mirrorGlass} castShadow>
                <boxGeometry args={[0.72, 0.84, 0.02]} />
              </mesh>
              <mesh position={[0, 0, -0.014]} material={mats.warmLed}>
                <boxGeometry args={[0.77, 0.89, 0.008]} />
              </mesh>
            </group>

            {/* IP44 Electrical Outlet + Glowing Digital Floor Thermostat safely outside NEK 400 Zone 2 & below manifold cabinet! */}
            <mesh position={[0.94, 1.12, -1.03]} material={mats.trimWhite}>
              <boxGeometry args={[0.085, 0.085, 0.03]} />
            </mesh>
            <group position={[0.94, 1.38, -1.03]}>
              <mesh material={mats.windowFrame}>
                <boxGeometry args={[0.085, 0.085, 0.025]} />
              </mesh>
              <mesh position={[0, 0.006, 0.014]} material={mats.cyanLed}>
                <boxGeometry args={[0.056, 0.042, 0.004]} />
              </mesh>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 10 & OVERLAYS: Våtsoner, NEK 400 El-soner, Fall & Snusirkel  */}
      {/* ================================================================= */}

      {/* Overlay 1: BVN 41.201 Våtsone — ENTIRE bathroom floor + shower walls (+100 cm) + vanity 50 cm splash zone! */}
      {overlays.wetZones && (
        <group name="overlay-wet-zones">
          {/* Entire bathroom floor is ALWAYS BVN Våtsone */}
          <mesh position={[0, 0.052, 0]} geometry={slopedScreedGeom} material={BATH_MATS.overlayWet} />
          {/* Shower full wet walls + 100 cm extension */}
          <mesh position={[-0.6, 1.15, -1.02]} material={BATH_MATS.overlayWet}>
            <planeGeometry args={[1.15, 2.2]} />
          </mesh>
          <mesh position={[-1.02, 1.15, -0.58]} rotation={[0, Math.PI / 2, 0]} material={BATH_MATS.overlayWet}>
            <planeGeometry args={[1.15, 2.2]} />
          </mesh>
          {/* Vanity splash wet-zone (50 cm around basin, BVN 41.201!) */}
          <mesh position={[0.34, 0.72, -1.02]} material={BATH_MATS.overlayWet}>
            <planeGeometry args={[1.25, 1.35]} />
          </mesh>
          <Html position={[-0.62, 1.95, -1.0]} center zIndexRange={[11, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-400 bg-sky-950/90 px-2 py-0.5 text-[10px] font-bold text-sky-200 shadow">
              BVN 41.201 VÅTSONE: Hele gulvet + dusj + 50 cm servant
            </div>
          </Html>
        </group>
      )}

      {/* Overlay 2: NEK 400-7-701 Electrical Safety Zones (Zone 0: 0–10 cm IPX7, Zone 1: H=2,25 m IPX4, Zone 2: +60 cm) */}
      {overlays.elecZones && (
        <group name="overlay-nek400-elec-zones">
          {/* Zone 0: Wet shower floor trough (0–10 cm above finished floor, IPX7 / maks 12V SELV!) */}
          <mesh position={[-0.62, 0.125, -0.62]} material={BATH_MATS.overlayZone0}>
            <boxGeometry args={[0.94, 0.1, 0.94]} />
          </mesh>
          <Html position={[-0.62, 0.24, -0.22]} center zIndexRange={[11, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-rose-500 bg-rose-950/95 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-100 shadow">
              SONE 0 (0–10 cm): IPX7 · Maks 12V SELV
            </div>
          </Html>

          {/* Zone 1: Shower volume up to exact H = 2,25 m (NEK 400-7-701.32) */}
          <mesh position={[-0.62, 1.2, -0.62]} material={BATH_MATS.overlayZone1}>
            <boxGeometry args={[0.94, 2.25, 0.94]} />
          </mesh>
          <Html position={[-0.62, 2.28, -0.62]} center zIndexRange={[11, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-rose-400 bg-rose-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-200 shadow">
              SONE 1 (H = 2,25 m): Maks 12V / IPX4
            </div>
          </Html>

          {/* Zone 2: 60 cm safety buffer outside shower (H = 2,25 m) */}
          <mesh position={[-0.32, 1.2, -0.32]} material={BATH_MATS.overlayZone2}>
            <boxGeometry args={[1.54, 2.25, 1.54]} />
          </mesh>
          <Html position={[0.18, 1.85, 0.25]} center zIndexRange={[11, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-amber-400 bg-amber-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 shadow">
              SONE 2 (+60 cm): IP44 · Ingen 230V stikk!
            </div>
          </Html>
        </group>
      )}

      {/* Overlay 3: Fall 1:50 / 1:100 Arrows with 3D Arrowheads + Ø 1500 mm Wheelchair Turning Circle (§ 12-9) */}
      {(overlays.slopeAndCircle || currentStep === 10) && (
        <group name="overlay-slope-circle">
          {/* Slope arrows pointing cleanly into floor drain (-0.65, -0.65) */}
          <Line points={[[-0.15, 0.1, -0.15], [-0.54, 0.1, -0.54]]} color="#38bdf8" lineWidth={2.5} />
          <mesh position={[-0.54, 0.1, -0.54]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} geometry={SHARED_BATH_GEOMS.slopeArrowCone} material={BATH_MATS.slopeArrow} />
          <Line points={[[-0.15, 0.1, -0.65], [-0.51, 0.1, -0.65]]} color="#38bdf8" lineWidth={2.5} />
          <mesh position={[-0.51, 0.1, -0.65]} rotation={[0, 0, Math.PI / 2]} geometry={SHARED_BATH_GEOMS.slopeArrowCone} material={BATH_MATS.slopeArrow} />
          <Line points={[[-0.65, 0.1, -0.15], [-0.65, 0.1, -0.51]]} color="#38bdf8" lineWidth={2.5} />
          <mesh position={[-0.65, 0.1, -0.51]} rotation={[-Math.PI / 2, 0, 0]} geometry={SHARED_BATH_GEOMS.slopeArrowCone} material={BATH_MATS.slopeArrow} />
          <Html position={[-0.28, 0.14, -0.28]} center zIndexRange={[11, 0]}>
            <div className="pointer-events-none whitespace-nowrap rounded border border-sky-400 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
              Fall 1:50 → sluk
            </div>
          </Html>

          {/* Ø 1500 mm Wheelchair Turning Circle (TEK17 § 12-9) */}
          <group position={[0.3, 0.1, 0.3]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.tek17Circle}>
              <circleGeometry args={[0.75, 40]} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} material={BATH_MATS.ringGreen}>
              <ringGeometry args={[0.71, 0.76, 40]} />
            </mesh>
          </group>
        </group>
      )}

      {/* Interactive 3D Hotspots for active bathroom step */}
      {showHotspots &&
        hotspots.map((hs) => {
          const isSelected = activeHotspot?.id === hs.id;
          return (
            <Html key={hs.id} position={hs.position} center zIndexRange={[14, 0]}>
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
                  <span className="max-w-[190px] truncate whitespace-nowrap">{hs.label}</span>
                )}
              </button>
            </Html>
          );
        })}
    </group>
  );
});
