import React, { useMemo } from 'react';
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

/**
 * Single M12×180 mm Anchor Bolt Assembly (rod + expansion sleeve + 50×50×4 square washer + lock washer + hex nut)
 */
const AnchorBoltM12: React.FC<{
  position: [number, number, number];
  mats: HouseMaterialBank;
}> = ({ position, mats }) => (
  <group position={position}>
    <mesh position={[0, -0.015, 0]} material={mats.boltSteel} castShadow>
      <cylinderGeometry args={[0.0075, 0.0075, 0.18, 10]} />
    </mesh>
    <mesh position={[0, -0.085, 0]} material={mats.galvanizedSteel}>
      <cylinderGeometry args={[0.011, 0.012, 0.042, 10]} />
    </mesh>
    <mesh position={[0, 0.055, 0]} material={mats.galvanizedSteel} castShadow>
      <boxGeometry args={[0.052, 0.006, 0.052]} />
    </mesh>
    <mesh position={[0, 0.061, 0]} material={mats.boltSteel}>
      <cylinderGeometry args={[0.014, 0.014, 0.004, 12]} />
    </mesh>
    <mesh position={[0, 0.069, 0]} material={mats.boltSteel} castShadow>
      <cylinderGeometry args={[0.014, 0.014, 0.012, 6]} />
    </mesh>
  </group>
);

const TrussAngleBracket: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  mats: HouseMaterialBank;
}> = ({ position, rotationY = 0, mats }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0.03, 0.055, 0]} material={mats.galvanizedSteel} castShadow>
      <boxGeometry args={[0.008, 0.11, 0.07]} />
    </mesh>
    <mesh position={[0.075, 0.004, 0]} material={mats.galvanizedSteel} castShadow>
      <boxGeometry args={[0.095, 0.008, 0.07]} />
    </mesh>
    {[-0.02, 0.02].map((dz, i) => (
      <React.Fragment key={i}>
        <mesh position={[0.036, 0.04, dz]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.006, 6]} />
        </mesh>
        <mesh position={[0.036, 0.08, dz]} rotation={[0, 0, Math.PI / 2]} material={mats.boltSteel}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.006, 6]} />
        </mesh>
        <mesh position={[0.075, 0.01, dz]} material={mats.boltSteel}>
          <cylinderGeometry args={[0.0045, 0.0045, 0.006, 6]} />
        </mesh>
      </React.Fragment>
    ))}
  </group>
);

const JoistHanger: React.FC<{
  position: [number, number, number];
  rotationY?: number;
  mats: HouseMaterialBank;
}> = ({ position, rotationY = 0, mats }) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    <mesh position={[0, -0.105, 0.03]} material={mats.galvanizedSteel}>
      <boxGeometry args={[0.06, 0.008, 0.065]} />
    </mesh>
    <mesh position={[-0.028, -0.02, 0.03]} material={mats.galvanizedSteel}>
      <boxGeometry args={[0.008, 0.17, 0.065]} />
    </mesh>
    <mesh position={[0.028, -0.02, 0.03]} material={mats.galvanizedSteel}>
      <boxGeometry args={[0.008, 0.17, 0.065]} />
    </mesh>
    <mesh position={[-0.048, -0.015, 0]} material={mats.galvanizedSteel}>
      <boxGeometry args={[0.036, 0.16, 0.008]} />
    </mesh>
    <mesh position={[0.048, -0.015, 0]} material={mats.galvanizedSteel}>
      <boxGeometry args={[0.036, 0.16, 0.008]} />
    </mesh>
  </group>
);

