<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/generation.svg" width="900" alt="Generation" />
</p>

> **At a glance**
>
> **This page:** How the town is built from rules, step by step, with the key parameters and what each one changes.
>
> **The key idea:** Terrain, roads, plots, city fields, land use and building types are each derived from the layer below, and every step is deterministic.
>
> **Read next:** [How decay works](decay.md)

# How the city is generated

*A town is built the way it would grow: ground first, then streets, then lots, then buildings. Each step is made from the one before it.*

---

<div align="center">
<img src="images/stagec-topdown-seed99.png" width="46%" alt="Top-down morphology, seed 99" />
<img src="images/stageb2-landuse-seed42.png" width="46%" alt="Land-use colouring, seed 42" />
<br /><sub>Left: plots and roads from above. Right: land use per plot (seed 42).</sub>
</div>

The method follows Chaim Gingold's idea that a city is a **stack of layers**, each one derived from the layer below.

```mermaid
flowchart LR
  A[Noise terrain 520x520] --> B[Road lattice + district variation]
  B --> C[Block repair + street cleanup]
  C --> D[Plots from closed loops]
  D --> E[City fields 0 to 1]
  E --> F[Land use: rules + quotas]
  F --> G[Typology grammar: archetype key]
  G --> H[Building instances + LOD kits]
```

## Chapter 1: the ground

The town starts as land. Layered noise makes a heightfield 520 units across, shaped by an erosion pass from Class 03. The slope is measured on a blurred copy, so small ripples do not block roads. *(`terrainParams.ts`, `noiseGround.tsx`)*

## Chapter 2: the streets

An oversized grid of roads is laid across the land and clipped to the square, so a tilted grid still fills the corners. Roads come in three tiers: main, collector and local. *(`roadGraph.ts`)*

| Parameter | Value | What it does |
| :-- | :-: | :-- |
| `spacing` | 24 | Block size. Smaller means more, smaller blocks. |
| `angleDeg` | 12 | Tilts the whole grid. |
| `warp` | 0.08 | Bends nodes so streets stop reading as a perfect grid. |
| `breaks` | 0.15 | Removes a limited number of edges, merging blocks. |
| `centerDensity` | 0.30 | Makes blocks smaller toward the centre. |
| `seed` | 42 | A different, equally deterministic town. |

Then districts are added. Each district gets a seeded offset to spacing and angle, shown in the log as, for example, `×1.1 · Δ+3°`. *(`streetVariation.ts`)*

## Chapter 3: blocks and lots

Streets enclose blocks. The generator walks every closed loop of the street graph, leaves out the outer edge of the map, merges slivers, splits oversize blocks, and caps how many broken edges can merge. A minimum buildable spacing removes streets too tight to hold a lot. *(`blockRepair.ts`, `streetCleanup.ts`)*

Each block is then inset from the curb and cut into **plots**. *(`plots.ts`, `plotVariation.ts`)*

<div align="center">
<img src="images/city-before-spacing.png" width="46%" alt="Before the spacing fix" />
<img src="images/city-after-spacing.png" width="46%" alt="After the spacing fix" />
<br /><sub>Before and after the minimum-spacing rule.</sub>
</div>

## Chapter 4: what each lot is like

Every plot gets four numbers between 0 and 1, its **city fields**. *(`cityFields.ts`)*

| Field | Meaning | Parameters |
| :-- | :-- | :-- |
| Centrality | How close to the middle | `centerStrength 0.55` |
| Road access | How close to a road | `mainNear 16` · `collectorNear 18` · `localNear 12` |
| Flatness | How level the ground is | |
| District noise | A slow, seeded wobble | `districtSize 0.5` |

## Chapter 5: what each lot becomes

Land use is scored from the fields and then held to **quotas**, so the mix of the town is controlled and repeatable. *(`landUse.ts`)*

| Use | Target share | Rule |
| :-- | :-: | :-- |
| Park | 7 % | Open plots |
| Farm | 7 % | Flat outer rim (`outerRim 0.72`) |
| Industry | 12 % | Flat, near a main road, outside the core (`outsideCoreRim 0.42`) |
| Commerce | 10 % | Main road, junction and core (`coreRim 0.48`) |
| Yard | 1.5 % | Main-spine corridor |
| Civic | 2.5 % | Near collectors, spaced apart |
| Housing | remainder | Everything else |

Each use also has a weight (default 1, clamped 0.05 to 3) that scales its quota, so the mix can be pushed without changing the rules.

## Chapter 6: the buildings

Each lot gets a recipe: form, roof and props. The **typology grammar** snaps every recipe to one of at most **120 archetype keys**, so the town has many buildings but few distinct models. Continuous variety comes only from instance scale. *(`typologyGrammar.ts`, `typologyRules.ts`)*

The forms are row, walk-up, tenement, corner shop, main block, downtown block, office tower, civic and industry. Key limits: `BAY_WIDTH_M 3.2`, `CORE_CENTRALITY 0.78`, `MAX_STORIES_OUTSIDE_CORE 8`. *(`*Forms.ts`, `*Parts.ts`)*

<div align="center">
<img src="images/lab-variation-grid.png" width="70%" alt="Variation grid in the Building Lab" />
<br /><sub>The Building Lab variation grid: one archetype, many seeds.</sub>
</div>

**Next:** the town is built. Now watch it age in [How decay works](decay.md).
