import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Droplets,
  HardHat,
  Microscope,
  Moon,
  PlayCircle,
  Search,
  Sun,
  Thermometer,
  X,
} from 'lucide-react';
import { liveBuildSync, resetLiveBuildSync } from './components/three/constructionSync';
import { MACRO_DETAILS, TEK17_STEPS } from './data/tek17Steps';
import { BATHROOM_STEPS } from './data/bathroomGuideSteps';
import { FLOOR_SIM_STAGES } from './data/floorPourStages';
import {
  CLIMATE_ZONES,
  DEFAULT_ENERGY_PARAMS,
  calculateTek17Energy,
} from './data/climateZones';
import {
  ClimateZoneId,
  CutawayState,
  DetailHotspot,
  EnergyParams,
  LayerKey,
  LayerVisibility,
  MacroDetailId,
} from './types/tek17';
import { SceneCanvas } from './components/three/SceneCanvas';
import { NORDIC_POND_CAMERA_PRESET } from './components/three/NordicGardenPond3D';
import { BathroomOverlays } from './components/three/BathroomGuideScene';
import { StepSidebar } from './components/ui/StepSidebar';
import { BathroomSidebar } from './components/ui/BathroomSidebar';
import { ViewportControls } from './components/ui/ViewportControls';
import { InspectorPanel } from './components/ui/InspectorPanel';
import { BathroomInspectorPanel } from './components/ui/BathroomInspectorPanel';
import { FloorSimInspector } from './components/ui/FloorSimInspector';
import { BottomTimeline } from './components/ui/BottomTimeline';
import { Tek17CalculatorModal } from './components/ui/Tek17CalculatorModal';
import { BackgroundMusicControl } from './components/ui/BackgroundMusicControl';
import {
  loadPersistedMusicPrefs,
  savePersistedMusicPrefs,
} from './audio/backgroundMusicEngine';

const DEFAULT_LAYERS: LayerVisibility = {
  terrain: true,
  foundation: true,
  fasteners: true,
  framing: true,
  membranes: true,
  insulation: true,
  envelope: true,
  roof: true,
  mep: true,
  interior: true,
  tek17Overlays: true,
};

const STORAGE_KEY = 'tek17-husguide-checklist-v1';
const POND_AUTO_FOCUS_REVISION = 'nordic-pond-showcase-v1';

