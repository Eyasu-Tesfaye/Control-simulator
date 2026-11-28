export type SimulatorModuleId =
  | 'system-order'
  | 'test-input'
  | 's-plane'
  | 'time-response'
  | 'analytical-insights';

export type SystemOrder = 1 | 2 | 3;

export type TestSignalType = 'impulse' | 'step' | 'ramp' | 'parabolic';

export interface ComplexPole {
  re: number;
  im: number;
  multiplicity?: number;
}

export interface FirstOrderParameters {
  K: number;
  tau: number;
}

export interface SecondOrderParameters {
  K: number;
  wn: number;
  zeta: number;
}

export interface ThirdOrderParameters {
  K: number;
  wn: number;
  zeta: number;
  p3: number;
  a2?: number;
  a1?: number;
  a0?: number;
}

export interface SimulatorState {
  order: SystemOrder;
  firstOrder: FirstOrderParameters;
  secondOrder: SecondOrderParameters;
  thirdOrder: ThirdOrderParameters;
  testSignal: TestSignalType;
  tSim: number;
}

export interface TimeResponsePoint {
  t: number;
  y: number;
  r: number;
}

export interface TransientMetrics {
  stability: 'stable' | 'marginally-stable' | 'unstable' | null;
  riseTime: number | null;
  settlingTime: number | null;
  peakTime: number | null;
  percentOvershoot: number | null;
  steadyStateError: number | null;
}
