# 04 — Venue Sessions, the Personal Agent, and Identity

## Motive

The venue-session specification is not an addition to docs 01–03. It changes three premises
they were built on:

1. There is now a **bounded venue** with a surveyed perimeter, not open world.
2. There is now a **mandatory entry gate** — a QR scan — before the first word is spoken.
3. There is now a **persistent identity**: one human, one account.

Each premise either resolves an earlier open question or reopens a settled decision. This
document does the reconciliation explicitly, because silently merging it would leave doc 01
asserting "no accounts in v1" while the flow requires accounts.

Three questions this document raised were answered by Anton on 2026-11-11 and are now settled
in place: a venue is **bounded, not roofed**; **Voxora is our own in-house voice agent**; and
the earpiece is **ours, not venue-issued**. "One human = one account" is **real and intended
but deferred past v1** — and the first draft of this document was wrong to call it
unenforceable, which §One human records rather than hides.

Scope: venue-bounded sessions, personal agent, identity, retention, venue onboarding.
Status: **reconciliation and recommendation, nothing built.**

---

## Graphs

### G1 — The entry gate is what makes accounts legal

Doc 01 ruled out accounts. The reasoning was a chain, and the new flow breaks its first link.

```mermaid
flowchart TD
    A["Doc 01: agent in a public place"] --> B["Anyone may walk up and speak"]
    B --> C["No moment exists to establish age"]
    C --> D["Cannot obtain parental consent"]
    D --> E["No accounts in v1"]

    F["Doc 04: QR scan at venue entrance"] --> G["An onboarding moment now exists"]
    G --> H["DigiLocker virtual token proves age and parenthood"]
    H --> I["Underlying document never retained by us"]
    I --> J["Accounts become lawful"]
    J -.->|"invalidates"| C
```

The new flow does not overrule doc 01's legal finding — it removes the fact the finding rested
on. DPDP Rule 10(2)(b) names Digital Locker Service Providers explicitly, and the token
mechanism lets a parent prove identity and parental status **without the platform touching the
document**. Rule 10 commences 13 May 2027.

### G2 — One human = one account: phones cannot do it, UID tokens can

> **Deprioritised 2026-11-11 ("don't worry about UIDAI").** Kept because the research is correct
> and hard to re-derive, and because it sets **one design rule that must be obeyed in v1** — see
> §One human. Everything else here is for whenever uniqueness comes back on the roadmap.

The requirement is Sybil resistance. Phone-number verification does not deliver it.

```
  accounts one human can lawfully hold      1 block = 1 account
                      ├────┼────┼────┼────┼────┼────┼────┼────┤
                      0    5   10   15   20   25   30   35   40

  design intent        █                                          1
  SIMs per Aadhaar, voice
                       █████████                                  9
  SIMs per Aadhaar, incl. M2M
                       ██████████████████                        18
  observed in one fraud case
                       ████████████████████████████████████▸    658  (off scale)
```

The mapping is many-to-many in both directions: multiple Aadhaar numbers may be linked to a
single mobile number, including family members of any age. Phone-OTP uniqueness is therefore
**theatre** — it raises the cost of a second account from zero to about ₹20, and nothing more.

But there is a mechanism built for exactly this, and it does not require us to hold an Aadhaar
number.

```mermaid
flowchart TD
    A["User authenticates via Aadhaar, Limited KYC"] --> B["UIDAI returns a UID Token"]
    B --> C["72 chars, derived from Aadhaar plus our entity ID"]
    C --> D["Same human, same token, forever, for us"]
    C --> E["Different for every other entity, so not a tracking key"]
    D --> F["Unique constraint on the token equals one human one account"]
    G["We store the token only"] --> H["Aadhaar number never enters our DB or logs"]
```

UIDAI's guidance is explicit: agencies should **seed their database with the UID token** and
their databases and logs must never contain Aadhaar numbers. Uniqueness is enforced by a
`UNIQUE` constraint, and the privacy cost is far lower than I assumed in the first draft —
the token is pseudonymous and entity-scoped by construction.

