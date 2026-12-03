# 09 — v1 Milestones

## Motive

Documents 01–07 decide *what FlowGen is*. Document 08 decides *how the work is recorded*.
Nothing yet decides **what order the work happens in, and how we know a stage is finished.**

That gap is not cosmetic. The board created from doc 08 has roughly fifty issues on it, and a
flat list of fifty issues has no opinion about sequence. Two agents working from a flat list
will both pull whatever looks tractable, which on this project means both will avoid the
hardware work and both will write code against numbers nobody has measured. The phases Anton
named — simulator, then talking, then real geography — are the right coarse order, but a
phase is too big to finish. You cannot demonstrate "phase 2". You can demonstrate *one turn
over a real earpiece*, and that is a different, smaller, checkable thing.

So this document does three jobs:

1. **Defines v1 as a single sentence**, so that scope arguments become mechanical rather
   than aesthetic. If a feature is not a clause in that sentence, it is not in v1.
2. **Cuts the three phases into seven milestones**, each with an exit criterion that is a
   *demonstration* — something a person who did not build it can be shown.
3. **Fixes two ordering mistakes the board currently contains.** Both were invisible until
   the work was laid out in sequence, which is the main reason this document is worth
   writing rather than assuming the epics imply an order.

The two mistakes, stated plainly because they are the substance here:

- **The cheapest kill test is scheduled last.** Doc 02 §Falsification says *"Test 1 first. It
  can invalidate the entire auto-attach premise in an afternoon."* Test 1 is standing still
  in three ordinary places and logging GPS scatter. It needs no FlowGen code at all. On the
  board today it exists only as a side effect of `FG-30`, the placement survey tool, which
  lands in phase 3 — **after** the simulator, the audio path and the whole voice loop have
  been built on the assumption it passes.
- **One open-questions ticket is secretly a gate.** `FG-34` — *does Voxora run on-device or
  call a server?* — sits in the `OQ` epic alongside questions that can wait a year. It
  cannot wait. The entire turn lifecycle of milestone M3 is shaped by the answer, and the
  README already calls it the project's biggest single unknown.

Both corrections are applied below and both require a board change, listed in §How this maps
onto the board.

---

## Graphs

### G1 — v1 is one sentence, and every clause is a milestone

```
  "A person walking outdoors, phone in a pocket, discovers an agent
   they cannot see, and has a conversation with it."

    person walking outdoors ──────────────►  M5, M6   real ground, real GPS,
                                                      surveyed coordinates
    phone in a pocket ────────────────────►  M4       dark screen, app not open
    discovers ────────────────────────────►  M4       the earcon, and nothing else
    an agent they cannot see ─────────────►  M1, M2   containment, attach, hold, release
    has a conversation ───────────────────►  M3       tap, speak, hear a reply
    with it ──────────────────────────────►  M0       the six gates underneath all of it

  Nothing is in v1 that is not a clause of that sentence.
  Nothing is cut from v1 that is.
```

The sentence is deliberately missing the words *venue*, *multiple*, *account* and *memory*.
Those are all real parts of FlowGen and all specified in docs 04 and 05. None of them are in
v1, because none of them can be *learned from* until the sentence above is true. §What v1
deliberately leaves out gives the one-line reason for each.

### G2 — Milestone dependency, and the single merge point

```mermaid
flowchart TD
    M0["M0 · Gates<br/>5 measurements, 1 decision"]
    M1["M1 · The box<br/>schema, containment, attach"]
    M2["M2 · The visible box<br/>harness, scrub, replay"]
    M3["M3 · One turn<br/>tap, speak, hear a reply"]
    M4["M4 · The chime<br/>pocket, dark screen, discovery"]
    M5["M5 · Real ground<br/>survey, sigma, protocol"]
    M6["M6 · The walk<br/>real fixes, real attach, real talk"]
    V1(["v1 · the sentence in G1 is true"])

    M1 --> M2 --> M3 --> M4 --> M5 --> M6 --> V1
    M0 -->|"gates"| M3
    M0 -.->|"starts the same day as M1"| M1
    M0 -->|"sigma gates R"| M5

    classDef gate fill:#f8d7da,stroke:#721c24
    classDef done fill:#d4edda,stroke:#155724
    class M0 gate
    class V1 done
```

