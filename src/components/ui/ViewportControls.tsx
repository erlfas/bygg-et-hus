import React, { useEffect, useMemo, useState } from 'react';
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
  Waves,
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
  onFocusPond?: () => void;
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

const MACRO_LIST: { id: MacroDetailId; short: string }[] = [
  { id: 'bolt_joint', short: '🔩 Bolt M12 & svill' },
  { id: 'wall_section', short: '🧱 Yttervegg 7 sjikt' },
  { id: 'roof_truss', short: '🏗️ Takstol & beslag' },
  { id: 'wetroom_drain', short: '🚿 Våtrom & sluk' },
  { id: 'window_seal', short: '🪟 Vindusfuge' },
  { id: 'floor_junction', short: '🪵 Etasjeskiller' },
  { id: 'chimney_roof', short: '🔥 Pipe i tak' },
  { id: 'manifold_cabinet', short: '🚰 Rør-i-rør skap' },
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
  onFocusPond,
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
  const macroEnergyRes = useMemo(() => calculateTek17Energy(energyParams, 150), [energyParams]);

  // Auto-close Snitt/Lag popovers on mode switch or Escape key
  useEffect(() => {
    setOpenMenu('none');
  }, [mode]);

  useEffect(() => {
    if (openMenu === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu]);

  const cycleMicroSpeed = () => {
    const next =
      microSpeed === 1
        ? 2
        : microSpeed === 2
        ? 5
        : microSpeed === 5
        ? 10
        : microSpeed === 10
        ? 0.5
        : 1;
    setMicroSpeed(next);
    liveBuildSync.speed = next;
  };

  if (mode === 'floorsim') {
    return (
      <>
        {/* Top HUD Row: Active Trade/Stage Pill + Engineering Toggles (never overlaps on mobile) */}
        <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-start justify-between gap-1.5 sm:inset-x-3 sm:top-3 sm:gap-2">
          <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 shadow-xl backdrop-blur sm:max-w-[44%] sm:flex-none sm:gap-2 sm:px-3">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: simStageData.tradeColor }}
            />
            <span className="shrink-0 font-mono text-[11px] font-bold text-cyan-300 sm:text-xs">
              <span className="hidden sm:inline">FASE </span>
              {simStageData.id}/12
            </span>
            <span className="truncate text-[11px] font-semibold text-white sm:text-xs">
              {simStageData.tradeLabel}: {simStageData.shortTitle}
            </span>
          </div>

          <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur">
            <button
              onClick={onToggleSimSlope}
              title="Bytt mellom 3× tydeliggjort fall (lett å se i 3D) og 1:1 eksakt fysisk skala"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                simExaggeratedSlope
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Mountain className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{simExaggeratedSlope ? '3× fall' : '1:1 fall'}</span>
            </button>

            <button
              onClick={onToggleSimDefect}
              title="Simuler støpefeil (motfall/svanke) for å se vann samle seg i dam!"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                simDefect
                  ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{simDefect ? 'Motfall: PÅ' : 'Test motfall'}</span>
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

            {onFocusPond && (
              <button
                onClick={onFocusPond}
                title="Fly kamera til skogsdammen med refleksjoner og bølger (P)"
                className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-1.5 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/40 transition hover:bg-cyan-400 hover:text-slate-950 sm:px-2"
              >
                <Waves className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dam</span>
              </button>
            )}

            <button
              onClick={onResetCamera}
              title="Nullstill kamera til huset (R)"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Bottom-Center: Interactive Continuous Animation Scrubber + Play/Speed Controls */}
        <div className="pointer-events-auto absolute bottom-2 left-1/2 z-20 flex w-[calc(100%-1rem)] max-w-2xl -translate-x-1/2 flex-col gap-2 rounded-2xl border border-slate-700/80 bg-slate-950/92 px-3 py-2.5 shadow-2xl backdrop-blur sm:bottom-4 sm:w-[92%] sm:px-4 sm:py-3">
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
        {/* Top HUD Row: Bathroom Step Pill + Technical Overlays (zero overlap on mobile) */}
        <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-start justify-between gap-1.5 sm:inset-x-3 sm:top-3 sm:gap-2">
          <div className="pointer-events-auto flex min-w-0 flex-1 flex-col gap-2 sm:max-w-[34%] sm:flex-none">
            <div className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-slate-950/90 px-2.5 py-1.5 shadow-lg backdrop-blur sm:gap-2 sm:px-3">
              <Droplets className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <span className="shrink-0 font-mono text-[11px] font-bold text-cyan-300 sm:text-xs">
                <span className="hidden sm:inline">BAD </span>
                {bathroomStepData.id}/10
              </span>
              <span className="truncate text-[11px] font-semibold text-slate-100 sm:text-xs">
                {bathroomStepData.title}
              </span>
            </div>

            {bathroomStepData.hotspots.length > 0 && (
              <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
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

          <div className="pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur sm:gap-1">
            <button
              onClick={() => onToggleBathroomOverlay('wetZones')}
              title="Vis/skjul BVN våtsone-avgrensning"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                bathroomOverlays.wetZones
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Våtsone</span>
            </button>

            <button
              onClick={() => onToggleBathroomOverlay('elecZones')}
              title="Vis/skjul NEK 400 elektriske sikkerhetssoner (Sone 1 & 2)"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                bathroomOverlays.elecZones
                  ? 'bg-rose-500 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden md:inline">El-soner</span>
            </button>

            <button
              onClick={() => onToggleBathroomOverlay('slopeAndCircle')}
              title="Vis/skjul fallpiler 1:50 & Ø 1500 mm snusirkel (§ 12-9)"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                bathroomOverlays.slopeAndCircle
                  ? 'bg-emerald-400 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Fall & Ø1500</span>
            </button>

            <button
              onClick={onToggleHighlightNew}
              title="Fremhev kun nytt i dette trinnet (F)"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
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

            {onFocusPond && (
              <button
                onClick={onFocusPond}
                title="Fly kamera til skogsdammen med refleksjoner og bølger (P)"
                className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-1.5 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/40 transition hover:bg-cyan-400 hover:text-slate-950 sm:px-2"
              >
                <Waves className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dam</span>
              </button>
            )}

            <button
              onClick={onResetCamera}
              title="Nullstill kamera til huset (R)"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden rounded-lg border border-slate-800/70 bg-slate-950/75 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur md:block">
          2,40 × 2,40 m TEK17-bad · ←/→: Bytt trinn · F: Kun nytt · R: Nullstill kamera
        </div>
      </>
    );
  }

  if (mode === 'macro') {
    return (
      <>
        {/* Top-left Macro Selector Pills (All 8 1:1 Engineering Cutaways) */}
        <div className="no-scrollbar pointer-events-auto absolute left-2 right-2 top-2 z-20 flex flex-nowrap gap-1.5 overflow-x-auto pb-1 sm:left-3 sm:right-auto sm:top-3 sm:max-w-[74%] sm:flex-wrap sm:overflow-visible sm:pb-0">
          {MACRO_LIST.map((m) => (
            <button
              key={m.id}
              onClick={() => onSelectMacro(m.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur transition ${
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
            className="pointer-events-auto absolute right-2 top-12 z-20 flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-slate-950/90 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 shadow-lg backdrop-blur hover:border-emerald-400 sm:right-3 sm:top-14"
          >
            <Thermometer className="h-3.5 w-3.5" />
            <span>
              {energyParams.wallInsulationMm} mm · U = {macroEnergyRes.uWall.toFixed(2)} (endre)
            </span>
          </button>
        )}

        {/* Bottom-center Explode Layers Slider */}
        <div className="pointer-events-auto absolute bottom-2 left-1/2 z-20 flex w-[calc(100%-1rem)] max-w-md -translate-x-1/2 items-center gap-2.5 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 py-2 shadow-2xl backdrop-blur sm:bottom-4 sm:w-auto sm:max-w-none sm:gap-4 sm:px-4 sm:py-2.5">
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <SlidersHorizontal className="h-4 w-4 text-sky-400" />
            <span className="hidden text-xs font-semibold text-slate-200 sm:inline">Eksploder lag</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={macroExplode}
            onChange={(e) => onChangeMacroExplode(parseFloat(e.target.value))}
            className="h-1.5 min-w-0 flex-1 cursor-pointer accent-sky-400 sm:w-40 sm:flex-none"
          />
          <span className="w-9 shrink-0 font-mono text-xs font-bold text-sky-300">
            {Math.round(macroExplode * 100)}%
          </span>
          <div className="h-4 w-px shrink-0 bg-slate-700" />
          <button
            onClick={onToggleMacroLabels}
            title="Vis/skjul 3D-merkelapper"
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium transition sm:px-2.5 ${
              macroLabels ? 'bg-sky-500/20 text-sky-300' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {macroLabels ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">Merkelapper</span>
          </button>
        </div>

        {/* Top-right Badge */}
        <div className="pointer-events-none absolute right-3 top-3 z-20 hidden rounded-lg border border-sky-500/30 bg-slate-950/85 px-3 py-1.5 text-right backdrop-blur sm:block">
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
      {/* Top HUD Row: Active Step Pill + 3D Tool Buttons (flexbox guarantees zero overlap on mobile) */}
      <div className="pointer-events-none absolute inset-x-2 top-2 z-20 flex items-start justify-between gap-1.5 sm:inset-x-3 sm:top-3 sm:gap-2">
        <div className="pointer-events-auto flex min-w-0 flex-1 flex-col gap-2 sm:max-w-[43%] sm:flex-none">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-950/85 px-2.5 py-1.5 shadow-lg backdrop-blur sm:gap-2 sm:px-3">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: currentStepData.phaseColor }}
            />
            <span className="shrink-0 font-mono text-[11px] font-bold text-sky-300 sm:text-xs">
              <span className="hidden sm:inline">STEG </span>
              {currentStepData.id}/16
            </span>
            <span className="truncate text-[11px] font-semibold text-slate-100 sm:text-xs">
              {currentStepData.title}
            </span>
          </div>

          {currentStepData.hotspots.length > 0 && (
            <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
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

          <div className="hidden items-center gap-1.5 self-start rounded-lg border border-slate-800/80 bg-slate-950/75 px-2.5 py-1 text-[10px] font-medium text-slate-300 backdrop-blur md:flex">
            <span className="font-mono text-cyan-300">↑↓←→</span>
            <span>Gå rundt i terrenget (Shift = raskere)</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-cyan-300">P</span>
            <span>Dam</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-sky-300">R</span>
            <span>Huset</span>
          </div>
        </div>

        {/* Top-Right: 3D Tool Buttons */}
        <div className="pointer-events-auto flex shrink-0 flex-col items-end gap-2">
          <div className="flex flex-wrap items-center justify-end gap-0.5 rounded-xl border border-slate-700/80 bg-slate-950/90 p-1 shadow-xl backdrop-blur sm:gap-1">
            <button
              onClick={onToggleHighlightNew}
              title="Fremhev kun nytt i dette steget (gjør tidligere steg gjennomsiktige) (F)"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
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
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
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
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                cutaway.enabled || openMenu === 'cutaway'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Scissors className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Snitt</span>
            </button>

            <button
              onClick={() => setOpenMenu(openMenu === 'layers' ? 'none' : 'layers')}
              title="Vis/skjul byggelag"
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
                openMenu === 'layers'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lag</span>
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

            {onFocusPond && (
              <button
                onClick={onFocusPond}
                title="Fly kamera til skogsdammen med refleksjoner og bølger (P)"
                className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-1.5 py-1.5 text-xs font-semibold text-cyan-200 ring-1 ring-cyan-400/40 transition hover:bg-cyan-400 hover:text-slate-950 sm:px-2"
              >
                <Waves className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dam</span>
              </button>
            )}

            <button
              onClick={onResetCamera}
              title="Nullstill kamera til huset (R)"
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={onTogglePlay}
              title={isPlaying ? 'Pause gjennomgang' : 'Spill av byggeprosessen'}
              className={`flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold transition sm:px-2 ${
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
            <div className="w-68 max-w-[calc(100vw-1rem)] rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur">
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
            <div className="w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-2xl backdrop-blur">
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
      </div>

      {/* Bottom-center Live Micro-Phase Builder HUD when Workers are ON in House Mode! */}
      {workersEnabled && HOUSE_STEP_MICRO_PHASES[currentStepData.id] && (
        <div className="pointer-events-auto absolute bottom-2 left-1/2 z-20 flex w-[calc(100%-1rem)] max-w-2xl -translate-x-1/2 flex-col gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 px-2.5 py-1.5 shadow-2xl backdrop-blur sm:bottom-3 sm:w-[92%] sm:px-3 sm:py-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                onClick={onToggleStepMicroPlay}
                title={stepMicroPlaying ? 'Pause delsteg' : 'Spill delsteg'}
                className="flex items-center gap-1 rounded-md bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-orange-400"
              >
                {stepMicroPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                <span className="hidden sm:inline">{stepMicroPlaying ? 'Pause' : 'Spill'}</span>
              </button>
              <button
                onClick={onReplayStepMicro}
                title="Se hele steget bygges fra 0 %"
                className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-orange-400 hover:text-white sm:px-2"
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">På nytt</span>
              </button>
              <button
                onClick={cycleMicroSpeed}
                title="Endre byggehastighet (1× = ekte gangtempo, eller 2× / 5× / 10× / 0,5×)"
                className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 hover:border-amber-400 hover:text-amber-200"
              >
                {microSpeed}×
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={stepMicroProgress}
              onChange={(e) => onScrubStepMicro(parseFloat(e.target.value))}
              className="h-1.5 min-w-0 flex-1 cursor-pointer accent-orange-400"
            />
            <button
              onClick={() => onScrubStepMicro(1)}
              className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 hover:bg-slate-700"
              title="Hopp rett til 100 % ferdig steg"
            >
              {Math.round(stepMicroProgress * 100)}%
            </button>
          </div>
          <div className="no-scrollbar flex flex-nowrap items-center gap-1 overflow-x-auto sm:flex-wrap sm:overflow-visible">
            {HOUSE_STEP_MICRO_PHASES[currentStepData.id].map((mp, idx) => {
              const isDone = stepMicroProgress >= mp.end - 0.005;
              const isActive = stepMicroProgress >= mp.start && stepMicroProgress < mp.end;
              return (
                <button
                  key={idx}
                  onClick={() => onScrubStepMicro(Math.min(0.99, mp.start + 0.02))}
                  className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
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
          ↑↓←→: Gå rundt · Alt+←/→: Steg · P: Dam · F: Kun nytt · M: CAD-mål · X: Snitt · R: Nullstill
        </div>
      )}
    </>
  );
});
