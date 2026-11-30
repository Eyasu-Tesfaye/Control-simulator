import React, { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import { BookOpen, Maximize2, Minimize2, Pause, Play, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';

type TestSignal = 'impulse' | 'step' | 'ramp' | 'parabolic';
type SimRunState = 'ready' | 'running' | 'paused' | 'completed';

interface ComplexPole {
  re: number;
  im: number;
  multiplicity: number;
}

interface DataPoint {
  t: number;
  y: number;
  r: number;
  e: number;
}

interface SecondOrderPreset {
  id: string;
  label: string;
  tagTex?: string;
  K: number;
  wn: number;
  zeta: number;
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

const PRESETS: SecondOrderPreset[] = [
  { id: 'overdamped', label: 'Overdamped', K: 1, wn: 2.0, zeta: 1.6 },
  { id: 'critical', label: 'Critically Damped', K: 1, wn: 2.0, zeta: 1.0 },
  { id: 'underdamped', label: 'Underdamped', K: 1, wn: 2.5, zeta: 0.35 },
  { id: 'undamped', label: 'Undamped', tagTex: '\\zeta = 0', K: 1, wn: 2.5, zeta: 0.0 },
  { id: 'unstable', label: 'Unstable', tagTex: '\\zeta < 0', K: 1, wn: 2.0, zeta: -0.2 },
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

function fmtComplexTex(p: ComplexPole): string {
  const re = Math.abs(p.re) < 1e-7 ? 0 : p.re;
  const im = Math.abs(p.im) < 1e-7 ? 0 : p.im;
  if (im === 0) return fmtFixed(re, 3);
  return `${fmtFixed(re, 3)} ${im >= 0 ? '+' : '-'} j${fmtFixed(Math.abs(im), 3)}`;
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

function integrateSecondOrder(
  K: number,
  wn: number,
  zeta: number,
  signal: TestSignal,
  tMax: number,
  samples: number
): { points: DataPoint[]; diverged: boolean } {
  const c1 = 2 * zeta * wn;
  const c0 = wn * wn;
  const b0 = K * wn * wn;

  let y = 0;
  let dy = signal === 'impulse' ? b0 : 0;

  const desiredH = Math.min(tMax / Math.max(samples, 400), 0.05 / Math.max(1, wn), 0.005);
  const steps = Math.min(16000, Math.max(samples, Math.ceil(tMax / desiredH)));
  const h = tMax / steps;
  const stride = Math.max(1, Math.floor(steps / samples));

  const points: DataPoint[] = [
    { t: 0, y, r: evalReference(signal, 0), e: evalReference(signal, 0) - y },
  ];
  let diverged = false;

  const deriv = (t: number, sy: number, sdy: number): [number, number] => {
    const r = signal === 'impulse' ? 0 : evalReference(signal, t);
    return [sdy, b0 * r - c1 * sdy - c0 * sy];
  };

  for (let step = 0; step < steps; step++) {
    const t = step * h;
    if (!diverged) {
      const [k1y, k1dy] = deriv(t, y, dy);
      const [k2y, k2dy] = deriv(t + 0.5 * h, y + 0.5 * h * k1y, dy + 0.5 * h * k1dy);
      const [k3y, k3dy] = deriv(t + 0.5 * h, y + 0.5 * h * k2y, dy + 0.5 * h * k2dy);
      const [k4y, k4dy] = deriv(t + h, y + h * k3y, dy + h * k3dy);

      y += (h / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
      dy += (h / 6) * (k1dy + 2 * k2dy + 2 * k3dy + k4dy);

      if (!Number.isFinite(y) || Math.abs(y) > 1e6) {
        diverged = true;
        y = Math.sign(y || 1) * 1e6;
      }
    }

    if ((step + 1) % stride === 0 || step === steps - 1) {
      const tCur = Math.min(tMax, (step + 1) * h);
      const rCur = evalReference(signal, tCur);
      points.push({ t: tCur, y, r: rCur, e: rCur - y });
    }
  }

  return { points, diverged };
}

function interpolateCrossing(a: DataPoint, b: DataPoint, target: number): number {
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-12) return b.t;
  return a.t + Math.max(0, Math.min(1, (target - a.y) / dy)) * (b.t - a.t);
}

interface SecondOrderDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SecondOrderDocsModal: React.FC<SecondOrderDocsModalProps> = ({ isOpen, onClose }) => {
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
      aria-labelledby="so-docs-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-[#111827] px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="so-docs-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Second-Order System Lab — Derivations &amp; Mathematical Reference
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Canonical Parameterization, Damping Regimes, Closed-Form Step Response &amp; Transient Specifications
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
              1. Canonical Second-Order Ordinary Differential Equation
            </h3>
            <p>
              A canonical second-order linear time-invariant (LTI) system is parameterized by its undamped natural frequency <Tex math="\omega_n" />, damping ratio <Tex math="\zeta" />, and DC gain <Tex math="K" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="\frac{d^2 y(t)}{dt^2} + 2\zeta\omega_n \frac{dy(t)}{dt} + \omega_n^2 y(t) = K\omega_n^2 r(t)" />
            </div>
            <p>
              Taking the unilateral Laplace transform with zero initial states (<Tex math="y(0) = 0, \dot{y}(0) = 0" />) yields the canonical closed-loop transfer function:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="G(s) = \frac{Y(s)}{R(s)} = \frac{K\omega_n^2}{s^2 + 2\zeta\omega_n s + \omega_n^2}" />
            </div>
            <p>
              The characteristic equation <Tex math="s^2 + 2\zeta\omega_n s + \omega_n^2 = 0" /> yields the two system poles via the quadratic formula:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="s_{1,2} = -\zeta\omega_n \pm \omega_n\sqrt{\zeta^2 - 1}" />
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              2. Classification of Damping Regimes
            </h3>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm">
              <li>
                <strong>Undamped (<Tex math="\zeta = 0" />):</strong> Pure imaginary conjugate poles <Tex math="s_{1,2} = \pm j\omega_n" /> on the imaginary axis. Yields persistent, non-decaying sinusoidal oscillations of frequency <Tex math="\omega_n" />.
              </li>
              <li>
                <strong>Underdamped (<Tex math="0 < \zeta < 1" />):</strong> Complex conjugate poles in the open left-half plane (LHP):
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="s_{1,2} = -\sigma \pm j\omega_d, \quad \sigma = \zeta\omega_n, \quad \omega_d = \omega_n\sqrt{1-\zeta^2}, \quad \theta = \arccos(\zeta)" />
                </div>
                The response exhibits damped sinusoidal oscillations with transient overshoot. The radial distance from the origin is <Tex math="|s_i| = \omega_n" />, and <Tex math="\theta" /> is the angle with the negative real axis.
              </li>
              <li>
                <strong>Critically Damped (<Tex math="\zeta = 1" />):</strong> Repeated real pole at <Tex math="s_{1,2} = -\omega_n" /> in the LHP. Gives the fastest possible monotonic transition to steady-state without any overshoot.
              </li>
              <li>
                <strong>Overdamped (<Tex math="\zeta > 1" />):</strong> Two distinct negative real poles:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="s_{1,2} = -\zeta\omega_n \pm \omega_n\sqrt{\zeta^2 - 1}" />
                </div>
                The response is the sum of two decaying real exponentials. The pole closer to the <Tex math="j\omega" />-axis acts as the dominant pole and governs the sluggish settling.
              </li>
              <li>
                <strong>Unstable (<Tex math="\zeta < 0" />):</strong> Poles lie in the right-half plane (RHP). Negative damping introduces energy into the system, causing exponentially growing oscillations or exponential divergence.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              3. Closed-Form Step Response &amp; Exact Metric Derivations
            </h3>
            <p>
              For the underdamped case (<Tex math="0 < \zeta < 1" />) with unit step input <Tex math="R(s) = 1/s" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="y(t) = K\left[ 1 - \frac{e^{-\sigma t}}{\sqrt{1-\zeta^2}} \sin(\omega_d t + \theta) \right] u(t), \quad \theta = \arctan\left(\frac{\sqrt{1-\zeta^2}}{\zeta}\right)" />
            </div>
            <p>Differentiating <Tex math="y(t)" /> and finding the critical points <Tex math="\dot{y}(t) = 0" /> yields the fundamental transient specifications:</p>
            <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm">
              <li>
                <strong>Peak Time (<Tex math="t_p" />):</strong> The first local extremum occurs when <Tex math="\sin(\omega_d t) = 0" /> at <Tex math="\omega_d t = \pi" />:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="t_p = \frac{\pi}{\omega_d} = \frac{\pi}{\omega_n\sqrt{1-\zeta^2}}" />
                </div>
              </li>
              <li>
                <strong>Maximum Percent Overshoot (<Tex math="M_p" />):</strong> Substituting <Tex math="t = t_p" /> into <Tex math="y(t)" />:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="y(t_p) = K\left(1 + e^{-\sigma \pi/\omega_d}\right) \implies M_p = e^{-\frac{\pi\zeta}{\sqrt{1-\zeta^2}}} = e^{-\pi/\tan\theta}, \quad \%\text{OS} = 100 \times M_p" />
                </div>
                Overshoot depends purely on <Tex math="\zeta" /> and damping angle <Tex math="\theta" />, independent of <Tex math="\omega_n" />!
              </li>
              <li>
                <strong>Settling Time (<Tex math="t_s" />):</strong> Determined by the decay of the exponential envelope <Tex math="e^{-\sigma t} = e^{-\zeta\omega_n t}" /> to within tolerance fraction <Tex math="\epsilon" />:
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="t_s(2\%) \approx \frac{4}{\zeta\omega_n} = \frac{4}{\sigma}, \qquad t_s(5\%) \approx \frac{3}{\zeta\omega_n} = \frac{3}{\sigma}" />
                </div>
              </li>
              <li>
                <strong>Rise Time (<Tex math="t_r" />, 10% to 90%):</strong>
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="t_r \approx \frac{0.8 + 2.5\zeta}{\omega_n} \approx \frac{\pi - \theta}{\omega_d} \quad (0.3 \le \zeta \le 0.8)" />
                </div>
              </li>
              <li>
                <strong>Delay Time (<Tex math="t_d" />, 50% crossing):</strong>
                <div className="p-1.5 rounded bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 mt-1">
                  <Tex block math="t_d \approx \frac{1 + 0.7\zeta}{\omega_n}" />
                </div>
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              4. Physical Analogous System: Mass-Spring-Damper
            </h3>
            <p>
              A mechanical translational mass-spring-damper system consists of a mass cart <Tex math="m" /> attached to a rigid wall through a spring of stiffness <Tex math="k" /> and a viscous dashpot of damping coefficient <Tex math="c" />, acted upon by an external applied force <Tex math="F(t) = r(t)" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="m \frac{d^2 x(t)}{dt^2} + c \frac{dx(t)}{dt} + k x(t) = F(t) \implies \frac{d^2 x(t)}{dt^2} + \frac{c}{m} \frac{dx(t)}{dt} + \frac{k}{m} x(t) = \frac{F(t)}{m}" />
            </div>
            <p>Direct term-by-term matching with the standard canonical second-order equation gives:</p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="\omega_n = \sqrt{\frac{k}{m}}, \quad 2\zeta\omega_n = \frac{c}{m} \implies \zeta = \frac{c}{2\sqrt{km}}, \quad K_{dc} = \frac{1}{k}" />
            </div>
            <p>
              Cart displacement <Tex math="x(t)" /> maps directly to the system response <Tex math="y(t)" />. The spring provides restoring force <Tex math="F_s = -k x" />, and the dashpot dissipates kinetic energy as viscous heat <Tex math="F_d = -c \dot{x}" />.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

interface SecondOrderPhysicalMSDProps {
  K: number;
  wn: number;
  zeta: number;
  tSim: number;
  simState: SimRunState;
  playbackT: number;
  hoverT: number | null;
  points: DataPoint[];
  fullscreen?: boolean;
}

const SecondOrderPhysicalMSD: React.FC<SecondOrderPhysicalMSDProps> = ({
  wn,
  zeta,
  tSim,
  simState,
  playbackT,
  hoverT,
  points,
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

  const { currentY, currentR, currentDy } = useMemo(() => {
    if (!points || points.length === 0) return { currentY: 0, currentR: 0, currentDy: 0 };
    const tClamped = Math.max(0, Math.min(tSim, activeT));
    const maxT = points[points.length - 1].t;
    const frac = (tClamped / Math.max(1e-9, maxT)) * (points.length - 1);
    const i0 = Math.max(0, Math.min(points.length - 1, Math.floor(frac)));
    const i1 = Math.max(0, Math.min(points.length - 1, i0 + 1));
    const p0 = points[i0];
    const p1 = points[i1];
    const dtSeg = p1.t - p0.t;
    const alpha = dtSeg > 1e-9 ? (tClamped - p0.t) / dtSeg : 0;
    const y = p0.y + alpha * (p1.y - p0.y);
    const r = p0.r + alpha * (p1.r - p0.r);

    const slopeAt = (idx: number) => {
      const a = points[Math.max(0, idx - 1)];
      const b = points[Math.min(points.length - 1, idx + 1)];
      const d = b.t - a.t;
      return d > 1e-9 ? (b.y - a.y) / d : 0;
    };
    const dy0 = slopeAt(i0);
    const dy1 = slopeAt(i1);
    const dy = dy0 + alpha * (dy1 - dy0);
    return { currentY: y, currentR: r, currentDy: dy };
  }, [points, activeT, tSim]);

  const { maxAbsY, maxAbsR } = useMemo(() => {
    let my = 1.2;
    let mr = 1.2;
    for (const s of points) {
      if (Number.isFinite(s.y) && Math.abs(s.y) > my && Math.abs(s.y) < 1e4) {
        my = Math.abs(s.y);
      }
      if (Number.isFinite(s.r) && Math.abs(s.r) > mr && Math.abs(s.r) < 1e4) {
        mr = Math.abs(s.r);
      }
    }
    return { maxAbsY: Math.max(1, my), maxAbsR: Math.max(1, mr) };
  }, [points]);

  const m = 1.0;
  const k = wn * wn;
  const c = 2 * zeta * wn;
  const springForce = -k * currentY;
  const dampingForce = -c * currentDy;

  const wallX = 32;
  const cartNeutralX = 212;
  const cartWidth = 84;
  const cartHeight = 50;
  const cartY = 90;

  const rawOffset = (currentY / maxAbsY) * 62;
  const dispPx =
    Math.abs(rawOffset) <= 62
      ? rawOffset
      : Math.sign(rawOffset) * (62 + 12 * Math.tanh((Math.abs(rawOffset) - 62) / 18));
  const cartX = cartNeutralX + dispPx;

  const springStart = wallX;
  const springEnd = cartX;
  const springLen = Math.max(24, springEnd - springStart);
  const coils = 8;
  const coilW = springLen / (coils * 2);
  const springY = 104;
  const springH = 10;

  const springPath = useMemo(() => {
    let d = `M ${springStart} ${springY}`;
    for (let i = 0; i < coils; i++) {
      const xPeak1 = springStart + (2 * i + 0.5) * coilW;
      const xPeak2 = springStart + (2 * i + 1.5) * coilW;
      d += ` L ${xPeak1.toFixed(1)} ${springY - springH} L ${xPeak2.toFixed(1)} ${springY + springH}`;
    }
    d += ` L ${springEnd.toFixed(1)} ${springY}`;
    return d;
  }, [springStart, springEnd, coils, coilW, springY, springH]);

  const cylStart = wallX;
  const cylLen = 78;
  const cylY = 128;
  const pistonX = Math.max(cylStart + 12, Math.min(cylStart + cylLen - 10, cylStart + cylLen * 0.5 + dispPx * 0.35));

  const forceArrowLen = 36 * Math.tanh(currentR / maxAbsR);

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
                ? 'bg-indigo-500 animate-pulse'
                : hoverT !== null
                ? 'bg-sky-500'
                : 'bg-slate-400'
            }`}
          />
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            Physical Analogous System: Mass-Spring-Damper
          </h2>
          {!fullscreen && (
            <span className="hidden sm:inline-block text-xs text-slate-500 dark:text-slate-400">
              (<Tex math="m\ddot{x} + c\dot{x} + kx = F(t)" />)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs text-slate-600 dark:text-slate-300 shrink-0">
          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-sans font-medium text-slate-600 dark:text-slate-300">
            {syncBadge}
          </span>
          <span className="tabular-nums font-semibold text-indigo-700 dark:text-indigo-400">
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
            viewBox="0 0 420 200"
            preserveAspectRatio="xMidYMid meet"
            className={`${
              fullscreen ? 'w-full h-full max-h-full' : 'w-full max-w-[440px] h-auto'
            } select-none overflow-visible`}
          >
            <defs>
              <pattern id="msdWallHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#94a3b8" strokeWidth="1.5" />
              </pattern>
              <pattern id="msdFloorHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#cbd5e1" strokeWidth="1" />
              </pattern>
              <linearGradient id="msdCartGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#4f46e5" />
                <stop offset="100%" stopColor="#3730a3" />
              </linearGradient>
            </defs>

            <rect x="12" y="40" width="20" height="125" fill="url(#msdWallHatch)" stroke="#64748b" strokeWidth="1.5" />
            <line x1="32" y1="35" x2="32" y2="170" stroke="#475569" strokeWidth="3" />

            <line x1="16" y1="165" x2="404" y2="165" stroke="#475569" strokeWidth="2.5" />
            <rect x="16" y="166" width="388" height="12" fill="url(#msdFloorHatch)" />

            <line x1={cartNeutralX + cartWidth / 2} y1="48" x2={cartNeutralX + cartWidth / 2} y2="165" strokeDasharray="4 3" stroke="#94a3b8" strokeWidth="1.25" opacity="0.75" />
            <text x={cartNeutralX + cartWidth / 2} y="42" textAnchor="middle" className="fill-slate-500 font-mono text-[9px]">
              x = 0 (Rest)
            </text>

            <path d={springPath} fill="none" stroke="#6366f1" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <text x={(wallX + cartX) / 2} y="84" textAnchor="middle" className="fill-indigo-600 dark:fill-indigo-400 font-mono text-[9px] font-semibold">
              k = {fmtFixed(k, 1)} N/m
            </text>

            <rect x={cylStart} y={cylY - 9} width={cylLen} height="18" rx="2" fill="#334155" stroke="#64748b" strokeWidth="1.5" />
            <rect x={cylStart + 2} y={cylY - 7} width={cylLen - 4} height="14" fill="#0f172a" opacity="0.6" />
            <line x1={pistonX} y1={cylY} x2={cartX} y2={cylY} stroke="#cbd5e1" strokeWidth="3.5" strokeLinecap="round" />
            <line x1={pistonX} y1={cylY - 7} x2={pistonX} y2={cylY + 7} stroke="#e2e8f0" strokeWidth="3.5" strokeLinecap="round" />
            <text x={cylStart + cylLen / 2} y="152" textAnchor="middle" className="fill-slate-500 font-mono text-[9px]">
              c = {fmtFixed(c, 2)} N·s/m
            </text>

            <rect x={cartX} y={cartY} width={cartWidth} height={cartHeight} rx="6" fill="url(#msdCartGrad)" stroke="#312e81" strokeWidth="1.5" />
            <text x={cartX + cartWidth / 2} y={cartY + 24} textAnchor="middle" fill="#ffffff" className="font-display font-semibold text-xs">
              m = {m.toFixed(1)} kg
            </text>
            <text x={cartX + cartWidth / 2} y={cartY + 39} textAnchor="middle" fill="#c7d2fe" className="font-mono text-[9px]">
              x = {fmtFixed(currentY, 3)} m
            </text>

            <circle cx={cartX + 20} cy="153" r="10" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
            <circle cx={cartX + 20} cy="153" r="3" fill="#cbd5e1" />
            <circle cx={cartX + cartWidth - 20} cy="153" r="10" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
            <circle cx={cartX + cartWidth - 20} cy="153" r="3" fill="#cbd5e1" />

            {Math.abs(forceArrowLen) > 3 && (
              <g>
                <line
                  x1={cartX + cartWidth}
                  y1={cartY + 25}
                  x2={cartX + cartWidth + forceArrowLen}
                  y2={cartY + 25}
                  stroke="#f59e0b"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <polygon
                  points={
                    forceArrowLen > 0
                      ? `${cartX + cartWidth + forceArrowLen + 6},${cartY + 25} ${cartX + cartWidth + forceArrowLen},${cartY + 20} ${cartX + cartWidth + forceArrowLen},${cartY + 30}`
                      : `${cartX + cartWidth + forceArrowLen - 6},${cartY + 25} ${cartX + cartWidth + forceArrowLen},${cartY + 20} ${cartX + cartWidth + forceArrowLen},${cartY + 30}`
                  }
                  fill="#f59e0b"
                />
                <text
                  x={cartX + cartWidth + forceArrowLen + (forceArrowLen > 0 ? 10 : -10)}
                  y={cartY + 29}
                  textAnchor={forceArrowLen > 0 ? 'start' : 'end'}
                  className="fill-amber-600 dark:fill-amber-400 font-mono text-[9px] font-semibold"
                >
                  F(t)
                </text>
              </g>
            )}

            <line x1={cartNeutralX + cartWidth / 2} y1="184" x2={cartX + cartWidth / 2} y2="184" stroke="#6366f1" strokeWidth="1.5" strokeDasharray="3 2" />
            <circle cx={cartX + cartWidth / 2} cy="184" r="3" fill="#6366f1" />
            <circle cx={cartNeutralX + cartWidth / 2} cy="184" r="2.5" fill="#94a3b8" />
            <text x={(cartNeutralX + cartX + cartWidth) / 2} y="196" textAnchor="middle" className="fill-indigo-600 dark:fill-indigo-400 font-mono text-[9px]">
              Δx = {fmtFixed(currentY, 2)}m
            </text>
          </svg>
        </div>

        {!fullscreen && (
        <div className="md:col-span-5 space-y-2.5 text-xs">
          <div className="p-2.5 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span>Mechanical Dynamics</span>
              <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400">2nd-Order LTI</span>
            </div>
            <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
              Inertial mass <Tex math="m = 1\,\text{kg}" /> opposes acceleration <Tex math="\ddot{x}" />, spring <Tex math={`k = ${fmtFixed(k, 1)}\\,\\text{N/m}`} /> generates restoring force, and dashpot <Tex math={`c = ${fmtFixed(c, 2)}\\,\\text{N}\\cdot\\text{s/m}`} /> dissipates kinetic energy.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Displacement <Tex math="x(t)" /></span>
              <div className="font-mono font-semibold text-indigo-700 dark:text-indigo-400 mt-0.5">
                {fmtFixed(currentY, 3)} m
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Velocity <Tex math="\dot{x}(t)" /></span>
              <div className="font-mono font-semibold text-sky-700 dark:text-sky-400 mt-0.5">
                {fmtFixed(currentDy, 3)} m/s
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Spring Force <Tex math="F_s = -kx" /></span>
              <div className="font-mono font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                {fmtFixed(springForce, 2)} N
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">Damping Drag <Tex math="F_d = -c\dot{x}" /></span>
              <div className="font-mono font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                {fmtFixed(dampingForce, 2)} N
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
    </section>
  );
};

export const SecondOrderModule: React.FC = () => {
  const [K, setK] = useState<number>(1);
  const [wn, setWn] = useState<number>(2.5);
  const [zeta, setZeta] = useState<number>(0.35);
  const [signal, setSignal] = useState<TestSignal>('step');
  const [tSim, setTSim] = useState<number>(10);
  const [showRef, setShowRef] = useState<boolean>(true);
  const [showStepSpecs, setShowStepSpecs] = useState<boolean>(true);
  const [settlingBand, setSettlingBand] = useState<'2%' | '5%'>('2%');
  const [sZoom, setSZoom] = useState<number>(1);
  const [hoveredPoleIdx, setHoveredPoleIdx] = useState<number | null>(null);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [fsLeftView, setFsLeftView] = useState<'splane' | 'physical'>('splane');
  const [isDocsOpen, setIsDocsOpen] = useState<boolean>(false);
  const [simState, setSimState] = useState<SimRunState>('ready');
  const [playbackT, setPlaybackT] = useState<number>(0);
  const playbackTRef = useRef<number>(0);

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

  const safeWn = Math.max(0.05, wn);

  const poles = useMemo<ComplexPole[]>(() => {
    if (Math.abs(Math.abs(zeta) - 1) < 1e-5) {
      return [{ re: -zeta * safeWn, im: 0, multiplicity: 2 }];
    }
    if (Math.abs(zeta) < 1) {
      const sigma = -zeta * safeWn;
      const wd = safeWn * Math.sqrt(1 - zeta * zeta);
      return [
        { re: sigma, im: wd, multiplicity: 1 },
        { re: sigma, im: -wd, multiplicity: 1 },
      ];
    }
    const sq = safeWn * Math.sqrt(zeta * zeta - 1);
    return [
      { re: -zeta * safeWn + sq, im: 0, multiplicity: 1 },
      { re: -zeta * safeWn - sq, im: 0, multiplicity: 1 },
    ];
  }, [safeWn, zeta]);

  const stability: 'stable' | 'marginally-stable' | 'unstable' =
    zeta > 1e-5 ? 'stable' : Math.abs(zeta) <= 1e-5 ? 'marginally-stable' : 'unstable';

  const regimeNode: React.ReactNode =
    zeta < -1e-5 ? (
      'Unstable (RHP)'
    ) : Math.abs(zeta) <= 1e-5 ? (
      <>
        Undamped (<Tex math="\zeta = 0" />)
      </>
    ) : zeta < 1 - 1e-5 ? (
      <>
        Underdamped (<Tex math="0 < \zeta < 1" />)
      </>
    ) : Math.abs(zeta - 1) <= 1e-5 ? (
      <>
        Critically Damped (<Tex math="\zeta = 1" />)
      </>
    ) : (
      <>
        Overdamped (<Tex math="\zeta > 1" />)
      </>
    );

  const sigma = -zeta * safeWn;
  const wd = Math.abs(zeta) < 1 ? safeWn * Math.sqrt(1 - zeta * zeta) : 0;
  const dampingAngleDeg =
    zeta >= 0 && zeta <= 1 ? (Math.acos(zeta) * 180) / Math.PI : null;

  const simData = useMemo(
    () => integrateSecondOrder(K, safeWn, zeta, signal, tSim, 500),
    [K, safeWn, zeta, signal, tSim]
  );

  const settlingTolFrac = settlingBand === '2%' ? 0.02 : 0.05;

  // Analytical & dense numerical step metrics
  const stepMetrics = useMemo(() => {
    if (stability !== 'stable' || Math.abs(K) < 1e-6) {
      return {
        delayTime: null as number | null,
        t10: null as number | null,
        t90: null as number | null,
        riseTime: null as number | null,
        settlingTime: null as number | null,
        settlingY: null as number | null,
        peakTime: null as number | null,
        peakValue: null as number | null,
        overshootAbs: null as number | null,
        percentOvershoot: null as number | null,
      };
    }

    const minAbsRe = Math.min(...poles.map((p) => Math.abs(p.re)));
    const horizon = Math.min(200, Math.max(tSim, 12 / Math.max(0.05, minAbsRe)));
    const dense = integrateSecondOrder(K, safeWn, zeta, 'step', horizon, 1800).points;
    const signK = Math.sign(K);

    let delayTime: number | null = null;
    let t10: number | null = null;
    let t90: number | null = null;
    for (let i = 1; i < dense.length; i++) {
      if (t10 === null && dense[i - 1].y * signK < 0.1 * Math.abs(K) && dense[i].y * signK >= 0.1 * Math.abs(K)) {
        t10 = interpolateCrossing(dense[i - 1], dense[i], 0.1 * K);
      }
      if (delayTime === null && dense[i - 1].y * signK < 0.5 * Math.abs(K) && dense[i].y * signK >= 0.5 * Math.abs(K)) {
        delayTime = interpolateCrossing(dense[i - 1], dense[i], 0.5 * K);
      }
      if (t90 === null && dense[i - 1].y * signK < 0.9 * Math.abs(K) && dense[i].y * signK >= 0.9 * Math.abs(K)) {
        t90 = interpolateCrossing(dense[i - 1], dense[i], 0.9 * K);
        break;
      }
    }
    const riseTime = t10 !== null && t90 !== null ? Math.max(0, t90 - t10) : null;

    let peakTime: number | null = null;
    let peakValue: number | null = null;
    let overshootAbs: number | null = 0;
    let percentOvershoot: number | null = 0;

    if (zeta > 0 && zeta < 1 - 1e-5) {
      const omegaD = safeWn * Math.sqrt(1 - zeta * zeta);
      peakTime = Math.PI / omegaD;
      percentOvershoot = 100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta));
      peakValue = K * (1 + percentOvershoot / 100);
      overshootAbs = Math.abs(peakValue - K);
    }

    const tol = settlingTolFrac * Math.abs(K);
    let lastOut = 0;
    for (let i = 0; i < dense.length; i++) {
      if (Math.abs(dense[i].y - K) > tol) lastOut = i;
    }
    let settlingTime: number | null = horizon;
    let settlingY: number | null = K;
    if (lastOut < dense.length - 1) {
      const targetY = K + Math.sign(dense[lastOut].y - K) * tol;
      settlingTime = interpolateCrossing(dense[lastOut], dense[lastOut + 1], targetY);
      settlingY = targetY;
    } else {
      settlingY = dense[dense.length - 1].y;
    }

    return {
      delayTime,
      t10,
      t90,
      riseTime,
      settlingTime,
      settlingY,
      peakTime,
      peakValue,
      overshootAbs,
      percentOvershoot,
    };
  }, [K, safeWn, zeta, stability, poles, tSim, settlingTolFrac]);

  // Steady-state across test inputs
  let steadyYTex = '\\text{—}';
  let steadyETex = '\\text{—}';
  let steadyNote: React.ReactNode = '';
  if (stability === 'unstable') {
    steadyYTex = '\\infty\\ (\\text{Unbounded})';
    steadyETex = '\\infty\\ (\\text{Unbounded})';
    steadyNote = 'RHP poles diverge';
  } else if (stability === 'marginally-stable') {
    steadyYTex = '\\text{Oscillates}';
    steadyETex = '\\text{Oscillates}';
    steadyNote = (
      <>
        Undamped at <Tex math={`\\omega_n = ${fmt(safeWn, 2)}\\ \\text{rad/s}`} />
      </>
    );
  } else if (signal === 'impulse') {
    steadyYTex = '0.000';
    steadyETex = '0.000';
    steadyNote = (
      <>
        Decays to <Tex math="0" />
      </>
    );
  } else if (signal === 'step') {
    steadyYTex = fmtFixed(K, 3);
    steadyETex = fmtFixed(1 - K, 3);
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
      const lag = (2 * zeta) / safeWn;
      steadyYTex = 't - \\frac{2\\zeta}{\\omega_n}';
      steadyETex = fmtFixed(lag, 3);
      steadyNote = (
        <>
          Lag <Tex math={`\\frac{2\\zeta}{\\omega_n} = ${fmt(lag, 3)}\\ \\text{s}`} />
        </>
      );
    } else {
      steadyYTex = `${fmt(K, 2)}t`;
      steadyETex = '\\infty\\ (\\text{Diverges})';
      steadyNote = (
        <>
          Error grows when <Tex math="K \neq 1" />
        </>
      );
    }
  } else {
    steadyYTex = `\\tfrac{1}{2}(${fmt(K, 2)})t^2`;
    steadyETex = '\\infty\\ (\\text{Type } 0)';
    steadyNote = 'Parabolic error grows';
  }

  // Analytical Pole-Response Connection
  const insightBullets: React.ReactNode[] = [];
  let insightHeadline: React.ReactNode = '';
  if (stability === 'unstable') {
    insightHeadline = (
      <>
        Negative damping (<Tex math="\zeta < 0" />) places poles in the right-half plane (<Tex math="\operatorname{Re}(s) > 0" />), producing unbounded growth.
      </>
    );
    insightBullets.push(
      <>
        Positive real part <Tex math={`\\sigma = +${fmt(Math.abs(sigma), 3)}\\ \\text{rad/s}`} /> creates an exponentially growing <Tex math="e^{+\sigma t}" /> envelope.
      </>
    );
    insightBullets.push(
      Math.abs(zeta) < 1 ? (
        <>
          Complex RHP pair (<Tex math="\pm j\omega_d" /> with <Tex math={`\\omega_d = ${fmt(wd, 3)}\\ \\text{rad/s}`} />) oscillates with growing amplitude across all test inputs.
        </>
      ) : (
        <>
          Two real RHP poles (<Tex math="\zeta \le -1" />) cause rapid monotonic divergence without oscillation.
        </>
      )
    );
  } else if (stability === 'marginally-stable') {
    insightHeadline = (
      <>
        Zero damping (<Tex math="\zeta = 0" />) places poles directly on the <Tex math="j\omega" />-axis at <Tex math={`\\pm j${fmt(safeWn, 2)}`} />, yielding sustained oscillation.
      </>
    );
    insightBullets.push(
      <>
        Zero real part (<Tex math="\sigma = 0" />) gives zero exponential decay—step input oscillates indefinitely between <Tex math="0" /> and <Tex math="2K" /> (<Tex math="100\%" /> OS).
      </>
    );
    insightBullets.push(
      <>
        Damping angle <Tex math="\theta = 90^\circ" /> places poles right on the imaginary axis; ramp and parabolic inputs excite growing/oscillatory tracking error.
      </>
    );
  } else if (zeta < 1 - 1e-5) {
    insightHeadline = (
      <>
        Complex conjugate LHP poles combine exponential decay (<Tex math="\sigma = -\zeta\omega_n" />) with damped oscillation at frequency <Tex math="\omega_d" />.
      </>
    );
    insightBullets.push(
      <>
        Horizontal distance from <Tex math="j\omega" />-axis <Tex math={`|\\sigma| = ${fmt(Math.abs(sigma), 3)}`} /> sets settling speed (<Tex math={`t_s \\approx \\frac{4}{|\\sigma|} = ${fmt(4 / Math.abs(sigma), 2)}\\ \\text{s}`} />) and ramp lag <Tex math="\frac{2\zeta}{\omega_n}" />.
      </>
    );
    insightBullets.push(
      <>
        Damping angle <Tex math={`\\theta = \\arccos(\\zeta) = ${fmt(dampingAngleDeg ?? 0, 1)}^\\circ`} /> determines <Tex math={`M_p = ${fmt(stepMetrics.percentOvershoot ?? 0, 1)}\\%`} /> and oscillation frequency <Tex math={`\\omega_d = ${fmt(wd, 3)}\\ \\text{rad/s}`} />.
      </>
    );
  } else if (Math.abs(zeta - 1) <= 1e-5) {
    insightHeadline = (
      <>
        Repeated negative real poles at <Tex math={`s = -${fmt(safeWn, 3)}`} /> yield the fastest non-oscillatory step response (<Tex math="0\%" /> overshoot).
      </>
    );
    insightBullets.push(
      <>
        Both poles coalesce on the negative real axis (<Tex math="\theta = 0^\circ,\ \omega_d = 0" />); decreasing <Tex math="\zeta" /> below <Tex math="1" /> splits them vertically into complex conjugates.
      </>
    );
    insightBullets.push(
      <>
        Settling speed is set by the repeated pole distance <Tex math={`|\\sigma| = \\omega_n = ${fmt(safeWn, 3)}\\ \\text{rad/s}`} />.
      </>
    );
  } else {
    const sorted = [...poles].sort((a, b) => b.re - a.re);
    insightHeadline = (
      <>
        Two distinct negative real poles produce a monotonic overdamped response governed by the slower (dominant) pole.
      </>
    );
    insightBullets.push(
      <>
        Rightmost pole at <Tex math={`s = ${fmt(sorted[0].re, 3)}`} /> sits closer to the <Tex math="j\omega" />-axis than <Tex math={`s = ${fmt(sorted[1].re, 3)}`} />, setting rise and settling times.
      </>
    );
    insightBullets.push(
      <>
        Increasing <Tex math="\zeta" /> pushes the dominant pole closer to the <Tex math="j\omega" />-axis, slowing rise time and enlarging ramp tracking lag <Tex math="\frac{2\zeta}{\omega_n}" />.
      </>
    );
  }

  // s-Plane SVG Geometry (1:1 aspect ratio)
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
    let minRe = -4;
    let maxRe = 1.5;
    let maxIm = 3;
    for (const p of poles) {
      minRe = Math.min(minRe, p.re - 1.3);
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
  const syTicks = useMemo(() => niceTicks(sBounds.yMin, sBounds.yMax, 5), [sBounds]);

  const showRays = dampingAngleDeg !== null && zeta >= 0 && zeta < 1 && dampingAngleDeg > 1;
  const thetaRad = showRays && dampingAngleDeg !== null ? (dampingAngleDeg * Math.PI) / 180 : 0;
  const rayLen = Math.hypot(sBounds.xMax - sBounds.xMin, sBounds.yMax - sBounds.yMin);
  const arcR = 30;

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
      const m = (yMax - yMin) * 0.12;
      yMin -= m;
      yMax += m;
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
    if ((simState !== 'running' && simState !== 'paused') || full.length === 0) {
      return full;
    }
    const tCap = Math.max(0, Math.min(tSim, playbackT));
    const sliced = full.filter((pt) => pt.t <= tCap);
    if (sliced.length === 0) {
      return [full[0]];
    }
    const lastIdx = sliced.length - 1;
    if (lastIdx < full.length - 1 && tCap > sliced[lastIdx].t) {
      const p0 = full[lastIdx];
      const p1 = full[lastIdx + 1];
      const alpha = p1.t > p0.t ? Math.max(0, Math.min(1, (tCap - p0.t) / (p1.t - p0.t))) : 0;
      const yTip = p0.y + alpha * (p1.y - p0.y);
      const rTip = evalReference(signal, tCap);
      return [...sliced, { t: tCap, y: yTip, r: rTip, e: rTip - yTip }];
    }
    return sliced;
  }, [simData.points, simState, playbackT, tSim, signal]);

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
    if (activeProbeT === null || simData.points.length === 0) return null;
    const pts = simData.points;
    const clampedT = Math.max(0, Math.min(tBounds.tMax, activeProbeT));
    const fracIdx = (clampedT / Math.max(1e-9, tBounds.tMax)) * (pts.length - 1);
    const i0 = Math.max(0, Math.min(pts.length - 1, Math.floor(fracIdx)));
    const i1 = Math.max(0, Math.min(pts.length - 1, i0 + 1));
    const p0 = pts[i0];
    const p1 = pts[i1];
    const alpha = p1.t > p0.t ? Math.max(0, Math.min(1, (clampedT - p0.t) / (p1.t - p0.t))) : 0;
    const y = p0.y + alpha * (p1.y - p0.y);
    const r = evalReference(signal, clampedT);
    return { t: clampedT, y, r, e: r - y };
  }, [activeProbeT, simData.points, tBounds.tMax, signal]);

  const c1 = 2 * zeta * safeWn;
  const c0 = safeWn * safeWn;
  const b0 = K * c0;
  const denomTex =
    's^2' +
    (Math.abs(c1) > 1e-6 ? `${c1 >= 0 ? ' + ' : ' - '}${fmt(Math.abs(c1), 3)}s` : '') +
    ` + ${fmt(c0, 3)}`;
  const tfFullTex = `G(s) = \\frac{${fmt(b0, 3)}}{${denomTex}}`;
  const activeSignalInfo = SIGNALS.find((s) => s.id === signal)!;

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Transfer Function & Boundary Presets */}
      {!isFullscreen && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 shrink-0 whitespace-nowrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                2nd-Order
              </span>
              <Tex math={tfFullTex} className="text-sm text-slate-900 dark:text-slate-100" />
            </div>

            <div className="hidden 2xl:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Input:</span>
              <Tex
                math={`${activeSignalInfo.exprTex} \\;\\cdot\\; ${activeSignalInfo.laplaceTex}`}
                className="text-slate-800 dark:text-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-0.5 whitespace-nowrap">
              Cases:
            </span>
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setK(p.K);
                  setWn(p.wn);
                  setZeta(p.zeta);
                }}
                className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                {p.label}
                {p.tagTex && (
                  <>
                    {' '}
                    (<Tex math={p.tagTex} />)
                  </>
                )}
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
                  2nd-Order LTI
                </span>
                <Tex math={tfFullTex} className="text-xs text-slate-800 dark:text-slate-200" />
                <span
                  className={`text-xs ${
                    stability === 'stable'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : stability === 'marginally-stable'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {regimeNode} · <Tex math={`\\sigma = ${fmt(sigma, 2)},\\ \\omega_d = ${fmt(wd, 2)}`} />
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setK(p.K);
                      setWn(p.wn);
                      setZeta(p.zeta);
                    }}
                    className="px-2 py-1 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
                  >
                    {p.label}
                    {p.tagTex && (
                      <>
                        {' '}
                        (<Tex math={p.tagTex} />)
                      </>
                    )}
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
                    setWn(2.5);
                    setZeta(0.35);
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
                  <label htmlFor="so-fs-left-view" className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Left Panel:
                  </label>
                  <select
                    id="so-fs-left-view"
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
                <label htmlFor="so-fs-k" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="K" />
                </label>
                <input
                  id="so-fs-k"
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
                  className="w-20 sm:w-24 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Natural Frequency wn */}
              <div className="flex items-center gap-2">
                <label htmlFor="so-fs-wn" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="\omega_n" />
                </label>
                <input
                  id="so-fs-wn"
                  type="number"
                  step={0.1}
                  min={0.05}
                  value={wn}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setWn(Math.max(0.05, v));
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                />
                <input
                  type="range"
                  min={0.2}
                  max={15}
                  step={0.1}
                  value={Math.max(0.2, Math.min(15, wn))}
                  onChange={(e) => setWn(parseFloat(e.target.value))}
                  aria-label="Fullscreen natural frequency slider"
                  className="w-20 sm:w-24 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Damping Ratio zeta */}
              <div className="flex items-center gap-2">
                <label htmlFor="so-fs-zeta" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="\zeta" />
                </label>
                <input
                  id="so-fs-zeta"
                  type="number"
                  step={0.02}
                  value={zeta}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!Number.isNaN(v)) setZeta(v);
                  }}
                  className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                />
                <input
                  type="range"
                  min={-0.6}
                  max={2.5}
                  step={0.02}
                  value={Math.max(-0.6, Math.min(2.5, zeta))}
                  onChange={(e) => setZeta(parseFloat(e.target.value))}
                  aria-label="Fullscreen damping ratio slider"
                  className="w-20 sm:w-24 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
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
                <label htmlFor="so-fs-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  <Tex math="T_{\text{sim}}\ (\text{s})" />
                </label>
                <input
                  id="so-fs-tsim"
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
              <SecondOrderPhysicalMSD
                K={K}
                wn={wn}
                zeta={zeta}
                tSim={tSim}
                simState={simState}
                playbackT={playbackT}
                hoverT={hoverT}
                points={simData.points}
                fullscreen
              />
            ) : (
            <section className="lg:col-span-5 min-h-[360px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complex <Tex math="s" />-Plane Pole Map
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={() => setSZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))} aria-label="Zoom in s-plane" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setSZoom((z) => Math.max(0.35, Number((z / 1.25).toFixed(2))))} aria-label="Zoom out s-plane" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setSZoom(1)} aria-label="Reset s-plane zoom" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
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
                  aria-label="2nd-order s-plane plot fullscreen"
                >
                  <defs>
                    <clipPath id="so-fs-splane-clip">
                      <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#so-fs-splane-clip)">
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
                    <circle cx={sOriginX} cy={sOriginY} r={Math.abs(sToX(safeWn) - sOriginX)} fill="none" strokeDasharray="4 4" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1.25} />
                    {showRays && (
                      <g>
                        <line x1={sOriginX} y1={sOriginY} x2={sToX(-rayLen * Math.cos(thetaRad))} y2={sToY(rayLen * Math.sin(thetaRad))} strokeDasharray="5 3" className="stroke-amber-600/60 dark:stroke-amber-400/60" strokeWidth={1.25} />
                        <line x1={sOriginX} y1={sOriginY} x2={sToX(-rayLen * Math.cos(thetaRad))} y2={sToY(-rayLen * Math.sin(thetaRad))} strokeDasharray="5 3" className="stroke-amber-600/60 dark:stroke-amber-400/60" strokeWidth={1.25} />
                        <path
                          d={`M ${sOriginX - arcR} ${sOriginY} A ${arcR} ${arcR} 0 0 1 ${sOriginX - arcR * Math.cos(thetaRad)} ${sOriginY - arcR * Math.sin(thetaRad)}`}
                          fill="none"
                          className="stroke-amber-600 dark:stroke-amber-400"
                          strokeWidth={1.5}
                        />
                        <foreignObject x={sOriginX - arcR - 78} y={sOriginY - 23} width={72} height={18} className="pointer-events-none overflow-visible">
                          <div className="text-[10px] leading-none text-right whitespace-nowrap text-amber-700 dark:text-amber-300">
                            <Tex math={`\\theta = ${fmt(dampingAngleDeg ?? 0, 1)}^\\circ`} />
                          </div>
                        </foreignObject>
                      </g>
                    )}
                    <line x1={SPAD.left} y1={sOriginY} x2={SPAD.left + SPLOT_W} y2={sOriginY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.5} />
                    {sOriginX >= SPAD.left && sOriginX <= SPAD.left + SPLOT_W && (
                      <line x1={sOriginX} y1={SPAD.top} x2={sOriginX} y2={SPAD.top + SPLOT_H} className="stroke-slate-500" strokeWidth={1.75} />
                    )}
                    {sClampedZeroX - SPAD.left > 75 && (
                      <text x={SPAD.left + 8} y={SPAD.top + 14} className="fill-sky-700/80 dark:fill-sky-300/80 font-mono text-[10px]">LHP · Stable</text>
                    )}
                    {SPAD.left + SPLOT_W - sClampedZeroX > 85 && (
                      <text x={SPAD.left + SPLOT_W - 8} y={SPAD.top + 14} textAnchor="end" className="fill-rose-700/80 dark:fill-rose-300/80 font-mono text-[10px]">RHP · Unstable</text>
                    )}
                    {poles.map((p, idx) => {
                      const px = sToX(p.re);
                      const py = sToY(p.im);
                      const isRhp = p.re > 1e-6;
                      const isJw = Math.abs(p.re) <= 1e-6;
                      const strokeCls = isRhp ? 'stroke-rose-600 dark:stroke-rose-400' : isJw ? 'stroke-amber-600 dark:stroke-amber-400' : 'stroke-sky-600 dark:stroke-sky-400';
                      const textCls = isRhp ? 'text-rose-700 dark:text-rose-300' : isJw ? 'text-amber-700 dark:text-amber-300' : 'text-sky-700 dark:text-sky-300';
                      const arm = hoveredPoleIdx === idx ? 7 : 5.5;
                      return (
                        <g key={idx} className="cursor-pointer" onMouseEnter={() => setHoveredPoleIdx(idx)} onMouseLeave={() => setHoveredPoleIdx(null)}>
                          <circle cx={px} cy={py} r={12} fill="transparent" />
                          {hoveredPoleIdx === idx && <circle cx={px} cy={py} r={10} className="fill-sky-500/10 stroke-sky-500/40" strokeWidth={1} />}
                          <line x1={px - arm} y1={py - arm} x2={px + arm} y2={py + arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                          <line x1={px - arm} y1={py + arm} x2={px + arm} y2={py - arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                          {p.multiplicity > 1 && (
                            <foreignObject x={px + 8} y={py - 18} width={36} height={18} className="pointer-events-none overflow-visible">
                              <div className={`text-[10px] leading-none font-semibold whitespace-nowrap ${textCls}`}>
                                <Tex math={`\\times ${p.multiplicity}`} />
                              </div>
                            </foreignObject>
                          )}
                        </g>
                      );
                    })}
                  </g>
                  <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                  {sxTicks.map((t) => (
                    <text key={`lx-${t}`} x={sToX(t)} y={SPAD.top + SPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{fmt(t, 1)}</text>
                  ))}
                  {syTicks.map((t) => (
                    <text key={`ly-${t}`} x={SPAD.left - 6} y={sToY(t) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{t === 0 ? '0' : `${fmt(t, 1)}j`}</text>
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

                {hoveredPoleIdx !== null && poles[hoveredPoleIdx] && (
                  <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs text-slate-800 dark:text-slate-100 shadow-sm">
                    <Tex
                      math={`s = ${fmtComplexTex(poles[hoveredPoleIdx])}${
                        poles[hoveredPoleIdx].multiplicity > 1 ? `\\ (\\times ${poles[hoveredPoleIdx].multiplicity})` : ''
                      }`}
                    />
                  </div>
                )}
              </div>

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs shrink-0">
                <span className="text-slate-500 dark:text-slate-400">Poles:</span>
                {poles.map((p, i) => (
                  <span
                    key={i}
                    className={`${
                      p.re > 1e-6
                        ? 'text-rose-600 dark:text-rose-400'
                        : Math.abs(p.re) <= 1e-6
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-sky-700 dark:text-sky-400'
                    }`}
                  >
                    <Tex math={`s_{${i + 1}} = ${fmtComplexTex(p)}${p.multiplicity > 1 ? `\\ (\\times ${p.multiplicity})` : ''}`} />
                  </span>
                ))}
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
                  {showStepSpecs && signal === 'step' && stability === 'stable' && Math.abs(K) > 1e-6 && (
                    <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="text-violet-600 dark:text-violet-400">● <Tex math="t_d" /></span>
                      <span className="text-teal-600 dark:text-teal-400">● <Tex math="t_r" /></span>
                      <span className="text-rose-600 dark:text-rose-400">● <Tex math="t_p/M_p" /></span>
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
                  aria-label="2nd-order time response chart fullscreen"
                >
                  <defs>
                    <clipPath id="so-fs-time-clip">
                      <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} />
                    </clipPath>
                  </defs>
                  <g clipPath="url(#so-fs-time-clip)">
                    {txTicks.map((t) => (
                      <line key={`tx-${t}`} x1={tToX(t)} y1={TPAD.top} x2={tToX(t)} y2={TPAD.top + TPLOT_H} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                    ))}
                    {tyTicks.map((y) => (
                      <line key={`ty-${y}`} x1={TPAD.left} y1={tToY(y)} x2={TPAD.left + TPLOT_W} y2={tToY(y)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                    ))}
                    {tToY(0) >= TPAD.top && tToY(0) <= TPAD.top + TPLOT_H && (
                      <line x1={TPAD.left} y1={tToY(0)} x2={TPAD.left + TPLOT_W} y2={tToY(0)} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.25} />
                    )}
                    {stability === 'stable' && signal === 'step' && Math.abs(K) > 1e-6 && (
                      <rect
                        x={TPAD.left}
                        y={Math.min(tToY(K * (1 + settlingTolFrac)), tToY(K * (1 - settlingTolFrac)))}
                        width={TPLOT_W}
                        height={Math.max(1, Math.abs(tToY(K * (1 - settlingTolFrac)) - tToY(K * (1 + settlingTolFrac))))}
                        className="fill-emerald-500/12 dark:fill-emerald-400/12"
                      />
                    )}
                    {stability === 'stable' && signal === 'step' && Math.abs(K) > 1e-6 && showStepSpecs && (!showRef || Math.abs(K - 1) > 1e-6) && (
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

                    {/* Step Transient Parameter Overlays (td, tr, tp, Mp, ts) */}
                    {showStepSpecs && signal === 'step' && stability === 'stable' && Math.abs(K) > 1e-6 && (
                      <g>
                        {/* Rise time tr (10%-90%) */}
                        {stepMetrics.t10 !== null && stepMetrics.t90 !== null && stepMetrics.riseTime !== null && stepMetrics.t90 <= tBounds.tMax && (() => {
                          const x10 = tToX(stepMetrics.t10);
                          const x90 = tToX(stepMetrics.t90);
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
                                  <Tex math={`t_r = ${fmt(stepMetrics.riseTime, 2)}\\,\\text{s}`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}

                        {/* Delay time td (50%) */}
                        {stepMetrics.delayTime !== null && stepMetrics.delayTime <= tBounds.tMax && (() => {
                          const xTd = tToX(stepMetrics.delayTime);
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
                                  <Tex math={`t_d = ${fmt(stepMetrics.delayTime, 2)}\\,\\text{s}`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}

                        {/* Peak time tp & Maximum Overshoot Mp */}
                        {stepMetrics.peakTime !== null && stepMetrics.peakValue !== null && stepMetrics.peakTime <= tBounds.tMax && (() => {
                          const xTp = tToX(stepMetrics.peakTime);
                          const yPeak = tToY(stepMetrics.peakValue);
                          const yK = tToY(K);
                          const yBase = Math.max(TPAD.top, Math.min(TPAD.top + TPLOT_H, tToY(0)));
                          const putRight = xTp + 126 <= TPAD.left + TPLOT_W;
                          const labelX = putRight ? xTp + 7 : xTp - 7;
                          const labelY = K > 0
                            ? Math.max(TPAD.top + 13, yPeak - 6)
                            : Math.min(TPAD.top + TPLOT_H - 6, yPeak + 13);
                          return (
                            <g>
                              <line x1={xTp} y1={yBase} x2={xTp} y2={yK} strokeDasharray="3 2" className="stroke-rose-500/55 dark:stroke-rose-400/55" strokeWidth={1.15} />
                              <line x1={xTp} y1={yK} x2={xTp} y2={yPeak} className="stroke-rose-600 dark:stroke-rose-400" strokeWidth={1.6} />
                              <line x1={xTp - 4} y1={yK} x2={xTp + 4} y2={yK} className="stroke-rose-600 dark:stroke-rose-400" strokeWidth={1.4} />
                              <circle cx={xTp} cy={yPeak} r={4} className="fill-rose-600 dark:fill-rose-400 stroke-white dark:stroke-slate-950" strokeWidth={1.5} />
                              <foreignObject x={putRight ? labelX : labelX - 165} y={labelY - 12} width={165} height={18} className="pointer-events-none overflow-visible">
                                <div className={`text-[10px] leading-none whitespace-nowrap text-rose-700 dark:text-rose-300 ${putRight ? 'text-left' : 'text-right'}`}>
                                  <Tex math={`t_p = ${fmt(stepMetrics.peakTime, 2)}\\,\\text{s} \\cdot M_p = ${fmt(stepMetrics.percentOvershoot ?? 0, 1)}\\%`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}

                        {/* Settling time ts */}
                        {stepMetrics.settlingTime !== null && stepMetrics.settlingY !== null && stepMetrics.settlingTime <= tBounds.tMax && (() => {
                          const xTs = tToX(stepMetrics.settlingTime);
                          const yTs = tToY(stepMetrics.settlingY);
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
                                  <Tex math={`t_s = ${fmt(stepMetrics.settlingTime, 2)}\\,\\text{s}`} />
                                </div>
                              </foreignObject>
                            </g>
                          );
                        })()}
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
                    <text key={`lx-${t}`} x={tToX(t)} y={TPAD.top + TPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{fmt(t, 2)}</text>
                  ))}
                  {tyTicks.map((y) => (
                    <text key={`ly-${y}`} x={TPAD.left - 6} y={tToY(y) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{fmt(y, 2)}</text>
                  ))}
                  <foreignObject x={TPAD.left + TPLOT_W / 2 - 60} y={TH - 20} width={120} height={18} className="pointer-events-none overflow-visible">
                    <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      Time <Tex math="t\ (\text{s})" />
                    </div>
                  </foreignObject>
                  <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Amplitude</text>
                </svg>

                <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
                  {hovered ? (
                    <>
                      <Tex math={`t = ${fmtFixed(hovered.t, 2)}\\,\\text{s}`} />
                      <span className="text-sky-700 dark:text-sky-400">
                        <Tex math={`y = ${fmtFixed(hovered.y, 3)}`} />
                      </span>
                      {showRef && signal !== 'impulse' && (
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
                      {simData.diverged ? 'Response unbounded — clipped' : 'Hover chart to probe values'}
                    </span>
                  )}
                </div>
              </div>

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300 shrink-0">
                <Tex
                  math={`${
                    stepMetrics.delayTime !== null ? `t_d = ${fmtFixed(stepMetrics.delayTime, 2)}\\,\\text{s}` : 't_d = \\text{—}'
                  } \\cdot ${
                    stepMetrics.riseTime !== null ? `t_r = ${fmtFixed(stepMetrics.riseTime, 2)}\\,\\text{s}` : 't_r = \\text{—}'
                  } \\cdot ${
                    stepMetrics.peakTime !== null ? `t_p = ${fmtFixed(stepMetrics.peakTime, 2)}\\,\\text{s}` : 't_p = \\text{—}'
                  } \\cdot ${
                    stepMetrics.percentOvershoot !== null ? `M_p = ${fmtFixed(stepMetrics.percentOvershoot, 1)}\\%` : 'M_p = \\text{—}'
                  } \\cdot ${
                    stepMetrics.settlingTime !== null
                      ? `t_s(${settlingBand.replace('%', '\\%')}) = ${fmtFixed(stepMetrics.settlingTime, 2)}\\,\\text{s}`
                      : 't_s = \\text{—}'
                  }`}
                />
                <Tex math={`y_{ss} = ${steadyYTex} \\;\\cdot\\; e_{ss} = ${steadyETex}`} />
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Main Layout Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Window 1: Parameters & Test Inputs */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Parameters &amp; Test Inputs
            </h2>
            <button
              type="button"
              onClick={() => {
                setK(1);
                setWn(2.5);
                setZeta(0.35);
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
                  <label htmlFor="so-k" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    DC Gain <Tex math="K" />
                  </label>
                  <input
                    id="so-k"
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

              {/* Natural Frequency wn */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="so-wn" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Natural Freq <Tex math="\omega_n\ (\text{rad/s})" />
                  </label>
                  <input
                    id="so-wn"
                    type="number"
                    step={0.1}
                    min={0.05}
                    value={wn}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setWn(Math.max(0.05, v));
                    }}
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                  />
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={15}
                  step={0.1}
                  value={Math.max(0.2, Math.min(15, wn))}
                  onChange={(e) => setWn(parseFloat(e.target.value))}
                  aria-label="Natural frequency slider"
                  className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
              </div>

              {/* Damping Ratio zeta */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="so-zeta" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Damping Ratio <Tex math="\zeta" />
                  </label>
                  <input
                    id="so-zeta"
                    type="number"
                    step={0.02}
                    value={zeta}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!Number.isNaN(v)) setZeta(v);
                    }}
                    className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                  />
                </div>
                <input
                  type="range"
                  min={-0.6}
                  max={2.5}
                  step={0.02}
                  value={Math.max(-0.6, Math.min(2.5, zeta))}
                  onChange={(e) => setZeta(parseFloat(e.target.value))}
                  aria-label="Damping ratio slider"
                  className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                />
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{regimeNode}</span>
                  <Tex math={`\\sigma = ${fmt(sigma, 2)},\\ \\omega_d = ${fmt(wd, 2)}`} />
                </div>
              </div>
            </div>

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
                  <label htmlFor="so-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Time Window <Tex math="T_{\text{sim}}\ (\text{s})" />
                  </label>
                  <input
                    id="so-tsim"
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
                  <button type="button" onClick={() => setSZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))} aria-label="Zoom in s-plane" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setSZoom((z) => Math.max(0.35, Number((z / 1.25).toFixed(2))))} aria-label="Zoom out s-plane" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <button type="button" onClick={() => setSZoom(1)} aria-label="Reset s-plane zoom" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative flex-1 p-2 bg-slate-50/50 dark:bg-[#0B0E17]/60 flex items-center justify-center">
                <svg
                  viewBox={`0 0 ${SW} ${SH}`}
                  className="w-full h-auto block select-none"
                  role="img"
                  aria-label="2nd-order s-plane plot"
                >
                        <defs>
                          <clipPath id="so-splane-clip">
                            <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} />
                          </clipPath>
                        </defs>
                        <g clipPath="url(#so-splane-clip)">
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
                          <circle cx={sOriginX} cy={sOriginY} r={Math.abs(sToX(safeWn) - sOriginX)} fill="none" strokeDasharray="4 4" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1.25} />
                          {showRays && (
                            <g>
                              <line x1={sOriginX} y1={sOriginY} x2={sToX(-rayLen * Math.cos(thetaRad))} y2={sToY(rayLen * Math.sin(thetaRad))} strokeDasharray="5 3" className="stroke-amber-600/60 dark:stroke-amber-400/60" strokeWidth={1.25} />
                              <line x1={sOriginX} y1={sOriginY} x2={sToX(-rayLen * Math.cos(thetaRad))} y2={sToY(-rayLen * Math.sin(thetaRad))} strokeDasharray="5 3" className="stroke-amber-600/60 dark:stroke-amber-400/60" strokeWidth={1.25} />
                              <path
                                d={`M ${sOriginX - arcR} ${sOriginY} A ${arcR} ${arcR} 0 0 1 ${sOriginX - arcR * Math.cos(thetaRad)} ${sOriginY - arcR * Math.sin(thetaRad)}`}
                                fill="none"
                                className="stroke-amber-600 dark:stroke-amber-400"
                                strokeWidth={1.5}
                              />
                              <foreignObject x={sOriginX - arcR - 78} y={sOriginY - 23} width={72} height={18} className="pointer-events-none overflow-visible">
                                <div className="text-[10px] leading-none text-right whitespace-nowrap text-amber-700 dark:text-amber-300">
                                  <Tex math={`\\theta = ${fmt(dampingAngleDeg ?? 0, 1)}^\\circ`} />
                                </div>
                              </foreignObject>
                            </g>
                          )}
                          <line x1={SPAD.left} y1={sOriginY} x2={SPAD.left + SPLOT_W} y2={sOriginY} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.5} />
                          {sOriginX >= SPAD.left && sOriginX <= SPAD.left + SPLOT_W && (
                            <line x1={sOriginX} y1={SPAD.top} x2={sOriginX} y2={SPAD.top + SPLOT_H} className="stroke-slate-500" strokeWidth={1.75} />
                          )}
                          {sClampedZeroX - SPAD.left > 75 && (
                            <text x={SPAD.left + 8} y={SPAD.top + 14} className="fill-sky-700/80 dark:fill-sky-300/80 font-mono text-[10px]">LHP · Stable</text>
                          )}
                          {SPAD.left + SPLOT_W - sClampedZeroX > 85 && (
                            <text x={SPAD.left + SPLOT_W - 8} y={SPAD.top + 14} textAnchor="end" className="fill-rose-700/80 dark:fill-rose-300/80 font-mono text-[10px]">RHP · Unstable</text>
                          )}
                          {poles.map((p, idx) => {
                            const px = sToX(p.re);
                            const py = sToY(p.im);
                            const isRhp = p.re > 1e-6;
                            const isJw = Math.abs(p.re) <= 1e-6;
                            const strokeCls = isRhp ? 'stroke-rose-600 dark:stroke-rose-400' : isJw ? 'stroke-amber-600 dark:stroke-amber-400' : 'stroke-sky-600 dark:stroke-sky-400';
                            const textCls = isRhp ? 'text-rose-700 dark:text-rose-300' : isJw ? 'text-amber-700 dark:text-amber-300' : 'text-sky-700 dark:text-sky-300';
                            const arm = hoveredPoleIdx === idx ? 7 : 5.5;
                            return (
                              <g key={idx} className="cursor-pointer" onMouseEnter={() => setHoveredPoleIdx(idx)} onMouseLeave={() => setHoveredPoleIdx(null)}>
                                <circle cx={px} cy={py} r={12} fill="transparent" />
                                {hoveredPoleIdx === idx && <circle cx={px} cy={py} r={10} className="fill-sky-500/10 stroke-sky-500/40" strokeWidth={1} />}
                                <line x1={px - arm} y1={py - arm} x2={px + arm} y2={py + arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                                <line x1={px - arm} y1={py + arm} x2={px + arm} y2={py - arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                                {p.multiplicity > 1 && (
                                  <foreignObject x={px + 8} y={py - 18} width={36} height={18} className="pointer-events-none overflow-visible">
                                    <div className={`text-[10px] leading-none font-semibold whitespace-nowrap ${textCls}`}>
                                      <Tex math={`\\times ${p.multiplicity}`} />
                                    </div>
                                  </foreignObject>
                                )}
                              </g>
                            );
                          })}
                        </g>
                        <rect x={SPAD.left} y={SPAD.top} width={SPLOT_W} height={SPLOT_H} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                        {sxTicks.map((t) => (
                          <text key={`lx-${t}`} x={sToX(t)} y={SPAD.top + SPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{fmt(t, 1)}</text>
                        ))}
                        {syTicks.map((t) => (
                          <text key={`ly-${t}`} x={SPAD.left - 6} y={sToY(t) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{t === 0 ? '0' : `${fmt(t, 1)}j`}</text>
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

                      {hoveredPoleIdx !== null && poles[hoveredPoleIdx] && (
                        <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs text-slate-800 dark:text-slate-100 shadow-sm">
                          <Tex
                            math={`s = ${fmtComplexTex(poles[hoveredPoleIdx])}${
                              poles[hoveredPoleIdx].multiplicity > 1 ? `\\ (\\times ${poles[hoveredPoleIdx].multiplicity})` : ''
                            }`}
                          />
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Poles:</span>
                      {poles.map((p, i) => (
                        <span
                          key={i}
                          className={`${
                            p.re > 1e-6
                              ? 'text-rose-600 dark:text-rose-400'
                              : Math.abs(p.re) <= 1e-6
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-700 dark:text-sky-400'
                          }`}
                        >
                          <Tex math={`s_{${i + 1}} = ${fmtComplexTex(p)}${p.multiplicity > 1 ? `\\ (\\times ${p.multiplicity})` : ''}`} />
                        </span>
                      ))}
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
                      {showStepSpecs && signal === 'step' && stability === 'stable' && Math.abs(K) > 1e-6 && (
                        <span className="hidden sm:inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="text-violet-600 dark:text-violet-400">● <Tex math="t_d" /></span>
                          <span className="text-teal-600 dark:text-teal-400">● <Tex math="t_r" /></span>
                          <span className="text-rose-600 dark:text-rose-400">● <Tex math="t_p/M_p" /></span>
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
                      aria-label="2nd-order time response chart"
                    >
                        <defs>
                          <clipPath id="so-time-clip">
                            <rect x={TPAD.left} y={TPAD.top} width={TPLOT_W} height={TPLOT_H} />
                          </clipPath>
                        </defs>
                        <g clipPath="url(#so-time-clip)">
                          {txTicks.map((t) => (
                            <line key={`tx-${t}`} x1={tToX(t)} y1={TPAD.top} x2={tToX(t)} y2={TPAD.top + TPLOT_H} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                          ))}
                          {tyTicks.map((y) => (
                            <line key={`ty-${y}`} x1={TPAD.left} y1={tToY(y)} x2={TPAD.left + TPLOT_W} y2={tToY(y)} className="stroke-slate-200 dark:stroke-slate-800" strokeWidth={1} />
                          ))}
                          {tToY(0) >= TPAD.top && tToY(0) <= TPAD.top + TPLOT_H && (
                            <line x1={TPAD.left} y1={tToY(0)} x2={TPAD.left + TPLOT_W} y2={tToY(0)} className="stroke-slate-400 dark:stroke-slate-600" strokeWidth={1.25} />
                          )}
                          {stability === 'stable' && signal === 'step' && Math.abs(K) > 1e-6 && (
                            <rect
                              x={TPAD.left}
                              y={Math.min(tToY(K * (1 + settlingTolFrac)), tToY(K * (1 - settlingTolFrac)))}
                              width={TPLOT_W}
                              height={Math.max(1, Math.abs(tToY(K * (1 - settlingTolFrac)) - tToY(K * (1 + settlingTolFrac))))}
                              className="fill-emerald-500/12 dark:fill-emerald-400/12"
                            />
                          )}
                          {stability === 'stable' && signal === 'step' && Math.abs(K) > 1e-6 && showStepSpecs && (!showRef || Math.abs(K - 1) > 1e-6) && (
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

                          {/* Step Transient Parameter Overlays (td, tr, tp, Mp, ts) */}
                          {showStepSpecs && signal === 'step' && stability === 'stable' && Math.abs(K) > 1e-6 && (
                            <g>
                              {stepMetrics.t10 !== null && stepMetrics.t90 !== null && stepMetrics.riseTime !== null && stepMetrics.t90 <= tBounds.tMax && (() => {
                                const x10 = tToX(stepMetrics.t10);
                                const x90 = tToX(stepMetrics.t90);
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
                                        <Tex math={`t_r = ${fmt(stepMetrics.riseTime, 2)}\\,\\text{s}`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}

                              {stepMetrics.delayTime !== null && stepMetrics.delayTime <= tBounds.tMax && (() => {
                                const xTd = tToX(stepMetrics.delayTime);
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
                                        <Tex math={`t_d = ${fmt(stepMetrics.delayTime, 2)}\\,\\text{s}`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}

                              {stepMetrics.peakTime !== null && stepMetrics.peakValue !== null && stepMetrics.peakTime <= tBounds.tMax && (() => {
                                const xTp = tToX(stepMetrics.peakTime);
                                const yPeak = tToY(stepMetrics.peakValue);
                                const yK = tToY(K);
                                const yBase = Math.max(TPAD.top, Math.min(TPAD.top + TPLOT_H, tToY(0)));
                                const putRight = xTp + 126 <= TPAD.left + TPLOT_W;
                                const labelX = putRight ? xTp + 7 : xTp - 7;
                                const labelY = K > 0
                                  ? Math.max(TPAD.top + 13, yPeak - 6)
                                  : Math.min(TPAD.top + TPLOT_H - 6, yPeak + 13);
                                return (
                                  <g>
                                    <line x1={xTp} y1={yBase} x2={xTp} y2={yK} strokeDasharray="3 2" className="stroke-rose-500/55 dark:stroke-rose-400/55" strokeWidth={1.15} />
                                    <line x1={xTp} y1={yK} x2={xTp} y2={yPeak} className="stroke-rose-600 dark:stroke-rose-400" strokeWidth={1.6} />
                                    <line x1={xTp - 4} y1={yK} x2={xTp + 4} y2={yK} className="stroke-rose-600 dark:stroke-rose-400" strokeWidth={1.4} />
                                    <circle cx={xTp} cy={yPeak} r={4} className="fill-rose-600 dark:fill-rose-400 stroke-white dark:stroke-slate-950" strokeWidth={1.5} />
                                    <foreignObject x={putRight ? labelX : labelX - 165} y={labelY - 12} width={165} height={18} className="pointer-events-none overflow-visible">
                                      <div className={`text-[10px] leading-none whitespace-nowrap text-rose-700 dark:text-rose-300 ${putRight ? 'text-left' : 'text-right'}`}>
                                        <Tex math={`t_p = ${fmt(stepMetrics.peakTime, 2)}\\,\\text{s} \\cdot M_p = ${fmt(stepMetrics.percentOvershoot ?? 0, 1)}\\%`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}

                              {stepMetrics.settlingTime !== null && stepMetrics.settlingY !== null && stepMetrics.settlingTime <= tBounds.tMax && (() => {
                                const xTs = tToX(stepMetrics.settlingTime);
                                const yTs = tToY(stepMetrics.settlingY);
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
                                        <Tex math={`t_s = ${fmt(stepMetrics.settlingTime, 2)}\\,\\text{s}`} />
                                      </div>
                                    </foreignObject>
                                  </g>
                                );
                              })()}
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
                          <text key={`lx-${t}`} x={tToX(t)} y={TPAD.top + TPLOT_H + 14} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{fmt(t, 2)}</text>
                        ))}
                        {tyTicks.map((y) => (
                          <text key={`ly-${y}`} x={TPAD.left - 6} y={tToY(y) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]">{fmt(y, 2)}</text>
                        ))}
                        <foreignObject x={TPAD.left + TPLOT_W / 2 - 60} y={TH - 20} width={120} height={18} className="pointer-events-none overflow-visible">
                          <div className="text-[11px] leading-none text-center text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            Time <Tex math="t\ (\text{s})" />
                          </div>
                        </foreignObject>
                        <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Amplitude</text>
                      </svg>

                      <div className="absolute top-3 right-4 pointer-events-none px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-[11px] text-slate-700 dark:text-slate-200 shadow-sm flex items-center gap-3">
                        {hovered ? (
                          <>
                            <Tex math={`t = ${fmtFixed(hovered.t, 2)}\\,\\text{s}`} />
                            <span className="text-sky-700 dark:text-sky-400">
                              <Tex math={`y = ${fmtFixed(hovered.y, 3)}`} />
                            </span>
                            {showRef && signal !== 'impulse' && (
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
                            {simData.diverged ? 'Response unbounded — clipped' : 'Hover chart to probe values'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {signal === 'step' && stability === 'stable' ? (
                          <>
                            Shaded band indicates <Tex math={`\\pm ${settlingBand.replace('%', '\\%')}`} /> steady-state tolerance
                          </>
                        ) : (
                          'RK4 state-space LTI integration'
                        )}
                      </span>
                      {stability === 'stable' && Math.abs(K) > 1e-6 && (
                        <span className="text-slate-600 dark:text-slate-300">
                          <Tex
                            math={`${
                              stepMetrics.delayTime !== null ? `t_d = ${fmtFixed(stepMetrics.delayTime, 2)}\\,\\text{s}` : 't_d = \\text{—}'
                            } \\cdot ${
                              stepMetrics.riseTime !== null ? `t_r = ${fmtFixed(stepMetrics.riseTime, 2)}\\,\\text{s}` : 't_r = \\text{—}'
                            } \\cdot ${
                              stepMetrics.peakTime !== null ? `t_p = ${fmtFixed(stepMetrics.peakTime, 2)}\\,\\text{s}` : 't_p = \\text{—}'
                            } \\cdot ${
                              stepMetrics.percentOvershoot !== null ? `M_p = ${fmtFixed(stepMetrics.percentOvershoot, 1)}\\%` : 'M_p = \\text{—}'
                            } \\cdot ${
                              stepMetrics.settlingTime !== null
                                ? `t_s(${settlingBand.replace('%', '\\%')}) = ${fmtFixed(stepMetrics.settlingTime, 2)}\\,\\text{s}`
                                : 't_s = \\text{—}'
                            }`}
                          />
                        </span>
                      )}
                    </div>
                  </section>
              </div>

            {/* Physical Analogous System: Mass-Spring-Damper */}
            <SecondOrderPhysicalMSD
              K={K}
              wn={wn}
              zeta={zeta}
              tSim={tSim}
              simState={simState}
              playbackT={playbackT}
              hoverT={hoverT}
              points={simData.points}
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
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Stability &amp; Regime</div>
                    <div className={`mt-1 text-sm font-semibold ${
                      stability === 'stable'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : stability === 'marginally-stable'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}>
                      {stability === 'stable' ? '● Stable (LHP)' : stability === 'marginally-stable' ? '▲ Marginally Stable' : '✖ Unstable (RHP)'}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">{regimeNode}</div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Delay Time <Tex math="t_d\ (50\%)" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {stepMetrics.delayTime !== null ? (
                        <Tex math={`${fmtFixed(stepMetrics.delayTime, 3)}\\,\\text{s}`} />
                      ) : (
                        <Tex math="\text{—}" />
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Tex math="50\%" /> step crossing
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Rise Time <Tex math="t_r\ (10\text{–}90\%)" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {stepMetrics.riseTime !== null ? (
                        <Tex math={`${fmtFixed(stepMetrics.riseTime, 3)}\\,\\text{s}`} />
                      ) : (
                        <Tex math="\text{—}" />
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Tex math="10\% \to 90\%" /> transition
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Peak Time <Tex math="t_p" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {stepMetrics.peakTime !== null ? (
                        <Tex math={`${fmtFixed(stepMetrics.peakTime, 3)}\\,\\text{s}`} />
                      ) : (
                        <Tex math="\text{—}" />
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {stepMetrics.peakValue !== null ? (
                        <Tex math={`y_{\\text{peak}} = ${fmtFixed(stepMetrics.peakValue, 3)}`} />
                      ) : (
                        'No overshoot'
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Max Overshoot <Tex math="M_p\ (\%\text{OS})" />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {stepMetrics.percentOvershoot !== null ? (
                        <Tex math={`${fmtFixed(stepMetrics.percentOvershoot, 2)}\\%`} />
                      ) : (
                        <Tex math="\text{—}" />
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {stepMetrics.overshootAbs !== null ? (
                        <Tex math={`\\Delta y = +${fmtFixed(stepMetrics.overshootAbs, 3)}`} />
                      ) : (
                        'Unbounded / osc.'
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Settling Time <Tex math={`t_s\\ (${settlingBand.replace('%', '\\%')})`} />
                    </div>
                    <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {stepMetrics.settlingTime !== null ? (
                        <Tex math={`${fmtFixed(stepMetrics.settlingTime, 3)}\\,\\text{s}`} />
                      ) : (
                        <Tex math="\text{—}" />
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {stability === 'stable' ? (
                        <Tex math={`|\\sigma|_{\\min} = ${fmt(Math.min(...poles.map((p) => Math.abs(p.re))), 2)}`} />
                      ) : (
                        'No decay'
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Frequency &amp; Angle</div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <Tex math={`\\omega_d = ${fmtFixed(wd, 3)}\\,\\text{rad/s}`} />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {dampingAngleDeg !== null ? (
                        <Tex math={`\\theta = ${fmt(dampingAngleDeg, 1)}^\\circ`} />
                      ) : (
                        'Real poles'
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 bg-white dark:bg-[#111827]">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Steady-State <Tex math="y_{ss} / e_{ss}" />
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      <Tex math={`y = ${steadyYTex}`} />
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      <Tex math={`e_{ss} = ${steadyETex}`} /> · {steadyNote}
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

      <SecondOrderDocsModal isOpen={isDocsOpen} onClose={() => setIsDocsOpen(false)} />
    </div>
  );
};