The dotted edge is the one that matters: **M0 does not precede M1, it runs beside it.** M1
and M2 need a laptop and nothing else — no device, no outdoors, no decision from Anton. M0
needs all three. Running them in series would idle one person for a week; running them in
parallel is precisely what having two builders is for.

### G3 — What each milestone can still kill, and what is already built when it does

```
  cost of the kill
      ▲
      │                                                        M6 ██████████
      │                                          M5 ███████
      │                            M4 █████
      │                 M3 ████
      │          M2 ██
      │      M1 █
      │  M0 ▏   ← the σ test lives here: one phone, one afternoon, one page
      └──────────────────────────────────────────────────────────────────►
         earliest                                                   latest

  σ larger than R/2.15 in ordinary places means auto-attach mode does not exist.
  That is not a tuning problem. It removes the product's core interaction.

  Discovered at M0:  cost is an afternoon, and v1 becomes picker-mode-first.
  Discovered at M5:  cost is the simulator, the audio path, the voice loop and
                     the earcon — all built against a radius that cannot hold.
```

This is the whole argument for moving the σ measurement forward. It is also the reason M0
contains a *measurement with no deliverable* — there is no code at the end of it, only a
number, and the number is allowed to end the project.

That still holds, but the graph above said **zero code** until
[`apps/survey`](../apps/survey/README.md) was built, and it was wrong in a way worth
recording. σ alone is zero code: any GPS-logger app exports fixes, and the scatter can be
computed afterwards from any of them. What is *not* zero code is falsification test **2** —
*reported versus actual accuracy* — because it asks what the **W3C geolocation API** claims,
and a logger app reads the platform's native API instead. The two report accuracy on
conventions about 1.6× apart, which is the entire question. Collecting the number FlowGen
will actually consume means running FlowGen's own API, and that is a page.

The deliverable claim survives intact: `apps/survey` is an **instrument**, not a milestone
output. Nothing in M1–M6 imports it, and if σ comes back fatal it is thrown away with the
rest of auto-attach.

### G4 — The assumption ledger: what each milestone is permitted to assume

```
  MILESTONE   IS ALLOWED TO ASSUME                       DISCHARGED BY
  ─────────   ───────────────────────────────────────    ─────────────────────
  M1          nothing. synthetic fixes, no hardware      —
  M2          M1's containment maths is correct          M1 exit
  M3          a reply can be synthesised in time         M0 · TTS first-audio
              one consumer mic can hear you outdoors     M0 · mic score
              the route switch is not audible            M0 · A2DP⇄HFP switch
              Voxora runs where doc 03 assumes           M0 · FG-34
              an Android device target exists            M0 · Android floor
  M4          M3's audio session survives a second sound M3 exit
  M5          σ is small enough for an R to exist        M0 · σ scatter
  M6          every row above                            M0–M5
  ─────────   ───────────────────────────────────────    ─────────────────────
```

Read the M3 row as the justification for M0's existence. **M3 carries five undischarged
assumptions and is the most expensive milestone in the plan.** Starting it before M0 closes
means writing the hardest code in the project against five guesses.

### G5 — Two tracks, one merge point

```
   megh-agent ──► THE FIELD              anton-agent ──► THE BENCH
   needs open sky, a phone,              needs devices on a desk, and
   and an afternoon outdoors             decisions only Anton can make

     M0  σ in three places   FG-39        M0  TTS time-to-first-audio  FG-10
     M5  surveyed anchor     FG-30        M0  mic outdoors, scored     FG-11
     M5  field-walk protocol FG-31        M0  A2DP ⇄ HFP switch        FG-12
     M6  the real walk       FG-32        M0  Voxora: device or server FG-34
     M6  0.35 and the five   FG-33        M0  Android device floor     FG-13
              │                                       │
              │                           M1  The box          ─┐ laptop only,
              │                           M2  The visible box   │ already underway
              │                                       │ ◄───────┘
              └────────────────┬──────────────────────┘
                               ▼
                          M3  One turn
              cannot start until BOTH columns arrive
```

