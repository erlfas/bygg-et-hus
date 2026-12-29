import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckSquare,
  Clock,
  CloudSnow,
  Droplets,
  Microscope,
  ShieldCheck,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import { BuildStep, ClimateZone, DetailHotspot, MacroDetailId } from '../../types/tek17';
import { MACRO_DETAILS } from '../../data/tek17Steps';

interface InspectorPanelProps {
  mode: 'house' | 'macro';
  stepData: BuildStep;
  activeHotspot: DetailHotspot | null;
  onClearHotspot: () => void;
  checkedItems: Record<string, boolean>;
  onToggleCheck: (id: string) => void;
  onOpenMacro: (id: MacroDetailId) => void;
  onOpenBathroomGuide: () => void;
  macroId: MacroDetailId;
  onExitMacro: () => void;
  climateZone: ClimateZone;
  onOpenCalculator: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = React.memo(({
  mode,
  stepData,
  activeHotspot,
  onClearHotspot,
  checkedItems,
  onToggleCheck,
  onOpenMacro,
  onOpenBathroomGuide,
  macroId,
  onExitMacro,
  climateZone,
  onOpenCalculator,
}) => {
  const [tab, setTab] = useState<'overview' | 'materials' | 'checklist'>('overview');

  if (mode === 'macro') {
    const meta = MACRO_DETAILS[macroId];
    return (
      <aside className="flex min-h-0 w-full flex-1 flex-col bg-slate-950/95 lg:h-full lg:w-[320px] lg:shrink-0 lg:border-l lg:border-slate-800 xl:w-[380px]">
        <div className="border-b border-slate-800 p-4">
          <button
            onClick={onExitMacro}
            className="mb-3 flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-sky-500/60 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Tilbake til 3D-husmodell
          </button>
          <div className="inline-block rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-300">
            {meta.tek17Badge}
          </div>
          <h2 className="mt-1.5 text-base font-extrabold text-white">{meta.title}</h2>
          <p className="mt-0.5 text-xs text-slate-400">{meta.subtitle}</p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-xs leading-relaxed text-slate-300">{meta.description}</p>

          <div>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Sjikt-for-sjikt oppbygging (se tall i 3D)
            </h3>
            <div className="space-y-2">
              {meta.layers.map((layer, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-900/75 p-3"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm border border-white/20"
                      style={{ backgroundColor: layer.color }}
                    />
                    <span className="text-xs font-bold text-slate-100">{layer.name}</span>
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-sky-300">{layer.spec}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{layer.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    );
  }

  const doneInStep = stepData.checklist.filter((c) => checkedItems[c.id]).length;

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col bg-slate-950/95 lg:h-full lg:w-[320px] lg:shrink-0 lg:border-l lg:border-slate-800 xl:w-[385px]">
      {/* Active Step Header */}
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center justify-between">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950"
            style={{ backgroundColor: stepData.phaseColor }}
          >
            Steg {stepData.id} · Fase {stepData.phaseId}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="h-3 w-3" />
            {stepData.estimatedDays}
          </span>
        </div>
        <h2 className="mt-1.5 text-base font-extrabold leading-snug text-white">{stepData.title}</h2>
        <p className="mt-0.5 text-xs text-slate-400">{stepData.subtitle}</p>

        {/* Sub-Navigation Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
          <button
            onClick={() => setTab('overview')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              tab === 'overview' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            TEK17
          </button>
          <button
            onClick={() => setTab('materials')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              tab === 'materials' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Bolter & mål
          </button>
          <button
            onClick={() => setTab('checklist')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              tab === 'checklist' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Kontroll ({doneInStep}/{stepData.checklist.length})
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Highlighted Clicked 3D Hotspot Detail Card */}
        {activeHotspot && (
          <div className="rounded-xl border border-sky-400/60 bg-sky-950/40 p-3.5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-sky-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                  DETALJ {activeHotspot.shortCode} · {activeHotspot.tek17Code}
                </span>
                <h3 className="mt-1 text-sm font-bold text-white">{activeHotspot.title}</h3>
              </div>
              <button
                onClick={onClearHotspot}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">{activeHotspot.summary}</p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              {activeHotspot.specs.map((sp, idx) => (
                <div key={idx} className="rounded-lg bg-slate-950/75 px-2 py-1.5">
                  <div className="text-[10px] text-slate-400">{sp.label}</div>
                  <div className="font-mono text-[11px] font-semibold text-sky-200">{sp.value}</div>
                </div>
              ))}
            </div>
            {activeHotspot.macroLink && (
              <button
                onClick={() => onOpenMacro(activeHotspot.macroLink!)}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-sky-400 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-sky-300"
              >
                <Microscope className="h-3.5 w-3.5" />
                Åpne 1:1 eksplodert 3D-detaljsnitt
              </button>
            )}
          </div>
        )}

        {/* TAB 1: OVERSIKT & TEK17 */}
        {tab === 'overview' && (
          <>
            <p className="text-xs leading-relaxed text-slate-300">{stepData.description}</p>

            {/* Local Norwegian Climate Zone Adaptation Box */}
            {[1, 2, 4, 8, 9, 10, 11, 12].includes(stepData.id) && (
              <button
                onClick={onOpenCalculator}
                className="flex w-full items-start gap-2.5 rounded-xl border border-sky-500/35 bg-sky-500/10 p-2.5 text-left transition hover:border-sky-400"
              >
                <CloudSnow className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div className="min-w-0 flex-1 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sky-200">Klimasone: {climateZone.name}</span>
                    <span className="text-[10px] text-sky-400 underline">Endre</span>
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-300">
                    {stepData.id <= 2 && `Frostfri dybde: ${climateZone.frostDepth} · EPS: ${climateZone.epsFloorRec} mm`}
                    {stepData.id === 4 && `Bolter: ${climateZone.boltSpacing} · ${climateZone.fastenerGrade}`}
                    {(stepData.id === 8 || stepData.id === 9) && `Snølast: ${climateZone.snowLoad} · ${climateZone.roofUnderlayment}`}
                    {(stepData.id === 10 || stepData.id === 11) && `Vind: ${climateZone.windExposure} · ${climateZone.fastenerGrade}`}
                    {stepData.id === 12 && `Anbefalt isolasjon: ${climateZone.wallInsulationRec} mm vegg / ${climateZone.roofInsulationRec} mm tak`}
                  </div>
                </div>
              </button>
            )}

            {/* Key Engineering Metrics */}
            <div className="grid grid-cols-1 gap-2">
              {stepData.keyMetrics.map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2"
                >
                  <span className="text-[11px] text-slate-400">{m.label}</span>
                  <span className="font-mono text-xs font-bold text-sky-300">{m.value}</span>
                </div>
              ))}
            </div>

            {/* Dedicated Deep-Dive Bathroom & VVS Sub-Guide CTA on Steps 13 & 14 */}
            {(stepData.id === 13 || stepData.id === 14) && (
              <button
                onClick={onOpenBathroomGuide}
                className="flex w-full items-center justify-between rounded-xl border border-cyan-400/50 bg-cyan-500/15 px-3.5 py-2.5 text-left transition hover:border-cyan-300 hover:bg-cyan-500/25"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                    <Droplets className="h-4 w-4 text-cyan-400" />
                    Åpne 3D Bad & VVS-underguide (10 trinn)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    Bygg ditt eget TEK17-bad — fra cc 300 bjelkelag til silikon & FDV
                  </div>
                </div>
                <span className="rounded-md bg-cyan-400 px-2 py-1 text-[11px] font-bold text-slate-950">
                  Start
                </span>
              </button>
            )}

            {/* Recommended 1:1 Macro Detail Call-to-Action */}
            {stepData.recommendedMacro && (
              <button
                onClick={() => onOpenMacro(stepData.recommendedMacro!)}
                className="flex w-full items-center justify-between rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-left transition hover:border-amber-400 hover:bg-amber-500/20"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Microscope className="h-4 w-4" />
                    Inspiser 1:1 eksplodert 3D-snitt
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    {MACRO_DETAILS[stepData.recommendedMacro].title}
                  </div>
                </div>
                <span className="rounded-md bg-amber-400 px-2 py-1 text-[11px] font-bold text-slate-950">
                  Åpne
                </span>
              </button>
            )}

            {/* Official TEK17 Paragraphs */}
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Gjeldende krav i TEK17
              </h3>
              <div className="space-y-2">
                {stepData.tek17Refs.map((ref, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-sky-300">
                        {ref.code}
                      </span>
                      {ref.standard && (
                        <span className="font-mono text-[10px] text-slate-400">{ref.standard}</span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-bold text-slate-100">{ref.title}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{ref.requirement}</p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: MATERIALER, BOLTER & FESTEMIDLER */}
        {tab === 'materials' && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-400">
              Eksakte dimensjoner, bolter, skruer og senteravstander (cc) for steg {stepData.id}:
            </p>
            {stepData.materials.map((mat, idx) => (
              <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                <div className="text-xs font-bold text-white">{mat.item}</div>
                <div className="mt-1.5 space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Dimensjon / norm:</span>
                    <span className="text-right font-mono font-medium text-sky-300">{mat.dimension}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Festemiddel:</span>
                    <span className="text-right font-mono font-medium text-amber-300">{mat.fastener}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Avstand / utførelse:</span>
                    <span className="text-right text-slate-200">{mat.spacing}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: KONTROLLPUNKTER & VANLIGE BYGGEFEIL */}
        {tab === 'checklist' && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Sjekkliste før neste steg
              </h3>
              <div className="space-y-2">
                {stepData.checklist.map((item) => {
                  const checked = !!checkedItems[item.id];
                  return (
                    <button
                      key={item.id}
                      onClick={() => onToggleCheck(item.id)}
                      className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                        checked
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                          : 'border-slate-800 bg-slate-900/70 text-slate-200 hover:border-slate-700'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <div className="flex-1 text-xs leading-relaxed">
                        {item.critical && (
                          <span className="mr-1.5 rounded bg-rose-500/20 px-1 py-0.5 font-mono text-[9px] font-bold text-rose-300">
                            KRITISK
                          </span>
                        )}
                        <span className={checked ? 'line-through opacity-75' : ''}>{item.text}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                Vanlige byggefeil å unngå
              </h3>
              <div className="space-y-2">
                {stepData.commonMistakes.map((mistake, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs leading-relaxed text-amber-100/90"
                  >
                    {mistake}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
});
