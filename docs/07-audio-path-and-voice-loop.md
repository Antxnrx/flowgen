# 07 — Audio Path and Voice Loop

## Motive

[03](03-technical-stack.md) chose "any earpiece the user already owns" and "tap-to-talk, not
open mic" in two table rows, and [04](04-venue-sessions-and-identity.md) logged an unresolved
contradiction between two sources on whether iOS can even route Bluetooth output alongside a
built-in microphone. Three documents now link here. Nothing had been specified.

This document settles the audio path end to end: which Bluetooth profile, which microphone,
where the talk button comes from, what one turn actually costs in milliseconds, and what the
agent does when it did not hear you.

It also resolves doc 04's contradiction. Both sources were right; they were describing
different option sets. That is in G2.

Status: **the transport and turn design are settled. The two legs Voxora owns — language model
and speech synthesis — are marked and left open**, because they cannot be specified from
outside. Everything else is implementable.

---

## Graphs

### G1 — Bluetooth is not the problem we thought it was

Doc 03 and doc 04 both spent their audio sections on the 150–250 ms penalty classic Bluetooth
adds. Put every leg of a turn on one axis as an optimistic-to-pessimistic range and the
proportions change completely.

```
  Contribution to one turn, from button release to first audible word
  1 block = 100 ms
                     ├────┼────┼────┼────┼────┼────┼────┼────┼────┤
                     0  0.2  0.4  0.6  0.8  1.0  1.2  1.4  1.6  1.8 s

  button event       ▏                                        20–50 ms
  route switch       ██░                                     200–300 ms   unmeasured
  endpointing        ███░░░░░                                300–800 ms
  ASR final          ███░░                                   300–500 ms
  LLM first token    █░░░░░░░                                100–800 ms   Voxora
  TTS first audio    █░░░░░░░░░░░░░░░░                      100–1720 ms   Voxora  ◄ dominates
  Bluetooth output   ▏░░                                      10–250 ms

  █ optimistic   ░ pessimistic headroom
```

**Speech synthesis owns roughly half of the total pessimistic spread. Bluetooth transport owns
about one block in fourteen.** Doc 03 already named on-device TTS latency the largest unmeasured
risk in the project — this is that finding arriving a second time, from a different direction,
and it should reorder what gets measured first.

It does not make the transport free. A 250 ms output penalty on *every* turn is still a tax, and
the next two graphs remove it rather than paying it.

### G2 — Doc 04's contradiction, resolved

Doc 04 logged two sources that flatly disagreed: one said A2DP "cannot participate in duplex
routing and is therefore disallowed during recording," the other said iOS "can play audio to
the AirPods over A2DP while keeping the built-in mic for capture." It budgeted an hour to settle
and recorded it as the question that decides the whole audio architecture.

```mermaid
flowchart TD
    A["playAndRecord session"] --> B{"Which Bluetooth option is set"}
    B -- "allowBluetooth" --> C["HFP duplex link"]
    C --> D["Earpiece microphone becomes selectable"]
    C --> E["Output collapses to mono call quality"]
    C --> F["Adds 150 to 250 ms round trip"]
    B -- "allowBluetoothA2DP only" --> G["A2DP output, built-in mic input"]
    G --> H["Output stays full bandwidth"]
    G --> I["But the phone has to hear the user"]
    J["voiceChat mode"] --> K["Sets the HFP option for you"]
    K --> C
```

**The resolution: `.allowBluetooth` is the HFP switch.** Omit it, set only
`.allowBluetoothA2DP`, and you get Bluetooth output with built-in-microphone capture. Set it —
or set `.voiceChat` mode, which applies it automatically — and the link drops to HFP the moment
the microphone opens.

Both sources were reporting their own configuration as a platform law. The second source's
claim is reachable; the first source's claim is what happens to everyone who reached for
`.voiceChat` because they wanted echo cancellation. Which is nearly everyone, because
`.voiceChat` is the documented route to echo cancellation, and echo cancellation is the
documented route to barge-in.

So the contradiction was really a dependency: **barge-in → echo cancellation → `.voiceChat` →
HFP → narrowband output and a quarter-second tax.** Four steps, and the first one is a product
choice we have not actually committed to.

### G3 — Tap-to-talk breaks that chain at the first link

Doc 03 adopted tap-to-talk to *bound* the HFP penalty to the turn instead of the session. It
does something stronger than that.

