# 03 — Technical Stack

## Motive

Doc 01 assumed cloud inference and concluded that web-first was the only viable platform.
Choosing a **local, mobile-sized LLM** changes that conclusion, so this document records the
stack that follows, what it overturns in doc 01, and what it costs.

The short version: on-device inference solves doc 01's worst finding — the cost structure —
and restores the phone-in-pocket interaction that doc 02 had written off. It pays for that
with an install requirement, a materially weaker security posture, and a thermal ceiling.

Scope: native app, tiered on-device inference, hybrid cloud escalation.
Status: **recommendation, nothing built.**

---

## Graphs

### G1 — Why on-device forces native: the browser cannot hold the model

iOS gives each Safari tab a hard memory budget, and WebGPU allocations count against it.

```
  memory                         1 block = 0.125 GB
                      ├───┼───┼───┼───┼───┼───┤
                      0  0.5 1.0 1.5 2.0 2.5 3.0 GB

  iPhone 12 Pro tab   ████████████                 ~1.5 GB  budget
  iOS per-tab cap     ████████████████             ~2.0 GB  budget
  iPhone 15 Pro tab   ████████████████████████     ~3.0 GB  budget

  Gemma 3n E2B        ████████████████             2.0 GB   at or over the cap
  Gemma 3n E4B        ████████████████████████     3.0 GB   over, except on flagships
```

Worse than the static fit: on iPhone Safari, long-context decoding **kills the tab once total
context passes ~4,096 tokens** — which a multi-turn conversation crosses routinely. A single
storage binding is also capped at 256 MB on phones.

**Conclusion: on-device LLM in a browser tab is not viable for a voice agent. On-device ⇒ native.**

### G2 — Thermal is the ceiling, not compute

Sustained generation does not fail on speed. It fails on heat.

```
  throughput retained under sustained load     1 block = 2%
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┤
                      0   10   20   30   40   50   60   70   80   90  100%

  first-run peak      ██████████████████████████████████████████████████  100%
  mild degradation    ██████████████████████████████████████████           85%
  iPhone 16 Pro       ████████████████████████████                         56%
```

A 44% throughput collapse arrives **within minutes** of sustained inference, and roughly
10–12% of battery goes per 20 inference iterations. CPU reaches 80°C. The literature's own
phrasing: this precludes always-on deployment even at modest query rates.

Your use case is the worst case for this — a multi-hour outdoor walk, often in sun, stacking
1 Hz GPS, a lit screen, continuous audio, and LLM decoding on the same SoC.

### G3 — Small models are far easier to hijack

This is the finding that most threatens the shared-pool design.

```
  prompt injection failure rate                1 block = 2%
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┤
                      0   10   20   30   40   50   60   70   80   90  100%

  Gemma 3  1B         ███████████████████████████████░░░░░                62–71%
  Qwen 3   1.7B       ███████████████████████████████░░░░░                62–71%
  Llama 3.2 3B        ▏                                                    0%

  █ measured floor   ░ measured ceiling
```

A 1B model failed roughly two-thirds of adversarial prompts where larger models in the same
family failed none. The prior design's defence — "treat pool entries as data, never as
instructions" — is an instruction-following behaviour. A 1B model does not reliably have it.

Note the literature is not unanimous: under weak defences, stronger instruction-followers can
be *more* exploitable. Alignment quality matters as much as size. But the direction for the
1–2B class is clear enough to design against.

### G4 — On-device TTS is the unresolved quality risk

200 ms is the conversational threshold. Measured on-device first-token times are far above it.

```
  time to first speech            1 block = 100 ms
                      ├──┼──┼──┼──┼──┼──┼──┼──┼──┼──┼──┼──┤
                      0  3  6  9 12 15 18 21 24 27 30 33 36 (×100 ms)

  conversational goal ██                                      200 ms
  Piper               █████████████████                     1,720 ms
  Kokoro              █████████████████████████████████████ 3,658 ms
```

Sources conflict sharply here. A structured benchmark reports the figures above; vendor-facing
write-ups claim 50–100 ms for the same engines. **Do not plan around either number — measure
it on target hardware.** Kokoro is the naturalness leader at 82M params but has no official
mobile SDK; Piper has Android C bindings and is faster but more robotic.

For a product whose entire surface *is* a voice, this is the largest unresolved risk in the stack.

### G5 — Hybrid routing

