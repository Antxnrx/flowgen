import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containment, minRadiusFor, mode, radiusToHold } from '../src/containment.ts';
import { phi, phiInverse } from '../src/normal.ts';
import { FLOOR, R_TARGET, Z90, P_ATTACH, SIGMA_MAX_M } from '../src/constants.ts';

/**
 * Doc 02 states two constants derived from the same 90% figure, by two different routes,
 * and states them as bare numbers. FG-15 §Done when asks for the floor to be "asserted
 * somewhere, not just documented" — this is that file.
 *
 * Both constants are *rounded*, and they round in opposite directions, which matters
 * because one guards attachment and the other sizes the uncertainty estimate.
 */

test('FLOOR is the Rayleigh inversion of P_ATTACH, rounded up', () => {
  const exact = minRadiusFor(P_ATTACH, 1);
  assert.ok(Math.abs(exact - 2.1459660263) < 1e-9, `exact floor is ${exact}`);
  assert.ok(Math.abs(FLOOR - 2.15) < 1e-12);

  // rounded *up*, so the constant is conservative: it delivers slightly more than 90%
  assert.ok(FLOOR > exact, `FLOOR ${FLOOR} must not undercut the exact ${exact}`);
  const delivered = containment(0, FLOOR, 1);
  assert.ok(delivered > P_ATTACH, `FLOOR delivers ${delivered}, below the threshold`);
  assert.ok(
    Math.abs(delivered - 0.9008627475) < 1e-9,
    `FLOOR delivers ${delivered}, expected 0.9008627475`,
  );
});

test('Z90 is the normal inversion of P_ATTACH, rounded down', () => {
  const exact = phiInverse(0.9);
  assert.ok(Math.abs(exact - 1.2815515655) < 1e-9, `exact z is ${exact}`);

  // rounded *down*, the opposite direction to FLOOR. Doc 02 uses Z90 to widen a reported
  // 68%-confidence accuracy into a 90% sigma, so rounding down under-states the
  // uncertainty — the optimistic direction. The shortfall is 2.7e-4 of probability, far
  // below anything the field can resolve, but the asymmetry is worth knowing about: the
  // two 90% constants in the same document are not rounded consistently.
  assert.ok(Z90 < exact, `Z90 ${Z90} is not below the exact ${exact}`);
  const delivered = phi(Z90);
  assert.ok(delivered < 0.9, `Z90 delivers ${delivered}`);
  assert.ok(
    Math.abs(0.9 - delivered - 2.7256803e-4) < 1e-9,
    `Z90 shortfall is ${0.9 - delivered}, expected 2.7257e-4`,
  );
});

test('mode switches exactly at the floor', () => {
  // the floor is the whole content of auto vs picker, so the boundary is worth pinning
  for (const sigma of [0.5, 1, 4, 12]) {
    const R = FLOOR * sigma;
    assert.equal(mode(R, sigma), 'auto', `sigma=${sigma} at the floor`);
    assert.equal(mode(R * (1 - 1e-12), sigma), 'picker', `sigma=${sigma} a hair under`);
  }
  // and it is overridden, not consulted, once sigma is hopeless
  assert.equal(mode(FLOOR * (SIGMA_MAX_M + 1), SIGMA_MAX_M + 1), 'unavailable');
});

// ---------------------------------------------------------------------------
// what the floor actually buys
// ---------------------------------------------------------------------------

test('the floor guarantees 90% at the centre and essentially nowhere else', () => {
  // The finding that doc 02 does not state and that M5 needs before it picks a real
  // radius. `FLOOR` inverts the Rayleigh form, which is the probability at d = 0 — a
  // single point. Step off it and the guarantee is gone almost immediately.
  let edge = 0;
  let hi = FLOOR;
  for (let i = 0; i < 200; i++) {
    const mid = (edge + hi) / 2;
    if (containment(mid, FLOOR, 1) >= P_ATTACH) edge = mid;
    else hi = mid;
  }
  assert.ok(
    Math.abs(edge - 0.086766) < 1e-5,
    `0.90 survives to d = ${edge.toFixed(6)} sigma, expected 0.086766`,
  );

  // as a fraction of the bubble's area, which is the honest way to read it
  const areaFraction = (edge * edge) / (FLOOR * FLOOR);
  assert.ok(areaFraction < 0.002, `${(100 * areaFraction).toFixed(2)}% of the bubble`);
});

test('holding 90% out to one sigma needs R = 2.6019 sigma, not 2.15', () => {
  // The number an author should actually size against if the intent is "90% confident
  // anywhere a user plausibly stands", rather than "90% confident if they stand on the
  // exact anchor". Shipped as `R_TARGET`, pinned in the test below.
  const needed = radiusToHold(P_ATTACH, 1, 1);
  assert.ok(
    Math.abs(needed - 2.601947) < 1e-5,
    `need R = ${needed.toFixed(6)} sigma, expected 2.601947`,
  );
  assert.ok(needed / FLOOR > 1.2, 'the gap should be material, not a rounding detail');

  // The cost is quoted in doc 02 G2b, in this package's README and in `containment-table.md`
  // §4, so it gets pinned here rather than recalled three times.
  //
  // The baseline matters and it bit once already: against the *published* FLOOR of 2.15 the
  // area grows 46.5%, against the unrounded 2.1459660 it grows 47.0%. Both are true, and
  // written without their baseline they read as one fact with two values. Everything that
  // quotes 2.15 quotes 46%; `containment-table.md` §4 derives its row from `minRadiusFor`
  // and so prints 47% beside the 2.1460 it came from.
  const vsFloor = (needed * needed) / (FLOOR * FLOOR) - 1;
  const vsExact = (needed / minRadiusFor(P_ATTACH, 1)) ** 2 - 1;
  assert.ok(Math.abs(vsFloor - 0.4646) < 5e-4, `vs 2.15: +${(100 * vsFloor).toFixed(1)}%`);
  assert.ok(Math.abs(vsExact - 0.4701) < 5e-4, `vs exact: +${(100 * vsExact).toFixed(1)}%`);
  assert.ok(Math.abs(needed / FLOOR - 1 - 0.2102) < 5e-4, 'radius cost is 21% either way');

  // the curve in between, so the trade is visible rather than a single number
  const table: [number, number][] = [
    [0, 2.145966],
    [0.25, 2.179155],
    [0.5, 2.274618],
    [0.75, 2.420712],
    [1.0, 2.601947],
  ];
  for (const [k, expected] of table) {
    const got = radiusToHold(P_ATTACH, k, 1);
    assert.ok(
      Math.abs(got - expected) < 1e-5,
      `hold 0.90 to d=${k} sigma: got ${got.toFixed(6)}, expected ${expected}`,
    );
  }
  // monotonic in the obvious direction, which is the sanity check on the bisection
  const expectations = table.map(([, expected]) => expected);
  for (let i = 1; i < expectations.length; i++) {
    assert.ok(
      expectations[i]! > expectations[i - 1]!,
      `the expected radii are not increasing at row ${i}`,
    );
  }
});

