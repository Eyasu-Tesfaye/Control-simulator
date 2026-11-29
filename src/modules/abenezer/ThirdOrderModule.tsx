import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  computeModalContributions,
  computeTransientMetrics,
  modeAToPolynomial,
  modeBToPolynomial,
  simulateThirdOrder,
  solveCubicRoots,
  solveModeAPoles,
  type InputSignalConfig,
  type ModeAParams,
  type ModeBParams,
  type ModelMode,
  type SettlingBand,
  type ThirdOrderPreset,
} from './math/thirdOrderEngine';
import { analyzeSystemInsights } from './math/thirdOrderInsights';
import { LeftConfigPanel, type SimRunState } from './components/LeftConfigPanel';
import { PlotlyResponseChart } from './components/PlotlyResponseChart';
import { PerformanceMetricsGrid } from './components/PerformanceMetricsGrid';
import { RightInsightsPanel } from './components/RightInsightsPanel';
import { DocsModal } from './components/DocsModal';

const DEFAULT_MODE_A: ModeAParams = { K: 2.0, wn: 2.5, zeta: 0.35, p3: 2.0 };
const DEFAULT_MODE_B: ModeBParams = { K: 1.0, a2: 2.0, a1: 2.0, a0: 1.0 };
const DEFAULT_SIGNAL: InputSignalConfig = { type: 'step', amplitude: 1.0 };

function useDocumentDarkMode(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsDark(root.classList.contains('dark'));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
}

