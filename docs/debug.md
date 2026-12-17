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

Every overlay and readout used to keep track of the simulations.

---

Backtick (`` ` ``) toggles the Debug panel. When it is off, it costs nothing. All of these exist to prove the simulations are doing what the rules say.

| Layer | Where | What it shows | What I used it to check |
| :-- | :-- | :-- | :-- |
| **City-field overlay** | Debug panel, `params.ts` | Recolours plots by one of centrality, road access, flatness or district noise (Stage A fields). No building rebuild. | That land-use quotas follow the fields, and that fields stay inside 0–1 (the panel shows `inRange yes / NO`). |
| **District readout** | Debug panel | Spacing factor and angle offset of the district under the cursor (e.g. `×1.10 · Δ+3.0°`). | That street variation is seeded and bounded. |
| **Hover plot** | Debug panel | Plot id, land use, stage and the rule that put it there. | Tracing a surprising building back to its rule. |
| **Plot cutter** | Debug panel | Active cutter, plots, buildings, corners, failed plots. | That every plot gets a building or is reported as failed. |
| **Timeline counts** | Debug panel, `onStageCensus` | Lots per stage (New / Settled / Abandoned / Reclaimed) at the current time. | That stages move forward only, and caps hold at 20 s and 38 s. |
| **Perf probe** | `DebugPerfProbe.tsx` | FPS, draw calls, triangles, geometries and textures, max attributes. | The budgets: at least 60 fps, under 250 draw calls. |
| **LOD trace** | `?lodtrace=1`, `lodTrace.ts` | Per-cell band assignment, double-drawn cells and dropped cells. | That no cell is drawn twice or skipped when bands change. |
| **Process log** | Right-hand panel | Stage flips, graph build stats, block repair, Lab apply, Jump In events, with `[graph]`, `[variation]`, `[district]`, `[block]` tags. | Reading what the generator did, in order, for any seed. |
| **Jump In debug line** | Debug panel, `window.__jumpDebug` | Keys held, position, whether the cell is walkable, wanted versus achieved move. | Finding why walking failed (the slope gate was rejecting every step on roads). |
| **Building Lab** | Lab tab | One archetype at a time with Architecture and Materiality pages and a wear strip (0–3). | Judging wear stages on a single building. |
| **URL flags** | query string | `?clean=1`, `?demo=1`, `?autostart=1`, `?lodtrace=1`. | Reproducible captures and tests. |
