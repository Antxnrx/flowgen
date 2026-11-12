import { phi } from './normal.ts';
import { containmentExact } from './rice.ts';
import { FLOOR, SIGMA_MAX_M, SIGMA_FALLBACK_DIV } from './constants.ts';

export type Mode = 'auto' | 'picker' | 'unavailable';

/**
 * Probability that the user's true position lies inside an agent's radius.
 *
 * This is the single positioning primitive. The attach test and the earcon test are the
 * same call at two thresholds — `P_ATTACH = 0.90` and `P_NOTIFY = 0.35` — which is why
 * the earcon lands in the `pulling` band by construction rather than by tuning.
 *
 * The reframing that made the bubble specifiable: **the bubble is the position
 * uncertainty.** Attachment is a confidence test, not a distance test.
 *
 * @param d     Distance from the position estimate to the agent centre, metres. `>= 0`.
 * @param R     Agent radius, metres. `> 0`.
 * @param sigma Position uncertainty, metres, one standard deviation. `>= 0`.
 *              **Not `coords.accuracy`** — see {@link SIGMA_FALLBACK_DIV}.
 * @returns Probability in `[0, 1]`.
 *
 * ## Deviation from doc 02
 *
 * Doc 02 §Containment probability specifies a two-regime closed form and this function
 * does not use it. {@link containmentTwoRegime} below is that specification, kept and
 * tested so the difference stays measurable. The deviation is deliberate and measured,
 * and it needs writing back into doc 02 — **until then doc 02 is stale here.**
 *
 * Doc 02's reasoning was that the exact integral is "too expensive per tick". Measured,
 * it costs 7.8 microseconds, so a tick evaluating ten candidate agents spends 78
 * microseconds, once per second — a 0.008% duty cycle. The premise was wrong by roughly
 * four orders of magnitude.
 *
 * What the approximation cost in exchange:
 *
 * - **0.117 of probability at the feasibility floor.** At `R = 2.15 sigma, d = sigma` it
 *   reports 0.901 where the truth is 0.784. It is the *attach threshold* that reads this
 *   number, so auto-attach would have fired believing it had 90% confidence while
 *   holding 78%.
 * - **Non-monotonicity.** Below `R = 1.6352 sigma` the approximation increases with
 *   distance across the `d = sigma` seam. Doc 02 §Resolving multiple candidates ranks
 *   candidates by this probability, and a score that rises as you walk away mis-ranks
 *   them.
 * - **A discontinuity at `d = sigma`** of up to 0.026 near the floor, which a state
 *   machine with hysteresis thresholds should not have to reason about.
 *
 * The exact form is monotonic in all three arguments, continuous, and has no seam. Those
 * are properties `attach-state` (FG-16) can rely on; the approximation offered none.
 */
export function containment(d: number, R: number, sigma: number): number {
  assertArgs(d, R, sigma);
  return containmentExact(d, R, sigma);
}

/**
 * Doc 02 §Containment probability, exactly as specified — kept for comparison only.
 *
 * ```
 * d <= sigma   near the centre:             P ~ 1 - exp(-R^2 / (2 sigma^2))
 * d >  sigma   boundary looks locally flat: P ~ Phi((R - d) / sigma)
 * ```
 *
 * **Do not use this on the tick path.** It exists so `containment.test.ts` can keep
 * measuring the error rather than asserting it once in a comment, and so that if the
 * exact integral is ever judged too slow on a real device the fallback is already
 * written, tested, and carries its own error bars. See {@link containment} for what it
 * gets wrong and by how much.
 *
 * The near-centre form is independent of `d`, which is the root of the problem: it
 * extends the value *at* the centre across the whole disc `d <= sigma`, while the true
 * probability is already falling.
 */
export function containmentTwoRegime(d: number, R: number, sigma: number): number {
  assertArgs(d, R, sigma);
  if (sigma === 0) return d <= R ? 1 : 0;
  return d <= sigma
    ? 1 - Math.exp(-(R * R) / (2 * sigma * sigma)) // near centre, Rayleigh
    : phi((R - d) / sigma); // far field, locally flat
}

/**
 * Throw rather than return a plausible number. A bad argument here means a corrupt fix
 * or a bad agent record upstream, and phase 1 exists to find those. A silent NaN would
 * propagate into `attach_event` rows and be discovered in phase 3.
 */
function assertArgs(d: number, R: number, sigma: number): void {
  if (!Number.isFinite(d) || d < 0) {
    throw new RangeError(`containment: d must be finite and >= 0, got ${d}`);
  }
  if (!Number.isFinite(R) || R <= 0) {
    throw new RangeError(`containment: R must be finite and > 0, got ${R}`);
  }
  if (!Number.isFinite(sigma) || sigma < 0) {
    throw new RangeError(`containment: sigma must be finite and >= 0, got ${sigma}`);
  }
}