export default function App() {
  const [mode, setMode] = useState<'house' | 'bathroom' | 'floorsim' | 'macro'>('house');
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [bathroomStep, setBathroomStep] = useState<number>(1);
  const [bathroomOverlays, setBathroomOverlays] = useState<BathroomOverlays>({
    wetZones: false,
    elecZones: false,
    slopeAndCircle: false,
  });

  // Animated 12-stage Floor-Pour, Heating Cable & Membrane Simulator state
  const [simTotalProgress, setSimTotalProgress] = useState<number>(0); // 0..11.999
  const [simPlaying, setSimPlaying] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1);
  const [simExaggeratedSlope, setSimExaggeratedSlope] = useState<boolean>(true);
  const [simDefect, setSimDefect] = useState<boolean>(false);
  const [simShowCallouts, setSimShowCallouts] = useState<boolean>(true);
  const [workersEnabled, setWorkersEnabled] = useState<boolean>(true);
  const [workerBubbles, setWorkerBubbles] = useState<boolean>(true);
  const [daylightMode, setDaylightMode] = useState<boolean>(true);
  const [musicPrefs, setMusicPrefs] = useState(() => loadPersistedMusicPrefs());

  useEffect(() => {
    savePersistedMusicPrefs(musicPrefs);
  }, [musicPrefs]);

  const handleToggleMusic = useCallback(() => {
    setMusicPrefs((prev) => ({
      ...prev,
      enabled: !prev.enabled,
      volume: !prev.enabled && prev.volume < 0.03 ? 0.28 : prev.volume,
    }));
  }, []);

  const handleChangeMusicVolume = useCallback((nextVolume: number) => {
    setMusicPrefs((prev) => ({ ...prev, volume: nextVolume }));
  }, []);
  const [stepMicroProgress, setStepMicroProgress] = useState<number>(0);
  const [stepMicroPlaying, setStepMicroPlaying] = useState<boolean>(true);
  const prevSimStageRef = useRef<number>(1);

  const simStage = Math.min(FLOOR_SIM_STAGES.length, Math.floor(simTotalProgress) + 1);
  const simStageProgress = Math.min(1, Math.max(0, simTotalProgress - (simStage - 1)));
  const simStageData = FLOOR_SIM_STAGES[simStage - 1] ?? FLOOR_SIM_STAGES[0];

  const [activeHotspot, setActiveHotspot] = useState<DetailHotspot | null>(null);
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS);
  const [cutaway, setCutaway] = useState<CutawayState>({ enabled: false, axis: 'z', value: 0.52 });
  const [autoCutaway, setAutoCutaway] = useState<boolean>(true);
  const [highlightNewOnly, setHighlightNewOnly] = useState<boolean>(false);
  const [showDimensions, setShowDimensions] = useState<boolean>(false);
  const [showHotspots, setShowHotspots] = useState<boolean>(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1100 : false
  );
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  // Climate zone & TEK17 Energy Calculator state
  const [climateZoneId, setClimateZoneId] = useState<ClimateZoneId>('ostlandet');
  const [energyParams, setEnergyParams] = useState<EnergyParams>(DEFAULT_ENERGY_PARAMS);
  const [calcOpen, setCalcOpen] = useState<boolean>(false);

  // Macro detail state
  const [macroId, setMacroId] = useState<MacroDetailId>('bolt_joint');
  const [macroExplode, setMacroExplode] = useState<number>(0.35);
  const [macroLabels, setMacroLabels] = useState<boolean>(true);

  // Search bar state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [searchOpen]);

  // Saved checklist progress
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedItems));
    } catch {
      // ignore storage errors
    }
  }, [checkedItems]);

  const currentStepData = useMemo(
    () => TEK17_STEPS.find((s) => s.id === currentStep) ?? TEK17_STEPS[0],
    [currentStep]
  );

  const bathroomStepData = useMemo(
    () => BATHROOM_STEPS.find((s) => s.id === bathroomStep) ?? BATHROOM_STEPS[0],
    [bathroomStep]
  );

  const climateZone = CLIMATE_ZONES[climateZoneId];
  const energyResult = useMemo(
    () => calculateTek17Energy(energyParams, 150, climateZoneId),
    [energyParams, climateZoneId]
  );

  // Camera flight target state
  const [cameraRequest, setCameraRequest] = useState<{
    pos: [number, number, number];
    target: [number, number, number];
    key: string;
  }>({
    pos: NORDIC_POND_CAMERA_PRESET.pos,
    target: NORDIC_POND_CAMERA_PRESET.target,
    key: 'init-pond-1',
  });

  const handleFocusPond = useCallback(() => {
    setIsPlaying(false);
    setMode('house');
    setDaylightMode(true);
    setActiveHotspot(null);
    setCameraRequest({
      pos: NORDIC_POND_CAMERA_PRESET.pos,
      target: NORDIC_POND_CAMERA_PRESET.target,
      key: `pond-${Date.now()}`,
    });
  }, []);

  // Ensure live HMR session immediately glides to the uncovered pond view when updated
  useEffect(() => {
    setMode('house');
    setDaylightMode(true);
    setActiveHotspot(null);
    setCameraRequest({
      pos: NORDIC_POND_CAMERA_PRESET.pos,
      target: NORDIC_POND_CAMERA_PRESET.target,
      key: `${POND_AUTO_FOCUS_REVISION}-${Date.now()}`,
    });
  }, [POND_AUTO_FOCUS_REVISION]);

  const handleSelectStep = useCallback(
    (stepId: number) => {
      const found = TEK17_STEPS.find((s) => s.id === stepId);
      if (!found) return;
      setMode('house');
      setCurrentStep(stepId);
      resetLiveBuildSync(0, stepId);
      setStepMicroProgress(0);
      setStepMicroPlaying(true);
      setActiveHotspot(null);
      setCameraRequest({
        pos: found.cameraPos,
        target: found.cameraTarget,
        key: `step-${stepId}-${Date.now()}`,
      });
      if (autoCutaway) {
        if (found.recommendedCutaway) {
          setCutaway(found.recommendedCutaway);
        } else {
          setCutaway((prev) => (prev.enabled ? { ...prev, enabled: false } : prev));
        }
      }
    },
    [autoCutaway]
  );

  const handleToggleSidebar = useCallback(() => setSidebarCollapsed((c) => !c), []);
  const handleClearHotspot = useCallback(() => setActiveHotspot(null), []);
  const handleOpenCalc = useCallback(() => setCalcOpen(true), []);
  const handleExitMacro = useCallback(() => {
    setMobileInspectorOpen(false);
    handleSelectStep(currentStep);
  }, [handleSelectStep, currentStep]);
  const handleToggleSimPlay = useCallback(() => setSimPlaying((p) => !p), []);
  const handleRestartSim = useCallback(() => {
    setSimTotalProgress(0);
    setSimPlaying(true);
  }, []);

  const handleSelectBathroomStep = useCallback((stepId: number) => {
    const found = BATHROOM_STEPS.find((s) => s.id === stepId);
    if (!found) return;
    setIsPlaying(false);
    setMode('bathroom');
    setBathroomStep(stepId);
    setActiveHotspot(null);
    setCameraRequest({
      pos: found.cameraPos,
      target: found.cameraTarget,
      key: `bath-${stepId}-${Date.now()}`,
    });
  }, []);

  const handleOpenBathroomMode = useCallback(() => {
    const found = BATHROOM_STEPS.find((s) => s.id === bathroomStep) ?? BATHROOM_STEPS[0];
    setIsPlaying(false);
    setMode('bathroom');
    setActiveHotspot(null);
    setMobileInspectorOpen(false);
    setCameraRequest({
      pos: found.cameraPos,
      target: found.cameraTarget,
      key: `bath-open-${found.id}-${Date.now()}`,
    });
  }, [bathroomStep]);

  const handleOpenFloorSim = useCallback((startStage = 1) => {
    const st = FLOOR_SIM_STAGES[Math.max(0, Math.min(FLOOR_SIM_STAGES.length - 1, startStage - 1))];
    setIsPlaying(false);
    setMode('floorsim');
    setMobileInspectorOpen(false);
    setSimTotalProgress(st.id - 1);
    setSimPlaying(true);
    prevSimStageRef.current = st.id;
    setCameraRequest({
      pos: st.cameraPos,
      target: st.cameraTarget,
      key: `sim-open-${st.id}-${Date.now()}`,
    });
  }, []);

  const handleSelectSimStage = useCallback((stageId: number) => {
    const st = FLOOR_SIM_STAGES[stageId - 1];
    if (!st) return;
    setSimTotalProgress(stageId - 1 + 0.05);
    prevSimStageRef.current = stageId;
    setCameraRequest({
      pos: st.cameraPos,
      target: st.cameraTarget,
      key: `sim-st-${stageId}-${Date.now()}`,
    });
  }, []);

  // Smooth 60 FPS animation loop when Floor-Pour Simulator is playing
  useEffect(() => {
    if (mode !== 'floorsim' || !simPlaying) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.max(0, Math.min((now - lastTime) / 1000, 0.08));
      lastTime = now;
      setSimTotalProgress((prev) => {
        const safePrev = Number.isFinite(prev) ? Math.max(0, prev) : 0;
        const idx = Math.max(0, Math.min(FLOOR_SIM_STAGES.length - 1, Math.floor(safePrev)));
        const dur = FLOOR_SIM_STAGES[idx]?.durationSec ?? 4.5;
        const next = safePrev + (dt * simSpeed) / dur;
        // Hold nicely inside Stage 12 (Live Water Test) so droplets keep flowing continuously!
        if (next >= FLOOR_SIM_STAGES.length - 0.02) {
          return FLOOR_SIM_STAGES.length - 0.02;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, simPlaying, simSpeed]);

  // Smoothly fly camera to each trade's viewpoint whenever simulator advances to a new stage!
  useEffect(() => {
    if (mode !== 'floorsim') return;
    if (simStage !== prevSimStageRef.current) {
      prevSimStageRef.current = simStage;
      const st = FLOOR_SIM_STAGES[simStage - 1];
      if (st) {
        setCameraRequest({
          pos: st.cameraPos,
          target: st.cameraTarget,
          key: `sim-auto-${st.id}-${Date.now()}`,
        });
      }
    }
  }, [mode, simStage]);

  const handleSelectHotspot = useCallback((hs: DetailHotspot) => {
    setActiveHotspot(hs);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileInspectorOpen(true);
    }
    setCameraRequest({
      pos: hs.cameraPos,
      target: hs.cameraTarget,
      key: `hs-${hs.id}-${Date.now()}`,
    });
    if (hs.cutawayOverride) {
      setCutaway(hs.cutawayOverride);
    }
  }, []);

  const handleResetCamera = useCallback(() => {
    setActiveHotspot(null);
    if (mode === 'bathroom') {
      setCameraRequest({
        pos: bathroomStepData.cameraPos,
        target: bathroomStepData.cameraTarget,
        key: `reset-bath-${Date.now()}`,
      });
    } else if (mode === 'floorsim') {
      setCameraRequest({
        pos: simStageData.cameraPos,
        target: simStageData.cameraTarget,
        key: `reset-sim-${Date.now()}`,
      });
    } else {
      setCameraRequest({
        pos: currentStepData.cameraPos,
        target: currentStepData.cameraTarget,
        key: `reset-${Date.now()}`,
      });
    }
  }, [mode, bathroomStepData, simStageData, currentStepData]);

  const handleToggleLayer = useCallback((key: LayerKey) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleToggleBathroomOverlay = useCallback((key: keyof BathroomOverlays) => {
    setBathroomOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleApplyXrayPreset = useCallback(() => {
    setLayers({
      ...DEFAULT_LAYERS,
      envelope: false,
      roof: false,
      insulation: false,
    });
  }, []);

  const handleResetLayers = useCallback(() => {
    setLayers(DEFAULT_LAYERS);
  }, []);

  const handleToggleCheck = useCallback((id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleOpenMacro = useCallback((id: MacroDetailId) => {
    setIsPlaying(false);
    setMacroId(id);
    setMode('macro');
    setMobileInspectorOpen(false);
  }, []);

  // Auto-play guided construction tour in House mode
  useEffect(() => {
    if (!isPlaying || mode !== 'house') return;
    const timer = window.setInterval(() => {
      setCurrentStep((prev) => {
        const next = prev < TEK17_STEPS.length ? prev + 1 : 1;
        const found = TEK17_STEPS.find((s) => s.id === next)!;
        resetLiveBuildSync(0, next);
        setStepMicroProgress(0);
        setStepMicroPlaying(true);
        setActiveHotspot(null);
        setCameraRequest({
          pos: found.cameraPos,
          target: found.cameraTarget,
          key: `auto-${next}-${Date.now()}`,
        });
        if (autoCutaway) {
          setCutaway(found.recommendedCutaway ?? { enabled: false, axis: 'z', value: 0.52 });
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isPlaying, mode, autoCutaway]);

  // Keyboard shortcuts across House, Bathroom, and Floor Simulator
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (calcOpen) {
          setCalcOpen(false);
          return;
        }
        if (searchOpen) {
          setSearchOpen(false);
          return;
        }
        if (mobileInspectorOpen) {
          setMobileInspectorOpen(false);
          return;
        }
        if (activeHotspot) {
          setActiveHotspot(null);
          return;
        }
      }
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'w') {
        setWorkersEnabled((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === 'l') {
        setDaylightMode((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === 'b') {
        handleToggleMusic();
        return;
      }
      if (mode === 'house') {
        // Bare Arrow keys are dedicated to walking/turning in 3D (SceneCanvas CameraRig); Alt+Arrows or [/] switch steps
        if ((e.altKey && e.key === 'ArrowRight') || e.key === ']') {
          e.preventDefault();
          handleSelectStep(Math.min(TEK17_STEPS.length, currentStep + 1));
        } else if ((e.altKey && e.key === 'ArrowLeft') || e.key === '[') {
          e.preventDefault();
          handleSelectStep(Math.max(1, currentStep - 1));
        } else if (e.key.toLowerCase() === 'p') {
          handleFocusPond();
        } else if (e.key.toLowerCase() === 'r') {
          handleResetCamera();
        } else if (e.key.toLowerCase() === 'x') {
          setCutaway((prev) => ({ ...prev, enabled: !prev.enabled }));
        } else if (e.key.toLowerCase() === 'f') {
          setHighlightNewOnly((v) => !v);
        } else if (e.key.toLowerCase() === 'm') {
          setShowDimensions((v) => !v);
        }
      } else if (mode === 'bathroom') {
        if (e.key === 'ArrowRight') handleSelectBathroomStep(Math.min(BATHROOM_STEPS.length, bathroomStep + 1));
        else if (e.key === 'ArrowLeft') handleSelectBathroomStep(Math.max(1, bathroomStep - 1));
        else if (e.key.toLowerCase() === 'r') handleResetCamera();
        else if (e.key.toLowerCase() === 'f') setHighlightNewOnly((v) => !v);
      } else if (mode === 'floorsim') {
        if (e.key === ' ') {
          e.preventDefault();
          setSimPlaying((p) => !p);
        } else if (e.key === 'ArrowRight') {
          handleSelectSimStage(Math.min(FLOOR_SIM_STAGES.length, simStage + 1));
        } else if (e.key === 'ArrowLeft') {
          handleSelectSimStage(Math.max(1, simStage - 1));
        } else if (e.key.toLowerCase() === 'r') {
          handleResetCamera();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentStep,
    bathroomStep,
    simStage,
    mode,
    calcOpen,
    searchOpen,
    mobileInspectorOpen,
    activeHotspot,
    handleSelectStep,
    handleSelectBathroomStep,
    handleSelectSimStage,
    handleFocusPond,
    handleResetCamera,
    handleToggleMusic,
  ]);

  const { completedChecklist, totalChecklist } = useMemo(() => {
    if (mode === 'bathroom') {
      return {
        totalChecklist: BATHROOM_STEPS.reduce((s, st) => s + st.checklist.length, 0),
        completedChecklist: BATHROOM_STEPS.reduce(
          (s, st) => s + st.checklist.filter((c) => checkedItems[c.id]).length,
          0
        ),
      };
    }
    return {
      totalChecklist: TEK17_STEPS.reduce((s, st) => s + st.checklist.length, 0),
      completedChecklist: TEK17_STEPS.reduce(
        (s, st) => s + st.checklist.filter((c) => checkedItems[c.id]).length,
        0
      ),
    };
  }, [mode, checkedItems]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: {
      targetMode: 'house' | 'bathroom' | 'floorsim' | 'macro';
      stepId: number;
      macroTarget?: MacroDetailId;
      title: string;
      match: string;
      hotspot?: DetailHotspot;
    }[] = [];

    for (const meta of Object.values(MACRO_DETAILS)) {
      const layerText = meta.layers.map((l) => `${l.name} ${l.spec} ${l.note}`).join(' ');
      const text = `${meta.title} ${meta.subtitle} ${meta.description} ${meta.tek17Badge} ${layerText}`.toLowerCase();
      if (text.includes(q)) {
        results.push({
          targetMode: 'macro',
          stepId: 0,
          macroTarget: meta.id,
          title: `🔬 Makro 1:1: ${meta.title}`,
          match: meta.subtitle,
        });
      }
    }

    for (const s of FLOOR_SIM_STAGES) {
      const text = `${s.title} ${s.narration} ${s.tradeLabel}`.toLowerCase();
      if (text.includes(q)) {
        results.push({
          targetMode: 'floorsim',
          stepId: s.id,
          title: `🎬 Gulvfall-sim fase ${s.id}: ${s.shortTitle}`,
          match: `${s.tradeLabel} — ${s.title}`,
        });
      }
    }

    for (const s of BATHROOM_STEPS) {
      const text = `${s.title} ${s.subtitle} ${s.description} ${s.howToSteps.join(' ')}`.toLowerCase();
      const matchedHs = s.hotspots.find(
        (h) => h.label.toLowerCase().includes(q) || h.title.toLowerCase().includes(q)
      );
      if (text.includes(q) || matchedHs) {
        results.push({
          targetMode: 'bathroom',
          stepId: s.id,
          title: `🚿 Bad trinn ${s.id}: ${s.shortTitle}`,
          match: matchedHs ? `Detalj: ${matchedHs.label}` : s.subtitle,
          hotspot: matchedHs,
        });
      }
    }

    for (const s of TEK17_STEPS) {
      const text = `${s.title} ${s.subtitle} ${s.description}`.toLowerCase();
      const matchedRef = s.tek17Refs.find(
        (r) =>
          r.code.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.requirement.toLowerCase().includes(q)
      );
      const matchedMat = s.materials.find(
        (m) =>
          m.item.toLowerCase().includes(q) ||
          m.dimension.toLowerCase().includes(q) ||
          m.fastener.toLowerCase().includes(q)
      );
      const matchedHs = s.hotspots.find(
        (h) => h.label.toLowerCase().includes(q) || h.title.toLowerCase().includes(q)
      );
      if (text.includes(q) || matchedRef || matchedMat || matchedHs) {
        results.push({
          targetMode: 'house',
          stepId: s.id,
          title: `🏠 Hus steg ${s.id}: ${s.shortTitle}`,
          match: matchedHs
            ? `Detalj: ${matchedHs.label}`
            : matchedRef
            ? `${matchedRef.code} — ${matchedRef.title}`
            : matchedMat
            ? `${matchedMat.item} (${matchedMat.dimension})`
            : s.subtitle,
          hotspot: matchedHs,
        });
      }
    }
    return results.slice(0, 8);
  }, [searchQuery]);

  const houseTimelineItems = useMemo(
    () => TEK17_STEPS.map((s) => ({ id: s.id, title: s.title, color: s.phaseColor })),
    []
  );
  const bathTimelineItems = useMemo(
    () => BATHROOM_STEPS.map((s) => ({ id: s.id, title: s.title, color: '#22d3ee' })),
    []
  );

  return (
    <div className="flex h-[100dvh] w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      {/* TOP HEADER BAR */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-2 py-2 sm:px-3 xl:px-4">
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 font-mono text-xs font-extrabold text-slate-950 shadow-md shadow-sky-500/20">
            T17
          </div>
          <div className="hidden lg:block">
            <h1 className="text-sm font-extrabold tracking-tight text-white">
              TEK17 Husguide <span className="text-sky-400">3D</span>
            </h1>
            <p className="text-[10px] text-slate-400">Enebolig · Bad & VVS · Simulering</p>
          </div>
        </div>

        {/* Center Mode Switcher (horizontally scrollable on mobile, centered on desktop) */}
        <div className="no-scrollbar min-w-0 flex-1 overflow-x-auto">
          <div className="flex w-max items-center gap-1 rounded-xl border border-slate-800 bg-slate-900 p-1 lg:mx-auto">
            <button
              onClick={() => handleSelectStep(currentStep)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition sm:px-2.5 ${
                mode === 'house'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span>
                3D Hus<span className="hidden sm:inline"> (16)</span>
              </span>
            </button>

            <button
              onClick={handleOpenBathroomMode}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition sm:px-2.5 ${
                mode === 'bathroom'
                  ? 'bg-cyan-400 text-slate-950 shadow'
                  : 'text-cyan-300 hover:bg-slate-800 hover:text-cyan-200'
              }`}
            >
              <Droplets className="h-3.5 w-3.5 shrink-0" />
              <span>
                Bad & VVS<span className="hidden sm:inline"> (10)</span>
              </span>
            </button>

            <button
              onClick={() => handleOpenFloorSim(simStage)}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition sm:px-2.5 ${
                mode === 'floorsim'
                  ? 'bg-emerald-400 text-slate-950 shadow'
                  : 'text-emerald-300 hover:bg-slate-800 hover:text-emerald-200'
              }`}
            >
              <PlayCircle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Gulvfall<span className="hidden sm:inline">-sim (12)</span>
              </span>
            </button>

            <button
              onClick={() => {
                setIsPlaying(false);
                setMode('macro');
                setMobileInspectorOpen(false);
              }}
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition sm:px-2.5 ${
                mode === 'macro'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Microscope className="h-3.5 w-3.5 shrink-0" />
              <span>
                Makro<span className="hidden sm:inline"> (8)</span>
              </span>
            </button>

            <button
              onClick={() => setWorkersEnabled((v) => !v)}
              title="Slå av/på animerte bygningsarbeidere i The Sims-stil (Hurtigtast: W)"
              className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition sm:px-2.5 ${
                workersEnabled
                  ? 'bg-orange-500 text-slate-950 shadow shadow-orange-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <HardHat className="h-3.5 w-3.5 shrink-0" />
              <span>Arbeidere {workersEnabled ? 'PÅ' : 'AV'}</span>
            </button>

            {workersEnabled && (
              <button
                onClick={() => setWorkerBubbles((v) => !v)}
                title="Vis/skjul Sims-aktivitetsbobler over arbeiderne"
                className={`hidden shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-[10px] font-bold transition xl:inline-flex ${
                  workerBubbles
                    ? 'bg-slate-800 text-orange-300'
                    : 'text-slate-500 hover:bg-slate-800 hover:text-slate-300'
                }`}
              >
                Bobler
              </button>
            )}

            <button
              onClick={() => setDaylightMode((v) => !v)}
              title="Bytt mellom Nordisk dagslys (tomt med skog) og mørk CAD-studio (Hurtigtast: L)"
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition ${
                daylightMode
                  ? 'bg-sky-400/20 text-sky-200 hover:bg-sky-400/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {daylightMode ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden xl:inline">{daylightMode ? 'Dagslys' : 'CAD'}</span>
            </button>

            <BackgroundMusicControl
              enabled={musicPrefs.enabled}
              volume={musicPrefs.volume}
              onToggleEnabled={handleToggleMusic}
              onChangeVolume={handleChangeMusicVolume}
            />

            <button
              onClick={() => setCalcOpen(true)}
              className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition ${
                energyResult.overallPass
                  ? 'text-emerald-300 hover:bg-slate-800'
                  : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
              }`}
              title="Åpne TEK17 klimasone- og U-verdikalkulator"
            >
              <Thermometer className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden xl:inline">Klima & U</span>
              <span className="rounded bg-slate-950 px-1.5 py-0.5 font-mono text-[10px]">
                {energyResult.energyGrade}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Mobile Guide Drawer Toggle + Desktop Quick Search & Checklist Progress */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={() => setMobileInspectorOpen((v) => !v)}
            aria-label={mobileInspectorOpen ? 'Skjul detaljpanel' : 'Åpne TEK17-guide og detaljer'}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition lg:hidden ${
              mobileInspectorOpen
                ? 'border-sky-400 bg-sky-500 text-slate-950 shadow'
                : 'border-sky-500/50 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25'
            }`}
          >
            {mobileInspectorOpen ? <X className="h-3.5 w-3.5" /> : <BookOpen className="h-3.5 w-3.5" />}
            <span>{mobileInspectorOpen ? 'Lukk' : 'Guide'}</span>
          </button>
          <div ref={searchBoxRef} className="relative hidden xl:block">
            <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 focus-within:border-sky-500">
              <Search className="mr-1.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Søk rettholt, megging, bolt..."
                className="w-40 bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute right-0 top-10 z-50 w-80 rounded-xl border border-slate-700 bg-slate-950 p-1.5 shadow-2xl">
                {searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      if (res.targetMode === 'macro' && res.macroTarget) {
                        handleOpenMacro(res.macroTarget);
                      } else if (res.targetMode === 'floorsim') {
                        handleOpenFloorSim(res.stepId);
                      } else if (res.targetMode === 'bathroom') {
                        handleSelectBathroomStep(res.stepId);
                      } else {
                        handleSelectStep(res.stepId);
                      }
                      if (res.hotspot) {
                        setTimeout(() => handleSelectHotspot(res.hotspot!), 80);
                      }
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-slate-800"
                  >
                    <span className="text-xs font-bold text-white">{res.title}</span>
                    <span className="truncate text-[11px] text-sky-300">{res.match}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            title="Fullførte kontrollpunkter i sjekklisten"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-semibold xl:flex"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="font-mono text-emerald-300">
              {completedChecklist}/{totalChecklist}
            </span>
          </div>
        </div>
      </header>

      {/* MAIN WORKSPACE */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {mode === 'house' && (
          <div className="hidden h-full md:flex">
            <StepSidebar
              currentStep={currentStep}
              onSelectStep={handleSelectStep}
              checkedItems={checkedItems}
              collapsed={sidebarCollapsed}
              onToggleCollapse={handleToggleSidebar}
            />
          </div>
        )}

        {mode === 'bathroom' && (
          <div className="hidden h-full md:flex">
            <BathroomSidebar
              currentStep={bathroomStep}
              onSelectStep={handleSelectBathroomStep}
              checkedItems={checkedItems}
              collapsed={sidebarCollapsed}
              onToggleCollapse={handleToggleSidebar}
            />
          </div>
        )}

        <main className="relative min-w-0 flex-1 overflow-hidden bg-slate-900">
          <ViewportControls
            mode={mode}
            currentStepData={currentStepData}
            bathroomStepData={bathroomStepData}
            bathroomOverlays={bathroomOverlays}
            onToggleBathroomOverlay={handleToggleBathroomOverlay}
            simStageData={simStageData}
            simTotalProgress={simTotalProgress}
            onScrubSim={(val) => {
              setSimPlaying(false);
              setSimTotalProgress(val);
            }}
            simPlaying={simPlaying}
            onToggleSimPlay={handleToggleSimPlay}
            simSpeed={simSpeed}
            onCycleSimSpeed={() => setSimSpeed((s) => (s === 0.5 ? 1 : s === 1 ? 2 : 0.5))}
            simExaggeratedSlope={simExaggeratedSlope}
            onToggleSimSlope={() => setSimExaggeratedSlope((v) => !v)}
            simDefect={simDefect}
            onToggleSimDefect={() => setSimDefect((v) => !v)}
            simShowCallouts={simShowCallouts}
            onToggleSimCallouts={() => setSimShowCallouts((v) => !v)}
            workersEnabled={workersEnabled}
            stepMicroProgress={stepMicroProgress}
            stepMicroPlaying={stepMicroPlaying}
            onToggleStepMicroPlay={() => {
              if (liveBuildSync.stepProgress >= 0.99) {
                resetLiveBuildSync(0, currentStep);
                setStepMicroProgress(0);
                setStepMicroPlaying(true);
              } else {
                liveBuildSync.playing = !liveBuildSync.playing;
                setStepMicroPlaying(liveBuildSync.playing);
              }
            }}
            onReplayStepMicro={() => {
              resetLiveBuildSync(0, currentStep);
              setStepMicroProgress(0);
              setStepMicroPlaying(true);
            }}
            onScrubStepMicro={(val) => {
              liveBuildSync.stepProgress = val;
              liveBuildSync.playing = false;
              setStepMicroProgress(val);
              setStepMicroPlaying(false);
            }}
            layers={layers}
            onToggleLayer={handleToggleLayer}
            onApplyXrayPreset={handleApplyXrayPreset}
            onResetLayers={handleResetLayers}
            cutaway={cutaway}
            onChangeCutaway={setCutaway}
            autoCutaway={autoCutaway}
            onToggleAutoCutaway={() => setAutoCutaway((v) => !v)}
            highlightNewOnly={highlightNewOnly}
            onToggleHighlightNew={() => setHighlightNewOnly((v) => !v)}
            showDimensions={showDimensions}
            onToggleDimensions={() => setShowDimensions((v) => !v)}
            showHotspots={showHotspots}
            onToggleHotspots={() => setShowHotspots((v) => !v)}
            activeHotspot={activeHotspot}
            onSelectHotspot={handleSelectHotspot}
            onFocusPond={handleFocusPond}
            onResetCamera={handleResetCamera}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            macroId={macroId}
            onSelectMacro={setMacroId}
            macroExplode={macroExplode}
            onChangeMacroExplode={setMacroExplode}
            macroLabels={macroLabels}
            onToggleMacroLabels={() => setMacroLabels((v) => !v)}
            energyParams={energyParams}
            onOpenCalculator={() => setCalcOpen(true)}
          />

          <SceneCanvas
            mode={mode}
            currentStepData={currentStepData}
            bathroomStepData={bathroomStepData}
            bathroomOverlays={bathroomOverlays}
            simStage={simStage}
            simStageProgress={simStageProgress}
            simExaggeratedSlope={simExaggeratedSlope}
            simDefect={simDefect}
            simShowCallouts={simShowCallouts}
            workersEnabled={workersEnabled}
            workerBubbles={workerBubbles}
            daylightMode={daylightMode}
            onSyncStepProgress={setStepMicroProgress}
            layers={layers}
            cutaway={cutaway}
            highlightNewOnly={highlightNewOnly}
            showDimensions={showDimensions}
            climateZone={climateZone}
            showHotspots={showHotspots}
            activeHotspot={activeHotspot}
            onSelectHotspot={handleSelectHotspot}
            cameraRequest={cameraRequest}
            macroId={macroId}
            macroExplode={macroExplode}
            macroLabels={macroLabels}
            wallInsulationMm={energyParams.wallInsulationMm}
          />
        </main>

        {mobileInspectorOpen && (
          <div
            onClick={() => setMobileInspectorOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-[2px] lg:hidden"
            aria-hidden="true"
          />
        )}

        <div
          className={
            mobileInspectorOpen
              ? 'fixed inset-x-0 bottom-0 z-50 flex h-[74dvh] flex-col overflow-hidden rounded-t-2xl border-t border-slate-700 bg-slate-950 shadow-2xl lg:static lg:inset-auto lg:z-auto lg:h-full lg:rounded-none lg:border-t-0 lg:bg-transparent lg:shadow-none'
              : 'hidden lg:flex lg:h-full'
          }
        >
          {/* Mobile Bottom-Sheet Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 py-2 lg:hidden">
            <div className="flex items-center gap-2">
              <span className="h-1 w-8 rounded-full bg-slate-600" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {mode === 'floorsim'
                  ? 'Gulvfall-simulering'
                  : mode === 'bathroom'
                  ? 'Bad & VVS-guide'
                  : mode === 'macro'
                  ? '1:1 Ingeniørsnitt'
                  : 'TEK17 Byggeguide'}
              </span>
            </div>
            <button
              onClick={() => setMobileInspectorOpen(false)}
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              Vis 3D
            </button>
          </div>

          {mode === 'floorsim' ? (
            <FloorSimInspector
              currentStage={simStage}
              stageData={simStageData}
              isPlaying={simPlaying}
              onTogglePlay={handleToggleSimPlay}
              onSelectStage={handleSelectSimStage}
              onRestart={handleRestartSim}
              simulateDefect={simDefect}
            />
          ) : mode === 'bathroom' ? (
            <BathroomInspectorPanel
              stepData={bathroomStepData}
              activeHotspot={activeHotspot}
              onClearHotspot={() => setActiveHotspot(null)}
              checkedItems={checkedItems}
              onToggleCheck={handleToggleCheck}
              onOpenMacro={handleOpenMacro}
              onOpenFloorSim={handleOpenFloorSim}
            />
          ) : (
            <InspectorPanel
              mode={mode}
              stepData={currentStepData}
              activeHotspot={activeHotspot}
              onClearHotspot={handleClearHotspot}
              checkedItems={checkedItems}
              onToggleCheck={handleToggleCheck}
              onOpenMacro={handleOpenMacro}
              onOpenBathroomGuide={handleOpenBathroomMode}
              macroId={macroId}
              onExitMacro={handleExitMacro}
              climateZone={climateZone}
              onOpenCalculator={handleOpenCalc}
            />
          )}
        </div>
      </div>

      {mode === 'house' && (
        <BottomTimeline
          items={houseTimelineItems}
          currentStep={currentStep}
          onSelectStep={handleSelectStep}
        />
      )}

      {mode === 'bathroom' && (
        <BottomTimeline
          items={bathTimelineItems}
          currentStep={bathroomStep}
          onSelectStep={handleSelectBathroomStep}
          accentClass="bg-cyan-400 text-slate-950 shadow-cyan-400/30"
        />
      )}

      <Tek17CalculatorModal
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
        climateZoneId={climateZoneId}
        onSelectClimateZone={setClimateZoneId}
        energyParams={energyParams}
        onChangeEnergyParams={setEnergyParams}
        onInspectWall3D={handleOpenMacro}
      />
    </div>
  );
}
