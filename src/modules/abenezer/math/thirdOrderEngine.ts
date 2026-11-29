import { expm, matrix, complex, multiply, divide, subtract, abs, type Complex } from 'mathjs';

export type ModelMode = 'modeA' | 'modeB';
export type InputSignalType = 'impulse' | 'step' | 'ramp' | 'parabolic';
export type StabilityStatus = 'stable' | 'marginally-stable' | 'unstable';
export type SettlingBand = '2%' | '5%';

export interface ModeAParams {
  K: number;
  wn: number;
  zeta: number;
  p3: number;
}

export interface ModeBParams {
  K: number;
  a2: number;
  a1: number;
  a0: number;
}

export interface InputSignalConfig {
  type: InputSignalType;
  amplitude: number; // Scale factor for step/ramp/parabolic (and impulse weight)
}

export interface PolynomialPlant {
  b0: number; // Numerator constant in G(s) = b0 / (s^3 + a2 s^2 + a1 s + a0)
  a2: number;
  a1: number;
  a0: number;
}

export interface CalculatedPole {
  id: string;
  label: string;
  re: number;
  im: number;
  isComplex: boolean;
  conjugatePartnerId: string | null;
  multiplicity: number;
  distanceToImagAxis: number;
  region: 'LHP' | 'Imaginary Axis' | 'RHP';
}

export interface StateSpaceModel {
  A: [[number, number, number], [number, number, number], [number, number, number]];
  B: [number, number, number];
  C: [number, number, number];
  D: number;
}

export interface SimSample {
  t: number;
  y: number;
  r: number;
  e: number;
}

export interface SimulationResult {
  samples: SimSample[];
  diverged: boolean;
  effectiveSubsteps: number;
}

export interface ModalContribution {
  poleLabel: string;
  re: number;
  im: number;
  isComplexPair: boolean;
  multiplicity: number;
  impulseResidueMag: number;
  stepWeightMag: number | null;
  relativeStepShare: number | null;
  relativeImpulseShare: number;
}

export interface TransientMetrics {
  applicableToActiveInput: boolean;
  riseTime: number | null; // 10% to 90% of steady-state value
  t10: number | null;
  t90: number | null;
  peakTime: number | null;
  peakValue: number | null;
  percentOvershoot: number | null;
  settlingTime: number | null;
  settlingBand: SettlingBand;
  settlingWithinWindow: boolean;
  steadyStateValue: number | null;
  steadyStateDescription: string;
  steadyStateError: number | null;
  steadyStateErrorDescription: string;
  impulsePeakTime: number | null;
  impulsePeakValue: number | null;
}

export interface ThirdOrderPreset {
  id: string;
  label: string;
  description: string;
  mode: ModelMode;
  modeA?: ModeAParams;
  modeB?: ModeBParams;
}

export const THIRD_ORDER_PRESETS: ThirdOrderPreset[] = [
  {
    id: 'fast-p3',
    label: 'Fast 3rd Pole',
    description: 'p₃ far in LHP (|p₃| ≫ |σ|); 2nd-order pair dominates',
    mode: 'modeA',
    modeA: { K: 8, wn: 2.5, zeta: 0.35, p3: 8.0 },
  },
  {
    id: 'dominant-p3',
    label: 'Slow 3rd Pole',
    description: 'p₃ closer to jω-axis than complex pair; slows settling',
    mode: 'modeA',
    modeA: { K: 0.6, wn: 3.0, zeta: 0.45, p3: 0.6 },
  },
  {
    id: 'critical-triple',
    label: 'Critically Damped',
    description: 'ζ = 1 with matching real pole (repeated LHP poles)',
    mode: 'modeA',
    modeA: { K: 2.0, wn: 2.0, zeta: 1.0, p3: 2.0 },
  },
  {
    id: 'marginal-jw',
    label: 'Marginal (jω Pair)',
    description: 'ζ = 0 places complex pair on the imaginary axis',
    mode: 'modeA',
    modeA: { K: 2.0, wn: 2.5, zeta: 0.0, p3: 2.0 },
  },
  {
    id: 'unstable-rhp',
    label: 'Unstable (RHP)',
    description: 'Negative damping or negative p₃ moves poles to RHP',
    mode: 'modeA',
    modeA: { K: 2.0, wn: 2.0, zeta: -0.18, p3: 2.0 },
  },
  {
    id: 'poly-butterworth',
    label: '3rd-Order Butterworth',
    description: 'Normalized polynomial s³ + 2s² + 2s + 1',
    mode: 'modeB',
    modeB: { K: 1, a2: 2, a1: 2, a0: 1 },
  },
  {
    id: 'poly-type1',
    label: 'Type-1 (Pole at Origin)',
    description: 's³ + 3s² + 2s = s(s+1)(s+2)',
    mode: 'modeB',
    modeB: { K: 2, a2: 3, a1: 2, a0: 0 },
  },
];

