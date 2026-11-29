import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Tex } from './Tex';

interface DocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DocsModal: React.FC<DocsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tolab-docs-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-[#111827] px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 id="tolab-docs-title" className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Third-Order System Lab — Reference &amp; Mathematical Engine
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Models, State-Space Equations, Numerical Integration, Stability &amp; Performance Definitions
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation"
            className="p-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              1. System Representations
            </h3>
            <p>
              <strong>Mode A (Dominant 2nd-Order Pair + 3rd Real Pole):</strong> Separates a standard second-order factor from a third real pole at <Tex math="s_3 = -p_3" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="G(s) = \frac{K\omega_n^2}{(s^2 + 2\zeta\omega_n s + \omega_n^2)(s + p_3)} = \frac{K\omega_n^2}{s^3 + (2\zeta\omega_n + p_3)s^2 + (\omega_n^2 + 2\zeta\omega_n p_3)s + \omega_n^2 p_3}" />
            </div>
            <p>
              <strong>Mode B (Polynomial Coefficient Form):</strong> Direct third-order denominator parameterization with independent coefficient controls:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="G(s) = \frac{K}{s^3 + a_2 s^2 + a_1 s + a_0}" />
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              2. State-Space &amp; Numerical Computation Engine
            </h3>
            <p>
              Both models map into a unified controllable canonical realization <Tex math="\dot{x}(t) = A x(t) + B r(t),\; y(t) = C x(t)" />:
            </p>
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 overflow-x-auto">
              <Tex block math="A = \begin{bmatrix} 0 & 1 & 0 \\ 0 & 0 & 1 \\ -a_0 & -a_1 & -a_2 \end{bmatrix}, \quad B = \begin{bmatrix} 0 \\ 0 \\ 1 \end{bmatrix}, \quad C = \begin{bmatrix} b_0 & 0 & 0 \end{bmatrix}, \quad D = 0" />
            </div>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                <strong>Impulse Input:</strong> Evaluated via the exact matrix exponential <Tex math="h(t) = C e^{At} B" /> (Padé scaling-and-squaring), preserving full accuracy on repeated or closely spaced poles.
              </li>
              <li>
                <strong>Step, Ramp &amp; Parabolic Inputs:</strong> Integrated with 4th-order Runge-Kutta (RK4) with adaptive sub-stepping inside the user&apos;s <Tex math="\Delta t" /> output grid to guarantee numerical stability.
              </li>
              <li>
                <strong>Cubic Root Solver:</strong> Combines depressed-cubic Cardano/Viète formulas, synthetic deflation, and Newton polishing to resolve distinct, complex conjugate, double, and triple poles.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              3. Stability &amp; Performance Metric Definitions
            </h3>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm">
              <li>
                <strong>Stability:</strong> Strictly stable if all poles satisfy <Tex math="\operatorname{Re}(s_i) < 0" />; marginally stable if poles sit on the <Tex math="j\omega" />-axis with multiplicity 1 and no RHP poles; unstable if any pole has <Tex math="\operatorname{Re}(s_i) > 0" /> or an imaginary-axis pole is repeated.
              </li>
              <li>
                <strong>Rise Time (<Tex math="t_r" />):</strong> Time required for a stable step response to travel from <Tex math="10\%" /> to <Tex math="90\%" /> of its steady-state value <Tex math="y_{ss}" />.
              </li>
              <li>
                <strong>Peak Time (<Tex math="t_p" />) &amp; Overshoot (<Tex math="\%\text{OS}" />):</strong> Time and normalized percentage excess of the maximum excursion beyond <Tex math="y_{ss}" />.
              </li>
              <li>
                <strong>Settling Time (<Tex math="t_s" />):</strong> Earliest time after which <Tex math="y(t)" /> remains strictly within the selected <Tex math="\pm 2\%" /> or <Tex math="\pm 5\%" /> band around <Tex math="y_{ss}" />.
              </li>
              <li>
                <strong>Steady-State Error (<Tex math="e_{ss}" />):</strong> <Tex math="\lim_{t \to \infty} [r(t) - y(t)]" /> for the active test input.
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
