import type { Mode } from '@flowgen/attach-core';
import type { Gate, State, ThermalState } from '@flowgen/attach-state';
import type { EarconPolicy, Outcome, SuppressedBy } from '@flowgen/earcon';
import type { AccuracyConvention, PipelineConfig } from '@flowgen/fix-pipeline';
import type { SyntheticRun } from '@flowgen/synth-fixes';
import { tunablesFromColumns, tunablesToColumns, type TunableColumn } from './defaults.ts';
import { run, setup as makeSetup, withOverrides } from './sim.ts';
import type {
  FixSource,
  Overrides,
  SimAgent,
  SimFix,
  SimInit,
  SimResult,
  SimSetup,
} from './types.ts';

/**
 * `flowgen.walk.v1` — the export/import format. One file is one walk: the agents as they
 * were, and per session the raw fixes, the configuration that ran on them, and what live
 * produced. Everything a laptop needs to re-run a phone's walk, and nothing it would have
 * to fetch from a database that may have changed since (FG-31 §Recorder requirements:
 * "a replay six months later must not depend on today's database").
 *
 * ## Naming rule
 *
 * **A key that names a database column uses the column's name; every other key uses its
 * TypeScript name.** So fixes are `accuracy_m`, `steps_since_prev`; tunables are
 * `agent_bubble` columns, `dwell_ms`; events are `attach_event` / `earcon_event` columns.
 * `pipeline`, `earcon_policy` and `initial_state` have no table, so they are fix-pipeline's
 * `PipelineConfig`, earcon's `EarconPolicy` and the runner's `SimInit` verbatim — inventing
 * snake_case names for them would be a second name for one thing. The fix keys match
 * `apps/survey`'s `flowgen.survey.v1` on purpose, as the field-walk protocol asks.
 *
 * ## What it carries that the `fix` table cannot
 *
 * | file | why the table cannot | migration that would fix it |
 * | --- | --- | --- |
 * | `accuracy_convention` per session | `fix` has no such column; `accuracy_m` alone is σ × 2.45 from a browser and σ × 1.51 from Android | `fix.accuracy_convention` |
 * | `steps_since_prev: null` per fix, `steps` per session | `steps_since_prev int not null default 0`: "no pedometer" is stored as "stood still", and G1 freezes on it | drop `not null default 0` |
 * | `pipeline.sigmaFallbackDiv` per session | `agent_bubble.sigma_fallback_div` is per agent; σ is per user | move it off `agent_bubble` |
 *
 * See the README §Migration proposal. Until it lands, **a walk recorded on a phone must
 * travel as this file**, not as `fix` rows, or it replays wrong.
 *
 * Times are epoch milliseconds, as numbers — `RawFix.t` and `Tick.t` are milliseconds,
 * and a string would need parsing on every read for no gain in precision.
 */
export const WALK_SCHEMA = 'flowgen.walk.v1';

/** One `fix` row, before G0 and G1. `source` is the session's. */
export interface WalkFix {
  t: number;
  lat: number;
  lon: number;
  /** As the platform reported it, in the session's `accuracy_convention`. Never converted. */
  accuracy_m: number;
  /** `null` when the platform gave none — never 0 (FG-31). */
  speed_mps: number | null;
  /** `null` when there was no step source for this fix. Not 0: 0 means "stood still". */
  steps_since_prev: number | null;
}

/** One agent and its `agent_bubble` row, snapshotted. */
export interface WalkAgent {
  id: string;
  name: string | null;
  lat: number;
  lon: number;
  radius_m: number;
  bubble: Record<TunableColumn, number>;
}

/** One `attach_event` row, plus `t` — the table's `at` defaults to `now()`. */
export interface WalkAttachEvent {
  t: number;
  agent_id: string;
  from_state: State;
  to_state: State;
  gate: Gate;
  d_m: number;
  r_m: number;
  sigma_m: number;
  p_containment: number;
  speed_mps: number | null;
  mode: Mode;
  tunables: Record<TunableColumn, number>;
  thermal_state: ThermalState | null;
}

/** One `earcon_event` row. */
export interface WalkEarconEvent {
  agent_id: string;
  fired_at: number;
  p_containment: number;
  sigma_m: number;
  suppressed_by: SuppressedBy | null;
  outcome: Outcome | null;
}