const ZERO_TOL = 1e-6;
const CLUSTER_TOL = 1e-4;

function cleanZero(x: number, tol = 1e-9): number {
  return Math.abs(x) < tol ? 0 : x;
}

export function modeAToPolynomial(params: ModeAParams): PolynomialPlant {
  const wn = Math.max(0.05, params.wn);
  const { K, zeta, p3 } = params;
  const twoZetaWn = 2 * zeta * wn;
  const wnSq = wn * wn;

  return {
    b0: K * wnSq,
    a2: twoZetaWn + p3,
    a1: wnSq + twoZetaWn * p3,
    a0: wnSq * p3,
  };
}

export function modeBToPolynomial(params: ModeBParams): PolynomialPlant {
  return {
    b0: params.K,
    a2: params.a2,
    a1: params.a1,
    a0: params.a0,
  };
}

function classifyRegion(re: number): 'LHP' | 'Imaginary Axis' | 'RHP' {
  if (Math.abs(re) <= ZERO_TOL) return 'Imaginary Axis';
  return re < 0 ? 'LHP' : 'RHP';
}

function finalizePoles(rawRoots: { re: number; im: number }[]): CalculatedPole[] {
  // Normalize near-zero imaginary parts and tiny negative zeros
  const normalized = rawRoots.map((r) => {
    const im = Math.abs(r.im) < 1e-6 ? 0 : r.im;
    const re = cleanZero(r.re, 1e-8);
    return { re, im };
  });

  // Sort deterministically: complex pairs first (by Re desc, Im desc), or Re desc then Im desc
  normalized.sort((a, b) => {
    if (Math.abs(a.re - b.re) > 1e-5) return b.re - a.re;
    if (Math.abs(Math.abs(a.im) - Math.abs(b.im)) > 1e-5) return Math.abs(b.im) - Math.abs(a.im);
    return b.im - a.im;
  });

  // Compute multiplicities by clustering roots within relative tolerance
  const multiplicities = normalized.map((r, idx) => {
    const scale = 1 + Math.hypot(r.re, r.im);
    const tol = CLUSTER_TOL * scale;
    let count = 0;
    for (let j = 0; j < normalized.length; j++) {
      const d = Math.hypot(r.re - normalized[j].re, r.im - normalized[j].im);
      if (d <= tol) count++;
    }
    // Snap clustered roots to exact average for clean downstream display
    if (count > 1 && idx >= 0) {
      return count;
    }
    return 1;
  });

  const poles: CalculatedPole[] = normalized.map((r, i) => {
    const isComplex = Math.abs(r.im) > 1e-6;
    const re = cleanZero(r.re, 1e-7);
    const im = cleanZero(r.im, 1e-7);
    return {
      id: `p${i + 1}`,
      label: `p_${i + 1}`,
      re,
      im,
      isComplex,
      conjugatePartnerId: null,
      multiplicity: multiplicities[i],
      distanceToImagAxis: Math.abs(re),
      region: classifyRegion(re),
    };
  });

  // Link complex conjugate pairs
  for (let i = 0; i < poles.length; i++) {
    if (!poles[i].isComplex || poles[i].conjugatePartnerId) continue;
    for (let j = i + 1; j < poles.length; j++) {
      if (
        poles[j].isComplex &&
        !poles[j].conjugatePartnerId &&
        Math.abs(poles[i].re - poles[j].re) < 1e-4 &&
        Math.abs(poles[i].im + poles[j].im) < 1e-4
      ) {
        poles[i].conjugatePartnerId = poles[j].id;
        poles[j].conjugatePartnerId = poles[i].id;
        break;
      }
    }
  }

  return poles;
}

export function solveModeAPoles(params: ModeAParams): CalculatedPole[] {
  const wn = Math.max(0.05, params.wn);
  const { zeta, p3 } = params;
  const roots: { re: number; im: number }[] = [];

  if (Math.abs(Math.abs(zeta) - 1) <= 1e-7) {
    // Critically damped (or negative repeated)
    const r = -zeta * wn;
    roots.push({ re: r, im: 0 }, { re: r, im: 0 });
  } else if (Math.abs(zeta) > 1) {
    // Overdamped (or negative overdamped): two real roots
    const sq = wn * Math.sqrt(zeta * zeta - 1);
    roots.push({ re: -zeta * wn + sq, im: 0 }, { re: -zeta * wn - sq, im: 0 });
  } else {
    // Underdamped or undamped: complex conjugate pair
    const re = -zeta * wn;
    const wd = wn * Math.sqrt(1 - zeta * zeta);
    roots.push({ re, im: wd }, { re, im: -wd });
  }

  roots.push({ re: -p3, im: 0 });
  return finalizePoles(roots);
}

