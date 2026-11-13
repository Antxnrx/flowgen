import { minRadiusFor, P_ACCURACY_ANDROID, toLocal, fromLocal, type LatLon } from '@flowgen/attach-core';
import type { AccuracyConvention, Scatter } from './types.ts';

/**
 * Doc 02 §Getting sigma, in two halves: the fallback, normalised at ingestion, and the
 * measurement that replaces it once there is scatter to measure.
 */

/**
 * The divisor that turns a platform accuracy radius into one sigma.
 *
 * `w3c` uses the stored tunable, `sigmaFallbackDiv` (2.45 by default) — doc 02 §Parameters
 * and the brief both name it, and it is the rounded 95% Rayleigh quantile. `android` is the
 * 68% quantile, 1.5096, computed rather than rounded because nothing stores it and nothing
 * has ever rounded it. `sigma` needs no conversion.
 */
export function accuracyDivisor(convention: AccuracyConvention, sigmaFallbackDiv: number): number {
  switch (convention) {
    case 'w3c':
      return sigmaFallbackDiv;
    case 'android':
      return minRadiusFor(P_ACCURACY_ANDROID, 1);
    case 'sigma':
      return 1;
  }
}

/** A platform accuracy radius, as one sigma. */
export function sigmaFromAccuracy(
  accuracyM: number,
  convention: AccuracyConvention,
  sigmaFallbackDiv: number,
): number {
  return accuracyM / accuracyDivisor(convention, sigmaFallbackDiv);
}

/** A stationary window containing just `p`. */
export function scatterStart(p: LatLon): Scatter {
  return { originLat: p.lat, originLon: p.lon, n: 1, meanX: 0, meanY: 0, m2: 0 };
}

/**
 * Add one fix to the window. Welford's update in 2-D: `m2` stays the sum of squared
 * distances from the running centroid, which is exactly doc 02's `ss`, without keeping the
 * fixes and without the cancellation `sum(x^2) - n * mean^2` suffers in degrees.
 */
export function scatterAdd(s: Scatter, p: LatLon): Scatter {
  const { x, y } = toLocal({ lat: s.originLat, lon: s.originLon }, p);
  const n = s.n + 1;
  const dx = x - s.meanX;
  const dy = y - s.meanY;
  const meanX = s.meanX + dx / n;
  const meanY = s.meanY + dy / n;
  const m2 = s.m2 + dx * (x - meanX) + dy * (y - meanY);
  return { ...s, n, meanX, meanY, m2 };
}

/** The window's centroid, in degrees. */
export function scatterMean(s: Scatter): LatLon {
  return fromLocal({ lat: s.originLat, lon: s.originLon }, { x: s.meanX, y: s.meanY });
}

/**
 * Doc 02's `sigmaFrom`, measured half: `sqrt(ss / n / 2)`. The `n` (not `n - 1`) form is
 * doc 02's and the survey's normative one; at the window sizes that matter the difference
 * is a few percent and `apps/survey` reports both.
 */
export function scatterSigma(s: Scatter): number {
  return Math.sqrt(s.m2 / s.n / 2);
}
