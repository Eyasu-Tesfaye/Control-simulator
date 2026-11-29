import {
  simulateThirdOrder,
  type CalculatedPole,
  type InputSignalConfig,
  type PolynomialPlant,
  type SettlingBand,
  type SimSample,
  type StabilityStatus,
} from './thirdOrderEngine';

export interface StepOverlayDetails {
  delayTime: number | null;
  settlingY: number | null;
  overshootAbs: number | null;
}

function interpolateCrossing(a: SimSample, b: SimSample, target: number): number {
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-12) return b.t;
  const frac = Math.max(0, Math.min(1, (target - a.y) / dy));
  return a.t + frac * (b.t - a.t);
}

export function computeStepOverlayDetails(
  plant: PolynomialPlant,
  poles: CalculatedPole[],
  stability: StabilityStatus,
  signal: InputSignalConfig,
  tSim: number,
  settlingBand: SettlingBand,
  peakValue: number | null
): StepOverlayDetails {
  if (
    stability !== 'stable' ||
    signal.type !== 'step' ||
    Math.abs(plant.a0) < 1e-12
  ) {
    return { delayTime: null, settlingY: null, overshootAbs: null };
  }

  const dcGain = plant.b0 / plant.a0;
  const yss = dcGain * signal.amplitude;
  if (Math.abs(yss) < 1e-9) {
    return { delayTime: null, settlingY: 0, overshootAbs: 0 };
  }

  const minAbsRe = Math.max(
    0.05,
    Math.min(...poles.map((p) => p.distanceToImagAxis))
  );
  const horizon = Math.min(240, Math.max(tSim, 14 / minAbsRe));
  const denseDt = Math.min(0.01, horizon / 1600);
  const dense = simulateThirdOrder(plant, signal, horizon, denseDt).samples;

  const signY = Math.sign(yss);
  const absYss = Math.abs(yss);

  let delayTime: number | null = null;
  for (let i = 1; i < dense.length; i++) {
    const prevScaled = dense[i - 1].y * signY;
    const currScaled = dense[i].y * signY;
    if (prevScaled < 0.5 * absYss && currScaled >= 0.5 * absYss) {
      delayTime = interpolateCrossing(dense[i - 1], dense[i], 0.5 * yss);
      break;
    }
  }

  const tolFrac = settlingBand === '2%' ? 0.02 : 0.05;
  const tol = tolFrac * absYss;
  let lastOutIdx = 0;
  for (let i = 0; i < dense.length; i++) {
    if (Math.abs(dense[i].y - yss) > tol) {
      lastOutIdx = i;
    }
  }

  let settlingY: number | null = yss;
  if (lastOutIdx < dense.length - 1) {
    const dir = Math.sign(dense[lastOutIdx].y - yss);
    settlingY = yss + dir * tol;
  } else {
    settlingY = dense[dense.length - 1]?.y ?? yss;
  }

  const overshootAbs =
    peakValue !== null ? Math.abs(peakValue - yss) : 0;

  return { delayTime, settlingY, overshootAbs };
}
