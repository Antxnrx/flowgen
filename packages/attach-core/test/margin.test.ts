import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containment } from '../src/containment.ts';
import { withinAttachMargin, beyondBreakMargin, reachOf } from '../src/margin.ts';
import { P_ATTACH, P_DETACH, P_NOTIFY, Z90, FLOOR, R_TARGET, EXIT_RATIO } from '../src/constants.ts';

/**
 * Doc 02 specified attachment twice — `P >= 0.90` and `d <= R - 1.28 sigma` — on adjacent
 * rows of the same table, one of them captioned "not a distance test". This file measures
 * the disagreement so the correction is a number rather than an argument, and so the old
 * form cannot quietly come back.
 *
 * Same job `containment.test.ts` does for `containmentTwoRegime`, on the other half of the
 * decision.
 */

/** `R/sigma` values spanning the floor to the far field. */
const RATIOS = [FLOOR, 2.3, R_TARGET, 3, 4, 5, 6, 8, 10, 15, 20, 50, 100];

// ---------------------------------------------------------------------------
// the attach edge — where the two gates genuinely disagree
// ---------------------------------------------------------------------------

test('the margin gate is looser than the confidence gate at every R/sigma', () => {
  // Not "sometimes" and not "on average" — there is no radius at which doc 02's distance
  // form is the conservative one. If this ever fails, the direction of the error changed
  // and the correction in doc 02 G3 needs rereading.
  for (const Rs of RATIOS) {
    const marginEdge = Rs - Z90;
    const confidenceEdge = reachOf(P_ATTACH, Rs, 1);
    assert.ok(
      marginEdge > confidenceEdge,
      `R = ${Rs} sigma: margin reaches ${marginEdge.toFixed(4)}, confidence ${confidenceEdge.toFixed(4)}`,
    );
    // and the gates agree about their own edges, which is what makes the comparison fair
    assert.ok(withinAttachMargin(marginEdge, Rs, 1), 'the margin edge should satisfy the margin gate');
    assert.ok(!withinAttachMargin(marginEdge + 1e-9, Rs, 1), 'just past it should not');
  }
});

test('at the feasibility floor the margin gate attaches at 0.812 while claiming 0.90', () => {
  // The headline number, and the reason this is a correction rather than a tidy-up. An
  // agent sized at the gate attaches a user standing 0.87 sigma out — where the true
  // containment is 81%, not the 90% the parameter table promises.
  const delivered = containment(FLOOR - Z90, FLOOR, 1);
  assert.ok(
    Math.abs(delivered - 0.812407) < 1e-5,
    `margin gate delivers ${delivered.toFixed(6)} at the floor, expected 0.812407`,
  );
  assert.ok(P_ATTACH - delivered > 0.08, 'the shortfall should be large enough to matter');

  // at the authoring target it is better and still short
  const atTarget = containment(R_TARGET - Z90, R_TARGET, 1);
  assert.ok(
    Math.abs(atTarget - 0.841974) < 1e-5,
    `margin gate delivers ${atTarget.toFixed(6)} at R_TARGET, expected 0.841974`,
  );
});

test('the worst case is exactly at the floor, and it improves monotonically outward', () => {
  // A far-field approximation used in the near field. The error is worst where R/sigma is
  // smallest, which is where auto-attach is only just permitted — so the gate is least
  // trustworthy precisely where it is doing the most work.
  let prev = -1;
  for (const Rs of RATIOS) {
    const p = containment(Rs - Z90, Rs, 1);
    assert.ok(p > prev, `R = ${Rs} sigma: ${p.toFixed(6)} did not improve on ${prev.toFixed(6)}`);
    assert.ok(p < P_ATTACH, `R = ${Rs} sigma delivers ${p.toFixed(6)}, which is not below 0.90`);
    prev = p;
  }
  // it converges on 0.90 from below and never arrives, partly because Z90 rounds down
  assert.ok(Math.abs(prev - 0.898840) < 1e-5, `at R = 100 sigma it delivers ${prev.toFixed(6)}`);
});

// ---------------------------------------------------------------------------
// the break edge — where they agree, which is a different finding
// ---------------------------------------------------------------------------

