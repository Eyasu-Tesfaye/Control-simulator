import type {
  CalculatedPole,
  ModalContribution,
  ModelMode,
  ModeAParams,
  PolynomialPlant,
  StabilityStatus,
} from './thirdOrderEngine';

export interface ComplexPoleDynamics {
  sigma: number;
  omegaD: number;
  omegaNCalc: number;
  zetaCalc: number;
  dampingAngleDeg: number | null;
  sourceNote: string;
}

export interface ThirdPoleDominanceInsight {
  status: '2nd-order-dominant' | 'coupled' | 'third-pole-dominant' | 'all-real' | 'unstable-third-pole';
  headline: string;
  detail: string;
  ratioP3ToSigma: number | null;
  thirdPoleStepSharePct: number | null;
  pairStepSharePct: number | null;
}

export interface SystemInsights {
  stability: StabilityStatus;
  stabilityLabel: string;
  stabilityReason: string;
  complexDynamics: ComplexPoleDynamics | null;
  thirdPoleDominance: ThirdPoleDominanceInsight;
  interpretations: {
    title: string;
    body: string;
  }[];
}

const ZERO_TOL = 1e-6;

function fmtNum(v: number, decimals = 3): string {
  const c = Math.abs(v) < 1e-9 ? 0 : v;
  return c.toFixed(decimals);
}

export function classifySystemStability(poles: CalculatedPole[]): {
  stability: StabilityStatus;
  label: string;
  reason: string;
} {
  const hasRhp = poles.some((p) => p.re > ZERO_TOL);
  const imagPoles = poles.filter((p) => Math.abs(p.re) <= ZERO_TOL);
  const hasRepeatedImag = imagPoles.some((p) => p.multiplicity >= 2);

  if (hasRhp) {
    const rhpCount = poles.filter((p) => p.re > ZERO_TOL).length;
    return {
      stability: 'unstable',
      label: 'Unstable',
      reason: `${rhpCount} pole${rhpCount > 1 ? 's lie' : ' lies'} strictly in the right-half plane (Re(s) > 0), producing exponentially growing natural modes.`,
    };
  }

  if (hasRepeatedImag) {
    return {
      stability: 'unstable',
      label: 'Unstable (Repeated jω Pole)',
      reason: `A repeated pole on the imaginary axis (multiplicity ${Math.max(...imagPoles.map((p) => p.multiplicity))} at s = 0) generates an unbounded polynomial-growing natural mode (t·u(t) or t²·u(t)).`,
    };
  }

  if (imagPoles.length > 0) {
    const hasOsc = imagPoles.some((p) => p.isComplex);
    return {
      stability: 'marginally-stable',
      label: 'Marginally Stable',
      reason: hasOsc
        ? 'Simple complex conjugate poles sit directly on the jω-axis (Re(s) = 0) with no RHP or repeated jω modes, yielding sustained bounded oscillation to an impulse.'
        : 'A simple pole sits at the origin (s = 0) with remaining poles in the LHP, acting as a pure integrator (bounded impulse response, unbounded step ramp).',
    };
  }

  return {
    stability: 'stable',
    label: 'Asymptotically Stable',
    reason: 'All three poles have strictly negative real parts (Re(s) < 0), ensuring all natural transient modes decay exponentially to zero.',
  };
}

