import React from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import { PHASES, TEK17_STEPS } from '../../data/tek17Steps';

const STEPS_BY_PHASE = PHASES.map((phase) => ({
  phase,
  steps: TEK17_STEPS.filter((s) => s.phaseId === phase.id),
}));

interface StepSidebarProps {
  currentStep: number;
  onSelectStep: (stepId: number) => void;
  checkedItems: Record<string, boolean>;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export const StepSidebar: React.FC<StepSidebarProps> = React.memo(({
  currentStep,
  onSelectStep,
  checkedItems,
  collapsed,
  onToggleCollapse,
}) => {
  if (collapsed) {
    return (
      <div className="flex h-full w-12 flex-col items-center border-r border-slate-800 bg-slate-950/95 py-3">
        <button
          onClick={onToggleCollapse}
          title="Åpne byggefaser"
          className="mb-3 rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:border-sky-500/50 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto py-1">
          {TEK17_STEPS.map((s) => {
            const active = s.id === currentStep;
            return (
              <button
                key={s.id}
                onClick={() => onSelectStep(s.id)}
                title={`Steg ${s.id}: ${s.title}`}
                className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-bold transition ${
                  active
                    ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/30'
                    : s.id < currentStep
                    ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    : 'bg-slate-900 text-slate-500 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {s.id}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <aside className="flex h-full w-[235px] shrink-0 flex-col border-r border-slate-800 bg-slate-950/95 xl:w-[272px]">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-sky-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-300">Byggefaser (16 steg)</span>
        </div>
        <button
          onClick={onToggleCollapse}
          title="Skjul venstremeny"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-3">
        {STEPS_BY_PHASE.map(({ phase, steps: phaseSteps }) => (
            <div key={phase.id}>
              <div className="mb-1.5 flex items-center gap-2 px-1">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: phase.color }}
                />
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Fase {phase.id} · {phase.short}
                </span>
              </div>
              <div className="space-y-1">
                {phaseSteps.map((s) => {
                  const isActive = s.id === currentStep;
                  const isBuilt = s.id < currentStep;
                  const doneCount = s.checklist.filter((c) => checkedItems[c.id]).length;
                  const allDone = doneCount === s.checklist.length && s.checklist.length > 0;

                  return (
                    <button
                      key={s.id}
                      onClick={() => onSelectStep(s.id)}
                      aria-current={isActive ? 'step' : undefined}
                      className={`group flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                        isActive
                          ? 'border-sky-500/60 bg-sky-500/15 text-white shadow-sm'
                          : 'border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                          isActive
                            ? 'bg-sky-400 text-slate-950'
                            : isBuilt
                            ? 'bg-slate-800 text-slate-200'
                            : 'bg-slate-800/60 text-slate-500'
                        }`}
                      >
                        {s.id}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-semibold">{s.shortTitle}</div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-400">
                          <span className="font-mono">{s.tek17Refs[0]?.code.replace('TEK17 ', '')}</span>
                          {doneCount > 0 && (
                            <span className={allDone ? 'text-emerald-400' : 'text-sky-400'}>
                              · {doneCount}/{s.checklist.length}
                            </span>
                          )}
                        </div>
                      </div>
                      {allDone && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
        ))}
      </div>
    </aside>
  );
});
