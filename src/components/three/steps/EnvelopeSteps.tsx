import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { HouseMaterialBank } from '../materials';
import { LayerVisibility } from '../../../types/tek17';
import { StepGroup } from '../StepGroup';
import { BuildPieceSequence, WorkerBuiltElement } from '../BuildSequencePrimitives';

// Shared module-level GPU geometries for repeated roof/facade battens, gutter hooks, ladder rungs & window hardware
const SHARED_ENVELOPE_GEOMS = {
  gutterHook: new THREE.BoxGeometry(0.022, 0.09, 0.13),
  ladderRung: new THREE.BoxGeometry(0.42, 0.022, 0.025),
  battenFront: new THREE.BoxGeometry(0.048, 4.15, 0.023),
  battenSide: new THREE.BoxGeometry(0.023, 4.15, 0.048),
  roofBatten: new THREE.BoxGeometry(10.52, 0.036, 0.048),
  counterBatten: new THREE.BoxGeometry(0.048, 0.036, 5.18),
  tileCourse: new THREE.BoxGeometry(10.6, 0.034, 0.415),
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
  sealStart: number;
  sealEnd: number;
  trimStart: number;
  trimEnd: number;
}> = ({ position, rotationY = 0, width, height, mats, animWindow, sealStart, sealEnd, trimStart, trimEnd }) => {
  const frameT = 0.064;
  const sashT = 0.034;
  const depth = 0.14;
  const shimOffsetX = Math.max(0.16, width / 2 - 0.14);
  const screwY = Math.max(0.2, height / 2 - 0.22);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* 11.1A Load-Bearing Support Shims (Bæreklosser) seated on lower rough sill BEFORE frame drops! */}
      <mesh position={[-shimOffsetX, -height / 2 - 0.008, 0]} geometry={SHARED_ENVELOPE_GEOMS.winShim} material={mats.windowFrame} />
      <mesh position={[shimOffsetX, -height / 2 - 0.008, 0]} geometry={SHARED_ENVELOPE_GEOMS.winShim} material={mats.windowFrame} />

      {/* 11.1B Outer Frame (Karm) + Recessed Opening Sash (Ramme) + 7,5×112 Frame Screws + Hinges + 3-Pane Glass */}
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
      {/* 4 Adjustable 7,5×112 mm Frame Screws (Karmskruer m/hylse) anchoring side jambs into rough timber framing */}
      {[-1, 1].map((sx) =>
        [-screwY, screwY].map((sy, si) => (
          <mesh
            key={`ks-${sx}-${si}`}
            position={[sx * (width / 2 - 0.01), sy, -0.01]}
            rotation={[0, 0, Math.PI / 2]}
            geometry={SHARED_ENVELOPE_GEOMS.winFrameScrew}
            material={mats.boltSteel}
          />
        ))
      )}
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

      {/* 11.2 3-Stage Perimeter Seal (Byggforsk 523.701): Mineral Wool Insulation Core + Green Exterior Wind Tape + Blue Interior Vapor Tape! */}
      <WorkerBuiltElement start={sealStart} end={sealEnd} active={animWindow} seatOffset={[0, 0, 0.04]}>
        {/* Yellow mineral wool insulation packed into 15 mm perimeter joint (Dytteull) */}
        <mesh position={[0, height / 2 + 0.008, 0]} material={mats.insulation}>
          <boxGeometry args={[width + 0.028, 0.016, 0.11]} />
        </mesh>
        <mesh position={[0, -height / 2 - 0.008, 0]} material={mats.insulation}>
          <boxGeometry args={[width + 0.028, 0.016, 0.11]} />
        </mesh>
        <mesh position={[-width / 2 - 0.008, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.016, height + 0.02, 0.11]} />
        </mesh>
        <mesh position={[width / 2 + 0.008, 0, 0]} material={mats.insulation}>
          <boxGeometry args={[0.016, height + 0.02, 0.11]} />
        </mesh>
        {/* Exterior green wind-barrier tape sealing all 4 sides of frame to GU-X wind barrier (incl. bottom sill-pan tape, Byggforsk 523.701!) */}
        <mesh position={[0, height / 2 + 0.018, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[width + 0.07, 0.042, 0.004]} />
        </mesh>
        <mesh position={[0, -height / 2 - 0.018, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[width + 0.07, 0.042, 0.004]} />
        </mesh>
        <mesh position={[-width / 2 - 0.018, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.042, height + 0.05, 0.004]} />
        </mesh>
        <mesh position={[width / 2 + 0.018, 0, 0.072]} material={mats.tapeGreen}>
          <boxGeometry args={[0.042, height + 0.05, 0.004]} />
        </mesh>
        {/* Interior blue vapor-barrier tape sealing all 4 sides on warm side of frame (incl. critical top header against rising warm humid air, Byggforsk 523.701!) */}
        <mesh position={[0, height / 2 + 0.016, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[width + 0.06, 0.036, 0.004]} />
        </mesh>
        <mesh position={[0, -height / 2 - 0.016, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[width + 0.06, 0.036, 0.004]} />
        </mesh>
        <mesh position={[-width / 2 - 0.016, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.036, height + 0.04, 0.004]} />
        </mesh>
        <mesh position={[width / 2 + 0.016, 0, -0.072]} material={mats.radonMembrane}>
          <boxGeometry args={[0.036, height + 0.04, 0.004]} />
        </mesh>
      </WorkerBuiltElement>

      {/* 11.4 Installed STRICTLY AFTER 3-stage seal: 15° Aluminum Drip Sill (m/endeoppbrett + dryppnese), Exterior White Casings, Top Z-Flashing & Interior Sill! */}
      <WorkerBuiltElement start={trimStart} end={trimEnd} active={animWindow} seatOffset={[0, 0.06, 0.06]}>
        {/* 15° Sloped Aluminum Sill Flashing (Vannbrettbeslag) with front drip lip & left/right end upstands (endeoppbrett) */}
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
        {/* Crisp White Exterior Window Trim Casings (Omramming / Gerikter — stopping cleanly above 15° sill!) */}
        <mesh position={[0, height / 2 + 0.048, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[width + 0.2, 0.095, 0.028]} />
        </mesh>
        <mesh position={[-width / 2 - 0.048, 0.008, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, height, 0.028]} />
        </mesh>
        <mesh position={[width / 2 + 0.048, 0.008, 0.098]} material={mats.trimWhite} castShadow>
          <boxGeometry args={[0.095, height, 0.028]} />
        </mesh>
        {/* Dark Aluminum Head Drip Flashing (Overbeslag / Z-beslag) over top exterior casing */}
        <mesh position={[0, height / 2 + 0.102, 0.112]} rotation={[0.2, 0, 0]} material={mats.roofMetal} castShadow>
          <boxGeometry args={[width + 0.22, 0.012, 0.098]} />
        </mesh>
        {/* Interior White Window Sill Ledge (Innvendig vindusbrett / utforing) */}
        <mesh position={[0, -height / 2 + 0.01, -0.09]} material={mats.trimWhite}>
          <boxGeometry args={[width + 0.06, 0.024, 0.14]} />
        </mesh>
      </WorkerBuiltElement>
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
            {/* 9.1 Diffusjonsåpent forenklet undertak unrolled (0.00..0.11) + windproof taped overlap seams (0.11..0.22) by Lars */}
            <WorkerBuiltElement start={0.0} end={0.11} active={anim9} unrollAxis="x" origin={[-5.3, ridgeY, 0]}>
              {([1, -1] as const).map((side) => (
                <mesh
                  key={`ut-${side}`}
                  position={getSlopePos(side, 0.11)}
                  rotation={[side * pitchRad, 0, 0]}
                  material={mats.underlayment}
                >
                  <boxGeometry args={[roofLengthX, 0.008, rafterLen]} />
                </mesh>
              ))}
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.11} end={0.22} active={anim9} unrollAxis="x" origin={[-5.3, ridgeY, 0]}>
              {([1, -1] as const).map((side) => (
                <React.Fragment key={`utape-g-${side}`}>
                  {[1.6, 3.4].map((td, ti) => {
                    const tz = side * (td * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.116);
                    const ty = ridgeY - td * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.116;
                    return (
                      <mesh key={`utape-${side}-${ti}`} position={[0, ty, tz]} rotation={[side * pitchRad, 0, 0]} material={mats.tapeGreen}>
                        <boxGeometry args={[roofLengthX, 0.004, 0.055]} />
                      </mesh>
                    );
                  })}
                </React.Fragment>
              ))}
            </WorkerBuiltElement>

            {/* 9.2 Sløyfer 36×48 nailed piece-by-piece (0.22..0.34), Forkantbord/Takfotbeslag/Fuglebånd (0.22..0.38 Eirik) & Mønelekt (0.44..0.52 Lars) */}
            {counterBattenXs.map((rx, idx) => (
              <BuildPieceSequence
                key={`sl-seq-${rx}`}
                start={0.22}
                end={0.34}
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
            <WorkerBuiltElement start={0.22} end={0.38} active={anim9} seatOffset={[0, 0.08, 0]}>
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
            <WorkerBuiltElement start={0.44} end={0.52} active={anim9} seatOffset={[0, 0.09, 0]}>
              <mesh position={[0, ridgeY + 0.18, 0]} material={mats.spruceWood}>
                <boxGeometry args={[roofLengthX, 0.048, 0.055]} />
              </mesh>
            </WorkerBuiltElement>

            {battenOffsets.map((dist, idx) => (
              <BuildPieceSequence
                key={`tl-row-${idx}`}
                start={0.32}
                end={0.52}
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

            {/* 9.3A Overlapping 3D Concrete Roof Tile Courses laid COURSE-BY-COURSE from eaves UP to ridge! */}
            {battenOffsets.map((dist, idx) => (
              <BuildPieceSequence
                key={`tile-course-${idx}`}
                start={0.52}
                end={0.76}
                index={idx}
                total={battenOffsets.length}
                active={anim9}
                dropY={0.11}
              >
                {([1, -1] as const).map((side) => {
                  const z = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.218);
                  const y = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.218;
                  return (
                    <mesh
                      key={`rt-${side}-${idx}`}
                      position={[0, y, z]}
                      rotation={[side * (pitchRad - 0.055), 0, 0]}
                      geometry={SHARED_ENVELOPE_GEOMS.tileCourse}
                      material={mats.roofTile}
                      castShadow
                      receiveShadow
                    />
                  );
                })}
              </BuildPieceSequence>
            ))}

            {/* 9.3B Rain Gutters & Hoppers mounted by Eirik (0.52..0.76) + Ridge Roll, 26 Ridge Cap Tiles & Bargeboards by Lars (0.72..0.84) */}
            <WorkerBuiltElement start={0.52} end={0.76} active={anim9} seatOffset={[0, 0.08, 0]}>
              {([1, -1] as const).map((side) => (
                <group key={`gut-${side}`}>
                  <mesh position={[0, eavesTipY + 0.02, side * (totalRun + 0.1)]} rotation={[0, 0, Math.PI / 2]} material={mats.roofMetal} castShadow>
                    <cylinderGeometry args={[0.065, 0.065, roofLengthX + 0.1, 12, 1, false, 0, Math.PI]} />
                  </mesh>
                  {[-roofLengthX / 2 - 0.05, roofLengthX / 2 + 0.05].map((ex, ei) => (
                    <mesh key={`gec-${side}-${ei}`} position={[ex, eavesTipY + 0.02, side * (totalRun + 0.1)]} material={mats.roofMetal}>
                      <boxGeometry args={[0.015, 0.075, 0.13]} />
                    </mesh>
                  ))}
                  {[-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8].map((hx) => (
                    <mesh
                      key={`gh-${side}-${hx}`}
                      position={[hx, eavesTipY + 0.03, side * (totalRun + 0.095)]}
                      geometry={SHARED_ENVELOPE_GEOMS.gutterHook}
                      material={mats.roofMetal}
                    />
                  ))}
                </group>
              ))}
              {[
                { x: 4.92, side: 1 as const },
                { x: -4.92, side: -1 as const },
              ].map((d, idx) => (
                <mesh key={`hopper-${idx}`} position={[d.x, eavesTipY - 0.03, d.side * (totalRun + 0.1)]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.065, 0.044, 0.14, 12]} />
                </mesh>
              ))}
            </WorkerBuiltElement>

            <WorkerBuiltElement start={0.72} end={0.84} active={anim9} seatOffset={[0, 0.1, 0]}>
              <mesh position={[0, ridgeY + 0.215, 0]} material={mats.roofMetal}>
                <boxGeometry args={[roofLengthX + 0.02, 0.03, 0.28]} />
              </mesh>
              {ridgeCapXs.map((rx, ri) => (
                <mesh
                  key={`rcap-${ri}`}
                  position={[rx, ridgeY + 0.175 + (ri % 2) * 0.005, 0]}
                  rotation={[0, 0, Math.PI / 2]}
                  geometry={SHARED_ENVELOPE_GEOMS.ridgeCapTile}
                  material={mats.roofTile}
                  castShadow
                />
              ))}
              {[-roofLengthX / 2, roofLengthX / 2].map((ax, ai) => (
                <mesh key={`apex-${ai}`} position={[ax, ridgeY + 0.24, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.11, 0.24, 0.36]} />
                </mesh>
              ))}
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
              {/* Insulated Ø110 Radon Exhaust Roof Stack & Rain Cowl (Radonhatt + snøbryter, Byggforsk 520.706 / TEK17 § 13-5) aligned directly over Step 2 radon riser at X = -0.85, Z = -3.15! */}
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
              {/* Uphill V-Shaped Steel Snow Splitter (Snøbryter foran pipe, Byggforsk 544.103 / 552.135) protecting chimney flashing from North-slope snow loads */}
              <group name="chimney-snow-splitter" position={[1.2, ridgeY - 0.24 * Math.tan(pitchRad) + 0.24, -0.24]}>
                <mesh position={[-0.16, 0.06, 0]} rotation={[-pitchRad, -0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.19, 0.03]} />
                </mesh>
                <mesh position={[0.16, 0.06, 0]} rotation={[-pitchRad, 0.52, 0]} material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.38, 0.19, 0.03]} />
                </mesh>
              </group>
              {[-roofLengthX / 2, roofLengthX / 2].map((vx) =>
                ([1, -1] as const).map((side) => {
                  const p = getSlopePos(side, 0.085);
                  const outerP = getSlopePos(side, 0.145);
                  const capP = getSlopePos(side, 0.275);
                  // Lower painted white gable soffit cleanly to -0.132 so 48×198 fly-rafters (-0.119) & 48×148 outriggers NEVER bleed through underside (Byggforsk 525.106!)
                  const soffitP = getSlopePos(side, -0.132);
                  const soffitX = vx - Math.sign(vx) * 0.23;
                  const outX = vx + Math.sign(vx) * 0.032;
                  return (
                    <React.Fragment key={`vindski-${vx}-${side}`}>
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
                    </React.Fragment>
                  );
                })
              )}
            </WorkerBuiltElement>

            {/* 9.4 Full-Width Front Snow Guards covering entrance & front living zone (Byggforsk 544.103 / TEK17 § 10-3, Lars 0.84..0.92) & Roof Ladder + Bridge (Lars 0.92..1.00) */}
            <WorkerBuiltElement start={0.84} end={0.92} active={anim9} seatOffset={[0, 0.1, 0]}>
              <group name="snow-guards">
                {[0.25, 0.34].map((hOff, idx) => (
                  <mesh
                    key={`sg-${idx}`}
                    position={[-0.25, eavesTipY + hOff + 0.38, totalRun - 0.55]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.018, 0.018, 7.9, 8]} />
                  </mesh>
                ))}
                {[-3.9, -2.7, -1.5, -0.3, 0.9, 2.1, 3.3].map((bx) => (
                  <mesh
                    key={`sgb-${bx}`}
                    position={[bx, eavesTipY + 0.62, totalRun - 0.56]}
                    rotation={[pitchRad, 0, 0]}
                    geometry={SHARED_ENVELOPE_GEOMS.snowBracket}
                    material={mats.roofMetal}
                  />
                ))}
              </group>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.92} end={1.0} active={anim9} seatOffset={[0, 0.1, 0]}>
              <group name="roof-ladder" position={[1.85, 0, 0]}>
                {[-0.2, 0.2].map((lx) => {
                  const p = getSlopePos(1, 0.28);
                  return (
                    <mesh key={`rl-${lx}`} position={[lx, p[1], p[2]]} rotation={[pitchRad, 0, 0]} material={mats.roofMetal}>
                      <boxGeometry args={[0.028, 0.04, rafterLen - 0.5]} />
                    </mesh>
                  );
                })}
                {LADDER_RUNG_INDICES.map((idx) => {
                  const d = 0.6 + idx * 0.36;
                  const z = d * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.28;
                  const y = ridgeY - d * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.28;
                  return (
                    <mesh key={`rung-${idx}`} position={[0, y, z]} geometry={SHARED_ENVELOPE_GEOMS.ladderRung} material={mats.roofMetal} />
                  );
                })}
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
                </group>
              </group>
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 10: Vindsperre -> Musebånd -> Luftespalte -> Kledning        */}
      {/* ================================================================= */}
      {step >= 10 && layers.membranes && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          {/* 10.1 Wind barrier plates & acrylic seam tape built 1:1 on all 4 facades (Front=Eirik, East=Lars, Back=Henrik, West=Oskar)! */}
          <group name="step-10-wind-barrier">
            <WorkerBuiltElement start={0.0} end={0.17} active={anim10} seatOffset={[0, 0, 0.08]}>
              <mesh position={[0, 0.02, 3.902]} geometry={wallGeoms.frontWB} material={mats.windBarrier} />
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.17} end={0.34} active={anim10} seatOffset={[0, 0, 0.04]}>
              {[-3.6, -2.4, 0.0, 2.4, 4.35].map((x) => (
                <mesh key={`tape-f-${x}`} position={[x, 2.1, 3.918]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeFront} material={mats.tapeGreen} />
              ))}
              {[
                { pos: [1.6, 1.475, 3.919] as [number, number, number], w: 1.4, h: 1.25 },
                { pos: [3.4, 1.475, 3.919] as [number, number, number], w: 1.4, h: 1.25 },
              ].map((wt, wi) => (
                <group key={`wtape-f-${wi}`} position={wt.pos}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </group>
              ))}
            </WorkerBuiltElement>

            <WorkerBuiltElement start={0.0} end={0.34} active={anim10} seatOffset={[0.08, 0, 0]}>
              <mesh position={[4.802, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={wallGeoms.eastWB} material={mats.windBarrier} />
              {/* Vertical cc 1200 mm GU-X Wind-Barrier Acrylic Seam Tape on East Wall (Byggforsk 523.255 / 542.101!) */}
              {[-2.4, -1.2, 1.2, 2.4].map((tz) => (
                <mesh key={`tape-e-${tz}`} position={[4.806, 2.1, tz]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeSide} material={mats.tapeGreen} />
              ))}
              {[
                { pos: [4.819, 1.475, 0] as [number, number, number], w: 1.6, h: 1.25 },
                { pos: [4.819, 4.09, 0] as [number, number, number], w: 1.12, h: 1.22 },
              ].map((wt, wi) => (
                <group key={`wtape-e-${wi}`} position={wt.pos} rotation={[0, Math.PI / 2, 0]}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </group>
              ))}
            </WorkerBuiltElement>

            <WorkerBuiltElement start={0.0} end={0.34} active={anim10} seatOffset={[0, 0, -0.08]}>
              <mesh position={[0, 0.02, -3.914]} geometry={wallGeoms.backWB} material={mats.windBarrier} />
              {/* Vertical cc 1200 mm GU-X Wind-Barrier Acrylic Seam Tape on Back/North Wall (Byggforsk 523.255!) */}
              {[-3.9, -1.8, -0.6, 0.6, 3.6].map((tx) => (
                <mesh key={`tape-b-${tx}`} position={[tx, 2.1, -3.918]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeFront} material={mats.tapeGreen} />
              ))}
              {[
                { pos: [2.0, 1.55, -3.919] as [number, number, number], w: 1.6, h: 1.1 },
                { pos: [-3.1, 1.7, -3.919] as [number, number, number], w: 0.8, h: 0.8 },
              ].map((wt, wi) => (
                <group key={`wtape-b-${wi}`} position={wt.pos} rotation={[0, Math.PI, 0]}>
                  <mesh position={[0, wt.h / 2 + 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                  <mesh position={[0, -wt.h / 2 - 0.028, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[wt.w + 0.12, 0.06, 0.005]} />
                  </mesh>
                  <mesh position={[-wt.w / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                  <mesh position={[wt.w / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                    <boxGeometry args={[0.06, wt.h + 0.08, 0.005]} />
                  </mesh>
                </group>
              ))}
            </WorkerBuiltElement>

            <WorkerBuiltElement start={0.0} end={0.34} active={anim10} seatOffset={[-0.08, 0, 0]}>
              <mesh position={[-4.814, 0.02, 0]} rotation={[0, -Math.PI / 2, 0]} geometry={wallGeoms.westWB} material={mats.windBarrier} />
              {/* Vertical cc 1200 mm GU-X Wind-Barrier Acrylic Seam Tape on West Wall (proud of outer face X = -4.826, Byggforsk 523.255!) */}
              {[-2.4, -1.2, 1.2, 2.4].map((tz) => (
                <mesh key={`tape-w-${tz}`} position={[-4.829, 2.1, tz]} geometry={SHARED_ENVELOPE_GEOMS.wbSeamTapeSide} material={mats.tapeGreen} />
              ))}
              <group position={[-4.829, 4.09, 0]} rotation={[0, -Math.PI / 2, 0]}>
                <mesh position={[0, 1.22 / 2 + 0.028, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.12 + 0.12, 0.06, 0.005]} />
                </mesh>
                <mesh position={[0, -1.22 / 2 - 0.028, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.12 + 0.12, 0.06, 0.005]} />
                </mesh>
                <mesh position={[-1.12 / 2 - 0.028, 0, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 1.22 + 0.08, 0.005]} />
                </mesh>
                <mesh position={[1.12 / 2 + 0.028, 0, 0]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 1.22 + 0.08, 0.005]} />
                </mesh>
              </group>
            </WorkerBuiltElement>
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

            {/* 10.4 Front Cladding (Eirik 0.72..0.86) + Front Corner Trims & Downspout (Eirik 0.86..1.00) */}
            <WorkerBuiltElement start={0.72} end={0.86} active={anim10} seatOffset={[0, 0, 0.08]}>
              <mesh position={[0, 0.02, 3.942]} geometry={wallGeoms.frontClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[0, 0.01, 3.975]} rotation={[0.25, 0, 0]} material={mats.roofMetal}>
                <boxGeometry args={[9.78, 0.012, 0.065]} />
              </mesh>
            </WorkerBuiltElement>
            <WorkerBuiltElement start={0.86} end={1.0} active={anim10} seatOffset={[0, 0, 0.08]}>
              {[
                [4.86, 3.96],
                [-4.86, 3.96],
              ].map(([cx, cz], i) => (
                <mesh key={`ct-f-${i}`} position={[cx, 2.12, cz]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.14, 4.24, 0.14]} />
                </mesh>
              ))}
              <group>
                <mesh position={[4.92, eavesTipY - 0.18, 4.02 + 0.28]} rotation={[0.85, 0, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 0.72, 10]} />
                </mesh>
                <mesh position={[4.92, 1.72, 4.02]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 3.96, 10]} />
                </mesh>
                {[0.7, 2.0, 3.3].map((cy) => (
                  <mesh key={`cl-f-${cy}`} position={[4.92, cy, 4.02 - 0.03]} geometry={SHARED_ENVELOPE_GEOMS.downspoutClamp} material={mats.roofMetal} />
                ))}
                <mesh position={[4.92, -0.24, 4.02 + 0.1]} rotation={[-0.9, 0, 0]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.044, 0.046, 0.26, 10]} />
                </mesh>
                {/* Sloped 1,1 m Concrete Rainwater Splash Channel (Takvannsrenne, Byggforsk 514.221) carrying SE roof runoff away from ringmur! */}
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
              </group>
            </WorkerBuiltElement>

            {/* 10.4 East Gable Cladding + Drip Board & Gable Vent -> Lars (0.72..1.00) */}
            <WorkerBuiltElement start={0.72} end={1.0} active={anim10} seatOffset={[0.08, 0, 0]}>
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
              <group position={[4.88, 5.95, 0]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.036, 0.26, 0.26]} />
                </mesh>
                {[-0.075, -0.025, 0.025, 0.075].map((ly, li) => (
                  <mesh key={`gvl-e-${li}`} position={[0.018, ly, 0]} rotation={[0, 0, 0.38]} geometry={SHARED_ENVELOPE_GEOMS.gableVentLouver} material={mats.windowFrame} />
                ))}
              </group>
            </WorkerBuiltElement>

            {/* 10.4 Back Cladding + Corner Trims + Back-West Downspout -> Henrik (0.72..1.00) */}
            <WorkerBuiltElement start={0.72} end={1.0} active={anim10} seatOffset={[0, 0, -0.08]}>
              <mesh position={[0, 0.02, -3.966]} geometry={wallGeoms.backClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[0, 0.01, -3.975]} rotation={[-0.25, 0, 0]} material={mats.roofMetal}>
                <boxGeometry args={[9.78, 0.012, 0.065]} />
              </mesh>
              {[
                [4.86, -3.96],
                [-4.86, -3.96],
              ].map(([cx, cz], i) => (
                <mesh key={`ct-b-${i}`} position={[cx, 2.12, cz]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.14, 4.24, 0.14]} />
                </mesh>
              ))}
              <group>
                <mesh position={[-4.92, eavesTipY - 0.18, -4.02 - 0.28]} rotation={[-0.85, 0, 0]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 0.72, 10]} />
                </mesh>
                <mesh position={[-4.92, 1.72, -4.02]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.044, 0.044, 3.96, 10]} />
                </mesh>
                {[0.7, 2.0, 3.3].map((cy) => (
                  <mesh key={`cl-b-${cy}`} position={[-4.92, cy, -4.02 + 0.03]} geometry={SHARED_ENVELOPE_GEOMS.downspoutClamp} material={mats.roofMetal} />
                ))}
                <mesh position={[-4.92, -0.24, -4.02 - 0.1]} rotation={[0.9, 0, 0]} material={mats.roofMetal}>
                  <cylinderGeometry args={[0.044, 0.046, 0.26, 10]} />
                </mesh>
                {/* Sloped 1,1 m Concrete Rainwater Splash Channel (Takvannsrenne, Byggforsk 514.221) carrying NW roof runoff away from ringmur! */}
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
              </group>
            </WorkerBuiltElement>

            {/* 10.4 West Gable Cladding + Drip Board & Gable Vent -> Oskar (0.72..1.00) */}
            <WorkerBuiltElement start={0.72} end={1.0} active={anim10} seatOffset={[-0.08, 0, 0]}>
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
              <group position={[-4.88, 5.95, 0]}>
                <mesh material={mats.roofMetal} castShadow>
                  <boxGeometry args={[0.036, 0.26, 0.26]} />
                </mesh>
                {[-0.075, -0.025, 0.025, 0.075].map((ly, li) => (
                  <mesh key={`gvl-w-${li}`} position={[-0.018, ly, 0]} rotation={[0, 0, -0.38]} geometry={SHARED_ENVELOPE_GEOMS.gableVentLouver} material={mats.windowFrame} />
                ))}
              </group>
            </WorkerBuiltElement>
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
              <WorkerBuiltElement
                key={`win-${idx}`}
                start={w.frameStart}
                end={w.frameEnd}
                active={anim11}
                seatOffset={w.seatOffset}
              >
                <Tek17Window
                  position={w.pos}
                  rotationY={w.rotY}
                  width={w.w}
                  height={w.h}
                  mats={mats}
                  animWindow={anim11}
                  sealStart={w.sealStart}
                  sealEnd={w.sealEnd}
                  trimStart={w.trimStart}
                  trimEnd={w.trimEnd}
                />
              </WorkerBuiltElement>
            ))}

            {/* 11.3 Main Entrance Door (HC threshold ≤ 25 mm) -> Eirik & Lars (0.64..0.80) */}
            <WorkerBuiltElement start={0.64} end={0.8} active={anim11} seatOffset={[0, 0.06, 0.1]}>
              <group position={[-1.2, 1.06, 3.89]}>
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
                {/* 3-Stage Perimeter Door Frame Seal (Dytteull + Exterior Wind Tape + Interior Vapor Tape, Byggforsk 523.701!) */}
                <mesh position={[0, 1.055, 0]} material={mats.insulation}>
                  <boxGeometry args={[1.03, 0.018, 0.11]} />
                </mesh>
                <mesh position={[-0.515, 0, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.018, 2.1, 0.11]} />
                </mesh>
                <mesh position={[0.515, 0, 0]} material={mats.insulation}>
                  <boxGeometry args={[0.018, 2.1, 0.11]} />
                </mesh>
                <mesh position={[0, 1.06, 0.072]} material={mats.tapeGreen}>
                  <boxGeometry args={[1.08, 0.04, 0.004]} />
                </mesh>
                <mesh position={[-0.515, 0, 0.072]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.04, 2.12, 0.004]} />
                </mesh>
                <mesh position={[0.515, 0, 0.072]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.04, 2.12, 0.004]} />
                </mesh>
                <mesh position={[0, 1.055, -0.072]} material={mats.radonMembrane}>
                  <boxGeometry args={[1.08, 0.038, 0.004]} />
                </mesh>
                <mesh position={[-0.515, 0, -0.072]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.038, 2.12, 0.004]} />
                </mesh>
                <mesh position={[0.515, 0, -0.072]} material={mats.radonMembrane}>
                  <boxGeometry args={[0.038, 2.12, 0.004]} />
                </mesh>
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
                {step < 16 && (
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
                )}
              </group>
              {/* Twin Matching Modern Up/Down Facade Wall Sconce Lamps flanking Front Living Room Windows (100% cutaway-clipped!) */}
              {[0.45, 4.48].map((lx, li) => (
                <group key={`fsconce-${li}`} position={[lx, 1.84, 4.015]}>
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
              ))}
            </WorkerBuiltElement>
          </group>
        </StepGroup>
      )}
    </group>
  );
};