The barrier is regulatory eligibility, not technology. The **Aadhaar Authentication for Good
Governance (Social Welfare, Innovation, Knowledge) Rules, 2025** (notified 31 January 2025)
opened Aadhaar authentication to private entities for the first time, for purposes including
fostering innovation and improving service delivery. The path is: proposal to the relevant
ministry → forwarded to the Centre → UIDAI examines → MeitY approves → the ministry publishes
the entity. Approval requires **demonstrating DPDP, IT Act and SPDI compliance.**

That last requirement is why deferring implementation is not merely acceptable — it is the
only possible order of operations. You cannot demonstrate a compliance posture you have not
built yet.

### G3 — The earpiece can consume the entire latency budget before the model runs

The spec adds "a physical earheld device". Which Bluetooth generation it is decides whether
that helps or kills the product.

```
  latency added by the audio path alone     1 block = 25 ms
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┤
                      0   25   50   75  100  125  150  175  200  225  250 ms

  whole conversational budget
                       ████████                                      200 ms
  LC3plus              ▌                                            5–15 ms
  LC3 / LE Audio       █▏                                          20–30 ms
  classic Bluetooth HFP
                       ██████░░░░                                 150–250 ms

  █ measured floor   ░ measured ceiling
```

Classic Bluetooth spends the **entire** 200 ms conversational budget on transport, before STT,
inference or TTS. It also forces the link from stereo A2DP down into narrowband HFP the moment
the mic opens, and speech recognition measurably degrades on a headset mic versus the phone's
built-in one. Echo cancellation is hardest on exactly this link, because speaker-to-mic delay
is long and moving — which is barge-in, the feature the whole conversational feel depends on.

LE Audio with LC3 inverts all three: 20–30 ms, super-wideband voice over HFP 1.9, one codec for
both profiles.

> **Amended 2026-11-11.** An earlier draft made LE Audio a hard device requirement, on the
> assumption we would ship the hardware. We will not — the user brings any earpiece. So the
> classic-Bluetooth bar above is not an edge case to exclude, it is the **compatibility floor
> we must work inside.** That is a software problem now, and
> [07 — Audio Path and Voice Loop](07-audio-path-and-voice-loop.md) solves it with tap-to-talk
> rather than an open mic. LC3 becomes an *optimisation* we detect and exploit, not a gate.

### G4 — Three memory tiers, three different lifetimes

The spec wants session memory, a visible action history, and agents that "aren't forever open".
DPDP wants erasure on purpose-fulfilment *and* a minimum log retention. Those reconcile only if
memory is tiered.

```mermaid
flowchart TD
    A["User speech and agent turns"] --> B["Tier 1 - session memory"]
    B --> C["On device, personal agent, lives for the visit"]
    C --> D{"Visit ends"}
    D --> E["Tier 2 - visit history"]
    E --> F["On device, structured actions only, user may delete"]
    D --> G["Tier 1 discarded, prose never persisted"]
    A --> H["Tier 3 - processing logs"]
    H --> I["Server, metadata only, no content, minimum one year"]
```

Rule 8(3) requires a Data Fiduciary to retain personal data, traffic data and processing logs
for a **minimum of one year** from the date of processing. Doc 01's "per-visit ephemeral, keep
nothing" is therefore not the compliant answer once accounts exist — it is the *non*-compliant
one. The compliant shape is: erase content on purpose-fulfilment, retain contentless logs.

The three-year inactivity erasure rule applies only to e-commerce entities with 2 crore or more
registered users, so it does not bind us at launch. The retention clock is ours to define.

### G5 — A venue agent is a signed bundle, not a deployed service

"Plug and play endpoints" and "on-device inference" only coexist if the venue ships content, not
compute. There is one model on the phone; a venue agent is something that model *interprets*.

