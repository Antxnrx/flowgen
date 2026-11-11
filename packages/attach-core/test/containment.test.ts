import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  containment,
  containmentTwoRegime,
  mode,
  minRadiusFor,
} from '../src/containment.ts';
import { P_ATTACH, P_NOTIFY, FLOOR, SIGMA_MAX_M } from '../src/constants.ts';
import { sweep } from '../tools/sweep.ts';

test('containment returns a probability, for everything in range', () => {
  for (const s of [0, 0.25, 1, 5, 20, 49]) {
    for (const kR of [0.5, 1, 2.15, 5, 50]) {
      for (const kd of [0, 0.5, 1, 2, 10, 100]) {
        const d = kd * (s || 1);
        const R = kR * (s || 1);
        const p = containment(d, R, s);
        assert.ok(
          Number.isFinite(p) && p >= 0 && p <= 1,
          `containment(${d}, ${R}, ${s}) = ${p}`,
        );
      }
    }
  }
});

test('containment is pure — same arguments, same answer, no accumulated state', () => {
  const args: [number, number, number][] = [
    [0, 10, 4],
    [7, 10, 4],
    [25, 10, 4],
  ];
  const first = args.map(([d, R, s]) => containment(d, R, s));
  // interleave other calls to catch any shared mutable scratch buffer
  for (let i = 0; i < 50; i++) containment(i, 10 + i, 1 + (i % 7));
  const second = args.map(([d, R, s]) => containment(d, R, s));
  assert.deepEqual(second, first);
});

test('containment throws on arguments that cannot mean anything', () => {
  assert.throws(() => containment(-1, 10, 4), RangeError);
  assert.throws(() => containment(NaN, 10, 4), RangeError);
  assert.throws(() => containment(Infinity, 10, 4), RangeError);
  assert.throws(() => containment(5, 0, 4), RangeError);
  assert.throws(() => containment(5, -10, 4), RangeError);
  assert.throws(() => containment(5, NaN, 4), RangeError);
  assert.throws(() => containment(5, 10, -1), RangeError);
  assert.throws(() => containment(5, 10, NaN), RangeError);
});

// ---------------------------------------------------------------------------
// the edges FG-15 §Done when names explicitly
// ---------------------------------------------------------------------------

test('edge: sigma approaching zero converges on the plain distance test', () => {
  // as certainty becomes perfect, a confidence test must degenerate into d <= R
  for (const sigma of [1, 0.1, 0.01, 1e-3, 1e-6]) {
    assert.ok(containment(5, 10, sigma) > 0.99, `inside, sigma=${sigma}`);
    assert.ok(containment(15, 10, sigma) < 0.01, `outside, sigma=${sigma}`);
  }
  assert.equal(containment(5, 10, 0), 1);
  assert.equal(containment(15, 10, 0), 0);
  // exactly on the boundary the limit is one half, not one
  assert.ok(Math.abs(containment(10, 10, 0.01) - 0.5) < 0.02);
});

test('edge: d approaching zero converges on the Rayleigh centre value', () => {
  const sigma = 3;
  const R = 7;
  const centre = 1 - Math.exp(-(R * R) / (2 * sigma * sigma));
  for (const d of [1, 0.1, 0.01, 1e-4, 0]) {
    assert.ok(
      Math.abs(containment(d, R, sigma) - centre) < 0.02,
      `d=${d} gave ${containment(d, R, sigma)}, centre is ${centre}`,
    );
  }
  assert.ok(Math.abs(containment(0, R, sigma) - centre) < 1e-9);
});

test('edge: d far beyond R is zero, not a denormal or a negative', () => {
  for (const d of [100, 1e3, 1e5, 1e8]) {
    const p = containment(d, 10, 2);
    assert.equal(p, 0, `d=${d} gave ${p}`);
  }
});

test('edge: R below the feasibility floor still returns an honest probability', () => {
  // this is picker territory, not an error state — doc 02 §Three modes
  const sigma = 10;
  for (const kR of [0.1, 0.5, 1, 2, 2.14]) {
    const R = kR * sigma;
    const p = containment(0, R, sigma);
    assert.ok(p > 0 && p < P_ATTACH, `R=${kR} sigma: centre containment ${p}`);
    assert.equal(mode(R, sigma), 'picker');
  }
});

test('edge: a radius enormous relative to sigma saturates at one', () => {
  assert.equal(containment(0, 1e4, 1), 1);
  assert.equal(containment(50, 1e4, 1), 1);
});

// ---------------------------------------------------------------------------
// thresholds are named, and they are the only two
// ---------------------------------------------------------------------------