function evalCubicReal(s: number, a2: number, a1: number, a0: number): number {
  return ((s + a2) * s + a1) * s + a0;
}

function evalCubicDerivReal(s: number, a2: number, a1: number): number {
  return (3 * s + 2 * a2) * s + a1;
}

function polishRealRoot(sInit: number, a2: number, a1: number, a0: number): number {
  let s = sInit;
  for (let i = 0; i < 8; i++) {
    const f = evalCubicReal(s, a2, a1, a0);
    const df = evalCubicDerivReal(s, a2, a1);
    if (Math.abs(f) < 1e-13) break;
    if (Math.abs(df) < 1e-10) break; // Near repeated root — stop to avoid jumping
    const next = s - f / df;
    if (Math.abs(next - s) < 1e-13) {
      s = next;
      break;
    }
    s = next;
  }
  return s;
}

/**
 * Reliable analytical + polished cubic root solver for:
 * s^3 + a2*s^2 + a1*s + a0 = 0
 */
export function solveCubicRoots(a2: number, a1: number, a0: number): CalculatedPole[] {
  const scale = Math.max(1, Math.abs(a2), Math.sqrt(Math.abs(a1)), Math.cbrt(Math.abs(a0)));

  // Depress cubic: s = t - a2/3 => t^3 + p*t + q = 0
  const a2Sq = a2 * a2;
  const p = a1 - a2Sq / 3;
  const q = (2 * a2Sq * a2) / 27 - (a2 * a1) / 3 + a0;
  const disc = (q * q) / 4 + (p * p * p) / 27;
  const shift = -a2 / 3;

  const rawRoots: { re: number; im: number }[] = [];

  // Triple root case
  if (Math.abs(p) < 1e-11 * scale * scale && Math.abs(q) < 1e-11 * scale * scale * scale) {
    rawRoots.push({ re: shift, im: 0 }, { re: shift, im: 0 }, { re: shift, im: 0 });
    return finalizePoles(rawRoots);
  }

  if (disc > 1e-12 * Math.pow(scale, 6)) {
    // One real root and one complex conjugate pair
    const sqrtDisc = Math.sqrt(disc);
    const u = Math.cbrt(-q / 2 + sqrtDisc);
    const v = Math.cbrt(-q / 2 - sqrtDisc);
    let r1 = u + v + shift;
    r1 = polishRealRoot(r1, a2, a1, a0);

    // Synthetic division: s^2 + b*s + c = 0
    const b = a2 + r1;
    const c = a1 + b * r1;
    const qDisc = b * b - 4 * c;
    rawRoots.push({ re: r1, im: 0 });
    if (qDisc < 0) {
      const im = Math.sqrt(-qDisc) / 2;
      rawRoots.push({ re: -b / 2, im }, { re: -b / 2, im: -im });
    } else {
      const sq = Math.sqrt(qDisc);
      rawRoots.push({ re: (-b + sq) / 2, im: 0 }, { re: (-b - sq) / 2, im: 0 });
    }
  } else {
    // Three real roots (disc <= 0)
    const pNeg = Math.max(1e-30, -p);
    const r = 2 * Math.sqrt(pNeg / 3);
    const cosArg = Math.max(-1, Math.min(1, ((3 * q) / (2 * p)) * Math.sqrt(3 / pNeg)));
    const phi = Math.acos(cosArg);

    const tRoots = [
      r * Math.cos(phi / 3),
      r * Math.cos((phi - 2 * Math.PI) / 3),
      r * Math.cos((phi - 4 * Math.PI) / 3),
    ];

    // Check if double root exists (disc ~ 0)
    const isDouble = Math.abs(disc) <= 1e-8 * Math.pow(scale, 6);
    if (isDouble) {
      // Find the simple root vs double root: double root satisfies 3t^2 + p = 0 => t_d = sign(q)*sqrt(-p/3)
      // Pick the root furthest from the other two as the simple root and polish it, then deflate
      tRoots.sort((x, y) => x - y);
      const d01 = Math.abs(tRoots[1] - tRoots[0]);
      const d12 = Math.abs(tRoots[2] - tRoots[1]);
      if (d01 < 1e-4 * scale) {
        const simple = polishRealRoot(tRoots[2] + shift, a2, a1, a0);
        const dbl = -(a2 + simple) / 2;
        rawRoots.push({ re: simple, im: 0 }, { re: dbl, im: 0 }, { re: dbl, im: 0 });
      } else if (d12 < 1e-4 * scale) {
        const simple = polishRealRoot(tRoots[0] + shift, a2, a1, a0);
        const dbl = -(a2 + simple) / 2;
        rawRoots.push({ re: simple, im: 0 }, { re: dbl, im: 0 }, { re: dbl, im: 0 });
      } else {
        for (const tr of tRoots) {
          rawRoots.push({ re: polishRealRoot(tr + shift, a2, a1, a0), im: 0 });
        }
      }
    } else {
      for (const tr of tRoots) {
        rawRoots.push({ re: polishRealRoot(tr + shift, a2, a1, a0), im: 0 });
      }
    }
  }

  return finalizePoles(rawRoots);
}

