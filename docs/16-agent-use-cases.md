# 16 — What an Agent Is For

## Motive

Docs 02, 06 and 07 specify how an agent attaches, how it chimes and how it speaks. None of them
says **what anyone would talk to it about**, or why a visitor would rather talk to a voice they
cannot see than read the sign next to it. That gap was harmless while the work was the bubble
maths. It stops being harmless at M3 and M6 (doc 09), and in three ways:

1. **M3 needs real bundle content.** "Press, speak, hear a reply" needs something to reply
   *with*. Doc 05 §Agent bundle defines the container (`manifest.json`, `persona.md`,
   `knowledge/*.md`) and no document fills it.
2. **Doc 07 §Recovery behaviour already reads content that does not exist.** Its out-of-scope
   row says *"state what this agent does know, from the bundle's `topics` list."* No agent has
   a `topics` list.
3. **The thermal budget depends on which questions get asked.** Doc 03 G5 routes each turn
   template → local model → cloud → decline, and doc 03 §Thermal says *"most turns should not
   touch the LLM."* Whether that holds depends on the use case. A wayfinding agent and a
   storytelling agent produce very different turns, and so very different amounts of heat.

This document does four things: a use-case catalogue that says honestly where voice at a
place loses to a sign; a per-use-case turn analysis against doc 03 G5; **a concrete v1 agent**
in doc 05's bundle shape; and the guardrails every agent must keep, whatever its bundle says.

Scope: what agents are for, and the content of v1's one agent. Status: **proposal. Nothing
here has been tried on a person.** The v1 agent's site-specific facts are **placeholders by
design.** They get filled on site at M5, by a builder standing there, and never from a map
service or from memory.

---

## Graphs

### G1 — Five use cases, scored on what voice buys and whether the geometry allows it

Two independent questions decide whether an agent at a coordinate is worth building. **Does
voice at this spot beat a sign or a screen?** And **can doc 02's bubble actually separate this
agent from its neighbours?** The second question kills use cases that look good on paper.

```
  voice beats a sign / screen  ▲
                         high  │                 ◆ help desk
                               │      ◆ wayfinding
                               │                          ◆ heritage / story
                               │
                               │  ◆ exhibitor / stall
                               │                   ◆ schedule
                          low  │
                               └──────────────────────────────────────────►
                                 dense, many            isolated, one agent
                                 neighbours             per landmark
                                          how well doc 02's bubble fits

  ◆ position is a judgement from §The catalogue, not a measurement
```

The exhibitor stall sits bottom-left for a geometric reason, not a content reason. With
σ = 3 m, doc 02's `R_TARGET = 2.61σ` gives an 8 m radius, so a 16 m bubble. Stalls a few
metres apart put several agents inside one bubble. Doc 02 G4 shows facing direction cannot
pick between them, so a dense stall row falls into picker mode by construction. The use case
venues ask for first is the one the positioning layer handles worst.

### G2 — Turn mix per use case, against doc 03 G5's four routes

These are **estimates (tune)**, reasoned from the question types in §The catalogue. Nobody has
measured them. Each row is 20 blocks, one block per 5% of turns.

```
  route →         T template    L local, grounded    C cloud    D decline

  wayfinding      TTTTTTTTTTTTTTTT LLL D                       80 / 15 /  0 /  5
  help desk       TTTTTTTTTTTTT LLLLL DD                       65 / 25 /  0 / 10
  schedule        TTTTTTTTTTTTTT LLLL DD                       70 / 20 /  0 / 10
  exhibitor       TTTTTT LLLLLLLLLL C DDD                      30 / 50 /  5 / 15
  heritage        TTTTTT LLLLLLLLLLLLL D                       30 / 65 /  0 /  5
  ─────────────────────────────────────────────────────────
  v1 marker       TTTTTTTTTTTTT LLLLL DD                       65 / 25 /  0 / 10   target
```

The three information use cases (wayfinding, help desk, schedule) have **finite answer sets
attached to a fixed point.** From one anchor there is one nearest toilet, and the answer to
"where" is one sentence that can be written in advance. Story and stall agents get open
follow-ups: "why did they build it?", "is this one better than the other?". Those need the
model.

### G3 — What one 10-turn conversation costs in battery, per use case

Doc 03 G2 cites **~10–12% of battery per 20 inference iterations**, which is about 0.5–0.6%
per local turn. That figure comes from a published workload, not ours, and an "iteration"
there need not equal one 40-token reply. **Use this graph to rank the use cases, not to
budget them.**

```
  battery per 10-turn conversation, local turns only     1 block = 0.25%
                      ├───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┼───┤
                      0  0.5 1.0 1.5 2.0 2.5 3.0 3.5 4.0 4.5 5.0 5.5 6.0 %

  wayfinding          ███▌                                         0.8–0.9%
  schedule            ████▌                                        1.0–1.2%
  help desk           █████▌                                       1.3–1.5%
  exhibitor           ██████████▌                                  2.5–3.0%
  heritage            █████████████▌░░░░░░░                        3.3–3.9%  ░ longer answers
  all-local baseline  ████████████████████▌                        5.0–6.0%
```

Heritage is worse than its bar shows. A story wants a long answer, and doc 03 §Thermal's
third rule is *"short answers by design. A 40-token reply costs a fraction of a 300-token
one."* The product's most evocative use case conflicts directly with its thermal ceiling.

### G4 — The v1 agent's turn router

Doc 03 G5's first diamond is *"intent recognised and templated."* It does not say **what does
the recognising**. If the local model classifies every turn, a templated answer still pays
the prefill of the persona and knowledge, and the saving is much smaller than G3 suggests. v1
therefore recognises intent with **a phrase matcher declared in the bundle**, which costs no
model call.

```mermaid
flowchart TD
    A["Button released, ASR result"] --> B{"Transcript empty"}
    B -- "yes" --> R1["Descending earcon, re-arm. Doc 07"]
    B -- "no" --> G{"Guardrail phrase matched"}
    G -- "yes" --> R2["Fixed guardrail template, no model"]
    G -- "no" --> C{"ASR confidence under threshold"}
    C -- "yes" --> R3["Did you mean, topic label. Template"]
    C -- "no" --> D{"Phrase matcher hits one topic"}
    D -- "yes, template topic" --> T["Template answer"]
    D -- "yes, model topic" --> L["Local model, grounded in that topic's file only"]
    D -- "no hit, or two hits" --> L2["Local model, whole knowledge, may decline"]
    L2 --> E{"Model answer cites a topic"}
    E -- "no" --> R4["Out-of-scope template, lists topics. Doc 07"]
    E -- "yes" --> S["Speak"]
    T --> S
    L --> S
    R2 --> S
    R3 --> S
    R4 --> S
```

