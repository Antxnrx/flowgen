# `@flowgen/sim`

The single headless runner, and the walk file it replays. **No clock, no database, no I/O.**

```
  fix ──► ingest (G0, G1) ──► tickFor, per agent ──► step (G2–G6), per agent
           fix-pipeline         fix-pipeline          attach-state
                                                          │ idle → pulling
                                                          ▼
                                                    selectEarcon (doc 06 ladder)
                                                          earcon
```

## Motive

FG-20's done-when is *identical code path to live and synthetic — the only difference is the
column value*. Four packages each promise to be the path for their own stage, and none of them
is the **chain**. Until this package every consumer wired the chain itself — the attach-state
tests, the synth-fixes tests, and next FG-19's harness and the phone's recorder — and four
wirings agree only until one of them is edited.

So the chain has one definition, `simStep`, and live, synthetic and replay are three callers of
it. `fix.source` is split off before anything reads the fix: `ingest` receives a `RawFix`, which
has no `source` field, so no stage *can* branch on it. `test/replay.test.ts` runs each FG-17
pattern under all three values and asserts the frames are identical once `source` is masked.

The payoff, in the ticket's words: doc 06's notify threshold of 0.35 is invented, not measured.
Without replay each candidate threshold costs a new walk. With it, one walk tests every
threshold — `run(withOverrides(setup, { tunables: { notifyThreshold: x } }), fixes)` per `x`.

## API

```ts
// the runner
simStep(state: SimState, fix: SimFix, setup: SimSetup): { state: SimState; frame: Frame }
run(setup: SimSetup, fixes: readonly SimFix[], init?: SimInit): SimResult
initialSimState(setup: SimSetup, t0: number, init?: SimInit): SimState
setup(agents: readonly SimAgent[], rest?: Partial<Omit<SimSetup, 'agents'>>): SimSetup
withOverrides(setup: SimSetup, o: Overrides): SimSetup

// the walk file
parseWalk(text | object): Walk          serializeWalk(w: Walk): string
replay(w: Walk, { session?, overrides? }): SimResult
checkV1(w: Walk): V1Verdict[]           // FG-31 V1: does replay reproduce live?
toWalk({ setup, sessions, recorder, protocolSha?, conditions?, names? }): Walk
fromSyntheticRun(run: SyntheticRun, setup: SimSetup): Walk
fromSurveyFile(file, { agents, accuracyConvention, id, label? }): Walk
setupFromWalk(w, session?) · fixesFromWalk(w, session?, source = 'replay') · agentsFromWalk(w)

// defaults
DEFAULT_TUNABLES        // agent_bubble defaults, as Tunables — every value an attach-core import
TUNABLE_COLUMNS         // Tunables key -> agent_bubble column, pinned against the migration
```

### Inputs

```ts
SimFix   = RawFix & { source: 'synthetic' | 'replay' | 'live' }   // RawFix is fix-pipeline's
SimAgent = { id, lat, lon, radiusM, tunables: Tunables }           // Tunables is attach-state's
SimSetup = { agents, pipeline: PipelineConfig, earcon: EarconPolicy, exitedCountsAsIgnored }
Overrides = { tunables?, agents?: { [id]: Partial<Tunables> & { radiusM? } },
              pipeline?, earcon?, exitedCountsAsIgnored? }
```

### The frame — what FG-19 draws

One per input fix, rejected or not, so `frames[i]` is always `fixes[i]`.

```ts
interface Frame {
  i: number; t: number; source: FixSource; fix: SimFix;
  estimate: Estimate | null;   // lat, lon, sigmaM, sigmaSource ('scatter' | 'fallback'),
                               // still ('moving' | 'settling' | 'frozen' | 'unknown'),
                               // nScatter, speedMps, stepsSincePrev, stepsKnown
  rejected: Rejection | null;  // G0: reason ('impossible' | 'stepless'), distM, allowanceM, vMps
  agents: AgentFrame[];        // setup.agents order
  earcon: EarconFrame;
}
interface AgentFrame {
  agentId: string; radiusM: number;
  tick: AgentTick | null;      // { t, d, sigma, speed, stepsSincePrev } as given to step
  p: number | null;            // containment(d, R, σ) — the live number
  mode: Mode | null;           // auto | picker | unavailable
  state: State;                // after this fix
  heldSince: number | null;    // AttachState.heldSince after this fix: G3's / G5's dwell clock
  stepsHeld: number;           // AttachState.stepsHeld after this fix: steps toward stepsBreak
  transitions: AttachEvent[];  // 0 or 1 attach_event rows
}
interface EarconFrame {
  candidates: string[];        // agents that entered pulling on this fix
  decision: Decision;          // chime | suppressed (one reason) | none
  events: EarconEvent[];       // one row per candidate, incl. suppressed_by
  outcomes: OutcomeResolution[]; // earlier chimes resolved on this fix
}
```

