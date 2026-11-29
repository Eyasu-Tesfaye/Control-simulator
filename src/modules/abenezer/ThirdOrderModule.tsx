import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, StickyNote } from 'lucide-react';
import katex from 'katex';

const Tex: React.FC<{ math: string; className?: string; display?: boolean }> = ({
  math,
  className = '',
  display = false,
}) => {
  const html = katex.renderToString(math, {
    throwOnError: false,
    displayMode: display,
  });
  return (
    <span
      className={`inline-block align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export const ThirdOrderModule: React.FC = () => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullscreen]);

  return (
    <div className="flex-1 flex flex-col gap-4">
      {/* Top Bar Slot: Transfer Function & Boundary Presets */}
      {!isFullscreen && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-2.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0 whitespace-nowrap">
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              3rd-Order LTI
            </span>
            <span className="text-xs text-slate-600 dark:text-slate-300">
              <Tex math="G(s) = \frac{Ka_0}{s^3 + a_2 s^2 + a_1 s + a_0}" />
            </span>
          </div>

          <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 min-w-0">
            <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md px-3 py-1 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200 min-w-0">
              <StickyNote className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span className="truncate">
                <strong>Note:</strong> Live <Tex math="G(s)" />, <Tex math="R(s)" />, and preset cases sit on this single-line top strip.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              aria-label="Fullscreen simulator workspace"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-sky-600/40 dark:border-sky-400/40 bg-sky-50 hover:bg-sky-100 dark:bg-sky-500/10 dark:hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>
          </div>
        </section>
      )}

      {/* Fullscreen Workspace Mode: Sticky Top Controls + Side-by-Side Fullscreen Plots */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-slate-50 dark:bg-[#0B0E17] flex flex-col overflow-y-auto lg:overflow-hidden">
          <div className="sticky top-0 z-20 shrink-0 bg-white dark:bg-[#111827] border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  3rd-Order LTI
                </span>
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  <Tex math="G(s) = \frac{Ka_0}{s^3 + a_2 s^2 + a_1 s + a_0}" />
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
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
                <strong>Sticky Controls Bar:</strong> Holds <Tex math="K,\ \omega_n,\ \zeta,\ p_3" /> (or polynomial <Tex math="a_2,\ a_1,\ a_0" />), test input switcher, <Tex math="T_{\text{sim}}" />, and <Tex math="r(t)" /> toggle in a dedicated non-overlapping sticky bar above the plots.
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
            <section className="lg:col-span-5 min-h-[340px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Complex <Tex math="s" />-Plane Map (Left)
                </span>
              </div>
              <div className="flex-1 p-4 flex flex-col justify-center">
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <StickyNote className="w-3.5 h-3.5 shrink-0" />
                    <span>Sticky Note — Fullscreen <Tex math="s" />-Plane Window</span>
                  </div>
                  <p className="leading-relaxed">
                    Spans the left side (5/12 width) of the full-screen viewport below the sticky controls, plotting all three poles and <Tex math="\theta" /> damping rays with exact <Tex math="p_1,\ p_2,\ p_3" /> values.
                  </p>
                </div>
              </div>
            </section>

            <section className="lg:col-span-7 min-h-[340px] lg:min-h-0 h-full bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Time-Domain Response <Tex math="y(t)" /> (Right)
                </span>
              </div>
              <div className="flex-1 p-4 flex flex-col justify-center">
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <StickyNote className="w-3.5 h-3.5 shrink-0" />
                    <span>Sticky Note — Fullscreen Time-Response Window</span>
                  </div>
                  <p className="leading-relaxed">
                    Spans the right side (7/12 width) of the full-screen viewport with zero overlap from the sticky controls, showing <Tex math="y(t)" />, <Tex math="r(t)" />, <Tex math="\pm 2\%" /> band, and summary metrics.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Main Layout Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Window 1: Controls & Test Signals */}
        <aside className="lg:col-span-4 xl:col-span-3 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Window 1 · Parameters &amp; Test Inputs
            </span>
          </div>

          <div className="flex-1 p-4 flex flex-col gap-3">
            <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-3.5 space-y-2 text-xs text-amber-950 dark:text-amber-100">
              <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                <StickyNote className="w-3.5 h-3.5 shrink-0" />
                <span>Sticky Note — Control Deck Layout</span>
              </div>
              <ul className="space-y-1.5 leading-relaxed">
                <li>• Left sidebar deck (4/12 on lg, 3/12 on xl).</li>
                <li>
                  • Mode switch: Dominant 2nd + <Tex math="p_3" /> (<Tex math="K,\ \omega_n,\ \zeta,\ p_3" /> with <Tex math="\tau_3" /> readout) vs. Polynomial Coefficients (<Tex math="K,\ a_2,\ a_1,\ a_0" />).
                </li>
                <li>
                  • Bottom section: Standard Test Inputs (Impulse <Tex math="\delta(t)" />, Step <Tex math="u(t)" />, Ramp <Tex math="t\,u(t)" />, Parabolic <Tex math="\tfrac{1}{2}t^2 u(t)" />), <Tex math="T_{\text{sim}}" /> slider, and Reference <Tex math="r(t)" /> toggle.
                </li>
              </ul>
            </div>
          </div>
        </aside>

        {/* Right Stage */}
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-4">
          {/* Top Plots Row */}
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            {/* Window 2: Complex s-Plane */}
            <section className="xl:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Window 2 · Complex <Tex math="s" />-Plane Map
                </span>
              </div>

              <div className="flex-1 p-4 flex flex-col justify-center">
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <StickyNote className="w-3.5 h-3.5 shrink-0" />
                    <span>Sticky Note — <Tex math="s" />-Plane Window</span>
                  </div>
                  <ul className="space-y-1.5 leading-relaxed">
                    <li>• Top-left of main stage (5/12 width). Header holds Zoom (<Tex math="+\ /\ - / \text{Reset}" />).</li>
                    <li>
                      • Plots all three poles (3 real or 1 real + complex conjugate pair) across LHP / <Tex math="j\omega" /> / RHP, plus <Tex math="\theta" /> damping rays.
                    </li>
                    <li>
                      • Footer lists exact numerical values for <Tex math="p_1,\ p_2" />, and <Tex math="p_3" />.
                    </li>
                  </ul>
                </div>
              </div>
            </section>

            {/* Window 3: Time-Domain Response */}
            <section className="xl:col-span-7 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Window 3 · Time-Domain Response <Tex math="y(t)" />
                </span>
              </div>

              <div className="flex-1 p-4 flex flex-col justify-center">
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                    <StickyNote className="w-3.5 h-3.5 shrink-0" />
                    <span>Sticky Note — Time-Response Window</span>
                  </div>
                  <ul className="space-y-1.5 leading-relaxed">
                    <li>• Top-right of main stage (7/12 width) for inspecting 3rd-pole lag &amp; overshoot.</li>
                    <li>
                      • Plots output <Tex math="y(t)" /> and optional reference <Tex math="r(t)" /> over <Tex math="t \in [0, T_{\text{sim}}]" />, <Tex math="\pm 2\%" /> settling band, peak dot, and hover HUD.
                    </li>
                    <li>• Supports Impulse, Step, Ramp, and Parabolic inputs via 3rd-order state-space integration.</li>
                  </ul>
                </div>
              </div>
            </section>
          </div>

          {/* Window 4: Metrics & Analytical Connection */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Window 4 · Analytical Connection &amp; Metrics
              </span>
            </div>

            <div className="flex-1 p-4">
              <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 rounded-md p-4 space-y-2 text-xs text-amber-950 dark:text-amber-100">
                <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                  <StickyNote className="w-3.5 h-3.5 shrink-0" />
                  <span>Sticky Note — Metrics &amp; Pole-Response Tray</span>
                </div>
                <ul className="space-y-1.5 leading-relaxed">
                  <li>• Full-width bottom panel.</li>
                  <li>
                    • 6-column KPI strip: Stability, Rise Time <Tex math="t_r" />, Settling Time <Tex math="t_s\ (2\%)" />, Peak Time <Tex math="t_p" />, <Tex math="\%\text{OS}" /> (with <Tex math="|p_3 / \sigma|" /> ratio), and <Tex math="y_{ss} / e_{ss}" />.
                  </li>
                  <li>
                    • Analytical block explains LHP/RHP placement, distance from <Tex math="j\omega" />-axis, damping angle <Tex math="\theta" />, and whether 2nd-order dynamics dominate over <Tex math="p_3" />.
                  </li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