test('the break margin lands within 0.13 sigma of the confidence gate', () => {
  // The honest half of the correction: `d >= 1.6 R + 1.28 sigma` is *not* materially
  // wrong. At 1.6 R the boundary really is locally flat relative to sigma, which is the
  // regime the far-field form was derived for. It was replaced for meaning, not accuracy,
  // and overstating the defect would be the same failure as the one being fixed.
  for (const Rs of RATIOS) {
    const marginEdge = EXIT_RATIO * Rs + Z90;
    const confidenceEdge = reachOf(P_DETACH, EXIT_RATIO * Rs, 1);
    assert.ok(
      marginEdge - confidenceEdge > 0 && marginEdge - confidenceEdge < 0.13,
      `R = ${Rs} sigma: margin breaks at ${marginEdge.toFixed(4)}, confidence at ${confidenceEdge.toFixed(4)}`,
    );
    assert.ok(beyondBreakMargin(marginEdge, Rs, 1));
    assert.ok(!beyondBreakMargin(marginEdge - 1e-9, Rs, 1));
  }
});

test('read as a confidence, the break margin is not a threshold at all', () => {
  // Doc 02 and FG-16 both describe detachment as "a separate, lower threshold". Held to
  // that description the distance form fails: the containment at its boundary spans ten
  // orders of magnitude across the radii phase 1 will actually ship. It agreed with the
  // right answer by arithmetic coincidence, and nothing would have reported the day it
  // stopped.
  const atFloor = containment(EXIT_RATIO * FLOOR + Z90, FLOOR, 1);
  const atTen = containment(EXIT_RATIO * 10 + Z90, 10, 1);
  assert.ok(Math.abs(atFloor - 3.207e-3) < 1e-6, `at the floor it is ${atFloor.toExponential(3)}`);
  assert.ok(atTen < 1e-12, `at R = 10 sigma it is ${atTen.toExponential(3)}`);
  assert.ok(atFloor / atTen > 1e9, 'the spread should be orders of magnitude, not a wobble');

  // P_DETACH, by contrast, is the same number at every radius, which is what a threshold is
  for (const Rs of RATIOS) {
    const edge = reachOf(P_DETACH, EXIT_RATIO * Rs, 1);
    assert.ok(
      Math.abs(containment(edge, EXIT_RATIO * Rs, 1) - P_DETACH) < 1e-9,
      `R = ${Rs} sigma: the detach edge is not at P_DETACH`,
    );
  }
});

test('P_DETACH is P_ATTACH with the proposition negated, not a second knob', () => {
  // To within one ulp, not exactly: `1 - 0.9` is 0.09999999999999998, and the constant is
  // the literal 0.1 so that it prints as a human would write it. See constants.ts.
  assert.ok(Math.abs(P_DETACH - (1 - P_ATTACH)) < Number.EPSILON);
  assert.ok(P_DETACH > 1 - P_ATTACH, 'the literal rounds *up*, so detach is marginally stickier');
  assert.notEqual(P_DETACH, 1 - P_ATTACH, 'if these are equal the comment above is stale');
  // "90% confident outside the exit ring" is the literal reading, so the probability of
  // being outside, at the detach edge, is exactly P_ATTACH
  const edge = reachOf(P_DETACH, EXIT_RATIO * R_TARGET, 1);
  assert.ok(Math.abs(1 - containment(edge, EXIT_RATIO * R_TARGET, 1) - P_ATTACH) < 1e-9);
});

// ---------------------------------------------------------------------------
// what the state machine (FG-16) is allowed to assume
// ---------------------------------------------------------------------------

test('the dead band never closes, and the earcon stays outside the attach edge', () => {
  // The three bands of G3, in order, at every radius: attach inside, earcon beyond it,
  // detach beyond that. A state machine with hysteresis is only coherent if this ordering
  // holds everywhere — if the detach edge ever fell inside the attach edge there would be
  // a ring that is simultaneously attachable and detachable, and the machine would flip
  // every tick.
  for (const Rs of RATIOS) {
    const attach = reachOf(P_ATTACH, Rs, 1);
    const earcon = reachOf(P_NOTIFY, Rs, 1);
    const detach = reachOf(P_DETACH, EXIT_RATIO * Rs, 1);
    assert.ok(attach < earcon, `R = ${Rs} sigma: attach ${attach} is not inside earcon ${earcon}`);
    assert.ok(earcon < detach, `R = ${Rs} sigma: earcon ${earcon} is not inside detach ${detach}`);

    // And it is a real distance, not a hair. The bound is `(EXIT_RATIO - 1) * R`, which
    // is the dead band the geometry alone guarantees — the confidence margins only ever
    // widen it, since the attach edge is inside R and the detach edge outside 1.6 R. It
    // is widest at the floor (2.10 R) and narrows towards 0.6 R as sigma shrinks.
    assert.ok(
      detach - attach > (EXIT_RATIO - 1) * Rs,
      `R = ${Rs} sigma: dead band is ${((detach - attach) / Rs).toFixed(4)} R`,
    );
  }
});

