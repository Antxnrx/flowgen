# 13 — Spoken Language

## Motive

FlowGen is an India-first voice product. Docs 01–09 never mention Hindi, any other Indian
language, code-mixed Hindi-English speech (Hinglish), or Indian-accented English. Every voice
pick in [03](03-technical-stack.md) and [07](07-audio-path-and-voice-loop.md) — `SpeechTranscriber`,
Apple Foundation Models, Gemini Nano, Gemma 3n, Whisper, Piper, Kokoro, Voxtral TTS — was chosen
on latency, download size and thermal cost. None was checked for language. If those models do not
speak the languages of the people walking into the venue, doc 03's stack does not work in the
market it was chosen for.

This document checks published language coverage for each candidate component, on both
platforms, against six languages, then works out what the result means for doc 03's picks, for
Voxora's six properties ([04](04-venue-sessions-and-identity.md) §Voxora), and for the v1
language set.

Status: **published-coverage research, not measurement.** No model was run on a device for this
document. "Supported" here means a vendor lists the language, or a public benchmark reports a
number for it. Whether Hindi works over an earbud mic, outdoors, on a mid-range Android, is
still `NOT YET MEASURED`. **Nothing here is decided. The language set is Anton's call.**

---

## Graphs

### G1 — The coverage grid: doc 03's on-device picks speak English and almost nothing else

One row per component doc 03 or doc 07 names (plus the alternatives the research turned up),
one column per language. Read down a column to see whether a full on-device turn exists in that
language: it needs one ASR, one LLM and one TTS from the same platform, all filled.

```
                                     en-IN  Hindi  Hinglish  Bengali  Marathi  Telugu
  iOS    ASR  SpeechTranscriber        ██     ·       ?        ·        ·        ·
         ASR  Apple dictation          ██     ▒¹      ?        ·        ·        ·
         LLM  Foundation Models 3B     ██     ·       ?        ·        ·        ·
         TTS  system voices            ██     ██      ?        ██       ██       ██
  ─────────────────────────────────────────────────────────────────────────────────
  Andr.  ASR  ML Kit GenAI speech      ?      ▒       ?        ?        ?        ?
         ASR  Gemma 3n audio (E4B)     ?      ▒       ▒        ▒        ▒        ·
         LLM  Gemini Nano (AICore)     ██     ?       ?        ?        ?        ?
         LLM  Gemma 3n E2B text        ██     ▒       ?        ▒        ▒        ▒
         TTS  ML Kit GenAI TTS         ·      ██      ?        ·        ·        ·
  ─────────────────────────────────────────────────────────────────────────────────
  Bundle ASR  whisper.cpp ≤ small      ?      ·       ?        ·        ·        ·
         ASR  IndicConformer 600M      ·      ██      ▒        ██       ██       ▒
         TTS  Piper                    ·      ▒²      ·        ▒        ██       ██
         TTS  Kokoro-82M               ·      ▒       ?        ·        ·        ·
         TTS  Voxtral TTS              ▒      ▒²      ?        ·        ·        ·

  ██ supported   ▒ partial   · no   ? unknown
  ¹ server-side only — not on-device     ² exists, but the weights are licensed non-commercial
```

**The iOS column for Hindi has no ASR and no LLM.** Apple ships Indian-language TTS voices and
nothing else on-device for Indian languages. The OS stack doc 03 chose for iOS *because* it costs
zero download covers exactly one of the six languages: Indian-accented English.

**The Android column for Hindi is entirely ▒.** A full on-device Hindi turn exists, but every
link is "listed as beta", "measured on the larger model", or "in the training mix, unscored".

### G2 — Where a Hindi turn leaves doc 03's iOS stack

```mermaid
flowchart TD
    A["User speaks Hindi"] --> B{"SpeechTranscriber has hi_IN"}
    B -- "no, not in the published list" --> C{"Apple dictation"}
    C -- "Hindi is server-only" --> D["Breaks on-device. No signal on trails"]
    C -- "bundle our own ASR" --> E["IndicConformer or Whisper fine-tune, 130 to 600 MB"]
    E --> F{"Foundation Models speaks Hindi"}
    F -- "no, not an Apple Intelligence language" --> G{"Where does the reply come from"}
    G -- "bundle Gemma 3n E2B" --> H["About 2 GB on iOS too. Zero-download advantage gone"]
    G -- "cloud escalation" --> I["Sarvam, Gemini, Cartesia. Online only"]
    H --> J["System Hindi voice, already on device"]
    I --> J
```

The iOS stack was never "OS-supplied versus bundled". For a Hindi speaker it becomes the
Android stack running on an iPhone: the same bundled ASR, the same 2 GB model, the same thermal
budget doc 03 G2 says we cannot afford to own. Only TTS survives.

