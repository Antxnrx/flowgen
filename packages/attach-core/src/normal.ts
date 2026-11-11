/**
 * Standard normal cumulative distribution, to double precision.
 *
 * Doc 02 §Containment probability writes the far-field regime as `Φ((R − d) / σ)` and
 * leaves `phi` undefined. This is that function.
 *
 * Why not the Abramowitz & Stegun 7.1.26 erf approximation that most code reaches for:
 * its error floor is ~1.5e-7, which is fine for the attach test but makes it impossible
 * to tell a transcription mistake from the method's own error when a test fails. Hart's
 * rational approximation is accurate to roughly machine epsilon, so `normal.test.ts` can
 * assert against published reference values at 1e-15 and any failure means a typo in the
 * coefficients below rather than "approximation noise". Precision here is a debugging
 * affordance, not an accuracy requirement — see the note in containment.ts.
 *
 * Hart, J.F. (1968) *Computer Approximations*, via West, G. (2005) "Better approximations
 * to cumulative normal functions", Wilmott Magazine, May 2005, pp. 70–76.
 */
export function phi(z: number): number {
  if (!Number.isFinite(z)) {
    if (Number.isNaN(z)) return NaN;
    return z > 0 ? 1 : 0;
  }

  const az = Math.abs(z);
  let tail: number;

  if (az > 37) {
    // exp(-37²/2) underflows to ~1e-298; the tail is zero to double precision
    tail = 0;
  } else {
    const e = Math.exp((-az * az) / 2);

    if (az < 7.071067811865475) {
      // |z| < 5/sqrt(2): rational approximation, numerator / denominator
      let num = 3.52624965998911e-2 * az + 0.700383064443688;
      num = num * az + 6.37396220353165;
      num = num * az + 33.912866078383;
      num = num * az + 112.079291497871;
      num = num * az + 221.213596169931;
      num = num * az + 220.206867912376;

      let den = 8.83883476483184e-2 * az + 1.75566716318264;
      den = den * az + 16.064177579207;
      den = den * az + 86.7807322029461;
      den = den * az + 296.564248779674;
      den = den * az + 637.333633378831;
      den = den * az + 793.826512519948;
      den = den * az + 440.413735824752;

      tail = (e * num) / den;
    } else {
      // far tail: continued fraction, which stays stable where the rational form does not
      let b = az + 0.65;
      b = az + 4 / b;
      b = az + 3 / b;
      b = az + 2 / b;
      b = az + 1 / b;
      tail = e / (b * 2.5066282746310002); // sqrt(2*pi)
    }
  }

  return z > 0 ? 1 - tail : tail;
}

/**
 * Inverse of {@link phi}, by Newton iteration on a rational first guess.
 *
 * Needed only to *check* the rounded constants in constants.ts against the confidence
 * they claim to encode — `z90Exact()` is what proves `Z90 = 1.28` is the right 1.28 and
 * not a number someone remembered. Not used on the tick path.
 *
 * Acklam's inverse-normal initial estimate, refined by Newton steps against `phi`.
 */
export function phiInverse(p: number): number {
  if (!(p > 0 && p < 1)) {
    if (p === 0) return -Infinity;
    if (p === 1) return Infinity;
    return NaN;
  }

  // Acklam's rational approximation — good to ~1.15e-9, then Newton-polished below
  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ] as const;
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ] as const;
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ] as const;
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ] as const;

  const pLow = 0.02425;
  let x: number;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    x =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= 1 - pLow) {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  // Newton: phi'(x) is the normal pdf, so the step is (phi(x) - p) / pdf(x)
  const SQRT_2PI = 2.5066282746310002;
  for (let i = 0; i < 3; i++) {
    const pdf = Math.exp((-x * x) / 2) / SQRT_2PI;
    if (pdf < 1e-300) break;
    x -= (phi(x) - p) / pdf;
  }

  return x;
}
