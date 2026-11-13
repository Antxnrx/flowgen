# 11 — Beachhead: Who Is the First Customer

## Motive

The documents describe two different first markets and never choose between them.

- Doc 03 §Why this choice is coherent says *"You chose a consumer open world"*. It rests the
  on-device decision on one image: *"trails have no signal, so a cloud agent is a silent agent
  exactly where your use case lives."*
- Doc 04 §"Enclosed" means bounded, confirmed by Anton on 2026-11-11, describes a perimeter, a
  gate and stalls: *"a festival, expo, fairground or campus."*
- The README's scope table keeps both: *"Bounded outdoor venues … + sparse open-world
  placement"*, and *"anyone may place in the open world."*
- Doc 09's v1 sentence leaves out the word *venue* on purpose, so v1 can be built without
  answering the question.

v1 can avoid this question. The four things that come after v1 cannot, because each one
depends on the answer:

1. **Pricing.** We either invoice a venue or charge a stranger on a trail.
2. **Onboarding.** Doc 04's QR gate does three jobs at once (install prompt, age gate,
   position anchor). It exists only where there is a gate.
3. **Who surveys coordinates.** Doc 04 and doc 05 settled this: *we do*, by walking to each
   one. That cost grows with the number of venues. In the open world it grows with the number
   of kilometres.
4. **Where the M6 walk happens.** This is open in doc 09, and it is better answered by the
   beachhead than by convenience.

This memo sets out the candidate segments and compares them on the five axes the ticket names:
adoption friction, density of agents, who pays, signal and GPS, and legal exposure. The
evidence added two more axes the ticket did not name: **how often the ground can be re-tested**,
and **how often it must be re-surveyed**.

It ends with a recommendation and the conditions that would overturn it.

Status: **decision memo. Nothing here is decided.** The decider is Anton.

**Short version.** Start with bounded venues. Do not use the open world as the beachhead.
Among bounded venues, start with **a campus that runs an annual outdoor fest**. It gives
ground that exists every day of the year for re-testing, one festival-scale crowd a year on
ground that is already surveyed, and one gatekeeper to ask. **Outdoor melas and fairs come
next**: the same product, with the best GPS and the largest crowds, but organised by state
governments and held once a year. **Heritage sites come third**: they have the strongest
evidence that visitors will pay, but they bring a licensing regime and a free government
incumbent. **Expos are out of v1**, because India's largest one is held indoors. **Trails are
not a beachhead.** They have the lowest density and no gate. Forest departments control them.
And they cannot coexist with "we survey every coordinate ourselves."

---

## Graphs

### G1 — Visitors per day: a trail is two orders of magnitude thinner than any venue

An agent's audience is the number of people who walk past it. The figures below are published
event totals divided by event days. **The division is ours, so every bar is an estimate.**

```
  visitors per day                         1 block = 4,000 visitors
                      ├────┼────┼────┼────┼────┼────┤
                      0   20k  40k  60k  80k 100k 120k

  Surajkund Mela 2025 ██████████████████████░░░░░░░   88k–118k   outdoor, 43.5 acres
  IITF 2024           ██████████████████░░░░░░░       71k–100k   ROOFED — exhibition halls
  Mood Indigo, IITB   ████████▎                       ~32k       campus fest, 2014–15 data
  Hornbill 2024       █████▏                          ~20.6k     outdoor heritage village
  Taj Mahal FY25      ████▋                           ~18.9k     ticketed ASI monument
  Karnataka trail     ▏                               ≤300       cap announced at launch

  █ floor   ░ ceiling   (event total ÷ event days; trail is a regulatory cap, not a count)
```

Now apply doc 01's per-venue native-app adoption floor of 2.47% to these figures, so that
nothing is flattered. Surajkund yields roughly **2,200–2,900 app users a day**. A capped trail
yields about **seven**. Even if the trail figure were ten times better, the gap stays
categorical. A trail agent would hear from a handful of people a day, and none of the M0
measurements could be repeated there at any useful sample size.

The IITF bar is shown because doc 04 names *expo* as a venue type. The fair runs inside the
Bharat Mandapam exhibition halls. That makes it **roofed**, and doc 04 puts roofed venues at v2
or later. India's largest public expo is therefore outside v1 scope.

