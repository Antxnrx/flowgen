/**
 * Everything the harness shows that is not pixels: what to load, what to run, and how a
 * {@link Frame} becomes something a person can read. Pure — no DOM, no clock — so it is
 * tested under node like every package, and `ui/main.ts` is left with drawing only.
 *
 * ## The one rule
 *
 * **Nothing here re-wires the chain.** Every number the harness draws about the state
 * machine comes off a `@flowgen/sim` frame, produced by `replay()` — the function the CLI
 * calls and the phone will call. There is no `ingest`, `tickFor`, `step` or `selectEarcon`
 * in this file, and `test/model.test.ts` holds the displayed transitions to `run()`'s.
 *
 * Three things are computed here rather than read off a frame, each a *display* of a
 * quantity the reducer already decides with, through the same `attach-core` function:
 *
 * | shown | computed as | why it is not on the frame |
 * | --- | --- | --- |
 * | `P(inside exit ring)` | `containment(d, exitRatio·R, σ)` | G5's test. The frame's `p` is always containment at `R` — attach-state keeps one meaning per column |
 * | attach / earcon / detach edges | `reachOf(threshold, R or exitRatio·R, σ)` | Distances at which each gate flips **at this fix's σ**. A drawing aid: no gate reads a distance |
 * | local x / y | `attach-core`'s `toLocal` about the focus agent | The frame is in lat/lon |
 */
import {
  containment,
  P_ATTACH,
  P_DETACH,
  reachOf,
  toLocal,
  type LatLon,
  type Local,
  type Mode,
} from '@flowgen/attach-core';
import type { AttachEvent, State, Tunables } from '@flowgen/attach-state';
import type { Decision, EarconEvent, EarconPolicy, SuppressedBy } from '@flowgen/earcon';
import type { PipelineConfig, Rejection, SigmaSource, StillState } from '@flowgen/fix-pipeline';
import {
  DEFAULT_TUNABLES,
  fromSyntheticRun,
  parseWalk,
  replay,
  setup,
  setupFromWalk,
  withOverrides,
  type Frame,
  type Overrides,
  type SimResult,
  type SimSetup,
  type Walk,
} from '@flowgen/sim';
import { generate, PATTERN_IDS, PATTERNS, type Path, type TruthSample } from '@flowgen/synth-fixes';

// --- loading ------------------------------------------------------------------------------

export type SynthPattern = (typeof PATTERN_IDS)[number];
export const SYNTH_PATTERNS: readonly SynthPattern[] = PATTERN_IDS;

/** The Greenwich meridian marker — the anchor every package's tests use, and the CLI's. */
export const ANCHOR: LatLon = { lat: 51.4779, lon: -0.0015 };

export interface SynthSpec {
  pattern: SynthPattern;
  seed: number;
  /** Per-axis σ the generator draws noise with, metres. */
  sigmaM: number;
  /** The one agent's radius, metres. `boundary_loiter` stands on its 0.90 edge. */
  radiusM: number;
}

export const DEFAULT_SYNTH: SynthSpec = { pattern: 'boundary_loiter', seed: 7, sigmaM: 2, radiusM: 8 };

/** What is loaded: always a walk, because a synthetic run is turned into one on arrival. */
export interface Loaded {
  walk: Walk;
  sessionId: string;
  /** Ground truth, index-aligned with the session's fixes. Synthetic only. */
  truth: readonly TruthSample[] | null;
  /** One line saying what this is, for the header. */
  origin: string;
}

/** The path a pattern id names, built the way the replay CLI builds it. */
export function pathFor(spec: SynthSpec): Path {
  return spec.pattern === 'boundary_loiter'
    ? PATTERNS.boundary_loiter({ radiusM: spec.radiusM, sigmaM: spec.sigmaM })
    : PATTERNS[spec.pattern]();
}

/**
 * A seeded synthetic walk, as a `flowgen.walk.v1` walk. Going through `fromSyntheticRun`
 * rather than mapping fix rows here means the harness has one input path — a walk — and
 * the synthetic case is exactly what "Export walk" would write out and load back.
 */
export function loadSynthetic(spec: SynthSpec): Loaded {
  validSynth(spec);
  const run = generate({ path: pathFor(spec), anchor: ANCHOR, seed: spec.seed, sigma: spec.sigmaM });
  const agents = [{ id: 'a1', ...ANCHOR, radiusM: spec.radiusM, tunables: { ...DEFAULT_TUNABLES } }];
  const walk = fromSyntheticRun(run, setup(agents));
  return {
    walk,
    sessionId: run.session.id,
    truth: run.truth,
    origin: `synthetic · ${spec.pattern} · seed ${spec.seed} · σ ${spec.sigmaM} m · R ${spec.radiusM} m`,
  };
}