### G3 — Android's two on-device ASR candidates, on Indian conversational speech

The only benchmark found that scores an on-device-class model against Indian languages on real
unscripted speech. Telephonic, code-mixed, 536 hours, 36,691 speakers; OI-WER, which forgives
valid spelling variants.

```
  OI-WER, lower is better                       1 block = 2%
                      ├────┼────┼────┼────┼────┼────┼────┼────┼────┼────┤
                      0    4    8   12   16   20   24   28   32   36   40   44%

  Hindi    IndicConf  ███                                                    6.5
           Gemma E4B  █████                                                  9.1
  Bengali  IndicConf  █████                                                  9.5
           Gemma E4B  ██████████                                            19.6
  Marathi  IndicConf  ██████                                                11.6
           Gemma E4B  ████████████                                          24.4
  Tamil    IndicConf  ████████                                              16.2
           Gemma E4B  ███████████████████                                   37.9
  Telugu   IndicConf  ██████████                                            20.0
           Gemma E4B  █████████████████████                                 41.6
```

Two things to read. **Gemma 3n is competitive in Hindi and falls apart by Telugu** — its error
rate doubles or worse against IndicConformer in every language after Hindi. And the row is
**E4B**; doc 03 G6 bundles **E2B**, which nobody has published an Indian-language number for.
Gemma's appeal in doc 03 was collapsing STT and LLM into one loaded model. That holds for Hindi
at best.

The benchmark is a JoshTalks report hosted on an ElevenLabs-branded domain. Treat it as one
vendor-adjacent source, not a settled ranking. It is used here because it is the only one that
scores Gemma on Indian speech at all.

### G4 — What each extra language costs, as added download on iOS

```
  added download on iOS, beyond the English-only app          1 block = 0.1 GB
                      ├────┼────┼────┼────┼────┼────┼────┤
                      0   0.4  0.8  1.2  1.6  2.0  2.4  2.8 GB

  English (India)     ▏                              0         OS ASR + OS LLM
  + Hindi             █████████████████████░░░░░     2.1–2.6   ASR pack + Gemma 3n E2B
  + each further one  █░░░░░                         0.13–0.6  ASR pack only (tune)

  █ low estimate  ░ high estimate
```

**The first Indian language is the expensive one, and it is expensive only on iOS.** It forces a
bundled LLM onto the platform that had none. Every language after it reuses that LLM and the
multilingual ASR; the marginal cost falls to an ASR pack, a voice (zero on iOS, system voices),
and — the cost no graph shows — authored content and native-speaker evaluation per language.

ASR pack sizes are community int8 repackagings of IndicConformer, not AI4Bharat figures. The
Gemma figure is doc 03 G1's. Both are **(tune)**.

---

## Summary

### The coverage matrix

Cell vocabulary: **yes** — the vendor lists the language as supported, and any public number is
usable. **partial** — listed as beta, measured only on a different model size, claimed in a
training mix without a per-language score, or blocked by licence. **no** — not listed, or the
public error rate is unusable. **unknown** — no primary source either way.

`en-IN` means Indian-accented English for ASR and an Indian-English voice for TTS. `Hinglish`
means Hindi-English code-mixed within one utterance, in either script.

#### ASR

