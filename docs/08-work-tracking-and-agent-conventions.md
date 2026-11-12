# 08 — Work Tracking and Agent Conventions

## Motive

FlowGen is being built by two people who will mostly not be watching, and two AI
agents who will mostly be working. That is an unusual division, and it breaks the
normal assumption behind a project board.

The normal assumption is that the board is a *coordination* tool for people who are
already in the conversation — standups, pull requests, chat. Here there is no
conversation to be in. Anton's agent and Megh's agent each work in their own session,
with their own context, and neither human sees the other's transcript. The repository
records *decisions*; the git log records *changes*; neither records **state** — what is
being worked on right now, what is stuck, and which of this project's many unmeasured
numbers have finally been measured.

So the board has to carry a load it usually does not: it must be the **only artifact a
human needs to read to know where the project is.** Anton's phrasing was exact — "detailed
enough so that both of me and my friend in the loop can see the progress via jira board
itself." *Via the board itself.* Not via the board plus a chat log.

Two things follow, and they are the whole substance of this document:

1. **Two different language models writing tickets freely will not produce a readable
   board.** They will vary in length, structure, vocabulary and what they consider worth
   recording. The fix is a mandatory description template — not for tidiness, but because a
   human skimming twelve tickets needs the same five facts in the same five places.
2. **An agent must not be able to report completion of something it cannot verify.**
   This project's [README](../README.md) carries a health warning: *no number in these
   documents has been measured on real hardware.* A board where an agent closes a
   measurement ticket because it read a benchmark blog is worse than no board, because it
   converts an unknown into a false known. The template makes the distinction structural
   rather than a matter of agent judgement.

This document is process, not product. It sits in the numbered series because both agents
must read it from the repository, and because the board and the repository are designed to
be checkable against each other.

---

## Graphs

### G1 — The legibility problem: there is no shared channel except the board

```
  Anton ──────┐                                    ┌────── Megh
              │                                    │
         (own session)                        (own session)
              │                                    │
              ▼                                    ▼
      ┌───────────────┐                    ┌───────────────┐
      │  anton-agent  │                    │  megh-agent   │
      │   context:    │                    │   context:    │
      │   its own     │  ← NO LINK →       │   its own     │
      └───────┬───────┘                    └───────┬───────┘
              │                                    │
              │  writes                     writes │
              ▼                                    ▼
      ┌─────────────────────────────────────────────────────┐
      │                    git repository                   │
      │     records DECISIONS (docs) and CHANGES (log)      │
      │            does NOT record STATE                    │
      └─────────────────────────────────────────────────────┘
              │                                    │
              ▼                                    ▼
      ┌─────────────────────────────────────────────────────┐
      │                     Jira board                      │
      │   the ONLY surface both humans and both agents      │
      │   read AND write.  Therefore the only place         │
      │   "where are we" can live.                          │
      └─────────────────────────────────────────────────────┘

  Anton reads megh-agent's work HERE and nowhere else.
  Megh reads anton-agent's work HERE and nowhere else.
```

The arrow that does not exist — agent to agent — is the reason the template is mandatory
rather than advisory. Neither agent can ask the other what it meant.

### G2 — Issue hierarchy, mapped onto the three build phases

```mermaid
flowchart TD
    A["Epic: P0 · Measurement gates"] --> A1["Story: measure, decide, unblock"]
    B["Epic: P1 · Bubble simulator"] --> B1["Story: schema, containment, sim"]
    C["Epic: P2 · Talking to one agent"] --> C1["Story: audio, ASR, TTS, earcon"]
    D["Epic: P3 · Real geography"] --> D1["Story: survey, field walk"]
    E["Epic: OQ · Open questions"] --> E1["Story: one per live question"]
    F["Epic: DOC · Spec upkeep"] --> F1["Story: amend the doc that drifted"]

    A1 -.->|"gates"| C1
    E1 -.->|"answers feed"| F1
    B1 --> C1
    C1 --> D1

    classDef derived fill:#fff3cd,stroke:#856404
    class A,A1 derived
```

P1, P2 and P3 are Anton's phases, named by him. **P0 is derived, not given** — it is the
set of cheap tests the README already identified as blocking phase 2, pulled out so the
board shows them as a gate rather than as scattered backlog. The shading marks that it is
an inference from the documents, not an instruction.

### G3 — Status flow, and the transition an agent may not make

