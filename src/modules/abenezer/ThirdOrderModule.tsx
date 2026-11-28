import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, StickyNote } from 'lucide-react';

type WindowSlotId = 'all' | 'controls' | 'splane' | 'time' | 'metrics';

export const ThirdOrderModule: React.FC = () => {
  const [fullscreenWindow, setFullscreenWindow] = useState<WindowSlotId | null>(null);

  const toggleFullscreen = (id: WindowSlotId) => {
    setFullscreenWindow((prev) => (prev === id ? null : id));
  };

  useEffect(() => {
    if (fullscreenWindow === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreenWindow(null);
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    if (fullscreenWindow === 'all') {
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [fullscreenWindow]);

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Bar Slot: Transfer Function & Boundary Presets */}
      {fullscreenWindow === null && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              3rd-Order LTI Top Strip
            </span>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              G(s) = Ka₀ / (s³ + a₂s² + a₁s + a₀)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md px-3 py-1.5 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
              <StickyNote className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Note:</strong> Top strip shows live 3rd-order G(s), input R(s), and preset buttons (Dominant 2nd-Order, Close 3rd Pole, Overdamped, Marginally Stable, Unstable).
              </span>
            </div>
            <button
              type="button"
              onClick={() => toggleFullscreen('all')}
              aria-label="Fullscreen simulator workspace"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-sky-600/40 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>
          </div>
        </section>
      )}

      {/* Fullscreen Workspace Mode: Sticky Top Controls + Side-by-Side Fullscreen Plots */}
      {fullscreenWindow === 'all' && (
        <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B0E17] flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="sticky top-0 z-20 shrink-0 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3rd-Order LTI
                </span>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  G(s) = Ka₀ / (s³ + a₂s² + a₁s + a₀)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFullscreenWindow(null)}
                aria-label="Exit fullscreen workspace"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-600 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 transition-colors whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen</span>
              </button>
            </div>
            <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md px-3 py-2 flex items-center gap-2 text-xs text-amber-950 dark:text-amber-100">
              <StickyNote className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                <strong>Sticky Controls Bar:</strong> Holds K, ωₙ, ζ, p₃ (or polynomial a₂, a₁, a₀), test input switcher, T_sim, and r(t) toggle in a dedicated non-overlapping sticky bar above the plots.
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            <section className="lg:col-span-5 min-h-[340px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complex s-Plane Map (Left)
                </span>
              </div>
              <div className="flex-1 p-4 flex flex-col justify-center">
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <StickyNote className="w-3.5 h-3.5 shrink-0" />
                    <span>Sticky Note — Fullscreen s-Plane Window</span>
                  </div>
                  <p className="leading-relaxed">
                    Spans the left side (5/12 width) of the full-screen viewport below the sticky controls, plotting all three poles and θ damping rays with exact p₁, p₂, p₃ values.
                  </p>
                </div>
              </div>
            </section>

            <section className="lg:col-span-7 min-h-[340px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Time-Domain Response y(t) (Right)
                </span>
              </div>
              <div className="flex-1 p-4 flex flex-col justify-center">
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <StickyNote className="w-3.5 h-3.5 shrink-0" />
                    <span>Sticky Note — Fullscreen Time-Response Window</span>
                  </div>
                  <p className="leading-relaxed">
                    Spans the right side (7/12 width) of the full-screen viewport with zero overlap from the sticky controls, showing y(t), r(t), ±2% band, and summary metrics.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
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
                  <li>• Left sidebar deck (4/12 on lg, 3/12 on xl), with Fullscreen toggle in window header.</li>
                  <li>• Mode switch: Dominant 2nd + p₃ (K, ωₙ, ζ, p₃ with τ₃ readout) vs. Polynomial Coefficients (K, a₂, a₁, a₀).</li>
                  <li>• Bottom section: Standard Test Inputs (Impulse, Step, Ramp, Parabolic), T_sim slider, and Reference r(t) toggle.</li>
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
                          <li>• Plots all three poles (3 real or 1 real + complex conjugate pair) across LHP / jω / RHP, plus θ damping rays.</li>
                          <li>• Footer lists exact numerical values for p₁, p₂, and p₃.</li>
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
                          <li>• Top-right of main stage (7/12 width), expandable to Fullscreen for inspecting 3rd-pole lag &amp; overshoot.</li>
                          <li>• Plots output y(t) and optional reference r(t) over [0, T_sim], ±2% settling band, peak dot, and hover HUD.</li>
                          <li>• Supports Impulse, Step, Ramp, and Parabolic inputs via 3rd-order state-space integration.</li>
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
                      <li>• 6-column KPI strip: Stability, Rise Time tᵣ, Settling Time tₛ (2%), Peak Time tₚ, %OS (with |p₃/σ| ratio), and y_ss / e_ss.</li>
                      <li>• Analytical block explains LHP/RHP placement, distance from jω-axis, damping angle, and whether 2nd-order dynamics dominate over p₃.</li>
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
