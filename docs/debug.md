<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/debug.svg" width="900" alt="Debug Layers" />
</p>

> **At a glance**
>
> **This page:** Every overlay and readout used to check that the simulations do what the rules say.
>
> **The key idea:** Press the backtick key to open Debug. It has 11 layers, from city fields and stage counts to frame rate and level-of-detail tracing.
>
> **Read next:** [Learning journey](journey.md)

# Debug layers

*A town built from rules should be able to explain itself. These are the tools I used to ask it why.*

---

## How to open it

Press the backtick key (`` ` ``) to toggle the Debug panel. When it is off, it costs nothing. Every layer below exists to prove the simulation is doing what the rules say.

## First: is the ground plan right?

| Layer | What it shows | What I checked with it |
| :-- | :-- | :-- |
| **City-field overlay** | Recolours plots by centrality, road access, flatness or district noise, with no rebuild. | Land-use quotas follow the fields, and fields stay inside 0 to 1 (the panel reads `inRange yes / NO`). |
| **District readout** | Spacing factor and angle offset under the cursor (e.g. `×1.10 · Δ+3.0°`). | Street variation is seeded and bounded. |
| **Plot cutter** | Active cutter, plots, buildings, corners, failed plots. | Every plot gets a building or is reported as failed. |

## Second: why is this building like this?

| Layer | What it shows | What I checked with it |
| :-- | :-- | :-- |
| **Hover plot** | Plot id, land use, stage and the rule that put it there. | Tracing a surprising building back to its rule. |
| **Process log** | Stage flips, graph build, block repair, Lab apply and Jump In events, tagged `[graph]`, `[variation]`, `[district]`, `[block]`. | Reading what the generator did, in order, for any seed. |
| **Building Lab** | One archetype at a time, with Architecture and Materiality pages and a wear strip (0 to 3). | Judging wear on a single building. |

## Third: does the clock behave?

| Layer | What it shows | What I checked with it |
| :-- | :-- | :-- |
| **Timeline counts** | Lots per stage (New, Settled, Abandoned, Reclaimed) at the current time. | Stages only move forward, and the caps hold at 20 s and 38 s. |

## Fourth: is it fast and stable?

| Layer | What it shows | What I checked with it |
| :-- | :-- | :-- |
| **Perf probe** | FPS, draw calls, triangles, geometries, textures. | The budgets: at least 60 fps and under 250 draw calls. |
| **LOD trace** (`?lodtrace=1`) | Per-cell band assignment, double-drawn and dropped cells. | No cell is drawn twice or skipped when bands change. |

## Fifth: why can't I walk?

| Layer | What it shows | What I checked with it |
| :-- | :-- | :-- |
| **Jump In debug line** | Keys held, position, whether the cell is walkable, wanted versus achieved move. | Finding why walking failed: the slope gate was rejecting every step on roads. |

## Repeatable runs

The URL flags `?clean=1`, `?demo=1`, `?autostart=1` and `?lodtrace=1` start the app in a known state, so a screenshot or a test can be reproduced exactly.

**Next:** the story of how I got here is in the [learning journey](journey.md).
