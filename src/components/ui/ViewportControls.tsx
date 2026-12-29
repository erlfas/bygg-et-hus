import React, { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Crosshair,
  Droplets,
  Eye,
  EyeOff,
  Focus,
  Layers,
  MapPin,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Ruler,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  Zap,
} from 'lucide-react';
import {
  BuildStep,
  CutawayState,
  DetailHotspot,
  EnergyParams,
  LayerKey,
  LayerVisibility,
  MacroDetailId,
} from '../../types/tek17';
import { MACRO_DETAILS } from '../../data/tek17Steps';
import { calculateTek17Energy } from '../../data/climateZones';
import { BathroomStep } from '../../data/bathroomGuideSteps';
import { BathroomOverlays } from '../three/BathroomGuideScene';
import { FLOOR_SIM_STAGES, FloorSimStage } from '../../data/floorPourStages';
import { HOUSE_STEP_MICRO_PHASES } from '../../data/stepMicroPhases';
import { liveBuildSync } from '../three/constructionSync';

interface ViewportControlsProps {
  mode: 'house' | 'bathroom' | 'floorsim' | 'macro';
  currentStepData: BuildStep;
  bathroomStepData: BathroomStep;
  bathroomOverlays: BathroomOverlays;
  onToggleBathroomOverlay: (key: keyof BathroomOverlays) => void;
  simStageData: FloorSimStage;
  simTotalProgress: number; // 0..12
  onScrubSim: (val: number) => void;
  simPlaying: boolean;
  onToggleSimPlay: () => void;
  simSpeed: number;
  onCycleSimSpeed: () => void;
  simExaggeratedSlope: boolean;
  onToggleSimSlope: () => void;
  simDefect: boolean;
  onToggleSimDefect: () => void;
  simShowCallouts: boolean;
  onToggleSimCallouts: () => void;
  workersEnabled: boolean;
  stepMicroProgress: number;
  stepMicroPlaying: boolean;
  onToggleStepMicroPlay: () => void;
  onReplayStepMicro: () => void;
  onScrubStepMicro: (val: number) => void;
  layers: LayerVisibility;
  onToggleLayer: (key: LayerKey) => void;
  onApplyXrayPreset: () => void;
  onResetLayers: () => void;
  cutaway: CutawayState;
  onChangeCutaway: (next: CutawayState) => void;
  autoCutaway: boolean;
  onToggleAutoCutaway: () => void;
  highlightNewOnly: boolean;
  onToggleHighlightNew: () => void;
  showDimensions: boolean;
  onToggleDimensions: () => void;
  showHotspots: boolean;
  onToggleHotspots: () => void;
  activeHotspot: DetailHotspot | null;
  onSelectHotspot: (hs: DetailHotspot) => void;
  onResetCamera: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  macroId: MacroDetailId;
  onSelectMacro: (id: MacroDetailId) => void;
  macroExplode: number;
  onChangeMacroExplode: (val: number) => void;
  macroLabels: boolean;
  onToggleMacroLabels: () => void;
  energyParams: EnergyParams;
  onOpenCalculator: () => void;
}

const LAYER_LABELS: { key: LayerKey; label: string }[] = [
  { key: 'terrain', label: 'Grunn & drenering' },
  { key: 'foundation', label: 'Ringmur, EPS & betong' },
  { key: 'fasteners', label: 'Bolter, beslag & musebånd' },
  { key: 'framing', label: 'Bindingsverk & takstoler' },
  { key: 'membranes', label: 'Radon-, vind- & dampsperre' },
  { key: 'insulation', label: 'Varmeisolasjon (250/350 mm)' },
  { key: 'envelope', label: 'Kledning, vinduer & dører' },
  { key: 'roof', label: 'Taktekking & snøfangere' },
  { key: 'mep', label: 'Ventilasjon, VVS & elektro' },
  { key: 'interior', label: 'Våtrom, pipe, trapp & gips' },
  { key: 'tek17Overlays', label: 'TEK17-mål & Blower Door' },
];

