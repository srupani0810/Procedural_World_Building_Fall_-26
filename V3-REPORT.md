# STAGE 4 READY

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120  
**Palette rev:** `n5-h4i`

## Stage 4 — industry (factories, warehouses, heavy plants, rail yards)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no console errors) | **pass** |
| 2 | Budgets at 0 s and 48 s | **pass** — Ill t=0 draws **95** FPS **121**; t=24 draws **96** FPS **121**; t=48 draws **98** FPS **121**; mid industry draws **100** FPS **122**; attrs **12**; archetypes **120** |
| 3 | Sawtooth / stacks / tanks / docks vs Stage 3 mid | **pass** — lab grid + city mid MAD≈**84** vs `s3-mid.png`; brick `#A8453A` family; banded stacks; sawtooth glazing; ochre/rust tanks; dock doors |
| 4 | Lab industry grid + rule traces | **pass** — `lab-industry-grid-s4.png` (12 factory variants); traces below |
| 5 | Decay 24 / 48 + Claim on industry | **pass** — t=24 Abandoned (N 1978 · S 968 · A 516); t=48 Reclaimed (R 787); Claim by rule → claimed **48** |
| 6 | Welcome flows | **pass** — Watch the timeline · 48s; Skip to Phase 2 |
| 7 | Rules + determinism | **pass** — `runDeterminismTest(): ok=true, compared=72, mismatches=[]` |

### Industry palette (Stage 4)

| Role | Hex | Notes |
| --- | --- | --- |
| Brick lit | `#A8453A` | Factory primary — darker/redder than housing |
| Brick mid | `#8A3430` | Tone 1 |
| Brick shade | `#6E2A2A` | Tone 2 / deep |
| Roof slate | `#4A5E68` / `#2E3E48` | Flat / deep parapet |
| Trim | `#EBD9B4` | Cream cornice / sills / stack bands |
| Tank ochre | `#E0A52A` | Heavy / rail tanks |
| Tank rust | `#C9622E` | Alternate tank |
| Glass | `#E8D4C0` | Lit-cream panes (Stage 2b) |
| Smoke | `#E8DDC0` | Stack / plume cue |

Warehouse / heavy / rail wall families → **indBrick** (no more green warehouse). Housing brick hexes unchanged.

### Named constants (rules)

| Constant | Value | Use |
| --- | ---: | --- |
| `SAWTOOTH_MIN_DEPTH` | 28 m | Factory sawtooth when plot depth fits |
| `STACK_AREA_M2` | 420 | One stack per N m² footprint |
| `TANK_YARD_M2` | 520 | Heavy tank cluster / rail ground tank |
| `BAY_WIDTH_M` | 3.2 | Window cols + warehouse dock count |

### Archetype budget (120)

Restored Stage-3 cuts for industry (commerce awning budget kept):

| Form | Was (S3) | Now | Change |
| --- | ---: | ---: | --- |
| warehouse | 3 | **6** | restored massing shed/tall |
| railYard | 3 | **6** | restored prop shed/tank |
| factory / heavy | 12 / 12 | same | — |
| **total** | 114 | **120** | |

Nothing else dropped this stage.

### LOD (respects projected-size fix)

| Band | Industry content |
| --- | --- |
| Near | Full recipe — 4-face window grid, sawtooth/parapet, banded stacks, boiler/docks, tanks, gantry, water tower + bumpers |
| Mid | Body + roof + main feature (stack / sawtooth / docks / water tower) |
| Far | Box |

### Capture framing

- `s4-city.png` — full plate
- `s4-mid.png` — ½ distance, industry focus (`frameIllustration('mid','industry')`)
- `s4-close.png` — ¼ distance, industry focus
- `lab-industry-grid-s4.png` — Typology lab · Industry · Factory · 12 variants

### Screenshots

- `react-app/public/typology-v3/s4-city.png`
- `react-app/public/typology-v3/s4-mid.png`
- `react-app/public/typology-v3/s4-close.png`
- `react-app/public/typology-v3/lab-industry-grid-s4.png`