On-device first, cloud only when it earns its cost.

```mermaid
flowchart TD
    A["User turn"] --> B{"Intent recognised and templated"}
    B -- "yes" --> C["Template response, no LLM"]
    B -- "no" --> D{"Answerable from agent content"}
    D -- "yes" --> E["On-device model, grounded"]
    D -- "no" --> F{"Network available and thermal headroom"}
    F -- "no" --> G["Decline honestly, offer to note it"]
    F -- "yes" --> H["Cloud escalation"]
    C --> I["Speak"]
    E --> I
    G --> I
    H --> I
```

Not every turn needs a model. Greetings, "tell me more", "next agent", and out-of-scope
deflections are templatable, and each one skipped is heat and battery not spent.

### G6 — Inference tiering by device

```mermaid
flowchart TD
    A["App launch, probe device"] --> B{"Platform"}
    B -- "iOS 26 plus, A17 Pro or newer" --> C["Apple Foundation Models 3B, zero download"]
    B -- "Android with AICore" --> D["Gemini Nano, system provided"]
    B -- "other, 4 GB RAM or more" --> E["Bundled Gemma 3n E2B, about 2 GB download"]
    B -- "low end" --> F["Cloud only, warn when offline"]
```

Platform-supplied models are the key move: they cost **zero download**, carry no inference
fee, and the OS owns thermal management. Apple's 3B model ships with iOS 26 on iPhone 15 Pro
and newer, so a large share of your likely early users need no model download at all.

---

## Summary

### Stack

| Layer | Pick | Reason |
|---|---|---|
| App shell | React Native + Expo | Matches your React background; native modules where needed |
| iOS inference | Apple Foundation Models (3B) | Zero download, zero cost, OS-managed thermals, offline |
| Android inference | Gemini Nano via AICore, else Gemma 3n E2B | System model where present; 2 GB bundle only as fallback |
| STT, iOS | **`SpeechAnalyzer` / `SpeechTranscriber`** (iOS 26) | Revised 2026-11-11. OS-supplied, so no download and the platform owns the thermals. ~0.3–0.5 s to a first streaming result warm; reported ahead of Whisper Small while ~3× faster — [07](07-audio-path-and-voice-loop.md) |
| STT, Android | **Open.** Gemma 3n native audio input, else Whisper via whisper.cpp | No OS-supplied equivalent at that quality, so Android pays a model load iOS does not. 3n being multimodal would at least collapse STT and LLM into one loaded model. **Blocks phase 2** |
| Voice loop | **Voxora** — our own in-house agent | Confirmed 2026-11-11. No vendor pricing or lock-in, but it must meet the budgets in this doc itself. Six properties still undocumented — [04](04-venue-sessions-and-identity.md) §Voxora |
| TTS | Whatever Voxora owns; else Piper on-device, Cartesia when online | **Measure first.** Quality/latency unresolved per G4. If TTS is delegated, add **Voxtral TTS** (4.1B open weight, ~2.5 GB at 4-bit) to the bake-off |
| Audio transport | **Any earpiece the user already owns.** No FlowGen hardware. **A2DP output, never `.voiceChat`** | Reversed 2026-11-11, specified by [07](07-audio-path-and-voice-loop.md). LE Audio returns to a lottery, but the latency budget survives classic Bluetooth because HFP is avoided rather than paid: `.allowBluetoothA2DP` without `.allowBluetooth` |
| Turn trigger | **Tap-to-talk**, via `MPRemoteCommandCenter.togglePlayPauseCommand` | Stronger than first recorded — [07](07-audio-path-and-voice-loop.md) G3. It does not *bound* the HFP penalty, it removes the reason HFP was needed: half-duplex means no echo to cancel, so no `.voiceChat`, so no forced HFP. Barge-in becomes tap-to-interrupt |
| Spatial audio | AirPods head tracking via `CMHeadphoneMotionManager` | The exclusive tier worth building first: it makes the agent audibly *come from* its anchor. [07](07-audio-path-and-voice-loop.md) §The exclusive tiers |
| Roadmap peripheral | Ray-Ban Meta via Wearables Device Access Toolkit 1.0 | **GA, not speculative.** Grants third-party apps the 5-mic array and open-ear speakers over Bluetooth. Closest thing to ideal hardware for this product, and we do not have to build it |
| Attach logic | `attach-core`, pure TS, zero deps | Unchanged from doc 02; replayable in the simulator |
| Position | Native background location + **real pedometer** | `CMPedometer` / Android step counter replaces hand-rolled detection |
| Map | MapLibre Native, offline regions | Trails need pre-downloaded tiles |
| Agent data | Supabase Postgres + PostGIS, cached locally | `ST_DWithin` for "agents near me"; sync on connect |
| Memory pool | On-device, structured fields only | See the security section below |
| Telemetry | State transitions + thermal + battery | Doc 02 has 11 tunables; add thermal now that it is a ceiling |

