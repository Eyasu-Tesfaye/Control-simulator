import React from 'react';
import {
  THIRD_ORDER_PRESETS,
  type InputSignalConfig,
  type InputSignalType,
  type ModeAParams,
  type ModeBParams,
  type ModelMode,
  type PolynomialPlant,
  type SettlingBand,
  type ThirdOrderPreset,
} from '../math/thirdOrderEngine';
import { Tex, fmt, formatModeAFactoredTex, formatPolynomialTex } from './Tex';
import { InputPreviewMini } from './InputPreviewMini';

export type SimRunState = 'ready' | 'running' | 'paused' | 'completed' | 'cleared';

interface LeftConfigPanelProps {
  mode: ModelMode;
  onModeChange: (mode: ModelMode) => void;
  modeAParams: ModeAParams;
  onModeAChange: (next: ModeAParams) => void;
  modeBParams: ModeBParams;
  onModeBChange: (next: ModeBParams) => void;
  plant: PolynomialPlant;
  signal: InputSignalConfig;
  onSignalChange: (next: InputSignalConfig) => void;
  tSim: number;
  onTSimChange: (tSim: number) => void;
  dt: number;
  onDtChange: (dt: number) => void;
  settlingBand: SettlingBand;
  onSettlingBandChange: (band: SettlingBand) => void;
  onApplyPreset: (preset: ThirdOrderPreset) => void;
}

interface ParamFieldProps {
  id: string;
  labelMath: string;
  ariaName: string;
  unit?: string;
  unitMath?: string;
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
  labelMath,
  ariaName,
  unit,
  unitMath,
  value,
  min,
  max,
  step,
  sliderMin,
  sliderMax,
  enforceMin,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2">
      <label htmlFor={id} className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
        <Tex math={labelMath} />
        {unitMath ? (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            (<Tex math={unitMath} />)
          </span>
        ) : unit ? (
          <span className="text-[11px] text-slate-500 dark:text-slate-400">({unit})</span>
        ) : null}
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
            const bounded = enforceMin !== undefined ? Math.max(enforceMin, parsed) : parsed;
            onChange(Math.max(min, Math.min(max, bounded)));
          }
        }}
        className="w-20 px-2 py-1 text-right text-xs font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-600 dark:focus:border-sky-400"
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

const SIGNAL_OPTIONS: {
  type: InputSignalType;
  label: string;
  exprTex: string;
  ampLabel: string;
  ampUnit: string;
}[] = [
  { type: 'impulse', label: 'Impulse', exprTex: '\\delta(t)', ampLabel: 'Impulse Weight', ampUnit: 'A' },
  { type: 'step', label: 'Step', exprTex: 'A\\,u(t)', ampLabel: 'Step Amplitude', ampUnit: 'A' },
  { type: 'ramp', label: 'Ramp', exprTex: 'm t\\,u(t)', ampLabel: 'Ramp Slope', ampUnit: 'm' },
  { type: 'parabolic', label: 'Parabolic', exprTex: '\\tfrac{1}{2} a t^2 u(t)', ampLabel: 'Accel. Coeff', ampUnit: 'a' },
];