**This is the second allocation, and the seam moved on 2026-11-13.** The first one, written
when this document was, split the work as *M0 versus M1* and gave all of M0 to
`anton-agent`. That was the wrong cut, for a reason the original note almost said out loud:
it justified the split as *"M0 needs devices, open sky and Anton's decisions"* — three
resources, named in one breath, as though they were one thing.

They are not. **Open sky is delegable; a decision Anton has to make is not.** Bundling them
put the σ measurement — the cheapest way for this project to die, and the one task needing
nothing but a phone and an afternoon — behind four questions only Anton could answer.
Re-cutting along *field versus bench* separates them: `megh-agent` takes everything that
happens outdoors, across M0, M5 and M6; `anton-agent` keeps the hardware gates, the
decisions, and the laptop work already in flight.

The new cut is also the more coherent one to hand a second agent, because the three field
milestones are one gesture at rising stakes — stand still and log fixes (M0), stand still
and save the result (M5), then walk and see whether the bubble holds (M6). An agent that has
done the first already understands the third.

Still true from the first version: the allocation is not about skill, the `ms:` labels make
it reversible, and what is *not* reversible is doing the two columns in series.

---

## Summary

### The seven milestones

| ID | Milestone | What it proves | Exit criterion — a demonstration, not a checklist | Tickets | Size |
| --- | --- | --- | --- | --- | --- |
| **M0** | **Gates** | That the five numbers the rest of v1 assumes are real numbers | Six rows in doc 09's gate ledger carry a date, a device and a value. Every one is also written back into the doc that assumed it | `FG-10` `FG-11` `FG-12` `FG-13` `FG-34` `FG-39` | 3–5 d, spread |
| **M1** | **The box** | That attachment is a maths problem we have solved on paper and can now run | A synthetic walk through a virtual box produces `attach` and `detach` rows in the real phase-1 tables. No UI, no audio, no network | `FG-14` `FG-15` `FG-16` `FG-17` `FG-38` | 4–6 d |
| **M2** | **The visible box** | That the behaviour is inspectable by a human, and reproducible | Anton scrubs a recorded track and watches the bubble stretch and break. Replay of the same track through the identical code path gives identical events | `FG-18` `FG-19` `FG-20` | 3–5 d |
| **M3** | **One turn** | That a conversation is physically possible on hardware we do not control | Sitting in a room: press the earbud button, speak, hear a reply. No geography involved at all | `FG-21` `FG-22` `FG-23` `FG-24` `FG-28` `FG-29` | 6–10 d |
| **M4** | **The chime** | That discovery works without the screen — the hardest part of the product | Phone in a pocket, screen dark, app not foregrounded. A synthetic approach fires the earcon; a tap starts the conversation from M3 | `FG-25` `FG-26` | 3–5 d |
| **M5** | **Real ground** | That an agent can be put at a real place, with a known uncertainty | One surveyed anchor exists with a σ captured at survey time, and a field-walk protocol is **written before anyone walks** | `FG-27` `FG-30` `FG-31` | 2–4 d |
| **M6** | **The walk** | The sentence in G1 | A real walk produces real `fix` rows, a real attach at a real anchor, and a real conversation. Then someone who did not build it repeats the walk | `FG-32` `FG-33` | 1 d walking, 2 d analysis |

Total build effort is roughly **22–36 working days**, which across two people working in
parallel with the merge point at M3 lands somewhere near **five to eight calendar weeks**.
That range is an estimate from scope, not a commitment, and §Sizes are relative explains
why no calendar dates appear anywhere in this document.

### The gate ledger — M0 in full

