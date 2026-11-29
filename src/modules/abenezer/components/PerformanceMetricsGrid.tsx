import React from 'react';
import type { InputSignalConfig, StabilityStatus, TransientMetrics } from '../math/thirdOrderEngine';
import { fmtFixed, Tex } from './Tex';

interface PerformanceMetricsGridProps {
  metrics: TransientMetrics;
  signal: InputSignalConfig;
  stability: StabilityStatus;
}

export const PerformanceMetricsGrid: React.FC<PerformanceMetricsGridProps> = ({
  metrics,
  signal,
  stability,
}) => {
  const isStep = signal.type === 'step';
  const isStable = stability === 'stable';

  const riseDisplay =
    isStep && isStable && metrics.riseTime !== null
      ? `${fmtFixed(metrics.riseTime, 3)} s`
      : isStep && !isStable
      ? 'N/A'
      : 'Step-only';

  const riseSub =
    isStep && isStable && metrics.t10 !== null && metrics.t90 !== null ? (
      <>
        10%–90% ({fmtFixed(metrics.t10, 2)}–{fmtFixed(metrics.t90, 2)} s)
      </>
    ) : isStep ? (
      'Requires stable step'
    ) : (
      'Step input metric'
    );

  const peakDisplay =
    isStep && isStable
      ? metrics.peakTime !== null
        ? `${fmtFixed(metrics.peakTime, 3)} s`
        : 'Monotonic'
      : signal.type === 'impulse' && isStable && metrics.impulsePeakTime !== null
      ? `${fmtFixed(metrics.impulsePeakTime, 3)} s`
      : isStep
      ? 'N/A'
      : 'Step-only';

  const peakSub =
    isStep && isStable ? (
      metrics.peakTime !== null && metrics.peakValue !== null ? (
        <>
          <Tex math="y_{\text{peak}}" /> = {fmtFixed(metrics.peakValue, 3)}
        </>
      ) : (
        <>
          No overshoot above <Tex math="y_{ss}" />
        </>
      )
    ) : signal.type === 'impulse' && isStable && metrics.impulsePeakValue !== null ? (
      <>
        Impulse peak = {fmtFixed(metrics.impulsePeakValue, 3)}
      </>
    ) : (
      'Requires stable response'
    );

  const settlingDisplay =
    isStep && isStable && metrics.settlingTime !== null
      ? `${fmtFixed(metrics.settlingTime, 3)} s`
      : isStep && !isStable
      ? 'Does not settle'
      : 'Step-only';

  const settlingSub =
    isStep && isStable ? (
      <>
        ±{metrics.settlingBand} band{metrics.settlingWithinWindow ? '' : <> (&gt; <Tex math="T_{\text{sim}}" />)</>}
      </>
    ) : (
      <>Tolerance: ±{metrics.settlingBand}</>
    );

  const osDisplay =
    isStep && isStable && metrics.percentOvershoot !== null
      ? `${fmtFixed(metrics.percentOvershoot, 2)} %`
      : isStep && !isStable
      ? 'N/A'
      : 'Step-only';

  const osSub =
    isStep && isStable ? (
      metrics.percentOvershoot === 0 ? (
        'Critically / Overdamped'
      ) : (
        <>
          Relative to <Tex math="y_{ss}" />
        </>
      )
    ) : (
      'Step input metric'
    );

  return (
    <section
      aria-label="Transient and Steady-State Performance Metrics"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden"
    >
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Transient &amp; Steady-State Performance Metrics
        </h3>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Rise time: 10%–90% · Settling tolerance: ±{metrics.settlingBand}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-px bg-slate-200 dark:bg-slate-800">
        <div className="p-3.5 bg-white dark:bg-[#111827] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Rise Time <Tex math="t_r" />
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {riseDisplay}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{riseSub}</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#111827] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Peak Time <Tex math="t_p" />
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {peakDisplay}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{peakSub}</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#111827] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Settling Time <Tex math="t_s" />
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {settlingDisplay}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{settlingSub}</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#111827] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Overshoot <Tex math="\%\text{OS}" />
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {osDisplay}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{osSub}</div>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#111827] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Steady-State <Tex math="y_{ss}" />
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 truncate" title={metrics.steadyStateDescription}>
            {metrics.steadyStateValue !== null ? fmtFixed(metrics.steadyStateValue, 3) : metrics.steadyStateDescription}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {metrics.steadyStateValue !== null ? (
              <>
                Final <Tex math="\lim_{t\to\infty} y(t)" />
              </>
            ) : (
              'Asymptotic limit'
            )}
          </div>
        </div>

        <div className="p-3.5 bg-white dark:bg-[#111827] space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Steady Error <Tex math="e_{ss}" />
          </div>
          <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 truncate" title={metrics.steadyStateErrorDescription}>
            {metrics.steadyStateError !== null ? fmtFixed(metrics.steadyStateError, 3) : metrics.steadyStateErrorDescription}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            <Tex math="r(\infty) - y(\infty)" />
          </div>
        </div>
      </div>
    </section>
  );
};
