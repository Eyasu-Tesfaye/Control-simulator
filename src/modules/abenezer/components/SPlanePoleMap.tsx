import React, { useMemo, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { CalculatedPole } from '../math/thirdOrderEngine';
import type { SystemInsights } from '../math/thirdOrderInsights';
import { fmt, formatComplexTex, Tex } from './Tex';

interface SPlanePoleMapProps {
  poles: CalculatedPole[];
  insights: SystemInsights;
  fullscreen?: boolean;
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

export const SPlanePoleMap: React.FC<SPlanePoleMapProps> = ({
  poles,
  insights,
  fullscreen = false,
}) => {
  const [sZoom, setSZoom] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ re: number; im: number }>({ re: 0, im: 0 });
  const [hoveredPoleId, setHoveredPoleId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragOriginRef = useRef<{
    clientX: number;
    clientY: number;
    startRe: number;
    startIm: number;
  } | null>(null);

  // s-Plane SVG Geometry matching 1st/2nd order modules
  const SW = 460;
  const SH = 330;
  const SPAD = { top: 26, right: 22, bottom: 36, left: 46 };
  const SPLOT_W = SW - SPAD.left - SPAD.right;
  const SPLOT_H = SH - SPAD.top - SPAD.bottom;

  const sBounds = useMemo(() => {
    const hasRhp = poles.some((p) => p.re > 0.05);
    const lhpFrac = hasRhp ? 0.5 : 0.76;
    const rhpFrac = 1 - lhpFrac;
    const aspect = SPLOT_W / SPLOT_H;
    let minRe = -4.5;
    let maxRe = 1.5;
    let maxIm = 3.0;
    for (const p of poles) {
      minRe = Math.min(minRe, p.re - 1.3);
      maxRe = Math.max(maxRe, p.re + 1.0);
      maxIm = Math.max(maxIm, Math.abs(p.im) + 1.2);
    }
    const neededSpanX = Math.max(Math.abs(minRe) / lhpFrac, Math.max(1.5, maxRe) / rhpFrac, 6);
    const halfSpanY = Math.max(maxIm, neededSpanX / (2 * aspect), 2.5) / sZoom;
    const totalSpanX = 2 * halfSpanY * aspect;
    return {
      xMin: -totalSpanX * lhpFrac + panOffset.re,
      xMax: totalSpanX * rhpFrac + panOffset.re,
      yMin: -halfSpanY + panOffset.im,
      yMax: halfSpanY + panOffset.im,
    };
  }, [poles, sZoom, panOffset, SPLOT_W, SPLOT_H]);

  const sToX = (re: number) =>
    SPAD.left + ((re - sBounds.xMin) / (sBounds.xMax - sBounds.xMin)) * SPLOT_W;
  const sToY = (im: number) =>
    SPAD.top + ((sBounds.yMax - im) / (sBounds.yMax - sBounds.yMin)) * SPLOT_H;

  const sOriginX = sToX(0);
  const sOriginY = sToY(0);
  const sClampedZeroX = Math.max(SPAD.left, Math.min(SPAD.left + SPLOT_W, sOriginX));
  const sxTicks = useMemo(() => niceTicks(sBounds.xMin, sBounds.xMax, 5), [sBounds]);
  const syTicks = useMemo(() => niceTicks(sBounds.yMin, sBounds.yMax, 5), [sBounds]);

  // Deduplicate overlapping poles for clean coordinate badges while keeping all 3 in the footer
  const uniquePolesForPlot = useMemo(() => {
    const out: CalculatedPole[] = [];
    for (const p of poles) {
      const exists = out.some(
        (q) => Math.abs(q.re - p.re) < 1e-4 && Math.abs(q.im - p.im) < 1e-4
      );
      if (!exists) out.push(p);
    }
    return out;
  }, [poles]);

  // Damping angle & omega_n circle when a complex conjugate pair exists
  const complexDyn = insights.complexDynamics;
  const showRays =
    complexDyn !== null &&
    complexDyn.omegaNCalc > 1e-5 &&
    complexDyn.dampingAngleDeg !== null &&
    complexDyn.dampingAngleDeg > 1;
  const thetaRad =
    showRays && complexDyn?.dampingAngleDeg !== null
      ? (complexDyn!.dampingAngleDeg * Math.PI) / 180
      : 0;
  const rayLen = Math.hypot(sBounds.xMax - sBounds.xMin, sBounds.yMax - sBounds.yMin);
  const arcR = 28;

  const hoveredPole = poles.find((p) => p.id === hoveredPoleId) ?? null;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragOriginRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      startRe: panOffset.re,
      startIm: panOffset.im,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDragging || !dragOriginRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scaleX = SW / rect.width;
    const scaleY = SH / rect.height;
    const dxSvg = (e.clientX - dragOriginRef.current.clientX) * scaleX;
    const dySvg = (e.clientY - dragOriginRef.current.clientY) * scaleY;
    const dRe = -(dxSvg / SPLOT_W) * (sBounds.xMax - sBounds.xMin);
    const dIm = (dySvg / SPLOT_H) * (sBounds.yMax - sBounds.yMin);
    setPanOffset({
      re: dragOriginRef.current.startRe + dRe,
      im: dragOriginRef.current.startIm + dIm,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isDragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }
    }
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const clipId = fullscreen ? 'to-fs-splane-clip' : 'to-splane-clip';

  return (
    <section
      aria-label="Complex s-Plane Pole Map"
      className={`${
        fullscreen ? 'lg:col-span-5 min-h-[360px] lg:min-h-0 h-full' : 'h-full'
      } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden`}
    >
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Complex <Tex math="s" />-Plane Pole Map
          </h2>
          <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>× Real</span>
            <span>⊗ Pair</span>
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setSZoom((z) => Math.min(6, Number((z * 1.25).toFixed(2))))}
            aria-label="Zoom in s-plane"
            title="Zoom in"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSZoom((z) => Math.max(0.25, Number((z / 1.25).toFixed(2))))}
            aria-label="Zoom out s-plane"
            title="Zoom out"
            className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSZoom(1);
              setPanOffset({ re: 0, im: 0 });
            }}
            aria-label="Reset s-plane view"
            title="Reset zoom & pan"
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
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full ${
            fullscreen ? 'h-full' : 'h-auto'
          } block select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          role="img"
          aria-label="3rd-order complex s-plane pole map"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            {/* LHP / RHP shading */}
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

            {/* Gridlines */}
            {sxTicks.map((t) => (
              <line
                key={`gx-${t}`}
                x1={sToX(t)}
                y1={SPAD.top}
                x2={sToX(t)}
                y2={SPAD.top + SPLOT_H}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
              />
            ))}
            {syTicks.map((t) => (
              <line
                key={`gy-${t}`}
                x1={SPAD.left}
                y1={sToY(t)}
                x2={SPAD.left + SPLOT_W}
                y2={sToY(t)}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
              />
            ))}

            {/* Natural frequency circle & damping rays for complex conjugate pair */}
            {complexDyn && complexDyn.omegaNCalc > 1e-5 && (
              <circle
                cx={sOriginX}
                cy={sOriginY}
                r={Math.abs(sToX(complexDyn.omegaNCalc) - sOriginX)}
                fill="none"
                strokeDasharray="4 4"
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth={1.15}
              />
            )}
            {showRays && complexDyn && (
              <g>
                <line
                  x1={sOriginX}
                  y1={sOriginY}
                  x2={sToX(-rayLen * Math.cos(thetaRad))}
                  y2={sToY(rayLen * Math.sin(thetaRad))}
                  strokeDasharray="5 3"
                  className="stroke-amber-600/55 dark:stroke-amber-400/55"
                  strokeWidth={1.15}
                />
                <line
                  x1={sOriginX}
                  y1={sOriginY}
                  x2={sToX(-rayLen * Math.cos(thetaRad))}
                  y2={sToY(-rayLen * Math.sin(thetaRad))}
                  strokeDasharray="5 3"
                  className="stroke-amber-600/55 dark:stroke-amber-400/55"
                  strokeWidth={1.15}
                />
                {complexDyn.sigma <= 1e-6 && (
                  <path
                    d={`M ${sOriginX - arcR} ${sOriginY} A ${arcR} ${arcR} 0 0 1 ${
                      sOriginX - arcR * Math.cos(thetaRad)
                    } ${sOriginY - arcR * Math.sin(thetaRad)}`}
                    fill="none"
                    className="stroke-amber-600 dark:stroke-amber-400"
                    strokeWidth={1.4}
                  />
                )}
              </g>
            )}

            {/* Real & Imaginary Axes */}
            {sOriginY >= SPAD.top && sOriginY <= SPAD.top + SPLOT_H && (
              <line
                x1={SPAD.left}
                y1={sOriginY}
                x2={SPAD.left + SPLOT_W}
                y2={sOriginY}
                className="stroke-slate-400 dark:stroke-slate-600"
                strokeWidth={1.5}
              />
            )}
            {sOriginX >= SPAD.left && sOriginX <= SPAD.left + SPLOT_W && (
              <line
                x1={sOriginX}
                y1={SPAD.top}
                x2={sOriginX}
                y2={SPAD.top + SPLOT_H}
                className="stroke-slate-500"
                strokeWidth={1.75}
              />
            )}

            {/* Region labels */}
            {sClampedZeroX - SPAD.left > 75 && (
              <text
                x={SPAD.left + 8}
                y={SPAD.top + 14}
                className="fill-sky-700/80 dark:fill-sky-300/80 font-mono text-[10px]"
              >
                LHP · Stable
              </text>
            )}
            {SPAD.left + SPLOT_W - sClampedZeroX > 85 && (
              <text
                x={SPAD.left + SPLOT_W - 8}
                y={SPAD.top + 14}
                textAnchor="end"
                className="fill-rose-700/80 dark:fill-rose-300/80 font-mono text-[10px]"
              >
                RHP · Unstable
              </text>
            )}

            {/* All calculated poles with distinct markers for Real vs Complex Conjugate Pair */}
            {uniquePolesForPlot.map((p, idx) => {
              const px = sToX(p.re);
              const py = sToY(p.im);
              const isRhp = p.region === 'RHP';
              const isJw = p.region === 'Imaginary Axis';
              const strokeCls = isRhp
                ? 'stroke-rose-600 dark:stroke-rose-400'
                : isJw
                ? 'stroke-amber-600 dark:stroke-amber-400'
                : p.isComplex
                ? 'stroke-violet-600 dark:stroke-violet-400'
                : 'stroke-sky-600 dark:stroke-sky-400';
              const fillTextCls = isRhp
                ? 'fill-rose-700 dark:fill-rose-300'
                : isJw
                ? 'fill-amber-700 dark:fill-amber-300'
                : p.isComplex
                ? 'fill-violet-700 dark:fill-violet-300'
                : 'fill-sky-700 dark:fill-sky-300';
              const textCls = isRhp
                ? 'text-rose-700 dark:text-rose-300'
                : isJw
                ? 'text-amber-700 dark:text-amber-300'
                : p.isComplex
                ? 'text-violet-700 dark:text-violet-300'
                : 'text-sky-700 dark:text-sky-300';

              const isHovered = hoveredPoleId === p.id;
              const arm = isHovered ? 6.5 : 5.2;

              // Offset real-pole coordinate labels above/below alternately if multiple real poles exist
              const realIdx = uniquePolesForPlot
                .filter((q) => !q.isComplex)
                .findIndex((q) => q.id === p.id);
              const coordLabel = p.isComplex
                ? `${fmt(p.re, 2)}${p.im >= 0 ? '+' : '-'}${fmt(Math.abs(p.im), 2)}j`
                : `${fmt(p.re, 2)}`;

              const labelDy = p.isComplex
                ? p.im >= 0
                  ? -12
                  : 18
                : realIdx % 2 === 0
                ? -11
                : 17;
              const alignRight = px > SPAD.left + SPLOT_W - 65;

              return (
                <g
                  key={p.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredPoleId(p.id)}
                  onMouseLeave={() => setHoveredPoleId(null)}
                >
                  <circle cx={px} cy={py} r={13} fill="transparent" />
                  {isHovered && (
                    <circle
                      cx={px}
                      cy={py}
                      r={11}
                      className="fill-sky-500/10 stroke-sky-500/45"
                      strokeWidth={1}
                    />
                  )}
                  {/* Complex conjugate pair gets an outer ring (⊗) to distinguish from real poles (×) */}
                  {p.isComplex && (
                    <circle
                      cx={px}
                      cy={py}
                      r={arm + 2.8}
                      fill="none"
                      className={strokeCls}
                      strokeWidth={1.5}
                    />
                  )}
                  <line
                    x1={px - arm}
                    y1={py - arm}
                    x2={px + arm}
                    y2={py + arm}
                    className={strokeCls}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                  />
                  <line
                    x1={px - arm}
                    y1={py + arm}
                    x2={px + arm}
                    y2={py - arm}
                    className={strokeCls}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                  />

                  {/* Numerical pole coordinate label */}
                  <text
                    x={alignRight ? px - 9 : px + 9}
                    y={py + labelDy}
                    textAnchor={alignRight ? 'end' : 'start'}
                    className={`${fillTextCls} font-mono text-[9.5px] font-medium pointer-events-none`}
                  >
                    {coordLabel}
                    {p.multiplicity > 1 ? ` (×${p.multiplicity})` : ''}
                  </text>

                  {p.multiplicity > 1 && idx >= 0 && (
                    <foreignObject
                      x={px + 8}
                      y={py - 18}
                      width={36}
                      height={16}
                      className="pointer-events-none overflow-visible hidden"
                    >
                      <div className={`text-[10px] leading-none font-semibold whitespace-nowrap ${textCls}`}>
                        <Tex math={`\\times ${p.multiplicity}`} />
                      </div>
                    </foreignObject>
                  )}
                </g>
              );
            })}
          </g>

          {/* Plot Border */}
          <rect
            x={SPAD.left}
            y={SPAD.top}
            width={SPLOT_W}
            height={SPLOT_H}
            fill="none"
            className="stroke-slate-300 dark:stroke-slate-700"
            strokeWidth={1}
          />

          {/* Axis Ticks */}
          {sxTicks.map((t) => (
            <text
              key={`lx-${t}`}
              x={sToX(t)}
              y={SPAD.top + SPLOT_H + 14}
              textAnchor="middle"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              {fmt(t, 1)}
            </text>
          ))}
          {syTicks.map((t) => (
            <text
              key={`ly-${t}`}
              x={SPAD.left - 6}
              y={sToY(t) + 3}
              textAnchor="end"
              className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
            >
              {t === 0 ? '0' : `${fmt(t, 1)}j`}
            </text>
          ))}

          {/* Axis Titles */}
          <foreignObject
            x={SPAD.left + SPLOT_W / 2 - 90}
            y={SH - 20}
            width={180}
            height={18}
            className="pointer-events-none overflow-visible"
          >
            <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
              <Tex math="\operatorname{Re}(s) - \sigma\ (\text{rad/s})" />
            </div>
          </foreignObject>
          <g transform={`translate(14, ${SPAD.top + SPLOT_H / 2}) rotate(-90)`}>
            <foreignObject
              x={-65}
              y={-8}
              width={130}
              height={16}
              className="pointer-events-none overflow-visible"
            >
              <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                <Tex math="\operatorname{Im}(s) - j\omega" />
              </div>
            </foreignObject>
          </g>
        </svg>

        {hoveredPole && (
          <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs text-slate-800 dark:text-slate-100 shadow-sm">
            <Tex
              math={`${hoveredPole.label} = ${formatComplexTex(hoveredPole)}${
                hoveredPole.multiplicity > 1 ? `\\ (\\times ${hoveredPole.multiplicity})` : ''
              }`}
            />
            <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
              · {hoveredPole.region}
            </span>
          </div>
        )}
      </div>

      {/* Exact Pole Values Footer */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs shrink-0">
        <span className="text-slate-500 dark:text-slate-400">Poles:</span>
        {poles.map((p, i) => (
          <span
            key={p.id}
            className={
              p.region === 'RHP'
                ? 'text-rose-600 dark:text-rose-400'
                : p.region === 'Imaginary Axis'
                ? 'text-amber-600 dark:text-amber-400'
                : p.isComplex
                ? 'text-violet-700 dark:text-violet-400'
                : 'text-sky-700 dark:text-sky-400'
            }
          >
            <Tex math={`s_{${i + 1}} = ${formatComplexTex(p)}`} />
          </span>
        ))}
      </div>
    </section>
  );
};
