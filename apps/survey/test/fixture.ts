/**
 * Synthetic survey data with a known answer, for the tests and for `db/verify.sh`.
 *
 *     node apps/survey/test/fixture.ts [n] [sigma] [seed] > placement.json
 *
 * Run as a script it prints one placement file, which `verify.sh` pushes through
 * `ingest.ts` into a real PostGIS — the end-to-end path a phone's file takes,
 * with nothing about it invented for the test except the fixes themselves.
 */
import { resolve } from 'node:path';
import { metresPerRadian, PLACEMENT_SCHEMA, SIGMA_FALLBACK_DIV } from '../survey-math.js';

/** mulberry32 + Box-Muller: one standard normal per call, deterministic per seed. */
export function noise(seed: number): () => number {
  let a = seed >>> 0;
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    const next = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const u = Math.max(next(), 1e-12);
    const v = next();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
}

/** Bengaluru, which is where the first survey will happen. */
export const LAT0 = 12.9716;
export const LON0 = 77.5946;

/** A stationary scatter with per-axis sigma, reported at the W3C 95% radius, at 1 Hz. */
export function cloud(sigma: number, n: number, seed: number, lat0 = LAT0, lon0 = LON0, t0 = Date.UTC(2026, 10, 14, 4, 0, 0)) {
  const { north, east } = metresPerRadian(lat0);
  const g = noise(seed);
  return Array.from({ length: n }, (_, i) => ({
    t: new Date(t0 + i * 1000).toISOString(),
    lat: lat0 + ((g() * sigma) / north) * (180 / Math.PI),
    lon: lon0 + ((g() * sigma) / east) * (180 / Math.PI),
    accuracy_m: sigma * SIGMA_FALLBACK_DIV,
    speed_mps: null as number | null,
  }));
}

/** A complete placement file, as the page saves it. Every id is fixed so tests can assert on them. */
export function placementDoc(n = 360, sigma = 3, seed = 1) {
  const t0 = Date.UTC(2026, 10, 14, 4, 0, 0); // 09:30 in Asia/Kolkata
  const fixes = cloud(sigma, n, seed, LAT0, LON0, t0);
  return {
    schema: PLACEMENT_SCHEMA,
    survey_id: '5a1e0000-0000-4000-8000-00000000000' + (seed % 10),
    agent: { id: 'a9e00000-0000-4000-8000-000000000001', name: 'fixture-gate', radius_m: 8 },
    operator: { id: '0be00000-0000-4000-8000-000000000001', name: 'fixture' },
    environment: 'open_sky',
    sky: 'clear',
    tz: 'Asia/Kolkata',
    started_at: new Date(t0).toISOString(),
    ended_at: new Date(t0 + (n - 1) * 1000).toISOString(),
    accuracy_convention: 'unknown',
    device: { user_agent: 'fixture/1.0' },
    derived: null,
    fixes,
  };
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === import.meta.filename) {
  const [n, sigma, seed] = process.argv.slice(2).map(Number);
  process.stdout.write(JSON.stringify(placementDoc(n || undefined, sigma || undefined, seed || undefined)));
}
