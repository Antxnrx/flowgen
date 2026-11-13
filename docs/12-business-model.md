# 12 — Business Model

## Motive

Nobody in FlowGen has said who pays, how much, or for what. Docs 01 and 03 each answered it,
and the two answers disagree.

Doc 01 assumed cloud inference at ~$0.50 per 10-minute visit and concluded: *"Price
per-minute, visitor-paid, or sponsor-paid. Never a flat venue fee."* Doc 03 moved inference
onto the phone and overturned that row in one line: *"Flat or one-time pricing becomes
viable."* Neither document named a payer, a price or a revenue line. Doc 01 still lists two
open questions it cannot close: *what price survives a free aggregator comp?* and *what
replaces the revenue line hardware would have given?* The second has been open since the
earpiece decision on 2026-11-11.

This document does four things:

1. **Prices what still costs money** once inference is on the phone, per venue and per visit,
   from published rate cards. Doc 03's "marginal cost approaches zero" holds, but only for
   some devices. In India it does not hold for most of them.
2. **Lays out the five candidate models**: venue SaaS, per-visitor, sponsor, visitor-paid and
   freemium. Each gets its unit economics, its India price anchors and the free product it
   competes with.
3. **Recommends one**, and names the user research that would falsify it, cheapest test first.
4. **Lists the contradictions** this exercise turned up in docs 01, 03 and 04, without fixing
   any of them. Doc 08 forbids an agent from picking a side quietly.

> **Nothing here is decided.** This is a decision memo for Anton. Every price below is either
> a cited anchor or a labelled estimate, and none of them has been tested with a buyer.

Scope: who pays for v1 and the venues just past it. Bounded outdoor venues, India-first, BYO
earpiece, on-device inference as doc 03 specifies.
Status: **recommendation, nothing decided, nothing tested with a buyer.**

---

## Graphs

### G1 — What one visit still costs, by where the voice loop actually runs

Assumptions, all **estimates**: a visit is 16 turns, half of them templated per doc 03 G5.
Each model turn is about 6 s of user speech, about 2,000 prompt tokens and a 200-character
spoken reply. Prices: Sarvam STT ₹30/audio-hour, Sarvam Bulbul v3 TTS ₹30 per 10k characters,
Gemini 2.5 Flash-Lite at $0.10 / $0.40 per M tokens, ₹94 = $1.

```
  residual cost per visit, to FlowGen          1 block = ₹1
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┤
                      0    5   10   15   20   25   30   35   40   45   50 ₹

  doc 01 baseline, all cloud
                      ███████████████████████████████████████████████    ₹47
  Voxora turns out server-side (FG-34)
                      ███████████████████████████████████████████████    ≈ ₹47
  cloud-only phone, nothing pre-rendered
                      ███████████                                        ₹10.6
  on-device, but TTS fails FG-10 → cloud TTS
                      █████░░░░░                                         ₹4.8–9.6
  cloud-only phone, templates pre-rendered
                      █████▍                                             ₹5.4
  on-device, 10% of model turns escalate
                      ▏                                                  ₹0.02

  per NEW account, once, not per visit
    DigiLocker via an aggregator  ████░░░░░░                             ₹4–10
    DigiLocker direct             ▏                                      ₹0 (no platform charge today)
    SMS OTP                       ▏                                      ₹0.15–0.30 incl. GST
```

The graph makes three points:

- **Cloud speech synthesis is most of what remains.** At 200 characters a turn, Bulbul v3
  costs ₹0.60. The LLM call costs ₹0.02 and STT costs ₹0.05. TTS is already the project's
  largest *latency* risk (doc 03 G4, doc 07 G1). It turns out to be the largest *cost* risk as
  well. One measurement, `FG-10`, settles both.
- **Identity can cost more than inference.** Doc 04 G1 puts a DigiLocker token at the gate
  for every new account. Bought through an aggregator at ₹4–10 a check, that one step costs
  more than a whole on-device visit. Integrating directly with DigiLocker costs nothing today.
- **If Voxora calls a server, this whole document goes back to doc 01.** Per-minute pricing
  returns. `FG-34` is a gate for the business model as well as for M3.

### G2 — India price anchors for a venue, on a log scale

