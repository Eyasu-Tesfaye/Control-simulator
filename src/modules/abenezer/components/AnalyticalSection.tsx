import React from 'react';
import type {
  CalculatedPole,
  InputSignalConfig,
  ModalContribution,
  PolynomialPlant,
  SettlingBand,
  TransientMetrics,
} from '../math/thirdOrderEngine';
import type { SystemInsights } from '../math/thirdOrderInsights';
import type { StepOverlayDetails } from '../math/thirdOrderStepDetails';
import { fmt, fmtFixed, formatComplexTex, Tex } from './Tex';

interface AnalyticalSectionProps {
  plant: PolynomialPlant;
  poles: CalculatedPole[];
  modalContributions: ModalContribution[];
  insights: SystemInsights;
  metrics: TransientMetrics;
  stepDetails: StepOverlayDetails;
  signal: InputSignalConfig;
  settlingBand: SettlingBand;
}

export const AnalyticalSection: React.FC<AnalyticalSectionProps> = ({
  plant,
  poles,
  modalContributions,
  insights,
  metrics,
  stepDetails,
  signal,
  settlingBand,
}) => {
  const { stability } = insights;
  const isStep = signal.type === 'step';
  const isStable = stability === 'stable';
  const minDist = Math.min(...poles.map((p) => p.distanceToImagAxis));
  const maxRe = Math.max(...poles.map((p) => p.re));
  const hasComplexPair = insights.complexDynamics !== null;

  // Steady-state display adapted to input signal and stability
  let steadyYTex = '\\text{—}';
  let steadyETex = '\\text{—}';
  let steadyNote: React.ReactNode = '';

  if (stability === 'unstable') {
    steadyYTex = '\\infty\\ (\\text{Unbounded})';
    steadyETex = '\\infty\\ (\\text{Unbounded})';
    steadyNote = 'RHP / repeated jω pole';
  } else if (stability === 'marginally-stable') {
    if (signal.type === 'impulse' && metrics.steadyStateValue !== null) {
      steadyYTex = fmtFixed(metrics.steadyStateValue, 3);
      steadyETex = fmtFixed(-metrics.steadyStateValue, 3);
      steadyNote = 'Pole at s = 0';
    } else if (signal.type === 'step' && !hasComplexPair) {
      steadyYTex = '\\infty\\ (\\text{Ramp})';
      steadyETex = '\\infty\\ (\\text{Unbounded})';
      steadyNote = 'Open-loop integrator';
    } else {
      steadyYTex = '\\text{Oscillates}';
      steadyETex = '\\text{Oscillates}';
      steadyNote = 'Sustained jω mode';
    }
  } else if (signal.type === 'impulse') {
    steadyYTex = '0.000';
    steadyETex = '0.000';
    steadyNote = (
      <>
        Decays to <Tex math="0" />
      </>
    );
  } else if (signal.type === 'step') {
    steadyYTex =
      metrics.steadyStateValue !== null
        ? fmtFixed(metrics.steadyStateValue, 3)
        : '\\text{—}';
    steadyETex =
      metrics.steadyStateError !== null
        ? fmtFixed(metrics.steadyStateError, 3)
        : '\\text{—}';
    steadyNote =
      metrics.steadyStateError !== null &&
      Math.abs(metrics.steadyStateError) < 1e-6 ? (
        'Zero step error'
      ) : (
        <>
          <Tex math={`G(0) = ${fmt(plant.b0 / plant.a0, 2)}`} />
        </>
      );
  } else if (signal.type === 'ramp') {
    const dcGain = Math.abs(plant.a0) > 1e-12 ? plant.b0 / plant.a0 : 0;
    if (Math.abs(dcGain - 1) < 1e-5 && metrics.steadyStateError !== null) {
      steadyYTex = `${fmt(signal.amplitude, 2)}t - ${fmt(
        metrics.steadyStateError,
        3
      )}`;
      steadyETex = fmtFixed(metrics.steadyStateError, 3);
      steadyNote = (
        <>
          Finite lag <Tex math={`e_{ss} = ${fmt(metrics.steadyStateError, 3)}`} />
        </>
      );
    } else {
      steadyYTex = `${fmt(dcGain * signal.amplitude, 2)}t`;
      steadyETex = '\\infty\\ (\\text{Diverges})';
      steadyNote = (
        <>
          Error grows (<Tex math="G(0) \neq 1" />)
        </>
      );
    }
  } else {
    const dcGain = Math.abs(plant.a0) > 1e-12 ? plant.b0 / plant.a0 : 0;
    steadyYTex = `\\tfrac{1}{2}(${fmt(dcGain * signal.amplitude, 2)})t^2`;
    steadyETex = '\\infty\\ (\\text{Type } 0)';
    steadyNote = 'Parabolic error grows';
  }

  // Peak / Final behavior summary adapted to input & stability
  let peakOrFinalBehavior: React.ReactNode = '';
  let peakOrFinalSub: React.ReactNode = '';
  if (stability === 'unstable') {
    peakOrFinalBehavior = 'Unbounded divergence';
    peakOrFinalSub = (
      <Tex
        math={
          maxRe > 1e-6
            ? `\\max\\operatorname{Re}(s) = +${fmt(maxRe, 3)}`
            : 'Repeated j\\omega\\text{ mode}'
        }
      />
    );
  } else if (stability === 'marginally-stable') {
    peakOrFinalBehavior =
      signal.type === 'step' && !hasComplexPair
        ? 'Unbounded ramp output'
        : 'Sustained oscillation';
    peakOrFinalSub = insights.complexDynamics ? (
      <Tex math={`\\omega_d = ${fmtFixed(insights.complexDynamics.omegaD, 3)}\\,\\text{rad/s}`} />
    ) : (
      'Pole at origin s = 0'
    );
  } else if (signal.type === 'impulse') {
    peakOrFinalBehavior =
      metrics.impulsePeakValue !== null && metrics.impulsePeakTime !== null ? (
        <>
          Peak <Tex math={`${fmtFixed(metrics.impulsePeakValue, 3)}`} /> at{' '}
          <Tex math={`${fmtFixed(metrics.impulsePeakTime, 2)}\\,\\text{s}`} />
        </>
      ) : (
        'Decays to 0'
      );
    peakOrFinalSub = (
      <Tex math={`|\\sigma|_{\\min} = ${fmt(minDist, 3)}\\,\\text{rad/s}`} />
    );
  } else if (signal.type === 'step') {
    peakOrFinalBehavior =
      metrics.peakTime !== null && metrics.peakValue !== null ? (
        <>
          Peak <Tex math={fmtFixed(metrics.peakValue, 3)} /> →{' '}
          <Tex math={fmtFixed(metrics.steadyStateValue ?? 0, 3)} />
        </>
      ) : (
        <>
          Monotonic to <Tex math={fmtFixed(metrics.steadyStateValue ?? 0, 3)} />
        </>
      );
    peakOrFinalSub = (
      <Tex math={`|\\sigma|_{\\min} = ${fmt(minDist, 3)}\\,\\text{rad/s}`} />
    );
  } else if (signal.type === 'ramp') {
    peakOrFinalBehavior =
      metrics.steadyStateError !== null
        ? `Tracks ramp (lag ${fmt(metrics.steadyStateError, 3)})`
        : `Ramp slope ${fmt((plant.b0 / plant.a0) * signal.amplitude, 2)}`;
    peakOrFinalSub = 'Asymptotic trajectory';
  } else {
    peakOrFinalBehavior = `Parabolic scale ${fmt(
      (plant.b0 / plant.a0) * signal.amplitude,
      2
    )}`;
    peakOrFinalSub = 'Type-0 open-loop plant';
  }

  // Dynamic Pole-Response Analytical Insight bullets (covers all 6 engineering points)
  const sortedBySlowest = [...poles].sort((a, b) => b.re - a.re);
  const slowestPole = sortedBySlowest[0];
  const fastestPole = sortedBySlowest[sortedBySlowest.length - 1];

  const sortedModal = [...modalContributions].sort((a, b) => {
    const sa = isStep && a.relativeStepShare !== null ? a.relativeStepShare : a.relativeImpulseShare;
    const sb = isStep && b.relativeStepShare !== null ? b.relativeStepShare : b.relativeImpulseShare;
    return sb - sa;
  });
  const dominantModal = sortedModal[0];
  const dominantSharePct = dominantModal
    ? isStep && dominantModal.relativeStepShare !== null
      ? dominantModal.relativeStepShare * 100
      : dominantModal.relativeImpulseShare * 100
    : null;

  const bullets: React.ReactNode[] = [];

  // 1. Stability & 3 pole locations
  bullets.push(
    <>
      <strong>Pole Locations &amp; Stability:</strong> Poles sit at{' '}
      <Tex
        math={poles
          .map((p, idx) => `s_{${idx + 1}} = ${formatComplexTex(p)}`)
          .join(',\\; ')}
      />
      . {insights.stabilityReason}
    </>
  );

  // 2. Effect of complex conjugate pair vs all-real
  if (insights.complexDynamics) {
    const cd = insights.complexDynamics;
    bullets.push(
      <>
        <strong>Complex Conjugate Pair:</strong> The pair at{' '}
        <Tex math={`${fmt(cd.sigma, 3)} \\pm j${fmt(cd.omegaD, 3)}`} /> (
        <Tex
          math={`\\zeta = ${fmt(cd.zetaCalc, 3)},\\; \\omega_n = ${fmt(
            cd.omegaNCalc,
            3
          )}\\,\\text{rad/s}`}
        />
        ) introduces damped oscillation at{' '}
        <Tex math={`\\omega_d = ${fmt(cd.omegaD, 3)}\\,\\text{rad/s}`} /> inside an{' '}
        <Tex math={`e^{${fmt(cd.sigma, 3)}t}`} /> envelope.
      </>
    );
  } else {
    bullets.push(
      <>
        <strong>Real Pole Dynamics:</strong> With all three poles on the real axis (
        <Tex math="\operatorname{Im}(s) = 0" />
        ), the natural response consists purely of exponential modes with zero
        oscillatory ringing.
      </>
    );
  }

  // 3. Influence of third real pole + dominant modal contribution
  const domBadge =
    dominantModal && dominantSharePct !== null ? (
      <>
        {' '}
        Dominant contribution comes from{' '}
        <Tex math={dominantModal.poleLabel} /> (
        {dominantSharePct.toFixed(1)}% {isStep ? 'step' : 'impulse'} modal
        weight).
      </>
    ) : null;

  bullets.push(
    <>
      <strong>Third Pole &amp; Modal Dominance:</strong>{' '}
      {insights.thirdPoleDominance.detail}
      {domBadge}
    </>
  );

  // 4. Distance from imaginary axis & response speed
  bullets.push(
    <>
      <strong>Distance from <Tex math="j\omega" />-Axis &amp; Speed:</strong>{' '}
      {isStable ? (
        <>
          The pole closest to the imaginary axis (
          <Tex
            math={`|\\operatorname{Re}|_{\\min} = ${fmt(
              slowestPole.distanceToImagAxis,
              3
            )}\\,\\text{rad/s}`}
          />
          , <Tex math={`\\tau_{\\max} = ${fmt(1 / Math.max(1e-6, slowestPole.distanceToImagAxis), 2)}\\,\\text{s}`} />)
          sets long-term settling, while the farthest pole (
          <Tex
            math={`|\\operatorname{Re}|_{\\max} = ${fmt(
              fastestPole.distanceToImagAxis,
              3
            )}\\,\\text{rad/s}`}
          />
          ) decays fastest and shapes initial curvature.
        </>
      ) : (
        <>
          Poles on or to the right of the <Tex math="j\omega" />-axis prevent
          exponential decay; increasing negative real parts shifts poles deeper
          into the LHP and speeds up transient settling.
        </>
      )}
    </>
  );

  return (
    <section
      aria-label="Analytical Connection and Metrics"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden"
    >
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Analytical Connection &amp; Metrics
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          10%–90% rise · ±{settlingBand} settling criterion
        </span>
      </div>

      {/* 8 Compact Metric Cards matching 1st/2nd order */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800">
        {/* 1. Stability classification */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Stability
          </div>
          <div
            className={`mt-1 text-sm font-semibold ${
              stability === 'stable'
                ? 'text-emerald-700 dark:text-emerald-400'
                : stability === 'marginally-stable'
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-rose-700 dark:text-rose-400'
            }`}
          >
            {stability === 'stable'
              ? '● Stable (LHP)'
              : stability === 'marginally-stable'
              ? '▲ Marginally Stable'
              : '✖ Unstable (RHP)'}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {hasComplexPair ? 'Complex pair + real pole' : 'All 3 poles real'}
          </div>
        </div>

        {/* 2. Delay time */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Delay Time <Tex math="t_d\ (50\%)" />
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isStep && isStable && stepDetails.delayTime !== null ? (
              <Tex math={`${fmtFixed(stepDetails.delayTime, 3)}\\,\\text{s}`} />
            ) : (
              <Tex math="\text{—}" />
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isStep ? (
              <>
                <Tex math="50\%" /> step crossing
              </>
            ) : (
              'Step input metric'
            )}
          </div>
        </div>

        {/* 3. Rise time */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Rise Time <Tex math="t_r\ (10\text{–}90\%)" />
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isStep && isStable && metrics.riseTime !== null ? (
              <Tex math={`${fmtFixed(metrics.riseTime, 3)}\\,\\text{s}`} />
            ) : (
              <Tex math="\text{—}" />
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isStep && isStable && metrics.t10 !== null && metrics.t90 !== null ? (
              <Tex
                math={`${fmtFixed(metrics.t10, 2)}\\text{–}${fmtFixed(
                  metrics.t90,
                  2
                )}\\,\\text{s}`}
              />
            ) : (
              '10% → 90% transition'
            )}
          </div>
        </div>

        {/* 4. Peak time */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Peak Time <Tex math="t_p" />
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isStep && isStable && metrics.peakTime !== null ? (
              <Tex math={`${fmtFixed(metrics.peakTime, 3)}\\,\\text{s}`} />
            ) : signal.type === 'impulse' &&
              isStable &&
              metrics.impulsePeakTime !== null ? (
              <Tex math={`${fmtFixed(metrics.impulsePeakTime, 3)}\\,\\text{s}`} />
            ) : (
              <Tex math="\text{—}" />
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isStep && isStable ? (
              metrics.peakValue !== null && metrics.peakTime !== null ? (
                <Tex math={`y_{\\text{peak}} = ${fmtFixed(metrics.peakValue, 3)}`} />
              ) : (
                'Monotonic · no peak'
              )
            ) : signal.type === 'impulse' &&
              isStable &&
              metrics.impulsePeakValue !== null ? (
              <Tex math={`h_{\\text{peak}} = ${fmtFixed(metrics.impulsePeakValue, 3)}`} />
            ) : (
              'Step / impulse metric'
            )}
          </div>
        </div>

        {/* 5. Maximum overshoot */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Max Overshoot <Tex math="M_p\ (\%\text{OS})" />
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isStep && isStable && metrics.percentOvershoot !== null ? (
              <Tex math={`${fmtFixed(metrics.percentOvershoot, 2)}\\%`} />
            ) : (
              <Tex math="\text{—}" />
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isStep && isStable ? (
              stepDetails.overshootAbs !== null &&
              (metrics.percentOvershoot ?? 0) > 1e-4 ? (
                <Tex math={`\\Delta y = +${fmtFixed(stepDetails.overshootAbs, 3)}`} />
              ) : (
                'No overshoot'
              )
            ) : (
              'Step input metric'
            )}
          </div>
        </div>

        {/* 6. Settling time */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Settling Time <Tex math={`t_s\\ (${settlingBand.replace('%', '\\%')})`} />
          </div>
          <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {isStep && isStable && metrics.settlingTime !== null ? (
              <Tex math={`${fmtFixed(metrics.settlingTime, 3)}\\,\\text{s}`} />
            ) : (
              <Tex math="\text{—}" />
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isStep && isStable ? (
              metrics.settlingWithinWindow ? (
                <Tex math={`|\\sigma|_{\\min} = ${fmt(minDist, 2)}`} />
              ) : (
                <>
                  Exceeds <Tex math="T_{\text{sim}}" /> window
                </>
              )
            ) : (
              'No decay / non-step'
            )}
          </div>
        </div>

        {/* 7. Peak / Final behavior */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Peak / Final Behavior
          </div>
          <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
            {peakOrFinalBehavior}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {peakOrFinalSub}
          </div>
        </div>

        {/* 8. Steady-state value and error */}
        <div className="p-3.5 bg-white dark:bg-[#111827]">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Steady-State <Tex math="y_{ss}\ /\ e_{ss}" />
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            <Tex math={`y_{ss} = ${steadyYTex}`} />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            <Tex math={`e_{ss} = ${steadyETex}`} /> · {steadyNote}
          </div>
        </div>
      </div>

      {/* Pole-Response Analytical Insight */}
      <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-4 space-y-1.5">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Pole-Response Analytical Insight
          </h3>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            {insights.thirdPoleDominance.headline}.
          </p>
        </div>
        <ul className="lg:col-span-8 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {bullets.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span
                className="font-mono text-sky-600 dark:text-sky-400 shrink-0"
                aria-hidden="true"
              >
                •
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};
