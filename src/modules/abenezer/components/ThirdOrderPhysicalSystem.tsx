import React, { useMemo } from 'react';
import type {
  InputSignalConfig,
  ModeAParams,
  ModeBParams,
  ModelMode,
  PolynomialPlant,
  SimSample,
} from '../math/thirdOrderEngine';
import type { SystemInsights } from '../math/thirdOrderInsights';
import type { SimRunState } from './TimeResponseChart';
import { fmt, fmtFixed } from './Tex';

interface ThirdOrderPhysicalSystemProps {
  plant: PolynomialPlant;
  mode: ModelMode;
  modeAParams: ModeAParams;
  modeBParams: ModeBParams;
  insights: SystemInsights;
  signal: InputSignalConfig;
  samples: SimSample[];
  tSim: number;
  simState: SimRunState;
  playbackT: number;
  externalHoverT: number | null;
  fullscreen?: boolean;
}

export const ThirdOrderPhysicalSystem: React.FC<ThirdOrderPhysicalSystemProps> = ({
  plant,
  mode,
  modeAParams,
  samples,
  tSim,
  simState,
  playbackT,
  externalHoverT,
  fullscreen = false,
}) => {
  // Follow graph hover if active, otherwise track main simulation playback time (or steady-state tSim when ready)
  const activeT =
    externalHoverT !== null
      ? externalHoverT
      : simState === 'running' || simState === 'paused' || simState === 'completed'
      ? playbackT
      : tSim;

  const syncBadge =
    externalHoverT !== null
      ? 'Hover Probe'
      : simState === 'running'
      ? 'Playing'
      : simState === 'paused'
      ? 'Paused'
      : simState === 'completed'
      ? 'Completed'
      : 'Synced with Graph';

  // Interpolate state sample at activeT
  const currentSample = useMemo<SimSample>(() => {
    if (samples.length === 0) return { t: 0, y: 0, r: 0, e: 0 };
    const tClamped = Math.max(0, Math.min(tSim, activeT));
    const maxT = samples[samples.length - 1].t;
    const frac = (tClamped / Math.max(1e-9, maxT)) * (samples.length - 1);
    const i0 = Math.max(0, Math.min(samples.length - 1, Math.floor(frac)));
    const i1 = Math.max(0, Math.min(samples.length - 1, i0 + 1));
    const p0 = samples[i0];
    const p1 = samples[i1];
    const alpha = p1.t > p0.t ? (tClamped - p0.t) / (p1.t - p0.t) : 0;
    const y = p0.y + alpha * (p1.y - p0.y);
    const r = p0.r + alpha * (p1.r - p0.r);
    return { t: tClamped, y, r, e: r - y };
  }, [samples, activeT, tSim]);

  // Physical parameter equivalents (assuming mass m = 1 kg for 2nd order subsystem)
  const isModeA = mode === 'modeA';
  const wn = isModeA ? modeAParams.wn : Math.sqrt(Math.max(1e-4, plant.a1));
  const zeta = isModeA ? modeAParams.zeta : plant.a2 / (2 * Math.max(1e-4, wn));
  const p3 = isModeA ? modeAParams.p3 : Math.max(0.1, plant.a0 / Math.max(1e-4, wn * wn));
  const tau3 = p3 > 1e-4 ? 1 / p3 : Infinity;
  const kSpring = wn * wn;
  const cDamper = 2 * zeta * wn;

  // Visual layout constants
  const VW = 560;
  const VH = 150;

  // Max amplitude normalization for SVG displacement
  const maxAbsY = useMemo(() => {
    let m = 1.2;
    for (const s of samples) {
      if (Number.isFinite(s.y) && Math.abs(s.y) > m && Math.abs(s.y) < 1e4) {
        m = Math.abs(s.y);
      }
    }
    return Math.max(1, m);
  }, [samples]);

  // Displacement mapped to pixels (-75px to +75px around neutral x = 390)
  const cartNeutralX = 390;
  const cartTravelScale = 65 / maxAbsY;
  const cartOffset = Math.max(-75, Math.min(75, currentSample.y * cartTravelScale));
  const cartX = cartNeutralX + cartOffset;
  const cartW = 64;
  const cartH = 36;
  const cartY = 56;

  // Actuator Lag Stage (Piston): maps input r(t) filtered by tau3
  const actuatorPressure = currentSample.r !== 0 ? Math.tanh(currentSample.r / 2) : 0;
  const actuatorRodX = 175 + Math.max(-25, Math.min(25, actuatorPressure * 22));

  // Dynamic spring zig-zag path generator
  const springStart = 230;
  const springEnd = cartX;
  const springCoils = 7;
  const springLength = Math.max(25, springEnd - springStart);
  const coilW = springLength / (springCoils * 2);
  const springY = cartY + 11;
  const springH = 8;

  const springPath = useMemo(() => {
    let d = `M ${springStart} ${springY}`;
    for (let i = 0; i < springCoils; i++) {
      const xPeak1 = springStart + (2 * i + 0.5) * coilW;
      const xPeak2 = springStart + (2 * i + 1.5) * coilW;
      d += ` L ${xPeak1.toFixed(1)} ${springY - springH} L ${xPeak2.toFixed(1)} ${springY + springH}`;
    }
    d += ` L ${springEnd} ${springY}`;
    return d;
  }, [springStart, springEnd, springCoils, coilW, springY, springH]);

  // Dashpot damper coordinates
  const damperY = cartY + 26;
  const cylEndX = 310;
  const pistonRodX = cartX;

  return (
    <section
      aria-label="Physical Analogous System"
      className={`${
        fullscreen ? 'lg:col-span-5 min-h-[360px] lg:min-h-0 h-full' : ''
      } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden flex flex-col`}
    >
      <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-900/40 shrink-0">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              simState === 'running'
                ? 'bg-emerald-500 animate-pulse'
                : externalHoverT !== null
                ? 'bg-sky-500'
                : 'bg-slate-400'
            }`}
          />
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
            {fullscreen
              ? 'Physical Analogous System'
              : 'Physical System Analogy: Hydraulic Servo Actuator Driving Mass-Spring-Damper'}
          </h3>
        </div>

        {/* Synchronized Status Readout (follows graph above) */}
        <div className="flex items-center gap-2 font-mono text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-sans font-medium text-slate-600 dark:text-slate-300">
            {syncBadge}
          </span>
          <span className="tabular-nums font-semibold text-sky-700 dark:text-sky-300">
            t = {fmtFixed(activeT, 2)}s
          </span>
        </div>
      </div>

      <div
        className={
          fullscreen
            ? 'flex-1 min-h-0 p-3 flex flex-col gap-3'
            : 'p-3 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center'
        }
      >
        {/* Physical Mechanical SVG Stage */}
        <div
          className={
            fullscreen
              ? 'flex-1 min-h-0 bg-slate-50/70 dark:bg-[#0B0E17]/60 rounded-md border border-slate-200/80 dark:border-slate-800/80 p-2 flex items-center justify-center overflow-hidden'
              : 'lg:col-span-8 bg-slate-50/70 dark:bg-[#0B0E17]/60 rounded-md border border-slate-200/80 dark:border-slate-800/80 p-1 flex items-center justify-center overflow-hidden'
          }
        >
          <svg
            viewBox={`0 0 ${VW} ${VH}`}
            preserveAspectRatio="xMidYMid meet"
            className={`${
              fullscreen ? 'w-full h-full max-h-full' : 'w-full h-auto max-h-[145px]'
            } select-none`}
            role="img"
            aria-label="3rd-order mechanical analogy animation"
          >
            {/* Guide Rails / Ground Track */}
            <line x1={30} y1={102} x2={530} y2={102} className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={2} />
            {Array.from({ length: 26 }).map((_, i) => (
              <line
                key={`hatch-${i}`}
                x1={30 + i * 20}
                y1={102}
                x2={20 + i * 20}
                y2={110}
                className="stroke-slate-300/80 dark:stroke-slate-700/80"
                strokeWidth={1}
              />
            ))}

            {/* STAGE 1: Hydraulic Actuator / Servo Lag (Represents the 3rd Pole p3) */}
            <g transform="translate(15, 20)">
              <text x={70} y={12} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[9px]">
                Stage 1: Actuator Lag (τ₃ = {p3 > 1e-4 ? fmt(tau3, 2) + 's' : '∞'})
              </text>
              <rect x={15} y={22} width={95} height={42} rx={3} className="fill-slate-200 dark:fill-slate-800 stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.5} />
              <rect x={18} y={25} width={Math.max(10, Math.min(88, 48 + actuatorPressure * 30))} height={36} rx={2} className="fill-sky-500/25 dark:fill-sky-400/25" />
              <rect x={48} y={12} width={16} height={10} className="fill-slate-400 dark:fill-slate-600" />
              <text x={56} y={8} textAnchor="middle" className="fill-amber-600 dark:fill-amber-400 font-mono text-[8.5px] font-semibold">
                r(t) = {fmtFixed(currentSample.r, 2)}
              </text>

              <line x1={actuatorRodX - 60} y1={43} x2={215} y2={43} className="stroke-slate-700 dark:stroke-slate-200" strokeWidth={3.5} strokeLinecap="round" />
              <rect x={actuatorRodX - 64} y={26} width={6} height={34} rx={1} className="fill-slate-600 dark:fill-slate-300" />
            </g>

            {/* Intermediate Coupling Bracket */}
            <rect x={226} y={42} width={6} height={52} rx={1} className="fill-slate-400 dark:fill-slate-500" />
            <text x={229} y={35} textAnchor="middle" className="fill-slate-400 font-mono text-[8px]">
              F_drive
            </text>

            {/* STAGE 2: Mass-Spring-Damper (Represents the 2nd-Order Subsystem) */}
            <path d={springPath} fill="none" className="stroke-indigo-600 dark:stroke-indigo-400" strokeWidth={2} strokeLinejoin="round" />
            <text x={(springStart + springEnd) / 2} y={springY - 12} textAnchor="middle" className="fill-indigo-600 dark:fill-indigo-400 font-mono text-[8.5px]">
              k = {fmt(kSpring, 1)}
            </text>

            <line x1={springStart} y1={damperY} x2={cylEndX - 35} y2={damperY} className="stroke-slate-400 dark:stroke-slate-500" strokeWidth={2} />
            <rect x={cylEndX - 35} y={damperY - 7} width={35} height={14} rx={2} className="fill-slate-200 dark:fill-slate-800 stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} />
            <line x1={cylEndX - 18} y1={damperY - 5} x2={cylEndX - 18} y2={damperY + 5} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2.5} />
            <line x1={cylEndX - 18} y1={damperY} x2={pistonRodX} y2={damperY} className="stroke-slate-600 dark:stroke-slate-300" strokeWidth={2} />
            <text x={cylEndX - 17} y={damperY + 18} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[8.5px]">
              c = {fmt(cDamper, 2)}
            </text>

            {/* Mass Cart m */}
            <g transform={`translate(${cartX}, ${cartY})`}>
              <rect
                x={0}
                y={0}
                width={cartW}
                height={cartH}
                rx={4}
                className="fill-sky-100 dark:fill-sky-950/80 stroke-sky-600 dark:stroke-sky-400"
                strokeWidth={2}
              />
              <text x={cartW / 2} y={15} textAnchor="middle" className="fill-sky-900 dark:fill-sky-100 font-semibold text-[10px]">
                Mass m
              </text>
              <text x={cartW / 2} y={26} textAnchor="middle" className="fill-sky-700 dark:fill-sky-300 font-mono text-[8.5px]">
                x = {fmtFixed(currentSample.y, 3)}
              </text>

              <circle cx={14} cy={cartH + 5} r={5} className="fill-slate-700 dark:fill-slate-300 stroke-slate-900 dark:stroke-slate-950" strokeWidth={1.5} />
              <circle cx={cartW - 14} cy={cartH + 5} r={5} className="fill-slate-700 dark:fill-slate-300 stroke-slate-900 dark:stroke-slate-950" strokeWidth={1.5} />
            </g>

            {/* Neutral Position Reference Marker (x = 0) */}
            <line x1={cartNeutralX + cartW / 2} y1={44} x2={cartNeutralX + cartW / 2} y2={100} strokeDasharray="3 3" className="stroke-slate-400/70" strokeWidth={1} />
            <text x={cartNeutralX + cartW / 2} y={122} textAnchor="middle" className="fill-slate-400 font-mono text-[8.5px]">
              x = 0 (Rest)
            </text>

            {/* Displacement Pointer Arrow */}
            <line x1={cartNeutralX + cartW / 2} y1={132} x2={cartX + cartW / 2} y2={132} className="stroke-sky-600 dark:stroke-sky-400" strokeWidth={1.5} />
            <polygon
              points={
                cartOffset >= 0
                  ? `${cartX + cartW / 2},${132} ${cartX + cartW / 2 - 5},${129} ${cartX + cartW / 2 - 5},${135}`
                  : `${cartX + cartW / 2},${132} ${cartX + cartW / 2 + 5},${129} ${cartX + cartW / 2 + 5},${135}`
              }
              className="fill-sky-600 dark:fill-sky-400"
            />
          </svg>
        </div>

        {/* Physical Telemetry & Equations Summary (hidden in fullscreen to show figure only) */}
        {!fullscreen && (
        <div className="lg:col-span-4 space-y-2 text-xs">
          <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex justify-between items-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Live Cart Displacement</span>
              <span className="font-mono font-semibold text-sky-700 dark:text-sky-400">
                x(t) = {fmtFixed(currentSample.y, 4)} m
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Input Drive Force</span>
              <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                r(t) = {fmtFixed(currentSample.r, 4)} N
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <span>Tracking Error</span>
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                e(t) = {fmtFixed(currentSample.e, 4)}
              </span>
            </div>
          </div>

          <div className="p-2 rounded bg-slate-50/70 dark:bg-slate-900/40 border border-slate-200/70 dark:border-slate-800/70 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            <div className="font-semibold text-slate-800 dark:text-slate-200 mb-0.5">
              Cascaded Physical Analogy:
            </div>
            Stage 1 hydraulic actuator introduces real pole lag (<span className="font-mono">τ₃ = {p3 > 1e-4 ? fmt(tau3, 2) + 's' : '∞'}</span>), driving Stage 2 cart (<span className="font-mono">m = 1 kg</span>, <span className="font-mono">k = {fmt(kSpring, 1)} N/m</span>, <span className="font-mono">c = {fmt(cDamper, 2)} N·s/m</span>).
          </div>
        </div>
        )}
      </div>
    </section>
  );
};