test('radiusToHold at reach = 0 is minRadiusFor, to the last digit', () => {
  // The bisection has no closed form to check against in general, but at reach = 0 it
  // does: that is exactly the Rayleigh inversion `minRadiusFor` computes directly. If the
  // search converges on something else there, it is wrong everywhere else too.
  for (const p of [0.1, 0.35, 0.5, 0.9, 0.99]) {
    for (const sigma of [1, 5, 13.7]) {
      const searched = radiusToHold(p, 0, sigma);
      const closedForm = minRadiusFor(p, sigma);
      assert.ok(
        Math.abs(searched - closedForm) < 1e-9,
        `p=${p} sigma=${sigma}: searched ${searched}, closed form ${closedForm}`,
      );
    }
  }

  // and it scales with sigma the way every other length here does
  assert.ok(Math.abs(radiusToHold(0.9, 1, 5) - 5 * radiusToHold(0.9, 1, 1)) < 1e-9);
});

test('R_TARGET holds 90% out to one sigma, and rounds up to do it', () => {
  // The direct statement of what R_TARGET means, evaluated rather than searched for: an
  // agent sized at R_TARGET * sigma is at least 90% confident about a user standing one
  // sigma off the anchor. No bisection involved, so this does not merely re-derive the
  // constant from the same routine that produced it.
  const delivered = containment(1, R_TARGET, 1);
  assert.ok(delivered >= P_ATTACH, `R_TARGET delivers ${delivered} at d = sigma`);
  assert.ok(
    Math.abs(delivered - 0.9015231) < 1e-6,
    `R_TARGET delivers ${delivered}, expected 0.9015231`,
  );

  // Rounded **up**, the same direction as FLOOR and deliberately not Z90's direction.
  // 2.60 is the tempting round number and it falls 3.7e-4 short — the identical mistake,
  // caught before it shipped this time.
  const exact = radiusToHold(P_ATTACH, 1, 1);
  assert.ok(R_TARGET > exact, `R_TARGET ${R_TARGET} undercuts the exact ${exact}`);
  assert.ok(containment(1, 2.6, 1) < P_ATTACH, '2.60 should fall short, or the point is moot');

  // and it is a target, strictly above the gate — the distinction the constant exists for
  assert.ok(R_TARGET > FLOOR, 'the authoring target must exceed the feasibility gate');
});

test('an agent sized at the floor has a trigger zone no GPS can resolve', () => {
  // The practical consequence of FLOOR being a centre criterion, in metres rather than in
  // sigma, because that is the form in which it is alarming. Sizing at the floor leaves a
  // zone the user cannot be localised into, so auto-attach is enabled and never fires.
  // This is the argument for R_TARGET existing at all; if it ever stops holding, the
  // recommendation in doc 02 G2b needs revisiting.
  for (const sigma of [2, 5, 8]) {
    const atFloor = reachOf(P_ATTACH, FLOOR * sigma, sigma);
    const atTarget = reachOf(P_ATTACH, R_TARGET * sigma, sigma);
    assert.ok(atFloor < 0.1 * sigma, `floor zone is ${atFloor.toFixed(2)} m at sigma=${sigma}`);
    assert.ok(atTarget >= sigma, `target zone is ${atTarget.toFixed(2)} m at sigma=${sigma}`);
    // an order of magnitude apart, which is the whole finding
    assert.ok(atTarget / atFloor > 10, `only ${(atTarget / atFloor).toFixed(1)}x at sigma=${sigma}`);
  }
});

/** Largest distance in metres at which containment is still at least `p`. */
function reachOf(p: number, R: number, sigma: number): number {
  let lo = 0;
  let hi = R + 10 * sigma;
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2;
    if (containment(mid, R, sigma) >= p) lo = mid;
    else hi = mid;
  }
  return lo;
}

test('doc 02 derived the floor from the one point where its approximation is exact', () => {
  // Why the floor is sound even though the formula it came from is not. The two-regime
  // near-centre branch *is* the Rayleigh form, and the Rayleigh form is exact at d = 0.
  // So FLOOR is correct — it is just answering a narrower question than it appears to.
  const exactAtCentre = containment(0, FLOOR, 1);
  const rayleigh = 1 - Math.exp(-(FLOOR * FLOOR) / 2);
  assert.ok(Math.abs(exactAtCentre - rayleigh) < 1e-9, 'Rayleigh must be exact at d = 0');
});