`SimResult` is `{ frames, transitions, earconEvents, final, warnings }`: transitions flattened
with `t` and `i` (the `attach_event` row has no time of its own — `at` defaults to `now()`),
earcon rows flattened with `outcome` filled in, the final state to resume from, and warnings.

**For FG-19.** Scrubbing is `run` once and index `frames`. Editing a tunable live is
`run(withOverrides(setup, o), fixes)` again — a 20-minute walk at 1 Hz is 1,200 steps, and
the determinism test runs all five patterns (2,082 fixes) three times over, plus a JSON round
trip, in about 200 ms on a laptop. The runner is pure, so the harness never needs to undo anything.

## Decisions the runner makes, because nothing under it does

| question | answer | why |
| --- | --- | --- |
| Which agents are earcon candidates? | Those that made `idle → pulling` on this fix | `@flowgen/earcon` README §What a candidate should be: one row per *entry*, not per in-band agent per second |
| What feeds `recordOutcome`? | Every transition into `attached` → `attached`. A chimed agent's `pulling → idle` without attaching → `exited` | `recordOutcome`'s own instruction for `attached`; FG-18 README names the withdrawal case `exited` |
| Does `exited` count toward ignore-decay? | Off by default; `exitedCountsAsIgnored: true` turns it on | Doc 06 says ignored is "chimed, never approached", FG-18 leaves it open. A switch, so FG-33 can settle it by sweep rather than by this package guessing. **With the default, `IGNORE_LIMIT` never fires in a run** |
| A G0-rejected fix? | A frame with `rejected` set, no tick, no agent stepped | There is no position to step with, and every timer in `step` is a difference of `t`, so nothing is lost |
| Tick rate? | Every fix is a tick | `tickHzActive`/`tickHzIdle` instruct whatever *produces* fixes. A replay must consume exactly what live consumed |
| `sigmaFallbackDiv` override | `tunables.sigmaFallbackDiv` also sets `pipeline.sigmaFallbackDiv`; a per-agent value is a warning | σ is per user (FG-38). Changing only the column would change the logged snapshot and nothing else |

**Not here:** candidate arbitration (doc 02 §Resolving multiple candidates) — each agent's machine
runs alone, so two can be `attached` at once. No ticket builds the arbiter yet.

## `flowgen.walk.v1` — the export/import format

One file is one walk: the agents as they were, and per session the raw fixes, the configuration
that ran on them, and what live produced. Defined by the TypeScript types in `src/walk.ts`
(`Walk`, `WalkSession`, `WalkFix`, …) and enforced by `parseWalk`, which names the path of every
error. There is deliberately no separate JSON Schema file: it would be a second statement of the
same shape, and doc 08 Invariant C would then need a test pinning the two together.

