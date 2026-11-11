import { test } from 'node:test';
import assert from 'node:assert/strict';
import { containmentExact, N_TICK } from '../src/rice.ts';

/**
 * The quadrature has to be checked against something that is not quadrature, otherwise
 * a structural error — wrong integrand, wrong window, wrong normalisation — passes every
 * self-consistency and convergence test it is given.
 *
 * Two independent anchors are used:
 *  1. the closed-form Rayleigh at d = 0, which is exact and elementary;
 *  2. Monte Carlo, which shares no code and no method with the integral.
 */

/** Box-Muller with a fixed seed, so a failure is reproducible. */
function makeRng(seed: number): () => number {
  // mulberry32
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fraction of samples from an isotropic 2-D Gaussian centred at distance `d` from the
 * origin that land within `R` of the origin. Shares nothing with the Rice integral.
 */
function containmentMonteCarlo(
  d: number,
  R: number,
  sigma: number,
  n: number,
  seed = 12345,
): number {
  const rnd = makeRng(seed);
  let inside = 0;
  for (let i = 0; i < n; i += 2) {
    // Box-Muller gives two independent standard normals per pair of uniforms
    const u1 = Math.max(rnd(), 1e-300);
    const u2 = rnd();
    const mag = Math.sqrt(-2 * Math.log(u1));
    const gx = mag * Math.cos(2 * Math.PI * u2);
    const gy = mag * Math.sin(2 * Math.PI * u2);
    // true position is at (d, 0); the estimate scatters around it by sigma
    const samples: [number, number][] = [
      [d + sigma * gx, sigma * gy],
      [d + sigma * gy, sigma * gx],
    ];
    for (const [ex, ey] of samples) {
      if (ex * ex + ey * ey <= R * R) inside++;
    }
  }
  return inside / (2 * Math.floor(n / 2));
}

test('the integral reproduces the closed-form Rayleigh at d = 0', () => {
  // the one case with an exact elementary answer — and the form doc 02 derives the
  // feasibility floor from
  for (const sigma of [0.5, 1, 3, 7.5]) {
    for (const R of [0.5, 1, 5, 10, 25]) {
      const closed = 1 - Math.exp(-(R * R) / (2 * sigma * sigma));
      const got = containmentExact(0, R, sigma);
      // 1e-9 is above the measured 3.3e-10 quadrature floor at N_TICK, and three orders
      // tighter than the 1e-6 any threshold comparison needs.
      assert.ok(
        Math.abs(got - closed) < 1e-9,
        `R=${R} sigma=${sigma}: integral ${got} vs closed form ${closed}`,
      );
    }
  }
});

test('the integral agrees with Monte Carlo, which shares no code with it', () => {
  const N = 4_000_000; // standard error ~2.5e-4
  const cases: [number, number, number][] = [
    [0, 10, 4],
    [4, 10, 4],
    [10, 10, 4], // d = R, should be near 0.5
    [16, 10, 4],
    [30, 10, 4],
    [5, 3, 6], // sigma larger than R
    [0, 2.15, 1], // the feasibility floor, at the centre
    [1, 2.15, 1], // the feasibility floor, one sigma out
  ];
  for (const [d, R, s] of cases) {
    const quad = containmentExact(d, R, s);
    const mc = containmentMonteCarlo(d, R, s, N, 7919);
    assert.ok(
      Math.abs(quad - mc) < 2e-3,
      `d=${d} R=${R} sigma=${s}: integral ${quad.toFixed(5)} vs monte carlo ${mc.toFixed(5)}`,
    );
  }
});

test('d = R gives one half, for any sigma — by symmetry of the boundary', () => {
  // standing exactly on the rim, the flat-boundary limit says the truth is equally
  // likely inside or outside; curvature pulls it slightly below
  for (const sigma of [0.1, 0.5, 1]) {
    const p = containmentExact(50, 50, sigma);
    assert.ok(Math.abs(p - 0.5) < 0.02, `sigma=${sigma} gave ${p}`);
  }
});

test('the integral behaves like a probability across a wide grid', () => {
  for (const s of [0.25, 1, 5, 20]) {
    for (const kR of [0.5, 1, 2.15, 5, 20, 400]) {
      for (const kd of [0, 0.5, 1, 2, 5, 50]) {
        const p = containmentExact(kd * s, kR * s, s);
        assert.ok(
          p >= 0 && p <= 1 && Number.isFinite(p),
          `out of range: d=${kd * s} R=${kR * s} sigma=${s} -> ${p}`,
        );
      }
    }
  }
});

/**
 * EPS is the quadrature noise floor, and the distinction it encodes is the whole point
 * of preferring this function to doc 02's.
 *
 * The exact probability is monotonic as a matter of mathematics; a numerically integrated
 * version of it is monotonic only to within its own error, measured at 3.3e-10.
 * Asserting 1e-12 fails at R=32, d=8, sigma=4 — where P is within 1e-8 of 1 and the
 * noise is all that is left to see.
 *
 * The two-regime approximation is non-monotonic by 0.016 to 0.107 — seven orders of
 * magnitude larger, in the opposite direction, and structural rather than numerical. One
 * of these is a rounding artefact; the other mis-ranks agents in the picker.
 */
const EPS = 1e-9;

test('the integral is monotonic in every argument', () => {
  // this is the property the two-regime approximation lacks, and the reason FG-16 can
  // build hysteresis on top of it without special cases
  let prev = 2;
  for (let d = 0; d <= 60; d += 0.25) {
    const p = containmentExact(d, 10, 4);
    assert.ok(p <= prev + EPS, `not decreasing in d at d=${d}: ${p} > ${prev}`);
    prev = p;
  }
  prev = -1;
  for (let R = 0.25; R <= 60; R += 0.25) {
    const p = containmentExact(8, R, 4);
    assert.ok(p >= prev - EPS, `not increasing in R at R=${R}: ${p} < ${prev}`);
    prev = p;
  }
  prev = 2;
  for (let s = 0.25; s <= 40; s += 0.25) {
    const p = containmentExact(0, 10, s);
    assert.ok(p <= prev + EPS, `not decreasing in sigma at sigma=${s}`);
    prev = p;
  }
});

test('the integral is continuous — no seam anywhere', () => {
  for (const [R, s] of [
    [10, 4],
    [2.15, 1],
    [50, 1],
  ] as [number, number][]) {
    for (let d = 0.05; d < 3 * R; d += 0.05) {
      const a = containmentExact(d, R, s);
      const b = containmentExact(d + 1e-6, R, s);
      // slope is bounded by the pdf scale, so a 1e-6 step cannot move P much
      assert.ok(
        Math.abs(b - a) < 1e-5,
        `jump at d=${d} R=${R} sigma=${s}: ${a} -> ${b}`,
      );
    }
  }
});

test('N_TICK is enough: quadrature error stays under 1e-9 even for a huge radius', () => {
  // the windowing in rice.ts exists for this test. Integrating the full [0, b] with a
  // fixed interval count fails here, because h grows with R while the integrand's peak
  // stays one sigma wide.
  let worst = 0;
  let worstAt = '';
  for (const s of [0.25, 1, 4, 15]) {
    for (const kR of [0.5, 1, 2.15, 3, 10, 100, 1000]) {
      for (const kd of [0, 0.5, 1, 2, 4, 8]) {
        const d = kd * s;
        const R = kR * s;
        const err = Math.abs(
          containmentExact(d, R, s, N_TICK) - containmentExact(d, R, s, 20_000),
        );
        if (err > worst) {
          worst = err;
          worstAt = `d=${d} R=${R} sigma=${s}`;
        }
      }
    }
  }
  assert.ok(worst < 1e-9, `worst quadrature error ${worst.toExponential(3)} at ${worstAt}`);
});

test('sigma = 0 is the degenerate perfect-knowledge case', () => {
  assert.equal(containmentExact(0, 10, 0), 1);
  assert.equal(containmentExact(10, 10, 0), 1);
  assert.equal(containmentExact(10.001, 10, 0), 0);
});

test('the far field decays to zero rather than going negative', () => {
  for (const d of [100, 1_000, 10_000]) {
    const p = containmentExact(d, 10, 1);
    assert.equal(p, 0, `d=${d} gave ${p}`);
  }
});
