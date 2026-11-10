# FlowGen — Design Documentation

## Motive

FlowGen places **AI voice agents at fixed real-world coordinates**. An agent has no body and
no screen presence. A user walks within range, the agent activates, and they talk. Walk away
and it releases.

This folder exists to settle the questions that are expensive to get wrong *after* writing
code: what business model survives the cost structure, which platform the device APIs
actually permit, what Indian law allows us to remember, and how attachment works when the
only position signal is a noisy phone GPS.

Every document here follows the same shape: **motive → supporting graphs → summary table →
detail → sources.**

## Document map

```mermaid
flowchart TD
    A["01 - Viability constraints"] --> B["Decides: payer, platform, memory model"]
    B --> C["02 - Bubble attachment spec"]
    C --> D["Decides: when an agent activates"]
    A -.-> E["Open: native shell vs web"]
    C -.-> E
```

## Documents

| # | Document | Decision it serves | Status |
| --- | --- | --- | --- |
| 01 | [Viability constraints](01-viability-constraints.md) | Who pays, native vs web, what we may remember | Researched, 2 open questions |
| 02 | [Bubble attachment spec](02-bubble-attachment-spec.md) | When an agent attaches, holds, and releases | Design, unimplemented, untested |

## Scope as of 2026-11-10

| Dimension | Decision |
| --- | --- |
| Deployment context | Sparse outdoor placement + consumer open world |
| Placement authority | Anyone may place an agent anywhere |
| Access | Open — anyone may talk to any agent |
| Positioning | Phone GPS only. No beacons, no UWB, no vision |
| Memory | Private per user, per visit, ephemeral |
| Explicitly out of scope for v1 | Indoor galleries, dense designed layouts, cross-visit memory |

## Health warning

No number in these documents has been measured on real hardware yet. Values marked
**(tune)** are starting hypotheses derived from published figures, not results. Document 02
§8 lists the falsification tests, in the order that kills the project fastest.