### Rules added / changed

| Rule | Change |
| --- | --- |
| `FORM_PALETTES` industry | Brick `#A8453A` / `#6E2A2A`; slate roofs; cream trim; tank ochre/rust |
| `FORM_PALETTE_REV` | `n5-h3b` → **`n5-h4i`** |
| `PROPS_FROM_SITE` factory | Stack when `area/STACK_AREA_M2 ≥ 1` |
| `PROPS_FROM_SITE` warehouse | Dock count from frontage ÷ `BAY_WIDTH_M` |
| `PROPS_FROM_SITE` heavy | Stacks + tank from footprint; gantry/pipe link |
| `ROOF_FROM_SITE` | Sawtooth when depth ≥ `SAWTOOTH_MIN_DEPTH` |
| Wall family | warehouse / heavyPlant / railYard → `indBrick` |
| Geometry | 4-face windows; boiler house; banded stacks; tank cluster; water tower on legs; track bumpers |

### Rule traces (3 buildings)

**Factory** (area 900 · 32×36) — massing block · roof **sawtooth** · bays 4 · props stack, dockDoor  
- tone → `TONE_FROM_DISTRICT`  
- stories 2 → `STORIES_FROM_SITE`  
- props stack → `PROPS_FROM_SITE` (`area/420 ≥ 1`)  
- roof sawtooth → `ROOF_FROM_SITE` (`depth≥28`)  
- bays 4 · grid → `FACADE_FROM_BAYS`

**Warehouse** (area 800 · 28×50) — massing **wing** · props dockDoor  
- massing wing → `MASSING` (deep lot)  
- props dockDoor → `PROPS_FROM_SITE` (`frontage/3.2 → ~3 docks`)  
- stories 1 → `STORIES_FROM_SITE`