/**
 * Which of doc 02's three modes an agent is in, at the current uncertainty.
 *
 * The feasibility floor, applied. This decides whether auto-attach exists at all for
 * this agent right now — and M0's sigma scatter gate is the measurement that decides how
 * often it returns `'auto'` in the field. If sigma in ordinary places exceeds
 * `R / FLOOR`, v1 becomes picker-first; doc 09 §What each gate kills calls that
 * survivable and diminished.
 *
 * Note that `FLOOR` is a *centre* criterion — it asks whether 90% is reachable standing
 * exactly on the agent. It does not promise 90% anywhere else in the bubble, and with
 * the exact probability the usable region at the floor is small. See
 * `floor.test.ts` §what the floor actually buys.
 *
 * `floorRatio` and `sigmaMaxM` default to the constants but are **parameters**, because
 * both are `agent_bubble` columns and `constants.ts` is explicit that anything reading
 * them should read them per agent. This was the one function in the package that imported
 * the defaults into a decision instead of a default — found while wiring `attach-state`,
 * which cannot call it otherwise without silently ignoring the table.
 */
export function mode(
  R: number,
  sigma: number,
  floorRatio: number = FLOOR,
  sigmaMaxM: number = SIGMA_MAX_M,
): Mode {
  if (!Number.isFinite(R) || R <= 0) {
    throw new RangeError(`mode: R must be finite and > 0, got ${R}`);
  }
  if (!Number.isFinite(sigma) || sigma < 0) {
    throw new RangeError(`mode: sigma must be finite and >= 0, got ${sigma}`);
  }
  if (!Number.isFinite(floorRatio) || floorRatio <= 0) {
    throw new RangeError(`mode: floorRatio must be finite and > 0, got ${floorRatio}`);
  }
  if (!Number.isFinite(sigmaMaxM) || sigmaMaxM <= 0) {
    throw new RangeError(`mode: sigmaMaxM must be finite and > 0, got ${sigmaMaxM}`);
  }
  if (sigma > sigmaMaxM) return 'unavailable';
  return R >= floorRatio * sigma ? 'auto' : 'picker';
}

/**
 * The smallest radius that reaches `p` containment **at the centre**, given `sigma`.
 *
 * Inverts the Rayleigh form, which is exact at `d = 0`. Doc 02 states this as the single
 * number 2.15 for `p = 0.90`; this is where that number comes from, so `floor.test.ts`
 * can assert the constant instead of restating it. Also what M5 needs to choose a real
 * `R` for a real anchor once its sigma is surveyed.
 */
export function minRadiusFor(p: number, sigma: number): number {
  if (!(p >= 0 && p < 1)) {
    throw new RangeError(`minRadiusFor: p must be in [0, 1), got ${p}`);
  }
  if (!Number.isFinite(sigma) || sigma < 0) {
    throw new RangeError(`minRadiusFor: sigma must be finite and >= 0, got ${sigma}`);
  }
  // `-2 * Math.log(1)` is `-0`, and `Math.sqrt(-0)` is `-0`, so p = 0 would hand back a
  // negative zero radius. It compares equal to 0 and so slips past most checks, but it
  // fails `R > 0` in `assertArgs` and would serialise into a `numeric` column as `-0`.
  if (p === 0) return 0;
  return sigma * Math.sqrt(-2 * Math.log(1 - p));
}

/**
 * The smallest radius holding `p` containment all the way out to `d = reach * sigma`.
 *
 * {@link minRadiusFor} is the special case `reach = 0`, and this is the one an author
 * actually wants: "how big must this agent be so a user standing anywhere plausible gets
 * `p` confidence", rather than "...standing on the exact anchor". `R_TARGET` is this at
 * `p = 0.90, reach = 1`, rounded up.
 *
 * Bisection on {@link containment}, which is monotonic in `R` — so the bracket is sound
 * and 60 halvings put the answer well inside floating-point noise. There is no closed
 * form; the Marcum-Q is not invertible in `b` in elementary terms.
 *
 * @param p     Containment to hold, in `[0, 1)`.
 * @param reach How far out to hold it, in multiples of sigma. `>= 0`.
 * @param sigma Position uncertainty, metres. `>= 0`.
 * @returns Radius in metres.
 */
export function radiusToHold(p: number, reach: number, sigma: number): number {
  if (!(p >= 0 && p < 1)) {
    throw new RangeError(`radiusToHold: p must be in [0, 1), got ${p}`);
  }
  if (!Number.isFinite(reach) || reach < 0) {
    throw new RangeError(`radiusToHold: reach must be finite and >= 0, got ${reach}`);
  }
  if (!Number.isFinite(sigma) || sigma < 0) {
    throw new RangeError(`radiusToHold: sigma must be finite and >= 0, got ${sigma}`);
  }
  // With perfect knowledge the reach is `reach * 0` metres, so any positive radius already
  // contains the user and the infimum is 0 — the same answer `minRadiusFor(p, 0)` gives.
  if (sigma === 0 || p === 0) return 0;

  // Lower bound: holding `p` out to `reach` cannot need less than holding it at the
  // centre. Upper bound: `reach` plus the radius that holds `p` against a *worst case*
  // offset, which brackets it for every `p < 1` this function accepts.
  let lo = minRadiusFor(p, 1);
  let hi = reach + minRadiusFor(p, 1) + 10;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (containment(reach, mid, 1) < p) lo = mid;
    else hi = mid;
  }
  return sigma * hi;
}