function validSynth(s: SynthSpec): void {
  if (!SYNTH_PATTERNS.includes(s.pattern)) throw new RangeError(`unknown pattern ${String(s.pattern)}`);
  if (!Number.isInteger(s.seed)) throw new RangeError(`seed must be an integer, got ${s.seed}`);
  if (!(Number.isFinite(s.sigmaM) && s.sigmaM > 0)) throw new RangeError(`σ must be > 0, got ${s.sigmaM}`);
  if (!(Number.isFinite(s.radiusM) && s.radiusM > 0)) throw new RangeError(`R must be > 0, got ${s.radiusM}`);
}

/** A `flowgen.walk.v1` file. `parseWalk` names the path of anything wrong with it. */
export function loadWalkText(text: string, name: string, sessionId?: string): Loaded {
  const walk = parseWalk(text);
  const s = sessionId === undefined ? walk.sessions[0] : walk.sessions.find((x) => x.id === sessionId);
  if (!s) throw new RangeError(sessionId === undefined ? `${name}: walk has no sessions` : `${name}: no session ${sessionId}`);
  if (walk.agents.length === 0) throw new RangeError(`${name}: walk has no agents to draw`);
  return { walk, sessionId: s.id, truth: null, origin: `${name} · ${s.label ?? s.id} · recorded as ${s.source}` };
}

// --- running ------------------------------------------------------------------------------

export interface Simulation {
  loaded: Loaded;
  overrides: Overrides;
  /** The setup that ran: the session's recorded setup with {@link overrides} applied. */
  setup: SimSetup;
  /** `replay(walk, { session, overrides })`, untouched. */
  result: SimResult;
  /** Wall time of the run, ms. Shown, because "re-runs in seconds" is a done-when. */
  ms: number;
}

/**
 * One run. `replay` produces the result; the setup is rebuilt alongside it only so the
 * panel can show what ran (`test/model.test.ts` checks the two agree by running it).
 */
export function simulate(loaded: Loaded, overrides: Overrides, now: () => number = () => 0): Simulation {
  const t0 = now();
  const result = replay(loaded.walk, { session: loaded.sessionId, overrides });
  const ms = now() - t0;
  return { loaded, overrides, setup: withOverrides(setupFromWalk(loaded.walk, loaded.sessionId), overrides), result, ms };
}

// --- knobs: what can be edited live -------------------------------------------------------

export type KnobGroup = 'agent' | 'pipeline' | 'earcon';

export interface Knob {
  id: string;
  group: KnobGroup;
  label: string;
  unit: string;
  step: number;
  min: number;
  /** One line: which gate reads it. */
  note: string;
  /** Value in a setup, for the focus agent. */
  read: (s: SimSetup, agentId: string) => number;
  /** This knob set to `v`, as an override. */
  write: (v: number, agentId: string) => Overrides;
}

const tunable = (k: keyof Tunables, label: string, unit: string, step: number, note: string, min = 0): Knob => ({
  id: `tunables.${k}`,
  group: 'agent',
  label,
  unit,
  step,
  min,
  note,
  read: (s, id) => agentOf(s, id).tunables[k],
  // all-agent, not per-agent: sigmaFallbackDiv is only honoured that way (sim README), and
  // the harness draws one agent anyway
  write: (v) => ({ tunables: { [k]: v } }),
});
const pipe = (k: Exclude<keyof PipelineConfig, 'sigmaFallbackDiv'>, label: string, unit: string, step: number, note: string): Knob => ({
  id: `pipeline.${k}`,
  group: 'pipeline',
  label,
  unit,
  step,
  min: 0,
  note,
  read: (s) => s.pipeline[k],
  write: (v) => ({ pipeline: { [k]: v } }),
});
const ear = (k: keyof EarconPolicy, label: string, unit: string, step: number, note: string): Knob => ({
  id: `earcon.${k}`,
  group: 'earcon',
  label,
  unit,
  step,
  min: 0,
  note,
  read: (s) => s.earcon[k],
  write: (v) => ({ earcon: { [k]: v } }),
});

/**
 * Every editable value. `tickHzActive` / `tickHzIdle` are left out on purpose: the runner
 * consumes every fix it is given and reads neither (sim README §Decisions), so a knob for
 * them would move nothing and look broken.
 */
