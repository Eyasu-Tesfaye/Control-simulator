import React, { useState } from 'react';
import { Maximize2, Minimize2, StickyNote } from 'lucide-react';

type WindowSlotId = 'controls' | 'splane' | 'time' | 'metrics';

export const SecondOrderModule: React.FC = () => {
  const [fullscreenWindow, setFullscreenWindow] = useState<WindowSlotId | null>(null);

  const toggleFullscreen = (id: WindowSlotId) => {
    setFullscreenWindow((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Bar Slot: Transfer Function & Boundary Presets */}
      {fullscreenWindow === null && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              2nd-Order LTI Top Strip
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              G(s) = Kωₙ² / (s² + 2ζωₙs + ωₙ²)
            </span>
          </div>

          <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md px-3 py-1.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <StickyNote className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Note:</strong> Top strip shows live G(s), input R(s), and 5 boundary buttons (Overdamped, Critically Damped, Underdamped, Marginally Stable, Unstable).
            </span>
          </div>
        </section>
      )}

      {/* Main Layout Grid */}
      <div
        className={
          fullscreenWindow
            ? 'flex-1 flex flex-col'
            : 'flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch'
        }
      >
        {/* Window 1: Controls & Test Signals */}
        {(fullscreenWindow === null || fullscreenWindow === 'controls') && (
          <aside
            className={`${
              fullscreenWindow === 'controls' ? 'flex-1' : 'lg:col-span-4 xl:col-span-3'
            } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden`}
          >
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Window 1 · Parameters &amp; Test Inputs
              </span>
              <button
                type="button"
                onClick={() => toggleFullscreen('controls')}
                aria-label={fullscreenWindow === 'controls' ? 'Exit fullscreen' : 'Fullscreen parameters window'}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                {fullscreenWindow === 'controls' ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>Exit</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Fullscreen</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex-1 p-4 flex flex-col gap-3">
              <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-3.5 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <StickyNote className="w-3.5 h-3.5 shrink-0" />
                  <span>Sticky Note — Control Deck Layout</span>
                </div>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>• Left sidebar deck (4/12 on lg, 3/12 on xl), expandable to Fullscreen from the window header.</li>
                  <li>• Top section: Direct numeric inputs + sliders for DC Gain K, Natural Frequency ωₙ, and Damping Ratio ζ (with live regime label).</li>
                  <li>• Bottom section: Standard Test Inputs (Impulse, Step, Ramp, Parabolic), T_sim window, and Reference r(t) checkbox.</li>
                </ul>
              </div>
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
                    : 'flex-1 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch'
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
                      <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Window 2 · Complex s-Plane Map
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFullscreen('splane')}
                        aria-label={fullscreenWindow === 'splane' ? 'Exit fullscreen' : 'Fullscreen s-plane window'}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        {fullscreenWindow === 'splane' ? (
                          <>
                            <Minimize2 className="w-3.5 h-3.5" />
                            <span>Exit</span>
                          </>
                        ) : (
                          <>
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Fullscreen</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex-1 p-4 flex flex-col justify-center">
                      <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                          <StickyNote className="w-3.5 h-3.5 shrink-0" />
                          <span>Sticky Note — s-Plane Window</span>
                        </div>
                        <ul className="space-y-1.5 leading-relaxed">
                          <li>• Top-left of main stage (5/12 width). Header holds Zoom (+/−/Reset) and Fullscreen button.</li>
                          <li>• Plots real vs. complex conjugate pole pairs, constant-ωₙ dashed circle, and damping angle rays θ = arccos(ζ).</li>
                          <li>• Footer lists exact numerical poles p₁, p₂ (plus ×2 multiplicity badge when ζ = 1).</li>
                        </ul>
                      </div>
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
                    <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Window 3 · Time-Domain Response y(t)
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFullscreen('time')}
                        aria-label={fullscreenWindow === 'time' ? 'Exit fullscreen' : 'Fullscreen time response window'}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        {fullscreenWindow === 'time' ? (
                          <>
                            <Minimize2 className="w-3.5 h-3.5" />
                            <span>Exit</span>
                          </>
                        ) : (
                          <>
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>Fullscreen</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex-1 p-4 flex flex-col justify-center">
                      <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                        <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                          <StickyNote className="w-3.5 h-3.5 shrink-0" />
                          <span>Sticky Note — Time-Response Window</span>
                        </div>
                        <ul className="space-y-1.5 leading-relaxed">
                          <li>• Top-right of main stage (7/12 width), expandable to Fullscreen for detailed waveform inspection.</li>
                          <li>• Plots y(t) and optional r(t), ±2% settling band, peak overshoot dot marker, and interactive hover crosshair.</li>
                          <li>• Footer displays settling time tₛ (2%) and integration mode readout.</li>
                        </ul>
                      </div>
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
                } bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden`}
              >
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Window 4 · Analytical Connection &amp; Metrics
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleFullscreen('metrics')}
                    aria-label={fullscreenWindow === 'metrics' ? 'Exit fullscreen' : 'Fullscreen metrics window'}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {fullscreenWindow === 'metrics' ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5" />
                        <span>Exit</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Fullscreen</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex-1 p-4">
                  <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                      <StickyNote className="w-3.5 h-3.5 shrink-0" />
                      <span>Sticky Note — Metrics &amp; Pole-Response Tray</span>
                    </div>
                    <ul className="space-y-1.5 leading-relaxed">
                      <li>• Full-width bottom panel with Fullscreen toggle in header.</li>
                      <li>• 6-column KPI strip: Stability &amp; Regime, Rise Time tᵣ, Settling Time tₛ (2%), Peak Time tₚ, Overshoot %OS, and Steady-State y_ss / e_ss.</li>
                      <li>• Analytical block links real vs. complex conjugate pairs, damping angle θ, distance σ = ζωₙ, and LHP/RHP placement to the waveform.</li>
                    </ul>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
