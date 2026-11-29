import React from 'react';
import type { InputSignalType } from '../math/thirdOrderEngine';

interface InputPreviewMiniProps {
  type: InputSignalType;
  active?: boolean;
}

export const InputPreviewMini: React.FC<InputPreviewMiniProps> = ({ type, active = false }) => {
  const strokeClass = active
    ? 'stroke-sky-600 dark:stroke-sky-400'
    : 'stroke-slate-500 dark:stroke-slate-400';

  return (
    <svg
      viewBox="0 0 48 26"
      className="w-11 h-6 shrink-0"
      aria-hidden="true"
    >
      {/* Baseline axis */}
      <line
        x1="4"
        y1="21"
        x2="44"
        y2="21"
        className="stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="1"
      />
      <line
        x1="10"
        y1="3"
        x2="10"
        y2="23"
        className="stroke-slate-300 dark:stroke-slate-700"
        strokeWidth="1"
      />

      {type === 'impulse' && (
        <g className={strokeClass}>
          <line x1="4" y1="21" x2="44" y2="21" strokeWidth="1.5" />
          <line x1="10" y1="21" x2="10" y2="5" strokeWidth="1.75" />
          <polyline points="7,8 10,4 13,8" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}

      {type === 'step' && (
        <polyline
          points="4,21 10,21 10,7 44,7"
          fill="none"
          className={strokeClass}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      )}

      {type === 'ramp' && (
        <polyline
          points="4,21 10,21 44,5"
          fill="none"
          className={strokeClass}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {type === 'parabolic' && (
        <path
          d="M 4 21 L 10 21 Q 28 21 44 4"
          fill="none"
          className={strokeClass}
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
};