export const KNOBS: readonly Knob[] = [
  {
    id: 'radiusM',
    group: 'agent',
    label: 'radius R',
    unit: 'm',
    step: 0.5,
    min: 0.5,
    note: 'every gate',
    read: (s, id) => agentOf(s, id).radiusM,
    write: (v, id) => ({ agents: { [id]: { radiusM: v } } }),
  },
  tunable('notifyThreshold', 'notify threshold', 'p', 0.05, 'G2 pull + earcon (doc 06: 0.35, invented)'),
  tunable('dwellMs', 'attach dwell', 'ms', 250, 'G3: p ≥ 0.90 held this long'),
  tunable('vAttachMps', 'attach speed gate', 'm/s', 0.1, 'G3: slower than this'),
  tunable('floorRatio', 'feasibility floor', 'R/σ', 0.05, 'G2 mode: auto needs R ≥ this·σ'),
  tunable('exitRatio', 'exit ratio', '×R', 0.1, 'G5: exit ring = this·R', 1),
  tunable('exitMs', 'break dwell', 'ms', 500, 'G5: held this long'),
  tunable('stepsBreak', 'break steps', 'steps', 1, 'G5: at least this many steps'),
  tunable('cooldownMs', 'cooldown', 'ms', 1000, 'G6'),
  tunable('sigmaMaxM', 'σ max', 'm', 1, 'G2 mode: unavailable above'),
  tunable('sigmaFallbackDiv', 'σ fallback divisor', '÷', 0.05, 'G1: σ = accuracy ÷ this until scatter', 0.01),
  pipe('tStillMs', 'still after', 'ms', 250, 'G1: no steps this long → freeze'),
  pipe('nScatterMin', 'scatter min', 'fixes', 1, 'G1: fixes before σ comes from scatter'),
  pipe('vFixMaxMps', 'max speed', 'm/s', 0.5, 'G0: faster is impossible'),
  pipe('vSteplessMaxMps', 'stepless max speed', 'm/s', 0.5, 'G0: faster with no steps is rejected'),
  pipe('pFixNoise', 'G0 noise allowance', 'p', 0.0005, 'G0: noise subtracted at this containment'),
  ear('cooldownMs', 'earcon cooldown', 'ms', 1000, 'ladder 3: global between chimes'),
  ear('rearmMs', 'earcon re-arm', 'ms', 60_000, 'ladder 6: per agent'),
  ear('sessionBudget', 'session budget', 'chimes', 1, 'ladder 2'),
  ear('ignoreLimit', 'ignore limit', 'chimes', 1, 'ladder 5'),
];

/**
 * The overrides that turn `base` into the edited values. Only knobs whose value differs
 * from `base` contribute, so an untouched panel is `{}` and the run is the recorded one.
 */
export function overridesFrom(
  base: SimSetup,
  agentId: string,
  edits: Readonly<Record<string, number>>,
  exitedCountsAsIgnored?: boolean,
): Overrides {
  let o: Overrides = {};
  for (const k of KNOBS) {
    const v = edits[k.id];
    if (v === undefined || !Number.isFinite(v) || v === k.read(base, agentId)) continue;
    o = merge(o, k.write(v, agentId));
  }
  if (exitedCountsAsIgnored !== undefined && exitedCountsAsIgnored !== base.exitedCountsAsIgnored) {
    o = { ...o, exitedCountsAsIgnored };
  }
  return o;
}

function merge(a: Overrides, b: Overrides): Overrides {
  const out: Overrides = { ...a };
  if (b.tunables) out.tunables = { ...a.tunables, ...b.tunables };
  if (b.pipeline) out.pipeline = { ...a.pipeline, ...b.pipeline };
  if (b.earcon) out.earcon = { ...a.earcon, ...b.earcon };
  if (b.agents) {
    const agents: Record<string, Partial<Tunables> & { radiusM?: number }> = { ...a.agents };
    for (const [id, v] of Object.entries(b.agents)) agents[id] = { ...agents[id], ...v };
    out.agents = agents;
  }
  if (b.exitedCountsAsIgnored !== undefined) out.exitedCountsAsIgnored = b.exitedCountsAsIgnored;
  return out;
}

// --- the view of one frame ----------------------------------------------------------------

export const STATE_NAMES: Readonly<Record<State, string>> = {
  idle: 'Idle',
  pulling: 'Pulling',
  attached: 'Attached',
  stretching: 'Stretching',
  cooldown: 'Cooldown',
};