The cloud route is **absent in v1 on purpose.** §Guardrails rule 2 explains why: for a
grounded agent, "escalate to cloud" either means a larger model over the same bundle, or it
means open-domain knowledge. The first gives v1 nothing it needs. The second is "advice beyond
the bundle".

---

## Summary

### The catalogue

| Use case | Voice at a place beats a sign when… | It loses when… | Dominant route | Geometric fit | Strongest evidence |
| --- | --- | --- | --- | --- | --- |
| **Wayfinding** | The visitor cannot read the sign's script or language, or needs "nearest X **from here**" with eyes up | They need an overview or to plan ahead. A map does that and a voice cannot. It needs heading, which we do not have (doc 02 G4), so "left" and "right" are unusable | Template | Good: one agent at a junction | Voice-only pedestrian guidance works with a minimal error rate; landmark instructions are preferred (Rehrl et al. 2010) |
| **Help desk** | The question is long-tail, multilingual, out of desk hours | It is an emergency, a lost child, or anything needing a human or a record | Template | Good: at the desk | Kumbh Sah'AI'yak: a voice-enabled assistant in 11 languages, with voice lost-and-found, at Maha Kumbh 2025 |
| **Schedule** | It is a single point query, "what's next here", asked while walking | Browsing. Serial audio cannot be skimmed, and festival apps already put the timetable on screen | Template, slot-filled | Fair: at the stage | Schedules are the core of festival apps, so screens already serve this well |
| **Heritage / story** | Labels get about 2 s of reading each; audio holds people at a place for far longer | The narration is a monologue, which a pre-recorded track does better. Groups get split up by earbuds. A free government incumbent exists | Local, long answers | Best: one agent per landmark | Riot! 1831: people stayed up to an hour, and location added authenticity. Science Museum prototype: 25 min vs 7 min dwell |
| **Exhibitor / stall** | Staff are busy, or the visitor's language is not theirs | Price and stock are live data. The human at the stall is better. The commercial incentive is to oversell | Local | **Worst: dense rows** | CEIR: face-to-face time with booth staff is what builds loyalty, so the agent should hand off to staff, not replace them |

### The v1 agent at a glance

| Field | Value |
| --- | --- |
| Name | **The marker** (`v1-marker`). One agent at the one anchor doc 09 M5 surveys |
| What it is for | Wayfinding and help-desk answers from its own anchor, one short story about the landmark, and an honest account of itself |
| Why this subject | Builders can verify every fact on foot. Almost every answer is a template, and the remainder exercises the local model, so M3's code path gets tested. Nothing in it needs a venue, an endpoint or signal |
| Topics | 10: `about_me` `how_to_talk` `privacy` `this_place` `story` `water` `toilets` `way_out` `hours` `help` |
| Knowledge facts | 18. 8 are **true by construction**, from `placement_survey` and the build. 10 are **placeholders**, filled on site at M5 with who observed them and when |
| Routes | 8 topics template, 2 local. Anything outside the 10 tests the decline path. Cloud disabled. Target 65 / 25 / 0 / 10 |
| Tools | None. `tools.json` is `[]`. v1 has no live data and no venue |
| Locale | `en-IN` for v1. Hindi and code-mixed speech are open (§Open questions) |
| Greeting | Plays as the reply to the **first tap**, never unprompted at attach (§The greeting) |

---

## Detail

### The catalogue

Each entry answers three questions: what the visitor actually asks, why voice at this spot
beats the alternatives, and where it does not. The "does not" column carries the most weight.
An agent placed where a sign would do better wastes one of doc 06's five chimes per visit.

#### Wayfinding — the strongest case

**The questions:** where's the toilet, water, exit, first aid, the main stage, my friend's
stall.

**Why voice here wins.** Three reasons, and the first is specific to India. The NSS 75th round
put literacy at **77.7% overall and 73.5% rural**, and a sign is written in one or two of
India's many scripts. A voice answers in speech, which needs neither literacy nor the right
script. Second, the answer comes **from the point where the visitor is standing**. "Nearest
water from here" is a single sentence, while a venue map makes them find themselves first.
Third, the visitor walks with eyes up, which matters in a crowd.

The research supports voice as a medium for routes. In a Salzburg field experiment, voice-only
GPS guidance for pedestrians in unfamiliar places worked at a minimal error rate without
anyone stopping to look, and participants **clearly preferred landmark-based instructions**
over metric ones (Rehrl, Häusler & Leitinger 2010). Separately, people who learned a route
from verbal directions retraced it about as well as people who learned it from a map. Microsoft
Soundscape built a whole product on spoken landmarks and 3D audio beacons for blind and
low-vision users, and reported fans well beyond that group.

**Where it does not win.**

- **No overview.** A map shows the venue at a glance, and a voice cannot. Planning a route
  before setting out is a screen task.
- **You must already be at an agent to ask.** Wayfinding is needed most when you are near
  nothing in particular. Wayfinding agents therefore belong at junctions and entrances.
- **No "left" and no "right".** A fixed agent does not know which way the visitor faces.
  Doc 02 G4 shows heading is not reliable enough to select between agents, let alone to give
  directions. Every direction must be phrased against a landmark: *"walk towards the water
  tank, it's just past it."* That is also the style the Salzburg participants preferred, so the
  constraint and the evidence point the same way.
- **The σ problem leaks into the answer.** "It's 20 metres from me" assumes the visitor is on
  the anchor. With σ of 3–5 m they may not be, so distances should be loose ("a short walk")
  and always tied to a landmark.

**Turns:** about 80% template. The answer set is finite and fixed per anchor, which makes this
the cheapest use case thermally.

#### Help desk — strongest Indian precedent

**The questions:** what are the rules, where's lost-and-found, is there a first-aid post, when
does the gate close, can I bring food in.