```mermaid
flowchart TD
    A["Company onboards in backend"] --> B["Authors persona, knowledge, coordinates"]
    B --> C["Declares tool manifest with endpoints"]
    C --> D["Platform signs the bundle"]
    D --> E["QR at entrance resolves to bundle"]
    E --> F["Downloaded once at the gate"]
    F --> G["Local model interprets it, offline"]
    G --> H{"Turn needs live venue data"}
    H -- "no" --> I["Answer offline"]
    H -- "yes, online" --> J["Call declared endpoint"]
    H -- "yes, offline" --> K["Answer with stated staleness"]
```

This is what makes the spec coherent. The venue never deploys a model, never pays inference,
and cannot execute code on the user's device. It supplies a document and a list of URLs.

### G6 — The venue perimeter is new information the bubble spec did not have

Doc 02 assumed open world: crowd-placed agents, a server-side nearest-agent query, and raw GPS.
A bounded venue improves all three.

```
                 ┌──────────── venue polygon, known ────────────┐
                 │                                              │
   QR ▣ entrance │   ◉ agent, surveyed at placement             │
   known position│                                              │
   σ resets here │          ◉           ◉                       │
                 │                                              │
                 └──────────────────────────────────────────────┘

   open world (doc 02)              inside a venue (doc 04)
   ─────────────────────            ──────────────────────────
   σ from scatter only       →      σ reset at a surveyed QR anchor
   agent index on server     →      whole agent set downloaded at the gate
   positions crowd-placed    →      positions surveyed by the venue
   dedup = moderation        →      dedup = the venue's own floor plan
   clustering emergent       →      clustering designed
```

Doc 02 §"Resolving multiple candidates" called density "emergent, not designed" and concluded
the picker would be the common path. Inside a venue it is **designed**, by someone with a
commercial interest in it working. That is a materially easier problem.

---

## Summary

### What the new spec does to each earlier decision

| Earlier decision | Where | Effect | Now |
| --- | --- | --- | --- |
| No accounts in v1 | 01 row 9 | **Resolved** | Entry gate creates the age-screening moment. Accounts lawful via DigiLocker token |
| Per-visit ephemeral memory, keep nothing | 01 §DPDP | **Reopened** | Rule 8(3) mandates ≥1 year of contentless logs. Three tiers, G4 |
| Download friction is the dominant cost | 01 rows 1–3, 03 | **Confirmed and softened** | QR at the gate is the lowest-friction install prompt there is. Bring-your-own earpiece keeps it that way — no device purchase standing in front of a product nobody has tried |
| Open world, emergent density | 02 §Resolving | **Narrowed** | Venue-bounded, surveyed, designed density. Picker becomes the exception again |
| GPS-only, outdoor-first | 01 row 7, 03 | **Confirmed** | "Enclosed" means *bounded*, not roofed (Anton, 2026-11-11). GPS stands, beacons stay out of v1, roofed venues are v2+ |
| Pool handoff: structured fields, never prose | 03 §Security | **Strengthened, and blast radius widened** | Personal agent becomes the sole pool writer. But a persistent pool means poisoning now outlives the visit |
| Cloud voice stack | 03 | **Unaffected, owner changed** | Voxora is in-house. No vendor pricing or lock-in, but it must now meet doc 03's thermal and G3's latency budgets itself. Six properties still undocumented |
| Foreground-only | 02 §9, 03 | **Stays resolved** | Native. Earpiece plus screen-off is now the primary interaction, not a bonus |

### The spec, item by item

