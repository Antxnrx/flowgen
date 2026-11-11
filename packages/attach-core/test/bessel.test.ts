import { test } from 'node:test';
import assert from 'node:assert/strict';
import { i0e } from '../src/bessel.ts';

/**
 * Independent ascending series, duplicated here on purpose: the point is to check the
 * asymptotic branch against something that is not itself, at the *same* z.
 *
 * A finite-difference probe across the handover cannot do this, which cost me a false
 * failure. `i0e` has slope ~1.2e-3 near z=30, so evaluating at 30 +/- 1e-7 moves the
 * value by ~2.4e-10 out of the function's own variation — thirty times larger than the
 * method mismatch being looked for. Measure both methods at one point, not one method at
 * two points.
 */
function i0eSeriesReference(z: number): number {
  const half = Math.abs(z) / 2;
  let term = 1;
  let sum = 1;
  for (let k = 1; k < 400; k++) {
    term *= (half * half) / (k * k);
    sum += term;
    if (term < 1e-18 * sum) break;
  }
  return sum * Math.exp(-Math.abs(z));
}

test('i0e matches published values of I0', () => {
  assert.equal(i0e(0), 1); // I0(0) = 1
  const cases: [number, number][] = [
    [1, 1.2660658777520084],
    [2, 2.2795853023360673],
    [5, 27.239871823604442],
    [10, 2815.7166284662544],
  ];
  for (const [z, i0] of cases) {
    const expected = i0 * Math.exp(-z);
    assert.ok(
      Math.abs(i0e(z) - expected) / expected < 1e-12,
      `i0e(${z}) = ${i0e(z)}, expected ${expected}`,
    );
  }
});

test('i0e agrees with the ascending series on both sides of the handover', () => {
  for (const z of [10, 29.9, 30, 30.1, 40, 60, 100]) {
    const ref = i0eSeriesReference(z);
    const rel = Math.abs(i0e(z) - ref) / ref;
    assert.ok(rel < 1e-9, `i0e(${z}) = ${i0e(z)} vs series ${ref}, rel ${rel}`);
  }
});

test('i0e survives the large arguments a small sigma produces', () => {
  // d=200 m, R=100 m, sigma=0.5 m gives a*r up to 80000; the series would have overflowed
  for (const z of [100, 1_000, 80_000]) {
    const v = i0e(z);
    assert.ok(Number.isFinite(v) && v > 0, `i0e(${z}) = ${v}`);
    const lead = 1 / Math.sqrt(2 * Math.PI * z); // leading order
    assert.ok(v > lead && v < lead * 1.01, `i0e(${z}) = ${v} vs leading ${lead}`);
  }
});

test('i0e is symmetric and monotonically decreasing in |z|', () => {
  for (const z of [0.5, 3, 12, 20, 35]) {
    assert.ok(Math.abs(i0e(z) - i0e(-z)) < 1e-15, `asymmetric at ${z}`);
  }
  let prev = Infinity;
  for (let z = 0; z < 200; z += 0.25) {
    const v = i0e(z);
    assert.ok(v <= prev + 1e-15, `i0e not decreasing at z=${z}`);
    prev = v;
  }
});
