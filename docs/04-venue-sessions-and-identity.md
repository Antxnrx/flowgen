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

It also records the two items in the spec that do not survive contact with evidence as
written: **"one human = one account"** is not enforceable by any mechanism available in India,
and **"Voxora"** does not resolve to a single product.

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

### G2 — "One human = one account" is not enforceable

The requirement is a Sybil-resistance requirement. Phone-number verification does not deliver it.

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

Worse, the mapping is many-to-many in both directions: multiple Aadhaar numbers may be linked
to a single mobile number, including family members of any age. So phone-OTP uniqueness is
**theatre** — it raises the cost of a second account from zero to about ₹20, and nothing more.

Only Aadhaar biometric de-duplication gives real uniqueness, and that makes us a fiduciary
handling Aadhaar for a walking-tour app. Disproportionate.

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
both profiles. **This is a device requirement, not a preference.**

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
| Download friction is the dominant cost | 01 rows 1–3, 03 | **Confirmed and softened** | QR at the gate is the lowest-friction install prompt there is. Venue-issued earpiece recovers the 35–50% handset-guide adoption band |
| Open world, emergent density | 02 §Resolving | **Narrowed** | Venue-bounded, surveyed, designed density. Picker becomes the exception again |
| GPS-only, outdoor-first | 01 row 7, 03 | **Partly reopened** | Only if "enclosed" means roofed. See detail |
| Pool handoff: structured fields, never prose | 03 §Security | **Strengthened, and blast radius widened** | Personal agent becomes the sole pool writer. But a persistent pool means poisoning now outlives the visit |
| Cloud voice stack | 03 | **Unaffected** | "Voxora" names no single product, and every candidate is cloud. See detail |
| Foreground-only | 02 §9, 03 | **Stays resolved** | Native. Earpiece plus screen-off is now the primary interaction, not a bonus |

### The spec, item by item

| Spec item | Decision | Lives in |
| --- | --- | --- |
| Venue = enclosed geographical area | Read as **bounded, not roofed**. Outdoor bounded venues in v1 | This doc, §Enclosed |
| QR scan at entrance | Three jobs at once: install prompt, age gate, position anchor | G1, G6 |
| Offline map download | PMTiles extract via MapLibre Native. A venue-scale extract is single-digit MB | 03 stack row |
| Physical earheld device | **LE Audio / LC3 required.** Classic Bluetooth is disqualifying | G3 |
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
| One human = one account | **Adopt as policy, not as a guarantee.** Never a security primitive | G2 |

---

## Detail

### "Enclosed" — bounded, not roofed

The spec's own examples decide this. A "main stage" and a bought latte describe a festival,
expo, fairground or campus: a bounded outdoor area with a perimeter, a gate, and stalls. Read
that way, the spec is *consistent* with docs 01–03 rather than in conflict — GPS works, BLE
beacons stay out of v1, and the perimeter is a gift (G6).

If "enclosed" instead means **roofed**, doc 01 row 7 reopens in full and v1 needs an indoor
positioning stack. That is a different project: beacon survey per venue, per-venue installation
labour, and a maintenance obligation on hardware we do not own. The economics in doc 01 do not
cover it.

**Recommendation: v1 is bounded outdoor. Indoor is v2, and it is a hardware business, not a
software feature.** Flagged for Anton — this is the one interpretation I made rather than
derived.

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

### One human = one account: adopt the policy, never trust it

G2 is unambiguous. Nine SIMs per Aadhaar for voice, eighteen including M2M, 658 found on a
single Aadhaar in one Andhra Pradesh case, and multiple Aadhaar numbers mappable to one mobile
number. Phone-OTP verification cannot deliver one-human-one-account, and Aadhaar e-KYC can only
deliver it at a compliance cost this product cannot justify.

So the rule survives as a **product policy** — one account per verified phone, plus platform
device attestation, plus duplicate-signal heuristics for moderation — and dies as a
**guarantee**. The practical consequence is a design rule:

> Nothing in FlowGen may be secure *because* accounts are unique.

Concretely: per-account rate limits are speed bumps, not defences. Anything that must resist a
determined attacker needs a second mechanism — venue-side throttling, bundle signing, or
server-side spend caps.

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

### "Voxora" does not resolve, and every candidate is cloud

Searched and could not confirm a single product by that name. At least five unrelated things
use it: a multilingual phone-and-chat receptionist (BeLogic AI, EU-hosted), a separate AI
receptionist platform, an open-source live-chat project, a Python microphone-STT SDK that wraps
Groq's **cloud** API, and near-identical confusables (Voxara, Voxera).