/** FG-31's ground marks: one tap per mark, on the recorder's clock. Carried, not read. */
export interface WalkMark {
  t: number;
  mark: string;
}

/**
 * Whether the session had a step source. A **declared summary of the fixes**, checked
 * against them on import: `counted` means every fix has an integer, `absent` that every
 * fix has `null`, `partial` that both occur (a pedometer that dropped out).
 */
export type StepsPresence = 'counted' | 'absent' | 'partial';

export interface WalkSession {
  id: string;
  /** What the session was when it was recorded. A replay of it runs as `replay` regardless. */
  source: FixSource;
  /** `session.label` — FG-31's `<walk_id>/<pattern>/<variant>/<rep>`. */
  label: string | null;
  started_at: number;
  ended_at: number | null;
  accuracy_convention: AccuracyConvention;
  steps: StepsPresence;
  /** The G0/G1 config that ran live. */
  pipeline: PipelineConfig;
  earcon_policy: EarconPolicy;
  exited_counts_as_ignored: boolean;
  /** Non-default starting state, if the recorder had any (FG-31 "Initial pipeline state"). */
  initial_state: SimInit | null;
  fixes: WalkFix[];
  /** The live record, for V1. `null` for a recording that ran no reducer, such as a survey. */
  attach_events: WalkAttachEvent[] | null;
  earcon_events: WalkEarconEvent[] | null;
  marks: WalkMark[];
}

export interface Walk {
  schema: typeof WALK_SCHEMA;
  /** What wrote the file, and at which git SHA — "replay needs to know which G0/G1 ran". */
  recorder: { kind: string; sha: string | null };
  /** FG-31: the protocol version a field walk was held to. */
  protocol_sha: string | null;
  /** FG-31 §Conditions log, passed through untouched. It has no schema home yet. */
  conditions: Record<string, unknown> | null;
  agents: WalkAgent[];
  sessions: WalkSession[];
}

// ---------------------------------------------------------------------------------------
// Runner <-> file
// ---------------------------------------------------------------------------------------

/** One session to export: what ran, on what, and optionally what came out. */
export interface ExportSession {
  id: string;
  source: FixSource;
  label: string | null;
  startedAt: number;
  endedAt?: number | null;
  fixes: readonly SimFix[];
  /** The live run's result, to record as `attach_events` / `earcon_events`. */
  result?: SimResult;
  init?: SimInit;
  marks?: readonly WalkMark[];
}

/**
 * Build a walk from runner inputs. **One setup per walk**: agents and their tunables are
 * per walk, as they are per venue; the pipeline and earcon policy are recorded per session
 * so a later file format can let them differ.
 */
export function toWalk(o: {
  setup: SimSetup;
  sessions: readonly ExportSession[];
  recorder: { kind: string; sha: string | null };
  protocolSha?: string | null;
  conditions?: Record<string, unknown> | null;
  names?: Readonly<Record<string, string>>;
}): Walk {
  return {
    schema: WALK_SCHEMA,
    recorder: { ...o.recorder },
    protocol_sha: o.protocolSha ?? null,
    conditions: o.conditions ?? null,
    agents: o.setup.agents.map((a) => ({
      id: a.id,
      name: o.names?.[a.id] ?? null,
      lat: a.lat,
      lon: a.lon,
      radius_m: a.radiusM,
      bubble: tunablesToColumns(a.tunables),
    })),
    sessions: o.sessions.map((s) => exportSession(o.setup, s)),
  };
}

