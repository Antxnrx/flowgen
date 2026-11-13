# `@flowgen/harness`

M2's visible box. One agent at a fixed point, one walk, every number the state machine
decided on, scrubbable. **It draws `@flowgen/sim` frames and computes nothing the runner
decides.**

```bash
npm run harness            # from the repo root → http://127.0.0.1:8090
```

No build step and no dependency outside the workspace. Edit any package, reload the page.

## Motive

Doc 09's M2 exit criterion: *Anton scrubs a recorded track and watches the bubble stretch
and break*, and in G6, *scrub to the moment it detached and tell me which gate fired*. The
maths under it — containment, the G5 reducer, G0/G1, the earcon ladder — is tested, but a
test says whether a number is right, not whether the behaviour is the one wanted. That is a
judgement a person makes by watching, and this is what they watch.

FG-19 adds one constraint that shapes everything: **σ must be drawn, not just used.** The
idea the project rests on (doc 02 G1) is that the bubble *is* the uncertainty. A simulator
that draws R and a dot shows a distance test — the model doc 02 spent two corrections
replacing. So the estimate is drawn as its 1σ disc, the gate edges are drawn *at this fix's
σ*, and you can watch the attach zone shrink as σ grows.

## What it shows

| where | what | from |
| --- | --- | --- |
| box | agent anchor, **R** (solid, coloured by state), **exit ring** `exitRatio·R` (long dash) | `setup.agents`, after overrides |
| box | **estimate** with its **1σ** disc, labelled with σ's source (`scatter` / `fallback`), and a dashed **2.15σ** ring — where 90% of fixes land for a 2-D Gaussian, the same 90% the attach gate asks | `frame.estimate` |
| box | the **raw fix**, with a dashed line to the estimate — that line *is* G1 pulling the position back to the stationary mean. A G0-rejected fix is a red ✗; off the box, it is pinned to the edge with its true distance | `frame.fix`, `frame.rejected` |
| box | **ground truth** (white diamond and trail), synthetic only | `SyntheticRun.truth` |
| box | three dotted rings: where `p ≥ 0.90` (attach), `p ≥ notifyThreshold` (pull and earcon) and `p_exit ≤ 0.10` (detach) hold **at this fix's σ** | `reachOf`, a drawing aid — no gate reads a distance |
| right | the state **by name** — Idle, Pulling, Attached, Stretching, Cooldown (attach-state's five) — time in state, mode | `agent.state`, `agent.mode` |
| right | **p** live, against 0.90 and the notify threshold; **p_exit** against 0.10 | `agent.p`; `containment(d, exitRatio·R, σ)` |
| right | the **hold in progress**: `G3 hold 2.0 of 2.5 s`, `G5 hold 3.0 of 5.0 s · 8 of 8 steps` | `agent.heldSince`, `agent.stepsHeld` |
| right | G1's state (`moving`, `settling`, `frozen`, `unknown`), speed, steps, and this fix's transition and earcon decision | `estimate.still`, `transitions`, `earcon` |
| timeline | state band; G1 band (bright = frozen); **p** and **p_exit** against all three thresholds | every frame |
| timeline | markers: transitions (coloured by target state), chimes (●), **suppressed chimes with their reason** (○ + `greeted`, `rearm`, …), G0 rejections (✗) | `markers()` |
| right | the same events as a list, each with its numbers; click to jump | `markers()` |
| header | **V1**: does replaying this walk reproduce the transitions it recorded? (FG-31) | `checkV1` |

## Using it

- **Source.** *synthetic*: pick a FG-17 pattern, seed, σ and R — `boundary_loiter` stands on the
  0.90 edge for that R and σ. *walk file*: any `flowgen.walk.v1`, by picker or drag-and-drop,
  with a session selector for multi-session files. *export walk* writes the current one out, so
  a synthetic case can be handed to the CLI or to someone else.
- **Scrub.** Drag or click the timeline. `←` `→` step (shift: ten), `space` plays (1×–30×, in
  walk time, so a gap in a recording takes as long as it took), `[` `]` jump between events,
  `Home` `End`. The URL carries the synthetic spec and the frame — a view is a link.
- **Tune.** Every tunable the runner reads is a field. An edit builds `Overrides` and calls
  `replay` again (~50 ms for a 20-minute walk); the playhead stays where it was, the panel
  counts transitions, attaches, stretches, detaches, chimes, suppressions, G0 rejections and
G1-frozen fixes against the recorded setup's (`transitions   N   was M`). `tickHzActive` / `tickHzIdle` have no field: the runner
  reads neither (sim README §Decisions), so a field for them would move nothing.

A quick demonstration of why G1 is "the highest value gate": load `boundary_loiter`, then set
*still after* (`pipeline.tStillMs`) to `600000`, so G1 cannot freeze for ten minutes.
Transitions go from 2 to 92. For the first 108 s the loiterer flickers Pulling ↔ Idle and the
earcon ladder suppresses eight re-entries as `rearm`; then one lucky run of fixes holds the G3
dwell and it attaches, and from there the audio would thin and recover 37 times — Attached ↔
Stretching — until G1 freezes at 600 s and the machine goes quiet. No detach in any of it:
G5's step floor holds, exactly as doc 02 §Gates says it does without G1.

## Why there is no bundler

Every package is TypeScript under `erasableSyntaxOnly`, so deleting the types *is* the whole
compilation. `serve.ts` does exactly that per request, with node's own
`module.stripTypeScriptTypes` — the transform `node --test` already applies to every test — and
generates the page's import map from each package's `exports["."]`. The browser therefore runs
**the same source files the tests run**, and devtools line numbers are the source's.

esbuild or Vite would have cost a dependency and a bundle that is a transformation of the
packages rather than the packages. Not using one costs ~40 module requests on localhost, and
reliance on an API node still marks experimental; `serve.ts` is the only file that would change
if it moves. `test/serve.test.ts` strips every served file, so a non-erasable construct in a
package fails `npm test`, not the page.

## The one rule, and the three exceptions

Nothing here calls `ingest`, `tickFor`, `step` or `selectEarcon`. `model.ts` turns frames into
views; `ui/main.ts` draws views. Three displayed values are computed rather than read, each
with the same `attach-core` function the reducer decides with:

| shown | computed | why it is not on the frame |
| --- | --- | --- |
| `p_exit` | `containment(d, exitRatio·R, σ)` | G5's quantity. `p` on the frame is always containment at `R` — attach-state keeps one meaning per column |
| gate edge rings | `reachOf(threshold, R or exitRatio·R, σ)` | distances where each gate flips at this σ; a drawing aid |
| local x / y | `toLocal` about the agent | frames are lat/lon |

The hold clock was the fourth candidate, and the reason for this ticket's one change to
`@flowgen/sim`: `AgentFrame` now carries `heldSince` and `stepsHeld`, copied from
attach-state's own `AttachState`. Reconstructing them here from `p`, speed and steps would
have been a second copy of G3 and G5's hold rules.

`test/model.test.ts` is the guard. It builds fixes for a seeded `boundary_loiter` by hand,
runs `run()` on them, and asserts the transitions the harness **displays** — read back off
`frameView` for every frame — are deep-equal; then again after a live edit, and for every
pattern at two seeds and σ, earcon markers included.

## Layout

| path | what |
| --- | --- |
| `model.ts` | loading, running, knobs → `Overrides`, `frameView`, `markers`, scrubbing maths. Pure; tested |
| `ui/main.ts` | DOM, canvas, input. Typechecked by `tsconfig.json` here with `lib: dom` |
| `index.html` | layout and styles; `<!--importmap-->` is filled in by the server |
| `serve.ts` | the server and the type stripping |
| `test/` | `model.test.ts`, `serve.test.ts` |

```bash
npm test --workspace @flowgen/harness
npm run typecheck          # from the root: both tsconfigs
```

## Not here

- **More than one agent, properly.** Walk files with several agents load, every agent's rings
  are drawn, but the readout and the p chart are for the first. Candidate arbitration has no
  ticket yet (sim README), so there is nothing to show between agents.
- **The phone.** This is the laptop half of M2. The live recorder is FG-31's.