test('geometric hysteresis survives the limit that confidence hysteresis does not', () => {
  // Why EXIT_RATIO stays and is not folded into the thresholds. As sigma falls, containment
  // becomes a step function and *every* probability threshold collapses onto d = R — so a
  // purely confidence-based dead band vanishes exactly when GPS gets good, handing back the
  // boundary ping-pong G6 exists to prevent. Scaled by the radius, the real dead band tends
  // to EXIT_RATIO - 1 instead of to zero.
  const wide = reachOf(P_DETACH, EXIT_RATIO * FLOOR, 1) / FLOOR;
  const sharp = reachOf(P_DETACH, EXIT_RATIO * 200, 1) / 200;
  assert.ok(Math.abs(wide - 2.1371) < 1e-3, `at the floor the detach ring is ${wide.toFixed(4)} R`);
  assert.ok(Math.abs(sharp - EXIT_RATIO) < 0.01, `at R = 200 sigma it is ${sharp.toFixed(4)} R`);
  assert.ok(sharp > EXIT_RATIO, 'it should approach 1.6 from above, never dip below it');

  // the counterfactual: a same-radius confidence pair really does collapse
  const naive = reachOf(P_DETACH, 200, 1) - reachOf(P_ATTACH, 200, 1);
  assert.ok(naive < 0.1 * 200, `a same-ring dead band is ${naive.toFixed(3)} sigma — it collapses`);
});

// ---------------------------------------------------------------------------
// reachOf itself
// ---------------------------------------------------------------------------

test('reachOf inverts containment in d', () => {
  let checked = 0;
  for (const p of [0.1, P_NOTIFY, 0.5, P_ATTACH, 0.99]) {
    for (const Rs of [3, 5, 10]) {
      for (const sigma of [1, 4, 11.3]) {
        const R = Rs * sigma;
        const d = reachOf(p, R, sigma);
        // `p` unreachable even at the centre is the documented zero case, tested below.
        // `R/sigma = 3` is where it bites: centre containment there is 0.9889, under 0.99.
        if (containment(0, R, sigma) < p) {
          assert.equal(d, 0, `p=${p} R/sigma=${Rs} is unreachable but reachOf gave ${d}`);
          continue;
        }
        assert.ok(
          Math.abs(containment(d, R, sigma) - p) < 1e-9,
          `p=${p} R/sigma=${Rs} sigma=${sigma}: containment at the edge is not p`,
        );
        checked++;
      }
    }
  }
  // guard against the loop silently skipping everything via the branch above
  assert.ok(checked >= 40, `only ${checked} of 45 combinations actually inverted anything`);

  // scale invariance, the property every length in this package has
  assert.ok(Math.abs(reachOf(P_ATTACH, 21, 7) - 7 * reachOf(P_ATTACH, 3, 1)) < 1e-9);
});

test('reachOf is 0 when p is unreachable even at the centre', () => {
  // The floor's whole point, from the other direction: below FLOOR * sigma there is no
  // position at all where 90% holds, so the honest answer is zero rather than a small
  // positive number the caller might treat as a usable band.
  assert.equal(reachOf(P_ATTACH, FLOOR * 0.99, 1), 0);
  assert.ok(reachOf(P_ATTACH, FLOOR, 1) > 0);
  // and at sigma = 0 containment is a step function, held right to the boundary
  assert.equal(reachOf(P_ATTACH, 7, 0), 7);
});

test('reachOf rejects arguments that would return a plausible wrong number', () => {
  assert.throws(() => reachOf(0, 5, 1), RangeError);
  assert.throws(() => reachOf(1, 5, 1), RangeError);
  assert.throws(() => reachOf(0.9, 0, 1), RangeError);
  assert.throws(() => reachOf(0.9, 5, -1), RangeError);
  assert.throws(() => reachOf(0.9, NaN, 1), RangeError);
});

test('the margin gate is incoherent below R = Z90 sigma', () => {
  // A defect of a different kind, and the tell that the form was never a confidence test:
  // below 1.28 sigma the margin goes negative, so the gate refuses to attach a user
  // standing exactly on the anchor — where containment is 0.56 and rising with R. A
  // probability cannot do that. `mode` returns 'picker' down there so nothing shipped
  // depended on it, but a gate that is false at d = 0 was never measuring confidence.
  assert.ok(!withinAttachMargin(0, Z90 * 0.99, 1), 'the margin gate should refuse the centre');
  assert.ok(containment(0, Z90 * 0.99, 1) > 0.55, 'while containment there is over half');
});