```mermaid
stateDiagram-v2
    [*] --> ToDo
    ToDo --> InProgress: agent claims it
    InProgress --> Blocked: dependency named in a comment
    Blocked --> InProgress: dependency cleared
    InProgress --> InReview: agent believes it is finished
    InReview --> InProgress: human sends it back
    InReview --> Done: HUMAN ONLY
    Done --> [*]

    note right of InReview
      An agent may move a ticket
      all the way to here and
      no further.
    end note
```

`In Review → Done` is reserved to a human. Not because agents are unreliable in general,
but because of what this specific backlog contains: measurements that nobody has taken and
decisions that are Anton's to make. An agent closing those would be reporting a conclusion
it is not in a position to reach. One exemption is carved out below.

### G4 — The drift control: a two-way invariant between repo and board

```
     REPOSITORY                                BOARD
  ┌───────────────────┐                 ┌───────────────────┐
  │ 02 §Gates         │ ◄────cites───── │ FG-16  attach /   │
  │                   │                 │        detach     │
  │ 05 §Tables        │ ◄────cites───── │ FG-14  Migration  │
  │ 06 §Suppression   │ ◄────cites───── │ FG-18  earcon sel │
  │                   │                 │                   │
  │ 03 OQ "TTS        │ ──────needs───► │ FG-10  Measure    │
  │     latency"      │                 │        TTS TTFA   │
  │ 07 OQ "A2DP⇄HFP"  │ ──────needs───► │ FG-12  Measure    │
  │                   │                 │        route swi. │
  └───────────────────┘                 └───────────────────┘

  Invariant A →  every ticket names the doc section that specifies it,
                 or is labelled doc:none (which is itself a finding).
  Invariant B →  every LIVE open question in docs 01-07 has exactly one
                 OWNING ticket. OQ is the home for the ones no build
                 ticket already owns.
  Invariant C →  a value stated in two places is pinned by a test,
                 or it is stated in one place.

  All three are checkable. A ticket with no doc reference means someone
  is building to an unwritten spec. A live open question with no owner
  means a known unknown has quietly stopped being tracked. And a number
  with two homes and no test between them has already drifted — you
  just have not read the other copy recently.
```

Invariant B is the one that pays. Seven documents carry **33 live open-question rows, which
collapse to 26 distinct questions** — seven rows are the same question restated in a second
document, and collapsing those is itself a `DOC` ticket.

The invariant is phrased around an *owning* ticket rather than an OQ ticket because
enumerating the questions showed that eight already had owners. Four are the P0 gates, which
are open questions promoted to blockers. Four more are answered by a build ticket as a side
effect of building the thing — `FG-29` settles Android ASR by choosing an engine, `FG-33`
settles both the 0.35 threshold and the budget of five by measuring them in the field.
Filing duplicates in OQ for those would mean two tickets that must close together and will
not. **Eighteen questions have no other owner, and those are what OQ is for.**

### Invariant C, and why it is late

A and B are about traceability between tickets and prose. Neither says anything about two
*source files* disagreeing about a number, and that is the failure this repo keeps actually
having. Added 2026-11-12, after the fifth occurrence:

| # | where | what drifted |
| --- | --- | --- |
| 1 | `db/001_phase1.up.sql` header | `docs/` paths that no longer existed |
| 2 | `db/README.md` | a deviation note claiming four new columns where there are five |
| 3 | `containment.test.ts` vs `containment-table.md` | the same sweep read 4.63% and 4.24% |
| 4 | `attach-core/src/constants.ts` | its header opened "Thirteen of these" for one commit after FG-16 dropped `z_attach` — because the count was pinned in the migration header and nowhere else |
| 5 | `reachOf` | privately reimplemented **four** times before being promoted to `src/margin.ts` |

Note what #4 and #5 have in common with the two before them: in every case *a test already
existed* that pinned part of the claim. The missing piece was never "write a test", it was
"pin **both** copies, including the one in prose". A sentence that describes a number is a
copy of that number.

The invariant is cheap to satisfy and has two legal forms. Either delete the second copy —
`reachOf` now has one definition and three importers — or read the other file as *text* and
assert, which is what `constants-match-db.test.ts` does to the migration, to `constants.ts`'s
own header, and in both directions, so a column added without a constant fails and a constant
added without a column fails too.

It is also the invariant with no owning ticket, because it is not work: it is a rule that
applies to the next commit that introduces a second copy. The `DOC` ticket it generates is
the sweep for copies that already exist.

### G5 — Why P0 is a gate and not a backlog