function exportSession(st: SimSetup, s: ExportSession): WalkSession {
  const conventions = new Set(s.fixes.map((f) => f.accuracyConvention));
  if (conventions.size > 1) {
    throw new RangeError(`toWalk: session ${s.id} mixes accuracy conventions ${[...conventions].join(', ')}`);
  }
  const wrong = s.fixes.find((f) => f.source !== s.source);
  if (wrong) throw new RangeError(`toWalk: session ${s.id} is ${s.source} but has a ${wrong.source} fix at t=${wrong.t}`);

  return {
    id: s.id,
    source: s.source,
    label: s.label,
    started_at: s.startedAt,
    ended_at: s.endedAt ?? null,
    accuracy_convention: s.fixes[0]?.accuracyConvention ?? 'w3c',
    steps: presence(s.fixes.map((f) => f.stepsSincePrev)),
    pipeline: { ...st.pipeline },
    earcon_policy: { ...st.earcon },
    exited_counts_as_ignored: st.exitedCountsAsIgnored,
    initial_state: s.init && (s.init.pipeline || s.init.earcon) ? s.init : null,
    fixes: s.fixes.map((f) => ({
      t: f.t,
      lat: f.lat,
      lon: f.lon,
      accuracy_m: f.accuracyM,
      speed_mps: f.speedMps,
      steps_since_prev: f.stepsSincePrev,
    })),
    attach_events: s.result
      ? s.result.transitions.map((e) => ({
          t: e.t,
          agent_id: e.agentId,
          from_state: e.fromState,
          to_state: e.toState,
          gate: e.gate,
          d_m: e.dM,
          r_m: e.rM,
          sigma_m: e.sigmaM,
          p_containment: e.pContainment,
          speed_mps: e.speedMps,
          mode: e.mode,
          tunables: tunablesToColumns(e.tunables),
          thermal_state: e.thermalState,
        }))
      : null,
    earcon_events: s.result
      ? s.result.earconEvents.map((e) => ({
          agent_id: e.agentId,
          fired_at: e.firedAt,
          p_containment: e.pContainment,
          sigma_m: e.sigmaM,
          suppressed_by: e.suppressedBy,
          outcome: e.outcome,
        }))
      : null,
    marks: (s.marks ?? []).map((m) => ({ ...m })),
  };
}

/** The walk's agents, as the runner takes them. */
export function agentsFromWalk(w: Walk): SimAgent[] {
  return w.agents.map((a) => ({
    id: a.id,
    lat: a.lat,
    lon: a.lon,
    radiusM: a.radius_m,
    tunables: tunablesFromColumns(a.bubble),
  }));
}

/** The setup a session ran under live: the walk's agents, the session's pipeline and policy. */
export function setupFromWalk(w: Walk, sessionId?: string): SimSetup {
  const s = session(w, sessionId);
  return makeSetup(agentsFromWalk(w), {
    pipeline: s.pipeline,
    earcon: s.earcon_policy,
    exitedCountsAsIgnored: s.exited_counts_as_ignored,
  });
}

/**
 * A session's fixes as the runner takes them. `source` defaults to `replay` — the point of
 * FG-20 — and is the only thing that differs from the fixes live consumed.
 */
export function fixesFromWalk(w: Walk, sessionId?: string, source: FixSource = 'replay'): SimFix[] {
  const s = session(w, sessionId);
  return s.fixes.map((f) => ({
    t: f.t,
    lat: f.lat,
    lon: f.lon,
    accuracyM: f.accuracy_m,
    accuracyConvention: s.accuracy_convention,
    speedMps: f.speed_mps,
    stepsSincePrev: f.steps_since_prev,
    source,
  }));
}

/**
 * Replay one session of a walk: its own agents, tunables, pipeline config and initial
 * state, `source = 'replay'`, through the one runner. With `overrides`, the same walk
 * under different thresholds — "would the new threshold have behaved better on that walk".
 */
export function replay(w: Walk, o: { session?: string; overrides?: Overrides } = {}): SimResult {
  const s = session(w, o.session);
  const base = setupFromWalk(w, s.id);
  const st = o.overrides ? withOverrides(base, o.overrides) : base;
  return run(st, fixesFromWalk(w, s.id), s.initial_state ?? {});
}

/** FG-31 V1 for one session. */
export interface V1Verdict {
  session: string;
  /** `null` when the session carries no live record to compare against. */
  ok: boolean | null;
  recorded: number;
  replayed: number;
  /** The first transition where live and replay disagree, by position in the sequence. */
  firstMismatch: {
    index: number;
    recorded: TransitionKey | null;
    replayed: TransitionKey | null;
  } | null;
}

/** What V1 compares: who, when, from what, to what, through which gate. */
export interface TransitionKey {
  t: number;
  agent_id: string;
  from_state: State;
  to_state: State;
  gate: Gate;
}

/**
 * Field-walk protocol V1: replaying a session with its own tunables reproduces the live
 * transition sequence exactly. FG-31 asks for `(from_state, to_state, gate)`; this also
 * compares `agent_id` and `t`, which can only make it stricter — a transition at the
 * right state on the wrong tick is still a replay that does not reproduce live.
 */