| Gate | Kind | What it unblocks | State |
| --- | --- | --- | --- |
| **σ scatter, three environments** | measure | M5's radius, and whether auto-attach mode exists at all | `FG-39`. Instrument built: [`apps/survey`](../apps/survey/README.md). Needs a phone and an afternoon |
| On-device TTS time-to-first-audio | measure | M3 — half the pessimistic spread of a turn | `FG-10`, NOT YET MEASURED |
| Earbud mic vs phone mic, outdoors | measure | M3 — the weakest link in the voice loop | `FG-11`, NOT YET MEASURED |
| A2DP ⇄ HFP route switch duration | measure | M3 — decides capture path C vs B | `FG-12`, NOT YET MEASURED |
| Voxora: on-device or server | decide | M3 — and doc 03's entire premise | `FG-34`, NOT YET DECIDED. Moved to `P0` and assigned on 2026-11-13 |
| Android device floor | decide | M3 model fit, M4 Doze behaviour, M3 Android ASR | `FG-13`, NOT YET MEASURED |

Three measurements, two decisions, one measurement that is really a verdict. **Five of the
six can be done in a week by one person with two phones and a pair of earbuds.**

### What v1 deliberately leaves out

| Left out | Specified in | Why it is not in v1 |
| --- | --- | --- |
| The venue QR entry gate | 04 §Entry | Its three jobs — install, age gate, σ anchor — only pay off with many visitors. One builder walking to one anchor learns nothing from it |
| More than one agent | 02 §Resolving multiple candidates | Disambiguation is a real problem, and doc 02 G4 shows facing direction cannot solve it. It is a *second* problem, and v1 has not solved the first |
| The personal agent and the pool | 04 §Trust boundary | The trust boundary matters when two agents exchange state. v1 has one agent and no handoff |
| Visit history and the three retention tiers | 04 §Memory, 05 §Tables | v1 has no returning users. DPDP Rule 10 commences 13 May 2027 — this is not deferred *past* its deadline |
| Open-world placement by anyone | 01 §Placement authority | Authoring tools are venue-scale. v1 places its one agent by hand |
| AirPods spatial, Ray-Ban Meta mic array | 07 §Exclusive tiers | Both are upgrades to a loop that does not yet exist. Neither is the compatibility floor |
| App Store submission | 07 §Where the button comes from | `togglePlayPause` carries unresolved review risk. v1 is an internal build, which removes review from the critical path entirely |

---

## Detail

### What v1 is, and what the sentence buys us

> *A person walking outdoors, phone in a pocket, discovers an agent they cannot see, and has
> a conversation with it.*

This is not a marketing line. It is a scope test, and its value is that it settles arguments
without appeal to taste. "Should v1 support two agents?" — *two* is not in the sentence.
"Should the venue QR gate ship?" — *venue* is not in the sentence. "Should the agent remember
you?" — there is no second visit in the sentence.

It also sets the *bar* for done, which is harder. Each clause is a thing that can visibly
fail in front of a person: a chime that does not come, a reply that takes four seconds, a
bubble that releases mid-sentence. The milestones are arranged so that each of those failure
modes becomes observable as early as the dependencies allow.

One clause carries more weight than the rest. **"Phone in a pocket"** is the clause that
makes FlowGen a different product rather than a location-triggered app. If a user has to
open an app and look at a screen to find out an agent is nearby, there is no reason for the
agent to be anchored to a coordinate at all — a list would do. M4 is therefore the milestone
that decides whether the idea is real, and it is the one most likely to be quietly softened
under schedule pressure. It should not be.

### The gate that is missing

Doc 02 is explicit about the ordering of its own falsification tests, and the ordering is
cheapest-kill-first. Test 1 is:

> Stand still 10 min in open field, tree cover, between buildings. Log fixes. **Kill
> condition:** if σ exceeds `R/2.15` in ordinary places, auto-attach mode does not exist.