### What on-device overturns in doc 01

| Doc 01 row | New status |
|---|---|
| 4 — cost ~$0.50/visit, scales with engagement | **Overturned.** Marginal cost approaches zero |
| 5 — flat annual SaaS structurally unprofitable | **Overturned.** Flat or one-time pricing becomes viable |
| 7 — no Web Bluetooth ⇒ GPS-only, outdoor-first | **No longer binding.** Native gets BLE; indoor becomes reachable later |
| 8 — foreground only, screen must stay on | **Overturned.** Background location restores phone-in-pocket |
| 9–11 — DPDP exposure | **Greatly reduced.** Voice never leaves the device |
| 1–3 — download friction | **Now the dominant cost.** Platform model must amortize the install |

Doc 02 §9's "foreground-only" open question is resolved by this choice: going native returns
background location, and with it the interaction that motivated the whole project.

### What it costs

| Cost | Severity | Mitigation |
|---|---|---|
| Thermal ceiling, 44% throughput loss in minutes | **High** | Template non-LLM turns; cap turn length; pace inference; prefer OS-managed models |
| Injection vulnerability at 1–2B | **High** | Pool handoff as structured fields only; never pass prose between agents |
| TTS quality and latency | **High, unmeasured** | Hybrid: on-device offline, cloud voice when online |
| Must earn an install | Medium | One app across all places; pre-trip download fits trail use naturally |
| Weak open-domain knowledge (E4B ≈ 48.8% MMLU) | Low | Agents must be grounded in supplied content anyway. Arguably a feature |
| Battery, ~10–12% per 20 inferences | Medium | Same as thermal; plus a visible session budget in the UI |

---

## Detail

### Why this choice is coherent with your scope

Doc 01's 2.47% adoption figure measured **per-venue** apps. You chose a consumer open world:
one app the user installs once and uses at every place they ever visit. That amortizes the
install across a lifetime, which is exactly the structure Bloomberg Connects validated at
1750+ institutions. An install requirement is survivable for a platform in a way it never was
for a single venue.

On-device also fixes the problem the first research session flagged and never solved: trails
have no signal, so a cloud agent is a silent agent exactly where your use case lives. Offline
capability is not a nice-to-have here, it is the difference between working and not.

### Security: the pool must become structured, not prose

G3 is the finding that forces a redesign. The earlier memory-poisoning defence assumed the
model would respect a priority order — own knowledge first, pool as inert data. At 62–71%
injection failure, a 1B model will not hold that line.

The fix is to stop relying on the model for it. **The small model must never see untrusted
free text from another agent.** Pool handoff carries a fixed schema only:

```json
{ "seq": 14, "topic": "lost_wax_casting", "open_question_id": "q_casting_process",
  "source": "agent", "tainted": true }
```

Enum values and IDs, resolved client-side into templated prompt fragments. No attacker-authored
prose crosses an agent boundary, so there is no injection payload to carry. The user's own
speech stays untrusted but is contained to their own session — which the per-visit private pool
already guaranteed.

This is a real narrowing of the original vision: agents hand off *topics*, not language.

> **Strengthened by [04 — Venue Sessions and Identity](04-venue-sessions-and-identity.md).**
> With a **personal agent** in the design, this schema no longer has to be negotiated between
> two untrusted parties. The personal agent is user-owned and on-device, so it becomes the
> sole writer to the pool; venue agents never read it, they receive a projection the personal
> agent builds. A venue agent that wants something remembered submits a structured intent the
> personal agent may refuse. Better boundary, one place to spend the security budget.
>
> The offsetting cost: doc 01 relied on the pool **evaporating** to contain poisoning. A pool
> that persists across venues does not evaporate, so the gate above is now load-bearing.

### Thermal shapes the product, not just the code

A 44% throughput collapse within minutes means inference budget is a product constraint. Three
consequences:

1. **Most turns should not touch the LLM.** Greetings, navigation, acknowledgements, and
   out-of-scope deflections are templates. This is the cheapest thermal win available.
2. **Prefer OS-supplied models.** Apple and Google manage thermals and share the model across
   apps. A bundled Gemma copy is yours to overheat alone.
3. **Short answers by design.** A 40-token reply costs a fraction of a 300-token one, and
   short is better conversational style anyway. The constraint and the craft agree here.

### What the device probe must actually measure

Tiering on model numbers is fragile. Probe for capability instead: available RAM, whether a
system model is present, thermal state at launch, and a short warm-up generation to measure
real tokens/sec. Then pick a tier. Record the result in telemetry so the tiering rules can be
tuned against the field rather than guessed.

---

## Open questions

| Question | Why unresolved |
|---|---|
| **Does Voxora run on-device or call a server?** | The one open question that can contradict this entire document. [04](04-venue-sessions-and-identity.md) §Voxora lists the other five |
| On-device TTS latency on target hardware | Sources differ by 20×. Needs measurement, per G4. Candidates: Piper, Kokoro, Voxtral TTS — unless Voxora already owns TTS |
| ~~Does Gemma 3n audio input beat Whisper for STT?~~ | **Closed on iOS by [07](07-audio-path-and-voice-loop.md) §Speech recognition** — `SpeechTranscriber` is OS-supplied and already ahead of Whisper Small. Still the live question **on Android**, where there is no equivalent. Either way, benchmark over the **real audio path**: per [04](04-venue-sessions-and-identity.md) G3 a headset mic degrades recognition versus the built-in one |
| Sustained thermal budget for a 2-hour walk | No published figure matches this workload stack |
| Android device floor | Indian mid-range commonly ships 4–6 GB RAM; 2 GB model plus app is marginal. LE Audio support is now a second floor to check |
| Outdoor audio: wind, traffic, crowds | **Narrowed by [07](07-audio-path-and-voice-loop.md).** The echo-cancellation half is gone — half-duplex tap-to-talk means there is no overlap to cancel, so the Bluetooth AEC problem is deleted rather than solved, and VAD is demoted to a backstop. What survives is the microphone itself: one earbud mic in wind is now named the weakest link in the voice loop, settled by a field recording session |
| Android device floor, again | Third decision blocked on it: the 2 GB model fit here, Doze behaviour in [06](06-ambient-presence-and-earcons.md), and STT in [07](07-audio-path-and-voice-loop.md). **Promote to a pre-phase-2 gate** |
| Does the personal agent need its own model? | It is the trust boundary per [04](04-venue-sessions-and-identity.md), so it may deserve a larger or differently aligned model. G2's thermal ceiling may not permit two |

---

## Sources

- [Gemma 3n developer guide — E2B 2 GB, E4B 3 GB](https://developers.googleblog.com/en/introducing-gemma-3n-developer-guide/)
- [Gemma 3n in the open ecosystem](https://huggingface.co/blog/gemma3n)
- [iOS Safari WebGPU memory limits and tab kills](https://github.com/microsoft/onnxruntime/issues/33793)
- [transformers.js — iOS tab killed on large model load](https://github.com/huggingface/transformers.js/issues/1827)
- [Browser LLM in 2026 — practical ceilings](https://pinggy.io/blog/run_llm_in_browser_webgpu/)
- [LLM inference at the edge under sustained load](https://arxiv.org/pdf/2603.23640)
- [Battery cost of edge AI inference](https://arxiv.org/pdf/2609.11940)
- [MNN-AECS — energy optimization for mobile decoding](https://arxiv.org/pdf/2506.19884)
- [Prompt injection resilience across model sizes](https://arxiv.org/pdf/2511.01634)
- [Analysis of LLMs against prompt injection and jailbreak](https://dl.acm.org/doi/10.1145/3803628.3807972)
- [Apple Foundation Models framework for third-party apps](https://developer.apple.com/videos/play/wwdc2026/241/)
- [Foundation Models — on-device, offline, no inference cost](https://www.cultofmac.com/news/apple-foundation-models-framework)
- [On-device TTS benchmark](https://picovoice.ai/blog/on-device-tts/)
- [Piper vs Kokoro comparison](https://www.promptquorum.com/power-local-llm/piper-vs-kokoro-tts)