```jsonc
{
  "schema": "flowgen.walk.v1",
  "recorder": { "kind": "synth-fixes", "sha": null },   // which G0/G1 ran
  "protocol_sha": null,                                 // FG-31: which criteria
  "conditions": null,                                   // FG-31 §Conditions log, passed through
  "agents": [{
    "id": "a1", "name": null, "lat": 51.4779, "lon": -0.0015, "radius_m": 8,
    "bubble": { "floor_ratio": 2.15, "exit_ratio": 1.6, "dwell_ms": 2500, /* …all 12 columns */ }
  }],
  "sessions": [{
    "id": "…", "source": "live", "label": "walk-1/straight_approach/stop_at_anchor/3",
    "started_at": 1767225600000, "ended_at": null,       // epoch ms
    "accuracy_convention": "w3c",                        // ← the fix table cannot say this
    "steps": "counted",                                  // counted | absent | partial
    "pipeline": { "sigmaFallbackDiv": 2.45, "vFixMaxMps": 10, /* … */ },
    "earcon_policy": { "cooldownMs": 20000, "rearmMs": 2700000, "sessionBudget": 5, "ignoreLimit": 2 },
    "exited_counts_as_ignored": false,
    "initial_state": null,                               // FG-31 "Initial pipeline state"
    "fixes": [{ "t": 1767225600000, "lat": 51.47785, "lon": -0.00151, "accuracy_m": 4.9,
                "speed_mps": 1.38, "steps_since_prev": 2 }],   // ← null = no pedometer
    "attach_events": [{ "t": …, "agent_id": "a1", "from_state": "idle", "to_state": "pulling",
                        "gate": "G2", "d_m": …, "r_m": 8, "sigma_m": …, "p_containment": …,
                        "speed_mps": …, "mode": "auto", "tunables": { /* columns */ },
                        "thermal_state": null }],        // the live record, for V1; null if none
    "earcon_events": [{ "agent_id": "a1", "fired_at": …, "p_containment": …, "sigma_m": …,
                        "suppressed_by": null, "outcome": "attached" }],
    "marks": [{ "t": …, "mark": "stop" }]                // FG-31 ground marks
  }]
}
```

**Naming rule.** A key that names a database column uses the column's name; every other key
uses its TypeScript name. Fixes, `bubble`, `attach_events` and `earcon_events` are column names —
`test/columns-match-db.test.ts` reads the migration as text and pins all four in both directions.
`pipeline`, `earcon_policy` and `initial_state` have no table, so they are `PipelineConfig`,
`EarconPolicy` and `SimInit` verbatim. Fix keys match `apps/survey`'s `flowgen.survey.v1`, as the
field-walk protocol asked.

**Versioning.** `schema` is exact-matched: `parseWalk` refuses `flowgen.walk.v2` rather than
reading it as v1. A change that an old reader would misread — a renamed key, a new required key,
a changed unit — is `v2`. Adding an optional key that v1 readers may ignore is not, but v1's
parser is strict about known objects (`bubble`, `pipeline`, `earcon_policy`) on purpose: an
unknown tunable in a file is a tunable this code would silently not apply.

**What it carries that the `fix` table cannot.** This is why, until the migration below lands,
a phone-recorded walk must travel as this file and not as `fix` rows:

| file | table | what goes wrong without it | shown by |
| --- | --- | --- | --- |
| `steps_since_prev: null`, `steps: "absent"` | `int not null default 0` | "No pedometer" becomes "stood still"; G1 freezes a walking user at the mean of where they have been | `walk.test.ts` §why steps must be nullable |
| `accuracy_convention` | no column | The same `accuracy_m` is σ × 2.45 from a browser and σ × 1.51 from Android — 1.62× different σ | `walk.test.ts` §why the convention must travel |
| `pipeline.sigmaFallbackDiv` per session | `agent_bubble.sigma_fallback_div`, per agent | A per-user quantity stored per agent; the runner warns and uses the session's | `sim.test.ts` §sigmaFallbackDiv |

`parseWalk` also refuses a file that declares `steps: "absent"` but carries zeros — exactly what
an export from today's `fix` table would produce.

**Where FG-31's walk envelope lives.** The protocol asked FG-20 to decide whether marks and
conditions become a `walk` table, a `session.meta jsonb`, or stay in the file. **They stay in the
file for v1.** Their only consumer is scoring, which reads files; a table now would be designed
before the walk recorder that writes it exists. The optional per-tick live trace FG-31 lists is
not in v1 either: `checkV1` reports the first mismatching transition, and `run` regenerates every
frame, so the trace would only matter if the recorder's pipeline differed from this one — which
is the bug V1 exists to catch.

## The CLI

```bash
# replay a walk file, with overrides; prints transitions and earcon decisions
npm run replay --workspace @flowgen/sim -- walk.json --set dwell_ms=4000 --set earcon.sessionBudget=3

# one walk, every threshold
npm run replay --workspace @flowgen/sim -- walk.json --sweep notifyThreshold=0.2,0.35,0.5,0.7

# no walk yet? a synthetic one, optionally written out as a walk file
npm run replay --workspace @flowgen/sim -- --synth tangential_pass --seed 7 --write walk.json
```

