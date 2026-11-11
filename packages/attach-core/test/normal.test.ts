import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phi, phiInverse } from '../src/normal.ts';

const SQRT_2PI = 2.5066282746310002;
const pdf = (x: number) => Math.exp((-x * x) / 2) / SQRT_2PI;

/**
 * Composite Simpson integration of the normal pdf from -12 to z.
 *
 * This is the test that matters. The rational coefficients in `phi` are impossible to
 * eyeball, and asserting them against values recalled from a table only proves my memory
 * agrees with itself. Integrating the pdf — a formula with no room for a transcription
 * error — checks the approximation against its own definition.
 */
function phiByQuadrature(z: number, n = 200_000): number {
  const a = -12; // phi(-12) ~ 1.8e-33, below the tolerance we assert
  if (z <= a) return 0;
  const h = (z - a) / n;
  let sum = pdf(a) + pdf(z);
  for (let i = 1; i < n; i++) {
    sum += (i % 2 ? 4 : 2) * pdf(a + i * h);
  }
  return (h / 3) * sum;
}

test('phi matches independent numerical integration of its own pdf', () => {
  for (const z of [-6, -3, -2.5, -1.96, -1, -0.5, 0, 0.5, 1, 1.28, 1.96, 2.5, 3, 6]) {
    const quad = phiByQuadrature(z);
    assert.ok(
      Math.abs(phi(z) - quad) < 1e-11,
      `phi(${z}) = ${phi(z)} but quadrature gives ${quad}, diff ${Math.abs(phi(z) - quad)}`,
    );
  }
});

test('phi(0) is exactly one half', () => {
  assert.equal(phi(0), 0.5);
});

test('phi is symmetric: phi(z) + phi(-z) === 1', () => {
  for (let z = 0; z <= 10; z += 0.137) {
    assert.ok(
      Math.abs(phi(z) + phi(-z) - 1) < 1e-15,
      `symmetry broke at z=${z}: ${phi(z) + phi(-z)}`,
    );
  }
});

test('phi hits the standard quantiles', () => {
  // z values are textbook; the point is that phi maps them back to round probabilities
  const cases: [number, number][] = [
    [1.6448536269514722, 0.95],
    [1.959963984540054, 0.975],
    [2.5758293035489004, 0.995],
    [1.2815515655446004, 0.9],
  ];
  for (const [z, p] of cases) {
    assert.ok(Math.abs(phi(z) - p) < 1e-12, `phi(${z}) = ${phi(z)}, expected ${p}`);
  }
});

test('phi is monotonically increasing and stays within [0, 1]', () => {
  let prev = -Infinity;
  for (let z = -40; z <= 40; z += 0.01) {
    const p = phi(z);
    assert.ok(p >= 0 && p <= 1, `phi(${z}) = ${p} out of range`);
    assert.ok(p >= prev, `phi not monotonic at z=${z}: ${p} < ${prev}`);
    prev = p;
  }
});

test('phi crosses the rational/continued-fraction seam smoothly', () => {
  // the implementation switches method at |z| = 5/sqrt(2) ~ 7.0711
  const seam = 7.071067811865475;
  const below = phi(seam - 1e-9);
  const above = phi(seam + 1e-9);
  assert.ok(
    Math.abs(above - below) < 1e-15,
    `discontinuity at the seam: ${below} -> ${above}`,
  );
});

test('phi handles the far tails without underflow nonsense', () => {
  assert.equal(phi(Infinity), 1);
  assert.equal(phi(-Infinity), 0);
  assert.ok(Number.isNaN(phi(NaN)));
  assert.equal(phi(-40), 0);
  assert.equal(phi(40), 1);
  // still strictly positive where it should be
  assert.ok(phi(-8) > 0, 'phi(-8) should be ~6e-16, not zero');
  assert.ok(phi(-8) < 1e-14);
});

test('phiInverse round-trips through phi', () => {
  for (const p of [0.001, 0.025, 0.1, 0.35, 0.5, 0.9, 0.95, 0.975, 0.999]) {
    const z = phiInverse(p);
    assert.ok(
      Math.abs(phi(z) - p) < 1e-14,
      `round trip failed for p=${p}: z=${z}, phi(z)=${phi(z)}`,
    );
  }
});

test('phiInverse recovers the textbook z values', () => {
  assert.ok(Math.abs(phiInverse(0.9) - 1.2815515655446004) < 1e-10);
  assert.ok(Math.abs(phiInverse(0.95) - 1.6448536269514722) < 1e-10);
  assert.ok(Math.abs(phiInverse(0.975) - 1.959963984540054) < 1e-10);
  assert.equal(phiInverse(0.5), 0);
});

test('phiInverse rejects what is not a probability', () => {
  assert.equal(phiInverse(0), -Infinity);
  assert.equal(phiInverse(1), Infinity);
  assert.ok(Number.isNaN(phiInverse(-0.1)));
  assert.ok(Number.isNaN(phiInverse(1.1)));
  assert.ok(Number.isNaN(phiInverse(NaN)));
});