export const STILL_NOTES: Readonly<Record<StillState, string>> = {
  moving: 'moving — steps in the last tStillMs; position follows the fix',
  settling: 'settling — no steps yet for tStillMs; position still follows the fix',
  frozen: 'G1 frozen — no steps for tStillMs; position is the stationary mean',
  unknown: 'unknown — no pedometer on this fix; G1 not applied',
};

export const SUPPRESSION_NOTES: Readonly<Record<SuppressedBy, string>> = {
  quiet_mode: 'quiet mode is on',
  budget: 'session budget of chimes spent',
  cooldown: 'another chime too recently (global cooldown), or outranked this tick',
  greeted: 'already attached to this agent this session',
  ignored: 'chimed and ignored ignoreLimit times',
  rearm: 'this agent chimed within rearmMs',
};

/** A gate's threshold distance at this fix's σ. Drawn as a ring; no gate reads it. */
export interface Edges {
  /** `containment(d, R, σ) ≥ 0.90` holds inside this. 0 when 0.90 is unreachable even at the anchor. */
  attachM: number;
  /** `containment(d, R, σ) ≥ notifyThreshold` holds inside this. */
  earconM: number;
  /** `containment(d, exitRatio·R, σ) ≤ 0.10` holds outside this. */
  detachM: number;
}

export interface AgentView {
  id: string;
  /** Anchor, metres about the focus agent. */
  at: Local;
  radiusM: number;
  exitRatio: number;
  exitRadiusM: number;
  notifyThreshold: number;
  state: State;
  stateName: string;
  /** Seconds since the machine entered {@link state}. */
  inStateS: number;
  mode: Mode | null;
  /** `containment(d, R, σ)` — the frame's own `p`. */
  p: number | null;
  /** `containment(d, exitRatio·R, σ)` — what G5 compares to 0.10. */
  pExit: number | null;
  dM: number | null;
  sigmaM: number | null;
  speedMps: number | null;
  /** The hold in progress, if the machine is holding: G3's dwell in `pulling`, G5's in `stretching`. */
  hold: { gate: 'G3' | 'G5'; heldS: number; needS: number; steps: number; needSteps: number | null } | null;
  edges: Edges | null;
  /** This fix's `attach_event` row for this agent, if any. */
  transition: AttachEvent | null;
}

export interface FrameView {
  i: number;
  /** Seconds since the session's first fix. */
  tS: number;
  raw: Local & { accuracyM: number; convention: string; speedMps: number | null; steps: number | null };
  estimate:
    | (Local & {
        sigmaM: number;
        sigmaSource: SigmaSource;
        still: StillState;
        nScatter: number;
        speedMps: number | null;
        steps: number;
        stepsKnown: boolean;
      })
    | null;
  rejected: Rejection | null;
  truth: (Local & { sigmaM: number; speedMps: number }) | null;
  agents: AgentView[];
  earcon: { decision: Decision; events: EarconEvent[]; outcomes: Frame['earcon']['outcomes'] };
}

/** The focus agent's anchor — the origin every drawn coordinate is measured from. */
export function originOf(sim: Simulation): LatLon {
  const a = sim.setup.agents[0];
  if (!a) throw new RangeError('no agents');
  return { lat: a.lat, lon: a.lon };
}