test('the earcon threshold sits strictly inside the pulling band', () => {
  // doc 06: the chime must arrive while the bubble is still stretching, never after
  // attachment. That is a property of the two constants, not of any tuning.
  assert.ok(P_NOTIFY < P_ATTACH, 'notify must fire before attach');
  const sigma = 4;
  const R = 3 * sigma;
  // walking in from far away, notify must be crossed before attach
  let notifyAt = -1;
  let attachAt = -1;
  for (let d = 4 * R; d >= 0; d -= 0.01) {
    const p = containment(d, R, sigma);
    if (notifyAt < 0 && p >= P_NOTIFY) notifyAt = d;
    if (attachAt < 0 && p >= P_ATTACH) attachAt = d;
  }
  assert.ok(notifyAt > attachAt, `notify at d=${notifyAt} must precede attach at d=${attachAt}`);
});

// ---------------------------------------------------------------------------
// mode
// ---------------------------------------------------------------------------

test('mode applies the feasibility floor, and gives up past SIGMA_MAX_M', () => {
  assert.equal(mode(10, 10 / FLOOR), 'auto'); // exactly at the floor
  assert.equal(mode(10, 10 / FLOOR + 1e-9), 'picker'); // a hair below it
  assert.equal(mode(10, 1), 'auto');
  assert.equal(mode(10, 9), 'picker');
  assert.equal(mode(1000, SIGMA_MAX_M + 0.01), 'unavailable');
  // unavailable wins even when the radius would otherwise qualify
  assert.equal(mode(1e6, 80), 'unavailable');
  assert.throws(() => mode(0, 5), RangeError);
  assert.throws(() => mode(10, -1), RangeError);
});

test('minRadiusFor inverts the centre probability', () => {
  for (const p of [0.1, 0.35, 0.5, 0.9, 0.99]) {
    for (const sigma of [0.5, 3, 11]) {
      const R = minRadiusFor(p, sigma);
      assert.ok(
        Math.abs(containment(0, R, sigma) - p) < 1e-9,
        `p=${p} sigma=${sigma}: R=${R} gives ${containment(0, R, sigma)}`,
      );
    }
  }
  assert.equal(minRadiusFor(0, 5), 0);
  assert.throws(() => minRadiusFor(1, 5), RangeError);
  assert.throws(() => minRadiusFor(-0.1, 5), RangeError);
});

// ---------------------------------------------------------------------------
// the approximation: measured, not asserted in a comment
// ---------------------------------------------------------------------------

test('the approximation: doc 02 agrees with the truth only at the centre', () => {
  // at d = 0 the near-centre Rayleigh form is exact, which is why the floor derived from
  // it is sound. Everywhere else the two part company.
  for (const sigma of [1, 4, 9]) {
    for (const kR of [1, 2.15, 4]) {
      const R = kR * sigma;
      assert.ok(
        Math.abs(containmentTwoRegime(0, R, sigma) - containment(0, R, sigma)) < 1e-9,
        `should match at the centre for R=${kR} sigma`,
      );
    }
  }
});

test('the approximation: overstates containment by 0.117 at the feasibility floor', () => {
  // the number that justifies not shipping it. At R = FLOOR * sigma and d = sigma, the
  // approximation reports 0.901 — above the attach threshold — where the truth is 0.784.
  const sigma = 5;
  const R = FLOOR * sigma;
  const approx = containmentTwoRegime(sigma, R, sigma);
  const exact = containment(sigma, R, sigma);
  assert.ok(approx >= P_ATTACH, `approximation would attach: ${approx}`);
  assert.ok(exact < 0.79, `truth would not: ${exact}`);
  assert.ok(
    Math.abs(approx - exact - 0.11719) < 5e-4,
    `error was ${(approx - exact).toFixed(5)}, expected ~0.11719`,
  );
});

test('the approximation: is flat in d across the whole near-centre disc', () => {
  // the root cause. It extends the centre value across d <= sigma while the truth falls.
  const sigma = 5;
  const R = FLOOR * sigma;
  const atCentre = containmentTwoRegime(0, R, sigma);
  for (const d of [0, 1, 2.5, 4, 5]) {
    assert.equal(containmentTwoRegime(d, R, sigma), atCentre);
  }
  // meanwhile the truth has dropped by more than a tenth over the same interval
  assert.ok(containment(0, R, sigma) - containment(sigma, R, sigma) > 0.1);
});

/**
 * Size of the step taken across the `d = sigma` seam.
 *
 * One ulp, because the seam is a genuine discontinuity and the thing being measured is
 * its height. A larger step also moves `Phi` along its own slope: at `d = 1.0001` instead
 * of `1 + eps` the far-field branch is evaluated 1e-4 earlier, which subtracts
 * `pdf(0.635) * 1e-4 = 3.26e-5` from the answer. That is larger than the gap itself
 * within 3e-4 of the crossover, so a 1e-4 probe reports the crossover ~3.2e-4 low and
 * looks like the constant is wrong. Measured and predicted contamination agree to four
 * digits. Same mistake as `bessel.test.ts`: measure the jump, not the slope.
 */
const ULP = Number.EPSILON;

/** Height of the seam at `d = sigma`, signed. Positive means it steps *up* going out. */
function seamJump(kR: number): number {
  return containmentTwoRegime(1 + ULP, kR, 1) - containmentTwoRegime(1, kR, 1);
}

