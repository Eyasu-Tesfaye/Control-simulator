import React, { useState } from 'react';
import { Maximize2, Minimize2, StickyNote } from 'lucide-react';

type WindowSlotId = 'controls' | 'splane' | 'time' | 'metrics';

export const FirstOrderModule: React.FC = () => {
  const [fullscreenWindow, setFullscreenWindow] = useState<WindowSlotId | null>(null);

  const toggleFullscreen = (id: WindowSlotId) => {
    setFullscreenWindow((prev) => (prev === id ? null : id));
  };

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Bar Slot: Transfer Function & Quick Presets */}
      {fullscreenWindow === null && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              1st-Order LTI Top Strip
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              G(s) = K / (τs + 1)
            </span>
          </div>

          <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md px-3 py-1.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
            <StickyNote className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Note:</strong> Top strip displays live formatted G(s), active input R(s), and quick preset buttons (Fast, Nominal, Slow, Unstable τ &lt; 0).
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
                  <li>• Left fixed column (4/12 on lg, 3/12 on xl). Expands to full workspace when Fullscreen is clicked.</li>
                  <li>• Top section: Direct numeric inputs + synced sliders for DC Gain K and Time Constant τ (with live pole readout s = −1/τ).</li>
                  <li>• Bottom section: 2×2 Test Signal buttons (Impulse δ(t), Step u(t), Ramp t·u(t), Parabolic ½t²·u(t)), T_sim slider, and Reference r(t) toggle.</li>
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
                          <li>• Positioned top-left of main stage (5/12 width), with Zoom In / Out / Reset + Fullscreen button in header.</li>
                          <li>• Plots Re(s) vs. Im(s) with shaded LHP (Stable) and RHP (Unstable) regions and highlighted jω-axis.</li>
                          <li>• Renders single pole marker (×) at s = −1/τ + hover tooltip and exact coordinate footer below.</li>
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
                          <li>• Positioned top-right of main stage (7/12 width), with curve legend and Fullscreen toggle in header.</li>
                          <li>• Plots output y(t) (solid) and optional reference r(t) (dashed) over [0, T_sim], plus ±2% settling band on Step.</li>
                          <li>• Crosshair hover HUD in top-right corner shows exact t, y(t), r(t), and error e(t).</li>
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
                      <li>• Full-width bottom tray under the two charts (expandable to Fullscreen for detailed study).</li>
                      <li>• Top row: 5-column KPI strip (Stability LHP/RHP, Rise Time tᵣ = 2.197τ, Settling Time tₛ = 3.912τ, 0% Overshoot, Steady-State y_ss / e_ss).</li>
                      <li>• Bottom row: Dynamic explanation connecting s = −1/τ distance from jω-axis and LHP/RHP sign to the plotted response.</li>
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
