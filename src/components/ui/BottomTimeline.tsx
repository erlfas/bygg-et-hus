import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface TimelineItem {
  id: number;
  title: string;
  color: string;
}

interface BottomTimelineProps {
  items: TimelineItem[];
  currentStep: number;
  onSelectStep: (stepId: number) => void;
  accentClass?: string;
}

export const BottomTimeline: React.FC<BottomTimelineProps> = React.memo(({
  items,
  currentStep,
  onSelectStep,
  accentClass = 'bg-sky-400 text-slate-950 shadow-sky-400/30',
}) => {
  const canPrev = currentStep > 1;
  const canNext = currentStep < items.length;

  return (
    <footer className="flex h-12 shrink-0 items-center justify-between gap-2 border-t border-slate-800 bg-slate-950 px-2 sm:h-14 sm:gap-3 sm:px-4">
      <button
        onClick={() => canPrev && onSelectStep(currentStep - 1)}
        disabled={!canPrev}
        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-sky-500/60 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3"
      >
        <ChevronLeft className="h-4 w-4" />
        <span className="hidden sm:inline">Forrige steg</span>
      </button>

      <div className="no-scrollbar flex min-w-0 flex-1 items-center justify-start gap-1 overflow-x-auto px-1 sm:justify-center sm:px-2">
        {items.map((step) => {
          const isActive = step.id === currentStep;
          const isPast = step.id < currentStep;
          return (
            <button
              key={step.id}
              onClick={() => onSelectStep(step.id)}
              title={`Steg ${step.id}: ${step.title}`}
              className="group relative flex shrink-0 flex-col items-center py-1"
            >
              <div
                className={`flex h-6 min-w-[26px] items-center justify-center rounded-md px-1 font-mono text-[11px] font-bold transition-all ${
                  isActive
                    ? `scale-110 shadow-md ${accentClass}`
                    : isPast
                    ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    : 'bg-slate-900 text-slate-500 hover:bg-slate-800 hover:text-slate-300'
                }`}
                style={
                  isActive
                    ? undefined
                    : isPast
                    ? { borderBottom: `2px solid ${step.color}` }
                    : undefined
                }
              >
                {step.id}
              </div>
            </button>
          );
        })}
      </div>

      <button
        onClick={() => canNext && onSelectStep(currentStep + 1)}
        disabled={!canNext}
        className="flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-500 px-2.5 py-1.5 text-xs font-bold text-slate-950 shadow-md shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40 sm:px-3.5"
      >
        <span className="hidden sm:inline">Neste steg</span>
        <ChevronRight className="h-4 w-4" />
      </button>
    </footer>
  );
});
