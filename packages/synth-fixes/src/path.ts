import type { Local } from '@flowgen/attach-core';

/**
 * The ground truth a synthetic walk follows: where the user *actually* is, before any GPS
 * noise. Patterns build these; {@link generate} samples them and adds the noise.
 *
 * A path is a start point and a list of legs, each either standing still for a while or
 * walking in a straight line to a point at a constant speed. That is deliberately all.
 * Every pattern the ticket names is a few legs, a custom track for FG-19's harness is a
 * few more, and a path stays plain JSON — so a failing run is reproduced from
 * `(path, options, seed)` without any code.
 */
export type Leg =
  | { kind: 'stand'; durationS: number }
  | { kind: 'walk'; to: Local; speedMps: number };

/**
 * The five pattern identifiers, shared with the field-walk protocol (FG-31,
 * `docs/protocols/field-walk.md` §Walk patterns). A real walk and a synthetic walk of the
 * same pattern carry the same id in `session.label`, which is what lets FG-20 lay one over
 * the other. `custom` is for hand-built paths that are none of the five.
 */
export const PATTERN_IDS = [
  'standing_still',
  'straight_approach',
  'tangential_pass',
  'boundary_loiter',
  'walk_away_return',
] as const;

export type PatternId = (typeof PATTERN_IDS)[number] | 'custom';

export interface Path {
  /** One of {@link PATTERN_IDS}, or `custom`. The `<pattern>` segment of `session.label`. */
  pattern: PatternId;
  /** The protocol's variant, e.g. `through_centre`, `attach_edge`. The `<variant>` segment. */
  variant: string;
  /** Human description with the parameters in it. Not parsed by anything. */
  name: string;
  start: Local;
  legs: Leg[];
}

/** Where the user truly is at one instant. */
export interface TruthPoint {
  x: number;
  y: number;
  /** True ground speed, m/s. 0 while standing. */
  speedMps: number;
  /** Index into `path.legs`. */
  leg: number;
  /** Distance walked since the start of the path, metres. Steps are derived from this. */
  walkedM: number;
}

interface Span {
  t0: number; // seconds from path start
  t1: number;
  from: Local;
  to: Local;
  speed: number;
  walked0: number;
}

function spans(path: Path): Span[] {
  const out: Span[] = [];
  let t = 0;
  let at = path.start;
  let walked = 0;
  path.legs.forEach((leg, i) => {
    if (leg.kind === 'stand') {
      if (!(Number.isFinite(leg.durationS) && leg.durationS >= 0)) {
        throw new RangeError(`${path.name} leg ${i}: durationS must be finite and >= 0`);
      }
      out.push({ t0: t, t1: t + leg.durationS, from: at, to: at, speed: 0, walked0: walked });
      t += leg.durationS;
      return;
    }
    if (!(Number.isFinite(leg.speedMps) && leg.speedMps > 0)) {
      throw new RangeError(`${path.name} leg ${i}: speedMps must be finite and > 0`);
    }
    if (!Number.isFinite(leg.to.x) || !Number.isFinite(leg.to.y)) {
      throw new RangeError(`${path.name} leg ${i}: walk target must be finite`);
    }
    const len = Math.hypot(leg.to.x - at.x, leg.to.y - at.y);
    const dur = len / leg.speedMps;
    out.push({ t0: t, t1: t + dur, from: at, to: leg.to, speed: len > 0 ? leg.speedMps : 0, walked0: walked });
    t += dur;
    walked += len;
    at = leg.to;
  });
  return out;
}

/** Total duration of a path, seconds. */
export function durationS(path: Path): number {
  const s = spans(path);
  return s.length ? s[s.length - 1]!.t1 : 0;
}

/**
 * Sample a path at `tS` seconds from its start. Legs are half-open `[t0, t1)`, so at the
 * instant one leg ends the next one's speed applies; past the end the user stays at the
 * final point, standing.
 */
export function truthAt(path: Path, tS: number): TruthPoint {
  const all = spans(path);
  return sampleSpans(all, path.start, tS);
}

/** The same, for many instants, without rebuilding the spans each time. */
export function truthSeries(path: Path, tsS: readonly number[]): TruthPoint[] {
  const all = spans(path);
  return tsS.map((t) => sampleSpans(all, path.start, t));
}

function sampleSpans(all: Span[], start: Local, tS: number): TruthPoint {
  if (all.length === 0) return { x: start.x, y: start.y, speedMps: 0, leg: 0, walkedM: 0 };
  for (let i = 0; i < all.length; i++) {
    const s = all[i]!;
    if (tS < s.t1) {
      const f = s.t1 > s.t0 ? Math.max(0, (tS - s.t0) / (s.t1 - s.t0)) : 0;
      const x = s.from.x + (s.to.x - s.from.x) * f;
      const y = s.from.y + (s.to.y - s.from.y) * f;
      return { x, y, speedMps: s.speed, leg: i, walkedM: s.walked0 + s.speed * Math.max(0, tS - s.t0) };
    }
  }
  const last = all[all.length - 1]!;
  return {
    x: last.to.x,
    y: last.to.y,
    speedMps: 0,
    leg: all.length - 1,
    walkedM: last.walked0 + Math.hypot(last.to.x - last.from.x, last.to.y - last.from.y),
  };
}

/**
 * Compass bearing (degrees clockwise from north) and distance -> local metres. Patterns are
 * described this way because "approach from the south" is how a person describes a walk.
 * Not a projection — it never touches degrees of latitude; `attach-core/src/geo.ts` does that.
 */
export function polar(distanceM: number, bearingDeg: number): Local {
  const b = (bearingDeg * Math.PI) / 180;
  return { x: distanceM * Math.sin(b), y: distanceM * Math.cos(b) };
}
