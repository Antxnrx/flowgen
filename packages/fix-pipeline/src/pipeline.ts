import {
  distanceM,
  N_SCATTER_MIN,
  P_FIX_NOISE,
  SIGMA_FALLBACK_DIV,
  T_STILL,
  V_FIX_MAX,
  V_STEPLESS_MAX,
  type LatLon,
} from '@flowgen/attach-core';
import { plausible } from './g0.ts';
import { scatterAdd, scatterMean, scatterSigma, scatterStart, sigmaFromAccuracy } from './sigma.ts';
import type {
  AgentTick,
  Anchor,
  Estimate,
  IngestResult,
  PipelineConfig,
  PipelineState,
  RawFix,
  StillState,
} from './types.ts';

/**
 * Doc 02 G6's first two boxes — "fix plausible?" and "steps in last 3 s?" — as a pure
 * function. `ingest(state, fix, config) -> { state, estimate | rejected }`.
 *
 * ## Motive
 *
 * FG-16 measured what `attach-state` can do with raw fixes in front of it: a user standing
 * 3 m inside an 8 m agent at sigma = 2 m produces 166 transitions over eight 20-minute
 * tracks. Never a detach — G5's step floor holds — but the audio thins and recovers 166
 * times, and G4 is right to notice, because the position really did move. The fix is to stop
 * the position moving when the user did not. That is G1, and it lives here.
 *
 * ## Same shape as `attach-state`, on purpose
 *
 * No clock, no database, no platform API. Time is `fix.t`, thresholds are an argument, and
 * the state is plain JSON. The simulator, the web harness and the phone share this one
 * implementation, and a recorded track replays through it bit-identically (FG-20).
 *
 * It is **per user**, and never sees an agent. Where the user is does not depend on which
 * agent is asking; {@link tickFor} projects one estimate onto each candidate afterwards.
 *
 * ## Order, per doc 02 G6
 *
 * 1. Normalise the platform accuracy to one sigma, recording the convention.
 * 2. Advance the step clock. Steps come from the pedometer, not the GPS, so they count even
 *    on a fix G0 is about to discard — and are carried to the next estimate, or G5 would
 *    lose the steps that walked the user out through a burst of spikes.
 * 3. **G0.** Discard a fix implying impossible motion. See `g0.ts` for the correction.
 * 4. **G1.** No steps for `tStillMs`: the position is the mean of every fix since the steps
 *    stopped, and sigma is measured from their scatter once there are `nScatterMin`.
 *    Otherwise the position is the fix, and sigma is its normalised accuracy.
 */

/** `attach-core`'s constants, as the config every caller should pass unless testing. */
export const DEFAULT_CONFIG: PipelineConfig = {
  sigmaFallbackDiv: SIGMA_FALLBACK_DIV,
  vFixMaxMps: V_FIX_MAX,
  vSteplessMaxMps: V_STEPLESS_MAX,
  pFixNoise: P_FIX_NOISE,
  tStillMs: T_STILL,
  nScatterMin: N_SCATTER_MIN,
};

/** The state a user's pipeline starts in: nothing seen, nothing known. */
export function initial(): PipelineState {
  return {
    t: null,
    anchor: null,
    stepsPending: 0,
    stepsPendingKnown: true,
    quietSince: null,
    scatter: null,
  };
}

/**
 * Advance one user's pipeline by one raw fix.
 *
 * Returns either an {@link Estimate} or the G0 {@link Rejection} that replaced it. A
 * rejection is ordinary output, not an error — spikes are what G0 is for, and a trace
 * should show them.
 */