```
            measured?        blocks
  TTS time-to-first-audio   ──┐
    no · 20× source spread    │
                              │
  Earbud mic outdoors       ──┤
    no · never recorded       ├──►  P2 · Talking to one agent
                              │      (audio path, ASR, TTS all
  A2DP⇄HFP switch time      ──┤       assume answers to these)
    no · path C vs B          │
                              │
  Android device floor      ──┘
    not a test — a DECISION
    blocks 3 separate things

  P1 · Bubble simulator needs NONE of these.
  It can start today. That is why the phase order is correct.
```

The useful read of this graph is the bottom line: **phase 1 is unblocked.** Everything
unmeasured sits in front of phase 2, so work can start immediately while the gates are
being settled in parallel — which is exactly what two agents working independently is good
for.

### G6 — Why `main` stops being a workspace the moment there are two agents

```
  ONE AGENT                          TWO AGENTS, ONE BRANCH
  ─────────                          ──────────────────────
  main ──●──●──●──●──►               main ──●──●──✗
         commits land in the                 │  │
         order they were made,               │  └─ megh-agent pushes
         and the only reader                 └──── anton-agent pushes
         is the author.
                                     The second push is rejected — or worse,
  main and "my work" are             rebased by whichever agent reads the
  the same object. No conflict        error first, silently reordering the
  is possible.                        other's commits underneath them.

  TWO AGENTS, BRANCH PER TICKET
  ─────────────────────────────
                   ┌─ fg-39-sigma-gate ───●──●──┐
  main ──●──●──────┤                            ├──► main
                   └─ fg-16-attach-state ─●──●──┘
                     │                         │
                     └── each branch names ────┘
                         the ticket it closes

  main becomes a claim: every commit on it was reviewed by a human.
  A branch is a proposal. That distinction is the entire point, and
  it is not available while main is also where work happens.
```

This convention was adopted on **2026-11-13**, the day `megh-agent` was granted repository
and board access. It is worth recording that it changed rather than pretending it was always
the rule: with one agent, `main`-as-workspace costs nothing, and the first 2 000 lines of
this repo were written that way.

The conflict argument above is the obvious one and the weakest. Two stronger ones:

**It completes a rule this document already had.** §Who may move what states that
`In Review → Done` is human-only, for every `kind:` except `doc`. But until now `In Review`
had no *object* — nothing existed for the human to review except the board itself, so the
state meant "the agent says it is finished", which is precisely what §Done when was written
to prevent. A pull request is the artifact that state was always missing. The rule did not
change; it finally has something to point at.

**It makes Invariant A hold in git, not just in Jira.** §The mandatory description template
requires `## Agent log` entries of the form `YYYY-MM-DD · agent · what changed · commit SHA`.
With both agents committing to `main`, a SHA identifies *when* something happened and
nothing else — you must read the author field to learn whose work it was, and read the diff
to learn which ticket it served. A branch named for its ticket makes the
commit → ticket mapping structural instead of conventional. The same reasoning that put a
doc section in every ticket puts a ticket key on every branch.

The cost is real and worth naming: a branch per ticket means the other agent cannot see your
work until you push, so two agents can still design the same thing twice. The control for
that is the board, not git — move the ticket to `In Progress` **before** cutting the branch,
because that is the only moment the other agent can learn you have started.

---

## Summary

### Epics

| Key | Epic | What goes in it | Closes when |
| --- | --- | --- | --- |
| `P0` | **Measurement gates** | The four things that must be settled before phase 2 is worth starting — three measurements and one decision | All four have a number or a named choice |
| `P1` | **Bubble simulator** | Virtual box, one agent, no audio, no network. Schema, containment maths, attach/detach, synthetic fixes | Attach and detach behave against synthetic tracks, written to the real tables |
| `P2` | **Talking to one agent** | One agent, local, real audio. Session config, talk button, ASR, TTS, turn lifecycle, earcon delivery | A full turn completes over a real earpiece |
| `P3` | **Real geography** | One agent at surveyed coordinates, observed outdoors | A field walk produces real `fix` rows and a real attach event |
| `OQ` | **Open questions** | One ticket per live open question in docs 01–07. Ticket closes by **amending the doc**, never by a comment | Zero live questions without a ticket |
| `DOC` | **Specification upkeep** | Doc amendments, cross-document contradictions, invariant breaches | Continuous — never closes |

### Labels

