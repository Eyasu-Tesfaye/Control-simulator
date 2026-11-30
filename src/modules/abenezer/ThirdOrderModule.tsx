import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Maximize2, Minimize2, Pause, Play, RotateCcw } from 'lucide-react';
import {
  computeModalContributions,
  computeTransientMetrics,
  modeAToPolynomial,
  modeBToPolynomial,
  simulateThirdOrder,
  solveCubicRoots,
  solveModeAPoles,
  THIRD_ORDER_PRESETS,
  type InputSignalConfig,
  type InputSignalType,
  type ModeAParams,
  type ModeBParams,
  type ModelMode,
  type SettlingBand,
  type ThirdOrderPreset,
} from './math/thirdOrderEngine';
import { analyzeSystemInsights } from './math/thirdOrderInsights';
import { computeStepOverlayDetails } from './math/thirdOrderStepDetails';
import { LeftConfigPanel } from './components/LeftConfigPanel';
import { SPlanePoleMap } from './components/SPlanePoleMap';
import { TimeResponseChart, type SimRunState } from './components/TimeResponseChart';
import { AnalyticalSection } from './components/AnalyticalSection';
import { DocsModal } from './components/DocsModal';
import { ThirdOrderPhysicalSystem } from './components/ThirdOrderPhysicalSystem';
import { fmt, formatModeAFactoredTex, formatPolynomialTex, Tex } from './components/Tex';

const DEFAULT_MODE_A: ModeAParams = { K: 2.0, wn: 2.5, zeta: 0.35, p3: 2.0 };
const DEFAULT_MODE_B: ModeBParams = { K: 1.0, a2: 2.0, a1: 2.0, a0: 1.0 };
const DEFAULT_SIGNAL: InputSignalConfig = { type: 'step', amplitude: 1.0 };

const SIGNALS: {
  id: InputSignalType;
  label: string;
  exprTex: string;
  laplaceTex: string;
}[] = [
  { id: 'impulse', label: 'Impulse', exprTex: '\\delta(t)', laplaceTex: 'R(s) = 1' },
  { id: 'step', label: 'Step', exprTex: 'u(t)', laplaceTex: 'R(s) = \\frac{1}{s}' },
  { id: 'ramp', label: 'Ramp', exprTex: 't\\,u(t)', laplaceTex: 'R(s) = \\frac{1}{s^2}' },
  {
    id: 'parabolic',
    label: 'Parabolic',
    exprTex: '\\tfrac{1}{2}t^2\\,u(t)',
    laplaceTex: 'R(s) = \\frac{1}{s^3}',
  },
];

function getScaledSignalTex(signal: InputSignalConfig): {
  exprTex: string;
  laplaceTex: string;
} {
  const amp = signal.amplitude;
  const ampPrefix = Math.abs(amp - 1) < 1e-6 ? '' : `${fmt(amp, 2)}\\,`;
  const ampNum = Math.abs(amp - 1) < 1e-6 ? '1' : fmt(amp, 2);

  switch (signal.type) {
    case 'impulse':
      return {
        exprTex: `${ampPrefix}\\delta(t)`,
        laplaceTex: `R(s) = ${ampNum}`,
      };
    case 'step':
      return {
        exprTex: `${ampPrefix}u(t)`,
        laplaceTex: `R(s) = \\frac{${ampNum}}{s}`,
      };
    case 'ramp':
      return {
        exprTex: `${ampPrefix}t\\,u(t)`,
        laplaceTex: `R(s) = \\frac{${ampNum}}{s^2}`,
      };
    case 'parabolic':
      return {
        exprTex: `${ampPrefix}\\tfrac{1}{2}t^2\\,u(t)`,
        laplaceTex: `R(s) = \\frac{${ampNum}}{s^3}`,
      };
  }
}