```mermaid
flowchart TD
    A["Tap to talk"] --> B["Playback and capture never overlap"]
    B --> C["There is no acoustic echo to cancel"]
    C --> D["voiceChat mode is not needed"]
    D --> E["HFP is never forced"]
    E --> F["Output stays full bandwidth A2DP"]
    B --> G["Barge-in becomes tap to interrupt"]
    G --> H["One button press, no false triggers from wind or traffic"]
    G --> I["More reliable outdoors than voice barge-in"]
```

Doc 03's reasoning can be upgraded: tap-to-talk does not bound the HFP exposure, it **removes
the reason HFP was required at all.** Half-duplex is not a compromise forced by Bluetooth; it
is the thing that makes Bluetooth cheap.

And the feature we appear to give up, we get back in a better form. Voice barge-in outdoors —
wind, traffic, a passing conversation — is a false-positive generator. A button press is not.

### G4 — Why no echo canceller is needed, drawn

```
  full duplex  (what we are not building)

  agent speech  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓
  user speech            ░░░░░░
  microphone    ████████████████████████      open throughout
                         ▲
                 overlap: the canceller must subtract the agent from the mic,
                 across a Bluetooth link whose delay moves constantly

  half duplex with tap-to-talk  (what we are building)

  agent speech  ▓▓▓▓▓▓▓▓▓▓│
  user speech             │░░░░░░░░
  microphone              ████████            open only while the button is held
                          ▲
                      the tap — stops playback and opens capture in one event
```

The literature calls Bluetooth the hardest case for echo cancellation precisely because the
speaker-to-microphone delay is long and constantly moving. The second diagram has no overlap,
so it has no such delay to estimate. A whole class of the project's hardest audio problem is
deleted by a button.

### G5 — Turn lifecycle

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Armed: containment >= 0.35, preheat
    Armed --> Capturing: button down
    Capturing --> Thinking: button up
    Capturing --> Idle: no speech detected
    Thinking --> Speaking: first audio ready
    Thinking --> Recovering: ASR empty or low confidence
    Recovering --> Armed: prompt to retry
    Speaking --> Capturing: button down, interrupt
    Speaking --> Armed: finished
    Armed --> Idle: containment < 0.35 for the exit hold
    Speaking --> Idle: route lost, earpiece removed