### G2 — GPS: the open mela ground is the best environment of any candidate, the trail the worst

Doc 02 sets the feasibility floor at `R ≥ 2.15σ`. The published error figures below are
**not all σ**. Each uses a different statistic, so they are shown as published, and converting
them is left to the σ gate.

```
  published horizontal error              1 block = 2 m
                      ├────┼────┼────┼────┼────┼────┤
                      0   10   20   30   40   50   60 m

  open sky, 95% r.    ██▍                         4.9 m     ← mela ground, lawns
  moderate canopy     ▌░░░                        1–7 m     mean ← campus, gardens
  closed canopy       █▌░░░░                      3–11 m    mean ← forest trail
  urban canyon        █████░░░░░░░░░░░░░░░░░░░░   10–50 m   ← old-city heritage walk

  █ floor   ░ ceiling
```

The open-sky figure is gps.gov's, citing ION. A 4.9 m radius that holds 95% of the time
corresponds to σ ≈ 2.0 m, because a 2-D Gaussian's 95% radius is about 2.45σ. **That
conversion is ours.** It is also the 2 m that doc 02 models. So doc 02's numbers describe an
open field. They do not describe a tree-lined campus, and they describe a forest trail even
less.

The canopy rows come from consumer GPS receivers, not phones. A 2023 study recorded a Pixel 5
at about 1.5 m under canopy, so modern dual-frequency phones may do much better than these
rows suggest. That spread is why FG-39 measures σ instead of quoting it.

One gap matters for festivals: **no source was found for GNSS through festival tents and
shamianas.** Melas are covered in fabric roofs. The σ gate should include one reading taken
under a tent.

### G3 — Who has to walk to each coordinate, and why that rules the open world out as a beachhead

```mermaid
flowchart TD
    A["Settled 2026-11-11: we survey agent coordinates ourselves (04, 05)"] --> B{"Where are the agents"}
    B -- "bounded venue" --> C["Dozens of agents inside 40 acres"]
    C --> D["One survey visit per venue, per layout"]
    B -- "open world" --> E["Agents strung along kilometres of trail"]
    E --> F["One walk per agent, repeated on every change"]
    F --> G{"Scale it"}
    G -- "we keep surveying" --> H["Survey labour grows with distance, not customers"]
    G -- "let anyone place" --> I["Crowd placement returns"]
    I --> J["Provenance: Google Maps coordinates prohibited (05 G3)"]
    I --> K["Dedup becomes moderation (02 Placement-time dedup)"]
    I --> L["We host third-party content: IT Rules 2021 intermediary duties"]
    I --> M["Precedent: Pokemon Go PIL, Gujarat HC 2016"]
```

This is the strongest argument in the memo, and it comes from the docs rather than from the
web. Doc 04's settled answer, that **we** survey every coordinate, works for a venue: one
survey visit, a known floor plan, and a venue with a commercial interest in the layout. In the
open world the only ways to scale are to keep paying for kilometres of survey walking, or to
reopen the four problems on the right-hand branch. The README currently promises both "we
survey ourselves" and "anyone may place in the open world." Those two promises cannot both
hold at scale.

### G4 — What overturns the recommendation, keyed to the M0 gates already on the board

```mermaid
flowchart TD
    S["Recommendation: campus with an outdoor fest"] --> A{"FG-39 sigma result"}
    A -- "fatal under trees, fine in open" --> B["Mela ground first: open sky is G2's best row"]
    A -- "fatal everywhere" --> C["Picker-first v1. Bounded venue even more strongly: designed density"]
    A -- "fine under trees" --> D{"FG-34 Voxora"}
    D -- "calls a server" --> E["Campus strengthened: Wi-Fi. Trails ruled out entirely"]
    D -- "on device" --> F{"FG-11 earbud mic in crowd noise"}
    F -- "fails" --> G["Campus off-fest and heritage before any festival"]
    F -- "passes" --> H["Recommendation holds"]
    S -.-> I{"A named venue offers a dated pilot"}
    I -- "outdoor" --> J["Take it, whatever its type: 09 Sizes, a date is a fixed point"]
```

None of these gates is new work. **This memo adds no measurement to M0.** It only records which
existing result would change the answer, so that when the result arrives, the decision can be
re-read instead of re-argued.

