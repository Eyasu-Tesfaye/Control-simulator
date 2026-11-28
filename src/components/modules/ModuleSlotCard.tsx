import React from 'react';

interface ModuleSlotCardProps {
  indexLabel: string;
  title: string;
  description: string;
  plannedInputs: string[];
  isHighlighted?: boolean;
  onSelect?: () => void;
  className?: string;
}

export const ModuleSlotCard: React.FC<ModuleSlotCardProps> = ({
  indexLabel,
  title,
  description,
  plannedInputs,
  isHighlighted = false,
  onSelect,
  className = '',
}) => {
  return (
    <section
      onClick={onSelect}
      className={`flex flex-col bg-white dark:bg-[#111827] rounded-lg border transition-colors duration-150 ${
        isHighlighted
          ? 'border-sky-600 dark:border-sky-400'
          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
      } ${onSelect ? 'cursor-pointer' : ''} ${className}`}
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-sky-700 dark:text-sky-400">
              {indexLabel}
            </span>
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {description}
          </p>
        </div>
        <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
          {isHighlighted ? '● Focused' : 'Slot Ready'}
        </span>
      </div>

      <div className="flex-1 p-4 flex flex-col items-center justify-center min-h-[140px]">
        <div className="w-full h-full min-h-[112px] rounded-md border border-dashed border-slate-300 dark:border-slate-700/80 bg-slate-50/60 dark:bg-[#0B0E17]/50 px-4 py-4 flex flex-col items-center justify-center text-center gap-2">
          <div className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300">
            Module Slot Ready — Content Pending
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            {plannedInputs.map((item, idx) => (
              <React.Fragment key={item}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{item}</span>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
