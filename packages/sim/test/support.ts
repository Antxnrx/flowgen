import { generate, PATTERNS, type GenerateOptions, type SyntheticRun } from '@flowgen/synth-fixes';
import { DEFAULT_TUNABLES, setup, type Frame, type SimAgent, type SimFix, type SimSetup } from '../src/index.ts';

/** The Greenwich meridian marker, as synth-fixes' own tests use — not Null Island. */
export const ANCHOR = { lat: 51.4779, lon: -0.0015 };

export const AGENT: SimAgent = { id: 'a1', ...ANCHOR, radiusM: 8, tunables: { ...DEFAULT_TUNABLES } };

export const SETUP: SimSetup = setup([AGENT]);

/** A synthetic run with the defaults these tests share: σ = 2 m, the fixed anchor. */
export function synth(
  path: GenerateOptions['path'],
  seed = 7,
  o: Partial<Omit<GenerateOptions, 'path' | 'seed'>> = {},
): SyntheticRun {
  return generate({ path, anchor: ANCHOR, seed, sigma: 2, ...o });
}

/** `FixRow` -> `SimFix`: a field copy plus the run's convention, per FG-17's README. */
export function simFixes(r: SyntheticRun): SimFix[] {
  return r.fixes.map((f) => ({
    t: f.t,
    lat: f.lat,
    lon: f.lon,
    accuracyM: f.accuracyM,
    accuracyConvention: r.accuracyConvention,
    speedMps: f.speedMps,
    stepsSincePrev: f.stepsSincePrev,
    source: f.source,
  }));
}

/** A frame with `source` masked — what "identical except the column value" compares. */
export function masked(f: Frame): unknown {
  return { ...f, source: '*', fix: { ...f.fix, source: '*' } };
}

/** One of each protocol pattern, at defaults. */
export const WALKS = {
  standing_still: PATTERNS.standing_still(),
  straight_approach: PATTERNS.straight_approach(),
  tangential_pass: PATTERNS.tangential_pass(),
  boundary_loiter: PATTERNS.boundary_loiter({ radiusM: 8, sigmaM: 2 }),
  walk_away_return: PATTERNS.walk_away_return(),
} as const;

/** Transitions as compact strings, for readable assertion failures. */
export const path = (ts: ReadonlyArray<{ i: number; fromState: string; toState: string; gate: string }>): string[] =>
  ts.map((e) => `${e.i}:${e.fromState}>${e.toState}/${e.gate}`);