---

## Summary

### The segments, scored on the ticket's five axes plus two the evidence added

| Segment | Adoption friction | Audience and agent density | Who pays | GPS | Signal | Legal exposure | Re-test / re-survey | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Campus with an annual outdoor fest** | Low. The fest gate is a QR moment. On ordinary days the campus gate is one too | ~32k/day at a large fest (G1). A resident population the rest of the year. Dozens of agents, layout designed by us and the campus | **Weakest of the bounded options.** Institution or fest sponsors. **No evidence found that either pays** | Middling: trees and buildings, G2 rows 2–3 | Usually good. Assumed, not measured | One landowner, one permission. Some first-years are under 18, so the gate is needed | **Daily** re-test. Survey once; the fest reuses the same anchors | **Recommended beachhead** |
| **Outdoor mela or fair ground** (Surajkund, Hornbill) | Low. Ticketed gate | Highest: 20k–118k/day. Designed: Surajkund packs 1,183 huts into 43.5 acres | Organiser or stall sponsors. Both examples are **state-government organised**, so purchases go through tenders | **Best:** open sky, G2 row 1. Tents are unmeasured | Engineered at mega-events. Unknown at smaller ones | Government contract. Families and children | **Once a year**, 10–17 days. Re-survey each edition as the layout changes | **Second, and the first scale customer** |
| **Ticketed heritage site** (ASI or state) | Low. Ticketed gate | ~19k/day at the Taj. Dozens of points per site | **Visitor-paid is evidenced** (01 row 6). But a free government app, Audio Odigos, already exists | Mixed: open lawns, plus multipath off monument walls | Varies by site | **Highest of the bounded options.** Only ASI-licensed guides may guide inside centrally protected monuments. Whether a talking agent counts as guiding is for counsel | Permanent; survey once | **Third. Needs an ASI or state partner and a legal opinion** |
| **Expo or trade fair** (IITF) | Low | 71k–100k/day | Organiser | **Roofed: GPS does not work inside** | — | — | — | **Out of v1.** Roofed means v2+ (04) |
| **Open-world trail or trek** | **High.** No gate, no QR anchor, no age gate. Install has to happen before arrival, which is doc 01's wall | **≤300/day** on a capped Karnataka trail. Agents sparse, spread over kilometres | The consumer. Detour shut down in 2018 with no sizeable following. VoiceMap survives as a 50%-royalty creator marketplace, which requires open placement | **Worst:** closed canopy, 3–11 m (mean) | Probably absent. This is doc 03's one well-placed argument, and it is unsourced | **High.** The forest department controls official routes. A certified nature guide is mandatory on all of them in Karnataka. Open placement adds IT Rules duties | Re-test needs travel. Re-survey grows with kilometres | **Not a beachhead** |
| **Old-city heritage walk** (e.g. AMC Ahmedabad, daily since 1997) | Medium. A municipal walk has a start point but no perimeter | Tens per walk. Agents along a route | Municipality, or the consumer | **Worst of all:** urban canyon, 10–50 m | Good | Municipal permission. Religious sites on the route (Gujarat HC precedent) | Permanent | **Later. G2 rules it out until σ is known** |

### If the recommendation is accepted, what it overturns

Nothing below is applied. Docs 01–09 and the README belong to the consolidating agent, and the
decision belongs to Anton. These are the edits that would follow from a "yes".

| Where | Currently says | Would become |
| --- | --- | --- |
| 03 §Why this choice is coherent | *"You chose a consumer open world"* | The first customer is a bounded outdoor venue. The open world becomes a later consumer layer |
| 03 §Why this choice is coherent | On-device is justified because *"trails have no signal"* | On-device is justified by doc 03's own cost and thermal rows and by DPDP (voice never leaves the device). Trail signal stops being the lead argument, because the lead customer is not on a trail |
| README §Scope, *Deployment context* | Bounded outdoor venues **+ sparse open-world placement** | Bounded outdoor venues. The open world is deferred, with a stated re-entry condition (§Detail) |
| README §Scope, *Placement authority* | *"anyone may place in the open world"* | Removed from near-term scope. It returns only together with a moderation and IT-Rules posture |
| 04 §"Enclosed" means bounded | *"a festival, expo, fairground or campus"* | Festival, fairground, campus. **Expo moves to v2+**, because India's largest one is held indoors |
| 09 §Open questions, *Where is the M6 walk?* | Decide at M5 | A tree-lined, building-adjacent **campus**: the beachhead's own ground type, and the environment 09 already says v1 is for |

