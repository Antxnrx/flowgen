import { containment, mode as modeOf } from '@flowgen/attach-core';
import { initial as attachInitial, step, type AttachEvent, type AttachState } from '@flowgen/attach-state';
import {
  DEFAULT_POLICY,
  initialEarconState,
  recordOutcome,
  selectEarcon,
  type Candidate,
  type EarconState,
  type Outcome,
} from '@flowgen/earcon';
import { DEFAULT_CONFIG, ingest, initial as pipelineInitial, tickFor } from '@flowgen/fix-pipeline';
import type {
  AgentFrame,
  Frame,
  OutcomeResolution,
  Overrides,
  SimAgent,
  SimFix,
  SimInit,
  SimResult,
  SimSetup,
  SimState,
  TimedTransition,
} from './types.ts';

/**
 * The single headless runner. Every per-fix stage, in doc 02 G6's order, as one pure
 * function: `simStep(state, fix, setup) -> { state, frame }`.
 *
 * ```
 *   fix ──► ingest (G0, G1) ──► tickFor, per agent ──► step (G2–G6), per agent
 *                                                          │
 *                       idle → pulling transitions ──► selectEarcon (doc 06 ladder)
 * ```
 *
 * ## Motive
 *
 * FG-20's done-when is "identical code path to live and synthetic — the only difference is
 * the column value". Four packages each promised to be that path for their own stage; none
 * of them is the *chain*. Until this file every consumer wired the chain itself — the
 * attach-state tests, the synth-fixes tests, and next FG-19's harness and the phone — and
 * four wirings agree only until one of them is edited. So the chain has one definition,
 * here, and live, synthetic and replay are three callers of it.
 *
 * `fix.source` is split off before anything reads the fix: `ingest` is handed a `RawFix`,
 * which has no `source` field, so no stage *can* branch on it. It reappears only on the
 * frame, as a label.
 *
 * ## What it decides, because nothing upstream does
 *
 * - **Earcon candidates** are the agents whose machine made `idle → pulling` on this fix,
 *   the caller `@flowgen/earcon`'s README names as intended: one row per *entry* into a
 *   bubble, not one per in-band agent per second.
 * - **Earcon outcomes.** Every transition into `attached` is fed back as `attached` (it
 *   makes the agent `greeted`, chimed or not — `recordOutcome`'s own instruction). A chimed
 *   agent that falls back `pulling → idle` without attaching resolves its chime as
 *   `exited`, or as `ignored` with `exitedCountsAsIgnored` — doc 06 and FG-18 disagree
 *   on which, and `SimSetup` says why it is a switch.
 * - **Rejected fixes** produce a frame with no tick. No agent machine is stepped: there is
 *   no position to step it with, and every timer in `step` is a difference of `t`, so
 *   nothing is lost by skipping — the next accepted fix sees the elapsed time.
 *
 * ## What it does not decide
 *
 * - **Tick rate.** Every fix it is given is a tick. `tickHzActive` / `tickHzIdle` are
 *   instructions to whatever *produces* fixes — the phone's location request, or
 *   synth-fixes' `tickHz` — and a replay must consume exactly the fixes live consumed.
 * - **Candidate arbitration** (doc 02 §Resolving multiple candidates). Each agent's machine
 *   runs independently, so two can be `attached` at once; picking the winner is a layer
 *   above, and no ticket has built it yet.
 */
