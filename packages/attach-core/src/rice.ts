import { i0e } from './bessel.ts';

/**
 * The exact containment probability — the Rice / Marcum-Q integral.
 *
 * Doc 02 §Containment probability dismisses this as "too expensive per tick" and
 * substitutes two cheap regimes. **The measurement does not support that.** At
 * {@link N_TICK} intervals this costs 7.8 microseconds per call on an M-series Mac, so a
 * tick evaluating ten candidate agents spends 78 microseconds, once per second — a
 * 0.008% duty cycle, and still under a millisecond if a phone's JS engine is ten times
 * slower. The two-regime approximation it was traded for is wrong by 0.117 at the
 * feasibility floor, at the exact threshold the attach decision reads. See
 * `containment.ts` and `test/containment.test.ts` §the approximation.
 *
 * Position error in 2-D is isotropic Gaussian with per-axis standard deviation `sigma`,
 * so with `a = d/sigma` and `b = R/sigma` in units of sigma:
 *
 * ```
 * P = integral from 0 to b of  r * exp(-(r^2 + a^2)/2) * I0(a*r)  dr   =   1 - Q_1(a, b)
 * ```
 *
 * Evaluated as `r * exp(-(r-a)^2/2) * I0e(a*r)` for the overflow reason in `bessel.ts`.
 */

/**
 * Simpson intervals used on the tick path. Must be even.
 *
 * Measured worst-case error against a 40000-interval reference, across a grid spanning
 * `sigma` 0.25–15 m, `R/sigma` 0.5–1000 and `d/sigma` 0–8, with the cost of one call and
 * of a tick evaluating ten candidate agents:
 *
 * ```
 *  n      worst error    us/call    us per 10-agent tick
 *  128      8.4e-8         2.2              22
 *  256      5.3e-9         4.1              41
 *  512      3.3e-10        7.8              78     <- chosen
 *  1024     2.1e-11       15.0             150
 * ```
 *
 * 512 is chosen not because 3e-10 is needed — nothing here is sensitive past 1e-6 — but
 * because at 1 Hz the entire column is free. 78 microseconds per second is a 0.008% duty
 * cycle, and 0.08% if a phone's JS engine is ten times slower than the machine measured.
 * Paying 38 extra microseconds per second buys an error small enough that no test and no
 * threshold comparison ever has to reason about quadrature noise, which is worth more
 * than the microseconds.
 */
export const N_TICK = 512;

/**
 * Half-width of the integration window, in units of sigma.
 *
 * The integrand carries a factor `exp(-(r-a)^2/2)`, so effectively all of its mass lies
 * within a few sigma of `r = a`. Integrating the full `[0, b]` instead would be a
 * correctness bug, not just waste: for a large radius and a small sigma — `R = 100 m`,
 * `sigma = 1 m` gives `b = 100` — a fixed 128 intervals spreads `h = 0.78` across a peak
 * of width 1, and Simpson's rule cannot see a feature it only samples once. Windowing
 * makes the step size depend on the peak rather than on `R`, so accuracy stops varying
 * with the radius. Truncation at 8.5 sigma discards about 1e-16 of the mass.
 */
const WINDOW = 8.5;

/**
 * @param d     Distance from the position estimate to the agent centre, metres. `>= 0`.
 * @param R     Agent radius, metres. `> 0`.
 * @param sigma Per-axis position uncertainty, metres, one standard deviation. `>= 0`.
 * @param n     Simpson intervals; defaults to {@link N_TICK}. Rounded up to even.
 */
export function containmentExact(
  d: number,
  R: number,
  sigma: number,
  n: number = N_TICK,
): number {
  if (sigma === 0) return d <= R ? 1 : 0;

  const a = d / sigma;
  const b = R / sigma;

  // the whole peak sits beyond the radius: the user is far outside
  if (b <= a - WINDOW) return 0;
  // the radius encloses the whole peak: the user is deep inside
  if (b >= a + WINDOW) return 1;

  const lo = Math.max(0, a - WINDOW);
  const hi = b;
  if (hi <= lo) return 0;

  const steps = n % 2 === 0 ? n : n + 1;
  const h = (hi - lo) / steps;

  const f = (r: number) => {
    const dev = r - a;
    return r * Math.exp((-dev * dev) / 2) * i0e(a * r);
  };

  let sum = f(lo) + f(hi);
  for (let i = 1; i < steps; i++) {
    sum += (i % 2 ? 4 : 2) * f(lo + i * h);
  }
  const p = (h / 3) * sum;

  // quadrature can land a hair outside [0, 1] at the extremes
  return Math.min(1, Math.max(0, p));
}
