/**
 * A local east-north frame in metres about an agent's anchor, and back.
 *
 * Synthetic walks are authored in metres — "pass 3 m wide at 1.4 m/s" — because that is
 * what doc 02's geometry is written in. They are written to `fix` as latitude and
 * longitude, because that is what a phone produces and what phase 3 will store. This file
 * is the only crossing between the two.
 *
 * WGS84 local tangent plane, linearised at the anchor: the meridional radius of curvature
 * for north, the prime-vertical radius scaled by `cos(lat)` for east. Exact at the anchor,
 * and the error grows with the square of distance; a few hundred metres out it is well
 * under a millimetre, four orders below any σ this project cares about.
 *
 * **Second copy, pinned.** `apps/survey/survey-math.js` carries the same projection,
 * because a browser cannot import `.ts`. `test/geo.test.ts` round-trips through *that*
 * file's `projectorAt`, so if either drifts the suite fails — doc 08 Invariant C. It is
 * also the survey that will measure M0's real σ, so agreeing with it is the point rather
 * than a coincidence.
 */

export interface LatLon {
  lat: number;
  lon: number;
}

/** Metres east (`x`) and north (`y`) of an anchor. */
export interface Local {
  x: number;
  y: number;
}

const WGS84_A = 6378137.0;
const WGS84_E2 = 6.69437999014e-3;

function scales(latDeg: number): { north: number; east: number } {
  const phi = (latDeg * Math.PI) / 180;
  const s = Math.sin(phi);
  const w = Math.sqrt(1 - WGS84_E2 * s * s);
  return {
    north: (WGS84_A * (1 - WGS84_E2)) / (w * w * w),
    east: (WGS84_A / w) * Math.cos(phi),
  };
}

function assertAnchor(anchor: LatLon): void {
  if (!(Math.abs(anchor.lat) < 89)) {
    // a tangent plane at a pole has no east, and the fix table's own CHECK stops at 90
    throw new RangeError(`anchor latitude must be within ±89°, got ${anchor.lat}`);
  }
  if (!(Math.abs(anchor.lon) <= 180)) {
    throw new RangeError(`anchor longitude must be within ±180°, got ${anchor.lon}`);
  }
}

/** Local metres about `anchor` -> latitude and longitude, degrees. */
export function toLatLon(anchor: LatLon, p: Local): LatLon {
  assertAnchor(anchor);
  const { north, east } = scales(anchor.lat);
  return {
    lat: anchor.lat + ((p.y / north) * 180) / Math.PI,
    lon: anchor.lon + ((p.x / east) * 180) / Math.PI,
  };
}

/** Latitude and longitude -> local metres about `anchor`. The inverse of {@link toLatLon}. */
export function toLocal(anchor: LatLon, q: LatLon): Local {
  assertAnchor(anchor);
  const { north, east } = scales(anchor.lat);
  return {
    x: (((q.lon - anchor.lon) * Math.PI) / 180) * east,
    y: (((q.lat - anchor.lat) * Math.PI) / 180) * north,
  };
}

/**
 * Compass bearing (degrees clockwise from north) and distance -> local metres. Patterns are
 * described this way because "approach from the south" is how a person describes a walk.
 */
export function polar(distanceM: number, bearingDeg: number): Local {
  const b = (bearingDeg * Math.PI) / 180;
  return { x: distanceM * Math.sin(b), y: distanceM * Math.cos(b) };
}