export function buildStateSpace(plant: PolynomialPlant): StateSpaceModel {
  return {
    A: [
      [0, 1, 0],
      [0, 0, 1],
      [-plant.a0, -plant.a1, -plant.a2],
    ],
    B: [0, 0, 1],
    C: [plant.b0, 0, 0],
    D: 0,
  };
}

export function evalReferenceInput(signal: InputSignalConfig, t: number): number {
  const amp = signal.amplitude;
  switch (signal.type) {
    case 'impulse':
      return 0; // t > 0; Dirac delta represented separately at t=0
    case 'step':
      return amp;
    case 'ramp':
      return amp * t;
    case 'parabolic':
      return 0.5 * amp * t * t;
  }
}

function matVecMul3(A: StateSpaceModel['A'], x: [number, number, number]): [number, number, number] {
  return [
    A[0][0] * x[0] + A[0][1] * x[1] + A[0][2] * x[2],
    A[1][0] * x[0] + A[1][1] * x[1] + A[1][2] * x[2],
    A[2][0] * x[0] + A[2][1] * x[1] + A[2][2] * x[2],
  ];
}

function expm3x3(A: StateSpaceModel['A'], dt: number): [[number, number, number], [number, number, number], [number, number, number]] {
  const scaled = [
    [A[0][0] * dt, A[0][1] * dt, A[0][2] * dt],
    [A[1][0] * dt, A[1][1] * dt, A[1][2] * dt],
    [A[2][0] * dt, A[2][1] * dt, A[2][2] * dt],
  ];
  const res = expm(matrix(scaled)).toArray() as number[][];
  return [
    [res[0][0], res[0][1], res[0][2]],
    [res[1][0], res[1][1], res[1][2]],
    [res[2][0], res[2][1], res[2][2]],
  ];
}

/**
 * Independent 3rd-order numerical simulation engine.
 * - Impulse: h(t) = w * C * exp(A*t) * B via Padé matrix exponential (mathjs expm).
 * - Step / Ramp / Parabolic: 4th-order Runge-Kutta (RK4) on controllable canonical state-space.
 */
