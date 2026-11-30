import React, { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { BookOpen, Maximize2, Minimize2, Pause, Play, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

type TestSignal = 'impulse' | 'step' | 'ramp' | 'parabolic';
type SimRunState = 'ready' | 'running' | 'paused' | 'completed';

interface DataPoint {
  t: number;
  y: number;
  r: number;
  e: number;
}

interface FirstOrderPreset {
  id: string;
  label: string;
  K: number;
  tau: number;
}

const Tex: React.FC<{ math: string; block?: boolean; className?: string }> = ({
  math,
  block = false,
  className = '',
}) => {
  const html = useMemo(
    () =>
      katex.renderToString(math, {
        displayMode: block,
        throwOnError: false,
        strict: false,
      }),
    [math, block]
  );
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};

const PRESETS: FirstOrderPreset[] = [
  { id: 'fast', label: 'Fast LHP', K: 1, tau: 0.4 },
  { id: 'nominal', label: 'Nominal LHP', K: 1, tau: 1.2 },
  { id: 'slow', label: 'Slow LHP', K: 1, tau: 3.5 },
  { id: 'unstable', label: 'Unstable (RHP)', K: 1, tau: -1.5 },
];

const SIGNALS: { id: TestSignal; label: string; exprTex: string; laplaceTex: string }[] = [
  { id: 'impulse', label: 'Impulse', exprTex: '\\delta(t)', laplaceTex: 'R(s) = 1' },
  { id: 'step', label: 'Step', exprTex: 'u(t)', laplaceTex: 'R(s) = \\frac{1}{s}' },
  { id: 'ramp', label: 'Ramp', exprTex: 't\\,u(t)', laplaceTex: 'R(s) = \\frac{1}{s^2}' },
  { id: 'parabolic', label: 'Parabolic', exprTex: '\\tfrac{1}{2}t^2\\,u(t)', laplaceTex: 'R(s) = \\frac{1}{s^3}' },
];

function fmt(val: number, decimals = 3): string {
  if (!Number.isFinite(val)) return '—';
  const c = Math.abs(val) < 1e-9 ? 0 : val;
  return Number(c.toFixed(decimals)).toString();
}

function fmtFixed(val: number, decimals = 3): string {
  if (!Number.isFinite(val)) return '—';
  const c = Math.abs(val) < 1e-9 ? 0 : val;
  return c.toFixed(decimals);
}

function niceTicks(min: number, max: number, target = 5): number[] {
  const span = Math.max(1e-6, max - min);
  const rough = span / target;
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow10;
  let step = 10 * pow10;
  if (frac <= 1.2) step = 1 * pow10;
  else if (frac <= 2.5) step = 2 * pow10;
  else if (frac <= 5.5) step = 5 * pow10;

  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + 1e-9; v += step) {
    out.push(Number(v.toFixed(6)));
  }
  return out;
}

function evalReference(signal: TestSignal, t: number): number {
  switch (signal) {
    case 'impulse':
      return 0;
    case 'step':
      return 1;
    case 'ramp':
      return t;
    case 'parabolic':
      return 0.5 * t * t;
  }
}

function evalFirstOrderOutput(K: number, tau: number, signal: TestSignal, t: number): number {
  const expArg = -t / tau;
  const expVal = expArg > 30 ? Math.exp(30) : Math.exp(expArg);
  switch (signal) {
    case 'impulse':
      return (K / tau) * expVal;
    case 'step':
      return K * (1 - expVal);
    case 'ramp':
      return K * (t - tau * (1 - expVal));
    case 'parabolic':
      return K * (0.5 * t * t - tau * t + tau * tau * (1 - expVal));
  }
}

interface FirstOrderDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const FirstOrderDocsModal: React.FC<FirstOrderDocsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fo-docs-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-[#111827] px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="fo-docs-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              First-Order System Lab — Derivations &amp; Mathematical Reference
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Differential Equations, Transfer Functions, Laplace Transforms, Closed-Form Responses &amp; Metrics
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation"
            className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              1. Governing Differential Equation &amp; Canonical Transfer Function
            </h3>
            <p>
              A linear time-invariant (LTI) first-order system is described by a single first-order ordinary differential equation relating output <Tex math="y(t)" /> to input <Tex math="r(t)" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="a_1 \frac{dy(t)}{dt} + a_0 y(t) = b_0 r(t)" />
            </div>
            <p>
              Dividing both sides by <Tex math="a_0" /> (assuming <Tex math="a_0 \neq 0" />) defines the fundamental parameters: the time constant <Tex math="\tau = a_1/a_0" /> and steady-state DC gain <Tex math="K = b_0/a_0" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="\tau \frac{dy(t)}{dt} + y(t) = K r(t)" />
            </div>
            <p>
              Taking the Laplace transform with zero initial conditions (<Tex math="y(0) = 0" />) yields <Tex math="(\tau s + 1)Y(s) = K R(s)" />, giving the canonical transfer function:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="G(s) = \frac{Y(s)}{R(s)} = \frac{K}{\tau s + 1} = \frac{K/\tau}{s + 1/\tau}" />
            </div>
            <p>
              The system possesses a single real pole located at <Tex math="s_1 = -1/\tau" />. If <Tex math="\tau > 0" />, <Tex math="s_1 < 0" /> lies in the open left-half <Tex math="s" />-plane (LHP), ensuring bounded-input bounded-output (BIBO) asymptotic stability. If <Tex math="\tau < 0" />, the pole is in the right-half plane (RHP), causing unbounded exponential divergence.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              2. Analytical Closed-Form Responses
            </h3>
            <div className="space-y-3">
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Unit Impulse Input: <Tex math="r(t) = \delta(t) \implies R(s) = 1" />
                </p>
                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto mt-1">
                  <Tex block math="Y(s) = \frac{K/\tau}{s + 1/\tau} \implies y(t) = \frac{K}{\tau} e^{-t/\tau} u(t)" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Starts at <Tex math="y(0^+) = K/\tau" /> and decays exponentially toward <Tex math="0" /> as <Tex math="t \to \infty" />.
                </p>
              </div>

              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Unit Step Input: <Tex math="r(t) = u(t) \implies R(s) = \frac{1}{s}" />
                </p>
                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto mt-1">
                  <Tex block math="Y(s) = \frac{K}{s(\tau s + 1)} = \frac{K}{s} - \frac{K}{s + 1/\tau} \implies y(t) = K(1 - e^{-t/\tau}) u(t)" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Monotonically rises from <Tex math="0" /> to steady-state value <Tex math="y_{ss} = K" /> with zero overshoot (<Tex math="M_p = 0\%" />).
                </p>
              </div>

              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Unit Ramp Input: <Tex math="r(t) = t\,u(t) \implies R(s) = \frac{1}{s^2}" />
                </p>
                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto mt-1">
                  <Tex block math="Y(s) = \frac{K}{s^2(\tau s + 1)} \implies y(t) = K\left[t - \tau(1 - e^{-t/\tau})\right] u(t)" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  For <Tex math="K = 1" />, as <Tex math="t \gg \tau" />, <Tex math="y(t) \to t - \tau" />, exhibiting a finite steady-state velocity tracking lag of <Tex math="e_{ss} = \tau" />.
                </p>
              </div>

              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  Unit Parabolic Input: <Tex math="r(t) = \frac{1}{2}t^2 u(t) \implies R(s) = \frac{1}{s^3}" />
                </p>
                <div className="p-2.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto mt-1">
                  <Tex block math="y(t) = K\left[\frac{1}{2}t^2 - \tau t + \tau^2(1 - e^{-t/\tau})\right] u(t)" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Because a Type 0 system has no open-loop pole at <Tex math="s = 0" />, the steady-state acceleration error <Tex math="e(t) = r(t) - y(t)" /> grows infinitely over time.
                </p>
              </div>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              3. Derivation of Transient Response Specifications
            </h3>
            <p>
              For a stable first-order step response <Tex math="y(t) = K(1 - e^{-t/\tau})" />:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm">
              <li>
                <strong>Delay Time (<Tex math="t_d" />):</strong> Time required for the response to reach <Tex math="50\%" /> of its final steady-state value:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="1 - e^{-t_d/\tau} = 0.5 \implies e^{-t_d/\tau} = 0.5 \implies t_d = \tau \ln(2) \approx 0.693\,\tau" />
                </div>
              </li>
              <li>
                <strong>Rise Time (<Tex math="t_r" />, 10% to 90%):</strong>
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="t_{10\%} = -\tau\ln(0.9) \approx 0.105\,\tau, \quad t_{90\%} = -\tau\ln(0.1) \approx 2.303\,\tau \implies t_r = \tau\ln(9) \approx 2.197\,\tau" />
                </div>
              </li>
              <li>
                <strong>Peak Time (<Tex math="t_p" />) &amp; Maximum Overshoot (<Tex math="M_p" />):</strong>
                Because <Tex math="\dot{y}(t) = \frac{K}{\tau} e^{-t/\tau} > 0" /> for all finite <Tex math="t \ge 0" />, the step response is strictly monotonic. There is no local maximum or overshoot:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="M_p = 0\%, \quad t_p = \text{None (monotonic approach)}" />
                </div>
              </li>
              <li>
                <strong>Settling Time (<Tex math="t_s" />):</strong> Time required to enter and permanently stay within an error tolerance fraction <Tex math="\epsilon" /> (e.g. 2% or 5%) of <Tex math="K" />:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="|y(t) - K| \le \epsilon K \implies e^{-t_s/\tau} = \epsilon \implies t_s = -\tau\ln(\epsilon)" />
                </div>
                For 2% (<Tex math="\epsilon = 0.02" />): <Tex math="t_s \approx -\tau\ln(0.02) \approx 3.912\,\tau \approx 4\,\tau" />. For 5% (<Tex math="\epsilon = 0.05" />): <Tex math="t_s \approx 2.996\,\tau \approx 3\,\tau" />.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              4. Physical Analogous System: Liquid Storage Tank
            </h3>
            <p>
              Consider a vertical cylindrical liquid tank of uniform cross-sectional area <Tex math="A" /> with inlet volumetric flow rate <Tex math="q_{in}(t) = r(t)" /> and an outlet flow resistance <Tex math="R" /> where outflow obeys linear laminar discharge <Tex math="q_{out}(t) = h(t)/R" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="A \frac{dh(t)}{dt} = q_{in}(t) - q_{out}(t) = q_{in}(t) - \frac{h(t)}{R} \implies AR \frac{dh(t)}{dt} + h(t) = R\,q_{in}(t)" />
            </div>
            <p>
              Comparing this to standard first-order form reveals:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="\tau = AR, \quad K = R, \quad \text{Fluid Height } h(t) = y(t), \quad \text{Inflow } q_{in}(t) = r(t)" />
            </div>
            <p>
              When a step increase in inflow <Tex math="q_{in}" /> occurs, the water level <Tex math="h(t)" /> rises asymptotically until hydrostatic head creates an outflow <Tex math="q_{out} = h/R" /> that balances inflow at steady-state height <Tex math="h_{ss} = R\,q_{in} = K" />.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

interface FirstOrderPhysicalTankProps {
  K: number;
  safeTau: number;
  signal: TestSignal;
  tSim: number;
  simState: SimRunState;
  playbackT: number;
  hoverT: number | null;
  isStable: boolean;
  fullscreen?: boolean;
}

const FirstOrderPhysicalTank: React.FC<FirstOrderPhysicalTankProps> = ({
  K,
  safeTau,
  signal,
  tSim,
  simState,
  playbackT,
  hoverT,
  isStable,
  fullscreen = false,
}) => {
  const activeT =
    hoverT !== null
      ? hoverT
      : simState === 'running' || simState === 'paused' || simState === 'completed'
      ? playbackT
      : tSim;

  const syncBadge =
    hoverT !== null
      ? 'Hover Probe'
      : simState === 'running'
      ? 'Playing'
      : simState === 'paused'
      ? 'Paused'
      : simState === 'completed'
      ? 'Completed'
      : 'Synced with Graph';

  const yVal = useMemo(() => {
    return evalFirstOrderOutput(K, safeTau, signal, activeT);
  }, [K, safeTau, signal, activeT]);

  const rVal = useMemo(() => {
    return evalReference(signal, activeT);
  }, [signal, activeT]);

  const maxScaleVal = Math.max(1.5, Math.abs(K) * 1.25, Math.abs(rVal) * 1.1);
  const clampedY = Math.max(0, Math.min(maxScaleVal, yVal));
  const liquidHeightPx = Math.max(6, Math.min(140, (clampedY / maxScaleVal) * 140));
  const targetLevelPx = Math.max(6, Math.min(140, (Math.max(0, Math.min(maxScaleVal, rVal)) / maxScaleVal) * 140));

  const qOut = isStable && K > 0 ? clampedY / K : (clampedY > 0 ? clampedY : 0);
  const hydCapacitance = Math.abs(safeTau / (K || 1));
  const flowResistance = Math.abs(K);

  return (
    <section
      className={`${
        fullscreen ? 'lg:col-span-5 min-h-[360px] lg:min-h-0 h-full' : ''
      } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col`}
    >
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <div
            className={`w-2.5 h-2.5 rounded-full ${
              simState === 'running'
                ? 'bg-cyan-500 animate-pulse'
                : hoverT !== null
                ? 'bg-sky-500'
                : 'bg-slate-400'
            }`}
          />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Physical Analogous System: Liquid Storage Tank
          </h2>
          {!fullscreen && (
            <span className="hidden sm:inline-block text-xs text-slate-500 dark:text-slate-400">
              (<Tex math="AR \dot{h} + h = R\,q_{\text{in}}" />)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-sans font-medium text-slate-600 dark:text-slate-300">
            {syncBadge}
          </span>
          <span className="tabular-nums font-semibold text-cyan-700 dark:text-cyan-400">
            <Tex math={`t = ${fmtFixed(activeT, 2)}\\,\\text{s}`} />
          </span>
        </div>
      </div>

      <div
        className={
          fullscreen
            ? 'flex-1 min-h-0 p-3 flex flex-col gap-3'
            : 'p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-center'
        }
      >
        <div
          className={
            fullscreen
              ? 'flex-1 min-h-0 flex justify-center items-center bg-slate-50/60 dark:bg-[#0B0E17]/60 rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/80'
              : 'md:col-span-7 flex justify-center items-center bg-slate-50/60 dark:bg-[#0B0E17]/60 rounded-lg p-3 border border-slate-200/80 dark:border-slate-800/80'
          }
        >
          <svg
            viewBox="0 0 380 200"
            preserveAspectRatio="xMidYMid meet"
            className={`${
              fullscreen ? 'w-full h-full max-h-full' : 'w-full max-w-[420px] h-auto'
            } select-none overflow-visible`}
          >
            <defs>
              <linearGradient id="tankFluidGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="pipeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#94a3b8" />
                <stop offset="100%" stopColor="#64748b" />
              </linearGradient>
            </defs>

            <path d="M 30 20 L 100 20 L 100 38" fill="none" stroke="url(#pipeGrad)" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 30 20 L 100 20 L 100 38" fill="none" className="stroke-slate-700 dark:stroke-slate-300" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />

            <text x="25" y="12" className="fill-amber-600 dark:fill-amber-400 font-mono text-[10px] font-semibold">
              q_in(t) = r(t)
            </text>

            {rVal > 0.01 && (
              <g>
                <line x1="100" y1="38" x2="100" y2={180 - liquidHeightPx} stroke="#38bdf8" strokeWidth="5" strokeDasharray="6 3" strokeLinecap="round" opacity="0.9" />
                <circle cx="100" cy={180 - liquidHeightPx} r="3" fill="#0284c7" opacity="0.75" />
              </g>
            )}

            <rect
              x="72"
              y={180 - liquidHeightPx}
              width="136"
              height={liquidHeightPx}
              rx="4"
              fill="url(#tankFluidGrad)"
            />

            <path
              d={`M 72 ${180 - liquidHeightPx} Q 106 ${180 - liquidHeightPx - 3} 140 ${180 - liquidHeightPx} T 208 ${180 - liquidHeightPx}`}
              fill="none"
              stroke="#e0f2fe"
              strokeWidth="2"
              opacity="0.9"
            />

            {signal !== 'impulse' && (
              <g>
                <line
                  x1="70"
                  y1={180 - targetLevelPx}
                  x2="210"
                  y2={180 - targetLevelPx}
                  strokeDasharray="4 3"
                  className="stroke-amber-500"
                  strokeWidth="1.5"
                />
                <text x="214" y={180 - targetLevelPx + 3} className="fill-amber-600 dark:fill-amber-400 font-mono text-[9px]">
                  Target r(t)
                </text>
              </g>
            )}

            <rect
              x="70"
              y="30"
              width="140"
              height="150"
              rx="6"
              fill="none"
              className="stroke-slate-400 dark:stroke-slate-600"
              strokeWidth="3"
            />
            <rect
              x="66"
              y="26"
              width="148"
              height="6"
              rx="2"
              fill="#94a3b8"
              className="stroke-slate-500"
              strokeWidth="1"
            />

            {[0, 0.25, 0.5, 0.75, 1.0].map((frac, idx) => {
              const tickY = 180 - frac * 140;
              return (
                <g key={idx}>
                  <line x1="70" y1={tickY} x2="78" y2={tickY} stroke="#64748b" strokeWidth="1" />
                  <text x="64" y={tickY + 3} textAnchor="end" className="fill-slate-500 font-mono text-[8px]">
                    {Math.round(frac * 100)}%
                  </text>
                </g>
              );
            })}

            <path d="M 210 166 L 270 166 L 270 188" fill="none" stroke="url(#pipeGrad)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="240" cy="166" r="6" fill="#475569" stroke="#cbd5e1" strokeWidth="1.5" />
            <text x="275" y="186" className="fill-cyan-700 dark:fill-cyan-400 font-mono text-[9px] font-semibold">
              q_out = h/R
            </text>

            {clampedY > 0.01 && (
              <g>
                <line x1="270" y1="188" x2="270" y2="202" stroke="#38bdf8" strokeWidth="4" strokeLinecap="round" opacity="0.8" />
                <circle cx="270" cy="204" r="2" fill="#0284c7" />
              </g>
            )}

            <circle cx="140" cy={180 - liquidHeightPx} r="4" fill="#38bdf8" stroke="#ffffff" strokeWidth="1.5" />
            <rect x="110" y={180 - liquidHeightPx - 20} width="60" height="15" rx="3" fill="#0f172a" fillOpacity="0.85" />
            <text x="140" y={180 - liquidHeightPx - 9} textAnchor="middle" fill="#ffffff" className="font-mono text-[9px] font-medium">
              h = {fmtFixed(yVal, 2)}m
            </text>
          </svg>
        </div>

        {!fullscreen && (
        <div className="md:col-span-5 space-y-2.5 text-xs">
          <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span>Hydraulic Analogy</span>
              <span className="text-[10px] font-mono text-cyan-600 dark:text-cyan-400">1st-Order Lag</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
              Tank cross-section <Tex math={`A = \\frac{\\tau}{R} = ${fmtFixed(hydCapacitance, 2)}\\,\\text{m}^2`} /> stores fluid volume, while outlet resistance <Tex math={`R = K = ${fmtFixed(flowResistance, 2)}\\,\\text{s/m}^2`} /> governs drainage.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Inflow <Tex math="q_{\text{in}}(t)" /></span>
              <div className="font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                {fmtFixed(rVal, 3)} m³/s
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Outflow <Tex math="q_{\text{out}}(t)" /></span>
              <div className="font-mono font-semibold text-cyan-700 dark:text-cyan-400 mt-0.5">
                {fmtFixed(qOut, 3)} m³/s
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Water Level <Tex math="h(t)" /></span>
              <div className="font-mono font-semibold text-sky-700 dark:text-sky-400 mt-0.5">
                {fmtFixed(yVal, 3)} m
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Net Flow <Tex math="\dot{V}" /></span>
              <div className="font-mono font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                {fmtFixed(rVal - qOut, 3)} m³/s
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
    </section>
  );
};

export const FirstOrderModule: React.FC = () => {
  const [K, setK] = useState<number>(1);
  const [tau, setTau] = useState<number>(1.2);
  const [signal, setSignal] = useState<TestSignal>('step');
  const [tSim, setTSim] = useState<number>(10);
  const [showRef, setShowRef] = useState<boolean>(true);
  const [showStepSpecs, setShowStepSpecs] = useState<boolean>(true);
  const [settlingBand, setSettlingBand] = useState<'2%' | '5%'>('2%');
  const [sZoom, setSZoom] = useState<number>(1);
  const [poleHovered, setPoleHovered] = useState<boolean>(false);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [simState, setSimState] = useState<SimRunState>('ready');
  const [playbackT, setPlaybackT] = useState<number>(0);
  const playbackTRef = useRef<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fsLeftView, setFsLeftView] = useState<'splane' | 'physical'>('splane');
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDocsOpen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen, isDocsOpen]);

  // Continuous smooth animation loop when simState === 'running'
  useEffect(() => {
    if (simState !== 'running') return;
    let rafId = 0;
    let lastTime = performance.now();
    const rate = tSim > 12 ? tSim / 12 : 1;

    const tick = (now: number) => {
      const dtReal = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const next = playbackTRef.current + dtReal * rate;
      if (next >= tSim) {
        playbackTRef.current = tSim;
        setPlaybackT(tSim);
        setSimState('completed');
        return;
      }
      playbackTRef.current = next;
      setPlaybackT(next);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [simState, tSim]);

  const handleRun = () => {
    playbackTRef.current = 0;
    setPlaybackT(0);
    setSimState('running');
  };

  const handlePause = () => {
    if (simState === 'running') setSimState('paused');
  };

  const handleResume = () => {
    if (simState === 'paused') setSimState('running');
  };

  const handleResetSim = () => {
    playbackTRef.current = 0;
    setPlaybackT(0);
    setSimState('ready');
  };

  const safeTau = Math.abs(tau) < 0.02 ? (tau >= 0 ? 0.02 : -0.02) : tau;
  const poleRe = -1 / safeTau;
  const isStable = safeTau > 0;

  const simData = useMemo(() => {
    const count = 320;
    const points: DataPoint[] = [];
    let diverged = false;

    for (let i = 0; i <= count; i++) {
      const t = (i / count) * tSim;
      let y = evalFirstOrderOutput(K, safeTau, signal, t);
      if (!Number.isFinite(y) || Math.abs(y) > 1e5) {
        diverged = true;
        y = Math.sign(y || 1) * 1e5;
      }
      const r = evalReference(signal, t);
      points.push({ t, y, r, e: r - y });
    }
    return { points, diverged };
  }, [K, safeTau, signal, tSim]);

  // Analytical 1st-order step transient parameters
  const hasStepMetrics = isStable && Math.abs(K) > 1e-6;
  const settlingTolFrac = settlingBand === '2%' ? 0.02 : 0.05;
  const delayTime = hasStepMetrics ? safeTau * Math.log(2) : null;
  const t10 = hasStepMetrics ? -safeTau * Math.log(0.9) : null;
  const t90 = hasStepMetrics ? -safeTau * Math.log(0.1) : null;
  const riseTime = t10 !== null && t90 !== null ? t90 - t10 : null;
  const settlingTime = hasStepMetrics ? -safeTau * Math.log(settlingTolFrac) : null;
  const settlingY = hasStepMetrics ? K * (1 - settlingTolFrac) : null;
  const percentOvershoot = isStable ? 0 : null;

  let peakOrFinalBehavior: React.ReactNode = '';
  let steadyStateYTex = '\\text{---}';
  let steadyStateETex = '\\text{---}';
  let steadyNote: React.ReactNode = '';

  if (!isStable) {
    peakOrFinalBehavior = 'Unbounded exponential growth';
    steadyStateYTex = '\\infty\\ (\\text{Unbounded})';
    steadyStateETex = '\\infty\\ (\\text{Unbounded})';
    steadyNote = 'RHP pole diverges';
  } else if (signal === 'impulse') {
    peakOrFinalBehavior = (
      <>
        Peak at <Tex math={`t = 0^+:\\ ${fmtFixed(K / safeTau, 3)}`} />
      </>
    );
    steadyStateYTex = '0.000';
    steadyStateETex = '0.000';
    steadyNote = (
      <>
        Decays from <Tex math="K/\tau" /> to <Tex math="0" />
      </>
    );
  } else if (signal === 'step') {
    peakOrFinalBehavior = (
      <>
        Monotonic approach to <Tex math={fmtFixed(K, 3)} />
      </>
    );
    steadyStateYTex = fmtFixed(K, 3);
    steadyStateETex = fmtFixed(1 - K, 3);
    steadyNote =
      Math.abs(1 - K) < 1e-6 ? (
        'Zero step error'
      ) : (
        <>
          Gain offset (<Tex math={`K = ${fmt(K, 2)}`} />)
        </>
      );
  } else if (signal === 'ramp') {
    if (Math.abs(K - 1) < 1e-6) {
      peakOrFinalBehavior = (
        <>
          Tracks ramp with lag <Tex math={`${fmt(safeTau, 2)}\\,\\text{s}`} />
        </>
      );
      steadyStateYTex = 't - \\tau';
      steadyStateETex = fmtFixed(safeTau, 3);
      steadyNote = (
        <>
          Finite lag <Tex math={`e_{ss} = \\tau = ${fmt(safeTau, 2)}\\,\\text{s}`} />
        </>
      );
    } else {
      peakOrFinalBehavior = (
        <>
          Diverges with slope <Tex math={fmt(K, 2)} />
        </>
      );
      steadyStateYTex = `${fmt(K, 2)}t`;
      steadyStateETex = '\\infty\\ (\\text{Diverges})';
      steadyNote = (
        <>
          Ramp error grows when <Tex math="K \neq 1" />
        </>
      );
    }
  } else {
    peakOrFinalBehavior = (
      <>
        Parabolic scale <Tex math={`K = ${fmt(K, 2)}`} />
      </>
    );
    steadyStateYTex = `\\tfrac{1}{2}(${fmt(K, 2)})t^2`;
    steadyStateETex = '\\infty\\ (\\text{Type } 0)';
    steadyNote = (
      <>
        Type 0 plant cannot track <Tex math="t^2" />
      </>
    );
  }

  // Dynamic Analytical Connection
  const insightBullets: React.ReactNode[] = [];
  let insightHeadline: React.ReactNode = '';
  const distFromJw = Math.abs(poleRe);

  if (!isStable) {
    insightHeadline = (
      <>
        Right-half plane pole at <Tex math={`s_1 = +${fmt(poleRe, 3)}`} /> drives an unstable{' '}
        <Tex math={`e^{+${fmt(poleRe, 3)}t}`} /> growth.
      </>
    );
    insightBullets.push(
      <>
        Because <Tex math={`\\tau = ${fmt(safeTau, 2)}\\,\\text{s} < 0`} />, the pole sits in the RHP at distance{' '}
        <Tex math={`${fmt(distFromJw, 3)}\\,\\text{rad/s}`} /> from the <Tex math="j\omega" />-axis.
      </>
    );
    insightBullets.push(
      <>
        In the RHP, the natural mode <Tex math="e^{-t/\tau} = e^{+|s_1|t}" /> amplifies rather than decays across Impulse, Step, Ramp, and Parabolic inputs.
      </>
    );
  } else {
    insightHeadline = (
      <>
        Single negative real pole at <Tex math={`s_1 = ${fmt(poleRe, 3)}`} /> gives a non-oscillatory response with{' '}
        <Tex math="0\%" /> overshoot (<Tex math="M_p = 0" />).
      </>
    );
    insightBullets.push(
      <>
        Distance from the <Tex math="j\omega" />-axis is{' '}
        <Tex math={`|s_1| = \\frac{1}{\\tau} = ${fmt(distFromJw, 3)}\\,\\text{rad/s}`} />; moving the pole farther left shrinks{' '}
        <Tex math="\tau" /> and speeds up decay.
      </>
    );
    if (signal === 'impulse') {
      insightBullets.push(
        <>
          Impulse jumps immediately to{' '}
          <Tex math={`y(0^+) = \\frac{K}{\\tau} = ${fmtFixed(K / safeTau, 3)}`} /> and decays exponentially via{' '}
          <Tex math="e^{-t/\tau}" /> with zero steady-state residual.
        </>
      );
    } else if (signal === 'step') {
      insightBullets.push(
        <>
          Step crosses <Tex math="50\%" /> at{' '}
          <Tex math={`t_d = \\tau\\ln 2 \\approx ${fmtFixed(delayTime ?? 0, 2)}\\,\\text{s}`} />, transitions{' '}
          <Tex math="10\text{--}90\%" /> in{' '}
          <Tex math={`t_r = \\tau\\ln 9 \\approx ${fmtFixed(riseTime ?? 0, 2)}\\,\\text{s}`} />, and settles within{' '}
          <Tex math={`\\pm ${settlingBand}`} /> at{' '}
          <Tex math={`t_s \\approx ${fmtFixed(settlingTime ?? 0, 2)}\\,\\text{s}`} />.
        </>
      );
    } else if (signal === 'ramp') {
      insightBullets.push(
        <>
          With <Tex math="K = 1" />, the output settles into a steady parallel trajectory lagging behind{' '}
          <Tex math="r(t) = t" /> by exactly{' '}
          <Tex math={`e_{ss} = \\tau = ${fmt(safeTau, 2)}\\,\\text{s}`} />.
        </>
      );
    } else {
      insightBullets.push(
        <>
          Because a 1st-order Type 0 transfer function lacks a free integrator (<Tex math="1/s" />), parabolic tracking error grows unboundedly over time.
        </>
      );
    }
  }

  // s-Plane SVG Geometry (1:1 aspect ratio)
  const SW = 460;
  const SH = 330;
  const SPAD = { top: 26, right: 22, bottom: 36, left: 46 };
  const SPLOT_W = SW - SPAD.left - SPAD.right;
  const SPLOT_H = SH - SPAD.top - SPAD.bottom;

  const sBounds = useMemo(() => {
    const lhpFrac = poleRe > 0.05 ? 0.5 : 0.76;
    const rhpFrac = 1 - lhpFrac;
    const aspect = SPLOT_W / SPLOT_H;
    const minRe = Math.min(-3.5, poleRe - 1.2);
    const maxRe = Math.max(1.5, poleRe + 1.2);
    const neededSpanX = Math.max(Math.abs(minRe) / lhpFrac, maxRe / rhpFrac, 5.5);
    const halfSpanY = Math.max(neededSpanX / (2 * aspect), 2.4) / sZoom;
    const totalSpanX = 2 * halfSpanY * aspect;
    return {
      xMin: -totalSpanX * lhpFrac,
      xMax: totalSpanX * rhpFrac,
      yMin: -halfSpanY,
      yMax: halfSpanY,
    };
  }, [poleRe, sZoom, SPLOT_W, SPLOT_H]);

  const sToX = (re: number) => SPAD.left + ((re - sBounds.xMin) / (sBounds.xMax - sBounds.xMin)) * SPLOT_W;
  const sToY = (im: number) => SPAD.top + ((sBounds.yMax - im) / (sBounds.yMax - sBounds.yMin)) * SPLOT_H;
  const sOriginX = sToX(0);
  const sOriginY = sToY(0);
  const sClampedZeroX = Math.max(SPAD.left, Math.min(SPAD.left + SPLOT_W, sOriginX));
  const sxTicks = useMemo(() => niceTicks(sBounds.xMin, sBounds.xMax, 5), [sBounds]);
  const syTicks = useMemo(() => niceTicks(sBounds.yMin, sBounds.yMax, 5), [sBounds]);

  // Time-Response SVG Geometry
  const TW = 620;
  const TH = 330;
  const TPAD = { top: 26, right: 20, bottom: 36, left: 54 };
  const TPLOT_W = TW - TPAD.left - TPAD.right;
  const TPLOT_H = TH - TPAD.top - TPAD.bottom;

  const tBounds = useMemo(() => {
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const pt of simData.points) {
      const yC = Math.max(-1e4, Math.min(1e4, pt.y));
      if (yC < yMin) yMin = yC;
      if (yC > yMax) yMax = yC;
      if (showRef && signal !== 'impulse') {
        if (pt.r < yMin) yMin = pt.r;
        if (pt.r > yMax) yMax = pt.r;
      }
    }
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
      yMin = -1;
      yMax = 2;
    }
    if (Math.abs(yMax - yMin) < 1e-4) {
      yMin -= 0.5;
      yMax += 1;
    } else {
      const margin = (yMax - yMin) * 0.12;
      yMin -= margin;
      yMax += margin;
    }
    if (yMin > 0 && yMin < 0.25 * (yMax - yMin)) yMin = 0;
    return { tMin: 0, tMax: Math.max(0.5, tSim), yMin, yMax };
  }, [simData.points, showRef, signal, tSim]);

  const tToX = (t: number) => TPAD.left + ((t - tBounds.tMin) / (tBounds.tMax - tBounds.tMin)) * TPLOT_W;
  const tToY = (y: number) => {
    const c = Math.max(-1e4, Math.min(1e4, y));
    return TPAD.top + ((tBounds.yMax - c) / (tBounds.yMax - tBounds.yMin)) * TPLOT_H;
  };
  const txTicks = useMemo(() => niceTicks(tBounds.tMin, tBounds.tMax, 6), [tBounds]);
  const tyTicks = useMemo(() => niceTicks(tBounds.yMin, tBounds.yMax, 5), [tBounds]);

  const visiblePoints = useMemo(() => {
    const full = simData.points;
    if (simState !== 'running' && simState !== 'paused') {
      return full;
    }
    const tCap = Math.max(0, Math.min(tSim, playbackT));
    const sliced = full.filter((pt) => pt.t <= tCap);
    let yTip = evalFirstOrderOutput(K, safeTau, signal, tCap);
    if (!Number.isFinite(yTip) || Math.abs(yTip) > 1e5) {
      yTip = Math.sign(yTip || 1) * 1e5;
    }
    const rTip = evalReference(signal, tCap);
    if (sliced.length === 0 || tCap > sliced[sliced.length - 1].t) {
      return [...sliced, { t: tCap, y: yTip, r: rTip, e: rTip - yTip }];
    }
    return sliced;
  }, [simData.points, simState, playbackT, tSim, K, safeTau, signal]);

  const yPath = useMemo(
    () =>
      visiblePoints
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${tToX(pt.t).toFixed(2)} ${tToY(pt.y).toFixed(2)}`)
        .join(' '),
    [visiblePoints, tBounds]
  );

  const rPath = useMemo(() => {
    if (!showRef || signal === 'impulse') return '';
    return simData.points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${tToX(pt.t).toFixed(2)} ${tToY(pt.r).toFixed(2)}`)
      .join(' ');
  }, [simData.points, showRef, signal, tBounds]);

  const handleTimeHover = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = e.currentTarget;
    const ctm = svg.getScreenCTM();
    let relX: number;
    let relY: number;
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const svgPt = pt.matrixTransform(ctm.inverse());
      relX = svgPt.x;
      relY = svgPt.y;
    } else {
      const rect = svg.getBoundingClientRect();
      relX = ((e.clientX - rect.left) / rect.width) * TW;
      relY = ((e.clientY - rect.top) / rect.height) * TH;
    }
    if (relY < TPAD.top || relY > TPAD.top + TPLOT_H) {
      setHoverT(null);
      return;
    }
    const tHover = tBounds.tMin + ((relX - TPAD.left) / TPLOT_W) * (tBounds.tMax - tBounds.tMin);
    if (tHover < 0 || tHover > tBounds.tMax) {
      setHoverT(null);
      return;
    }
    setHoverT(tHover);
  };

  const activeProbeT =
    hoverT !== null
      ? hoverT
      : simState === 'running' || simState === 'paused'
      ? playbackT
      : null;

  const hovered = useMemo<DataPoint | null>(() => {
    if (activeProbeT === null) return null;
    let y = evalFirstOrderOutput(K, safeTau, signal, activeProbeT);
    if (!Number.isFinite(y) || Math.abs(y) > 1e5) {
      y = Math.sign(y || 1) * 1e5;
    }
    const r = evalReference(signal, activeProbeT);
    return { t: activeProbeT, y, r, e: r - y };
  }, [activeProbeT, K, safeTau, signal]);

  const tauTex = Math.abs(safeTau - 1) < 1e-6 ? 's' : `${fmt(safeTau, 3)}s`;
  const activeSignalInfo = SIGNALS.find((s) => s.id === signal)!;
  const kOverTau = K / safeTau;
  const oneOverTau = 1 / safeTau;
  const tfFullTex = `G(s) = \\frac{${fmt(K, 3)}}{${tauTex} + 1} = \\frac{${fmt(kOverTau, 3)}}{s ${
    oneOverTau >= 0 ? `+ ${fmt(oneOverTau, 3)}` : `- ${fmt(Math.abs(oneOverTau), 3)}`
  }}`;
  const tfShortTex = `G(s) = \\frac{${fmt(K, 3)}}{${tauTex} + 1}`;

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Transfer Function & Quick Test Strip */}
      {!isFullscreen && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 shrink-0 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                1st-Order
              </span>
              <Tex math={tfFullTex} className="text-xs sm:text-sm text-slate-900 dark:text-slate-100" />
            </div>

            <div className="hidden xl:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Input:</span>
              <Tex
                math={`${activeSignalInfo.exprTex},\\quad ${activeSignalInfo.laplaceTex}`}
                className="text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-0.5 whitespace-nowrap">
              Test Cases:
            </span>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setK(p.K);
                  setTau(p.tau);
                }}
                className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                {p.label}
              </button>
            ))}
            <span className="hidden sm:inline-block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />
            {simState === 'running' ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-amber-500/50 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause ({fmtFixed(playbackT, 1)}s)</span>
              </button>
            ) : simState === 'paused' ? (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRun}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-emerald-600/40 dark:border-emerald-400/40 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Play</span>
              </button>
            )}
            {simState !== 'ready' && (
              <button
                type="button"
                onClick={handleResetSim}
                title="Reset playback"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
            <span className="hidden sm:inline-block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setIsDocsOpen(true)}
              aria-label="System Documentation & Math Derivations"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              <span>Docs</span>
            </button>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              aria-label="Fullscreen simulator workspace"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-sky-600/40 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>
          </div>
        </section>
      )}

      {/* Fullscreen Workspace Mode: Sticky Top Controls + Side-by-Side Fullscreen Plots */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B0E17] flex flex-col overflow-y-auto lg:overflow-hidden">
          {/* Sticky Controls Deck (occupies own flex track, never overlaps graphs) */}
          <div className="sticky top-0 z-20 shrink-0 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  1st-Order LTI
                </span>
                <Tex math={tfShortTex} className="text-xs text-slate-800 dark:text-slate-200" />
                <span
                  className={`text-xs ${
                    isStable
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isStable ? 'LHP Stable · ' : 'RHP Unstable · '}
                  <Tex math={`s_1 = ${isStable ? fmtFixed(poleRe, 3) : `+${fmtFixed(poleRe, 3)}`}`} />
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setK(p.K);
                      setTau(p.tau);
                    }}
                    className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    {p.label}
                  </button>
                ))}
                {simState === 'running' ? (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-amber-500/50 bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 transition-colors"
                  >
                    <Pause className="w-3 h-3" />
                    <span>Pause</span>
                  </button>
                ) : simState === 'paused' ? (
                  <button
                    type="button"
                    onClick={handleResume}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950 transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    <span>Resume</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRun}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-emerald-600/40 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300 transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    <span>Play</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setK(1);
                    setTau(1.2);
                    setSignal('step');
                    setTSim(10);
                    setShowRef(true);
                    setShowStepSpecs(true);
                    setSettlingBand('2%');
                    handleResetSim();
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="fo-fs-left-view" className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Left Panel:
                  </label>
                  <select
                    id="fo-fs-left-view"
                    value={fsLeftView}
                    onChange={(e) => setFsLeftView(e.target.value as 'splane' | 'physical')}
                    className="px-2 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-sky-500 cursor-pointer"
                  >
                    <option value="splane">Complex s-Plane</option>
                    <option value="physical">Physical System</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setIsDocsOpen(true)}
                  aria-label="System Documentation & Math Derivations"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                >
                  <BookOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Docs</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Exit fullscreen workspace"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit Fullscreen</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              {/* Gain K */}
              <div className="flex items-center gap-2">
                <label htmlFor="fo-fs-k" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="K" />
                </label>
                <input
                  id="fo-fs-k"
                  type="number"
                  step={0.1}
                  value={K}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setK(v);
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                />
                <input
                  type="range"
                  min={-5}
                  max={10}
                  step={0.1}
                  value={Math.max(-5, Math.min(10, K))}
                  onChange={(e) => setK(parseFloat(e.target.value))}
                  aria-label="Fullscreen DC Gain K slider"
                  className="w-24 sm:w-28 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Time Constant tau */}
              <div className="flex items-center gap-2">
                <label htmlFor="fo-fs-tau" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="\tau\ (\text{s})" />
                </label>
                <input
                  id="fo-fs-tau"
                  type="number"
                  step={0.05}
                  value={tau}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setTau(v);
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                />
                <input
                  type="range"
                  min={-5}
                  max={10}
                  step={0.05}
                  value={Math.max(-5, Math.min(10, tau))}
                  onChange={(e) => setTau(parseFloat(e.target.value))}
                  aria-label="Fullscreen time constant tau slider"
                  className="w-24 sm:w-28 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Pole s1 */}
              <div className="flex items-center gap-2">
                <label htmlFor="fo-fs-pole" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="s_1" />
                </label>
                <input
                  id="fo-fs-pole"
                  type="number"
                  step={0.1}
                  value={Number(poleRe.toFixed(3))}
                  onChange={(e) => {
                    const p = parseFloat(e.target.value);
                    if (!Number.isNaN(p) && Math.abs(p) >= 0.02) {
                      setTau(Number((-1 / p).toFixed(4)));
                    }
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                />
              </div>

              {/* Test Signals */}
              <div className="flex items-center gap-1 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                {SIGNALS.map((sig) => {
                  const active = signal === sig.id;
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => setSignal(sig.id)}
                      className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      {sig.label}
                    </button>
                  );
                })}
              </div>

              {/* Time Window T_sim */}
              <div className="flex items-center gap-2">
                <label htmlFor="fo-fs-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="T_{\text{sim}}\ (\text{s})" />
                </label>
                <input
                  id="fo-fs-tsim"
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={tSim}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setTSim(Math.max(0.5, Math.min(60, v)));
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                />
                <input
                  type="range"
                  min={1}
                  max={40}
                  step={0.5}
                  value={Math.max(1, Math.min(40, tSim))}
                  onChange={(e) => setTSim(parseFloat(e.target.value))}
                  aria-label="Fullscreen time window slider"
                  className="w-20 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Settling Band */}
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <Tex math="t_s" /> Band:
                </span>
                <div className="flex items-center gap-0.5 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                  {(['2%', '5%'] as const).map((band) => (
                    <button
                      key={band}
                      type="button"
                      onClick={() => setSettlingBand(band)}
                      className={`px-2 py-0.5 text-xs rounded transition-colors ${
                        settlingBand === band
                          ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Tex math={`\\pm ${band.replace('%', '\\%')}`} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Show r(t) */}
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showRef}
                  onChange={(e) => setShowRef(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  Show <Tex math="r(t)" />
                </span>
              </label>

              {/* Show Step Params */}
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showStepSpecs}
                  onChange={(e) => setShowStepSpecs(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="t_d,\, t_r,\, t_p,\, M_p,\, t_s" />
                </span>
              </label>
            </div>
          </div>

          {/* Fullscreen Dual-Plot Area: Complex s-Plane OR Physical System (Left) & Time Response (Right) */}
          <div className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: Complex s-Plane or Physical Analogous System */}
            {fsLeftView === 'physical' ? (
              <FirstOrderPhysicalTank
                K={K}
                safeTau={safeTau}
                signal={signal}
                tSim={tSim}
                simState={simState}
                playbackT={playbackT}
                hoverT={hoverT}
                isStable={isStable}
                fullscreen
              />
            ) : (
            <section className="lg:col-span-5 min-h-[360px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complex <Tex math="s" />-Plane Pole Map
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))}
                    aria-label="Zoom in s-plane"
                    className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSZoom((z) => Math.max(0.35, Number((z / 1.25).toFixed(2))))}
                    aria-label="Zoom out s-plane"
                    className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSZoom(1)}
                    aria-label="Reset s-plane zoom"
                    className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative flex-1 min-h-0 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                <svg
                  viewBox={`0 0 ${SW} ${SH}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="w-full h-full block select-none"
                  role="img"
                  aria-label="1st-order s-plane plot fullscreen"
                >
                  <defs>
                    <clipPath id="fo-fs-splane-clip">
                      <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#fo-fs-splane-clip)">
                    {sClampedZeroX > SPAD.left && (
                      <rect x={SPAD.left} y={SPAD.top} width={sClampedZeroX - SPAD.left} height={SPLOT_H} className="fill-sky-500/[0.04] dark:fill-sky-400/[0.05]" />
                    )}
                    {sClampedZeroX < SPAD.left + SPLOT_W && (
                      <rect x={sClampedZeroX} y={SPAD.top} width={SPAD.left + SPLOT_W - sClampedZeroX} height={SPLOT_H} className="fill-rose-500/[0.06] dark:fill-rose-500/[0.08]" />
                    )}
                    {sxTicks.map((t) => (
                      <line key={`gx-${t}`} x1={sToX(t)} y1={SPAD.top} x2={sToX(t)} y2={SPAD.top + SPLOT_H} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                    ))}
                    {syTicks.map((t) => (
                      <line key={`gy-${t}`} x1={SPAD.left} y1={sToY(t)} x2={SPAD.left + SPLOT_W} y2={sToY(t)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                    ))}
                    <line x1={SPAD.left} y1={sOriginY} x2={SPAD.left + SPLOT_W} y2={sOriginY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.5} />
                    {sOriginX >= SPAD.left && sOriginX <= SPAD.left + SPLOT_W && (
                      <line x1={sOriginX} y1={SPAD.top} x2={sOriginX} y2={SPAD.top + SPLOT_H} className="stroke-slate-500" strokeWidth={1.75} />
                    )}
                    {sClampedZeroX - SPAD.left > 75 && (
                      <text x={SPAD.left + 8} y={SPAD.top + 14} className="fill-sky-700/80 dark:fill-sky-300/80 font-mono text-[10px]">
                        LHP · Stable
                      </text>
                    )}
                    {SPAD.left + SPLOT_W - sClampedZeroX > 85 && (
                      <text x={SPAD.left + SPLOT_W - 8} y={SPAD.top + 14} textAnchor="end" className="fill-rose-700/80 dark:fill-rose-300/80 font-mono text-[10px]">
                        RHP · Unstable
                      </text>
                    )}
                    <g
                      className="cursor-pointer"
                      onMouseEnter={() => setPoleHovered(true)}
                      onMouseLeave={() => setPoleHovered(false)}
                    >
                      <circle cx={sToX(poleRe)} cy={sOriginY} r={12} fill="transparent" />
                      {poleHovered && (
                        <circle cx={sToX(poleRe)} cy={sOriginY} r={10} className="fill-sky-500/10 stroke-sky-500/40" strokeWidth={1} />
                      )}
                      <line x1={sToX(poleRe) - 6} y1={sOriginY - 6} x2={sToX(poleRe) + 6} y2={sOriginY + 6} className={isStable ? 'stroke-sky-600 dark:stroke-sky-400' : 'stroke-rose-600 dark:stroke-rose-400'} strokeWidth={2.5} strokeLinecap="round" />
                      <line x1={sToX(poleRe) - 6} y1={sOriginY + 6} x2={sToX(poleRe) + 6} y2={sOriginY - 6} className={isStable ? 'stroke-sky-600 dark:stroke-sky-400' : 'stroke-rose-600 dark:stroke-rose-400'} strokeWidth={2.5} strokeLinecap="round" />
                    </g>
                  </g>
                  <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                  {sxTicks.map((t) => (
                    <text key={`lx-${t}`} x={sToX(t)} y={SPAD.top + SPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                      {fmt(t, 1)}
                    </text>
                  ))}
                  {syTicks.map((t) => (
                    <text key={`ly-${t}`} x={SPAD.left - 6} y={sToY(t) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                      {t === 0 ? '0' : `${fmt(t, 1)}j`}
                    </text>
                  ))}
                  <foreignObject x={SPAD.left + SPLOT_W / 2 - 90} y={SH - 20} width={180} height={18} className="pointer-events-none overflow-visible">
                    <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      <Tex math="\operatorname{Re}(s) - \sigma\ (\text{rad/s})" />
                    </div>
                  </foreignObject>
                  <g transform={`translate(14, ${SPAD.top + SPLOT_H / 2}) rotate(-90)`}>
                    <foreignObject x={-65} y={-8} width={130} height={16} className="pointer-events-none overflow-visible">
                      <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <Tex math="\operatorname{Im}(s) - j\omega" />
                      </div>
                    </foreignObject>
                  </g>
                </svg>

                {poleHovered && (
                  <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs text-slate-800 dark:text-slate-100 shadow-sm">
                    <Tex math={`s_1 = ${fmtFixed(poleRe, 3)} + j0.000`} />
                  </div>
                )}
              </div>

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500 dark:text-slate-400">Exact Pole:</span>
                <span className={`${isStable ? 'text-sky-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  <Tex math={`s_1 = ${fmtFixed(poleRe, 4)} + j0.0000\\ \\text{rad/s}`} />
                </span>
              </div>
            </section>
            )}

            {/* Right: Time-Domain Response */}
            <section className="lg:col-span-7 min-h-[360px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Time-Domain Response <Tex math="y(t)" />
                </h2>
                <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 shrink-0 flex-wrap justify-end">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-sky-600 dark:bg-sky-400 inline-block" />
                    <Tex math="y(t)" />
                  </span>
                  {showRef && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-4 h-0 border-t-2 border-dashed border-amber-600 dark:border-amber-400 inline-block" />
                      <Tex math="r(t)" />
                    </span>
                  )}
                  {showStepSpecs && signal === 'step' && hasStepMetrics && (
                    <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="text-violet-600 dark:text-violet-400">● <Tex math="t_d" /></span>
                      <span className="text-teal-600 dark:text-teal-400">● <Tex math="t_r" /></span>
                      <span className="text-emerald-600 dark:text-emerald-400">● <Tex math="t_s" /></span>
                    </span>
                  )}
                </div>
              </div>

              <div className="relative flex-1 min-h-0 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                <svg
                  viewBox={`0 0 ${TW} ${TH}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="w-full h-full block select-none cursor-crosshair"
                  onMouseMove={handleTimeHover}
                  onMouseLeave={() => setHoverT(null)}
                  role="img"
                  aria-label="1st-order time response chart fullscreen"
                >
                  <defs>
                    <clipPath id="fo-fs-time-clip">
                      <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#fo-fs-time-clip)">
                    {txTicks.map((t) => (
                      <line key={`tx-${t}`} x1={tToX(t)} y1={TPAD.top} x2={tToX(t)} y2={TPAD.top + TPLOT_H} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                    ))}
                    {tyTicks.map((y) => (
                      <line key={`ty-${y}`} x1={TPAD.left} y1={tToY(y)} x2={TPAD.left + TPLOT_W} y2={tToY(y)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                    ))}
                    {tToY(0) >= TPAD.top && tToY(0) <= TPAD.top + TPLOT_H && (
                      <line x1={TPAD.left} y1={tToY(0)} x2={TPAD.left + TPLOT_W} y2={tToY(0)} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.25} />
                    )}
                    {hasStepMetrics && signal === 'step' && (
                      <rect
                        x={TPAD.left}
                        y={Math.min(tToY(K * (1 + settlingTolFrac)), tToY(K * (1 - settlingTolFrac)))}
                        width={TPLOT_W}
                        height={Math.max(1, Math.abs(tToY(K * (1 - settlingTolFrac)) - tToY(K * (1 + settlingTolFrac))))}
                        className="fill-emerald-500/12 dark:fill-emerald-400/12"
                      />
                    )}
                    {hasStepMetrics && signal === 'step' && showStepSpecs && (!showRef || Math.abs(K - 1) > 1e-6) && (
                      <line x1={TPAD.left} y1={tToY(K)} x2={TPAD.left + TPLOT_W} y2={tToY(K)} strokeDasharray="4 4" className="stroke-slate-400/70 dark:stroke-slate-500/70" strokeWidth={1} />
                    )}
                    {showRef && signal === 'impulse' && (
                      <g>
                        <line x1={tToX(0) + 1} y1={tToY(0)} x2={tToX(0) + 1} y2={TPAD.top + 12} strokeDasharray="3 2" className="stroke-amber-600 dark:stroke-amber-400" strokeWidth={2} />
                        <polygon points={`${tToX(0) + 1},${TPAD.top + 6} ${tToX(0) - 3},${TPAD.top + 14} ${tToX(0) + 5},${TPAD.top + 14}`} className="fill-amber-600 dark:fill-amber-400" />
                      </g>
                    )}
                    {rPath && (
                      <path d={rPath} fill="none" strokeDasharray="6 4" className="stroke-amber-600/80 dark:stroke-amber-400/80" strokeWidth={1.75} />
                    )}
                    <path d={yPath} fill="none" className="stroke-sky-600 dark:stroke-sky-400" strokeWidth={2.25} strokeLinejoin="round" />

                    {/* Step Transient Parameter Overlays (td, tr, ts, Mp=0) */}
                    {showStepSpecs && signal === 'step' && hasStepMetrics && (
                      <g>
                        {t10 !== null && t90 !== null && riseTime !== null && t90 <= tBounds.tMax && (() => {
                          const x10 = tToX(t10);
                          const x90 = tToX(t90);
                          const y10 = tToY(0.1 * K);
                          const y90 = tToY(0.9 * K);
                          const putRight = x90 + 6 <= TPAD.left + TPLOT_W - 68;
                          const labelX = putRight ? x90 + 6 : x10 - 6;
                          const labelY = Math.max(TPAD.top + 12, Math.min(TPAD.top + TPLOT_H - 6, y10 + 3));
                          return (
                            <g>
                              <line x1={x90} y1={y90} x2={x90} y2={y10} strokeDasharray="3 2" className="stroke-teal-600/75 dark:stroke-teal-400/75" strokeWidth={1.25} />
                              <line x1={x10} y1={y10} x2={x90} y2={y10} className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={1.5} />
                              <line x1={x10} y1={y10 - 4} x2={x10} y2={y10 + 4} className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={1.5} />
                              <line x1={x90} y1={y10 - 4} x2={x90} y2={y10 + 4} className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={1.5} />
                              <circle cx={x10} cy={y10} r={3} className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-950" strokeWidth={1} />
                              <circle cx={x90} cy={y90} r={3} className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-950" strokeWidth={1} />
                              <foreignObject x={putRight ? labelX : labelX - 110} y={labelY - 12} width={110} height={18} className="pointer-events-none overflow-visible">
                                <div className={`text-[10px] leading-none whitespace-nowrap text-teal-700 dark:text-teal-300 ${putRight ? 'text-left' : 'text-right'}`}>
                                  <Tex math={`t_r = ${fmt(riseTime, 2)}\\,\\text{s}`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}

                        {delayTime !== null && delayTime <= tBounds.tMax && (() => {
                          const xTd = tToX(delayTime);
                          const yTd = tToY(0.5 * K);
                          const yBase = Math.max(TPAD.top, Math.min(TPAD.top + TPLOT_H, tToY(0)));
                          const putLeft = xTd - TPAD.left > 65;
                          const labelX = putLeft ? xTd - 7 : xTd + 7;
                          const labelY = Math.max(TPAD.top + 12, Math.min(TPAD.top + TPLOT_H - 6, yTd - 2));
                          return (
                            <g>
                              <line x1={xTd} y1={yBase} x2={xTd} y2={yTd} strokeDasharray="3 2" className="stroke-violet-600/75 dark:stroke-violet-400/75" strokeWidth={1.25} />
                              <circle cx={xTd} cy={yTd} r={3.5} className="fill-violet-600 dark:fill-violet-400 stroke-white dark:stroke-slate-950" strokeWidth={1.25} />
                              <foreignObject x={putLeft ? labelX - 110 : labelX} y={labelY - 12} width={110} height={18} className="pointer-events-none overflow-visible">
                                <div className={`text-[10px] leading-none whitespace-nowrap text-violet-700 dark:text-violet-300 ${putLeft ? 'text-right' : 'text-left'}`}>
                                  <Tex math={`t_d = ${fmt(delayTime, 2)}\\,\\text{s}`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}

                        {settlingTime !== null && settlingY !== null && settlingTime <= tBounds.tMax && (() => {
                          const xTs = tToX(settlingTime);
                          const yTs = tToY(settlingY);
                          const yBase = Math.max(TPAD.top, Math.min(TPAD.top + TPLOT_H, tToY(0)));
                          const putRight = xTs + 70 <= TPAD.left + TPLOT_W;
                          const labelX = putRight ? xTs + 6 : xTs - 6;
                          const labelY = Math.max(TPAD.top + 14, Math.min(TPAD.top + TPLOT_H - 8, tToY(0.72 * K)));
                          return (
                            <g>
                              <line x1={xTs} y1={yBase} x2={xTs} y2={yTs} strokeDasharray="3 2" className="stroke-emerald-600/80 dark:stroke-emerald-400/80" strokeWidth={1.35} />
                              <circle cx={xTs} cy={yTs} r={3.5} className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-950" strokeWidth={1.25} />
                              <foreignObject x={putRight ? labelX : labelX - 110} y={labelY - 12} width={110} height={18} className="pointer-events-none overflow-visible">
                                <div className={`text-[10px] leading-none whitespace-nowrap text-emerald-700 dark:text-emerald-300 ${putRight ? 'text-left' : 'text-right'}`}>
                                  <Tex math={`t_s = ${fmt(settlingTime, 2)}\\,\\text{s}`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}

                        <foreignObject
                          x={TPAD.left + TPLOT_W - 146}
                          y={Math.max(TPAD.top + 2, tToY(K * (K > 0 ? 1 + settlingTolFrac : 1 - settlingTolFrac)) - 17)}
                          width={140}
                          height={18}
                          className="pointer-events-none overflow-visible"
                        >
                          <div className="text-[10px] leading-none text-right whitespace-nowrap text-slate-500 dark:text-slate-400">
                            <Tex math="M_p = 0\% \cdot t_p = \text{—}" />
                          </div>
                        </foreignObject>
                      </g>
                    )}

                    {hovered && (
                      <g>
                        <line x1={tToX(hovered.t)} y1={TPAD.top} x2={tToX(hovered.t)} y2={TPAD.top + TPLOT_H} className="stroke-slate-500/70" strokeWidth={1} strokeDasharray="2 2" />
                        {showRef && signal !== 'impulse' && (
                          <circle cx={tToX(hovered.t)} cy={tToY(hovered.r)} r={3.5} className="fill-amber-600 dark:fill-amber-400" />
                        )}
                        <circle cx={tToX(hovered.t)} cy={tToY(hovered.y)} r={4} className="fill-sky-600 dark:fill-sky-400 stroke-white dark:stroke-slate-950" strokeWidth={1.5} />
                      </g>
                    )}
                  </g>
                  <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                  {txTicks.map((t) => (
                    <text key={`lx-${t}`} x={tToX(t)} y={TPAD.top + TPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                      {fmt(t, 2)}
                    </text>
                  ))}
                  {tyTicks.map((y) => (
                    <text key={`ly-${y}`} x={TPAD.left - 6} y={tToY(y) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                      {fmt(y, 2)}
                    </text>
                  ))}
                  <foreignObject x={TPAD.left + TPLOT_W / 2 - 60} y={TH - 20} width={120} height={18} className="pointer-events-none overflow-visible">
                    <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      Time <Tex math="t\ (\text{s})" />
                    </div>
                  </foreignObject>
                  <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                    Amplitude
                  </text>
                </svg>

                <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
                  {hovered ? (
                    <>
                      <Tex math={`t = ${fmtFixed(hovered.t, 2)}\\,\\text{s}`} />
                      <Tex math={`y = ${fmtFixed(hovered.y, 3)}`} className="text-sky-700 dark:text-sky-400" />
                      {showRef && signal !== 'impulse' && (
                        <>
                          <Tex math={`r = ${fmtFixed(hovered.r, 3)}`} className="text-amber-700 dark:text-amber-400" />
                          <Tex math={`e = ${fmtFixed(hovered.e, 3)}`} className="text-slate-500 dark:text-slate-400" />
                        </>
                      )}
                    </>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">
                      {simData.diverged ? 'Response unbounded — clipped' : 'Hover chart to probe values'}
                    </span>
                  )}
                </div>
              </div>

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                <span>
                  <Tex
                    math={`${
                      delayTime !== null ? `t_d = ${fmtFixed(delayTime, 2)}\\,\\text{s}` : 't_d = \\text{—}'
                    } \\cdot ${
                      riseTime !== null ? `t_r = ${fmtFixed(riseTime, 2)}\\,\\text{s}` : 't_r = \\text{—}'
                    } \\cdot t_p = \\text{—} \\cdot ${
                      percentOvershoot !== null ? 'M_p = 0.0\\%' : 'M_p = \\text{—}'
                    } \\cdot ${
                      settlingTime !== null
                        ? `t_s(${settlingBand.replace('%', '\\%')}) = ${fmtFixed(settlingTime, 2)}\\,\\text{s}`
                        : 't_s = \\text{—}'
                    }`}
                  />
                </span>
                <span>
                  <Tex math={`y_{ss} = ${steadyStateYTex} \\cdot e_{ss} = ${steadyStateETex}`} />
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Main Layout Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Window 1: Controls & Test Signals */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Parameters &amp; Test Inputs
            </h2>
            <button
              type="button"
              onClick={() => {
                setK(1);
                setTau(1.2);
                setSignal('step');
                setTSim(10);
                setShowRef(true);
                setShowStepSpecs(true);
                setSettlingBand('2%');
              }}
              title="Reset parameters"
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

            <div className="p-4 space-y-4">
              {/* DC Gain K */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fo-k" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    DC Gain <Tex math="K" />
                  </label>
                  <input
                    id="fo-k"
                    type="number"
                    step={0.1}
                    value={K}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setK(v);
                    }}
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                  />
                </div>
                <input
                  type="range"
                  min={-5}
                  max={10}
                  step={0.1}
                  value={Math.max(-5, Math.min(10, K))}
                  onChange={(e) => setK(parseFloat(e.target.value))}
                  aria-label="DC Gain K slider"
                  className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Time Constant tau */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fo-tau" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Time Constant <Tex math="\tau\ (\text{s})" />
                  </label>
                  <input
                    id="fo-tau"
                    type="number"
                    step={0.05}
                    value={tau}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setTau(v);
                    }}
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                  />
                </div>
                <input
                  type="range"
                  min={-5}
                  max={10}
                  step={0.05}
                  value={Math.max(-5, Math.min(10, tau))}
                  onChange={(e) => setTau(parseFloat(e.target.value))}
                  aria-label="Time constant tau slider"
                  className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Direct Pole s1 input synced with tau */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fo-pole" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pole <Tex math="s_1 = -1/\tau\ (\text{rad/s})" />
                  </label>
                  <input
                    id="fo-pole"
                    type="number"
                    step={0.1}
                    value={Number(poleRe.toFixed(3))}
                    onChange={(e) => {
                      const p = parseFloat(e.target.value);
                      if (!Number.isNaN(p) && Math.abs(p) >= 0.02) {
                        setTau(Number((-1 / p).toFixed(4)));
                      }
                    }}
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isStable ? 'LHP Stable · ' : 'RHP Unstable · '}
                  <Tex math={`\\sigma = ${isStable ? fmt(poleRe, 3) : `+${fmt(poleRe, 3)}`}`} />
                </p>
              </div>
            </div>

            {/* Standard Test Inputs */}
            <div className="p-4 space-y-4">
              <div className="space-y-2">
                <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Standard Test Input
                </h3>
                <div className="grid grid-cols-2 gap-1.5">
                  {SIGNALS.map((sig) => {
                    const active = signal === sig.id;
                    return (
                      <button
                        key={sig.id}
                        type="button"
                        onClick={() => setSignal(sig.id)}
                        className={`px-2.5 py-2 text-left rounded border transition-colors ${
                          active
                            ? 'border-sky-600 dark:border-sky-400 bg-sky-50/70 dark:bg-sky-500/10 text-sky-900 dark:text-sky-200'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="text-xs font-semibold">{sig.label}</div>
                        <div className="text-[11px] opacity-85">
                          <Tex math={sig.exprTex} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fo-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Time Window <Tex math="T_{\text{sim}}\ (\text{s})" />
                  </label>
                  <input
                    id="fo-tsim"
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={tSim}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setTSim(Math.max(0.5, Math.min(60, v)));
                    }}
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={40}
                  step={0.5}
                  value={Math.max(1, Math.min(40, tSim))}
                  onChange={(e) => setTSim(parseFloat(e.target.value))}
                  aria-label="Time window slider"
                  className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Settling Criterion (<Tex math="t_s" />)
                  </span>
                  <div className="flex items-center gap-0.5 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                    {(['2%', '5%'] as const).map((band) => (
                      <button
                        key={band}
                        type="button"
                        onClick={() => setSettlingBand(band)}
                        className={`px-2 py-0.5 text-xs rounded transition-colors ${
                          settlingBand === band
                            ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Tex math={`\\pm ${band.replace('%', '\\%')}`} />
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Plot Reference Input <Tex math="r(t)" />
                  </span>
                  <input
                    type="checkbox"
                    checked={showRef}
                    onChange={(e) => setShowRef(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Show <Tex math="t_d,\, t_r,\, t_p,\, M_p,\, t_s" /> on Plot
                  </span>
                  <input
                    type="checkbox"
                    checked={showStepSpecs}
                    onChange={(e) => setShowStepSpecs(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </aside>

        {/* Right Stage */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          {/* Top Plots Row */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Window 2: Complex s-Plane */}
            <section className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complex <Tex math="s" />-Plane Pole Map
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))}
                    aria-label="Zoom in s-plane"
                    className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSZoom((z) => Math.max(0.35, Number((z / 1.25).toFixed(2))))}
                    aria-label="Zoom out s-plane"
                    className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSZoom(1)}
                    aria-label="Reset s-plane zoom"
                    className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative flex-1 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                <svg
                  viewBox={`0 0 ${SW} ${SH}`}
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="1st-order s-plane plot"
                >
                        <defs>
                          <clipPath id="fo-splane-clip">
                            <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} />
                          </clipPath>
                        </defs>
                        <g clipPath="url(#fo-splane-clip)">
                          {sClampedZeroX > SPAD.left && (
                            <rect
                              x={SPAD.left}
                              y={SPAD.top}
                              width={sClampedZeroX - SPAD.left}
                              height={SPLOT_H}
                              className="fill-sky-500/[0.04] dark:fill-sky-400/[0.05]"
                            />
                          )}
                          {sClampedZeroX < SPAD.left + SPLOT_W && (
                            <rect
                              x={sClampedZeroX}
                              y={SPAD.top}
                              width={SPAD.left + SPLOT_W - sClampedZeroX}
                              height={SPLOT_H}
                              className="fill-rose-500/[0.06] dark:fill-rose-500/[0.08]"
                            />
                          )}
                          {sxTicks.map((t) => (
                            <line key={`gx-${t}`} x1={sToX(t)} y1={SPAD.top} x2={sToX(t)} y2={SPAD.top + SPLOT_H} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                          ))}
                          {syTicks.map((t) => (
                            <line key={`gy-${t}`} x1={SPAD.left} y1={sToY(t)} x2={SPAD.left + SPLOT_W} y2={sToY(t)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                          ))}
                          <line x1={SPAD.left} y1={sOriginY} x2={SPAD.left + SPLOT_W} y2={sOriginY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.5} />
                          {sOriginX >= SPAD.left && sOriginX <= SPAD.left + SPLOT_W && (
                            <line x1={sOriginX} y1={SPAD.top} x2={sOriginX} y2={SPAD.top + SPLOT_H} className="stroke-slate-500" strokeWidth={1.75} />
                          )}
                          {sClampedZeroX - SPAD.left > 75 && (
                            <text x={SPAD.left + 8} y={SPAD.top + 14} className="fill-sky-700/80 dark:fill-sky-300/80 font-mono text-[10px]">
                              LHP · Stable
                            </text>
                          )}
                          {SPAD.left + SPLOT_W - sClampedZeroX > 85 && (
                            <text x={SPAD.left + SPLOT_W - 8} y={SPAD.top + 14} textAnchor="end" className="fill-rose-700/80 dark:fill-rose-300/80 font-mono text-[10px]">
                              RHP · Unstable
                            </text>
                          )}
                          <g
                            className="cursor-pointer"
                            onMouseEnter={() => setPoleHovered(true)}
                            onMouseLeave={() => setPoleHovered(false)}
                          >
                            <circle cx={sToX(poleRe)} cy={sOriginY} r={12} fill="transparent" />
                            {poleHovered && (
                              <circle cx={sToX(poleRe)} cy={sOriginY} r={10} className="fill-sky-500/10 stroke-sky-500/40" strokeWidth={1} />
                            )}
                            <line
                              x1={sToX(poleRe) - 6}
                              y1={sOriginY - 6}
                              x2={sToX(poleRe) + 6}
                              y2={sOriginY + 6}
                              className={isStable ? 'stroke-sky-600 dark:stroke-sky-400' : 'stroke-rose-600 dark:stroke-rose-400'}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                            />
                            <line
                              x1={sToX(poleRe) - 6}
                              y1={sOriginY + 6}
                              x2={sToX(poleRe) + 6}
                              y2={sOriginY - 6}
                              className={isStable ? 'stroke-sky-600 dark:stroke-sky-400' : 'stroke-rose-600 dark:stroke-rose-400'}
                              strokeWidth={2.5}
                              strokeLinecap="round"
                            />
                          </g>
                        </g>
                        <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                        {sxTicks.map((t) => (
                          <text key={`lx-${t}`} x={sToX(t)} y={SPAD.top + SPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                            {fmt(t, 1)}
                          </text>
                        ))}
                        {syTicks.map((t) => (
                          <text key={`ly-${t}`} x={SPAD.left - 6} y={sToY(t) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                            {t === 0 ? '0' : `${fmt(t, 1)}j`}
                          </text>
                        ))}
                        <foreignObject x={SPAD.left + SPLOT_W / 2 - 90} y={SH - 20} width={180} height={18} className="pointer-events-none overflow-visible">
                          <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            <Tex math="\operatorname{Re}(s) - \sigma\ (\text{rad/s})" />
                          </div>
                        </foreignObject>
                        <g transform={`translate(14, ${SPAD.top + SPLOT_H / 2}) rotate(-90)`}>
                          <foreignObject x={-65} y={-8} width={130} height={16} className="pointer-events-none overflow-visible">
                            <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                              <Tex math="\operatorname{Im}(s) - j\omega" />
                            </div>
                          </foreignObject>
                        </g>
                      </svg>

                      {poleHovered && (
                        <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs text-slate-800 dark:text-slate-100 shadow-sm">
                          <Tex math={`s_1 = ${fmtFixed(poleRe, 3)} + j0.000`} />
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Exact Pole:</span>
                      <span className={`${isStable ? 'text-sky-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        <Tex math={`s_1 = ${fmtFixed(poleRe, 4)} + j0.0000\\ \\text{rad/s}`} />
                      </span>
                    </div>
                  </section>

                {/* Window 3: Time-Domain Response */}
                <section className="xl:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Time-Domain Response <Tex math="y(t)" />
                    </h2>
                    <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 shrink-0 flex-wrap justify-end">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 h-0.5 bg-sky-600 dark:bg-sky-400 inline-block" />
                        <Tex math="y(t)" />
                      </span>
                      {showRef && (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 h-0 border-t-2 border-dashed border-amber-600 dark:border-amber-400 inline-block" />
                          <Tex math="r(t)" />
                        </span>
                      )}
                      {showStepSpecs && signal === 'step' && hasStepMetrics && (
                        <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="text-violet-600 dark:text-violet-400">● <Tex math="t_d" /></span>
                          <span className="text-teal-600 dark:text-teal-400">● <Tex math="t_r" /></span>
                          <span className="text-emerald-600 dark:text-emerald-400">● <Tex math="t_s" /></span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="relative flex-1 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                    <svg
                      viewBox={`0 0 ${TW} ${TH}`}
                      className="w-full h-auto block select-none cursor-crosshair"
                      onMouseMove={handleTimeHover}
                      onMouseLeave={() => setHoverT(null)}
                      role="img"
                      aria-label="1st-order time response chart"
                    >
                        <defs>
                          <clipPath id="fo-time-clip">
                            <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} />
                          </clipPath>
                        </defs>
                        <g clipPath="url(#fo-time-clip)">
                          {txTicks.map((t) => (
                            <line key={`tx-${t}`} x1={tToX(t)} y1={TPAD.top} x2={tToX(t)} y2={TPAD.top + TPLOT_H} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                          ))}
                          {tyTicks.map((y) => (
                            <line key={`ty-${y}`} x1={TPAD.left} y1={tToY(y)} x2={TPAD.left + TPLOT_W} y2={tToY(y)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                          ))}
                          {tToY(0) >= TPAD.top && tToY(0) <= TPAD.top + TPLOT_H && (
                            <line x1={TPAD.left} y1={tToY(0)} x2={TPAD.left + TPLOT_W} y2={tToY(0)} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.25} />
                          )}
                          {hasStepMetrics && signal === 'step' && (
                            <rect
                              x={TPAD.left}
                              y={Math.min(tToY(K * (1 + settlingTolFrac)), tToY(K * (1 - settlingTolFrac)))}
                              width={TPLOT_W}
                              height={Math.max(1, Math.abs(tToY(K * (1 - settlingTolFrac)) - tToY(K * (1 + settlingTolFrac))))}
                              className="fill-emerald-500/12 dark:fill-emerald-400/12"
                            />
                          )}
                          {hasStepMetrics && signal === 'step' && showStepSpecs && (!showRef || Math.abs(K - 1) > 1e-6) && (
                            <line x1={TPAD.left} y1={tToY(K)} x2={TPAD.left + TPLOT_W} y2={tToY(K)} strokeDasharray="4 4" className="stroke-slate-400/70 dark:stroke-slate-500/70" strokeWidth={1} />
                          )}
                          {showRef && signal === 'impulse' && (
                            <g>
                              <line x1={tToX(0) + 1} y1={tToY(0)} x2={tToX(0) + 1} y2={TPAD.top + 12} strokeDasharray="3 2" className="stroke-amber-600 dark:stroke-amber-400" strokeWidth={2} />
                              <polygon points={`${tToX(0) + 1},${TPAD.top + 6} ${tToX(0) - 3},${TPAD.top + 14} ${tToX(0) + 5},${TPAD.top + 14}`} className="fill-amber-600 dark:fill-amber-400" />
                            </g>
                          )}
                          {rPath && (
                            <path d={rPath} fill="none" strokeDasharray="6 4" className="stroke-amber-600/80 dark:stroke-amber-400/80" strokeWidth={1.75} />
                          )}
                          <path d={yPath} fill="none" className="stroke-sky-600 dark:stroke-sky-400" strokeWidth={2.25} strokeLinejoin="round" />

                          {/* Step Transient Parameter Overlays (td, tr, ts, Mp=0) */}
                          {showStepSpecs && signal === 'step' && hasStepMetrics && (
                            <g>
                              {t10 !== null && t90 !== null && riseTime !== null && t90 <= tBounds.tMax && (() => {
                                const x10 = tToX(t10);
                                const x90 = tToX(t90);
                                const y10 = tToY(0.1 * K);
                                const y90 = tToY(0.9 * K);
                                const putRight = x90 + 6 <= TPAD.left + TPLOT_W - 68;
                                const labelX = putRight ? x90 + 6 : x10 - 6;
                                const labelY = Math.max(TPAD.top + 12, Math.min(TPAD.top + TPLOT_H - 6, y10 + 3));
                                return (
                                  <g>
                                    <line x1={x90} y1={y90} x2={x90} y2={y10} strokeDasharray="3 2" className="stroke-teal-600/75 dark:stroke-teal-400/75" strokeWidth={1.25} />
                                    <line x1={x10} y1={y10} x2={x90} y2={y10} className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={1.5} />
                                    <line x1={x10} y1={y10 - 4} x2={x10} y2={y10 + 4} className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={1.5} />
                                    <line x1={x90} y1={y10 - 4} x2={x90} y2={y10 + 4} className="stroke-teal-600 dark:stroke-teal-400" strokeWidth={1.5} />
                                    <circle cx={x10} cy={y10} r={3} className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-950" strokeWidth={1} />
                                    <circle cx={x90} cy={y90} r={3} className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-950" strokeWidth={1} />
                                    <foreignObject x={putRight ? labelX : labelX - 110} y={labelY - 12} width={110} height={18} className="pointer-events-none overflow-visible">
                                      <div className={`text-[10px] leading-none whitespace-nowrap text-teal-700 dark:text-teal-300 ${putRight ? 'text-left' : 'text-right'}`}>
                                        <Tex math={`t_r = ${fmt(riseTime, 2)}\\,\\text{s}`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}

                              {delayTime !== null && delayTime <= tBounds.tMax && (() => {
                                const xTd = tToX(delayTime);
                                const yTd = tToY(0.5 * K);
                                const yBase = Math.max(TPAD.top, Math.min(TPAD.top + TPLOT_H, tToY(0)));
                                const putLeft = xTd - TPAD.left > 65;
                                const labelX = putLeft ? xTd - 7 : xTd + 7;
                                const labelY = Math.max(TPAD.top + 12, Math.min(TPAD.top + TPLOT_H - 6, yTd - 2));
                                return (
                                  <g>
                                    <line x1={xTd} y1={yBase} x2={xTd} y2={yTd} strokeDasharray="3 2" className="stroke-violet-600/75 dark:stroke-violet-400/75" strokeWidth={1.25} />
                                    <circle cx={xTd} cy={yTd} r={3.5} className="fill-violet-600 dark:fill-violet-400 stroke-white dark:stroke-slate-950" strokeWidth={1.25} />
                                    <foreignObject x={putLeft ? labelX - 110 : labelX} y={labelY - 12} width={110} height={18} className="pointer-events-none overflow-visible">
                                      <div className={`text-[10px] leading-none whitespace-nowrap text-violet-700 dark:text-violet-300 ${putLeft ? 'text-right' : 'text-left'}`}>
                                        <Tex math={`t_d = ${fmt(delayTime, 2)}\\,\\text{s}`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}

                              {settlingTime !== null && settlingY !== null && settlingTime <= tBounds.tMax && (() => {
                                const xTs = tToX(settlingTime);
                                const yTs = tToY(settlingY);
                                const yBase = Math.max(TPAD.top, Math.min(TPAD.top + TPLOT_H, tToY(0)));
                                const putRight = xTs + 70 <= TPAD.left + TPLOT_W;
                                const labelX = putRight ? xTs + 6 : xTs - 6;
                                const labelY = Math.max(TPAD.top + 14, Math.min(TPAD.top + TPLOT_H - 8, tToY(0.72 * K)));
                                return (
                                  <g>
                                    <line x1={xTs} y1={yBase} x2={xTs} y2={yTs} strokeDasharray="3 2" className="stroke-emerald-600/80 dark:stroke-emerald-400/80" strokeWidth={1.35} />
                                    <circle cx={xTs} cy={yTs} r={3.5} className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-950" strokeWidth={1.25} />
                                    <foreignObject x={putRight ? labelX : labelX - 110} y={labelY - 12} width={110} height={18} className="pointer-events-none overflow-visible">
                                      <div className={`text-[10px] leading-none whitespace-nowrap text-emerald-700 dark:text-emerald-300 ${putRight ? 'text-left' : 'text-right'}`}>
                                        <Tex math={`t_s = ${fmt(settlingTime, 2)}\\,\\text{s}`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}

                              <foreignObject
                                x={TPAD.left + TPLOT_W - 146}
                                y={Math.max(TPAD.top + 2, tToY(K * (K > 0 ? 1 + settlingTolFrac : 1 - settlingTolFrac)) - 17)}
                                width={140}
                                height={18}
                                className="pointer-events-none overflow-visible"
                              >
                                <div className="text-[10px] leading-none text-right whitespace-nowrap text-slate-500 dark:text-slate-400">
                                  <Tex math="M_p = 0\% \cdot t_p = \text{—}" />
                                </div>
                              </foreignObject>
                            </g>
                          )}

                          {hovered && (
                            <g>
                              <line x1={tToX(hovered.t)} y1={TPAD.top} x2={tToX(hovered.t)} y2={TPAD.top + TPLOT_H} className="stroke-slate-500/70" strokeWidth={1} strokeDasharray="2 2" />
                              {showRef && signal !== 'impulse' && (
                                <circle cx={tToX(hovered.t)} cy={tToY(hovered.r)} r={3.5} className="fill-amber-600 dark:fill-amber-400" />
                              )}
                              <circle cx={tToX(hovered.t)} cy={tToY(hovered.y)} r={4} className="fill-sky-600 dark:fill-sky-400 stroke-white dark:stroke-slate-950" strokeWidth={1.5} />
                            </g>
                          )}
                        </g>
                        <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                        {txTicks.map((t) => (
                          <text key={`lx-${t}`} x={tToX(t)} y={TPAD.top + TPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                            {fmt(t, 2)}
                          </text>
                        ))}
                        {tyTicks.map((y) => (
                          <text key={`ly-${y}`} x={TPAD.left - 6} y={tToY(y) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">
                            {fmt(y, 2)}
                          </text>
                        ))}
                        <foreignObject x={TPAD.left + TPLOT_W / 2 - 60} y={TH - 20} width={120} height={18} className="pointer-events-none overflow-visible">
                          <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            Time <Tex math="t\ (\text{s})" />
                          </div>
                        </foreignObject>
                        <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                          Amplitude
                        </text>
                      </svg>

                      <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
                        {hovered ? (
                          <>
                            <Tex math={`t = ${fmtFixed(hovered.t, 2)}\\,\\text{s}`} />
                            <Tex math={`y = ${fmtFixed(hovered.y, 3)}`} className="text-sky-700 dark:text-sky-400" />
                            {showRef && signal !== 'impulse' && (
                              <>
                                <Tex math={`r = ${fmtFixed(hovered.r, 3)}`} className="text-amber-700 dark:text-amber-400" />
                                <Tex math={`e = ${fmtFixed(hovered.e, 3)}`} className="text-slate-500 dark:text-slate-400" />
                              </>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            {simData.diverged ? 'Response unbounded — clipped' : 'Hover chart to probe values'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {signal === 'step' && hasStepMetrics ? (
                          <>
                            Shaded band indicates <Tex math={`\\pm ${settlingBand.replace('%', '\\%')}`} /> steady-state tolerance
                          </>
                        ) : (
                          'Closed-form 1st-order LTI evaluation'
                        )}
                      </span>
                      {hasStepMetrics && (
                        <span className="text-slate-600 dark:text-slate-300">
                          <Tex
                            math={`t_d = ${fmtFixed(delayTime ?? 0, 2)}\\,\\text{s} \\cdot t_r = ${fmtFixed(riseTime ?? 0, 2)}\\,\\text{s} \\cdot t_p = \\text{—} \\cdot M_p = 0\\%`}
                          />{' '}
                          ·{' '}
                          <span className="text-emerald-700 dark:text-emerald-400">
                            <Tex math={`t_s(${settlingBand.replace('%', '\\%')}) = ${fmtFixed(settlingTime ?? 0, 2)}\\,\\text{s}`} />
                          </span>
                        </span>
                      )}
                    </div>
                  </section>
              </div>

            {/* Physical Analogous System: Liquid Storage Tank */}
            <FirstOrderPhysicalTank
              K={K}
              safeTau={safeTau}
              signal={signal}
              tSim={tSim}
              simState={simState}
              playbackT={playbackT}
              hoverT={hoverT}
              isStable={isStable}
            />

            {/* Window 4: Metrics & Analytical Connection */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
              <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Analytical Connection &amp; Metrics
                </h2>
              </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200 dark:bg-slate-800">
                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Stability</div>
                    <div className={`mt-1 text-sm font-semibold ${isStable ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                      {isStable ? '● Stable (LHP)' : '✖ Unstable (RHP)'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Real pole · No oscillation
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Delay Time <Tex math="t_d\ (50\%)" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {delayTime !== null ? <Tex math={`${fmtFixed(delayTime, 3)}\\ \\text{s}`} /> : <Tex math="\text{—}" />}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Tex math="\tau\ln 2 \approx 0.693\tau" />
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Rise Time <Tex math="t_r\ (10\text{--}90\%)" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {riseTime !== null ? <Tex math={`${fmtFixed(riseTime, 3)}\\ \\text{s}`} /> : <Tex math="\text{—}" />}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Tex math="\tau\ln 9 \approx 2.197\tau" />
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Peak Time <Tex math="t_p" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      <Tex math="\text{—}" />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      Monotonic · no peak
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Max Overshoot <Tex math="M_p" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {isStable ? <Tex math="0.00\%" /> : <Tex math="\text{—}" />}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      1st-order LHP is monotonic
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Settling Time <Tex math={`t_s\\ (${settlingBand.replace('%', '\\%')})`} />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {settlingTime !== null ? <Tex math={`${fmtFixed(settlingTime, 3)}\\ \\text{s}`} /> : <Tex math="\text{—}" />}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Tex math={settlingBand === '2%' ? '-\\tau\\ln(0.02) \\approx 3.912\\tau' : '-\\tau\\ln(0.05) \\approx 2.996\\tau'} />
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Peak / Final Behavior</div>
                    <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {peakOrFinalBehavior}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Tex math={`|s_1| = ${fmt(distFromJw, 3)}\\,\\text{rad/s}`} />
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Steady-State <Tex math="y_{ss}\ /\ e_{ss}" />
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      <Tex math={`y_{ss} = ${steadyStateYTex}`} />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      <Tex math={`e_{ss} = ${steadyStateETex}`} /> · {steadyNote}
                    </div>
                  </div>
                </div>

                <div className="p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                  <div className="lg:col-span-4">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Pole-Response Analytical Insight
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {insightHeadline}
                    </p>
                  </div>
                  <ul className="lg:col-span-8 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {insightBullets.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="font-mono text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
          </div>
      </div>

      <FirstOrderDocsModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
    </div>
  );
};