| Spec item | Decision | Lives in |
| --- | --- | --- |
| Venue = enclosed geographical area | **Bounded, not roofed** (confirmed). Outdoor bounded venues in v1 | This doc, §Enclosed |
| QR scan at entrance | Three jobs at once: install prompt, age gate, position anchor | G1, G6 |
| Offline map download | PMTiles extract via MapLibre Native. A venue-scale extract is single-digit MB | 03 stack row |
| Physical earheld device | **Any earpiece the user owns.** No FlowGen hardware. Ray-Ban Meta and AirPods get exclusive support later | §The earpiece, [07](07-audio-path-and-voice-loop.md) |
| Agent greets on arrival | Templated turn, never touches the LLM | 03 G5 |
| Walk to agent, converse | Doc 02 unchanged, with σ reset and local index | G6 |
| Personal agent renders the map | Personal agent is the only UI-privileged component | §The personal agent |
| Continuity across agents | Personal agent projects the pool; venue agents never read it directly | §The personal agent |
| In-app action section | Structured action board, not a chat transcript | §No open chat |
| Short-term session memory | Tier 1, on-device, discarded at visit end | G4 |
| One centric context pool | One pool **per user**, owned by the personal agent | §The personal agent |
| History with actions mapped | Tier 2, structured, user-deletable | G4 |
| Agents not forever open | Bundle lease expires with the visit | G5 |
| Backend for onboarding company agents | Bundle authoring and signing, not model hosting | G5 |
| Plug and play endpoints | Tool manifest, with mandatory offline fallback per tool | G5, §Offline versus live |
| One human = one account | **Off the roadmap for now.** One v1 rule survives: never key accounts on phone number | G2, §One human |
| Agent coordinates | **We survey them ourselves**, per venue — not venue-authored | [05](05-data-model-and-contracts.md) §Provenance. **Do not source from Google Maps**, see there |

---

## Detail

### "Enclosed" means bounded — confirmed

**Confirmed by Anton, 2026-11-11.** A venue is a *bounded* area, not a roofed one: a perimeter,
a gate, and stalls — a festival, expo, fairground or campus.

This is the reading that keeps the spec consistent with docs 01–03 rather than in conflict with
them. GPS works. BLE beacons stay out of v1. And the perimeter stops being a complication and
becomes an asset (G6): a known polygon, a surveyed entrance, and agent positions placed against
a real floor plan.

Roofed venues would have reopened doc 01 row 7 in full and made v1 a hardware business —
beacon survey per venue, installation labour, and a maintenance obligation on hardware we do
not own. **That is explicitly v2 or later.** Keep it out of v1 scope decisions; the economics
in doc 01 do not cover it.

### The entry gate is worth more than it looks

The QR scan is doing three unrelated jobs, and it is the cheapest point in the whole flow to do
any of them:

1. **Install prompt at the moment of intent.** Doc 01's wall was that nobody installs an app
   for a place they have not reached. At the gate, they have reached it.
2. **Age screening.** Per G1, this is what makes the entire account-and-history design lawful.
3. **Position anchor.** The QR is at a surveyed coordinate. Scanning it is a fix with σ ≈ 0,
   which lets doc 02's `sigmaFrom` start from truth instead of a platform accuracy label that
   doc 02 §"Getting σ" already showed lies by ~1.6×.

Job 3 is free and nobody would have thought to ask for it. Take it.

### One human = one account: real, deferred, and it must not need a migration

**Decided 2026-11-11: the requirement stands, implementation is deferred.** The first draft of
this document called it unenforceable. That was wrong — it conflated the mechanism with the
mechanism I happened to know about. The correction matters, so it is recorded rather than
quietly fixed.

What is true: phone-OTP cannot deliver it, for the reasons in G2. What is also true: the **UID
Token** is designed for precisely this, gives permanent per-entity uniqueness, and requires us
to store *no* Aadhaar number. Private-entity eligibility exists as of the Good Governance Rules
2025, gated on a ministry proposal and a demonstrated DPDP posture.

**Status 2026-11-11: off the roadmap for now.** Anton's call, and a reasonable one — MeitY
approval is slow, requires a DPDP posture that does not exist yet, and uniqueness buys nothing
during the three build phases ahead. What follows is the regime table for when it returns, plus
the one rule that must be obeyed **now** regardless.