Two problems. First, every candidate is a **cloud telephony/receptionist** product — the exact
architecture doc 03 ruled out, for the exact reason it ruled it out: these places have patchy
signal and the cost scales per minute. Second, the name is too ambiguous to put in a spec.

What the spec actually needs is a **duplex voice loop**: VAD, barge-in, STT, the local model,
TTS, and echo cancellation across a Bluetooth link. Name the capability, then pick a component.

One strong possibility is that the intended reference is **Voxtral**, Mistral's speech stack.
If so, the detail matters: Voxtral 3 (October 2026) is **API-only with no downloadable
weights**, but the earlier Voxtral speech-understanding models are Apache 2.0 — 24B for servers
and **3B for edge** — and **Voxtral TTS is open-weight at 4.1B, ~2.5 GB at 4-bit**. That last
one is directly relevant to doc 03's largest unmeasured risk: it is a credible open-weight
on-device TTS candidate alongside Piper and Kokoro, at a download size that is real but not
disqualifying.

**Action: confirm what "Voxora" refers to before it reaches an architecture diagram.**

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

### The earpiece changes the adoption maths, in our favour

Doc 01 G1's best adoption number was not the app. It was **35–50%**, for paid handset audio
guides among tourists. Those are venue-issued devices handed over at the gate — exactly the
shape "the user has a physical earheld device" describes, if the venue supplies it.

That matters because it attacks doc 01's dominant remaining cost from the other side: a device
in the hand at the entrance is a much stronger prompt than a poster. It also removes the LE
Audio uncertainty entirely, because the venue chose the hardware.

It adds a logistics business — charging, sanitising, loss, deposits — which doc 01's unit
economics did not model. Bring-your-own earbuds avoids all of that but makes LE Audio support a
device lottery. **Both paths are viable; they are different companies.** Worth deciding early,
because the backend for a venue that issues hardware is not the backend for one that does not.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Does "enclosed" mean bounded or roofed? | I assumed bounded from the stage/stall examples. Roofed reopens doc 01 row 7 and makes v1 a hardware business | **Anton** |
| What does "Voxora" refer to? | Five unrelated products share the name; all are cloud. Possibly Voxtral | **Anton** |
| Venue-issued earpiece or bring-your-own? | Decides whether LE Audio is guaranteed or a lottery, and whether there is a hardware ops business | **Anton** |
| Does LC3's 20–30 ms hold on real mid-range Android? | Figure is codec-level. End-to-end on an Indian mid-range handset is unmeasured | Test |
| Is Voxtral TTS 4.1B viable at 2.5 GB on-device? | Credible open-weight candidate for doc 03 G4's unresolved risk, but the download is large | Test |
| Outdoor audio: wind, traffic, crowds | Still unresearched, now harder — a Bluetooth link is the worst case for echo cancellation and barge-in | Research, then test |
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
- [LE Audio and LC3 latency — 20–30 ms, LC3plus 5–15 ms](https://soundlatencytest.com/le-audio-lc3-latency/)
- [LC3 codec, HFP 1.9 super-wideband](https://besttechradar.com/what-is-lc3-codec/)
- [Why Bluetooth microphones degrade speech recognition — A2DP to HFP](https://testmyaudio.com/bluetooth-microphone-quality)
- [Echo cancellation on Bluetooth headsets and AirPods](https://www.forasoft.com/learn/audio-for-video/articles-audio/aec-on-bluetooth-speakerphone-airpods)
- [Voxtral — 24B and 3B open weights, Apache 2.0](https://mistral.ai/news/voxtral/)
- [Voxtral TTS — 4.1B open weight, ~2.5 GB at 4-bit](https://insiderllm.com/guides/mistral-voxtral-tts-local-voice-ai/)
- [Voxtral 3 is API-only, no downloadable weights](https://www.orcarouter.ai/blog/lfm3-audio-vs-voxtral-3)
- [Voxora (BeLogic AI) — cloud phone and chat agent](https://belogic.ai/en/voxora.html)
- [Voxora — Python mic STT SDK wrapping Groq cloud](https://github.com/prakhar-thecoder/Voxora)
- [PMTiles with MapLibre Native on Android](https://maplibre.org/maplibre-native/android/examples/data/PMTiles/)
- [MBTiles and PMTiles for offline field mapping — size guidance](https://corvusintell.com/blog/field-apps/mbtiles-pmtiles-offline-maps/)
- [Multi-tenant offline queues must carry immutable tenant metadata](https://lmagarati.medium.com/designing-multi-tenant-mobile-platforms-beyond-the-single-product-sandbox-358878834e8a)
- [Offline-first architecture — staleness policy and sync queues](https://developer.android.com/topic/architecture/data-layer/offline-first)
