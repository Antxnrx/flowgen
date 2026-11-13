# 10 — Product Spec

## Motive

Nine documents describe FlowGen, and none of them says in one place what the product is. Who
uses it, who pays, what a visit looks like from gate to history, and what v1 leaves out are
spread across docs 01–04 and 09. Several of those statements contradict each other. A third
person, or a third agent, cannot answer *"what is FlowGen?"* without reading about 3,700 lines.

On 2026-11-14 six sibling tickets each wrote one missing piece, and one more wrote the
field-walk protocol: who the first customer is ([11](11-beachhead.md)), who pays
([12](12-business-model.md)), which language the agents speak ([13](13-spoken-language.md)), which
phone v1 runs on ([14](14-v1-platform.md)), what the user sees and hears
([15](15-user-experience.md)), what an agent is for ([16](16-agent-use-cases.md)), and how a field
walk is judged ([protocols/field-walk](protocols/field-walk.md)). Each of the seven sits on its
own unmerged branch, and four of them end in a recommendation that only Anton can accept.

This document puts them together with docs 01–09. It does five things:

1. **States the product in one paragraph**, and keeps doc 09's v1 sentence beside it.
2. **Separates what is settled from what is only recommended.** A settled row cites the doc and
   date that settled it. A recommended row names the doc that recommends it and says, every
   time, that it is not decided.
3. **Draws the journey end to end**, gate → walk → chime → talk → leave → history, for v1 and
   for the venue product, and marks each stage as specified, proposed or open.
4. **Defines how we know it works.** M6's demonstration metrics, pilot metrics, and a risk
   register at the level of the product.
5. **Lists every contradiction and every unowned gap** found across docs 01–16, with the doc or
   ticket that should resolve each one. **None is fixed here.** Doc 08 §What an agent may do:
   flag a contradiction, do not quietly pick a side.

> **Where the numbers in this document come from.** Doc 08 §Invariant C says a value stated in
> two places is pinned by a test, or stated in one place. This document pins nothing, so it
> names tunables by their constant in
> [`attach-core/src/constants.ts`](../packages/attach-core/src/constants.ts) and field-walk
> thresholds by their criterion id (C1–C11, V1–V6) in
> [protocols/field-walk](protocols/field-walk.md). It does not restate their values. The few
> figures it does quote (a price band, a cost per visit, a market share) are each marked with
> their source, and **the source wins** if the two ever disagree.

Status: **consolidation. It decides nothing.** It depends on PRs #1–#8 for the linked documents.

---

## Graphs

### G1 — Who does what, and where the money would flow

Solid edges are settled. Dashed edges are **recommendations awaiting Anton** (doc 12), and no
money moves anywhere in v1.

```mermaid
flowchart LR
    V["Visitor<br/>own phone, own earpiece"] -->|"walks, hears a chime, taps, talks"| A["Agent at a surveyed coordinate"]
    F["FlowGen"] -->|"surveys every coordinate (04, 05)"| A
    F -->|"authors and signs the bundle (04 G5, 12)"| B["Signed, leased agent bundle"]
    O["Venue or organiser<br/>bounded, gated, outdoor (04)"] -->|"gate, signage, live endpoints (04, 05)"| B
    B -->|"downloaded at the QR gate (04)"| P["Phone: one on-device model (03)"]
    P -->|"interprets the bundle offline"| A
    S["Sponsor or CSR"] -.->|"funds the venue's fee (12, rec.)"| O
    O -.->|"flat fee per venue-edition (12, rec.)"| F
    V -.->|"pays nothing (12, rec.)"| F
```

Two things in this picture matter more than the rest. **The venue never deploys a model and
never pays for inference.** It ships a document and a list of URLs (04 G5). And **FlowGen walks
to every coordinate itself** (04 §Settled, 05 §Provenance). That makes a surveyed and authored
venue-edition, not a visitor, the real unit of cost (12 §Residual unit costs).

### G2 — The journey, gate to history, and how much of it is specified

```
  stage      v1 (doc 09)                       venue product (doc 04)            spec
  ─────────  ────────────────────────────────  ────────────────────────────────  ──────────────────
  GATE       none: builder's phone, built      QR at the entrance: install,      04 §Entry gate
             from source                       age gate, position anchor         15 V1–V3  [proposal]
  PREPARE    "Start walk": every permission,   same, plus bundle and offline     15 G3, G4 [proposal]
             sound check, tap check, on screen map download                       04 G5, 05 §Bundle
  WALK       phone in pocket, screen dark      same, many agents                 06 G3      specified
  CHIME      one soft earcon at P_NOTIFY,      same, five per visit at most      06 §Summary specified
             lock-screen card, withdrawn                                          values are (tune)
  NEARBY     "walk a little closer"            same                              06 §Promise specified
  ATTACH     confidence + dwell + slowed       same                              02 G5      built
             greeting?  ── OPEN ──                                                15 OQ3, 16
  TALK       tap, speak, hear a reply          same, actions land on a board     07 G5      specified
             tap-and-hold or tap-tap? ── OPEN ──                                  15 OQ1, 16
  LEAVE      bubble breaks, button released    same; what ends the VISIT ── OPEN  02 G5      built
             release cue ── OPEN ──                                               15 OQ5, OQ13
  HISTORY    none for the user; builders log   visit summary, Tier 2 history     04 G4
             turn text ── consent OPEN ──      user-deletable, Tier 3 ≥ 1 year    15 V7–V8  [proposal]
```

Read the right-hand column. **The middle of the journey is specified and partly built. Both
ends are proposals or open.** In v1 that is mostly fine, because v1 has no gate and no
returning users. The venue product is all ends.

### G3 — Four results already on the board decide most of the product

Docs 11 and 12 each drew a version of this graph. Put together, they show that the four open
product decisions mostly wait on results that are already ticketed.

```mermaid
flowchart TD
    S["FG-39 · sigma in three places"] --> BH["Beachhead (11)"]
    S --> MODE["auto-attach or picker-first v1 (09)"]
    V["FG-34 · Voxora on device or server"] --> BH
    V --> PAY["Payer and price (12)"]
    V --> STACK["Doc 03's on-device premise"]
    T["FG-10 · TTS first audio"] --> PAY
    T --> STACK
    M["FG-11 · earbud mic outdoors"] --> BH
    FL["FG-13 · Android floor"] --> PAY
    FL --> PLAT["Platform (14)"]
    L["Voxora property 7 · languages (13)"] --> LANG["Language (13)"]
    LANG --> PLAT
    PAY --> R["R1–R4 payer research (12) · NO TICKET, NO MILESTONE"]

    classDef gap fill:#f8d7da,stroke:#721c24
    class R gap
```