| | Now (v1) | Later (post-approval) |
| --- | --- | --- |
| Identity proof | Verified phone + device attestation | Aadhaar Limited KYC |
| Uniqueness | Weak. A second account costs ~₹20 | **Guaranteed.** `UNIQUE` on UID token |
| Age screening | DigiLocker token at the gate (G1) | Comes free with e-KYC — same step |
| Duplicates | Moderation heuristics only | Structurally impossible |

Two design rules follow. The first is free. The second is the **only part of this section that
constrains v1**, and it is the reason the section is still here.

> **1. Nothing in FlowGen may be secure *because* accounts are unique.** They are not, and
> will not be for the foreseeable future. Per-account rate limits are speed bumps, not
> defences. Anything that must resist a determined attacker needs a second mechanism:
> venue-side throttling, bundle signing, or server-side spend caps.

> **2. Never key an account on a phone number.** Opaque internal ID from the first migration,
> with any future identity proof as a nullable, uniquely-indexed column beside it.

Rule 2 costs one column today. Skipped, it costs an account-merge project later: two histories,
two action logs and two context pools per affected human, with no reliable way to know which
pairs to merge, and user-visible data loss when you guess wrong. It is cheap insurance against
a decision that has merely been *deferred*, not cancelled — and it is equally good insurance if
identity ends up arriving by some route other than UIDAI.

### The personal agent is the trust boundary, and that is its real value

The spec introduces the personal agent as a convenience: it holds memory and draws the map.
Architecturally it is more important than that. It is the **only component the user owns.**

| Component | Owner | Trust |
| --- | --- | --- |
| Personal agent | User, on device | Trusted |
| Context pool | User, on device | Trusted store, untrusted contents |
| Venue agent bundle | Third-party company | Untrusted content, signed provenance |
| Venue endpoints | Third-party company | Untrusted responses |
| User's own speech | User | Untrusted input, contained to own session |

Doc 03 §Security put the boundary *between agents* and defended it with a structured handoff
schema. With a personal agent, the boundary moves somewhere much better:

- The personal agent is the **sole writer** to the pool.
- Venue agents never read the pool. They receive a **projection** the personal agent builds —
  the same enum-and-ID schema from doc 03, now produced by a trusted component rather than
  negotiated between two untrusted ones.
- A venue agent that wants something remembered submits a **structured intent**, which the
  personal agent validates against a schema and may refuse.

That is a strictly stronger position than doc 03 described, and it concentrates the security
budget in one place — the one place where it is also worth spending a larger or more carefully
aligned model.

**The cost, which must be said plainly:** doc 01 observed that a per-visit pool that evaporates
contains memory poisoning, because "an attacker who poisons their own pool mostly harms their
own session, and the pool evaporates at the end of the visit." A persistent pool with a
cross-venue history removes that containment. Poisoning now **outlives the venue**. The
structured-intent gate above is what replaces evaporation as the defence, so it is now
load-bearing rather than belt-and-braces.

### "No open chat" is three constraints agreeing

The spec rules out a chat UI in favour of an action board. That is not only a UX preference:

- **DPDP:** no transcript rendered means no transcript to retain or erase (G4, tier 2).
- **Thermal:** doc 03 G2's ceiling is hit by long contexts. An action board implies short,
  closed turns rather than an ever-growing transcript.
- **Model capability:** doc 03 G1 noted iOS Safari dies past ~4,096 tokens of context; even
  native, a 2–3B model degrades on long multi-turn history.

Three independent constraints pointing at the same interface is a strong signal. Keep it.

### Voxora is in-house, and that changes what must be documented

**Confirmed by Anton, 2026-11-11: Voxora is our own voice agent, built in-house.** Disregard
the external products sharing the name — there are at least five unrelated ones (two AI
receptionist platforms, an open-source live chat, a Python STT SDK wrapping Groq's cloud, plus
the confusables Voxara and Voxera). None of them is this. It is not on the `Antxnrx` GitHub
account or anywhere on this machine, so it cannot be read from here.

