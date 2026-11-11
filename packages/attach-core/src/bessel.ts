/**
 * Exponentially scaled modified Bessel function of the first kind, `I0(z) * exp(-z)`.
 *
 * Needed by the Rice integral in `rice.ts`. The *scaled* form is what gets used, never
 * `I0` itself: the Rice integrand contains `exp(-(r^2 + a^2)/2) * I0(a*r)`, in which the
 * exponential underflows to zero while `I0` overflows to Infinity for quite ordinary
 * inputs, and their product becomes `0 * Infinity = NaN`. Folding `exp(-a*r)` into the
 * Bessel term rearranges that to `exp(-(r-a)^2/2) * I0e(a*r)`, where both factors are
 * bounded for every input we can reach.
 */
export function i0e(z: number): number {
  const az = Math.abs(z);

  // The ascending series is accurate to rounding at any z — every term is positive, so
  // nothing cancels — but I0 overflows a double near z = 713, and `a * r` reaches the
  // tens of thousands when sigma is small. The asymptotic form takes over well before.
  if (az < 30) {
    // I0(z) = sum over k of (z/2)^(2k) / (k!)^2
    const half = az / 2;
    let term = 1;
    let sum = 1;
    for (let k = 1; k < 400; k++) {
      term *= (half * half) / (k * k);
      sum += term;
      if (term < 1e-18 * sum) break;
    }
    return sum * Math.exp(-az);
  }

  // Asymptotic expansion: I0(z) ~ e^z / sqrt(2*pi*z) * sum_k mu_k / z^k, with
  // mu_k = (1 * 9 * 25 * ... * (2k-1)^2) / (k! * 8^k). Carried to k=6, which holds the
  // relative error at the z=30 handover to 9e-11. Truncating at k=4 — what most
  // implementations ship — leaves 1e-8 there, and `bessel.test.ts` measures the handover
  // against an independent series rather than trusting it.
  const t = 1 / az;
  const series =
    1 +
    t *
      (0.125 +
        t *
          (0.0703125 +
            t *
              (0.0732421875 +
                t *
                  (0.112152099609375 +
                    t * (0.227108001708984375 + t * 0.5725014209747314)))));
  return series / Math.sqrt(2 * Math.PI * az);
}