```
  what a venue or sponsor pays, per venue-year or per event   (log₁₀ scale)
                      ├─────────┼─────────┼─────────┼─────────┤
                     ₹1k      ₹10k      ₹1L      ₹10L      ₹1Cr

  Bloomberg Connects, to the institution        ₹0   free, Bloomberg-funded
  Audio Odigos at 11 ASI sites, to the site     ₹0   CSR-funded MoU
  Zoho Backstage, India reseller, per event
                      ▕██▏                           ₹840–2,100
  WebMobi single-event pass
                      ███████                        $49 ≈ ₹4.6k
  college-fest stall space (2015 rate card)
                      ███████████████████████        ₹2L
  Smartify Starter, per year
                      ███████████████████████        £1,800 ≈ ₹2L (est. conversion)
  Hubilo, starting price
                      ██████████████████████████████ $10k ≈ ₹9.4L
  Smartify Premium, per year
                      ██████████████████████████████▍ £9,500 ≈ ₹11L (est. conversion)
  college-fest title sponsor (2015 rate card)
                      █████████████████████████████████ ₹20L
```

**The spread runs from free to ₹20 lakh, and the free end is not a fringe.** Bloomberg Connects
and Audio Odigos both cost the institution nothing. Indian event-app software sells for a few
thousand rupees an event. Money in the ₹2–20 lakh band comes from **sponsors buying
attention**, not from venues buying software. Smartify is the one SaaS anchor in that band,
and it is a UK price.

### G3 — The visitor-paid funnel at a mean ASI ticketed monument

145 ticketed ASI monuments recorded 5.66 crore visits in FY 2024-25, a mean of **~390,000 per
site**. Running visitor-paid through the funnel, with every rate a cited range:

```
  visitors / year           390,000   ████████████████████████████████████████
  install at the QR gate      2.5%      9,750 ▌                 doc 01 G1, native floor
                              15%      58,500 ██████            doc 01 G1, QR-web band
  of those, buy a ₹100 tier  12.5%     1,219 ▏                 musa: 25% take × 50% convert
                              30%      17,550 █▊                musa: 40% take × 75% convert
  ─────────────────────────────────────────────────────────────────────────────
  net of a 15% store fee    ₹1.0 lakh – ₹14.9 lakh / site-year
```

