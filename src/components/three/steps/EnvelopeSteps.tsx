import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';
import { liveBuildSync } from '../constructionSync';

// Shared module-level GPU geometries for repeated roof/facade battens, gutter hooks, ladder rungs & window hardware
const SHARED_ENVELOPE_GEOMS = {
  gutterHook: new THREE.BoxGeometry(0.022, 0.09, 0.13),
  ladderRung: new THREE.BoxGeometry(0.42, 0.022, 0.025),
  battenFront: new THREE.BoxGeometry(0.048, 4.15, 0.023),
  battenSide: new THREE.BoxGeometry(0.023, 4.15, 0.048),
  roofBatten: new THREE.BoxGeometry(10.52, 0.036, 0.048),
  counterBatten: new THREE.BoxGeometry(0.048, 0.036, 5.18),
  tileCourse: new THREE.BoxGeometry(10.6, 0.034, 0.415),
  singleRoofTile: new THREE.BoxGeometry(0.514, 0.036, 0.395),
  ridgeCapTile: new THREE.CylinderGeometry(0.168, 0.174, 0.42, 12, 1, false, -Math.PI / 2, Math.PI),
  snowBracket: new THREE.BoxGeometry(0.025, 0.22, 0.06),
  downspoutClamp: new THREE.BoxGeometry(0.105, 0.032, 0.095),
  winShim: new THREE.BoxGeometry(0.075, 0.016, 0.12),
  winFrameScrew: new THREE.CylinderGeometry(0.008, 0.008, 0.09, 8),
  winHinge: new THREE.CylinderGeometry(0.007, 0.007, 0.068, 8),
  winHandle: new THREE.BoxGeometry(0.018, 0.095, 0.024),
  sillEndUpstand: new THREE.BoxGeometry(0.012, 0.036, 0.172),
  gableVentLouver: new THREE.BoxGeometry(0.014, 0.016, 0.2),
  wbSeamTapeFront: new THREE.BoxGeometry(0.06, 4.1, 0.004),
  wbSeamTapeSide: new THREE.BoxGeometry(0.004, 4.1, 0.06),
};
const LADDER_RUNG_INDICES = Array.from({ length: 12 }, (_, i) => i);

const ROOF_TILE_COLS = 20;

/**
 * Single-draw-call InstancedMesh laying 600 individual Norwegian concrete roof tiles (15 courses × 20 cols × 2 slopes)
 * strictly ONE-BY-ONE from right-to-left, eaves-to-ridge, with realistic hooking tilt as Lars (South) & Eirik (North) place each tile!
 */
const TileByTileRoof: React.FC<{
  battenOffsets: number[];
  roofLengthX: number;
  pitchRad: number;
  ridgeY: number;
  start: number;
  end: number;
  active: boolean;
  material: THREE.Material;
}> = ({ battenOffsets, roofLengthX, pitchRad, ridgeY, start, end, active, material }) => {
  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const wasActiveRef = useRef(true);
  const lastProgressRef = useRef(-1);

  const rows = battenOffsets.length;
  const perSide = rows * ROOF_TILE_COLS;
  const totalInstances = perSide * 2;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colStep = roofLengthX / ROOF_TILE_COLS;
  const startX = roofLengthX / 2 - colStep / 2;

  const writeAllSeated = () => {
    const inst = meshRef.current;
    if (!inst) return;
    let id = 0;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const side = sIdx === 0 ? 1 : -1;
      for (let r = 0; r < rows; r++) {
        const dist = battenOffsets[r];
        const z = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.218);
        const y = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.218;
        for (let c = 0; c < ROOF_TILE_COLS; c++) {
          const x = startX - c * colStep;
          dummy.position.set(x, y, z);
          dummy.rotation.set(side * (pitchRad - 0.055), 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          inst.setMatrixAt(id++, dummy.matrix);
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => {
    writeAllSeated();
  }, [battenOffsets, roofLengthX, pitchRad, ridgeY]);

  useFrame(() => {
    const inst = meshRef.current;
    if (!inst) return;

    if (!active) {
      if (wasActiveRef.current) {
        writeAllSeated();
        wasActiveRef.current = false;
        lastProgressRef.current = -1;
      }
      return;
    }

    wasActiveRef.current = true;
    const p = liveBuildSync.stepProgress;
    if (p === lastProgressRef.current) return;
    lastProgressRef.current = p;

    const uGlobal = THREE.MathUtils.clamp((p - start) / Math.max(0.001, end - start), 0, 1);
    const exactTile = uGlobal * perSide;
    const activeIdx = Math.floor(exactTile);
    const activeFrac = exactTile - activeIdx;
    const ease = 1 - Math.pow(1 - activeFrac, 3);

    let id = 0;
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const side = sIdx === 0 ? 1 : -1;
      const nY = Math.cos(pitchRad);
      const nZ = side * Math.sin(pitchRad);
      for (let r = 0; r < rows; r++) {
        const dist = battenOffsets[r];
        const baseZ = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.218);
        const baseY = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.218;
        for (let c = 0; c < ROOF_TILE_COLS; c++) {
          const tileOrd = r * ROOF_TILE_COLS + c;
          if (tileOrd < activeIdx || uGlobal >= 1) {
            const x = startX - c * colStep;
            dummy.position.set(x, baseY, baseZ);
            dummy.rotation.set(side * (pitchRad - 0.055), 0, 0);
            dummy.scale.set(1, 1, 1);
          } else if (tileOrd === activeIdx && p > start) {
            // Active tile being hooked over the 36×48 batten by the roofer!
            const x = startX - c * colStep;
            const lift = (1 - ease) * 0.24;
            const hookTilt = (1 - ease) * 0.22 * side;
            dummy.position.set(x, baseY + nY * lift, baseZ + nZ * lift);
            dummy.rotation.set(side * (pitchRad - 0.055) - hookTilt, 0, 0);
            dummy.scale.set(1, 1, 1);
          } else {
            dummy.position.set(0, -50, 0);
            dummy.scale.set(0, 0, 0);
          }
          dummy.updateMatrix();
          inst.setMatrixAt(id++, dummy.matrix);
        }
      }
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[SHARED_ENVELOPE_GEOMS.singleRoofTile, material, totalInstances]}
      castShadow
      receiveShadow
      frustumCulled={false}
    />
  );
};

interface Props {
  step: number;
  mats: HouseMaterialBank;
  layers: LayerVisibility;
  highlightNewOnly: boolean;
  workersEnabled?: boolean;
}

function createGableWallShape(halfW: number, baseH: number, peakH: number, hasWin = true): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-halfW, 0);
  s.lineTo(halfW, 0);
  s.lineTo(halfW, baseH);
  s.lineTo(0, peakH);
  s.lineTo(-halfW, baseH);
  s.closePath();

  if (hasWin) {
    const hole2 = new THREE.Path();
    hole2.moveTo(-0.56, 3.48);
    hole2.lineTo(0.56, 3.48);
    hole2.lineTo(0.56, 4.7);
    hole2.lineTo(-0.56, 4.7);
    hole2.closePath();
    s.holes.push(hole2);
  }
  return s;
}

function createFacadeShape(
  width: number,
  height: number,
  cutouts: { x1: number; x2: number; y1: number; y2: number }[]
): THREE.Shape {
  const hw = width / 2;
  const s = new THREE.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, height);
  s.lineTo(-hw, height);
  s.closePath();

  cutouts.forEach((c) => {
    const h = new THREE.Path();
    h.moveTo(c.x1, c.y1);
    h.lineTo(c.x2, c.y1);
    h.lineTo(c.x2, c.y2);
    h.lineTo(c.x1, c.y2);
    h.closePath();
    s.holes.push(h);
  });
  return s;
}

