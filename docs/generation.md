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

Terrain, roads, plots, fields, land use and the typology grammar, with the key parameters at every step.

---

<div align="center">
<img src="images/stagec-topdown-seed99.png" width="46%" alt="Top-down morphology, seed 99" />
<img src="images/stageb2-landuse-seed42.png" width="46%" alt="Land-use colouring, seed 42" />
<br /><sub>Left: plots and roads from above. Right: land use per plot (seed 42).</sub>
</div>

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

| Step | File | What it does | Key parameters |
| :-- | :-- | :-- | :-- |
| **Terrain** | `terrainParams.ts`, `noiseGround.tsx` | Layered noise heightfield, 520² units. Slope is read from a box-filtered copy so small ripples do not block roads. | octaves, scale, erosion (from Class 03) |
| **Road graph** | `roadGraph.ts` | An oversized orthogonal lattice is generated, then clipped to the terrain square so a tilted grid still fills the field. Roads have three tiers: main, collector, local. | `spacing 24` · `angleDeg 12` · `warp 0.08` · `breaks 0.15` · `centerDensity 0.30` |
| **Street variation** | `streetVariation.ts` | Seeded districts offset spacing and angle per area (the log shows e.g. `×1.1 · Δ+3°`). `warp` bends nodes, `breaks` removes a limited number of edges. | `seed 42` · district count · `warp` · `breaks` |
| **Block repair** | `blockRepair.ts`, `streetCleanup.ts` | Walks faces of the planar graph, excludes the outer face, merges slivers, splits oversize blocks, and caps how many breaks can merge. | min buildable spacing, oversize area |
| **Plots** | `plots.ts`, `plotVariation.ts` | Each closed road loop is inset from the curb and cut into plots. | curb inset, cutter choice |
| **City fields** | `cityFields.ts` | Four 0–1 fields sampled per plot: **centrality**, **road access** (`mainNear 16`, `collectorNear 18`, `localNear 12`), **flatness**, **district noise**. | `centerStrength 0.55` · `districtSize 0.5` |
| **Land use** | `landUse.ts` | Field-scored zoning with quotas, so the mix is controlled and repeatable. Targets below. | see table |
| **Typology grammar** | `typologyGrammar.ts`, `typologyRules.ts` | Samples a discrete recipe per building (form, roof, props), then snaps it to one of at most **120 archetype keys**. Continuous variety comes only from instance scale. | `BAY_WIDTH_M 3.2` · `CORE_CENTRALITY 0.78` · `MAX_STORIES_OUTSIDE_CORE 8` |
| **Forms** | `*Forms.ts`, `*Parts.ts` | Row, walk-up, tenement, corner shop, main block, downtown block, office tower, civic, industry. | per-form grammar |

### Land-use quotas

| Use | Target share | Rule |
| :-- | :-: | :-- |
| Park | 7 % | Open plots |
| Farm | 7 % | Flat outer rim (`outerRim 0.72`) |
| Industry | 12 % | Flat, near main road, outside the core (`outsideCoreRim 0.42`) |
| Commerce | 10 % | Main road + junction + core (`coreRim 0.48`) |
| Yard | 1.5 % | Main-spine corridor |
| Civic | 2.5 % | Near collectors, spaced apart |
| Housing | remainder | Everything else |

Every use also has a weight (default 1, clamped 0.05–3) that scales its quota, so the mix can be pushed without changing the rules.

### What changing a parameter does

| Parameter | Effect on the output |
| :-- | :-- |
| `spacing` (24) | Block size. Smaller gives more, smaller blocks and more plots. |
| `angleDeg` (12) | Tilts the whole street grid. |
| `warp` (0.08) | Bends nodes so streets stop reading as a perfect grid. |
| `breaks` (0.15) | Removes a limited number of edges, merging blocks into irregular ones. |
| `centerDensity` (0.30) | Makes blocks smaller toward the centre. |
| `centerStrength` (0.55) | How strongly centrality pulls commerce and towers to the middle. |
| land-use weights (1) | Scale each use's quota between 0.05 and 3 without changing its rule. |
| `seed` (42) | A different, equally deterministic town. |

### Design-output comparisons

<div align="center">
<img src="images/city-before-spacing.png" width="46%" alt="Before the spacing fix" />
<img src="images/city-after-spacing.png" width="46%" alt="After the spacing fix" />
<br /><sub>Before and after a minimum-buildable-spacing rule: it removed streets too tight to hold a plot.</sub>
<br /><br />
<img src="images/lab-variation-grid.png" width="70%" alt="Variation grid in the Building Lab" />
<br /><sub>The Building Lab variation grid: one archetype, many seeds.</sub>
</div>
