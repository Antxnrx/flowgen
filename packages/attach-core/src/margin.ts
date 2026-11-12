import { containment } from './containment.ts';
import { Z90, EXIT_RATIO } from './constants.ts';

/**
 * Doc 02's **superseded** distance gates, kept so the deviation stays measured.
 *
 * Doc 02 §Parameters listed two attach criteria on adjacent rows:
 *
 * | Attach threshold | `P >= 0.90` | "The decision is a confidence test, not a distance test" |
 * | Attach distance  | `d <= R - 1.28 sigma` | "90% confidence, far-field form" |
 *
 * The second row is a distance test. They are not the same gate, and the second is
 * uniformly looser than the first — see {@link withinAttachMargin}.
 *
 * Same shape as {@link containmentTwoRegime}: the superseded specification is kept,
 * exported and tested so the error is a number this repository can print, rather than a
 * claim in a commit message. **Neither function belongs on the tick path.**
 */

/**
 * Doc 02's far-field attach gate: `d <= R - Z90 * sigma`. **Comparison only.**
 *
 * It is a 1-D normal margin — it treats the bubble boundary as a straight line `R - d`
 * away and asks for 90% of a one-dimensional error budget. The true test is 2-D and the
 * boundary is curved, so the margin form systematically over-reaches.
 *
 * Measured against `containment >= 0.90`, it is looser at **every** `R/sigma`, and worst
 * exactly where it matters most:
 *
 * | `R/sigma` | margin attaches out to | 0.90 holds to | true P at the margin edge |
 * | --- | --- | --- | --- |
 * | 2.15 (the gate)   | 0.870 sigma  | 0.087 sigma  | **0.812** |
 * | 2.61 (the target) | 1.330 sigma  | 1.010 sigma  | **0.842** |
 * | 10                | 8.720 sigma  | 8.665 sigma  | 0.890 |
 * | 100               | 98.720 sigma | 98.713 sigma | 0.899 |
 *
 * It converges on 0.90 as `R/sigma -> infinity` — which is the definition of a far-field
 * approximation and the reason it looked right when it was written. Phase 1 does not live
 * in the far field: at the feasibility floor the gate attaches while 81% confident and
 * reporting 90%. That is the same defect class as {@link containmentTwoRegime}, in the
 * same direction (reads high, attaches early), on the other half of the same decision.
 *
 * It never actually reaches 0.90, even in the limit, because {@link Z90} rounds down.
 */
export function withinAttachMargin(d: number, R: number, sigma: number): boolean {
  return d <= R - Z90 * sigma;
}

/**
 * Doc 02's far-field break gate: `d >= EXIT_RATIO * R + Z90 * sigma`. **Comparison only.**
 *
 * This one is not wrong, and the distinction matters. Replaced for coherence rather than
 * for error: at `1.6 R` the boundary really is locally flat relative to `sigma`, which is
 * the regime the far-field form was derived for, so it lands within a few centimetres of
 * the principled gate:
 *
 * | `R/sigma` | this gate breaks at | `P(inside 1.6R) <= 0.10` breaks at |
 * | --- | --- | --- |
 * | 2.15 | 4.720 sigma  | 4.595 sigma  |
 * | 2.61 | 5.456 sigma  | 5.351 sigma  |
 * | 10   | 17.280 sigma | 17.251 sigma |
 *
 * What it lacks is a *meaning*. Doc 02 and FG-16 both describe detachment as "a separate,
 * lower threshold", implying a confidence. Read as one, this gate is not a threshold at
 * all: the containment at its boundary is 3.2e-3 at `R = 2.15 sigma` and 1.3e-13 at
 * `R = 10 sigma` — ten orders of magnitude of drift in the thing it is supposed to hold
 * fixed. It agrees with the right answer by arithmetic coincidence, not by construction,
 * and nothing would have told us when it stopped.
 */
export function beyondBreakMargin(d: number, R: number, sigma: number): boolean {
  return d >= EXIT_RATIO * R + Z90 * sigma;
}

/**
 * Largest `d` at which `containment(d, R, sigma) >= p`, in metres. Bisection.
 *
 * The inverse of {@link containment} in `d`, which is what every "how far out does this
 * hold" question in docs 02 and 06 is really asking — the attach edge, the earcon edge,
 * the detach edge. {@link radiusToHold} is the same inversion in `R`; there is no closed
 * form for either.
 *
 * Returns 0 when `p` is unreachable even at the centre, which is the honest answer and
 * exactly what happens to an agent sized at {@link FLOOR}: `reachOf(0.90, 2.15s, s)` is
 * `0.087 s`, and for anything smaller it is 0.
 *
 * @param p     Containment to hold, in `(0, 1)`.
 * @param R     Agent radius, metres. `> 0`.
 * @param sigma Position uncertainty, metres. `>= 0`.
 */
export function reachOf(p: number, R: number, sigma: number): number {
  if (!(p > 0 && p < 1)) throw new RangeError(`reachOf: p must be in (0, 1), got ${p}`);
  if (!Number.isFinite(R) || R <= 0) throw new RangeError(`reachOf: R must be finite and > 0, got ${R}`);
  if (!Number.isFinite(sigma) || sigma < 0) {
    throw new RangeError(`reachOf: sigma must be finite and >= 0, got ${sigma}`);
  }
  // With no uncertainty containment is a step function: 1 inside, 0 outside. Every p in
  // (0, 1) is held right up to the boundary and nowhere beyond it.
  if (sigma === 0) return R;

  // containment is monotonically decreasing in d, so this brackets. 10 sigma past the
  // radius is already below 1e-20 containment for any p this function accepts.
  let lo = 0;
  let hi = R + 10 * sigma;
  if (containment(lo, R, sigma) < p) return 0;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (containment(mid, R, sigma) >= p) lo = mid;
    else hi = mid;
  }
  return lo;
}