export const FramingSteps: React.FC<Props> = ({
  step,
  mats,
  layers,
  highlightNewOnly,
  workersEnabled = false,
}) => {
  const anchorBolts = useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = [];
    // Ordered right-to-left along front sill, then around East -> Back -> West
    const frontXs = [4.55, 3.95, 3.05, 2.15, 1.25, 0.35, -0.55, -1.85, -2.8, -3.7, -4.55];
    frontXs.forEach((x) => pts.push([x, 0, 3.8]));
    const sideZs = [3.65, 2.65, 1.75, 0.85, -0.05, -0.95, -1.85, -2.75, -3.65];
    sideZs.forEach((z) => pts.push([4.7, 0, z]));
    const backXs = [4.55, 3.55, 2.65, 1.75, 0.85, -0.05, -0.95, -1.85, -2.75, -3.65, -4.55];
    backXs.forEach((x) => pts.push([x, 0, -3.8]));
    sideZs.slice().reverse().forEach((z) => pts.push([-4.7, 0, z]));
    return pts;
  }, []);

  const studXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.7; x <= 4.71; x += 0.6) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

  const studZs = useMemo(() => {
    const arr: number[] = [];
    for (let z = -3.6; z <= 3.61; z += 0.6) arr.push(Number(z.toFixed(2)));
    return arr;
  }, []);

  const trussXs = useMemo(() => {
    const arr: number[] = [];
    for (let x = -4.8; x <= 4.81; x += 0.6) arr.push(Number(x.toFixed(2)));
    return arr;
  }, []);

  const halfSpan = 3.9;
  const overhangZ = 0.55;
  const totalRun = halfSpan + overhangZ;
  const pitchRad = (34 * Math.PI) / 180;
  const ridgeRise = halfSpan * Math.tan(pitchRad);
  const eavesY = 4.22;
  const ridgeY = eavesY + ridgeRise;
  const rafterLen = totalRun / Math.cos(pitchRad);
  const rafterCenterZ = totalRun / 2;
  const rafterCenterY = ridgeY - (totalRun / 2) * Math.tan(pitchRad);

  const anim4 = workersEnabled && step === 4;
  const anim5 = workersEnabled && step === 5;
  const anim6 = workersEnabled && step === 6;
  const anim7 = workersEnabled && step === 7;
  const anim8 = workersEnabled && step === 8;

  return (
    <group name="framing-phase">
      {/* ================================================================= */}
      {/* STEG 4: Svillmembran -> Bunnsvill 48×198 -> M12×180 Bolter        */}
      {/* ================================================================= */}
      {step >= 4 && layers.membranes && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.0} end={0.24} active={anim4} style="scaleX">
            <group name="step-4-svillmembran">
              <mesh position={[0, 0.003, 3.8]} material={mats.svillMembran}>
                <boxGeometry args={[9.64, 0.005, 0.25]} />
              </mesh>
              <mesh position={[0, 0.003, -3.8]} material={mats.svillMembran}>
                <boxGeometry args={[9.64, 0.005, 0.25]} />
              </mesh>
              <mesh position={[4.7, 0.003, 0]} material={mats.svillMembran}>
                <boxGeometry args={[0.25, 0.005, 7.36]} />
              </mesh>
              <mesh position={[-4.7, 0.003, 0]} material={mats.svillMembran}>
                <boxGeometry args={[0.25, 0.005, 7.36]} />
              </mesh>
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {step >= 4 && layers.framing && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-bunnsvill">
            <BuildPieceSequence start={0.24} end={0.48} index={0} total={4} active={anim4} dropY={0.25}>
              <mesh position={[-3.25, 0.028, 3.8]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[3.1, 0.048, 0.198]} />
              </mesh>
              <mesh position={[2.05, 0.028, 3.8]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[5.5, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.48} index={1} total={4} active={anim4} dropY={0.25}>
              <mesh position={[4.7, 0.028, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.48} index={2} total={4} active={anim4} dropY={0.25}>
              <mesh position={[0, 0.028, -3.8]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
            </BuildPieceSequence>
            <BuildPieceSequence start={0.24} end={0.48} index={3} total={4} active={anim4} dropY={0.25}>
              <mesh position={[-4.7, 0.028, 0]} material={mats.impregnatedWood} castShadow receiveShadow>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
            </BuildPieceSequence>
          </group>
        </StepGroup>
      )}

      {/* Every single M12×180 Anchor Bolt installs sequentially ONLY AFTER sill plate is down! */}
      {step >= 4 && layers.fasteners && (
        <StepGroup stepId={4} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-4-anchor-bolts">
            {anchorBolts.map((pos, i) => (
              <BuildPieceSequence
                key={i}
                start={0.48}
                end={0.99}
                index={i}
                total={anchorBolts.length}
                active={anim4}
                dropY={0.18}
                spinY
              >
                <AnchorBoltM12 position={pos} mats={mats} />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 5: Stendere cc 600 -> Overdekninger -> Toppsvill -> Innerv.  */}
      {/* ================================================================= */}
      {step >= 5 && layers.framing && (
        <StepGroup stepId={5} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-5-first-floor-framing">
            {/* 5.1 Front, Back, East & West Studs standing up sequentially! */}
            {studXs.map((x, idx) => {
              const inDoor = x > -1.68 && x < -0.72;
              const inWin1 = x > 0.92 && x < 2.28;
              const inWin2 = x > 2.72 && x < 4.08;
              const inKWin = x > 1.22 && x < 2.78;
              const inBWin = x > -3.48 && x < -2.72;
              return (
                <BuildPieceSequence
                  key={`stx-${x}`}
                  start={0.0}
                  end={0.48}
                  index={idx}
                  total={studXs.length}
                  active={anim5}
                  dropY={0.65}
                >
                  {/* Front stud */}
                  {inDoor ? (
                    <mesh position={[x, 2.34, 3.8]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.048, 0.22, 0.198]} />
                    </mesh>
                  ) : inWin1 || inWin2 ? (
                    <>
                      <mesh position={[x, 0.44, 3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.78, 0.198]} />
                      </mesh>
                      <mesh position={[x, 2.34, 3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.22, 0.198]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[x, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.048, 2.4, 0.198]} />
                    </mesh>
                  )}

                  {/* Back stud */}
                  {inKWin ? (
                    <>
                      <mesh position={[x, 0.51, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.92, 0.198]} />
                      </mesh>
                      <mesh position={[x, 2.34, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.22, 0.198]} />
                      </mesh>
                    </>
                  ) : inBWin ? (
                    <>
                      <mesh position={[x, 0.66, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 1.22, 0.198]} />
                      </mesh>
                      <mesh position={[x, 2.34, -3.8]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.22, 0.198]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[x, 1.25, -3.8]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.048, 2.4, 0.198]} />
                    </mesh>
                  )}
                </BuildPieceSequence>
              );
            })}

            {studZs.map((z, idx) => {
              const inEastWin = z > -0.78 && z < 0.78;
              return (
                <BuildPieceSequence
                  key={`stz-${z}`}
                  start={0.08}
                  end={0.48}
                  index={idx}
                  total={studZs.length}
                  active={anim5}
                  dropY={0.65}
                >
                  {inEastWin ? (
                    <>
                      <mesh position={[4.7, 0.44, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, 0.78, 0.048]} />
                      </mesh>
                      <mesh position={[4.7, 2.34, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, 0.22, 0.048]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[4.7, 1.25, z]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.198, 2.4, 0.048]} />
                    </mesh>
                  )}
                  <mesh position={[-4.7, 1.25, z]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.198, 2.4, 0.048]} />
                  </mesh>
                </BuildPieceSequence>
              );
            })}

            {/* 5.2 Window/Door Jambs, Sills (Losholter) & 2×48×198 Headers (Overdekninger) */}
            <BuildPhaseWindow start={0.48} end={0.72} active={anim5} style="drop" distance={0.4}>
              <mesh position={[-1.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[-0.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.096, 2.4, 0.198]} />
              </mesh>
              <mesh position={[-1.2, 2.18, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.1, 0.198, 0.198]} />
              </mesh>
              {[1.6, 3.4].map((cx) => (
                <group key={`fw-${cx}`}>
                  <mesh position={[cx - 0.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.096, 2.4, 0.198]} />
                  </mesh>
                  <mesh position={[cx + 0.7, 1.25, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.096, 2.4, 0.198]} />
                  </mesh>
                  <mesh position={[cx, 2.18, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.5, 0.198, 0.198]} />
                  </mesh>
                  <mesh position={[cx, 0.83, 3.8]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[1.4, 0.048, 0.198]} />
                  </mesh>
                </group>
              ))}
              <mesh position={[2.0, 2.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.7, 0.198, 0.198]} />
              </mesh>
              <mesh position={[2.0, 0.98, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[1.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[-3.1, 2.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.9, 0.198, 0.198]} />
              </mesh>
              <mesh position={[-3.1, 1.28, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.8, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 1.25, -0.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 2.4, 0.096]} />
              </mesh>
              <mesh position={[4.7, 1.25, 0.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 2.4, 0.096]} />
              </mesh>
              <mesh position={[4.7, 2.18, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.198, 1.7]} />
              </mesh>
              <mesh position={[4.7, 0.83, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.048, 1.6]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 5.3 Double Top Plate (lands ONLY AFTER all studs are upright!) */}
            <BuildPhaseWindow start={0.72} end={0.88} active={anim5} style="drop" distance={0.45}>
              <mesh position={[0, 2.5, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[0, 2.5, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.5, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.096, 7.4]} />
              </mesh>
              <mesh position={[-4.7, 2.5, 0]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[0.198, 0.096, 7.4]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 5.4 Interior Partition Walls */}
            <BuildPhaseWindow start={0.88} end={1.0} active={anim5} style="drop" distance={0.35}>
              {[-3.4, -2.8, -2.2, -1.6].map((z) => (
                <mesh key={`iw-x-${z}`} position={[-2.0, 1.25, z]} material={mats.spruceWood}>
                  <boxGeometry args={[0.098, 2.4, 0.048]} />
                </mesh>
              ))}
              {[-4.2, -3.6, -3.0, -2.4, -0.4].map((x) => (
                <mesh key={`iw-z-${x}`} position={[x, 1.25, -1.2]} material={mats.spruceWood}>
                  <boxGeometry args={[0.048, 2.4, 0.098]} />
                </mesh>
              ))}
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 6: Stålbjelke -> Gulvbjelker -> Bjelkesko -> 22 mm Gulvspon  */}
      {/* ================================================================= */}
      {step >= 6 && layers.framing && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-6-floor-joists">
            {/* 6.1 Steel Columns & HEB 200 Main Beam */}
            <BuildPhaseWindow start={0.0} end={0.24} active={anim6} style="drop" distance={0.55}>
              <group name="heb200-steel-beam">
                <mesh position={[0, 2.75, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.56, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.02, 0.2]} />
                </mesh>
                <mesh position={[0, 2.655, 0]} material={mats.steelBeam} castShadow>
                  <boxGeometry args={[9.4, 0.17, 0.02]} />
                </mesh>
                {[-4.5, -0.2, 4.5].map((cx) => (
                  <group key={`col-${cx}`} position={[cx, 0, 0]}>
                    <mesh position={[0, 1.28, 0]} material={mats.steelBeam} castShadow>
                      <boxGeometry args={[0.1, 2.54, 0.1]} />
                    </mesh>
                    <mesh position={[0, 0.01, 0]} material={mats.galvanizedSteel}>
                      <boxGeometry args={[0.2, 0.02, 0.2]} />
                    </mesh>
                  </group>
                ))}
              </group>
            </BuildPhaseWindow>

            {/* 6.2 Floor Joists 48×223 laid joist-by-joist! */}
            {studXs.map((x, idx) => {
              const inStairX = x > -3.55 && x < -1.25;
              return (
                <BuildPieceSequence
                  key={`fj-${x}`}
                  start={0.24}
                  end={0.62}
                  index={idx}
                  total={studXs.length}
                  active={anim6}
                  dropY={0.45}
                >
                  {inStairX ? (
                    <>
                      <mesh position={[x, 2.66, -1.7]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 4.2]} />
                      </mesh>
                      <mesh position={[x, 2.66, 3.1]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.048, 0.223, 1.4]} />
                      </mesh>
                    </>
                  ) : (
                    <mesh position={[x, 2.66, 0]} material={mats.spruceWood} castShadow>
                      <boxGeometry args={[0.048, 0.223, 7.6]} />
                    </mesh>
                  )}
                </BuildPieceSequence>
              );
            })}

            {/* 6.3 Trimmers & Rim Joists */}
            <BuildPhaseWindow start={0.62} end={0.82} active={anim6} style="drop" distance={0.3}>
              <mesh position={[-2.4, 2.66, 0.4]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[2.45, 0.223, 0.096]} />
              </mesh>
              <mesh position={[-2.4, 2.66, 2.4]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[2.45, 0.223, 0.096]} />
              </mesh>
              <mesh position={[0, 2.66, 3.87]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.223, 0.048]} />
              </mesh>
              <mesh position={[0, 2.66, -3.87]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.223, 0.048]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 6.4 22 mm Gulvspon Subfloor (lands ONLY AFTER joists & hangers are finished!) */}
            <BuildPhaseWindow start={0.82} end={1.0} active={anim6} style="drop" distance={0.35}>
              <group name="subfloor-sponplater">
                <mesh position={[1.8, 2.785, 0]} receiveShadow>
                  <boxGeometry args={[6.0, 0.022, 7.7]} />
                  <meshStandardMaterial
                    color="#bfa071"
                    roughness={0.8}
                    transparent={step === 6}
                    opacity={step === 6 ? 0.35 : 1}
                    clippingPlanes={mats.subfloorWood.clippingPlanes}
                  />
                </mesh>
                <mesh position={[-3.0, 2.785, -1.725]} receiveShadow>
                  <boxGeometry args={[3.6, 0.022, 4.25]} />
                  <meshStandardMaterial
                    color="#bfa071"
                    roughness={0.8}
                    transparent={step === 6}
                    opacity={step === 6 ? 0.35 : 1}
                    clippingPlanes={mats.subfloorWood.clippingPlanes}
                  />
                </mesh>
                <mesh position={[-3.0, 2.785, 3.125]} receiveShadow>
                  <boxGeometry args={[3.6, 0.022, 1.45]} />
                  <meshStandardMaterial
                    color="#bfa071"
                    roughness={0.8}
                    transparent={step === 6}
                    opacity={step === 6 ? 0.35 : 1}
                    clippingPlanes={mats.subfloorWood.clippingPlanes}
                  />
                </mesh>
                <mesh position={[-4.2, 2.785, 1.4]} receiveShadow>
                  <boxGeometry args={[1.2, 0.022, 2.0]} />
                  <meshStandardMaterial
                    color="#bfa071"
                    roughness={0.8}
                    transparent={step === 6}
                    opacity={step === 6 ? 0.35 : 1}
                    clippingPlanes={mats.subfloorWood.clippingPlanes}
                  />
                </mesh>
              </group>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {step >= 6 && layers.fasteners && (
        <StepGroup stepId={6} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <BuildPhaseWindow start={0.62} end={0.82} active={anim6} style="drop" distance={0.2}>
            <group name="step-6-joist-hangers">
              {[-2.9, -2.3, -1.7].map((x) => (
                <React.Fragment key={`jh-${x}`}>
                  <JoistHanger position={[x, 2.66, 0.35]} rotationY={Math.PI} mats={mats} />
                  <JoistHanger position={[x, 2.66, 2.45]} rotationY={0} mats={mats} />
                </React.Fragment>
              ))}
              <JoistHanger position={[-1.4, 2.66, -1.0]} rotationY={Math.PI / 2} mats={mats} />
              <JoistHanger position={[-1.2, 2.66, 0.4]} rotationY={-Math.PI / 2} mats={mats} />
              <JoistHanger position={[-1.2, 2.66, 2.4]} rotationY={-Math.PI / 2} mats={mats} />
            </group>
          </BuildPhaseWindow>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 7: Bunnsvill 2.etg -> Knevegger 1,40 m -> Gavltrekant 34°    */}
      {/* ================================================================= */}
      {step >= 7 && layers.framing && (
        <StepGroup stepId={7} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-7-second-floor-framing">
            {/* 7.1 Bottom plates 2nd floor */}
            <BuildPhaseWindow start={0.0} end={0.2} active={anim7} style="drop" distance={0.25}>
              <mesh position={[0, 2.82, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[0, 2.82, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.048, 0.198]} />
              </mesh>
              <mesh position={[4.7, 2.82, 0]} material={mats.spruceWood}>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
              <mesh position={[-4.7, 2.82, 0]} material={mats.spruceWood}>
                <boxGeometry args={[0.198, 0.048, 7.4]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 7.2 Knee wall studs + top plate */}
            {studXs.map((x, idx) => (
              <BuildPieceSequence
                key={`kws-${x}`}
                start={0.2}
                end={0.5}
                index={idx}
                total={studXs.length}
                active={anim7}
                dropY={0.45}
              >
                <mesh position={[x, 3.5, 3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 1.32, 0.198]} />
                </mesh>
                <mesh position={[x, 3.5, -3.8]} material={mats.spruceWood} castShadow>
                  <boxGeometry args={[0.048, 1.32, 0.198]} />
                </mesh>
              </BuildPieceSequence>
            ))}
            <BuildPhaseWindow start={0.48} end={0.58} active={anim7} style="drop" distance={0.3}>
              <mesh position={[0, 4.18, 3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
              <mesh position={[0, 4.18, -3.8]} material={mats.spruceWood} castShadow>
                <boxGeometry args={[9.6, 0.096, 0.198]} />
              </mesh>
            </BuildPhaseWindow>

            {/* 7.3 Gable Wall Studs rising in 34° pitch + Escape Window Framing */}
            {studZs.map((z, idx) => {
              const topY = ridgeY - Math.abs(z) * Math.tan(pitchRad) - 0.05;
              const inEscapeWin = Math.abs(z) < 0.56;
              return (
                <BuildPieceSequence
                  key={`gs-${z}`}
                  start={0.58}
                  end={0.94}
                  index={idx}
                  total={studZs.length}
                  active={anim7}
                  dropY={0.55}
                >
                  {[4.7, -4.7].map((gx) => {
                    if (inEscapeWin) {
                      const upperH = Math.max(0.2, topY - 4.75);
                      return (
                        <React.Fragment key={`gs-${gx}-${z}`}>
                          <mesh position={[gx, 3.16, z]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.198, 0.65, 0.048]} />
                          </mesh>
                          <mesh position={[gx, 4.75 + upperH / 2, z]} material={mats.spruceWood} castShadow>
                            <boxGeometry args={[0.198, upperH, 0.048]} />
                          </mesh>
                        </React.Fragment>
                      );
                    }
                    const h = Math.max(0.4, topY - 2.84);
                    return (
                      <mesh key={`gs-${gx}-${z}`} position={[gx, 2.84 + h / 2, z]} material={mats.spruceWood} castShadow>
                        <boxGeometry args={[0.198, h, 0.048]} />
                      </mesh>
                    );
                  })}
                </BuildPieceSequence>
              );
            })}
            <BuildPhaseWindow start={0.9} end={1.0} active={anim7} style="drop" distance={0.3}>
              {[4.7, -4.7].map((gx) => (
                <React.Fragment key={`gw-${gx}`}>
                  <mesh position={[gx, 4.72, 0]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.198, 0.148, 1.24]} />
                  </mesh>
                  <mesh position={[gx, 3.48, 0]} material={mats.spruceWood} castShadow>
                    <boxGeometry args={[0.198, 0.048, 1.2]} />
                  </mesh>
                </React.Fragment>
              ))}
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* ================================================================= */}
      {/* STEG 8: 17 W-takstoler (m/spikerplater) -> Beslag -> Vindavstivn. */}
      {/* ================================================================= */}
      {step >= 8 && layers.framing && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-roof-trusses">
            {/* 8.1 Each W-truss lowers WITH its factory-pressed gusset nail plates attached! */}
            {trussXs.map((tx, idx) => (
              <BuildPieceSequence
                key={`truss-${tx}`}
                start={0.0}
                end={0.68}
                index={idx}
                total={trussXs.length}
                active={anim8}
                dropY={1.15}
              >
                <group position={[tx, 0, 0]}>
                  <mesh
                    position={[0, rafterCenterY, rafterCenterZ]}
                    rotation={[pitchRad, 0, 0]}
                    material={mats.trussWood}
                    castShadow
                  >
                    <boxGeometry args={[0.048, 0.198, rafterLen]} />
                  </mesh>
                  <mesh
                    position={[0, rafterCenterY, -rafterCenterZ]}
                    rotation={[-pitchRad, 0, 0]}
                    material={mats.trussWood}
                    castShadow
                  >
                    <boxGeometry args={[0.048, 0.198, rafterLen]} />
                  </mesh>
                  <mesh position={[0, 5.45, 0]} material={mats.trussWood} castShadow>
                    <boxGeometry args={[0.048, 0.148, 4.1]} />
                  </mesh>
                  <mesh position={[0, 4.82, 2.0]} material={mats.trussWood}>
                    <boxGeometry args={[0.048, 1.25, 0.12]} />
                  </mesh>
                  <mesh position={[0, 4.82, -2.0]} material={mats.trussWood}>
                    <boxGeometry args={[0.048, 1.25, 0.12]} />
                  </mesh>
                  <mesh position={[0, 6.1, 0]} material={mats.trussWood}>
                    <boxGeometry args={[0.048, 1.28, 0.098]} />
                  </mesh>
                  {/* Factory-pressed spikerplater arrive WITH their truss (never floating!) */}
                  {layers.fasteners && (
                    <>
                      <mesh position={[0, ridgeY - 0.12, 0]} material={mats.galvanizedSteel}>
                        <boxGeometry args={[0.06, 0.2, 0.34]} />
                      </mesh>
                      <mesh position={[0, 5.45, 1.95]} material={mats.galvanizedSteel}>
                        <boxGeometry args={[0.058, 0.16, 0.22]} />
                      </mesh>
                      <mesh position={[0, 5.45, -1.95]} material={mats.galvanizedSteel}>
                        <boxGeometry args={[0.058, 0.16, 0.22]} />
                      </mesh>
                    </>
                  )}
                </group>
              </BuildPieceSequence>
            ))}

            {/* 8.3 Longitudinal Wind Bracing Strips (after trusses & brackets!) */}
            <BuildPhaseWindow start={0.88} end={1.0} active={anim8} style="scaleX">
              <mesh position={[0, 5.9, 1.2]} rotation={[pitchRad, 0, 0]} material={mats.spruceWood}>
                <boxGeometry args={[9.6, 0.025, 0.11]} />
              </mesh>
              <mesh position={[0, 5.9, -1.2]} rotation={[-pitchRad, 0, 0]} material={mats.spruceWood}>
                <boxGeometry args={[9.6, 0.025, 0.11]} />
              </mesh>
            </BuildPhaseWindow>
          </group>
        </StepGroup>
      )}

      {/* 8.2 Galvanized 90×90×65 Angle Brackets locked onto top plates AFTER trusses land! */}
      {step >= 8 && layers.fasteners && (
        <StepGroup stepId={8} currentStep={step} highlightNewOnly={highlightNewOnly}>
          <group name="step-8-truss-fasteners">
            {trussXs.map((tx, idx) => (
              <BuildPieceSequence
                key={`tf-${tx}`}
                start={0.68}
                end={0.88}
                index={idx}
                total={trussXs.length}
                active={anim8}
                dropY={0.18}
              >
                <TrussAngleBracket position={[tx, 4.22, 3.8]} rotationY={0} mats={mats} />
                <TrussAngleBracket position={[tx, 4.22, -3.8]} rotationY={Math.PI} mats={mats} />
              </BuildPieceSequence>
            ))}
          </group>
        </StepGroup>
      )}
    </group>
  );
};