export function simStep(prev: SimState, fix: SimFix, setup: SimSetup): { state: SimState; frame: Frame } {
  const { source, ...raw } = fix;
  const r = ingest(prev.pipeline, raw, setup.pipeline);

  if (r.estimate === null) {
    return {
      state: { ...prev, pipeline: r.state, i: prev.i + 1 },
      frame: {
        i: prev.i,
        t: fix.t,
        source,
        fix,
        estimate: null,
        rejected: r.rejected,
        agents: setup.agents.map((a) => {
          const m = machine(prev, a.id);
          return {
            agentId: a.id,
            radiusM: a.radiusM,
            tick: null,
            p: null,
            mode: null,
            state: m.state,
            heldSince: m.heldSince,
            stepsHeld: m.stepsHeld,
            transitions: [],
          };
        }),
        earcon: { candidates: [], decision: { kind: 'none' }, events: [], outcomes: [] },
      },
    };
  }

  const est = r.estimate;
  const agents: Record<string, AttachState> = { ...prev.agents };
  const frames: AgentFrame[] = [];
  const moved: Array<{ agent: SimAgent; ev: AttachEvent }> = [];

  for (const a of setup.agents) {
    const tick = tickFor(est, a);
    const res = step(machine(prev, a.id), tick, { id: a.id, radiusM: a.radiusM }, a.tunables);
    agents[a.id] = res.state;
    for (const ev of res.events) moved.push({ agent: a, ev });
    frames.push({
      agentId: a.id,
      radiusM: a.radiusM,
      tick,
      p: containment(tick.d, a.radiusM, tick.sigma),
      mode: modeOf(a.radiusM, tick.sigma, a.tunables.floorRatio, a.tunables.sigmaMaxM),
      state: res.state.state,
      heldSince: res.state.heldSince,
      stepsHeld: res.state.stepsHeld,
      transitions: res.events,
    });
  }

  // Outcomes first. An agent makes at most one transition per fix, so none of these can be
  // an agent that is also a candidate below — resolving first changes nothing but reading.
  let earcon: EarconState = prev.earcon;
  const pending: Record<string, number> = { ...prev.pendingChimes };
  const outcomes: OutcomeResolution[] = [];
  const resolve = (agentId: string, outcome: Outcome): void => {
    earcon = recordOutcome(earcon, agentId, outcome);
    const firedAt = pending[agentId];
    if (firedAt !== undefined) {
      outcomes.push({ agentId, firedAt, outcome });
      delete pending[agentId];
    }
  };
  for (const { agent, ev } of moved) {
    if (ev.toState === 'attached') resolve(agent.id, 'attached');
    else if (ev.fromState === 'pulling' && ev.toState === 'idle' && pending[agent.id] !== undefined) {
      resolve(agent.id, setup.exitedCountsAsIgnored ? 'ignored' : 'exited');
    }
  }

  const candidates: Candidate[] = moved
    .filter(({ ev }) => ev.fromState === 'idle' && ev.toState === 'pulling')
    .map(({ agent, ev }) => ({
      agentId: agent.id,
      p: ev.pContainment,
      sigma: ev.sigmaM,
      notifyThreshold: agent.tunables.notifyThreshold,
    }));
  const sel = selectEarcon(candidates, fix.t, earcon, setup.earcon);
  if (sel.decision.kind === 'chime') pending[sel.decision.agentId] = fix.t;

  return {
    state: { pipeline: r.state, agents, earcon: sel.state, pendingChimes: pending, i: prev.i + 1 },
    frame: {
      i: prev.i,
      t: fix.t,
      source,
      fix,
      estimate: est,
      rejected: null,
      agents: frames,
      earcon: {
        candidates: candidates.map((c) => c.agentId),
        decision: sel.decision,
        events: sel.events,
        outcomes,
      },
    },
  };
}

/** The state a session starts in. `t0` seeds each agent machine's `since`. */
export function initialSimState(setup: SimSetup, t0: number, init: SimInit = {}): SimState {
  const agents: Record<string, AttachState> = {};
  for (const a of setup.agents) agents[a.id] = attachInitial(t0);
  return {
    pipeline: init.pipeline ?? pipelineInitial(),
    agents,
    earcon: init.earcon ?? initialEarconState(),
    pendingChimes: {},
    i: 0,
  };
}

/**
 * A whole sequence of fixes through {@link simStep}. Pure and deterministic: the same
 * setup and fixes give `deepEqual` results, every time — `test/replay.test.ts` holds it to
 * that. Cheap enough to call once per candidate threshold: a 20-minute walk at 1 Hz is
 * 1,200 steps.
 */
export function run(setup: SimSetup, fixes: readonly SimFix[], init: SimInit = {}): SimResult {
  let s = initialSimState(setup, fixes[0]?.t ?? 0, init);
  const frames: Frame[] = [];
  for (const f of fixes) {
    const r = simStep(s, f, setup);
    s = r.state;
    frames.push(r.frame);
  }

  const transitions: TimedTransition[] = [];
  const resolved = new Map<string, Outcome>();
  for (const fr of frames) {
    for (const a of fr.agents) for (const ev of a.transitions) transitions.push({ ...ev, t: fr.t, i: fr.i });
    for (const o of fr.earcon.outcomes) resolved.set(key(o.agentId, o.firedAt), o.outcome);
  }
  const earconEvents = frames.flatMap((fr) =>
    fr.earcon.events.map((e) => ({
      ...e,
      outcome: e.suppressedBy === null ? (resolved.get(key(e.agentId, e.firedAt)) ?? null) : e.outcome,
      i: fr.i,
    })),
  );

  return { frames, transitions, earconEvents, final: s, warnings: warnings(setup) };
}