**Heavy plant** (area 1200 · 40×50) — stacks 2 · tank · pipeLink  
- stories 3 → `STORIES_FROM_SITE`  
- props stack+tank+pipeLink → `PROPS_FROM_SITE` (`stacks=2`, `tank≥520`)

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`  
`FORM_PALETTE_REV` **n5-h4i** · archetypes **120**.

---

# LOD FIX READY (prior)

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## LOD bug — diagnosis

| Check | Finding |
| --- | --- |
| How near/mid/far chosen | `LodArchetypeMesh` assigned cells via **camera XZ distance** (`assignCellBands` / `classifyLod`). Ortho zoom does not move the camera, so zoom-in kept cells in the far band → detail **dropped** to boxes. |
| Perspective vs Illustration | Same distance bands in both views. Perspective dolly could promote LOD; Illustration ortho zoom could not. |
| Screen-space size? | **No** (before fix). Choice ignored `camera.zoom`, FOV, and projected height. |
| Shader distance fade | **None** found in wear / façade shaders (no `uDist` / distance smoothstep fade on windows/trim). |
| Culling / AABB | No separate detail-mesh culling; far band simply swaps to box geos. Zoom did not hide mid/near by frustum alone — the band never promoted. |

**Root cause:** LOD was distance-based. In Illustration View, zoom changes `OrthographicCamera.zoom` only, so projected size grew while LOD stayed far.

## LOD fix

| Constant | Value |
| --- | --- |
| `LOD_NEAR_PX` | **18** (enter near when projected height ≥ 18 CSS px) |
| `LOD_MID_PX` | **8** |
| `LOD_HYSTERESIS_PX` | **2.5** (leave tier only after falling below threshold − hyst) |
| `LOD_NEAR_INSTANCE_CAP` | **900** (demote smallest near cells to mid if over cap) |

- Perspective: projected px from world height, distance, FOV, canvas height.
- Orthographic: projected px from world height × `zoom` / frustum (`(top−bottom)/zoom`).
- Same thresholds both views; hysteresis asymmetric (easy to gain detail when zooming in).
- Debug → Performance: **LOD near / mid / far** live counts.

## LOD verify

| View / zoom | near | mid | far | Notes |
| --- | ---: | ---: | ---: | --- |
| Ill full plate | 0 | 1 | 4785 | boxes |
| Ill half | 0 | 1222 | 3564 | mid rises |
| Ill quarter | 1144 | 3399 | 243 | near engages; detail ↑ only |
| 3D far (y≈340) | 0 | 636 | 4150 | perspective |
| 3D near (dist≈55) | 852 | 1664 | 2270 | near ↑; FPS **~71–80**; draws **105** |

Monotonic detail (ill): mid+near only increases as zoom tightens. Cap not hit hard (near 852 ≤ 900).

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build | **pass** |
| 2 | Budgets closest zoom | **pass** — draws **105** · FPS **≥71** · attrs **12** · archetypes **114** |
| 3 | Debug LOD readout | **pass** — e.g. `852 / 1664 / 2270` |
| 4 | Decay still at timeline | **pass** — Abandoned / Reclaimed labels present |
| 5 | Claim mode at closest | **pass** — Claim mode `is-active` |
| 6 | Welcome flows | **pass** — Watch · 48s / Skip to Phase 2 (smoke) |

### Screenshots

- `react-app/public/typology-v3/lod-ill-full.png`
- `react-app/public/typology-v3/lod-ill-half.png`
- `react-app/public/typology-v3/lod-ill-quarter.png`
- `react-app/public/typology-v3/lod-3d-far.png`
- `react-app/public/typology-v3/lod-3d-near.png`

---

# STAGE 3 READY (prior)

**Branch:** `typology-v3`  
**Hard rules:** attrs 12 · draws < 250 · FPS ≥ 60 · archetypes ≤ 120

## Stage 3 — commerce (dusty blue)

| # | Check | Result |
| ---: | --- | --- |
| 1 | Build (`npm run build`, loads, no console errors) | **pass** |
| 2 | Budgets at 0 s and 48 s | **pass** — Ill t=0 draws **119** FPS **~120**; t=48 draws **122** FPS **121**; attrs **12**; archetypes **114** |
| 3 | Awnings / signboards / corners / cornices vs Stage 2b mid | **pass** — dusty-blue walls vs s2b mid (MAD ≈ 48); striped awnings + sign bands + cornice/parapet on shop forms; corner vestibule on corner shops |
| 4 | Lab commerce grid + rule traces | **pass** — `lab-commerce-grid-s3.png`; corner / main / downtown traces (below) |
| 5 | Decay 24 / 48 + Claim on commerce | **pass** — t=24 Abandoned (S 968 · A 516); t=48 Reclaimed (R 787); Claim by rule → claimed **48** |
| 6 | Welcome flows | **pass** — Watch the timeline · 48s; Skip to Phase 2 |
| 7 | Rules + determinism | **pass** — `runDeterminismTest(): ok=true, compared=72, mismatches=[]` |

### Commerce palette table (Stage 3)

| Role | Hex | Notes |
| --- | --- | --- |
| Lit | `#7FA3B8` | Primary wall (lighter than teal roads `#4A6670`) |
| Mid | `#6A8DA3` | Second tone |
| Shade | `#4F7388` | Third tone |
| Deep | `#35526A` | Wear shadow (same-hue, not grey/black) |
| Pale | `#A9C1CC` | Downtown / office primary |
| Trim | `#EBD9B4` | Cream cornice / sign / trim |
| Roof | `#2E3E48` | Slate |
| Accent rust | `#A8453A` | Awning stripe / accent |
| Awning teal | `#3F8F8A` | Alternate stripe |
| Glass | lit cream (`HOUSE_BEFORE.glassDay`) | Upper + display panes |

Wear: `RAMP_COMMERCE` (lit blue → lavender/violet `AFTER.lavDeep`). Housing brick, industry, civic wall hexes **unchanged**. Ochre removed from commerce forms.

### Archetype budget (still 114)

Funded commerce awning pairs by dropping least-visible industry axes:

