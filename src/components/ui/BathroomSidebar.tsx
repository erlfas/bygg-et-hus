import React from 'react';
import { CheckCircle2, ChevronLeft, ChevronRight, Droplets } from 'lucide-react';
import { BATHROOM_STEPS, ResponsibilityType } from '../../data/bathroomGuideSteps';

interface BathroomSidebarProps {
  currentStep: number;
  onSelectStep: (stepId: number) => void;
  checkedItems: Record<string, boolean>;
  collapsed: boolean;
  onToggleCollapse: () => void;
}

const ROLE_DOT: Record<ResponsibilityType, { color: string; short: string }> = {
  diy: { color: '#10b981', short: 'Selv' },
  plumber: { color: '#38bdf8', short: 'Rørlegger' },
  electrician: { color: '#f43f5e', short: 'Elektriker' },
  shared: { color: '#f59e0b', short: 'Selv + Fag' },
};

export const BathroomSidebar: React.FC<BathroomSidebarProps> = ({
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
          title="Åpne Bad & VVS-steg"
          className="mb-3 rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:border-cyan-500/50 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto py-1">
          {BATHROOM_STEPS.map((s) => (
            <button
              key={s.id}
              onClick={() => onSelectStep(s.id)}
              title={`Trinn ${s.id}: ${s.title}`}
              className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-bold transition ${
                s.id === currentStep
                  ? 'bg-cyan-400 text-slate-950 shadow-md shadow-cyan-400/30'
                  : s.id < currentStep
                  ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  : 'bg-slate-900 text-slate-500 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {s.id}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <aside className="flex h-full w-[240px] shrink-0 flex-col border-r border-slate-800 bg-slate-950/95 xl:w-[272px]">
      <div className="flex items-center justify-between border-b border-slate-800 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Droplets className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Bygg Bad & VVS (10)
          </span>
        </div>
        <button
          onClick={onToggleCollapse}
          title="Skjul venstremeny"
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Role Legend */}
      <div className="flex flex-wrap gap-x-2.5 gap-y-1 border-b border-slate-800/80 bg-slate-900/40 px-3 py-2 text-[10px] text-slate-400">
        {(['diy', 'plumber', 'electrician', 'shared'] as ResponsibilityType[]).map((r) => (
          <span key={r} className="flex items-center gap-1">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: ROLE_DOT[r].color }}
            />
            {ROLE_DOT[r].short}
          </span>
        ))}
      </div>

      <div className="flex-1 space-y-1.5 overflow-y-auto p-2.5">
        {BATHROOM_STEPS.map((s) => {
          const isActive = s.id === currentStep;
          const isBuilt = s.id < currentStep;
          const doneCount = s.checklist.filter((c) => checkedItems[c.id]).length;
          const allDone = doneCount === s.checklist.length && s.checklist.length > 0;
          const role = ROLE_DOT[s.responsibility];

          return (
            <button
              key={s.id}
              onClick={() => onSelectStep(s.id)}
              className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition ${
                isActive
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-white shadow-sm'
                  : 'border-transparent bg-slate-900/50 text-slate-300 hover:border-slate-700 hover:bg-slate-900'
              }`}
            >
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                  isActive
                    ? 'bg-cyan-400 text-slate-950'
                    : isBuilt
                    ? 'bg-slate-800 text-slate-200'
                    : 'bg-slate-800/60 text-slate-500'
                }`}
              >
                {s.id}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-semibold">{s.shortTitle}</div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: role.color }}
                  />
                  <span>{role.short}</span>
                  {doneCount > 0 && (
                    <span className={allDone ? 'text-emerald-400' : 'text-cyan-400'}>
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
    </aside>
  );
};
