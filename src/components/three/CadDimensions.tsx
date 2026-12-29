import React from 'react';
import { Html, Line } from '@react-three/drei';
import { ClimateZone } from '../../types/tek17';

interface CadDimensionsProps {
  currentStep: number;
  visible: boolean;
  climateZone: ClimateZone;
}

interface DimLineProps {
  start: [number, number, number];
  end: [number, number, number];
  label: string;
  color?: string;
  tickAxis?: 'x' | 'y' | 'z';
}

const DimLine: React.FC<DimLineProps> = ({
  start,
  end,
  label,
  color = '#38bdf8',
  tickAxis = 'y',
}) => {
  const mid: [number, number, number] = [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
    (start[2] + end[2]) / 2,
  ];
  const tick = 0.16;
  const makeTick = (p: [number, number, number]): [[number, number, number], [number, number, number]] => {
    if (tickAxis === 'x') return [[p[0] - tick, p[1], p[2]], [p[0] + tick, p[1], p[2]]];
    if (tickAxis === 'z') return [[p[0], p[1], p[2] - tick], [p[0], p[1], p[2] + tick]];
    return [[p[0], p[1] - tick, p[2]], [p[0], p[1] + tick, p[2]]];
  };

  return (
    <group>
      <Line points={[start, end]} color={color} lineWidth={1.6} />
      <Line points={makeTick(start)} color={color} lineWidth={1.6} />
      <Line points={makeTick(end)} color={color} lineWidth={1.6} />
      <Html position={mid} center zIndexRange={[11, 0]}>
        <div className="pointer-events-none whitespace-nowrap rounded border border-sky-400/60 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-200 shadow-md">
          {label}
        </div>
      </Html>
    </group>
  );
};