export function frameView(sim: Simulation, i: number): FrameView {
  const frames = sim.result.frames;
  const f = frames[i];
  if (!f) throw new RangeError(`no frame ${i} of ${frames.length}`);
  const origin = originOf(sim);
  const t0 = frames[0]!.t;
  const e = f.estimate;
  const truth = sim.loaded.truth?.[i];

  return {
    i,
    tS: (f.t - t0) / 1000,
    raw: {
      ...toLocal(origin, f.fix),
      accuracyM: f.fix.accuracyM,
      convention: f.fix.accuracyConvention,
      speedMps: f.fix.speedMps,
      steps: f.fix.stepsSincePrev,
    },
    estimate: e && {
      ...toLocal(origin, e),
      sigmaM: e.sigmaM,
      sigmaSource: e.sigmaSource,
      still: e.still,
      nScatter: e.nScatter,
      speedMps: e.speedMps,
      steps: e.stepsSincePrev,
      stepsKnown: e.stepsKnown,
    },
    rejected: f.rejected,
    truth: truth ? { x: truth.x, y: truth.y, sigmaM: truth.sigmaM, speedMps: truth.speedMps } : null,
    agents: f.agents.map((a) => {
      const ag = agentOf(sim.setup, a.agentId);
      const tun = ag.tunables;
      const exitR = tun.exitRatio * a.radiusM;
      const tick = a.tick;
      const since = enteredAt(frames, i, a.agentId);
      const hold =
        a.heldSince === null
          ? null
          : a.state === 'pulling'
            ? { gate: 'G3' as const, heldS: (f.t - a.heldSince) / 1000, needS: tun.dwellMs / 1000, steps: a.stepsHeld, needSteps: null }
            : a.state === 'stretching'
              ? { gate: 'G5' as const, heldS: (f.t - a.heldSince) / 1000, needS: tun.exitMs / 1000, steps: a.stepsHeld, needSteps: tun.stepsBreak }
              : null;
      return {
        id: a.agentId,
        at: toLocal(origin, ag),
        radiusM: a.radiusM,
        exitRatio: tun.exitRatio,
        exitRadiusM: exitR,
        notifyThreshold: tun.notifyThreshold,
        state: a.state,
        stateName: STATE_NAMES[a.state],
        inStateS: (f.t - since) / 1000,
        mode: a.mode,
        p: a.p,
        pExit: tick ? containment(tick.d, exitR, tick.sigma) : null,
        dM: tick?.d ?? null,
        sigmaM: tick?.sigma ?? null,
        speedMps: tick?.speed ?? null,
        hold,
        edges: tick ? edgesAt(a.radiusM, tun.exitRatio, tun.notifyThreshold, tick.sigma) : null,
        transition: a.transitions[0] ?? null,
      };
    }),
    earcon: { decision: f.earcon.decision, events: f.earcon.events, outcomes: f.earcon.outcomes },
  };
}

export function edgesAt(R: number, exitRatio: number, notify: number, sigma: number): Edges {
  return {
    attachM: reachOf(P_ATTACH, R, sigma),
    // a threshold edited to 0 or 1 is legal for the reducer and outside reachOf's (0, 1):
    // at 0 every distance clears it, at 1 none does
    earconM: notify <= 0 ? Infinity : notify >= 1 ? 0 : reachOf(notify, R, sigma),
    detachM: reachOf(P_DETACH, exitRatio * R, sigma),
  };
}

/** `t` of the transition that put the agent in its state at frame `i`, or the session start. */
function enteredAt(frames: readonly Frame[], i: number, agentId: string): number {
  for (let k = i; k >= 0; k--) {
    const a = frames[k]!.agents.find((x) => x.agentId === agentId);
    if (a && a.transitions.length > 0) return frames[k]!.t;
  }
  return frames[0]!.t;
}

function agentOf(s: SimSetup, id: string) {
  const a = s.agents.find((x) => x.id === id);
  if (!a) throw new RangeError(`no agent ${id}`);
  return a;
}

// --- the timeline -------------------------------------------------------------------------

export type MarkerKind = 'transition' | 'chime' | 'suppressed' | 'rejected';

export interface Marker {
  i: number;
  t: number;
  kind: MarkerKind;
  agentId: string | null;
  /** Short, for the strip. */
  label: string;
  /** One line, for the list. */
  detail: string;
}

const f2 = (x: number | null): string => (x === null ? '–' : x.toFixed(2));

/**
 * Everything worth a tick mark, read off the frames in order. Transitions are taken from
 * each frame's own `transitions` — what the frame view shows — and the test pins the
 * sequence to `run()`'s flattened `transitions`.
 */
export function markers(r: SimResult): Marker[] {
  const out: Marker[] = [];
  for (const f of r.frames) {
    if (f.rejected) {
      out.push({
        i: f.i,
        t: f.t,
        kind: 'rejected',
        agentId: null,
        label: 'G0',
        detail: `G0 rejected (${f.rejected.reason}): moved ${f2(f.rejected.distM)} m, allowance ${f2(f.rejected.allowanceM)} m, ${f2(f.rejected.vMps)} m/s`,
      });
    }
    for (const a of f.agents) {
      for (const ev of a.transitions) {
        out.push({
          i: f.i,
          t: f.t,
          kind: 'transition',
          agentId: a.agentId,
          label: ev.gate,
          detail: `${ev.gate} ${a.agentId} ${STATE_NAMES[ev.fromState]} → ${STATE_NAMES[ev.toState]} · d ${f2(ev.dM)} m · σ ${f2(ev.sigmaM)} m · p ${f2(ev.pContainment)} · ${ev.mode}`,
        });
      }
    }
    for (const e of f.earcon.events) {
      out.push(
        e.suppressedBy === null
          ? { i: f.i, t: f.t, kind: 'chime', agentId: e.agentId, label: '♪', detail: `chime ${e.agentId} · p ${f2(e.pContainment)} · σ ${f2(e.sigmaM)} m` }
          : {
              i: f.i,
              t: f.t,
              kind: 'suppressed',
              agentId: e.agentId,
              label: e.suppressedBy,
              detail: `suppressed ${e.agentId}: ${e.suppressedBy} — ${SUPPRESSION_NOTES[e.suppressedBy]} · p ${f2(e.pContainment)}`,
            },
      );
    }
  }
  return out;
}