```

Two transitions carry most of the product in them. `Idle --> Armed` on containment ≥ 0.35 is
[06](06-ambient-presence-and-earcons.md)'s earcon threshold doing a second job — see §The
earcon threshold is the preheat threshold. And `Speaking --> Idle` on route loss is a privacy
control, not an error path: when the earpiece comes out, playback **stops** rather than falling
back to the phone's loudspeaker.

---

## Summary

### The audio path

| Decision | Choice | Why |
| --- | --- | --- |
| Output profile | **A2DP**, full bandwidth, always | `.allowBluetoothA2DP` without `.allowBluetooth` — G2 |
| Mode | **Not `.voiceChat`** | It silently applies the HFP option; half-duplex makes it unnecessary — G3 |
| Duplex | **Half.** Playback and capture never overlap | Deletes the echo-cancellation problem entirely — G4 |
| Echo cancellation | **None** | Nothing to cancel. No `setVoiceProcessingEnabled`, no voice-processing I/O unit |
| Barge-in | **Tap to interrupt**, not voice | A button does not false-trigger on wind, traffic or bystanders |
| Capture device | Per-turn choice: built-in mic, or HFP for the utterance only | The one open trade-off — §The remaining hole is the microphone |
| Talk button | `MPRemoteCommandCenter.togglePlayPauseCommand` | The only public route to a headset button press; requires the `audio` background mode |
| Endpointing | Button release, with a VAD backstop | Release is a ground-truth end-of-utterance that no VAD can match |
| Route loss | Stop. Never fall back to the loudspeaker | Someone else's conversation played aloud in public is a privacy failure |
| ASR, iOS | `SpeechAnalyzer` / `SpeechTranscriber`, iOS 26 | OS-supplied, so no download and no thermals we own — doc 03's preference. ~0.3–0.5 s to first volatile result, warm |
| ASR, Android | **Open** | No OS-supplied equivalent at this quality. Bundled model, with the size and thermal cost that implies |
| LLM and TTS | **Voxora** | Not specifiable from outside. G1 shows TTS is the dominant risk |

### The three capture paths

| Path | Output | Input | Cost | Role |
| --- | --- | --- | --- | --- |
| **A** — full HFP session | Mono, call quality | Earpiece mic | 150–250 ms every turn, output degraded for the whole session, worst case for AEC | **Compatibility floor.** Devices where A2DP-plus-built-in-mic does not work |
| **B** — A2DP out, built-in mic | Full bandwidth | Phone mic | The phone must be where it can hear the user | Fallback if route switching proves glitchy |
| **C** — A2DP out, HFP for the utterance only | Full bandwidth for the answer | Earpiece mic | One route switch per turn, ~200–300 ms, unmeasured | **Recommended** — §Anchoring the route switch to the tap |

### Recovery behaviour

| Failure | How it is detected | What the agent does |
| --- | --- | --- |
| No speech captured | Empty transcript | Short descending earcon, re-arm. **Never send an empty transcript to the model** |
| Low-confidence transcript | Confidence under threshold | Speak the interpretation back as a question — "did you mean the north gate?" — rather than answering it |
| Out of the agent's scope | No topic match in the bundle | State what this agent does know, from the bundle's `topics` list. Do not improvise |
| Result arrives after the user left | Containment fell below the exit hold | Discard. Do not speak into an empty bubble |
| Earpiece removed mid-answer | `AVAudioSession` route-change notification | Stop playback. Hold the answer; resume if the route returns within the session |
| Model not warm on first tap | Preheat incomplete | Acknowledge with a short earcon so the button feels answered, then speak when ready |

---

## Detail

### Anchoring the route switch to the tap

Path C switches the Bluetooth profile twice per turn: to HFP when the button goes down, back to
A2DP before the answer plays. A route change on classic Bluetooth costs a few hundred
milliseconds and often produces an audible discontinuity, which normally makes per-turn
switching a bad idea.

It is not a bad idea here, for one reason: **the switch happens immediately after a deliberate
button press.** That is the single moment in the whole interaction where the user is expecting
something to change state, and expected latency is not perceived as latency. The same trick as
a camera shutter — the mechanical event covers the processing delay.

The asymmetry is what makes it worth doing. The switch degrades only the *capture* leg, which
nobody listens to. The answer — the long leg, the one the user judges quality on — plays back
over full-bandwidth A2DP. Path A pays the penalty on both legs for the entire session; path C
pays it on the leg where it is inaudible.

What is not yet known is whether the switch is 200 ms or 600 ms, and whether it clicks. That is
a device test, not a research question, and it is the one thing that could demote path C to
path B.

### The remaining hole is the microphone

Path C's capture leg still runs over HFP, so the earpiece mic is still the one doing the work,
and doc 03 recorded a measured finding that headset microphones degrade speech recognition
relative to a phone's built-in mic. Outdoors — wind, traffic, crowds — that gets worse, and
doc 04 noted it is now *worse than before*, because a consumer earbud has one microphone where
the hardware we cancelled would have had an array.

This is the one place the audio design is genuinely unresolved, and it should be stated plainly
rather than smoothed over: **a single-microphone consumer earbud in wind is the weakest link in
the voice loop.** Path B sidesteps it by using the phone's mic, at the cost of the phone needing
to be out of the pocket for the turn, which is a real regression from the dark-screen premise
even if tap-to-talk makes it a deliberate gesture rather than a constant demand.

No amount of reading settles this. It is a field recording session: the same ten utterances,
same place, same wind, captured through an earbud over HFP and through the phone's mic, scored
by whichever ASR ships. That test decides B versus C and it is cheap.

### Where the button actually comes from, and what it costs

"Tap-to-talk on the earpiece button" was written in doc 03 as if the button were available.
It is not, directly — iOS gives third-party apps no access to hardware button events. The only
public route is the media remote: a single press on wired or Bluetooth headphones is delivered
as `togglePlayPause`, and an app can receive it by adding a target to
`MPRemoteCommandCenter.shared().togglePlayPauseCommand` and declaring the `audio` background
mode.

That works. It also has a consequence nobody will like, so it is better surfaced now:

**Claiming the headset button takes it away from the user's music app.** To receive the press
FlowGen must be the Now Playing app, which means while FlowGen holds it, the user's single
press pauses nothing and starts a conversation instead.

The mitigation is to claim the command narrowly and release it eagerly: hold it only while
`Armed` or later in the G5 lifecycle, release it on return to `Idle`. Inside a bubble, taking
over the button is defensible — the user is there to talk to something. Outside one, it is
theft. During an actual conversation the user cannot pause their podcast with the button, and
that is acceptable, because the conversation *is* the audio.

This also amends [06](06-ambient-presence-and-earcons.md)'s background-mode note: that document
declares `location` for liveness and uses the `.playback` category for the right to emit sound.
The `audio` background mode is needed as well, for a third reason — receiving remote commands
while backgrounded.

### The earcon threshold is the preheat threshold

Doc 06 ends on an open question: does the chime fire before or after the agent is actually ready
to speak? If a model has to load on wake, the chime promises a conversation that does not exist
yet.

The answer is that the chime is what *makes* it ready, and the evidence is in the ASR numbers.
Shipping iOS 26 reaches a first streaming result in roughly 0.3–0.5 s on a **warm** start — model
installed, locale allocated. Beta-era reports of 14 seconds to a first result were traced to
preheat and configuration rather than hardware. Warm-up is therefore not a footnote, it is a
distinct phase of the turn, and it has to happen somewhere.

Doc 06's notify threshold is exactly the right place:

| Containment | Doc 06 | Doc 07 |
| --- | --- | --- |
| `p < 0.35` | Silent | Nothing loaded |
| `p ≥ 0.35` | Earcon fires | **Allocate ASR locale, warm the model, claim the remote command** |
| `p ≥ 0.90` | Attach available | Everything already hot; the first tap is as fast as the tenth |

The gap doc 06 called the main design risk of a loose threshold — the band where the user has
heard a chime but cannot yet talk — turns out to be the thing that pays for the first turn being
fast. The seconds the user spends walking from 0.35 to 0.90 are the seconds the model needs.

Two of the project's documents independently wanted something to happen at the same threshold,
for unrelated reasons. That is usually a sign the threshold is real.

### Speech recognition: solved on iOS, open on Android

iOS 26's `SpeechAnalyzer` / `SpeechTranscriber` is the right choice and it is not a close call.
It streams volatile results sub-second, it is reported ahead of Whisper Small on both clean and
noisy test splits while running roughly three times faster, and above all it is **supplied by
the operating system** — which is doc 03's stated preference, for a reason that has nothing to
do with accuracy: there is no 2 GB download and the platform owns the thermal cost rather than
us. Doc 03 measured a 44% throughput loss within minutes of sustained inference. Every model we
do not ship is budget we do not spend.

Android has no equivalent at that quality, which makes the Android audio path strictly more
expensive: a bundled model, its download, its memory and its share of a thermal envelope that
is already contested. This is the second time the Android device floor has blocked a decision —
doc 03 left it open, doc 06 left it open for Doze behaviour, and it is now blocking here too.
It is worth promoting from "open question" to "thing to settle before phase 2."

### Endpointing: the button release is the signal

Voice activity detection has to guess when the user has finished. A button release does not
guess — it is the user stating it. That is a better signal than any VAD, and it is free.

The practical form:

- **Button up ends the utterance.** No trailing silence window, so the 300–800 ms endpointing
  band in G1 collapses toward its floor on every turn where the user uses the button properly.
- **A VAD backstop still runs**, for the case where the button is held and never released —
  a pocket press, a stuck gesture. Cap the capture at a hard ceiling and end on long silence.
- **The press must be acknowledged audibly at once.** A press-down earcon, well under doc 06's
  250–400 ms budget, so the button feels answered before anything has been understood. Without
  it the user cannot tell a slow turn from a missed press, and will press again.

That last point is the smallest item in this document and the most likely to be noticed if it
is missing.

### The exclusive tiers, and what they are actually for

Anton's framing — any earpiece now, AirPods and Ray-Ban Meta "not native, more like exclusive"
later — maps onto the two unsolved problems in this document rather than onto branding.

| Tier | Device | What it unlocks | Which problem it solves |
| --- | --- | --- | --- |
| **Floor** | Any classic-Bluetooth earbud | A2DP output, tap-to-talk via the media remote, path C capture | None. It is the compatibility baseline |
| **Exclusive** | AirPods 3 / 4 / Pro / Max, Beats Fit Pro | `CMHeadphoneMotionManager` streams head yaw, pitch and roll | **Spatialise the agent's voice to the anchor's real bearing.** The agent sounds like it is coming *from the statue*, and stays there when you turn your head |
| **Exclusive** | Ray-Ban Meta, via Wearables Device Access Toolkit 1.0 | 5-microphone array, open-ear speakers | **The microphone hole.** Beamforming is the actual answer to wind and crowds; open-ear keeps the real place audible instead of sealing it out |

The AirPods tier is the one worth building first, and not because AirPods are common. FlowGen's
entire premise is that an agent occupies a fixed point in the physical world. Head-tracked
spatial audio is the only mechanism in this document that makes that premise *audible* — up to
now the agent has been a voice in both ears that happens to be unlocked by a coordinate. One
API turns it into a voice with a location. For a product built on anchored presence, that is
not a nice-to-have; it is the feature finally being demonstrated rather than described.

The Ray-Ban tier is less exciting and more load-bearing: it is the only device in the table that
solves §The remaining hole. Open-ear also removes an objection nobody has raised yet — a sealed
earbud deletes the ambient sound of the place the user came to experience.

### What stays open because Voxora owns it

G1's two dominant bars are the language model and speech synthesis. Both are Voxora's, and doc
03 states the project's largest open question is whether Voxora runs on-device or calls a server.
The honest position:

- **If Voxora is on-device**, everything in this document holds, and G1's pessimistic TTS bar is
  the number to attack first.
- **If Voxora calls a server**, this document's transport design survives unchanged — the audio
  path does not care where the tokens come from — but doc 03's entire premise does not, and the
  trail-with-no-signal argument that justified on-device inference comes back unanswered.

Either way the transport, the duplex model, the button and the recovery table above are
unaffected. That is deliberate: the audio path was specified so that the Voxora answer cannot
invalidate it.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| How long does an A2DP ⇄ HFP route switch actually take, and is it audible? | Decides path C versus path B. Everything in G3 holds either way; only the microphone changes | **Device test.** An afternoon |
| Earbud mic over HFP versus phone built-in mic, outdoors, scored | The weakest link in the voice loop and the only unresolved transport question — §The remaining hole | **Field recording session.** Cheap, do it early |
| What ships for ASR on Android? | No OS-supplied equivalent to `SpeechTranscriber`. Third blocker in a row that traces to the unset Android device floor | **Settle the device floor first** |
| Does `CMHeadphoneMotionManager` deliver head attitude on current iOS with these models? | The AirPods tier rests on it. Documented and widely used, but one source in the survey claimed macOS-only, so verify before promising it | One hour on device |
| Does `.playback` with `.duckOthers` reach a classic-Bluetooth earpiece from the background without forcing HFP? | Inherited from doc 06. G2 says it should — `.duckOthers` does not imply `.allowBluetooth` — but doc 06's earcon path has not been tested | Same test as doc 06 |
| Does Voxora run on-device or call a server? | Still the largest open question in the project. Does not invalidate this document, does invalidate doc 03's premise | **Anton** |
| Does claiming the headset button survive App Store review? | Using `togglePlayPause` as a talk button is within the API and outside its intent. Worth knowing before it is load-bearing | Needs a precedent check |

---

## Sources

- [Apple forums — iOS audio routing: Bluetooth output with built-in microphone input](https://developer.apple.com/forums/thread/784318)
- [Apple forums — record on built-in mic and simultaneously play back on AirPods](https://developer.apple.com/forums/thread/741513)
- [Apple forums — allowBluetoothA2DP in a playAndRecord session](https://developer.apple.com/forums/thread/737904)
- [AirPods microphone routing and audio session options in practice](https://widget-chat.com/blog/flutter-airpods-microphone-bluetooth-audio-session/)
- [voiceChat mode applies the HFP option; echo cancellation comes from the voice-processing I/O unit](https://barock.dev/2026/04/22/why-your-ios-voice-agent-still-hears-itself)
- [Echo cancellation on speakerphones, Bluetooth and AirPods — why Bluetooth is the hardest case](https://www.forasoft.com/learn/audio-for-video/articles-audio/aec-on-bluetooth-speakerphone-airpods)
- [Audio preprocessing and barge-in](https://developers.deepgram.com/guides/deep-dives/audio-preprocessing-barge-in)
- [Headset button presses via MPRemoteCommandCenter, and the background audio requirement](https://community.latenode.com/t/can-my-app-utilize-the-headset-button-through-the-iphone-api/1767)
- [Apple — MPRemoteCommandCenter play/pause command](https://developer.apple.com/forums/thread/773870)
- [Apple — use controls and gestures with your AirPods](https://support.apple.com/guide/airpods/devb2c431317/web)
- [iOS 26 SpeechAnalyzer on a live mic: what the docs do not tell you](https://dev.to/simple_memo/ios-26s-speechanalyzer-on-a-live-mic-the-5-things-the-docs-dont-tell-you-2ng5)
- [SpeechAnalyzer versus SFSpeechRecognizer](https://blakecrosley.com/blog/speech-framework-vs-sfspeechrecognizer)
- [Apple SpeechAnalyzer versus Whisper, on-device STT 2026](https://rohitraj.tech/notes/apple-speechanalyzer-vs-whisper-on-device-stt-2026)
- [iOS speech recognition in 2026 — framework comparison](https://picovoice.ai/blog/ios-speech-recognition/)
- [CMHeadphoneMotionManager head tracking and supported AirPods models](https://auraaudio.io/airpods-head-tracking.html)
- [AirPods head tracking as a motion source](https://github.com/luca6590/airtracker)