export const CadDimensions: React.FC<CadDimensionsProps> = React.memo(({
  currentStep,
  visible,
  climateZone,
}) => {
  if (!visible) return null;

  return (
    <group name="cad-dimensions">
      {/* Overall Footprint Width (9,60 m) & Depth (7,80 m) */}
      <DimLine
        start={[-4.8, -0.35, 5.15]}
        end={[4.8, -0.35, 5.15]}
        label="9,60 m (bredde)"
        tickAxis="z"
      />
      <DimLine
        start={[5.85, -0.35, -3.9]}
        end={[5.85, -0.35, 3.9]}
        label="7,80 m (dybde)"
        tickAxis="x"
      />

      {/* Step 1-2: Capillary Gravel Bed + Frost-Protection EPS Depth (Byggforsk 514.221 / 521.111) */}
      {(currentStep === 1 || currentStep === 2) && (
        <DimLine
          start={[-5.35, -0.66, 4.35]}
          end={[-5.35, -0.13, 4.35]}
          label={`200 mm pukk + ${climateZone.epsFloorRec} mm EPS (frost ${climateZone.frostDepth})`}
          color="#fbbf24"
          tickAxis="x"
        />
      )}

      {/* Step 4: Anchor Bolt Spacing (dynamic from climate zone!) */}
      {currentStep >= 4 && currentStep <= 6 && (
        <DimLine
          start={[3.05, 0.24, 3.8]}
          end={[3.95, 0.24, 3.8]}
          label={`M12 bolt: ${climateZone.boltSpacing}`}
          color="#fbbf24"
          tickAxis="y"
        />
      )}

      {/* Step 5+: 1st Floor Room Height ≥ 2,40 m (TEK17 § 12-7) & Stud Spacing cc 600 */}
      {currentStep >= 5 && (
        <DimLine
          start={[5.45, 0.05, 3.8]}
          end={[5.45, 2.45, 3.8]}
          label="2,40 m romhøyde (§ 12-7)"
          color="#34d399"
          tickAxis="x"
        />
      )}
      {currentStep === 5 && (
        <DimLine
          start={[0.1, 1.45, 4.15]}
          end={[0.7, 1.45, 4.15]}
          label="Stender cc 600 mm"
          color="#fbbf24"
          tickAxis="y"
        />
      )}

      {/* Step 7 & 11: 2nd-Floor Gable Escape Window Clear Opening B+H ≥ 1,50 m (TEK17 § 11-13) + Entrance Door HC Threshold */}
      {(currentStep === 7 || currentStep === 11) && (
        <DimLine
          start={[5.15, 3.48, 0.56]}
          end={[5.15, 4.7, 0.56]}
          label="Rømningsvindu 1,12×1,22 · fri B+H ≥ 1,50 m (§ 11-13)"
          color="#fb923c"
          tickAxis="z"
        />
      )}
      {currentStep === 11 && (
        <DimLine
          start={[-1.68, 0.28, 4.18]}
          end={[-0.72, 0.28, 4.18]}
          label="Ytterdør M10 · fri ≥ 0,86 m · terskel ≤ 25 mm (§ 12-4)"
          color="#34d399"
          tickAxis="y"
        />
      )}

      {/* Step 8+: Total Ridge Height 6,85 m & 34° Roof Pitch + 550 mm Eaves Overhang (Byggforsk 525.106) */}
      {currentStep >= 8 && (
        <DimLine
          start={[5.45, 0.0, 0.0]}
          end={[5.45, 6.85, 0.0]}
          label={`6,85 m mønehøyde · 34° (${climateZone.snowLoad})`}
          color="#38bdf8"
          tickAxis="x"
        />
      )}
      {(currentStep === 8 || currentStep === 9) && (
        <DimLine
          start={[4.8, 3.92, 3.9]}
          end={[4.8, 3.92, 4.48]}
          label="550 mm takutstikk (525.106)"
          color="#fbbf24"
          tickAxis="y"
        />
      )}

      {/* Step 10+: Cladding Ground Clearance ≥ 300 mm */}
      {currentStep >= 10 && currentStep <= 12 && (
        <DimLine
          start={[-5.15, -0.45, 3.95]}
          end={[-5.15, 0.02, 3.95]}
          label="≥ 300 mm over mark"
          color="#f59e0b"
          tickAxis="x"
        />
      )}

      {/* Step 12: Climate-Zone Wall & Loft Thermal Insulation (TEK17 § 14-2 / Byggforsk 523.255) */}
      {currentStep === 12 && (
        <DimLine
          start={[-4.74, 3.85, 3.8]}
          end={[4.74, 3.85, 3.8]}
          label={`${climateZone.wallInsulationRec} mm vegg + ${climateZone.roofInsulationRec} mm loft (U ≤ 0,18/0,13)`}
          color="#facc15"
          tickAxis="y"
        />
      )}

      {/* Step 14: Wetroom 1:50 Shower Slope & 25 mm Door Curb (TEK17 § 13-15 / BVN 41.201) */}
      {currentStep === 14 && (
        <DimLine
          start={[-3.75, 0.22, -2.95]}
          end={[-2.15, 0.22, -2.95]}
          label="Fall ≥ 1:50 + 25 mm oppkant (BVN 41.201)"
          color="#38bdf8"
          tickAxis="y"
        />
      )}

      {/* Step 15+: Staircase Baluster Safety Spacing ≤ 100 mm */}
      {currentStep >= 15 && (
        <DimLine
          start={[-2.9, 2.35, 1.9]}
          end={[-1.9, 2.35, 1.9]}
          label="Spiler ≤ 100 mm · H ≥ 0,90 m (§ 12-15)"
          color="#a78bfa"
          tickAxis="y"
        />
      )}

      {/* Step 16: Wheelchair 1500 mm Turning Circle & 1:15 HC Ramp Dual Handrails (TEK17 § 12-2 / § 12-16) */}
      {currentStep >= 16 && (
        <>
          <DimLine
            start={[-1.95, 0.16, 2.15]}
            end={[-0.45, 0.16, 2.15]}
            label="Ø 1500 mm snusirkel (§ 12-2)"
            color="#10b981"
            tickAxis="z"
          />
          <DimLine
            start={[-1.88, 0.92, 5.65]}
            end={[-1.88, 0.92, 7.55]}
            label="Rampe ≤ 1:15 · tosidig håndløper (§ 12-16)"
            color="#38bdf8"
            tickAxis="y"
          />
        </>
      )}
    </group>
  );
});
