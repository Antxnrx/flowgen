import { fromLocal, SIGMA_FALLBACK_DIV, type LatLon } from '@flowgen/attach-core';
import { ingest, initial } from '../src/index.ts';
import type { Estimate, PipelineConfig, RawFix, Rejection } from '../src/index.ts';

/**
 * Synthetic tracks for the tests. Not the FG-17 generator — that is a sibling ticket — just
 * the same mulberry32 + Box-Muller the rest of the repo's statistical tests use, so a seed
 * here means what it means in `attach-state/test/reducer.test.ts`.
 */

/** Bengaluru, where M0's survey happens. Any point works; this one is not the equator. */
export const ORIGIN: LatLon = { lat: 12.9716, lon: 77.5946 };

/** Deterministic standard normal draws. */
export function noise(seed: number): () => number {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return () => {
    const r = Math.sqrt(-2 * Math.log(1 - u()));
    return r * Math.cos(2 * Math.PI * u());
  };
}

/** A W3C fix at local `(x, y)` metres from {@link ORIGIN}, whose accuracy normalises to `sigma`. */
export function fixAt(
  t: number,
  x: number,
  y: number,
  sigma: number,
  over: Partial<RawFix> = {},
): RawFix {
  return {
    t,
    ...fromLocal(ORIGIN, { x, y }),
    accuracyM: sigma * SIGMA_FALLBACK_DIV,
    accuracyConvention: 'w3c',
    speedMps: 0,
    stepsSincePrev: 0,
    ...over,
  };
}

/** Run fixes through the pipeline; keep every estimate and every rejection. */
export function replay(fixes: RawFix[], config?: PipelineConfig) {
  let state = initial();
  const estimates: Estimate[] = [];
  const rejected: Rejection[] = [];
  for (const f of fixes) {
    const r = config ? ingest(state, f, config) : ingest(state, f);
    state = r.state;
    if (r.estimate) estimates.push(r.estimate);
    else rejected.push(r.rejected);
  }
  return { state, estimates, rejected };
}
