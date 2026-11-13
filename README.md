# FlowGen — Design Documentation

## Motive

FlowGen places **AI voice agents at fixed real-world coordinates**. An agent has no body and
no screen presence. A user walks within range, the agent activates, and they talk. Walk away
and it releases.

These documents exist to settle the questions that are expensive to get wrong *after* writing
code: what business model survives the cost structure, which platform the device APIs
actually permit, what Indian law allows us to remember, how attachment works when the only
position signal is a noisy phone GPS, and how a user with a phone in their pocket ever learns
an agent is there.

Every document here follows the same shape: **motive → supporting graphs → summary table →
detail → open questions → sources.**

Documents 01–04 settle *what FlowGen is*. Documents 05–07 are **buildable specifications**,
scoped to the three phases the build will actually follow:

1. A bubble simulator against a virtual box containing an agent.
2. Actually talking to an agent.
3. One agent in a real geographical area, observed in the field.

Nothing beyond phase 3 is specified, on purpose. Writing it now would be inventing requirements.

## Document map

```mermaid
flowchart TD
    A["01 - Viability constraints"] --> B["Decides: payer, platform, memory model"]
    B --> C["02 - Bubble attachment spec"]
    C --> D["Decides: when an agent activates"]
    B --> E["03 - Technical stack"]
    E --> F["Decides: on-device inference, native app"]
    E -.->|"overturns rows 4, 5, 7, 8"| A
    E -.->|"resolves foreground-only"| C
    G["04 - Venue sessions and identity"] --> H["Decides: entry gate, identity, retention, onboarding"]
    G -.->|"resolves row 9, revises retention"| A
    G -.->|"improves sigma and placement"| C
    G -.->|"moves the trust boundary"| E
    I["05 - Data model and contracts"] --> J["Decides: schemas, bundle format, coordinate provenance"]
    K["06 - Ambient presence and earcons"] --> L["Decides: how the user knows an agent is there"]
    M["07 - Audio path and voice loop"] --> N["Decides: profile, mic, button, turn, recovery"]
    C --> I
    C --> K
    K --> M
    M -.->|"resolves the A2DP contradiction"| G
    M -.->|"revises STT, closes the AEC risk"| E
    K -.->|"adds earcon_event"| I
    P["10 - Product spec"] --> Q["Decides nothing: says what FlowGen is, what is undecided, and where docs disagree"]
    R["11 to 16 - product gaps"] -->|"consolidated by"| P
    A -.->|"consolidated by"| P
```

## Documents

| # | Document | Decision it serves | Status |
| --- | --- | --- | --- |
| 01 | [Viability constraints](docs/01-viability-constraints.md) | Who pays, native vs web, what we may remember | Researched; **partly superseded by 03 and 04** |
| 02 | [Bubble attachment spec](docs/02-bubble-attachment-spec.md) | When an agent attaches, holds, and releases | Design, unimplemented, untested |
| 03 | [Technical stack](docs/03-technical-stack.md) | On-device inference, native app, hybrid routing | Recommendation, nothing built |
| 04 | [Venue sessions and identity](docs/04-venue-sessions-and-identity.md) | Entry gate, personal agent, identity, retention, venue onboarding | Reconciliation; 4 questions settled 2026-11-11 |
| 05 | [Data model and contracts](docs/05-data-model-and-contracts.md) | Schemas, agent bundle, pool envelope, coordinate provenance | **Contract proposal. Phase 1 is implementable from it** |
| 06 | [Ambient presence and earcons](docs/06-ambient-presence-and-earcons.md) | How a user with a dark screen learns an agent is near | Specified; one delivery-path test outstanding |
| 07 | [Audio path and voice loop](docs/07-audio-path-and-voice-loop.md) | Bluetooth profile, microphone, talk button, turn lifecycle, recovery | Transport settled; the two Voxora legs marked open |
| 08 | [Work tracking and agent conventions](docs/08-work-tracking-and-agent-conventions.md) | How two AI agents record progress so two absent humans can read it | **Process, not product.** Both agents must read it before writing a ticket |
| 09 | [v1 milestones](docs/09-v1-milestones.md) | What v1 is, in what order it gets built, and how each stage proves itself | **The plan.** Seven milestones, two parallel tracks, one merge point |
| 10 | [Product spec](docs/10-product-spec.md) | What FlowGen is, for whom, and what v1 is not | **Consolidation. Decides nothing.** Lists 33 contradictions and 15 unowned gaps |
| 11 | [Beachhead](docs/11-beachhead.md) | Who the first customer is | **Recommendation, awaiting Anton.** Bounded first, a campus with a fest. Unmerged, PR #7 |
| 12 | [Business model](docs/12-business-model.md) | Who pays, how much, for what | **Recommendation, awaiting Anton.** Nothing tested with a buyer. Unmerged, PR #3 |
| 13 | [Spoken language](docs/13-spoken-language.md) | Which languages the agents speak | **Recommendation, awaiting Anton.** Published coverage only, nothing run on a device. Unmerged, PR #4 |
| 14 | [v1 platform](docs/14-v1-platform.md) | Which phone v1 runs on, and where React Native ends | **Recommendation, awaiting Anton.** Nothing measured. Unmerged, PR #2 |
| 15 | [User experience](docs/15-user-experience.md) | Every screen, permission and sound, v1 and venue | **Specification, nothing built.** 17 open questions, 5 of them contradictions. Unmerged, PR #5 |
| 16 | [What an agent is for](docs/16-agent-use-cases.md) | Use cases, and the content of v1's one agent | **Proposal.** The v1 agent's site facts are placeholders, filled on site at M5. Unmerged, PR #6 |
| — | [Field-walk protocol](docs/protocols/field-walk.md) | What a field walk must show, decided before anyone walks | **Protocol, not yet executable.** Needs a walk recorder nobody owns. Unmerged, PR #8 |