Being in-house removes a risk and adds an obligation. The risk removed: no third-party per-
minute pricing, no vendor lock, no data leaving to someone else's cloud by default. The
obligation added: **Voxora now has to meet doc 03's constraints itself, and nobody else will
fix it for us.** Specifically, it must satisfy G3's latency budget and doc 03's thermal ceiling
on hardware we do not control.

Six things have to be written down before Voxora can appear in an architecture diagram:

| # | Question | Why it decides something |
| --- | --- | --- |
| 1 | Does it run **on-device or call a server**? | The single most important fact. Server-side contradicts doc 03's whole premise, and these venues have patchy signal |
| 2 | Which parts does it own — VAD, STT, LLM, TTS, AEC — and which does it delegate? | Decides what is still to be chosen. Doc 03's stack table has open slots that Voxora may already fill |
| 3 | Measured time to first speech, on a mid-range Android | Doc 03 G4 is the largest unmeasured risk in the project. If Voxora has a number, that risk may already be retired |
| 4 | Does it do **barge-in**, and over a Bluetooth link? | G3: the BT link is the worst case for AEC. Barge-in is what makes it feel like conversation |
| 5 | What context length does it degrade at? | Doc 03 notes 2–3B models degrade on long history; this drove the no-open-chat decision |
| 6 | Is it a library we embed or a service we call? | Decides whether "plug and play endpoints" (G5) is one integration or two |

Until those are answered, this document models the voice layer as a **duplex loop** — VAD,
barge-in, STT, local model, TTS, echo cancellation — and treats Voxora as the implementation of
it rather than a component with known properties.

One note that survives independently of Voxora: **Voxtral TTS** (Mistral, 4.1B, Apache 2.0,
~2.5 GB at 4-bit) is a credible open-weight on-device TTS candidate alongside Piper and Kokoro.
If Voxora delegates TTS, that is a shortlist entry. Voxtral *3* (October 2026) is API-only with
no downloadable weights; the open ones are the earlier 3B/24B understanding models and the TTS
model.

### Offline-first versus live venue data

"Latte coffee bought" and "route to the main stage" are not the same kind of fact. One is a
transaction in a venue's POS; the other is in the downloaded bundle. The spec wants both and
also wants offline.

The resolution is per-tool, declared in the manifest:

| Data | Source | Offline behaviour |
| --- | --- | --- |
| Map, routes, agent positions, personas | Bundle, downloaded at gate | Fully available |
| Stage schedule, opening times | Bundle, with a validity window | Serve with stated staleness |
| Stall inventory, queue lengths | Endpoint | Decline, with the reason |
| Transactions the user reports verbally | User speech | Tier 1, immediately |
| Transactions from POS | Endpoint, or user tells us | Queue; reconcile on reconnect |

Two rules fall out. Every declared tool must carry a **declared offline fallback** — a venue
cannot ship an endpoint without saying what happens when it is unreachable. And every queued
operation must carry **immutable tenant metadata**: a persistent queue that records an action
during a Tenant A session and replays it against Tenant B's endpoint on reconnect is a
documented multi-tenant failure mode, and this product visits many tenants in one day.

### The earpiece: any earpiece, and G3 becomes a software problem

**Decided by Anton, 2026-11-11, reversing the earlier call in this document: no FlowGen
hardware. Any earpiece the user already owns.** Exclusive — not OS-native — support for AirPods
and Ray-Ban Meta comes later.

This is the right trade and it is worth being clear about what it buys and what it costs.

**What it buys:** the longest lead time in the project disappears. No chipset selection, no
mic-array design, no Bluetooth SIG qualification, no BIS certification, no fulfilment, no
warranty, no firmware update path. It also removes a purchase gate standing in front of a
product nobody has experienced yet — doc 01's adoption wall was a *free* download at 2.5%, and
a priced device in front of that is strictly worse.