export interface Span<T> {
  from: number;
  /** Inclusive. */
  to: number;
  value: T;
}

/** Runs of equal values, by frame index. `null` values make no span. */
export function spans<T>(values: readonly (T | null)[]): Span<T>[] {
  const out: Span<T>[] = [];
  values.forEach((v, i) => {
    const last = out.at(-1);
    if (v === null) return;
    if (last && last.value === v && last.to === i - 1) last.to = i;
    else out.push({ from: i, to: i, value: v });
  });
  return out;
}

export const stateSeries = (r: SimResult, agentIndex = 0): State[] => r.frames.map((f) => f.agents[agentIndex]!.state);
export const stillSeries = (r: SimResult): (StillState | null)[] => r.frames.map((f) => f.estimate?.still ?? null);
export const pSeries = (r: SimResult, agentIndex = 0): (number | null)[] => r.frames.map((f) => f.agents[agentIndex]!.p);

/** G5's quantity per frame: `containment(d, exitRatio·R, σ)`, with the setup that ran. */
export function pExitSeries(sim: Simulation, agentIndex = 0): (number | null)[] {
  return sim.result.frames.map((f) => {
    const a = f.agents[agentIndex]!;
    if (!a.tick) return null;
    return containment(a.tick.d, agentOf(sim.setup, a.agentId).tunables.exitRatio * a.radiusM, a.tick.sigma);
  });
}

// --- scrubbing ----------------------------------------------------------------------------

export const clampIndex = (i: number, n: number): number => (n <= 0 ? 0 : Math.min(n - 1, Math.max(0, Math.round(i))));

/** The last frame at or before `t`; 0 before the first. `ts` ascending. */
export function indexAtOrBefore(ts: readonly number[], t: number): number {
  let lo = 0;
  let hi = ts.length - 1;
  if (hi < 0 || t < ts[0]!) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ts[mid]! <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** The frame nearest to `t`. Ties go to the earlier frame. */
export function nearestIndex(ts: readonly number[], t: number): number {
  const i = indexAtOrBefore(ts, t);
  const next = ts[i + 1];
  return next !== undefined && next - t < t - ts[i]! ? i + 1 : i;
}

/** Timeline x for a time, and back. The axis is time, not index: a walk can have gaps. */
export function xOfT(t: number, t0: number, t1: number, width: number): number {
  return t1 === t0 ? 0 : ((t - t0) / (t1 - t0)) * width;
}
export function tOfX(x: number, t0: number, t1: number, width: number): number {
  return width <= 0 ? t0 : t0 + (Math.min(width, Math.max(0, x)) / width) * (t1 - t0);
}

/**
 * Playback: advance a playhead by `elapsedMs` of wall time at `speed`×, and return the new
 * playhead and the frame to show. Stops at the last frame. The playhead is a time, not an
 * index, so 1× plays a 1 Hz walk at one frame a second and a gap in a recording takes as
 * long as it took.
 */
export function advance(
  ts: readonly number[],
  playheadT: number,
  elapsedMs: number,
  speed: number,
): { playheadT: number; i: number; done: boolean } {
  const end = ts.at(-1) ?? 0;
  const next = Math.min(end, playheadT + elapsedMs * speed);
  return { playheadT: next, i: indexAtOrBefore(ts, next), done: next >= end };
}

/** Next/previous marker index from `i`, for jump-to-event keys. */
export function nextMarker(ms: readonly Marker[], i: number, dir: 1 | -1, kinds?: readonly MarkerKind[]): number | null {
  const pool = kinds ? ms.filter((m) => kinds.includes(m.kind)) : ms;
  if (dir === 1) return pool.find((m) => m.i > i)?.i ?? null;
  for (let k = pool.length - 1; k >= 0; k--) if (pool[k]!.i < i) return pool[k]!.i;
  return null;
}