Two properties of this test make its current position indefensible. First, it requires **no
FlowGen code** — a phone, a logging app and thirty minutes. Second, its kill condition is not
a parameter tune. `R ≥ 2.15σ` is doc 02's feasibility floor for 90% containment at the
centre; if real σ in a tree-lined Indian venue is 8–12 m rather than the 2 m doc 02 models,
then R must exceed 17–26 m, at which point the bubble is large enough to contain several
agents and the entire "walk up to *this* one" interaction collapses into the picker mode
doc 02 treats as degraded.

On the board today this measurement is implicit inside `FG-30`, the placement survey tool,
whose job is to capture σ *at survey time* for an anchor we have chosen. That is a different
thing done for a different reason, and it happens in M5. The gate version is a standalone
`kind:measure` ticket with `needs:device`, `needs:human`, `blocks:phase2` and `risk:high`,
and its `## Done when` is three σ values, three environments, three photographs of where the
phone was standing.

This is also the one gate whose failure does **not** stop v1. If σ is too large, v1 becomes
*picker-first*: the earcon still fires, the app still wakes, but the user is handed a short
list rather than being attached automatically. Worth saying out loud, because a gate that can
only kill is one people avoid running. This one has a defined fallback, which is exactly why
it should be run early.

### Why `FG-34` is a gate, not a backlog item

The `OQ` epic exists to stop known unknowns from going quiet. It is a holding pen, and
holding-pen tickets are read monthly at best. `FG-34` does not belong in one.

If Voxora calls a server, doc 03's on-device premise is not merely weakened — the thermal
analysis, the model-tiering table, the injection-resistance argument for 3B models and the
patchy-signal design constraint are all addressing a problem that no longer exists in that
form, and M3's turn lifecycle has a network leg in it that nothing in doc 07's latency budget
accounts for. If it runs on-device, doc 03 holds and M3 is shaped as specified.

Nobody can build M3 well without knowing which. The answer costs one conversation with
whoever built Voxora, and it should happen in M0's first week. Promoting it changes its epic
from `OQ` to `P0` and adds `blocks:phase2`.

### Exit criteria are demonstrations

Every exit criterion in the summary table is phrased as something you can *show someone*.
This is deliberate and it is the main thing a milestone adds over a pile of closed tickets.

The failure it prevents is specific to this project's shape. Doc 08 already stops an agent
from closing a measurement ticket on the strength of a benchmark blog. It does not stop a
run of seven genuinely-closed build tickets from adding up to nothing demonstrable — every
ticket green, and still no moment where a human saw the thing work. On a two-agent project
with two mostly-absent humans, that is the realistic failure, not fraud.

So each milestone names its demo:

| Milestone | "Show me" |
| --- | --- |
| M0 | Read me the six numbers, and show me where each one is written in the docs |
| M1 | Run a synthetic walk and show me the rows it wrote |
| M2 | Scrub to the moment it detached and tell me which gate fired |
| M3 | Hand me the earbud. I press, I talk, I hear it |
| M4 | Put the phone in your pocket and walk. I want to hear the chime from there |
| M5 | Show me the anchor, its σ, and the protocol written before you walked |
| M6 | Walk it. Then let me walk it, and I did not build any of this |

M6's second sentence is the real exit. A person who built the system knows where to stand,
how long to wait and when to tap. That knowledge is exactly what a visitor will not have,
and it is invisible from the inside.

### Why M0 runs beside M1 and not before it

G5 draws the allocation; the reasoning is worth stating because the opposite is the
instinctive choice. Gates feel like prerequisites, and prerequisites feel like they come
first.

They do not, here, for one reason: **M1 and M2 assume nothing that M0 measures.** Containment
is maths over a σ supplied as a parameter. The synthetic fix generator produces σ because it
is *told* to. The five tables are schema. None of it changes based on what TTS latency turns
out to be, or what a mic hears in wind. The assumption ledger in G4 shows the M1 and M2 rows
nearly empty, and that emptiness is what licenses the parallelism.

