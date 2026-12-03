/**
 * The shapes the fix pipeline moves between. Plain data, JSON-round-trippable, no methods —
 * the same discipline as `attach-state`, for the same reason: phase 2 restores this from
 * storage, and the simulator, the web harness and the phone all run the same reducer.
 */

/**
 * What a platform's accuracy number means. **Recorded on every fix**, because the same
 * field name means two things about 1.62x apart (FG-15 §The trap to avoid).
 *
 * - `w3c` — Geolocation API `coords.accuracy`: a 95% confidence radius.
 * - `android` — `Location.getAccuracy()`: a 68% confidence radius (its docs call it "one
 *   sigma"; as a 2-D circle it is 1.51 sigma).
 * - `sigma` — already one standard deviation: synthetic tracks, surveyed points.
 */
export type AccuracyConvention = 'w3c' | 'android' | 'sigma';

/**
 * One raw position reading, as the platform (or `fix` row, or synthetic generator) gives it.
 *
 * Mirrors `db/001_phase1.up.sql`'s `fix` table, plus the two things that table cannot yet
 * say — see the package README §What the `fix` table cannot carry.
 */
export interface RawFix {
  /** Milliseconds, monotonic. Only differences are used, so any epoch works. */
  t: number;
  lat: number;
  lon: number;
  /** The platform's accuracy radius, metres, in whatever convention {@link accuracyConvention} says. */
  accuracyM: number;
  accuracyConvention: AccuracyConvention;
  /** Metres per second, or `null` when the platform does not supply it. Passed through. */
  speedMps: number | null;
  /**
   * Steps counted since the previous fix, or **`null` when there is no step source**.
   *
   * `null` and `0` are opposite claims. `0` says the user stood still; `null` says nobody
   * knows. G1 freezes on the first and must not on the second.
   */
  stepsSincePrev: number | null;
}

/**
 * Doc 02 G1's view of the user. One per accepted fix, recorded on the estimate so a trace
 * shows *why* the position did or did not move.
 *
 * - `moving` — steps were counted within the last `tStillMs`.
 * - `settling` — no steps for less than `tStillMs`; the position still follows the fix.
 * - `frozen` — no steps for at least `tStillMs`; the position is the stationary mean.
 * - `unknown` — no step count on this fix. G1 cannot be evaluated, so it is not applied.
 */
export type StillState = 'moving' | 'settling' | 'frozen' | 'unknown';

/** Where the sigma on an estimate came from. Doc 02 §Getting sigma. */
export type SigmaSource = 'scatter' | 'fallback';

/**
 * The pipeline's output: where the user is, how well that is known, and why.
 *
 * Per **user**, not per agent. {@link tickFor} turns it into `attach-state`'s `Tick` against
 * one agent; the pipeline itself never sees an agent.
 */
export interface Estimate {
  t: number;
  lat: number;
  lon: number;
  /** One standard deviation of a single fix, metres. See README §Why sigma is not shrunk. */
  sigmaM: number;
  sigmaSource: SigmaSource;
  /** The convention of *this* fix's accuracy, kept so a fallback sigma can be re-derived. */
  accuracyConvention: AccuracyConvention;
  /** Fixes the scatter sigma was measured from; 0 when there is no stationary window. */
  nScatter: number;
  still: StillState;
  speedMps: number | null;
  /**
   * Steps since the previous **estimate** — including steps reported on fixes G0 discarded
   * in between, which the pedometer counted whether or not the GPS was lying. A lower bound
   * when {@link stepsKnown} is false.
   */
  stepsSincePrev: number;
  /** False when any fix since the previous estimate had no step count. */
  stepsKnown: boolean;
}

/** Why G0 discarded a fix. Returned rather than thrown: a spike is data, not a bug. */
export interface Rejection {
  gate: 'G0';
  /** `impossible`: faster than `vFixMaxMps`. `stepless`: faster than `vSteplessMaxMps` with zero steps. */
  reason: 'impossible' | 'stepless';
  t: number;
  /** Distance from the last accepted fix, metres. */
  distM: number;
  /** How much of that distance noise alone could explain, metres. */
  allowanceM: number;
  /** `(distM - allowanceM) / dt`, the motion G0 judged. */
  vMps: number;
}

/** The last fix G0 accepted, which the next one is judged against. */
export interface Anchor {
  t: number;
  lat: number;
  lon: number;
  /** That fix's own normalised sigma — G0 judges a pair of fixes by their own accuracies. */
  sigmaM: number;
}

/**
 * Running moments of the current stationary window, in a frame centred on its first fix.
 * Welford's update, so the state is constant-size however long the user stands there.
 */
export interface Scatter {
  originLat: number;
  originLon: number;
  n: number;
  meanX: number;
  meanY: number;
  /** Sum over both axes of squared distance from the running mean. Doc 02's `ss`. */
  m2: number;
}

/** Everything the pipeline remembers between fixes, for one user. */
export interface PipelineState {
  /** `t` of the last fix ingested, accepted or not. Guards against a clock stepping back. */
  t: number | null;
  /** The last accepted fix, or `null` before the first. */
  anchor: Anchor | null;
  /** Steps reported since {@link anchor}, across any fixes G0 discarded since. */
  stepsPending: number;
  stepsPendingKnown: boolean;
  /**
   * `t` from which no steps have been counted, or `null` when the step count is unknown or
   * steps were reported on the latest fix.
   */
  quietSince: number | null;
  /** The stationary window's moments, or `null` when the user is not known to be still. */
  scatter: Scatter | null;
}

/**
 * The thresholds G0 and G1 read. Defaults are `attach-core`'s constants; see
 * `DEFAULT_CONFIG`. Passed rather than imported for the same reason as `attach-state`'s
 * `Tunables` — a test, or a phase-2 calibration, has to be able to move them.
 */
export interface PipelineConfig {
  /** W3C accuracy divisor. `agent_bubble.sigma_fallback_div`'s default — see README. */
  sigmaFallbackDiv: number;
  vFixMaxMps: number;
  vSteplessMaxMps: number;
  pFixNoise: number;
  tStillMs: number;
  nScatterMin: number;
}

/** One step of the reducer: the next state, and either an estimate or the reason there is none. */
export type IngestResult =
  | { state: PipelineState; estimate: Estimate; rejected: null }
  | { state: PipelineState; estimate: null; rejected: Rejection };

/**
 * `attach-state`'s `Tick`, field for field. Declared here rather than imported so this
 * package depends on `attach-core` alone; `attach-state/test/reducer.test.ts` passes
 * {@link tickFor}'s output straight into `step`, so `tsc` fails if the two ever diverge.
 */
export interface AgentTick {
  t: number;
  d: number;
  sigma: number;
  speed: number | null;
  stepsSincePrev: number;
}