export function checkV1(w: Walk): V1Verdict[] {
  return w.sessions.map((s) => {
    const replayed = replay(w, { session: s.id }).transitions.map((e) => ({
      t: e.t,
      agent_id: e.agentId,
      from_state: e.fromState,
      to_state: e.toState,
      gate: e.gate,
    }));
    if (s.attach_events === null) {
      return { session: s.id, ok: null, recorded: 0, replayed: replayed.length, firstMismatch: null };
    }
    const recorded: TransitionKey[] = s.attach_events.map((e) => ({
      t: e.t,
      agent_id: e.agent_id,
      from_state: e.from_state,
      to_state: e.to_state,
      gate: e.gate,
    }));
    const n = Math.max(recorded.length, replayed.length);
    for (let i = 0; i < n; i++) {
      const a = recorded[i] ?? null;
      const b = replayed[i] ?? null;
      if (a === null || b === null || !sameKey(a, b)) {
        return {
          session: s.id,
          ok: false,
          recorded: recorded.length,
          replayed: replayed.length,
          firstMismatch: { index: i, recorded: a, replayed: b },
        };
      }
    }
    return { session: s.id, ok: true, recorded: recorded.length, replayed: replayed.length, firstMismatch: null };
  });
}

// ---------------------------------------------------------------------------------------
// Adapters from the two recordings that exist today
// ---------------------------------------------------------------------------------------

/**
 * An FG-17 synthetic run as a walk. Runs it once through the runner as `synthetic` — the
 * "live" of a synthetic session — and records the transitions, so the file is exactly
 * what a phone would have exported had it walked that path. `run.truth` is not exported:
 * no column holds ground truth, and a replay must not depend on what a phone cannot know.
 */
export function fromSyntheticRun(
  r: SyntheticRun,
  st: SimSetup,
  o: { recorderSha?: string | null } = {},
): Walk {
  const fixes: SimFix[] = r.fixes.map((f) => ({
    t: f.t,
    lat: f.lat,
    lon: f.lon,
    accuracyM: f.accuracyM,
    accuracyConvention: r.accuracyConvention,
    speedMps: f.speedMps,
    stepsSincePrev: f.stepsSincePrev,
    source: f.source,
  }));
  return toWalk({
    setup: st,
    recorder: { kind: 'synth-fixes', sha: o.recorderSha ?? null },
    sessions: [
      {
        id: r.session.id,
        source: r.session.source,
        label: r.session.label,
        startedAt: r.session.startedAt,
        endedAt: null,
        fixes,
        result: run(st, fixes),
      },
    ],
  });
}

/**
 * An `apps/survey` `flowgen.survey.v1` file as a one-session walk — today's only real
 * phone recording. It has no pedometer, so every fix is `steps_since_prev: null` and G1
 * reports `unknown` rather than freezing; as `fix` rows it would replay as a user standing
 * perfectly still, which is the hazard this format exists to avoid.
 *
 * The survey writes `accuracy_convention: "unknown"` on purpose (falsification test 2
 * decides it), so the caller must say which convention to replay under. It ran no reducer,
 * so there is no live record and V1 does not apply.
 */