const Tek17Window: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  mats: HouseMaterialBank;
  animWindow: boolean;
  frameStart: number;
  frameEnd: number;
  sealStart: number;
  sealEnd: number;
  trimStart: number;
  trimEnd: number;
}> = ({
  position,
  rotationY = 0,
  width,
  height,
  mats,
  animWindow,
  frameStart,
  frameEnd,
  sealStart,
  sealEnd,
  trimStart,
  trimEnd,
}) => {
  const frameT = 0.064;
  const sashT = 0.034;
  const depth = 0.14;
  const shimOffsetX = Math.max(0.16, width / 2 - 0.14);
  const screwY = Math.max(0.2, height / 2 - 0.22);

  const frameSpan = Math.max(0.01, frameEnd - frameStart);
  const tShimsEnd = frameStart + frameSpan * 0.18;
  const tFrameEnd = frameStart + frameSpan * 0.45;
  const sealSpan = Math.max(0.01, sealEnd - sealStart);
  const tSealWoolEnd = sealStart + sealSpan * 0.34;
  const tSealWindEnd = sealStart + sealSpan * 0.67;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* 11.1A Load-Bearing Support Shims (Bæreklosser, 2 stk) seated on lower rough sill BEFORE frame drops! */}
      {[-shimOffsetX, shimOffsetX].map((sx, si) => (
        <BuildPieceSequence
          key={`shim-${si}`}
          start={frameStart}
          end={tShimsEnd}
          index={si}
          total={2}
          active={animWindow}
          dropY={0.04}
        >
          <mesh position={[sx, -height / 2 - 0.008, 0]} geometry={SHARED_ENVELOPE_GEOMS.winShim} material={mats.windowFrame} />
        </BuildPieceSequence>
      ))}

      {/* 11.1B Outer Frame (Karm) + Recessed Opening Sash (Ramme) + Hinges + 3-Pane Glass + Handle */}
      <WorkerBuiltElement start={tShimsEnd} end={tFrameEnd} active={animWindow} seatOffset={[0, 0.06, 0.1]}>
        <mesh position={[0, height / 2 - frameT / 2, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[width, frameT, depth]} />
        </mesh>
        {/* Integrated aluminum upper frame trickle vent (spalteventil) */}
        <mesh position={[0, height / 2 - frameT / 2, depth / 2 + 0.008]} material={mats.galvanizedSteel}>
          <boxGeometry args={[Math.min(0.42, width * 0.45), 0.018, 0.016]} />
        </mesh>
        <mesh position={[0, -height / 2 + frameT / 2, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[width, frameT, depth]} />
        </mesh>
        <mesh position={[-width / 2 + frameT / 2, 0, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[frameT, height, depth]} />
        </mesh>
        <mesh position={[width / 2 - frameT / 2, 0, 0]} material={mats.windowFrame} castShadow>
          <boxGeometry args={[frameT, height, depth]} />
        </mesh>
        {/* Inner beveled sash profile (Vindusramme) giving realistic 2-step Norwegian NorDan/Natre frame depth */}
        <mesh position={[0, height / 2 - frameT - sashT / 2, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[width - frameT * 2, sashT, 0.088]} />
        </mesh>
        <mesh position={[0, -height / 2 + frameT + sashT / 2, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[width - frameT * 2, sashT, 0.088]} />
        </mesh>
        <mesh position={[-width / 2 + frameT + sashT / 2, 0, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[sashT, height - frameT * 2, 0.088]} />
        </mesh>
        <mesh position={[width / 2 - frameT - sashT / 2, 0, -0.01]} material={mats.windowFrame}>
          <boxGeometry args={[sashT, height - frameT * 2, 0.088]} />
        </mesh>
        {/* Brushed steel exterior/interior sash hinges on left jamb */}
        {[-screwY * 0.85, screwY * 0.85].map((hy, hi) => (
          <mesh
            key={`wh-${hi}`}
            position={[-width / 2 + frameT + 0.008, hy, -0.056]}
            geometry={SHARED_ENVELOPE_GEOMS.winHinge}
            material={mats.boltSteel}
          />
        ))}
        {width >= 1.2 && (
          <mesh position={[0, 0, 0]} material={mats.windowFrame}>
            <boxGeometry args={[0.045, height - frameT * 2, depth * 0.85]} />
          </mesh>
        )}
        {/* 3-pane low-E argon glass unit (U ≤ 0,80 W/m²K) */}
        <mesh position={[0, 0, 0]} material={mats.windowGlass}>
          <boxGeometry args={[width - (frameT + sashT) * 2, height - (frameT + sashT) * 2, 0.044]} />
        </mesh>
        {/* Metallic Interior Window Latch/Handle (Vrider) */}
        <mesh
          position={[width >= 1.2 ? -0.05 : width / 2 - frameT - sashT * 0.5, -0.06, -0.065]}
          geometry={SHARED_ENVELOPE_GEOMS.winHandle}
          material={mats.boltSteel}
        />
        {/* TEK17 § 12-17 Child-Safety Window Catch / Limiter (Barnesikring m/to-håndsutløsning) on 2nd-floor windows with sill < 0,80 m */}
        {position[1] > 3.0 && (
          <mesh position={[0, -height / 2 + frameT + 0.022, -0.062]} material={mats.boltSteel}>
            <boxGeometry args={[0.072, 0.024, 0.022]} />
          </mesh>
        )}
      </WorkerBuiltElement>

      {/* 11.1C 4 Adjustable 7,5×112 mm Frame Screws (Karmskruer m/hylse) driven SCREW-BY-SCREW with spinning rotation! */}
      {[
        [-1, -screwY],
        [-1, screwY],
        [1, -screwY],
        [1, screwY],
      ].map(([sx, sy], si) => (
        <BuildPieceSequence
          key={`ks-${si}`}
          start={tFrameEnd}
          end={frameEnd}
          index={si}
          total={4}
          active={animWindow}
          dropY={0.03}
          spinY
          pivot={[sx * (width / 2 - 0.01), sy, -0.01]}
        >
          <mesh
            position={[sx * (width / 2 - 0.01), sy, -0.01]}
            rotation={[0, 0, Math.PI / 2]}
            geometry={SHARED_ENVELOPE_GEOMS.winFrameScrew}
            material={mats.boltSteel}
          />
        </BuildPieceSequence>
      ))}

      {/* 11.2 3-Stage Perimeter Seal (Byggforsk 523.701): (a) Yellow Mineral Wool -> (b) Green Exterior Wind Tape -> (c) Blue Interior Vapor Tape! */}
      {/* (a) 4 sides of yellow mineral wool insulation packed into 15 mm perimeter joint (Dytteull) */}
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={0} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, height / 2 + 0.008, 0]} material={mats.insulation}>
          <boxGeometry args={[width + 0.028, 0.016, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={1} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, -height / 2 - 0.008, 0]} material={mats.insulation}>
          <boxGeometry args={[width + 0.028, 0.016, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={2} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[-width / 2 - 0.008, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.016, height + 0.02, 0.11]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={sealStart} end={tSealWoolEnd} index={3} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[width / 2 + 0.008, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.016, height + 0.02, 0.11]} />
        </mesh>
      </BuildPieceSequence>

      {/* (b) Exterior green wind-barrier tape sealing all 4 sides of frame to GU-X wind barrier (incl. bottom sill-pan tape, Byggforsk 523.701!) */}
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={0} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, -height / 2 - 0.018, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[width + 0.07, 0.042, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={1} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[-width / 2 - 0.018, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.042, height + 0.05, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={2} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[width / 2 + 0.018, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.042, height + 0.05, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWoolEnd} end={tSealWindEnd} index={3} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, height / 2 + 0.018, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[width + 0.07, 0.042, 0.004]} />
        </mesh>
      </BuildPieceSequence>

      {/* (c) Interior blue vapor-barrier tape sealing all 4 sides on warm side of frame (incl. critical top header, Byggforsk 523.701!) */}
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={0} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, -height / 2 - 0.016, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[width + 0.06, 0.036, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={1} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[-width / 2 - 0.016, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.036, height + 0.04, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={2} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[width / 2 + 0.016, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.036, height + 0.04, 0.004]} />
        </mesh>
      </BuildPieceSequence>
      <BuildPieceSequence start={tSealWindEnd} end={sealEnd} index={3} total={4} active={animWindow} dropY={0.03}>
        <mesh position={[0, height / 2 + 0.016, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[width + 0.06, 0.036, 0.004]} />
        </mesh>
      </BuildPieceSequence>

      {/* 11.4 Installed STRICTLY AFTER 3-stage seal: 5 sequential trim & flashing pieces! */}
      {/* (a) 15° Sloped Aluminum Sill Flashing (Vannbrettbeslag) with front drip lip & left/right end upstands */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={0} total={5} active={animWindow} dropY={0.05}>
        <group position={[0, -height / 2 - 0.018, 0.115]}>
          <mesh rotation={[0.26, 0, 0]} material={mats.roofMetal} castShadow>
            <boxGeometry args={[width + 0.18, 0.014, 0.172]} />
          </mesh>
          {/* Front vertical drip lip (dryppnese) shedding rainwater clear of cladding */}
          <mesh position={[0, -0.034, 0.082]} material={mats.roofMetal}>
            <boxGeometry args={[width + 0.18, 0.028, 0.012]} />
          </mesh>
          {/* Left & Right End Upstands (Endeoppbrett) blocking wind-driven rain behind trim casings */}
          <mesh
            position={[-(width + 0.168) / 2, 0.018, 0]}
            rotation={[0.26, 0, 0]}
            geometry={SHARED_ENVELOPE_GEOMS.sillEndUpstand}
            material={mats.roofMetal}
          />
          <mesh
            position={[(width + 0.168) / 2, 0.018, 0]}
            rotation={[0.26, 0, 0]}
            geometry={SHARED_ENVELOPE_GEOMS.sillEndUpstand}
            material={mats.roofMetal}
          />
        </group>
      </BuildPieceSequence>
      {/* (b) Left Exterior White Casing */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={1} total={5} active={animWindow} dropY={0.05}>
        <mesh position={[-width / 2 - 0.048, 0.008, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, height, 0.028]} />
        </mesh>
      </BuildPieceSequence>
      {/* (c) Right Exterior White Casing */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={2} total={5} active={animWindow} dropY={0.05}>
        <mesh position={[width / 2 + 0.048, 0.008, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, height, 0.028]} />
        </mesh>
      </BuildPieceSequence>
      {/* (d) Top Exterior White Casing + Dark Aluminum Head Drip Flashing (Overbeslag / Z-beslag) */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={3} total={5} active={animWindow} dropY={0.05}>
        <mesh position={[0, height / 2 + 0.048, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[width + 0.2, 0.095, 0.028]} />
        </mesh>
        <mesh position={[0, height / 2 + 0.102, 0.112]} rotation={[0.2, 0, 0]} material={mats.roofMetal} castShadow>
          <boxGeometry args={[width + 0.22, 0.012, 0.098]} />
        </mesh>
      </BuildPieceSequence>
      {/* (e) Interior White Window Sill Ledge (Innvendig vindusbrett / utforing) */}
      <BuildPieceSequence start={trimStart} end={trimEnd} index={4} total={5} active={animWindow} dropY={0.04}>
        <mesh position={[0, -height / 2 + 0.01, -0.09]} material={mats.trimWhite}>
          <boxGeometry args={[width + 0.06, 0.024, 0.14]} />
        </mesh>
      </BuildPieceSequence>
    </group>
  );
};

export const EnvelopeSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
  const halfSpan = 3.9;
  const overhangZ = 0.58;
  const totalRun = halfSpan + overhangZ;
  const pitchRad = (34 * Math.PI) / 180;
  const ridgeRise = halfSpan * Math.tan(pitchRad);
  const eavesY = 4.22;
  const ridgeY = eavesY + ridgeRise;
  const rafterLen = totalRun / Math.cos(pitchRad);
  const roofLengthX = 10.6;

  const getSlopePos = (side: 1 | -1, normalOffset: number): [number, number, number] => {
    const midZ = side * (totalRun / 2);
    const midY = ridgeY - (totalRun / 2) * Math.tan(pitchRad);
    const ny = Math.cos(pitchRad) * normalOffset;
    const nz = side * Math.sin(pitchRad) * normalOffset;
    return [0, midY + ny, midZ + nz];
  };

  const wallGeoms = useMemo(() => {
    const frontShape = createFacadeShape(9.64, 4.22, [
      { x1: -1.7, x2: -0.7, y1: 0.02, y2: 2.1 },
      { x1: 0.9, x2: 2.3, y1: 0.85, y2: 2.1 },
      { x1: 2.7, x2: 4.1, y1: 0.85, y2: 2.1 },
    ]);
    const backShape = createFacadeShape(9.64, 4.22, [
      { x1: 1.2, x2: 2.8, y1: 1.0, y2: 2.1 },
      { x1: -3.5, x2: -2.7, y1: 1.3, y2: 2.1 },
    ]);
    const eastShape = createGableWallShape(3.92, 4.22, 6.84, true);
    const eastWin1 = new THREE.Path();
    eastWin1.moveTo(-0.8, 0.85);
    eastWin1.lineTo(0.8, 0.85);
    eastWin1.lineTo(0.8, 2.1);
    eastWin1.lineTo(-0.8, 2.1);
    eastWin1.closePath();
    eastShape.holes.push(eastWin1);
    const westShape = createGableWallShape(3.92, 4.22, 6.84, true);

    const wbOpts = { depth: 0.012, bevelEnabled: false };
    const cladOpts = { depth: 0.024, bevelEnabled: false };

    return {
      frontWB: new THREE.ExtrudeGeometry(frontShape, wbOpts),
      backWB: new THREE.ExtrudeGeometry(backShape, wbOpts),
      eastWB: new THREE.ExtrudeGeometry(eastShape, wbOpts),
      westWB: new THREE.ExtrudeGeometry(westShape, wbOpts),
      frontClad: new THREE.ExtrudeGeometry(frontShape, cladOpts),
      backClad: new THREE.ExtrudeGeometry(backShape, cladOpts),
      eastClad: new THREE.ExtrudeGeometry(eastShape, cladOpts),
      westClad: new THREE.ExtrudeGeometry(westShape, cladOpts),
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(wallGeoms).forEach((g) => g.dispose());
    };
  }, [wallGeoms]);

  // 15 Horizontal roof battens & overlapping concrete tile courses ordered from eaves UP to ridge (exact cc 355 mm Norwegian gauge!)
  const battenOffsets = useMemo(() => {
    const arr: number[] = [];
    const count = 15;
    const startD = rafterLen - 0.21;
    const endD = 0.21;
    for (let i = 0; i < count; i++) {
      arr.push(startD - (i / (count - 1)) * (startD - endD));
    }
    return arr;
  }, [rafterLen]);

  // 17 counter-batten X positions aligned 1:1 over every W-truss rafter (cc 600 mm!)
  const counterBattenXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.8; x <= 4.81; x += 0.6) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

  // 26 segmented concrete ridge cap tiles (mønepanner cc 410 mm) overlapping along the 10.6 m ridge
  const ridgeCapXs = useMemo(() => {
    const arr: number[] = [];
    const count = 26;
    for (let i = 0; i < count; i++) {
      arr.push(-5.12 + (i / (count - 1)) * 10.24);
    }
    return arr;
  }, []);

  const eavesTipY = ridgeY - totalRun * Math.tan(pitchRad);

  const anim9 = workersEnabled && step === 9;
  const anim10 = workersEnabled && step === 10;
  const anim11 = workersEnabled && step === 11;

  const windowSpecs = useMemo<
    {
      pos: [number, number, number];
      rotY?: number;
      w: number;
      h: number;
      frameStart: number;
      frameEnd: number;
      sealStart: number;
      sealEnd: number;
      trimStart: number;
      trimEnd: number;
      seatOffset: [number, number, number];
    }[]
  >(
    () => [
      { pos: [1.6, 1.475, 3.88], w: 1.4, h: 1.25, frameStart: 0.0, frameEnd: 0.147, sealStart: 0.44, sealEnd: 0.54, trimStart: 0.8, trimEnd: 0.87, seatOffset: [0, 0.06, 0.1] },
      { pos: [3.4, 1.475, 3.88], w: 1.4, h: 1.25, frameStart: 0.147, frameEnd: 0.293, sealStart: 0.54, sealEnd: 0.64, trimStart: 0.87, trimEnd: 0.94, seatOffset: [0, 0.06, 0.1] },
      { pos: [4.78, 1.475, 0], rotY: Math.PI / 2, w: 1.6, h: 1.25, frameStart: 0.293, frameEnd: 0.44, sealStart: 0.54, sealEnd: 0.64, trimStart: 0.94, trimEnd: 1.0, seatOffset: [0.1, 0.06, 0] },
      { pos: [4.78, 4.09, 0], rotY: Math.PI / 2, w: 1.12, h: 1.22, frameStart: 0.0, frameEnd: 0.22, sealStart: 0.62, sealEnd: 0.8, trimStart: 0.8, trimEnd: 0.9, seatOffset: [-0.09, 0.06, 0] },
      { pos: [2.0, 1.55, -3.88], rotY: Math.PI, w: 1.6, h: 1.1, frameStart: 0.0, frameEnd: 0.22, sealStart: 0.44, sealEnd: 0.54, trimStart: 0.8, trimEnd: 0.9, seatOffset: [0, 0.06, -0.1] },
      { pos: [-3.1, 1.7, -3.88], rotY: Math.PI, w: 0.8, h: 0.8, frameStart: 0.22, frameEnd: 0.44, sealStart: 0.44, sealEnd: 0.54, trimStart: 0.8, trimEnd: 0.9, seatOffset: [0, 0.06, -0.1] },
      { pos: [-4.78, 4.09, 0], rotY: -Math.PI / 2, w: 1.12, h: 1.22, frameStart: 0.22, frameEnd: 0.44, sealStart: 0.44, sealEnd: 0.62, trimStart: 0.9, trimEnd: 1.0, seatOffset: [0.09, 0.06, 0] },
    ],
    []
  );

  return (
    <group name="envelope-phase">
      {/* ================================================================= */}
      {/* STEG 9: Undertak -> Sløyfer & Lekter -> Takstein -> Snøfangere    */}
      {/* ================================================================= */}
      {step >= 9 && layers.roof && (
        <StepGroup stepId={9} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-9-roofing">
            {/* 9.1 Diffusjonsåpent forenklet undertak laid in 3 overlapping courses from eaves UP to ridge (0.00..0.08) + 4 green seam tapes one-by-one (0.08..0.14) */}
            {([1, -1] as const).map((side, sideIdx) =>
              [
                { dStart: 3.34, dEnd: rafterLen, nOff: 0.109 },
                { dStart: 1.54, dEnd: 3.46, nOff: 0.111 },
                { dStart: 0, dEnd: 1.66, nOff: 0.113 },
              ].map((course, ci) => {
                const cLen = course.dEnd - course.dStart;
                const midD = (course.dStart + course.dEnd) / 2;
                const cz = side * (midD * Math.cos(pitchRad) + Math.sin(pitchRad) * course.nOff);
                const cy = ridgeY - midD * Math.sin(pitchRad) + Math.cos(pitchRad) * course.nOff;
                return (
                  <BuildPieceSequence
                    key={`ut-${side}-${ci}`}
                    start={0.0}
                    end={0.08}
                    index={sideIdx * 3 + ci}
                    total={6}
                    active={anim9}
                    dropY={0.05}
                  >
                    <mesh position={[0, cy, cz]} rotation={[side * pitchRad, 0, 0]} material={mats.underlayment}>
                      <boxGeometry args={[roofLengthX, 0.008, cLen]} />
                    </mesh>
                  </BuildPieceSequence>
                );
              })
            )}
            {([1, -1] as const).map((side, sideIdx) =>
              [3.4, 1.6].map((td, ti) => {
                const tz = side * (td * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.116);
                const ty = ridgeY - td * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.116;
                return (
                  <BuildPieceSequence
                    key={`utape-${side}-${ti}`}
                    start={0.08}
                    end={0.14}
                    index={sideIdx * 2 + ti}
                    total={4}
                    active={anim9}
                    dropY={0.04}
                  >
                    <mesh position={[0, ty, tz]} rotation={[side * pitchRad, 0, 0]} material={mats.tapeGreen}>
                      <boxGeometry args={[roofLengthX, 0.004, 0.055]} />
                    </mesh>
                  </BuildPieceSequence>
                );
              })
            )}

            {/* 9.2 Sløyfer 36×48 nailed piece-by-piece (0.14..0.24), Forkantbord/Takfotbeslag/Fuglebånd (0.14..0.26) & Mønelekt (0.30..0.36) */}
            {counterBattenXs.map((rx, idx) => (
              <BuildPieceSequence
                key={`sl-seq-${rx}`}
                start={0.14}
                end={0.24}
                index={idx}
                total={counterBattenXs.length}
                active={anim9}
                dropY={0.1}
              >
                {([1, -1] as const).map((side) => {
                  const p = getSlopePos(side, 0.135);
                  return (
                    <mesh
                      key={`sl-${side}-${rx}`}
                      position={[rx, p[1], p[2]]}
                      rotation={[side * pitchRad, 0, 0]}
                      geometry={SHARED_ENVELOPE_GEOMS.counterBatten}
                      material={mats.spruceWood}
                    />
                  );
                })}
              </BuildPieceSequence>
            ))}
            <WorkerBuiltElement start={0.14} end={0.26} active={anim9} seatOffset={[0, 0.08, 0]}>
              {([1, -1] as const).map((side) => (
                <group key={`eaves-trim-${side}`}>
                  <mesh position={[0, eavesTipY - 0.01, side * (totalRun + 0.03)]} material={mats.trimWhite} castShadow>
                    <boxGeometry args={[roofLengthX + 0.04, 0.3, 0.03]} />
                  </mesh>
                  <mesh position={[0, eavesTipY + 0.115, side * (totalRun + 0.055)]} rotation={[side * 0.58, 0, 0]} material={mats.roofMetal}>
                    <boxGeometry args={[roofLengthX + 0.04, 0.022, 0.16]} />
                  </mesh>
                  <mesh position={[0, eavesTipY + 0.165, side * (totalRun - 0.02)]} rotation={[side * pitchRad, 0, 0]} material={mats.windowFrame}>
                    <boxGeometry args={[roofLengthX, 0.042, 0.018]} />
                  </mesh>
                  {/* Ventilated Eaves Soffit Box (Spalteventilert takfotkasse med 25 mm insektnettsikret luftespalte, Byggforsk 525.106!) */}
                  <mesh position={[0, eavesTipY - 0.15, side * (halfSpan + 0.15)]} material={mats.trimWhite} receiveShadow>
                    <boxGeometry args={[roofLengthX + 0.02, 0.028, 0.28]} />
                  </mesh>
                  <mesh position={[0, eavesTipY - 0.146, side * (halfSpan + 0.32)]} material={mats.windowFrame}>
                    <boxGeometry args={[roofLengthX, 0.012, 0.045]} />
                  </mesh>
                  <mesh position={[0, eavesTipY - 0.15, side * (halfSpan + 0.48)]} material={mats.trimWhite} receiveShadow>
                    <boxGeometry args={[roofLengthX + 0.02, 0.028, 0.26]} />
                  </mesh>
                </group>
              ))}
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.3} end={0.36} active={anim9} seatOffset={[0, 0.09, 0]}>
              <mesh position={[0, ridgeY + 0.18, 0]} material={mats.spruceWood}>
                <boxGeometry args={[roofLengthX, 0.048, 0.055]} />
              </mesh>
            </WorkerBuiltElement>

            {battenOffsets.map((dist, idx) => (
              <BuildPieceSequence
                key={`tl-row-${idx}`}
                start={0.22}
                end={0.36}
                index={idx}
                total={battenOffsets.length}
                active={anim9}
                dropY={0.1}
              >
                {([1, -1] as const).map((side) => {
                  const z = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.17);
                  const y = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.17;
                  return (
                    <mesh
                      key={`tl-${side}-${idx}`}
                      position={[0, y, z]}
                      rotation={[side * pitchRad, 0, 0]}
                      geometry={SHARED_ENVELOPE_GEOMS.roofBatten}
                      material={mats.spruceWood}
                    />
                  );
                })}
              </BuildPieceSequence>
            ))}

            {/* 9.3A Individual Concrete Roof Tiles laid SLOWLY ONE-BY-ONE (right-to-left, eaves-to-ridge) directly by Lars (South) & Eirik (North)! */}
            <TileByTileRoof
              battenOffsets={battenOffsets}
              roofLengthX={roofLengthX}
              pitchRad={pitchRad}
              ridgeY={ridgeY}
              start={0.36}
              end={0.78}
              active={anim9}
              material={mats.roofTile}
            />

            {/* 9.3B Rain Gutters & Hoppers mounted sequentially after eaves tiles (0.78..0.86) */}
            {([1, -1] as const).map((side, sideIdx) =>
              [-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8].map((hx, hi) => (
                <BuildPieceSequence
                  key={`gh-${side}-${hx}`}
                  start={0.78}
                  end={0.82}
                  index={sideIdx * 9 + hi}
                  total={18}
                  active={anim9}
                  dropY={0.06}
                >
                  <mesh
                    position={[hx, eavesTipY + 0.03, side * (totalRun + 0.095)]}
                    geometry={SHARED_ENVELOPE_GEOMS.gutterHook}
                    material={mats.roofMetal}
                  />
                </BuildPieceSequence>
              ))
            )}
            {([1, -1] as const).map((side, sideIdx) => (
              <BuildPieceSequence
                key={`gut-${side}`}
                start={0.82}
                end={0.85}
                index={sideIdx}
                total={2}
                active={anim9}
                dropY={0.08}
              >
                <group>
                  <mesh position={[0, eavesTipY + 0.02, side * (totalRun + 0.1)]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal} castShadow>
                    <cylinderGeometry args={[0.065, 0.065, roofLengthX + 0.1, 12, 1, false, 0, Math.PI]} />
                  </mesh>
                  {[-roofLengthX / 2 - 0.05, roofLengthX / 2 + 0.05].map((ex, ei) => (
                    <mesh key={`gec-${side}-${ei}`} position={[ex, eavesTipY + 0.02, side * (totalRun + 0.1)]} material={mats.roofMetal}>
                      <boxGeometry args={[0.015, 0.075, 0.13]} />
                    </mesh>
                  ))}
                </group>
              </BuildPieceSequence>
            ))}
            {[
              { x: 4.92, side: 1 as const },
              { x: -4.92, side: -1 as const },
            ].map((d, idx) => (
              <BuildPieceSequence
                key={`hopper-${idx}`}
                start={0.84}
                end={0.86}
                index={idx}
                total={2}
                active={anim9}
                dropY={0.06}
              >
                <mesh position={[d.x, eavesTipY - 0.03, d.side * (totalRun + 0.1)]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.065, 0.044, 0.14, 12]} />
                </mesh>
              </BuildPieceSequence>
            ))}

            {/* 9.3C Ridge Roll + 26 Ridge Cap Tiles tile-by-tile (0.78..0.84) + Roof Vent Cowls & 4 Bargeboards sequentially (0.84..0.88) */}
            <WorkerBuiltElement start={0.78} end={0.8} active={anim9} unrollAxis="x" origin={[-roofLengthX / 2 - 0.01, ridgeY + 0.215, 0]}>
              <mesh position={[0, ridgeY + 0.215, 0]} material={mats.roofMetal}>
                <boxGeometry args={[roofLengthX + 0.02, 0.03, 0.28]} />
              </mesh>
            </WorkerBuiltElement>
            {ridgeCapXs.map((rx, ri) => (
              <BuildPieceSequence
                key={`rcap-${ri}`}
                start={0.79}
                end={0.85}
                index={ri}
                total={ridgeCapXs.length}
                active={anim9}
                dropY={0.06}
              >
                <mesh
                  position={[rx, ridgeY + 0.175 + (ri % 2) * 0.005, 0]}
                  rotation={[0, 0, Math.PI / 2]}
                  geometry={SHARED_ENVELOPE_GEOMS.ridgeCapTile}
                  material={mats.roofTile}
                  castShadow
                />
              </BuildPieceSequence>
            ))}
            {[-roofLengthX / 2, roofLengthX / 2].map((ax, ai) => (
              <BuildPieceSequence key={`apex-${ai}`} start={0.845} end={0.86} index={ai} total={2} active={anim9} dropY={0.06}>
                <mesh position={[ax, ridgeY + 0.24, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.24, 0.36]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.84} end={0.88} index={0} total={8} active={anim9} dropY={0.08}>
              <group position={[-1.1, ridgeY - 1.65 * Math.tan(pitchRad) + 0.16, -1.65]}>
                <mesh rotation={[-pitchRad, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.42, 0.025, 0.48]} />
                </mesh>
                <mesh position={[0, 0.34, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.11, 0.125, 0.62, 14]} />
                </mesh>
                <mesh position={[0, 0.68, 0]} material={mats.roofMetal} castShadow>
                  <coneGeometry args={[0.22, 0.16, 14]} />
                </mesh>
                <mesh position={[0, 0.34, 0.36]} rotation={[-pitchRad, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.18, 0.035]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Insulated Ø110 Radon Exhaust Roof Stack & Rain Cowl (Radonhatt + snøbryter, Byggforsk 520.706 / TEK17 § 13-5) aligned directly over Step 2 radon riser at X = -0.85, Z = -3.15! */}
            <BuildPieceSequence start={0.84} end={0.88} index={1} total={8} active={anim9} dropY={0.08}>
              <group name="radon-roof-cowl" position={[-0.85, ridgeY - 3.15 * Math.tan(pitchRad) + 0.18, -3.15]}>
                <mesh rotation={[-pitchRad, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.36, 0.025, 0.42]} />
                </mesh>
                <mesh position={[0, 0.28, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.075, 0.085, 0.52, 14]} />
                </mesh>
                <mesh position={[0, 0.56, 0]} material={mats.roofMetal} castShadow>
                  <coneGeometry args={[0.16, 0.12, 14]} />
                </mesh>
                {/* Uphill snow-guard hood protecting radon roof stack from sliding North-slope snow */}
                <mesh position={[0, 0.24, 0.32]} rotation={[-pitchRad, 0, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.32, 0.15, 0.03]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.84} end={0.88} index={2} total={8} active={anim9} dropY={0.08}>
              <group position={[-2.9, ridgeY - 2.55 * Math.tan(pitchRad) + 0.22, 2.55]}>
                <mesh rotation={[pitchRad, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[0.38, 0.025, 0.44]} />
                </mesh>
                <mesh position={[0, 0.34, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.085, 0.095, 0.6, 14]} />
                </mesh>
                <mesh position={[0, 0.66, 0]} material={mats.roofMetal} castShadow>
                  <coneGeometry args={[0.18, 0.13, 14]} />
                </mesh>
                {/* Uphill V-shaped steel snow splitter (Snøbryter) protecting South roof soil-stack vent hood from sliding snow (Byggforsk 544.103!) */}
                <mesh position={[-0.12, 0.34, -0.36]} rotation={[pitchRad, 0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.16, 0.028]} />
                </mesh>
                <mesh position={[0.12, 0.34, -0.36]} rotation={[pitchRad, -0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.28, 0.16, 0.028]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Uphill V-Shaped Steel Snow Splitter (Snøbryter foran pipe, Byggforsk 544.103 / 552.135) protecting chimney flashing from North-slope snow loads */}
            <BuildPieceSequence start={0.84} end={0.88} index={3} total={8} active={anim9} dropY={0.08}>
              <group name="chimney-snow-splitter" position={[1.2, ridgeY - 0.24 * Math.tan(pitchRad) + 0.24, -0.24]}>
                <mesh position={[-0.16, 0.06, 0]} rotation={[-pitchRad, -0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.19, 0.03]} />
                </mesh>
                <mesh position={[0.16, 0.06, 0]} rotation={[-pitchRad, 0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.19, 0.03]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {[-roofLengthX / 2, roofLengthX / 2].map((vx, vxi) =>
              ([1, -1] as const).map((side, si) => {
                const p = getSlopePos(side, 0.085);
                const outerP = getSlopePos(side, 0.145);
                const capP = getSlopePos(side, 0.275);
                // Lower painted white gable soffit cleanly to -0.132 so 48×198 fly-rafters (-0.119) & 48×148 outriggers NEVER bleed through underside (Byggforsk 525.106!)
                const soffitP = getSlopePos(side, -0.132);
                const soffitX = vx - Math.sign(vx) * 0.23;
                const outX = vx + Math.sign(vx) * 0.032;
                return (
                  <BuildPieceSequence
                    key={`vindski-${vx}-${side}`}
                    start={0.84}
                    end={0.88}
                    index={4 + vxi * 2 + si}
                    total={8}
                    active={anim9}
                    dropY={0.08}
                  >
                    <mesh position={[vx, p[1], p[2]]} rotation={[side * pitchRad, 0, 0]} material={mats.trimWhite} castShadow>
                      <boxGeometry args={[0.042, 0.38, rafterLen + 0.12]} />
                    </mesh>
                    <mesh position={[outX, outerP[1], outerP[2]]} rotation={[side * pitchRad, 0, 0]} material={mats.trimWhite} castShadow>
                      <boxGeometry args={[0.032, 0.26, rafterLen + 0.13]} />
                    </mesh>
                    <mesh position={[soffitX, soffitP[1], soffitP[2]]} rotation={[side * pitchRad, 0, 0]} material={mats.trimWhite} receiveShadow>
                      <boxGeometry args={[0.48, 0.024, rafterLen + 0.08]} />
                    </mesh>
                    <mesh position={[vx + Math.sign(vx) * 0.015, capP[1], capP[2]]} rotation={[side * pitchRad, 0, 0]} material={mats.roofMetal} castShadow>
                      <boxGeometry args={[0.105, 0.026, rafterLen + 0.15]} />
                    </mesh>
                  </BuildPieceSequence>
                );
              })
            )}

            {/* 9.4 Full-Width Front Snow Guards: 7 brackets + 2 rails piece-by-piece (0.88..0.94) & Roof Ladder: 2 rails + 12 rungs + chimney bridge (0.94..1.00) */}
            <group name="snow-guards">
              {[-3.9, -2.7, -1.5, -0.3, 0.9, 2.1, 3.3].map((bx, bi) => (
                <BuildPieceSequence key={`sgb-${bx}`} start={0.88} end={0.92} index={bi} total={7} active={anim9} dropY={0.06}>
                  <mesh
                    position={[bx, eavesTipY + 0.62, totalRun - 0.56]}
                    rotation={[pitchRad, 0, 0]}
                    geometry={SHARED_ENVELOPE_GEOMS.snowBracket}
                    material={mats.roofMetal}
                  />
                </BuildPieceSequence>
              ))}
              {[0.25, 0.34].map((hOff, idx) => (
                <BuildPieceSequence key={`sg-${idx}`} start={0.895} end={0.92} index={idx} total={2} active={anim9} dropY={0.06}>
                  <mesh
                    position={[-0.25, eavesTipY + hOff + 0.38, totalRun - 0.55]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.018, 0.018, 7.9, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
              {/* North-Slope Snow Guard protecting Exterior NEK 399 Utility Cabinet & Rear Walkway (Byggforsk 544.103 / TEK17 § 10-3) */}
              {[-1.2, 0.2, 1.6, 3.0].map((bx, idx) => (
                <BuildPieceSequence key={`sgbn-${bx}`} start={0.88} end={0.92} index={idx} total={4} active={anim9} dropY={0.06}>
                  <mesh
                    position={[bx, eavesTipY + 0.62, -(totalRun - 0.56)]}
                    rotation={[-pitchRad, 0, 0]}
                    geometry={SHARED_ENVELOPE_GEOMS.snowBracket}
                    material={mats.roofMetal}
                  />
                </BuildPieceSequence>
              ))}
              {[0.25, 0.34].map((hOff, idx) => (
                <BuildPieceSequence key={`sgn-${idx}`} start={0.895} end={0.92} index={idx} total={2} active={anim9} dropY={0.06}>
                  <mesh
                    position={[0.9, eavesTipY + hOff + 0.38, -(totalRun - 0.55)]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.018, 0.018, 4.6, 8]} />
                  </mesh>
                </BuildPieceSequence>
              ))}
            </group>
            <group name="roof-ladder" position={[1.85, 0, 0]}>
              {[-0.2, 0.2].map((lx, ri) => {
                const p = getSlopePos(1, 0.28);
                return (
                  <BuildPieceSequence key={`rl-${lx}`} start={0.92} end={0.94} index={ri} total={2} active={anim9} dropY={0.08}>
                    <mesh position={[lx, p[1], p[2]]} rotation={[pitchRad, 0, 0]} material={mats.roofMetal}>
                      <boxGeometry args={[0.028, 0.04, rafterLen - 0.5]} />
                    </mesh>
                  </BuildPieceSequence>
                );
              })}
              {LADDER_RUNG_INDICES.map((idx) => {
                const d = 0.6 + idx * 0.36;
                const z = d * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.28;
                const y = ridgeY - d * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.28;
                return (
                  <BuildPieceSequence
                    key={`rung-${idx}`}
                    start={0.94}
                    end={0.985}
                    index={idx}
                    total={LADDER_RUNG_INDICES.length}
                    active={anim9}
                    dropY={0.05}
                  >
                    <mesh position={[0, y, z]} geometry={SHARED_ENVELOPE_GEOMS.ladderRung} material={mats.roofMetal} />
                  </BuildPieceSequence>
                );
              })}
              <BuildPieceSequence start={0.985} end={1.0} index={0} total={1} active={anim9} dropY={0.08}>
                <group position={[-0.35, ridgeY - 0.52 * Math.sin(pitchRad) + 0.32, 0.52 * Math.cos(pitchRad) + 0.24]}>
                  <mesh material={mats.roofMetal} castShadow>
                    <boxGeometry args={[1.15, 0.032, 0.32]} />
                  </mesh>
                  <mesh position={[-0.42, -0.1, -0.05]} material={mats.roofMetal}>
                    <boxGeometry args={[0.04, 0.2, 0.24]} />
                  </mesh>
                  <mesh position={[0.42, -0.1, -0.05]} material={mats.roofMetal}>
                    <boxGeometry args={[0.04, 0.2, 0.24]} />
                  </mesh>
                  {/* Mandatory Sweep Platform Safety Handrail & Fall-Arrest Anchor Rail on Downhill Side (Byggforsk 544.103 / Arbeidstilsynet!) */}
                  {[-0.52, 0.52].map((px, pi) => (
                    <mesh key={`fbrp-${pi}`} position={[px, 0.48, 0.14]} material={mats.roofMetal} castShadow>
                      <cylinderGeometry args={[0.016, 0.016, 0.96, 8]} />
                    </mesh>
                  ))}
                  <mesh position={[0, 0.95, 0.14]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal} castShadow>
                    <cylinderGeometry args={[0.018, 0.018, 1.08, 8]} />
                  </mesh>
                  <mesh position={[0, 0.5, 0.14]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal}>
                    <cylinderGeometry args={[0.014, 0.014, 1.08, 8]} />
                  </mesh>
                </group>
                {/* Galvanized Roof-Ladder Ridge Anchor Bracket (Mønebøyle) & Twin Red EN 795 Fall-Arrest Anchor Loops near Ridge (Byggforsk 544.103 / Arbeidstilsynet!) */}
                <mesh position={[0, ridgeY + 0.25, 0.05]} material={mats.galvanizedSteel} castShadow>
                  <boxGeometry args={[0.44, 0.05, 0.36]} />
                </mesh>
                {[-3.4, 2.6].map((ax, ai) => (
                  <group key={`en795-${ai}`} position={[ax - 1.85, ridgeY + 0.24, 0.16]}>
                    <mesh material={mats.blowerDoorRed} castShadow>
                      <torusGeometry args={[0.055, 0.014, 8, 16]} />
                    </mesh>
                    <mesh position={[0, -0.05, 0]} material={mats.galvanizedSteel}>
                      <boxGeometry args={[0.09, 0.03, 0.09]} />
                    </mesh>
                  </group>
                ))}
              </BuildPieceSequence>
            </group>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 10: Vindsperre -> Musebånd -> Luftespalte -> Kledning        */}
      {/* ================================================================= */}
      {step >= 10 && layers.membranes && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          {/* 10.1 Wind barrier plates unrolled smoothly across all 4 facades (0.00..0.17) + vertical seam & window opening tapes one-by-one (0.17..0.34)! */}
          <group name="step-10-wind-barrier">
            <WorkerBuiltElement start={0.0} end={0.17} active={anim10} unrollAxis="x" origin={[-4.82, 0.02, 3.902]}>
              <mesh position={[0, 0.02, 3.902]} geometry={wallGeoms.frontWB} material={mats.windBarrier} />
            </WorkerBuiltElement>
            {[-3.6, -2.4, 0.0, 2.4, 4.35].map((x, idx) => (
              <BuildPieceSequence key={`tape-f-${x}`} start={0.17} end={0.34} index={idx} total={13} active={anim10} dropY={0.04}>
                <mesh position={[x, 2.1, 3.918]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeFront} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            {[
              { pos: [1.6, 1.475, 3.919] as [number, number, number], w: 1.4, h: 1.25 },
              { pos: [3.4, 1.475, 3.919] as [number, number, number], w: 1.4, h: 1.25 },
            ].map((wt, wi) => (
              <group key={`wtape-f-${wi}`} position={wt.pos}>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 0} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 1} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 2} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 3} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            ))}

            <WorkerBuiltElement start={0.0} end={0.17} active={anim10} unrollAxis="z" origin={[4.802, 0.02, 3.92]}>
              <mesh position={[4.802, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={wallGeoms.eastWB} material={mats.windBarrier} />
            </WorkerBuiltElement>
            {/* Vertical cc 1200 mm GU-X Wind-Barrier Acrylic Seam Tape on East Wall (Byggforsk 523.255 / 542.101!) */}
            {[-2.4, -1.2, 1.2, 2.4].map((tz, idx) => (
              <BuildPieceSequence key={`tape-e-${tz}`} start={0.17} end={0.34} index={idx} total={12} active={anim10} dropY={0.04}>
                <mesh position={[4.806, 2.1, tz]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeSide} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            {[
              { pos: [4.819, 1.475, 0] as [number, number, number], w: 1.6, h: 1.25 },
              { pos: [4.819, 4.09, 0] as [number, number, number], w: 1.12, h: 1.22 },
            ].map((wt, wi) => (
              <group key={`wtape-e-${wi}`} position={wt.pos} rotation={[0, Math.PI / 2, 0]}>
                <BuildPieceSequence start={0.17} end={0.34} index={4 + wi * 4 + 0} total={12} active={anim10} dropY={0.03}>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={4 + wi * 4 + 1} total={12} active={anim10} dropY={0.03}>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={4 + wi * 4 + 2} total={12} active={anim10} dropY={0.03}>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={4 + wi * 4 + 3} total={12} active={anim10} dropY={0.03}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            ))}

            <WorkerBuiltElement start={0.0} end={0.17} active={anim10} unrollAxis="x" origin={[-4.82, 0.02, -3.914]}>
              <mesh position={[0, 0.02, -3.914]} geometry={wallGeoms.backWB} material={mats.windBarrier} />
            </WorkerBuiltElement>
            {/* Vertical cc 1200 mm GU-X Wind-Barrier Acrylic Seam Tape on Back/North Wall (Byggforsk 523.255!) */}
            {[-3.9, -1.8, -0.6, 0.6, 3.6].map((tx, idx) => (
              <BuildPieceSequence key={`tape-b-${tx}`} start={0.17} end={0.34} index={idx} total={13} active={anim10} dropY={0.04}>
                <mesh position={[tx, 2.1, -3.918]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeFront} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            {[
              { pos: [2.0, 1.55, -3.919] as [number, number, number], w: 1.6, h: 1.1 },
              { pos: [-3.1, 1.7, -3.919] as [number, number, number], w: 0.8, h: 0.8 },
            ].map((wt, wi) => (
              <group key={`wtape-b-${wi}`} position={wt.pos} rotation={[0, Math.PI, 0]}>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 0} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 1} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 2} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
                <BuildPieceSequence start={0.17} end={0.34} index={5 + wi * 4 + 3} total={13} active={anim10} dropY={0.03}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                </BuildPieceSequence>
              </group>
            ))}

            <WorkerBuiltElement start={0.0} end={0.17} active={anim10} unrollAxis="z" origin={[-4.814, 0.02, 3.92]}>
              <mesh position={[-4.814, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={wallGeoms.westWB} material={mats.windBarrier} />
            </WorkerBuiltElement>
            {/* Vertical cc 1200 mm GU-X Wind-Barrier Acrylic Seam Tape on West Wall (proud of outer face X = -4.826, Byggforsk 523.255!) */}
            {[-2.4, -1.2, 1.2, 2.4].map((tz, idx) => (
              <BuildPieceSequence key={`tape-w-${tz}`} start={0.17} end={0.34} index={idx} total={8} active={anim10} dropY={0.04}>
                <mesh position={[-4.829, 2.1, tz]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeSide} material={mats.tapeGreen} />
              </BuildPieceSequence>
            ))}
            <group position={[-4.829, 4.09, 0]} rotation={[0, -Math.PI / 2, 0]}>
              <BuildPieceSequence start={0.17} end={0.34} index={4} total={8} active={anim10} dropY={0.03}>
                <mesh position={[0, -1.22 / 2 - 0.028, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.12 + 0.12, 0.06, 0.005]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.17} end={0.34} index={5} total={8} active={anim10} dropY={0.03}>
                <mesh position={[-1.12 / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 1.22 + 0.08, 0.005]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.17} end={0.34} index={6} total={8} active={anim10} dropY={0.03}>
                <mesh position={[1.12 / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 1.22 + 0.08, 0.005]} />
                </mesh>
              </BuildPieceSequence>
              <BuildPieceSequence start={0.17} end={0.34} index={7} total={8} active={anim10} dropY={0.03}>
                <mesh position={[0, 1.22 / 2 + 0.028, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.12 + 0.12, 0.06, 0.005]} />
                </mesh>
              </BuildPieceSequence>
            </group>
            {/* 4 Continuous Corner Wind-Barrier Acrylic Seal Tapes (Hjørnetape på vindsperre, Byggforsk 523.255 / TEK17 § 14-3!) */}
            {(
              [
                [4.815, 2.12, 3.915],
                [-4.815, 2.12, 3.915],
                [4.815, 2.12, -3.915],
                [-4.815, 2.12, -3.915],
              ] as [number, number, number][]
            ).map((pos, ci) => (
              <BuildPieceSequence key={`wb-ctape-${ci}`} start={0.22} end={0.34} index={ci} total={4} active={anim10} dropY={0.04}>
                <mesh position={pos} material={mats.tapeGreen}>
                  <boxGeometry args={[0.065, 4.18, 0.065]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {/* 4 Sloped Gable-to-Underlayment Wind-Barrier Seal Tapes along East & West 34° Gable Rakes (Byggforsk 523.255 / 525.106!) */}
            {([4.818, -4.828] as const).map((gx, gi) =>
              ([1, -1] as const).map((side, si) => (
                <BuildPieceSequence key={`wb-gtape-${gi}-${si}`} start={0.24} end={0.34} index={gi * 2 + si} total={4} active={anim10} dropY={0.03}>
                  <mesh
                    position={[gx, 5.51, side * 1.96]}
                    rotation={[side * pitchRad, 0, 0]}
                    material={mats.tapeGreen}
                  >
                    <boxGeometry args={[0.006, 0.065, 4.68]} />
                  </mesh>
                </BuildPieceSequence>
              ))
            )}
          </group>
        </StepGroup>
      )}

      {/* 10.2 Perforated Steel Mouse Guard (Musebånd) screwed 1:1 on all 4 facades */}
      {step >= 10 && layers.fasteners && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-10-museband">
            <WorkerBuiltElement start={0.34} end={0.44} active={anim10} unrollAxis="x" origin={[-4.86, 0.04, 3.93]}>
              <mesh position={[-2.43, 0.04, 3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.86, 0.05, 0.032]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.44} end={0.54} active={anim10} unrollAxis="x" origin={[0, 0.04, 3.93]}>
              <mesh position={[2.43, 0.04, 3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[4.86, 0.05, 0.032]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.34} end={0.54} active={anim10} unrollAxis="x" origin={[4.86, 0.04, -3.93]}>
              <mesh position={[0, 0.04, -3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[9.72, 0.05, 0.032]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.34} end={0.54} active={anim10} unrollAxis="z" origin={[4.83, 0.04, 3.93]}>
              <mesh position={[4.83, 0.04, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.032, 0.05, 7.86]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.34} end={0.54} active={anim10} unrollAxis="z" origin={[-4.83, 0.04, 3.93]}>
              <mesh position={[-4.83, 0.04, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.032, 0.05, 7.86]} />
              </mesh>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* 10.3 Luftespalte Battens (piece-by-piece per facade!) -> 10.4 Stående Kledning & Hjørnekasser (1:1 per facade!) */}
      {step >= 10 && layers.envelope && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-10-cladding">
            {/* 10.3A Vertical 23×48 Air-Gap Battens (Sløyfer) nailed batten-by-batten (0.54..0.64) +
                10.3B Horizontal 23×48 Nail Battens (Spikerlekter cc 600 mm, Byggforsk 542.101 krysslekting for stående kledning!) (0.64..0.72) */}
            {[-4.6, -3.4, -2.2, -0.4, 0.6, 2.5, 4.6].map((x, idx, arr) => (
              <React.Fragment key={`lbx-${x}`}>
                <BuildPieceSequence start={0.54} end={0.64} index={idx} total={arr.length} active={anim10} dropY={0.08}>
                  <mesh position={[x, 2.12, 3.924]} geometry={SHARED_ENVELOPE_GEOMS.battenFront} material={mats.spruceWood} />
                </BuildPieceSequence>
                <BuildPieceSequence start={0.54} end={0.64} index={idx} total={arr.length} active={anim10} dropY={0.08}>
                  <mesh position={[x, 2.12, -3.934]} geometry={SHARED_ENVELOPE_GEOMS.battenFront} material={mats.spruceWood} />
                </BuildPieceSequence>
              </React.Fragment>
            ))}
            {[-3.4, -2.2, -1.0, 1.0, 2.2, 3.4].map((z, idx, arr) => (
              <React.Fragment key={`lbz-${z}`}>
                <BuildPieceSequence start={0.54} end={0.64} index={idx} total={arr.length} active={anim10} dropY={0.08}>
                  <mesh position={[4.814, 2.12, z]} geometry={SHARED_ENVELOPE_GEOMS.battenSide} material={mats.spruceWood} />
                </BuildPieceSequence>
                <BuildPieceSequence start={0.54} end={0.64} index={idx} total={arr.length} active={anim10} dropY={0.08}>
                  <mesh position={[-4.834, 2.12, z]} geometry={SHARED_ENVELOPE_GEOMS.battenSide} material={mats.spruceWood} />
                </BuildPieceSequence>
              </React.Fragment>
            ))}
            {/* 10.3B Horizontal 23×48 Spikerlekter cc 600 mm (required by Byggforsk 542.101 behind vertical cladding — trimmed cleanly around every window & door opening!) */}
            {[0.38, 1.05, 1.72, 2.38, 3.05, 3.72, 4.45, 5.15].map((hy, idx, arr) => (
              <React.Fragment key={`hbat-${hy}`}>
                {hy < 4.1 && (
                  <BuildPieceSequence start={0.64} end={0.72} index={idx} total={arr.length} active={anim10} dropY={0.06}>
                    {/* Front horizontal spikerlekt (cut clear of entrance door below 2.15 & living windows 0.85..2.12!) */}
                    {hy < 0.84 ? (
                      <>
                        <mesh position={[-3.25, hy, 3.936]} material={mats.spruceWood}>
                          <boxGeometry args={[3.0, 0.048, 0.018]} />
                        </mesh>
                        <mesh position={[2.0, hy, 3.936]} material={mats.spruceWood}>
                          <boxGeometry args={[5.35, 0.048, 0.018]} />
                        </mesh>
                      </>
                    ) : hy < 2.15 ? (
                      <>
                        <mesh position={[-3.25, hy, 3.936]} material={mats.spruceWood}>
                          <boxGeometry args={[3.0, 0.048, 0.018]} />
                        </mesh>
                        <mesh position={[0.08, hy, 3.936]} material={mats.spruceWood}>
                          <boxGeometry args={[1.48, 0.048, 0.018]} />
                        </mesh>
                        <mesh position={[2.5, hy, 3.936]} material={mats.spruceWood}>
                          <boxGeometry args={[0.32, 0.048, 0.018]} />
                        </mesh>
                        <mesh position={[4.45, hy, 3.936]} material={mats.spruceWood}>
                          <boxGeometry args={[0.62, 0.048, 0.018]} />
                        </mesh>
                      </>
                    ) : (
                      <mesh position={[0, hy, 3.936]} material={mats.spruceWood}>
                        <boxGeometry args={[9.52, 0.048, 0.018]} />
                      </mesh>
                    )}
                  </BuildPieceSequence>
                )}
                {hy < 4.1 && (
                  <BuildPieceSequence start={0.64} end={0.72} index={idx} total={arr.length} active={anim10} dropY={0.06}>
                    {/* Back horizontal spikerlekt (cut clear of kitchen window X∈[1.2..2.8], Y∈[1.0..2.1] & bath window X∈[-3.5..-2.7], Y∈[1.3..2.1]!) */}
                    {hy > 0.96 && hy < 2.15 ? (
                      <>
                        {hy < 1.28 ? (
                          <mesh position={[-1.82, hy, -3.946]} material={mats.spruceWood}>
                            <boxGeometry args={[5.9, 0.048, 0.018]} />
                          </mesh>
                        ) : (
                          <>
                            <mesh position={[-4.16, hy, -3.946]} material={mats.spruceWood}>
                              <boxGeometry args={[1.22, 0.048, 0.018]} />
                            </mesh>
                            <mesh position={[-0.75, hy, -3.946]} material={mats.spruceWood}>
                              <boxGeometry args={[3.8, 0.048, 0.018]} />
                            </mesh>
                          </>
                        )}
                        <mesh position={[3.8, hy, -3.946]} material={mats.spruceWood}>
                          <boxGeometry args={[1.9, 0.048, 0.018]} />
                        </mesh>
                      </>
                    ) : (
                      <mesh position={[0, hy, -3.946]} material={mats.spruceWood}>
                        <boxGeometry args={[9.52, 0.048, 0.018]} />
                      </mesh>
                    )}
                  </BuildPieceSequence>
                )}
                <BuildPieceSequence start={0.64} end={0.72} index={idx} total={arr.length} active={anim10} dropY={0.06}>
                  {/* East & West gable horizontal spikerlekter (trimmed neatly clear of 1st-fl East window, 2nd-fl escape windows & 34° gable triangle slopes!) */}
                  {hy > 4.2 ? (
                    (() => {
                      const gableHalfZ = Math.max(0.4, (6.72 - hy) / Math.tan(pitchRad) - 0.14);
                      if (hy < 4.74) {
                        const segLen = Math.max(0.3, gableHalfZ - 0.62);
                        const segMid = 0.62 + segLen / 2;
                        return (
                          <>
                            <mesh position={[4.832, hy, -segMid]} material={mats.spruceWood}>
                              <boxGeometry args={[0.016, 0.048, segLen]} />
                            </mesh>
                            <mesh position={[4.832, hy, segMid]} material={mats.spruceWood}>
                              <boxGeometry args={[0.016, 0.048, segLen]} />
                            </mesh>
                            <mesh position={[-4.852, hy, -segMid]} material={mats.spruceWood}>
                              <boxGeometry args={[0.016, 0.048, segLen]} />
                            </mesh>
                            <mesh position={[-4.852, hy, segMid]} material={mats.spruceWood}>
                              <boxGeometry args={[0.016, 0.048, segLen]} />
                            </mesh>
                          </>
                        );
                      }
                      return (
                        <>
                          <mesh position={[4.832, hy, 0]} material={mats.spruceWood}>
                            <boxGeometry args={[0.016, 0.048, gableHalfZ * 2]} />
                          </mesh>
                          <mesh position={[-4.852, hy, 0]} material={mats.spruceWood}>
                            <boxGeometry args={[0.016, 0.048, gableHalfZ * 2]} />
                          </mesh>
                        </>
                      );
                    })()
                  ) : hy > 3.4 ? (
                    <>
                      <mesh position={[4.832, hy, -2.2]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 3.1]} />
                      </mesh>
                      <mesh position={[4.832, hy, 2.2]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 3.1]} />
                      </mesh>
                      <mesh position={[-4.852, hy, -2.2]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 3.1]} />
                      </mesh>
                      <mesh position={[-4.852, hy, 2.2]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 3.1]} />
                      </mesh>
                    </>
                  ) : hy > 0.84 && hy < 2.15 ? (
                    <>
                      <mesh position={[4.832, hy, -2.32]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 2.94]} />
                      </mesh>
                      <mesh position={[4.832, hy, 2.32]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 2.94]} />
                      </mesh>
                      <mesh position={[-4.852, hy, 0]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 7.64]} />
                      </mesh>
                    </>
                  ) : (
                    <>
                      <mesh position={[4.832, hy, 0]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 7.64]} />
                      </mesh>
                      <mesh position={[-4.852, hy, 0]} material={mats.spruceWood}>
                        <boxGeometry args={[0.016, 0.048, 7.64]} />
                      </mesh>
                    </>
                  )}
                </BuildPieceSequence>
              </React.Fragment>
            ))}

            {/* 10.4 Front Cladding progressing smoothly across wall (0.72..0.86) + Front Corner Trims, SE Downspout Clamps, Pipe & Splash Channel piece-by-piece (0.86..1.00) */}
            <WorkerBuiltElement start={0.72} end={0.86} active={anim10} unrollAxis="x" origin={[-4.82, 0.02, 3.942]}>
              <mesh position={[0, 0.02, 3.942]} geometry={wallGeoms.frontClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[0, 0.01, 3.975]} rotation={[0.25, 0, 0]} material={mats.roofMetal}>
                <boxGeometry args={[9.78, 0.012, 0.065]} />
              </mesh>
            </WorkerBuiltElement>
            {[
              [4.86, 3.96],
              [-4.86, 3.96],
            ].map(([cx, cz], i) => (
              <BuildPieceSequence key={`ct-f-${i}`} start={0.86} end={1.0} index={i} total={7} active={anim10} dropY={0.08}>
                <mesh position={[cx, 2.12, cz]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.14, 4.24, 0.14]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {[0.7, 2.0, 3.3].map((cy, ci) => (
              <BuildPieceSequence key={`cl-f-${cy}`} start={0.86} end={1.0} index={2 + ci} total={7} active={anim10} dropY={0.05}>
                <mesh position={[4.92, cy, 4.02 - 0.03]} geometry={SHARED_ENVELOPE_GEOMS.downspoutClamp} material={mats.roofMetal} />
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.86} end={1.0} index={5} total={7} active={anim10} dropY={0.08}>
              <group>
                <mesh position={[4.92, eavesTipY - 0.18, 4.02 + 0.28]} rotation={[0.85, 0, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 0.72, 10]} />
                </mesh>
                <mesh position={[4.92, 1.72, 4.02]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 3.96, 10]} />
                </mesh>
                <mesh position={[4.92, -0.24, 4.02 + 0.1]} rotation={[-0.9, 0, 0]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.044, 0.046, 0.26, 10]} />
                </mesh>
                {/* Downspout Leaf Diverter / Cleanout Trap (Løvutskiller på taknedløp, Byggforsk 544.106!) */}
                <mesh position={[4.92, 0.28, 4.045]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.18, 0.11]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Sloped 1,1 m Concrete Rainwater Splash Channel (Takvannsrenne, Byggforsk 514.221) carrying SE roof runoff away from ringmur! */}
            <BuildPieceSequence start={0.86} end={1.0} index={6} total={7} active={anim10} dropY={0.08}>
              <group name="se-splash-channel" position={[4.92, -0.35, 4.56]} rotation={[0.06, 0, 0]}>
                <mesh material={mats.concrete} receiveShadow>
                  <boxGeometry args={[0.26, 0.045, 1.08]} />
                </mesh>
                <mesh position={[-0.11, 0.032, 0]} material={mats.concrete}>
                  <boxGeometry args={[0.04, 0.045, 1.08]} />
                </mesh>
                <mesh position={[0.11, 0.032, 0]} material={mats.concrete}>
                  <boxGeometry args={[0.04, 0.045, 1.08]} />
                </mesh>
              </group>
            </BuildPieceSequence>

            {/* 10.4 East Gable Cladding + Drip Board (0.72..0.86) + East Gable Vent (0.86..1.00) -> Lars */}
            <WorkerBuiltElement start={0.72} end={0.86} active={anim10} unrollAxis="z" origin={[4.866, 0.02, 3.92]}>
              <mesh position={[4.866, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={wallGeoms.eastClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[4.875, 0.01, 0]} rotation={[0, 0, -0.25]} material={mats.roofMetal}>
                <boxGeometry args={[0.065, 0.012, 7.98]} />
              </mesh>
              <mesh position={[4.885, 2.82, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.045, 0.095, 7.82]} />
              </mesh>
              <mesh position={[4.902, 2.875, 0]} rotation={[0, 0, -0.26]} material={mats.roofMetal}>
                <boxGeometry args={[0.068, 0.012, 7.84]} />
              </mesh>
            </WorkerBuiltElement>
            <BuildPieceSequence start={0.86} end={1.0} index={0} total={1} active={anim10} dropY={0.06}>
              <group position={[4.88, 5.95, 0]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.036, 0.26, 0.26]} />
                </mesh>
                {[-0.075, -0.025, 0.025, 0.075].map((ly, li) => (
                  <mesh key={`gvl-e-${li}`} position={[0.018, ly, 0]} rotation={[0, 0, 0.38]} geometry={SHARED_ENVELOPE_GEOMS.gableVentLouver} material={mats.windowFrame} />
                ))}
              </group>
            </BuildPieceSequence>

            {/* 10.4 Back Cladding (0.72..0.86) + Back Corner Trims, NW Downspout Clamps, Pipe & Splash Channel piece-by-piece (0.86..1.00) -> Henrik */}
            <WorkerBuiltElement start={0.72} end={0.86} active={anim10} unrollAxis="x" origin={[-4.82, 0.02, -3.966]}>
              <mesh position={[0, 0.02, -3.966]} geometry={wallGeoms.backClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[0, 0.01, -3.975]} rotation={[-0.25, 0, 0]} material={mats.roofMetal}>
                <boxGeometry args={[9.78, 0.012, 0.065]} />
              </mesh>
            </WorkerBuiltElement>
            {[
              [4.86, -3.96],
              [-4.86, -3.96],
            ].map(([cx, cz], i) => (
              <BuildPieceSequence key={`ct-b-${i}`} start={0.86} end={1.0} index={i} total={7} active={anim10} dropY={0.08}>
                <mesh position={[cx, 2.12, cz]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.14, 4.24, 0.14]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            {[0.7, 2.0, 3.3].map((cy, ci) => (
              <BuildPieceSequence key={`cl-b-${cy}`} start={0.86} end={1.0} index={2 + ci} total={7} active={anim10} dropY={0.05}>
                <mesh position={[-4.92, cy, -4.02 + 0.03]} geometry={SHARED_ENVELOPE_GEOMS.downspoutClamp} material={mats.roofMetal} />
              </BuildPieceSequence>
            ))}
            <BuildPieceSequence start={0.86} end={1.0} index={5} total={7} active={anim10} dropY={0.08}>
              <group>
                <mesh position={[-4.92, eavesTipY - 0.18, -4.02 - 0.28]} rotation={[-0.85, 0, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 0.72, 10]} />
                </mesh>
                <mesh position={[-4.92, 1.72, -4.02]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 3.96, 10]} />
                </mesh>
                <mesh position={[-4.92, -0.24, -4.02 - 0.1]} rotation={[0.9, 0, 0]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.044, 0.046, 0.26, 10]} />
                </mesh>
                {/* NW Downspout Leaf Diverter / Cleanout Trap (Løvutskiller på taknedløp, Byggforsk 544.106!) */}
                <mesh position={[-4.92, 0.28, -4.045]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.18, 0.11]} />
                </mesh>
              </group>
            </BuildPieceSequence>
            {/* Sloped 1,1 m Concrete Rainwater Splash Channel (Takvannsrenne, Byggforsk 514.221) carrying NW roof runoff away from ringmur! */}
            <BuildPieceSequence start={0.86} end={1.0} index={6} total={7} active={anim10} dropY={0.08}>
              <group name="nw-splash-channel" position={[-4.92, -0.35, -4.56]} rotation={[-0.06, 0, 0]}>
                <mesh material={mats.concrete} receiveShadow>
                  <boxGeometry args={[0.26, 0.045, 1.08]} />
                </mesh>
                <mesh position={[-0.11, 0.032, 0]} material={mats.concrete}>
                  <boxGeometry args={[0.04, 0.045, 1.08]} />
                </mesh>
                <mesh position={[0.11, 0.032, 0]} material={mats.concrete}>
                  <boxGeometry args={[0.04, 0.045, 1.08]} />
                </mesh>
              </group>
            </BuildPieceSequence>

            {/* 10.4 West Gable Cladding + Drip Board (0.72..0.86) + West Gable Vent (0.86..1.00) -> Oskar */}
            <WorkerBuiltElement start={0.72} end={0.86} active={anim10} unrollAxis="z" origin={[-4.866, 0.02, 3.92]}>
              <mesh position={[-4.866, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={wallGeoms.westClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[-4.875, 0.01, 0]} rotation={[0, 0, 0.25]} material={mats.roofMetal}>
                <boxGeometry args={[0.065, 0.012, 7.98]} />
              </mesh>
              <mesh position={[-4.885, 2.82, 0]} material={mats.trimWhite} castShadow>
                <boxGeometry args={[0.045, 0.095, 7.82]} />
              </mesh>
              <mesh position={[-4.902, 2.875, 0]} rotation={[0, 0, 0.26]} material={mats.roofMetal}>
                <boxGeometry args={[0.068, 0.012, 7.84]} />
              </mesh>
            </WorkerBuiltElement>
            <BuildPieceSequence start={0.86} end={1.0} index={0} total={1} active={anim10} dropY={0.06}>
              <group position={[-4.88, 5.95, 0]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.036, 0.26, 0.26]} />
                </mesh>
                {[-0.075, -0.025, 0.025, 0.075].map((ly, li) => (
                  <mesh key={`gvl-w-${li}`} position={[-0.018, ly, 0]} rotation={[0, 0, -0.38]} geometry={SHARED_ENVELOPE_GEOMS.gableVentLouver} material={mats.windowFrame} />
                ))}
              </group>
            </BuildPieceSequence>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 11: Vinduer (1:1 per arbeider!) -> Ytterdør -> Beslag        */}
      {/* ================================================================= */}
      {step >= 11 && layers.envelope && (
        <StepGroup stepId={11} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-11-windows-doors">
            {windowSpecs.map((w, idx) => (
              <Tek17Window
                key={`win-${idx}`}
                position={w.pos}
                rotationY={w.rotY}
                width={w.w}
                height={w.h}
                mats={mats}
                animWindow={anim11}
                frameStart={w.frameStart}
                frameEnd={w.frameEnd}
                sealStart={w.sealStart}
                sealEnd={w.sealEnd}
                trimStart={w.trimStart}
                trimEnd={w.trimEnd}
              />
            ))}

            {/* 11.3 Main Entrance Door (HC threshold ≤ 25 mm) -> 4 chronological sub-stages (0.64..0.80) */}
            <group position={[-1.2, 1.06, 3.89]}>
              {/* (1) Door frame + HC threshold + sill drip flashing (0.64..0.69) */}
              <WorkerBuiltElement start={0.64} end={0.69} active={anim11} seatOffset={[0, 0.06, 0.1]}>
                <mesh position={[-0.48, 0, 0]} material={mats.windowFrame}>
                  <boxGeometry args={[0.055, 2.09, 0.14]} />
                </mesh>
                <mesh position={[0.48, 0, 0]} material={mats.windowFrame}>
                  <boxGeometry args={[0.055, 2.09, 0.14]} />
                </mesh>
                <mesh position={[0, 1.02, 0]} material={mats.windowFrame}>
                  <boxGeometry args={[1.0, 0.055, 0.14]} />
                </mesh>
                {/* HC Threshold + 15° Sloped Aluminum Door Sill Drip Flashing (Terskelbeslag, Byggforsk 523.721!) */}
                <mesh position={[0, -1.03, 0.02]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[1.0, 0.024, 0.18]} />
                </mesh>
                <mesh position={[0, -1.044, 0.13]} rotation={[0.22, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[1.12, 0.012, 0.085]} />
                </mesh>
              </WorkerBuiltElement>

              {/* (2) 3-Stage Perimeter Door Frame Seal: Dytteull -> Exterior Wind Tape -> Interior Vapor Tape (0.69..0.73) */}
              <WorkerBuiltElement start={0.69} end={0.703} active={anim11} seatOffset={[0, 0, 0.04]}>
                <mesh position={[0, 1.055, 0]} material={mats.insulation}>
                  <boxGeometry args={[1.03, 0.018, 0.11]} />
                </mesh>
                <mesh position={[-0.515, 0, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.018, 2.1, 0.11]} />
                </mesh>
                <mesh position={[0.515, 0, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.018, 2.1, 0.11]} />
                </mesh>
              </WorkerBuiltElement>
              <WorkerBuiltElement start={0.703} end={0.717} active={anim11} seatOffset={[0, 0, 0.04]}>
                <mesh position={[0, 1.06, 0.072]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.08, 0.04, 0.004]} />
                </mesh>
                <mesh position={[-0.515, 0, 0.072]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.04, 2.12, 0.004]} />
                </mesh>
                <mesh position={[0.515, 0, 0.072]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.04, 2.12, 0.004]} />
                </mesh>
              </WorkerBuiltElement>
              <WorkerBuiltElement start={0.717} end={0.73} active={anim11} seatOffset={[0, 0, -0.04]}>
                <mesh position={[0, 1.055, -0.072]} material={mats.radonMembrane}>
                  <boxGeometry args={[1.08, 0.038, 0.004]} />
                </mesh>
                <mesh position={[-0.515, 0, -0.072]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.038, 2.12, 0.004]} />
                </mesh>
                <mesh position={[0.515, 0, -0.072]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.038, 2.12, 0.004]} />
                </mesh>
              </WorkerBuiltElement>

              {/* (3) Door leaf + 3 security hinges + handle + rosette + digital keypad smart lock (0.73..0.77) */}
              {step < 16 && (
                <WorkerBuiltElement start={0.73} end={0.77} active={anim11} seatOffset={[0, 0.04, 0.1]}>
                  <group>
                    <mesh position={[0, 0, 0]} material={mats.doorWood} castShadow>
                      <boxGeometry args={[0.91, 2.02, 0.068]} />
                    </mesh>
                    {/* Raised panel trims */}
                    <mesh position={[-0.18, -0.45, 0.038]} material={mats.windowFrame}>
                      <boxGeometry args={[0.38, 0.72, 0.012]} />
                    </mesh>
                    <mesh position={[0.18, 0.25, 0]} material={mats.windowGlass}>
                      <boxGeometry args={[0.18, 1.1, 0.072]} />
                    </mesh>
                    {/* 3 Brushed Stainless Security Door Hinges (Hengsler) on right jamb */}
                    {[-0.72, 0.0, 0.72].map((hy, hi) => (
                      <mesh key={`dh-${hi}`} position={[0.452, hy, 0.036]} material={mats.boltSteel}>
                        <cylinderGeometry args={[0.011, 0.011, 0.095, 8]} />
                      </mesh>
                    ))}
                    {/* Brushed steel handle, lock rosette & Norwegian digital keypad smart-lock (Kodelås) */}
                    <mesh position={[-0.35, -0.05, 0.06]} material={mats.boltSteel}>
                      <boxGeometry args={[0.13, 0.025, 0.04]} />
                    </mesh>
                    <mesh position={[-0.39, -0.14, 0.042]} rotation={[Math.PI / 2, 0, 0]} material={mats.boltSteel}>
                      <cylinderGeometry args={[0.022, 0.022, 0.016, 12]} />
                    </mesh>
                    <group position={[-0.38, 0.09, 0.044]}>
                      <mesh material={mats.stoveIron}>
                        <boxGeometry args={[0.052, 0.14, 0.018]} />
                      </mesh>
                      <mesh position={[0, 0.04, 0.011]} material={mats.cyanLed}>
                        <boxGeometry args={[0.028, 0.012, 0.004]} />
                      </mesh>
                    </group>
                  </group>
                </WorkerBuiltElement>
              )}

              {/* (4) Exterior trim casings + head flashing + doorbell + entrance wall sconce lamp (0.77..0.80) */}
              <WorkerBuiltElement start={0.77} end={0.8} active={anim11} seatOffset={[0, 0.04, 0.06]}>
                {/* White exterior door trim casings (Omramming) proud of cladding face */}
                <mesh position={[-0.545, 0.02, 0.094]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.095, 2.16, 0.028]} />
                </mesh>
                <mesh position={[0.545, 0.02, 0.094]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.095, 2.16, 0.028]} />
                </mesh>
                <mesh position={[0, 1.115, 0.094]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[1.185, 0.095, 0.028]} />
                </mesh>
                {/* Dark Aluminum Door Head Drip Flashing (Overbeslag over ytterdør, TEK17 § 13-9) */}
                <mesh position={[0, 1.17, 0.11]} rotation={[0.2, 0, 0]} material={mats.roofMetal}>
                  <boxGeometry args={[1.22, 0.014, 0.095]} />
                </mesh>
                {/* Modern Nordic Wall Sconce Lamp (Utelampe) with bright warm up/down LED glow */}
                <group position={[-0.75, 0.72, 0.125]}>
                  <mesh material={mats.roofMetal} castShadow>
                    <boxGeometry args={[0.095, 0.22, 0.1]} />
                  </mesh>
                  {/* Warm glowing frosted LED front/bottom diffusers & downward wall-wash cone (100% cutaway-clipped!) */}
                  <mesh position={[0, 0, 0.052]} material={mats.warmLed}>
                    <boxGeometry args={[0.072, 0.14, 0.012]} />
                  </mesh>
                  <mesh position={[0, -0.112, 0]} material={mats.warmLed}>
                    <boxGeometry args={[0.076, 0.016, 0.08]} />
                  </mesh>
                  <mesh position={[0, -0.34, -0.02]} material={mats.warmLightWash}>
                    <coneGeometry args={[0.22, 0.44, 16, 1, true]} />
                  </mesh>
                </group>
                {/* Doorbell button */}
                <mesh position={[-0.65, 0.15, 0.105]} material={mats.roofMetal}>
                  <boxGeometry args={[0.032, 0.068, 0.022]} />
                </mesh>
              </WorkerBuiltElement>
            </group>
            {/* Twin Matching Modern Up/Down Facade Wall Sconce Lamps flanking Front Living Room Windows (0.77..0.80) */}
            {[0.45, 4.48].map((lx, li) => (
              <BuildPieceSequence key={`fsconce-${li}`} start={0.77} end={0.8} index={li} total={2} active={anim11} dropY={0.05}>
                <group position={[lx, 1.84, 4.015]}>
                  <mesh material={mats.roofMetal} castShadow>
                    <boxGeometry args={[0.088, 0.2, 0.095]} />
                  </mesh>
                  <mesh position={[0, 0.102, 0]} material={mats.warmLed}>
                    <boxGeometry args={[0.07, 0.014, 0.072]} />
                  </mesh>
                  <mesh position={[0, -0.102, 0]} material={mats.warmLed}>
                    <boxGeometry args={[0.07, 0.014, 0.072]} />
                  </mesh>
                  <mesh position={[0, -0.32, -0.02]} material={mats.warmLightWash}>
                    <coneGeometry args={[0.2, 0.42, 16, 1, true]} />
                  </mesh>
                  <mesh position={[0, 0.32, -0.02]} rotation={[Math.PI, 0, 0]} material={mats.warmLightWash}>
                    <coneGeometry args={[0.2, 0.42, 16, 1, true]} />
                  </mesh>
                </group>
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
