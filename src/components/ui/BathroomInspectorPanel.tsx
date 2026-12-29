import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Clock,
  Droplets,
  Hammer,
  ListOrdered,
  Microscope,
  PlayCircle,
  ShieldCheck,
  Square,
  Timer,
  Wrench,
  X,
} from 'lucide-react';
import { BathroomStep, ResponsibilityType } from '../../data/bathroomGuideSteps';
import { DetailHotspot, MacroDetailId } from '../../types/tek17';

interface BathroomInspectorPanelProps {
  stepData: BathroomStep;
  activeHotspot: DetailHotspot | null;
  onClearHotspot: () => void;
  checkedItems: Record<string, boolean>;
  onToggleCheck: (id: string) => void;
  onOpenMacro: (id: MacroDetailId) => void;
  onOpenFloorSim: (startStage?: number) => void;
}

const ROLE_STYLES: Record<ResponsibilityType, string> = {
  diy: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  plumber: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  electrician: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  shared: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
};

export const BathroomInspectorPanel: React.FC<BathroomInspectorPanelProps> = React.memo(({
  stepData,
  activeHotspot,
  onClearHotspot,
  checkedItems,
  onToggleCheck,
  onOpenMacro,
  onOpenFloorSim,
}) => {
  const [tab, setTab] = useState<'howto' | 'materials' | 'checklist'>('howto');
  const doneCount = stepData.checklist.filter((c) => checkedItems[c.id]).length;

  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col bg-slate-950/95 lg:h-full lg:w-[335px] lg:shrink-0 lg:border-l lg:border-slate-800 xl:w-[400px]">
      {/* Header */}
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">
            <Droplets className="h-3 w-3" />
            Bad & VVS · Trinn {stepData.id}/10
          </span>
          <span className="flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="h-3 w-3" />
            {stepData.estimatedTime}
          </span>
        </div>

        <h2 className="mt-1.5 text-base font-extrabold leading-snug text-white">
          {stepData.title}
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">{stepData.subtitle}</p>

        {/* Responsibility / Legal DIY vs Pro Badge */}
        <div
          className={`mt-2.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${ROLE_STYLES[stepData.responsibility]}`}
        >
          {stepData.responsibilityLabel}
        </div>

        {stepData.curingTime && (
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-amber-300">
            <Timer className="h-3.5 w-3.5 shrink-0" />
            <span>Herde-/tørketid: {stepData.curingTime}</span>
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
          <button
            onClick={() => setTab('howto')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              tab === 'howto' ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
            Slik gjør du
          </button>
          <button
            onClick={() => setTab('materials')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              tab === 'materials' ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Utstyr & mål
          </button>
          <button
            onClick={() => setTab('checklist')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-semibold transition ${
              tab === 'checklist' ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Kontroll ({doneCount}/{stepData.checklist.length})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {/* Highlighted Clicked Hotspot */}
        {activeHotspot && (
          <div className="rounded-xl border border-cyan-400/60 bg-cyan-950/40 p-3.5 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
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
                  <div className="font-mono text-[11px] font-semibold text-cyan-200">{sp.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 1: SLIK GJØR DU DET (HANDS-ON DIY/PRO EXECUTION) */}
        {tab === 'howto' && (
          <>
            <p className="text-xs leading-relaxed text-slate-300">{stepData.description}</p>

            {/* Key Metrics */}
            <div className="grid grid-cols-1 gap-1.5">
              {stepData.keyMetrics.map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2"
                >
                  <span className="text-[11px] text-slate-400">{m.label}</span>
                  <span className="font-mono text-xs font-bold text-cyan-300">{m.value}</span>
                </div>
              ))}
            </div>

            {/* Numbered Hands-On Instructions */}
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                Steg-for-steg arbeidsrekkefølge
              </h3>
              <ol className="space-y-2">
                {stepData.howToSteps.map((txt, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/65 p-2.5 text-xs leading-relaxed text-slate-200"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-cyan-500/20 font-mono text-[11px] font-bold text-cyan-300">
                      {idx + 1}
                    </span>
                    <span>{txt}</span>
                  </li>
                ))}
              </ol>
            </div>

            {/* Direct Launch to Full Animated Floor-Pour, Heating Cable & Membrane Simulator */}
            {[1, 5, 6, 7, 10].includes(stepData.id) && (
              <button
                onClick={() =>
                  onOpenFloorSim(
                    stepData.id === 1
                      ? 1
                      : stepData.id === 5
                      ? 4
                      : stepData.id === 6
                      ? 8
                      : stepData.id === 7
                      ? 11
                      : 12
                  )
                }
                className="flex w-full items-center justify-between rounded-xl border border-cyan-400/60 bg-gradient-to-r from-cyan-500/20 to-sky-500/15 px-3 py-2.5 text-left transition hover:border-cyan-300 hover:from-cyan-500/30"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-200">
                    <PlayCircle className="h-4 w-4 text-cyan-400" />
                    Start full 3D-simulering (gulvfall, kabel & membran)
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    Se rørlegger → elektriker → murer → flislegger + 5 L vannprøve live!
                  </div>
                </div>
                <span className="rounded-md bg-cyan-400 px-2 py-1 text-[11px] font-bold text-slate-950">
                  Spill
                </span>
              </button>
            )}

            {/* Deep 1:1 Macro links for VVS / Sluk */}
            {(stepData.id === 3 || stepData.id === 6) && (
              <button
                onClick={() => onOpenMacro(stepData.id === 3 ? 'manifold_cabinet' : 'wetroom_drain')}
                className="flex w-full items-center justify-between rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2.5 text-left transition hover:border-amber-400 hover:bg-amber-500/20"
              >
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Microscope className="h-4 w-4" />
                    Åpne 1:1 eksplodert detaljsnitt
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    {stepData.id === 3
                      ? 'Vanntett rør-i-rør fordelerskap & overløp'
                      : 'Klemringssluk, slukmansjett & 25 mm oppkant'}
                  </div>
                </div>
                <span className="rounded-md bg-amber-400 px-2 py-1 text-[11px] font-bold text-slate-950">
                  1:1
                </span>
              </button>
            )}

            {/* TEK17 / BVN References */}
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Krav i TEK17, BVN & NEK 400
              </h3>
              <div className="space-y-2">
                {stepData.tek17Refs.map((ref, idx) => (
                  <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cyan-300">
                        {ref.code}
                      </span>
                      {ref.standard && (
                        <span className="font-mono text-[10px] text-slate-400">{ref.standard}</span>
                      )}
                    </div>
                    <div className="mt-1 text-xs font-bold text-slate-100">{ref.title}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                      {ref.requirement}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* TAB 2: VERKTØY, MATERIALER & FESTEMIDLER */}
        {tab === 'materials' && (
          <div className="space-y-4">
            {/* Required Tools */}
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-400">
                <Hammer className="h-3.5 w-3.5" />
                Nødvendig verktøy for trinn {stepData.id}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {stepData.tools.map((tool, idx) => (
                  <span
                    key={idx}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200"
                  >
                    {tool}
                  </span>
                ))}
              </div>
            </div>

            {/* Materials Table */}
            <div className="space-y-2.5">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Materialer, skruer & forbruk
              </h3>
              {stepData.materials.map((mat, idx) => (
                <div key={idx} className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                  <div className="text-xs font-bold text-white">{mat.item}</div>
                  <div className="mt-1.5 space-y-1 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Dimensjon / norm:</span>
                      <span className="text-right font-mono font-medium text-cyan-300">
                        {mat.dimension}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Festemiddel / påføring:</span>
                      <span className="text-right font-mono font-medium text-amber-300">
                        {mat.fastener}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400">Avstand / utførelse:</span>
                      <span className="text-right text-slate-200">{mat.spacing}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: SJEKKLISTE & KRITISKE FEIL */}
        {tab === 'checklist' && (
          <div className="space-y-4">
            <div>
              <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Kontrollpunkter før du går videre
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
                Vanlige (og dyre!) baderomsfeil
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