export function simulateThirdOrder(
  plant: PolynomialPlant,
  signal: InputSignalConfig,
  tSim: number,
  dt: number
): SimulationResult {
  const ss = buildStateSpace(plant);
  const safeTSim = Math.max(0.5, Math.min(120, tSim));
  const safeDt = Math.max(0.001, Math.min(0.1, dt));

  const numOutSteps = Math.max(20, Math.round(safeTSim / safeDt));
  const outDt = safeTSim / numOutSteps;

  // Estimate spectral bound of A via Frobenius / Gershgorin bound to keep RK4 strictly inside stability region
  const aNorm = Math.max(
    1,
    Math.abs(plant.a0) + Math.abs(plant.a1) + Math.abs(plant.a2),
    Math.cbrt(Math.abs(plant.a0)) * 2
  );
  const maxSafeRk4Dt = Math.min(0.02, 0.35 / aNorm);
  const substeps = signal.type === 'impulse' ? 1 : Math.max(1, Math.min(40, Math.ceil(outDt / maxSafeRk4Dt)));
  const h = outDt / substeps;

  let x: [number, number, number] =
    signal.type === 'impulse' ? [0, 0, signal.amplitude] : [0, 0, 0];

  const phi = signal.type === 'impulse' ? expm3x3(ss.A, outDt) : null;

  const samples: SimSample[] = [];
  let diverged = false;
  const DIVERGE_LIMIT = 1e6;

  const y0 = ss.C[0] * x[0] + ss.C[1] * x[1] + ss.C[2] * x[2];
  const r0 = evalReferenceInput(signal, 0);
  samples.push({ t: 0, y: y0, r: r0, e: r0 - y0 });

  const deriv = (t: number, sx: [number, number, number]): [number, number, number] => {
    const r = evalReferenceInput(signal, t);
    return [
      sx[1],
      sx[2],
      -plant.a0 * sx[0] - plant.a1 * sx[1] - plant.a2 * sx[2] + r,
    ];
  };

  for (let step = 0; step < numOutSteps; step++) {
    const tBase = step * outDt;
    if (!diverged) {
      if (signal.type === 'impulse' && phi) {
        x = matVecMul3(phi, x);
      } else {
        for (let sub = 0; sub < substeps; sub++) {
          const ts = tBase + sub * h;
          const k1 = deriv(ts, x);
          const x2: [number, number, number] = [
            x[0] + 0.5 * h * k1[0],
            x[1] + 0.5 * h * k1[1],
            x[2] + 0.5 * h * k1[2],
          ];
          const k2 = deriv(ts + 0.5 * h, x2);
          const x3: [number, number, number] = [
            x[0] + 0.5 * h * k2[0],
            x[1] + 0.5 * h * k2[1],
            x[2] + 0.5 * h * k2[2],
          ];
          const k3 = deriv(ts + 0.5 * h, x3);
          const x4: [number, number, number] = [
            x[0] + h * k3[0],
            x[1] + h * k3[1],
            x[2] + h * k3[2],
          ];
          const k4 = deriv(ts + h, x4);

          x = [
            x[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
            x[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
            x[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
          ];

          if (!Number.isFinite(x[0]) || Math.abs(ss.C[0] * x[0]) > DIVERGE_LIMIT) {
            diverged = true;
            break;
          }
        }
      }
    }

    const tNext = (step + 1) * outDt;
    let yNext = ss.C[0] * x[0] + ss.C[1] * x[1] + ss.C[2] * x[2];
    if (!Number.isFinite(yNext) || Math.abs(yNext) > DIVERGE_LIMIT) {
      diverged = true;
      yNext = Math.sign(yNext || 1) * DIVERGE_LIMIT;
    }
    const rNext = evalReferenceInput(signal, tNext);
    samples.push({
      t: tNext,
      y: yNext,
      r: rNext,
      e: rNext - yNext,
    });
  }

  return { samples, diverged, effectiveSubsteps: substeps };
}

/**
 * Computes partial-fraction modal weights for impulse (|R_k|) and step (|R_k / p_k|)
 * using mathjs complex arithmetic, handling conjugate pairs and repeated poles.
 */
export function computeModalContributions(
  plant: PolynomialPlant,
  poles: CalculatedPole[]
): ModalContribution[] {
  const b0Mag = Math.abs(plant.b0);
  if (b0Mag < 1e-12) {
    return poles
      .filter((p) => !p.conjugatePartnerId || p.im >= 0)
      .map((p) => ({
        poleLabel: p.isComplex ? `${p.label}` : p.label,
        re: p.re,
        im: p.im,
        isComplexPair: p.isComplex,
        multiplicity: p.multiplicity,
        impulseResidueMag: 0,
        stepWeightMag: 0,
        relativeStepShare: 0,
        relativeImpulseShare: 0,
      }));
  }

  // Group unique modes (collapse conjugate pairs and repeated poles into distinct modal terms)
  const visited = new Set<string>();
  const distinctGroups: { pole: CalculatedPole; members: CalculatedPole[] }[] = [];

  for (const p of poles) {
    if (visited.has(p.id)) continue;
    if (p.isComplex && p.conjugatePartnerId) {
      const partner = poles.find((q) => q.id === p.conjugatePartnerId)!;
      visited.add(p.id);
      visited.add(partner.id);
      const upper = p.im >= 0 ? p : partner;
      distinctGroups.push({ pole: upper, members: [upper, partner] });
    } else {
      const same = poles.filter(
        (q) => !q.isComplex && Math.abs(q.re - p.re) < 1e-4 * (1 + Math.abs(p.re))
      );
      same.forEach((m) => visited.add(m.id));
      distinctGroups.push({ pole: p, members: same });
    }
  }

  const rawContributions = distinctGroups.map((g) => {
    const p = g.pole;
    const pC: Complex = complex(p.re, p.im);

    if (p.isComplex) {
      // Simple conjugate pair + 1 real pole
      const others = poles.filter((q) => q.id !== g.members[0].id && q.id !== g.members[1].id);
      let denom: Complex = complex(0, 2 * p.im); // (p1 - conj(p1)) = 2j*wd
      for (const o of others) {
        const diff = subtract(pC, complex(o.re, o.im)) as Complex;
        denom = multiply(denom, diff) as Complex;
      }
      const denomMag = Number(abs(denom));
      const resMag = denomMag > 1e-12 ? (2 * b0Mag) / denomMag : 0; // Factor 2 for cos+sin pair amplitude
      const pMag = Math.hypot(p.re, p.im);
      const stepMag = pMag > 1e-9 ? resMag / pMag : null;

      return {
        poleLabel: `${g.members[0].label}, ${g.members[1].label}`,
        re: p.re,
        im: Math.abs(p.im),
        isComplexPair: true,
        multiplicity: 1,
        impulseResidueMag: resMag,
        stepWeightMag: stepMag,
      };
    }

    if (g.members.length === 1) {
      // Simple real pole
      const others = poles.filter((q) => q.id !== g.members[0].id);
      let denom: Complex = complex(1, 0);
      for (const o of others) {
        const diff = subtract(pC, complex(o.re, o.im)) as Complex;
        denom = multiply(denom, diff) as Complex;
      }
      const res = divide(complex(plant.b0, 0), denom) as Complex;
      const resMag = Number(abs(res));
      const stepMag = Math.abs(p.re) > 1e-9 ? resMag / Math.abs(p.re) : null;

      return {
        poleLabel: p.label,
        re: p.re,
        im: 0,
        isComplexPair: false,
        multiplicity: 1,
        impulseResidueMag: resMag,
        stepWeightMag: stepMag,
      };
    }

    if (g.members.length === 2) {
      // Double real pole at r, plus third pole r3
      const other = poles.find((q) => !g.members.some((m) => m.id === q.id));
      const diff = other ? Math.abs(p.re - other.re) : 1;
      // Generalized modal weight combining t*e^(rt) and e^(rt) terms
      const c2Mag = diff > 1e-9 ? b0Mag / diff : b0Mag;
      const c1Mag = diff > 1e-9 ? b0Mag / (diff * diff) : b0Mag;
      const resMag = c1Mag + c2Mag / Math.max(0.25, Math.abs(p.re));
      const stepMag = Math.abs(p.re) > 1e-9 ? resMag / Math.abs(p.re) : null;

      return {
        poleLabel: `${g.members[0].label}, ${g.members[1].label}`,
        re: p.re,
        im: 0,
        isComplexPair: false,
        multiplicity: 2,
        impulseResidueMag: resMag,
        stepWeightMag: stepMag,
      };
    }

    // Triple real pole
    return {
      poleLabel: poles.map((x) => x.label).join(', '),
      re: p.re,
      im: 0,
      isComplexPair: false,
      multiplicity: 3,
      impulseResidueMag: b0Mag,
      stepWeightMag: Math.abs(p.re) > 1e-9 ? b0Mag / Math.pow(Math.abs(p.re), 3) : null,
    };
  });

  const totalImpulse = rawContributions.reduce((acc, c) => acc + c.impulseResidueMag, 0) || 1;
  const totalStep = rawContributions.reduce((acc, c) => acc + (c.stepWeightMag ?? 0), 0);

  return rawContributions.map((c) => ({
    ...c,
    relativeImpulseShare: c.impulseResidueMag / totalImpulse,
    relativeStepShare:
      c.stepWeightMag !== null && totalStep > 1e-12 ? c.stepWeightMag / totalStep : null,
  }));
}

function interpolateCrossing(a: SimSample, b: SimSample, target: number): number {
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-12) return b.t;
  const frac = Math.max(0, Math.min(1, (target - a.y) / dy));
  return a.t + frac * (b.t - a.t);
}

export function computeTransientMetrics(
  plant: PolynomialPlant,
  poles: CalculatedPole[],
  stability: StabilityStatus,
  signal: InputSignalConfig,
  tSim: number,
  settlingBand: SettlingBand
): TransientMetrics {
  const amp = signal.amplitude;
  const tolFrac = settlingBand === '2%' ? 0.02 : 0.05;

  // Steady-state characterization for ALL stability & input combinations
  if (stability === 'unstable') {
    return {
      applicableToActiveInput: false,
      riseTime: null,
      t10: null,
      t90: null,
      peakTime: null,
      peakValue: null,
      percentOvershoot: null,
      settlingTime: null,
      settlingBand,
      settlingWithinWindow: false,
      steadyStateValue: null,
      steadyStateDescription: 'Unbounded (Unstable)',
      steadyStateError: null,
      steadyStateErrorDescription: 'Unbounded (Diverges)',
      impulsePeakTime: null,
      impulsePeakValue: null,
    };
  }

  if (stability === 'marginally-stable') {
    const hasOriginPole = poles.some((p) => !p.isComplex && Math.abs(p.re) <= ZERO_TOL);
    const hasImagPair = poles.some((p) => p.isComplex && Math.abs(p.re) <= ZERO_TOL);

    if (signal.type === 'impulse') {
      return {
        applicableToActiveInput: false,
        riseTime: null,
        t10: null,
        t90: null,
        peakTime: null,
        peakValue: null,
        percentOvershoot: null,
        settlingTime: null,
        settlingBand,
        settlingWithinWindow: false,
        steadyStateValue: hasImagPair ? null : Math.abs(plant.a1) > 1e-9 ? (plant.b0 * amp) / plant.a1 : null,
        steadyStateDescription: hasImagPair ? 'Sustained Oscillation' : 'Constant (Pole at s=0)',
        steadyStateError: null,
        steadyStateErrorDescription: hasImagPair ? 'Oscillates' : 'Decays / Offset',
        impulsePeakTime: null,
        impulsePeakValue: null,
      };
    }

    if (signal.type === 'step' && hasOriginPole && !hasImagPair) {
      // Type-1 integrator plant with unit step => unbounded ramp!
      return {
        applicableToActiveInput: false,
        riseTime: null,
        t10: null,
        t90: null,
        peakTime: null,
        peakValue: null,
        percentOvershoot: null,
        settlingTime: null,
        settlingBand,
        settlingWithinWindow: false,
        steadyStateValue: null,
        steadyStateDescription: 'Unbounded Ramp (Pole at s = 0)',
        steadyStateError: null,
        steadyStateErrorDescription: 'Unbounded (Open-Loop Integrator)',
        impulsePeakTime: null,
        impulsePeakValue: null,
      };
    }

    return {
      applicableToActiveInput: false,
      riseTime: null,
      t10: null,
      t90: null,
      peakTime: null,
      peakValue: null,
      percentOvershoot: null,
      settlingTime: null,
      settlingBand,
      settlingWithinWindow: false,
      steadyStateValue: null,
      steadyStateDescription: 'Sustained Oscillation (jω Poles)',
      steadyStateError: null,
      steadyStateErrorDescription: 'Oscillates (Does Not Settle)',
      impulsePeakTime: null,
      impulsePeakValue: null,
    };
  }

  // Strictly stable system: a0 != 0
  const dcGain = Math.abs(plant.a0) > 1e-12 ? plant.b0 / plant.a0 : 0;

  if (signal.type === 'impulse') {
    const minAbsRe = Math.max(0.05, Math.min(...poles.map((p) => p.distanceToImagAxis)));
    const horizon = Math.min(200, Math.max(tSim, 10 / minAbsRe));
    const dense = simulateThirdOrder(plant, signal, horizon, Math.min(0.005, horizon / 1000)).samples;
    let bestPt = dense[0];
    for (const pt of dense) {
      if (Math.abs(pt.y) > Math.abs(bestPt.y)) bestPt = pt;
    }

    return {
      applicableToActiveInput: false,
      riseTime: null,
      t10: null,
      t90: null,
      peakTime: bestPt.t,
      peakValue: bestPt.y,
      percentOvershoot: null,
      settlingTime: null,
      settlingBand,
      settlingWithinWindow: true,
      steadyStateValue: 0,
      steadyStateDescription: '0.000',
      steadyStateError: 0,
      steadyStateErrorDescription: '0.000',
      impulsePeakTime: bestPt.t,
      impulsePeakValue: bestPt.y,
    };
  }

  if (signal.type === 'ramp') {
    if (Math.abs(dcGain - 1) < 1e-5) {
      // Steady-state ramp error for Type-0 with unity DC gain: e_ss = slope * a1 / a0
      const ess = (amp * plant.a1) / plant.a0;
      return {
        applicableToActiveInput: false,
        riseTime: null,
        t10: null,
        t90: null,
        peakTime: null,
        peakValue: null,
        percentOvershoot: null,
        settlingTime: null,
        settlingBand,
        settlingWithinWindow: true,
        steadyStateValue: null,
        steadyStateDescription: `${Number(amp.toFixed(3))}t - ${Number(ess.toFixed(3))}`,
        steadyStateError: ess,
        steadyStateErrorDescription: `${ess.toFixed(3)} (Finite Lag)`,
        impulsePeakTime: null,
        impulsePeakValue: null,
      };
    }

    return {
      applicableToActiveInput: false,
      riseTime: null,
      t10: null,
      t90: null,
      peakTime: null,
      peakValue: null,
      percentOvershoot: null,
      settlingTime: null,
      settlingBand,
      settlingWithinWindow: false,
      steadyStateValue: null,
      steadyStateDescription: `${Number((dcGain * amp).toFixed(3))}t (Slope Gain ${Number(dcGain.toFixed(3))})`,
      steadyStateError: null,
      steadyStateErrorDescription: '∞ (Gain ≠ 1)',
      impulsePeakTime: null,
      impulsePeakValue: null,
    };
  }

  if (signal.type === 'parabolic') {
    return {
      applicableToActiveInput: false,
      riseTime: null,
      t10: null,
      t90: null,
      peakTime: null,
      peakValue: null,
      percentOvershoot: null,
      settlingTime: null,
      settlingBand,
      settlingWithinWindow: false,
      steadyStateValue: null,
      steadyStateDescription: `${Number((0.5 * dcGain * amp).toFixed(3))}t²`,
      steadyStateError: null,
      steadyStateErrorDescription: '∞ (Type-0 Plant)',
      impulsePeakTime: null,
      impulsePeakValue: null,
    };
  }

  // Step response metrics (stable plant)
  const yss = dcGain * amp;
  const ess = amp - yss;

  if (Math.abs(yss) < 1e-9) {
    return {
      applicableToActiveInput: true,
      riseTime: null,
      t10: null,
      t90: null,
      peakTime: null,
      peakValue: 0,
      percentOvershoot: 0,
      settlingTime: 0,
      settlingBand,
      settlingWithinWindow: true,
      steadyStateValue: 0,
      steadyStateDescription: '0.000',
      steadyStateError: amp,
      steadyStateErrorDescription: amp.toFixed(3),
      impulsePeakTime: null,
      impulsePeakValue: null,
    };
  }

  const minAbsRe = Math.max(0.05, Math.min(...poles.map((p) => p.distanceToImagAxis)));
  const horizon = Math.min(240, Math.max(tSim, 14 / minAbsRe));
  const denseDt = Math.min(0.01, horizon / 1600);
  const dense = simulateThirdOrder(plant, signal, horizon, denseDt).samples;

  const signY = Math.sign(yss);
  const absYss = Math.abs(yss);

  let t10: number | null = null;
  let t90: number | null = null;
  for (let i = 1; i < dense.length; i++) {
    const prevScaled = dense[i - 1].y * signY;
    const currScaled = dense[i].y * signY;
    if (t10 === null && prevScaled < 0.1 * absYss && currScaled >= 0.1 * absYss) {
      t10 = interpolateCrossing(dense[i - 1], dense[i], 0.1 * yss);
    }
    if (t90 === null && prevScaled < 0.9 * absYss && currScaled >= 0.9 * absYss) {
      t90 = interpolateCrossing(dense[i - 1], dense[i], 0.9 * yss);
      break;
    }
  }
  const riseTime = t10 !== null && t90 !== null ? Math.max(0, t90 - t10) : null;

  // Peak detection
  let maxScaled = -Infinity;
  let peakSample = dense[0];
  for (const pt of dense) {
    const scaled = pt.y * signY;
    if (scaled > maxScaled) {
      maxScaled = scaled;
      peakSample = pt;
    }
  }

  const overshootRatio = (maxScaled - absYss) / absYss;
  const hasOvershoot = overshootRatio > 1e-4;
  const percentOvershoot = hasOvershoot ? overshootRatio * 100 : 0;
  const peakTime = hasOvershoot ? peakSample.t : null;
  const peakValue = hasOvershoot ? peakSample.y : yss;

  // Settling time (last time response leaves |y - yss| <= tolFrac * |yss|)
  const tol = tolFrac * absYss;
  let lastOutIdx = 0;
  for (let i = 0; i < dense.length; i++) {
    if (Math.abs(dense[i].y - yss) > tol) {
      lastOutIdx = i;
    }
  }

  let settlingTime: number | null = horizon;
  if (lastOutIdx < dense.length - 1) {
    const dir = Math.sign(dense[lastOutIdx].y - yss);
    const targetY = yss + dir * tol;
    settlingTime = interpolateCrossing(dense[lastOutIdx], dense[lastOutIdx + 1], targetY);
  }

  return {
    applicableToActiveInput: true,
    riseTime,
    t10,
    t90,
    peakTime,
    peakValue,
    percentOvershoot,
    settlingTime,
    settlingBand,
    settlingWithinWindow: settlingTime !== null && settlingTime <= tSim,
    steadyStateValue: yss,
    steadyStateDescription: yss.toFixed(3),
    steadyStateError: ess,
    steadyStateErrorDescription: ess.toFixed(3),
    impulsePeakTime: null,
    impulsePeakValue: null,
  };
}
