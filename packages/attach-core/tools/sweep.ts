/**
 * The measurement harness behind every "the approximation is wrong by X" claim in this
 * package. Dev-only — nothing in `src/` imports it.
 *
 * It lives here, in one file, because the claim is grid-dependent. "The attach decision
 * differs in 4.2% of positions" is a statement about a *sample* of positions, and
 * computing it over two different grids in two different files produces two different
 * numbers for what reads like the same fact. That is drift in its most deniable form:
 * both numbers are correct, and they disagree. It happened — the test said 4.63% and the
 * generated table said 4.24% — which is why the grid is now a constant and not a literal
 * written twice.
 *
 * So `containment.test.ts` asserts against this, `gen-table.ts` publishes it, and there
 * is exactly one grid.
 */

import { containment, containmentTwoRegime, mode } from '../src/containment.ts';
import { P_ATTACH, P_NOTIFY, FLOOR } from '../src/constants.ts';

/**
 * Uncertainties, radius ratios and the step in `d`, all in units of sigma.
 *
 * `R/sigma` spans 1 to 10. Below the floor at 2.15 auto-attach does not exist, but those
 * configurations are still *scored* — doc 02 §Resolving multiple candidates ranks picker
 * candidates by this same probability — so excluding them would hide the error exactly
 * where it is largest.
 */
export const GRID = {
  sigmas: [1, 2, 3, 5, 8, 12],
  ratiosR: [1, 1.5, FLOOR, 2.28, 3, 4, 6, 10],
  /** Step in `d`, as a fraction of sigma. */
  stepFraction: 1 / 40,
  /** Sweep `d` out to this multiple of `R`. */
  reach: 1.5,
} as const;

export interface SweepResult {
  positions: number;
  /** Largest |approx - exact| anywhere on the grid. */
  worstError: number;
  worstErrorAt: { d: number; R: number; sigma: number };
  /** Largest |approx - exact| restricted to agents where `mode` is `auto`. */
  worstErrorAuto: number;
  worstErrorAutoAt: { d: number; R: number; sigma: number };
  /** Fraction of positions where the two disagree about attaching, in [0, 1]. */
  attachDisagreement: number;
  /** Fraction of positions where the two disagree about the earcon, in [0, 1]. */
  notifyDisagreement: number;
}

export function sweep(): SweepResult {
  let positions = 0;
  let worstError = 0;
  let worstErrorAt = { d: 0, R: 0, sigma: 0 };
  let worstErrorAuto = 0;
  let worstErrorAutoAt = { d: 0, R: 0, sigma: 0 };
  let attachFlips = 0;
  let notifyFlips = 0;

  for (const sigma of GRID.sigmas) {
    for (const kR of GRID.ratiosR) {
      const R = kR * sigma;
      const isAuto = mode(R, sigma) === 'auto';
      const step = sigma * GRID.stepFraction;
      for (let d = 0; d <= R * GRID.reach; d += step) {
        const exact = containment(d, R, sigma);
        const approx = containmentTwoRegime(d, R, sigma);
        const err = Math.abs(approx - exact);

        if (err > worstError) {
          worstError = err;
          worstErrorAt = { d: d / sigma, R: kR, sigma };
        }
        if (isAuto && err > worstErrorAuto) {
          worstErrorAuto = err;
          worstErrorAutoAt = { d: d / sigma, R: kR, sigma };
        }
        if ((approx >= P_ATTACH) !== (exact >= P_ATTACH)) attachFlips++;
        if ((approx >= P_NOTIFY) !== (exact >= P_NOTIFY)) notifyFlips++;
        positions++;
      }
    }
  }

  return {
    positions,
    worstError,
    worstErrorAt,
    worstErrorAuto,
    worstErrorAutoAt,
    attachDisagreement: attachFlips / positions,
    notifyDisagreement: notifyFlips / positions,
  };
}