The shaded node is the odd one out. Every other input is a ticket in M0. **The question of
whether anyone will pay has no ticket and no milestone**, because doc 09's v1 sentence leaves
out the word *venue* on purpose (12 §What would falsify). v1 can be fully true and still say
nothing about revenue. That is §Gaps row 8.

### G4 — When each product risk is discovered, on doc 09's milestone axis

```
              M0      M1      M2      M3      M4      M5      M6      v1.1 / first pilot
              │       │       │       │       │       │       │       │
  σ           ●  FG-39                                                           09 G3
  Voxora      ●  FG-34                                                           09 §FG-34
  TTS         ●  FG-10                                                           03 G4, 07 G1
  earbud mic  ●  FG-11                                                           07 §Hole
  language    ○ ─ proposed M0 probe (13) ─────────────────────────────────────► ●  13
  bg capture  ○ ─ proposed probe (14) ──────────────► ●  found at M4 otherwise       14 §Detail
  gate 2 GB   ·                                                       ●          12 §2 GB
  Play policy ·                                                       ●          15 OQ9
  payer       ·                                                       ●          12 R1–R4

  ●  where it is discovered today      ○  where a sibling doc proposes to discover it instead
```

The bottom three rows sit past v1 because v1 is an internal iPhone build (09, 14). They are not
v1 risks. They are the first three things a pilot would hit.

---

## Summary

### The product in one paragraph

FlowGen puts AI voice agents at fixed outdoor coordinates. A visitor walks with the phone in a
pocket and their own earpiece in. Near an agent, a soft chime says something is there. Stopping
at it and tapping the earbud starts a short spoken conversation, and walking away lets it go
(02, 06, 07). An agent is not a deployed service. It is a signed content bundle, made of a
persona, knowledge files and a surveyed coordinate, that a model on the phone interprets. So it
works without signal, and the venue never pays for inference (03, 04 G5). The intended market is
**bounded outdoor venues in India**, with a gate, a perimeter and stalls. A QR scan at the
entrance installs the app, screens age, and anchors position (04). **Four things remain
undecided: who pays, which venue comes first, which language the agents speak, and which phone
v1 runs on.** Each has a recommendation (11–14), and none is decided.

v1 is narrower than the product, by design (09 G1):

> *"A person walking outdoors, phone in a pocket, discovers an agent they cannot see, and has a
> conversation with it."*

v1 has no venue, no gate, no account, no memory and no payer. It is one agent, on our phone,
walked by a stranger at M6 (09 §What v1 deliberately leaves out, §Open questions).

### Settled decisions

Each row cites the doc that settled it. "Settled" means a doc records the decision as made, with
a decider or a measurement behind it. It does not mean "measured on hardware". Per README §Health
warning, almost nothing is.

| # | Decision | Settled in | Caveat that still applies |
| --- | --- | --- | --- |
| S1 | A venue is **bounded, not roofed.** Roofed venues are v2 or later | 04 §"Enclosed" means bounded, Anton 2026-11-11 | 04 lists *expo* as a bounded type. 11 shows the largest one is roofed (§Contradictions X4) |
| S2 | **Voxora** is FlowGen's own in-house voice agent | 04 §Voxora, Anton 2026-11-11 | Six properties undocumented (04 §Voxora). 13 proposes a seventh, languages |
| S3 | **No FlowGen hardware.** Any earpiece the user owns. Classic Bluetooth is the floor | 04 §The earpiece, Anton 2026-11-11 | — |
| S4 | **We survey every agent coordinate ourselves.** Never from Google Maps | 04 §Settled, 05 §Provenance | Three places still say the venue does (X2) |
| S5 | One human = one account is **real and deferred.** Accounts are never keyed on a phone number | 04 §One human, rule 2; 05 `account` | — |
| S6 | A venue agent is a **signed, leased, immutable content bundle** that one local model interprets | 04 G5, 05 §Agent bundle | The bundle has no home for templates (X26) |
| S7 | The **personal agent** is the only writer to the context pool. The pool holds structured fields, never prose | 04 §The personal agent, 05 §Pool envelope, 03 §Security | Not in v1 (09) |
| S8 | **No open chat.** An action board, not a transcript | 04 §"No open chat" | `turn.text` stores transcripts anyway (X27) |
| S9 | **Three memory tiers.** Session on device, visit history user-deletable, contentless logs kept at least a year | 04 G4, DPDP Rule 8(3) | The Tier 2 period is open (04 §Still open) |
| S10 | **No behavioural profiling** anywhere | 01 row 10 | 16 §Guardrails rule 1 makes it platform code |
| S11 | **Native app**, React Native + Expo | 03 §Stack, README §Scope | 14 recommends reading this as "RN shell, native voice core" (X16) |
| S12 | **On-device inference**, tiered, with cloud only as escalation | 03 G5, G6 | Conditional on `FG-34`. Its India coverage is contested (X7, X9) |
| S13 | Attachment is **a confidence test on both edges**. Picker and unavailable modes are first-class, not errors | 02 §Attachment is a confidence test, §Three modes; built in `FG-15`, `FG-16` | Constants live in `attach-core`. G1 freeze is `FG-38` |
| S14 | Presence is **one soft earcon** at `P_NOTIFY`, through FlowGen's own audio session, under a per-visit budget. Its visual record is withdrawn on exit | 06 §Summary, §The chime is a promise | Threshold and budget are hypotheses (`FG-33`). Count of earcons contested (X24) |
| S15 | Audio is **A2DP output, half-duplex, no echo canceller**, tap to interrupt, and **never the loudspeaker** | 07 §Summary | How an utterance *ends* is contested (X21) |
| S16 | **v1 is one sentence**, seven milestones, an internal build with no App Store submission | 09 G1, §Summary, §What v1 deliberately leaves out | — |
| S17 | **GPS only.** BLE and beacons are out of v1 | README §Scope, 04 §"Enclosed" | — |
| S18 | An in-app **quiet mode**, because the silent switch cannot be read | 06 §The silent switch | Whether quiet mode still posts the card is open (15 OQ11) |