**What it costs:** G3's LE Audio requirement reverts to a device lottery, so the latency budget
must now survive **classic Bluetooth** — 150–250 ms of transport before STT or inference has
run. G3 is no longer satisfied by construction. It has become a software problem, and
[07 — Audio Path and Voice Loop](07-audio-path-and-voice-loop.md) is where it is solved: in
short, **tap-to-talk** on the earpiece button rather than an open mic, which bounds the HFP
penalty to the turn instead of the whole session and is substantially more robust outdoors than
VAD.

**The roadmap item is stronger than it sounds.** Meta's **Wearables Device Access Toolkit 1.0**
is GA, not a preview, and it grants third-party iOS/Android apps direct access to the Ray-Ban
Meta **5-microphone array** and **open-ear speakers** over Bluetooth. Apps run on the phone, not
the glasses — which is exactly FlowGen's shape. For a product about walking around outdoors
talking to things, open-ear audio (you still hear the real world, and traffic) plus a 5-mic
array (the outdoor-VAD problem this project has flagged three times and never solved) is closer
to ideal hardware than anything we would have built. **Treat Ray-Ban as the target endpoint and
earbuds as the compatibility floor**, rather than the reverse.

---

## Open questions

### Settled 2026-11-11

| Question | Answer |
| --- | --- |
| Does "enclosed" mean bounded or roofed? | **Bounded.** Roofed venues are v2 or later |
| What does "Voxora" refer to? | **Our own in-house voice agent** |
| Whose earpiece? | **The user's own, any model.** No FlowGen hardware. Ray-Ban Meta / AirPods exclusive support later |
| Is one human = one account achievable? | Yes, via UID Token — but **off the roadmap for now.** One v1 rule survives (§One human, rule 2) |
| Who surveys agent coordinates? | **We do**, per venue. Not the venue. See [05](05-data-model-and-contracts.md) §Provenance |

### Still open

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| The six Voxora properties in §Voxora | On-device or server, what it owns, measured latency, barge-in over BT, context ceiling, library or service. Question 1 is the one that can contradict doc 03 outright | **Anton** |
| ~~Can iOS route A2DP output with built-in-mic input?~~ | **Resolved by [07](07-audio-path-and-voice-loop.md) G2.** Yes — `.allowBluetoothA2DP` *without* `.allowBluetooth`. Both sources were right about different option sets; `.allowBluetooth` is the HFP switch, and `.voiceChat` mode sets it for you, which is why "A2DP is disallowed while recording" looked like a platform law | Settled |
| Is Voxtral TTS 4.1B viable at 2.5 GB on-device? | Only relevant if Voxora delegates TTS. Credible open-weight candidate for doc 03 G4's unresolved risk | Test |
| Outdoor audio: wind, traffic, crowds | Still unresearched, and now **worse**: a consumer earbud is one mic, not the 5-mic array a Ray-Ban would have given us. [07](07-audio-path-and-voice-loop.md) §The remaining hole names it the weakest link in the voice loop and specifies the recording test that settles it | Field test |
| What is the Tier 2 retention period? | The 3-year e-commerce rule does not bind us, so we must choose and justify a period | Anton + counsel |
| Does the personal agent run the same model as venue agents? | It is the trust boundary, so it may deserve a larger or differently aligned model. Thermal budget may not allow two | Test |

---

## Sources

