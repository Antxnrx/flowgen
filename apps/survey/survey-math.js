/**
 * The survey's arithmetic, separated from its screen so it can be tested.
 *
 * Plain `.js`, not `.ts`, because a browser has to load this file verbatim —
 * there is no build step in this repo and Node's type stripping does not run in
 * Safari. `test/survey-math.test.ts` imports this exact file, so the thing
 * tested is the thing shipped.
 *
 * Two independent cross-checks live in that test, because this file is the first
 * code in the repo that converts latitude and longitude into metres, and a wrong
 * projection returns a plausible number rather than an error:
 *
 *   - the ellipsoid radii against the published WGS84 degree lengths, which share
 *     no code with this derivation;
 *   - `summarise` against a synthetic cloud of known sigma.
 *
 * @module
 */

// ---------------------------------------------------------------------------
// Mirrored from packages/attach-core/src/constants.ts.
//
// Doc 08 Invariant C: a value stated in two places is pinned by a test, or it is
// stated in one place. A browser cannot import attach-core's .ts sources, so
// these are a second copy and `test/survey-math.test.ts` asserts all four
// against the originals. Change them in attach-core; this file follows.
// ---------------------------------------------------------------------------

/** `R >= FLOOR * sigma`, or auto-attach does not exist here at all. */
export const FLOOR = 2.15;

/** Authoring size: 90% containment held out to `d = sigma`. */
export const R_TARGET = 2.61;

/** Above this sigma, mode is `unavailable` — say so rather than guess. */
export const SIGMA_MAX_M = 50;

/** W3C `coords.accuracy` is a 95% 2-D Rayleigh radius. Android's is 1σ. */
export const SIGMA_FALLBACK_DIV = 2.45;

/**
 * The 90th percentile of a Rayleigh(sigma), in units of sigma: 2.14597.
 *
 * The same root as {@link FLOOR}, from the other direction. `FLOOR` asks how big
 * a radius must be to contain 90% of the error; this asks how far 90% of the
 * error reaches. If the measured scatter is Rayleigh, its empirical d₉₀ divided
 * by its sigma lands here — which makes this the cheapest test of whether the
 * containment model fits the ground at all (doc 02, falsification test 7).
 */
export const RAYLEIGH_D90 = Math.sqrt(-2 * Math.log(0.1));

// ---------------------------------------------------------------------------
// Placement survey (FG-30). Each of these has a second home in
// db/002_placement_survey.up.sql, and `test/placement.test.ts` reads that file
// as text and asserts they agree — doc 08 Invariant C, the same move
// attach-core's constants-match-db.test.ts makes against migration 001.
// ---------------------------------------------------------------------------

/** The `schema` tag on a placement file. Gate files stay `flowgen.survey.v1`. */
export const PLACEMENT_SCHEMA = 'flowgen.placement.v1';

/**
 * Fewest fixes a `gps_average` placement may be stored from.
 *
 * Doc 05 publishes `fix_count >= 8`, which is `sigmaFrom`'s floor for a *live*
 * running estimate. A placement is not that: it is the one sigma an anchor will
 * carry for as long as it exists, and at n = 8 the choice of divisor alone moves
 * it by 7%. At 300 the `n` and `n - 1` forms differ by 0.17%, which is below
 * anything a re-survey can resolve, so the divisor stops being a decision.
 *
 * 300 is about five minutes at the 1 Hz phones deliver. The page still asks for
 * ten. The floor is not what makes sigma *right* — 1 Hz GPS error is correlated
 * over minutes, so 300 fixes are far fewer than 300 independent samples — it is
 * what makes the stored number stop depending on an arbitrary estimator choice.
 * Revisit once FG-39's runs show the correlation time.
 */
export const PLACEMENT_MIN_FIXES = 300;

/** Sky view at the point — what the receiver can see. Same list FG-39 logs. */
export const ENVIRONMENTS = ['open_sky', 'tree_cover', 'urban_canyon', 'indoor'];

/** Weather overhead. FG-30 asks for it; the comparison is what decides if it matters. */
export const SKIES = ['clear', 'partly_cloudy', 'overcast', 'rain'];

/**
 * One sidereal day, in seconds. GPS satellites orbit twice per sidereal day, so
 * the constellation over a fixed point repeats on this period, not on 24 hours —
 * it arrives about four minutes earlier each solar day. Two surveys of one point
 * started a whole number of sidereal days apart saw (nearly) the same GPS sky.
 *
 * "Nearly", because phones are multi-GNSS: Galileo repeats over ten sidereal
 * days and GLONASS over eight. So this is the best proxy the W3C API allows —
 * it exposes no satellite list — not a guarantee of identical geometry.
 */
