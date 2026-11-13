import { toLocal, type FixRow, type LatLon, type Local } from '../src/index.ts';

/**
 * An arbitrary, fixed anchor: the Greenwich meridian marker. Deliberately **not**
 * `(0, 0)` — "Null Island" is the coordinate real pipelines treat as a failed fix, and a
 * test anchored there would be exercising a sentinel rather than a place.
 */
export const ANCHOR: LatLon = { lat: 51.4779, lon: -0.0015 };

/** Fixes back into local metres, through the same projection a consumer would use. */
export function local(fixes: readonly FixRow[], anchor = ANCHOR): Local[] {
  return fixes.map((f) => toLocal(anchor, f));
}

/**
 * Doc 02's `sigmaFrom`, verbatim: `sqrt(sum |p - centroid|^2 / n / 2)`. Restated here
 * rather than imported because nothing exports it yet — FG-38 will, and when it does this
 * should become an import of that.
 */
export function sigmaFrom(pts: readonly Local[]): number {
  const n = pts.length;
  const cx = pts.reduce((a, p) => a + p.x, 0) / n;
  const cy = pts.reduce((a, p) => a + p.y, 0) / n;
  const ss = pts.reduce((a, p) => a + (p.x - cx) ** 2 + (p.y - cy) ** 2, 0);
  return Math.sqrt(ss / n / 2);
}
