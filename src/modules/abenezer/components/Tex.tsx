import React, { useMemo } from 'react';
import katex from 'katex';
import type { CalculatedPole, ModeAParams, PolynomialPlant } from '../math/thirdOrderEngine';

export const Tex: React.FC<{ math: string; block?: boolean; className?: string }> = ({
  math,
  block = false,
  className = '',
}) => {
  const html = useMemo(
    () =>
      katex.renderToString(math, {
        displayMode: block,
        throwOnError: false,
        strict: false,
      }),
    [math, block]
  );
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};

export function fmt(val: number, decimals = 3): string {
  if (!Number.isFinite(val)) return '—';
  const c = Math.abs(val) < 1e-8 ? 0 : val;
  return Number(c.toFixed(decimals)).toString();
}

export function fmtFixed(val: number, decimals = 3): string {
  if (!Number.isFinite(val)) return '—';
  const c = Math.abs(val) < 1e-8 ? 0 : val;
  return c.toFixed(decimals);
}

export function formatComplexTex(p: Pick<CalculatedPole, 're' | 'im'>): string {
  const re = Math.abs(p.re) < 1e-6 ? 0 : p.re;
  const im = Math.abs(p.im) < 1e-6 ? 0 : p.im;
  if (im === 0) return fmtFixed(re, 3);
  return `${fmtFixed(re, 3)} ${im >= 0 ? '+' : '-'} j${fmtFixed(Math.abs(im), 3)}`;
}

export function formatPolynomialTex(plant: PolynomialPlant): string {
  const terms: string[] = ['s^3'];
  if (Math.abs(plant.a2) > 1e-6) {
    const sign = plant.a2 >= 0 ? ' + ' : ' - ';
    const mag = Math.abs(Math.abs(plant.a2) - 1) < 1e-6 ? '' : fmt(Math.abs(plant.a2), 3);
    terms.push(`${sign}${mag}s^2`);
  }
  if (Math.abs(plant.a1) > 1e-6) {
    const sign = plant.a1 >= 0 ? ' + ' : ' - ';
    const mag = Math.abs(Math.abs(plant.a1) - 1) < 1e-6 ? '' : fmt(Math.abs(plant.a1), 3);
    terms.push(`${sign}${mag}s`);
  }
  if (Math.abs(plant.a0) > 1e-6) {
    const sign = plant.a0 >= 0 ? ' + ' : ' - ';
    terms.push(`${sign}${fmt(Math.abs(plant.a0), 3)}`);
  }
  return `G(s) = \\frac{${fmt(plant.b0, 3)}}{${terms.join('')}}`;
}

export function formatModeAFactoredTex(params: ModeAParams): string {
  const wn = Math.max(0.05, params.wn);
  const twoZetaWn = 2 * params.zeta * wn;
  const wnSq = wn * wn;
  const num = params.K * wnSq;

  let quad = 's^2';
  if (Math.abs(twoZetaWn) > 1e-6) {
    quad += `${twoZetaWn >= 0 ? ' + ' : ' - '}${fmt(Math.abs(twoZetaWn), 3)}s`;
  }
  quad += ` + ${fmt(wnSq, 3)}`;

  let lin = 's';
  if (Math.abs(params.p3) > 1e-6) {
    lin += `${params.p3 >= 0 ? ' + ' : ' - '}${fmt(Math.abs(params.p3), 3)}`;
  }

  return `G(s) = \\frac{${fmt(num, 3)}}{(${quad})(${lin})}`;
}