export const SIDEREAL_DAY_S = 86164.0905;

// --- WGS84 local tangent plane ---------------------------------------------

const WGS84_A = 6378137.0;
const WGS84_E2 = 6.69437999014e-3;

/**
 * Metres per radian at a latitude, along each axis of the ellipsoid.
 *
 * @param {number} latDeg
 * @returns {{ north: number, east: number }} meridional and parallel scales
 */
export function metresPerRadian(latDeg) {
  const phi = (latDeg * Math.PI) / 180;
  const s = Math.sin(phi);
  const w = Math.sqrt(1 - WGS84_E2 * s * s);
  return {
    north: (WGS84_A * (1 - WGS84_E2)) / (w * w * w), // meridional radius of curvature, M
    east: (WGS84_A / w) * Math.cos(phi), // normal radius N, scaled onto the parallel
  };
}

/**
 * A local east-north frame in metres, centred on one point.
 *
 * Linearised about the centre, so it is exact only there and degrades with
 * distance. Over a stationary scatter tens of metres wide the error is under a
 * millimetre, which is four orders below the sigma being measured. Do not reuse
 * it across a venue without checking that claim again.
 *
 * @param {number} lat0
 * @param {number} lon0
 * @returns {(lat: number, lon: number) => { x: number, y: number }}
 */
export function projectorAt(lat0, lon0) {
  const { north, east } = metresPerRadian(lat0);
  return (lat, lon) => ({
    x: ((lon - lon0) * Math.PI) / 180 * east,
    y: ((lat - lat0) * Math.PI) / 180 * north,
  });
}

// --- statistics -------------------------------------------------------------

/** @param {number[]} a */
export const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

/**
 * Linear-interpolated quantile of an already-sorted array.
 * @param {number[]} sorted
 * @param {number} q
 */
export function quantile(sorted, q) {
  if (sorted.length === 0) return NaN;
  const i = (sorted.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

/**
 * @typedef {object} Fix
 * @property {number} lat
 * @property {number} lon
 * @property {number} accuracy_m
 */

/**
 * Everything M0's gate needs, from the fixes alone.
 *
 * `sigma` is doc 02's `sigmaFrom` exactly — `sqrt(sum d² / n / 2)`. It divides by
 * `n` while estimating the centroid from the same points, so it reads low: 7% at
 * `sigmaFrom`'s own `n >= 8` floor, 0.17% at {@link PLACEMENT_MIN_FIXES}, 0.08%
 * at the ~600 fixes a ten-minute run produces. `sigmaUnbiased` is the `n - 1`
 * form alongside it, so the gap is visible rather than argued about.
 *
 * The normative number is `sigma`, and it is what `placement_survey.sigma_m`
 * stores (FG-30): an anchor's sigma and a live sigma get compared downstream,
 * so they must come from the same estimator. Nothing is lost by the choice —
 * `fix_count` is stored beside it, so the `n - 1` form is recoverable exactly.
 *
 * @param {Fix[]} fixes
 */
export function summarise(fixes) {
  const n = fixes.length;
  if (n < 2) return null;

  const lat0 = mean(fixes.map((f) => f.lat));
  const lon0 = mean(fixes.map((f) => f.lon));
  const project = projectorAt(lat0, lon0);
  const pts = fixes.map((f) => project(f.lat, f.lon));
  const cx = mean(pts.map((p) => p.x));
  const cy = mean(pts.map((p) => p.y));
  const dx = pts.map((p) => p.x - cx);
  const dy = pts.map((p) => p.y - cy);
  const d2 = dx.map((x, i) => x * x + dy[i] * dy[i]);
  const ss = d2.reduce((a, b) => a + b, 0);

  const sigma = Math.sqrt(ss / n / 2);
  const sigmaUnbiased = Math.sqrt(ss / (2 * (n - 1)));

  // Principal axes. If the scatter is isotropic these are equal, which is what
  // the whole model assumes: one sigma, not an error ellipse.
  const sxx = mean(dx.map((x) => x * x));
  const syy = mean(dy.map((y) => y * y));
  const sxy = mean(dx.map((x, i) => x * dy[i]));
  const tr = sxx + syy;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - (sxx * syy - sxy * sxy)));
  const major = Math.sqrt(Math.max(0, tr / 2 + disc));
  const minor = Math.sqrt(Math.max(0, tr / 2 - disc));

  // The centroid in degrees. The projector is affine in (lat, lon) and centred on
  // the mean, so (cx, cy) is zero to rounding and this is the mean itself; the
  // correction is written out so the claim does not rest on that remark. Plain
  // averaging of longitude breaks across the antimeridian; nothing here surveys Fiji.
  const scale = metresPerRadian(lat0);
  const centroidLat = lat0 + ((cy / scale.north) * 180) / Math.PI;
  const centroidLon = lon0 + ((cx / scale.east) * 180) / Math.PI;

  const ds = d2.map(Math.sqrt).sort((a, b) => a - b);
  const accs = fixes.map((f) => f.accuracy_m).filter(Number.isFinite).sort((a, b) => a - b);
  const accMedian = quantile(accs, 0.5);

  return {
    n,
    sigma,
    sigmaUnbiased,
    major,
    minor,
    /** Past ~1.5, containment needs an ellipse and `sigma` stops being one number. */
    axisRatio: minor > 1e-9 ? major / minor : Infinity,
    /** Lands on {@link RAYLEIGH_D90} if the scatter is Rayleigh. */
    d90OverSigma: sigma > 1e-9 ? quantile(ds, 0.9) / sigma : NaN,
    accMedian,
    /** Lands on {@link SIGMA_FALLBACK_DIV} if the platform reports the W3C 95% radius. */
    accOverSigma: sigma > 1e-9 ? accMedian / sigma : NaN,
    dMax: ds[ds.length - 1],
    centroidLat,
    centroidLon,
    pts,
    cx,
    cy,
  };
}