export function fromSurveyFile(
  file: unknown,
  o: { agents: readonly SimAgent[]; accuracyConvention: AccuracyConvention; id: string; label?: string | null },
): Walk {
  const f = obj(file, 'survey');
  if (f.schema !== 'flowgen.survey.v1') throw new RangeError(`survey: schema must be flowgen.survey.v1, got ${String(f.schema)}`);
  const fixes: SimFix[] = arr(f.fixes, 'survey.fixes').map((x, i) => {
    const p = obj(x, `survey.fixes[${i}]`);
    const t = Date.parse(String(p.t));
    if (!Number.isFinite(t)) throw new RangeError(`survey.fixes[${i}].t is not a timestamp: ${String(p.t)}`);
    return {
      t,
      lat: num(p.lat, `survey.fixes[${i}].lat`),
      lon: num(p.lon, `survey.fixes[${i}].lon`),
      accuracyM: num(p.accuracy_m, `survey.fixes[${i}].accuracy_m`),
      accuracyConvention: o.accuracyConvention,
      speedMps: p.speed_mps === null ? null : num(p.speed_mps, `survey.fixes[${i}].speed_mps`),
      stepsSincePrev: null,
      source: 'live',
    };
  });
  const started = typeof f.started_at === 'string' ? Date.parse(f.started_at) : NaN;
  const ended = typeof f.ended_at === 'string' ? Date.parse(f.ended_at) : NaN;
  return toWalk({
    setup: makeSetup(o.agents),
    recorder: { kind: 'apps/survey', sha: null },
    conditions: { site: f.site ?? null, environment: f.environment ?? null, device: f.device ?? null },
    sessions: [
      {
        id: o.id,
        source: 'live',
        label: o.label ?? null,
        startedAt: Number.isFinite(started) ? started : (fixes[0]?.t ?? 0),
        endedAt: Number.isFinite(ended) ? ended : null,
        fixes,
      },
    ],
  });
}

// ---------------------------------------------------------------------------------------
// Text
// ---------------------------------------------------------------------------------------

/** A walk as file text. Stable: keys in declaration order, two-space indent, trailing newline. */
export function serializeWalk(w: Walk): string {
  return JSON.stringify(w, null, 2) + '\n';
}

/**
 * Text or a parsed object -> a checked {@link Walk}. Rejects any other `schema` — a `v2`
 * file is not silently read as `v1` — and every shape error names its path. The steps
 * declaration is checked against the fixes, so a file claiming `absent` that carries zeros
 * (the database's default leaking in) fails here rather than replaying as a frozen user.
 */
export function parseWalk(input: string | unknown): Walk {
  const w = obj(typeof input === 'string' ? JSON.parse(input) : input, 'walk');
  if (w.schema !== WALK_SCHEMA) {
    throw new RangeError(`walk: schema must be ${WALK_SCHEMA}, got ${JSON.stringify(w.schema)}`);
  }
  const rec = obj(w.recorder, 'walk.recorder');
  const agents = arr(w.agents, 'walk.agents').map((x, i) => parseAgent(x, `walk.agents[${i}]`));
  const ids = new Set(agents.map((a) => a.id));
  if (ids.size !== agents.length) throw new RangeError('walk.agents: duplicate id');
  const sessions = arr(w.sessions, 'walk.sessions').map((x, i) => parseSession(x, `walk.sessions[${i}]`, ids));
  if (new Set(sessions.map((s) => s.id)).size !== sessions.length) throw new RangeError('walk.sessions: duplicate id');
  return {
    schema: WALK_SCHEMA,
    recorder: { kind: str(rec.kind, 'walk.recorder.kind'), sha: nullable(rec.sha, 'walk.recorder.sha', str) },
    protocol_sha: nullable(w.protocol_sha, 'walk.protocol_sha', str),
    conditions: w.conditions === null || w.conditions === undefined ? null : obj(w.conditions, 'walk.conditions'),
    agents,
    sessions,
  };
}

function parseAgent(x: unknown, at: string): WalkAgent {
  const a = obj(x, at);
  const bubble = tunablesToColumns(tunablesFromColumns(obj(a.bubble, `${at}.bubble`)));
  return {
    id: str(a.id, `${at}.id`),
    name: nullable(a.name, `${at}.name`, str),
    lat: num(a.lat, `${at}.lat`),
    lon: num(a.lon, `${at}.lon`),
    radius_m: num(a.radius_m, `${at}.radius_m`),
    bubble,
  };
}