### What it costs

| Cost | Severity | Why it is worth paying, or not |
| --- | --- | --- |
| The campus is the weakest payer among the bounded options | **High, and unevidenced** | Nothing found shows a university or a fest committee paying for an experience layer. The first deployment and the first invoice may be different customers. See §Open questions |
| Gives up the widest story, "agents anywhere" | Medium | The story survives as a roadmap item. It does not survive as a beachhead, because G3 says we cannot survey it |
| Festivals iterate once a year | High for melas | It is why the campus comes first. A fest on a campus inherits a ground that has been re-tested all year |
| Campus connectivity is good, so on-device shows its advantage there least | Low | The advantage was never meant to be seen. It shows up as cost and privacy, not as a user-visible feature |
| Melas are re-surveyed every edition | Medium | It is a bounded, schedulable job. A trail's survey cost is neither |

---

## Detail

### The question is four questions, and only one of them is about markets

"Who is the first customer?" sounds like a go-to-market question. In this repo it decides
engineering:

- **Pricing.** Doc 03 overturned doc 01 row 5: once marginal cost approaches zero, flat or
  one-time venue pricing becomes viable. That conclusion only helps if there is a venue to
  invoice. On a trail, the customer is the walker, and doc 01's open question applies at full
  strength: *what price survives a free aggregator comp?*
- **Onboarding.** Doc 04 found that one QR scan does three jobs: install prompt, age gate, and
  a position anchor with σ ≈ 0. On a trail all three are missing at once. The install has to
  happen before the user arrives. Age screening has no moment, so doc 04 G1's chain runs
  backwards and accounts lose their legal footing. And `sigmaFrom` starts from a platform label
  that doc 02 measured lying by ~1.6×.
- **Survey.** G3.
- **M6.** Doc 09 leaves it open. This memo proposes an answer, because the walk is most
  informative where the first customer actually is.

### Bounded beats open world on four of the five axes

**Adoption friction.** Doc 01 G1 is the frame: 2.47% for a per-venue native app, 15–20% once
the install step goes. Event-app vendors report 20–30% adoption without promotion, 55–65% with
promotion, and 80%+ when the app is required for check-in. **These are vendor figures with
undisclosed methods**, and a Cvent dataset of 2,000+ events puts the average at 48.5%. The
direction is still unambiguous: an app that sits *in the entry path* is installed several times
more often than one that does not. A venue gate puts FlowGen in the entry path. A trail has no
entry path that we own.

One honest exception: official trails in Karnataka now require **online booking** through the
forest department. That is a pre-trip moment, and doc 03's cost table was right that pre-trip
download "fits trail use naturally". But the forest department owns that moment, not us.

**Density.** G1. A trail's audience is two orders of magnitude below any venue's. Agents are
also spread out, so each one costs a survey walk and is heard by a handful of people.

**Who pays.** Bounded venues have an organiser, a landowner or a sponsor, which is someone with
a budget and a reason to want the layout to work. Doc 02 already says this about dedup:
inside a venue, *"spacing is decided by someone with a commercial interest in the thing
working."* The open world's payer is the consumer, and the closest comparables are discouraging.
**Detour**, a GPS-triggered audio-walk app with professional content, never gained a sizeable
following. Its software and tours were sold to Bose and the app shut down on 31 May 2018.
**VoiceMap** survives on a different model, as a marketplace that pays creators a 50% royalty.
That model works only if anyone can publish, which is exactly the open placement G3 shows we
cannot support yet. In India, AudioCompass had ~300 points of interest across 15 tours by 2014,
and HopOn India's reviews include a paid user whose app *"never detected my location"*. **That
last one is a single anecdote**, but it is the failure mode doc 02 exists to prevent, and it
happened at a large open monument.

**Signal and GPS.** This is the one axis where the open world could have won, and it is the
axis with the least evidence on either side:

- Doc 03's *"trails have no signal"* is unsourced. Doc 04's *"these venues have patchy signal"*
  is unsourced too. The nearest official figure is 6,34,019 of 6,44,131 villages with mobile
  coverage as of October 2025. **Villages are not trails**, so it neither confirms nor refutes
  doc 03, but it does mean the claim needs a measurement, not a citation.
- At the largest crowd in India, the Maha Kumbh 2025, operators added 816 base stations and
  received 35 MHz of temporary spectrum. Median 5G download still fell from 259.67 to
  151.09 Mbps on the peak day. **Mega-events get engineered coverage. A college fest will
  not.** Whether a 30k-person fest saturates its cells is unmeasured.
- On GPS, G2 is decisive in the other direction. The open mela ground is the best
  environment of any candidate, and a forest trail is among the worst.

So the signal argument for trails is real but unmeasured. Even if it holds, it is an argument
for *on-device inference*, which FlowGen already has. It is not an argument for *trails as the
first market*.

**Legal exposure.** This is the strongest asymmetry:

- **Open placement in India has a precedent.** In 2016 the Gujarat High Court issued notice to
  Niantic on a PIL arguing that Pokémon Go eggs appearing at Hindu and Jain places of worship
  hurt religious sentiment under Article 25. An agent that *speaks* at a temple is a sharper
  version of the same complaint.
- **In the US**, Niantic settled a nuisance and trespass class action in 2019. It agreed to
  remove locations on complaint, keep a complaint database, submit to three years of
  independent audit, and pay $4M in fees.
- **Anyone-may-place makes FlowGen an intermediary** under the IT Rules 2021. That means a
  grievance officer, acknowledgement within 24 hours and resolution within 15 days. This is a
  compliance function, not a feature.
- **Trails are not open land.** Karnataka requires a certified nature guide on every official
  route, carrying a GPS-enabled walkie-talkie. Placing an agent there is a conversation with
  the forest department.
- **Inside a bounded venue**, by contrast, the venue authors the agent set and a contract
  governs it. Liability has an address.

### Why a campus first, inside the bounded set

The bounded options are close, and the case for a campus is made on **iteration**, not on
size. Five reasons, in order of weight:

1. **Every number in this project is unmeasured** (README §Health warning). The first customer
   should be a place where the M0 and M6 measurements can be run again next week, not next
   year. A mela runs 10–17 days a year. A campus is there every day.
2. **The fest gives festival-scale load on ground that has already been surveyed.** We survey
   once and use the result twice: all year for iteration, and once a year for a crowd. That
   is the only option that gets both from one survey.
3. **One gatekeeper.** A mela organised by a state tourism department buys through tenders. A
   campus has a single office that can say yes. India has 1,168 universities and 45,473
   colleges (AISHE 2021-22). That is a large number of small, reachable gatekeepers, which is
   what a beachhead wants.
4. **It is the honest GPS test.** Doc 09 already says a tree-lined, building-adjacent venue *"is
   where σ actually fails, and is the environment v1 is for."* If attach works on a campus, it
   works on a mela ground. The reverse does not follow. *The opposite argument, starting where
   GPS is easiest, is legitimate, and G4 routes to it if FG-39 comes back bad under trees.*
5. **Age and DPDP are exercised early.** A campus fest includes under-18s. DPDP Rule 10
   commences 13 May 2027, and doc 04's DigiLocker gate is the mechanism. Finding its friction
   at a campus fest is cheaper than finding it at a state mela.

**The cost is the payer.** A campus is a credible *first deployment* and an unproven *first
invoice*. Doc 01 row 5 lists sponsor-paid among the models that survive. Fests are sponsor-
funded events, so an agent at a sponsor's stall is the obvious first price point. **No evidence
was found that a sponsor will pay for one.** If Anton wants the first deployment and the first
invoice to be the same customer, the mela moves up to first, and the cost is a once-a-year
iteration loop.

### What the trail argument gets right, and keeps

The open-world case is not wrong. It is early. Three parts of it survive into the bounded plan
unchanged:

- **Offline-first.** Pre-downloaded tiles (doc 03), the bundle downloaded at the gate (doc 04
  G5), and per-tool offline fallbacks all matter at a congested fest.
- **One app across all places.** This was doc 03's real answer to doc 01's 2.47%. It holds
  whether the places are venues or trails.