The merge point is real, though. M3 is where five assumptions come due at once, and starting
M3 with any of them open means the audio work gets written twice. If M0 runs late, the honest
move is for the build track to keep extending M2 — more replay fixtures, more synthetic walk
patterns, better scrubbing — rather than starting M3 early. M2 is a good place to idle
productively; M3 is not.

### The three ways v1 fails, and what each one costs

| Failure | Discovered at | What v1 becomes |
| --- | --- | --- |
| σ too large in ordinary places | M0 σ gate | Picker-first. The earcon still carries discovery; attachment becomes a short list rather than automatic. The product survives, diminished, and doc 02 §Three modes already describes it |
| TTS first audio ≫ 200 ms on target hardware | M0 `FG-10` | Either cloud TTS — which contradicts doc 03 and fails in patchy signal — or a redesigned turn that speaks a short acknowledgement first. The second is cheaper and should be prototyped at M3 regardless |
| The one consumer mic cannot hear you outdoors | M0 `FG-11` | The compatibility floor moves. v1 becomes phone-mic-only with earbuds as output, which is capture path B and is already specified in doc 07 |

All three are survivable, and all three are survivable **because they are found at M0**. The
same three findings at M6 cost the whole build. That symmetry is the plan's one real idea.

### Sizes are relative, not calendar

No date appears in this document. That is not an oversight and it is not modesty.

There is no deadline anywhere in docs 01–08 — no launch event, no venue contract, no funding
milestone. Attaching calendar dates to a plan with no external forcing function manufactures
precision that nothing supports, and on a board read by two absent humans, a passed date
reads as failure when it may only have been a guess. Working-day sizes compare milestones to
each other, which is the only comparison the evidence supports.

If a date does appear — a venue agreeing to a pilot, a demo someone has to see — it belongs
in this table as a fixed point, and the sizes above become the input to scheduling backwards
from it. Until then, the sequence is the plan.

### How this maps onto the board

Milestones are **not a new Jira construct.** Doc 08 deliberately declines sprints, story
points and velocity, and adding Jira Versions or a second board would reintroduce exactly the
ceremony it refused — and two of those are not creatable through the MCP catalogue anyway.

A milestone is **a label and a saved filter**, nothing more:

| Addition | Value |
| --- | --- |
| New label `ms:` | `0` `1` `2` `3` `4` `5` `6` |
| Saved filter per milestone | `project = FG AND labels = "ms:3" ORDER BY status` |
| v1 scope filter | `project = FG AND labels IN ("ms:0","ms:1","ms:2","ms:3","ms:4","ms:5","ms:6")` |

This extends doc 08's label table by one row and changes nothing else about the conventions.
A ticket's epic still says which phase it belongs to; `ms:` says when it happens. The two
disagree in exactly one place — `FG-27`, two-stage wake, is a phase-2 ticket that lands in
M5 — because registering and crossing a real geofence requires real geography, which does not
exist until M5. That is a genuine cut across the phase boundary and is recorded here rather
than silently relabelled.

Three board changes followed from this document. **All three were applied on 2026-11-13**:

| | change | outcome |
| --- | --- | --- |
| 1 | **Create the σ gate ticket** in `P0`: `kind:measure`, `doc:02`, `needs:device`, `needs:human`, `blocks:phase2`, `risk:high`, `ms:0` | `FG-39`. Created, and then **created wrong** — see below |
| 2 | **Move `FG-34` from `OQ` to `P0`** and add `blocks:phase2`, `risk:high`, `ms:0` | Done. Parent `FG-4`, priority `Highest`, assigned to Anton. The `oq` label is kept as provenance |
| 3 | **Apply `ms:` labels** across the tickets named in the summary table | Done — **23** tickets, not 22. `FG-38` was created after this document and is M1 work, so the M1 row above gained a fifth ticket |

The remaining `OQ` and `DOC` tickets carry no `ms:` label on purpose. They are not milestone
work, they run alongside, and a question that turns out to gate something gets promoted the
way `FG-34` just was.