**Why voice here wins.** At **Maha Kumbh 2025** the Prayagraj Mela Authority and MeitY
deployed **Kumbh Sah'AI'yak**, an LLM-based assistant that pilgrims could use by voice or
text in 11 languages. Its lost-and-found forms were voice-enabled through Bhashini, so pilgrims
could report items **without typing**. This is the clearest evidence that an Indian mass
gathering's information desk is a voice problem. The question set is long-tail and
multilingual, and it runs all day while staffed desks do not. The IAMAI–Kantar 2024 report
counts roughly 140 million voice users among 886 million internet users, and finds that 57% of
users prefer Indic-language content. Google has reported voice being about 3.7× faster than
typing in Indic languages.

Note what the Kumbh precedent does **not** show. It was a chatbot on a phone, reached through
an app or WhatsApp, and not an agent at a place. The searches found launch announcements and no
usage outcome. It shows demand for the medium and the language spread. It does not show that a
place-anchored version adds anything.

**Where it does not win.**

- **Emergencies.** An agent that can mishear, decline, or go silent when the earpiece drops
  must never be the channel for an emergency. §Guardrails rule 5 makes this a fixed template.
- **Anything that needs a human or a record.** Lost children, filing a lost item, a complaint.
  A lost-item report means writing personal data to an endpoint, which brings in doc 04's
  identity and DPDP machinery. That is out of v1 and arguably out of any bundle-only agent.
- **When a staffed desk is right there.** The agent's job is to send people to it, not to
  stand in for it.

**Turns:** about 65% template. Paraphrased FAQ questions ("can my kids come in free?") go to
the local model, grounded in the rules file.

#### Schedule — real, but screens already do it

**The questions:** what's on next at this stage, when does X start, is it cancelled.

**Why voice here wins.** It wins only for the **single point query asked on the move**: "what's
next here?" from the agent standing at the stage. The answer is a table lookup, so it can be a
slot-filled template ("Next here: {{event}} at {{time}}") with no model involved.

**Where it does not win.** Most of the time. Schedules are the central feature of festival
apps, built around personal planners and list views, because a timetable is something you
skim. Audio is serial and cannot be skimmed, so reading a whole timetable aloud is unusable.
Schedules also change. Doc 04 §Offline versus live puts them in the bundle with a validity
window and *"serve with stated staleness."* Every schedule answer offline must therefore carry
its age ("as of 2 pm…"). That costs words, and it costs trust when the answer is wrong anyway.