- **Trails as a later layer, through the people who already control them.** Karnataka's
  mandatory certified guide is an obstacle to placing agents freely. It is also a distribution
  partner that already stands on every official route. *This is speculation and has had no
  research.* It is recorded so the idea is not lost.

**Re-entry condition for the open world.** Revisit when all three of these hold: a moderation
and IT-Rules posture exists, a placement path exists that does not depend on us walking to
every coordinate, and σ under canopy has been measured. Before then, "anyone may place"
promises something the settled survey decision cannot deliver.

### What would change this recommendation

| If | Measured or decided by | The recommendation moves to |
| --- | --- | --- |
| σ is fatal under trees and fine in the open | `FG-39` | **Mela ground first.** It is G2's best row, and doc 09's picker-first fallback is not needed there |
| σ is fatal everywhere | `FG-39` | Picker-first v1 (09 §The gate that is missing). Bounded becomes **more** important, because the picker only works when density is designed |
| Voxora calls a server | `FG-34` | Campus strengthened, because of Wi-Fi. Trails ruled out entirely. Festival risk up, because of crowd congestion |
| The earbud mic fails in crowd noise | `FG-11` | Campus off-fest, or heritage, first. Festivals wait for the Ray-Ban tier (07) |
| A named outdoor venue offers a pilot with a date | Anton | **That venue**, whatever its type. 09 §Sizes: a date becomes a fixed point |
| No sponsor or fest committee will pay | User research | Heritage moves up on visitor-paid evidence, **conditional on counsel's answer about ASI guiding** |
| Counsel says an agent at an ASI site is not "guiding" | Counsel | Heritage becomes a co-equal second, with the Taj at ~19k/day on a permanent ground |

---

## Open questions

### The decisions this memo asks for

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Bounded first, with the open world deferred behind a stated re-entry condition? | This memo recommends it. Nothing is applied until it is accepted | **Anton** |
| A campus with an annual outdoor fest as the first deployment? | The case rests on iteration speed. The alternative is a mela ground, which is better on GPS and payer, and worse on cadence | **Anton** |
| Must the first deployment also be the first invoice? | If yes, the mela moves up to first and iteration slows to once a year. If no, the campus is a pilot and the mela is the first sale | **Anton** |
| Does "anyone may place in the open world" stay in README §Scope? | It contradicts the settled "we survey coordinates ourselves" at any scale (G3). Removing it is a scope change, not a doc fix | **Anton**. Applied by the consolidating agent |
| Is the M6 walk on a campus? | Doc 09 left it for M5. This memo proposes the beachhead's own ground type | **Anton**, after FG-39 |

### What evidence could not settle

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| Will a fest sponsor or a campus pay for an agent, and at what price? | No evidence found either way. This is doc 01's open price question, narrowed to one segment | User research: three conversations with fest committees |
| Is a talking agent inside an ASI-protected monument "guiding"? | ASI admits only licensed guides. Nobody has tested whether software counts | Counsel |
| Signal at each candidate venue during a crowd | Doc 03 (trails) and doc 04 (venues) both assert it without a source. The Kumbh shows mega-events get engineered coverage; smaller fests are unmeasured | Field test. Could share the FG-39 outing |
| GNSS under festival tents and shamianas | No source found. Melas are largely under fabric | Field test. One extra FG-39 reading |
| Were the Mood Indigo figures representative? | Only 2014–15 numbers were found, and they are self-reported | Low priority. G1's argument does not depend on them |

### Contradictions found in docs 01–09 and the README (not fixed here)

| Contradiction | Where | Who decides |
| --- | --- | --- |
| Deployment context: open world vs bounded vs both | 03 §Why this choice is coherent ("consumer open world") vs 04 §"Enclosed" means bounded vs README §Scope (both). **This is the one FG-41 was opened to close** | Anton, via this memo |
| Who surveys agent positions | 02's header note and 04 G6 say positions are "surveyed by the venue". 04 §Settled, 05 §Provenance and the README say **we** survey them | Consolidating agent. 04 §Settled is the later, explicit answer |
| A citation that does not resolve | 09 §What v1 deliberately leaves out cites "01 §Placement authority". Doc 01 has no such section. The row lives in README §Scope | Consolidating agent |
| "Expo" listed as a bounded v1 venue | 04 §"Enclosed" lists expo, but IITF, the largest public expo, runs in exhibition halls. By 04's own rule that makes it roofed and v2+ | Anton (scope), then the consolidating agent |
| Two signal claims with no source | 03 "trails have no signal"; 04 §Voxora and the README "these venues have patchy signal" | DOC ticket. Mark both as unmeasured |