### Recommendations awaiting Anton — none of these is decided

| # | Decision | Recommendation (not decided) | Recommended in | What can overturn it | What accepting it changes |
| --- | --- | --- | --- | --- | --- |
| D1 | **Beachhead** | Bounded venues first. Among them, **a campus with an annual outdoor fest**, with melas second and heritage third. Expos are out of v1 because the large ones are roofed. Trails are not a beachhead, and the open world is deferred behind a stated re-entry condition | 11 §Short version, §What would change this | `FG-39` (σ under trees), `FG-34`, `FG-11`, or a dated pilot offer (11 G4) | 03 §Why coherent, README §Scope, 04 §"Enclosed", and 09's M6 location (11 §If accepted) |
| D2 | **Payer and unit** | The **venue or organiser pays**, often with sponsor money, per **venue-edition**. The visitor pays nothing. An overage clause covers cloud-served visits only. Visitor-paid survives only as a foreign-tourist test at heritage sites | 12 §Recommendation | `FG-34` server-side; R1 (fewer than 3 of 10 organisers sign); R2 (sponsors need identity data) | Answers both of 01's open questions as a recommendation (12 §What this does) |
| D3 | **Price** | **₹75k–2 lakh per venue-edition**, plus GST. **An estimate, never tested with a buyer.** 12 §Recommendation is the authority for the figure | 12 §Recommendation | R1 | — |
| D4 | **First wedge** | 11 says a campus with a fest. 12 says festivals and expos. **They disagree** (X5) | 11, 12 | Anton | One of the two PRs is amended before merge |
| D5 | **v1 language** | **Indian English only**, on device, with the architecture kept language-parametric: a locale on the bundle, a locale argument at preheat, and no template text hard-coded | 13 §A recommended v1 language set | Voxora property 7; a venue whose visitors would rather speak Hindi | 05 bundle gains a locale; 07 preheat takes one |
| D6 | **v1 platform** | **iOS only**, internal. A React Native + Expo shell with one **native Swift voice core**. An Android feasibility spike runs alongside M3, and Android follows in **v1.1** | 14 §Recommendation | v1 turns out to be shown on other people's phones (14 §Open questions) | README and 03 §Stack wording; 09 G4's M3 ledger; `FG-29` relabelled |
| D7 | **Where `FG-13` sits** | Move the Android floor from an M0 gate to the v1.1 gate | 14 §Effect on milestones | — | 09's gate ledger loses a row for v1 |
| D8 | **Voxora: device or server** (`FG-34`) | No recommendation is possible from outside. It is a conversation with whoever built Voxora | 04 §Voxora, 09 §Why FG-34 is a gate | — | Server-side reopens 03's premise, returns 12 to doc 01's per-minute regime, and moves 11 toward the campus |
| D9 | **Android floor** (`FG-13`) | No recommendation. 12 adds that the floor sets reach and marginal cost together, and 14 that the Indian floor is in practice the bundled-model tier | 03 §Open questions, 09 gate ledger, 12 G4, 14 §India-first | — | Model fit (03), Doze (06), Android ASR (07, `FG-29`), cost per visit (12) |
| D10 | **v1: one agent or three** | One for M6, then a same-day walk with three placed deliberately close, as an experiment | 09 §Open questions | — | — |
| D11 | **Where M6 walks, and who** | A tree-lined, building-adjacent campus, after `FG-39`. One stranger, no coaching, on our phone | 09 §Open questions, 11 §If accepted | `FG-39` | — |
| D12 | **The talk interaction** | The greeting plays as the reply to the **first tap**, never unprompted (16). Tap-to-start, tap-to-stop (15 S7 assumes it). One ambient earcon, plus feedback sounds that follow only a tap (15 OQ4) | 15 §Open questions 1–4, 16 §The greeting | A device check of what common earbuds send on one press | 07 G4, G5 and §Endpointing; 06 §What it should sound like; 04's "greets on arrival" |

### v1 versus later

Doc 09 is the authority for v1's scope. Its sentence is above, and its table
(09 §What v1 deliberately leaves out) is not restated here. It leaves out the venue QR gate,
more than one agent, the personal agent and pool, visit history and retention tiers, open-world
placement, the AirPods and Ray-Ban tiers, and App Store submission. The sibling docs push
several more things past v1, and none of those is decided:

| Item | v1 | Later | Where | Status |
| --- | --- | --- | --- | --- |
| Platform | iPhone only | Android in v1.1 | 14 | Recommendation |
| Language | Indian English | Hindi, then others; Hinglish needs a script policy first | 13 | Recommendation |
| Cloud route in the turn router | Disabled | Needs a definition that does not break "no claim beyond the bundle" | 16 G4, §Guardrails | Proposal |
| Agent subject | "The marker": wayfinding, help desk, one story, an account of itself | Use cases from the catalogue, chosen per venue | 16 §The v1 agent | Proposal |
| Exhibitor or stall agents | No | Only with venue-level curation; worst geometric fit | 16 §Exhibitor | Proposal |
| Open-world placement | No | After a moderation and IT-Rules posture, a placement path that does not need us to walk it, and σ under canopy | 11 §Re-entry condition | Recommendation |
| A payer | None | Venue or organiser per edition | 12 | Recommendation |
| Visitor-paid | No | A foreign-tourist test at heritage sites | 12 | Recommendation |
| Pre-rendered template audio | No | Once Voxora's TTS voice is known | 16 §Turn-type analysis | Proposal |

### Product success metrics

**At M6 (v1).** The exit is a demonstration, not a number: *"Walk it. Then let me walk it, and I
did not build any of this"* (09 §Exit criteria). The field walk that precedes it is judged by
the protocol, written before anyone walks. Its criteria are referenced here, not restated:

| What it shows | Criterion | Authority |
| --- | --- | --- |
| A stationary user is never let go | C1, C2 | protocols/field-walk §Pass and fail; 02 #5 |
| A passer-by is never pulled in | C3 | protocol; 02 #3 |
| Stopping at an agent attaches, often enough and fast enough | C4, C5 (C5 is predicted to fail at defaults) | protocol; 02 #4 |
| The chime reaches a walker before they are past | C6 | protocol; 06 G1 |
| Walking away releases, at the right place, once | C7, C8, C9 | protocol; 02 G4–G6 |
| Battery holds for a session | C10 | protocol; 02 #6 |
| The live walk replays exactly, so it is evidence at all | V1–V6 | protocol §Validity |
| M0's numbers exist and are written back into the docs | gate ledger rows | 09 §The gate ledger |
| A stranger finishes a conversation unaided | the M6 demo | 09 §Exit criteria |
| Turns mostly avoid the model | `turn.route` distribution against the marker's target | 16 §The v1 agent at a glance |

**There is no pass bar for turn latency.** Doc 03 G4 gives a conversational goal and doc 07 G1
gives the spread, but no document says what a passing tap-to-first-audio time is at M6. That is
an open question below, not something this document invents.

**At a first pilot (venue product).** No document defines pilot metrics, so every row below is
**proposed**. Each is computable from rows that docs 05 and 06 already specify, which is the
reason to choose them. Where a sibling doc gives a kill line, it is cited and not restated.

| Metric | Defined as (proposed) | Rows it reads | Bar |
| --- | --- | --- | --- |
| Install rate at the gate | installs ÷ QR scans | gate counter (12 R3) | 12 R3 gives the kill line |
| Cloud-served share | visits on the cloud-only tier, or with cloud TTS, ÷ visits | device-tier telemetry (03 G6) | 12 R3 gives an estimate |
| Gate download completion | first-run model downloads that finish on site ÷ started | download telemetry | none — 12 §2 GB |
| Attach precision | attaches followed by a turn before the break ÷ attaches | `attach_event`, `turn` | none |
| Chime-to-conversation conversion | chimes whose `outcome` is `attached` and that lead to a turn ÷ chimes actually played | `earcon_event` (`suppressed_by` null), `turn` | none |
| Conversations per visitor | agents with ≥ 1 turn, per `session` | `turn`, `session` | none |
| Decline rate | turns routed to decline ÷ turns | `turn.route` | none |
| Chimes that lied | notifications withdrawn without an attach ÷ chimes | `earcon_event.outcome = exited` | none — 06 §The chime is a promise |
| Battery per hour, **screen off** | drain over a visit | device telemetry | none. 02 #6 and C10 are for a screen-on walk |
| Thermal events | `thermal_state` above nominal, per visit | `attach_event.thermal_state` | none — 03 G2 |
| Sponsor report | attach, dwell and earcon counts per sponsored agent, contentless | the rows above | none — 12 §Sponsorship |

### Risk register, at product level

| # | Risk | If it goes wrong | Discovered by | Mitigation already written | Owner |
| --- | --- | --- | --- | --- | --- |
| K1 | **σ** is too large in ordinary places | Auto-attach does not exist, and v1 becomes picker-first | `FG-39`, M0 (09 G3) | Picker mode is first-class (02 §Three modes); the earcon still carries discovery (06 §Rescues picker mode) | Megh (field track) |
| K2 | **Voxora calls a server** | 03's premise fails. Cost per visit goes back to doc 01's level, about ₹47 against about ₹0.02 on device (12 G1, estimates). Patchy signal returns | `FG-34`, M0 | The audio path was specified so it survives either answer (07 §What stays open) | Anton |
| K3 | **On-device TTS** is too slow | The largest latency risk (03 G4, 07 G1) becomes the largest cost risk if it moves to the cloud (12 G1) | `FG-10`, M0 | A short spoken acknowledgement first (09 §Three ways v1 fails); OS voices join the bake-off (13) | Anton (bench track) |
| K4 | **Language**: the OS stack speaks only Indian English | A Hindi speaker needs a bundled ASR plus a ~2 GB model even on iOS (13 G2, G4) | Not ticketed; 13 proposes an M0 probe | v1 is English-only and language-parametric (13) | Anton |
| K5 | **Starting the mic from the background** is restricted on both platforms | M4's exit ("a tap starts the conversation", app not foregrounded) may be impossible as written | Not ticketed; 14 proposes a one-hour probe | Start every walk with an on-screen action (14, 15 G4); PushToTalk is the sanctioned iOS route (14) | Unowned — §Gaps row 3 |
| K6 | **Gate download size**: a no-system-model Android phone needs about 2 GB | The install cannot finish on a common daily data plan, and install rate is the most sensitive input to every revenue model (12 G3) | Not ticketed; only bites with Android at a venue | Venue Wi-Fi, a smaller model, or a pre-visit install drive, none costed (12 §2 GB) | Unowned — §Gaps row 7 |
| K7 | **Play background-location policy** | The venue product's Android story fails review, since "entertainment" is listed as a minimal benefit | 15 OQ9, at the first Play submission | Not affected in v1 (internal build) | Anton |
| K8 | **The earbud mic** outdoors | The weakest link in the voice loop (07 §The remaining hole) | `FG-11`, M0 | Capture path B: the phone's mic (07) | Anton (bench track) |
| K9 | **Habituation** to the chime | Users learn to ignore every agent (06 G5) | `FG-33`, M6 | Suppression policy and per-visit budget (06) | `FG-33` |
| K10 | **Nobody pays** | No revenue line found; reopen scope (12 G4) | Nothing scheduled — 12 R1–R4 | Recommendation D2 avoids competing with free comps for the visitor (12) | Unowned — §Gaps row 8 |
| K11 | **Survey and authoring labour** scale with venue-editions | FlowGen becomes a sales-and-services business before a software one (12 §What this costs) | First venue | The venue-edition is the pricing unit (12) | Anton |
| K12 | **Small-model prompt injection** | A bundle or a visitor steers the agent (03 G3) | Not tested | Structured pool (05); guardrails as platform code (16 §Guardrails) | — |
| K13 | **Licences** on Indic TTS | Voxtral TTS weights are non-commercial, and two of Piper's three Hindi voices are too (13 §TTS) | Already found | Use OS voices or a cloud voice (13) | — |
| K14 | **App Store** review of the headset-button claim | Distribution after v1 blocked (07 §Open questions) | First submission | v1 is internal (09) | Anton |
| K15 | **DPDP Rule 10** commences 13 May 2027 | Accounts at a venue gate need verified parental consent (01, 04 G1) | Calendar | DigiLocker token at the gate (04 G1) | Anton + counsel |

