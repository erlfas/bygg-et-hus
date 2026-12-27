import React, { useMemo } from 'react';
import * as THREE from 'three';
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
  animFlashing: boolean;
}> = ({ position, rotationY = 0, width, height, mats, animFlashing }) => {
  const frameT = 0.065;
  const depth = 0.14;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, height / 2 - frameT / 2, 0]} material={mats.windowFrame} castShadow>
        <boxGeometry args={[width, frameT, depth]} />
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
      {width >= 1.2 && (
        <mesh position={[0, 0, 0]} material={mats.windowFrame}>
          <boxGeometry args={[0.045, height - frameT * 2, depth * 0.85]} />
        </mesh>
      )}
      <mesh position={[0, 0, 0]} material={mats.windowGlass}>
        <boxGeometry args={[width - frameT * 2, height - frameT * 2, 0.036]} />
      </mesh>

      {/* Phase 11.3: Aluminum Water Drip Flashing (Vannbrettbeslag + Overbeslag) installed AFTER window! */}
      <BuildPhaseWindow start={0.78} end={1.0} active={animFlashing} style="drop" distance={0.14}>
        <mesh position={[0, -height / 2 - 0.015, 0.085]} rotation={[0.26, 0, 0]} material={mats.roofMetal} castShadow>
          <boxGeometry args={[width + 0.06, 0.012, 0.15]} />
        </mesh>
        <mesh position={[0, height / 2 + 0.015, 0.075]} rotation={[0.2, 0, 0]} material={mats.roofMetal}>
          <boxGeometry args={[width + 0.06, 0.01, 0.12]} />
        </mesh>
      </BuildPhaseWindow>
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

  // Horizontal roof battens ordered from eaves UP to ridge (real Norwegian installation order!)
  const battenOffsets = useMemo(() => {
    const arr: number[] = [];
    for (let d = rafterLen - 0.25; d >= 0.25; d -= 0.36) arr.push(d);
    return arr;
  }, [rafterLen]);

  const eavesTipY = ridgeY - totalRun * Math.tan(pitchRad);

  const anim9 = workersEnabled && step === 9;
  const anim10 = workersEnabled && step === 10;
  const anim11 = workersEnabled && step === 11;

  const windowSpecs: {
    pos: [number, number, number];
    rotY?: number;
    w: number;
    h: number;
  }[] = [
    { pos: [1.6, 1.475, 3.88], w: 1.4, h: 1.25 },
    { pos: [3.4, 1.475, 3.88], w: 1.4, h: 1.25 },
    { pos: [4.78, 1.475, 0], rotY: Math.PI / 2, w: 1.6, h: 1.25 },
    { pos: [4.78, 4.09, 0], rotY: Math.PI / 2, w: 1.12, h: 1.22 },
    { pos: [2.0, 1.55, -3.88], rotY: Math.PI, w: 1.6, h: 1.1 },
    { pos: [-3.1, 1.7, -3.88], rotY: Math.PI, w: 0.8, h: 0.8 },
    { pos: [-4.78, 4.09, 0], rotY: -Math.PI / 2, w: 1.12, h: 1.22 },
  ];

  return (
    <group name="envelope-phase">
      {/* ================================================================= */}
      {/* STEG 9: Undertak -> Sløyfer & Lekter -> Takstein -> Snøfangere    */}
      {/* ================================================================= */}
      {step >= 9 && layers.roof && (
        <StepGroup stepId={9} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-9-roofing">
            {/* 9.1 Diffusjonsåpent forenklet undertak */}
            <BuildPhaseWindow start={0.0} end={0.24} active={anim9} style="scaleX">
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
            </BuildPhaseWindow>

            {/* 9.2 Sløyfer 36×48 along rafters & Taklekter cc 340 bottom-to-top! */}
            <BuildPhaseWindow start={0.24} end={0.38} active={anim9} style="drop" distance={0.25}>
              {([1, -1] as const).map((side) =>
                [-4.8, -3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6, 4.8].map((rx) => {
                  const p = getSlopePos(side, 0.135);
                  return (
                    <mesh
                      key={`sl-${side}-${rx}`}
                      position={[rx, p[1], p[2]]}
                      rotation={[side * pitchRad, 0, 0]}
                      material={mats.spruceWood}
                    >
                      <boxGeometry args={[0.048, 0.036, rafterLen]} />
                    </mesh>
                  );
                })
              )}
            </BuildPhaseWindow>

            {battenOffsets.map((dist, idx) => (
              <BuildPieceSequence
                key={`tl-row-${idx}`}
                start={0.34}
                end={0.54}
                index={idx}
                total={battenOffsets.length}
                active={anim9}
                dropY={0.22}
              >
                {([1, -1] as const).map((side) => {
                  const z = side * (dist * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.17);
                  const y = ridgeY - dist * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.17;
                  return (
                    <mesh
                      key={`tl-${side}-${idx}`}
                      position={[0, y, z]}
                      rotation={[side * pitchRad, 0, 0]}
                      material={mats.spruceWood}
                    >
                      <boxGeometry args={[roofLengthX - 0.08, 0.036, 0.048]} />
                    </mesh>
                  );
                })}
              </BuildPieceSequence>
            ))}

            {/* 9.3 Betongtakstein, Mønepanner, Vindskier, Takrenner & Nedløpsrør */}
            <BuildPhaseWindow start={0.54} end={0.82} active={anim9} style="drop" distance={0.35}>
              {([1, -1] as const).map((side) => (
                <group key={`rt-${side}`}>
                  <mesh
                    position={getSlopePos(side, 0.215)}
                    rotation={[side * pitchRad, 0, 0]}
                    material={mats.roofTile}
                    castShadow
                    receiveShadow
                  >
                    <boxGeometry args={[roofLengthX, 0.045, rafterLen]} />
                  </mesh>
                  <mesh
                    position={[0, eavesTipY + 0.02, side * (totalRun + 0.1)]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.065, 0.065, roofLengthX + 0.1, 12, 1, false, 0, Math.PI]} />
                  </mesh>
                </group>
              ))}
              <mesh position={[0, ridgeY + 0.25, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.roofTile} castShadow>
                <cylinderGeometry args={[0.11, 0.11, roofLengthX + 0.06, 10, 1, false, 0, Math.PI]} />
              </mesh>
              {[-roofLengthX / 2, roofLengthX / 2].map((vx) =>
                ([1, -1] as const).map((side) => {
                  const p = getSlopePos(side, 0.15);
                  return (
                    <mesh
                      key={`vindski-${vx}-${side}`}
                      position={[vx, p[1], p[2]]}
                      rotation={[side * pitchRad, 0, 0]}
                      material={mats.trimWhite}
                      castShadow
                    >
                      <boxGeometry args={[0.045, 0.24, rafterLen + 0.06]} />
                    </mesh>
                  );
                })
              )}
              {[
                [4.95, 4.02],
                [-4.95, -4.02],
              ].map(([dx, dz], idx) => (
                <mesh key={`ds-${idx}`} position={[dx, 2.0, dz]} material={mats.roofMetal} castShadow>
                  <cylinderGeometry args={[0.045, 0.045, 4.1, 10]} />
                </mesh>
              ))}
            </BuildPhaseWindow>

            {/* 9.4 Snow Guards (§ 10-3) & Roof Ladder (§ 12-18) installed LAST! */}
            <BuildPhaseWindow start={0.82} end={1.0} active={anim9} style="drop" distance={0.28}>
              <group name="snow-guards">
                {[0.25, 0.34].map((hOff, idx) => (
                  <mesh
                    key={`sg-${idx}`}
                    position={[-0.6, eavesTipY + hOff + 0.38, totalRun - 0.55]}
                    rotation={[0, 0, Math.PI / 2]}
                    material={mats.roofMetal}
                    castShadow
                  >
                    <cylinderGeometry args={[0.018, 0.018, 6.2, 8]} />
                  </mesh>
                ))}
                {[-3.4, -2.2, -1.0, 0.2, 1.4, 2.2].map((bx) => (
                  <mesh
                    key={`sgb-${bx}`}
                    position={[bx, eavesTipY + 0.62, totalRun - 0.56]}
                    rotation={[pitchRad, 0, 0]}
                    material={mats.roofMetal}
                  >
                    <boxGeometry args={[0.025, 0.22, 0.06]} />
                  </mesh>
                ))}
              </group>
              <group name="roof-ladder" position={[1.85, 0, 0]}>
                {[-0.2, 0.2].map((lx) => {
                  const p = getSlopePos(1, 0.28);
                  return (
                    <mesh
                      key={`rl-${lx}`}
                      position={[lx, p[1], p[2]]}
                      rotation={[pitchRad, 0, 0]}
                      material={mats.roofMetal}
                    >
                      <boxGeometry args={[0.028, 0.04, rafterLen - 0.5]} />
                    </mesh>
                  );
                })}
                {Array.from({ length: 12 }).map((_, idx) => {
                  const d = 0.6 + idx * 0.36;
                  const z = d * Math.cos(pitchRad) + Math.sin(pitchRad) * 0.28;
                  const y = ridgeY - d * Math.sin(pitchRad) + Math.cos(pitchRad) * 0.28;
                  return (
                    <mesh key={`rung-${idx}`} position={[0, y, z]} material={mats.roofMetal}>
                      <boxGeometry args={[0.42, 0.022, 0.025]} />
                    </mesh>
                  );
                })}
              </group>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 10: Vindsperre -> Musebånd -> Luftespalte -> Kledning        */}
      {/* ================================================================= */}
      {step >= 10 && layers.membranes && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          {/* 10.1 Wind barrier plates + green acrylic seam tape */}
          <BuildPhaseWindow start={0.0} end={0.34} active={anim10} style="drop" distance={0.25}>
            <group name="step-10-wind-barrier">
              <mesh position={[0, 0.02, 3.902]} geometry={wallGeoms.frontWB} material={mats.windBarrier} />
              <mesh position={[0, 0.02, -3.914]} geometry={wallGeoms.backWB} material={mats.windBarrier} />
              <mesh
                position={[4.802, 0.02, 0]}
                rotation={[0, -Math.PI / 2, 0]}
                geometry={wallGeoms.eastWB}
                material={mats.windBarrier}
              />
              <mesh
                position={[-4.814, 0.02, 0]}
                rotation={[0, -Math.PI / 2, 0]}
                geometry={wallGeoms.westWB}
                material={mats.windBarrier}
              />
              {[-3.6, -2.4, 0.0, 2.4, 3.6].map((x) => (
                <mesh key={`tape-f-${x}`} position={[x, 2.1, 3.918]} material={mats.tapeGreen}>
                  <boxGeometry args={[0.06, 4.1, 0.004]} />
                </mesh>
              ))}
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {/* 10.2 Perforated Steel Mouse Guard (Musebånd) */}
      {step >= 10 && layers.fasteners && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.34} end={0.54} active={anim10} style="scaleX">
            <group name="step-10-museband">
              <mesh position={[0, 0.04, 3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[9.72, 0.05, 0.032]} />
              </mesh>
              <mesh position={[0, 0.04, -3.93]} material={mats.galvanizedSteel}>
                <boxGeometry args={[9.72, 0.05, 0.032]} />
              </mesh>
              <mesh position={[4.83, 0.04, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.032, 0.05, 7.86]} />
              </mesh>
              <mesh position={[-4.83, 0.04, 0]} material={mats.galvanizedSteel}>
                <boxGeometry args={[0.032, 0.05, 7.86]} />
              </mesh>
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {/* 10.3 Luftespalte Battens -> 10.4 Stående Kledning & Hjørnekasser */}
      {step >= 10 && layers.envelope && (
        <StepGroup stepId={10} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-10-cladding">
            <BuildPhaseWindow start={0.54} end={0.72} active={anim10} style="drop" distance={0.22}>
              {[-4.6, -3.0, -0.4, 0.6, 4.6].map((x) => (
                <mesh key={`lb-${x}`} position={[x, 2.12, 3.928]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 4.15, 0.023]} />
                </mesh>
              ))}
            </BuildPhaseWindow>

            <BuildPhaseWindow start={0.72} end={1.0} active={anim10} style="drop" distance={0.25}>
              <mesh position={[0, 0.02, 3.942]} geometry={wallGeoms.frontClad} material={mats.cladding} castShadow receiveShadow />
              <mesh position={[0, 0.02, -3.966]} geometry={wallGeoms.backClad} material={mats.cladding} castShadow receiveShadow />
              <mesh
                position={[4.842, 0.02, 0]}
                rotation={[0, -Math.PI / 2, 0]}
                geometry={wallGeoms.eastClad}
                material={mats.cladding}
                castShadow
                receiveShadow
              />
              <mesh
                position={[-4.866, 0.02, 0]}
                rotation={[0, -Math.PI / 2, 0]}
                geometry={wallGeoms.westClad}
                material={mats.cladding}
                castShadow
                receiveShadow
              />
              {[
                [4.86, 3.96],
                [-4.86, 3.96],
                [4.86, -3.96],
                [-4.86, -3.96],
              ].map(([cx, cz], i) => (
                <mesh key={`ct-${i}`} position={[cx, 2.12, cz]} material={mats.trimWhite} castShadow>
                  <boxGeometry args={[0.14, 4.24, 0.14]} />
                </mesh>
              ))}
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 11: Vinduer (1 etter 1) -> Ytterdør -> Vannbrettbeslag       */}
      {/* ================================================================= */}
      {step >= 11 && layers.envelope && (
        <StepGroup stepId={11} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-11-windows-doors">
            {/* 11.1 Each 3-lag Energy Window installed sequentially! */}
            {windowSpecs.map((w, idx) => (
              <BuildPieceSequence
                key={`win-${idx}`}
                start={0.0}
                end={0.56}
                index={idx}
                total={windowSpecs.length}
                active={anim11}
                dropY={0.25}
              >
                <Tek17Window
                  position={w.pos}
                  rotationY={w.rotY}
                  width={w.w}
                  height={w.h}
                  mats={mats}
                  animFlashing={anim11}
                />
              </BuildPieceSequence>
            ))}

            {/* 11.2 Main Entrance Door (HC threshold ≤ 25 mm) */}
            <BuildPhaseWindow start={0.56} end={0.78} active={anim11} style="drop" distance={0.25}>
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
                <mesh position={[0, -1.03, 0.02]} material={mats.galvanizedSteel}>
                  <boxGeometry args={[1.0, 0.024, 0.18]} />
                </mesh>
                {step < 16 && (
                  <group>
                    <mesh position={[0, 0, 0]} material={mats.doorWood} castShadow>
                      <boxGeometry args={[0.91, 2.02, 0.068]} />
                    </mesh>
                    <mesh position={[0.18, 0.25, 0]} material={mats.windowGlass}>
                      <boxGeometry args={[0.18, 1.1, 0.072]} />
                    </mesh>
                    <mesh position={[-0.35, -0.05, 0.06]} material={mats.boltSteel}>
                      <boxGeometry args={[0.13, 0.025, 0.04]} />
                    </mesh>
                  </group>
                )}
              </group>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}
    </group>
  );
};
