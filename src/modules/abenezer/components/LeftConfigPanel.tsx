import React from 'react';
import { RotateCcw } from 'lucide-react';
import type {
  InputSignalConfig,
  InputSignalType,
  ModeAParams,
  ModeBParams,
  ModelMode,
  PolynomialPlant,
  SettlingBand,
} from '../math/thirdOrderEngine';
import type { SystemInsights } from '../math/thirdOrderInsights';
import { fmt, formatPolynomialTex, Tex } from './Tex';
export type { SimRunState } from './TimeResponseChart';

interface LeftConfigPanelProps {
  mode: ModelMode;
  onModeChange: (mode: ModelMode) => void;
  modeAParams: ModeAParams;
  onModeAChange: (next: ModeAParams) => void;
  modeBParams: ModeBParams;
  onModeBChange: (next: ModeBParams) => void;
  plant: PolynomialPlant;
  insights: SystemInsights;
  signal: InputSignalConfig;
  onSignalChange: (next: InputSignalConfig) => void;
  tSim: number;
  onTSimChange: (tSim: number) => void;
  dt: number;
  onDtChange: (dt: number) => void;
  settlingBand: SettlingBand;
  onSettlingBandChange: (band: SettlingBand) => void;
  showRef: boolean;
  onShowRefChange: (show: boolean) => void;
  showStepSpecs: boolean;
  onShowStepSpecsChange: (show: boolean) => void;
  onReset: () => void;
}

interface ParamFieldProps {
  id: string;
  label: React.ReactNode;
  ariaName: string;
  value: number;
  min: number;
  max: number;
  step: number;
  sliderMin: number;
  sliderMax: number;
  enforceMin?: number;
  onChange: (val: number) => void;
}

const ParamField: React.FC<ParamFieldProps> = ({
  id,
  label,
  ariaName,
  value,
  min,
  max,
  step,
  sliderMin,
  sliderMax,
  enforceMin,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2">
      <label
        htmlFor={id}
        className="text-xs font-medium text-slate-700 dark:text-slate-300"
      >
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={enforceMin}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) {
            const bounded =
              enforceMin !== undefined ? Math.max(enforceMin, parsed) : parsed;
            onChange(Math.max(min, Math.min(max, bounded)));
          }
        }}
        className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
      />
    </div>
    <input
      type="range"
      min={sliderMin}
      max={sliderMax}
      step={step}
      value={Math.max(sliderMin, Math.min(sliderMax, value))}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      aria-label={`${ariaName} slider`}
      className="w-full lab-slider bg-slate-200 dark:bg-slate-700 cursor-pointer"
    />
  </div>
);

const SIGNALS: {
  id: InputSignalType;
  label: string;
  exprTex: string;
  ampLabel: string;
}[] = [
  { id: 'impulse', label: 'Impulse', exprTex: '\\delta(t)', ampLabel: 'Weight' },
  { id: 'step', label: 'Step', exprTex: 'u(t)', ampLabel: 'Amplitude' },
  { id: 'ramp', label: 'Ramp', exprTex: 't\\,u(t)', ampLabel: 'Slope' },
  {
    id: 'parabolic',
    label: 'Parabolic',
    exprTex: '\\tfrac{1}{2}t^2\\,u(t)',
    ampLabel: 'Accel.',
  },
];