Links to 11–16 and the protocol resolve once their pull requests merge. Docs 08 and 09 have
newer versions on PR #1.

**Read order:** **10 first.** It says what the product is, separates what is settled from
what is only recommended, and points into everything below. Then 01 for the commercial and
legal frame, 03 for what the on-device decision changes about it, 04 for what the venue-session
flow changes about both, then 02 for the interaction mechanics. For building: **05, then 06,
then 07** — 05 is the schema everything writes into, and 07 depends on 06's threshold. **08 is
read once, before touching the board, and is the only document that is not about the product.
09 is read before picking up any ticket** — it says which of these documents you are currently
allowed to build against. 11–14 are read when the decision they recommend comes up, 15 before
building any screen, 16 before writing any bundle, and the field-walk protocol before anyone
walks.

**Biggest single unknown:** whether **Voxora runs on-device or calls a server.** If it is
server-side it contradicts doc 03's entire premise, and these venues have patchy signal. Doc 04
§Voxora lists the six properties that need writing down. Doc 07 was written so that the answer
cannot invalidate the audio transport either way.

**Biggest unmeasured risk:** **on-device TTS latency.** Published figures differ by ~20×, and
doc 07 G1 shows speech synthesis owning roughly half the pessimistic spread of an entire
conversational turn — more than every other leg combined, including the Bluetooth link three
documents worried about.

## Scope as of 2026-11-11

| Dimension | Decision |
| --- | --- |
| Deployment context | **Bounded outdoor venues** (gate, perimeter, surveyed agents) + sparse open-world placement |
| Entry | **QR scan at the venue entrance** — install prompt, age gate, and position anchor in one act |
| Placement authority | Venue authors its own agent set inside its perimeter; anyone may place in the open world |
| Access | Open — anyone may talk to any agent |
| Platform | **Native app** (React Native + Expo), forced by on-device inference |
| Inference | **On-device, tiered.** OS-supplied models where available, bundled Gemma 3n as fallback, cloud only as escalation |
| Voice loop | **Voxora**, our own in-house agent. Six of its properties are still undocumented |
| Audio hardware | **Any earpiece the user already owns. No FlowGen hardware.** Classic Bluetooth is the compatibility floor |
| Audio path | **A2DP output, half-duplex, no echo canceller.** Tap-to-talk via the media remote; barge-in is tap-to-interrupt |
| Exclusive tiers | **AirPods** — head-tracked spatial audio, so the agent sounds like it comes from its anchor. **Ray-Ban Meta** — 5-mic array, the real answer to outdoor capture |
| Presence cue | **A soft earcon** when containment ≥ 0.35, budgeted to ~5 per visit. Same threshold preheats the models |
| Positioning | Phone GPS, σ anchored at the surveyed QR. **We survey agent coordinates ourselves** — never sourced from Google Maps. BLE available via native but unused in v1 |
| Identity | One account per verified phone in v1. **One human = one account is real and intended, but off the roadmap** — so nothing may depend on uniqueness, and accounts must never be keyed on phone number |
| Memory | Three tiers: session (visit, on-device), visit history (structured, user-deletable), processing logs (server, contentless, ≥1 year per DPDP Rule 8(3)) |
| Agent model | A venue agent is a **signed content bundle**, not a deployed service. One local model interprets it |
| Explicitly out of scope for v1 | Roofed/indoor venues, beacon positioning, open chat transcripts, Aadhaar-based uniqueness, FlowGen-built hardware, open-mic voice activity detection as the turn trigger |

## Health warning

No number in these documents has been measured on real hardware yet. Values marked
**(tune)** are starting hypotheses derived from published figures, not results. Document 02
§8 lists the falsification tests, in the order that kills the project fastest.

Six things are cheap to settle and currently block more than their cost. They are milestone
**M0** in [09](docs/09-v1-milestones.md), which is the authoritative list — this table is a summary:

| Test | Unblocks | Effort |
| --- | --- | --- |
| **GPS σ standing still, in three ordinary environments** | Whether auto-attach exists at all — 02 §Falsification test 1, `R ≥ 2.15σ` | **An afternoon, and no code** |
| On-device TTS time-to-first-audio on target hardware | The largest risk in the project — 03 G4, 07 G1 | A day |
| Earbud mic over HFP vs phone built-in mic, outdoors, scored | The weakest link in the voice loop — 07 §The remaining hole | An afternoon |
| A2DP ⇄ HFP route-switch duration, and whether it clicks | Path C vs path B — 07 §Anchoring the route switch | An afternoon |
| **Does Voxora run on-device or call a server?** | Doc 03's entire premise, and the shape of the turn — 04 §Voxora | A conversation |
| **Pick the Android device floor** | Three separate decisions now wait on it: model fit (03), Doze behaviour (06), STT (07) | A decision, not a test |

The first and fifth rows are new as of 2026-11-12. Laying the work out as a sequence showed
that the **cheapest kill test in the project was scheduled last**, and that one question
filed as backlog was in fact gating the most expensive milestone. See
[09 §The gate that is missing](docs/09-v1-milestones.md) and [09 §Why FG-34 is a gate](docs/09-v1-milestones.md).