The range is 15×, and its width comes almost entirely from the install rate, which nobody has
measured for a QR-gated native install. Even the top of the range assumes Indian domestic
visitors pay ₹100 for something the same monument may already offer free (Audio Odigos,
Yatra's ASI app). **No source found measures whether they will.** That is the question doc 01
left open, and nothing here closes it.

### G4 — Which model survives depends on three answers the board already owes

```mermaid
flowchart TD
    A["FG-34: where does Voxora run"] -- "server" --> B["Doc 01 returns: per-minute or visitor-paid, never flat"]
    A -- "on-device" --> C["FG-10: on-device TTS within budget"]
    C -- "no, cloud TTS" --> D["About Rs 5-10 per visit: flat fee needs a usage clause"]
    C -- "yes" --> E["FG-13: Android floor"]
    E -- "floor excludes cloud-only phones" --> F["Marginal cost near zero: flat per venue-edition is viable"]
    E -- "floor serves cloud-only phones" --> D
    F --> G{"R1: will an organiser or sponsor pay"}
    D --> G
    G -- "yes" --> H["Recommended: venue or sponsor pays per edition, visitor free"]
    G -- "no" --> I{"R4: will foreign visitors pay at heritage sites"}
    I -- "yes" --> J["Fallback: visitor-paid, foreign-tourist tier"]
    I -- "no" --> K["No revenue line found: reopen scope"]
```

Two engineering tickets already on the board, `FG-34` and `FG-10`, and one decision, `FG-13`,
each move the cost floor. None of them is labelled as affecting revenue. G4 is the reason
`FG-13` is not purely a technical decision: **setting the Android floor sets the reach and the
marginal cost together.**

---

## Summary

### The five candidate models

| Model | Who pays | India price anchor | Free product it competes with | Unit economics under on-device inference | Verdict (recommendation, not decided) |
| --- | --- | --- | --- | --- | --- |
| **Venue SaaS**, flat per venue-edition | Festival or expo organiser, campus, site operator | Event apps ₹840–4.6k per event. Smartify £1.8k–9.5k a year (UK). Hubilo from $10k | Bloomberg Connects (free, but museums, which v1 excludes). Generic event apps | One-time cost ₹15–75k per venue (survey, authoring, QA). Marginal cost per visit ≈ ₹0 on on-device phones | **Lead**, conditional on FG-34, FG-10 and FG-13 (G4) |
| **Per-visitor**, venue pays per active visitor | Venue | No Indian anchor found. ₹5 per active visitor is an estimate | Same as above | Revenue tracks adoption, cost tracks the cloud-only share. At a mean ASI site: ₹0.5–2.9 lakh a year | **Keep as the usage clause** inside SaaS, not as a standalone model |
| **Sponsor**, brand or CSR | A brand at a festival. A company's CSR budget at a heritage site | College-fest stall ₹2L, title ₹20L (2015). CSR art-and-culture ~₹700 cr in FY24 (row ambiguous). Live events market ₹13,000 cr | Audio Odigos was itself CSR-funded under Adopt a Heritage | Sponsor money arrives per edition and is unrelated to visit count. DPDP permits only contextual sponsorship, with no profiling | **Lead, as the way the venue pays.** Not a separate product |
| **Visitor-paid**, unlock in the app | Visitor | National Museum guide ₹150 (Indian visitor). Taj audio guide ₹118 (unverified). Licensed human guide ₹700–1,500 | Audio Odigos and Yatra ASI app, both **free at the same monuments** | ₹1–15 lakh per mean ASI site-year after the store fee (G3). Apple 3.1.1 forces IAP, at 15% | **Secondary.** Test only with foreign tourists at heritage sites |
| **Freemium**, free base with a paid premium tier | Visitor | Same as visitor-paid | Same | Real-world free-to-premium upsell is 2–5% | **Reject for v1.** Nothing premium exists yet to sell |

### Residual unit costs once inference is on the phone

| Cost line | Scales with | Unit cost | Evidence | Who bears it |
| --- | --- | --- | --- | --- |
| Surveying agent coordinates | Venue, and **every relayout**: each festival edition | ~1 person-day per 20 anchors (10 min standing still per anchor, per `apps/survey`). **₹3–25k per venue** including travel (estimate). Skilled minimum wage floor ₹862–920 a day (Delhi) | doc 05 §Provenance, `apps/survey` README | **FlowGen.** Doc 04 settled "we survey" |
| Authoring persona and knowledge, plus translation | Venue and edition | 2–5 person-days, **₹6–25k per venue per language** (estimate) | none: no source found | Doc 04 G5 says the venue authors. In practice FlowGen will for the first venues |
| Bundle and tile hosting | Venue (storage), visit (reads) | R2 at $0.015/GB-month with 10 GB free. **Egress free.** Class B reads $0.36 per M. A venue PMTiles extract is single-digit MB → **≈ ₹0** | R2 pricing, doc 04 | FlowGen |
| Model download, Android phones with no system model | First install | Gemma 3n E2B ≈ 2 GB. Free to serve from R2 (no egress fee) or Play Asset Delivery (1.5 GB per pack, 4 GB total). **Costs FlowGen ≈ ₹0. Costs the visitor ≈ ₹14 of data, more than a day's allowance** on a 1.5 GB/day plan | Play limits, Jio ₹299 for 42 GB | **The visitor**, as friction at the gate |
| Cloud escalation, on-device phones | Model turn | ≈ ₹0.02 per escalated LLM turn. **≈ ₹0.02 per visit** at 10% escalation | Gemini Flash-Lite pricing | FlowGen |
| Cloud-only phones (doc 03 G6 lowest tier) | Visit | **₹5.4–10.6 per visit**, mostly TTS | Sarvam pricing | FlowGen |
| Cloud TTS if FG-10 fails | Visit | **₹4.8–9.6 per visit** | Sarvam pricing | FlowGen |
| Account: OTP | New account | ₹0.13–0.25 per SMS, +18% GST | MSG91 rates via aggregators | FlowGen |
| Account: DigiLocker age gate | New account | ₹4–10 through an aggregator. **₹0 direct** ("no platform charges at present") | DigiLocker requester terms, Setu, Message Central | FlowGen |
| Contentless logs, ≥1 year (DPDP Rule 8(3)) | Visit | KB-scale rows, Supabase disk $0.125/GB-month → **≈ ₹0** | Supabase pricing, doc 04 G4 | FlowGen |
| Platform fixed costs | Month | Supabase Pro $25/month, Apple $99/year, Play $25 once → **≈ ₹3k/month** | rate cards | FlowGen |
| Store fee on a visitor purchase | Purchase | Apple 15% (Small Business). Google 15%, 11% with alternative billing in India | Apple, Google | Visitor-paid only |
| Venue support | Venue-month | Unknown. Not estimated | none | FlowGen |

**The pattern:** per visit, the residual cost is close to zero *if* the phone does the work.
Per venue it is not close to zero. **The real unit of cost is a surveyed and authored
venue-edition, not a visitor.** Price on the same unit.

### Recommendation, not decided

| | |
| --- | --- |
| **Payer** | The **venue or event organiser**, often paying with **sponsor money**: a brand at a festival, CSR at a heritage site. The visitor pays nothing |
| **Unit** | One **venue-edition**: a festival's dates, an expo's run, or a heritage site's year. It matches the unit of residual cost: one survey plus one authored bundle |
| **Price hypothesis to test** | **₹75k–2 lakh per venue-edition** (estimate). Floor: the ₹15–75k one-time residual cost at a ~1.5–2.5× margin. Ceiling: Smartify Starter and a 2015 college-fest stall, both ≈ ₹2 lakh. Plus 18% GST |
| **Usage clause** | A per-active-visitor overage, charged **only for cloud-served visits** (cloud-only phones, or every visit if FG-10 fails). This is the per-visitor model reduced to an insurance term |
| **First wedge** | **Festivals and expos**, not heritage sites. Doc 05's own example bundle is a festival (`main_stage`, `coffee`, `toilets`). Festivals have a gate, sponsors already pay them, and patchy signal is where on-device wins. Heritage sites have a free CSR comp and a slow MoU path |
| **Visitor-paid** | Kept only as a test: a foreign-tourist tier at heritage sites, where the entry ticket is already ₹1,100+ |
| **Answers doc 01's two open questions** | *Price against a free comp:* do not compete for the visitor's rupee where a free comp exists. Sell to the party the free comp does not serve: festival organisers and their sponsors. *What replaces hardware revenue:* the per-edition venue fee. It is non-metered, as the device sale was |

### What this does to earlier documents

| Earlier statement | Where | Effect |
| --- | --- | --- |
| "Never a flat venue fee" | 01 row 5 | Already overturned by 03. **Narrowed here:** flat works per venue-*edition*, and only with a cloud-usage clause until FG-10 and FG-13 close |
| "Flat or one-time pricing becomes viable" | 03 §What on-device overturns | **True only for on-device phones.** In India that is a minority: see the first open question |
| "What price survives a free aggregator comp?" | 01 §Open questions | Answered *as a recommendation*: avoid the comp's buyer. Falsifiable by R1 and R4 |
| "What replaces the revenue line hardware would have given?" | 01 §Open questions | Answered *as a recommendation*: the per-edition venue fee. Anton decides |

---

## Detail

### Why "marginal cost approaches zero" is weaker in India than doc 03 implies

Doc 03 G6 tiers inference by device: Apple Foundation Models on iOS 26 with an A17 Pro or
newer, Gemini Nano through AICore on Android, a bundled Gemma 3n where RAM allows, and cloud
as the last resort. It concludes that "a large share of your likely early users need no model
download at all." For an India-first product, three facts work against that:

| Tier | Coverage in India | Evidence |
| --- | --- | --- |
| Apple Foundation Models | iOS is ~7% of Indian mobile (StatCounter, mid-2026), and only iPhone 15 Pro and newer qualify. **No Hindi or other Indian language** as of 2026, only English (India) | StatCounter; Apple language coverage |
| Gemini Nano (AICore) | Effectively flagships: Pixel 10, Galaxy S26, a few high-end OPPO, OnePlus and Xiaomi models. Nano 4 needs 12 GB of RAM | 9to5Google, Android Authority |
| Bundled Gemma 3n | 140 text languages. Hindi is likely but not confirmed for 3n specifically. Needs ~2 GB of RAM headroom and a ~2 GB download | Gemma 3n developer guide |
| Cloud-only | Every phone below the floor. Sub-₹15k shipments fell 45% YoY in Q2 2026 on memory costs, so new low-end phones are getting *scarcer and thinner* | Counterpoint |

So most Indian visitors fall into the third tier, which is free to *serve* but costs a 2 GB
download, or into the fourth, which costs ₹5–11 a visit. The zero-cost path doc 03 counted on
is mostly unavailable in India, and where it exists it does not speak Hindi.

This does not undo doc 03's overturn. ₹10 is a fifth of doc 01's ₹47. It changes **where**
flat pricing is safe: wherever FG-13 sets a floor that excludes cloud-only phones, or wherever
the usage clause covers them.

### The 2 GB model meets the 1.5 GB day

Doc 03 says "pre-trip download fits trail use naturally." Doc 04 makes the QR scan at the
venue gate the install prompt ("at the gate, they have reached it"). Both cannot be true for an
Android visitor with no system model. A first install at the gate needs about 2 GB of model,
and the most common Jio plan gives 1.5 GB a day (₹299 for 42 GB over 28 days). **The visitor
cannot finish the install on the day's allowance.**

Hosting costs FlowGen nothing: R2 has no egress charge, and Play Asset Delivery serves up to
4 GB of packs. The cost lands on the install rate, and the install rate is the most sensitive
input to every revenue model here (G3). Venue Wi-Fi at the gate, a model small enough to fit
the allowance, or a pre-visit install drive in the ticket email are the candidate fixes. None
is costed here.

### Venue SaaS: viable on cost, unproven on willingness to pay

The cost side is now favourable. One venue-edition costs ₹15–75k to stand up: survey,
authoring, QA. After that a visit costs roughly nothing on an on-device phone, so a flat price
stops "punishing success" (doc 01 G2).

The demand side is the doubt. Indian event software is priced as a commodity: ₹840–2,100 an
event through a Zoho reseller, $49 for a WebMobi single event, KonfHub as a share of ticket
sales. At those prices, venue SaaS **does not cover the survey.** The ₹2 lakh band where
Smartify Starter sits is a UK museum price. No Indian buyer has been shown to pay it for
visitor software. What Indian organisers do pay at that level is **sponsorship inventory**: a
stall at a college fest went for ₹2 lakh, a title slot for ₹20 lakh (2015 rate cards). That
is why the recommendation pairs SaaS with sponsorship. The organiser buys it, and a sponsor's
money pays for it.

### Sponsorship: real money, two constraints

**The money exists.** EY-Parthenon and BookMyShow put India's live events market at ₹13,000
crore. 59% of attendees recall brands they engaged with on the ground, and 55% report higher
purchase intent. The same report names brands' blocker: 43% of non-active brands cite
"unresolved measurement questions." A venue agent produces contentless metrics by construction:
attach events, dwell and earcon counts, all already rows in doc 05's schema. That is a credible
answer to the measurement complaint, and it needs no personal data.

**Constraint 1: DPDP.** Doc 01 row 10 bans behavioural profiling, and DPDP bans targeted
advertising to children outright. A sponsored agent must stay **contextual**: "the coffee
agent is presented by X." It may never be "users who liked X get Y." Any sponsor who wants
identity-level targeting cannot be served, and R2 tests whether that rules out most of them.

**Constraint 2: CSR at heritage sites is slow and already occupied.** Adopt a Heritage 2.0
explicitly lists audio and digital guides as an amenity a company may fund as a *Smarak
Sarathi*. Audio Odigos is a free multilingual guide at 11 iconic ASI sites, including the Taj
Mahal, Red Fort and Humayun's Tomb, funded exactly that way. That makes CSR a real channel and
a real comp at the same time. The path is an ASI MoU, and a March 2025 report found agencies
in the programme "largely failed to deliver" at Delhi sites. **Possible, but not the first
wedge.**

### Visitor-paid: the store rule decides more than the price does

Apple guideline 3.1.1 requires in-app purchase to unlock "access to premium content," and it
names **QR codes** among the mechanisms an app may not use to unlock content. A visitor who
pays at a ticket counter and scans a QR to unlock agents is close to a description of the
prohibited case. The safe structures are:

- **Visitor free, venue pays.** No unlock exists, so no IAP. This is the recommendation.
- **Visitor pays in-app.** IAP at 15% under the Small Business Program. Google charges 15% in
  India, or 11% with alternative billing. Razorpay's 2.36% is not available for digital
  unlocks on iOS.

Doc 01 row 6 says "payers engage more" and cites musa.guide. Re-read on 2026-11-14, that source
gives **no** comparison of payer and free-user engagement. It does give a 25–40% take rate, a
50–75% payment conversion and a 2–5% free-to-premium upsell, all from Western museums. The
"payers engage more" claim is not currently supported by its citation. It is listed below
rather than corrected.

Visitor-paid looks most plausible with foreign tourists at heritage sites: 0.645 million
foreign visitors at the Taj in FY 2024-25, each already paying ₹1,100+ to enter. The National
Museum's foreigner ticket of ₹650 *includes* the audio guide, which is exactly a bundled
visitor-paid model run by the venue. Domestic visitors at the same sites have a ₹0 alternative.

### The structural competitor for v1 is not Bloomberg Connects

Doc 01 names Bloomberg Connects as the structural competitor. It is free to institutions,
Bloomberg-funded, has 1,400–1,500+ partners (Bloomberg's own recent figures; doc 01 says
1,750+), and at least one Indian partner, MAP Bengaluru. Its partners are overwhelmingly
**museums**, and doc 04 put roofed venues in v2 or later. For v1's bounded outdoor venues, the
free comps that actually overlap are **Audio Odigos and Yatra's ASI app** at monuments, and
**nothing** at festivals. Festivals are therefore the one place the doc 01 question, *what
survives a free comp*, does not arise.

### What would falsify the recommendation, cheapest test first

| # | Research | Cost | Falsifies the recommendation if |
| --- | --- | --- | --- |
| R0 | Answer `FG-34`: does Voxora call a server? | One conversation | **Server-side.** Doc 01's per-minute regime returns, and flat pricing is unsafe |
| R1 | 10 calls to festival and expo organisers in two cities. Ask for a **paid or sponsor-paid pilot LOI** at ₹1 lakh for a named edition, not an opinion | ~2 days | Fewer than 3 of 10 will sign at any price ≥ ₹75k, *or* the ones who sign will only take it free |
| R2 | 5 calls to brand-activation agencies: would they fund a sponsored agent measured on attach, dwell and earcon counts, with no personal data? | ~1 day | They require identity or retargeting data to pay. DPDP and doc 01 row 10 forbid it, so the sponsor leg collapses |
| R3 | At one real gate, for one day: count scans, installs, devices by tier, and whether 2 GB downloads finish | 1 day on site, needs a venue | Install rate < 2.5% (every model starves), *or* cloud-only share > ~40% (estimate), which makes flat pricing unsafe without the usage clause |
| R4 | 50-visitor intercept at one ASI site, split domestic and foreign. Van Westendorp price ladder for an agent tier | 1 day | Foreign visitors' acceptable range sits below ₹300, *or* fewer than 30% would buy. Then the fallback dies too. A strong result here **promotes** visitor-paid instead |
| R5 | `FG-10` and `FG-13` close | Already on the board | TTS goes to the cloud *and* the floor serves cloud-only phones. Every visit then costs ₹5–11, and the usage clause becomes the main price |

None of R1–R4 sits in a milestone. Doc 09 G1 deliberately leaves *venue* out of v1, so a v1
that is fully true can still say nothing about whether anyone will pay. That gap is in the open
questions, not filled here.

### What this costs, stated plainly

- **Leading with B2B makes FlowGen a sales-and-services business** before it is a software
  business. Every venue needs a survey, authored content and a relationship. The ₹15–75k
  one-time cost is mostly *labour*, and labour does not get cheaper with volume the way
  inference did.
- **Festivals relayout every edition**, so survey and authoring recur. The recurring unit is
  the edition, not the venue.
- **Visitor-free means no direct demand signal.** Visitors never vote with money, so retention
  and attach counts become the only evidence of value. That needs doc 05's telemetry to be good
  before the first sales conversation, not after.
- **Rejecting freemium for v1 leaves the personal agent unmonetised.** Doc 04 calls it the
  component the user owns. If FlowGen ever has a consumer revenue line, that is where it would
  live, and this memo does not price it.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| **Which payer, unit and price does FlowGen adopt?** | This memo recommends venue- or sponsor-paid per venue-edition at ₹75k–2 lakh, with the visitor free. Nothing has been tested with a buyer | **Anton** |
| Festivals first, or heritage sites first? | Festivals have no free comp and have sponsor money. Heritage has footfall (~390k a year at a mean ASI ticketed site) but a free CSR comp and a slow MoU path | **Anton** |
| Who runs R1–R4? | All need a human: calls, a venue, a gate. No milestone in doc 09 schedules them, and v1's sentence excludes venues by design | **Anton**, then a `needs:human` ticket per test |
| Is the Android floor (`FG-13`) also a pricing decision? | G4: the floor sets reach and marginal cost together. Serving cloud-only phones costs ₹5–11 a visit | **Anton**, with FG-13 |
| Integrate DigiLocker directly or through an aggregator? | Direct has no platform charge today but no published onboarding lead time. Aggregators cost ₹4–10 a check, which can exceed all inference cost combined | Anton + counsel, before Rule 10 commences 13 May 2027 |
| **Contradiction: doc 03 G6 vs India.** "A large share of your likely early users need no model download at all" | iOS is ~7% of Indian mobile, Apple Foundation Models has no Indian language, and Gemini Nano is flagship-only. For an India-first product the zero-download share is small | Flag only. A `DOC` ticket against 03 |
| **Contradiction: doc 03 "pre-trip download" vs doc 04 "install at the gate."** | Android phones with no system model need ~2 GB at first install. The common Jio plan allows 1.5 GB a day | Flag only. A `DOC` ticket against 03/04 |
| **Contradiction: doc 03 rows 9–11, "voice never leaves the device"** | Doc 03's own G5 escalates to cloud, and G6's lowest tier is cloud-only. For those phones, speech or text does leave the device | Flag only. A `DOC` ticket against 03 |
| **Contradiction: who authors coordinates.** Doc 04 G5's flowchart has the company author "persona, knowledge, coordinates." The README scope says "Venue authors its own agent set." Doc 04's settled table and doc 05 §Provenance say **we survey** | It decides whether survey labour is FlowGen's cost (this memo assumes it is) or the venue's | Flag only. A `DOC` ticket against 04 and the README |
| **Unsupported citation: doc 01 row 6, "payers engage more"** | The cited musa.guide page, read on 2026-11-14, contains no comparison of payer and free-user engagement | Flag only. A `DOC` ticket against 01 |
| **Stale figure: doc 01's Bloomberg Connects "1750+ institutions"** | Bloomberg's own recent pages say 1,400–1,500+. Its partners are mostly museums, which v1 excludes, so doc 01's "structural competitor" framing fits v2 better than v1 | Flag only. A `DOC` ticket against 01 |
| Is Hindi supported by Gemma 3n specifically? | Gemma 3n claims 140 text languages. No source checked names Hindi for 3n, and Hindi output is ~2× the characters, which doubles cloud TTS cost | Test, with FG-10 |

---

## Sources

- [Bloomberg Connects — free for institutions, 1,500+ partners](https://bloombergconnects.org/)
- [Bloomberg Philanthropies — 1,400+ institutions, free guides](https://www.bloomberg.org/?p=35253)
- [MAP Bengaluru lists Bloomberg Connects among its digital offerings](https://map-india.org/)
- [Smartify partner pricing — Starter £1,800, Branded £3,500, Premium £9,500](https://smartify.org/partners/pricing)
- [Smartify revenue model — SaaS plus paid tours](https://smartify.org/partners/case-studies/the-national-gallery)
- [Audio guide revenue — $5–8 price, 25–40% take, 50–75% conversion, 2–5% upsell](https://www.musa.guide/en/resources/best-audio-guide-revenue-generation)
- [Audio Odigos — free, Ministry of Tourism, Adopt a Heritage](https://apps.apple.com/us/app/audio-odigos/id1438083888)
- [Bird Group MoU — multilingual audio guide app for iconic sites](https://www.traveltrendstoday.in/bird-group-signs-mou-with-tourism-ministry-for-multi-lingual-audio-guide-app)
- [Indian Monuments by Yatra — free, in alliance with ASI](https://appgoblin.info/apps/com.yatra.aah)
- [Adopt a Heritage 2.0 — Rajya Sabha answer, 24 MoUs, audio guides as amenity](https://rsdebate.nic.in/bitstream/123456789/746027/1/PQ_262_07122023_U492_p278_p280.pdf)
- [Adopt a Heritage project guidelines](https://tourism.gov.in/sites/default/files/2023-05/Adopt%20A%20Heritage%20Project%20Guidelines.pdf)
- [Adopt a Heritage 2.0 agencies fall short in Delhi, March 2025](https://thepatriot.in/?p=67861)
- [CSR spend by sector FY 2023-24 — art and culture row](https://pib.gov.in/PressReleasePage.aspx?PRID=2244948)
- [National Museum Delhi — ₹20 Indian, ₹650 foreign incl. audio guide](https://nationalmuseumindia.gov.in/en/how-to-reach)
- [National Museum audio guide — ₹150 for Indian visitors](https://www.nonprod.lonelyplanet.com/points-of-interest/national-museum/386545)
- [Taj Mahal entry — ₹50 Indian, +₹200 mausoleum](https://tajmahal.gov.in)
- [Taj Mahal audio guide ₹118 (unverified travel site)](https://www.indianholiday.com/uttar-pradesh/agra/monuments/taj-mahal.html)
- [Licensed guide rates at Agra — operator rate card](https://www.trivenicabs.in/tour-guide-charges)
- [Taj Mahal FY 2024-25 — 6.26M domestic, 0.645M foreign; 145 ticketed ASI monuments](https://www.deccanherald.com/india/uttar-pradesh/taj-mahal-most-visited-ticketed-asi-monument-in-2024-25-3745326)
- [ASI ticketed footfall rankings 2024-25 — 5.66 crore visits](https://currentaffairs.adda247.com/indias-heritage-footfall-rankings-2024-25-taj-mahal-once-again-dominates-visitor-charts/)
- [EY-Parthenon / BookMyShow — ₹13,000 crore live events market, brand recall 59%](https://www.ey.com/en_in/newsroom/2026/03/india-s-13-000-crore-live-events-market-fuels-shift-to-experiential-marketing-bookmyshow-ey-parthenon-report)
- [Lollapalooza India 2026 — tickets from ₹6,999](https://www.freepressjournal.in/lifestyle/lollapalooza-india-2026-tickets-start-at-6999-heres-how-to-book)
- [Lollapalooza India 2026 — record attendance](https://www.hollywoodreporterindia.com/features/insight/lollapalooza-india-returns-to-mumbai-for-5th-edition-announces-january-dates)
- [College fest sponsorship tiers — title ₹20L, stall ₹2L (2015)](https://studylib.net/doc/5206108/document)
- [College fest budgets — ₹10–20 lakh, a few over ₹1 crore (2014)](https://www.pressreader.com/india/india-today/20140331/281522224038271)
- [Zoho Backstage India reseller pricing — ₹840–2,100 per event](https://precisiontech.in/software/zoho/zoho-backstage/)
- [WebMobi event app — $49 single event](https://www.webmobi.com/in/event-app)
- [KonfHub pricing — percentage of ticket sales](https://konfhub.com/pricing)
- [Hubilo — starting price $10,000](https://www.capterra.in/software/165157/hubilo)
- [StatCounter — India mobile OS share](https://gs.statcounter.com/os-market-share/mobile/india)
- [Counterpoint — India smartphone shipments Q2 2026, sub-₹15k down 45%](https://counterpointresearch.com/en/insights/india-smartphone-shipments-fall-10-percent-yoy-june-quarter)
- [Gemini Nano v3 device support — 9to5Google](https://9to5google.com/?p=714952)
- [Gemini Nano feature and device list — Android Authority](https://androidauthority.com/gemini-nano-features-devices-3490062)
- [Apple Intelligence languages — English (India), no Hindi](https://www.macrumors.com/2025/09/22/ios-26-1-apple-intelligence-languages/)
- [Gemma 3n developer guide — 140 text languages, E2B 2 GB](https://developers.googleblog.com/en/introducing-gemma-3n-developer-guide/)
- [Sarvam AI API pricing — STT ₹30/hour, Bulbul v3 ₹30/10k chars](https://sarvam.ai/api-pricing)
- [Gemini API pricing — 2.5 Flash-Lite $0.10 / $0.40 per M tokens](https://ai.google.dev/gemini-api/docs/pricing)
- [Cloudflare R2 pricing — $0.015/GB-month, free egress](https://developers.cloudflare.com/r2/pricing)
- [Play Asset Delivery size limits — 1.5 GB per pack, 4 GB total](https://support.google.com/googleplay/android-developer/answer/9859372)
- [Supabase pricing — Pro $25/month](https://supabase.com/pricing)
- [Apple Developer Program — $99/year](https://developer.apple.com/programs/)
- [Google Play developer registration — $25 one-time](https://support.google.com/googleplay/android-developer/answer/6112435)
- [MSG91 SMS rates — ₹0.16–0.25 per SMS + GST](https://getpulsesignal.com/pricing/msg91)
- [SMS OTP pricing in India — market range](https://www.messagecentral.com/blog/sms-otp-pricing-india)
- [DigiLocker requester terms — no platform charges at present](https://cf-media.api-setu.in/resources/DigiLocker-Terms-of-User-Requester-june-2025.pdf)
- [Setu DigiLocker — ₹4 per successful verification](https://setu.co/data/kyc/digilocker/)
- [Message Central eKYC — ₹10 per DigiLocker fetch](https://www.messagecentral.com/product/ekyc-now/digilocker-ekyc-india)
- [App Store Review Guidelines — 3.1.1 IAP, QR codes may not unlock content](https://developer.apple.com/app-store/review/guidelines/)
- [App Store Small Business Program — 15%](https://developer.apple.com/app-store/small-business-program/)
- [Google Play user choice billing in India — 4% reduction](https://support.google.com/googleplay/android-developer/answer/13306652)
- [Google Play in India — most developers pay 15% or less](https://blog.google/intl/en-in/products/platforms/sustaining-google-play-as-a-valuable-partner-to-indias-app-ecosystem/)
- [Razorpay pricing — 2% + GST on UPI, 2.36% effective](https://razorpay.com/blog/razorpay-payment-gateway-pricing-explained/)
- [Jio ₹299 — 1.5 GB/day for 28 days](https://telecomtalk.info/?p=990198)
- [Delhi minimum wages — skilled ₹862–920/day](https://cleartax.in/s/minimum-wages-in-delhi)
- [USD/INR, November 2026 — ~93.7–94.9](https://hdfcsky.com/news/rupee-falls-10-paise-to-close-at-94-86-against-us-dollar)
