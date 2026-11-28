import React, { useEffect, useMemo, useState } from 'react';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

type TestSignal = 'impulse' | 'step' | 'ramp' | 'parabolic';
type WindowSlotId = 'all' | 'controls' | 'splane' | 'time' | 'metrics';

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
  K: number;
  wn: number;
  zeta: number;
}

const PRESETS: SecondOrderPreset[] = [
  { id: 'overdamped', label: 'Overdamped', K: 1, wn: 2.0, zeta: 1.6 },
  { id: 'critical', label: 'Critically Damped', K: 1, wn: 2.0, zeta: 1.0 },
  { id: 'underdamped', label: 'Underdamped', K: 1, wn: 2.5, zeta: 0.35 },
  { id: 'undamped', label: 'Undamped (ζ=0)', K: 1, wn: 2.5, zeta: 0.0 },
  { id: 'unstable', label: 'Unstable (ζ<0)', K: 1, wn: 2.0, zeta: -0.2 },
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

function fmtComplex(p: ComplexPole): string {
  const re = Math.abs(p.re) < 1e-7 ? 0 : p.re;
  const im = Math.abs(p.im) < 1e-7 ? 0 : p.im;
  if (im === 0) return fmtFixed(re, 3);
  return `${fmtFixed(re, 3)} ${im >= 0 ? '+' : '−'} j${fmtFixed(Math.abs(im), 3)}`;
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

export const SecondOrderModule: React.FC = () => {
  const [K, setK] = useState<number>(1);
  const [wn, setWn] = useState<number>(2.5);
  const [zeta, setZeta] = useState<number>(0.35);
  const [signal, setSignal] = useState<TestSignal>('step');
  const [tSim, setTSim] = useState<number>(10);
  const [showRef, setShowRef] = useState<boolean>(true);
  const [sZoom, setSZoom] = useState<number>(1);
  const [hoveredPoleIdx, setHoveredPoleIdx] = useState<number | null>(null);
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

  const regime =
    zeta < -1e-5
      ? 'Unstable (RHP)'
      : Math.abs(zeta) <= 1e-5
      ? 'Undamped (ζ = 0)'
      : zeta < 1 - 1e-5
      ? 'Underdamped (0 < ζ < 1)'
      : Math.abs(zeta - 1) <= 1e-5
      ? 'Critically Damped (ζ = 1)'
      : 'Overdamped (ζ > 1)';

  const sigma = -zeta * safeWn;
  const wd = Math.abs(zeta) < 1 ? safeWn * Math.sqrt(1 - zeta * zeta) : 0;
  const dampingAngleDeg =
    zeta >= 0 && zeta <= 1 ? (Math.acos(zeta) * 180) / Math.PI : null;

  const simData = useMemo(
    () => integrateSecondOrder(K, safeWn, zeta, signal, tSim, 320),
    [K, safeWn, zeta, signal, tSim]
  );

  // Analytical & dense numerical step metrics
  const stepMetrics = useMemo(() => {
    if (stability !== 'stable' || Math.abs(K) < 1e-6) {
      return {
        riseTime: null as number | null,
        settlingTime: null as number | null,
        peakTime: null as number | null,
        peakValue: null as number | null,
        percentOvershoot: null as number | null,
      };
    }

    const minAbsRe = Math.min(...poles.map((p) => Math.abs(p.re)));
    const horizon = Math.min(200, Math.max(tSim, 12 / Math.max(0.05, minAbsRe)));
    const dense = integrateSecondOrder(K, safeWn, zeta, 'step', horizon, 1800).points;
    const signK = Math.sign(K);

    let t10: number | null = null;
    let t90: number | null = null;
    for (let i = 1; i < dense.length; i++) {
      if (t10 === null && dense[i - 1].y * signK < 0.1 * Math.abs(K) && dense[i].y * signK >= 0.1 * Math.abs(K)) {
        t10 = interpolateCrossing(dense[i - 1], dense[i], 0.1 * K);
      }
      if (t90 === null && dense[i - 1].y * signK < 0.9 * Math.abs(K) && dense[i].y * signK >= 0.9 * Math.abs(K)) {
        t90 = interpolateCrossing(dense[i - 1], dense[i], 0.9 * K);
        break;
      }
    }
    const riseTime = t10 !== null && t90 !== null ? Math.max(0, t90 - t10) : null;

    let peakTime: number | null = null;
    let peakValue: number | null = null;
    let percentOvershoot: number | null = 0;

    if (zeta > 0 && zeta < 1 - 1e-5) {
      const omegaD = safeWn * Math.sqrt(1 - zeta * zeta);
      peakTime = Math.PI / omegaD;
      percentOvershoot = 100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta));
      peakValue = K * (1 + percentOvershoot / 100);
    }

    const tol = 0.02 * Math.abs(K);
    let lastOut = 0;
    for (let i = 0; i < dense.length; i++) {
      if (Math.abs(dense[i].y - K) > tol) lastOut = i;
    }
    const settlingTime =
      lastOut < dense.length - 1
        ? interpolateCrossing(
            dense[lastOut],
            dense[lastOut + 1],
            K + Math.sign(dense[lastOut].y - K) * tol
          )
        : horizon;

    return { riseTime, settlingTime, peakTime, peakValue, percentOvershoot };
  }, [K, safeWn, zeta, stability, poles, tSim]);

  // Steady-state across test inputs
  let steadyY = '—';
  let steadyE = '—';
  let steadyNote = '';
  if (stability === 'unstable') {
    steadyY = '∞ (Unbounded)';
    steadyE = '∞ (Unbounded)';
    steadyNote = 'RHP poles diverge';
  } else if (stability === 'marginally-stable') {
    steadyY = 'Oscillates';
    steadyE = 'Oscillates';
    steadyNote = `Undamped at ωₙ = ${fmt(safeWn, 2)} rad/s`;
  } else if (signal === 'impulse') {
    steadyY = '0.000';
    steadyE = '0.000';
    steadyNote = 'Decays to 0';
  } else if (signal === 'step') {
    steadyY = fmtFixed(K, 3);
    steadyE = fmtFixed(1 - K, 3);
    steadyNote = Math.abs(1 - K) < 1e-6 ? 'Zero step error' : `Gain offset (K=${fmt(K, 2)})`;
  } else if (signal === 'ramp') {
    if (Math.abs(K - 1) < 1e-6) {
      const lag = (2 * zeta) / safeWn;
      steadyY = 'Tracks t − 2ζ/ωₙ';
      steadyE = fmtFixed(lag, 3);
      steadyNote = `Ramp lag = 2ζ/ωₙ = ${fmt(lag, 3)} s`;
    } else {
      steadyY = `Slope ${fmt(K, 2)}t`;
      steadyE = '∞ (Diverges)';
      steadyNote = 'Ramp error grows when K ≠ 1';
    }
  } else {
    steadyY = `½(${fmt(K, 2)})t²`;
    steadyE = '∞ (Type 0)';
    steadyNote = 'Parabolic error grows';
  }

  // Analytical Pole-Response Connection
  const insightBullets: string[] = [];
  let insightHeadline = '';
  if (stability === 'unstable') {
    insightHeadline = 'Negative damping (ζ < 0) places poles in the right-half plane (Re(s) > 0), producing unbounded growth.';
    insightBullets.push(`Positive real part σ = +${fmt(Math.abs(sigma), 3)} rad/s creates an exponentially growing exp(+σt) envelope.`);
    insightBullets.push(
      Math.abs(zeta) < 1
        ? `Complex RHP pair (±jωd with ωd = ${fmt(wd, 3)} rad/s) oscillates with growing amplitude across Impulse, Step, Ramp, and Parabolic inputs.`
        : 'Two real RHP poles (ζ ≤ −1) cause rapid monotonic divergence without oscillation.'
    );
  } else if (stability === 'marginally-stable') {
    insightHeadline = `Zero damping (ζ = 0) places poles directly on the jω-axis at ±j${fmt(safeWn, 2)}, yielding sustained oscillation.`;
    insightBullets.push('Zero real part (σ = 0) gives zero exponential decay—step input oscillates indefinitely between 0 and 2K (100% OS).');
    insightBullets.push(`Damping angle θ = 90° places poles right on the imaginary axis; ramp and parabolic inputs excite growing/oscillatory tracking error.`);
  } else if (zeta < 1 - 1e-5) {
    insightHeadline = 'Complex conjugate LHP poles combine exponential decay (σ = −ζωₙ) with damped oscillation at frequency ωd.';
    insightBullets.push(`Horizontal distance from jω-axis |σ| = ${fmt(Math.abs(sigma), 3)} sets settling speed (tₛ ≈ 4/|σ| = ${fmt(4 / Math.abs(sigma), 2)} s) and ramp lag 2ζ/ωₙ.`);
    insightBullets.push(`Damping angle θ = arccos(ζ) = ${fmt(dampingAngleDeg ?? 0, 1)}° determines %OS = ${fmt(stepMetrics.percentOvershoot ?? 0, 1)}% and oscillation frequency ωd = ${fmt(wd, 3)} rad/s.`);
  } else if (Math.abs(zeta - 1) <= 1e-5) {
    insightHeadline = `Repeated negative real poles at s = −${fmt(safeWn, 3)} yield the fastest non-oscillatory step response (0% overshoot).`;
    insightBullets.push('Both poles coalesce on the negative real axis (θ = 0°, ωd = 0); decreasing ζ below 1 splits them vertically into complex conjugates.');
    insightBullets.push(`Settling speed is set by the repeated pole distance |σ| = ωₙ = ${fmt(safeWn, 3)} rad/s.`);
  } else {
    const sorted = [...poles].sort((a, b) => b.re - a.re);
    insightHeadline = 'Two distinct negative real poles produce a monotonic overdamped response governed by the slower (dominant) pole.';
    insightBullets.push(`Rightmost pole at s = ${fmt(sorted[0].re, 3)} sits closer to the jω-axis than s = ${fmt(sorted[1].re, 3)}, setting rise and settling times.`);
    insightBullets.push('Increasing ζ pushes the dominant pole closer to the jω-axis, slowing rise time and enlarging ramp tracking lag 2ζ/ωₙ.');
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
  const c1 = 2 * zeta * safeWn;
  const c0 = safeWn * safeWn;
  const b0 = K * c0;
  const denomStr =
    's²' +
    (Math.abs(c1) > 1e-6 ? `${c1 >= 0 ? ' + ' : ' − '}${fmt(Math.abs(c1), 3)}s` : '') +
    ` + ${fmt(c0, 3)}`;
  const activeSignalInfo = SIGNALS.find((s) => s.id === signal)!;

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Transfer Function & Boundary Presets */}
      {fullscreenWindow === null && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                2nd-Order G(s) =
              </span>
              <div className="inline-flex flex-col items-center font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100 leading-tight">
                <span className="px-2 pb-0.5 border-b border-slate-400 dark:border-slate-500">
                  {fmt(b0, 3)}
                </span>
                <span className="px-2 pt-0.5">{denomStr}</span>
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
              Boundary Cases:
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
                  2nd-Order LTI
                </span>
                <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                  <span className="text-slate-500 dark:text-slate-400">G(s) =</span>
                  <span>
                    {fmt(b0, 3)} / ({denomStr})
                  </span>
                </div>
                <span
                  className={`text-xs font-mono ${
                    stability === 'stable'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : stability === 'marginally-stable'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {regime} · σ={fmt(sigma, 2)}, ωd={fmt(wd, 2)}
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
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setK(1);
                    setWn(2.5);
                    setZeta(0.35);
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
                <label htmlFor="so-fs-k" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                  K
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
                  ωₙ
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
                  ζ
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
                  T_sim (s)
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
                        <text x={sOriginX - arcR - 6} y={sOriginY - 11} textAnchor="end" className="fill-amber-700 dark:fill-amber-300 font-mono text-[10px]">
                          θ={fmt(dampingAngleDeg ?? 0, 1)}°
                        </text>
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
                      const fillCls = isRhp ? 'fill-rose-700 dark:fill-rose-300' : isJw ? 'fill-amber-700 dark:fill-amber-300' : 'fill-sky-700 dark:fill-sky-300';
                      const arm = hoveredPoleIdx === idx ? 7 : 5.5;
                      return (
                        <g key={idx} className="cursor-pointer" onMouseEnter={() => setHoveredPoleIdx(idx)} onMouseLeave={() => setHoveredPoleIdx(null)}>
                          <circle cx={px} cy={py} r={12} fill="transparent" />
                          {hoveredPoleIdx === idx && <circle cx={px} cy={py} r={10} className="fill-sky-500/10 stroke-sky-500/40" strokeWidth={1} />}
                          <line x1={px - arm} y1={py - arm} x2={px + arm} y2={py + arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                          <line x1={px - arm} y1={py + arm} x2={px + arm} y2={py - arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                          {p.multiplicity > 1 && (
                            <text x={px + 8} y={py - 6} className={`${fillCls} font-mono text-[10px] font-semibold`}>×{p.multiplicity}</text>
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
                  <text x={SPAD.left + SPLOT_W / 2} y={SH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Re(s) — σ (rad/s)</text>
                  <text x={14} y={SPAD.top + SPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${SPAD.top + SPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Im(s) — jω</text>
                </svg>

                {hoveredPoleIdx !== null && poles[hoveredPoleIdx] && (
                  <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 shadow-sm">
                    s = {fmtComplex(poles[hoveredPoleIdx])}{poles[hoveredPoleIdx].multiplicity > 1 ? ` (×${poles[hoveredPoleIdx].multiplicity})` : ''}
                  </div>
                )}
              </div>

              <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs shrink-0">
                <span className="text-slate-500 dark:text-slate-400">Poles:</span>
                {poles.map((p, i) => (
                  <span
                    key={i}
                    className={`font-mono tabular-nums ${
                      p.re > 1e-6
                        ? 'text-rose-600 dark:text-rose-400'
                        : Math.abs(p.re) <= 1e-6
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-sky-700 dark:text-sky-400'
                    }`}
                  >
                    s<sub>{i + 1}</sub> = {fmtComplex(p)}{p.multiplicity > 1 ? ` (×${p.multiplicity})` : ''}
                  </span>
                ))}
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
                    {signal === 'step' && stepMetrics.peakTime !== null && stepMetrics.peakValue !== null && stepMetrics.peakTime <= tBounds.tMax && (
                      <g>
                        <circle cx={tToX(stepMetrics.peakTime)} cy={tToY(stepMetrics.peakValue)} r={4} className="fill-white dark:fill-slate-900 stroke-sky-600 dark:stroke-sky-400" strokeWidth={2} />
                        <text x={tToX(stepMetrics.peakTime) + 6} y={Math.max(TPAD.top + 12, tToY(stepMetrics.peakValue) - 6)} className="fill-sky-700 dark:fill-sky-300 font-mono text-[10px]">
                          Peak ({fmt(stepMetrics.peakTime, 2)}s, {fmt(stepMetrics.peakValue, 2)})
                        </text>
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
                  <text x={TPAD.left + TPLOT_W / 2} y={TH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Time t (s)</text>
                  <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Amplitude</text>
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
                  {stepMetrics.riseTime !== null ? `tᵣ=${fmtFixed(stepMetrics.riseTime, 2)}s` : 'tᵣ=—'} ·{' '}
                  {stepMetrics.settlingTime !== null ? `tₛ=${fmtFixed(stepMetrics.settlingTime, 2)}s` : 'tₛ=—'} ·{' '}
                  {stepMetrics.peakTime !== null ? `tₚ=${fmtFixed(stepMetrics.peakTime, 2)}s` : 'tₚ=—'} ·{' '}
                  {stepMetrics.percentOvershoot !== null ? `%OS=${fmtFixed(stepMetrics.percentOvershoot, 1)}%` : '%OS=—'}
                </span>
                <span>
                  y_ss={steadyY} · e_ss={steadyE}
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
        {/* Window 1: Parameters & Test Inputs */}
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
                    setWn(2.5);
                    setZeta(0.35);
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
                  <label htmlFor="so-k" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    DC Gain K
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
                    Natural Freq ωₙ <span className="text-slate-400 font-mono">(rad/s)</span>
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
                    Damping Ratio ζ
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
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  <span>{regime}</span>
                  <span>σ = {fmt(sigma, 2)}, ωd = {fmt(wd, 2)}</span>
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
                        <div className="text-[10px] font-mono opacity-80">{sig.expr}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="so-tsim" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Time Window T_sim <span className="text-slate-400 font-mono">(s)</span>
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
                        <button type="button" onClick={() => setSZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))} aria-label="Zoom in s-plane" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setSZoom((z) => Math.max(0.35, Number((z / 1.25).toFixed(2))))} aria-label="Zoom out s-plane" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setSZoom(1)} aria-label="Reset s-plane zoom" className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors">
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
                              <text x={sOriginX - arcR - 6} y={sOriginY - 11} textAnchor="end" className="fill-amber-700 dark:fill-amber-300 font-mono text-[10px]">
                                θ={fmt(dampingAngleDeg ?? 0, 1)}°
                              </text>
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
                            const fillCls = isRhp ? 'fill-rose-700 dark:fill-rose-300' : isJw ? 'fill-amber-700 dark:fill-amber-300' : 'fill-sky-700 dark:fill-sky-300';
                            const arm = hoveredPoleIdx === idx ? 7 : 5.5;
                            return (
                              <g key={idx} className="cursor-pointer" onMouseEnter={() => setHoveredPoleIdx(idx)} onMouseLeave={() => setHoveredPoleIdx(null)}>
                                <circle cx={px} cy={py} r={12} fill="transparent" />
                                {hoveredPoleIdx === idx && <circle cx={px} cy={py} r={10} className="fill-sky-500/10 stroke-sky-500/40" strokeWidth={1} />}
                                <line x1={px - arm} y1={py - arm} x2={px + arm} y2={py + arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                                <line x1={px - arm} y1={py + arm} x2={px + arm} y2={py - arm} className={strokeCls} strokeWidth={2.5} strokeLinecap="round" />
                                {p.multiplicity > 1 && (
                                  <text x={px + 8} y={py - 6} className={`${fillCls} font-mono text-[10px] font-semibold`}>×{p.multiplicity}</text>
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
                        <text x={SPAD.left + SPLOT_W / 2} y={SH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Re(s) — σ (rad/s)</text>
                        <text x={14} y={SPAD.top + SPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${SPAD.top + SPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Im(s) — jω</text>
                      </svg>

                      {hoveredPoleIdx !== null && poles[hoveredPoleIdx] && (
                        <div className="absolute top-3 left-14 pointer-events-none px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 shadow-sm">
                          s = {fmtComplex(poles[hoveredPoleIdx])}{poles[hoveredPoleIdx].multiplicity > 1 ? ` (×${poles[hoveredPoleIdx].multiplicity})` : ''}
                        </div>
                      )}
                    </div>

                    <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Poles:</span>
                      {poles.map((p, i) => (
                        <span
                          key={i}
                          className={`font-mono tabular-nums ${
                            p.re > 1e-6
                              ? 'text-rose-600 dark:text-rose-400'
                              : Math.abs(p.re) <= 1e-6
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-sky-700 dark:text-sky-400'
                          }`}
                        >
                          s<sub>{i + 1}</sub> = {fmtComplex(p)}{p.multiplicity > 1 ? ` (×${p.multiplicity})` : ''}
                        </span>
                      ))}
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
                          {signal === 'step' && stepMetrics.peakTime !== null && stepMetrics.peakValue !== null && stepMetrics.peakTime <= tBounds.tMax && (
                            <g>
                              <circle cx={tToX(stepMetrics.peakTime)} cy={tToY(stepMetrics.peakValue)} r={4} className="fill-white dark:fill-slate-900 stroke-sky-600 dark:stroke-sky-400" strokeWidth={2} />
                              <text x={tToX(stepMetrics.peakTime) + 6} y={Math.max(TPAD.top + 12, tToY(stepMetrics.peakValue) - 6)} className="fill-sky-700 dark:fill-sky-300 font-mono text-[10px]">
                                Peak ({fmt(stepMetrics.peakTime, 2)}s, {fmt(stepMetrics.peakValue, 2)})
                              </text>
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
                        <text x={TPAD.left + TPLOT_W / 2} y={TH - 6} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Time t (s)</text>
                        <text x={14} y={TPAD.top + TPLOT_H / 2} textAnchor="middle" transform={`rotate(-90 14 ${TPAD.top + TPLOT_H / 2})`} className="fill-slate-600 dark:fill-slate-400 font-mono text-[11px]">Amplitude</text>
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
                      <span>{signal === 'step' && stability === 'stable' ? 'Shaded band indicates ±2% steady-state tolerance' : 'RK4 state-space LTI integration'}</span>
                      {stepMetrics.settlingTime !== null && signal === 'step' && (
                        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          tₛ (2%) = {fmtFixed(stepMetrics.settlingTime, 3)} s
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
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">{regime}</div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rise Time tᵣ (10–90%)</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {stepMetrics.riseTime !== null ? fmtFixed(stepMetrics.riseTime, 3) : '—'}
                      {stepMetrics.riseTime !== null && <span className="text-xs font-normal text-slate-400 ml-1">s</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">Step transition</div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Settling Time tₛ (2%)</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {stepMetrics.settlingTime !== null ? fmtFixed(stepMetrics.settlingTime, 3) : '—'}
                      {stepMetrics.settlingTime !== null && <span className="text-xs font-normal text-slate-400 ml-1">s</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {stability === 'stable' ? `|σ|_min = ${fmt(Math.min(...poles.map((p) => Math.abs(p.re))), 2)}` : 'No decay'}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Peak Time tₚ</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {stepMetrics.peakTime !== null ? fmtFixed(stepMetrics.peakTime, 3) : '—'}
                      {stepMetrics.peakTime !== null && <span className="text-xs font-normal text-slate-400 ml-1">s</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {stepMetrics.peakValue !== null ? `y_peak = ${fmtFixed(stepMetrics.peakValue, 3)}` : 'No overshoot'}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Overshoot %OS</div>
                    <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {stepMetrics.percentOvershoot !== null ? fmtFixed(stepMetrics.percentOvershoot, 2) : '—'}
                      {stepMetrics.percentOvershoot !== null && <span className="text-xs font-normal text-slate-400 ml-1">%</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {dampingAngleDeg !== null ? `θ = ${fmt(dampingAngleDeg, 1)}°` : 'Real poles'}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Steady-State y_ss / e_ss</div>
                    <div className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                      y={steadyY}
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      e_ss={steadyE} · {steadyNote}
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
