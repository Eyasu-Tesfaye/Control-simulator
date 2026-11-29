import React, { useMemo, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type {
  InputSignalConfig,
  PolynomialPlant,
  SettlingBand,
  SimSample,
  StabilityStatus,
  TransientMetrics,
} from '../math/thirdOrderEngine';
import type { StepOverlayDetails } from '../math/thirdOrderStepDetails';
import { fmt, fmtFixed, Tex } from './Tex';

export type SimRunState = 'ready' | 'running' | 'paused' | 'completed' | 'cleared';

interface TimeResponseChartProps {
  samples: SimSample[];
  visibleSamples: SimSample[];
  signal: InputSignalConfig;
  plant: PolynomialPlant;
  metrics: TransientMetrics;
  stepDetails: StepOverlayDetails;
  stability: StabilityStatus;
  tSim: number;
  settlingBand: SettlingBand;
  showRef: boolean;
  showStepSpecs: boolean;
  simState: SimRunState;
  diverged: boolean;
  fullscreen?: boolean;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
  onResetSim: () => void;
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

export const TimeResponseChart: React.FC<TimeResponseChartProps> = ({
  samples,
  visibleSamples,
  signal,
  plant,
  metrics,
  stepDetails,
  stability,
  tSim,
  settlingBand,
  showRef,
  showStepSpecs,
  simState,
  diverged,
  fullscreen = false,
  onRun,
  onPause,
  onResume,
  onResetSim,
}) => {
  const [hoverT, setHoverT] = useState<number | null>(null);

  // Time-Response SVG Geometry matching 1st/2nd order modules
  const TW = 620;
  const TH = 330;
  const TPAD = { top: 26, right: 20, bottom: 36, left: 54 };
  const TPLOT_W = TW - TPAD.left - TPAD.right;
  const TPLOT_H = TH - TPAD.top - TPAD.bottom;

  const tBounds = useMemo(() => {
    let yMin = Infinity;
    let yMax = -Infinity;
    for (const pt of samples) {
      const yC = Math.max(-1e4, Math.min(1e4, pt.y));
      if (yC < yMin) yMin = yC;
      if (yC > yMax) yMax = yC;
      if (showRef && signal.type !== 'impulse') {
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
      const m = (yMax - yMin) * 0.12;
      yMin -= m;
      yMax += m;
    }
    if (yMin > 0 && yMin < 0.25 * (yMax - yMin)) yMin = 0;
    return { tMin: 0, tMax: Math.max(0.5, tSim), yMin, yMax };
  }, [samples, showRef, signal.type, tSim]);

  const tToX = (t: number) =>
    TPAD.left + ((t - tBounds.tMin) / (tBounds.tMax - tBounds.tMin)) * TPLOT_W;
  const tToY = (y: number) => {
    const c = Math.max(-1e4, Math.min(1e4, y));
    return TPAD.top + ((tBounds.yMax - c) / (tBounds.yMax - tBounds.yMin)) * TPLOT_H;
  };
  const txTicks = useMemo(() => niceTicks(tBounds.tMin, tBounds.tMax, 6), [tBounds]);
  const tyTicks = useMemo(() => niceTicks(tBounds.yMin, tBounds.yMax, 5), [tBounds]);

  const yPath = useMemo(
    () =>
      visibleSamples
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${tToX(pt.t).toFixed(2)} ${tToY(pt.y).toFixed(2)}`)
        .join(' '),
    [visibleSamples, tBounds]
  );

  const rPath = useMemo(() => {
    if (!showRef || signal.type === 'impulse') return '';
    return samples
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${tToX(pt.t).toFixed(2)} ${tToY(pt.r).toFixed(2)}`)
      .join(' ');
  }, [samples, showRef, signal.type, tBounds]);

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
    const tHover =
      tBounds.tMin + ((relX - TPAD.left) / TPLOT_W) * (tBounds.tMax - tBounds.tMin);
    if (tHover < 0 || tHover > tBounds.tMax) {
      setHoverT(null);
      return;
    }
    setHoverT(tHover);
  };

  const hovered = useMemo<SimSample | null>(() => {
    const probeSource = visibleSamples.length > 0 ? visibleSamples : samples;
    if (hoverT === null || probeSource.length === 0) return null;
    const maxVisibleT = probeSource[probeSource.length - 1].t;
    if (hoverT > maxVisibleT + 1e-6) return null;
    const fracIdx = (hoverT / Math.max(1e-9, maxVisibleT)) * (probeSource.length - 1);
    const i0 = Math.max(0, Math.min(probeSource.length - 1, Math.floor(fracIdx)));
    const i1 = Math.max(0, Math.min(probeSource.length - 1, i0 + 1));
    const p0 = probeSource[i0];
    const p1 = probeSource[i1];
    const alpha =
      p1.t > p0.t ? Math.max(0, Math.min(1, (hoverT - p0.t) / (p1.t - p0.t))) : 0;
    const y = p0.y + alpha * (p1.y - p0.y);
    const r = p0.r + alpha * (p1.r - p0.r);
    return { t: hoverT, y, r, e: r - y };
  }, [hoverT, visibleSamples, samples]);

  const yss = metrics.steadyStateValue;
  const hasStepMetrics =
    stability === 'stable' &&
    signal.type === 'step' &&
    yss !== null &&
    Math.abs(yss) > 1e-6;
  const settlingTolFrac = settlingBand === '2%' ? 0.02 : 0.05;
  const hasGainOffset =
    hasStepMetrics &&
    yss !== null &&
    Math.abs(yss - signal.amplitude) > 1e-6;
  const hasPlantGain = Math.abs(plant.b0) > 1e-9;

  const clipId = fullscreen ? 'to-fs-time-clip' : 'to-time-clip';

  return (
    <section
      aria-label="Time-Domain Response"
      className={`${
        fullscreen ? 'lg:col-span-7 min-h-[360px] lg:min-h-0 h-full' : 'h-full'
      } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden`}
    >
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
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
          {showStepSpecs && hasStepMetrics && (
            <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="text-violet-600 dark:text-violet-400">
                ● <Tex math="t_d" />
              </span>
              <span className="text-teal-600 dark:text-teal-400">
                ● <Tex math="t_r" />
              </span>
              {metrics.peakTime !== null && (
                <span className="text-rose-600 dark:text-rose-400">
                  ● <Tex math="t_p/M_p" />
                </span>
              )}
              <span className="text-emerald-600 dark:text-emerald-400">
                ● <Tex math="t_s" />
              </span>
            </span>
          )}
        </div>
      </div>

      {/* SVG Plot Stage */}
      <div className="relative flex-1 min-h-0 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
        <svg
          viewBox={`0 0 ${TW} ${TH}`}
          preserveAspectRatio="xMidYMid meet"
          className={`w-full ${
            fullscreen ? 'h-full' : 'h-auto'
          } block select-none cursor-crosshair`}
          onMouseMove={handleTimeHover}
          onMouseLeave={() => setHoverT(null)}
          role="img"
          aria-label="3rd-order time response chart"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            {txTicks.map((t) => (
              <line
                key={`tx-${t}`}
                x1={tToX(t)}
                y1={TPAD.top}
                x2={tToX(t)}
                y2={TPAD.top + TPLOT_H}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
              />
            ))}
            {tyTicks.map((y) => (
              <line
                key={`ty-${y}`}
                x1={TPAD.left}
                y1={tToY(y)}
                x2={TPAD.left + TPLOT_W}
                y2={tToY(y)}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
              />
            ))}

            {tToY(0) >= TPAD.top && tToY(0) <= TPAD.top + TPLOT_H && (
              <line
                x1={TPAD.left}
                y1={tToY(0)}
                x2={TPAD.left + TPLOT_W}
                y2={tToY(0)}
                className="stroke-slate-400 dark:stroke-slate-600"
                strokeWidth={1.25}
              />
            )}

            {/* Settling Tolerance Band */}
            {hasStepMetrics && yss !== null && (
              <rect
                x={TPAD.left}
                y={Math.min(
                  tToY(yss * (1 + settlingTolFrac)),
                  tToY(yss * (1 - settlingTolFrac))
                )}
                width={TPLOT_W}
                height={Math.max(
                  1,
                  Math.abs(
                    tToY(yss * (1 - settlingTolFrac)) - tToY(yss * (1 + settlingTolFrac))
                  )
                )}
                className="fill-emerald-500/12 dark:fill-emerald-400/12"
              />
            )}

            {/* Steady-State Reference Line when K != 1 or r(t) hidden */}
            {hasStepMetrics &&
              yss !== null &&
              showStepSpecs &&
              (!showRef || hasGainOffset) && (
                <line
                  x1={TPAD.left}
                  y1={tToY(yss)}
                  x2={TPAD.left + TPLOT_W}
                  y2={tToY(yss)}
                  strokeDasharray="4 4"
                  className="stroke-slate-400/70 dark:stroke-slate-500/70"
                  strokeWidth={1}
                />
              )}

            {/* Impulse Arrow at t=0 */}
            {showRef && signal.type === 'impulse' && (
              <g>
                <line
                  x1={tToX(0) + 1}
                  y1={tToY(0)}
                  x2={tToX(0) + 1}
                  y2={TPAD.top + 12}
                  strokeDasharray="3 2"
                  className="stroke-amber-600 dark:stroke-amber-400"
                  strokeWidth={2}
                />
                <polygon
                  points={`${tToX(0) + 1},${TPAD.top + 6} ${tToX(0) - 3},${
                    TPAD.top + 14
                  } ${tToX(0) + 5},${TPAD.top + 14}`}
                  className="fill-amber-600 dark:fill-amber-400"
                />
              </g>
            )}

            {/* Reference Input r(t) */}
            {rPath && (
              <path
                d={rPath}
                fill="none"
                strokeDasharray="6 4"
                className="stroke-amber-600/80 dark:stroke-amber-400/80"
                strokeWidth={1.75}
              />
            )}

            {/* System Output y(t) */}
            {yPath && (
              <path
                d={yPath}
                fill="none"
                className="stroke-sky-600 dark:stroke-sky-400"
                strokeWidth={2.25}
                strokeLinejoin="round"
              />
            )}

            {/* Step Transient Parameter Overlays (td, tr, tp, Mp, ts) */}
            {showStepSpecs && hasStepMetrics && yss !== null && hasPlantGain && (
              <g>
                {/* Rise Time tr (10% - 90%) */}
                {metrics.t10 !== null &&
                  metrics.t90 !== null &&
                  metrics.riseTime !== null &&
                  metrics.t90 <= tBounds.tMax &&
                  (() => {
                    const x10 = tToX(metrics.t10);
                    const x90 = tToX(metrics.t90);
                    const y10 = tToY(0.1 * yss);
                    const y90 = tToY(0.9 * yss);
                    const putRight = x90 + 6 <= TPAD.left + TPLOT_W - 68;
                    const labelX = putRight ? x90 + 6 : x10 - 6;
                    const labelY = Math.max(
                      TPAD.top + 12,
                      Math.min(TPAD.top + TPLOT_H - 6, y10 + 3)
                    );
                    return (
                      <g>
                        <line
                          x1={x90}
                          y1={y90}
                          x2={x90}
                          y2={y10}
                          strokeDasharray="3 2"
                          className="stroke-teal-600/75 dark:stroke-teal-400/75"
                          strokeWidth={1.25}
                        />
                        <line
                          x1={x10}
                          y1={y10}
                          x2={x90}
                          y2={y10}
                          className="stroke-teal-600 dark:stroke-teal-400"
                          strokeWidth={1.5}
                        />
                        <line
                          x1={x10}
                          y1={y10 - 4}
                          x2={x10}
                          y2={y10 + 4}
                          className="stroke-teal-600 dark:stroke-teal-400"
                          strokeWidth={1.5}
                        />
                        <line
                          x1={x90}
                          y1={y10 - 4}
                          x2={x90}
                          y2={y10 + 4}
                          className="stroke-teal-600 dark:stroke-teal-400"
                          strokeWidth={1.5}
                        />
                        <circle
                          cx={x10}
                          cy={y10}
                          r={3}
                          className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-950"
                          strokeWidth={1}
                        />
                        <circle
                          cx={x90}
                          cy={y90}
                          r={3}
                          className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-950"
                          strokeWidth={1}
                        />
                        <foreignObject
                          x={putRight ? labelX : labelX - 110}
                          y={labelY - 12}
                          width={110}
                          height={18}
                          className="pointer-events-none overflow-visible"
                        >
                          <div
                            className={`text-[10px] leading-none whitespace-nowrap text-teal-700 dark:text-teal-300 ${
                              putRight ? 'text-left' : 'text-right'
                            }`}
                          >
                            <Tex math={`t_r = ${fmt(metrics.riseTime, 2)}\\,\\text{s}`} />
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })()}

                {/* Delay Time td (50%) */}
                {stepDetails.delayTime !== null &&
                  stepDetails.delayTime <= tBounds.tMax &&
                  (() => {
                    const xTd = tToX(stepDetails.delayTime);
                    const yTd = tToY(0.5 * yss);
                    const yBase = Math.max(
                      TPAD.top,
                      Math.min(TPAD.top + TPLOT_H, tToY(0))
                    );
                    const putLeft = xTd - TPAD.left > 65;
                    const labelX = putLeft ? xTd - 7 : xTd + 7;
                    const labelY = Math.max(
                      TPAD.top + 12,
                      Math.min(TPAD.top + TPLOT_H - 6, yTd - 2)
                    );
                    return (
                      <g>
                        <line
                          x1={xTd}
                          y1={yBase}
                          x2={xTd}
                          y2={yTd}
                          strokeDasharray="3 2"
                          className="stroke-violet-600/75 dark:stroke-violet-400/75"
                          strokeWidth={1.25}
                        />
                        <circle
                          cx={xTd}
                          cy={yTd}
                          r={3.5}
                          className="fill-violet-600 dark:fill-violet-400 stroke-white dark:stroke-slate-950"
                          strokeWidth={1.25}
                        />
                        <foreignObject
                          x={putLeft ? labelX - 110 : labelX}
                          y={labelY - 12}
                          width={110}
                          height={18}
                          className="pointer-events-none overflow-visible"
                        >
                          <div
                            className={`text-[10px] leading-none whitespace-nowrap text-violet-700 dark:text-violet-300 ${
                              putLeft ? 'text-right' : 'text-left'
                            }`}
                          >
                            <Tex math={`t_d = ${fmt(stepDetails.delayTime, 2)}\\,\\text{s}`} />
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })()}

                {/* Peak Time tp & Maximum Overshoot Mp */}
                {metrics.peakTime !== null &&
                metrics.peakValue !== null &&
                metrics.peakTime <= tBounds.tMax ? (
                  (() => {
                    const xTp = tToX(metrics.peakTime);
                    const yPeak = tToY(metrics.peakValue);
                    const ySS = tToY(yss);
                    const yBase = Math.max(
                      TPAD.top,
                      Math.min(TPAD.top + TPLOT_H, tToY(0))
                    );
                    const putRight = xTp + 126 <= TPAD.left + TPLOT_W;
                    const labelX = putRight ? xTp + 7 : xTp - 7;
                    const labelY =
                      yss > 0
                        ? Math.max(TPAD.top + 13, yPeak - 6)
                        : Math.min(TPAD.top + TPLOT_H - 6, yPeak + 13);
                    return (
                      <g>
                        <line
                          x1={xTp}
                          y1={yBase}
                          x2={xTp}
                          y2={ySS}
                          strokeDasharray="3 2"
                          className="stroke-rose-500/55 dark:stroke-rose-400/55"
                          strokeWidth={1.15}
                        />
                        <line
                          x1={xTp}
                          y1={ySS}
                          x2={xTp}
                          y2={yPeak}
                          className="stroke-rose-600 dark:stroke-rose-400"
                          strokeWidth={1.6}
                        />
                        <line
                          x1={xTp - 4}
                          y1={ySS}
                          x2={xTp + 4}
                          y2={ySS}
                          className="stroke-rose-600 dark:stroke-rose-400"
                          strokeWidth={1.4}
                        />
                        <circle
                          cx={xTp}
                          cy={yPeak}
                          r={4}
                          className="fill-rose-600 dark:fill-rose-400 stroke-white dark:stroke-slate-950"
                          strokeWidth={1.5}
                        />
                        <foreignObject
                          x={putRight ? labelX : labelX - 165}
                          y={labelY - 12}
                          width={165}
                          height={18}
                          className="pointer-events-none overflow-visible"
                        >
                          <div
                            className={`text-[10px] leading-none whitespace-nowrap text-rose-700 dark:text-rose-300 ${
                              putRight ? 'text-left' : 'text-right'
                            }`}
                          >
                            <Tex
                              math={`t_p = ${fmt(metrics.peakTime, 2)}\\,\\text{s} \\cdot M_p = ${fmt(
                                metrics.percentOvershoot ?? 0,
                                1
                              )}\\%`}
                            />
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })()
                ) : (
                  <foreignObject
                    x={TPAD.left + TPLOT_W - 146}
                    y={Math.max(
                      TPAD.top + 2,
                      tToY(yss * (yss > 0 ? 1 + settlingTolFrac : 1 - settlingTolFrac)) - 17
                    )}
                    width={140}
                    height={18}
                    className="pointer-events-none overflow-visible"
                  >
                    <div className="text-[10px] leading-none text-right whitespace-nowrap text-slate-500 dark:text-slate-400">
                      <Tex math="M_p = 0\% \cdot t_p = \text{—}" />
                    </div>
                  </foreignObject>
                )}

                {/* Settling Time ts */}
                {metrics.settlingTime !== null &&
                  stepDetails.settlingY !== null &&
                  metrics.settlingTime <= tBounds.tMax &&
                  (() => {
                    const xTs = tToX(metrics.settlingTime);
                    const yTs = tToY(stepDetails.settlingY);
                    const yBase = Math.max(
                      TPAD.top,
                      Math.min(TPAD.top + TPLOT_H, tToY(0))
                    );
                    const putRight = xTs + 70 <= TPAD.left + TPLOT_W;
                    const labelX = putRight ? xTs + 6 : xTs - 6;
                    const labelY = Math.max(
                      TPAD.top + 14,
                      Math.min(TPAD.top + TPLOT_H - 8, tToY(0.72 * yss))
                    );
                    return (
                      <g>
                        <line
                          x1={xTs}
                          y1={yBase}
                          x2={xTs}
                          y2={yTs}
                          strokeDasharray="3 2"
                          className="stroke-emerald-600/80 dark:stroke-emerald-400/80"
                          strokeWidth={1.35}
                        />
                        <circle
                          cx={xTs}
                          cy={yTs}
                          r={3.5}
                          className="fill-emerald-600 dark:fill-emerald-400 stroke-white dark:stroke-slate-950"
                          strokeWidth={1.25}
                        />
                        <foreignObject
                          x={putRight ? labelX : labelX - 110}
                          y={labelY - 12}
                          width={110}
                          height={18}
                          className="pointer-events-none overflow-visible"
                        >
                          <div
                            className={`text-[10px] leading-none whitespace-nowrap text-emerald-700 dark:text-emerald-300 ${
                              putRight ? 'text-left' : 'text-right'
                            }`}
                          >
                            <Tex math={`t_s = ${fmt(metrics.settlingTime, 2)}\\,\\text{s}`} />
                          </div>
                        </foreignObject>
                      </g>
                    );
                  })()}
              </g>
            )}

            {/* Hover Probe Marker */}
            {hovered && (
              <g>
                <line
                  x1={tToX(hovered.t)}
                  y1={TPAD.top}
                  x2={tToX(hovered.t)}
                  y2={TPAD.top + TPLOT_H}
                  className="stroke-slate-500/70"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                {showRef && signal.type !== 'impulse' && (
                  <circle
                    cx={tToX(hovered.t)}
                    cy={tToY(hovered.r)}
                    r={3.5}
                    className="fill-amber-600 dark:fill-amber-400"
                  />
                )}
                <circle
                  cx={tToX(hovered.t)}
                  cy={tToY(hovered.y)}
                  r={4}
                  className="fill-sky-600 dark:fill-sky-400 stroke-white dark:stroke-slate-950"
                  strokeWidth={1.5}
                />
              </g>
            )}
          </g>

          {/* Outer Frame */}
          <rect
            x={TPAD.left}
            y={TPAD.top}
            width={TPLOT_W}
            height={TPLOT_H}
            fill="none"
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1}
          />

          {/* X & Y Ticks */}
          {txTicks.map((t) => (
            <text
              key={`lx-${t}`}
              x={tToX(t)}
              y={TPAD.top + TPLOT_H + 14}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              {fmt(t, 2)}
            </text>
          ))}
          {tyTicks.map((y) => (
            <text
              key={`ly-${y}`}
              x={TPAD.left - 6}
              y={tToY(y) + 3}
              textAnchor="end"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              {fmt(y, 2)}
            </text>
          ))}

          {/* Axis Labels */}
          <foreignObject
            x={TPAD.left + TPLOT_W / 2 - 60}
            y={TH - 20}
            width={120}
            height={18}
            className="pointer-events-none overflow-visible"
          >
            <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Time <Tex math="t\ (\text{s})" />
            </div>
          </foreignObject>
          <text
            x={14}
            y={TPAD.top + TPLOT_H / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`}
            className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]"
          >
            Amplitude
          </text>
        </svg>

        {/* Interactive Hover Readout Box */}
        <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
          {hovered ? (
            <>
              <Tex math={`t = ${fmtFixed(hovered.t, 2)}\\,\\text{s}`} />
              <span className="text-sky-700 dark:text-sky-400">
                <Tex math={`y = ${fmtFixed(hovered.y, 3)}`} />
              </span>
              {showRef && signal.type !== 'impulse' && (
                <>
                  <span className="text-amber-700 dark:text-amber-400">
                    <Tex math={`r = ${fmtFixed(hovered.r, 3)}`} />
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    <Tex math={`e = ${fmtFixed(hovered.e, 3)}`} />
                  </span>
                </>
              )}
            </>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              {diverged ? 'Response unbounded — clipped' : 'Hover chart to probe values'}
            </span>
          )}
        </div>
      </div>

      {/* Footer: Simulation Playback Controls + Summary Measurements */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
        <div className="flex items-center gap-1.5 shrink-0">
          {simState === 'running' ? (
            <button
              type="button"
              onClick={onPause}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-amber-500/50 bg-amber-50 hover:bg-amber-100 dark:bg-amber-500/15 dark:hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 transition-colors whitespace-nowrap"
            >
              <Pause className="w-3 h-3" />
              <span>Pause</span>
            </button>
          ) : simState === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-sky-600/40 bg-sky-600 hover:bg-sky-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 transition-colors whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              <span>Resume</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRun}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-sky-600/40 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              <span>Run</span>
            </button>
          )}
          <button
            type="button"
            onClick={onResetSim}
            title="Reset simulation view"
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400 ml-1">
            {signal.type === 'step' && stability === 'stable'
              ? (
                  <>
                    <Tex math={`\\pm ${settlingBand.replace('%', '\\%')}`} /> band
                  </>
                )
              : signal.type === 'impulse'
              ? 'Matrix expm solver'
              : 'RK4 state-space'}
          </span>
        </div>

        {hasStepMetrics && hasPlantGain && (
          <span className="text-slate-600 dark:text-slate-300">
            <Tex
              math={`${
                stepDetails.delayTime !== null
                  ? `t_d = ${fmtFixed(stepDetails.delayTime, 2)}\\,\\text{s}`
                  : 't_d = \\text{—}'
              } \\cdot ${
                metrics.riseTime !== null
                  ? `t_r = ${fmtFixed(metrics.riseTime, 2)}\\,\\text{s}`
                  : 't_r = \\text{—}'
              } \\cdot ${
                metrics.peakTime !== null
                  ? `t_p = ${fmtFixed(metrics.peakTime, 2)}\\,\\text{s}`
                  : 't_p = \\text{—}'
              } \\cdot ${
                metrics.percentOvershoot !== null
                  ? `M_p = ${fmtFixed(metrics.percentOvershoot, 1)}\\%`
                  : 'M_p = \\text{—}'
              }`}
            />{' '}
            ·{' '}
            <span className="text-emerald-700 dark:text-emerald-400">
              <Tex
                math={
                  metrics.settlingTime !== null
                    ? `t_s(${settlingBand.replace('%', '\\%')}) = ${fmtFixed(
                        metrics.settlingTime,
                        2
                      )}\\,\\text{s}`
                    : 't_s = \\text{—}'
                }
              />
            </span>
          </span>
        )}
      </div>
    </section>
  );
};
