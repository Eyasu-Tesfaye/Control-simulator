import React, { useEffect, useMemo, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

type TestSignal = 'impulse' | 'step' | 'ramp' | 'parabolic';
type WindowSlotId = 'all' | 'controls' | 'splane' | 'time' | 'metrics';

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

const PRESETS: FirstOrderPreset[] = [
  { id: 'fast', label: 'Fast LHP', K: 1, tau: 0.4 },
  { id: 'nominal', label: 'Nominal LHP', K: 1, tau: 1.2 },
  { id: 'slow', label: 'Slow LHP', K: 1, tau: 3.5 },
  { id: 'unstable', label: 'Unstable (RHP)', K: 1, tau: -1.5 },
];

const SIGNALS: { id: TestSignal; label: string; expr: string; laplace: string }[] = [
  { id: 'impulse', label: 'Impulse', expr: 'δ(t)', laplace: 'R(s) = 1' },
  { id: 'step', label: 'Step', expr: 'u(t)', laplace: 'R(s) = 1/s' },
  { id: 'ramp', label: 'Ramp', expr: 't·u(t)', laplace: 'R(s) = 1/s²' },
  { id: 'parabolic', label: 'Parabolic', expr: '½t²·u(t)', laplace: 'R(s) = 1/s³' },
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

export const FirstOrderModule: React.FC = () => {
  const [K, setK] = useState<number>(1);
  const [tau, setTau] = useState<number>(1.2);
  const [signal, setSignal] = useState<TestSignal>('step');
  const [tSim, setTSim] = useState<number>(10);
  const [showRef, setShowRef] = useState<boolean>(true);
  const [sZoom, setSZoom] = useState<number>(1);
  const [poleHovered, setPoleHovered] = useState<boolean>(false);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [fullscreenWindow, setFullscreenWindow] = useState<WindowSlotId | null>(null);

  const toggleFullscreen = (id: WindowSlotId) => {
    setFullscreenWindow((prev) => (prev === id ? null : id));
  };

  useEffect(() => {
    if (fullscreenWindow === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenWindow(null);
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    if (fullscreenWindow === 'all') {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [fullscreenWindow]);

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

  // Analytical 1st-order metrics
  const riseTime = isStable && signal === 'step' && Math.abs(K) > 1e-6 ? safeTau * Math.log(9) : null;
  const settlingTime = isStable && signal === 'step' && Math.abs(K) > 1e-6 ? -safeTau * Math.log(0.02) : null;

  let peakOrFinalBehavior = '';
  let steadyStateY = '—';
  let steadyStateE = '—';
  let steadyNote = '';

  if (!isStable) {
    peakOrFinalBehavior = 'Unbounded exponential growth';
    steadyStateY = '∞ (Unbounded)';
    steadyStateE = '∞ (Unbounded)';
    steadyNote = 'RHP pole diverges';
  } else if (signal === 'impulse') {
    peakOrFinalBehavior = `Peak at t=0⁺: ${fmtFixed(K / safeTau, 3)}`;
    steadyStateY = '0.000';
    steadyStateE = '0.000';
    steadyNote = 'Decays from K/τ to 0';
  } else if (signal === 'step') {
    peakOrFinalBehavior = `Monotonic approach to ${fmtFixed(K, 3)}`;
    steadyStateY = fmtFixed(K, 3);
    steadyStateE = fmtFixed(1 - K, 3);
    steadyNote = Math.abs(1 - K) < 1e-6 ? 'Zero step error' : `Gain offset (K = ${fmt(K, 2)})`;
  } else if (signal === 'ramp') {
    if (Math.abs(K - 1) < 1e-6) {
      peakOrFinalBehavior = `Tracks ramp with lag ${fmt(safeTau, 2)} s`;
      steadyStateY = 'Tracks t − τ';
      steadyStateE = fmtFixed(safeTau, 3);
      steadyNote = `Finite lag e_ss = τ = ${fmt(safeTau, 2)} s`;
    } else {
      peakOrFinalBehavior = `Diverges with slope ${fmt(K, 2)}`;
      steadyStateY = `Slope ${fmt(K, 2)}t`;
      steadyStateE = '∞ (Diverges)';
      steadyNote = 'Ramp error grows when K ≠ 1';
    }
  } else {
    peakOrFinalBehavior = `Parabolic scale K = ${fmt(K, 2)}`;
    steadyStateY = `½(${fmt(K, 2)})t²`;
    steadyStateE = '∞ (Type 0)';
    steadyNote = 'Type 0 plant cannot track t²';
  }

  // Dynamic Analytical Connection
  const insightBullets: string[] = [];
  let insightHeadline = '';
  const distFromJw = Math.abs(poleRe);

  if (!isStable) {
    insightHeadline = `Right-half plane pole at s₁ = +${fmt(poleRe, 3)} drives an unstable exp(+${fmt(poleRe, 3)}t) growth.`;
    insightBullets.push(`Because τ = ${fmt(safeTau, 2)} s < 0, the pole sits in the RHP at distance ${fmt(distFromJw, 3)} rad/s from the jω-axis.`);
    insightBullets.push('In the RHP, the natural mode e^(−t/τ) = e^(+|s₁|t) amplifies rather than decays across Impulse, Step, Ramp, and Parabolic inputs.');
  } else {
    insightHeadline = `Single negative real pole at s₁ = ${fmt(poleRe, 3)} gives a non-oscillatory response with 0% overshoot.`;
    insightBullets.push(`Distance from the jω-axis is |s₁| = 1/τ = ${fmt(distFromJw, 3)} rad/s; moving the pole farther left shrinks τ and speeds up decay.`);
    if (signal === 'impulse') {
      insightBullets.push(`Impulse jumps immediately to y(0⁺) = K/τ = ${fmtFixed(K / safeTau, 3)} and decays exponentially via e^(−t/τ) with zero steady-state residual.`);
    } else if (signal === 'step') {
      insightBullets.push(`Step reaches 63.2% of K at t = τ (${fmt(safeTau, 2)} s), transitions 10–90% in tᵣ = τ·ln(9) ≈ ${fmtFixed(riseTime ?? 0, 2)} s, and settles within ±2% at tₛ ≈ ${fmtFixed(settlingTime ?? 0, 2)} s.`);
    } else if (signal === 'ramp') {
      insightBullets.push(`With K = 1, the output settles into a steady parallel trajectory lagging behind r(t) = t by exactly e_ss = τ = ${fmt(safeTau, 2)} s.`);
    } else {
      insightBullets.push('Because a 1st-order Type 0 transfer function lacks a free integrator (1/s), parabolic tracking error grows unboundedly over time.');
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

  const yPath = useMemo(
    () =>
      simData.points
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${tToX(pt.t).toFixed(2)} ${tToY(pt.y).toFixed(2)}`)
        .join(' '),
    [simData.points, tBounds]
  );

  const rPath = useMemo(() => {
    if (!showRef || signal === 'impulse') return '';
    return simData.points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${tToX(pt.t).toFixed(2)} ${tToY(pt.r).toFixed(2)}`)
      .join(' ');
  }, [simData.points, showRef, signal, tBounds]);

  const handleTimeHover = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * TW;
    const tHover = tBounds.tMin + ((relX - TPAD.left) / TPLOT_W) * (tBounds.tMax - tBounds.tMin);
    if (tHover < 0 || tHover > tBounds.tMax) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.round((tHover / tBounds.tMax) * (simData.points.length - 1));
    setHoverIdx(Math.max(0, Math.min(simData.points.length - 1, idx)));
  };

  const hovered = hoverIdx !== null ? simData.points[hoverIdx] : null;
  const tauLabel = Math.abs(safeTau - 1) < 1e-6 ? 's' : `${fmt(safeTau, 3)}s`;
  const activeSignalInfo = SIGNALS.find((s) => s.id === signal)!;
  const kOverTau = K / safeTau;
  const oneOverTau = 1 / safeTau;

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Transfer Function & Quick Test Strip */}
      {fullscreenWindow === null && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                1st-Order G(s) =
              </span>
              <div className="inline-flex flex-col items-center font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100 leading-tight">
                <span className="px-2 pb-0.5 border-b border-slate-400 dark:border-slate-500">
                  {fmt(K, 3)}
                </span>
                <span className="px-2 pt-0.5">{tauLabel} + 1</span>
              </div>
              <span className="text-slate-400 font-mono text-xs">=</span>
              <div className="inline-flex flex-col items-center font-mono text-xs sm:text-sm tabular-nums text-slate-700 dark:text-slate-300 leading-tight">
                <span className="px-2 pb-0.5 border-b border-slate-400 dark:border-slate-500">
                  {fmt(kOverTau, 3)}
                </span>
                <span className="px-2 pt-0.5">
                  s {oneOverTau >= 0 ? `+ ${fmt(oneOverTau, 3)}` : `− ${fmt(Math.abs(oneOverTau), 3)}`}
                </span>
              </div>
            </div>

            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>Input:</span>
              <span className="text-slate-800 dark:text-slate-200">
                {activeSignalInfo.expr} · {activeSignalInfo.laplace}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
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
                className="px-2.5 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                {p.label}
              </button>
            ))}
            <span className="hidden sm:inline-block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-1" aria-hidden="true" />
            <button
              type="button"
              onClick={() => toggleFullscreen('all')}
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
      {fullscreenWindow === 'all' && (
        <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B0E17] flex flex-col overflow-y-auto lg:overflow-hidden">
          {/* Sticky Controls Deck (occupies own flex track, never overlaps graphs) */}
          <div className="sticky top-0 z-20 shrink-0 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  1st-Order LTI
                </span>
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                  <span className="text-slate-500 dark:text-slate-400">G(s) =</span>
                  <span>
                    {fmt(K, 3)} / ({tauLabel} + 1)
                  </span>
                </div>
                <span
                  className={`text-xs font-mono ${
                    isStable
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {isStable ? `LHP Stable · s₁=${fmtFixed(poleRe, 3)}` : `RHP Unstable · s₁=+${fmtFixed(poleRe, 3)}`}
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
                <button
                  type="button"
                  onClick={() => {
                    setK(1);
                    setTau(1.2);
                    setSignal('step');
                    setTSim(10);
                    setShowRef(true);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreenWindow(null)}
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
                  K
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
                  τ (s)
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
                  s₁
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
                  T_sim (s)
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

              {/* Show r(t) */}
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showRef}
                  onChange={(e) => setShowRef(e.target.checked)}
                  className="w-3.5 h-3.5 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
                />
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  Show r(t)
                </span>
              </label>
            </div>
          </div>

          {/* Fullscreen Dual-Plot Area: Complex s-Plane (Left) & Time Response (Right) */}
          <div className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: Complex s-Plane */}
            <section className="lg:col-span-5 min-h-[360px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complex s-Plane Pole Map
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
                  <text x={SPAD.left + SPLOT_W / 2} y={SH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                    Re(s) — σ (rad/s)
                  </text>
                  <text x={14} y={SPAD.top + SPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${SPAD.top + SPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                    Im(s) — jω
                  </text>
                </svg>

                {poleHovered && (
                  <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 shadow-sm">
                    s₁ = {fmtFixed(poleRe, 3)} + j0.000
                  </div>
                )}
              </div>

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs shrink-0">
                <span className="text-slate-500 dark:text-slate-400">Exact Pole:</span>
                <span className={`font-mono tabular-nums ${isStable ? 'text-sky-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  s₁ = {fmtFixed(poleRe, 4)} + j0.0000 rad/s
                </span>
              </div>
            </section>

            {/* Right: Time-Domain Response */}
            <section className="lg:col-span-7 min-h-[360px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Time-Domain Response y(t)
                </h2>
                <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 h-0.5 bg-sky-600 dark:bg-sky-400 inline-block" />
                    <span>y(t)</span>
                  </span>
                  {showRef && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-4 h-0 border-t-2 border-dashed border-amber-600 dark:border-amber-400 inline-block" />
                      <span>r(t)</span>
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
                  onMouseLeave={() => setHoverIdx(null)}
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
                    {isStable && signal === 'step' && Math.abs(K) > 1e-6 && (
                      <rect
                        x={TPAD.left}
                        y={Math.min(tToY(K * 1.02), tToY(K * 0.98))}
                        width={TPLOT_W}
                        height={Math.max(1, Math.abs(tToY(K * 0.98) - tToY(K * 1.02)))}
                        className="fill-emerald-500/10 dark:fill-emerald-400/10"
                      />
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
                  <text x={TPAD.left + TPLOT_W / 2} y={TH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                    Time t (s)
                  </text>
                  <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                    Amplitude
                  </text>
                </svg>

                <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
                  {hovered ? (
                    <>
                      <span>t={fmtFixed(hovered.t, 2)}s</span>
                      <span className="text-sky-700 dark:text-sky-400">y={fmtFixed(hovered.y, 3)}</span>
                      {showRef && signal !== 'impulse' && (
                        <>
                          <span className="text-amber-700 dark:text-amber-400">r={fmtFixed(hovered.r, 3)}</span>
                          <span className="text-slate-500 dark:text-slate-400">e={fmtFixed(hovered.e, 3)}</span>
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

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                <span>
                  {riseTime !== null ? `tᵣ=${fmtFixed(riseTime, 2)}s` : 'tᵣ=—'} ·{' '}
                  {settlingTime !== null ? `tₛ=${fmtFixed(settlingTime, 2)}s` : 'tₛ=—'} ·{' '}
                  {isStable ? '%OS=0.0%' : 'Unstable'}
                </span>
                <span>
                  y_ss={steadyStateY} · e_ss={steadyStateE}
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Main Layout Grid */}
      <div
        className={
          fullscreenWindow
            ? 'flex-1 flex flex-col'
            : 'flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start'
        }
      >
        {/* Window 1: Controls & Test Signals */}
        {(fullscreenWindow === null || fullscreenWindow === 'controls') && (
          <aside
            className={`${
              fullscreenWindow === 'controls' ? 'flex-1' : 'lg:col-span-4 xl:col-span-3'
            } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden`}
          >
            <div className="px-4 py-2.5 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Parameters &amp; Test Inputs
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setK(1);
                    setTau(1.2);
                    setSignal('step');
                    setTSim(10);
                    setShowRef(true);
                  }}
                  title="Reset parameters"
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFullscreen('controls')}
                  aria-label={fullscreenWindow === 'controls' ? 'Exit fullscreen' : 'Fullscreen parameters window'}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {fullscreenWindow === 'controls' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="p-4 space-y-4">
              {/* DC Gain K */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fo-k" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    DC Gain K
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
                    Time Constant τ <span className="text-slate-400 font-mono">(s)</span>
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
                    Pole s₁ = −1/τ <span className="text-slate-400 font-mono">(rad/s)</span>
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
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {isStable
                    ? `LHP Stable · σ = ${fmt(poleRe, 3)}`
                    : `RHP Unstable · σ = +${fmt(poleRe, 3)}`}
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
                        <div className="text-[10px] font-mono opacity-80">{sig.expr}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fo-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Time Window T_sim <span className="text-slate-400 font-mono">(s)</span>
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

              <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Plot Reference Input r(t)
                </span>
                <input
                  type="checkbox"
                  checked={showRef}
                  onChange={(e) => setShowRef(e.target.checked)}
                  className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
                />
              </label>
            </div>
          </aside>
        )}

        {/* Right Stage */}
        {(fullscreenWindow === null ||
          fullscreenWindow === 'splane' ||
          fullscreenWindow === 'time' ||
          fullscreenWindow === 'metrics') && (
          <div
            className={`${
              fullscreenWindow ? 'flex-1 flex flex-col' : 'lg:col-span-8 xl:col-span-9 flex flex-col gap-4'
            }`}
          >
            {/* Top Plots Row */}
            {(fullscreenWindow === null ||
              fullscreenWindow === 'splane' ||
              fullscreenWindow === 'time') && (
              <div
                className={
                  fullscreenWindow
                    ? 'flex-1 flex flex-col'
                    : 'grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch'
                }
              >
                {/* Window 2: Complex s-Plane */}
                {(fullscreenWindow === null || fullscreenWindow === 'splane') && (
                  <section
                    className={`${
                      fullscreenWindow === 'splane' ? 'flex-1' : 'xl:col-span-5'
                    } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden`}
                  >
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Complex s-Plane Pole Map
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
                        <button
                          type="button"
                          onClick={() => toggleFullscreen('splane')}
                          aria-label={fullscreenWindow === 'splane' ? 'Exit fullscreen' : 'Fullscreen s-plane window'}
                          className="ml-1 inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          {fullscreenWindow === 'splane' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="relative flex-1 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                      <svg
                        viewBox={`0 0 ${SW} ${SH}`}
                        className={`w-full h-auto block select-none ${fullscreenWindow === 'splane' ? 'max-h-[72vh]' : ''}`}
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
                        <text x={SPAD.left + SPLOT_W / 2} y={SH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                          Re(s) — σ (rad/s)
                        </text>
                        <text x={14} y={SPAD.top + SPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${SPAD.top + SPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                          Im(s) — jω
                        </text>
                      </svg>

                      {poleHovered && (
                        <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 shadow-sm">
                          s₁ = {fmtFixed(poleRe, 3)} + j0.000
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Exact Pole:</span>
                      <span className={`font-mono tabular-nums ${isStable ? 'text-sky-700 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        s₁ = {fmtFixed(poleRe, 4)} + j0.0000 rad/s
                      </span>
                    </div>
                  </section>
                )}

                {/* Window 3: Time-Domain Response */}
                {(fullscreenWindow === null || fullscreenWindow === 'time') && (
                  <section
                    className={`${
                      fullscreenWindow === 'time' ? 'flex-1' : 'xl:col-span-7'
                    } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden`}
                  >
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                      <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Time-Domain Response y(t)
                      </h2>
                      <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 h-0.5 bg-sky-600 dark:bg-sky-400 inline-block" />
                          <span>y(t)</span>
                        </span>
                        {showRef && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-4 h-0 border-t-2 border-dashed border-amber-600 dark:border-amber-400 inline-block" />
                            <span>r(t)</span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleFullscreen('time')}
                          aria-label={fullscreenWindow === 'time' ? 'Exit fullscreen' : 'Fullscreen time response window'}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          {fullscreenWindow === 'time' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>

                    <div className="relative flex-1 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                      <svg
                        viewBox={`0 0 ${TW} ${TH}`}
                        className={`w-full h-auto block select-none cursor-crosshair ${fullscreenWindow === 'time' ? 'max-h-[72vh]' : ''}`}
                        onMouseMove={handleTimeHover}
                        onMouseLeave={() => setHoverIdx(null)}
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
                          {isStable && signal === 'step' && Math.abs(K) > 1e-6 && (
                            <rect
                              x={TPAD.left}
                              y={Math.min(tToY(K * 1.02), tToY(K * 0.98))}
                              width={TPLOT_W}
                              height={Math.max(1, Math.abs(tToY(K * 0.98) - tToY(K * 1.02)))}
                              className="fill-emerald-500/10 dark:fill-emerald-400/10"
                            />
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
                        <text x={TPAD.left + TPLOT_W / 2} y={TH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                          Time t (s)
                        </text>
                        <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">
                          Amplitude
                        </text>
                      </svg>

                      <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
                        {hovered ? (
                          <>
                            <span>t={fmtFixed(hovered.t, 2)}s</span>
                            <span className="text-sky-700 dark:text-sky-400">y={fmtFixed(hovered.y, 3)}</span>
                            {showRef && signal !== 'impulse' && (
                              <>
                                <span className="text-amber-700 dark:text-amber-400">r={fmtFixed(hovered.r, 3)}</span>
                                <span className="text-slate-500 dark:text-slate-400">e={fmtFixed(hovered.e, 3)}</span>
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

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{signal === 'step' && isStable ? 'Shaded band indicates ±2% steady-state tolerance' : 'Closed-form 1st-order LTI evaluation'}</span>
                      {settlingTime !== null && (
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          tₛ (2%) = {fmtFixed(settlingTime, 3)} s
                        </span>
                      )}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* Window 4: Metrics & Analytical Connection */}
            {(fullscreenWindow === null || fullscreenWindow === 'metrics') && (
              <section
                className={`${
                  fullscreenWindow === 'metrics' ? 'flex-1' : ''
                } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden`}
              >
                <div className="px-4 py-2.5 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Analytical Connection &amp; Metrics
                  </h2>
                  <button
                    type="button"
                    onClick={() => toggleFullscreen('metrics')}
                    aria-label={fullscreenWindow === 'metrics' ? 'Exit fullscreen' : 'Fullscreen metrics window'}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {fullscreenWindow === 'metrics' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Stability</div>
                    <div className={`mt-1 text-sm font-semibold ${isStable ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                      {isStable ? '● Stable (LHP)' : '✖ Unstable (RHP)'}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      Real pole · No oscillation
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rise Time tᵣ (10–90%)</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {riseTime !== null ? fmtFixed(riseTime, 3) : '—'}
                      {riseTime !== null && <span className="text-xs font-normal text-slate-400 ml-1">s</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      τ·ln(9) ≈ 2.197τ
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Settling Time tₛ (2%)</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {settlingTime !== null ? fmtFixed(settlingTime, 3) : '—'}
                      {settlingTime !== null && <span className="text-xs font-normal text-slate-400 ml-1">s</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      −τ·ln(0.02) ≈ 3.912τ
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Overshoot</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {isStable ? '0.00' : '—'}
                      {isStable && <span className="text-xs font-normal text-slate-400 ml-1">%</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      1st-order LHP is monotonic
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Peak / Final Behavior</div>
                    <div className="mt-1 text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {peakOrFinalBehavior}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      |s₁| = {fmt(distFromJw, 3)} rad/s
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Steady-State y_ss / e_ss</div>
                    <div className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                      y={steadyStateY}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      e_ss={steadyStateE} · {steadyNote}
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
            )}
          </div>
        )}
      </div>
    </div>
  );
};
