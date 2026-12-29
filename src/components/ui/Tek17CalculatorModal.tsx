import React, { useEffect } from 'react';
import {
  CheckCircle2,
  CloudSnow,
  Flame,
  Microscope,
  RotateCcw,
  ShieldAlert,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import { ClimateZoneId, EnergyParams, MacroDetailId } from '../../types/tek17';
import {
  CLIMATE_ZONES,
  DEFAULT_ENERGY_PARAMS,
  calculateTek17Energy,
} from '../../data/climateZones';

interface Tek17CalculatorModalProps {
  open: boolean;
  onClose: () => void;
  climateZoneId: ClimateZoneId;
  onSelectClimateZone: (id: ClimateZoneId) => void;
  energyParams: EnergyParams;
  onChangeEnergyParams: (next: EnergyParams) => void;
  onInspectWall3D: (macro: MacroDetailId) => void;
}

export const Tek17CalculatorModal: React.FC<Tek17CalculatorModalProps> = ({
  open,
  onClose,
  climateZoneId,
  onSelectClimateZone,
  energyParams,
  onChangeEnergyParams,
  onInspectWall3D,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const zone = CLIMATE_ZONES[climateZoneId];
  const res = calculateTek17Energy(energyParams, 150, climateZoneId);

  const applyZoneRecommended = (id: ClimateZoneId) => {
    const z = CLIMATE_ZONES[id];
    onSelectClimateZone(id);
    onChangeEnergyParams({
      ...energyParams,
      wallInsulationMm: z.wallInsulationRec,
      roofInsulationMm: z.roofInsulationRec,
      floorEpsMm: z.epsFloorRec,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
              <Thermometer className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                TEK17 Klimasone- & Energikalkulator (§ 14-2 / § 14-3)
              </h2>
              <p className="text-[11px] text-slate-400">
                150 m² norsk enebolig · Endringer i veggisolasjon oppdaterer 3D-ytterveggen live!
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-2">
          {/* LEFT COLUMN: Norwegian Climate & Snow-Load Zone Selector */}
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
                <CloudSnow className="h-3.5 w-3.5" />
                1. Velg norsk klimasone & snølast
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(CLIMATE_ZONES) as ClimateZoneId[]).map((id) => {
                  const z = CLIMATE_ZONES[id];
                  const active = id === climateZoneId;
                  return (
                    <button
                      key={id}
                      onClick={() => applyZoneRecommended(id)}
                      className={`rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-sky-400 bg-sky-500/15 text-white shadow'
                          : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-bold">{z.name}</div>
                      <div className="mt-0.5 text-[10px] text-slate-400">{z.regionExample}</div>
                      <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-sky-300">
                        <span>Snø: {z.snowLoad}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Zone Detailed Engineering Adjustments */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Lokale krav — {zone.name}</span>
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                  Snølast {zone.snowLoad}
                </span>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">Bolteavstand bunnsvill</div>
                  <div className="font-mono font-bold text-amber-300">{zone.boltSpacing}</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">Frostfri dybde</div>
                  <div className="font-mono font-bold text-sky-300">{zone.frostDepth}</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">Stålkvalitet ute</div>
                  <div className="font-mono font-bold text-slate-100">{zone.fastenerGrade}</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 p-2">
                  <div className="text-[10px] text-slate-400">Vindeksponering</div>
                  <div className="font-semibold text-slate-200">{zone.windExposure}</div>
                </div>
              </div>
              <p className="mt-2.5 text-[11px] leading-relaxed text-slate-300">{zone.note}</p>
            </div>

            {/* Summary Result Box */}
            <div
              className={`rounded-xl border p-4 ${
                res.overallPass
                  ? 'border-emerald-500/50 bg-emerald-500/10'
                  : 'border-rose-500/50 bg-rose-500/10'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {res.overallPass ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <ShieldAlert className="h-5 w-5 text-rose-400" />
                  )}
                  <div>
                    <div className="text-sm font-extrabold text-white">
                      {res.overallPass ? 'GODKJENT ETTER TEK17' : 'OPPFYLLER IKKE TEK17'}
                    </div>
                    <div className="text-[11px] text-slate-300">
                      {res.meetsTiltakspakke
                        ? 'Oppfyller både energitiltakspakken (§ 14-2) og minimumskrav (§ 14-3)'
                        : res.meetsMinimum && res.meetsEnergyFrame
                        ? 'Oppfyller energirammen + absolutte minimumskrav (§ 14-3)'
                        : 'En eller flere verdier bryter energirammen eller § 14-3 minimumskrav'}
                    </div>
                  </div>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 font-mono text-lg font-black text-sky-300 ring-1 ring-slate-700">
                  {res.energyGrade}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-950/70 px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  Beregnet energibehov (150 m² BRA):
                </span>
                <span
                  className={`font-mono font-bold ${
                    res.meetsEnergyFrame ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {res.estimatedKwhPerM2} / {res.tek17MaxKwhPerM2} kWh/m²·år
                </span>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
                Forutsetter TEK17 § 14-2 (2) tiltakspakke: vindu-/dørareal ≤ 25 % av BRA, SFP ≤ 1,5 kW/(m³/s) og normalisert kuldebroverdi ≤ 0,05 W/(m²K).
              </p>
            </div>
          </div>

          {/* RIGHT COLUMN: Interactive U-Value & Tightness Sliders */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
                <Wind className="h-3.5 w-3.5" />
                2. Juster isolasjon, vindu & tetthet
              </h3>
              <button
                onClick={() => onChangeEnergyParams(DEFAULT_ENERGY_PARAMS)}
                className="flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                Nullstill
              </button>
            </div>

            {/* Slider 1: Yttervegg */}
            <SliderRow
              label="Yttervegg isolasjon (totalt)"
              valueLabel={`${energyParams.wallInsulationMm} mm`}
              metricLabel={`U = ${res.uWall.toFixed(2)} W/m²K`}
              requirement="Tiltak ≤ 0,18 · Min ≤ 0,22"
              pass={res.uWall <= 0.18}
              minPass={res.uWall <= 0.22}
              min={150}
              max={350}
              step={25}
              value={energyParams.wallInsulationMm}
              onChange={(v) => onChangeEnergyParams({ ...energyParams, wallInsulationMm: v })}
            />

            {/* Slider 2: Tak */}
            <SliderRow
              label="Tak / loft isolasjon"
              valueLabel={`${energyParams.roofInsulationMm} mm`}
              metricLabel={`U = ${res.uRoof.toFixed(2)} W/m²K`}
              requirement="Tiltak ≤ 0,13 · Min ≤ 0,18"
              pass={res.uRoof <= 0.13}
              minPass={res.uRoof <= 0.18}
              min={200}
              max={450}
              step={25}
              value={energyParams.roofInsulationMm}
              onChange={(v) => onChangeEnergyParams({ ...energyParams, roofInsulationMm: v })}
            />

            {/* Slider 3: Gulv på grunn */}
            <SliderRow
              label="Gulv på grunn (EPS markisolasjon)"
              valueLabel={`${energyParams.floorEpsMm} mm`}
              metricLabel={`U = ${res.uFloor.toFixed(2)} W/m²K`}
              requirement="Tiltak ≤ 0,10 · Min ≤ 0,18"
              pass={res.uFloor <= 0.1}
              minPass={res.uFloor <= 0.18}
              min={150}
              max={350}
              step={25}
              value={energyParams.floorEpsMm}
              onChange={(v) => onChangeEnergyParams({ ...energyParams, floorEpsMm: v })}
            />

            {/* Slider 4: Vinduer & dører */}
            <SliderRow
              label="Vinduer & ytterdører (3-lags)"
              valueLabel={`U = ${energyParams.windowU.toFixed(2)}`}
              metricLabel={`${energyParams.windowU.toFixed(2)} W/m²K`}
              requirement="Tiltak ≤ 0,80 · Min ≤ 1,20"
              pass={energyParams.windowU <= 0.8}
              minPass={energyParams.windowU <= 1.2}
              min={0.6}
              max={1.4}
              step={0.05}
              value={energyParams.windowU}
              onChange={(v) => onChangeEnergyParams({ ...energyParams, windowU: v })}
            />

            {/* Slider 5: Lekkasjetall */}
            <SliderRow
              label="Lekkasjetall (Blower Door 50 Pa)"
              valueLabel={`${energyParams.airtightness.toFixed(2)} h⁻¹`}
              metricLabel={`${energyParams.airtightness.toFixed(2)} luftv./t`}
              requirement="Tiltak ≤ 0,60 · Min ≤ 1,50"
              pass={energyParams.airtightness <= 0.6}
              minPass={energyParams.airtightness <= 1.5}
              min={0.3}
              max={1.5}
              step={0.05}
              value={energyParams.airtightness}
              onChange={(v) => onChangeEnergyParams({ ...energyParams, airtightness: v })}
            />

            {/* Slider 6: Varmegjenvinning */}
            <SliderRow
              label="Balansert ventilasjon (gjenvinning)"
              valueLabel={`${energyParams.heatRecoveryPct} %`}
              metricLabel={`${energyParams.heatRecoveryPct} %`}
              requirement="TEK17 tiltakspakke ≥ 80 %"
              pass={energyParams.heatRecoveryPct >= 80}
              minPass={energyParams.heatRecoveryPct >= 70}
              min={65}
              max={90}
              step={1}
              value={energyParams.heatRecoveryPct}
              onChange={(v) => onChangeEnergyParams({ ...energyParams, heatRecoveryPct: v })}
            />

            <button
              onClick={() => {
                onClose();
                onInspectWall3D('wall_section');
              }}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:bg-sky-400"
            >
              <Microscope className="h-4 w-4" />
              Se {energyParams.wallInsulationMm} mm ytterveggen live i 1:1 3D-snitt
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface SliderRowProps {
  label: string;
  valueLabel: string;
  metricLabel: string;
  requirement: string;
  pass: boolean;
  minPass: boolean;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  valueLabel,
  metricLabel,
  requirement,
  pass,
  minPass,
  min,
  max,
  step,
  value,
  onChange,
}) => (
  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
    <div className="flex items-center justify-between text-xs">
      <span className="font-semibold text-slate-200">{label}</span>
      <span
        className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
          pass
            ? 'bg-emerald-500/20 text-emerald-300'
            : minPass
            ? 'bg-amber-500/20 text-amber-300'
            : 'bg-rose-500/20 text-rose-300'
        }`}
      >
        {metricLabel}
      </span>
    </div>
    <div className="mt-1.5 flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 flex-1 cursor-pointer accent-sky-400"
      />
      <span className="w-16 text-right font-mono text-[11px] font-semibold text-sky-300">
        {valueLabel}
      </span>
    </div>
    <div className="mt-0.5 text-[10px] text-slate-400">{requirement}</div>
  </div>
);
