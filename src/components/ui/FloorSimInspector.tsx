import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Gauge,
  Lightbulb,
  Play,
  Pause,
  RotateCcw,
} from 'lucide-react';
import { FLOOR_SIM_STAGES, FloorSimStage } from '../../data/floorPourStages';

interface FloorSimInspectorProps {
  currentStage: number;
  stageData: FloorSimStage;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSelectStage: (id: number) => void;
  onRestart: () => void;
  simulateDefect: boolean;
}

export const FloorSimInspector: React.FC<FloorSimInspectorProps> = React.memo(({
  currentStage,
  stageData,
  isPlaying,
  onTogglePlay,
  onSelectStage,
  onRestart,
  simulateDefect,
}) => {
  return (
    <aside className="flex min-h-0 w-full flex-1 flex-col bg-slate-950/95 lg:h-full lg:w-[340px] lg:shrink-0 lg:border-l lg:border-slate-800 xl:w-[400px]">
      {/* Header */}
      <div className="border-b border-slate-800 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950"
            style={{ backgroundColor: stageData.tradeColor }}
          >
            {stageData.tradeLabel} · Fase {stageData.id}/12
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={onRestart}
              title="Start simulering fra fase 1"
              className="rounded-md bg-slate-900 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={onTogglePlay}
              className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                isPlaying
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
              }`}
            >
              {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {isPlaying ? 'Pause' : 'Spill'}
            </button>
          </div>
        </div>

        <h2 className="mt-1.5 text-base font-extrabold leading-snug text-white">
          {stageData.title}
        </h2>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {simulateDefect && currentStage >= 7 && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/60 bg-rose-950/75 p-2.5 text-[11px] leading-snug text-rose-100">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <div>
              <div className="font-bold text-rose-300">Simulert støpefeil: Motfall (6 mm svanke)</div>
              <p className="mt-0.5 text-rose-200/90">
                Utenfor dusjsonen samler vann seg i en stående dam (brudd på TEK17 § 13-15 / BVN 31.201). Slå av «Motfall» for godkjent 1:50/1:100-avrenning.
              </p>
            </div>
          </div>
        )}
        {/* Craftsperson Narration */}
        <p className="text-xs leading-relaxed text-slate-200">{stageData.narration}</p>

        {/* Live Trade Instrument Panel (Laser / Megger / Membran / Vannprøve) */}
        <div className="rounded-xl border border-slate-700/80 bg-slate-900/85 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
            <Gauge className="h-3.5 w-3.5" />
            {stageData.instrumentTitle}
          </div>
          <div className="space-y-1.5">
            {stageData.instrumentReadings.map((r, idx) => {
              const isDefectWarn = currentStage === 12 && simulateDefect && idx === 1;
              return (
                <div
                  key={idx}
                  className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] ${
                    isDefectWarn
                      ? 'border border-rose-500/50 bg-rose-950/60'
                      : 'bg-slate-950/75'
                  }`}
                >
                  <span className="text-slate-400">{r.label}</span>
                  <span
                    className={`flex items-center gap-1 font-mono font-bold ${
                      isDefectWarn
                        ? 'text-rose-300'
                        : r.status === 'ok'
                        ? 'text-emerald-300'
                        : 'text-sky-300'
                    }`}
                  >
                    {isDefectWarn ? (
                      <>
                        <AlertTriangle className="h-3 w-3" />
                        1 DAM (MOTFALL!)
                      </>
                    ) : (
                      <>
                        {r.status === 'ok' && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
                        {r.value}
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Craftsperson Pro-Tips */}
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
            <Lightbulb className="h-3.5 w-3.5" />
            Slik gjør fagmannen det (små detaljer!)
          </h3>
          <ul className="space-y-2">
            {stageData.proTips.map((tip, i) => (
              <li
                key={i}
                className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-2.5 text-xs leading-relaxed text-amber-100/90"
              >
                {tip}
              </li>
            ))}
          </ul>
        </div>

        {/* All 12 Trade Handoff Stages Quick-Jump List */}
        <div>
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Alle 12 faser (Rørlegger → El → Murer → Flis)
          </h3>
          <div className="space-y-1">
            {FLOOR_SIM_STAGES.map((st) => {
              const active = st.id === currentStage;
              return (
                <button
                  key={st.id}
                  onClick={() => onSelectStage(st.id)}
                  className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs transition ${
                    active
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-white'
                      : 'border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                  }`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: st.tradeColor }}
                  />
                  <span className="w-4 font-mono text-[10px] font-bold text-slate-400">
                    {st.id}.
                  </span>
                  <span className="flex-1 truncate font-semibold">{st.shortTitle}</span>
                  <span className="text-[10px] text-slate-400">{st.tradeLabel.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
});