| Form | Was | Now | Change |
| --- | ---: | ---: | --- |
| cornerShop | 9 | **12** | + awning stripe (2) · floors bands 2 |
| mainBlock | 9 | **12** | + awning stripe (2) · floors bands 2 |
| warehouse | 6 | **3** | dropped massing (shed) — locked tall |
| railYard | 6 | **3** | dropped prop (tank) — locked shed |
| others | — | same | — |
| **total** | 114 | **114** | |

### Capture framing

- `s3-city.png` — full plate
- `s3-mid.png` — ½ distance, main-street commerce focus (`frameIllustration('mid','commerce')`)
- `s3-close.png` — ¼ distance, corner-shop focus (`frameIllustration('close','corner')`)

### Screenshots

- `react-app/public/typology-v3/s3-city.png`
- `react-app/public/typology-v3/s3-mid.png`
- `react-app/public/typology-v3/s3-close.png`
- `react-app/public/typology-v3/lab-commerce-grid-s3.png`

### Rules added / changed

| Rule | Change |
| --- | --- |
| `FORM_PALETTES` commerce + `COMMERCE_BEFORE` | Dusty-blue wall tones; cream trim; slate roof; no ochre |
| `DISTRICT_AWNING_TABLE` | Fixed district → cream/rust or cream/teal stripes + sign accent |
| `SHOPFRONT_FROM_ROAD` (via `PROPS_FROM_SITE` + `commerceForms`) | High roadAccess + main class → striped awning, signboard, recessed door, display glass |
| Corner entrance | Chamfered 45° vestibule on corner shops (higher road face) |
| Cornice + parapet | Every commercial mass — trim cornice + low parapet, span from frontage |
| Downtown arcade | Columns + lintels when roadAccess / centrality ≥ 0.45 |
| Office tower | Setback crown + rooftop mechanical (`rooftopBox`); pier + lit-cream window grid (2b kept) |
| `RAMP_COMMERCE` / wall family slot 3 | Commerce wear → lavender/violet; walk-up→brick family; civic→lav |
| Industry axes | Warehouse massing & rail prop locked (see budget) |

### Rule traces (3 buildings)

**#0 · CORNER SHOP** — massing block · roof flatCornice · bays 2 · props awning, signboard  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 1 → `STORIES_FROM_SITE`  
- props awning+signboard → `PROPS_FROM_SITE`  
- bays 2 · door left → `FACADE_FROM_BAYS`

**#0 · MAIN-STREET BLOCK** — massing block · roof flatCornice · bays 2 · props awning, signboard  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 2 → `STORIES_FROM_SITE`  
- props awning+signboard → `PROPS_FROM_SITE`  
- bays 2 · door center → `FACADE_FROM_BAYS`

**#0 · DOWNTOWN BLOCK** — massing block · roof flatCornice · bays 2 · props awning, signboard  
- tone 0 → `TONE_FROM_DISTRICT`  
- stories 3 → `STORIES_FROM_SITE`  
- props awning+signboard → `PROPS_FROM_SITE`  
- bays 2 · grid → `FACADE_FROM_BAYS`

### Determinism

`runDeterminismTest(): ok=true, compared=72, mismatches=[]`  
`FORM_PALETTE_REV` **n5-h3b** · archetypes **114**.

---

## Stage log

| Stage | Status | Notes |
| --- | --- | --- |
| 0 Lab + typologyRules | done | look unchanged |
| 1 City mix from rules | done | no new archetypes |
| 2 Bold housing | done | framing fix + housing kits |
| 2b Housing + mid-rise fixes | done | 4-face windows, street rhythm, roofs |
| 3 Commerce dusty blue | done | shopfronts, corners, cornice, arcade, tower |
| 4 Industry brick | done | sawtooth, stacks, tanks, docks, rail tower |
| 5–7 | pending | wait for continue |

---

## Stage 2b (archive)

Four-face window grids; row street rhythm; cleaner roofs; see commit `6e97055`.