test('the approximation: is non-monotonic below R = 1.6352 sigma', () => {
  // it rises as the user walks away, which mis-ranks candidates in the picker
  const sigma = 1;
  for (const kR of [1.0, 1.3, 1.6]) {
    const R = kR * sigma;
    const inside = containmentTwoRegime(sigma, R, sigma);
    const outside = containmentTwoRegime(sigma * (1 + ULP), R, sigma);
    assert.ok(outside > inside, `expected a rise at R=${kR} sigma: ${inside} -> ${outside}`);
  }
  for (const kR of [1.7, 2.15, 3]) {
    const R = kR * sigma;
    const inside = containmentTwoRegime(sigma, R, sigma);
    const outside = containmentTwoRegime(sigma * (1 + ULP), R, sigma);
    assert.ok(outside < inside, `expected a drop at R=${kR} sigma: ${inside} -> ${outside}`);
  }

  // Locate the crossover rather than probing beside it, so the assertion is on the
  // documented constant itself. Bisection on the sign of the jump.
  let lo = 1;
  let hi = 3;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (seamJump(mid) > 0) lo = mid;
    else hi = mid;
  }
  assert.ok(
    Math.abs(lo - 1.635193) < 1e-6,
    `crossover measured at ${lo.toFixed(9)}, doc says 1.635193`,
  );
});

test('the approximation: is discontinuous at d = sigma, by up to 0.107', () => {
  // a state machine with hysteresis thresholds should not have to reason about a
  // probability that teleports. FG-16 relies on this being gone.
  let worst = 0;
  let worstAt = 0;
  for (let kR = 1; kR <= 4; kR += 0.001) {
    const j = Math.abs(seamJump(kR));
    if (j > worst) {
      worst = j;
      worstAt = kR;
    }
  }
  assert.ok(
    Math.abs(worst - 0.106531) < 1e-5,
    `worst jump ${worst.toFixed(6)} at R=${worstAt.toFixed(3)} sigma, expected 0.106531`,
  );
  // and at the floor, where the attach decision is read, it is still 0.026
  assert.ok(Math.abs(Math.abs(seamJump(FLOOR)) - 0.025935) < 1e-5, `at the floor: ${seamJump(FLOOR)}`);

  // the exact form has no seam at all — a one-ulp step moves it by about one ulp
  for (const kR of [1, 1.635193, FLOOR, 3]) {
    const j = Math.abs(containment(1 + ULP, kR, 1) - containment(1, kR, 1));
    assert.ok(j < 1e-15, `exact form jumped by ${j} at R=${kR} sigma`);
  }
});

test('the approximation: changes real decisions, not just digits', () => {
  // The grid lives in tools/sweep.ts, not here, because these percentages are
  // grid-dependent — computing them separately here and in gen-table.ts produced 4.24%
  // and 4.63% for the same claim. One grid, one number, published and asserted from the
  // same call. These are regression guards, pinned loosely enough to survive a tolerance
  // change and tightly enough to notice a sign error.
  const r = sweep();
  assert.equal(r.positions, 10_803, 'the grid changed — update the published table too');

  assert.ok(
    Math.abs(r.worstError - 0.23288) < 5e-4,
    `worst error ${r.worstError.toFixed(5)}, expected 0.23288`,
  );
  assert.equal(r.worstErrorAt.R, 1, 'worst case should be the smallest radius swept');

  // the one that matters: the worst error where auto-attach is actually possible lands
  // exactly at the feasibility floor
  assert.ok(
    Math.abs(r.worstErrorAuto - 0.11719) < 5e-4,
    `worst auto-mode error ${r.worstErrorAuto.toFixed(5)}, expected 0.11719`,
  );
  assert.equal(r.worstErrorAutoAt.R, FLOOR);
  assert.equal(r.worstErrorAutoAt.d, 1, 'and at one sigma out, where the branch is flat');

  const attachPct = 100 * r.attachDisagreement;
  const notifyPct = 100 * r.notifyDisagreement;
  assert.ok(attachPct > 3 && attachPct < 6, `attach disagreement ${attachPct.toFixed(2)}%`);
  assert.ok(notifyPct > 3 && notifyPct < 6, `notify disagreement ${notifyPct.toFixed(2)}%`);

  // the approximation always reads high in auto mode — it never under-reports confidence,
  // which is why the failure mode is attaching when it should not rather than the reverse
  for (const sigma of [1, 5]) {
    for (const kR of [FLOOR, 3, 4]) {
      for (let kd = 0; kd <= 1; kd += 0.05) {
        const R = kR * sigma;
        assert.ok(
          containmentTwoRegime(kd * sigma, R, sigma) >= containment(kd * sigma, R, sigma) - 1e-9,
          `under-reported at d=${kd} sigma, R=${kR} sigma`,
        );
      }
    }
  }
});
