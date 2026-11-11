import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containment, minRadiusFor, mode } from '../src/containment.ts';
import { phi, phiInverse } from '../src/normal.ts';
import { FLOOR, Z90, P_ATTACH, SIGMA_MAX_M } from '../src/constants.ts';

/**
 * Doc 02 states two constants derived from the same 90% figure, by two different routes,
 * and states them as bare numbers. FG-15 §Done when asks for the floor to be "asserted
 * somewhere, not just documented" — this is that file.
 *
 * Both constants are *rounded*, and they round in opposite directions, which matters
 * because one guards attachment and the other sizes the uncertainty estimate.
 */

/** Smallest R/sigma holding `p` containment all the way out to `d = k * sigma`. */
function radiusToHold(p: number, k: number): number {
  let lo = 0.25;
  let hi = 20;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (containment(k, mid, 1) < p) lo = mid;
    else hi = mid;
  }
  return hi;
}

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
  // The number M5 should actually use if the intent is "90% confident anywhere a user
  // plausibly stands", rather than "90% confident if they stand on the exact anchor".
  // A real cost, and a decision for Anton once M0 reports what sigma is in ordinary places.
  const needed = radiusToHold(P_ATTACH, 1);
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
    const got = radiusToHold(P_ATTACH, k);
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

test('doc 02 derived the floor from the one point where its approximation is exact', () => {
  // Why the floor is sound even though the formula it came from is not. The two-regime
  // near-centre branch *is* the Rayleigh form, and the Rayleigh form is exact at d = 0.
  // So FLOOR is correct — it is just answering a narrower question than it appears to.
  const exactAtCentre = containment(0, FLOOR, 1);
  const rayleigh = 1 - Math.exp(-(FLOOR * FLOOR) / 2);
  assert.ok(Math.abs(exactAtCentre - rayleigh) < 1e-9, 'Rayleigh must be exact at d = 0');
});