export const LeftConfigPanel: React.FC<LeftConfigPanelProps> = ({
  mode,
  onModeChange,
  modeAParams,
  onModeAChange,
  modeBParams,
  onModeBChange,
  plant,
  signal,
  onSignalChange,
  tSim,
  onTSimChange,
  dt,
  onDtChange,
  settlingBand,
  onSettlingBandChange,
  onApplyPreset,
}) => {
  const polyTex = formatPolynomialTex(plant);
  const factoredTex = mode === 'modeA' ? formatModeAFactoredTex(modeAParams) : null;
  const activeSignalMeta = SIGNAL_OPTIONS.find((s) => s.type === signal.type)!;

  const dcGainText =
    Math.abs(plant.a0) > 1e-6 ? fmt(plant.b0 / plant.a0, 3) : '∞ (Type ≥ 1)';

  return (
    <aside
      aria-label="System Configuration"
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          System Configuration
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {mode === 'modeA' ? 'Factored Form' : 'Polynomial Form'}
        </span>
      </div>

      <div className="p-4 space-y-5 flex-1 overflow-y-auto">
        {/* Model Representation Switcher */}
        <section className="space-y-2.5">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Transfer Function Model
          </div>
          <div
            role="tablist"
            aria-label="Third-order model mode"
            className="grid grid-cols-2 gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800/80"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'modeA'}
              onClick={() => onModeChange('modeA')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                mode === 'modeA'
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Mode A · 2nd + p₃
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'modeB'}
              onClick={() => onModeChange('modeB')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                mode === 'modeB'
                  ? 'bg-white dark:bg-slate-900 text-sky-700 dark:text-sky-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Mode B · Polynomial
            </button>
          </div>

          {/* Presets */}
          <div className="space-y-1.5">
            <label htmlFor="to-preset-select" className="text-xs text-slate-500 dark:text-slate-400 block">
              Load Example System
            </label>
            <select
              id="to-preset-select"
              defaultValue=""
              onChange={(e) => {
                const preset = THIRD_ORDER_PRESETS.find((p) => p.id === e.target.value);
                if (preset) onApplyPreset(preset);
                e.target.value = '';
              }}
              className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-sky-600"
            >
              <option value="" disabled>
                Select preset configuration...
              </option>
              {THIRD_ORDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.mode === 'modeA' ? 'Mode A' : 'Mode B'})
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Numerical Parameter Controls */}
        <section className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          {mode === 'modeA' ? (
            <>
              <ParamField
                id="to-ma-k"
                labelMath="K"
                ariaName="System gain K"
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
                labelMath="\omega_n"
                ariaName="Natural frequency"
                unit="rad/s"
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
                labelMath="\zeta"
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
                labelMath="p_3"
                ariaName="Third pole parameter p3"
                unitMath="s_3 = -p_3"
                value={modeAParams.p3}
                min={-20}
                max={40}
                step={0.1}
                sliderMin={-3}
                sliderMax={15}
                onChange={(p3) => onModeAChange({ ...modeAParams, p3 })}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-0.5">
                <span>Third pole s₃ = {fmt(-modeAParams.p3, 3)}</span>
                <span>
                  {modeAParams.p3 > 1e-4 ? `τ₃ = ${fmt(1 / modeAParams.p3, 3)} s` : 'τ₃ = ∞ / RHP'}
                </span>
              </div>
            </>
          ) : (
            <>
              <ParamField
                id="to-mb-k"
                labelMath="K"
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
                labelMath="a_2"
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
                labelMath="a_1"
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
                labelMath="a_0"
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

          {/* Resulting Transfer Function Readout */}
          <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2 overflow-x-auto">
            {factoredTex && (
              <div className="text-xs text-slate-700 dark:text-slate-300">
                <Tex math={factoredTex} />
              </div>
            )}
            <div className="text-xs text-slate-900 dark:text-slate-100">
              <Tex math={polyTex} />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-1 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
              <span>DC Gain G(0)</span>
              <span>{dcGainText}</span>
            </div>
          </div>
        </section>

        {/* Input Signal Laboratory */}
        <section className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Test Input Signal
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SIGNAL_OPTIONS.map((opt) => {
              const active = signal.type === opt.type;
              return (
                <button
                  key={opt.type}
                  type="button"
                  onClick={() => onSignalChange({ ...signal, type: opt.type })}
                  className={`p-2 rounded-md border text-left transition-colors flex flex-col gap-1 ${
                    active
                      ? 'border-sky-600 dark:border-sky-400 bg-sky-50/80 dark:bg-sky-500/10 text-sky-900 dark:text-sky-100'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold whitespace-nowrap">{opt.label}</span>
                    <InputPreviewMini type={opt.type} active={active} />
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    <Tex math={opt.exprTex} />
                  </div>
                </button>
              );
            })}
          </div>

          <ParamField
            id="to-sig-amp"
            labelMath={activeSignalMeta.ampUnit}
            ariaName={activeSignalMeta.ampLabel}
            unit={activeSignalMeta.ampLabel}
            value={signal.amplitude}
            min={-20}
            max={20}
            step={0.1}
            sliderMin={-5}
            sliderMax={5}
            onChange={(amplitude) => onSignalChange({ ...signal, amplitude })}
          />
        </section>

        {/* Simulation Settings & Playback */}
        <section className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Simulation Settings
          </div>

          <ParamField
            id="to-sim-tsim"
            labelMath="T_{\text{sim}}"
            ariaName="Simulation duration"
            unit="s"
            value={tSim}
            min={0.5}
            max={60}
            step={0.5}
            sliderMin={1}
            sliderMax={40}
            enforceMin={0.5}
            onChange={onTSimChange}
          />

          <ParamField
            id="to-sim-dt"
            labelMath="\Delta t"
            ariaName="Integration step size"
            unit="s"
            value={dt}
            min={0.002}
            max={0.1}
            step={0.002}
            sliderMin={0.002}
            sliderMax={0.05}
            enforceMin={0.002}
            onChange={onDtChange}
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Settling Band (<Tex math="t_s" />)
            </span>
            <div className="flex items-center gap-1 p-0.5 rounded bg-slate-100 dark:bg-slate-800">
              {(['2%', '5%'] as const).map((band) => (
                <button
                  key={band}
                  type="button"
                  onClick={() => onSettlingBandChange(band)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    settlingBand === band
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  ±{band}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
};