export const ThirdOrderModule: React.FC = () => {
  const [mode, setMode] = useState<ModelMode>('modeA');
  const [modeAParams, setModeAParams] = useState<ModeAParams>(DEFAULT_MODE_A);
  const [modeBParams, setModeBParams] = useState<ModeBParams>(DEFAULT_MODE_B);

  const [signal, setSignal] = useState<InputSignalConfig>(DEFAULT_SIGNAL);
  const [tSim, setTSim] = useState<number>(10);
  const [dt, setDt] = useState<number>(0.02);
  const [settlingBand, setSettlingBand] = useState<SettlingBand>('2%');
  const [showRef, setShowRef] = useState<boolean>(true);
  const [showStepSpecs, setShowStepSpecs] = useState<boolean>(true);

  const [simState, setSimState] = useState<SimRunState>('ready');
  const [playbackT, setPlaybackT] = useState<number>(0);
  const playbackTRef = useRef<number>(0);

  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fsLeftView, setFsLeftView] = useState<'splane' | 'physical'>('splane');
  const [probeT, setProbeT] = useState<number | null>(null);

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

  // Unified mathematical plant, poles, modal contributions, insights, simulation, metrics
  const plant = useMemo(
    () =>
      mode === 'modeA'
        ? modeAToPolynomial(modeAParams)
        : modeBToPolynomial(modeBParams),
    [mode, modeAParams, modeBParams]
  );

  const poles = useMemo(
    () =>
      mode === 'modeA'
        ? solveModeAPoles(modeAParams)
        : solveCubicRoots(modeBParams.a2, modeBParams.a1, modeBParams.a0),
    [mode, modeAParams, modeBParams]
  );

  const modalContributions = useMemo(
    () => computeModalContributions(plant, poles),
    [plant, poles]
  );

  const insights = useMemo(
    () => analyzeSystemInsights(mode, modeAParams, plant, poles, modalContributions),
    [mode, modeAParams, plant, poles, modalContributions]
  );

  const simulation = useMemo(
    () => simulateThirdOrder(plant, signal, tSim, dt),
    [plant, signal, tSim, dt]
  );

  const metrics = useMemo(
    () =>
      computeTransientMetrics(
        plant,
        poles,
        insights.stability,
        signal,
        tSim,
        settlingBand
      ),
    [plant, poles, insights.stability, signal, tSim, settlingBand]
  );

  const stepDetails = useMemo(
    () =>
      computeStepOverlayDetails(
        plant,
        poles,
        insights.stability,
        signal,
        tSim,
        settlingBand,
        metrics.peakValue
      ),
    [
      plant,
      poles,
      insights.stability,
      signal,
      tSim,
      settlingBand,
      metrics.peakValue,
    ]
  );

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

  const visibleSamples = useMemo(() => {
    const full = simulation.samples;
    if (simState !== 'running' && simState !== 'paused') {
      return full;
    }
    if (full.length === 0) return full;
    const tCap = Math.max(0, Math.min(tSim, playbackT));
    const sliced = full.filter((s) => s.t <= tCap);
    if (sliced.length === 0) return full.slice(0, 1);

    const lastIdx = sliced.length - 1;
    if (lastIdx < full.length - 1 && tCap > sliced[lastIdx].t) {
      const p0 = full[lastIdx];
      const p1 = full[lastIdx + 1];
      const span = Math.max(1e-9, p1.t - p0.t);
      const alpha = Math.max(0, Math.min(1, (tCap - p0.t) / span));
      const yInterp = p0.y + alpha * (p1.y - p0.y);
      const rInterp = p0.r + alpha * (p1.r - p0.r);
      return [...sliced, { t: tCap, y: yInterp, r: rInterp, e: rInterp - yInterp }];
    }
    return sliced;
  }, [simState, simulation.samples, playbackT, tSim]);

  // Handlers
  const syncReadyIfPlaying = () => {
    if (simState === 'paused' || simState === 'running' || simState === 'completed') {
      setSimState('ready');
      playbackTRef.current = 0;
      setPlaybackT(0);
    }
  };

  const handleModeChange = (nextMode: ModelMode) => {
    setMode(nextMode);
    syncReadyIfPlaying();
  };

  const handleModeAChange = (next: ModeAParams) => {
    setModeAParams(next);
    syncReadyIfPlaying();
  };

  const handleModeBChange = (next: ModeBParams) => {
    setModeBParams(next);
    syncReadyIfPlaying();
  };

  const handleSignalChange = (next: InputSignalConfig) => {
    setSignal(next);
    syncReadyIfPlaying();
  };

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

  const handleResetAll = () => {
    setMode('modeA');
    setModeAParams(DEFAULT_MODE_A);
    setModeBParams(DEFAULT_MODE_B);
    setSignal(DEFAULT_SIGNAL);
    setTSim(10);
    setDt(0.02);
    setSettlingBand('2%');
    setShowRef(true);
    setShowStepSpecs(true);
    playbackTRef.current = 0;
    setPlaybackT(0);
    setSimState('ready');
  };

  const handleApplyPreset = (preset: ThirdOrderPreset) => {
    setMode(preset.mode);
    if (preset.mode === 'modeA' && preset.modeA) {
      setModeAParams(preset.modeA);
    } else if (preset.mode === 'modeB' && preset.modeB) {
      setModeBParams(preset.modeB);
    }
    playbackTRef.current = 0;
    setPlaybackT(0);
    setSimState('ready');
  };

  const activeTfTex =
    mode === 'modeA'
      ? formatModeAFactoredTex(modeAParams)
      : formatPolynomialTex(plant);

  const signalDisplayTex = getScaledSignalTex(signal);

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* System Information Bar (matches 1st & 2nd order modules) */}
      {!isFullscreen && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                3rd-Order
              </span>
              <Tex
                math={activeTfTex}
                className="text-xs sm:text-sm text-slate-900 dark:text-slate-100 overflow-x-auto"
              />
            </div>

            <div className="hidden 2xl:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
              <span>Input:</span>
              <Tex
                math={`${signalDisplayTex.exprTex} \\;\\cdot\\; ${signalDisplayTex.laplaceTex}`}
                className="text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-0.5 whitespace-nowrap">
              Test Cases:
            </span>
            {THIRD_ORDER_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.description}
                onClick={() => handleApplyPreset(p)}
                className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                {p.label}
              </button>
            ))}
            <span
              className="hidden sm:inline-block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5"
              aria-hidden="true"
            />
            {simState === 'running' ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-amber-500/50 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause ({playbackT.toFixed(1)}s)</span>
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
            <span
              className="hidden sm:inline-block w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5"
              aria-hidden="true"
            />
            <button
              type="button"
              onClick={() => setIsDocsOpen(true)}
              aria-label="Open third-order mathematical reference"
              className="inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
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

      {/* Fullscreen Workspace Mode (matches 1st & 2nd order modules) */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B0E17] flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="sticky top-0 z-20 shrink-0 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3rd-Order LTI
                </span>
                <Tex
                  math={activeTfTex}
                  className="text-xs text-slate-800 dark:text-slate-200"
                />
                <span
                  className={`text-xs ${
                    insights.stability === 'stable'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : insights.stability === 'marginally-stable'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {insights.stabilityLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {THIRD_ORDER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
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
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-sky-600/40 bg-sky-50 text-sky-700 dark:bg-sky-500/10 dark:text-sky-300 transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    <span>Run</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <label htmlFor="to-fs-left-view" className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Left Panel:
                  </label>
                  <select
                    id="to-fs-left-view"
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
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Exit fullscreen workspace"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit Fullscreen</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              {/* Model Switcher */}
              <div className="flex items-center gap-0.5 p-0.5 rounded bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => handleModeChange('modeA')}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                    mode === 'modeA'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  2nd + <Tex math="p_3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleModeChange('modeB')}
                  className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                    mode === 'modeB'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Poly
                </button>
              </div>

              {mode === 'modeA' ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-k" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="K" />
                    </label>
                    <input
                      id="to-fs-k"
                      type="number"
                      step={0.1}
                      value={modeAParams.K}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeAChange({ ...modeAParams, K: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-wn" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="\omega_n" />
                    </label>
                    <input
                      id="to-fs-wn"
                      type="number"
                      step={0.1}
                      min={0.05}
                      value={modeAParams.wn}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeAChange({ ...modeAParams, wn: Math.max(0.05, v) });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-zeta" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="\zeta" />
                    </label>
                    <input
                      id="to-fs-zeta"
                      type="number"
                      step={0.02}
                      value={modeAParams.zeta}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeAChange({ ...modeAParams, zeta: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-p3" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="p_3" />
                    </label>
                    <input
                      id="to-fs-p3"
                      type="number"
                      step={0.1}
                      value={modeAParams.p3}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeAChange({ ...modeAParams, p3: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-bk" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="K" />
                    </label>
                    <input
                      id="to-fs-bk"
                      type="number"
                      step={0.1}
                      value={modeBParams.K}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeBChange({ ...modeBParams, K: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-a2" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="a_2" />
                    </label>
                    <input
                      id="to-fs-a2"
                      type="number"
                      step={0.1}
                      value={modeBParams.a2}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeBChange({ ...modeBParams, a2: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-a1" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="a_1" />
                    </label>
                    <input
                      id="to-fs-a1"
                      type="number"
                      step={0.1}
                      value={modeBParams.a1}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeBChange({ ...modeBParams, a1: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="to-fs-a0" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      <Tex math="a_0" />
                    </label>
                    <input
                      id="to-fs-a0"
                      type="number"
                      step={0.1}
                      value={modeBParams.a0}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isNaN(v)) handleModeBChange({ ...modeBParams, a0: v });
                      }}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              {/* Test Signals */}
              <div className="flex items-center gap-1 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                {SIGNALS.map((sig) => {
                  const active = signal.type === sig.id;
                  return (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => handleSignalChange({ ...signal, type: sig.id })}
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

              {/* Time Window */}
              <div className="flex items-center gap-1.5">
                <label htmlFor="to-fs-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="T_{\text{sim}}" />
                </label>
                <input
                  id="to-fs-tsim"
                  type="number"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={tSim}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) {
                      setTSim(Math.max(0.5, Math.min(60, v)));
                      syncReadyIfPlaying();
                    }
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Settling Band */}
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

          <div className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {fsLeftView === 'physical' ? (
              <ThirdOrderPhysicalSystem
                plant={plant}
                mode={mode}
                modeAParams={modeAParams}
                modeBParams={modeBParams}
                insights={insights}
                signal={signal}
                samples={simulation.samples}
                tSim={tSim}
                simState={simState}
                playbackT={playbackT}
                externalHoverT={probeT}
                fullscreen
              />
            ) : (
              <SPlanePoleMap poles={poles} insights={insights} fullscreen />
            )}
            <TimeResponseChart
              samples={simulation.samples}
              visibleSamples={visibleSamples}
              signal={signal}
              plant={plant}
              metrics={metrics}
              stepDetails={stepDetails}
              stability={insights.stability}
              tSim={tSim}
              settlingBand={settlingBand}
              showRef={showRef}
              showStepSpecs={showStepSpecs}
              simState={simState}
              diverged={simulation.diverged}
              fullscreen
              probeT={probeT}
              onProbeTChange={setProbeT}
              onResetSim={handleResetSim}
            />
          </div>
        </div>
      )}

      {/* Main Dashboard: Left Config Panel + Right Stage (Plots, Physical Model & Analytical Section) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Parameters & Test Inputs */}
        <div className="lg:col-span-4 xl:col-span-3 min-w-0">
          <LeftConfigPanel
            mode={mode}
            onModeChange={handleModeChange}
            modeAParams={modeAParams}
            onModeAChange={handleModeAChange}
            modeBParams={modeBParams}
            onModeBChange={handleModeBChange}
            plant={plant}
            insights={insights}
            signal={signal}
            onSignalChange={handleSignalChange}
            tSim={tSim}
            onTSimChange={(val) => {
              setTSim(val);
              syncReadyIfPlaying();
            }}
            dt={dt}
            onDtChange={(val) => {
              setDt(val);
              syncReadyIfPlaying();
            }}
            settlingBand={settlingBand}
            onSettlingBandChange={setSettlingBand}
            showRef={showRef}
            onShowRefChange={setShowRef}
            showStepSpecs={showStepSpecs}
            onShowStepSpecsChange={setShowStepSpecs}
            onReset={handleResetAll}
          />
        </div>

        {/* RIGHT STAGE: Complex s-Plane, Time-Domain Response, Physical Analogy System, and Analytical Connection */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4 min-w-0">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Complex s-Plane Pole Map */}
            <div className="xl:col-span-5 min-w-0">
              <SPlanePoleMap poles={poles} insights={insights} />
            </div>

            {/* Time-Domain Response y(t) */}
            <div className="xl:col-span-7 min-w-0">
              <TimeResponseChart
                samples={simulation.samples}
                visibleSamples={visibleSamples}
                signal={signal}
                plant={plant}
                metrics={metrics}
                stepDetails={stepDetails}
                stability={insights.stability}
                tSim={tSim}
                settlingBand={settlingBand}
                showRef={showRef}
                showStepSpecs={showStepSpecs}
                simState={simState}
                diverged={simulation.diverged}
                probeT={probeT}
                onProbeTChange={setProbeT}
                onResetSim={handleResetSim}
              />
            </div>
          </div>

          {/* Underneath Plots: Physical Analogous System Simulation */}
          <ThirdOrderPhysicalSystem
            plant={plant}
            mode={mode}
            modeAParams={modeAParams}
            modeBParams={modeBParams}
            insights={insights}
            signal={signal}
            samples={simulation.samples}
            tSim={tSim}
            simState={simState}
            playbackT={playbackT}
            externalHoverT={probeT}
          />

          {/* Directly Underneath Physical System: Analytical Connection & Metrics (zero extra whitespace) */}
          <AnalyticalSection
            plant={plant}
            poles={poles}
            modalContributions={modalContributions}
            insights={insights}
            metrics={metrics}
            stepDetails={stepDetails}
            signal={signal}
            settlingBand={settlingBand}
          />
        </div>
      </div>

      <DocsModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
    </div>
  );
};

export default ThirdOrderModule;
