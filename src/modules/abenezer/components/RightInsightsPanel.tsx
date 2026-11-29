import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { CalculatedPole, ModalContribution } from '../math/thirdOrderEngine';
import type { SystemInsights } from '../math/thirdOrderInsights';
import { fmt, fmtFixed, formatComplexTex, Tex } from './Tex';

interface RightInsightsPanelProps {
  poles: CalculatedPole[];
  modalContributions: ModalContribution[];
  insights: SystemInsights;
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

export const RightInsightsPanel: React.FC<RightInsightsPanelProps> = ({
  poles,
  modalContributions,
  insights,
}) => {
  const [sZoom, setSZoom] = useState<number>(1);
  const [hoveredPoleId, setHoveredPoleId] = useState<string | null>(null);

  // s-Plane SVG Geometry
  const SW = 360;
  const SH = 230;
  const SPAD = { top: 20, right: 16, bottom: 28, left: 38 };
  const SPLOT_W = SW - SPAD.left - SPAD.right;
  const SPLOT_H = SH - SPAD.top - SPAD.bottom;

  const sBounds = useMemo(() => {
    const hasRhp = poles.some((p) => p.re > 0.05);
    const lhpFrac = hasRhp ? 0.52 : 0.76;
    const rhpFrac = 1 - lhpFrac;
    const aspect = SPLOT_W / SPLOT_H;
    let minRe = -4.5;
    let maxRe = 1.5;
    let maxIm = 3.0;
    for (const p of poles) {
      minRe = Math.min(minRe, p.re - 1.2);
      maxRe = Math.max(maxRe, p.re + 1.0);
      maxIm = Math.max(maxIm, Math.abs(p.im) + 1.2);
    }
    const neededSpanX = Math.max(Math.abs(minRe) / lhpFrac, Math.max(1.5, maxRe) / rhpFrac, 6);
    const halfSpanY = Math.max(maxIm, neededSpanX / (2 * aspect), 2.5) / sZoom;
    const totalSpanX = 2 * halfSpanY * aspect;
    return {
      xMin: -totalSpanX * lhpFrac,
      xMax: totalSpanX * rhpFrac,
      yMin: -halfSpanY,
      yMax: halfSpanY,
    };
  }, [poles, sZoom, SPLOT_W, SPLOT_H]);

  const sToX = (re: number) => SPAD.left + ((re - sBounds.xMin) / (sBounds.xMax - sBounds.xMin)) * SPLOT_W;
  const sToY = (im: number) => SPAD.top + ((sBounds.yMax - im) / (sBounds.yMax - sBounds.yMin)) * SPLOT_H;
  const sOriginX = sToX(0);
  const sOriginY = sToY(0);
  const sClampedZeroX = Math.max(SPAD.left, Math.min(SPAD.left + SPLOT_W, sOriginX));
  const sxTicks = useMemo(() => niceTicks(sBounds.xMin, sBounds.xMax, 5), [sBounds]);
  const syTicks = useMemo(() => niceTicks(sBounds.yMin, sBounds.yMax, 4), [sBounds]);

  const hoveredPole = poles.find((p) => p.id === hoveredPoleId) ?? null;

  const stabilityTone =
    insights.stability === 'stable'
      ? {
          wrap: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60',
          title: 'text-emerald-800 dark:text-emerald-300',
          Icon: CheckCircle2,
        }
      : insights.stability === 'marginally-stable'
      ? {
          wrap: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60',
          title: 'text-amber-800 dark:text-amber-300',
          Icon: Info,
        }
      : {
          wrap: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60',
          title: 'text-rose-800 dark:text-rose-300',
          Icon: AlertTriangle,
        };

  const StabilityIcon = stabilityTone.Icon;

  return (
    <aside
      aria-label="Analysis and Pole Insights"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Analysis &amp; Insights
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          3 Poles
        </span>
      </div>

      <div className="p-4 space-y-4 flex-1 overflow-y-auto">
        {/* B. Stability Analysis */}
        <section className={`p-3 rounded-md border space-y-1.5 ${stabilityTone.wrap}`}>
          <div className={`flex items-center gap-1.5 text-xs font-semibold ${stabilityTone.title}`}>
            <StabilityIcon className="w-4 h-4 shrink-0" />
            <span>Stability: {insights.stabilityLabel}</span>
          </div>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            {insights.stabilityReason}
          </p>
        </section>

        {/* Interactive Complex s-Plane Pole Map */}
        <section className="border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Complex <Tex math="s" />-Plane Pole Map
            </h3>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => setSZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))}
                aria-label="Zoom in s-plane"
                className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSZoom((z) => Math.max(0.35, Number((z / 1.25).toFixed(2))))}
                aria-label="Zoom out s-plane"
                className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSZoom(1)}
                aria-label="Reset s-plane zoom"
                className="p-1 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="relative p-1.5 bg-slate-50/50 dark:bg-[#0B0E17]/60">
            <svg
              viewBox={`0 0 ${SW} ${SH}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="Third-order complex s-plane pole map"
            >
              <defs>
                <clipPath id="to-splane-clip">
                  <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} />
                </clipPath>
              </defs>
              <g clipPath="url(#to-splane-clip)">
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
                  <line
                    key={`sx-${t}`}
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
                    key={`sy-${t}`}
                    x1={SPAD.left}
                    y1={sToY(t)}
                    x2={SPAD.left + SPLOT_W}
                    y2={sToY(t)}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeWidth={1}
                  />
                ))}
                {/* Real & Imaginary axes */}
                <line
                  x1={SPAD.left}
                  y1={sOriginY}
                  x2={SPAD.left + SPLOT_W}
                  y2={sOriginY}
                  className="stroke-slate-400 dark:stroke-slate-600"
                  strokeWidth={1.25}
                />
                {sOriginX >= SPAD.left && sOriginX <= SPAD.left + SPLOT_W && (
                  <line
                    x1={sOriginX}
                    y1={SPAD.top}
                    x2={sOriginX}
                    y2={SPAD.top + SPLOT_H}
                    className="stroke-slate-500"
                    strokeWidth={1.5}
                  />
                )}

                {/* Damping angle rays from origin to complex poles */}
                {insights.complexDynamics &&
                  poles
                    .filter((p) => p.isComplex)
                    .map((p) => (
                      <line
                        key={`ray-${p.id}`}
                        x1={sOriginX}
                        y1={sOriginY}
                        x2={sToX(p.re)}
                        y2={sToY(p.im)}
                        strokeDasharray="4 3"
                        className="stroke-amber-600/55 dark:stroke-amber-400/55"
                        strokeWidth={1.2}
                      />
                    ))}

                {/* Region watermarks inside plot */}
                {sClampedZeroX - SPAD.left > 56 && (
                  <text
                    x={SPAD.left + 6}
                    y={SPAD.top + 12}
                    className="fill-sky-700/80 dark:fill-sky-300/80 font-mono text-[9px]"
                  >
                    LHP
                  </text>
                )}
                {SPAD.left + SPLOT_W - sClampedZeroX > 56 && (
                  <text
                    x={SPAD.left + SPLOT_W - 6}
                    y={SPAD.top + 12}
                    textAnchor="end"
                    className="fill-rose-700/80 dark:fill-rose-300/80 font-mono text-[9px]"
                  >
                    RHP
                  </text>
                )}

                {/* Pole markers */}
                {poles.map((p) => {
                  const px = sToX(p.re);
                  const py = sToY(p.im);
                  const colorClass =
                    p.region === 'LHP'
                      ? 'stroke-sky-600 dark:stroke-sky-400'
                      : p.region === 'Imaginary Axis'
                      ? 'stroke-amber-600 dark:stroke-amber-400'
                      : 'stroke-rose-600 dark:stroke-rose-400';

                  return (
                    <g
                      key={p.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredPoleId(p.id)}
                      onMouseLeave={() => setHoveredPoleId(null)}
                    >
                      <circle cx={px} cy={py} r={10} fill="transparent" />
                      {hoveredPoleId === p.id && (
                        <circle
                          cx={px}
                          cy={py}
                          r={8}
                          className="fill-sky-500/10 stroke-sky-500/50"
                          strokeWidth={1}
                        />
                      )}
                      <line
                        x1={px - 5}
                        y1={py - 5}
                        x2={px + 5}
                        y2={py + 5}
                        className={colorClass}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                      />
                      <line
                        x1={px - 5}
                        y1={py + 5}
                        x2={px + 5}
                        y2={py - 5}
                        className={colorClass}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                      />
                      {p.multiplicity > 1 && (
                        <text
                          x={px + 7}
                          y={py - 6}
                          className="fill-slate-700 dark:fill-slate-200 font-mono text-[9px] font-semibold"
                        >
                          ×{p.multiplicity}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              <rect
                x={SPAD.left}
                y={SPAD.top}
                width={SPLOT_W}
                height={SPLOT_H}
                fill="none"
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth={1}
              />

              {sxTicks.map((t) => (
                <text
                  key={`lx-${t}`}
                  x={sToX(t)}
                  y={SPAD.top + SPLOT_H + 12}
                  textAnchor="middle"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[9px]"
                >
                  {fmt(t, 1)}
                </text>
              ))}
              {syTicks.map((t) => (
                <text
                  key={`ly-${t}`}
                  x={SPAD.left - 5}
                  y={sToY(t) + 3}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 font-mono text-[9px]"
                >
                  {t === 0 ? '0' : `${fmt(t, 1)}j`}
                </text>
              ))}
              <text
                x={SPAD.left + SPLOT_W / 2}
                y={SH - 4}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[9px]"
              >
                Re(s) — σ (rad/s)
              </text>
            </svg>

            {hoveredPole && (
              <div className="absolute top-2.5 left-12 pointer-events-none px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] text-slate-800 dark:text-slate-100 shadow-xs">
                <Tex math={`${hoveredPole.label} = ${formatComplexTex(hoveredPole)}`} />
              </div>
            )}
          </div>
        </section>

        {/* A. Pole Classification */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Pole Classification
          </h3>
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md overflow-hidden">
            {poles.map((p) => (
              <div key={p.id} className="p-2.5 bg-slate-50/40 dark:bg-slate-900/30 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Tex math={`${p.label} = ${formatComplexTex(p)}`} />
                    {p.multiplicity > 1 && (
                      <span className="ml-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        (mult. {p.multiplicity})
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[11px] font-medium whitespace-nowrap ${
                      p.region === 'LHP'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : p.region === 'Imaginary Axis'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {p.region}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums">
                  <span>Re: {fmtFixed(p.re, 3)}</span>
                  <span>Im: {fmtFixed(p.im, 3)}</span>
                  <span>Type: {p.isComplex ? 'Complex' : 'Real'}</span>
                  <span>|Re|: {fmtFixed(p.distanceToImagAxis, 3)}</span>
                  <span className="col-span-2">
                    Conjugate pair: {p.isComplex ? 'Yes' : 'No'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* D. Damping & Oscillation Analysis */}
        <section className="p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Damping &amp; Oscillation Analysis (From Poles)
          </h3>
          {insights.complexDynamics ? (
            <>
              <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Damping Ratio <Tex math="\zeta_{\text{calc}}" />
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {fmtFixed(insights.complexDynamics.zetaCalc, 4)}
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Nat. Freq <Tex math="\omega_{n,\text{calc}}" />
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {fmtFixed(insights.complexDynamics.omegaNCalc, 3)} rad/s
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Damped Freq <Tex math="\omega_d" />
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {fmtFixed(insights.complexDynamics.omegaD, 3)} rad/s
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-sans">
                    Damping Angle <Tex math="\theta" />
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {insights.complexDynamics.dampingAngleDeg !== null
                      ? `${fmtFixed(insights.complexDynamics.dampingAngleDeg, 1)}°`
                      : '—'}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {insights.complexDynamics.sourceNote}
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              No complex conjugate poles exist for the current parameters (all three roots are real), so damped oscillation frequency ωd = 0 rad/s and the natural modes are purely exponential.
            </p>
          )}
        </section>

        {/* E. Third-Pole Dominance & Modal Residues */}
        <section className="p-3 rounded-md border border-slate-200 dark:border-slate-800 space-y-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Third-Pole Dominance &amp; Modal Residues
          </h3>
          <div className="text-xs font-medium text-sky-800 dark:text-sky-300">
            {insights.thirdPoleDominance.headline}
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {insights.thirdPoleDominance.detail}
          </p>

          {modalContributions.length > 0 && (
            <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Modal Residue Weights
              </div>
              {modalContributions.map((m) => (
                <div
                  key={m.poleLabel}
                  className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300"
                >
                  <span className="truncate">
                    <Tex math={m.poleLabel} /> ({m.isComplexPair ? 'pair' : m.multiplicity > 1 ? `×${m.multiplicity}` : 'real'})
                  </span>
                  <span className="shrink-0">
                    {m.relativeStepShare !== null
                      ? `Step ${(m.relativeStepShare * 100).toFixed(1)}% · Imp ${(m.relativeImpulseShare * 100).toFixed(1)}%`
                      : `Imp ${(m.relativeImpulseShare * 100).toFixed(1)}%`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* C. Dynamic Pole-to-Response Interpretation */}
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Pole-to-Response Interpretation
          </h3>
          <div className="space-y-2">
            {insights.interpretations.map((item) => (
              <div
                key={item.title}
                className="p-2.5 rounded-md bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-800 space-y-1"
              >
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {item.title}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
};