/**
 * A setup from agents, with every other field at its documented default: fix-pipeline's
 * `DEFAULT_CONFIG`, earcon's `DEFAULT_POLICY`, and `exitedCountsAsIgnored: false`.
 */
export function setup(
  agents: readonly SimAgent[],
  rest: Partial<Omit<SimSetup, 'agents'>> = {},
): SimSetup {
  const seen = new Set<string>();
  for (const a of agents) {
    if (seen.has(a.id)) throw new RangeError(`setup: agent ${a.id} appears twice`);
    seen.add(a.id);
    if (!(Number.isFinite(a.radiusM) && a.radiusM > 0)) {
      throw new RangeError(`setup: agent ${a.id} radiusM must be finite and > 0, got ${a.radiusM}`);
    }
  }
  return {
    agents: agents.map((a) => ({ ...a, tunables: { ...a.tunables } })),
    pipeline: { ...DEFAULT_CONFIG, ...rest.pipeline },
    earcon: { ...DEFAULT_POLICY, ...rest.earcon },
    exitedCountsAsIgnored: rest.exitedCountsAsIgnored ?? false,
  };
}

/**
 * The same setup with some values changed. **This is the sweep primitive**: one walk,
 * `run(withOverrides(s, { tunables: { notifyThreshold: x } }), fixes)` per candidate `x`.
 *
 * One coupling, deliberate. `sigmaFallbackDiv` is an `agent_bubble` column, but σ is
 * decided once per user, before any agent is scored, so fix-pipeline reads only
 * `pipeline.sigmaFallbackDiv` and `step` reads the column not at all (FG-38 README §What
 * the `fix` table cannot carry). An override that changed only the column would change
 * the `attach_event.tunables` snapshot and nothing else — a log that lies about what ran.
 * So `tunables.sigmaFallbackDiv` also sets `pipeline.sigmaFallbackDiv`, unless the
 * override sets that explicitly. A *per-agent* value cannot be honoured and is reported
 * by {@link run} as a warning instead.
 */
export function withOverrides(s: SimSetup, o: Overrides): SimSetup {
  const unknown = Object.keys(o.agents ?? {}).filter((id) => !s.agents.some((a) => a.id === id));
  if (unknown.length > 0) throw new RangeError(`withOverrides: no agent ${unknown.join(', ')}`);

  const div = o.pipeline?.sigmaFallbackDiv ?? o.tunables?.sigmaFallbackDiv;
  return {
    agents: s.agents.map((a) => {
      const { radiusM, ...own } = o.agents?.[a.id] ?? {};
      return {
        ...a,
        radiusM: radiusM ?? a.radiusM,
        tunables: { ...a.tunables, ...o.tunables, ...own },
      };
    }),
    pipeline: { ...s.pipeline, ...o.pipeline, ...(div === undefined ? {} : { sigmaFallbackDiv: div }) },
    earcon: { ...s.earcon, ...o.earcon },
    exitedCountsAsIgnored: o.exitedCountsAsIgnored ?? s.exitedCountsAsIgnored,
  };
}

function warnings(s: SimSetup): string[] {
  return s.agents
    .filter((a) => a.tunables.sigmaFallbackDiv !== s.pipeline.sigmaFallbackDiv)
    .map(
      (a) =>
        `agent ${a.id}: agent_bubble.sigma_fallback_div = ${a.tunables.sigmaFallbackDiv}, but σ is ` +
        `per user and the pipeline used ${s.pipeline.sigmaFallbackDiv}. The column is per agent ` +
        'for a per-user quantity (FG-38 README); its value here is recorded, not applied.',
    );
}

function machine(s: SimState, agentId: string): AttachState {
  const m = s.agents[agentId];
  if (m === undefined) throw new RangeError(`simStep: no state for agent ${agentId}; was it added after initialSimState?`);
  return m;
}

const key = (agentId: string, firedAt: number): string => `${agentId}@${firedAt}`;