---

## Sources

### Visitor numbers

- [Taj Mahal most-visited ticketed ASI monument in 2024-25 — 6.26M domestic, 0.645M foreign](https://www.theweek.in/wire-updates/national/2025/09/27/del25-tourism-day-india.html)
- [38th Surajkund Mela concluded — ~15 lakh visitors, 7–23 Feb 2025](https://www.drishtiias.com/state-pcs-current-affairs/38th-surajkund-international-crafts-mela-concluded)
- [Surajkund Mela concludes — over 20 lakh visitors (All India Radio)](https://www.newsonair.gov.in/surajkund-international-crafts-mela-concludes-over-20-lakh-visitors-celebrate-art-culture)
- [Surajkund ground 43.5 acres, 1,183 work huts (Ministry of Tourism release)](https://tourism.gov.in/sites/default/files/2022-03/PIB1807354.pdf)
- [Surajkund organised by the Surajkund Mela Authority and Haryana Tourism](https://haryanatourism.gov.in/fair-and-festivals/surajkund-international-craft-mela/)
- [IITF 2024 wraps up — over one million visitors](https://www.millenniumpost.in/delhi/iitf-2024-wraps-up-with-record-visitors-588505)
- [IITF 2024 — 107,000 m² of Bharat Mandapam halls, 3,500+ exhibitors](https://www.siliconindia.com/news/general/iitf-2024-to-feature-3500-exhibitors-new-delhi-hosts-major-event-nid-232830-cid-1.html)
- [IITF 2024 — ~1 lakh visitors a day expected, 14–27 Nov](https://etvbharat.com/en/!bharat/india-international-trade-fair-begins-today-heres-what-you-need-to-know-enn24111401736)
- [Hornbill Festival 2024 — 205,968 visitors at Kisama](https://www.easternmirrornagaland.com/25th-hornbill-festival-winds-up-draws-205968-footfall)
- [Mood Indigo 2014 — footfall over 1,26,000](https://www.knowafest.com/explore/events/2014/11/2701-mood-indigo-2014-asias-largest-college-cultural-festival-iit-bombay-mumbai)
- [Mood Indigo 2015 — 1,31,000+ students from 1,650 colleges](https://www.knowafest.com/explore/events/2015/11/2902-mood-indigo-2015-cultural-fest-iit-bombay-mumbai)
- [AISHE 2021-22 — 1,168 universities, 45,473 colleges](https://education.gov.in/sites/upload_files/mhrd/files/statistics-new/AISHE%20Book_2021-22_4.pdf)

### Trails

- [Karnataka online trek booking — 300 trekkers a day, five trails at launch (Oct 2024)](https://www.nativeplanet.com/news/new-online-system-for-trekking-in-karnataka-300-trekkers-a-day-and-plastic-ban-013899.html)
- [Karnataka makes certified nature guides mandatory on all official trekking routes](https://www.outlooktraveller.com/News/karnataka-makes-certified-nature-guides-mandatory-for-all-official-trekking-routes)
- [Ahmedabad heritage walk — AMC and CRUTA Foundation, since November 1997](https://ahmedabadcity.gov.in/StaticPage/heritage_dept)
- [The AMC heritage walk — Ahmedabad University case study](https://ahduni.edu.in/academics/schools-centres/amrut-mody-school-of-management/research/case-studies/the-amc-heritage-walk-from-temple-to-mosque/)

### GPS and signal

- [GPS.gov — smartphones typically within a 4.9 m radius under open sky](https://www.gps.gov/systems/gps/performance/accuracy/)
- [Smartphone positioning under different canopy openness](https://mdpi.com/1999-4907/13/10/1591)
- [Static positioning under tree canopy — Pixel 5 ~1.5 m under canopy](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10056071/)
- [Effects of nearby trees on GNSS accuracy in forest](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10016660/)
- [Multi-frequency smartphone GNSS in forest canopy](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8838512/)
- [Maha Kumbh 2025 — 816 new BTS, 35 MHz temporary spectrum (Rajya Sabha answer)](https://rsdebate.nic.in/bitstream/123456789/759274/1/PQ_267_20032025_S213_p14_p15.pdf)
- [Maha Kumbh 2025 — 5G median fell from 259.67 to 151.09 Mbps at peak (Ookla, via Tribune)](https://www.tribuneindia.com/news/business/reliance-jio-leads-5g-performance-at-maha-kumbh-2025-delivering-highest-median-download-speed-report)
- [Villages with mobile connectivity — 6,34,019 of 6,44,131 (Oct 2025)](https://www.newkerala.com/news/o/india-bolsters-digital-infra-634-lakh-villages-covered-mobile-150)

### Comparable products

- [Bose acquires Detour's software and content, April 2018](https://techcrunch.com/2018/04/24/bose-acquires-andrew-masons-walking-tour-startup-detour)
- [Detour shuts down after May 31, 2018](https://www.afar.com/magazine/our-favorite-walking-tour-app-is-totally-free-through-may-31)
- [Detour "never able to gain a sizable following"](https://www.tapsmart.com/apps/review-detour-immersive-audio-tours/)
- [VoiceMap publishing agreement — 50% royalty after processing fees](https://docs.voicemap.me/tour-publishers/publishing-agreement/)
- [Audio Odigos — Ministry of Tourism audio guide, 12 sites at launch](https://www.outlooktraveller.com/amp/story/News/ministry-of-tourism-launches-audio-guide-facility-app-audio-odigos)
- [AudioCompass — ~300 points of interest across 15 tours, 2014](https://yourstory.com/2014/02/audiocompass-raises-400k-seed-funding)
- [HopOn India — GPS tours of large open monuments, App Store listing and reviews](https://apps.apple.com/us/app/hopon-india/id1205385874)
- [Event app adoption benchmarks — 20–30% unpromoted, 55–65% good](https://lineupr.com/en/blog/event-app-adoption)
- [Event app adoption rate benchmarks — Cvent 48.5% across 2,000+ events](https://www.nunify.com/blogs/event-app-adoption-rate-benchmarks)

### Legal

- [Gujarat HC issues notice to Niantic on PIL — Pokémon Go eggs at places of worship (2016)](https://www.livelaw.in/amp/gujarat-hc-issues-notice-pil-pokemon-go-hurting-religious-sentiments)
- [Pokémon Go nuisance class action settles — removal on complaint, audited (2019)](https://journals.law.harvard.edu/jsel/2019/04/pokemon-go-class-action-settles-as-augmented-reality-legal-questions-remain/)
- [IT Rules 2021 — grievance officer: acknowledge in 24 h, resolve in 15 days](https://www.nishithdesai.com/fileadmin/user_upload/Html/Hotline/Technology_Law_Hotline_M_Nov0322.htm)
- [ASI policy — only ASI-licensed guides inside centrally protected monuments](https://www.casemine.com/act/in/5f5f13139fca195c05cd0374)
- [Only licensed guides allowed at the Taj and other ASI monuments](https://theprint.in/india/unlicensed-guide-escorts-vietnam-defence-minister-in-taj-mahal-authorities-flummoxed/1632680)

### Internal

- [01 §Graphs G1, Summary rows 1–6](01-viability-constraints.md) — adoption floor 2.47%, visitor-paid evidence, the free-aggregator open question.
- [02 §Placement-time dedup, §Falsification tests](02-bubble-attachment-spec.md) — `R ≥ 2.15σ`, and open-world dedup as moderation.
- [03 §Why this choice is coherent with your scope](03-technical-stack.md) — the open-world premise and the trail-signal argument.
- [04 §"Enclosed" means bounded, §The entry gate](04-venue-sessions-and-identity.md) — the bounded venue and the QR gate's three jobs.
- [05 G3, §Provenance](05-data-model-and-contracts.md) — we survey coordinates; Google Maps coordinates are prohibited.
- [09 §What v1 deliberately leaves out, §Open questions](09-v1-milestones.md) — the sentence without *venue*, and the M6 location.
- README §Scope as of 2026-11-11 — the deployment-context and placement-authority rows.