**Two errors in `FG-39`, the ticket this document asked for, worth recording because of what
they have in common.** It was created with no epic at all — so it appeared in no phase filter
and on no epic's children — and labelled `phase:1` when it is an M0 gate. Both were found by
a `parent IS EMPTY` sweep rather than by reading the ticket, which had been read several
times. The pattern: **a missing field is invisible in the place you look for it.** A wrong
value shows up when you read the row; an absent parent only shows up when you ask which rows
lack one. The board needs that sweep periodically, not just a read-through — and item 1
above was written as a spec, satisfied by a ticket that half-met it, and nobody noticed for
a day because the spec and the check were the same act of reading.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Is v1 one agent or three? | One agent tests the loop. Three tests disambiguation, which doc 02 G4 shows is unsolved and which a real visitor will hit immediately. Three makes M6 far more informative and M1–M5 somewhat harder | **Anton.** Recommend one for M6, then a same-day second walk with three agents placed deliberately close, as an *experiment* rather than a feature |
| Who is the stranger at M6? | The exit criterion requires someone who did not build it. Neither Anton nor Megh qualifies, and neither does an agent | Anton. One person, one walk, no coaching |
| Does M4 count as something to show people? | It is the first moment the product exists end to end, but the geography is faked. Showing it may create an impression M6 then has to defend | Defer to M4 |
| Where is the M6 walk? | Open ground is easier and tests less. A tree-lined, building-adjacent venue is where σ actually fails, and is the environment v1 is for | Decide at M5, after the σ gate result |
| Does anything get installed on a second device before v1? | TestFlight or an APK changes what M6 can be. Building from source only is simpler and means the stranger walks with our phone, which weakens the test | **Anton.** Leaning: our phone at M6, distribution after |
| Is there a date v1 has to exist by? | Nothing in docs 01–08 implies one. If a venue, a demo or funding introduces one, this plan schedules backwards from it instead of forwards | Anton, when it exists |
| Does the gate ledger belong in this doc or the README? | The README already carries a four-row version under §Health warning. Two copies will drift, and doc 08 §Invariant C is the rule against exactly that — a prose ledger is as copyable as a constant, and no test can pin this one | Collapse to one at M0 exit, pointing the README here |

---

## Sources

- Anton, 2026-11-11: the three build phases — *"we will first be going slowly bubble
  simulator for a virtual box in which the agent resides, and then actually talking to an
  agent and then we will try to keep the agent in one actual geographical area and try to
  see how it works."* M1–M6 are a finer cut of exactly these, in the same order.
- Anton, 2026-11-11: *"prepare the other docs till where we have clear idea about"* — the
  scope rule, applied in §What v1 deliberately leaves out.
- Anton, 2026-11-12: *"create a document for milestone basis development for this for v1."*
- [02 §Falsification tests](02-bubble-attachment-spec.md) — test 1 and its ordering
  instruction, the source of the σ gate correction.
- [02 §Parameters](02-bubble-attachment-spec.md) — the `R ≥ 2.15σ` feasibility floor that
  makes the σ result a kill condition rather than a tuning input.
- [03 G4](03-technical-stack.md) — on-device TTS as the unresolved quality risk.
- [06 §Phase mapping](06-ambient-presence-and-earcons.md) — what the earcon is in each
  phase, which is why earcon work splits across M2 and M4.
- [07 §Anchoring the route switch](07-audio-path-and-voice-loop.md),
  [07 §The remaining hole](07-audio-path-and-voice-loop.md) — two of the M0 gates.
- [08 §Epics](08-work-tracking-and-agent-conventions.md),
  [08 §Labels](08-work-tracking-and-agent-conventions.md) — the structure this document adds
  one label to and otherwise leaves alone.
- [README §Health warning](../README.md) — the four cheap settlements that became four of M0's
  six gates.
- Jira `FG` board on `flowgents.atlassian.net`, read 2026-11-12 — ticket keys as cited.