Keys: a tunable by name or column (`dwellMs`, `dwell_ms`), `pipeline.<key>`, `earcon.<key>`,
`agent.<id>.<tunable>`, `radius.<id>`, `exitedCountsAsIgnored`. Every run prints the V1 verdict
first, against the recorded setup, so a sweep on a walk that does not replay is visibly invalid.

```
$ npm run replay --silent --workspace @flowgen/sim -- --synth walk_away_return --seed 7
walk     synth-fixes · session cddfa233-… (synthetic/walk_away_return/full/7) · recorded as synthetic
fixes    133 · accuracy w3c · steps counted · agents a1 R=8
V1       ok — replay reproduces all 11 live transitions
override none — the recorded setup

transitions
      t s     i  agent   from        →  to          gate      d      σ      p  mode
    0.0     0  a1      idle        →  pulling     G2      5.80   2.00   0.83  auto
    4.0     4  a1      pulling     →  attached    G3      1.51   2.00   1.00  auto
   36.0    36  a1      attached    →  stretching  G4     11.53   2.00   0.03  auto
   46.0    46  a1      stretching  →  cooldown    G5     22.71   2.00   0.00  auto
   66.0    66  a1      cooldown    →  idle        G6     40.60   2.00   0.00  auto
   …
earcon
      t s     i  agent        p      σ  decision            outcome
    0.0     0  a1        0.83   2.00  CHIME               attached
   94.0    94  a1        0.61   2.00  suppressed:greeted  -
```

## Migration proposal — `db/003_*`, not written here

Not needed for FG-20's done-when — the file format carries all three gaps — so not written. The
proposal, for whoever owns FG-14's tables (`002` is FG-30's):

```sql
-- db/003_replay_fidelity.up.sql
begin;
alter table fix
  alter column steps_since_prev drop not null,
  alter column steps_since_prev drop default,         -- null = no step source; 0 = stood still
  add column accuracy_convention text not null        -- phase 1 has no rows to backfill
    check (accuracy_convention in ('w3c', 'android', 'sigma'));
alter table session
  add column sigma_fallback_div real null check (sigma_fallback_div > 0);  -- null = default
-- Needs Anton: attach-state's Tunables mirrors agent_bubble, and this makes it eleven.
alter table agent_bubble drop column sigma_fallback_div;
commit;
```

Once it lands, `synth-fixes`' `rows-match-db.test.ts` fails until `FixRow` writes the new
column, which is the point. `walk.v1` keeps working unchanged; an export from the database
becomes lossless.

## Layout

| path | what |
| --- | --- |
| `src/sim.ts` | `simStep`, `run`, `initialSimState`, `setup`, `withOverrides` |
| `src/walk.ts` | `flowgen.walk.v1`: types, `parseWalk`, `serializeWalk`, `toWalk`, `replay`, `checkV1`, the synth and survey adapters |
| `src/types.ts` | `SimFix`, `SimAgent`, `SimSetup`, `Frame`, `SimResult`, … |
| `src/defaults.ts` | `DEFAULT_TUNABLES`, `TUNABLE_COLUMNS` |
| `test/replay.test.ts` | FG-20's done-when, one test per clause |
| `test/walk.test.ts` | the format: every pattern round-trips, what it refuses, why steps and convention must travel |
| `test/sim.test.ts` | the frame contract, earcon candidates and outcomes, overrides |
| `test/columns-match-db.test.ts` | the file's column names against the migration, as text |
| `tools/replay.ts` | the CLI |

```bash
npm test --workspace @flowgen/sim
npm run typecheck          # from the repo root
```

## Sources

- FG-20, FG-19 (the harness that imports this), FG-31 `docs/protocols/field-walk.md` (V1, the
  walk envelope, §Recorder requirements)
- [`docs/05-data-model-and-contracts.md`](../../docs/05-data-model-and-contracts.md) §Phase 1 is
  implementable from here — "same table, same code path, one column different"
- [`docs/02-bubble-attachment-spec.md`](../../docs/02-bubble-attachment-spec.md) G6 (the order)
- [`docs/06-ambient-presence-and-earcons.md`](../../docs/06-ambient-presence-and-earcons.md)
  §Suppression policy, §Schema addition
- `@flowgen/fix-pipeline` README §What the `fix` table cannot carry