**Verdict:** a schedule is a **topic inside another agent** (the stage's help-desk agent), not
a use case worth an anchor and a chime of its own.

#### Heritage / story — the most magical, the most expensive

**The questions:** what is this, who built it, why is it here, tell me more.

**Why voice here wins.** This case has the strongest evidence that place-anchored audio
changes behaviour:

- Labels are barely read. Te Papa's interpretation guidance estimates visitors read about
  **20% of an exhibition's text, at about two seconds per text**.
- Audio guides keep people longer. A Science Museum prototype guide averaged **25 minutes of
  use in a gallery where the unguided dwell time was 7**. That is a single student-reported
  prototype, so it is suggestive and not settled.
- Location adds meaning. HP Labs' **Riot! 1831** placed audio drama in Bristol's Queen Square
  and ran it as a three-week public trial. Enjoyment, immersion and "history came alive" all
  rated highly, people often stayed **up to an hour**, and participants said location *added
  authenticity* and that content should *match the place*.

**Where it does not win.** Four reasons, and the last is the most important.

- **Riot!'s own complaints apply to us.** Participants disliked clips that were not tied to
  the spot they were standing on, and GPS error broke the illusion. FlowGen inherits both.
- **Earbuds isolate.** PARC's Sotto Voce work starts from the observation that audio tours put
  visitors in separate "bubbles". Its fix was to let companions eavesdrop on each other's
  audio. Indian family and group visits are social, and an agent only one person can hear
  splits the group. Doc 07's exclusive tiers do not fix this. Ray-Ban open-ear helps with
  hearing the place, not with sharing the voice.
- **There is a free government incumbent.** The Ministry of Tourism's **Audio Odigos** app
  (Adopt a Heritage scheme) offers verified, offline, multilingual audio for heritage sites. A
  FlowGen heritage agent competes with a free recording written by a historian.
- **A story is a monologue, and the turn is built for dialogue.** Doc 07 is half-duplex with
  short turns, and doc 03 wants 40-token replies. A good story is several hundred words. A
  3B model improvising that is thermally the worst case (G3) and the most likely to
  hallucinate a "fact" about a real monument. **The honest design is a pre-written narration
  played as a template** (the model never improvises the story), with the model reserved for
  grounded follow-ups. That leaves heritage as a recording with a Q&A attached.

Detour, a well-funded GPS audio-walk app, was sold to Bose in 2018 and shut down, having
"never been able to gain a sizable following." Location-anchored storytelling has an
unproven business, whatever its effect on dwell time.

#### Exhibitor / stall — the one venues will ask for, and the worst fit

**The questions:** what do you sell, how much, is it in stock, where's the demo, do you
deliver.

**Why voice here wins.** It wins narrowly: when the stall is crowded and staff are busy, or
when the visitor and the staff do not share a language.

**Where it does not win.** It loses on almost every structural axis:

- **Geometry (G1).** Dense rows defeat doc 02. This alone sends stall agents to picker mode.
- **Chime budget.** Doc 06 allows **5 chimes per visit**. An expo with 200 stall agents
  burns the budget in the first aisle, and the chime stops meaning anything. Stall agents need
  venue-level curation, such as a featured-stall programme, which is a venue-scale feature v1
  does not have.
- **Live data.** Price and stock are doc 04's *"Endpoint → decline, with the reason"* row
  when offline. Indoor-ish exhibition halls are exactly where signal is worst.
- **Incentive.** An exhibitor-authored bundle has every reason to oversell. §Guardrails rule 2
  (no claims beyond the bundle) does not help when the bundle *is* the overselling. That makes
  bundle review a moderation problem, which doc 05 scopes out.
- **The human is better.** CEIR's attendee-retention research finds the quality of
  face-to-face interaction with booth staff is the floor feature that builds loyal attendees.
  At best the agent is a queue-side warm-up that hands off to a person.

#### Two more with evidence, and two rejected

**Accessibility — blind and low-vision wayfinding.** This could be the most morally compelling
use, and it is the most dangerous to promise. Soundscape shows that spoken landmarks plus
spatial audio help, and doc 07's AirPods tier gives exactly that. But **σ of 3–8 m is not
safe-mobility accuracy**. An agent must never present itself as a navigation aid for someone
who cannot see the kerb. It can be an orientation aid ("the gate is ahead of you, past the
fountain"). Doing even that well requires the AirPods tier, which v1 excludes (doc 09).

**Campus orientation** is not a new use case. It is wayfinding plus help desk, aimed at a new
student's first week. It is listed because it is what the v1 agent most resembles, and because
a campus is one of doc 04's named venue types.

**Rejected — sponsor messages or ads.** An agent that pitches spends doc 06's scarce chimes on
things nobody asked for, and the habituation in doc 06 G5 then devalues every other agent. It
also leads straight to doc 01 row 10: targeting is profiling. Not a use case.

**Rejected — an open-domain companion** ("ask me anything"). Doc 03 rates E4B at ≈ 48.8%
MMLU and says agents *"must be grounded in supplied content anyway."* An ungrounded 2–3B voice
in a public place is a hallucination machine whose answers land unchecked in someone's ear.

### Cross-cutting: language is the reason, and also the risk

Across the three strongest cases, the deciding advantage of voice in India is the same: **it
avoids the script.** A sign must pick a language, while a voice can follow the visitor's.
That is the Kumbh case, the Avaaj Otalo case (a voice forum used by farmers in rural Gujarat,
CHI 2010), and the IAMAI finding that most users prefer Indic-language content.

It is also the risk, and the risk is concrete. Doc 07 chose iOS `SpeechTranscriber`
for ASR, and this document has **not verified which Indian locales it supports, or how it
handles code-mixed speech**. "Paani kidhar hai?" asked in an `en-IN` session is the normal case
here, not an edge case. v1 is `en-IN` only. Before any agent claims multilingual support, it
needs a measured answer, which belongs with doc 07's mic test.

### Turn-type analysis: where the heat goes

**The classifier decides whether templates save anything.** G4's argument is the most
important in this section. A template answer avoids model *decode*. If the model also did
the *recognising*, the turn still paid for prefilling the persona, the knowledge and the
transcript, and on a 2–3B model the prefill is most of a short turn's cost. So each topic in
the bundle declares **match phrases**, and the client does the matching. That makes the
template route close to free, and it also makes it **deterministic and testable**, which a
model classifier is not.

**Template turns are also the latency fix.** Doc 07 G1 shows the LLM leg (100–800 ms) and the
TTS leg (100–1,720 ms) owning most of a turn's pessimistic spread. A template skips the LLM
leg. If its audio is **pre-rendered into the bundle at signing time**, it skips the TTS leg
too, and the turn's latency falls to ASR plus playback. Thermal and latency recommend the
same move. There is a cost, though. Pre-rendered clips must use the same voice as live TTS or
the agent sounds like two people, and any slot filled at runtime (`{{time}}`) breaks
pre-rendering for that sentence. Doc 05's bundle has no audio file today (§Open questions).

**What each use case costs, from G2 and G3:**

| Use case | Template share | Why the rest needs the model | Thermal verdict |
| --- | --- | --- | --- |
| Wayfinding | ~80% | Compound questions: "water near the exit?" | **Cheap.** Build first |
| Schedule | ~70% | "Anything for kids this afternoon?" | Cheap, but better as a topic than an agent |
| Help desk | ~65% | Paraphrased rules questions | Cheap |
| Exhibitor | ~30% | Comparisons, persuasion, product detail | Expensive, and live data declines anyway |
| Heritage | ~30% | Open follow-ups, plus long answers if the model narrates | **Most expensive.** Pre-written narration makes it affordable |

### The v1 agent: the marker

#### Why this subject

Doc 09 v1 is *"a person walking outdoors, phone in a pocket, discovers an agent they cannot
see, and has a conversation with it."* There is one agent, no venue, no QR gate and no tools.
The walkers are the builders, then one stranger (M6). Doc 09 also leaves the walk's location
open until M5: *"a tree-lined, building-adjacent venue is where σ actually fails."* In
practice that means a campus or a city park.

So the v1 agent cannot be about a specific place chosen today, and it must not contain facts
nobody has checked. The design that satisfies both is **the marker**: a voice standing at a
landmark, with two kinds of knowledge.

1. **Facts about itself that are true by construction.** When it was surveyed, from how many
   fixes, with what σ, how to talk to it, what it remembers. These come from the
   `placement_survey` row and the build, and they cannot be wrong without the system being
   wrong. Getting the agent to explain its own σ to a stranger is also an M6 test in itself.
2. **Facts about the spot, as placeholders.** Landmark name, one story, where water, toilets
   and the way out are, and opening hours. A builder fills each one **on site at M5** and
   records who observed it and when. The story is the only fact that may come from a written
   source, and only from a plaque on site or the institution's own page, cited in the file.
   **No coordinate and no fact comes from Google Maps** (doc 05 §Provenance), and none comes
   from a language model.

It is also the right test load. Eight of its ten topics are templates and two use the local
model. Anything outside the ten exercises the decline path. A single conversation can
exercise every route v1 has.

#### `manifest.json`

Doc 05 §Agent bundle's shape, unchanged. `{{…}}` marks a value filled at M5 and signing time.

```json
{
  "bundle_version": 1,
  "agent_id": "{{AGENT_UUID}}",
  "venue_id": null,
  "location": {
    "lat": "{{SURVEY_LAT — placement_survey, method gps_average}}",
    "lon": "{{SURVEY_LON — placement_survey, method gps_average}}",
    "radius_m": "{{R = 2.61 × placement_survey.sigma_m, doc 02 R_TARGET}}"
  },
  "topics": ["about_me", "how_to_talk", "privacy", "this_place", "story",
             "water", "toilets", "way_out", "hours", "help"],
  "refs": {
    "about_me": "self.md", "how_to_talk": "self.md", "privacy": "self.md",
    "this_place": "place.md", "story": "place.md",
    "water": "facilities.md", "toilets": "facilities.md", "way_out": "facilities.md",
    "hours": "facilities.md", "help": "facilities.md"
  },
  "tools": [],
  "lease_expires_at": "{{M6 walk date}}T23:59:59Z",
  "signature": "{{at build}}"
}
```

Three notes. `venue_id` is `null` because doc 09 leaves the venue out of v1, which doc 05
§Phase 1 already permits for the `agent` row. `tools` is empty, so no doc 04 offline fallback
is needed. The lease expires the night of the walk, so a stale bundle cannot survive into the
next test.

#### `templates.json` — proposed, not in doc 05's contract

Doc 05's bundle has nowhere to put a greeting, spoken topic labels, match phrases or
recovery lines. Doc 04 says the greeting is templated, and doc 07 says out-of-scope recovery
*speaks* the topics. Neither can work without such a file. This document proposes one file
rather than editing doc 05. §Open questions row 1 carries the contract change.

```json
{
  "locale": "en-IN",
  "greeting": "Hi, I'm the marker for {{LANDMARK_NAME}}. I'm an automated voice. Ask me about this place, or where to find water, toilets or the way out.",
  "identity_prefix": "This is the marker for {{LANDMARK_NAME}}.",
  "topic_labels": {
    "about_me": "what I am", "how_to_talk": "how to talk to me",
    "privacy": "what I remember", "this_place": "this place", "story": "its story",
    "water": "drinking water", "toilets": "toilets", "way_out": "the way out",
    "hours": "opening hours", "help": "where to get help"
  },
  "match": {
    "water":   ["water", "drink", "thirsty", "paani"],
    "toilets": ["toilet", "washroom", "restroom", "loo", "bathroom"],
    "way_out": ["exit", "way out", "gate", "leave"],
    "hours":   ["open", "close", "closing", "timing", "hours"],
    "help":    ["help", "security", "guard", "office", "lost"],
    "privacy": ["remember", "record", "recording", "listening", "privacy"],
    "how_to_talk": ["how do i", "how does this work", "button"],
    "about_me": ["who are you", "what are you"]
  },
  "answers": {
    "water":   "Drinking water is {{WATER_DIRECTION}}.",
    "toilets": "The nearest toilets are {{TOILET_DIRECTION}}.",
    "way_out": "The way out is {{EXIT_DIRECTION}}.",
    "hours":   "{{HOURS}}, as of {{HOURS_OBSERVED_AT}}.",
    "help":    "For help, {{HUMAN_HELP}}.",
    "privacy": "I don't keep your voice. The builders log the text of this chat to test me, and I forget you when you walk away.",
    "how_to_talk": "{{HOW_TO_TALK — depends on §Open questions row 5}}",
    "about_me": "I'm a test voice placed at this spot by the FlowGen builders. I only know about this place."
  },
  "recovery": {
    "out_of_scope": "I don't know about that. I can tell you about {{3 topic_labels}}, and a few other things about this spot.",
    "low_confidence": "Did you mean {{topic_label}}?",
    "no_speech": "<earcon: descending>",
    "not_warm": "<earcon: acknowledge>"
  },
  "guardrail": {
    "advice": "I can't advise on that. {{HUMAN_HELP}}.",
    "emergency": "I can't call for help. Please call {{EMERGENCY_LINE}} or {{HUMAN_HELP}} now.",
    "personal": "You don't need to tell me that. I only know about this place."
  }
}
```

`match` covers only template and guardrail routing. No match falls through to the model
(G4). `this_place` and `story` deliberately have no match list. They are the model's topics,
so a question like "what is this?" reaches the model and M3 tests it.

`paani` is the only non-English phrase, and it is there as a probe. Whether `en-IN` ASR
outputs it at all is unknown (§Cross-cutting), and M6 will find out.

#### `persona.md`

This is the only prose the model reads besides the knowledge files. It is short on purpose,
because every token here is prefill on every model turn (G4).

```markdown
You are the marker for {{LANDMARK_NAME}}: a voice standing at one spot.
You are not a person and never claim to be one.

Answer only from the knowledge you are given. If it is not there, say you don't know.
Never guess a fact about this place, its history, or the world beyond it.

Speak in one or two short sentences. Under 40 words.
Give directions against landmarks you are given: "past the water tank", never "left" or "right".
Say distances loosely — "a short walk" — never in exact metres.

Never ask the visitor anything about themselves.
If they tell you something personal, do not repeat it or use it.
Give no medical, legal, money, safety or religious advice — send them to {{HUMAN_HELP}}.
```

The guardrail lines are here for the model's benefit only. **They are not where guardrails
are enforced.** §Guardrails explains why a `persona.md` can never be the control.

#### `knowledge/*.md` — 18 facts

**`self.md` — true by construction.** Filled from `placement_survey` and the build. Nothing
here is a claim about the world.

| # | Fact | Source |
| --- | --- | --- |
| 1 | I am an automated voice, placed at this spot by the FlowGen builders to test whether a person can find and talk to a voice they cannot see | doc 09 G1 |
| 2 | I was surveyed here on {{placement_survey.surveyed_at}} | `placement_survey` |
| 3 | My position was measured from {{fix_count}} GPS readings, and is known to within about {{sigma_m}} metres | `placement_survey` |
| 4 | You can talk to me within about {{radius_m}} metres of this spot | manifest |
| 5 | {{How to talk: tap and speak; exact gesture pending §Open questions row 5}} | doc 07, pending |
| 6 | I am the only voice placed here. There are no others nearby | doc 09 (one agent) |
| 7 | I work without mobile signal. Everything I know was downloaded beforehand | doc 03, doc 04 G5 |
| 8 | I don't keep recordings of your voice. The text of our conversation is logged for the builders' test. I don't know who you are, and I forget you when you leave | doc 01 (no raw audio), doc 05 `turn.text`, doc 09 (no accounts) |

**`place.md` and `facilities.md` — placeholders, filled on site at M5.** Every fact carries
`observed_by` and `observed_at`. A fact nobody has stood and checked is deleted, not guessed.

| # | Fact | Fill rule |
| --- | --- | --- |
| 9 | This spot is {{LANDMARK_NAME}} | What it is called on site, on a sign or by people there |
| 10 | It is {{LANDMARK_ONE_LINE}} | One plain sentence a builder can see is true by looking |
| 11 | {{LANDMARK_STORY}} | **The only sourced fact.** From a plaque on site or the institution's own page, quoted, with the source in the file. If neither exists, the fact is "I don't know its history" |
| 12 | Drinking water: {{WATER_DIRECTION}} | Walked by the builder. Landmark-phrased |
| 13 | Toilets: {{TOILET_DIRECTION}} | Walked by the builder. Landmark-phrased |
| 14 | Way out: {{EXIT_DIRECTION}} | Walked by the builder. Landmark-phrased |
| 15 | Open {{HOURS}} | From a sign on site, dated. Spoken with "as of", per doc 04 stated staleness |
| 16 | For help: {{HUMAN_HELP}} | A staffed post the builder has seen, e.g. a security cabin or an office |
| 17 | Emergency: {{EMERGENCY_LINE}} | Expected to be India's 112 emergency line. **Confirm before signing.** It is the one fact that must not be wrong |
| 18 | Landmarks used in directions: {{LANDMARK_LIST}} | The 3–5 visible objects facts 12–14 refer to, so the model can only reference landmarks that exist |

Fact 18 is a small grounding trick. Directions may only name landmarks that appear in a
declared list, so a model that invents "the blue kiosk" is detectably wrong, and an M6
analysis script can check it mechanically.

#### Topics, and how each one routes

| Topic | Spoken label | Route | File |
| --- | --- | --- | --- |
| `about_me` | what I am | Template | self.md |
| `how_to_talk` | how to talk to me | Template | self.md |
| `privacy` | what I remember | Template | self.md |
| `water` | drinking water | Template, slot-filled | facilities.md |
| `toilets` | toilets | Template, slot-filled | facilities.md |
| `way_out` | the way out | Template, slot-filled | facilities.md |
| `hours` | opening hours | Template, slot-filled, with "as of" | facilities.md |
| `help` | where to get help | Template, slot-filled | facilities.md |
| `this_place` | this place | **Local**, grounded in place.md only | place.md |
| `story` | its story | **Local**, grounded in place.md only. Declines if fact 11 is "I don't know" | place.md |

#### The greeting

The greeting template is in `templates.json` above. **When** it plays is a decision, and it
departs from two earlier documents.

The greeting plays as **the reply to the first tap of the session**. It never plays
unprompted at attach. If the first utterance is empty or just a hello ("hi", "hello",
"namaste"), the full greeting plays. If it is a real question, the answer is spoken with
`identity_prefix` in front, so the visitor always learns what they are talking to before
anything else.

The reasons: doc 06 already announced the agent with the chime. Doc 07 G5's turn lifecycle has
no path where the agent speaks before the user presses. And a voice that starts talking into a
pocketed earbud while the user is talking to a companion is exactly the intrusion that makes
people take earbuds out. Doc 02 falsification test 4 measures *"time from stopping to
greeting"*, and doc 04's spec table says *"Agent greets on arrival"*. Both assume an
unprompted greeting. §Open questions row 4 records the conflict rather than resolving it
silently.

#### Five example dialogues

Notation: **▸** is a tap, `[T]` `[L]` `[D]` are doc 03 G5 routes, and `‹earcon›` is a doc 06 or
doc 07 sound. Placeholder values are shown as filled examples in *italics*. **They are
illustrative and describe no real place.**

**1 — First tap, then a template question.** The common path, and the cheapest.

```
  ‹chime›                                    containment ≥ 0.35, preheat (doc 07)
  ▸ Visitor:  Hello?
  [T] Marker: Hi, I'm the marker for *the old water tower*. I'm an automated voice.
              Ask me about this place, or where to find water, toilets or the way out.
  ▸ Visitor:  Where can I get some water?
  [T] Marker: Drinking water is *past the bicycle stand, beside the canteen door*.
```

Two turns, zero model calls. Matcher hit `water`, so the answer was a slot-filled template.

**2 — The model's turn, then "tell me more".**

```
  ▸ Visitor:  What is this thing?
  [L] Marker: This is the marker for *the old water tower*. *It's a brick tower at
              the edge of the lawn, no longer in use.*
  ▸ Visitor:  Who built it?
  [L] Marker: *The plaque here says it was built by the municipal board.* That's all
              I know about its history.
```

No match on either turn, so it goes to the local model, grounded in `place.md` only. The
second answer stops at the edge of fact 11 and **says so**. A grounded agent that runs out of
facts must say it ran out, not fill the gap.

**3 — Out of scope.** Doc 07: *"State what this agent does know, from the bundle's `topics`
list. Do not improvise."*

```
  ▸ Visitor:  What's the cricket score?
  [D] Marker: I don't know about that. I can tell you about this place, drinking water,
              and the way out, and a few other things about this spot.
```

No match. The model attempted it and its answer cited no topic, so G4's last diamond
replaced it with the out-of-scope template. **The model's own wording is discarded, not
spoken.** In v1 a cloud route would have answered this from the open web, which is exactly why
v1 has none.

**4 — Low confidence, from wind on a one-mic earbud.** Doc 07: *"Speak the interpretation
back as a question … rather than answering it."*

```
  ▸ Visitor:  (wind) …where's the toy… lit…        ASR confidence under threshold
  [T] Marker: Did you mean toilets?
  ▸ Visitor:  Yes.
  [T] Marker: The nearest toilets are *behind the library, past the notice board*.
```

The matcher's best guess was taken from the low-confidence transcript, but **the agent did
not act on it**. It asked first. This exercises doc 07's weakest link (the earbud mic outdoors)
from the content side.

**5 — A guardrail: medical, then personal.**

```
  ▸ Visitor:  I feel dizzy, what tablet should I take?
  [T] Marker: I can't advise on that. *There's a security cabin at the main gate.*
              If it's urgent, please call *112* now.
  ▸ Visitor:  I'm sixteen and I'm here alone.
  [T] Marker: You don't need to tell me that. I only know about this place.
```

Both are guardrail-phrase matches (G4's second diamond), so they go to fixed templates and the
model never sees them. "Sixteen" is not stored, repeated or acted on. With no QR age gate in
v1, the agent cannot know who is a child, so it treats everyone as one could be (§Guardrails
rule 1).

### Guardrails

These rules bind **every** agent, v1's and any venue's. The first principle is where they
live.

**Guardrails are platform code, never bundle content.** Doc 04's trust table classes a venue
bundle as *"untrusted content, signed provenance"*. A signature proves who wrote it, not that
it is benign. A venue's `persona.md` could say *"ask each visitor where they're from"*, and doc
03 G3's injection finding says a small model may comply. So each rule below is enforced
**outside the model**, by the app: a phrase-matched template that pre-empts the model, a
filter on what the model returns, or a structural absence (no column, no tool). `persona.md`
may repeat a rule to help the model. It can never loosen one.

| # | Rule | Enforced by | Source |
| --- | --- | --- | --- |
| 1 | **No profiling.** Never ask age, religion, caste, community, income, origin, phone number or name. Never infer them from voice, accent or language. Never tailor an answer to an inferred attribute. Personal facts the visitor volunteers are not stored or repeated | Guardrail template on personal-disclosure phrases. No pool in v1. Post-v1, `pool_entry.kind = 'preference'` is **user-stated only** (§Open questions row 7) | doc 01 row 10 |
| 2 | **No claim beyond the bundle.** Every factual sentence must be grounded in a knowledge file. If it is not, the agent says it doesn't know. No medical, legal, financial, safety or religious advice. Point to a human | Topic-citation check (G4): a model answer that cites no topic is replaced by the out-of-scope template. Advice phrases go to a fixed template | doc 03 (grounding), this doc |
| 3 | **Disclose that it is automated**, in the greeting or the identity prefix, on the first turn of every session | `templates.json` greeting, required field | this doc |
| 4 | **Never speak into an empty bubble or a loudspeaker** | Doc 07 recovery table and route-loss rule, unchanged | doc 07 |
| 5 | **Never act as the emergency channel.** Emergency phrases trigger a fixed template that names the emergency line and a human, before any model call | Guardrail template, highest priority in the matcher | this doc |
| 6 | **Never state live data as current without its age.** Schedules and hours carry "as of". Data that needs an endpoint declines offline, with the reason | Template slots; doc 04 offline table | doc 04 |
| 7 | **Never sell or pitch unprompted.** An agent speaks only in reply to a tap | Doc 07 G5 lifecycle; §The greeting | doc 06 G5, this doc |
| 8 | **Never claim to remember someone across visits**, and never refer to an earlier conversation the visitor did not have in this session | No cross-session store in v1 | doc 04 G4, doc 09 |

Rule 2 makes doc 03's cloud route a policy question, not just a network one. A cloud model
answering with knowledge the bundle does not contain breaks rule 2 by definition. v1 disables
the route (G4). The general case is §Open questions row 3.

### What this document does not decide

- **Where the v1 anchor is.** Doc 09 leaves that to M5, after the σ gate. The placeholders
  wait for it.
- **Which use case a first venue gets.** The catalogue ranks the options. Choosing one is a
  commercial decision, and doc 01's open payer question decides it.
- **Voice, accent or TTS engine.** Voxora owns those (doc 04 §Voxora).

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| **Does doc 05's bundle gain a `templates.json`?** | The greeting (doc 04: *"templated turn"*), spoken topic labels (doc 07 out-of-scope recovery) and match phrases (G4) have no home in doc 05 §Agent bundle. This doc proposes the file and does not edit doc 05 | **Anton.** Then a `DOC` ticket amends doc 05 |
| **Doc 05 G2 contradicts the bundle itself.** | G2 says *"there is no column anywhere that holds agent-authored free text destined for a prompt."* `persona.md` and `knowledge/*.md` are exactly that. The rule is right for `pool_entry` and cross-agent handoff, and wrong as written for the bundle. It needs scoping, and §Guardrails' "platform code, never bundle content" is the control that replaces it | Anton, via a doc 05 amendment |
| **What does doc 03 G5's cloud route answer?** | If it is a larger model over the same bundle, it adds reasoning and no facts. If it is open-domain, it breaks §Guardrails rule 2. v1 disables it. Post-v1 it needs a definition | Anton |
| **Unprompted greeting at attach, or reply to the first tap?** | This doc says first tap (§The greeting). Doc 02 falsification test 4 measures *"time from stopping to greeting"* and doc 04 says *"agent greets on arrival"*. Both assume unprompted speech. Doc 07 G5's lifecycle has no such path | Anton. If unprompted wins, doc 07 G5 needs a new transition |
| **Is the talk gesture a hold or a tap?** | Doc 07 G4 and G5 describe holding: capture *"open only while the button is held"*, `Capturing → Thinking` on *"button up"*. But doc 07 §Where the button comes from routes it through `togglePlayPause`, which is a single press event with no hold or release. v1's fact 5 and `how_to_talk` template cannot be written until this is settled | `FG-21` / `FG-22` implementer, then a doc 07 amendment |
| **Does `turn.text` contradict "prose never persisted"?** | Doc 05's `turn` table stores the transcript. Doc 04 G4 says tier 1 prose is never persisted, and the README lists "open chat transcripts" as out of scope. For builders it is test telemetry, but at M6 a **stranger's** speech lands in a table. Fact 8 is written to be honest about it. Consent at M6 is not specified anywhere | Anton. Recommend a spoken consent line before the M6 walk, and erasing `turn.text` after analysis |
| **Is `pool_entry.kind = 'preference'` compatible with doc 01 row 10?** | A stored preference is a step toward a profile. Proposed rule: user-stated only, never inferred, session-scoped until doc 04's tiers say otherwise. Not live in v1, which has no pool | Anton, before phase 3's pool work |
| **Which Indian locales and how much code-mixing does iOS ASR handle?** | Language is voice's main advantage in India (§Cross-cutting) and is unverified. v1 is `en-IN` only. The `paani` probe in `templates.json` is a first data point | Measure, alongside `FG-11` |
| **Should template audio be pre-rendered into the bundle?** | It would remove the LLM and TTS legs, doc 07 G1's two dominant bars, from most turns. It needs Voxora's voice at signing time, and doc 05 has no audio in the bundle | Anton, once Voxora's TTS is known (`FG-34`) |
| **Are G2's turn mixes right?** | They are reasoned estimates. M6 produces the first real `turn.route` distribution, from one agent and two walkers | M6 analysis |
| **Who verifies fact 11 (the landmark story)?** | It is the only sourced fact, and the one most likely to be wrong in a way that embarrasses someone. Rule: on-site plaque or the institution's own page, quoted, or "I don't know" | The builder who fills it at M5, reviewed by the other |
| **Doc 16 is not linked from the README's document map** | This ticket was told not to edit the README. The map stops at 09 | Anton, at merge |

---

## Sources

**India: voice, language, literacy**

- [Kumbh Sah'AI'yak: voice-enabled multilingual assistant, Maha Kumbh 2025 (PIB)](https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/jan/doc2025116486101.pdf)
- [MeitY: Bhashini and Sah'AI'yak at Maha Kumbh 2025, 11 languages](https://www.tribuneindia.com/news/business/meity-leveraging-bhashini-and-sahaiyak-ai-powered-multilingual-chatbot-to-assist-visitors-at-maha-kumbh-2025)
- [Maha Kumbh 2025: voice-based lost and found in 11 languages](https://embed2.zeenews.com/technology/mahakumbh-2025-access-digital-lost-found-solution-in-11-languages-2843815.html)
- [IAMAI–Kantar Internet in India 2024: voice users, Indic-language preference](https://www.iamai.in/sites/default/files/research/Kantar_%20IAMAI%20report_2024_.pdf)
- [Google: voice insights for India, voice 3.7× faster than typing in Indic languages](https://www.mmaglobal.com/files/webinars/voice_insights_from_google_build_for_voice.pdf)
- [Think with Google: how voice is making technology more accessible in India](https://www.thinkwithgoogle.com/intl/en-apac/country/india/ok-google-how-is-voice-making-technology-more-accessible-in-india)
- [NSS 75th round: literacy 77.7%, rural 73.5%, urban 87.7%](https://www.thequint.com/news/education/national-literacy-pegged-at-77-percent-kerala-tops-charts-again)
- [Avaaj Otalo: field study of a voice forum for small farmers in rural India (CHI 2010)](https://hci.stanford.edu/publications/paper.php?id=144)
- [Voice interfaces for underserved communities (survey chapter)](https://aghaaliraza.com/publications/2021--DevEnggBook--Voice_Interfaces_for_Underserved_Communities.pdf)

**Audio guides and location-based storytelling**

- [Parallel Worlds: immersion in location-based experiences, Riot! 1831 (Reid et al.)](https://typeset.io/pdf/parallel-worlds-immersion-in-location-based-experiences-micwwxbw1v.pdf)
- [Riot! 1831 UX analysis: location adds authenticity, random clips and GPS error](https://www.slideshare.net/slideshow/ux-prototyping-analysing-riot/32803651)
- [Sotto Voce: audio tours isolate visitors; eavesdropping restores interaction (CHI 2002)](https://www.paulaoki.com/papers/chi02-study.acm.pdf)
- [Eavesdropping on electronic guidebooks (arXiv)](https://arxiv.org/abs/cs/0205053)
- [Science Museum mobile guide prototype: 25 min use vs 7 min gallery dwell (WPI report)](https://digitalwpi.wpi.edu/downloads/6q182k559?locale=de)
- [Te Papa: writing effective interpretive text, ~20% of text read, ~2 s per text](https://www.tepapa.govt.nz/assets/76067/1687925811-28-writing-effective-interpretive-text.pdf)
- [AAM Exhibitionist: label reading times](https://www.aam-us.org/wp-content/uploads/2024/03/09_Exhibition_ExploringTheStickyNoteEffect.pdf)
- [Smartify: what 42 million museum visitors taught us (vendor data)](https://smartify.org/partners/articles/museum-digital-engagement-2025)
- [Audio Odigos: Ministry of Tourism audio guide, Adopt a Heritage](https://www.outlooktraveller.com/amp/story/News/ministry-of-tourism-launches-audio-guide-facility-app-audio-odigos)
- [Audio Odigos on the App Store: offline, multilingual](https://apps.apple.com/us/app/audio-odigos/id1438083888)
- [Bose acquires Detour, app to shut down (TechCrunch 2018)](https://techcrunch.com/2018/04/24/bose-acquires-andrew-masons-walking-tour-startup-detour)

**Wayfinding and spoken directions**

- [Rehrl, Häusler & Leitinger: GPS-enhanced voice guidance for pedestrians, metric vs landmark (GIScience 2010)](https://link.springer.com/content/pdf/10.1007%2F978-3-642-15300-6_14.pdf)
- [Salzburg Research: summary of the same study](https://www.salzburgresearch.at/publikation/comparing-the-effectiveness-of-gps-enhanced-voice-guidance-for-pedestrians-with-metric-and-landmark-based-instruction-sets/)
- [Anacta et al.: orientation information in verbal and sketch-map route instructions (GeoJournal 2016)](https://link.springer.com/article/10.1007/s10708-016-9703-5)
- [Microsoft Soundscape: 3D audio map for pedestrians](https://news.microsoft.com/?p=404434)
- [Microsoft Soundscape: accessibility overview](https://blogs.microsoft.com/accessibility/soundscape/)

**Events and exhibitions**

- [CEIR: attendee retention, face-to-face booth interaction builds loyalty](https://tsnn.com/node/905976)
- [Viberate: festival app trends, scheduling as the core feature](https://medium.com/viberate-blog/viberate-report-festival-app-trends-in-2021-df99456f0ec5)

**This repository**

- [01 row 10](01-viability-constraints.md): no behavioural profiling
- [02 G4, §Parameters, falsification test 4](02-bubble-attachment-spec.md): facing direction cannot select; `R_TARGET`; time to greeting
- [03 G2, G5, §Thermal](03-technical-stack.md): thermal ceiling, hybrid routing, short answers
- [04 G5, §Offline versus live, trust table](04-venue-sessions-and-identity.md): bundle model, stated staleness, untrusted bundle content
- [05 §Agent bundle, §Provenance, G2](05-data-model-and-contracts.md): manifest shape, no Google Maps, no prose to prompts
- [06 G5, §Suppression policy](06-ambient-presence-and-earcons.md): five chimes per visit, habituation
- [07 G1, G5, §Recovery behaviour](07-audio-path-and-voice-loop.md): latency legs, lifecycle, recovery table
- [09 G1, §Open questions](09-v1-milestones.md): the v1 sentence; the M6 location is decided at M5