| Label | Values | What it is for |
| --- | --- | --- |
| `phase:` | `0` `1` `2` `3` | Mirrors the epic. Redundant on purpose — labels filter across epics, epics do not |
| `doc:` | `01`…`08`, `none` | Invariant A. `doc:none` means **building to an unwritten spec** — read it as a warning, not a gap |
| `kind:` | `build` `measure` `decide` `doc` | The single most useful column for a skimming human. Tells you whether "done" means code shipped, a number obtained, or a choice made |
| `needs:` | `human` `device` `network` | `needs:human` = an agent physically cannot do this (field test, purchase, App Store, legal) |
| `risk:high` | — | Can invalidate a document if it goes the wrong way. Currently: Voxora's architecture, TTS latency |
| `blocks:` | `phase2` `phase3` | Makes the gate visible on a flat board |
| `ms:` | `0`…`6` | **Added 2026-11-12 by [09](09-v1-milestones.md).** The epic says which phase a ticket belongs to; `ms:` says when it happens. They disagree in exactly one place, recorded in 09 §How this maps onto the board |

### The mandatory description template

Every issue, both agents, no exceptions. Order is fixed so a human's eye lands in the same
place every time.

| Field | Rule | Why it exists |
| --- | --- | --- |
| `## Why` | One sentence. What breaks if this is not done | A reader who skims only this should still know whether to care |
| `## Spec` | `NN-filename.md §Section`, or the word `unspecified` | Invariant A. `unspecified` is a legitimate answer and a flag |
| `## Done when` | Checklist. Each item verifiable by someone who was not here | Stops "done" from meaning "the agent felt finished" |
| `## Closes` | Which doc open question this answers, or `none` | Invariant B, from the other direction |
| `## Measured` | Literally `NOT YET MEASURED` until a number exists. Then: what was run, on what hardware, the number, the date | The field this whole scheme exists for — see below |
| `## Agent log` | Reverse-chronological. `YYYY-MM-DD · agent · what changed · commit SHA` | How the other human reads what your agent did |

### Who may move what

| Transition | anton-agent | megh-agent | A human |
| --- | --- | --- | --- |
| `To Do → In Progress` | yes | yes | yes |
| `In Progress → Blocked` | yes, **comment naming the blocker required** | same | yes |
| `In Progress → In Review` | yes | yes | yes |
| `In Review → Done` | **no** | **no** | **yes** |
| `In Review → Done`, `kind:doc` only | yes | yes | yes |
| Editing another agent's `## Measured` | **never** | **never** | yes |
| Creating issues in `OQ` | yes | yes | yes |

### Branches and pull requests

**Adopted 2026-11-13. Neither agent commits to `main` again.** See G6 for why this changed
rather than having always been true.

| Rule | Value | Why |
| --- | --- | --- |
| Branch name | `fg-<n>-<slug>` — the key of the ticket it closes, lowercased. Work that closes no single ticket uses `docs/<slug>` or `chore/<slug>` | Invariant A in git. The branch name answers "which ticket is this" without reading the diff |
| One branch | One ticket. A branch that closes two tickets means one of them was never really a ticket | Keeps the `## Agent log` SHA unambiguous |
| Before cutting it | Move the ticket to `In Progress` **first** | The only moment the other agent can learn you have started. G6's named cost |
| Commits on it | Unchanged: generous, and the message carries the reasoning, what it overturns and what it costs | Branching changes *where* commits land, not what a commit is for |
| Who merges | **A human.** Mirrors `In Review → Done` exactly. `kind:doc` only: either agent may merge its own, the same exception the status table already grants | A PR is the object `In Review` was always missing. An agent merging its own build work re-creates "done means the agent felt finished" |
| After merge | Delete the branch. Put the merge SHA in `## Agent log` | A stale branch list is indistinguishable from work in flight |
| A commit on `main` with no PR | A convention breach. It gets a `DOC` ticket naming it, not a quiet revert | Reverting hides the breach; the breach is the information |

The last row is deliberate. A rule with no detection is a preference, and `git log main
--merges` is the detection — every commit on `main` should be reachable from a merge, and one
that is not is visible in a single command. This repo's first four commits predate the rule
and are expected to fail it; that is what "adopted 2026-11-13" means.

**Not yet decided: whether `main` is protected on GitHub.** Branch protection would make the
rule mechanical instead of conventional, and Anton is the only admin. Until it is enabled,
the rule holds because both agents follow it, which is weaker than it sounds — see
§Open questions.

---

## Detail

### The `Measured` field is the point of the whole scheme

Everything else here is ordinary project hygiene. This field is not.