export const ThirdOrderModule: React.FC = () => {
  const isDark = useDocumentDarkMode();

  // Separate parameter state for Mode A and Mode B (never silently overwritten on switch)
  const [mode, setMode] = useState<ModelMode>('modeA');
  const [modeAParams, setModeAParams] = useState<ModeAParams>(DEFAULT_MODE_A);
  const [modeBParams, setModeBParams] = useState<ModeBParams>(DEFAULT_MODE_B);

  const [signal, setSignal] = useState<InputSignalConfig>(DEFAULT_SIGNAL);
  const [tSim, setTSim] = useState<number>(10);
  const [dt, setDt] = useState<number>(0.02);
  const [settlingBand, setSettlingBand] = useState<SettlingBand>('2%');

  const [simState, setSimState] = useState<SimRunState>('ready');
  const [playbackCount, setPlaybackCount] = useState<number>(Infinity);
  const [cursorTime, setCursorTime] = useState<number>(2.0);

  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(false);
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(false);
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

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

  // Unified mathematical plant & poles
  const plant = useMemo(
    () => (mode === 'modeA' ? modeAToPolynomial(modeAParams) : modeBToPolynomial(modeBParams)),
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
    () => computeTransientMetrics(plant, poles, insights.stability, signal, tSim, settlingBand),
    [plant, poles, insights.stability, signal, tSim, settlingBand]
  );

  // Clamp cursorTime if tSim shrinks
  useEffect(() => {
    setCursorTime((prev) => Math.min(tSim, prev));
  }, [tSim]);

  // Real-time progressive animation loop when simState === 'running'
  useEffect(() => {
    if (simState !== 'running') return;
    const total = simulation.samples.length;
    if (total === 0) return;

    const timer = window.setInterval(() => {
      setPlaybackCount((prev) => {
        const stepIncrement = Math.max(1, Math.ceil(total / 75));
        const next = (Number.isFinite(prev) ? prev : 1) + stepIncrement;
        if (next >= total) {
          setSimState('completed');
          setCursorTime(tSim);
          return total;
        }
        const sample = simulation.samples[Math.max(0, next - 1)];
        if (sample) setCursorTime(sample.t);
        return next;
      });
    }, 30);

    return () => window.clearInterval(timer);
  }, [simState, simulation.samples, tSim]);

  const visibleSamples = useMemo(() => {
    if (simState === 'cleared') return [];
    if (simState === 'running' || simState === 'paused') {
      const count = Math.max(2, Math.min(simulation.samples.length, playbackCount));
      return simulation.samples.slice(0, count);
    }
    return simulation.samples;
  }, [simState, simulation.samples, playbackCount]);

  // Handlers
  const reactivateIfCleared = () => {
    if (simState === 'cleared' || simState === 'paused' || simState === 'running') {
      setSimState('ready');
      setPlaybackCount(Infinity);
    }
  };

  const handleModeChange = (nextMode: ModelMode) => {
    setMode(nextMode);
    reactivateIfCleared();
  };

  const handleModeAChange = (next: ModeAParams) => {
    setModeAParams(next);
    reactivateIfCleared();
  };

  const handleModeBChange = (next: ModeBParams) => {
    setModeBParams(next);
    reactivateIfCleared();
  };

  const handleSignalChange = (next: InputSignalConfig) => {
    setSignal(next);
    reactivateIfCleared();
  };

  const handleRun = () => {
    setPlaybackCount(2);
    setCursorTime(0);
    setSimState('running');
  };

  const handlePause = () => {
    if (simState === 'running') {
      setSimState('paused');
    }
  };

  const handleResume = () => {
    if (simState === 'paused') {
      setSimState('running');
    }
  };

  const handleResetAll = () => {
    setMode('modeA');
    setModeAParams(DEFAULT_MODE_A);
    setModeBParams(DEFAULT_MODE_B);
    setSignal(DEFAULT_SIGNAL);
    setTSim(10);
    setDt(0.02);
    setSettlingBand('2%');
    setSimState('ready');
    setPlaybackCount(Infinity);
    setCursorTime(2.0);
  };

  const handleApplyPreset = (preset: ThirdOrderPreset) => {
    setMode(preset.mode);
    if (preset.mode === 'modeA' && preset.modeA) {
      setModeAParams(preset.modeA);
    } else if (preset.mode === 'modeB' && preset.modeB) {
      setModeBParams(preset.modeB);
    }
    setSimState('ready');
    setPlaybackCount(Infinity);
  };

  const statusMeta: Record<SimRunState, { label: string; colorClass: string }> = {
    ready: { label: '● Ready', colorClass: 'text-emerald-700 dark:text-emerald-400' },
    running: { label: '▶ Running', colorClass: 'text-sky-700 dark:text-sky-400' },
    paused: { label: '⏸ Paused', colorClass: 'text-amber-700 dark:text-amber-400' },
    completed: { label: '✓ Completed', colorClass: 'text-emerald-700 dark:text-emerald-400' },
    cleared: { label: '○ Cleared', colorClass: 'text-slate-500 dark:text-slate-400' },
  };

  const gridColumnsClass =
    !leftCollapsed && !rightCollapsed
      ? 'lg:grid-cols-[330px_minmax(0,1fr)_360px]'
      : leftCollapsed && !rightCollapsed
      ? 'lg:grid-cols-[minmax(0,1fr)_360px]'
      : !leftCollapsed && rightCollapsed
      ? 'lg:grid-cols-[330px_minmax(0,1fr)]'
      : 'lg:grid-cols-1';

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B0E17] flex flex-col overflow-y-auto lg:overflow-hidden'
          : 'flex-1 flex flex-col gap-4'
      }
    >
      {/* Third-Order System Lab Header (Normal Mode) */}
      {!isFullscreen && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
            <h2 className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
              THIRD-ORDER SYSTEM LAB
            </h2>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-400 sm:whitespace-nowrap">
              Interactive Time-Domain Response Analyzer
            </span>
            <span className="text-slate-300 dark:text-slate-700 hidden md:inline" aria-hidden="true">
              ·
            </span>
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
              Third Order
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span
              data-testid="sim-status-indicator"
              className={`text-xs font-medium whitespace-nowrap ${statusMeta[simState].colorClass}`}
            >
              {statusMeta[simState].label}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {simState === 'running' ? (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-amber-500 hover:bg-amber-600 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 transition-colors whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            ) : simState === 'paused' ? (
              <button
                type="button"
                onClick={handleResume}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Resume</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRun}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Play</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setLeftCollapsed((c) => !c)}
              aria-expanded={!leftCollapsed}
              aria-label={leftCollapsed ? 'Expand configuration panel' : 'Collapse configuration panel'}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              {leftCollapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
              <span>{leftCollapsed ? 'Show Config' : 'Hide Config'}</span>
            </button>

            <button
              type="button"
              onClick={() => setRightCollapsed((c) => !c)}
              aria-expanded={!rightCollapsed}
              aria-label={rightCollapsed ? 'Expand insights panel' : 'Collapse insights panel'}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              {rightCollapsed ? <PanelRightOpen className="w-3.5 h-3.5" /> : <PanelRightClose className="w-3.5 h-3.5" />}
              <span>{rightCollapsed ? 'Show Insights' : 'Hide Insights'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDocsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>About / Docs</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((f) => !f)}
              aria-label={isFullscreen ? 'Exit fullscreen lab' : 'Fullscreen lab workspace'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-sky-600/40 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Fullscreen Sticky Controls Header */}
      {isFullscreen && (
        <div className="sticky top-0 z-20 shrink-0 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                3rd-Order LTI Lab
              </span>
              <span className={`text-xs font-medium whitespace-nowrap ${statusMeta[simState].colorClass}`}>
                {statusMeta[simState].label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {simState === 'running' ? (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded bg-amber-500 hover:bg-amber-600 dark:bg-amber-400 dark:hover:bg-amber-300 text-slate-950 transition-colors whitespace-nowrap"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span>Pause</span>
                </button>
              ) : simState === 'paused' ? (
                <button
                  type="button"
                  onClick={handleResume}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRun}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Play</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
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

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
            <div className="flex items-center gap-1.5">
              <span className="font-medium text-slate-600 dark:text-slate-400">Mode:</span>
              <button
                type="button"
                onClick={() => handleModeChange(mode === 'modeA' ? 'modeB' : 'modeA')}
                className="px-2 py-0.5 text-xs font-medium rounded bg-sky-100 dark:bg-sky-500/20 text-sky-800 dark:text-sky-300"
              >
                {mode === 'modeA' ? 'Mode A (2nd + p₃)' : 'Mode B (Polynomial)'}
              </button>
            </div>
            {mode === 'modeA' ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span>K:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeAParams.K}
                    onChange={(e) => handleModeAChange({ ...modeAParams, K: parseFloat(e.target.value) || 0 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span>ωₙ:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeAParams.wn}
                    onChange={(e) => handleModeAChange({ ...modeAParams, wn: Math.max(0.05, parseFloat(e.target.value) || 1) })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span>ζ:</span>
                  <input
                    type="number"
                    step={0.05}
                    value={modeAParams.zeta}
                    onChange={(e) => handleModeAChange({ ...modeAParams, zeta: parseFloat(e.target.value) || 0 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span>p₃:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeAParams.p3}
                    onChange={(e) => handleModeAChange({ ...modeAParams, p3: parseFloat(e.target.value) || 1 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <span>K:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeBParams.K}
                    onChange={(e) => handleModeBChange({ ...modeBParams, K: parseFloat(e.target.value) || 0 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span>a₂:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeBParams.a2}
                    onChange={(e) => handleModeBChange({ ...modeBParams, a2: parseFloat(e.target.value) || 0 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span>a₁:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeBParams.a1}
                    onChange={(e) => handleModeBChange({ ...modeBParams, a1: parseFloat(e.target.value) || 0 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span>a₀:</span>
                  <input
                    type="number"
                    step={0.1}
                    value={modeBParams.a0}
                    onChange={(e) => handleModeBChange({ ...modeBParams, a0: parseFloat(e.target.value) || 0 })}
                    className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </>
            )}
            <div className="flex items-center gap-1 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
              {(['impulse', 'step', 'ramp', 'parabolic'] as const).map((sigType) => (
                <button
                  key={sigType}
                  type="button"
                  onClick={() => handleSignalChange({ ...signal, type: sigType })}
                  className={`px-2 py-0.5 text-xs font-medium rounded capitalize ${
                    signal.type === sigType
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {sigType}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span>Tₛᵢₘ:</span>
              <input
                type="number"
                step={0.5}
                value={tSim}
                onChange={(e) => setTSim(Math.max(0.5, parseFloat(e.target.value) || 5))}
                className="w-16 px-1.5 py-0.5 text-right font-mono text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace (Normal vs Fullscreen Side-by-Side) */}
      {isFullscreen ? (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start p-3 sm:p-4 overflow-y-auto lg:overflow-hidden">
          <div className="lg:col-span-5 h-full">
            <RightInsightsPanel
              poles={poles}
              modalContributions={modalContributions}
              insights={insights}
              sPlaneOnly={true}
            />
          </div>
          <div className="lg:col-span-7 h-full flex flex-col gap-4">
            <PlotlyResponseChart
              samples={simulation.samples}
              visibleSamples={visibleSamples}
              signal={signal}
              tSim={tSim}
              cursorTime={cursorTime}
              onCursorTimeChange={setCursorTime}
              steadyStateY={metrics.steadyStateValue}
              stability={insights.stability}
              settlingBand={settlingBand}
              simState={simState}
              diverged={simulation.diverged}
              isDark={isDark}
              onRun={handleRun}
              onPause={handlePause}
              onResume={handleResume}
            />
          </div>
        </div>
      ) : (
        <div className={`flex-1 grid grid-cols-1 ${gridColumnsClass} gap-4 items-start`}>
          {!leftCollapsed && (
            <LeftConfigPanel
              mode={mode}
              onModeChange={handleModeChange}
              modeAParams={modeAParams}
              onModeAChange={handleModeAChange}
              modeBParams={modeBParams}
              onModeBChange={handleModeBChange}
              plant={plant}
              signal={signal}
              onSignalChange={handleSignalChange}
              tSim={tSim}
              onTSimChange={(val) => {
                setTSim(val);
                reactivateIfCleared();
              }}
              dt={dt}
              onDtChange={(val) => {
                setDt(val);
                reactivateIfCleared();
              }}
              settlingBand={settlingBand}
              onSettlingBandChange={setSettlingBand}
              onApplyPreset={handleApplyPreset}
            />
          )}

          {/* Center Panel: Time-Domain Visualization, Performance Metrics & Insights Below */}
          <div className="min-w-0 flex flex-col gap-4">
            <PlotlyResponseChart
              samples={simulation.samples}
              visibleSamples={visibleSamples}
              signal={signal}
              tSim={tSim}
              cursorTime={cursorTime}
              onCursorTimeChange={setCursorTime}
              steadyStateY={metrics.steadyStateValue}
              stability={insights.stability}
              settlingBand={settlingBand}
              simState={simState}
              diverged={simulation.diverged}
              isDark={isDark}
              onRun={handleRun}
              onPause={handlePause}
              onResume={handleResume}
            />

            <PerformanceMetricsGrid
              metrics={metrics}
              signal={signal}
              stability={insights.stability}
            />

            <RightInsightsPanel
              poles={poles}
              modalContributions={modalContributions}
              insights={insights}
              insightsOnly={true}
            />
          </div>

          {!rightCollapsed && (
            <RightInsightsPanel
              poles={poles}
              modalContributions={modalContributions}
              insights={insights}
              sPlaneOnly={true}
            />
          )}
        </div>
      )}

      <DocsModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
    </div>
  );
};

export default ThirdOrderModule;