const SOURCES: readonly FixSource[] = ['synthetic', 'replay', 'live'];
const CONVENTIONS: readonly AccuracyConvention[] = ['w3c', 'android', 'sigma'];
const PRESENCE: readonly StepsPresence[] = ['counted', 'absent', 'partial'];
const STATES: readonly State[] = ['idle', 'pulling', 'attached', 'stretching', 'cooldown'];
const GATES: readonly Gate[] = ['G0', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6'];
const MODES: readonly Mode[] = ['auto', 'picker', 'unavailable'];
const THERMAL: readonly ThermalState[] = ['nominal', 'fair', 'serious', 'critical'];
const SUPPRESSED: readonly SuppressedBy[] = ['cooldown', 'rearm', 'greeted', 'ignored', 'budget', 'quiet_mode'];
const OUTCOMES: readonly Outcome[] = ['attached', 'approached', 'ignored', 'exited'];
const PIPELINE_KEYS: ReadonlyArray<keyof PipelineConfig> = [
  'sigmaFallbackDiv', 'vFixMaxMps', 'vSteplessMaxMps', 'pFixNoise', 'tStillMs', 'nScatterMin',
];
const POLICY_KEYS: ReadonlyArray<keyof EarconPolicy> = ['cooldownMs', 'rearmMs', 'sessionBudget', 'ignoreLimit'];

function parseSession(x: unknown, at: string, agentIds: ReadonlySet<string>): WalkSession {
  const s = obj(x, at);
  const fixes = arr(s.fixes, `${at}.fixes`).map((y, i): WalkFix => {
    const f = obj(y, `${at}.fixes[${i}]`);
    const steps = nullable(f.steps_since_prev, `${at}.fixes[${i}].steps_since_prev`, num);
    if (steps !== null && !(Number.isInteger(steps) && steps >= 0)) {
      throw new RangeError(`${at}.fixes[${i}].steps_since_prev must be null or an integer >= 0, got ${steps}`);
    }
    return {
      t: num(f.t, `${at}.fixes[${i}].t`),
      lat: num(f.lat, `${at}.fixes[${i}].lat`),
      lon: num(f.lon, `${at}.fixes[${i}].lon`),
      accuracy_m: num(f.accuracy_m, `${at}.fixes[${i}].accuracy_m`),
      speed_mps: nullable(f.speed_mps, `${at}.fixes[${i}].speed_mps`, num),
      steps_since_prev: steps,
    };
  });
  const steps = oneOf(s.steps, `${at}.steps`, PRESENCE);
  const actual = presence(fixes.map((f) => f.steps_since_prev));
  if (fixes.length > 0 && actual !== steps) {
    throw new RangeError(
      `${at}.steps says ${steps}, but the fixes are ${actual}. A file exported from the fix table ` +
        'cannot say "no pedometer" — check whether those zeros are the column default.',
    );
  }
  const agent = (v: unknown, p: string): string => {
    const id = str(v, p);
    if (!agentIds.has(id)) throw new RangeError(`${p}: no agent ${id} in walk.agents`);
    return id;
  };
  return {
    id: str(s.id, `${at}.id`),
    source: oneOf(s.source, `${at}.source`, SOURCES),
    label: nullable(s.label, `${at}.label`, str),
    started_at: num(s.started_at, `${at}.started_at`),
    ended_at: nullable(s.ended_at, `${at}.ended_at`, num),
    accuracy_convention: oneOf(s.accuracy_convention, `${at}.accuracy_convention`, CONVENTIONS),
    steps,
    pipeline: record(s.pipeline, `${at}.pipeline`, PIPELINE_KEYS),
    earcon_policy: record(s.earcon_policy, `${at}.earcon_policy`, POLICY_KEYS),
    exited_counts_as_ignored: bool(s.exited_counts_as_ignored, `${at}.exited_counts_as_ignored`),
    initial_state:
      s.initial_state === null || s.initial_state === undefined
        ? null
        : (obj(s.initial_state, `${at}.initial_state`) as SimInit),
    fixes,
    attach_events: nullable(s.attach_events, `${at}.attach_events`, (v, p) =>
      arr(v, p).map((y, i): WalkAttachEvent => {
        const e = obj(y, `${p}[${i}]`);
        const q = `${p}[${i}]`;
        return {
          t: num(e.t, `${q}.t`),
          agent_id: agent(e.agent_id, `${q}.agent_id`),
          from_state: oneOf(e.from_state, `${q}.from_state`, STATES),
          to_state: oneOf(e.to_state, `${q}.to_state`, STATES),
          gate: oneOf(e.gate, `${q}.gate`, GATES),
          d_m: num(e.d_m, `${q}.d_m`),
          r_m: num(e.r_m, `${q}.r_m`),
          sigma_m: num(e.sigma_m, `${q}.sigma_m`),
          p_containment: num(e.p_containment, `${q}.p_containment`),
          speed_mps: nullable(e.speed_mps, `${q}.speed_mps`, num),
          mode: oneOf(e.mode, `${q}.mode`, MODES),
          tunables: tunablesToColumns(tunablesFromColumns(obj(e.tunables, `${q}.tunables`))),
          thermal_state: nullable(e.thermal_state, `${q}.thermal_state`, (v, r) => oneOf(v, r, THERMAL)),
        };
      }),
    ),
    earcon_events: nullable(s.earcon_events, `${at}.earcon_events`, (v, p) =>
      arr(v, p).map((y, i): WalkEarconEvent => {
        const e = obj(y, `${p}[${i}]`);
        const q = `${p}[${i}]`;
        return {
          agent_id: agent(e.agent_id, `${q}.agent_id`),
          fired_at: num(e.fired_at, `${q}.fired_at`),
          p_containment: num(e.p_containment, `${q}.p_containment`),
          sigma_m: num(e.sigma_m, `${q}.sigma_m`),
          suppressed_by: nullable(e.suppressed_by, `${q}.suppressed_by`, (v2, r) => oneOf(v2, r, SUPPRESSED)),
          outcome: nullable(e.outcome, `${q}.outcome`, (v2, r) => oneOf(v2, r, OUTCOMES)),
        };
      }),
    ),
    marks: (s.marks === undefined ? [] : arr(s.marks, `${at}.marks`)).map((y, i) => {
      const m = obj(y, `${at}.marks[${i}]`);
      return { t: num(m.t, `${at}.marks[${i}].t`), mark: str(m.mark, `${at}.marks[${i}].mark`) };
    }),
  };
}

// ---------------------------------------------------------------------------------------

function session(w: Walk, id: string | undefined): WalkSession {
  if (id === undefined) {
    if (w.sessions.length !== 1) {
      throw new RangeError(`walk has ${w.sessions.length} sessions; name one (${w.sessions.map((s) => s.id).join(', ')})`);
    }
    return w.sessions[0]!;
  }
  const s = w.sessions.find((x) => x.id === id);
  if (!s) throw new RangeError(`walk has no session ${id}`);
  return s;
}

function presence(steps: ReadonlyArray<number | null>): StepsPresence {
  const nulls = steps.filter((x) => x === null).length;
  return nulls === 0 ? 'counted' : nulls === steps.length ? 'absent' : 'partial';
}

function sameKey(a: TransitionKey, b: TransitionKey): boolean {
  return (
    a.t === b.t &&
    a.agent_id === b.agent_id &&
    a.from_state === b.from_state &&
    a.to_state === b.to_state &&
    a.gate === b.gate
  );
}

type Rec = Record<string, unknown>;

function obj(v: unknown, at: string): Rec {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new RangeError(`${at} must be an object`);
  return v as Rec;
}
function arr(v: unknown, at: string): unknown[] {
  if (!Array.isArray(v)) throw new RangeError(`${at} must be an array`);
  return v;
}
function num(v: unknown, at: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new RangeError(`${at} must be a finite number, got ${JSON.stringify(v)}`);
  return v;
}
function str(v: unknown, at: string): string {
  if (typeof v !== 'string') throw new RangeError(`${at} must be a string, got ${JSON.stringify(v)}`);
  return v;
}
function bool(v: unknown, at: string): boolean {
  if (typeof v !== 'boolean') throw new RangeError(`${at} must be a boolean, got ${JSON.stringify(v)}`);
  return v;
}
function oneOf<T extends string>(v: unknown, at: string, allowed: readonly T[]): T {
  if (!(allowed as readonly unknown[]).includes(v)) {
    throw new RangeError(`${at} must be one of ${allowed.join(' | ')}, got ${JSON.stringify(v)}`);
  }
  return v as T;
}
function nullable<T>(v: unknown, at: string, f: (v: unknown, at: string) => T): T | null {
  return v === null ? null : f(v, at);
}
function record<K extends string>(v: unknown, at: string, keys: readonly K[]): Record<K, number> {
  const o = obj(v, at);
  const extra = Object.keys(o).filter((k) => !(keys as readonly string[]).includes(k));
  if (extra.length > 0) throw new RangeError(`${at} has unknown key ${extra.join(', ')}`);
  const out = {} as Record<K, number>;
  for (const k of keys) out[k] = num(o[k], `${at}.${k}`);
  return out;
}