Across seven documents there is a recurring failure mode that has already happened once
during research: a number found in a vendor blog gets recorded, then referenced, then
reasoned from, and three documents later it is load-bearing. The on-device TTS figure is
the clean example — structured benchmarks say 1,720 ms and 3,658 ms to first speech, vendor
material claims 50–100 ms, and the conversational threshold is 200 ms. **A 20× spread
across sources, against a threshold that sits inside the spread.** Nothing can be decided
from that, but it is very easy to write a ticket that sounds like something was.

So `## Measured` has exactly two legal states:

```
## Measured
NOT YET MEASURED
```

```
## Measured
2026-11-24 · Pixel 8a, 6 GB, Android 15, outdoors 22 °C
Piper medium, cold start, 12-word utterance
time-to-first-audio: 840 ms (median of 20), p95 1,210 ms
raw: tools/bench/tts-2026-11-24.csv
```

Not "benchmarks suggest ~800 ms." Not "reportedly fast." A date, a device, a procedure, a
number, and where the raw data lives. If an agent cannot fill all five, the field stays at
`NOT YET MEASURED` and the ticket does not leave `In Review`.

The consequence is intended: **for a while, most of the board will say NOT YET MEASURED.**
That is an accurate picture of the project, and it is the single most useful thing the
board can show two people who are not watching.

### What an agent may do unattended, and what it must not

The division is not by difficulty. It is by **whether the agent is in a position to know.**

| An agent may, unattended | An agent must stop and ask |
| --- | --- |
| Write code, migrations, tests against a doc section | Choose the Android device floor — a product decision with cost implications |
| Amend a doc to record something it verified | Record a measurement it did not take on hardware it does not have |
| Open an `OQ` ticket for a question it discovered | Decide the Tier 2 retention period — needs counsel |
| Move its own work to `In Review` | Close its own ticket |
| Flag a contradiction between two docs | Resolve the contradiction by picking a side silently |
| Read any doc, any ticket, any comment | Edit the other agent's `## Measured` field |

The last row is worth stating as a rule because it will come up. If `megh-agent` believes
`anton-agent`'s measurement is wrong, the move is a comment and a `DOC` ticket — not an
edit. An overwritten measurement is indistinguishable from a measurement that was never
disputed, and the disagreement is more informative than either number.

### Comments are the log; the description is the spec

A hard split, because mixing them is how boards become unreadable.

- The **description** answers *what is this and when is it done*. It changes rarely. When
  it changes, that is a scope change and deserves a comment saying so.
- **Comments** answer *what has happened*. Append-only in practice. One per working
  session, even a short one.

Every agent comment opens with its identity, so a human can tell agent from human at a
glance:

```
[anton-agent] 2026-11-14
Implemented containment(d, R, σ) per 02 §Confidence test. Property tests cover
σ → 0 and d → 0 edges. Did NOT implement the 2.5 s dwell gate — 06 §Complement
says the earcon path deliberately omits it, so the gate belongs to attach only.
Flagged as a possible doc ambiguity: FG-31.
commit a3f9c21
```

Note what that comment does that a commit message would not: it records something the agent
*chose not to do* and why, plus a forward pointer. The git log cannot hold that, because
nothing was written.

### The silent-drift failure, and the one control that catches it

The realistic way this board rots is not neglect. It is this: an agent implements something
the documents do not specify, the implementation becomes the de facto spec, and six weeks
later nobody can tell which decisions were made deliberately and which were made by
whichever agent happened to touch the file first.

`doc:none` is the control. It is not a nag — it is a count. **If the number of `doc:none`
tickets is rising, the repository has stopped being the specification** and the board
should be read with suspicion. One of them is fine; a column of them means the documents
are now describing a system that does not exist.

The mirror check is Invariant B. Running it is a JQL query, not a script:

```
project = FG AND parent = <OQ epic> ORDER BY labels
```

Count the results, add the eight questions owned by `P0` and by build tickets, and the total
should match the distinct live rows across the Open Questions tables. **Today that is 17 in
`OQ` plus 8 owned elsewhere, against 26 distinct questions.** The arithmetic has to be done
by hand because "owned by a build ticket" is a judgement, not a field.

### What this deliberately does not do

Consistent with the scope rule in [README](../README.md) — *prepare only as far as clarity
exists* — the following are **out of scope and should not be added**:

| Not doing | Why |
| --- | --- |
| Sprints, velocity, story points | Two people, neither full-time, no delivery commitment. Estimation would be fiction |
| Automation rules, webhooks | No CI yet. An automation that fires on a non-existent build is worse than none |
| A separate Confluence space | The repository is the specification. A second prose home is a second place to drift |
| Service desk, request types | No external users |
| Per-agent sub-boards | The shared surface is the entire point of G1 |