---

## Detail

### Who

FlowGen has four parties. Only the first two exist in v1.

| Role | Who it is | In v1 | In the venue product | Settled or not |
| --- | --- | --- | --- | --- |
| **Visitor** (end user) | A person walking with their own phone and earpiece. India-first, so most carry Android: iOS is about 5–9% of Indian phones (14 G1) | The builders, then **one stranger** at M6, on our phone (09 §Open questions) | A visitor at a bounded outdoor venue. At the recommended beachhead, students at a campus fest, including some under 18 (11 §Why a campus) | The kind of person is settled (04). Which venue is not (D1) |
| **Customer and payer** | Whoever signs and pays | **None.** v1 has no payer, and no milestone tests one (12 §What would falsify) | Recommended: the venue or organiser, often with sponsor money (12) | **Not decided** (D2–D4). 01 row 5 ("never a flat venue fee") was overturned by 03 and narrowed by 12 |
| **Venue** | A bounded outdoor area with a perimeter, a gate and stalls: festival, fairground, campus (04 §"Enclosed") | None (09) | Supplies the QR gate, signage, and any live endpoints, each with a declared offline fallback (04 §Offline versus live, 05 §Tool manifest). Never deploys a model or pays for inference (04 G5) | Settled, except *expo* (X4) and who authors the agent set (X2) |
| **FlowGen, operating** | Us | Builds the app, surveys the one anchor (`FG-30`), fills the marker's bundle on site (16), runs the field walk (protocol) | **Surveys every coordinate** (04, 05). In practice authors and translates bundles for the first venues (12 §Residual unit costs). Signs bundles (04 G5; key management open, 05 §Open questions). Hosts bundles and tiles (12) | Survey is settled (S4). Authoring ownership is contested (X2). Signing keys are deferred |

The fourth row is the one docs 01–09 underweighted. 12 prices it: the cost of standing up one
venue-edition is mostly labour, which is survey, authoring and QA, and labour does not get
cheaper with volume the way inference did (12 §What this costs). Festivals re-lay out every
edition, so that cost recurs. **The unit FlowGen sells and the unit FlowGen pays for are both
the venue-edition**, which is why 12 prices on it.

### The journey, v1

From 15 §Journey map — v1, condensed. 15 is the authority for screens and wording.

| # | Stage | What happens | Specified in | Status |
| --- | --- | --- | --- | --- |
| 1 | Install | Built from source onto our phone | 09 §Open questions | Leaning, not decided |
| 2 | Start walk | Every permission is asked here, on screen, because the moment of use has no screen. Then a sound check and a check that the earbud tap reaches the app | 15 G4, S1–S3 | **Proposal.** Backed by platform rules: iOS "Always" (15) and Android's microphone FGS (14, 15) |
| 3 | Walk | Phone in pocket, screen dark. 1 Hz inside a coarse ring | 06 G3 | Specified |
| 4 | Chime | One earcon at `P_NOTIFY`. A lock-screen card with no sound | 06 §Summary | Specified; threshold is (tune) |
| 5 | Nearby | Agent named, with a direction and "walk a little closer" | 06 §The chime is a promise, 15 S5 | Specified; can the user talk here? (X22) |
| 6 | Attach | Confidence, dwell and a speed gate | 02 G5, `attach-state` | Built (`FG-16`) |
| 7 | Greeting | Unprompted at attach, or as the reply to the first tap? | 04, 07, 16 | **Open** (X23, D12) |
| 8 | Talk | Tap, speak, hear a reply. Recovery for silence, low confidence and out-of-scope | 07 G5, §Recovery behaviour | Specified; how a turn ends is contested (X21) |
| 9 | Leave | Stretch, then break and cooldown. Button released, card withdrawn | 02 G5, 07 §Where the button comes from | Built (state machine); release sound open (15 OQ5) |
| 10 | History | None for the visitor. Builders log `turn` rows, including `turn.text` | 05 §Tables, 16 §Open questions | **Consent unspecified** (§Gaps row 2) |

### The journey, venue product

From 15 §Journey map — venue product and G2. Stages 3–9 above repeat across many agents.

| # | Stage | What happens | Specified in | Status |
| --- | --- | --- | --- | --- |
| 1 | Gate | QR sign at the entrance, scanned with the system camera | 04 §The entry gate, 15 V1 | Principle specified; mechanism a proposal; signage copy unowned (15 OQ17) |
| 2 | Install | Store install over gate data. Android phones without a system model also need about 2 GB of model | 04, 12 §2 GB | **Risk K6** |
| 3 | Age and account | A DigiLocker token proves age or parental consent. A verified phone, but an opaque account id | 04 G1, §One human | Principle settled; flow unspecified (15 V2) |
| 4 | Prepare | Permissions as v1. Bundle and offline map download. Position anchor at the surveyed QR | 04 §Entry gate job 3, 05 §Agent bundle | The anchor may not survive the install gap (X28) |
| 5 | Walk, chime, talk | The v1 loop across many agents. At most five chimes per visit | 06 §Suppression | Specified |
| 6 | Act | Actions such as "route me to the stage" land on the board, never what was said | 04 §"No open chat", 05 `action` | Specified |
| 7 | Leave | Perimeter exit, lease expiry, or a button? | 05 `session`, `lease_expires_at` | **Open** (15 OQ13; §Gaps row 9) |
| 8 | History | Visit summary: Tier 1 discarded, Tier 2 kept and deletable. Tier 3 contentless logs kept at least a year | 04 G4, 15 V7–V8 | Principle settled; Tier 2 period open |

### How the four recommendations fit together, and where they do not

**Language and platform reinforce each other.** 14 picks iOS for v1 partly because iOS has an OS
speech recogniser and an OS model. 13 shows both speak Indian English and no Indian language.
An English-only v1 (D5) is what keeps the iOS-first case (D6) as strong as 14 states it. If
Hindi becomes a v1 requirement, iOS loses its main advantage: it would need a bundled recogniser
and a bundled model, just as Android does (13 G2, 14 §India-first).

