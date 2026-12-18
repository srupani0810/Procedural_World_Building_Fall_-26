<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/generation.svg" width="900" alt="How the city is built" />
</p>

> **At a glance**
>
> **This page:** The whole project in three parts: the idea and the three rules, how the town is built from rules (terrain to buildings), and how it ages (the 48-second clock, stages, wear and Phase 2).
>
> **The key idea:** Absence, not disaster. The town is a stack of layers, each derived from the one below, and then every building runs its own clock. Every step is deterministic.
>
> **Read next:** [Rendering](rendering.md)

# The project: how the city is built and how it decays

*Why this town exists, the rules it lives by, how it is built from the ground up, and how it ages when the care stops.*

**On this page:** [Part 1: The idea and the rules](#part-1-the-idea-and-the-rules) · [Part 2: Building the town](#part-2-building-the-town) · [Part 3: Letting it decay](#part-3-letting-it-decay)

---

## Part 1: The idea and the rules

### The idea

Picture a town where the factories still stand, but the people have been needed less and less. Robots, machine learning and smart manufacturing make each worker so productive that most of the town's labor becomes surplus. Nobody is fired on one dramatic day. Buildings are vacated gradually, one lot at a time, and the upkeep that came with the work leaves with it.

DECAY is that **future** condition, built as a simulation. It is not a remembered Rust Belt. The full position paper is [Planning/DECAY.md](../Planning/DECAY.md), and [the story](story.md) tells it from the town's side.

### Three rules

Every choice in the project comes back to three rules.

| Rule | In the story | How the code enforces it |
| :-: | :--- | :--- |
| **01 · Absence, not disaster** | Upkeep stops, one lot at a time. Nothing explodes. | Wear is surface and material first (stain, chalk, rust). Structural failure is late and sparse. |
| **02 · Never fully discarded** | The shells stay readable. Late stages stain, open and mark them. | Reclaimed means pressure and absorption on the shell, never deletion. Shader voids are capped and local. |
| **03 · You only add** | You can claim empty lots and stack stories. You cannot clear or restore anything. | `claims.ts` and the Demo Agent only append. |

### The rule underneath

A fourth, unwritten rule runs under all three: **no random numbers**. Anything that looks like variation comes from a hash of a stable id (for example `vacateNoise01(plotId)` in `timeline.ts`) or from seeded value noise. The same seed always gives the same town, which is what lets every result be explained.

---

## Part 2: Building the town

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

### Chapter 1: the ground

The town starts as land. Layered noise makes a heightfield 520 units across, shaped by an erosion pass from Class 03. The slope is measured on a blurred copy, so small ripples do not block roads. *(`terrainParams.ts`, `noiseGround.tsx`)*

### Chapter 2: the streets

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

### Chapter 3: blocks and lots

Streets enclose blocks. The generator walks every closed loop of the street graph, leaves out the outer edge of the map, merges slivers, splits oversize blocks, and caps how many broken edges can merge. A minimum buildable spacing removes streets too tight to hold a lot. *(`blockRepair.ts`, `streetCleanup.ts`)*

Each block is then inset from the curb and cut into **plots**. *(`plots.ts`, `plotVariation.ts`)*

<div align="center">
<img src="images/city-before-spacing.png" width="46%" alt="Before the spacing fix" />
<img src="images/city-after-spacing.png" width="46%" alt="After the spacing fix" />
<br /><sub>Before and after the minimum-spacing rule.</sub>
</div>

### Chapter 4: what each lot is like

Every plot gets four numbers between 0 and 1, its **city fields**. *(`cityFields.ts`)*

| Field | Meaning | Parameters |
| :-- | :-- | :-- |
| Centrality | How close to the middle | `centerStrength 0.55` |
| Road access | How close to a road | `mainNear 16` · `collectorNear 18` · `localNear 12` |
| Flatness | How level the ground is | |
| District noise | A slow, seeded wobble | `districtSize 0.5` |

### Chapter 5: what each lot becomes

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

### Chapter 6: the buildings

Each lot gets a recipe: form, roof and props. The **typology grammar** snaps every recipe to one of at most **120 archetype keys**, so the town has many buildings but few distinct models. Continuous variety comes only from instance scale. *(`typologyGrammar.ts`, `typologyRules.ts`)*

The forms are row, walk-up, tenement, corner shop, main block, downtown block, office tower, civic and industry. Key limits: `BAY_WIDTH_M 3.2`, `CORE_CENTRALITY 0.78`, `MAX_STORIES_OUTSIDE_CORE 8`. *(`*Forms.ts`, `*Parts.ts`)*

<div align="center">
<img src="images/lab-variation-grid.png" width="70%" alt="Variation grid in the Building Lab" />
<br /><sub>The Building Lab variation grid: one archetype, many seeds.</sub>
</div>

---

## Part 3: Letting it decay

<p align="center">
  <img src="images/banners/decay.svg" width="900" alt="How decay works" />
</p>

*Nothing in this town is destroyed. Care just stops arriving, building by building, and the shell is left to the weather.*

<div align="center">
<img src="images/city-t00.png" width="31%" alt="t = 0 s" />
<img src="images/city-t24.png" width="31%" alt="t = 24 s" />
<img src="images/city-t48.png" width="31%" alt="t = 48 s" />
<br /><sub>The Phase 1 timeline at 0, 24 and 48 s.</sub>
</div>

### Chapter 1: every building has its own clock

Phase 1 lasts 48 seconds (`INTRO_DURATION 48`, played at `INTRO_PLAY_SPEED 2.75`). Each building gets a **vacate profile**, a delay and a rate, built from four questions:

- How close is it to the rim?
- How steep is the ground under it?
- How small is it?
- Is it industrial, commercial or residential?

A hashed `noise` term adds a little unevenness, with no dice rolls. Its age on the clock is:

```
age = max(0, (t - delay) * rate * decaySpeed)
```

Industry and the rim go first, so **the town empties from the outside in**.

### Chapter 2: four stages

Age is read against fixed marks (`stageFromAge`, in `timeline.ts`):

| Stage | Starts at age | What you see |
| :-- | :-: | :-- |
| **New** | 0 | Clean, light ramp only |
| **Settled** | `settledAt 8` | Chalk, soot, mild staining |
| **Abandoned** | `abandonedAt 20` | Water staining, rust bleed, missing panes |
| **Reclaimed** | `reclaimedAt 40` | Darkest palette, sparse debris, shell still standing |

```mermaid
flowchart LR
  N["New<br/>age 0"] -->|"age 8"| S["Settled"]
  S -->|"age 20"| A["Abandoned"]
  A -->|"age 40"| R["Reclaimed"]
  N -. "cap: gone by 20 s" .-> S
  S -. "cap: gone by 38 s" .-> A
```

Two caps keep the whole town on schedule. No lot may still be New after `STAGE_CAP_NEW 20` seconds, and none may be Settled after `STAGE_CAP_SETTLED 38` seconds. The one exception is a small, deliberate group of core housing (`lingerSettled`, about 15 % at 48 s), which holds on. That is the story's point: care has not vanished from the world, it has moved.

### Chapter 3: wear

Separate from the stage, every building has a **wear** value from 0 to 3 (`wearFromBuiltTime`) that rises steadily from the first second. By 48 s, core housing sits near 1.1 to 1.35, commerce near 1.6 to 2.1 and industry near 2.4 to 3.

### Chapter 4: how a building looks worn

Wear is painted before it is modelled (`buildingWearMaterial.ts`).

| | Texture | Geometry |
| :-- | :-- | :-- |
| What | Grime, rain streaks, rust, chalk, salt and moss, painted by a shader on the same mesh | A missing panel, broken panes and gutter voids in the shader; debris and tarp instances |
| Starts | Settled onward | Abandoned and Reclaimed only |
| Moves vertices | No | Only debris and tarps |

Colour uses stepped, cel-style tones (`celTone3`, `celGate`), so wear reads as flat bands rather than noisy gradients. The method is written up in [Tutorials/decay_texture_vs_geometry.md](../Tutorials/decay_texture_vs_geometry.md).

<div align="center">
<img src="images/grunge-city-t24.png" width="46%" alt="Grunge palette at 24 s" />
<img src="images/grunge-city-t48.png" width="46%" alt="Grunge palette at 48 s" />
<br /><sub>The dark end-state palette (<code>grungePalette.ts</code>).</sub>
<br /><br />
<img src="images/closeup-industry-stack.png" width="46%" alt="Industrial close-up" />
<img src="images/closeup-rust-dominant.png" width="46%" alt="Rust-dominant close-up" />
</div>

### Chapter 5: someone returns (Phase 2)

When the clock ends, nothing resets. Phase 2 lets the town be **added to**. `claims.ts` stores each claim as a plot id, a story count (starting at 1) and the clock time it was claimed, which becomes its age zero. Nothing in the data can remove or restore a lot.

The **Demo Agent** (`demoAgent.ts`) plays Phase 2 without a person. It follows three named rules, `AGENT_PICK_LOT`, `AGENT_PICK_TYPOLOGY` and `BUILD_ORDER_FROM_GRAMMAR`. Its seed is `AGENT_SEED_DEFAULT 6197`, it makes `AGENT_TARGET_PLACEMENTS 18` placements over about 60 s, and it acts once every 2.5 s. It is deterministic and add-only.

<div align="center">
<img src="images/agent-claim.png" width="46%" alt="Agent previewing a lot" />
<img src="images/agent-adopt.png" width="46%" alt="Agent adopting a lot" />
</div>

### What changing a parameter does

| Parameter | Effect |
| :-- | :-- |
| `decaySpeed` | Scales age. Higher means every stage arrives earlier. |
| `settledAt` / `abandonedAt` / `reclaimedAt` | Move the stage marks (8 / 20 / 40). Order is enforced with a 0.5 gap. |
| `STAGE_CAP_NEW` / `STAGE_CAP_SETTLED` | Hard deadlines (20 s / 38 s). |
| `lingerSettled` | How many core homes stay Settled past the cap (about 15 % at 48 s). |
| vacate `delay`, `rate` | Per building, from rim, steepness, size and use. |
| wear 0 to 3 | Surface wear, independent of stage. |

**Next:** see how all of this is drawn in [Rendering](rendering.md).