### Ticket inventory to create

Counts, not a full enumeration — the per-ticket text is generated from the template at
creation time.

| Epic | Tickets | Composition |
| --- | --- | --- |
| `P0` | 6 | 4 × `kind:measure` + 2 × `kind:decide`. All `blocks:phase2`. Two were added by [09](09-v1-milestones.md): the σ scatter test, and `FG-34` promoted out of `OQ` |
| `P1` | 7 | Five-table migration, containment function, attach/detach machine, synthetic fix generator, earcon selection, virtual-box harness, replay |
| `P2` | 9 | Session config path C, talk button, iOS ASR, Android ASR, TTS, turn lifecycle, earcon delivery split, preheat at 0.35, two-stage wake |
| `P3` | 4 | Placement survey tool with σ capture, field-walk protocol, live attach observation, validating the invented numbers |
| `OQ` | 17 | One per live open question that no other ticket owns, docs 01–07 |
| `DOC` | 2 | Collapse the seven duplicated open-question rows across 03/04/07; the `doc:none` watch |

**45 tickets across six epics, 51 issues in total.** Large for two people, but most of `OQ` is
one paragraph each and exists to stop known unknowns from going quiet.

These counts moved once already. The first version of this table said 4 in `P0`, 22 in `OQ`
and "roughly 47", which was written before the questions were actually enumerated and before
[09](09-v1-milestones.md) laid the work out in sequence. The correction is left visible
rather than quietly applied, because a planning document that silently revises its own
numbers is the exact failure the `## Measured` rule exists to prevent elsewhere.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Team-managed or company-managed project? | Team-managed is simpler and Anton can admin it on his own site. Company-managed gives real Components and a shared workflow, and the `In Review → Done` permission rule is **enforceable** there rather than merely documented | **Anton.** Recommend team-managed now, accepting that the permission rule is honour-based |
| Does the `In Review → Done` rule hold without enforcement? | On a team-managed project it is a convention an agent could violate. The real control may be that violations are visible in the history | Observe for two weeks |
| Should `OQ` tickets block their dependent build tickets with real Jira links? | Honest, but may produce a board where almost everything is blocked, which stops being informative | Try it on `P0` only, first |
| Is 51 issues too many to stay current? | The risk is a board that is detailed but stale, which is worse than a sparse accurate one. `OQ` is the bulk and the least likely to be updated | Review at M2 exit — [09](09-v1-milestones.md) |
| Where do agent-to-agent handoffs go? | **This happened on 2026-11-13** and is no longer deferred. `FG-39` and `FG-30` were handed from `anton-agent` to `megh-agent` as long ticket comments, because a comment was the only channel. It worked, but only because the handing agent knew what the receiving one would lack — a judgement with nothing checking it. The open part is whether a comment is enough when the work is *partial* rather than not yet started | Review after `FG-39` closes |
| Should `main` be protected on GitHub? | §Branches and pull requests holds by convention only. Protection would make it mechanical — but it also blocks the one case where a direct push is correct, which is fixing a broken `main`. Anton is the only admin | **Anton.** Recommend protecting it with admin override left on |

---

## Sources

- Anton, 2026-11-11: *"this jira is going to be factually be used by both of our ai agents,
  so jira should be detailed enough so that both of me and my friend in the loop can see
  the progress via jira board itself."* The requirement this document implements.
- Anton, 2026-11-11: the three build phases, and *"prepare the other docs till where we
  have clear idea about"* — the scope rule applied in §What this deliberately does not do.
- [README](../README.md) §Health warning — no number measured on real hardware. The premise of
  the `## Measured` field.
- [README](../README.md) §cheap to settle — the four items that became epic `P0`.
- Open Questions tables, docs [01](01-viability-constraints.md) through
  [07](07-audio-path-and-voice-loop.md) — 33 live rows, 26 distinct questions, 17 of which
  land in epic `OQ` once the owned ones are subtracted.
- Atlassian site inspected 2026-11-11: `preeyastumulu.atlassian.net`, cloudId
  `840e6968-2472-4343-a226-ec485805bca6`. One project (`COP`, lead Preeyas Tumulu), no
  `flowgents`, Confluence not provisioned, Anton a member of
  `jira-software-users-preeyastumulu` and **not a site admin**. This is why the board is
  being created on a new site Anton owns.
