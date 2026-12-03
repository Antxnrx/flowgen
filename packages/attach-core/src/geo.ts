/**
 * Latitude and longitude to metres, and back. A local east-north tangent plane on WGS84.
 *
 * ## Motive
 *
 * Every number in doc 02 is in metres and every `fix` row is in degrees. The conversion is
 * the one place a wrong answer looks exactly like a right one — a projection off by 0.7%
 * returns a plausible sigma, quietly wrong by the size of the effect being measured.
 *
 * `apps/survey/survey-math.js` was the first code in the repo to do this, and it checks
 * its radii against the published WGS84 degree lengths. A browser cannot import this file,
 * so the survey keeps its copy; doc 08 Invariant C allows that only with a test, and
 * `apps/survey/test/survey-math.test.ts` pins the two projections together.
 *
 * ## Scope
 *
 * Linearised about an origin, so exact there and degrading with distance. Over the tens of
 * metres a stationary scatter or an agent radius spans the error is far below a millimetre.
 * Over a G0 teleport of a kilometre it is a few centimetres — irrelevant to a test whose
 * threshold is ten metres per second. Do not use it to measure a city.
 */

const WGS84_A = 6378137.0;
const WGS84_E2 = 6.69437999014e-3;

/** A point on the ellipsoid, degrees. */
export interface LatLon {
  lat: number;
  lon: number;
}

/** A point in a local east-north frame, metres from that frame's origin. */
export interface Local {
  x: number;
  y: number;
}

/** Metres per radian at a latitude: `north` along the meridian, `east` along the parallel. */
export function metresPerRadian(latDeg: number): { north: number; east: number } {
  const phi = (latDeg * Math.PI) / 180;
  const s = Math.sin(phi);
  const w = Math.sqrt(1 - WGS84_E2 * s * s);
  return {
    north: (WGS84_A * (1 - WGS84_E2)) / (w * w * w),
    east: (WGS84_A / w) * Math.cos(phi),
  };
}

/** `p` in metres east and north of `origin`. */
export function toLocal(origin: LatLon, p: LatLon): Local {
  const { north, east } = metresPerRadian(origin.lat);
  return {
    x: (((p.lon - origin.lon) * Math.PI) / 180) * east,
    y: (((p.lat - origin.lat) * Math.PI) / 180) * north,
  };
}

/** The inverse of {@link toLocal}, exactly — same frame, same scales. */
export function fromLocal(origin: LatLon, q: Local): LatLon {
  const { north, east } = metresPerRadian(origin.lat);
  return {
    lat: origin.lat + ((q.y / north) * 180) / Math.PI,
    lon: origin.lon + ((q.x / east) * 180) / Math.PI,
  };
}

/** Metres from `a` to `b`, in `a`'s tangent plane. */
export function distanceM(a: LatLon, b: LatLon): number {
  const { x, y } = toLocal(a, b);
  return Math.hypot(x, y);
}