export const ViewportControls: React.FC<ViewportControlsProps> = React.memo(({
  mode,
  currentStepData,
  bathroomStepData,
  bathroomOverlays,
  onToggleBathroomOverlay,
  simStageData,
  simTotalProgress,
  onScrubSim,
  simPlaying,
  onToggleSimPlay,
  simSpeed,
  onCycleSimSpeed,
  simExaggeratedSlope,
  onToggleSimSlope,
  simDefect,
  onToggleSimDefect,
  simShowCallouts,
  onToggleSimCallouts,
  workersEnabled,
  stepMicroProgress,
  stepMicroPlaying,
  onToggleStepMicroPlay,
  onReplayStepMicro,
  onScrubStepMicro,
  layers,
  onToggleLayer,
  onApplyXrayPreset,
  onResetLayers,
  cutaway,
  onChangeCutaway,
  autoCutaway,
  onToggleAutoCutaway,
  highlightNewOnly,
  onToggleHighlightNew,
  showDimensions,
  onToggleDimensions,
  showHotspots,
  onToggleHotspots,
  activeHotspot,
  onSelectHotspot,
  onResetCamera,
  isPlaying,
  onTogglePlay,
  macroId,
  onSelectMacro,
  macroExplode,
  onChangeMacroExplode,
  macroLabels,
  onToggleMacroLabels,
  energyParams,
  onOpenCalculator,
}) => {
  const [openMenu, setOpenMenu] = useState<'none' | 'layers' | 'cutaway'>('none');
  const [microSpeed, setMicroSpeed] = useState<number>(1);

  const cycleMicroSpeed = () => {
    const next = microSpeed === 1 ? 2 : microSpeed === 2 ? 0.5 : 1;
    setMicroSpeed(next);
    liveBuildSync.speed = next;
  };

  if (mode === 'floorsim') {
    return (
      <>
        {/* Top-Left: Active Trade & Stage Pill */}
        <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[44%] items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-1.5 shadow-xl backdrop-blur">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: simStageData.tradeColor }}
          />
          <span className="shrink-0 font-mono text-xs font-bold text-cyan-300">
            FASE {simStageData.id}/12
          </span>
          <span className="truncate text-xs font-semibold text-white">
            {simStageData.tradeLabel}: {simStageData.shortTitle}
          </span>
        </div>

        {/* Top-Right: Simulator Engineering Toggles */}
        <div className="pointer-events-auto absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur">
          <button
            onClick={onToggleSimSlope}
            title="Bytt mellom 3× tydeliggjort fall (lett å se i 3D) og 1:1 eksakt fysisk skala"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              simExaggeratedSlope
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Mountain className="h-3.5 w-3.5" />
            {simExaggeratedSlope ? '3× fall' : '1:1 fall'}
          </button>

          <button
            onClick={onToggleSimDefect}
            title="Simuler støpefeil (motfall/svanke) for å se vann samle seg i dam!"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              simDefect
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {simDefect ? 'Motfall: PÅ' : 'Test motfall'}
          </button>

          <button
            onClick={onToggleSimCallouts}
            title="Vis/skjul 3D-merkelapper"
            className={`rounded-lg p-1.5 text-xs transition ${
              simShowCallouts ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            {simShowCallouts ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>

          <button
            onClick={onResetCamera}
            title="Nullstill kamera (R)"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Bottom-Center: Interactive Continuous Animation Scrubber + Play/Speed Controls */}
        <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex w-[92%] max-w-2xl -translate-x-1/2 flex-col gap-2 rounded-2xl border border-slate-700/80 bg-slate-950/92 px-4 py-3 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              onClick={onToggleSimPlay}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                simPlaying
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              }`}
            >
              {simPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {simPlaying ? 'Pause' : 'Spill'}
            </button>

            <input
              type="range"
              min={0}
              max={FLOOR_SIM_STAGES.length - 0.001}
              step={0.01}
              value={simTotalProgress}
              onChange={(e) => onScrubSim(parseFloat(e.target.value))}
              className="h-2 flex-1 cursor-pointer accent-cyan-400"
            />

            <button
              onClick={onCycleSimSpeed}
              title="Bytt avspillingshastighet"
              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] font-bold text-sky-300 hover:border-sky-400"
            >
              {simSpeed}×
            </button>
          </div>

          {/* Color-coded 12-stage trade progress dots */}
          <div className="grid grid-cols-12 gap-1">
            {FLOOR_SIM_STAGES.map((st) => {
              const active = st.id === simStageData.id;
              const passed = st.id < simStageData.id;
              return (
                <button
                  key={st.id}
                  onClick={() => onScrubSim(st.id - 1 + 0.05)}
                  title={`${st.id}. ${st.tradeLabel}: ${st.title}`}
                  className={`h-2 rounded-full transition-all ${
                    active ? 'scale-y-125 ring-2 ring-white/70' : passed ? 'opacity-85' : 'opacity-30 hover:opacity-60'
                  }`}
                  style={{ backgroundColor: st.tradeColor }}
                />
              );
            })}
          </div>
        </div>
      </>
    );
  }

  if (mode === 'bathroom') {
    return (
      <>
        {/* Top-left: Bathroom Step Indicator & Direct Zoom Chips */}
        <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[34%] flex-col gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-slate-950/90 px-3 py-1.5 shadow-lg backdrop-blur">
            <Droplets className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span className="shrink-0 font-mono text-xs font-bold text-cyan-300">
              BAD {bathroomStepData.id}/10
            </span>
            <span className="truncate text-xs font-semibold text-slate-100">
              {bathroomStepData.title}
            </span>
          </div>

          {bathroomStepData.hotspots.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur">
                Zoom detalj:
              </span>
              {bathroomStepData.hotspots.map((hs) => {
                const selected = activeHotspot?.id === hs.id;
                return (
                  <button
                    key={hs.id}
                    onClick={() => onSelectHotspot(hs)}
                    className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow backdrop-blur transition ${
                      selected
                        ? 'border-cyan-300 bg-cyan-400 text-slate-950'
                        : 'border-slate-700 bg-slate-900/85 text-slate-200 hover:border-cyan-400 hover:text-white'
                    }`}
                  >
                    <Crosshair className="h-3 w-3" />
                    {hs.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Right: Bathroom Technical Overlays (Våtsoner, NEK 400 El-soner, Fall & Snusirkel, Kun nytt) */}
        <div className="pointer-events-auto absolute right-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur">
          <button
            onClick={() => onToggleBathroomOverlay('wetZones')}
            title="Vis/skjul BVN våtsone-avgrensning"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              bathroomOverlays.wetZones
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Droplets className="h-3.5 w-3.5" />
            Våtsone
          </button>

          <button
            onClick={() => onToggleBathroomOverlay('elecZones')}
            title="Vis/skjul NEK 400 elektriske sikkerhetssoner (Sone 1 & 2)"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              bathroomOverlays.elecZones
                ? 'bg-rose-500 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            El-soner
          </button>

          <button
            onClick={() => onToggleBathroomOverlay('slopeAndCircle')}
            title="Vis/skjul fallpiler 1:50 & Ø 1500 mm snusirkel (§ 12-9)"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              bathroomOverlays.slopeAndCircle
                ? 'bg-emerald-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Fall & Ø1500
          </button>

          <button
            onClick={onToggleHighlightNew}
            title="Fremhev kun nytt i dette trinnet (F)"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              highlightNewOnly
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Focus className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Kun nytt</span>
          </button>

          <button
            onClick={onToggleHotspots}
            title="Vis/skjul 3D-pinner"
            className={`rounded-lg p-1.5 text-xs font-semibold transition ${
              showHotspots ? 'bg-slate-800 text-cyan-300' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={onResetCamera}
            title="Nullstill kamera (R)"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-lg border border-slate-800/70 bg-slate-950/75 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur md:block">
          2,40 × 2,40 m TEK17-bad · ←/→: Bytt trinn · F: Kun nytt · R: Nullstill kamera
        </div>
      </>
    );
  }

  if (mode === 'macro') {
    const macroList: { id: MacroDetailId; short: string }[] = [
      { id: 'bolt_joint', short: '🔩 Bolt M12 & svill' },
      { id: 'wall_section', short: '🧱 Yttervegg 8 sjikt' },
      { id: 'roof_truss', short: '🏗️ Takstol & beslag' },
      { id: 'wetroom_drain', short: '🚿 Våtrom & sluk' },
      { id: 'window_seal', short: '🪟 Vindusfuge' },
      { id: 'floor_junction', short: '🪵 Etasjeskiller' },
      { id: 'chimney_roof', short: '🔥 Pipe i tak' },
      { id: 'manifold_cabinet', short: '🚰 Rør-i-rør skap' },
    ];
    const energyRes = calculateTek17Energy(energyParams, 150);

    return (
      <>
        {/* Top-left Macro Selector Pills (All 8 1:1 Engineering Cutaways) */}
        <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[74%] flex-wrap gap-1.5">
          {macroList.map((m) => (
            <button
              key={m.id}
              onClick={() => onSelectMacro(m.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur transition ${
                macroId === m.id
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-slate-700/80 bg-slate-900/85 text-slate-200 hover:border-slate-500'
              }`}
            >
              {m.short}
            </button>
          ))}
        </div>

        {/* Live Wall U-Value Link when inspecting wall_section */}
        {macroId === 'wall_section' && (
          <button
            onClick={onOpenCalculator}
            className="pointer-events-auto absolute right-3 top-14 z-20 flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-slate-950/90 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 shadow-lg backdrop-blur hover:border-emerald-400"
          >
            <Thermometer className="h-3.5 w-3.5" />
            <span>
              {energyParams.wallInsulationMm} mm · U = {energyRes.uWall.toFixed(2)} (endre)
            </span>
          </button>
        )}

        {/* Bottom-center Explode Layers Slider */}
        <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 rounded-xl border border-slate-700/80 bg-slate-950/90 px-4 py-2.5 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-sky-400" />
            <span className="text-xs font-semibold text-slate-200">Eksploder lag</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={macroExplode}
            onChange={(e) => onChangeMacroExplode(parseFloat(e.target.value))}
            className="h-1.5 w-40 cursor-pointer accent-sky-400"
          />
          <span className="w-9 font-mono text-xs font-bold text-sky-300">
            {Math.round(macroExplode * 100)}%
          </span>
          <div className="h-4 w-px bg-slate-700" />
          <button
            onClick={onToggleMacroLabels}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              macroLabels ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {macroLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            Merkelapper
          </button>
        </div>

        {/* Top-right Badge */}
        <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-lg border border-sky-500/30 bg-slate-950/85 px-3 py-1.5 text-right backdrop-blur">
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
            1:1 Ingeniørsnitt
          </div>
          <div className="text-[11px] font-semibold text-slate-100">
            {MACRO_DETAILS[macroId].tek17Badge}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Top-Left: Active Step Indicator & Direct Hotspot Shortcuts */}
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[43%] flex-col gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-950/85 px-3 py-1.5 shadow-lg backdrop-blur">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: currentStepData.phaseColor }}
          />
          <span className="shrink-0 font-mono text-xs font-bold text-sky-300">
            STEG {currentStepData.id}/16
          </span>
          <span className="truncate text-xs font-semibold text-slate-100">
            {currentStepData.title}
          </span>
        </div>

        {currentStepData.hotspots.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 backdrop-blur">
              Zoom til detalj:
            </span>
            {currentStepData.hotspots.map((hs) => {
              const selected = activeHotspot?.id === hs.id;
              return (
                <button
                  key={hs.id}
                  onClick={() => onSelectHotspot(hs)}
                  className={`flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold shadow backdrop-blur transition ${
                    selected
                      ? 'border-sky-300 bg-sky-400 text-slate-950'
                      : 'border-slate-700 bg-slate-900/85 text-slate-200 hover:border-sky-400 hover:text-white'
                  }`}
                >
                  <Crosshair className="h-3 w-3" />
                  {hs.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Top-Right: 3D Tool Buttons */}
      <div className="pointer-events-auto absolute right-3 top-3 z-20 flex flex-col items-end gap-2">
        <div className="flex flex-wrap items-center justify-end gap-1 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur">
          <button
            onClick={onToggleHighlightNew}
            title="Fremhev kun nytt i dette steget (gjør tidligere steg gjennomsiktige) (F)"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              highlightNewOnly
                ? 'bg-amber-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Focus className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Kun nytt</span>
          </button>

          <button
            onClick={onToggleDimensions}
            title="Vis/skjul 3D CAD-målstreker på huset (M)"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              showDimensions
                ? 'bg-emerald-400 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Mål</span>
          </button>

          <button
            onClick={() => setOpenMenu(openMenu === 'cutaway' ? 'none' : 'cutaway')}
            title="Gjennomskjæring / Snittplan (X)"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              cutaway.enabled || openMenu === 'cutaway'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Scissors className="h-3.5 w-3.5" />
            Snitt
          </button>

          <button
            onClick={() => setOpenMenu(openMenu === 'layers' ? 'none' : 'layers')}
            title="Vis/skjul byggelag"
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              openMenu === 'layers'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Lag
          </button>

          <button
            onClick={onToggleHotspots}
            title="Vis/skjul 3D-detaljpinner"
            className={`rounded-lg p-1.5 text-xs font-semibold transition ${
              showHotspots ? 'bg-slate-800 text-sky-300' : 'text-slate-400 hover:bg-slate-800'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={onResetCamera}
            title="Nullstill kamera (R)"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause gjennomgang' : 'Spill av byggeprosessen'}
            className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              isPlaying
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Cutaway Popover */}
        {openMenu === 'cutaway' && (
          <div className="w-68 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">3D Snittplan</span>
              <button
                onClick={() => onChangeCutaway({ ...cutaway, enabled: !cutaway.enabled })}
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                  cutaway.enabled ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                }`}
              >
                {cutaway.enabled ? 'PÅ' : 'AV'}
              </button>
            </div>
            <div className="mb-2.5 grid grid-cols-3 gap-1">
              {(
                [
                  { axis: 'x', label: 'X (Lengde)' },
                  { axis: 'y', label: 'Y (Etasje)' },
                  { axis: 'z', label: 'Z (Dybde)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.axis}
                  onClick={() =>
                    onChangeCutaway({ enabled: true, axis: opt.axis, value: cutaway.value })
                  }
                  className={`rounded-md py-1 text-[11px] font-semibold transition ${
                    cutaway.axis === opt.axis && cutaway.enabled
                      ? 'bg-sky-500/25 text-sky-300 ring-1 ring-sky-400/60'
                      : 'bg-slate-900 text-slate-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.01}
                value={cutaway.value}
                onChange={(e) =>
                  onChangeCutaway({ ...cutaway, enabled: true, value: parseFloat(e.target.value) })
                }
                className="h-1.5 flex-1 cursor-pointer accent-sky-400"
              />
              <span className="w-8 font-mono text-[11px] text-sky-300">
                {Math.round(cutaway.value * 100)}%
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-slate-800 pt-2">
              <span className="text-[11px] text-slate-300">Auto-snitt på steg 12–15</span>
              <button
                onClick={onToggleAutoCutaway}
                className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                  autoCutaway
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {autoCutaway ? 'PÅ' : 'AV'}
              </button>
            </div>
          </div>
        )}

        {/* Layers Popover */}
        {openMenu === 'layers' && (
          <div className="w-64 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-100">Byggelag (Synlighet)</span>
              <div className="flex gap-1">
                <button
                  onClick={onApplyXrayPreset}
                  className="flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-500/30"
                  title="Skjul kledning & tak for å se konstruksjon, bolter og rør"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  Røntgen
                </button>
                <button
                  onClick={onResetLayers}
                  className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:text-white"
                >
                  Alle
                </button>
              </div>
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
              {LAYER_LABELS.map((item) => {
                const on = layers[item.key];
                return (
                  <button
                    key={item.key}
                    onClick={() => onToggleLayer(item.key)}
                    className={`flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-[11px] transition ${
                      on ? 'bg-slate-900 text-slate-100' : 'bg-slate-950 text-slate-500 line-through'
                    }`}
                  >
                    <span>{item.label}</span>
                    {on ? (
                      <Eye className="h-3.5 w-3.5 text-sky-400" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom-center Live Micro-Phase Builder HUD when Workers are ON in House Mode! */}
      {workersEnabled && HOUSE_STEP_MICRO_PHASES[currentStepData.id] && (
        <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 flex w-[92%] max-w-2xl -translate-x-1/2 flex-col gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={onToggleStepMicroPlay}
                title={stepMicroPlaying ? 'Pause delsteg' : 'Spill delsteg'}
                className="flex items-center gap-1 rounded-md bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-orange-400"
              >
                {stepMicroPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {stepMicroPlaying ? 'Pause' : 'Spill'}
              </button>
              <button
                onClick={onReplayStepMicro}
                title="Se hele steget bygges fra 0 %"
                className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-orange-400 hover:text-white"
              >
                <RotateCcw className="h-3 w-3" />
                På nytt
              </button>
              <button
                onClick={cycleMicroSpeed}
                title="Endre byggehastighet (0,5× / 1× / 2×)"
                className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 hover:border-amber-400 hover:text-amber-200"
              >
                {microSpeed}×
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={stepMicroProgress}
              onChange={(e) => onScrubStepMicro(parseFloat(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-orange-400"
            />
            <button
              onClick={() => onScrubStepMicro(1)}
              className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 hover:bg-slate-700"
              title="Hopp rett til 100 % ferdig steg"
            >
              {Math.round(stepMicroProgress * 100)}%
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {HOUSE_STEP_MICRO_PHASES[currentStepData.id].map((mp, idx) => {
              const isDone = stepMicroProgress >= mp.end - 0.005;
              const isActive = stepMicroProgress >= mp.start && stepMicroProgress < mp.end;
              return (
                <button
                  key={idx}
                  onClick={() => onScrubStepMicro(Math.min(0.99, mp.start + 0.02))}
                  className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                    isActive
                      ? 'bg-orange-500/25 text-orange-200 ring-1 ring-orange-400/70'
                      : isDone
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span>{mp.label}</span>
                  {isDone && <span className="text-emerald-400">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-left camera & shortcut hint (only when micro HUD is hidden) */}
      {!workersEnabled && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-lg border border-slate-800/70 bg-slate-950/75 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur md:block">
          Roter/Zoom · ←/→: Steg · F: Kun nytt · M: CAD-mål · X: Snitt · R: Nullstill
        </div>
      )}
    </>
  );
});