export function analyzeSystemInsights(
  mode: ModelMode,
  _modeAParams: ModeAParams,
  _plant: PolynomialPlant,
  poles: CalculatedPole[],
  modalContributions: ModalContribution[]
): SystemInsights {
  const stabilityInfo = classifySystemStability(poles);

  // Extract complex conjugate pair if present
  const upperComplex = poles.find((p) => p.isComplex && p.im > 0);
  let complexDynamics: ComplexPoleDynamics | null = null;
  if (upperComplex) {
    const sigma = upperComplex.re;
    const omegaD = Math.abs(upperComplex.im);
    const omegaNCalc = Math.hypot(sigma, omegaD);
    const zetaCalc = omegaNCalc > 1e-9 ? -sigma / omegaNCalc : 0;
    const dampingAngleDeg =
      sigma <= 1e-9
        ? (Math.atan2(omegaD, Math.max(0, -sigma)) * 180) / Math.PI
        : (Math.atan2(omegaD, -sigma) * 180) / Math.PI;

    complexDynamics = {
      sigma,
      omegaD,
      omegaNCalc,
      zetaCalc,
      dampingAngleDeg,
      sourceNote:
        mode === 'modeA'
          ? 'Calculated directly from the solved complex roots p₁,₂ (matches quadratic factor when |ζ| < 1).'
          : 'Extracted directly from the calculated cubic roots p₁,₂ = σ ± jωd.',
    };
  }

  // Third-pole dominance & modal residue analysis
  let thirdPoleDominance: ThirdPoleDominanceInsight;
  const realPoles = poles.filter((p) => !p.isComplex);

  if (upperComplex && realPoles.length === 1) {
    const p3 = realPoles[0];
    const sigma = upperComplex.re;
    const absSigma = Math.abs(sigma);
    const absP3 = Math.abs(p3.re);
    const ratio = absSigma > 1e-6 ? absP3 / absSigma : null;

    const pairModal = modalContributions.find((m) => m.isComplexPair);
    const realModal = modalContributions.find((m) => !m.isComplexPair);
    const pairStepSharePct =
      pairModal?.relativeStepShare !== null && pairModal?.relativeStepShare !== undefined
        ? pairModal.relativeStepShare * 100
        : null;
    const thirdPoleStepSharePct =
      realModal?.relativeStepShare !== null && realModal?.relativeStepShare !== undefined
        ? realModal.relativeStepShare * 100
        : null;

    if (p3.re > ZERO_TOL) {
      thirdPoleDominance = {
        status: 'unstable-third-pole',
        headline: 'Third real pole lies in the RHP and destabilizes the system',
        detail: `The real pole at s = +${fmtNum(p3.re)} sits in the right-half plane. Its natural mode e^{+${fmtNum(p3.re)}t} grows unboundedly and dominates the response regardless of the complex pair.`,
        ratioP3ToSigma: ratio,
        thirdPoleStepSharePct,
        pairStepSharePct,
      };
    } else if (Math.abs(p3.re) <= ZERO_TOL) {
      thirdPoleDominance = {
        status: 'third-pole-dominant',
        headline: 'Third pole at the origin (s = 0) introduces an integrator mode',
        detail: `Because s₃ = 0 lies on the imaginary axis while the complex pair has σ = ${fmtNum(sigma)}, the third pole contributes a non-decaying constant mode in impulse and an integrating ramp under step excitation.`,
        ratioP3ToSigma: 0,
        thirdPoleStepSharePct,
        pairStepSharePct,
      };
    } else if (sigma > ZERO_TOL) {
      thirdPoleDominance = {
        status: 'coupled',
        headline: 'Complex conjugate pair lies in the RHP and dominates divergence',
        detail: `The complex pair at σ = +${fmtNum(sigma)} grows exponentially with oscillation while the real pole at s = ${fmtNum(p3.re)} decays.`,
        ratioP3ToSigma: ratio,
        thirdPoleStepSharePct,
        pairStepSharePct,
      };
    } else if (absP3 < absSigma * 0.85) {
      const shareStr =
        thirdPoleStepSharePct !== null
          ? ` It carries ${thirdPoleStepSharePct.toFixed(1)}% of the step modal weight versus ${pairStepSharePct?.toFixed(1)}% for the oscillatory pair.`
          : '';
      thirdPoleDominance = {
        status: 'third-pole-dominant',
        headline: 'Third real pole is closer to the jω-axis and slows long-term settling',
        detail: `The third real pole (Re = ${fmtNum(p3.re)}) is closer to the imaginary axis than the complex conjugate pair (σ = ${fmtNum(sigma)}). Its associated natural mode decays more slowly and dominates the long-term transient tail.${shareStr}`,
        ratioP3ToSigma: ratio,
        thirdPoleStepSharePct,
        pairStepSharePct,
      };
    } else if (absSigma > 1e-6 && absP3 >= absSigma * 3.0) {
      const shareStr =
        thirdPoleStepSharePct !== null
          ? ` Its step modal share is ${thirdPoleStepSharePct.toFixed(1)}% compared to ${pairStepSharePct?.toFixed(1)}% for the complex pair.`
          : '';
      thirdPoleDominance = {
        status: '2nd-order-dominant',
        headline: 'Second-order complex pair dominates; third pole decays rapidly',
        detail: `The third real pole at s = ${fmtNum(p3.re)} is ${ratio !== null ? ratio.toFixed(2) : '—'}× farther from the jω-axis than the complex pair (σ = ${fmtNum(sigma)}). Its fast mode decays quickly, leaving the oscillatory pair to govern transient overshoot and settling.${shareStr}`,
        ratioP3ToSigma: ratio,
        thirdPoleStepSharePct,
        pairStepSharePct,
      };
    } else {
      const shareStr =
        thirdPoleStepSharePct !== null
          ? ` Modal step weights are ${pairStepSharePct?.toFixed(1)}% (complex pair) and ${thirdPoleStepSharePct.toFixed(1)}% (real pole).`
          : '';
      thirdPoleDominance = {
        status: 'coupled',
        headline: 'Third real pole and complex pair decay on comparable timescales',
        detail: `With |Re(p₃)| = ${fmtNum(absP3)} vs |σ| = ${fmtNum(absSigma)} (ratio ${ratio !== null ? ratio.toFixed(2) : '—'}×), the third pole adds noticeable initial lag, increases rise time, and reduces peak overshoot relative to a pure 2nd-order system.${shareStr}`,
        ratioP3ToSigma: ratio,
        thirdPoleStepSharePct,
        pairStepSharePct,
      };
    }
  } else {
    // All 3 poles are real
    const sortedByReDesc = [...poles].sort((a, b) => b.re - a.re);
    const slowest = sortedByReDesc[0];
    const fastest = sortedByReDesc[sortedByReDesc.length - 1];
    const slowestModal = modalContributions.find(
      (m) => !m.isComplexPair && Math.abs(m.re - slowest.re) < 1e-3
    );
    const shareStr =
      slowestModal?.relativeStepShare !== null && slowestModal?.relativeStepShare !== undefined
        ? ` This dominant pole accounts for ${(slowestModal.relativeStepShare * 100).toFixed(1)}% of the step modal weight.`
        : '';

    thirdPoleDominance = {
      status: slowest.re > ZERO_TOL ? 'unstable-third-pole' : 'all-real',
      headline:
        slowest.re > ZERO_TOL
          ? `Rightmost real pole at s = +${fmtNum(slowest.re)} drives exponential instability`
          : `All three poles are real; rightmost pole at s = ${fmtNum(slowest.re)} governs settling`,
      detail:
        slowest.re > ZERO_TOL
          ? `Because all poles lie on the real axis and the rightmost pole sits at +${fmtNum(slowest.re)}, the response diverges monotonically without oscillation.`
          : `Without complex conjugate poles, natural modes are non-oscillatory. The pole closest to the jω-axis (s = ${fmtNum(slowest.re)}) decays slowest and sets overall settling time, while the fastest pole (s = ${fmtNum(fastest.re)}) governs only initial curvature.${shareStr}`,
      ratioP3ToSigma: null,
      thirdPoleStepSharePct: null,
      pairStepSharePct: null,
    };
  }

  // Dynamic Pole-to-Response Interpretations (C)
  const interpretations: { title: string; body: string }[] = [];

  const lhpPoles = poles.filter((p) => p.region === 'LHP');
  const rhpPoles = poles.filter((p) => p.region === 'RHP');
  const nearAxisPoles = poles.filter((p) => p.region !== 'Imaginary Axis' && p.distanceToImagAxis < 0.6);

  const pLabelReadable = (label: string) =>
    label.replace('p_1', 'p₁').replace('p_2', 'p₂').replace('p_3', 'p₃');

  if (lhpPoles.length > 0) {
    const fastestLhp = [...lhpPoles].sort((a, b) => a.re - b.re)[0];
    const slowestLhp = [...lhpPoles].sort((a, b) => b.re - a.re)[0];
    interpretations.push({
      title: 'Left-Half Plane (LHP) Decay',
      body:
        lhpPoles.length === 3
          ? `All poles sit in the LHP, so natural modes decay exponentially. Poles farther left (s = ${fmtNum(fastestLhp.re)}) decay faster (τ ≈ ${fmtNum(1 / Math.max(1e-6, fastestLhp.distanceToImagAxis), 2)} s) than poles nearer the jω-axis (Re = ${fmtNum(slowestLhp.re)}, τ ≈ ${fmtNum(1 / Math.max(1e-6, slowestLhp.distanceToImagAxis), 2)} s).`
          : `${lhpPoles.length} pole${lhpPoles.length > 1 ? 's lie' : ' lies'} in the LHP and contribute${lhpPoles.length > 1 ? '' : 's'} decaying modes, though overall stability is determined by the remaining poles.`,
    });
  }

  if (rhpPoles.length > 0) {
    const maxRhp = [...rhpPoles].sort((a, b) => b.re - a.re)[0];
    interpretations.push({
      title: 'Right-Half Plane (RHP) Instability',
      body: `Pole${rhpPoles.length > 1 ? 's' : ''} in the RHP (dominant growth rate +${fmtNum(maxRhp.re)} rad/s) generate exponentially growing exp(+${fmtNum(maxRhp.re)}t) natural modes, causing output divergence under bounded inputs.`,
    });
  }

  if (complexDynamics) {
    interpretations.push({
      title: 'Complex Conjugate Oscillatory Mode',
      body: `The conjugate pair at ${fmtNum(complexDynamics.sigma)} ± j${fmtNum(complexDynamics.omegaD)} creates an oscillatory mode at ωd = ${fmtNum(complexDynamics.omegaD)} rad/s (period T = ${fmtNum((2 * Math.PI) / Math.max(1e-6, complexDynamics.omegaD), 2)} s) modulated by an exp(${fmtNum(complexDynamics.sigma)}t) envelope.`,
    });
  } else {
    interpretations.push({
      title: 'Purely Real Pole Modes (No Oscillation)',
      body: 'All three poles lie on the real axis (Im(s) = 0), so natural modes consist strictly of real exponentials (and t·exp(pt) terms if repeated) with zero natural oscillatory ringing.',
    });
  }

  if (nearAxisPoles.length > 0) {
    interpretations.push({
      title: 'Poles Near the Imaginary Axis',
      body: `${nearAxisPoles.map((p) => `${pLabelReadable(p.label)} (|Re| = ${fmtNum(p.distanceToImagAxis)})`).join(', ')} sit close to the jω-axis, producing a slow time constant that prolongs transient decay or causes gradual divergence.`,
    });
  }

  return {
    stability: stabilityInfo.stability,
    stabilityLabel: stabilityInfo.label,
    stabilityReason: stabilityInfo.reason,
    complexDynamics,
    thirdPoleDominance,
    interpretations,
  };
}