**Platform and payer pull apart later, not now.** v1 on iOS reaches about one Indian phone in
twenty (14 G1). That does not matter for an internal build. It matters at the first pilot,
where 12's cost model depends on which Android floor `FG-13` sets. So the platform decision for
v1 is cheap and the one for v1.1 is expensive, which is the split 14 proposes.

**Beachhead and payer disagree on the first wedge (X5).** 11 chooses a campus because it can be
re-tested every day, and concedes it is the weakest payer of the bounded options. 12 chooses
festivals and expos because they have sponsor money and no free competitor. 11 rules expos out
because the largest one is roofed. The two can be reconciled by 11's own question, *must the
first deployment also be the first invoice?* (11 §Open questions). If not, the campus is the
pilot and the festival is the first sale. That is Anton's call.

**All four depend on `FG-34`.** If Voxora calls a server, 11 moves toward the campus because of
Wi-Fi, 12 returns to doc 01's per-minute pricing, and 13's matrix may become Voxora's problem
rather than ours (13 §What it means for Voxora's six properties).

### Contradictions across docs 01–16

**33 contradictions.** Each row lists where it is, which document found it, and who should
resolve it. **None is fixed in this document or in any doc it cites.** Rows marked *this doc*
were found while consolidating.

| # | Contradiction | Where | Found by | Resolves it |
| --- | --- | --- | --- | --- |
| X1 | **Deployment context**: consumer open world, bounded venue, or both | 03 §Why this choice is coherent ("consumer open world"); 04 §"Enclosed" means bounded; README §Scope rows *Deployment context* and *Placement authority* | 11 | **Anton**, via D1 (`FG-41`) |
| X2 | **Who surveys or authors coordinates**: the venue, or us | "Surveyed by the venue": 02 header note, 04 G6. "Company authors … coordinates": 04 G5. "Venue authors its own agent set": README §Scope. **We do**: 04 §Settled, 05 §Provenance | 11, 12 | `DOC` ticket. 04 §Settled is the later, explicit answer |
| X3 | A citation that does not resolve: "01 §Placement authority" | 09 §What v1 deliberately leaves out. The row lives in README §Scope | 11 | `DOC` ticket against 09 |
| X4 | **Expo** is a bounded v1 venue type, but the largest one is roofed | 04 §"Enclosed" vs 11 G1 (IITF in exhibition halls) | 11 | Anton (scope), then `DOC` against 04 |
| X5 | **First wedge**: a campus with a fest, or festivals and expos | 11 §Short version vs 12 §Recommendation *First wedge* | this doc | **Anton** (D4). The other PR is amended before merge |
| X6 | **Signal claims with no source** | 03 §Why coherent ("trails have no signal"); 04 §Voxora and README ("patchy signal") | 11 | `DOC`: mark both unmeasured. A reading can share the `FG-39` outing |
| X7 | "**A large share of early users need no model download**" | 03 G6 vs iOS share (14 G1), Foundation Models English-only (13 G1), Gemini Nano flagship-only (12 §Detail) | 12, 13, 14 | `DOC` against 03 |
| X8 | **Pre-trip download** versus **install at the gate** | 03 §What it costs vs 04 §The entry gate. About 2 GB against a 1.5 GB/day plan (12) | 12 | `DOC` against 03 and 04; product choice with `FG-13` |
| X9 | "**Voice never leaves the device**" | 03 §What on-device overturns, rows 9–11, vs 03's own G5 (cloud escalation) and G6 (cloud-only tier) | 12 | `DOC` against 03 |
| X10 | "**Payers engage more**" is not supported by its citation | 01 row 6 | 12 | `DOC` against 01 |
| X11 | Bloomberg Connects "**1750+**" is stale, and its partners are museums v1 excludes | 01 row 3, §The 2.47% number | 12 | `DOC` against 01 |
| X12 | **Voxtral TTS licence**: Apache 2.0 or CC BY-NC 4.0 | 04 §Voxora (and 03's TTS shortlist) vs Mistral's announcement | 13 | `DOC` against 04 and 03 |
| X13 | "**Android has no OS-supplied ASR**" | 03 §Stack (STT, Android) and 07 §Speech recognition vs ML Kit GenAI Speech Recognition, with Hindi in beta | 13, 14 | `DOC` against 03 and 07; quality via `FG-29` |
| X14 | "Gemma 3n vs Whisper" is marked **closed on iOS**, but it is closed only for English | 03 §Open questions | 13 | `DOC` against 03 |
| X15 | Apple Intelligence's India language: "English (India)" or plain "English" | 13 §iOS vs 14 §India-first | this doc | One device check (13's one-line Swift test), then amend whichever PR is wrong |
| X16 | **React Native + Expo for both platforms** versus an iOS-only v1 with a native voice core | README §Scope, 03 §Stack vs 14 §Recommendation | 14 | Anton (D6), then `DOC` |
| X17 | **Android in M3**: "an Android device target exists" is an M3 assumption, and `FG-29` carries `ms:3` | 09 G4, gate ledger vs 14 | 14 | Follows D6 and D7 |
| X18 | The media remote is "**the only public route to a headset button press**" | 07 §Where the button comes from vs the PushToTalk framework | 14 | `DOC` against 07 |
| X19 | **Region monitoring relaunches a terminated app**, but not on Android with expo-location | 06 G3 vs 14 §Doc 07 and doc 06, translated | 14 | `DOC` against 06, at v1.1 |
| X20 | **An audio session "configured once"** with `.mixWithOthers`, versus becoming Now Playing to receive the button | 06 §The delivery channel vs 07 §Where the button comes from | 14 | Device test, then amend 06 or 07 |
| X21 | **How an utterance ends**: on button release, but the button sends one event with no release | 07 G4, G5 (`Capturing → Thinking: button up`), §Endpointing vs 07 §Where the button comes from | 15, 16 | **Anton** after an earbud check; `FG-21`/`FG-22`; amend 07 |
| X22 | **Can the user talk between `P_NOTIFY` and `P_ATTACH`?** | 07 G5 (`Armed → Capturing` on a tap) vs 06 §The chime is a promise ("cannot yet talk") | 15 | **Anton**; amend 06 or 07 |
| X23 | **Does the agent greet on attach?** | 04 §The spec, item by item ("greets on arrival"), 02 §Gates G6, 02 falsification test 4 ("time … to greeting") vs 07 G5 (no unprompted path). 16 proposes the first tap | 15, 16 | **Anton** (D12). If unprompted, 07 G5 gains a transition |
| X24 | **One earcon or four** | 06 §What it should sound like ("exactly one") vs 07 §Endpointing and §Recovery (press, "heard nothing", warm-up) | 15 | **Anton**; amend 06 |
| X25 | "**No column holds agent-authored free text destined for a prompt**", but the bundle is exactly that | 05 G2 vs 05 §Contracts (`persona.md`, `knowledge/*.md`) | 16 | Anton, via a doc 05 amendment |
| X26 | **The bundle has nowhere to put templates**, which two docs rely on | 04 (templated greeting), 07 §Recovery (speak the topics) vs 05 §Agent bundle | 16 | Anton, then `DOC` amends 05 (`templates.json`) |
| X27 | **Transcripts are stored** although prose is "never persisted" | 05 §Tables `turn.text` vs 04 G4 and README §Scope ("open chat transcripts" out of scope) | 16 | Anton |
| X28 | **The QR anchor may not survive an install** | 04 §The entry gate, job 3 (the scan is a fix with σ ≈ 0) vs the system camera scanning minutes before the app's first fix | 15 | Anton; amend 04 |
| X29 | **Approach-latency bar versus dwell** | 02 falsification test 4 ("~3 s") vs 02 §Parameters `T_DWELL` plus platform speed lag. C5 is predicted to fail | protocol | Anton, in doc 02 |
| X30 | **A decimated track** cannot replay its own transitions | 05 §Open questions vs protocol V1 | protocol | doc 05, at phase 3 |
| X31 | "**Nothing owns G1**" (the stationary freeze), but `FG-38` does | protocol §Preconditions row 6, §Open questions vs Jira `FG-38` (G0 and G1, `ms:1`, In Progress) | this doc | Amend the protocol on PR #8 (`FG-31`) |
| X32 | **Web-era wording left in doc 02** | 02 header ("consumer open world") and §Parameters tick-rate row ("web means foreground-only") vs 03 (native) and 04 (bounded) | this doc | `DOC` against 02 |
| X33 | **Two copies of the gate ledger** | README §Health warning vs 09 §The gate ledger | 09 | Already in 09 §Open questions; collapse at M0 exit |

Grouped by the doc each one asks to change: 03 is touched by nine rows, 07 and 04 by six each,
and 05 and 06 by four each. Doc 03 carried the founding assumptions, so most of the drift lands
there.

### Gaps: things nobody owns

Each row is work that no ticket owns today. The proposed ticket follows doc 08's template and
labels. **None of these tickets has been created.** That is Anton's call, or a later agent's
under doc 08.

| # | Gap | Why it matters | Found in | Proposed ticket (not created) |
| --- | --- | --- | --- | --- |
| 1 | **A walk recorder on the phone** | The field walk cannot run without it. `apps/survey` reads W3C geolocation, has no pedometer, runs no reducer and writes no rows. Doc 09 implies the M4 app does this, but no ticket says so | protocol §Preconditions row 5, §Open questions | `kind:build`, `phase:3`, `ms:5`, `needs:device`. Spec: protocols/field-walk §Recorder requirements. Field track, per 09 G5 |
| 2 | **Consent of the M6 stranger** to their speech being stored | `turn.text` stores the transcript, and nothing anywhere specifies consent | 16 §Open questions | `kind:decide`, `needs:human`, `ms:6`. Spec: 05 §Tables `turn`. 16 recommends a spoken consent line before the walk, and erasing `turn.text` after analysis |
| 3 | **Can capture start from the background?** | It is M4's exit criterion stated as a platform rule, and docs 06 and 07 never raise it | 14 §Detail | `kind:measure`, `needs:device`, `ms:0` or `ms:4`. About an hour with a Swift probe. 14 §Board changes item 1 |
| 4 | **Android feasibility spike** | The cheapest kill test for v1.1 | 14 §Recommendation | `kind:measure`, `needs:device`, no `ms:`. 14 §Board changes item 2 |
| 5 | **What a single earbud press sends**, on common earbuds | It decides X21 and the talk gesture (D12) | 15 §Open questions 1, S3 | `kind:measure`, `needs:device`, `ms:0`. Could share `FG-12`'s device session |
| 6 | **A language probe**: print `SpeechTranscriber.supportedLocales`; run 20 Hindi clips through Gemma 3n E2B | Settles X15 and the cheapest half of K4 | 13 §Open questions, 14 §Open questions | `kind:measure`, `needs:device`, `ms:0` if Anton adds a language row to M0 (13) |
| 7 | **The gate download** for an Android phone with no system model | Risk K6. Only bites with Android at a venue | 12 §The 2 GB model meets the 1.5 GB day | `kind:decide`, gated on `FG-13`, at v1.1 |
| 8 | **Payer research R1–R4** | No milestone schedules them, and v1 can be true without answering them | 12 §What would falsify | One `kind:measure`, `needs:human` ticket per test, no `ms:` |
| 9 | **What ends a visit**, for v1 and the venue | The per-visit chime budget, `session` closure and the visit summary all depend on it | 15 §Open questions 13 | `kind:decide`. Spec: 05 §Tables `session` |
| 10 | **`templates.json`** in the bundle contract | M3 needs a greeting, topic labels and match phrases, and 05 has no home for them (X26) | 16 §Open questions | `kind:doc`, `doc:05`, `ms:3` |
| 11 | **Filling the marker's bundle on site** | 16's ten placeholder facts must be observed at the anchor, and only the emergency line must not be wrong | 16 §The v1 agent | `kind:build`, `needs:human`, `ms:5`. Spec: 16 §`knowledge/*.md` |
| 12 | **A falsification test for the break edge** | Doc 02's tests probe attaching three ways and never test letting go | protocol §Open questions | `kind:doc`, `doc:02`. The protocol's C7–C9 are the draft |
| 13 | **Play background-location review** | Risk K7 | 15 §Open questions 9 | `kind:decide`, before any Play submission, at v1.1 |
| 14 | **Release and thinning sounds** | The user cannot tell "let go" from "broken" (15 E5, E6) | 15 §Audio-cue inventory | Fold into the `FG-16` lineage, or `kind:decide` at M6 |
| 15 | **Voxora property 7**: which languages, and code-mixed input | It decides whether 13's matrix is FlowGen's problem or Voxora's | 13 §What it means for Voxora's six properties | **Not a new ticket.** Add it to `FG-34`'s questions |

---

## Open questions

Product-level questions that the tables above leave open. Questions already owned by a sibling
doc are cited, not repeated.

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Accept, amend or reject D1–D12? | Every one is a recommendation. This doc only collects them | **Anton** |
| Must the first deployment also be the first invoice? | It reconciles X5. If yes, the mela moves up to first and iteration slows to once a year (11) | **Anton** |
| Should v1 test anything about payment? | v1's sentence excludes the venue, so a fully true v1 says nothing about revenue (12, G3 above) | **Anton**. §Gaps row 8 |
| What is the pass bar for turn latency at M6? | No doc sets one. 03 G4 gives a goal and 07 G1 a spread | **Anton**, after `FG-10` |
| What are the pilot metrics' bars? | Every pilot metric above is proposed and has no threshold except where 12 R3 gives a kill line | **Anton**, before the first pilot |
| Does a language row join M0? | 13 proposes it. Both probes are under an hour | **Anton**. Doc 09 is the plan of record |
| Hand or pocket during the field walk? | The protocol defaults to hand so its σ compares with `FG-39`. The v1 sentence says pocket | **Anton** (protocol §Open questions) |
| How does the user talk to the personal agent? | 04 gives it no voice surface, and the earbud is claimed only inside a bubble (07) | **Anton** (15 §Open questions 16) |
| What does the cloud route answer? | A larger model over the same bundle adds no facts. An open-domain one breaks "no claim beyond the bundle" | **Anton** (16 §Open questions) |
| Should README §Scope point here instead of restating the scope? | README §Scope and this doc now both describe the product. Doc 08 §Invariant C says one of them should point to the other | **Anton**, at merge |
| Who files the `DOC` tickets for X1–X33? | Doc 08 §DOC holds them. One ticket per target doc keeps them reviewable | Either agent, after Anton has read this |

---

## Sources

**Docs 01–09, in this repository**

- [01 — Viability constraints](01-viability-constraints.md): rows 3, 5, 6, 10; §Open questions.
- [02 — Bubble attachment spec](02-bubble-attachment-spec.md): G2b, G5, §Parameters, §Gates,
  §Attachment is a confidence test, §Three modes, §Falsification tests.
- [03 — Technical stack](03-technical-stack.md): G2–G6, §Stack, §What on-device overturns,
  §What it costs, §Why this choice is coherent, §Security, §Open questions.
- [04 — Venue sessions and identity](04-venue-sessions-and-identity.md): G1, G4–G6, §The spec item
  by item, §"Enclosed" means bounded, §The entry gate, §One human, §The personal agent,
  §"No open chat", §Voxora, §Offline versus live, §The earpiece, §Open questions.
- [05 — Data model and contracts](05-data-model-and-contracts.md): G2, §Tables, §Contracts,
  §Provenance, §Pool envelope, §Agent bundle, §Open questions.
- [06 — Ambient presence and earcons](06-ambient-presence-and-earcons.md): G1, G3, G5, §Summary,
  §The earcon rescues picker mode, §The chime is a promise, §The delivery channel, §The silent
  switch, §What it should sound like.
- [07 — Audio path and voice loop](07-audio-path-and-voice-loop.md): G1, G4, G5, §Summary,
  §Recovery behaviour, §The remaining hole, §Where the button actually comes from,
  §Endpointing, §Speech recognition, §What stays open.
- [08 — Work tracking and agent conventions](08-work-tracking-and-agent-conventions.md), as
  amended on PR #1: §Invariant C, §What an agent may do, §Epics, §Labels, §The mandatory
  description template.
- [09 — v1 milestones](09-v1-milestones.md), as amended on PR #1: G1, G3–G5, §The seven
  milestones, §The gate ledger, §What v1 deliberately leaves out, §Exit criteria, §The three
  ways v1 fails, §Why FG-34 is a gate, §Open questions.
- [README](../README.md): §Scope as of 2026-11-11, §Health warning.

**Sibling docs written 2026-11-14 (unmerged when this was written)**

- [11 — Beachhead](11-beachhead.md), `FG-41`, PR #7: §Short version, G1–G4, §Summary,
  §If the recommendation is accepted, §Why a campus first, §What would change this, §Open questions.
- [12 — Business model](12-business-model.md), `FG-42`, PR #3: G1–G4, §Residual unit costs,
  §Recommendation, §Why "marginal cost approaches zero" is weaker in India, §The 2 GB model meets
  the 1.5 GB day, §What would falsify, §What this costs, §Open questions.
- [13 — Spoken language](13-spoken-language.md), `FG-43`, PR #4: G1, G2, G4, §What it means for
  doc 03's picks, §What it means for Voxora's six properties, §A recommended v1 language set,
  §TTS, §Open questions.
- [14 — v1 platform](14-v1-platform.md), `FG-44`, PR #2: G1–G4, §Recommendation, §Doc 07 and
  doc 06 translated, §Starting capture from the background, §Claiming the button conflicts with
  ducking, §What changes for India-first, §Effect on milestones, §Open questions.
- [15 — User experience](15-user-experience.md), `FG-45`, PR #5: G1–G5, §Journey map — v1,
  §Journey map — venue product, §Screen inventory, §Permission sequence, §Audio-cue inventory,
  §Open questions.
- [16 — What an agent is for](16-agent-use-cases.md), `FG-46`, PR #6: G1–G4, §The catalogue,
  §The v1 agent, §The greeting, §Guardrails, §Open questions.
- [protocols/field-walk](protocols/field-walk.md), `FG-31`, PR #8: §Pass and fail, §Validity,
  §Preconditions, §Recorder requirements, §Open questions.

**Code and board**

- [`packages/attach-core/src/constants.ts`](../packages/attach-core/src/constants.ts): `P_ATTACH`,
  `P_NOTIFY`, `R_TARGET` and the other named constants.
- Jira `FG` board, read 2026-11-14: `FG-38` (G0 and G1 fix pipeline, `ms:1`, In Progress), and
  `FG-10` `FG-11` `FG-12` `FG-13` `FG-29` `FG-34` `FG-39` as cited in doc 09.