- [DPDP Rule 10 — DigiLocker virtual tokens for parental consent](https://www.privacyglobal.org/blog/dpdp-rule-10-consent-for-childrens-data-processing)
- [Verifiable parental consent under DPDP Section 9](https://www.consently.in/blog/verifiable-parental-consent-dpdp-section-9)
- [Child data under the draft DPDP Rules 2025](https://chambers.com/articles/child-s-personal-data-and-privacy-analysing-the-draft-dpdp-rules-2025)
- [DPDP Rule 8 — retention and erasure in practice](https://www.konfirmity.com/blog/dpdp-data-retention-and-erasure)
- [Retention and erasure under Rule 8](https://dpdprules.org/tools/retention-erasure)
- [DPDP retention — 3-year rule scope and 1-year log minimum](https://www.mondaq.com/india/data-protection/1844062/data-retention-and-deletion-under-the-dpdp-act-how-long-can-businesses-retain-personal-data-in-india)
- [SIM cards per Aadhaar — 9 voice, 18 total](https://www.airtel.in/blog/prepaid/how-many-sim-cards-are-issued-on-aadhaar-card/)
- [Multiple Aadhaar numbers per mobile number — UIDAI rules](https://www.newspointapp.com/english/india/how-many-aadhaars-can-be-linked-to-a-single-mobile-number-uidai-rules-explained/articleshow/110956238.cms)
- [658 SIMs on one Aadhaar — Andhra Pradesh case](https://www.newsbytesapp.com/news/business/prevent-financial-fraud-with-aadhaar-sim-check/story)
- [UIDAI Aadhaar Tokenization API — UID Token spec](https://www.uidai.gov.in/images/resource/aadhaar_tokenize_api-ver-1.0-08022019.pdf)
- [UID Token — 72 chars, unique per Aadhaar per entity](https://lawinsider.com/dictionary/uid-token)
- [Seed the database with the UID token, never the Aadhaar number](https://aws.amazon.com/blogs/publicsector/build-aadhaar-data-vault-aws/)
- [Aadhaar tokenization as a privacy mechanism](https://www.cgdev.org/blog/aadhaar-proof-identity-could-tokenization-offer-solution)
- [Aadhaar Authentication for Good Governance Rules 2025 — private entities](https://ksandk.com/constitutional/govt-aadhaar-verification-private-entities/)
- [Approval path: ministry proposal, UIDAI examination, MeitY approval](https://prep.fqrs.co.in/current-affairs/en/aadhaar-authentication-good-governance-amendment-rules-2025)
- [Aadhaar authentication by private entities — privacy obligations](https://www.legal500.com/intelligence/india/privacy/aadhaar-authentication-by-private-entities-from-data-privacy-perspective)
- [LE Audio and LC3 latency — 20–30 ms, LC3plus 5–15 ms](https://soundlatencytest.com/le-audio-lc3-latency/)
- [LC3 codec, HFP 1.9 super-wideband](https://besttechradar.com/what-is-lc3-codec/)
- [Why Bluetooth microphones degrade speech recognition — A2DP to HFP](https://testmyaudio.com/bluetooth-microphone-quality)
- [Echo cancellation on Bluetooth headsets and AirPods](https://www.forasoft.com/learn/audio-for-video/articles-audio/aec-on-bluetooth-speakerphone-airpods)
- [Voxtral — 24B and 3B open weights, Apache 2.0](https://mistral.ai/news/voxtral/)
- [Voxtral TTS — 4.1B open weight, ~2.5 GB at 4-bit](https://insiderllm.com/guides/mistral-voxtral-tts-local-voice-ai/)
- [Voxtral 3 is API-only, no downloadable weights](https://www.orcarouter.ai/blog/lfm3-audio-vs-voxtral-3)
- [PMTiles with MapLibre Native on Android](https://maplibre.org/maplibre-native/android/examples/data/PMTiles/)
- [MBTiles and PMTiles for offline field mapping — size guidance](https://corvusintell.com/blog/field-apps/mbtiles-pmtiles-offline-maps/)
- [Multi-tenant offline queues must carry immutable tenant metadata](https://lmagarati.medium.com/designing-multi-tenant-mobile-platforms-beyond-the-single-product-sandbox-358878834e8a)
- [Offline-first architecture — staleness policy and sync queues](https://developer.android.com/topic/architecture/data-layer/offline-first)
