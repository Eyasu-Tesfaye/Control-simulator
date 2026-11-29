import React, { useEffect, useMemo, useState } from 'react';
import katex from 'katex';
import { Maximize2, Minimize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

type TestSignal = 'impulse' | 'step' | 'ramp' | 'parabolic';
type SecondOrderInputMode = 'canonical' | 'polynomial' | 'poles';
type SecondOrderPoleType = 'complex' | 'real';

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

const NumericInput: React.FC<{
  id?: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  decimals?: number;
  ariaLabel?: string;
  className?: string;
  onCommit: (val: number) => void;
}> = ({
  id,
  value,
  step = 0.1,
  min,
  max,
  decimals = 4,
  ariaLabel,
  className = '',
  onCommit,
}) => {
  const formatVal = (v: number) => {
    if (!Number.isFinite(v)) return '0';
    const cleaned = Math.abs(v) < 1e-9 ? 0 : v;
    return Number(cleaned.toFixed(decimals)).toString();
  };

  const [draft, setDraft] = useState<string>(() => formatVal(value));
  const [focused, setFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatVal(value));
    }
  }, [value, focused]);

  const clampVal = (v: number) => {
    let out = v;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return out;
  };

  return (
    <input
      id={id}
      type="number"
      step={step}
      min={min}
      max={max}
      aria-label={ariaLabel}
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        const parsed = parseFloat(next);
        if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
          onCommit(clampVal(parsed));
        }
      }}
      onBlur={() => {
        setFocused(false);
        const parsed = parseFloat(draft);
        if (!Number.isNaN(parsed) && Number.isFinite(parsed)) {
          const clamped = clampVal(parsed);
          onCommit(clamped);
          setDraft(formatVal(clamped));
        } else {
          setDraft(formatVal(value));
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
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

function integrateSecondOrderPoly(
  normB0: number,
  normA1: number,
  normA0: number,
  signal: TestSignal,
  tMax: number,
  samples: number
): { points: DataPoint[]; diverged: boolean } {
  let y = 0;
  let dy = signal === 'impulse' ? normB0 : 0;

  const charScale = Math.max(1, Math.sqrt(Math.abs(normA0)), Math.abs(normA1) * 0.5);
  const desiredH = Math.min(tMax / Math.max(samples, 400), 0.05 / charScale, 0.005);
  const steps = Math.min(16000, Math.max(samples, Math.ceil(tMax / desiredH)));
  const h = tMax / steps;
  const stride = Math.max(1, Math.floor(steps / samples));

  const points: DataPoint[] = [
    { t: 0, y, r: evalReference(signal, 0), e: evalReference(signal, 0) - y },
  ];
  let diverged = false;

  const deriv = (t: number, sy: number, sdy: number): [number, number] => {
    const r = signal === 'impulse' ? 0 : evalReference(signal, t);
    return [sdy, normB0 * r - normA1 * sdy - normA0 * sy];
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
  const [inputMode, setInputMode] = useState<SecondOrderInputMode>('canonical');
  const [paramK, setParamK] = useState<number>(1);
  const [paramWn, setParamWn] = useState<number>(2.5);
  const [paramZeta, setParamZeta] = useState<number>(0.35);

  const [b0, setB0] = useState<number>(6.25);
  const [a2, setA2] = useState<number>(1);
  const [a1, setA1] = useState<number>(1.75);
  const [a0, setA0] = useState<number>(6.25);

  const [poleType, setPoleType] = useState<SecondOrderPoleType>('complex');
  const [poleK, setPoleK] = useState<number>(1);
  const [poleSigma, setPoleSigma] = useState<number>(-0.875);
  const [poleWd, setPoleWd] = useState<number>(2.342);
  const [poleP1, setPoleP1] = useState<number>(-1);
  const [poleP2, setPoleP2] = useState<number>(-4);

  const [signal, setSignal] = useState<TestSignal>('step');
  const [tSim, setTSim] = useState<number>(10);
  const [showRef, setShowRef] = useState<boolean>(true);
  const [showStepSpecs, setShowStepSpecs] = useState<boolean>(true);
  const [settlingBand, setSettlingBand] = useState<'2%' | '5%'>('2%');
  const [sZoom, setSZoom] = useState<number>(1);
  const [hoveredPoleIdx, setHoveredPoleIdx] = useState<number | null>(null);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  const safeParamWn = Math.max(0.05, paramWn);
  const safeA2 = Math.abs(a2) < 0.01 ? (a2 >= 0 ? 0.01 : -0.01) : a2;

  const { b0Eff, a2Eff, a1Eff, a0Eff } = useMemo(() => {
    if (inputMode === 'canonical') {
      const c0 = safeParamWn * safeParamWn;
      return {
        b0Eff: paramK * c0,
        a2Eff: 1,
        a1Eff: 2 * paramZeta * safeParamWn,
        a0Eff: c0,
      };
    }
    if (inputMode === 'polynomial') {
      return {
        b0Eff: b0,
        a2Eff: safeA2,
        a1Eff: a1,
        a0Eff: a0,
      };
    }
    if (poleType === 'complex') {
      const c0 = poleSigma * poleSigma + poleWd * poleWd;
      return {
        b0Eff: poleK * c0,
        a2Eff: 1,
        a1Eff: -2 * poleSigma,
        a0Eff: c0,
      };
    }
    const c0 = poleP1 * poleP2;
    return {
      b0Eff: poleK * c0,
      a2Eff: 1,
      a1Eff: -(poleP1 + poleP2),
      a0Eff: c0,
    };
  }, [inputMode, paramK, safeParamWn, paramZeta, b0, safeA2, a1, a0, poleType, poleK, poleSigma, poleWd, poleP1, poleP2]);

  const normB0 = b0Eff / a2Eff;
  const normA1 = a1Eff / a2Eff;
  const normA0 = a0Eff / a2Eff;

  const poles = useMemo<ComplexPole[]>(() => {
    const disc = normA1 * normA1 - 4 * normA0;
    if (Math.abs(disc) < 1e-6) {
      return [{ re: -normA1 / 2, im: 0, multiplicity: 2 }];
    }
    if (disc < 0) {
      return [
        { re: -normA1 / 2, im: Math.sqrt(-disc) / 2, multiplicity: 1 },
        { re: -normA1 / 2, im: -Math.sqrt(-disc) / 2, multiplicity: 1 },
      ];
    }
    const sq = Math.sqrt(disc);
    return [
      { re: (-normA1 + sq) / 2, im: 0, multiplicity: 1 },
      { re: (-normA1 - sq) / 2, im: 0, multiplicity: 1 },
    ];
  }, [normA1, normA0]);

  const hasPositiveA0 = normA0 > 1e-6;
  const isOriginPole = Math.abs(normA0) <= 1e-6 && Math.abs(normA1) > 1e-6;
  const isDoubleOrigin = Math.abs(normA0) <= 1e-6 && Math.abs(normA1) <= 1e-6;
  const maxRe = Math.max(...poles.map((p) => p.re));

  const stability: 'stable' | 'marginally-stable' | 'unstable' =
    maxRe > 1e-5 || isDoubleOrigin
      ? 'unstable'
      : Math.abs(maxRe) <= 1e-5
      ? 'marginally-stable'
      : 'stable';

  const safeWn = hasPositiveA0 ? Math.sqrt(normA0) : Math.sqrt(Math.abs(normA0));
  const zeta = hasPositiveA0
    ? normA1 / (2 * Math.max(1e-6, safeWn))
    : stability === 'stable'
    ? 1.5
    : -0.5;
  const K = Math.abs(normA0) > 1e-6 ? normB0 / normA0 : 0;

  const sigma = -normA1 / 2;
  const disc = normA1 * normA1 - 4 * normA0;
  const wd = disc < -1e-6 ? Math.sqrt(-disc) / 2 : 0;
  const dampingAngleDeg =
    hasPositiveA0 && zeta >= 0 && zeta <= 1 ? (Math.acos(zeta) * 180) / Math.PI : null;

  const switchInputMode = (nextMode: SecondOrderInputMode) => {
    if (nextMode === inputMode) return;
    if (nextMode === 'canonical') {
      if (hasPositiveA0) {
        const w = Math.max(0.05, Math.sqrt(normA0));
        setParamWn(Number(w.toFixed(4)));
        setParamZeta(Number((normA1 / (2 * w)).toFixed(4)));
        setParamK(Number((normB0 / normA0).toFixed(4)));
      } else {
        setParamWn(2);
        setParamZeta(stability === 'unstable' ? -0.25 : 1.5);
        setParamK(1);
      }
    } else if (nextMode === 'polynomial') {
      setB0(Number(b0Eff.toFixed(4)));
      setA2(Number(a2Eff.toFixed(4)));
      setA1(Number(a1Eff.toFixed(4)));
      setA0(Number(a0Eff.toFixed(4)));
    } else {
      setPoleK(Number((Math.abs(normA0) > 1e-6 ? normB0 / normA0 : 1).toFixed(4)));
      if (poles.length === 2 && Math.abs(poles[0].im) > 1e-5) {
        setPoleType('complex');
        setPoleSigma(Number(poles[0].re.toFixed(4)));
        setPoleWd(Number(Math.abs(poles[0].im).toFixed(4)));
      } else {
        setPoleType('real');
        setPoleP1(Number(poles[0].re.toFixed(4)));
        setPoleP2(Number((poles[1]?.re ?? poles[0].re).toFixed(4)));
      }
    }
    setInputMode(nextMode);
  };

  const applyPreset = (pK: number, pWn: number, pZeta: number) => {
    setParamK(pK);
    setParamWn(pWn);
    setParamZeta(pZeta);
    const c0 = pWn * pWn;
    const c1 = 2 * pZeta * pWn;
    setB0(Number((pK * c0).toFixed(4)));
    setA2(1);
    setA1(Number(c1.toFixed(4)));
    setA0(Number(c0.toFixed(4)));
    setPoleK(pK);
    if (Math.abs(pZeta) < 1) {
      setPoleType('complex');
      setPoleSigma(Number((-pZeta * pWn).toFixed(4)));
      setPoleWd(Number((pWn * Math.sqrt(1 - pZeta * pZeta)).toFixed(4)));
    } else {
      const sq = pWn * Math.sqrt(pZeta * pZeta - 1);
      setPoleType('real');
      setPoleP1(Number((-pZeta * pWn + sq).toFixed(4)));
      setPoleP2(Number((-pZeta * pWn - sq).toFixed(4)));
    }
  };

  const regimeNode: React.ReactNode = isDoubleOrigin ? (
    <>
      Double Origin Pole (<Tex math="s^2 = 0" />)
    </>
  ) : isOriginPole ? (
    stability === 'unstable' ? (
      'Unstable Origin + RHP Pole'
    ) : (
      <>
        Type 1 Integrator (<Tex math="s_1 = 0" />)
      </>
    )
  ) : !hasPositiveA0 ? (
    'Unstable Saddle (RHP + LHP)'
  ) : zeta < -1e-5 ? (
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

  const simData = useMemo(
    () => integrateSecondOrderPoly(normB0, normA1, normA0, signal, tSim, 320),
    [normB0, normA1, normA0, signal, tSim]
  );

  const settlingTolFrac = settlingBand === '2%' ? 0.02 : 0.05;

  // Analytical & dense numerical step metrics
  const stepMetrics = useMemo(() => {
    if (stability !== 'stable' || !hasPositiveA0 || Math.abs(K) < 1e-6) {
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
    const dense = integrateSecondOrderPoly(normB0, normA1, normA0, 'step', horizon, 1800).points;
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
  }, [stability, hasPositiveA0, K, safeWn, zeta, poles, normB0, normA1, normA0, tSim, settlingTolFrac]);

  // Steady-state across test inputs
  let steadyYTex = '\\text{—}';
  let steadyETex = '\\text{—}';
  let steadyNote: React.ReactNode = '';
  if (stability === 'unstable') {
    steadyYTex = '\\infty\\ (\\text{Unbounded})';
    steadyETex = '\\infty\\ (\\text{Unbounded})';
    steadyNote = isDoubleOrigin ? 'Double integrator diverges' : 'RHP pole diverges';
  } else if (isOriginPole) {
    const kv = normB0 / normA1;
    steadyYTex = signal === 'impulse' ? fmtFixed(kv, 3) : '\\infty\\ (\\text{Type 1})';
    steadyETex = signal === 'impulse' ? fmtFixed(-kv, 3) : '\\infty\\ (\\text{Ramp/Grow})';
    steadyNote = (
      <>
        Origin pole integrates (<Tex math={`b_0/a_1 = ${fmt(kv, 2)}`} />)
      </>
    );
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
  if (isDoubleOrigin) {
    insightHeadline = (
      <>
        Repeated poles at the origin (<Tex math="s_{1,2} = 0" />) represent a double integrator <Tex math="b_0 / (a_2 s^2)" />.
      </>
    );
    insightBullets.push(
      <>
        Impulse produces a growing ramp, while step, ramp, and parabolic inputs diverge polynomially (<Tex math="t^2, t^3, t^4" />).
      </>
    );
    insightBullets.push(
      <>
        Add positive damping (<Tex math="a_1 > 0" />) and restoring stiffness (<Tex math="a_0 > 0" />) to stabilize into the LHP.
      </>
    );
  } else if (isOriginPole) {
    insightHeadline = (
      <>
        Zero constant term (<Tex math="a_0 = 0" />) creates an origin pole <Tex math="s_1 = 0" /> paired with <Tex math={`s_2 = ${fmt(-normA1, 3)}`} />.
      </>
    );
    insightBullets.push(
      <>
        {stability === 'unstable' ? (
          <>
            Because <Tex math={`s_2 = ${fmt(-normA1, 3)} > 0`} />, the RHP mode grows exponentially.
          </>
        ) : (
          <>
            The LHP pole <Tex math={`s_2 = ${fmt(-normA1, 3)}`} /> decays while the origin pole integrates input area continuously.
          </>
        )}
      </>
    );
    insightBullets.push(
      <>
        Impulse approaches constant <Tex math={`b_0/a_1 = ${fmt(normB0 / normA1, 3)}`} />, whereas step produces a steady ramp.
      </>
    );
  } else if (!hasPositiveA0) {
    const sorted = [...poles].sort((a, b) => b.re - a.re);
    insightHeadline = (
      <>
        Negative <Tex math="a_0 / a_2" /> splits real poles across LHP and RHP (<Tex math={`s_1 = ${fmt(sorted[0].re, 3)},\\ s_2 = ${fmt(sorted[1].re, 3)}`} />).
      </>
    );
    insightBullets.push(
      <>
        The positive RHP root at <Tex math={`s_1 = +${fmt(sorted[0].re, 3)}`} /> dominates, driving exponential <Tex math={`e^{+${fmt(sorted[0].re, 3)}t}`} /> divergence.
      </>
    );
    insightBullets.push(
      <>
        All bounded inputs diverge without oscillation unless <Tex math="a_0 / a_2 > 0" /> and <Tex math="a_1 / a_2 > 0" />.
      </>
    );
  } else if (stability === 'unstable') {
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

  const hovered = useMemo<DataPoint | null>(() => {
    if (hoverT === null || simData.points.length === 0) return null;
    const pts = simData.points;
    const fracIdx = (hoverT / Math.max(1e-9, tBounds.tMax)) * (pts.length - 1);
    const i0 = Math.max(0, Math.min(pts.length - 1, Math.floor(fracIdx)));
    const i1 = Math.max(0, Math.min(pts.length - 1, i0 + 1));
    const p0 = pts[i0];
    const p1 = pts[i1];
    const alpha = p1.t > p0.t ? Math.max(0, Math.min(1, (hoverT - p0.t) / (p1.t - p0.t))) : 0;
    const y = p0.y + alpha * (p1.y - p0.y);
    const r = evalReference(signal, hoverT);
    return { t: hoverT, y, r, e: r - y };
  }, [hoverT, simData.points, tBounds.tMax, signal]);

  const a2LeadTex = Math.abs(a2Eff - 1) < 1e-6 ? 's^2' : `${fmt(a2Eff, 3)}s^2`;
  const a1TermTex =
    Math.abs(a1Eff) > 1e-6
      ? `${a1Eff >= 0 ? ' + ' : ' - '}${Math.abs(Math.abs(a1Eff) - 1) < 1e-6 ? '' : fmt(Math.abs(a1Eff), 3)}s`
      : '';
  const a0TermTex =
    Math.abs(a0Eff) > 1e-6
      ? `${a0Eff >= 0 ? ' + ' : ' - '}${fmt(Math.abs(a0Eff), 3)}`
      : '';
  const denomTex = `${a2LeadTex}${a1TermTex}${a0TermTex}`;
  const tfFullTex = `G(s) = \\frac{${fmt(b0Eff, 3)}}{${denomTex}}`;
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
                onClick={() => applyPreset(p.K, p.wn, p.zeta)}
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
                    onClick={() => applyPreset(p.K, p.wn, p.zeta)}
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
                <button
                  type="button"
                  onClick={() => {
                    applyPreset(1, 2.5, 0.35);
                    setSignal('step');
                    setTSim(10);
                    setShowRef(true);
                    setShowStepSpecs(true);
                    setSettlingBand('2%');
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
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

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              {/* Input Mode Switcher */}
              <div className="flex items-center gap-0.5 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => switchInputMode('canonical')}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    inputMode === 'canonical'
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Tex math="K,\omega_n,\zeta" />
                </button>
                <button
                  type="button"
                  onClick={() => switchInputMode('polynomial')}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    inputMode === 'polynomial'
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Tex math="b_0,a_2,a_1,a_0" />
                </button>
                <button
                  type="button"
                  onClick={() => switchInputMode('poles')}
                  className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    inputMode === 'poles'
                      ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  Poles
                </button>
              </div>

              {inputMode === 'canonical' && (
                <>
                  {/* Gain K */}
                  <div className="flex items-center gap-2">
                    <label htmlFor="so-fs-k" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="K" />
                    </label>
                    <NumericInput
                      id="so-fs-k"
                      step={0.1}
                      value={paramK}
                      onCommit={(v) => setParamK(v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="range"
                      min={-5}
                      max={10}
                      step={0.1}
                      value={Math.max(-5, Math.min(10, paramK))}
                      onChange={(e) => setParamK(parseFloat(e.target.value))}
                      aria-label="Fullscreen DC Gain K slider"
                      className="w-20 sm:w-24 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                    />
                  </div>

                  {/* Natural Frequency wn */}
                  <div className="flex items-center gap-2">
                    <label htmlFor="so-fs-wn" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="\omega_n" />
                    </label>
                    <NumericInput
                      id="so-fs-wn"
                      step={0.1}
                      min={0.05}
                      value={paramWn}
                      onCommit={(v) => setParamWn(Math.max(0.05, v))}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="range"
                      min={0.2}
                      max={15}
                      step={0.1}
                      value={Math.max(0.2, Math.min(15, paramWn))}
                      onChange={(e) => setParamWn(parseFloat(e.target.value))}
                      aria-label="Fullscreen natural frequency slider"
                      className="w-20 sm:w-24 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                    />
                  </div>

                  {/* Damping Ratio zeta */}
                  <div className="flex items-center gap-2">
                    <label htmlFor="so-fs-zeta" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="\zeta" />
                    </label>
                    <NumericInput
                      id="so-fs-zeta"
                      step={0.02}
                      value={paramZeta}
                      onCommit={(v) => setParamZeta(v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                    <input
                      type="range"
                      min={-0.6}
                      max={2.5}
                      step={0.02}
                      value={Math.max(-0.6, Math.min(2.5, paramZeta))}
                      onChange={(e) => setParamZeta(parseFloat(e.target.value))}
                      aria-label="Fullscreen damping ratio slider"
                      className="w-20 sm:w-24 lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                    />
                  </div>
                </>
              )}

              {inputMode === 'polynomial' && (
                <>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="so-fs-b0" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="b_0" />
                    </label>
                    <NumericInput
                      id="so-fs-b0"
                      step={0.25}
                      value={b0}
                      onCommit={(v) => setB0(v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="so-fs-a2" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="a_2" />
                    </label>
                    <NumericInput
                      id="so-fs-a2"
                      step={0.1}
                      value={a2}
                      onCommit={(v) => setA2(Math.abs(v) < 0.01 ? (v >= 0 ? 0.01 : -0.01) : v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="so-fs-a1" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="a_1" />
                    </label>
                    <NumericInput
                      id="so-fs-a1"
                      step={0.1}
                      value={a1}
                      onCommit={(v) => setA1(v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="so-fs-a0" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="a_0" />
                    </label>
                    <NumericInput
                      id="so-fs-a0"
                      step={0.25}
                      value={a0}
                      onCommit={(v) => setA0(v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                </>
              )}

              {inputMode === 'poles' && (
                <>
                  <div className="flex items-center gap-0.5 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setPoleType('complex')}
                      className={`px-2 py-0.5 text-xs rounded transition-colors ${
                        poleType === 'complex'
                          ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Tex math="\sigma \pm j\omega_d" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoleType('real')}
                      className={`px-2 py-0.5 text-xs rounded transition-colors ${
                        poleType === 'real'
                          ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Tex math="p_1, p_2" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="so-fs-pk" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      <Tex math="K" />
                    </label>
                    <NumericInput
                      id="so-fs-pk"
                      step={0.1}
                      value={poleK}
                      onCommit={(v) => setPoleK(v)}
                      className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                    />
                  </div>
                  {poleType === 'complex' ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="so-fs-psig" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <Tex math="\sigma" />
                        </label>
                        <NumericInput
                          id="so-fs-psig"
                          step={0.1}
                          value={poleSigma}
                          onCommit={(v) => setPoleSigma(v)}
                          className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="so-fs-pwd" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <Tex math="\omega_d" />
                        </label>
                        <NumericInput
                          id="so-fs-pwd"
                          step={0.1}
                          min={0}
                          value={poleWd}
                          onCommit={(v) => setPoleWd(Math.max(0, v))}
                          className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="so-fs-pp1" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <Tex math="p_1" />
                        </label>
                        <NumericInput
                          id="so-fs-pp1"
                          step={0.1}
                          value={poleP1}
                          onCommit={(v) => setPoleP1(v)}
                          className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="so-fs-pp2" className="text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          <Tex math="p_2" />
                        </label>
                        <NumericInput
                          id="so-fs-pp2"
                          step={0.1}
                          value={poleP2}
                          onCommit={(v) => setPoleP2(v)}
                          className="w-16 px-1.5 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600"
                        />
                      </div>
                    </>
                  )}
                </>
              )}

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
                <NumericInput
                  id="so-fs-tsim"
                  min={0.5}
                  max={60}
                  step={0.5}
                  value={tSim}
                  onCommit={(v) => setTSim(v)}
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

          {/* Fullscreen Dual-Plot Area: Complex s-Plane (Left) & Time Response (Right) */}
          <div className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Left: Complex s-Plane */}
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
                applyPreset(1, 2.5, 0.35);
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
              {/* Parameter Input Mode Switcher */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Parameter Form
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => switchInputMode('canonical')}
                    className={`px-1.5 py-1.5 text-[11px] font-medium rounded transition-colors text-center ${
                      inputMode === 'canonical'
                        ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Tex math="K,\omega_n,\zeta" />
                  </button>
                  <button
                    type="button"
                    onClick={() => switchInputMode('polynomial')}
                    className={`px-1.5 py-1.5 text-[11px] font-medium rounded transition-colors text-center ${
                      inputMode === 'polynomial'
                        ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Tex math="b_0,a_2,a_1,a_0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => switchInputMode('poles')}
                    className={`px-1.5 py-1.5 text-[11px] font-medium rounded transition-colors text-center ${
                      inputMode === 'poles'
                        ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                    }`}
                  >
                    Direct Poles
                  </button>
                </div>
              </div>

              {inputMode === 'canonical' && (
                <>
                  {/* DC Gain K */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="so-k" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        DC Gain <Tex math="K" />
                      </label>
                      <NumericInput
                        id="so-k"
                        step={0.1}
                        value={paramK}
                        onCommit={(v) => setParamK(v)}
                        className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                      />
                    </div>
                    <input
                      type="range"
                      min={-5}
                      max={10}
                      step={0.1}
                      value={Math.max(-5, Math.min(10, paramK))}
                      onChange={(e) => setParamK(parseFloat(e.target.value))}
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
                      <NumericInput
                        id="so-wn"
                        step={0.1}
                        min={0.05}
                        value={paramWn}
                        onCommit={(v) => setParamWn(Math.max(0.05, v))}
                        className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                      />
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={15}
                      step={0.1}
                      value={Math.max(0.2, Math.min(15, paramWn))}
                      onChange={(e) => setParamWn(parseFloat(e.target.value))}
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
                      <NumericInput
                        id="so-zeta"
                        step={0.02}
                        value={paramZeta}
                        onCommit={(v) => setParamZeta(v)}
                        className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                      />
                    </div>
                    <input
                      type="range"
                      min={-0.6}
                      max={2.5}
                      step={0.02}
                      value={Math.max(-0.6, Math.min(2.5, paramZeta))}
                      onChange={(e) => setParamZeta(parseFloat(e.target.value))}
                      aria-label="Damping ratio slider"
                      className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
                    />
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{regimeNode}</span>
                      <Tex math={`\\sigma = ${fmt(sigma, 2)},\\ \\omega_d = ${fmt(wd, 2)}`} />
                    </div>
                  </div>
                </>
              )}

              {inputMode === 'polynomial' && (
                <div className="space-y-3">
                  <div className="px-2.5 py-2 rounded border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60 text-xs text-center text-slate-700 dark:text-slate-200">
                    <Tex math="G(s) = \frac{b_0}{a_2 s^2 + a_1 s + a_0}" />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="so-b0" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Numerator <Tex math="b_0" />
                    </label>
                    <NumericInput
                      id="so-b0"
                      step={0.25}
                      value={b0}
                      onCommit={(v) => setB0(v)}
                      className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="so-a2" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Coeff <Tex math="a_2\ (s^2)" />
                    </label>
                    <NumericInput
                      id="so-a2"
                      step={0.1}
                      value={a2}
                      onCommit={(v) => setA2(Math.abs(v) < 0.01 ? (v >= 0 ? 0.01 : -0.01) : v)}
                      className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="so-a1" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Coeff <Tex math="a_1\ (s^1)" />
                    </label>
                    <NumericInput
                      id="so-a1"
                      step={0.1}
                      value={a1}
                      onCommit={(v) => setA1(v)}
                      className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="so-a0" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Coeff <Tex math="a_0\ (s^0)" />
                    </label>
                    <NumericInput
                      id="so-a0"
                      step={0.25}
                      value={a0}
                      onCommit={(v) => setA0(v)}
                      className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                    />
                  </div>

                  <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 dark:border-slate-800/80">
                    {hasPositiveA0 ? (
                      <>
                        <Tex math={`K = ${fmt(K, 3)}`} />
                        <Tex math={`\\omega_n = ${fmt(safeWn, 3)}`} />
                        <Tex math={`\\zeta = ${fmt(zeta, 3)}`} />
                      </>
                    ) : (
                      <span>{regimeNode}</span>
                    )}
                  </div>
                </div>
              )}

              {inputMode === 'poles' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setPoleType('complex')}
                      className={`px-2 py-1 text-xs rounded transition-colors ${
                        poleType === 'complex'
                          ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-950 font-medium'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      Complex <Tex math="\sigma \pm j\omega_d" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPoleType('real')}
                      className={`px-2 py-1 text-xs rounded transition-colors ${
                        poleType === 'real'
                          ? 'bg-slate-700 text-white dark:bg-slate-200 dark:text-slate-950 font-medium'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      Real <Tex math="p_1, p_2" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="so-pk" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      DC Gain <Tex math="K" />
                    </label>
                    <NumericInput
                      id="so-pk"
                      step={0.1}
                      value={poleK}
                      onCommit={(v) => setPoleK(v)}
                      className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                    />
                  </div>

                  {poleType === 'complex' ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="so-psig" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Real Part <Tex math="\sigma\ (\text{rad/s})" />
                        </label>
                        <NumericInput
                          id="so-psig"
                          step={0.1}
                          value={poleSigma}
                          onCommit={(v) => setPoleSigma(v)}
                          className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="so-pwd" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Imag Part <Tex math="\omega_d\ (\text{rad/s})" />
                        </label>
                        <NumericInput
                          id="so-pwd"
                          step={0.1}
                          min={0}
                          value={poleWd}
                          onCommit={(v) => setPoleWd(Math.max(0, v))}
                          className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="so-pp1" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Pole <Tex math="p_1\ (\text{rad/s})" />
                        </label>
                        <NumericInput
                          id="so-pp1"
                          step={0.1}
                          value={poleP1}
                          onCommit={(v) => setPoleP1(v)}
                          className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="so-pp2" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Pole <Tex math="p_2\ (\text{rad/s})" />
                        </label>
                        <NumericInput
                          id="so-pp2"
                          step={0.1}
                          value={poleP2}
                          onCommit={(v) => setPoleP2(v)}
                          className="w-28 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
                        />
                      </div>
                    </>
                  )}

                  <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 dark:border-slate-800/80">
                    <span>{regimeNode}</span>
                    {hasPositiveA0 && (
                      <Tex math={`\\omega_n = ${fmt(safeWn, 2)},\\ \\zeta = ${fmt(zeta, 2)}`} />
                    )}
                  </div>
                </div>
              )}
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
                  <NumericInput
                    id="so-tsim"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={tSim}
                    onCommit={(v) => setTSim(v)}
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
    </div>
  );
};
