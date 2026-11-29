import test from 'node:test';
import assert from 'node:assert/strict';
import {
  modeAToPolynomial,
  modeBToPolynomial,
  solveModeAPoles,
  solveCubicRoots,
  simulateThirdOrder,
  computeModalContributions,
  computeTransientMetrics,
} from './thirdOrderEngine';
import { analyzeSystemInsights, classifySystemStability } from './thirdOrderInsights';

function approxEqual(actual: number, expected: number, tol = 1e-4, msg?: string) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg ? msg + ': ' : ''}expected ${expected} ± ${tol}, got ${actual}`
  );
}

test('Mode A expands polynomial coefficients accurately', () => {
  // G(s) = K * wn^2 / ((s^2 + 2*zeta*wn*s + wn^2)(s + p3))
  // With K=2, wn=3, zeta=0.5, p3=4:
  // (s^2 + 3s + 9)(s + 4) = s^3 + 7s^2 + 21s + 36, num = 18
  const poly = modeAToPolynomial({ K: 2, wn: 3, zeta: 0.5, p3: 4 });
  approxEqual(poly.b0, 18, 1e-9);
  approxEqual(poly.a2, 7, 1e-9);
  approxEqual(poly.a1, 21, 1e-9);
  approxEqual(poly.a0, 36, 1e-9);
});

test('Mode A handles underdamped, critically damped, overdamped, undamped, and negative damping', () => {
  // Underdamped
  const under = solveModeAPoles({ K: 1, wn: 2, zeta: 0.5, p3: 5 });
  assert.equal(under.filter((p) => p.isComplex).length, 2);
  approxEqual(under.find((p) => p.im > 0)!.re, -1, 1e-6);
  approxEqual(under.find((p) => p.im > 0)!.im, Math.sqrt(3), 1e-6);
  approxEqual(under.find((p) => !p.isComplex)!.re, -5, 1e-6);

  // Critically damped (zeta = 1) -> all real, multiplicity 2 at -2 (plus -5)
  const crit = solveModeAPoles({ K: 1, wn: 2, zeta: 1, p3: 5 });
  assert.equal(crit.every((p) => !p.isComplex), true);
  assert.equal(crit.filter((p) => Math.abs(p.re + 2) < 1e-6).length, 2);
  assert.equal(crit.find((p) => Math.abs(p.re + 2) < 1e-6)!.multiplicity, 2);

  // Triple root when zeta=1 and p3=wn
  const triple = solveModeAPoles({ K: 1, wn: 2, zeta: 1, p3: 2 });
  assert.equal(triple.every((p) => !p.isComplex && Math.abs(p.re + 2) < 1e-6), true);
  assert.equal(triple[0].multiplicity, 3);

  // Overdamped (zeta > 1) -> all real, distinct
  const over = solveModeAPoles({ K: 1, wn: 2, zeta: 1.25, p3: 5 });
  assert.equal(over.every((p) => !p.isComplex), true);
  const reSorted = over.map((p) => p.re).sort((a, b) => a - b);
  approxEqual(reSorted[0], -5, 1e-6);
  approxEqual(reSorted[1], -4, 1e-6);
  approxEqual(reSorted[2], -1, 1e-6);

  // Undamped (zeta = 0) -> pure imaginary pair
  const undamped = solveModeAPoles({ K: 1, wn: 3, zeta: 0, p3: 2 });
  assert.equal(undamped.filter((p) => p.region === 'Imaginary Axis').length, 2);

  // Negative damping (zeta < 0) -> RHP complex pair
  const neg = solveModeAPoles({ K: 1, wn: 2, zeta: -0.5, p3: 3 });
  assert.equal(neg.filter((p) => p.region === 'RHP').length, 2);
});

test('Cubic root solver handles distinct real, repeated double, triple, complex conjugate, and origin poles', () => {
  // 1. (s+1)(s+2)(s+3) = s^3 + 6s^2 + 11s + 6
  const r1 = solveCubicRoots(6, 11, 6);
  const vals1 = r1.map((p) => p.re).sort((a, b) => a - b);
  approxEqual(vals1[0], -3, 1e-5);
  approxEqual(vals1[1], -2, 1e-5);
  approxEqual(vals1[2], -1, 1e-5);

  // 2. Triple root (s+2)^3 = s^3 + 6s^2 + 12s + 8
  const r2 = solveCubicRoots(6, 12, 8);
  assert.equal(r2.every((p) => !p.isComplex), true);
  for (const p of r2) approxEqual(p.re, -2, 1e-4);
  assert.equal(r2[0].multiplicity, 3);

  // 3. Double root (s+1)^2 (s+4) = s^3 + 6s^2 + 9s + 4
  const r3 = solveCubicRoots(6, 9, 4);
  assert.equal(r3.every((p) => !p.isComplex), true);
  const vals3 = r3.map((p) => p.re).sort((a, b) => a - b);
  approxEqual(vals3[0], -4, 1e-4);
  approxEqual(vals3[1], -1, 1e-4);
  approxEqual(vals3[2], -1, 1e-4);
  assert.equal(r3.filter((p) => Math.abs(p.re + 1) < 1e-3)[0].multiplicity, 2);

  // 4. Butterworth s^3 + 2s^2 + 2s + 1 = (s+1)(s^2 + s + 1)
  const r4 = solveCubicRoots(2, 2, 1);
  const real4 = r4.find((p) => !p.isComplex)!;
  const imag4 = r4.find((p) => p.isComplex && p.im > 0)!;
  approxEqual(real4.re, -1, 1e-5);
  approxEqual(imag4.re, -0.5, 1e-5);
  approxEqual(imag4.im, Math.sqrt(3) / 2, 1e-5);

  // 5. Repeated pole at origin s^2(s+3) = s^3 + 3s^2
  const r5 = solveCubicRoots(3, 0, 0);
  const originPoles = r5.filter((p) => Math.abs(p.re) < 1e-5);
  assert.equal(originPoles.length, 2);
  assert.equal(originPoles[0].multiplicity, 2);
  assert.equal(classifySystemStability(r5).stability, 'unstable');

  // 6. Simple imaginary pair + LHP pole (s^2+4)(s+2) = s^3 + 2s^2 + 4s + 8
  const r6 = solveCubicRoots(2, 4, 8);
  assert.equal(classifySystemStability(r6).stability, 'marginally-stable');
});

test('Impulse response h(t) = Ce^(At)B matches analytical solution for triple pole 1/(s+1)^3', () => {
  // G(s) = 1 / (s+1)^3 => h(t) = 0.5 * t^2 * e^-t
  const plant = modeBToPolynomial({ K: 1, a2: 3, a1: 3, a0: 1 });
  const sim = simulateThirdOrder(plant, { type: 'impulse', amplitude: 1 }, 6, 0.05);

  for (const pt of sim.samples) {
    const exact = 0.5 * pt.t * pt.t * Math.exp(-pt.t);
    approxEqual(pt.y, exact, 1e-8, `t=${pt.t}`);
  }
});

test('RK4 step response matches analytical steady-state and transient behavior', () => {
  // G(s) = 2 / (s^3 + 3s^2 + 3s + 1) = 2 / (s+1)^3
  // Step with amplitude 1.5 -> analytical y(t) = 3 * (1 - e^-t * (1 + t + 0.5*t^2))
  const plant = modeBToPolynomial({ K: 2, a2: 3, a1: 3, a0: 1 });
  const sim = simulateThirdOrder(plant, { type: 'step', amplitude: 1.5 }, 10, 0.02);

  for (const pt of sim.samples) {
    const exact = 3 * (1 - Math.exp(-pt.t) * (1 + pt.t + 0.5 * pt.t * pt.t));
    approxEqual(pt.y, exact, 1e-5, `step t=${pt.t}`);
  }

  const poles = solveCubicRoots(3, 3, 1);
  const metrics = computeTransientMetrics(
    plant,
    poles,
    'stable',
    { type: 'step', amplitude: 1.5 },
    10,
    '2%'
  );
  approxEqual(metrics.steadyStateValue!, 3.0, 1e-5);
  approxEqual(metrics.steadyStateError!, -1.5, 1e-5);
  approxEqual(metrics.percentOvershoot!, 0, 1e-5);
  approxEqual(metrics.t10!, 1.102, 1e-2, 't10');
  approxEqual(metrics.t90!, 5.322, 1e-2, 't90');
  approxEqual(metrics.riseTime!, 4.220, 1e-2, 'riseTime');
  approxEqual(metrics.settlingTime!, 7.517, 2e-2, 'settlingTime');
});

test('Third-pole dominance and modal residues reflect pole proximity to imaginary axis', () => {
  // Case 1: Slow third pole p3=0.4 vs complex sigma=-1.5
  const slowParams = { K: 1, wn: 3, zeta: 0.5, p3: 0.4 };
  const slowPlant = modeAToPolynomial(slowParams);
  const slowPoles = solveModeAPoles(slowParams);
  const slowModal = computeModalContributions(slowPlant, slowPoles);
  const slowInsights = analyzeSystemInsights('modeA', slowParams, slowPlant, slowPoles, slowModal);
  assert.equal(slowInsights.thirdPoleDominance.status, 'third-pole-dominant');
  assert.ok(
    (slowInsights.thirdPoleDominance.thirdPoleStepSharePct ?? 0) >
      (slowInsights.thirdPoleDominance.pairStepSharePct ?? 0)
  );

  // Case 2: Fast third pole p3=12 vs complex sigma=-1
  const fastParams = { K: 12, wn: 2, zeta: 0.5, p3: 12 };
  const fastPlant = modeAToPolynomial(fastParams);
  const fastPoles = solveModeAPoles(fastParams);
  const fastModal = computeModalContributions(fastPlant, fastPoles);
  const fastInsights = analyzeSystemInsights('modeA', fastParams, fastPlant, fastPoles, fastModal);
  assert.equal(fastInsights.thirdPoleDominance.status, '2nd-order-dominant');
  assert.ok(
    (fastInsights.thirdPoleDominance.pairStepSharePct ?? 0) >
      (fastInsights.thirdPoleDominance.thirdPoleStepSharePct ?? 0)
  );
});