| Component | Where it runs | en-IN | Hindi | Hinglish | Bengali | Marathi | Telugu | Sources |
|---|---|---|---|---|---|---|---|---|
| `SpeechTranscriber` (doc 03/07 pick) | iOS 26, OS | **yes** — `en_IN` listed | **no** — absent from the 42-locale list | unknown | no | no | no | [locale list, iOS 26 beta 3 snapshot](https://antongubarenko.substack.com/p/ios-26-speechanalyzer-guide); [Apple — `supportedLocales` is the authority](https://developer.apple.com/documentation/speech/speechtranscriber) |
| `DictationTranscriber` / Apple dictation | iOS, OS | **yes** — on-device dictation lists English (India) | **partial** — Dictation lists Hindi; *on-device* dictation does not | unknown | no | no | no | [Apple feature availability — Dictation, On-device Dictation](https://www.apple.com/ios/feature-availability/) |
| ML Kit GenAI Speech Recognition | Android API 31+ (basic), Pixel 10+ / Nano chipsets (advanced) | unknown — only `en-US` listed | **partial** — `hi-IN (beta)` in both modes | unknown | unknown — not listed | unknown — not listed | unknown — not listed | [ML Kit GenAI Speech Recognition](https://developers.google.com/ml-kit/genai/speech-recognition/android) |
| Gemma 3n audio (doc 03 Android candidate) | Android, bundled | unknown | **partial** — 9.1 OI-WER, E4B only | partial — same code-mixed corpus | partial — 19.6 | partial — 24.4 | **no** — 41.6 | [Voice of India benchmark](https://elevenlabsreport.ai.joshtalks.com/); [Gemma 3n guide — 35 multimodal languages, none named Indian](https://developers.googleblog.com/en/introducing-gemma-3n-developer-guide/) |
| Whisper via whisper.cpp, small or below (doc 03 Android candidate) | Android, bundled | unknown — Svarah reports Whisper best of open models, figure not retrieved | **no** — FLEURS-hi WER 67–90 (small), 149–160 (base) | unknown | no — 100.6 paper-reported | no — 63.2 | no — 82.8 | [Collabora — Whisper Hindi baselines](https://www.collabora.com/news-and-blog/news-and-events/breaking-language-barriers-fine-tuning-whisper-for-hindi.html); [Whisper's reported FLEURS WER per language](https://thennal10.github.io/blog/2022/whisper); [Svarah](https://arxiv.org/pdf/2305.15760) |
| IndicWhisper (Whisper fine-tune, Vistaar) | bundled | unknown | **yes** — 13.6 avg WER over 7 sets | unknown | partial — 20.1 | partial — 18.2 | partial — 28.8 | [AI4Bharat Vistaar](https://github.com/AI4Bharat/vistaar) |
| IndicConformer 600M multilingual | bundled, MIT | no — English is not one of its 22 languages | **yes** — 6.5 OI-WER | partial — same code-mixed corpus | **yes** — 9.5 | **yes** — 11.6 | partial — 20.0 | [model card](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual); [Voice of India benchmark](https://elevenlabsreport.ai.joshtalks.com/) |
| Sarvam Edge ASR, 74M, ~294 MB | on-device, **no public SDK** | unknown | unknown — claimed | unknown | unknown — claimed | unknown | unknown | [Sarvam Edge announcement](https://www.sarvam.ai/blogs/sarvam-edge/); [no SDK yet](https://www.analyticsvidhya.com/blog/2026/03/sarvam-edge/) |
| *Cloud, escalation only:* Sarvam Saaras v3 | server | unknown | yes — 3.8 | partial | yes — 5.2 | yes — 6.5 | yes — 13.5 | [Voice of India benchmark](https://elevenlabsreport.ai.joshtalks.com/) |

#### LLM

| Component | Where it runs | en-IN | Hindi | Hinglish | Bengali | Marathi | Telugu | Sources |
|---|---|---|---|---|---|---|---|---|
| Apple Foundation Models 3B (doc 03 iOS pick) | iOS 26+, OS | **yes** — Apple Intelligence lists English (India) | **no** | unknown — romanized input untested | no | no | no | [Apple Intelligence languages](https://support.apple.com/en-us/121115); [feature availability](https://www.apple.com/ios/feature-availability/); [Apple: FM supports the Apple Intelligence language set](https://developer.apple.com/forums/thread/792076) |
| Gemini Nano via AICore / ML Kit Prompt API (doc 03 Android pick) | Android, OS | **yes** — English validated | unknown — not in the validated list | unknown | unknown | unknown | unknown | [Prompt API get started — validated: English, Korean](https://developers.google.com/ml-kit/genai/prompt/android/get-started) |
| Gemma 3n E2B text (doc 03 fallback) | bundled | **yes** | partial — in the 140-language training mix, no Hindi score | unknown | partial | partial | partial | [Gemma 3n model card](https://huggingface.co/google/gemma-3n-E2B-it); [Gemma 3n overview](https://ai.google.dev/gemma/docs/gemma-3n) |
| Voxora (doc 03/04 voice loop) | unknown | unknown | unknown | unknown | unknown | unknown | unknown | Not documented — [04](04-venue-sessions-and-identity.md) §Voxora |

#### TTS

| Component | Where it runs | en-IN | Hindi | Hinglish | Bengali | Marathi | Telugu | Sources |
|---|---|---|---|---|---|---|---|---|
| `AVSpeechSynthesizer` system voices | iOS, OS | **yes** | **yes** | unknown | **yes** | **yes** | **yes** | [Apple feature availability — Spoken Content / VoiceOver voices](https://www.apple.com/ios/feature-availability/) |
| ML Kit GenAI Text to Speech | Android, Pixel 8+ and Galaxy S25+ only | no — `en-GB`, `en-US` only | **yes** — `hi-IN` | unknown | no | no | no | [ML Kit GenAI TTS](https://developers.google.com/ml-kit/genai/text-to-speech/android) |
| Android platform `TextToSpeech` (Google engine) | Android, OS | unknown | unknown | unknown | unknown | unknown | unknown | No primary voice list found; device-dependent. Check on the floor device |
| Piper (doc 03 pick) | bundled, ~63–77 MB per voice | no — `en_GB`, `en_US` only | **partial** — 3 voices; two are CC BY-NC-SA, the third uses IIT Madras's IndicTTS licence | no | partial — `bn_BD` voice, card also claims `bn_IN` | **yes** — CC BY-SA 4.0 | **yes** — two CC-BY-4.0 voices | [piper-voices `voices.json` and model cards](https://huggingface.co/rhasspy/piper-voices); [IndicTTS licence](https://www.iitm.ac.in/donlab/indictts/downloads/license.pdf) |
| Kokoro-82M (doc 03 candidate) | bundled | no — American and British English only | partial — 4 voices, all graded **C** | unknown | no | no | no | [Kokoro VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) |
| Voxtral TTS (doc 03/04 candidate) | bundled, 4B | partial — English, no Indian accent claimed | partial — listed, but weights are **CC BY-NC 4.0** | unknown | no | no | no | [Mistral — Voxtral TTS](https://mistral.ai/news/voxtral-tts) |
| Sarvam Edge TTS, 24M, ~60 MB | on-device, **no public SDK** | unknown | unknown — 10 Indian languages claimed, unnamed | unknown | unknown | unknown | unknown | [Sarvam Edge announcement](https://www.sarvam.ai/blogs/sarvam-edge/) |
| *Cloud:* Cartesia Sonic 3.6 (doc 03 online pick) | server | unknown — `en-IN` not listed | **yes** | **yes** — Latin-script Hindi supported | **yes** | **yes** | **yes** | [Cartesia — current TTS model](https://docs.cartesia.ai/build-with-cartesia/tts-models/latest) |
| *Cloud:* Bhashini | server, government | unknown | unknown — 22 languages claimed by secondary sources | unknown | unknown | unknown | unknown | [Bhashini](https://bhashini.gov.in/) — not verified here |

Tamil (fifth by first-language speakers, 69M) is not a column but appears in G3: IndicConformer
16.2, Gemma E4B 37.9 OI-WER. Apple and Cartesia list Tamil voices; Piper has none.

### What it means for doc 03's picks

| Doc 03 pick | Holds for English (India)? | Holds for Hindi? | What would replace it for Hindi |
|---|---|---|---|
| STT iOS — `SpeechTranscriber` | **Yes** | **No.** `hi_IN` is not a published locale | A bundled ASR — IndicConformer or an IndicWhisper-class model — on iOS too |
| STT Android — "Gemma 3n audio, else whisper.cpp" | Unknown — no en-IN figure for either | Gemma: plausibly, E4B only. **Whisper small: no** | IndicConformer (multilingual or per-language pack), or ML Kit GenAI speech `hi-IN` beta where the device has it |
| LLM iOS — Foundation Models 3B | **Yes** | **No** | Bundled Gemma 3n E2B (~2 GB), or cloud escalation |
| LLM Android — Gemini Nano | Yes | **Unknown** — not validated | Gemma 3n E2B (claimed, unscored), or cloud |
| TTS — Piper | No Indian-English voice | **Commercially blocked** without an IIT Madras agreement | iOS system voice; ML Kit GenAI TTS on Pixel 8+/S25+; Cartesia online |
| TTS — Kokoro | No Indian-English voice | Grade C | As above |
| TTS — Voxtral | No Indian accent | **Non-commercial weights** | As above |
| TTS — Cartesia online | Probably | **Yes**, including Hinglish | — |

The pattern: **every OS-supplied component doc 03 preferred is English-only for India, except the
iOS system voices.** Doc 03's core move — "prefer what the OS supplies: zero download, the
platform owns the thermals" — survives for an English-speaking user and fails for a Hindi one.

### What it means for Voxora's six properties

Each of [04](04-venue-sessions-and-identity.md) §Voxora's six questions gains a language
dimension, and one question is missing.

| # | Doc 04 question | The language version of it |
|---|---|---|
| 1 | On-device or server? | On-device **in which languages?** A Voxora that is on-device in English and server-side in Hindi is the likely shape if it uses doc 03's OS components |
| 2 | Which parts does it own? | If it owns STT and TTS, its language list *is* the product's language list. If it delegates, the matrix above is its ceiling |
| 3 | Time to first speech, mid-range Android | Measured **per language**. Hindi in Devanagari plausibly costs more LLM tokens per word than English in an English-centric tokenizer — unmeasured, **(tune)** |
| 4 | Barge-in over Bluetooth? | Unchanged |
| 5 | Context length it degrades at | Per language, for the same token reason as #3 |
| 6 | Library or service? | Unchanged |
| **7 — new** | **Which languages does it understand and speak, and does it handle code-mixed input?** | Not asked anywhere in docs 01–09. It decides whether the matrix above is our problem or Voxora's |

### A recommended v1 language set — for Anton to decide

| Option | What v1 speaks | What it costs | What it buys |
|---|---|---|---|
| **A — recommended** | **English (India) only**, on-device, both platforms | Nothing. Doc 03's picks hold as written | A field test in phase 3 that measures the product, not a language stack. Every M0 gate stays as specified |
| B | English on-device + **Hindi when online** | Cloud escalation (Sarvam ASR, Cartesia TTS, a cloud LLM) becomes the main path for Hindi speakers, not the escalation path. Hindi speakers lose the trail-with-no-signal argument doc 03 rests on | Hindi demand can be observed in phase 3 without bundling anything |
| C | English + **Hindi, both on-device** | iOS gains a bundled ASR and a ~2 GB LLM — G2, G4. Android swaps Whisper for IndicConformer or accepts Gemma's unmeasured E2B number. Piper is out for Hindi | The product works for the largest language group, offline |

The recommendation is **A, with the architecture kept language-parametric**: a locale field on the
agent bundle in [05](05-data-model-and-contracts.md), ASR locale allocation at doc 07's `p ≥ 0.35`
preheat taking a locale argument rather than assuming one, and no template text hard-coded in
English. That keeps option C a build, not a redesign.

The argument for A is not that Hindi matters less. It is that **v1's job is to prove an anchored
voice works at all** (doc 09 G1), and C stacks an unmeasured language stack on top of five
unmeasured M0 gates. The argument against A is equally real: if phase 3's venue is one where most
visitors would rather speak Hindi, A field-tests the wrong product. **That depends on the venue,
which only Anton knows.**

### The cost of each extra language

| Cost | First Indian language (Hindi) | Each one after it |
|---|---|---|
| ASR, Android | IndicConformer: ~600 MB multilingual or ~131 MB per-language int8 (community figures, **(tune)**). Gemma 3n: 0 MB extra if E2B's Hindi is good enough | 0 MB if the multilingual model is already bundled; else ~131 MB |
| ASR, iOS | Same bundle as Android — there is no OS path | Same as Android |
| LLM, iOS | **~2 GB Gemma 3n E2B**, once — or cloud | 0 MB, reused — quality per language unscored |
| LLM, Android | 0 MB if Gemini Nano turns out to handle it; else the Gemma bundle doc 03 already plans as fallback | 0 MB |
| TTS | iOS: 0 MB, system voice. Android: ML Kit GenAI TTS on Pixel 8+/S25+ only; elsewhere unknown | iOS: 0 MB. Android: Piper ~63–77 MB where a commercial-licensed voice exists — Marathi and Telugu yes, Hindi no, Tamil none |
| Content | Every venue agent bundle authored or translated, every templated turn (doc 03 G5) rewritten | Same, per language |
| Evaluation | A native-speaker test set and an over-the-earbud WER run, per platform | Same, per language |
| Script policy | Decide Devanagari vs romanized end to end — §Hinglish is a pipeline problem | Each script decided again |

---

## Detail

### What "supported" can and cannot mean here

Every cell is a published claim: a vendor's language list, a model card, or a benchmark run by
someone else on someone else's audio. None of them is FlowGen's audio path. Doc 04 G3 and doc 07
already record that a headset microphone degrades recognition against the phone's built-in one;
a Hindi WER of 6.5 on telephonic speech says nothing direct about Hindi over a classic-Bluetooth
earbud in wind. The matrix answers "is it worth testing", not "does it work".

The numbers also do not compare cleanly across rows. Whisper's Hindi figures swing by tens of
points depending on text normaliser alone — Collabora reports small at 67.4 under Whisper's
normaliser and 89.7 under an Indic one, on the same audio — and a 2022 analysis argued Whisper's
own paper understates Indic WER for the same reason. OI-WER in G3 forgives spelling variants that
plain WER penalises. Within one source the ordering is meaningful; across sources it is not.

### iOS: Apple ships Indian-language voices and nothing else

Apple's own feature-availability page is the clearest single source in this document. For India:

- **Dictation** lists English (India) and Hindi. **On-device dictation** lists English (India)
  only. So Hindi dictation exists and goes to a server — which is doc 03's premise broken for
  exactly the population most likely to need it.
- **Apple Intelligence**, and therefore Foundation Models (Apple's engineer on the developer
  forum: the framework supports the Apple Intelligence language set), lists English (India) and
  no Indian language. Apple's support page lists sixteen languages, none Indian. Nothing found
  says iOS 27 changed that; secondary coverage after WWDC 2026 reports it did not.
- **Spoken Content / VoiceOver voices** list English (India), Hindi, Bengali, Marathi, Telugu,
  Tamil, Gujarati, Kannada, Malayalam, Punjabi and more. This is the one place Apple covers India.

`SpeechTranscriber.supportedLocales` is documented but not enumerated by Apple. The only printed
list found is a third-party snapshot from the iOS 26 beta period: 42 locales, `en_IN` present, no
Indian language. It may have grown since. **This is the cheapest open question in the document —
one line of Swift on a current device.**

A second, quieter constraint: a developer-forum report says Foundation Models goes unavailable
when the user's language is unsupported, and the reply clarifies that availability follows the
**Siri language**, not the system language. An iPhone user in India with Siri set to English
(India) gets the model. What happens when an app asks it to answer in Hindi is the
`unsupportedLanguageOrLocale` generation error.

### Android: the OS now supplies ASR, which doc 07 says it does not

Doc 03 and doc 07 both state that Android has "no OS-supplied equivalent" to `SpeechTranscriber`.
That is no longer accurate. ML Kit's GenAI Speech Recognition API runs on-device in two modes:
**basic**, on any device at API 31+, using the traditional on-device recogniser; and **advanced**,
using Gemini Nano, on Pixel 10/11 and listed Snapdragon, Dimensity and Exynos chipsets. Both list
`hi-IN` as beta. Neither lists `en-IN`, Bengali, Marathi or Telugu, though the page says
"additional locales are available".

It changes the Android ASR question from "which model do we bundle" to "is the OS recogniser good
enough on the floor device, in the languages we pick" — the same question iOS answered. It does
not answer it: beta, unlisted English variant, and no published accuracy.

For a bundled model, the evidence ranks the candidates clearly:

- **Whisper at whisper.cpp sizes is not a Hindi option.** Small is 67–90% WER on FLEURS Hindi
  before fine-tuning; base and tiny exceed 100%. Fine-tunes fix this — IndicWhisper averages 13.6
  on Hindi — but then it is a different model with its own size.
- **Gemma 3n is a Hindi option and not much more.** G3. Google's own guide names its strongest
  speech-translation pairs as English with Spanish, French, Italian and Portuguese; no Indian
  language is mentioned anywhere in its audio documentation. A forum report describes it writing
  Punjabi speech in Devanagari — the script-confusion failure that also afflicts Whisper.
- **IndicConformer is the strongest open on-device-class ASR for Indian languages found.** MIT
  licence, 22 languages, best on-device-class row in G3 for every language. It does **not**
  speak English, so it cannot be the only recogniser: an English + Hindi app runs two.

### Gemini Nano: validated in English and Korean

The ML Kit Prompt API's getting-started page lists exactly two validated languages: English and
Korean. That is not a statement that Hindi fails — it is a statement that Google has not checked.
Combined with doc 03's still-open Android device floor, Gemini Nano is the least-evidenced cell in
the LLM table.

### TTS: two licences that doc 03 and doc 04 missed

**Piper's Hindi voices cannot ship commercially as published.** Of three `hi_IN` voices,
`pratham` and `priyamvada` are trained on data licensed CC BY-NC-SA 4.0; `rohan` is trained on IIT
Madras's IndicTTS database, whose licence is a separate agreement and whose commercial terms a
secondary source describes as an MoU. Marathi (CC BY-SA 4.0) and the two Telugu voices built on
AI4Bharat's IndicVoices-R (CC-BY-4.0) are clean. There is no Tamil and no Indian-English voice.

**Voxtral TTS's open weights are CC BY-NC 4.0**, per Mistral's own announcement. Doc 04 §Voxora
records it as "Apache 2.0". It lists Hindi — the only bundled open TTS here to claim Hindi at
"state of the art" — but commercial use goes through Mistral's API or a licence. At 4B
parameters it was also never phone-sized in the way Piper and Kokoro are.

**The OS voices are the surprise.** iOS's system voices cover every column in the matrix at zero
added download. ML Kit GenAI TTS covers Hindi on Pixel 8+ and Galaxy S25+. Neither was on doc
03's TTS shortlist, which compared Piper, Kokoro and Voxtral on latency. Their latency and
naturalness are **unmeasured**, and doc 03 G4 says TTS latency is the largest risk in the project,
so this is a candidate for the M0 TTS bake-off, not a pick.

### Hinglish is a pipeline problem, not a model feature

Code-mixed Hindi-English is how a large share of urban Indian speakers talk, and it is the column
with the most `unknown` cells. That is not only a research gap. A Hinglish turn has to agree on a
**script** across three components that were never chosen together:

```mermaid
flowchart LR
    A["Speech: 'north gate kahan hai'"] --> B{"ASR emits"}
    B -- "Devanagari" --> C["LLM must read mixed script"]
    B -- "Latin" --> D["LLM must read romanized Hindi"]
    B -- "translates to English" --> E["Whisper's documented failure mode"]
    C --> F{"TTS must read the reply"}
    D --> F
    F -- "en-IN voice" --> G["Mangles Hindi words"]
    F -- "Hindi voice" --> H["Mangles English words, if Latin script"]
```

Cartesia is the only component with a published claim for this — Latin-script Hindi input. On
device, nothing has one. Published Hinglish error rates sit around 27–35% for fine-tuned research
systems (an ICNLSP 2025 system at 26.9 S-WER; the MUCS 2021 baseline above 35%), which is a
signal of difficulty, not a FlowGen number. The script decision has to be made once, for the
whole turn, before any of the three components can be chosen for it.

### Cloud escalation becomes the language bridge, if v1 allows it

Doc 03 G5 routes to the cloud only when a turn is unanswerable on-device and the network is up.
Option B in §Summary would make the cloud the *main* path for Hindi speakers. The cloud side is
much stronger in Indian languages: Sarvam's Saaras v3 posts 3.8 OI-WER in Hindi and Cartesia
covers every column. That is the trade, stated plainly: **Indian-language quality lives in the
cloud today, and doc 03 chose the device.** Sarvam Edge (74M ASR, 24M TTS, on-device) would close
that gap, but as of this research it has no public SDK.

---

## Open questions

| Question | Why it is still open | Who decides |
| --- | --- | --- |
| **Which languages does v1 speak?** | §Summary recommends English (India) only with a language-parametric architecture. Depends on who walks into the phase 3 venue | **Anton** |
| **Does Voxora understand and speak Hindi, and code-mixed input?** | Proposed as Voxora property 7. If Voxora owns STT and TTS, its answer replaces half this matrix | **Anton** |
| Is "Hindi only when online" acceptable, or must every v1 language work offline? | Option B breaks doc 03's trail-without-signal argument for Hindi speakers only | **Anton** |
| Does `SpeechTranscriber.supportedLocales` include `hi_IN` on current iOS? | The only list found is an iOS 26 beta snapshot | **Device test.** One line of Swift, ten minutes |
| What does ML Kit GenAI Speech Recognition (basic, `hi-IN` beta and `en-US` on Indian English) score over the earbud mic? | It would make Android's ASR OS-supplied after all. Beta, no published accuracy | **Device test** on the Android floor device, once FG-13 sets it |
| Is Gemma 3n **E2B** usable for Hindi ASR? | The only Indian-language number is for E4B. Doc 03 bundles E2B | **Device test**, 20 Hindi clips |
| Hinglish script policy: Devanagari, Latin, or both, end to end? | No on-device component has a published Hinglish claim. §Hinglish is a pipeline problem | **Anton**, after the v1 language set |
| Are the iOS and Android system voices fast and natural enough to beat Piper in the M0 TTS bake-off? | They are the only zero-download Indic TTS found. Doc 03 G4 never measured them | **Device test**, same session as the TTS first-audio gate |
| **Contradiction: doc 04 §Voxora says Voxtral TTS is Apache 2.0.** Mistral's announcement says the open weights are CC BY-NC 4.0 | Not edited here. Doc 04 and doc 03's TTS row should be amended | Whoever next amends doc 04 — raise a `DOC` ticket |
| **Contradiction: doc 03 §Stack and doc 07 §Speech recognition say Android has no OS-supplied ASR.** ML Kit GenAI Speech Recognition is on-device and OS-supplied | Not edited here. Quality is unproven, but the premise is wrong | Same — `DOC` ticket against 03 and 07 |
| **Contradiction: doc 03's "Gemma 3n audio vs Whisper" row is marked closed on iOS.** It is closed for English only | `SpeechTranscriber` has no Indian language. Closure assumed a language | Same — `DOC` ticket against 03 |
| Piper's Hindi voices: is an IIT Madras IndicTTS commercial agreement obtainable, and at what terms? | Only route to a bundled open Hindi Piper voice | **Anton**, if option C is chosen |
| Should a language gate join M0? | Doc 09's gate ledger has no language row. The `hi_IN` check and the E2B clip test are each under an hour | **Anton** — doc 09 is the plan of record |

---

## Sources

**Apple**
- [Apple Intelligence — supported languages](https://support.apple.com/en-us/121115)
- [iOS feature availability — Dictation, on-device dictation, Apple Intelligence, Siri, Spoken Content voices](https://www.apple.com/ios/feature-availability/)
- [`SpeechTranscriber` — documentation, `supportedLocales`, fallback to `DictationTranscriber`](https://developer.apple.com/documentation/speech/speechtranscriber)
- [iOS 26 SpeechAnalyzer guide — printed `supportedLocales`, beta snapshot](https://antongubarenko.substack.com/p/ios-26-speechanalyzer-guide)
- [Developer forums — Foundation Models supports the Apple Intelligence languages; `unsupportedLanguageOrLocale`](https://developer.apple.com/forums/thread/792076)
- [Developer forums — Foundation Models availability follows the Siri language](https://developer.apple.com/forums/thread/805378)
- [Apple Intelligence in India after WWDC 2026 — secondary](https://ecorpit.com/apple-intelligence-india-ios-27-day-one-features-2026/)

**Google**
- [ML Kit GenAI Speech Recognition — locales, basic and advanced modes](https://developers.google.com/ml-kit/genai/speech-recognition/android)
- [ML Kit GenAI Text to Speech — locales and devices](https://developers.google.com/ml-kit/genai/text-to-speech/android)
- [ML Kit Prompt API — validated languages](https://developers.google.com/ml-kit/genai/prompt/android/get-started)
- [Gemini Nano and AICore](https://developer.android.com/ai/gemini-nano)
- [Gemma 3n developer guide — 140 text languages, 35 multimodal, strongest AST pairs](https://developers.googleblog.com/en/introducing-gemma-3n-developer-guide/)
- [Gemma 3n E2B model card](https://huggingface.co/google/gemma-3n-E2B-it)
- [Gemma 3n overview](https://ai.google.dev/gemma/docs/gemma-3n)
- [Gemma 3n writing Punjabi in Devanagari — forum report](https://discuss.google.dev/t/mixed-language-transcription-issue-in-gemma-3n-e4b-it-asr/283350)

**ASR benchmarks and Indian-language models**
- [Voice of India benchmark — JoshTalks, August 2026](https://elevenlabsreport.ai.joshtalks.com/)
- [AI4Bharat Vistaar and IndicWhisper](https://github.com/AI4Bharat/vistaar)
- [IndicWhisper paper — Interspeech 2023](https://www.isca-archive.org/interspeech_2023/bhogale23_interspeech.pdf)
- [IndicConformer 600M multilingual](https://huggingface.co/ai4bharat/indic-conformer-600m-multilingual)
- [IndicConformer per-language int8 ONNX packs — community sizes](https://huggingface.co/nmukthap/vertexvoice-indic)
- [Collabora — Whisper Hindi baselines and normaliser effect](https://www.collabora.com/news-and-blog/news-and-events/breaking-language-barriers-fine-tuning-whisper-for-hindi.html)
- [Whisper's evaluated metrics are wrong for several Indic languages](https://thennal10.github.io/blog/2022/whisper)
- [Svarah — English ASR on Indian accents](https://arxiv.org/pdf/2305.15760)
- [CLEAR — Hindi-English code-switched ASR, ICNLSP 2025](https://aclanthology.org/2025.icnlsp-1.33.pdf)
- [Sarvam Edge — on-device ASR, TTS, translation](https://www.sarvam.ai/blogs/sarvam-edge/)
- [Sarvam Edge — no public on-device SDK yet](https://www.analyticsvidhya.com/blog/2026/03/sarvam-edge/)

**TTS**
- [Piper voices — `voices.json` and per-voice model cards](https://huggingface.co/rhasspy/piper-voices)
- [IIT Madras IndicTTS licence](https://www.iitm.ac.in/donlab/indictts/downloads/license.pdf)
- [Indic TTS access for businesses — via MoU, secondary](https://voice.cis-india.org/indic-tts.html)
- [Kokoro-82M VOICES.md — Hindi grades](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)
- [Mistral — Voxtral TTS: nine languages, 4B, CC BY-NC 4.0](https://mistral.ai/news/voxtral-tts)
- [Cartesia — current Sonic model languages, Latin-script Hindi](https://docs.cartesia.ai/build-with-cartesia/tts-models/latest)
- [Bhashini](https://bhashini.gov.in/)

**Speakers**
- [Languages by number of native speakers in India — Census 2011](https://en.wikipedia.org/wiki/List_of_languages_by_number_of_native_speakers_in_India)
