import { distanceM, minRadiusFor, V_FIX_MAX, V_STEPLESS_MAX } from '@flowgen/attach-core';
import type { Anchor, PipelineConfig } from './types.ts';

/**
 * Doc 02 G0 — reject fixes implying motion the body cannot produce.
 *
 * ## The correction
 *
 * Doc 02's `plausible` reads `v = distance / dt` and rejects `v > 10`, or `v > 3` with zero
 * steps. That treats every metre between two fixes as a metre walked. It is not: two fixes
 * of a user who has not moved sit `Rayleigh(sqrt(sigma_a^2 + sigma_b^2))` apart, which at
 * sigma = 2 m and 1 Hz exceeds 3 m — "3 m/s" — more often than not.
 *
 * The damage is worse than the rejection rate. G0 discards the fixes that landed *far*
 * from the previous one and keeps the ones that landed close, so the survivors are a
 * truncated sample and `sigmaFrom` measures them low. Low sigma means every containment is
 * overconfident — the one direction this project has twice already caught a gate erring
 * in (FG-15, FG-16).
 *
 * So the motion G0 judges is the distance **left over** after the noise allowance:
 * `minRadiusFor(pFixNoise, sigma_pair)`, the distance a stationary pair exceeds with
 * probability `1 - pFixNoise`. The thresholds are doc 02's, unchanged; only what they are
 * compared against is.
 *
 * `plausibleAsWritten` keeps doc 02's form, exported and tested, so the deviation stays
 * measured rather than asserted — the pattern `containmentTwoRegime` set. It must not be
 * used on the fix path.
 */

/** What G0 concluded about one fix, with the numbers it concluded it from. */
export interface G0Verdict {
  ok: boolean;
  reason: 'impossible' | 'stepless' | null;
  distM: number;
  allowanceM: number;
  vMps: number;
}

/**
 * @param fix       The candidate, with its own normalised sigma.
 * @param prev      The last accepted fix, or `null` before the first — which is accepted.
 * @param steps     Steps since `prev`, or `null` if any interval since had no count. A null
 *                  disables the stepless rule: no pedometer is not evidence of stillness.
 * @param config    The three G0 thresholds; `DEFAULT_CONFIG` carries attach-core's.
 */
export function plausible(
  fix: Anchor,
  prev: Anchor | null,
  steps: number | null,
  config: Pick<PipelineConfig, 'vFixMaxMps' | 'vSteplessMaxMps' | 'pFixNoise'>,
): G0Verdict {
  const { vFixMaxMps, vSteplessMaxMps, pFixNoise } = config;
  if (!prev) return { ok: true, reason: null, distM: 0, allowanceM: 0, vMps: 0 };
  const distM = distanceM(prev, fix);
  const allowanceM = minRadiusFor(pFixNoise, Math.hypot(fix.sigmaM, prev.sigmaM));
  // The same 1 ms floor as doc 02's sketch: two fixes stamped together are compared as if a
  // millisecond apart, so a duplicate is fine and a simultaneous jump is impossible.
  const dt = Math.max((fix.t - prev.t) / 1000, 0.001);
  const vMps = Math.max(0, distM - allowanceM) / dt;

  if (vMps > vFixMaxMps) return { ok: false, reason: 'impossible', distM, allowanceM, vMps };
  if (steps === 0 && vMps > vSteplessMaxMps) {
    return { ok: false, reason: 'stepless', distM, allowanceM, vMps };
  }
  return { ok: true, reason: null, distM, allowanceM, vMps };
}

/**
 * Doc 02 §Reference implementation `plausible`, verbatim in behaviour. **Measurement only.**
 * See the module comment for what it costs; `test/g0.test.ts` measures it.
 */
export function plausibleAsWritten(
  fix: Anchor,
  prev: Anchor | null,
  stepsSince: number,
): boolean {
  if (!prev) return true;
  const v = distanceM(prev, fix) / Math.max((fix.t - prev.t) / 1000, 0.001);
  if (v > V_FIX_MAX) return false;
  return !(v > V_STEPLESS_MAX && stepsSince === 0);
}