/**
 * @typedef {object} SurveyPoint
 * @property {number} lat         centroid
 * @property {number} lon         centroid
 * @property {number} sigma       doc 02 sigmaFrom form
 * @property {number} startedAtMs when the hold began, epoch ms
 */

/**
 * Is a re-survey the same point, and was it surveyed under the same GPS sky?
 *
 * FG-30 requires re-survey to be *comparable*, not merely possible: GPS varies
 * by time of day and satellite geometry, so two numbers taken under different
 * skies are not a before and an after.
 *
 * `consistent` asks whether the centroid moved further than noise can explain.
 * The bound treats each survey's centroid as a single draw of its own sigma —
 * effective n of one. That is the conservative end: 1 Hz fixes are correlated
 * over minutes, so the true centroid error lies somewhere between sigma/sqrt(n)
 * and sigma, and nobody yet knows where (FG-39 open question). Under that
 * assumption the difference of two centroids is Rayleigh with scale
 * sqrt(sigma_a² + sigma_b²), and its 90th percentile is {@link RAYLEIGH_D90}
 * times that. A displacement past even this loose bound means the point
 * moved, or the operator stood somewhere else. Inside it proves nothing.
 *
 * @param {SurveyPoint} a  the earlier survey
 * @param {SurveyPoint} b  the later one
 */
export function compareSurveys(a, b) {
  const q = projectorAt(a.lat, a.lon)(b.lat, b.lon);
  const displacementM = Math.hypot(q.x, q.y);
  const combinedSigmaM = Math.sqrt(a.sigma * a.sigma + b.sigma * b.sigma);
  const bound90M = RAYLEIGH_D90 * combinedSigmaM;

  // Fold the start-time gap onto (-half, +half] of a sidereal day: zero means the
  // same GPS sky, +-12 h the most different one.
  const dt = (b.startedAtMs - a.startedAtMs) / 1000;
  let off = ((dt % SIDEREAL_DAY_S) + SIDEREAL_DAY_S) % SIDEREAL_DAY_S;
  if (off > SIDEREAL_DAY_S / 2) off -= SIDEREAL_DAY_S;

  return {
    displacementM,
    combinedSigmaM,
    bound90M,
    consistent: displacementM <= bound90M,
    sigmaRatio: a.sigma > 0 ? b.sigma / a.sigma : NaN,
    siderealOffsetMin: off / 60,
  };
}

/** Doc 02 §Three modes, for a radius we are choosing rather than one we have. */
export function verdict(radiusM, sigma) {
  if (!(sigma > 0)) return 'unknown';
  if (sigma > SIGMA_MAX_M) return 'unavailable';
  return radiusM >= FLOOR * sigma ? 'auto' : 'picker';
}