export const LeftConfigPanel: React.FC<LeftConfigPanelProps> = ({
  mode,
  onModeChange,
  modeAParams,
  onModeAChange,
  modeBParams,
  onModeBChange,
  plant,
  insights,
  signal,
  onSignalChange,
  tSim,
  onTSimChange,
  dt,
  onDtChange,
  settlingBand,
  onSettlingBandChange,
  showRef,
  onShowRefChange,
  showStepSpecs,
  onShowStepSpecsChange,
  onReset,
}) => {
  const activeSignalMeta = SIGNALS.find((s) => s.id === signal.type)!;
  const polyTex = formatPolynomialTex(plant);
  const dcGainText =
    Math.abs(plant.a0) > 1e-6 ? fmt(plant.b0 / plant.a0, 3) : '\\infty';

  return (
    <aside
      aria-label="Parameters and Test Inputs"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden"
    >
      {/* Header matching 1st/2nd order */}
      <div className="px-4 py-2.5 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Parameters &amp; Test Inputs
        </h2>
        <button
          type="button"
          onClick={onReset}
          title="Reset parameters"
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Model Selector + System Parameters */}
      <div className="p-4 space-y-3.5">
        <div
          role="tablist"
          aria-label="Third-order representation"
          className="grid grid-cols-2 gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'modeA'}
            onClick={() => onModeChange('modeA')}
            className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === 'modeA'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            2nd Pair + <Tex math="p_3" />
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'modeB'}
            onClick={() => onModeChange('modeB')}
            className={`px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              mode === 'modeB'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Polynomial
          </button>
        </div>

        {mode === 'modeA' ? (
          <>
            <ParamField
              id="to-ma-k"
              label={
                <>
                  DC Gain <Tex math="K" />
                </>
              }
              ariaName="DC Gain K"
              value={modeAParams.K}
              min={-50}
              max={50}
              step={0.1}
              sliderMin={-5}
              sliderMax={15}
              onChange={(K) => onModeAChange({ ...modeAParams, K })}
            />
            <ParamField
              id="to-ma-wn"
              label={
                <>
                  Natural Freq <Tex math="\omega_n\ (\text{rad/s})" />
                </>
              }
              ariaName="Natural frequency"
              value={modeAParams.wn}
              min={0.05}
              max={30}
              step={0.1}
              sliderMin={0.2}
              sliderMax={12}
              enforceMin={0.05}
              onChange={(wn) => onModeAChange({ ...modeAParams, wn })}
            />
            <ParamField
              id="to-ma-zeta"
              label={
                <>
                  Damping Ratio <Tex math="\zeta" />
                </>
              }
              ariaName="Damping ratio"
              value={modeAParams.zeta}
              min={-3}
              max={5}
              step={0.02}
              sliderMin={-0.6}
              sliderMax={2.2}
              onChange={(zeta) => onModeAChange({ ...modeAParams, zeta })}
            />
            <ParamField
              id="to-ma-p3"
              label={
                <>
                  Third Pole <Tex math="p_3\ (s_3 = -p_3)" />
                </>
              }
              ariaName="Third pole parameter p3"
              value={modeAParams.p3}
              min={-20}
              max={40}
              step={0.1}
              sliderMin={-3}
              sliderMax={15}
              onChange={(p3) => onModeAChange({ ...modeAParams, p3 })}
            />
          </>
        ) : (
          <>
            <ParamField
              id="to-mb-k"
              label={
                <>
                  Gain <Tex math="K" />
                </>
              }
              ariaName="Polynomial gain K"
              value={modeBParams.K}
              min={-100}
              max={100}
              step={0.1}
              sliderMin={-10}
              sliderMax={20}
              onChange={(K) => onModeBChange({ ...modeBParams, K })}
            />
            <ParamField
              id="to-mb-a2"
              label={
                <>
                  Coefficient <Tex math="a_2" />
                </>
              }
              ariaName="Coefficient a2"
              value={modeBParams.a2}
              min={-30}
              max={50}
              step={0.1}
              sliderMin={-5}
              sliderMax={15}
              onChange={(a2) => onModeBChange({ ...modeBParams, a2 })}
            />
            <ParamField
              id="to-mb-a1"
              label={
                <>
                  Coefficient <Tex math="a_1" />
                </>
              }
              ariaName="Coefficient a1"
              value={modeBParams.a1}
              min={-50}
              max={100}
              step={0.1}
              sliderMin={-5}
              sliderMax={25}
              onChange={(a1) => onModeBChange({ ...modeBParams, a1 })}
            />
            <ParamField
              id="to-mb-a0"
              label={
                <>
                  Coefficient <Tex math="a_0" />
                </>
              }
              ariaName="Coefficient a0"
              value={modeBParams.a0}
              min={-50}
              max={100}
              step={0.1}
              sliderMin={-5}
              sliderMax={25}
              onChange={(a0) => onModeBChange({ ...modeBParams, a0 })}
            />
          </>
        )}

        {/* Compact Dynamic Regime + Expanded Form Readout */}
        <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800/80 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">{insights.stabilityLabel}</span>
            <span>
              <Tex math={`G(0) = ${dcGainText}`} />
            </span>
          </div>
          {mode === 'modeA' && (
            <div className="overflow-x-auto text-slate-600 dark:text-slate-300">
              <Tex math={polyTex} />
            </div>
          )}
        </div>
      </div>

      {/* Standard Test Input + Window + Criteria + Plot Toggles */}
      <div className="p-4 space-y-3.5">
        <div className="space-y-2">
          <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Standard Test Input
          </h3>
          <div className="grid grid-cols-2 gap-1.5">
            {SIGNALS.map((sig) => {
              const active = signal.type === sig.id;
              return (
                <button
                  key={sig.id}
                  type="button"
                  onClick={() => onSignalChange({ ...signal, type: sig.id })}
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

          {/* Input Scale / Amplitude (preserves amplitude functionality cleanly) */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <label
              htmlFor="to-sig-amp"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Input {activeSignalMeta.ampLabel} <Tex math="A" />
            </label>
            <input
              id="to-sig-amp"
              type="number"
              step={0.1}
              value={signal.amplitude}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (!Number.isNaN(v)) {
                  onSignalChange({
                    ...signal,
                    amplitude: Math.max(-20, Math.min(20, v)),
                  });
                }
              }}
              className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
            />
          </div>
        </div>

        {/* Simulation Time Window */}
        <ParamField
          id="to-tsim"
          label={
            <>
              Time Window <Tex math="T_{\text{sim}}\ (\text{s})" />
            </>
          }
          ariaName="Time window"
          value={tSim}
          min={0.5}
          max={60}
          step={0.5}
          sliderMin={1}
          sliderMax={40}
          enforceMin={0.5}
          onChange={onTSimChange}
        />

        {/* Integration Step Size */}
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="to-dt"
            className="text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            Step Size <Tex math="\Delta t\ (\text{s})" />
          </label>
          <input
            id="to-dt"
            type="number"
            min={0.002}
            max={0.1}
            step={0.002}
            value={dt}
            onChange={(e) => {
              const v = parseFloat(e.target.value);
              if (!Number.isNaN(v)) onDtChange(Math.max(0.002, Math.min(0.1, v)));
            }}
            className="w-24 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
          />
        </div>

        {/* Settling Band + Plot Toggles */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Settling Criterion (<Tex math="t_s" />)
            </span>
            <div className="flex items-center gap-0.5 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900">
              {(['2%', '5%'] as const).map((band) => (
                <button
                  key={band}
                  type="button"
                  onClick={() => onSettlingBandChange(band)}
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
              onChange={(e) => onShowRefChange(e.target.checked)}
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
              onChange={(e) => onShowStepSpecsChange(e.target.checked)}
              className="w-4 h-4 accent-sky-600 dark:accent-sky-400 rounded cursor-pointer"
            />
          </label>
        </div>
      </div>
    </aside>
  );
};