export function ingest(
  prev: PipelineState,
  fix: RawFix,
  config: PipelineConfig = DEFAULT_CONFIG,
): IngestResult {
  assertFix(prev, fix);

  // 1. One sigma, whatever the platform meant.
  const fixSigma = sigmaFromAccuracy(fix.accuracyM, fix.accuracyConvention, config.sigmaFallbackDiv);
  const here: Anchor = { t: fix.t, lat: fix.lat, lon: fix.lon, sigmaM: fixSigma };

  // 2. Steps since the last accepted fix, and the G1 clock.
  const stepsKnown = prev.stepsPendingKnown && fix.stepsSincePrev !== null;
  const steps = prev.stepsPending + (fix.stepsSincePrev ?? 0);

  // `null` means unknown and `> 0` means walking; neither is evidence of standing still, so
  // both stop the clock and discard the window. A zero starts the clock if it is not already
  // running — at *this* fix, not the previous one, which costs one interval of latency and
  // claims nothing about time the pipeline did not observe.
  const quietSince =
    fix.stepsSincePrev === null || fix.stepsSincePrev > 0 ? null : (prev.quietSince ?? fix.t);
  const carried = quietSince === null ? null : prev.scatter;

  // 3. G0.
  const g0 = plausible(here, prev.anchor, stepsKnown ? steps : null, config);
  if (!g0.ok) {
    return {
      state: {
        ...prev,
        t: fix.t,
        stepsPending: steps,
        stepsPendingKnown: stepsKnown,
        quietSince,
        scatter: carried,
      },
      estimate: null,
      rejected: {
        gate: 'G0',
        // `ok === false` always carries a reason; the fallback only satisfies the type
        reason: g0.reason ?? 'impossible',
        t: fix.t,
        distM: g0.distM,
        allowanceM: g0.allowanceM,
        vMps: g0.vMps,
      },
    };
  }

  // 4. G1.
  const scatter = quietSince === null ? null : carried ? scatterAdd(carried, here) : scatterStart(here);
  const frozen = scatter !== null && quietSince !== null && fix.t - quietSince >= config.tStillMs;

  const still: StillState =
    fix.stepsSincePrev === null ? 'unknown' : quietSince === null ? 'moving' : frozen ? 'frozen' : 'settling';

  const at = frozen ? scatterMean(scatter) : here;
  const measured = frozen && scatter.n >= config.nScatterMin;

  const estimate: Estimate = {
    t: fix.t,
    lat: at.lat,
    lon: at.lon,
    sigmaM: measured ? scatterSigma(scatter) : fixSigma,
    sigmaSource: measured ? 'scatter' : 'fallback',
    accuracyConvention: fix.accuracyConvention,
    nScatter: measured ? scatter.n : 0,
    still,
    speedMps: fix.speedMps,
    stepsSincePrev: steps,
    stepsKnown,
  };

  return {
    state: {
      t: fix.t,
      anchor: here,
      stepsPending: 0,
      stepsPendingKnown: true,
      quietSince,
      scatter,
    },
    estimate,
    rejected: null,
  };
}

/**
 * One estimate, as `attach-state`'s `Tick` against one agent. The only place an agent
 * enters, and it enters as a point: distance is measured in the agent's own tangent plane.
 */
export function tickFor(e: Estimate, agent: LatLon): AgentTick {
  return {
    t: e.t,
    d: distanceM(agent, e),
    sigma: e.sigmaM,
    speed: e.speedMps,
    stepsSincePrev: e.stepsSincePrev,
  };
}

/**
 * Reject a fix the pipeline cannot reason about, rather than producing a plausible
 * position from it. The same line `attach-core` and `attach-state` take: a malformed fix
 * means something upstream is corrupt, and phase 1 exists to find that while it is cheap.
 */
function assertFix(prev: PipelineState, fix: RawFix): void {
  if (!Number.isFinite(fix.t)) throw new RangeError(`ingest: t must be finite, got ${fix.t}`);
  if (prev.t !== null && fix.t < prev.t) {
    throw new RangeError(
      `ingest: t went backwards — fix at ${fix.t}, previous at ${prev.t}. ` +
        'RawFix.t must come from a monotonic source.',
    );
  }
  if (!(fix.lat >= -90 && fix.lat <= 90)) throw new RangeError(`ingest: lat out of range, got ${fix.lat}`);
  if (!(fix.lon >= -180 && fix.lon <= 180)) throw new RangeError(`ingest: lon out of range, got ${fix.lon}`);
  if (!Number.isFinite(fix.accuracyM) || fix.accuracyM < 0) {
    throw new RangeError(`ingest: accuracyM must be finite and >= 0, got ${fix.accuracyM}`);
  }
  if (!['w3c', 'android', 'sigma'].includes(fix.accuracyConvention)) {
    throw new RangeError(`ingest: unknown accuracyConvention ${String(fix.accuracyConvention)}`);
  }
  if (fix.speedMps !== null && (!Number.isFinite(fix.speedMps) || fix.speedMps < 0)) {
    throw new RangeError(`ingest: speedMps must be null or finite and >= 0, got ${fix.speedMps}`);
  }
  if (
    fix.stepsSincePrev !== null &&
    (!Number.isInteger(fix.stepsSincePrev) || fix.stepsSincePrev < 0)
  ) {
    throw new RangeError(`ingest: stepsSincePrev must be null or an integer >= 0, got ${fix.stepsSincePrev}`);
  }
}
