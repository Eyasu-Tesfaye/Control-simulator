import React, { useEffect, useMemo, useRef, useState } from 'react';
import Plotly from 'plotly.js-dist-min';
import { Eye, EyeOff, Hand, Maximize, Pause, Play, RotateCcw, Search, ZoomIn, ZoomOut } from 'lucide-react';
import type { InputSignalConfig, SettlingBand, SimSample, StabilityStatus } from '../math/thirdOrderEngine';
import { fmtFixed, Tex } from './Tex';
import type { SimRunState } from './LeftConfigPanel';

interface PlotlyResponseChartProps {
  samples: SimSample[];
  visibleSamples: SimSample[];
  signal: InputSignalConfig;
  tSim: number;
  cursorTime: number;
  onCursorTimeChange: (t: number) => void;
  steadyStateY: number | null;
  stability: StabilityStatus;
  settlingBand: SettlingBand;
  simState: SimRunState;
  diverged: boolean;
  isDark: boolean;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
}

export const PlotlyResponseChart: React.FC<PlotlyResponseChartProps> = ({
  samples,
  visibleSamples,
  signal,
  tSim,
  cursorTime,
  onCursorTimeChange,
  steadyStateY,
  stability,
  settlingBand,
  simState,
  diverged,
  isDark,
  onRun,
  onPause,
  onResume,
}) => {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const [showOutput, setShowOutput] = useState<boolean>(true);
  const [showInput, setShowInput] = useState<boolean>(true);
  const [showSettlingBand, setShowSettlingBand] = useState<boolean>(true);
  const [dragMode, setDragMode] = useState<'zoom' | 'pan'>('zoom');
  const [zoomRevision, setZoomRevision] = useState<number>(0);

  const isCleared = simState === 'cleared';

  // Interpolate values at the simulation time cursor
  const cursorSample = useMemo<SimSample | null>(() => {
    if (isCleared || samples.length === 0) return null;
    const clampedT = Math.max(0, Math.min(tSim, cursorTime));
    const fracIdx = (clampedT / Math.max(1e-9, tSim)) * (samples.length - 1);
    const i0 = Math.max(0, Math.min(samples.length - 1, Math.floor(fracIdx)));
    const i1 = Math.max(0, Math.min(samples.length - 1, i0 + 1));
    const p0 = samples[i0];
    const p1 = samples[i1];
    const alpha = p1.t > p0.t ? Math.max(0, Math.min(1, (clampedT - p0.t) / (p1.t - p0.t))) : 0;
    const y = p0.y + alpha * (p1.y - p0.y);
    const r = p0.r + alpha * (p1.r - p0.r);
    return { t: clampedT, y, r, e: r - y };
  }, [isCleared, samples, tSim, cursorTime]);

  useEffect(() => {
    const el = plotRef.current;
    if (!el || isCleared) return;

    const gridColor = isDark ? '#1e293b' : '#e2e8f0';
    const zeroLineColor = isDark ? '#475569' : '#94a3b8';
    const textColor = isDark ? '#cbd5e1' : '#334155';
    const outputColor = isDark ? '#38bdf8' : '#0284c7';
    const inputColor = isDark ? '#fbbf24' : '#d97706';
    const cursorColor = isDark ? '#a78bfa' : '#7c3aed';
    const bandFill = isDark ? 'rgba(16, 185, 129, 0.12)' : 'rgba(5, 150, 105, 0.10)';

    const ts = visibleSamples.map((s) => s.t);
    const ys = visibleSamples.map((s) => s.y);
    const rs = visibleSamples.map((s) => s.r);

    const traces: Plotly.Data[] = [];

    if (showInput) {
      if (signal.type === 'impulse') {
        // Show baseline 0 for t>0 plus a vertical impulse stem marker at t=0
        const maxAbsY = ys.reduce((acc, v) => Math.max(acc, Math.abs(v)), 1);
        const arrowTop = Math.sign(signal.amplitude || 1) * Math.max(Math.abs(signal.amplitude), maxAbsY * 0.6);
        traces.push({
          x: [0, 0],
          y: [0, arrowTop],
          type: 'scatter',
          mode: 'lines+markers',
          name: `Input r(t) = ${signal.amplitude}·δ(t)`,
          line: { color: inputColor, width: 2.2, dash: 'dash' },
          marker: { symbol: signal.amplitude >= 0 ? 'triangle-up' : 'triangle-down', size: 9, color: inputColor },
          hovertemplate: 't = 0.000 s<br>Impulse δ(t) weight = ' + signal.amplitude + '<extra></extra>',
        });
      } else {
        traces.push({
          x: ts,
          y: rs,
          type: 'scatter',
          mode: 'lines',
          name: 'Reference r(t)',
          line: { color: inputColor, width: 2, dash: 'dash' },
          hovertemplate: 'r(t): %{y:.4f}<extra></extra>',
        });
      }
    }

    if (showOutput) {
      traces.push({
        x: ts,
        y: ys,
        type: 'scatter',
        mode: 'lines',
        name: 'Output y(t)',
        line: { color: outputColor, width: 2.6 },
        hovertemplate: 'y(t): %{y:.4f}<extra></extra>',
      });
    }

    if (cursorSample) {
      const markerX: number[] = [];
      const markerY: number[] = [];
      const markerColors: string[] = [];
      if (showOutput) {
        markerX.push(cursorSample.t);
        markerY.push(cursorSample.y);
        markerColors.push(outputColor);
      }
      if (showInput && signal.type !== 'impulse') {
        markerX.push(cursorSample.t);
        markerY.push(cursorSample.r);
        markerColors.push(inputColor);
      }
      if (markerX.length > 0) {
        traces.push({
          x: markerX,
          y: markerY,
          type: 'scatter',
          mode: 'markers',
          name: 'Cursor',
          showlegend: false,
          marker: {
            size: 8,
            color: markerColors,
            line: { color: isDark ? '#0b0e17' : '#ffffff', width: 1.5 },
          },
          hoverinfo: 'skip',
        });
      }
    }

    const shapes: Partial<Plotly.Shape>[] = [];

    if (
      showSettlingBand &&
      stability === 'stable' &&
      signal.type === 'step' &&
      steadyStateY !== null &&
      Math.abs(steadyStateY) > 1e-6
    ) {
      const tol = (settlingBand === '2%' ? 0.02 : 0.05) * Math.abs(steadyStateY);
      shapes.push({
        type: 'rect',
        xref: 'x',
        yref: 'y',
        x0: 0,
        x1: tSim,
        y0: steadyStateY - tol,
        y1: steadyStateY + tol,
        fillcolor: bandFill,
        line: { width: 0 },
        layer: 'below',
      });
    }

    if (cursorSample) {
      shapes.push({
        type: 'line',
        xref: 'x',
        yref: 'paper',
        x0: cursorSample.t,
        x1: cursorSample.t,
        y0: 0,
        y1: 1,
        line: { color: cursorColor, width: 1.5, dash: 'dot' },
      });
    }

    const layout: Partial<Plotly.Layout> = {
      autosize: true,
      dragmode: dragMode,
      hovermode: 'x unified',
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      margin: { l: 58, r: 18, t: 18, b: 46 },
      font: {
        family: 'DM Sans, system-ui, sans-serif',
        size: 12,
        color: textColor,
      },
      xaxis: {
        title: { text: 'Time t (seconds)', standoff: 10 },
        range: [0, tSim],
        gridcolor: gridColor,
        zerolinecolor: zeroLineColor,
        zerolinewidth: 1.2,
      },
      yaxis: {
        title: { text: 'Amplitude', standoff: 10 },
        autorange: true,
        gridcolor: gridColor,
        zerolinecolor: zeroLineColor,
        zerolinewidth: 1.2,
      },
      legend: {
        orientation: 'h',
        x: 0,
        y: 1.09,
        bgcolor: 'rgba(0,0,0,0)',
        font: { size: 11 },
      },
      shapes,
      uirevision: `t-${tSim}-z-${zoomRevision}`,
    };

    const config: Partial<Plotly.Config> = {
      responsive: true,
      displaylogo: false,
      displayModeBar: false,
      scrollZoom: true,
    };

    Plotly.react(el, traces, layout, config);
  }, [
    visibleSamples,
    isCleared,
    isDark,
    showInput,
    showOutput,
    showSettlingBand,
    signal,
    tSim,
    cursorSample,
    stability,
    steadyStateY,
    settlingBand,
    dragMode,
    zoomRevision,
  ]);

  // Resize observer so collapsible Left/Right panels smoothly expand the Plotly graph
  useEffect(() => {
    const el = plotRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (plotRef.current) {
        Plotly.Plots.resize(plotRef.current);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isCleared]);

  const handleZoom = (factor: number) => {
    const el = plotRef.current as (HTMLDivElement & { _fullLayout?: { xaxis?: { range?: [number, number] }; yaxis?: { range?: [number, number] } } }) | null;
    if (!el || !el._fullLayout?.xaxis?.range || !el._fullLayout?.yaxis?.range) return;
    const [x0, x1] = el._fullLayout.xaxis.range;
    const [y0, y1] = el._fullLayout.yaxis.range;
    const xc = 0.5 * (x0 + x1);
    const yc = 0.5 * (y0 + y1);
    const hx = 0.5 * (x1 - x0) * factor;
    const hy = 0.5 * (y1 - y0) * factor;
    Plotly.relayout(el, {
      'xaxis.range': [Math.max(0, xc - hx), xc + hx],
      'yaxis.range': [yc - hy, yc + hy],
    });
  };

  const handleAutoscale = () => {
    const el = plotRef.current;
    if (!el) return;
    Plotly.relayout(el, {
      'xaxis.autorange': true,
      'yaxis.autorange': true,
    });
  };

  const handleResetZoom = () => {
    setZoomRevision((r) => r + 1);
    const el = plotRef.current;
    if (!el) return;
    Plotly.relayout(el, {
      'xaxis.range': [0, tSim],
      'yaxis.autorange': true,
    });
  };

  return (
    <section
      aria-label="Time-Domain Visualization"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden"
    >
      {/* Plot Toolbar */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Time-Domain Response <Tex math="y(t)" /> &amp; <Tex math="r(t)" />
          </h2>
          {diverged && !isCleared && (
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap">
              ▲ Response clipped (±10⁶)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Show/Hide Waveforms */}
          <button
            type="button"
            onClick={() => setShowOutput((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              showOutput
                ? 'border-sky-600/40 dark:border-sky-400/40 bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            {showOutput ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>y(t)</span>
          </button>

          <button
            type="button"
            onClick={() => setShowInput((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              showInput
                ? 'border-amber-600/40 dark:border-amber-400/40 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            {showInput ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>r(t)</span>
          </button>

          {stability === 'stable' && signal.type === 'step' && (
            <button
              type="button"
              onClick={() => setShowSettlingBand((v) => !v)}
              className={`px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                showSettlingBand
                  ? 'border-emerald-600/40 dark:border-emerald-400/40 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
              }`}
            >
              ±{settlingBand} Band
            </button>
          )}

          <span className="hidden sm:inline-block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" aria-hidden="true" />

          {/* Drag Mode Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 rounded bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setDragMode('zoom')}
              aria-label="Box zoom mode"
              title="Box Zoom"
              className={`p-1 rounded transition-colors ${
                dragMode === 'zoom'
                  ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDragMode('pan')}
              aria-label="Pan graph mode"
              title="Pan Graph"
              className={`p-1 rounded transition-colors ${
                dragMode === 'pan'
                  ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleZoom(0.75)}
            aria-label="Zoom in time graph"
            title="Zoom In"
            className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1.33)}
            aria-label="Zoom out time graph"
            title="Zoom Out"
            className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleAutoscale}
            aria-label="Autoscale axes"
            title="Autoscale"
            className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <Maximize className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetZoom}
            aria-label="Reset zoom"
            title="Reset Zoom"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Reset Zoom</span>
          </button>
        </div>
      </div>

      {/* Plotly Canvas Area */}
      <div className="relative min-h-[380px] lg:min-h-[430px] bg-slate-50/40 dark:bg-[#0B0E17]/50">
        {isCleared ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Simulation results cleared. Run the simulation or modify a parameter to compute the time response.
            </p>
            <button
              type="button"
              onClick={onRun}
              className="px-4 py-2 text-xs font-semibold rounded-md bg-sky-600 hover:bg-sky-700 text-white transition-colors"
            >
              Run Simulation
            </button>
          </div>
        ) : (
          <div ref={plotRef} data-testid="plotly-response-chart" className="w-full h-[380px] lg:h-[430px]" />
        )}
      </div>

      {/* Simulation Time Cursor Scrubber & Inspection Readout */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          {simState === 'running' ? (
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause simulation playback"
              title="Pause"
              className="inline-flex items-center justify-center w-7 h-7 rounded border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 transition-colors shrink-0"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          ) : simState === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              aria-label="Resume simulation playback"
              title="Resume"
              className="inline-flex items-center justify-center w-7 h-7 rounded border border-sky-600/40 bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRun}
              aria-label="Play simulation playback"
              title="Play Simulation"
              className="inline-flex items-center justify-center w-7 h-7 rounded border border-sky-600/40 bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
            </button>
          )}
          <label htmlFor="to-time-cursor" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
            Time Cursor
          </label>
          <input
            id="to-time-cursor"
            type="range"
            min={0}
            max={tSim}
            step={Math.max(0.005, tSim / 400)}
            value={Math.min(tSim, cursorTime)}
            onChange={(e) => onCursorTimeChange(parseFloat(e.target.value))}
            disabled={isCleared}
            aria-label="Simulation time cursor"
            className="flex-1 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer disabled:opacity-40"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums shrink-0">
          <span className="text-violet-700 dark:text-violet-300">
            t = {cursorSample ? fmtFixed(cursorSample.t, 3) : '—'} s
          </span>
          <span className="text-amber-700 dark:text-amber-300">
            r(t) = {cursorSample ? (signal.type === 'impulse' && cursorSample.t > 0 ? '0.000' : fmtFixed(cursorSample.r, 4)) : '—'}
          </span>
          <span className="text-sky-700 dark:text-sky-300 font-semibold">
            y(t) = {cursorSample ? fmtFixed(cursorSample.y, 4) : '—'}
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            e(t) = {cursorSample ? fmtFixed(cursorSample.e, 4) : '—'}
          </span>
        </div>
      </div>
    </section>
  );
};
